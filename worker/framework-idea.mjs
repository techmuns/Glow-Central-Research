import { boundedJson } from '../public/js/data/family-book-contract.js';
import { FRAMEWORK_IDEA_OBJECT, FRAMEWORK_IDEA_MAX_BYTES } from './framework-idea-store.mjs';
import { revalidate, tagged, withTag } from './http.mjs';

// GET  /api/framework-idea?ticker=X  -> the shared Framework "5-Minute Idea" detailed report, if one
//                                       has been generated for the company, else { idea: null }
// POST /api/framework-idea           -> { ticker, text, model? } saves (or overwrites) it for everyone
//
// SHARED STATE, same shape and reasons as /api/peer-lists and /api/watchlist: a report any reader
// generated is served to all, so it is never held at the edge (a reader elsewhere must not edit a
// copy that has moved on). The GET is PRIVATE and ETagged — a repeat poll of an unchanged report is
// a bodyless 304. A failed read travels with NO `idea` payload and ok:false, so a browser can never
// read "the store could not be reached" as "this company has no report". The POST is same-origin
// only (an `/api/*` OPTIONS answers `access-control-allow-origin: *`, so a cross-site write does
// reach this check and must be refused here) and rate-limited.

const fail = (reason, status) => Response.json({ ok: false, reason }, { status, headers: { 'cache-control': 'no-store' } });

const sameOrigin = (request, url) =>
  request.headers.get('origin') === url.origin &&
  (!request.headers.get('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin');

export async function handleFrameworkIdea(request, env) {
  const url = new URL(request.url);
  if (!['GET', 'POST'].includes(request.method)) return fail('method', 405);
  if (!env.FRAMEWORK_IDEA) return fail('framework-idea-unavailable', 503);
  const store = env.FRAMEWORK_IDEA.getByName(FRAMEWORK_IDEA_OBJECT);

  if (request.method === 'GET') {
    let idea;
    try {
      idea = await store.frameworkIdeaGet(url.searchParams.get('ticker') || '');
    } catch {
      return fail('framework-idea-unavailable', 503);
    }
    const { body, tag } = withTag({ ok: true, idea: idea || null });
    return revalidate(request, tagged(body, tag, 0, { 'cache-control': 'private, max-age=0, must-revalidate' }), 'shared');
  }

  if (!sameOrigin(request, url)) return fail('origin', 403);
  if (!env.FRAMEWORK_IDEA_LIMITER) return fail('framework-idea-unavailable', 503);
  const limit = await env.FRAMEWORK_IDEA_LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
  if (!limit.success) {
    return new Response(JSON.stringify({ ok: false, reason: 'rate-limit' }), {
      status: 429,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' },
    });
  }
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);

  let input;
  try {
    input = await boundedJson(new Response(request.body), FRAMEWORK_IDEA_MAX_BYTES + 2_000);
  } catch {
    return fail('invalid-request', 400);
  }

  let result;
  try {
    result = await store.frameworkIdeaSet(input?.ticker, { text: input?.text, model: input?.model });
  } catch {
    return fail('framework-idea-unavailable', 503);
  }
  if (!result?.ok) return fail(result?.reason || 'invalid-request', 400);
  return Response.json(
    { ok: true, ticker: result.ticker, generatedAt: result.generatedAt },
    { headers: { 'cache-control': 'no-store' } },
  );
}
