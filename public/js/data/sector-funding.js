// GLOW-OWNED. B2 (client call, Dec 2026): "which sector has received how much funding… a bar chart quarter
// wise… then further split sector wise… two years or one year". Pure: no DOM, no network.
//
// Reads the Private Market deal rows the table already shows (one row per deal, sectors already under one
// name) and adds them up per calendar quarter and sector. Four rules keep the sums honest:
//   1. Only funding rounds count. Acquisitions, mergers and "in talks" reports are left out.
//   2. Amounts are added only in US dollars, because almost every round is reported in dollars and two
//      currencies cannot be added without an exchange rate we do not hold. A round in another currency,
//      or with no amount, still counts as a deal and is named in the notes — never added as zero.
//   3. A deal with no date, or with no sector, is left out and counted in the notes. Deals read from news
//      headlines carry no sector (and include loans, IPO plans and foreign takeovers), so a sector chart
//      reads the deals the funding tables file under a sector — Inc42's Funding Galore above all.
//   4. The newest quarter is marked "to date" until it has ended, so a short quarter is not read as a fall.

const QUARTER_MONTHS = ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'];
export const OTHER = 'Other sectors';

const dayOf = (row) => {
  const d = String(row?.dateISO || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
};
/** '2026-Q3' for a day in July–September 2026. */
export const quarterKey = (day) => `${day.slice(0, 4)}-Q${Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1}`;
export const quarterLabel = (key) => `${QUARTER_MONTHS[Number(key.slice(-1)) - 1]} ${key.slice(0, 4)}`;
/** First and last day of a quarter, for narrowing the table to it. */
export function quarterRange(key) {
  const y = key.slice(0, 4), q = Number(key.slice(-1));
  const from = `${y}-${String(q * 3 - 2).padStart(2, '0')}-01`;
  const last = new Date(Date.UTC(Number(y), q * 3, 0)).getUTCDate();
  return { from, to: `${y}-${String(q * 3).padStart(2, '0')}-${last}` };
}
/** The last `count` quarters ending with the one `today` falls in, oldest first. */
export function recentQuarters(today, count) {
  let y = Number(today.slice(0, 4)), q = Math.floor((Number(today.slice(5, 7)) - 1) / 3) + 1;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.unshift(`${y}-Q${q}`);
    q -= 1; if (q === 0) { q = 4; y -= 1; }
  }
  return out;
}
export const isFundingRound = (row) => (row?.kind === 'funding' || !row?.kind) && row?.status !== 'talks';

/**
 * Funding per quarter and sector.
 * @param rows deal rows (as the Private Market table holds them)
 * @param {{ today: string, quarters?: number, top?: number, measure?: 'usd'|'count' }} opts
 * @returns {{ quarters, sectors, cells, totals, notes }} where cells[quarter][sector] = { usd, count }.
 *   `sectors` is the top sectors by the chosen measure over the window, then "Other sectors" if any.
 */
export function sectorFunding(rows, { today, quarters = 8, top = 8, measure = 'usd' } = {}) {
  const keys = recentQuarters(today, quarters);
  const inWindow = new Set(keys);
  const current = quarterKey(today);
  const notes = { undated: 0, noSector: 0, noAmount: 0, otherCurrency: 0, notFunding: 0, deals: 0, latestDay: '' };
  const raw = new Map(keys.map((k) => [k, new Map()]));
  const bySector = new Map();
  for (const row of rows || []) {
    if (!isFundingRound(row)) { notes.notFunding += 1; continue; }
    const day = dayOf(row);
    if (!day) { notes.undated += 1; continue; }
    const q = quarterKey(day);
    if (!inWindow.has(q) || day > today) continue;
    const sector = String(row.sector || '').trim();
    if (!sector) { notes.noSector += 1; continue; }
    if (day > notes.latestDay) notes.latestDay = day;
    const usd = row.currency === 'USD' && Number.isFinite(row.amountValue) && row.amountValue > 0 ? row.amountValue : 0;
    if (!row.amountValue) notes.noAmount += 1;
    else if (row.currency !== 'USD') notes.otherCurrency += 1;
    notes.deals += 1;
    const cell = raw.get(q).get(sector) || { usd: 0, count: 0 };
    cell.usd += usd; cell.count += 1;
    raw.get(q).set(sector, cell);
    const s = bySector.get(sector) || { usd: 0, count: 0 };
    s.usd += usd; s.count += 1; bySector.set(sector, s);
  }
  const rank = [...bySector].sort((a, b) => (b[1][measure] - a[1][measure]) || (b[1].count - a[1].count) || a[0].localeCompare(b[0])).map(([s]) => s);
  const shown = rank.slice(0, top);
  const shownSet = new Set(shown);
  const hasOther = rank.length > shown.length;
  const sectors = hasOther ? [...shown, OTHER] : shown;
  const cells = {}, totals = {};
  for (const k of keys) {
    cells[k] = {}; totals[k] = { usd: 0, count: 0 };
    for (const [sector, c] of raw.get(k)) {
      const name = shownSet.has(sector) ? sector : OTHER;
      const into = cells[k][name] || (cells[k][name] = { usd: 0, count: 0 });
      into.usd += c.usd; into.count += c.count;
      totals[k].usd += c.usd; totals[k].count += c.count;
    }
  }
  const round = (n) => Math.round(n * 10) / 10;
  for (const k of keys) {
    totals[k].usd = round(totals[k].usd);
    for (const c of Object.values(cells[k])) c.usd = round(c.usd);
  }
  return {
    quarters: keys.map((key) => ({ key, label: quarterLabel(key), partial: key === current })),
    sectors, otherSectors: rank.slice(top), cells, totals, notes, measure,
  };
}

/** "$1,234 Mn" / "$1.2 Bn" for a USD amount held in millions. */
export function formatUsdMn(mn) {
  if (!Number.isFinite(mn) || mn <= 0) return '$0';
  if (mn >= 1000) return `$${(mn / 1000).toFixed(mn >= 10000 ? 0 : 1)} Bn`;
  return `$${mn >= 100 ? Math.round(mn).toLocaleString('en-US') : mn.toFixed(1).replace(/\.0$/, '')} Mn`;
}
