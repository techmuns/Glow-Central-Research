// verify-answer-framework.mjs — A7b runner: selection, resume, re-score, failure handling, bounds. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runFrameworkAnswers, selectDue } from './answer-framework.mjs';
import { FA_ANSWER_VERSION } from '../public/js/data/framework-answer-shared.js';

const fw = JSON.parse(readFileSync(new URL('../public/data/framework.json', import.meta.url)));
const criteria = fw.criteria, gate = fw.gate, keys = criteria.map((c) => c.key);
let pass = 0, fail = 0;
const ok = async (n, f) => { try { await f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };

const goodModel = async () => ({ data: { answers: keys.map((k) => ({ criterion: k, score: 2, rationale: 'strong', confidence: 'medium', citations: [{ kind: 'financials', label: 'fin' }] })), gate: { value: 'unknown', rationale: '', citations: [] } }, model: 'stub' });

const companies = [
  { key: 'AAA', ticker: 'AAA', name: 'Alpha' },
  { key: 'BBB', ticker: 'BBB', name: 'Beta' },
  { key: 'CCC', ticker: 'CCC', name: 'Gamma' },  // no fundamentals + no announcements -> no evidence
  { key: 'name:nt', name: 'NoTicker' },          // no ticker -> excluded
];
const fundByTicker = new Map([
  ['AAA', { ticker: 'AAA', roce: 20, opmPct: 25, screenerUrl: 'https://screener.in/company/AAA/' }],
  ['BBB', { ticker: 'BBB', roce: 12, opmPct: 15, screenerUrl: 'https://screener.in/company/BBB/' }],
]);
const ann = [{ ticker: 'AAA', title: 'Order win', date: '2026-11-10', publishedAt: '2026-11-10T05:00:00Z' }];
const T1 = Date.parse('2026-11-20T00:00:00Z');
let run1;

await ok('run 1 answers companies with evidence, skips no-evidence, excludes tickerless', async () => {
  run1 = await runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements: ann, prior: {}, modelCall: goodModel, now: T1, limit: 10 });
  assert.equal(run1.summary.answered, 2);
  assert.equal(run1.summary.skippedNoEvidence, 1);
  assert.ok(run1.store.companies.AAA && run1.store.companies.BBB);
  assert.ok(!run1.store.companies.CCC && !run1.store.companies['name:nt']);
  assert.equal(run1.store.companies.AAA.answers[keys[0]].score, 2);
  assert.equal(run1.store.companies.AAA.answerVersion, FA_ANSWER_VERSION);
  assert.ok(run1.store.companies.AAA.evidenceKinds.includes('financials'));
});
await ok('run 2 (resume) does not re-answer companies already done', async () => {
  const r2 = await runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements: ann, prior: run1.store, modelCall: goodModel, now: Date.parse('2026-11-21T00:00:00Z'), limit: 10 });
  assert.equal(r2.summary.answered, 0);
});
await ok('a NEW announcement after answeredAt re-scores that company only', async () => {
  const T3 = Date.parse('2026-11-25T00:00:00Z');
  const annNew = [...ann, { ticker: 'AAA', title: 'Big capex', date: '2026-11-24', publishedAt: '2026-11-24T05:00:00Z' }];
  const due = selectDue(companies.filter((c) => c.ticker), run1.store.companies, annNew, T3).map((c) => c.ticker);
  assert.ok(due.includes('AAA'), 'AAA re-scored on its new announcement');
  assert.ok(!due.includes('BBB'), 'BBB (no new announcement) is not re-scored');
  const r3 = await runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements: annNew, prior: run1.store, modelCall: goodModel, now: T3, limit: 10 });
  assert.equal(r3.summary.answered, 1);
});
await ok('a NEW concall after answeredAt re-scores that company, and concall is an evidence kind', async () => {
  const T4 = Date.parse('2026-11-26T00:00:00Z');
  const scans = [{ ticker: 'AAA', date: '2026-11-25', when: '2026-11-25T17:00:00+05:30', resultScore: 78, sentimentTier: 4, tags: ['▲ order book doubled', '● new plant commissioned'] }];
  const due = selectDue(companies.filter((c) => c.ticker), run1.store.companies, ann, T4, scans).map((c) => c.ticker);
  assert.ok(due.includes('AAA'), 'AAA re-scored on its new concall (no new announcement)');
  assert.ok(!due.includes('BBB'), 'BBB (no new evidence) is not re-scored');
  const r = await runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements: ann, concalls: scans, prior: run1.store, modelCall: goodModel, now: T4, limit: 10 });
  assert.equal(r.summary.answered, 1);
  assert.ok(r.store.companies.AAA.evidenceKinds.includes('concall'), 'the concall is recorded as an evidence kind for AAA');
});
await ok('a NEW broker report after answeredAt re-scores that company, and broker is an evidence kind', async () => {
  const T5 = Date.parse('2026-11-28T00:00:00Z');
  const brokers = [{ ticker: 'AAA', broker: 'Nuvama', kind: 'buy', upsidePct: 22, points: 'Thesis intact on order wins', publishedAt: '2026-11-27T06:00:00Z', url: 'https://t.me/x/1' }];
  const due = selectDue(companies.filter((c) => c.ticker), run1.store.companies, ann, T5, [], brokers).map((c) => c.ticker);
  assert.ok(due.includes('AAA'), 'AAA re-scored on its new broker report');
  assert.ok(!due.includes('BBB'), 'BBB (no new evidence) is not re-scored');
  const r = await runFrameworkAnswers({ criteria, gate, companies, fundByTicker, announcements: ann, brokers, prior: run1.store, modelCall: goodModel, now: T5, limit: 10 });
  assert.equal(r.summary.answered, 1);
  assert.ok(r.store.companies.AAA.evidenceKinds.includes('broker'), 'the broker report is recorded as an evidence kind for AAA');
});
await ok('a contract-violating model reply is counted failed, not stored', async () => {
  const badModel = async () => ({ data: { answers: [{ criterion: keys[0], score: 3, rationale: 'x', citations: [{ kind: 'financials', label: 'f' }] }], gate: null }, model: 'stub' });
  const r = await runFrameworkAnswers({ criteria, gate, companies: [companies[0]], fundByTicker, announcements: ann, prior: {}, modelCall: badModel, now: T1, limit: 10 });
  assert.equal(r.summary.failed, 1);
  assert.equal(r.summary.answered, 0);
  assert.ok(!r.store.companies.AAA);
});
await ok('limit bounds how many are answered per run', async () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ key: 'T' + i, ticker: 'T' + i, name: 'c' + i }));
  const fmap = new Map(many.map((c) => [c.ticker, { ticker: c.ticker, roce: 15, screenerUrl: 'https://s/' + c.ticker }]));
  const r = await runFrameworkAnswers({ criteria, gate, companies: many, fundByTicker: fmap, announcements: [], prior: {}, modelCall: goodModel, now: T1, limit: 3 });
  assert.equal(r.summary.answered, 3);
});

await ok('a stored con-call citation carries the exact call document it was read from', async () => {
  const concalls = [
    { ticker: 'AAA', date: '2026-11-05', ssUrl: 'as-aaa-nov.pdf', tags: ['capacity guided'] },
    { ticker: 'AAA', date: '2026-08-14', ssUrl: 'as-aaa-a.pdf', tags: ['first analysis'] },
    { ticker: 'AAA', date: '2026-08-14', ssUrl: 'as-aaa-b.pdf', tags: ['second analysis'] },
  ];
  const cites = (d) => [{ kind: 'concall', label: 'Earnings-call highlights', url: null, date: d }];
  const model = async () => ({ data: { answers: keys.map((k, i) => ({ criterion: k, score: 2, rationale: 'call', confidence: 'medium', citations: cites(i === 0 ? '2026-08-14' : '2026-11-05') })), gate: { value: 'unknown', rationale: '', citations: [] } }, model: 'stub' });
  const r = await runFrameworkAnswers({ criteria, gate, companies: [companies[0]], fundByTicker, announcements: [], concalls, prior: {}, modelCall: model, now: T1, limit: 1 });
  const a = r.store.companies.AAA.answers;
  assert.equal(a[keys[1]].citations[0].doc, 'as-aaa-nov.pdf', 'one document on the cited date -> its key is stored');
  assert.equal(a[keys[0]].citations[0].doc, undefined, 'two documents on the cited date -> no key, never a guess');
});
await ok('F4: within a rank the family\'s own holdings are answered first', async () => {
  const list = [{ key: 'AAA', ticker: 'AAA' }, { key: 'ZZZ', ticker: 'ZZZ', book: true }, { key: 'MMM', ticker: 'MMM' }];
  assert.deepEqual(selectDue(list, {}, [], T1).map((c) => c.ticker), ['ZZZ', 'AAA', 'MMM']);
});
console.log(`\nverify-answer-framework: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
