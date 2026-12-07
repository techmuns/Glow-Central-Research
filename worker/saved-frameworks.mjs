import { boundedJson } from '../public/js/data/family-book-contract.js';
import { SAVED_FRAMEWORKS_OBJECT, SF_REQUEST_BYTES } from '../public/js/data/saved-frameworks.js';
import { revalidate, tagged, withTag } from './http.mjs';

// GET  /api/saved-frameworks -> the desk's saved Framework filter sets (J1), conditionally (ETag / 304)
// POST /api/saved-frameworks -> { intents: [{ op: 'save'|'rename'|'delete', id, name?, cfg?, by? }] }
//
// GLOW-OWNED. Shared desk state held exactly as /api/framework is: never at the edge (`private`), a
// failure is never an empty list, a write is same-origin only and rate-limited on the shared
// watchlist's limiter under its own key prefix.

const fail = (reason, status, headers = {}) =>
  Response.json({ ok: false, reason }, { status, headers: { 'cache-control': 'no-store', ...headers } });

const sameOrigin = (request, url) =>
  request.headers.get('origin') === url.origin &&
  (!request.headers.get('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin');

export async function handleSavedFrameworks(request, env) {
  const url = new URL(request.url);
  if (!['GET', 'POST'].includes(request.method)) return fail('method', 405);
  if (!env.CAPTURE_REGISTRY) return fail('saved-frameworks-unavailable', 503);
  const store = env.CAPTURE_REGISTRY.getByName(SAVED_FRAMEWORKS_OBJECT);

  if (request.method === 'GET') {
    let snapshot;
    try {
      snapshot = await store.savedFrameworksSnapshot();
    } catch {
      return fail('saved-frameworks-unavailable', 503);
    }
    // No `checkedAt` in the tagged body: a stamped clock would give every response a new tag while
    // the record was identical, and the 304 this route exists to serve could never fire.
    const { body, tag } = withTag({ ok: true, ...snapshot });
    return revalidate(request, tagged(body, tag, 0, { 'cache-control': 'private, max-age=0, must-revalidate' }), 'shared');
  }

  if (!sameOrigin(request, url)) return fail('origin', 403);
  if (!env.SHARED_WATCHLIST_LIMITER) return fail('saved-frameworks-unavailable', 503);
  const limit = await env.SHARED_WATCHLIST_LIMITER.limit({ key: `saved-frameworks:${request.headers.get('cf-connecting-ip') || 'unknown'}` });
  if (!limit.success) return fail('rate-limit', 429, { 'retry-after': '60' });
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);

  let input;
  try {
    input = await boundedJson(new Response(request.body), SF_REQUEST_BYTES);
  } catch {
    return fail('invalid-request', 400);
  }

  let result;
  try {
    result = await store.savedFrameworksApply(input?.intents);
  } catch (error) {
    // A rejected BATCH is the caller's mistake and says so; a failed OBJECT is ours and retryable.
    if (/^Invalid saved-framework/.test(String(error?.message || ''))) return fail('invalid-request', 400);
    return fail('saved-frameworks-unavailable', 503);
  }
  return Response.json(
    { ok: true, ...result.snapshot, outcomes: result.outcomes, checkedAt: new Date().toISOString() },
    { headers: { 'cache-control': 'no-store' } },
  );
}
