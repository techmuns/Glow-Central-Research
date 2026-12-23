// GLOW-OWNED. THEMES (C1–C9, client call Dec 2026): "the sector comes and the beneficiaries of the sector …
// first order, second order … public or private, that is a filter … whenever there is an update … the
// tracker updates and shows us this company". One theme at a time; the first is the client's case study,
// Components for Defence (India), screened B2B2G.
//
// Four views of one tracker file (data/theme-tracker.js):
//   Public   — listed companies, each read from WHO ITS ORDERS ARE FROM in its own filings (C2, C7);
//   Private  — private companies funded in the theme, with what their own description says (C8);
//   Updates  — the newest filings, headlines and rounds, NEW since this device last looked (C3, C9);
//   Theses   — what VCs and sell-side analysts have published on the theme (C1).
// Above them, the sector map (C5): drivers, blockers, winners and losers, top public and private — every
// one of them a count or a list of records, never a judgement written here.
import { TAB_META } from './catalog.js';
import { THEMES, themeById, builtInSectors, READING_LABEL, ORDER_OF, themeFromDefinition, wordLabel } from '../data/themes.js';
import * as tracker from '../data/theme-tracker.js';
import * as customThemes from '../data/custom-themes.js';
import { isCustomThemeId, MAX_WORDS, MAX_CUSTOM_THEMES, READY_MADE_SECTORS, readyMadeLabel, themeIdOf, withoutExcluded } from '../data/custom-themes-shared.js';
// G5: a theme's file less the companies the desk took out of it — shown at once, before the next build drops them.
const themeData = (id) => withoutExcluded(tracker.data(id), customThemes.exclusionsFor(id));
import * as refreshRegistry from '../core/refresh.js';
import { sectionHead, scoreTable, openDrill, openModal, closeModal } from '../ui/screener.js';
import { escapeHtml as esc } from '../core/dom.js';
import { exportRows } from '../ui/export.js';
import { themeReport, roundsBehind, stageLabel } from '../data/theme-report.js';
import { themeReportHtml, dealsTableHtml } from '../ui/theme-report.js';
import { researchFor } from '../data/theme-research.js';
import * as companyAi from '../data/private-company-ai.js';
import { installChartTips } from '../ui/chart-tip.js';

export const meta = TAB_META.themes;
// The Report opens first (founder, 9 Dec 2026): a sector report read like Dealroom's, private companies first.
// "Updates" was read as "is the data updating?", so it is "What's new"; Programmes says what it is.
const ALL_VIEWS = [['report', 'Report'], ['private', 'Private'], ['public', 'Public'], ['programmes', 'Defence programmes'], ['updates', 'What’s new'], ['theses', 'Theses']];
// The published market figures and the cited exits of a built-in theme are data/theme-research.js; a theme
// the desk makes has neither.
// The report's own controls and the desk's saved AI readings of the theme's private companies.
let report = { measure: 'count', stage: 'all', open: [] }; // open: the long lists shown in full
let aiEntries = {}, aiRead = { theme: null, ok: false, configured: false, reason: null }, aiFill = { running: false, progress: '', message: '' };
// C4: the built-in themes plus the desk's own (each with `status` 'built' | 'building').
const themesAll = () => [...THEMES, ...customThemes.list().map((d) => ({ ...themeFromDefinition(d), status: d.status, def: d }))];
const themeOf = (id) => themesAll().find((t) => t.id === id) || null;
// C9: Programmes only for a theme that names programmes (a custom theme has none).
// Only the Report is shown (founder, 10 Dec 2026: "remove all this toggle … just hide from the live
// dashboard"). The other views keep their data, code and tests; they are hidden, not removed. Setting
// localStorage 'glow:themes:all-views' to '1' shows them again on this device (the browser suite does).
const ALL_VIEWS_KEY = 'glow:themes:all-views';
const allViewsOn = () => { try { return localStorage.getItem(ALL_VIEWS_KEY) === '1'; } catch { return false; } };
const viewsFor = (theme) => (allViewsOn() ? ALL_VIEWS.filter(([id]) => id !== 'programmes' || theme.programmes?.length) : ALL_VIEWS.filter(([id]) => id === 'report'));
let notice = null; // one line after a create / delete, in the desk's words
let offTips = null; // the Report's chart tooltips (ui/chart-tip.js)
const STATE_KEY = 'glow:themes:view:v2'; // v2: everyone opens on the new Report once
let ctxRef = null, table = null, tableOwner = null, tableView = {}, offData = null, offCustom = null, lifecycle = [];
// The NEW baseline is fixed for the mounted visit: read once per theme before this visit marks anything
// seen, so a repaint (a filter, a background re-read) keeps the badges; the stored watermark moves on
// for the next visit only.
let baseline = {};
// Updates show a page at a time; every counted row is reachable through "Show more".
const UPDATES_PAGE = 150;
let updatesShown = UPDATES_PAGE;
let state = (() => { try { const v = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); if (v && typeof v === 'object') return { theme: themeById(v.theme) || isCustomThemeId(v.theme) ? v.theme : THEMES[0].id, view: ALL_VIEWS.some(([id]) => id === v.view) ? v.view : 'report', india: v.india !== false, kind: ['all', 'filing', 'news', 'funding'].includes(v.kind) ? v.kind : 'all', mine: v.mine === true }; } catch {} return { theme: THEMES[0].id, view: 'report', india: true, kind: 'all', mine: false }; })();
const save = () => { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {} };

const day = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—'; };
const safeUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; } };
const link = (url, text) => { const u = safeUrl(url); return u ? `<a data-norow href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(text)} ↗</a>` : esc(text); };
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
const crore = (v) => (Number.isFinite(v) ? `₹${v.toLocaleString('en-IN', { maximumFractionDigits: v < 100 ? 2 : 0 })} Cr` : '—');
// C9: the stated value of a company's orders — a sum over the orders that state one, with the rest counted.
const valueCell = (r) => (r.ordersWithValue ? `${crore(r.orderValueCr)}<span class="block text-[11px] text-slate-500">${r.ordersWithValue} of ${r.orders} order${r.orders === 1 ? '' : 's'} state a value${r.foreignOrders ? ` · ${r.foreignOrders} in another currency` : ''}</span>` : r.orders ? `<span class="text-slate-500" title="None of its order filings states a rupee value">not stated</span>` : '—');
const READING_TONE = { b2b2g: 'bg-emerald-50 text-emerald-700 ring-emerald-200', direct: 'bg-amber-50 text-amber-700 ring-amber-200', prime: 'bg-slate-100 text-slate-700 ring-slate-200', both: 'bg-indigo-50 text-indigo-700 ring-indigo-200', unknown: 'bg-white text-slate-500 ring-slate-200' };
const readingChip = (r) => `<span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${READING_TONE[r] || READING_TONE.unknown}" title="${esc(ORDER_OF[r] || '')}">${esc(READING_LABEL[r] || r)}</span>`;
const seg = (attr, value, label, on) => `<button type="button" ${attr}="${esc(value)}" aria-pressed="${on}" class="rounded-md px-2.5 py-1 text-xs font-semibold ${on ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}">${label}</button>`;

// ---- The sector map (C5) -------------------------------------------------------------------------------
function sectorMap(d) {
  const india = d.signals.filter((s) => s.india !== false);
  const news = india.filter((s) => s.kind === 'news');
  const drivers = news.filter((s) => s.bucket === 'driver'), blockers = news.filter((s) => s.bucket === 'blocker');
  const priced = d.public.filter((r) => Number.isFinite(r.return6m) && (d.custom ? r.themeFilings > 0 : r.reading !== 'unknown'));
  const winners = [...priced].sort((a, b) => b.return6m - a.return6m).slice(0, 5);
  const losers = [...priced].sort((a, b) => a.return6m - b.return6m).filter((r) => r.return6m < 0).slice(0, 5);
  const custom = !!d.custom;
  const topPublic = custom ? [...d.public].sort((a, b) => b.themeFilings - a.themeFilings || b.orders - a.orders).filter((r) => r.themeFilings).slice(0, 5) : d.public.filter((r) => r.reading === 'b2b2g' || r.reading === 'both').slice(0, 5);
  const topPrivate = [...d.private].filter((p) => p.latest.date).slice(0, 5);
  const mine = [...d.public.filter((r) => r.inBook).map((r) => r.name), ...d.private.filter((p) => p.family).map((p) => p.name)];
  // Each panel is a small table: one row per item, one column per figure, so it reads down a column.
  const th = 'px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500';
  const td = 'px-2.5 py-1.5 align-top text-xs text-slate-700';
  const mini = (title, cols, rows, empty) => `<div class="overflow-hidden rounded-xl ring-1 ring-slate-100"><p class="bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800">${title}</p>
    ${rows.length ? `<table class="w-full"><thead><tr>${cols.map((c) => `<th scope="col" class="${th}${c.right ? ' text-right' : ''}"${c.title ? ` title="${esc(c.title)}"` : ''}>${c.label}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="border-t border-slate-100">${r.map((v, i) => `<td class="${td}${cols[i].right ? ' text-right tabular-nums whitespace-nowrap' : ''}${cols[i].nowrap ? ' whitespace-nowrap' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : `<p class="px-2.5 py-2 text-xs text-slate-500">${empty}</p>`}</div>`;
  const signal = [...drivers.slice(0, 5).map((x) => ({ ...x, kindLabel: 'Driver' })), ...blockers.slice(0, 5).map((x) => ({ ...x, kindLabel: 'Blocker' }))]
    .sort((x, y) => (Date.parse(y.at || y.date || '') || 0) - (Date.parse(x.at || x.date || '') || 0));
  const signalChip = (k) => `<span class="rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${k === 'Driver' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${k}</span>`;
  const prices = [...winners, ...losers.filter((r) => !winners.includes(r))];
  const tone = (v) => (v > 0 ? 'text-emerald-700' : v < 0 ? 'text-rose-700' : '');
  return `<section data-theme-map class="mb-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <div class="flex flex-wrap items-baseline justify-between gap-2"><h3 class="font-display text-sm font-bold text-slate-900">Sector map</h3>
      <p class="text-xs text-slate-500">India · news ${d.inputs.newsDays} days · filings ${d.inputs.filingDays} days · prices at ${esc(day(d.inputs.pricesAsOf))} close</p></div>
    ${mine.length ? `<p data-theme-mine class="mt-2 text-xs text-amber-800"><strong>Your holdings:</strong> ${esc(mine.join(' · '))}</p>` : ''}
    <div class="mt-3 grid gap-3 lg:grid-cols-2">
      ${mini(`Drivers ${drivers.length} · Blockers ${blockers.length}`, [{ label: 'Date', nowrap: true }, { label: 'Headline' }, { label: 'Signal', title: 'Driver: order, approval, DAC, export, indigenisation. Blocker: delay, cancel, ban, probe, shortage.' }],
        signal.map((x) => [esc(day(x.at || x.date)), link(x.url, x.title), signalChip(x.kindLabel)]), 'No India headline with a driver or blocker word in this window.')}
      ${custom
    ? mini(`Top public · most filings with the theme’s words`, [{ label: 'Company' }, { label: 'Filings', right: true }],
      topPublic.map((r) => [`<strong>${esc(r.name)}</strong>`, String(r.themeFilings)]), 'No listed company’s filings carry the theme’s words yet.')
    : mini(`Top public · B2B2G`, [{ label: 'Company' }, { label: 'Orders', right: true }, { label: 'From', title: 'The defence business its own filings name as the customer' }],
      topPublic.map((r) => [`<strong>${esc(r.name)}</strong>`, String(r.primeOrders), esc(r.customers.filter((c) => c.kind === 'prime').map((c) => c.name).join(', ') || 'defence businesses')]), 'No listed company yet has a filed order from a defence business.')}
      ${mini('Share price · 6 months', [{ label: 'Company' }, { label: '6M', right: true, title: 'Share-price return over six months, from the daily price capture. Not a verdict on the business.' }, ...(custom ? [] : [{ label: 'Role' }])],
        prices.map((r) => [`<strong>${esc(r.name)}</strong>`, `<span class="${tone(r.return6m)}">${pct(r.return6m)}</span>`, ...(custom ? [] : [esc(READING_LABEL[r.reading])])]), 'No prices captured for these companies.')}
      ${mini(`Top private · latest rounds (${d.private.length})`, [{ label: 'Company' }, { label: 'Amount', right: true }, { label: 'Date', nowrap: true }],
        topPrivate.map((p) => [`<strong>${esc(p.name)}</strong>`, esc(p.latest.amount && !/^[-–—_ ]+$/.test(p.latest.amount) ? p.latest.amount : 'not stated'), esc(day(p.latest.date))]), 'No private round captured yet.')}
    </div></section>`;
}

// ---- Public / Private tables ---------------------------------------------------------------------------
function publicDrill(r, custom = false) {
  if (custom) return customDrill(r);
  const ev = r.evidence.map((f) => `<li class="rounded-lg p-2 ring-1 ring-slate-100"><p class="text-xs text-slate-500">${esc(day(f.date))} · ${esc(f.source)}${f.customer ? ` · customer: <strong class="${f.customerKind === 'prime' ? 'text-emerald-700' : 'text-amber-700'}">${esc(f.customer)}</strong> (${f.customerKind === 'prime' ? 'a defence business' : 'the government'})` : ''}</p><p class="mt-0.5 text-sm text-slate-800">${link(f.url, f.text)}</p></li>`).join('');
  openDrill({ name: r.name, sub: [r.ticker, r.industry, r.marketCap].filter(Boolean).join(' · ') || 'Listed company',
    beforeGroupsHtml: `<section data-theme-company class="mt-1"><div class="flex flex-wrap items-center gap-2">${readingChip(r.reading)}<span class="text-xs text-slate-500">${esc(ORDER_OF[r.reading])}</span>${r.inBook ? '<span class="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-100">Your holding</span>' : ''}</div>
      <p class="mt-2 text-sm text-slate-700">Orders from defence businesses: <strong>${r.primeOrders}</strong> · orders from the government: <strong>${r.govOrders}</strong> · order filings in all: ${r.orders} · filings mentioning defence: ${r.themeFilings}.</p>
      <p class="mt-1 text-xs text-slate-500">Why it is in the theme: ${esc(r.why.join('; '))}.</p>
      <h3 class="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Evidence · its own filings, newest first</h3>
      ${ev ? `<ol class="mt-2 space-y-2">${ev}</ol>` : '<p class="mt-2 text-sm text-slate-600">No filing in the window names a customer or mentions defence; it is in the theme by its classification or name.</p>'}
      <p class="mt-3 text-xs text-slate-500">The reading comes only from the buyer each filing names. A filing that names no buyer is listed but decides nothing. Open the filing to confirm.</p></section>` });
}
function customDrill(r) {
  const ev = r.evidence.map((f) => `<li class="rounded-lg p-2 ring-1 ring-slate-100"><p class="text-xs text-slate-500">${esc(day(f.date))} · ${esc(f.source)}${f.order ? ' · order filing' : ''}</p><p class="mt-0.5 text-sm text-slate-800">${link(f.url, f.text)}</p></li>`).join('');
  openDrill({ name: r.name, sub: [r.ticker, r.industry, r.marketCap].filter(Boolean).join(' · ') || 'Listed company',
    beforeGroupsHtml: `<section data-theme-company class="mt-1">${r.inBook ? '<span class="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-100">Your holding</span>' : ''}
      <p class="mt-2 text-sm text-slate-700">Filings with the theme’s words: <strong>${r.themeFilings}</strong> · order filings: ${r.orders}${r.ordersWithValue ? ` · stated order value ${esc(crore(r.orderValueCr))} over ${r.ordersWithValue}` : ''}.</p>
      <p class="mt-1 text-xs text-slate-500">Why it is in the theme: ${esc(r.why.join('; '))}.</p>
      <h3 class="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Evidence · its own filings, newest first</h3>
      ${ev ? `<ol class="mt-2 space-y-2">${ev}</ol>` : '<p class="mt-2 text-sm text-slate-600">It is in the theme by its name; no filing in the window carries the theme’s words.</p>'}
      <p class="mt-3 text-xs text-slate-500">A word in a filing, not a verified event. Open the filing to confirm.</p></section>` });
}
function privateDrill(p) {
  openDrill({ name: p.name, sub: [p.sector, p.subsector].filter(Boolean).join(' · ') || 'Private company',
    beforeGroupsHtml: `<section data-theme-company class="mt-1">
      ${p.family ? `<p class="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-100">One of the family’s private companies (${esc(p.family)}).</p>` : ''}
      <p class="text-sm text-slate-700">Latest round: <strong>${esc(p.latest.amount || 'amount not stated')}</strong>${p.latest.round ? ` · ${esc(p.latest.round)}` : ''} · ${esc(day(p.latest.date))} · ${link(p.latest.url, p.latest.publisher || 'source')}</p>
      <p class="mt-1 text-xs text-slate-500">${p.deals} deal${p.deals === 1 ? '' : 's'} captured · why in the theme: ${esc(p.why.join('; '))}.</p>
      <h3 class="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Who it sells to</h3>
      ${p.customerHint ? `<p class="mt-1 text-sm text-slate-700">Its own description mentions <strong>“${esc(p.customerHint.phrase)}”</strong> — ${p.customerHint.kind === 'prime' ? 'a hint that it supplies defence businesses (B2B2G)' : 'a hint that it sells to the forces or government directly'}. A hint from one line, to check with the company.</p>` : '<p class="mt-1 text-sm text-slate-600">Not stated in its funding reports or description yet, so B2B2G or direct-to-government is not known. To check with the company.</p>'}
      ${p.about ? `<h3 class="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">About</h3><p class="mt-1 text-sm text-slate-800">${esc(p.about.text)}</p><p class="mt-1 text-xs text-slate-500">${link(p.about.url, 'Source')} · reproduced, not reworded</p>` : ''}</section>` });
}
const ORDER_FILTER = { label: 'Order', options: [{ value: 'all', label: 'All companies' }, { value: 'b2b2g', label: '2nd order · supplies defence businesses (B2B2G)' }, { value: 'direct', label: '1st order · sells directly to government' }, { value: 'prime', label: '1st order · defence businesses others supply' }, { value: 'both', label: 'Both' }, { value: 'unknown', label: 'Customer not named yet' }], match: (r, v) => !v || v === 'all' || r.reading === v };

function publicTable(d) {
  const custom = !!d.custom;
  const valueCol = { label: 'Stated order value', get: valueCell, html: true, align: 'right', sortable: true, sortValue: (r) => r.orderValueCr ?? -1 };
  const columns = custom ? [
    { label: 'Filings with the theme’s words', get: (r) => String(r.themeFilings), align: 'right', sortable: true, sortValue: (r) => r.themeFilings },
    { label: 'Order filings', get: (r) => String(r.orders), align: 'right', sortable: true, sortValue: (r) => r.orders },
    valueCol,
    { label: 'Latest filing', get: (r) => day(r.lastFilingAt), sortable: true, sortValue: (r) => r.lastFilingAt || '' },
    { label: '6M price', get: (r) => pct(r.return6m), align: 'right', sortable: true, sortValue: (r) => (Number.isFinite(r.return6m) ? r.return6m : -1e9) },
    { label: 'Market cap', get: (r) => r.marketCap || '—', align: 'right' },
  ] : null;
  return scoreTable({ rows: d.public, key: (r) => r.key, name: (r) => r.name, watchKey: (r) => r.ticker || null, showRank: false, showAvatar: false, dense: true, wrapHeads: true, nameMaxPx: 240,
    sub: (r) => [r.ticker, r.inBook ? 'Your holding' : ''].filter(Boolean).join(' · '),
    searchPlaceholder: 'Search company, customer or ticker...', searchable: (r) => [r.name, r.ticker, ...r.customers.map((c) => c.name)].join(' '),
    columns: columns || [
      { label: 'Reading', get: (r) => readingChip(r.reading), html: true, sortable: true, sortValue: (r) => ['b2b2g', 'both', 'unknown', 'prime', 'direct'].indexOf(r.reading) },
      { label: 'Orders from defence businesses', get: (r) => String(r.primeOrders), align: 'right', sortable: true, sortValue: (r) => r.primeOrders },
      { label: 'Orders from government', get: (r) => String(r.govOrders), align: 'right', sortable: true, sortValue: (r) => r.govOrders },
      { label: 'Named customers', get: (r) => `<div style="max-width:220px;white-space:normal">${esc(r.customers.map((c) => c.name).join(', ') || '—')}</div>`, html: true },
      valueCol,
      { label: 'Defence filings', get: (r) => String(r.themeFilings), align: 'right', sortable: true, sortValue: (r) => r.themeFilings },
      { label: 'Latest filing', get: (r) => day(r.lastFilingAt), sortable: true, sortValue: (r) => r.lastFilingAt || '' },
      { label: '6M price', get: (r) => pct(r.return6m), align: 'right', sortable: true, sortValue: (r) => (Number.isFinite(r.return6m) ? r.return6m : -1e9) },
      { label: 'Market cap', get: (r) => r.marketCap || '—', align: 'right' },
    ],
    filters: custom ? null : [ORDER_FILTER], initialView: tableView.public, countNoun: 'companies', onRowClick: (r) => publicDrill(r, custom), emptyMessage: 'No listed company matches these filters.',
    exportName: `glow-theme-${d.themeId}-public`,
    onExport: (rows) => exportRows({ filename: `glow-theme-${d.themeId}-public`, sheetName: 'Public', rows, columns: [
      { key: 'name', header: 'Company', get: (r) => r.name }, { key: 'ticker', header: 'Ticker', get: (r) => r.ticker || '' },
      ...(custom ? [] : [{ key: 'reading', header: 'Reading (from the buyer its own filings name)', get: (r) => READING_LABEL[r.reading] }, { key: 'order', header: 'Order', get: (r) => ORDER_OF[r.reading] }]),
      { key: 'orderValueCr', header: 'Stated order value (₹ crore, orders that state one)', get: (r) => r.orderValueCr ?? '' }, { key: 'ordersWithValue', header: 'Orders stating a value', get: (r) => r.ordersWithValue ?? 0 }, { key: 'orders', header: 'Order filings', get: (r) => r.orders },
      { key: 'primeOrders', header: 'Orders from defence businesses', get: (r) => r.primeOrders }, { key: 'govOrders', header: 'Orders from government', get: (r) => r.govOrders },
      { key: 'customers', header: 'Named customers', get: (r) => r.customers.map((c) => `${c.name} (${c.kind})`).join('; ') }, { key: 'themeFilings', header: custom ? 'Filings with the theme’s words' : 'Defence filings', get: (r) => r.themeFilings },
      { key: 'return6m', header: '6M price return %', get: (r) => r.return6m ?? '' }, { key: 'inBook', header: 'Family holding', get: (r) => (r.inBook ? 'Yes' : '') },
      { key: 'why', header: 'Why in the theme', get: (r) => r.why.join('; '), width: 50 }, { key: 'evidence', header: 'Evidence (filings)', get: (r) => r.evidence.map((f) => `${f.date} ${f.text} ${f.url || ''}`).join('\n'), width: 80 }] }) });
}
function privateTable(d) {
  return scoreTable({ rows: d.private, key: (p) => p.key, name: (p) => p.name, watchKey: () => null, showRank: false, showAvatar: false, dense: true, wrapHeads: true, nameMaxPx: 240,
    sub: (p) => (p.family ? 'Family private company' : ''),
    searchPlaceholder: 'Search company or sub-sector...', searchable: (p) => [p.name, p.subsector, p.sector].join(' '),
    columns: [
      { label: 'Latest round', get: (p) => `${esc(p.latest.amount || '—')}${p.latest.round ? ` <span class="text-slate-500">· ${esc(p.latest.round)}</span>` : ''}`, html: true },
      { label: 'Date', get: (p) => day(p.latest.date), sortable: true, sortValue: (p) => p.latest.date || '' },
      { label: 'Sub-sector', get: (p) => p.subsector || p.sector || '—', sortable: true, sortValue: (p) => p.subsector || '' },
      { label: 'Who it sells to', get: (p) => (p.customerHint ? `Hint: “${esc(p.customerHint.phrase)}”` : '<span class="text-slate-500">Not stated yet</span>'), html: true },
      { label: 'Deals', get: (p) => String(p.deals), align: 'right', sortable: true, sortValue: (p) => p.deals },
      { label: 'Source', get: (p) => link(p.latest.url, p.latest.publisher || 'source'), html: true },
    ],
    initialView: tableView.private, countNoun: 'companies', onRowClick: privateDrill, emptyMessage: 'No private company matches.',
    exportName: `glow-theme-${d.themeId}-private`,
    onExport: (rows) => exportRows({ filename: `glow-theme-${d.themeId}-private`, sheetName: 'Private', rows, columns: [
      { key: 'name', header: 'Company', get: (p) => p.name }, { key: 'amount', header: 'Latest round', get: (p) => p.latest.amount || '' }, { key: 'round', header: 'Round type', get: (p) => p.latest.round || '' },
      { key: 'date', header: 'Date', get: (p) => p.latest.date || '' }, { key: 'subsector', header: 'Sub-sector', get: (p) => p.subsector || '' },
      { key: 'hint', header: 'Who it sells to (hint from its own description)', get: (p) => (p.customerHint ? `${p.customerHint.kind}: ${p.customerHint.phrase}` : 'Not stated') },
      { key: 'family', header: 'Family holding', get: (p) => p.family || '' }, { key: 'url', header: 'Source', get: (p) => p.latest.url || '' }] }) });
}

// ---- Updates (C3) and Theses (C1) ----------------------------------------------------------------------
function updatesHtml(d, seenBefore) {
  const rows = d.signals.filter((s) => (!state.india || s.india !== false) && (state.kind === 'all' || s.kind === state.kind) && (!state.mine || s.portfolio));
  const KIND = { filing: 'Filing', news: 'News', funding: 'Funding' };
  const item = (s) => {
    const isNew = seenBefore && s.date > seenBefore;
    const chips = [isNew ? '<span class="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">NEW</span>' : '',
      `<span class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">${KIND[s.kind]}</span>`,
      s.bucket === 'driver' ? '<span class="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">Driver word</span>' : s.bucket === 'blocker' ? '<span class="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-100">Blocker word</span>' : '',
      s.customerKind ? `<span class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${s.customerKind === 'prime' ? 'bg-emerald-50 text-emerald-700 ring-emerald-100' : 'bg-amber-50 text-amber-700 ring-amber-100'}">${s.customerKind === 'prime' ? 'Order from a defence business' : 'Order from government'}</span>` : '',
      s.portfolio ? '<span class="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-100">Your holding</span>' : ''].filter(Boolean).join(' ');
    return `<li data-theme-signal class="rounded-xl p-3 ring-1 ring-slate-100"><div class="flex flex-wrap items-center gap-1.5">${chips}<span class="text-xs text-slate-500">${esc(day(s.at || s.date))}${s.source ? ` · ${esc(s.source)}` : ''}${s.company ? ` · <strong class="text-slate-700">${esc(s.company)}</strong>` : ''}</span></div><p class="mt-1 text-sm text-slate-800">${link(s.url, s.title)}</p></li>`;
  };
  return `<section data-theme-updates class="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <div class="flex flex-wrap items-center gap-2">
      <div class="inline-flex rounded-lg bg-slate-50 p-0.5 ring-1 ring-slate-200">${[['all', 'All'], ['filing', 'Filings'], ['news', 'News'], ['funding', 'Funding']].map(([v, l]) => seg('data-theme-kind', v, l, state.kind === v)).join('')}</div>
      <label class="inline-flex items-center gap-1.5 text-xs text-slate-700"><input type="checkbox" data-theme-india ${state.india ? 'checked' : ''}> India only</label>
      <label class="inline-flex items-center gap-1.5 text-xs text-slate-700"><input type="checkbox" data-theme-mine-only ${state.mine ? 'checked' : ''}> Only my holdings</label>
      <span class="text-xs text-slate-500">${rows.length} of ${d.signals.length} shown${d.signalCount > d.signals.length ? ` (the newest ${d.signals.length} of ${d.signalCount} kept)` : ''}</span>
    </div>
    ${rows.length ? `<ol class="mt-3 space-y-2 overflow-y-auto pr-1 scrollbar-thin" style="max-height:min(720px, calc(100vh - 260px))">${rows.slice(0, updatesShown).map(item).join('')}</ol>${rows.length > updatesShown ? `<div class="mt-2 flex items-center gap-2 text-xs text-slate-500"><span>Showing the newest ${updatesShown} of ${rows.length}.</span><button type="button" data-theme-more class="rounded-md px-2 py-1 font-semibold text-brand-600 ring-1 ring-slate-200 hover:bg-slate-50">Show ${Math.min(UPDATES_PAGE, rows.length - updatesShown)} more</button></div>` : ''}` : '<p class="mt-3 text-sm text-slate-600">No update matches these choices.</p>'}
    <p class="mt-3 text-xs text-slate-500">Filings of companies in the theme, headlines with the theme’s words (share-price chatter left out) and funding rounds, newest first. “Driver” and “Blocker” are words in the headline, not a verdict. NEW means newer than your last visit to this tab on this device.</p></section>`;
}
// C9: programmes — every filing and headline in the window that names one, grouped.
function programmesHtml(d) {
  const list = d.programmes || [];
  const live = list.filter((p) => p.count), quiet = list.filter((p) => !p.count);
  const item = (x) => `<li class="text-xs leading-snug text-slate-700"><span class="text-slate-500">${esc(day(x.date))} · ${x.kind === 'filing' ? 'Filing' : 'News'}${x.company ? ` · ${esc(x.company)}` : ''}</span><br>${link(x.url, x.title)}</li>`;
  return `<section data-theme-programmes class="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <h3 class="font-display text-sm font-bold text-slate-900">Programmes</h3>
    <p class="mt-1 text-xs text-slate-500">Each defence programme with the India filings and headlines that name it, last ${d.inputs.newsDays} days of news and ${d.inputs.filingDays} of filings. A name in a headline or filing, not a verified award.</p>
    ${live.length ? `<div class="mt-3 grid gap-3 md:grid-cols-2">${live.map((p) => `<article data-theme-programme="${esc(p.id)}" class="rounded-xl p-3 ring-1 ring-slate-100">
      <div class="flex flex-wrap items-baseline justify-between gap-2"><h4 class="text-sm font-semibold text-slate-900">${esc(p.label)}</h4><span class="text-xs text-slate-500">${p.count} mention${p.count === 1 ? '' : 's'} · ${p.filings} filing${p.filings === 1 ? '' : 's'} · ${p.news} headline${p.news === 1 ? '' : 's'}</span></div>
      ${p.portfolio ? '<p class="mt-1 text-[11px] font-semibold text-amber-800">Names one of your holdings</p>' : ''}
      ${p.companies.length ? `<p class="mt-1 text-xs text-slate-600">Companies named: ${esc(p.companies.map((c) => `${c.name} (${c.n})`).join(', '))}</p>` : ''}
      <ul class="mt-2 space-y-1.5">${p.latest.map(item).join('')}</ul></article>`).join('')}</div>` : '<p class="mt-3 text-sm text-slate-600">No programme is named in the window.</p>'}
    ${quiet.length ? `<p class="mt-3 text-xs text-slate-500">Not named in the window: ${esc(quiet.map((p) => p.label).join(' · '))}.</p>` : ''}</section>`;
}
function thesesHtml(theme, d) {
  const found = d?.thesesFound || [];
  const published = theme.theses?.length ? `<h3 class="font-display text-sm font-bold text-slate-900">What investors and analysts have published</h3>
    <ol class="mt-3 grid gap-2 md:grid-cols-2">${theme.theses.map((t) => `<li data-theme-thesis class="rounded-xl p-3 ring-1 ring-slate-100"><p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">${esc(t.kind)} · ${esc(t.publisher)}${t.date ? ` · ${esc(t.date)}` : ''}</p><p class="mt-1 text-sm font-semibold text-slate-900">${link(t.url, t.title)}</p><p class="mt-1 text-xs text-slate-600">${esc(t.covers)}</p></li>`).join('')}</ol>
    <p class="mt-3 text-xs text-slate-500">Found by web search on 7 Dec 2026. The one-line note under each is our summary of what the search result says it covers — not a quote. Where a bank’s own note is not public, the entry is the press report of it, and says so. Open the source before relying on it.</p>` : '';
  const auto = `<h3 class="${published ? 'mt-6 ' : ''}font-display text-sm font-bold text-slate-900">Found in the news · updated automatically</h3>
    <p class="mt-1 text-xs text-slate-500">Headlines in the news capture that name an investor or analyst house (Goldman Sachs, Jefferies, Motilal Oswal, Peak XV, Blume, …) and carry the theme’s words, last ${d?.inputs?.thesisDays || 180} days, newest first. Rebuilt after every news capture. The house is a name in the headline, not a verified report.</p>
    ${found.length ? `<ol data-theme-theses-found class="mt-3 space-y-2">${found.map((t) => `<li class="rounded-xl p-3 ring-1 ring-slate-100"><p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">${esc(t.house)} · ${esc(day(t.at || t.date))}${t.publisher ? ` · ${esc(t.publisher)}` : ''}</p><p class="mt-1 text-sm text-slate-800">${link(t.url, t.title)}</p></li>`).join('')}</ol>${d.thesesFoundCount > found.length ? `<p class="mt-2 text-xs text-slate-500">Showing the newest ${found.length} of ${d.thesesFoundCount}.</p>` : ''}` : '<p data-theme-theses-found class="mt-3 text-sm text-slate-600">No headline in the window names an investor or analyst house with the theme’s words.</p>'}`;
  return `<section data-theme-theses class="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">${published}${auto}</section>`;
}

// ---- C4: the desk's own themes --------------------------------------------------------------------------
function newThemeForm() {
  const field = (name, label, hint, tag = 'input', extra = '') => `<label class="block"><span class="text-xs font-semibold text-slate-700">${label}</span>${hint ? `<span class="block text-[11px] text-slate-500">${hint}</span>` : ''}
    ${tag === 'textarea' ? `<textarea name="${name}" rows="2" class="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" ${extra}></textarea>` : `<input name="${name}" type="text" class="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm" ${extra}>`}</label>`;
  return `<form data-theme-new class="p-6 space-y-3">
    <h2 class="font-display text-lg font-bold text-slate-900">New theme</h2>
    <p class="text-xs text-slate-500">Your own label, not a GICS sector. The tracker reads every exchange filing, headline and funding round for the words you give, and keeps one page for the theme: listed companies, private companies, updates and analyst views. It is built in a few minutes and then after every capture. Shared with the whole desk.</p>
    ${field('label', 'Name', 'For example: Electric vehicles (India)', 'input', 'required maxlength="60" minlength="3" data-theme-new-label')}
    ${field('words', 'Words that put a filing or headline in the theme (optional)', `Leave empty and the name alone is used — “Manufacturing” also finds manufacturer, manufacturers, manufactured; a Private Market sector name (Healthtech, Fintech, …) also brings in every funding round filed under it. Or separate your own words with commas — e.g. electric vehicle, EV, battery cells (up to ${MAX_WORDS}); a word ending in * matches any ending. Short capital words like EV must be written in capitals in the source too.`, 'textarea', 'data-theme-new-words')}
    ${field('excludeWords', 'Words that keep a headline out (optional)', 'e.g. EV stocks, share price', 'textarea')}
    ${field('include', 'What is in the theme (optional)', 'One sentence the desk will see above the tracker.', 'textarea', 'maxlength="400"')}
    ${field('exclude', 'What is kept aside (optional)', '', 'textarea', 'maxlength="400"')}
    ${field('createdBy', 'Your name (optional)', '', 'input', 'maxlength="60"')}
    <p data-theme-new-error class="hidden rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 ring-1 ring-rose-100"></p>
    <div class="flex justify-end gap-2 pt-2"><button type="button" data-modal-close class="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
      <button type="submit" data-theme-new-save class="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700">Create theme</button></div></form>`;
}
function openNewTheme() {
  openModal(newThemeForm());
  const form = document.querySelector('[data-theme-new]');
  form?.querySelector('[data-theme-new-label]')?.focus();
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(form), err = form.querySelector('[data-theme-new-error]'), btn = form.querySelector('[data-theme-new-save]');
    btn.disabled = true; btn.textContent = 'Creating…'; err.classList.add('hidden');
    try {
      const out = await customThemes.create({ label: f.get('label'), words: f.get('words'), excludeWords: f.get('excludeWords'), include: f.get('include'), exclude: f.get('exclude'), createdBy: f.get('createdBy') });
      if (out.outcome === 'exists') throw Error('A theme with this name already exists — pick it from the list.');
      if (out.outcome === 'limit') throw Error(`The desk already has the most themes allowed (${MAX_CUSTOM_THEMES}). Delete one first.`);
      state = { ...state, theme: out.id, view: 'public' }; save();
      notice = out.build?.dispatched ? 'Theme created. Its tracker is being built now — it usually takes a few minutes.' : 'Theme created. Its tracker is built at the next hourly run.';
      closeModal(); void customThemes.load(); paint();
    } catch (error) {
      err.textContent = String(error?.message || error).replace(/^Invalid custom theme/, 'Check the form'); err.classList.remove('hidden');
      btn.disabled = false; btn.textContent = 'Create theme';
    }
  });
}

// G4: the deals behind a year's total (or every year's), in one simple table the desk can also download.
function openDeals(yearValue) {
  const theme = themeOf(state.theme), d = theme && themeData(theme.id); if (!d) return;
  const year = yearValue === 'all' ? null : yearValue;
  const rows = roundsBehind(d, { year });
  openModal(dealsTableHtml(theme, rows, { year }), { size: 'wide' });
  const box = document.querySelector('[data-tr-deals]'); if (!box) return;
  box.querySelectorAll('[data-tr-company]').forEach((b) => b.addEventListener('click', () => { void import('./private-market-news.js').then((m) => m.openPrivateCompany(b.dataset.trCompany)); }));
  box.querySelector('[data-tr-deals-export]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Preparing…';
    const ok = await exportRows({ filename: `${theme.label} deals ${year || 'all years'}`.replace(/[^A-Za-z0-9 _-]+/g, ''), sheetName: 'Deals',
      columns: [{ header: 'Date', key: 'date', width: 12 }, { header: 'Company', key: 'company', width: 26 }, { header: 'Business', key: 'business', width: 60 }, { header: 'Round', key: 'round', width: 14 },
        { header: 'Amount raised', key: 'amount', width: 16 }, { header: 'Currency', key: 'currency', width: 10 }, { header: 'Investors', key: 'investors', width: 40 }, { header: 'Source', key: 'publisher', width: 16 }, { header: 'Link', key: 'url', width: 50 }],
      rows: rows.map((x) => ({ ...x, round: x.round && x.round !== '–' ? x.round : stageLabel(x.stage), amount: x.amount || 'Not disclosed', business: x.business || '' })) });
    btn.disabled = false; btn.textContent = ok ? 'Downloaded' : 'Download failed — try again';
  });
}

// G1: a ready-made sector theme is created the moment it is picked — the sector's name alone, so its words
// and its funding rounds come from the sector (data/custom-themes-shared.js, wordsForName).
async function pickReadyMade(sector, select) {
  select.disabled = true;
  try {
    const out = await customThemes.create({ label: sector, createdBy: 'Ready-made sector' });
    if (out.outcome === 'limit') throw Error(`the desk already has the most themes allowed (${MAX_CUSTOM_THEMES}) — delete one first`);
    state = { ...state, theme: out.id || themeIdOf(sector), view: 'report' }; save();
    notice = out.outcome === 'exists' ? null : out.build?.dispatched ? `${sector}: its tracker is being built now — it usually takes a few minutes. This page checks again on its own.` : `${sector}: its tracker is built at the next hourly run.`;
    void customThemes.load(); void tracker.load(state.theme);
  } catch (error) {
    notice = `${sector} could not be set up: ${String(error?.message || error)}`;
  }
  paint();
}

// ---- Page ------------------------------------------------------------------------------------------------
function paint() {
  if (!ctxRef) return;
  // A remembered theme the desk has since deleted falls back to the first, once the list has been read.
  if (!themeOf(state.theme) && !['idle'].includes(customThemes.storeStatus()) && !(customThemes.storeStatus() === 'failed' && isCustomThemeId(state.theme))) { state = { ...state, theme: THEMES[0].id }; save(); void tracker.load(state.theme); }
  const root = ctxRef.root, theme = themeOf(state.theme) || THEMES[0];
  const VIEWS = viewsFor(theme);
  if (!VIEWS.some(([id]) => id === state.view)) state = { ...state, view: 'report' };
  if (table) { tableView[tableOwner] = table.view; }
  const st = tracker.status(theme.id), d = themeData(theme.id);
  const all = themesAll();
  const opt = (t) => `<option value="${esc(t.id)}" ${t.id === theme.id ? 'selected' : ''}>${esc(t.label)}${t.status === 'building' ? ' (building…)' : ''}</option>`;
  const customs = all.filter((t) => t.custom);
  const canCreate = customThemes.storeStatus() === 'ready';
  // G1 (client call, Dec 2026: "add all the standard sector classification… in the drop-down we can select
  // any theme"): every Private Market sector, ready to pick. Picking one not yet made creates it on the
  // shared store, as a name-only theme tied to the sector, and its tracker is built a few minutes later —
  // so only the sectors somebody looks at are built, not all of them every hour.
  const made = new Set(customs.map((t) => t.id));
  const covered = builtInSectors(); // Healthtech is built in, so it is not offered twice
  const ready = canCreate ? READY_MADE_SECTORS.filter((x) => !covered.has(x)).map(readyMadeLabel).filter((label) => !made.has(themeIdOf(label))) : [];
  const readyOpt = (label) => `<option value="ready:${esc(label)}">${esc(label)}</option>`;
  const picker = `<div class="flex flex-wrap items-center gap-2"><select data-theme-pick aria-label="Theme" class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm"><optgroup label="Built in">${THEMES.map(opt).join('')}</optgroup>${customs.length ? `<optgroup label="The desk’s own">${customs.map(opt).join('')}</optgroup>` : ''}${ready.length ? `<optgroup label="Ready-made sectors (built when picked)">${ready.map(readyOpt).join('')}</optgroup>` : ''}</select>
    <button type="button" data-theme-new-open ${canCreate ? '' : 'disabled title="Themes are created on the shared store, which this copy of the dashboard cannot reach right now."'} class="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:text-slate-400">+ New theme</button>
    ${theme.custom && canCreate ? `<button type="button" data-theme-delete="${esc(theme.id)}" class="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50">Delete theme</button>` : ''}</div>`;
  // A failed re-check of the desk's themes keeps the themes on hand and says so (C4): a theme another reader
  // deleted may still be listed until the shared list answers again.
  const storeErr = customThemes.readError();
  const storeNote = storeErr && customThemes.storeStatus() !== 'none'
    ? `<p data-theme-store-error class="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-100">The desk’s own themes could not be re-checked (${esc(storeErr)}). ${customThemes.storeStatus() === 'ready' ? 'Showing the list from the last good check — a change made since may not show yet.' : 'Showing the themes from the last tracker build instead.'}</p>`
    : '';
  const noticeHtml = storeNote + (notice ? `<p data-theme-notice class="mb-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800 ring-1 ring-indigo-100">${esc(notice)}</p>` : '');
  const rule = '';
  const ruleBox = `<details data-theme-rule class="relative"><summary class="cursor-pointer list-none rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-50" title="What puts a company in this theme">What’s in it ⓘ</summary>
    <div class="absolute right-0 z-20 mt-1 w-[min(22rem,calc(100vw-2rem))] space-y-1.5 rounded-xl bg-white p-3 text-xs shadow-xl ring-1 ring-slate-200"><p class="text-emerald-900"><strong>In the theme:</strong> ${esc(theme.include)}</p><p class="text-amber-900"><strong>Kept aside:</strong> ${esc(theme.exclude)}</p></div></details>`;
  const head = `${sectionHead({ title: 'Themes', meta: picker.replace(/<\/div>$/, `${ruleBox}</div>`) })}${noticeHtml}`;
  if (st === 'idle') void tracker.load(theme.id);   // a theme picked or created just now has not been read yet
  if (st === 'idle' || st === 'loading') { root.innerHTML = `${head}${rule}<p class="text-sm text-slate-500">Reading the theme tracker…</p>`; table = null; tableOwner = null; wire(root); return; }
  if (st === 'failed' && theme.custom) { root.innerHTML = `${head}${rule}<p data-theme-building class="text-sm text-slate-600">${theme.status === 'building' ? 'This theme’s tracker is being built — it usually takes a few minutes after a theme is created. This page checks again on its own.' : `The theme tracker could not be read (${esc(tracker.readError(theme.id) || 'unreadable')}). This is a failed read, not an empty theme.`}</p>`; table = null; tableOwner = null; wire(root); return; }
  // A theme deleted and made again under the same name keeps its id: until the tracker is rebuilt for the
  // NEW words, the file on hand is the old theme's, so it is held back rather than shown under the new rule.
  if (st === 'ready' && theme.custom && d?.custom && customThemes.definitionKey(d.custom) !== customThemes.definitionKey(theme.def)) {
    root.innerHTML = `${head}${rule}<p data-theme-building class="text-sm text-slate-600">This theme’s tracker is being built for its current words — it usually takes a few minutes. The results on hand are for an earlier theme of the same name, so they are not shown.</p>`; table = null; tableOwner = null; wire(root); return;
  }
  if (st === 'failed') { root.innerHTML = `${head}${rule}<p class="text-sm text-slate-600">The theme tracker could not be read (${esc(tracker.readError(theme.id) || 'unreadable')}). This is a failed read, not an empty theme.</p>`; table = null; tableOwner = null; wire(root); return; }
  if (!Object.hasOwn(baseline, theme.id)) baseline[theme.id] = tracker.lastSeen(theme.id);
  const seenBefore = baseline[theme.id];
  const fresh = d.signals.filter((s) => seenBefore && s.date > seenBefore).length;
  const counts = { report: '', public: d.public.length, private: d.private.length, programmes: (d.programmes || []).filter((p) => p.count).length, updates: fresh ? `${fresh} new` : d.signals.length, theses: (theme.theses?.length || 0) + (d.thesesFoundCount || 0) };
  const tabs = VIEWS.length > 1 ? `<div data-theme-views class="mb-3 inline-flex rounded-lg bg-slate-50 p-0.5 ring-1 ring-slate-200">${VIEWS.map(([id, label]) => seg('data-theme-view', id, `${label} <span class="${state.view === id ? 'text-indigo-100' : 'text-slate-400'}">${counts[id]}</span>`, state.view === id)).join('')}</div>` : '';
  table = state.view === 'public' ? publicTable(d) : state.view === 'private' ? privateTable(d) : null;
  tableOwner = table ? state.view : null;
  if (state.view === 'report' && aiRead.theme !== theme.id) void readAi(theme, d);
  const body = table ? table.html : state.view === 'report' ? reportHtml(theme, d) : state.view === 'updates' ? `<p class="theme-view-note">Every new filing, headline and funding round in this theme, newest first — NEW marks what arrived since you last opened this view. The tracker itself is rebuilt after each capture (last ${esc(day(d.generatedAt))}).</p>${updatesHtml(d, seenBefore)}` : state.view === 'programmes' ? `<p class="theme-view-note">Named Indian defence programmes (drones, fighter jets, submarines, missiles…) and the filings and headlines that mention each — which companies are tied to which programme.</p>${programmesHtml(d)}` : thesesHtml(theme, d);
  const howRead = d.custom?.builtIn
    ? 'A private company is in when its funding report files it under Healthtech or a health sub-sector; a listed one by the industry Screener prints for it and what its own description says it does. News is matched by words in the headline — a word, not a verified event. City, business and stated valuations come from cited web pages: hover or open the link.'
    : d.custom
    ? `A company is in the theme when its name or its own exchange filings carry the theme’s words (${esc(d.custom.words.map(wordLabel).join(', '))}); a headline or funding round when its title does${d.custom.excludeWords?.length ? `, unless it carries ${esc(d.custom.excludeWords.join(', '))}` : ''}. A word, not a verified event.`
    : 'A listed company’s reading comes from the buyer its own filings name: an order from HAL, BEL, Mazagon Dock or another defence business means it supplies them (B2B2G); an order from the Ministry of Defence, DRDO or the forces means it sells to government directly.';
  root.innerHTML = `${head}${rule}${state.view === 'report' ? '' : sectorMap(d)}${tabs}${body}
    <p class="mt-3 text-xs text-slate-500">Tracker built ${esc(day(d.generatedAt))} from ${d.inputs.filings.toLocaleString('en-IN')} exchange filings (${esc(day(d.inputs.filingsFrom))} – ${esc(day(d.inputs.filingsTo))}), the news capture and ${d.inputs.fundingDeals.toLocaleString('en-IN')} private funding reports; rebuilt after each capture. ${howRead}${d.custom?.builtIn ? '' : ` An order’s value is the first rupee amount its own filing states; the same order filed on BSE and NSE on one day counts once, and an amount in another currency is counted, never converted.`}</p>`;
  if (table) table.wire(root);
  wire(root);
  if (state.view === 'updates') tracker.markSeen(theme.id, d.signals[0]?.date);
}
// ---- The Report (founder, 9 Dec 2026) ---------------------------------------------------------------------
function reportHtml(theme, d) {
  const r = themeReport(d, { aiByName: (name) => aiEntries[companyAi.keyOf(name)] || null, theme });
  return themeReportHtml(theme, d, r, { ctx: researchFor(theme.id).context, exits: researchFor(theme.id).exits, measure: report.measure, stage: report.stage, open: new Set(report.open),
    removable: customThemes.storeStatus() === 'ready', removed: customThemes.exclusionsFor(theme.id),
    ai: { available: aiRead.ok && aiRead.configured, unread: aiRead.ok ? r.unplaced.filter((c) => !c.city?.note && !aiEntries[companyAi.keyOf(c.name)]).length : 0, running: aiFill.running, progress: aiFill.progress, message: aiFill.message || (aiRead.ok ? '' : aiRead.reason === 'no-worker' ? '' : aiRead.reason ? 'The saved AI readings could not be read right now; cities from them will show once they can.' : '') } });
}
// The desk's saved AI readings of the theme's private companies — one free read, never a model call.
async function readAi(theme, d) {
  aiRead = { theme: theme.id, ok: false, configured: false, reason: null };
  const res = await companyAi.loadMany(d.private.map((p) => p.name));
  if (aiRead.theme !== theme.id) return;
  aiRead = { theme: theme.id, ok: !!res.ok, configured: res.configured !== false, reason: res.ok ? null : res.reason };
  if (res.ok) aiEntries = { ...aiEntries, ...res.entries };
  if (state.view === 'report') paint();
}
// "Find the missing cities with AI": a lookup per company with no known city, three at a time. Each answer
// is the same saved, cited reading the company popup shows, so it is bought once for the whole desk.
async function fillCities() {
  if (aiFill.running) return;
  const theme = themeOf(state.theme), d = theme && themeData(theme.id); if (!d) return;
  const r = themeReport(d, { aiByName: (name) => aiEntries[companyAi.keyOf(name)] || null, theme });
  const todo = r.unplaced.filter((c) => !c.city?.note && !aiEntries[companyAi.keyOf(c.name)]).map((c) => d.private.find((p) => p.key === c.key)).filter(Boolean);
  if (!todo.length) { aiFill = { running: false, progress: '', message: '' }; paint(); return; }
  let done = 0, failed = 0, budget = false;
  aiFill = { running: true, progress: `0 of ${todo.length}`, message: '' }; paint();
  const queue = [...todo];
  const worker = async () => {
    while (queue.length && !budget) {
      const p = queue.shift();
      const deals = (p.rounds || []).slice(0, 12).map((x) => ({ date: x.date, round: x.round, amount: x.amount, investors: x.investors, title: x.title, publisher: x.publisher, kind: x.kind }));
      const out = await companyAi.generate(p.name, { sector: p.sector || 'Defence & aerospace', subsector: p.subsector || '', description: p.about?.text || '', website: p.about?.kind === 'website' ? p.about.url : '', deals });
      if (out?.entry) aiEntries = { ...aiEntries, [companyAi.keyOf(p.name)]: out.entry }; else failed += 1;
      if (out?.reason === 'daily-limit' || out?.reason === 'no-key') budget = true;
      done += 1; aiFill = { ...aiFill, progress: `${done} of ${todo.length}` };
      if (ctxRef && state.view === 'report') paint();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  aiFill = { running: false, progress: '', message: budget ? 'The day’s AI lookup allowance is used up; the rest will be read tomorrow.' : failed ? `${failed} lookup${failed === 1 ? '' : 's'} could not be read — press again to retry them.` : '' };
  if (ctxRef) paint();
}
function wire(root) {
  root.querySelector('[data-theme-more]')?.addEventListener('click', () => {
    const list = root.querySelector('[data-theme-updates] ol'), top = list?.scrollTop;
    updatesShown += UPDATES_PAGE; paint();
    const next = ctxRef?.root.querySelector('[data-theme-updates] ol'); if (next && top != null) next.scrollTop = top;
  });
  root.querySelector('[data-theme-pick]')?.addEventListener('change', (e) => {
    const value = e.target.value;
    if (value.startsWith('ready:')) { void pickReadyMade(value.slice(6), e.target); return; }
    state = { ...state, theme: value }; notice = null; save(); void tracker.load(state.theme); paint();
  });
  root.querySelector('[data-theme-new-open]')?.addEventListener('click', openNewTheme);
  root.querySelector('[data-theme-delete]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget, id = btn.dataset.themeDelete;
    if (btn.dataset.confirm !== 'yes') { btn.dataset.confirm = 'yes'; btn.textContent = 'Delete for the whole desk?'; return; }
    btn.disabled = true;
    try { await customThemes.remove(id); state = { ...state, theme: THEMES[0].id }; notice = 'Theme deleted.'; save(); void tracker.load(state.theme); }
    catch (error) { notice = `The theme could not be deleted: ${String(error?.message || error)}`; }
    paint();
  });
  root.querySelectorAll('[data-theme-view]').forEach((b) => b.addEventListener('click', () => { if (table) tableView[tableOwner] = table.view; table = null; tableOwner = null; state = { ...state, view: b.dataset.themeView }; save(); paint(); }));
  root.querySelectorAll('[data-tr-measure]').forEach((b) => b.addEventListener('click', () => { report = { ...report, measure: b.dataset.trMeasure }; paint(); }));
  root.querySelectorAll('[data-tr-stage]').forEach((b) => b.addEventListener('click', () => { report = { ...report, stage: b.dataset.trStage }; paint(); }));
  root.querySelectorAll('[data-tr-company]').forEach((b) => b.addEventListener('click', () => { void import('./private-market-news.js').then((m) => m.openPrivateCompany(b.dataset.trCompany)); }));
  root.querySelector('[data-tr-ai-fill]')?.addEventListener('click', () => { void fillCities(); });
  // G4: a year's bar, or its button under the chart, opens the deals behind that year's total.
  root.querySelectorAll('[data-tr-year]').forEach((b) => {
    b.addEventListener('click', () => openDeals(b.dataset.trYear));
    b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && b.tagName !== 'BUTTON') { e.preventDefault(); openDeals(b.dataset.trYear); } });
  });
  // G5: take a wrongly matched company out of the theme for the whole desk (two clicks), or put it back.
  root.querySelectorAll('[data-tr-remove]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const btn = e.currentTarget, theme = themeOf(state.theme); if (!theme) return;
    if (btn.dataset.confirm !== 'yes') { btn.dataset.confirm = 'yes'; btn.textContent = 'Remove for the whole desk?'; btn.classList.add('is-confirm'); return; }
    btn.disabled = true;
    try { await customThemes.exclude(theme.id, btn.dataset.trRemove, btn.dataset.trRemoveName || ''); notice = `${btn.dataset.trRemoveName || 'The company'} was taken out of ${theme.label}. Undo it under “Removed from this theme”.`; }
    catch (error) { notice = `It could not be removed: ${String(error?.message || error)}`; }
    paint();
  }));
  root.querySelectorAll('[data-tr-restore]').forEach((b) => b.addEventListener('click', async (e) => {
    const btn = e.currentTarget, theme = themeOf(state.theme); if (!theme) return;
    btn.disabled = true;
    try {
      const out = await customThemes.restore(theme.id, btn.dataset.trRestore);
      // A tracker built after the removal no longer carries the company: it returns with the rebuild
      // the restore starts, so say that rather than "it is back" over a page that does not show it yet.
      const dropped = (tracker.data(theme.id)?.removed || []).some((x) => x.key === btn.dataset.trRestore);
      const name = btn.dataset.trRestoreName || 'The company';
      notice = !dropped ? `${name} is back in ${theme.label}.`
        : out?.build?.dispatched ? `${name} is back in ${theme.label}. Its rows return when the tracker is rebuilt — usually a few minutes; reopen Themes then.`
        : `${name} is back in ${theme.label}. Its rows return at the next tracker build (within the hour).`;
    }
    catch (error) { notice = `It could not be put back: ${String(error?.message || error)}`; }
    paint();
  }));
  offTips?.(); offTips = installChartTips(root.querySelector('[data-theme-report]'));
  root.querySelectorAll('[data-tr-more]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.trMore, on = report.open.includes(id);
    report = { ...report, open: on ? report.open.filter((x) => x !== id) : [...report.open, id] };
    const y = b.getBoundingClientRect().top; paint();
    // "Show fewer" pulls the button up the page; keep it where the reader's pointer was.
    const again = on ? ctxRef?.root.querySelector(`[data-tr-more="${CSS.escape(id)}"]`) : null; if (again) window.scrollBy(0, again.getBoundingClientRect().top - y);
  }));
  root.querySelectorAll('[data-theme-kind]').forEach((b) => b.addEventListener('click', () => { state = { ...state, kind: b.dataset.themeKind }; updatesShown = UPDATES_PAGE; save(); paint(); }));
  root.querySelector('[data-theme-india]')?.addEventListener('change', (e) => { state = { ...state, india: e.target.checked }; updatesShown = UPDATES_PAGE; save(); paint(); });
  root.querySelector('[data-theme-mine-only]')?.addEventListener('change', (e) => { state = { ...state, mine: e.target.checked }; updatesShown = UPDATES_PAGE; save(); paint(); });
}
export function render(ctx) {
  ctxRef = ctx;
  offData ||= tracker.onChange(() => paint());
  offCustom ||= customThemes.onChange(() => paint());
  if (!lifecycle.length) {
    // The tracker is rebuilt after every capture, so an open tab re-reads it on the visible-page tick,
    // on return to the page (sleep, another tab) and from the header's Refresh.
    const recheck = () => { if (document.visibilityState !== 'hidden') { void tracker.load(state.theme); void customThemes.load(); } };
    const timer = setInterval(recheck, 5 * 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', recheck);
    lifecycle = [() => clearInterval(timer), () => document.removeEventListener('visibilitychange', onVisible), () => window.removeEventListener('online', recheck),
      refreshRegistry.register('themes', { label: 'Themes', refresh: () => tracker.load(state.theme).then(() => (tracker.readError(state.theme) ? { failed: 1, error: tracker.readError(state.theme) } : { checked: 1 })) })];
  }
  paint();
  void tracker.load(state.theme);
  void customThemes.load();
}
export function destroy() {
  offTips?.(); offTips = null;
  offData?.(); offData = null; offCustom?.(); offCustom = null; lifecycle.forEach((fn) => fn()); lifecycle = [];
  if (table) tableView[tableOwner] = table.view; table = null; tableOwner = null; ctxRef = null;
  baseline = {}; updatesShown = UPDATES_PAGE; aiRead = { theme: null, ok: false, configured: false, reason: null };
}
