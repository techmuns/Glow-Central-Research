// data/idea-context.js — two blocks of context for the 5-Minute Idea, computed here from figures the
// dashboard already holds. GLOW-OWNED. Pure.
//
//   rivalsBrief   — the closest listed companies in the same Screener industry, side by side. A sentence
//                   about a company means little until the reader sees who does it better.
//   priceNeeds    — how fast profit has to grow for today's price to earn a stated return at a stated
//                   exit multiple. The arithmetic is done here, not by the model, and is labelled derived.
//
// No "my"/"our" with a finance noun and no "we hold": those trip questionNeedsPortfolio() on the Worker.
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const RIVALS = 5;

/**
 * A screen row carrying the valuation Screener prints on the company's OWN page (metric-history's `current`).
 * The export the screen file comes from prints another P/E: measured on 24 Dec 2026, the two were more than
 * 10% apart for 1,581 of 3,193 companies (Glenmark 22 against 45.8), and the page's agreed with price over
 * trailing earnings. CEAT's report quoted both, 25.2x and 22.78x, as if either would do. One report, one P/E.
 */
export function pageValued(row, history) {
  const now = history?.current;
  if (!row || !fin(now?.pe) || now.pe <= 0 || !fin(now.price) || now.price <= 0) return row;
  return { ...row, pe: now.pe, cmp: now.price, marketCapCr: fin(now.marketCapCr) ? now.marketCapCr : row.marketCapCr };
}

/** The company and its closest same-industry rivals by size, as rows of the screen file, or []. */
export function rivalsOf(sym, rows = [], industryOf = () => null) {
  const t = String(sym || '').toUpperCase(), industry = industryOf(t);
  const self = rows.find((r) => String(r?.ticker || '').toUpperCase() === t);
  if (!industry || !self || !fin(self.marketCapCr) || self.marketCapCr <= 0) return [];
  const far = (r) => Math.abs(Math.log(r.marketCapCr / self.marketCapCr));
  const others = rows.filter((r) => r !== self && fin(r?.marketCapCr) && r.marketCapCr > 0 && industryOf(String(r.ticker || '').toUpperCase()) === industry)
    .sort((a, b) => far(a) - far(b)).slice(0, RIVALS);
  return others.length ? [self, ...others] : [];
}

export function rivalsBrief(sym, rows, industryOf, valued = (r) => r) {
  const list = rivalsOf(sym, rows, industryOf).map(valued);
  if (!list.length) return '';
  const show = (v, unit = '%') => (fin(v) ? `${v}${unit}` : 'not available');
  return [`RIVALS (Screener, same listed industry: ${industryOf(String(sym).toUpperCase())}; the closest by size, not every competitor — private and foreign rivals are not here). Cite as [Dashboard: Screener]:`,
    ...list.map((r, i) => `- ${r.name}${i ? '' : ' (this company)'}: market cap ₹${Math.round(r.marketCapCr)} cr; operating margin ${show(r.opmPct)}; ROCE ${show(r.roce)}; P/E ${show(r.pe, 'x')}`)].join('\n');
}

/** Profit growth a year needed over `years` for `ret`% a year at an exit P/E, ignoring dividends and new shares. */
export const growthNeeded = (pe, exitPe, ret, years = 5) => (((1 + ret / 100) * ((pe / exitPe) ** (1 / years))) - 1) * 100;

/** The newest dated price of `[{ price, at, source }]`, or null; an undated one is never called today's. */
export const newestPrice = (list) => (list || []).filter((q) => fin(q?.price) && q.price > 0 && fin(Date.parse(q.at))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] || null;
const istDay = (at) => new Date(at).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });

/**
 * `pe` and `price` are the screen file's, read together on one day; `quotes` are the prices this dashboard
 * holds elsewhere. Ajax's screen price was ₹652 while the market was at ₹749, three days after a deal: every
 * sentence about today's price, and the P/E itself, has to use the newer one. A gap no few days explain is a
 * split or a bonus not yet in one of the two, so then neither is called today's price.
 */
export function priceNeeds({ pe: savedPe, price = null, quotes = [] } = {}) {
  const now = newestPrice(quotes), saved = fin(price) && price > 0 ? price : null;
  const ratio = now && saved ? now.price / saved : 1, split = ratio > 1.7 || ratio < 0.6;
  if (split) return 'SHARE PRICE: two prices in the data are too far apart to be the same share (a split or bonus is likely). Say nothing about today\'s price, a target\'s upside or the P/E.';
  const shown = now ? Math.round(now.price * 100) / 100 : saved, moved = now && saved && Math.abs(ratio - 1) >= 0.01;
  const pe = fin(savedPe) && moved ? Math.round(savedPe * ratio * 10) / 10 : savedPe;
  const today = shown ? `SHARE PRICE TODAY: ₹${shown} [Dashboard: ${now ? `${now.source}], ${istDay(now.at)}` : 'Screener]'}.${moved ? ` Screener's page was saved at ₹${saved}, so use this price, and ${fin(pe) ? `a P/E of ${pe}x (derived)` : 'no P/E'}, wherever the note speaks of today; its market cap is as of that older price.` : ''} A broker's target or upside belongs to the day of its note: compare a printed target with this price, and never repeat an old upside as today's.` : '';
  if (!fin(pe) || pe <= 0 || pe > 200) return today;
  const exits = [...new Set([1, 0.75, 0.5].map((k) => Math.round(pe * k)))].filter((x) => x >= 5);
  const line = (ret) => `for ${ret}% a year: ${exits.map((x, i) => `${Math.round(growthNeeded(pe, x, ret))}% a year if the P/E ${i ? 'has FALLEN to' : 'is still about'} ${x}x by then`).join('; ')}`;
  return `${today ? `${today}\n` : ''}WHAT TODAY'S PRICE NEEDS (derived here by arithmetic from the P/E of ${pe}x; not a forecast; ignores dividends and new shares). Profit growth needed every year for five years — ${line(12)}. ${line(15).replace(/^f/, 'F')}. Use at most one of these, in the Valuation section, say "derived", and always name the return it buys: "to earn a buyer 12% a year". Never write that it is what "holds", "keeps" or "justifies" today's price: that needs less. A lower P/E later needs FASTER profit growth, never slower. When you set the growth beside a broker's forecast, check which number is higher before you write "above" or "below".`;
}
