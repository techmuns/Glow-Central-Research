// GLOW-OWNED. B2: the stacked bar chart of Private Market funding by quarter and sector. Inline SVG, no
// chart library (the same rule as ui/series-chart.js). Each bar is one quarter, split by sector; pointing
// at a piece names the sector, the quarter, the dollars and the number of deals. Clicking a piece (or a
// legend entry) is reported to the caller, which narrows the table under it.
import { escapeHtml as esc } from '../core/dom.js';
import { CHART_COLORS } from './series-chart.js';
import { formatUsdMn, OTHER } from '../data/sector-funding.js';

const OTHER_COLOR = '#94a3b8';
// Eight clearly different colours from the shared palette (its 8th–10th repeat earlier hues too closely).
const PICK = [0, 1, 2, 3, 4, 5, 6, 10].map((i) => CHART_COLORS[i]);
const colorOf = (sectors) => new Map(sectors.map((s, i) => [s, s === OTHER ? OTHER_COLOR : PICK[i % PICK.length]]));
const valueOf = (cell, measure) => (measure === 'count' ? cell?.count || 0 : cell?.usd || 0);
// SVG colours come from the shared theme tokens (light and dark), not Tailwind fill/stroke utilities,
// which the committed stylesheet does not carry.
const ink = (tone, fallback) => `style="fill:rgb(var(--text-slate-${tone}, ${fallback}))"`;
const GRID = 'style="stroke:rgb(var(--edge-slate-200, 226 232 240))"';
const fmt = (v, measure) => (measure === 'count' ? `${v} deal${v === 1 ? '' : 's'}` : formatUsdMn(v));

/** Round a maximum up to a tidy axis top (1, 2, 2.5, 5 × 10^n). */
function niceTop(max) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((t) => t >= max);
}

/**
 * @param data result of sectorFunding()
 * @returns HTML string; wire with wireSectorFundingChart(root, onPick)
 */
export function sectorFundingChartHtml(data, { height = 300 } = {}) {
  const { quarters, sectors, cells, totals, measure } = data;
  if (!quarters.length || !sectors.length) return '<p class="text-sm text-slate-500">No dated funding rounds in this window.</p>';
  const colors = colorOf(sectors);
  // "Other sectors" pieces carry the sectors they group, so a click narrows the table to exactly those.
  const others = (s) => (s === OTHER ? ` data-sectors="${esc(JSON.stringify(data.otherSectors || []))}"` : '');
  const W = 1100, H = height, padL = 64, padR = 8, padT = 10, padB = 34;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const max = Math.max(...quarters.map((q) => valueOf(totals[q.key], measure)));
  const top = niceTop(max);
  const slot = plotW / quarters.length, barW = Math.min(56, slot * 0.62);
  const y = (v) => padT + plotH - (v / top) * plotH;
  // Five steps where that gives round numbers (0–5, 0–10, 0–2.5), else four (0–2 in 0.5s).
  const fifth = top / 5, p10 = 10 ** Math.floor(Math.log10(fifth));
  const steps = [1, 2, 5].some((m) => Math.abs(fifth - m * p10) < 1e-9 * top) ? 5 : 4;
  const ticks = Array.from({ length: steps + 1 }, (_, i) => (top * i) / steps);
  const grid = ticks.map((t) => `<line x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}" ${GRID} stroke-width="1"/>
    <text x="${padL - 6}" y="${y(t) + 3}" text-anchor="end" ${ink(500, '100 116 139')} font-size="11">${esc(measure === 'count' ? String(Math.round(t)) : formatUsdMn(t))}</text>`).join('');
  const bars = quarters.map((q, i) => {
    const x = padL + slot * i + (slot - barW) / 2;
    let acc = 0;
    const pieces = sectors.map((s) => {
      const v = valueOf(cells[q.key][s], measure);
      if (!v) return '';
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      const cell = cells[q.key][s];
      const tip = `${s} · ${q.label}${q.partial ? ' (to date)' : ''}: ${formatUsdMn(cell.usd)} across ${cell.count} deal${cell.count === 1 ? '' : 's'}`;
      return `<rect data-fund-piece data-sector="${esc(s)}"${others(s)} data-quarter="${q.key}" x="${x}" y="${y1}" width="${barW}" height="${Math.max(0.5, y0 - y1)}" fill="${colors.get(s)}" class="cursor-pointer" tabindex="0" role="button" aria-label="${esc(tip)}"><title>${esc(tip)}</title></rect>`;
    }).join('');
    const total = valueOf(totals[q.key], measure);
    const label = `<text x="${x + barW / 2}" y="${H - padB + 14}" text-anchor="middle" ${ink(600, '71 85 105')} font-size="10">${esc(q.label)}</text>
      ${q.partial ? `<text x="${x + barW / 2}" y="${H - padB + 26}" text-anchor="middle" ${ink(400, '148 163 184')} font-size="9">to date</text>` : ''}
      ${total ? `<text x="${x + barW / 2}" y="${y(total) - 4}" text-anchor="middle" ${ink(700, '51 65 85')} font-size="10" font-weight="600">${esc(measure === 'count' ? String(total) : formatUsdMn(total))}</text>` : ''}`;
    return pieces + label;
  }).join('');
  const legend = sectors.map((s) => `<button type="button" data-fund-legend data-sector="${esc(s)}"${others(s)} class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-100" title="${s === OTHER ? esc(`Every other sector: ${data.otherSectors.join(', ')}`) : `Show ${esc(s)} deals in the table`}">
    <span class="inline-block h-2.5 w-2.5 rounded-sm" style="background:${colors.get(s)}"></span>${esc(s)}</button>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="h-auto w-full max-w-[1100px]" role="img" aria-label="Funding by sector, ${esc(quarters[0].label)} to ${esc(quarters.at(-1).label)}">${grid}${bars}</svg>
    <div class="mt-2 flex flex-wrap gap-1" data-fund-legend-row>${legend}</div>`;
}

const groupOf = (el) => { try { const v = JSON.parse(el.dataset.sectors || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };
/** Report clicks (and Enter/Space) on a bar piece or a legend entry: onPick({ sector, quarter|null, sectors }).
 *  `sectors` is the grouped list for an "Other sectors" piece, and [sector] for any other. */
export function wireSectorFundingChart(root, onPick) {
  const pick = (el) => el && onPick({ sector: el.dataset.sector, quarter: el.dataset.quarter || null, sectors: el.dataset.sector === OTHER ? groupOf(el) : [el.dataset.sector] });
  const onClick = (e) => pick(e.target.closest('[data-fund-piece],[data-fund-legend]'));
  const onKey = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-fund-piece]')) { e.preventDefault(); pick(e.target); } };
  root.addEventListener('click', onClick); root.addEventListener('keydown', onKey);
  return () => { root.removeEventListener('click', onClick); root.removeEventListener('keydown', onKey); };
}
