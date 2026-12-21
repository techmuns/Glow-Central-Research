// A fund house's own monthly portfolio workbook, dropped as published (scripts/lib/mf-amc-workbook.mjs),
// offline: every workbook here is built in memory from made-up rows in the three layouts the houses
// use (an index sheet and a title block; a code in A1 and weights stored as fractions; a second
// header half-way down, interest-rate swaps and short futures legs among the holdings). No fund
// house's file is committed or read. Then the drop folder end to end: a workbook becomes a month the
// collector publishes, a refused sheet holds its month back, and an old-format .xls is named.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { workbookRows, rowsCsv, asOnDate } from './lib/mf-amc-workbook.mjs';
import { HEADER, holdingsCollector, weightTotal } from './lib/mf-open-holdings.mjs';
import { collect, readDrops } from './collect-mf-holdings.mjs';

// ---- a minimal .xlsx writer: stored ZIP, inline strings --------------------------------------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const sheetXml = (rows) => `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, ri) =>
  `<row r="${ri + 1}">${r.map((v, ci) => v === '' || v === null || v === undefined ? '' : typeof v === 'number'
    ? `<c r="${col(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
function zip(files) {
  const local = [], central = []; let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text), nameBuf = Buffer.from(name), crc = zlib.crc32(data);
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(nameBuf.length, 26);
    local.push(head, nameBuf, data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf); offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}
function workbook(sheets) {
  const names = Object.keys(sheets);
  return zip([
    ['xl/workbook.xml', `<workbook><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<Relationships>${names.map((n, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`],
    ...names.map((n, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheets[n])]),
  ]);
}
const RIL = 'INE002A01018', HDFC = 'INE040A01034', ICICI = 'INE090A01021';
const byName = (rows) => new Map(rows.map((r) => [r[7], r]));
const sumPct = (rows) => rows.reduce((s, r) => s + (r[12] === '' ? 0 : Number(r[12])), 0);

// 1. Index sheet, title block, "(A) Equity" then "(a) Listed", sub totals, a grand total and notes.
{
  const buf = workbook({
    Index: [['Sr No.', 'Fund Name', 'Fund Code'], [1, 'Alpha Flexi Cap Fund (Formerly Alpha Focused Fund)', 'AF01']],
    AF01: [
      ['Back to Index', 'Alpha Asset Management Company Limited'], ['', '(Investment Manager for Alpha Mutual Fund)'],
      ['', 'MONTHLY PORTFOLIO STATEMENT AS ON NOVEMBER 30, 2026'], ['', 'Alpha Flexi Cap Fund'],
      ['Sr. No.', 'Name of the Instrument', 'ISIN', 'Industry*', 'Quantity', 'Market/Fair Value (Rs. in Lakhs)', '% to Net Assets', '', '', 'Sector / Rating', 'Percent'],
      ['(A)', 'Equity & Equity related'], ['(a)', 'Listed / awaiting listing on Stock Exchanges'],
      [1, 'Reliance Industries Limited', RIL, 'Petroleum Products', 1000, 600, 60, '', '', 'Banks', 70],
      [2, 'HDFC Bank Limited', HDFC, 'Banks', 2000, 390, 39, '', '', 'Energy', 30],
      ['', 'Sub Total', '', '', '', 990, 99], ['(b)', 'Unlisted', '', '', '', 'Nil', 'Nil'], ['', 'Sub Total', '', '', '', 'Nil', 'Nil'],
      ['', 'Net Receivables / (Payables)', '', '', '', 10, 1], ['', 'GRAND TOTAL', '', '', '', 1000, 100],
      ['', '3. NAV at the beginning of the month', '', '', 241.7], ['', 'Regular Plan :', 0.0005],
    ],
  });
  const got = workbookRows(buf, { amc: 'alpha', month: '2026-11', file: 'alpha.xlsx' });
  assert.deepEqual(got.refused, []);
  assert.equal(got.schemes.length, 1, 'the index sheet is not a scheme');
  assert.equal(got.rows.length, 3, 'two holdings and the net receivables line; no total and no note under the grand total');
  const r = byName(got.rows);
  assert.deepEqual(r.get('Reliance Industries Limited'), ['alpha', '2026-11', '2026-11-30', 'Alpha Flexi Cap Fund', 'AF01', '(A) Equity & Equity related',
    '(a) Listed / awaiting listing on Stock Exchanges', 'Reliance Industries Limited', RIL, 'Petroleum Products', '1000', '600', '60', '', 'alpha.xlsx'],
  'a holding as printed: the title-block name, the sheet code, both headings, the first industry column, lakh and % unchanged');
  assert.equal(r.get('Net Receivables / (Payables)')[8], '', 'a line with no ISIN is kept for the weight check');
  assert.equal(sumPct(got.rows), 100);
  assert.equal(HEADER.length, got.rows[0].length, 'rows are in the open data\'s 15 columns');
}

// 2. A code in A1, the name in B1 with no "Fund" word, weights stored as fractions, a TREPS code.
{
  const sheet = (code, name, weights) => [[code, name], ['', 'Portfolio as on 30-NOV-2026'],
    ['', 'ISIN', 'Name of Instrument', 'Rating/Industry', 'Quantity', 'Market Value (In Rs. lakh)', '% To Net Assets', 'Maturity Date', 'Put/Call Option', 'Yield'],
    ['', '', 'EQUITY & EQUITY RELATED'], ['', '', '(a) Listed / awaiting listing on the stock exchanges'],
    ['', ICICI, 'ICICI Bank Limited', 'Banks', 500, 700, weights[0]], ['', HDFC, 'HDFC Bank Limited', 'Banks', 400, 280, weights[1]],
    ['', '', 'Sub Total', '', '', 980, weights[0] + weights[1]], ['', '', 'MONEY MARKET INSTRUMENTS'], ['', '', 'TREPS'],
    ['', 'INTREP011226', 'TREPS 01-DEC-2026', '', 100, 15, weights[2], '01-DEC-2026', '', 0.0535], ['', '', 'Cash & Cash Equivalents'],
    ['', '', 'Net Receivable/Payable', '', '', 5, weights[3]], ['', '', 'Grand Total', '', '', 1000, 1],
    ['', 'Direct Plan - Growth Option', 56.16, 50.22]];
  const got = workbookRows(workbook({ IB31: sheet('RI', 'IB31-Beta Nifty Railways PSU Index', [0.7, 0.28, 0.015, 0.005]) }), { amc: 'beta', month: '2026-11' });
  assert.equal(got.schemes[0].scheme, 'IB31-Beta Nifty Railways PSU Index', 'a name with no "Fund" word is still the scheme; the two-letter code is not');
  assert.equal(got.schemes[0].pctStoredAsFraction, true);
  const r = byName(got.rows);
  assert.equal(r.get('ICICI Bank Limited')[12], '70', 'a fraction becomes a percent');
  assert.equal(r.get('TREPS 01-DEC-2026')[8], 'INTREP011226', 'a placeholder code is kept as printed for the code check');
  assert.equal(r.get('TREPS 01-DEC-2026')[13], '0.0535');
  assert(!got.rows.some((x) => /Growth Option/.test(x[7])), 'the NAV note under the grand total is not a holding');
  assert(Math.abs(sumPct(got.rows) - 100) < 1e-9);
  // The header one column to the right of its rows: read where the ISINs pass the check digit.
  const shifted = [['NS', 'IB20-Beta Nifty Smallcap 250 Index Fund'], ['', 'Portfolio as on 30-NOV-2026'],
    ['', '', 'ISIN', 'Name of Instrument', 'Rating/Industry', 'Quantity', 'Market Value (In Rs. lakh)', '% To Net Assets'], ['', '', 'EQUITY & EQUITY RELATED'],
    ...[RIL, HDFC, ICICI, 'INE009A01021', 'INE467B01029'].map((i, k) => ['', i, `Company ${k}`, 'Banks', 10 + k, 20, 0.2]), ['', '', 'Grand Total', '', '', 100, 1]];
  const s = workbookRows(workbook({ IB20: shifted }), { amc: 'beta', month: '2026-11' });
  assert.equal(s.schemes[0].columnShift, -1, 'the shift is named');
  assert.deepEqual(s.rows[0].slice(7, 13), ['Company 0', RIL, 'Banks', '10', '20', '20'], 'every column is read one to the left, where the figures are');
  assert(Math.abs(sumPct(s.rows) - 100) < 1e-9);
  // Codes that pass where the header says are never moved.
  assert.equal(workbookRows(workbook({ IB01: sheet('BC', 'IB01-Beta Large Cap Fund', [0.7, 0.28, 0.015, 0.005]) }), { amc: 'beta', month: '2026-11' }).schemes[0].columnShift, undefined);
  // Weights already in percent are left alone even when one line is under 1%.
  const pct = workbookRows(workbook({ IB01: sheet('BC', 'IB01-Beta Large Cap Fund', [70, 28, 1.5, 0.5]) }), { amc: 'beta', month: '2026-11' });
  assert.equal(pct.schemes[0].pctStoredAsFraction, false);
  assert.equal(byName(pct.rows).get('ICICI Bank Limited')[12], '70');
}

// 3. Name from the index only, a yield column before the industry, a second header, swaps and short legs.
{
  const sheet = [['Index', 'GAMMA ARBITRAGE FUND'], ['', 'Gamma Arbitrage Fund'], ['', '(An open ended scheme investing in arbitrage opportunities)'],
    ['', '*Investors should consult their financial advisors (Pursuant to SEBI approval dated November 18, 2024, two schemes merged)'],
    ['', 'Portfolio as on 30-11-26'],
    ['', 'NAME OF THE INSTRUMENT', 'YIELD ( IN % )', 'INDUSTRY', 'ISIN CODE', 'QUANTITY', 'MKT VAL(Rs. Lacs)', '% to NAV'],
    ['', 'EQUITY & EQUITY RELATED'], ['', 'A) LISTED/AWAITING LISTING ON STOCK EXCHANGES'],
    ['', 'RELIANCE INDUSTRIES LTD', 'NA', 'Petroleum Products', RIL, 1000, 500, 50],
    ['', 'RELIANCE INDUSTRIES LTD^', 'NA', 'Petroleum Products', RIL, -1000, -505, -50.5],
    ['', 'EQUITY & EQUITY RELATED TOTAL', '', '', '', '', 500, 50],
    ['', 'NAME OF THE INSTRUMENT', 'YIELD ( IN % )', 'RATINGS', 'ISIN CODE', 'QUANTITY', 'MKT VAL(Rs. Lacs)', '% to NAV'],
    ['', 'DEBT INSTRUMENTS'], ['', '(II) NON-CONVERTIBLE DEBENTURES/BONDS'],
    ['', '** 07.91 % CAPITAL LTD - 03/12/2026', 7.34, 'CRISIL-AAA', 'INE306N07NO7', 5000, 400, 40],
    ['', 'NON-CONVERTIBLE DEBENTURES/BONDS TOTAL', '', '', '', '', 400, 40], ['', 'IRS'],
    ['', 'IRS - SW202604170000011', 5.52, '', 'IRSSWAP11372', 20000000, 200, 20], ['', 'IRS TOTAL', '', '', '', '', 200, 20],
    ['', 'E) AIF CAT'], ['', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil', 'Nil'], ['', '(I) TREPS', '', '', '', '', 80, 8],
    ['', 'PORTFOLIO TOTAL', '', '', '', '', 980, 98], ['', 'CASH / NET CURRENT ASSET', '', '', '', '', 20, 2],
    ['', 'NET ASSETS', '', '', '', '', 1000, 100], ['', 'NAV AS ON 30-NOV-26: RS.12.9 (REGULAR - GROWTH)']];
  const buf = workbook({ Index: [['CLASSIFICATION', 'SCHEME CODE', 'SCHEME NAME'], ['Equity', 'GAF', 'GAMMA ARBITRAGE FUND']], GAF: sheet });
  const got = workbookRows(buf, { amc: 'gamma', month: '2026-11' });
  assert.equal(got.schemes[0].scheme, 'GAMMA ARBITRAGE FUND');
  assert.equal(got.schemes[0].asOn, '2026-11-30', 'the "Portfolio as on" line dates the sheet, not an earlier date in a note');
  const rows = got.rows, short = rows.find((x) => x[7].endsWith('^')), swap = rows.find((x) => /^IRS -/.test(x[7]));
  assert.deepEqual([short[10], short[11], short[12]], ['-1000', '-505', ''], 'a short leg keeps its quantity and value and carries no share of net assets');
  assert.deepEqual([swap[5], swap[10], swap[11], swap[12]], ['IRS', '20000000', '200', ''], 'a swap\'s notional carries no share of net assets');
  assert.equal(rows.find((x) => x[7] === '(I) TREPS')[12], '8', 'the IRS total closes the swap section, so TREPS keeps its weight');
  assert.equal(rows.find((x) => x[8] === 'INE306N07NO7')[13], '7.34', 'the yield column is the yield, not the weight');
  assert.equal(sumPct(rows), 100, 'weights add to the file\'s own net assets');
  assert(!rows.some((x) => /TOTAL|NAME OF THE INSTRUMENT|NAV AS ON/.test(x[7])), 'no total, no repeated header and no note is a holding');
}

// 4. Units, refusals and dates.
{
  const head = (unit) => [['', 'Delta Value Fund'], ['', 'Portfolio for November 2026'],
    ['', 'ISIN', 'Name of Instrument', 'Industry', 'Quantity', `Market Value ${unit}`, '% to NAV'],
    ['', 'Equity'], ['', RIL, 'Reliance', 'Energy', 10, 2, 100], ['', '', 'Grand Total', '', '', 2, 100]];
  const crore = workbookRows(workbook({ S1: head('(Rs. in Crore)') }), { amc: 'delta', month: '2026-11' });
  assert.equal(crore.rows[0][11], '200', 'crore is turned into lakh');
  assert.equal(crore.schemes[0].asOn, '2026-11-30', 'a line naming only the month is that month\'s last day');
  const none = workbookRows(workbook({ S1: head('') }), { amc: 'delta', month: '2026-11' });
  assert.equal(none.rows.length, 0); assert.match(none.refused[0].reason, /unit not stated/, 'no unit is guessed');
  const nameless = workbookRows(workbook({ S1: [['', 'ISIN', 'Name of Instrument', 'Market Value (Rs. lakh)', '% to NAV'], ['', RIL, 'Reliance', 2, 100]] }), { amc: 'delta', month: '2026-11' });
  assert.match(nameless.refused[0].reason, /no scheme name/);
  // A derivatives heading at the sub level still marks its rows as derivatives.
  const deriv = workbookRows(workbook({ S1: [['', 'Epsilon Equity Savings Fund'], ['', 'Portfolio as on 30-Nov-2026'],
    ['', 'ISIN', 'Name of Instrument', 'Industry', 'Quantity', 'Market Value (Rs. lakh)', '% to NAV'], ['', '', 'EQUITY'],
    ['', '', '(c) Derivatives'], ['', RIL, 'Reliance Future', '', 100, 50, 5], ['', '', 'Grand Total', '', '', 50, 5]] }), { amc: 'eps', month: '2026-11' });
  assert.match(deriv.rows[0][5], /Derivatives/i, 'a futures leg under "(c) Derivatives" is never counted as shares');
  assert.equal(asOnDate('MONTHLY PORTFOLIO STATEMENT AS ON NOVEMBER 30, 2026'), '2026-11-30');
  assert.equal(asOnDate('Portfolio as on 30-11-26'), '2026-11-30');
  assert.equal(asOnDate('as of 30th November 2026'), '2026-11-30');
  assert.equal(asOnDate('as on 31-11-2026'), null, 'an impossible date is no date');
  assert.throws(() => workbookRows(workbook({}), { amc: 'x', month: 'Nov' }), /drop month/);
  // A stated date that is not real refuses the sheet; it never falls back to the month's last day.
  const impossible = workbookRows(workbook({ S1: [['', 'Delta Value Fund'], ['', 'Portfolio as on 31 November 2026'], ...head('(Rs. lakh)').slice(2)] }), { amc: 'delta', month: '2026-11' });
  assert.equal(impossible.rows.length, 0);
  assert.match(impossible.refused[0].reason, /not a real date/, '31 November is refused, not read as 30 November');
  // A month-only date line is never the scheme's name; the index's name is used instead.
  const dated = workbookRows(workbook({
    Index: [['Sr', 'Fund Name', 'Code'], [1, 'Beta Nifty Railways PSU Index', 'RP1']],
    RP1: [['', 'Portfolio for November 2026'], ...head('(Rs. lakh)').slice(2)] }), { amc: 'beta', month: '2026-11' });
  assert.deepEqual(dated.refused, []);
  assert.equal(dated.schemes[0].scheme, 'Beta Nifty Railways PSU Index', 'the date heading is not the fund');
  assert.equal(dated.schemes[0].asOn, '2026-11-30');
  // A sheet the index lists, whose header is not recognised, is refused by name, not skipped.
  const listed = workbookRows(workbook({
    Index: [['Sr', 'Fund Name', 'Code'], [1, 'Delta Value Fund', 'S1'], [2, 'Delta Small Cap Fund', 'S2']],
    S1: head('(Rs. lakh)'),
    S2: [['', 'Delta Small Cap Fund'], ['', 'Portfolio for November 2026'], ['', 'Code', 'Security Description', 'Market Value (Rs. lakh)', 'Weight'], ['', RIL, 'Reliance', 2, 100]] }), { amc: 'delta', month: '2026-11' });
  assert.equal(listed.schemes.length, 1);
  assert.deepEqual(listed.refused.map((x) => [x.sheet, x.scheme]), [['S2', 'Delta Small Cap Fund']], 'the unread fund is named');
  assert.match(listed.refused[0].reason, /listed in the index/);
  // A holding with an ISIN whose value and weight both cannot be read is unread, not dropped.
  const blank = workbookRows(workbook({ S1: [...head('(Rs. lakh)').slice(0, 4), ['', RIL, 'Reliance', 'Energy', 10, 2, 98], ['', HDFC, 'HDFC Bank', 'Banks', 5, '#N/A', '#N/A'], ['', '', 'Grand Total', '', '', 2, 98]] }), { amc: 'delta', month: '2026-11' });
  assert.equal(blank.rows.length, 0);
  assert.match(blank.refused[0].reason, /1 holding\(s\) with an ISIN have no readable/, 'the month is held back, not published at 98%');
  // A listed scheme whose sheet has its title, date, header and grand total but no holdings is refused,
  // so the month is held back instead of publishing the other funds as if the file were complete.
  const hollow = workbookRows(workbook({
    Index: [['Sr', 'Fund Name', 'Code'], [1, 'Delta Value Fund', 'S1'], [2, 'Delta New Fund', 'S2']],
    S1: head('(Rs. lakh)'),
    S2: [...head('(Rs. lakh)').slice(0, 4), ['', '', 'Grand Total', '', '', 0, 0]] }), { amc: 'delta', month: '2026-11' });
  assert.deepEqual(hollow.schemes.map((x) => x.sheet), ['S1'], 'only the populated scheme is read');
  assert.deepEqual(hollow.refused.map((x) => x.sheet), ['S2'], 'the empty scheme sheet is refused by name');
  assert.match(hollow.refused[0].reason, /no holdings under it/);
  // "As of 30-Nov-2026" is a date heading; a sheet with no date heading at all is refused by name,
  // so the month is held back instead of that fund dropping out at the date check.
  const sheetAt = (dateLine) => [['', 'Delta Value Fund'], ...(dateLine ? [['', dateLine]] : []),
    ['', 'ISIN', 'Name of Instrument', 'Industry', 'Quantity', 'Market Value (Rs. lakh)', '% to NAV'],
    ['', RIL, 'Reliance', 'Energy', 10, 2, 100], ['', '', 'Grand Total', '', '', 2, 100]];
  const asOf = workbookRows(workbook({ S1: sheetAt('Portfolio as on 30-Nov-2026'), S2: sheetAt('As of 30-Nov-2026') }), { amc: 'delta', month: '2026-11' });
  assert.deepEqual(asOf.refused, [], 'an "As of" heading is read as the date');
  assert.deepEqual(asOf.schemes.map((x) => x.asOn), ['2026-11-30', '2026-11-30']);
  const undated = workbookRows(workbook({ S1: sheetAt('Portfolio as on 30-Nov-2026'), S2: sheetAt('') }), { amc: 'delta', month: '2026-11' });
  assert.deepEqual(undated.schemes.map((x) => x.sheet), ['S1']);
  assert.deepEqual(undated.refused.map((x) => x.sheet), ['S2'], 'an undated scheme sheet is refused by name');
  assert.match(undated.refused[0].reason, /no portfolio date/);
  // An index line whose scheme has no sheet in the workbook is refused by name, so the funds that are
  // there are not published as the whole house (Codex review on #1715). A mistyped code whose fund
  // is read under its own title (Motilal lists "Y054" for the sheet YO54) is not missing.
  const gone = workbookRows(workbook({
    Index: [['Sr', 'Fund Name', 'Fund Code'], [1, 'Delta Value Fund', 'S1'], [2, 'Delta Gone Fund', 'S2'], [3, 'Delta Typo Fund', 'S9']],
    S1: sheetAt('Portfolio as on 30-Nov-2026'), S3: [['', 'Delta Typo Fund'], ...sheetAt('Portfolio as on 30-Nov-2026').slice(1)] }), { amc: 'delta', month: '2026-11' });
  assert.deepEqual(gone.schemes.map((x) => x.sheet), ['S1', 'S3']);
  assert.deepEqual(gone.refused.map((x) => [x.sheet, x.scheme]), [['S2', 'Delta Gone Fund']], 'the listed fund with no sheet is refused, the mistyped one is not');
  assert.match(gone.refused[0].reason, /no sheet of that name/);
  // The index's scheme name comes from its labelled name column, not the longest cell: a
  // classification column ("Other Schemes - Exchange Traded Fund") is longer than the fund's name.
  const untitled = (rows) => [['', 'Portfolio as on 30-Nov-2026'], ['', 'ISIN', 'Name of Instrument', 'Industry', 'Quantity', 'Market Value (Rs. lakh)', '% to NAV'], ...rows];
  const gold = [['', 'INE00GOLD0A1', 'Gold', 'Gold', 1, 2, 100], ['', '', 'Grand Total', '', '', 2, 100]];
  const classed = workbookRows(workbook({
    Index: [['CLASSIFICATION', 'SCHEME CODE', 'SCHEME NAME'], ['Other Schemes - Exchange Traded Fund', 'AG', 'Alpha Gold ETF']],
    AG: untitled(gold) }), { amc: 'alpha', month: '2026-11' });
  assert.deepEqual(classed.schemes.map((x) => x.scheme), ['Alpha Gold ETF'], 'the scheme name is read from the SCHEME NAME column');
  // An index with no labelled name column names nothing, so an untitled sheet is refused, not misnamed.
  const unlabelled = workbookRows(workbook({
    Index: [['Other Schemes - Exchange Traded Fund', 'AG', 'Alpha Gold ETF']], AG: untitled(gold) }), { amc: 'alpha', month: '2026-11' });
  assert.deepEqual(unlabelled.schemes, []);
  assert.match(unlabelled.refused[0].reason, /no scheme name/);
}

// 5. The rows go through the open data's own reader unchanged.
{
  const got = workbookRows(workbook({ Index: [['', 'Fund', 'AF01']], AF01: [['', 'Zeta Midcap Fund'], ['', 'Portfolio as on 30-Nov-2026'],
    ['', 'ISIN', 'Name of Instrument', 'Industry', 'Quantity', 'Market Value (Rs. lakh)', '% to NAV'], ['', '', 'Equity'],
    ['', RIL, 'Reliance, "the" company', 'Energy', 10, 60, 60], ['', HDFC, 'HDFC Bank', 'Banks', 10, 40, 40], ['', '', 'Grand Total', '', '', 100, 100]] }), { amc: 'zeta', month: '2026-11' });
  const c = holdingsCollector({ from: '2025-11' }); c.push(rowsCsv(got.rows));
  const read = c.end(), scheme = [...read.months.get('2026-11').values()][0];
  assert.equal(read.badRows, 0, 'every row parses, quotes and commas included');
  assert.equal(scheme.scheme, 'Zeta Midcap Fund'); assert.equal(weightTotal(scheme), 100);
  assert.equal(scheme.rows[0].name, 'Reliance, "the" company');
}

// 6. The drop folder end to end: a workbook is read, a refused sheet holds its month back, an .xls is named.
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-workbook-')), drops = path.join(tmp, 'drops'), root = path.join(tmp, 'root');
  const fund = (name, isins) => [['', name], ['', 'Portfolio as on 30-Nov-2026'],
    ['', 'ISIN', 'Name of Instrument', 'Industry', 'Quantity', 'Market Value (Rs. lakh)', '% to NAV'], ['', '', 'EQUITY & EQUITY RELATED'],
    ...isins.map((i, k) => ['', i, `Company ${k}`, 'Banks', 100 + k, 100 / isins.length, 100 / isins.length]), ['', '', 'Grand Total', '', '', 100, 100]];
  fs.mkdirSync(path.join(drops, 'eta/2026-11'), { recursive: true });
  fs.mkdirSync(path.join(drops, 'theta/2026-11'), { recursive: true });
  fs.mkdirSync(path.join(drops, 'iota/2026-11'), { recursive: true });
  fs.writeFileSync(path.join(drops, 'eta/2026-11/portfolio.xlsx'), workbook({ E1: fund('Eta Flexi Cap Fund', [RIL, HDFC]), E2: fund('Eta Large Cap Fund', [HDFC, ICICI]) }));
  const unitless = fund('Theta Mid Cap Fund', [RIL]); unitless[2][5] = 'Market Value';
  fs.writeFileSync(path.join(drops, 'theta/2026-11/portfolio.xlsx'), workbook({ T1: fund('Theta Flexi Cap Fund', [RIL, HDFC]), T2: unitless }));
  fs.writeFileSync(path.join(drops, 'iota/2026-11/portfolio.xls'), Buffer.from('not read'));
  const read = await readDrops(drops);
  assert.deepEqual([...read.drops.get('eta').get('2026-11').values()].map((s) => s.scheme).sort(), ['Eta Flexi Cap Fund', 'Eta Large Cap Fund']);
  assert.equal(read.refused.get('theta').get('2026-11'), 1, 'the refused sheet is counted against its month');
  assert.match(read.files.find((f) => f.slug === 'iota').refused[0].reason, /save it as \.xlsx/, 'an old-format file is named, not skipped in silence');
  fs.mkdirSync(path.join(root, 'scripts/fixtures/mf-holdings'), { recursive: true });
  fs.writeFileSync(path.join(root, 'scripts/fixtures/mf-holdings/legacy-amfibeas.json'), JSON.stringify({ amcs: {
    eta: { name: 'Eta Mutual Fund', month: '2026-10', funds: {}, byCanon: {}, bySheet: {} },
    theta: { name: 'Theta Mutual Fund', month: '2026-10', funds: {}, byCanon: {}, bySheet: {} } } }));
  fs.copyFileSync('scripts/fixtures/mf-holdings/exceptions.json', path.join(root, 'scripts/fixtures/mf-holdings/exceptions.json'));
  for (const d of ['assets', 'manifests']) fs.mkdirSync(path.join(tmp, d), { recursive: true });
  const { feed, report } = await collect({ now: Date.parse('2026-12-20T06:00:00Z'), root, fetcher: async (url) => { throw Error(`no network in this test: ${url}`); },
    env: { MF_HOLDINGS_PATH: path.join(tmp, 'out'), MF_HOLDINGS_CACHE: path.join(tmp, 'cache'), MF_HOLDINGS_ASSETS_DIR: path.join(tmp, 'assets'),
      MF_HOLDINGS_MANIFEST_DIR: path.join(tmp, 'manifests'), MF_HOLDINGS_DROPS: drops } });
  const by = Object.fromEntries(feed.coverage.amcs.map((a) => [a.slug, a]));
  assert.equal(by.eta.month, '2026-11'); assert.equal(by.eta.source, 'dropped-file', 'a dropped workbook is published as the house\'s November');
  assert.notEqual(by.theta.month, '2026-11', 'a workbook with a refused fund is held back, never published as complete');
  assert.notEqual(by.theta.status, 'ok');
  assert(report.dropFiles.some((f) => f.slug === 'eta' && f.schemes === 2));
  const eta = JSON.parse(fs.readFileSync(path.join(tmp, 'out/public/amc-holdings/eta.json')));
  assert.equal(eta.asOfMonth, '2026-11');
}
console.log('PASS fund house workbooks: three layouts read as printed (index or title names, fractions, crore, swaps and short legs with no weight, derivative headings, notes and totals left out), units never guessed, and the drop folder publishes a workbook or holds its month back.');
