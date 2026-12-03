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

export function flatten(f) {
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
    if (parsed && (parsed.ratios?.pe != null || parsed.epsTtm != null || (parsed.annual?.years?.length > 0))) return parsed;
  }
  throw Object.assign(new Error('no-data'), { reason: 'no readable company page' });
}

async function main() {
  let tickers = universeTickers();
  const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { companies: {} };
  const companies = { ...(existing.companies || {}) };
  const freshCut = Date.now() - STALE_DAYS * 864e5;
  // Re-read only what is missing or stale, so a scheduled run resumes rather than restarts.
  const neverRead = (t) => { const e = companies[t]; return !e || !e.readAt; };
  let todo = tickers.filter((t) => { const e = companies[t]; return !e || !e.readAt || new Date(e.readAt).getTime() < freshCut; });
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
