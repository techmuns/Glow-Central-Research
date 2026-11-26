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
import { openModal } from './screener.js';
import { fmtMetric } from '../data/funnel-metrics.js';
import { isLoaded as brokersLoaded, reports as brokerReportsAll } from '../data/broker-reports.js';
import { brokerCall, brokerDirection } from '../data/broker-reports-shared.js';
import { citesLine, upgradeCites, resolveConcallDoc } from './framework-cites.js';
import { renderIdeaReport, quickSheetHtml, prettyDate } from './framework-idea-view.js';
import { fundTone, isGood, isBad, scoreTone, gateTone, totalTone, levelWords, emphasizeFigures } from './framework-drill-tone.js';
import { historyChipAttrs, wireMetricHistory } from './metric-history.js';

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

// The detailed AI report is cached per device (a read artifact, not shared desk state) so re-opening
// a company never re-spends an AI call. localStorage, wrapped — a private window just means no cache.
const REPORT_KEY = (t) => `glow:fwd-idea:v1:${String(t || '').toUpperCase()}`;
function readReportCache(t) { try { const v = JSON.parse(localStorage.getItem(REPORT_KEY(t)) || 'null'); return v && v.text ? v : null; } catch { return null; } }
function writeReportCache(t, text, at) { try { localStorage.setItem(REPORT_KEY(t), JSON.stringify({ text, at: at || Date.now() })); } catch { /* private window — fine */ } }

// The report is SHARED for everyone through the Worker store (/api/framework-idea): once any reader
// generates it, every device reads it free. localStorage is kept only as a fast, offline-friendly
// mirror — the shared copy is the source of truth. Both are free reads; neither runs an AI call.
const IDEA_ROUTE = 'api/framework-idea';
async function readSharedReport(t) {
  const ticker = String(t || '').trim();
  if (!ticker) return null;
  try {
    const r = await fetch(`${IDEA_ROUTE}?ticker=${encodeURIComponent(ticker)}`, { headers: { accept: 'application/json' }, cache: 'no-cache' });
    if (!r.ok) return null;
    const b = await r.json();
    const idea = b && b.ok ? b.idea : null;
    return idea && idea.text ? { text: idea.text, at: Date.parse(idea.generatedAt) || null } : null;
  } catch { return null; }
}
function writeSharedReport(t, text, model) {
  try {
    fetch(IDEA_ROUTE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticker: String(t || ''), text: String(text || ''), model: model || null }) }).catch(() => {});
  } catch { /* best effort — the local mirror still holds it */ }
}
const shortDate = (ts) => { try { return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' }); } catch { return ''; } };

// Draw the model's markdown report as the 5-Minute Idea one-pager (./framework-idea-view.js: two
// boxes, themed points, numbered sources). A report that cannot be read that way goes through Ask
// Research's DOM-based renderer as before; never innerHTML — this is model-produced text. Display
// only: the company is read off the popup (`data-fwd-ticker`) so callers keep the 3-argument call.
function renderReport(out, text, streaming) {
  try {
    const ticker = out?.closest?.('[data-fwd-ticker]')?.dataset.fwdTicker || '';
    renderIdeaReport(out, text, { streaming: !!streaming, resolve: reportSourceResolver(ticker) });
  } catch { if (out) out.textContent = String(text || ''); }
}

// Which of a report's "[Dashboard: …]" citations can be opened. A con-call citation dated to a call
// opens that call's document when the con-call feed this app holds settles exactly one for the company
// on that date — the same exact-document rule as the Framework view's sources (`resolveConcallDoc` in
// ./framework-cites.js: two documents, or a same-date row with no document key, is never a guess);
// otherwise it opens the Con-call tab on the company. Anything else stays plain text.
function reportSourceResolver(ticker) {
  const t = String(ticker || '').toUpperCase();
  return ({ name, date }) => {
    if (!t || !/con-?call|earnings[- ]?call/i.test(String(name || ''))) return null;
    const tab = { href: `#/research/concall?company=${encodeURIComponent(t)}`, title: `Open ${t} on the Con-call tab` };
    if (!date) return tab;
    const { url } = resolveConcallDoc(t, date);
    return url ? { href: url, title: `Opens the ${prettyDate(date)} earnings-call document` } : tab;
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

function financialsStrip(fund) {
  if (!fund) return '';
  // A chip is green or red only where the 5-Minute Idea's own quick-read rule already calls that
  // figure a strength or one to watch (ui/framework-drill-tone.js); everything else stays neutral.
  const chip = (key, label, fmt) => {
    const v = fund[key];
    if (v === null || v === undefined) return '';
    const txt = fmt === 'cr' ? fmtMetric('marketCapCr', v) : fmt === 'pct' ? `${v}%` : fmt === 'x' ? `${v}×` : String(v);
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
  ].filter(Boolean).join('');
  if (!chips) return '';
  return `<div class="fwd-sh">The numbers</div><div class="fwd-fchips">${chips}</div>`;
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

function streetView(ticker) {
  try {
    if (!ticker || !brokersLoaded()) return '';
    const mine = brokerReportsAll().filter((r) => r.ticker === ticker && r.publishedAt);
    if (!mine.length) return '';
    const byBroker = new Map();
    for (const r of [...mine].sort((a, b) => String(a.publishedAt).localeCompare(String(b.publishedAt)))) byBroker.set(r.broker, r);
    const latest = [...byBroker.values()].sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
    const pos = latest.filter((r) => brokerDirection(r) === 'positive').length;
    const neg = latest.filter((r) => brokerDirection(r) === 'negative').length;
    const consensus = `${latest.length} broker${latest.length > 1 ? 's' : ''} in the last 30 days${pos ? ` · ${pos} positive` : ''}${neg ? ` · ${neg} cautious` : ''}`;
    const rows = latest.slice(0, 6).map((r) => {
      const dir = brokerDirection(r), tone = dir === 'positive' ? 'good' : dir === 'negative' ? 'bad' : '';
      const call = brokerCall(r);
      return `<div class="fwd-brk"><span class="fwd-brk-name">${escapeHtml(r.broker)}</span><span class="fwd-brk-call ${tone}">${call ? escapeHtml(call) : 'report'}</span></div>`;
    }).join('');
    return `<div class="fwd-sh">What the Street says</div><p class="fwd-idea-note">${escapeHtml(consensus)}</p><div class="fwd-brks">${rows}</div>`;
  } catch { return ''; }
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
  const reportBlock = company.ticker ? `<div class="fwd-report" data-fwd-report>
      <div class="fwd-report-head">
        <div><div class="fwd-sh">Full 5-minute idea <span class="fwd-ai-tag">AI</span></div>
          <p class="fwd-idea-note">A detailed read of this company's con-calls, broker notes, exchange filings, news and the numbers — what we like, what we don't, and what to watch.</p></div>
        <button type="button" class="fwd-run" data-fwd-run>Generate report →</button>
      </div>
      <div class="fwd-report-out" data-fwd-report-out></div>
    </div>` : '';
  return `<div class="fwd-idea">
    ${reportBlock}
    <div data-fwd-quick>${quick}</div>
    ${streetView(company.ticker)}
    ${financialsStrip(fund)}
    ${hasFull ? '<button type="button" class="fwd-full" data-fwd-full>Open the hand-written research one-pager →</button>' : ''}
    <p class="fwd-foot">The quick read is assembled instantly from the desk's framework answers, the company's fundamentals and recent broker calls — nothing invented. The full report is written on demand by the AI from the same sources plus the company's con-calls, filings and news; it does not browse the live web, and it reads each broker report's call and headline, not the full PDF body.</p>
  </div>`;
}

// The 5-Minute Idea panel's detailed report: a device-cached AI write-up, generated on demand. A
// cached report paints instantly and free; a fresh one streams in through the shared research
// renderer. Nothing runs until the reader presses the button — an AI call costs credits — and a
// closed modal stops the paint (and the spend) via `alive()`.
function wireIdeaReport(root, company) {
  const block = root.querySelector('[data-fwd-report]');
  if (!block || !company.ticker) return;
  const runBtn = block.querySelector('[data-fwd-run]');
  const out = block.querySelector('[data-fwd-report-out]');
  const quick = root.querySelector('[data-fwd-quick]');
  if (!runBtn || !out) return;
  const alive = () => document.body.contains(out);

  const setRegen = (at) => { runBtn.className = 'fwd-regen'; runBtn.disabled = false; runBtn.textContent = `Regenerate${at ? ` · last run ${shortDate(at)}` : ''}`; };
  const showReport = (text, stream = false) => { renderReport(out, text, stream); if (quick) quick.hidden = true; };
  // Streamed text paints at most once a frame. Every chunk re-reads the whole report so far, and
  // one network read can carry many chunks: painting each would queue layout behind layout while
  // the reader is scrolling. The final paint cancels a pending frame so it can never be overtaken.
  let streamFrame = 0, streamText = '';
  const paintStream = (text) => {
    streamText = text;
    if (!streamFrame) streamFrame = requestAnimationFrame(() => { streamFrame = 0; if (alive()) showReport(streamText, true); });
  };
  const endStream = () => { if (streamFrame) cancelAnimationFrame(streamFrame); streamFrame = 0; };
  const fallBack = (msg) => { if (quick) quick.hidden = false; out.innerHTML = `<p class="fwd-idea-note">${escapeHtml(msg)}</p>`; runBtn.className = 'fwd-run'; runBtn.disabled = false; runBtn.textContent = 'Try again →'; };

  const run = async () => {
    runBtn.disabled = true; runBtn.className = 'fwd-run fwd-run-busy'; runBtn.textContent = 'Reading…';
    out.innerHTML = '<p class="fwd-idea-note fwd-report-wait">Reading this company’s con-calls, broker notes, exchange filings, news and the numbers — about half a minute…</p>';
    try {
      const live = await import('../data/ai-insights-live.js');
      const res = await live.writeIdea({ ticker: company.ticker, name: company.name, isCurrent: alive, onText: (t) => { if (alive()) paintStream(t); } }).finally(endStream);
      if (!alive()) return;
      if (res.status === 'ok' && res.text) { writeReportCache(company.ticker, res.text); writeSharedReport(company.ticker, res.text, res.model); showReport(res.text); setRegen(Date.now()); }
      else if (res.status === 'unconfigured') { if (quick) quick.hidden = false; out.innerHTML = '<p class="fwd-idea-note">The AI report writer isn’t switched on for this deployment yet — the quick read below stands.</p>'; runBtn.remove(); }
      else if (res.status === 'stale') { /* the reader moved on before it finished */ }
      else fallBack(`Couldn’t write the report just now${res.message ? ` — ${res.message}` : ''}. The quick read below still stands.`);
    } catch { if (alive()) fallBack('Couldn’t write the report just now. The quick read below still stands.'); }
  };
  runBtn.addEventListener('click', run);

  // Paint the local mirror instantly if we have one, then prefer the SHARED copy (another desk member
  // may have generated or regenerated a newer one). Both are free reads — no AI call here.
  const cached = readReportCache(company.ticker);
  if (cached) { showReport(cached.text); setRegen(cached.at); }
  readSharedReport(company.ticker).then((shared) => {
    if (!alive() || !shared) return;
    writeReportCache(company.ticker, shared.text, shared.at);   // keep the local mirror in step
    showReport(shared.text); setRegen(shared.at);
  }).catch(() => {});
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
  const aiAt = row?.aiAnsweredAt ? `<p class="fwd-foot">AI answers read ${escapeHtml(String(row.aiAnsweredAt).slice(0, 10))}${row.aiModel ? ` · ${escapeHtml(row.aiModel)}` : ''}. Each answer is the AI's reading of the company's own documents; the desk's score always wins. Score or override on the Framework grid.</p>` : '<p class="fwd-foot">Scores are an AI read of the company\'s documents where available, a financial proxy otherwise. Score or override on the Framework grid.</p>';
  const html = `<div class="fwd" data-fwd-ticker="${escapeHtml(company.ticker || '')}">
    <header class="fwd-hero">
      <div class="fwd-hero-id"><h3>${escapeHtml(company.name || company.ticker || '')}</h3><p>${sub}</p></div>
      <div class="fwd-hero-right">${totalBadge(row, criteriaLen)}<button type="button" class="fwd-x" data-modal-close aria-label="Close">×</button></div>
    </header>
    <div class="fwd-switch" role="tablist" aria-label="View">
      <button type="button" class="fwd-seg fwd-seg-on" data-fwd-view="framework" role="tab" aria-selected="true">Framework</button>
      <button type="button" class="fwd-seg" data-fwd-view="idea" role="tab" aria-selected="false">5-Minute Idea</button>
    </div>
    <div class="fwd-body">
      <div data-fwd-panel="framework">
        <div class="fwd-sh">The framework</div>
        ${scorecard(criteria, row)}
        ${(criteria || []).map((c) => criterionRow(c, row, company.ticker)).join('')}
        ${gateBlock(row, company.ticker)}
        ${financialsStrip(fund)}
        ${aiAt}
      </div>
      <div data-fwd-panel="idea" hidden>${ideaBody({ company, criteria, row, fund, hasFull: !!onOpenFull })}</div>
    </div>
  </div>`;
  // The history panels' chart listeners are released with the popup (ui/metric-history.js).
  let disposeHistory = null;
  openModal(html, { size: 'wide', onClose: () => { disposeHistory?.(); disposeHistory = null; } });
  const root = document.getElementById('modal-content') || document;
  const panels = [...root.querySelectorAll('[data-fwd-panel]')];
  const body = root.querySelector('.fwd-body');
  root.querySelectorAll('[data-fwd-view]').forEach((btn) => btn.addEventListener('click', () => {
    const view = btn.dataset.fwdView;
    root.querySelectorAll('[data-fwd-view]').forEach((b) => { const on = b.dataset.fwdView === view; b.classList.toggle('fwd-seg-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    panels.forEach((p) => { p.hidden = p.dataset.fwdPanel !== view; });
    if (body) body.scrollTop = 0;
  }));
  // The scorecard's chips jump to their section inside the popup's own scroller (never the page),
  // and move focus there so a keyboard reader lands where they asked. Reduced motion jumps instantly.
  root.querySelectorAll('[data-fwd-jump]').forEach((btn) => btn.addEventListener('click', () => {
    const target = root.querySelector(`[data-fwd-crit="${CSS.escape(btn.dataset.fwdJump)}"]`);
    if (!target || !body) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const top = body.scrollTop + target.getBoundingClientRect().top - body.getBoundingClientRect().top - 6;
    body.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }));
  // The full research one-pager lives in the 5-Minute Idea panel, for a company that has one.
  if (onOpenFull) root.querySelector('[data-fwd-full]')?.addEventListener('click', () => { try { onOpenFull(); } catch {} });
  // The on-demand detailed AI report in the 5-Minute Idea panel.
  wireIdeaReport(root, company);
  // A con-call citation drawn before the con-call feed was held becomes its link once it is.
  upgradeCites(root);
  // Each figure in "The numbers" opens its history — fetched only when a chip is pressed.
  disposeHistory = wireMetricHistory(root, { ticker: company.ticker, name: company.name });
}
