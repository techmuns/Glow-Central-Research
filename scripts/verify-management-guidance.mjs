#!/usr/bin/env node
// verify-management-guidance.mjs — G24 (client call, Dec 2026): the 5-Minute Idea popup's "Management
// guidance" box, copied word for word from Screener's own AI con-call summary. Offline: the pure reader
// in public/js/data/management-guidance.js against constructed summaries, plus the rules that keep the
// paid text on screen only. No browser, no server, no egress. GLOW-OWNED.
//
// The summaries below are CONSTRUCTED in the shape the private collector saves ({ title, blocks } of
// heading / paragraph / list / table). No real Screener summary was available to copy, so these prove
// the reader's rules, not that it matches Screener's live template — check that on the first saved one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guidanceFromSummary, guidanceCandidates, pickGuidance, NO_GUIDANCE } from '../public/js/data/management-guidance.js';

let failures = 0;
const test = (name, fn) => { try { fn(); console.log('  PASS ', name); } catch (e) { failures++; console.log('  FAIL ', name, '\n       ', e.message); } };
const H = (text) => ({ type: 'heading', text });
const P = (text) => ({ type: 'paragraph', text });
const L = (...items) => ({ type: 'list', ordered: false, items });
const texts = (items) => items.flatMap((it) => it.text ? [it.text] : it.items || it.rows.flat());

const split = { title: 'Concall Summary - KFin Technologies', blocks: [
  H('Key highlights'), L('Revenue grew 25% YoY.', 'Two new AMC mandates won.'),
  H('Management Guidance'),
  H('Quantitative'), L('FY27 revenue growth guided at 18–20%.', 'EBITDA margin to stay at 42–44% through FY28.'),
  H('Qualitative'), L('Expects international fund administration to turn profitable in FY27.'),
  H('Risks'), L('A market fall would cut AUM-linked fees.'),
] };

test('a split section: quantitative and qualitative copied word for word, and it stops at the next section', () => {
  const g = guidanceFromSummary(split);
  assert.equal(g.found, true);
  assert.equal(g.heading, 'Management Guidance');
  assert.deepEqual(texts(g.quantitative), ['FY27 revenue growth guided at 18–20%.', 'EBITDA margin to stay at 42–44% through FY28.']);
  assert.deepEqual(texts(g.qualitative), ['Expects international fund administration to turn profitable in FY27.']);
  assert.deepEqual(g.general, []);
  assert.equal(g.noneGiven, false);
  assert.ok(!JSON.stringify(g).includes('market fall'), 'the Risks section after it is not swallowed');
  assert.ok(!JSON.stringify(g).includes('Two new AMC'), 'the highlights before it are not taken');
});

test('"Quantitative:" leads on lines are split the same way, with the lead removed', () => {
  const g = guidanceFromSummary({ title: 't', blocks: [H('Guidance & Outlook'),
    P('Quantitative: Order inflow of ₹2,000 cr expected in FY27.'), P('Qualitative guidance – focus on exports.'),
    L('Quantitative: FY28 margin 15%.', 'Qualitative: new plant by Q3 FY27.'), H('Q&A')] });
  assert.deepEqual(texts(g.quantitative), ['Order inflow of ₹2,000 cr expected in FY27.', 'FY28 margin 15%.']);
  assert.deepEqual(texts(g.qualitative), ['focus on exports.', 'new plant by Q3 FY27.']);
});

test('a section with no parts is shown whole as "Guidance", never split by our own guess', () => {
  const g = guidanceFromSummary({ title: 't', blocks: [H('Management guidance'), L('Targets ₹1,500 cr revenue in FY27.', 'Will keep debt-free.'), H('Other')] });
  assert.deepEqual(texts(g.general), ['Targets ₹1,500 cr revenue in FY27.', 'Will keep debt-free.']);
  assert.deepEqual(g.quantitative, []); assert.deepEqual(g.qualitative, []);
});

test('"Financial performance" after the guidance is the next section, not a part of it', () => {
  const g = guidanceFromSummary({ title: 't', blocks: [H('Management Guidance'), L('FY27 growth 20%.'), H('Financial Performance'), L('Q2 revenue ₹500 cr.')] });
  assert.deepEqual(texts(g.general), ['FY27 growth 20%.']);
  assert.ok(!JSON.stringify(g).includes('₹500 cr'));
  const f = guidanceFromSummary({ title: 't', blocks: [H('Management Guidance'), H('Financial guidance'), L('FY27 margin 18%.'), H('Strategic guidance'), L('Enter exports.')] });
  assert.deepEqual(texts(f.quantitative), ['FY27 margin 18%.'], '"Financial guidance" is the quantitative part');
  assert.deepEqual(texts(f.qualitative), ['Enter exports.'], '"Strategic guidance" is the qualitative part');
});

test('"No guidance given" only where the summary says so, or has no guidance section', () => {
  const none = guidanceFromSummary({ title: 't', blocks: [H('Management Guidance'), P('Management did not provide any specific guidance for FY27.'), H('Q&A')] });
  assert.equal(none.found, true); assert.equal(none.noneGiven, true);
  assert.deepEqual(texts(none.general), ['Management did not provide any specific guidance for FY27.'], 'the summary’s own words are kept');
  const absent = guidanceFromSummary({ title: 't', blocks: [H('Key highlights'), L('Revenue grew 10%.')] });
  assert.equal(absent.found, false);
  const partial = guidanceFromSummary({ title: 't', blocks: [H('Management Guidance'), H('Quantitative'), P('No quantitative guidance given.'), H('Qualitative'), L('Expects demand to recover in H2.')] });
  assert.equal(partial.noneGiven, false, 'one part saying "no guidance" does not make the whole section "none"');
  for (const s of ['No specific guidance', 'did not give guidance', 'Guidance was not provided', 'refrained from giving any guidance', 'no formal guidance']) assert.ok(NO_GUIDANCE.test(s), s);
  for (const s of ['Guided FY27 growth of 20%', 'Guidance maintained at 15%', 'No change to FY27 guidance of 20%']) assert.ok(!NO_GUIDANCE.test(s), s);
});

test('an "Outlook" heading is used only where no heading names guidance', () => {
  const o = guidanceFromSummary({ title: 't', blocks: [H('Outlook'), L('FY27 volumes up 10%.'), H('Q&A')] });
  assert.equal(o.found, true); assert.deepEqual(texts(o.general), ['FY27 volumes up 10%.']);
  const both = guidanceFromSummary({ title: 't', blocks: [H('Industry outlook'), L('Sector to grow.'), H('Management Guidance'), L('FY27 growth 20%.')] });
  assert.deepEqual(texts(both.general), ['FY27 growth 20%.'], 'the guidance heading wins over an earlier outlook heading');
});

const row = (ticker, date, ids) => ({ ticker, date, documents: ids.map((id) => ({ type: 'summary', url: `https://www.screener.in/concalls/summary/${id}/` })) });
const rows = [row('KFINTECH', '2026-08-01', ['101']), row('KFINTECH', '2026-11-05', ['202']), row('KFINTECH', '2026-11-05', ['203']), row('OTHER', '2026-12-01', ['999']),
  { ticker: 'KFINTECH', date: '2026-12-10', documents: [{ type: 'transcript', url: 'https://www.bseindia.com/x.pdf' }] }];

test('candidates: this company’s calls with a Screener summary, newest first, one entry per call date', () => {
  assert.deepEqual(guidanceCandidates('kfintech', rows), [{ date: '2026-11-05', ids: ['202', '203'] }, { date: '2026-08-01', ids: ['101'] }]);
  assert.deepEqual(guidanceCandidates('NONE', rows), []);
  assert.deepEqual(guidanceCandidates('', rows), []);
});

test('pick: the newest call with a saved summary, naming a newer call whose summary is not saved yet', () => {
  const ready = (id, body) => ({ id, status: 'ready', body });
  const records = new Map([['202', { id: '202', status: 'pending' }], ['203', { id: '203', status: 'not-collected' }], ['101', ready('101', split)]]);
  const pick = pickGuidance(guidanceCandidates('KFINTECH', rows), records);
  assert.equal(pick.date, '2026-08-01'); assert.equal(pick.record.id, '101');
  assert.deepEqual(pick.newerPending, ['2026-11-05']);
  const none = pickGuidance(guidanceCandidates('KFINTECH', rows), new Map());
  assert.equal(none.record, null); assert.deepEqual(none.newerPending, ['2026-11-05', '2026-08-01']);
  const two = new Map([['202', ready('202', { title: 't', blocks: [H('Highlights'), L('x')] })], ['203', ready('203', split)]]);
  assert.equal(pickGuidance(guidanceCandidates('KFINTECH', rows), two).record.id, '203', 'of two versions of one call, the one with a guidance section');
});

test('on screen only: never in the report, the idea store, the archive or the PDF; drawn as text, never markup', () => {
  const ui = readFileSync(new URL('../public/js/ui/management-guidance.js', import.meta.url), 'utf8');
  const code = ui.replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(code), 'Screener text is drawn with textContent only');
  assert.ok(!/fetch\(|saveIdea|writeLocal|generateIdea|localStorage|writeEntry/.test(code), 'it fetches nothing itself and saves nothing');
  assert.match(code, /summaries\.read\(/, 'it reads through the authorised private summary reader');
  assert.match(code, /if \(!hostToken\(\)\) \{ hide\(\); return; \}/, 'no signed-in session, no box');
  assert.match(code, /if \(!summaries\.available\(\)\) \{ hide\(\); return; \}/, 'not authorised, or nothing saved with collection off, no box');
  const print = readFileSync(new URL('../public/js/ui/framework-idea-report.js', import.meta.url), 'utf8');
  const printFn = print.slice(print.indexOf('const printReport = () => {'), print.indexOf("window.addEventListener('afterprint', cleanup);"));
  assert.ok(printFn.length > 200 && !/guidance/i.test(printFn), 'the PDF clones no guidance');
  const css = readFileSync(new URL('../public/css/theme.css', import.meta.url), 'utf8');
  assert.match(css, /@media print \{ \.fwd-guidance \{ display: none !important; \} \}/, 'and a browser print hides it');
  const writer = readFileSync(new URL('../public/js/data/ai-insights-live.js', import.meta.url), 'utf8');
  assert.ok(!/management-guidance|guidanceFromSummary|concall-summaries/.test(writer), 'the AI report writer never receives it');
  const drill = readFileSync(new URL('../public/js/ui/framework-drill.js', import.meta.url), 'utf8');
  assert.ok(drill.indexOf('kpiSectionHtml(company.ticker, company.name)}') < drill.indexOf('guidanceSectionHtml(company.ticker)}'), 'the box sits at the end, after the KPI table');
  assert.match(drill, /const disposePrivate = wireGuidance\(root, company\);[\s\S]{0,400}disposeGuidance = \(\) => \{ disposePrivate\(\); disposeCall\(\); \};/);
  assert.match(drill, /disposeGuidance\?\.\(\); disposeGuidance = null;/, 'and is disposed with the popup');
});

test('a list with "No quantitative guidance given" beside a real outlook is guidance, not "No guidance given"', () => {
  const g = guidanceFromSummary({ title: 't', blocks: [H('Management Guidance'), L('No quantitative guidance given.', 'Management expects demand to recover in H2.'), H('Risks')] });
  assert.equal(g.found, true); assert.equal(g.noneGiven, false);
  const none = guidanceFromSummary({ title: 't', blocks: [H('Management Guidance'), L('No quantitative guidance given.', 'No qualitative guidance given.'), H('Risks')] });
  assert.equal(none.noneGiven, true, 'every line denying guidance still reads as none given');
});

test('the open popup follows the private reader: a newly saved summary repaints the box without reopening it', () => {
  const ui = readFileSync(new URL('../public/js/ui/management-guidance.js', import.meta.url), 'utf8');
  assert.match(ui, /summaries\.start\(\)/, 'the box keeps the reader\'s own checks running while it is open');
  assert.match(ui, /if \(next === sig\) return;\s*sig = next; void paint\(\);/, 'a changed reader state repaints the box');
  assert.match(ui, /return \(\) => \{ disposed = true; off\(\); stop\(\); \};/, 'and both are released on close');
});

console.log(failures ? `\nverify-management-guidance: ${failures} FAILED` : '\nverify-management-guidance: OK');
process.exit(failures ? 1 : 0);
