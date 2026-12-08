#!/usr/bin/env node
// collect-screener-kpi-focus.mjs — G4 (client call, Dec 2026): re-read Screener's Insights table for a
// SHORT, named list of companies with the desk's premium login, and keep the result in the committed
// public/data/screener-kpi-focus.json — so the table survives the 30-day artifact and the subscription.
//
// Deliberately small and slow: one company page at a time, a pause between them, and it stops at the
// first sign of a rate limit or refusal rather than pressing on (the daily collector's login was refused
// with "Requires Premium" on 7 Dec). It never touches the daily collector's capture or its cooldown.
//
//   SCREENER_PREMIUM_EMAIL / SCREENER_PREMIUM_PASSWORD   the premium login (repository secrets)
//   PLAYWRIGHT_ROOT                                      a Playwright install (the workflow provides one)
//   KPI_TICKERS        comma list; default scripts/fixtures/screener-kpi-focus-list.json
//   KPI_SEED_CAPTURE   path to a capture JSON: copy those tickers from it instead of logging in
//   KPI_PAUSE_MS       pause between companies (default 9000)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readInsightCompany } from './collect-screener-insights.mjs';
import { insightError, insightResponseError, insightFailureCode } from './lib/screener-insights-control.mjs';
import { focusTarget, mergeKpiFocus, kpiKey, pickKpiCompany } from '../public/js/data/screener-kpis-shared.js';

const ORIGIN = 'https://www.screener.in';
const OUT = new URL('../public/data/screener-kpi-focus.json', import.meta.url);
const LIST = new URL('./fixtures/screener-kpi-focus-list.json', import.meta.url);
const STOP_CODES = new Set(['rate-limited', 'access-denied', 'session-expired', 'source-unavailable']);

const readJson = (u) => JSON.parse(readFileSync(u, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function tickers() {
  const raw = (process.env.KPI_TICKERS || '').trim();
  const list = raw ? raw.split(/[\s,]+/) : readJson(LIST).tickers;
  return [...new Set(list.map(kpiKey).filter(Boolean))];
}

// Names (and book membership) for the targets, from files already in the repository.
function nameIndex() {
  const names = new Map();
  try { for (const c of readJson(new URL('../public/data/funnel-fundamentals.json', import.meta.url)).companies || []) if (c?.ticker) names.set(kpiKey(c.ticker), c.name); } catch {}
  let book = new Set();
  try { book = new Set((readJson(new URL('../public/data/portfolio-companies.json', import.meta.url)).holdings || []).map((h) => kpiKey(h.ticker)).filter(Boolean)); } catch {}
  return { names, book };
}

async function login(chromium, email, password) {
  const browser = await chromium.launch({ headless: true });
  try { return await signIn(browser, email, password); }
  catch (error) { await browser.close().catch(() => {}); throw error; }   // never leave Chromium running
}

async function signIn(browser, email, password) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.setDefaultNavigationTimeout(45_000);
  const res = await page.goto(`${ORIGIN}/login/`, { waitUntil: 'domcontentloaded' });
  const err = insightResponseError(res?.status() || 0, res?.headers()['retry-after']);
  if (err) throw err;
  const form = page.locator('form[action="/login/"]');
  await form.waitFor({ state: 'visible' });
  await form.locator('input[name="username"]').fill(email);
  await form.locator('input[name="password"]').fill(password);
  const [posted] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/login/'),
    form.locator('button[type="submit"]').click(),
  ]);
  const postedErr = insightResponseError(posted.status(), posted.headers()['retry-after']);
  if (postedErr) throw postedErr;
  await page.waitForLoadState('domcontentloaded');
  const signedIn = (await context.cookies(ORIGIN)).some((c) => c.name === 'sessionid' && c.value);
  if (!signedIn || !(await page.locator('a[href^="/logout/"], form[action^="/logout/"]').count())) throw insightError('session-expired');
  await page.close();
  return { browser, context };
}

export async function main() {
  const wanted = tickers();
  const existing = existsSync(OUT) ? readJson(OUT) : null;
  const now = new Date().toISOString();
  const { names, book } = nameIndex();
  const reads = [];
  const failures = [];

  if (process.env.KPI_SEED_CAPTURE) {
    // Seed from a capture the daily collector already made (no login): its own read dates are kept.
    const capture = readJson(pathToFileURL(resolve(process.env.KPI_SEED_CAPTURE)));
    const byKey = new Map((capture.companies || []).map((c) => [kpiKey(c.companyKey), c]));
    const held = new Map((existing?.companies || []).map((c) => [kpiKey(c.companyKey), c]));
    for (const t of wanted) {
      const c = byKey.get(t);
      if (c?.rows?.length && pickKpiCompany(c, held.get(t)) === c) reads.push({ ...c, readStatus: 'ok' });
    }
  } else {
    const email = process.env.SCREENER_PREMIUM_EMAIL;
    const password = process.env.SCREENER_PREMIUM_PASSWORD;
    delete process.env.SCREENER_PREMIUM_EMAIL;
    delete process.env.SCREENER_PREMIUM_PASSWORD;
    if (!email || !password) { console.error('SCREENER_PREMIUM_EMAIL / SCREENER_PREMIUM_PASSWORD are not set — nothing read.'); process.exitCode = 3; return; }
    if (!process.env.PLAYWRIGHT_ROOT) throw Error('PLAYWRIGHT_ROOT is not set');
    const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ROOT, 'index.mjs')).href);
    const pause = Math.max(3000, Number(process.env.KPI_PAUSE_MS) || 9000);
    const { browser, context } = await login(chromium, email, password);
    try {
      for (const [i, t] of wanted.entries()) {
        const target = focusTarget(t, { name: names.get(t) || t, inPortfolio: book.has(t), inUniverse: true });
        if (!target) { failures.push({ ticker: t, reason: 'identity', at: now }); continue; }
        if (i) await sleep(pause + Math.floor(Math.random() * 3000));
        const page = await context.newPage();
        page.setDefaultTimeout(15_000);
        page.setDefaultNavigationTimeout(30_000);
        try {
          const company = await readInsightCompany(page, target, new Date().toISOString(), { tabTimeout: 15_000 });
          reads.push(company);
          console.log(JSON.stringify({ ticker: t, ok: true, metrics: company.rows.length }));
        } catch (error) {
          const reason = insightFailureCode(error);
          failures.push({ ticker: t, reason, at: new Date().toISOString() });
          console.log(JSON.stringify({ ticker: t, ok: false, reason }));
          if (STOP_CODES.has(reason)) { console.log(JSON.stringify({ stopped: reason, remaining: wanted.length - i - 1 })); break; }
        } finally { await page.close().catch(() => {}); }
      }
    } finally { await browser.close().catch(() => {}); }
  }

  if (!reads.length && !failures.length) { console.log('Nothing new to write.'); return; }
  const doc = mergeKpiFocus(existing, { companies: reads, failures }, now);
  writeFileSync(OUT, `${JSON.stringify(doc)}\n`);
  console.log(JSON.stringify({ wrote: 'public/data/screener-kpi-focus.json', companies: doc.companies.length, read: reads.length, failed: failures.length }));
  if (!reads.length) process.exitCode = 1;   // a run that read nothing is a failed run, whatever it recorded
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { await main(); } catch (error) { console.error(JSON.stringify({ failed: insightFailureCode(error), message: String(error?.message || error).slice(0, 200) })); process.exitCode = 1; }
}
