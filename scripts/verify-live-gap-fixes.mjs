#!/usr/bin/env node
// GLOW-OWNED. Small gaps found on the live dashboard (7 Dec 2026), held fixed offline:
//  - All Alerts' source chips print each feed's as-of time; the Earnings chip once printed "Source as of
//    1796645580542". asOfText gives a readable IST date-time, a bare date a date, a label its own words.
//  - Private Market's Business models filter listed one mix up to a dozen times ("B2B-B2C", "B2C/B2B"…);
//    businessModelsOf reads the models a source names, once each, B2B2C kept whole.
//  - NSE's feed began linking attachments under nsearchives.nseindia.in (7 Dec 2026, ~14:54 UTC), which
//    every allow-list refused, so AI Read and the brief's source reading failed on each new NSE filing.
//    canonicalNseUrl maps that spelling onto the .com host (same bytes), and nothing wider.
import assert from 'node:assert/strict';

const { asOfText } = await import('../public/js/tabs/daily-alerts.js');
const { businessModelsOf } = await import('../public/js/tabs/private-market-news.js');
const { canonicalNseUrl, readableFilingUrl } = await import('../public/js/data/nse-xbrl-shared.js');
const { announcementDocumentIdentity } = await import('../public/js/data/announcements-shared.js');
const { contentUrl } = await import('../worker/newsletter-content.mjs');
const { mergeFilings } = await import('../public/js/data/nse-history-shared.js');
const { parseAnnouncements } = await import('../worker/nse-ann.mjs');
let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log(`✓ ${name}`); };

ok('epoch milliseconds read as an IST date and time, never a raw number', () => {
  const s = asOfText(1796645580542);
  assert.equal(s, '07 Dec 2026, 05:43 pm IST');
  assert.ok(!/\d{13}/.test(s));
});
ok('an ISO timestamp reads in IST whatever the reader\'s own zone', () => assert.equal(asOfText('2026-12-07T04:00:00Z'), '07 Dec 2026, 09:30 am IST'));
ok('a bare date stays a date, with no invented clock', () => assert.equal(asOfText('2026-12-07'), '07 Dec 2026'));
ok('anything else is printed as the source wrote it', () => assert.equal(asOfText('Q2 FY27'), 'Q2 FY27'));
ok('one business model is one filter choice however the source spells the mix', () => {
  for (const v of ['B2B-B2C', 'B2B, B2C', 'B2C/B2B', 'B2B – B2C', 'B2C-B2B', 'B2B B2C']) assert.deepEqual(businessModelsOf(v), ['B2B', 'B2C'], v);
  assert.deepEqual(businessModelsOf('B2B2C, B2G'), ['B2B2C', 'B2G']); // B2B2C is its own model, not B2B + B2C
  assert.deepEqual(businessModelsOf('–'), []);                        // a dash is no model
});
ok('an NSE .in attachment maps to the .com host every allow-list names', () => {
  assert.equal(canonicalNseUrl('https://nsearchives.nseindia.in/corporate/VATECH_07122026201532_SEI_Jupiter.pdf'),
    'https://nsearchives.nseindia.com/corporate/VATECH_07122026201532_SEI_Jupiter.pdf');
  assert.equal(canonicalNseUrl('https://archives.nseindia.in/content/x.pdf'), 'https://archives.nseindia.com/content/x.pdf');
});
ok('nothing else is widened: other hosts, http, credentials and ports come back unchanged', () => {
  for (const v of ['https://evil.nseindia.in/corporate/a.pdf', 'https://nsearchives.nseindia.in.evil.com/a.pdf',
    'http://nsearchives.nseindia.in/a.pdf', 'https://u:p@nsearchives.nseindia.in/a.pdf', 'https://nsearchives.nseindia.in:8443/a.pdf',
    'https://www.bseindia.com/a.pdf', 'not a url', '', null]) assert.equal(canonicalNseUrl(v), v, String(v));
  assert.equal(contentUrl(canonicalNseUrl('https://evil.nseindia.in/corporate/a.pdf'), 'filing'), null);
});
ok('the shared document reader, unchanged, accepts the mapped .com copy of a new .in filing', () => {
  assert.equal(contentUrl('https://nsearchives.nseindia.in/corporate/ENDURANCE_x.pdf', 'filing'), null); // the locked host list
  assert.equal(contentUrl(canonicalNseUrl('https://nsearchives.nseindia.in/corporate/ENDURANCE_x.pdf'), 'filing'),
    'https://nsearchives.nseindia.com/corporate/ENDURANCE_x.pdf');
});
ok('retained .in rows are stored under .com and merge with a later .com capture', () => {
  const rows = mergeFilings(
    [{ company: 'Endurance Technologies Limited', url: 'https://nsearchives.nseindia.in/corporate/E_1.pdf', publishedAt: '2026-12-07T14:50:21Z', observedAt: '2026-12-07T14:54:00Z' }],
    [{ company: 'Endurance Technologies Limited', url: 'https://nsearchives.nseindia.com/corporate/E_1.pdf', publishedAt: '2026-12-07T14:50:21Z', observedAt: '2026-12-07T15:54:00Z', ticker: 'ENDURANCE' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].url, 'https://nsearchives.nseindia.com/corporate/E_1.pdf');
  assert.equal(rows[0].ticker, 'ENDURANCE');
});
ok('one document keeps one identity whichever host spelling a row carries', () => assert.equal(
  announcementDocumentIdentity('https://nsearchives.nseindia.in/corporate/A_1.pdf'),
  announcementDocumentIdentity('https://nsearchives.nseindia.com/corporate/A_1.pdf')));
ok('an .in XBRL filing still opens the readable view, on the .com source', () => assert.equal(
  readableFilingUrl('https://nsearchives.nseindia.in/corporate/xbrl/REG30_1_WebXMLFile_1.xml'),
  `/filing?src=${encodeURIComponent('https://nsearchives.nseindia.com/corporate/xbrl/REG30_1_WebXMLFile_1.xml')}&view=2`));
ok('new NSE captures store the .com spelling at the source', () => {
  const [row] = parseAnnouncements('<rss><item><title>VA Tech Wabag Limited</title><link>https://nsearchives.nseindia.in/corporate/VATECH_1.pdf</link><description>Press Release</description><pubDate>07-Dec-2026 20:15:32</pubDate></item></rss>');
  assert.equal(row.url, 'https://nsearchives.nseindia.com/corporate/VATECH_1.pdf');
});
console.log(`verify-live-gap-fixes: ${passed} passed`);
