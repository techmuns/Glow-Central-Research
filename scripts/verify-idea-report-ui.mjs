// verify-idea-report-ui.mjs — the Framework drill's 5-Minute Idea report, rendered in a real browser.
//
// research/renderer.js has an 'idea' format (data-answer-format="idea" on the container) that turns the
// AI report's fixed shape into a one-pager: a toned verdict badge, [KPI: …] chips, "**label** — body"
// bullets as a title over its body, and each section in its own <section data-section>. This asserts:
//   1. the finished report: verdict tone and call, every section, every KPI chip, the table, and every
//      word the model wrote still on the page;
//   2. EVERY streaming prefix: no raw markup flashes ([KPI, **, VERDICT, a paragraph of pipes) and a
//      section never moves once it has appeared — the report fills in without layout jumps;
//   3. the drill's layout: like | don't like and financials | watch side by side in a wide card,
//      stacked in a narrow one;
//   4. off by default: without the format, the same text renders the plain way (Ask Research).
// Serves public/ itself; needs no network.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';

const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT || '/opt/node22/lib/node_modules/playwright'}/index.mjs`);
const root = resolve('public');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

const REPORT = `VERDICT: Watch — The company earns 42% ROCE on an asset-light model, but 46× earnings already prices in the outlet ramp.

## What we like
- **Returns that compound on little capital** — ROCE of 42.4% and ROE of 35.3% mean each new outlet needs little capital. [KPI: ROCE]
- **Scale already showing in profit** — Revenue grew from ~₹388 Cr to ~₹1,794 Cr and PAT from ₹13 Cr to ₹536 Cr. [KPI: Operating leverage]
- **42%** of sales is a plain sentence that opens with a figure, not a label.

## What we don't like
- **Margins diluted by the ramp:** EBITDA margin fell to 35.8% as pre-operating outlets carry rent. [KPI: EBITDA margin]
- **Valuation leaves little room** - At 46× earnings a missed tender would de-rate it quickly. [KPI: P/E]

## Key financials
| Metric | Value |
| --- | --- |
| Revenue (TTM) | ₹1,794 Cr |
| Net profit (TTM) | ₹536 Cr |
| P/E | 46.0× |

## What to watch
- The Delhi T3 tender outcome.
- EBITDA margin each quarter as new outlets open.
`;

const PAGE = `<!doctype html><html><head><link rel="stylesheet" href="/css/tailwind.css"><link rel="stylesheet" href="/css/theme.css"><link rel="stylesheet" href="/css/glow.css"></head><body>
<div class="fwd" style="width:1000px"><div class="fwd-report"><div class="fwd-report-out" id="wide" data-answer-format="idea"></div></div>
<div class="fwd-report" style="width:520px"><div class="fwd-report-out" id="narrow" data-answer-format="idea"></div></div></div>
<div id="plain"></div></body></html>`;

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/idea.html') { res.setHeader('content-type', 'text/html'); res.end(PAGE); return; }
  try {
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(root + sep)) throw Error('bad path');
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const pass = (m) => console.log('  PASS ', m);

let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, (r) => r.abort());
  await page.goto(`${origin}/idea.html`);

  const r = await page.evaluate(async (report) => {
    const { renderResearchAnswer } = await import('/js/research/renderer.js');
    const wide = document.getElementById('wide');
    const problems = [];
    const seen = new Map();
    for (let i = 1; i <= report.length; i += 1) {
      renderResearchAnswer(wide, report.slice(0, i), { cite: null, streaming: true });
      const text = wide.textContent;
      if (text.includes('[KPI') || text.includes('**') || /VERDICT/.test(text)) problems.push(`raw markup after ${i} chars: ${JSON.stringify(text.slice(-50))}`);
      for (const node of wide.querySelectorAll('p, li')) if (node.textContent.trim().startsWith('|')) problems.push(`table row shown as prose after ${i} chars`);
      wide.querySelectorAll(':scope > section').forEach((section, index) => {
        // Keyed by position: a section must not change its kind (and so its column) once it shows.
        const box = section.getBoundingClientRect();
        const was = seen.get(index);
        if (!was) seen.set(index, { kind: section.dataset.section, top: box.top, left: box.left, width: box.width });
        else if (was.kind !== section.dataset.section || Math.abs(was.top - box.top) > 0.5 || Math.abs(was.left - box.left) > 0.5 || Math.abs(was.width - box.width) > 0.5) problems.push(`section ${index} (${was.kind} → ${section.dataset.section}) moved after ${i} chars`);
      });
      if (problems.length > 5) break;
    }
    renderResearchAnswer(wide, report, { cite: null });
    const narrow = document.getElementById('narrow');
    renderResearchAnswer(narrow, report, { cite: null });
    const box = (root, s) => root.querySelector(`:scope > [data-section="${s}"]`).getBoundingClientRect();
    const plain = document.getElementById('plain');
    renderResearchAnswer(plain, report, { cite: null });
    const words = report.replace(/\[KPI:\s*([^\]]+)\]/g, '$1').replace('VERDICT:', '').replace(/\*/g, '').replace(/[#|—-]|:(?=\s)/g, ' ').split(/\s+/).filter(Boolean);
    const shown = wide.textContent.replace(/\s+/g, ' ');
    return {
      problems,
      verdict: wide.querySelector('.research-verdict')?.dataset.verdict,
      call: wide.querySelector('.research-verdict-badge')?.textContent,
      reason: wide.querySelector('.research-verdict-reason')?.textContent,
      sections: [...wide.querySelectorAll(':scope > section')].map((s) => s.dataset.section),
      kpis: [...wide.querySelectorAll('.research-kpi')].map((k) => k.textContent),
      titles: [...wide.querySelectorAll('.research-point-title')].map((t) => t.textContent),
      inlineBold: wide.querySelector('[data-section="like"] li:not(.research-point) strong')?.textContent,
      rows: wide.querySelectorAll('[data-section="financials"] tbody tr').length,
      missing: words.filter((w) => !shown.includes(w)),
      wideLayout: { like: box(wide, 'like'), dislike: box(wide, 'dislike'), financials: box(wide, 'financials'), watch: box(wide, 'watch') },
      narrowLayout: { like: box(narrow, 'like'), dislike: box(narrow, 'dislike') },
      plain: { verdicts: plain.querySelectorAll('.research-verdict').length, kpis: plain.querySelectorAll('.research-kpi').length, sections: plain.querySelectorAll('section').length, rawKpi: plain.textContent.includes('[KPI: ROCE]') },
    };
  }, REPORT);

  assert.equal(r.verdict, 'watch', 'the verdict is toned Watch');
  assert.equal(r.call, 'Watch', 'the badge carries the call');
  assert.match(r.reason, /^The company earns 42% ROCE/, 'the reason sits beside the badge');
  assert.deepEqual(r.sections, ['like', 'dislike', 'financials', 'watch'], 'every heading opens its section');
  assert.deepEqual(r.kpis, ['KPI ROCE', 'KPI Operating leverage', 'KPI EBITDA margin', 'KPI P/E'], 'every [KPI: …] is a chip');
  assert.deepEqual(r.titles, ['Returns that compound on little capital', 'Scale already showing in profit', 'Margins diluted by the ramp', 'Valuation leaves little room'], 'each labelled bullet has its title — em dash, colon and hyphen alike');
  assert.equal(r.inlineBold, '42%', 'a bold figure opening a sentence stays inline');
  assert.equal(r.rows, 3, 'the financials table has every row');
  assert.deepEqual(r.missing, [], 'every word the model wrote is on the page');
  pass('the finished report: verdict badge, sections, KPI chips, titles, table, every word kept');

  assert.deepEqual(r.problems, [], r.problems.join(' | '));
  pass(`every streaming prefix (${REPORT.length}) — no raw markup flash, no section ever moves`);

  const w = r.wideLayout;
  assert.ok(Math.abs(w.like.top - w.dislike.top) < 1 && w.like.left < w.dislike.left, 'like | don\'t like side by side in a wide card');
  assert.ok(Math.abs(w.financials.top - w.watch.top) < 1 && w.financials.left < w.watch.left && w.financials.top > w.like.top, 'financials | watch side by side below them');
  const n = r.narrowLayout;
  assert.ok(Math.abs(n.like.left - n.dislike.left) < 1 && n.dislike.top > n.like.top, 'a narrow card stacks the sections');
  pass('two columns in a wide card, one in a narrow card');

  assert.deepEqual(r.plain, { verdicts: 0, kpis: 0, sections: 0, rawKpi: true }, 'without the format the text renders the plain way');
  pass('off by default: Ask Research renders unchanged');

  assert.deepEqual(errors, [], `no page errors: ${errors.join(' | ')}`);
  pass('no uncaught errors');
} catch (e) {
  failed = 1;
  console.error('  FAIL  ', e.message);
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? '\nverify-idea-report-ui: FAILED' : '\nverify-idea-report-ui: OK');
process.exit(failed);
