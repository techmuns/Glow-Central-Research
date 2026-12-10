// SECTOR, SUB-SECTOR AND BUSINESS MODEL WHERE THE DEAL PRINTS NONE (GLOW-OWNED, 10 December 2026; the
// founder: "do extensive web research that this gaps here of sector subsectors gets filled").
//
// Funding rounds come from Inc42's table and a dozen publishers' headlines; a headline names a company and
// a round, rarely a sector. A blank is filled in this order, and only a blank — a value a deal source
// printed is never replaced:
//   1. the SAME company's other captured deals (the sources' own words, one company);
//   2. the web research in public/data/private-company-sectors.json (the desk's, and since 10 Dec the hourly
//      automatic lookup, scripts/fill-private-company-sectors.mjs, `method: 'auto'`) — every company with the page that
//      states it and the page's own words (checked verbatim), one of the dashboard's sector names, and a
//      confidence. A filled cell is marked on the table and its source is on hover.
// A row the research found is NOT a startup deal (a listed company, a property sale, a government deal, a
// headline the reader took for a round) says so instead of a sector; a company no page describes says
// "Not found". Neither is ever given a guessed sector.
import { revalidatedJson } from '../core/store.js';
import { companyKey } from './private-deals-shared.js';

export const FILLABLE = ['sector', 'subsector', 'businessModel'];
const blank = (v) => !v || /^[-–—_\s]*$/.test(String(v));

let file = null, pending = null, error = null;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** 'idle' | 'loading' | 'ready' | 'failed' */
export const status = () => file ? 'ready' : error ? 'failed' : pending ? 'loading' : 'idle';
export const meta = () => ({ asOf: file?.asOf || null, companies: file ? Object.keys(file.companies || {}).length : null, error });

export function validResearch(v) {
  return !!v && typeof v === 'object' && v.companies && typeof v.companies === 'object'
    && Object.values(v.companies).every((c) => c && typeof c.name === 'string' && typeof c.url === 'string' && /^https?:\/\//.test(c.url) && typeof c.quote === 'string');
}
export function load() {
  if (file || pending) return pending || Promise.resolve(file);
  pending = revalidatedJson('data/private-company-sectors.json')
    .then((value) => { if (!validResearch(value)) throw Error('Invalid company research file'); file = value; error = null; })
    .catch((e) => { error = e?.message || 'Company research unavailable'; })
    .finally(() => { pending = null; listeners.forEach((fn) => fn()); });
  return pending;
}
/** For tests: install a research file without a network read. */
export function prime(value) { file = validResearch(value) ? value : null; listeners.forEach((fn) => fn()); }

const memo = new WeakMap();
/** Fill blank sector fields (see the header). Pure over (rows, research); memoised on the row array, so a
 *  repaint over unchanged captures returns the same row objects and every per-row cache below holds. */
export function withResearchedFields(rows, research = file) {
  if (!Array.isArray(rows)) return rows;
  const held = memo.get(rows);
  if (held && held.research === research) return held.out;
  const own = new Map();
  for (const r of rows) {
    const k = companyKey(r?.company); if (!k) continue;
    const e = own.get(k) || {};
    for (const f of FILLABLE) if (!blank(r[f]) && !e[f]) e[f] = r[f];
    own.set(k, e);
  }
  const companies = research?.companies || {}, notStartup = research?.notStartup || {}, notFound = research?.notFound || {};
  const out = rows.map((r) => {
    if (!r || !FILLABLE.some((f) => blank(r[f]))) return r;
    const k = companyKey(r.company), was = r.companyAsPublished ? companyKey(r.companyAsPublished) : null;
    // A name cleaned of its backer ("Sachin Bansal-backed Navi" → "Navi") still finds research filed under
    // the name as published.
    const pick = (map) => map[k] || (was && map[was]) || null;
    const mine = own.get(k) || {}, web = pick(companies);
    const values = {}, filled = {};
    for (const f of FILLABLE) {
      if (!blank(r[f])) continue;
      if (mine[f]) { values[f] = mine[f]; filled[f] = 'deal'; }
      else if (web?.[f]) { values[f] = web[f]; filled[f] = 'web'; }
    }
    const nas = !web ? pick(notStartup) : null;
    const nf = pick(notFound);
    if (!Object.keys(filled).length && !nas && !nf) return r;
    return { ...r, ...values, filledFields: filled,
      research: Object.values(filled).includes('web') ? { url: web.url, publisher: web.publisher, quote: web.quote, what: web.what, confidence: web.confidence, method: web.method === 'auto' ? 'auto' : 'desk' } : null,
      notStartup: nas, notFound: nf };
  });
  memo.set(rows, { research, out });
  return out;
}
/** How each of a row's three fields was arrived at, for the export: 'source' | 'deal' | 'web' | '' (blank). */
export function fieldBasis(row, field) {
  if (row?.filledFields?.[field]) return row.filledFields[field];
  return blank(row?.[field]) ? '' : 'source';
}
