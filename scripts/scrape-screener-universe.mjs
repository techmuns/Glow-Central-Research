// scripts/scrape-screener-universe.mjs — make the tracking universe LIVE. GLOW-OWNED.
//
// THE PROBLEM IT FIXES
//   scripts/fixtures/tracked-universe.csv was a single hand export from Screener, so the whole universe
//   (the filings feeds' tracked list AND the funnel's ₹1,000–25,000 Cr band derived from it) was frozen
//   at that export's date. A company that crossed ₹1,000 Cr afterwards never appeared; a company that
//   fell out never left. This logs into Screener once, re-exports a live market-cap screen, and MERGES
//   it onto the committed CSV (scripts/lib/screener-universe.mjs). Nothing is invented: membership and
//   the current market cap are Screener's, every other column of a surviving company is carried forward,
//   and the authenticated per-company walk (scrape-funnel-universe.mjs) still fills the rich metrics.
//
//   node scripts/scrape-screener-universe.mjs                         # refresh the CSV in place
//   UNIVERSE_DRY_RUN=1 node scripts/scrape-screener-universe.mjs      # log what the live export returns, write nothing
//   SCREENER_UNIVERSE_FLOOR_CR=500 node scripts/scrape-screener-universe.mjs   # export market cap > this (Cr); default 0 = the full market
//   SCREENER_UNIVERSE_SCREEN_URL=https://www.screener.in/screens/NNN/.../  node scripts/...   # export a saved screen instead
//
// Needs SCREENER_USERNAME / SCREENER_PASSWORD (same secrets the funnel walk uses) and PLAYWRIGHT_ROOT.
// Credentials are deleted from the environment before Chromium starts and are never logged. No npm dep.
// An export that cannot be read, or that is shorter than the health floor, KEEPS the committed CSV and
// exits non-zero — a short export must never silently shrink the universe.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseUniverseExport, assertHealthy, mergeUniverse } from './lib/screener-universe.mjs';

const CSV = 'scripts/fixtures/tracked-universe.csv';
const ORIGIN = 'https://www.screener.in';
// Default 0 = export the FULL market (every listed company, "Market Capitalization > 0"). The client
// applies their own market-cap filter inside the funnel, so the universe must not pre-drop anything.
const FLOOR_CR = Number(process.env.SCREENER_UNIVERSE_FLOOR_CR || 0);
const BAND_LO = Number(process.env.FUNIV_BAND_LO || 1000);
const BAND_HI = Number(process.env.FUNIV_BAND_HI || 25000);
const SCREEN_URL = (process.env.SCREENER_UNIVERSE_SCREEN_URL || '').trim();
const DRY_RUN = process.env.UNIVERSE_DRY_RUN === '1';
const MAX_BYTES = 12 * 1024 * 1024;

const log = (...a) => console.log('[universe]', ...a);

async function openBrowser() {
  if (!process.env.PLAYWRIGHT_ROOT) throw new Error('PLAYWRIGHT_ROOT not set — cannot authenticate');
  const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_ROOT, 'index.mjs')).href);
  return chromium.launch({ headless: true });
}

async function login(context) {
  const username = process.env.SCREENER_USERNAME;
  const password = process.env.SCREENER_PASSWORD;
  if (!username || !password) throw new Error('SCREENER_USERNAME / SCREENER_PASSWORD not set');
  delete process.env.SCREENER_USERNAME; delete process.env.SCREENER_PASSWORD; delete process.env.DEBUG; delete process.env.PWDEBUG;
  const page = await context.newPage();
  page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(45000);
  await page.goto(`${ORIGIN}/login/?next=${encodeURIComponent('/')}`, { waitUntil: 'domcontentloaded' });
  const form = page.locator('form[action="/login/"]');
  await form.waitFor({ state: 'visible' });
  await form.locator('input[name="username"]').fill(username);
  await form.locator('input[name="password"]').fill(password);
  await Promise.all([page.waitForURL(`${ORIGIN}/`, { waitUntil: 'domcontentloaded' }), form.locator('button[type="submit"]').click()]);
  const session = (await context.cookies(ORIGIN)).find((c) => c.name === 'sessionid' && c.value);
  if (!session) throw new Error('authentication not verified (no sessionid)');
  log('authenticated.');
  await page.close().catch(() => {});
}

// Navigate to the screen (a saved screen URL, or an ad-hoc market-cap query) and download its export.
async function downloadExport(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(30000); page.setDefaultNavigationTimeout(45000);
  const target = SCREEN_URL
    || `${ORIGIN}/screen/raw/?sort=Market+Capitalization&order=desc&query=${encodeURIComponent(`Market Capitalization > ${FLOOR_CR}`)}`;
  log(`navigating to ${SCREEN_URL ? 'saved screen' : `ad-hoc query (Market Capitalization > ${FLOOR_CR})`}`);
  const resp = await page.goto(target, { waitUntil: 'domcontentloaded' });
  if (!resp || !resp.ok()) throw new Error(`screen page returned HTTP ${resp ? resp.status() : 'no response'}`);
  if (new URL(page.url()).pathname.startsWith('/login/')) throw new Error('session expired at the screen page');

  const form = page.locator('form[action^="/api/export/screen/"]').first();
  if (!(await form.count())) {
    const hint = await page.locator('a,button').filter({ hasText: /export/i }).allTextContents().catch(() => []);
    throw new Error(`no export form on the screen page (export controls seen: ${JSON.stringify(hint).slice(0, 200)})`);
  }
  log('export form found — submitting.');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    form.locator('button[type="submit"], input[type="submit"]').first().click(),
  ]);
  if (await download.failure()) throw new Error('export download failed');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of await download.createReadStream()) {
    bytes += chunk.length;
    if (bytes > MAX_BYTES) throw new Error(`export exceeds ${MAX_BYTES} bytes`);
    chunks.push(chunk);
  }
  await download.delete().catch(() => {});
  await page.close().catch(() => {});
  log(`downloaded ${(bytes / 1024).toFixed(0)} KB.`);
  return Buffer.concat(chunks);
}

async function main() {
  const browser = await openBrowser();
  let discovered;
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    await login(context);
    const buffer = await downloadExport(context);
    discovered = parseUniverseExport(buffer);
  } finally {
    await browser.close().catch(() => {});
  }

  const withNse = discovered.filter((d) => d.nseCode).length;
  const inBand = discovered.filter((d) => d.nseCode && d.marketCapCr >= BAND_LO && d.marketCapCr <= BAND_HI).length;
  log(`export parsed: ${discovered.length} companies, ${withNse} with an NSE code, ${inBand} in the ₹${BAND_LO}–${BAND_HI} Cr funnel band.`);
  const sample = discovered.filter((d) => d.nseCode && d.marketCapCr >= BAND_LO && d.marketCapCr <= BAND_HI)
    .sort((a, b) => a.marketCapCr - b.marketCapCr).slice(0, 10)
    .map((d) => `${d.nseCode} ₹${Math.round(d.marketCapCr).toLocaleString('en-IN')}Cr`);
  log(`band sample (smallest in-band): ${sample.join(', ')}`);

  const existingText = existsSync(CSV) ? readFileSync(CSV, 'utf8') : '';
  const existingCount = existingText ? existingText.split(/\r?\n/).filter((l) => l.trim()).length - 1 : 0;
  const unhealthy = assertHealthy(discovered.length, existingCount);
  if (unhealthy) {
    log(`UNHEALTHY export — keeping the committed CSV untouched: ${unhealthy}`);
    process.exitCode = 1;
    return;
  }

  if (DRY_RUN) { log('DRY RUN — nothing written. The export is healthy and would refresh the CSV.'); return; }

  const { csv, stats } = mergeUniverse(existingText, discovered, { bandLo: BAND_LO, bandHi: BAND_HI });
  writeFileSync(CSV, csv);
  log(`wrote ${CSV}: ${stats.kept} kept, ${stats.added} added, ${stats.dropped} dropped (below floor/delisted), ${stats.bseOnlyKept} BSE-only preserved. In-band now ${stats.inBand}.`);
  log('Next: node scripts/import-tracked-universe.mjs && node scripts/build-funnel-fundamentals.mjs');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((e) => { console.error('[universe] fatal:', e.message); process.exit(1); });
}
