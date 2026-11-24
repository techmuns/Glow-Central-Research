// verify-screener-fundamentals.mjs — the Screener company-page parser, with focus on the DERIVED
// debt-to-equity (A8). Offline, no network: it feeds the parser hand-built HTML shaped like Screener's
// real page, so the balance-sheet computation is exercised deterministically.
import assert from 'node:assert/strict';
import { parseScreenerFundamentals } from './lib/screener-fundamentals.mjs';

let pass = 0, fail = 0;
const ok = (n, f) => { try { f(); pass++; console.log('  PASS ', n); } catch (e) { fail++; console.error('  FAIL ', n, '\n   ', e.message); } };

// A minimal page shaped like Screener's: the top-ratios list (NO "Debt to equity" — the anonymous
// default), a profit-loss section, and a balance-sheet section with Equity Capital / Reserves /
// Borrowings. `extraRatio` lets a test add a ribbon "Debt to equity" to prove it is preferred.
const page = ({ eq = 15, res = 1021, bor = 74, withRibbonDe = null, balance = true } = {}) => `
<h1>Test Company Ltd</h1>
<ul id="top-ratios">
  <li><span class="name">Market Cap</span><span class="value">₹ 1,234 Cr.</span></li>
  <li><span class="name">Current Price</span><span class="value">₹ 500</span></li>
  <li><span class="name">Stock P/E</span><span class="value">22.8</span></li>
  <li><span class="name">ROCE</span><span class="value">20.5 %</span></li>
  <li><span class="name">ROE</span><span class="value">18.2 %</span></li>
  ${withRibbonDe != null ? `<li><span class="name">Debt to equity</span><span class="value">${withRibbonDe}</span></li>` : ''}
</ul>
<section id="profit-loss">
  <table><thead><tr><th></th><th>Mar 2024</th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
  <tbody>
    <tr><td class="text">Sales</td><td>868</td><td>1244</td><td>1852</td></tr>
    <tr><td class="text">Net Profit</td><td>64</td><td>120</td><td>180</td></tr>
    <tr><td class="text">EPS in Rs</td><td>4.2</td><td>8.0</td><td>12.0</td></tr>
  </tbody></table>
</section>
${balance ? `<section id="balance-sheet">
  <table><thead><tr><th></th><th>Mar 2024</th><th>Mar 2025</th><th>Mar 2026</th></tr></thead>
  <tbody>
    <tr><td class="text">Equity Capital</td><td>14</td><td>15</td><td>${eq}</td></tr>
    <tr><td class="text">Reserves</td><td>336</td><td>929</td><td>${res}</td></tr>
    <tr><td class="text"><button class="button-plain">Borrowings</button></td><td>146</td><td>52</td><td>${bor}</td></tr>
    <tr><td class="text">Total Liabilities</td><td>866</td><td>1505</td><td>1821</td></tr>
  </tbody></table>
</section>` : ''}`;

ok('derives debt-to-equity = Borrowings / (Equity Capital + Reserves) when the page has no ratio', () => {
  const f = parseScreenerFundamentals(page({ eq: 15, res: 1021, bor: 74 }), { symbol: 'TEST' });
  assert.equal(f.ratios.debtToEquity, 0.07, 'Borrowings 74 / (15 + 1021) = 0.0714 → 0.07');
  assert.equal(f.ratios.debtToEquitySource, 'derived');
  assert.equal(f.balanceSheet.borrowings.at(-1), 74);
  assert.equal(f.balanceSheet.equityCapital.at(-1), 15);
});

ok('a high-debt company derives a D/E above 1', () => {
  const f = parseScreenerFundamentals(page({ eq: 89, res: 18174, bor: 27638 }), { symbol: 'TEST' });
  assert.equal(f.ratios.debtToEquity, 1.51, '27638 / (89 + 18174) = 1.513 → 1.51');
  assert.equal(f.ratios.debtToEquitySource, 'derived');
});

ok("Screener's own ribbon figure is PREFERRED and labelled 'screener', never overwritten", () => {
  const f = parseScreenerFundamentals(page({ eq: 15, res: 1021, bor: 74, withRibbonDe: '0.25' }), { symbol: 'TEST' });
  assert.equal(f.ratios.debtToEquity, 0.25, 'the printed ratio wins over the computed one');
  assert.equal(f.ratios.debtToEquitySource, 'screener');
});

ok('no balance sheet → debt-to-equity stays null (never a guessed 0)', () => {
  const f = parseScreenerFundamentals(page({ balance: false }), { symbol: 'TEST' });
  assert.equal(f.ratios.debtToEquity, null);
  assert.equal(f.ratios.debtToEquitySource, null);
});

ok('zero net worth is refused rather than dividing by zero', () => {
  const f = parseScreenerFundamentals(page({ eq: 0, res: 0, bor: 50 }), { symbol: 'TEST' });
  assert.equal(f.ratios.debtToEquity, null, 'net worth 0 → no derived ratio');
});

console.log(`\nverify-screener-fundamentals: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
