// data/ai-insights-live.js — THE FREE AUTO-UPDATE: AI Alerts → a company's sector KPIs → its
// AI Insights one-pager.
//
// The founder's ask: when an alert hits a company's sector KPI, its one-pager should update by
// itself — showing WHAT changed, WHY, HOW (good / watch / bad) and WHEN — and nudge the score,
// and it must be FREE. This is that, at ZERO credits. It reads two things the dashboard already
// has in hand:
//   1. the saved 14-day AI Alerts window (`ai-alerts.cached` — no live fetch, no model), and
//   2. the sector-KPI reading those alerts already carry (`card.kpis`, computed deterministically
//      by kpi-impact.js from the sector ontology during ranking).
// Nothing here fetches, scrapes or calls a model. The whole cost is reading a window already loaded.
//
// HONESTY. Every line is the alert's own: the date is the event's day, the headline is the source's
// headline, the KPI and its one-line mechanism are kpi-impact.js's, and the direction (good / watch /
// bad) is the alert's own reading. No number is invented. The score nudge is bounded (±4), labelled
// "auto · from alerts", and the written score always stays visible beside it. "Nothing changed" and
// "not checked yet" are kept apart — a cold cache is never reported as a calm fortnight.

import { ideaQuestion } from './idea-question.js';
import * as alerts from './ai-alerts.js';
import * as kpi from './kpi-impact.js';
import * as coverage from './coverage.js';
import * as fundamentals from './fundamentals.js';
import * as screen from './funnel-fundamentals.js';
import * as brokers from './broker-reports.js';
import { brokerHeadline, brokerDirection } from './broker-reports-shared.js';
import { currentSymbol } from './announcement-identity.js';
import { authHeaders } from '../core/host-context.js';
import { DEEP_DIVE_CHAR_BUDGET } from '../research/evidence-shared.js';

const TONE = { positive: 'good', negative: 'bad', neutral: 'watch' };

/** A bounded per-event contribution to the live Business-quality nudge. Neutral events move nothing. */
function contribution(event) {
  const weight = event?.importance === 'high' ? 2 : 0.75;
  if (event?.direction === 'positive') return weight;
  if (event?.direction === 'negative') return -weight;
  return 0;
}

// The ranked report, memoised per scope for a minute — as the IN-FLIGHT PROMISE, not just the
// result, so opening several one-pagers at once shares ONE alert read instead of starting a
// collect each. A read that resolves to nothing is dropped from the memo so a later open can retry.
let reportCache = { at: 0, byScope: new Map() };
const REPORT_TTL_MS = 60_000;

/**
 * The ranked AI Alerts report for a scope. The SAVED window first (`cached` — instant when warm,
 * which it is whenever AI Alerts, the landing page, has been opened); only if nothing is saved does
 * it actively `collect` once (the same read AI Alerts does, pooled). No model, no paid call either
 * way. The shared read is never tied to one caller's `isCurrent` — if that reader leaves, the read
 * still completes for the others; each caller re-checks its own `isCurrent` after awaiting.
 */
function reportFor(scope) {
  if (Date.now() - reportCache.at > REPORT_TTL_MS) reportCache = { at: Date.now(), byScope: new Map() };
  if (reportCache.byScope.has(scope)) return reportCache.byScope.get(scope);
  const promise = (async () => {
    let report = null;
    try { report = await alerts.cached({ scope }); } catch { report = null; }
    if (!report) { try { report = await alerts.collect({ scope }); } catch { report = null; } }
    return report;
  })();
  reportCache.byScope.set(scope, promise);
  promise.then((r) => { if (!r) reportCache.byScope.delete(scope); }).catch(() => reportCache.byScope.delete(scope));
  return promise;
}

/**
 * Start reading the ranked report for a scope NOW, in the background, so the "What's changed" box on
 * a one-pager is warm by the time a reader opens one. The first read is a full alert collection and
 * can take 20–30s cold; kicking it off when the tab mounts means the reader waits far less (often not
 * at all) when they open a company. Fire-and-forget, memoised, safe to call repeatedly.
 */
export function prewarm(scope = 'portfolio') {
  try { reportFor(scope); } catch { /* best effort — the open will read it anyway */ }
}

/** Drop the memoised reports so the next read is fresh — used by an explicit "Refresh report". */
export function invalidateReports() {
  reportCache = { at: 0, byScope: new Map() };
}

/**
 * The company's ranked card. A family holding is read from the Portfolio window — authoritative (a
 * holding with no card there has no alerts in 14 days) and warm (Portfolio is the default landing
 * scope). Any other company (a watchlist or universe pick) is read from the Universe window, which
 * covers every company. Returns `{ card, status }`:
 *   'ok'   — a card was found for this company,
 *   'none' — the alerts were read but nothing moved this company in the last 14 days,
 *   'cold' — the alerts could not be read at all right now.
 * `isCurrent` lets the caller abandon the (sliced) ranking if the reader moves on.
 */
export async function cardFor(ticker, isCurrent = () => true) {
  const want = currentSymbol(ticker) || String(ticker || '').toUpperCase();
  const scope = coverage.has(want) ? 'portfolio' : 'universe';
  const report = await reportFor(scope);
  if (!isCurrent() || !report) return { card: null, status: 'cold' };
  const card = (report.allCards || []).find((c) => c.ticker === want);
  return card ? { card, status: 'ok' } : { card: null, status: 'none' };
}

/**
 * The live updates for one card: one row per (alert event, KPI it moves), newest first, plus a
 * bounded Business-quality nudge. Reads ONLY `card.kpis` (kpi-impact.js's result) and `card.events`
 * — every field shown is the alert's or the ontology's own, never composed here.
 */
export function updatesFromCard(card) {
  const items = card?.kpis?.items || [];
  const byId = new Map((card?.events || []).map((e) => [e.id, e]));
  // ONE ROW PER DEVELOPMENT, not per KPI. The same filing used to repeat once for every KPI it
  // touched (a buyback as EPS AND Cash; a monthly update as Domestic AND Export volumes). Now each
  // event is one row that leads with the filing's own headline (the substance), carries the figures
  // a filed result actually reported and the KPIs it bears on as tags, and links to the source so a
  // reader can open the real filing and come back. No generic "why this KPI matters" filler.
  const groups = new Map();
  const order = [];
  const countedEvents = new Set();
  let delta = 0;
  for (const item of items) {
    const event = item.eventId != null ? byId.get(item.eventId) : null;
    const key = item.eventId != null ? `e:${item.eventId}` : `k:${item.key}:${item.name}`;
    let g = groups.get(key);
    if (!g) {
      const direction = event?.direction || 'neutral';
      g = {
        when: item.day || event?.day || null,
        headline: event?.headline || item.triggerLabel || item.name,  // the filing's own words
        trigger: item.triggerLabel || '',
        url: event?.url || null,                                       // the real filing/source, opened in a new tab
        source: item.source || event?.feedLabel || '',
        direction,
        tone: TONE[direction] || 'watch',
        high: event?.importance === 'high',
        figures: [],      // [{ kpi, value }] — a filed result's own figure, in the source's words
        kpis: [],         // KPIs the event bears on that carry no figure
        _seen: new Set(),
      };
      groups.set(key, g);
      order.push(g);
    }
    if (!g._seen.has(item.name)) {
      g._seen.add(item.name);
      if (item.value) g.figures.push({ kpi: item.name, value: item.value });
      else g.kpis.push(item.name);
    }
    if (item.eventId != null && !countedEvents.has(item.eventId)) {
      countedEvents.add(item.eventId);
      delta += contribution(event);
    }
  }
  for (const g of order) delete g._seen;
  const updates = order.sort((a, b) => String(b.when || '').localeCompare(String(a.when || '')));
  const qualityDelta = Math.max(-4, Math.min(4, Math.round(delta)));
  return { updates, qualityDelta, group: card?.kpis?.groupLabel || null };
}

/**
 * The company's sector scorecard — the metrics ITS sector is judged on — read straight from the
 * sector-KPI ontology already in the dashboard (kpi-impact.js). Names only (the sector's own list,
 * not generic globals); live values fill in from results/filings via the updates above. Free, no
 * model. Returns `{ group, groupLabel, sector, names }` or null where the company has no sector.
 */
export async function sectorProfileFor(ticker) {
  let onto = kpi.snapshot();
  if (!onto) { try { onto = await kpi.load({ wait: true }); } catch { onto = null; } }
  if (!onto) return null;
  const ctx = kpi.companyContext(onto, currentSymbol(ticker) || String(ticker || '').toUpperCase());
  if (!ctx) return null;
  const names = [];
  for (const key of onto.groups?.[ctx.group]?.kpis || []) {
    const name = onto.kpis?.[key]?.name;
    if (name) names.push(name);
    if (names.length >= 12) break;
  }
  return { group: ctx.group, groupLabel: ctx.groupLabel, sector: ctx.sector, names };
}

// ---------------------------------------------------------------------------------------
// THE AI WRITER — a short, grounded "Our view" for any company, on Run.
//
// This is the ONE metered step in AI Insights, and it reuses the dashboard's existing Ask Research
// pipeline: the SAME Claude-on-Bedrock credential (CLAUDE_KEY), the SAME same-origin `/api/research`
// route, and the SAME grounded-evidence assembly — so there is no new token to configure. It fires
// only on an explicit Run, and the one-pager caches the result, so a re-open never re-spends. If the
// provider is not configured, or anything fails, it returns a status the caller falls back on — the
// page then shows the free live-facts view and nothing breaks.

let researchConfig = null; // cached per session: is the AI provider configured on this deployment?
async function researchConfigured() {
  if (researchConfig !== null) return researchConfig;
  try {
    const r = await fetch('api/research', { headers: { accept: 'application/json', ...authHeaders('api/research') }, cache: 'no-store' });
    const b = await r.json();
    researchConfig = b?.configured === true;
  } catch { researchConfig = false; }
  return researchConfig;
}

// A compact, figure-rich text block of the company's Screener fundamentals + our fair-value band,
// handed to the AI writer so its "what we like / don't like" can be specific and explain WHY — rather
// than generic ("revenue rose"). Every number here is Screener's own (reproduced) or our labelled
// fair-value rule. Returns '' when we have no fundamentals captured for the company.
function fundamentalsBrief(sym, name, valued = null) {
  const f = fundamentals.byTicker(sym);
  if (!f) return '';
  const r = { ...(f.ratios || {}), ...(valued ? { pe: valued.pe, marketCap: Math.round(valued.marketCapCr) } : {}) }; const g = f.growth || {}; const a = f.annual || {};
  const L = [`FUNDAMENTALS (Screener, reproduced; ${f.basis}) — cite as [Dashboard: Screener]; use these exact figures:`];
  const rat = [];
  if (Number.isFinite(r.marketCap)) rat.push(`Market cap ₹${r.marketCap} cr`);
  if (Number.isFinite(r.pe)) rat.push(`P/E ${r.pe}`);
  if (Number.isFinite(r.roe)) rat.push(`ROE ${r.roe}%`);
  if (Number.isFinite(r.roce)) rat.push(`ROCE ${r.roce}%`);
  if (Number.isFinite(r.debtToEquity)) rat.push(`Debt/Equity ${r.debtToEquity}`);
  if (Number.isFinite(r.divYield)) rat.push(`Dividend yield ${r.divYield}%`);
  if (Number.isFinite(r.bookValue)) rat.push(`Book value ₹${r.bookValue}`);
  if (rat.length) L.push('Ratios: ' + rat.join(', '));
  if (g.sales) L.push(`Compounded SALES growth — 3y ${g.sales.y3 ?? '—'}%, 5y ${g.sales.y5 ?? '—'}%, 10y ${g.sales.y10 ?? '—'}%`);
  if (g.profit) L.push(`Compounded PROFIT growth — 3y ${g.profit.y3 ?? '—'}%, 5y ${g.profit.y5 ?? '—'}%, 10y ${g.profit.y10 ?? '—'}%`);
  const yrs = a.years || [];
  if (yrs.length) {
    const take = Math.max(0, yrs.length - 6);
    const cols = yrs.slice(take);
    const row = (lbl, arr) => (arr && arr.length)
      ? `${lbl}: ${cols.map((_, i) => { const v = arr[take + i]; return Number.isFinite(v) ? v : '—'; }).join(' / ')}` : null;
    L.push(`Annual by year (${cols.join(' / ')}):`);
    for (const [lbl, arr] of [['  Sales ₹cr', a.sales], ['  Net profit ₹cr', a.netProfit], ['  OPM %', a.opm], ['  EPS ₹', a.eps]]) {
      const line = row(lbl, arr); if (line) L.push(line);
    }
  }
  if (f.pros?.length) L.push('Screener pros: ' + f.pros.slice(0, 5).join('; '));
  if (f.cons?.length) L.push('Screener cons: ' + f.cons.slice(0, 5).join('; '));
  const fv = fundamentals.fairValueFor(sym, {});
  if (fv?.meaningful) {
    // NB: no "my"/"our" + a finance noun anywhere in this brief or the prompt — that trips
    // questionNeedsPortfolio() on the research Worker and the whole write is refused (portfolio gate).
    const anchor = fv.method === 'relative' && Number.isFinite(fv.peMedian)
      ? `its own normal ~${Math.round(fv.peMedian)}x — the median it has historically traded at${Number.isFinite(fv.peMedian5y) ? `, ~${Math.round(fv.peMedian5y)}x over the last 5 years` : ''}`
      : `a fair P/E of ~${fv.fairPe.toFixed(0)}x on ${Number.isFinite(fv.inputs?.growth) ? `~${Math.round(fv.inputs.growth)}% growth` : 'a thin growth record'}`;
    L.push(`Glow fair-value band (relative to its own history, a guide not a target): ₹${Math.round(fv.fairLow)}–₹${Math.round(fv.fairHigh)} `
      + `(${anchor}); it currently trades at ${Number.isFinite(fv.currentPe) ? `${fv.currentPe}x` : 'an unknown multiple'}.`);
  }
  return L.join('\n');
}

// The same kind of block from the Framework screen's file (funnel-fundamentals.json, Screener's
// tracked-universe export, ~5,600 companies), for a company the richer fundamentals capture above does
// not hold. Astra Microwave's report on 17 Dec 2026 was written with no revenue, profit, margin or P/E
// because that capture covers 181 companies. Every figure is Screener's own; ROE by year is derived and
// says so. Returns '' when the company is in neither file.
const fin = (v) => Number.isFinite(v);
function screenBrief(sym, name, valued = null) {
  const r = valued || screen.byTicker(sym);
  if (!r) return '';
  const L = [`FUNDAMENTALS (Screener, reproduced; ${name}) — cite as [Dashboard: Screener]; use these exact figures:`];
  const rat = [];
  const add = (ok, text) => { if (ok) rat.push(text); };
  add(fin(r.marketCapCr), `Market cap ₹${Math.round(r.marketCapCr)} cr`);
  add(fin(r.cmp), `Price ₹${r.cmp}`);
  add(fin(r.pe), `P/E ${r.pe}`);
  add(fin(r.pb), `P/B ${r.pb}`);
  add(fin(r.evEbitda), `EV/EBITDA ${r.evEbitda}`);
  add(fin(r.roce), `ROCE ${r.roce}%`);
  add(fin(r.roe), `ROE ${r.roe}%`);
  add(fin(r.opmPct), `Operating margin ${r.opmPct}%`);
  add(fin(r.npmPct), `Net margin ${r.npmPct}%`);
  add(fin(r.debtToEquity), `Debt/Equity ${r.debtToEquity}`);
  add(fin(r.intCoverage), `Interest cover ${r.intCoverage}x`);
  add(fin(r.divYieldPct), `Dividend yield ${r.divYieldPct}%`);
  add(fin(r.pledgedPct), `Promoter shares pledged ${r.pledgedPct}%`);
  if (rat.length) L.push('Ratios: ' + rat.join(', '));
  const gr = [];
  if (fin(r.salesGrowth3y)) gr.push(`sales 3y ${r.salesGrowth3y}%`);
  if (fin(r.profitVar3y)) gr.push(`profit 3y ${r.profitVar3y}%`);
  if (fin(r.epsGrowth3y)) gr.push(`EPS 3y ${r.epsGrowth3y}%`);
  if (fin(r.epsGrowth5y)) gr.push(`EPS 5y ${r.epsGrowth5y}%`);
  if (fin(r.salesCagrFy19)) gr.push(`sales ${r.salesCagrFy19Span || 'since FY19'} ${r.salesCagrFy19}% a year`);
  if (fin(r.profitCagrFy19) && r.profitCagrFy19Kind === 'ok') gr.push(`profit ${r.profitCagrFy19Span || 'since FY19'} ${r.profitCagrFy19}% a year`);
  if (gr.length) L.push('Compounded growth: ' + gr.join(', '));
  const yrs = Array.isArray(r.annualYears) ? r.annualYears : [];
  const series = (lbl, arr) => (Array.isArray(arr) && arr.length === yrs.length && arr.some(fin)) ? `  ${lbl}: ${arr.map((v) => (fin(v) ? v : '—')).join(' / ')}` : null;
  const rows = [series('Sales ₹cr', r.revenueSeries), series('Net profit ₹cr', r.patSeries)].filter(Boolean);
  if (yrs.length && rows.length) { L.push(`Annual by year (${yrs.join(' / ')}):`); L.push(...rows); }
  const byFy = (lbl, arr) => (Array.isArray(arr) && arr.length ? `${lbl}: ${arr.filter((x) => fin(x?.v)).map((x) => `${x.fy} ${x.v}%`).join(', ')}` : null);
  for (const line of [byFy('ROCE by year', r.roce3), byFy('ROE by year (derived from Screener profit and equity)', r.roe3Derived)]) if (line) L.push(line);
  const cash = [];
  const rs = (v) => (v < 0 ? `−₹${-v}` : `₹${v}`);
  if (fin(r.cfOperationsLy)) cash.push(`operating cash flow last year ${rs(r.cfOperationsLy)} cr${fin(r.cfOperationsPy) ? ` (year before ${rs(r.cfOperationsPy)} cr)` : ''}`);
  if (fin(r.fcfLy)) cash.push(`free cash flow last year ${rs(r.fcfLy)} cr${fin(r.fcfPctEbitda) ? ` (${r.fcfPctEbitda}% of EBITDA)` : ''}`);
  if (fin(r.cashConversionPct)) cash.push(`cash conversion ${r.cashConversionPct}%`);
  if (cash.length) L.push('Cash: ' + cash.join(', '));
  return L.length > 1 ? L.join('\n') : '';
}

// The desk's captured broker research on the company — reproduced verbatim (each broker's own rating,
// target, upside and rating change), never invented — handed to the AI writer so it can weigh the
// Street's view against the numbers. Latest report per broker, newest first. Broker reports are not an
// Ask Research evidence source, so without this block the writer would never see them; it is the one
// place the detailed report reads them. Returns '' when none is captured for the company.
function brokerBrief(sym) {
  try {
    if (!sym || !brokers.isLoaded()) return '';
    const mine = brokers.reports().filter((r) => r.ticker === sym && r.publishedAt);
    if (!mine.length) return '';
    const byBroker = new Map();
    for (const r of [...mine].sort((a, b) => String(a.publishedAt).localeCompare(String(b.publishedAt)))) byBroker.set(r.broker, r);
    const latest = [...byBroker.values()].sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
    const pos = latest.filter((r) => brokerDirection(r) === 'positive').length;
    const neg = latest.filter((r) => brokerDirection(r) === 'negative').length;
    const L = ['BROKER NOTES (the desk\'s captured broker research, reproduced — cite as [Dashboard: Broker reports]; rating, target, the report\'s own headline and any figures parsed from it; latest report per broker. Use these verbatim; never invent a rating, target, figure, or a headwind/tailwind that is not stated here):'];
    for (const r of latest.slice(0, 12)) {
      const bits = [brokerHeadline(r)];
      if (r.points) bits.push(`titled "${String(r.points).replace(/\s+/g, ' ').trim().slice(0, 120)}"`);
      if (r.revGrowth) bits.push(String(r.revGrowth).replace(/\s+/g, ' ').trim());
      if (r.eps) bits.push(String(r.eps).replace(/\s+/g, ' ').trim());
      if (r.ratingChangeWords) bits.push(String(r.ratingChangeWords).replace(/\s+/g, ' ').trim());
      L.push(`- ${bits.join(' — ')}${r.publishedAt ? ` (${String(r.publishedAt).slice(0, 10)})` : ''}`);
    }
    L.push(`Coverage: ${latest.length} broker${latest.length > 1 ? 's' : ''} with a recent note, ${pos} positive / ${neg} cautious.`);
    L.push('An upside here was measured on the note\'s own date, at that day\'s price: never present it as today\'s.');
    L.push('NOTE: the desk captures each broker report\'s call, headline and the figures parsed from it — NOT the full PDF body, so detailed headwinds/tailwinds, sector-average tables and full KPI breakdowns are not available here. Do not state any that are not printed above.');
    return L.join('\n');
  } catch { return ''; }
}

/**
 * An AI-written short view for one company, grounded in the dashboard's own evidence. Returns
 * `{ status, text?, message? }`:
 *   'ok'           — `text` is the model's grounded answer (prose, with [Dashboard: X] citations),
 *   'unconfigured' — the AI provider is not set up on this deployment (fall back, no spend),
 *   'error'        — the step failed (fall back),
 *   'stale'        — the reader moved on before it finished.
 * Grounding: the evidence is assembled by Ask Research's own `buildResearchEvidence`, which resolves
 * the company FROM THE PROMPT TEXT — so the prompt names the symbol (upper-case) and the full name.
 * The prompt deliberately avoids "my/our portfolio/holdings" wording, so it never trips the private
 * portfolio-connection gate.
 */
/** The prices this dashboard holds for a company beside the screen file's saved one, each with its own time. */
async function quotesFor(sym) {
  const read = (job) => job.catch(() => null);
  return (await Promise.all([
    read((async () => { const live = await import('./breakout-live.js'); await live.refresh(); const q = live.quote(sym); return q && { price: q.price, at: q.quoteAt, source: 'Breakouts' }; })()),
    read((async () => { const e = await import('./earnings-live.js'); await e.load(); const r = e.byTicker(sym); return r && { price: r.ltp, at: e.meta()?.fetchedAt, source: 'Earnings Hub' }; })()),
    read((async () => { const t = await import('./technicals.js'); await t.load(); const r = t.rowFor(sym); return r && { price: r.cmp, at: r.bar_date && `${r.bar_date}T15:30:00+05:30`, source: 'Breakouts' }; })()),
  ])).filter(Boolean);
}

export async function writeIdea({ ticker, name, isCurrent = () => true, onText = null, onStage = null, startReading = true } = {}) {
  if (!(await researchConfigured())) return { status: 'unconfigured' };
  if (!isCurrent()) return { status: 'stale' };
  const sym = currentSymbol(ticker) || String(ticker || '').toUpperCase();
  const scope = coverage.has(sym) ? 'portfolio' : 'universe';
  const label = name || sym;
  try { await fundamentals.load(); } catch { /* the brief is optional; the alert/earnings evidence still stands */ }
  try { await brokers.load(); await brokers.loadOlder(); } catch { /* broker notes are optional too */ }
  try { await screen.load(); } catch { /* the screen file is the fallback brief; optional too */ }
  // G4: Screener's sector-KPI table (stores, SSSG, order book …) — optional, like the two above.
  let kpiText = '';
  try {
    const [{ load: kpisLoad, forTicker: kpiFor }, { kpiBrief }] = await Promise.all([import('./screener-kpis.js'), import('./screener-kpis-shared.js')]);
    await kpisLoad();
    const hit = kpiFor(sym);
    kpiText = hit ? kpiBrief(hit.company, label) : '';
  } catch { /* no KPI table: the report is written without it */ }
  // One P/E for the whole report: the one on the company's own Screener page (idea-context.js pageValued).
  const history = new Map(), row = screen.byTicker(sym);
  const { pageValued } = await import('./idea-context.js');
  const readHistory = async (t) => { try { const { loadHistory } = await import('./metric-history.js'); const got = await loadHistory(t); if (got.status === 'ok') history.set(t, got.record); } catch { /* the screen file's own figure stands */ } };
  const valued = (r) => pageValued(r, history.get(String(r?.ticker || '').toUpperCase()));
  await readHistory(sym);
  const own = valued(row), changed = own && own !== row ? own : null;
  const brief = fundamentalsBrief(sym, label, changed) || screenBrief(sym, label, changed);
  const brokerText = brokerBrief(sym);

  // What was read about the company, side by side: management on the latest con-call (its own transcript,
  // data/call-reading-shared.js), and its annual report, presentations, earlier promises and news
  // (data/company-research-shared.js). Both are saved for the whole desk, so a second report reads them for
  // free. The report is still written without either, and says so.
  let callText = '', callNote = '', researchText = '', researchNote = '', research = null, rivalsText = '', priceText = '';
  if (onStage) { try { onStage('reading'); } catch { /* the caller's painter */ } }
  await Promise.all([(async () => {
    try {
      const [{ readCallForReport }, { callBrief, callReadingReason }] = await Promise.all([import('./call-reading.js'), import('./call-reading-shared.js')]);
      const call = await readCallForReport({ ticker: sym, name: label }, { isCurrent });
      if (call.state === 'ready') callText = callBrief(call.reading, { company: label, filedOn: call.transcript?.date });
      else callNote = callReadingReason(call.reason);
    } catch { callNote = 'The transcript could not be read just now'; }
  })(), (async () => {
    try {
      const [{ ensureResearch, researchReason }, { researchBrief }, { latestTranscript }, concalls] = await Promise.all([import('./company-research.js'), import('./company-research-shared.js'), import('./call-reading-shared.js'), import('./concall-scans.js')]);
      const { savedResearch } = await import('./company-research.js');
      let filedSince = null;
      try { if (!concalls.isLoaded()) await concalls.load(); filedSince = latestTranscript(sym, concalls.all())?.date || null; } catch { /* the saved research decides by its age alone */ }
      // `startReading: false` writes from what is already saved: nothing is started and nothing is waited for.
      const got = startReading ? await ensureResearch(sym, { filedSince }) : { research: await savedResearch(sym), reason: 'not-read' };
      research = got.research;
      researchText = researchBrief(research, { company: label });
      if (!researchText) researchNote = researchReason(got.reason);
    } catch { researchNote = 'the research reader did not answer'; }
  })(), (async () => {
    try {
      const { rivalsBrief, rivalsOf, priceNeeds } = await import('./idea-context.js');
      const classified = await fetch('data/company-classification.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      // The classification covers ~650 companies; the screen file prints the same listed industry for ~2,000.
      const industryOf = (t) => classified?.companies?.[t]?.industry || screen.byTicker(t)?.industry || null;
      const [quotes] = await Promise.all([quotesFor(sym), ...rivalsOf(sym, screen.all(), industryOf).slice(1).map((r) => readHistory(String(r.ticker || '').toUpperCase()))]);
      rivalsText = rivalsBrief(sym, screen.all(), industryOf, valued);
      priceText = priceNeeds({ pe: own?.pe, price: own?.cmp, quotes });
    } catch { /* no rivals or price block: the report is written without it */ }
  })()]);
  if (!isCurrent()) return { status: 'stale' };
  if (onStage) { try { onStage('writing'); } catch { /* the caller's painter */ } }

  // The instructions live in idea-question.js, pure and tested (verify-framework-idea-view.mjs).
  const question = ideaQuestion({ label, sym, brief, brokerText, kpiText, callText, callNote, researchText, researchNote, rivalsText, priceText });

  let evidence;
  try {
    const estate = await import('../research/estate.js');
    // A deep-dive report reads the company's whole recent history, not Ask Research's Q&A sample —
    // so it fits to the much larger DEEP_DIVE budget and tells the Worker to admit the bigger packet.
    // The evidence is retrieved for THE COMPANY, not for the template. Retrieving on the whole template
    // read its words ("fact", "total", "investor", broker names) as six companies, turned it into a
    // portfolio-wide comparison that took 62K of the 90K budget, and narrowed the window to the date
    // of a broker note — so Astra Microwave's 17 Dec 2026 report was written from three generic rows
    // a source and said there was no recent announcement. The template still goes to the writer as is.
    const retrieval = `${label} (${sym}): results, con-calls, orders, filings, announcements, broker reports, news, holdings, insider trades`;
    evidence = await estate.buildResearchEvidence({ question: retrieval, scope, charBudget: DEEP_DIVE_CHAR_BUDGET });
  } catch { return { status: 'error', message: 'Could not gather the data to write from.' }; }
  if (!isCurrent()) return { status: 'stale' };

  // A connection cut before the ending is not an answer. On 24 Dec 2026 Ajax's was cut 15 seconds in with nothing
  // written, and a report cut half way would have been saved for the desk as a whole one. Asked once more, never twice.
  const request = { question, scope: evidence.scope || scope, webResearch: false, deepDive: true, history: [], evidence };
  let out = await writeReport(request, { onText, isCurrent });
  if (out.status === 'cut' && isCurrent()) out = await writeReport(request, { onText, isCurrent });
  if (out.status === 'cut') return { status: 'error', message: 'The connection to the AI was cut before the report was finished.' };
  // Each filing and article the report cites carries its own address, so the saved copy stays checkable.
  if (out.status === 'ok') { const { linkSources } = await import('./company-research-shared.js'); out.text = linkSources(out.text, research); }
  return out;
}

/** One asking of the report writer: ok, error, stale, or `cut` when the stream stopped with no ending of its own. */
export async function writeReport(request, { onText = null, isCurrent = () => true, fetchImpl = fetch } = {}) {
  let res;
  try {
    res = await fetchImpl('api/research', {
      method: 'POST',
      headers: { accept: 'application/x-ndjson', 'content-type': 'application/json', ...authHeaders('api/research') },
      body: JSON.stringify(request),
    });
    if (!res.ok || !res.body) {
      const e = await res.json().catch(() => ({}));
      return { status: 'error', message: e.message || `The AI step is unavailable (HTTP ${res.status}).` };
    }
  } catch { return { status: 'error', message: 'The AI step could not be reached.' }; }
  let text = '', model = null, ended = false, buf = '';
  const read = (ln) => {
    let ev;
    try { ev = JSON.parse(ln); } catch { return null; }
    if (ev?.type === 'text') { text += ev.text; if (onText) { try { onText(text); } catch { /* render guard is the caller's */ } } }
    else if (ev?.type === 'error') return { status: ev.reason === 'incomplete_stream' ? 'cut' : 'error', message: ev.message || 'The AI step failed.' };
    else if (ev?.type === 'done') { ended = true; if (typeof ev.model === 'string') model = ev.model; }
    return null;
  };
  try {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (!isCurrent()) { try { await reader.cancel(); } catch { /* already closed */ } return { status: 'stale' }; }
      buf += done ? dec.decode() : dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = done ? '' : lines.pop() || '';
      for (const ln of lines) { const failed = ln.trim() && read(ln.trim()); if (failed) return failed; }
      if (done) break;
    }
  } catch { return { status: 'cut' }; }
  text = text.trim();
  if (!ended) return { status: 'cut' };
  return text ? { status: 'ok', text, model } : { status: 'error', message: 'The AI step returned nothing.' };
}
