#!/usr/bin/env node
/**
 * The theme report's listed companies that the daily captures do not price — SME-board listings, recent
 * IPOs and companies outside the technicals universe (founder, 9 Dec 2026: "fill every dash").
 *
 * For each listed row of a built theme file that is missing a price, market cap, P/E, P/B or a 1-day /
 * 1-month / 6-month move, this reads Screener's own company page (consolidated where Screener has it, as
 * the funnel capture does) and its daily price chart, and writes public/data/themes/market-extra.json.
 * build-theme-tracker.mjs then fills ONLY the missing fields from it, each labelled with where it came
 * from and when it was read.
 *
 * Rules, and each is a rule the rest of the dashboard runs on:
 *  - A figure is Screener's own, reproduced. The one derived figure is P/B = Current Price ÷ Book Value,
 *    and the file says so.
 *  - Screener printing no P/E (a loss, or no earnings) is recorded as that, never as 0.
 *  - A move needs a close on or before the start of its window: a company listed four months ago has
 *    no 6-month move, and the file says why rather than shortening the window.
 *  - A company is matched by its exchange symbol, else by Screener's search where exactly one result
 *    carries the same first words of its name. Anything looser could price one company as another.
 *  - A failed read keeps the last good entry with its own read time. Nothing is deleted on a failure.
 *
 * Env: THEME_MARKET_FRESH_HOURS (default 6) — an entry read more recently is not read again;
 *      THEME_MARKET_BUDGET_MS (default 6 minutes) — then stop; oldest entries are read first;
 *      THEME_MARKET_FORCE=1 reads every wanted company; THEME_MARKET_LIMIT=n reads at most n.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'public/data/themes');
const OUT = join(DIR, 'market-extra.json');
const ORIGIN = 'https://www.screener.in';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
export const FIELDS = ['cmp', 'marketCapCr', 'pe', 'pb', 'change1d', 'change1m', 'return6m'];
const FRESH_MS = Number(process.env.THEME_MARKET_FRESH_HOURS || 6) * 3600e3;
const FORCE = process.env.THEME_MARKET_FORCE === '1';
const LIMIT = Number(process.env.THEME_MARKET_LIMIT || 0) || Infinity;
const PAUSE_MS = 1200;
// A run reads the oldest entries first and stops here; the hourly job's next run reads the rest.
const BUDGET_MS = Number(process.env.THEME_MARKET_BUDGET_MS || 6 * 60e3);
const execFileP = promisify(execFile);
const readJson = (path, fallback = null) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Pure parts (tested offline by verify-theme-market.mjs) ------------------------------------------

const unescape = (s) => String(s).replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const numberIn = (s) => { const m = /-?[\d,]+(?:\.\d+)?/.exec(String(s).replace(/₹/g, '')); if (!m) return null; const n = Number(m[0].replace(/,/g, '')); return Number.isFinite(n) ? n : null; };

/** Screener's "top ratios" block, read by label. A label printed with no number is null, never 0. */
export function parseTopRatios(html) {
  const i = String(html).indexOf('id="top-ratios"');
  if (i < 0) return null;
  const block = html.slice(i, i + 8000);
  const items = {};
  for (const m of block.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
    const text = unescape(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const label = /^(Market Cap|Current Price|Stock P\/E|Book Value|High \/ Low)\b/.exec(text)?.[1];
    if (label) items[label] = text.slice(label.length).trim();
  }
  if (!('Market Cap' in items) && !('Current Price' in items)) return null;
  const marketCapCr = numberIn(items['Market Cap']);
  const cmp = numberIn(items['Current Price']);
  const peText = items['Stock P/E'];
  const pe = peText != null ? numberIn(peText) : null;
  const bookValue = numberIn(items['Book Value']);
  const companyId = /data-company-id="(\d+)"/.exec(html)?.[1] || null;
  return {
    marketCapCr: marketCapCr && marketCapCr > 0 ? marketCapCr : null,
    cmp: cmp && cmp > 0 ? cmp : null,
    pe: pe != null && pe > 0 ? pe : null,
    peNote: peText != null && !(pe > 0) ? 'Screener prints no P/E (a loss, or no earnings to divide by)' : null,
    pbNote: !(bookValue > 0) ? 'Screener prints no book value for this company yet' : null,
    bookValue: bookValue && bookValue > 0 ? bookValue : null,
    pb: cmp > 0 && bookValue > 0 ? Math.round((cmp / bookValue) * 100) / 100 : null,
    companyId,
  };
}

const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);
const round = (v, dp) => (Number.isFinite(v) ? Math.round(v * 10 ** dp) / 10 ** dp : null);
/** The move over a window from Screener's daily closes: the last close against the last close on or before
 *  the window's start. No close that old (a recent listing) is no move, with the reason. */
export function movesFromChart(chart) {
  const ds = (chart?.datasets || []).find((d) => d.metric === 'Price');
  const rows = (ds?.values || []).map(([d, v]) => [String(d), Number(v)]).filter(([d, v]) => /^\d{4}-\d{2}-\d{2}$/.test(d) && v > 0).sort((a, b) => a[0].localeCompare(b[0]));
  if (rows.length < 2) return { priceDate: rows.at(-1)?.[0] || null, close: rows.at(-1)?.[1] ?? null, change1d: null, change1m: null, return6m: null, firstDate: rows[0]?.[0] || null, notes: { change1d: 'fewer than two daily closes' } };
  const [lastDay, last] = rows.at(-1);
  const [prevDay, prev] = rows.at(-2);
  const notes = {};
  // A gap wider than a holiday weekend is two sessions apart, not one day's move.
  const change1d = (dayMs(lastDay) - dayMs(prevDay)) / 86400000 <= 5 ? round((last / prev - 1) * 100, 2) : (notes.change1d = `no close between ${prevDay} and ${lastDay}`, null);
  const base = (days) => [...rows].reverse().find(([d]) => dayMs(d) <= dayMs(lastDay) - days * 86400000);
  const m1 = base(30), m6 = base(182);
  if (!m1) notes.change1m = `first close is ${rows[0][0]}, under a month before ${lastDay}`;
  if (!m6) notes.return6m = `first close is ${rows[0][0]}, under six months before ${lastDay}`;
  return { priceDate: lastDay, close: last, firstDate: rows[0][0],
    change1d, change1m: m1 ? round((last / m1[1] - 1) * 100, 1) : null, return6m: m6 ? round((last / m6[1] - 1) * 100, 1) : null, notes };
}

const plainWords = (name) => String(name || '').toLowerCase().replace(/&/g, ' and ')
  .replace(/\b(?:limited|ltd|the|pvt|private|india|company|co)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
/** Screener's search result for a company: exactly one result whose first words (two, or one for a
 *  one-word name) match the company's, after "Ltd" and punctuation are set aside. */
export function pickSearchResult(results, name) {
  const want = plainWords(name);
  if (!want.length) return null;
  const n = Math.min(2, want.length);
  const hits = (Array.isArray(results) ? results : []).filter((r) => typeof r?.url === 'string' && /^\/company\/[^/]+\//.test(r.url)
    && plainWords(r.name).slice(0, n).join(' ') === want.slice(0, n).join(' '));
  const unique = [...new Map(hits.map((h) => [h.url.split('/')[2], h])).values()];
  return unique.length === 1 ? unique[0] : null;
}

/** Which listed rows of the built theme files miss a field, keyed by ticker (else the row key). */
export function wantedRows(themeFiles) {
  const wanted = new Map();
  for (const d of themeFiles) for (const r of d?.public || []) {
    // A sector theme prices the companies in its segments; one that only mentions the sector (a drug maker,
    // an IT firm) is listed apart, and is not worth a read.
    if (d.custom?.builtIn && !r.segment) continue;
    // A field filled from this file last time is still one the daily captures lack: it is read again.
    const missing = FIELDS.filter((f) => !Number.isFinite(r[f]) || r.filled?.fields?.includes(f));
    if (!missing.length) continue;
    const key = r.ticker || r.key;
    if (!key) continue;
    const w = wanted.get(key) || { key, ticker: r.ticker || null, name: r.name || r.ticker, missing: new Set() };
    for (const f of missing) w.missing.add(f);
    wanted.set(key, w);
  }
  return [...wanted.values()].map((w) => ({ ...w, missing: [...w.missing] }));
}

// ---- Fetching -----------------------------------------------------------------------------------------

async function get(url) {
  const args = ['-sSL', '--compressed', '--max-time', '25', '-A', UA, '-H', 'Accept: text/html,application/json', '-w', '\n%{http_code} %{url_effective}', url];
  try {
    const { stdout } = await execFileP('curl', args, { maxBuffer: 16 * 1024 * 1024 });
    const cut = stdout.lastIndexOf('\n');
    const [status, effective] = stdout.slice(cut + 1).trim().split(' ');
    return { status: Number(status) || 0, url: effective || url, body: stdout.slice(0, cut) };
  } catch (err) {
    return { status: 0, url, body: '', error: String(err.message || err).slice(0, 200) };
  }
}

let consecutive429 = 0;
async function polite(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(PAUSE_MS);
    const res = await get(url);
    if (res.status !== 429) { consecutive429 = 0; return res; }
    consecutive429 += 1;
    if (consecutive429 >= 3) throw Object.assign(new Error('rate-limited'), { rateLimited: true });
    await sleep(30000 * (attempt + 1));
  }
  throw Object.assign(new Error('rate-limited'), { rateLimited: true });
}

const symbolOf = (ticker) => (ticker && /^[A-Z0-9&-]+$/.test(ticker) ? ticker.replace(/-(?:SM|ST|BE)$/, '') : null);

async function readPage(code) {
  for (const path of [`/company/${code}/consolidated/`, `/company/${code}/`]) {
    const res = await polite(`${ORIGIN}${path}`);
    if (res.status === 404) continue;
    if (res.status !== 200) return { error: `HTTP ${res.status || 'no answer'}` };
    // Screener answers /consolidated/ for every company; it HAS a consolidated set only where the page
    // offers the switch back to standalone. Otherwise the standalone page is the company's own.
    if (path.endsWith('/consolidated/') && !/View Standalone/.test(res.body)) continue;
    const ratios = parseTopRatios(res.body);
    if (ratios?.cmp || ratios?.marketCapCr) return { ratios, url: res.url.replace(/\?.*$/, ''), basis: /\/consolidated\//.test(res.url) ? 'consolidated' : 'standalone' };
  }
  return { notFound: true };
}

async function readCompany(w) {
  const sym = symbolOf(w.ticker);
  let page = sym ? await readPage(sym) : { notFound: true };
  if (page.notFound) {
    let hit = null;
    for (const q of [sym, w.name].filter(Boolean)) {
      const res = await polite(`${ORIGIN}/api/company/search/?q=${encodeURIComponent(q)}&v=3`);
      let results = null; try { results = JSON.parse(res.body); } catch {}
      hit = pickSearchResult(results, w.name);
      if (hit) break;
    }
    if (!hit) return { error: 'Screener lists no company with this name' };
    page = await readPage(hit.url.split('/')[2]);
    if (page.notFound) return { error: 'Screener company page could not be read' };
  }
  if (page.error) return { error: page.error };
  let moves = null;
  if (page.ratios.companyId) {
    const res = await polite(`${ORIGIN}/api/company/${page.ratios.companyId}/chart/?q=Price&days=365`);
    try { moves = movesFromChart(JSON.parse(res.body)); } catch { moves = null; }
  }
  const { companyId, ...ratios } = page.ratios;
  return { entry: { key: w.key, ticker: w.ticker, name: w.name, url: page.url, basis: page.basis, ...ratios,
    change1d: moves?.change1d ?? null, change1m: moves?.change1m ?? null, return6m: moves?.return6m ?? null,
    priceDate: moves?.priceDate || null, firstCloseDate: moves?.firstDate || null,
    notes: { ...(moves?.notes || (moves ? {} : { change1d: 'price chart could not be read' })), ...(ratios.peNote ? { pe: ratios.peNote } : {}), ...(ratios.pbNote ? { pb: ratios.pbNote } : {}) },
    readAt: new Date().toISOString() } };
}

// ---- Main ---------------------------------------------------------------------------------------------

async function main() {
  const themeFiles = readdirSync(DIR).filter((f) => f.endsWith('.json') && !['custom-themes.json', 'market-extra.json'].includes(f)).map((f) => readJson(join(DIR, f))).filter(Boolean);
  const wanted = wantedRows(themeFiles);
  const prev = readJson(OUT, null) || {};
  // Only companies still wanted are kept: one the daily captures now price needs nothing from here.
  const wantedKeys = new Set(wanted.map((w) => w.key));
  const companies = Object.fromEntries(Object.entries(prev.companies || {}).filter(([k]) => wantedKeys.has(k)));
  const failed = [];
  let read = 0, skipped = 0, stopped = null;
  const began = Date.now(), age = (w) => Date.parse(companies[w.key]?.readAt || '') || 0;
  for (const w of [...wanted].sort((a, b) => age(a) - age(b))) {
    const held = companies[w.key];
    if (!FORCE && held?.readAt && Date.now() - Date.parse(held.readAt) < FRESH_MS) { skipped += 1; continue; }
    if (read >= LIMIT) break;
    if (Date.now() - began > BUDGET_MS) { stopped = 'This run used its time; the next one reads the rest'; break; }
    read += 1;
    let out;
    try { out = await readCompany(w); }
    catch (e) { if (e.rateLimited) { stopped = 'Screener refused further requests (HTTP 429); the rest keep their last read'; break; } out = { error: String(e.message || e) }; }
    if (out.entry) companies[w.key] = out.entry;
    else { failed.push({ key: w.key, name: w.name, reason: out.error }); if (held) companies[w.key] = { ...held, retained: true }; }
    console.log(`${w.key}: ${out.entry ? `₹${out.entry.cmp ?? '—'} · cap ${out.entry.marketCapCr ?? '—'} Cr · 1D ${out.entry.change1d ?? '—'} · 1M ${out.entry.change1m ?? '—'} · 6M ${out.entry.return6m ?? '—'}` : `failed — ${out.error}`}`);
  }
  const doc = {
    generatedAt: new Date().toISOString(),
    source: 'Screener.in company pages (consolidated where Screener has them) and daily price charts',
    note: 'Fills only what the daily captures do not carry. Every figure is Screener\'s own, except P/B = Current Price ÷ Book Value. A move needs a close on or before the start of its window; a recent listing has none and says so.',
    wanted: wanted.length, read, skipped, stopped, failed,
    companies,
  };
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(doc, null, 1)}\n`);
  renameSync(tmp, OUT);
  console.log(`theme market gaps: ${wanted.length} wanted · ${read} read · ${skipped} fresh · ${failed.length} failed${stopped ? ` · stopped: ${stopped}` : ''}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
