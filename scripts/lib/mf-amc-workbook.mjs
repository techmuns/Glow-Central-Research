// scripts/lib/mf-amc-workbook.mjs — a fund house's OWN monthly portfolio workbook (.xlsx), read into
// the open data's 15-column rows (HEADER in mf-open-holdings.mjs).
//
// WHY: a person may drop a fund house's own file into the private drops release when the open
// data lacks a month or holds a broken one (CLAUDE.md, "Our own holdings collector"). Until now a
// drop had to be a CSV in the open data's layout, made by hand. This reads the workbook as the house
// publishes it, so the person drops the file unchanged, and every row then goes through the same
// reader and the same five checks as an open-data row. Nothing here fetches anything: a Buffer in,
// rows out (the drop reader in collect-mf-holdings.mjs is the only caller).
//
// WHAT IT READS. One sheet per scheme. A sheet is a scheme's when a header row names an ISIN
// column, an instrument-name column, a market-value column and a %-to-net-assets column; every
// other sheet (an index, a risk-o-meter, dividend history) is passed over. Under the header:
//   - a row with a name and a figure (value or %) is a holding, printed as the file prints it,
//     including rows with no ISIN (cash, net receivables, TREPS), which the weight check needs;
//   - a row with words and no figure is a section heading ("EQUITY & EQUITY RELATED",
//     "(a) Listed / awaiting listing…"); a derivatives heading is always carried as the section,
//     so a futures leg can never be counted as shares held;
//   - a total line with no ISIN ("Sub Total", "PORTFOLIO TOTAL") is not a holding;
//   - the table ends at "Grand Total" / "Net Assets", so the notes under it are never read;
//   - an interest-rate swap's notional and a short futures leg listed among the holdings keep their
//     value and quantity as printed but carry no share of net assets: the file's own portfolio
//     total leaves them out (Tata's "IRS" lines and "^" legs), as the open data does.
//
// A HEADER ONE COLUMN AWAY FROM ITS ROWS (Groww's Nifty Smallcap 250 Index Fund, November 2026: the
// header row starts a column to the right of the figures, which is why the open data reads that fund
// as 0.0%). The rows are read where the ISINs are: only when the codes under the header fail the
// ISIN check digit and at least five, and three times as many, pass it one or two columns over; the
// shift is named on the scheme (`columnShift`) and in the run's log.
//
// WHAT IT REFUSES, and the drop reader counts against the month so the month is held back:
//   - a market value whose unit the header does not state (lakh, lacs or crore) — no unit is guessed;
//   - a scheme sheet with no title and no index entry naming it.
// A % column stored as a fraction (Groww: 0.0885 for 8.85%) is read as one only when the scheme's
// weights add to about 1; otherwise the figures are passed on as printed and the weight check
// judges them.
import { readWorkbook } from './xlsx-read.mjs';
import { HEADER, isinValid } from './mf-open-holdings.mjs';

const HEAD = {
  isin: /\bisin\b/i,
  name: /name of (?:the )?(?:instrument|security|issuer|company)|^\s*(?:instrument|security|issuer|company)(?:\s*name)?\s*$|^\s*name\s*$/i,
  quantity: /quantity|\bqty\b|no\.?\s*of\s*(?:shares|units)/i,
  value: /market\s*\/?\s*(?:fair\s*)?value|fair\s*value|mkt\.?\s*val/i,
  pct: /%|percent|to net assets|to nav\b/i,
  industry: /industry|rating|sector/i,
  ytm: /yield|ytm/i,
};
const END = /^\s*(?:grand\s+total|total\s+net\s+assets|net\s+assets)\b/i;
const TOTAL = /^\s*(?:sub[\s-]*)?total\b|\btotal\s*$/i;
const DERIVATIVE = /deriv|futur|option|swap/i;
const SWAP = /\birs\b|interest rate swap|\bswaps?\b/i;
const DATED = /as on|as at|as of|portfolio|statement/i;
const SUBHEAD = /^\s*(?:\((?:[a-z]|[ivx]+)\)|(?:[a-z]|[ivx]+)\)|[A-Z]\)\s)/;
const NOT_TITLE = /asset management|investment manager|registered office|portfolio statement|portfolio as on|suitable for|investors should|risk-?o-?meter|\bcin\b|back to index|^\s*index\s*$/i;
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const text = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v ?? '').replace(/,/g, '').trim();
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s)) return null;
  return Number(s);
};
const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
};
const year = (y) => (String(y).length === 2 ? 2000 + Number(y) : Number(y));

// "Portfolio as on 30-NOV-2026", "AS ON NOVEMBER 30, 2026", "as on 30-11-26", "30th November 2026".
// statedDate says whether the line states a full date at all, and the date where it is a real one:
// "31 November 2026" is stated and not real, so it must not fall back to "the month's last day".
export function statedDate(line) {
  const s = String(line || '');
  const mon = (w) => MON.indexOf(String(w).slice(0, 3).toLowerCase()) + 1;
  let m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s.\/-]+([A-Za-z]{3,9})[\s.,\/-]+(\d{4}|\d{2})\b/);
  if (m && mon(m[2])) return { stated: true, iso: iso(year(m[3]), mon(m[2]), +m[1]) };
  m = s.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && mon(m[1])) return { stated: true, iso: iso(+m[3], mon(m[1]), +m[2]) };
  m = s.match(/\b(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4}|\d{2})\b/);
  if (m) return { stated: true, iso: iso(year(m[3]), +m[2], +m[1]) };
  return { stated: false, iso: null };
}
export const asOnDate = (line) => statedDate(line).iso;
// "November 2026", "Nov-26" is not enough: a month name and a four-digit year.
const MONTH_YEAR = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,'-]+(20\d\d)\b/i;

function findHeader(rows) {
  for (let r = 0; r < Math.min(rows.length, 60); r++) {
    const cells = rows[r].map(text), col = {};
    cells.forEach((c, i) => { if (c && HEAD.isin.test(c) && col.isin === undefined) col.isin = i; });
    if (col.isin === undefined) continue;
    cells.forEach((c, i) => {
      if (!c || i === col.isin) return;
      if (col.value === undefined && HEAD.value.test(c)) col.value = i;
      else if (col.ytm === undefined && HEAD.ytm.test(c)) col.ytm = i;
      else if (col.pct === undefined && HEAD.pct.test(c)) col.pct = i;
      else if (col.quantity === undefined && HEAD.quantity.test(c)) col.quantity = i;
      else if (col.name === undefined && HEAD.name.test(c)) col.name = i;
      else if (col.industry === undefined && HEAD.industry.test(c)) col.industry = i;
    });
    if (col.name === undefined || col.value === undefined || col.pct === undefined) continue;
    const unitText = cells[col.value];
    const unit = /lakh|lacs?\b/i.test(unitText) ? 1 : /crore|\bcr\.?\b/i.test(unitText) ? 100 : null;
    return { row: r, col, unit, unitText };
  }
  return null;
}

// Sheet name -> scheme name, from an index sheet whose rows name the sheet codes (Motilal's
// "Sr No. | Fund Name | Fund Code", Tata's "CLASSIFICATION | SCHEME CODE | SCHEME NAME"). The name is
// read from the index's own labelled name column, never guessed from cell lengths: a classification
// ("Other Schemes - Exchange Traded Fund") is often longer than the fund's name. An index with no
// labelled name column names no scheme, so a sheet with no title of its own is refused, not misnamed.
const NAME_HEAD = /^(?:scheme|fund|portfolio)s?\s*name$/i;
// An index's labelled code column ("Fund Code", "SCHEME CODE", "Code"): every code under it names a scheme
// sheet the workbook must carry. A listed scheme with no sheet is MISSING, and is refused by name
// rather than the rest published as the whole house.
const CODE_HEAD = /^(?:(?:scheme|fund|portfolio|sheet)s?\s*)?code$/i;
function indexNames(workbook) {
  const names = new Map(), missing = [], sheets = new Map(Object.keys(workbook).map((n) => [n.trim().toLowerCase(), n]));
  for (const [sheet, rows] of Object.entries(workbook)) {
    if (findHeader(rows)) continue;
    let nameCol = -1, codeCol = -1;
    for (const row of rows) {
      const cells = row.map(text);
      const labelled = cells.findIndex((c) => NAME_HEAD.test(c));
      if (labelled >= 0) { nameCol = labelled; codeCol = cells.findIndex((c, i) => i !== labelled && CODE_HEAD.test(c)); continue; }
      if (nameCol < 0) continue;
      const name = cells[nameCol];
      const code = cells.find((c, i) => i !== nameCol && sheets.has(c.toLowerCase()) && sheets.get(c.toLowerCase()) !== sheet);
      if (!code) {
        const listed = codeCol >= 0 ? cells[codeCol] : '';
        if (listed && name && !/^\d+$/.test(name) && !/^\d+$/.test(listed)) missing.push({ code: listed, scheme: name });
        continue;
      }
      if (name && !/^\d+$/.test(name) && !names.has(sheets.get(code.toLowerCase()))) names.set(sheets.get(code.toLowerCase()), name);
    }
  }
  return { names, missing };
}

// The scheme's name from the lines above the header: a "Scheme Name:" line, else the first line
// that names a fund, else the first line that is neither the house, a note, a date nor a code.
function titleOf(rows, headerRow) {
  const lines = rows.slice(0, headerRow).flatMap((row) => row.map(text))
    .filter((c) => c && !c.startsWith('(') && !NOT_TITLE.test(c) && !/\bmutual fund\s*$/i.test(c) && c.length <= 160);
  for (const c of lines) { const named = c.match(/^scheme\s*name\s*[:\-]\s*(.+)$/i); if (named) return named[1].trim(); }
  return lines.find((c) => /\b(?:fund|etf|fof|scheme|plan)\b/i.test(c))
    || lines.find((c) => !/^[A-Z0-9]{1,5}$/.test(c) && !statedDate(c).stated && !MONTH_YEAR.test(c) && /[a-z]{3}/i.test(c) && !/^[•*]/.test(c)) || null;
}
// The date the portfolio is stated at, from a line that says so ("Portfolio as on 30-11-26"); a
// line naming only the month ("Portfolio for November 2026") is that month's last day.
function asOfLine(rows, headerRow) {
  const lines = rows.slice(0, headerRow).flatMap((row) => row.map(text)).filter((c) => c && DATED.test(c));
  for (const c of lines) { const d = statedDate(c); if (d.iso) return d.iso; }
  const bad = lines.find((c) => statedDate(c).stated);
  if (bad) return { invalid: bad };
  for (const c of lines) {
    const m = c.match(MONTH_YEAR);
    if (m) return new Date(Date.UTC(+m[2], MON.indexOf(m[1].toLowerCase()) + 1, 0)).toISOString().slice(0, 10);
  }
  return null;
}

/**
 * Read one workbook. Returns { rows, schemes, refused } where rows are HEADER-ordered arrays (period
 * = `month`), schemes names each sheet read, and refused names each scheme sheet not read and why.
 */
export function workbookRows(buf, { amc, month, file = '' }) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month || '')) throw Error('workbookRows needs the drop month (YYYY-MM)');
  const workbook = readWorkbook(buf), { names: index, missing } = indexNames(workbook);
  const rows = [], schemes = [], refused = [];
  for (const [sheet, sheetRows] of Object.entries(workbook)) {
    const head = findHeader(sheetRows);
    if (!head) continue;
    const scheme = titleOf(sheetRows, head.row) || index.get(sheet) || null;
    if (!scheme) { refused.push({ sheet, reason: 'no scheme name on the sheet or in an index' }); continue; }
    if (!head.unit) { refused.push({ sheet, scheme, reason: `market value unit not stated ("${head.unitText}")` }); continue; }
    const asOn = asOfLine(sheetRows, head.row);
    if (asOn && typeof asOn === 'object') { refused.push({ sheet, scheme, reason: `the stated date is not a real date ("${asOn.invalid.slice(0, 80)}")` }); continue; }
    // An undated sheet would be dropped from the month by the date check without a word, so it is
    // refused by name and the month held back.
    if (!asOn) { refused.push({ sheet, scheme, reason: 'no portfolio date ("as on", "as of" or the month) above the holdings header' }); continue; }
    // Where do the ISINs actually sit? Count codes that pass the check digit at each nearby offset.
    const body = sheetRows.slice(head.row + 1, head.row + 400);
    const at = (d) => body.filter((row) => isinValid(text(row[head.col.isin + d]).replace(/\s+/g, ''))).length;
    let shift = 0;
    for (const d of [-2, -1, 1, 2]) if (head.col.isin + d >= 0 && at(d) >= 5 && at(d) >= 3 * Math.max(1, at(0)) && at(d) > at(shift)) shift = d;
    const col = Object.fromEntries(Object.entries(head.col).map(([k, i]) => [k, i + shift])), out = [], unread = [];
    let section = '', subsection = '';
    for (const row of sheetRows.slice(head.row + 1)) {
      // A heading may put its "(b)" in the serial-number column and its words in the name column.
      const before = row.slice(0, col.name).map(text).filter(Boolean).join(' ');
      const name = text(row[col.name]), isin = text(row[col.isin]).replace(/\s+/g, '');
      const label = [/^\(?[a-z0-9ivx]{1,4}\)$/i.test(before) ? before : '', name].filter(Boolean).join(' ');
      if (!name && !isin) continue;
      if (!isin && END.test(name)) break;
      const value = num(row[col.value]), pct = num(row[col.pct]);
      if (value === null && pct === null) {
        if (isinValid(isin)) { unread.push(isin); continue; }
        if (!isin && name && !/^nil$/i.test(name)) {
          if (SUBHEAD.test(label)) subsection = label; else { section = label; subsection = ''; }
        }
        continue;
      }
      if (!isin && TOTAL.test(name)) {
        // "IRS TOTAL" closes the IRS section, so the TREPS and cash lines after it are not swaps.
        const bare = (t) => t.replace(/^\(?[A-Za-z0-9]{1,4}\)\s*/, '').toUpperCase().slice(0, 12);
        if (section && bare(name).startsWith(bare(section))) { section = ''; subsection = ''; }
        continue;
      }
      const rowSection = DERIVATIVE.test(subsection) && !DERIVATIVE.test(section) ? subsection : section;
      const quantity = col.quantity === undefined ? null : num(row[col.quantity]);
      const notional = SWAP.test(rowSection) || SWAP.test(subsection) || SWAP.test(name) || (quantity !== null && quantity < 0 && !DERIVATIVE.test(rowSection));
      out.push({ section: rowSection, subsection, name, isin, industry: col.industry === undefined ? '' : text(row[col.industry]),
        quantity, value: value === null ? null : value * head.unit, pct: notional ? null : pct,
        ytm: col.ytm === undefined ? null : num(row[col.ytm]) });
    }
    if (unread.length) { refused.push({ sheet, scheme, reason: `${unread.length} holding(s) with an ISIN have no readable market value or % to net assets (first: ${unread[0]})` }); continue; }
    // A scheme sheet with a header and no holding at all would drop that fund from the month without a
    // word (no rows means no weight check), so the month is held back rather than published without it.
    if (!out.length) { refused.push({ sheet, scheme, reason: 'a holdings header but no holdings under it (not even cash or net current assets)' }); continue; }
    const pcts = out.map((r) => r.pct).filter((p) => p !== null);
    const sum = pcts.reduce((a, b) => a + b, 0);
    const fraction = pcts.length && Math.max(...pcts.map(Math.abs)) <= 1.5 && sum > 0.5 && sum < 1.5;
    for (const r of out) {
      const cell = (v) => (v === null || v === undefined ? '' : String(v));
      rows.push([amc, month, asOn || '', scheme, sheet, r.section, r.subsection, r.name, r.isin, r.industry,
        cell(r.quantity), cell(r.value), cell(r.pct === null ? null : fraction ? r.pct * 100 : r.pct), cell(r.ytm), file]);
    }
    schemes.push({ sheet, scheme, asOn, rows: out.length, pctStoredAsFraction: Boolean(fraction), ...(shift ? { columnShift: shift } : {}) });
  }
  const seen = new Set([...schemes.map((x) => x.sheet), ...refused.map((x) => x.sheet)]);
  for (const [sheet, scheme] of index) if (!seen.has(sheet)) refused.push({ sheet, scheme, reason: 'listed in the index, but no holdings header (ISIN, name, market value, % to net assets) was recognised' });
  // A listed code with no sheet is still found when a sheet read under its own title names the same
  // scheme (Motilal's index lists "Y054" for the sheet YO54).
  const key = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const read = new Set([...schemes, ...refused].map((x) => key(x.scheme)));
  for (const m of missing) if (!read.has(key(m.scheme))) refused.push({ sheet: m.code, scheme: m.scheme, reason: `listed in the index under code "${m.code}", but the workbook has no sheet of that name` });
  return { rows, schemes, refused };
}

// The rows as the open data's CSV, so the drop goes through holdingsCollector unchanged.
export function rowsCsv(rows) {
  const q = (v) => (/[",\n\r]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [HEADER, ...rows].map((r) => r.map(q).join(',')).join('\n') + '\n';
}
