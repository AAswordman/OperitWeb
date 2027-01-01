import { imageKey, syncIndexes } from './acceleration.js';
import { MarketError, isoNow, revisionSubmissionAvailableAt } from './shared.js';
import { buildEntryFromSnapshot, createBuildSnapshotIndex } from './store/renderers/entryBundle.js';
import type { BuildSnapshot, MarketEnv, MarketStore, ProjectionPlan, R2WriteStat, Row } from './types.js';
import { rowBool, rowText, rowOptionalText } from './store/renderers/row.js';

const SORTS = ['updated', 'likes', 'downloads'] as const;
type SortKey = typeof SORTS[number];
const PUBLISHER_SHARDS = 256;
const ENTRY_SHARDS = 256;

export function createBuildRoutes(): {
  buildR2: (env: MarketEnv) => Promise<{ ok: true; materialized: number }>;
  rebuildEntry: (env: MarketEnv, entryId: string) => Promise<{ ok: true; materialized: number }>;
  cleanupGeneratedLogos: (env: MarketEnv) => Promise<{ ok: true; scanned: number; cleaned: number; removed: number }>;
  rebuildList: (env: MarketEnv, request: Request) => Promise<{ ok: true; materialized: number }>;
} {
  return { buildR2, rebuildEntry, cleanupGeneratedLogos, rebuildList };
}

function requireStore(env: MarketEnv): MarketStore {
  if (!env.store) throw new MarketError('server_error', 'Market Store is not configured', 500);
  return env.store;
}

async function withBuildLock<T>(store: MarketStore, action: () => Promise<T>): Promise<T> {
  const owner = crypto.randomUUID();
  const now = Date.now();
  if (!await store.d1.acquireBuildLock(owner, new Date(now).toISOString(), new Date(now - 30 * 60_000).toISOString())) {
    throw new MarketError('build_busy', 'Another projection build is running', 409);
  }
  try { return await action(); } finally { await store.d1.releaseBuildLock(owner); }
}

/** Rebuild only public image-bearing views, without changing D1 or private projections. */
export async function refreshAcceleration(env: MarketEnv, force = false) {
  const store = requireStore(env);
  return withBuildLock(store, async () => {
    const { images, assets } = env.MARKET_CNB_ACCELERATION === '1'
      ? await syncIndexes(store.r2) : { images: {}, assets: 0 };
    const applied = 'market/v2/acceleration/applied.json';
    const result = { ok: true, assets, images: Object.keys(images).length, materialized: 0 };
    const previous = await store.r2.readJson(applied) as Record<string, string> | null;
    const changed = new Set([...Object.keys(previous ?? {}), ...Object.keys(images)]
      .filter(url => force || previous?.[url] !== images[url]));
    if (!force && previous && !changed.size) return result;
    await store.r2.writeJson(imageKey, images);
    const snap = await store.loadBuildSnapshot();
    const index = createBuildSnapshotIndex(snap);
    const affected = new Set<string>();
    for (const entry of snap.entries) {
      if (rowText(entry, 'state_code') !== 'approved') continue;
      const body = rowText(entry, 'description') + '\n' + rowText(entry, 'detail');
      if (changed.has(rowText(entry, 'logo_url')) || body.match(/https:\/\/[^"'\s)>]+/gi)?.some(url => changed.has(url))) {
        affected.add(rowText(entry, 'id'));
      }
    }
    const shards = new Set([...affected].map(entryShardOf));
    result.materialized += await buildEntryShards(snap, index, store.r2, store.projectionRegistry, shards);
    result.materialized += await buildAllListPages(snap, index, store.r2, store.projectionRegistry, affected);
    await store.r2.writeJson(applied, images);
    return result;
  });
}

async function buildR2(env: MarketEnv): Promise<{ ok: true; materialized: number }> {
  const store = requireStore(env);
  return fullBuild(store);
}

async function rebuildList(env: MarketEnv, request: Request): Promise<{ ok: true; materialized: number }> {
  let body: unknown;
  try { body = await request.json(); } catch { throw new MarketError('validation_failed', 'Expected JSON body'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new MarketError('validation_failed', 'Expected list and sort');
  const input = body as Record<string, unknown>;
  const value = input.list;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new MarketError('validation_failed', 'list must be an object');
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some((key) => key !== 'type' && key !== 'categoryId')) throw new MarketError('validation_failed', 'Unsupported list filter');
  const list: { type?: string; categoryId?: string } = {};
  for (const key of ['type', 'categoryId'] as const) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string' || !/^[a-z0-9_][a-z0-9_-]{0,63}$/.test(raw[key])) throw new MarketError('validation_failed', `Invalid ${key}`);
      list[key] = raw[key];
    }
  }
  if (typeof input.sort !== 'string' || !(SORTS as readonly string[]).includes(input.sort)) throw new MarketError('validation_failed', 'Invalid sort');
  const store = requireStore(env);
  return withBuildLock(store, async () => ({ ok: true, materialized: await buildListPagesFromTargetedSnapshot(store, [list], [input.sort as SortKey]) }));
}

async function cleanupGeneratedLogos(env: MarketEnv): Promise<{ ok: true; scanned: number; cleaned: number; removed: number }> {
  const store = requireStore(env);
  const [listObjects, entryObjects] = await Promise.all([
    store.r2.list('market/v2/lists/'),
    store.r2.list('market/v2/entries/'),
  ]);
  const keys = [...new Set([
    ...listObjects.objects.map((object) => object.key),
    ...entryObjects.objects.map((object) => object.key),
  ])].filter((key) => key.endsWith('.json'));
  let scanned = 0;
  let cleaned = 0;
  let removed = 0;
  const batchSize = 24;
  for (let start = 0; start < keys.length; start += batchSize) {
    const batch = keys.slice(start, start + batchSize);
    const results = await Promise.all(batch.map(async (key) => {
      const current = await store.r2.readJson(key);
      if (current === null) return { scanned: 0, cleaned: 0, removed: 0 };
      const result = stripGeneratedLogoUrls(current);
      if (result.removed === 0) return { scanned: 1, cleaned: 0, removed: 0 };
      await store.r2.writeJson(key, result.value);
      return { scanned: 1, cleaned: 1, removed: result.removed };
    }));
    for (const result of results) {
      scanned += result.scanned;
      cleaned += result.cleaned;
      removed += result.removed;
    }
  }
  return { ok: true, scanned, cleaned, removed };
}

function stripGeneratedLogoUrls(value: unknown): { value: unknown; removed: number } {
  if (Array.isArray(value)) {
    let removed = 0;
    const next = value.map((item) => {
      const result = stripGeneratedLogoUrls(item);
      removed += result.removed;
      return result.value;
    });
    return { value: next, removed };
  }
  if (!value || typeof value !== 'object') return { value, removed: 0 };
  let removed = 0;
  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === 'logoUrl' && typeof item === 'string' && isGeneratedGithubLogoUrl(item)) {
      removed++;
      continue;
    }
    const result = stripGeneratedLogoUrls(item);
    next[key] = result.value;
    removed += result.removed;
  }
  return { value: next, removed };
}

function isGeneratedGithubLogoUrl(value: string): boolean {
  try {
    return new URL(value).hostname.toLowerCase() === 'opengraph.githubassets.com';
  } catch {
    return false;
  }
}

// Cron-only: checks market_meta.last_full_build, runs fullBuild if needed (30-day interval)
export async function fullBuildIfNeeded(env: MarketEnv): Promise<{ ok: true; materialized: number } | { ok: true; skipped: true }> {
  const store = requireStore(env);
  const meta = await store.getMeta('last_full_build');
  const now = Math.floor(Date.now() / 1000);
  const interval = 2592000; // 30 days
  if (meta) {
    const last = parseInt(meta.value, 10);
    if (now - last < interval) return { ok: true, skipped: true };
  }
  const result = await fullBuild(store);
  await store.setMeta('last_full_build', String(now));
  return result;
}

export async function incrementalBuild(env: MarketEnv): Promise<{ ok: true; materialized: number }> {
  const store = requireStore(env);
  return withBuildLock(store, () => incrementalBuildLocked(store));
}

async function incrementalBuildLocked(store: MarketStore): Promise<{ ok: true; materialized: number }> {
  const dirtyRows = await store.listDirty(200);
  if (dirtyRows.length === 0) return { ok: true, materialized: 0 };

  const entryIds = new Set<string>();
  const entryShardPlans = new Map<string, ProjectionPlan>();
  const directPlans: Array<{ plan: ProjectionPlan; scopeKey: string }> = [];
  const listDirty: Array<{ projection: string; scopeKey: string; mutationId: string; updatedAt: string }> = [];
  for (const row of dirtyRows) {
    const projection = text(row.projection);
    const scopeKey = text(row.scope_key);
    const scope = parseScopeKey(scopeKey);
    if (projection === 'entry.versions' && scope.entryId) {
      entryIds.add(scope.entryId);
    } else if (projection === 'entry.shard') {
      const planScope = scope.entryId ? { entryId: scope.entryId } : { shard: scope.shard || '' };
      const key = scope.entryId || scope.shard || scopeKey;
      entryShardPlans.set(key, { projection: 'entry.shard', scope: planScope });
    } else if (projection === 'list.page') {
      listDirty.push({ projection, scopeKey, mutationId: text(row.last_mutation_id), updatedAt: text(row.updated_at) });
    } else if (projection === 'comments.page' && scope.entryId) {
      directPlans.push({ plan: { projection: 'comments.page', scope: { entryId: scope.entryId, page: Number(scope.page || 1) } }, scopeKey });
    } else if (projection === 'manifest') {
      directPlans.push({ plan: { projection: 'manifest', scope: {} }, scopeKey });
    } else if (projection === 'private.publisherShard') {
      directPlans.push({ plan: { projection: 'private.publisherShard', scope: { authorId: scope.authorId || '', ...(scope.entryId ? { entryId: scope.entryId } : {}) } }, scopeKey });
    } else {
      await store.deleteDirty(projection as ProjectionPlan['projection'], scopeKey);
    }
  }

  const r2 = store.r2;
  const registry = store.projectionRegistry;
  let count = 0;

  for (const entryId of entryIds) {
    entryShardPlans.set(entryId, { projection: 'entry.shard', scope: { entryId } });
    count += (await store.materializeEntryAssetsByEntryVersionDirty(entryId)).materialized;
    await store.deleteDirty('entry.versions', registry.scopeKeyOf({ entryId }));
  }

  if (entryShardPlans.size > 0) {
    const snap = await store.loadBuildSnapshot();
    const index = createBuildSnapshotIndex(snap);
    const shards = new Set<string>();
    for (const plan of entryShardPlans.values()) {
      const scope = registry.normalizeScope('entry.shard', plan.scope);
      shards.add(text(scope.shard));
    }
    count += await buildEntryShards(snap, index, r2, registry, shards);
    for (const row of dirtyRows) {
      if (text(row.projection) !== 'entry.shard') continue;
      await store.deleteDirty('entry.shard', text(row.scope_key));
    }
  }

  for (const { plan, scopeKey } of directPlans) {
    await store.materialize(plan);
    await store.deleteDirty(plan.projection, scopeKey);
    count++;
  }

  if (listDirty.length > 0) {
    const neededScopes = new Set<string>();
    const neededSorts = new Set<string>();
    const selectedRows: typeof listDirty = [];
    for (const row of listDirty) {
      const { scopeKey } = row;
      const scope = parseScopeKey(scopeKey);
      let list: { type?: string; categoryId?: string } | undefined;
      try { list = scope.list ? JSON.parse(scope.list) : undefined; } catch { /* ignore */ }
      const scopeId = list !== undefined ? JSON.stringify(list, Object.keys(list).sort()) : scope.listRaw;
      if (neededScopes.size > 0 && scopeId && !neededScopes.has(scopeId)) continue;
      selectedRows.push(row);
      const sort = scope.sort;
      if (sort) neededSorts.add(sort);
      if (list !== undefined) {
        neededScopes.add(JSON.stringify(list, Object.keys(list).sort()));
      } else if (scope.listRaw) {
        neededScopes.add(scope.listRaw);
      }
    }
    const scopesToBuild = neededScopes.size > 0
      ? [...neededScopes].map((s) => JSON.parse(s) as { type?: string; categoryId?: string })
      : await store.d1.listPublicListScopes();
    const sortsToBuild = neededSorts.size > 0
      ? [...neededSorts].filter((s): s is SortKey => (SORTS as readonly string[]).includes(s))
      : [...SORTS];
    count += await buildListPagesFromTargetedSnapshot(store, scopesToBuild, sortsToBuild);
    for (const { projection, scopeKey, mutationId, updatedAt } of selectedRows) {
      await store.d1.deleteDirtyIfUnchanged(projection, scopeKey, mutationId, updatedAt);
    }
  }

  return { ok: true, materialized: count };
}

async function buildListPagesFromTargetedSnapshot(
  store: MarketStore,
  listScopes: Array<{ type?: string; categoryId?: string }>,
  sorts: SortKey[],
): Promise<number> {
  if (listScopes.length === 0 || sorts.length === 0) return 0;
  const snap = await store.d1.loadListBuildSnapshot(listScopes);
  const index = createBuildSnapshotIndex(snap);
  const registry = store.projectionRegistry;
  const r2 = store.r2;
  const pageSize = 100;
  const publicEntryIds = publicEntryIdSet(index);
  const reactionTotals = reactionTotalsByEntry(snap, index);
  const downloadsByEntry = downloadsByEntryId(index);
  const sortFns: Record<SortKey, (a: Row, b: Row) => number> = {
    updated: (a, b) => rowText(b, 'updated_at').localeCompare(rowText(a, 'updated_at')),
    likes: (a, b) => {
      const aLikes = reactionTotals.get(rowText(a, 'id')) ?? 0;
      const bLikes = reactionTotals.get(rowText(b, 'id')) ?? 0;
      return bLikes - aLikes || rowText(b, 'updated_at').localeCompare(rowText(a, 'updated_at'));
    },
    downloads: (a, b) => {
      const aDownloads = downloadsByEntry.get(rowText(a, 'id')) ?? 0;
      const bDownloads = downloadsByEntry.get(rowText(b, 'id')) ?? 0;
      return bDownloads - aDownloads || rowText(b, 'updated_at').localeCompare(rowText(a, 'updated_at'));
    },
  };
  let count = 0;
  for (const list of listScopes) {
    for (const sort of sorts) {
      const approved = snap.entries
        .filter((e) => rowText(e, 'state_code') === 'approved')
        .filter((entry) => publicEntryIds.has(rowText(entry, 'id')))
        .filter((entry) => !list.type || rowText(entry, 'type') === list.type)
        .filter((entry) => !list.categoryId || rowText(entry, 'category_id') === list.categoryId)
        .sort(sortFns[sort]);
      const totalPages = Math.max(1, Math.ceil(approved.length / pageSize));
      for (let page = 1; page <= totalPages; page++) {
        const slice = approved.slice((page - 1) * pageSize, page * pageSize);
        const items = slice.map((entry) => buildEntryFromSnapshot(entry, snap, index));
        const key = registry.keyOf('list.page', { list, sort, page });
        await r2.writeJson(key, {
          ok: true, marketVersion: 2, generatedAt: isoNow(),
          list, sort, page, pageSize, total: approved.length, items,
        });
        count++;
      }
    }
  }
  return count;
}

// -------- Full build --------

async function fullBuild(store: MarketStore): Promise<{ ok: true; materialized: number }> {
  return withBuildLock(store, () => fullBuildLocked(store));
}

async function fullBuildLocked(store: MarketStore): Promise<{ ok: true; materialized: number }> {
  const t0 = Date.now();
  const snap = await store.loadBuildSnapshot();
  console.log('[build] loadBuildSnapshot:', Date.now() - t0, 'ms', snapshotSummary(snap));
  const tIndex = Date.now();
  const index = createBuildSnapshotIndex(snap);
  console.log('[build] indexSnapshot:', Date.now() - tIndex, 'ms');
  const registry = store.projectionRegistry;
  const r2 = store.r2;
  const publicEntryIds = publicEntryIdSet(index);
  let count = 0;

  // manifest
  const t1 = Date.now();
  await r2.writeJson(registry.keyOf('manifest', {}), {
    ok: true, marketVersion: 2, generatedAt: isoNow(),
    types: snap.types.map((t) => ({ id: rowText(t, 'slug'), name: rowText(t, 'name'), ...(rowOptionalText(t, 'description') !== undefined ? { description: rowText(t, 'description') } : {}) })),
    formatVersions: snap.formatVersions.map((f) => ({
      id: rowText(f, 'id'), type: rowText(f, 'type'), name: rowText(f, 'name'),
      publishable: rowBool(f, 'publishable'),
    })),
    categories: snap.categories.map((c) => ({ id: rowText(c, 'id'), name: rowText(c, 'name'), ...(rowOptionalText(c, 'description') !== undefined ? { description: rowText(c, 'description') } : {}) })),
    states: snap.stateCodes.map((s) => ({ code: rowText(s, 'code'), publicListed: rowBool(s, 'public_listed') })),
  });
  console.log('[build] manifest:', Date.now() - t1, 'ms', writeSummary(r2.stats.recentWrites.slice(-1)));
  count++;

  // entry shards (256, skip empty)
  const t2 = Date.now();
  const entryWriteStart = r2.stats.recentWrites.length;
  const entryShards = new Map<string, Row[]>();
  for (let i = 0; i < ENTRY_SHARDS; i++) entryShards.set(i.toString(16).padStart(2, '0'), []);
  for (const entry of snap.entries) {
    if (rowText(entry, 'state_code') !== 'approved') continue;
    if (!publicEntryIds.has(rowText(entry, 'id'))) continue;
    const shard = entryShardOf(rowText(entry, 'id'));
    entryShards.get(shard)!.push(entry);
  }
  let entryW = 0, entryS = 0;
  for (const [shard, entries] of entryShards) {
    if (entries.length === 0) { entryS++; continue; }
    const entriesById: Record<string, unknown> = {};
    for (const entry of entries) entriesById[rowText(entry, 'id')] = buildEntryFromSnapshot(entry, snap, index);
    await r2.writeJson(registry.keyOf('entry.shard', { shard }), {
      ok: true, marketVersion: 2, generatedAt: isoNow(), shard, entriesById,
    });
    entryW++; count++;
  }
  console.log('[build] entryShards:', Date.now() - t2, 'ms', 'w=' + entryW, 'sk=' + entryS, writeSummary(r2.stats.recentWrites.slice(entryWriteStart)));

  // publisher shards (256, skip empty)
  const t3 = Date.now();
  const publisherWriteStart = r2.stats.recentWrites.length;
  const versionReasonCodes = new Map<string, string[]>();
  for (const reason of snap.versionReasons) {
    const versionId = rowText(reason, 'version_id');
    const reasonCode = rowText(reason, 'reason_code');
    if (!versionId || !reasonCode) continue;
    const codes = versionReasonCodes.get(versionId) ?? [];
    codes.push(reasonCode);
    versionReasonCodes.set(versionId, codes);
  }
  const versionReviewDetails = new Map<string, Row>();
  for (const detail of snap.versionReviewDetails) {
    const versionId = rowText(detail, 'version_id');
    if (versionId) versionReviewDetails.set(versionId, detail);
  }
  const publisherShards = new Map<string, Record<string, { entries: Array<{ id: string; title: string; type: string; relation: 'owner' | 'contributor'; stateCode: string; categoryId: string; updatedAt: string; reasonCodes?: string[]; reviewDetail?: string; reviewDetailUpdatedAt?: string; revisionAvailableAt?: string }> }>>();
  for (let i = 0; i < PUBLISHER_SHARDS; i++) publisherShards.set(i.toString(16).padStart(2, '0'), {});
  const entriesByIdForPublishers = new Map<string, Row>();
  const latestVersionByAuthorEntry = latestVersionsByAuthorEntry(snap.versions);
  for (const entry of snap.entries) {
    entriesByIdForPublishers.set(rowText(entry, 'id'), entry);
    const authorId = rowText(entry, 'publisher_id');
    if (!authorId) continue;
    const shard = publisherShardOf(authorId);
    const authors = publisherShards.get(shard)!;
    const bucket = authors[authorId] ?? { entries: [] };
    const entryId = rowText(entry, 'id');
    const latestVersion = latestVersionByAuthorEntry.get(authorEntryKey(authorId, entryId));
    const reasonCodes = latestVersion ? versionReasonCodes.get(rowText(latestVersion, 'id')) ?? [] : [];
    const reviewDetail = latestVersion ? versionReviewDetails.get(rowText(latestVersion, 'id')) : undefined;
    const entryStateCode = rowText(entry, 'state_code');
    const summaryStateCode = entryStateCode === 'withdrawn'
      ? entryStateCode
      : latestVersion ? rowText(latestVersion, 'state_code') : entryStateCode;
    const summaryUpdatedAt = entryStateCode === 'withdrawn'
      ? rowText(entry, 'updated_at')
      : latestVersion ? rowText(latestVersion, 'updated_at') : rowText(entry, 'updated_at');
    const revisionAvailableAt = latestVersion ? revisionSubmissionAvailableAt(latestVersion) : undefined;
    bucket.entries.push({
      id: rowText(entry, 'id'),
      title: rowText(entry, 'title'),
      type: rowText(entry, 'type'),
      relation: 'owner',
      stateCode: summaryStateCode,
      categoryId: rowText(entry, 'category_id'),
      updatedAt: summaryUpdatedAt,
      ...(reasonCodes.length > 0 ? { reasonCodes } : {}),
      ...(reviewDetail && rowText(reviewDetail, 'detail') ? { reviewDetail: rowText(reviewDetail, 'detail'), reviewDetailUpdatedAt: rowText(reviewDetail, 'updated_at') } : {}),
      ...(revisionAvailableAt ? { revisionAvailableAt } : {}),
    });
    authors[authorId] = bucket;
  }
  for (const version of snap.versions) {
    const authorId = rowText(version, 'publisher_id');
    const entry = entriesByIdForPublishers.get(rowText(version, 'entry_id'));
    if (!authorId || !entry || rowText(entry, 'publisher_id') === authorId) continue;
    const shard = publisherShardOf(authorId);
    const authors = publisherShards.get(shard)!;
    const bucket = authors[authorId] ?? { entries: [] };
    if (bucket.entries.some((item) => item.id === rowText(entry, 'id'))) {
      authors[authorId] = bucket;
      continue;
    }
    const entryId = rowText(entry, 'id');
    const latestVersion = latestVersionByAuthorEntry.get(authorEntryKey(authorId, entryId));
    const reasonCodes = latestVersion ? versionReasonCodes.get(rowText(latestVersion, 'id')) ?? [] : [];
    const reviewDetail = latestVersion ? versionReviewDetails.get(rowText(latestVersion, 'id')) : undefined;
    const entryStateCode = rowText(entry, 'state_code');
    const summaryStateCode = entryStateCode === 'withdrawn'
      ? entryStateCode
      : latestVersion ? rowText(latestVersion, 'state_code') : entryStateCode;
    const summaryUpdatedAt = entryStateCode === 'withdrawn'
      ? rowText(entry, 'updated_at')
      : latestVersion ? rowText(latestVersion, 'updated_at') : rowText(entry, 'updated_at');
    const revisionAvailableAt = latestVersion ? revisionSubmissionAvailableAt(latestVersion) : undefined;
    bucket.entries.push({
      id: rowText(entry, 'id'),
      title: rowText(entry, 'title'),
      type: rowText(entry, 'type'),
      relation: 'contributor',
      stateCode: summaryStateCode,
      categoryId: rowText(entry, 'category_id'),
      updatedAt: summaryUpdatedAt,
      ...(reasonCodes.length > 0 ? { reasonCodes } : {}),
      ...(reviewDetail && rowText(reviewDetail, 'detail') ? { reviewDetail: rowText(reviewDetail, 'detail'), reviewDetailUpdatedAt: rowText(reviewDetail, 'updated_at') } : {}),
      ...(revisionAvailableAt ? { revisionAvailableAt } : {}),
    });
    bucket.entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    authors[authorId] = bucket;
  }
  let pubW = 0, pubS = 0;
  for (const [shard, authors] of publisherShards) {
    if (Object.keys(authors).length === 0) { pubS++; continue; }
    await r2.writeJson(registry.keyOf('private.publisherShard', { shard, authorId: '' }), {
      ok: true, marketVersion: 2, generatedAt: isoNow(), shard, authors,
    });
    pubW++; count++;
  }
  console.log('[build] publisherShards:', Date.now() - t3, 'ms', 'w=' + pubW, 'sk=' + pubS, writeSummary(r2.stats.recentWrites.slice(publisherWriteStart)));

  // asset details
  const tAssets = Date.now();
  const assetWriteStart = r2.stats.recentWrites.length;
  let assetW = 0;
  const versionsById = new Map<string, Row>();
  const entriesById = new Map<string, Row>();
  for (const version of snap.versions) versionsById.set(rowText(version, 'id'), version);
  for (const entry of snap.entries) entriesById.set(rowText(entry, 'id'), entry);
  for (const asset of snap.assets) {
    const version = versionsById.get(rowText(asset, 'version_id'));
    const entry = version ? entriesById.get(rowText(version, 'entry_id')) : undefined;
    if (!version || !entry) continue;
    if (rowText(entry, 'state_code') !== 'approved' || rowText(version, 'state_code') !== 'approved') continue;
    await r2.writeJson(registry.keyOf('asset.detail', { assetId: rowText(asset, 'id') }), {
      ok: true,
      marketVersion: 2,
      generatedAt: isoNow(),
      item: {
        id: rowText(asset, 'id'),
        entryId: rowText(entry, 'id'),
        type: rowText(entry, 'type'),
        versionId: rowText(asset, 'version_id'),
        kind: rowText(asset, 'kind'),
        url: rowText(asset, 'url'),
        sha256: rowText(asset, 'sha256'),
        ...(rowOptionalText(asset, 'asset_name') ? { assetName: rowText(asset, 'asset_name') } : {}),
      },
    });
    assetW++;
    count++;
  }
  console.log('[build] assetDetails:', Date.now() - tAssets, 'ms', 'w=' + assetW, writeSummary(r2.stats.recentWrites.slice(assetWriteStart)));

  // list pages
  const t4 = Date.now();
  const listWriteStart = r2.stats.recentWrites.length;
  count += await buildAllListPages(snap, index, r2, registry);
  console.log('[build] listPages:', Date.now() - t4, 'ms', writeSummary(r2.stats.recentWrites.slice(listWriteStart)));
  console.log('[build] TOTAL:', Date.now() - t0, 'ms', 'objects=' + count, 'r2Writes=' + r2.stats.writes, 'jsonChars=' + r2.stats.jsonCharsWritten, 'stringifyMs=' + r2.stats.stringifyMs, 'putMs=' + r2.stats.putMs);
  return { ok: true, materialized: count };
}

async function buildAllListPages(snap: BuildSnapshot, index: ReturnType<typeof createBuildSnapshotIndex>, r2: MarketStore['r2'], registry: MarketStore['projectionRegistry'], affected?: Set<string>): Promise<number> {
  const pageSize = 100;
  let count = 0;
  const writes: Promise<string>[] = [];
  const reactionTotals = reactionTotalsByEntry(snap, index);
  const downloadsByEntry = downloadsByEntryId(index);
  const listScopes = buildListScopes(snap);
  const publicEntryIds = publicEntryIdSet(index);

  const sortFns: Record<SortKey, (a: Row, b: Row) => number> = {
    updated: (a, b) => rowText(b, 'updated_at').localeCompare(rowText(a, 'updated_at')),
    likes: (a, b) => {
      const aLikes = reactionTotals.get(rowText(a, 'id')) ?? 0;
      const bLikes = reactionTotals.get(rowText(b, 'id')) ?? 0;
      return bLikes - aLikes || rowText(b, 'updated_at').localeCompare(rowText(a, 'updated_at'));
    },
    downloads: (a, b) => {
      const aDownloads = downloadsByEntry.get(rowText(a, 'id')) ?? 0;
      const bDownloads = downloadsByEntry.get(rowText(b, 'id')) ?? 0;
      return bDownloads - aDownloads || rowText(b, 'updated_at').localeCompare(rowText(a, 'updated_at'));
    },
  };

  for (const list of listScopes) {
    for (const sort of SORTS) {
    const approved = snap.entries
      .filter((e) => rowText(e, 'state_code') === 'approved')
      .filter((entry) => publicEntryIds.has(rowText(entry, 'id')))
      .filter((entry) => !list.type || rowText(entry, 'type') === list.type)
      .filter((entry) => !list.categoryId || rowText(entry, 'category_id') === list.categoryId)
      .sort(sortFns[sort]);

    const totalPages = Math.max(1, Math.ceil(approved.length / pageSize));
    for (let page = 1; page <= totalPages; page++) {
      const slice = approved.slice((page - 1) * pageSize, page * pageSize);
      const originPage = !list.type && !list.categoryId && sort === 'downloads';
      if (affected && !originPage && !slice.some(entry => affected.has(rowText(entry, 'id')))) continue;
      const items = slice.map((entry) => buildEntryFromSnapshot(entry, snap, index));
      const key = registry.keyOf('list.page', { list, sort, page });
      writes.push(r2.writeJson(key, {
        ok: true, marketVersion: 2, generatedAt: isoNow(),
        list, sort, page, pageSize, total: approved.length, items,
      }));
      if (writes.length === 3) await Promise.all(writes.splice(0));
      count++;
    }
    }
  }

  await Promise.all(writes);
  return count;
}

async function buildEntryShards(
  snap: BuildSnapshot,
  index: ReturnType<typeof createBuildSnapshotIndex>,
  r2: MarketStore['r2'],
  registry: MarketStore['projectionRegistry'],
  shards: Set<string>,
): Promise<number> {
  const publicEntryIds = publicEntryIdSet(index);
  const entriesByShard = new Map<string, Row[]>();
  for (const shard of shards) entriesByShard.set(shard, []);
  for (const entry of snap.entries) {
    if (rowText(entry, 'state_code') !== 'approved') continue;
    const entryId = rowText(entry, 'id');
    if (!publicEntryIds.has(entryId)) continue;
    const shard = entryShardOf(entryId);
    const rows = entriesByShard.get(shard);
    if (rows) rows.push(entry);
  }

  let count = 0;
  const writes: Promise<string>[] = [];
  for (const [shard, entries] of entriesByShard) {
    const entriesById: Record<string, unknown> = {};
    for (const entry of entries) entriesById[rowText(entry, 'id')] = buildEntryFromSnapshot(entry, snap, index);
    writes.push(r2.writeJson(registry.keyOf('entry.shard', { shard }), {
      ok: true, marketVersion: 2, generatedAt: isoNow(), shard, entriesById,
    }));
    if (writes.length === 3) await Promise.all(writes.splice(0));
    count++;
  }
  await Promise.all(writes);
  return count;
}

function publicEntryIdSet(index: ReturnType<typeof createBuildSnapshotIndex>): Set<string> {
  return new Set(index.approvedVersionsByEntryId.keys());
}

async function rebuildEntry(env: MarketEnv, entryId: string): Promise<{ ok: true; materialized: number }> {
  const store = requireStore(env);
  const entry = await store.d1.getEntry(entryId);
  if (!entry) throw new MarketError('not_found', 'Entry not found', 404);
  const authorId = text(entry.publisher_id);
  const shard = entryShardOf(entryId);
  const pubShard = publisherShardOf(authorId);
  const plans: ProjectionPlan[] = [
    { projection: 'entry.shard', scope: { entryId } },
    { projection: 'private.publisherShard', scope: { shard: pubShard, authorId, entryId } },
    { projection: 'list.page', scope: { list: {}, sort: 'updated', page: 1 } },
  ];
  for (const plan of plans) await store.materialize(plan);
  return { ok: true, materialized: plans.length };
}

function parseScopeKey(scopeKey: string): Record<string, string> {
  const scope: Record<string, string> = {};
  for (const part of scopeKey.split('&')) {
    const eq = part.indexOf('=');
    if (eq > 0) scope[part.substring(0, eq)] = part.substring(eq + 1);
  }
  return scope;
}

function text(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

function buildListScopes(snap: BuildSnapshot): Array<{ type?: string; categoryId?: string }> {
  const scopes: Array<{ type?: string; categoryId?: string }> = [{}];
  const approved = snap.entries.filter((entry) => rowText(entry, 'state_code') === 'approved');
  const types = new Set<string>();
  const categories = new Set<string>();
  const typeCategories = new Set<string>();
  for (const entry of approved) {
    const type = rowText(entry, 'type');
    const categoryId = rowOptionalText(entry, 'category_id');
    if (type) types.add(type);
    if (categoryId) categories.add(categoryId);
    if (type && categoryId) typeCategories.add(`${type}\u0000${categoryId}`);
  }
  for (const type of [...types].sort()) scopes.push({ type });
  for (const categoryId of [...categories].sort()) scopes.push({ categoryId });
  for (const pair of [...typeCategories].sort()) {
    const [type, categoryId] = pair.split('\u0000');
    if (type && categoryId) scopes.push({ type, categoryId });
  }
  return scopes;
}

function reactionTotalsByEntry(snap: BuildSnapshot, index: ReturnType<typeof createBuildSnapshotIndex>): Map<string, number> {
  const result = new Map<string, number>();
  for (const [entryId, stats] of index.entryStatsByEntryId) {
    result.set(entryId, Number(stats.likes || 0));
  }
  return result;
}

function downloadsByEntryId(index: ReturnType<typeof createBuildSnapshotIndex>): Map<string, number> {
  const result = new Map<string, number>();
  for (const [entryId, stats] of index.entryStatsByEntryId) {
    result.set(entryId, Number(stats.downloads || 0));
  }
  return result;
}

function snapshotSummary(snap: BuildSnapshot): string {
  return `entries=${snap.entries.length} versions=${snap.versions.length} repos=${snap.repos.length} assets=${snap.assets.length} reactions=${snap.reactions.length} entryStats=${snap.entryStats.length} categories=${snap.categories.length} curations=${snap.curations.length}`;
}

function writeSummary(writes: R2WriteStat[]): string {
  if (writes.length === 0) return 'writes=0';
  const chars = writes.reduce((sum, item) => sum + item.chars, 0);
  const stringifyMs = writes.reduce((sum, item) => sum + item.stringifyMs, 0);
  const putMs = writes.reduce((sum, item) => sum + item.putMs, 0);
  const slowest = writes.reduce((best, item) => item.totalMs > best.totalMs ? item : best, writes[0]!);
  const largest = writes.reduce((best, item) => item.chars > best.chars ? item : best, writes[0]!);
  return `writes=${writes.length} chars=${chars} stringifyMs=${stringifyMs} putMs=${putMs} slowest=${slowest.totalMs}ms:${slowest.key} largest=${largest.chars}:${largest.key}`;
}

function entryShardOf(entryId: string): string {
  return scopeHash(entryId).substring(0, 2).toLowerCase();
}

function publisherShardOf(authorId: string): string {
  return scopeHash(authorId).substring(0, 2).toLowerCase();
}

function latestVersionsByAuthorEntry(versions: Row[]): Map<string, Row> {
  const result = new Map<string, Row>();
  for (const version of versions) {
    const authorId = rowText(version, 'publisher_id');
    const entryId = rowText(version, 'entry_id');
    if (!authorId || !entryId) continue;
    const key = authorEntryKey(authorId, entryId);
    const current = result.get(key);
    const createdAt = rowText(version, 'created_at');
    const currentCreatedAt = current ? rowText(current, 'created_at') : '';
    if (!current || createdAt > currentCreatedAt || (createdAt === currentCreatedAt && rowText(version, 'id') > rowText(current, 'id'))) {
      result.set(key, version);
    }
  }
  return result;
}

function authorEntryKey(authorId: string, entryId: string): string {
  return `${authorId}\u0000${entryId}`;
}

export function scopeHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}
