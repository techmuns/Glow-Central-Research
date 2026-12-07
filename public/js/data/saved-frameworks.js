// J1 (client call, Dec 2026): "We can save it as framework one… you can create a framework two, a
// framework three… you can rename it like 'this is my construction companies framework'."
//
// A saved framework is a NAME plus the Framework tab's whole filter set (market cap, sectors,
// quantitative, valuation, qualitative). It is kept on this device under SAVED_KEY. Nothing here reads
// or changes a company's score — it only remembers which filters were set. Pure list operations; the
// tab does the storage and the drawing.

export const SAVED_KEY = 'glow:funnel:saved:v1';
export const ACTIVE_KEY = 'glow:funnel:saved-active:v1';
export const MAX_SAVED = 50;
export const MAX_NAME = 60;

export const cleanName = (raw) => String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

const newId = (now) => `fw-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Read a stored list, keeping only well-formed entries. */
export function readSaved(raw) {
  let list;
  try { list = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return []; }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((e) => e && typeof e === 'object' && typeof e.id === 'string' && cleanName(e.name) && e.cfg && typeof e.cfg === 'object' && !seen.has(e.id) && seen.add(e.id))
    .map((e) => ({ id: e.id, name: cleanName(e.name), cfg: e.cfg, savedAt: e.savedAt || null }))
    .slice(0, MAX_SAVED);
}

/** A name not already in use: "Framework 1", "Framework 2"… — or the given name with " (2)" if taken. */
export function uniqueName(list, wanted) {
  const taken = new Set(list.map((e) => e.name.toLowerCase()));
  const base = cleanName(wanted);
  if (base && !taken.has(base.toLowerCase())) return base;
  if (base) {
    for (let n = 2; ; n++) {
      // Shorten the base to leave room for the suffix, so a 60-character name still becomes unique.
      const suffix = ` (${n})`;
      const c = `${base.slice(0, MAX_NAME - suffix.length).trimEnd()}${suffix}`;
      if (!taken.has(c.toLowerCase())) return c;
    }
  }
  for (let n = 1; ; n++) { const c = `Framework ${n}`; if (!taken.has(c.toLowerCase())) return c; }
}

export function addSaved(list, name, cfg, now = Date.now()) {
  if (list.length >= MAX_SAVED) return { list, entry: null };
  const entry = { id: newId(now), name: uniqueName(list, name), cfg: structuredClone(cfg), savedAt: new Date(now).toISOString() };
  return { list: [...list, entry], entry };
}
export function updateSaved(list, id, cfg, now = Date.now()) {
  return list.map((e) => (e.id === id ? { ...e, cfg: structuredClone(cfg), savedAt: new Date(now).toISOString() } : e));
}
export function renameSaved(list, id, name) {
  const others = list.filter((e) => e.id !== id);
  const n = cleanName(name);
  if (!n) return list;
  return list.map((e) => (e.id === id ? { ...e, name: uniqueName(others, n) } : e));
}
export function removeSaved(list, id) { return list.filter((e) => e.id !== id); }

/** Whether the filters on screen are the ones a saved framework holds (both already normalised). */
export const sameFilters = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- shared across the desk (the user, 7 Dec 2026: share them like the watchlist) ---------------
// One record for the whole desk on a fixed object of the provisioned CaptureRegistry class. Edits are
// INTENTS applied to the list as it is now — never a whole list written back, which would delete a
// colleague's save. The browser half is core/saved-frameworks.js; the server half is
// worker/saved-frameworks-store.mjs + worker/saved-frameworks.mjs. Both import these rules.
export const SAVED_FRAMEWORKS_OBJECT = 'saved-frameworks:v1';
export const SF_REQUEST_BYTES = 65536;
export const SF_INTENT_BATCH = 20;
export const SF_CFG_BYTES = 16384;
const ID_RE = /^fw-[a-z0-9-]{1,40}$/;
const PERSON_MAX = 60;
const personOf = (raw) => {
  const out = String(raw ?? '').split('').map((ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch)).join('').replace(/\s+/g, ' ').trim().slice(0, PERSON_MAX);
  return out || null;
};

/**
 * One edit, validated (throws on anything the server should refuse):
 *   { op: 'save',   id, name, cfg, by? }   create or overwrite a saved framework
 *   { op: 'rename', id, name, by? }
 *   { op: 'delete', id, by? }
 */
export function savedIntent(input) {
  const op = String(input?.op ?? '');
  if (!['save', 'rename', 'delete'].includes(op)) throw new Error('Invalid saved-framework operation');
  const id = String(input?.id ?? '');
  if (!ID_RE.test(id)) throw new Error('Invalid saved-framework id');
  const by = personOf(input?.by);
  if (op === 'delete') return { op, id, by };
  const name = cleanName(input?.name);
  if (!name) throw new Error('Invalid saved-framework name');
  if (op === 'rename') return { op, id, name, by };
  const cfg = input?.cfg;
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw new Error('Invalid saved-framework filters');
  const json = JSON.stringify(cfg);
  if (json.length > SF_CFG_BYTES) throw new Error('Invalid saved-framework filters');
  return { op, id, name, cfg: JSON.parse(json), by };
}
export function savedIntents(input) {
  if (!Array.isArray(input) || !input.length || input.length > SF_INTENT_BATCH) throw new Error('Invalid saved-framework batch');
  return input.map(savedIntent);
}
/** Apply intents to a list (the browser's optimistic view; the server applies the same rules). */
export function applySavedIntents(list, intents, at = null) {
  let out = [...list];
  for (const i of intents) {
    const idx = out.findIndex((e) => e.id === i.id);
    if (i.op === 'delete') { if (idx >= 0) out.splice(idx, 1); continue; }
    if (i.op === 'rename') { if (idx >= 0) out[idx] = { ...out[idx], name: i.name }; continue; }
    const entry = { id: i.id, name: i.name, cfg: i.cfg, savedAt: at || new Date().toISOString(), savedBy: i.by || null };
    if (idx >= 0) out[idx] = { ...out[idx], ...entry }; else out.push(entry);
  }
  return out;
}
