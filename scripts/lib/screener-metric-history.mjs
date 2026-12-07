// scripts/lib/screener-metric-history.mjs — pure, dependency-free builders for a company's metric
// history record (public/js/data/metric-history-shared.js has the shape and every derivation).
// GLOW-OWNED.
//
// Three Screener.in reads make one record, and every number in it is Screener's own, reproduced:
//   • the company page  → the annual P&L / balance sheet / cash flow (via the existing parser in
//                          lib/screener-fundamentals.mjs), the dividend payout row and the ratios
//                          table (ROCE % for most companies, ROE % for financials), and the headline
//                          market cap and price of the day;
//   • the P&L schedule  → "Profit for EPS" per year (the profit the EPS is struck on), which with
//                          the EPS gives each year's share count;
//   • the chart API     → the weekly price, P/E and P/B since 2005 or listing.
// Nothing here fetches; the walk (scripts/scrape-metric-history.mjs) does, and tests feed these
// functions recorded responses.

import { parseScreenerFundamentals, _internal } from './screener-fundamentals.mjs';
import { encodeWeekly, decodeWeeklyDates, periodEnd, periodKey, HISTORY_VERSION } from '../../public/js/data/metric-history-shared.js';

const { plRow, plYears, num } = _internal;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const section = (html, id) => (html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?<\\/section>`, 'i')) || [''])[0];

/** Trim a row to its header length — a row is one cell per column, never more. */
const fit = (row, n) => Array.from({ length: n }, (_, i) => (fin(row?.[i]) ? row[i] : null));
const anyFinite = (row) => (row || []).some(fin);

/** The parts of the company page the history needs, beyond the existing fundamentals parser. */
export function parsePageForHistory(html, { symbol, url = '', basis = 'consolidated' } = {}) {
  const f = parseScreenerFundamentals(html, { symbol, url, basis });
  if (!f) return null;
  const pl = section(html, 'profit-loss');
  const plY = f.annual?.years || [];
  const ratios = section(html, 'ratios');
  const rY = plYears(ratios);
  const bs = f.balanceSheet || {};
  const bsSec = section(html, 'balance-sheet');
  const cf = f.cashFlow || {};
  // A lender's P&L tops out at "Revenue", not "Sales"; its balance sheet says "Borrowing", not
  // "Borrowings" (plRow matches on the label's start, so 'Borrowing' reads both).
  const salesRow = anyFinite(f.annual.sales) ? f.annual.sales : plRow(pl, 'Revenue');
  const salesLabel = anyFinite(f.annual.sales) ? 'Sales' : anyFinite(salesRow) ? 'Revenue' : null;
  return {
    parsed: f,
    annual: {
      pl: {
        years: plY,
        ...(salesLabel && salesLabel !== 'Sales' ? { salesLabel } : {}),
        sales: fit(salesRow, plY.length),
        netProfit: fit(f.annual.netProfit, plY.length),
        eps: fit(f.annual.eps, plY.length),
        payoutPct: fit(plRow(pl, 'Dividend Payout %'), plY.length),
        profitForEps: Array(plY.length).fill(null),
      },
      bs: {
        years: bs.years || [],
        equityCapital: fit(bs.equityCapital, (bs.years || []).length),
        reserves: fit(bs.reserves, (bs.years || []).length),
        borrowings: fit(plRow(bsSec, 'Borrowing'), (bs.years || []).length),
        deposits: fit(plRow(bsSec, 'Deposits'), (bs.years || []).length),
      },
      cf: { years: cf.years || [], operating: fit(cf.operating, (cf.years || []).length) },
      ratios: { years: rY, rocePct: fit(plRow(ratios, 'ROCE %'), rY.length), roePct: fit(plRow(ratios, 'ROE %'), rY.length) },
    },
  };
}

/** Screener's Net Profit schedule → Profit for EPS aligned to the P&L's own year labels. The
 *  schedule keys are "Mon YYYY" (a 15-month year is keyed by its last month), so labels are matched
 *  on that head; an absent key stays null. */
export function profitForEpsFromSchedule(schedule, plYearsList) {
  const row = schedule && typeof schedule === 'object' ? schedule['Profit for EPS'] : null;
  if (!row || typeof row !== 'object') return Array(plYearsList.length).fill(null);
  const byHead = new Map();
  for (const [k, v] of Object.entries(row)) {
    const m = String(k).match(/^([A-Za-z]{3})\w*\s+(\d{4})/);
    if (m) byHead.set(`${m[1].toLowerCase()} ${m[2]}`, num(v));
  }
  return plYearsList.map((y) => {
    if (/^ttm$/i.test(String(y).trim())) return null;
    const m = String(y).match(/^([A-Za-z]{3})\w*\s+(\d{4})/);
    const v = m ? byHead.get(`${m[1].toLowerCase()} ${m[2]}`) : null;
    return fin(v) ? v : null;
  });
}

/** Screener's chart response (Price, Price to Earning, Price to book value datasets) → the weekly
 *  block: dates from the Price dataset, P/E and P/B aligned to them by date. Returns null when the
 *  response carries no price at all. */
export function weeklyFromChart(chart) {
  const sets = Array.isArray(chart?.datasets) ? chart.datasets : [];
  const pick = (re) => sets.find((d) => re.test(`${d.metric || ''}`));
  const price = pick(/^price$/i);
  if (!price || !Array.isArray(price.values) || !price.values.length) return null;
  const rows = price.values
    .map(([t, v]) => [String(t).slice(0, 10), num(v)])
    .filter(([t]) => /^\d{4}-\d{2}-\d{2}$/.test(t))
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  // One row per date — a repeated date keeps its last value.
  const dedup = [];
  for (const r of rows) { if (dedup.length && dedup[dedup.length - 1][0] === r[0]) dedup[dedup.length - 1] = r; else dedup.push(r); }
  const dates = dedup.map((r) => r[0]);
  const align = (ds) => {
    const m = new Map((ds?.values || []).map(([t, v]) => [String(t).slice(0, 10), num(v)]));
    return dates.map((t) => { const v = m.get(t); return fin(v) ? v : null; });
  };
  const enc = encodeWeekly(dates);
  return {
    from: enc.from,
    step: enc.step,
    price: dedup.map((r) => (fin(r[1]) ? r[1] : null)),
    pe: align(pick(/^price to earning$/i)),
    pb: align(pick(/^price to book value$/i)),
    note: price.meta?.note ? String(price.meta.note) : null,
  };
}

/** Put the three reads together into the stored record. `fetchedOn` is the read's day (YYYY-MM-DD). */
export function buildRecord({ page, schedule, chart, ticker, name }) {
  const { parsed, annual } = page;
  annual.pl.profitForEps = profitForEpsFromSchedule(schedule, annual.pl.years);
  const weekly = chart ? weeklyFromChart(chart) : null;
  const r = parsed.ratios || {};
  const rec = {
    v: HISTORY_VERSION,
    ticker: String(ticker).toUpperCase(),
    name: name || parsed.name || ticker,
    basis: parsed.basis,
    sourceUrl: parsed.sourceUrl || null,
    current: {
      marketCapCr: fin(r.marketCap) ? r.marketCap : null,
      price: fin(r.price) ? r.price : null,
      pe: fin(r.pe) ? r.pe : null,
      roce: fin(r.roce) ? r.roce : null,
      roe: fin(r.roe) ? r.roe : null,
      divYieldPct: fin(r.divYield) ? r.divYield : null,
    },
    weekly,
    annual,
  };
  // Drop empty optional rows so a file carries only what Screener printed.
  if (!anyFinite(annual.ratios.rocePct)) delete annual.ratios.rocePct;
  if (!anyFinite(annual.ratios.roePct)) delete annual.ratios.roePct;
  if (!annual.ratios.rocePct && !annual.ratios.roePct) delete annual.ratios;
  if (!anyFinite(annual.pl.profitForEps)) delete annual.pl.profitForEps;
  if (!anyFinite(annual.pl.payoutPct)) delete annual.pl.payoutPct;
  if (annual.bs && !anyFinite(annual.bs.deposits)) delete annual.bs.deposits;
  if (!annual.bs.years.length) delete annual.bs;
  if (!annual.cf.years.length) delete annual.cf;
  return rec;
}


// ---- keeping earlier years ---------------------------------------------------------------------
// Screener's page shows a bounded window of annual columns (about twelve years), which rolls forward
// a year at a time. A record is the retained HISTORY, not the latest window, so each annual table is
// merged by period with the previous record before it is written: a period this read carries takes
// this read's figures (Screener can restate), a period only the earlier read carried is kept as it
// was, and the TTM column is only ever this read's. Columns are matched on the "Mon YYYY" head, so a
// relabelled year ("Mar 2026" → "Mar 2026 15m") is one period.

const ANNUAL_BLOCKS = {
  pl: ['sales', 'netProfit', 'eps', 'payoutPct', 'profitForEps'],
  bs: ['equityCapital', 'reserves', 'borrowings', 'deposits'],
  cf: ['operating'],
  ratios: ['rocePct', 'roePct'],
};

function mergeBlock(next, prev, cols) {
  if (!prev?.years?.length) return { block: next, kept: 0 };
  if (!next?.years?.length) return { block: prev, kept: prev.years.filter((y) => periodEnd(y)).length };
  const rows = new Map();   // periodKey → { label, end, values: { col: v } }
  const add = (block, wins) => block.years.forEach((label, i) => {
    const key = periodKey(label);
    if (!key || !periodEnd(label)) return;                   // TTM and anything undated: this read's only
    if (rows.has(key) && !wins) return;
    rows.set(key, { label, end: periodEnd(label), values: Object.fromEntries(cols.map((c) => [c, Array.isArray(block[c]) ? block[c][i] ?? null : null])) });
  });
  add(prev, false);
  const prevKeys = new Set(rows.keys());
  add(next, true);
  const nextKeys = new Set(next.years.map(periodKey).filter(Boolean));
  const kept = [...prevKeys].filter((k) => !nextKeys.has(k)).length;
  const ordered = [...rows.values()].sort((a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0));
  const ttmIdx = next.years.findIndex((y) => !periodEnd(y));
  const merged = { ...next, years: ordered.map((r) => r.label) };
  for (const c of cols) {
    const has = Array.isArray(next[c]) || Array.isArray(prev[c]);
    if (!has) { delete merged[c]; continue; }
    merged[c] = ordered.map((r) => (typeof r.values[c] === 'number' && Number.isFinite(r.values[c]) ? r.values[c] : null));
  }
  if (ttmIdx >= 0) {
    merged.years.push(next.years[ttmIdx]);
    for (const c of cols) if (merged[c]) merged[c].push(Array.isArray(next[c]) ? next[c][ttmIdx] ?? null : null);
  }
  for (const c of cols) if (merged[c] && !merged[c].some((v) => typeof v === 'number' && Number.isFinite(v))) delete merged[c];
  return { block: merged, kept };
}

/** Merge each annual table of `rec` with the same table of `prev` by period (see above). Returns the
 *  record, with `keptYears` counting periods only the earlier read carried. */
export function keepEarlierYears(rec, prev) {
  if (!rec?.annual || !prev?.annual) return rec;
  // Consolidated and standalone figures are different measurements: a record that switched basis
  // keeps nothing from the other one, so no chart joins two bases under one label.
  if (prev.basis && rec.basis && prev.basis !== rec.basis) { delete rec.keptYears; return rec; }
  const kept = {};
  for (const [name, cols] of Object.entries(ANNUAL_BLOCKS)) {
    const out = mergeBlock(rec.annual[name], prev.annual[name], cols);
    if (out.block) rec.annual[name] = out.block;
    kept[name] = out.kept;
  }
  // Years, not balance-sheet dates (which include half-years): counted on the P&L where it exists.
  const keptYears = kept.pl || kept.ratios || kept.cf || 0;
  if (keptYears) rec.keptYears = keptYears; else delete rec.keptYears;
  return rec;
}

/** The weekly record is retained history too. A chart that comes back starting LATER than the record
 *  already held (a truncated answer, or the days=10000 window rolling past the first captured week)
 *  keeps the earlier weeks: every held week before this answer's first date is put back in front of
 *  it, price, P/E and P/B alike. Never across a change of basis. `keptWeeks` counts them. */
export function keepEarlierWeeks(rec, prev) {
  if (!rec?.weekly || !prev?.weekly) return rec;
  if (prev.basis && rec.basis && prev.basis !== rec.basis) return rec;
  const prevDates = decodeWeeklyDates(prev.weekly);
  const nextDates = decodeWeeklyDates(rec.weekly);
  if (!prevDates.length || !nextDates.length) return rec;
  const cut = prevDates.findIndex((t) => t >= nextDates[0]);
  const n = cut < 0 ? prevDates.length : cut;
  if (n <= 0) { delete rec.keptWeeks; return rec; }
  const take = (col) => [...(prev.weekly[col] || []).slice(0, n).map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)), ...(rec.weekly[col] || [])];
  const enc = encodeWeekly([...prevDates.slice(0, n), ...nextDates]);
  rec.weekly = { ...rec.weekly, from: enc.from, step: enc.step, price: take('price'), pe: take('pe'), pb: take('pb') };
  rec.keptWeeks = n;
  return rec;
}
