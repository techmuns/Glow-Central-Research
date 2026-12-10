// The NSE four-level classification read from Screener pages (scripts/lib/screener-classification.mjs).
// Since December 2026 a company page prints only Broad Industry › Industry; the two sector levels are
// read from that Industry's market page breadcrumb. Fixtures are the pages' own markup, trimmed.
import assert from 'node:assert/strict';
import { parseScreenerClassification, parseScreenerMarketBreadcrumb, screenerIndustryPath, screenerTitledLevels } from './lib/screener-classification.mjs';

const indices = Array.from({ length: 60 }, (_, i) => `<li><a href="/company/${1000 + i}/" target="_blank">Some Long Index Name ${i}<i class="icon-link-ext"></i></a></li>`).join('\n');
const company = (levels) => `<section id="peers" class="card card-large"><div><h2>Peer comparison</h2>
  <ul class="dropdown-content">${indices}</ul>
  <p class="sub">${levels}</p></div></section>`;
const twoLevels = company(`<a href="/market/IN04/IN0401/IN040104/" target="_blank" title="Broad Industry">Food Products</a>
  <i class="icon-right"></i><a href="/market/IN04/IN0401/IN040104/IN040104002/" target="_blank" title="Industry">Dairy Products</a>`);
const market = `<div class="breadcrumb hidden-if-empty"><ul>
  <li><i class="icon-table"></i><a href="/market/">Industries</a></li>
  <li><i class="icon-globe"></i><a href="/market/IN04/">Fast Moving Consumer Goods</a></li>
  <li><i class="icon-chart-pie"></i><a href="/market/IN04/IN0401/">Fast Moving Consumer Goods</a></li>
  <li><i class="icon-industry"></i><a href="/market/IN04/IN0401/IN040104/">Food Products</a></li>
  <li><i class="icon-tools-1"></i> Dairy Products </li></ul></div><h1>Dairy Products Companies</h1>`;

// A page with two levels is not a four-level classification on its own…
assert.equal(parseScreenerClassification(twoLevels), null);
// …but names its Industry's market page, past a long index list (more than 6,000 characters in).
assert.ok(twoLevels.indexOf('title="Industry"') - twoLevels.indexOf('id="peers"') > 6000);
const path = screenerIndustryPath(twoLevels);
assert.equal(path, '/market/IN04/IN0401/IN040104/IN040104002/');
assert.deepEqual(screenerTitledLevels(twoLevels), { broadIndustry: 'Food Products', industry: 'Dairy Products' });
// The market page's breadcrumb supplies all four, each upper link checked against the path.
assert.deepEqual(parseScreenerMarketBreadcrumb(market, path), {
  broadSector: 'Fast Moving Consumer Goods', sector: 'Fast Moving Consumer Goods',
  broadIndustry: 'Food Products', industry: 'Dairy Products', code: 'IN040104002',
});
assert.equal(parseScreenerMarketBreadcrumb(market, '/market/IN05/IN0501/IN050101/IN050101001/'), null, 'links that are not the path\'s prefixes are refused');
assert.equal(parseScreenerMarketBreadcrumb(market.replace(/<li><i class="icon-globe">[\s\S]*?<\/li>/, ''), path), null, 'a missing level is refused');
assert.equal(parseScreenerMarketBreadcrumb(market, 'not a path'), null);
// Two different Industry links on one page are ambiguous, not a choice.
assert.equal(screenerIndustryPath(twoLevels.replace('</p>', '<a href="/market/IN05/IN0501/IN050101/IN050101001/" title="Industry">Other</a></p>')), null);
// The old four-level page still parses on its own, at any depth in the section.
const four = company(`<a href="/market/IN06/" title="Broad Sector">Healthcare</a><a href="/market/IN06/IN0601/" title="Sector">Healthcare</a>
  <a href="/market/IN06/IN0601/IN060101/" title="Broad Industry">Pharmaceuticals &amp; Biotechnology</a>
  <a href="/market/IN06/IN0601/IN060101/IN060101001/" title="Industry">Pharmaceuticals</a>`);
assert.deepEqual(parseScreenerClassification(four), {
  broadSector: 'Healthcare', sector: 'Healthcare', broadIndustry: 'Pharmaceuticals & Biotechnology', industry: 'Pharmaceuticals', code: 'IN060101001',
});
console.log('PASS screener classification: four levels from the page, or two from the page and two from its Industry market page, checked link by link');
