// GLOW-OWNED (founder, 9 Dec 2026): the theme REPORT, drawn. "The State of Defence Tech" (Dealroom) was
// the model: snapshot cards, the market's own numbers, then funding by year and stage, the biggest rounds,
// valuations, where the companies are, segments, investors, exits, the companies themselves and the listed
// industry. Inline SVG, no chart library (the series-chart.js rule). Every figure here comes from
// data/theme-report.js (our captures) or data/defence-india-context.js (sources as printed), and every
// chart names its source on its own face.
import { escapeHtml as esc } from '../core/dom.js';
import { CHART_COLORS } from './series-chart.js';
import { STAGES, stageLabel, SEGMENTS } from '../data/theme-report.js';

const STAGE_COLOR = { seed: CHART_COLORS[0], early: CHART_COLORS[1], growth: CHART_COLORS[2], late: CHART_COLORS[3], other: '#0ea5e9', unspecified: '#94a3b8' };
const ink = (tone, fallback) => `style="fill:rgb(var(--text-slate-${tone}, ${fallback}))"`;
const GRID = 'style="stroke:rgb(var(--edge-slate-200, 226 232 240))"';
const safeUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; } };
const link = (url, text, cls = 'text-brand-600 hover:underline') => { const u = safeUrl(url); return u ? `<a data-norow href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="${cls}">${esc(text)}</a>` : esc(text); };
const day = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—'; };
const ago = (v) => { const t = Date.parse(v || ''); if (!Number.isFinite(t)) return '—'; const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : day(v); };
export const usd = (mn) => (Number.isFinite(mn) ? (mn >= 1000 ? `$${(mn / 1000).toFixed(2)} Bn` : `$${mn >= 100 ? Math.round(mn) : mn.toFixed(1)} Mn`) : '—');
export const inr = (cr) => (Number.isFinite(cr) ? (cr >= 100000 ? `₹${(cr / 100000).toFixed(2)} lakh Cr` : `₹${Math.round(cr).toLocaleString('en-IN')} Cr`) : '—');
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
const tone = (v) => (Number.isFinite(v) ? (v > 0 ? 'text-emerald-700' : v < 0 ? 'text-rose-700' : 'text-slate-700') : 'text-slate-400');
const num = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function niceTop(max) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((t) => t >= max);
}
// A source line under a chart: the publisher's name, linked, and its date.
const sourceLine = (src, extra = '') => (src ? `<p class="tr-src">Source: ${link(src.url, src.name)}${src.published ? ` · ${esc(src.published)}` : ''}${extra ? ` · ${extra}` : ''}</p>` : '');

/** Vertical bars, one per point; `stack` splits each bar into parts [{ value, color, label }]. */
function bars({ points, format = (v) => String(v), height = 190, width = 520, labelEvery = 1, highlight = null, unitNote = '' }) {
  const max = niceTop(Math.max(...points.map((p) => (p.parts ? p.parts.reduce((a, x) => a + x.value, 0) : p.value) || 0), 0));
  const left = 64, bottom = 26, top = 18, plotH = height - bottom - top, plotW = width - left - 8;
  const slot = plotW / Math.max(points.length, 1), bw = Math.min(46, slot * 0.62);
  const y = (v) => top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const grid = ticks.map((t) => `<line x1="${left}" x2="${width - 8}" y1="${y(t)}" y2="${y(t)}" ${GRID}/><text x="${left - 6}" y="${y(t) + 4}" text-anchor="end" font-size="10.5" ${ink(500, '100 116 139')}>${esc(format(t))}</text>`).join('');
  const body = points.map((p, i) => {
    const x = left + slot * i + (slot - bw) / 2;
    const parts = p.parts || [{ value: p.value || 0, color: highlight && highlight(p) ? CHART_COLORS[1] : CHART_COLORS[0] }];
    let acc = 0;
    const rects = parts.filter((q) => q.value > 0).map((q) => { const y0 = y(acc + q.value), h = y(acc) - y0; acc += q.value; return `<rect x="${x}" y="${y0}" width="${bw}" height="${Math.max(h, 0.5)}" rx="2" fill="${q.color}"><title>${esc(`${p.label}${q.label ? ` · ${q.label}` : ''}: ${format(q.value)}`)}</title></rect>`; }).join('');
    const total = parts.reduce((a, q) => a + q.value, 0);
    const label = i % labelEvery === 0 || i === points.length - 1 ? `<text x="${x + bw / 2}" y="${height - 8}" text-anchor="middle" font-size="10.5" ${ink(600, '71 85 105')}>${esc(p.short || p.label)}</text>` : '';
    const val = total > 0 && points.length <= 12 ? `<text x="${x + bw / 2}" y="${y(total) - 5}" text-anchor="middle" font-size="10.5" font-weight="700" ${ink(800, '30 41 59')}>${esc(format(total))}</text>` : '';
    return rects + label + val;
  }).join('');
  return `<svg viewBox="0 0 ${width} ${height}" class="tr-svg" role="img" aria-label="${esc(unitNote || 'Bar chart')}">${grid}${body}</svg>`;
}
/** Horizontal bars for a ranked list. */
function hbars(rows, { format = (v) => String(v), color = CHART_COLORS[0], highlight = null } = {}) {
  const max = Math.max(...rows.map((r) => r.value), 0) || 1;
  return `<div class="tr-hbars">${rows.map((r) => `<div class="tr-hbar"><span class="tr-hbar-label" title="${esc(r.title || r.label)}">${esc(r.label)}</span><span class="tr-hbar-track"><span style="width:${Math.max(2, (r.value / max) * 100)}%;background:${highlight && highlight(r) ? CHART_COLORS[1] : color}"></span></span><span class="tr-hbar-value">${esc(format(r.value))}</span></div>`).join('')}</div>`;
}
const card = (title, body, { id = '', wide = false, sub = '' } = {}) => `<section class="tr-card${wide ? ' tr-wide' : ''}"${id ? ` data-tr="${id}"` : ''}><h4 class="tr-h">${esc(title)}</h4>${sub ? `<p class="tr-sub">${sub}</p>` : ''}${body}</section>`;
const legend = (items) => `<div class="tr-legend">${items.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>`;

// ---- The market, as published (the context file) ----------------------------------------------------------
function marketSection(ctx) {
  if (!ctx) return '';
  const S = ctx.series, F = ctx.facts;
  const spend = S['sipri-milex-top5-2025'];
  const prod = S['in-defence-production-total'];
  const share = S['in-defence-production-private-share'];
  const priv = S['in-defence-production-private'], dpsu = S['in-defence-production-dpsu-psu'];
  const exp = S['in-defence-exports-total'];
  const imp = S['sipri-india-arms-import-share'];
  const vc = S['defencetech-vc-funding-tracxn'];
  const cap = S['mod-capital-outlay-be'];
  const short = (l) => String(l).replace(/^FY20(\d\d)-(\d\d)$/, 'FY$2').replace(/^BE 20(\d\d)-(\d\d)$/, "'$2");
  const lakh = (v) => (v >= 100000 ? `₹${(v / 100000).toFixed(2)}L Cr` : `₹${Math.round(v / 1000)}k Cr`);
  const splitYears = priv.points.map((p) => p.label).filter((l) => dpsu.points.some((q) => q.label === l));
  return `<div class="tr-section-head"><h3 class="tr-h2">India’s defence market</h3><p class="tr-sub">As published by SIPRI, the Ministry of Defence (PIB, Parliament) and Tracxn — each chart names its source. Figures are as printed, not recomputed.</p></div>
  <div class="tr-grid">
    ${card('India is the 5th-largest military spender (2025)', `${hbars(spend.points.map((p) => ({ label: p.label, value: p.value, title: p.note || p.label })), { format: (v) => `$${v} Bn`, highlight: (r) => r.label === 'India' })}
      <p class="tr-note">${esc(F['india-milex-share-2025']?.text || '')} ${esc(F['world-milex-2025']?.text || '')}</p>${sourceLine(spend.source)}`, { id: 'spend' })}
    ${card('Defence production in India', `${bars({ points: prod.points.map((p) => ({ label: p.label, short: short(p.label), value: p.value })), format: lakh, labelEvery: 1, unitNote: 'Defence production, ₹ crore' })}
      <p class="tr-note">Private companies’ share: ${share.points.map((p) => `${esc(short(p.label))} ${p.value}%`).join(' · ')}. ${esc(F['target-2029']?.text || '')}</p>${sourceLine(prod.source, 'FY26 is the ministry’s rounded “₹1.78 lakh crore”')}`, { id: 'production' })}
    ${card('Who makes it: public sector vs private', `${bars({ points: splitYears.map((l) => ({ label: l, short: short(l), parts: [{ value: dpsu.points.find((q) => q.label === l).value, color: CHART_COLORS[2], label: 'DPSUs & other PSUs' }, { value: priv.points.find((q) => q.label === l).value, color: CHART_COLORS[0], label: 'Private' }] })), format: lakh, unitNote: 'Production split, ₹ crore' })}
      ${legend([{ label: 'DPSUs & other PSUs', color: CHART_COLORS[2] }, { label: 'Private companies', color: CHART_COLORS[0] }])}<p class="tr-note">The ministry publishes the split only from FY20; FY25 and FY26 only as percentages (${share.points.filter((p) => /2024-25|2025-26/.test(p.label)).map((p) => `${esc(short(p.label))} ${p.value}% private`).join(', ')}).</p>${sourceLine(priv.source)}`, { id: 'split' })}
    ${card('Defence exports', `${bars({ points: exp.points.map((p) => ({ label: p.label, short: short(p.label), value: p.value })), format: (v) => (v >= 1000 ? `₹${(v / 1000).toFixed(1)}k Cr` : `₹${Math.round(v)} Cr`), unitNote: 'Defence exports, ₹ crore' })}
      <p class="tr-note">FY26: DPSUs ${esc(String(S['in-defence-exports-dpsu'].points.at(-1).note || ''))}; private ${esc(String(S['in-defence-exports-private'].points.at(-1).note || ''))}.</p>${sourceLine(exp.source)}`, { id: 'exports' })}
    ${card('Still the world’s 2nd-largest arms importer', `${hbars(imp.points.map((p) => ({ label: p.label, value: p.value, title: p.note || '' })), { format: (v) => `${v}% of world imports` })}
      <p class="tr-note">${esc(F['russia-share-imports']?.text || '')} ${esc(F['domestic-manufacture-65pct']?.text || '')}</p>${sourceLine(imp.source)}`, { id: 'imports' })}
    ${card('Capital budget for the forces (BE)', `${bars({ points: cap.points.map((p) => ({ label: p.label, short: short(p.label), value: p.value })), format: lakh, unitNote: 'Capital outlay, ₹ crore' })}
      <p class="tr-note">${esc(F['contracts-fy25']?.text || '')}</p>${sourceLine(cap.source)}`, { id: 'budget' })}
    ${card('Venture funding into Indian defence-tech (Tracxn)', `${bars({ points: vc.points.map((p) => ({ label: p.label, value: p.value })), format: (v) => `$${Math.round(v)}M`, unitNote: 'Defence-tech VC, US$ million' })}
      <p class="tr-note">${esc(F['defencetech-cumulative']?.text || '')} Trackers disagree on these totals; this is Tracxn’s own count, not this dashboard’s.</p>${sourceLine(vc.source)}`, { id: 'vc' })}
  </div>`;
}

// ---- Snapshot cards -------------------------------------------------------------------------------------
function snapshot(theme, d, r) {
  // A figure with nothing behind it is a dash, never a zero: no dollar round is not "$0 raised".
  const pending = 'Arrives with the next theme build';
  const roundsBuilt = r.built?.rounds !== false, listedBuilt = r.built?.listed !== false;
  const tiles = [
    { label: 'Private companies', value: String(d.private.length), sub: roundsBuilt ? `${r.totals.rounds} funding rounds captured` : pending },
    { label: 'Raised (US$ rounds)', value: r.totals.usdRounds ? usd(r.totals.usdMn) : '—', sub: !roundsBuilt ? pending : r.totals.usdRounds ? `${r.totals.usdRounds} rounds in dollars${r.totals.inrRounds ? ` · plus ${inr(r.totals.inrCr)} in ${r.totals.inrRounds} rupee rounds` : ''}` : r.totals.inrRounds ? `No dollar rounds · ${inr(r.totals.inrCr)} in ${r.totals.inrRounds} rupee rounds` : 'No round with a stated amount' },
    { label: 'Investors named', value: r.investorCount ? String(r.investorCount) : '—', sub: !roundsBuilt ? pending : r.topInvestors[0] ? `Most active: ${r.topInvestors[0].name}` : 'No round names an investor' },
    { label: 'Listed companies', value: String(r.industry.companies), sub: `${r.industry.prime} defence businesses · ${r.industry.b2b2g} supply them · ${r.industry.direct} sell to government` },
    { label: 'Listed market cap', value: r.industry.withCap ? inr(r.industry.marketCapCr) : '—', sub: listedBuilt ? `${r.industry.withCap} of ${r.industry.companies} with a figure` : pending },
    { label: 'Updated', value: ago(d.generatedAt), sub: `Rebuilt after each capture · news to ${day(d.inputs?.newsCapturedAt)}` },
  ];
  return `<div class="tr-tiles" data-tr="snapshot">${tiles.map((t) => `<div class="tr-tile"><p class="tr-tile-label">${esc(t.label)}</p><p class="tr-tile-value">${esc(t.value)}</p>${t.sub ? `<p class="tr-tile-sub">${esc(t.sub)}</p>` : ''}</div>`).join('')}</div>`;
}

// ---- Private companies ------------------------------------------------------------------------------------
const STAGE_ITEMS = STAGES.map((s) => ({ id: s.id, label: s.label, color: STAGE_COLOR[s.id] }));
function fundingByYear(r, measure) {
  const points = r.byYear.map((y) => ({ label: y.year, parts: STAGES.map((s) => ({ value: measure === 'usd' ? y.usd[s.id] : y.count[s.id], color: STAGE_COLOR[s.id], label: s.label })) }));
  const fmt = measure === 'usd' ? (v) => usd(v) : (v) => `${Math.round(v)}`;
  const note = measure === 'usd'
    ? `Dollar view adds only rounds reported in US dollars (${r.totals.usdRounds} of ${r.totals.rounds}); ${r.totals.inrRounds} rupee round${r.totals.inrRounds === 1 ? '' : 's'} (${inr(r.totals.inrCr)}) and ${r.totals.noAmount} with no amount are counted in the number view, never converted.`
    : `Every captured round, by the year of its own date and the stage its report printed. “Stage not stated” is a round whose report gave no stage.`;
  const seg = (m, label) => `<button type="button" data-tr-measure="${m}" aria-pressed="${measure === m}" class="tr-seg${measure === m ? ' is-on' : ''}">${label}</button>`;
  return card('Funding by year, by stage', `<div class="tr-toolbar">${seg('count', 'Number of rounds')}${seg('usd', 'Amount (US$)')}</div>
    ${bars({ points, format: fmt, width: 1100, height: 300, unitNote: 'Funding rounds by year and stage' })}${legend(STAGE_ITEMS)}<p class="tr-note">${esc(note)}</p>`, { id: 'by-year', wide: true });
}
function biggest(r, open) {
  const tile = (x) => `<button type="button" class="tr-deal" data-tr-company="${esc(x.company)}"><span class="tr-deal-amount">${esc(x.amount || '—')}</span><span class="tr-deal-name">${esc(x.company)}</span><span class="tr-deal-meta">${esc(x.round && x.round !== '–' ? x.round : stageLabel(x.stage))} · ${esc(day(x.date))}</span>${x.investors ? `<span class="tr-deal-inv">${esc(String(x.investors).slice(0, 80))}</span>` : ''}</button>`;
  return card('Biggest rounds', `<p class="tr-mini-h">In US dollars</p><div class="tr-deals">${r.biggestUsd.map(tile).join('') || '<p class="tr-note">None captured.</p>'}</div>
    ${r.biggestInr.length ? `<p class="tr-mini-h">In rupees (not converted)</p><div class="tr-deals">${r.biggestInr.map(tile).join('')}</div>` : ''}<p class="tr-note">Click a company for what it does, its peers and its news.</p>`, { id: 'biggest', wide: true });
}
function valuations(r) {
  const rows = r.valuations.filter((v) => v.rounds);
  const any = rows.some((v) => v.stated);
  return card('Median valuation by stage', `<table class="tr-table"><thead><tr><th>Stage</th><th class="r">Rounds</th><th class="r">Valuation stated</th><th class="r">Median (US$)</th><th class="r">Median (₹)</th></tr></thead><tbody>
    ${rows.map((v) => `<tr><td><i class="tr-dot" style="background:${STAGE_COLOR[v.stage]}"></i>${esc(v.label)}</td><td class="r">${v.rounds}</td><td class="r">${v.stated || '—'}</td><td class="r">${usd(v.medianUsdMn)}</td><td class="r">${inr(v.medianInrCr)}</td></tr>`).join('')}
    </tbody></table><p class="tr-note">${any ? 'Only valuations a funding headline states are counted.' : 'None of the captured funding reports states a valuation, so no median is shown. Private Indian defence companies rarely publish one; a dash is an unknown, not a zero.'}</p>`, { id: 'valuation' });
}
// Cities on a plot placed by each city's latitude and longitude. No country outline is drawn: a rough border
// would be a wrong map, and the dots alone show where the companies are.
function mapCard(r, stageFilter, ai) {
  const W = 360, H = 400, lon0 = 67.5, lon1 = 97.5, lat0 = 6.5, lat1 = 36;
  const px = (lon) => 20 + ((lon - lon0) / (lon1 - lon0)) * (W - 40), py = (lat) => 14 + ((lat1 - lat) / (lat1 - lat0)) * (H - 28);
  const shown = r.topCities.map((c) => ({ ...c, companies: c.companies.filter((x) => stageFilter === 'all' || x.stage === stageFilter) })).filter((c) => c.companies.length);
  const max = Math.max(...shown.map((c) => c.companies.length), 1);
  const dots = shown.map((c) => { const rr = 6 + 14 * Math.sqrt(c.companies.length / max); return `<g data-tr-city="${esc(c.city.name)}"><circle cx="${px(c.city.lon)}" cy="${py(c.city.lat)}" r="${rr}" fill="${CHART_COLORS[0]}" fill-opacity=".75" stroke="#fff" stroke-width="1.5"><title>${esc(`${c.city.name}: ${c.companies.map((x) => x.name).join(', ')}`)}</title></circle><text x="${px(c.city.lon) + rr + 3}" y="${py(c.city.lat) + 4}" font-size="11" font-weight="600" ${ink(700, '51 65 85')}>${esc(c.city.name)} ${c.companies.length}</text></g>`; }).join('');
  const chip = (id, label) => `<button type="button" data-tr-stage="${id}" aria-pressed="${stageFilter === id}" class="tr-seg${stageFilter === id ? ' is-on' : ''}">${esc(label)}</button>`;
  const placed = r.companies.length - r.unplaced.length;
  const fromAi = r.companies.filter((c) => c.city?.from === 'ai' && c.city.city).length, fromHead = r.companies.filter((c) => c.city?.from === 'headline').length;
  const missing = r.unplaced.length;
  const busy = ai.running;
  return card('Where the companies are', `<div class="tr-toolbar">${chip('all', 'All stages')}${STAGES.filter((s) => r.companies.some((c) => c.stage === s.id)).map((s) => chip(s.id, s.label)).join('')}</div>
    <div class="tr-map-wrap"><svg viewBox="0 0 ${W} ${H}" class="tr-map" role="img" aria-label="Private companies by city"><rect x="0" y="0" width="${W}" height="${H}" rx="14" class="tr-map-bg"/>${dots || `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="12" ${ink(500, '100 116 139')}>No city known yet</text>`}</svg>
    <div class="tr-map-side"><p class="tr-mini-h">Top cities</p>${hbars(shown.slice(0, 10).map((c) => ({ label: c.city.name, value: c.companies.length, title: c.companies.map((x) => x.name).join(', ') })), { format: (v) => `${v} compan${v === 1 ? 'y' : 'ies'}` }) || ''}
      <p class="tr-note">${placed} of ${r.companies.length} companies placed — ${fromHead} from a funding headline, ${fromAi} from the AI reading of the company (saved, with its sources). ${missing ? `${missing} not known yet.` : ''}</p>
      ${missing && ai.available ? `<button type="button" data-tr-ai-fill class="tr-ai-btn" ${busy ? 'disabled' : ''}>${busy ? `Reading… ${esc(ai.progress || '')}` : `Find the missing cities with AI (${missing})`}</button><p class="tr-note">About 20 seconds a company, a few at a time. Each answer is saved for the whole desk and cited.</p>` : ''}
      ${ai.message ? `<p class="tr-note">${esc(ai.message)}</p>` : ''}</div></div>
    <p class="tr-note">Dots are placed by each city’s own latitude and longitude; no border is drawn.</p>`, { id: 'map', wide: true });
}
function segmentsCard(r) {
  return card('Segments', `<table class="tr-table"><thead><tr><th>Segment</th><th class="r">Companies</th><th class="r">Rounds</th><th class="r">Raised (US$)</th><th>Examples</th></tr></thead><tbody>
    ${r.segments.map((s) => `<tr><td>${esc(s.label)}</td><td class="r">${s.companies}</td><td class="r">${s.rounds}</td><td class="r">${s.usdRounds ? usd(s.usdMn) : '—'}${s.inrCr ? ` <span class="tr-muted">+ ${inr(s.inrCr)}</span>` : ''}</td><td class="tr-muted">${s.names.slice(0, 4).map((n) => `<button type="button" class="tr-link" data-tr-company="${esc(n)}">${esc(n)}</button>`).join(', ')}${s.names.length > 4 ? ` +${s.names.length - 4}` : ''}</td></tr>`).join('')}
    </tbody></table><p class="tr-note">A company’s segment is the first of ${SEGMENTS.length} word lists its own name, description or funding headlines match — a word, not a verified business line. “Not stated” fills in as the AI readings arrive.</p>`, { id: 'segments', wide: true });
}
function investorsCard(r) {
  return card('Investors', `<div class="tr-two"><div><p class="tr-mini-h">Unique investors a year</p>${bars({ points: r.investorsByYear.map((y) => ({ label: y.year, value: y.unique })), width: 300, height: 160, format: (v) => String(Math.round(v)), unitNote: 'Unique investors per year' })}</div>
    <div><p class="tr-mini-h">Most active (rounds)</p>${hbars(r.topInvestors.slice(0, 10).map((i) => ({ label: i.name, value: i.rounds, title: `${i.companies.join(', ')}${i.latest ? ` · latest ${day(i.latest)}` : ''}` })), { format: (v) => `${v} round${v === 1 ? '' : 's'}` })}</div></div>
    <p class="tr-note">${r.investorCount} investors named across the captured rounds, as each report printed them.</p>`, { id: 'investors', wide: true });
}
function exitsCard(r) {
  return card('Exits', r.exits.length
    ? `<table class="tr-table"><thead><tr><th>Date</th><th>Company</th><th>Deal</th><th>Source</th></tr></thead><tbody>${r.exits.map((x) => `<tr><td>${esc(day(x.date))}</td><td>${esc(x.company)}</td><td>${esc(x.kind === 'merger' ? 'Merger' : `Acquired${x.acquirer ? ` by ${x.acquirer}` : ''}`)}</td><td>${link(x.url, x.publisher || 'source')}</td></tr>`).join('')}</tbody></table>`
    : `<p class="tr-big-note">No acquisition, merger or listing of a private company in this theme is in the captures.</p><p class="tr-note">The captures report announced deals from Inc42 and the funding news; an exit nobody reported is not here. Recent defence IPOs of listed suppliers sit in the listed table below.</p>`, { id: 'exits' });
}
function companiesCard(r) {
  const rows = [...r.companies].sort((a, b) => String(b.latest?.date || '').localeCompare(String(a.latest?.date || '')) || a.name.localeCompare(b.name));
  return card('Private companies', `<div class="tr-scroll"><table class="tr-table"><thead><tr><th>Company</th><th>City</th><th>Stage</th><th class="r">Latest round</th><th>Date</th><th>Segment</th><th>Investors</th></tr></thead><tbody>
    ${rows.map((c) => `<tr><td><button type="button" class="tr-link tr-strong" data-tr-company="${esc(c.name)}">${esc(c.name)}</button>${c.family ? ' <span class="tr-pill">Family holding</span>' : ''}${c.about ? `<span class="tr-about">${esc(String(c.about).slice(0, 140))}${String(c.about).length > 140 ? '…' : ''}</span>` : ''}</td>
      <td>${c.city?.city ? `${esc(c.city.city.name)}${c.city.from === 'ai' ? ' <span class="tr-ai-tag" title="From the saved AI reading of the company">AI</span>' : ''}` : '<span class="tr-muted">—</span>'}</td>
      <td><i class="tr-dot" style="background:${STAGE_COLOR[c.stage]}"></i>${esc(stageLabel(c.stage))}</td><td class="r">${esc(c.latest?.amount || '—')}</td><td>${esc(day(c.latest?.date))}</td>
      <td>${esc(SEGMENTS.find((s) => s.id === c.segment)?.label || '—')}</td><td class="tr-muted">${esc(String(c.latest?.investors || '—').slice(0, 70))}</td></tr>`).join('')}
    </tbody></table></div><p class="tr-note">Click a company for what it does, its business model, its competitors and its news — Claude reads it on open, with sources.</p>`, { id: 'companies', wide: true });
}

// ---- The listed industry, read like a sector page --------------------------------------------------------
const READING_SHORT = { b2b2g: '2nd order · supplies defence businesses', direct: '1st order · sells to government', prime: '1st order · defence business', both: 'Both', unknown: 'Customer not named yet' };
function industryCard(r, d) {
  const I = r.industry;
  const stat = (label, value, sub) => `<div class="tr-stat"><p>${esc(label)}</p><p class="tr-stat-v">${value}</p>${sub ? `<p class="tr-stat-s">${esc(sub)}</p>` : ''}</div>`;
  const stats = `<div class="tr-stats">${stat('Companies', String(I.companies), `${I.prime} defence businesses · ${I.b2b2g} supply them · ${I.direct} sell to government`)}${stat('Market cap', esc(I.withCap ? inr(I.marketCapCr) : '—'), `${I.withCap} with a figure`)}${stat('Median P/E', esc(num(I.medianPe)), `${I.withPe} companies`)}${stat('Median P/B', esc(num(I.medianPb, 2)), `${I.withPb} companies`)}
    ${stat('1 day', `<span class="${tone(I.change1d.value)}">${esc(pct(I.change1d.value))}</span>`, `${I.change1d.n} priced · by market cap`)}${stat('1 month', `<span class="${tone(I.change1m.value)}">${esc(pct(I.change1m.value))}</span>`, `${I.change1m.n} priced · by market cap`)}${stat('6 months', `<span class="${tone(I.change6m.value)}">${esc(pct(I.change6m.value))}</span>`, `${I.change6m.n} priced · by market cap`)}</div>`;
  const row = (x) => `<tr><td><span class="tr-strong">${esc(x.name)}</span> <span class="tr-muted">${esc(x.ticker || '')}</span>${x.inBook ? ' <span class="tr-pill">Your holding</span>' : ''}</td><td class="tr-muted">${esc(READING_SHORT[x.reading] || x.reading)}</td>
    <td class="r">${Number.isFinite(x.cmp) ? `₹${x.cmp.toLocaleString('en-IN')}` : '—'}</td><td class="r ${tone(x.change1d)}">${pct(x.change1d)}</td><td class="r ${tone(x.change1m)}">${pct(x.change1m)}</td><td class="r ${tone(x.return6m)}">${pct(x.return6m)}</td>
    <td class="r">${inr(x.marketCapCr)}</td><td class="r">${num(x.pe)}</td><td class="r">${num(x.pb, 2)}</td><td class="r">${x.primeOrders || x.govOrders ? `${x.primeOrders + x.govOrders}` : '—'}</td></tr>`;
  const rows = r.listed.map(row).join('') + (r.mentions.length ? `<tr class="tr-group"><td colspan="10">Also mention defence in their filings, customer not named yet — not in the totals above (${r.mentions.length})</td></tr>${r.mentions.map(row).join('')}` : '');
  return card('Listed companies — the industry', `${stats}<div class="tr-scroll"><table class="tr-table"><thead><tr><th>Company</th><th>Role</th><th class="r">Price</th><th class="r">1D</th><th class="r">1M</th><th class="r">6M</th><th class="r">Market cap</th><th class="r">P/E</th><th class="r">P/B</th><th class="r">Defence orders</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="tr-note">The totals and medians cover the ${I.companies} companies the theme can place: a defence business, a supplier its own filings name, or an exchange industry of Aerospace & Defence. Market cap, P/E and P/B as Screener publishes them (read ${esc(day(d.inputs?.fundamentalsAt))}); price and moves from the daily price capture (${esc(day(d.inputs?.pricesAsOf))} close). A dash is a company those captures do not carry (many SME listings). Industry moves are weighted by market cap over the companies priced. Role is read from the buyer its own filings name.</p>`, { id: 'industry', wide: true });
}
function newsCard(d) {
  const items = (d.signals || []).filter((s) => s.kind === 'news' && s.india !== false).slice(0, 8);
  return card('Latest news', items.length ? `<ol class="tr-news">${items.map((s) => `<li><span class="tr-muted">${esc(day(s.at || s.date))}</span> ${link(s.url, s.title, 'tr-news-a')}${s.bucket ? ` <span class="tr-pill ${s.bucket === 'driver' ? 'is-good' : 'is-bad'}">${s.bucket === 'driver' ? 'Driver' : 'Blocker'}</span>` : ''}<span class="tr-muted"> · ${esc(s.source || '')}${s.company ? ` · ${esc(s.company)}` : ''}</span></li>`).join('')}</ol>` : '<p class="tr-note">No India headline in the window.</p>', { id: 'news', wide: true });
}

/** The whole report. `ctx` is the market context (null for a theme without one). */
export function themeReportHtml(theme, d, r, { ctx = null, measure = 'count', stage = 'all', ai = {} } = {}) {
  return `<div class="tr" data-theme-report>
    <div class="tr-hero"><div><p class="tr-kicker">Sector report</p><h3 class="tr-title">${esc(theme.label)}</h3><p class="tr-lede">${esc(theme.include || '')}</p></div></div>
    ${snapshot(theme, d, r)}
    <div class="tr-section-head"><h3 class="tr-h2">Private companies</h3><p class="tr-sub">Funding rounds captured from Inc42 and the funding news${r.years.length ? `, ${r.years[0]}–${r.years.at(-1)}` : ''}. Private first, as the desk reads it.</p>${r.built?.rounds === false ? '<p class="tr-note tr-pending" data-tr-pending>Round-by-round detail is being rebuilt; the charts below fill after the next theme build (it runs after each capture).</p>' : ''}</div>
    <div class="tr-grid">${fundingByYear(r, measure)}${biggest(r)}${valuations(r)}${exitsCard(r)}${mapCard(r, stage, ai)}${segmentsCard(r)}${investorsCard(r)}${companiesCard(r)}</div>
    ${marketSection(ctx)}
    <div class="tr-section-head"><h3 class="tr-h2">Listed companies</h3><p class="tr-sub">First order sells to the forces or is a defence business; second order supplies those businesses (B2B2G). The Public tab has every filing behind each reading.</p></div>
    <div class="tr-grid">${industryCard(r, d)}${newsCard(d)}</div>
  </div>`;
}
