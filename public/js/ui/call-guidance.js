// ui/call-guidance.js — "Management guidance" in the 5-Minute Idea popup, read from the company's own
// con-call transcript (data/call-reading.js). GLOW-OWNED.
//
// Client call, Dec 2026 (Pratik): the guidance in two parts, with numbers and without, "for which year",
// and "no guidance given" where there is none. The transcript is a public exchange filing, so this box
// serves any company with one, may be saved for the desk and goes into the PDF. Screener's own summary is
// paid text and stays in its own on-screen box (ui/management-guidance.js).
//
//   saved        → drawn at once, for free;
//   not read yet → one button. Opening the popup never spends a model call; pressing it, or writing the
//                  5-Minute Idea, reads the transcript once and saves it for everyone;
//   not possible → the reason in words, with the link to the transcript where there is one.
// "No guidance given" is printed only for a transcript that was read whole and holds none.
// Everything is drawn with textContent: this is text a model produced from an outside document.
import * as calls from '../data/call-reading.js';
import * as concalls from '../data/concall-scans.js';
import { callReadingReason, noGuidance } from '../data/call-reading-shared.js';

export function callGuidanceHtml(ticker) {
  if (!ticker) return '';
  return '<section class="fwd-guidance fwd-call" data-fwd-call data-state="checking" hidden><div class="fwd-sh">Management guidance <span class="fwd-ai-tag">AI</span></div><div data-fwd-call-body aria-live="polite"></div></section>';
}

const prettyDay = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? String(iso || '') : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
// The page link carries management's words on hover; `#page` opens a PDF at that page.
function pageLink(item, url) {
  if (!item.page) return null;
  const a = el('a', 'fwd-call-page', `p${item.page}`);
  a.href = `${url}${url.includes('#') ? '' : `#page=${item.page}`}`;
  a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.title = `“${item.quote}”`;
  a.setAttribute('aria-label', `Page ${item.page} of the transcript`);
  return a;
}
const words = (item) => el('div', 'fwd-call-words', `“${item.quote}”`);
const part = (title, cls = '') => { const box = el('div', `fwd-guidance-part ${cls}`.trim()); box.append(el('div', 'fwd-guidance-label', title)); return box; };
const none = (text) => el('p', 'fwd-guidance-none', text);

function withNumbers(items, url) {
  const box = part('Quantitative guidance', 'fwd-call-numbers');
  if (!items.length) { box.append(none('No quantitative guidance given')); return box; }
  const table = el('table', 'fwd-guidance-table'), head = el('tr'), body = el('tbody');
  for (const h of ['What', 'Guidance', 'For when']) { const th = el('th', null, h); th.scope = 'col'; head.append(th); }
  const thead = el('thead'); thead.append(head);
  for (const i of items) {
    const tr = el('tr'), what = el('td', null, i.metric), target = el('td', 'fwd-call-target', i.target), when = el('td', null, i.period);
    what.append(words(i));
    const link = pageLink(i, url); if (link) when.append(' ', link);
    tr.append(what, target, when); body.append(tr);
  }
  table.append(thead, body);
  const scroll = el('div', 'fwd-call-scroll'); scroll.append(table); box.append(scroll);
  return box;
}

function withoutNumbers(items, url) {
  const box = part('Qualitative guidance');
  if (!items.length) { box.append(none('No qualitative guidance given')); return box; }
  const list = el('ul', 'fwd-guidance-points');
  for (const i of items) {
    const li = el('li'), lead = el('strong', null, `${i.topic}: `);
    li.append(lead, i.statement);
    if (!/^not stated$/i.test(i.period)) li.append(el('span', 'fwd-call-when', ` · ${i.period}`));
    const link = pageLink(i, url); if (link) li.append(' ', link);
    li.append(words(i)); list.append(li);
  }
  box.append(list);
  return box;
}

const transcriptLink = (url, text = 'Open the transcript ↗') => { const a = el('a', null, text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };

/** The box for a ready reading, as DOM nodes. Exported for the tests. */
export function readingNodes(reading, transcript) {
  const url = transcript.url, nodes = [];
  const source = el('p', 'fwd-idea-note fwd-guidance-source', `${reading.period ? `${reading.period} con-call` : 'Con-call'}${reading.callDate ? `, ${prettyDay(reading.callDate)}` : ''} · read by AI from the company’s own transcript · `);
  source.append(transcriptLink(url));
  nodes.push(source);
  if (transcript.newerCall) nodes.push(el('p', 'fwd-idea-note', `A later call (${prettyDay(transcript.newerCall)}) is on record, but its transcript has not been filed yet.`));
  if (noGuidance(reading)) {
    nodes.push(el('p', 'fwd-guidance-verdict', 'No guidance given'), el('p', 'fwd-idea-note', 'The whole transcript was read and management gave no guidance on this call.'));
    return nodes;
  }
  const grid = el('div', 'fwd-guidance-grid fwd-call-grid');
  grid.append(withNumbers(reading.guidance.quantitative, url), withoutNumbers(reading.guidance.qualitative, url));
  const toggle = el('button', 'fwd-regen fwd-call-toggle', 'Show management’s words');
  toggle.type = 'button';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.addEventListener('click', () => {
    const on = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(on));
    toggle.textContent = on ? 'Hide management’s words' : 'Show management’s words';
    grid.dataset.words = on ? 'on' : 'off';
  });
  nodes.push(grid, toggle);
  return nodes;
}

/** Fill the box for `company` and keep it in step with a report being written. Returns a disposer. */
export function wireCallGuidance(root, company) {
  const section = root?.querySelector?.('[data-fwd-call]');
  const body = section?.querySelector('[data-fwd-call-body]');
  if (!section || !body || !company?.ticker) return () => {};
  const ticker = String(company.ticker).toUpperCase();
  let disposed = false, run = 0;
  const draw = (state, ...nodes) => { section.dataset.state = state; body.replaceChildren(...nodes.filter(Boolean)); section.hidden = false; };
  const button = (label) => { const b = el('button', 'fwd-run fwd-call-run', label); b.type = 'button'; b.setAttribute('data-fwd-call-read', ''); b.addEventListener('click', read); return b; };
  const busy = (transcript) => { const p = el('p', 'fwd-idea-note', 'Reading the whole transcript now — about a minute. It is saved for everyone when it finishes. '); if (transcript) p.append(transcriptLink(transcript.url)); draw('reading', p); };
  const show = (res) => {
    const t = res.transcript;
    if (res.state === 'no-reader') { section.hidden = true; return undefined; }
    if (res.state === 'ready') return draw('ready', ...readingNodes(res.reading, t));
    if (res.state === 'no-transcript') return draw('none', el('p', 'fwd-idea-note', callReadingReason(res.reason)));
    if (res.state === 'none' && res.inProgress) return busy(t);
    if (res.state === 'none') {
      const p = el('p', 'fwd-idea-note', `The latest transcript on record was filed on ${prettyDay(t.date)}. It has not been read yet. `); p.append(transcriptLink(t.url));
      return draw('unread', p, button('Read guidance from this call →'));
    }
    const p = el('p', 'fwd-idea-note', `${callReadingReason(res.reason)} `); if (t) p.append(transcriptLink(t.url));
    const final = ['unsupported-source', 'no-document', 'too-large', 'issuer-mismatch', 'no-key', 'budget', 'retry-exhausted'].includes(res.reason);
    return draw('failed', p, final ? null : button('Try again'));
  };
  async function read() {
    const mine = ++run;
    busy(null);
    const res = await calls.readCall(company).catch(() => ({ state: 'failed', reason: 'read-unavailable', transcript: null }));
    if (!disposed && mine === run && section.isConnected) show(res);
  }
  const paint = async () => {
    const mine = ++run;
    const res = await calls.savedCall(company).catch(() => null);
    if (disposed || mine !== run || !section.isConnected) return;
    if (!res) { section.hidden = true; return; }
    show(res);
  };
  // Writing the 5-Minute Idea reads the transcript too: follow it rather than offering the button again.
  const off = calls.onChange((t) => { if (t === ticker) void paint(); });
  // A transcript that reaches the con-call feed while the popup is open is offered without reopening it.
  const offFeed = concalls.onChange(() => { if (section.dataset.state === 'none') void paint(); });
  void paint();
  return () => { disposed = true; off(); offFeed(); };
}
