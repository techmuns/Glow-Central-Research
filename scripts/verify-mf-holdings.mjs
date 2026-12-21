// Our own mutual fund holdings collector (20 Dec 2026), offline: constructed open-data files only,
// no network. Covers the fund-name chains, every publication check, the hold-back at the last good
// month, months the retained store already holds, the second fund count, a dropped file, the
// honest request header, and that the files it writes are the ones loadSharedHoldings reads.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { HEADER, isinValid, monthEndDate, canonical, cleanSchemeName, sheetKey, buildAmc, feedFiles, resolveFunds, holdingsCollector, schemeRecord } from './lib/mf-open-holdings.mjs';
import { readAsset } from './lib/mf-open-holdings-io.mjs';
import { collect, corporateActions, maturedBy, readDrops, fetchDrops, listRelease } from './collect-mf-holdings.mjs';
import { loadSharedHoldings } from './lib/mutual-funds-feed.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-holdings-'));
const now = Date.parse('2026-12-20T06:00:00Z'), target = '2026-11';
const END = { '2026-09': '2026-09-30', '2026-10': '2026-10-31', '2026-11': '2026-11-30' };
const RIL = 'INE002A01018', HDFC = 'INE040A01034', ICICI = 'INE090A01021', INFY = 'INE009A01021';
const q = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
// One holding row in the open data's 15 columns.
const row = (amc, month, scheme, sheet, isin, qty, lakh, pct, { name = isin, section = 'Equity', asOn = END[month] } = {}) =>
  [amc, month, asOn, scheme, sheet, section, '', name, isin, 'Banks', qty, lakh, pct, '', `${amc}-${month}.xlsx`].map(q).join(',');
const TCS = 'INE467B01029';
const book = (amc, month, scheme, sheet, opts = {}) => { const [a, b, c] = opts.isins || [RIL, HDFC, ICICI]; return [
  row(amc, month, scheme, sheet, a, opts.ril ?? 1000, opts.rilLakh ?? 300, 30, opts),
  row(amc, month, scheme, sheet, b, 2000, 400, 40, opts),
  row(amc, month, scheme, sheet, c, 1500, 300, opts.lastPct ?? 30, opts)]; };
const csv = lines => [HEADER.join(','), ...lines].join('\n') + '\n';
const zst = (file, lines) => fs.writeFileSync(file, zlib.zstdCompressSync(Buffer.from(csv(lines))));
const parse = text => { const c = holdingsCollector({ from: '2025-11' }); c.push(text); return c.end(); };

// 1. Small rules.
assert(isinValid(RIL) && !isinValid('INE002A01019') && !isinValid('INE403DO8157'), 'ISIN check digit; a letter O for a zero fails');
assert(monthEndDate('2026-11-30', '2026-11') && monthEndDate('2026-11-27', '2026-11'), 'The last day, or the last business day before a weekend');
assert(!monthEndDate('2026-11-25', '2026-11') && !monthEndDate('2026-10-31', '2026-11'), 'Mid-month, or another month, is not a month-end file');
assert.equal(cleanSchemeName('Fixture Flexi Cap Fund (An open ended dynamic equity scheme)', 'Fixture'), 'Flexi Cap Fund');
assert.equal(canonical('MO Nifty 50 Index Fund', 'Motilal Oswal Mutual Fund'), canonical('Motilal Oswal Nifty 50 Index Fund', 'Motilal Oswal Mutual Fund'), 'Brand initials are the brand');
assert.equal(canonical('Fixture Ttl Mkt FOF', 'Fixture'), canonical('Fixture Total Market Fund of Funds', 'Fixture'), 'Abbreviations and "fund of funds"');
assert.equal(sheetKey('CMFLEXI_31st October 2026'), 'CMFLEXI', 'A dated sheet code keeps its code');
assert.equal(sheetKey('Sheet3'), null, 'A generic sheet name is no identity');
assert(maturedBy('Fixture FMP Series 4 - Oct 2026', '2026-11') && !maturedBy('Fixture SDL Apr 2027 Index Fund', '2026-11'), 'A dated name has matured only after its date');
assert(maturedBy('Fixture Interval Plan 15/10/2026', '2026-10'));
const quoted = parse(csv([row('fx', '2026-11', 'Fixture Fund, Growth', 'F1', RIL, 1, 1, 100, { name: 'Reliance "RIL"' })]));
assert.equal(quoted.months.get('2026-11').values().next().value.rows[0].name, 'Reliance "RIL"', 'Quoted fields with commas and quotes parse');
assert.throws(() => parse('amc,period\nfx,2026-11\n'), /Unexpected open-data header/, 'A changed header is refused, never guessed');

// 2. Names: a renamed fund keeps one chain through its sheet code, and takes the name the store
// files it under — matched on its holdings in AmfiBeas's last month, whatever the spelling.
const months = new Map();
for (const [m, name] of [['2026-09', 'Fixture Bluechip Fund'], ['2026-10', 'Fixture Large Cap Fund'], ['2026-11', 'Fixture Large Cap Fund']]) {
  months.set(m, parse(csv(book('fx', m, name, 'LARGE'))).months.get(m));
}
const resolved = resolveFunds(months, { amcName: 'Fixture', crosswalk: { names: { '2026-10|Fixture Large Cap Fund|LARGE': 'FIXTURE LARGECAP FUND' } } });
assert.deepEqual([...resolved.months.values()].map(v => v.map(s => s.name)), [['FIXTURE LARGECAP FUND'], ['FIXTURE LARGECAP FUND'], ['FIXTURE LARGECAP FUND']], 'One fund, one name, across a rename');
// A fund AmfiBeas never saw is filed under the first name it carried here, and keeps it through a
// later rename: the store keys funds by name, so a second name would open a second fund over the
// same months (two runs: before the rename, then after it).
const unseen = resolveFunds(months, { amcName: 'Fixture' });
assert.deepEqual([...unseen.months.values()].map(v => v[0].name), ['Bluechip Fund', 'Bluechip Fund', 'Bluechip Fund'], 'A fund AmfiBeas never saw keeps its first name');
const beforeRename = resolveFunds(new Map([...months].slice(0, 1)), { amcName: 'Fixture' });
assert.equal(beforeRename.months.get('2026-09')[0].name, unseen.months.get('2026-09')[0].name, 'the name a run gave before the rename is the name the next run gives after it');

// Two different funds whose cleaned names collide (only a series descriptor tells them apart)
// stay two funds: the second keeps its name as printed. Neither is dropped.
{
  const series = new Map([['2026-11', parse(csv([...book('fx', '2026-11', 'Fixture Fixed Term Plan (Series 1)', 'FTP1'),
    ...book('fx', '2026-11', 'Fixture Fixed Term Plan (Series 2)', 'FTP2', { isins: [INFY, TCS, HDFC] })])).months.get('2026-11')]]);
  const both = resolveFunds(series, { amcName: 'Fixture' }).months.get('2026-11');
  assert.equal(both.length, 2, 'both funds are kept');
  assert.equal(new Set(both.map(s => s.name)).size, 2, 'under two different names');
  // Two schemes no name can tell apart: the month is held back, never published with one missing.
  const twins = new Map([['2026-11', parse(csv([...book('fx', '2026-11', 'Twin Fund', ''),
    ...book('fx', '2026-11', 'Twin  Fund', '', { isins: [INFY, TCS, HDFC] })])).months.get('2026-11')]]);
  const held = resolveFunds(twins, { amcName: 'Fixture' });
  assert(held.findings.some(f => f.check === 'identity-collision' && f.blocking && f.month === '2026-11'),
    'two funds that cannot be told apart are never silently merged into one');
  const twinHouse = buildAmc({ asset: 'fx', slug: 'fx', amcName: 'Fixture', months: twins, legacy: null, exceptions: {}, target, now, actions: () => false });
  assert.notEqual(twinHouse.check.month, '2026-11', 'and that month is held back, not published with one fund missing');
}

// Two funds under one cleaned name keep their names across runs (Codex review on #1711): the fund
// that appeared first keeps the shared name, whatever later months add to the other one.
{
  const A = { scheme: 'Fixture Fixed Term Plan (Series 1)', sheet: 'FTP1' }, B = { scheme: 'Fixture Fixed Term Plan (Series 2)', sheet: 'FTP2' };
  const at = (list) => { const m = new Map(); for (const [month, xs] of list) for (const x of xs) {
    const one = parse(csv(book('fx', month, x.scheme, x.sheet, x === B ? { isins: [INFY, TCS, RIL] } : {}))).months.get(month);
    if (!m.has(month)) m.set(month, new Map()); for (const [k, v] of one) m.get(month).set(k, v); } return m; };
  const run1 = resolveFunds(at([['2026-08', [A]], ['2026-09', [A, B]], ['2026-10', [B]]]), { amcName: 'Fixture' });
  const run2 = resolveFunds(at([['2026-08', [A]], ['2026-09', [A, B]], ['2026-10', [B]], ['2026-11', [B]]]), { amcName: 'Fixture' });
  const sep = r => r.months.get('2026-09').map(x => `${x.sheet}=${x.name}`).sort();
  assert.deepEqual(sep(run1), sep(run2), 'a later month never swaps the names of two funds that share one');
  assert.equal(new Set(run2.months.get('2026-09').map(x => x.name)).size, 2, 'and the two are still two funds');
  assert.equal(run2.months.get('2026-11')[0].name, run1.months.get('2026-10')[0].name, 'the later fund keeps its own name as it grows');
}

// A sheet code or a stored name two schemes share in one month identifies neither: two dated
// gilt funds whose sheet codes both cut to "FX GILT" never swap between months, and four funds
// the store filed under one name each keep their own name (real cases: Bandhan, Edelweiss).
{
  const J = { scheme: 'Fixture Gilt June 2027 Index Fund', sheet: 'FX GILT June 2027' }, P = { scheme: 'Fixture Gilt April 2028 Index Fund', sheet: 'FX GILT April 2028' };
  assert.equal(sheetKey(J.sheet), sheetKey(P.sheet), 'the fixture reproduces a cut sheet code shared by two funds');
  const m = new Map();
  for (const [month, order] of [['2026-08', [J, P]], ['2026-09', [P, J]], ['2026-10', [J, P]], ['2026-11', [P, J]]]) {
    m.set(month, new Map());
    for (const x of order) for (const [k, v] of parse(csv(book('fx', month, x.scheme, x.sheet, x === P ? { isins: [INFY, TCS, RIL] } : {}))).months.get(month)) m.get(month).set(k, v);
  }
  const r = resolveFunds(m, { amcName: 'Fixture' });
  for (const [month, list] of r.months) for (const x of list) assert.equal(x.name, cleanSchemeName(x.scheme, 'Fixture'), `${month}: each gilt fund keeps its own name (${x.scheme})`);
  const crosswalk = { names: { '2026-08|Fixture Gilt June 2027 Index Fund|FX GILT June 2027': 'FIXTURE GILT –', '2026-08|Fixture Gilt April 2028 Index Fund|FX GILT April 2028': 'FIXTURE GILT –' } };
  const shared = resolveFunds(m, { amcName: 'Fixture', crosswalk });
  assert(![...shared.months.values()].flat().some(x => x.name === 'FIXTURE GILT –'), 'a stored name the store gave two funds is used for neither');
}

// 3. The checks, one house each. A house whose newest month fails is HELD at its last good month.
const actions = corporateActions(tmp);
const house = (lines, opts = {}) => {
  const file = path.join(tmp, `${opts.asset || 'fx'}.csv.zst`); zst(file, lines);
  return readAsset(file).then(({ months }) => buildAmc({ asset: opts.asset || 'fx', amcName: 'Fixture', months, legacy: opts.legacy || null,
    exceptions: opts.exceptions || {}, matured: maturedBy, actions: opts.actions || actions, expected: opts.expected || null, target, now }));
};
// Two funds with different holdings (a fund whose holdings now sit in another is a merger).
const three = (m, extra = {}) => [...book('fx', m, 'Fixture Flexi Cap Fund', 'FLEXI', extra[m]?.flexi), ...book('fx', m, 'Fixture Large Cap Fund', 'LARGE', { isins: [INFY, TCS, HDFC], ...extra[m]?.large })];
const good = await house([...three('2026-09'), ...three('2026-10'), ...three('2026-11')]);
assert.equal(good.check.status, 'ok'); assert.equal(good.check.month, '2026-11'); assert.equal(good.check.reason, null); assert.equal(good.check.schemeCount, 2);
assert.equal(good.snapshot.asOfMonth, '2026-11'); assert.equal(good.snapshot.history.length, 2, 'Every good month is written');
assert.equal(good.snapshot.schemes[0].holdings[0].marketValueCr, 3, 'Lakh is converted to crore');
const heldBy = async (lines, check, opts) => {
  const b = await house(lines, opts);
  assert.equal(b.check.month, '2026-10', `${check}: held at the last good month`);
  assert.equal(b.check.heldBack?.month, '2026-11'); assert.equal(b.check.heldBack.findings[0].check, check);
  assert.equal(b.check.reason, 'held-at-last-good-month'); assert.equal(b.snapshot.asOfMonth, '2026-10', `${check}: the failed month is not published`);
  return b;
};
await heldBy([...three('2026-10'), ...three('2026-11', { '2026-11': { flexi: { lastPct: 0 } } })], 'weights');
await heldBy([...three('2026-10'), ...three('2026-11').map(l => l.replace('2026-11-30', '2026-11-14'))], 'date');
await heldBy([...three('2026-10'), ...three('2026-11'), row('fx', '2026-11', 'Fixture Flexi Cap Fund', 'FLEXI', 'INE002A01019', 1, 0, 0)], 'isin');
await heldBy([...three('2026-10'), ...book('fx', '2026-11', 'Fixture Flexi Cap Fund', 'FLEXI')], 'fund-count');
const merged = await house([...three('2026-10'), ...book('fx', '2026-11', 'Fixture Large Cap Fund', 'LARGE', { isins: [INFY, TCS, HDFC] }), ...book('fx', '2026-11', 'Fixture Focused Fund', 'FOCUS')]);
assert.equal(merged.check.month, '2026-11', 'A fund whose holdings now sit in another fund was merged or renamed, not lost');
// Share count doubled, value unchanged, no bonus on record: a unit error in the file.
const jump = { '2026-11': { flexi: { ril: 2000 } } };
const jumped = await heldBy([...three('2026-10'), ...three('2026-11', jump)], 'share-count');
assert.match(jumped.check.heldBack.findings[0].detail, /×2\.00/);
const withBonus = await house([...three('2026-10'), ...three('2026-11', jump)], { actions: (isin, from, to) => isin.slice(0, 7) === RIL.slice(0, 7) && from < '2026-11-20' && to >= '2026-11-20' });
assert.equal(withBonus.check.month, '2026-11', 'A bonus on record explains the jump');
// Reviewed exceptions: a placeholder code in a TREPS line, an arbitrage fund that does not add to 100%.
const ex = { all: { codeSections: ['treps'], weightNamePatterns: ['arbitrage'] } };
const excepted = await house([...three('2026-10'), ...three('2026-11'), row('fx', '2026-11', 'Fixture Flexi Cap Fund', 'FLEXI', 'TREP011225', 1, 0, 0, { section: 'TREPS' }),
  ...book('fx', '2026-10', 'Fixture Arbitrage Fund', 'ARB', { lastPct: 2 }), ...book('fx', '2026-11', 'Fixture Arbitrage Fund', 'ARB', { lastPct: 2 })], { exceptions: ex });
assert.equal(excepted.check.month, '2026-11', 'Reviewed exceptions pass'); assert.equal(excepted.check.schemeCount, 3);
// A missing fund is explained when it matured, or publishes only at quarter ends.
const matured = await house([...three('2026-10'), ...book('fx', '2026-10', 'Fixture FMP Series 4 - Oct 2026', 'FMP4'), ...three('2026-11')]);
assert.equal(matured.check.month, '2026-11', 'A matured fund is not a drop');
const quarterly = await house([...three('2026-09'), ...book('fx', '2026-09', 'Fixture Nifty 500 Index Fund', 'N500'), ...three('2026-10'), ...three('2026-11')]);
assert.equal(quarterly.check.month, '2026-11', 'A fund seen only at a quarter end may skip a month');
// A month before the newest that failed is skipped and named; the newest good month still publishes.
const skipped = await house([...three('2026-09'), ...three('2026-10', { '2026-10': { flexi: { lastPct: 0 } } }), ...three('2026-11')]);
assert.equal(skipped.check.month, '2026-11'); assert.equal(skipped.check.skippedMonths[0].month, '2026-10');
assert.deepEqual([skipped.snapshot.asOfMonth, ...skipped.snapshot.history.map(h => h.asOfMonth)], ['2026-11', '2026-09'], 'The failed month is left out, never published');
// Only months after the last one the store holds are written: a stored month is never replaced,
// and never sent again under another spelling (which would count its shares twice).
const legacyAt = month => ({ month, byCanon: {}, names: { [`2026-10|Fixture Flexi Cap Fund|FLEXI`]: 'FIXTURE FLEXICAP FUND' } });
const stored = await house([...three('2026-09'), ...three('2026-10'), ...three('2026-11')], { legacy: legacyAt('2026-10') });
assert.deepEqual([stored.snapshot.asOfMonth, ...stored.snapshot.history.map(h => h.asOfMonth)], ['2026-11'], 'Stored months are left to the store');
assert(stored.snapshot.schemes.some(s => s.schemeName === 'FIXTURE FLEXICAP FUND'), 'and November carries the name October is stored under');
const caughtUp = await house([...three('2026-10'), ...three('2026-11')], { legacy: legacyAt('2026-11') });
assert.equal(caughtUp.check.status, 'ok'); assert.equal(caughtUp.snapshot.schemes.length, 0, 'Nothing newer than the store: an empty month, nothing replaced');
const behind = await house([...three('2026-09')], { legacy: legacyAt('2026-10') });
assert.equal(behind.check.month, '2026-10'); assert.equal(behind.check.reason, 'not-newer-than-stored', 'The open data behind the store never moves a house backwards');
// A second fund count: a house read in part is never complete.
const half = await house([...three('2026-10'), ...three('2026-11')], { expected: { count: 5, months: ['2026-10'], source: 'fixture' } });
assert.equal(half.check.status, 'partial'); assert.equal(half.check.reason, 'fewer-funds-than-second-source'); assert.equal(half.check.secondSource.published, 2);
// A reviewed house (Tata) whose own file adds each fund to 100%: a fund that adds to less in the
// open data makes the house partial, named with its total. The month still publishes; arbitrage
// funds stay excused; the same file under a house with no such entry stays complete.
{
  const baf = m => book('fx', m, 'Fixture Balanced Advantage Fund', 'BAF', { lastPct: 28.58 });
  const arb = m => book('fx', m, 'Fixture Arbitrage Fund', 'ARB', { lastPct: 2 });
  const lines = [...three('2026-10'), ...baf('2026-10'), ...arb('2026-10'), ...three('2026-11'), ...baf('2026-11'), ...arb('2026-11')];
  const excused = { all: { weightNamePatterns: ['arbitrage'] } };
  const reviewed = await house(lines, { exceptions: { ...excused, fx: { shortFundsMakePartial: true } } });
  assert.equal(reviewed.check.status, 'partial'); assert.equal(reviewed.check.reason, 'funds-read-short');
  assert.deepEqual(reviewed.check.shortFunds.map(f => [f.name.toUpperCase(), f.total]), [['BALANCED ADVANTAGE FUND', 98.58]], 'only the short fund is named, with its total');
  assert.equal(reviewed.check.month, '2026-11'); assert.equal(reviewed.snapshot.asOfMonth, '2026-11', 'the month is still published, only shown as partial');
  assert.equal(reviewed.check.checkedAt, null); assert(reviewed.check.partialCheckedAt, 'a partial read has its own clock');
  const plain = await house(lines, { exceptions: excused });
  assert.equal(plain.check.status, 'ok'); assert.equal(plain.check.shortFunds, undefined, 'a house with no reviewed entry is unchanged');
  const whole = await house([...three('2026-10'), ...three('2026-11')], { exceptions: { fx: { shortFundsMakePartial: true } } });
  assert.equal(whole.check.status, 'ok', 'every fund at 100%: the reviewed house is complete again');
  const behindStore = await house([...three('2026-09'), ...baf('2026-09')], { exceptions: { fx: { shortFundsMakePartial: true } }, legacy: legacyAt('2026-10') });
  assert.equal(behindStore.check.reason, 'not-newer-than-stored', 'open data behind the store is still reported as behind');
  const { coverageNote } = await import('../public/js/data/mutual-funds-coverage.js');
  assert.equal(coverageNote({ ...reviewed.check, shortFunds: [{ name: 'TATA MID CAP FUND', total: 99.05 }, { name: 'TATA MULTI ASSET ALLOCATION FUND', total: 95.28 }] }),
    '2 funds in Nov 2026 add up to less than 100% in the open data: Tata Mid Cap Fund 99.05%, Tata Multi Asset Allocation Fund 95.28%. Shown as partial.');
  const { reconcileSourceChecks } = await import('./lib/mutual-funds-checks.mjs');
  const stored = { ...reviewed.check, resumeUrl: 'https://example.invalid/september.xlsx', fileFailures: [{ month: '2026-09' }], failure: { kind: 'validation-error' }, expectedFiles: 1, failedFiles: 1, byMonth: {} };
  const kept = reconcileSourceChecks([stored], [reviewed.check])[0];
  for (const k of ['resumeUrl', 'fileFailures', 'failure', 'expectedFiles', 'failedFiles', 'byMonth']) assert(!(k in kept), `the retired reader's ${k} is not carried onto an open-data row`);
  assert.equal(kept.reason, 'funds-read-short'); assert.deepEqual(kept.shortFunds, reviewed.check.shortFunds);
}
// Not yet published: the open data is at October.
const october = await house([...three('2026-09'), ...three('2026-10')]);
assert.equal(october.check.reason, 'source-not-yet-published'); assert.equal(october.check.status, 'ok');

// Futures are exposure, not shares; one owned share printed in two sections is one holding.
const hedged = schemeRecord({ name: 'Fixture Balanced Advantage Fund', sheet: 'BAF', asOn: new Map([['2026-11-30', 3]]), sources: new Set(), rows: [
  { section: 'Equity', isin: RIL, name: 'Reliance', quantity: '1000', valueLakh: '300', pct: '30' },
  { section: 'Arbitrage', isin: RIL, name: 'Reliance', quantity: '500', valueLakh: '150', pct: '15' },
  { section: 'Derivatives', isin: RIL, name: 'Reliance Dec26 Fut', quantity: '500', valueLakh: '-150', pct: '-15' }] }, { checkedAt: null, sourceUrl: null });
assert.deepEqual(hedged.holdings.filter(h => h.isin === RIL).map(h => h.quantity), [1500], 'Owned lines add');
assert.equal(hedged.holdings.find(h => h.underlyingIsin === RIL).isin, '', 'A futures line keeps its company only as its underlying');

// 4. The feed is exactly what loadSharedHoldings reads.
const writeFeed = (dir, feed) => {
  const d = path.join(dir, 'public/amc-holdings'); fs.mkdirSync(d, { recursive: true });
  for (const f of feed.files) fs.writeFileSync(path.join(d, f.file), f.body);
  fs.writeFileSync(path.join(d, 'index.json'), JSON.stringify(feed.index)); fs.writeFileSync(path.join(d, 'coverage.json'), JSON.stringify(feed.coverage));
};
const feedDir = path.join(tmp, 'feed');
const feed = feedFiles({ built: [good, { ...half, slug: 'half', check: { ...half.check, slug: 'half' }, snapshot: { ...half.snapshot, amcSlug: 'half' } }], directory: { status: 'ok' }, now, target });
writeFeed(feedDir, feed);
const loaded = loadSharedHoldings(feedDir, { now });
assert.deepEqual(loaded.amcs.map(a => [a.slug, a.status, a.month]), [['fx', 'ok', '2026-11'], ['half', 'partial', '2026-11']]);
assert.equal(loaded.snapshots.length, 2); assert.equal(feed.coverage.licence.licence, 'MIT');
const stale = feedFiles({ built: [good], directory: { status: 'stale' }, now, target });writeFeed(path.join(tmp, 'stale'), stale);
assert.equal(loadSharedHoldings(path.join(tmp, 'stale'), { now }).amcs[0].status, 'partial', 'A stopped open-data source never reads as complete');

// 5. End to end, offline: local files, the manifest, a dropped file, a house only the store has.
const root = path.join(tmp, 'root'), assets = path.join(tmp, 'assets'), manifests = path.join(tmp, 'manifests'), drops = path.join(tmp, 'drops');
for (const d of [assets, manifests, path.join(root, 'scripts/fixtures/mf-holdings'), path.join(drops, 'jio-blackrock/2026-11')]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(root, 'scripts/fixtures/mf-holdings/legacy-amfibeas.json'), JSON.stringify({ amcs: {
  fx: { name: 'Fixture Mutual Fund', funds: {}, byCanon: {}, bySheet: {}, recentFundCount: 2 },
  'jio-blackrock': { name: 'Jio BlackRock Mutual Fund', month: '2026-09', funds: {}, byCanon: {}, bySheet: {} },
  choice: { name: 'Choice Mutual Fund', month: '2026-10', funds: {}, byCanon: {}, bySheet: {} } } }));
fs.copyFileSync('scripts/fixtures/mf-holdings/exceptions.json', path.join(root, 'scripts/fixtures/mf-holdings/exceptions.json'));
zst(path.join(assets, 'fx.csv.zst'), [...three('2026-10'), ...three('2026-11')]);
zst(path.join(assets, 'jioblackrock.csv.zst'), book('jioblackrock', '2026-10', 'Jio BlackRock Flexi Cap Fund', 'JFC'));
fs.writeFileSync(path.join(manifests, 'fx.csv'), 'period,filename,url,sha256,fetched\n2026-11,fx-2026-11.xlsx,https://fixture.example/fx-nov.xlsx,00,2026-12-08\n');
fs.writeFileSync(path.join(manifests, 'jioblackrock.csv'), 'period,filename,url,sha256,fetched\n');
fs.writeFileSync(path.join(drops, 'jio-blackrock/2026-11/portfolio.csv'), csv([...book('jioblackrock', '2026-10', 'Jio BlackRock Flexi Cap Fund', 'JFC'), ...book('jioblackrock', '2026-11', 'Jio BlackRock Flexi Cap Fund', 'JFC')]));
assert.deepEqual([...(await readDrops(drops)).drops.get('jio-blackrock').keys()], ['2026-11'], 'A dropped file adds only its own month');

// The drops release must be PRIVATE: a release on a public repository (this one included) can be
// downloaded by anyone, so a dropped file there would be republished. Stub GitHub API.
{
  const dropTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-fetch-drops-'));
  const KEY = 'test-drops-key';
  const stub = ({ isPrivate = true, assets = [] } = {}) => {
    const calls = [];
    const fetcher = async (url, init) => {
      const u = String(url); calls.push({ url: u, auth: init.headers.authorization || null, accept: init.headers.accept });
      const json = (b) => ({ ok: true, status: 200, url: u, json: async () => b });
      if (u === 'https://api.github.com/repos/owner/drops') return json({ private: isPrivate });
      if (u === 'https://api.github.com/repos/owner/drops/releases/tags/mf-holdings-drops') return json({ assets });
      const m = /\/releases\/assets\/(\d+)$/.exec(u);
      if (m) return { ok: true, status: 200, url: 'https://release-assets.githubusercontent.com/x', arrayBuffer: async () => new TextEncoder().encode(`file-${m[1]}`).buffer };
      return { ok: false, status: 404, url: u, body: null };
    };
    return { calls, fetcher };
  };
  const asset = (id, name, size = 10) => ({ id, name, size, browser_download_url: `https://github.com/owner/drops/releases/download/x/${name}` });
  const release = 'owner/drops@mf-holdings-drops';

  // This public repository is refused before any request, key or no key.
  const own = stub();
  assert.equal((await fetchDrops({ release: 'techmuns/Glow-Central-Research@mf-holdings-drops', dir: dropTmp, fetcher: own.fetcher, token: KEY, self: 'techmuns/Glow-Central-Research' })).reason, 'refused-public', 'A drops release on this repository is refused');
  assert.equal(own.calls.length, 0, 'Nothing is asked of this repository');
  // No key: nothing is read and nothing is asked.
  const none = stub();
  assert.equal((await fetchDrops({ release, dir: dropTmp, fetcher: none.fetcher, token: null })).reason, 'no-token', 'No drops key: nothing is read');
  assert.equal(none.calls.length, 0, 'No request is made without the drops key');
  // A public repository is refused after one check, and no file is downloaded.
  const pub = stub({ isPrivate: false, assets: [asset(1, 'example-house--2026-11--portfolio.xlsx')] });
  const pubOut = await fetchDrops({ release, dir: dropTmp, fetcher: pub.fetcher, token: KEY });
  assert.equal(pubOut.reason, 'refused-public', 'A public drops repository is refused');
  assert.equal(pubOut.files, 0, 'Nothing is downloaded from a public repository');
  assert.ok(!pub.calls.some(c => /releases/.test(c.url)), 'A public repository\'s release is never read');
  // A repository the key cannot see is "no-access", not an empty drop.
  const hidden = { fetcher: async (url) => ({ ok: false, status: 404, url: String(url), body: null }) };
  assert.equal((await fetchDrops({ release, dir: dropTmp, fetcher: hidden.fetcher, token: KEY })).reason, 'no-access', 'A repository the key cannot see is named');
  // A private repository: well-named files come through the API with the key; others are skipped.
  const priv = stub({ assets: [asset(7, 'example-house--2026-11--portfolio.xlsx'), asset(8, 'notes.txt'), asset(9, 'example-house--2026-11--big.xlsx', 65 * 1024 * 1024)] });
  const privOut = await fetchDrops({ release, dir: dropTmp, fetcher: priv.fetcher, token: KEY });
  assert.deepEqual(privOut, { files: 1, reason: 'read' }, 'One well-named file is read from the private release');
  assert.equal(fs.readFileSync(path.join(dropTmp, 'example-house', '2026-11', 'portfolio.xlsx'), 'utf8'), 'file-7', 'The file lands under <slug>/<month>/');
  const dl = priv.calls.find(c => /\/releases\/assets\/7$/.test(c.url));
  assert.ok(dl && dl.auth === `Bearer ${KEY}` && dl.accept === 'application/octet-stream', 'The private file is fetched through the API with the key');
  assert.ok(priv.calls.every(c => new URL(c.url).hostname === 'api.github.com'), 'The key is only ever sent to api.github.com');
  assert.ok(!priv.calls.some(c => /releases\/download/.test(c.url)), 'The public download link is never used');
  fs.rmSync(dropTmp, { recursive: true, force: true });
}
const out = path.join(tmp, 'out');
const noNetwork = async url => { throw Error(`no network in this test: ${url}`); };
const { feed: built, report } = await collect({ now, root, fetcher: noNetwork, env: { MF_HOLDINGS_PATH: out, MF_HOLDINGS_CACHE: path.join(tmp, 'cache'),
  MF_HOLDINGS_ASSETS_DIR: assets, MF_HOLDINGS_MANIFEST_DIR: manifests, MF_HOLDINGS_DROPS: drops } });
const bySlug = Object.fromEntries(built.coverage.amcs.map(a => [a.slug, a]));
assert.equal(bySlug.fx.month, '2026-11'); assert.equal(bySlug.fx.status, 'ok');
assert.equal(bySlug['jio-blackrock'].month, '2026-11'); assert.equal(bySlug['jio-blackrock'].source, 'open-data + dropped-file', 'A dropped newer month wins over the open data');
// The drop and the open data are merged by month: November from the drop, October from the open
// data, both after the stored September. A drop never hides a month only the open data holds.
const jioFile = JSON.parse(fs.readFileSync(path.join(out, 'public/amc-holdings/jio-blackrock.json')));
assert.equal(jioFile.asOfMonth, '2026-11');
assert.deepEqual(jioFile.history.map(h => h.asOfMonth), ['2026-10'], 'the open data\'s October is kept beside the dropped November');
assert.equal(bySlug.choice.reason, 'not-in-open-data'); assert.equal(bySlug.choice.month, '2026-10', 'A house only the store has keeps its stored month, named as such');
assert.equal(report.target, target);
const fxFile = JSON.parse(fs.readFileSync(path.join(out, 'public/amc-holdings/fx.json')));
assert.equal(fxFile.sourceUrl, 'https://fixture.example/fx-nov.xlsx', 'Each month links to the fund house\'s own file');
assert.equal(loadSharedHoldings(out, { now }).amcs.length, 3, 'The collector writes a feed the importer accepts');

// 5b. The share-count run (the 1st): nothing is read, every house keeps its last real check.
{
  const cache = path.join(tmp, 'shares-cache'), held = '2026-11-26T04:17:00.000Z';
  fs.mkdirSync(path.join(cache, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(assets, 'fx.csv.zst'), path.join(cache, 'assets', 'fx.csv.zst'));
  fs.writeFileSync(path.join(cache, 'state.json'), JSON.stringify({
    assets: { 'fx.csv.zst': { name: 'fx.csv.zst', asset: 'fx', file: 'fx.csv.zst', version: 'v1', url: 'https://github.com/fixture/fx.csv.zst' } },
    manifests: { fx: { '2026-11': 'https://fixture.example/fx-nov.xlsx' } },
    checks: { fx: { slug: 'fx', status: 'ok', month: '2026-11', checkedAt: held, lastAttemptAt: held } },
    directory: { status: 'ok', checkedAt: held, source: 'fixture release' } }));
  let asked = 0;
  const { feed: kept, report: shares } = await collect({ now, root, fetcher: async url => { asked++; throw Error(`no read on the share-count day: ${url}`); },
    env: { MF_HOLDINGS_PATH: path.join(tmp, 'shares-out'), MF_HOLDINGS_CACHE: cache, MF_HOLDINGS_MODE: 'shares', MF_HOLDINGS_DROPS: path.join(tmp, 'no-drops') } });
  assert.equal(asked, 0, 'the share-count run reads nothing from the open data');
  assert.equal(shares.mode, 'shares');
  const fx = kept.coverage.amcs.find(a => a.slug === 'fx');
  assert.equal(fx.month, '2026-11'); assert.equal(fx.status, 'ok');
  assert.equal(fx.checkedAt, held, 'the house keeps its last real check time, not today');
  assert.equal(fx.lastAttemptAt, held, 'and its last real attempt');
  assert.equal(kept.coverage.directory.checkedAt, held, 'the release list keeps its last real reading');
  assert.equal(loadSharedHoldings(path.join(tmp, 'shares-out'), { now }).amcs.find(a => a.slug === 'fx').status, 'ok', 'the importer still accepts the rebuilt feed');
  // The record and the files are cached apart: a record naming a newer file than the one on disk
  // is refused in words, never shown under the newer check time.
  const record = JSON.parse(fs.readFileSync(path.join(cache, 'state.json')));
  fs.copyFileSync(path.join(assets, 'jioblackrock.csv.zst'), path.join(cache, 'assets', 'jioblackrock.csv.zst'));
  record.assets['jioblackrock.csv.zst'] = { name: 'jioblackrock.csv.zst', asset: 'jioblackrock', file: 'jioblackrock.csv.zst', version: 'v2',
    size: fs.statSync(path.join(cache, 'assets', 'jioblackrock.csv.zst')).size + 1 };
  fs.writeFileSync(path.join(cache, 'state.json'), JSON.stringify(record));
  await assert.rejects(collect({ now, root, fetcher: async () => { throw Error('no'); }, env: { MF_HOLDINGS_PATH: path.join(tmp, 'shares-out3'), MF_HOLDINGS_CACHE: cache, MF_HOLDINGS_MODE: 'shares', MF_HOLDINGS_DROPS: path.join(tmp, 'no-drops') } }),
    /do not match the collector's record \(jioblackrock\)/, 'a cached file older than its record is refused, by name');
  fs.rmSync(path.join(cache, 'assets', 'fx.csv.zst')); fs.rmSync(path.join(cache, 'assets', 'jioblackrock.csv.zst'));
  await assert.rejects(collect({ now, root, fetcher: async () => { throw Error('no'); }, env: { MF_HOLDINGS_PATH: path.join(tmp, 'shares-out2'), MF_HOLDINGS_CACHE: cache, MF_HOLDINGS_MODE: 'shares' } }),
    /Nothing cached/, 'with nothing cached the share-count run fails in words, writes nothing');
}

// 5c. A changed file that cannot be downloaded: the cached copy is still shown, the failed
// attempt is named on the house's row, its old check time stands, and the run is marked failed.
{
  const cache = path.join(tmp, 'fail-cache'), held = '2026-12-19T03:43:00.000Z';
  fs.mkdirSync(path.join(cache, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(assets, 'fx.csv.zst'), path.join(cache, 'assets', 'fx.csv.zst'));
  fs.writeFileSync(path.join(cache, 'state.json'), JSON.stringify({
    assets: { 'fx.csv.zst': { name: 'fx.csv.zst', asset: 'fx', file: 'fx.csv.zst', version: 'old', url: 'https://github.com/fixture/fx.csv.zst' } },
    manifests: { fx: {} }, checks: { fx: { slug: 'fx', status: 'ok', month: '2026-11', checkedAt: held, lastAttemptAt: held } } }));
  const fetcher = async url => {
    const u = String(url);
    if (u.includes('/releases/tags/')) return Response.json({ assets: [{ name: 'fx.csv.zst', size: 99, updated_at: '2026-12-20T00:00:00Z', digest: 'sha256:' + '1'.repeat(64), browser_download_url: 'https://github.com/fixture/fx.csv.zst' }] });
    return new Response('busy', { status: 503 });
  };
  const { feed: f, report: r } = await collect({ now, root, fetcher, env: { MF_HOLDINGS_PATH: path.join(tmp, 'fail-out'), MF_HOLDINGS_CACHE: cache, MF_HOLDINGS_MODE: 'full', MF_HOLDINGS_DROPS: path.join(tmp, 'no-drops') } });
  const fx = f.coverage.amcs.find(a => a.slug === 'fx');
  assert.equal(fx.month, '2026-11', 'the cached copy is still shown');
  assert.equal(fx.reason, 'download-failed', 'and the failed download is named on its row');
  assert.equal(fx.downloadFailed, true);
  assert.equal(fx.checkedAt, held, 'its last real check time stands, not today');
  assert.deepEqual(r.downloadFailures, ['fx'], 'the run reports the failure, so the workflow fails it and recovery tries again');
}

// 5d. Rows the reader cannot parse: a month with unread rows is never published as complete, and
// rows whose month cannot be read make the whole house partial.
{
  const good = [...three('2026-10'), ...three('2026-11')];
  const broken = csv(good) + 'fx,2026-11,2026-11-30,Fixture Large Cap Fund,LARGE,Equity\n';
  const parsed = parse(broken);
  assert.equal(parsed.badByMonth.get('2026-11'), 1, 'a short row is counted against its own month');
  const b = buildAmc({ asset: 'fx', slug: 'fx', amcName: 'Fixture', months: parsed.months, legacy: null, exceptions: {}, target, now, actions,
    unread: { byMonth: parsed.badByMonth, unplaced: parsed.unplacedRows } });
  assert.equal(b.check.month, '2026-10', 'November is held back at October');
  assert(b.check.heldBack.findings.some(x => x.check === 'unread-rows'), 'and the reason is the unread row');
  const lost = parse(csv(good) + 'fx,not-a-month,2026-11-30,X,Y,Equity,,A,INE002A01018,,1,1,1,,src\n');
  assert.equal(lost.unplacedRows, 1);
  const p = buildAmc({ asset: 'fx', slug: 'fx', amcName: 'Fixture', months: lost.months, legacy: null, exceptions: {}, target, now, actions,
    unread: { byMonth: lost.badByMonth, unplaced: lost.unplacedRows } });
  assert.equal(p.check.status, 'partial'); assert.equal(p.check.reason, 'unread-rows', 'a row with no readable month makes the house partial');
}

// 5e. Every dropped month is merged and checked, not only one newer than the open data's newest
// (Codex review on #1711): a complete dropped November replaces a half-read open-data November,
// and a dropped older month fills history beside a newer open-data month.
{
  const r2 = path.join(tmp, 'root2'), a2 = path.join(tmp, 'assets2'), d2 = path.join(tmp, 'drops2');
  for (const d of [a2, path.join(r2, 'scripts/fixtures/mf-holdings'), path.join(d2, 'duo/2026-11'), path.join(d2, 'hist/2026-10')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(r2, 'scripts/fixtures/mf-holdings/legacy-amfibeas.json'), JSON.stringify({ amcs: {
    duo: { name: 'Duo Mutual Fund', month: '2026-09', funds: {}, byCanon: {}, bySheet: {}, recentFundCount: 2 },
    hist: { name: 'Hist Mutual Fund', month: '2026-09', funds: {}, byCanon: {}, bySheet: {}, recentFundCount: 2 } } }));
  fs.copyFileSync('scripts/fixtures/mf-holdings/exceptions.json', path.join(r2, 'scripts/fixtures/mf-holdings/exceptions.json'));
  const two = (amc, m, a, b) => [...book(amc, m, `${a} Alpha Fund`, 'AL'), ...book(amc, m, `${b} Beta Fund`, 'BE', { isins: [INFY, TCS, RIL] })];
  zst(path.join(a2, 'duo.csv.zst'), book('duo', '2026-11', 'Duo Alpha Fund', 'AL'));
  zst(path.join(a2, 'hist.csv.zst'), two('hist', '2026-11', 'Hist', 'Hist'));
  fs.writeFileSync(path.join(d2, 'duo/2026-11/portfolio.csv'), csv(two('duo', '2026-11', 'Duo', 'Duo')));
  fs.writeFileSync(path.join(d2, 'hist/2026-10/portfolio.csv'), csv(two('hist', '2026-10', 'Hist', 'Hist')));
  const o2 = path.join(tmp, 'out2');
  const { feed: f2 } = await collect({ now, root: r2, fetcher: async url => { throw Error(`no network: ${url}`); },
    env: { MF_HOLDINGS_PATH: o2, MF_HOLDINGS_CACHE: path.join(tmp, 'cache2'), MF_HOLDINGS_ASSETS_DIR: a2, MF_HOLDINGS_MANIFEST_DIR: path.join(tmp, 'no-manifests'), MF_HOLDINGS_DROPS: d2 } });
  const c2 = Object.fromEntries(f2.coverage.amcs.map(a => [a.slug, a]));
  assert.equal(c2.duo.month, '2026-11'); assert.equal(c2.duo.status, 'ok', 'a complete dropped November replaces the half-read open-data November');
  assert.equal(c2.duo.schemeCount, 2); assert.deepEqual(c2.duo.droppedMonths, ['2026-11']);
  assert.equal(c2.hist.month, '2026-11', 'the open data\'s newer November stays the head');
  assert.equal(c2.hist.source, 'open-data + dropped-file');
  const histFile = JSON.parse(fs.readFileSync(path.join(o2, 'public/amc-holdings/hist.json')));
  assert.deepEqual(histFile.history.map(h => h.asOfMonth), ['2026-10'], 'a dropped older month fills history');
}

// 5e-2. A dropped file with a row the reader cannot parse: its month is held back, never
// published as complete without the row (Codex review on #1711).
{
  const r3 = path.join(tmp, 'root2'), d3 = path.join(tmp, 'drops3');
  for (const d of [path.join(d3, 'solo/2026-11'), path.join(tmp, 'no-assets')]) fs.mkdirSync(d, { recursive: true });
  const good = [...book('solo', '2026-10', 'Solo Alpha Fund', 'AL'), ...book('solo', '2026-11', 'Solo Alpha Fund', 'AL')];
  fs.mkdirSync(path.join(d3, 'solo/2026-10'), { recursive: true });
  fs.writeFileSync(path.join(d3, 'solo/2026-10/portfolio.csv'), csv(good.slice(0, 3)));
  fs.writeFileSync(path.join(d3, 'solo/2026-11/portfolio.csv'), csv(good.slice(3)) + 'solo,2026-11,2026-11-30,Solo Alpha Fund,AL,Equity\n');
  const { unread } = await readDrops(d3);
  assert.equal(unread.get('solo').get('2026-11'), 1, 'the short row is counted against the dropped month');
  const { feed: f3 } = await collect({ now, root: r3, fetcher: async url => { throw Error(`no network: ${url}`); },
    env: { MF_HOLDINGS_PATH: path.join(tmp, 'out3'), MF_HOLDINGS_CACHE: path.join(tmp, 'cache3'), MF_HOLDINGS_ASSETS_DIR: path.join(tmp, 'no-assets'), MF_HOLDINGS_MANIFEST_DIR: path.join(tmp, 'no-manifests'), MF_HOLDINGS_DROPS: d3 } });
  const solo = f3.coverage.amcs.find(a => a.slug === 'solo');
  assert.equal(solo.month, '2026-10', 'the dropped November with a lost row is held back at October');
}

// 5e-3. A dropped file refused in full (it cannot be opened) leaves no dropped month, and still holds
// that month back on the Coverage row instead of the open data's month reading complete (Codex
// review on #1715). A refused November newer than the open data's newest holds the house back too.
{
  const r4 = path.join(tmp, 'root2'), a4 = path.join(tmp, 'assets4'), d4 = path.join(tmp, 'drops4');
  for (const d of [a4, path.join(d4, 'corr/2026-11'), path.join(d4, 'late/2026-11')]) fs.mkdirSync(d, { recursive: true });
  const pair = (amc, m) => [...book(amc, m, `${amc} Alpha Fund`, 'AL'), ...book(amc, m, `${amc} Beta Fund`, 'BE', { isins: [INFY, TCS, RIL] })];
  zst(path.join(a4, 'corr.csv.zst'), [...pair('corr', '2026-10'), ...pair('corr', '2026-11')]);
  zst(path.join(a4, 'late.csv.zst'), pair('late', '2026-10'));
  for (const slug of ['corr', 'late']) fs.writeFileSync(path.join(d4, `${slug}/2026-11/portfolio.xlsx`), Buffer.from('not a workbook'));
  const read = await readDrops(d4);
  assert.equal(read.drops.size, 0, 'nothing of either file could be read');
  assert.equal(read.refused.get('corr').get('2026-11'), 1);
  const { feed: f4 } = await collect({ now, root: r4, fetcher: async url => { throw Error(`no network: ${url}`); },
    env: { MF_HOLDINGS_PATH: path.join(tmp, 'out4'), MF_HOLDINGS_CACHE: path.join(tmp, 'cache4'), MF_HOLDINGS_ASSETS_DIR: a4, MF_HOLDINGS_MANIFEST_DIR: path.join(tmp, 'no-manifests'), MF_HOLDINGS_DROPS: d4 } });
  const c4 = Object.fromEntries(f4.coverage.amcs.map(a => [a.slug, a]));
  for (const slug of ['corr', 'late']) {
    assert.equal(c4[slug].month, '2026-10', `${slug}: held at October, not published as a complete November`);
    assert.equal(c4[slug].heldBack?.month, '2026-11'); assert.equal(c4[slug].heldBack.findings[0].check, 'dropped-file');
    assert.equal(c4[slug].reason, 'held-at-last-good-month'); assert.deepEqual(c4[slug].refusedDropMonths, ['2026-11']);
    assert.equal(c4[slug].source, 'open-data', 'nothing dropped was used');
  }
  const { coverageNote } = await import('../public/js/data/mutual-funds-coverage.js');
  assert.match(coverageNote(c4.corr), /^Nov 2026 file held back: the dropped file for this month was refused/);
}

// 5f. A release list that cannot be read: the cached files are published, and the run reports the
// failed list so the workflow fails it and recovery asks again (Codex review on #1711).
{
  const cache = path.join(tmp, 'list-cache'), held = '2026-12-19T03:43:00.000Z';
  fs.mkdirSync(path.join(cache, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(assets, 'fx.csv.zst'), path.join(cache, 'assets', 'fx.csv.zst'));
  fs.writeFileSync(path.join(cache, 'state.json'), JSON.stringify({
    assets: { 'fx.csv.zst': { name: 'fx.csv.zst', asset: 'fx', file: 'fx.csv.zst', version: 'v1', url: 'https://github.com/fixture/fx.csv.zst' } },
    manifests: { fx: {} }, checks: { fx: { slug: 'fx', status: 'ok', month: '2026-11', checkedAt: held, lastAttemptAt: held } } }));
  const { feed: f, report: r } = await collect({ now, root, fetcher: async () => new Response('busy', { status: 503 }),
    env: { MF_HOLDINGS_PATH: path.join(tmp, 'list-out'), MF_HOLDINGS_CACHE: cache, MF_HOLDINGS_MODE: 'full', MF_HOLDINGS_DROPS: path.join(tmp, 'no-drops') } });
  assert.equal(f.coverage.directory.status, 'unavailable');
  assert.equal(f.coverage.amcs.find(a => a.slug === 'fx').month, '2026-11', 'the cached copy is still published');
  assert.equal(r.listFailure, 'http-503', 'and the run reports the failed list, so the workflow fails it');
  assert.equal(report.listFailure, null, 'a run that read the list reports no failure');
}

// 6. An honest request: our own name, no browser label, GitHub hosts only.
let seen;
await listRelease({ fetcher: async (url, opts) => { seen = { url: String(url), ua: opts.headers['user-agent'], auth: opts.headers.authorization };
  return Response.json({ assets: [{ name: 'fx.csv.zst', size: 10, updated_at: '2026-12-19T00:00:00Z', digest: 'sha256:' + '0'.repeat(64), browser_download_url: 'https://github.com/x' }] }); }, token: 'fixture' });
assert.match(seen.ua, /^GlowResearch-MFHoldings\//); assert(!/Mozilla|Chrome|Safari/.test(seen.ua), 'No browser label');
assert.equal(seen.auth, 'Bearer fixture', 'The token goes to api.github.com only');
await assert.rejects(listRelease({ fetcher: async () => Response.json({}), token: null }), /lists no holdings files/);
const source = fs.readFileSync('scripts/collect-mf-holdings.mjs', 'utf8') + fs.readFileSync('scripts/lib/mf-open-holdings.mjs', 'utf8');
assert(!/Mozilla|Chrome\//.test(source), 'No browser label anywhere in the collector');

// 7. Nothing private and nothing raw: the reviewed fixtures name market securities only.
const fixtures = fs.readdirSync('scripts/fixtures/mf-holdings');
assert(fixtures.every(f => f.endsWith('.json') && fs.statSync(path.join('scripts/fixtures/mf-holdings', f)).size < 1024 * 1024), 'Only small reviewed JSON fixtures are committed');
const ignore = fs.readFileSync('.gitignore', 'utf8');
assert(/data-drops\//.test(ignore), 'Dropped files are never committed');
const wf = fs.readFileSync('.github/workflows/mutual-funds-refresh.yml', 'utf8');
assert(!/AMFIBEAS_PATH|git clone|repository: techmuns\/AmfiBeas/.test(wf), 'The workflow no longer clones AmfiBeas');
assert.match(wf, /cron: '43 3 5-25 \* \*'/); assert.match(wf, /cron: '17 4 26 \* \*'/); assert.match(wf, /cron: '43 3 1 \* \*'/);
assert.match(wf, /github\.event\.schedule == '43 3 1 \* \*' && 'shares'/, 'the 1st runs the share counts only');
assert(!/\*\/15/.test(wf), 'No 15-minute timer');
assert.match(wf, /if\(r\.listFailure\|\|f\.length\)process\.exit\(1\)/, 'a release list that could not be read fails the run, like a failed download');
// The collector's record of its checks is cached under a key that moves every run, apart from the
// files (keyed by their versions), so a run with unchanged files never loses its newer checks.
assert.match(wf, /path: \.cache\/mf-holdings\/state\.json\n\s+key: mfstate-\$\{\{ github\.run_id \}\}\n\s+restore-keys: mfstate-/);
assert.match(wf, /path: \.cache\/mf-holdings\/state\.json\n\s+key: mfstate-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/);
assert(wf.indexOf("Restore the collector's record") > wf.indexOf('Restore the open-data holdings cache'), 'the record is restored after the files, so the newer record wins');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('PASS MF holdings collector: fund-name chains, date/weights/ISIN/fund-count/share-count checks with reviewed exceptions, hold-back at the last good month, stored months left alone, second fund count, drops, honest requests, and a feed the importer accepts');
