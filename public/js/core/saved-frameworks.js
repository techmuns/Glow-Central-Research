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
import { savedIntent, applySavedIntents, readSaved, SAVED_KEY } from '../data/saved-frameworks.js';

const API = '/api/saved-frameworks';
const MIRROR = 'glow:saved-frameworks:v1';
const OUTBOX = 'glow:saved-frameworks:outbox:v1';
const MIGRATED = 'glow:saved-frameworks:migrated:v1';

let server = { items: [], revision: 0, updatedAt: null };
let outbox = [];
let confirmed = false;
let started = false;
const listeners = new Set();
const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off: this visit still holds it */ } };
const emit = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.error('[saved-frameworks] listener failed', e); } } };

export const onSavedFrameworksChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** The list as this device should show it: the shared list with this device's unsent edits applied. */
export const savedFrameworks = () => applySavedIntents(server.items || [], outbox);
export const pendingCount = () => outbox.length;
export const origin = () => (confirmed ? 'live' : (server.items || []).length ? 'store' : outbox.length ? 'local' : 'empty');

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
  const q = readLS(OUTBOX);
  if (Array.isArray(q)) outbox = q.filter((i) => { try { savedIntent(i); return true; } catch { return false; } });
  // Saves made on this device before the list was shared join the shared list once.
  try {
    if (!localStorage.getItem(MIGRATED)) {
      const known = new Set(savedFrameworks().map((e) => e.id));
      for (const e of readSaved(localStorage.getItem(SAVED_KEY))) {
        if (!known.has(e.id)) outbox.push({ op: 'save', id: e.id, name: e.name, cfg: e.cfg, by: null });
      }
      localStorage.setItem(MIGRATED, '1');
      writeLS(OUTBOX, outbox);
    }
  } catch { /* storage off: nothing to migrate */ }
}

// The server answers every intent with an outcome, in order. Two of them are refusals that resending
// cannot change: `limit` (the shared list is full) and `missing` (a rename of an entry a colleague has
// since deleted). They leave the outbox — the server did answer — and are reported, never acknowledged.
const REFUSED = new Set(['limit', 'missing']);
const refusals = new Map(); // intent -> outcome, read by the edit that queued it

async function post(batch) {
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intents: batch }) });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (data && data.ok === true) {
      confirmed = true;
      adopt(data);
      const outcomes = Array.isArray(data.outcomes) ? data.outcomes : [];
      batch.forEach((intent, i) => { const o = outcomes[i]?.outcome; if (REFUSED.has(o)) refusals.set(intent, o); });
      return true;
    }
  } catch { /* stays queued */ }
  return false;
}

// ONE FLUSH AT A TIME. Two overlapping flushes would both send the same pending save, and if the
// server applied them out of order the older one would undo a newer rename or bring back a deleted
// entry. So every caller shares the drain in flight, and the drain takes what is queued in order —
// including edits queued while it was sending — until the outbox is empty or a send fails.
let draining = null;
async function drain() {
  while (outbox.length) {
    const batch = outbox.slice(0, 20);
    if (!(await post(batch))) return false;
    outbox = outbox.filter((i) => !batch.includes(i));
    writeLS(OUTBOX, outbox);
  }
  return true;
}
function flush() {
  if (!draining) draining = drain().finally(() => { draining = null; });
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
  // Edits queued during an outage are retried on every read, not only on the next edit.
  if (outbox.length) await flush();
  // A re-check that found nothing new repaints nothing (a reader may be typing a name).
  if (listKey() !== before || !watchedOnce) emit();
  watchedOnce = true;
  return savedFrameworks();
}

/**
 * Keep an open page current: a colleague's save, rename or delete reaches it within a minute while
 * the page is visible, at once when the reader returns to it or the network comes back. Returns the
 * teardown; the caller holds it for the life of its view.
 */
export function watchSavedFrameworks({ intervalMs = 60_000, doc = globalThis.document, win = globalThis } = {}) {
  const check = () => { if (!doc || doc.visibilityState !== 'hidden') loadSavedFrameworks().catch(() => {}); };
  const onVisible = () => { if (doc?.visibilityState === 'visible') check(); };
  const timer = setInterval(check, intervalMs);
  doc?.addEventListener?.('visibilitychange', onVisible);
  win?.addEventListener?.('focus', check);
  win?.addEventListener?.('online', check);
  return () => {
    clearInterval(timer);
    doc?.removeEventListener?.('visibilitychange', onVisible);
    win?.removeEventListener?.('focus', check);
    win?.removeEventListener?.('online', check);
  };
}

/**
 * Apply edits here at once, then share them. Resolves `{ accepted, refused }`: `accepted` is true when
 * the shared list took every edit; `refused` names each edit the server answered but would not apply
 * (`limit` or `missing`), which is shown rather than reported as saved.
 */
export async function editSavedFrameworks(intents) {
  start();
  const parsed = (Array.isArray(intents) ? intents : [intents]).map(savedIntent);
  outbox.push(...parsed);
  writeLS(OUTBOX, outbox);
  emit();
  // An edit queued as a drain was finishing is picked up by one more pass — never after a failed send.
  if ((await flush()) && outbox.some((i) => parsed.includes(i))) await flush();
  const refused = parsed.filter((i) => refusals.has(i)).map((i) => ({ op: i.op, id: i.id, name: i.name || null, outcome: refusals.get(i) }));
  for (const i of parsed) refusals.delete(i);
  emit();
  return { accepted: !refused.length && !outbox.some((i) => parsed.includes(i)), refused };
}
