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

export function rivalsBrief(sym, rows, industryOf) {
  const list = rivalsOf(sym, rows, industryOf);
  if (!list.length) return '';
  const show = (v, unit = '%') => (fin(v) ? `${v}${unit}` : 'not available');
  return [`RIVALS (Screener, same listed industry: ${industryOf(String(sym).toUpperCase())}; the closest by size, not every competitor — private and foreign rivals are not here). Cite as [Dashboard: Screener]:`,
    ...list.map((r, i) => `- ${r.name}${i ? '' : ' (this company)'}: market cap ₹${Math.round(r.marketCapCr)} cr; operating margin ${show(r.opmPct)}; ROCE ${show(r.roce)}; P/E ${show(r.pe, 'x')}`)].join('\n');
}

/** Profit growth a year needed over `years` for `ret`% a year at an exit P/E, ignoring dividends and new shares. */
export const growthNeeded = (pe, exitPe, ret, years = 5) => (((1 + ret / 100) * ((pe / exitPe) ** (1 / years))) - 1) * 100;

export function priceNeeds({ pe, price = null } = {}) {
  const today = fin(price) && price > 0 ? `SHARE PRICE IN THE DATA: ₹${price} [Dashboard: Screener]. A broker's target or upside belongs to the day of its note: compare a printed target with this price, and never repeat an old upside as today's.` : '';
  if (!fin(pe) || pe <= 0 || pe > 200) return today;
  const exits = [...new Set([1, 0.75, 0.5].map((k) => Math.round(pe * k)))].filter((x) => x >= 5);
  const line = (ret) => `for ${ret}% a year: ${exits.map((x) => `${Math.round(growthNeeded(pe, x, ret))}% a year if the P/E is ${x}x then`).join('; ')}`;
  return `${today ? `${today}\n` : ''}WHAT TODAY'S PRICE NEEDS (derived here by arithmetic from the P/E of ${pe}x; not a forecast; ignores dividends and new shares). Profit growth needed every year for five years — ${line(12)}. ${line(15).replace(/^f/, 'F')}. Use at most one of these, in the Valuation section, and say "derived".`;
}
