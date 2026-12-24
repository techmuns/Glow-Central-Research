// /api/call-reading — what management said on a company's latest con-call. GLOW-OWNED.
//
//   GET  ?ticker=&company=&date=&url=   the SAVED reading of that transcript, or `state: 'none'`. Free.
//   POST { ticker, company, date, url } reads it if nobody has (one model call), and saves it for everyone.
//
// Only POST may cost a model call, and only from the dashboard's own page, so nothing a prefetcher or a link
// preview fires can start one. A failure always carries a reason; it is never an empty reading.
import { boundedJson } from '../public/js/data/family-book-contract.js';
import { CALL_READING_REQUEST_BYTES, callRequest } from '../public/js/data/call-reading-shared.js';
import { CALL_READING_OBJECT } from './call-reading-store.mjs';
import { sameOrigin } from './relevance-feedback.mjs';

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (reason, status) => json({ ok: false, reason }, status);

export async function handleCallReading(request, env) {
  const url = new URL(request.url);
  if (!env.CAPTURE_REGISTRY) return fail('read-unconfigured', 503);
  const object = () => env.CAPTURE_REGISTRY.getByName(CALL_READING_OBJECT);
  if (url.pathname === '/api/call-reading/status') {
    if (request.method !== 'GET') return fail('method', 405);
    try { return json(await object().callReadingStatus()); } catch { return fail('read-unavailable', 503); }
  }
  let input;
  if (request.method === 'GET') input = Object.fromEntries(['ticker', 'company', 'date', 'url'].map((k) => [k, url.searchParams.get(k)]));
  else if (request.method === 'POST') {
    if (!sameOrigin(request, url)) return fail('origin', 403);
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);
    try { input = await boundedJson(new Response(request.body), CALL_READING_REQUEST_BYTES); } catch { return fail('invalid-request', 400); }
  } else return fail('method', 405);
  try { callRequest(input || {}); } catch { return fail('invalid-request', 400); }
  if (request.method === 'POST') {
    if (!env.ANNOUNCEMENT_READ_LIMITER) return fail('read-unconfigured', 503);
    const limit = await env.ANNOUNCEMENT_READ_LIMITER.limit({ key: `call:${request.headers.get('cf-connecting-ip') || 'unknown'}` });
    if (!limit.success) return json({ ok: false, reason: 'rate-limited-local' }, 429, { 'retry-after': '60' });
  }
  try {
    // The stream keeps the connection open while a long transcript is read.
    if (request.method === 'POST' && request.headers.get('accept')?.includes('application/x-ndjson')) return await object().callReadingStream(input);
    const result = request.method === 'POST' ? await object().callReading(input) : await object().callReadingPeek(input);
    if (result?.ok === false) return fail(result.reason || 'read-unavailable', result.reason === 'invalid-request' ? 400 : 503);
    return json({ ...result, checkedAt: new Date().toISOString() });
  } catch (error) {
    console.error('[call-reading] the store failed:', error?.message || error);
    return fail('read-unavailable', 503);
  }
}
