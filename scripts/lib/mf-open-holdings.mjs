// OUR OWN MUTUAL FUND HOLDINGS FEED (20 Dec 2026). techmuns/AmfiBeas stopped on 26 Nov 2026,
// so this module builds the same feed files `loadSharedHoldings` already reads (coverage.json,
// index.json and one checksummed <slug>.json per fund house) from open data:
//
//   captn3m0/india-mutual-funds-info, release "holdings" — one <amc>.csv.zst per fund house, read
//   from each house's own monthly portfolio file. MIT licence, Copyright Abhay Rana. We read its
//   published data files only; no code of that project runs here.
//
// Pure functions only: no network, no file system. scripts/collect-mf-holdings.mjs does the I/O.
// Every rule the owner set on 20 Dec 2026 is a named check below, and a fund house whose newest
// month fails one is HELD at its last good month, with the date and the reason on the coverage row.
import { createHash } from 'node:crypto';

export const OPEN_DATA = Object.freeze({
  repository: 'captn3m0/india-mutual-funds-info', release: 'holdings', licence: 'MIT',
  copyright: 'Copyright Abhay Rana',
  url: 'https://github.com/captn3m0/india-mutual-funds-info',
});
export const SOURCE_LABEL = 'AMC monthly portfolio disclosures via open data (captn3m0/india-mutual-funds-info, MIT)';
// Fund identity chains start here, on every run, so a fund keeps one name (and one history line)
// however the window moves. The output carries the newest OUTPUT_MONTHS months.
export const RESOLVE_FROM = '2025-11';
export const OUTPUT_MONTHS = 13;

// Open-data asset name -> the slug the retained store already files that fund house under.
export const SLUG_OF = Object.freeze({
  '360one': '360-one', angelone: 'angel-one', bajaj: 'bajaj-finserv', barodabnp: 'baroda-bnp-paribas',
  boi: 'bank-of-india', canararobeco: 'canara-robeco', franklin: 'franklin-templeton', icici: 'icici-pru',
  ilfs: 'il-fs-idf', jioblackrock: 'jio-blackrock', jm: 'jm-financial', motilal: 'motilal-oswal',
  oldbridge: 'old-bridge', pgim: 'pgim-india', wealthcompany: 'the-wealth-company', whiteoak: 'whiteoak-capital',
});
export const slugOf = asset => SLUG_OF[asset] || asset;

// ---------------------------------------------------------------------------------------------
// CSV, streamed. A 265 MB file never has to be one string, which keeps the job inside 4 GB.
export function csvParser(onRow) {
  let field = '', row = [], quoted = false, pendingQuote = false;
  const push = chunk => {
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (pendingQuote) { pendingQuote = false; if (c === '"') { field += '"'; continue; } quoted = false; }
      if (quoted) { if (c === '"') pendingQuote = true; else field += c; continue; }
      if (c === '"' && field === '') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); onRow(row); row = []; field = ''; }
      else if (c !== '\r') field += c;
    }
  };
  const end = () => { if (pendingQuote) quoted = false; if (field || row.length) { row.push(field); onRow(row); } row = []; field = ''; };
  return { push, end };
}
export const HEADER = ['amc', 'period', 'as_on', 'scheme', 'sheet', 'section', 'subsection', 'name', 'isin',
  'industry_rating', 'quantity', 'market_value_lakh', 'pct_nav', 'ytm', 'source'];

// Collects one fund house's rows from `from` onwards: month -> scheme -> rows.
export function holdingsCollector({ from = RESOLVE_FROM } = {}) {
  const months = new Map(), badByMonth = new Map();
  let header = null, bad = 0, unplaced = 0;
  // A row that cannot be read is counted against its month where its month can still be read, so
  // that month is never published as complete without it; otherwise against the whole house.
  const miss = period => { bad++; if (/^20\d\d-(0[1-9]|1[0-2])$/.test(period || '')) badByMonth.set(period, (badByMonth.get(period) || 0) + 1); else unplaced++; };
  const onRow = cells => {
    if (!header) {
      header = cells;
      if (HEADER.some((k, i) => header[i] !== k)) throw Error(`Unexpected open-data header: ${header.join(',')}`);
      return;
    }
    const period = cells[1];
    if (/^20\d\d-(0[1-9]|1[0-2])$/.test(period || '') && period < from) return;
    if (cells.length !== HEADER.length) return miss(period);
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(period)) return miss(null);
    const scheme = cells[3].trim(), sheet = cells[4].trim();
    if (!scheme) return miss(period);
    let month = months.get(period); if (!month) months.set(period, month = new Map());
    const key = scheme + '\u0000' + sheet;
    let s = month.get(key);
    if (!s) month.set(key, s = { scheme, sheet, asOn: new Map(), sources: new Set(), rows: [] });
    s.asOn.set(cells[2], (s.asOn.get(cells[2]) || 0) + 1);
    if (cells[14]) s.sources.add(cells[14]);
    s.rows.push({ section: cells[5], subsection: cells[6], name: cells[7], isin: cells[8].trim(),
      industry: cells[9], quantity: cells[10], valueLakh: cells[11], pct: cells[12] });
  };
  const parser = csvParser(onRow);
  return { push: parser.push, end() { parser.end(); return { months, badRows: bad, badByMonth, unplacedRows: unplaced }; } };
}

// ---------------------------------------------------------------------------------------------
// Identity: the same fund under every spelling the source has used for it.
const PAREN = /\([^()]*\)/g;
export function cleanSchemeName(name, amcName = '') {
  let s = String(name || '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4 && PAREN.test(s); i++) s = s.replace(PAREN, ' ');
  s = s.replace(/\s*\([^)]*$/, ' ')                       // an unclosed SEBI descriptor
    .replace(/\bportfolio statement\b.*$/i, ' ')
    .replace(/^[A-Z]{1,3}\d{1,3}\s*-\s*/, '')              // "IB20-Groww …" sheet-code prefixes
    .replace(/\s+/g, ' ').trim();
  const brand = String(amcName || '').replace(/\s+/g, ' ').trim();
  if (brand && s.toLowerCase().startsWith(brand.toLowerCase() + ' ')) s = s.slice(brand.length).trim();
  // "HSBC Aggressive Hybrid Fund HSBC Aggressive Hybrid Fund" — the name printed twice.
  const words = s.split(' ');
  if (words.length % 2 === 0) {
    const half = words.length / 2, a = words.slice(0, half).join(' '), b = words.slice(half).join(' ');
    if (a.toLowerCase() === b.toLowerCase()) s = a;
  }
  return s.replace(/^the\s+/i, '').replace(/\s*[-–]\s*$/, '').trim();
}
// Spellings one fund house uses for the same words across months.
const ABBREVIATIONS = { ttl: 'total', stk: 'stock', mkt: 'market', eq: 'equity', pass: 'passive', intl: 'international',
  govt: 'government', mgmt: 'management', fin: 'financial', servs: 'services', svcs: 'services', opp: 'opportunities',
  opps: 'opportunities', adv: 'advantage', tech: 'technology', infra: 'infrastructure', qlty: 'quality', mom: 'momentum' };
const brandWords = amcName => String(amcName || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(mutual|fund|asset|management|company|limited|ltd|india|investment|managers?|the)\b/g, ' ').trim().split(/\s+/).filter(Boolean);
export function canonical(name, amcName = '') {
  let words = cleanSchemeName(name, amcName).toLowerCase().replace(/&/g, ' and ')
    .replace(/\bs\s*and\s*p\b|\bs\s*p\b/g, ' ').replace(/\bfunds? of funds?\b/g, ' fof ')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).map(w => ABBREVIATIONS[w] || w);
  // The brand, spelled out or as initials ("MO Nifty …" is "Motilal Oswal Nifty …").
  const brand = brandWords(amcName), initials = brand.map(w => w[0]).join('');
  if (brand.length && brand.every((w, i) => words[i] === w)) words = words.slice(brand.length);
  else if (initials.length > 1 && words[0] === initials) words = words.slice(1);
  return words.filter(w => !['an', 'a', 'the', 'fund', 'scheme', 'plan', 'of'].includes(w)).join(' ');
}
// An ETF, a fund of funds and an index fund can hold the same shares; never link one to another.
export const kindOf = canon => /\betf\b/.test(canon) ? 'etf' : /\bfof\b/.test(canon) ? 'fof' : 'fund';
// Sheet codes are the AMC's own short codes (PPFCF, QLTEVF); some carry the date ("CMFLEXI_31st
// October 2026"), which is stripped. A code that is only digits, or a generic sheet name, is no id.
export function sheetKey(sheet) {
  const s = String(sheet || '').trim()
    .replace(/[\s_-]*\d{1,2}(?:st|nd|rd|th)?[\s_-]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s_-]*\d{2,4}$/i, '')
    .replace(/[\s_-]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s_-]*\d{2,4}$/i, '').trim().toUpperCase();
  if (!s || /^\d+$/.test(s) || /^SHEET\s*\d*$/i.test(s) || s.length > 40) return null;
  return s;
}
const isinsOf = rows => new Set(rows.map(r => r.isin).filter(i => /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(i)));
export function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0; for (const x of a) if (b.has(x)) shared++;
  return shared / Math.max(a.size, b.size);
}

// Gives every scheme of every month a stable fund name. Schemes are first followed month to month
// as one chain (same sheet code, same cleaned name, a name cut short, or the same holdings), then
// each chain takes the name the retained store files it under: `names` maps an open-data scheme in
// one of AmfiBeas's last two months ("<month>|<scheme>|<sheet>", matched on identical holdings) to
// the name AmfiBeas used (scripts/fixtures/mf-holdings/legacy-amfibeas.json); `byCanon` is the
// fallback for a cleaned name that pointed at one AmfiBeas fund. A fund AmfiBeas never saw keeps its
// own cleaned name.
export function resolveFunds(months, { amcName = '', crosswalk = {} } = {}) {
  const byCanon = crosswalk.byCanon || {}, names = crosswalk.names || {};
  const chains = [], findings = [];
  // A sheet code or a stored name that two schemes share in one month identifies neither. Bandhan's
  // two gilt index funds both read as sheet "BANDHAN CRISIL IBX" once the date is cut, so chaining on
  // it swapped the funds between months; AmfiBeas filed all four Bharat Bond FOFs under the one
  // name "BHARAT BOND FOF –". Such a code or name is not used anywhere; the fund is followed on its
  // name and holdings instead, and filed under its own name.
  const ambiguousSheets = new Set(), ambiguousNames = new Set();
  for (const [month, map] of months) {
    const sk = new Map(), target = new Map();
    for (const x of map.values()) {
      const k = sheetKey(x.sheet); if (k) sk.set(k, (sk.get(k) || 0) + 1);
      const t = names[`${month}|${x.scheme}|${x.sheet}`] || byCanon[canonical(x.scheme, amcName)];
      if (t) target.set(t, (target.get(t) || 0) + 1);
    }
    for (const [k, n] of sk) if (n > 1) ambiguousSheets.add(k);
    for (const [t, n] of target) if (n > 1) ambiguousNames.add(t);
  }
  const usable = n => n && !ambiguousNames.has(n) ? n : null;
  for (const month of [...months.keys()].sort()) {
    const schemes = [...months.get(month).values()].map(s => { const k = sheetKey(s.sheet);
      return { ...s, month, canon: canonical(s.scheme, amcName), sk: k && !ambiguousSheets.has(k) ? k : null, isins: isinsOf(s.rows), clean: cleanSchemeName(s.scheme, amcName) }; });
    const open = () => chains.filter(c => !c.members.has(month));
    const take = (s, c) => { c.members.set(month, s); c.sheet = s.sk || c.sheet; c.canon = s.canon; c.isins = s.isins; s.chain = c; };
    const passes = [
      (s, c) => s.sk && c.sheet === s.sk,
      (s, c) => c.canon === s.canon,
      (s, c) => s.canon.length >= 18 && c.canon.length >= 18 && kindOf(c.canon) === kindOf(s.canon) && (c.canon.startsWith(s.canon) || s.canon.startsWith(c.canon)),
    ];
    for (const test of passes) for (const s of schemes.filter(s => !s.chain)) { const c = open().filter(c => test(s, c)).sort((a, b) => b.last.localeCompare(a.last))[0]; if (c) take(s, c), c.last = month; }
    for (const s of schemes.filter(s => !s.chain)) {
      let best = null, score = 0;
      for (const c of open()) { if (kindOf(c.canon) !== kindOf(s.canon)) continue; const o = overlap(s.isins, c.isins); if (o > score) { best = c; score = o; } }
      if (best && score >= 0.6) { take(s, best); best.last = month; }
    }
    for (const s of schemes.filter(s => !s.chain)) { const c = { members: new Map(), sheet: null, canon: null, isins: null, last: month }; chains.push(c); take(s, c); }
  }
  for (const c of chains) {
    // The newest month matched on holdings decides; a cleaned-name match only where none did.
    const byHoldings = [...c.members].sort((a, b) => b[0].localeCompare(a[0])).map(([m, s]) => usable(names[`${m}|${s.scheme}|${s.sheet}`])).find(Boolean);
    const byName = [...c.members.values()].map(s => usable(byCanon[s.canon])).filter(Boolean);
    c.aliases = [...new Set([byHoldings, ...byName].filter(Boolean))];
    // A fund the crosswalk never saw is filed under the FIRST name it carried here, not the
    // latest: the retained store keys funds by name, so a later rename must not open a second
    // fund over the same months (Codex review on #1711).
    c.name = byHoldings || byName.at(-1) || [...c.members.values()][0].clean;
  }
  // Two chains filed under one name: the same fund broken by a rename (merge them when their
  // months do not overlap), or two funds. Of two funds, the one that appeared first keeps the name
  // and the later one takes another: an order that new months cannot change, so a fund's name never
  // swaps between runs (chain length did, as months arrived: Codex review on #1711). Ties go to the
  // name and sheet the source printed in that first month.
  const firstOf = c => { const [m, x] = [...c.members].sort((a, b) => a[0].localeCompare(b[0]))[0]; return `${m}\u0000${x.scheme}\u0000${x.sheet}`; };
  for (const c of chains) c.order = firstOf(c);
  chains.sort((a, b) => a.order < b.order ? -1 : a.order > b.order ? 1 : 0);
  for (const c of chains) for (const d of chains) {
    if (c === d || c.dead || d.dead || c.name !== d.name) continue;
    if ([...d.members.keys()].every(m => !c.members.has(m))) { for (const [m, s] of d.members) c.members.set(m, s); c.aliases = [...new Set([...c.aliases, ...d.aliases])]; d.dead = true; continue; }
    // The smaller one takes a name no other fund carries: its cleaned name, else its name as the
    // source printed it (a series or portfolio descriptor kept), else its name with its sheet code.
    // Two funds are never filed as one: if no distinct name exists, the months they share are held
    // back rather than one of them dropped (Codex review on #1711).
    const loser = d.order > c.order ? d : c, other = loser === c ? d : c, shared = c.name;
    // Only names of funds that appeared earlier are off limits: a later fund carrying the same
    // name yields to this one in its own turn, so this choice does not depend on later months.
    const taken = new Set(chains.filter(x => !x.dead && x !== loser && x.order < loser.order).map(x => x.name));
    const members = [...loser.members.values()];
    const alt = [...members.map(x => x.clean), ...members.map(x => String(x.scheme || '').replace(/\s+/g, ' ').trim()),
      ...members.map(x => x.sk ? `${x.clean} (${x.sk})` : null)].find(n => n && !taken.has(n));
    if (alt) {
      findings.push({ month: [...loser.members.keys()].at(-1), check: 'identity', detail: `two funds read as "${shared}"; one kept as "${alt}"` });
      loser.name = alt; loser.aliases = loser.aliases.filter(a => a !== shared);
    } else for (const m of [...loser.members.keys()].filter(m => other.members.has(m)))
      findings.push({ month: m, check: 'identity-collision', blocking: true, detail: `two funds read as "${shared}" and no distinct name was found; the month is held back` });
  }
  const out = new Map();
  for (const c of chains.filter(c => !c.dead)) for (const [m, s] of c.members) {
    if (!out.has(m)) out.set(m, []);
    out.get(m).push({ ...s, chain: undefined, name: c.name, aliases: c.aliases });
  }
  // Two schemes left under one name in a month are never published as one: the month is held back.
  for (const [m, list] of out) {
    const seen = new Set();
    for (const s of list) {
      if (seen.has(s.name)) findings.push({ month: m, check: 'identity-collision', blocking: true, detail: `two funds read as "${s.name}"; the month is held back` });
      seen.add(s.name);
    }
    out.set(m, list.filter((s, i) => list.findIndex(x => x.name === s.name) === i));
  }
  return { months: out, findings };
}

// ---------------------------------------------------------------------------------------------
// The checks. Each returns findings: {check, detail}. A finding fails the month unless the
// reviewed exceptions (scripts/fixtures/mf-holdings/exceptions.json) explain it.
export function isinValid(code) {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(code || '')) return false;
  const digits = code.slice(0, 11).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  let sum = 0, double = true;
  for (let i = digits.length - 1; i >= 0; i--) { let n = +digits[i]; if (double) { n *= 2; if (n > 9) n -= 9; } sum += n; double = !double; }
  return (10 - sum % 10) % 10 === +code[11];
}
const monthEnd = month => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0));
// The last calendar day, or a trading day with at most two weekdays (exchange holidays) after it.
export function monthEndDate(asOn, month) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOn || '') || asOn.slice(0, 7) !== month) return false;
  const d = new Date(asOn + 'T00:00:00Z'), end = monthEnd(month);
  if (!Number.isFinite(d.getTime())) return false;
  let weekdays = 0;
  for (const x = new Date(d); x < end;) { x.setUTCDate(x.getUTCDate() + 1); const w = x.getUTCDay(); if (w && w < 6) weekdays++; }
  return weekdays <= 2;
}
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '')); return v === '' || v === null || v === undefined || !Number.isFinite(n) ? null : n; };
const matches = (patterns = [], text = '') => patterns.some(p => new RegExp(p, 'i').test(text));
export const weightTotal = scheme => scheme.rows.reduce((s, r) => s + (num(r.pct) || 0), 0);
// A fund's weights add to 100% within rounding: the source prints two decimals.
const FULL_WEIGHT = 99.95;
const quarterEnd = month => ['03', '06', '09', '12'].includes(month.slice(5));

export function checkMonth({ slug, month, schemes, previous = null, history = [], exceptions = {}, matured = () => false, actions = () => false }) {
  const ex = { ...(exceptions.all || {}), ...(exceptions[slug] || {}) };
  const allow = key => [...(exceptions.all?.[key] || []), ...(exceptions[slug]?.[key] || [])];
  const findings = [], excluded = [];
  // 1. The date: the month's file is dated its last day or last business day. A sheet dated
  // otherwise (wound-up schemes that repeat a 2021 date) is not this month's disclosure.
  const dates = new Map();
  for (const s of schemes) for (const [d, n] of s.asOn) dates.set(d, (dates.get(d) || 0) + n);
  const fileDate = [...dates].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  if (!monthEndDate(fileDate, month)) findings.push({ check: 'date', detail: `file dated ${fileDate || 'nothing'}, not the end of ${month}` });
  const kept = [];
  for (const s of schemes) {
    const own = [...s.asOn.keys()];
    if (own.every(d => d === fileDate || monthEndDate(d, month))) kept.push(s);
    else excluded.push({ name: s.name, reason: `dated ${own.join('/')}` });
  }
  // 2. Weights add to about 100%. Arbitrage and hedged funds, and segregated portfolios, are the
  // reviewed exceptions.
  const weightOk = allow('weightNamePatterns');
  for (const s of kept) {
    const t = weightTotal(s);
    if (t >= 95 && t <= 105) continue;
    if (matches(weightOk, s.name) || matches(weightOk, s.scheme)) continue;
    findings.push({ check: 'weights', detail: `${s.name} adds to ${t.toFixed(1)}%` });
  }
  // 3. ISINs are valid. Repo, TREPS, swaps and cash lines carry placeholder codes; those reviewed
  // patterns are allowed, anything else fails.
  const codeOk = allow('codePatterns'), codes = new Set(allow('codes')), sections = allow('codeSections');
  const odd = new Set();
  for (const s of kept) for (const r of s.rows) if (r.isin && !isinValid(r.isin) && !codes.has(r.isin) && !matches(codeOk, r.isin) && !matches(sections, r.section)) odd.add(r.isin);
  if (odd.size) findings.push({ check: 'isin', detail: `invalid code${odd.size > 1 ? 's' : ''} ${[...odd].slice(0, 6).join(', ')}${odd.size > 6 ? ` and ${odd.size - 6} more` : ''}` });
  // 4. The fund count has not dropped. A fund absent this month must have matured, be one that
  // publishes only at quarter ends, or be a reviewed exception (merged, wound up).
  if (previous) {
    const now = new Set(kept.map(s => s.name)), gone = previous.schemes.filter(n => !now.has(n));
    const quarterly = name => { const seen = history.filter(h => h.names.has(name)).map(h => h.month); return seen.length > 0 && seen.every(quarterEnd); };
    // A close-ended or interval scheme ends at maturity; the source's own descriptor says which.
    const closeEnded = name => /\bclose[d]?[\s-]*ended\b|\binterval\b/i.test(previous.raw?.get(name) || '');
    // A fund whose holdings now sit in a fund of this month was renamed, merged or a duplicate sheet.
    const absorbed = name => { const was = previous.isins?.get(name); return Boolean(was?.size) && kept.some(s => overlap(was, s.isins) >= 0.8); };
    const unexplained = gone.filter(n => !matured(n, month) && !closeEnded(n) && !absorbed(n) && !(quarterly(n) && !quarterEnd(month)) && !matches(allow('absentNamePatterns'), n));
    if (unexplained.length) findings.push({ check: 'fund-count', detail: `${unexplained.length} fund${unexplained.length > 1 ? 's' : ''} missing since ${previous.month}: ${unexplained.slice(0, 4).join('; ')}${unexplained.length > 4 ? '; …' : ''}` });
  }
  // 5. A share-count jump (the same holding up or down 1.9x or more while its value barely moved)
  // must be a split or bonus on record; otherwise it is a unit error in the file.
  if (previous?.equity) {
    const cur = equityTotals(kept), jumps = [];
    for (const [isin, c] of cur) {
      const p = previous.equity.get(isin);
      if (!p || !p.qty || !c.qty || !p.value || !c.value) continue;
      const r = c.qty / p.qty, priceMove = (c.value / c.qty) / (p.value / p.qty);
      // A bonus, split or unit error moves the share count while the holding's value stays put;
      // trading moves both. Within ±10% of last month's value only.
      if ((r >= 1.9 || r <= 1 / 1.9) && Math.abs(Math.log(priceMove * r)) < Math.log(1.1) && !actions(isin, previous.fileDate, fileDate)
        && !allow('jumpIsins').includes(isin)) jumps.push(`${c.name || isin} ×${r.toFixed(2)}`);
    }
    if (jumps.length) findings.push({ check: 'share-count', detail: `unexplained share-count jump${jumps.length > 1 ? 's' : ''}: ${jumps.slice(0, 4).join('; ')}${jumps.length > 4 ? '; …' : ''}` });
  }
  return { month, fileDate, kept, excluded, findings, ok: !findings.length };
}
// Equity shares (INE…10…) the fund house reports, summed across its schemes, by ISIN.
export function equityTotals(schemes) {
  const out = new Map();
  for (const s of schemes) for (const r of s.rows) {
    if (!/^INE.{5}10/.test(r.isin) || DERIVATIVE_SECTION.test(r.section || '')) continue;
    const q = num(r.quantity), v = num(r.valueLakh);
    if (q === null || q <= 0 || v === null || v <= 0) continue;
    const t = out.get(r.isin) || { qty: 0, value: 0, name: r.name };
    t.qty += q; t.value += v; out.set(r.isin, t);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// The feed files, in the shape loadSharedHoldings reads (schemaVersion 1).
// A futures, options or swap line is exposure, not owned shares: it keeps its company's code as
// `underlyingIsin` and carries no `isin`, exactly as AmfiBeas wrote it, so it never counts as shares
// (Quant lists long futures under the share's own ISIN with a positive quantity).
const DERIVATIVE_SECTION = /deriv|futur|option|swap/i;
const add = (a, b) => a === null || b === null ? null : +(a + b).toFixed(6);
export function schemeRecord(s, { checkedAt, sourceUrl }) {
  const asOf = [...s.asOn].sort((a, b) => b[1] - a[1])[0][0];
  const holdings = [], owned = new Map();
  for (const r of s.rows) {
    const q = num(r.quantity), v = num(r.valueLakh), p = num(r.pct);
    // Reproduced as printed: a fractional or negative quantity stays what the file says, and
    // buildOwnership counts only whole, non-negative shares of an equity line.
    const h = { isin: r.isin, sourceSection: r.section, name: r.name, industry: r.industry,
      quantity: q, marketValueCr: v === null ? null : +(v / 100).toFixed(6), pctToNav: p };
    if (r.isin && DERIVATIVE_SECTION.test(r.section || '')) { h.underlyingIsin = r.isin; h.isin = ''; holdings.push(h); continue; }
    // The same owned share printed in two sections (DSP's "Arbitrage" lines are shares it owns and
    // has hedged) is one holding: quantities, values and weights add, as AmfiBeas combined them.
    const prior = r.isin && q > 0 ? owned.get(r.isin) : null;
    if (prior && prior.quantity > 0) {
      Object.assign(prior, { quantity: prior.quantity + q, marketValueCr: add(prior.marketValueCr, h.marketValueCr), pctToNav: add(prior.pctToNav, p),
        sourceSection: [...new Set([prior.sourceSection, r.section])].join(' + ') });
      continue;
    }
    if (r.isin && q > 0) owned.set(r.isin, h);
    holdings.push(h);
  }
  return { pctUnit: 'percent', schemeCode: s.sheet || null, schemeName: s.name, asOf, sourceUrl, checkedAt,
    ...(s.sources.size ? { sourceFile: [...s.sources].sort()[0] } : {}), holdings };
}
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// ---------------------------------------------------------------------------------------------
// One fund house: resolve names, check every month in order, hold the house at its last good month
// when its newest month fails, and write the snapshot. Only months AFTER the last month AmfiBeas
// stored for this house (`legacy.month`) are written: a stored month is never replaced, and is never
// sent again under another spelling of a fund's name, which would count its shares twice.
const dropRefusal = n => `the dropped file for this month was refused (${n} sheet${n > 1 ? 's' : ''} or file${n > 1 ? 's' : ''} not read; the reasons are in the run log)`;
const shiftMonth = (month, by) => { const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };
export function buildAmc({ asset, slug = slugOf(asset), amcName, months, legacy = null, exceptions = {}, matured, actions,
  expected = null, target, now, sourceUrlFor = () => null, disclosureUrl = null,
  // When the source itself was confirmed for this house: now if its file was read or confirmed
  // unchanged against the release list in this run, else the last time it was.
  checkedAt = new Date(now).toISOString(), pendingReplacement = false, attemptedAt = null,
  // Rows the reader could not parse: by month (that month fails), or unplaced (the house is partial).
  unread = null, downloadFailed = false,
  // Files a person dropped for a month that were refused in whole or in part (sheet name -> count,
  // by month). That month is never published as complete, even when nothing of it could be read.
  refusedDrops = null }) {
  // A run that read nothing for this house (the share-count day) keeps the last real attempt.
  const attemptAt = attemptedAt || new Date(now).toISOString();
  const crosswalk = { byCanon: legacy?.byCanon || {}, names: legacy?.names || {} };
  const resolved = resolveFunds(months, { amcName, crosswalk });
  const stored = legacy?.month || null;
  const results = [], history = [];
  // Each month is checked against the calendar month before it, read as the source printed it —
  // never against an older "last good" month, which would count months of ordinary trading as
  // one jump and every fund closed since as missing.
  let before = null;
  for (const month of [...resolved.months.keys()].sort()) {
    if (month > target) continue;
    const previous = before && before.month === shiftMonth(month, -1) ? before : null;
    const r = checkMonth({ slug, month, schemes: resolved.months.get(month), previous, history, exceptions, matured, actions });
    for (const f of resolved.findings.filter(f => f.blocking && f.month === month)) { r.ok = false; r.findings.push({ check: f.check, detail: f.detail }); }
    const refusedHere = refusedDrops?.get?.(month) || 0;
    if (refusedHere) { r.ok = false; r.findings.push({ check: 'dropped-file', detail: dropRefusal(refusedHere) }); }
    const unreadHere = unread?.byMonth?.get?.(month) || 0;
    if (unreadHere) { r.ok = false; r.findings.push({ check: 'unread-rows', detail: `${unreadHere} row(s) of this month could not be read; the month is not published as complete without them` }); }
    results.push(r);
    history.push({ month, names: new Set(r.kept.map(s => s.name)) });
    before = { month, schemes: r.kept.map(s => s.name), raw: new Map(r.kept.map(s => [s.name, s.scheme])), isins: new Map(r.kept.map(s => [s.name, s.isins])), equity: equityTotals(r.kept), fileDate: r.fileDate };
  }
  const newest = results.at(-1) || null, good = results.filter(r => r.ok);
  const latest = good.at(-1) || null;
  let heldBack = newest && !newest.ok ? { month: newest.month, findings: newest.findings } : null;
  // A dropped file refused in full leaves no month to check; a newer one still holds the house back.
  const refusedOnly = [...(refusedDrops?.keys?.() || [])].filter(m => m <= target && !resolved.months.has(m)).sort().at(-1);
  if (refusedOnly && (!newest || refusedOnly > newest.month)) heldBack = { month: refusedOnly, findings: [{ check: 'dropped-file', detail: dropRefusal(refusedDrops.get(refusedOnly)) }] };
  const skipped = results.filter(r => !r.ok && r !== newest).map(r => ({ month: r.month, findings: r.findings }));
  const firstOut = latest ? shiftMonth(latest.month, -(OUTPUT_MONTHS - 1)) : null;
  const bucket = r => ({ asOfMonth: r.month, checkedAt, sourceUrl: sourceUrlFor(r.month) || disclosureUrl,
    schemes: r.kept.map(s => schemeRecord(s, { checkedAt, sourceUrl: sourceUrlFor(r.month) || disclosureUrl })) });
  const out = latest ? good.filter(r => r.month >= firstOut && (!stored || r.month > stored)).map(bucket) : [];
  // A house with nothing newer than the store still answers: an empty head month adds nothing
  // (buildOwnership reads no fund from it) and the store keeps every month it holds.
  const head = out.at(-1) || (latest ? { asOfMonth: latest.month, sourceUrl: sourceUrlFor(latest.month) || disclosureUrl, schemes: [] } : null);
  const snapshot = head ? { amc: amcName, amcSlug: slug, sourceUrl: head.sourceUrl, asOfMonth: head.asOfMonth, fetchedAt: checkedAt,
    source: SOURCE_LABEL, schemes: head.schemes, history: out.slice(0, -1).reverse() } : null;
  const schemeCount = latest?.kept.length || 0;
  // A second count of the house's funds: a house read only in part (Bandhan's debt file) never
  // reads as complete.
  const short = expected && expected.count > 0 && schemeCount < Math.ceil(expected.count * 0.85);
  // Reviewed per house (exceptions.json): where the house's own file is known to add each fund to
  // 100%, a fund that adds to less in the open data makes the house partial, and is named with its
  // total. It only ever marks a house partial; it never passes a month the checks failed.
  const weightOk = [...(exceptions.all?.weightNamePatterns || []), ...(exceptions[slug]?.weightNamePatterns || [])];
  const shortFunds = exceptions[slug]?.shortFundsMakePartial && latest
    ? latest.kept.filter(s => weightTotal(s) < FULL_WEIGHT && !matches(weightOk, s.name) && !matches(weightOk, s.scheme))
      .map(s => ({ name: s.name, total: Math.round(weightTotal(s) * 100) / 100 })).sort((a, b) => a.total - b.total || a.name.localeCompare(b.name))
    : [];
  const findings = [...resolved.findings, ...(heldBack ? heldBack.findings.map(f => ({ ...f, month: heldBack.month })) : [])];
  let status = latest ? 'ok' : 'unavailable', reason = null;
  // The open data is behind what the store already holds: the house shows the stored month.
  const behind = latest && stored && stored > latest.month;
  if (!latest) reason = newest ? 'no-month-passed-checks' : 'no-recent-month';
  else if (behind) reason = 'not-newer-than-stored';
  else if (short) { status = 'partial'; reason = 'fewer-funds-than-second-source'; }
  else if (unread?.unplaced) { status = 'partial'; reason = 'unread-rows'; }
  else if (shortFunds.length) { status = 'partial'; reason = 'funds-read-short'; }
  else if (heldBack) reason = 'held-at-last-good-month';
  else if (downloadFailed) reason = 'download-failed';
  else if (latest.month < target) reason = 'source-not-yet-published';
  else if (pendingReplacement) reason = 'replaced-file-pending';
  const check = { slug, name: amcName, month: behind ? stored : latest?.month || null, status,
    checkedAt: status === 'ok' ? checkedAt : null, lastAttemptAt: attemptAt,
    lastCompleteCheckedAt: status === 'ok' ? checkedAt : null, partialCheckedAt: status === 'partial' ? checkedAt : null,
    ...(pendingReplacement ? { replacedFilePending: true } : {}),
    ...(downloadFailed ? { downloadFailed: true } : {}),
    ...(unread?.unplaced ? { unreadRows: unread.unplaced } : {}),
    schemeCount, reason, source: 'open-data', asset, ...(disclosureUrl ? { monthlyDisclosureUrl: disclosureUrl } : {}),
    ...(expected ? { secondSource: { ...expected, published: schemeCount } } : {}),
    ...(heldBack ? { heldBack: { month: heldBack.month, findings: heldBack.findings } } : {}),
    ...(reason === 'funds-read-short' ? { shortFunds } : {}),
    ...(skipped.length ? { skippedMonths: skipped } : {}),
    excludedSheets: latest ? latest.excluded.length : 0,
    validationFindings: findings.length };
  return { slug, snapshot, check, results };
}

// The feed directory: <root>/public/amc-holdings/{coverage.json,index.json,<slug>.json}.
export function feedFiles({ built, extraChecks = [], directory, now, target }) {
  const generatedAt = new Date(now).toISOString();
  const files = [], amcs = [], entries = [];
  for (const b of [...built].sort((a, c) => a.slug.localeCompare(c.slug))) {
    amcs.push(b.check);
    // A house arrives as its snapshot object, or already written (`body`, `holdings`).
    const bytes = b.body || (b.snapshot ? Buffer.from(JSON.stringify(b.snapshot)) : null);
    const e = { slug: b.slug, amc: b.check.name, status: b.check.status, source: b.check.source || 'open-data', asOfMonth: b.check.month,
      schemes: b.check.schemeCount, holdings: b.holdings ?? (b.snapshot ? b.snapshot.schemes.reduce((s, x) => s + x.holdings.length, 0) : 0),
      file: bytes ? `${b.slug}.json` : null, updatedAt: generatedAt, checkedAt: b.check.checkedAt, lastAttemptAt: b.check.lastAttemptAt };
    entries.push(e);
    if (bytes) files.push({ slug: b.slug, file: `${b.slug}.json`, bytes: bytes.length, sha256: sha256(bytes), body: bytes });
  }
  for (const c of extraChecks) { amcs.push(c); entries.push({ slug: c.slug, amc: c.name, status: c.status, source: c.source, asOfMonth: c.month, schemes: c.schemeCount || 0, holdings: 0, file: null, updatedAt: generatedAt, checkedAt: c.checkedAt, lastAttemptAt: c.lastAttemptAt }); }
  amcs.sort((a, b) => a.slug.localeCompare(b.slug)); entries.sort((a, b) => a.slug.localeCompare(b.slug));
  const coverage = { schemaVersion: 1, state: directory.status === 'ok' ? 'complete' : 'interrupted', generatedAt, targetMonth: target,
    checkedAt: generatedAt, source: SOURCE_LABEL, licence: { data: OPEN_DATA.url, licence: OPEN_DATA.licence, notice: OPEN_DATA.copyright },
    directory, amcs, files: files.map(({ body, ...f }) => f),
    coverage: { current: amcs.filter(a => a.status === 'ok' && a.month === target).length, total: amcs.length },
    retention: 'Months the retained store already holds are not re-sent; every month it holds is kept.' };
  const index = { meta: { generatedAt, source: SOURCE_LABEL, targetMonth: target }, amcs: entries };
  return { coverage, index, files };
}
