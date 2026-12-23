import { boundedJson } from '../public/js/data/family-book-contract.js';
import { CUSTOM_THEMES_OBJECT, CT_REQUEST_BYTES } from '../public/js/data/custom-themes-shared.js';
import { revalidate, tagged, withTag } from './http.mjs';

// GET  /api/custom-themes -> the desk's own themes (C4), conditionally (ETag / 304)
// POST /api/custom-themes -> { intents: [{ op: 'create', theme } | { op: 'delete', id }] }
//
// GLOW-OWNED. Shared desk state held exactly as /api/saved-frameworks is: never at the edge (`private`),
// a failure is never an empty list, a write is same-origin only and rate-limited on the shared watchlist's
// limiter under its own key prefix. A created theme starts the theme-tracker workflow (`onCreated`), whose
// own concurrency group and in-flight check keep it to one run; the hourly run builds it otherwise.

const fail = (reason, status, headers = {}) =>
  Response.json({ ok: false, reason }, { status, headers: { 'cache-control': 'no-store', ...headers } });

const sameOrigin = (request, url) =>
  request.headers.get('origin') === url.origin &&
  (!request.headers.get('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin');

export async function handleCustomThemes(request, env, { onCreated } = {}) {
  const url = new URL(request.url);
  if (!['GET', 'POST'].includes(request.method)) return fail('method', 405);
  if (!env.CAPTURE_REGISTRY) return fail('custom-themes-unavailable', 503);
  const store = env.CAPTURE_REGISTRY.getByName(CUSTOM_THEMES_OBJECT);

  if (request.method === 'GET') {
    let snapshot;
    try { snapshot = await store.customThemesSnapshot(); } catch { return fail('custom-themes-unavailable', 503); }
    const { body, tag } = withTag({ ok: true, ...snapshot });
    return revalidate(request, tagged(body, tag, 0, { 'cache-control': 'private, max-age=0, must-revalidate' }), 'shared');
  }

  if (!sameOrigin(request, url)) return fail('origin', 403);
  if (!env.SHARED_WATCHLIST_LIMITER) return fail('custom-themes-unavailable', 503);
  const limit = await env.SHARED_WATCHLIST_LIMITER.limit({ key: `custom-themes:${request.headers.get('cf-connecting-ip') || 'unknown'}` });
  if (!limit.success) return fail('rate-limit', 429, { 'retry-after': '60' });
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);

  let input;
  try { input = await boundedJson(new Response(request.body), CT_REQUEST_BYTES); } catch { return fail('invalid-request', 400); }

  let result;
  try {
    result = await store.customThemesApply(input?.intents);
  } catch (error) {
    const message = String(error?.message || '');
    if (/^Invalid custom theme/.test(message)) return Response.json({ ok: false, reason: 'invalid-request', message }, { status: 400, headers: { 'cache-control': 'no-store' } });
    return fail('custom-themes-unavailable', 503);
  }
  let build = null;
  // A created theme needs its tracker built; a restored company needs it rebuilt, because the file
  // published since its removal no longer carries its rows (G5).
  if (result.outcomes.some((o) => o.outcome === 'created' || o.outcome === 'restored') && onCreated) {
    try { build = await onCreated(); } catch (error) { build = { ok: false, reason: String(error?.message || 'dispatch-failed').slice(0, 80) }; }
  }
  return Response.json(
    { ok: true, ...result.snapshot, outcomes: result.outcomes, build, checkedAt: new Date().toISOString() },
    { headers: { 'cache-control': 'no-store' } },
  );
}

// A created theme should not wait for the hourly run. This starts the theme-tracker workflow directly —
// NOT through dispatchWorkflow's "is one already running?" guard, because a run already going may have
// read the theme list before this theme existed. The workflow's concurrency group queues one run behind
// it, so a burst of creates is still one extra run. The token, repository and workflow are fixed here.
export const THEME_TRACKER_WORKFLOW = 'theme-tracker.yml';
export function themeTrackerDispatcher(env, { fetchImpl = fetch } = {}) {
  return async () => {
    const token = env?.GH_DISPATCH_TOKEN;
    if (!token) return { dispatched: false, reason: 'no-token' };
    const m = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(String(env.GH_REPO || ''));
    if (!m) return { dispatched: false, reason: 'no-repo' };
    const base = env.GH_API_BASE || 'https://api.github.com';
    const res = await fetchImpl(`${base}/repos/${m[1]}/${m[2]}/actions/workflows/${THEME_TRACKER_WORKFLOW}/dispatches`, {
      method: 'POST', redirect: 'manual',
      headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', authorization: `Bearer ${token}`, 'user-agent': 'glow-central-research-worker', 'content-type': 'application/json' },
      body: JSON.stringify({ ref: env.GH_REF || 'main', inputs: { source: 'button' } }),
      signal: AbortSignal.timeout(8000),
    });
    return res.status === 204 || res.ok ? { dispatched: true } : { dispatched: false, reason: `HTTP ${res.status}` };
  };
}
