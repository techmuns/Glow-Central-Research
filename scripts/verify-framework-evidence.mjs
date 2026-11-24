// verify-framework-evidence.mjs — A7b: per-company evidence assembly from committed/free sources. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { financialEvidence, announcementEvidence, assembleEvidence } from './lib/framework-evidence.mjs';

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
ok('assembleEvidence combines financials + announcements, passes validated extra, drops bad extra', () => {
  const extra = [
    { kind: 'concall', label: 'Q2 FY27 concall', url: null, date: '2026-10-20', text: 'management cited switching costs' },
    { kind: 'broker', label: 'Nuvama', text: '20% upside' },
    { kind: 'bogus', label: 'nope', text: 'x' },
    { kind: 'concall', label: 'empty', text: '' },
  ];
  const items = assembleEvidence({ ticker: 'ABC', fundamentals: rec, announcements: rows, extra });
  const kinds = items.map((i) => i.kind);
  assert.ok(kinds.includes('financials') && kinds.includes('announcement') && kinds.includes('concall') && kinds.includes('broker'));
  assert.ok(!kinds.includes('bogus'));
  assert.equal(items.filter((i) => i.kind === 'concall').length, 1);
});

console.log(`\nverify-framework-evidence: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
