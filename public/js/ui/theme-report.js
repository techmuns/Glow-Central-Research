// GLOW-OWNED (founder, 9 Dec 2026): the theme REPORT, drawn. "The State of Defence Tech" (Dealroom) was
// the model: snapshot cards, the market's own numbers, then funding by year and stage, the biggest rounds,
// valuations, where the companies are, segments, investors, exits, the companies themselves and the listed
// industry. Inline SVG, no chart library (the series-chart.js rule). Every figure here comes from
// data/theme-report.js (our captures) or data/defence-india-context.js (sources as printed), and every
// chart names its source on its own face.
import { escapeHtml as esc } from '../core/dom.js';
import { tipAttr } from './chart-tip.js';
import { STAGES, stageLabel, SEGMENTS, investorsOf } from '../data/theme-report.js';

// Funding stages are ORDERED, so seed → Series A → B–C → D+ is one gold ramp, light to dark (dark to light
// in dark mode); debt/other is a separate blue and "stage not stated" a neutral grey. Validated with the
// dataviz palette checker (ordinal ramp in both modes; the two extras clear the colour-blind floors next
// to the ramp). The values live in CSS (--tr-s-*) so dark mode swaps them in one place.
const STAGE_COLOR = { seed: 'var(--tr-s-seed)', early: 'var(--tr-s-early)', growth: 'var(--tr-s-growth)', late: 'var(--tr-s-late)', other: 'var(--tr-s-other)', unspecified: 'var(--tr-s-unspecified)' };
// One series is gold; a highlighted one stands out against muted neighbours; a second series is blue.
const C = { main: 'var(--tr-c-main)', muted: 'var(--tr-c-muted)', second: 'var(--tr-c-second)' };
const safeUrl = (v) => { try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; } };
const link = (url, text, cls = 'text-brand-600 hover:underline') => { const u = safeUrl(url); return u ? `<a data-norow href="${esc(u)}" target="_blank" rel="noopener noreferrer" class="${cls}">${esc(text)}</a>` : esc(text); };
const day = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—'; };
const ago = (v) => { const t = Date.parse(v || ''); if (!Number.isFinite(t)) return '—'; const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : day(v); };
export const usd = (mn) => (Number.isFinite(mn) ? (mn >= 1000 ? `$${(mn / 1000).toFixed(2)} Bn` : `$${mn >= 100 ? Math.round(mn) : mn.toFixed(1)} Mn`) : '—');
export const inr = (cr) => (Number.isFinite(cr) ? (cr >= 100000 ? `₹${(cr / 100000).toFixed(2)} lakh Cr` : `₹${Math.round(cr).toLocaleString('en-IN')} Cr`) : '—');
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
const tone = (v) => (Number.isFinite(v) ? (v > 0 ? 'text-emerald-700' : v < 0 ? 'text-rose-700' : 'text-slate-700') : 'text-slate-400');
const num = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');
// A figure that does not exist says why in a word (the full reason on hover), never a bare dash: Screener
// prints no P/E on a loss; a company listed months ago has no 6-month move; a stock not traded has no move.
const WHY_WORD = [[/no P\/E/i, 'Loss'], [/six months|a month before/i, 'New listing'], [/not traded|no close between|fewer than two|no daily closes/i, 'Not traded'], [/book value/i, 'No book value'], [/could not be read/i, 'Not read'], [/printed no figure/i, 'Not printed']];
// Investors as whole names (never a name or a comma cut in half); a long list ends "+N more", all on hover.
function investorCell(raw, max) {
  const names = investorsOf(raw);
  if (!names.length) return raw ? esc(String(raw).replace(/[\s,;]+$/, '')) : 'Not named';
  const shown = [];
  for (const n of names) { if (shown.length && [...shown, n].join(', ').length > max) break; shown.push(n); }
  const more = names.length - shown.length;
  return `<span title="${esc(names.join(', '))}">${esc(shown.join(', '))}${more ? ` <span class="tr-muted">+${more} more</span>` : ''}</span>`;
}
// "Rs 2,025 Cr" and "INR 50 crore" print as ₹, like every other rupee figure on the page.
const rupee = (t) => String(t || '').replace(/\b(?:Rs\.?|INR)\s?(?=\d)/gi, '₹');
// A long list shows its first rows and a "Show all N" button, so the page does not turn into a long
// scroll; the rest are in the page (search, print) and one click away. `open` is the set of ids expanded.
function moreRows(id, rows, { show = 5, open = new Set(), cols = 1 } = {}) {
  const expanded = open.has(id), extra = rows.length - show;
  const body = rows.map((r, i) => (i < show || expanded ? r : r.replace(/^<tr/, '<tr hidden'))).join('');
  const btn = extra > 0 ? `<tr class="tr-more-tr"><td colspan="${cols}"><button type="button" class="tr-more" data-tr-more="${esc(id)}" aria-expanded="${expanded}">${expanded ? 'Show fewer' : `Show all ${rows.length} <span class="tr-muted">(+${extra} more)</span>`}</button></td></tr>` : '';
  return body + btn;
}
// A listing with no NSE symbol (SME, BSE-only) is named by the code on its Screener page.
const screenerCode = (x) => (x.filled?.url || '').match(/\/company\/([^/]+)\//)?.[1] || null;
function figure(x, field, text) {
  const filled = x.filled?.fields?.includes(field) ? ` title="${esc(`From Screener's company page${x.filled.basis ? ` (${x.filled.basis})` : ''}, read ${day(x.filled.readAt)}${field === 'pb' && x.filled.pbDerived ? ` — P/B = ${x.filled.pbDerived}` : ''}`)}"` : '';
  if (!/^—$/.test(text)) return filled ? `<span${filled}>${text}</span>` : text;
  const note = x.notes?.[field];
  if (!note) return '<span class="tr-muted" title="Neither the daily captures nor Screener carry this figure">—</span>';
  const word = WHY_WORD.find(([re]) => re.test(note))?.[1] || 'n/a';
  return `<span class="tr-muted tr-why" title="${esc(note)}">${esc(word)}</span>`;
}

// Round axis steps: 0, 10, 20, 30, 40 — never 13 / 25 / 38. Four or five steps to a top just above the max.
function niceTicks(max) {
  if (!(max > 0)) return { top: 1, ticks: [0, 1] };
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw && (max < 10 || Number.isInteger(s)));
  const top = Math.ceil(max / step - 1e-9) * step;
  const ticks = []; for (let t = 0; t <= top + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return { top, ticks };
}
// A source line under a chart: the publisher's name, linked, and its date.
const sourceLine = (src, extra = '') => (src ? `<p class="tr-src">Source: ${link(src.url, src.name)}${src.published ? ` · ${esc(src.published)}` : ''}${extra ? ` · ${extra}` : ''}</p>` : '');

/** Columns, one per point; a point with `parts` is a stack of [{ value, color, label }].
 *  Thin columns with a 4px rounded top, square at the baseline; a 2px surface gap between stacked parts;
 *  hairline grid; the total on each cap; every column is a hover / focus target carrying its breakdown. */
function bars({ points, format = (v) => String(v), height = 220, width = 520, labelEvery = 1, unitNote = '', tipTitle = (p) => p.label, tipFoot = () => '', capLabels = true, pointAttr = () => '' }) {
  const totals = points.map((p) => (p.parts ? p.parts.reduce((a, x) => a + (x.value || 0), 0) : p.value || 0));
  const { top: max, ticks } = niceTicks(Math.max(...totals, 0));
  const left = 58, right = 10, bottom = 30, top = 22, plotH = height - bottom - top, plotW = width - left - right;
  const slot = plotW / Math.max(points.length, 1), bw = Math.max(6, Math.min(30, slot * 0.56));
  const y = (v) => top + plotH - (v / max) * plotH;
  const grid = ticks.map((t) => `<line x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}" class="tr-gl${t === 0 ? ' is-base' : ''}"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end" class="tr-ax">${esc(format(t))}</text>`).join('');
  const body = points.map((p, i) => {
    const x = left + slot * i + (slot - bw) / 2;
    const parts = (p.parts || [{ value: p.value || 0, color: p.color || C.main, label: '' }]).filter((q) => q.value > 0);
    let acc = 0;
    const segs = parts.map((q, k) => {
      const y0 = y(acc + q.value), y1 = y(acc); acc += q.value;
      const topSeg = k === parts.length - 1, gapB = k > 0 ? 1 : 0, gapT = topSeg ? 0 : 1;
      const yt = y0 + gapT, h = Math.max(0.8, y1 - gapB - yt);
      if (!topSeg) return `<rect x="${x}" y="${yt}" width="${bw}" height="${h}" style="fill:${q.color}"/>`;
      const r = Math.min(4, bw / 2, h);
      return `<path d="M${x},${yt + h} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${yt + h} Z" style="fill:${q.color}"/>`;
    }).join('');
    const total = totals[i];
    const rows = p.parts ? [...p.parts.filter((q) => q.value > 0).map((q) => [q.color, q.label, format(q.value)]).reverse(), ...(p.parts.filter((q) => q.value > 0).length > 1 ? [[null, 'Total', format(total), true]] : [])] : [[p.color || C.main, p.tipLabel || unitNote, format(total)]];
    const tipJson = tipAttr({ t: tipTitle(p), rows: total > 0 ? rows : [[null, 'Nothing reported', '0']], f: tipFoot(p) });
    const lbl = i % labelEvery === 0 || i === points.length - 1 ? `<text x="${x + bw / 2}" y="${height - 10}" text-anchor="middle" class="tr-xl">${esc(p.short || p.label)}</text>` : '';
    // Every cap is labelled only when the labels fit side by side; otherwise the latest and the peak are,
    // and the rest live in the tooltip and the table view (never a row of overlapping numbers).
    const fitsAll = Math.max(...totals.map((t) => format(t).length)) * 6.6 < slot * 0.94;
    const peak = totals.indexOf(Math.max(...totals));
    const cap = capLabels && total > 0 && (fitsAll || i === points.length - 1 || i === peak) ? `<text x="${x + bw / 2}" y="${y(total) - 6}" text-anchor="middle" class="tr-vl">${esc(format(total))}</text>` : '';
    const aria = `${p.label}: ${p.parts ? rows.map((r) => `${r[1]} ${r[2]}`).join(', ') : format(total)}`;
    const extra = pointAttr(p);
    return `<g class="tr-mark${extra ? ' is-clickable' : ''}" ${tipJson} ${extra} tabindex="0" role="${extra ? 'button' : 'img'}" aria-label="${esc(aria)}"><rect class="tr-hit" x="${left + slot * i}" y="${top - 8}" width="${slot}" height="${plotH + 8}"/>${segs}${cap}${lbl}</g>`;
  }).join('');
  return `<div class="tr-chart"><svg viewBox="0 0 ${width} ${height}" class="tr-svg" role="group" aria-label="${esc(unitNote || 'Bar chart')}">${grid}${body}</svg></div>`;
}
/** Horizontal bars for a ranked list; one may be highlighted (the rest go muted). Every row is a target. */
function hbars(rows, { format = (v) => String(v), color = C.main, highlight = null, tipFoot = (r) => r.title || '' } = {}) {
  const max = Math.max(...rows.map((r) => r.value), 0) || 1;
  return `<div class="tr-hbars tr-chart">${rows.map((r) => {
    const c = highlight ? (highlight(r) ? C.main : C.muted) : color;
    return `<div class="tr-hbar tr-mark" ${tipAttr({ t: r.label, rows: [[c, r.tipLabel || '', format(r.value)]], f: tipFoot(r) })} tabindex="0" aria-label="${esc(`${r.label}: ${format(r.value)}`)}"><span class="tr-hbar-label">${esc(r.label)}</span><span class="tr-hbar-track"><span style="width:${Math.max(1.5, (r.value / max) * 100)}%;background:${c}"></span></span><span class="tr-hbar-value">${esc(format(r.value))}</span></div>`;
  }).join('')}</div>`;
}
// The numbers behind a chart, one click away (and the screen-reader / no-hover route to every value).
function tableView(head, rows) {
  return `<details class="tr-tv"><summary>Show the numbers</summary><div class="tr-scroll tr-tv-body"><table class="tr-table tr-compact"><thead><tr>${head.map((h, i) => `<th${i ? ' class="r"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
// A card's method notes (<p class="tr-method">) are not printed: they move behind an (i) beside its heading and
// show on hover or keyboard focus (ui/chart-tip.js) — the claim stays one point away, the page stays clean.
const WHY = /<p class="tr-method">([\s\S]*?)<\/p>/g;
const plain = (html) => String(html).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const card = (title, body, { id = '', wide = false, sub = '' } = {}) => {
  const notes = [...String(body).matchAll(WHY)].map((m) => plain(m[1])).filter(Boolean);
  const info = notes.length ? ` <button type="button" class="tr-info" aria-label="${esc(`About this: ${notes.join(' ')}`)}" ${tipAttr({ t: 'How to read this', rows: [], f: notes.join(' ') })}>i</button>` : '';
  return `<section class="tr-card${wide ? ' tr-wide' : ''}"${id ? ` data-tr="${id}"` : ''}><h4 class="tr-h">${esc(title)}${info}</h4>${sub ? `<p class="tr-sub">${sub}</p>` : ''}${String(body).replace(WHY, '')}</section>`;
};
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
  const short = (l) => String(l).replace(/^FY20(\d\d)-(\d\d)$/, 'FY$2').replace(/^BE 20(\d\d)-(\d\d)$/, "BE '$2");
  const lakh = (v) => (v >= 100000 ? `₹${(v / 100000).toFixed(2)}L Cr` : v >= 1000 ? `₹${Math.round(v / 1000)}k Cr` : `₹${Math.round(v)} Cr`);
  const exportFmt = (v) => (v >= 1000 ? `₹${(v / 1000).toFixed(1)}k Cr` : `₹${Math.round(v)} Cr`);
  const full = (v) => `₹${Math.round(v).toLocaleString('en-IN')} crore`;
  const src = (series) => `Source: ${series.source?.name || ''}`.slice(0, 160);
  const noteOf = (series, label) => series.points.find((q) => q.label === label)?.note || '';
  const splitYears = priv.points.map((p) => p.label).filter((l) => dpsu.points.some((q) => q.label === l));
  const shareOf = (l) => share.points.find((q) => q.label === l)?.value;
  return `<div class="tr-section-head"><h3 class="tr-h2">India’s defence market</h3><p class="tr-sub">SIPRI · Ministry of Defence · Tracxn</p></div>
  <div class="tr-grid">
    ${card('India is the 5th-largest military spender (2025)', `${hbars(spend.points.map((p) => ({ label: p.label, value: p.value, title: p.note || '', tipLabel: 'Military spending, 2025' })), { format: (v) => `$${v} Bn`, highlight: (r) => r.label === 'India', tipFoot: (r) => [r.title, 'SIPRI, US$ billion'].filter(Boolean).join(' · ') })}
      <p class="tr-note">${esc(F['india-milex-share-2025']?.text || '')} ${esc(F['world-milex-2025']?.text || '')}</p>${sourceLine(spend.source)}`, { id: 'spend' })}
    ${card('Defence production in India', `${bars({ points: prod.points.map((p) => ({ label: p.label, short: short(p.label), value: p.value, tipLabel: 'Value of defence production' })), format: lakh, unitNote: 'Defence production, ₹ crore', tipTitle: (p) => p.label, tipFoot: (p) => [full(p.value), noteOf(prod, p.label), shareOf(p.label) != null ? `Private share ${shareOf(p.label)}%` : ''].filter(Boolean).join(' · ') })}
      <p class="tr-note">Private companies’ share: ${share.points.map((p) => `${esc(short(p.label))} ${p.value}%`).join(' · ')}. ${esc(F['target-2029']?.text || '')}</p>${sourceLine(prod.source, 'FY26 is the ministry’s rounded “₹1.78 lakh crore”')}`, { id: 'production' })}
    ${card('Who makes it: public sector vs private', `${bars({ points: splitYears.map((l) => ({ label: l, short: short(l), parts: [{ value: dpsu.points.find((q) => q.label === l).value, color: C.second, label: 'DPSUs & other PSUs' }, { value: priv.points.find((q) => q.label === l).value, color: C.main, label: 'Private companies' }] })), format: lakh, unitNote: 'Production split, ₹ crore', tipFoot: (p) => (shareOf(p.label) != null ? `Private share ${shareOf(p.label)}% (as published)` : '') })}
      ${legend([{ label: 'DPSUs & other PSUs', color: C.second }, { label: 'Private companies', color: C.main }])}
      ${tableView(['Year', 'DPSUs & PSUs', 'Private', 'Private share'], splitYears.map((l) => [l, full(dpsu.points.find((q) => q.label === l).value), full(priv.points.find((q) => q.label === l).value), shareOf(l) != null ? `${shareOf(l)}%` : '—']))}
      <p class="tr-method">The ministry publishes the split only from FY20; FY25 and FY26 only as percentages (${share.points.filter((p) => /2024-25|2025-26/.test(p.label)).map((p) => `${esc(short(p.label))} ${p.value}% private`).join(', ')}).</p>${sourceLine(priv.source)}`, { id: 'split' })}
    ${card('Defence exports', `${bars({ points: exp.points.map((p) => ({ label: p.label, short: short(p.label), value: p.value, tipLabel: 'Defence exports' })), format: exportFmt, unitNote: 'Defence exports, ₹ crore', tipFoot: (p) => [full(p.value), noteOf(exp, p.label)].filter(Boolean).join(' · ') })}
      <p class="tr-note">FY26: DPSUs ${esc(String(S['in-defence-exports-dpsu'].points.at(-1).note || ''))}; private ${esc(String(S['in-defence-exports-private'].points.at(-1).note || ''))}.</p>${sourceLine(exp.source)}`, { id: 'exports' })}
    ${card('Still the world’s 2nd-largest arms importer', `${hbars(imp.points.map((p) => ({ label: p.label, value: p.value, title: p.note || '', tipLabel: 'Share of world arms imports' })), { format: (v) => `${v}% of world imports`, highlight: (r) => /india/i.test(r.label) })}
      <p class="tr-note">${esc(F['russia-share-imports']?.text || '')} ${esc(F['domestic-manufacture-65pct']?.text || '')}</p>${sourceLine(imp.source)}`, { id: 'imports' })}
    ${card('Capital budget for the forces (BE)', `${bars({ points: cap.points.map((p) => ({ label: p.label, short: short(p.label), value: p.value, tipLabel: 'Capital outlay, budget estimate' })), format: lakh, unitNote: 'Capital outlay, ₹ crore', tipFoot: (p) => [full(p.value), noteOf(cap, p.label)].filter(Boolean).join(' · ') })}
      <p class="tr-note">${esc(F['contracts-fy25']?.text || '')}</p>${sourceLine(cap.source)}`, { id: 'budget' })}
    ${card('Venture funding into Indian defence-tech (Tracxn)', `${bars({ points: vc.points.map((p) => ({ label: p.label, value: p.value, tipLabel: 'Venture funding' })), format: (v) => `$${Math.round(v)}M`, unitNote: 'Defence-tech VC, US$ million', tipFoot: (p) => [noteOf(vc, p.label), 'Tracxn’s own count'].filter(Boolean).join(' · ') })}
      <p class="tr-note">${esc(F['defencetech-cumulative']?.text || '')}</p><p class="tr-method">Trackers disagree on these totals; this is Tracxn’s own count, not this dashboard’s.</p>${sourceLine(vc.source)}`, { id: 'vc' })}
  </div>`;
}

// A sector theme's market section is DATA: `ctx.charts` lists each card — a column chart, a ranked list or a
// grouped pair — over the published series in its context file, so a new sector needs a context file and no
// code. Every card prints its source, every point's note is on hover, and the numbers are one click away.
const UNIT_FMT = {
  '%': (v) => `${v}%`, 'INR crore': (v) => (v >= 100000 ? `₹${(v / 100000).toFixed(2)}L Cr` : v >= 1000 ? `₹${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k Cr` : `₹${Math.round(v)} Cr`),
  crore: (v) => `${v >= 10 ? Math.round(v * 10) / 10 : v} Cr`, 'USD million': (v) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}B` : `$${Math.round(v)}M`), 'USD billion': (v) => `$${v}B`,
};
const FULL_FMT = { 'INR crore': (v) => `₹${v.toLocaleString('en-IN')} crore`, crore: (v) => `${v.toLocaleString('en-IN')} crore`, 'USD million': (v) => `$${v.toLocaleString('en-US')} million`, 'USD billion': (v) => `$${v} billion`, '%': (v) => `${v}%` };
const shortPeriod = (l) => String(l).replace(/^FY20(\d\d)-(\d\d)$/, 'FY$2').replace(/^([A-Z][a-z]{2}) 20(\d\d)$/, "$1 '$2");
export function sectorMarketSection(ctx, words) {
  if (!ctx?.charts?.length) return '';
  const S = ctx.series, F = ctx.facts || {};
  const facts = (ids) => (ids || []).map((id) => F[id]).filter(Boolean).map((f) => `${link(f.source?.url, f.text, 'tr-link-quiet')}`).join(' ');
  const zero = (f) => (v) => (v === 0 ? '0' : f(v));
  const one = (c) => {
    const list = (c.series || []).map((id) => S[id]).filter((x) => x?.points?.length);
    if (!list.length) return '';
    const main = list[0], fmt = zero(UNIT_FMT[main.unit] || ((v) => String(v))), full = FULL_FMT[main.unit] || fmt;
    const noteOf = (series, label) => series.points.find((p) => p.label === label)?.note || '';
    const colors = [C.main, C.second];
    let chart;
    if (c.type === 'ranked') chart = hbars([...main.points].sort((a, b) => b.value - a.value).map((p) => ({ label: p.label, value: p.value, title: p.note || '', tipLabel: main.title })), { format: fmt, highlight: (r) => /^India\b/.test(r.label) });
    else if (c.type === 'timeline') chart = timeline(list.map((x, i) => ({ label: c.labels?.[i] || x.title, color: colors[i] || C.muted, points: x.points })), { format: fmt, full, unitNote: c.title });
    else if (list.length > 1) chart = groupedBars(list.map((x, i) => ({ label: c.labels?.[i] || x.title, color: colors[i] || C.muted, points: x.points, noteOf: (l) => noteOf(x, l) })), { format: fmt, full, unitNote: c.title });
    else chart = bars({ points: main.points.map((p) => ({ label: p.label, short: shortPeriod(p.label), value: p.value, tipLabel: main.title })), format: fmt, unitNote: main.title, ...(c.wide ? { width: 1100, height: 260 } : {}), tipFoot: (p) => [full(p.value), noteOf(main, p.label)].filter(Boolean).join(' · ') });
    const labels = [...new Set(list.flatMap((x) => x.points.map((p) => p.label)))];
    const table = tableView([c.type === 'ranked' ? 'Country' : 'Period', ...list.map((x, i) => (list.length > 1 ? c.labels?.[i] || x.title : 'Value'))], labels.map((l) => [l, ...list.map((x) => { const p = x.points.find((q) => q.label === l); return p ? full(p.value) : '—'; })]));
    const more = list.slice(1).filter((x) => x.source?.url && x.source.url !== main.source?.url).map((x) => sourceLine(x.source)).join('');
    return card(c.title, `${chart}${list.length > 1 ? legend(list.map((x, i) => ({ label: c.labels?.[i] || x.title, color: colors[i] || C.muted }))) : ''}${c.facts?.length ? `<p class="tr-note">${facts(c.facts)}</p>` : ''}${table}${c.method ? `<p class="tr-method">${esc(c.method)}</p>` : ''}${sourceLine(main.source)}${more}`, { id: `market-${c.id}`, wide: !!c.wide });
  };
  const loose = (ctx.keyFacts || []).map((id) => F[id]).filter(Boolean);
  return `<div class="tr-section-head"><h3 class="tr-h2">${esc(words.marketTitle)}</h3><p class="tr-sub">${esc(words.marketSub)}</p></div>
  <div class="tr-grid">${ctx.charts.map(one).join('')}${loose.length ? card('Policy and scale, in one line each', `<ul class="tr-facts">${loose.map((f) => `<li>${esc(f.text)} ${link(f.source?.url, f.source?.short || 'source', 'tr-link-quiet')}</li>`).join('')}</ul>`, { id: 'market-facts', wide: true }) : ''}</div>`;
}
/** Running totals printed on uneven dates ("Dec 2020", "Jul 2023"): lines placed by real date, never as equal steps. */
function timeline(groups, { format, full, unitNote, width = 520, height = 220 }) {
  const at = (l) => { const t = Date.parse(`15 ${l} UTC`); return Number.isFinite(t) ? t : null; };
  const pts = groups.map((g) => g.points.map((p) => ({ ...p, t: at(p.label) })).filter((p) => p.t != null).sort((a, b) => a.t - b.t));
  const times = pts.flat().map((p) => p.t); if (!times.length) return '';
  const t0 = Math.min(...times), t1 = Math.max(...times), { top: max, ticks } = niceTicks(Math.max(...pts.flat().map((p) => p.value)));
  const left = 58, right = 62, bottom = 30, top = 22, plotH = height - bottom - top, x = (t) => left + ((t - t0) / Math.max(t1 - t0, 1)) * (width - left - right), y = (v) => top + plotH - (v / max) * plotH;
  const grid = ticks.map((t) => `<line x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}" class="tr-gl${t === 0 ? ' is-base' : ''}"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end" class="tr-ax">${esc(format(t))}</text>`).join('');
  const years = []; for (let yr = new Date(t0).getUTCFullYear() + 1; Date.UTC(yr, 0, 1) <= t1; yr++) years.push(yr);
  const axis = years.map((yr) => `<line x1="${x(Date.UTC(yr, 0, 1))}" x2="${x(Date.UTC(yr, 0, 1))}" y1="${y(0)}" y2="${y(0) + 5}" class="tr-gl is-base"/><text x="${x(Date.UTC(yr, 0, 1))}" y="${height - 10}" text-anchor="middle" class="tr-xl">${yr}</text>`).join('');
  const lines = groups.map((g, k) => `<path d="${pts[k].map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" fill="none" style="stroke:${g.color};stroke-width:2;stroke-linejoin:round"/>`).join('');
  const marks = [...new Set(times)].sort((a, b) => a - b).map((t) => {
    const here = groups.map((g, k) => ({ g, p: pts[k].find((q) => q.t === t) })).filter((h) => h.p);
    const rows = here.map((h) => [h.g.color, h.g.label, full(h.p.value)]), label = here[0].p.label;
    return `<g class="tr-mark" ${tipAttr({ t: label, rows, f: here.map((h) => h.p.note).filter(Boolean).join(' · ') })} tabindex="0" role="img" aria-label="${esc(`${label}: ${rows.map((r) => `${r[1]} ${r[2]}`).join(', ')}`)}"><rect class="tr-hit" x="${x(t) - 9}" y="${top - 8}" width="18" height="${plotH + 8}"/>${here.map((h) => `<circle cx="${x(t).toFixed(1)}" cy="${y(h.p.value).toFixed(1)}" r="4" style="fill:${h.g.color}" class="tr-tl-dot"/>`).join('')}</g>`;
  }).join('');
  // The newest total is printed beside each line's end; two ends too close together print one above the other.
  const ends = groups.map((g, k) => ({ v: pts[k].at(-1), y: y(pts[k].at(-1).value) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
  const labels = ends.map((e) => `<text x="${x(e.v.t) + 9}" y="${(e.y + 4).toFixed(1)}" class="tr-vl">${esc(format(e.v.value))}</text>`).join('');
  return `<div class="tr-chart"><svg viewBox="0 0 ${width} ${height}" class="tr-svg" role="group" aria-label="${esc(unitNote)}">${grid}${axis}${lines}${marks}${labels}</svg></div>`;
}
/** Two series side by side for each period (exports vs imports): never stacked, because they do not add up. */
function groupedBars(groups, { format, full, unitNote, width = 520, height = 220 }) {
  const labels = [...new Set(groups.flatMap((g) => g.points.map((p) => p.label)))].sort((a, b) => String(a).localeCompare(String(b)));
  const val = (g, l) => g.points.find((p) => p.label === l)?.value ?? null;
  const { top: max, ticks } = niceTicks(Math.max(...groups.flatMap((g) => g.points.map((p) => p.value)), 0));
  const left = 58, right = 10, bottom = 30, top = 22, plotH = height - bottom - top, slot = (width - left - right) / Math.max(labels.length, 1);
  const bw = Math.max(5, Math.min(20, (slot * 0.7) / groups.length)), y = (v) => top + plotH - (v / max) * plotH;
  const grid = ticks.map((t) => `<line x1="${left}" x2="${width - right}" y1="${y(t)}" y2="${y(t)}" class="tr-gl${t === 0 ? ' is-base' : ''}"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end" class="tr-ax">${esc(format(t))}</text>`).join('');
  const body = labels.map((l, i) => {
    const x0 = left + slot * i + (slot - (bw * groups.length + 2 * (groups.length - 1))) / 2;
    const rects = groups.map((g, k) => { const v = val(g, l); if (v == null) return ''; const h = Math.max(0.8, y(0) - y(v)), x = x0 + k * (bw + 2), r = Math.min(3, bw / 2, h);
      return `<path d="M${x},${y(0)} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + bw - r} Q${x + bw},${y(v)} ${x + bw},${y(v) + r} V${y(0)} Z" style="fill:${g.color}"/>`; }).join('');
    const rows = groups.map((g) => [g.color, g.label, val(g, l) == null ? 'Not published' : full(val(g, l))]);
    return `<g class="tr-mark" ${tipAttr({ t: l, rows, f: groups.map((g) => g.noteOf(l)).filter(Boolean).join(' · ') })} tabindex="0" role="img" aria-label="${esc(`${l}: ${rows.map((r) => `${r[1]} ${r[2]}`).join(', ')}`)}"><rect class="tr-hit" x="${left + slot * i}" y="${top - 8}" width="${slot}" height="${plotH + 8}"/>${rects}<text x="${left + slot * (i + 0.5)}" y="${height - 10}" text-anchor="middle" class="tr-xl">${esc(shortPeriod(l))}</text></g>`;
  }).join('');
  return `<div class="tr-chart"><svg viewBox="0 0 ${width} ${height}" class="tr-svg" role="group" aria-label="${esc(unitNote)}">${grid}${body}</svg></div>`;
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
    { label: 'Listed companies', value: String(r.industry.companies), sub: r.sector ? theme.report?.listedTile || 'by exchange industry' : r.general ? `by name or exchange industry · ${r.mentions.length} more mention it in filings` : `${r.industry.prime} defence businesses · ${r.industry.b2b2g} supply them · ${r.industry.direct} sell to government` },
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
  const yearOfLabel = (label) => r.byYear.find((y) => y.year === label) || {};
  const footOf = (label) => { const y = yearOfLabel(label); return measure === 'usd' ? `${y.usdRounds || 0} dollar rounds${y.inrRounds ? ` · ${y.inrRounds} rupee round${y.inrRounds === 1 ? '' : 's'} (${inr(y.inrCr)}) not converted` : ''}${y.noAmount ? ` · ${y.noAmount} with no amount` : ''}` : `${y.companies || 0} companies raised in ${label}${y.noAmount ? ` · ${y.noAmount} round${y.noAmount === 1 ? '' : 's'} with no amount stated` : ''}`; };
  const note = measure === 'usd'
    ? `Dollar view adds only rounds reported in US dollars (${r.totals.usdRounds} of ${r.totals.rounds}); ${r.totals.inrRounds} rupee round${r.totals.inrRounds === 1 ? '' : 's'} (${inr(r.totals.inrCr)}) and ${r.totals.noAmount} with no amount are counted in the number view, never converted.`
    : `Every captured round, by the year of its own date and the stage its report printed. “Stage not stated” is a round whose report gave no stage.`;
  const seg = (m, label) => `<button type="button" data-tr-measure="${m}" aria-pressed="${measure === m}" class="tr-seg${measure === m ? ' is-on' : ''}">${label}</button>`;
  return card('Funding by year, by stage', `<div class="tr-toolbar">${seg('count', 'Number of rounds')}${seg('usd', 'Amount (US$)')}</div>
    ${bars({ points, format: fmt, width: 1100, height: 300, unitNote: 'Funding rounds by year and stage', tipTitle: (p) => `${p.label} · ${measure === 'usd' ? 'US$ raised' : 'rounds'} by stage`, tipFoot: (p) => `${footOf(p.label)} · click to see the deals`, pointAttr: (p) => (yearOfLabel(p.label).rounds ? `data-tr-year="${esc(p.label)}"` : '') })}${legend(STAGE_ITEMS)}
    <div class="tr-years" data-tr="deal-years"><span class="tr-muted">See the deals:</span>${r.byYear.filter((y) => y.rounds).map((y) => `<button type="button" class="tr-seg" data-tr-year="${esc(y.year)}">${esc(y.year)} <span class="tr-muted">(${y.rounds})</span></button>`).join('')}${r.totals.rounds ? `<button type="button" class="tr-seg" data-tr-year="all">All years <span class="tr-muted">(${r.totals.rounds})</span></button>` : ''}</div>
    ${r.general && r.records ? `<p class="tr-note">${esc(r.records)}</p>` : ''}
    ${tableView(['Year', ...STAGES.map((s) => s.label), 'Total'], r.byYear.map((y) => { const vals = STAGES.map((s) => (measure === 'usd' ? y.usd[s.id] : y.count[s.id]) || 0); return [y.year, ...vals.map((v) => (v ? fmt(v) : '–')), fmt(vals.reduce((a, b) => a + b, 0))]; }))}
    <p class="tr-method">${esc(note)}</p>`, { id: 'by-year', wide: true });
}
/** G4: the deals behind a year's total, as one simple table (company, business, round, amount, investors, source). */
export function dealsTableHtml(theme, rows, { year = null } = {}) {
  const head = year ? `${theme.label} · funding rounds in ${year}` : `${theme.label} · every funding round captured`;
  const companies = new Set(rows.map((x) => x.company)).size;
  const usdTotal = rows.reduce((a, x) => a + (x.currency === 'USD' && x.amountValue != null ? x.amountValue : 0), 0);
  const inrTotal = rows.reduce((a, x) => a + (x.currency === 'INR' && x.amountValue != null ? x.amountValue : 0), 0);
  const noAmount = rows.filter((x) => x.amountValue == null).length;
  const sums = [usdTotal ? `${usd(usdTotal)} in dollar rounds` : '', inrTotal ? `${inr(inrTotal)} in rupee rounds (not converted)` : '', noAmount ? `${noAmount} with no amount stated` : ''].filter(Boolean).join(' · ');
  const body = rows.map((x) => `<tr><td class="tr-nowrap">${esc(day(x.date))}</td><td><button type="button" class="tr-link tr-strong" data-tr-company="${esc(x.company)}">${esc(x.company)}</button></td>
    <td class="tr-muted tr-business">${x.business ? esc(String(x.business).slice(0, 160)) + (String(x.business).length > 160 ? '…' : '') : '<span title="No description of the company was captured">Not described yet</span>'}</td>
    <td class="tr-nowrap"><i class="tr-dot" style="background:${STAGE_COLOR[x.stage] || STAGE_COLOR.unspecified}"></i>${esc(x.round && x.round !== '–' ? x.round : stageLabel(x.stage))}</td>
    <td class="r tr-strong tr-nowrap">${esc(x.amount || 'Not disclosed')}</td><td>${x.investors ? investorCell(x.investors, 70) : '<span class="tr-muted">Not named</span>'}</td><td>${link(x.url, x.publisher || 'source')}</td></tr>`).join('');
  return `<div class="tr tr-deals-modal p-5" data-tr-deals>
    <h2 class="tr-h2">${esc(head)}</h2>
    <p class="tr-sub">${rows.length} round${rows.length === 1 ? '' : 's'} · ${companies} compan${companies === 1 ? 'y' : 'ies'}${sums ? ` · ${esc(sums)}` : ''}</p>
    <div class="tr-scroll mt-3"><table class="tr-table tr-compact"><thead><tr><th>Date</th><th>Company</th><th>Business</th><th>Round</th><th class="r">Amount raised</th><th>Investors</th><th>Source</th></tr></thead><tbody>${body || '<tr><td colspan="7" class="tr-muted">No funding round captured for this year.</td></tr>'}</tbody></table></div>
    <div class="mt-3 flex justify-end gap-2"><button type="button" data-tr-deals-export class="tr-seg">Download as Excel</button><button type="button" data-modal-close class="tr-seg is-on">Close</button></div>
  </div>`;
}
function biggest(r, open) {
  const tile = (x) => `<button type="button" class="tr-deal" data-tr-company="${esc(x.company)}"><span class="tr-deal-amount">${esc(x.amount || '—')}</span><span class="tr-deal-name">${esc(x.company)}</span><span class="tr-deal-meta">${esc(x.round && x.round !== '–' ? x.round : stageLabel(x.stage))} · ${esc(day(x.date))}</span>${x.investors && x.investors.trim() !== '–' ? `<span class="tr-deal-inv">${investorCell(x.investors, 80)}</span>` : r.sector ? '<span class="tr-deal-inv">Investors not named</span>' : ''}</button>`;
  return card('Biggest rounds', `<p class="tr-mini-h">In US dollars</p><div class="tr-deals">${r.biggestUsd.map(tile).join('') || '<p class="tr-note">None captured.</p>'}</div>
    ${r.biggestInr.length ? `<p class="tr-mini-h">In rupees (not converted)</p><div class="tr-deals">${r.biggestInr.map(tile).join('')}</div>` : ''}`, { id: 'biggest', wide: true });
}
function valuations(r, open) {
  const rows = r.valuations.filter((v) => v.rounds);
  const items = r.valuations.flatMap((v) => v.items.map((x) => ({ ...x, stage: v.label, stageId: v.stage }))).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const none = (cur) => `<span class="tr-muted" title="No valuation in ${cur} stated for this stage">none</span>`;
  const BASIS = { headline: ['Funding headline', 'The round’s own headline states it'], press: ['Press report', 'A press report found by the desk’s web research states it'], database: ['Database estimate', 'Inc42’s company database — an estimate, and said to be one'] };
  const listRows = items.map((x) => `<tr><td class="tr-nowrap">${esc(day(x.date))}</td><td><button type="button" class="tr-link tr-strong" data-tr-company="${esc(x.company)}">${esc(x.company)}</button></td><td class="r tr-strong tr-nowrap">${esc(rupee(x.text))}</td><td class="tr-nowrap"><i class="tr-dot" style="background:${STAGE_COLOR[x.stageId] || STAGE_COLOR.unknown}"></i>${esc(x.stage)}</td><td><span class="tr-basis tr-basis-${esc(x.from)}" title="${esc(BASIS[x.from]?.[1] || '')}">${esc(BASIS[x.from]?.[0] || x.from)}</span></td><td>${link(x.url, x.publisher || 'source')}</td></tr>`);
  return card('Median valuation by stage', `<table class="tr-table"><thead><tr><th>Stage</th><th class="r">Rounds</th><th class="r">Valuation stated</th><th class="r">Median (US$)</th><th class="r">Median (₹)</th></tr></thead><tbody>
    ${rows.map((v) => `<tr><td><i class="tr-dot" style="background:${STAGE_COLOR[v.stage]}"></i>${esc(v.label)}</td><td class="r">${v.rounds}</td><td class="r">${v.stated}</td><td class="r">${v.medianUsdMn != null ? usd(v.medianUsdMn) : none('US dollars')}</td><td class="r">${v.medianInrCr != null ? inr(v.medianInrCr) : none('rupees')}</td></tr>`).join('')}
    </tbody></table>${items.length ? `<p class="tr-mini-h">The valuations counted (${items.length})</p><table class="tr-table tr-compact" data-tr-list="valuations"><thead><tr><th>Date</th><th>Company</th><th class="r">Valuation</th><th>Stage</th><th>Basis</th><th>Source</th></tr></thead><tbody>${moreRows('valuations', listRows, { show: 5, open, cols: 6 })}</tbody></table>` : ''}
    <p class="tr-method">${items.length ? 'Only a valuation a source states is counted: the round’s own headline, a press report found by the desk’s web research, or Inc42’s company database (an estimate, and said to be one). Dollars and rupees are never converted, so each currency has its own median.' : 'None of the captured funding reports states a valuation, so no median is shown. Private Indian companies rarely publish one; a dash is an unknown, not a zero.'}</p>`, { id: 'valuation', wide: true });
}
// Cities on a plot placed by each city's latitude and longitude. No country outline is drawn: a rough border
// would be a wrong map, and the dots alone show where the companies are.
function mapCard(r, stageFilter, ai) {
  const W = 360, H = 400, lon0 = 67.5, lon1 = 97.5, lat0 = 6.5, lat1 = 36;
  const px = (lon) => 20 + ((lon - lon0) / (lon1 - lon0)) * (W - 40), py = (lat) => 14 + ((lat1 - lat) / (lat1 - lat0)) * (H - 28);
  const shown = r.topCities.map((c) => ({ ...c, companies: c.companies.filter((x) => stageFilter === 'all' || x.stage === stageFilter) })).filter((c) => c.companies.length);
  const max = Math.max(...shown.map((c) => c.companies.length), 1);
  // Labels never overlap: biggest cities first, each tries right, left, above and below its dot and is
  // left off (the dot keeps its tooltip, the bar list names it) when every spot is taken.
  const placedBoxes = [];
  const fits = (b) => b.x >= 2 && b.x + b.w <= W - 2 && b.y >= 2 && b.y + b.h <= H - 2 && !placedBoxes.some((o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h);
  const circles = shown.map((c) => ({ c, x: px(c.city.lon), y: py(c.city.lat), rr: 6 + 14 * Math.sqrt(c.companies.length / max) }));
  for (const d of circles) placedBoxes.push({ x: d.x - d.rr, y: d.y - d.rr, w: 2 * d.rr, h: 2 * d.rr });
  const labels = new Map();
  for (const d of [...circles].sort((a, b) => b.c.companies.length - a.c.companies.length)) {
    const text = `${d.c.city.name} ${d.c.companies.length}`, w = text.length * 6.2, h = 13;
    const spots = [{ x: d.x + d.rr + 3, y: d.y - h / 2 }, { x: d.x - d.rr - 3 - w, y: d.y - h / 2 }, { x: d.x - w / 2, y: d.y - d.rr - h - 1 }, { x: d.x - w / 2, y: d.y + d.rr + 1 }];
    const own = placedBoxes.findIndex((o) => o.x === d.x - d.rr && o.y === d.y - d.rr);
    const mine = placedBoxes.splice(own, 1)[0];
    const spot = spots.find((b) => fits({ ...b, w, h }));
    placedBoxes.push(mine);
    if (spot) { placedBoxes.push({ ...spot, w, h }); labels.set(d.c.city.name, { x: spot.x, y: spot.y + h - 3, text }); }
  }
  const dots = circles.map(({ c, x, y, rr }) => {
    const l = labels.get(c.city.name), names = c.companies.map((z) => z.name);
    const rows = names.slice(0, 8).map((n) => [null, n, '']);
    const tip = tipAttr({ t: `${c.city.name} · ${names.length} compan${names.length === 1 ? 'y' : 'ies'}`, rows, f: names.length > 8 ? `+${names.length - 8} more — every company is in the table below` : 'Click a name in the table below for its profile' });
    return `<g class="tr-mark tr-city" data-tr-city="${esc(c.city.name)}" ${tip} tabindex="0" role="img" aria-label="${esc(`${c.city.name}: ${names.join(', ')}`)}"><circle class="tr-hit" cx="${x}" cy="${y}" r="${Math.max(rr + 4, 13)}"/><circle class="tr-dot-c" cx="${x}" cy="${y}" r="${rr}"/>${l ? `<text x="${l.x}" y="${l.y}" class="tr-map-l">${esc(l.text)}</text>` : ''}</g>`;
  }).join('');
  const chip = (id, label) => `<button type="button" data-tr-stage="${id}" aria-pressed="${stageFilter === id}" class="tr-seg${stageFilter === id ? ' is-on' : ''}">${esc(label)}</button>`;
  const placed = r.companies.length - r.unplaced.length;
  const by = (from) => r.companies.filter((c) => c.city?.city && c.city.from === from).length;
  const fromHead = by('headline'), fromWeb = by('research'), fromAi = by('ai');
  const missing = r.unplaced.length;
  // Only a company nobody has asked the AI about yet can be looked up; one already read and naming no
  // Indian city is not asked again (the button used to count those and then do nothing).
  const disputed = r.unplaced.filter((c) => c.city?.note).length, abroad = r.unplaced.filter((c) => c.city?.abroad).length;
  const unread = Number.isFinite(ai.unread) ? ai.unread : missing - disputed - abroad;
  const busy = ai.running;
  const sources = [fromHead && `${fromHead} from a funding headline`, fromWeb && `${fromWeb} from cited web research`, fromAi && `${fromAi} from the AI reading of the company (saved, with its sources)`].filter(Boolean).join(', ');
  return card('Where the companies are', `<div class="tr-toolbar">${chip('all', 'All stages')}${STAGES.filter((s) => r.companies.some((c) => c.stage === s.id)).map((s) => chip(s.id, s.label)).join('')}</div>
    <div class="tr-map-wrap"><div class="tr-chart"><svg viewBox="0 0 ${W} ${H}" class="tr-map" role="group" aria-label="Private companies by city"><rect x="0" y="0" width="${W}" height="${H}" rx="14" class="tr-map-bg"/>${dots || `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="tr-ax">No city known yet</text>`}</svg></div>
    <div class="tr-map-side"><p class="tr-mini-h">Top cities</p>${hbars(shown.slice(0, 10).map((c) => ({ label: c.city.name, value: c.companies.length, tipLabel: 'Private companies', title: `${c.companies.slice(0, 8).map((x) => x.name).join(', ')}${c.companies.length > 8 ? ` +${c.companies.length - 8} more` : ''}` })), { format: (v) => `${v} compan${v === 1 ? 'y' : 'ies'}` }) || ''}
      <p class="tr-note">${placed} of ${r.companies.length} placed${!missing ? '' : r.sector ? ` · ${[abroad && `${abroad} based abroad`, disputed && `${disputed} where the sources give different cities`, missing - abroad - disputed > 0 && `${missing - abroad - disputed} with no city found`].filter(Boolean).join(' · ')}` : ` · ${missing} not placed`}</p>
      <p class="tr-method">${sources ? `Cities: ${sources}.` : ''}${missing ? ` Not placed: ${[disputed && `${disputed} where the sources disagree on the city`, unread && `${unread} not looked up yet`, missing - disputed - abroad - unread > 0 && `${missing - disputed - abroad - unread} whose funding reports, the pages checked and the AI reading name no Indian city`].filter(Boolean).join('; ')}.` : ''}</p>
      ${unread && ai.available ? `<button type="button" data-tr-ai-fill class="tr-ai-btn" ${busy ? 'disabled' : ''}>${busy ? `Reading… ${esc(ai.progress || '')}` : `Look up the ${unread} not read yet with AI`}</button>` : ''}
      ${ai.message ? `<p class="tr-note">${esc(ai.message)}</p>` : ''}</div></div>
    <p class="tr-method">Dots are placed by each city’s own latitude and longitude; no border is drawn.</p>`, { id: 'map', wide: true });
}
function segmentsCard(r) {
  if (r.general && !r.segments.some((s) => s.id)) return '';
  const lists = r.segmentList || SEGMENTS;
  return card('Segments', `<table class="tr-table"><thead><tr><th>Segment</th><th class="r">Companies</th><th class="r">Rounds</th><th class="r">Raised (US$)</th><th>Examples</th></tr></thead><tbody>
    ${r.segments.map((s) => `<tr><td>${esc(s.label)}</td><td class="r">${s.companies}</td><td class="r">${s.rounds}</td><td class="r">${s.usdRounds ? usd(s.usdMn) : '—'}${s.inrCr ? ` <span class="tr-muted">+ ${inr(s.inrCr)}</span>` : ''}</td><td class="tr-muted">${s.names.slice(0, 4).map((n) => `<button type="button" class="tr-link" data-tr-company="${esc(n)}">${esc(n)}</button>`).join(', ')}${s.names.length > 4 ? ` +${s.names.length - 4}` : ''}</td></tr>`).join('')}
    </tbody></table><p class="tr-method">${r.sector ? 'A company’s segment is the one the desk’s cited research of it gives, else the sub-sector its funding report printed, else the first word list its own description matches.' : r.general ? 'A company’s segment is the subsector its own funding reports file it under, as the source printed it.' : `A company’s segment is the first of ${lists.length} word lists its own name, its description (its own site, or the cited web research) or its funding headlines match — a word, not a verified business line.`}</p>`, { id: 'segments', wide: true });
}
function investorsCard(r) {
  return card('Investors', `<div class="tr-two"><div><p class="tr-mini-h">Unique investors a year</p>${bars({ points: r.investorsByYear.map((y) => ({ label: y.year, value: y.unique, tipLabel: 'Unique investors' })), width: 360, height: 190, format: (v) => String(Math.round(v)), unitNote: 'Unique investors per year', tipFoot: () => 'Each investor counted once a year, as the reports name them' })}</div>
    <div><p class="tr-mini-h">Most active (rounds)</p>${hbars(r.topInvestors.slice(0, 10).map((i) => ({ label: i.name, value: i.rounds, tipLabel: 'Rounds', title: `Backed ${i.companies.slice(0, 6).join(', ')}${i.companies.length > 6 ? ` +${i.companies.length - 6} more` : ''}${i.latest ? ` · latest ${day(i.latest)}` : ''}` })), { format: (v) => `${v} round${v === 1 ? '' : 's'}` })}</div></div>
    <p class="tr-method">${r.investorCount} investors named across the captured rounds, as each report printed them.</p>`, { id: 'investors', wide: true });
}
// Exits: listings and acquisitions of Indian defence & aerospace companies that were privately held, from the
// desk's cited web research (data/defence-india-exits.js — every row links to the page that states it),
// plus any acquisition or merger the funding captures report. A minority stake, a funding round or a joint
// venture is not an exit. A company in this theme carries a pill.
const EXIT_KIND = { ipo: 'IPO', acquisition: 'Acquired', majority: 'Majority stake', merger: 'Merger' };
function exitsCard(r, open = new Set(), research = null, d = null, words = {}) {
  const key = (n) => String(n || '').toLowerCase().replace(/\b(?:private|pvt|limited|ltd|india)\b|[^a-z0-9]/g, '');
  const inTheme = new Set([...(d?.private || []), ...(d?.public || [])].map((p) => key(p.name)));
  const rows = [
    ...(research?.exits || []),
    ...r.exits.filter((x) => !(research?.exits || []).some((y) => key(y.company) === key(x.company))).map((x) => ({ date: x.date, company: x.company, kind: x.kind === 'merger' ? 'merger' : 'acquisition', counterparty: x.acquirer || null, size: x.amount || null, what: null, url: x.url, publisher: x.publisher || 'Funding capture', quote: x.title || '' })),
  ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const ipos = rows.filter((x) => x.kind === 'ipo'), deals = rows.length - ipos.length;
  const fundsOut = rows.filter((x) => x.sold?.names?.length).length;
  const agreed = rows.filter((x) => x.kind !== 'ipo' && x.status === 'announced').length;
  const since = rows.map((x) => String(x.date || '').slice(0, 4)).filter(Boolean).sort()[0];
  const cr = (v) => rupee(String(v || '—')).replace(/ crore\b/g, ' Cr');
  // Who sold: the funds an offer document or a deal report names; otherwise what the source says instead.
  const soldCell = (x) => {
    if (x.sold?.names?.length) {
      const names = x.sold.names, shown = names.slice(0, 2).map(esc).join('<br>');
      const more = names.length > 2 ? `<br><span class="tr-muted" title="${esc(names.slice(2).join(' · '))}">+${names.length - 2} more</span>` : '';
      const src = x.sold.url ? ` <a href="${esc(safeUrl(x.sold.url) || '#')}" target="_blank" rel="noopener noreferrer" class="tr-link-quiet" title="${esc(x.sold.quote || '')}">source</a>` : '';
      return `${shown}${more}${src}${x.sold.note ? `<span class="tr-about">${esc(x.sold.note)}</span>` : ''}`;
    }
    return `<span class="tr-muted">${esc(x.soldNote || 'Not stated')}</span>`;
  };
  // Under the kind: the stake bought, and whether a page says the deal is done (a listing is done by definition).
  const statusLine = (x) => {
    const bits = [];
    if (x.stake) bits.push(esc(x.stake));
    if (x.kind === 'ipo') bits.push('listed');
    else if (x.status === 'completed') bits.push(x.completed ? `completed ${esc(day(x.completed))}` : 'completed');
    else if (x.status === 'announced') bits.push('<span title="Signed or approved; no page read says it has closed">agreed</span>');
    return bits.length ? `<span class="tr-about">${bits.join(' · ')}</span>` : '';
  };
  const partly = words.exitsOf
    ? ' <span class="tr-pill is-muted" title="The sector is one of its businesses, not all of it">Partly in the sector</span>'
    : ' <span class="tr-pill is-muted" title="A diversified supplier: defence and aerospace are some of its markets, not all">Partly defence</span>';
  const tr = rows.map((x) => `<tr><td class="tr-nowrap">${esc(day(x.date))}</td><td><span class="tr-strong">${esc(x.company)}</span>${inTheme.has(key(x.company)) ? ' <span class="tr-pill">In this theme</span>' : ''}${x.fit === 'partly' ? partly : ''}${x.what ? `<span class="tr-about">${esc(x.what)}</span>` : ''}</td><td class="tr-nowrap"><span class="tr-exit tr-exit-${esc(x.kind)}">${esc(EXIT_KIND[x.kind] || x.kind)}</span>${statusLine(x)}</td><td>${esc(x.counterparty || '—')}</td><td class="tr-sold">${soldCell(x)}</td><td class="r tr-size">${x.size && x.size !== 'Not disclosed' ? esc(cr(x.size)) : '<span class="tr-muted">Not disclosed</span>'}</td><td>${x.url ? `<a href="${esc(safeUrl(x.url) || '#')}" target="_blank" rel="noopener noreferrer" class="tr-link" title="${esc(x.quote || '')}">${esc(x.publisher || 'source')}</a>` : ''}${x.done?.url ? `<span class="tr-about"><a href="${esc(safeUrl(x.done.url) || '#')}" target="_blank" rel="noopener noreferrer" class="tr-link-quiet" title="${esc(x.done.quote || '')}">completion · ${esc(x.done.publisher || 'source')}</a></span>` : ''}</td></tr>`);
  const filed = (research?.filed || []).filter((x) => x.url);
  return card('Exits', rows.length
    ? `<p class="tr-big-note"><b>${ipos.length}</b> listing${ipos.length === 1 ? '' : 's'} and <b>${deals}</b> acquisition${deals === 1 ? '' : 's'} of privately held ${words.exitsOf ? esc(words.exitsOf) : r.general ? 'companies in this theme' : 'Indian defence & aerospace companies'}${since ? ` since ${since}` : ''}${fundsOut ? `; in <b>${fundsOut}</b> of them a fund or investment firm is named as selling` : ''}.${agreed ? ` ${agreed} acquisition${agreed === 1 ? ' is' : 's are'} agreed but not yet confirmed complete.` : ''}</p>
      <table class="tr-table tr-compact" data-tr-list="exits"><thead><tr><th>Date</th><th>Company</th><th>Exit</th><th>Market / buyer</th><th>Investors who sold</th><th class="r">Size</th><th>Source</th></tr></thead><tbody>${moreRows('exits', tr, { show: 8, open, cols: 7 })}</tbody></table>
      ${filed.length ? `<p class="tr-mini-h">Filed to list, not listed yet (${filed.length})</p><p class="tr-note">${filed.map((x) => `<a href="${esc(safeUrl(x.url) || '#')}" target="_blank" rel="noopener noreferrer" class="tr-link" title="${esc(x.quote || '')}">${esc(x.company)}</a> <span class="tr-muted">(filed ${esc(day(x.date))}${x.label && x.label !== 'filed' ? ` · ${esc(x.label)}` : ''})</span>`).join(' · ')}</p>` : ''}
      <p class="tr-method">${research ? `From the desk’s web research (${esc(day(research?.asOf))}); every row links` : 'From the funding captures; every row links'} to the page that states it — hover the source for its words. A listing counts when a privately held company lists on NSE or BSE (main board or SME); an acquisition counts when control changes hands. Minority stakes, funding rounds and joint ventures are not exits, and government companies listed by sale of the government’s shares are left out. Size is the whole offer for a listing (new shares and shares sold) and the stated price for an acquisition. “Investors who sold” names only funds and investment firms an offer document or deal report names — never the founders.</p>`
    : `<p class="tr-big-note">No acquisition, merger or listing of a private company in this theme is in the captures.</p><p class="tr-method">The captures report announced deals from Inc42 and the funding news; an exit nobody reported is not here.</p>`, { id: 'exits', wide: true });
}
// The city with where it came from: a funding headline or a cited web page links to its source; the AI
// reading is tagged AI. A company placed by none says so in words rather than a bare dash.
function cityCell(c) {
  const k = c.city;
  if (k?.abroad) return `${link(k.url, k.abroad, 'tr-link')} <span class="tr-ai-tag tr-web-tag" title="${esc(k.title || 'Based outside India, so not on the India map')}">abroad</span>`;
  if (!k?.city) return k?.note ? `<span class="tr-muted tr-why" title="${esc(k.note)}">Sources differ</span>` : `<span class="tr-muted" title="${esc(k?.text ? `The AI reading names "${k.text}", not an Indian city` : 'No funding report, cited page or AI reading names its city')}">Not stated</span>`;
  const name = esc(k.city.name);
  if (k.from === 'ai') return `${name} <span class="tr-ai-tag" title="From the saved AI reading of the company: ${esc(k.text || '')}">AI</span>`;
  const why = k.from === 'research' ? `From ${k.publisher || 'a cited web page'}: ${k.title || ''}` : `From the funding headline: ${k.title || ''}`;
  return k.url ? `<a href="${esc(k.url)}" target="_blank" rel="noopener noreferrer" class="tr-link" title="${esc(why)}">${name}</a>${k.from === 'research' ? ' <span class="tr-ai-tag tr-web-tag" title="' + esc(why) + '">web</span>' : ''}` : `<span title="${esc(why)}">${name}</span>`;
}
// G5: the small control that takes a wrongly matched company out of the theme (for the whole desk).
const removeBtn = (kind, key, name, on) => (on && key ? `<button type="button" class="tr-remove" data-tr-remove="${esc(`${kind}:${key}`)}" data-tr-remove-name="${esc(name || '')}" title="Not in this theme? Take it out for everyone — it can be put back">Remove</button>` : '');
function removedCard(removed, on) {
  if (!removed?.length) return '';
  return card(`Removed from this theme (${removed.length})`, `<ul class="tr-removed">${removed.map((x) => `<li><span class="tr-strong">${esc(x.name)}</span><span class="tr-muted"> · ${x.key.startsWith('private:') ? 'private' : 'listed'}${x.by ? ` · by ${esc(x.by)}` : ''}${x.at ? ` · ${esc(day(x.at.slice(0, 10)))}` : ''}</span>${on ? ` <button type="button" class="tr-link" data-tr-restore="${esc(x.key)}" data-tr-restore-name="${esc(x.name)}">Restore</button>` : ''}</li>`).join('')}</ul>
    <p class="tr-method">Taken out by the desk, for everyone: left out of every count, chart and table in this report and in the theme’s updates. ${on ? 'Restore puts one back.' : ''} Nothing captured is deleted.</p>`, { id: 'removed', wide: true });
}
function companiesCard(r, removable = false, words = {}) {
  const segLabel = (id) => (r.segmentList || SEGMENTS).find((s) => s.id === id)?.label || id;
  const rows = [...r.companies].sort((a, b) => String(b.latest?.date || '').localeCompare(String(a.latest?.date || '')) || a.name.localeCompare(b.name));
  return card('Private companies', `<div class="tr-scroll"><table class="tr-table"><thead><tr><th>Company</th><th>City</th><th>Stage</th><th class="r">Latest round</th><th>Date</th><th>Segment</th><th>Investors</th></tr></thead><tbody>
    ${rows.map((c) => `<tr><td><button type="button" class="tr-link tr-strong" data-tr-company="${esc(c.name)}">${esc(c.name)}</button>${c.family ? ' <span class="tr-pill">Family holding</span>' : ''}${removeBtn('private', c.key, c.name, removable)}${c.about ? `<span class="tr-about">${esc(String(c.about).slice(0, 140))}${String(c.about).length > 140 ? '…' : ''}</span>` : ''}</td>
      <td>${cityCell(c)}</td>
      <td><i class="tr-dot" style="background:${STAGE_COLOR[c.stage]}"></i>${esc(stageLabel(c.stage))}</td><td class="r">${esc(c.latest?.amount || 'Not disclosed')}</td><td>${esc(day(c.latest?.date))}</td>
      <td>${c.segment ? esc(segLabel(c.segment)) : '<span class="tr-muted" title="Its name, description and funding headlines match none of the segment word lists">Not stated</span>'}${c.fit ? ` <span class="tr-pill is-muted" title="${esc(c.fit.reason)}">${c.fit.kind === 'not-defence' ? 'Not defence' : c.fit.kind === 'not-theme' ? esc(words.notInTheme || 'Not in the theme') : 'Name checked'}</span>` : ''}</td><td class="tr-muted">${investorCell(c.latest?.investors, 70)}</td></tr>`).join('')}
    </tbody></table></div>${r.leftOut.length ? `<p class="tr-method">Left out after checking: ${r.leftOut.map((x) => `${esc(x.name)} (${esc(x.reason)})`).join('; ')}.</p>` : ''}`, { id: 'companies', wide: true });
}

// ---- The listed industry, read like a sector page --------------------------------------------------------
const READING_SHORT = { b2b2g: '2nd order · supplies defence businesses', direct: '1st order · sells to government', prime: '1st order · defence business', both: 'Both', unknown: 'Customer not named yet' };
// The role, linked to the newest filing it is read from (the filing's own words on hover).
function roleCell(x) {
  const label = READING_SHORT[x.reading] || x.reading;
  const ev = (x.evidence || []).find((e) => e.url) || null;
  return ev ? `<a href="${esc(safeUrl(ev.url) || '#')}" target="_blank" rel="noopener noreferrer" class="tr-link-quiet" title="${esc(`${day(ev.date)} · ${ev.source || 'Filing'}: ${String(ev.text || '').slice(0, 240)}`)}">${esc(label)}</a>` : esc(label);
}
// Why a listed company is in a general theme, in the tracker's own words ("its name carries the theme's words").
const LISTED_LABEL = (theme, id) => theme?.listedSegments?.find((s) => s.id === id)?.label || null;
const whyShort = (x) => ((x.why || []).find((w) => /name carries/.test(w)) || (x.why || [])[0] || '').replace(/^its /, 'Its ');
function industryCard(r, d, open = new Set(), removable = false, theme = null) {
  const I = r.industry;
  const stat = (label, value, sub) => `<div class="tr-stat"><p>${esc(label)}</p><p class="tr-stat-v">${value}</p>${sub ? `<p class="tr-stat-s">${esc(sub)}</p>` : ''}</div>`;
  const stats = `<div class="tr-stats">${stat('Companies', String(I.companies), r.sector ? `in ${I.bySegment.length} segments` : r.general ? 'name or exchange industry carries the theme’s words' : `${I.prime} defence businesses · ${I.b2b2g} supply them · ${I.direct} sell to government`)}${stat('Market cap', esc(I.withCap ? inr(I.marketCapCr) : '—'), `${I.withCap} with a figure`)}${stat('Median P/E', esc(num(I.medianPe)), `${I.withPe} companies`)}${stat('Median P/B', esc(num(I.medianPb, 2)), `${I.withPb} companies`)}
    ${stat('1 day', `<span class="${tone(I.change1d.value)}">${esc(pct(I.change1d.value))}</span>`, `${I.change1d.n} priced · by market cap`)}${stat('1 month', `<span class="${tone(I.change1m.value)}">${esc(pct(I.change1m.value))}</span>`, `${I.change1m.n} priced · by market cap`)}${stat('6 months', `<span class="${tone(I.change6m.value)}">${esc(pct(I.change6m.value))}</span>`, `${I.change6m.n} priced · by market cap`)}</div>`;
  const row = (x) => `<tr><td><span class="tr-strong">${esc(x.name)}</span> <span class="tr-muted">${esc(x.ticker || screenerCode(x) || '')}</span>${x.inBook ? ' <span class="tr-pill">Your holding</span>' : ''}${removeBtn('listed', x.key, x.name, removable)}</td><td class="tr-muted">${x.segment && r.sector ? esc(LISTED_LABEL(theme, x.segment) || '') : r.general ? esc(whyShort(x)) : roleCell(x)}</td>
    <td class="r">${figure(x, 'cmp', Number.isFinite(x.cmp) ? `₹${x.cmp.toLocaleString('en-IN')}` : '—')}</td><td class="r ${tone(x.change1d)}">${figure(x, 'change1d', pct(x.change1d))}</td><td class="r ${tone(x.change1m)}">${figure(x, 'change1m', pct(x.change1m))}</td><td class="r ${tone(x.return6m)}">${figure(x, 'return6m', pct(x.return6m))}</td>
    <td class="r">${figure(x, 'marketCapCr', inr(x.marketCapCr))}</td><td class="r">${figure(x, 'pe', num(x.pe))}</td><td class="r">${figure(x, 'pb', num(x.pb, 2))}</td>${r.sector ? '' : `<td class="r">${r.general ? x.themeFilings || 0 : (x.primeOrders || 0) + (x.govOrders || 0)}</td>`}</tr>`;
  const rows = r.listed.map(row).join('') + (r.mentions.length ? `<tr class="tr-group"><td colspan="${r.sector ? 9 : 10}">${r.sector ? 'Not in the sector by business — the name or a filing carries its words (drug makers, IT firms and others)' : r.general ? 'Also carry the theme’s words in their filings only' : 'Also mention defence in their filings, customer not named yet'} — not in the totals above (${r.mentions.length})</td></tr>${moreRows('mentions', r.mentions.map(row), { show: 0, open, cols: r.sector ? 9 : 10 })}` : '');
  const segTable = I.bySegment.length ? `<p class="tr-mini-h">By segment</p><div class="tr-scroll"><table class="tr-table tr-compact" data-tr-list="listed-segments"><thead><tr><th>Segment</th><th class="r">Companies</th><th class="r">Market cap</th><th class="r">Median P/E</th><th class="r">Median P/B</th><th class="r">1M</th><th class="r">6M</th><th>Biggest</th></tr></thead><tbody>${I.bySegment.map((s) => `<tr><td class="tr-strong">${esc(s.label)}</td><td class="r">${s.companies}</td><td class="r">${inr(s.marketCapCr)}</td><td class="r">${esc(num(s.medianPe))}</td><td class="r">${esc(num(s.medianPb, 2))}</td><td class="r ${tone(s.change1m.value)}">${esc(pct(s.change1m.value))}</td><td class="r ${tone(s.change6m.value)}">${esc(pct(s.change6m.value))}</td><td class="tr-muted">${esc(s.names.slice(0, 3).join(', '))}</td></tr>`).join('')}</tbody></table></div><p class="tr-mini-h">Every company</p>` : '';
  return card('Listed companies — the industry', `${stats}${segTable}<div class="tr-scroll"><table class="tr-table"><thead><tr><th>Company</th><th>${r.sector ? 'Segment' : r.general ? 'Why in the theme' : 'Role'}</th><th class="r">Price</th><th class="r">1D</th><th class="r">1M</th><th class="r">6M</th><th class="r">Market cap</th><th class="r">P/E</th><th class="r">P/B</th>${r.sector ? '' : `<th class="r">${r.general ? 'Theme filings' : 'Defence orders'}</th>`}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="tr-method">The totals and medians cover the ${I.companies} companies the theme can place: ${r.sector ? 'the exchange’s own industry (as Screener prints it) puts a company in, and its segment is read from its own description' : r.general ? 'its name or its exchange industry carries the theme’s words (a company whose filings only use them is listed apart)' : 'a defence business, a supplier its own filings name, or an exchange industry of Aerospace & Defence'}. Market cap, P/E and P/B as Screener publishes them (read ${esc(day(d.inputs?.fundamentalsAt))}); price and moves from the daily price capture (${esc(day(d.inputs?.pricesAsOf))} close). A company those captures do not carry (SME listings, recent IPOs) is read from Screener’s own company page and chart${d.inputs?.marketExtraAt ? ` (${esc(day(d.inputs.marketExtraAt))})` : ''} — hover a figure to see. A figure that does not exist says why: Loss (no P/E), New listing (not six months of prices yet), Not traded. Industry moves are weighted by market cap over the companies priced.${r.sector ? '' : r.general ? ' Theme filings counts its exchange filings that carry the theme’s words.' : ' Role is read from the buyer its own filings name.'}</p>`, { id: 'industry', wide: true });
}
function newsCard(d) {
  const items = (d.signals || []).filter((s) => s.kind === 'news' && s.india !== false).slice(0, 8);
  return card('Latest news', items.length ? `<ol class="tr-news">${items.map((s) => `<li><span class="tr-muted">${esc(day(s.at || s.date))}</span> ${link(s.url, s.title, 'tr-news-a')}${s.bucket ? ` <span class="tr-pill ${s.bucket === 'driver' ? 'is-good' : 'is-bad'}">${s.bucket === 'driver' ? 'Driver' : 'Blocker'}</span>` : ''}<span class="tr-muted"> · ${esc(s.source || '')}${s.company ? ` · ${esc(s.company)}` : ''}</span></li>`).join('')}</ol>` : '<p class="tr-note">No India headline in the window.</p>', { id: 'news', wide: true });
}

/** The whole report. `ctx` is the market context (null for a theme without one). */
export function themeReportHtml(theme, d, r, { ctx = null, exits = null, measure = 'count', stage = 'all', ai = {}, open = new Set(), removable = false, removed = [] } = {}) {
  const words = theme.report || {};
  return `<div class="tr" data-theme-report>
    <div class="tr-hero"><div><p class="tr-kicker">Sector report</p><h3 class="tr-title">${esc(theme.label)}</h3><p class="tr-lede">${esc(theme.include || '')}</p></div></div>
    ${snapshot(theme, d, r)}
    <div class="tr-section-head"><h3 class="tr-h2">Private companies</h3><p class="tr-sub">Funding rounds${r.years.length ? `, ${r.years[0]}–${r.years.at(-1)}` : ''}</p>${r.built?.rounds === false ? '<p class="tr-note tr-pending" data-tr-pending>Round-by-round detail is being rebuilt; the charts below fill after the next theme build (it runs after each capture).</p>' : ''}</div>
    <div class="tr-grid">${fundingByYear(r, measure)}${biggest(r)}${valuations(r, open)}${exitsCard(r, open, exits, d, words)}${mapCard(r, stage, ai)}${segmentsCard(r)}${investorsCard(r)}${companiesCard(r, removable, words)}</div>
    ${ctx?.charts ? sectorMarketSection(ctx, words) : marketSection(ctx)}
    <div class="tr-section-head"><h3 class="tr-h2">Listed companies</h3>${words.listedSub ? `<p class="tr-sub">${esc(words.listedSub)}</p>` : r.general ? '<p class="tr-sub">Listed on NSE or BSE, by their own name, industry and filings</p>' : '<p class="tr-sub" title="First order sells to the forces or is a defence business; second order supplies those businesses (B2B2G). A role links to the filing it is read from.">1st and 2nd order (B2B2G) suppliers</p>'}</div>
    <div class="tr-grid">${industryCard(r, d, open, removable, theme)}${newsCard(d)}${removedCard(removed, removable)}</div>
  </div>`;
}
