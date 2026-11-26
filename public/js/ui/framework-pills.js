// Throwaway: proves a Framework-only change runs the narrow Verify lane. Do not merge.
// ui/framework-pills.js — the Framework's 0/1/2 score pills and Governance gate badge, in ONE place.
// GLOW-OWNED. Shared by tabs/framework.js (the editable scoring grid) and tabs/funnel.js (the unified
// Framework tab's Qualitative view), so the two cannot render a score differently. Pure: a value plus
// its source ('typed' | 'ai' | 'auto' | null) and an optional one-line basis → trusted markup. The
// classes are the global .fw-pill / .fw-gate set in css/theme.css.
//
// A missing score is "—" meaning NOT YET JUDGED (insufficient evidence), never a zero — a zero is a
// real "weak" reading. The tooltip says which, and where the reading came from.

import { escapeHtml } from '../core/dom.js';

// Short column headings for the five criteria — the full labels are far wider than the pills beneath.
export const shortLabel = (label) => escapeHtml(String(label || '')
  .replace('Catalyst / inflection', 'Catalyst')
  .replace('Earnings materiality', 'Earnings')
  .replace('Business quality', 'Business')
  .replace('Growth runway', 'Growth'));

export const pillTip = (source, basis) =>
  source === 'ai' ? `AI read — ${escapeHtml(basis || 'from the company\'s documents')}. Click the company for the sources, or to override.`
    : source === 'auto' ? `Proxy (financial) — ${escapeHtml(basis || '')}. Click to override with a document read.`
      : 'Scored by the desk';

// A 0/1/2 pill. null/undefined renders the "not yet judged" dash — never a 0.
export const scorePill = (v, source, basis) =>
  v === null || v === undefined
    ? '<span class="fw-pill fw-pill-none" title="No answer yet — insufficient evidence to score this; fills when the evidence lands">—</span>'
    : `<span class="fw-pill fw-pill-${v}${source === 'ai' ? ' fw-pill-ai' : source === 'auto' ? ' fw-pill-auto' : ''}" title="${pillTip(source, basis)}">${v}</span>`;

export const gateTip = (source, basis, verb) =>
  source === 'ai' ? `AI read — ${escapeHtml(basis || '')}. Click to override.`
    : source === 'auto' ? `${verb} — ${escapeHtml(basis || '')}. Click to override.`
      : `Governance ${verb.toLowerCase()} by the desk`;

export const gateBadge = (gate, source, basis) =>
  gate === 'pass' ? `<span class="fw-gate fw-gate-pass${source === 'ai' ? ' fw-gate-ai' : ''}" title="${gateTip(source, basis, 'Passed')}">Pass</span>`
    : gate === 'fail' ? `<span class="fw-gate fw-gate-fail${source === 'auto' ? ' fw-gate-auto' : source === 'ai' ? ' fw-gate-ai' : ''}" title="${gateTip(source, basis, 'Flagged')}">Fail</span>`
      : '<span class="fw-pill fw-pill-none" title="Governance not judged yet">—</span>';
