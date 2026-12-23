#!/usr/bin/env node
// THE THEME TRACKER (GLOW-OWNED, C1–C9) → public/data/themes/<theme-id>.json
//
// For each theme in public/js/data/themes.js, read the committed captures — exchange filings (BSE archive
// + NSE day files + the current captures), market news, and private funding rounds — and write one file
// per theme with:
//   • public:  listed companies in the theme, each with its B2B2G reading from WHO ITS ORDERS ARE FROM
//              (its own filings), the evidence, the 6-month price return and whether the family holds it;
//   • private: private companies in the theme, each with its funding and whatever its own description
//              says about its customers;
//   • signals: the newest filings, headlines and funding rounds in the theme (C3: "the tracker updates and
//              shows this company has been mentioned"), each tagged driver / blocker by its words (C5) and
//              flagged when it names a family holding (C9).
// Nothing is fetched. Every reading travels with the record it came from.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { readNewsJson } from './lib/news-json-storage.mjs';
import { loadEverything } from './lib/news-store.mjs';
import { THEMES, isThemeText, isDefenceOnlyBuyer, customerOf, isOrderText, bucketOf, readingOf, orderValueOf, programmesOf, themeFromDefinition } from '../public/js/data/themes.js';
import { validCustomThemes, validExclusions, withoutExcluded, CUSTOM_THEMES_FILE } from '../public/js/data/custom-themes-shared.js';
import { MARKET_CHATTER } from '../public/js/data/private-sector-terms.js';
import { consolidateDeals, fromInc42Row } from '../public/js/data/private-deals-shared.js';
import { readPrivateCompanies, privateCompanyMatcher, nameKey } from '../public/js/data/private-companies.js';
import { withCanonicalSectors } from '../public/js/data/private-sectors.js';
import { fundingRoundType } from '../public/js/data/funding-round-types.js';
import { cityFromHeadline } from '../public/js/data/india-cities.js';
import { fillFromMarketExtra } from './lib/theme-market-fill.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const P = (...p) => resolve(ROOT, 'public/data', ...p);
const OUT_DIR = process.env.THEME_OUT_DIR || P('themes');
const FILING_DAYS = Number(process.env.THEME_FILING_DAYS || 180);
const NEWS_DAYS = Number(process.env.THEME_NEWS_DAYS || 60);
const SIGNALS_KEEP = Number(process.env.THEME_SIGNALS_KEEP || 250);
const THESIS_DAYS = Number(process.env.THEME_THESIS_DAYS || 180);
const now = Date.now();
const dayOf = (v) => { const s = String(v || ''); const m = /^(\d{4}-\d{2}-\d{2})/.exec(s); if (m) return m[1]; const t = Date.parse(s); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; };
const cutoff = (days) => new Date(now - days * 86400000).toISOString().slice(0, 10);
const readJson = (path, fallback = null) => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; } };
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const LEGAL = /\b(?:limited|ltd|private|pvt|india|the|and|&|co|company|corporation|corp|inc)\b\.?/gi;
const shortName = (name) => String(name || '').replace(LEGAL, ' ').replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// ---- Inputs -----------------------------------------------------------------------------------------
// Filings: one row shape { ticker, company, date, text, url, source }.
const filings = [];
const seen = new Set();
const addFiling = (r) => {
  const date = dayOf(r.date); if (!date) return;
  const key = r.url || `${r.ticker}|${date}|${r.text}`;
  if (seen.has(key)) return; seen.add(key); filings.push({ ...r, date });
};
const archiveDir = P('announcements-archive');
if (existsSync(archiveDir)) for (const f of readdirSync(archiveDir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f)).sort()) {
  for (const r of readNewsJson(join(archiveDir, f))?.rows || []) addFiling({ ticker: r.ticker || null, company: r.company, date: r.date, text: [r.headline || r.title, r.subCategory && r.subCategory !== 'General' ? r.subCategory : ''].filter(Boolean).join(' · '), url: r.url, source: 'BSE' });
}
const nseDir = P('nse-filings');
if (existsSync(nseDir)) for (const f of readdirSync(nseDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))) {
  for (const r of readJson(join(nseDir, f))?.rows || []) addFiling({ ticker: r.ticker || null, company: r.company, date: r.publishedAt, text: [r.subject, r.description].filter(Boolean).join(' — '), url: r.url, source: 'NSE' });
}
for (const r of readJson(P('nse-announcements.json'))?.rows || []) addFiling({ ticker: r.ticker || null, company: r.company, date: r.publishedAt, text: [r.subject, r.description].filter(Boolean).join(' — '), url: r.url, source: 'NSE' });
const filingSpan = filings.reduce((a, r) => ({ from: !a.from || r.date < a.from ? r.date : a.from, to: !a.to || r.date > a.to ? r.date : a.to }), { from: '', to: '' });

const kpis = readJson(P('sector-kpis.json'), { companies: {} });
const tech = new Map((readJson(P('technicals.json'))?.companies || []).map((r) => [r.ticker, r]));
const techMeta = readJson(P('technicals.json')) || {};
// The theme report's listed-industry view (founder, 9 Dec 2026): market cap, P/E and P/B as Screener
// publishes them (the funnel's capture), the day's move and the month's from the daily price capture.
const fundaFile = readJson(P('funnel-fundamentals.json')) || {};
const funda = new Map();
for (const c of fundaFile.companies || []) for (const k of [c.ticker, c.nseCode, c.bseCode]) if (k && !funda.has(k)) funda.set(k, c);
const num = (v) => (Number.isFinite(v) ? v : null);
const capCrore = (text) => { const n = Number(String(text || '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
function monthChange(t) {
  const rows = t?.closeHistory?.rows; if (!Array.isArray(rows) || rows.length < 2) return null;
  const [lastDay, last] = rows.at(-1); const target = new Date(Date.parse(`${lastDay}T00:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10);
  const base = [...rows].reverse().find(([d]) => d <= target);
  return base && base[1] > 0 ? Math.round((last / base[1] - 1) * 1000) / 10 : null;
}
// A valuation only where a funding headline states one ("at a valuation of $120 Mn").
// The listed companies the daily captures do not price (SME boards, recent listings): Screener's own page,
// read by scripts/scrape-theme-market.mjs. Only a missing field is filled, and the row says so.
const marketExtra = readJson(P('themes', 'market-extra.json'), null);
// The desk's cited web research on the theme's private companies (scripts/fixtures/theme-private-facts.json):
// where each is based, what it makes, a round's stage and a stated valuation — every fact with the page and
// the words it was read from. A headline's own reading always wins; research fills only what no headline says.
const FACTS = resolve(ROOT, 'scripts/fixtures');
const factsFile = (name) => readJson(resolve(FACTS, name), { companies: {} }).companies || {};
const factsByTheme = { 'defence-components': factsFile('theme-private-facts.json') };
for (const f of readdirSync(FACTS)) { const m = /^theme-private-facts-([a-z0-9-]+)\.json$/.exec(f); if (m) factsByTheme[m[1]] = factsFile(f); }
// A theme reads its own research; any theme may use another's plain facts (a city, what it makes), never
// another theme's judgement of whether the company fits, its segment, or a name folded into another.
const plainFacts = Object.assign({}, ...Object.values(factsByTheme).map((file) => Object.fromEntries(Object.entries(file).filter(([, v]) => !v.aliasOf && !v.leaveOut).map(([k, { fit, segment, ...v }]) => [k, fit?.replacesAbout ? { ...v, fit: { replacesAbout: true } } : v]))));
/** The runs of months the funding capture holds, e.g. [['2021-02','2021-02'],['2023-08','2026-12']] — a year outside them is not a quiet year. */
function spansOf(months) {
  const list = [...new Set(months.filter((m) => /^\d{4}-\d{2}$/.test(m)))].sort(), at = (m) => +m.slice(0, 4) * 12 + +m.slice(5), out = [];
  for (const m of list) { const last = out.at(-1); if (last && at(m) - at(last[1]) <= 2) last[1] = m; else out.push([m, m]); }
  return out;
}
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; } };
const daysApart = (a, b) => Math.abs(Date.parse(String(a).slice(0, 10)) - Date.parse(String(b).slice(0, 10))) / 86400000;
/** A captured round, with the stage and valuation the research found for it — only where no headline said. */
function withResearch(round, facts) {
  if (!facts || !round.date) return round;
  const out = { ...round };
  const wrong = (facts.rounds || []).find((x) => x.corrects && x.date && x.corrects === round.round && daysApart(x.date, round.date) <= 7);
  if (out.stage === 'Unspecified' || wrong) {
    const f = wrong || (facts.rounds || []).find((x) => x.date && daysApart(x.date, round.date) <= 7 && fundingRoundType(x.stage) !== 'Unspecified');
    if (f) { out.roundAsPrinted = round.round; out.round = f.stage; out.stage = fundingRoundType(f.stage); out.stageFrom = { url: f.url, quote: f.quote, publisher: hostOf(f.url) }; }
  }
  if (!out.valuation) {
    const v = (facts.valuations || []).filter((x) => x.date && x.text && daysApart(x.date, round.date) <= 60).sort((a, b) => daysApart(a.date, round.date) - daysApart(b.date, round.date))[0];
    if (v) { out.valuation = v.text; out.valuationFrom = { url: v.url, quote: v.quote, date: v.date, publisher: hostOf(v.url), source: v.source || 'press' }; }
  }
  return out;
}
const VALUATION = /valu(?:ation|ed)\s+(?:of\s+|at\s+)?(?:around\s+|about\s+|nearly\s+|over\s+)?((?:us\$|\$|₹|rs\.?\s?|inr\s?)\s?[\d,.]+\s*(?:million|mn|billion|bn|crores?|cr|lakh)?)/i;
// …and the other word order a headline uses: "raises Rs 170 Cr at Rs 2,025 Cr valuation".
const VALUATION_AFTER = /\bat\s+(?:a\s+)?((?:us\$|\$|₹|rs\.?\s?|inr\s?)\s?[\d,.]+\s*(?:million|mn|billion|bn|crores?|cr|lakh)?)\s+(?:post[- ]money\s+|pre[- ]money\s+)?valuation/i;
const valuationIn = (title) => VALUATION.exec(title || '') || VALUATION_AFTER.exec(title || '');
const book = readJson(P('portfolio-companies.json'), {});
const bookTickers = new Set((book.holdings || []).filter((h) => h.ticker).map((h) => h.ticker));
const privateFamily = readPrivateCompanies(book);
const familyMatch = privateCompanyMatcher(privateFamily);
const inc42 = readJson(P('private-market-news.json'))?.deals || [];
const observations = readJson(P('private-deals.json'))?.observations || [];
const deals = withCanonicalSectors(consolidateDeals([...inc42.map(fromInc42Row), ...observations]));
const profiles = readJson(P('private-company-profiles.json'))?.profiles || {};
const { head: newsHead, all: news } = loadEverything();

/** Deals of one company with a repeat (same kind, within ten days, the same amount — or an acquisition at all) folded into the first. */
function sameDealOnce(deals) {
  const out = [];
  for (const d of [...deals].sort((a, b) => (b.sources?.length || 0) - (a.sources?.length || 0))) {
    const kind = d.kind || 'funding', on = d.dateISO || d.date;
    const same = out.find((x) => (x.kind || 'funding') === kind && on && (x.dateISO || x.date) && daysApart(x.dateISO || x.date, on) <= 10 && (kind !== 'funding' || (x.currency === d.currency && Number.isFinite(x.amountValue) && Number.isFinite(d.amountValue) && Math.abs(x.amountValue - d.amountValue) <= x.amountValue * 0.05)));
    if (same) same.sources = [...(same.sources || []), ...(d.sources || [])]; else out.push({ ...d });
  }
  return out;
}

// ---- One theme --------------------------------------------------------------------------------------
function build(theme) {
  const own = factsByTheme[theme.id] || {};
  const factsOf = (key) => own[key] || plainFacts[key] || null;
  const since = cutoff(FILING_DAYS);
  const recent = filings.filter((r) => r.date >= since);
  // Which listed companies are in the theme, and why (each reason is printed).
  const members = new Map();
  // One company, one row: a filing with no ticker joins the ticker its name carries on other filings.
  const tickerOfName = new Map();
  for (const r of filings) if (r.ticker && r.company && !/^BSE:/.test(r.ticker)) tickerOfName.set(nameKey(r.company), r.ticker);
  for (const t of tech.values()) if (t.name && !tickerOfName.has(nameKey(t.name))) tickerOfName.set(nameKey(t.name), t.ticker);
  const FUND = /\b(?:mutual fund|ETF|index fund)\b/i;
  const listedCode = new Map(Object.entries(theme.listedNames || {}).map(([code, name]) => [nameKey(name), code]));
  const member = (rawTicker, company) => {
    const ticker = listedCode.get(nameKey(company)) || (rawTicker && !/^BSE:/.test(rawTicker) ? rawTicker : tickerOfName.get(nameKey(company)) || null);
    const key = ticker || `name:${nameKey(company)}`;
    if (!members.has(key)) members.set(key, { key, ticker: ticker || null, name: company || ticker, why: new Set(), filings: [], themeFilings: 0, orders: 0, primeOrders: 0, govOrders: 0, customers: new Map(), values: new Map(), foreignOrders: 0 });
    const m = members.get(key); if (company && (!m.name || m.name === m.ticker)) m.name = company; return m;
  };
  // The exchange's own spelling of a name beats the price capture's shortened one ("Hind.Aeronautics").
  const named = (m, company) => { if (company && (!m.filingName || company.length > String(m.name).length)) { m.name = company; m.filingName = true; }
  };
  for (const [ticker, v] of Object.entries(kpis.companies || {})) if (theme.kpiGroups.includes(v.group)) member(ticker, tech.get(ticker)?.name).why.add('classified aerospace & defence');
  // A sector theme (Healthtech): the exchange's own industry puts a listed company in, with its segment.
  if (theme.listedSegmentOf) for (const c of fundaFile.companies || []) {
    const segment = theme.listedSegmentOf({ codes: [c.ticker, c.nseCode, c.bseCode].filter(Boolean), industry: c.industry });
    if (!segment || /^ISIN:/.test(c.ticker || '')) continue;
    const code = c.nseCode || c.ticker, m = member(code, theme.listedNames?.[code] || c.name); m.segment = segment; m.why.add(c.industry ? `its exchange industry is ${c.industry}` : 'its own description says so');
  }
  const nameWhy = theme.general ? 'its name carries the theme’s words' : 'its name says aerospace or defence';
  const textWhy = theme.general ? 'its filings carry the theme’s words' : 'its filings mention defence';
  for (const r of recent) {
    if (FUND.test(r.company || '')) continue;
    const byName = theme.nameWords.test(r.company || '');
    // The theme's words in the filing — not counting the company's own name ("Paras Defence … has
    // submitted the AGM notice" is not a defence filing), so every word of that name is taken out first.
    const nameWords = String(r.company || '').split(/[^A-Za-z0-9]+/).filter((w) => w.length > 2);
    const text = nameWords.length ? r.text.replace(new RegExp(`\\b(?:${nameWords.join('|')})\\b`, 'gi'), ' ') : r.text;
    const themed = isThemeText(theme, text);
    const resolved = listedCode.get(nameKey(r.company)) || (r.ticker && !/^BSE:/.test(r.ticker) ? r.ticker : tickerOfName.get(nameKey(r.company))) || null;
    const known = members.has(resolved || `name:${nameKey(r.company)}`);
    // The buyer an order names is read BEFORE the theme gate: an order from HAL or GRSE admits the
    // company on the buyer-based rule even when the filing uses none of the theme's words (Investment &
    // Precision Castings' HAL order, Shree Refrigerations' GRSE order). A company is never its own buyer.
    const order = isOrderText(r.text);
    const named0 = order ? customerOf(theme, r.text) : null;
    const notSelf = named0 && !String(r.company || '').toLowerCase().includes(named0.name.toLowerCase()) ? named0 : null;
    // A diversified buyer (L&T, a generic "Government of India") counts only on a filing about defence;
    // a defence-only buyer (HAL, GRSE, DRDO, the forces) counts on its own.
    const customer = notSelf && (themed || isDefenceOnlyBuyer(theme, notSelf.name)) ? notSelf : null;
    if (!byName && !themed && !known && !customer) continue;
    const m = member(r.ticker, r.company); named(m, r.company);
    if (byName) m.why.add(nameWhy);
    if (themed) { m.why.add(textWhy); m.themeFilings += 1; }
    if (customer) m.why.add(customer.kind === 'prime' ? 'a filed order from a defence business' : 'a filed order from a government defence buyer');
    // An order counts only when it is a defence order: the filing mentions defence or names a defence or
    // government buyer. BEML's Coal India order is not defence work.
    if (order && (themed || customer)) {
      m.orders += 1;
      // C9: the order's stated value. The same order filed on BSE and NSE on one day is one order.
      const value = orderValueOf(r.text);
      if (value?.kind === 'inr') {
        // One order is filed more than once — on both exchanges, and as an order notice plus a press release
        // (GRSE's NGC order, 2 Nov 2026). So the same day and the same UNROUNDED amount is one order, unless
        // the two filings name buyers of DIFFERENT kinds (a defence business vs a government buyer): then they
        // are two orders that happen to match. Names are not compared — one buyer is spelt "DRDO" on BSE and
        // "Defence Research and Development Organisation" on NSE for the same Paras order.
        const k = `${r.date}|${value.exact}`, who = customer?.kind || '';
        let n = 0; for (let e = m.values.get(`${k}|${n}`); e && who && e.who && e.who !== who; e = m.values.get(`${k}|${++n}`));
        const slot = m.values.get(`${k}|${n}`);
        if (slot) slot.who ||= who;
        else m.values.set(`${k}|${n}`, { crore: value.crore, stated: value.stated, date: r.date, text: clip(r.text, 200), url: r.url, who });
      }
      else if (value?.kind === 'foreign') m.foreignOrders += 1;
    }
    if (customer) {
      m[customer.kind === 'prime' ? 'primeOrders' : 'govOrders'] += 1;
      const c = m.customers.get(customer.name.toLowerCase()) || { name: customer.name, kind: customer.kind, count: 0 };
      c.count += 1; m.customers.set(customer.name.toLowerCase(), c);
    }
    if (themed || customer) m.filings.push({ date: r.date, text: clip(r.text, 260), url: r.url, source: r.source, customer: customer?.name || null, customerKind: customer?.kind || null, order });
  }
  const publicRows = [...members.values()].filter((m) => (m.ticker || m.filings.length) && !FUND.test(m.name || '')).map((m) => {
    const t = m.ticker ? tech.get(m.ticker) : null;
    m.filings.sort((a, b) => b.date.localeCompare(a.date));
    const evidence = [...m.filings.filter((f) => f.customer), ...m.filings.filter((f) => !f.customer)].slice(0, 6);
    // A company the theme itself lists as a defence buyer (HAL, BEL, Mazagon Dock, …) is one of the
    // businesses others supply: it sells to the forces, so it is first order whatever its filings name.
    const isPrime = [m.name, t?.name, m.ticker].some((v) => v && theme.defencePrimes.test(v));
    const reading = isPrime && !m.primeOrders ? 'prime' : readingOf(m);
    if (isPrime) m.why.add('a defence business that sells to the forces (others supply it)');
    return { key: m.key, ticker: m.ticker, name: theme.listedNames?.[m.ticker] || m.name, reading, why: [...m.why], themeFilings: m.themeFilings, orders: m.orders, primeOrders: m.primeOrders, govOrders: m.govOrders,
      customers: [...m.customers.values()].sort((a, b) => b.count - a.count), lastFilingAt: m.filings[0]?.date || null, evidence,
      marketCap: t?.marketCap || null, industry: t?.industry || (theme.listedSegmentOf ? funda.get(m.ticker)?.industry : null) || null, segment: m.segment || theme.listedSegmentOf?.({ codes: [m.ticker] }) || undefined, return6m: Number.isFinite(t?.return_6m) ? Math.round(t.return_6m * 1000) / 10 : null,
      cmp: Number.isFinite(t?.cmp) ? Math.round(t.cmp * 100) / 100 : num(funda.get(m.ticker)?.cmp), inBook: !!(m.ticker && bookTickers.has(m.ticker)),
      marketCapCr: num(funda.get(m.ticker)?.marketCapCr) ?? capCrore(t?.marketCap), pe: num(funda.get(m.ticker)?.pe), pb: num(funda.get(m.ticker)?.pb),
      change1d: num(t?.pct_change_today), change1m: monthChange(t), priceDate: t?.bar_date || null,
      // C9: stated order values, summed in ₹ crore over the orders that state one; the rest are counted.
      orderValueCr: m.values.size ? Math.round([...m.values.values()].reduce((a, v) => a + v.crore, 0) * 100) / 100 : null,
      ordersWithValue: m.values.size, foreignOrders: m.foreignOrders,
      largestOrder: (([top]) => (top ? { crore: top.crore, stated: top.stated, date: top.date, text: top.text, url: top.url } : null))([...m.values.values()].sort((a, b) => b.crore - a.crore)) };
  }).map((row) => fillFromMarketExtra(row, marketExtra, now)).sort((a, b) => (b.primeOrders - a.primeOrders) || (b.orders - a.orders) || (b.themeFilings - a.themeFilings) || String(a.name).localeCompare(String(b.name)));

  // Private companies: funding rounds filed under the theme's sub-sectors, or carrying its words.
  const priv = new Map(), leftOut = [], folded = new Set();
  for (const d of deals) {
    const sub = String(d.subsectorAsPublished || d.subsector || '').trim();
    // A weekly round-up's title names many companies, so only a per-deal headline counts as the deal's text.
    if (!d.company || /[:?!]/.test(d.company) || /^\d/.test(d.company) || d.company.split(/\s+/).length > 6) continue;
    const text = [d.company, ...(d.sources || []).filter((src) => !/Funding Galore/i.test(src.publisher || '')).map((src) => src.title)].filter(Boolean).join(' ');
    // G1/G2: a theme tied to a Private Market sector takes every round the sources file under it.
    const why = theme.privateSectors?.has(d.sector) ? `filed under ${d.sector}` : theme.privateSubsectors.test(sub) ? `filed under ${sub}` : isThemeText(theme, text) || theme.nameWords.test(d.company || '') ? (theme.general ? 'its funding report carries the theme’s words' : 'its funding report mentions defence or aerospace') : '';
    if (!why) continue;
    let key = nameKey(d.company); if (!key) continue;
    // The research may say a captured name is another spelling of a company, or not in this theme at all.
    const alias = own[key]?.aliasOf; if (alias) { key = nameKey(alias); folded.add(key); }
    if (own[key]?.leaveOut) { if (!leftOut.some((x) => x.key === key)) leftOut.push({ key, name: own[key].name || d.company, reason: own[key].leaveOut.reason, url: own[key].leaveOut.url || null }); continue; }
    // Inc42 marks some names with a footnote asterisk ("Enercomp**"); the name is the name without it.
    const p = priv.get(key) || { name: String((theme.general && own[key]?.name) || d.company).replace(/\s*[*†‡]+\s*$/, ''), key, deals: [], why: new Set() };
    p.deals.push(d); p.why.add(why); priv.set(key, p);
  }
  // Two spellings of one company folded together bring the same deal twice: one kept, every source link with it.
  for (const key of folded) { const p = priv.get(key); if (p) p.deals = sameDealOnce(p.deals); }
  const privateRows = [...priv.values()].map((p) => {
    p.deals.sort((a, b) => String(b.dateISO || b.date || '').localeCompare(String(a.dateISO || a.date || '')));
    const d = p.deals[0], src = d.sources?.[0] || {};
    const profile = profiles[p.key] || Object.values(profiles).find((x) => nameKey(x.name) === p.key) || null;
    const facts = factsOf(p.key);
    // A captured description of a different company with the same name (research says so) is not shown.
    const about = profile?.status === 'found' && !facts?.fit?.replacesAbout ? profile.sources?.[0] : null;
    // What the company's own description says about its customers — read, never guessed.
    let hint = null;
    if (about?.text) {
      const c = theme.defencePrimes.exec(about.text) || /\b(?:OEMs?|defen[cs]e (?:companies|manufacturers|primes|OEMs)|tier[- ]?1|system integrators?)\b/i.exec(about.text);
      const g = theme.governmentBuyers.exec(about.text) || /\b(?:armed forces|the army|the navy|the air force|militar(?:y|ies)|governments?)\b/i.exec(about.text);
      if (c && (!g || c.index <= g.index)) hint = { kind: 'prime', phrase: c[0] };
      else if (g) hint = { kind: 'government', phrase: g[0] };
    }
    const family = familyMatch(p.name);
    return { key: p.key, name: p.name, why: [...p.why], sector: d.sector || null, subsector: d.subsector || null, deals: p.deals.length,
      latest: { round: d.round || null, amount: d.amount || null, date: d.dateISO || d.date || null, url: src.url || d.sourceUrl || null, publisher: src.publisher || 'Inc42 Funding Galore' },
      about: about ? { text: clip(about.text, 280), url: about.url || null, kind: about.kind || null } : null, customerHint: hint, family: family ? family.name : null,
      // The report (founder, 9 Dec 2026): every captured round, the city a headline says it is based in,
      // and a valuation only where a headline states one — each with the headline it was read from.
      city: (() => { for (const x of p.deals) for (const src of x.sources || []) { const c = cityFromHeadline(src.title); if (c) return { name: c.name, from: 'headline', title: clip(src.title, 200), url: src.url || null, publisher: src.publisher || null }; }
        const f = facts?.city; return f?.name && f.url ? { name: f.name, from: 'research', title: clip(f.quote || '', 200), url: f.url, publisher: hostOf(f.url) } : null; })(),
      facts: facts ? { what: facts.what || null, founded: facts.founded || null, website: facts.website || null, fit: facts.fit || null, cityNote: facts.cityNote || null, segment: facts.segment || undefined, abroad: facts.abroad || undefined } : null,
      rounds: p.deals.slice(0, 30).map((x) => { const src = x.sources?.[0] || {}; const v = (x.sources || []).map((s) => valuationIn(s.title)).find(Boolean);
        return { date: x.dateISO || x.date || null, kind: x.kind || 'funding', status: x.status || 'announced', round: x.round || null, stage: fundingRoundType(x.round),
          amount: x.amount ? String(x.amount).replace(/\s*[*†‡]+\s*$/, '') : null, currency: x.currency || null, amountValue: Number.isFinite(x.amountValue) ? x.amountValue : null, investors: x.investors || '', lead: x.leadInvestor || '',
          acquirer: x.acquirer || '', valuation: v ? v[1].trim() : null, title: clip(src.title || x.title || '', 200), url: src.url || x.sourceUrl || x.url || null, publisher: src.publisher || x.publisher || 'Inc42 Funding Galore' }; }).map((r) => withResearch(r, facts)) };
  }).sort((a, b) => String(b.latest.date || '').localeCompare(String(a.latest.date || '')) || a.name.localeCompare(b.name));

  // Signals: filings of member companies, theme headlines, and theme funding rounds — newest first.
  const signals = [];
  for (const m of publicRows) for (const f of members.get(m.key)?.filings || []) {
    signals.push({ kind: 'filing', date: f.date, title: f.text, url: f.url, company: m.name, ticker: m.ticker, customerKind: f.customerKind, source: f.source, portfolio: m.inBook, bucket: bucketOf(theme, f.text), india: true });
  }
  const tagNames = [...publicRows.map((m) => ({ name: m.name, ticker: m.ticker, inBook: m.inBook, private: false, outside: !!theme.listedSegmentOf && !m.segment })), ...privateRows.map((p) => ({ name: p.name, ticker: null, inBook: !!p.family, private: true }))]
    .map((x) => {
      // A listed company is named in a headline by its full short name, its first two words ("Paras
      // Defence", "Bharat Forge") or its ticker in capitals (HAL, BEL); a private one by its full name only.
      const full = shortName(x.name), words = full.split(' ');
      const variants = [x.private && full.length < 6 && words.length < 2 ? '' : full, !x.private && words.length > 2 ? words.slice(0, 2).join(' ') : '', !x.private && x.ticker && /^[A-Z]{3,}$/.test(x.ticker) ? x.ticker : ''].filter((v) => v.length >= 3);
      const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return { ...x, re: variants.length ? new RegExp(`\\b(?:${variants.map(esc).join('|')})\\b`) : null };
    }).filter((x) => x.re);
  const newsSince = now - NEWS_DAYS * 86400000;
  const seenTitles = new Set();
  // A headline that names a programme ("Tejas Mk-1A…", "the K9 Vajra…") but carries no other theme word is
  // still news OF that programme: kept for the Programmes view only, not added to the theme's Updates.
  const programmeOnly = [];
  for (const a of news.values()) {
    const t = Date.parse(a.publishedAt || a.firstSeenAt || '');
    if (!Number.isFinite(t) || t < newsSince || t > now + 600000) continue;
    const title = String(a.title || '').trim();
    if (MARKET_CHATTER.test(title) || theme.noise.test(title)) continue;
    if (!isThemeText(theme, title)) {
      if (programmesOf(theme, title).length && theme.india.test(title)) {
        const pk = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (!seenTitles.has(pk)) { seenTitles.add(pk); programmeOnly.push({ kind: 'news', date: dayOf(a.publishedAt || a.firstSeenAt), at: a.publishedAt || null, title: clip(title, 260), url: a.url || null, source: a.publisher || a.source || null, company: null, ticker: null, portfolio: false, india: true }); }
      }
      continue;
    }
    const k = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (seenTitles.has(k)) continue; seenTitles.add(k);
    const named = tagNames.filter((x) => x.re.test(title)).slice(0, 3);
    if (named.length && named.every((x) => x.outside)) continue; // a drug maker or an IT firm with the sector's word in its name
    signals.push({ kind: 'news', date: dayOf(a.publishedAt || a.firstSeenAt), at: a.publishedAt || null, title: clip(title, 260), url: a.url || null, source: a.publisher || a.source || null,
      company: named.map((x) => x.name).join(', ') || null, ticker: named.find((x) => x.ticker)?.ticker || null, portfolio: named.some((x) => x.inBook), bucket: bucketOf(theme, title),
      india: named.length > 0 || theme.india.test(title) });
  }
  for (const p of privateRows) for (const d of priv.get(p.key).deals) {
    const date = dayOf(d.dateISO || d.date); if (!date) continue;
    signals.push({ kind: 'funding', date, title: `${p.name} raised ${d.amount || 'an undisclosed amount'}${d.round ? ` · ${d.round}` : ''}`, url: d.sources?.[0]?.url || d.sourceUrl || null,
      source: d.sources?.[0]?.publisher || 'Inc42 Funding Galore', company: p.name, ticker: null, private: true, portfolio: !!p.family, bucket: null, india: true });
  }
  signals.sort((a, b) => b.date.localeCompare(a.date) || (b.at || '').localeCompare(a.at || '') || a.title.localeCompare(b.title));

  // C9: programmes — every India signal (filing or headline) that names one, grouped, newest first.
  const programmes = (theme.programmes || []).map((pr) => {
    const items = [...signals, ...programmeOnly].filter((x) => x.kind !== 'funding' && x.india !== false && pr.re.test(x.title))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.at || '').localeCompare(a.at || ''));
    const companies = new Map();
    for (const x of items) for (const name of String(x.company || '').split(', ').filter(Boolean)) companies.set(name, (companies.get(name) || 0) + 1);
    return { id: pr.id, label: pr.label, count: items.length, filings: items.filter((x) => x.kind === 'filing').length, news: items.filter((x) => x.kind === 'news').length,
      companies: [...companies].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([name, n]) => ({ name, n })),
      portfolio: items.some((x) => x.portfolio), latest: items.slice(0, 6).map((x) => ({ kind: x.kind, date: x.date, title: x.title, url: x.url, source: x.source, company: x.company })) };
  }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  // C1: theses FOUND in the news — a headline that names an investor or analyst house and carries the
  // theme's words, about India. The theme's noise list stays, except "defence stocks", which is how an
  // analyst's view is usually headlined.
  const thesisSince = now - THESIS_DAYS * 86400000;
  const thesesFound = [], seenThesis = new Set();
  for (const a of theme.thesisHouses ? news.values() : []) {
    const t = Date.parse(a.publishedAt || a.firstSeenAt || '');
    if (!Number.isFinite(t) || t < thesisSince || t > now + 600000) continue;
    const title = String(a.title || '').trim();
    const house = theme.thesisHouses.exec(title);
    if (!house || /\bstocks to watch\b/i.test(title) || !isThemeText(theme, title) || !theme.india.test(title) || theme.noise.test(title.replace(/\bdefen[cs]e stocks?\b/gi, ' '))) continue;
    const k = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (seenThesis.has(k)) continue; seenThesis.add(k);
    thesesFound.push({ date: dayOf(a.publishedAt || a.firstSeenAt), at: a.publishedAt || null, title: clip(title, 260), url: a.url || null, publisher: a.publisher || a.source || null, house: house[0] });
  }
  thesesFound.sort((a, b) => b.date.localeCompare(a.date) || (b.at || '').localeCompare(a.at || ''));
  return {
    _provenance: 'Built by scripts/build-theme-tracker.mjs from the committed captures (exchange filings, market news, private funding rounds) under the rules in public/js/data/themes.js. Every reading travels with the record it came from; nothing is fetched or generated.',
    version: 1, themeId: theme.id, custom: theme.general ? { label: theme.label, builtIn: !theme.custom || undefined, leftOut: leftOut.length ? leftOut : undefined, words: theme.wordList, sectors: theme.sectors || [], excludeWords: theme.excludeWordList, include: theme.include, exclude: theme.exclude, createdBy: theme.createdBy, createdAt: theme.createdAt } : undefined,
    inputs: { filingsFrom: filingSpan.from, filingsTo: filingSpan.to, filingDays: FILING_DAYS, filings: filings.length, newsCapturedAt: newsHead.capturedAt || null, newsDays: NEWS_DAYS,
      fundingDeals: deals.length, fundingSpans: spansOf(deals.map((x) => String(x.dateISO || x.date || '').slice(0, 7))), pricesAsOf: techMeta.price_date || null, bookAsOf: book.asOf || null, thesisDays: THESIS_DAYS, fundamentalsAt: fundaFile.capturedAt || null, marketExtraAt: marketExtra?.generatedAt || null },
    programmes, thesesFound: thesesFound.slice(0, 60), thesesFoundCount: thesesFound.length,
    public: publicRows, private: privateRows, signals: signals.slice(0, SIGNALS_KEEP), signalCount: signals.length,
  };
}

mkdirSync(OUT_DIR, { recursive: true });
const content = (v) => JSON.stringify({ ...v, generatedAt: undefined });
// C4: the desk's own themes, created on the dashboard. The workflow copies them from the shared store into
// public/data/themes/custom-themes.json before this runs; a missing or invalid file builds none of them.
const customFile = join(OUT_DIR, CUSTOM_THEMES_FILE);
const customDoc = existsSync(customFile) ? readJson(customFile) : null;
const customDefs = customDoc ? validCustomThemes(customDoc) : [];
// G5: the desk's removals, per theme (the built-in one included) — left out of every row, count and signal.
const exclusions = customDoc ? validExclusions(customDoc) : {};
const builtIn = new Set(THEMES.map((t) => t.id));
const allThemes = [...THEMES, ...customDefs.filter((d) => !builtIn.has(d.id)).map(themeFromDefinition)];
for (const theme of allThemes) {
  const removed = exclusions[theme.id] || [];
  const built = build(theme);
  const kept = withoutExcluded(built, removed);
  const out = removed.length ? { ...kept, signalCount: Math.max(kept.signals.length, built.signalCount - (built.signals.length - kept.signals.length)), removed: removed.map(({ key, name }) => ({ key, name })) } : built;
  const file = join(OUT_DIR, `${theme.id}.json`);
  const prev = existsSync(file) ? readJson(file) : null;
  const summary = `${out.public.length} listed (${out.public.filter((r) => r.reading === 'b2b2g').length} B2B2G, ${out.public.filter((r) => r.reading === 'direct').length} direct to government), ${out.private.length} private, ${out.signalCount} signals`;
  if (prev && content(prev) === content(out)) { console.log(`${theme.id}: unchanged — ${summary}`); continue; }
  writeFileSync(`${file}.tmp`, `${JSON.stringify({ ...out, generatedAt: new Date(now).toISOString() })}\n`);
  renameSync(`${file}.tmp`, file);
  console.log(`${theme.id}: ${summary} → ${file}`);
}
