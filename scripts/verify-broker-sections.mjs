#!/usr/bin/env node
// verify-broker-sections.mjs — client call (10 Dec 2026), offline. A multi-company broker PDF (a morning
// note, a sector review) is filed under the right company or not at all, and the Telegram archive keeps
// the PDF figures the collector read (it used to drop them while packing, so the broker table never got one).
import assert from 'node:assert/strict';
import { perCompanyFigures, nameTokens } from './lib/broker-sections.mjs';
import { cleanBrokerFigures, validateTelegramCapture, BROKER_FIGURES_KEEP_DAYS } from '../public/js/data/telegram-shared.js';

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  PASS  ${name}`); };

const TICKERS = { 'siemens': 'SIEMENS', 'siemens energy india': 'ENRIN', 'indegene': 'INDGN', 'data patterns': 'DATAPATTNS',
  'data pattern india': 'DATAPATTNS', 'bharat electronics': 'BEL', 'zen technologies': 'ZENTEC' };
const resolve = (n) => ({ ticker: TICKERS[nameTokens(n).join(' ')] || null });

const reports = [
  { named: 'Siemens' }, { named: 'Indegene' }, { named: 'Bharat Electronics', rating: 'BUY' },
  { named: 'Data Patterns', rating: 'NEUTRAL' }, { named: 'Zen Technologies', rating: 'NEUTRAL' }, { named: 'Siemens Energy India' },
];
const figures = {
  sections: [
    { head: '26 November 2026 Results Update | Sector: Capital Goods Siemens Estimate change', target: 3250, upsidePct: 4, rating: 'NEUTRAL', revGrowth: 'Revenue growth of 9%' },
    { head: 'Sector: Healthcare Indegene', target: 640, upsidePct: 23, rating: 'BUY' },
    { head: 'Results Update Siemens Energy India Beat across all metrics', target: 3400, upsidePct: 12, rating: 'BUY' },
  ],
  rows: [
    { name: 'Bharat Electronics', rating: 'BUY', cmp: 410, target: 490, upsidePct: 20 },
    { name: 'Data Pattern India', rating: 'NEUTRAL', cmp: 2890, target: 3100, upsidePct: 7 },
    { name: 'Zen Technologies', rating: 'NEUTRAL', cmp: 1500, target: 1600, upsidePct: 7 },
    { name: 'Zen Technologies', rating: 'NEUTRAL', cmp: 1500, target: 1700, upsidePct: 13 },
  ],
};
const got = perCompanyFigures(reports, figures, resolve);

ok('a company\'s own page is filed under it', () => assert.deepEqual(
  [got.get(0)?.from, got.get(0)?.target, got.get(0)?.revGrowth], ['pdf-page', 3250, 'Revenue growth of 9%']));
ok('the longer name wins: "Siemens Energy India" is not filed under "Siemens"', () => {
  assert.equal(got.get(5)?.target, 3400);
  assert.equal(got.get(0)?.target, 3250);
});
ok('a sector-table row is matched by the resolved symbol, not the spelling', () => assert.equal(got.get(3)?.target, 3100));
ok('a table row carries no revenue growth or EPS it did not print', () => assert.equal(got.get(3)?.revGrowth, null));
ok('two rows that disagree on the target give that company neither', () => assert.equal(got.has(4), false));
ok('a page that names two of the post\'s companies equally is not filed', () => {
  const tie = perCompanyFigures([{ named: 'Alpha' }, { named: 'Beta' }], { sections: [{ head: 'Alpha and Beta', target: 10 }] });
  assert.equal(tie.size, 0);
});
ok('a page naming no company of the post is ignored', () => {
  assert.equal(perCompanyFigures([{ named: 'Alpha' }], { sections: [{ head: 'Market outlook', target: 10 }] }).size, 0);
});
ok('a heading naming a group company ("Siemens Energy India") is not filed under "Siemens" when that report is absent', () => {
  const only = perCompanyFigures([{ named: 'Siemens' }], { sections: [{ head: 'Results Update Siemens Energy India Beat', target: 3400 }] }, resolve);
  assert.equal(only.size, 0);
});
ok('a longer heading that resolves to a different company is refused too', () => {
  const r2 = (n) => ({ ticker: { alpha: 'ALPHA', 'alpha pharma': 'ALPHAPH' }[nameTokens(n).join(' ')] || null });
  const got2 = perCompanyFigures([{ named: 'Alpha' }], { sections: [{ head: 'Alpha Pharma Q3 results', target: 10 }] }, r2);
  assert.equal(got2.size, 0);
  const plain = perCompanyFigures([{ named: 'Alpha' }], { sections: [{ head: 'Alpha Q3 results', target: 10 }] }, r2);
  assert.equal(plain.get(0)?.target, 10);
});
ok('two rows with the same target but different ratings give that company neither', () => {
  const r = perCompanyFigures([{ named: 'Zen Technologies' }], { rows: [
    { name: 'Zen Technologies', rating: 'HOLD', cmp: 100, target: 120, upsidePct: 20 },
    { name: 'Zen Technologies', rating: 'BUY', cmp: 100, target: 120, upsidePct: 20 }] }, resolve);
  assert.equal(r.has(0), false);
});
ok('a heading that names two unrelated companies of the post is filed under neither', () => {
  const r = perCompanyFigures([{ named: 'Siemens' }, { named: 'Bharat Electronics' }],
    { sections: [{ head: 'Siemens vs Bharat Electronics | Sector comparison', target: 500, rating: 'BUY' }] }, resolve);
  assert.equal(r.size, 0);
});
ok('no figures, no match', () => assert.equal(perCompanyFigures(reports, null).size, 0));

const now = Date.parse('2026-12-16T00:00:00Z');
ok('the archive keeps the PDF figures of a recent post', () => {
  const f = cleanBrokerFigures({ target: 3100, rating: 'Neutral', figuresVersion: 5, rows: [{ name: 'Data Patterns', target: 3100, cmp: 2890, upsidePct: 7 }],
    sections: [{ head: 'Indegene', target: 640 }], junk: 'dropped' }, '2026-12-10T00:00:00Z', now);
  assert.deepEqual(f, { target: 3100, rating: 'NEUTRAL', figuresVersion: 5,
    sections: [{ head: 'Indegene', target: 640 }], rows: [{ name: 'Data Patterns', cmp: 2890, target: 3100, upsidePct: 7 }] });
});
ok(`figures older than ${BROKER_FIGURES_KEEP_DAYS} days are not kept`, () => assert.equal(cleanBrokerFigures({ target: 1 }, '2026-09-01T00:00:00Z', now), undefined));
ok('the "too large to read" marker survives, so the PDF is not downloaded again', () => assert.deepEqual(cleanBrokerFigures({}, '2026-12-10T00:00:00Z', now), {}));
ok('a made-up rating word is dropped', () => assert.equal(cleanBrokerFigures({ rating: 'MOONSHOT' }, '2026-12-10T00:00:00Z', now).rating, undefined));
ok('packing the archive no longer throws the figures away', () => {
  const capture = {
    schemaVersion: 2, channel: 'researchreportss', route: 'mtproto', capturedAt: '2026-12-15T00:00:00Z', lastCheckedAt: '2026-12-15T00:00:00Z',
    lastRun: { at: '2026-12-15T00:00:00Z', status: 'ok' },
    posts: [{ id: 2, text: 'x', publishedAt: '2026-12-14T00:00:00Z', mediaType: 'document', attachments: [{ type: 'document', name: 'a.pdf' }], brokerFigures: { target: 5, figuresVersion: 5 } },
      { id: 1, text: 'y', publishedAt: '2026-12-14T00:00:00Z' }],
  };
  const out = validateTelegramCapture(capture, now);
  assert.deepEqual(out.posts.find((p) => p.id === 2).brokerFigures, { target: 5, figuresVersion: 5 });
  assert.equal('brokerFigures' in out.posts.find((p) => p.id === 1), false);
});

console.log(`\nverify-broker-sections: ${passed} passed, 0 failed`);
