#!/usr/bin/env node
// The 5-Minute Idea report's prompt is longer than a typed question (template + fundamentals + broker
// notes; 5,700–7,800 chars measured 7 Dec 2026). Only a deepDive request gets the larger allowance.
// 22 Dec 2026: the business-first template (~8,000 chars) plus a full brief (KPI table up to 4,000) can
// pass 12,000, so the report's bound was 20,000. 24 Dec 2026: management's guidance from the con-call
// transcript joined it (capped at 12,000), so the bound is 32,000 — and the longest request the writer can
// build is measured here against it.
import assert from 'node:assert/strict';
import { validateResearchBody } from '../worker/research.mjs';

const evidence = { sources: [] };
const q = (n) => `Write a note on ACME (ACME). ${'x'.repeat(n)}`;
assert.equal(validateResearchBody({ question: q(5_500), evidence }).ok, true, 'a normal question under 6,000 passes');
const typed = validateResearchBody({ question: q(7_000), evidence });
assert.equal(typed.ok, false); assert.equal(typed.error, 'question_too_long', 'a typed question keeps the 6,000 cap');
assert.equal(validateResearchBody({ question: q(7_800), evidence, deepDive: true }).ok, true, 'a report prompt of 7,800 passes');
assert.equal(validateResearchBody({ question: q(16_000), evidence, deepDive: true }).ok, true, 'a business-first report with a full brief (16,000) passes');
assert.equal(validateResearchBody({ question: q(28_000), evidence, deepDive: true }).ok, true, 'a report carrying a full con-call reading (28,000) passes');
const huge = validateResearchBody({ question: q(32_500), evidence, deepDive: true });
assert.equal(huge.ok, false); assert.match(huge.message, /32,000/, 'the report allowance is still bounded');
assert.equal(validateResearchBody({ question: q(7_000), evidence, deepDive: 'yes' }).ok, false, 'only a real true flag widens it');
console.log('PASS deep-dive question bound: typed questions 6,000; the 5-Minute Idea report 32,000; still bounded');
