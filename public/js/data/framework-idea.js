// data/framework-idea.js — the Framework "5-Minute Idea" detailed report, ONE COPY PER COMPANY FOR THE
// WHOLE DESK. GLOW-OWNED. The popup's drawing lives in ui/framework-idea-report.js; this module is the
// reading, saving and generating, so it can be tested without a page.
//
// A report costs a model call, so the rule is: generated once, read free by everybody after that, on
// every device. Three copies stand behind that, read in this order:
//
//   1. the LIVE SHARED STORE  (/api/framework-idea, the Worker's durable framework-idea:v1 object) —
//      where a report is saved the moment it is written;
//   2. the COMMITTED ARCHIVE  (data/framework-ideas/, written to git by framework-ideas-archive.yml
//      after every save) — read when the store cannot answer, or answers that it has nothing;
//   3. this DEVICE'S MIRROR   (localStorage) — painted instantly while the shared read is in flight,
//      and the only copy of a report written while the store was unreachable or not yet deployed.
//
// WHY IT IS BUILT THIS WAY — the first version (PR #1600) read the store and still sent every reader
// to "Generate": (a) any failed read was returned as "no report", so an outage, a 404 from a deploy
// that had not landed and a malformed answer all looked like an empty store; (b) the button was on
// screen before the read came back; (c) the save was one fire-and-forget POST whose every failure was
// swallowed; (d) a reader who closed the popup mid-run lost the report entirely — the stream was
// cancelled and nothing was saved; and (e) every report written before the store existed lived only in
// its writer's browser. So here: a read has FOUR answers and they are never merged (found / none /
// unreadable / no-store); a save retries and says whether it landed; a generation runs to completion
// and saves itself whatever the popup does; and a device holding a copy the desk lacks offers it.
import { holdAppReload } from '../core/app-updates.js';

export const IDEA_ROUTE = 'api/framework-idea';
export const ARCHIVE_DIR = 'data/framework-ideas';
// The Worker's own ticker rule (worker/framework-idea-store.mjs). A symbol outside it cannot be stored
// or archived, so the shared copy is not even asked for.
export const TICKER = /^[A-Z0-9][A-Z0-9&._-]{0,39}$/;
export const normTicker = (t) => String(t || '').trim().toUpperCase();
export const shareable = (t) => TICKER.test(normTicker(t));

const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
const NO_STORE_STATUS = new Set([404, 405, 501]);
const SAVE_BACKOFF_MS = [1200, 3500];

// ---- this device's mirror ---------------------------------------------------------------------
// `{ text, at, model?, unsaved?, base? }`. `unsaved: true` marks a report THIS device generated that
// the shared store has not confirmed — the one entry that must be offered again. `base` is the SERVER
// date of the shared copy that generation replaced (null if there was none): whether it may still
// replace the desk's copy is decided by that, never by this device's clock. Same key as before the
// shared store existed, so a report written then is found now and offered to the desk.
const LOCAL_KEY = (t) => `glow:fwd-idea:v1:${normTicker(t)}`;

export function readLocal(t) {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY(t)) || 'null');
    if (!v || typeof v.text !== 'string' || !v.text.trim()) return null;
    return { text: v.text, at: Number.isFinite(v.at) ? v.at : null, model: v.model || null, unsaved: v.unsaved === true,
      ...(v.unsaved === true && 'base' in v ? { base: v.base ?? null } : {}) };
  } catch { return null; }
}

export function writeLocal(t, { text, at, model = null, unsaved = false, base = undefined }) {
  try { localStorage.setItem(LOCAL_KEY(t), JSON.stringify({ text, at: at || Date.now(), model, ...(unsaved ? { unsaved: true, base: base ?? null } : {}) })); }
  catch { /* a private window or a full store: the shared copy is the record, this is a convenience */ }
}

const ideaOf = (raw, from) => (raw && typeof raw.text === 'string' && raw.text.trim()
  ? { text: raw.text, model: raw.model || null, generatedAt: raw.generatedAt || null, at: Date.parse(raw.generatedAt || '') || null, from }
  : null);

// ---- reading ----------------------------------------------------------------------------------

/** The committed archive's copy, or null. Its absence is not a failure — the archive is a backstop. */
export async function readArchive(t, { fetchImpl = fetch } = {}) {
  const ticker = normTicker(t);
  if (!shareable(ticker)) return null;
  try {
    // `x-sattva-refresh` is the service worker's explicit network-first path for /data/ (public/sw.js);
    // without it a returning browser is answered from an index cached before this report was committed.
    const fresh = { headers: { accept: 'application/json', 'x-sattva-refresh': '1' }, cache: 'no-cache' };
    const ir = await fetchImpl(`${ARCHIVE_DIR}/index.json`, fresh);
    if (!ir.ok) return null;
    const index = await ir.json();
    if (!index?.ideas?.[ticker]) return null;
    const fr = await fetchImpl(`${ARCHIVE_DIR}/${encodeURIComponent(ticker)}.json`, fresh);
    if (!fr.ok) return null;
    const file = await fr.json();
    return file?.ticker === ticker ? ideaOf(file, 'archive') : null;
  } catch { return null; }
}

/**
 * What the desk holds for this company. Exactly one of:
 *   { status: 'found', idea, live }          a saved copy (idea.from: 'store' | 'archive')
 *   { status: 'none', generating }           the store answered and holds none (generating: { since }
 *                                            while another reader's run is in flight)
 *   { status: 'unreadable', reason }         the store did not answer — NOT "there is none"
 *   { status: 'no-store', reason }           this deployment has no shared store at all
 * The archive is consulted for every answer but 'found', so a store that lost a row, a store that is
 * down and a deployment without one all still serve a committed report.
 */
export async function readIdea(t, { fetchImpl = fetch } = {}) {
  const ticker = normTicker(t);
  if (!shareable(ticker)) return { status: 'no-store', reason: 'symbol' };
  let live;
  try {
    const r = await fetchImpl(`${IDEA_ROUTE}?ticker=${encodeURIComponent(ticker)}`, { headers: { accept: 'application/json' }, cache: 'no-cache' });
    if (NO_STORE_STATUS.has(r.status)) live = { status: 'no-store', reason: `HTTP ${r.status}` };
    else if (!r.ok) live = { status: 'unreadable', reason: r.status === 429 ? 'busy' : `HTTP ${r.status}` };
    else {
      const b = await r.json().catch(() => null);
      if (!b || b.ok !== true || !Object.prototype.hasOwnProperty.call(b, 'idea')) live = { status: 'unreadable', reason: 'unexpected answer' };
      else if (ideaOf(b.idea, 'store')) live = { status: 'found', idea: ideaOf(b.idea, 'store'), live: 'found' };
      else live = { status: 'none', generating: b.generating && b.generating.since ? { since: b.generating.since } : null };
    }
  } catch { live = { status: 'unreadable', reason: 'network' }; }
  if (live.status === 'found') return live;

  const archived = await readArchive(ticker, { fetchImpl });
  if (archived) {
    // The store answered and lost it (or never had it): put the committed copy back for everyone.
    if (live.status === 'none') saveIdea(ticker, archived, { mode: 'seed', attempts: 1, fetchImpl }).catch(() => {});
    return { status: 'found', idea: archived, live: live.status, reason: live.reason || null };
  }
  return live;
}

// ---- writing ----------------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * POST to the shared store. mode 'set' (a fresh generation, overwrites) or 'seed' (insert-if-absent,
 * keeps `generatedAt`). `expect` (a set only) makes the replacement CONDITIONAL on the server: it
 * lands only while the row still holds that version (null: no row), else { ok: false, reason:
 * 'stale', current }. Retries a transient refusal; returns { ok, generatedAt, applied } or
 * { ok: false, reason, permanent }. Never throws.
 */
export async function saveIdea(t, { text, model = null, generatedAt = null }, { mode = 'set', expect = undefined, attempts = 3, fetchImpl = fetch, wait = sleep } = {}) {
  const ticker = normTicker(t);
  if (!shareable(ticker)) return { ok: false, reason: 'symbol', permanent: true };
  let reason = 'network';
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetchImpl(IDEA_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ mode, ticker, text, model, ...(mode === 'seed' && generatedAt ? { generatedAt } : {}), ...(mode === 'set' && expect !== undefined ? { expect } : {}) }),
      });
      const b = await r.json().catch(() => null);
      if (r.ok && b?.ok === true) return { ok: true, generatedAt: b.generatedAt || null, applied: b.applied !== false };
      if (r.status === 409 && b?.reason === 'stale') return { ok: false, reason: 'stale', current: b.generatedAt ?? null, permanent: true };
      reason = b?.reason || `HTTP ${r.status}`;
      if (NO_STORE_STATUS.has(r.status)) return { ok: false, reason: 'no-store', permanent: true };
      if (!RETRY_STATUS.has(r.status)) return { ok: false, reason, permanent: true };
    } catch { reason = 'network'; }
    if (i < attempts - 1) await wait(SAVE_BACKOFF_MS[i] ?? 5000);
  }
  return { ok: false, reason, permanent: false };
}

/**
 * Claim the generation for this company. Resolves { acquired: true } when this reader may generate,
 * { acquired: false, since } while another reader's run holds (do NOT generate — wait for it), or
 * { acquired: null } when the store could not say (unreachable, or no store): the reader asked for a
 * report, so it goes ahead and the save reconciles. Never throws.
 */
export async function claimIdea(t, { id = null, force = false, fetchImpl = fetch } = {}) {
  const ticker = normTicker(t);
  if (!shareable(ticker)) return { acquired: null };
  try {
    const r = await fetchImpl(IDEA_ROUTE, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ mode: 'claim', ticker, id, ...(force ? { force: true } : {}) }) });
    const b = await r.json().catch(() => null);
    if (r.ok && b?.ok === true && typeof b.acquired === 'boolean') return { acquired: b.acquired, since: b.since || null };
  } catch { /* unreachable: the reader's own request decides */ }
  return { acquired: null };
}
export function releaseIdea(t, { id = null, fetchImpl = fetch } = {}) {
  const ticker = normTicker(t);
  if (!shareable(ticker)) return Promise.resolve();
  return fetchImpl(IDEA_ROUTE, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ mode: 'release', ticker, id }) })
    .then(() => {}, () => {});
}
const claimId = () => {
  try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* older engine */ }
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
};

/**
 * Bring this device's copy and the desk's answer into line. Returns what to SHOW:
 *   { show: idea|local|null, sync: null | { mode, promise } }
 * — a report this device generated that the store has not confirmed is saved again (set) only where
 *   the desk holds nothing, or still holds EXACTLY the copy that generation replaced (`base`, a server
 *   date) — never on this device's clock, which can be ahead and would overwrite a newer desk copy.
 *   The re-save carries that expectation (`expect`) and the STORE enforces it in the same step as the
 *   write, because this read may be stale or from the archive; a refused re-save comes back 'stale';
 *   a copy the desk lacks altogether is offered (seed, original date kept); otherwise the desk's copy
 *   wins and is mirrored here.
 */
export function reconcile(t, local, read, { fetchImpl = fetch } = {}) {
  const ticker = normTicker(t);
  const shared = read?.status === 'found' ? read.idea : null;
  const replacesShared = !!(shared && local?.unsaved && 'base' in local && local.base === shared.generatedAt);
  if (shared && !replacesShared) {
    writeLocal(ticker, { text: shared.text, at: shared.at, model: shared.model });
    return { show: shared, sync: null };
  }
  if (!local) return { show: null, sync: null };
  const canWrite = read?.status === 'found' || read?.status === 'none';
  if (!canWrite) return { show: { ...local, from: 'device' }, sync: null };
  const mode = local.unsaved ? 'set' : 'seed';
  const expect = mode === 'set' ? (replacesShared ? local.base : null) : undefined;
  const promise = saveIdea(ticker, { text: local.text, model: local.model, generatedAt: local.at ? new Date(local.at).toISOString() : null }, { mode, expect, fetchImpl })
    .then((res) => {
      if (res.ok) writeLocal(ticker, { text: local.text, at: Date.parse(res.generatedAt || '') || local.at, model: local.model });
      return res;
    });
  return { show: { ...local, from: 'device' }, sync: { mode, promise } };
}

// ---- generating -------------------------------------------------------------------------------
// One run per company per page, held at module level so it OUTLIVES THE POPUP: closing it no longer
// cancels the stream (the call is already paid for) and the finished report is saved for the desk
// either way. Reopening the same company attaches to the run in flight instead of starting another.

const inflight = new Map();
export const inflightFor = (t) => inflight.get(normTicker(t)) || null;

/**
 * Start (or join) a generation. Returns the job: { status, text, result, saved, subscribe(fn) }.
 * status: 'starting' → 'writing' → 'saving' → 'saved' | 'unsaved', or 'failed' / 'unconfigured', or
 * 'busy' (another reader holds the claim — nothing was generated; `since` says when theirs began).
 * `base` is the server date of the shared copy this run replaces (null if none); `force` overrides
 * another reader's claim — the reader's explicit "Generate anyway".
 * `writer` is ai-insights-live.js's writeIdea (injected for tests).
 */
export function generateIdea({ ticker, name, base = null, force = false }, { writer = null, fetchImpl = fetch, wait = sleep } = {}) {
  const t = normTicker(ticker);
  const held = inflight.get(t);
  if (held) return held;
  const listeners = new Set();
  const id = claimId();
  const job = {
    ticker: t, status: 'starting', stage: null, text: '', result: null, saved: null, startedAt: Date.now(),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  const notify = () => listeners.forEach((fn) => { try { fn(job); } catch { /* a closed popup's painter */ } });
  inflight.set(t, job);
  job.done = (async () => {
    // CLAIM FIRST, AND ONLY GENERATE ON THE CLAIM. Two readers pressing Generate in the same moment
    // must not both pay: the store grants the claim to one, and the other waits for that run
    // ('busy'). Landing it before the run also means it can never arrive after the save it announces.
    // Bounded: a store that cannot answer must not hold up a reader who asked for a report.
    let timer;
    const claim = await Promise.race([
      claimIdea(t, { id, force, fetchImpl }),
      new Promise((r) => { timer = setTimeout(() => r({ acquired: null }), 3000); }),
    ]);
    clearTimeout(timer);
    if (claim.acquired === false) {
      job.status = 'busy';
      job.since = claim.since;
      notify();
      return job;
    }
    job.status = 'writing'; notify();
    let res;
    try {
      const write = writer || (await import('./ai-insights-live.js')).writeIdea;
      res = await write({ ticker: t, name, isCurrent: () => true, onText: (text) => { job.text = text; notify(); }, onStage: (stage) => { job.stage = stage; notify(); } });
    } catch { res = { status: 'error', message: '' }; }
    job.result = res;
    if (res?.status !== 'ok' || !res.text) {
      releaseIdea(t, { id, fetchImpl });
      job.status = res?.status === 'unconfigured' ? 'unconfigured' : 'failed';
      notify();
      return job;
    }
    const at = Date.now();
    job.text = res.text;
    writeLocal(t, { text: res.text, at, model: res.model || null, unsaved: true, base });
    job.status = 'saving'; notify();
    const saved = await saveIdea(t, { text: res.text, model: res.model || null }, { mode: 'set', fetchImpl, wait });
    job.saved = saved;
    if (saved.ok) writeLocal(t, { text: res.text, at: Date.parse(saved.generatedAt || '') || at, model: res.model || null });
    job.status = saved.ok ? 'saved' : 'unsaved';
    job.generatedAt = saved.ok ? (Date.parse(saved.generatedAt || '') || at) : at;
    notify();
    return job;
  })().finally(() => { inflight.delete(t); });
  // A report being written must finish and save before a new release reloads this tab.
  holdAppReload(job.done);
  return job;
}
