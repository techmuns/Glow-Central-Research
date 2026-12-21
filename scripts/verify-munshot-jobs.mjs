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
import { save, run, prepare, installNode, cleanEnv, checkPaths, FOLLOW_UPS, FOLLOW_UP_INPUTS, NODE, stateDir } from '../.munshot/job.mjs';
import { workflowCatalog } from './check-workflow-health.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BATCH = ['rss-news-refresh', 'market-news-refresh', 'private-deals-refresh', 'private-company-news', 'private-company-profiles',
  'sector-kpis-refresh', 'fundamentals-refresh', 'fpi-activity-refresh', 'sheet-history-refresh',
  'nse-announcements-refresh', 'framework-ideas-archive', 'dcf-dash-sync', 'theme-tracker'];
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
      const value = entry[2].trim();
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
assert.deepEqual(verify.ignore, ['public/data/**'], 'a data-only push does not start the full Verify suite');
assert.deepEqual(fs.readdirSync(path.join(ROOT, JOBS)).sort(), BATCH.map((id) => `${id}.yml`).sort(), 'one Munshot job per batch-1 job, and no other');
assert(!fs.existsSync(path.join(ROOT, '.munshot/workflows')), 'main holds no Munshot job outside munshot-launcher/');
// The two READMEs say where the jobs start, and never to start one from this repository's branches.
for (const doc of ['.munshot/README.md', 'munshot-launcher/README.md']) {
  const text = read(doc);
  assert.match(text, /techmuns\/glow-central-munshot`?, branch `?main/, `${doc}: names the small repository the jobs start from`);
  assert.match(text, /cop(?:y|ied) (?:it )?(?:to `techmuns\/glow-central-munshot` |there )by hand/, `${doc}: says a launcher change is copied there by hand`);
  assert(!/schedule the job from the branch|scheduled \*\*here\*\*|history is about 72 GB/i.test(text), `${doc}: no longer says to schedule jobs on the launcher branch`);
}
for (const id of KEPT_ON_GITHUB) assert(!BATCH.includes(id) && fs.existsSync(path.join(ROOT, `.github/workflows/${id}.yml`)), `${id} stays on GitHub`);
assert.deepEqual(Object.keys(SPARSE).sort(), [...BATCH].sort(), 'every job, and no other, lists what it needs from main');
const followed = new Set();
for (const id of BATCH) {
  const gh = read(`.github/workflows/${id}.yml`), mu = read(`${JOBS}/${id}.yml`);
  assert.match(mu, /^\s+runs-on: \[self-hosted, linux, muns\]$/m, `${id}: runs on the Munshot runner`);
  // Where it is started: the small repository, never this one (Munshot downloads every branch).
  assert.match(mu, /^# Started on Munshot from the small private repository techmuns\/glow-central-munshot \(branch main\),$/m, `${id}: says Munshot starts it from techmuns/glow-central-munshot`);
  assert(!/scheduled on the small branch|history is about 72 GB/i.test(mu), `${id}: no longer says it is scheduled on the launcher branch`);
  assert.match(mu, /^\s{2}workflow_dispatch:\s*$/m, `${id}: can be started by hand`);
  assert.match(gh, /^\s{2}workflow_dispatch:/m, `${id}: the GitHub copy keeps its manual start as the backup`);
  assert(crons(gh).size, `${id}: the GitHub timer stays on in this change`);
  if ([...crons(gh)].every((c) => c.trim().split(/\s+/)[1] === '*')) {
    same(crons(mu), crons(gh), `${id}: hourly, at the same minute past each hour as the GitHub copy`);
    assert.match(mu, /^\s+# Hourly, at the same minute past each hour/m, `${id}: says how its timer is read`);
  } else {
    same(istAsUtc(crons(mu)), utcMoments(crons(gh)), `${id}: fires at the same moments as the GitHub timer (Munshot reads IST, GitHub UTC)`);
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
for (const f of followed) assert.match(read(`.github/workflows/${f}`), /^\s{2}workflow_dispatch:/m, `${f} can be started by a dispatch`);
assert(!FOLLOW_UPS.includes('newsletter-refresh.yml'), 'newsletter processing is woken through its workflow_run check, never dispatched');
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
// The stored copy was never made shallow, and Munshot's own next fetch is an ordinary one.
assert(checkedSaves >= 15, `every save was checked against the stored copy (${checkedSaves})`);
assert.equal(sh(work, ['rev-parse', '--is-shallow-repository']), 'false', 'the stored copy is not shallow');
assert(!fs.existsSync(path.join(store, 'shallow')));
const next = spawnSync('git', ['--git-dir', store, 'fetch', remote, 'main:refs/heads/main'], { encoding: 'utf8' });
assert.equal(next.status, 0, next.stderr);
assert.doesNotMatch(next.stderr, /forced update/, "Munshot's next fetch is a fast-forward");
fs.rmSync(tmp, { recursive: true, force: true });
console.log('PASS Munshot save, from a worktree of a stored copy that is left byte for byte unchanged: missing key, no change, a saved change, another writer before and on the same files, empty or unreadable output, data paths only, a vanished file, a refused source, a checkout off main, a refused follow-up, a listed directory emptied, a checked Node download, and the key never logged; each save in a temporary clone that is deleted');
