#!/usr/bin/env node
// Additive, scheduled discovery. No on-page company fan-out, browser credentials or source edits.
// Core India search remains independent; this stage adds global queries, reviewed official IR
// documents, and exact portfolio matches from every retained broad-publisher shard.
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { readNewsJson as readJson, writeNewsJson as writeJson } from './lib/news-json-storage.mjs';
import { companyNewsArchiveRows, commitCompanyNewsArchive, observedCompanyArticles, readCompanyNewsIndex, recentArchivedCompanyNews } from './lib/company-news-archive.mjs';
import { discoveryRange, discoverNewsRange, officialDocumentLinks, officialDocumentDate, officialCoverage, reviewedHosts,
  documentOutcome, DOCUMENT_RECHECK_MS } from './lib/news-discovery.mjs';
import { siteAccess } from './lib/site-access.mjs';
import { matchPortfolioNews } from '../public/js/data/portfolio-news-matching.js';
import { fetchGoogleNews, GOOGLE_NEWS_LIMIT } from '../worker/free-news.mjs';
import { fetchUpstoxNews, upstoxCheckedEntity } from './lib/upstox-news.mjs';

const DATA = fileURLToPath(new URL('../public/data', import.meta.url));
const BASE = 'https://glow-central-research.tech-441.workers.dev';
// One honest name for every request this stage makes, robots files included.
const USER_AGENT = 'SattvaResearch-NewsDiscovery/1.0';

// A failed read says why, so a refusal, a missing file and a timeout are filed differently
// (documentOutcome in lib/news-discovery.mjs). Nothing here retries or disguises a request.
const readError = (reason, httpStatus = null) => Object.assign(Error(reason), { reason, httpStatus });
async function bytes(url, fetcher, maximum = 5 * 1024 * 1024) {
  let res;
  try {
    res = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(18000), headers: { 'User-Agent': USER_AGENT } });
  } catch (err) {
    // `redirect: 'error'` rejects a moved file: the document is not at its reviewed address.
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') throw readError('timeout');
    // undici reports a refused redirect as "fetch failed", with the reason on `cause`.
    throw readError(/redirect/i.test(`${err?.message || err} ${err?.cause?.message || ''}`) ? 'redirected' : 'network');
  }
  if (!res.ok) throw readError(`http-${res.status}`, res.status);
  if (Number(res.headers.get('content-length')) > maximum) throw readError('too-large');
  const parts = []; let size = 0;
  for await (const part of res.body) {
    size += part.length;
    if (size > maximum) throw readError('too-large');
    parts.push(Buffer.from(part));
  }
  return Buffer.concat(parts);
}

function pdfText(buffer) {
  const dir = mkdtempSync(join(tmpdir(), 'sattva-news-pdf-'));
  try {
    const input = join(dir, 'document.pdf');
    writeFileSync(input, buffer);
    return execFileSync('pdftotext', ['-f', '1', '-l', '3', '-layout', input, '-'],
      { timeout: 10000, maxBuffer: 256 * 1024, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// SCANNED DOCUMENTS. Some official PDFs are page images with no text inside (STL's demerger
// filings, measured 20 Dec 2026), so pdftotext returns nothing and the document used to stay
// "pending" for ever. The same first three pages are read with OCR when tesseract is installed.
// null means OCR is not available here, which keeps the document pending rather than unreadable.
function pdfOcr(buffer) {
  const dir = mkdtempSync(join(tmpdir(), 'sattva-news-ocr-'));
  try {
    const input = join(dir, 'document.pdf');
    writeFileSync(input, buffer);
    try { execFileSync('tesseract', ['--version'], { timeout: 5000, stdio: 'ignore' }); } catch { return null; }
    execFileSync('pdftoppm', ['-f', '1', '-l', '3', '-r', '150', '-gray', '-png', input, join(dir, 'page')], { timeout: 30000, stdio: 'ignore' });
    return readdirSync(dir).filter(name => /^page.*\.png$/.test(name)).sort().map(name =>
      execFileSync('tesseract', [join(dir, name), '-', '-l', 'eng', '--psm', '3'],
        { timeout: 30000, maxBuffer: 256 * 1024, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).join('\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export async function enrichCompanyNews({ dataDir = DATA, baseUrl = BASE, fetcher = fetch,
  now = Date.now(), budgetMs = 6 * 60000, gapMs = 2500, extractPdf = pdfText, ocrPdf = pdfOcr, maxQueries = Infinity,
  provider = 'worker', upstoxToken = null, upstoxTokenSource = null } = {}) {
  const dir = join(dataDir, 'company-news'), index = readCompanyNewsIndex(dir);
  const entities = index.entities || [];
  if (!entities.length) throw Error('No captured portfolio registry; enrichment cannot guess the active book.');
  const head = readJson(join(dataDir, 'news.json'), {});
  const saved = readJson(join(dir, 'discovery.json'), { queries: {}, pages: {}, documents: {} });
  const state = { ...saved, queries: saved.queries || {}, pages: saved.pages || {}, documents: saved.documents || {} };
  const at = new Date(now).toISOString(), deadline = Date.now() + budgetMs;
  const access = siteAccess({ fetcher, userAgent: USER_AGENT, saved: saved.sites || {}, at, now });
  const incoming = [];

  // All retained broad-feed months, not only its 600-row head. Matching is exact and reviewed;
  // nonmatches stay in the market archive. Neither importance nor portfolio weight filters this.
  const broad = readJson(join(dataDir, 'market-news.json'), {});
  const pool = new Map((broad.articles || []).map(r => [r.url || r.id, r]));
  for (const shard of broad.archive || []) {
    if (!/^market-news\/\d{4}-\d{2}\.json$/.test(shard.file || '')) continue;
    for (const row of readJson(join(dataDir, shard.file), {}).articles || []) pool.set(row.url || row.id, row);
  }
  for (const row of pool.values()) for (const matched of matchPortfolioNews(row, entities)) {
    const entity = entities.find(e => e.entityId === matched.entityId);
    // A feed row may name no outlet at all (older Moneycontrol rows carry neither field). null, not
    // undefined: the archive writer rejects any record that does not survive its JSON round trip.
    incoming.push(...observedCompanyArticles([{ ...row, source: row.publisher || row.source || null,
      date: row.publishedAt?.slice(0, 10) || null, discoverySource: 'publisher-feed' }], entity, 'publisher-feed', at));
  }

  // Upstox News for every listed holding, when the owner's read-only token is configured.
  // A listed holding Upstox read in full is a news check of its own, written per entity beside the
  // name-search watermarks (index.json -> sourceChecks). A holding with no NSE symbol is not marked:
  // Upstox answers quietly for an instrument it does not know, so silence there proves nothing.
  let upstox = { configured: false };
  const sourceChecks = structuredClone(index.sourceChecks || {});
  if (upstoxToken) {
    let checked = new Set(), failed = false;
    try {
      const result = await fetchUpstoxNews({ entities, token: upstoxToken, fetcher });
      for (const { entity, row } of result.rows) incoming.push(...observedCompanyArticles([row], entity, 'upstox-news', at));
      checked = new Set(result.checkedKeys || []);
      upstox = { configured: true, tokenSource: upstoxTokenSource, checkedAt: at, instruments: result.instruments, requests: result.requests,
        articles: result.rows.length, failedRequests: result.errors.length, errors: result.errors.slice(0, 5) };
    } catch (err) {
      failed = true;
      upstox = { configured: true, tokenSource: upstoxTokenSource, checkedAt: at, error: String(err?.message || err).slice(0, 160) };
    }
    let checkedEntities = 0;
    for (const entity of entities) {
      if (!entity.ticker || /^\d+$/.test(String(entity.ticker))) continue;
      const ok = !failed && upstoxCheckedEntity(entity, checked);
      const previous = sourceChecks[entity.entityId]?.upstox || {};
      sourceChecks[entity.entityId] = { ...sourceChecks[entity.entityId],
        upstox: { ...previous, lastAttemptAt: at, ...(ok ? { lastSuccessAt: at, error: null } : { error: 'upstox-read-failed' }) } };
      if (ok) checkedEntities++;
    }
    upstox.checkedEntities = checkedEntities;
  }

  const documents = companyNewsArchiveRows(dir).filter(r => r.discoverySource === 'official-ir');
  const documentsByUrl = new Map(documents.map(row => [row.url, row]));
  // Pages are explicitly reviewed, not links supplied by articles or a model. No generic web
  // crawl or authentication bypass. Metadata for EVERY linked PDF is archived, including undated.
  for (const entity of entities) for (const page of entity.officialPages || []) {
    if (Date.now() > deadline - 45000) break;
    const key = `${entity.entityId}|${page}`;
    const allowed = await access.check(page);
    if (!allowed.ok) {
      // Refused: filed as refused and named. Unknown (robots unreachable): an ordinary retry.
      state.pages[key] = allowed.status === 'refused'
        ? { ...state.pages[key], ...(allowed.asked ? { lastAttemptAt: at } : {}), status: 'refused', reason: allowed.reason, httpStatus: allowed.httpStatus ?? null, error: 'site-refused' }
        : { ...state.pages[key], lastAttemptAt: at, status: 'retry', reason: allowed.reason, error: 'index-read-failed' };
      continue;
    }
    try {
      const html = (await bytes(page, fetcher, 3 * 1024 * 1024)).toString('utf8');
      const links = officialDocumentLinks(html, page);
      if (!links.length && state.pages[key]?.lastResultCount) throw Error('index-shape-changed');
      for (const link of links) {
        const row = observedCompanyArticles([{ ...link, date: null, source: new URL(page).hostname,
          officialIndexUrl: page, discoverySource: 'official-ir' }], entity, page, at)[0];
        incoming.push(row);
        if (!documentsByUrl.has(row.url)) documentsByUrl.set(row.url, row);
      }
      // Every refusal field is reset in words: the publisher merges a newer checkpoint over an older
      // one, so a field left out would keep an earlier run's refusal on a page that now reads.
      state.pages[key] = { lastAttemptAt: at, lastSuccessAt: at, status: 'read', reason: null, httpStatus: null,
        lastResultCount: links.length, error: links.length ? null : 'empty-index-unverified' };
    } catch (err) {
      const reason = err?.reason || 'index-read-failed', httpStatus = err?.httpStatus ?? null;
      if (httpStatus === 401 || httpStatus === 403) {
        access.refuse(page, httpStatus);
        state.pages[key] = { ...state.pages[key], lastAttemptAt: at, status: 'refused', reason: `http-${httpStatus}`, httpStatus, error: 'site-refused' };
      } else state.pages[key] = { ...state.pages[key], lastAttemptAt: at, status: 'retry', reason, error: 'index-read-failed' };
    }
  }
  // Read a bounded fair queue of official documents. No inference from URL upload folders.
  const allowedHosts = reviewedHosts(entities);
  // A refused or unreadable document waits for its re-check date (DOCUMENT_RECHECK_MS); nothing
  // else is skipped, and a document is never dropped from the archive for any of these answers.
  const due = r => {
    const check = state.documents[r.url];
    const wait = DOCUMENT_RECHECK_MS[check?.status];
    return !wait || now - Date.parse(check.lastAttemptAt || 0) >= wait;
  };
  const docQueue = [...documentsByUrl.values()].filter(r => !r.articleBody && allowedHosts.has(new URL(r.url).hostname.toLowerCase().replace(/^www\./, '')) && due(r))
    .sort((a, b) => String(state.documents[a.url]?.lastAttemptAt || '').localeCompare(String(state.documents[b.url]?.lastAttemptAt || '')) ||
      String(b.firstSeenAt || '').localeCompare(String(a.firstSeenAt || '')));
  let docsRead = 0, docsSucceeded = 0, docsSkipped = 0;
  for (const row of docQueue) {
    if (Date.now() > deadline - 45000 || docsRead >= 8) break;
    const allowed = await access.check(row.url);
    if (!allowed.ok) {
      // Asking the robots file is not reading the document, so it costs none of the eight reads.
      docsSkipped++;
      state.documents[row.url] = allowed.status === 'refused'
        ? { ...state.documents[row.url], ...(allowed.asked ? { lastAttemptAt: at } : {}), status: 'refused', reason: allowed.reason, httpStatus: allowed.httpStatus ?? null, error: 'site-refused' }
        : { ...state.documents[row.url], lastAttemptAt: at, status: 'retry', reason: allowed.reason, error: 'document-read-failed' };
      continue;
    }
    docsRead++;
    try {
      const buffer = await bytes(row.url, fetcher);
      if (!buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw readError('not-a-pdf');
      let text = extractPdf(buffer).trim(), extraction = 'text-layer';
      if (text.length < 80) {
        const scanned = ocrPdf(buffer);
        if (scanned == null) throw readError('needs-ocr');
        text = scanned.replace(/[ \t]+/g, ' ').trim();
        extraction = 'ocr';
        if (text.length < 80) throw readError('no-text-layer');
      }
      incoming.push({ ...row, date: officialDocumentDate(text) || row.date,
        articleBody: { text: text.slice(0, 6000), provenance: 'publisher-article-body', sourceUrl: row.url, fetchedAt: at, extraction,
          bounded: `first-three-pdf-pages${extraction === 'ocr' ? '; OCR' : ''}; 6000 characters` } });
      state.documents[row.url] = { lastAttemptAt: at, lastSuccessAt: at, status: 'read', reason: null, httpStatus: null, extraction, error: null };
      docsSucceeded++;
    } catch (err) {
      const reason = err?.reason || 'document-read-failed', httpStatus = err?.httpStatus ?? null;
      const status = documentOutcome({ reason, httpStatus });
      if (status === 'refused') access.refuse(row.url, httpStatus);
      state.documents[row.url] = { ...state.documents[row.url], lastAttemptAt: at, status, reason, httpStatus,
        error: status === 'refused' ? 'site-refused' : status === 'unreadable' ? 'document-unreadable' : 'document-read-failed' };
    }
  }

  const jobs = entities.flatMap(entity => entity.queries.map(query => ({ entity, query, key: `${entity.entityId}|ALL|${query}` })))
    .sort((a, b) => String(state.queries[a.key]?.lastAttemptAt || '').localeCompare(String(state.queries[b.key]?.lastAttemptAt || '')));
  let attempted = 0, completed = 0, rateLimited = false;
  for (const job of jobs) {
    if (Date.now() > deadline - 20000 || attempted >= maxQueries || rateLimited) break;
    attempted++;
    const checkpoint = state.queries[job.key] ||= {};
    const range = checkpoint.pending?.length ? { ...checkpoint.range } : discoveryRange(checkpoint, now);
    let ranges = null;
    if (checkpoint.pending?.length) {
      // A saturated historical day cannot monopolize this query forever. Poll current/outage
      // coverage first, then resume old partitions. The incomplete leaf still blocks a green
      // coverage claim, but no longer prevents discovery of newer international stories.
      const overlapDay = new Date(now - 48 * 3600000).toISOString().slice(0, 10);
      const catchup = { from: range.to < overlapDay ? range.to : overlapDay, to: at.slice(0, 10) };
      ranges = [...new Map([catchup, ...checkpoint.pending].map(r => [`${r.from}|${r.to}`, r])).values()];
      range.to = catchup.to;
    }
    checkpoint.lastAttemptAt = at;
    checkpoint.range = range;
    // A busy name (SBI, Indian Bank, NSE: measured 20 Dec 2026) fills Google's 100-result page in a
    // day or two, so its backlog of date partitions grew faster than five reads a walk could clear,
    // and the query stayed incomplete for twelve days. A query with a backlog gets up to fifteen
    // reads, still one query of the walk's twenty and still paced; without one it keeps five.
    const result = await discoverNewsRange({ ...range, ranges, maxReads: ranges ? 15 : 5, limit: provider === 'google' ? GOOGLE_NEWS_LIMIT : 20,
      read: async ({ from, to }) => {
        if (Date.now() > deadline - 20000 || rateLimited) throw Error('budget');
        await new Promise(resolve => setTimeout(resolve, gapMs));
        if (provider === 'google') {
          // Free: Google News's international edition stands in for the paid unrestricted search.
          try {
            const found = await fetchGoogleNews({ query: job.query, country: 'ALL', fromDate: from, toDate: to }, { fetcher });
            return { ok: true, country: 'ALL', articles: found.articles, truncated: found.truncated };
          } catch (err) {
            if (err?.reason === 'rate-limited') rateLimited = true;
            throw err;
          }
        }
        const url = new URL('/api/news', baseUrl);
        url.search = new URLSearchParams({ q: job.query, from, to, country: 'ALL' });
        const response = JSON.parse((await bytes(url, fetcher)).toString('utf8'));
        // During rollout an older Worker silently substitutes IN: do not record global success.
        if (!response.ok || response.country !== 'ALL') throw Error('global-search-unavailable');
        return response;
      } });
    incoming.push(...observedCompanyArticles(result.articles.map(row => ({ ...row, discoverySource: 'global-news-search' })), job.entity, job.query, at));
    checkpoint.pending = result.unresolved;
    checkpoint.lastResultCount = result.articles.length;
    checkpoint.error = result.complete ? null : 'incomplete-discovery';
    if (result.complete) {
      completed++;
      checkpoint.lastSuccessAt = at;
      checkpoint.coveredThrough = range.to;
      if (range.reconcile) checkpoint.lastReconciledAt = at;
    }
  }
  const stale = jobs.filter(job => !state.queries[job.key]?.lastSuccessAt || state.queries[job.key].error || state.queries[job.key].pending?.length || now - Date.parse(state.queries[job.key].lastSuccessAt) > 24 * 3600000).length;
  state.sites = access.sites();
  // The same count the publisher makes (officialCoverage): only work a later run can do is pending.
  const official = officialCoverage({ entities, rows: [...documents, ...incoming], state });
  const coverage = { capturedAt: at, provider: provider === 'google' ? 'google-news' : 'muns', upstox,
    plannedQueries: jobs.length, attemptedQueries: attempted, completedQueries: completed,
    staleOrIncompleteQueries: stale, ...official, documentsRead: docsRead, documentsSucceeded: docsSucceeded,
    note: 'Additive global and IR discovery; search-provider coverage is not exhaustive. Pending date partitions, document failures and stale queries remain retryable. Sites that refuse automated reads are named and asked again weekly through their robots file only; unreadable documents are named and re-checked monthly.' };
  writeJson(join(dir, 'discovery.json'), { ...state, coverage });
  const archive = commitCompanyNewsArchive({ dir, entities, articles: incoming, capturedAt: at, sourceChecks });
  const byTicker = { ...head.byTicker };
  for (const entity of entities) delete byTicker[entity.key];
  const entityById = new Map(entities.map(e => [e.entityId, e]));
  for (const row of recentArchivedCompanyNews(dir, new Date(now - 30 * 86400000).toISOString().slice(0, 10))) {
    const entity = entityById.get(row.entityId);
    if (entity) (byTicker[entity.key] ||= []).push(row);
  }
  writeJson(join(dataDir, 'news.json'), { ...head, byTicker, enrichmentCoverage: coverage,
    rowCount: Object.values(byTicker).reduce((n, rows) => n + rows.length, 0),
    empty: (head.empty || []).filter(key => !byTicker[key]?.length),
    archive: { ...head.archive, articleCount: archive.articleCount } });
  return coverage;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // PAID SEARCH CEILING. Each global query is up to five paid Brave reads. The workflow caps the
  // queries per walk; the stalest go first and the rest wait for the next walk. Unset: no cap.
  const maxQueries = Number(process.env.NEWS_DISCOVERY_MAX_QUERIES || 0);
  const budgetMs = Number(process.env.NEWS_DISCOVERY_BUDGET_MS || 0);
  const result = await enrichCompanyNews({ ...(maxQueries > 0 ? { maxQueries } : {}), ...(budgetMs > 0 ? { budgetMs } : {}),
    provider: String(process.env.NEWS_PROVIDER || '').toLowerCase() === 'google' ? 'google' : 'worker',
    // The read-only Analytics Token first; otherwise the Upstox access token this repository already
    // holds for the breakout capture (the owner, 16 Dec 2026: "use Upstox more for company news").
    upstoxToken: process.env.UPSTOX_ANALYTICS_TOKEN || process.env.UPSTOX_ACCESS_TOKEN || null,
    upstoxTokenSource: process.env.UPSTOX_ANALYTICS_TOKEN ? 'UPSTOX_ANALYTICS_TOKEN' : process.env.UPSTOX_ACCESS_TOKEN ? 'UPSTOX_ACCESS_TOKEN' : null });
  console.log(JSON.stringify(result));
  if (result.staleOrIncompleteQueries || result.pagesFailed || result.documentsPending) console.log('::warning::News enrichment has incomplete coverage; retained articles are preserved and incomplete work will be retried on the next schedule.');
  for (const site of result.refusedSites || [])
    console.log(`::notice::${site.host} refuses automated reads (${site.reason}${site.httpStatus ? `, HTTP ${site.httpStatus}` : ''}); not read directly. ${site.documents} document(s) wait for it.`);
}
