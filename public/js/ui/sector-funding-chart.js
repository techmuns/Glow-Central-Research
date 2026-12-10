// GLOW-OWNED. B2: the stacked bar chart of Private Market funding by quarter and sector. Inline SVG, no
// chart library (the same rule as ui/series-chart.js). Each bar is one quarter, split by sector.
//
// Redrawn 10 Dec 2026 (founder: "super duper good … colourful … hovering should work well"):
//   - one colour per SECTOR, fixed (Fintech is always blue), from a palette validated for colour-blind
//     separation in light and dark (`--tr-sfc-*` in theme.css); the stack follows the same fixed order, so
//     neighbours in a bar are always a validated pair and switching 1 year / 2 years never repaints a sector;
//   - a 2px surface gap between stacked pieces, a rounded top on each bar, hairline grid, round axis steps;
//   - pointing at a piece shows a card (ui/chart-tip.js) with the sector's dollars, rounds and share of the
//     quarter, and lights that sector in every quarter; pointing at a legend entry does the same; pointing
//     above a bar shows the whole quarter, sector by sector;
//   - "Show the numbers" opens the same figures as a table.
// Clicking a piece (or a legend entry) is reported to the caller, which narrows the table under it.
import { escapeHtml as esc } from '../core/dom.js';
import { formatUsdMn, OTHER } from '../data/sector-funding.js';
import { tipAttr } from './chart-tip.js';

// Fixed order: the sectors that lead Indian funding get the eight validated slots; any other sector shown
// takes a free slot in rank order; "Other sectors" is always the neutral grey on top.
const FIXED = ['Fintech', 'Ecommerce', 'AI', 'Enterprise Tech', 'Cleantech', 'Healthtech', 'Advanced Hardware & Technology', 'Consumer Services'];
const SLOTS = 8;
const OTHER_VAR = 'var(--tr-sfc-other)';
export function sectorSlots(sectors) {
  const named = sectors.filter((s) => s !== OTHER);
  const slot = new Map();
  for (const s of named) { const i = FIXED.indexOf(s); if (i >= 0) slot.set(s, i); }
  const free = Array.from({ length: SLOTS }, (_, i) => i).filter((i) => ![...slot.values()].includes(i));
  for (const s of named) if (!slot.has(s)) slot.set(s, free.shift() ?? (slot.size % SLOTS));
  const order = [...named].sort((a, b) => slot.get(a) - slot.get(b));
  if (sectors.includes(OTHER)) order.push(OTHER);
  const color = new Map(order.map((s) => [s, s === OTHER ? OTHER_VAR : `var(--tr-sfc-${slot.get(s) + 1})`]));
  return { order, color };
}
const valueOf = (cell, measure) => (measure === 'count' ? cell?.count || 0 : cell?.usd || 0);
const fmt = (v, measure) => (measure === 'count' ? `${v} deal${v === 1 ? '' : 's'}` : formatUsdMn(v));
const short = (v, measure) => (measure === 'count' ? String(v) : formatUsdMn(v));
const pct = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—');

/** Round axis steps: 0, step, 2·step … with step 1/2/2.5/5 × 10^n and at most six lines. */
export function niceAxis(max) {
  if (!(max > 0)) return [0, 1];
  const raw = max / 5, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
  const n = Math.ceil(max / step - 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => +(i * step).toFixed(6));
}
// A rectangle whose top corners are rounded (radius r), sitting on its base.
const topRounded = (x, y, w, h, r) => {
  const k = Math.max(0, Math.min(r, h, w / 2));
  return `M${x},${y + h}V${y + k}Q${x},${y} ${x + k},${y}H${x + w - k}Q${x + w},${y} ${x + w},${y + k}V${y + h}Z`;
};

/**
 * @param data result of sectorFunding()
 * @returns HTML string; wire with wireSectorFundingChart(root, onPick)
 */
export function sectorFundingChartHtml(data, { height = 320 } = {}) {
  const { quarters, sectors, cells, totals, measure } = data;
  if (!quarters.length || !sectors.length) return '<p class="text-sm text-slate-500">No dated funding rounds in this window.</p>';
  const { order, color } = sectorSlots(sectors);
  // "Other sectors" pieces carry the sectors they group, so a click narrows the table to exactly those.
  const others = (s) => (s === OTHER ? ` data-sectors="${esc(JSON.stringify(data.otherSectors || []))}"` : '');
  const W = 1100, H = height, padL = 58, padR = 10, padT = 26, padB = 40;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const max = Math.max(...quarters.map((q) => valueOf(totals[q.key], measure)));
  const ticks = niceAxis(max), top = ticks.at(-1);
  const slot = plotW / quarters.length, barW = Math.min(76, slot * 0.58);
  const y = (v) => padT + plotH - (v / top) * plotH;
  const grid = ticks.map((t) => `<line class="sfc-gl${t === 0 ? ' is-base' : ''}" x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}"/>
    <text class="sfc-ax" x="${padL - 10}" y="${y(t) + 4}" text-anchor="end">${esc(measure === 'count' ? String(Math.round(t)) : formatUsdMn(t))}</text>`).join('');
  const windowTotal = order.reduce((a, s) => a + quarters.reduce((b, q) => b + valueOf(cells[q.key][s], measure), 0), 0);
  const bars = quarters.map((q, i) => {
    const x = padL + slot * i + (slot - barW) / 2;
    const total = valueOf(totals[q.key], measure);
    const label = `${q.label}${q.partial ? ' · to date' : ''}`;
    // The whole quarter, sector by sector, for the column's own card (the space above and around the bar).
    const breakdown = order.map((s) => [s, valueOf(cells[q.key][s], measure), cells[q.key][s]?.count || 0]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const colTip = { t: label, rows: [...breakdown.slice(0, 10).map(([s, v, c]) => [color.get(s), measure === 'count' ? s : `${s} · ${c} deal${c === 1 ? '' : 's'}`, short(v, measure)]), [null, 'All sectors', fmt(total, measure), true]], f: 'Click a colour to see those deals' };
    const col = `<rect class="sfc-col" x="${padL + slot * i + 2}" y="${padT}" width="${slot - 4}" height="${plotH}" ${tipAttr(colTip)}/>`;
    let acc = 0;
    const present = order.filter((s) => valueOf(cells[q.key][s], measure) > 0);
    const topSector = present.at(-1);
    const pieces = present.map((s) => {
      const v = valueOf(cells[q.key][s], measure);
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      const cell = cells[q.key][s];
      const h = Math.max(1, y0 - y1 - 2); // a 2px surface gap above each piece
      const tip = { t: `${s} · ${label}`, rows: [[color.get(s), 'raised (US$ rounds)', formatUsdMn(cell.usd)], [null, 'rounds', String(cell.count)], [null, `of the quarter's ${measure === 'count' ? 'deals' : 'dollars'}`, pct(v, total)], [null, 'All sectors this quarter', fmt(total, measure), true]], f: s === OTHER ? `Grouped: ${(data.otherSectors || []).slice(0, 8).join(', ')}${(data.otherSectors || []).length > 8 ? '…' : ''}` : 'Click to see these deals' };
      if (measure === 'count') tip.rows.splice(0, 2, [color.get(s), 'rounds', String(cell.count)], [null, 'raised (US$ rounds)', formatUsdMn(cell.usd)]);
      const aria = `${s}, ${label}: ${formatUsdMn(cell.usd)} across ${cell.count} deal${cell.count === 1 ? '' : 's'}`;
      const shape = s === topSector ? `<path d="${topRounded(x, y1, barW, h, 5)}"/>` : `<rect x="${x}" y="${y1}" width="${barW}" height="${h}"/>`;
      return `<g class="sfc-piece" data-fund-piece data-sector="${esc(s)}"${others(s)} data-quarter="${q.key}" style="fill:${color.get(s)}" tabindex="0" role="button" aria-label="${esc(aria)}" ${tipAttr(tip)}>${shape}</g>`;
    }).join('');
    const xl = `<text class="sfc-xl" x="${x + barW / 2}" y="${H - padB + 18}" text-anchor="middle">${esc(q.label)}</text>${q.partial ? `<text class="sfc-xs" x="${x + barW / 2}" y="${H - padB + 31}" text-anchor="middle">to date</text>` : ''}`;
    const vl = total ? `<text class="sfc-vl" x="${x + barW / 2}" y="${y(total) - 8}" text-anchor="middle">${esc(short(total, measure))}</text>` : '';
    return `<g class="sfc-bar" style="--i:${i}">${col}${pieces}</g>${vl}${xl}`;
  }).join('');
  const legend = order.map((s) => {
    const v = quarters.reduce((a, q) => a + valueOf(cells[q.key][s], measure), 0);
    const title = s === OTHER ? `Every other sector: ${(data.otherSectors || []).join(', ')}` : `Show ${s} deals in the table`;
    return `<button type="button" data-fund-legend data-sector="${esc(s)}"${others(s)} class="sfc-leg" title="${esc(title)}"><i style="background:${color.get(s)}"></i><span>${esc(s)}</span><b>${esc(short(v, measure))}</b><em>${esc(pct(v, windowTotal))}</em></button>`;
  }).join('');
  const table = `<details class="sfc-tv"><summary>Show the numbers</summary><div class="sfc-tv-scroll"><table><thead><tr><th>Sector</th>${quarters.map((q) => `<th class="r">${esc(q.label)}${q.partial ? '*' : ''}</th>`).join('')}<th class="r">Total</th></tr></thead><tbody>
    ${order.map((s) => `<tr><td><i style="background:${color.get(s)}"></i>${esc(s)}</td>${quarters.map((q) => `<td class="r">${valueOf(cells[q.key][s], measure) ? esc(short(valueOf(cells[q.key][s], measure), measure)) : '<span class="sfc-nil">—</span>'}</td>`).join('')}<td class="r"><b>${esc(short(quarters.reduce((a, q) => a + valueOf(cells[q.key][s], measure), 0), measure))}</b></td></tr>`).join('')}
    <tr class="is-total"><td>All sectors</td>${quarters.map((q) => `<td class="r">${esc(short(valueOf(totals[q.key], measure), measure))}</td>`).join('')}<td class="r"><b>${esc(short(quarters.reduce((a, q) => a + valueOf(totals[q.key], measure), 0), measure))}</b></td></tr></tbody></table></div>${quarters.some((q) => q.partial) ? '<p class="sfc-foot">* quarter to date</p>' : ''}</details>`;
  return `<div class="sfc tr-chart" data-sfc><svg viewBox="0 0 ${W} ${H}" class="sfc-svg" role="img" aria-label="Funding by sector, ${esc(quarters[0].label)} to ${esc(quarters.at(-1).label)}">${grid}${bars}</svg>
    <div class="sfc-legend" data-fund-legend-row>${legend}</div>${table}</div>`;
}

const groupOf = (el) => { try { const v = JSON.parse(el.dataset.sectors || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
/** Report clicks (and Enter/Space) on a bar piece or a legend entry: onPick({ sector, quarter|null, sectors }).
 *  `sectors` is the grouped list for an "Other sectors" piece, and [sector] for any other. Pointing at a piece
 *  or a legend entry lights that sector in every quarter. */
export function wireSectorFundingChart(root, onPick) {
  const pick = (el) => el && onPick({ sector: el.dataset.sector, quarter: el.dataset.quarter || null, sectors: el.dataset.sector === OTHER ? groupOf(el) : [el.dataset.sector] });
  const onClick = (e) => pick(e.target.closest('[data-fund-piece],[data-fund-legend]'));
  const onKey = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-fund-piece]')) { e.preventDefault(); pick(e.target); } };
  let lit = null;
  const light = (sector) => {
    if (sector === lit) return; lit = sector;
    const box = root.querySelector('[data-sfc]'); if (!box) return;
    box.classList.toggle('is-lit', !!sector);
    box.querySelectorAll('[data-fund-piece],[data-fund-legend]').forEach((el) => el.classList.toggle('is-on', !!sector && el.dataset.sector === sector));
  };
  const onOver = (e) => { const el = e.target.closest?.('[data-fund-piece],[data-fund-legend]'); light(el && root.contains(el) ? el.dataset.sector : null); };
  const onFocus = (e) => { const el = e.target.closest?.('[data-fund-piece],[data-fund-legend]'); if (el) light(el.dataset.sector); };
  const onOut = () => light(null);
  root.addEventListener('click', onClick); root.addEventListener('keydown', onKey);
  root.addEventListener('pointerover', onOver); root.addEventListener('pointerleave', onOut);
  root.addEventListener('focusin', onFocus); root.addEventListener('focusout', onOut);
  return () => {
    root.removeEventListener('click', onClick); root.removeEventListener('keydown', onKey);
    root.removeEventListener('pointerover', onOver); root.removeEventListener('pointerleave', onOut);
    root.removeEventListener('focusin', onFocus); root.removeEventListener('focusout', onOut);
  };
}
