// data/framework-rows.js — join the Framework rubric + company list (framework.json) with the desk's
// typed scores (core/framework.js record) into ranked rows. GLOW-OWNED, pure and testable.
//
// What is summed is summable: a Total is the sum of the criterion scores the desk HAS entered, out
// of the maximum for the criteria scored — never a zero for a criterion nobody has judged (an
// unscored criterion is "not yet", not "weak"). The Governance gate is a DISQUALIFIER, not a score:
// a company failed on governance is flagged and sorts below every company that passes or is unjudged,
// whatever its criterion total — the same meaning the workbook's Pass/Fail gate carries.
//
// THREE LAYERS, ONE PRIORITY (A7b): typed > AI > proxy. The desk's typed score always wins; an
// AI answer READ from a company's documents (framework-answers.json, 0/1/2 + a one-line reason +
// cited sources) stands in next; the deterministic financial PROXY (framework-autoscore.js) is the
// floor. The priority lives in ONE place — effectiveAnswer() in framework-answer-shared.js — so this
// file never re-implements it. The proxy layer keeps its historical source name 'auto' on the row.

import { effectiveAnswer } from './framework-answer-shared.js';

export const maxScore = (framework) => (framework?.criteria?.length || 0) * 2;

/**
 * One row per company: its scores, rationales, gate and derived total. `record` is
 * core/framework.js's typed sheet; `autoIndex` (optional) is the ticker→proxy-score map from
 * data/framework-autoscore.js; `aiByKey` (optional) is framework-answers.json's `companies` map
 * (keyed by company key, as the runner writes it) — each `{ answers: {<key>:{score,rationale,
 * confidence,citations}}, gate:{value,rationale,citations} }`. A TYPED score always wins; else an AI
 * answer stands in (`source[key] === 'ai'`, reason in `aiBasis[key]`, sources in `aiCitations[key]`);
 * else the PROXY auto-score (`source[key] === 'auto'`, basis in `autoBasis[key]`). A criterion with
 * none is null, never 0. The Total counts whatever layer answered — the grid is self-filling.
 */
export function frameworkRows(framework, record, autoIndex = null, aiByKey = null) {
  const criteria = framework?.criteria || [];
  const companies = framework?.companies || [];
  return companies.map((c) => {
    const auto = autoIndex && c.ticker ? autoIndex.get(String(c.ticker).toUpperCase()) : null;
    const aiRec = aiByKey ? (aiByKey[c.key] || null) : null;
    const scores = {};
    const source = {};        // per criterion: 'typed' | 'ai' | 'auto' | null
    const autoBasis = {};     // the one-line reason behind a proxy (auto) score
    const aiBasis = {};       // the one-line reason behind an AI score
    const aiCitations = {};   // the sources an AI score was read from
    const aiConfidence = {};  // the model's own confidence, where given
    const rationale = {};
    let total = 0;
    let scoredCount = 0;
    let typedCount = 0;
    let autoCount = 0;
    let aiCount = 0;
    for (const crit of criteria) {
      const typedScore = record.valueFor(c.key, `score:${crit.key}`);
      const why = record.valueFor(c.key, `why:${crit.key}`);
      const ai = aiRec?.answers?.[crit.key] || null;
      const proxy = auto?.scores?.[crit.key] || null;
      // ONE definition of the typed > AI > proxy priority — never re-implemented here.
      const e = effectiveAnswer({ typed: { score: typedScore, why }, ai, proxy });
      scores[crit.key] = e.score;
      if (e.source === 'typed') { source[crit.key] = 'typed'; typedCount++; }
      else if (e.source === 'ai') { source[crit.key] = 'ai'; aiCount++; aiBasis[crit.key] = e.rationale; aiCitations[crit.key] = e.citations || []; aiConfidence[crit.key] = e.confidence || null; }
      else if (e.source === 'proxy') { source[crit.key] = 'auto'; autoCount++; autoBasis[crit.key] = e.rationale; }
      else source[crit.key] = null;
      if (e.score !== null) { total += e.score; scoredCount++; }
      rationale[crit.key] = typeof why === 'string' ? why : null;
    }
    const typedGate = record.valueFor(c.key, 'gate'); // 'pass' | 'fail' | null
    // An AI gate stands in only on an explicit pass/fail — 'unknown' means the evidence was silent.
    const aiGateVal = aiRec?.gate && (aiRec.gate.value === 'pass' || aiRec.gate.value === 'fail') ? aiRec.gate.value : null;
    const gate = typedGate === 'pass' || typedGate === 'fail' ? typedGate : (aiGateVal || auto?.gate?.gate || null);
    const gateSource = typedGate === 'pass' || typedGate === 'fail' ? 'typed' : (aiGateVal ? 'ai' : (auto?.gate ? 'auto' : null));
    const gateBasis = gateSource === 'ai' ? (aiRec.gate.rationale || null) : gateSource === 'auto' ? (auto?.gate?.basis || null) : null;
    return {
      key: c.key,
      name: c.name,
      ticker: c.ticker || null,
      reason: c.reason || null,
      industry: record.valueFor(c.key, 'industry') || null,
      summary: record.valueFor(c.key, 'summary') || null,
      note: record.valueFor(c.key, 'note') || null,
      scores,
      source,
      autoBasis,
      aiBasis,
      aiCitations,
      aiConfidence,
      rationale,
      gate,
      gateSource,
      gateBasis,
      gateCitations: gateSource === 'ai' ? (aiRec.gate.citations || []) : [],
      aiModel: aiRec?.model || null,
      aiAnsweredAt: aiRec?.answeredAt || null,
      total,
      scoredCount,
      typedCount,
      autoCount,
      aiCount,
      max: maxScore(framework),
    };
  });
}

/**
 * Rank the rows. A governance FAIL sorts last (disqualified). Among the rest, more total first, then
 * more criteria scored (a 6/6 is a firmer 6 than a 6 with four blanks), then name. A row with nothing
 * scored and no gate is "not started" and ranks below scored rows but above governance fails. The
 * rank number is assigned only to rows that carry at least one score or a gate, so an untouched row
 * shows no rank rather than a misleading one.
 */
export function rankRows(rows) {
  const touched = (r) => r.scoredCount > 0 || r.gate !== null;
  const ordered = [...rows].sort((a, b) => {
    const af = a.gate === 'fail', bf = b.gate === 'fail';
    if (af !== bf) return af ? 1 : -1;            // governance fails last
    const at = touched(a), bt = touched(b);
    if (at !== bt) return at ? -1 : 1;            // untouched rows after touched ones
    if (b.total !== a.total) return b.total - a.total;
    if (b.scoredCount !== a.scoredCount) return b.scoredCount - a.scoredCount;
    return String(a.name).localeCompare(String(b.name));
  });
  let rank = 0;
  for (const r of ordered) r.rank = touched(r) && r.gate !== 'fail' ? ++rank : null;
  return ordered;
}

/** framework.json's rubric, shaped for the drill: each criterion with its 0/1/2 definitions. */
export const rubricOf = (framework) => (framework?.criteria || []).map((c) => ({
  key: c.key, label: c.label, question: c.question || '', levels: Array.isArray(c.levels) ? c.levels : [],
}));

const isScoreVal = (v) => v === 0 || v === 1 || v === 2;

/**
 * Merge a freshly GENERATED AI answer record into an existing framework-rows row — for the drill's
 * "Regenerate with AI" button, so the panel repaints with the new answer without reopening. `aiRec` is the
 * framework-answer store / batch shape: `{ answers: { <key>: { score, rationale, confidence, citations } },
 * gate: { value, rationale, citations }, model, answeredAt }`.
 *
 * TYPED > AI > PROXY still holds: a cell the desk TYPED is untouched. Every other cell takes the new AI
 * score where the fresh answer has one, and KEEPS what it had where the fresh answer is silent — so a
 * regeneration only ever adds or updates a reading, never drops one. Pure: returns a new row.
 */
export function applyAiToRow(row, criteria, aiRec) {
  if (!row || !aiRec || !aiRec.answers) return row;
  const next = {
    ...row,
    scores: { ...row.scores }, source: { ...row.source },
    aiBasis: { ...row.aiBasis }, aiCitations: { ...row.aiCitations }, aiConfidence: { ...row.aiConfidence },
    autoBasis: { ...row.autoBasis }, rationale: { ...row.rationale },
  };
  for (const crit of criteria || []) {
    if (next.source[crit.key] === 'typed') continue; // the desk's score always wins
    const a = aiRec.answers[crit.key];
    if (a && isScoreVal(a.score)) {
      next.scores[crit.key] = a.score;
      next.source[crit.key] = 'ai';
      next.aiBasis[crit.key] = a.rationale || null;
      next.aiCitations[crit.key] = a.citations || [];
      next.aiConfidence[crit.key] = a.confidence || null;
    }
  }
  // Gate: an AI gate stands in only on an explicit pass/fail, and only where the desk has not typed one.
  if (next.gateSource !== 'typed') {
    const g = aiRec.gate;
    if (g && (g.value === 'pass' || g.value === 'fail')) {
      next.gate = g.value; next.gateSource = 'ai'; next.gateBasis = g.rationale || null; next.gateCitations = g.citations || [];
    }
  }
  next.aiModel = aiRec.model || next.aiModel || null;
  next.aiAnsweredAt = aiRec.answeredAt || next.aiAnsweredAt || null;
  let total = 0, scoredCount = 0, typedCount = 0, autoCount = 0, aiCount = 0;
  for (const crit of criteria || []) {
    const s = next.scores[crit.key], src = next.source[crit.key];
    if (isScoreVal(s)) { total += s; scoredCount++; }
    if (src === 'typed') typedCount++; else if (src === 'ai') aiCount++; else if (src === 'auto') autoCount++;
  }
  next.total = total; next.scoredCount = scoredCount; next.typedCount = typedCount; next.autoCount = autoCount; next.aiCount = aiCount;
  return next;
}
