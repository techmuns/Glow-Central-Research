// public/js/ui/management-guidance.js — the "Management guidance" box at the end of the 5-Minute Idea
// popup: Screener's own AI con-call summary, its guidance section copied word for word. GLOW-OWNED.
//
// Client call, Dec 2026: quantitative and qualitative guidance, "for which year", "no guidance given"
// where there is none, copied from Screener's summary rather than recreated. The text is paid content,
// so this box is ON SCREEN ONLY: it appears only to a signed-in reader the private summary route
// authorises (data/concall-summaries.js), it is drawn with textContent (never markup), and it is not
// in the AI report text, the shared idea store, the committed archive or the PDF (printReport in
// ui/framework-idea-report.js clones the report sheet, the KPI table, the broker table and the
// sources — never this box). Until private summary collection is switched on and has saved a summary,
// the box stays hidden: nothing here asks Screener for anything.

import { hostToken } from '../core/host-context.js';
import * as summaries from '../data/concall-summaries.js';
import * as concalls from '../data/concall-scans.js';
import { summaryUrl } from '../data/concall-summaries-shared.js';
import { guidanceCandidates, pickGuidance } from '../data/management-guidance.js';

const CALLS = 3;       // the newest calls looked at
const MAX_IDS = 10;    // one private read (the route's own batch size)

export function guidanceSectionHtml(ticker) {
  if (!ticker) return '';
  return '<section class="fwd-guidance" data-fwd-guidance hidden><div class="fwd-sh">Management guidance · Screener’s summary</div><div data-fwd-guidance-body></div></section>';
}

const prettyDay = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function itemNodes(items) {
  const list = el('ul', 'fwd-guidance-points');
  const out = [];
  for (const it of items) {
    if (it.kind === 'text') list.append(el('li', null, it.text));
    else if (it.kind === 'list') for (const t of it.items) list.append(el('li', null, t));
    else if (it.kind === 'table') {
      const table = el('table', 'fwd-guidance-table');
      for (const row of it.rows) {
        const tr = el('tr');
        for (const cell of row) tr.append(el('td', null, cell));
        table.append(tr);
      }
      if (list.childNodes.length) { out.push(list.cloneNode(true)); list.replaceChildren(); }
      out.push(table);
    }
  }
  if (list.childNodes.length) out.push(list);
  return out;
}

function part(title, items, emptyText) {
  const box = el('div', 'fwd-guidance-part');
  box.append(el('div', 'fwd-guidance-label', title));
  if (items.length) box.append(...itemNodes(items));
  else box.append(el('p', 'fwd-guidance-none', emptyText));
  return box;
}

/** The box's content for a picked summary, as DOM nodes. Exported for the tests. */
export function guidanceNodes(pick, { enabled = false } = {}) {
  const nodes = [];
  const { record, guidance, date, newerPending = [] } = pick || {};
  if (!record) {
    if (!enabled || !newerPending.length) return null;
    nodes.push(el('p', 'fwd-idea-note', `Screener’s summary of the ${prettyDay(newerPending[0])} con-call is not saved yet. Its management guidance will appear here once it is.`));
    return nodes;
  }
  const source = el('p', 'fwd-idea-note fwd-guidance-source');
  source.append(document.createTextNode(`Copied from Screener’s AI summary of the ${prettyDay(date)} con-call · shown on screen only, not saved in the report. `));
  const href = summaryUrl(record.id);
  if (href) {
    const a = el('a', null, 'Open on Screener ↗');
    a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    source.append(a);
  }
  nodes.push(source);
  if (newerPending.length) nodes.push(el('p', 'fwd-idea-note', `The newer ${prettyDay(newerPending[0])} call’s summary is not saved yet.`));
  if (!guidance?.found) {
    nodes.push(el('p', 'fwd-guidance-verdict', 'No guidance given'));
    nodes.push(el('p', 'fwd-idea-note', 'Screener’s summary of this call has no guidance section.'));
    return nodes;
  }
  if (guidance.noneGiven) {
    nodes.push(el('p', 'fwd-guidance-verdict', 'No guidance given'));
    const said = [...guidance.quantitative, ...guidance.qualitative, ...guidance.general];
    if (said.length) nodes.push(...itemNodes(said));
    return nodes;
  }
  const split = guidance.quantitative.length || guidance.qualitative.length;
  const grid = el('div', 'fwd-guidance-grid');
  if (split) {
    grid.append(part('Quantitative', guidance.quantitative, 'No quantitative guidance given'));
    grid.append(part('Qualitative', guidance.qualitative, 'No qualitative guidance given'));
  }
  if (guidance.general.length) grid.append(part(split ? 'Other guidance' : 'Guidance', guidance.general, ''));
  nodes.push(grid);
  return nodes;
}

/**
 * Fill the box for `company` once the private reader answers. Returns a disposer. Stays hidden for a
 * reader who is not signed in or not authorised, and while collection is off with nothing saved.
 */
export function wireGuidance(root, company) {
  const section = root?.querySelector?.('[data-fwd-guidance]');
  const body = section?.querySelector('[data-fwd-guidance-body]');
  if (!section || !body || !company?.ticker) return () => {};
  let run = 0, disposed = false;
  const hide = () => { section.hidden = true; body.replaceChildren(); };
  const paint = async () => {
    const mine = ++run;
    const current = () => !disposed && mine === run && section.isConnected;
    if (!hostToken()) { hide(); return; }
    try {
      await summaries.refresh();
      if (!current()) return;
      if (!summaries.available()) { hide(); return; }
      if (!concalls.isLoaded()) await concalls.load();
      if (!current()) return;
      const candidates = guidanceCandidates(company.ticker, concalls.all()).slice(0, CALLS);
      const ids = [];
      for (const c of candidates) for (const id of c.ids) if (ids.length < MAX_IDS && !ids.includes(id)) ids.push(id);
      const enabled = summaries.status()?.enabled === true;
      if (!ids.length) {
        if (!enabled) { hide(); return; }
        body.replaceChildren(el('p', 'fwd-idea-note', 'No con-call with a Screener summary is on record for this company yet.'));
        section.hidden = false;
        return;
      }
      const records = new Map((await summaries.read(ids)).filter(Boolean).map((r) => [r.id, r]));
      if (!current()) return;
      const shown = candidates.filter((c) => c.ids.some((id) => ids.includes(id)));
      const nodes = guidanceNodes(pickGuidance(shown, records), { enabled });
      if (!nodes) { hide(); return; }
      body.replaceChildren(...nodes);
      section.hidden = false;
    } catch {
      if (current()) hide();
    }
  };
  // The box follows the reader: a summary saved while the popup is open (or a newer call's) is shown
  // without closing it. `start()` keeps the private reader's own minute checks running while it is open;
  // a repaint happens only when what the reader reports has changed.
  const sigOf = () => { const s = summaries.status(); return s ? JSON.stringify([s.enabled, s.reason || null, s.ready ?? null, s.readyIds?.length ?? null, s.discoveryStatus || null]) : ''; };
  let sig = null;
  const off = summaries.onChange(() => {
    if (!summaries.available()) { hide(); return; }
    const next = sigOf(); if (next === sig) return;
    sig = next; void paint();
  });
  const stop = typeof document !== 'undefined' ? summaries.start() : () => {};
  void paint().then(() => { sig = sigOf(); });
  return () => { disposed = true; off(); stop(); };
}
