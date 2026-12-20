#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { portfolioNewsEntities } from '../public/js/data/company-news-identity.js';
import { attributeNewsRow, newsCanSupportAI } from '../public/js/data/company-news-attribution.js';
import { matchPortfolioNews, newsEventTopics } from '../public/js/data/portfolio-news-matching.js';
import { mapPortfolioDiscoveryEvents, newsSignal, materializePublicAlertWindow } from '../public/js/data/daily-alerts.js';
import { rankReport } from '../public/js/data/ai-alerts.js';
import { twitterSearchPlan } from './prepare-twitter-search.mjs';
import { discoveryRange, discoverNewsRange, officialDocumentLinks, officialDocumentDate, officialCoverage, documentOutcome } from './lib/news-discovery.mjs';
import { robotsAllows, siteAccess } from './lib/site-access.mjs';
import { enrichCompanyNews } from './enrich-company-news.mjs';
import { readJson, writeJson } from './lib/company-capture.mjs';
import { commitCompanyNewsArchive, companyNewsArchiveRows } from './lib/company-news-archive.mjs';
import { mergeQueryCheckpoint } from './lib/company-news-publish.mjs';

const day = '2026-09-05', now = Date.parse(`${day}T07:00:00Z`);
const holdings = [
  { ticker: 'JAYNECOIND', name: 'Jayaswal Neco Industries', isin: 'INE854B01010' },
  { ticker: 'STLTECH', name: 'Sterlite Technologies', isin: 'INE089C01029' },
  { ticker: 'EDELWEISS', name: 'Edelweiss Financial Services', isin: 'INE532F01054' },
  { ticker: null, name: 'Private Acme Robotics', isin: 'INE000000001' },
];
const identities = portfolioNewsEntities(holdings);
const neco = identities.find(e => e.ticker === 'JAYNECOIND');
assert(neco.queries.includes('Datasel'));
assert(!neco.subsidiaries.includes('Datasel'));
assert(neco.relatedEntities.every(r => r.evidenceUrl.startsWith('https://www.necoindia.com/')));
assert(twitterSearchPlan(identities).queries.some(q => q.query === '"Datasel"'));
assert(twitterSearchPlan(identities).queries.some(q => q.entityId === 'isin:INE000000001'));
assert.equal(matchPortfolioNews({ title: 'Kissht launches service' }, portfolioNewsEntities([
  { isin: 'INE12F801023', name: 'OnEMI Technology Solutions', ticker: null },
]))[0].attribution.status, 'confirmed', 'existing ISIN brands work in browser broad-feed mapping too');
assert.equal(matchPortfolioNews({ title: 'Sterlite Power expansion and STL software library' }, identities).length, 0);
assert.equal(matchPortfolioNews({ title: 'Jayaswal Neco Group promoters face allegations' }, identities).length, 0, 'query-only group abbreviation cannot assert a direct listed-company event');
assert.equal(matchPortfolioNews({ title: 'Estonia dispute', summary: 'Datasel arbitration' }, identities).length, 0, 'snippet is not confirmed related coverage');
const orderedIdentities = portfolioNewsEntities([
  { ticker: 'ALPHA', name: 'Alpha Robotics Limited' },
  { ticker: 'BETA', name: 'Beta Robotics Limited' },
  { ticker: 'CAFE', name: 'Café Machines Limited' },
]);
assert.deepEqual(matchPortfolioNews({ title: 'Beta Robotics partners with Alpha Robotics and Alpha Robotics' }, orderedIdentities)
  .map(row => row.ticker), ['ALPHA', 'BETA'], 'one match per identity, in portfolio order rather than article-word order');
assert.equal(matchPortfolioNews({ title: 'Alphabet Robotics and Betamax Robotics launch products' }, orderedIdentities).length, 0,
  'candidate words and complete company phrases require exact boundaries');
assert.deepEqual(matchPortfolioNews({ title: 'Update', articleBody: { provenance: 'publisher-article-body', text: 'CAFÉ MACHINES launches equipment' } }, orderedIdentities)
  .map(row => row.ticker), ['CAFE'], 'normalized Unicode names in an explicit publisher body remain discoverable');
assert.equal(matchPortfolioNews({ title: 'Update', articleBody: { provenance: 'search-snippet', text: 'Alpha Robotics launches equipment' } }, orderedIdentities).length, 0,
  'indexing must not promote a snippet to publisher evidence');
const sharedHeadline = { title: 'Beta Robotics partners with Alpha Robotics' };
assert.deepEqual(matchPortfolioNews(sharedHeadline, orderedIdentities.slice(1)).map(row => row.ticker), ['BETA'],
  'changed portfolio membership builds its own candidate index');
const related = attributeNewsRow({ title: 'Datasel arbitration over faulty shells', url: 'https://publisher.example/datasel' }, neco);
assert.equal(related.attribution.status, 'related');
assert.match(related.attribution.reason, /not a direct event|not JNIL/);
assert.equal(related.attribution.companyTicker, null);
assert.equal(newsCanSupportAI({ feed: 'news', ...newsSignal(related) }), false);
const event = (row, feed = 'news') => ({ id: row.url || row.title, feed, day, ticker: row.ticker, entityId: row.entityId,
  company: row.company, headline: row.title, url: row.url, ...newsSignal(row) });
const feeds = ['news', 'market-news', 'ipos', 'earnings'].map(id => ({ id, status: 'ok', reachesToday: true }));
const rank = events => rankReport({ day, scope: 'portfolio', events, feeds }, { holdings, insightCompanies: [] });
const context = rank([event(related)]).cards[0];
assert.equal(context.ticker, 'JAYNECOIND');
assert.equal(context.badge.id, 'related');
assert.equal(context.confluence.length, 0);
assert(!context.scoreBreakdown.some(b => /independent feeds/.test(b.label)));
const privateRow = matchPortfolioNews({ title: 'Private Acme Robotics announces IPO', url: 'https://example.test/private' }, identities)[0];
const privateCard = rank([event(privateRow)]).cards[0];
assert.equal(privateCard.ticker, null);
assert.equal(privateCard.entityId, 'isin:INE000000001');
assert(privateCard.holding);
assert.equal(materializePublicAlertWindow({ day, events: [event(privateRow)], feeds }).events.length, 1);
const broad = [{ id: 'm1', headline: 'SterliteTech analyst day outlines Lakshya 29', day, url: 'https://example.test/stl' }];
const mapped = mapPortfolioDiscoveryEvents('market-news', broad, identities);
assert.equal(mapped[0].ticker, 'STLTECH');
assert.equal(mapped[0].importance, 'high');
assert.equal(mapPortfolioDiscoveryEvents('market-news', broad, identities), mapped, 'partial paints reuse mapping');
// A new capture is a new array; its unchanged stories keep the SAME mapped copies, so every per-row
// cache keyed on a mapped event still hits after the capture moves.
const nextCapture = mapPortfolioDiscoveryEvents('market-news', [...broad, { id: 'm9', headline: 'Unrelated market wrap', day, url: 'https://example.test/wrap' }], identities);
assert.notEqual(nextCapture, mapped);
assert.equal(nextCapture[0], mapped[0], 'an unchanged story keeps its mapped copy across captures');
assert.equal(mapPortfolioDiscoveryEvents('market-news', broad, [neco])[0].ticker, undefined, 'scope membership change invalidates mapping');
const social = mapPortfolioDiscoveryEvents('twitter', [{ ...broad[0], headline: 'Datasel faulty shells controversy' }], identities)[0];
assert.equal(social.ticker, 'JAYNECOIND');
assert.equal(social.aiEligible, false);
const imagePost = mapPortfolioDiscoveryEvents('twitter', [{ ...broad[0], headline: 'Controversy — see the attached image',
  sourceRecord: { matchedQueries: [{ entityId: neco.entityId, query: 'Datasel' }] } }], identities)[0];
assert.equal(imagePost.ticker, 'JAYNECOIND');
assert.equal(imagePost.attribution.status, 'uncertain');
assert.equal(imagePost.aiEligible, false);
assert.equal(rank([{ ...social, feed: 'twitter' }]).cards.length, 0);
const ipo = mapPortfolioDiscoveryEvents('ipos', [{ id: 'i1', company: 'EAAA India Alternatives Limited', headline: 'DRHP filing', day, url: 'https://example.test/drhp' }], identities)[0];
assert.equal(ipo.ticker, 'EDELWEISS');
assert.equal(ipo.issuer, 'EAAA India Alternatives Limited');
assert.equal(ipo.attribution.status, 'related');
assert.equal(rank([{ ...ipo, feed: 'ipos' }]).cards.length, 1);
const direct = attributeNewsRow({ title: 'Sterlite Technologies investor day', url: 'https://example.test/stl' }, identities.find(e => e.ticker === 'STLTECH'));
assert.equal(rank([event(direct), event(direct, 'market-news')]).allCards[0].events.length, 1, 'same publisher link across feeds cannot corroborate itself');
assert(newsEventTopics({ title: 'Update', articleBody: { provenance: 'publisher-article-body', text: 'The company filed a criminal complaint.' } }).length);
assert.equal(newsEventTopics({ title: 'Update', summary: 'A criminal complaint in unrelated links' }).length, 0);
assert.equal(officialDocumentDate('Date: 04.09.2026\nStatement'), '2026-09-04');
assert.equal(officialDocumentDate('Folder /2025/02/ and unrelated 2024 date'), null);
assert.deepEqual(officialDocumentLinks('<a href="/a.pdf">Official &amp; filing</a><a href="javascript:evil.pdf">bad</a>', 'https://example.test/ir'), [{ url: 'https://example.test/a.pdf', title: 'Official & filing' }]);
assert.equal(discoveryRange({ lastSuccessAt: `${day}T00:00:00Z` }, now).from, '2026-08-06');
assert.equal(discoveryRange({ lastSuccessAt: `${day}T00:00:00Z`, lastReconciledAt: `${day}T00:00:00Z` }, now).from, '2026-09-03');
assert.equal(discoveryRange({ lastSuccessAt: `${day}T00:00:00Z`, coveredThrough: '2026-08-30', lastReconciledAt: `${day}T00:00:00Z` }, now).from, '2026-08-28', 'completing an old partition does not skip the outage interval');
const split = await discoverNewsRange({ from: '2026-09-01', to: '2026-09-03', limit: 2,
  read: async r => ({ articles: r.from === r.to ? [{ title: r.from }] : [{ title: r.from }, { title: r.to }] }) });
assert(split.complete);
assert(split.articles.some(r => r.title === '2026-09-02'));
const capped = await discoverNewsRange({ from: day, to: day, limit: 2, read: async () => ({ articles: [{ title: 'a' }, { title: 'b' }] }) });
assert(!capped.complete && capped.articles.length === 2);
assert.equal(capped.unresolved[0].reason, 'possible-single-day-cap');
const partial = await discoverNewsRange({ from: '2026-09-01', to: day, maxReads: 1, limit: 2,
  read: async () => ({ articles: [{ title: 'a' }, { title: 'b' }] }) });
assert.equal(partial.unresolved.length, 2);

// Real enrichment pipeline, disposable files, injected sources only; no production calls.
const scratch = mkdtempSync(join(tmpdir(), 'sattva-news-enrichment-test-'));
try {
  const dir = join(scratch, 'company-news');
  const entity = { ...neco, queries: ['Datasel'], officialPages: ['https://example.test/ir'], evidenceUrls: [] };
  commitCompanyNewsArchive({ dir, entities: [entity], articles: [{ entityId: entity.entityId, ticker: entity.ticker,
    title: 'Old archive', date: '2026-06-01', url: 'https://example.test/old' }] });
  writeJson(join(scratch, 'news.json'), { byTicker: {}, capturedAt: `${day}T00:00:00Z`, empty: [entity.key] });
  writeJson(join(scratch, 'market-news.json'), { articles: [{ title: 'Jayaswal Neco Industries clarification', publisher: 'Fixture publisher', url: 'https://example.test/publisher', publishedAt: `${day}T01:00:00Z` },
    // Older Moneycontrol rows name no outlet at all; one used to fail the whole archive write.
    { id: '14025861', title: 'Jayaswal Neco Industries shares rise', url: 'https://example.test/sourceless', publishedAt: `${day}T02:00:00Z` }] });
  let fail = false;
  const requestedRanges = [];
  const fetcher = async input => {
    const url = new URL(input);
    if (url.pathname === '/robots.txt') return new Response('', { status: 404 });
    if (url.pathname === '/ir') return new Response('<a href="/statement.pdf">Clarification on media reports</a>');
    if (url.pathname.endsWith('.pdf')) return new Response('%PDF-fixture');
    assert.equal(url.hostname, 'fixture.test');
    assert.equal(url.searchParams.get('country'), 'ALL');
    requestedRanges.push({ from: url.searchParams.get('from'), to: url.searchParams.get('to') });
    return fail ? new Response('{}', { status: 503 }) : Response.json({ ok: true, country: 'ALL', articles: [
      { title: 'Datasel arbitration', date: day, url: 'https://example.test/global' },
      { title: 'An unverified search result is still retained', date: day, url: 'https://example.test/uncertain' },
    ] });
  };
  const options = { dataDir: scratch, baseUrl: 'https://fixture.test', fetcher, now, gapMs: 0,
    extractPdf: () => 'Date: 04.09.2026\nJayaswal Neco Industries clarifies media reports. Datasel is not its subsidiary. The company denies financial impact.' };
  const first = await enrichCompanyNews(options);
  assert.equal(first.completedQueries, 1);
  const rows = companyNewsArchiveRows(dir);
  assert.equal(rows.length, 6);
  assert.equal(rows.find(r => r.url.endsWith('/sourceless')).source, null, 'a feed row without an outlet is archived with a null source');
  assert(rows.some(r => r.url.endsWith('/old')));
  assert(rows.some(r => r.url.endsWith('/uncertain')));
  assert(rows.find(r => r.url.endsWith('/statement.pdf')).articleBody.provenance === 'publisher-article-body');
  assert.equal(readJson(join(scratch, 'news.json')).capturedAt, `${day}T00:00:00Z`, 'supplement never launders core capture health');
  const checkpoint = readJson(join(dir, 'discovery.json')).queries[`${entity.entityId}|ALL|Datasel`].lastSuccessAt;
  fail = true;
  const failed = await enrichCompanyNews({ ...options, now: now + 3600000 });
  assert.equal(failed.staleOrIncompleteQueries, 1, 'a recent prior success cannot hide a failed newest attempt');
  assert.equal(companyNewsArchiveRows(dir).length, 6, 'empty/error reads cannot retract retained articles');
  assert.equal(readJson(join(dir, 'discovery.json')).queries[`${entity.entityId}|ALL|Datasel`].lastSuccessAt, checkpoint);
  fail = false;
  const later = now + 5 * 86400000;
  requestedRanges.length = 0;
  await enrichCompanyNews({ ...options, now: later });
  assert.equal(requestedRanges[0].to, '2026-09-10', 'current discovery proceeds before an old incomplete partition');
  assert(requestedRanges[0].from <= '2026-09-06', 'resumption covers the outage gap, not only the latest two days');
} finally { rmSync(scratch, { recursive: true, force: true }); }

// ROBOTS FILES (RFC 9309 subset): agent groups, longest match, Allow on a tie, wildcards and $.
const robots = `User-agent: *\nDisallow: /private/\nAllow: /private/open.pdf\nDisallow: /*.zip$\n\nUser-agent: SattvaResearch-NewsDiscovery\nUser-agent: OtherBot\nDisallow: /reports/drafts/\n`;
assert.equal(robotsAllows(robots, 'SattvaResearch-NewsDiscovery/1.0', '/reports/drafts/a.pdf'), false, 'our named group applies');
assert.equal(robotsAllows(robots, 'SattvaResearch-NewsDiscovery/1.0', '/private/x.pdf'), true, 'a named group replaces the * group');
assert.equal(robotsAllows(robots, 'SomeoneElse/2', '/private/x.pdf'), false);
assert.equal(robotsAllows(robots, 'SomeoneElse/2', '/private/open.pdf'), true, 'the longer Allow wins');
assert.equal(robotsAllows(robots, 'SomeoneElse/2', '/files/a.zip'), false);
assert.equal(robotsAllows(robots, 'SomeoneElse/2', '/files/a.zip?x=1'), true, '$ anchors the end');
assert.equal(robotsAllows('User-agent: *\nDisallow:\n', 'X/1', '/anything'), true, 'an empty Disallow allows everything');
assert.equal(documentOutcome({ httpStatus: 403 }), 'refused');
assert.equal(documentOutcome({ reason: 'robots-disallow' }), 'refused');
assert.equal(documentOutcome({ httpStatus: 404, reason: 'http-404' }), 'unreadable');
assert.equal(documentOutcome({ reason: 'no-text-layer' }), 'unreadable');
for (const reason of ['timeout', 'network', 'http-503', 'needs-ocr', 'robots-unreachable']) assert.equal(documentOutcome({ reason }), 'retry', reason);

// A refused robots file is the site's answer for the week: one request, then nothing until the re-check.
{
  let asked = 0;
  const access = siteAccess({ userAgent: 'SattvaResearch-NewsDiscovery/1.0', at: `${day}T07:00:00Z`, now,
    fetcher: async () => { asked++; return new Response('Access Denied', { status: 403 }); } });
  assert.deepEqual(await access.check('https://refuses.test/ir'), { ok: false, status: 'refused', reason: 'robots-forbidden', httpStatus: 403, asked: true });
  await access.check('https://refuses.test/a.pdf');
  assert.equal(asked, 1, 'a host is asked once a run');
  const carried = siteAccess({ userAgent: 'X/1', saved: access.sites(), now: now + 86400000, fetcher: async () => { asked++; return new Response(''); } });
  assert.equal((await carried.check('https://refuses.test/ir')).asked, false, 'within the week nothing is requested');
  assert.equal(asked, 1);
  const recheck = siteAccess({ userAgent: 'X/1', saved: access.sites(), now: now + 8 * 86400000, fetcher: async () => { asked++; return new Response('', { status: 404 }); } });
  assert.deepEqual(await recheck.check('https://refuses.test/ir'), { ok: true }, 'after a week the robots file is asked again');
  const down = siteAccess({ userAgent: 'X/1', fetcher: async () => { throw Error('offline'); } });
  assert.equal((await down.check('https://down.test/a.pdf')).status, 'unknown', 'an unreachable robots file is not a refusal');
  // Good headers and then a body that fails mid-file: unknown, asked next run, and the walk goes on.
  const cut = siteAccess({ userAgent: 'X/1', fetcher: async () => ({ ok: true, status: 200, text: async () => { throw Error('reset'); } }) });
  assert.deepEqual(await cut.check('https://cut.test/a.pdf'), { ok: false, status: 'unknown', reason: 'robots-unreadable', asked: true },
    'a robots body that fails to arrive is an unknown answer, not a crash');
  // A path the robots file disallows is remembered for the week: the next run asks nothing for it.
  let rules = 0;
  const rulesFetch = async () => { rules++; return new Response('User-agent: *\nDisallow: /ir\n'); };
  const first = siteAccess({ userAgent: 'X/1', at: `${day}T07:00:00Z`, now, fetcher: rulesFetch });
  assert.equal((await first.check('https://rules.test/ir')).reason, 'robots-disallow');
  assert.equal(first.sites()['rules.test'].disallowed['/ir'], `${day}T07:00:00Z`, 'the disallowed path is saved with its date');
  const later = siteAccess({ userAgent: 'X/1', saved: first.sites(), now: now + 2 * 3600000, fetcher: rulesFetch });
  assert.deepEqual(await later.check('https://rules.test/ir'), { ok: false, status: 'refused', reason: 'robots-disallow', asked: false },
    'two hours later nothing is requested for that page');
  assert.equal(rules, 1, 'not even the robots file is asked again inside the week');
  const week = siteAccess({ userAgent: 'X/1', saved: first.sites(), now: now + 8 * 86400000, at: '2026-12-30T07:00:00Z',
    fetcher: async () => { rules++; return new Response('User-agent: *\nDisallow: /private\n'); } });
  assert.deepEqual(await week.check('https://rules.test/ir'), { ok: true }, 'after a week the rules are read again and a lifted rule is honoured');
  assert.equal(week.sites()['rules.test'].disallowed, undefined, 'a lifted disallow is forgotten');
}

// REFUSED, UNREADABLE, SCANNED AND PENDING DOCUMENTS through the real enrichment stage. Before
// 20 Dec 2026 every one of these was "pending" for ever and the delivery check could never pass.
{
  const scratch2 = mkdtempSync(join(tmpdir(), 'sattva-news-refusal-test-'));
  try {
    const dir = join(scratch2, 'company-news');
    const entity = { ...neco, queries: ['Datasel'], officialPages: ['https://open.test/ir', 'https://refuses.test/ir', 'https://rules.test/ir'], evidenceUrls: [] };
    const official = (url, entityId = entity.entityId) => ({ entityId, ticker: entity.ticker, title: url, date: null, url, discoverySource: 'official-ir' });
    commitCompanyNewsArchive({ dir, entities: [entity], articles: [official('https://refuses.test/old.pdf'),
      official('https://gone.test/left-the-book.pdf', 'isin:EXITED0001')] });
    writeJson(join(scratch2, 'news.json'), { byTicker: {}, capturedAt: `${day}T00:00:00Z`, empty: [entity.key] });
    writeJson(join(scratch2, 'market-news.json'), { articles: [] });
    const requests = [];
    const fetcher = async input => {
      const url = new URL(input); requests.push(url.href);
      if (url.hostname === 'refuses.test') return new Response('Access Denied', { status: 403 });
      if (url.pathname === '/robots.txt') return url.hostname === 'rules.test'
        ? new Response('User-agent: *\nDisallow: /ir\n') : new Response('', { status: 404 });
      if (url.pathname === '/ir') return new Response('<a href="/text.pdf">Text</a><a href="/scan.pdf">Scan</a><a href="/missing.pdf">Gone</a><a href="/later.pdf">Later</a>');
      if (url.pathname === '/missing.pdf') return new Response('', { status: 404 });
      if (url.pathname === '/later.pdf') return new Response('', { status: 503 });
      if (url.pathname.endsWith('.pdf')) return new Response(`%PDF-${url.pathname}`);
      return Response.json({ ok: true, country: 'ALL', articles: [] });
    };
    const options = { dataDir: scratch2, baseUrl: 'https://fixture.test', fetcher, now, gapMs: 0,
      extractPdf: buffer => buffer.toString().includes('/text.pdf') ? 'Date: 04.09.2026 '.padEnd(120, 'x') : '',
      ocrPdf: buffer => buffer.toString().includes('/scan.pdf') ? 'Scanned board letter '.padEnd(120, 'y') : null };
    const first = await enrichCompanyNews(options);
    assert.equal(requests.filter(u => u.startsWith('https://refuses.test/')).length, 1, 'a refusing site gets its robots file asked, nothing more');
    assert(!requests.includes('https://rules.test/ir'), 'a disallowed page is never requested');
    assert.equal(first.pagesFailed, 0); assert.equal(first.pagesRefused, 2);
    assert.deepEqual(first.refusedSites.map(site => [site.host, site.reason, site.documents]),
      [['refuses.test', 'robots-forbidden', 1], ['rules.test', 'robots-disallow', 0]]);
    assert.equal(first.documentsRefused, 1, 'the refusing site\'s documents are refused, named, not pending');
    assert.equal(first.documentsOffReview, 1, 'a document of a company no longer held is not owed');
    const rows = companyNewsArchiveRows(dir), body = url => rows.find(r => r.url === url && r.articleBody)?.articleBody;
    assert.equal(body('https://open.test/text.pdf').extraction, 'text-layer');
    assert.equal(body('https://open.test/scan.pdf').extraction, 'ocr', 'a scanned PDF is read with OCR');
    assert.match(body('https://open.test/scan.pdf').bounded, /OCR/);
    assert.equal(first.documentsUnreadable, 1); assert.equal(first.unreadableDocuments[0].reason, 'http-404');
    assert.equal(first.documentsPending, 1, 'only a document a later run can read stays pending (HTTP 503)');
    const state = readJson(join(dir, 'discovery.json'));
    assert.equal(state.documents['https://open.test/later.pdf'].status, 'retry');
    assert.equal(state.sites['refuses.test'].status, 'refused');
    // Without OCR a scanned document is still owed: it is pending, not unreadable.
    const noOcr = await enrichCompanyNews({ ...options, now: now + 3600000, ocrPdf: () => null,
      fetcher: async input => (new URL(input).pathname === '/later.pdf' ? new Response('%PDF-blank') : fetcher(input)), extractPdf: () => '' });
    assert.equal(readJson(join(dir, 'discovery.json')).documents['https://open.test/later.pdf'].reason, 'needs-ocr');
    assert.equal(noOcr.documentsPending, 1);
    // The refusal holds across runs without a request, and the publisher counts it the same way.
    const before = requests.filter(u => u.startsWith('https://refuses.test/')).length;
    await enrichCompanyNews({ ...options, now: now + 2 * 3600000 });
    assert.equal(requests.filter(u => u.startsWith('https://refuses.test/')).length, before, 'no request to a refusing site inside its week');
    const recount = officialCoverage({ entities: [entity], rows: companyNewsArchiveRows(dir), state: readJson(join(dir, 'discovery.json')) });
    assert.equal(recount.documentsRefused, 1); assert.equal(recount.pagesRefused, 2); assert.equal(recount.pagesFailed, 0);
    // A week later the site lets us in: the page reads, and its refusal is cleared in the saved
    // checkpoint AND after the publisher merges the new checkpoint over main's older one.
    const pageKey = `${entity.entityId}|https://refuses.test/ir`;
    const refusedPage = readJson(join(dir, 'discovery.json')).pages[pageKey];
    assert.equal(refusedPage.status, 'refused');
    await enrichCompanyNews({ ...options, now: now + 8 * 86400000,
      fetcher: async input => (new URL(input).hostname === 'refuses.test'
        ? (new URL(input).pathname === '/robots.txt' ? new Response('', { status: 404 }) : new Response('<p>No documents this week</p>'))
        : fetcher(input)) });
    const readPage = readJson(join(dir, 'discovery.json')).pages[pageKey];
    assert.equal(readPage.status, 'read', 'a page that now reads is filed as read');
    const merged = mergeQueryCheckpoint(refusedPage, readPage);
    assert.equal(merged.status, 'read', 'the publisher merge keeps the newer read, not the older refusal');
    assert.equal(merged.reason, null); assert.equal(merged.httpStatus, null);
    const after = officialCoverage({ entities: [entity], rows: companyNewsArchiveRows(dir), state: readJson(join(dir, 'discovery.json')) });
    assert.equal(after.pagesRefused, 1, 'only the page whose robots file still disallows it stays refused');
  } finally { rmSync(scratch2, { recursive: true, force: true }); }
}

// A query with a backlog of date partitions gets fifteen reads; a fresh one keeps five.
{
  const scratch3 = mkdtempSync(join(tmpdir(), 'sattva-news-backlog-test-'));
  try {
    const dir = join(scratch3, 'company-news');
    const entity = { ...neco, queries: ['Busy name'], officialPages: [], evidenceUrls: [] };
    commitCompanyNewsArchive({ dir, entities: [entity], articles: [] });
    writeJson(join(scratch3, 'news.json'), { byTicker: {}, capturedAt: `${day}T00:00:00Z`, empty: [entity.key] });
    writeJson(join(scratch3, 'market-news.json'), { articles: [] });
    const pending = Array.from({ length: 12 }, (_, i) => ({ from: `2026-08-${String(i + 10).padStart(2, '0')}`, to: `2026-08-${String(i + 10).padStart(2, '0')}`, reason: 'budget-deferred' }));
    writeJson(join(dir, 'discovery.json'), { queries: { [`${entity.entityId}|ALL|Busy name`]: { lastAttemptAt: `${day}T00:00:00Z`,
      lastSuccessAt: '2026-08-09T00:00:00Z', range: { from: '2026-08-10', to: day }, pending, error: 'incomplete-discovery' } }, pages: {}, documents: {} });
    let reads = 0;
    const result = await enrichCompanyNews({ dataDir: scratch3, baseUrl: 'https://fixture.test', now, gapMs: 0,
      fetcher: async () => { reads++; return Response.json({ ok: true, country: 'ALL', articles: [] }); } });
    assert.equal(reads, 13, 'the catch-up range and all twelve deferred days are read in one walk');
    assert.equal(result.staleOrIncompleteQueries, 0, 'the backlog clears');
  } finally { rmSync(scratch3, { recursive: true, force: true }); }
}
console.log('PASS portfolio discovery: customer regressions, tickerless cards, cautious relations, social exclusion, feed dedupe, global recovery, official IR, append-only failure retention, robots files, refusing sites, unreadable and scanned documents and query backlogs.');
