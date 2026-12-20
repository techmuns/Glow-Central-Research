#!/usr/bin/env node
// WHICH PARTS OF VERIFY A PULL REQUEST NEEDS — and the runner for a narrow one.
//
// The techmuns org shares 20 concurrent Actions jobs across every repository, and the full Verify
// suite was 11 jobs and ~145 job-minutes. With several agent branches re-pushing at once, runs were
// queueing 20–35 minutes per job (26 November 2026). Most pull requests touch one corner of the
// dashboard, so most of that suite was checking code nobody changed.
//
// So a pull request is classified from its changed files:
//
//   FULL    — any change to shared infrastructure (FULL_PATHS), any file outside every lane below,
//             any deleted code file, any lane module imported from outside its lane, and every
//             push / workflow_dispatch run. The full suite runs exactly as it always has.
//   NARROW  — every changed file is inside a LANE. The full jobs are skipped and one `selected` job
//             runs the lane's steps: the SAME commands, read from those steps in verify.yml at run
//             time, so a lane can never drift from what the full suite runs.
//
//   HEAVY   — on any pull request, the expensive checks (HEAVY below: the portfolio-research
//             shards, the alert pool, the team brief, General/All Alerts and the research-harness
//             browser steps) run only when a changed file reaches what they load: their scripts'
//             static closure, including module paths named in string literals, plus the page they
//             boot. Data, fixtures, `.github/`, deleted modules and anything else this file cannot
//             follow always run them. Push and workflow_dispatch run all of them.
//
// Fail-safe in every direction: an error here, a missing output, an unexpected checkout or a
// verify.yml this file cannot read all mean FULL. A change to this file is a `.github/` change, so
// it always runs the full suite too. To force the full suite on a branch:
//   gh workflow run verify.yml --ref <branch>
//
// Usage:
//   node .github/verify-scope.mjs classify [--base <ref> --head <ref>] [--event <name>]
//   node .github/verify-scope.mjs run [--dry-run]   (VERIFY_LANES="framework theme")
//   node .github/verify-scope.mjs self-test
//
// To add a lane: list its files and the steps (by exact name) that cover them. `checkConfig` then
// refuses a lane whose own verify scripts are not in its steps, and `classify` refuses a lane
// module that something outside the lane imports — both fall back to FULL, never to fewer checks.
import { readFileSync, readdirSync, existsSync, appendFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const WORKFLOW = '.github/workflows/verify.yml';

// Shared infrastructure: a change here can reach every tab, the Worker or every script.
export const FULL_PATHS = [
  '.github/**',
  'public/js/core/**',
  'public/js/app.js',
  'public/index.html',
  'public/sw.js', // except a pull request that only advances a release-key line (swKeyOnly)
  'public/css/tailwind.css',
  'tailwind.config.cjs',
  'scripts/tailwind-input.css',
  'worker/**',
  'scripts/lib/**',
  'wrangler.jsonc',
];

// The tab registry imports every tab lazily, and is the one importer outside a lane that a lane's
// tab module may have: the lane's own browser steps mount the tab through it.
const LANE_BOUNDARIES = new Set(['public/js/tabs/registry.js']);

export const LANES = {
  framework: {
    about: 'the Framework tab, the funnel, the 5-Minute Idea and AI Insights',
    files: [
      'public/js/ui/framework-*.js',
      'public/js/data/framework-*.js',
      'public/js/data/funnel*.js',
      'public/js/data/insights-decision.js',
      'public/js/data/ai-insights-*.js',
      'public/js/data/dcf.js',
      'public/js/tabs/funnel.js',
      'public/js/tabs/framework.js',
      'public/js/tabs/framework-views.js',
      'public/js/tabs/ai-insights.js',
      'scripts/verify-framework*.mjs',
      'scripts/verify-funnel*.mjs',
      'scripts/verify-answer-framework.mjs',
      'scripts/verify-insights-decision.mjs',
      'scripts/verify-ai-insights-decision-ui.mjs',
      'scripts/verify-screener-universe.mjs',
      'scripts/verify-screener-fundamentals.mjs',
      'scripts/answer-framework.mjs',
      'scripts/build-framework.mjs',
      'scripts/build-funnel-fundamentals.mjs',
      'scripts/scrape-funnel-universe.mjs',
      'scripts/scrape-screener-universe.mjs',
      'scripts/fixtures/five-minute-idea/**',
      'scripts/fixtures/framework.xlsx',
      'scripts/fixtures/funnel-universe-*.json',
    ],
    steps: {
      // The Framework node contracts share this step with the Glow isolation checks, including
      // verify-glow-parity.mjs, which scans every source file for foreign hosts and credentials.
      contracts: [
        'Verify Glow statement isolation and unchanged research sheet contracts',
        'Syntax-check JavaScript',
        // The shared 5-Minute Idea: store, route, GitHub archive and the reader, offline.
        'Verify the shared 5-Minute Idea store, its GitHub archive and the reader (offline)',
      ],
      // Framework is the landing tab, so the navigation, lazy-tab and first-paint checks run too.
      'browser-tests': [
        'Verify instant repeat visits and interaction cache boundaries',
        'Verify deferred tab interfaces and delayed navigation without user data',
        'Verify shared early startup reads, active-reader polling and boot recovery',
        'Verify the shared peer map and the one-pager peers editor across two devices',
        'Verify a 5-Minute Idea generated once is read free on every other device',
      ],
    },
  },
  theme: {
    about: 'the shared stylesheets: appearance across every surface, and the Framework views',
    files: ['public/css/theme.css', 'public/css/glow.css'],
    steps: {
      'browser-tests': [
        'Verify light and dark appearance across dashboard surfaces',
        'Verify instant repeat visits and interaction cache boundaries',
      ],
    },
  },
  'portfolio-research': {
    about: 'the saved-portfolio research check itself',
    files: ['scripts/verify-research-portfolio.mjs'],
    jobs: ['portfolio-research-shard'],
  },
  docs: {
    about: 'documentation no Verify script reads',
    files: ['*.md', 'docs/**/*.md'],
  },
};

// THE EXPENSIVE CHECKS, gated even when the rest of the suite runs: on a pull request each runs
// only when a changed file can reach it (`affects`). Push to main and workflow_dispatch skip none.
// Measured 26 Nov 2026 (runs 45772362332, 45762671963): together ~55 of ~124 test-minutes per run.
//   browser: the step runs in a browser. app: it boots the whole dashboard from / (index.html,
//   app.js, the service worker, the landing tab and the tabs its script routes to).
export const HEAVY = {
  'alert-pool': { job: 'contracts-heavy', step: 'Verify the precomputed alert pool is exact and stands aside honestly' },
  newsletter: { job: 'contracts-heavy', step: 'Verify the team brief — contract, store, fixture-built editions and the sending alarm' },
  'general-alerts': { job: 'contracts-heavy', step: 'Verify complete General Alerts pool and scope isolation' },
  'all-alerts-ui': { job: 'browser-tests', step: 'Verify All Alerts time horizons, source controls and portfolio calendar isolation', browser: true, app: true, tabs: ['daily-alerts', 'ai-alerts'] },
  'alert-pool-ui': { job: 'browser-tests', step: 'Verify the precomputed alert pool paints the live rows and cards without the captures', browser: true, app: true, tabs: ['daily-alerts', 'ai-alerts'] },
  // These and the portfolio shards load only the research estate on a blank page
  // (scripts/lib/research-local-browser.mjs), never the app shell.
  'research-social': { job: 'browser-tests', step: 'Verify Telegram and public chatter portfolio evidence', browser: true },
  'research-peers': { job: 'browser-tests', step: 'Verify Sterlite peer questions against the whole saved dashboard', browser: true },
  portfolio: { job: 'portfolio-research-shard', browser: true },
};
const APP_BOOT = ['public/index.html', 'public/js/app.js', 'public/sw.js'];

const JOB_ORDER = ['contracts', 'browser-tests'];
const BROWSER_INSTALL = 'Install pinned browser test runtime';

// ── globs ─────────────────────────────────────────────────────────────────────────────────────
const globCache = new Map();
export function globToRegExp(glob) {
  if (!globCache.has(glob)) {
    const body = glob.split(/(\*\*\/|\*\*|\*)/).map(t =>
      t === '**/' ? '(?:.*/)?' : t === '**' ? '.*' : t === '*' ? '[^/]*' : t.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('');
    globCache.set(glob, new RegExp(`^${body}$`));
  }
  return globCache.get(glob);
}
const matchesAny = (path, globs) => globs.some(g => globToRegExp(g).test(path));
export const lanesOf = path => Object.keys(LANES).filter(id => matchesAny(path, LANES[id].files));

// ── verify.yml, read as the regular file it is ────────────────────────────────────────────────
// Jobs at two spaces, steps at six ("      - name:"), step keys at eight, env entries at ten and a
// `run: |` block's lines below that. Anything else in the file is irrelevant here.
export function parseWorkflow(text) {
  const jobs = {};
  let inJobs = false, job = null, step = null, key = null, block = null;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const indent = line.length - line.trimStart().length;
    if (block) {
      if (line.trim() === '' || indent > 8) {
        if (block.indent == null && line.trim()) block.indent = indent;
        block.lines.push(line.trim() === '' ? '' : line.slice(block.indent ?? indent));
        continue;
      }
      step.run = block.lines.join('\n').replace(/\n+$/, '');
      block = null;
    }
    if (/^\s*#/.test(line) || line.trim() === '') continue;
    if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
    if (!inJobs) continue;
    let m;
    if ((m = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line))) { job = jobs[m[1]] = { id: m[1], steps: [] }; step = null; continue; }
    if (!job) continue;
    if (indent === 4) { step = null; continue; }
    if ((m = /^ {6}- ([A-Za-z_-]+):\s*(.*)$/.exec(line))) {
      step = { line: i + 1, env: {} };
      job.steps.push(step);
      key = m[1];
      step[key] = unquote(m[2]);
      continue;
    }
    if (!step) continue;
    if ((m = /^ {8}([A-Za-z_-]+):\s*(.*)$/.exec(line))) {
      key = m[1];
      if (key === 'run' && /^[|>]-?$/.test(m[2])) block = { indent: null, lines: [] };
      else if (key !== 'env' && key !== 'with') step[key] = unquote(m[2]);
      continue;
    }
    if (key === 'env' && (m = /^ {10}([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line))) step.env[m[1]] = unquote(m[2]);
  }
  if (block) step.run = block.lines.join('\n').replace(/\n+$/, '');
  return jobs;
}
function unquote(value) {
  const v = value.trim();
  return /^(['"]).*\1$/.test(v) ? v.slice(1, -1) : v;
}
const scriptsIn = text => [...new Set(String(text || '').match(/scripts\/[\w./-]+\.(?:mjs|py)/g) || [])];

// ── the import graph of every module the dashboard, the Worker and the scripts load ────────────
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(path, out); }
    else if (/\.m?js$/.test(entry.name)) out.push(path);
  }
  return out;
}
const SPECIFIER = /(?:import|export)\s+(?:[^'";]*?\s+from\s*)?['"]([^'"]+)['"]|import\s*\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;
// Any literal naming a module file: a Worker URL, a spawned script, a page.evaluate import.
const PATH_LITERAL = /['"`]((?:\.{1,2}\/|\/js\/|scripts\/|public\/|worker\/)[\w./@-]*?\.m?js)(?=['"`?#])/g;
export function importGraph(root = ROOT) {
  // imports/importers: module import edges (what the lanes' importer check walks).
  // uses: those plus every literal module path (what a heavy step's closure walks).
  // staticImports: static `import … from` edges only, for the tab registry's lazy tabs.
  const imports = new Map(), importers = new Map(), uses = new Map(), staticImports = new Map();
  const at = (file, spec) => {
    const target = spec.startsWith('.') ? resolve(dirname(file), spec)
      : spec.startsWith('/js/') ? join(root, 'public', spec)
        : /^(scripts|public|worker)\//.test(spec) ? join(root, spec) : null;
    return target && existsSync(target) ? relative(root, target) : null;
  };
  const files = ['public/js', 'worker', 'scripts'].flatMap(d => walk(join(root, d)));
  if (existsSync(join(root, 'public/sw.js'))) files.push(join(root, 'public/sw.js'));
  for (const file of files) {
    const from = relative(root, file);
    const deps = new Set(), statics = new Set();
    const source = readFileSync(file, 'utf8');
    for (const m of source.matchAll(SPECIFIER)) {
      const spec = m[1] || m[2];
      if (!spec.startsWith('.') && !spec.startsWith('/js/')) continue;
      const target = at(file, spec);
      if (target) { deps.add(target); if (m[1]) statics.add(target); }
    }
    const used = new Set(deps);
    for (const m of source.matchAll(PATH_LITERAL)) { const target = at(file, m[1]); if (target && target !== from) used.add(target); }
    imports.set(from, deps);
    staticImports.set(from, statics);
    uses.set(from, used);
    for (const dep of deps) {
      if (!importers.has(dep)) importers.set(dep, new Set());
      importers.get(dep).add(from);
    }
  }
  return { imports, importers, uses, staticImports };
}

// Everything `entries` can load. A browser page reaches the tab registry's tabs only by opening
// them, so from the registry only its static imports are followed; the opened tabs are entries.
export function closure(entries, graph, { browser = false } = {}) {
  const seen = new Set(), queue = [...entries];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const next = browser && LANE_BOUNDARIES.has(file) ? graph.staticImports.get(file) : graph.uses.get(file);
    for (const dep of next || []) queue.push(dep);
  }
  return seen;
}

// The first importer of `file` that its lanes do not cover, or null. Shared script helpers
// (scripts/lib) are walked through: what matters is who uses them.
export function importerOutside(file, lanes, graph) {
  const globs = lanes.flatMap(id => LANES[id].files);
  const seen = new Set([file]), queue = [file];
  while (queue.length) {
    const current = queue.shift();
    for (const importer of graph.importers.get(current) || []) {
      if (seen.has(importer)) continue;
      seen.add(importer);
      if (LANE_BOUNDARIES.has(importer)) continue;
      if (matchesAny(importer, globs) || importer.startsWith('scripts/lib/')) { queue.push(importer); continue; }
      return { importer, via: current };
    }
  }
  return null;
}

// ── the expensive checks: what each can load, and whether a change reaches it ─────────────────
function landingTab() {
  const router = readFileSync(join(ROOT, 'public/js/core/router.js'), 'utf8');
  return /DEFAULT_ROUTE\s*=\s*\{[^}]*tab:\s*'([\w-]+)'/.exec(router)?.[1] || null;
}
export function heavyInputs(jobs, graph) {
  const out = {};
  for (const [id, item] of Object.entries(HEAVY)) {
    const steps = item.step ? jobs[item.job]?.steps.filter(s => s.name === item.step) || [] : jobs[item.job]?.steps || [];
    const scripts = steps.flatMap(s => scriptsIn(s.run));
    const entries = [...scripts];
    if (item.app) {
      entries.push(...APP_BOOT);
      const tabs = new Set([landingTab(), ...(item.tabs || [])]);
      for (const script of scripts) {
        const text = existsSync(join(ROOT, script)) ? readFileSync(join(ROOT, script), 'utf8') : '';
        for (const m of text.matchAll(/#\/research\/([\w-]+)/g)) tabs.add(m[1]);
      }
      for (const tab of tabs) if (tab && existsSync(join(ROOT, `public/js/tabs/${tab}.js`))) entries.push(`public/js/tabs/${tab}.js`);
    }
    const files = closure(entries, graph, { browser: !!item.browser });
    out[id] = { ...item, id, steps, scripts, files, texts: null };
  }
  return out;
}
// Why `change` can affect the check, or null when it cannot.
function affects(info, { status, path }) {
  if (path.startsWith('.github/')) return 'the CI definition changed';
  if (/\.m?js$/.test(path)) {
    if (status === 'D') return `${path} is deleted`;
    return info.files.has(path) ? `${path} is in what it loads` : null;
  }
  if (path.startsWith('public/data/') || path.startsWith('scripts/fixtures/')) return `${path} is data a check can read`;
  if (matchesAny(path, LANES.docs.files)) return null; // checkConfig: no Verify script reads these
  if (/\.(css|html)$/.test(path)) {
    if (info.app) return `${path} is part of the page it boots`;
    info.texts ??= [...info.files].filter(f => existsSync(join(ROOT, f))).map(f => readFileSync(join(ROOT, f), 'utf8'));
    const base = path.split('/').pop();
    return info.texts.some(t => t.includes(base)) ? `${path} is read by what it loads` : null;
  }
  return `${path} is an input this check cannot rule out`;
}
// { skip: heavy step ids nothing reaches, portfolio: whether the shards run, why: id -> reason }.
export function heavyPlan({ event, changes, swDiff = '', inputs }) {
  const why = {};
  if (event !== 'pull_request' || !changes?.length) {
    for (const id of Object.keys(inputs)) why[id] = `${event || 'this'} event runs every check`;
    return { skip: [], portfolio: true, why };
  }
  const relevant = changes.filter(c => !(c.path === 'public/sw.js' && c.status !== 'D' && swKeyOnly(swDiff)));
  for (const [id, info] of Object.entries(inputs)) {
    for (const change of relevant) { const reason = affects(info, change); if (reason) { why[id] = reason; break; } }
  }
  const skip = Object.keys(inputs).filter(id => id !== 'portfolio' && !why[id]);
  return { skip, portfolio: !!why.portfolio, why };
}

// ── public/sw.js: a release-key line is a cache name, not code ─────────────────────────────────
// Lane pull requests advance one of these template-literal key lines on every UI change. A diff
// that only swaps such lines (same function, same interpolation, a longer marker) cannot change
// what any test observes beyond the cache name; anything else in sw.js is FULL.
const KEY_LINE = /^(\s*(?:return\s+|const\s+[A-Z_]+\s*=\s*)`(?:\$\{[A-Za-z_]\w*(?:\(\))?\})+)[-A-Za-z0-9_.]*`;\s*$/;
export function swKeyOnly(diff) {
  const removed = [], added = [];
  for (const line of String(diff).split('\n')) {
    if (/^(---|\+\+\+|@@|diff |index )/.test(line)) continue;
    if (line.startsWith('-')) removed.push(line.slice(1));
    else if (line.startsWith('+')) added.push(line.slice(1));
  }
  if (!removed.length || removed.length !== added.length) return false;
  const heads = lines => lines.map(l => KEY_LINE.exec(l)?.[1] ?? null);
  const [before, after] = [heads(removed), heads(added)];
  if (before.includes(null) || after.includes(null)) return false;
  return before.sort().join('\n') === after.sort().join('\n');
}

// ── consistency of this file with verify.yml ───────────────────────────────────────────────────
export function checkConfig(jobs, graph) {
  const problems = [];
  for (const id of [...JOB_ORDER, 'portfolio-research-shard']) if (!jobs[id]?.steps?.length) problems.push(`${WORKFLOW} has no "${id}" job steps`);
  if (problems.length) return problems;
  const named = (jobId, name) => jobs[jobId].steps.filter(s => s.name === name);
  if (named('browser-tests', BROWSER_INSTALL).length !== 1) problems.push(`browser-tests has no single "${BROWSER_INSTALL}" step`);
  for (const [lane, def] of Object.entries(LANES)) {
    const covered = new Set();
    for (const [jobId, names] of Object.entries(def.steps || {})) {
      if (!jobs[jobId]) { problems.push(`lane ${lane}: no job "${jobId}"`); continue; }
      for (const name of names) {
        const found = named(jobId, name);
        if (found.length !== 1) problems.push(`lane ${lane}: ${found.length} steps named "${name}" in ${jobId} (expected exactly 1)`);
        for (const s of found) {
          if (!s.run) problems.push(`lane ${lane}: step "${name}" has no run command`);
          for (const v of [s.run, ...Object.values(s.env)]) {
            const expr = String(v || '').replace(/\$\{\{\s*runner\.temp\s*\}\}/g, '');
            if (expr.includes('${{')) problems.push(`lane ${lane}: step "${name}" uses an expression the selected job cannot evaluate`);
          }
          scriptsIn(s.run).forEach(p => covered.add(p));
        }
      }
    }
    for (const jobId of def.jobs || []) {
      if (!jobs[jobId]) problems.push(`lane ${lane}: no job "${jobId}"`);
      else jobs[jobId].steps.forEach(s => scriptsIn(s.run).forEach(p => covered.add(p)));
    }
    // A lane's own verify scripts must be in its steps, or changing one would test nothing.
    for (const job of Object.values(jobs)) for (const s of job.steps) for (const script of scriptsIn(s.run)) {
      if (matchesAny(script, def.files) && !covered.has(script)) problems.push(`lane ${lane}: ${script} runs in "${s.name}" (${job.id}), which is not one of the lane's steps`);
    }
  }
  // Each expensive check names one real step, gated in verify.yml by its own id, outside every lane.
  const laneSteps = new Set(Object.values(LANES).flatMap(def => Object.values(def.steps || {}).flat()));
  for (const [id, item] of Object.entries(HEAVY)) {
    if (!jobs[item.job]) { problems.push(`heavy ${id}: no job "${item.job}"`); continue; }
    if (!item.step) continue;
    const found = named(item.job, item.step);
    if (found.length !== 1) { problems.push(`heavy ${id}: ${found.length} steps named "${item.step}" in ${item.job} (expected exactly 1)`); continue; }
    if (!String(found[0].if || '').includes(`!contains(env.SKIP, ' ${id} ')`)) problems.push(`heavy ${id}: step "${item.step}" must carry if: … !contains(env.SKIP, ' ${id} ')`);
    if (!scriptsIn(found[0].run).length) problems.push(`heavy ${id}: step "${item.step}" runs no script this file can follow`);
    if (laneSteps.has(item.step)) problems.push(`heavy ${id}: "${item.step}" is also a lane step`);
  }
  for (const job of Object.values(jobs)) for (const s of job.steps) {
    for (const m of String(s.if || '').matchAll(/contains\(env\.SKIP, ' ([\w-]+) '\)/g)) if (!HEAVY[m[1]]) problems.push(`"${s.name}" is gated by unknown check "${m[1]}"`);
  }
  const landing = landingTab();
  if (!landing || !existsSync(join(ROOT, `public/js/tabs/${landing}.js`))) problems.push(`cannot find the landing tab from DEFAULT_ROUTE in public/js/core/router.js (got ${landing})`);
  // A docs-only pull request runs no tests, so no Verify script (or what it imports) may read a doc.
  const closure = new Set(), queue = Object.values(jobs).flatMap(j => j.steps.flatMap(s => scriptsIn(s.run)));
  while (queue.length) {
    const file = queue.pop();
    if (closure.has(file)) continue;
    closure.add(file);
    for (const dep of graph.imports.get(file) || []) queue.push(dep);
  }
  const docs = new Set(listDocs().map(p => p.split('/').pop()));
  for (const file of closure) {
    if (!existsSync(join(ROOT, file))) continue;
    for (const m of stripComments(readFileSync(join(ROOT, file), 'utf8')).matchAll(/['"`]([^'"`\n]*\.md)['"`]/g)) {
      const base = m[1].split('/').pop();
      if (docs.has(base) && mayReadDoc(m[1])) problems.push(`${file} reads ${m[1]}, so the docs lane cannot skip it — remove "${base}" from the docs lane`);
    }
  }
  return problems;
}
// Whether a quoted `.md` path could be a docs-lane file. A bare name ("README.md", "CLAUDE.md")
// could be read from anywhere, so it always counts. A path naming its folder counts only when
// the docs lane holds that path (after leading ./ and ../): "munshot-launcher/README.md" is not
// a doc, and a change to it already runs the full suite. A path built at run time (`${…}`) and a
// fixture are decided as before: the first always counts, the second never does.
export function mayReadDoc(ref) {
  if (ref.includes('fixtures/')) return false;
  if (!ref.includes('/') || ref.includes('$')) return true;
  return matchesAny(ref.replace(/^(?:\.{1,2}\/)+/, ''), LANES.docs.files);
}
// Comments name CLAUDE.md all the time; only code that could read one matters. Strings are kept
// whole so a URL's "//" is not taken for a comment.
function stripComments(source) {
  let out = '', quote = null;
  for (let i = 0; i < source.length; i++) {
    const c = source[i], next = source[i + 1];
    if (quote) {
      out += c;
      if (c === '\\') { out += next ?? ''; i++; } else if (c === quote) quote = null;
    } else if (c === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      out += '\n';
    } else if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 1;
    } else {
      if (c === '"' || c === "'" || c === '`') quote = c;
      out += c;
    }
  }
  return out;
}
function listDocs() {
  const out = readdirSync(ROOT).filter(n => n.endsWith('.md'));
  const docsDir = join(ROOT, 'docs');
  const rec = d => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) rec(p); else if (e.name.endsWith('.md')) out.push(relative(ROOT, p)); } };
  if (existsSync(docsDir)) rec(docsDir);
  return out;
}

// ── the decision ───────────────────────────────────────────────────────────────────────────────
// changes: [{ status: 'A'|'M'|'D'|..., path }]. Returns { mode, lanes, reasons, files }.
export function classify({ event, changes, swDiff = '', graph }) {
  const full = reason => ({ mode: 'full', lanes: [], reasons: [reason], files: changes || [] });
  if (event !== 'pull_request') return full(`${event || 'this'} event always runs the full suite`);
  if (!changes?.length) return full('no changed files could be read');
  const lanes = new Set(), reasons = [], files = [];
  for (const { status, path } of changes) {
    const row = { status, path, lanes: [], note: '' };
    files.push(row);
    if (path === 'public/sw.js' && status !== 'D' && swKeyOnly(swDiff)) { row.note = 'release-key line only'; continue; }
    if (matchesAny(path, FULL_PATHS)) { reasons.push(`${path} is shared infrastructure`); row.note = 'shared infrastructure'; continue; }
    const own = lanesOf(path);
    if (!own.length) { reasons.push(`${path} is outside every narrow lane`); row.note = 'outside every lane'; continue; }
    if (status === 'D' && !path.endsWith('.md')) { reasons.push(`${path} is deleted`); row.note = 'deleted'; continue; }
    if (/\.m?js$/.test(path)) {
      const outside = importerOutside(path, own, graph);
      if (outside) {
        reasons.push(`${path} reaches ${outside.importer}${outside.via !== path ? ` (through ${outside.via})` : ''}, outside the ${own.join('/')} lane`);
        row.note = `imported by ${outside.importer}`;
        continue;
      }
    }
    row.lanes = own;
    own.forEach(id => lanes.add(id));
  }
  if (reasons.length) return { mode: 'full', lanes: [], reasons, files };
  return { mode: 'narrow', lanes: Object.keys(LANES).filter(id => lanes.has(id)), reasons: [], files };
}

// The steps a set of lanes selects, in verify.yml order, per job.
export function selectedSteps(jobs, lanes) {
  const out = {};
  for (const jobId of JOB_ORDER) {
    const wanted = new Set(lanes.flatMap(id => LANES[id]?.steps?.[jobId] || []));
    out[jobId] = jobs[jobId].steps.filter(s => wanted.has(s.name));
  }
  return out;
}

// ── git ────────────────────────────────────────────────────────────────────────────────────────
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
function changedFiles(base, head) {
  return git('diff', '--name-status', '--no-renames', base, head).split('\n').filter(Boolean)
    .map(line => { const [status, ...rest] = line.split('\t'); return { status: status[0], path: rest.join('\t') }; });
}
// For pull_request, actions/checkout gives the merge commit GitHub built: parent 1 is the base
// branch tip, parent 2 the pull request head, so parent 1 → HEAD is exactly what the PR changes.
function pullRequestRange() {
  const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').trim().split(' ');
  if (parents.length !== 3) throw new Error(`HEAD is not a merge commit (${parents.length - 1} parent(s)); cannot isolate the pull request's changes`);
  const event = process.env.GITHUB_EVENT_PATH && existsSync(process.env.GITHUB_EVENT_PATH)
    ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')) : null;
  const headSha = event?.pull_request?.head?.sha;
  if (headSha && parents[2] !== headSha) throw new Error(`merge commit's second parent ${parents[2]} is not the pull request head ${headSha}`);
  return { base: parents[1], head: parents[0] };
}

// ── self-test: fixed cases against the real graph and the real verify.yml ──────────────────────
export function selfTest(jobs, graph) {
  const failures = [];
  const expect = (label, args, mode, lanes = []) => {
    const got = classify({ event: 'pull_request', graph, ...args });
    if (got.mode !== mode || (mode === 'narrow' && got.lanes.join(' ') !== lanes.join(' '))) {
      failures.push(`${label}: expected ${mode}${lanes.length ? ` [${lanes}]` : ''}, got ${got.mode} [${got.lanes}] ${got.reasons.join('; ')}`);
    }
  };
  const M = path => ({ status: 'M', path });
  const keyDiff = '@@ -286 +286 @@\n-  return `${sharedWorkspaceCacheKey()}-a-v1`;\n+  return `${sharedWorkspaceCacheKey()}-a-v1-b-v1`;';
  expect('Framework UI only', { changes: [M('public/js/ui/framework-drill.js'), M('scripts/verify-funnel-ui.mjs')] }, 'narrow', ['framework']);
  expect('Framework + theme + key + docs', { changes: [M('public/js/tabs/funnel.js'), M('public/css/theme.css'), M('public/sw.js'), M('CLAUDE.md'), M('docs/HANDOFF.md')], swDiff: keyDiff }, 'narrow', ['framework', 'theme', 'docs']);
  expect('theme only', { changes: [M('public/css/theme.css')] }, 'narrow', ['theme']);
  expect('docs only', { changes: [M('docs/HANDOFF.md'), M('CLAUDE.md')] }, 'narrow', ['docs']);
  expect('portfolio check only', { changes: [M('scripts/verify-research-portfolio.mjs')] }, 'narrow', ['portfolio-research']);
  expect('sw.js key only', { changes: [M('public/sw.js')], swDiff: keyDiff }, 'narrow', []);
  expect('sw.js code', { changes: [M('public/sw.js')], swDiff: '@@ -1 +1 @@\n-const WARM_CONCURRENCY = 8;\n+const WARM_CONCURRENCY = 9;' }, 'full');
  expect('sw.js new key function', { changes: [M('public/sw.js')], swDiff: '@@ -300,0 +301,3 @@\n+function k() {\n+  return `${x()}-a`;\n+}' }, 'full');
  expect('sw.js swapped interpolation', { changes: [M('public/sw.js')], swDiff: '-  return `${a()}-x`;\n+  return `${b()}-x`;' }, 'full');
  expect('core module named like a lane', { changes: [M('public/js/core/framework.js')] }, 'full');
  expect('lane module imported by the Worker', { changes: [M('public/js/data/framework-shared.js')] }, 'full');
  expect('lane module imported by the source registry', { changes: [M('public/js/data/funnel-fundamentals.js')] }, 'full');
  expect('worker', { changes: [M('worker/index.js')] }, 'full');
  expect('workflow', { changes: [M('.github/workflows/verify.yml')] }, 'full');
  expect('script helper', { changes: [M('scripts/lib/framework-evidence.mjs')] }, 'full');
  expect('another tab', { changes: [M('public/js/tabs/news.js'), M('public/js/ui/framework-drill.js')] }, 'full');
  expect('data file', { changes: [M('public/data/framework.json')] }, 'full');
  expect('deleted lane module', { changes: [{ status: 'D', path: 'public/js/ui/framework-pills.js' }] }, 'full');
  expect('fixture markdown is not docs', { changes: [M('scripts/fixtures/newsletter/x.md')] }, 'full');
  expect('nothing read', { changes: [] }, 'full');
  const push = classify({ event: 'push', changes: [M('docs/HANDOFF.md')], graph });
  if (push.mode !== 'full') failures.push('push: expected full');
  if (!swKeyOnly(keyDiff) || swKeyOnly('')) failures.push('swKeyOnly basics');
  for (const [ref, want] of [['README.md', true], ['CLAUDE.md', true], ['./README.md', true], ['../README.md', true], ['docs/HANDOFF.md', true],
    ['../docs/x/y.md', true], ['${dir}/README.md', true], ['munshot-launcher/README.md', false], ['scripts/fixtures/newsletter/x.md', false], ['fixtures/a.md', false]])
    if (mayReadDoc(ref) !== want) failures.push(`mayReadDoc(${ref}) should be ${want}`);
  if (!globToRegExp('docs/**/*.md').test('docs/a/b.md') || !globToRegExp('docs/**/*.md').test('docs/b.md') || globToRegExp('*.md').test('docs/b.md')) failures.push('globToRegExp basics');
  const sel = selectedSteps(jobs, ['framework']);
  if (!sel.contracts.length || !sel['browser-tests'].length) failures.push('framework lane selects no steps');
  const inputs = heavyInputs(jobs, graph);
  const plan = (label, changes, { skip = null, run = [], portfolio = null, swDiff = '', event = 'pull_request' } = {}) => {
    const got = heavyPlan({ event, changes, swDiff, inputs });
    for (const id of run) if (got.skip.includes(id) || (id === 'portfolio' && !got.portfolio)) failures.push(`${label}: expected ${id} to run`);
    if (skip) for (const id of skip) if (!got.skip.includes(id)) failures.push(`${label}: expected ${id} to be skipped (${got.why[id]})`);
    if (portfolio != null && got.portfolio !== portfolio) failures.push(`${label}: expected portfolio=${portfolio} (${got.why.portfolio || 'nothing reaches it'})`);
  };
  const ALL = Object.keys(HEAVY).filter(id => id !== 'portfolio');
  plan('push', [M('docs/HANDOFF.md')], { event: 'push', run: [...ALL, 'portfolio'] });
  plan('CI definition', [M('.github/workflows/verify.yml')], { run: [...ALL, 'portfolio'] });
  plan('data file', [M('public/data/news.json')], { run: [...ALL, 'portfolio'] });
  plan('fixture', [M('scripts/fixtures/newsletter/x.json')], { run: [...ALL, 'portfolio'] });
  plan('deleted module', [{ status: 'D', path: 'public/js/data/whatever.js' }], { run: [...ALL, 'portfolio'] });
  plan('docs', [M('docs/HANDOFF.md')], { skip: ALL, portfolio: false });
  plan('Framework UI', [M('public/js/ui/framework-drill.js')], { skip: ['alert-pool', 'newsletter', 'general-alerts', 'research-social', 'research-peers'], portfolio: false });
  plan('shell', [M('public/js/ui/shell.js')], { run: ['all-alerts-ui', 'alert-pool-ui'], skip: ['alert-pool', 'newsletter', 'general-alerts'], portfolio: false });
  plan('research estate', [M('public/js/research/estate.js')], { run: ['research-social', 'research-peers', 'portfolio'] });
  plan('newsletter Worker', [M('worker/newsletter-brief.mjs')], { run: ['newsletter'], skip: ['alert-pool', 'research-social'], portfolio: false });
  plan('alert pool builder', [M('public/js/data/alert-pool.js')], { run: ['alert-pool', 'alert-pool-ui'] });
  plan('stylesheet', [M('public/css/theme.css')], { run: ['all-alerts-ui', 'alert-pool-ui'], skip: ['alert-pool', 'newsletter'], portfolio: false });
  plan('sw.js key only', [M('public/sw.js')], { swDiff: keyDiff, skip: ALL, portfolio: false });
  plan('portfolio check itself', [M('scripts/verify-research-portfolio.mjs')], { run: ['portfolio'], skip: ['alert-pool', 'newsletter'] });
  return failures;
}

// ── output ─────────────────────────────────────────────────────────────────────────────────────
function writeOutputs(values) {
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v}`);
  console.log(lines.map(l => `  ${l}`).join('\n'));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
}
function summary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}
const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

function cmdClassify() {
  let result, problems = [], jobs, plan = { skip: [], portfolio: true, why: {} };
  try {
    jobs = parseWorkflow(readFileSync(join(ROOT, WORKFLOW), 'utf8'));
    const graph = importGraph();
    problems = checkConfig(jobs, graph);
    if (!problems.length) problems = selfTest(jobs, graph);
    const event = flag('--event') || process.env.GITHUB_EVENT_NAME || (flag('--base') ? 'pull_request' : 'local');
    if (problems.length) {
      result = { mode: 'full', lanes: [], reasons: ['the Verify scope rules are inconsistent (see errors)'], files: [] };
    } else if (event !== 'pull_request') {
      result = classify({ event, changes: [], graph });
    } else {
      const { base, head } = flag('--base') ? { base: flag('--base'), head: flag('--head') || 'HEAD' } : pullRequestRange();
      const changes = changedFiles(base, head);
      const swDiff = changes.some(c => c.path === 'public/sw.js') ? git('diff', '-U0', '--no-renames', base, head, '--', 'public/sw.js') : '';
      result = classify({ event, changes, swDiff, graph });
      plan = heavyPlan({ event, changes, swDiff, inputs: heavyInputs(jobs, graph) });
    }
  } catch (error) {
    problems.push(`classifier failed: ${error.message}`);
    result = { mode: 'full', lanes: [], reasons: [`classifier failed: ${error.message}`], files: [] };
    plan = { skip: [], portfolio: true, why: {} };
  }
  const steps = result.mode === 'narrow' ? selectedSteps(jobs, result.lanes) : null;
  const selected = !!steps && Object.values(steps).some(list => list.length);
  console.log(`Verify scope: ${result.mode.toUpperCase()}${result.lanes.length ? ` — lanes: ${result.lanes.join(', ')}` : ''}`);
  const shown = result.reasons.slice(0, 12);
  if (result.reasons.length > shown.length) shown.push(`… and ${result.reasons.length - shown.length} more file(s)`);
  result.reasons = shown;
  for (const r of result.reasons) console.log(`  full because ${r}`);
  for (const f of result.files.slice(0, 200)) console.log(`  ${f.status} ${f.path}${f.lanes.length ? `  → ${f.lanes.join(', ')}` : ''}${f.note ? `  (${f.note})` : ''}`);
  if (steps) for (const [jobId, list] of Object.entries(steps)) for (const s of list) console.log(`  runs ${jobId} › ${s.name}`);
  if (result.mode === 'full') for (const id of plan.skip) console.log(`  skips ${id} (nothing this change touches reaches it)`);
  for (const [id, why] of Object.entries(plan.why)) if (result.mode === 'full' || id === 'portfolio') console.log(`  runs ${id}: ${why}`);
  writeOutputs({
    mode: result.mode,
    lanes: result.lanes.join(' ') || 'none',
    selected: String(selected),
    portfolio: String(plan.portfolio),
    skip: `[ ${plan.skip.join(' ')} ]`,
  });
  const table = result.files.length && result.files.length <= 200 ? ['', '| | File | Lane |', '|---|---|---|', ...result.files.map(f => `| ${f.status} | \`${f.path}\` | ${f.lanes.join(', ') || f.note || '—'} |`)].join('\n') : '';
  summary([
    `### Verify scope: ${result.mode === 'narrow' ? `narrow (${result.lanes.join(', ') || 'no lane steps'})` : 'full suite'}`,
    ...result.reasons.map(r => `- full because ${r}`),
    ...(steps ? Object.entries(steps).flatMap(([jobId, list]) => list.map(s => `- runs **${jobId}** › ${s.name}`)) : []),
    ...(result.mode === 'full' ? plan.skip.map(id => `- skips **${id}**: nothing this change touches reaches it`) : []),
    `- portfolio-research shards: ${plan.portfolio ? `run (${plan.why.portfolio || 'full suite'})` : 'skipped: nothing this change touches reaches the research estate'}`,
    table,
  ].join('\n'));
  if (problems.length) {
    for (const p of problems) console.log(`::error file=.github/verify-scope.mjs::${p}`);
    process.exit(1);
  }
}

function cmdRun() {
  const lanes = String(process.env.VERIFY_LANES || '').split(/\s+/).filter(id => LANES[id]);
  if (!lanes.length) { console.log('::error::VERIFY_LANES names no lane'); process.exit(1); }
  const jobs = parseWorkflow(readFileSync(join(ROOT, WORKFLOW), 'utf8'));
  const steps = selectedSteps(jobs, lanes);
  const plan = [...steps.contracts.map(s => ['contracts', s])];
  if (steps['browser-tests'].length) {
    plan.push(['browser-tests', jobs['browser-tests'].steps.find(s => s.name === BROWSER_INSTALL)]);
    plan.push(...steps['browser-tests'].map(s => ['browser-tests', s]));
  }
  const results = [];
  let installFailed = false;
  for (const [jobId, step] of plan) {
    const label = `${jobId} › ${step.name}`;
    if (installFailed && jobId === 'browser-tests') { results.push([label, 'not run (browser install failed)', 0]); continue; }
    const env = { ...process.env };
    for (const [k, v] of Object.entries(step.env)) env[k] = v.replace(/\$\{\{\s*runner\.temp\s*\}\}/g, process.env.RUNNER_TEMP || '/tmp');
    if (args.includes('--dry-run')) {
      console.log(`${label}\n  env: ${JSON.stringify(Object.fromEntries(Object.keys(step.env).map(k => [k, env[k]])))}\n  run: ${step.run.split('\n').join('\n       ')}`);
      continue;
    }
    console.log(`::group::${label}`);
    const started = Date.now();
    // GitHub's own shell for `run:` on Linux: bash --noprofile --norc -eo pipefail {0}.
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', step.run], { cwd: ROOT, env, stdio: 'inherit' });
    const seconds = Math.round((Date.now() - started) / 1000);
    console.log('::endgroup::');
    const ok = r.status === 0;
    if (!ok) console.log(`::error title=${step.name}::${label} failed (exit ${r.status ?? r.signal}) — verify.yml line ${step.line}`);
    if (!ok && step.name === BROWSER_INSTALL) installFailed = true;
    results.push([label, ok ? 'passed' : 'FAILED', seconds]);
  }
  for (const [label, outcome, s] of results) console.log(`${outcome.padEnd(8)} ${String(s).padStart(4)}s  ${label}`);
  summary(['### Selected checks', '', '| Step | Result | Seconds |', '|---|---|---|', ...results.map(([l, o, s]) => `| ${l} | ${o} | ${s} |`)].join('\n'));
  if (results.some(([, o]) => o !== 'passed')) process.exit(1);
}

function cmdSelfTest() {
  const jobs = parseWorkflow(readFileSync(join(ROOT, WORKFLOW), 'utf8'));
  const graph = importGraph();
  const problems = [...checkConfig(jobs, graph), ...selfTest(jobs, graph)];
  for (const p of problems) console.log(`FAIL ${p}`);
  if (problems.length) process.exit(1);
  console.log(`PASS Verify scope: ${Object.keys(LANES).length} lanes, ${Object.values(jobs).reduce((n, j) => n + j.steps.length, 0)} workflow steps read, rules consistent.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const command = args[0];
  if (command === 'classify') cmdClassify();
  else if (command === 'run') cmdRun();
  else if (command === 'self-test') cmdSelfTest();
  else { console.error('usage: verify-scope.mjs classify|run|self-test'); process.exit(2); }
}
