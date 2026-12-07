// core/saved-frameworks.js — THE BROWSER HALF OF THE DESK'S SAVED FRAMEWORKS (J1). GLOW-OWNED.
//
// The list is shared by the whole desk (/api/saved-frameworks); this module is the transport and the
// device's working copy, on the same rules as core/framework.js:
//   • an edit is an INTENT, applied here at once and POSTed for the server to apply to the list as it
//     now is — never the whole list written back, which would delete a colleague's save;
//   • a FAILED read is never an empty list — the device copy stays, and `origin()` says whether what
//     is shown was confirmed this session (`live`), kept from an earlier visit (`store`) or only saved
//     here so far (`local`);
//   • it never throws; a static origin (no Worker) keeps every save on this device.
// Which saved framework is SELECTED stays per device (the funnel tab holds it).
//
// THE OUTBOX IS SHARED BY EVERY TAB OF THIS BROWSER. Each queued edit carries its own `qid`; every
// change to the queue re-reads it from storage first and touches only its own entries, so two tabs
// saving during an outage both keep their edit, and an edit acknowledged by one tab is removed by id
// without disturbing another tab's. With storage off, the queue lives in this tab's memory alone.
import { savedIntent, applySavedIntents, readSaved, SAVED_KEY, SF_REQUEST_BYTES, SF_INTENT_BATCH } from '../data/saved-frameworks.js';

const API = '/api/saved-frameworks';
const MIRROR = 'glow:saved-frameworks:v1';
const OUTBOX = 'glow:saved-frameworks:outbox:v1';
const MIGRATED = 'glow:saved-frameworks:migrated:v1';
const REFUSALS = 'glow:saved-frameworks:refused:v1';

let server = { items: [], revision: 0, updatedAt: null };
let outbox = [];        // this tab's latest view of the shared queue
let confirmed = false;
let started = false;
const listeners = new Set();
const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const storageOn = () => { try { const k = 'glow:sf:probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch { return false; } };
const emit = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.error('[saved-frameworks] listener failed', e); } } };
const newQid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const strip = ({ qid, ...intent }) => intent;

export const onSavedFrameworksChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** The list as this device should show it: the shared list with this browser's unsent edits applied. */
export const savedFrameworks = () => applySavedIntents(server.items || [], outbox);
export const pendingCount = () => outbox.length;
export const origin = () => (confirmed ? 'live' : (server.items || []).length ? 'store' : outbox.length ? 'local' : 'empty');

/**
 * The queue as it stands now: every tab's stored pending edits, plus any of this tab's edits that
 * storage refused (full, or switched off), which stay in this tab's memory rather than vanish.
 */
let localOnly = new Map(); // qid -> intent this tab could not persist
function readQueue() {
  let stored = [];
  if (storageOn()) {
    const raw = readLS(OUTBOX);
    const valid = (Array.isArray(raw) ? raw : []).filter((i) => { try { savedIntent(i); return true; } catch { return false; } });
    let changed = false;
    stored = valid.map((i) => (i.qid ? i : (changed = true, { ...i, qid: newQid() })));
    if (changed) writeLS(OUTBOX, stored);
  }
  const ids = new Set(stored.map((i) => i.qid));
  return [...stored, ...[...localOnly.values()].filter((i) => !ids.has(i.qid))];
}
function writeQueue(q) {
  // A successful write holds the whole queue; a refused one keeps it in this tab, never drops it.
  if (storageOn() && writeLS(OUTBOX, q)) localOnly = new Map();
  else localOnly = new Map(q.map((i) => [i.qid, i]));
  outbox = q;
}
function enqueue(items) { writeQueue([...readQueue(), ...items]); }
function dequeue(qids) { writeQueue(readQueue().filter((i) => !qids.has(i.qid))); }

function adopt(data) {
  if (!data || !Array.isArray(data.items)) return;
  if (Number.isFinite(data.revision) && Number.isFinite(server.revision) && data.revision < server.revision) return;
  server = { items: data.items, revision: data.revision || 0, updatedAt: data.updatedAt || null };
  writeLS(MIRROR, server);
}

function start() {
  if (started) return;
  started = true;
  const mirror = readLS(MIRROR);
  if (mirror && Array.isArray(mirror.items)) server = { items: mirror.items, revision: mirror.revision || 0, updatedAt: mirror.updatedAt || null };
  outbox = readQueue();
  // Saves made on this device before the list was shared join the shared list once.
  try {
    if (!localStorage.getItem(MIGRATED)) {
      const known = new Set(savedFrameworks().map((e) => e.id));
      const legacy = readSaved(localStorage.getItem(SAVED_KEY)).filter((e) => !known.has(e.id))
        .map((e) => ({ op: 'save', id: e.id, name: e.name, cfg: e.cfg, by: null, qid: newQid() }));
      localStorage.setItem(MIGRATED, '1');
      if (legacy.length) enqueue(legacy);
    }
  } catch { /* storage off: nothing to migrate */ }
}

// The server answers every intent with an outcome, in order. Two of them are refusals that resending
// cannot change: `limit` (the shared list is full) and `missing` (a rename of an entry a colleague has
// since deleted). They leave the outbox — the server did answer — and are reported, never acknowledged.
const REFUSED = new Set(['limit', 'missing']);
// A refusal is recorded by qid where every tab can read it, because the tab that drains the queue
// may be sending another tab's edit: the tab that queued it reads its own outcome back from here.
const memoryRefusals = new Map(); // used when storage is unavailable
const REFUSAL_TTL_MS = 24 * 60 * 60 * 1000;
function readRefusals() {
  const raw = readLS(REFUSALS);
  const now = Date.now();
  const kept = Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([, v]) => v && REFUSED.has(v.outcome) && now - (v.at || 0) < REFUSAL_TTL_MS);
  return new Map([...kept, ...memoryRefusals]);
}
function recordRefusal(qid, outcome) {
  const all = readRefusals();
  all.set(qid, { outcome, at: Date.now() });
  if (!writeLS(REFUSALS, Object.fromEntries(all))) memoryRefusals.set(qid, { outcome, at: Date.now() });
}
function takeRefusals(qids) {
  const all = readRefusals();
  const mine = new Map(qids.filter((q) => all.has(q)).map((q) => [q, all.get(q).outcome]));
  if (mine.size) {
    for (const q of mine.keys()) { all.delete(q); memoryRefusals.delete(q); }
    writeLS(REFUSALS, Object.fromEntries([...all].filter(([q]) => !memoryRefusals.has(q))));
  }
  return mine;
}

async function post(batch) {
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intents: batch.map(strip) }) });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (data && data.ok === true) {
      confirmed = true;
      adopt(data);
      const outcomes = Array.isArray(data.outcomes) ? data.outcomes : [];
      batch.forEach((intent, i) => { const o = outcomes[i]?.outcome; if (REFUSED.has(o)) recordRefusal(intent.qid, o); });
      return true;
    }
  } catch { /* stays queued */ }
  return false;
}

// ONE FLUSH AT A TIME. Two overlapping flushes would both send the same pending save, and if the
// server applied them out of order the older one would undo a newer rename or bring back a deleted
// entry. So every caller shares the drain in flight, and the drain takes what is queued in order —
// including edits queued while it was sending — until the queue is empty or a send fails. Each pass
// re-reads the queue, so another tab's pending edits are sent too (every operation is idempotent).
let draining = null;
// A batch is bounded by the route's own limits — intent count AND encoded request bytes — so edits
// queued during an outage can never add up to a request the server refuses and the queue sticks on.
// One valid intent always fits (its filters are capped well below the request limit).
const encoder = new TextEncoder();
const requestBytes = (batch) => encoder.encode(JSON.stringify({ intents: batch.map(strip) })).length;
function nextBatch(queue) {
  const batch = [];
  for (const intent of queue) {
    if (batch.length >= SF_INTENT_BATCH) break;
    if (batch.length && requestBytes([...batch, intent]) > SF_REQUEST_BYTES) break;
    batch.push(intent);
  }
  return batch;
}
async function drain() {
  for (;;) {
    const queue = readQueue();
    outbox = queue;
    if (!queue.length) return true;
    const batch = nextBatch(queue);
    if (!(await post(batch))) return false;
    dequeue(new Set(batch.map((i) => i.qid)));
  }
}
// …AND ONE AT A TIME ACROSS TABS. Every tab drains the same stored queue, so two tabs sending at once
// could deliver an older save after a newer rename. The browser's Web Locks serialise the drains of
// every tab on this origin; the second waits, then re-reads a queue the first has already emptied.
const DRAIN_LOCK = 'glow:saved-frameworks:drain';
const withDrainLock = (fn) => {
  const locks = globalThis.navigator?.locks;
  return locks?.request ? locks.request(DRAIN_LOCK, fn) : fn();
};
function flush() {
  if (!draining) draining = Promise.resolve(withDrainLock(() => drain())).catch(() => false).finally(() => { draining = null; });
  return draining;
}

const listKey = () => JSON.stringify(savedFrameworks());
let watchedOnce = false;

/** Read the shared list (mirror first, then the server), and send anything queued. */
export async function loadSavedFrameworks() {
  start();
  const before = listKey();
  try {
    const res = await fetch(API, { headers: { accept: 'application/json' }, cache: 'no-cache' });
    if (res.ok && /application\/json/i.test(res.headers.get('content-type') || '')) {
      const data = await res.json();
      if (data && data.ok === true && Array.isArray(data.items)) { confirmed = true; adopt(data); }
    }
  } catch { /* keep the device copy */ }
  // Edits queued during an outage (by any tab) are retried on every read, not only on the next edit.
  outbox = readQueue();
  if (outbox.length) await flush();
  // A re-check that found nothing new repaints nothing (a reader may be typing a name).
  if (listKey() !== before || !watchedOnce) emit();
  watchedOnce = true;
  return savedFrameworks();
}

/**
 * Keep an open page current: a colleague's save, rename or delete reaches it within a minute while
 * the page is visible, at once when the reader returns to it or the network comes back, and another
 * tab's change on this browser at once. Returns the teardown; the caller holds it for its view.
 */
export function watchSavedFrameworks({ intervalMs = 60_000, doc = globalThis.document, win = globalThis } = {}) {
  const check = () => { if (!doc || doc.visibilityState !== 'hidden') loadSavedFrameworks().catch(() => {}); };
  const onVisible = () => { if (doc?.visibilityState === 'visible') check(); };
  const onStorage = (e) => {
    if (e?.key !== MIRROR && e?.key !== OUTBOX) return;
    const before = listKey();
    const mirror = readLS(MIRROR);
    if (mirror && Array.isArray(mirror.items)) adopt(mirror);
    outbox = readQueue();
    if (listKey() !== before) emit();
  };
  const timer = setInterval(check, intervalMs);
  doc?.addEventListener?.('visibilitychange', onVisible);
  win?.addEventListener?.('focus', check);
  win?.addEventListener?.('online', check);
  win?.addEventListener?.('storage', onStorage);
  return () => {
    clearInterval(timer);
    doc?.removeEventListener?.('visibilitychange', onVisible);
    win?.removeEventListener?.('focus', check);
    win?.removeEventListener?.('online', check);
    win?.removeEventListener?.('storage', onStorage);
  };
}

/**
 * Apply edits here at once, then share them. Resolves `{ accepted, refused }`: `accepted` is true when
 * the shared list took every edit; `refused` names each edit the server answered but would not apply
 * (`limit` or `missing`), which is shown rather than reported as saved.
 */
export async function editSavedFrameworks(intents) {
  start();
  const parsed = (Array.isArray(intents) ? intents : [intents]).map((i) => ({ ...savedIntent(i), qid: newQid() }));
  const mine = new Set(parsed.map((i) => i.qid));
  enqueue(parsed);
  emit();
  const pending = () => readQueue().some((i) => mine.has(i.qid));
  // An edit queued as a drain was finishing is picked up by one more pass — never after a failed send.
  if ((await flush()) && pending()) await flush();
  const outcomes = takeRefusals(parsed.map((i) => i.qid));
  const refused = parsed.filter((i) => outcomes.has(i.qid)).map((i) => ({ op: i.op, id: i.id, name: i.name || null, outcome: outcomes.get(i.qid) }));
  outbox = readQueue();
  emit();
  return { accepted: !refused.length && !pending(), refused };
}
