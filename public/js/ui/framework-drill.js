// ui/framework-drill.js — the read-only deep-dive popup for a company on the unified Framework tab.
// GLOW-OWNED. Opens from a row click: the company's five Framework criteria at 0/1/2 with the reason
// and the cited sources behind each, the Governance gate, and the key financials — the "full view" the
// desk asked for, in one card. Pure read-out: it scores nothing (editing stays on the Framework grid,
// reachable at #/research/framework). It renders from data the tab already has — a data/framework-rows
// row plus the funnel-fundamentals row — so it never fetches.
//
// A missing score reads "insufficient evidence", never a 0; a derived/AI reading says which it is and
// links its sources. Every string is escaped — the reasons and citations are model-produced text over
// document data.

import { escapeHtml } from '../core/dom.js';
import { openModal } from './screener.js';
import { fmtMetric } from '../data/funnel-metrics.js';

const confWord = (c) => (c ? `<span class="fwd-conf">${escapeHtml(c)} confidence</span>` : '');

// A cited source becomes a link only when it is an http(s) URL; everything is escaped.
const citeList = (cites) => (cites || []).map((c) => {
  const txt = `${escapeHtml(c.label || c.kind || 'source')}${c.date ? ` · ${escapeHtml(c.date)}` : ''}`;
  return c.url && /^https?:\/\//i.test(c.url)
    ? `<a class="fw-cite" href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${txt}</a>`
    : `<span class="fw-cite">${txt}</span>`;
}).join('');

const SOURCE_TAG = { typed: 'desk', ai: 'AI read', auto: 'proxy' };

function scoreDot(v) {
  if (v === null || v === undefined) return '<span class="fwd-dot fwd-dot-na" title="Insufficient evidence to score this yet">—</span>';
  const cls = v === 2 ? 'fwd-dot-2' : v === 1 ? 'fwd-dot-1' : 'fwd-dot-0';
  return `<span class="fwd-dot ${cls}">${v}</span>`;
}

function criterionRow(crit, row) {
  const v = row ? row.scores[crit.key] : null;
  const src = row ? row.source[crit.key] : null;
  const reason = src === 'ai' ? (row.aiBasis[crit.key] || '') : src === 'auto' ? (row.autoBasis[crit.key] || '') : (row.rationale?.[crit.key] || '');
  const conf = src === 'ai' ? row.aiConfidence?.[crit.key] : null;
  const cites = src === 'ai' ? (row.aiCitations?.[crit.key] || []) : [];
  const tag = src ? `<span class="fwd-src fwd-src-${src}">${SOURCE_TAG[src] || src}</span>` : '';
  return `<section class="fwd-crit">
    <div class="fwd-crit-head">${scoreDot(v)}<h4>${escapeHtml(crit.label)}</h4>${tag}${conf ? confWord(conf) : ''}</div>
    ${crit.question ? `<p class="fwd-q">${escapeHtml(crit.question)}</p>` : ''}
    ${reason ? `<p class="fwd-reason">${escapeHtml(reason)}</p>` : '<p class="fwd-reason fwd-muted">No reading yet — the evidence has not been read for this criterion.</p>'}
    ${cites.length ? `<p class="fwd-cites">Sources: ${citeList(cites)}</p>` : ''}
  </section>`;
}

function financialsStrip(fund) {
  if (!fund) return '';
  const chip = (label, v, fmt) => {
    if (v === null || v === undefined) return '';
    const txt = fmt === 'cr' ? fmtMetric('marketCapCr', v) : fmt === 'pct' ? `${v}%` : fmt === 'x' ? `${v}×` : String(v);
    return `<div class="fwd-fchip"><span>${escapeHtml(label)}</span><b>${escapeHtml(txt)}</b></div>`;
  };
  const chips = [
    chip('Mkt cap', fund.marketCapCr, 'cr'),
    chip('ROCE', fund.roce, 'pct'),
    chip('ROE', fund.roe, 'pct'),
    chip('Sales 3Y', fund.salesGrowth3y, 'pct'),
    chip('Profit 3Y', fund.profitVar3y, 'pct'),
    chip('D/E', fund.debtToEquity, 'x'),
    chip('Cash conv', fund.cashConversionPct, 'pct'),
    chip('P/E', fund.pe, 'x'),
    chip('P/B', fund.pb, 'x'),
    chip('Div Y', fund.divYieldPct, 'pct'),
  ].filter(Boolean).join('');
  if (!chips) return '';
  return `<div class="fwd-sh">The numbers</div><div class="fwd-fchips">${chips}</div>`;
}

function totalBadge(row, criteriaLen) {
  if (!row || (!row.scoredCount && !row.gate)) return '<span class="fwd-total fwd-total-na" title="Not scored yet">— / 10</span>';
  if (row.gate === 'fail') return '<span class="fwd-total fwd-total-fail" title="Governance fail — disqualified whatever the total">Gov ✕</span>';
  const cls = row.total >= 7 ? 'fwd-total-hi' : row.total >= 4 ? 'fwd-total-mid' : 'fwd-total-lo';
  const part = row.scoredCount < criteriaLen ? ` <small>(${row.scoredCount}/${criteriaLen} scored)</small>` : '';
  return `<span class="fwd-total ${cls}">${row.total}<small>/${row.max}</small>${part}</span>`;
}

function gateBlock(row) {
  if (!row) return '';
  const g = row.gate;
  const word = g === 'pass' ? 'Pass' : g === 'fail' ? 'Fail' : 'Not judged yet';
  const cls = g === 'pass' ? 'fwd-gate-pass' : g === 'fail' ? 'fwd-gate-fail' : 'fwd-gate-na';
  const src = row.gateSource ? `<span class="fwd-src fwd-src-${row.gateSource}">${SOURCE_TAG[row.gateSource] || row.gateSource}</span>` : '';
  const reason = row.gateBasis ? `<p class="fwd-reason">${escapeHtml(row.gateBasis)}</p>` : '';
  const cites = (row.gateCitations || []).length ? `<p class="fwd-cites">Sources: ${citeList(row.gateCitations)}</p>` : '';
  return `<section class="fwd-crit fwd-gate-block">
    <div class="fwd-crit-head"><span class="fwd-gate ${cls}">${word}</span><h4>Governance gate</h4>${src}</div>
    <p class="fwd-q">A Governance fail disqualifies the company whatever its criterion total.</p>
    ${reason}${cites}
  </section>`;
}

/**
 * Open the deep-dive popup.
 *   company : { name, ticker, sector }
 *   criteria: framework.json's criteria (each { key, label, question })
 *   row     : the data/framework-rows row for this company (scores/source/bases/gate/total…), or null
 *   fund    : the funnel-fundamentals row for this ticker, or null
 *   onOpenFull: optional () => void — when set, a "full 5-minute analysis" button calls it (e.g. the
 *               AI-Insights one-pager for a company that has one).
 */
export function openFrameworkDrill({ company, criteria, row, fund, onOpenFull }) {
  const criteriaLen = (criteria || []).length || 5;
  const sub = `${company.ticker ? escapeHtml(company.ticker) : 'No NSE symbol in the feeds here'}${company.sector ? ' · ' + escapeHtml(company.sector) : ''}`;
  const aiAt = row?.aiAnsweredAt ? `<p class="fwd-foot">AI answers read ${escapeHtml(String(row.aiAnsweredAt).slice(0, 10))}${row.aiModel ? ` · ${escapeHtml(row.aiModel)}` : ''}. Each answer is the AI's reading of the company's own documents; the desk's score always wins. Score or override on the Framework grid.</p>` : '<p class="fwd-foot">Scores are an AI read of the company\'s documents where available, a financial proxy otherwise. Score or override on the Framework grid.</p>';
  const html = `<div class="fwd">
    <header class="fwd-hero">
      <div class="fwd-hero-id"><h3>${escapeHtml(company.name || company.ticker || '')}</h3><p>${sub}</p></div>
      <div class="fwd-hero-right">${totalBadge(row, criteriaLen)}<button type="button" class="fwd-x" data-modal-close aria-label="Close">×</button></div>
    </header>
    <div class="fwd-body">
      ${onOpenFull ? '<button type="button" class="fwd-full" data-fwd-full>Open the full 5-minute analysis →</button>' : ''}
      <div class="fwd-sh">The framework</div>
      ${(criteria || []).map((c) => criterionRow(c, row)).join('')}
      ${gateBlock(row)}
      ${financialsStrip(fund)}
      ${aiAt}
    </div>
  </div>`;
  openModal(html, { size: 'wide' });
  if (onOpenFull) {
    const btn = document.querySelector('[data-fwd-full]');
    btn?.addEventListener('click', () => { try { onOpenFull(); } catch {} });
  }
}
