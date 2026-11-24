// tabs/framework-views.js — the two views of the Framework, and the toggle between them. GLOW-OWNED.
//
// CLIENT LIST (the desk's own uploaded framework.xlsx → framework.json) and SCREENER BEST STOCKS (the
// funnel's survivors, data/funnel.js's screenerBestStocks over the ₹1,000–25,000 Cr universe) — scored
// on the SAME five-question rubric, so the Framework is applied to what the screener surfaces, not only
// the hand-picked list. The toggle is the tab's own control in the section-head controls row (no shell
// sub-view routing); the active view is a module variable in framework.js.

import { escapeHtml } from '../core/dom.js';

export const CLIENT_VIEW = 'client';
export const SCREENER_VIEW = 'screener';

/** A segmented two-button toggle. The active button carries aria-pressed; the tab wires the clicks. */
export function viewSwitchHtml(active) {
  const btn = (id, label) => `<button type="button" data-fw-view="${id}" aria-pressed="${active === id}"
    class="rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${active === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}">${escapeHtml(label)}</button>`;
  return `<div data-fw-view-switch class="inline-flex rounded-lg bg-slate-100 p-0.5">${btn(CLIENT_VIEW, 'Client list')}${btn(SCREENER_VIEW, 'Screener best stocks')}</div>`;
}
