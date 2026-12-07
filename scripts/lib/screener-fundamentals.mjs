// scripts/lib/screener-fundamentals.mjs — a pure, dependency-free parser for a Screener.in company
// page. It reads the PUBLIC page (no login): the top ratios, the compounded-growth tables, the annual
// P&L (10 years of Sales / Operating profit / OPM / Net profit / EPS) and Screener's own pros & cons.
//
// Why Screener: it is the authoritative, multi-year source for Indian company fundamentals, and the
// standard financials and ratios are on the public page. We REPRODUCE its figures (the same rule the
// dashboard already follows for StockScans, Finology and Trendlyne) — never recompute what Screener
// already prints. The DERIVED figures we add are computed separately and labelled ours: the fair-value
// band (js/data/fair-value.js), and — only when the public page does NOT print it — debt-to-equity,
// computed from the balance sheet Screener does print (Borrowings ÷ net worth). Screener shows
// debt-to-equity only in a logged-in custom ratios box, so on the anonymous page it is almost always
// absent; the balance-sheet figures (Equity Capital, Reserves, Borrowings) are always there.
//
// No npm dependency (CLAUDE.md hard rule 2): a tag scanner over the HTML, like filings-shared.js and
// xlsx-read.mjs. It must tolerate a missing section rather than throw — a field Screener does not show
// for a company stays null, never a guessed number.

const stripTags = (s) => String(s || '').replace(/<[^>]+>/g, '');
const decode = (s) => String(s || '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#8377;|₹/g, '').replace(/&rs;/gi, '');
const clean = (s) => decode(stripTags(s)).replace(/\s+/g, ' ').trim();

/** The first number in a cell → a Number, or null. Tolerates units and symbols around it, so
 *  "₹ 2,98,464 Cr.", "22.8", "1.38 %", "+19%" all read cleanly; "", "-" and prose read null. */
function num(s) {
  const t = clean(s).replace(/,/g, '');
  const m = t.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** The "top ratios" list: Market Cap, Current Price, High / Low, Stock P/E, Book Value, Dividend
 *  Yield, ROCE, ROE, Face Value — whatever the company shows. Returned as a name→raw-value map. */
function topRatios(html) {
  const m = html.match(/<ul[^>]*id="top-ratios"[^>]*>([\s\S]*?)<\/ul>/i);
  const out = {};
  if (!m) return out;
  const items = m[1].match(/<li[\s\S]*?<\/li>/gi) || [];
  for (const li of items) {
    const name = clean((li.match(/<span class="name">([\s\S]*?)<\/span>/i) || [])[1]);
    // Anchor the value capture on </li>, so a value with nested spans (High / Low is
    // "₹ <span>12,470</span> / <span>8,605</span>") is taken whole rather than cut at the first </span>.
    const val = clean((li.match(/<span class="(?:nowrap )?value">([\s\S]*?)<\/span>\s*<\/li>/i) || [])[1]);
    if (name) out[name.toLowerCase()] = val;
  }
  return out;
}

/** A labelled compounded-growth table ("Compounded Sales Growth", …) → { y10, y5, y3, ttm/y1 }.
 * Screener prints the label INSIDE the table's own <th colspan="2"> header and stacks the four tables
 * (Sales, Profit, Price CAGR, ROE) one after another. So we must pick the ranges-table whose header
 * carries the label — matching "label then the next <table>" grabbed the FOLLOWING table and shifted
 * every row by one (Sales read Profit's numbers), which fed wrong growth into the funnel's filters. */
function rangesTable(html, label) {
  const lab = label.toLowerCase();
  const tables = html.match(/<table[^>]*class="[^"]*ranges-table[^"]*"[^>]*>[\s\S]*?<\/table>/gi) || [];
  for (const tbl of tables) {
    const head = clean(((tbl.match(/<th[^>]*>([\s\S]*?)<\/th>/i) || [])[1]) || '').toLowerCase();
    if (!head.includes(lab)) continue;
    const out = {};
    for (const tr of tbl.match(/<tr>[\s\S]*?<\/tr>/gi) || []) {
      const tds = (tr.match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || []).map((c) => clean(c.replace(/<\/?td[^>]*>/gi, '')));
      if (tds.length < 2) continue;
      const key = tds[0].toLowerCase();
      const v = num(tds[1]);
      if (/10\s*year/.test(key)) out.y10 = v;
      else if (/5\s*year/.test(key)) out.y5 = v;
      else if (/3\s*year/.test(key)) out.y3 = v;
      else if (/ttm/.test(key)) out.ttm = v;
      else if (/1\s*year|last\s*year/.test(key)) out.y1 = v;
    }
    return Object.keys(out).length ? out : null;
  }
  return null;
}

/** One row of the annual P&L, by its leading label → an array of Numbers (oldest → newest, incl TTM). */
function plRow(section, label) {
  const re = new RegExp('<tr[^>]*>\\s*<td[^>]*>\\s*(?:<button[^>]*>)?\\s*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?<\\/tr>', 'i');
  const m = section.match(re);
  if (!m) return [];
  const tds = m[0].match(/<td[^>]*>([\s\S]*?)<\/td>/gi) || [];
  return tds.slice(1).map((c) => num(c.replace(/<\/?td[^>]*>/gi, '')));
}

/** The P&L column headers (Mar 2017 … Mar 2026, TTM). */
function plYears(section) {
  const head = (section.match(/<thead>([\s\S]*?)<\/thead>/i) || [])[1] || '';
  return (head.match(/<th[^>]*>([\s\S]*?)<\/th>/gi) || [])
    .map((c) => clean(c.replace(/<\/?th[^>]*>/gi, ''))).filter(Boolean);
}

function prosCons(html, which) {
  // The div carries a style attribute: <div class="pros" style="…">. Allow attributes after the class.
  const m = html.match(new RegExp('<div class="' + which + '"[^>]*>([\\s\\S]*?)<\\/div>', 'i'));
  if (!m) return [];
  return (m[1].match(/<li[^>]*>([\s\S]*?)<\/li>/gi) || []).map((li) => clean(li.replace(/<\/?li[^>]*>/gi, ''))).filter(Boolean);
}

/**
 * Parse a Screener company page into a structured fundamentals record. `html` is the page source,
 * `symbol` the NSE symbol we fetched it for, `basis` 'consolidated' | 'standalone'. Returns null only
 * when the page isn't a company page at all (so the caller records a failure rather than writing junk).
 */
export function parseScreenerFundamentals(html, { symbol, basis = 'consolidated', url = '' } = {}) {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  // The h1 holds a logo span, the company name text node, then edit/watch icons — none of the nested
  // elements carry text on Screener, so stripping tags yields the name cleanly.
  const name = h1 ? clean(h1[1]) : '';
  const r = topRatios(html);
  // A real company page always has the top-ratios list with a market cap. No market cap → not one.
  if (!name || !('market cap' in r)) return null;
  // Screener's own numeric id, used to fetch the P/E history chart (for the "normal" median P/E).
  const companyId = (html.match(/data-company-id="(\d+)"/i) || [])[1] || null;

  const section = (html.match(/<section[^>]*id="profit-loss"[\s\S]*?<\/section>/i) || [''])[0];
  const years = plYears(section);
  const eps = plRow(section, 'EPS in Rs');
  const annual = {
    years,
    sales: plRow(section, 'Sales'),
    operatingProfit: plRow(section, 'Operating Profit'),
    opm: plRow(section, 'OPM %'),
    netProfit: plRow(section, 'Net Profit'),
    eps,
    // D10: interest cover needs the P&L's own Interest and Profit-before-tax rows. A bank's or NBFC's
    // P&L ("Revenue / Interest / Expenses / Financing Profit") books interest as its cost of goods, so
    // interest cover means nothing there and the flag lets the flattener leave it null.
    interest: plRow(section, 'Interest'),
    profitBeforeTax: plRow(section, 'Profit before tax'),
    financier: plRow(section, 'Financing Profit').length > 0,
  };

  const ratios = {
    marketCap: num(r['market cap']),        // ₹ crore
    price: num(r['current price']),
    pe: num(r['stock p/e']),
    bookValue: num(r['book value']),
    divYield: num(r['dividend yield']),      // %
    roce: num(r['roce']),                    // %
    roe: num(r['roe']),                      // %
    faceValue: num(r['face value']),
    debtToEquity: num(r['debt to equity']),  // usually absent on the public page → null
  };
  // High / Low comes as "₹ 12,470 / 9,009" in one value — split it.
  const hl = clean(r['high / low'] || '').split('/').map((x) => num(x));
  ratios.high = hl[0] ?? null;
  ratios.low = hl[1] ?? null;

  // The BALANCE SHEET. Screener prints Equity Capital, Reserves and Borrowings on the PUBLIC page, but
  // its "Debt to equity" ratio only shows in a logged-in custom ratios box (so `r['debt to equity']` is
  // almost always null on an anonymous fetch). We therefore COMPUTE it from the balance sheet — the
  // standard definition, debt-to-equity = Borrowings ÷ net worth (Equity Capital + Reserves) — and use
  // it only when Screener did not print its own. `debtToEquitySource` says which: 'screener' (reproduced)
  // or 'derived' (ours). The balance sheet uses the same row shape as the P&L, so plRow reads it.
  const bs = (html.match(/<section[^>]*id="balance-sheet"[\s\S]*?<\/section>/i) || [''])[0];
  const balanceSheet = {
    years: plYears(bs),
    equityCapital: plRow(bs, 'Equity Capital'),
    reserves: plRow(bs, 'Reserves'),
    borrowings: plRow(bs, 'Borrowings'),
    totalLiabilities: plRow(bs, 'Total Liabilities'),
    // Investments (the balance-sheet summary row) — used to net cash-like assets off enterprise value
    // for a derived EV/EBITDA. Reproduced; a company whose page omits it gets an empty array.
    investments: plRow(bs, 'Investments'),
  };
  const lastNum = (arr) => { for (let i = (arr || []).length - 1; i >= 0; i--) { const v = arr[i]; if (typeof v === 'number' && Number.isFinite(v)) return v; } return null; };
  const eqC = lastNum(balanceSheet.equityCapital);
  const rsv = lastNum(balanceSheet.reserves);
  const bor = lastNum(balanceSheet.borrowings);
  const netWorth = (eqC != null && rsv != null) ? eqC + rsv : null;
  const deDerived = (bor != null && netWorth != null && netWorth > 0) ? Math.round((bor / netWorth) * 100) / 100 : null;
  if (ratios.debtToEquity != null) ratios.debtToEquitySource = 'screener';          // reproduced from the ribbon
  else if (deDerived != null) { ratios.debtToEquity = deDerived; ratios.debtToEquitySource = 'derived'; } // computed by us
  else ratios.debtToEquitySource = null;

  // The CASH FLOW statement. Screener prints it on the PUBLIC page under id="cash-flow" — Cash from
  // Operating / Investing / Financing Activity and Net Cash Flow, one column per financial year. Unlike
  // the P&L it has NO trailing TTM column, so its last column is the last completed year. Same row shape
  // as the P&L, so plRow/plYears read it. Used to reproduce Cash from Operating Activity, from which the
  // funnel derives cash conversion (operating cash flow ÷ net profit of the SAME year). A company whose
  // page omits the section (some financials) simply gets empty arrays — never a guessed number.
  const cf = (html.match(/<section[^>]*id="cash-flow"[\s\S]*?<\/section>/i) || [''])[0];
  const cashFlow = {
    years: plYears(cf),
    operating: plRow(cf, 'Cash from Operating Activity'),
    investing: plRow(cf, 'Cash from Investing Activity'),
    financing: plRow(cf, 'Cash from Financing Activity'),
    netCashFlow: plRow(cf, 'Net Cash Flow'),
    // Screener prints these two summary rows on the PUBLIC cash-flow section (no login): its OWN Free
    // Cash Flow (Cr) and CFO/EBITDA (%). Reproduced, never recomputed — the funnel's FCF column IS
    // Screener's figure. Same row shape as the P&L, so plRow reads them. A company whose page omits
    // the row simply gets an empty array — never a guessed number.
    freeCashFlow: plRow(cf, 'Free Cash Flow'),
    cfoEbitda: plRow(cf, 'CFO/EBITDA'),
  };

  // The RATIOS section (id="ratios") prints ROCE % per financial year — the multi-year ROCE that the
  // top ribbon carries only as a single latest value. Same row shape as the P&L, so plRow/plYears read
  // it. (Debtor/Inventory/Payable Days, Cash Conversion Cycle and Working Capital Days are also here;
  // only ROCE is read for now.) Reproduced from Screener, never recomputed.
  const rt = (html.match(/<section[^>]*id="ratios"[\s\S]*?<\/section>/i) || [''])[0];
  const ratiosAnnual = {
    years: plYears(rt),
    roce: plRow(rt, 'ROCE %'),
  };

  return {
    balanceSheet,
    cashFlow,
    symbol: String(symbol || '').toUpperCase(),
    name,
    basis,
    companyId,
    sourceUrl: url,
    ratios,
    growth: {
      sales: rangesTable(section || html, 'Compounded Sales Growth'),
      profit: rangesTable(section || html, 'Compounded Profit Growth'),
      priceCagr: rangesTable(section || html, 'Stock Price CAGR'),
      roe: rangesTable(section || html, 'Return on Equity'),
    },
    annual,
    ratiosAnnual,
    // TTM EPS is the last EPS column (the one Screener labels TTM); fall back to the newest annual.
    epsTtm: eps.length ? eps[eps.length - 1] : null,
    pros: prosCons(html, 'pros'),
    cons: prosCons(html, 'cons'),
    fetchedAt: new Date().toISOString(),
  };
}

export const _internal = { num, clean, topRatios, rangesTable, plRow, plYears };
