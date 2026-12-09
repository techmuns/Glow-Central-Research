// Fills the theme report's listed rows from public/data/themes/market-extra.json (scripts/scrape-theme-market.mjs).
// ONLY a field the daily captures left empty is filled, and every filled row says from where and when.
// A field that is still empty carries the reason Screener gave for it (no P/E on a loss, a listing too
// recent for a 6-month move), so the report can print the reason instead of a bare dash.
export const MARKET_FIELDS = ['cmp', 'marketCapCr', 'pe', 'pb', 'change1d', 'change1m', 'return6m'];
const MOVES = new Set(['change1d', 'change1m', 'return6m']);
const STALE_DAYS = 10;

// Screener's page was read and still printed nothing for this field: say so, so the cell is never a bare dash.
// (An entry read before a field's own note existed carries no note, which is how this one case was found.)
function readNote(f, e) {
  if (f === 'pb') return 'Screener prints no book value for this company yet';
  if (f === 'pe') return 'Screener prints no P/E (a loss, or no earnings to divide by)';
  return `Screener's page printed no figure for this${e.readAt ? ` (read ${e.readAt.slice(0, 10)})` : ''}`;
}

/** @returns the row, with the missing fields filled, `filled` naming them, and `notes` for what stays empty. */
export function fillFromMarketExtra(row, extra, asOf = Date.now()) {
  const e = extra?.companies?.[row.ticker || row.key];
  if (!e) return row;
  const ageDays = e.priceDate ? (asOf - Date.parse(`${e.priceDate}T00:00:00Z`)) / 86400000 : Infinity;
  const stale = ageDays > STALE_DAYS;
  const out = { ...row };
  const fields = [];
  const notes = { ...(row.notes || {}) };
  for (const f of MARKET_FIELDS) {
    if (Number.isFinite(row[f])) continue;
    // A move from a close weeks old is not today's move: a company not traded since says so instead.
    if (MOVES.has(f) && stale) { notes[f] = e.priceDate ? `not traded since ${e.priceDate} on Screener's chart` : 'no daily closes on Screener'; continue; }
    if (Number.isFinite(e[f])) { out[f] = e[f]; fields.push(f); }
    else notes[f] = e.notes?.[f] || readNote(f, e);
  }
  if (fields.length) {
    out.filled = { source: 'Screener.in', url: e.url || null, basis: e.basis || null, readAt: e.readAt || null, priceDate: e.priceDate || null, fields,
      ...(fields.includes('pb') ? { pbDerived: 'Current Price ÷ Book Value, both Screener\'s' } : {}), ...(stale ? { lastTraded: e.priceDate || null } : {}) };
    if (!out.priceDate && e.priceDate) out.priceDate = e.priceDate;
  }
  if (Object.keys(notes).length) out.notes = notes;
  return out;
}
