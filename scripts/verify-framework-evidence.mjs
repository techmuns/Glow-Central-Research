// verify-framework-evidence.mjs — A7b: per-company evidence assembly from committed/free sources. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { financialEvidence, announcementEvidence, concallEvidence, brokerEvidence, assembleEvidence } from './lib/framework-evidence.mjs';

const fund = JSON.parse(readFileSync(new URL('../public/data/funnel-fundamentals.json', import.meta.url)));
const arr = Array.isArray(fund) ? fund : fund.companies || fund.rows || Object.values(fund).find(Array.isArray);
const rec = arr.find((x) => x.ticker === 'RELIANCE') || arr.find((x) => x.roce != null);
let pass = 0, fail = 0;
const ok = (n, f) => { try { f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };

ok('financialEvidence summarises a real record with a Screener link', () => {
  const e = financialEvidence(rec);
  assert.equal(e.kind, 'financials');
  assert.ok(/ROCE/.test(e.text));
  assert.ok(e.url && e.url.includes('screener.in'));
});
ok('financialEvidence returns null for empty/absent records (no hollow item)', () => {
  assert.equal(financialEvidence(null), null);
  assert.equal(financialEvidence({ ticker: 'X', name: 'X' }), null);
});

const rows = [
  { ticker: 'ABC', title: 'Order win 500 cr', url: 'https://bse/x.pdf', date: '2026-11-10', publishedAt: '2026-11-10T05:00:00Z' },
  { ticker: 'ABC', title: 'Investor presentation', sourceUrls: ['https://bse/y.pdf'], date: '2026-11-20', publishedAt: '2026-11-20T05:00:00Z' },
  { ticker: 'XYZ', title: 'not ABC', url: 'https://bse/z.pdf', date: '2026-11-21', publishedAt: '2026-11-21T05:00:00Z' },
];
ok('announcementEvidence filters by ticker, newest first, right shape + link', () => {
  const e = announcementEvidence(rows, 'abc');
  assert.equal(e.length, 2);
  assert.equal(e[0].label, 'Investor presentation');
  assert.equal(e[0].kind, 'announcement');
  assert.equal(e[0].url, 'https://bse/y.pdf');
  assert.equal(e[1].url, 'https://bse/x.pdf');
});
ok('announcementEvidence bounds the count', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ ticker: 'ABC', title: 'a' + i, url: 'https://b/' + i, publishedAt: `2026-11-01T0${i % 9}:00:00Z` }));
  assert.equal(announcementEvidence(many, 'ABC', { limit: 25 }).length, 25);
});
const scans = [
  { ticker: 'ABC', date: '2026-08-09', when: '2026-08-09T17:00:00+05:30', resultScore: 80, sentimentTier: 4, tags: ['▲ capacity +2 MTPA guided', '● export order pipeline'] },
  { ticker: 'ABC', date: '2026-11-05', when: '2026-11-05T17:00:00+05:30', resultScore: 70, sentimentTier: 3, tags: ['▲ P&L turn to black guided', '▼ raw-material cost pressure'] },
  { ticker: 'ABC', date: '2026-05-10', tags: [] },         // no substance -> dropped
  { ticker: 'XYZ', date: '2026-11-01', tags: ['not abc'] },
];
ok('concallEvidence: by ticker, newest first, substance only, no provider score/marker/brand', () => {
  const e = concallEvidence(scans, 'abc');
  assert.equal(e.length, 2, 'two calls with substance; the empty one is dropped');
  assert.equal(e[0].date, '2026-11-05');                   // newest first
  assert.equal(e[0].kind, 'concall');
  assert.equal(e[0].url, null, 'no provider link (brand stays off)');
  assert.ok(/P&L turn to black/.test(e[0].text), 'the discussed point is the evidence');
  assert.ok(!/[▲▼●]/.test(e[0].text), 'the directional markers are stripped');
  assert.ok(!/\b(70|80)\b/.test(e[0].text + e[0].label), 'the provider score is never passed through');
});
const brokers = [
  { ticker: 'ABC', broker: 'Nuvama', kind: 'buy', upsidePct: 24, points: 'Order book visibility supports re-rating', publishedAt: '2026-11-18T06:00:00Z', url: 'https://t.me/researchreportss/111' },
  { ticker: 'ABC', broker: 'Geojit', kind: 'view', upsidePct: null, points: 'Capacity expansion on track', publishedAt: '2026-11-21T06:00:00Z', url: 'not-a-url' },
  { ticker: 'ABC', broker: 'X', kind: 'view', points: '', publishedAt: '2026-11-22T06:00:00Z' }, // no cited words -> dropped
  { ticker: 'XYZ', broker: 'Y', points: 'other co', publishedAt: '2026-11-23T06:00:00Z' },
];
ok('brokerEvidence: by ticker, newest first, cited words kept, attributed + safe link', () => {
  const e = brokerEvidence(brokers, 'abc');
  assert.equal(e.length, 2, 'two reports with cited words; the empty one is dropped');
  assert.equal(e[0].date, '2026-11-21');                     // newest first
  assert.equal(e[0].kind, 'broker');
  assert.ok(/Geojit/.test(e[0].label) && /Capacity expansion/.test(e[0].text), 'the broker and its cited words are the evidence');
  assert.equal(e[0].url, null, 'a non-http url is dropped');
  assert.equal(e[1].url, 'https://t.me/researchreportss/111', 'a public post link is kept');
  assert.ok(/\+24% stated upside/.test(e[1].text), 'a stated upside is attributed, not adopted');
});
ok('assembleEvidence combines financials + announcements + concalls + brokers, passes extra, drops bad', () => {
  const extra = [
    { kind: 'bogus', label: 'nope', text: 'x' },
    { kind: 'concall', label: 'empty', text: '' },
  ];
  const items = assembleEvidence({ ticker: 'ABC', fundamentals: rec, announcements: rows, concalls: scans, brokers, extra });
  const kinds = items.map((i) => i.kind);
  assert.ok(kinds.includes('financials') && kinds.includes('announcement') && kinds.includes('concall') && kinds.includes('broker'));
  assert.ok(!kinds.includes('bogus'));
  assert.equal(items.filter((i) => i.kind === 'concall').length, 2, 'both substantive calls are evidence');
  assert.equal(items.filter((i) => i.kind === 'broker').length, 2, 'both cited broker reports are evidence');
});

console.log(`\nverify-framework-evidence: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
