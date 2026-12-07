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

async function post(batch) {
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intents: batch }) });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (data && data.ok === true) { confirmed = true; adopt(data); return true; }
  } catch { /* stays queued */ }
  return false;
}

async function flush() {
  while (outbox.length) {
    const batch = outbox.slice(0, 20);
    if (!(await post(batch))) return;
    outbox = outbox.filter((i) => !batch.includes(i));
    writeLS(OUTBOX, outbox);
  }
}

/** Read the shared list (mirror first, then the server), and send anything queued. */
export async function loadSavedFrameworks() {
  start();
  try {
    const res = await fetch(API, { headers: { accept: 'application/json' }, cache: 'no-cache' });
    if (res.ok && /application\/json/i.test(res.headers.get('content-type') || '')) {
      const data = await res.json();
      if (data && data.ok === true && Array.isArray(data.items)) { confirmed = true; adopt(data); await flush(); }
    }
  } catch { /* keep the device copy */ }
  emit();
  return savedFrameworks();
}

/** Apply edits here at once, then share them. Resolves true when the shared list accepted them. */
export async function editSavedFrameworks(intents) {
  start();
  const parsed = (Array.isArray(intents) ? intents : [intents]).map(savedIntent);
  outbox.push(...parsed);
  writeLS(OUTBOX, outbox);
  emit();
  await flush();
  emit();
  return !outbox.some((i) => parsed.includes(i));
}
