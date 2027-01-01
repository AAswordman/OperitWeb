import type { MarketStore, R2Backend } from './types.js';
import { MarketError } from './shared.js';
import type { EntryItem } from './store/renderers/entryBundle.js';

const repo = 'https://cnb.cool/luojiaping/OperitMarketCache/-/';
const raw = `${repo}git/raw/main/`;
const prefix = 'market/v2/acceleration/';
export const imageKey = `${prefix}images.json`;
const digest = /^[a-f0-9]{64}$/;
const filename = /^[a-f0-9]{64}\.(svg|png|jpg|webp|gif)$/;
type Images = Record<string, string>;

/** Fetch only the two fixed public indexes, never a mirror-provided redirect URL. */
async function readIndex(name: string) {
  const res = await fetch(raw + name, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const data = await res.json() as Record<string, { sha256: string; path: string }>;
  if (!data || Array.isArray(data) || !Object.keys(data).length) throw new Error(`Invalid ${name}`);
  return data;
}

/** Partition asset membership by digest so downloads read only one small R2 object. */
export async function syncIndexes(r2: R2Backend) {
  const [assets, pictures] = await Promise.all([readIndex('index.json'), readIndex('images.json')]);
  const images: Images = Object.create(null);
  for (const [url, item] of Object.entries(pictures)) {
    const file = item.path.slice('images/'.length);
    if (!filename.test(file) || !item.path.startsWith('images/') || file.slice(0, 64) !== item.sha256) throw new Error('Invalid image digest');
    images[url] = file;
  }
  const shards = Array.from({ length: 16 }, () => Object.create(null) as Record<string, string>);
  for (const [id, item] of Object.entries(assets)) {
    if (!digest.test(item.sha256)) throw new Error('Invalid asset digest');
    shards[parseInt(item.sha256.charAt(0), 16)]![id] = item.sha256;
  }
  await Promise.all(shards.map((items, i) => r2.writeJson(`${prefix}${i.toString(16)}.json`, items)));
  return { images, assets: Object.keys(assets).length };
}

/** Only accelerate the exact market-approved ID and hash pair. */
export async function downloadTarget(store: MarketStore, id: string, sha: string | undefined, source: string) {
  if (!sha || !digest.test(sha)) return source;
  const shard = await store.r2.readJson(`${prefix}${sha.charAt(0)}.json`) as Record<string, string> | null;
  return shard?.[id] === sha ? `${repo}lfs/${sha}` : source;
}

/** Copy display fields only. Ordinary hyperlinks and author input stay untouched. */
function project(entry: EntryItem, images: Images) {
  const image = (url: string) => images[url] ? `https://api.operit.app/market/v2/images/${images[url]}` : url;
  const inline = (text: string) => text.replace(/(!\[[^\]]*\]\(\s*<?|<img\b[^>]*?\bsrc\s*=\s*["'])(https:\/\/[^"'\s)>]+)/gi,
    (_, tag, url) => tag + image(url));
  const item = { ...entry };
  if (item.logoUrl) item.logoUrl = image(item.logoUrl);
  if (item.detail) item.detail = inline(item.detail);
  if (item.description) item.description = inline(item.description);
  return item;
}

/** Apply the same projection to full, incremental and individual public writes. */
export function publicProjections(r2: R2Backend, enabled: boolean): R2Backend {
  let lookup: Promise<Images | null> | undefined;
  return { ...r2, async writeJson(key, value) {
    const list = key.startsWith('market/v2/lists/');
    if (!list && !/^market\/v2\/entries\/[a-f0-9]{2}\.json$/.test(key)) return r2.writeJson(key, value);
    if (key.startsWith('market/v2/lists/all/downloads/')) {
      await r2.writeJson(key.replace('market/v2/', 'market/v2/origin/'), value);
    }
    if (!enabled) return r2.writeJson(key, value);
    lookup ??= r2.readJson(imageKey) as Promise<Images | null>;
    const images = await lookup;
    if (!images) return r2.writeJson(key, value);
    const page = value as { items: EntryItem[]; entriesById: Record<string, EntryItem> };
    if (list) return r2.writeJson(key, { ...page, items: page.items.map(item => project(item, images)) });
    const entriesById = Object.fromEntries(Object.entries(page.entriesById).map(([id, item]) => [id, project(item, images)]));
    return r2.writeJson(key, { ...page, entriesById });
  } };
}

/** CNB Raw forbids cross-origin embedding. Serve browser requests with isolated content. */
export async function imageResponse(request: Request, file: string) {
  if (!filename.test(file)) throw new MarketError('not_found', 'Unknown image', 404);
  const url = `${raw}images/${file}`;
  if (!request.headers.has('origin') && !request.headers.has('sec-fetch-mode')) {
    return new Response(null, {status: 302, headers: {location: url, 'cache-control': 'no-store'}});
  }
  const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new MarketError('not_found', 'Image unavailable', 404);
  const mime: Record<string, string> = {svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif'};
  return new Response(res.body, { headers: {
    'content-type': mime[file.slice(65)]!, 'cache-control': 'public, max-age=31536000, immutable',
    'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'", 'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'cross-origin',
  }});
}
