// ui/framework-drill-tone.js — what the Framework deep-dive popup colours green, amber or red, and
// which words in a reading it sets in bold. GLOW-OWNED, pure (no DOM), tested offline by
// scripts/verify-framework-drill.mjs.
//
// NOTHING HERE IS A NEW JUDGEMENT. Each tone is read from a rule the dashboard already applies:
//   - a criterion score's tone is the score itself (2 green, 1 amber, 0 red — the score dots' colours);
//   - the words beside a score are the desk's own rubric level for it, from framework.json;
//   - the Governance gate is Pass green / Fail red, as everywhere else;
//   - a fundamental's tone is the 5-Minute Idea's own "What we like" / "What to watch" thresholds,
//     which used to live inline in framework-drill.js. One table now drives both the lists and the
//     chips, so a figure can never be green on a chip and missing from "What we like".
// A metric with no rule (market cap, P/B, …) stays neutral. Never add a threshold here to colour a
// chip — a colour is a claim, and the claim has to be one the desk already makes.

import { escapeHtml } from '../core/dom.js';

const fin = (v) => typeof v === 'number' && Number.isFinite(v);

// The 5-Minute Idea's quick-read thresholds, one row per fundamentals field. `good` / `bad` carry the
// rule's predicate and the sentence that names it (a chip's title says which rule coloured it).
export const FUND_RULES = {
  roce: { good: { test: (v) => v >= 15, rule: 'ROCE of 15% or more' } },
  roe: { good: { test: (v) => v >= 15, rule: 'ROE of 15% or more' } },
  salesGrowth3y: {
    good: { test: (v) => v >= 12, rule: '3-yr sales growth of 12% or more' },
    bad: { test: (v) => v < 0, rule: 'sales shrank over 3 years' },
  },
  profitVar3y: {
    good: { test: (v) => v >= 12, rule: '3-yr profit growth of 12% or more' },
    bad: { test: (v) => v < 0, rule: 'profit fell over 3 years' },
  },
  debtToEquity: {
    good: { test: (v) => v <= 0.4, rule: 'debt/equity of 0.4× or less' },
    bad: { test: (v) => v >= 1.5, rule: 'debt/equity of 1.5× or more' },
  },
  cashConversionPct: {
    good: { test: (v) => v >= 80, rule: 'cash conversion of 80% or more' },
    bad: { test: (v) => v < 40, rule: 'cash conversion under 40%' },
  },
  divYieldPct: { good: { test: (v) => v >= 2.5, rule: 'dividend yield of 2.5% or more' } },
  pe: { bad: { test: (v) => v >= 55, rule: 'P/E of 55× or more' } },
};

/** { tone: 'positive' | 'negative' | null, rule } for one fundamentals figure. Absent → neutral. */
export function fundTone(key, value) {
  const r = FUND_RULES[key];
  if (!r || !fin(value)) return { tone: null, rule: null };
  if (r.good && r.good.test(value)) return { tone: 'positive', rule: r.good.rule };
  if (r.bad && r.bad.test(value)) return { tone: 'negative', rule: r.bad.rule };
  return { tone: null, rule: null };
}
export const isGood = (key, value) => fundTone(key, value).tone === 'positive';
export const isBad = (key, value) => fundTone(key, value).tone === 'negative';

/** A 0/1/2 criterion score's tone — the score dots' own mapping. A missing score is 'na', never red. */
export function scoreTone(v) {
  if (v === 2) return 'positive';
  if (v === 1) return 'caution';
  if (v === 0) return 'negative';
  return 'na';
}

/** The Governance gate's tone. Not judged yet is neutral, never a pass. */
export function gateTone(g) {
  return g === 'pass' ? 'positive' : g === 'fail' ? 'negative' : 'na';
}

/** The framework total's tone — the total badge's own bands (≥7 strong, ≥4 middling), a gate fail red. */
export function totalTone(row) {
  if (!row || (!row.scoredCount && !row.gate)) return 'na';
  if (row.gate === 'fail') return 'negative';
  return row.total >= 7 ? 'positive' : row.total >= 4 ? 'caution' : 'na';
}

/**
 * The desk's own rubric words for a score: framework.json levels read "2 - attractive economics, …".
 * Returns the words after the score ("Attractive economics, …"), or '' when the rubric has none.
 */
export function levelWords(crit, v) {
  if (v === null || v === undefined || !crit || !Array.isArray(crit.levels)) return '';
  for (const level of crit.levels) {
    const m = /^\s*(\d)\s*[-–—:.)]\s*(.+?)\s*$/.exec(String(level || ''));
    if (m && Number(m[1]) === v) return m[2].charAt(0).toUpperCase() + m[2].slice(1);
  }
  return '';
}

// ---- Bold figures inside model-produced prose ----------------------------------------------------
// The reasons are an AI's (or the desk's) words over document data, so they are never trusted as
// markup. The text is cut into figure and non-figure pieces FIRST and every piece is escaped on its
// own, so no character of the source can reach the DOM as a tag or an entity — bolding is decided on
// the raw string, never by pattern-matching escaped HTML (that would match the 39 in `&#39;`).

const NUM = String.raw`\d+(?:,\d{2,3})*(?:\.\d+)?`;
const UNIT = String.raw`(?:%|×|x|pp|bps|bp|crores?|cr|lakhs?|lacs?|bn|billion|mn|million|k|MW|GW|MTPA)`;
const FIGURE_RE = new RegExp(
  String.raw`(?<![\p{L}\p{N}_.\-])` + // not glued to a word, another number or a decimal point
  String.raw`(?:(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}-\d{1,2}-\d{4})` + // 1: a date — left plain
  String.raw`|((?:₹\s?|Rs\.?\s?|INR\s?|US\$\s?|\$\s?)?[~+\-−±]?` + NUM + // 2: a figure
  String.raw`(?:[\-–]` + NUM + String.raw`)?` + //     a range, 5-10
  String.raw`(?:\/` + NUM + String.raw`)?` + //        a ratio, 10/10
  String.raw`\+?(?:\s?` + UNIT + String.raw`(?![\p{L}\p{N}_]))?))` + // 50+, 42.4%, ₹2,600 Cr
  String.raw`(?![\p{L}\p{N}_]|[\-–]\p{L})`, // not 3y, not 3-yr
  'giu',
);

// A bare year or a bare single digit is not a key figure ("in 2026", "3 players"); anything with a
// unit, a sign, a currency, a decimal, a range or a ratio is.
function isKeyFigure(fig) {
  if (/^(?:19|20)\d{2}$/.test(fig)) return false;
  if (/^\d$/.test(fig)) return false;
  return true;
}

/** Escaped HTML of `text` with its figures wrapped in <b class="fwd-fig">. Safe for any input. */
export function emphasizeFigures(text) {
  const raw = String(text ?? '');
  let out = '';
  let last = 0;
  for (const m of raw.matchAll(FIGURE_RE)) {
    const fig = m[2];
    if (!fig || !isKeyFigure(fig)) continue;
    out += `${escapeHtml(raw.slice(last, m.index))}<b class="fwd-fig">${escapeHtml(fig)}</b>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(raw.slice(last));
}
