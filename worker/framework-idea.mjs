import { boundedJson } from '../public/js/data/family-book-contract.js';
import { FRAMEWORK_IDEA_OBJECT, FRAMEWORK_IDEA_MAX_BYTES } from './framework-idea-store.mjs';
import { revalidate, tagged, withTag } from './http.mjs';
import { API as GITHUB_API, parseRepo } from './github-actions.mjs';

// GET  /api/framework-idea?ticker=X  -> { ok, idea, generating } — the shared Framework "5-Minute
//                                       Idea" report if one has been generated for the company (else
//                                       idea: null), and whether somebody is writing one right now
// GET  /api/framework-idea?list=1    -> { ok, ideas: [{ ticker, model, generatedAt }] } — no text;
//                                       what the GitHub archive job compares against its copy
// POST /api/framework-idea           -> { mode, ticker, text?, model?, generatedAt? }
//                                       mode 'set' (default) saves a fresh generation for everyone
//                                       (with `expect`: only while the row still holds that version,
//                                       else 409 stale),
//                                       'seed' offers a copy this device holds (insert-if-absent),
//                                       'claim' { id, force? } / 'release' { id } mark a generation as
//                                       started / abandoned; a claim is exclusive (acquired: false while
//                                       another reader's run holds) unless forced
//
// SHARED STATE, same shape and reasons as /api/peer-lists and /api/watchlist: a report any reader
// generated is served to all, so it is never held at the edge (a reader elsewhere must not edit a
// copy that has moved on). The GET is PRIVATE and ETagged — a repeat poll of an unchanged report is
// a bodyless 304. A failed read travels with NO `idea` payload and ok:false, so a browser can never
// read "the store could not be reached" as "this company has no report". The POST is same-origin
// only (an `/api/*` OPTIONS answers `access-control-allow-origin: *`, so a cross-site write does
// reach this check and must be refused here) and rate-limited.
//
// `onSaved(ticker)` runs after a write that changed the shared copy (a set, or a seed that landed).
// index.js wires it to the GitHub archive job, so every saved report is also committed to the
// repository — the durable backstop the browser reads when this store cannot answer.

const MODES = new Set(['set', 'seed', 'claim', 'release']);
const fail = (reason, status) => Response.json({ ok: false, reason }, { status, headers: { 'cache-control': 'no-store' } });

const sameOrigin = (request, url) =>
  request.headers.get('origin') === url.origin &&
  (!request.headers.get('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin');

export async function handleFrameworkIdea(request, env, ctx = null, { onSaved = null } = {}) {
  const url = new URL(request.url);
  if (!['GET', 'POST'].includes(request.method)) return fail('method', 405);
  if (!env.FRAMEWORK_IDEA) return fail('framework-idea-unavailable', 503);
  const store = env.FRAMEWORK_IDEA.getByName(FRAMEWORK_IDEA_OBJECT);

  if (request.method === 'GET') {
    let payload;
    try {
      if (url.searchParams.get('list') === '1') {
        payload = { ok: true, ideas: (await store.frameworkIdeaList()) || [] };
      } else {
        const state = await store.frameworkIdeaState(url.searchParams.get('ticker') || '');
        payload = { ok: true, idea: state?.idea || null, generating: state?.generating || null };
      }
    } catch {
      return fail('framework-idea-unavailable', 503);
    }
    const { body, tag } = withTag(payload);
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
    // The text is bounded in UTF-8 bytes; JSON escaping (newlines, quotes) can roughly double it on
    // the wire, so the body bound is twice the text bound plus room for the other fields.
    input = await boundedJson(new Response(request.body), FRAMEWORK_IDEA_MAX_BYTES * 2 + 2_000);
  } catch {
    return fail('invalid-request', 400);
  }
  const mode = input?.mode === undefined ? 'set' : input.mode;
  if (!MODES.has(mode)) return fail('mode', 400);

  let result;
  try {
    result = await store.frameworkIdeaWrite(mode, input?.ticker, {
      text: input?.text, model: input?.model, generatedAt: input?.generatedAt,
      id: typeof input?.id === 'string' ? input.id : null, force: input?.force === true,
      // Present only on a conditional re-save; `null` (no prior copy) is a real expectation.
      ...(input && Object.prototype.hasOwnProperty.call(input, 'expect') ? { expect: typeof input.expect === 'string' ? input.expect : null } : {}),
    });
  } catch {
    return fail('framework-idea-unavailable', 503);
  }
  if (result?.reason === 'stale') {
    return Response.json({ ok: false, reason: 'stale', generatedAt: result.generatedAt ?? null }, { status: 409, headers: { 'cache-control': 'no-store' } });
  }
  if (!result?.ok) return fail(result?.reason || 'invalid-request', 400);
  if ((mode === 'set' || (mode === 'seed' && result.applied)) && typeof onSaved === 'function') {
    try {
      const pending = onSaved(result.ticker);
      if (pending && typeof pending.then === 'function') {
        if (ctx?.waitUntil) ctx.waitUntil(pending.catch(() => {})); else pending.catch(() => {});
      }
    } catch { /* the archive is a backstop; the shared copy is already saved */ }
  }
  return Response.json(
    { ok: true, mode, ticker: result.ticker, generatedAt: result.generatedAt || null, since: result.since || null, applied: result.applied ?? null, acquired: result.acquired ?? null },
    { headers: { 'cache-control': 'no-store' } },
  );
}

// THE GITHUB ARCHIVE OF EVERY SAVED REPORT. After a save, start `framework-ideas-archive.yml`, which
// reads this route's list from a runner and commits each new or changed report to
// public/data/framework-ideas/ — so a report outlives anything that could happen to this object,
// and the browser has a committed copy to read when the store cannot answer.
//
// A DIRECT DISPATCH, WITH NO "IS ONE ALREADY RUNNING?" CHECK, ON PURPOSE. `dispatchWorkflow`
// declines while a run is in flight — right for a scrape, wrong here: a report saved while the
// archive run is already past its read would then wait for the six-hourly fallback. The workflow's own
// concurrency group (cancel-in-progress: false) keeps at most one run plus one pending, and the
// pending one reads everything saved meanwhile. One API call per save, under the token's existing
// "Actions: read and write" permission; the token never leaves the Worker.
export const FRAMEWORK_IDEAS_ARCHIVE_WORKFLOW = 'framework-ideas-archive.yml';

export function frameworkIdeaArchiver(env, { fetchImpl = fetch } = {}) {
  return async (ticker) => {
    const token = env?.GH_DISPATCH_TOKEN;
    if (!token) return { dispatched: false, reason: 'no-token' };
    let owner, repo;
    try { ({ owner, repo } = parseRepo(env.GH_REPO)); } catch { return { dispatched: false, reason: 'no-repo' }; }
    const base = env.GH_API_BASE || GITHUB_API;
    const ref = env.GH_REF || 'main';
    try {
      const res = await fetchImpl(`${base}/repos/${owner}/${repo}/actions/workflows/${FRAMEWORK_IDEAS_ARCHIVE_WORKFLOW}/dispatches`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          accept: 'application/vnd.github+json',
          'x-github-api-version': '2022-11-28',
          authorization: `Bearer ${token}`,
          'user-agent': 'glow-central-research-worker',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ ref, inputs: { source: 'auto' } }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 204 || res.ok) return { dispatched: true, ticker };
      console.warn(`framework-idea archive dispatch for ${ticker} answered HTTP ${res.status}`);
      return { dispatched: false, reason: `HTTP ${res.status}` };
    } catch (err) {
      console.warn(`framework-idea archive dispatch for ${ticker} failed: ${err?.message || err}`);
      return { dispatched: false, reason: 'unreachable' };
    }
  };
}
