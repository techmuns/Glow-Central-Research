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
//     to the model), so it is resolved here against the con-call feed the app already holds,
//     opening the same document the Con-call tab links to — and only the EXACT document: the one
//     the citation's `doc` key names (written by the answer runner from the evidence it was given),
//     else the one document that company holds for that call date. Where the date alone names two
//     documents (SUPRIYA's 14 Aug 2026 call is analysed twice, under two keys) and the citation
//     does not say which, nothing is linked: a claim must never open a different source document.
//     A citation that cannot be matched is plain muted text, never link-coloured text that goes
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

// A con-call row's document key — the provider's own file name for the call document, the identity
// the con-call feed keys its rows on (two analyses of one call are two keys). Compared without ".pdf".
const docKeyOf = (v) => String(v || '').trim().replace(/\.pdf$/i, '');
const rowDocKey = (r) => docKeyOf(r?.ssUrl || r?.pptSsUrl);
const rowDocUrl = (r) => (isHttp(r?.transcriptUrl) ? r.transcriptUrl : isHttp(r?.pptUrl) ? r.pptUrl : null);

/** Which document of which call a con-call citation opens, from the con-call feed this app holds.
 *  Returns { url, status }: 'matched' (one exact document), 'ambiguous' (the date names several
 *  documents and the citation does not say which), or 'missing'. With a `doc` key only that document
 *  matches — never another one of the same date; without one, the date must name exactly one
 *  document and no same-date row may be keyless (it could be the cited one, the runner's rule in
 *  `attachCallDocuments`). Never a different call or company. `rows` defaults to the held feed; a test passes its own. */
export function resolveConcallDoc(ticker, day, { doc = null, rows = null } = {}) {
  const t = String(ticker || '').toUpperCase();
  if (!t || !day) return { url: null, status: 'missing' };
  if (!Array.isArray(rows)) { try { rows = concalls.all() || []; } catch { rows = []; } }
  const docs = new Map(); // document key -> url, for this company's call on this date
  let keyless = false;    // a same-date row naming no document could be the one the citation came from
  for (const r of rows) {
    if (String(r?.ticker || '').toUpperCase() !== t) continue;
    if ((r.date || String(r.when || '').slice(0, 10)) !== day) continue;
    const key = rowDocKey(r);
    const url = rowDocUrl(r);
    if (!key || !url) { keyless = true; continue; }
    if (!docs.has(key)) docs.set(key, url);
  }
  const want = docKeyOf(doc);
  if (want) return docs.has(want) ? { url: docs.get(want), status: 'matched' } : { url: null, status: 'missing' };
  if (docs.size === 1 && !keyless) return { url: [...docs.values()][0], status: 'matched' };
  return { url: null, status: docs.size > 1 || (docs.size && keyless) ? 'ambiguous' : 'missing' };
}

/** The url `resolveConcallDoc` matched, or null. */
export function concallDocUrl(ticker, day, rows = null, doc = null) {
  return resolveConcallDoc(ticker, day, { doc, rows }).url;
}

/** Where a citation opens: { href, status } — href null when nothing honest can be opened. */
function citeTarget(c, ticker) {
  if (isHttp(c?.url)) return { href: c.url, status: 'matched' };
  if (c?.kind === 'concall') {
    const { url, status } = resolveConcallDoc(ticker, citeDay(c), { doc: c?.doc || null });
    return { href: url, status };
  }
  return { href: null, status: 'missing' };
}

const PLAIN_WHY = {
  ambiguous: 'This company holds more than one document for this call and the citation does not say which, so none is linked — open the call from the Con-call tab',
  missing: 'This call is not in the con-call feed held here, so there is no document to open',
};

function itemHtml(c, ticker) {
  const label = citeLabel(c);
  const day = citeDay(c);
  const date = c?.date ? String(c.date) : '';
  const txt = `${escapeHtml(label)}${date ? `<span class="fw-cite-date"> · ${escapeHtml(date)}</span>` : ''}`;
  const { href, status } = citeTarget(c, ticker);
  if (href) {
    const title = c?.kind === 'concall'
      ? `Opens the ${day || ''} earnings-call document at the research provider`.replace(/\s{2,}/g, ' ')
      : `Opens ${label}`;
    return `<a class="fw-cite" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(title)}">${txt}</a>`;
  }
  // A con-call citation the feed has not loaded yet is marked so it can be upgraded in place once
  // it does (`upgradeCites`); anything else unlinkable is plain text.
  const pending = c?.kind === 'concall' && ticker && day && !concalls.isLoaded()
    ? ` data-fw-cite-call="${escapeHtml(String(ticker).toUpperCase())}|${escapeHtml(day)}|${escapeHtml(docKeyOf(c?.doc))}"`
    : '';
  const why = c?.kind === 'concall' ? (PLAIN_WHY[status] || PLAIN_WHY.missing) : 'This source carries no link';
  return `<span class="fw-cite fw-cite-plain"${pending} title="${escapeHtml(why)}">${txt}</span>`;
}

/** The cited sources as separate items (no "Sources:" prefix), duplicates dropped. Trusted markup. */
export function citeListHtml(cites, { ticker = null } = {}) {
  const seen = new Set();
  const items = [];
  for (const c of Array.isArray(cites) ? cites : []) {
    if (!c) continue;
    const key = [c.kind, citeLabel(c).toLowerCase(), c.date || '', isHttp(c.url) ? c.url : '', docKeyOf(c.doc)].join('|');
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
      const [ticker, day, doc] = String(el.dataset.fwCiteCall || '').split('|');
      const { url: href, status } = resolveConcallDoc(ticker, day, { doc: doc || null });
      if (!href) {
        el.removeAttribute('data-fw-cite-call');
        el.title = PLAIN_WHY[status] || PLAIN_WHY.missing;
        continue;
      }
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
