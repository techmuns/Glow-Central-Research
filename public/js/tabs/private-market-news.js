import { TAB_META } from './catalog.js';
import * as feed from '../data/private-market-news.js';
import * as dealFeed from '../data/private-deals.js';
import { fundingRoundFilter } from '../data/funding-round-types.js';
import { PERIOD_PICKS, isRangeValue, rangeLabel, rangeValue, normalizePeriod, periodBounds, periodMatcher, fundingDay, istToday, latestWeekEnd, formatDay } from '../data/funding-period.js';
import { sectionHead, scoreTable, openDrill, openModal } from '../ui/screener.js';
import { escapeHtml as esc } from '../core/dom.js';
import { exportRows } from '../ui/export.js';
import * as refreshRegistry from '../core/refresh.js';
import { revalidatedJson } from '../core/store.js';
import { withCanonicalSectors, isSectorSet, isSubValue, sectorSetValue, sectorSetOf, sectorValueLabel, sectorValueMatches, sectorTree, subValue, sameSubItem, canonicalSectorValue } from '../data/private-sectors.js';
import * as watchlist from '../core/watchlist.js';
import { sectorFunding, quarterRange, isFundingRound, OTHER as OTHER_SECTORS } from '../data/sector-funding.js';
import { sectorFundingChartHtml, wireSectorFundingChart } from '../ui/sector-funding-chart.js';
import { nameKey, privateCompanyMatcher, readPrivateCompanies } from '../data/private-companies.js';
import { holdingMembership, watchScopeCompanies, isPreviousScope } from '../data/scope.js';
import * as profiles from '../data/private-company-profiles.js';
import { profileKey, roundsFor, hostOf, safeHttpUrl } from '../data/private-company-profiles-shared.js';
import { peersFor } from '../data/private-peers.js';
import * as sectorNews from '../data/private-sector-news.js';
import { familySectors, unplacedWhy } from '../data/family-private-sectors.js';

export const meta = TAB_META['private-market-news'];
let ctxRef = null, table = null, view = null, offTable = null, disposers = [], viewScope = null;
// B2: the funding-by-sector chart above the table — open or closed, dollars or deal count, one or two years.
// A display preference, remembered on this device; nothing about the data.
const CHART_KEY = 'glow:private-market:sector-chart:v1';
let chart = (() => { try { const v = JSON.parse(localStorage.getItem(CHART_KEY) || 'null'); if (v && typeof v === 'object') return { open: v.open === true, measure: v.measure === 'count' ? 'count' : 'usd', quarters: v.quarters === 4 ? 4 : 8 }; } catch {} return { open: false, measure: 'usd', quarters: 8 }; })();
const saveChart = () => { try { localStorage.setItem(CHART_KEY, JSON.stringify(chart)); } catch {} };
let offChart = null;
// GLOW-OWNED SCOPE. Universe is every funding record Inc42 reported; Portfolio narrows to the family's
// own private companies (GlowVentures' book, daily) and Watchlist to watched companies, both by EXACT
// company name. A record names no ISIN, so a name is the only join, and a near miss is not a match.
let privateCompanies = null, privateRead = null, privateError = null;
const PERIOD_DEFAULT = { universe: 'latest', portfolio: 'all', watchlist: 'all' };
function loadPrivateCompanies() {
  privateRead ||= revalidatedJson('data/portfolio-companies.json')
    .then(list => { privateCompanies = readPrivateCompanies(list); privateError = null; })
    .catch(error => { privateError = error?.message || 'unreadable'; privateRead = null; })
    .then(() => paint());
  return privateRead;
}
// The header's Holding choice narrows the family's private companies to those held that way, and
// under Universe turns the view into those companies' rounds (a listed category holds none of them).
const heldCategory = () => holdingMembership();
const companiesInView = () => {
  const held = heldCategory();
  return privateCompanies && held ? privateCompanies.filter(c => (c.categories || []).includes(held.category)) : privateCompanies;
};
function scopeRows(rows, scope) {
  if (scope === 'portfolio') {
    const companies = companiesInView();
    if (!companies) return { rows: [], holdingOf: () => null, matched: 0 };
    const match = privateCompanyMatcher(companies), holdings = new Map();
    for (const row of rows) { const company = match(row.company); if (company) holdings.set(row.id, company); }
    return { rows: rows.filter(row => holdings.has(row.id)), holdingOf: row => holdings.get(row.id) || null,
      matched: new Set([...holdings.values()].map(c => c.id)).size };
  }
  if (scope === 'watchlist') {
    const match = privateCompanyMatcher(watchScopeCompanies().filter(w => w.name).map(w => ({ name: w.name, aliases: [] })));
    // Previously owned already kept the companies held that way then; the current private list would empty it.
    const held = !isPreviousScope(scope) && heldCategory() && privateCompanyMatcher(companiesInView() || []);
    return { rows: rows.filter(row => match(row.company) && (!held || held(row.company))), holdingOf: () => null, matched: 0 };
  }
  return { rows, holdingOf: () => null, matched: 0 };
}
function scopeText(scope, matched) {
  if (scope === 'portfolio') {
    if (privateError) return 'The family’s private-company list could not be read, so no funding is matched to it. Universe still lists every record.';
    if (!privateCompanies) return 'Reading the family’s private companies from the Glow Ventures book…';
    const held = heldCategory();
    return `Funding reported by Inc42 for the family’s own private companies${held ? ` held as ${held.label}` : ''} · ${matched} of ${companiesInView().length} have a captured round · matched by exact company name.`;
  }
  if (isPreviousScope(scope)) return 'Funding reported by Inc42 for the companies the family previously owned · matched by exact company name.';
  if (scope === 'watchlist') return 'Funding reported by Inc42 for your watchlist companies · matched by exact company name.';
  // Universe: no description paragraph — the scope selector and the sources footer already say what this is.
  return '';
}
function emptyText(scope, all) {
  if (!all.length) return 'Funding collection has not published readable rows yet. Coverage shows the latest attempt.';
  if (scope === 'portfolio') {
    if (privateError) return 'The family’s private-company list could not be read. This is a failed read, not an absence of funding.';
    if (!privateCompanies) return 'Reading the family’s private companies…';
    if (!privateCompanies.length) return 'The Glow Ventures book carries no private companies yet; it refreshes daily.';
    const held = heldCategory();
    if (held && !companiesInView().length) return `None of the family’s private companies is held as ${held.label}. Choose another holding type to see their funding.`;
    return `No funding for the family’s ${companiesInView().length} private companies${held ? ` held as ${held.label}` : ''} matches these filters. Try All captured history.`;
  }
  if (isPreviousScope(scope)) return 'None of the family’s previously owned companies appears in the captured funding records.';
  if (scope === 'watchlist') return 'None of your watchlist companies appears in the captured funding records.';
  return 'No funding deals match these filters.';
}
export const BUSINESS_MODELS = ['B2B', 'B2C', 'B2B2C', 'B2G', 'D2C'];
// The models a source's business-model text names, longest token first so "B2B2C" is not read as B2B + B2C.
export function businessModelsOf(text) {
  const found = String(text || '').toUpperCase().match(/B2B2C|B2B|B2C|B2G|D2C/g) || [];
  return BUSINESS_MODELS.filter(m => found.includes(m));
}
const fields = [['date','Deal date'],['company','Company'],['kind','Deal'],['sector','Sector'],['subsector','Subsector'],['businessModel','Business model'],['amount','Round size'],['round','Round type'],['investors','Investors / acquirer'],['leadInvestor','Lead investor']];
const KIND = { funding:'Funding', acquisition:'Acquisition', merger:'Merger' };
const dealText = r => `${KIND[r.kind] || 'Funding'}${r.status === 'talks' ? ' · in talks' : ''}`;
const investorsText = r => r.kind === 'funding' || !r.kind ? r.investors : [r.acquirer && `Acquirer: ${r.acquirer}`, r.investors].filter(Boolean).join(' · ');
const isoDay = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? `${Number(m[3])} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m[2]) - 1]} ${m[1]}` : v; };
const valueOf = (r, key) => key === 'date' ? isoDay(r.date) : key === 'kind' ? dealText(r) : key === 'investors' ? investorsText(r) : r[key];
const sourceList = r => r.sources?.length ? r.sources : [{ publisher:'Inc42 Funding Galore', url:r.sourceUrl, title:r.sourceTitle, publishedAt:r.publishedAt }];
const sourcesCell = r => { const list = sourceList(r); return `<div style="max-width:200px;white-space:normal">${list.slice(0, 3).map(src => `<a data-norow href="${esc(safeUrl(src.url))}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(src.publisher)}</a>`).join(', ')}${list.length > 3 ? ` <span class="text-slate-500">+${list.length - 3}</span>` : ''}</div>`; };
const time = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('en-IN', { timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'short' }) + ' IST' : 'Not yet confirmed';
const safeUrl = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : 'https://inc42.com/tag/funding-galore/'; } catch { return 'https://inc42.com/tag/funding-galore/'; } };
const link = row => `<a data-norow href="${esc(safeUrl(row.sourceUrl || row.url))}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(row.publisher && row.publisher !== 'Inc42 Funding Galore' ? row.publisher : 'Inc42')} ↗</a>`;
const cell = value => `<div style="max-width:260px;white-space:normal;overflow-wrap:anywhere">${esc(value || '—')}</div>`;
// THE COMPANY CARD (GLOW-OWNED). A row click opens the company, not just the row: what it does (in
// somebody else's words — its own homepage, Wikipedia or Wikidata, reproduced and linked), its sector
// and theme as the deals report them, every deal captured for that EXACT name, and the record clicked.
const day = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('en-IN', { timeZone:'Asia/Kolkata', day:'numeric', month:'short', year:'numeric' }) : '';
const SOURCE_LABEL = { website:'company website', wikipedia:'Wikipedia', wikidata:'Wikidata' };
const sourceLink = (source, text) => { const url = safeHttpUrl(source.url); return url ? `<a data-norow href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(text)} ↗</a>` : esc(text); };
function aboutHtml(name) {
  const state = profiles.status(), profile = profiles.profileFor(name);
  const box = body => `<section data-company-about="${esc(profileKey(name))}" class="mt-1"><h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">About</h3>${body}</section>`;
  if (!profile) {
    if (state === 'loading' || state === 'idle') return box('<p class="mt-2 text-sm text-slate-500">Reading the company description…</p>');
    if (state === 'failed') return box('<p class="mt-2 text-sm text-slate-600">Company descriptions could not be read right now. This is a failed read, not a missing description; reopen the card to try again.</p>');
    return box('<p class="mt-2 text-sm text-slate-600">Not looked up yet. Descriptions are collected daily on GitHub — the family’s private companies first, then the newest rounds — from the company’s own website, Wikipedia and Wikidata.</p>');
  }
  const [lead, ...others] = profile.sources || [];
  const checked = day(profile.checkedAt);
  if (profile.status !== 'found' || !lead) {
    const why = profile.status === 'failed'
      ? `No description yet: the sources could not be reached when last tried${checked ? ` (${esc(checked)})` : ''}. It is tried again daily.`
      : `No description found. Checked Wikidata and Wikipedia for this exact name and the likely company websites${checked ? ` on ${esc(checked)}` : ''}; a guessed website counts only when its own title names the company.`;
    const site = safeHttpUrl(profile.website);
    return box(`<p class="mt-2 text-sm text-slate-600">${why}</p>${site ? `<p class="mt-2 text-xs">${sourceLink({ url:site }, hostOf(site))}</p>` : ''}`);
  }
  const label = lead.kind === 'website' ? `From ${hostOf(lead.url)}, the company’s own website description` : `From ${SOURCE_LABEL[lead.kind]}`;
  const founders = profile.founders?.names?.length && safeHttpUrl(profile.founders.url)
    ? `<p class="mt-2 text-xs text-slate-700"><span class="font-semibold text-slate-600">Founder${profile.founders.names.length > 1 ? 's' : ''}:</span> ${profile.founders.names.map(esc).join(', ')} · ${sourceLink({ url:profile.founders.url }, 'named in Wikipedia')}</p>`
    : '';
  return box(`<p class="mt-2 text-sm leading-relaxed text-slate-800" title="${esc(lead.full || lead.text)}">${esc(lead.text)}</p>
    <p class="mt-1 text-xs text-slate-500">${sourceLink(lead, label)} · reproduced, not reworded${day(profile.foundAt || profile.checkedAt) ? ` · read ${esc(day(profile.foundAt || profile.checkedAt))}` : ''}</p>
    ${founders}
    ${others.length ? `<p class="mt-1 text-xs text-slate-500">Also: ${others.map(o => `<span title="${esc(o.text)}">${sourceLink(o, SOURCE_LABEL[o.kind])}</span>`).join(' · ')}</p>` : ''}
    ${lead.kind !== 'website' && safeHttpUrl(profile.website) ? `<p class="mt-1 text-xs">${sourceLink({ url:profile.website }, hostOf(profile.website))}</p>` : ''}`);
}
const distinct = values => [...new Set(values.map(v => String(v || '').trim()).filter(v => v && !/^[-–—_]$/.test(v)))];
function themeHtml(rounds) {
  const parts = [['Sector', distinct(rounds.map(r => r.sector))], ['Subsector / theme', distinct(rounds.map(r => r.subsector))], ['Business model', distinct(rounds.map(r => r.businessModel))]].filter(([, v]) => v.length);
  if (!parts.length) return '';
  return `<section class="mt-5"><h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">Sector &amp; theme</h3><dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">${parts.map(([label, values]) => `<div><dt class="text-xs text-slate-500">${esc(label)}</dt><dd class="text-slate-800">${esc(values.join(' · '))}</dd></div>`).join('')}</dl><p class="mt-1 text-xs text-slate-500">As reported on the deals below.</p></section>`;
}
function roundsHtml(rounds, row) {
  const notesFor = url => feed.meta().articles?.find(a => a.url === url)?.notes || [];
  const item = r => {
    const current = r.observations.some(o => o.id === row.id);
    const srcs = [...new Map(r.observations.flatMap(o => sourceList(o.row)).map(src => [safeUrl(src.url), src])).values()];
    const links = srcs.map(src => `<a data-norow href="${esc(safeUrl(src.url))}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(src.publisher || 'Source')} ↗</a>${src.title ? ` <span class="text-slate-500">· ${esc(src.title)}</span>` : ''}`).join('<br>');
    const notes = [...new Set(r.observations.flatMap(o => notesFor(o.sourceUrl)))];
    const title = r.kind && r.kind !== 'funding' ? dealText(r) : (r.round || 'Round type not stated');
    return `<li data-company-round class="rounded-xl p-3 ring-1 ${current ? 'ring-indigo-200 bg-indigo-50/60' : 'ring-slate-100'}">
      <div class="flex flex-wrap items-baseline justify-between gap-2"><strong class="text-sm text-slate-900">${esc(title)}</strong><span class="text-sm tabular-nums text-slate-800">${esc(r.amount || 'Amount not stated')}</span></div>
      <p class="text-xs text-slate-500">${esc(isoDay(r.date) || 'Date not stated')}${r.status === 'talks' ? ' · in talks (reported)' : ''}${current ? ' · the record you opened' : ''}</p>
      <p class="mt-2 text-xs text-slate-700"><span class="text-slate-500">${r.kind && r.kind !== 'funding' ? 'Parties' : 'Investors'}:</span> ${esc(investorsText(r) || 'Not disclosed')}</p>
      ${r.leadInvestor && !/^[-–—_]$/.test(r.leadInvestor.trim()) ? `<p class="mt-1 text-xs text-slate-700"><span class="text-slate-500">Lead:</span> ${esc(r.leadInvestor)}</p>` : ''}
      ${notes.length ? `<p class="mt-1 whitespace-pre-line text-xs text-slate-500">${esc(notes.join('\n'))}</p>` : ''}
      <p class="mt-2 text-xs">${links}</p></li>`;
  };
  return `<section class="mt-5"><h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">Funding rounds · ${rounds.length} captured</h3>
    <ol class="mt-2 space-y-2">${rounds.map(item).join('')}</ol>
    <p class="mt-2 text-xs text-slate-500">Every deal captured for this exact company name, newest first. A deal shows once when every reported field matches, with each source kept; this is not a verified funding total.</p></section>`;
}
function recordHtml(row) {
  const article = feed.meta().articles?.find(a => a.url === row.sourceUrl);
  const inc42Lead = row.origin === 'inc42-table' || !row.origin;
  const readings = inc42Lead && row.sourceFields && Object.keys(row.sourceFields).length ? Object.entries(row.sourceFields) : fields.map(([key,label]) => [label, valueOf(row, key)]);
  const sources = sourceList(row);
  const conflicts = (row.conflicts || []).map(c => `<p class="mt-2 text-sm"><strong>${esc(c.field)}</strong>: shown ${esc(c.chosen.value)} (${esc(c.chosen.publisher)}, the more credible source); also reported ${c.others.map(o => `${esc(o.value)} (<a data-norow href="${esc(safeUrl(o.url))}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(o.publisher)}</a>)`).join(', ')}.</p>`).join('');
  return `<details class="mt-5 text-sm"><summary class="cursor-pointer text-xs font-semibold uppercase tracking-wider text-slate-500">This record as published</summary>${readings.map(([label,value]) => `<p class="mt-3 text-sm"><strong>${esc(label)}</strong><br>${esc(value || 'Not provided')}</p>`).join('')}
    ${conflicts ? `<div class="mt-4"><p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Sources differ</p>${conflicts}</div>` : ''}
    <div class="mt-4"><p class="text-xs font-semibold uppercase tracking-wide text-slate-500">Reported by (most credible first)</p>${sources.map(src => `<p class="mt-2 text-sm"><a data-norow href="${esc(safeUrl(src.url))}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(src.publisher)} ↗</a>${src.title ? ` · ${esc(src.title)}` : ''}${src.publishedAt ? ` · ${esc(time(src.publishedAt))}` : ''}</p>`).join('')}</div>
    ${inc42Lead ? `<p class="mt-4 text-xs text-slate-500">${esc(article?.notes?.join('\n') || '')}</p>` : ''}
    <p class="mt-3 text-xs text-slate-500">${inc42Lead ? `Roundup published: ${esc(time(row.publishedAt))}. ` : ''}First captured: ${esc(time(row.firstSeenAt))}.</p>
    ${row.sourceMissing ? '<p class="mt-3 text-sm">Retained observation: this row is absent from the latest successful read of its article.</p>' : ''}
    ${row.revisions?.length ? `<details class="mt-3 text-xs"><summary>${row.revisions.length} earlier source version(s)</summary>${row.revisions.map(v => `<p class="mt-3"><strong>Captured ${esc(time(v.capturedAt))}</strong><br>${Object.entries(v.sourceFields || {}).map(([label,value]) => `${esc(label)}: ${esc(value)}`).join('<br>')}</p>`).join('')}</details>` : ''}<p class="mt-4">${link(row)} · ${esc(row.sourceTitle || row.title || '')}</p></details>`;
}
// B1: MORE LIKE THIS — other companies whose deals are filed under the same sector, closest first.
// Each name opens that company's own card. The reason a peer is listed is printed beside it.
let peerRows = new Map(), offPeerClick = null, offSectorNews = null;
function peersHtml(name) {
  const { peers, total, sectors } = peersFor(name, dealRows());
  peerRows = new Map(peers.map(p => [p.latest.id, p.latest]));
  const box = body => `<section data-company-peers class="mt-5"><h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">More like this · peers${total ? ` · ${total} in ${esc(sectors.join(' · '))}` : ''}</h3>${body}</section>`;
  if (!sectors.length) return box('<p class="mt-2 text-sm text-slate-600">No sector is reported on this company’s captured deals, so peers cannot be listed.</p>');
  if (!peers.length) return box(`<p class="mt-2 text-sm text-slate-600">No other company in ${esc(sectors.join(' · '))} has a captured deal yet.</p>`);
  const item = p => {
    const r = p.latest, round = r.kind && r.kind !== 'funding' ? dealText(r) : (r.round && !/^[-–—_]$/.test(r.round) ? r.round : 'Round type not stated');
    return `<li class="rounded-xl p-2.5 ring-1 ring-slate-100">
      <div class="flex flex-wrap items-baseline justify-between gap-2"><button type="button" data-peer="${esc(r.id)}" class="text-left text-sm font-semibold text-brand-600 hover:underline">${esc(p.name)}</button><span class="text-xs tabular-nums text-slate-600">${esc(round)} · ${esc(r.amount && !/^[-–—_]$/.test(r.amount) ? r.amount : 'amount not stated')} · ${esc(isoDay(r.dateISO) || 'date not stated')}</span></div>
      <p class="mt-0.5 text-xs text-slate-500">${esc([p.subsector, p.businessModel].filter(Boolean).join(' · ') || p.sector)}${p.deals > 1 ? ` · ${p.deals} deals captured` : ''}</p>
      <p class="mt-0.5 text-xs text-slate-600">Why listed: ${esc(p.why)}</p></li>`;
  };
  return box(`<ol class="mt-2 space-y-2">${peers.map(item).join('')}</ol>
    <p class="mt-2 text-xs text-slate-500">Companies whose captured deals are filed under the same sector, closest first: same sub-sector, then same business model, then the most recent deal. Showing ${peers.length} of ${total}. A shared sector label, not a judgement that the businesses compete.</p>`);
}
// B5: what is happening in this company's sector — the newest headlines carrying the sector's words.
const SECTOR_NEWS_ON_CARD = 5;
function newsItemHtml(item) {
  const url = safeHttpUrl(item.url), when = day(item.at || item.firstSeenAt);
  const title = url ? `<a data-norow href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="text-brand-600 hover:underline">${esc(item.title)} ↗</a>` : esc(item.title);
  return `<li data-sector-news-item class="text-sm text-slate-800">${title}<span class="block text-xs text-slate-500">${esc([item.publisher, when || 'time not published'].filter(Boolean).join(' · '))} · matched “${esc(item.term)}”</span></li>`;
}
function sectorNewsCardHtml(name) {
  const sectors = distinct(roundsFor(name, dealRows()).map(r => r.sector));
  const box = body => `<section data-company-sector-news="${esc(profileKey(name))}" class="mt-5"><h3 class="text-xs font-semibold uppercase tracking-wider text-slate-500">In the sector · latest news</h3>${body}</section>`;
  if (!sectors.length) return box('<p class="mt-2 text-sm text-slate-600">No sector is reported on this company’s deals, so there is no sector news to show.</p>');
  const state = sectorNews.status();
  if (state === 'idle' || state === 'loading') return box('<p class="mt-2 text-sm text-slate-500">Reading sector news…</p>');
  if (state === 'failed') return box('<p class="mt-2 text-sm text-slate-600">Sector news could not be read right now. This is a failed read, not a quiet sector.</p>');
  const blocks = sectors.slice(0, 2).map(sector => {
    const bucket = sectorNews.forSector(sector);
    if (!bucket) return `<p class="mt-2 text-sm text-slate-600"><strong>${esc(sector)}</strong>: no word list is kept for this sector yet, so its news is not read.</p>`;
    if (!bucket.items.length) return `<p class="mt-2 text-sm text-slate-600"><strong>${esc(sector)}</strong>: no headline in the last ${sectorNews.meta().windowDays} days carries this sector’s words.</p>`;
    return `<p class="mt-2 text-xs font-semibold text-slate-700">${esc(sector)} · ${bucket.count} headline${bucket.count === 1 ? '' : 's'} in ${sectorNews.meta().windowDays} days</p><ul class="mt-1 space-y-2">${bucket.items.slice(0, SECTOR_NEWS_ON_CARD).map(newsItemHtml).join('')}</ul>`;
  }).join('');
  return box(`${blocks}<p class="mt-2 text-xs text-slate-500">Headlines that carry the sector’s words, newest first; market chatter about share prices is left out. A topic match, not a story about this company.</p>`);
}
let offProfiles = null;
function details(row) {
  const rounds = roundsFor(row.company, dealRows());
  if (!rounds.length) rounds.push({ ...row, observations:[{ id:row.id, row, sourceUrl:row.sourceUrl }] });
  const key = profileKey(row.company), site = safeHttpUrl(profiles.profileFor(row.company)?.website);
  openDrill({ name: row.company, sub: `Private company · ${rounds.length} deal${rounds.length === 1 ? '' : 's'} captured`,
    link: site, linkLabel: site ? `${hostOf(site)} ↗` : undefined,
    beforeGroupsHtml: `${aboutHtml(row.company)}${themeHtml(rounds)}${roundsHtml(rounds, row)}${peersHtml(row.company)}${sectorNewsCardHtml(row.company)}${recordHtml(row)}` });
  // A peer's name opens that company's own card (the drill is one panel; its content is replaced).
  offPeerClick?.();
  const content = document.getElementById('drill-content');
  if (content) {
    const onPeer = e => { const b = e.target.closest('[data-peer]'); if (!b) return; const next = peerRows.get(b.dataset.peer); if (next) { e.preventDefault(); details(next); } };
    content.addEventListener('click', onPeer);
    offPeerClick = () => { content.removeEventListener('click', onPeer); offPeerClick = null; };
  }
  // Every card opening revalidates the sector news (a conditional GET), so a newer capture reaches an
  // open page; the card's box is redrawn once that read settles.
  offSectorNews?.();
  offSectorNews = sectorNews.onChange(() => {
    const box = document.querySelector(`#drill-content [data-company-sector-news="${CSS.escape(key)}"]`);
    if (box) box.outerHTML = sectorNewsCardHtml(row.company);
    if (sectorNews.status() === 'ready' || sectorNews.status() === 'failed') { offSectorNews?.(); offSectorNews = null; }
  });
  void sectorNews.load();
  // The description file is read once, on the first card; when it lands, only the About block of
  // the card still showing this company is redrawn — a reader scrolled into the rounds stays put.
  if (profiles.status() !== 'ready') {
    offProfiles?.();
    offProfiles = profiles.onChange(() => {
      offProfiles?.(); offProfiles = null;
      const about = document.querySelector(`#drill-content [data-company-about="${CSS.escape(key)}"]`);
      if (about) about.outerHTML = aboutHtml(row.company);
    });
    void profiles.load();
  }
}
function coverage() {
  const m = feed.meta(), h = feed.health();
  if (!m.generatedAt) { openModal(`<h2 class="font-display text-lg font-bold text-slate-900">Private Market coverage</h2><p class="mt-3 text-sm">No verified capture is loaded yet. ${esc(m.readError || 'The published capture is being checked automatically.')}</p>`, { size:'wide' }); return; }
  openModal(`<h2 class="font-display text-lg font-bold text-slate-900">Private Market coverage</h2>
    <p class="mt-3 text-sm">Inc42 Funding Galore covers Indian startup funding reported in weekly roundups. It is a discovery source, not an exhaustive record of every VC or PE transaction. Rounds may include debt or undisclosed amounts; source wording and footnotes are retained.</p>
    <p class="mt-3 text-sm">Source listing checked: ${esc(time(m.sourceCheckedAt))}. Collection attempt: ${esc(time(m.attemptedAt))}. Capture prepared: ${esc(time(m.generatedAt))}. Browser checked publication: ${esc(time(m.browserCheckedAt))}.</p>
    <p class="mt-3 text-sm">${m.deals?.length || 0} retained rows across ${m.articles?.length || 0} discovered roundups. ${h.pending} awaiting capture; ${h.unavailable} failed or without a supported public table. Archive listing ${m.archive?.complete ? 'traversal complete' : `backfill in progress (next page ${m.archive?.nextPage || 2})`}. Previously captured rows are retained without an age cutoff. Repeated mentions in different roundups remain separate source observations; counts are not unique transaction totals.</p>
    <p class="mt-3 text-sm">GitHub checks every six hours, with sequential requests at least three seconds apart and at most 32 requests per run. Access refusals pause collection for at least 24 hours. Scheduled runs reconcile recent roundups and resume older work. This browser checks published captures every five minutes while visible and on return.</p>
    ${m.cooldownUntil ? `<p class="mt-3 text-sm">Source cooldown until ${esc(time(m.cooldownUntil))}.</p>` : ''}
    ${m.error || m.readError ? `<p class="mt-3 text-sm">Latest problem: ${esc(m.error || m.readError)}. Saved rows remain readable.</p>` : ''}
    <p class="mt-3 text-xs text-slate-500">${esc((m.articles || []).find(a => a.notes?.length)?.notes.join('\n') || '')}</p>
    ${newsCoverage()}
    <details class="mt-4"><summary>Roundup capture history</summary><div style="max-height:340px;overflow:auto">${(m.articles || []).map(a => `<p class="mt-2 text-xs">${link(a)} · ${esc(a.title)} · ${esc(a.status)}${a.rows != null ? ` · ${a.rows} rows` : ''}${a.error ? ` · ${esc(a.error)}` : ''}</p>`).join('')}</div></details>`, { size:'wide' });
}
// The From–To pickers sit beside the Funding period dropdown and drive it: a typed range becomes the
// dropdown's one custom option, and a quick pick fills the two dates it selects so the reader sees
// the bounds. Both write ONE filter value, so rows, the count and the export read one predicate.
function rangeControl({ today, weekEnd, min, max }) {
  const input = (edge, label) => `<input type="date" data-period-edge="${edge}" aria-label="${label}" title="${label} (deal funding date)"
    ${min ? `min="${esc(min)}"` : ''} ${max ? `max="${esc(max)}"` : ''}
    class="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500">`;
  const html = `<div data-period-range class="inline-flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-600">
    <span>From</span>${input('from', 'Funding from')}<span>To</span>${input('to', 'Funding to')}</div>`;
  const boundsOf = value => periodBounds(value, today, weekEnd) || { from:'', to:'' };
  return { html, wire(host) {
    const select = host.querySelector('[data-table-filter="0"]'), box = host.querySelector('[data-period-range]');
    if (!select || !box) return null;
    select.after(box);
    const from = box.querySelector('[data-period-edge="from"]'), to = box.querySelector('[data-period-edge="to"]');
    const show = () => { const b = boundsOf(select.value); from.value = b.from || ''; to.value = b.to || ''; };
    const apply = () => {
      const value = rangeValue(from.value, to.value);
      [...select.options].filter(o => isRangeValue(o.value) && o.value !== value).forEach(o => o.remove());
      if (isRangeValue(value) && ![...select.options].some(o => o.value === value)) select.add(new Option(rangeLabel(value), value));
      if (select.value !== value) { select.value = value; select.dispatchEvent(new Event('change', { bubbles:true })); }
      show();
    };
    show();
    select.addEventListener('change', show);
    from.addEventListener('change', apply); to.addEventListener('change', apply);
    return () => { select.removeEventListener('change', show); from.removeEventListener('change', apply); to.removeEventListener('change', apply); };
  } };
}
function newsLine() {
  const d = dealFeed.meta(), ok = d.feeds.filter(f => f.ok).length;
  if (d.readError && !d.generatedAt) return 'Other publishers: capture could not be read';
  if (!d.generatedAt) return 'Other publishers: reading…';
  const age = Math.max(0, Math.round((Date.now() - Date.parse(d.generatedAt)) / 60000));
  const ago = age < 60 ? `${age} min ago` : `${Math.round(age / 60)} h ago`;
  return `${ok} of ${d.feeds.length} publisher feeds read ${ago}${d.refreshing ? ' · fetching the latest now…' : ''}`;
}
function newsCoverage() {
  const d = dealFeed.meta();
  const rows = d.feeds.map(f => `<p class="mt-1 text-xs">${esc(f.id)} · ${f.ok ? `${f.items} stories, ${f.deals} deals read` : `not read (${esc(f.error || 'failed')}) · last good ${esc(time(f.lastOkAt))}`}</p>`).join('');
  return `<h3 class="mt-5 font-display text-sm font-bold text-slate-900">Other publishers</h3>
    <p class="mt-2 text-sm">Funding and M&amp;A headlines from Entrackr, Inc42 news, YourStory, Economic Times, Mint, Business Standard, The Hindu BusinessLine, Hindustan Times, Times of India, TechCrunch and Tech in Asia feeds, plus Google News searches that bring in Moneycontrol, VCCircle and other desks. A deal is read only from a headline that plainly states who raised or who bought; a field the headline does not state stays blank. Listed companies and deals placed outside India are left out.</p>
    <p class="mt-2 text-sm">Reports of one deal are folded into one row (same company, compatible round and size, within 30 days). Each field is taken from the most credible source that states it — Inc42 Funding Galore table, then Entrackr, VCCircle, Economic Times, Mint, Business Standard / Moneycontrol / Inc42, BusinessLine, YourStory, Hindustan Times, Times of India, then other outlets — and any disagreement is shown on the row. Amounts in different currencies are never compared. Tracxn publishes no free per-deal feed, so it is not read.</p>
    <p class="mt-2 text-sm">${d.count} reports captured · prepared ${esc(time(d.generatedAt))} · browser checked ${esc(time(d.checkedAt))}${d.readError ? ` · latest read failed: ${esc(d.readError)}; saved reports remain` : ''}.</p>
    <p class="mt-2 text-sm">Kept current automatically: GitHub reads every feed hourly; if this page finds the capture more than 75 minutes old it starts a fresh read itself (at most every 30 minutes); and the page re-reads the published file every five minutes, and every minute while a read is running.</p>
    <details class="mt-2"><summary class="text-sm">Feed status</summary>${rows}</details>`;
}
// A6 + A5: every deal row shows its sector and sub-sector under one clean name each
// (data/private-sectors.js); the source's own spellings stay on the row (`sectorAsPublished`,
// `subsectorAsPublished`) and in the export's original source fields.
const dealRows = () => withCanonicalSectors(dealFeed.consolidated(feed.rows()));

// A4: the Sectors filter takes one sector from its dropdown OR several from this picker. Several are
// written into the same filter value (`sectors:A|B`), so the count, the saved view and the export all
// read one predicate. The list opens on <body>, positioned from the button, so the table card cannot
// clip it.
function sectorFilter(rows) {
  const names = [...new Set(rows.map(r => r.sector).filter(v => v && !/^[-–—_]$/.test(v)))].sort((a, b) => a.localeCompare(b));
  return { label:'Sectors', options:[{ value:'all', label:'All sectors' }, ...names.map(value => ({ value, label:value }))],
    normalizeValue:canonicalSectorValue, accepts:v => isSectorSet(v) || isSubValue(v), optionFor:value => ({ value, label:sectorValueLabel(value) }),
    match:sectorValueMatches };
}
// The list is read when the picker opens, from the rows the table holds now, so a capture that lands
// after the toolbar was drawn is never missing from it.
let pickerRows = [];
function sectorPicker(rows) {
  pickerRows = rows;
  const html = `<button type="button" data-sector-pick aria-haspopup="true" aria-expanded="false" title="Choose sectors and sub-sectors"
    class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500">Sectors &amp; sub-sectors…</button>`;
  return { html, wire(host) {
    const select = host.querySelector('[data-table-filter="1"]'), btn = host.querySelector('[data-sector-pick]');
    if (!select || !btn) return null;
    select.after(btn);
    let menu = null;
    const close = (focusBack = false) => {
      if (!menu) return;
      menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', onKey, true);
      if (focusBack) btn.focus();
    };
    const outside = e => { if (menu && !menu.contains(e.target) && e.target !== btn) close(); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(true); } };
    const apply = list => {
      const value = sectorSetValue(list);
      const custom = v => isSectorSet(v) || isSubValue(v);
      [...select.options].filter(o => custom(o.value) && o.value !== value).forEach(o => o.remove());
      if (custom(value) && ![...select.options].some(o => o.value === value)) select.add(new Option(sectorValueLabel(value), value));
      if (select.value !== value) { select.value = value; select.dispatchEvent(new Event('change', { bubbles:true })); }
    };
    // A5: a tree — each sector with its deal count, opening to the sub-sectors its deals were filed
    // under. Ticking a sector takes all of it; ticking sub-sectors takes just those. A find box narrows
    // the list, because 30 sectors and ~200 sub-sectors is the "long list" the client asked to tame.
    const open = () => {
      const chosen = new Set(sectorSetOf(select.value));
      const tree = sectorTree(pickerRows);
      menu = document.createElement('div');
      menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'Choose sectors and sub-sectors');
      menu.dataset.sectorMenu = '';
      menu.className = 'z-50 rounded-xl bg-white p-3 shadow-lg ring-1 ring-slate-200';
      const r = btn.getBoundingClientRect();
      Object.assign(menu.style, { position:'fixed', top:`${Math.round(r.bottom + 6)}px`, left:`${Math.round(Math.max(8, Math.min(r.left, window.innerWidth - 348)))}px`, width:'340px' });
      // A saved choice is matched by sub-sector identity, not spelling, so it stays ticked after a refresh.
      const isChosen = (sector, sub) => [...chosen].some(item => sameSubItem(item, sector, sub));
      const node = n => {
        const whole = chosen.has(n.sector), some = n.subs.some(s => isChosen(n.sector, s.name));
        return `<div data-sector-node="${esc(n.sector)}">
          <div class="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-slate-700 hover:bg-slate-50">
            <label class="flex min-w-0 flex-1 items-center gap-2"><input type="checkbox" class="accent-indigo-600" data-sector-box value="${esc(n.sector)}"${whole ? ' checked' : ''}><span class="truncate">${esc(n.sector)}</span></label>
            <span class="text-xs tabular-nums text-slate-400">${n.count}</span>
            ${n.subs.length ? `<button type="button" data-sector-expand aria-expanded="${some ? 'true' : 'false'}" title="Show its sub-sectors" class="rounded px-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50">${some ? '▾' : '▸'} ${n.subs.length}</button>` : ''}
          </div>
          <div data-sector-subs class="ml-6 border-l border-slate-100 pl-2"${some ? '' : ' hidden'}>${n.subs.map(s => `<label data-sub-row class="flex items-center gap-2 rounded-md px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-50">
            <input type="checkbox" class="accent-indigo-600" data-sub-box value="${esc(subValue(n.sector, s.name))}"${whole || isChosen(n.sector, s.name) ? ' checked' : ''}><span class="truncate">${esc(s.name)}</span><span class="ml-auto tabular-nums text-slate-400">${s.count}</span></label>`).join('')}</div></div>`;
      };
      menu.innerHTML = `<p class="text-xs font-semibold text-slate-700">Choose sectors, or open one to pick its sub-sectors</p>
        <input type="search" data-sector-find placeholder="Find a sector or sub-sector" aria-label="Find a sector or sub-sector" class="mt-2 w-full rounded-md border border-slate-200 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
        <div data-sector-list class="mt-2 max-h-80 overflow-y-auto">${tree.map(node).join('')}</div>
        <div class="mt-2 flex items-center justify-between border-t pt-2">
          <button type="button" data-sector-clear class="rounded-md px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-50">Clear</button>
          <button type="button" data-sector-apply class="rounded-md bg-indigo-600 px-3 py-1 text-sm font-semibold text-white">Show these</button></div>`;
      document.body.appendChild(menu);
      // The picker never runs off the window: the list shrinks to the room below the button (Clear and
      // Show these stay on screen), and opens above the button when there is more room there.
      const fit = () => {
        const list = menu.querySelector('[data-sector-list]'); list.style.maxHeight = '';
        const b = btn.getBoundingClientRect(), chrome = menu.offsetHeight - list.offsetHeight, margin = 8;
        const below = window.innerHeight - b.bottom - 6 - margin, above = b.top - 6 - margin;
        const up = menu.offsetHeight > below && above > below;
        list.style.maxHeight = `${Math.max(96, Math.min(list.offsetHeight, (up ? above : below) - chrome))}px`;
        menu.style.top = `${Math.round(up ? Math.max(margin, b.top - 6 - menu.offsetHeight) : b.bottom + 6)}px`;
      };
      fit();
      btn.setAttribute('aria-expanded', 'true');
      const sync = n => { // the sector box reads its sub-sectors: all ticked, some (half), or none
        const subs = [...n.querySelectorAll('[data-sub-box]')], box = n.querySelector('[data-sector-box]');
        if (!subs.length) return;
        const on = subs.filter(b => b.checked).length;
        box.checked = on === subs.length; box.indeterminate = on > 0 && on < subs.length;
      };
      menu.querySelectorAll('[data-sector-node]').forEach(n => {
        sync(n);
        n.querySelector('[data-sector-box]').addEventListener('change', e => { n.querySelectorAll('[data-sub-box]').forEach(b => { b.checked = e.target.checked; }); e.target.indeterminate = false; });
        n.querySelectorAll('[data-sub-box]').forEach(b => b.addEventListener('change', () => sync(n)));
        const ex = n.querySelector('[data-sector-expand]'), list = n.querySelector('[data-sector-subs]');
        ex?.addEventListener('click', () => { const show = list.hidden; list.hidden = !show; ex.setAttribute('aria-expanded', String(show)); ex.textContent = `${show ? '▾' : '▸'} ${n.querySelectorAll('[data-sub-box]').length}`; });
      });
      menu.querySelector('[data-sector-find]').addEventListener('input', e => {
        const q = e.target.value.trim().toLowerCase();
        menu.querySelectorAll('[data-sector-node]').forEach(n => {
          const hit = n.dataset.sectorNode.toLowerCase().includes(q);
          let subHit = false;
          // The `hidden` utility, not the attribute: a row's own `flex` class would win over [hidden].
          n.querySelectorAll('[data-sub-row]').forEach(row => { const m = !q || hit || row.textContent.toLowerCase().includes(q); row.classList.toggle('hidden', !m); subHit ||= !!q && !hit && m; });
          n.classList.toggle('hidden', !!q && !hit && !subHit);
          if (subHit) n.querySelector('[data-sector-subs]').hidden = false;
        });
      });
      const picked = () => [...menu.querySelectorAll('[data-sector-node]')].flatMap(n => {
        const box = n.querySelector('[data-sector-box]');
        return box.checked ? [box.value] : [...n.querySelectorAll('[data-sub-box]:checked')].map(b => b.value);
      });
      menu.querySelector('[data-sector-clear]').onclick = () => { apply([]); close(true); };
      menu.querySelector('[data-sector-apply]').onclick = () => { apply(picked()); close(true); };
      (menu.querySelector('[data-sector-find]') || menu.querySelector('button'))?.focus();
      document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', onKey, true);
    };
    const toggle = () => (menu ? close() : open());
    btn.addEventListener('click', toggle);
    return () => { btn.removeEventListener('click', toggle); close(); };
  } };
}
const bothControls = (a, b) => ({ html:`${a.html}${b.html}`, wire(host) {
  const offA = a.wire(host), offB = b.wire(host);
  return () => { offA?.(); offB?.(); };
} });

function chartCard(all) {
  const btn = `<button type="button" data-fund-toggle aria-expanded="${chart.open}" class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500">${chart.open ? 'Hide' : 'Show'} funding by sector</button>`;
  if (!chart.open) return { btn, html: '' };
  const data = sectorFunding(all, { today: istToday(), quarters: chart.quarters, measure: chart.measure });
  const seg = (attr, value, label, on) => `<button type="button" ${attr}="${value}" aria-pressed="${on}" class="rounded-md px-2 py-1 text-xs font-semibold ${on ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}">${label}</button>`;
  const n = data.notes;
  const left = [n.noAmount ? `${n.noAmount} with no amount disclosed` : '', n.otherCurrency ? `${n.otherCurrency} reported in another currency` : ''].filter(Boolean);
  const html = `<section data-fund-chart class="mb-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div><h3 class="font-display text-sm font-bold text-slate-900">Funding by sector, quarter by quarter</h3>
        <p class="text-xs text-slate-500">All Indian private funding rounds captured — not narrowed by scope or the table's filters. Click a bar or a sector to show those deals below.</p></div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-lg bg-slate-50 p-0.5 ring-1 ring-slate-200">${seg('data-fund-measure', 'usd', 'Amount ($)', chart.measure === 'usd')}${seg('data-fund-measure', 'count', 'Number of deals', chart.measure === 'count')}</div>
        <div class="inline-flex rounded-lg bg-slate-50 p-0.5 ring-1 ring-slate-200">${seg('data-fund-quarters', '4', '1 year', chart.quarters === 4)}${seg('data-fund-quarters', '8', '2 years', chart.quarters === 8)}</div>
      </div>
    </div>
    <div class="mt-3">${sectorFundingChartHtml(data)}</div>
    <p class="mt-2 text-xs text-slate-500">${n.deals} funding rounds filed under a sector in this window, by each deal's own date${n.latestDay ? ` (latest ${esc(formatDay(n.latestDay))})` : ''}. Dollar totals add only rounds reported in US dollars${left.length ? ` — ${left.join(' and ')} count as deals but add nothing to the dollar bars` : ''}. Left out: acquisitions, mergers and talks${n.noSector ? `; ${n.noSector} deals read from news headlines with no sector` : ''}${n.undated ? `; ${n.undated} rounds with no date` : ''}. Calendar quarters; the latest is marked “to date”.</p>
  </section>`;
  return { btn, html };
}
// B5: SECTOR NEWS on the tab — "anything that's happening in the sector". The sectors offered are the
// ones the current scope's deals are filed under (Portfolio: the family's private companies; Watchlist:
// watched companies; Universe: every sector with a word list), so the panel follows the scope switch.
const NEWS_KEY = 'glow:private-market:sector-news:v1';
let newsPanel = (() => { try { const v = JSON.parse(localStorage.getItem(NEWS_KEY) || 'null'); if (v && typeof v === 'object') return { open: v.open === true, sectors: Array.isArray(v.sectors) ? v.sectors.filter(x => typeof x === 'string') : [] }; } catch {} return { open: false, sectors: [] }; })();
const saveNews = () => { try { localStorage.setItem(NEWS_KEY, JSON.stringify({ open: newsPanel.open, sectors: newsPanel.sectors })); } catch {} };
let offNewsPanel = null;
function sectorNewsPanel(scope, rows, holdingOf = () => null) {
  const btn = `<button type="button" data-sector-news-toggle aria-expanded="${newsPanel.open}" class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500">${newsPanel.open ? 'Hide' : 'Show'} sector news</button>`;
  if (!newsPanel.open) return { btn, html: '' };
  const state = sectorNews.status();
  const card = body => `<section data-sector-news class="mb-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
    <h3 class="font-display text-sm font-bold text-slate-900">What is happening in the sector</h3>${body}</section>`;
  if (state === 'idle' || state === 'loading') return { btn, html: card('<p class="mt-2 text-sm text-slate-500">Reading sector news…</p>') };
  if (state === 'failed') return { btn, html: card(`<p class="mt-2 text-sm text-slate-600">Sector news could not be read right now (${esc(sectorNews.readError() || 'unreadable')}). This is a failed read, not a quiet sector.</p>`) };
  const counts = new Map();
  const realSector = x => x && !/^[-–—_]$/.test(x);
  // B3: under Portfolio every family private company is placed — its own captured deal's sector first,
  // else the reviewed list — so a company with no captured round still gets its sector's news.
  let family = null;
  if (scope === 'portfolio') {
    const dealSector = new Map();
    for (const r of rows) { const c = holdingOf(r); if (c && realSector(r.sector) && !dealSector.has(c.id)) dealSector.set(c.id, r.sector); }
    family = familySectors(companiesInView() || [], c => dealSector.get(c.id) || null);
    for (const [x, list] of family.bySector) counts.set(x, list.length);
  } else for (const r of rows) if (realSector(r.sector)) counts.set(r.sector, (counts.get(r.sector) || 0) + 1);
  const known = new Set(sectorNews.sectorsByCount());
  const inScope = scope === 'universe' ? sectorNews.sectorsByCount() : [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([x]) => x);
  const offered = inScope.filter(x => known.has(x));
  const unread = inScope.filter(x => !known.has(x));
  const companies = scope === 'universe' ? 0 : family ? (companiesInView() || []).length : new Set(rows.map(r => profileKey(r.company))).size;
  const withSector = scope === 'universe' ? 0 : family ? companies - family.unknown.length : new Set(rows.filter(r => counts.has(r.sector)).map(r => profileKey(r.company))).size;
  if (!offered.length) {
    const why = scope === 'portfolio' ? (companiesInView() ? 'None of the family’s private companies has a known sector, so there is no sector to read news for.' : 'Reading the family’s private companies…')
      : scope === 'watchlist' ? 'None of your watchlist companies has a sector on a captured deal, so there is no sector to read news for.' : 'No sector news has been built yet.';
    return { btn, html: card(`<p class="mt-2 text-sm text-slate-600">${why}</p>`) };
  }
  // Several sectors can be chosen from one dropdown; none chosen reads as every offered sector.
  const chosen = newsPanel.sectors.filter(x => offered.includes(x));
  const shown = chosen.length ? chosen : offered;
  const m = sectorNews.meta();
  const merged = new Map();
  for (const x of shown) for (const it of sectorNews.forSector(x)?.items || []) {
    const key = it.url || it.title, hit = merged.get(key);
    if (hit) { if (!hit.sectors.includes(x)) hit.sectors.push(x); } else merged.set(key, { ...it, sectors: [x] });
  }
  const at = it => Date.parse(it.at || it.firstSeenAt || '') || 0;
  const items = [...merged.values()].sort((a, b) => at(b) - at(a));
  const total = shown.reduce((n, x) => n + (sectorNews.forSector(x)?.count || 0), 0);
  const label = chosen.length === 0 ? `All sectors (${offered.length})` : chosen.length <= 2 ? chosen.join(', ') : `${chosen.length} sectors`;
  const picker = `<details data-sector-news-select class="relative">
      <summary class="cursor-pointer list-none rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">Sector: ${esc(label)} ▾</summary>
      <div class="absolute left-0 z-20 mt-1 max-h-72 w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-xl bg-white p-2 shadow-xl ring-1 ring-slate-200 scrollbar-thin">
        <label class="flex items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-600 hover:bg-slate-50"><input type="checkbox" class="accent-indigo-600" data-sector-news-all ${chosen.length ? '' : 'checked'}> All sectors</label>
        ${offered.map(x => `<label class="flex items-center gap-2 rounded px-1.5 py-1 text-xs text-slate-700 hover:bg-slate-50"><input type="checkbox" class="accent-indigo-600" data-sector-news-box value="${esc(x)}" ${chosen.includes(x) ? 'checked' : ''}><span class="truncate">${esc(x)}</span><span class="ml-auto tabular-nums text-slate-400">${sectorNews.forSector(x).count}</span></label>`).join('')}
      </div></details>`;
  const scopeNote = family ? `${withSector} of ${companies} family companies have a known sector.`
    : scope === 'watchlist' ? `${withSector} of ${companies} watched companies carry a sector.` : '';
  const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500';
  const td = 'px-3 py-2 align-top';
  const row = it => {
    const url = safeHttpUrl(it.url), when = day(it.at || it.firstSeenAt);
    const title = url ? `<a data-norow href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="text-slate-800 hover:text-brand-600 hover:underline">${esc(it.title)}</a>` : esc(it.title);
    return `<tr data-sector-news-item class="border-t border-slate-100"><td class="${td} whitespace-nowrap text-xs tabular-nums text-slate-500">${esc(when || '—')}</td><td class="${td} text-sm">${title}</td><td class="${td} whitespace-nowrap text-xs text-slate-600" title="${esc(`Matched “${it.term}”`)}">${esc(it.sectors.join(', '))}</td><td class="${td} whitespace-nowrap text-xs text-slate-500">${esc(it.publisher || '—')}</td></tr>`;
  };
  const table = items.length
    ? `<div class="mt-3 overflow-auto rounded-xl ring-1 ring-slate-100 scrollbar-thin" style="max-height:440px"><table class="w-full text-left"><thead class="sticky top-0 bg-slate-50"><tr><th scope="col" class="${th}">Date</th><th scope="col" class="${th}">Headline</th><th scope="col" class="${th}">Sector</th><th scope="col" class="${th}">Source</th></tr></thead><tbody>${items.map(row).join('')}</tbody></table></div>`
    : `<p class="mt-3 text-sm text-slate-600">No headline in the last ${m.windowDays} days for ${esc(label)}.</p>`;
  // Under Portfolio: which family companies sit in each chosen sector, and the ones with no known sector.
  const companyTable = family ? `<div class="mt-3 overflow-auto rounded-xl ring-1 ring-slate-100"><table class="w-full text-left" data-sector-news-companies><thead class="bg-slate-50"><tr><th scope="col" class="${th}">Sector</th><th scope="col" class="${th}">Family companies</th></tr></thead><tbody>
      ${shown.map(x => `<tr class="border-t border-slate-100"><td class="${td} whitespace-nowrap text-xs font-semibold text-slate-700">${esc(x)}</td><td class="${td} text-xs text-slate-700">${(family.bySector.get(x) || []).map(c => { const why = c.from === 'deal' ? 'Sector from its own captured funding round' : `Sector from the reviewed list: ${c.basis || ''}`; const url = c.source && safeUrl(c.source); return url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="underline decoration-dotted underline-offset-2 hover:text-indigo-700" title="${esc(`${why} — source`)}">${esc(c.name)}</a>` : `<span title="${esc(why)}">${esc(c.name)}</span>`; }).join(', ')}</td></tr>`).join('')}
      ${family.unknown.length ? `<tr class="border-t border-slate-100" data-sector-news-unknown><td class="${td} whitespace-nowrap text-xs font-semibold text-slate-500">Not known</td><td class="${td} text-xs text-slate-500">${family.unknown.map(n => { const why = unplacedWhy(n); return why ? `<span title="${esc(why)}" class="underline decoration-dotted underline-offset-2">${esc(n)}</span>` : esc(n); }).join(', ')}</td></tr>` : ''}
    </tbody></table></div>` : '';
  const html = card(`<div class="mt-2 flex flex-wrap items-center gap-3">${picker}<span class="text-xs text-slate-500">${items.length < total ? `Newest ${items.length} of ${total} headlines` : `${items.length} headlines`} · last ${m.windowDays} days · news read ${esc(time(m.newsCapturedAt))}${scopeNote ? ` · ${scopeNote}` : ''}</span></div>
    ${table}
    ${companyTable}
    ${unread.length ? `<p class="mt-2 text-xs text-slate-500">No word list yet for: ${esc(unread.join(', '))}.</p>` : ''}`);
  return { btn, html };
}
function wireNewsPanel(root) {
  offNewsPanel?.(); offNewsPanel = null;
  root.querySelector('[data-sector-news-toggle]')?.addEventListener('click', () => {
    newsPanel = { ...newsPanel, open: !newsPanel.open }; saveNews();
    if (newsPanel.open) void sectorNews.load();
    paint();
  });
  const box = root.querySelector('[data-sector-news-select]');
  if (box) {
    // Keep the dropdown open across the repaint a tick causes, so several sectors can be ticked in a row.
    if (newsPanel.menuOpen) box.open = true;
    box.addEventListener('toggle', () => { newsPanel.menuOpen = box.open; });
    const outside = e => { if (box.open && !box.contains(e.target)) { box.open = false; newsPanel.menuOpen = false; } };
    document.addEventListener('click', outside);
    offNewsPanel = () => document.removeEventListener('click', outside);
    box.querySelector('[data-sector-news-all]')?.addEventListener('change', () => { newsPanel = { ...newsPanel, sectors: [] }; saveNews(); paint(); });
    box.querySelectorAll('[data-sector-news-box]').forEach(c => c.addEventListener('change', () => {
      const picked = [...box.querySelectorAll('[data-sector-news-box]:checked')].map(x => x.value);
      newsPanel = { ...newsPanel, sectors: picked }; saveNews(); paint();
    }));
  }
}
// Clicking the chart narrows the table: the sector (if it is one sector) and the quarter (if a bar piece).
// An "Other sectors" piece narrows to exactly the sectors it groups (a multi-sector value), never to the
// sector chosen before it or to every sector.
function narrowTo({ sector, quarter, sectors }) {
  const root = ctxRef?.root; if (!root) return;
  const setFilter = (index, value, label) => {
    const select = root.querySelector(`[data-table-filter="${index}"]`); if (!select) return;
    if (index === 1) { const custom = v => isSectorSet(v) || isSubValue(v); [...select.options].filter(o => custom(o.value) && o.value !== value).forEach(o => o.remove()); }
    if (![...select.options].some(o => o.value === value)) select.add(new Option(label, value));
    if (select.value !== value) { select.value = value; select.dispatchEvent(new Event('change', { bubbles: true })); }
  };
  // The chart counts announced funding rounds only (no acquisitions, mergers or talks), so its drill-down
  // narrows the deal type the same way; the table's count and export then describe the piece clicked.
  const types = [...root.querySelectorAll('[data-table-filter]')].find(x => x.getAttribute('aria-label') === 'Deal types');
  if (types) { const v = 'announced-funding'; if (types.value !== v && [...types.options].some(o => o.value === v)) { types.value = v; types.dispatchEvent(new Event('change', { bubbles: true })); } }
  if (quarter) { const { from, to } = quarterRange(quarter); const v = rangeValue(from, to); setFilter(0, v, rangeLabel(v)); }
  if (sector === OTHER_SECTORS) {
    const group = (sectors || []).filter(Boolean);
    if (group.length) { const v = sectorSetValue(group); setFilter(1, v, sectorValueLabel(v)); }
  } else if (sector) setFilter(1, sector, sector);
  root.querySelector('[data-table-scroll]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function wireChart(root) {
  offChart?.(); offChart = null;
  root.querySelector('[data-fund-toggle]')?.addEventListener('click', () => { chart = { ...chart, open: !chart.open }; saveChart(); paint(); });
  const card = root.querySelector('[data-fund-chart]'); if (!card) return;
  card.querySelectorAll('[data-fund-measure]').forEach(b => b.addEventListener('click', () => { chart = { ...chart, measure: b.dataset.fundMeasure }; saveChart(); paint(); }));
  card.querySelectorAll('[data-fund-quarters]').forEach(b => b.addEventListener('click', () => { chart = { ...chart, quarters: Number(b.dataset.fundQuarters) }; saveChart(); paint(); }));
  offChart = wireSectorFundingChart(card, narrowTo);
}

function paint() {
  if (!ctxRef) return;
  const root = ctxRef.root, m = feed.meta(), all = dealRows(), h = feed.health();
  // A holding category narrows Universe to the family's private companies held that way, so it reads
  // as Portfolio here; the period default and the text follow it.
  const scope = ['portfolio', 'watchlist'].includes(ctxRef.scope) ? ctxRef.scope : heldCategory() ? 'portfolio' : 'universe';
  const { rows, holdingOf, matched } = scopeRows(all, scope);
  const searchText = root.querySelector('[data-table-search]')?.value;
  const focused = root.contains(document.activeElement) ? document.activeElement : null;
  const input = focused?.matches('[data-table-search]') ? { value:focused.value, start:focused.selectionStart, end:focused.selectionEnd } : null;
  const selected = focused?.matches('select') ? focused.getAttribute('aria-label') : null;
  const edge = focused?.dataset?.periodEdge || null;
  view = table?.view || view;
  // Search, sort and the other filters carry across a scope change; the period moves to the new
  // scope's own default only while it is still the old one's, since a week rarely holds the family's.
  if (view && viewScope && viewScope !== scope && view.filters?.[0] === PERIOD_DEFAULT[viewScope]) view = { ...view, filters: [PERIOD_DEFAULT[scope], ...view.filters.slice(1)] };
  viewScope = scope;
  const scroll = root.querySelector('[data-table-scroll]');
  const position = scroll ? { top:scroll.scrollTop, left:scroll.scrollLeft } : null;
  offTable?.(); offTable = null;
  const latestArticle = [...(m.articles || [])].filter(a => a.status === 'ok').sort((a,b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))[0];
  const weekEnd = latestWeekEnd(rows, istToday());
  // Business model: the sources spell one mix many ways ("B2B-B2C", "B2B, B2C", "B2C/B2B", "B2B – B2C"),
  // which listed the same choice up to a dozen times. Each model is offered once and a deal matches every
  // model it names; the cell still shows the source's own wording.
  const modelCounts = new Map();
  for (const r of rows) for (const m of businessModelsOf(r.businessModel)) modelCounts.set(m, (modelCounts.get(m) || 0) + 1);
  const businessModelFilter = { label:'Business models', options:[{ value:'all', label:'All business models' },
    ...BUSINESS_MODELS.filter(m => modelCounts.has(m)).map(m => ({ value:m, label:`${m} (${modelCounts.get(m)})` }))],
    match:(r, v) => v === 'all' || !v || businessModelsOf(r.businessModel).includes(v) };
  const options = (key, label) => ({ label, options:[{ value:'all', label:`All ${label.toLowerCase()}` }, ...[...new Set(rows.map(r => r[key]).filter(v => v && !/^[-–—_]$/.test(v)))].sort().map(value => ({ value,label:value }))], match:(r,v) => v === 'all' || !v || r[key] === v });
  // Funding period: quick picks plus a From–To range, on each deal's own funding date (funding-period.js).
  const today = istToday(), days = rows.map(fundingDay).filter(Boolean).sort();
  const periodFilter = { label:'Funding period', value:PERIOD_DEFAULT[scope],
    options:PERIOD_PICKS.map(({ value, label }) => ({ value, label:value === 'latest' ? `Latest week (to ${weekEnd})` : label })),
    normalizeValue:normalizePeriod, accepts:isRangeValue, optionFor:value => ({ value, label:rangeLabel(value) }),
    match:periodMatcher({ today, weekEnd }) };
  const periodRange = rangeControl({ today, weekEnd, min:days[0] || '', max:[days.at(-1) || '', today].sort().at(-1) });
  table = scoreTable({ rows, key:r => r.id, name:r => r.company, watchKey:() => null, showWatchFilter:false,
    showRank:false, showAvatar:false, nameWrap:true, nameMaxPx:210, dense:true, wrapHeads:true, nameAfter:1,
    sub:r => [holdingOf(r) ? (nameKey(holdingOf(r).name) === nameKey(r.company) ? 'Family holding' : `Family holding · ${holdingOf(r).name}`) : '', r.conflicts?.length ? 'Sources differ' : '', r.sourceMissing ? 'Retained · removed from source' : ''].filter(Boolean).join(' · '),
    searchPlaceholder:'Search company, investor, sector or round...', searchable:r => [...fields.map(([key]) => valueOf(r, key)), holdingOf(r)?.name || '', ...sourceList(r).map(src => src.publisher)].join(' '),
    columns: [...fields.filter(([key]) => key !== 'company').map(([key,label]) => ({ label, get:r => cell(valueOf(r, key)), html:true, sortable:key !== 'amount', sortValue:r => key === 'date' ? r.dateISO || '' : valueOf(r, key) })),
      { label:'Sources', get:sourcesCell, html:true, sortable:true, sortValue:r => sourceList(r).length }],
    initialSort:{ key:'Deal date', dir:'desc' }, initialView:view,
    filters:[periodFilter,
      sectorFilter(rows), fundingRoundFilter(rows), businessModelFilter,
      // Appended last, so a view saved before it existed keeps every earlier filter in its place.
      { label:'Deal types', options:[{ value:'all', label:'All deal types' }, { value:'funding', label:'Funding rounds' }, { value:'mna', label:'Acquisitions & mergers' }, { value:'talks', label:'In talks (reported)' }, { value:'announced-funding', label:'Funding rounds, announced (as in the chart)' }], match:(r,v) => !v || v === 'all' ? true : v === 'announced-funding' ? isFundingRound(r) : v === 'funding' ? r.kind === 'funding' || !r.kind : v === 'mna' ? r.kind === 'acquisition' || r.kind === 'merger' : r.status === 'talks' }],
    toolbarControls:bothControls(periodRange, sectorPicker(rows)),
    loading:!m.generatedAt && !m.readError,
    emptyMessage:emptyText(scope, all),
    countNoun:'deals', fillMode:'windowed', stickyHead:'max(320px, calc(100vh - 340px))', onRowClick:details,
    bookmarkDate:r => r.dateISO, bookmarkSource:r => sourceList(r)[0]?.publisher || 'Inc42 Funding Galore', link:r => safeUrl(r.sourceUrl || r.url), exportName:`glow-private-market-news-${scope}`,
    onExport:visible => exportRows({ filename:`glow-private-market-news-${scope}`, sheetName:'Private market funding', rows:visible,
      columns:[...(scope === 'portfolio' ? [{ key:'familyHolding', header:'Family holding (matched by exact name)', get:r => holdingOf(r)?.name || '', width:28 }] : []), ...fields.map(([key,header]) => ({ key,header,get:r => valueOf(r, key),width:key === 'investors' ? 70 : 24 })), { key:'acquirer', header:'Acquirer', get:r => r.acquirer || '' }, { key:'status', header:'Status', get:r => r.status === 'talks' ? 'In talks (reported)' : 'Announced' },
        { key:'sources', header:'Reported by (most credible first)', get:r => sourceList(r).map(src => `${src.publisher}: ${src.url}`).join('\n'), width:60 }, { key:'conflicts', header:'Where sources differ', get:r => (r.conflicts || []).map(c => `${c.field}: shown ${c.chosen.value} (${c.chosen.publisher}); also ${c.others.map(o => `${o.value} (${o.publisher})`).join(', ')}`).join('\n'), width:50 }, ...['sourceUrl','sourceTitle','publishedAt','firstSeenAt','updatedAt','sourceMissing'].map(key => ({ key,header:key,get:r => String(r[key] ?? '') })),
        { key:'notes',header:'Source footnotes',get:r => (m.articles || []).find(a => a.url === r.sourceUrl)?.notes?.join('\n') || '' }, { key:'sourceFields',header:'All original source fields',get:r => JSON.stringify(r.sourceFields) }, { key:'revisions',header:'Prior source versions',get:r => JSON.stringify(r.revisions || []) }] }),
  });
  const fund = chartCard(all), news = sectorNewsPanel(scope, rows, holdingOf);
  root.innerHTML = `${sectionHead({ title:'Private Market', description:scopeText(scope, matched), meta:`<span class="inline-flex flex-wrap items-center gap-2">${news.btn}${fund.btn}<span class="text-xs text-slate-500">${esc(h.label)}</span></span>` })}
    ${news.html}${fund.html}${table.html}<p class="mt-3 text-xs text-slate-500">Latest Inc42 roundup published ${esc(time(latestArticle?.publishedAt))} · Inc42 listing checked ${esc(time(m.sourceCheckedAt))} · ${newsLine()} · <button type="button" data-private-market-coverage class="text-brand-600 hover:underline">Coverage & source notes</button></p>`;
  offTable = table.wire(root); wireChart(root); wireNewsPanel(root); root.querySelector('[data-private-market-coverage]').onclick = coverage;
  const next = root.querySelector('[data-table-scroll]'); if (position && next) { next.scrollTop = position.top; next.scrollLeft = position.left; }
  const search = root.querySelector('[data-table-search]'); if (search && searchText != null) search.value = searchText;
  if (edge) root.querySelector(`[data-period-edge="${edge}"]`)?.focus({ preventScroll:true });
  else if (input) { const field = root.querySelector('[data-table-search]'); if (field && field.value === input.value) { field.focus({ preventScroll:true }); field.setSelectionRange(input.start, input.end); } }
  if (selected) [...root.querySelectorAll('select')].find(s => s.getAttribute('aria-label') === selected)?.focus({ preventScroll:true });
}
export function render(ctx) {
  ctxRef = ctx;
  if (!disposers.length) {
    // The multi-publisher capture is re-read on the same visible-page cadence as the Inc42 table.
    // Sector news rides the same visible-page cadence once it has been read, and on return to the page.
    const recheckNews = () => { if (sectorNews.status() !== 'idle') void sectorNews.load(); };
    const timer = setInterval(() => { if (document.visibilityState !== 'hidden') { void dealFeed.load(); recheckNews(); } }, 5 * 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') recheckNews(); };
    document.addEventListener('visibilitychange', onVisible);
    disposers = [feed.onChange(paint), dealFeed.onChange(paint), feed.bindLifecycle(), () => clearInterval(timer), () => document.removeEventListener('visibilitychange', onVisible),
      sectorNews.onChange(() => { if (newsPanel.open) paint(); }),
      refreshRegistry.register('private-market-news', { label:'Private Market', refresh:() => Promise.all([feed.refresh(), dealFeed.refresh(), sectorNews.status() !== 'idle' ? sectorNews.load() : null]).then(([r]) => r) })];
  }
  paint(); void feed.load(); void dealFeed.load();
  if (newsPanel.open || sectorNews.status() !== 'idle') void sectorNews.load();
  if ((ctx.scope === 'portfolio' || heldCategory()) && !privateCompanies) void loadPrivateCompanies();
}
export function destroy() { offChart?.(); offChart = null; offNewsPanel?.(); offPeerClick?.(); offSectorNews?.(); offSectorNews = null; offProfiles?.(); offProfiles = null; ctxRef = null; view = table?.view || view; offTable?.(); offTable = null; table = null; disposers.forEach(fn => fn()); disposers = []; }
