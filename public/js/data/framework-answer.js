// data/framework-answer.js — the browser half of the ON-DEMAND Framework AI answers (the "Regenerate
// with AI" button). GLOW-OWNED. Reading and generating only; the model call itself runs on the Worker
// (worker/framework-answer.mjs), which reads the company's documents, answers the five questions with
// Bedrock and SAVES the result for the whole desk — so a company generated once is read free by everyone
// after that, on every device.
//
// A read has four answers and they are never merged (found / none / unreadable / no-store), the same
// discipline as data/framework-idea.js: a failed read is NOT "no answer", so an outage can never read as a
// company that has nothing. Generation is a Worker round-trip (it both awaits the model and finishes it in
// waitUntil), so the happy path returns the answer directly; a run another reader already holds, or a slow
// run the browser stops waiting on, falls through to polling the GET for the saved result.

export const ANSWER_ROUTE = 'api/framework-answer';
export const TICKER = /^[A-Z0-9][A-Z0-9&._-]{0,39}$/;
export const normTicker = (t) => String(t || '').trim().toUpperCase();
export const shareable = (t) => TICKER.test(normTicker(t));

const NO_STORE_STATUS = new Set([404, 405, 501]);
const POLL_MS = 6000;
const POST_TIMEOUT_MS = 70_000;   // the Worker's own model timeout is 60s; give it margin, then poll
const POLL_DEADLINE_MS = 120_000; // stop waiting on a run eventually, whoever is running it
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The saved answer for a company, or why there is none. Exactly one of:
 *   { status: 'found', answer, generating }   answer = { answers, gate, model, answeredAt, … }
 *   { status: 'none', generating }            the store answered and holds none
 *   { status: 'unreadable', reason }          the store did not answer — NOT "there is none"
 *   { status: 'no-store', reason }            this deployment has no shared answer store
 */
export async function readAnswer(ticker, { fetchImpl = fetch } = {}) {
  const t = normTicker(ticker);
  if (!shareable(t)) return { status: 'no-store', reason: 'symbol' };
  try {
    const r = await fetchImpl(`${ANSWER_ROUTE}?ticker=${encodeURIComponent(t)}`, { headers: { accept: 'application/json' }, cache: 'no-cache' });
    if (NO_STORE_STATUS.has(r.status)) return { status: 'no-store', reason: `HTTP ${r.status}` };
    if (!r.ok) return { status: 'unreadable', reason: r.status === 429 ? 'busy' : `HTTP ${r.status}` };
    const b = await r.json().catch(() => null);
    if (!b || b.ok !== true || !Object.prototype.hasOwnProperty.call(b, 'answer')) return { status: 'unreadable', reason: 'unexpected' };
    if (b.answer && b.answer.answers) return { status: 'found', answer: b.answer, generating: b.generating || null };
    return { status: 'none', generating: b.generating && b.generating.since ? { since: b.generating.since } : null };
  } catch { return { status: 'unreadable', reason: 'network' }; }
}

// One run per company per page, so reopening a company mid-generation attaches to the run rather than
// starting another.
const inflight = new Map();
export const inflightFor = (t) => inflight.get(normTicker(t)) || null;

/**
 * Start (or join) a generation for one company. Returns a job { ticker, status, answer, reason, since,
 * subscribe(fn) } whose status moves 'starting' → 'generating' → 'done' | 'busy' | 'failed' |
 * 'unconfigured' | 'no-store'. `force` overrides another reader's claim (the explicit "Regenerate anyway").
 */
export function generateAnswer({ ticker, name, force = false }, { fetchImpl = fetch, wait = sleep } = {}) {
  const t = normTicker(ticker);
  const held = inflight.get(t);
  if (held && !force) return held;
  const listeners = new Set();
  const job = { ticker: t, status: 'starting', answer: null, reason: null, since: null, startedAt: Date.now(),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
  const notify = () => listeners.forEach((fn) => { try { fn(job); } catch { /* a closed popup's painter */ } });
  inflight.set(t, job);

  const finish = () => { if (job.status === 'done' && job.answer) announceAnswer(t, job.answer); };
  job.done = (async () => {
    if (!shareable(t)) { job.status = 'no-store'; job.reason = 'symbol'; notify(); return job; }
    let posted = null;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), POST_TIMEOUT_MS);
    try {
      const r = await fetchImpl(ANSWER_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ mode: 'generate', ticker: t, ...(name ? { name } : {}), ...(force ? { force: true } : {}) }),
        signal: ctl.signal,
      });
      const b = await r.json().catch(() => null);
      if (NO_STORE_STATUS.has(r.status)) { job.status = 'no-store'; job.reason = `HTTP ${r.status}`; notify(); return job; }
      if (r.ok && b?.ok === true) posted = b;
      else job.reason = b?.reason || `HTTP ${r.status}`;
    } catch { posted = null; /* network or browser timeout → poll for the saved result below */ }
    finally { clearTimeout(timer); }

    if (posted) {
      if (posted.started === true && posted.answer?.answers) { job.status = 'done'; job.answer = posted.answer; notify(); return job; }
      if (posted.started === false) { job.since = posted.since || null; job.status = 'generating'; notify(); /* another reader holds it — poll */ }
      // started true but no answer in the body (unexpected) → fall through to poll
    } else if (job.reason) {
      // A definite failure reason from the Worker (not a browser timeout).
      job.status = ['no-key', 'bad-config'].includes(job.reason) ? 'unconfigured' : 'failed';
      notify();
      return job;
    }

    // Poll the GET until the saved answer lands (our own run finishing in waitUntil, or another reader's).
    if (job.status !== 'generating') { job.status = 'generating'; notify(); }
    const deadline = Date.now() + POLL_DEADLINE_MS;
    while (Date.now() < deadline) {
      await wait(POLL_MS);
      const read = await readAnswer(t, { fetchImpl });
      if (read.status === 'found' && read.answer?.answers) { job.status = 'done'; job.answer = read.answer; notify(); return job; }
      if (read.status === 'none' && !read.generating) { job.status = 'failed'; job.reason = job.reason || 'gone'; notify(); return job; }
      // 'unreadable', or still generating → keep polling
    }
    job.status = 'failed'; job.reason = job.reason || 'timeout'; notify();
    return job;
  })().finally(() => { inflight.delete(t); finish(); });

  return job;
}

// A finished answer is announced on the page, so a list already on screen (the Framework screener) shows
// the AI score at once rather than the quick score it painted before (client call, 10 Dec 2026: Cupid
// read 9/10 on the list after its AI read said 7/10).
export const ANSWER_EVENT = 'glow:framework-answer';
export function announceAnswer(ticker, answer) {
  try { globalThis.dispatchEvent?.(new CustomEvent(ANSWER_EVENT, { detail: { ticker: normTicker(ticker), answer } })); } catch { /* no DOM */ }
}

/** The later of two answers for one company, by its own answeredAt; a dateless one never wins. Pure. */
export function newerAnswer(a, b) {
  const ta = Date.parse(a?.answeredAt || ''), tb = Date.parse(b?.answeredAt || '');
  if (!Number.isFinite(tb)) return a || null;
  if (!Number.isFinite(ta)) return b;
  return tb > ta ? b : a;
}

/**
 * The desk's on-demand answers (the popup's Generate button, saved in the shared store) that are NEWER
 * than the ones `have` holds (company key → record, i.e. framework-answers.json's companies). One list
 * read, then EVERY newer answer, newest first, read `limit` at a time (four in flight) until none is left
 * or `max` have been read — a whole-universe batch saves hundreds, and stopping at the newest 40 left
 * the rest on their quick scores until the next file rebuild (Codex review, PR #1683). `onBatch(found)` is
 * called after each batch so the list can repaint as answers land. A failed read returns {} — the list
 * keeps what it has, never an empty set.
 */
export async function newerStoreAnswers(have, { limit = 40, max = 600, onBatch = null, fetchImpl = fetch } = {}) {
  let list;
  try {
    const r = await fetchImpl(`${ANSWER_ROUTE}?list=1`, { headers: { accept: 'application/json' }, cache: 'no-cache' });
    if (!r.ok) return {};
    list = await r.json().catch(() => null);
  } catch { return {}; }
  if (!list?.ok || !Array.isArray(list.answers)) return {};
  const wanted = list.answers
    .map((row) => ({ t: normTicker(row?.ticker), at: Date.parse(row?.answeredAt || '') }))
    .filter((x) => shareable(x.t) && Number.isFinite(x.at) && !(Date.parse(have?.[x.t]?.answeredAt || '') >= x.at))
    .sort((a, b) => b.at - a.at)
    .slice(0, max);
  const out = {};
  const size = Math.max(1, limit);
  for (let i = 0; i < wanted.length; i += size) {
    const found = {};
    const batch = wanted.slice(i, i + size);
    for (let j = 0; j < batch.length; j += 4) {
      const reads = await Promise.all(batch.slice(j, j + 4).map(({ t }) => readAnswer(t, { fetchImpl }).then((read) => [t, read])));
      for (const [t, read] of reads) if (read.status === 'found' && read.answer?.answers) found[t] = { ticker: t, ...read.answer };
    }
    Object.assign(out, found);
    if (onBatch && Object.keys(found).length) { try { onBatch(found); } catch { /* a repaint failure never stops the read */ } }
  }
  return out;
}
