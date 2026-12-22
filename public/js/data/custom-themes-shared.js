// GLOW-OWNED. C4 (client call, Dec 2026): "we can call anything a sector… it's basically a theme". THE ONE
// DEFINITION of a theme the desk creates on the dashboard — imported by the Worker's store
// (worker/custom-themes-store.mjs), the tracker builder (scripts/build-theme-tracker.mjs) and the browser.
// Pure: no DOM, no network.
//
// A custom theme is a name, the words that put a filing, a headline or a funding round in it, optional
// words that keep a headline out, and optional sentences saying what is in and what is kept aside. The
// id is made from the name on the server, so a request cannot name a file.
//
// G2 (client call, Dec 2026: "can we just simply say manufacturing and then you look for everything in
// manufacturer"): the words are optional. A theme created with a name alone gets its words from the
// name (`wordsForName`): the name itself, its stem with any ending ("manufactur…" finds manufacturer,
// manufacturing, manufacturers), and — where the name is one of Private Market's own sectors — that
// sector's reviewed words and every funding round filed under it (`sectors`). G1 ("add all the standard
// sector classification… in the drop-down we can select any theme") uses the same path: a ready-made
// sector theme is a name-only theme named after the sector.

import { SECTOR_TERMS } from './private-sector-terms.js';
import { canonicalSector } from './private-sectors.js';

export const CUSTOM_THEMES_OBJECT = 'custom-themes:v1';
export const CUSTOM_THEMES_FILE = 'custom-themes.json';
export const CT_REQUEST_BYTES = 16 * 1024;
// 24 ready-made sector themes (G1) plus the desk's own.
export const MAX_CUSTOM_THEMES = 60;
export const MAX_WORDS = 25;
const CONTROL = /[\u0000-\u001f\u007f]/;

const text = (v, max) => {
  if (v == null || v === '') return '';
  if (typeof v !== 'string' || CONTROL.test(v)) throw Error('Invalid custom theme text');
  const t = v.replace(/\s+/g, ' ').trim();
  if (t.length > max) throw Error('Invalid custom theme text');
  return t;
};
// A word ending in "*" matches any ending ("manufactur*" → manufacturer, manufacturing). The stem before
// it is at least four letters, so "AI*" or "in*" cannot match half the language.
const STEM = /^[A-Za-z](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){3,}\*$/;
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
    if (t.includes('*') && !STEM.test(t)) throw Error('Invalid custom theme words: "*" goes at the end of one word of at least four letters');
    const k = t.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(t);
  }
  if (out.length < min || out.length > MAX_WORDS) throw Error(`Invalid custom theme words: ${min}–${MAX_WORDS} words or phrases`);
  return out;
}
/** Private Market's sector for a theme name ("Health tech" → "Healthtech"), when it has reviewed words. */
export function sectorOfName(label) {
  const s = canonicalSector(label);
  return s && Object.prototype.hasOwnProperty.call(SECTOR_TERMS, s) ? s : null;
}
/** The sectors a ready-made theme can be (G1): every Private Market sector with reviewed words. */
export const READY_MADE_SECTORS = Object.keys(SECTOR_TERMS);
// A theme name is three letters or more, so a two-letter sector is offered under its spelled-out name,
// which canonicalSector reads back to the same sector ("Artificial intelligence" → AI).
const READY_LABEL = { AI: 'Artificial intelligence' };
/** The theme name a ready-made sector is created under. */
export const readyMadeLabel = (sector) => READY_LABEL[sector] || sector;
// The stem of a one-word name: the name less a common ending, kept only when at least five letters remain.
const ENDINGS = /(?:ings?|ers?|ions?|ies|es|s)$/i;
export function stemOfName(label) {
  const t = String(label || '').trim();
  if (!/^[A-Za-z][A-Za-z-]{4,}$/.test(t)) return null;
  const cut = t.replace(ENDINGS, '');
  const stem = cut.length >= 5 ? cut : t;
  const out = `${stem.toLowerCase()}*`;
  return STEM.test(out) ? out : null;   // never a stem the word check would refuse ("abc-*")
}
/** G2: the words a theme created with a name alone is given — the sector's reviewed words, the name, its stem. */
export function wordsForName(label) {
  const name = String(label || '').replace(/\s+/g, ' ').trim();
  const sector = sectorOfName(name);
  const words = [...(sector ? SECTOR_TERMS[sector] : []), name];
  const stem = stemOfName(name);
  if (stem) words.push(stem);
  // A phrase in the plural also finds its singular ("Electric vehicles" → "Electric vehicle").
  else if (/\s/.test(name) && /[^s]s$/i.test(name)) words.push(name.slice(0, -1));
  const out = [], seen = new Set();
  for (const w of words) { const k = w.toLowerCase(); if (!seen.has(k) && w.length >= 2 && w.length <= 40) { seen.add(k); out.push(w); } }
  return { words: out.slice(0, MAX_WORDS), sectors: sector ? [sector] : [] };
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
  // Words are optional (G2): none given means the name's own words.
  let words = wordList(v.words);
  const fromName = wordsForName(label);
  // The name's words pass the same check as typed ones, so a theme stored now is never refused on read.
  if (!words.length) words = wordList(fromName.words, { min: 1 });
  // Private Market sectors whose funding rounds join the theme: as sent, else the name's own sector.
  if (v.sectors != null && !Array.isArray(v.sectors)) throw Error('Invalid custom theme sectors');
  const sectors = (Array.isArray(v.sectors) ? v.sectors : fromName.sectors).map((x) => {
    const c = typeof x === 'string' ? canonicalSector(x) : '';
    if (!c || c.length > 40 || CONTROL.test(c)) throw Error('Invalid custom theme sectors');
    return c;
  });
  if (sectors.length > 3) throw Error('Invalid custom theme sectors: at most three');
  return {
    id, label,
    words,
    sectors: [...new Set(sectors)],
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

// ---- G5: a company the desk takes out of a theme -----------------------------------------------------------
// Client call, Dec 2026 (Vipul, agreed): "we can also give you an option to remove anything from this theme".
// A removal is the desk's own correction of a word match, kept on the shared store per theme — the built-in
// Defence theme included — so every reader sees the same theme, and undone by Restore. It names the company
// by the tracker's own identity: `listed:<ticker or name:key>` for a listed row, `private:<name key>` for a
// private company. The tracker leaves it out of every count; nothing it captured is deleted.
export const MAX_EXCLUSIONS = 500;
const THEME_ID = /^[a-z0-9][a-z0-9-]{1,48}$/;
const EXCLUSION_KEY = /^(?:listed|private):[A-Za-z0-9:&._-]{1,100}$/;
export const isThemeId = (id) => typeof id === 'string' && THEME_ID.test(id);
export const isExclusionKey = (key) => typeof key === 'string' && EXCLUSION_KEY.test(key);
/** The exclusion key of a theme row: a listed row's `key` (ticker or name:…), a private row's name key. */
export const exclusionKeyOf = (kind, key) => `${kind === 'private' ? 'private' : 'listed'}:${String(key || '')}`;

/** Removals by theme, from a file or a store snapshot: { [themeId]: [{ key, name, by, at }] }. A malformed entry is dropped. */
export function validExclusions(doc) {
  const raw = doc?.exclusions && typeof doc.exclusions === 'object' && !Array.isArray(doc.exclusions) ? doc.exclusions : {};
  const out = {};
  for (const [id, list] of Object.entries(raw)) {
    if (!isThemeId(id) || !Array.isArray(list)) continue;
    const seen = new Set(), rows = [];
    for (const e of list.slice(0, MAX_EXCLUSIONS)) {
      if (!e || !isExclusionKey(e.key) || seen.has(e.key)) continue;
      let name = '', by = null;
      try { name = text(e.name, 120); by = text(e.by, 60) || null; } catch { continue; }
      seen.add(e.key); rows.push({ key: e.key, name: name || e.key.replace(/^(?:listed|private):(?:name:)?/, ''), by, at: typeof e.at === 'string' && Number.isFinite(Date.parse(e.at)) ? e.at : null });
    }
    if (rows.length) out[id] = rows;
  }
  return out;
}

/** A theme file's rows less the desk's removals — what every count and table on the page reads. */
export function withoutExcluded(d, removed) {
  const keys = new Set((removed || []).map((e) => e.key));
  if (!d || !keys.size) return d;
  const listedOut = (r) => keys.has(exclusionKeyOf('listed', r.key)) || (r.ticker && keys.has(exclusionKeyOf('listed', r.ticker)));
  const privateOut = (p) => keys.has(exclusionKeyOf('private', p.key));
  const outTickers = new Set((d.public || []).filter(listedOut).map((r) => r.ticker).filter(Boolean));
  const outNames = new Set([...(d.public || []).filter(listedOut), ...(d.private || []).filter(privateOut)].map((r) => String(r.name || '').toLowerCase()));
  return { ...d,
    public: (d.public || []).filter((r) => !listedOut(r)),
    private: (d.private || []).filter((p) => !privateOut(p)),
    signals: (d.signals || []).filter((s) => !(s.ticker && outTickers.has(s.ticker)) && !outNames.has(String(s.company || '').toLowerCase())) };
}

/** A write: { intents: [create | delete | exclude | restore] }, at most five per request. */
export function customThemeIntents(input) {
  const list = Array.isArray(input) ? input : null;
  if (!list || !list.length || list.length > 5) throw Error('Invalid custom theme intents');
  return list.map((i) => {
    if (!i || typeof i !== 'object') throw Error('Invalid custom theme intent');
    if (i.op === 'exclude') {
      if (!isThemeId(i.themeId) || !isExclusionKey(i.key)) throw Error('Invalid custom theme intent');
      return { op: 'exclude', themeId: i.themeId, key: i.key, name: text(i.name, 120), by: text(i.by, 60) || null };
    }
    if (i.op === 'restore') {
      if (!isThemeId(i.themeId) || !isExclusionKey(i.key)) throw Error('Invalid custom theme intent');
      return { op: 'restore', themeId: i.themeId, key: i.key };
    }
    if (i.op === 'delete') { if (!isCustomThemeId(i.id)) throw Error('Invalid custom theme intent'); return { op: 'delete', id: i.id }; }
    if (i.op === 'create') { const { id: _ignored, createdAt: _at, ...rest } = i.theme || {}; return { op: 'create', theme: customThemeDefinition({ ...rest, id: null }) }; }
    throw Error('Invalid custom theme intent');
  });
}
