// data/framework-answer-shared.js — THE CONTRACT for AI-ANSWERED framework scores (A7b). GLOW-OWNED, pure.
//
// The Framework asks five QUESTIONS (public/data/framework.json): business quality, differentiation, growth
// runway, catalyst/inflection, earnings materiality — each scored 0/1/2 — plus a Governance gate. Those are
// QUALITATIVE questions whose honest answers live in a company's documents (concall summaries, corporate
// announcements, financials, broker reports). This module defines what an AI-DERIVED answer to one of those
// questions IS, the strict request/response schema the model is held to, the honesty validators, the prompt,
// and how an AI answer MERGES with the two layers already there. It is imported by the runner that produces
// the answers, by worker/framework-answer.mjs that calls the model, and by the Framework tab that shows them,
// so all three agree on one definition.
//
// THREE LAYERS, ONE EFFECTIVE SCORE — in priority order:
//   1. TYPED  — the desk's own score (framework-store.mjs). Always wins.               [framework-shared.js]
//   2. AI     — this: a 0/1/2 the model READ from cited evidence, + a one-line reason + source links.
//   3. PROXY  — the deterministic financial floor (framework-autoscore.js), "proxy — review".
// effectiveAnswer() returns the highest-priority layer that actually has a score and says which layer it is,
// so the grid shows the reason + citation and the desk can still override.
//
// HONESTY (the lines the rest of the dashboard runs on, and daksham's "the AI ORGANIZES, it does not opine"):
//   - a question with NO supporting evidence scores null, NEVER 0 (0 is a measured "weak", not "unknown");
//   - a non-null score MUST carry a rationale AND >=1 citation — nothing is asserted uncited;
//   - the model JUDGES the cited evidence against the rubric; it invents no facts, and the rationale
//     PARAPHRASES (it never reproduces a paid concall summary verbatim);
//   - the desk's typed score always wins; the AI answer is read-only and overridable.

// The evidence kinds an answer may cite, and which questions each kind bears on (a hint for assembly and the
// prompt — never a hard gate; the model uses whatever is present). Keys match framework.json criterion keys.
export const EVIDENCE_KINDS = ['financials', 'announcement', 'concall', 'broker', 'news', 'web'];
export const QUESTION_EVIDENCE = {
  'business-quality': ['financials', 'concall', 'announcement', 'news', 'web'],
  differentiation: ['concall', 'announcement', 'broker', 'news', 'web'],
  'growth-runway': ['concall', 'announcement', 'broker', 'financials', 'news', 'web'],
  'catalyst-infelction': ['announcement', 'concall', 'broker', 'news', 'web'],
  'earnings-materiality': ['announcement', 'concall', 'financials', 'broker', 'news', 'web'],
};

// Bounds — ceilings on one request, never a judgement about how many companies to answer.
export const FA_RATIONALE_MAX = 1400;  // a short, specific paragraph (3–5 sentences) — figure-led, says WHY the score
export const FA_CITATIONS_MAX = 6;     // per question
export const FA_REQUEST_BYTES = 150000; // the evidence packet the model is handed (concalls are long)
export const FA_COMPANY_LIMIT = 1200;
export const FA_ANSWER_VERSION = 5;    // bump to re-ask every company (a prompt/schema change). v4: company news added as an evidence kind. v5: independent web-search evidence added (governance/risk pass).

const clean = (v) => String(v ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
const isScore = (v) => v === 0 || v === 1 || v === 2;

/** The neutral JSON schema the model answers in — consumable by OpenAI structured outputs AND Claude tools.
 *  `criteria` is framework.json's criteria array (so the question set is DATA, never hardcoded here). */
export function buildResponseSchema(criteria) {
  const keys = criteria.map((c) => c.key);
  return {
    type: 'object',
    additionalProperties: false,
    required: ['answers', 'gate'],
    properties: {
      answers: {
        type: 'array',
        description: 'One answer per framework question. Include EVERY question; score null when the evidence does not support a judgement.',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['criterion', 'score', 'rationale', 'citations'],
          properties: {
            criterion: { type: 'string', enum: keys },
            score: { type: ['integer', 'null'], enum: [0, 1, 2, null], description: '0/1/2 per the rubric, or null when the evidence does not answer the question (NEVER 0 for "unknown").' },
            rationale: { type: 'string', description: 'A short, specific analyst paragraph (about 3–5 sentences) IN THE QUESTION\'S OWN TERMS, paraphrased from the cited evidence: LEAD with the concrete figures / dates / named facts, THEN say plainly WHY this score and not the one above or below it (the "scores 1 and not 2 because …" reasoning). No generic clauses. Empty only when score is null.' },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            citations: {
              type: 'array',
              description: 'The evidence this score was read from. >=1 when score is non-null; each names its source.',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['kind', 'label'],
                properties: {
                  kind: { type: 'string', enum: EVIDENCE_KINDS },
                  label: { type: 'string', description: 'What it is, e.g. "Q2 FY27 concall", "Order win filing 12 Nov".' },
                  url: { type: ['string', 'null'] },
                  date: { type: ['string', 'null'] },
                },
              },
            },
          },
        },
      },
      gate: {
        type: 'object',
        additionalProperties: false,
        required: ['value', 'rationale', 'citations'],
        properties: {
          value: { type: 'string', enum: ['pass', 'fail', 'unknown'], description: 'fail only on a cited governance red flag; unknown unless the evidence speaks to governance (never auto-pass).' },
          rationale: { type: 'string' },
          citations: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'label'], properties: { kind: { type: 'string', enum: EVIDENCE_KINDS }, label: { type: 'string' }, url: { type: ['string', 'null'] }, date: { type: ['string', 'null'] } } } },
        },
      },
    },
  };
}

export const SYSTEM_PROMPT = [
  'You are an experienced buy-side equity-research analyst answering a fixed 0/1/2 scoring framework for ONE company. You ORGANISE and JUDGE the evidence provided — the company\'s financials, corporate announcements, earnings-call (concall) notes, company news, broker research and an independent WEB SEARCH — and NOTHING else. You do not opine beyond it: you invent nothing, you add NO number, order, customer, capacity, margin, target, date or claim the evidence does not contain, and you never fill a gap from general knowledge. The COMPANY NEWS and WEB SEARCH items are search-matched and NOT verified to be about this company: use one only where it clearly concerns THIS company, and never let a single headline outweigh the filings, financials and calls. The WEB SEARCH is an independent governance/risk pass (regulatory actions, auditor or promoter-pledge concerns, litigation, rating actions): weigh it most on the Governance gate, and cite the specific item when it moves a score.',
  'Answer EVERY question. Score 0, 1 or 2 strictly per that question\'s own rubric when the evidence supports a judgement; score null ONLY when the evidence is genuinely silent on that question. NEVER score 0 to mean "unknown" — 0 is the measured weak end of the rubric, null is "no evidence speaks to this".',
  'Each rationale must read like a desk analyst\'s note, NOT a label — a short, specific paragraph of about 3 to 5 sentences. (1) LEAD with the concrete evidence: the exact figure, trend, named order or customer, capacity, margin, promoter action or broker target, each with its period or date. (2) THEN say plainly WHY this earns THIS score and not the one above or below it — name the single thing that lifts it, or the single caveat that holds it back (the "scores 1 and not 2 because …" reasoning), in the question\'s own terms (moat / pricing power / switching costs / growth runway / catalyst / earnings quality). (3) Prefer a trend across years or an explicit comparison (this year vs last, growth vs the multiple) over a lone number, and CORROBORATE across sources — a concall remark backed by a filing or a broker note is stronger than any one alone; where sources disagree, say so.',
  'NEVER write a generic clause with no figure behind it — "attractive economics", "critical product", "defensible position", "strong order book", "healthy growth" on their own are exactly the answer to AVOID. If the evidence does not let you be specific, that is a lower score or a null, not a vague high one.',
  'Paraphrase in your own words — never copy a sentence verbatim from a paid concall summary — and cite EVERY piece of evidence you lean on (its kind and a short label, with the url/date when it has one). Do not cite what you did not use.',
  'Governance gate: value "fail" only on a clearly cited red flag (heavy or rising promoter pledge, auditor concern or qualification, related-party abuse, value-destructive capital allocation); "pass" requires explicit positive cited evidence (clean audit, no pledge, aligned capital allocation); "unknown" when the evidence does not speak to governance — never auto-pass.',
  'Prefer the most recent and most specific evidence. Depth means specifics, not length. Output only the schema.',
].join(' ');

/** Build the user message: the company, each question + its rubric, and the assembled evidence. Pure. */
export function buildUserPrompt({ company, ticker, criteria, gate, evidence }) {
  const questions = criteria
    .map((c, i) => `${i + 1}. [${c.key}] ${c.label} — ${c.question}\n   rubric: 0 = ${c.levels?.[0] || '?'} · 1 = ${c.levels?.[1] || '?'} · 2 = ${c.levels?.[2] || '?'}`)
    .join('\n');
  const parts = [
    `COMPANY: ${clean(company) || ticker}  (${ticker})`,
    '',
    'THE FRAMEWORK QUESTIONS (answer each with a 0/1/2 per its rubric, or null if the evidence is silent):',
    questions,
    `\nGOVERNANCE GATE (${gate?.label || 'Governance'}): pass only on cited positive evidence, fail on a cited red flag, else unknown.`,
    '',
    'EVIDENCE (judge only from what is here; cite what you use; invent nothing):',
    renderEvidence(evidence),
  ];
  return parts.join('\n');
}

/** Render an assembled evidence packet as plain text sections for the prompt. `evidence` is produced by the
 *  runner from committed/collected sources; each item is { kind, label, url, date, text }. Bounded by bytes. */
export function renderEvidence(evidence) {
  const groups = EVIDENCE_KINDS.map((kind) => {
    const items = (evidence || []).filter((e) => e.kind === kind);
    if (!items.length) return null;
    const head = { financials: 'FINANCIALS', announcement: 'CORPORATE ANNOUNCEMENTS', concall: 'EARNINGS-CALL (concall) NOTES', broker: 'BROKER RESEARCH', news: 'COMPANY NEWS (search-matched headlines — judge relevance; use only where the item clearly concerns the company)', web: 'WEB SEARCH (independent, recent — regulatory/SEBI actions, auditor or promoter-pledge concerns, litigation, rating actions, major developments; search-matched, judge relevance and recency; weigh most on governance)' }[kind] || kind.toUpperCase();
    const body = items
      .map((e) => `- ${clean(e.label)}${e.date ? ` (${e.date})` : ''}${e.url ? ` <${e.url}>` : ''}\n  ${clean(e.text).slice(0, 5000)}`)
      .join('\n');
    return `### ${head}\n${body}`;
  }).filter(Boolean);
  const text = groups.join('\n\n') || '(no evidence available for this company)';
  return text.length > FA_REQUEST_BYTES ? text.slice(0, FA_REQUEST_BYTES) + '\n…[truncated]' : text;
}

/** One citation, validated — a named source, optional url/date. Throws on a bad shape. */
function citation(raw, { lenient = false } = {}) {
  const kind = String(raw?.kind ?? '');
  if (!EVIDENCE_KINDS.includes(kind)) { if (lenient) return null; throw new Error('Invalid citation kind'); }
  const label = clean(raw?.label);
  if (!label) { if (lenient) return null; throw new Error('Citation needs a label'); }
  let url = raw?.url ? clean(raw.url) : null;
  // A non-http(s) "url" is usually the model naming a source rather than linking it. Strict rejects it;
  // lenient keeps the citation as a named source and simply drops the unusable link.
  if (url && !/^https?:\/\//i.test(url)) { if (lenient) url = null; else throw new Error('Citation url must be http(s)'); }
  const date = raw?.date ? clean(raw.date) : null;
  return { kind, label: label.slice(0, 160), url, date };
}

/**
 * Validate + normalize the model's raw answer for one company against the framework's criteria. Throws on any
 * contract violation (so a bad model reply is refused, never stored). Enforces the honesty rules: null is kept
 * as null (never coerced to 0); a non-null score REQUIRES a rationale and >=1 citation.
 * Returns { answers: { <key>: { score, rationale, confidence, citations } }, gate: { value, rationale, citations } }.
 */
export function validateAnswers(raw, criteria, { lenient = false } = {}) {
  const keys = new Set(criteria.map((c) => c.key));
  const out = { answers: {}, gate: null, answerVersion: FA_ANSWER_VERSION };
  // STRICT (default) throws on any contract violation — the batch runner and the tests rely on that.
  // LENIENT (the user-facing on-demand route) salvages a mostly-good reply instead of failing the whole
  // generation: a single malformed answer is recorded as null (unanswered) and a malformed citation is
  // dropped. The honesty invariant is unchanged — a score we cannot stand behind (bad value, or missing
  // its rationale/citation) is stored as null, never uncited.
  const drop = (key, err) => { if (!lenient) throw err; out.answers[key] = { score: null, rationale: null, confidence: null, citations: [] }; };
  const list = Array.isArray(raw?.answers) ? raw.answers : [];
  for (const a of list) {
    const key = String(a?.criterion ?? '');
    if (!keys.has(key) || Object.hasOwn(out.answers, key)) continue; // unknown / duplicate -> skip (never misfile)
    const score = a?.score === null || a?.score === undefined ? null : Number(a.score);
    if (score !== null && !isScore(score)) { drop(key, new Error(`Invalid framework score for ${key}`)); continue; }
    const rationale = clean(a?.rationale).slice(0, FA_RATIONALE_MAX);
    const citations = (Array.isArray(a?.citations) ? a.citations : []).slice(0, FA_CITATIONS_MAX).map((c) => citation(c, { lenient })).filter(Boolean);
    if (score !== null && !rationale) { drop(key, new Error(`A scored answer needs a rationale (${key})`)); continue; }
    if (score !== null && !citations.length) { drop(key, new Error(`A scored answer needs >=1 citation (${key})`)); continue; }
    const confidence = ['high', 'medium', 'low'].includes(a?.confidence) ? a.confidence : null;
    out.answers[key] = { score, rationale: rationale || null, confidence, citations };
  }
  const g = raw?.gate;
  if (g) {
    let value = ['pass', 'fail', 'unknown'].includes(g.value) ? g.value : 'unknown';
    const gcit = (Array.isArray(g.citations) ? g.citations : []).slice(0, FA_CITATIONS_MAX).map((c) => citation(c, { lenient })).filter(Boolean);
    if ((value === 'fail' || value === 'pass') && !gcit.length) { if (lenient) value = 'unknown'; else throw new Error('A pass/fail gate needs a citation'); }
    out.gate = { value, rationale: clean(g.rationale).slice(0, FA_RATIONALE_MAX) || null, citations: gcit };
  }
  return out;
}

/**
 * The effective score for ONE question, merging the three layers in priority order. Each input is that layer's
 * value for this key, or null/undefined when the layer has nothing:
 *   typed  — the desk's { score, why } from framework-store (score may be 0/1/2)
 *   ai     — this contract's { score, rationale, confidence, citations }
 *   proxy  — framework-autoscore's { score, basis, proxy }
 * Returns { score, source: 'typed'|'ai'|'proxy'|null, rationale, citations, proxy, confidence }.
 * Null score at every layer -> { score: null, source: null } (unanswered, shown as such — never a 0).
 */
export function effectiveAnswer({ typed, ai, proxy } = {}) {
  if (typed && isScore(typed.score)) {
    return { score: typed.score, source: 'typed', rationale: clean(typed.why) || null, citations: [], proxy: false, confidence: null };
  }
  if (ai && isScore(ai.score)) {
    return { score: ai.score, source: 'ai', rationale: ai.rationale || null, citations: ai.citations || [], proxy: false, confidence: ai.confidence || null };
  }
  if (proxy && isScore(proxy.score)) {
    return { score: proxy.score, source: 'proxy', rationale: proxy.basis || null, citations: [], proxy: true, confidence: null };
  }
  return { score: null, source: null, rationale: null, citations: [], proxy: false, confidence: null };
}

/** Total out of the framework max from a per-key effective-answer map, counting only answered questions. The
 *  denominator is the answered count × 2, so a half-answered company reads "4/6", never a misleading "4/10". */
export function effectiveTotal(effectiveByKey, criteria) {
  let points = 0;
  let answered = 0;
  for (const c of criteria) {
    const e = effectiveByKey[c.key];
    if (e && isScore(e.score)) {
      points += e.score;
      answered += 1;
    }
  }
  return { points, answered, max: answered * 2, ofCriteria: criteria.length };
}
