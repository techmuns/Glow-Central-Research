#!/usr/bin/env node
// The Munshot Actions copies of batch-1 jobs (.munshot/workflows/) and their shared steps
// (.munshot/job.mjs), checked offline:
//   1. each copy runs the same scripts on the same timer as its GitHub copy, saves exactly the same
//      paths, starts on GitHub every job that follows the GitHub copy there (Deploy through the push
//      itself), and holds GCR_GITHUB_TOKEN in its save step and nowhere else;
//   2. a push of those paths starts Deploy and does not start the full Verify suite;
//   3. a GitHub copy whose timer is removed is no longer judged by the scheduler watchdog;
//   4. save, run and the Node download, against throwaway git repositories and stub requests:
//      a missing key, no change, a change, another writer's unrelated and overlapping saves, empty or
//      unreadable output, paths outside public/data, a vanished file, a refused source, a checkout
//      that is not main's tip, a follow-up GitHub refuses, and a key that never reaches the log.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { save, run, prepare, installNode, cleanEnv, checkPaths, FOLLOW_UPS, FOLLOW_UP_INPUTS, NODE, stateDir } from '../.munshot/job.mjs';
import { workflowCatalog } from './check-workflow-health.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BATCH = ['rss-news-refresh', 'market-news-refresh', 'private-deals-refresh', 'private-company-news', 'private-company-profiles',
  'private-market-funding-copy', 'sector-kpis-refresh', 'fundamentals-refresh', 'fpi-activity-refresh', 'sheet-history-refresh',
  'nse-announcements-refresh', 'framework-ideas-archive', 'dcf-dash-sync', 'theme-tracker'];
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const crons = (text) => new Set([...text.matchAll(/^\s+-\s+cron:\s*["']([^"']+)["']/gm)].map((m) => m[1]));
const scriptsRun = (text) => new Set([...text.matchAll(/\bnode\s+(?:--[\w=-]+\s+)*(scripts\/[\w./-]+\.mjs)/g)].map((m) => m[1]).filter((s) => s !== 'scripts/request-follow-ups.mjs'));
const nameOf = (text) => text.match(/^name:\s*["']?(.+?)["']?\s*$/m)[1];
const groupOf = (text) => text.match(/^concurrency:\s*\n\s+group:\s*(\S+)/m)?.[1];
const same = (a, b, label) => assert.deepEqual([...a].sort(), [...b].sort(), label);
const INDIRECT = new Set(['newsletter-refresh.yml']);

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
assert.deepEqual(fs.readdirSync(path.join(ROOT, '.munshot/workflows')).sort(), BATCH.map((id) => `${id}.yml`).sort(), 'one Munshot copy per batch-1 job, and no other');
const followed = new Set();
for (const id of BATCH) {
  const gh = read(`.github/workflows/${id}.yml`), mu = read(`.munshot/workflows/${id}.yml`);
  assert.match(mu, /^\s+runs-on: \[self-hosted, linux, muns\]$/m, `${id}: runs on the Munshot runner`);
  assert.match(mu, /^\s{2}workflow_dispatch:\s*$/m, `${id}: can be started by hand`);
  assert.match(gh, /^\s{2}workflow_dispatch:/m, `${id}: the GitHub copy keeps its manual start as the backup`);
  same(crons(mu), crons(gh), `${id}: the same timer as the GitHub copy`);
  assert(crons(gh).size, `${id}: the GitHub timer stays on in this change`);
  same(scriptsRun(mu), scriptsRun(gh), `${id}: the same scripts as the GitHub copy`);
  assert.equal(groupOf(mu), groupOf(gh), `${id}: the same one-at-a-time group`);
  assert.equal(nameOf(mu), `${nameOf(gh)} (Munshot)`);
  const saveLine = mu.match(/run: node \.munshot\/job\.mjs save (\S+) --message "([^"]+)" --paths ([^\n]*?)(?: --follow-ups ([^\n]*))?$/m);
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
  assert.match(mu, /env:\n\s+GCR_GITHUB_TOKEN: \$\{\{ secrets\.GCR_GITHUB_TOKEN \}\}\n\s+run: node \.munshot\/job\.mjs save /, `${id}: the key goes only to the save step`);
  assert.equal(code.match(/secrets\./g).length, 1, `${id}: no other secret`);
  assert(!/github\.token|CLOUDFLARE|bseindia/i.test(mu), `${id}: no runner token, no Cloudflare key, no BSE`);
  for (const run of mu.matchAll(/^\s+run: (.*)$/gm)) assert.match(run[1], /^node \.munshot\/job\.mjs (?:prepare|run|save) /, `${id}: every step goes through the shared script`);
  assert.equal(mu.match(/job\.mjs prepare /g).length, 1);
  assert(mu.indexOf('job.mjs prepare') < mu.indexOf('job.mjs run'), `${id}: prepare comes first`);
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
console.log(`PASS Munshot copies: ${BATCH.length} jobs match their GitHub copies (timer, scripts, saved paths, follow-ups); the key reaches only the save step; Deploy starts from the push and Verify does not`);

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
const work = clone('work'), other = clone('other');
const remoteFile = (file) => spawnSync('git', ['--git-dir', bare, 'show', `main:${file}`], { encoding: 'utf8' });
const tip = () => spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main'], { encoding: 'utf8' }).stdout.trim();
const sync = (dir) => { sh(dir, ['fetch', '--quiet', remote, 'main']); sh(dir, ['checkout', '--quiet', '--detach', '--force', 'FETCH_HEAD']); sh(dir, ['clean', '-fdq', 'public']); };
const lines = []; const log = (line) => lines.push(String(line));
const calls = [];
const ok = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }); };
const job = 'test-job';
const env = { ...process.env, GCR_GITHUB_TOKEN: KEY };
const opts = (extra = {}) => ({ cwd: work, remote, env, log, fetcher: ok, sleep: async () => {}, message: 'Test refresh',
  paths: ['public/data/a.json', 'public/data/dir'], followUps: ['alert-pool-refresh.yml'], ...extra });
const prep = async () => prepare(job, { cwd: work, log, nodeInstaller: async () => assert.fail('Node 22 is already here') });

await prep();
// a missing key stops the run and saves nothing
await assert.rejects(save(job, opts({ env: { ...process.env, GCR_GITHUB_TOKEN: '' } })), /GCR_GITHUB_TOKEN is not set.*nothing was saved/);
// nothing changed: nothing pushed, nothing started
assert.deepEqual(await save(job, opts()), { saved: false, reason: 'unchanged' });
assert.equal(calls.length, 0);
// a change lands on main, with the job named in the commit, and starts its follow-ups
write(work, 'public/data/a.json', '{"v":2}');
const before = tip();
const saved = await save(job, opts());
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
assert.equal((await save(job, opts())).saved, true);
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":3}');
assert.equal(remoteFile('public/data/elsewhere.json').stdout, '{"from":"other"}', "the other writer's file is kept");
assert.equal(spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main^'], { encoding: 'utf8' }).stdout.trim(), theirs);

// another writer saved one of THIS job's files first: nothing is saved over it
sync(work); await prep(); sync(other);
write(other, 'public/data/a.json', '{"v":"other"}'); sh(other, ['add', '-A']); sh(other, ['commit', '--quiet', '-m', 'other a']); sh(other, ['push', '--quiet', remote, 'HEAD:refs/heads/main']);
write(work, 'public/data/a.json', '{"v":4}');
await assert.rejects(save(job, opts()), /Nothing was saved: main changed 1 of this job's files.*Nothing was overwritten/);
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":"other"}');

// empty or unreadable output never replaces good data
for (const bad of ['', '{"v":', 'null-ish not json']) {
  sync(work); await prep();
  write(work, 'public/data/a.json', bad);
  await assert.rejects(save(job, opts()), /a\.json is empty or unreadable; the committed copy is kept/);
}
assert.equal(remoteFile('public/data/a.json').stdout, '{"v":"other"}');
// a listed file may not vanish; files inside a listed directory may be pruned
sync(work); await prep();
fs.rmSync(path.join(work, 'public/data/a.json'));
await assert.rejects(save(job, opts()), /the capture removed public\/data\/a\.json/);
sync(work); await prep();
fs.rmSync(path.join(work, 'public/data/dir/old.json')); write(work, 'public/data/dir/b.json', '{"v":2}');
assert.equal((await save(job, opts())).saved, true);
assert.equal(remoteFile('public/data/dir/old.json').status, 128, 'a pruned file inside a listed directory is removed');
assert.equal(remoteFile('public/data/dir/b.json').stdout, '{"v":2}');
// only data paths, and only the allowed follow-ups
for (const p of ['scripts/x.mjs', 'public/data/../x.json', 'public/js/app.js', 'public/data//x.json', '/public/data/a.json']) assert.throws(() => checkPaths([p]), /only data under public\/data/);
await assert.rejects(save(job, opts({ followUps: ['deploy.yml'] })), /Refusing to start deploy\.yml/);

// a source that refused this runner: later steps do nothing and nothing is saved
sync(work); await prep();
assert.equal(run(job, 'exit 2', { cwd: work, sourceRefused: 2, log }), 0);
assert.equal(run(job, 'echo changed > public/data/a.json', { cwd: work, log }), 0);
assert.equal(fs.readFileSync(path.join(work, 'public/data/a.json'), 'utf8'), '{"v":"other"}', 'the later step did not run');
assert.deepEqual(await save(job, opts()), { saved: false, reason: 'source-refused' });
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
assert.equal((await save(job, opts())).saved, true);
assert.equal(remoteFile('scripts/unmerged.mjs').status, 128, 'the unmerged commit stays off main');
assert.equal(spawnSync('git', ['--git-dir', bare, 'rev-parse', 'main^'], { encoding: 'utf8' }).stdout.trim(), mainBefore);

// publication health is started as a capture's light check, not as a person's full request
sync(work); await prep();
write(work, 'public/data/a.json', '{"v":5.5}');
calls.length = 0;
assert.equal((await save(job, opts({ followUps: ['news-publication-health.yml', 'news-recovery.yml'] }))).saved, true);
assert.deepEqual(calls.map((c) => JSON.parse(c.init.body)), [{ ref: 'main', inputs: { after_capture: 'true' } }, { ref: 'main' }]);
await assert.rejects(save(job, opts({ followUps: ['newsletter-refresh.yml'] })), /Refusing to start newsletter-refresh\.yml/);

// a follow-up GitHub refuses: the data is saved and the run still fails, naming the permission
sync(work); await prep();
write(work, 'public/data/a.json', '{"v":6}');
await assert.rejects(save(job, opts({ fetcher: async () => new Response(null, { status: 403 }) })), /data is saved, but 1 follow-up.*Actions: read and write/);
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
fs.rmSync(tmp, { recursive: true, force: true });
console.log('PASS Munshot save: missing key, no change, a saved change, another writer before and on the same files, empty or unreadable output, data paths only, a vanished file, a refused source, a checkout off main, a refused follow-up, a checked Node download, and the key never logged');
