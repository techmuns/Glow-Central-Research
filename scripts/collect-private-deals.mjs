#!/usr/bin/env node
// GLOW-OWNED. Private Market deal sourcing — funding rounds and M&A read from many publishers.
//
// Reads every feed in CAPTURE_FEEDS (public RSS: Inc42, Entrackr, YourStory, Economic Times, Hindustan
// Times, Times of India, Mint, Business Standard, BusinessLine, TechCrunch, Tech in Asia, plus Google
// News searches that bring in Moneycontrol, VCCircle and other desks without a usable feed), reads a
// deal out of each headline with the shared rules in public/js/data/private-deals-shared.js, and
// MERGES the reports into public/data/private-deals.json. Nothing is deleted: a report once captured
// stays, so the history only grows. The browser folds these reports, together with Inc42's weekly
// Funding Galore table, into one row per deal.
//
// curl, not fetch: Mint and Economic Times refuse node's fetch with a 24-byte 403 (see worker/rss-news.mjs).
// Exit 0 wrote (or nothing new), 2 every feed failed (the committed file is untouched), 1 a real fault.
import fs from 'node:fs';
import { readNewsJson } from './lib/news-json-storage.mjs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { decodeEntities, publishedAtFrom } from '../worker/rss-news.mjs';
import { DEAL_FEEDS, extractDeal, inIndia, credibilityOf, companyKey } from '../public/js/data/private-deals-shared.js';

const execFileP = promisify(execFile);
const FILE = path.resolve(process.env.PRIVATE_DEALS_FILE || 'public/data/private-deals.json');
const MAX_AGE_DAYS = 45;       // a search result older than this is history, not this week's flow
// Direct desks do not depend on Google search availability. Keep India evidence
// mandatory for the international PE and credit searches.
const search = (id, query) => ({ id, publisher: 'Google News', google: true,
  url: 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=en-IN&gl=IN&ceid=IN:en' });
export const CAPTURE_FEEDS = [
  { id: 'indian-startup-news', publisher: 'Indian Startup News', india: true, url: 'https://indianstartupnews.com/rss' },
  { id: 'bs-startups', publisher: 'Business Standard', url: 'https://www.business-standard.com/rss/companies/start-ups-10113.rss' },
  ...DEAL_FEEDS,
  search('google-pe', 'India ("private equity" OR "growth equity") ("stake in" OR "invests" OR "acquires") when:14d'),
  search('google-credit', 'India ("venture debt" OR "private credit" OR "pre-IPO round") ("raises" OR "secures") when:14d'),
];

// Keep the untouched headline and link in the observation. Adapt only explicit
// transaction wording, then use the same issuer, currency and round rules.
function readHeadline(title, summary) {
  title = title.replace(/\bcloses (?:the |a )?deal to (?:acquire|buy)\b/i, 'acquires');
  // "Fund leads Issuer’s ₹200 Cr Series B with ₹60 Cr": the amount
  // before the stage is the round, the latter is the lead's contribution.
  const led = /^(.+?) leads (.{2,60}?) ((?:INR|Rs\.?|₹|USD|\$)\s*[\d,.]+\s*(?:crores?|cr|mn|m|million|bn|billion)) ((?:pre[- ]?)?series [A-H]\d?|pre[- ]?seed|seed)(?: funding)?(?: round)?(?: with .+)?$/i.exec(title);
  if (led) {
    const issuer = led[2].replace(/['’]s$/i, '').replace(/^SatSures$/i, 'SatSure');
    title = issuer + ' raises ' + led[3] + ' in ' + led[4] + ' round led by ' + led[1];
  }
  const action = /\b(raises|raised|secures|secured|bags|closes|receives|invests|invested|to invest|to buy|buys|acquires|to acquire)\b/i.exec(title);
  const verb = action?.[1].toLowerCase();
  const investing = ['invests', 'invested', 'to invest'].includes(verb);
  if (investing && /\bin (?:\d+ (?:years?|months?)\b|(?:[^,;]+ )?(?:plant|factory|infrastructure|capacity expansion)(?:$|[,;]| (?:in|at|to|over|for|by)\b))/i.test(title)) return null;
  if (/^Meet\s+.+:|\bletters? of award\b|\b(?:villa plots?|flat in|NBFC registration|raises (?:its )?stake in)\b/i.test(title)) return null;
  let head = title.replace(/^(?:Tech\d+\s*\|\s*)/i, '').replace(/\bhas (raised|secured|closed|acquired)\b/i, '$1')
    .replace(/\b(?:raises|raised|secures|secured) funds? (from|in|led by)\b/i, 'raises funding $1')
    .replace(/\braised over (?=[$₹]|Rs\.?\s*\d|INR\s*\d)/i, 'raised more than ')
    .replace(/\b(?:pumps|infuses) ((?:Rs\.?|INR|₹|\$|USD)\s*[\d,.]+\s*(?:crores?|cr|mn|million|bn|billion|m)?) into /i, 'invests $1 in ');
  // If the raise comes first, a later planned purchase is use of proceeds.
  const raising = ['raises', 'raised', 'secures', 'secured', 'bags', 'closes', 'receives'].includes(verb);
  if (raising) head = head.split(/\s+to (?:buy|acquire|invest|merge)\b/i)[0];
  // In "invests in", the shared amount-first reader otherwise consumes the
  // separator. Require a named startup or brand, not a sector or a project.
  head = head.replace(/\b(invests|invested) in (?=(?:[\w-]+ ){0,3}(?:startup|brand|platform|company) )/i, '$1 capital in ');
  // Pre-IPO is private. Keep the public IPO, QIP and listing exclusions.
  head = head.replace(/\bpre[- ]ipo(?=\s+(?:funding|round|placement|investment|financing)\b)/ig, 'preIPO');
  const stake = !raising && /^(.+?) (acquires|buys|takes|picks up|to acquire|to buy) (?:an? )?(\d+(?:\.\d+)?)\s*(?:%|pc\b|per cent\b|percent\b) (?:equity stake in |stake in |in |of )(.+)$/i.exec(head);
  if (stake) {
    if (!(+stake[3] > 0 && +stake[3] <= 100) || /^(?:shares|equity|assets|the shares|the assets)\b/i.test(stake[4])) return null;
    const buyer = stake[1].replace(/\s+(?:agrees|agreed|signs?|signed|enters? into|entered into)(?: (?:an? |the )?(?:definitive |binding |share purchase )*agreement)?$/i, '');
    head = buyer + ' acquires ' + (+stake[3] > 50 ? 'majority' : 'minority') + ' stake in ' + stake[4];
  }
  // A single-letter brand needs an explicit startup descriptor and amount.
  const single = /\b(?:startup|start-up|company|brand) ([A-Z]) (?=(?:raises|raised|secures|secured) (?:[$₹]|Rs\.?\s*\d|INR\s*\d))/.exec(head);
  // Parse terms separately from the explicitly identified short issuer.
  const brand = /\binvest(?:s|ed) capital in (?:[\w-]+ ){0,3}brand ([\p{Ll}][\p{Ll}\p{M}-]*(?: [\p{Ll}][\p{Ll}\p{M}-]*){0,2})(?=[;,]|$)/u.exec(head);
  // Only an explicit brand with a distinctive spelling, never a generic phrase.
  const stylized = brand && /[^\x00-\x7f]/.test(brand[1]) ? brand[1] : '';
  if (stylized) head = head.slice(0, brand.index) + brand[0].slice(0, -stylized.length) + 'Issuer';
  const deal = single ? extractDeal('Issuer ' + head.slice(single.index + single[0].length), summary) : extractDeal(head, summary);
  if (!deal) return null;
  if (stylized && deal.company === 'Issuer') deal.company = stylized;
  if (single) {
    if (deal.kind !== 'funding' || deal.company !== 'Issuer') return null;
    deal.company = single[1];
    deal.subject = head.slice(0, single.index + single[0].length).trim();
  }
  if ((stake && /^to /i.test(stake[2])) || verb === 'to invest' || verb === 'to buy') deal.status = 'talks';
  const bound = /\b(up to|upto|at most|at least|over|more than|less than|under)\s+(?=[$₹€£]|(?:Rs\.?|INR|USD)\s*\d)/i.exec(title);
  if (deal.amount && bound && !/(?:[$₹€£]|(?:Rs\.?|INR|USD)\s*)\s*\d/i.test(title.slice(0, bound.index))) {
    deal.amount = bound[1][0].toUpperCase() + bound[1].slice(1).toLowerCase() + ' ' + deal.amount;
    deal.amountValue = null; // no exact value for numeric comparisons
  }
  // Only descriptors attached to the funding subject, never an investor's
  // industry or a use of proceeds. Leave unreported classifications blank.
  if (deal.kind === 'funding' && !deal.acquirer && deal.subject.endsWith(deal.company)) {
    const description = deal.subject.slice(0, -deal.company.length).trim();
    const sector = /\b(fintech|healthtech|edtech|agritech|insurtech|spacetech|cleantech|proptech|deeptech|foodtech|wealthtech|AI)\s+(?:startup|start-up|platform|firm|company)$/i.exec(description);
    const model = /\b(B2B2C|B2B|B2C|D2C)\s+(?:\w+\s+)?(?:startup|start-up|brand|platform|firm|company)$/i.exec(description);
    if (sector) deal.sector = sector[1].length === 2 ? 'AI' : sector[1][0].toUpperCase() + sector[1].slice(1).toLowerCase();
    if (model) deal.businessModel = model[1].toUpperCase();
  }
  return deal;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

async function curlFetch(url) {
  const args = ['-sS', '--compressed', '--max-time', '40', '-L', '--max-redirs', '3', '-A', UA, '-H', 'accept: application/rss+xml,application/xml;q=0.9,*/*;q=0.8', '-w', '\n%{http_code}', url];
  try {
    const { stdout } = await execFileP('curl', args, { maxBuffer: 32 * 1024 * 1024 });
    const cut = stdout.lastIndexOf('\n');
    return { status: Number(stdout.slice(cut + 1).trim()) || 0, body: stdout.slice(0, Math.max(0, cut)) };
  } catch (error) { return { status: 0, body: '', error: String(error?.message || error).slice(0, 200) }; }
}

const text = (xml, tag) => {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  if (!m) return '';
  return decodeEntities(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
};

/** Every <item> as { title, url, summary, publishedAt, publisher }. Google News names the real publisher. */
export function parseItems(xml, feed) {
  const out = [];
  for (const m of String(xml).matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const it = m[1];
    let title = text(it, 'title'), url = text(it, 'link');
    if (!title || !/^https:\/\//i.test(url)) continue;
    let publisher = feed.publisher;
    const summary = feed.google ? '' : text(it, 'description');
    if (feed.google) {
      publisher = text(it, 'source');
      if (!publisher) continue;
      const suffix = ` - ${publisher}`;
      if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
    }
    out.push({ title, url, summary, publishedAt: publishedAtFrom(it), publisher });
  }
  return out;
}

export function listedNames() {
  const keys = new Set();
  try { for (const v of Object.values(JSON.parse(fs.readFileSync('public/data/mc-ticker-map.json')).map || {})) if (v?.fullName) keys.add(companyKey(v.fullName)); } catch {}
  try { for (const v of JSON.parse(fs.readFileSync('public/data/universe.json'))) if (v?.Company) keys.add(companyKey(v.Company)); } catch {}
  return keys;
}

/** One report -> one observation, or a reason it is not one. */
export function observe(item, feed, { listed = new Set(), now = Date.now() } = {}) {
  const at = Date.parse(item.publishedAt || '');
  if (Number.isFinite(at) && at > now + 600000) return { skip: 'future' };
  if (Number.isFinite(at) && now - at > MAX_AGE_DAYS * 86400000) return { skip: 'old' };
  const deal = readHeadline(item.clause || item.title, item.summary);
  if (!deal) return { skip: 'not-a-deal' };
  const cred = credibilityOf(item.publisher);
  // Exact domestic issuer for reports without a city/currency (Business
  // Standard, 2 Dec 2026, aviation story 126120201258). No fuzzy aliases.
  if (!(deal.company === 'Akasa Air' && deal.subject === 'Akasa Air') && !inIndia(item.title, item.summary, cred.id, { ...deal, publisher: item.publisher, indiaFeed: !!feed.india })) return { skip: 'not-india' };
  if (/\bsecures (?:fresh )?funding commitments\b/i.test(item.title)) {
    const parties = /\bsigned agreements with ([A-Z][\w.&-]*(?: [A-Z][\w.&-]*){0,4} and [A-Z][\w.&-]*(?: [A-Z][\w.&-]*){0,4})(?=[,.])/u.exec(item.summary || '');
    if (parties) deal.investors = parties[1];
  }
  const key = companyKey(deal.company);
  if (listed.has(key)) return { skip: 'listed' };
  const day = Number.isFinite(at) ? new Date(at + 19800000).toISOString().slice(0, 10) : null;
  const id = createHash('sha256').update(`${item.url}\n${deal.kind}\n${key}`).digest('hex').slice(0, 24);
  const { subject, ...fields } = deal;
  return { observation: { id, ...fields, date: day, publisher: cred.publisher === 'Unknown publisher' ? item.publisher : (cred.id === 'other' ? item.publisher : cred.publisher), credibility: cred.score, sourceId: cred.id, url: item.url, title: item.title, publishedAt: Number.isFinite(at) ? new Date(at).toISOString() : null, feed: feed.id, origin: 'news' } };
}

export function emptyCapture() { return { version: 1, generatedAt: null, feeds: [], observations: [] }; }

// Only split unambiguous two-target announcements. Never allocate a combined
// consideration to either target. The original URL and headline remain intact.
function reports(item) {
  const pair = /^(.+?) (?:to buy|to acquire|acquires|buys) (\d+(?:\.\d+)?%) stake in ([^,]+), (\d+(?:\.\d+)?%) (?:stake )?in ([^,;]+)$/i.exec(item.title);
  if (pair) return [2, 4].map(i => ({ ...item, clause: pair[1] + ' ' + (/\bto (?:buy|acquire)\b/i.test(item.title) ? 'to buy' : 'buys') + ' ' + pair[i] + ' stake in ' + pair[i+1] }));
  const both = /^(.+?) (?:to spend .{1,32} )?to (?:acquire|buy) stakes in (.+?) and (.+)$/i.exec(item.title);
  if (both) {
    const legs = [...String(item.summary || '').slice(0, 400).matchAll(/(\d+(?:\.\d+)?%) stake in (.{1,100}?) for ((?:Rs\.?|₹|INR)\s*[\d,.]+\s*(?:crore|cr)\b)/gi)];
    if (legs.length === 2 && legs.every((leg, i) => leg[2].toLowerCase().endsWith(both[i+2].toLowerCase()))) {
      return legs.map((leg, i) => ({ ...item, clause: both[1] + ' to buy ' + leg[1] + ' stake in ' + both[i+2] + ' for ' + leg[3] }));
    }
  }
  // Unallocated aggregate amounts cannot be assigned to the first company.
  if (/\b(?:buy|acquire) stakes in [^,]+(?:,| and )/i.test(item.title)) return [];
  const second = /\b(?:buy|acquire) [^,]+, (.+?) for (?:Rs\.?|₹|INR)/i.exec(item.title);
  if (second && !/^(?:an?|the)\s/i.test(second[1]) && /^[\p{Lu}][\w.-]*(?: [\p{Lu}][\w.-]*){0,4}$/u.test(second[1])) return [];
  return [item];
}

// Runner only. Read existing public snapshots once, never the reader's private
// roster, never dispatch another collection. Do not copy full articles or query
// metadata into the deal payload. A broken snapshot cannot block other desks.
export function savedNews(root = 'public/data') {
  return ['market-news', 'news'].map(name => {
    const id = 'saved-' + name;
    try {
      const data = readNewsJson(path.join(root, name + '.json'));
      const rows = name === 'market-news' ? data.articles : Object.values(data.byTicker).flat();
      const items = [], seen = new Set();
      for (const row of rows) {
        if (typeof row?.title !== 'string' || !row.title || !/^https:\/\//i.test(row.url) || seen.has(row.url)) continue;
        if (!/\b(?:raises?|raised|secured?|secures|leads|funding|acquires?|acquired|invests?|invested|stakes? in|merges?|venture debt|pre-ipo|seed round|series [a-h])\b/i.test(row.title)) continue;
        // Broad listed-company news contains orders, capex, asset sales and
        // block trades. Only import explicit private-market signals.
        if (!/\b(?:start-?up|unlisted|private(?:ly held| equity| credit| limited)|venture (?:capital|debt)|seed (?:round|funding)|series [a-h]|pre-ipo|angel round|funding round|growth equity|funding commitments)\b/i.test(row.title + ' ' + String(row.summary || '').slice(0, 350))
          && !/\d+% stake in .+?, \d+% (?:stake )?in |\bstakes in .+ and /i.test(row.title)) continue;
        const publisher = row.publisher || row.source;
        if (typeof publisher !== 'string' || !publisher) continue;
        seen.add(row.url);
        items.push({ title: row.title, url: row.url, publishedAt: row.publishedAt || null, publisher, summary: String(row.summary || '').slice(0, 400) });
      }
      return { id, publisher: 'Saved ' + name, items, capturedAt: data.capturedAt, scanned: rows.length,
        partial: data.failedCount > 0 || data.sources?.some(s => !s.ok || s.feedsOk < s.feeds) };
    } catch { return { id, publisher: 'Saved ' + name, items: [], error: 'Saved news unavailable' }; }
  });
}

export async function collect(state, { fetcher = curlFetch, now = () => new Date().toISOString(), feeds = CAPTURE_FEEDS, saved = [], listed = listedNames(), gapMs = 400 } = {}) {
  // Fill only blanks from the retained original headline, on identical issuers.
  // No re-keying, deletion or re-dating of historical reports.
  const originalByReport = new Map();
  const held = new Map(state.observations.map(o => {
    if (o.url && o.title) originalByReport.set(o.url + '\n' + o.title, o.id);
    if (!o.title || o.kind !== 'funding' || (o.sector && o.businessModel)) return [o.id, o];
    const parsed = readHeadline(o.title, '');
    if (!parsed || parsed.company !== o.company || parsed.kind !== o.kind) return [o.id, o];
    const enriched = { ...o };
    for (const field of ['sector', 'businessModel']) if (!o[field] && parsed[field]) enriched[field] = parsed[field];
    return [o.id, enriched];
  }));
  const report = [];
  let added = 0, ok = 0;
  for (const feed of [...feeds, ...saved]) {
    let res;
    try { res = feed.items ? { status: null } : await fetcher(feed.url); }
    catch { res = { status: 0, error: 'unreachable' }; }
    const entry = { id: feed.id, publisher: feed.publisher, checkedAt: now(), status: res.status, ok: false, items: 0, deals: 0, added: 0, error: null };
    let items = [];
    if (feed.items) {
      items = feed.items;
      entry.items = items.length; entry.scanned = feed.scanned; entry.sourceCapturedAt = feed.capturedAt || null;
      const age = Date.parse(entry.checkedAt) - Date.parse(feed.capturedAt);
      entry.checkedAt = entry.sourceCapturedAt;
      entry.ok = !feed.error && age >= -600000 && age <= 4 * 3600000;
      entry.error = feed.error || (entry.ok ? null : 'Saved news stale or undated');
      if (entry.ok && feed.partial) { entry.ok = false; entry.error = 'Upstream news coverage partial'; }
      entry.undated = items.filter(i => !Number.isFinite(Date.parse(i.publishedAt))).length;
      if (entry.ok) ok++;
    } else if (res.status >= 200 && res.status < 300 && /<item[\s>]/i.test(res.body)) {
      items = parseItems(res.body, feed);
      entry.items = items.length;
      const expected = res.body.match(/<item(?:\s|>)/gi).length;
      const checked = Date.parse(entry.checkedAt);
      const dates = items.map(i => Date.parse(i.publishedAt)).filter(Number.isFinite);
      entry.undated = items.length - dates.length;
      if (dates.length) entry.latestPublishedAt = new Date(Math.max(...dates)).toISOString();
      entry.ok = items.length === expected && /<\/rss\s*>/i.test(res.body);
      if (!entry.ok) entry.error = 'Partial RSS: ' + items.length + '/' + expected + ' items or missing closing tag';
      else if (dates.some(at => at > checked + 600000)) {
        entry.ok = false; entry.error = 'Future publication dates';
      } else if (dates.length && Math.max(...dates) < checked - 14 * 86400000) {
        entry.ok = false; entry.error = 'No publication in 14 days; feed currency unconfirmed';
      } else ok++;
    } else entry.error = res.error || (res.status ? `HTTP ${res.status}` : 'unreachable') + (res.status === 200 ? ' — not an RSS document' : '');
    for (const item of items.flatMap(reports)) {
      const r = observe(item, feed, { listed, now: Date.parse(now()) });
      if (!r.observation) continue;
      entry.deals++;
      // Re-parsing the very same article under a corrected issuer/kind
      // must not append a second transaction under a different hash.
      const priorId = !item.clause && originalByReport.get(item.url + '\n' + item.title);
      const before = held.get(priorId || r.observation.id);
      if (before && !before.publishedAt && r.observation.publishedAt && before.id === r.observation.id) {
        held.set(before.id, { ...before, publishedAt: r.observation.publishedAt, date: r.observation.date });
      }
      if (!before) { held.set(r.observation.id, { ...r.observation, firstSeenAt: now() }); entry.added++; added++; }
    }
    report.push(entry);
    console.log(`${feed.id.padEnd(20)} ${entry.ok ? `${String(entry.items).padStart(3)} items · ${String(entry.deals).padStart(3)} deals · ${entry.added} new` : `FAILED ${entry.error}`}`);
    if (!feed.items && gapMs) await new Promise(r => setTimeout(r, feed.google ? Math.max(2000, gapMs) : gapMs));
  }
  const observations = [...held.values()].sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '') || a.id.localeCompare(b.id));
  // A failed feed keeps its last good check time, so the page can say how old that source's read is.
  const previous = new Map((state.feeds || []).map(f => [f.id, f]));
  const feedsOut = report.map(f => ({ ...f, lastOkAt: f.ok ? f.checkedAt : previous.get(f.id)?.lastOkAt || null }));
  return { state: { version: 1, generatedAt: now(), feeds: feedsOut, observations }, added, ok };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const state = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : emptyCapture();
  if (state.version !== 1 || !Array.isArray(state.observations)) { console.error('Unreadable private-deals capture; refusing to overwrite.'); process.exit(1); }
  const { state: next, added, ok } = await collect(state, { saved: savedNews() });
  if (!ok && !added) { console.error('Every deal feed failed; the committed capture is unchanged.'); process.exit(2); }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(next)); fs.renameSync(FILE + '.tmp', FILE);
  console.log(JSON.stringify({ feedsRead: ok, feeds: next.feeds.length, added, observations: next.observations.length }));
}
