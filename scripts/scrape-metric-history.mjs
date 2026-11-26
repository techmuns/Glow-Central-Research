// scripts/scrape-metric-history.mjs — capture each company's metric HISTORY from Screener.in, for the
// charts behind "The numbers" on the Framework popup. GLOW-OWNED.
//
//   node scripts/scrape-metric-history.mjs                       # the whole universe, stale-first
//   MH_ONLY=TITAN,RELIANCE node scripts/scrape-metric-history.mjs
//   MH_LIMIT=20 node scripts/scrape-metric-history.mjs           # at most 20 companies this run
//   MH_STALE_DAYS=7  MH_BUDGET_MIN=45  MH_DELAY_MS=800
//
// Writes each company's record into its shard, public/data/metric-history/<shard>.json (256 shards by a
// stable hash of the symbol — see shardOf), plus index.json listing what is captured and what could not
// be read, with the reason. The shape, and every series derived from
// it, live in public/js/data/metric-history-shared.js — read that first.
//
// The universe is every company the Framework tab can open: the client's list (framework.json), the
// family's book (portfolio-companies.json) and the funnel's universe (funnel-fundamentals.json),
// walked in that order, so a run cut short by its time budget has covered the client's companies
// first. Resumable: a company read within MH_STALE_DAYS is skipped, so the scheduled job simply
// continues where the last one stopped.
//
// Honesty, the rules every capture here runs on:
//   • every number is Screener's own, reproduced; the browser derives the rest and says so;
//   • a company that cannot be read KEEPS its previous record and is named in the index's `failed`
//     with the reason — never dropped, never a guessed series;
//   • a record whose chart does not reconcile with the page it came with (reconcile()) is refused
//     and the previous record kept;
//   • an unchanged shard is not rewritten, so an unchanged week commits nothing but the index.
// No npm dependency: global fetch (Node 22). Optional login: SCREENER_USERNAME / SCREENER_PASSWORD
// with PLAYWRIGHT_ROOT, through the same login the funnel walk uses, for a larger request budget.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parsePageForHistory, buildRecord, weeklyFromChart, keepEarlierYears, keepEarlierWeeks } from './lib/screener-metric-history.mjs';
import { shardOf, reconcile, periodKey, HISTORY_VERSION } from '../public/js/data/metric-history-shared.js';
import { renamedTo, RENAMED_SYMBOLS } from '../public/js/data/announcement-identity.js';

const DIR = 'public/data/metric-history';
const INDEX = `${DIR}/index.json`;
const ORIGIN = 'https://www.screener.in';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const DELAY_MS = Number(process.env.MH_DELAY_MS || 800);
const LIMIT = Number(process.env.MH_LIMIT || 0);
const STALE_DAYS = Number(process.env.MH_STALE_DAYS || 7);
const BUDGET_MS = Number(process.env.MH_BUDGET_MIN || 45) * 60000;
const ONLY = (process.env.MH_ONLY || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
const CHART_Q = encodeURIComponent('Price-Price to Earning-Price to book value');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);
const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } };

function universe() {
  const out = [];
  const seen = new Set();
  // Keyed by the CURRENT symbol: a reviewed rename (HEG → HEGAM) is one company whichever feed has
  // caught up, and the browser looks a company up the same way (data/metric-history.js).
  const add = (ticker, name) => {
    const raw = String(ticker || '').trim().toUpperCase();
    const t = renamedTo(raw) || raw;
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push({ ticker: t, name: name || t });
  };
  for (const c of readJson('public/data/framework.json', {}).companies || []) add(c.ticker, c.name);
  for (const h of readJson('public/data/portfolio-companies.json', {}).holdings || []) if (h.listed !== false) add(h.ticker, h.name);
  const funnel = (readJson('public/data/funnel-fundamentals.json', {}).companies || []).slice().sort((a, b) => (b.marketCapCr || 0) - (a.marketCapCr || 0));
  for (const c of funnel) add(c.ticker, c.name);
  return out;
}

class ReadError extends Error {
  constructor(reason, { rateLimited = false } = {}) { super(reason); this.reason = reason; this.rateLimited = rateLimited; }
}

async function get(url, cookie, json = false) {
  let res;
  try {
    res = await fetch(url, {
      headers: { 'user-agent': UA, accept: json ? 'application/json' : 'text/html', ...(json ? { 'x-requested-with': 'XMLHttpRequest' } : {}), ...(cookie ? { cookie } : {}) },
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) { throw new ReadError(`network: ${e.message}`); }
  if (res.status === 429) throw new ReadError('rate-limited (HTTP 429)', { rateLimited: true });
  return res;
}

// The page, consolidated first and standalone where a company files no consolidated accounts — the
// same order and the same "a consolidated shell with no figures is not a page" rule as the other walks.
// One more rule here: a consolidated page with no headline figures (Screener shows a company that files
// no consolidated accounts as a shell carrying its standalone tables, marked "(S)") is passed over for
// the standalone page, whose market cap and price are what today's share count is struck from.
async function readPage(ticker, cookie) {
  let fallback = null;
  for (const path of [`${ticker}/consolidated/`, `${ticker}/`]) {
    const res = await get(`${ORIGIN}/company/${path}`, cookie);
    if (res.status === 404) continue;
    if (res.status !== 200) { if (fallback) break; throw new ReadError(`company page HTTP ${res.status}`); }
    const html = await res.text();
    const basis = /\/consolidated\//.test(res.url) ? 'consolidated' : 'standalone';
    const page = parsePageForHistory(html, { symbol: ticker, url: res.url, basis });
    const f = page?.parsed;
    if (!(f && (f.ratios?.pe != null || f.epsTtm != null || f.annual?.years?.length))) continue;
    if (f.ratios?.marketCap != null && f.ratios?.price != null) return page;
    fallback = fallback || page;
    if (basis === 'standalone') break;
    await sleep(DELAY_MS);
  }
  if (fallback) return fallback;
  throw new ReadError('no readable company page');
}

async function readCompany({ ticker, name }, cookie) {
  const page = await readPage(ticker, cookie);
  const id = page.parsed.companyId;
  let schedule = null;
  let chart = null;
  const partial = [];
  if (id) {
    await sleep(DELAY_MS);
    const consolidated = page.parsed.basis === 'consolidated' ? '&consolidated=' : '';
    const s = await get(`${ORIGIN}/api/company/${id}/schedules/?parent=${encodeURIComponent('Net Profit')}&section=profit-loss${consolidated}`, cookie, true);
    if (s.status === 200) { try { schedule = await s.json(); } catch { partial.push('the profit schedule was not JSON'); } } else partial.push(`the profit schedule answered HTTP ${s.status}`);
    await sleep(DELAY_MS);
    // The chart answers on the STANDALONE figures unless asked for consolidated — Reliance's P/E read
    // 40.7 on standalone EPS against the page's 22.5 — so the basis travels with the request.
    const c = await get(`${ORIGIN}/api/company/${id}/chart/?q=${CHART_Q}&days=10000${consolidated}`, cookie, true);
    if (c.status === 200) { try { chart = await c.json(); } catch { partial.push('the price chart was not JSON'); } } else partial.push(`the price chart answered HTTP ${c.status}`);
    // A 200 is not a chart: a payload with no usable Price dataset ({} or { datasets: [] }) is a read
    // that did not happen, so the last good chart is kept and the company retried.
    if (chart && !weeklyFromChart(chart)) { partial.push('the price chart answered with no price data'); chart = null; }
  } else partial.push('the page carried no Screener company id, so the chart and schedule could not be asked for');
  const rec = buildRecord({ page, schedule, chart, ticker, name });
  if (partial.length) rec.partial = partial;
  return rec;
}

async function maybeLogin() {
  if (!process.env.SCREENER_USERNAME || !process.env.SCREENER_PASSWORD) return null;
  try {
    const { login } = await import('./scrape-funnel-universe.mjs');
    return await login();
  } catch (e) {
    console.log(`[metric-history] login failed (${e.message}) — continuing on the public budget`);
    return null;
  }
}

// ---- shard files ---------------------------------------------------------------------------------
// A shard is { v, companies: { SYMBOL: record } }, written with sorted keys so an unchanged shard is
// byte-identical and never rewritten.
const shardFile = (shard) => `${DIR}/${shard}.json`;
const shardCache = new Map();
function readShard(shard) {
  if (!shardCache.has(shard)) shardCache.set(shard, readJson(shardFile(shard), null)?.companies || {});
  return shardCache.get(shard);
}
const hasRecord = (shard, ticker) => !!readShard(shard)[ticker];
function dropRecord(shard, ticker) {
  const companies = readShard(shard);
  if (!companies[ticker]) return;
  delete companies[ticker];
  writeFileSync(shardFile(shard), `${JSON.stringify({ v: HISTORY_VERSION, companies: Object.fromEntries(Object.entries(companies).sort(([a], [b]) => a.localeCompare(b))) })}\n`);
}
function writeRecord(shard, ticker, rec) {
  const companies = readShard(shard);
  companies[ticker] = rec;
  const body = `${JSON.stringify({ v: HISTORY_VERSION, companies: Object.fromEntries(Object.entries(companies).sort(([a], [b]) => a.localeCompare(b))) })}\n`;
  const file = shardFile(shard);
  const prev = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (prev === body) return false;
  writeFileSync(file, body);
  return true;
}

/**
 * A read whose chart or schedule did not answer is PARTIAL. It must not cost the company the history
 * an earlier read captured: the previous weekly block and Profit-for-EPS figures are kept (the latter
 * aligned to this read's year labels), and the record says in `retained` which part is older than the
 * read — so the chart can say so. The index marks the company partial, which retries it next run.
 */
export function keepLastGood(rec, prev) {
  if (!rec || !prev) return rec;
  // An earlier read on the other basis (consolidated vs standalone) is not a stand-in for this one.
  if (prev.basis && rec.basis && prev.basis !== rec.basis) return rec;
  // A part the earlier read had and this one lacks is a regression, not news: treat it as partial
  // (Screener answering 200 with a schedule that no longer carries Profit for EPS, say).
  if (prev.weekly && !rec.weekly && !(rec.partial || []).some((p) => /chart/.test(p))) (rec.partial ||= []).push('the price chart carried no price data this time');
  if (prev.annual?.pl?.profitForEps && !rec.annual?.pl?.profitForEps && !(rec.partial || []).some((p) => /schedule/.test(p))) (rec.partial ||= []).push('the profit schedule carried no Profit for EPS this time');
  if (!rec.partial) return rec;
  const retained = [];
  if (!rec.weekly && prev.weekly) {
    rec.weekly = prev.weekly;
    retained.push('weekly');
  }
  const pl = rec.annual?.pl;
  if (pl && !pl.profitForEps && prev.annual?.pl?.profitForEps) {
    const old = new Map((prev.annual.pl.years || []).map((y, i) => [periodKey(y), prev.annual.pl.profitForEps[i]]));
    const aligned = (pl.years || []).map((y) => { const v = old.get(periodKey(y)); return typeof v === 'number' && Number.isFinite(v) ? v : null; });
    if (aligned.some((v) => v != null)) { pl.profitForEps = aligned; retained.push('profitForEps'); }
  }
  if (retained.length) rec.retained = retained;
  return rec;
}

/** A record kept under a symbol NSE has since renamed (HEG) for a company now keyed by its current
 *  symbol (HEGAM): returned as the previous record, with the old key it came from. It is removed from
 *  the old shard and the index only AFTER the read under the new symbol has been written (see main),
 *  so a failed first read never loses the only history the company has. */
function renamedPrev(ticker) {
  for (const [old, now] of Object.entries(RENAMED_SYMBOLS)) {
    if (now !== ticker) continue;
    const rec = readShard(shardOf(old))[old];
    if (rec) return { rec: { ...rec, ticker }, old };
  }
  return null;
}

async function main() {
  mkdirSync(DIR, { recursive: true });
  const index = readJson(INDEX, null) || {};
  const companies = index.companies || {};
  const failed = index.failed || {};
  const freshCut = Date.now() - STALE_DAYS * 864e5;

  const all = universe();
  const total = all.length;
  let list = all;
  if (ONLY.length) list = list.filter((c) => ONLY.includes(c.ticker));
  // Never read first, then failed, then stalest — so the budget goes where it buys the most.
  const age = (c) => { const e = companies[c.ticker]; return e?.readAt ? Date.parse(e.readAt) : 0; };
  // A partial read (the chart or schedule did not answer) is retried on the next run, not left for a week.
  let todo = ONLY.length ? list : list.filter((c) => { const e = companies[c.ticker]; return !e || !e.readAt || e.partial || Date.parse(e.readAt) < freshCut; });
  todo = todo.map((c, i) => ({ c, i })).sort((a, b) => (age(a.c) - age(b.c)) || (a.i - b.i)).map((x) => x.c);
  if (LIMIT) todo = todo.slice(0, LIMIT);

  const cookie = await maybeLogin();
  console.log(`[metric-history] ${cookie ? 'authenticated' : 'public'} walk of ${todo.length} of ${list.length} companies (stale after ${STALE_DAYS}d, delay ${DELAY_MS}ms, budget ${Math.round(BUDGET_MS / 60000)} min)`);

  const started = Date.now();
  let ok = 0; let unchanged = 0; let bad = 0; let rateHits = 0;
  const writeIndex = () => {
    const out = {
      v: HISTORY_VERSION,
      generatedAt: new Date().toISOString(),
      source: 'Screener.in company pages, their Net Profit schedule and their weekly price / P/E / P/B chart. Every figure is Screener\'s own, reproduced; the dashboard derives market cap, 3-year growth, D/E, cash conversion, ROE where Screener prints none, and dividend yield, and labels each derived series.',
      universe: total,
      count: Object.keys(companies).length,
      companies: Object.fromEntries(Object.entries(companies).sort(([a], [b]) => a.localeCompare(b))),
      failed: Object.fromEntries(Object.entries(failed).sort(([a], [b]) => a.localeCompare(b))),
    };
    writeFileSync(INDEX, `${JSON.stringify(out, null, 0)}\n`);
  };

  for (let n = 0; n < todo.length; n++) {
    if (Date.now() - started > BUDGET_MS) { console.log(`[metric-history] time budget reached after ${n} companies — the next run continues.`); break; }
    const c = todo[n];
    const shard = shardOf(c.ticker);
    try {
      const renamed = readShard(shard)[c.ticker] ? null : renamedPrev(c.ticker);
      const prev = readShard(shard)[c.ticker] || renamed?.rec || null;
      const rec = keepEarlierWeeks(keepEarlierYears(keepLastGood(await readCompany(c, cookie), prev), prev), prev);
      const problems = reconcile(rec);
      if (problems.length) throw new ReadError(`did not reconcile: ${problems.join('; ')}`);
      if (!writeRecord(shard, c.ticker, rec)) unchanged++;
      companies[c.ticker] = { readAt: today(), basis: rec.basis, ...(rec.partial ? { partial: true } : {}) };
      delete failed[c.ticker];
      // The record now lives under the current symbol: only now does the old key go.
      if (renamed) { dropRecord(shardOf(renamed.old), renamed.old); delete companies[renamed.old]; delete failed[renamed.old]; }
      ok++;
      rateHits = 0;
    } catch (e) {
      // A 429 is about the pace, not the company: back off and ask for the SAME company again, so a
      // busy minute never files a readable company under `failed`. Three in a row ends the run.
      if (e.rateLimited) {
        rateHits++;
        if (rateHits >= 3) { console.log('[metric-history] rate-limited three times running — stopping; the next run continues.'); break; }
        console.log(`  rate-limited at ${c.ticker} — backing off ${45 * rateHits}s, then retrying it`);
        await sleep(45000 * rateHits);
        n--;
        continue;
      }
      bad++;
      failed[c.ticker] = { reason: e.reason || e.message, at: today(), kept: hasRecord(shard, c.ticker) };
    }
    if ((n + 1) % 25 === 0) { writeIndex(); console.log(`  …${n + 1}/${todo.length} (${ok} ok, ${unchanged} unchanged, ${bad} failed)`); }
    if (n < todo.length - 1) await sleep(DELAY_MS);
  }
  writeIndex();
  console.log(`[metric-history] done: ${ok} read (${unchanged} unchanged), ${bad} failed; ${Object.keys(companies).length} of ${total} captured.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((e) => { console.error('[metric-history] fatal:', e.message); process.exit(1); });
}
