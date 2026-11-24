// tabs/framework.js — THE DESK'S SCORING FRAMEWORK. GLOW-OWNED.
//
// Every company in the tracked universe, scored on the desk's own rubric: five criteria at 0/1/2 with
// a one-line rationale each, plus a Governance Pass/Fail GATE. The rubric and the company list are
// DATA (public/data/framework.json, built from the workbook by scripts/build-framework.mjs); the
// scores are typed by the desk and SHARED across it (core/framework.js → /api/framework), exactly
// like the Portfolio/Watchlist research sheet. Every criterion is AUTO-SCORED from the funnel
// fundamentals (data/framework-autoscore.js) so the grid is never blank — the desk's typed score
// always overrides, and no maximum is hardcoded: the Total is out of (criteria × 2), from the rubric.
//
// The table is the overview — search, sort by any criterion or the Total, export. Scoring happens in
// the drill, with each criterion's 0/1/2 definition in front of the reader, because a score is only
// meaningful read against its rubric. A missing score is "not yet", never a zero.

import { TAB_META } from './catalog.js';
import { sectionHead, scoreTable, openModal, pendingPanel } from '../ui/screener.js';
import { escapeHtml } from '../core/dom.js';
import { revalidatedJson } from '../core/store.js';
import { loadFramework, editFramework, refreshFramework, record } from '../core/framework.js';
import { frameworkRows, rankRows, rubricOf, maxScore } from '../data/framework-rows.js';
import { autoScoreIndex } from '../data/framework-autoscore.js';
import { screenerBestStocks } from '../data/funnel.js';
import { CLIENT_VIEW, SCREENER_VIEW, viewSwitchHtml } from './framework-views.js';

export const meta = TAB_META.framework;

let framework = null; // framework.json (rubric + company list)
let autoIndex = null; // ticker → deterministic PROXY scores (data/framework-autoscore.js)
let aiAnswers = null; // company key → AI-read answers (data/framework-answers.json → companies), or null
let funnelCompanies = null; // the raw funnel-fundamentals rows, for the Screener best-stocks view
let viewMode = CLIENT_VIEW; // 'client' (the uploaded list) | 'screener' (the funnel's best stocks)
let table = null;
let ctxRef = null;
let loadError = false;

// The active view's framework object: the client's own list, or the Screener's best stocks (the funnel
// survivors) scored on the SAME rubric. Survivors are keyed by ticker, exactly like the resolved client
// companies, so the shared autoscore and the AI answers join them with no special-casing.
function activeFramework() {
  if (viewMode === SCREENER_VIEW) {
    const survivors = (funnelCompanies ? screenerBestStocks(funnelCompanies) : [])
      .filter((s) => s.ticker)
      .map((s) => ({ key: String(s.ticker).toUpperCase(), name: s.name || s.ticker, ticker: String(s.ticker).toUpperCase(), sector: s.sector || s.broadSector || null }));
    return { ...framework, companies: survivors };
  }
  return framework;
}

const shortLabel = (label) => escapeHtml(String(label || '').replace('Catalyst/infelction', 'Catalyst').replace('Earnings materiality', 'Earnings').replace('Business quality', 'Business').replace('Growth runway', 'Growth'));

// A cell's pill carries its SOURCE on its face: a solid pill is the desk's own score, a dotted-brand
// underline an AI read from the company's documents, a dashed-slate underline the financial proxy.
const pillTip = (source, basis) =>
  source === 'ai' ? `AI read — ${escapeHtml(basis || 'from the company\'s documents')}. Click the company for the sources, or to override.`
    : source === 'auto' ? `Proxy (financial) — ${escapeHtml(basis || '')}. Click to override with a document read.`
      : 'Scored by the desk';
const scorePill = (v, source, basis) =>
  v === null || v === undefined
    ? '<span class="fw-pill fw-pill-none" title="No answer yet — fills when the evidence lands">—</span>'
    : `<span class="fw-pill fw-pill-${v}${source === 'ai' ? ' fw-pill-ai' : source === 'auto' ? ' fw-pill-auto' : ''}" title="${pillTip(source, basis)}">${v}</span>`;

const gateTip = (source, basis, verb) =>
  source === 'ai' ? `AI read — ${escapeHtml(basis || '')}. Click to override.`
    : source === 'auto' ? `${verb} — ${escapeHtml(basis || '')}. Click to override.`
      : `Governance ${verb.toLowerCase()} by the desk`;
const gateBadge = (gate, source, basis) =>
  gate === 'pass' ? `<span class="fw-gate fw-gate-pass${source === 'ai' ? ' fw-gate-ai' : ''}" title="${gateTip(source, basis, 'Passed')}">Pass</span>`
    : gate === 'fail' ? `<span class="fw-gate fw-gate-fail${source === 'auto' ? ' fw-gate-auto' : source === 'ai' ? ' fw-gate-ai' : ''}" title="${gateTip(source, basis, 'Flagged')}">Fail</span>`
      : '<span class="fw-pill fw-pill-none" title="Governance not judged yet">—</span>';

function buildRows() {
  return rankRows(frameworkRows(activeFramework(), record(), autoIndex, aiAnswers));
}

function scopeMeta() {
  const rec = record();
  const fw = activeFramework();
  const rows = fw.companies ? fw.companies.length : 0;
  const built = buildRows();
  const aiN = built.filter((r) => r.aiCount > 0 || r.gateSource === 'ai').length;
  const proxyN = built.filter((r) => r.autoCount > 0).length;
  const typedN = built.filter((r) => r.typedCount > 0 || r.gateSource === 'typed').length;
  const originWord = { live: 'Shared · up to date', store: 'Shared · saved copy', local: 'This device only (not yet shared)', empty: '' }[rec.origin] || '';
  const noun = viewMode === SCREENER_VIEW ? 'best stocks' : 'companies';
  return `<span class="fw-meta-pill" title="Answered from each company's own documents where read (AI), from the funnel fundamentals otherwise (proxy); the desk can override any cell. The scope toggle does not apply.">${rows} ${noun}${aiN ? ` · ${aiN} AI-read` : ''} · ${proxyN} proxy${typedN ? ` · ${typedN} desk-edited` : ''}${originWord ? ` · ${escapeHtml(originWord)}` : ''}</span>`;
}

export function render(ctx) {
  ctxRef = ctx;
  if (loadError) {
    ctx.root.innerHTML = sectionHead({ title: 'Framework', description: meta.subtitle })
      + pendingPanel({ title: 'Framework worksheet unavailable', body: 'The framework rubric and company list could not be read. It is a committed data file; a refresh usually recovers it.' });
    return;
  }
  if (!framework) {
    ctx.root.innerHTML = sectionHead({ title: 'Framework', description: meta.subtitle })
      + pendingPanel({ title: 'Loading the framework…', body: 'Reading the rubric and the company list.', arriving: 'reading' });
    Promise.all([
      revalidatedJson('data/framework.json').then((d) => { framework = d; }).catch(() => { loadError = true; }),
      revalidatedJson('data/funnel-fundamentals.json').then((d) => { const cs = d?.companies || []; autoIndex = autoScoreIndex(cs); funnelCompanies = cs; }).catch(() => { autoIndex = null; funnelCompanies = null; }),
      // The AI-read answers (A7b). Optional: the file is 404 until the scheduled run first writes it,
      // and a missing/failed read simply leaves the proxy floor in place — never an error on screen.
      revalidatedJson('data/framework-answers.json').then((d) => { aiAnswers = d?.companies || null; }).catch(() => { aiAnswers = null; }),
      loadFramework().catch(() => {}),
    ]).then(() => { if (ctxRef === ctx) render(ctx); });
    return;
  }

  const criteria = framework.criteria || [];
  const screenerView = viewMode === SCREENER_VIEW;
  const rows = buildRows();
  const columns = [
    { label: '#', get: (r) => (r.rank == null ? '—' : String(r.rank)), align: 'right', sortable: true, sortValue: (r) => (r.rank == null ? 1e9 : r.rank) },
    ...criteria.map((crit) => ({
      label: shortLabel(crit.label), html: true, align: 'center', sortable: true,
      get: (r) => scorePill(r.scores[crit.key], r.source[crit.key], r.source[crit.key] === 'ai' ? r.aiBasis[crit.key] : r.autoBasis[crit.key]),
      sortValue: (r) => (r.scores[crit.key] == null ? -1 : r.scores[crit.key]),
    })),
    { label: 'Gov', get: (r) => gateBadge(r.gate, r.gateSource, r.gateBasis), html: true, align: 'center', sortable: true, sortValue: (r) => (r.gate === 'fail' ? 0 : r.gate === 'pass' ? 2 : 1) },
    { label: 'Total', html: true, align: 'right', sortable: true, sortValue: (r) => (r.scoredCount ? r.total : -1), get: (r) => (r.scoredCount === 0 ? '<span class="fw-pill fw-pill-none" title="Not scored yet">—</span>' : `<strong>${r.total}</strong><span class="fw-dim">/${r.max}</span>${r.scoredCount < criteria.length ? `<span class="fw-dim" title="${r.scoredCount} of ${criteria.length} criteria scored"> (${r.scoredCount}/${criteria.length})</span>` : ''}`) },
  ];

  table = scoreTable({
    rows,
    key: (r) => r.key,
    watchKey: () => null, // a scoring worksheet, not a watchlist
    name: (r) => r.name,
    nameLabel: 'Company',
    nameAfter: 1, // the # column leads, then the company
    sub: (r) => (r.ticker ? r.ticker : (r.reason ? 'no NSE symbol in the feeds' : '')),
    showRank: false,
    showAvatar: false,
    wrapHeads: true,
    dense: true,
    columns,
    onRowClick: (r) => openScoreDrill(r.key),
    rowActionLabel: () => 'Score this company',
    countNoun: screenerView ? 'best stock' : 'company',
    exportName: screenerView ? 'glow-framework-screener' : 'glow-framework',
    emptyMessage: screenerView
      ? 'No companies pass the screener yet — the best stocks fill in as the funnel fundamentals (including debt) load.'
      : 'No companies in the framework yet.',
    initialView: table ? table.view : null,
    stickyHead: 'max(320px, calc(100vh - 300px))',
  });

  const howto = screenerView
    ? `These are the <strong>Screener's best stocks</strong> — the funnel's survivors (₹1,000–25,000 Cr, the quantitative screen) scored on the same five-question rubric. Each answer is a document <span class="fw-pill fw-pill-ai" style="min-width:0;padding:0 5px">AI read</span> where read, a financial <span class="fw-pill fw-pill-auto" style="min-width:0;padding:0 5px">proxy</span> otherwise; click a company to see the sources or override. Tune the screen itself on the Screener tab.`
    : `Each question is answered from the company's <strong>own documents</strong> where they have been read — an <span class="fw-pill fw-pill-ai" style="min-width:0;padding:0 5px">AI read</span> carries a one-line reason and its sources (open a company to see them) — and from the funnel fundamentals otherwise (a <span class="fw-pill fw-pill-auto" style="min-width:0;padding:0 5px">proxy</span>, hover for its basis). Click a company to override any cell. Total is out of ${criteria.length * 2}; a Governance <em>Fail</em> sorts last. Edits are shared with the desk.`;

  ctx.root.innerHTML = `
    ${sectionHead({ title: 'Framework', description: meta.subtitle, meta: scopeMeta(), controls: viewSwitchHtml(viewMode) })}
    <div class="fw-howto">${howto}</div>
    ${table.html}
  `;
  table.wire(ctx.root);
  // The Client list | Screener best stocks toggle: flip the module view and re-render in place.
  ctx.root.querySelectorAll('[data-fw-view]').forEach((btn) => btn.addEventListener('click', () => {
    const next = btn.dataset.fwView;
    if (next && next !== viewMode) { viewMode = next; table = null; if (ctxRef) render(ctxRef); }
  }));
}

// The scoring drill: the rubric in full, with a 0/1/2 control and a rationale per criterion, the
// gate, and the typed text columns. Every control writes through the shared store at once.
function openScoreDrill(key) {
  // Look in the active view (the client list or the Screener survivors), falling back to the client list.
  const company = (activeFramework().companies || []).find((c) => c.key === key)
    || (framework.companies || []).find((c) => c.key === key);
  if (!company) return;
  const criteria = rubricOf(framework);
  const rec = record();
  const val = (field) => rec.valueFor(key, field);
  const auto = autoIndex && company.ticker ? autoIndex.get(String(company.ticker).toUpperCase()) : null;
  const aiRec = aiAnswers ? (aiAnswers[key] || null) : null;

  // Render an AI answer's cited sources. A url becomes a link only when it is http(s) (external
  // content); everything is escaped — these are model-produced strings over document data.
  const citeList = (cites) => (cites || []).map((c) => {
    const txt = `${escapeHtml(c.label || c.kind || 'source')}${c.date ? ` · ${escapeHtml(c.date)}` : ''}`;
    return c.url && /^https?:\/\//i.test(c.url)
      ? `<a class="fw-cite" href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${txt}</a>`
      : `<span class="fw-cite">${txt}</span>`;
  }).join('');

  const scoreButtons = (field, current) => [0, 1, 2].map((n) =>
    `<button type="button" class="fw-score-btn${current === n ? ' fw-score-btn-on' : ''}" data-fw-score data-fw-field="${escapeHtml(field)}" data-fw-value="${n}" aria-pressed="${current === n}">${n}</button>`).join('');

  const criterionBlock = (crit) => {
    const sv = val(`score:${crit.key}`);
    const why = val(`why:${crit.key}`) || '';
    const a = auto?.scores?.[crit.key];
    const aiA = aiRec?.answers?.[crit.key];
    const aiScored = aiA && Number.isInteger(aiA.score);
    // highlight the live value in the rubric: typed wins, else the AI read, else the proxy
    const effective = Number.isInteger(sv) ? sv : (aiScored ? aiA.score : (a ? a.score : null));
    const overrideWord = Number.isInteger(sv) ? ' · your score above overrides it' : ' · type a score above to override';
    const levels = (crit.levels || []).map((lvl, i) => `<li class="fw-level${effective === i ? ' fw-level-on' : ''}">${escapeHtml(lvl)}</li>`).join('');
    // The AI read supersedes the proxy for the score, so show the AI note when present, else the proxy note.
    const evidenceNote = aiScored
      ? `<div class="fw-ai-note"><p>AI read <strong>${aiA.score}</strong>${aiA.confidence ? ` · ${escapeHtml(aiA.confidence)} confidence` : ''} — ${escapeHtml(aiA.rationale || '')}${overrideWord}</p>${aiA.citations?.length ? `<p class="fw-cites">Sources: ${citeList(aiA.citations)}</p>` : ''}</div>`
      : (a ? `<p class="fw-auto-note">Proxy (financial) <strong>${a.score}</strong> — ${escapeHtml(a.basis)}${overrideWord}</p>` : '');
    return `<section class="fw-crit">
      <div class="fw-crit-head"><h4>${escapeHtml(crit.label)}</h4><div class="fw-score-group" role="group" aria-label="${escapeHtml(crit.label)} score">${scoreButtons(`score:${crit.key}`, Number.isInteger(sv) ? sv : null)}<button type="button" class="fw-score-clear" data-fw-clear data-fw-field="score:${escapeHtml(crit.key)}" title="Clear this score">clear</button></div></div>
      ${crit.question ? `<p class="fw-crit-q">${escapeHtml(crit.question)}</p>` : ''}
      <ul class="fw-levels">${levels}</ul>
      ${evidenceNote}
      <textarea class="fw-why" data-fw-text data-fw-field="why:${escapeHtml(crit.key)}" rows="2" maxlength="600" placeholder="Rationale (optional) — why this score?">${escapeHtml(why)}</textarea>
    </section>`;
  };

  const gate = val('gate');
  const aiGate = aiRec?.gate && (aiRec.gate.value === 'pass' || aiRec.gate.value === 'fail') ? aiRec.gate : null;
  const html = `<div class="fw-drill" data-fw-key="${escapeHtml(key)}">
    <header class="fw-drill-head">
      <h3>${escapeHtml(company.name)}</h3>
      <p>${company.ticker ? escapeHtml(company.ticker) : 'No NSE symbol in the feeds this dashboard carries'}</p>
    </header>
    <label class="fw-field"><span>Industry</span><input type="text" data-fw-text data-fw-field="industry" maxlength="120" value="${escapeHtml(val('industry') || '')}" placeholder="e.g. Diagnostics"></label>
    <label class="fw-field"><span>What the company does</span><textarea data-fw-text data-fw-field="summary" rows="2" maxlength="400" placeholder="Products / revenue segments">${escapeHtml(val('summary') || '')}</textarea></label>
    ${criteria.map(criterionBlock).join('')}
    <section class="fw-crit fw-gate-block">
      <div class="fw-crit-head"><h4>Governance <span class="fw-dim">(gate)</span></h4>
        <div class="fw-score-group" role="group" aria-label="Governance gate">
          <button type="button" class="fw-gate-btn fw-gate-btn-pass${gate === 'pass' ? ' fw-gate-on' : ''}" data-fw-gate data-fw-value="pass" aria-pressed="${gate === 'pass'}">Pass</button>
          <button type="button" class="fw-gate-btn fw-gate-btn-fail${gate === 'fail' ? ' fw-gate-on' : ''}" data-fw-gate data-fw-value="fail" aria-pressed="${gate === 'fail'}">Fail</button>
          <button type="button" class="fw-score-clear" data-fw-clear data-fw-field="gate" title="Clear the gate">clear</button>
        </div>
      </div>
      <p class="fw-crit-q">A Governance fail disqualifies the company whatever its criterion total.</p>
      ${aiGate
        ? `<div class="fw-ai-note"><p>AI read <strong>${aiGate.value === 'pass' ? 'Pass' : 'Fail'}</strong>${aiGate.rationale ? ` — ${escapeHtml(aiGate.rationale)}` : ''} · set Pass/Fail above to override</p>${aiGate.citations?.length ? `<p class="fw-cites">Sources: ${citeList(aiGate.citations)}</p>` : ''}</div>`
        : auto?.gate ? `<p class="fw-auto-note">Proxy-flagged <strong>Fail</strong> — ${escapeHtml(auto.gate.basis)} · set Pass/Fail above to override</p>` : ''}
      ${aiRec?.answeredAt ? `<p class="fw-crit-q" style="margin-top:4px">AI answers read ${escapeHtml(String(aiRec.answeredAt).slice(0, 10))}${aiRec.model ? ` · ${escapeHtml(aiRec.model)}` : ''}. The desk's own score always wins.</p>` : ''}
    </section>
    <label class="fw-field"><span>Note</span><textarea data-fw-text data-fw-field="note" rows="2" maxlength="600" placeholder="Anything else worth recording">${escapeHtml(val('note') || '')}</textarea></label>
    <p class="fw-drill-foot" data-fw-status></p>
  </div>`;

  let dirty = false;
  openModal(html, { size: 'wide', onClose: () => { if (dirty && ctxRef) render(ctxRef); } });
  const el = document.querySelector('.fw-drill');
  if (!el) return;
  const status = el.querySelector('[data-fw-status]');
  const say = (msg) => { if (status) status.textContent = msg; };

  const send = async (intent) => {
    dirty = true;
    const ok = await editFramework([intent]);
    say(ok ? 'Saved to the shared sheet.' : 'Kept on this device — will sync when the shared sheet is reachable.');
  };

  el.querySelectorAll('[data-fw-score]').forEach((btn) => btn.addEventListener('click', () => {
    const field = btn.dataset.fwField; const value = Number(btn.dataset.fwValue);
    el.querySelectorAll(`[data-fw-score][data-fw-field="${CSS.escape(field)}"]`).forEach((b) => {
      const on = Number(b.dataset.fwValue) === value; b.classList.toggle('fw-score-btn-on', on); b.setAttribute('aria-pressed', String(on));
    });
    // light up the matching rubric level
    const block = btn.closest('.fw-crit');
    block?.querySelectorAll('.fw-level').forEach((li, i) => li.classList.toggle('fw-level-on', i === value));
    send({ op: 'set', key, field, value });
  }));

  el.querySelectorAll('[data-fw-gate]').forEach((btn) => btn.addEventListener('click', () => {
    const value = btn.dataset.fwValue;
    el.querySelectorAll('[data-fw-gate]').forEach((b) => { const on = b.dataset.fwValue === value; b.classList.toggle('fw-gate-on', on); b.setAttribute('aria-pressed', String(on)); });
    send({ op: 'set', key, field: 'gate', value });
  }));

  el.querySelectorAll('[data-fw-clear]').forEach((btn) => btn.addEventListener('click', () => {
    const field = btn.dataset.fwField;
    if (field.startsWith('score:')) { const b = btn.closest('.fw-crit'); b?.querySelectorAll('[data-fw-score]').forEach((x) => { x.classList.remove('fw-score-btn-on'); x.setAttribute('aria-pressed', 'false'); }); b?.querySelectorAll('.fw-level').forEach((li) => li.classList.remove('fw-level-on')); }
    if (field === 'gate') el.querySelectorAll('[data-fw-gate]').forEach((x) => { x.classList.remove('fw-gate-on'); x.setAttribute('aria-pressed', 'false'); });
    send({ op: 'clear', key, field });
  }));

  // Text fields save on blur (and on Enter for the single-line input), so a half-typed word is not
  // sent on every keystroke. An empty value clears the field rather than storing a blank.
  el.querySelectorAll('[data-fw-text]').forEach((input) => {
    const commit = () => {
      const field = input.dataset.fwField; const value = input.value.trim();
      send(value ? { op: 'set', key, field, value } : { op: 'clear', key, field });
    };
    input.addEventListener('blur', commit);
    if (input.tagName === 'INPUT') input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
  });
}

export function destroy() {
  ctxRef = null;
  table = null;
}
