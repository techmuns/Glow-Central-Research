// ui/metric-history.js — the history behind each figure in "The numbers" on the Framework popup.
// GLOW-OWNED.
//
// Every chip in that strip is a button. Pressing one opens a panel directly under the strip with the
// metric's history for the company: a range selector offering only the ranges the series fills
// (1Y / 3Y / 5Y / 10Y / Max), the latest figure and the change across the window, an inline-SVG chart
// (ui/series-chart.js — no chart library), and in words how the series is built — Screener's own
// figure reproduced, or derived here and how — with its source and read date. Pressing the same chip,
// the panel's ×, or Escape closes it and returns focus to the chip; another chip switches the panel.
//
// Nothing is fetched until a chip is pressed, and then only the index and the one shard the company
// lives in (data/metric-history.js). A metric with no honest history says so in words; nothing is
// drawn for it. A company the capture has not reached says that, with the capture's own reason when
// it tried and could not read it.
//
//   financialsStrip(): chips carry  data-mh-metric="<funnel field>"  (see historyChipAttrs)
//   openFrameworkDrill(): wireMetricHistory(root, { ticker, name })

import { escapeHtml } from '../core/dom.js';
import { seriesChart } from './series-chart.js';
import { loadHistory, REUSE_MS } from '../data/metric-history.js';
import {
  metricSpec, seriesFor, rangesFor, defaultRange, windowPoints, windowEnds,
  fmtValue, fmtAxis, fmtChange, decodeWeeklyDates,
} from '../data/metric-history-shared.js';

const CHART_H = 224;
let uid = 0;

/** The attributes that make a strip chip a history button — empty when there is no symbol to look up. */
export function historyChipAttrs(fund, key) {
  if (!fund?.ticker || !metricSpec(key)) return '';
  return ` data-mh-metric="${escapeHtml(key)}" aria-expanded="false"`;
}

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const dayWord = (isoDate) => {
  try { return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch { return isoDate; }
};
const monthWord = (isoDate) => {
  try { return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch { return isoDate; }
};
const cleanLabel = (label) => String(label || '').replace(/\s*\(S\)\s*$/i, '').trim();
function periodWords(key, label) {
  const l = cleanLabel(label);
  const m = l.match(/^(\w{3}\s+\d{4})\s+(\d{1,2})\s*m$/i);
  if (key === 'debtToEquity') return `Balance sheet, ${l}`;
  if (m) return `${m[2]} months to ${m[1]}`;
  return `Year to ${l}`;
}

// ---- markup ---------------------------------------------------------------------------------------

function headMarkup(spec, series, panelId) {
  const tag = series?.method === 'derived'
    ? '<span class="mh-tag mh-tag-derived" title="Computed here from Screener\'s own figures — how is said under the chart">Derived</span>'
    : series?.method === 'reproduced'
      ? '<span class="mh-tag" title="Screener\'s own figure, reproduced unchanged">Screener\'s figure</span>'
      : '';
  return `<div class="mh-head">
    <div class="mh-title"><h5 id="${panelId}-title">${escapeHtml(spec.label)} <span class="mh-over">over time</span></h5>${tag}</div>
    <button type="button" class="mh-x" data-mh-close aria-label="Close the ${escapeHtml(spec.label)} history">×</button>
  </div>`;
}

function rangesMarkup(offered, active) {
  if (offered.length < 2) return '';
  return `<div class="mh-ranges" role="group" aria-label="Time range">${offered
    .map((r) => `<button type="button" class="mh-range" data-mh-range="${r}" aria-pressed="${r === active ? 'true' : 'false'}">${r}</button>`).join('')}</div>`;
}

function spanWords(series) {
  const vals = series.points.filter((p) => Number.isFinite(p.v));
  if (!vals.length) return '';
  const first = vals[0]; const last = vals[vals.length - 1];
  if (series.kind === 'annual') return `${vals.length} ${vals.length === 1 ? 'year' : 'figures'} · ${cleanLabel(first.label)} – ${cleanLabel(last.label)}`;
  return `Weekly · ${monthWord(first.t)} – ${monthWord(last.t)}`;
}

function statMarkup(key, series, win, rangeId) {
  const ends = windowEnds(win);
  if (!ends) return '<p class="mh-stat" aria-live="polite">No figure in this window.</p>';
  const latestWhen = series.kind === 'annual' ? periodWords(key, ends.last.label) : `week of ${dayWord(ends.last.t)}`;
  const change = ends.first.t !== ends.last.t ? fmtChange(key, ends.first.v, ends.last.v) : null;
  const fromWhen = series.kind === 'annual' ? cleanLabel(ends.first.label) : monthWord(ends.first.t);
  const tone = change ? (change.startsWith('+') ? 'up' : 'down') : '';
  return `<p class="mh-stat" aria-live="polite"><span class="mh-latest">${escapeHtml(fmtValue(key, ends.last.v))}</span><span class="mh-when">${escapeHtml(latestWhen)}</span>${change
    ? `<span class="mh-change" data-dir="${tone}">${escapeHtml(change)} <span class="mh-when">over ${escapeHtml(rangeId === 'Max' ? 'the whole record' : rangeId)}, from ${escapeHtml(fmtValue(key, ends.first.v))} in ${escapeHtml(fromWhen)}</span></span>` : ''}</p>`;
}

/** What is degraded about this capture, said beside the chart rather than hidden behind it: a later
 *  read that failed (the chart is the last good one), a read that was only partial, and any part of
 *  the record kept from an earlier read because this one could not fetch it. */
function caveats(series, state) {
  const out = [];
  const { record, entry, failed } = state || {};
  if (failed?.reason) out.push(`The latest read, on ${dayWord(failed.at)}, could not read this company (${failed.reason}); this is the last good capture${entry?.readAt ? `, from ${dayWord(entry.readAt)}` : ''}.`);
  const kept = record?.retained || [];
  const lastWeek = (() => { const d = decodeWeeklyDates(record?.weekly); return d.length ? d[d.length - 1] : null; })();
  if (kept.includes('weekly') && series.kind === 'weekly') out.push(`The latest read could not fetch Screener's price chart, so this is the chart an earlier read captured${lastWeek ? `, to ${dayWord(lastWeek)}` : ''}.`);
  if (kept.includes('profitForEps') && ['marketCapCr', 'roe'].includes(series.key)) out.push('The latest read could not fetch the profit schedule, so the yearly Profit for EPS figures are an earlier read\'s.');
  if (record?.keptWeeks && series.kind === 'weekly') out.push(`Screener's latest chart starts later than the record; the earliest ${record.keptWeeks} weeks are kept as an earlier read captured them.`);
  if (record?.keptYears && series.kind === 'annual') out.push(`Screener's page now shows a shorter window; the ${record.keptYears === 1 ? 'earliest year is' : `earliest ${record.keptYears} years are`} kept as an earlier read captured them.`);
  const partial = (record?.partial || []).filter((p) => !(kept.length && /chart|schedule/.test(p)));
  if (partial.length) out.push(`The latest read was partial: ${partial.join('; ')}.`);
  return out;
}

function footMarkup(series, state) {
  const { record, entry } = state || {};
  const read = entry?.readAt ? ` · read ${escapeHtml(dayWord(entry.readAt))}` : '';
  const link = record?.sourceUrl && /^https:\/\/www\.screener\.in\//.test(record.sourceUrl)
    ? ` · <a href="${escapeHtml(record.sourceUrl)}" target="_blank" rel="noopener noreferrer">open on Screener</a>` : '';
  const warn = caveats(series, state);
  return `${warn.length ? `<p class="mh-warn" role="note">${warn.map(escapeHtml).join(' ')}</p>` : ''}
    <p class="mh-note">${escapeHtml(series.how || '')} The chip above shows the screen's current figure; this is the captured record.</p>
    <p class="mh-src">Source: ${escapeHtml(series.source || 'Screener.in')}${read}${link}</p>`;
}

function messageMarkup(text, { retry = false } = {}) {
  return `<div class="mh-empty"><p>${escapeHtml(text)}</p>${retry ? '<button type="button" class="mh-retry" data-mh-retry>Try again</button>' : ''}</div>`;
}

const LOADING = `<div class="mh-skel" aria-hidden="true"><span></span><span></span><span></span></div><p class="sr-only" aria-live="polite">Loading the history…</p>`;

// ---- wiring --------------------------------------------------------------------------------------

/**
 * Wire every chip strip inside `root` (the popup carries one per view). Returns a disposer.
 */
export function wireMetricHistory(root, { ticker, name } = {}) {
  const strips = [...(root?.querySelectorAll?.('.fwd-fchips') || [])].filter((s) => s.querySelector('[data-mh-metric]'));
  const offs = strips.map((strip) => wireStrip(strip, { ticker, name }));
  return () => offs.forEach((off) => off());
}

function wireStrip(strip, { ticker }) {
  const panelId = `mh-panel-${++uid}`;
  let panel = null;
  let openKey = null;
  let range = null;
  let disposeChart = null;
  let token = 0;
  let state = null;    // the loaded company state, shared by every metric of this strip
  let loadedAt = 0;

  const chips = () => [...strip.querySelectorAll('[data-mh-metric]')];
  const chipFor = (key) => chips().find((c) => c.dataset.mhMetric === key) || null;
  // Say once, beside the strip's heading, that the figures open — a touch reader has no hover cue.
  const head = strip.previousElementSibling;
  if (head?.classList.contains('fwd-sh') && !head.querySelector('.mh-hint')) head.insertAdjacentHTML('beforeend', '<span class="mh-hint">Press a figure for its history</span>');

  function close({ focus = true } = {}) {
    if (!panel) return;
    disposeChart?.(); disposeChart = null;
    const chip = chipFor(openKey);
    chips().forEach((c) => { c.setAttribute('aria-expanded', 'false'); c.removeAttribute('aria-controls'); });
    panel.remove();
    panel = null; openKey = null; range = null; token++;
    if (focus) chip?.focus({ preventScroll: true });
  }

  function ensurePanel() {
    if (panel && panel.isConnected) return panel;
    panel = document.createElement('section');
    panel.className = 'mh-panel';
    panel.id = panelId;
    panel.setAttribute('aria-labelledby', `${panelId}-title`);
    panel.addEventListener('click', onPanelClick);
    panel.addEventListener('keydown', onKey);
    strip.after(panel);
    const scroll = () => panel?.scrollIntoView?.({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    requestAnimationFrame(scroll);
    return panel;
  }

  function paint() {
    if (!panel || !openKey) return;
    disposeChart?.(); disposeChart = null;
    const spec = metricSpec(openKey);
    if (!state) { panel.innerHTML = `${headMarkup(spec, null, panelId)}${LOADING}`; return; }
    if (state.status === 'no-symbol') { panel.innerHTML = `${headMarkup(spec, null, panelId)}${messageMarkup('This company has no NSE symbol in the feeds here, so there is no history to look up.')}`; return; }
    if (state.status === 'error') { panel.innerHTML = `${headMarkup(spec, null, panelId)}${messageMarkup(`The history could not be loaded — ${state.message}. Nothing is drawn rather than a guess.`, { retry: true })}`; return; }
    if (state.status === 'not-captured') {
      const why = state.failed?.reason
        ? `The capture tried on ${dayWord(state.failed.at)} and could not read it: ${state.failed.reason}.`
        : 'The scheduled capture has not reached it yet; it walks the Framework\'s companies a few hundred at a time.';
      panel.innerHTML = `${headMarkup(spec, null, panelId)}${messageMarkup(`No history captured for this company yet. ${why}`)}`;
      return;
    }
    const series = seriesFor(state.record, openKey);
    const offered = rangesFor(series.points, series.kind);
    if (series.reason || !offered.length) {
      const only = !series.reason && series.points.some((p) => Number.isFinite(p.v))
        ? `Only one ${series.kind === 'annual' ? 'year' : 'figure'} of ${spec.label} so far (${fmtValue(openKey, series.points.find((p) => Number.isFinite(p.v)).v)}) — no trend to draw yet.`
        : null;
      panel.innerHTML = `${headMarkup(spec, series, panelId)}${messageMarkup(series.reason ? `No history captured for this metric. ${series.reason}` : only || 'No history captured for this metric.')}${series.how && !series.reason ? footMarkup(series, state) : `${caveats(series, state).map((w) => `<p class="mh-warn" role="note">${escapeHtml(w)}</p>`).join('')}<p class="mh-src">Source: ${escapeHtml(series.source || 'Screener.in')}</p>`}`;
      return;
    }
    if (!range || !offered.includes(range)) range = defaultRange(offered, series.kind);
    const win = windowPoints(series.points, range);
    const labels = new Map(series.points.map((p) => [p.t, p.label]));
    const chart = seriesChart({
      series: [{ meta: { id: openKey, label: spec.label, unit: '' }, points: win }],
      type: 'line',
      height: CHART_H,
      gaps: true,
      dots: series.kind === 'annual',
      fmt: (v) => fmtValue(openKey, v),
      axisFmt: (v) => fmtAxis(openKey, v),
      tipDate: (t) => (series.kind === 'annual' ? periodWords(openKey, labels.get(t)) : `Week of ${dayWord(t)}`),
      ariaLabel: `${spec.label} of ${state.record.name || ticker}, ${range === 'Max' ? 'whole record' : `last ${range}`}`,
    });
    panel.innerHTML = `${headMarkup(spec, series, panelId)}
      <div class="mh-bar">${rangesMarkup(offered, range)}<span class="mh-span">${escapeHtml(spanWords(series))}</span></div>
      ${statMarkup(openKey, series, win, range)}
      <div class="mh-chart" data-mh-chart>${chart.html}</div>
      ${footMarkup(series, state)}`;
    disposeChart = chart.wire(panel.querySelector('[data-mh-chart]'));
  }

  async function open(key) {
    const chip = chipFor(key);
    if (!chip) return;
    if (openKey === key) { close(); return; }
    chips().forEach((c) => c.setAttribute('aria-expanded', c === chip ? 'true' : 'false'));
    openKey = key;
    range = null;
    ensurePanel();
    // aria-controls names the panel only while it exists.
    chips().forEach((c) => c.setAttribute('aria-controls', panelId));
    paint();
    if (state && state.status !== 'error' && Date.now() - loadedAt < REUSE_MS) return;
    const mine = ++token;
    // A held (older) read stays on screen while it is asked again; only a first read shows loading.
    if (!state || state.status === 'error') { state = null; paint(); }
    const next = await loadHistory(ticker);
    if (next.status !== 'error') loadedAt = Date.now();
    if (mine !== token || !panel) { if (next.status !== 'error') state = next; return; }
    state = next;
    paint();
  }

  function onPanelClick(e) {
    if (e.target.closest('[data-mh-close]')) { close(); return; }
    const r = e.target.closest('[data-mh-range]');
    if (r) { range = r.dataset.mhRange; paint(); panel.querySelector(`[data-mh-range="${range}"]`)?.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-mh-retry]')) { state = null; const k = openKey; openKey = null; panel?.remove(); panel = null; open(k); }
  }

  function onKey(e) {
    if (e.key !== 'Escape' || !panel) return;
    e.preventDefault();
    e.stopPropagation();     // the popup closes on Escape too; this Escape is the panel's
    close();
  }

  const onStripClick = (e) => { const chip = e.target.closest('[data-mh-metric]'); if (chip && strip.contains(chip)) open(chip.dataset.mhMetric); };
  strip.addEventListener('click', onStripClick);
  strip.addEventListener('keydown', onKey);
  return () => { close({ focus: false }); strip.removeEventListener('click', onStripClick); strip.removeEventListener('keydown', onKey); };
}

// Exposed for the offline test: the words a period reads as.
export const _internal = { periodWords, spanWords, decodeWeeklyDates };
