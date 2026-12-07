// web-search-shared.js — PURE helpers for the Framework's web-search GOVERNANCE pass (A7c). GLOW-OWNED.
//
// The dashboard already answers the Framework from the company's OWN documents (financials, filings, concall
// notes, broker notes, company news — framework-evidence-shared.js). Those are what the company says about
// itself. A governance red flag is usually what someone ELSE says — a SEBI order, an auditor resignation, a
// forensic-audit report, a pledge spike picked up by the press — and it is exactly the kind of thing a desk
// analyst web-searches before trusting a name. This module adds that: an independent, recent web pass whose
// results become `web` evidence items the model JUDGES (it never adopts them as fact), feeding the Framework
// questions and, above all, the Governance gate.
//
// It mirrors the Munshot "chat-muns" approach used by the CGChecklist governance dashboard: one free-text
// prompt to a web-search-enabled endpoint that answers with a single `<ans>...</ans>` markdown table. This
// file is the PURE half — the prompt builder, the `<ans>` table parser and the row→evidence mapper — with no
// network and no token. worker/web-search.mjs is the server-side caller that holds MUNS_TOKEN (the browser
// NEVER calls Muns directly: that is the host-token allow-list rule, so unlike CGChecklist's consumer build
// the request is made from the Worker, exactly as worker/muns.mjs and worker/finology.mjs do). Imported by
// that Worker module and by the offline test; nothing here opines — it only arranges what the search returned.

export const WEB_SEARCH_MAX_ROWS = 12;        // at most this many items per company (the prompt asks for ≤12)
export const WEB_EVIDENCE_TEXT_MAX = 600;     // one evidence item's text, bounded (a headline + why-it-matters)

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const httpOrNull = (v) => { const s = clean(v).replace(/^<|>$/g, ''); return /^https?:\/\//i.test(s) ? s : null; };
// A real ISO-ish date (YYYY-MM-DD / YYYY-MM) only; anything else (a relative phrase, a dash) is no date, never faked.
const isoDateOrNull = (v) => { const m = clean(v).match(/\d{4}-\d{2}(?:-\d{2})?/); return m ? m[0] : null; };

/** Build the web-search prompt for ONE company's governance pass. Scoped to the company (name + ticker) and
 *  to governance / risk topics, and asks for the answer AS the `<ans>` markdown table this file parses. Pure. */
export function buildGovernanceQuery({ company, ticker, toDate } = {}) {
  const name = clean(company) || clean(ticker);
  const t = clean(ticker).toUpperCase();
  return [
    `Search the web for recent, credible news and disclosures about the Indian listed company ${name}${t ? ` (NSE: ${t})` : ''} that bear on CORPORATE GOVERNANCE and material risk.`,
    'Cover specifically: SEBI / stock-exchange / other regulatory actions, penalties or show-cause notices; auditor resignation, qualification or concern; promoter share-pledge changes; related-party-transaction concerns; fraud, forensic-audit or whistleblower allegations; insolvency, debt default or credit-rating downgrade; sudden management or board churn; and material litigation.',
    // F2: the web-sourced items of the desk's corporate-governance checklist (the CGChecklist dashboard),
    // so the gate looks for the same red flags that checklist does.
    'Also check: ED, CBI, SFIO or SEBI cases or consent orders against the company, its promoters or directors; directors or promoters linked to past frauds, defaults or adverse records; promoter family disputes or succession fights; heavy dependence on government or political connections; quality PE funds or HNIs exiting; fines or delays under SEBI LODR / Regulation 30 disclosures; and abnormal, operator-like moves in the stock.',
    'You may also include a very recent material business development (a large order, new capacity, a regulatory clearance) only when it is itself governance- or risk-relevant.',
    `Report ONLY items that genuinely concern THIS company${t ? ` (NSE: ${t})` : ''}; ignore same-name companies and unrelated namesakes.${toDate ? ` Consider news up to ${toDate}.` : ''}`,
    `Answer with ONLY a markdown table wrapped in <ans>...</ans>, columns exactly: Date | Headline | Source | News Type | Key Datapoint / Event | Why It Matters | Impact | Link. One row per item, newest first, at most ${WEB_SEARCH_MAX_ROWS} rows. If you find nothing credible, return the header row alone with no data rows — never invent an item.`,
  ].join(' ');
}

/** Parse the `<ans>` markdown table out of a chat-muns response body. Tolerant by design (the column set and
 *  the surrounding prose vary): find the `|---|---|` separator anywhere, take the line above it as the header,
 *  then walk data rows until a blank line, a non-pipe line or a tag-only line (`</ans>`, `</task>`, `<summary>`,
 *  `<1>`…). Short rows are padded and long rows truncated to the header width. Returns { header, rows } with
 *  cells trimmed and the leading/trailing empty cells (from the edge pipes) removed. Pure. */
export function parseAnsTable(body) {
  const lines = String(body || '').split(/\r?\n/);
  const isSep = (l) => l.includes('|') && /-{2,}/.test(l) && /^[\s|:-]+$/.test(l.trim());
  const sepIdx = lines.findIndex(isSep);
  if (sepIdx < 1) return { header: [], rows: [] };
  const trimEdges = (cells) => {
    const c = [...cells];
    if (c.length && c[0] === '') c.shift();
    if (c.length && c[c.length - 1] === '') c.pop();
    return c;
  };
  const splitRow = (l) => trimEdges(l.replace(/^\s*<ans>\s*/i, '').replace(/\*\*/g, '').split('|').map((cell) => clean(cell)));
  const header = splitRow(lines[sepIdx - 1]);
  if (!header.length) return { header: [], rows: [] };
  const rows = [];
  const stopTag = /^<\/?(?:ans|task|summary|answer|tool|s|\d+)\b/i;
  for (let i = sepIdx + 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) break;                 // blank line ends a markdown table
    if (stopTag.test(t)) break;    // a tag-only / tagged line ends the table
    if (!t.includes('|')) break;   // prose after the table
    if (isSep(lines[i])) continue; // a repeated separator row is not data
    const cells = splitRow(lines[i]);
    rows.push(header.map((_, j) => cells[j] ?? ''));
  }
  return { header, rows };
}

/** The parsed table as objects keyed by the lowercased header cell. Pure. */
export function ansRowsToObjects({ header, rows }) {
  const keys = (header || []).map((h) => clean(h).toLowerCase());
  return (rows || []).map((cells) => {
    const o = {};
    keys.forEach((k, i) => { if (k) o[k] = cells[i] ?? ''; });
    return o;
  });
}

/** First non-empty cell whose (lowercased) column name contains one of the needles, in needle order. */
function pick(obj, ...needles) {
  const keys = Object.keys(obj);
  for (const needle of needles) {
    const k = keys.find((kk) => kk.includes(needle));
    if (k && clean(obj[k])) return clean(obj[k]);
  }
  return '';
}

/** Map a chat-muns `<ans>` table body to `web` evidence items { kind, label, url, date, text } — the shape
 *  framework-evidence-shared.js accepts as `extra`. Column names are matched DEFENSIVELY by substring (the
 *  agent varies them). A row with no headline is skipped; a non-http link and a non-date are dropped to null,
 *  never faked — the same honesty rules the news/broker mappers follow. Bounded. Pure. */
export function webEvidenceFromAns(body, { limit = WEB_SEARCH_MAX_ROWS } = {}) {
  const objs = ansRowsToObjects(parseAnsTable(body));
  const out = [];
  const seen = new Set();
  for (const o of objs) {
    const headline = pick(o, 'headline', 'investor', 'development', 'title');
    if (!headline) continue;
    const url = httpOrNull(pick(o, 'link', 'url'));
    const key = url || headline.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const date = isoDateOrNull(pick(o, 'date'));
    const source = pick(o, 'source', 'outlet', 'publication');
    const why = pick(o, 'why', 'matters', 'significance', 'key datapoint', 'event');
    const impact = pick(o, 'impact', 'sentiment');
    const text = [headline, why && `— ${why}`, source && `(${source})`, impact && `[${impact}]`].filter(Boolean).join(' ').slice(0, WEB_EVIDENCE_TEXT_MAX);
    out.push({ kind: 'web', label: headline.slice(0, 200), url, date, text });
    if (out.length >= limit) break;
  }
  return out;
}
