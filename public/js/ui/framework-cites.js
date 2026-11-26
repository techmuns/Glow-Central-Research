// ui/framework-cites.js — how a Framework AI answer's cited sources are drawn. GLOW-OWNED.
//
// One renderer for both Framework popups (the read-only company drill and the scoring drill on the
// Framework grid), because two copies had already drifted: one laid its sources out with a gap and
// the other joined them with nothing, so "Screener fundamentals" and "Earnings-call highlights ·
// 2026-08-14" printed as one run-on string.
//
// Three rules:
//  1. Every source is its own item: a wrapping row with a gap and a thin rule between items, never
//     strings concatenated.
//  2. Only a source we can OPEN is drawn as a link. An http(s) url is linked as given. An earnings-
//     call citation carries no url by design (the evidence builder never passes the provider's link
//     to the model), so it is resolved here against the con-call feed the app already holds — the
//     SAME call (ticker and call date exactly), opening the same document the Con-call tab links
//     to. A call that cannot be matched is plain muted text, never link-coloured text that goes
//     nowhere: that is what read as a broken source.
//  3. Nothing is reworded. The model's label is kept, minus a call date it repeats from the
//     citation's own date (labels like "Earnings-call highlights 2026-07-24" printed the date
//     twice); duplicates are dropped.
//
// Every string is escaped: labels are model-produced text over document data.

import { escapeHtml } from '../core/dom.js';
import * as concalls from '../data/concall-scans.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DAY = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const isHttp = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

/** The call date a citation names: its own `date`, else an ISO date inside its label. */
function citeDay(c) {
  const d = String(c?.date || '').trim();
  if (ISO_DAY.test(d)) return d.match(ISO_DAY)[0];
  const m = String(c?.label || '').match(ISO_DAY);
  return m ? m[0] : null;
}

/** The label with any spelling of the citation's own date removed, so the date is printed once. */
export function citeLabel(c) {
  let label = String(c?.label || c?.kind || 'source').trim();
  const day = String(c?.date || '').match(ISO_DAY);
  if (day) {
    const [iso, y, mo, d] = day;
    const mon = MONTHS[Number(mo) - 1];
    const dd = String(Number(d));
    const forms = [iso]; // padded day before unpadded, so "07-Aug" is never cut to "0"
    if (mon) for (const dayForm of new Set([d, dd])) forms.push(`${dayForm} ${mon} ${y}`, `${dayForm}-${mon}-${y}`, `${dayForm} ${mon}, ${y}`);
    for (const f of forms) label = label.split(f).join(' ');
    label = label
      .replace(/\(\s*\)/g, ' ')                                  // "( )" a date was the whole of
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,)])/g, '$1')
      .replace(/(\s[—–\-·])(?:\s[—–\-·])+(?=\s)/g, '$1')            // "name — - rest" → "name — rest"
      .replace(/^\s*[—–\-·,:]+\s+/, '')                               // a separator left leading
      .replace(/\s+[—–\-·,:]+\s*$/, '')                               // or trailing ("name —")
      .trim();
  }
  return label || String(c?.kind || 'source');
}

/** The document of the earnings call a citation names, from the con-call feed this app holds:
 *  the same company and the same call date, or null. Never a different call of the same company.
 *  `rows` defaults to the feed the app holds; a test passes its own. */
export function concallDocUrl(ticker, day, rows = null) {
  const t = String(ticker || '').toUpperCase();
  if (!t || !day) return null;
  if (!Array.isArray(rows)) { try { rows = concalls.all() || []; } catch { rows = []; } }
  for (const r of rows) {
    if (String(r?.ticker || '').toUpperCase() !== t) continue;
    if ((r.date || String(r.when || '').slice(0, 10)) !== day) continue;
    const url = isHttp(r.transcriptUrl) ? r.transcriptUrl : isHttp(r.pptUrl) ? r.pptUrl : null;
    if (url) return url;
  }
  return null;
}

/** Where a citation opens, or null when nothing honest can be opened. */
function citeHref(c, ticker) {
  if (isHttp(c?.url)) return c.url;
  if (c?.kind === 'concall') return concallDocUrl(ticker, citeDay(c));
  return null;
}

function itemHtml(c, ticker) {
  const label = citeLabel(c);
  const day = citeDay(c);
  const date = c?.date ? String(c.date) : '';
  const txt = `${escapeHtml(label)}${date ? `<span class="fw-cite-date"> · ${escapeHtml(date)}</span>` : ''}`;
  const href = citeHref(c, ticker);
  if (href) {
    const title = c?.kind === 'concall'
      ? `Opens the ${day || ''} earnings-call document at the research provider`.replace(/\s{2,}/g, ' ')
      : `Opens ${label}`;
    return `<a class="fw-cite" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(title)}">${txt}</a>`;
  }
  // A con-call citation the feed has not loaded yet is marked so it can be upgraded in place once
  // it does (`upgradeCites`); anything else unlinkable is plain text.
  const pending = c?.kind === 'concall' && ticker && day && !concalls.isLoaded()
    ? ` data-fw-cite-call="${escapeHtml(String(ticker).toUpperCase())}|${escapeHtml(day)}" data-fw-cite-label="${escapeHtml(label)}"`
    : '';
  const why = c?.kind === 'concall' ? 'This call is not in the con-call feed held here, so there is no document to open' : 'This source carries no link';
  return `<span class="fw-cite fw-cite-plain"${pending} title="${escapeHtml(why)}">${txt}</span>`;
}

/** The cited sources as separate items (no "Sources:" prefix), duplicates dropped. Trusted markup. */
export function citeListHtml(cites, { ticker = null } = {}) {
  const seen = new Set();
  const items = [];
  for (const c of Array.isArray(cites) ? cites : []) {
    if (!c) continue;
    const key = [c.kind, citeLabel(c).toLowerCase(), c.date || '', isHttp(c.url) ? c.url : ''].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(itemHtml(c, ticker));
  }
  // A thin rule between items, not a "·": the date inside an item is already set off by one.
  return items.join('<span class="fw-cite-sep" aria-hidden="true"></span>');
}

/** A whole "Sources: …" line, or '' when there are none. `cls` is the paragraph's class. */
export function citesLine(cites, { ticker = null, cls = 'fwd-cites' } = {}) {
  const list = citeListHtml(cites, { ticker });
  return list ? `<p class="${cls}"><span class="fw-cites-k">Sources:</span>${list}</p>` : '';
}

/** Once the con-call feed is available, turn any con-call citation drawn before it loaded into the
 *  link it should have been. Loads the feed only when such a citation is on screen (the feed is
 *  normally already held — the app-wide watcher keeps it). Safe to call on any root. */
export function upgradeCites(root) {
  const pending = root ? [...root.querySelectorAll('[data-fw-cite-call]')] : [];
  if (!pending.length) return;
  const apply = () => {
    for (const el of pending) {
      if (!el.isConnected) continue;
      const [ticker, day] = String(el.dataset.fwCiteCall || '').split('|');
      const href = concallDocUrl(ticker, day);
      if (!href) { el.removeAttribute('data-fw-cite-call'); continue; }
      const a = document.createElement('a');
      a.className = 'fw-cite';
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = `Opens the ${day} earnings-call document at the research provider`;
      a.innerHTML = el.innerHTML; // our own escaped markup, moved as is
      el.replaceWith(a);
    }
  };
  Promise.resolve(concalls.isLoaded() ? null : concalls.load()).then(apply, () => {
    for (const el of pending) el.removeAttribute?.('data-fw-cite-call');
  });
}
