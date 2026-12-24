// data/company-research.js — the browser half of the company research (worker/company-research.mjs).
// GLOW-OWNED. Asks for what the desk has already read about a company and, when a 5-Minute Idea is being
// written for one that has not been read, starts the reading and waits for it.
//
// The first reading of a company takes about four minutes (its annual report alone runs to hundreds of
// pages); after that it is saved for everybody. A wait that runs out is not a failure of the report: it is
// written from what is at hand, and says what was not read.
import { researchDue, researchSummary } from './company-research-shared.js';

const ROUTE = 'api/company-research';
export const WAIT_MS = 9 * 60_000;
export const POLL_MS = 12_000;
const held = new Map();       // ticker -> research
const inflight = new Map();   // ticker -> promise
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (t) => String(t || '').trim().toUpperCase();

export const RESEARCH_REASONS = Object.freeze({
  'no-reader': 'this deployment has no research reader',
  unconfigured: 'the research reader is not set up on this deployment',
  busy: 'other companies are being read just now; generate again in a few minutes',
  'day-limit': 'today’s limit of new companies has been reached; generate again tomorrow',
  timeout: 'the documents were still being read; generate again in a few minutes to include them',
  'tried-recently': 'the documents could not be read a short while ago; try again in half an hour',
  'not-read': 'the documents could not be read this time',
  unavailable: 'the research reader did not answer',
});
export const researchReason = (reason) => RESEARCH_REASONS[reason] || RESEARCH_REASONS.unavailable;

async function ask(ticker, { method = 'GET', watch = false, filedSince = null } = {}) {
  try {
    const res = method === 'POST'
      ? await fetch(ROUTE, { method, headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ ticker, ...(filedSince ? { filedSince } : {}) }), signal: AbortSignal.timeout(40_000) })
      : await fetch(`${ROUTE}?ticker=${encodeURIComponent(ticker)}${watch ? '&watch=1' : ''}`, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(40_000) });
    // A static origin has no Worker, so there is no reader at all: a supported mode, not a failure.
    if ([404, 405, 501].includes(res.status)) return { state: 'failed', reason: 'no-reader' };
    const body = /json/i.test(res.headers.get('content-type') || '') ? await res.json().catch(() => null) : null;
    if (body?.research) held.set(ticker, body.research);
    if (body?.ok !== true) return { state: 'failed', reason: body?.reason || 'unavailable' };
    return { state: body.state, reason: body.reason || null, since: body.since || null, lastRun: body.lastRun || null };
  } catch { return { state: 'failed', reason: 'unavailable' }; }
}

/** What the desk already holds, or null. Free: nothing is started. */
export async function savedResearch(symbol) {
  const ticker = norm(symbol);
  if (!held.has(ticker)) await ask(ticker);
  return held.get(ticker) || null;
}

/**
 * The research to write a report from: the saved one while it is current, else a new reading, waited for.
 * Always answers { research, reason, summary }; `research` may be an older one, or null with a reason.
 */
export function ensureResearch(symbol, { filedSince = null, waitMs = WAIT_MS, pollMs = POLL_MS } = {}) {
  const ticker = norm(symbol);
  if (!inflight.has(ticker)) inflight.set(ticker, run(ticker, { filedSince, waitMs, pollMs }).finally(() => inflight.delete(ticker)));
  return inflight.get(ticker);
}

async function run(ticker, { filedSince, waitMs, pollMs }) {
  const answer = (reason = null) => { const research = held.get(ticker) || null; return { research, reason: research ? null : reason, summary: researchSummary(research) }; };
  await savedResearch(ticker);
  if (!researchDue(held.get(ticker), { filedSince })) return answer();
  const before = held.get(ticker)?.updatedAt || null;
  let now = await ask(ticker, { method: 'POST', filedSince });
  if (now.state !== 'running') return answer(now.reason || 'not-read');
  const started = Date.parse(now.since) || 0;
  const until = Date.now() + waitMs;
  while (Date.now() < until) {
    await sleep(pollMs);
    now = await ask(ticker, { watch: true });
    if (now.state === 'running' || (now.state === 'failed' && now.reason !== 'no-reader')) continue;   // one missed look is not an answer
    if (held.get(ticker) && held.get(ticker).updatedAt !== before) return answer();
    // The run ended without a new file: it failed, or found nothing it had not already read.
    // GitHub may still be listing an older run, so only one that ended after this reading began counts.
    if (now.lastRun && Date.parse(now.lastRun.at) >= started) return answer('not-read');
  }
  return answer('timeout');
}

/** For tests. */
export function resetResearch() { held.clear(); inflight.clear(); }
