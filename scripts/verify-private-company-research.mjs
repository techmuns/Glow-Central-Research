#!/usr/bin/env node
// Private Market's web-researched sector, sub-sector and business model (GLOW-OWNED, 10 Dec 2026).
// The research fills a BLANK only — never a value a deal source printed — and every fill carries the page
// that states it and the page's own words. A company the research found is not a startup deal, or that no
// page describes, says so; it is never given a guessed sector. No network: the shipped file and fixtures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalSector, withCanonicalSectors } from '../public/js/data/private-sectors.js';
import { consolidateDeals, fromInc42Row, companyKey } from '../public/js/data/private-deals-shared.js';
import { withResearchedFields, validResearch, fieldBasis, FILLABLE } from '../public/js/data/private-company-research.js';

const R = JSON.parse(readFileSync('public/data/private-company-sectors.json', 'utf8'));
assert.ok(validResearch(R), 'the research file has the expected shape');
const MODEL = /^(?:B2B2C|B2B|B2C|B2G|D2C)(?:[-, ]+(?:B2B2C|B2B|B2C|B2G|D2C))*$/;
const names = Object.entries(R.companies);
assert.ok(names.length >= 250, `the research is shipped (${names.length} companies)`);
for (const [k, c] of names) {
  assert.ok(/^[a-z0-9]+$/.test(k), `${c.name}: keyed by the deal table's own company key (${k})`);
  assert.ok(c.sector && canonicalSector(c.sector) === c.sector, `${c.name}: a sector the dashboard already names (${c.sector})`);
  if (c.businessModel) assert.ok(MODEL.test(c.businessModel), `${c.name}: a business model the table reads (${c.businessModel})`);
  assert.ok(/^https?:\/\/\S+$/.test(c.url) && c.publisher, `${c.name}: carries its page`);
  assert.ok(c.quote.length >= 20 && c.quote.length <= 400, `${c.name}: carries the page's own words`);
  assert.ok(['high', 'medium'].includes(c.confidence), `${c.name}: a stated confidence`);
}
for (const [k, c] of Object.entries(R.notStartup || {})) { assert.ok(c.name && c.why, `${k}: a not-a-startup row says why`); assert.ok(!R.companies[k], `${k}: never both researched and not a startup`); }
for (const [k, c] of Object.entries(R.notFound || {})) assert.ok(c.name && c.why, `${k}: a not-found row says why`);

// ---- The fill rule, on fixtures -----------------------------------------------------------------------
const fx = {
  companies: { acme: { name: 'Acme', sector: 'Fintech', subsector: 'Payments', businessModel: 'B2B', url: 'https://acme.example/about', publisher: 'Acme', quote: 'Acme builds payment rails for banks.', confidence: 'high' },
    beta: { name: 'Beta', sector: 'AI', subsector: 'Application Layer', businessModel: 'B2C', url: 'https://beta.example', publisher: 'Beta', quote: 'Beta makes an AI tutor app for students.', confidence: 'medium' } },
  notStartup: { bank: { name: 'Bank', why: 'A headline, not a startup round.' } },
  notFound: { ghost: { name: 'Ghost', why: 'No page describes it.' } },
};
const rows = [
  { id: 1, company: 'Acme', sector: '', subsector: '', businessModel: '' },
  { id: 2, company: 'Acme', sector: 'Lendingtech', subsector: '', businessModel: 'B2C' },
  { id: 3, company: 'Beta', sector: 'Edtech', subsector: 'Test Prep', businessModel: 'B2C' },
  { id: 4, company: 'Bank', sector: '', subsector: '', businessModel: '' },
  { id: 5, company: 'Ghost', sector: 'Healthtech', subsector: '', businessModel: '' },
  { id: 6, company: 'Unknown Co', sector: '', subsector: '', businessModel: '' },
];
const out = withResearchedFields(rows, fx);
assert.equal(out[0].sector, 'Lendingtech', 'the company\'s own other deal fills first (a source\'s words)');
assert.equal(out[0].filledFields.sector, 'deal');
assert.equal(out[0].subsector, 'Payments', 'then the web research');
assert.equal(out[0].filledFields.subsector, 'web');
assert.equal(out[0].businessModel, 'B2C', 'the other deal\'s model wins over the research');
assert.equal(out[0].research.url, 'https://acme.example/about', 'a web fill carries its page');
assert.equal(out[1].sector, 'Lendingtech', 'a value a source printed is never replaced');
assert.equal(out[1].subsector, 'Payments');
assert.equal(out[2], rows[2], 'a row with nothing blank is the same object');
assert.equal(out[2].sector, 'Edtech', 'research never overrides a printed sector');
assert.equal(out[3].sector, '', 'a not-a-startup row is never given a sector');
assert.equal(out[3].notStartup.why, 'A headline, not a startup round.');
assert.equal(out[4].subsector, '', 'a not-found company keeps its blank');
assert.ok(out[4].notFound, 'and says it was looked for');
assert.equal(out[5], rows[5], 'a company nobody researched is left as it was');
assert.equal(withResearchedFields(rows, fx), out, 'memoised on the row array: a repaint returns the same rows');
assert.equal(fieldBasis(out[0], 'subsector'), 'web'); assert.equal(fieldBasis(out[1], 'sector'), 'source'); assert.equal(fieldBasis(out[5], 'sector'), '');
assert.deepEqual(FILLABLE, ['sector', 'subsector', 'businessModel']);

// ---- On the shipped captures: the research covers the deals that print no sector ----------------------
const inc = JSON.parse(readFileSync('public/data/private-market-news.json', 'utf8'));
const pd = JSON.parse(readFileSync('public/data/private-deals.json', 'utf8'));
const base = consolidateDeals([...inc.deals.map(fromInc42Row), ...pd.observations]);
const blank = (v) => !v || /^[-–—_\s]*$/.test(String(v));
const before = base.filter((r) => blank(r.sector)).length;
const after = withCanonicalSectors(withResearchedFields(base, R));
const left = after.filter((r) => blank(r.sector) && !r.notStartup && !r.notFound).length;
const web = after.filter((r) => r.filledFields?.sector === 'web' || r.filledFields?.subsector === 'web' || r.filledFields?.businessModel === 'web').length;
assert.ok(web >= 250, `rows given a field by the web research (${web})`);
assert.ok(left < before, `fewer deals with no sector (${before} → ${left})`);
for (const r of after) for (const f of FILLABLE) if (r.filledFields?.[f]) assert.ok(!blank(r[f]), `${r.company}: a filled ${f} is never blank`);
console.log(`PASS private company research: ${names.length} companies cited (page + words), fills only a blank, a deal's own words first, never a guessed sector; shipped: deals with no sector ${before} → ${left}, ${web} rows filled from the research`);
