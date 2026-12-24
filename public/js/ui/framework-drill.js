// ui/framework-drill.js — the read-only deep-dive popup for a company on the unified Framework tab.
// GLOW-OWNED. Opens from a row click: the company's five Framework criteria at 0/1/2 with the reason
// and the cited sources behind each, the Governance gate, and the key financials — the "full view" the
// desk asked for, in one card. Pure read-out: it scores nothing (editing stays on the Framework grid,
// reachable at #/research/framework). It renders from data the tab already has — a data/framework-rows
// row plus the funnel-fundamentals row — so it never fetches.
//
// A missing score reads "insufficient evidence", never a 0; a derived/AI reading says which it is and
// links its sources. Every string is escaped — the reasons and citations are model-produced text over
// document data.

import { escapeHtml } from '../core/dom.js';
import { kpiSectionHtml, kpiBodyHtml } from './screener-kpi-table.js';
import { guidanceSectionHtml, wireGuidance } from './management-guidance.js';
import { callGuidanceHtml, wireCallGuidance } from './call-guidance.js';
import { load as kpisLoad, loaded as kpisLoaded } from '../data/screener-kpis.js';
import { openModal } from './screener.js';
import { fmtMetric } from '../data/funnel-metrics.js';
import { isLoaded as brokersLoaded, reports as brokerReportsAll, load as brokersLoad, loadOlder as brokersLoadOlder, olderLoaded as brokersOlderLoaded } from '../data/broker-reports.js';
import { brokerDirection, mergeReports, BROKER_WINDOW_DAYS } from '../data/broker-reports-shared.js';
import { citesLine, upgradeCites, resolveConcallDoc } from './framework-cites.js';
import { renderIdeaReport, quickSheetHtml, prettyDate } from './framework-idea-view.js';
// The "Full 5-minute idea" report block: one saved copy per company, shared with the whole desk. It draws
// through renderReport below, so the one-pager view applies to saved, streamed and fallback copies alike.
import { reportBlockHtml, wireIdeaReport } from './framework-idea-report.js';
import { fundTone, isGood, isBad, scoreTone, gateTone, totalTone, levelWords, emphasizeFigures } from './framework-drill-tone.js';
import { historyChipAttrs, wireMetricHistory } from './metric-history.js';
import { thumbHtml, wireThumbs } from './idea-thumb.js';
import { applyAiToRow } from '../data/framework-rows.js';
import { readAnswer as readFwAnswer, generateAnswer as generateFwAnswer, inflightFor as fwAnswerInflight, shareable as fwShareable, normTicker, announceAnswer, newerAnswer } from '../data/framework-answer.js';

// Confidence reads as a word plus a three-step meter, so low / medium / high can be told apart at a
// glance down the column. An unrecognised word keeps the word and draws no meter.
const CONF_LEVEL = { low: 1, medium: 2, high: 3 };
const confWord = (c) => {
  if (!c) return '';
  const level = CONF_LEVEL[String(c).toLowerCase()] || 0;
  const meter = level ? `<span class="fwd-conf-meter" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= level ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
  const word = String(c).charAt(0).toUpperCase() + String(c).slice(1);
  return `<span class="fwd-conf"${level ? ` data-level="${level}"` : ''}>${meter}${escapeHtml(word)} confidence</span>`;
};

// Draw the model's markdown report as the 5-Minute Idea one-pager (./framework-idea-view.js: two
// boxes, themed points, numbered sources). A report that cannot be read that way goes through Ask
// Research's DOM-based renderer as before; never innerHTML — this is model-produced text. Display
// only: the company is read off the popup (`data-fwd-ticker`) so callers keep the 3-argument call.
function renderReport(out, text, streaming) {
  try {
    const ticker = out?.closest?.('[data-fwd-ticker]')?.dataset.fwdTicker || '';
    renderIdeaReport(out, text, { streaming: !!streaming, resolve: reportSourceResolver(ticker) });
  } catch { if (out) out.textContent = String(text || ''); }
  // The user (17 Dec 2026): sources go LAST in the 5-Minute Idea. The report draws its numbered list at
  // the foot of its own sheet, but The numbers, What the Street says and Company KPIs follow the sheet,
  // so the list is moved to the end of the whole view after every paint.
  try {
    const end = out?.closest?.('.fwd-idea')?.querySelector('[data-fwd-sources-end]');
    if (end) { const list = out.querySelector('.fwi-sources'); end.replaceChildren(...(list ? [list] : [])); }
  } catch { /* the list simply stays where the report drew it */ }
}

// Which of a report's "[Dashboard: …]" citations can be opened, and where (G2 — "make the citation
// numbers clickable"). A con-call citation dated to a call opens that call's document when the con-call
// feed this app holds settles exactly one for the company on that date — the same exact-document rule as
// the Framework view's sources (`resolveConcallDoc` in ./framework-cites.js: two documents, or a
// same-date row with no document key, is never a guess); otherwise it opens the Con-call tab on the
// company. Every OTHER source the writer cites (broker reports, announcements, news, exchange filings,
// earnings, chatter, insider trades) opens that company on the matching research tab, in the route
// format the rest of the app uses (`#/research/<tab>?company=X`). A source with no per-company tab —
// the reproduced Screener fundamentals block — stays plain text with its hover note, never a link that
// goes nowhere (a dead citation is what the desk read as broken).
const REPORT_SOURCE_TABS = [
  [/broker/i, 'ai-insights', 'broker reports'],
  [/announc/i, 'corp-announcements', 'exchange announcements'],
  [/\b(?:nse|bse)\b|filing/i, 'nse-filings', 'exchange filings'],
  [/news/i, 'news', 'news'],
  [/chatter|telegram|forum|social/i, 'public-chatter', 'public chatter'],
  [/insider|bulk|block|promoter/i, 'insider-trades', 'insider & bulk/block deals'],
  [/earning|result/i, 'earnings-hub', 'reported earnings'],
];
function reportSourceResolver(ticker) {
  const t = String(ticker || '').toUpperCase();
  return ({ name, date }) => {
    if (!t) return null;
    const n = String(name || '');
    if (/con-?call|earnings[- ]?call/i.test(n)) {
      const tab = { href: `#/research/concall?company=${encodeURIComponent(t)}`, title: `Open ${t} on the Con-call tab` };
      if (!date) return tab;
      const { url } = resolveConcallDoc(t, date);
      return url ? { href: url, title: `Opens the ${prettyDate(date)} earnings-call document` } : tab;
    }
    for (const [re, tab, what] of REPORT_SOURCE_TABS) {
      if (re.test(n)) return { href: `#/research/${tab}?company=${encodeURIComponent(t)}`, title: `See ${t}’s ${what} on the dashboard` };
    }
    return null; // Screener fundamentals and any unrecognised source: hover note, no link.
  };
}

// Cited sources are drawn by ./framework-cites.js — one renderer for both Framework popups.

const SOURCE_TAG = { typed: 'desk', ai: 'AI read', auto: 'proxy' };

function scoreDot(v, small = false) {
  const sm = small ? ' fwd-dot-sm' : '';
  if (v === null || v === undefined) return `<span class="fwd-dot fwd-dot-na${sm}" title="Insufficient evidence to score this yet">—</span>`;
  const cls = v === 2 ? 'fwd-dot-2' : v === 1 ? 'fwd-dot-1' : 'fwd-dot-0';
  return `<span class="fwd-dot ${cls}${sm}" title="Scores ${v} of 2">${v}</span>`;
}

// What each criterion reads as, at a glance: the score in its colour (2 green, 1 amber, 0 red), the
// desk's own rubric words for that score, and the reason with its figures in bold. The tone is the
// score itself — nothing here judges the reason text, which is model-produced and only escaped.

function criterionRow(crit, row, ticker) {
  const v = row ? row.scores[crit.key] : null;
  const src = row ? row.source[crit.key] : null;
  const reason = src === 'ai' ? (row.aiBasis[crit.key] || '') : src === 'auto' ? (row.autoBasis[crit.key] || '') : (row.rationale?.[crit.key] || '');
  const conf = src === 'ai' ? row.aiConfidence?.[crit.key] : null;
  const cites = src === 'ai' ? (row.aiCitations?.[crit.key] || []) : [];
  const tag = src ? `<span class="fwd-src fwd-src-${src}">${SOURCE_TAG[src] || src}</span>` : '';
  const level = levelWords(crit, v);
  return `<section class="fwd-crit" data-tone="${scoreTone(v)}" data-fwd-crit="${escapeHtml(crit.key)}" tabindex="-1">
    <div class="fwd-crit-mark">${scoreDot(v)}</div>
    <div class="fwd-crit-main">
      <div class="fwd-crit-head"><h4>${escapeHtml(crit.label)}</h4><span class="fwd-crit-meta">${tag}${conf ? confWord(conf) : ''}</span></div>
      ${crit.question ? `<p class="fwd-q">${escapeHtml(crit.question)}</p>` : ''}
      ${level ? `<p class="fwd-verdict">${escapeHtml(level)}</p>` : ''}
      ${reason ? `<p class="fwd-reason">${emphasizeFigures(reason)}</p>` : '<p class="fwd-reason fwd-muted">No reading yet — the evidence has not been read for this criterion.</p>'}
      ${citesLine(cites, { ticker })}
    </div>
  </section>`;
}

// Client call, 10 Dec 2026: the DCF figures "redirect to that dashboard, and we can do the DCF on any
// company we want". The link is drawn only where the site knows the DCF dashboard's client address
// (window.GLOW_DCF_DASHBOARD_URL, an https address) and the company has a ticker; it opens that company.
export function dcfDashHref(ticker, base = globalThis.GLOW_DCF_DASHBOARD_URL) {
  const t = String(ticker || '').trim().toUpperCase();
  if (!t || typeof base !== 'string' || !/^https:\/\/[^\s#]+$/i.test(base.trim())) return null;
  if (/\.workers\.dev(?:\/|$)/i.test(base)) return null;   // never a deployment link on a client surface
  return `${base.trim().replace(/\/?$/, '/')}#${encodeURIComponent(t)}`;
}
function dcfDashLink(fund) {
  const href = dcfDashHref(fund?.ticker);
  return href ? `<p class="fwd-foot fwd-foot-tight"><a class="fwd-dcf-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">Open ${escapeHtml(String(fund.ticker).toUpperCase())} in the DCF dashboard ↗</a></p>` : '';
}

function financialsStrip(fund) {
  if (!fund) return '';
  // A chip is green or red only where the 5-Minute Idea's own quick-read rule already calls that
  // figure a strength or one to watch (ui/framework-drill-tone.js); everything else stays neutral.
  const chip = (key, label, fmt) => {
    const v = fund[key];
    if (v === null || v === undefined) return '';
    const txt = fmt === 'cr' ? fmtMetric('marketCapCr', v)
      : fmt === 'pct' ? `${v}%`
      : fmt === 'pctSigned' ? `${v > 0 ? '+' : ''}${v}%`
      : fmt === 'x' ? `${v}×`
      : fmt === 'rs' ? `₹${Math.round(v).toLocaleString('en-IN')}`
      : String(v);
    const { tone, rule } = fundTone(key, v);
    // A chip with a symbol behind it is a button that opens the figure's history (ui/metric-history.js).
    const hist = historyChipAttrs(fund, key);
    const el = hist ? 'button' : 'div';
    const tag = `${el}${hist ? ` type="button"${hist}` : ''}`;
    if (!tone) return `<${tag} class="fwd-fchip"><span>${escapeHtml(label)}</span><b>${escapeHtml(txt)}</b></${el}>`;
    const word = tone === 'positive' ? 'A strength' : 'One to watch';
    return `<${tag} class="fwd-fchip" data-tone="${tone}" title="${escapeHtml(`${word} on the quick read — ${rule}`)}"><span>${escapeHtml(label)}<i class="fwd-fmark" aria-hidden="true">${tone === 'positive' ? '+' : '–'}</i></span><b>${escapeHtml(txt)}</b><span class="sr-only">${word.toLowerCase()}</span></${el}>`;
  };
  const chips = [
    chip('marketCapCr', 'Mkt cap', 'cr'),
    chip('roce', 'ROCE', 'pct'),
    chip('roe', 'ROE', 'pct'),
    chip('salesGrowth3y', 'Sales 3Y', 'pct'),
    chip('profitVar3y', 'Profit 3Y', 'pct'),
    chip('debtToEquity', 'D/E', 'x'),
    chip('cashConversionPct', 'Cash conv', 'pct'),
    chip('pe', 'P/E', 'x'),
    chip('pb', 'P/B', 'x'),
    chip('divYieldPct', 'Div Y', 'pct'),
    // Derived (data/dcf.js), present only where a P/E and price let it be computed. The forward DCF
    // (fair value + upside) and the REVERSE DCF (the annual earnings growth today's price is paying
    // for, over 10 years) — the founder reads the reverse figure, so it stays on the detailed report.
    chip('dcfFairValue', 'DCF fair value', 'rs'),
    chip('dcfUpsidePct', 'DCF upside', 'pctSigned'),
    chip('dcfImpliedGrowthPct', 'DCF implied growth', 'pct'),
    // E1 — the desk's own DCF dashboard, reproduced beside our transparent model (never blended with it).
    chip('dcfDashFair', 'DCF dashboard fair value', 'rs'),
    chip('dcfDashUpsidePct', 'DCF dashboard upside', 'pctSigned'),
  ].filter(Boolean).join('');
  if (!chips) return '';
  const dcfNote = fund.dcfUpsidePct != null
    ? '<p class="fwd-foot fwd-foot-tight">DCF fair value &amp; upside are a transparent model off the company’s own earnings and 3-year growth (12% discount, conservative capped growth) — a guide, not a price target.</p>'
    : '';
  const dashNote = fund.dcfDashFair != null
    ? `<p class="fwd-foot fwd-foot-tight">DCF dashboard figures are the desk’s DCF dashboard’s own (${fund.dcfDashMethod === 'ddm' ? 'a dividend model, used for financials' : 'a full cash-flow DCF'}), rebuilt weekly; its upside is against its price of ₹${escapeHtml(Math.round(fund.dcfDashPrice || 0).toLocaleString('en-IN'))} on ${fund.dcfDashBuiltAt ? escapeHtml(new Date(fund.dcfDashBuiltAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })) : 'its build date'}.</p>`
    : '';
  return `<div class="fwd-sh">The numbers</div><div class="fwd-fchips">${chips}</div>${dcfNote}${dashNote}${dcfDashLink(fund)}`;
}

// A compact look at revenue and net profit over the years the company has filed — the "how has it
// trended" view the desk asked for, the same trajectory the AI-Insights one-pager shows, drawn here
// from the funnel row's OWN annual series (₹ Cr, Screener). Deterministic: nothing modelled, nothing
// forecast. A series of fewer than three years is left out rather than drawn as a line of two points.
const fFinite = (n) => typeof n === 'number' && Number.isFinite(n);
function sparkPath(series) {
  const s = (series || []).filter(fFinite);
  if (s.length < 2) return null;
  const lo = Math.min(...s), hi = Math.max(...s), span = hi - lo || 1;
  const W = 132, H = 30;
  const d = s.map((v, i) => `${i ? 'L' : 'M'}${((i / (s.length - 1)) * W).toFixed(1)} ${(H - 2 - ((v - lo) / span) * (H - 4)).toFixed(1)}`).join(' ');
  return { d, W, H, up: s[s.length - 1] >= s[0] };
}
function trajRow(label, series) {
  const s = (series || []).filter(fFinite);
  if (s.length < 3) return '';
  const p = sparkPath(series);
  const first = s[0], last = s[s.length - 1];
  const spark = p ? `<svg class="fwd-spark fwd-spark-${p.up ? 'up' : 'down'}" viewBox="0 0 ${p.W} ${p.H}" preserveAspectRatio="none" aria-hidden="true"><path d="${p.d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>` : '';
  return `<div class="fwd-traj">
    <div class="fwd-traj-head"><span class="fwd-traj-lab">${escapeHtml(label)}</span><b class="fwd-traj-now">${escapeHtml(fmtMetric('marketCapCr', last))}</b></div>
    ${spark}
    <div class="fwd-traj-span">${s.length} yrs · ${escapeHtml(fmtMetric('marketCapCr', first))} → ${escapeHtml(fmtMetric('marketCapCr', last))} <span class="fwd-traj-dir-${p && p.up ? 'up' : 'down'}">${p && p.up ? '↑' : '↓'}</span></div>
  </div>`;
}
function trajectoryBlock(fund) {
  if (!fund) return '';
  const rows = [trajRow('Revenue', fund.revenueSeries), trajRow('Net profit', fund.patSeries)].filter(Boolean).join('');
  if (!rows) return '';
  return `<div class="fwd-sh">The trajectory</div><div class="fwd-trajs">${rows}</div>
    <p class="fwd-foot fwd-foot-tight">Annual revenue &amp; net profit (₹ Cr) from Screener — the trend over the years filed, not a forecast.</p>`;
}

// G8 + G4 — the 5-Minute Idea's ONE numbers section. The canonical screen metrics (each chip opens its
// own history, ui/metric-history.js) and, beneath them, the revenue & net-profit TREND over the filed
// years. It is placed right under the report so the numbers read together rather than split above and
// below the broker table. The operational KPIs the report itself names (occupancy, RevPAR, a one-off
// tax credit) have no captured history, so they stay in the report's own tiles with no trend line — an
// honest gap, never a faked one.
function numbersSection(fund) {
  if (!fund) return '';
  const strip = financialsStrip(fund);
  const rows = [trajRow('Revenue', fund.revenueSeries), trajRow('Net profit', fund.patSeries)].filter(Boolean).join('');
  const trend = rows
    ? `<div class="fwd-trend-lab">Revenue &amp; net-profit trend</div><div class="fwd-trajs">${rows}</div>
       <p class="fwd-foot fwd-foot-tight">Annual revenue &amp; net profit (₹ Cr, Screener) — the trend over the years filed, not a forecast. Each metric chip above opens its own history.</p>`
    : '';
  if (!strip && !trend) return '';
  return `<div class="fwd-numbers">${strip}${trend}</div>`;
}

function totalBadge(row, criteriaLen) {
  if (!row || (!row.scoredCount && !row.gate)) return '<span class="fwd-total fwd-total-na" title="Not scored yet">— / 10</span>';
  if (row.gate === 'fail') return '<span class="fwd-total fwd-total-fail" title="Governance fail — disqualified whatever the total">Gov ✕</span>';
  const cls = row.total >= 7 ? 'fwd-total-hi' : row.total >= 4 ? 'fwd-total-mid' : 'fwd-total-lo';
  const part = row.scoredCount < criteriaLen ? ` <small>(${row.scoredCount}/${criteriaLen} scored)</small>` : '';
  return `<span class="fwd-total ${cls}">${row.total}<small>/${row.max}</small>${part}</span>`;
}

function gateBlock(row, ticker) {
  if (!row) return '';
  const g = row.gate;
  const word = g === 'pass' ? 'Pass' : g === 'fail' ? 'Fail' : 'Not judged yet';
  const cls = g === 'pass' ? 'fwd-gate-pass' : g === 'fail' ? 'fwd-gate-fail' : 'fwd-gate-na';
  const glyph = g === 'pass' ? '✓' : g === 'fail' ? '✕' : '?';
  const src = row.gateSource ? `<span class="fwd-src fwd-src-${row.gateSource}">${SOURCE_TAG[row.gateSource] || row.gateSource}</span>` : '';
  const reason = row.gateBasis ? `<p class="fwd-reason">${emphasizeFigures(row.gateBasis)}</p>` : '';
  return `<section class="fwd-gate-block ${cls}" data-tone="${gateTone(g)}" data-fwd-crit="governance" tabindex="-1">
    <div class="fwd-crit-mark"><span class="fwd-gate-mark" aria-hidden="true">${glyph}</span></div>
    <div class="fwd-crit-main">
      <div class="fwd-crit-head"><h4>Governance gate</h4><span class="fwd-gate">${word}</span><span class="fwd-crit-meta">${src}</span></div>
      <p class="fwd-q">A Governance fail disqualifies the company whatever its criterion total.</p>
      ${reason}${citesLine(row.gateCitations, { ticker })}
    </div>
  </section>`;
}

// Every criterion and the gate in one line at the top, each in its colour — the whole read before
// the detail. A chip jumps to its section below; it adds no figure the sections do not carry.
function scorecard(criteria, row) {
  if (!row || (!row.scoredCount && !row.gate) || !(criteria || []).length) return '';
  const chips = criteria.map((c) => {
    const v = row.scores[c.key];
    const said = v === null || v === undefined ? 'not scored yet' : `${v} of 2`;
    return `<button type="button" class="fwd-sc" data-tone="${scoreTone(v)}" data-fwd-jump="${escapeHtml(c.key)}" aria-label="${escapeHtml(`${c.label}: ${said}`)}">${scoreDot(v, true)}<span>${escapeHtml(c.label)}</span></button>`;
  });
  const g = row.gate;
  const gMark = g === 'pass' ? '<span class="fwd-dot fwd-dot-2 fwd-dot-sm">✓</span>' : g === 'fail' ? '<span class="fwd-dot fwd-dot-0 fwd-dot-sm">✕</span>' : '<span class="fwd-dot fwd-dot-na fwd-dot-sm">—</span>';
  const gSaid = g === 'pass' ? 'pass' : g === 'fail' ? 'fail' : 'not judged yet';
  chips.push(`<button type="button" class="fwd-sc" data-tone="${gateTone(g)}" data-fwd-jump="governance" aria-label="Governance gate: ${gSaid}">${gMark}<span>Governance</span></button>`);
  return `<nav class="fwd-scorecard" aria-label="Jump to a criterion">${chips.join('')}</nav>`;
}

// ---- The "5-Minute Idea" view ------------------------------------------------------------------
// A grounded quick read, composed from what the tab already holds — the framework AI answers, the
// company's fundamentals and recent broker reports. No fetch, nothing invented. The deeper written
// report (reading con-calls, announcements, news too) is generated on demand by the AI, below.

const critReason = (row, key) => {
  const src = row.source[key];
  return src === 'ai' ? (row.aiBasis[key] || '') : src === 'auto' ? (row.autoBasis[key] || '') : (row.rationale?.[key] || '');
};

// The quick read's thresholds live in ui/framework-drill-tone.js (FUND_RULES) so "The numbers" chips
// colour from the very same rules: a figure listed here is the figure painted green or red there.
const likeFund = (f) => [
  isGood('roce', f.roce) && `High return on capital — ROCE ${f.roce}%`,
  isGood('roe', f.roe) && `Strong ROE ${f.roe}%`,
  isGood('salesGrowth3y', f.salesGrowth3y) && `3-yr sales growth ${f.salesGrowth3y}%`,
  isGood('profitVar3y', f.profitVar3y) && `3-yr profit growth ${f.profitVar3y}%`,
  isGood('debtToEquity', f.debtToEquity) && `Low debt — D/E ${f.debtToEquity}×`,
  isGood('cashConversionPct', f.cashConversionPct) && `Good cash conversion ${f.cashConversionPct}%`,
  isGood('divYieldPct', f.divYieldPct) && `Dividend yield ${f.divYieldPct}%`,
].filter(Boolean);

const watchFund = (f) => [
  isBad('debtToEquity', f.debtToEquity) && `High leverage — D/E ${f.debtToEquity}×`,
  isBad('pe', f.pe) && `Expensive on earnings — P/E ${f.pe}×`,
  isBad('cashConversionPct', f.cashConversionPct) && `Weak cash conversion ${f.cashConversionPct}%`,
  isBad('salesGrowth3y', f.salesGrowth3y) && `Sales shrank over 3 yrs — ${f.salesGrowth3y}%`,
  isBad('profitVar3y', f.profitVar3y) && `Profit fell over 3 yrs — ${f.profitVar3y}%`,
].filter(Boolean);

// "What the Street says" — the brokers' own calls on this company, as the valuation TABLE the desk
// asked for: recommendation, target, upside and the revenue-growth / EPS a broker STATED, one row per
// broker (digest and standalone folded, newest first), each row the broker's own latest note and a
// link to the post it was read from. Nothing is modelled, averaged or derived — it is the Street's
// view, not the desk's; a missing figure is an em dash whose title says so, never a 0. This mirrors
// the AI-Insights tab's broker table (js/tabs/ai-insights.js), sharing its data rules through
// broker-reports-shared.js; the markup is the fwd-* namespace so the popup needs no tab CSS.
function brokerStatedCell(value, fromPdf) {
  if (value) {
    const src = fromPdf ? 'Read from the broker’s PDF report, verbatim' : 'Stated in the broker’s post, verbatim';
    return `<td class="fwd-brk-fig"><span title="${escapeHtml(src)}">${escapeHtml(String(value))}</span></td>`;
  }
  return '<td class="fwd-brk-fig"><span class="fwd-brk-na" title="Not stated in the post, and its PDF report has not been read">—</span></td>';
}

// G6 — the broker's FORWARD EPS. The desk asked to replace a single EPS point with "EPS CAGR FY26→FY28/29
// … and the number of brokers behind the range" (client, 40:46). The CAGR is read from the broker's own
// PDF (broker-reports: epsCagr, 'stated' where the broker printed the CAGR, 'derived' where it is
// compounded from the broker's own FY-labelled EPS series) — never modelled by the desk. Where no forward
// series was captured, the broker's single stated EPS point is shown, as before.
const fy2 = (y) => `FY${String(y).slice(2)}`;
const fmtSignedPct = (p) => `${p > 0 ? '+' : ''}${Number(p).toFixed(1)}%`;
const epsNum = (v) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: 1 });

// A single numeric EPS point out of a broker's verbatim string ("EPS 22.4"), or null for a revision /
// growth phrase ("cut EPS estimates", "EPS growth of 20%") that is not an EPS value.
function epsPoint(s) {
  if (!s || /\b(?:cagr|growth|cut|rais|lower|trim|revis|hike|upgrade|downgrade)\b/i.test(String(s))) return null;
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(String(s));
  if (!m) return null;
  const v = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(v) && v > 0 ? v : null;
}

function epsSeriesText(series) {
  if (!series || typeof series !== 'object') return '';
  return Object.keys(series).sort().map((y) => `${fy2(Number(y))} ₹${epsNum(series[y])}`).join(' · ');
}

// The EPS cell: the forward CAGR where the broker printed/implies one (toned by sign, the series in the
// title), else the single verbatim EPS point, else an em dash.
function brokerEpsCell(r) {
  const c = r.epsCagr;
  if (c && Number.isFinite(c.pct)) {
    const span = `${fy2(c.from)}→${fy2(c.to)}`;
    const tone = c.pct > 0 ? 'good' : c.pct < 0 ? 'bad' : '';
    const how = c.kind === 'stated'
      ? `The broker printed this EPS CAGR${r.epsLine ? `: “${r.epsLine}”` : ''}`
      : `Compounded from the broker’s own forward EPS${epsSeriesText(r.epsSeries) ? ` — ${epsSeriesText(r.epsSeries)}` : ''}${r.epsLine ? ` (“${r.epsLine}”)` : ''}`;
    return `<td class="fwd-brk-fig"><span class="fwd-brk-cagr ${tone}" title="${escapeHtml(how)}">${escapeHtml(fmtSignedPct(c.pct))} <small>${escapeHtml(span)}</small></span></td>`;
  }
  return brokerStatedCell(r.eps, r.figuresFromPdf);
}

// The one-line EPS consensus above the table — a forward CAGR with the number of brokers behind it, or,
// until the forward series is captured, the brokers' single EPS points. Incomparable point values (a
// face-value difference makes ₹5 and ₹234 not a range) are never spread into one range.
function streetEpsClause(list) {
  const cagrs = list.map((r) => r.epsCagr).filter((c) => c && Number.isFinite(c.pct));
  if (cagrs.length) {
    const pcts = cagrs.map((c) => c.pct);
    const lo = Math.min(...pcts), hi = Math.max(...pcts);
    const spans = [...new Set(cagrs.map((c) => `${fy2(c.from)}→${fy2(c.to)}`))];
    const range = lo === hi ? fmtSignedPct(lo) : `${fmtSignedPct(lo)} to ${fmtSignedPct(hi)}`;
    const span = spans.length === 1 ? ` (${spans[0]})` : ' (FY spans vary — see table)';
    return `forward EPS CAGR ${range}${span} · ${cagrs.length} broker${cagrs.length > 1 ? 's' : ''}`;
  }
  const pts = list.map((r) => epsPoint(r.eps)).filter((v) => v != null);
  if (pts.length) {
    const lo = Math.min(...pts), hi = Math.max(...pts);
    const body = pts.length === 1 || lo === hi ? `₹${epsNum(pts[0])}`
      : hi / lo < 3 ? `₹${epsNum(lo)}–₹${epsNum(hi)}` : 'estimates vary — see table';
    return `EPS estimate${pts.length > 1 ? 's' : ''} ${body} · ${pts.length} broker${pts.length > 1 ? 's' : ''} (single-year, not yet a captured forward series)`;
  }
  return '';
}

function brokerRow(r) {
  const dir = brokerDirection(r), tone = dir === 'positive' ? 'good' : dir === 'negative' ? 'bad' : '';
  const rec = r.kind === 'initiation'
    ? `<span class="fwd-brk-rec init" title="Initiated coverage">INITIATE${r.rating ? ` · ${escapeHtml(r.rating)}` : ''}</span>`
    : r.rating ? `<span class="fwd-brk-rec ${tone}">${escapeHtml(r.rating)}</span>`
    : '<span class="fwd-brk-na" title="No rating word in the post">—</span>';
  const prev = r.previous?.rating
    ? `<div class="fwd-brk-prev" title="The same broker’s previous rated report">was ${escapeHtml(r.previous.rating)}${r.previous.target != null ? ` · TP ₹${Number(r.previous.target).toLocaleString('en-IN')}` : ''} · ${escapeHtml(prettyDate(String(r.previous.publishedAt).slice(0, 10)))}</div>`
    : '';
  const target = r.target != null ? `₹${Number(r.target).toLocaleString('en-IN')}` : '<span class="fwd-brk-na" title="No target printed in the post">—</span>';
  const upside = r.upsidePct != null
    ? `<span class="${r.upsidePct < 0 ? 'bad' : r.upsidePct > 0 ? 'good' : ''}">${r.upsidePct < 0 ? '' : '+'}${escapeHtml(String(r.upsidePct))}%</span>`
    : '<span class="fwd-brk-na">—</span>';
  const note = r.points ? `<div class="fwd-brk-note">${escapeHtml(String(r.points))}</div>` : '';
  const href = /^https:\/\//i.test(String(r.url || '')) ? r.url : null;
  // The notes are posts in a Telegram research channel, so the link opens Telegram — which asks for a
  // Telegram sign-in to open the PDF (client call, 10 Dec 2026). Said on the link, not left to surprise.
  const tg = href && /^https:\/\/t\.me\//i.test(href);
  const name = href
    ? `<a class="fwd-brk-bname" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="Open ${escapeHtml(r.broker)}’s note ↗${tg ? ' — opens in Telegram (a Telegram sign-in opens the PDF)' : ''}">${escapeHtml(r.broker)}</a>${tg ? '<span class="fwd-brk-tg" aria-hidden="true" title="Opens in Telegram">TG</span>' : ''}`
    : `<span class="fwd-brk-bname">${escapeHtml(r.broker)}</span>`;
  return `<tr class="fwd-brk-row ${tone}">
    <td class="fwd-brk-broker">${name}${note}</td>
    <td class="fwd-brk-date">${escapeHtml(prettyDate(String(r.publishedAt).slice(0, 10)))}</td>
    <td class="fwd-brk-reccell">${rec}${prev}</td>
    <td class="fwd-brk-tp">${target}</td>
    <td class="fwd-brk-up">${upside}</td>
    ${brokerStatedCell(r.revGrowth, r.figuresFromPdf)}
    ${brokerEpsCell(r)}
  </tr>`;
}

// The body of the Street block: reading / none-captured / the table. Returned on open and again by the
// mount once the broker feed has loaded, so the block never silently vanishes on a company whose
// brokers simply had not been read when the popup opened.
function streetTable(ticker, name) {
  if (!brokersLoaded()) return '<p class="fwd-idea-note" data-fwd-street-note>Reading broker reports…</p>';
  const mine = brokerReportsAll().filter((r) => r.ticker === ticker && r.url && r.publishedAt);
  const list = mergeReports(mine).sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)) || String(b.id).localeCompare(String(a.id)));
  if (!list.length) return `<p class="fwd-idea-note" data-fwd-street-note>No broker report naming ${escapeHtml(name || 'this company')} came through the research channel in the last ${BROKER_WINDOW_DAYS} days.</p>`;
  const pos = list.filter((r) => brokerDirection(r) === 'positive').length;
  const neg = list.filter((r) => brokerDirection(r) === 'negative').length;
  // G6b — the broker COUNT read as a confidence signal: two brokers is a thin, concentrated view;
  // many is a broad consensus. The desk asked for this explicitly ("2 brokers vs 10 brokers").
  const strength = list.length <= 2 ? 'thin — a concentrated view' : list.length >= 6 ? 'broad consensus' : 'moderate coverage';
  const targets = list.map((r) => r.target).filter((t) => Number.isFinite(t));
  const tRange = targets.length >= 2 && Math.min(...targets) !== Math.max(...targets)
    ? ` · targets ₹${Math.min(...targets).toLocaleString('en-IN')}–₹${Math.max(...targets).toLocaleString('en-IN')}` : '';
  const consensus = `${list.length} broker${list.length > 1 ? 's' : ''} (${strength}) in the last ${BROKER_WINDOW_DAYS} days${pos ? ` · ${pos} positive` : ''}${neg ? ` · ${neg} cautious` : ''}${tRange} · each broker’s own words`;
  // G6 — the EPS consensus line: a forward CAGR with the broker count, or the brokers' single EPS points.
  const epsClause = streetEpsClause(list);
  const epsLine = epsClause ? `<p class="fwd-street-eps" data-fwd-street-eps><span class="fwd-street-eps-lab">Street EPS</span>${escapeHtml(epsClause)}</p>` : '';
  const rows = list.slice(0, 10).map(brokerRow).join('');
  const extra = list.length - 10;
  const more = extra > 0 ? `<p class="fwd-foot fwd-foot-tight">+${extra} more broker report${extra > 1 ? 's' : ''} in the window.</p>` : '';
  return `<p class="fwd-idea-note" data-fwd-street-note>${escapeHtml(consensus)}</p>
    ${epsLine}
    <div class="fwd-brk-wrap" role="region" tabindex="0" aria-label="Broker calls" data-table-scroll>
      <table class="fwd-brk-tbl">
        <thead><tr>
          <th scope="col">Broker</th><th scope="col">Report date</th><th scope="col">Recommendation</th>
          <th scope="col">Target</th><th scope="col">Upside</th><th scope="col">Revenue growth</th><th scope="col">EPS · fwd CAGR</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>${more}
    <p class="fwd-foot fwd-foot-tight">Each row is a broker’s own latest note — rating, target and upside as printed; revenue growth read verbatim. EPS shows the broker’s forward EPS CAGR where its report states or implies one (compounded from the broker’s own FY-labelled EPS; hover for the series), else its single stated EPS. Blank where neither is stated, never derived by the desk.</p>`;
}

function streetView(ticker, name) {
  if (!ticker) return '';   // no NSE symbol in our feeds → nothing to look up
  return `<section class="fwd-street"><div class="fwd-sh">What the Street says</div>
    <div data-fwd-street-body>${streetTable(ticker, name)}</div></section>`;
}

function ideaThesis(row, criteriaLen, name) {
  const who = name || 'This company';
  if (!row || (!row.scoredCount && !row.gate)) return `${who} is not scored on the desk framework yet — the quick read below is from its fundamentals and the Street.`;
  if (row.gate === 'fail') return `Governance gate fails${row.gateBasis ? ` — ${String(row.gateBasis).replace(/[.\s]+$/, '')}` : ''}. The desk treats that as a disqualifier whatever the criterion total.`;
  const band = row.total >= 7 ? 'scores well on the desk framework' : row.total >= 4 ? 'is a middling framework read' : 'is weak on the desk framework';
  const partial = row.scoredCount < criteriaLen ? `, ${row.scoredCount}/${criteriaLen} criteria scored so far` : '';
  return `${who} ${band} — ${row.total}/${row.max}${partial}.`;
}

function ideaBody({ company, criteria, row, fund, hasFull }) {
  const likesC = [], watchC = [];
  if (row) for (const c of criteria || []) {
    const v = row.scores[c.key], reason = critReason(row, c.key);
    if (v === 2) likesC.push({ label: c.label, reason });
    else if (v === 0 || v === 1) watchC.push({ label: c.label, reason, score: v });
  }
  // The quick read is drawn as the same one-pager as the AI report: each framework criterion is a
  // themed point under its score, and the fundamentals that clear (or miss) the bar are one theme.
  const crit = (score) => (o) => ({ title: o.label, points: o.reason ? [o.reason] : [], score });
  const numbers = (list) => (list.length ? [{ title: 'On the numbers', points: list }] : []);
  const quick = quickSheetHtml({
    thesis: ideaThesis(row, (criteria || []).length || 5, company.name || company.ticker),
    likes: [...likesC.map(crit(2)), ...numbers(fund ? likeFund(fund) : [])],
    dislikes: [...watchC.sort((a, b) => a.score - b.score).map((o) => crit(o.score)(o)), ...numbers(fund ? watchFund(fund) : [])],
    tone: totalTone(row),   // the total badge's own bands (ui/framework-drill-tone.js), a gate fail red
  });
  // The detailed report needs an NSE symbol — the AI writer resolves the company from it. A company
  // with no symbol in our feeds gets the quick read only.
  // F3: where a report CAN be written, the quick read starts hidden — no placeholder before Generate. The
  // report block reveals it only as a fallback (writer off, or a failed generation).
  const reportBlock = reportBlockHtml(company);
  return `<div class="fwd-idea">
    ${reportBlock}
    <div data-fwd-quick${reportBlock ? ' hidden' : ''}>${quick}</div>
    ${callGuidanceHtml(company.ticker)}
    ${numbersSection(fund)}
    ${streetView(company.ticker, company.name)}
    ${kpiSectionHtml(company.ticker, company.name)}
    ${guidanceSectionHtml(company.ticker)}
    ${hasFull ? '<button type="button" class="fwd-full" data-fwd-full>Open the hand-written research one-pager →</button>' : ''}
    <div class="fwd-sources-end" data-fwd-sources-end></div>
  </div>`;
}

// ---- On-demand AI generation of the framework answers (the "Regenerate with AI" button) ------------
// The read-out above shows each question's score from the committed AI answers or the financial proxy. This
// control reads the company's OWN documents (con-calls, broker notes, filings, financials) and writes the
// five answers freshly with the model, saving them for the whole desk (worker/framework-answer.mjs).

const dateShort = (iso) => {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return 'earlier';
  try { return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }); }
  catch { return 'earlier'; }
};

// The AI-answers footnote under the framework read — who read what, and that the desk's score wins.
function aiFootnote(row) {
  return row?.aiAnsweredAt
    ? `<p class="fwd-foot">AI answers read ${escapeHtml(String(row.aiAnsweredAt).slice(0, 10))}${row.aiModel ? ` · ${escapeHtml(row.aiModel)}` : ''}. Each answer is the AI's reading of the company's own documents; the desk's score always wins. Score or override on the Framework grid.</p>`
    : '<p class="fwd-foot">Scores are an AI read of the company\'s documents where available, a financial proxy otherwise. Generate detailed answers above, or score/override on the Framework grid.</p>';
}

// The framework panel's repaintable body — everything that changes when a fresh AI answer lands. The
// "Regenerate with AI" control sits ABOVE this and is wired once, never repainted.
function frameworkBody(criteria, row, fund, company) {
  // "The numbers", "The trajectory" and the "AI answers read…" footer were removed from the drill at
  // the desk's request (not needed here). The 5-Minute Idea popup keeps its own financials strip.
  void fund;
  return `${scorecard(criteria, row)}
    ${(criteria || []).map((c) => criterionRow(c, row, company.ticker)).join('')}
    ${gateBlock(row, company.ticker)}`;
}

// Draw and wire the "Regenerate with AI" control into [data-fwd-regen-ai]. `applyAnswer(aiRec)` merges a
// fresh answer into the live row and repaints the panel (the caller owns the row + repaint). A company with
// no NSE symbol gets no control — the model resolves the company from its symbol.
function wireRegenerateAnswers(root, { company, hasAi, row }, applyAnswer) {
  const control = root.querySelector('[data-fwd-regen-ai]');
  if (!control) return;
  const ticker = normTicker(company?.ticker || '');
  if (!ticker || !fwShareable(ticker)) { control.remove(); return; }
  const alive = () => control.isConnected;
  let unsubscribe = null, pollTimer = null, hadAnswer = !!hasAi;
  const stopPoll = () => { if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; } };
  const idleLabel = () => (hadAnswer ? 'Regenerate with AI' : 'Generate with AI');

  const paint = (label, { busy = false, two = false, status = '', tone = '' } = {}) => {
    control.innerHTML = `<div class="fwd-regen-row">
        <button type="button" class="fwd-regen-btn${busy ? ' fwd-regen-busy' : ''}${two ? ' fwd-regen-armed' : ''}" data-fwd-regen-btn${busy ? ' disabled aria-disabled="true"' : ''}>${busy ? '<span class="fwd-regen-spin" aria-hidden="true"></span>' : '<span class="fwd-regen-ic" aria-hidden="true">✦</span>'}${escapeHtml(label)}</button>
        <span class="fwd-regen-status"${tone ? ` data-report-tone="${tone}"` : ''} role="status" aria-live="polite">${escapeHtml(status)}</span>
      </div>`;
    const btn = control.querySelector('[data-fwd-regen-btn]');
    if (btn && !busy) btn.addEventListener('click', onClick);
  };
  const idle = (status = '') => { paint(idleLabel(), { status, tone: status ? 'info' : '' }); };

  // One click generates (or regenerates) and saves for the whole desk — no second "confirm" step.
  // A run already in flight for this company is reused, not doubled (generateFwAnswer dedupes on ticker).
  function onClick() { start({ force: hadAnswer }); }

  function attach(job) {
    if (unsubscribe) unsubscribe();
    paint('Generating…', { busy: true, status: 'Reading this company’s con-calls, filings and broker notes…', tone: 'busy' });
    unsubscribe = job.subscribe((j) => {
      if (!alive()) { if (unsubscribe) { unsubscribe(); unsubscribe = null; } return; }
      if (j.status === 'starting' || j.status === 'generating') {
        paint('Generating…', { busy: true, tone: 'busy',
          status: j.since ? 'Someone on the desk is generating this now — it will appear here when ready.' : 'Writing the five detailed answers — about 30 seconds. They save for the whole desk and appear here when ready; you can close this and come back.' });
        return;
      }
      if (unsubscribe) { unsubscribe(); unsubscribe = null; }
      if (j.status === 'done' && j.answer) { hadAnswer = true; applyAnswer(j.answer); idle('Updated just now · saved for the desk.'); return; }
      if (j.status === 'no-store') { paint(idleLabel(), { status: 'On-demand AI isn’t available on this deployment yet.', tone: 'info' }); return; }
      if (j.status === 'unconfigured') { paint(idleLabel(), { status: 'The AI answer writer isn’t switched on for this deployment.', tone: 'info' }); return; }
      idle(`Couldn’t generate just now${j.reason ? ` (${String(j.reason)})` : ''} — try again.`);
    });
  }

  function start({ force = false } = {}) { attach(generateFwAnswer({ ticker, name: company.name, force })); }

  const pollSaved = () => {
    stopPoll();
    pollTimer = setTimeout(async () => {
      pollTimer = null;
      if (!alive()) return;
      const read = await readFwAnswer(ticker);
      if (!alive()) return;
      if (read.status === 'found' && read.answer) { hadAnswer = true; applyAnswer(read.answer); announceAnswer(ticker, read.answer); idle('Updated just now · saved for the desk.'); }
      else if (read.status === 'none' && read.generating) pollSaved();
      else idle();
    }, 6000);
  };

  // On open: attach to a run in flight, else show any saved answer (merged in), else offer Generate.
  const running = fwAnswerInflight(ticker);
  if (running) { attach(running); return; }
  idle();
  readFwAnswer(ticker).then((read) => {
    if (!alive()) return;
    // The desk's saved answer is shown unless the row already carries a NEWER read (the daily batch
    // re-scores a company on new evidence) — an older on-demand answer must not replace a newer one.
    if (read.status === 'found' && read.answer && row?.aiAnsweredAt && newerAnswer({ answeredAt: row.aiAnsweredAt }, read.answer) !== read.answer) {
      hadAnswer = true; idle(`Showing the latest AI read · ${dateShort(row.aiAnsweredAt)}.`);
    }
    else if (read.status === 'found' && read.answer) { hadAnswer = true; applyAnswer(read.answer); idle(`Saved AI answers · generated ${dateShort(read.answer.answeredAt)}.`); }
    else if (read.status === 'none' && read.generating) { paint('Writing the answers…', { busy: true, status: 'Someone on the desk is generating this now — it will appear when ready.', tone: 'busy' }); pollSaved(); }
    // The desk's shared store holds no on-demand answer, but the panel may already be showing the
    // scheduled read's committed answers (framework-answers.json) — say so rather than "none yet".
    else if (read.status === 'none') idle(hadAnswer
      ? `Showing the scheduled AI read${row?.aiAnsweredAt ? ` of ${dateShort(row.aiAnsweredAt)}` : ''} — Regenerate re-reads the latest documents.`
      : 'No AI answers yet — Generate reads this company’s documents and saves them for the desk.');
    else idle(); // no-store / unreadable: leave the Generate button quietly; a click still works
  });
}

// Client call, 10 Dec 2026 (the 5-Minute Idea's "screen size"): the popup can fill the screen. The choice
// is remembered on this device; the modal's own size classes come back when it is switched off, and the
// next popup opened starts from the remembered choice.
const FULL_KEY = 'glow:fwd:full:v1';
function wireFullScreen(root) {
  const btn = root.querySelector('[data-fwd-full-toggle]');
  const box = document.getElementById('modal-container');
  if (!btn || !box) return;
  const sizeClasses = [...box.classList].filter((c) => /^max-w-/.test(c) || /^my-\d/.test(c));
  const set = (on) => {
    box.classList.toggle('fwd-fullscreen', on);
    for (const c of sizeClasses) box.classList.toggle(c, !on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? '⤡' : '⤢';
    btn.title = on ? 'Exit full screen' : 'Full screen';
    btn.setAttribute('aria-label', btn.title);
  };
  let on = false;
  try { on = localStorage.getItem(FULL_KEY) === '1'; } catch {}
  set(on);
  btn.addEventListener('click', () => { on = !on; set(on); try { localStorage.setItem(FULL_KEY, on ? '1' : '0'); } catch {} });
}

/**
 * Open the deep-dive popup.
 *   company : { name, ticker, sector }
 *   criteria: framework.json's criteria (each { key, label, question })
 *   row     : the data/framework-rows row for this company (scores/source/bases/gate/total…), or null
 *   fund    : the funnel-fundamentals row for this ticker, or null
 *   onOpenFull: optional () => void — when set, a "full 5-minute analysis" button calls it (e.g. the
 *               AI-Insights one-pager for a company that has one).
 */
export function openFrameworkDrill({ company, criteria, row, fund, onOpenFull }) {
  const criteriaLen = (criteria || []).length || 5;
  const sub = `${company.ticker ? escapeHtml(company.ticker) : 'No NSE symbol in the feeds here'}${company.sector ? ' · ' + escapeHtml(company.sector) : ''}`;
  const html = `<div class="fwd" data-fwd-ticker="${escapeHtml(company.ticker || '')}">
    <header class="fwd-hero">
      <div class="fwd-hero-id"><h3>${escapeHtml(company.name || company.ticker || '')}</h3><p>${sub}</p>${thumbHtml(row?.key || company.key || company.ticker)}</div>
      <div class="fwd-hero-right"><span data-fwd-total>${totalBadge(row, criteriaLen)}</span><button type="button" class="fwd-full-btn" data-fwd-full-toggle aria-pressed="false" aria-label="Full screen" title="Full screen">⤢</button><button type="button" class="fwd-x" data-modal-close aria-label="Close">×</button></div>
    </header>
    <div class="fwd-switch" role="tablist" aria-label="View">
      <button type="button" class="fwd-seg fwd-seg-on" data-fwd-view="framework" role="tab" aria-selected="true">Framework</button>
      <button type="button" class="fwd-seg" data-fwd-view="idea" role="tab" aria-selected="false">5-Minute Idea</button>
    </div>
    <div class="fwd-body">
      <div data-fwd-panel="framework">
        <div class="fwd-sh-row"><div class="fwd-sh">The framework</div><div class="fwd-hero-ai fwd-fw-ai" data-fwd-regen-ai></div></div>
        <div data-fwd-fw-body>${frameworkBody(criteria, row, fund, company)}</div>
      </div>
      <div data-fwd-panel="idea" hidden>${ideaBody({ company, criteria, row, fund, hasFull: !!onOpenFull })}</div>
    </div>
  </div>`;
  // The history panels' chart listeners are released with the popup (ui/metric-history.js).
  let disposeHistory = null, disposeThumb = null, disposeGuidance = null;
  openModal(html, { size: 'wide', onClose: () => { disposeHistory?.(); disposeHistory = null; disposeThumb?.(); disposeThumb = null; disposeGuidance?.(); disposeGuidance = null; } });
  const root = document.getElementById('modal-content') || document;
  wireFullScreen(root);
  const panels = [...root.querySelectorAll('[data-fwd-panel]')];
  const body = root.querySelector('.fwd-body');
  root.querySelectorAll('[data-fwd-view]').forEach((btn) => btn.addEventListener('click', () => {
    const view = btn.dataset.fwdView;
    root.querySelectorAll('[data-fwd-view]').forEach((b) => { const on = b.dataset.fwdView === view; b.classList.toggle('fwd-seg-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    panels.forEach((p) => { p.hidden = p.dataset.fwdPanel !== view; });
    if (body) body.scrollTop = 0;
  }));
  // The scorecard's chips jump to their section inside the popup's own scroller (never the page), and move
  // focus there so a keyboard reader lands where they asked. Re-bound after a repaint (the chips are rebuilt
  // when a fresh AI answer lands). Reduced motion jumps instantly.
  const bindJumps = () => root.querySelectorAll('[data-fwd-jump]').forEach((btn) => btn.addEventListener('click', () => {
    const target = root.querySelector(`[data-fwd-crit="${CSS.escape(btn.dataset.fwdJump)}"]`);
    if (!target || !body) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const top = body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 6;
    body.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }));
  bindJumps();
  // The full research one-pager lives in the 5-Minute Idea panel, for a company that has one.
  if (onOpenFull) root.querySelector('[data-fwd-full]')?.addEventListener('click', () => { try { onOpenFull(); } catch {} });
  // The on-demand detailed AI report in the 5-Minute Idea panel.
  wireIdeaReport(root, company, { render: renderReport });
  // The broker valuation table fills whether or not the feed was loaded when the popup opened, so the
  // "What the Street says" block never silently vanishes on a company whose brokers we hadn't read yet.
  if (company.ticker && (!brokersLoaded() || !brokersOlderLoaded())) {
    brokersLoad().then(() => brokersLoadOlder()).then(() => {
      const el = root.querySelector('[data-fwd-street-body]');
      if (el?.isConnected) el.innerHTML = streetTable(company.ticker, company.name);
    }).catch(() => {});
  }
  // G4: Screener's sector-KPI table — read on first open (the focus file and the device-cached capture).
  if (company.ticker && !kpisLoaded()) {
    kpisLoad().then(() => {
      const el = root.querySelector('[data-fwd-kpis-body]');
      if (el?.isConnected) el.innerHTML = kpiBodyHtml(company.ticker, company.name);
    }).catch(() => {});
  }
  // G24 (client call, Dec 2026): management guidance copied from Screener's own AI con-call summary —
  // on screen only, for an authorised signed-in reader, hidden until a summary is saved.
  const disposePrivate = wireGuidance(root, company);
  // 24 Dec 2026: the same two parts read from the company's own public transcript, for any company with one.
  const disposeCall = wireCallGuidance(root, company);
  disposeGuidance = () => { disposePrivate(); disposeCall(); };
  // H5: the shared 👍 "idea found via the system" mark in the header.
  disposeThumb = wireThumbs(root.querySelector('.fwd-hero') || root);
  // A con-call citation drawn before the con-call feed was held becomes its link once it is.
  upgradeCites(root);
  // Each figure in "The numbers" opens its history — fetched only when a chip is pressed.
  disposeHistory = wireMetricHistory(root, { ticker: company.ticker, name: company.name });
  // Repaint the framework read after a fresh AI answer lands (the "Regenerate with AI" button), without
  // reopening: the criterion rows, the gate, the numbers, the footnote and the total badge.
  let liveRow = row;
  const repaintFramework = (newRow) => {
    const fwBody = root.querySelector('[data-fwd-fw-body]');
    if (fwBody) { fwBody.innerHTML = frameworkBody(criteria, newRow, fund, company); upgradeCites(fwBody); bindJumps(); }
    const totalEl = root.querySelector('[data-fwd-total]');
    if (totalEl) totalEl.innerHTML = totalBadge(newRow, criteriaLen);
  };
  const applyAnswer = (aiRec) => { if (!aiRec) return; liveRow = applyAiToRow(liveRow, criteria, aiRec); repaintFramework(liveRow); };
  wireRegenerateAnswers(root, { company, hasAi: !!row?.aiAnsweredAt, row }, applyAnswer);
}
