// scripts/scrape-funnel-universe.mjs — fill the Screener funnel's ₹1,000–25,000 Cr universe with the
// rich per-company metrics the funnel screens on (3-year growth, OPM, debt/equity, multi-year series),
// which the leaner universe export does not carry. GLOW-OWNED.
//
// Screener's standard company financials are public, but an AUTHENTICATED session gets a much higher
// request budget — essential for a ~1,100-company walk. This logs in once with the SCREENER_USERNAME /
// SCREENER_PASSWORD secrets (the same pair scripts/check-screener-access.mjs verifies), carries the
// session cookie into plain fetches, and reproduces Screener's own figures via the existing pure parser
// (scripts/lib/screener-fundamentals.mjs) — no number is invented. Output is a small FLAT per-ticker
// file the funnel builder overlays; it never bloats the browser feeds.
//
//   node scripts/scrape-funnel-universe.mjs                       # the whole ₹1,000–25,000 universe
//   FUNIV_LIMIT=5 node scripts/scrape-funnel-universe.mjs         # smoke run, first 5 (after login)
//   FUNIV_BAND=1000-25000 node scripts/scrape-funnel-universe.mjs # the band to walk (market cap, Cr); default 0-2000000 = the full market
//   FUNIV_STALE_DAYS=7 node scripts/scrape-funnel-universe.mjs    # re-read only entries older than this
//   FUNIV_BUDGET_MS=2400000 node scripts/scrape-funnel-universe.mjs # stop the walk cleanly after this long
//
// Resumable and honest: a company read this run is stored with its read time; a company that cannot be
// read KEEPS its previous entry (never dropped, never a guessed number) and is recorded in `failed`.
// The full market is ~3,250 companies — far more than one run can walk under a CI timeout — so the walk
// CHECKPOINTS its output every CHECKPOINT_EVERY companies and stops cleanly when FUNIV_BUDGET_MS elapses,
// writing what it has. A later run resumes (it re-reads only missing/stale entries), filling the universe
// over successive runs instead of restarting and timing out with nothing saved.
// Credentials are deleted from the environment before Chromium starts and are never logged. No npm dep.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseScreenerFundamentals } from './lib/screener-fundamentals.mjs';
// RFC-4180 parser: the universe CSV double-quotes names/industries containing commas, so a naive
// split(',') skips those companies and they never get walked for metrics. Use the shared parser.
import { parseCsvTable } from './lib/screener-universe.mjs';

const CSV = 'scripts/fixtures/tracked-universe.csv';
const OUT = 'scripts/fixtures/funnel-universe-rich.json';
const ORIGIN = 'https://www.screener.in';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const DELAY_MS = Number(process.env.FUNIV_DELAY_MS || 1400);
const LIMIT = Number(process.env.FUNIV_LIMIT || 0);
const STALE_DAYS = Number(process.env.FUNIV_STALE_DAYS || 7);
// Default 0-2000000 = the FULL market: every company the client might filter to gets its rich metrics
// (3-year growth, OPM, D/E, series). A company not yet walked carries nulls and is dropped at the
// quantitative stage for MISSING DATA (surfaced), never on a faked figure, until a later run fills it.
const BAND = (process.env.FUNIV_BAND || '0-2000000').split('-').map(Number);
// Stop the walk cleanly after this long and write what it has, so a CI run that cannot finish the whole
// market (far too big for one run) still checkpoints progress for the next run to resume. 0 = no budget.
const BUDGET_MS = Number(process.env.FUNIV_BUDGET_MS || 0);
const CHECKPOINT_EVERY = Number(process.env.FUNIV_CHECKPOINT_EVERY || 50);
// Bump when flatten() changes shape or the parser fixes a value, so the resumable walk re-reads EVERY
// company (not just stale ones) and the fix reaches the whole universe over successive runs. v2 adds the
// desk's section-D fields (ROCE/ROE trend, FY19-base CAGRs, D/E ex-lease, FCF, EV/EBITDA) and corrects
// the compounded-growth parse that had Sales reading Profit's number.
// 3: adds interest cover (D10), so every company is re-read once, largest first.
const SCHEMA_VERSION = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : (v == null ? null : (Number.isFinite(Number(v)) ? Number(v) : null)));
const round = (x, d = 1) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

function cagr(series, years) {
  if (!Array.isArray(series) || series.length < years + 1) return null;
  const end = series[series.length - 1]; const start = series[series.length - 1 - years];
  if (!Number.isFinite(end) || !Number.isFinite(start) || start <= 0 || end <= 0) return null;
  return round((Math.pow(end / start, 1 / years) - 1) * 100, 1);
}

// The universe to walk: NSE symbols in the market-cap band, from the committed tracked-universe export.
function universeTickers() {
  const table = parseCsvTable(readFileSync(CSV, 'utf8'));
  const h = table[0];
  const iNse = h.findIndex((x) => x.trim().toLowerCase() === 'nse code');
  const iBse = h.findIndex((x) => x.trim().toLowerCase() === 'bse code');
  const mc = h.findIndex((x) => x.trim().toLowerCase() === 'market capitalization');
  const out = [];
  for (let i = 1; i < table.length; i++) {
    const p = table[i]; if (p.length !== h.length) continue;
    // Screener resolves /company/<nse symbol>/ OR /company/<bse code>/, so a BSE-only company is walked
    // by its BSE code — the same identity the funnel keys it under. NSE symbol wins where present.
    const slug = (p[iNse] || '').trim().toUpperCase() || (iBse >= 0 ? (p[iBse] || '').trim() : '');
    const cap = Number(String(p[mc] ?? '').replace(/,/g, ''));
    if (slug && Number.isFinite(cap) && cap >= BAND[0] && cap <= BAND[1]) out.push(slug);
  }
  return [...new Set(out)];
}

// Flatten one parsed company into the funnel's fields — Screener's own growth where it prints it,
// else the compound growth of its own series. Never a 0 for a missing figure.
const lastFinite = (arr) => { for (let i = (arr || []).length - 1; i >= 0; i--) { const v = arr[i]; if (typeof v === 'number' && Number.isFinite(v)) return { v, i }; } return null; };

// 'Mar 2024' → 'FY24'; a non-financial-year label (TTM, an interim like 'Sep 2026') → null.
const fyLabel = (lbl) => { const m = /^Mar (\d{4})$/.exec(String(lbl || '')); return m ? `FY${m[1].slice(2)}` : null; };
// The index of the latest COMPLETED financial year (a 'Mar YYYY' column — never the trailing TTM).
const latestMarchIdx = (yrs) => { for (let i = (yrs || []).length - 1; i >= 0; i--) if (/^Mar \d{4}$/.test(yrs[i])) return i; return -1; };
// The latest balance-sheet column of ANY kind (a year-end OR an interim like 'Sep 2026'), to pair net
// worth with the borrowings split, which Screener reports at that same latest column.
const latestBsIdx = (yrs) => { for (let i = (yrs || []).length - 1; i >= 0; i--) if (/^(Mar|Jun|Sep|Dec) \d{4}$/.test(yrs[i])) return i; return -1; };

// A CAGR that REFUSES to cross zero — a growth rate between a loss and a profit is meaningless (the
// sign-change rule the dashboard already applies to Moneycontrol growth). Returns the rate only when
// both ends are positive; otherwise null with a `kind` naming why, so the cell can say "from loss"
// rather than print a fabricated percentage.
function signAwareCagr(start, end, years) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || years <= 0) return { v: null, kind: 'na' };
  if (start <= 0 && end <= 0) return { v: null, kind: 'both-loss' };
  if (start <= 0) return { v: null, kind: 'from-loss' };
  if (end <= 0) return { v: null, kind: 'to-loss' };
  return { v: round((Math.pow(end / start, 1 / years) - 1) * 100, 1), kind: 'ok' };
}
// CAGR of `series` from the column labelled `baseLabel` (e.g. 'Mar 2019') to the latest completed year.
function cagrFromLabel(years, series, baseLabel) {
  if (!Array.isArray(years) || !Array.isArray(series)) return null;
  const bi = years.indexOf(baseLabel); const li = latestMarchIdx(years);
  if (bi < 0 || li < 0 || li <= bi) return null;
  const r = signAwareCagr(series[bi], series[li], li - bi);
  return { v: r.v, kind: r.kind, from: fyLabel(years[bi]), to: fyLabel(years[li]), years: li - bi };
}
// The latest up-to-3 completed fiscal years of a per-year series → [{ fy:'FY24', v:10 }, …] (newest last).
function lastThreeFy(years, series) {
  if (!Array.isArray(years) || !Array.isArray(series)) return [];
  const out = [];
  for (let i = 0; i < years.length; i++) { const fy = fyLabel(years[i]); const v = series[i]; if (fy && Number.isFinite(v)) out.push({ fy, v: round(v, 1) }); }
  return out.slice(-3);
}

// Screener marks a year it could only fill from the standalone statement with " (S)" inside a consolidated
// table ("Mar 2026 (S)"). The figure is Screener's own, so the year is matched without the marker and the
// years it was on are reported (standaloneFy) — before this, 1,989 of 5,557 companies matched no year at
// all, and every year-based field (D1–D10, latestFy) came out blank for them.
const STANDALONE_MARK = /\s*\(S\)\s*$/;
const yearsOf = (ys) => (Array.isArray(ys) ? ys.map((y) => String(y).replace(STANDALONE_MARK, '')) : ys);

export function flatten(f) {
  const rawPlYears = Array.isArray(f.annual?.years) ? f.annual.years : [];
  f = {
    ...f,
    annual: f.annual && { ...f.annual, years: yearsOf(f.annual.years) },
    cashFlow: f.cashFlow && { ...f.cashFlow, years: yearsOf(f.cashFlow.years) },
    balanceSheet: f.balanceSheet && { ...f.balanceSheet, years: yearsOf(f.balanceSheet.years) },
    ratiosAnnual: f.ratiosAnnual && { ...f.ratiosAnnual, years: yearsOf(f.ratiosAnnual.years) },
  };
  const a = f.annual || {}; const g = f.growth || {}; const r = f.ratios || {}; const cf = f.cashFlow || {};
  const sales = a.sales || []; const pat = a.netProfit || a.pat || []; const eps = a.eps || []; const opm = a.opm || [];
  const plYrs = Array.isArray(a.years) ? a.years : [];
  const cfOp = Array.isArray(cf.operating) ? cf.operating : [];
  const cfYrs = Array.isArray(cf.years) ? cf.years : [];
  const pick = (v, series, yrs) => (n(v) != null ? round(n(v), 1) : cagr(series, yrs));

  // Cash from Operating Activity — Screener's own figure, reproduced. The cash-flow table is annual-only
  // (no TTM column), so its last column is the last completed financial year.
  const op = lastFinite(cfOp);
  const cfOperationsLy = op ? op.v : null;
  const cfOperationsPy = op && op.i - 1 >= 0 && Number.isFinite(cfOp[op.i - 1]) ? cfOp[op.i - 1] : null;
  // Cash conversion = operating cash flow ÷ net profit of the SAME financial year. The P&L carries a
  // trailing TTM column, so we pair CFO with the net profit in the P&L column whose YEAR LABEL matches the
  // cash-flow year — never with TTM. No match, or a non-positive PAT → null (never a misleading number).
  const cfYear = op ? cfYrs[op.i] : null;
  const pi = cfYear ? plYrs.indexOf(cfYear) : -1;
  const patForCf = pi >= 0 && Number.isFinite(pat[pi]) ? pat[pi] : null;
  const cashConversionPct = cfOperationsLy != null && patForCf != null && patForCf > 0
    ? round((cfOperationsLy / patForCf) * 100, 1) : null;

  // ---- the desk's extra quantitative columns (section D). Screener's own figures reproduced where it
  // prints them; a few are DERIVED and headed as such. Every field is null (never a guessed number)
  // when its inputs are missing. ----
  const bs = f.balanceSheet || {}; const ra = f.ratiosAnnual || {}; const plY = plYrs;
  const roce3 = lastThreeFy(ra.years, ra.roce);                                   // D1 reproduced
  const roe3 = (() => {                                                           // D2 derived PAT ÷ net worth
    const out = [];
    for (let i = 0; i < plY.length; i++) {
      const fy = fyLabel(plY[i]); if (!fy) continue;
      const bix = (bs.years || []).indexOf(plY[i]); if (bix < 0) continue;
      const nw = (Number.isFinite(bs.equityCapital?.[bix]) && Number.isFinite(bs.reserves?.[bix])) ? bs.equityCapital[bix] + bs.reserves[bix] : null;
      if (nw != null && nw > 0 && Number.isFinite(pat[i])) out.push({ fy, v: round((pat[i] / nw) * 100, 1) });
    }
    return out.slice(-3);
  })();
  const salesFy19 = cagrFromLabel(plY, sales, 'Mar 2019');                        // D3
  const profitFy19 = cagrFromLabel(plY, pat, 'Mar 2019');                         // D4 (sign-aware)
  const biBs = latestBsIdx(bs.years);                                            // D5
  const nwLast = (biBs >= 0 && Number.isFinite(bs.equityCapital?.[biBs]) && Number.isFinite(bs.reserves?.[biBs])) ? bs.equityCapital[biBs] + bs.reserves[biBs] : null;
  const split = f.borrowingsSplit;
  const exLeaseDebt = split ? ((split.longTerm?.v || 0) + (split.shortTerm?.v || 0)) : null;
  const deExLease = (exLeaseDebt != null && nwLast != null && nwLast > 0) ? round(exLeaseDebt / nwLast, 2) : null;
  const fcfCell = lastFinite(cf.freeCashFlow);                                    // D6 Screener's own FCF
  const fcfLy = fcfCell ? Math.round(fcfCell.v) : null;
  const fcfYear = fcfCell ? (cf.years || [])[fcfCell.i] : null;
  const ebIdx = fcfYear && plY.indexOf(fcfYear) >= 0 ? plY.indexOf(fcfYear) : latestMarchIdx(plY);
  const ebitdaFcf = (ebIdx >= 0 && Number.isFinite(a.operatingProfit?.[ebIdx])) ? a.operatingProfit[ebIdx] : null;
  const fcfPctEbitda = (fcfLy != null && ebitdaFcf != null && ebitdaFcf > 0) ? round((fcfLy / ebitdaFcf) * 100, 1) : null;
  const finLiab = f.financialLiabilities?.v ?? null;                             // D7 (negative = outflow)
  const fcfExFin = (fcfLy != null) ? (finLiab != null ? fcfLy + finLiab : fcfLy) : null;
  const fcfExFinPct = (fcfExFin != null && ebitdaFcf != null && ebitdaFcf > 0) ? round((fcfExFin / ebitdaFcf) * 100, 1) : null;
  const mcap = n(r.marketCap); const totDebt = lastFinite(bs.borrowings)?.v ?? null;   // D8 derived EV/EBITDA
  const inv = lastFinite(bs.investments)?.v ?? 0; const ebitdaTtm = lastFinite(a.operatingProfit)?.v ?? null;
  const ev = (mcap != null && totDebt != null) ? mcap + totDebt - (inv || 0) : null;
  const evEbitda = (ev != null && ebitdaTtm != null && ebitdaTtm > 0) ? round(ev / ebitdaTtm, 1) : null;
  // D10 DERIVED interest cover = EBIT ÷ interest, EBIT = profit before tax + interest, on the latest
  // completed financial year (never TTM). Null for a financier (interest is its cost of goods), for no
  // interest (nothing to cover — not an infinite ratio) and wherever either row is missing.
  const icIdx = latestMarchIdx(plY);
  const intLy = icIdx >= 0 ? a.interest?.[icIdx] : null, pbtLy = icIdx >= 0 ? a.profitBeforeTax?.[icIdx] : null;
  const intCoverage = !a.financier && Number.isFinite(intLy) && intLy > 0 && Number.isFinite(pbtLy) ? round((pbtLy + intLy) / intLy, 1) : null;

  return {
    salesGrowth3y: pick(g.sales?.y3, sales, 3),
    profitVar3y: pick(g.profit?.y3, pat, 3),
    epsGrowth3y: pick(g.eps?.y3, eps, 3),
    epsGrowth5y: pick(g.eps?.y5, eps, 5),
    opmPct: opm.length ? round(opm[opm.length - 1], 1) : null,
    roce: round(n(r.roce), 1), roe: round(n(r.roe), 1),
    debtToEquity: round(n(r.debtToEquity), 2), pe: round(n(r.pe), 2), bookValue: n(r.bookValue),
    divYieldPct: round(n(r.divYield), 2),      // Screener's own "Dividend Yield" ratio, reproduced

    revenueSeries: sales.slice(-9), patSeries: pat.slice(-9),
    revenueLy: sales.length ? sales[sales.length - 1] : null, patLy: pat.length ? pat[pat.length - 1] : null,
    cfOperationsLy, cfOperationsPy, cashConversionPct,

    // ---- section D: the desk's extra quantitative columns. Reproduced where Screener prints it,
    // DERIVED (and so named on the column) otherwise, null whenever an input is missing. ----
    roce3,                                              // D1 [{fy,v}] latest 3 completed years, reproduced
    roe3Derived: roe3,                                  // D2 [{fy,v}] derived PAT ÷ (equity + reserves)
    salesCagrFy19: salesFy19 ? salesFy19.v : null,      // D3 longer-base sales CAGR (FY19 → latest)
    salesCagrFy19Span: salesFy19 ? `${salesFy19.from}→${salesFy19.to}` : null,
    profitCagrFy19: profitFy19 ? profitFy19.v : null,   // D4 longer-base profit CAGR, sign-aware
    profitCagrFy19Kind: profitFy19 ? profitFy19.kind : null,
    profitCagrFy19Span: profitFy19 ? `${profitFy19.from}→${profitFy19.to}` : null,
    deExLease,                                          // D5 debt/equity excluding lease liabilities
    deInclLease: round(n(r.debtToEquity), 2),           // the all-in D/E beside it (Screener's own)
    leaseLiabLy: split?.lease?.v ?? null,
    fcfLy,                                              // D6 Screener's own Free Cash Flow (Cr), reproduced
    fcfPctEbitda,                                       // D6 FCF as a % of that year's operating profit
    fcfExFinLiab: fcfExFin,                             // D7 FCF after the financing lease repayment
    fcfExFinLiabPct: fcfExFinPct,
    evEbitda,                                           // D8 DERIVED (market cap + debt − investments) ÷ EBITDA
    intCoverage,                                        // D10 DERIVED EBIT ÷ interest, latest completed FY
    annualYears: plY.slice(-9),                         // FY labels aligned to revenueSeries/patSeries
    latestFy: (() => { const li = latestMarchIdx(plY); return li >= 0 ? fyLabel(plY[li]) : null; })(),
    standaloneFy: rawPlYears.filter((y) => STANDALONE_MARK.test(String(y))).map((y) => fyLabel(String(y).replace(STANDALONE_MARK, ''))).filter(Boolean),
    schemaVersion: SCHEMA_VERSION,
    readAt: new Date().toISOString(),
  };
}

export async function login() {
  const username = process.env.SCREENER_USERNAME; const password = process.env.SCREENER_PASSWORD;
  if (!username || !password) return null;                   // public walk (slower, may rate-limit sooner)
  delete process.env.SCREENER_USERNAME; delete process.env.SCREENER_PASSWORD; delete process.env.PWDEBUG; delete process.env.DEBUG;
  if (!process.env.PLAYWRIGHT_ROOT) throw new Error('PLAYWRIGHT_ROOT not set — cannot authenticate');
  const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ROOT, 'index.mjs')).href);
  const browser = await chromium.launch({ headless: true });
  try {
    const ctx = await browser.newContext({ acceptDownloads: false });
    const page = await ctx.newPage(); page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(45000);
    await page.goto(`${ORIGIN}/login/?next=${encodeURIComponent('/')}`, { waitUntil: 'domcontentloaded' });
    const form = page.locator('form[action="/login/"]'); await form.waitFor({ state: 'visible' });
    await form.locator('input[name="username"]').fill(username);
    await form.locator('input[name="password"]').fill(password);
    await Promise.all([page.waitForURL(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' }), form.locator('button[type="submit"]').click()]);
    const cookies = await ctx.cookies(ORIGIN);
    const session = cookies.find((c) => c.name === 'sessionid' && c.value);
    if (!session) throw new Error('authentication not verified');
    return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  } finally { await browser.close().catch(() => {}); }
}

// Screener's balance-sheet "Borrowings +" and cash-flow "Financing +" breakdowns are lazy "+" schedules
// loaded on click — not in the base page HTML. Their PUBLIC JSON endpoint returns every year as a
// label→"value" map (commas, blanks for a year with no figure). We keep only the LATEST figure of each
// row we need: the Long-term / Short-term / Lease split (for debt-to-equity EXCLUDING lease) and the
// financing "Financial liabilities" (the lease repayment the desk wants netted off free cash flow).
// One small extra request each; a failure leaves the field null — never a guessed number, never fatal.
async function fetchSchedule(companyId, parent, section, consolidated, cookie) {
  if (!companyId) return null;
  const q = `parent=${encodeURIComponent(parent)}&section=${section}&consolidated=${consolidated ? 'true' : 'false'}`;
  try {
    const res = await fetch(`${ORIGIN}/api/company/${companyId}/schedules/?${q}`, {
      headers: { 'user-agent': UA, accept: 'application/json', ...(cookie ? { cookie } : {}) },
    });
    if (res.status !== 200) return null;
    return await res.json();
  } catch { return null; }
}
// The latest non-blank figure of a schedule row → { year, v } | null.
function latestOf(scheduleRow) {
  if (!scheduleRow || typeof scheduleRow !== 'object') return null;
  const ks = Object.keys(scheduleRow);
  for (let i = ks.length - 1; i >= 0; i--) {
    const v = String(scheduleRow[ks[i]] ?? '').replace(/,/g, '').trim();
    if (v !== '' && Number.isFinite(Number(v))) return { year: ks[i], v: Number(v) };
  }
  return null;
}

async function readCompany(ticker, cookie) {
  for (const path of [`${ticker}/consolidated/`, `${ticker}/`]) {
    let res;
    try { res = await fetch(`${ORIGIN}/company/${path}`, { headers: { 'user-agent': UA, accept: 'text/html', ...(cookie ? { cookie } : {}) }, redirect: 'follow' }); }
    catch (e) { throw Object.assign(new Error('network'), { reason: `network: ${e.message}` }); }
    if (res.status === 429) throw Object.assign(new Error('rate-limited'), { rateLimited: true, reason: 'HTTP 429' });
    if (res.status === 404) continue;
    if (res.status !== 200) throw Object.assign(new Error('http'), { reason: `HTTP ${res.status}` });
    const text = await res.text();
    const basis = /\/consolidated\//.test(res.url) ? 'consolidated' : 'standalone';
    const parsed = parseScreenerFundamentals(text, { symbol: ticker, basis, url: res.url });
    if (parsed && (parsed.ratios?.pe != null || parsed.epsTtm != null || (parsed.annual?.years?.length > 0))) {
      const con = basis === 'consolidated';
      const [bor, fin] = await Promise.all([
        fetchSchedule(parsed.companyId, 'Borrowings', 'balance-sheet', con, cookie),
        fetchSchedule(parsed.companyId, 'Cash from Financing Activity', 'cash-flow', con, cookie),
      ]);
      parsed.borrowingsSplit = bor ? {
        longTerm: latestOf(bor['Long term Borrowings']),
        shortTerm: latestOf(bor['Short term Borrowings']),
        lease: latestOf(bor['Lease Liabilities']),
      } : null;
      parsed.financialLiabilities = fin ? latestOf(fin['Financial liabilities']) : null;
      return parsed;
    }
  }
  throw Object.assign(new Error('no-data'), { reason: 'no readable company page' });
}

async function main() {
  let tickers = universeTickers();
  const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { companies: {} };
  const companies = { ...(existing.companies || {}) };
  const freshCut = Date.now() - STALE_DAYS * 864e5;
  // Re-read only what is missing or stale, so a scheduled run resumes rather than restarts.
  const neverRead = (t) => { const e = companies[t]; return !e || !e.readAt || e.schemaVersion !== SCHEMA_VERSION; };
  // FUNIV_ONLY=A,B,C forces a re-read of exactly those tickers (bypassing the stale check) — for
  // validating a parser change against named companies without re-walking the whole market.
  const only = (process.env.FUNIV_ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  let todo = only.length
    ? only
    : tickers.filter((t) => { const e = companies[t]; return !e || !e.readAt || e.schemaVersion !== SCHEMA_VERSION || new Date(e.readAt).getTime() < freshCut; });
  // Order the work: NEVER-READ companies first (breadth), then stale refreshes oldest-first (even
  // freshness). The CSV is market-cap-descending and a run's budget covers only the first ~1,600, so
  // the old "CSV order" meant every weekly run re-read the largest companies — which all go stale between
  // weekly runs — and NEVER reached the unwalked tail: it sat at ~2,618 of ~5,554 for exactly this reason.
  // Never-read first lets the walk REACH the whole market over successive runs (largest uncovered first —
  // the sort is stable, so market-cap order is kept among the never-read); then, once every company has
  // an entry, refreshing the OLDEST first spreads freshness across the whole universe instead of forever
  // re-reading the top by market cap and letting the tail rot.
  todo.sort((a, b) => {
    const na = neverRead(a); const nb = neverRead(b);
    if (na !== nb) return na ? -1 : 1;           // never-read before stale
    if (na) return 0;                            // both never-read: keep the CSV's market-cap order
    return new Date(companies[a].readAt) - new Date(companies[b].readAt); // both stale: oldest first
  });
  if (LIMIT) todo = todo.slice(0, LIMIT);

  const cookie = await login();
  console.log(`[funnel-universe] ${cookie ? 'authenticated' : 'PUBLIC (no secrets — slower)'} walk of ${todo.length} of ${tickers.length} in-band companies (delay ${DELAY_MS}ms${BUDGET_MS ? `, budget ${Math.round(BUDGET_MS / 60000)}m` : ''}).`);

  // Write the whole accumulated set (prior runs' entries plus this run's) — called at checkpoints and at
  // the end, so a run stopped by its budget or killed between checkpoints still leaves resumable progress.
  const writeOut = (ok, failed) => writeFileSync(OUT, JSON.stringify({
    generatedAt: new Date().toISOString(),
    source: 'Screener.in public company pages, authenticated session for request budget. Reproduced figures; '
      + '3-year growth is Screener\'s own or the compound growth of its own series. Cash conversion is Cash from '
      + 'Operating Activity ÷ net profit of the same financial year, both Screener\'s own. No figure is invented.',
    count: Object.keys(companies).length, okThisRun: ok, failedThisRun: failed.length, companies,
  }, null, 2));

  const started = Date.now();
  const failed = []; let ok = 0; let stopped = false;
  for (let i = 0; i < todo.length; i++) {
    if (BUDGET_MS && Date.now() - started > BUDGET_MS) {
      stopped = true;
      console.log(`  budget reached after ${ok} read — stopping cleanly; the next run resumes the remaining ${todo.length - i}.`);
      break;
    }
    const t = todo[i];
    try {
      companies[t] = flatten(await readCompany(t, cookie)); ok++;
      if (ok % CHECKPOINT_EVERY === 0) { writeOut(ok, failed); process.stdout.write(`  …${ok} read (checkpointed)\n`); }
    }
    catch (e) { failed.push({ ticker: t, reason: e.reason || e.message }); if (e.rateLimited) { console.log('  rate-limited — backing off 30s'); await sleep(30000); } }
    if (i < todo.length - 1) await sleep(DELAY_MS);
  }

  writeOut(ok, failed);
  console.log(`[funnel-universe] wrote ${OUT}: ${Object.keys(companies).length} companies (${ok} read this run, ${failed.length} failed${stopped ? ', stopped at budget' : ''}). Now run build-funnel-fundamentals.mjs.`);
}

// Run the walk only when invoked directly — importing this module (e.g. a test of flatten()) must not scrape.
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((e) => { console.error('[funnel-universe] fatal:', e.message); process.exit(1); });
}
