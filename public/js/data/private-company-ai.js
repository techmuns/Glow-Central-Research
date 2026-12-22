// The browser half of the AI company lookup (GLOW-OWNED, 9 Dec 2026). The popup opens on the data we
// already hold; this module reads the shared saved answer (free) and, when there is none or it is more
// than three days old, asks the Worker to run a fresh lookup (about 20 seconds). Refresh forces one.
//
// States per company: idle → loading (reading the saved answer) → generating (a lookup is running,
// here or for another reader) → ready | failed. A failure keeps any saved answer on screen; a static
// origin with no Worker is `no-worker`, never an empty answer.
import { companyAiKey, validSavedEntry, PCAI_STALE_MS, olderPrompt } from './private-company-ai-shared.js';

const ROUTE = '/api/private-company-ai';
const POLL_MS = 5000;
const POLL_MAX = 18;
const state = new Map();
const running = new Map();
const listeners = new Set();

export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (key) => { for (const fn of listeners) { try { fn(key); } catch { /* a listener's failure stays its own */ } } };
const set = (key, patch) => { state.set(key, { ...(state.get(key) || { state: 'idle' }), ...patch }); emit(key); };

export const keyOf = (name) => companyAiKey(name);
export const stateFor = (name) => state.get(companyAiKey(name)) || { state: 'idle' };
const isStale = (entry) => !entry || olderPrompt(entry) || !Number.isFinite(Date.parse(entry.generatedAt)) || Date.now() - Date.parse(entry.generatedAt) > PCAI_STALE_MS;

async function readJson(res) {
  if ([404, 405, 501].includes(res.status)) return { noWorker: true };
  const type = res.headers.get('content-type') || '';
  if (!/json/i.test(type)) return { noWorker: true };
  try { return await res.json(); } catch { return { noWorker: true }; }
}

/** Read the saved answer (never calls a model). */
export async function load(name) {
  const key = companyAiKey(name);
  if (!key) return stateFor(name);
  const before = state.get(key);
  // A lookup already running in this page owns the state; a read beside it must not reset it.
  const busy = () => running.has(key);
  if (!before?.entry && !busy()) set(key, { state: 'loading' });
  try {
    const res = await fetch(`${ROUTE}?name=${encodeURIComponent(name)}`, { cache: 'no-store', headers: { accept: 'application/json' } });
    const body = await readJson(res);
    if (busy()) return stateFor(name);
    if (body.noWorker) { set(key, { state: before?.entry ? 'ready' : 'no-worker' }); return stateFor(name); }
    if (!body.ok) { set(key, { state: before?.entry ? 'ready' : 'failed', reason: body.reason || `HTTP ${res.status}` }); return stateFor(name); }
    const entry = validSavedEntry(body.entry) ? body.entry : (before?.entry || null);
    set(key, { entry, configured: body.configured !== false, lastError: body.lastError || null, state: body.generating ? 'generating' : entry ? 'ready' : 'idle' });
  } catch {
    if (!busy()) set(key, { state: before?.entry ? 'ready' : 'failed', reason: 'network' });
  }
  return stateFor(name);
}

/** Read the saved answers for many companies at once (the theme report). Never calls a model.
 *  Resolves to { ok, entries: { key: entry } } or { ok: false, reason }. */
export async function loadMany(names) {
  const list = [...new Set((names || []).map((n) => String(n || '').trim()).filter(Boolean))].slice(0, 200);
  if (!list.length) return { ok: true, entries: {} };
  try {
    const res = await fetch(`${ROUTE}?names=${encodeURIComponent(list.join('|'))}`, { cache: 'no-store', headers: { accept: 'application/json' } });
    const body = await readJson(res);
    if (body.noWorker) return { ok: false, reason: 'no-worker' };
    if (!body.ok) return { ok: false, reason: body.reason || `HTTP ${res.status}` };
    const entries = {};
    for (const [key, entry] of Object.entries(body.entries || {})) if (validSavedEntry(entry)) {
      entries[key] = entry;
      const held = state.get(key);
      if (!held?.entry && !running.has(key)) state.set(key, { ...(held || {}), entry, state: 'ready', configured: body.configured !== false });
    }
    return { ok: true, entries, configured: body.configured !== false };
  } catch { return { ok: false, reason: 'network' }; }
}

/** Run a lookup now. `force` is the Refresh button. Resolves when the answer (or failure) is known. */
export function generate(name, context = {}, { force = false } = {}) {
  const key = companyAiKey(name);
  if (!key) return Promise.resolve(stateFor(name));
  if (running.has(key)) return running.get(key);
  const work = (async () => {
    set(key, { state: 'generating', startedAt: Date.now(), reason: null });
    try {
      const res = await fetch(ROUTE, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ name, context, force }) });
      const body = await readJson(res);
      if (body.noWorker) { set(key, { state: stateFor(name).entry ? 'ready' : 'no-worker' }); return stateFor(name); }
      const entry = validSavedEntry(body.entry) ? body.entry : stateFor(name).entry || null;
      if (body.generating) { set(key, { entry }); return poll(name); }
      if (!body.ok) { set(key, { entry, state: entry ? 'ready' : 'failed', reason: body.reason || `HTTP ${res.status}`, refreshFailed: !!entry }); return stateFor(name); }
      set(key, { entry, state: 'ready', reason: null, refreshFailed: false, cooldownMs: body.cooldownMs || 0, justGenerated: !!body.generated });
    } catch {
      set(key, { state: stateFor(name).entry ? 'ready' : 'failed', reason: 'network', refreshFailed: !!stateFor(name).entry });
    }
    return stateFor(name);
  })().finally(() => running.delete(key));
  running.set(key, work);
  return work;
}

/** Another reader's lookup is running: re-read the saved copy until it lands. */
async function poll(name) {
  const key = companyAiKey(name);
  for (let i = 0; i < POLL_MAX; i++) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const before = stateFor(name).entry?.generatedAt;
    const now = await load(name);
    if (now.state !== 'generating' && (now.entry?.generatedAt !== before || now.state === 'ready')) return now;
  }
  set(key, { state: stateFor(name).entry ? 'ready' : 'failed', reason: 'timeout' });
  return stateFor(name);
}

/** What the popup calls on open: the saved copy at once, then a fresh lookup when none or stale. */
export async function ensure(name, context = {}) {
  if (running.has(companyAiKey(name))) return running.get(companyAiKey(name));
  const now = await load(name);
  if (now.state === 'no-worker' || now.configured === false) return now;
  if (now.state === 'generating') return poll(name);
  if (isStale(now.entry)) return generate(name, context);
  return now;
}
