// ui/idea-thumb.js — H5 (client call, Dec 2026): "I found this using the system and we said thumbs up."
//
// One 👍 per company, shared by the whole desk: it is the `idea` field on the shared Framework record
// (/api/framework), so every reader sees the same mark with the name of whoever made it and when.
// The name is asked INLINE (this sits inside the company popup, and a second popup would replace it):
// a device that already knows its name marks in one click; one that does not shows a small name box
// with the desk's names to pick from. Removing the mark is one click. Nothing here scores a company.
import { escapeHtml } from '../core/dom.js';
import { record, editFramework, onFrameworkChange, loadFramework } from '../core/framework.js';
import { frameworkKey, IDEA_FIELD, editedLabel } from '../data/framework-shared.js';
import * as people from '../core/watchlist-people.js';

export const ideaKey = (key) => frameworkKey(key);
/** The shared mark for a company ({ value:'up', by, at, pending }) or null. */
export function ideaCell(key) {
  const k = ideaKey(key);
  const cell = k ? record().cellFor(k, IDEA_FIELD) : null;
  return cell?.value === 'up' ? cell : null;
}
export const ideaMarked = (key) => !!ideaCell(key);
const shortWhen = (at) => (at && Number.isFinite(Date.parse(at))
  ? new Date(at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '');
/** "👍 Idea · Pratik · 7 Dec 2026" — the one wording used on the button, the table and the export. */
export function ideaLabel(cell) {
  if (!cell) return '';
  return ['👍 Idea', cell.by || null, cell.pending ? 'not yet shared' : shortWhen(cell.at)].filter(Boolean).join(' · ');
}

export function thumbHtml(key) {
  return `<div class="idea-thumb" data-idea-thumb="${escapeHtml(ideaKey(key) || '')}">${innerHtml(key, false)}</div>`;
}

function innerHtml(key, asking) {
  const k = ideaKey(key);
  if (!k) return '';
  const cell = ideaCell(k);
  if (cell) {
    return `<button type="button" class="idea-thumb-btn idea-thumb-on" data-idea-act="clear" aria-pressed="true"
      title="${escapeHtml(editedLabel(cell))} — click to remove the 👍">${escapeHtml(ideaLabel(cell))}</button>`;
  }
  if (!asking) {
    return `<button type="button" class="idea-thumb-btn" data-idea-act="mark" aria-pressed="false"
      title="Mark this as an idea the desk found through the system — everyone sees it, with your name">👍 Idea found via the system</button>`;
  }
  const roster = people.roster();
  const opts = roster.map((p) => `<option value="${escapeHtml(p.name)}">`).join('');
  return `<form class="idea-thumb-ask" data-idea-ask>
    <label><span>Who is marking this?</span>
      <input type="text" data-idea-name list="idea-thumb-people" maxlength="60" autocomplete="name" placeholder="Your name" required></label>
    <datalist id="idea-thumb-people">${opts}</datalist>
    <button type="submit" class="idea-thumb-btn idea-thumb-go">👍 Mark</button>
    <button type="button" class="idea-thumb-btn" data-idea-act="cancel">Cancel</button>
  </form>`;
}

/** Wire every 👍 control inside `root`. Returns a disposer. */
export function wireThumbs(root, { onChange = null } = {}) {
  const hosts = () => [...root.querySelectorAll('[data-idea-thumb]')];
  let asking = null;
  const paint = () => {
    for (const host of hosts()) {
      const k = host.dataset.ideaThumb;
      host.innerHTML = innerHtml(k, asking === k);
      host.querySelector('[data-idea-name]')?.focus();
    }
  };
  const send = async (intent) => {
    await editFramework([intent]);
    paint();
    try { onChange?.(); } catch {}
  };
  const mark = (k, name) => {
    const by = people.remember(name) || people.me();
    if (!by) return;
    asking = null;
    void send({ op: 'set', key: k, field: IDEA_FIELD, value: 'up', by });
  };
  const onClick = (e) => {
    const btn = e.target.closest('[data-idea-act]');
    const host = btn?.closest('[data-idea-thumb]');
    if (!btn || !host || !root.contains(host)) return;
    const k = host.dataset.ideaThumb, act = btn.dataset.ideaAct;
    if (act === 'mark') { const me = people.me(); if (me) mark(k, me); else { asking = k; paint(); } }
    else if (act === 'cancel') { asking = null; paint(); }
    else if (act === 'clear') { void send({ op: 'clear', key: k, field: IDEA_FIELD, by: people.me() || null }); }
  };
  const onSubmit = (e) => {
    const form = e.target.closest('[data-idea-ask]');
    if (!form || !root.contains(form)) return;
    e.preventDefault();
    const host = form.closest('[data-idea-thumb]');
    const name = form.querySelector('[data-idea-name]')?.value || '';
    if (host && name.trim()) mark(host.dataset.ideaThumb, name);
  };
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  const off = onFrameworkChange(() => { if (!asking) paint(); });
  loadFramework().then(() => { if (!asking) paint(); }).catch(() => {});
  return () => { root.removeEventListener('click', onClick); root.removeEventListener('submit', onSubmit); off(); };
}
