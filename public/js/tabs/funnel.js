// tabs/funnel.js — THE UNIFIED FRAMEWORK TAB (id 'funnel', titled "Framework"). GLOW-OWNED.
//
// The desk's one screen: screen the universe down to a short list, then read that list on the desk's
// qualitative Framework — in ONE table, with two toggles.
//
//   LEFT  : the funnel — a stage per cut (Universe → Market cap → Sector → Quantitative → Qualitative
//           → Valuation), each a clickable bar showing how many companies survive it, with the editor
//           for the selected stage beneath. (Hidden in Client-list mode, which is a hand-given set.)
//   RIGHT : one table of the selected list, with two toggles above it —
//             • Financial ⟷ Qualitative : flip the COLUMNS (mkt cap / ROCE / … ⟷ the five framework
//               criteria at 0/1/2 + a Governance gate + the Total out of 10).
//             • Screened ⟷ Client list   : flip the ROW SET (the funnel's survivors ⟷ the client's own
//               uploaded list, kept aside and scored on the same rubric).
//           In Qualitative mode the list is ranked best-first by the Framework total (a Governance
//           fail sorts last), which is the quantitative screen + qualitative score combined.
//
// Nothing is hardcoded — every threshold is an editable default (see data/funnel.js). The qualitative
// columns read the shared Framework scores: a desk-typed score wins, else an AI read from the company's
// documents (data/framework-answers.json), else the financial proxy (data/framework-autoscore.js) —
// the one priority lives in data/framework-rows.js, never re-implemented here.

import { sectionHead, scoreTable } from '../ui/screener.js';
import { escapeHtml } from '../core/dom.js';
import { revalidatedJson } from '../core/store.js';
import { TAB_META } from './catalog.js';
import * as fundamentals from '../data/funnel-fundamentals.js';
import { runFunnel, defaultConfig, STAGES, sectorCounts, missingDataCount } from '../data/funnel.js';
import { FUNDAMENTAL_METRICS, fmtMetric } from '../data/funnel-metrics.js';
import { loadFramework, record as frameworkRecord } from '../core/framework.js';
import { frameworkRows, rankRows } from '../data/framework-rows.js';
import { autoScoreIndex } from '../data/framework-autoscore.js';
import { scorePill, gateBadge, shortLabel } from '../ui/framework-pills.js';
import { openFrameworkDrill } from '../ui/framework-drill.js';
import { getInsight } from '../data/ai-insights-data.js';

export const meta = TAB_META.funnel;

const CFG_KEY = 'glow:funnel:config:v1';
const STAGE_KEY = 'glow:funnel:stage:v1';
const TABLEMODE_KEY = 'glow:funnel:tablemode:v1'; // 'financial' | 'qualitative'
const LISTMODE_KEY = 'glow:funnel:list:v1';       // 'screened' | 'client'

let ctxRef = null;
let cfg = defaultConfig();
let selectedStage = 'valuation'; // default: the fully-screened list
let tableMode = 'financial';
let listMode = 'screened';
let companies = [];              // the funnel-fundamentals rows (the screenable universe)
let fundByTicker = new Map();    // ticker → fundamentals row, for joining the financial columns
let fwData = null;               // framework.json (rubric + the client's uploaded company list)
let aiAnswers = null;            // framework-answers.json → companies map (AI reads), or null
let autoIndex = null;            // ticker → deterministic financial proxy scores
let inflection = new Set();
let lastRes = null;
let tableView = null;
let tableOff = null;
let loaded = false;

// ---- device-remembered config -------------------------------------------------
function loadCfg() {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (raw && typeof raw === 'object') return mergeCfg(defaultConfig(), raw);
  } catch {}
  return defaultConfig();
}
function mergeCfg(base, saved) {
  const out = { ...base, ...saved };
  out.marketCap = { ...base.marketCap, ...(saved.marketCap || {}) };
  out.qualitative = { ...base.qualitative, ...(saved.qualitative || {}) };
  out.excludeSectors = Array.isArray(saved.excludeSectors) ? saved.excludeSectors : base.excludeSectors;
  out.quant = Array.isArray(saved.quant) && saved.quant.length ? saved.quant : base.quant;
  out.valuation = Array.isArray(saved.valuation) && saved.valuation.length ? saved.valuation : base.valuation;
  // Per-stage combine mode, migrating an older single `match` onto both stages. Drop the legacy key.
  out.quantMatch = (saved.quantMatch ?? saved.match) === 'any' ? 'any' : 'all';
  out.valuationMatch = (saved.valuationMatch ?? saved.match) === 'any' ? 'any' : 'all';
  delete out.match;
  return out;
}
function saveCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {} }
function saveStage() { try { localStorage.setItem(STAGE_KEY, selectedStage); } catch {} }
function saveTableMode() { try { localStorage.setItem(TABLEMODE_KEY, tableMode); } catch {} }
function saveListMode() { try { localStorage.setItem(LISTMODE_KEY, listMode); } catch {} }

// ---- render -------------------------------------------------------------------
export function render(ctx) {
  ctxRef = ctx;
  if (!onFunnelResize) { onFunnelResize = () => requestAnimationFrame(fitFunnelTable); window.addEventListener('resize', onFunnelResize); }
  cfg = loadCfg();
  try { const s = localStorage.getItem(STAGE_KEY); if (s && STAGES.some((x) => x.id === s)) selectedStage = s; } catch {}
  try { const m = localStorage.getItem(TABLEMODE_KEY); if (m === 'financial' || m === 'qualitative') tableMode = m; } catch {}
  try { const l = localStorage.getItem(LISTMODE_KEY); if (l === 'screened' || l === 'client') listMode = l; } catch {}

  if (!loaded) {
    ctx.root.innerHTML = `${sectionHead({ title: meta.title })}
      <div class="p-10 text-center text-sm text-slate-500">Loading the universe and the Framework…</div>`;
    Promise.all([
      fundamentals.load(),
      revalidatedJson('data/framework.json').catch(() => null),
      // Optional: 404 until the scheduled AI run first writes it. A miss just leaves the proxy floor.
      revalidatedJson('data/framework-answers.json').catch(() => null),
      loadFramework().catch(() => null),
    ]).then(([rows, fw, answers]) => {
      companies = (rows || []).filter((c) => c && c.ticker);
      fundByTicker = new Map(companies.map((c) => [String(c.ticker).toUpperCase(), c]));
      fwData = fw && fw.criteria ? fw : { criteria: [], companies: [] };
      aiAnswers = answers?.companies || null;
      autoIndex = autoScoreIndex(companies);
      loaded = true;
      if (ctxRef === ctx) paint();
    });
    return;
  }
  paint();
}

export function destroy() {
  tableOff?.();
  tableOff = null;
  if (onFunnelResize) { window.removeEventListener('resize', onFunnelResize); onFunnelResize = null; }
  ctxRef = null;
}

// ---- framework rows for the active list, keyed for a per-row lookup -----------
// Screened survivors are keyed by ticker (as the AI runner keys them); the client's uploaded list by
// its own company key — the same split framework.js's two views use, so the AI answers join either way.
function frameworkRowsFor(listCompanies) {
  if (!fwData || !(fwData.criteria || []).length) return { byKey: new Map(), rankByKey: new Map() };
  const rows = rankRows(frameworkRows({ ...fwData, companies: listCompanies }, frameworkRecord(), autoIndex, aiAnswers));
  const byKey = new Map();
  const rankByKey = new Map();
  rows.forEach((r, i) => { byKey.set(r.key, r); rankByKey.set(r.key, r.rank == null ? 1e9 : r.rank); void i; });
  return { byKey, rankByKey };
}

// The companies behind the active list, as {key,ticker,name,sector} rows the table renders. Screened =
// the funnel's survivors at the selected stage; Client = the client's uploaded list (framework.json).
function activeDisplayRows() {
  if (listMode === 'client') {
    return (fwData?.companies || []).map((c) => {
      const fund = c.ticker ? (fundByTicker.get(String(c.ticker).toUpperCase()) || {}) : {};
      // Fundamentals first for the financial columns, then the client's own identity wins over the
      // feed's (the client's name/ticker/sector is authoritative for their own list).
      return { ...fund, key: c.key, ticker: c.ticker || null, name: c.name || c.ticker || c.key, sector: c.sector || fund.sector || null, reason: c.reason || null };
    });
  }
  const stageRows = lastRes.byStage[selectedStage] || lastRes.survivors;
  return stageRows.map((r) => ({ ...r, key: String(r.ticker || '').toUpperCase() }));
}

// The companies to score on the rubric, keyed to match activeDisplayRows()' keys.
function frameworkListCompanies() {
  if (listMode === 'client') return fwData?.companies || [];
  return companies.map((c) => ({ key: String(c.ticker).toUpperCase(), name: c.name || c.ticker, ticker: String(c.ticker).toUpperCase(), sector: c.sector || c.broadSector || null }));
}

// ---- the paint ----------------------------------------------------------------
function paint() {
  const ctx = ctxRef;
  if (!ctx) return;
  lastRes = runFunnel(companies, cfg, { framework: fwScreenMap(), inflection });
  const cap = fundamentals.meta();

  const fw = frameworkRowsFor(frameworkListCompanies());
  let rows = activeDisplayRows();
  if (tableMode === 'qualitative') {
    rows = [...rows].sort((a, b) => (fw.rankByKey.get(a.key) ?? 1e9) - (fw.rankByKey.get(b.key) ?? 1e9));
  }

  const table = buildTable(rows, fw.byKey);
  const clientMode = listMode === 'client';

  ctx.root.innerHTML = `
    ${sectionHead({ title: meta.title, meta: headMeta(cap) })}
    <div class="fnl-grid${clientMode ? ' fnl-grid-noleft' : ''}">
      <aside class="fnl-left">
        ${clientMode ? clientAside() : `${leftHead()}
        <div class="fnl-stages">${lastRes.steps.map((s, i) => stageBar(s, lastRes, i, lastRes.steps.length)).join('')}</div>
        <div class="fnl-editor">${stageEditor(selectedStage, lastRes.byStage[selectedStage] || lastRes.survivors)}</div>`}
      </aside>
      <section class="fnl-right">
        <div class="fnl-right-head">
          <div><span class="fnl-right-stage">${escapeHtml(clientMode ? 'Client list' : stageLabel(selectedStage))}</span>
            <span class="fnl-right-count">${rows.length} ${clientMode ? 'companies' : 'companies'}</span></div>
          ${modeToggles()}
        </div>
        ${tableLegend()}
        ${table.html}
      </section>
    </div>
  `;

  tableOff?.();
  tableView = table.view;
  tableOff = table.wire(ctx.root);
  wireHead(ctx.root);
  if (!clientMode) wireLeft(ctx.root);
  requestAnimationFrame(fitFunnelTable);
}

// The funnel's qualitative STAGE still screens on the shared Framework total/gate — it needs the
// lightweight {total,gate,scoredCount} map keyed by ticker, exactly as before.
function fwScreenMap() {
  const map = new Map();
  try {
    if (!fwData || !(fwData.criteria || []).length) return map;
    const rows = frameworkRows({ ...fwData, companies: frameworkListCompaniesScreened() }, frameworkRecord(), autoIndex, aiAnswers);
    for (const r of rows) { const t = (r.ticker || '').toUpperCase(); if (t) map.set(t, { total: r.total, gate: r.gate, scoredCount: r.scoredCount }); }
  } catch {}
  return map;
}
function frameworkListCompaniesScreened() {
  return companies.map((c) => ({ key: String(c.ticker).toUpperCase(), name: c.name || c.ticker, ticker: String(c.ticker).toUpperCase(), sector: c.sector || c.broadSector || null }));
}

function headMeta(cap) {
  if (listMode === 'client') {
    const n = (fwData?.companies || []).length;
    return `<div class="text-xs text-slate-500 text-right">
      <div><span class="font-semibold text-slate-700">${n}</span> companies on the client's uploaded list</div>
      <div>scored on the same Framework · fundamentals ${capNote(cap)}</div>
    </div>`;
  }
  return `<div class="text-xs text-slate-500 text-right">
    <div><span class="font-semibold text-slate-700">${lastRes.survivors.length}</span> companies pass the full funnel</div>
    <div>${companies.length} in the universe · fundamentals ${capNote(cap)}</div>
  </div>`;
}

function clientAside() {
  const n = (fwData?.companies || []).length;
  const withTicker = (fwData?.companies || []).filter((c) => c.ticker).length;
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>Client list</h4><span class="fnl-ed-note">${n} companies</span></div>
    <p class="fnl-help">The desk's own uploaded list, kept aside from the screen and scored on the same Framework. ${withTicker} carry an NSE symbol; the rest have no feed here yet. Switch back to <strong>Screened</strong> to tune the funnel.</p>
  </div>`;
}

// ---- the two toggles ----------------------------------------------------------
function modeToggles() {
  const seg = (group, value, current, label) =>
    `<button type="button" class="fnl-seg${current === value ? ' fnl-seg-on' : ''}" data-fnl-${group}="${value}" aria-pressed="${current === value}">${label}</button>`;
  return `<div class="fnl-modes">
    <div class="fnl-seggroup" role="group" aria-label="Table columns">
      ${seg('tablemode', 'financial', tableMode, 'Financial')}
      ${seg('tablemode', 'qualitative', tableMode, 'Qualitative')}
    </div>
    <div class="fnl-seggroup" role="group" aria-label="Which companies">
      ${seg('listmode', 'screened', listMode, 'Screened')}
      ${seg('listmode', 'client', listMode, 'Client list')}
    </div>
  </div>`;
}

function capNote(cap) {
  if (!cap || !cap.capturedAt) return 'snapshot';
  const d = new Date(cap.capturedAt);
  if (Number.isNaN(d.getTime())) return 'snapshot';
  return `captured ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}

function stageLabel(id) { return (STAGES.find((s) => s.id === id) || {}).label || id; }

// A one-line legend for the Framework score column (shown as "Framework" in the financial view and
// "Total" in the qualitative view): the desk's qualitative score, out of 10.
function tableLegend() {
  return `<p class="fnl-legend">The <strong>Framework</strong> score is the desk's qualitative total, out of 10 — higher is better; <strong>gov&nbsp;✕</strong> marks a governance fail.</p>`;
}

function leftHead() {
  return `<div class="fnl-lefthead">
    <span class="fnl-lefthead-title">Screening funnel</span>
    <button type="button" class="fnl-reset" data-fnl-reset>Reset all</button>
  </div>
  <p class="fnl-funnel-caption">Each step filters the list — the big number is how many companies remain, and the band narrows as the list shrinks.</p>`;
}

// The per-stage AND/OR control, written as a plain sentence a non-analyst can read: a company must
// meet ALL of this stage's rules, or ANY one of them. The Quantitative and Valuation stages each have
// their own, so changing one never touches the other.
function matchControl(which) {
  const any = cfg[which === 'valuation' ? 'valuationMatch' : 'quantMatch'] === 'any';
  const seg = (mode, label) => `<button type="button" class="fnl-mseg${(mode === 'any') === any ? ' fnl-mseg-on' : ''}" data-fnl-match="${which}:${mode}" aria-pressed="${(mode === 'any') === any}">${label}</button>`;
  return `<div class="fnl-matchseg" role="group" aria-label="How this stage's rules combine">
    <span class="fnl-matchseg-lbl">A company must meet</span>
    ${seg('all', 'all')}${seg('any', 'any')}
    <span class="fnl-matchseg-lbl">of the rules below</span>
  </div>`;
}

// The funnel ramp — indigo → violet → purple → pink. Each stage takes a colour by its depth, so the
// rail reads as one colourful funnel narrowing from the universe to the final shortlist.
const FUNNEL_RAMP = [[99, 102, 241], [124, 58, 237], [168, 85, 247], [236, 72, 153]];
function rampAt(t) {
  t = Math.max(0, Math.min(1, t));
  const s = t * (FUNNEL_RAMP.length - 1), i = Math.min(FUNNEL_RAMP.length - 2, Math.floor(s)), f = s - i;
  const a = FUNNEL_RAMP[i], b = FUNNEL_RAMP[i + 1], ch = (k) => Math.round(a[k] + (b[k] - a[k]) * f);
  return `rgb(${ch(0)}, ${ch(1)}, ${ch(2)})`;
}
function stageColors(i, n) { const t = n > 1 ? i / (n - 1) : 0; return [rampAt(t), rampAt(Math.min(1, t + 0.16))]; }
// The band width is proportional to how many companies survive the stage, floored so even the narrowest
// stage still shows its label. The live update below reuses the same floor so a threshold edit animates.
const FUNNEL_MIN_W = 54;
function stageWidth(after, base) { return Math.round(FUNNEL_MIN_W + (100 - FUNNEL_MIN_W) * Math.min(1, Math.max(0, after / (base || 1)))); }

// The small sub-line shown INSIDE each box: how many the step dropped (only when it dropped any), and
// a plain word for the starting universe. Kept inside the box rather than floating between the boxes.
function stageSubline(step) {
  if (step.removed > 0) return `−${step.removed} dropped`;
  if (step.id === 'universe') return 'the full universe';
  return '';
}

function stageBar(step, res, i = 0, n = 1) {
  const base = res.steps[0].after || 1;
  const w = stageWidth(step.after, base);
  const [c1, c2] = stageColors(i, n);
  const active = step.id === selectedStage ? ' fnl-stg-active' : '';
  return `<button type="button" class="fnl-stg${active}" data-fnl-stage="${step.id}" aria-pressed="${step.id === selectedStage}" title="${escapeHtml(step.label)} · ${step.after} companies">
    <span class="fnl-stg-band" data-fnl-fill="${step.id}" style="width:${w}%;--c1:${c1};--c2:${c2}">
      <span class="fnl-stg-label">${escapeHtml(step.label)}</span>
      <span class="fnl-stg-right">
        <span class="fnl-stg-count" data-fnl-count="${step.id}">${step.after}</span>
        <span class="fnl-stg-drop" data-fnl-drop="${step.id}">${stageSubline(step)}</span>
      </span>
    </span>
  </button>`;
}

// Fill the table to the space the chrome above it leaves — measured after paint, not guessed with a
// calc(), because the header, the right-head and the chip row all change height with the window.
// Setting the HEIGHT (not just a max) is what makes it fill: a short or heavily-filtered list then
// scrolls inside a full-height pane instead of collapsing to a few rows with dead space beneath it.
function fitFunnelTable() {
  const root = ctxRef?.root; if (!root) return;
  const sc = root.querySelector('.fnl-right [data-table-scroll]');
  if (!sc) return;
  const top = sc.getBoundingClientRect().top;
  const h = Math.max(360, Math.round(window.innerHeight - top - 20));
  sc.style.height = `${h}px`;
  sc.style.maxHeight = `${h}px`;
  sc.style.overflowY = 'auto';
}
let onFunnelResize = null;

// ---- stage editors ------------------------------------------------------------
function stageEditor(id, stageRows) {
  if (id === 'universe') return `<p class="fnl-help">The screenable universe: ${companies.length} companies with Screener fundamentals. Narrow it with the stages below — every threshold is editable.</p>`;
  if (id === 'marketCap') return marketCapEditor();
  if (id === 'sector') return sectorEditor();
  if (id === 'quant') return criteriaEditor('quant', 'Quantitative screen', stageRows);
  if (id === 'qualitative') return qualitativeEditor();
  if (id === 'valuation') return criteriaEditor('valuation', 'Valuation screen', stageRows);
  return '';
}

function marketCapEditor() {
  const mc = cfg.marketCap;
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>Market cap band</h4>
      <label class="fnl-toggle"><input type="checkbox" data-fnl-mc-enable ${mc.enabled ? 'checked' : ''}><span>On</span></label></div>
    <p class="fnl-help">The client's universe is ₹1,000–25,000 Cr. Change it freely.</p>
    <div class="fnl-range">
      <label>Min (Cr)<input type="number" inputmode="numeric" data-fnl-mc-min value="${mc.min ?? ''}" placeholder="no min"></label>
      <span class="fnl-range-dash">—</span>
      <label>Max (Cr)<input type="number" inputmode="numeric" data-fnl-mc-max value="${mc.max ?? ''}" placeholder="no max"></label>
    </div>
    <div class="fnl-presets">
      <button type="button" class="fnl-preset" data-fnl-mc-preset="1000,25000">1k–25k</button>
      <button type="button" class="fnl-preset" data-fnl-mc-preset="500,5000">500–5k</button>
      <button type="button" class="fnl-preset" data-fnl-mc-preset="25000,">25k+</button>
      <button type="button" class="fnl-preset" data-fnl-mc-preset=",">All</button>
    </div>
  </div>`;
}

function sectorEditor() {
  const counts = sectorCounts(companies);
  const excluded = new Set(cfg.excludeSectors);
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>Exclude sectors</h4>
      <span class="fnl-ed-note">${excluded.size} excluded</span></div>
    <p class="fnl-help">Tick a sector to drop it (commodity, AI-at-risk, hard-to-cover).</p>
    <div class="fnl-sectors">
      ${counts.map((s) => `<label class="fnl-sector"><input type="checkbox" data-fnl-sector="${escapeHtml(s.sector)}" ${excluded.has(s.sector) ? 'checked' : ''}><span>${escapeHtml(s.sector)}</span><em>${s.count}</em></label>`).join('')}
    </div>
  </div>`;
}

function criteriaEditor(which, title, stageRows) {
  const list = cfg[which] || [];
  const missing = missingDataCount(stageRows, list);
  const rows = list.map((f, i) => critRow(which, f, i)).join('');
  const inflectionRow = which === 'quant'
    ? `<label class="fnl-toggle fnl-inflection"><input type="checkbox" data-fnl-keepinflection ${cfg.keepInflection ? 'checked' : ''}><span>Keep companies at an inflection point (recent capex / new-product announcements) even if they fail these — <em>${inflection.size} flagged</em></span></label>`
    : '';
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>${escapeHtml(title)}</h4></div>
    ${matchControl(which)}
    <div class="fnl-crits">${rows}</div>
    <button type="button" class="fnl-add" data-fnl-add="${which}">+ Add criterion</button>
    ${missing > 0 ? `<p class="fnl-help fnl-missing">${missing} of these companies have no data for the enabled criteria and are dropped — never counted as a pass.</p>` : ''}
    ${inflectionRow}
  </div>`;
}

function critRow(which, f, i) {
  const opts = FUNDAMENTAL_METRICS.map((m) => `<option value="${m.key}" ${m.key === f.metric ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('');
  const mode = (v, lbl) => `<option value="${v}" ${f.mode === v ? 'selected' : ''}>${lbl}</option>`;
  const showMin = f.mode === 'gte' || f.mode === 'between';
  const showMax = f.mode === 'lte' || f.mode === 'between';
  return `<div class="fnl-crit" data-fnl-crit="${which}" data-fnl-idx="${i}">
    <label class="fnl-crit-on"><input type="checkbox" data-fnl-field="enabled" ${f.enabled ? 'checked' : ''}></label>
    <select class="fnl-crit-metric" data-fnl-field="metric" aria-label="Metric">${opts}</select>
    <select class="fnl-crit-mode" data-fnl-field="mode" aria-label="Comparison">${mode('gte', '≥')}${mode('lte', '≤')}${mode('between', 'between')}</select>
    <input class="fnl-crit-min ${showMin ? '' : 'fnl-hidden'}" type="number" inputmode="decimal" data-fnl-field="min" value="${f.min ?? ''}" placeholder="min" aria-label="Minimum">
    ${f.mode === 'between' ? '<span class="fnl-range-dash">–</span>' : ''}
    <input class="fnl-crit-max ${showMax ? '' : 'fnl-hidden'}" type="number" inputmode="decimal" data-fnl-field="max" value="${f.max ?? ''}" placeholder="max" aria-label="Maximum">
    <button type="button" class="fnl-crit-del" data-fnl-del="${which}:${i}" aria-label="Remove criterion">×</button>
  </div>`;
}

function qualitativeEditor() {
  const q = cfg.qualitative;
  const screened = fwScreenMap();
  const scored = [...screened.values()].filter((v) => v.scoredCount > 0 || v.gate).length;
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>Qualitative — the Framework</h4>
      <label class="fnl-toggle"><input type="checkbox" data-fnl-qual-enable ${q.enabled ? 'checked' : ''}><span>On</span></label></div>
    <p class="fnl-help">Reads the shared Framework scores. ${scored} of ${companies.length} companies are scored so far — turning this on screens only the scored ones. See the scores with the <strong>Qualitative</strong> toggle above the table.</p>
    <label class="fnl-toggle"><input type="checkbox" data-fnl-qual-gov ${q.requireGovPass ? 'checked' : ''}><span>Require governance not to be a Fail</span></label>
    <label class="fnl-range-single">Minimum total (out of 10)
      <input type="number" inputmode="numeric" data-fnl-qual-min value="${q.minTotal ?? ''}" min="0" max="10" placeholder="0"></label>
  </div>`;
}

// ---- the table ----------------------------------------------------------------
function buildTable(rows, fwByKey) {
  const qualitative = tableMode === 'qualitative';
  const criteria = fwData?.criteria || [];
  const fwOf = (r) => fwByKey.get(r.key) || null;

  const finCol = (label, key, fmt) => ({
    label, align: 'right', html: true,
    get: (r) => cell(r[key], fmt),
    sortValue: (r) => (typeof r[key] === 'number' ? r[key] : -Infinity),
  });
  const financialCols = [
    finCol('Mkt cap', 'marketCapCr', 'cr'),
    finCol('ROCE', 'roce', 'pct'),
    finCol('ROE', 'roe', 'pct'),
    finCol('Sales 3Y', 'salesGrowth3y', 'pct'),
    finCol('Profit 3Y', 'profitVar3y', 'pct'),
    finCol('D/E', 'debtToEquity', 'x'),
    finCol('Cash conv', 'cashConversionPct', 'pct'),
    finCol('P/E', 'pe', 'x'),
    finCol('P/B', 'pb', 'x'),
    finCol('Div Y', 'divYieldPct', 'pct'),
    { label: 'Framework', align: 'right', html: true, get: (r) => fwTotalCell(fwOf(r)), sortValue: (r) => fwSort(fwOf(r)) },
  ];
  const qualitativeCols = [
    ...criteria.map((crit) => ({
      label: shortLabel(crit.label), align: 'center', html: true,
      get: (r) => { const f = fwOf(r); if (!f) return '<span class="text-slate-300">—</span>'; return scorePill(f.scores[crit.key], f.source[crit.key], f.source[crit.key] === 'ai' ? f.aiBasis[crit.key] : f.autoBasis[crit.key]); },
      sortValue: (r) => { const f = fwOf(r); return f && f.scores[crit.key] != null ? f.scores[crit.key] : -1; },
    })),
    { label: 'Gov', align: 'center', html: true, get: (r) => { const f = fwOf(r); return f ? gateBadge(f.gate, f.gateSource, f.gateBasis) : '<span class="text-slate-300">—</span>'; }, sortValue: (r) => { const f = fwOf(r); return f ? (f.gate === 'fail' ? 0 : f.gate === 'pass' ? 2 : 1) : 1; } },
    { label: 'Total', align: 'right', html: true, get: (r) => fwTotalCell(fwOf(r), true), sortValue: (r) => fwSort(fwOf(r)) },
  ];

  return scoreTable({
    rows,
    key: (r) => r.key,
    watchKey: (r) => r.ticker || null,
    name: (r) => r.name || r.ticker,
    sub: (r) => `${r.ticker || (r.reason ? 'no NSE symbol' : '')}${r.sector ? ' · ' + r.sector : ''}`,
    nameLabel: 'Company',
    searchable: (r) => `${r.name || ''} ${r.ticker || ''} ${r.sector || ''} ${r.broadSector || ''}`,
    showRank: false,
    showAvatar: false,
    dense: true,
    wrapHeads: true,
    columns: qualitative ? qualitativeCols : financialCols,
    initialView: tableView || null,
    initialSort: qualitative ? { key: 'Total', dir: 'desc' } : { key: 'Mkt cap', dir: 'desc' },
    exportName: `glow-framework-${listMode}-${qualitative ? 'qualitative' : 'financial'}`,
    onRowClick: (r) => openDeepDive(r, fwByKey),
    rowActionLabel: () => 'Open the full view',
  });
}

// Row click → the company's deep-dive: the Framework criteria at 0/1/2 with the reason and sources
// behind each, the Governance gate, and the key financials (ui/framework-drill.js). Where a company
// has an authored AI-Insights one-pager, the drill offers a button to open the full "5-minute" card.
function openDeepDive(r, fwByKey) {
  if (!r) return;
  const ticker = String(r.ticker || '').toUpperCase();
  const row = fwByKey.get(r.key) || null;
  const company = { name: r.name || r.ticker || r.key, ticker: r.ticker || null, sector: r.sector || null };
  const hasFull = !!(ticker && getInsight(ticker));
  const onOpenFull = hasFull
    ? () => { import('./ai-insights.js').then((m) => { try { m.openCompany(ticker); } catch {} }).catch(() => {}); }
    : null;
  openFrameworkDrill({ company, criteria: fwData?.criteria || [], row, fund: r, onOpenFull });
}

// The Framework total pill: "8/10", coloured by band; a governance fail reads "gov ✕"; an unscored row
// is a dash (not a zero). `big` is the dedicated Total column (shows the /10); the compact FW column omits it.
function fwTotalCell(f, big = false) {
  if (!f || (!f.scoredCount && !f.gate)) return '<span class="text-slate-300" title="Not scored yet">—</span>';
  if (f.gate === 'fail') return '<span class="fnl-fw fnl-fw-fail" title="Governance fail — disqualified whatever the total">gov ✕</span>';
  const cls = f.total >= 7 ? 'fnl-fw-hi' : f.total >= 4 ? 'fnl-fw-mid' : 'fnl-fw-lo';
  const part = f.scoredCount < (fwData?.criteria?.length || 5) ? `<span class="fw-dim" title="${f.scoredCount} of ${fwData?.criteria?.length || 5} criteria scored"> (${f.scoredCount}/${fwData?.criteria?.length || 5})</span>` : '';
  return big
    ? `<span class="fnl-fw ${cls}">${f.total}<span class="fw-dim">/${f.max}</span></span>${part}`
    : `<span class="fnl-fw ${cls}">${f.total}/${f.max}</span>`;
}
function fwSort(f) {
  if (!f) return -2;
  if (f.gate === 'fail') return -1000 + f.total;
  return f.scoredCount ? f.total : -1;
}

function cell(v, fmt) {
  if (v == null) return '<span class="text-slate-300">—</span>';
  const txt = fmt === 'cr' ? fmtMetric('marketCapCr', v)
    : fmt === 'pct' ? `${v}%`
    : fmt === 'x' ? `${v}×`
    : String(v);
  return `<span>${escapeHtml(txt)}</span>`;
}

// ---- wiring -------------------------------------------------------------------
function wireHead(root) {
  root.querySelectorAll('[data-fnl-tablemode]').forEach((b) => b.addEventListener('click', () => {
    const next = b.dataset.fnlTablemode;
    if (next && next !== tableMode) { tableMode = next; saveTableMode(); tableView = null; paint(); }
  }));
  root.querySelectorAll('[data-fnl-listmode]').forEach((b) => b.addEventListener('click', () => {
    const next = b.dataset.fnlListmode;
    if (next && next !== listMode) { listMode = next; saveListMode(); tableView = null; paint(); }
  }));
}

function wireLeft(root) {
  const left = root.querySelector('.fnl-left');
  if (!left) return;

  // Stage selection (click a bar).
  left.querySelectorAll('[data-fnl-stage]').forEach((b) => b.addEventListener('click', () => {
    selectedStage = b.dataset.fnlStage; saveStage(); paint();
  }));

  // Per-stage AND/OR + Reset.
  left.querySelectorAll('[data-fnl-match]').forEach((b) => b.addEventListener('click', () => {
    const [which, mode] = b.dataset.fnlMatch.split(':');
    cfg[which === 'valuation' ? 'valuationMatch' : 'quantMatch'] = mode === 'any' ? 'any' : 'all';
    saveCfg(); paint();
  }));
  left.querySelector('[data-fnl-reset]')?.addEventListener('click', () => {
    cfg = defaultConfig(); saveCfg(); paint();
  });

  // Market cap.
  left.querySelector('[data-fnl-mc-enable]')?.addEventListener('change', (e) => { cfg.marketCap.enabled = e.target.checked; saveCfg(); paint(); });
  const mcMin = left.querySelector('[data-fnl-mc-min]');
  const mcMax = left.querySelector('[data-fnl-mc-max]');
  mcMin?.addEventListener('input', () => { cfg.marketCap.min = numOrNull(mcMin.value); saveCfg(); liveUpdate(); });
  mcMax?.addEventListener('input', () => { cfg.marketCap.max = numOrNull(mcMax.value); saveCfg(); liveUpdate(); });
  left.querySelectorAll('[data-fnl-mc-preset]').forEach((b) => b.addEventListener('click', () => {
    const [mn, mx] = b.dataset.fnlMcPreset.split(',');
    cfg.marketCap.min = mn === '' ? null : Number(mn);
    cfg.marketCap.max = mx === '' ? null : Number(mx);
    cfg.marketCap.enabled = true; saveCfg(); paint();
  }));

  // Sector exclude.
  left.querySelectorAll('[data-fnl-sector]').forEach((c) => c.addEventListener('change', () => {
    const s = c.dataset.fnlSector;
    const set = new Set(cfg.excludeSectors);
    if (c.checked) set.add(s); else set.delete(s);
    cfg.excludeSectors = [...set]; saveCfg(); paint();
  }));

  // Quantitative / Valuation criteria.
  left.querySelectorAll('[data-fnl-crit]').forEach((rowEl) => {
    const which = rowEl.dataset.fnlCrit;
    const idx = Number(rowEl.dataset.fnlIdx);
    rowEl.querySelectorAll('[data-fnl-field]').forEach((inp) => {
      const field = inp.dataset.fnlField;
      const ev = (field === 'min' || field === 'max') ? 'input' : 'change';
      inp.addEventListener(ev, () => {
        const f = cfg[which][idx]; if (!f) return;
        if (field === 'enabled') f.enabled = inp.checked;
        else if (field === 'metric') f.metric = inp.value;
        else if (field === 'mode') f.mode = inp.value;
        else if (field === 'min') f.min = numOrNull(inp.value);
        else if (field === 'max') f.max = numOrNull(inp.value);
        saveCfg();
        if (ev === 'input') liveUpdate(); else paint();
      });
    });
  });
  left.querySelectorAll('[data-fnl-del]').forEach((b) => b.addEventListener('click', () => {
    const [which, i] = b.dataset.fnlDel.split(':');
    cfg[which].splice(Number(i), 1); saveCfg(); paint();
  }));
  left.querySelectorAll('[data-fnl-add]').forEach((b) => b.addEventListener('click', () => {
    const which = b.dataset.fnlAdd;
    cfg[which].push({ metric: 'roe', mode: 'gte', min: null, max: null, enabled: true });
    saveCfg(); paint();
  }));
  left.querySelector('[data-fnl-keepinflection]')?.addEventListener('change', (e) => { cfg.keepInflection = e.target.checked; saveCfg(); paint(); });

  // Qualitative.
  left.querySelector('[data-fnl-qual-enable]')?.addEventListener('change', (e) => { cfg.qualitative.enabled = e.target.checked; saveCfg(); paint(); });
  left.querySelector('[data-fnl-qual-gov]')?.addEventListener('change', (e) => { cfg.qualitative.requireGovPass = e.target.checked; saveCfg(); paint(); });
  const qMin = left.querySelector('[data-fnl-qual-min]');
  qMin?.addEventListener('input', () => { cfg.qualitative.minTotal = numOrNull(qMin.value); saveCfg(); liveUpdate(); });
}

// Recompute and update counts + table in place (keeps text-input focus). Only the Screened funnel edits
// call this; it rebuilds the table in the current table/list mode.
function liveUpdate() {
  const ctx = ctxRef;
  if (!ctx) return;
  lastRes = runFunnel(companies, cfg, { framework: fwScreenMap(), inflection });
  const base = lastRes.steps[0].after || 1;
  for (const step of lastRes.steps) {
    const c = ctx.root.querySelector(`[data-fnl-count="${step.id}"]`);
    if (c) c.textContent = step.after;
    const d = ctx.root.querySelector(`[data-fnl-drop="${step.id}"]`);
    if (d) d.textContent = stageSubline(step);
    const f = ctx.root.querySelector(`[data-fnl-fill="${step.id}"]`);
    if (f) f.style.width = `${stageWidth(step.after, base)}%`;
  }
  const fw = frameworkRowsFor(frameworkListCompanies());
  let rows = activeDisplayRows();
  if (tableMode === 'qualitative') rows = [...rows].sort((a, b) => (fw.rankByKey.get(a.key) ?? 1e9) - (fw.rankByKey.get(b.key) ?? 1e9));
  const host = ctx.root.querySelector('.fnl-right');
  if (host) {
    const table = buildTable(rows, fw.byKey);
    host.innerHTML = `<div class="fnl-right-head">
      <div><span class="fnl-right-stage">${escapeHtml(stageLabel(selectedStage))}</span>
        <span class="fnl-right-count">${rows.length} companies</span></div>
      ${modeToggles()}
    </div>${tableLegend()}${table.html}`;
    tableOff?.();
    tableView = table.view;
    tableOff = table.wire(ctx.root);
    wireHead(ctx.root);
    requestAnimationFrame(fitFunnelTable);
  }
}

function numOrNull(v) {
  const s = String(v).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
