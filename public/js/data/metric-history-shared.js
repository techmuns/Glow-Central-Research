// data/metric-history-shared.js — ONE definition of a company's metric history. GLOW-OWNED.
//
// Pure: no DOM, no fetch. Imported by the browser (data/metric-history.js → ui/metric-history.js),
// by the runner capture (scripts/scrape-metric-history.mjs, which encodes with it and reconciles
// against it before writing) and by the offline test (scripts/verify-metric-history.mjs), so the
// three cannot disagree about what a series is.
//
// A RECORD is one company's capture from Screener.in, stored in its shard (shardOf, below):
//   weekly  — Screener's own weekly chart: closing price, P/E and P/B (split- and bonus-adjusted by
//             Screener), one row per week since 2005 or listing.
//   annual  — Screener's own annual tables: the P&L (sales, net profit, EPS, dividend payout %, and
//             Profit for EPS from its schedule), the balance sheet (equity capital, reserves,
//             borrowings, with its latest half-year column), the cash flow (operating cash) and the
//             ratios table (ROCE % for most companies, ROE % for financials).
//   current — Screener's own headline figures on the day of the read (market cap, price, …).
//
// Every chip on the Framework popup maps to ONE series here, and each says which kind it is:
//   reproduced — Screener's own figure, unchanged (P/E, P/B, ROCE, and ROE where Screener prints it);
//   derived    — computed by this dashboard from Screener's own figures, with the method stated in
//                words on the chart (market cap, 3-year growth, D/E, cash conversion, ROE elsewhere,
//                dividend yield).
// A period with no figure is a GAP (null), never a zero and never an interpolation, and a metric
// whose history cannot be built says so in words (`reason`) rather than drawing anything.

export const HISTORY_VERSION = 1;
export const HISTORY_DIR = 'data/metric-history';
export const HISTORY_INDEX = `${HISTORY_DIR}/index.json`;

/** The shard a company's record lives in: public/data/metric-history/<shard>.json, one of 256.
 *  ~1,800 companies in one file each would add ~1,800 files to a static deploy already near its
 *  file-count ceiling, so records are grouped by a stable hash of the symbol (FNV-1a) — about seven
 *  companies, ~50 KB gzipped, per file. A chip fetches only its company's shard. */
export const SHARDS = 256;
export function shardOf(ticker) {
  const s = String(ticker || '').trim().toUpperCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return (h % SHARDS).toString(16).padStart(2, '0');
}
export const shardPath = (shard) => `${HISTORY_DIR}/${shard}.json`;

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (x, d) => (fin(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

// ---- weekly encoding -----------------------------------------------------------------------------
// Dates are stored as the first date plus day gaps (mostly 7), so a 20-year weekly series costs a
// couple of characters a week; every value column is aligned to those dates, null where Screener
// prints none.

export function encodeWeekly(dates) {
  if (!dates.length) return { from: null, step: [] };
  const step = [];
  for (let i = 1; i < dates.length; i++) step.push(Math.round((Date.parse(dates[i]) - Date.parse(dates[i - 1])) / DAY));
  return { from: dates[0], step };
}

export function decodeWeeklyDates(weekly) {
  if (!weekly || !weekly.from) return [];
  const out = [weekly.from];
  let t = Date.parse(`${weekly.from}T00:00:00Z`);
  for (const d of weekly.step || []) { t += d * DAY; out.push(iso(t)); }
  return out;
}

// ---- financial-year labels -----------------------------------------------------------------------
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** "Mar 2026" / "Mar 2026 15m" / "Sep 2026" → the period's last day ("2026-03-31"); "TTM" → null. */
export function periodEnd(label) {
  const m = String(label || '').match(/^([A-Za-z]{3})\w*\s+(\d{4})/);
  if (!m || !(m[1].toLowerCase() in MONTHS)) return null;
  return iso(Date.UTC(Number(m[2]), MONTHS[m[1].toLowerCase()] + 1, 0));
}
/** The period's length in months: "Mar 2026 15m" → 15, an ordinary year → 12. */
export const periodMonths = (label) => { const m = String(label || '').match(/\b(\d{1,2})\s*m\b/i); return m ? Number(m[1]) : 12; };
/** The "Mon YYYY" head of a label, so "Mar 2026 15m" and a schedule's "Mar 2026" key match. */
export const periodKey = (label) => { const m = String(label || '').match(/^([A-Za-z]{3})\w*\s+(\d{4})/); return m ? `${m[1].slice(0, 1).toUpperCase()}${m[1].slice(1, 3).toLowerCase()} ${m[2]}` : null; };

// ---- the metrics ---------------------------------------------------------------------------------
// `key` is the funnel-fundamentals field the chip shows (data/funnel-metrics.js); `fmt` how a value
// prints; `kind` the series' resolution; `level` whether a change is read as a percentage (a level)
// or as an absolute move (a ratio already in % or ×).

export const HISTORY_METRICS = [
  { key: 'marketCapCr', label: 'Market cap', fmt: 'cr', kind: 'weekly', level: true },
  { key: 'roce', label: 'ROCE', fmt: 'pct', kind: 'annual' },
  { key: 'roe', label: 'ROE', fmt: 'pct', kind: 'annual' },
  { key: 'salesGrowth3y', label: 'Sales growth, 3 years', fmt: 'pct', kind: 'annual' },
  { key: 'profitVar3y', label: 'Profit growth, 3 years', fmt: 'pct', kind: 'annual' },
  { key: 'debtToEquity', label: 'Debt / equity', fmt: 'x', kind: 'annual' },
  { key: 'cashConversionPct', label: 'Cash conversion', fmt: 'pct', kind: 'annual' },
  { key: 'pe', label: 'P/E', fmt: 'x', kind: 'weekly' },
  { key: 'pb', label: 'P/B', fmt: 'x', kind: 'weekly' },
  { key: 'divYieldPct', label: 'Dividend yield', fmt: 'pct', kind: 'weekly' },
];
export const metricSpec = (key) => HISTORY_METRICS.find((m) => m.key === key) || null;

// ---- formatting ----------------------------------------------------------------------------------
const inr = (v, dp = 0) => v.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp }).replace(/^-/, '−');

export function fmtValue(key, v) {
  if (!fin(v)) return '—';
  const f = metricSpec(key)?.fmt;
  if (f === 'cr') return v >= 100000 ? `₹${inr(v / 100000, 2)}L Cr` : `₹${inr(Math.round(v))} Cr`;
  // A whole number stays whole: Screener prints ROCE and ROE in whole per cent, and "21.0%" would
  // claim a decimal it never published.
  if (f === 'pct') return `${inr(v, Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : 1)}%`;
  if (f === 'x') return `${inr(v, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)}×`;
  return inr(v, 2);
}

export function fmtAxis(key, v) {
  if (!fin(v)) return '';
  const f = metricSpec(key)?.fmt;
  const a = Math.abs(v);
  if (f === 'cr') return a >= 100000 ? `${inr(v / 100000, a >= 1000000 ? 0 : 1)}L` : inr(Math.round(v));
  const dp = a >= 10 || Number.isInteger(v) ? 0 : 1;
  if (f === 'pct') return `${inr(v, dp)}%`;
  if (f === 'x') return `${inr(v, a >= 10 || Number.isInteger(v) ? 0 : a >= 1 ? 1 : 2)}×`;
  return inr(v, dp);
}

/** A change across a window, said the way the metric is read: a level in %, a ratio in pp or ×. */
export function fmtChange(key, from, to) {
  if (!fin(from) || !fin(to)) return null;
  const spec = metricSpec(key);
  if (spec?.level) {
    if (!(from > 0)) return null;
    const pct = ((to / from) - 1) * 100;
    return `${pct >= 0 ? '+' : '−'}${inr(Math.abs(pct), Math.abs(pct) >= 100 ? 0 : 1)}%`;
  }
  const d = to - from;
  const sign = d >= 0 ? '+' : '−';
  const whole = Number.isInteger(from) && Number.isInteger(to);
  if (spec?.fmt === 'pct') return `${sign}${inr(Math.abs(d), whole ? 0 : 1)} pp`;
  // A move in a multiple is said without the × — "+12.5×" reads as "12.5 times"; the "from 19.5×"
  // beside it carries the unit.
  if (spec?.fmt === 'x') return `${sign}${inr(Math.abs(d), Math.abs(d) >= 10 ? 1 : 2)}`;
  return `${sign}${inr(Math.abs(d), 2)}`;
}

// ---- derivations ---------------------------------------------------------------------------------

const yearRows = (block) => (block?.years || []).map((label, i) => ({ label, i, end: periodEnd(label), months: periodMonths(label) }));
const at = (arr, i) => (Array.isArray(arr) && fin(arr[i]) ? arr[i] : null);

/** A weekly column as points. Where Screener's weekly record itself skips more than three weeks (a
 *  trading suspension, a hole in the source), a null point is put a week after the last figure, so a
 *  chart breaks there instead of drawing a straight line across months nobody traded. */
export const WEEKLY_BREAK_DAYS = 21;
function weeklyColumn(record, col) {
  const dates = decodeWeeklyDates(record?.weekly);
  const vals = record?.weekly?.[col] || [];
  const out = [];
  dates.forEach((t, i) => {
    out.push({ t, v: fin(vals[i]) ? vals[i] : null });
    const next = dates[i + 1];
    if (next && (Date.parse(next) - Date.parse(t)) / DAY > WEEKLY_BREAK_DAYS) out.push({ t: iso(Date.parse(t) + 7 * DAY), v: null });
  });
  return out;
}

/** Each P&L financial year (TTM excluded) with its end date, start date and length. A year's start is
 *  derived from its OWN length — never from the previous row, which across a hole in the table (HAZOOR
 *  goes from Mar 2015 to Mar 2024) would stretch one year over nine. `follows` says whether the row
 *  before it is the period immediately before it. */
function plYears(record) {
  const rows = yearRows(record?.annual?.pl).filter((r) => r.end);
  rows.forEach((r, j) => {
    r.start = iso(Date.UTC(Number(r.end.slice(0, 4)), Number(r.end.slice(5, 7)) - r.months, 1));
    const prev = rows[j - 1];
    r.follows = !!prev && Math.abs((Date.parse(r.start) - DAY - Date.parse(prev.end)) / DAY) <= 10;
  });
  return rows;
}

/** Shares outstanding per financial year (crore): Screener's Profit for EPS ÷ EPS — that year's
 *  weighted-average count, on Screener's split- and bonus-adjusted EPS basis (the same basis as its
 *  adjusted price). A year missing either figure, or with a non-positive result, has no count. */
export const SHARE_COUNT_TOLERANCE = 0.025;
export function sharesByYear(record) {
  const pl = record?.annual?.pl || {};
  return plYears(record).map((r) => {
    const pfe = at(pl.profitForEps, r.i);
    const eps = at(pl.eps, r.i);
    const s = pfe != null && eps != null && eps !== 0 ? pfe / eps : null;
    // Screener prints profit in whole crore and EPS to the paisa, so a small profit gives a loose
    // count (₹3 Cr ÷ ₹0.18 is anywhere from 13.9 to 19.4 crore shares). A year whose rounding alone
    // could move the count by more than SHARE_COUNT_TOLERANCE is left without one.
    const slack = pfe != null && eps != null && pfe !== 0 && eps !== 0 ? 0.5 / Math.abs(pfe) + 0.005 / Math.abs(eps) : Infinity;
    return { ...r, shares: s != null && s > 0 && slack <= SHARE_COUNT_TOLERANCE ? s : null };
  });
}

/** Today's share count (crore), from Screener's own market cap ÷ price on the day of the read. */
export function sharesToday(record) {
  const c = record?.current || {};
  return fin(c.marketCapCr) && fin(c.price) && c.price > 0 ? c.marketCapCr / c.price : null;
}

function marketCapSeries(record) {
  const prices = weeklyColumn(record, 'price');
  if (!prices.length) return { points: [], reason: 'Screener\'s price chart could not be read for this company, so there is no price history to value.' };
  const years = sharesByYear(record);
  const today = sharesToday(record);
  const lastEnd = years.length ? years[years.length - 1].end : null;
  const points = prices.map(({ t, v }) => {
    if (v == null) return { t, v: null };
    let s = null;
    if (lastEnd && t > lastEnd) s = today;
    else { const y = years.find((r) => t >= r.start && t <= r.end); s = y ? y.shares : null; }
    // To the hundredth of a crore, as Screener prints it: whole crore moved a ₹35 Cr company's
    // latest point by 1.4% (December 2026, Margo Finance) — the display still rounds to whole crore.
    return { t, v: s != null ? round(v * s, 2) : null };
  });
  if (!points.some((p) => p.v != null)) return { points: [], reason: 'Screener prints no share count for this company (Profit for EPS and EPS), so its price history cannot be turned into a market cap.' };
  return { points };
}

function annualFromPl(record, col) {
  const pl = record?.annual?.pl || {};
  return plYears(record).map((r) => ({ t: r.end, label: r.label, v: at(pl[col], r.i) }));
}

/** Rolling 3-year compound growth of an annual P&L line, in % — each financial year over the year
 *  three columns earlier. Only between two positive 12-month figures exactly ~3 years apart; a loss,
 *  a zero, a 15-month year or a missing year is a gap. */
function rollingCagr(record, col) {
  const pl = record?.annual?.pl || {};
  const rows = plYears(record);
  return rows.map((r, j) => {
    const base = rows[j - 3];
    let v = null;
    if (base && r.months === 12 && base.months === 12) {
      const span = (Date.parse(r.end) - Date.parse(base.end)) / (365.25 * DAY);
      const a = at(pl[col], base.i);
      const b = at(pl[col], r.i);
      if (Math.abs(span - 3) <= 0.15 && a != null && b != null && a > 0 && b > 0) v = round((Math.pow(b / a, 1 / 3) - 1) * 100, 1);
    }
    return { t: r.end, label: r.label, v };
  });
}

function ratioRow(record, col) {
  const r = record?.annual?.ratios || {};
  return yearRows(r).filter((y) => y.end).map((y) => ({ t: y.end, label: y.label, v: at(r[col], y.i) }));
}

/** Index of a period in another table, matched on its "Mon YYYY" head — the P&L can label a year
 *  "Mar 2026 15m" or "Mar 2026 (S)" where the balance sheet and cash flow say "Mar 2026". */
function indexByPeriod(years, label) {
  const k = periodKey(label);
  return k ? (years || []).findIndex((y) => periodKey(y) === k) : -1;
}

function netWorthAt(record, label) {
  const bs = record?.annual?.bs || {};
  const i = indexByPeriod(bs.years, label);
  if (i < 0) return null;
  const e = at(bs.equityCapital, i); const rs = at(bs.reserves, i);
  return e != null && rs != null ? e + rs : null;
}

/** ROE derived where Screener prints no ROE row: Profit for EPS ÷ the average of the opening and
 *  closing net worth (equity capital + reserves) — Screener's own figures, its own definition. */
function derivedRoe(record) {
  const pl = record?.annual?.pl || {};
  const rows = plYears(record);
  return rows.map((r, j) => {
    // The opening balance sheet must be the year immediately before — across a hole there is none.
    const prev = r.follows ? rows[j - 1] : null;
    // A 9- or 15-month year's profit over a year's average equity is not an annual return: a gap.
    const p = r.months === 12 ? at(pl.profitForEps, r.i) : null;
    const a = prev ? netWorthAt(record, prev.label) : null;
    const b = netWorthAt(record, r.label);
    const avg = a != null && b != null ? (a + b) / 2 : null;
    return { t: r.end, label: r.label, v: p != null && avg != null && avg > 0 ? round((p / avg) * 100, 1) : null };
  });
}

/** Debt ÷ net worth at each balance-sheet date. A bank's balance sheet lists Deposits apart from
 *  Borrowing; its debt is both, the way the current figure on the chip counts it (HDFC Bank: 6.49×
 *  with deposits, 0.98× without). */
const hasDeposits = (record) => (record?.annual?.bs?.deposits || []).some(fin);
function debtToEquitySeries(record) {
  const bs = record?.annual?.bs || {};
  const bank = hasDeposits(record);
  return yearRows(bs).filter((y) => y.end).map((y) => {
    const e = at(bs.equityCapital, y.i); const rs = at(bs.reserves, y.i); const b = at(bs.borrowings, y.i);
    const d = bank ? at(bs.deposits, y.i) : 0;
    const nw = e != null && rs != null ? e + rs : null;
    const debt = b != null && d != null ? b + d : null;
    return { t: y.end, label: y.label, v: debt != null && nw != null && nw > 0 ? round(debt / nw, 2) : null };
  });
}

/** Operating cash ÷ net profit of the SAME financial year, in % — the funnel's own definition. */
function cashConversionSeries(record) {
  const cf = record?.annual?.cf || {};
  const pl = record?.annual?.pl || {};
  return yearRows(cf).filter((y) => y.end).map((y) => {
    const op = at(cf.operating, y.i);
    const pi = indexByPeriod(pl.years, y.label);
    const np = pi >= 0 ? at(pl.netProfit, pi) : null;
    return { t: y.end, label: y.label, v: op != null && np != null && np > 0 ? round((op / np) * 100, 1) : null };
  });
}

/** Dividend per share for each financial year: Screener's EPS × its dividend payout % (whole %).
 *  A payout of 0 is a real zero — nothing was paid; a missing payout is unknown. */
export function dividendsByYear(record) {
  const pl = record?.annual?.pl || {};
  return plYears(record).map((r) => {
    const eps = at(pl.eps, r.i); const po = at(pl.payoutPct, r.i);
    // A 9- or 15-month year's dividend is not a year's dividend: no per-year figure for it.
    if (r.months !== 12) return { ...r, dps: null };
    return { ...r, dps: eps != null && po != null && po >= 0 ? (po === 0 ? 0 : (eps * po) / 100) : null };
  });
}

function divYieldSeries(record) {
  const prices = weeklyColumn(record, 'price');
  if (!prices.length) return { points: [], reason: 'Screener\'s price chart could not be read for this company, so there is no price to measure a yield against.' };
  const years = dividendsByYear(record);
  const points = prices.map(({ t, v }) => {
    let y = null;
    for (const r of years) if (r.end < t) y = r;     // the latest year that had ENDED by this week
    // …and only until the next year would have ended: across a hole in the table there is no
    // dividend for the missing years, so the old one is not carried over them.
    if (y && Date.parse(t) > Date.parse(y.end) + (366 + 10) * DAY) y = null;
    const dps = y ? y.dps : null;
    return { t, v: v != null && v > 0 && dps != null ? round((dps / v) * 100, 2) : null };
  });
  if (!points.some((p) => p.v != null)) return { points: [], reason: 'Screener prints no dividend payout for this company\'s years, so no yield can be measured.' };
  return { points };
}

const SRC = (record) => `Screener.in${record?.basis ? ` (${record.basis})` : ''}`;

/**
 * The history behind one chip. Returns
 *   { key, kind, method: 'reproduced' | 'derived', points: [{ t, v, label? }], how, source }
 * or, where no honest series exists, the same with `points: []` and a `reason` in words.
 */
export function seriesFor(record, key) {
  const spec = metricSpec(key);
  if (!spec) return { key, points: [], reason: 'This metric has no history definition.' };
  const base = { key, kind: spec.kind, source: SRC(record) };
  if (!record) return { ...base, method: null, points: [], reason: 'No history has been captured for this company yet.' };
  const weeklyNote = record.weekly?.note ? ` ${record.weekly.note}` : '';
  const withPts = (method, pts, how, emptyReason) => {
    const points = pts.points || pts;
    const reason = pts.reason || (!points.some((p) => p.v != null) ? emptyReason : null);
    return reason ? { ...base, method, how, points: [], reason } : { ...base, method, how, points };
  };

  switch (key) {
    case 'pe':
      return withPts('reproduced', weeklyColumn(record, 'pe'), `Screener's own weekly P/E — price ÷ trailing-twelve-month EPS — reproduced. A week where Screener prints none (before listing, or across a loss) is left blank.${weeklyNote}`, 'Screener prints no P/E history for this company (a loss-making record has none).');
    case 'pb':
      return withPts('reproduced', weeklyColumn(record, 'pb'), `Screener's own weekly price-to-book, reproduced. A week where Screener prints none is left blank.${weeklyNote}`, 'Screener prints no price-to-book history for this company.');
    case 'marketCapCr':
      return withPts('derived', marketCapSeries(record), `Derived here: Screener's weekly closing price × shares outstanding. Each financial year's count is Screener's Profit for EPS ÷ EPS (that year's weighted-average shares, on the same split- and bonus-adjusted basis as the price); weeks after the latest reported year use today's count (Screener's market cap ÷ price). A week whose year has no count — or one too small a profit to pin within 2.5% — is left blank.${weeklyNote}`);
    case 'divYieldPct':
      return withPts('derived', divYieldSeries(record), 'Derived here: each financial year\'s dividend per share (Screener\'s EPS × its dividend payout %) ÷ that week\'s closing price, applied from the year\'s end until the next one ends. The payout is printed in whole per cent, so the yield is approximate; Screener\'s own figure on the chip is the current one.');
    case 'roce':
      return withPts('reproduced', ratioRow(record, 'rocePct'), 'Screener\'s own annual ROCE %, reproduced as printed (whole per cent).',
        (record.annual?.ratios?.roePct || []).some(fin) ? 'Screener prints no annual ROCE for this company — it reports ROE for financial companies — so there is no ROCE history to show.' : 'Screener prints no annual ROCE for this company.');
    case 'roe': {
      const own = ratioRow(record, 'roePct');
      if (own.some((p) => p.v != null)) return withPts('reproduced', own, 'Screener\'s own annual ROE %, reproduced as printed (whole per cent).');
      return withPts('derived', derivedRoe(record), 'Derived here: Profit for EPS ÷ the average of the opening and closing net worth (equity capital + reserves), all Screener\'s own annual figures. A year without the prior year\'s balance sheet, or one that ran 9 or 15 months, is left blank.', 'Screener prints neither an ROE row nor the Profit for EPS and balance sheet needed to derive one for this company.');
    }
    case 'salesGrowth3y': {
      const word = record.annual?.pl?.salesLabel === 'Revenue' ? 'revenue' : 'sales';
      return withPts('derived', rollingCagr(record, 'sales'), `Derived here: each financial year's ${word} over the ${word} three years earlier, as a compound annual rate — Screener's own annual figures. Only between two positive 12-month years; the chip shows Screener's current figure.`, `Screener's annual ${word} do not span three positive 12-month years for this company.`);
    }
    case 'profitVar3y':
      return withPts('derived', rollingCagr(record, 'netProfit'), 'Derived here: each financial year\'s net profit over the profit three years earlier, as a compound annual rate — Screener\'s own annual figures. A year where either end is a loss is left blank (a growth rate across a loss means nothing).', 'Screener\'s annual net profit does not span three profitable years for this company.');
    case 'debtToEquity':
      return withPts('derived', debtToEquitySeries(record), `Derived here: ${hasDeposits(record) ? 'deposits + borrowings (a bank funds its lending with both)' : 'borrowings'} ÷ net worth (equity capital + reserves) at each balance-sheet date, Screener's own figures — the same definition the current figure uses. The latest point can be a half-year balance sheet.`, 'Screener\'s balance sheet carries no borrowings line for this company, so there is no debt-to-equity history.');
    case 'cashConversionPct':
      return withPts('derived', cashConversionSeries(record), 'Derived here: cash from operating activity ÷ net profit of the same financial year, Screener\'s own figures — the definition the current figure uses. A loss year is left blank.', 'Screener\'s cash-flow statement does not cover a profitable year for this company.');
    default:
      return { ...base, points: [], reason: 'This metric has no history definition.' };
  }
}

// ---- ranges --------------------------------------------------------------------------------------

export const RANGES = [
  { id: '1Y', years: 1 },
  { id: '3Y', years: 3 },
  { id: '5Y', years: 5 },
  { id: '10Y', years: 10 },
  { id: 'Max', years: null },
];

const minusYears = (isoDate, y) => { const d = new Date(`${isoDate}T00:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() - y); return iso(d.getTime()); };

/** The window of a series for a range: every point (gaps included) from `years` before the last
 *  figure to the last figure. */
export function windowPoints(points, rangeId) {
  const vals = points.filter((p) => fin(p.v));
  if (!vals.length) return [];
  const last = vals[vals.length - 1].t;
  const r = RANGES.find((x) => x.id === rangeId);
  const from = r?.years ? minusYears(last, r.years) : vals[0].t;
  return points.filter((p) => p.t >= from && p.t <= last);
}

/** The ranges a series can honestly fill: its figures must reach back the whole range (a week or a
 *  couple of months of slack for where the calendar falls), with enough figures in it to draw a
 *  trend — so an annual series never offers 1Y, and a stock listed two years ago never offers 5Y. */
export function rangesFor(points, kind) {
  const vals = points.filter((p) => fin(p.v));
  if (vals.length < 2) return [];
  const first = vals[0].t;
  const last = vals[vals.length - 1].t;
  const need = kind === 'annual' ? 3 : 8;
  const slackDays = kind === 'annual' ? 62 : 10;
  const out = [];
  for (const r of RANGES) {
    if (!r.years) { out.push(r.id); continue; }
    const from = minusYears(last, r.years);
    if (Date.parse(first) > Date.parse(from) + slackDays * DAY) continue;
    if (windowPoints(points, r.id).filter((p) => fin(p.v)).length < need) continue;
    out.push(r.id);
  }
  return out;
}

/** The range a chart opens on: 5Y for a weekly series where it fits, the whole record otherwise. */
export function defaultRange(offered, kind) {
  if (kind === 'weekly' && offered.includes('5Y')) return '5Y';
  return offered.includes('Max') ? 'Max' : offered[0] || null;
}

/** First and last figure inside a window, for the stat line above the chart. */
export function windowEnds(points) {
  const vals = points.filter((p) => fin(p.v));
  return vals.length ? { first: vals[0], last: vals[vals.length - 1] } : null;
}

// ---- reconciliation (the capture's refuse-to-write check) ---------------------------------------

/**
 * Checks a freshly captured record against Screener's own headline figures for the same read. A
 * failed check means the chart or tables may not be this company's — the capture then keeps the
 * previous file rather than writing a series it cannot vouch for. Returns a list of problems.
 */
export function reconcile(record) {
  const problems = [];
  const c = record?.current || {};
  const prices = (record?.weekly?.price || []).filter(fin);
  if (prices.length && fin(c.price) && c.price > 0) {
    const last = prices[prices.length - 1];
    if (Math.abs(last / c.price - 1) > 0.2) problems.push(`the chart's last price ${last} is not within 20% of the page's ${c.price}`);
  }
  const dates = decodeWeeklyDates(record?.weekly);
  for (const col of ['price', 'pe', 'pb']) {
    const arr = record?.weekly?.[col];
    if (arr && arr.length !== dates.length) problems.push(`weekly ${col} has ${arr.length} values for ${dates.length} dates`);
  }
  for (let i = 1; i < dates.length; i++) if (!(dates[i] > dates[i - 1])) { problems.push('weekly dates are not strictly increasing'); break; }
  return problems;
}
