#!/usr/bin/env node
// The Munshot Actions jobs of batch 1 (munshot-launcher/.munshot/workflows/, the reviewed source, published
// to the branch munshot-launcher; Munshot starts them from the small private repository
// techmuns/glow-central-munshot), their per-job file lists (.munshot/sparse.json) and the
// shared steps (.munshot/job.mjs), checked offline:
//   1. each copy runs the same scripts on the same timer as its GitHub copy (Munshot reads its timer in
//      Indian time, GitHub in UTC: the moments must match, and an hourly timer keeps its minute), saves exactly the same
//      paths, starts on GitHub every job that follows the GitHub copy there (Deploy through the push
//      itself), and holds GCR_GITHUB_TOKEN in its save step and nowhere else;
//   2. a push of those paths starts Deploy and does not start the full Verify suite;
//   3. a GitHub copy whose timer is removed is no longer judged by the scheduler watchdog;
//   4. save, run and the Node download, against throwaway git repositories and stub requests, from a
//      git worktree of one stored copy (as Munshot checks out) that every save must leave untouched:
//      a missing key, no change, a change, another writer's unrelated and overlapping saves, empty or
//      unreadable output, paths outside public/data, a vanished file, a refused source, a checkout
//      that is not main's tip, a follow-up GitHub refuses, and a key that never reaches the log.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { save, run, prepare, installNode, cleanEnv, checkPaths, FOLLOW_UPS, FOLLOW_UP_INPUTS, NODE, stateDir, KEY_NAMES, EXTRA_SAVE_PATHS, PLAYWRIGHT,
  TOKEN_NAME, stepEnv, failedSteps, finishSave, browserRoot, installPlaywright, setBrowserInstaller } from '../.munshot/job.mjs';
import { workflowCatalog } from './check-workflow-health.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BATCH = ['rss-news-refresh', 'market-news-refresh', 'private-deals-refresh', 'private-company-news', 'private-company-profiles',
  'sector-kpis-refresh', 'fundamentals-refresh', 'fpi-activity-refresh', 'sheet-history-refresh',
  'nse-announcements-refresh', 'framework-ideas-archive', 'dcf-dash-sync', 'theme-tracker'];
// Batch 2 (21 December 2026). Checked by the second loop below, which allows what batch 1 never needed:
// several launcher jobs in one file, a key mapped into the one step that reads it, the browser, and a
// long GitHub run split into shorter Munshot runs.
const BATCH2 = ['technicals-refresh', 'price-move-verify', 'private-company-sectors', 'framework-answers-refresh', 'metric-history-refresh', 'funnel-universe-refresh'];
// The GitHub run's work in shorter Munshot runs (each walk resumes where the last stopped): the setting
// that bounds one run, its unit, and how many runs add up to the GitHub run's budget.
const SPLIT = { 'metric-history-refresh': { budget: 'MH_BUDGET_MIN', perMinute: 1, runs: 3 }, 'funnel-universe-refresh': { budget: 'FUNIV_BUDGET_MS', perMinute: 60000, runs: 3 } };
// A GitHub job left out of the Munshot copy, and why. The test checks the reason still holds: each file
// that job commits is in another job's push filter, so a save with GCR_GITHUB_TOKEN (a person's token)
// would start that job one extra time, which GitHub's own token never does.
const STAYS_ON_GITHUB = { 'technicals-refresh': 'market-caps' };
// A job whose GitHub timer the owner has turned off. The GitHub copy keeps only its manual start, and
// the Munshot timer is still held to the moments the GitHub timer fired at, recorded here (UTC).
// 21 December 2026: the two paid AI jobs, which ran on both sides and would pay for their Claude calls
// twice. 22 December 2026: eleven jobs whose Munshot timers ran a full day, all saved.
const GITHUB_TIMER_OFF = {
  'private-company-sectors': ['41 * * * *'], 'framework-answers-refresh': ['23 4 * * *'],
  'rss-news-refresh': ['20 * * * *'], 'market-news-refresh': ['*/30 3-14 * * *', '0 15-23,0-2 * * *'],
  'nse-announcements-refresh': ['0 4-15 * * 1-5'], 'private-deals-refresh': ['23 * * * *'],
  'private-company-profiles': ['23 1,13 * * *'], 'sector-kpis-refresh': ['37 1 * * *'],
  'fpi-activity-refresh': ['30 14 * * 1-5', '30 17 * * 1-5'], 'sheet-history-refresh': ['43 2 * * 1-5'],
  'framework-ideas-archive': ['23 */6 * * *'], 'dcf-dash-sync': ['37 3 * * *'], 'metric-history-refresh': ['53 0 * * *'],
};
// The jobs' reviewed source is the munshot-launcher/ folder; Munshot starts them from techmuns/glow-central-munshot.
const JOBS = 'munshot-launcher/.munshot/workflows';
const SPARSE = JSON.parse(fs.readFileSync(path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), '.munshot/sparse.json'), 'utf8')).jobs;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const crons = (text) => new Set([...text.matchAll(/^\s+-\s+cron:\s*["']([^"']+)["']/gm)].map((m) => m[1]));
const scriptsRun = (text) => new Set([...text.matchAll(/\bnode\s+(?:--[\w=-]+\s+)*(scripts\/[\w./-]+\.mjs)/g)].map((m) => m[1]).filter((s) => s !== 'scripts/request-follow-ups.mjs'));
const nameOf = (text) => text.match(/^name:\s*["']?(.+?)["']?\s*$/m)[1];
// Every `KEY: value` under any env: block (workflow, job or step), value unquoted; block values (|) as one.
function envOf(text) {
  const out = new Map(), lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].match(/^(\s*)env:\s*$/);
    if (!head) continue;
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (!line.trim() || /^\s*#/.test(line)) continue;
      if (line.match(/^\s*/)[0].length <= head[1].length) break;
      const entry = line.match(/^\s+([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
      if (!entry) continue;
      // A trailing ` # comment` is YAML's, not the value's (a quoted value keeps a `#` inside its quotes).
      const value = entry[2].trim().replace(/^((['"]).*?\2|[^'"#][^#]*?|)\s+#.*$/, '$1').trim();
      if (value === '|' || value === '>') { const indent = line.match(/^\s*/)[0].length; while (j + 1 < lines.length && (!lines[j + 1].trim() || lines[j + 1].match(/^\s*/)[0].length > indent)) j++; out.set(entry[1], '<block>'); continue; }
      out.set(entry[1], value.replace(/^(['"])(.*)\1$/, '$2'));
    }
  }
  return out;
}
const groupOf = (text) => text.match(/^concurrency:\s*\n\s+group:\s*(\S+)/m)?.[1];
const same = (a, b, label) => assert.deepEqual([...a].sort(), [...b].sort(), label);
const INDIRECT = new Set(['newsletter-refresh.yml']);
// Jobs that stay on GitHub: their Munshot copy exists for a later batch and has no timer.
const KEPT_ON_GITHUB = new Set(['private-market-funding-copy']);

// Timers. Munshot reads a cron in Indian time (UTC+05:30, checked on live runs); GitHub reads UTC.
// Each timer is expanded to the minutes of the week it fires at, then compared in UTC.
const WEEK = 7 * 1440, IST_OFFSET = 330;
function cronField(text, lo, hi) {
  const out = new Set();
  for (const part of text.split(',')) {
    const [range, stepText] = part.split('/');
    const step = stepText === undefined ? 1 : Number(stepText);
    let [a, b] = range === '*' ? [lo, hi] : range.split('-').map(Number);
    if (b === undefined) b = stepText === undefined ? a : hi;
    assert(Number.isInteger(a) && Number.isInteger(b) && Number.isInteger(step) && step > 0 && lo <= a && a <= b && b <= hi, `timer field "${text}"`);
    for (let v = a; v <= b; v += step) out.add(v);
  }
  return out;
}
function weekMinutes(cron) {
  const [minute, hour, dom, month, dow, extra] = cron.trim().split(/\s+/);
  assert(dow !== undefined && extra === undefined && dom === '*' && month === '*', `timer "${cron}": five fields, every day of the month`);
  const out = new Set();
  for (const d of new Set([...cronField(dow, 0, 7)].map((v) => v % 7)))
    for (const h of cronField(hour, 0, 23)) for (const m of cronField(minute, 0, 59)) out.add(d * 1440 + h * 60 + m);
  return out;
}
const utcMoments = (set, offset = 0) => new Set([...set].flatMap((c) => [...weekMinutes(c)].map((t) => (t - offset + WEEK) % WEEK)));
const istAsUtc = (set) => utcMoments(set, IST_OFFSET);
// The rule itself, on cases that cannot pass by accident: the owner's example, a day that changes
// on the way (02:00 IST Monday is 20:30 UTC Sunday), and a step.
same(istAsUtc(['30 9-20 * * 1-5']), utcMoments(['0 4-15 * * 1-5']), 'IST 09:30-20:30 weekdays is UTC 04:00-15:00');
same(istAsUtc(['0 2 * * 1']), utcMoments(['30 20 * * 0']), 'a timer that changes day');
same(istAsUtc(['53 5,11,17,23 * * *']), utcMoments(['23 */6 * * *']), 'a stepped hour');
assert.notDeepEqual([...istAsUtc(['0 4-15 * * 1-5'])].sort(), [...utcMoments(['0 4-15 * * 1-5'])].sort(), 'copying a UTC timer unchanged is caught');

// The workflows each GitHub workflow waits for (`on: workflow_run: workflows:`), inline or block lists.
function waitsFor(text) {
  const block = text.match(/^\s{2}workflow_run:\s*\n((?:\s{4,}.*\n|\s*\n)+)/m)?.[1] || '';
  const inline = block.match(/workflows:\s*\[([^\]]*)\]/);
  if (inline) return inline[1].split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  const list = block.match(/workflows:\s*\n((?:\s+-\s+.*\n)+)/)?.[1] || '';
  return [...list.matchAll(/-\s+["']?(.+?)["']?\s*$/gm)].map((m) => m[1]);
}
const workflows = fs.readdirSync(path.join(ROOT, '.github/workflows')).filter((f) => f.endsWith('.yml'));
const followersOf = (name) => workflows.filter((file) => waitsFor(read(`.github/workflows/${file}`)).includes(name));
const glob = (pattern) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
function pushPaths(text) {
  const block = text.match(/^\s{2}push:\s*\n((?:\s{4,}.*\n|\s*\n)+)/m)?.[1];
  if (block === undefined) return null;
  const key = (k) => { const m = block.match(new RegExp(`${k}:\\s*(\\[[^\\]]*\\]|\\n(?:\\s+-\\s+.*\\n)+)`)); return m ? [...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]) : null; };
  return { paths: key('paths'), ignore: key('paths-ignore') };
}

// ---------------------------------------------------------------------------------------------
// 1-2. Each Munshot copy against its GitHub copy
// ---------------------------------------------------------------------------------------------
const deploy = pushPaths(read('.github/workflows/deploy.yml'));
assert(deploy.paths.includes('public/**'), 'a push under public/ starts Deploy');
const verify = pushPaths(read('.github/workflows/verify.yml'));
assert.deepEqual(verify.ignore, ['public/data/**', ...Object.values(EXTRA_SAVE_PATHS).flat()], 'a data-only push does not start the full Verify suite');
assert.deepEqual(fs.readdirSync(path.join(ROOT, JOBS)).sort(), [...BATCH, ...BATCH2].map((id) => `${id}.yml`).sort(), 'one Munshot job per batch-1 and batch-2 job, and no other');
assert(!fs.existsSync(path.join(ROOT, '.munshot/workflows')), 'main holds no Munshot job outside munshot-launcher/');
// The two READMEs say where the jobs start, and never to start one from this repository's branches.
for (const doc of ['.munshot/README.md', 'munshot-launcher/README.md']) {
  const text = read(doc);
  assert.match(text, /techmuns\/glow-central-munshot`?, branch `?main/, `${doc}: names the small repository the jobs start from`);
  assert.match(text, /cop(?:y|ied) (?:it )?(?:to `techmuns\/glow-central-munshot` |there )by hand/, `${doc}: says a launcher change is copied there by hand`);
  assert(!/schedule the job from the branch|scheduled \*\*here\*\*|history is about 72 GB/i.test(text), `${doc}: no longer says to schedule jobs on the launcher branch`);
}
for (const id of KEPT_ON_GITHUB) assert(!BATCH.includes(id) && fs.existsSync(path.join(ROOT, `.github/workflows/${id}.yml`)), `${id} stays on GitHub`);
// The launcher jobs a file starts: one per file (technicals-refresh's market-caps job stays on GitHub).
const JOBS_OF = Object.fromEntries([...BATCH, ...BATCH2].map((id) => [id, [...read(`${JOBS}/${id}.yml`).matchAll(/run: node launcher\.mjs start (\S+)/g)].map((m) => m[1])]));
assert.deepEqual(Object.keys(SPARSE).sort(), Object.values(JOBS_OF).flat().sort(), 'every job, and no other, lists what it needs from main');
const followed = new Set();
for (const id of BATCH) {
  const gh = read(`.github/workflows/${id}.yml`), mu = read(`${JOBS}/${id}.yml`);
  assert.match(mu, /^\s+runs-on: \[self-hosted, linux, muns\]$/m, `${id}: runs on the Munshot runner`);
  assert.deepEqual(JOBS_OF[id], [id], `${id}: one launcher job, named after the file`);
  // Where it is started: the small repository, never this one (Munshot downloads every branch).
  assert.match(mu, /^# Started on Munshot from the small private repository techmuns\/glow-central-munshot \(branch main\),$/m, `${id}: says Munshot starts it from techmuns/glow-central-munshot`);
  assert(!/scheduled on the small branch|history is about 72 GB/i.test(mu), `${id}: no longer says it is scheduled on the launcher branch`);
  assert.match(mu, /^\s{2}workflow_dispatch:\s*$/m, `${id}: can be started by hand`);
  assert.match(gh, /^\s{2}workflow_dispatch:/m, `${id}: the GitHub copy keeps its manual start as the backup`);
  const off = GITHUB_TIMER_OFF[id];
  if (off) assert.equal(crons(gh).size, 0, `${id}: its GitHub timer is off (the owner's request), so the GitHub copy has no schedule`);
  else assert(crons(gh).size, `${id}: the GitHub timer stays on in this change`);
  const ghTimer = off ? new Set(off) : crons(gh);
  if ([...ghTimer].every((c) => c.trim().split(/\s+/)[1] === '*')) {
    same(crons(mu), ghTimer, `${id}: hourly, at the same minute past each hour as the GitHub copy`);
    assert.match(mu, /^\s+# Hourly, at the same minute past each hour/m, `${id}: says how its timer is read`);
  } else {
    same(istAsUtc(crons(mu)), utcMoments(ghTimer), `${id}: fires at the same moments as the GitHub timer (Munshot reads IST, GitHub UTC)`);
    assert.match(mu, /^\s+# Indian time \(IST\)/m, `${id}: says its timer is Indian time`);
  }
  same(scriptsRun(mu), scriptsRun(gh), `${id}: the same scripts as the GitHub copy`);
  // The same settings as the GitHub copy. GitHub's own token only started the follow-ups, which the
  // save step does here; a manual-run input becomes its default; no other secret may be needed.
  const muEnv = envOf(mu);
  for (const [key, value] of envOf(gh)) {
    if (key === 'GITHUB_TOKEN' && /^\$\{\{ (?:github\.token|secrets\.GITHUB_TOKEN) \}\}$/.test(value)) { assert(!muEnv.has(key), `${id}: no GitHub runner token`); continue; }
    assert(!/secrets\./.test(value), `${id}: the GitHub copy's ${key} needs a secret, which a collecting step here may not have`);
    const input = value.match(/^\$\{\{ (?:github\.event\.)?inputs\.[\w-]+ \|\| '([^']*)' \}\}$/);
    assert.equal(muEnv.get(key), input ? input[1] : value, `${id}: the same ${key} setting as the GitHub copy`);
  }
  assert.equal(groupOf(mu), groupOf(gh), `${id}: the same one-at-a-time group`);
  assert.equal(nameOf(mu), `${nameOf(gh)} (Munshot)`);
  const saveLine = mu.match(/run: node launcher\.mjs save (\S+) --message "([^"]+)" --paths ([^\n]*?)(?: --follow-ups ([^\n]*?))?( --keep-copy)?$/m);
  assert(saveLine, `${id}: one save step`);
  assert.equal(saveLine[1], id);
  const paths = saveLine[3].trim().split(/\s+/), follows = (saveLine[4] || '').trim().split(/\s+/).filter(Boolean);
  const added = new Set([...gh.matchAll(/git add (?:-A -- )?([^\n;&|]+)/g)].flatMap((m) => m[1].trim().split(/\s+/)));
  same(paths, added, `${id}: saves exactly what the GitHub copy commits`);
  for (const p of paths) {
    assert.doesNotThrow(() => checkPaths([p]));
    assert(glob('public/**').test(`${p}/x.json`) || glob('public/**').test(p), `${id}: ${p} starts Deploy by its push`);
    assert(glob('public/data/**').test(`${p}/x`) && glob('public/data/**').test(p.includes('.') ? p : `${p}/x`), `${id}: ${p} does not start Verify`);
    for (const file of workflows.filter((f) => !['deploy.yml', 'verify.yml'].includes(f))) {
      const filter = pushPaths(read(`.github/workflows/${file}`));
      if (!filter?.paths) continue;
      assert(!filter.paths.some((g) => glob(g).test(p) || glob(g).test(`${p}/x.json`)), `${id}: saving ${p} would start ${file} by its push`);
    }
  }
  // A follower reached through another follow-up's own completion is not dispatched twice: Newsletter
  // processing gates on workflow_run (a plain dispatch skips its "is a brief due?" check), and News
  // capture recovery, a follow-up here, is one of the runs it waits for.
  const indirect = (f) => INDIRECT.has(f) && follows.some((g) => waitsFor(read(`.github/workflows/${f}`)).includes(nameOf(read(`.github/workflows/${g}`))));
  const expected = followersOf(nameOf(gh)).filter((f) => f !== 'deploy.yml' && !indirect(f));
  for (const f of followersOf(nameOf(gh))) if (INDIRECT.has(f)) assert(indirect(f), `${id}: ${f} is still reached after this job saves`);
  same(follows, expected, `${id}: starts every GitHub job that follows "${nameOf(gh)}" there`);
  for (const f of follows) { assert(FOLLOW_UPS.includes(f)); followed.add(f); }
  if (followersOf(nameOf(gh)).length) assert(followersOf(nameOf(gh)).includes('deploy.yml') || paths.length, `${id}: Deploy still follows`);
  // The key: in the save step's env and nowhere else; no other secret, no GitHub runner token.
  const code = mu.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
  assert.equal(code.match(/GCR_GITHUB_TOKEN/g).length, 2, `${id}: the key is set once (its env name and its secret)`);
  assert.match(mu, /env:\n\s+GCR_GITHUB_TOKEN: \$\{\{ secrets\.GCR_GITHUB_TOKEN \}\}\n\s+run: node launcher\.mjs save /, `${id}: the key goes only to the save step`);
  assert.equal(code.match(/secrets\./g).length, 1, `${id}: no other secret`);
  assert(!/github\.token|CLOUDFLARE|bseindia/i.test(mu), `${id}: no runner token, no Cloudflare key, no BSE`);
  const runs = [...mu.matchAll(/^\s+run: (.*)$/gm)].map((m) => m[1]);
  for (const line of runs) assert.match(line, new RegExp(`^node launcher\\.mjs (?:start|run|save|cleanup) ${id}(?: |$)`), `${id}: every step goes through the launcher, for this job`);
  assert.equal(runs.filter((l) => l.startsWith('node launcher.mjs start ')).length, 1, `${id}: one start`);
  assert(runs[0].startsWith('node launcher.mjs start '), `${id}: the copy of main is made first`);
  assert.equal(runs.at(-1), `node launcher.mjs cleanup ${id}`, `${id}: the copy is deleted last`);
  assert.match(mu, /- name: "Delete the temporary copy of main"\n\s+if: always\(\)\n\s+run: node launcher\.mjs cleanup /, `${id}: whatever happened`);
  // A step after the save needs the copy kept for it; otherwise save deletes it.
  const afterSave = runs.slice(runs.findIndex((l) => l.startsWith('node launcher.mjs save ')) + 1, -1);
  assert.equal(Boolean(saveLine[5]), afterSave.length > 0, `${id}: --keep-copy exactly when a step follows the save`);
  // What the job needs from main: its scripts (the launcher adds what they import) and every path it saves, whole.
  same(SPARSE[id].scripts, scriptsRun(mu), `${id}: .munshot/sparse.json names the scripts this job runs`);
  for (const p of paths) assert(SPARSE[id].data.includes(p) || SPARSE[id].data.includes(`${p}/`), `${id}: saves ${p}, so .munshot/sparse.json lists it whole`);
  for (const p of [...SPARSE[id].scripts, ...SPARSE[id].data]) assert(fs.existsSync(path.join(ROOT, p)) || p === 'public/data/market-news.parts/', `${id}: ${p} is on main`);
}

// ---------------------------------------------------------------------------------------------
// 1b. Batch 2: the same rules, and the four things batch 1 never needed
// ---------------------------------------------------------------------------------------------
// The workflow jobs of a file and the steps of a job, by indentation (the files are written that way).
const jobsOf = (text) => text.slice(text.search(/^jobs:\s*$/m)).split(/^ {2}(?=[A-Za-z][\w-]*:\s*$)/m).slice(1).map((t) => ({ name: t.match(/^([\w-]+):/)[1], text: `  ${t}` }));
const stepsOf = (job) => job.text.split(/^ {6}- (?=name:|uses:)/m).slice(1).map((t) => ({ text: t, run: t.match(/^\s+run: (.*)$/m)?.[1] || null, env: envOf(t), ifs: t.match(/^\s+if: (.*)$/m)?.[1] || null }));
const groupOf2 = (text) => text.match(/^concurrency:\s*\n\s+group:\s*(.+?)\s*$/m)?.[1];
// What a GitHub copy commits: its own git add lines, those of a commit script it runs, a for-loop's
// files written out, a backslash-continued line joined.
function ghAdds(text) {
  let all = text;
  for (const m of text.matchAll(/\bbash (scripts\/ci\/[\w.-]+\.sh)\b/g)) all += `\n${read(m[1])}`;
  all = all.replace(/\\\n\s*/g, ' ').replace(/for (\w+) in ([^;\n]+); do\n([\s\S]*?)\n\s*done/g, (_, v, list, body) => list.trim().split(/\s+/).map((x) => body.replaceAll(`$${v}`, x)).join('\n'));
  return new Set([...all.matchAll(/git add (?:-A (?:-- )?)?([^\n;&|]+)/g)].flatMap((m) => m[1].trim().split(/\s+/).map((p) => p.replace(/^["']|["']$/g, ''))));
}
const istWeek = (set) => [...new Set([...set].flatMap((c) => [...weekMinutes(c)]))].sort((a, b) => a - b);
const tracked = (pattern) => { const dir = path.posix.dirname(pattern); const re = glob(path.posix.basename(pattern).replace(/\?/g, '\u0001')); const rx = new RegExp(re.source.replace(/\u0001/g, '[^/]')); return fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir)).filter((f) => rx.test(f)) : []; };
const readme = read('.munshot/README.md');
const BLANK = /^\$\{\{ (?:github\.event\.)?(?:inputs|vars)\.[\w-]+ \}\}$/;
for (const id of BATCH2) {
  const ghFile = read(`.github/workflows/${id}.yml`), mu = read(`${JOBS}/${id}.yml`);
  // The GitHub copy, less the job that stays on GitHub (its timer keeps running there).
  let gh = ghFile;
  if (STAYS_ON_GITHUB[id]) {
    const left = jobsOf(ghFile).find((j) => j.name === STAYS_ON_GITHUB[id]);
    assert(left, `${id}: its GitHub copy has the job ${STAYS_ON_GITHUB[id]} that stays on GitHub`);
    gh = ghFile.replace(left.text.slice(2), '');
    assert(!jobsOf(gh).some((j) => j.name === left.name) && jobsOf(gh).length === jobsOf(ghFile).length - 1);
    const adds = [...ghAdds(left.text)];
    assert(adds.length, `${id}/${left.name}: commits something`);
    for (const p of adds) {
      const starts = workflows.filter((f) => !['deploy.yml', 'verify.yml', `${id}.yml`].includes(f)).filter((f) => (pushPaths(read(`.github/workflows/${f}`))?.paths || []).some((g) => glob(g).test(p)));
      assert(starts.length, `${id}/${left.name}: ${p} is in another job's push filter, the reason it stays on GitHub`);
    }
    assert(!jobsOf(mu).some((j) => [...scriptsRun(j.text)].some((x) => scriptsRun(left.text).has(x))), `${id}: the Munshot copy does not run ${left.name}`);
    assert(readme.includes(`${id}`) && readme.includes(left.name), `${id}: the README says ${left.name} stays on GitHub`);
  }
  const code = mu.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
  assert.match(mu, /^# Started on Munshot from the small private repository techmuns\/glow-central-munshot \(branch main\),$/m, `${id}: says Munshot starts it from techmuns/glow-central-munshot`);
  assert.match(mu, /^\s{2}workflow_dispatch:\s*$/m, `${id}: can be started by hand`);
  assert.match(gh, /^\s{2}workflow_dispatch:/m, `${id}: the GitHub copy keeps its manual start as the backup`);
  const off = GITHUB_TIMER_OFF[id];
  if (off) assert.equal(crons(ghFile).size, 0, `${id}: its GitHub timer is off (the owner's request), so the GitHub copy has no schedule`);
  else assert(crons(ghFile).size, `${id}: the GitHub timer stays on in this change`);
  const ghTimer = off ? new Set(off) : crons(gh);
  assert.equal(nameOf(mu), `${nameOf(gh)} (Munshot)`);
  assert.equal(groupOf2(mu), groupOf2(gh).replace('${{ github.ref_name }}', 'main'), `${id}: the same one-at-a-time group (the GitHub copy runs on main)`);
  assert(!/github\.token|CLOUDFLARE|bseindia|upload-artifact/i.test(code), `${id}: no runner token, no Cloudflare key, no BSE, no artifact (Munshot ignores them; diagnostics go to the log)`);
  same(scriptsRun(mu), scriptsRun(gh), `${id}: the same scripts as the GitHub copy`);
  // Timers. An hourly one keeps its minute; a split run fires `runs` times on each day the GitHub copy
  // fires, between 00:00 and 06:00 IST, each run's time limit apart; any other fires at the GitHub moments.
  const split = SPLIT[id];
  if ([...ghTimer].every((c) => c.trim().split(/\s+/)[1] === '*')) {
    same(crons(mu), ghTimer, `${id}: hourly, at the same minute past each hour as the GitHub copy`);
    assert.match(mu, /^\s+# Hourly, at the same minute past each hour/m, `${id}: says how its timer is read`);
  } else if (split) {
    const ghIst = istWeek(ghTimer).length ? [...utcMoments(ghTimer)].map((t) => (t + IST_OFFSET) % WEEK) : [];
    const mine = istWeek(crons(mu)), limit = Number(jobsOf(mu)[0].text.match(/timeout-minutes:\s*(\d+)/)[1]);
    assert.equal(mine.length, split.runs * ghIst.length, `${id}: ${split.runs} Munshot runs for each GitHub run`);
    for (const g of ghIst) {
      const day = mine.filter((t) => Math.floor(t / 1440) === Math.floor(g / 1440));
      assert.equal(day.length, split.runs, `${id}: ${split.runs} runs on each day the GitHub copy runs`);
      for (const t of day) assert(t % 1440 < 360, `${id}: every run at a quiet hour in India (00:00-06:00 IST)`);
      for (let i = 1; i < day.length; i++) assert(day[i] - day[i - 1] >= limit, `${id}: one run ends (time limit ${limit} min) before the next starts`);
    }
    assert(limit <= 30, `${id}: a run holds a shared machine for at most 30 minutes`);
    assert.match(mu, /^\s+# Indian time \(IST\)/m, `${id}: says its timer is Indian time`);
  } else {
    same(istAsUtc(crons(mu)), utcMoments(ghTimer), `${id}: fires at the same moments as the GitHub timer (Munshot reads IST, GitHub UTC)`);
    assert.match(mu, /^\s+# Indian time \(IST\)/m, `${id}: says its timer is Indian time`);
  }
  // Settings: as the GitHub copy's, a manual-run input or a repository variable blank as on a timer
  // run, each key mapped to its Munshot name, the browser from the launcher, the split budget shared.
  const muEnv = envOf(mu), browser = /playwright@/.test(gh);
  for (const [key, value] of envOf(gh)) {
    if (key === 'GITHUB_TOKEN' && /^\$\{\{ (?:github\.token|secrets\.GITHUB_TOKEN) \}\}$/.test(value)) { assert(!muEnv.has(key), `${id}: no GitHub runner token`); continue; }
    if (/^\$\{\{ secrets\.\w+ != '' \}\}$/.test(value)) { assert(!muEnv.has(key), `${id}: no presence check; the launcher stops on a missing key itself`); continue; }
    const secret = value.match(/^\$\{\{ secrets\.(\w+) \}\}$/);
    if (secret?.[1] === 'AWS_BEARER_TOKEN_BEDROCK') { assert(!muEnv.has(key), `${id}: the GitHub copy runs on CLAUDE_KEY (its log, 21 Dec 2026), so only that key is mapped`); continue; }
    if (secret) { assert.equal(KEY_NAMES[`GCR_${secret[1]}`], key, `${id}: ${secret[1]} has a GCR_ name`); assert.equal(muEnv.get(key), `\${{ secrets.GCR_${secret[1]} }}`, `${id}: ${key} comes from GCR_${secret[1]}`); continue; }
    if (key === 'PLAYWRIGHT_ROOT') { assert(browser && !muEnv.has(key), `${id}: the browser's place comes from the launcher`); continue; }
    if (BLANK.test(value)) { assert.equal(muEnv.get(key), '', `${id}: ${key} is blank, as on a GitHub timer run`); continue; }
    if (split?.budget === key) {
      assert.equal(Number(muEnv.get(key)) * split.runs, Number(value), `${id}: ${split.runs} runs of ${muEnv.get(key)} add up to the GitHub run's ${value}`);
      assert(Number(muEnv.get(key)) / split.perMinute <= 20, `${id}: one run's walk is about 20 minutes at most`);
      continue;
    }
    const input = value.match(/^\$\{\{ (?:github\.event\.)?inputs\.[\w-]+ \|\| '([^']*)' \}\}$/);
    assert(!/\$\{\{/.test(input ? '' : value), `${id}: ${key} = ${value} has a Munshot meaning`);
    assert.equal(muEnv.get(key), input ? input[1] : value, `${id}: the same ${key} setting as the GitHub copy`);
  }
  if (browser) assert(gh.includes(`playwright@${PLAYWRIGHT.version}`), `${id}: the launcher installs the GitHub copy's pinned Playwright`);
  // Each workflow job: one launcher job, started first, deleted last whatever happened, every step for it.
  const saves = [];
  let secretsSeen = 0;
  for (const job of jobsOf(mu)) {
    assert.match(job.text, /^\s+runs-on: \[self-hosted, linux, muns\]$/m, `${id}/${job.name}: runs on the Munshot runner`);
    assert.match(job.text, /^\s+timeout-minutes: \d+$/m, `${id}/${job.name}: has a time limit`);
    const steps = stepsOf(job).filter((st) => st.run), runs = steps.map((st) => st.run);
    const own = runs[0]?.match(/^node launcher\.mjs start (\S+)(.*)$/);
    assert(own, `${id}/${job.name}: the copy of main is made first`);
    const J = own[1];
    assert.equal(own[2].includes('--needs playwright'), browser, `${id}/${job.name}: the browser is installed exactly when the GitHub copy uses one`);
    for (const line of runs) assert.match(line, new RegExp(`^node launcher\\.mjs (?:start|run|save|cleanup) ${J}(?: |$)`), `${id}/${job.name}: every step goes through the launcher, for ${J}`);
    assert.equal(runs.filter((l) => l.startsWith('node launcher.mjs start ')).length, 1);
    assert.equal(runs.at(-1), `node launcher.mjs cleanup ${J}`, `${id}/${job.name}: the copy is deleted last`);
    assert.equal(steps.at(-1).ifs, 'always()', `${id}/${job.name}: whatever happened`);
    for (const st of steps) {
      const keys = (st.run.match(/ --keys((?: GCR_\w+)+)/)?.[1] || '').trim().split(/\s+/).filter(Boolean);
      if (keys.length) assert(st.run.startsWith(`node launcher.mjs run ${J} `), `${id}: --keys only on a collecting step`);
      for (const [k, v] of st.env) {
        const secret = v.match(/^\$\{\{ secrets\.(\w+) \}\}$/);
        if (!secret) { assert(!/secrets\./.test(v), `${id}: ${k} reads a secret only as a whole value`); continue; }
        secretsSeen++;
        if (secret[1] === TOKEN_NAME) { assert(k === TOKEN_NAME && st.run.startsWith(`node launcher.mjs save ${J} `), `${id}: ${TOKEN_NAME} reaches only the save step`); continue; }
        assert.equal(KEY_NAMES[secret[1]], k, `${id}: ${secret[1]} is mapped to the name its script reads, ${KEY_NAMES[secret[1]]}`);
        assert(keys.includes(secret[1]), `${id}: the step that reads ${secret[1]} declares it with --keys, so a missing key stops the job`);
      }
      for (const name of keys) assert.equal(st.env.get(KEY_NAMES[name]), `\${{ secrets.${name} }}`, `${id}: --keys ${name} has its value in that step`);
    }
    const saveAt = runs.findIndex((l) => l.startsWith('node launcher.mjs save '));
    if (saveAt < 0) continue;
    const saveLine = runs[saveAt].match(/^node launcher\.mjs save (\S+) --message "([^"]+)" --paths ([^\n]*?)(?: --follow-ups ([^\n]*?))?( --keep-copy)?$/);
    assert(saveLine, `${id}/${job.name}: a well-formed save`);
    assert.equal(steps[saveAt].env.get(TOKEN_NAME), `\${{ secrets.${TOKEN_NAME} }}`, `${id}: the save step has the key`);
    assert.equal(runs.filter((l) => l.startsWith('node launcher.mjs save ')).length, 1, `${id}/${job.name}: one save`);
    assert.equal(Boolean(saveLine[5]), runs.length - saveAt - 2 > 0, `${id}/${job.name}: --keep-copy exactly when a step follows the save`);
    const paths = saveLine[3].trim().split(/\s+/), follows = (saveLine[4] || '').trim().split(/\s+/).filter(Boolean);
    saves.push({ J, paths, follows });
    assert.doesNotThrow(() => checkPaths(paths, J));
    assert(paths.some((p) => glob('public/**').test(p) || glob('public/**').test(`${p}/x.json`)), `${id}: the push starts Deploy`);
    for (const p of paths) {
      assert(glob('public/data/**').test(p.includes('.') ? p : `${p}/x`) || (EXTRA_SAVE_PATHS[J] || []).includes(p) && verify.ignore.includes(p), `${id}: saving ${p} does not start Verify`);
      for (const file of workflows.filter((f) => !['deploy.yml', 'verify.yml'].includes(f))) {
        const filter = pushPaths(read(`.github/workflows/${file}`));
        if (!filter?.paths) continue;
        assert(!filter.paths.some((g) => glob(g).test(p) || glob(g).test(`${p}/x.json`)), `${id}: saving ${p} would start ${file} by its push`);
      }
    }
    // What the job needs from main: its scripts, every path it saves (whole), and data that exists.
    same(SPARSE[J].scripts, scriptsRun(job.text), `${J}: .munshot/sparse.json names the scripts this job runs`);
    for (const p of paths) assert(SPARSE[J].data.includes(p) || SPARSE[J].data.includes(`${p}/`), `${J}: saves ${p}, so .munshot/sparse.json lists it whole`);
    for (const p of [...SPARSE[J].scripts, ...SPARSE[J].data]) assert(/[*?]/.test(p) ? tracked(p).length > 0 : fs.existsSync(path.join(ROOT, p)), `${J}: ${p} is on main`);
  }
  assert.equal(secretsSeen, (code.match(/secrets\./g) || []).length, `${id}: no secret outside a step's env`);
  same(saves.flatMap((x) => x.paths), ghAdds(gh), `${id}: saves exactly what the GitHub copy commits`);
  // Follow-ups: once, after the last save, every GitHub job that waits for this one there. Newsletter
  // processing is reached without a dispatch: its own timer checks every few minutes whether a brief is due.
  const follows = saves.flatMap((x) => x.follows);
  assert(saves.slice(0, -1).every((x) => !x.follows.length), `${id}: the follow-ups start after the last save, so they read every new file`);
  const timerReach = (f) => INDIRECT.has(f) && (() => { const t = istWeek(crons(read(`.github/workflows/${f}`)).size ? crons(read(`.github/workflows/${f}`)) : []); return t.length > 1 && t.every((x, i) => (i ? x - t[i - 1] : x + WEEK - t.at(-1)) <= 15); })();
  const indirect = (f) => INDIRECT.has(f) && (timerReach(f) || follows.some((g) => waitsFor(read(`.github/workflows/${g}`)).includes(nameOf(read(`.github/workflows/${g}`)))));
  same(follows, followersOf(nameOf(gh)).filter((f) => f !== 'deploy.yml' && !indirect(f)), `${id}: starts every GitHub job that follows "${nameOf(gh)}" there`);
  for (const f of follows) { assert(FOLLOW_UPS.includes(f)); followed.add(f); }
}
console.log(`PASS Munshot batch 2: ${BATCH2.length} jobs match their GitHub copies (scripts, settings, saved paths, follow-ups, timers in IST, ${Object.keys(SPLIT).length} long walks split into shorter runs at quiet hours); each key reaches only the step that reads it, under its GCR_ name`);
for (const f of followed) assert.match(read(`.github/workflows/${f}`), /^\s{2}workflow_dispatch:/m, `${f} can be started by a dispatch`);
assert(!FOLLOW_UPS.includes('newsletter-refresh.yml'), 'newsletter processing is woken through its workflow_run check, never dispatched');
// The README's rules for turning a GitHub timer off (*Turning a GitHub timer off*), held here so a later
// change to GITHUB_TIMER_OFF cannot break one of them quietly.
for (const [id, was] of Object.entries(GITHUB_TIMER_OFF)) {
  const gh = read(`.github/workflows/${id}.yml`);
  assert([...BATCH, ...BATCH2].includes(id), `${id}: only a job with a Munshot copy has its GitHub timer off`);
  assert(was.length, `${id}: the moments its GitHub timer fired at are recorded`);
  assert.match(gh, /^\s{2}workflow_dispatch:/m, `${id}: keeps its manual start as the backup (never "Disable workflow")`);
  // A job other jobs start (theme-tracker, private-company-news) goes off only together with its
  // workflow_run block and the Munshot follow-ups that start it, so its Munshot timer alone carries it.
  assert(!/^\s{2}workflow_run:/m.test(gh), `${id}: its GitHub timer is off, so no other GitHub job starts it either`);
  assert(!followed.has(`${id}.yml`), `${id}: its GitHub timer is off, so no Munshot save starts it on GitHub`);
}
assert.equal(Boolean(GITHUB_TIMER_OFF['rss-news-refresh']), Boolean(GITHUB_TIMER_OFF['market-news-refresh']), 'rss-news-refresh and market-news-refresh write the same news files: their GitHub timers go off together');
assert.equal(Boolean(GITHUB_TIMER_OFF['technicals-refresh']), Boolean(GITHUB_TIMER_OFF['price-move-verify']), 'technicals-refresh and price-move-verify write the same files: their GitHub timers go off together');
assert(!GITHUB_TIMER_OFF['technicals-refresh'] || !STAYS_ON_GITHUB['technicals-refresh'], 'technicals-refresh keeps its GitHub timer while market caps has no other home');
for (const id of KEPT_ON_GITHUB) assert(!GITHUB_TIMER_OFF[id] && crons(read(`.github/workflows/${id}.yml`)).size, `${id}: stays on GitHub, so its GitHub timer is never turned off`);
console.log(`PASS GitHub timers off at the owner's request: ${Object.keys(GITHUB_TIMER_OFF).length} jobs, each keeping its manual start, started by no other job and held to its old moments on Munshot; rss and market news off together; technicals and price moves still on.`);
// A dispatched follow-up runs as it would after a GitHub capture: each input it is sent is one the
// workflow declares, and publication health keeps its browser probe off for it.
for (const [file, inputs] of Object.entries(FOLLOW_UP_INPUTS)) {
  const text = read(`.github/workflows/${file}`);
  const declared = text.match(/^\s{2}workflow_dispatch:\s*\n\s{4}inputs:\s*\n((?:\s{6,}.*\n)+)/m)?.[1] || '';
  for (const name of Object.keys(inputs)) assert.match(declared, new RegExp(`^\\s{6}${name}:`, 'm'), `${file} declares ${name}`);
}
{
  const health = read('.github/workflows/news-publication-health.yml');
  const heavy = [...health.matchAll(/^\s+- name: (?:Install pinned read-only delivery probe runtime|Verify retained portfolio stories reach News and Alerts)\n(?:\s+#.*\n)*\s+if: (.*)$/gm)].map((m) => m[1]);
  assert.equal(heavy.length, 2, 'both browser-probe steps found');
  for (const condition of heavy) assert.match(condition, /github\.event_name != 'workflow_run' && !inputs\.after_capture$/, 'the browser probe stays off after a capture');
}
console.log(`PASS Munshot copies: ${BATCH.length} jobs match their GitHub copies (timer moments in IST, scripts, saved paths, follow-ups); the key reaches only the save step; Deploy starts from the push and Verify does not`);

// ---------------------------------------------------------------------------------------------
// 3. A GitHub copy whose timer is removed is not judged on its run history
// ---------------------------------------------------------------------------------------------
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'munshot-catalog-'));
  fs.writeFileSync(path.join(dir, 'moved.yml'), 'name: Moved job\non:\n  workflow_dispatch:\njobs: {}\n');
  fs.writeFileSync(path.join(dir, 'kept.yml'), 'name: Kept job\non:\n  schedule:\n    - cron: "20 * * * *"\n  workflow_dispatch:\njobs: {}\n');
  assert.deepEqual(workflowCatalog(dir).map((w) => w.file), ['kept.yml'], 'a job kept only as a manual backup raises no "overdue" alarm');
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------------------------
// 4. The shared steps, against throwaway repositories
// ---------------------------------------------------------------------------------------------
const KEY = ['github', 'pat', 'TESTKEY_0123456789abcdefghij'].join('_'); // a fake key, built at run time so no scanner mistakes it for a real one
const sh = (cwd, args) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const write = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'munshot-save-'));
const bare = path.join(tmp, 'remote.git'), remote = `file://${bare}`;
spawnSync('git', ['init', '--quiet', '--bare', '-b', 'main', bare]);
// Serve partial clones, as GitHub does, so save's clone without file contents is the one tested.
spawnSync('git', ['--git-dir', bare, 'config', 'uploadpack.allowFilter', 'true']);
const seed = path.join(tmp, 'seed');
fs.mkdirSync(seed);
sh(seed, ['init', '--quiet', '-b', 'main']);
write(seed, 'scripts/x.mjs', '');
write(seed, '.munshot/job.mjs', '');
write(seed, 'public/data/a.json', '{"v":1}');
write(seed, 'public/data/dir/b.json', '{"v":1}');
write(seed, 'public/data/dir/old.json', '{"v":1}');
sh(seed, ['add', '-A']); sh(seed, ['commit', '--quiet', '-m', 'seed']); sh(seed, ['push', '--quiet', remote, 'HEAD:refs/heads/main']);
const clone = (name) => { const dir = path.join(tmp, name); spawnSync('git', ['clone', '--quiet', remote, dir]); return dir; };
// Munshot's layout: one stored copy of the repository, and each run a git worktree of it.
const store = path.join(tmp, 'store.git'), work = path.join(tmp, 'work');
assert.equal(spawnSync('git', ['clone', '--quiet', '--bare', remote, store]).status, 0);
sh(tmp, ['--git-dir', store, 'worktree', 'add', '--quiet', '--detach', work, 'main']);
assert.match(fs.readFileSync(path.join(work, '.git'), 'utf8'), /^gitdir: /, 'the checkout is a worktree, not a clone');
const other = clone('other');
const tempRoot = path.join(tmp, 'temp-root');
fs.mkdirSync(tempRoot);
// Every file of the stored copy, worktree records included, by content.
const storeState = () => {
  const out = {};
  const walk = (dir) => { for (const name of fs.readdirSync(dir).sort()) { const p = path.join(dir, name); const st = fs.lstatSync(p);
    if (st.isDirectory()) walk(p); else out[path.relative(store, p)] = st.isSymbolicLink() ? `link:${fs.readlinkSync(p)}` : createHash('sha256').update(fs.readFileSync(p)).digest('hex'); } };
  walk(store);
  return out;
};
let checkedSaves = 0;
// save, and then: the stored copy is exactly as it was (no fetch, no shallow file, no new object or
// ref, the worktree's index and HEAD unchanged) and the temporary clone is gone. Rejections included.
const saveIn = async (o) => {
  const before = storeState(), head = sh(work, ['rev-parse', 'HEAD']);
  try { return await save(job, o); } finally {
    assert.deepEqual(storeState(), before, 'save leaves the stored copy exactly as it was');
    assert.equal(sh(work, ['rev-parse', 'HEAD']), head, "save does not move the run's checkout");
    assert.deepEqual(fs.readdirSync(tempRoot), [], 'the temporary clone is deleted');
    checkedSaves++;
  }
};
const remoteFile = (file) => spawnSync('git', ['--git-dir', bare, 'show', `main:${file}`], { encoding: 'utf8' });
const tip = () => spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main'], { encoding: 'utf8' }).stdout.trim();
const sync = (dir) => { sh(dir, ['fetch', '--quiet', remote, 'main']); sh(dir, ['checkout', '--quiet', '--detach', '--force', 'FETCH_HEAD']); sh(dir, ['clean', '-fdq', 'public']); };
const lines = []; const log = (line) => lines.push(String(line));
const calls = [];
const ok = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }); };
const job = 'test-job';
const env = { ...process.env, GCR_GITHUB_TOKEN: KEY };
const opts = (extra = {}) => ({ cwd: work, remote, env, log, fetcher: ok, sleep: async () => {}, tempRoot, message: 'Test refresh',
  paths: ['public/data/a.json', 'public/data/dir'], followUps: ['alert-pool-refresh.yml'], ...extra });
const prep = async () => prepare(job, { cwd: work, log, nodeInstaller: async () => assert.fail('Node 22 is already here') });

await prep();
// a missing key stops the run and saves nothing
await assert.rejects(saveIn(opts({ env: { ...process.env, GCR_GITHUB_TOKEN: '' } })), /GCR_GITHUB_TOKEN is not set.*nothing was saved/);
// nothing changed: nothing pushed, nothing started
assert.deepEqual(await saveIn(opts()), { saved: false, reason: 'unchanged' });
assert.equal(calls.length, 0);
// a change lands on main, with the job named in the commit, and starts its follow-ups
write(work, 'public/data/a.json', '{"v":2}');
const before = tip();
const saved = await saveIn(opts());
assert.equal(saved.saved, true);
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":2}');
assert.equal(spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main^'], { encoding: 'utf8' }).stdout.trim(), before, 'one commit on top of main');
assert.match(spawnSync('git', ['--git-dir', bare, 'log', '-1', '--format=%B', 'main'], { encoding: 'utf8' }).stdout, /^Test refresh \(\d{4}-\d\d-\d\d \d\d:\d\d UTC\)\n\nMunshot-Job: test-job/);
assert.equal(calls.length, 1);
assert.equal(calls[0].url, 'https://api.github.com/repos/techmuns/Glow-Central-Research/actions/workflows/alert-pool-refresh.yml/dispatches');
assert.equal(calls[0].init.headers.authorization, `Bearer ${KEY}`);
assert.deepEqual(JSON.parse(calls[0].init.body), { ref: 'main' });

// another writer saved a different file first: this run's change is rebuilt on top of theirs
sync(work); await prep();
write(other, 'public/data/dir/other.json', '{"from":"other"}'); sync(other);
write(other, 'public/data/elsewhere.json', '{"from":"other"}'); sh(other, ['add', '-A']); sh(other, ['commit', '--quiet', '-m', 'other']); sh(other, ['push', '--quiet', remote, 'HEAD:refs/heads/main']);
const theirs = tip();
write(work, 'public/data/a.json', '{"v":3}');
assert.equal((await saveIn(opts())).saved, true);
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":3}');
assert.equal(remoteFile('public/data/elsewhere.json').stdout, '{"from":"other"}', "the other writer's file is kept");
assert.equal(spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main^'], { encoding: 'utf8' }).stdout.trim(), theirs);

// another writer saved one of THIS job's files first: nothing is saved over it
sync(work); await prep(); sync(other);
write(other, 'public/data/a.json', '{"v":"other"}'); sh(other, ['add', '-A']); sh(other, ['commit', '--quiet', '-m', 'other a']); sh(other, ['push', '--quiet', remote, 'HEAD:refs/heads/main']);
write(work, 'public/data/a.json', '{"v":4}');
await assert.rejects(saveIn(opts()), /Nothing was saved: main changed 1 of this job's files.*Nothing was overwritten/);
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":"other"}');

// empty or unreadable output never replaces good data
for (const bad of ['', '{"v":', 'null-ish not json']) {
  sync(work); await prep();
  write(work, 'public/data/a.json', bad);
  await assert.rejects(saveIn(opts()), /a\.json is empty or unreadable; the committed copy is kept/);
}
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":"other"}');
// a listed file may not vanish; files inside a listed directory may be pruned
sync(work); await prep();
fs.rmSync(path.join(work, 'public/data/a.json'));
await assert.rejects(saveIn(opts()), /the capture removed public\/data\/a\.json/);
sync(work); await prep();
fs.rmSync(path.join(work, 'public/data/dir/old.json')); write(work, 'public/data/dir/b.json', '{"v":2}');
assert.equal((await saveIn(opts())).saved, true);
assert.equal(remoteFile('public/data/dir/old.json').status, 128, 'a pruned file inside a listed directory is removed');
assert.equal(remoteFile('public/data/dir/b.json').stdout, '{"v":2}');
sync(work); await prep();
fs.rmSync(path.join(work, 'public/data/dir'), { recursive: true });
await assert.rejects(saveIn(opts()), /left public\/data\/dir with no files; the committed copy is kept/);
assert.equal(remoteFile('public/data/dir/b.json').stdout, '{"v":2}');
// only data paths, and only the allowed follow-ups
for (const p of ['scripts/x.mjs', 'public/data/../x.json', 'public/js/app.js', 'public/data//x.json', '/public/data/a.json']) assert.throws(() => checkPaths([p]), /only data under public\/data/);
await assert.rejects(saveIn(opts({ followUps: ['deploy.yml'] })), /Refusing to start deploy\.yml/);

// a source that refused this runner: later steps do nothing and nothing is saved
sync(work); await prep();
assert.equal(run(job, 'exit 2', { cwd: work, sourceRefused: 2, log }), 0);
assert.equal(run(job, 'echo changed > public/data/a.json', { cwd: work, log }), 0);
assert.equal(fs.readFileSync(path.join(work, 'public/data/a.json'), 'utf8'), '{"v":"other"}', 'the later step did not run');
assert.deepEqual(await saveIn(opts()), { saved: false, reason: 'source-refused' });
// a partial read continues to the save; a real failure stops the job; the key never reaches a capture
await prep();
assert.equal(run(job, 'exit 2', { cwd: work, partial: 2, log }), 0);
assert(!fs.existsSync(path.join(stateDir(work, job), 'source-refused')));
assert.equal(run(job, 'exit 1', { cwd: work, sourceRefused: 2, log }), 1);
process.env.GCR_GITHUB_TOKEN = KEY;
assert.equal(run(job, 'test -z "${GCR_GITHUB_TOKEN:-}"', { cwd: work, log }), 0, 'a collecting step never sees the key');
delete process.env.GCR_GITHUB_TOKEN;
assert.equal(cleanEnv({ GCR_GITHUB_TOKEN: 'x', gcr_github_token: 'y', PATH: '/bin' }, work).GCR_GITHUB_TOKEN, undefined);

// a checkout that is not main's tip adds only this run's data to main, never its own commits
sync(work); await prep(); sync(work);
write(work, 'scripts/unmerged.mjs', 'export {}'); sh(work, ['add', '-A']); sh(work, ['commit', '--quiet', '-m', 'unmerged code']);
await prep();
const mainBefore = tip();
write(work, 'public/data/a.json', '{"v":5}');
assert.equal((await saveIn(opts())).saved, true);
assert.equal(remoteFile('scripts/unmerged.mjs').status, 128, 'the unmerged commit stays off main');
assert.equal(spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main^'], { encoding: 'utf8' }).stdout.trim(), mainBefore);

// publication health is started as a capture's light check, not as a person's full request
sync(work); await prep();
write(work, 'public/data/a.json', '{"v":5.5}');
calls.length = 0;
assert.equal((await saveIn(opts({ followUps: ['news-publication-health.yml', 'news-recovery.yml'] }))).saved, true);
assert.deepEqual(calls.map((c) => JSON.parse(c.init.body)), [{ ref: 'main', inputs: { after_capture: 'true' } }, { ref: 'main' }]);
await assert.rejects(saveIn(opts({ followUps: ['newsletter-refresh.yml'] })), /Refusing to start newsletter-refresh\.yml/);

// a follow-up GitHub refuses: the data is saved and the run still fails, naming the permission
sync(work); await prep();
write(work, 'public/data/a.json', '{"v":6}');
await assert.rejects(saveIn(opts({ fetcher: async () => new Response(null, { status: 403 }) })), /data is saved, but 1 follow-up.*Actions: read and write/);
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":6}');

// the command line, without a key: exit 1, a clear message, and no key in the output
sync(work); await prep();
const cli = spawnSync(process.execPath, [path.join(ROOT, '.munshot/job.mjs'), 'save', job, '--message', 'Test', '--paths', 'public/data/a.json'],
  { cwd: work, encoding: 'utf8', env: { ...process.env, GCR_GITHUB_TOKEN: '' } });
assert.equal(cli.status, 1);
assert.match(cli.stdout, /GCR_GITHUB_TOKEN is not set/);
assert(!lines.join('\n').includes(KEY) && !cli.stdout.includes(KEY) && !cli.stderr.includes(KEY), 'the key never reaches the log');

// a Node download whose checksum does not match the pinned one installs nothing
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'munshot-node-'));
  await assert.rejects(installNode({ cwd: dir, arch: 'x64', log, fetcher: async () => new Response('not the node release') }), /SHA-256 does not match/);
  assert(!fs.existsSync(path.join(dir, '.munshot/.tools/bin/node')));
  await assert.rejects(installNode({ cwd: dir, arch: 'ppc64', log, fetcher: ok }), /No pinned Node 22 build/);
  assert.match(NODE.builds.x64.sha256, /^[0-9a-f]{64}$/);
  fs.rmSync(dir, { recursive: true, force: true });
}
// Batch 2 — keys. A step names the keys it reads (--keys); each reaches only that step, under the name
// its script reads; no GCR_ name reaches a step; a missing one stops the run before anything is
// collected and save refuses; an unknown one is refused; the value never reaches the log.
{
  sync(work); await prep();
  const keyEnv = { ...process.env, MUNS_TOKEN: KEY, CLAUDE_KEY: KEY, SCREENER_USERNAME: KEY, GCR_MUNS_TOKEN: KEY, GCR_GITHUB_TOKEN: KEY };
  const se = stepEnv(job, { cwd: work, env: keyEnv, keys: ['GCR_MUNS_TOKEN'] });
  assert.equal(se.MUNS_TOKEN, KEY, 'the declared key reaches its step');
  assert.equal(se.CLAUDE_KEY, undefined, 'an undeclared key does not');
  assert.equal(se.SCREENER_USERNAME, undefined);
  assert(!Object.keys(se).some((k) => /^GCR_/i.test(k)), 'no GCR_ name reaches a step');
  assert.equal(run(job, 'test "$MUNS_TOKEN" = "$WANT" && test -z "${CLAUDE_KEY:-}${GCR_MUNS_TOKEN:-}${GCR_GITHUB_TOKEN:-}"', { cwd: work, keys: ['GCR_MUNS_TOKEN'], env: { ...keyEnv, WANT: KEY }, log }), 0);
  assert.equal(run(job, 'test -z "${MUNS_TOKEN:-}"', { cwd: work, env: keyEnv, log }), 0, 'a step that declares no key gets none');
  assert.throws(() => run(job, 'true', { cwd: work, keys: ['GCR_SOMETHING_ELSE'], env: keyEnv, log }), /Unknown key GCR_SOMETHING_ELSE/);
  assert.deepEqual(Object.keys(KEY_NAMES).sort(), ['GCR_CLAUDE_KEY', 'GCR_MUNS_TOKEN', 'GCR_SCREENER_PASSWORD', 'GCR_SCREENER_USERNAME'], 'only the names the owner gave');
  assert.throws(() => run(job, 'echo collected > public/data/a.json', { cwd: work, keys: ['GCR_SCREENER_USERNAME', 'GCR_SCREENER_PASSWORD'], env: { ...process.env, SCREENER_USERNAME: KEY, SCREENER_PASSWORD: ' ' }, log }),
    /GCR_SCREENER_PASSWORD is not saved in Munshot \(this step reads SCREENER_PASSWORD\), so the step did not run and nothing is saved/);
  const kept = fs.readFileSync(path.join(work, 'public/data/a.json'), 'utf8');
  assert.equal(run(job, 'echo collected > public/data/a.json', { cwd: work, log }), 0);
  assert.equal(fs.readFileSync(path.join(work, 'public/data/a.json'), 'utf8'), kept, 'nothing runs after a missing key');
  await assert.rejects(saveIn(opts()), /Nothing was saved: GCR_SCREENER_PASSWORD is not saved in Munshot/);
  assert(!lines.join('\n').includes(KEY), 'no key value reaches the log');
}
// Batch 2 — --may-fail is the GitHub copy's continue-on-error; --keep-going lets the job save what was
// read and then fail naming the step; a step that fails without either stops the job.
{
  sync(work); await prep();
  assert.equal(run(job, 'exit 3', { cwd: work, mayFail: true, log }), 0);
  assert.match(lines.at(-1), /::warning::This step failed \(exit 3\)/);
  assert.deepEqual(failedSteps(job, { cwd: work }), []);
  assert.doesNotThrow(() => finishSave(job, { cwd: work }));
  assert.equal(run(job, 'exit 4', { cwd: work, keepGoing: true, log }), 0);
  assert.equal(run(job, 'exit 5', { cwd: work, log }), 5, 'a plain step that fails still stops the job');
  write(work, 'public/data/a.json', '{"v":7}');
  assert.equal((await saveIn(opts())).saved, true, 'what was read is saved');
  assert.throws(() => finishSave(job, { cwd: work }), /What was read is saved, but 1 step\(s\) failed this run: exit 4 \(exit 4\)/, 'and the run then fails');
  assert.throws(() => run(job, 'true', { cwd: work, keys: ['GCR_MUNS_TOKEN'], mayFail: true, env: { ...process.env, MUNS_TOKEN: '' }, log }), /GCR_MUNS_TOKEN is not saved/, '--may-fail never covers a missing key');
}
// Batch 2 — saved paths outside public/data: only the funnel job's two checkpoints, only for that job.
assert.doesNotThrow(() => checkPaths(['scripts/fixtures/funnel-universe-rich.json', 'public/data/funnel-fundamentals.json'], 'funnel-universe-refresh'));
assert.throws(() => checkPaths(['scripts/fixtures/funnel-universe-rich.json'], 'metric-history-refresh'), /only data under public\/data/);
assert.throws(() => checkPaths(['scripts/fixtures/tracked-universe.csv']), /only data under public\/data/);
// Batch 2 — the browser: installed beside the launcher's copy (deleted with it), never inside the
// checkout; the pinned version; root for Debian's libraries; no read guard in the installer; the step
// finds it through PLAYWRIGHT_ROOT.
{
  assert.throws(() => browserRoot(work), /only beside the launcher's temporary copy/);
  const copy = path.join(tmp, 'glow-munshot-browser-test'), repo = path.join(copy, 'repo');
  fs.mkdirSync(path.join(repo, '.munshot', '.state', job), { recursive: true });
  assert.equal(browserRoot(repo), path.join(copy, 'browser'));
  assert.throws(() => installPlaywright({ cwd: repo, job, log, isRoot: () => false, spawn: () => assert.fail('nothing runs') }), /needs root/);
  const spawned = [];
  const stub = (command, args, o) => { spawned.push({ command, args, env: o.env, cwd: o.cwd }); return { status: 0 }; };
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS || ''} --import=data:,`; process.env.GLOW_SPARSE_ROOT = repo;
  try { assert.equal(installPlaywright({ cwd: repo, job, log, isRoot: () => true, spawn: stub }), 'installed'); } finally { delete process.env.GLOW_SPARSE_ROOT; process.env.NODE_OPTIONS = process.env.NODE_OPTIONS.replace(' --import=data:,', '').trim() || undefined; if (!process.env.NODE_OPTIONS) delete process.env.NODE_OPTIONS; }
  assert.deepEqual(spawned[0].args, ['install', '--prefix', path.join(copy, 'browser'), '--no-save', '--package-lock=false', `playwright@${PLAYWRIGHT.version}`]);
  assert.deepEqual(spawned[1].args.slice(1), ['install', '--with-deps', 'chromium']);
  for (const s of spawned) { assert(!('NODE_OPTIONS' in s.env) && !Object.keys(s.env).some((k) => k.startsWith('GLOW_SPARSE_')), 'the installers run without the read guard'); assert(!s.cwd.startsWith(repo), 'never inside the checkout'); }
  assert.equal(PLAYWRIGHT.version, '1.62.1', 'the version the GitHub copies pin');
  const step = stepEnv(job, { cwd: repo, env: process.env });
  assert.equal(step.PLAYWRIGHT_ROOT, path.join(copy, 'browser', 'node_modules', 'playwright'));
  assert.equal(step.PLAYWRIGHT_BROWSERS_PATH, path.join(copy, 'browser', 'ms-playwright'));
  let asked = 0; setBrowserInstaller(() => { asked++; return 'stub'; });
  try { await prepare(job, { cwd: work, log, needs: ['playwright'], nodeInstaller: async () => assert.fail('Node 22 is here') }); } finally { setBrowserInstaller(null); }
  assert.equal(asked, 1, 'prepare installs the browser only when asked');
  await prep();
}
// The stored copy was never made shallow, and Munshot's own next fetch is an ordinary one.
assert(checkedSaves >= 15, `every save was checked against the stored copy (${checkedSaves})`);
assert.equal(sh(work, ['rev-parse', '--is-shallow-repository']), 'false', 'the stored copy is not shallow');
assert(!fs.existsSync(path.join(store, 'shallow')));
const next = spawnSync('git', ['--git-dir', store, 'fetch', remote, 'main:refs/heads/main'], { encoding: 'utf8' });
assert.equal(next.status, 0, next.stderr);
assert.doesNotMatch(next.stderr, /forced update/, "Munshot's next fetch is a fast-forward");
fs.rmSync(tmp, { recursive: true, force: true });
console.log('PASS Munshot save, from a worktree of a stored copy that is left byte for byte unchanged: missing key, no change, a saved change, another writer before and on the same files, empty or unreadable output, data paths only, a vanished file, a refused source, a checkout off main, a refused follow-up, a listed directory emptied, a checked Node download, and the key never logged; each save in a temporary clone that is deleted');
