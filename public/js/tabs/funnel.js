// tabs/funnel.js — THE UNIFIED FRAMEWORK TAB (id 'funnel', titled "Framework"). GLOW-OWNED.
//
// The desk's one screen: screen the universe down to a short list, then read that list on the desk's
// qualitative Framework — in ONE table, with two toggles.
//
//   LEFT  : the funnel — a stage per cut (Universe → Market cap → Sector → Quantitative → Qualitative
//           → Valuation), each a clickable bar showing how many companies survive it, with the editor
//           for the selected stage beneath. (Hidden in Client-list mode, which is a hand-given set.)
//           The panel folds into a slim rail (remembered on the device) so the table can take the
//           full width; the rail keeps one pip per stage with its count, still clickable.
//   RIGHT : one table of the selected list, with two toggles above it —
//             • Financial ⟷ Qualitative : flip the COLUMNS (mkt cap / ROCE / … ⟷ the five framework
//               criteria at 0/1/2 + a Governance gate + the Total out of 10).
//             • Screened ⟷ Client list   : flip the ROW SET (the funnel's survivors ⟷ the client's own
//               uploaded list, kept aside and scored on the same rubric).
//           Both modes open ranked best-first by the Framework total (a Governance fail sorts
//           last), which is the quantitative screen + qualitative score combined. The financial
//           figures are shaded by their position in the selected stage's list (see toneBands).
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
import { runFunnel, defaultConfig, STAGES, sectorCounts, missingDataCount, selectedCriteria } from '../data/funnel.js';
import { FUNDAMENTAL_METRICS, fmtMetric } from '../data/funnel-metrics.js';
import { ACTIVE_KEY, addSaved, renameSaved, sameFilters, uniqueName } from '../data/saved-frameworks.js';
import { savedFrameworks, loadSavedFrameworks, editSavedFrameworks, onSavedFrameworksChange, watchSavedFrameworks } from '../core/saved-frameworks.js';
import * as people from '../core/watchlist-people.js';
import { loadFramework, record as frameworkRecord, onFrameworkChange, watchFramework } from '../core/framework.js';
import { ideaCell } from '../ui/idea-thumb.js';
import { frameworkRows, rankRows } from '../data/framework-rows.js';
import { autoScoreIndex } from '../data/framework-autoscore.js';
import { scorePill, gateBadge, shortLabel } from '../ui/framework-pills.js';
import { openFrameworkDrill } from '../ui/framework-drill.js';
import { ANSWER_EVENT, generateAnswer, newerAnswer, newerStoreAnswers } from '../data/framework-answer.js';
import { getInsight } from '../data/ai-insights-data.js';

export const meta = TAB_META.funnel;

const CFG_KEY = 'glow:funnel:config:v1';
const STAGE_KEY = 'glow:funnel:stage:v1';
const TABLEMODE_KEY = 'glow:funnel:tablemode:v1'; // 'financial' | 'qualitative'
const LISTMODE_KEY = 'glow:funnel:list:v1';       // 'screened' | 'client'
const COLLAPSE_KEY = 'glow:funnel:collapsed:v1';  // '1' when the left panel is folded to its rail
const COLS_KEY = 'glow:funnel:cols:v1';           // which financial columns the reader has chosen (D9)

let ctxRef = null;
let cfg = defaultConfig();
let selectedStage = 'valuation'; // default: the fully-screened list
let tableMode = 'financial';
let listMode = 'screened';
let collapsed = false;           // the left panel folded into a slim rail, so the table spans the page
let companies = [];              // the funnel-fundamentals rows (the screenable universe)
let fundByTicker = new Map();    // ticker → fundamentals row, for joining the financial columns
let fwData = null;               // framework.json (rubric + the client's uploaded company list)
let aiAnswers = null;            // framework-answers.json → companies map (AI reads), or null
// The desk's on-demand AI reads (the popup's Generate button) that are newer than the committed file —
// kept apart so a re-read of the file never drops them, and merged in by date (newer wins).
let storeOverlay = {};
let offAnswerEvent = null;
let overlayChecked = 0;
const OVERLAY_MIN_MS = 60_000;
let autoIndex = null;            // ticker → deterministic financial proxy scores
let inflection = new Set();
let lastRes = null;
let tableView = null;
let tableOff = null;
let loaded = false;
// Freshness for a page that stays open (Codex review on #1654; hard rule 6). The tab's four files are each
// rebuilt on a schedule — the screen and the DCF dashboard copy daily, the AI answers and framework.json on
// their own runs — and were read once per page. A HEAD check on return and every REVALIDATE_MS while
// visible compares each file's validator with the one held; only a changed (or newly readable) file is read
// again, so an unchanged check costs four header-only requests and no JSON parse.
const REVALIDATE_MS = 10 * 60 * 1000;   // the while-visible cadence
const RETURN_MIN_MS = 60 * 1000;         // a return re-checks at most once a minute
const FRESHNESS_FILES = ['data/funnel-fundamentals.json', 'data/dcf-dash.json', 'data/framework.json', 'data/framework-answers.json'];
let fileTags = new Map();     // path -> validator seen at the last successful read (null = could not read)
let lastCheckAt = 0;
let checking = null;
let freshTimer = null;
let onFreshVisible = null;
let pendingPaint = false;      // fresh data arrived while the reader was typing; paint once they stop
let onFreshFocusOut = null;
let visibleCols = null;          // Set<colId> — which financial columns show (D9), device-remembered
let colMenuOpen = false;         // the Columns picker popover open/closed (not persisted)
// H5: show only the companies the desk marked 👍 "idea found via the system" (device-remembered).
const IDEAS_KEY = 'glow:funnel:ideas-only:v1';
let ideasOnly = false;
let offIdeas = null;
let offFrameworkWatch = null;   // re-reads the shared record so colleagues' 👍 marks reach an open view

// ---- device-remembered config -------------------------------------------------
function loadCfg() {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || 'null');
    if (raw && typeof raw === 'object') return mergeCfg(defaultConfig(), raw);
  } catch {}
  return defaultConfig();
}
// `keepEmpty`: a NAMED framework restores exactly what was saved, so a stage whose rules were all
// deleted stays empty rather than coming back as the default rules (which would screen differently).
function mergeCfg(base, saved, { keepEmpty = false } = {}) {
  const out = { ...base, ...saved };
  out.marketCap = { ...base.marketCap, ...(saved.marketCap || {}) };
  out.qualitative = { ...base.qualitative, ...(saved.qualitative || {}) };
  out.excludeSectors = Array.isArray(saved.excludeSectors) ? saved.excludeSectors : base.excludeSectors;
  out.quant = Array.isArray(saved.quant) && (saved.quant.length || keepEmpty) ? saved.quant : base.quant;
  out.valuation = Array.isArray(saved.valuation) && (saved.valuation.length || keepEmpty) ? saved.valuation : base.valuation;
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
function saveCollapsed() { try { localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'); } catch {} }

// ---- J1: saved frameworks — named filter sets SHARED by the whole desk (core/saved-frameworks.js);
// which one is selected stays per device.
let savedActive = null;      // id of the saved framework the filters were loaded from / saved as
let savedForm = null;        // null | 'new' | 'rename' — the inline name box
let savedNote = '';          // one line saying what just happened (or why it could not)
let offSaved = null;
let offSavedWatch = null;
const savedList = () => savedFrameworks();
function loadSaved() {
  try { savedActive = localStorage.getItem(ACTIVE_KEY) || null; } catch { savedActive = null; }
  // The shared list lands after the first paint; a colleague's save reaches an open tab the same way —
  // re-checked every minute while visible and at once on return (watchSavedFrameworks). A repaint
  // waits while the name box is open, so a re-check never takes what the reader is typing.
  offSaved ||= onSavedFrameworksChange(() => { if (ctxRef && loaded && !savedForm) refreshSavedBar(); });
  offSavedWatch ||= watchSavedFrameworks();
  loadSavedFrameworks().catch(() => {});
}
function storeSaved() {
  try { if (savedActive) localStorage.setItem(ACTIVE_KEY, savedActive); else localStorage.removeItem(ACTIVE_KEY); } catch {}
}
const REFUSAL_NOTE = {
  limit: 'Not saved — the shared list is full. Delete a framework you no longer use, then save again.',
  missing: 'Not renamed — a colleague has deleted this framework.',
};
function shareSaved(intent, done) {
  editSavedFrameworks([{ ...intent, by: people.me() || null }]).then(({ accepted, refused }) => {
    if (refused.length) {
      savedNote = REFUSAL_NOTE[refused[0].outcome] || 'Not saved — the shared list refused this change.';
      if (!savedList().some((e) => e.id === savedActive)) { savedActive = null; storeSaved(); }
    // Not accepted and not refused means the send did not get through (an outage, a rate limit) —
    // whatever an earlier read said, so the success note is replaced rather than left standing.
    } else if (!accepted) savedNote = 'Kept on this device — will be shared when the server is reachable.';
    refreshSavedBar();
  }).catch(() => {});
  savedNote = done;
}
function refreshSavedBar() {
  const root = ctxRef?.root;
  const bar = root?.querySelector('[data-fnl-saved-bar]');
  if (!bar) return;
  // An earlier save can finish while the reader is typing a name for the next one: repaint the bar
  // (its note and list may have changed) but keep what they typed, and where the caret was.
  const box = bar.querySelector('[data-fnl-saved-name]');
  const draft = box ? { value: box.value, start: box.selectionStart, end: box.selectionEnd, focused: root.ownerDocument?.activeElement === box } : null;
  bar.outerHTML = savedBar();
  const left = root.querySelector('.fnl-left'); if (left) wireSaved(left);
  const next = draft && root.querySelector('[data-fnl-saved-name]');
  if (next) {
    next.value = draft.value;
    try { next.setSelectionRange(draft.start, draft.end); } catch {}
    if (!draft.focused) next.blur();
  }
}
const normCfg = (c) => mergeCfg(defaultConfig(), JSON.parse(JSON.stringify(c || {})), { keepEmpty: true });
const activeEntry = () => savedList().find((e) => e.id === savedActive) || null;
const savedEdited = () => { const e = activeEntry(); return !!e && !sameFilters(normCfg(e.cfg), normCfg(cfg)); };
// D9: the chosen financial columns. A saved value is reconciled against the catalog (an id the catalog
// no longer carries is dropped), so an older build's list can never show a column that no longer exists.
function loadCols() {
  try {
    const raw = JSON.parse(localStorage.getItem(COLS_KEY) || 'null');
    if (Array.isArray(raw)) { const ok = raw.filter((id) => FIN_COLS.some((c) => c.id === id)); if (ok.length) return new Set(ok); }
  } catch {}
  return new Set(DEFAULT_COLS);
}
function saveCols() { try { localStorage.setItem(COLS_KEY, JSON.stringify([...visibleCols])); } catch {} }

// ---- render -------------------------------------------------------------------
export function render(ctx) {
  ctxRef = ctx;
  if (!onFunnelResize) { onFunnelResize = () => requestAnimationFrame(fitFunnelTable); window.addEventListener('resize', onFunnelResize); }
  cfg = loadCfg();
  loadSaved();
  try { ideasOnly = localStorage.getItem(IDEAS_KEY) === '1'; } catch {}
  // A 👍 marked in the company popup (or by a colleague) reaches the table without a reload.
  // While the saved-framework name box is open the repaint waits (it would replace the reader's typing);
  // closing the box repaints, which brings the colleague's change in then.
  offIdeas ||= onFrameworkChange(() => { if (ctxRef && loaded && !savedForm) paint(); });
  offFrameworkWatch ||= watchFramework();
  // An AI read generated from the company popup reaches the list at once (no reload, no wait for the
  // nightly file): the row's score and its AI tag change as soon as the answer is saved.
  if (!offAnswerEvent) {
    const onAnswer = (e) => {
      const t = String(e?.detail?.ticker || '').toUpperCase(), a = e?.detail?.answer;
      if (!t || !a?.answers) return;
      storeOverlay[t] = newerAnswer(storeOverlay[t], { ticker: t, ...a });
      mergeOverlay();
      pendingPaint = true;
      if (ctxRef && loaded) paintWhenFree();
    };
    window.addEventListener(ANSWER_EVENT, onAnswer);
    offAnswerEvent = () => window.removeEventListener(ANSWER_EVENT, onAnswer);
  }
  try { const s = localStorage.getItem(STAGE_KEY); if (s && STAGES.some((x) => x.id === s)) selectedStage = s; } catch {}
  try { const m = localStorage.getItem(TABLEMODE_KEY); if (m === 'financial' || m === 'qualitative') tableMode = m; } catch {}
  try { const l = localStorage.getItem(LISTMODE_KEY); if (l === 'screened' || l === 'client') listMode = l; } catch {}
  try { collapsed = localStorage.getItem(COLLAPSE_KEY) === '1'; } catch {}
  if (!visibleCols) visibleCols = loadCols();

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
      applyData(rows, fw, answers);
      loaded = true;
      refreshOverlay();
      // No validator baseline here: on a returning visit these bodies may be the service worker's held
      // copy, so a HEAD now would pair today's validator with yesterday's body. The first check therefore
      // re-reads all four fresh and takes its baseline from that read.
      lastCheckAt = Date.now();
      if (ctxRef === ctx) paint();
    });
    watchFreshness();
    return;
  }
  pendingPaint = false;   // this paint already draws whatever fresh data a check swapped in
  paint();
  watchFreshness();
  revalidate();
  refreshOverlay();
}

function applyData(rows, fw, answers) {
  companies = (rows || []).filter((c) => c && c.ticker);
  fundByTicker = new Map(companies.map((c) => [String(c.ticker).toUpperCase(), c]));
  fwData = fw && fw.criteria ? fw : { criteria: [], companies: [] };
  fileAnswers = answers?.companies || null;
  mergeOverlay();
  autoIndex = autoScoreIndex(companies);
}
let fileAnswers = null;
// The file's answers with the on-demand ones laid over them, each company's newer read winning.
function mergeOverlay() {
  const keys = Object.keys(storeOverlay);
  if (!keys.length) { aiAnswers = fileAnswers; return; }
  const out = { ...(fileAnswers || {}) };
  for (const k of keys) out[k] = newerAnswer(out[k], storeOverlay[k]);
  aiAnswers = out;
}
// Pull the store's newer on-demand answers (one list read; at most a minute apart) — every one of them,
// a batch at a time — and repaint as each batch lands.
let overlayReading = false;
function refreshOverlay() {
  if (overlayReading || Date.now() - overlayChecked < OVERLAY_MIN_MS) return;
  overlayChecked = Date.now();
  overlayReading = true;
  const take = (found) => {
    const keys = Object.keys(found || {});
    if (!keys.length) return;
    for (const k of keys) storeOverlay[k] = newerAnswer(storeOverlay[k], found[k]);
    mergeOverlay();
    pendingPaint = true;
    if (ctxRef) paintWhenFree();
  };
  newerStoreAnswers({ ...(fileAnswers || {}), ...storeOverlay }, { onBatch: take })
    .catch(() => {})
    .finally(() => { overlayReading = false; });
}

// A file's validator from a header-only request: the ETag where the server sends one, else its
// Last-Modified and length. null when the file cannot be read (a 404 before a first run, an outage).
function tagOf(path) {
  return fetch(path, { method: 'HEAD', cache: 'no-cache', signal: AbortSignal.timeout(15000) })
    .then((res) => (res.ok ? (res.headers.get('etag') || `${res.headers.get('last-modified') || ''}|${res.headers.get('content-length') || ''}`) : null))
    .catch(() => undefined);   // undefined = the check itself failed; never read as "changed"
}

// Re-check the four files and re-read only when one changed or became readable. The table keeps the
// reader's search, sort and scroll (paint() reuses tableView), and a repaint waits while the saved-name
// box is open. A failed check or read keeps what is on screen and is tried again at the next check.
function revalidate(minGap = RETURN_MIN_MS) {
  if (!loaded || checking) return checking || Promise.resolve(false);
  if (Date.now() - lastCheckAt < minGap) return Promise.resolve(false);
  lastCheckAt = Date.now();
  checking = Promise.all(FRESHNESS_FILES.map((p) => tagOf(p))).then(async (tags) => {
    const changed = new Set();
    FRESHNESS_FILES.forEach((p, i) => {
      const now = tags[i];
      if (now === undefined || now === null) return;                 // unreadable now: keep what we have
      if (!fileTags.has(p) || fileTags.get(p) !== now) changed.add(p);
    });
    if (!changed.size) return false;
    const wantScreen = changed.has('data/funnel-fundamentals.json');
    const wantDash = changed.has('data/dcf-dash.json');
    const [screen, fw, answers] = await Promise.all([
      wantScreen || wantDash ? fundamentals.refresh({ screen: wantScreen, dash: wantDash }) : Promise.resolve({ screenOk: false, dashOk: false }),
      changed.has('data/framework.json') ? revalidatedJson('data/framework.json', { fresh: true }).catch(() => null) : Promise.resolve(null),
      changed.has('data/framework-answers.json') ? revalidatedJson('data/framework-answers.json', { fresh: true }).catch(() => null) : Promise.resolve(null),
    ]);
    const readOk = {
      'data/funnel-fundamentals.json': screen.screenOk,
      'data/dcf-dash.json': screen.dashOk,
      'data/framework.json': !!(fw && fw.criteria),
      'data/framework-answers.json': !!answers,
    };
    if (!Object.values(readOk).some(Boolean)) return false;          // every re-read failed: nothing moves
    const rowsMoved = screen.screenOk || screen.dashOk;
    applyData(rowsMoved ? fundamentals.all() : companies, readOk['data/framework.json'] ? fw : fwData, answers || { companies: fileAnswers });
    // A file's validator is acknowledged only once ITS body was read now, so a failed read is retried.
    FRESHNESS_FILES.forEach((p, i) => { if (changed.has(p) && readOk[p]) fileTags.set(p, tags[i]); });
    pendingPaint = true;
    paintWhenFree();
    return true;
  }).catch(() => false).finally(() => { checking = null; });
  return checking;
}

// The reader is typing in the tab (a repaint would take their caret) or naming a saved framework.
function readerBusy() {
  const root = ctxRef?.root;
  const active = root?.ownerDocument?.activeElement;
  return !!savedForm || !!(active && root?.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
}
// Paint fresh data now, or — while the reader is busy — as soon as focus leaves the field (and, as a
// backstop, at the next freshness tick). Keeps the table's scroll position across the repaint.
function paintWhenFree() {
  if (!pendingPaint || !ctxRef) return;
  if (readerBusy()) {
    if (!onFreshFocusOut && ctxRef.root) {
      const root = ctxRef.root;
      onFreshFocusOut = () => setTimeout(paintWhenFree, 0);
      root.addEventListener('focusout', onFreshFocusOut);
      onFreshFocusOut.root = root;
    }
    return;
  }
  if (onFreshFocusOut) { onFreshFocusOut.root?.removeEventListener('focusout', onFreshFocusOut); onFreshFocusOut = null; }
  pendingPaint = false;
  freshPaint();
}
function freshPaint() { keepTablePosition(paint); }
// Run a repaint and put the table's scroll offset (and the page's) back where the reader left them.
function keepTablePosition(repaint) {
  const sel = '.fnl-right [data-table-scroll]';
  const sc = ctxRef?.root?.querySelector(sel);
  const top = sc ? sc.scrollTop : 0, left = sc ? sc.scrollLeft : 0, pageY = window.scrollY;
  repaint();
  if (!top && !left) return;
  // Rows after the first screenful stream in, so the offset is put back as they arrive (a few frames).
  let frames = 0;
  const restore = () => {
    const next = ctxRef?.root?.querySelector(sel);
    if (!next) return;
    next.scrollLeft = left;
    next.scrollTop = top;
    window.scrollTo(window.scrollX, pageY);
    if (Math.abs(next.scrollTop - top) > 1 && ++frames < 60) requestAnimationFrame(restore);
  };
  restore();
}

function watchFreshness() {
  if (!onFreshVisible) {
    // Returning to the page also asks the shared store for AI reads made while it was hidden (the store
    // read keeps its own one-minute gate), so a colleague's Generate shows here without the 10-minute wait.
    onFreshVisible = () => { if (document.visibilityState === 'visible') { revalidate(); refreshOverlay(); } };
    document.addEventListener('visibilitychange', onFreshVisible);
  }
  if (!freshTimer) freshTimer = setInterval(() => { if (document.visibilityState !== 'visible') return; paintWhenFree(); revalidate(REVALIDATE_MS); refreshOverlay(); }, REVALIDATE_MS);
}

export function destroy() {
  offSaved?.(); offSaved = null;
  offSavedWatch?.(); offSavedWatch = null;
  offIdeas?.(); offIdeas = null;
  offFrameworkWatch?.(); offFrameworkWatch = null;
  offAnswerEvent?.(); offAnswerEvent = null;
  tableOff?.();
  tableOff = null;
  closeColMenu();
  if (onFunnelResize) { window.removeEventListener('resize', onFunnelResize); onFunnelResize = null; }
  if (onFreshVisible) { document.removeEventListener('visibilitychange', onFreshVisible); onFreshVisible = null; }
  if (freshTimer) { clearInterval(freshTimer); freshTimer = null; }
  if (onFreshFocusOut) { onFreshFocusOut.root?.removeEventListener('focusout', onFreshFocusOut); onFreshFocusOut = null; }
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
  const rows = baseDisplayRows();
  return ideasOnly ? rows.filter((r) => ideaCell(r.key || r.ticker)) : rows;
}
function baseDisplayRows() {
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

  const fw = frameworkRowsFor(frameworkListCompanies());
  const rows = orderedRows(activeDisplayRows(), fw);
  const table = buildTable(rows, fw.byKey);
  const clientMode = listMode === 'client';

  ctx.root.innerHTML = `
    ${sectionHead({ title: meta.title })}
    <div class="fnl-grid${clientMode ? ' fnl-grid-noleft' : (collapsed ? ' fnl-collapsed' : '')}">
      ${asideHtml()}
      <section class="fnl-right" style="${stageStyle()}">
        ${rightHead(rows, fw.byKey)}
        ${table.html}
      </section>
    </div>
  `;

  tableOff?.();
  tableView = table.view;
  tableOff = table.wire(ctx.root);
  wireHead(ctx.root);
  wireAside(ctx.root);
  requestAnimationFrame(fitFunnelTable);
}

// The order rows reach the table in. The table's own sort is STABLE, so this is what breaks ties
// under it: by default both views open best-first on the Framework (see buildTable's initialSort),
// and among equal Framework totals the financial view keeps the biggest companies first while the
// qualitative view keeps the shared rank order (data/framework-rows.js → rankRows).
function orderedRows(rows, fw) {
  if (tableMode === 'qualitative') {
    return [...rows].sort((a, b) => (fw.rankByKey.get(a.key) ?? 1e9) - (fw.rankByKey.get(b.key) ?? 1e9));
  }
  const cap = (r) => (typeof r.marketCapCr === 'number' ? r.marketCapCr : -Infinity);
  return [...rows].sort((a, b) => cap(b) - cap(a));
}

// The selected stage's own colour from the funnel ramp, carried onto the table so the list on the
// right reads as the stage the reader picked on the left. The client list (no funnel) sets none and
// falls back to the brand colours in theme.css.
function stageStyle() {
  if (listMode === 'client' || !lastRes) return '';
  const steps = lastRes.steps;
  const i = Math.max(0, steps.findIndex((s) => s.id === selectedStage));
  const [c1, c2] = stageColors(i, steps.length);
  return `--stage-c1:${c1};--stage-c2:${c2}`;
}

function rightHead(rows, byKey) {
  const clientMode = listMode === 'client';
  return `<div class="fnl-right-head">
    <div class="fnl-right-title"><span class="fnl-right-dot" aria-hidden="true"></span>
      <span class="fnl-right-stage">${escapeHtml(clientMode ? 'Client list' : stageLabel(selectedStage))}</span>
      <span class="fnl-right-count">${rows.length} companies</span></div>
    <button type="button" class="fnl-seg fnl-ideas-toggle${ideasOnly ? ' fnl-seg-on' : ''}" data-fnl-ideas aria-pressed="${ideasOnly}"
      title="Show only the companies the desk marked 👍 — ideas found via the system">👍 Ideas${ideasCount() ? ` (${ideasCount()})` : ''}</button>
    ${runAiButton(rows, byKey)}
    ${modeToggles()}
  </div>`;
}

// ---- Run AI for the companies on screen (client call, 10 Dec 2026) ---------------------------------
// "Can I run the AI for this whole screen?" — yes, for the companies on the list that still carry only
// the quick screen score (or no score), at most RUN_AI_CAP per press, in the list's own order (biggest
// companies first on the financial view, the rubric's rank on the qualitative one). One company at a
// time, because each read is a model call over that company's own documents; each finished read
// reaches the list at once through ANSWER_EVENT. Nothing runs without a press, and the first press
// only ARMS it (a second press inside RUN_AI_ARM_MS confirms), because it spends. Stop ends it after
// the company being read now.
export const RUN_AI_CAP = 20;
const RUN_AI_ARM_MS = 6000;
let runAi = null;        // { list:[{ticker,name}], index, done, failed, stopped, finished }
let runAiVisible = null; // the table's visible rows (filtered + sorted), reported through countLabel
let runAiByKey = null;
let runAiArmedUntil = 0;
let runAiArmTimer = null;

export function runAiCandidates(rows, byKey, cap = RUN_AI_CAP) {
  const out = [];
  const seen = new Set();
  for (const r of rows || []) {
    const t = String(r?.ticker || '').toUpperCase();
    if (!t || seen.has(t)) continue;
    const kind = scoreSourceKind(byKey?.get(r.key));
    if (kind === 'ai' || kind === 'desk') continue;
    seen.add(t);
    out.push({ ticker: t, name: r.name || t });
    if (out.length >= cap) break;
  }
  return out;
}

// Keep the button's count in step with the table while the reader types a search or flips Watchlist,
// without repainting the head (an armed confirm or a run in progress is left as it is).
function syncRunAiButton() {
  const btn = ctxRef?.root?.querySelector('[data-fnl-runai]');
  if (!btn || Date.now() < runAiArmedUntil || (runAi && !runAi.finished)) return;
  const n = runAiCandidates(runAiVisible || [], runAiByKey).length;
  btn.hidden = n === 0;
  btn.dataset.fnlRunaiCount = String(n);
  btn.textContent = `Run AI (${n})`;
}

function runAiButton(rows, byKey) {
  rows = runAiVisible || rows;
  byKey = runAiByKey || byKey;
  if (runAi && !runAi.finished) {
    const n = runAi.list.length;
    const at = Math.min(runAi.index + 1, n);
    const cur = runAi.list[runAi.index];
    return `<span class="fnl-runai fnl-runai-on" data-fnl-runai-state="running" role="status" aria-live="polite">
      <span class="fnl-runai-spin" aria-hidden="true"></span>AI reading ${at} of ${n}${cur ? ` · ${escapeHtml(cur.name)}` : ''}
      <button type="button" class="fnl-runai-stop" data-fnl-runai-stop>${runAi.stopped ? 'Stopping…' : 'Stop'}</button></span>`;
  }
  const cands = runAiCandidates(rows, byKey);
  const last = runAi && runAi.finished
    ? `<span class="fnl-runai-note" data-fnl-runai-state="finished">AI read ${runAi.done} of ${runAi.list.length}${runAi.failed ? ` · ${runAi.failed} could not be read` : ''}${runAi.stopped ? ' · stopped' : ''}</span>` : '';
  // Rendered even at zero (hidden), so a search that brings quick-scored rows into view can show it.
  const armed = cands.length > 0 && Date.now() < runAiArmedUntil;
  const label = armed ? `Confirm: run AI for ${cands.length}?` : `Run AI (${cands.length})`;
  const tip = `Read the company's own documents with AI for up to ${RUN_AI_CAP} companies shown in this table (search and Watchlist applied, in its order) that only have the quick score, one at a time. Each takes about a minute.`;
  return `${last}<button type="button" class="fnl-seg fnl-runai-btn${armed ? ' fnl-runai-armed' : ''}" data-fnl-runai data-fnl-runai-count="${cands.length}"${cands.length ? '' : ' hidden'}
    title="${escapeHtml(tip)}">${label}</button>`;
}

function repaintRunAi() {
  if (!ctxRef || !loaded) return;
  if (savedForm || colMenuOpen) { pendingPaint = true; return; }
  // Typing in the table's search (or any field) defers the rebuild until focus leaves, exactly as an AI
  // answer's repaint does; otherwise each step rebuilds the table and keeps the reader's place in it
  // (Codex review, PR #1683).
  if (readerBusy()) { pendingPaint = true; paintWhenFree(); return; }
  keepTablePosition(repaintTable);
}

async function startRunAi() {
  const fw = frameworkRowsFor(frameworkListCompanies());
  const list = runAiCandidates(runAiVisible || orderedRows(activeDisplayRows(), fw), fw.byKey);
  if (!list.length || (runAi && !runAi.finished)) return;
  runAi = { list, index: 0, done: 0, failed: 0, stopped: false, finished: false };
  repaintRunAi();
  for (; runAi.index < list.length; runAi.index += 1) {
    if (runAi.stopped) break;
    repaintRunAi();
    const { ticker, name } = list[runAi.index];
    let job = generateAnswer({ ticker, name });
    let end = await job.done.catch(() => job);
    if (end?.status === 'failed' && /rate-limit|HTTP 429/.test(String(end.reason || ''))) {
      await new Promise((r) => setTimeout(r, 60_000));
      // Stop pressed during the minute's wait: do not start another paid run (Codex review, PR #1683).
      if (runAi.stopped) break;
      job = generateAnswer({ ticker, name });
      end = await job.done.catch(() => job);
    }
    if (end?.status === 'done') runAi.done += 1; else runAi.failed += 1;
  }
  runAi.finished = true;
  repaintRunAi();
}

function ideasCount() {
  try { return baseDisplayRows().filter((r) => ideaCell(r.key || r.ticker)).length; } catch { return 0; }
}

// ---- the left panel: the full funnel, or (folded) a slim rail ------------------
// The rail keeps the funnel's shape in view — one pip per stage with its count, the selected one
// marked — so folding the panel away to read the table never hides which list is on screen, and a
// pip still switches the stage without opening the panel back up.
function asideHtml() {
  // Client-list mode is a hand-given set, not a funnel to tune, so it shows NO left panel at all —
  // the table takes the full width. The "Client list · N companies" identity is in the section head
  // directly above the table (rightHead), so nothing is lost. The funnel's stages/editor and its
  // folded rail are screened-mode only.
  if (listMode === 'client') return '';
  if (collapsed) return `<aside class="fnl-left fnl-left-rail" id="fnl-left">${railHtml(false)}</aside>`;
  return `<aside class="fnl-left" id="fnl-left">
    ${leftHead()}
    ${savedBar()}
    <div class="fnl-stages">${lastRes.steps.map((s, i) => stageBar(s, lastRes, i, lastRes.steps.length)).join('')}</div>
    <div class="fnl-editor">${stageEditor(selectedStage, lastRes.byStage[selectedStage] || lastRes.survivors)}</div>
  </aside>`;
}

const ICON_PANEL_CLOSE = '<svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2.5"/><path d="M7.75 3.75v12.5"/><path d="m13.5 8-2 2 2 2"/></svg>';
const ICON_PANEL_OPEN = '<svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="2.5"/><path d="M7.75 3.75v12.5"/><path d="m11.5 8 2 2-2 2"/></svg>';

function collapseButton() {
  const what = listMode === 'client' ? 'the client list panel' : 'the screening funnel';
  return `<button type="button" class="fnl-collapse" data-fnl-collapse aria-expanded="true" aria-controls="fnl-left" aria-label="Hide ${what}" title="Hide ${what} — the table takes the full width">${ICON_PANEL_CLOSE}</button>`;
}

function railHtml(clientMode) {
  const what = clientMode ? 'the client list panel' : 'the screening funnel';
  const open = `<button type="button" class="fnl-rail-open" data-fnl-collapse aria-expanded="false" aria-controls="fnl-left" aria-label="Show ${what}" title="Show ${what}">${ICON_PANEL_OPEN}</button>`;
  if (clientMode) {
    return `${open}<span class="fnl-rail-label">Client list</span>`;
  }
  const steps = lastRes.steps;
  const base = steps[0].after || 1;
  const pips = steps.map((s, i) => {
    const [c1, c2] = stageColors(i, steps.length);
    const on = s.id === selectedStage;
    // The pip's underline narrows with the stage's survivors, so the rail still reads as a funnel.
    const w = (Math.max(0.18, Math.min(1, s.after / base))).toFixed(3);
    return `<button type="button" class="fnl-pip${on ? ' fnl-pip-active' : ''}" data-fnl-stage="${s.id}" aria-pressed="${on}"
      aria-label="${escapeHtml(s.label)}: ${s.after} companies" title="${escapeHtml(s.label)} · ${s.after} companies"
      style="--c1:${c1};--c2:${c2};--w:${w}"><span class="fnl-pip-count" data-fnl-count="${s.id}">${s.after}</span></button>`;
  }).join('');
  return `${open}<div class="fnl-rail-stages" role="group" aria-label="Funnel stages">${pips}</div><span class="fnl-rail-label" aria-hidden="true">Funnel</span>`;
}

// Fold or unfold the left panel WITHOUT rebuilding the table, so the reader keeps their place in
// it (scroll, search, sort). The layout change itself is instant; what moves is transform/opacity
// only — the table slides from where it was to where it now sits (a FLIP), and the new panel fades
// in from the left — so the switch reads as one panel giving the table its room.
const EASE_DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)';
function setCollapsed(next, focusAfter = true) {
  const root = ctxRef?.root;
  const grid = root?.querySelector('.fnl-grid');
  const right = grid?.querySelector('.fnl-right');
  const aside = grid?.querySelector('.fnl-left');
  if (!grid || !right || !aside || next === collapsed) return;
  const before = right.getBoundingClientRect();

  collapsed = next;
  saveCollapsed();
  grid.classList.toggle('fnl-collapsed', collapsed);
  aside.outerHTML = asideHtml();
  wireAside(root);

  const after = right.getBoundingClientRect();
  const fresh = grid.querySelector('.fnl-left');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const dx = before.left - after.left;
  const sideBySide = Math.abs(before.top - after.top) < 4; // a stacked (narrow) layout just swaps
  if (!reduce && sideBySide && Math.abs(dx) > 1 && right.animate) {
    right.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }], { duration: 260, easing: EASE_DRAWER });
  }
  if (fresh?.animate) {
    fresh.animate(
      reduce ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateX(${collapsed ? -6 : -16}px)` }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: reduce ? 150 : 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    );
  }
  if (focusAfter) fresh?.querySelector('[data-fnl-collapse]')?.focus({ preventScroll: true });
  requestAnimationFrame(fitFunnelTable);
}

function wireAside(root) {
  const aside = root.querySelector('.fnl-left');
  if (!aside) return;
  aside.querySelectorAll('[data-fnl-collapse]').forEach((b) => b.addEventListener('click', () => setCollapsed(!collapsed)));
  if (collapsed) {
    aside.querySelectorAll('[data-fnl-stage]').forEach((b) => b.addEventListener('click', () => {
      selectedStage = b.dataset.fnlStage; saveStage(); paint();
    }));
    return;
  }
  if (listMode !== 'client') wireLeft(root);
}

// The funnel's qualitative STAGE still screens on the shared Framework total/gate — it needs the
// lightweight {total,gate,scoredCount} map keyed by ticker, exactly as before.
function fwScreenMap() {
  const map = new Map();
  try {
    if (!fwData || !(fwData.criteria || []).length) return map;
    const rows = frameworkRows({ ...fwData, companies: frameworkListCompaniesScreened() }, frameworkRecord(), autoIndex, aiAnswers);
    for (const r of rows) { const t = (r.ticker || '').toUpperCase(); if (t) map.set(t, { total: r.total, gate: r.gate, scoredCount: r.scoredCount, scores: r.scores }); }
  } catch {}
  return map;
}
function frameworkListCompaniesScreened() {
  return companies.map((c) => ({ key: String(c.ticker).toUpperCase(), name: c.name || c.ticker, ticker: String(c.ticker).toUpperCase(), sector: c.sector || c.broadSector || null }));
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
    ${tableMode === 'financial' ? columnPicker() : ''}
  </div>`;
}

// D9 — the Columns picker: a popover of every catalog column, the chosen ones ticked. A column a filter
// forces on (D10) is ticked and locked, with a note saying the filter is why — unticking it would hide
// the figure being screened on. "Reset" returns to the default set. Financial view only (the qualitative
// view's columns are the Framework criteria, which are fixed).
function columnPicker() {
  const forced = filterForcedCols();
  const chosen = visibleCols || new Set(DEFAULT_COLS);
  const n = effectiveCols().length;
  const rows = FIN_COLS.map((c) => {
    const isForced = forced.has(c.id);
    const on = isForced || chosen.has(c.id);
    return `<label class="fnl-colopt${isForced ? ' fnl-colopt-forced' : ''}">
      <input type="checkbox" data-fnl-col="${escapeHtml(c.id)}" ${on ? 'checked' : ''} ${isForced ? 'disabled' : ''}>
      <span>${escapeHtml(c.label)}${c.derived ? ' <em class="fnl-colopt-d">derived</em>' : ''}</span>
      ${isForced ? '<em class="fnl-colopt-lock" title="Shown because a filter uses it">filter</em>' : ''}
    </label>`;
  }).join('');
  return `<div class="fnl-colpick" data-fnl-colpick>
    <button type="button" class="fnl-colpick-btn" data-fnl-colmenu aria-haspopup="true" aria-expanded="${colMenuOpen}" title="Choose which financial columns show">
      <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M6.5 2.5v11M10 2.5v11"/></svg>
      Columns <span class="fnl-colpick-n">${n}</span>
    </button>
    <div class="fnl-colmenu" data-fnl-colmenu-panel ${colMenuOpen ? '' : 'hidden'} role="group" aria-label="Choose columns">
      <div class="fnl-colmenu-head"><span>Financial columns</span><button type="button" class="fnl-colmenu-reset" data-fnl-colreset>Reset</button></div>
      <div class="fnl-colmenu-list">${rows}</div>
    </div>
  </div>`;
}

function savedBar() {
  const active = activeEntry(), edited = savedEdited();
  const opts = savedList().map((e) => `<option value="${escapeHtml(e.id)}"${e.id === savedActive ? ' selected' : ''}${e.savedBy ? ` title="Saved by ${escapeHtml(e.savedBy)}"` : ''}>${escapeHtml(e.name)}</option>`).join('');
  const btn = (act, label, title) => `<button type="button" class="fnl-saved-btn" data-fnl-saved-act="${act}" title="${title}">${label}</button>`;
  const form = savedForm ? `<div class="fnl-saved-form">
      <input type="text" data-fnl-saved-name maxlength="60" aria-label="Framework name" placeholder="e.g. Construction companies"
        value="${escapeHtml(savedForm === 'rename' ? (active?.name || '') : uniqueName(savedList(), ''))}">
      <button type="button" class="fnl-saved-btn fnl-saved-primary" data-fnl-saved-act="confirm">${savedForm === 'rename' ? 'Rename' : 'Save'}</button>
      <button type="button" class="fnl-saved-btn" data-fnl-saved-act="cancel">Cancel</button></div>` : '';
  return `<div class="fnl-saved" data-fnl-saved-bar data-edited="${edited}">
    <label class="fnl-saved-pick"><span>Saved frameworks <em class="fnl-saved-shared">· shared with the team</em></span>
      <select data-fnl-saved aria-label="Saved frameworks"><option value="">${savedList().length ? (active ? 'Unsaved filters' : 'Unsaved filters (current)') : 'None saved yet'}</option>${opts}</select></label>
    <div class="fnl-saved-actions">
      ${active && edited ? btn('update', 'Save changes', `Overwrite “${escapeHtml(active.name)}” with the filters on screen`) : ''}
      ${btn('new', active ? 'Save as new' : 'Save', 'Save the filters on screen under a name')}
      ${active ? btn('rename', 'Rename', 'Rename this framework') + btn('delete', 'Delete', 'Delete this saved framework (the filters on screen stay)') : ''}
    </div>
    ${form}
    ${active && edited ? '<p class="fnl-saved-note">Filters changed since this was saved.</p>' : savedNote ? `<p class="fnl-saved-note">${escapeHtml(savedNote)}</p>` : ''}
  </div>`;
}

function stageLabel(id) { return (STAGES.find((s) => s.id === id) || {}).label || id; }

function leftHead() {
  return `<div class="fnl-lefthead">
    <span class="fnl-lefthead-title">Screening funnel</span>
    <span class="fnl-lefthead-end">
      <button type="button" class="fnl-reset" data-fnl-reset>Reset all</button>
      ${collapseButton()}
    </span>
  </div>`;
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
  // Fill the viewport, but never end ABOVE the filter panel's bottom: a short/heavily-filtered list
  // beside a tall filter box used to leave a big blank area on the right (the page looked broken).
  // Reaching the panel's bottom keeps the two columns balanced. Falls back to the viewport when the
  // panel is collapsed, hidden (client list), or stacked above the table on a narrow screen.
  const left = root.querySelector('.fnl-left');
  const leftRect = left ? left.getBoundingClientRect() : null;
  const sideBySide = leftRect ? leftRect.bottom > top + 1 : false; // false when the panel sits above
  const matchPanel = sideBySide ? leftRect.bottom - top : 0;
  const viewportFill = window.innerHeight - top - 20;
  const h = Math.max(360, Math.round(Math.max(viewportFill, matchPanel)));
  sc.style.height = `${h}px`;
  sc.style.maxHeight = `${h}px`;
  sc.style.overflowY = 'auto';
}
let onFunnelResize = null;

// ---- stage editors ------------------------------------------------------------
function stageEditor(id, stageRows) {
  // The starting-point "universe" stage has nothing to edit — it is the full list before any screen. The
  // descriptive line that used to sit here read as clutter under the funnel (client call), so it is gone;
  // the funnel diagram and the table carry the count.
  if (id === 'universe') return '';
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
  // Alphabetical, so a long list is scannable, with a search box to jump to one — the client asked for
  // both. Ticking filters in place (see wireLeft) so the search text and caret survive a toggle.
  const counts = sectorCounts(companies).slice().sort((a, b) => a.sector.localeCompare(b.sector));
  const excluded = new Set(cfg.excludeSectors);
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>Exclude sectors</h4>
      <span class="fnl-ed-note" data-fnl-sector-count>${excluded.size} excluded</span></div>
    <p class="fnl-help">Tick a sector to drop it (commodity, AI-at-risk, hard-to-cover).</p>
    <input type="search" class="fnl-sector-search" data-fnl-sector-search placeholder="Search sectors…" aria-label="Search sectors" autocomplete="off">
    <div class="fnl-sectors" data-fnl-sector-list>
      ${counts.map((s) => `<label class="fnl-sector" data-fnl-sector-row="${escapeHtml(s.sector.toLowerCase())}"><input type="checkbox" data-fnl-sector="${escapeHtml(s.sector)}" ${excluded.has(s.sector) ? 'checked' : ''}><span>${escapeHtml(s.sector)}</span><em>${s.count}</em></label>`).join('')}
    </div>
    <p class="fnl-help fnl-sector-empty" data-fnl-sector-empty hidden>No sector matches that.</p>
  </div>`;
}

function criteriaEditor(which, title, stageRows) {
  const list = cfg[which] || [];
  const missing = missingDataCount(stageRows, list);
  const rows = list.map((f, i) => critRow(which, f, i)).join('');
  // The "keep companies at an inflection point" toggle was removed at the desk's request: nothing feeds
  // the inflection set yet, so it always flagged 0 and did nothing. The rescue logic stays in data/funnel.js
  // (dormant) for when a capex / new-product signal is wired, but there is no UI control for it now.
  return `<div class="fnl-ed">
    <div class="fnl-ed-head"><h4>${escapeHtml(title)}</h4></div>
    ${matchControl(which)}
    <div class="fnl-crits">${rows}</div>
    <button type="button" class="fnl-add" data-fnl-add="${which}">+ Add criterion</button>
    ${missing > 0 ? `<p class="fnl-help fnl-missing">${missing} of these companies have no data for the enabled criteria and are dropped — never counted as a pass.</p>` : ''}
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
    ${criteriaPicker(q)}
    <label class="fnl-range-single">Minimum total (out of ${2 * qualKeysOn(q).length})
      <input type="number" inputmode="numeric" data-fnl-qual-min value="${q.minTotal ?? ''}" min="0" max="${2 * qualKeysOn(q).length}" placeholder="0"></label>
  </div>`;
}

// F1: pick which Framework criteria count, and a minimum score on each (0–2 per criterion).
const qualCriteria = () => (fwData?.criteria || []).filter((c) => c && c.key);
const qualKeysOn = (q) => selectedCriteria(q, qualCriteria().map((c) => c.key));
function criteriaPicker(q) {
  const crit = qualCriteria();
  if (!crit.length) return '';
  const rows = crit.map((c) => {
    const st = q.criteria?.[c.key] || {};
    const on = st.on !== false, min = Number(st.min) || 0;
    const opt = (v, label) => `<option value="${v}"${min === v ? ' selected' : ''}>${label}</option>`;
    return `<div class="fnl-qcrit${on ? '' : ' fnl-qcrit-off'}">
      <label class="fnl-toggle"><input type="checkbox" data-fnl-qual-crit="${escapeHtml(c.key)}" ${on ? 'checked' : ''}><span>${escapeHtml(c.label || c.key)}</span></label>
      <select data-fnl-qual-crit-min="${escapeHtml(c.key)}" aria-label="Minimum score for ${escapeHtml(c.label || c.key)}"${on ? '' : ' disabled'}>${opt(0, 'Any score')}${opt(1, 'At least 1')}${opt(2, 'Must be 2')}</select>
    </div>`;
  }).join('');
  return `<div class="fnl-qcrits" role="group" aria-label="Framework criteria">
    <p class="fnl-help">Tick the criteria to look at and set a minimum score for each (each is scored 0–2). Unticked criteria are ignored.</p>${rows}</div>`;
}

// ---- the financial column catalog (D1–D10) ------------------------------------
// The columns the reader can show in the Financial view. The Framework column always leads and is not
// in here (it is the rank, so it stays). Every column below is opt-in through the Columns picker (D9),
// and an enabled quant/valuation filter force-shows its own metric's column (D10) so the figure you
// screen on is always visible. `trend` columns render the latest three fiscal years (D1/D2); `cagrKind`
// renders a sign-aware long-base CAGR that reads "n/a" when it spans a loss (D4). The rest are plain
// metric cells formatted from FUNDAMENTAL_METRICS. Catalog order is the on-screen column order.
const FIN_COLS = [
  { id: 'marketCapCr', label: 'Mkt cap' },
  { id: 'roce', label: 'ROCE' },
  { id: 'roce3', label: 'ROCE 3Y', trend: true },                                 // D1
  { id: 'roe', label: 'ROE' },
  { id: 'roe3Derived', label: 'ROE 3Y', trend: true, derived: true },             // D2
  { id: 'salesGrowth3y', label: 'Sales 3Y' },
  { id: 'salesCagrFy19', label: 'Sales FY19' },                                   // D3
  { id: 'profitVar3y', label: 'Profit 3Y' },
  { id: 'profitCagrFy19', label: 'Profit FY19', cagrKind: true },                 // D4
  { id: 'debtToEquity', label: 'D/E' },
  { id: 'deExLease', label: 'D/E ex-lease' },                                      // D5
  { id: 'cashConversionPct', label: 'Cash conv' },
  { id: 'fcfLy', label: 'FCF' },                                                   // D6
  { id: 'fcfPctEbitda', label: 'FCF/EBITDA' },                                     // D6
  { id: 'fcfExFinLiab', label: 'FCF ex-fin' },                                     // D7
  { id: 'evEbitda', label: 'EV/EBITDA', derived: true },                           // D8
  { id: 'pe', label: 'P/E' },
  { id: 'pb', label: 'P/B' },
  { id: 'divYieldPct', label: 'Div Y' },
  { id: 'opmPct', label: 'OPM' },
  { id: 'epsGrowth3y', label: 'EPS 3Y' },
  { id: 'epsGrowth5y', label: 'EPS 5Y' },
  // D10 / E2 (client call, Dec 2026): "a column for every single filter" — these were filterable with no
  // column, so a DCF-upside screen narrowed the list without showing the figure it screened on.
  { id: 'npmPct', label: 'NPM' },
  { id: 'intCoverage', label: 'Int cover' },
  { id: 'pledgedPct', label: 'Pledge' },
  { id: 'cmp', label: 'Price' },
  { id: 'dcfUpsidePct', label: 'DCF upside', derived: true },
  { id: 'dcfImpliedGrowthPct', label: 'DCF implied growth', derived: true },
  { id: 'dcfDashFair', label: 'DCF dash fair value' },                              // E1
  { id: 'dcfDashUpsidePct', label: 'DCF dash upside' },                             // E1
];
// The default on-screen set — the columns the tab has always shown, so nothing regresses for a reader
// who never opens the picker.
const DEFAULT_COLS = ['marketCapCr', 'roce', 'roe', 'salesGrowth3y', 'profitVar3y', 'debtToEquity', 'cashConversionPct', 'pe', 'pb', 'divYieldPct'];
const FMT_OF = new Map(FUNDAMENTAL_METRICS.map((m) => [m.key, m.fmt]));

// The ids actually shown: the reader's chosen set, PLUS any enabled quant/valuation filter's metric that
// the catalog carries (D10). Returned in catalog order so columns never reshuffle.
function effectiveCols() {
  const chosen = new Set(visibleCols || DEFAULT_COLS);
  for (const which of ['quant', 'valuation']) {
    for (const f of cfg[which] || []) {
      if (f && f.enabled && FIN_COLS.some((c) => c.id === f.metric)) chosen.add(f.metric);
    }
  }
  return FIN_COLS.filter((c) => chosen.has(c.id));
}
// Which columns are on because a filter forces them (not the reader's own pick) — so the picker can mark
// them and explain why they cannot simply be unticked.
function filterForcedCols() {
  const out = new Set();
  for (const which of ['quant', 'valuation']) {
    for (const f of cfg[which] || []) if (f && f.enabled && FIN_COLS.some((c) => c.id === f.metric)) out.add(f.metric);
  }
  return out;
}

// D1/D2 — the latest three fiscal years as "10·11·17", latest bold, each year named in the title. An
// empty series is a dash, never a zero. `derived` adds a note that this dashboard computed the figure.
function trendCell(arr, label, derived) {
  if (!Array.isArray(arr) || !arr.length) return '<span class="fnl-v fnl-v-none">—</span>';
  const parts = arr.map((p, i) => `<span class="fnl-tr-pt${i === arr.length - 1 ? ' fnl-tr-last' : ''}">${escapeHtml(String(p.v))}</span>`).join('<span class="fnl-tr-sep">·</span>');
  const title = `${label}${derived ? ' (derived)' : ''} — ${arr.map((p) => `${p.fy}: ${p.v}%`).join(', ')}`;
  return `<span class="fnl-trend" title="${escapeHtml(title)}">${parts}</span>`;
}
// D4 — a long-base CAGR that refuses to invent a rate across a loss. A value prints normally; a null with
// a `kind` prints "n/a" with the reason (the sign-change rule), never a dash that reads as missing data.
const CAGR_KIND_WHY = { 'from-loss': 'base year was a loss — no growth rate', 'to-loss': 'latest year is a loss — no growth rate', 'both-loss': 'loss in both years — no growth rate', na: 'not enough history' };
function cagrKindCell(r, bands) {
  const v = r.profitCagrFy19;
  if (typeof v === 'number') return cell(v, 'pct', 'profitCagrFy19', 'Profit CAGR (FY19)', bands);
  const kind = r.profitCagrFy19Kind;
  if (kind && CAGR_KIND_WHY[kind]) return `<span class="fnl-v fnl-v-na" title="${escapeHtml(`Profit CAGR (FY19) — ${CAGR_KIND_WHY[kind]}`)}">n/a</span>`;
  return '<span class="fnl-v fnl-v-none">—</span>';
}

// ---- the table ----------------------------------------------------------------
function buildTable(rows, fwByKey) {
  const qualitative = tableMode === 'qualitative';
  const criteria = fwData?.criteria || [];
  const fwOf = (r) => fwByKey.get(r.key) || null;
  // Measured over the whole selected list, not the table's search/Watchlist filter — see toneBands.
  const bands = toneBands(rows, listMode === 'client' ? 'on the client list' : `at the ${stageLabel(selectedStage)} stage`);

  const finCol = (label, key, fmt) => ({
    label, align: 'right', html: true,
    get: (r) => cell(r[key], fmt, key, label, bands),
    sortValue: (r) => (typeof r[key] === 'number' ? r[key] : -Infinity),
  });
  // The Framework leads (it is what the list is ranked by), then the reader's chosen columns in catalog
  // order (D9), plus any column a filter forces on (D10). A trend column shows three years; the Profit
  // FY19 column reads its sign-aware kind; every other column is a plain metric cell.
  const financialCols = [
    { label: 'Framework', html: true, get: (r) => fwTotalCell(fwOf(r)), sortValue: (r) => fwSort(fwOf(r)) },
    ...effectiveCols().map((c) => {
      if (c.trend) {
        return {
          label: c.label, align: 'right', html: true,
          get: (r) => trendCell(r[c.id], c.label, c.derived),
          sortValue: (r) => { const a = r[c.id]; return Array.isArray(a) && a.length ? a[a.length - 1].v : -Infinity; },
        };
      }
      if (c.cagrKind) {
        return {
          label: c.label, align: 'right', html: true,
          get: (r) => cagrKindCell(r, bands),
          sortValue: (r) => (typeof r[c.id] === 'number' ? r[c.id] : -Infinity),
        };
      }
      return finCol(c.label, c.id, FMT_OF.get(c.id) || 'num');
    }),
  ];
  const qualitativeCols = [
    ...criteria.map((crit) => ({
      label: shortLabel(crit.label), align: 'center', html: true,
      get: (r) => { const f = fwOf(r); if (!f) return '<span class="text-slate-300">—</span>'; return scorePill(f.scores[crit.key], f.source[crit.key], f.source[crit.key] === 'ai' ? f.aiBasis[crit.key] : f.autoBasis[crit.key]); },
      sortValue: (r) => { const f = fwOf(r); return f && f.scores[crit.key] != null ? f.scores[crit.key] : -1; },
    })),
    { label: 'Gov', align: 'center', html: true, get: (r) => { const f = fwOf(r); return f ? gateBadge(f.gate, f.gateSource, f.gateBasis) : '<span class="text-slate-300">—</span>'; }, sortValue: (r) => { const f = fwOf(r); return f ? (f.gate === 'fail' ? 0 : f.gate === 'pass' ? 2 : 1) : 1; } },
    { label: 'Total', align: 'right', html: true, get: (r) => fwTotalCell(fwOf(r)), sortValue: (r) => fwSort(fwOf(r)) },
  ];

  return scoreTable({
    ...(ideasOnly ? { emptyMessage: "No company in this list is marked 👍 yet — open a company and press \"👍 Idea found via the system\"." } : {}),
    rows,
    key: (r) => r.key,
    watchKey: (r) => r.ticker || null,
    name: (r) => r.name || r.ticker,
    // BSE-only companies (no NSE symbol) are keyed by their BSE code, so mark the exchange to make that
    // clear — the identifier would otherwise read as a bare number.
    sub: (r) => `${ideaCell(r.key || r.ticker) ? '👍 Idea · ' : ''}${r.exchange === 'BSE' ? 'BSE ' : ''}${r.ticker || (r.reason ? 'no NSE symbol' : '')}${r.sector ? ' · ' + r.sector : ''}`,
    nameLabel: 'Company',
    searchable: (r) => `${r.name || ''} ${r.ticker || ''} ${r.sector || ''} ${r.broadSector || ''} ${r.exchange || ''}`,
    showRank: false,
    showAvatar: false,
    dense: true,
    wrapHeads: true,
    nameMaxPx: 250,
    columns: qualitative ? qualitativeCols : financialCols,
    initialView: tableView || null,
    // Both views open best-first on the Framework, so the top companies are always the first rows;
    // a header click still re-sorts for the rest of the visit.
    initialSort: qualitative ? { key: 'Total', dir: 'desc' } : { key: 'Framework', dir: 'desc' },
    exportName: `glow-framework-${listMode}-${qualitative ? 'qualitative' : 'financial'}`,
    // Run AI reads the rows the reader can SEE — this table's search, Watchlist toggle and sort applied —
    // so it never spends a model call on a hidden company. The table reports them on every change.
    countLabel: (visible) => { runAiVisible = visible; runAiByKey = fwByKey; syncRunAiButton(); return null; },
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
    ? () => { import('./ai-insights.js').then((m) => { try { m.openCompany(ticker, { onBack: () => openDeepDive(r, fwByKey) }); } catch {} }).catch(() => {}); }
    : null;
  openFrameworkDrill({ company, criteria: fwData?.criteria || [], row, fund: r, onOpenFull });
}

// The Framework score: "8/10" over a small meter, coloured by band (7+ green, 4–6 amber, below that
// grey); a governance fail reads "Gov ✕" in red whatever the total; an unscored row is a dash, never a
// zero. A row with only some criteria scored says how many beside it.
function fwTotalCell(f) {
  if (!f || (!f.scoredCount && !f.gate)) return '<span class="fnl-score-none" title="Not scored yet">—</span>';
  if (f.gate === 'fail') return '<span class="fnl-score fnl-score-fail" title="Governance fail — disqualified whatever the total"><span class="fnl-score-num">Gov ✕</span></span>';
  const n = fwData?.criteria?.length || 5;
  const tone = f.total >= 7 ? 'hi' : f.total >= 4 ? 'mid' : 'lo';
  const fill = Math.max(0, Math.min(1, f.total / (f.max || 10))).toFixed(3);
  const partial = f.scoredCount < n;
  return `<span class="fnl-score fnl-score-${tone}" title="Framework ${f.total} of ${f.max}${partial ? ` · ${f.scoredCount} of ${n} criteria scored` : ''}">
    <span class="fnl-score-num">${f.total}<span class="fnl-score-max">/${f.max}</span></span>
    <span class="fnl-score-meter" aria-hidden="true"><span style="transform:scaleX(${fill})"></span></span>
  </span>${partial ? `<span class="fnl-score-part" title="${f.scoredCount} of ${n} criteria scored"> (${f.scoredCount}/${n})</span>` : ''}${scoreSourceTag(f)}`;
}

// Where a total came from, on its face (client call, 10 Dec 2026: "these numbers are not AI generated,
// so we can't rely on them"). AI = every scored question was read from the company's documents (or typed
// by the desk); Quick = at least one is the screen's financial proxy, which an AI read can move a lot
// (SBI Cards 2/10 quick, 5/10 AI). Open the company and press Generate AI to replace a Quick score.
export function scoreSourceKind(f) {
  if (!f || !f.scoredCount) return null;
  if (!f.autoCount) return f.aiCount ? 'ai' : 'desk';
  // "Part AI" needs a real AI reading: desk scores mixed with the screen's proxies are still Quick
  // (Codex review, PR #1683), and the Quick tooltip says how many the desk typed.
  return f.aiCount ? 'part' : 'quick';
}
function scoreSourceTag(f) {
  const kind = scoreSourceKind(f);
  if (!kind) return '';
  const when = f.aiAnsweredAt ? ` (read ${String(f.aiAnsweredAt).slice(0, 10)})` : '';
  const tip = {
    ai: `AI score — read from the company's own documents${when}`,
    desk: 'Scored by the desk',
    part: `Part AI${when}: ${f.autoCount} of ${f.scoredCount} questions are still the quick screen score — Generate AI to read them all`,
    quick: `${f.typedCount ? `Desk-typed for ${f.typedCount} of ${f.scoredCount} questions; the rest are the` : 'Quick score from'} screen's numbers, not an AI read yet — it can change a lot. Open the company and press Generate AI.`,
  }[kind];
  const label = { ai: 'AI', desk: 'Desk', part: 'Part AI', quick: 'Quick' }[kind];
  return ` <span class="fnl-src fnl-src-${kind}" data-score-source="${kind}" title="${escapeHtml(tip)}">${label}</span>`;
}
function fwSort(f) {
  if (!f) return -2;
  if (f.gate === 'fail') return -1000 + f.total;
  return f.scoredCount ? f.total : -1;
}

// Cell shading — a POSITION IN THE SELECTED LIST, column by column, never a verdict on the company.
// A figure in the top fifth of the stage's companies (or the client list's) is tinted green; one in
// the bottom fifth turns amber. Debt to equity is read the other way round (less debt ranks
// higher). Size and the valuation multiples are left unshaded: a bigger company or a higher P/E is
// not better or worse on its own.
//
// The fifths are measured over the WHOLE selected list, before the table's own search or Watchlist
// filter, on purpose: a company searched for keeps the standing it has in the stage, rather than
// being re-ranked against the handful of rows the search left (and one searched name would leave
// nothing to rank against at all). So every shaded cell's title names that basis — the stage and
// how many companies with a figure it was compared with — which stays true under any filter.
//
// A growth figure below zero is red at any list size: that reading is the sign of the figure itself
// and needs no comparison, so TONE_MIN_ROWS (which guards the fifths) does not apply to it.
const TONE_DIR = { roce: 1, roe: 1, salesGrowth3y: 1, profitVar3y: 1, salesCagrFy19: 1, profitCagrFy19: 1, cashConversionPct: 1, fcfPctEbitda: 1, debtToEquity: -1, deExLease: -1 };
const SHRINKS = new Set(['salesGrowth3y', 'profitVar3y', 'salesCagrFy19', 'profitCagrFy19']);
const TONE_MIN_ROWS = 10; // fewer than this and a "fifth" is one or two companies — no fifths shown

function toneBands(rows, scope) {
  const out = {};
  for (const [key, dir] of Object.entries(TONE_DIR)) {
    const vals = [];
    for (const r of rows) { const v = r[key]; if (typeof v === 'number' && Number.isFinite(v)) vals.push(v); }
    if (vals.length < TONE_MIN_ROWS) continue;
    vals.sort((a, b) => a - b);
    const lo = vals[Math.floor(0.2 * (vals.length - 1))];
    const hi = vals[Math.ceil(0.8 * (vals.length - 1))];
    if (lo === hi) continue; // a column that barely varies has no top or bottom to show
    out[key] = { lo, hi, dir, n: vals.length, scope };
  }
  return out;
}

function toneOf(key, v, bands) {
  if (SHRINKS.has(key) && v < 0) return 'neg';
  const b = bands?.[key];
  if (!b) return '';
  const best = b.dir > 0 ? v >= b.hi : v <= b.lo;
  const worst = b.dir > 0 ? v <= b.lo : v >= b.hi;
  return best ? 'top' : worst ? 'low' : '';
}

function cell(v, fmt, key, label, bands) {
  if (v == null) return '<span class="fnl-v fnl-v-none">—</span>';
  let num = String(v);
  let unit = '';
  if (fmt === 'cr') {
    const txt = String(fmtMetric('marketCapCr', v));
    const m = /^(.*?)(\s*Cr)$/.exec(txt);
    num = m ? m[1] : txt; unit = m ? m[2] : '';
  } else if (fmt === 'pct') unit = '%';
  else if (fmt === 'pctSigned') { unit = '%'; if (typeof v === 'number' && v > 0) num = `+${v}`; }
  else if (fmt === 'x') unit = '×';
  const tone = typeof v === 'number' ? toneOf(key, v, bands) : '';
  const b = bands?.[key];
  const shown = `${num}${unit}`;
  const basis = b ? `of the ${b.n} companies with a figure ${b.scope}${b.dir < 0 ? ' (lower is better)' : ''}` : '';
  const title = tone === 'neg' ? `${label} ${shown} — below zero`
    : tone === 'top' ? `${label} ${shown} — in the top fifth ${basis}`
    : tone === 'low' ? `${label} ${shown} — in the bottom fifth ${basis}`
    : '';
  return `<span class="fnl-v${tone ? ` fnl-v-${tone}` : ''}"${title ? ` title="${escapeHtml(title)}"` : ''}>${escapeHtml(num)}${unit ? `<span class="fnl-unit">${escapeHtml(unit)}</span>` : ''}</span>`;
}

// ---- wiring -------------------------------------------------------------------
function wireHead(root) {
  root.querySelector('[data-fnl-runai]')?.addEventListener('click', () => {
    if (Date.now() < runAiArmedUntil) {
      runAiArmedUntil = 0; clearTimeout(runAiArmTimer);
      startRunAi();
      return;
    }
    runAiArmedUntil = Date.now() + RUN_AI_ARM_MS;
    clearTimeout(runAiArmTimer);
    runAiArmTimer = setTimeout(() => { runAiArmedUntil = 0; repaintRunAi(); }, RUN_AI_ARM_MS + 50);
    repaintRunAi();
    ctxRef?.root?.querySelector('[data-fnl-runai]')?.focus();
  });
  root.querySelector('[data-fnl-runai-stop]')?.addEventListener('click', () => {
    if (runAi && !runAi.finished) { runAi.stopped = true; repaintRunAi(); }
  });
  root.querySelector('[data-fnl-ideas]')?.addEventListener('click', () => {
    ideasOnly = !ideasOnly; try { localStorage.setItem(IDEAS_KEY, ideasOnly ? '1' : '0'); } catch {}
    tableView = null; paint();
  });
  root.querySelectorAll('[data-fnl-tablemode]').forEach((b) => b.addEventListener('click', () => {
    const next = b.dataset.fnlTablemode;
    if (next && next !== tableMode) { closeColMenu(); tableMode = next; saveTableMode(); tableView = null; paint(); }
  }));
  root.querySelectorAll('[data-fnl-listmode]').forEach((b) => b.addEventListener('click', () => {
    const next = b.dataset.fnlListmode;
    if (next && next !== listMode) { closeColMenu(); listMode = next; saveListMode(); tableView = null; paint(); }
  }));

  // D9 — the Columns picker.
  root.querySelector('[data-fnl-colmenu]')?.addEventListener('click', (e) => { e.stopPropagation(); setColMenu(!colMenuOpen, root); });
  root.querySelectorAll('[data-fnl-col]').forEach((cb) => cb.addEventListener('change', () => {
    const id = cb.dataset.fnlCol;
    if (!visibleCols) visibleCols = loadCols();
    if (cb.checked) visibleCols.add(id); else visibleCols.delete(id);
    saveCols();
    tableView = null;
    repaintTable();     // rebuild the table (and the picker) in place, keeping the menu open
  }));
  root.querySelector('[data-fnl-colreset]')?.addEventListener('click', () => {
    visibleCols = new Set(DEFAULT_COLS); saveCols(); tableView = null; repaintTable();
  });
}

// Rebuild only the right section (the head + table) from the current funnel result — for a column
// change, which alters the table's columns but not the funnel's stages or the left panel.
function repaintTable() {
  const ctx = ctxRef; if (!ctx) return;
  const fw = frameworkRowsFor(frameworkListCompanies());
  const rows = orderedRows(activeDisplayRows(), fw);
  const host = ctx.root.querySelector('.fnl-right');
  if (!host) return;
  const table = buildTable(rows, fw.byKey);
  host.innerHTML = `${rightHead(rows, fw.byKey)}${table.html}`;
  tableOff?.();
  tableView = table.view;
  tableOff = table.wire(ctx.root);
  wireHead(ctx.root);
  requestAnimationFrame(fitFunnelTable);
}

// The Columns popover's open/close, with a document-level outside-click and Escape to dismiss. The
// listeners use a stable reference and capture phase, so a table rebuild (which re-runs wireHead) never
// stacks duplicates, and closeColMenu() always detaches them (also on destroy()).
function onColDocClick(e) { const root = ctxRef?.root; if (root && !e.target.closest('[data-fnl-colpick]')) closeColMenu(); }
function onColKey(e) { if (e.key === 'Escape') { const root = ctxRef?.root; closeColMenu(); root?.querySelector('[data-fnl-colmenu]')?.focus(); } }
function setColMenu(open, root) {
  colMenuOpen = open;
  const panel = root.querySelector('[data-fnl-colmenu-panel]');
  const btn = root.querySelector('[data-fnl-colmenu]');
  if (panel) panel.hidden = !open;
  if (btn) btn.setAttribute('aria-expanded', String(open));
  document.removeEventListener('click', onColDocClick, true);
  document.removeEventListener('keydown', onColKey, true);
  if (open) { document.addEventListener('click', onColDocClick, true); document.addEventListener('keydown', onColKey, true); }
}
function closeColMenu() {
  colMenuOpen = false;
  const root = ctxRef?.root;
  const panel = root?.querySelector('[data-fnl-colmenu-panel]');
  const btn = root?.querySelector('[data-fnl-colmenu]');
  if (panel) panel.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
  document.removeEventListener('click', onColDocClick, true);
  document.removeEventListener('keydown', onColKey, true);
}

function wireSaved(left) {
  left.querySelector('[data-fnl-saved]')?.addEventListener('change', (e) => {
    const entry = savedList().find((x) => x.id === e.target.value);
    savedForm = null; savedNote = '';
    if (entry) { cfg = normCfg(entry.cfg); savedActive = entry.id; saveCfg(); }
    else savedActive = null;
    storeSaved(); paint();
  });
  const nameBox = left.querySelector('[data-fnl-saved-name]');
  const confirmName = () => {
    const name = nameBox?.value || '';
    const list = savedList();
    if (savedForm === 'rename' && savedActive) {
      const renamed = renameSaved(list, savedActive, name).find((e) => e.id === savedActive);
      if (renamed) shareSaved({ op: 'rename', id: savedActive, name: renamed.name }, 'Renamed.');
    } else {
      const { entry } = addSaved(list, name, cfg);
      if (!entry) savedNote = 'You have reached the limit of saved frameworks — delete one first.';
      else { savedActive = entry.id; shareSaved({ op: 'save', id: entry.id, name: entry.name, cfg: entry.cfg }, `Saved as “${entry.name}” for the whole team.`); }
    }
    savedForm = null; storeSaved(); paint();
  };
  nameBox?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); confirmName(); }
    else if (e.key === 'Escape') { e.preventDefault(); savedForm = null; paint(); }
  });
  if (nameBox) { nameBox.focus(); nameBox.select(); }
  left.querySelectorAll('[data-fnl-saved-act]').forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.fnlSavedAct;
    savedNote = '';
    if (act === 'new' || act === 'rename') savedForm = act;
    else if (act === 'cancel') savedForm = null;
    else if (act === 'confirm') return confirmName();
    else if (act === 'update' && savedActive) {
      const e = activeEntry();
      if (e) shareSaved({ op: 'save', id: e.id, name: e.name, cfg: JSON.parse(JSON.stringify(cfg)) }, 'Changes saved.');
    } else if (act === 'delete' && savedActive) {
      const name = activeEntry()?.name || 'this framework';
      if (!window.confirm(`Delete “${name}” for the whole team? The filters on screen stay as they are.`)) return;
      const id = savedActive; savedActive = null; storeSaved();
      shareSaved({ op: 'delete', id }, `Deleted “${name}”.`);
    }
    paint();
  }));
}

function wireLeft(root) {
  const left = root.querySelector('.fnl-left');
  if (!left) return;

  // Stage selection (click a bar).
  left.querySelectorAll('[data-fnl-stage]').forEach((b) => b.addEventListener('click', () => {
    selectedStage = b.dataset.fnlStage; saveStage(); paint();
  }));

  wireSaved(left);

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

  // Sector exclude. Toggling updates the funnel in place (not a full repaint) so the search box below
  // and whatever the reader has typed into it survive each tick.
  left.querySelectorAll('[data-fnl-sector]').forEach((c) => c.addEventListener('change', () => {
    const s = c.dataset.fnlSector;
    const set = new Set(cfg.excludeSectors);
    if (c.checked) set.add(s); else set.delete(s);
    cfg.excludeSectors = [...set]; saveCfg();
    const note = left.querySelector('[data-fnl-sector-count]');
    if (note) note.textContent = `${set.size} excluded`;
    liveUpdate();
  }));
  // Search within the sector list — pure client-side show/hide, no repaint, so focus and tick state hold.
  const sectorSearch = left.querySelector('[data-fnl-sector-search]');
  if (sectorSearch) {
    const sectorList = left.querySelector('[data-fnl-sector-list]');
    const sectorEmpty = left.querySelector('[data-fnl-sector-empty]');
    sectorSearch.addEventListener('input', () => {
      const q = sectorSearch.value.trim().toLowerCase();
      let shown = 0;
      sectorList?.querySelectorAll('[data-fnl-sector-row]').forEach((el) => {
        const match = !q || el.dataset.fnlSectorRow.includes(q);
        el.hidden = !match; if (match) shown += 1;
      });
      if (sectorEmpty) sectorEmpty.hidden = shown > 0;
    });
  }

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

  // Qualitative.
  left.querySelector('[data-fnl-qual-enable]')?.addEventListener('change', (e) => { cfg.qualitative.enabled = e.target.checked; saveCfg(); paint(); });
  left.querySelector('[data-fnl-qual-gov]')?.addEventListener('change', (e) => { cfg.qualitative.requireGovPass = e.target.checked; saveCfg(); paint(); });
  const qMin = left.querySelector('[data-fnl-qual-min]');
  qMin?.addEventListener('input', () => { cfg.qualitative.minTotal = numOrNull(qMin.value); saveCfg(); liveUpdate(); });
  const critState = (key) => { cfg.qualitative.criteria = { ...(cfg.qualitative.criteria || {}) }; return (cfg.qualitative.criteria[key] = { ...(cfg.qualitative.criteria[key] || {}) }); };
  left.querySelectorAll('[data-fnl-qual-crit]').forEach((box) => box.addEventListener('change', () => {
    critState(box.dataset.fnlQualCrit).on = box.checked; saveCfg(); paint();
  }));
  left.querySelectorAll('[data-fnl-qual-crit-min]').forEach((sel) => sel.addEventListener('change', () => {
    critState(sel.dataset.fnlQualCritMin).min = Number(sel.value) || 0; saveCfg(); paint();
  }));
}

// Recompute and update counts + table in place (keeps text-input focus). Only the Screened funnel edits
// call this; it rebuilds the table in the current table/list mode.
function liveUpdate() {
  const ctx = ctxRef;
  if (!ctx) return;
  lastRes = runFunnel(companies, cfg, { framework: fwScreenMap(), inflection });
  // J1: a typed edit can move the filters away from (or back to) the saved framework — redraw just that bar.
  const bar = ctx.root.querySelector('[data-fnl-saved-bar]');
  if (bar && bar.dataset.edited !== String(savedEdited())) {
    savedNote = '';
    bar.outerHTML = savedBar();
    const left = ctx.root.querySelector('.fnl-left'); if (left) wireSaved(left);
  }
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
  const rows = orderedRows(activeDisplayRows(), fw);
  const host = ctx.root.querySelector('.fnl-right');
  if (host) {
    const table = buildTable(rows, fw.byKey);
    host.innerHTML = `${rightHead(rows, fw.byKey)}${table.html}`;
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
