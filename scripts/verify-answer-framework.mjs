// verify-answer-framework.mjs — A7b runner: selection, resume, re-score, failure handling, bounds. Offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runFrameworkAnswers, selectDue, bandTier, pickBatch, storeAnswerRecord, foldStoreAnswers } from './answer-framework.mjs';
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
await ok('bands: ₹5,000–50,000 Cr first, then larger, then ₹1,000–5,000 Cr, then the rest', async () => {
  assert.deepEqual([12000, 5000, 50000, 62553, 3000, 400, null].map(bandTier), [2, 2, 2, 3, 4, 5, 5]);
  const list = [{ key: 'S', ticker: 'S', tier: 4 }, { key: 'L', ticker: 'L', tier: 3 }, { key: 'M', ticker: 'M', tier: 2 }, { key: 'B', ticker: 'B', tier: 0, book: true }];
  assert.deepEqual(selectDue(list, {}, [], T1).map((c) => c.ticker), ['B', 'M', 'L', 'S']);
});
await ok('in the top tier, holdings go before the client\'s non-held companies (production gives both tier 0)', async () => {
  const list = [{ key: 'AAA', ticker: 'AAA', tier: 0 }, { key: 'ZZZ', ticker: 'ZZZ', tier: 0, book: true }, { key: 'BBB', ticker: 'BBB', tier: 0 }, { key: 'YYY', ticker: 'YYY', tier: 0, book: true }];
  assert.deepEqual(selectDue(list, {}, [], T1).map((c) => c.ticker), ['YYY', 'ZZZ', 'AAA', 'BBB']);
});
await ok('a batch keeps a third for news-driven re-scores, so the band fill cannot starve them (and vice versa)', async () => {
  const ranked = [
    ...['B1'].map((t) => ({ c: { ticker: t, tier: 0 }, r: 0 })),
    ...['N1', 'N2', 'N3', 'N4', 'N5'].map((t) => ({ c: { ticker: t, tier: 2 }, r: 1 })),
    ...['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'].map((t) => ({ c: { ticker: t, tier: 2 }, r: 0 })),
  ];
  assert.deepEqual(pickBatch(ranked, 6).map((c) => c.ticker), ['B1', 'N1', 'N2', 'F1', 'F2', 'F3']);
  assert.deepEqual(pickBatch(ranked.filter((x) => x.r === 1), 6).map((c) => c.ticker), ['N1', 'N2', 'N3', 'N4', 'N5'], 'no band left: the rest of the run re-scores');
});
await ok('an on-demand answer joins the file only when newer, and only as a valid answer', async () => {
  const CITE = { kind: 'announcement', label: 'Q2 results filing', url: 'https://www.bseindia.com/x.pdf', date: '2026-11-12' };
  const good = { name: 'Jindal Stainless', answeredAt: '2026-12-16T08:13:35.404Z', model: 'claude-sonnet-5', answerVersion: FA_ANSWER_VERSION,
    answers: Object.fromEntries(keys.map((k) => [k, { score: 1, rationale: 'read', citations: [CITE] }])), gate: { value: 'unknown' } };
  const rec = storeAnswerRecord('JSL', good, criteria);
  assert.equal(rec.from, 'on-demand'); assert.equal(rec.ticker, 'JSL'); assert.equal(Object.keys(rec.answers).length, keys.length);
  assert.equal(storeAnswerRecord('JSL', { ...good, answers: Object.fromEntries(keys.map((k) => [k, { score: null }])) }, criteria), null, 'nothing scored -> not an answer');
  assert.equal(storeAnswerRecord('JSL', { ...good, answeredAt: 'soon' }, criteria), null, 'no date -> not an answer');
  const gateOnly = storeAnswerRecord('JSL', { ...good, answers: Object.fromEntries(keys.map((k) => [k, { score: null }])), gate: { value: 'fail', rationale: 'pledge', citations: [CITE] } }, criteria);
  assert.equal(gateOnly?.gate?.value, 'fail', 'a gate-only answer (a cited pass/fail) is kept');
  assert.equal(storeAnswerRecord('JSL', { ...good, answers: Object.fromEntries(keys.map((k) => [k, { score: null }])), gate: { value: 'unknown' } }, criteria), null, 'an unknown gate alone is not an answer');
  const bare = Object.fromEntries(keys.map((k, i) => [k, i ? { score: null } : { score: 2 }]));
  assert.equal(storeAnswerRecord('JSL', { ...good, answers: bare, gate: null }, criteria), null, 'a score with no rationale or citation is not imported as an AI score');
  assert.equal(storeAnswerRecord('JSL', { ...good, answers: Object.fromEntries(keys.map((k, i) => [k, i ? { score: null } : { ...good.answers[keys[0]], score: 3 }])), gate: null }, criteria), null, 'a score outside 0–2 is not imported');
  assert.equal(storeAnswerRecord('JSL', { ...good, answers: Object.fromEntries(keys.map((k) => [k, { score: null }])), gate: { value: 'pass', rationale: 'clean audit' } }, criteria), null, 'an uncited pass gate alone is not an answer');
  const prior = { companies: { OLD: { answeredAt: '2026-12-01T00:00:00Z' }, KEEP: { answeredAt: '2026-12-20T00:00:00Z' } } };
  const store = { OLD: { ...good, answeredAt: '2026-12-10T00:00:00Z' }, KEEP: { ...good, answeredAt: '2026-12-10T00:00:00Z' }, NEW: good, BAD: { answeredAt: '2026-12-10T00:00:00Z' } };
  const fetchImpl = async (u) => {
    const q = new URL(u).searchParams;
    const body = q.get('list') ? { ok: true, answers: Object.entries(store).map(([t, a]) => ({ ticker: t, answeredAt: a.answeredAt })) } : { ok: true, answer: store[q.get('ticker')] };
    return { ok: true, json: async () => body };
  };
  const res = await foldStoreAnswers(prior, { origin: 'https://example.test', fetchImpl, criteria });
  assert.deepEqual(res, { listed: 4, added: 2, skipped: 1, failed: 1 });
  assert.equal(prior.companies.OLD.answeredAt, '2026-12-10T00:00:00Z', 'a newer store answer replaces an older batch one');
  assert.equal(prior.companies.KEEP.answeredAt, '2026-12-20T00:00:00Z', 'a newer batch answer is kept');
  assert.ok(prior.companies.NEW && !prior.companies.BAD);
});
await ok('past the time budget no new company is started, and progress is saved every 20 answers', async () => {
  let t = 0; const clock = () => t;
  const model = async () => { t += 10; return goodModel(); };
  const r = await runFrameworkAnswers({ criteria, gate, companies: companies.slice(0, 2), fundByTicker, announcements: ann, prior: {}, modelCall: model, now: T1, limit: 10, deadline: 5, clock });
  assert.equal(r.summary.answered, 1); assert.equal(r.summary.stoppedEarly, 1);
  const many = Array.from({ length: 41 }, (_, i) => ({ key: `C${i}`, ticker: `C${i}`, name: `C${i}` }));
  const fund = new Map(many.map((c) => [c.ticker, { ticker: c.ticker, roce: 20, screenerUrl: 'https://screener.in/x/' }]));
  const saves = [];
  await runFrameworkAnswers({ criteria, gate, companies: many, fundByTicker: fund, announcements: [], prior: {}, modelCall: goodModel, now: T1, limit: 41, checkpoint: (s) => saves.push(Object.keys(s.companies).length) });
  assert.deepEqual(saves, [20, 40]);
});
console.log(`\nverify-answer-framework: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
