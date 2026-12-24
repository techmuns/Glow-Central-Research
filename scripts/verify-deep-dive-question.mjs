#!/usr/bin/env node
// The 5-Minute Idea report's prompt is longer than a typed question (template + fundamentals + broker
// notes; 5,700–7,800 chars measured 7 Dec 2026). Only a deepDive request gets the larger allowance.
// 22 Dec 2026: the business-first template (~8,000 chars) plus a full brief (KPI table up to 4,000) can
// pass 12,000, so the report's bound was 20,000. 24 Dec 2026: management's guidance from the con-call
// transcript joined it, and later that day what is read of the annual report, the presentations, earlier
// calls, news, brokers' notes and a rival's papers, so the bound is 84,000 — and the longest request the
// writer can build is measured here against it.
import assert from 'node:assert/strict';
import { validateResearchBody } from '../worker/research.mjs';
import { ideaQuestion } from '../public/js/data/idea-question.js';
import { CALL_BRIEF_MAX } from '../public/js/data/call-reading-shared.js';
import { RESEARCH_BRIEF_MAX } from '../public/js/data/company-research-shared.js';

const evidence = { sources: [] };
const q = (n) => `Write a note on ACME (ACME). ${'x'.repeat(n)}`;
assert.equal(validateResearchBody({ question: q(5_500), evidence }).ok, true, 'a normal question under 6,000 passes');
const typed = validateResearchBody({ question: q(7_000), evidence });
assert.equal(typed.ok, false); assert.equal(typed.error, 'question_too_long', 'a typed question keeps the 6,000 cap');
assert.equal(validateResearchBody({ question: q(7_800), evidence, deepDive: true }).ok, true, 'a report prompt of 7,800 passes');
assert.equal(validateResearchBody({ question: q(16_000), evidence, deepDive: true }).ok, true, 'a business-first report with a full brief (16,000) passes');
assert.equal(validateResearchBody({ question: q(28_000), evidence, deepDive: true }).ok, true, 'a report carrying a full con-call reading (28,000) passes');
// The fullest report there can be: every block at its own cap, and room for fundamentals, broker notes, rivals.
const full = ideaQuestion({ label: 'Computer Age Management Services', sym: 'CAMS', callText: 'c'.repeat(CALL_BRIEF_MAX), researchText: 'r'.repeat(RESEARCH_BRIEF_MAX), brief: 'b'.repeat(2_000), brokerText: 'k'.repeat(3_000), kpiText: 'p'.repeat(4_000), rivalsText: 'v'.repeat(900), priceText: 's'.repeat(900) });
assert.equal(validateResearchBody({ question: full, evidence, deepDive: true }).ok, true, `the fullest report (${full.length}) is accepted`);
const huge = validateResearchBody({ question: q(84_500), evidence, deepDive: true });
assert.equal(huge.ok, false); assert.match(huge.message, /84,000/, 'the report allowance is still bounded');
assert.equal(validateResearchBody({ question: q(7_000), evidence, deepDive: 'yes' }).ok, false, 'only a real true flag widens it');
console.log('PASS deep-dive question bound: typed questions 6,000; the 5-Minute Idea report 84,000; still bounded');
