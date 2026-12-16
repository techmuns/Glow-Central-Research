// ui/screener-kpi-table.js — G4: the Screener Insights table (the company's own KPIs by quarter and by year — headed "Company KPIs" since the 10 Dec 2026 call, so nobody reads them as sector-level numbers) as a
// section of the 5-Minute Idea. Values are Screener's printed strings; each links to the document Screener
// cites for it. Everything here is escaped — the metric names and sources are someone else's text.
import { escapeHtml } from '../core/dom.js';
import { kpiTables, kpiReadDate } from '../data/screener-kpis-shared.js';
import { loaded as kpisLoaded, forTicker } from '../data/screener-kpis.js';

const safeHref = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; } };

function cellHtml(v) {
  if (!v) return '<td class="fwk-empty" title="Not printed for this period">—</td>';
  const href = safeHref(v.source?.url);
  const tip = [v.source?.title, v.source?.page ? `page ${v.source.page}` : ''].filter(Boolean).join(' · ');
  const val = escapeHtml(String(v.value ?? ''));
  return href
    ? `<td><a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(tip ? `Source: ${tip}` : 'Source document')}">${val}</a></td>`
    : `<td${tip ? ` title="${escapeHtml(`Source: ${tip}`)}"` : ''}>${val}</td>`;
}

function tableHtml(table, kind) {
  if (!table.rows.length) return '';
  const head = table.periods.map((p) => `<th scope="col">${escapeHtml(p.label)}</th>`).join('');
  const body = table.rows.map((r) => `<tr><th scope="row" class="fwk-metric"><span>${escapeHtml(r.metric)}</span>${r.unit ? `<small>${escapeHtml(r.unit)}</small>` : ''}</th>${r.cells.map(cellHtml).join('')}</tr>`).join('');
  return `<div class="fwk-block" data-fwk-kind="${kind}"><div class="fwk-kind">${kind === 'quarterly' ? 'Quarterly' : 'Yearly'}</div>
    <div class="fwk-scroll"><table class="fwk-table"><thead><tr><th scope="col" class="fwk-metric">Metric</th>${head}</tr></thead><tbody>${body}</tbody></table></div></div>`;
}

/** The inner HTML of the section for one company (the caller supplies the section and heading). */
export function kpiBodyHtml(ticker, name) {
  if (!ticker) return '';
  if (!kpisLoaded()) return '<p class="fwd-idea-note" data-fwk-note>Reading Screener’s KPI table…</p>';
  const hit = forTicker(ticker);
  if (hit?.noTable) {
    const when = kpiReadDate(hit.company.checkedAt);
    return `<p class="fwd-idea-note" data-fwk-note>Screener prints no Insights table for ${escapeHtml(name || ticker)}${when ? ` (checked ${escapeHtml(when)})` : ''}.</p>`;
  }
  const t = hit ? kpiTables(hit.company) : null;
  if (!t) return `<p class="fwd-idea-note" data-fwk-note>No Screener KPI table is held for ${escapeHtml(name || ticker)} yet — Screener prints one only for some companies, and the desk keeps copies for its top companies and about 550 others.</p>`;
  const screener = safeHref(t.companyUrl);
  const when = kpiReadDate(t.checkedAt);
  const failedNote = hit.lastCheckFailed ? ' · the latest check could not be read, so this is the last good copy' : '';
  const meta = `<p class="fwk-meta" data-fwk-meta>Screener’s Insights table, from the company’s own filings and presentations${when ? ` · read ${escapeHtml(when)}` : ''}${failedNote}${screener ? ` · <a href="${escapeHtml(screener)}" target="_blank" rel="noopener noreferrer">Open on Screener ↗</a>` : ''}</p>`;
  return `${meta}${tableHtml(t.quarterly, 'quarterly')}${tableHtml(t.yearly, 'yearly')}`;
}

/** The whole section, as drawn in the 5-Minute Idea panel. */
export function kpiSectionHtml(ticker, name) {
  if (!ticker) return '';
  return `<section class="fwd-kpis" data-fwd-kpis><div class="fwd-sh">Company KPIs</div><div data-fwd-kpis-body>${kpiBodyHtml(ticker, name)}</div></section>`;
}
