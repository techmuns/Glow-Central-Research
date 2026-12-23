// data/screener-kpis-shared.js — G4 (client call, Dec 2026): Screener's own Insights table — the sector KPIs
// (stores, SSSG, order book, AAUM …) by quarter and by year — shown in the 5-Minute Idea exactly as
// Screener prints it, and handed to the AI writer as a block it may cite.
//
// Pure and dependency-light, shared by the browser (data/screener-kpis.js, ui/screener-kpi-table.js), the
// AI writer (data/ai-insights-live.js) and the runner (scripts/collect-screener-kpi-focus.mjs).
//
// Two copies can hold a company, and the newer read wins:
//   • the FOCUS file, public/data/screener-kpi-focus.json — the companies the desk asked to keep (the top
//     of the client list and of the screener), re-read on request with the premium login and COMMITTED,
//     so it outlives both the 30-day artifact and the subscription;
//   • the daily collector's capture (/api/screener-insights), ~550 companies.
// Nothing is computed: every value is the string Screener printed, with the document it cited.
import { validateScreenerInsightCompanies, screenerInsightIdentity, withoutMisdatedProjections } from './screener-insights-shared.js';

export const KPI_FOCUS_PATH = 'data/screener-kpi-focus.json';
export const KPI_FOCUS_ID = 'screener-kpi-focus';
export const KPI_QUARTERS = 8;   // columns shown — Screener's own Insights tab shows two years of quarters
export const KPI_YEARS = 6;

const norm = (t) => String(t || '').trim().toUpperCase();
const time = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : -Infinity; };

/** A focus file, validated: { version, sourceId, updatedAt, companies, failed? }. Throws when malformed. */
export function validateKpiFocus(doc) {
  if (!doc || doc.version !== 1 || doc.sourceId !== KPI_FOCUS_ID || !Number.isFinite(Date.parse(doc.updatedAt || '')) ||
      !Array.isArray(doc.companies)) throw Error('Invalid Screener KPI focus file');
  validateScreenerInsightCompanies(doc.companies);
  if (doc.failed !== undefined && !Array.isArray(doc.failed)) throw Error('Invalid Screener KPI focus failures');
  return doc;
}

/**
 * The newer of the copies that carry a table. A copy whose latest check FAILED still carries its last good
 * rows under their original read date (the capture keeps them so), so it stays eligible — the caller says
 * that the latest check failed. An empty read never wins over rows.
 */
export function pickKpiCompany(...candidates) {
  let best = null;
  for (const c of candidates) {
    if (!c || !Array.isArray(c.rows) || !c.rows.length) continue;
    if (!best || time(c.checkedAt) > time(best.checkedAt)) best = c;
  }
  return best;
}

/** The company key a ticker reads under (Screener's own URL key — the NSE symbol, or BSE code). */
export const kpiKey = (ticker) => norm(ticker);

/**
 * One periodicity of a company's Insights as a table: the last `maxCols` periods any metric reports, in
 * time order, one row per metric. A metric with no value inside the window is left out (it is history the
 * columns do not reach), never drawn as a row of dashes.
 */
export function periodTable(rows, periodicity, maxCols) {
  const list = (rows || []).filter((r) => r && r.periodicity === periodicity && Array.isArray(r.values))
    .map((r) => ({ ...r, values: withoutMisdatedProjections(r.values) })).filter((r) => r.values.length);
  const periods = new Map();
  for (const r of list) for (const v of r.values) if (v?.period && !periods.has(v.period)) periods.set(v.period, v.label || v.period);
  const cols = [...periods.keys()].sort().slice(-maxCols).map((period) => ({ period, label: periods.get(period) }));
  const inWindow = new Set(cols.map((c) => c.period));
  const out = [];
  for (const r of list) {
    const byPeriod = new Map(r.values.filter((v) => inWindow.has(v.period)).map((v) => [v.period, v]));
    if (!byPeriod.size) continue;
    const latest = [...r.values].sort((a, b) => String(a.period).localeCompare(String(b.period))).at(-1);
    out.push({ metric: r.metric, unit: r.unit || '', cells: cols.map((c) => byPeriod.get(c.period) || null), source: latest?.source || null });
  }
  return { periods: cols, rows: out };
}

/** Both tables for a company, plus its read date. Null when there is nothing to show. */
export function kpiTables(company, { quarters = KPI_QUARTERS, years = KPI_YEARS } = {}) {
  if (!company?.rows?.length) return null;
  const quarterly = periodTable(company.rows, 'quarterly', quarters);
  const yearly = periodTable(company.rows, 'yearly', years);
  if (!quarterly.rows.length && !yearly.rows.length) return null;
  return { quarterly, yearly, checkedAt: company.checkedAt || null, companyUrl: company.companyUrl || null };
}

const fmtDate = (iso) => {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
};
export const kpiReadDate = fmtDate;

/**
 * The block the AI writer receives: each metric with its unit and its last few printed values, newest
 * last, under the read date. Cited as [Dashboard: Screener] (the same source family as FUNDAMENTALS).
 * Bounded, so a company with forty metrics cannot crowd out the rest of the evidence.
 */
export function kpiBrief(company, label, { perMetric = 6, maxMetrics = 24, maxChars = 4000 } = {}) {
  const t = kpiTables(company);
  if (!t) return '';
  const lines = [];
  const add = (table, kind) => {
    for (const r of table.rows) {
      if (lines.length >= maxMetrics) return;
      // A kept "(P)" column is the company's own projection or target: say so in words to the writer.
      const pts = table.periods.map((p, i) => (r.cells[i] ? `${String(p.label).replace(/\s*\(P\)/, ' (company projection)')} ${r.cells[i].value}` : null)).filter(Boolean).slice(-perMetric);
      if (pts.length) lines.push(`- ${r.metric}${r.unit ? ` (${r.unit})` : ''}, ${kind}: ${pts.join('; ')}`);
    }
  };
  add(t.quarterly, 'quarterly');
  add(t.yearly, 'yearly');
  if (!lines.length) return '';
  let body = `SECTOR KPIs — ${label}'s operating metrics as Screener's Insights table prints them (from the company's own filings and presentations), read ${fmtDate(t.checkedAt) || 'on an unknown date'}. Cite them as [Dashboard: Screener]; never extend a series past its last printed value:\n${lines.join('\n')}`;
  if (body.length > maxChars) body = `${body.slice(0, maxChars).replace(/\n[^\n]*$/, '')}\n- (further metrics omitted for length)`;
  return body;
}

/** A focus-file company entry built from a Screener company URL key (the runner's read target). */
export function focusTarget(ticker, { name = '', inPortfolio = false, inUniverse = true } = {}) {
  const key = norm(ticker);
  const identity = screenerInsightIdentity(`https://www.screener.in/company/${encodeURIComponent(key)}/`);
  if (!identity) return null;
  return { ...identity, name: name || key, inPortfolio, inUniverse };
}

/**
 * Fold new reads into a focus file. A company read now replaces its entry only when the read carries a
 * table, or there was no table before (Screener answered and prints none); a failed read keeps the last
 * good entry and is listed under `failed` with its reason. Nothing is ever dropped from the file.
 */
export function mergeKpiFocus(existing, { companies = [], failures = [] } = {}, now = new Date().toISOString()) {
  const byKey = new Map((existing?.companies || []).map((c) => [kpiKey(c.companyKey), c]));
  for (const c of companies) {
    const key = kpiKey(c.companyKey);
    const old = byKey.get(key);
    if (c.rows?.length || !old?.rows?.length) byKey.set(key, c);
  }
  const readKeys = new Set(companies.map((c) => kpiKey(c.companyKey)));
  const failed = [
    ...(existing?.failed || []).filter((f) => !readKeys.has(kpiKey(f.ticker)) && !failures.some((n) => kpiKey(n.ticker) === kpiKey(f.ticker))),
    ...failures.map((f) => ({ ticker: kpiKey(f.ticker), reason: String(f.reason || 'internal'), at: f.at || now })),
  ];
  const doc = { version: 1, sourceId: KPI_FOCUS_ID, updatedAt: now,
    companies: [...byKey.values()].sort((a, b) => kpiKey(a.companyKey).localeCompare(kpiKey(b.companyKey))), failed };
  return validateKpiFocus(doc);
}
