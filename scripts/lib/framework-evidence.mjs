// framework-evidence.mjs — assemble ONE company's evidence for the Framework AI-answer pass (A7b). Pure.
//
// Phase 1 uses the COMMITTED / free sources Glow already holds: financials (funnel-fundamentals.json) and
// corporate announcements (screener-announcements.json / the filings captures). Concall summaries (private,
// from collect-screener-summaries) and broker reports (Telegram) slot in later as more {kind} items — the
// contract in framework-answer-shared.js already accepts them, so the model's inputs grow without a schema
// change. Nothing here opines; it only arranges the figures and filings the questions read.
import { EVIDENCE_KINDS } from '../../public/js/data/framework-answer-shared.js';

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
export function concallEvidence(rows, ticker, { limit = 3 } = {}) {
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
        text: `Points discussed on the earnings call: ${points.join('; ')}.`,
      };
    })
    .filter(Boolean);
}

/** Assemble the full evidence array for one company from whatever sources the runner passes. Concalls are
 *  the committed concall feed (concall-scans.json rows); `extra` kinds (broker) are validated and passed
 *  through, so Phase 3 adds inputs without touching anything. */
export function assembleEvidence({ ticker, fundamentals, announcements, concalls, extra = [] } = {}) {
  const items = [];
  const fin = financialEvidence(fundamentals);
  if (fin) items.push(fin);
  items.push(...announcementEvidence(announcements, ticker));
  items.push(...concallEvidence(concalls, ticker));
  for (const e of extra) if (e && EVIDENCE_KINDS.includes(e.kind) && e.text) items.push({ kind: e.kind, label: String(e.label || e.kind), url: e.url || null, date: e.date || null, text: String(e.text) });
  return items;
}
