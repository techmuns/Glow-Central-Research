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
