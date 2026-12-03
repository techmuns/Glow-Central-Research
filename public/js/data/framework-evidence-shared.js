// framework-evidence-shared.js — assemble ONE company's evidence for the Framework AI-answer pass (A7b).
// GLOW-OWNED, PURE. Imported by BOTH the runner (scripts/lib/framework-evidence.mjs re-exports this) and
// the Worker's on-demand generator (worker/framework-answer.mjs), so the scheduled batch and the
// "Regenerate" button hand the model the IDENTICAL evidence and cannot drift about what a company's
// answer is read from.
//
// It uses the COMMITTED / free sources Glow already holds: financials (funnel-fundamentals.json), corporate
// announcements (screener-announcements.json / the filings captures), earnings-call highlights (concall-scans.json),
// broker research (broker-reports.json) and recent company news (the company-news monthly archive). Each kind
// is a {kind} item the contract in framework-answer-shared.js lists in EVIDENCE_KINDS, so the model's inputs
// grow without a schema rewrite. Nothing here opines; it only arranges the figures, filings and headlines the
// questions read — and a news headline is search-matched, never verified, so the prompt judges its relevance.
import { EVIDENCE_KINDS } from './framework-answer-shared.js';

const n = (v, s = '') => (typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v * 10) / 10}${s}` : null);

/** A compact financial summary from a funnel-fundamentals record — the figures the economic questions read.
 *  Returns one evidence item, or null when the record carries no numbers (never a hollow item). */
export function financialEvidence(f) {
  if (!f) return null;
  const bits = [
    n(f.roce, '%') && `ROCE ${n(f.roce, '%')}`,
    n(f.roe, '%') && `ROE ${n(f.roe, '%')}`,
    n(f.opmPct, '%') && `OPM ${n(f.opmPct, '%')}`,
    n(f.npmPct, '%') && `NPM ${n(f.npmPct, '%')}`,
    n(f.salesGrowth3y, '%') && `sales 3y ${n(f.salesGrowth3y, '%')}`,
    n(f.profitVar3y, '%') && `profit 3y ${n(f.profitVar3y, '%')}`,
    n(f.epsGrowth5y, '%') && `EPS 5y ${n(f.epsGrowth5y, '%')}`,
    n(f.cashConversionPct, '%') && `cash conversion ${n(f.cashConversionPct, '%')}`,
    n(f.debtToEquity) && `D/E ${n(f.debtToEquity)}`,
    n(f.intCoverage) && `int cover ${n(f.intCoverage)}x`,
    f.pledgedPct != null && `promoter pledge ${n(f.pledgedPct, '%') || '0%'}`,
    n(f.chgPromHold, 'pp') && `promoter holding chg ${n(f.chgPromHold, 'pp')}`,
    (f.industry || f.sector) && `sector: ${f.industry || f.sector}`,
  ].filter(Boolean);
  const series = [];
  if (Array.isArray(f.revenueSeries) && f.revenueSeries.length) series.push(`revenue series (recent): ${f.revenueSeries.slice(-6).join(', ')}`);
  if (Array.isArray(f.patSeries) && f.patSeries.length) series.push(`PAT series (recent): ${f.patSeries.slice(-6).join(', ')}`);
  const text = [bits.join(' · '), ...series].filter(Boolean).join('\n');
  if (!text) return null;
  return { kind: 'financials', label: 'Screener fundamentals', url: f.screenerUrl || null, date: null, text };
}

/** Recent corporate announcements for a ticker as evidence items (title + date + link), newest first,
 *  bounded. The title is the content for Phase 1; reading the filing PDF body is Phase 2. */
export function announcementEvidence(rows, ticker, { limit = 25 } = {}) {
  const up = String(ticker || '').toUpperCase();
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => String(r.ticker || '').toUpperCase() === up && (r.title || r.subject))
    .sort((a, b) => String(b.publishedAt || b.date || '').localeCompare(String(a.publishedAt || a.date || '')))
    .slice(0, limit)
    .map((r) => ({
      kind: 'announcement',
      label: String(r.title || r.subject).slice(0, 200),
      url: r.url || (Array.isArray(r.sourceUrls) ? r.sourceUrls[0] : null) || null,
      date: r.date || String(r.publishedAt || '').slice(0, 10) || null,
      text: String(r.title || r.subject),
    }));
}

/** Recent earnings-call (concall) highlights for a ticker, from the committed concall feed
 *  (concall-scans.json `rows`), newest first, bounded. The evidence is WHAT THE CALL DISCUSSED — the
 *  highlight points — which directly answer the catalyst / differentiation / earnings-materiality
 *  questions. The provider's own score and sentiment tier are DELIBERATELY NOT passed: the framework
 *  answer is our own read of what was said, never a relabel of someone else's score, and the directional
 *  ▲/▼/● markers are stripped for the same reason. The citation names the call by date, not the provider,
 *  so no third-party brand reaches a customer surface, and only the model's PARAPHRASE is ever stored. */
export function concallEvidence(rows, ticker, { limit = 4 } = {}) {
  const up = String(ticker || '').toUpperCase();
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => String(r.ticker || '').toUpperCase() === up && Array.isArray(r.tags) && r.tags.length)
    .sort((a, b) => String(b.date || b.when || '').localeCompare(String(a.date || a.when || '')))
    .slice(0, limit)
    .map((r) => {
      const d = r.date || (r.when ? String(r.when).slice(0, 10) : null);
      const points = r.tags.map((t) => String(t).replace(/^[▲▼●○•+\-*\s]+/, '').trim()).filter(Boolean);
      if (!points.length) return null;
      return {
        kind: 'concall',
        label: `Earnings-call highlights${d ? ` — ${d}` : ''}`,
        url: null, // no provider link: the brand stays off customer surfaces (the dashboard's standing rule)
        date: d,
        // The call document's KEY (the feed's own row identity — two analyses of one call are two keys).
        // Never shown to the model (renderEvidence prints label/date/url/text only) and never a link; the
        // runner stamps it onto the model's citation (`attachCallDocuments`) so the dashboard opens the
        // exact document the evidence came from rather than whichever shares the date.
        // Same identity the dashboard matches on (ui/framework-cites.js `rowDocKey`): the call document,
        // else the presentation for a deck-only row — so no evidence row is ever keyless by accident.
        doc: r.ssUrl ? String(r.ssUrl) : r.pptSsUrl ? String(r.pptSsUrl) : null,
        text: `Points discussed on the earnings call: ${points.join('; ')}.`,
      };
    })
    .filter(Boolean);
}

/** Recent broker research on a ticker, from the committed broker feed (broker-reports.json `reports`),
 *  newest first, bounded. The evidence is the broker's OWN cited one-liner and its stated stance/upside —
 *  attributed to the broker and linked to the post, exactly as the Broker tab reproduces it. An analyst's
 *  published view bears on the growth-runway / differentiation / catalyst questions; the model judges it,
 *  it never adopts the broker's target as ours. Only the model's paraphrase is stored. */
export function brokerEvidence(rows, ticker, { limit = 6 } = {}) {
  const up = String(ticker || '').toUpperCase();
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => String(r.ticker || '').toUpperCase() === up && r.points)
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
    .slice(0, limit)
    .map((r) => {
      const d = r.publishedAt ? String(r.publishedAt).slice(0, 10) : null;
      const stance = r.kind && r.kind !== 'view' ? ` (${r.kind})` : '';
      const upside = typeof r.upsidePct === 'number' && Number.isFinite(r.upsidePct) ? `, ${r.upsidePct > 0 ? '+' : ''}${Math.round(r.upsidePct)}% stated upside` : '';
      return {
        kind: 'broker',
        label: `${r.broker || 'Broker'}${stance}${d ? ` — ${d}` : ''}`,
        url: /^https?:\/\//i.test(r.url || '') ? r.url : null, // the feed's own public post link
        date: d,
        text: `${r.broker || 'Broker'} research${stance}${upside}: ${String(r.points)}`,
      };
    });
}

/** Recent COMPANY NEWS for a ticker, from the committed company-news monthly archive (its flat `articles`
 *  array), newest first, bounded. These are headlines a news search matched to the company — NOT verified
 *  to be about it — so the evidence is the HEADLINE alone (the body is not read here), and the prompt tells
 *  the model to lean on one only where it clearly concerns the company. News bears on the catalyst / growth
 *  / earnings-materiality questions (a signed order, a new plant, a regulatory clearance, a downgrade).
 *  Generic document-type rows ("PDF", "Press Release", "Presentation") and short/blank titles are dropped —
 *  they are the company's own filings, already carried as announcements, not news. */
export function newsEvidence(rows, ticker, { limit = 8 } = {}) {
  const up = String(ticker || '').toUpperCase();
  const GENERIC = /^(pdf|press release|media release|presentation|investor presentation|earnings call|concall|results|outcome of board meeting|annual report|transcript|intimation|disclosure|announcement|notice)\b/i;
  const seen = new Set();
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => String(r.ticker || '').toUpperCase() === up)
    .filter((r) => { const t = String(r.title || '').trim(); return t.length >= 15 && !GENERIC.test(t); })
    .filter((r) => { const u = String(r.url || r.title || ''); if (!u || seen.has(u)) return false; seen.add(u); return true; })
    .sort((a, b) => String(b.date || b.lastSeenAt || b.firstSeenAt || '').localeCompare(String(a.date || a.lastSeenAt || a.firstSeenAt || '')))
    .slice(0, limit)
    .map((r) => ({
      kind: 'news',
      label: String(r.title).slice(0, 200),
      url: /^https?:\/\//i.test(r.url || '') ? r.url : null,
      date: r.date ? String(r.date).slice(0, 10) : null,
      text: `${String(r.title)}${r.source ? ` — ${r.source}` : ''}`,
    }));
}

/** Stamp each con-call citation in a validated answer with the document key of the evidence it was
 *  read from. The model cites a call by its label and date only, so the key is attached here, and only
 *  where it is certain: every con-call evidence item on that date carries a key, and they name exactly
 *  one document. Where two documents share the date — or any same-date item has no key, which could be
 *  a second document — the citation stays without a key, and the dashboard then links only what the
 *  date alone settles rather than guess. Mutates and returns `validated` ({ answers, gate }). Pure otherwise. */
export function attachCallDocuments(validated, evidence) {
  const byDate = new Map(); // date -> { docs: Set of document keys, keyless: some evidence row had no key }
  for (const e of Array.isArray(evidence) ? evidence : []) {
    if (e?.kind !== 'concall' || !e.date) continue;
    if (!byDate.has(e.date)) byDate.set(e.date, { docs: new Set(), keyless: false });
    const day = byDate.get(e.date);
    if (e.doc) day.docs.add(String(e.doc)); else day.keyless = true; // an unknown document is a second candidate
  }
  const stamp = (cites) => {
    for (const c of Array.isArray(cites) ? cites : []) {
      if (c?.kind !== 'concall' || c.doc) continue;
      const day = byDate.get(c.date);
      if (day && !day.keyless && day.docs.size === 1) c.doc = [...day.docs][0];
    }
  };
  for (const a of Object.values(validated?.answers || {})) stamp(a?.citations);
  stamp(validated?.gate?.citations);
  return validated;
}

/** Assemble the full evidence array for one company from whatever sources the runner passes: financials,
 *  corporate announcements, concall highlights and broker research — all committed/free Glow feeds. `extra`
 *  stays open for any future {kind} the contract accepts, without touching callers. */
export function assembleEvidence({ ticker, fundamentals, announcements, concalls, brokers, news, extra = [] } = {}) {
  const items = [];
  const fin = financialEvidence(fundamentals);
  if (fin) items.push(fin);
  items.push(...announcementEvidence(announcements, ticker));
  items.push(...concallEvidence(concalls, ticker));
  items.push(...brokerEvidence(brokers, ticker));
  items.push(...newsEvidence(news, ticker));
  for (const e of extra) if (e && EVIDENCE_KINDS.includes(e.kind) && e.text) items.push({ kind: e.kind, label: String(e.label || e.kind), url: e.url || null, date: e.date || null, text: String(e.text) });
  return items;
}
