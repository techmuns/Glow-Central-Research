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
export const EVIDENCE_KINDS = ['financials', 'announcement', 'concall', 'broker'];
export const QUESTION_EVIDENCE = {
  'business-quality': ['financials', 'concall', 'announcement'],
  differentiation: ['concall', 'announcement', 'broker'],
  'growth-runway': ['concall', 'announcement', 'broker', 'financials'],
  'catalyst-infelction': ['announcement', 'concall', 'broker'],
  'earnings-materiality': ['announcement', 'concall', 'financials', 'broker'],
};

// Bounds — ceilings on one request, never a judgement about how many companies to answer.
export const FA_RATIONALE_MAX = 600;   // 2–3 specific sentences — figure/trend led, not a generic clause
export const FA_CITATIONS_MAX = 6;     // per question
export const FA_REQUEST_BYTES = 150000; // the evidence packet the model is handed (concalls are long)
export const FA_COMPANY_LIMIT = 1200;
export const FA_ANSWER_VERSION = 2;    // bump to re-ask every company (a prompt/schema change)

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
            rationale: { type: 'string', description: 'One line IN THE QUESTION\'S OWN TERMS, paraphrased from the cited evidence. Empty only when score is null.' },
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
  'You are an experienced equity-research analyst answering a fixed 0/1/2 scoring framework for ONE company, judging ONLY the evidence provided — its financials, corporate announcements, earnings-call (concall) notes and broker research.',
  'You JUDGE the evidence against each question\'s rubric — you do NOT invent facts, and you add NO number, order, customer, capacity, margin, target or claim the evidence does not contain.',
  'Answer EVERY question. Score 0, 1 or 2 strictly per that question\'s rubric when the evidence supports a judgement; score null ONLY when the evidence is genuinely silent on it. NEVER score 0 to mean "unknown" — 0 means the evidence shows the weak end of the rubric; null means no evidence speaks to the question.',
  'Make every rationale GENUINELY SPECIFIC AND DETAILED, never generic. In 2–3 tight sentences: LEAD with the concrete figure, trend, named order or customer, capacity, margin or broker target the evidence actually gives, THEN say WHY it supports the score in the question\'s own terms (moat / switching costs / growth runway / catalyst / proof points). e.g. "Order book of ₹X cr, Y% of it defence, with a named Z win in <month>, points to a multi-year runway" — NOT "strong order book". Prefer a trend across years or a comparison (this year vs last, growth vs valuation) over a lone number, and corroborate across sources where you can (a concall remark backed by an announcement or a broker note).',
  'Paraphrase in your own words — never copy a sentence verbatim from a paid concall summary — and cite EVERY piece of evidence you lean on (its kind and a short label, with the url/date when it has one). Do not cite what you did not use.',
  'Governance: value "fail" only on a clearly cited red flag (pledge, auditor concern, related-party abuse, poor capital allocation); "unknown" unless the evidence speaks to governance. Never auto-pass — "pass" requires explicit positive cited evidence.',
  'Prefer the most recent and most specific evidence. Output only the schema.',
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
    const head = { financials: 'FINANCIALS', announcement: 'CORPORATE ANNOUNCEMENTS', concall: 'EARNINGS-CALL (concall) NOTES', broker: 'BROKER RESEARCH' }[kind] || kind.toUpperCase();
    const body = items
      .map((e) => `- ${clean(e.label)}${e.date ? ` (${e.date})` : ''}${e.url ? ` <${e.url}>` : ''}\n  ${clean(e.text).slice(0, 5000)}`)
      .join('\n');
    return `### ${head}\n${body}`;
  }).filter(Boolean);
  const text = groups.join('\n\n') || '(no evidence available for this company)';
  return text.length > FA_REQUEST_BYTES ? text.slice(0, FA_REQUEST_BYTES) + '\n…[truncated]' : text;
}

/** One citation, validated — a named source, optional url/date. Throws on a bad shape. */
function citation(raw) {
  const kind = String(raw?.kind ?? '');
  if (!EVIDENCE_KINDS.includes(kind)) throw new Error('Invalid citation kind');
  const label = clean(raw?.label);
  if (!label) throw new Error('Citation needs a label');
  const url = raw?.url ? clean(raw.url) : null;
  if (url && !/^https?:\/\//i.test(url)) throw new Error('Citation url must be http(s)');
  const date = raw?.date ? clean(raw.date) : null;
  return { kind, label: label.slice(0, 160), url, date };
}

/**
 * Validate + normalize the model's raw answer for one company against the framework's criteria. Throws on any
 * contract violation (so a bad model reply is refused, never stored). Enforces the honesty rules: null is kept
 * as null (never coerced to 0); a non-null score REQUIRES a rationale and >=1 citation.
 * Returns { answers: { <key>: { score, rationale, confidence, citations } }, gate: { value, rationale, citations } }.
 */
export function validateAnswers(raw, criteria) {
  const keys = new Set(criteria.map((c) => c.key));
  const out = { answers: {}, gate: null, answerVersion: FA_ANSWER_VERSION };
  const list = Array.isArray(raw?.answers) ? raw.answers : [];
  for (const a of list) {
    const key = String(a?.criterion ?? '');
    if (!keys.has(key) || Object.hasOwn(out.answers, key)) continue; // unknown / duplicate -> skip (never misfile)
    const score = a?.score === null || a?.score === undefined ? null : Number(a.score);
    if (score !== null && !isScore(score)) throw new Error(`Invalid framework score for ${key}`);
    const rationale = clean(a?.rationale).slice(0, FA_RATIONALE_MAX);
    const citations = (Array.isArray(a?.citations) ? a.citations : []).slice(0, FA_CITATIONS_MAX).map(citation);
    if (score !== null) {
      if (!rationale) throw new Error(`A scored answer needs a rationale (${key})`);
      if (!citations.length) throw new Error(`A scored answer needs >=1 citation (${key})`);
    }
    const confidence = ['high', 'medium', 'low'].includes(a?.confidence) ? a.confidence : null;
    out.answers[key] = { score, rationale: rationale || null, confidence, citations };
  }
  const g = raw?.gate;
  if (g) {
    const value = ['pass', 'fail', 'unknown'].includes(g.value) ? g.value : 'unknown';
    const gcit = (Array.isArray(g.citations) ? g.citations : []).slice(0, FA_CITATIONS_MAX).map(citation);
    if ((value === 'fail' || value === 'pass') && !gcit.length) throw new Error('A pass/fail gate needs a citation');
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
