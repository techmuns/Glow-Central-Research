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
import { THEMES, themeById, READING_LABEL, ORDER_OF } from '../data/themes.js';
import * as tracker from '../data/theme-tracker.js';
import * as refreshRegistry from '../core/refresh.js';
import { sectionHead, scoreTable, openDrill } from '../ui/screener.js';
import { escapeHtml as esc } from '../core/dom.js';
import { exportRows } from '../ui/export.js';

export const meta = TAB_META.themes;
const VIEWS = [['public', 'Public'], ['private', 'Private'], ['updates', 'Updates'], ['theses', 'Theses']];
const STATE_KEY = 'glow:themes:view:v1';
let ctxRef = null, table = null, tableOwner = null, tableView = {}, offData = null, lifecycle = [];
// The NEW baseline is fixed for the mounted visit: read once per theme before this visit marks anything
// seen, so a repaint (a filter, a background re-read) keeps the badges; the stored watermark moves on
// for the next visit only.
let baseline = {};
// Updates show a page at a time; every counted row is reachable through "Show more".
const UPDATES_PAGE = 150;
let updatesShown = UPDATES_PAGE;
let state = (() => { try { const v = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); if (v && typeof v === 'object') return { theme: themeById(v.theme) ? v.theme : THEMES[0].id, view: VIEWS.some(([id]) => id === v.view) ? v.view : 'public', india: v.india !== false, kind: ['all', 'filing', 'news', 'funding'].includes(v.kind) ? v.kind : 'all', mine: v.mine === true }; } catch {} return { theme: THEMES[0].id, view: 'public', india: true, kind: 'all', mine: false }; })();
const save = () => { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {} };

const day = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—'; };
const safeUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; } };
const link = (url, text) => { const u = safeUrl(url); return u ? `<a data-norow href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(text)} ↗</a>` : esc(text); };
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
const READING_TONE = { b2b2g: 'bg-emerald-50 text-emerald-700 ring-emerald-200', direct: 'bg-amber-50 text-amber-700 ring-amber-200', prime: 'bg-slate-100 text-slate-700 ring-slate-200', both: 'bg-indigo-50 text-indigo-700 ring-indigo-200', unknown: 'bg-white text-slate-500 ring-slate-200' };
const readingChip = (r) => `<span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${READING_TONE[r] || READING_TONE.unknown}" title="${esc(ORDER_OF[r] || '')}">${esc(READING_LABEL[r] || r)}</span>`;
const seg = (attr, value, label, on) => `<button type="button" ${attr}="${esc(value)}" aria-pressed="${on}" class="rounded-md px-2.5 py-1 text-xs font-semibold ${on ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}">${label}</button>`;

// ---- The sector map (C5) -------------------------------------------------------------------------------
function sectorMap(d) {
  const india = d.signals.filter((s) => s.india !== false);
  const news = india.filter((s) => s.kind === 'news');
  const drivers = news.filter((s) => s.bucket === 'driver'), blockers = news.filter((s) => s.bucket === 'blocker');
  const priced = d.public.filter((r) => Number.isFinite(r.return6m) && r.reading !== 'unknown');
  const winners = [...priced].sort((a, b) => b.return6m - a.return6m).slice(0, 5);
  const losers = [...priced].sort((a, b) => a.return6m - b.return6m).filter((r) => r.return6m < 0).slice(0, 5);
  const topPublic = d.public.filter((r) => r.reading === 'b2b2g' || r.reading === 'both').slice(0, 5);
  const topPrivate = [...d.private].filter((p) => p.latest.date).slice(0, 5);
  const mine = [...d.public.filter((r) => r.inBook).map((r) => r.name), ...d.private.filter((p) => p.family).map((p) => p.name)];
  const list = (items, fmt, empty) => (items.length ? `<ul class="mt-1.5 space-y-1">${items.map((x) => `<li class="text-xs leading-snug text-slate-700">${fmt(x)}</li>`).join('')}</ul>` : `<p class="mt-1.5 text-xs text-slate-500">${empty}</p>`);
  const headline = (s) => `${link(s.url, s.title)} <span class="text-slate-500">· ${esc(day(s.at || s.date))}</span>`;
  const box = (title, count, body, note) => `<div class="rounded-xl bg-slate-50/60 p-3 ring-1 ring-slate-100"><p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">${title}${count != null ? ` · ${count}` : ''}</p>${body}${note ? `<p class="mt-1.5 text-[11px] text-slate-500">${note}</p>` : ''}</div>`;
  return `<section data-theme-map class="mb-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <div class="flex flex-wrap items-baseline justify-between gap-2"><h3 class="font-display text-sm font-bold text-slate-900">Sector map</h3>
      <p class="text-xs text-slate-500">India headlines and filings, last ${d.inputs.newsDays} days of news and ${d.inputs.filingDays} of filings · prices at ${esc(day(d.inputs.pricesAsOf))} close</p></div>
    ${mine.length ? `<p data-theme-mine class="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-amber-100"><strong>Your portfolio in this theme:</strong> ${esc(mine.join(' · '))}. Updates that name them are marked “Your holding”.</p>` : ''}
    <div class="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      ${box('Drivers', drivers.length, list(drivers.slice(0, 4), headline, 'No headline with a driver word yet.'), 'Headlines with words like order, approval, DAC, export, indigenisation.')}
      ${box('Blockers', blockers.length, list(blockers.slice(0, 4), headline, 'No headline with a blocker word in this window.'), 'Headlines with words like delay, cancel, ban, probe, shortage.')}
      ${box('Top public · B2B2G', topPublic.length, list(topPublic, (r) => `<strong>${esc(r.name)}</strong> — ${r.primeOrders} order${r.primeOrders === 1 ? '' : 's'} from ${esc(r.customers.filter((c) => c.kind === 'prime').map((c) => c.name).join(', ') || 'defence businesses')}`, 'No listed company yet has a filed order from a defence business.'), 'Companies whose own filings name a defence business as the customer.')}
      ${box('Winning · 6-month price', null, list(winners, (r) => `<strong>${esc(r.name)}</strong> ${pct(r.return6m)} · ${esc(READING_LABEL[r.reading])}`, 'No prices captured for these companies.'), 'Share-price return over six months, from the daily price capture.')}
      ${box('Losing · 6-month price', null, list(losers, (r) => `<strong>${esc(r.name)}</strong> ${pct(r.return6m)} · ${esc(READING_LABEL[r.reading])}`, 'No company in the theme is down over six months.'), 'A fall in the share price, not a verdict on the business.')}
      ${box('Top private · latest rounds', d.private.length, list(topPrivate, (p) => `<strong>${esc(p.name)}</strong> — ${esc(p.latest.amount || 'amount not stated')} · ${esc(day(p.latest.date))}`, 'No private round captured yet.'), 'Funding rounds filed under defence, drone or aerospace sub-sectors.')}
    </div></section>`;
}

// ---- Public / Private tables ---------------------------------------------------------------------------
function publicDrill(r) {
  const ev = r.evidence.map((f) => `<li class="rounded-lg p-2 ring-1 ring-slate-100"><p class="text-xs text-slate-500">${esc(day(f.date))} · ${esc(f.source)}${f.customer ? ` · customer: <strong class="${f.customerKind === 'prime' ? 'text-emerald-700' : 'text-amber-700'}">${esc(f.customer)}</strong> (${f.customerKind === 'prime' ? 'a defence business' : 'the government'})` : ''}</p><p class="mt-0.5 text-sm text-slate-800">${link(f.url, f.text)}</p></li>`).join('');
  openDrill({ name: r.name, sub: [r.ticker, r.industry, r.marketCap].filter(Boolean).join(' · ') || 'Listed company',
    beforeGroupsHtml: `<section data-theme-company class="mt-1"><div class="flex flex-wrap items-center gap-2">${readingChip(r.reading)}<span class="text-xs text-slate-500">${esc(ORDER_OF[r.reading])}</span>${r.inBook ? '<span class="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-100">Your holding</span>' : ''}</div>
      <p class="mt-2 text-sm text-slate-700">Orders from defence businesses: <strong>${r.primeOrders}</strong> · orders from the government: <strong>${r.govOrders}</strong> · order filings in all: ${r.orders} · filings mentioning defence: ${r.themeFilings}.</p>
      <p class="mt-1 text-xs text-slate-500">Why it is in the theme: ${esc(r.why.join('; '))}.</p>
      <h3 class="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">Evidence · its own filings, newest first</h3>
      ${ev ? `<ol class="mt-2 space-y-2">${ev}</ol>` : '<p class="mt-2 text-sm text-slate-600">No filing in the window names a customer or mentions defence; it is in the theme by its classification or name.</p>'}
      <p class="mt-3 text-xs text-slate-500">The reading comes only from the buyer each filing names. A filing that names no buyer is listed but decides nothing. Open the filing to confirm.</p></section>` });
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
  return scoreTable({ rows: d.public, key: (r) => r.key, name: (r) => r.name, watchKey: (r) => r.ticker || null, showRank: false, showAvatar: false, dense: true, wrapHeads: true, nameMaxPx: 240,
    sub: (r) => [r.ticker, r.inBook ? 'Your holding' : ''].filter(Boolean).join(' · '),
    searchPlaceholder: 'Search company, customer or ticker...', searchable: (r) => [r.name, r.ticker, ...r.customers.map((c) => c.name)].join(' '),
    columns: [
      { label: 'Reading', get: (r) => readingChip(r.reading), html: true, sortable: true, sortValue: (r) => ['b2b2g', 'both', 'unknown', 'prime', 'direct'].indexOf(r.reading) },
      { label: 'Orders from defence businesses', get: (r) => String(r.primeOrders), align: 'right', sortable: true, sortValue: (r) => r.primeOrders },
      { label: 'Orders from government', get: (r) => String(r.govOrders), align: 'right', sortable: true, sortValue: (r) => r.govOrders },
      { label: 'Named customers', get: (r) => `<div style="max-width:220px;white-space:normal">${esc(r.customers.map((c) => c.name).join(', ') || '—')}</div>`, html: true },
      { label: 'Defence filings', get: (r) => String(r.themeFilings), align: 'right', sortable: true, sortValue: (r) => r.themeFilings },
      { label: 'Latest filing', get: (r) => day(r.lastFilingAt), sortable: true, sortValue: (r) => r.lastFilingAt || '' },
      { label: '6M price', get: (r) => pct(r.return6m), align: 'right', sortable: true, sortValue: (r) => (Number.isFinite(r.return6m) ? r.return6m : -1e9) },
      { label: 'Market cap', get: (r) => r.marketCap || '—', align: 'right' },
    ],
    filters: [ORDER_FILTER], initialView: tableView.public, countNoun: 'companies', onRowClick: publicDrill, emptyMessage: 'No listed company matches these filters.',
    exportName: `glow-theme-${d.themeId}-public`,
    onExport: (rows) => exportRows({ filename: `glow-theme-${d.themeId}-public`, sheetName: 'Public', rows, columns: [
      { key: 'name', header: 'Company', get: (r) => r.name }, { key: 'ticker', header: 'Ticker', get: (r) => r.ticker || '' },
      { key: 'reading', header: 'Reading (from the buyer its own filings name)', get: (r) => READING_LABEL[r.reading] }, { key: 'order', header: 'Order', get: (r) => ORDER_OF[r.reading] },
      { key: 'primeOrders', header: 'Orders from defence businesses', get: (r) => r.primeOrders }, { key: 'govOrders', header: 'Orders from government', get: (r) => r.govOrders },
      { key: 'customers', header: 'Named customers', get: (r) => r.customers.map((c) => `${c.name} (${c.kind})`).join('; ') }, { key: 'themeFilings', header: 'Defence filings', get: (r) => r.themeFilings },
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
function thesesHtml(theme) {
  return `<section data-theme-theses class="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <h3 class="font-display text-sm font-bold text-slate-900">What investors and analysts have published</h3>
    <ol class="mt-3 grid gap-2 md:grid-cols-2">${theme.theses.map((t) => `<li data-theme-thesis class="rounded-xl p-3 ring-1 ring-slate-100"><p class="text-[11px] font-semibold uppercase tracking-wider text-slate-500">${esc(t.kind)} · ${esc(t.publisher)}${t.date ? ` · ${esc(t.date)}` : ''}</p><p class="mt-1 text-sm font-semibold text-slate-900">${link(t.url, t.title)}</p><p class="mt-1 text-xs text-slate-600">${esc(t.covers)}</p></li>`).join('')}</ol>
    <p class="mt-3 text-xs text-slate-500">Found by web search on 7 Dec 2026. The one-line note under each is our summary of what the search result says it covers — not a quote. Where a bank’s own note is not public, the entry is the press report of it, and says so. Open the source before relying on it.</p></section>`;
}

// ---- Page ------------------------------------------------------------------------------------------------
function paint() {
  if (!ctxRef) return;
  const root = ctxRef.root, theme = themeById(state.theme) || THEMES[0];
  if (table) { tableView[tableOwner] = table.view; }
  const st = tracker.status(theme.id), d = tracker.data(theme.id);
  const picker = THEMES.length > 1 ? `<select data-theme-pick aria-label="Theme" class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm">${THEMES.map((t) => `<option value="${esc(t.id)}" ${t.id === theme.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select>` : `<span class="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-100">${esc(theme.label)}</span>`;
  const rule = `<div data-theme-rule class="mb-4 grid gap-2 md:grid-cols-2">
    <p class="rounded-xl bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-100"><strong>In the theme (the target):</strong> ${esc(theme.include)}</p>
    <p class="rounded-xl bg-amber-50/60 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-100"><strong>Kept aside:</strong> ${esc(theme.exclude)}</p></div>`;
  const head = sectionHead({ title: 'Themes', description: `${esc(theme.askedBy)} Your own label, not a GICS sector.`, meta: picker });
  if (st === 'idle' || st === 'loading') { root.innerHTML = `${head}${rule}<p class="text-sm text-slate-500">Reading the theme tracker…</p>`; table = null; tableOwner = null; wire(root); return; }
  if (st === 'failed') { root.innerHTML = `${head}${rule}<p class="text-sm text-slate-600">The theme tracker could not be read (${esc(tracker.readError(theme.id) || 'unreadable')}). This is a failed read, not an empty theme.</p>`; table = null; tableOwner = null; wire(root); return; }
  if (!Object.hasOwn(baseline, theme.id)) baseline[theme.id] = tracker.lastSeen(theme.id);
  const seenBefore = baseline[theme.id];
  const fresh = d.signals.filter((s) => seenBefore && s.date > seenBefore).length;
  const counts = { public: d.public.length, private: d.private.length, updates: fresh ? `${fresh} new` : d.signals.length, theses: theme.theses.length };
  const tabs = `<div data-theme-views class="mb-3 inline-flex rounded-lg bg-slate-50 p-0.5 ring-1 ring-slate-200">${VIEWS.map(([id, label]) => seg('data-theme-view', id, `${label} <span class="${state.view === id ? 'text-indigo-100' : 'text-slate-400'}">${counts[id]}</span>`, state.view === id)).join('')}</div>`;
  table = state.view === 'public' ? publicTable(d) : state.view === 'private' ? privateTable(d) : null;
  tableOwner = table ? state.view : null;
  const body = table ? table.html : state.view === 'updates' ? updatesHtml(d, seenBefore) : thesesHtml(theme);
  root.innerHTML = `${head}${rule}${sectorMap(d)}${tabs}${body}
    <p class="mt-3 text-xs text-slate-500">Tracker built ${esc(day(d.generatedAt))} from ${d.inputs.filings.toLocaleString('en-IN')} exchange filings (${esc(day(d.inputs.filingsFrom))} – ${esc(day(d.inputs.filingsTo))}), the news capture and ${d.inputs.fundingDeals.toLocaleString('en-IN')} private funding reports; rebuilt after each capture. A listed company’s reading comes from the buyer its own filings name: an order from HAL, BEL, Mazagon Dock or another defence business means it supplies them (B2B2G); an order from the Ministry of Defence, DRDO or the forces means it sells to government directly.</p>`;
  if (table) table.wire(root);
  wire(root);
  if (state.view === 'updates') tracker.markSeen(theme.id, d.signals[0]?.date);
}
function wire(root) {
  root.querySelector('[data-theme-more]')?.addEventListener('click', () => {
    const list = root.querySelector('[data-theme-updates] ol'), top = list?.scrollTop;
    updatesShown += UPDATES_PAGE; paint();
    const next = ctxRef?.root.querySelector('[data-theme-updates] ol'); if (next && top != null) next.scrollTop = top;
  });
  root.querySelector('[data-theme-pick]')?.addEventListener('change', (e) => { state = { ...state, theme: e.target.value }; save(); void tracker.load(state.theme); paint(); });
  root.querySelectorAll('[data-theme-view]').forEach((b) => b.addEventListener('click', () => { if (table) tableView[tableOwner] = table.view; table = null; tableOwner = null; state = { ...state, view: b.dataset.themeView }; save(); paint(); }));
  root.querySelectorAll('[data-theme-kind]').forEach((b) => b.addEventListener('click', () => { state = { ...state, kind: b.dataset.themeKind }; updatesShown = UPDATES_PAGE; save(); paint(); }));
  root.querySelector('[data-theme-india]')?.addEventListener('change', (e) => { state = { ...state, india: e.target.checked }; updatesShown = UPDATES_PAGE; save(); paint(); });
  root.querySelector('[data-theme-mine-only]')?.addEventListener('change', (e) => { state = { ...state, mine: e.target.checked }; updatesShown = UPDATES_PAGE; save(); paint(); });
}
export function render(ctx) {
  ctxRef = ctx;
  offData ||= tracker.onChange(() => paint());
  if (!lifecycle.length) {
    // The tracker is rebuilt after every capture, so an open tab re-reads it on the visible-page tick,
    // on return to the page (sleep, another tab) and from the header's Refresh.
    const recheck = () => { if (document.visibilityState !== 'hidden') void tracker.load(state.theme); };
    const timer = setInterval(recheck, 5 * 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', recheck);
    lifecycle = [() => clearInterval(timer), () => document.removeEventListener('visibilitychange', onVisible), () => window.removeEventListener('online', recheck),
      refreshRegistry.register('themes', { label: 'Themes', refresh: () => tracker.load(state.theme).then(() => (tracker.readError(state.theme) ? { failed: 1, error: tracker.readError(state.theme) } : { checked: 1 })) })];
  }
  paint();
  void tracker.load(state.theme);
}
export function destroy() {
  offData?.(); offData = null; lifecycle.forEach((fn) => fn()); lifecycle = [];
  if (table) tableView[tableOwner] = table.view; table = null; tableOwner = null; ctxRef = null;
  baseline = {}; updatesShown = UPDATES_PAGE;
}
