// worker/framework-answer.mjs — GENERATE the Framework AI answers for ONE company, ON DEMAND, and serve
// the shared result. GLOW-OWNED. This is the "Regenerate with AI" button's backend: it reads the company's
// own documents (financials, corporate announcements, con-call highlights, broker research — the same free
// committed feeds the scheduled batch runner reads), answers the five Framework questions with Bedrock
// (the upgraded framework-answer-shared.js prompt), validates the reply against the honesty contract, and
// saves it to the durable framework-answer:v1 object so every reader gets it for free thereafter.
//
// GET  /api/framework-answer?ticker=X  -> { ok, answer, generating } — the saved answer set (answers+gate)
//                                        if one has been generated, else answer:null, and whether a run is
//                                        in flight right now.
// GET  /api/framework-answer?list=1    -> { ok, answers: [{ ticker, model, answeredAt }] } — no payload.
// POST /api/framework-answer           -> { mode, ticker, name?, id?, force? }
//                                        mode 'generate' (default): claims the company (exclusive), then
//                                        reads its documents and runs the model. Returns { ok, answer,
//                                        generatedAt } when it produced one, { ok, started:false, since }
//                                        when another reader's run already holds it (wait for theirs), or
//                                        { ok:false, reason } (no-key / no-evidence / model-error / …).
//                                        'claim' / 'release' manage the exclusive run marker; 'seed'/'set'
//                                        exist for a future archive restore.
//
// SHARED STATE, same shape and reasons as /api/framework-idea: a GET is PRIVATE + ETagged (a repeat poll of
// an unchanged answer is a bodyless 304); a failed read travels with NO `answer` and ok:false, so a browser
// can never read "the store could not be reached" as "this company has no answer". The POST is same-origin
// only and rate-limited. The model call runs in `ctx.waitUntil` as well as being awaited, so a reader who
// closes the popup mid-run still gets the answer SAVED for the desk.

import { boundedJson } from '../public/js/data/family-book-contract.js';
import { revalidate, tagged, withTag } from './http.mjs';
import { FRAMEWORK_ANSWER_OBJECT, FRAMEWORK_ANSWER_MAX_BYTES, FRAMEWORK_ANSWER_TICKER } from './framework-answer-store.mjs';
import { SYSTEM_PROMPT, buildUserPrompt, buildResponseSchema, validateAnswers } from '../public/js/data/framework-answer-shared.js';
import { assembleEvidence, attachCallDocuments } from '../public/js/data/framework-evidence-shared.js';
import { answerModelCall } from './framework-answer-model.mjs';
import { webEvidenceFor } from './web-search.mjs';

const MODES = new Set(['generate', 'claim', 'release', 'seed', 'set']);
const fail = (reason, status) => Response.json({ ok: false, reason }, { status, headers: { 'cache-control': 'no-store' } });
const normTicker = (t) => String(t || '').trim().toUpperCase();
const validTicker = (t) => FRAMEWORK_ANSWER_TICKER.test(t);

const sameOrigin = (request, url) =>
  request.headers.get('origin') === url.origin &&
  (!request.headers.get('sec-fetch-site') || request.headers.get('sec-fetch-site') === 'same-origin');

// The committed feeds the generation reads, cached per-isolate for a short window so a burst of generations
// does not re-parse multi-MB files each time. The TTL keeps a long-lived isolate from serving an answer off
// yesterday's documents; the files themselves are refreshed out of band.
const FEED_TTL_MS = 60_000;
const FEED_CACHE = new Map();

async function readAsset(env, path) {
  const now = Date.now();
  const hit = FEED_CACHE.get(path);
  if (hit && now - hit.at < FEED_TTL_MS) return hit.data;
  if (!env.ASSETS) return null;
  try {
    const res = await env.ASSETS.fetch(new URL(path, 'https://assets.local'));
    if (!res.ok) return null;
    const data = await res.json();
    FEED_CACHE.set(path, { at: now, data });
    return data;
  } catch { return null; }
}

async function readRubric(env) {
  const fw = await readAsset(env, '/data/framework.json');
  return fw && Array.isArray(fw.criteria) && fw.criteria.length ? fw : null;
}

// The two most recent company-news archive months to read (the committed `company-news/<YYYY-MM>.json`
// files, each a flat `articles` array). Two months so a generation early in a month still sees recent news;
// a missing file resolves to null and simply contributes nothing.
function companyNewsMonths(now = Date.now(), n = 2) {
  const d = new Date(now);
  const out = [];
  for (let i = 0; i < n; i++) { out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`); d.setUTCMonth(d.getUTCMonth() - 1); }
  return out;
}

/** Assemble ONE company's evidence from the committed feeds — identical inputs to the scheduled batch
 *  (scripts/answer-framework.mjs), via the shared pure assembler, so the button and the cron agree. Plus an
 *  independent web-search governance pass as `extra` web evidence, which is OFF unless an operator enabled it
 *  (webSearchConfigured): disabled or failed, it contributes [] and the answer reads the company's own
 *  documents exactly as before. `name` sharpens the web query so results concern this company. */
async function assembleCompanyEvidence(env, ticker, name = null, now = Date.now()) {
  const months = companyNewsMonths(now);
  const [fund, ann, scans, brk, ...newsFiles] = await Promise.all([
    readAsset(env, '/data/funnel-fundamentals.json'),
    readAsset(env, '/data/screener-announcements.json'),
    readAsset(env, '/data/concall-scans.json'),
    readAsset(env, '/data/broker-reports.json'),
    ...months.map((m) => readAsset(env, `/data/company-news/${m}.json`)),
  ]);
  const fundArr = Array.isArray(fund) ? fund : fund?.companies || fund?.rows || [];
  const up = normTicker(ticker);
  const fundamentals = fundArr.find((f) => normTicker(f?.ticker) === up) || null;
  const announcements = ann?.rows || ann?.announcements || (Array.isArray(ann) ? ann : []);
  const concalls = scans?.rows || scans?.scans || (Array.isArray(scans) ? scans : []);
  // The broker file keeps its last 30 days; days 31-60 are a second file it names (19 Dec 2026). The
  // answer reads the whole window, as the batch runner (scripts/answer-framework.mjs) does.
  const brkOlder = brk?.olderFile === 'broker-reports-older.json' ? await readAsset(env, '/data/broker-reports-older.json') : null;
  const brokerIds = new Set((brk?.reports || []).map((r) => r?.id));
  const brokers = [...(brk?.reports || brk?.rows || (Array.isArray(brk) ? brk : [])),
    ...(Array.isArray(brkOlder?.reports) ? brkOlder.reports.filter((r) => !brokerIds.has(r?.id)) : [])];
  const news = newsFiles.flatMap((mm) => (Array.isArray(mm?.articles) ? mm.articles : []));
  const web = await webEvidenceFor(env, { company: name || up, ticker: up }).catch(() => ({ items: [], reason: 'error' }));
  const evidence = assembleEvidence({ ticker: up, fundamentals, announcements, concalls, brokers, news, extra: web.items });
  // F2: what the governance web search answered — 'ok', 'empty', 'disabled', or why it failed — saved with
  // the answer, so "did the web search run on this answer" is read off the answer itself.
  evidence.webSearch = { reason: web.reason || 'error', items: web.items.length, ...(web.status ? { status: web.status } : {}), ...(web.detail ? { detail: web.detail } : {}) };
  return evidence;
}

/** Read the company's documents, run the model, validate and SAVE. Returns { ok:true, answer } or
 *  { ok:false, reason }. Releases the claim on any failure so the next reader is not blocked. */
async function runGeneration(env, store, { ticker, name, id }) {
  const fw = await readRubric(env).catch(() => null);
  if (!fw) { await store.frameworkAnswerWrite('release', ticker, { id }).catch(() => {}); return { ok: false, reason: 'no-rubric' }; }
  let evidence;
  try { evidence = await assembleCompanyEvidence(env, ticker, name); }
  catch { await store.frameworkAnswerWrite('release', ticker, { id }).catch(() => {}); return { ok: false, reason: 'evidence-error' }; }
  if (!evidence.length) { await store.frameworkAnswerWrite('release', ticker, { id }).catch(() => {}); return { ok: false, reason: 'no-evidence' }; }

  let raw, model;
  try {
    ({ data: raw, model } = await answerModelCall({
      env, system: SYSTEM_PROMPT,
      user: buildUserPrompt({ company: name || ticker, ticker, criteria: fw.criteria, gate: fw.gate, evidence }),
      schema: buildResponseSchema(fw.criteria),
    }));
  } catch (err) {
    await store.frameworkAnswerWrite('release', ticker, { id }).catch(() => {});
    return { ok: false, reason: err?.reason || 'model-error' };
  }

  // LENIENT: salvage a mostly-good model reply (a scored criterion that forgot its citation becomes
  // unanswered, a malformed citation is dropped) rather than discarding the whole generation as
  // 'bad-answer'. The store still refuses a result with nothing scored, so an empty reply fails honestly.
  let v;
  try { v = attachCallDocuments(validateAnswers(raw, fw.criteria, { lenient: true }), evidence); }
  catch { await store.frameworkAnswerWrite('release', ticker, { id }).catch(() => {}); return { ok: false, reason: 'bad-answer' }; }

  const payload = {
    answers: v.answers, gate: v.gate, answerVersion: v.answerVersion, name: name || null,
    evidenceKinds: [...new Set(evidence.map((e) => e.kind))], sourceCount: evidence.length,
    webSearch: evidence.webSearch || null,
  };
  const saved = await store.frameworkAnswerWrite('set', ticker, { payload, model });
  if (!saved?.ok) return { ok: false, reason: saved?.reason || 'store-error' };
  return { ok: true, answer: { ...payload, model, answeredAt: saved.generatedAt }, generatedAt: saved.generatedAt };
}

export async function handleFrameworkAnswer(request, env, ctx = null) {
  const url = new URL(request.url);
  if (!['GET', 'POST'].includes(request.method)) return fail('method', 405);
  if (!env.FRAMEWORK_ANSWER) return fail('framework-answer-unavailable', 503);
  const store = env.FRAMEWORK_ANSWER.getByName(FRAMEWORK_ANSWER_OBJECT);

  if (request.method === 'GET') {
    let payload;
    try {
      if (url.searchParams.get('list') === '1') {
        payload = { ok: true, answers: (await store.frameworkAnswerList()) || [] };
      } else {
        const state = await store.frameworkAnswerState(url.searchParams.get('ticker') || '');
        payload = { ok: true, answer: state?.answer || null, generating: state?.generating || null };
      }
    } catch {
      return fail('framework-answer-unavailable', 503);
    }
    const { body, tag } = withTag(payload);
    return revalidate(request, tagged(body, tag, 0, { 'cache-control': 'private, max-age=0, must-revalidate' }), 'shared');
  }

  // POST
  if (!sameOrigin(request, url)) return fail('origin', 403);
  if (!env.FRAMEWORK_IDEA_LIMITER) return fail('framework-answer-unavailable', 503);
  const limit = await env.FRAMEWORK_IDEA_LIMITER.limit({ key: `fa:${request.headers.get('cf-connecting-ip') || 'unknown'}` });
  if (!limit.success) {
    return new Response(JSON.stringify({ ok: false, reason: 'rate-limit' }), {
      status: 429, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' },
    });
  }
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);

  let input;
  try { input = await boundedJson(new Response(request.body), FRAMEWORK_ANSWER_MAX_BYTES * 2 + 2_000); }
  catch { return fail('invalid-request', 400); }
  const mode = input?.mode === undefined ? 'generate' : input.mode;
  if (!MODES.has(mode)) return fail('mode', 400);
  const ticker = normTicker(input?.ticker);
  if (!validTicker(ticker)) return fail('invalid-ticker', 400);

  // The non-generating modes are plain DO writes (claim/release, and seed/set for a future archive restore).
  if (mode !== 'generate') {
    let result;
    try {
      result = await store.frameworkAnswerWrite(mode, ticker, {
        payload: input?.payload, model: input?.model, generatedAt: input?.generatedAt,
        id: typeof input?.id === 'string' ? input.id : null, force: input?.force === true,
      });
    } catch { return fail('framework-answer-unavailable', 503); }
    if (!result?.ok) return fail(result?.reason || 'invalid-request', 400);
    return Response.json(
      { ok: true, mode, ticker: result.ticker, generatedAt: result.generatedAt || null, since: result.since || null, acquired: result.acquired ?? null, applied: result.applied ?? null },
      { headers: { 'cache-control': 'no-store' } },
    );
  }

  // generate: claim first (exclusive), then read documents + run the model.
  const id = typeof input?.id === 'string' ? input.id : null;
  const name = typeof input?.name === 'string' ? input.name.slice(0, 120) : null;
  let claim;
  try { claim = await store.frameworkAnswerWrite('claim', ticker, { id, force: input?.force === true }); }
  catch { return fail('framework-answer-unavailable', 503); }
  if (!claim?.ok) return fail(claim?.reason || 'invalid-request', 400);
  if (claim.acquired === false) {
    // Another reader is already generating this company — nothing was spent here; wait for theirs.
    return Response.json({ ok: true, started: false, since: claim.since || null }, { headers: { 'cache-control': 'no-store' } });
  }

  const work = runGeneration(env, store, { ticker, name, id });
  if (ctx?.waitUntil) ctx.waitUntil(work.catch(() => {}));
  let result;
  try { result = await work; } catch { result = { ok: false, reason: 'generate-error' }; }
  return Response.json(
    result?.ok
      ? { ok: true, started: true, answer: result.answer, generatedAt: result.generatedAt || null }
      : { ok: false, reason: result?.reason || 'generate-error' },
    { headers: { 'cache-control': 'no-store' } },
  );
}
