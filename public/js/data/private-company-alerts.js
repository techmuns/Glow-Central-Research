// THE FAMILY'S PRIVATE COMPANIES AS ALERT EVIDENCE (GLOW-OWNED). Two public captures, joined to the
// private companies in the GlowVentures book (`privateCompanies` in portfolio-companies.json):
//   • headlines that name one — matched once per news capture by scripts/build-private-company-news.mjs
//     into data/private-company-news.json, so the browser never reads the 31 MB news archive;
//   • Inc42 funding rounds — matched here against the Private Market capture the browser already reads.
// Both joins are exact reviewed names. A name in a headline is not a verified event, a reported round
// is Inc42's report, and neither carries a direction of ours: every event is neutral.
import { revalidatedJson } from '../core/store.js';
import { record, istDay } from './alert-records.js';
import { matchKeywords } from './news-keywords.js';
import * as funding from './private-market-news.js';
import { privateCompanyMatcher, readPrivateCompanies } from './private-companies.js';

let companies = null, news = null, newsError = null, listError = null, pending = null;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => fn());
funding.onChange(emit);

export function load() {
  pending ||= Promise.all([
    revalidatedJson('data/portfolio-companies.json').then((list) => { companies = readPrivateCompanies(list); listError = null; })
      .catch((error) => { listError = error?.message || 'unreadable'; }),
    revalidatedJson('data/private-company-news.json').then((value) => {
      if (value?.version !== 1 || !Array.isArray(value.events)) throw Error('Invalid private-company headline file');
      news = value; newsError = null;
    }).catch((error) => { newsError = error?.message || 'unreadable'; }),
    funding.load(),
  ]).then(emit).finally(() => { pending = null; });
  return pending;
}

const fields = (company) => ({ entityId: company.id, familyPrivate: true, holdingCategories: company.categories || [],
  privateHolding: { name: company.name, holdingCategories: company.categories || [] } });

// A private company carries no exchange filing, so a headline is most of what the desk hears — but a
// name in a headline is not always news ABOUT the company: "Zepto rider chooses bike over ₹20,000 office
// job", "New credit card offers 7.5% cashback on … Zepto" and Dhanteras shopping tips all name one. Such
// a headline stays in All Alerts at low importance and opens no AI Alerts card; it is raised only when
// its headline carries a tracked topic (news-keywords.js) or a business development a private company
// has in place of filings: regulators and licences, funding, valuation, listing, layoffs and closures.
const PRIVATE_DEVELOPMENT = /\b(?:fssai|sebi|rbi|cci|regulat\w*|licen[cs]es?|notices?|penal\w*|fines?d?|suspend\w*|ban(?:s|ned)?|raid\w*|probe\w*|funding|raises?d?|rais(?:ing)|valuation|valued|unicorn|ipo|drhp|listing|lists?|pre-ipo|invest(?:s|ed|ment)|layoffs?|lay(?:s|ing)? off|job cuts?|cuts? (?:footprint|jobs|staff)|shut(?:s|ting)? down|closes?|closure|exits?|revenue|losses?|profit\w*|board|ceo|founders?|co-founders?|appoint\w*|resign\w*|steps? down|acquir\w*|merg\w*)\b/i;
export function privateHeadlineIsMaterial(title) {
  const text = String(title || '');
  return matchKeywords(text).length > 0 || PRIVATE_DEVELOPMENT.test(text) || /ipo\b/i.test(text); // "pricesIPO" as printed
}

export function newsRecord(event, company) {
  const material = privateHeadlineIsMaterial(event.title);
  return record({ id: event.id, row: event, at: event.at || event.firstSeenAt, company: company.name,
    headline: event.title, detail: [event.publisher, event.summary].filter(Boolean).join(' · '), url: event.url, kind: 'news',
    importance: material ? 'high' : 'low', aiEligible: material, namesCompany: true,
    importanceReason: material
      ? `The headline names ${company.name}, one of the family’s private companies, and reports a business development.`
      : `The headline names ${company.name}, one of the family’s private companies, but reports no business development of it (no tracked topic, regulator, funding, valuation, listing or management change).`,
    signalReason: 'A name in a headline, not a verified event; no direction is inferred.', ...fields(company) });
}

export function fundingRecord(row, company) {
  const round = row.round && !/^[-–—_]$/.test(row.round) ? ` · ${row.round}` : '';
  const amount = row.amount && !/^[-–—_]$/.test(row.amount) ? row.amount : 'an undisclosed amount';
  return record({ id: `pcf:${row.id}:${company.id}`, row, at: row.dateISO || row.publishedAt, company: company.name,
    headline: `${row.company} raised ${amount}${round} (reported by Inc42)`,
    detail: [row.leadInvestor && !/^[-–—_]$/.test(row.leadInvestor) ? `Lead: ${row.leadInvestor}` : '', row.investors ? `Investors: ${row.investors}` : ''].filter(Boolean).join(' · '),
    url: row.sourceUrl, kind: 'funding', importance: 'high', aiEligible: true,
    importanceReason: `Inc42 reports a funding round for ${company.name}, one of the family’s private companies.`,
    signalReason: 'A reported round, not a verified transaction; no direction is inferred.', ...fields(company) });
}

export function readFeed({ day } = {}) {
  const list = companies || [];
  const byId = new Map(list.map((c) => [c.id, c]));
  const events = [];
  for (const event of news?.events || []) { const company = byId.get(event.entityId); if (company) events.push(newsRecord(event, company)); }
  const match = privateCompanyMatcher(list);
  for (const row of funding.rows()) { const company = match(row.company); if (company) events.push(fundingRecord(row, company)); }
  const failed = !!(listError || newsError);
  const asOf = news?.newsCapturedAt || null;
  return { events, status: failed ? 'failed' : companies && news ? 'ok' : 'pending', asOf,
    reachesToday: !failed && !!istDay(asOf) && istDay(asOf) >= day,
    note: listError ? 'The family’s private-company list could not be read.'
      : newsError ? 'The private-company headline file could not be read; funding rounds are still matched.'
      : `${list.length} private companies from the Glow Ventures book. Headlines and Inc42 funding rounds that name one, by exact reviewed name.`,
    revision: `${news?.newsCapturedAt}:${news?.events?.length}:${list.length}:${funding.meta().generatedAt}` };
}
