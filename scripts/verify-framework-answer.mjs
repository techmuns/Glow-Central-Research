// verify-framework-answer.mjs — A7b: the AI-answer CONTRACT for the Framework. Offline, no network/LLM.
// Proves the schema matches the real framework.json questions, the honesty validators hold (null never 0,
// a scored answer needs a rationale + a citation, bad shapes are refused) and the three-layer merge
// (typed > ai > proxy) picks the right effective score.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildResponseSchema, validateAnswers, effectiveAnswer, effectiveTotal,
  QUESTION_EVIDENCE, EVIDENCE_KINDS, buildUserPrompt, renderEvidence, FA_RATIONALE_MAX, SYSTEM_PROMPT,
} from '../public/js/data/framework-answer-shared.js';

const fw = JSON.parse(readFileSync(new URL('../public/data/framework.json', import.meta.url)));
const criteria = fw.criteria;
const keys = criteria.map((c) => c.key);
let pass = 0, fail = 0;
const ok = (n, f) => { try { f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };
const goodCit = { kind: 'announcement', label: 'Order win 12 Nov', url: 'https://bse.example/x.pdf', date: '2026-11-12' };

ok('schema enumerates exactly the framework criteria, score allows 0/1/2/null', () => {
  const s = buildResponseSchema(criteria);
  assert.deepEqual([...s.properties.answers.items.properties.criterion.enum].sort(), [...keys].sort());
  assert.deepEqual(s.properties.answers.items.properties.score.enum, [0, 1, 2, null]);
});
ok('every criterion maps to known evidence kinds', () => {
  for (const k of keys) {
    assert.ok(Array.isArray(QUESTION_EVIDENCE[k]) && QUESTION_EVIDENCE[k].length, `no evidence map for ${k}`);
    for (const kind of QUESTION_EVIDENCE[k]) assert.ok(EVIDENCE_KINDS.includes(kind), `bad kind ${kind}`);
  }
});
ok('a valid answer normalizes and keeps its citation', () => {
  const raw = { answers: keys.map((k) => ({ criterion: k, score: 2, rationale: 'niche with switching costs', confidence: 'medium', citations: [goodCit] })), gate: { value: 'unknown', rationale: '', citations: [] } };
  const v = validateAnswers(raw, criteria);
  assert.equal(Object.keys(v.answers).length, keys.length);
  assert.equal(v.answers[keys[0]].score, 2);
  assert.equal(v.answers[keys[0]].citations[0].kind, 'announcement');
  assert.equal(v.gate.value, 'unknown');
});
ok('a null score stays null (never coerced to 0) and needs no rationale/citation', () => {
  const v = validateAnswers({ answers: [{ criterion: keys[1], score: null, rationale: '', citations: [] }], gate: null }, criteria);
  assert.equal(v.answers[keys[1]].score, null);
});
ok('a non-null score WITHOUT a rationale is refused', () =>
  assert.throws(() => validateAnswers({ answers: [{ criterion: keys[0], score: 1, rationale: '', citations: [goodCit] }] }, criteria), /rationale/));
ok('a non-null score WITHOUT a citation is refused', () =>
  assert.throws(() => validateAnswers({ answers: [{ criterion: keys[0], score: 1, rationale: 'x', citations: [] }] }, criteria), /citation/));
ok('a score outside 0/1/2 is refused', () =>
  assert.throws(() => validateAnswers({ answers: [{ criterion: keys[0], score: 3, rationale: 'x', citations: [goodCit] }] }, criteria), /Invalid framework score/));
ok('an unknown criterion is skipped, not misfiled', () =>
  assert.equal(Object.keys(validateAnswers({ answers: [{ criterion: 'not-a-key', score: 2, rationale: 'x', citations: [goodCit] }] }, criteria).answers).length, 0));
ok('a citation with a non-http url is refused', () =>
  assert.throws(() => validateAnswers({ answers: [{ criterion: keys[0], score: 1, rationale: 'x', citations: [{ kind: 'concall', label: 'q2', url: 'ftp://x' }] }] }, criteria), /http/));
ok('a citation without a label is refused', () =>
  assert.throws(() => validateAnswers({ answers: [{ criterion: keys[0], score: 1, rationale: 'x', citations: [{ kind: 'concall', label: '' }] }] }, criteria), /label/));
ok('a pass/fail gate without a citation is refused; unknown without one is OK', () => {
  assert.throws(() => validateAnswers({ answers: [], gate: { value: 'fail', rationale: 'pledge', citations: [] } }, criteria), /gate needs a citation/);
  assert.equal(validateAnswers({ answers: [], gate: { value: 'unknown', rationale: '', citations: [] } }, criteria).gate.value, 'unknown');
});

// LENIENT mode (the user-facing on-demand "Regenerate with AI" route): a mostly-good model reply is
// salvaged rather than discarded, so one imperfect field can't fail the whole generation (the bug behind
// the live "bad-answer"). The honesty invariant still holds — an uncited/unsupported score becomes null.
ok('lenient: an uncited scored answer becomes null, the valid one is kept, nothing throws', () => {
  const v = validateAnswers({ answers: [
    { criterion: keys[0], score: 2, rationale: 'specific, cited', confidence: 'high', citations: [goodCit] },
    { criterion: keys[1], score: 1, rationale: 'scored but forgot to cite', citations: [] },
  ], gate: null }, criteria, { lenient: true });
  assert.equal(v.answers[keys[0]].score, 2, 'the good one stands');
  assert.equal(v.answers[keys[1]].score, null, 'uncited score -> null');
  assert.deepEqual(v.answers[keys[1]].citations, []);
});
ok('lenient: a non-http citation url is kept as a named source with the link dropped', () => {
  const v = validateAnswers({ answers: [{ criterion: keys[0], score: 1, rationale: 'x', citations: [{ kind: 'concall', label: 'Q2 call', url: 'Screener' }] }] }, criteria, { lenient: true });
  assert.equal(v.answers[keys[0]].score, 1, 'salvaged, not dropped');
  assert.equal(v.answers[keys[0]].citations[0].label, 'Q2 call');
  assert.equal(v.answers[keys[0]].citations[0].url, null);
});
ok('lenient: a citation with no label is dropped; a scored answer left with none becomes null', () =>
  assert.equal(validateAnswers({ answers: [{ criterion: keys[0], score: 2, rationale: 'x', citations: [{ kind: 'concall', label: '' }] }] }, criteria, { lenient: true }).answers[keys[0]].score, null));
ok('lenient: a pass/fail gate without a citation degrades to unknown, never throws', () =>
  assert.equal(validateAnswers({ answers: [], gate: { value: 'fail', rationale: 'pledge', citations: [] } }, criteria, { lenient: true }).gate.value, 'unknown'));
ok('lenient: a fully valid reply validates identically to strict', () => {
  const raw = { answers: keys.map((k) => ({ criterion: k, score: 2, rationale: 'niche with switching costs', confidence: 'medium', citations: [goodCit] })), gate: { value: 'unknown', rationale: '', citations: [] } };
  assert.deepEqual(validateAnswers(raw, criteria, { lenient: true }), validateAnswers(raw, criteria));
});
ok('a long rationale is bounded', () => {
  const v = validateAnswers({ answers: [{ criterion: keys[0], score: 1, rationale: 'x'.repeat(FA_RATIONALE_MAX + 200), citations: [goodCit] }] }, criteria);
  assert.ok(v.answers[keys[0]].rationale.length <= FA_RATIONALE_MAX);
});
ok('effectiveAnswer: typed > ai > proxy', () => {
  assert.equal(effectiveAnswer({ typed: { score: 2, why: 'desk' }, ai: { score: 0 }, proxy: { score: 1 } }).source, 'typed');
  assert.equal(effectiveAnswer({ ai: { score: 1, rationale: 'r', citations: [goodCit] }, proxy: { score: 2 } }).source, 'ai');
  assert.equal(effectiveAnswer({ proxy: { score: 2, basis: 'ROCE' } }).source, 'proxy');
});
ok('effectiveAnswer: nothing scored -> null, never 0', () => {
  const e = effectiveAnswer({ typed: null, ai: { score: null }, proxy: null });
  assert.equal(e.score, null); assert.equal(e.source, null);
});
ok('a typed 0 wins over an ai 2 (an explicit desk judgement beats the AI)', () => {
  const e = effectiveAnswer({ typed: { score: 0 }, ai: { score: 2, rationale: 'r', citations: [goodCit] } });
  assert.equal(e.source, 'typed'); assert.equal(e.score, 0);
});
ok('effectiveTotal counts answered only; denominator is answered×2', () => {
  const eff = { [keys[0]]: { score: 2 }, [keys[1]]: { score: 1 }, [keys[2]]: { score: null } };
  const t = effectiveTotal(eff, criteria);
  assert.equal(t.points, 3); assert.equal(t.answered, 2); assert.equal(t.max, 4); assert.equal(t.ofCriteria, criteria.length);
});
ok('the user prompt carries every question + the evidence; empty evidence does not crash', () => {
  const ev = [{ kind: 'announcement', label: 'Order win', url: 'https://x/y', date: '2026-11-12', text: 'won a 2,600 cr order' }];
  const p = buildUserPrompt({ company: 'Test Ltd', ticker: 'TEST', criteria, gate: fw.gate, evidence: ev });
  for (const c of criteria) assert.ok(p.includes(c.question), `prompt missing ${c.key}`);
  assert.ok(p.includes('Order win'));
  assert.ok(renderEvidence([]).includes('no evidence'));
});
ok('the system prompt states the honesty rules (null not 0, cite, invent nothing)', () =>
  assert.ok(/null/i.test(SYSTEM_PROMPT) && /cite|citation/i.test(SYSTEM_PROMPT) && /invent/i.test(SYSTEM_PROMPT)));

console.log(`\nverify-framework-answer: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
