// /api/company-research — what the desk has read about one company: its annual report, presentations, what
// management promised on earlier calls, and the news. GLOW-OWNED, 24 December 2026.
//
//   GET  ?ticker=X            the saved research, or `state: 'none'`. Free.
//   GET  ?ticker=X&watch=1    the same while a reading runs: `state: 'running'` until it is committed.
//   POST { ticker, filedSince? }   start the reading (.github/workflows/company-research.yml) if it is due;
//                             `filedSince` is the day of the newest con-call or results the page knows of.
//
// The reading runs on GitHub because an annual report is 5-30 MB, and its result is a committed file. A
// deploy carries that file to the site some minutes later, so while a reader waits it is taken straight from
// the branch. Only POST may cost anything, only from the dashboard's own page, and never twice for a company
// already being read. The runner reads only companies in the dashboard's own lists and holds the daily limit
// (RESEARCH_PER_DAY); RUNS_PER_DAY here also counts the runs that failed. A failure always has a reason.
import { boundedJson } from '../public/js/data/family-book-contract.js';
import { TICKER_RE, researchFile, researchDue, RETRY_FAILED_MS } from '../public/js/data/company-research-shared.js';
import { COMPANY_RESEARCH_WORKFLOW, committedJson, isInFlight, latestRun, parseRepo, startRun } from './github-actions.mjs';
import { sameOrigin } from './relevance-feedback.mjs';

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (reason, status) => json({ ok: false, reason }, status);
/** At most this many companies are read at the same time; a fifth reader is told to come back. */
export const RESEARCH_AT_ONCE = 4;
/** A run that ended without research is not started again for this long: the same documents would fail again. */
export const RESEARCH_RETRY_MS = RETRY_FAILED_MS;
export const RUNS_PER_DAY = 60;
export const runTitle = (ticker) => `Company research: ${ticker}`;

const github = (env) => {
  if (!env.GH_DISPATCH_TOKEN) return null;
  try { return { token: env.GH_DISPATCH_TOKEN, ...parseRepo(env.GH_REPO), ref: env.GH_REF || 'main', ...(env.GH_API_BASE ? { base: env.GH_API_BASE } : {}) }; } catch { return null; }
};
const valid = (r, ticker) => (r && r.ticker === ticker && typeof r.updatedAt === 'string' ? r : null);

async function deployed(env, request, ticker) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(`/data/company-research/${encodeURIComponent(researchFile(ticker))}`, request.url)));
    if (!res.ok || !/json/i.test(res.headers.get('content-type') || '')) return null;
    return valid(await res.json(), ticker);
  } catch { return null; }
}
async function onBranch(cfg, ticker) { return valid(await committedJson(fetch, cfg, `public/data/company-research/${researchFile(ticker)}`), ticker); }
const newer = (a, b) => (!a ? b : !b ? a : a.updatedAt >= b.updatedAt ? a : b);
const ready = (research, extra = {}) => json({ ok: true, state: research ? 'ready' : 'none', research: research || null, ...extra });

export async function handleCompanyResearch(request, env) {
  const url = new URL(request.url);
  let ticker, filedSince = null;
  if (request.method === 'GET') ticker = url.searchParams.get('ticker');
  else if (request.method === 'POST') {
    if (!sameOrigin(request, url)) return fail('origin', 403);
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) return fail('content-type', 415);
    try { ({ ticker, filedSince = null } = (await boundedJson(new Response(request.body), 1024)) || {}); } catch { return fail('invalid-request', 400); }
  } else return fail('method', 405);
  ticker = String(ticker || '').toUpperCase();
  if (!TICKER_RE.test(ticker)) return fail('invalid-request', 400);
  if (filedSince !== null && !(/^\d{4}-\d{2}-\d{2}$/.test(filedSince) && Date.parse(filedSince) <= Date.now() + 86_400_000)) return fail('invalid-request', 400);
  // Looking is free for a reader, but each look past the deployed file asks GitHub: a script is slowed down.
  const allowed = async (key) => (await env.ANNOUNCEMENT_READ_LIMITER?.limit({ key: `${key}:${request.headers.get('cf-connecting-ip') || 'unknown'}` }))?.success !== false;

  const held = await deployed(env, request, ticker);
  const cfg = github(env);
  if (request.method === 'GET' && url.searchParams.get('watch') !== '1') {
    // A reading committed minutes ago may not be deployed yet: look on the branch before saying "none".
    if (held || !cfg || !(await allowed('research-look'))) return ready(held);
    try { return ready(await onBranch(cfg, ticker)); } catch { return ready(null); }
  }
  if (!cfg) return request.method === 'GET' ? ready(held) : fail('unconfigured', 503);
  try {
    if (request.method === 'POST') {
      if (!env.ANNOUNCEMENT_READ_LIMITER) return fail('unconfigured', 503);
      if (!(await allowed('research'))) return fail('rate-limited-local', 429);
    } else if (!(await allowed('research-watch'))) return fail('rate-limited-local', 429);
    const runs = await latestRun(fetch, cfg, COMPANY_RESEARCH_WORKFLOW, { perPage: 100 });
    const mine = runs.find((r) => r.title === runTitle(ticker));
    if (isInFlight(mine)) return json({ ok: true, state: 'running', since: mine.createdAt, research: held });
    const best = newer(held, await onBranch(cfg, ticker));
    if (request.method === 'GET') return ready(best, mine ? { lastRun: { conclusion: mine.conclusion, at: mine.updatedAt } } : {});
    if (best && !researchDue(best, { filedSince })) return ready(best);
    if (mine && Date.now() - Date.parse(mine.updatedAt) < RESEARCH_RETRY_MS) return ready(best, { reason: 'tried-recently' });
    if (runs.filter(isInFlight).length >= RESEARCH_AT_ONCE) return json({ ok: false, reason: 'busy', research: best }, 503);
    if (runs.filter((r) => Date.now() - Date.parse(r.createdAt) < 86_400_000).length >= RUNS_PER_DAY) return json({ ok: false, reason: 'day-limit', research: best }, 503);
    await startRun(fetch, cfg, COMPANY_RESEARCH_WORKFLOW, cfg.ref, { ticker });
    return json({ ok: true, state: 'running', since: new Date().toISOString(), research: best });
  } catch (error) {
    console.error('[company-research]', error?.code || error?.message);
    return json({ ok: false, reason: error?.code === 'rate-limited' ? 'busy' : 'unavailable', research: held }, 503);
  }
}
