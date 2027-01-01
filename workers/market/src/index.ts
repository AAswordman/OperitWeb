import { imageResponse } from './acceleration.js';
import { refreshAcceleration } from './build.js';
import { handleAuthGithub, requireAdminToken } from './auth.js';
import { handleGitHubOAuthCallback, handleGitHubOAuthClaim, handleGitHubOAuthComplete, handleGitHubOAuthStart } from './oauth.js';
import { createAgentRoutes } from './agent.js';
import { createBuildRoutes, fullBuildIfNeeded, incrementalBuild } from './build.js';
import { createEntryRoutes, rebuildPublisherSummaries } from './entry.js';
import { createInteractRoutes } from './interact.js';
import { MarketError, corsHeaders, fail, jsonResponse, withHeaders } from './shared.js';
import { createV1Routes } from './old.js';
import { createMarketStore } from './store/MarketStore.js';
import type { JsonObject, MarketEnv } from './types.js';

interface ScheduledControllerLike {
  cron?: string;
  scheduledTime?: number;
}
interface ExecutionContextLike {
  waitUntil?: (promise: Promise<unknown>) => void;
}

type CronLogStep = {
  name: string;
  startedAt: string;
  finishedAt?: string;
  ok?: boolean;
  durationMs?: number;
  result?: unknown;
  error?: { name: string; message: string; stack?: string };
};

type CronLog = {
  ok: boolean;
  cron: string;
  scheduledTime: number | null;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  steps: CronLogStep[];
  error?: { name: string; message: string; stack?: string };
};


const agent = createAgentRoutes();
const v1 = createV1Routes();

function ensureStore(env: MarketEnv): MarketEnv {
  if (!env.store) {
    env = { ...env };
    // Map CF binding names to the property names expected by MarketStore/downstream
    if (!env.db && (env as Record<string, unknown>).OPERIT_MARKET_DB) {
      env.db = (env as Record<string, unknown>).OPERIT_MARKET_DB as MarketEnv['db'];
    }
    env.store = createMarketStore(env);
  }
  return env;
}

export default {
  async fetch(request: Request, env: MarketEnv, ctx: ExecutionContextLike): Promise<Response> {
    const cors = corsHeaders(request);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    try {
      const url = new URL(request.url);
      const pathname = url.pathname;

      if (pathname.startsWith('/market-stats/agent/')) {
        return agent.handleAgentRequest(pathname, request, env);
      }

      if (pathname.startsWith('/oauth/github/')) {
        const result = await routeGitHubOAuth(pathname, request, env);
        const response = result instanceof Response ? result : jsonResponse(result);
        return withHeaders(response, cors);
      }

      if (pathname.startsWith('/market/v2/')) {
        const result = await routeV2(pathname, request, env, ctx);
        const response = result instanceof Response ? result : jsonResponse(result);
        return withHeaders(response, cors);
      }

      const result = await v1.handleFetch(request, env);
      const response = result instanceof Response ? result : jsonResponse(result as unknown as JsonObject);
      return withHeaders(response, cors);
    } catch (error) {
      const err = error instanceof MarketError ? error : new MarketError('server_error', error instanceof Error ? error.message : 'Unknown error', 500);
      const response = fail(err.code, err.message, err.status, err.details);
      return withHeaders(response, cors);
    }
  },

  async scheduled(controller: ScheduledControllerLike, env: MarketEnv, _ctx: ExecutionContextLike): Promise<void> {
    const log: CronLog = {
      ok: false,
      cron: controller.cron || '',
      scheduledTime: typeof controller.scheduledTime === 'number' ? controller.scheduledTime : null,
      startedAt: new Date().toISOString(),
      steps: [],
    };
    const started = Date.now();
    const storeEnv = ensureStore(env);
    const interact = createInteractRoutes();
    try {
      if (controller.cron === '40 */6 * * *') {
        await recordCronStep(log, 'refreshAcceleration', () => refreshAcceleration(storeEnv), env);
        log.ok = true;
        return;
      }
      if (controller.cron === '*/5 * * * *') {
        const scheduled = new Date(controller.scheduledTime ?? Date.now());
        if (scheduled.getUTCMinutes() === 0 && scheduled.getUTCHours() % 6 === 0) {
          log.ok = true;
          return;
        }
        await recordCronStep(log, 'incrementalBuild', () => incrementalBuild(storeEnv), env);
        log.ok = true;
        return;
      }
      await recordCronStep(log, 'aggregateV2Analytics', () => interact.aggregateV2Analytics(storeEnv), env);
      await recordCronStep(log, 'fullBuildIfNeeded', () => fullBuildIfNeeded(storeEnv), env);
      await recordCronStep(log, 'incrementalBuild', () => incrementalBuild(storeEnv), env);
      log.ok = true;
    } catch (error) {
      log.error = serializeError(error);
      throw error;
    } finally {
      log.finishedAt = new Date().toISOString();
      log.durationMs = Date.now() - started;
      await writeCronLog(env, log);
    }
  },
};

async function recordCronStep<T>(log: CronLog, name: string, run: () => Promise<T>, env?: MarketEnv): Promise<T> {
  const step: CronLogStep = { name, startedAt: new Date().toISOString() };
  const started = Date.now();
  log.steps.push(step);
  try {
    const result = await run();
    step.ok = true;
    step.result = result;
    return result;
  } catch (error) {
    step.ok = false;
    step.error = serializeError(error);
    throw error;
  } finally {
    step.finishedAt = new Date().toISOString();
    step.durationMs = Date.now() - started;
    if (env) {
      void writeCronLog(env, log).catch(() => {});
    }
  }
}

async function writeCronLog(env: MarketEnv, log: CronLog): Promise<void> {
  const bucket = env.MARKET_STATS_BUCKET;
  if (!bucket) throw new Error('MARKET_STATS_BUCKET binding is not configured');
  const body = JSON.stringify(log, null, 2);
  await bucket.put('market/v2/debug/cron/latest.json', body, { httpMetadata: { contentType: 'application/json' } });
  await bucket.put(`market/v2/debug/cron/${safeLogTimestamp(log.startedAt)}.json`, body, { httpMetadata: { contentType: 'application/json' } });
}

function serializeError(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      ...(error.stack ? { stack: error.stack } : {}),
    };
  }
  return { name: 'NonError', message: String(error) };
}

function safeLogTimestamp(value: string): string {
  return value.replace(/[^0-9A-Za-z._-]+/g, '-');
}

async function routeV2(pathname: string, request: Request, env: MarketEnv, ctx: ExecutionContextLike): Promise<Response | JsonObject> {
  const entries = createEntryRoutes();
  const interact = createInteractRoutes();
  const build = createBuildRoutes();
  const storeEnv = ensureStore(env);

  if (pathname === '/market/v2/auth/github' && request.method === 'POST') return handleAuthGithub(request, env) as Promise<JsonObject>;
  if (pathname === '/market/v2/publish' && request.method === 'POST') return entries.publish(request, storeEnv, ctx.waitUntil?.bind(ctx));
  if (pathname === '/market/v2/publish/proof' && request.method === 'POST') return entries.publishProof(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.includes('/versions') && request.method === 'POST') return entries.newVersion(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/resubmit') && request.method === 'POST') return entries.resubmitEntry(request, storeEnv);
  if (pathname.includes('/versions/') && pathname.endsWith('/resubmit') && request.method === 'POST') return entries.resubmitVersion(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/review/approve') && request.method === 'POST') return entries.reviewApprove(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/review/reject') && request.method === 'POST') return entries.reviewReject(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/review/changes') && request.method === 'POST') return entries.reviewRequestChanges(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/review/metadata') && request.method === 'POST') return entries.reviewMetadata(request, storeEnv);
  if (pathname === '/market/v2/admin/review/agent-key' && request.method === 'POST') return entries.reviewAgentKey(request, storeEnv);
  if (pathname.startsWith('/market/v2/admin/entries/') && pathname.endsWith('/moderation') && request.method === 'POST') {
    const result = await entries.moderateEntry(request, storeEnv);
    await incrementalBuild(storeEnv);
    return result;
  }
  if (pathname.includes('/entries/') && pathname.endsWith('/curation') && request.method === 'POST') return entries.curationSet(request, storeEnv);
  if (pathname === '/market/v2/admin/review/entries' && request.method === 'GET') return entries.reviewEntries(request, storeEnv);
  if (pathname === '/market/v2/admin/social-previews/refresh' && request.method === 'POST') return entries.refreshSocialPreviews(request, storeEnv);
  if (pathname.startsWith('/market/v2/admin/review/entries/') && request.method === 'GET') return entries.reviewEntryDetail(request, storeEnv);
  if (pathname.startsWith('/market/v2/my/entries/') && pathname.endsWith('/detail') && request.method === 'GET') return entries.myEntryDetail(request, storeEnv);
  if (pathname === '/market/v2/my/entries' && request.method === 'GET') return entries.myEntries(request, storeEnv);
  if (pathname.includes('/entries/') && request.method === 'PATCH') return entries.updateEntry(request, storeEnv);
  if (pathname.includes('/entries/') && request.method === 'DELETE') return entries.deleteEntry(request, storeEnv);
  if (pathname.includes('/versions/') && request.method === 'DELETE') return entries.deleteVersion(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/comments') && request.method === 'POST') return interact.addComment(request, storeEnv);
  if (pathname.startsWith('/market/v2/comments/') && request.method === 'PATCH') return interact.editComment(request, storeEnv);
  if (pathname.startsWith('/market/v2/comments/') && request.method === 'DELETE') return interact.deleteComment(request, storeEnv);
  if (pathname.includes('/entries/') && pathname.endsWith('/reactions') && request.method === 'POST') return interact.reactToEntry(request, storeEnv);
  if (pathname.includes('/assets/') && pathname.endsWith('/download')) return interact.downloadAsset(request, storeEnv);
  if (pathname === '/market/v2/notifications' && request.method === 'GET') return interact.listNotifications(request, storeEnv);
  if (pathname === '/market/v2/admin/refresh-acceleration' && request.method === 'POST') {
    await requireAdminToken(request, env);
    return refreshAcceleration(storeEnv, true);
  }
  if (pathname.startsWith('/market/v2/images/') && ['GET', 'HEAD'].includes(request.method)) {
    return imageResponse(request, pathname.slice('/market/v2/images/'.length));
  }
  if (pathname === '/market/v2/build' && request.method === 'POST') {
    await requireAdminToken(request, env);
    return build.buildR2(storeEnv);
  }
  if (pathname === '/market/v2/admin/cleanup-generated-logos' && request.method === 'POST') {
    await requireAdminToken(request, env);
    return build.cleanupGeneratedLogos(storeEnv);
  }
  if (pathname === '/market/v2/admin/incremental-build' && request.method === 'POST') {
    await requireAdminToken(request, env);
    return incrementalBuild(storeEnv);
  }
  if (pathname === '/market/v2/admin/rebuild-list' && request.method === 'POST') {
    await requireAdminToken(request, env);
    return build.rebuildList(storeEnv, request);
  }
  if (pathname === '/market/v2/admin/rebuild-publisher-summaries' && request.method === 'POST') {
    return rebuildPublisherSummaries(request, storeEnv);
  }

  if (pathname === '/market/v2/admin/v1-rebuild' && request.method === 'POST') {
    await requireAdminToken(request, env);
    await v1.handleScheduled(env);
    return { ok: true, message: 'v1 R2 regeneration triggered' };
  }
  throw new MarketError('not_found', 'Not found', 404);
}

async function routeGitHubOAuth(pathname: string, request: Request, env: MarketEnv): Promise<Response | JsonObject> {
  const oauthEnv = ensureStore(env);
  if (pathname === '/oauth/github/start' && request.method === 'POST') return handleGitHubOAuthStart(request, oauthEnv);
  if (pathname === '/oauth/github/callback' && request.method === 'GET') return handleGitHubOAuthCallback(request, oauthEnv);
  if (pathname === '/oauth/github/complete' && request.method === 'GET') return handleGitHubOAuthComplete(request);
  if (pathname === '/oauth/github/claim' && request.method === 'POST') return handleGitHubOAuthClaim(request, oauthEnv);
  throw new MarketError('not_found', 'Not found', 404);
}
