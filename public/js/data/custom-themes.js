// GLOW-OWNED. C4: the desk's own themes in the browser. Two reads, kept apart:
//   • the shared store (GET /api/custom-themes) — what the desk has created, including a theme created a
//     minute ago whose tracker is still being built;
//   • the committed list (data/themes/custom-themes.json) — what the last tracker build read, so a theme
//     there has (or is about to have) its own tracker file.
// A failed read is a stated failure, never an empty list. A static origin has no store: themes cannot be
// created there, and the screen says so.
import { revalidatedJson } from '../core/store.js';
import { validCustomThemes } from './custom-themes-shared.js';

let stored = null, built = null, storeState = 'idle', storeError = null, pending = null;
// A create or delete that lands while a read is in flight makes that read's list older than the one on
// hand: the read is dropped, never allowed to undo the change.
let mutations = 0;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });
// A theme's definition, as one comparable string: a theme deleted and created again under the same name
// gets the same id with new words, and must not be shown the old theme's tracker as its own.
export const definitionKey = (t) => (t ? JSON.stringify([t.label, t.words || [], t.excludeWords || [], t.createdAt || null]) : '');
// What a reader can observe: an unchanged background read must not repaint the page (and lose its scroll).
const observable = () => JSON.stringify([storeState, storeError, (stored || []).map(definitionKey), (built || []).map(definitionKey)]);

async function readStore() {
  const res = await fetch('/api/custom-themes', { headers: { accept: 'application/json' }, cache: 'no-cache' });
  if ([404, 405, 501].includes(res.status)) return { none: true };
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.ok !== true || !Array.isArray(body.themes)) throw Error(body?.reason || `HTTP ${res.status}`);
  return { themes: validCustomThemes(body) };
}

export function load() {
  const before = observable(), seq = mutations;
  pending ||= Promise.all([
    revalidatedJson('data/themes/custom-themes.json', { optional: true }).then((doc) => { built = doc ? validCustomThemes(doc) : built || []; }).catch(() => { built ||= []; }),
    readStore().then((r) => { if (seq !== mutations) return; if (r.none) { storeState = 'none'; } else { stored = r.themes; storeState = 'ready'; } storeError = null; })
      .catch((e) => { storeError = e?.message || 'unreadable'; storeState = stored ? 'ready' : 'failed'; }),
  ]).then(() => { if (observable() !== before) emit(); }).finally(() => { pending = null; });
  return pending;
}

/** Every theme the desk has made, each with `status`: 'built' (its tracker is being kept) or 'building'. */
export function list() {
  const builtKeys = new Map((built || []).map((t) => [t.id, definitionKey(t)]));
  const source = storeState === 'ready' ? stored : built || [];
  return source.map((t) => ({ ...t, status: builtKeys.get(t.id) === definitionKey(t) ? 'built' : 'building' }));
}
export const storeStatus = () => storeState;
export const readError = () => storeError;

async function post(intents) {
  const res = await fetch('/api/custom-themes', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ intents }) });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.ok !== true) {
    const reason = body?.message || body?.reason || `HTTP ${res.status}`;
    throw Error(res.status === 404 || res.status === 405 || res.status === 501 ? 'This copy of the dashboard has no shared theme store.' : res.status === 429 ? 'Too many changes in a minute — try again shortly.' : reason);
  }
  mutations += 1; stored = validCustomThemes(body); storeState = 'ready'; storeError = null; emit();
  return body;
}
/** Create a theme. Resolves to { id, outcome, build } — 'exists' and 'limit' are answers, not errors. */
export async function create(theme) {
  const body = await post([{ op: 'create', theme }]);
  const o = body.outcomes?.[0] || {};
  return { id: o.id, outcome: o.outcome, build: body.build || null };
}
export const remove = (id) => post([{ op: 'delete', id }]);
