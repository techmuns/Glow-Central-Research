// verify-framework-evidence.mjs — A7b: per-company evidence assembly from committed/free sources. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { financialEvidence, announcementEvidence, concallEvidence, brokerEvidence, newsEvidence, assembleEvidence, attachCallDocuments } from './lib/framework-evidence.mjs';
import { renderEvidence } from '../public/js/data/framework-answer-shared.js';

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
  { ticker: 'ABC', date: '2026-08-09', when: '2026-08-09T17:00:00+05:30', resultScore: 80, sentimentTier: 4, ssUrl: 'as-aug.pdf', tags: ['▲ capacity +2 MTPA guided', '● export order pipeline'] },
  { ticker: 'ABC', date: '2026-11-05', when: '2026-11-05T17:00:00+05:30', resultScore: 70, sentimentTier: 3, ssUrl: 'as-nov.pdf', tags: ['▲ P&L turn to black guided', '▼ raw-material cost pressure'] },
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
  assert.equal(e[0].doc, 'as-nov.pdf', 'the call document key travels with the evidence (not as a link)');
  assert.ok(!renderEvidence(e).includes('as-nov'), 'the document key is never shown to the model');
});
ok('attachCallDocuments: a con-call citation gets its document key only when one document backs its date', () => {
  const evidence = [
    { kind: 'concall', date: '2026-11-05', doc: 'as-nov.pdf' },
    { kind: 'concall', date: '2026-08-14', doc: 'two-a.pdf' },
    { kind: 'concall', date: '2026-08-14', doc: 'two-b.pdf' },
    { kind: 'financials', date: null, doc: null },
  ];
  const v = {
    answers: {
      a: { citations: [{ kind: 'concall', label: 'Earnings-call highlights', date: '2026-11-05' }, { kind: 'financials', label: 'Screener fundamentals', date: null }] },
      b: { citations: [{ kind: 'concall', label: 'Earnings-call highlights', date: '2026-08-14' }] },
      c: { citations: [{ kind: 'concall', label: 'Earnings-call highlights', date: '2026-01-01' }] },
    },
    gate: { citations: [{ kind: 'concall', label: 'Earnings-call highlights', date: '2026-11-05' }] },
  };
  attachCallDocuments(v, evidence);
  assert.equal(v.answers.a.citations[0].doc, 'as-nov.pdf', 'one document on that date -> its key');
  assert.equal(v.answers.a.citations[1].doc, undefined, 'only con-call citations are stamped');
  assert.equal(v.answers.b.citations[0].doc, undefined, 'two documents on that date -> no key, never a guess');
  assert.equal(v.answers.c.citations[0].doc, undefined, 'a date the evidence never carried -> no key');
  assert.equal(v.gate.citations[0].doc, 'as-nov.pdf', 'the gate citations too');
});
ok('a deck-only call keys on its presentation, and any keyless same-date evidence blocks the stamp', () => {
  const deckOnly = concallEvidence([{ ticker: 'DEF', date: '2026-08-14', ssUrl: null, pptSsUrl: 'deck-aug.pdf', tags: ['deck point'] }], 'DEF');
  assert.equal(deckOnly[0].doc, 'deck-aug.pdf', 'the presentation is the document identity when there is no transcript');
  const evidence = [
    { kind: 'concall', date: '2026-08-14', doc: 'call-aug.pdf' },
    { kind: 'concall', date: '2026-08-14', doc: null },           // a same-date document we cannot name
  ];
  const v = { answers: { a: { citations: [{ kind: 'concall', label: 'Earnings-call highlights', date: '2026-08-14' }] } }, gate: null };
  attachCallDocuments(v, evidence);
  assert.equal(v.answers.a.citations[0].doc, undefined, 'a keyless same-date row could be the cited one, so no key is stamped');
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
const newsRows = [
  { ticker: 'ABC', title: 'ABC wins marquee defence contract from the Ministry of Defence', url: 'https://news/1', date: '2026-11-22', source: 'Mint', discoverySource: 'google-news' },
  { ticker: 'ABC', title: 'PDF', url: 'https://ir/x.pdf', date: '2026-11-25', discoverySource: 'official-ir' },      // generic doc title -> dropped
  { ticker: 'ABC', title: 'Press Release', url: 'https://ir/y.pdf', date: '2026-11-26' },                            // generic -> dropped
  { ticker: 'ABC', title: 'ABC Q2 profit jumps 40% on better margins', url: 'not-a-url', lastSeenAt: '2026-11-20T00:00:00Z' }, // non-http url, dated by lastSeenAt
  { ticker: 'XYZ', title: 'Some other company raises a large round', url: 'https://news/2', date: '2026-11-27' },    // wrong ticker
];
ok('newsEvidence: by ticker, newest first, generic doc titles dropped, safe link, the headline is the evidence', () => {
  const e = newsEvidence(newsRows, 'abc');
  assert.equal(e.length, 2, 'two real headlines; the PDF / Press Release doc-type titles and the other company are dropped');
  assert.equal(e[0].kind, 'news');
  assert.equal(e[0].date, '2026-11-22', 'newest dated headline first');
  assert.ok(/defence contract/.test(e[0].text) && /Mint/.test(e[0].text), 'the headline and its source are the evidence');
  assert.equal(e[0].url, 'https://news/1');
  assert.equal(e[1].url, null, 'a non-http url is dropped, never shown as a link');
  assert.equal(e[1].date, null, 'no publication date -> null, never faked from a seen-at time');
});
ok('assembleEvidence combines financials + announcements + concalls + brokers + news, passes extra, drops bad', () => {
  const extra = [
    { kind: 'bogus', label: 'nope', text: 'x' },
    { kind: 'concall', label: 'empty', text: '' },
  ];
  const items = assembleEvidence({ ticker: 'ABC', fundamentals: rec, announcements: rows, concalls: scans, brokers, news: newsRows, extra });
  const kinds = items.map((i) => i.kind);
  assert.ok(kinds.includes('financials') && kinds.includes('announcement') && kinds.includes('concall') && kinds.includes('broker') && kinds.includes('news'));
  assert.ok(!kinds.includes('bogus'));
  assert.equal(items.filter((i) => i.kind === 'concall').length, 2, 'both substantive calls are evidence');
  assert.equal(items.filter((i) => i.kind === 'broker').length, 2, 'both cited broker reports are evidence');
  assert.equal(items.filter((i) => i.kind === 'news').length, 2, 'both real headlines are evidence');
});

console.log(`\nverify-framework-evidence: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
