// GLOW-OWNED. C4 (client call, Dec 2026): "we can call anything a sector… it's basically a theme". THE ONE
// DEFINITION of a theme the desk creates on the dashboard — imported by the Worker's store
// (worker/custom-themes-store.mjs), the tracker builder (scripts/build-theme-tracker.mjs) and the browser.
// Pure: no DOM, no network.
//
// A custom theme is a name, the words that put a filing, a headline or a funding round in it, optional
// words that keep a headline out, and optional sentences saying what is in and what is kept aside. The
// id is made from the name on the server, so a request cannot name a file.

export const CUSTOM_THEMES_OBJECT = 'custom-themes:v1';
export const CUSTOM_THEMES_FILE = 'custom-themes.json';
export const CT_REQUEST_BYTES = 16 * 1024;
export const MAX_CUSTOM_THEMES = 25;
export const MAX_WORDS = 25;
const CONTROL = /[\u0000-\u001f\u007f]/;

const text = (v, max) => {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || CONTROL.test(v)) throw Error('Invalid custom theme text');
  const t = v.replace(/\s+/g, ' ').trim();
  if (t.length > max) throw Error('Invalid custom theme text');
  return t;
};
/** A word list from an array or a comma/newline-separated string: trimmed, de-duplicated, bounded. */
export function wordList(v, { min = 0 } = {}) {
  const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,\n;]+/) : v == null ? [] : null;
  if (!raw) throw Error('Invalid custom theme words');
  const out = [], seen = new Set();
  for (const w of raw) {
    if (typeof w !== 'string' || CONTROL.test(w)) throw Error('Invalid custom theme words');
    const t = w.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (t.length < 2 || t.length > 40) throw Error('Invalid custom theme words: each word or phrase is 2–40 characters');
    if (!/[A-Za-z0-9]/.test(t)) throw Error('Invalid custom theme words');
    const k = t.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(t);
  }
  if (out.length < min || out.length > MAX_WORDS) throw Error(`Invalid custom theme words: ${min}–${MAX_WORDS} words or phrases`);
  return out;
}
/** The id the server gives a theme name: "my-" + a slug, never a built-in theme's id. */
export function themeIdOf(label) {
  const slug = String(label || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return slug.length >= 2 ? `my-${slug}` : null;
}
export const isCustomThemeId = (id) => typeof id === 'string' && /^my-[a-z0-9-]{2,40}$/.test(id);

/** One theme definition, validated and normalised. Throws on anything malformed. */
export function customThemeDefinition(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Invalid custom theme');
  const label = text(v.label, 60);
  if (label.length < 3) throw Error('Invalid custom theme name: 3–60 characters');
  const id = v.id == null ? themeIdOf(label) : v.id;
  if (!isCustomThemeId(id)) throw Error('Invalid custom theme id');
  return {
    id, label,
    words: wordList(v.words, { min: 1 }),
    excludeWords: wordList(v.excludeWords),
    include: text(v.include, 400),
    exclude: text(v.exclude, 400),
    createdBy: text(v.createdBy, 60) || null,
    createdAt: typeof v.createdAt === 'string' && Number.isFinite(Date.parse(v.createdAt)) ? v.createdAt : null,
  };
}

/** The themes a file or a store snapshot holds; a malformed entry is dropped, never repaired. */
export function validCustomThemes(doc) {
  const list = Array.isArray(doc) ? doc : Array.isArray(doc?.themes) ? doc.themes : [];
  const out = [], seen = new Set();
  for (const t of list.slice(0, MAX_CUSTOM_THEMES)) {
    try { const d = customThemeDefinition(t); if (!seen.has(d.id)) { seen.add(d.id); out.push(d); } } catch {}
  }
  return out;
}

/** A write: { intents: [{ op: 'create', theme } | { op: 'delete', id }] }, at most five per request. */
export function customThemeIntents(input) {
  const list = Array.isArray(input) ? input : null;
  if (!list || !list.length || list.length > 5) throw Error('Invalid custom theme intents');
  return list.map((i) => {
    if (!i || typeof i !== 'object') throw Error('Invalid custom theme intent');
    if (i.op === 'delete') { if (!isCustomThemeId(i.id)) throw Error('Invalid custom theme intent'); return { op: 'delete', id: i.id }; }
    if (i.op === 'create') { const { id: _ignored, createdAt: _at, ...rest } = i.theme || {}; return { op: 'create', theme: customThemeDefinition({ ...rest, id: null }) }; }
    throw Error('Invalid custom theme intent');
  });
}
