// THE PRIVATE COMPANY POPUP (GLOW-OWNED, 9 December 2026). The founder's ask: a centred, colourful,
// well-structured popup instead of the side panel — what the company does, its business model and its
// competitors from an AI lookup that runs on the click, the data we already hold shown at once, and a big
// Refresh button. The AI half comes from data/private-company-ai.js and is labelled as an AI reading,
// with the sources it read listed and numbered; the captured half (rounds, sector news, the record) is
// built by tabs/private-market-news.js and passed in.
import { escapeHtml as esc } from '../core/dom.js';
import { avatarFor } from './visual.js';

const KIND_LABEL = { private: 'Private', listed: 'Listed', global: 'Global' };
const relTime = (iso) => {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};
const safeLink = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

function cites(nums, sources) {
  const list = (nums || []).map((n) => sources.find((s) => s.n === n)).filter(Boolean);
  if (!list.length) return '';
  return `<span class="pcp-cites">${list.map((s) => { const u = safeLink(s.url); return u ? `<a data-norow href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(`${s.publisher || ''} · ${s.title || ''}`)}">${s.n}</a>` : `<span title="${esc(`${s.publisher || ''} · ${s.title || ''}`)}">${s.n}</span>`; }).join('')}</span>`;
}
const basisNote = (nums) => (nums?.length ? '' : '<span class="pcp-basis" title="Not in the sources the server fetched; written from Claude’s own knowledge. Check before relying on it.">Claude’s own knowledge</span>');

/** The status line + Refresh button in the header, redrawn as the AI state moves. */
export function refreshControlHtml(ai) {
  const st = ai?.state || 'idle';
  const busy = st === 'generating' || st === 'loading';
  const when = ai?.entry?.generatedAt ? `AI read ${relTime(ai.entry.generatedAt)}` : '';
  const note = busy ? (st === 'loading' ? 'Opening…' : 'Looking up live…')
    : ai?.refreshFailed ? 'Refresh failed — showing the last AI read'
    : ai?.cooldownMs ? `${when} · just refreshed` : when;
  return `<div class="pcp-refresh" data-pcp-refresh-wrap>
    <button type="button" class="pcp-refresh-btn${busy ? ' is-busy' : ''}" data-pcp-refresh ${busy || st === 'no-worker' ? 'disabled' : ''} aria-live="polite">
      <span class="pcp-refresh-icon" aria-hidden="true">↻</span>${busy ? 'Refreshing…' : 'Refresh'}</button>
    ${note ? `<span class="pcp-refresh-note">${esc(note)}</span>` : ''}</div>`;
}

/** The AI "What it does" card: description, business model, customers, highlights. */
export function aboutCardHtml(ai, fallbackDescription) {
  const entry = ai?.entry, p = entry?.profile, sources = entry?.sources || [];
  const st = ai?.state || 'idle';
  if (!p) {
    const head = '<h3 class="pcp-h">What it does</h3>';
    const fallback = fallbackDescription ? `<p class="pcp-lead">${esc(fallbackDescription)}</p><p class="pcp-muted">From the company’s own website / Wikipedia, captured earlier.</p>` : '';
    if (st === 'failed') return `<section class="pcp-card" data-pcp-about>${head}${fallback}<p class="pcp-warn">The AI lookup could not finish (${esc(ai.reason || 'error')}). Press Refresh to try again.</p></section>`;
    if (st === 'no-worker') return `<section class="pcp-card" data-pcp-about>${head}${fallback || '<p class="pcp-muted">The AI lookup runs on the live dashboard.</p>'}</section>`;
    return `<section class="pcp-card" data-pcp-about>${head}${fallback}
      <div class="pcp-thinking"><span class="pcp-spark" aria-hidden="true"></span>Claude is reading the latest news, the company’s website and Wikipedia… usually about 20 seconds.</div>
      <div class="pcp-skel"><i></i><i></i><i style="width:62%"></i></div></section>`;
  }
  const facts = [['Business model', p.businessModel, entry.profile.basis?.businessModel], ['Customers', p.customers, null]]
    .filter(([, v]) => v).map(([label, v, basis]) => `<div class="pcp-fact"><dt>${esc(label)}</dt><dd>${esc(v)}${basis ? ` ${cites(basis, sources)}` : ''}</dd></div>`).join('');
  const highlights = p.highlights?.length ? `<h4 class="pcp-h4">Recent developments</h4><ul class="pcp-list">${p.highlights.map((h) => `<li>${esc(h.text)} ${cites(h.sources, sources)}</li>`).join('')}</ul>` : '';
  const conf = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence — little public information' }[p.confidence] || '';
  return `<section class="pcp-card pcp-card-ai" data-pcp-about>
    <div class="pcp-card-top"><h3 class="pcp-h">What it does</h3><span class="pcp-ai-tag" title="Written by Claude from the sources listed at the bottom; not checked by a person.">AI reading</span></div>
    <p class="pcp-lead">${esc(p.description)} ${cites(p.basis?.description, sources)} ${basisNote(p.basis?.description)}</p>
    ${facts ? `<dl class="pcp-facts">${facts}</dl>` : ''}
    ${highlights}
    <p class="pcp-muted">${esc(conf)}${p.founders?.length ? ` · Founders: ${esc(p.founders.join(', '))}` : ''}</p></section>`;
}

/** The competitors table from the AI lookup. */
export function aiPeersHtml(ai) {
  const entry = ai?.entry, p = entry?.profile;
  if (!p) {
    const st = ai?.state || 'idle';
    const body = st === 'failed' || st === 'no-worker' ? '<p class="pcp-muted">Competitors appear here once the AI lookup runs.</p>' : '<div class="pcp-skel"><i></i><i></i><i></i></div>';
    return `<section class="pcp-card" data-pcp-peers><h3 class="pcp-h">Competitors &amp; peers</h3>${body}</section>`;
  }
  if (!p.peers.length) return `<section class="pcp-card" data-pcp-peers><h3 class="pcp-h">Competitors &amp; peers</h3><p class="pcp-muted">The lookup found no clear competitor for this company.</p></section>`;
  const row = (q, i) => `<tr><td class="pcp-num">${i + 1}</td><td><strong>${esc(q.name)}</strong>${q.country ? `<span class="pcp-sub">${esc(q.country)}</span>` : ''}</td>
    <td><span class="pcp-pill pcp-pill-${esc(q.kind)}">${esc(KIND_LABEL[q.kind] || q.kind)}</span></td>
    <td>${esc(q.whatTheyDo || '—')}</td><td class="pcp-why">${esc(q.whySimilar || '—')}</td></tr>`;
  return `<section class="pcp-card" data-pcp-peers>
    <div class="pcp-card-top"><h3 class="pcp-h">Competitors &amp; peers</h3><span class="pcp-ai-tag">AI reading</span></div>
    <div class="pcp-table-wrap"><table class="pcp-table"><thead><tr><th scope="col">#</th><th scope="col">Company</th><th scope="col">Type</th><th scope="col">What they do</th><th scope="col">Why similar</th></tr></thead>
    <tbody>${p.peers.map(row).join('')}</tbody></table></div>
    <p class="pcp-muted">${basisNote(p.basis?.peers) || `From the sources ${cites(p.basis?.peers, entry.sources)}`} · closest first.</p></section>`;
}

/** The numbered list of what the AI read, so every claim can be checked. */
export function sourcesHtml(ai) {
  const entry = ai?.entry;
  if (!entry?.sources?.length) return '';
  const g = entry.grounding || {};
  const counts = [g.news && `${g.news} news`, g.web && `${g.web} web`, g.wikipedia && 'Wikipedia', g.website && 'company website', g.round && `${g.round} captured round${g.round > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  return `<details class="pcp-card pcp-sources" data-pcp-sources><summary><h3 class="pcp-h">What the AI read</h3><span class="pcp-muted">${esc(counts)}</span></summary>
    <ol>${entry.sources.map((s) => { const u = safeLink(s.url); return `<li><span class="pcp-src-n">${s.n}</span>${u ? `<a data-norow href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.publisher)}</a>` : esc(s.title || s.publisher)}<span class="pcp-sub">${esc([s.publisher, s.date].filter(Boolean).join(' · '))}</span></li>`; }).join('')}</ol>
    <p class="pcp-muted">Written by Claude (${esc(entry.model || 'AI')}) on ${esc(new Date(entry.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }))} IST. Saved for everyone; Refresh runs it again.</p></details>`;
}

/** City and founding year from the AI reading, as chips beside the captured ones. */
export function aiChipsHtml(ai) {
  const p = ai?.entry?.profile;
  if (!p) return '';
  return [p.headquarters && `📍 ${p.headquarters}`, p.founded && `Founded ${p.founded}`].filter(Boolean).map((c) => `<span class="pcp-chip pcp-chip-ai" title="From the AI reading">${esc(c)}</span>`).join('');
}

/** The whole popup. `parts` carries the captured HTML the tab builds (rounds, peers, news, record). */
export function companyPopupHtml({ name, chips = [], tiles = [], site = null, ai, fallbackDescription = '', parts = {} }) {
  const av = avatarFor(name);
  const siteLink = safeLink(site);
  // One chip per label: a deal's sector and its business model can both read "D2C".
  const seen = new Set();
  chips = chips.filter((c) => { const k = String(c ?? '').trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  return `<div class="pcp" data-pcp="${esc(name)}">
    <header class="pcp-hero">
      <button type="button" class="pcp-x" data-modal-close aria-label="Close">×</button>
      <div class="pcp-hero-id">
        <span class="pcp-avatar bg-gradient-to-br ${av.color}">${esc(av.initials)}</span>
        <div><h2 class="pcp-title">${esc(name)}</h2>
          <div class="pcp-chips" data-pcp-chips>${chips.map((c) => `<span class="pcp-chip">${esc(c)}</span>`).join('')}<span class="pcp-aichips" data-pcp-aichips>${aiChipsHtml(ai)}</span>${siteLink ? `<a class="pcp-chip pcp-chip-link" data-norow href="${esc(siteLink)}" target="_blank" rel="noopener noreferrer">${esc(new URL(siteLink).hostname.replace(/^www\./, ''))} ↗</a>` : ''}</div></div>
      </div>
      <div data-pcp-refresh-slot>${refreshControlHtml(ai)}</div>
    </header>
    <div class="pcp-body">
      ${tiles.length ? `<div class="pcp-tiles">${tiles.map((t) => `<div class="pcp-tile"><span>${esc(t.label)}</span><strong>${esc(t.value)}</strong>${t.sub ? `<em>${esc(t.sub)}</em>` : ''}</div>`).join('')}</div>` : ''}
      <div class="pcp-grid">
        <div class="pcp-main">
          <div data-pcp-about-slot>${aboutCardHtml(ai, fallbackDescription)}</div>
          <div data-pcp-peers-slot>${aiPeersHtml(ai)}</div>
          ${parts.rounds || ''}
          ${parts.capturedPeers || ''}
        </div>
        <aside class="pcp-side">
          ${parts.news || ''}
          <div data-pcp-sources-slot>${sourcesHtml(ai)}</div>
          ${parts.record || ''}
        </aside>
      </div>
    </div></div>`;
}

/** Redraw only the AI-driven slots of an open popup (keeps the reader's scroll position). */
export function repaintAi(root, ai, fallbackDescription) {
  if (!root) return;
  const put = (sel, html) => { const el = root.querySelector(sel); if (el) el.innerHTML = html; };
  put('[data-pcp-refresh-slot]', refreshControlHtml(ai));
  put('[data-pcp-aichips]', aiChipsHtml(ai));
  put('[data-pcp-about-slot]', aboutCardHtml(ai, fallbackDescription));
  put('[data-pcp-peers-slot]', aiPeersHtml(ai));
  put('[data-pcp-sources-slot]', sourcesHtml(ai));
}
