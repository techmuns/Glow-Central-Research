#!/usr/bin/env node
// The Munshot launcher (munshot-launcher/launcher.mjs, published to the branch munshot-launcher and copied
// by hand to the small private repository techmuns/glow-central-munshot, where Munshot starts the jobs),
// checked offline against throwaway git repositories:
//   - the copy of main is one commit deep and without file contents, and checks out exactly
//     .munshot/, the job's scripts, what they import (static and dynamic) and the listed data;
//     every other file's content is never downloaded;
//   - a collecting step that reads, lists or tests a file of main the copy left out FAILS, even when
//     the script catches the error; reading what was checked out, or testing for a file main does not
//     have, is fine;
//   - the key never reaches a start or run step;
//   - save refuses a trial copy and a partly checked-out path, and the copy is deleted either way;
//   - job.mjs save from such a copy changes only the saved path on main (nothing left out of the
//     copy reads as deleted);
//   - the launcher leaves Munshot's own checkout (a worktree of one stored copy) byte for byte as it was;
//   - leftovers of failed runs are swept, and a missing file list stops the start;
//   - publishing copies main's munshot-launcher/ folder to the branch, never main's history or data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { start, run, save, cleanup, copyDir, LaunchError } from '../munshot-launcher/launcher.mjs';
import { save as jobSave } from '../.munshot/job.mjs';
import { publish, BRANCH, FOLDER } from './publish-munshot-launcher.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = ['github', 'pat', 'LAUNCHERTEST_0123456789abcdefgh'].join('_'); // fake, built at run time
const sh = (cwd, args, extra = {}) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8', ...extra }); assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
const write = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'munshot-launcher-'));
const lines = [], log = (l) => lines.push(String(l));
try {
  // main, as a bare remote that serves partial clones.
  const bare = path.join(tmp, 'remote.git'), remote = `file://${bare}`;
  sh(tmp, ['init', '--quiet', '--bare', '--initial-branch=main', bare]);
  sh(bare, ['config', 'uploadpack.allowFilter', 'true']); sh(bare, ['config', 'uploadpack.allowAnySHA1InWant', 'true']);
  const seed = path.join(tmp, 'seed');
  sh(tmp, ['init', '--quiet', '--initial-branch=main', seed]);
  write(seed, '.munshot/job.mjs', fs.readFileSync(path.join(ROOT, '.munshot/job.mjs'), 'utf8'));
  write(seed, '.munshot/sparse.json', JSON.stringify({ jobs: { 'test-job': { scripts: ['scripts/collect.mjs'], data: ['public/data/keep/', 'public/data/a.json'] } } }));
  write(seed, 'scripts/collect.mjs', "import fs from 'node:fs';\nimport { double } from './lib/helper.mjs';\nconst a = JSON.parse(fs.readFileSync('public/data/a.json', 'utf8'));\nfs.writeFileSync('public/data/keep/out.json', JSON.stringify({ value: double(a.value), seen: fs.readdirSync('public/data/keep').sort() }));\n");
  write(seed, 'scripts/lib/helper.mjs', "export const double = (x) => x * 2;\nexport const later = () => import('./lazy.mjs');\n");
  write(seed, 'scripts/lib/lazy.mjs', 'export const lazy = true;\n');
  write(seed, 'scripts/unused.mjs', 'export {};\n');
  write(seed, 'public/data/a.json', '{"value":21}');
  write(seed, 'public/data/keep/x.json', '{"x":1}');
  for (let n = 0; n < 20; n++) write(seed, `public/data/big/${n}.json`, JSON.stringify({ n, noise: randomBytes(24000).toString('base64') }));
  sh(seed, ['add', '-A']); sh(seed, ['commit', '--quiet', '-m', 'main']); sh(seed, ['push', '--quiet', remote, 'main']);
  const bigBlobs = sh(seed, ['ls-tree', '-r', 'HEAD', '--', 'public/data/big']).split('\n').map((l) => l.split(/\s+/)[2]);

  // Munshot's checkout of the small repository (techmuns/glow-central-munshot, main): a git worktree of one stored copy.
  const branchRepo = path.join(tmp, 'branch');
  sh(tmp, ['init', '--quiet', '--initial-branch=main', branchRepo]);
  write(branchRepo, 'launcher.mjs', fs.readFileSync(path.join(ROOT, 'munshot-launcher/launcher.mjs'), 'utf8'));
  sh(branchRepo, ['add', '-A']); sh(branchRepo, ['commit', '--quiet', '-m', 'launcher']);
  const store = path.join(tmp, 'store.git'), work = path.join(tmp, 'work');
  sh(tmp, ['clone', '--quiet', '--bare', branchRepo, store]);
  sh(store, ['worktree', 'add', '--quiet', work, 'main']);
  const snapshot = () => {
    const h = createHash('sha256');
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(d, e.name); h.update(p); if (e.isDirectory()) walk(p); else h.update(fs.readFileSync(p)); } };
    walk(store); walk(work); return h.digest('hex');
  };
  const untouched = snapshot();

  const tempRoot = path.join(tmp, 'copies');
  const env = { ...process.env, GLOW_LAUNCHER_REMOTE: remote, GLOW_LAUNCHER_TMP: tempRoot, GCR_GITHUB_TOKEN: KEY };
  delete env.GLOW_LAUNCHER_BRANCH;
  const opts = { cwd: work, env, log };
  const job = 'test-job';

  // 1. The copy: shallow, partial, exactly what the job needs.
  const copy = start(job, opts);
  assert.equal(copy.dir, copyDir(job, opts));
  assert(copy.dir.startsWith(tempRoot), 'the copy lives in the temporary folder, outside Munshot\'s checkout');
  assert.equal(sh(copy.repo, ['rev-parse', '--is-shallow-repository']), 'true', 'one commit deep');
  assert.equal(sh(copy.repo, ['config', 'remote.origin.partialclonefilter']), 'blob:none', 'without file contents');
  const present = sh(copy.repo, ['ls-files', '-t']).split('\n').filter((l) => l.startsWith('H ')).map((l) => l.slice(2)).sort();
  assert.deepEqual(present, ['.munshot/job.mjs', '.munshot/sparse.json', 'public/data/a.json', 'public/data/keep/x.json', 'scripts/collect.mjs', 'scripts/lib/helper.mjs', 'scripts/lib/lazy.mjs'],
    'checked out: .munshot/, the script, its static and dynamic imports, and the listed data; nothing else');
  for (const blob of bigBlobs) assert.notEqual(spawnSync('git', ['cat-file', '-e', blob], { cwd: copy.repo, env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } }).status, 0, 'a file left out is never downloaded');
  assert(fs.existsSync(path.join(copy.repo, '.munshot', '.state', job, 'base')), 'the job\'s own prepare step ran in the copy');
  assert.match(lines.join('\n'), /Copy of main for test-job: 7 files checked out \(3 code\), 21 left out; download [\d.]+ MB/);

  // 2. Collecting steps, under the read guard.
  assert.equal(run(job, ['--', 'node', 'scripts/collect.mjs'], opts), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(copy.repo, 'public/data/keep/out.json'), 'utf8')), { value: 42, seen: ['x.json'] });
  const probe = (name, body) => write(copy.repo, `.munshot/.probe-${name}.mjs`, `import fs from 'node:fs';\n${body}\n`);
  const refused = (name, pattern, label) => assert.throws(() => run(job, ['--', 'node', `.munshot/.probe-${name}.mjs`], opts), (e) => e instanceof LaunchError && pattern.test(e.message), label);
  probe('read', "fs.readFileSync('public/data/big/0.json');");
  refused('read', /touched 1 path\(s\) of main the launcher did not check out \(public\/data\/big\/0\.json\)/, 'reading a file left out fails the step');
  probe('swallow', "try { fs.readFileSync('public/data/big/1.json'); } catch {} console.log('carried on');");
  refused('swallow', /public\/data\/big\/1\.json/, 'a script that catches the refusal still fails the step');
  probe('exists', "if (fs.existsSync('public/data/big/2.json')) process.exit(3);");
  refused('exists', /public\/data\/big\/2\.json/, 'testing for a file left out fails: it would read as "does not exist"');
  probe('list', "fs.readdirSync('public/data');");
  refused('list', /public\/data[),]/, 'listing a folder the copy holds only part of fails');
  probe('async', "await fs.promises.readFile('public/data/big/3.json').catch(() => {});");
  refused('async', /public\/data\/big\/3\.json/, 'the promise forms are guarded too');
  probe('fine', "fs.readdirSync('public/data/keep'); fs.readFileSync('public/data/a.json'); if (fs.existsSync('public/data/new.json')) process.exit(4); fs.writeFileSync('public/data/keep/new.json', '{}');");
  assert.equal(run(job, ['--', 'node', '.munshot/.probe-fine.mjs'], opts), 0, 'a whole folder, a listed file, and a file main does not have are fine');
  probe('key', `fs.writeFileSync('key.txt', String(Object.keys(process.env).some((k) => k.includes('GCR_GITHUB_TOKEN'))));`);
  assert.equal(run(job, ['--', 'node', '.munshot/.probe-key.mjs'], opts), 0);
  assert.equal(fs.readFileSync(path.join(copy.repo, 'key.txt'), 'utf8'), 'false', 'a collecting step never sees the key');
  fs.rmSync(path.join(copy.repo, 'key.txt'));

  // 3. job.mjs save from the copy changes only the saved path on main.
  const tip = sh(bare, ['rev-parse', 'main']);
  fs.mkdirSync(path.join(tmp, 'save-temp'), { recursive: true });
  const saved = await jobSave(job, { cwd: copy.repo, remote, env: { ...process.env, GCR_GITHUB_TOKEN: KEY }, message: 'Launcher test', paths: ['public/data/keep'],
    fetcher: async () => new Response(null, { status: 204 }), sleep: async () => {}, tempRoot: path.join(tmp, 'save-temp'), log });
  assert.equal(saved.saved, true, 'saved');
  const changed = sh(bare, ['diff', '--name-status', tip, 'main']).split('\n').sort();
  assert.deepEqual(changed, ['A\tpublic/data/keep/new.json', 'A\tpublic/data/keep/out.json'], 'only the saved path changed; nothing left out of the copy reads as deleted');
  assert.equal(sh(bare, ['rev-parse', 'main^']), tip, 'on top of main');
  assert.equal(sh(bare, ['ls-tree', '-r', '--name-only', 'main', '--', 'public/data/big']).split('\n').length, 20, 'every file left out of the copy is still on main');
  assert(!lines.join('\n').includes(KEY), 'the key is never logged');

  // 4. The launcher's save refuses a partly checked-out path, and deletes the copy either way.
  assert.throws(() => save(job, ['--message', 'x', '--paths', 'public/data/big'], opts), /Refusing to save: 20 file\(s\) under the saved paths were not checked out/);
  assert(!fs.existsSync(copy.dir), 'the copy is deleted after a refused save');
  assert.throws(() => run(job, ['--', 'true'], opts), /No copy of main for test-job/, 'a run without a start says so');
  const trial = { ...opts, env: { ...env, GLOW_LAUNCHER_BRANCH: 'main' } };
  start(job, trial);
  assert.throws(() => save(job, ['--message', 'x', '--paths', 'public/data/keep'], { ...opts, env: { ...env, GLOW_LAUNCHER_BRANCH: 'trial-branch' } }), /a trial run is never saved/);
  assert(!fs.existsSync(copyDir(job, opts)));
  start(job, opts);
  assert.equal(save(job, ['--message', 'x', '--paths', 'public/data/keep', '--keep-copy'], { ...opts, env: { ...env, GCR_GITHUB_TOKEN: '' } }), 1, 'no key: job.mjs refuses, nothing saved');
  assert(fs.existsSync(copyDir(job, opts)), '--keep-copy keeps the copy for a later check');
  assert.equal(cleanup(job, opts), 0);
  assert(!fs.existsSync(copyDir(job, opts)), 'cleanup deletes it');

  // 5. Leftovers are swept; a job main lists nothing for does not start.
  const stale = path.join(tempRoot, 'glow-munshot-old-run-000000000000'), recent = path.join(tempRoot, 'glow-munshot-other-job-000000000000');
  fs.mkdirSync(stale, { recursive: true }); fs.mkdirSync(recent, { recursive: true });
  const old = new Date(Date.now() - 7 * 3600 * 1000); fs.utimesSync(stale, old, old);
  assert.throws(() => start('not-listed', opts), /\.munshot\/sparse\.json on main lists no scripts for not-listed/);
  assert(!fs.existsSync(copyDir('not-listed', opts)), 'a failed start deletes its copy');
  assert(!fs.existsSync(stale), 'a copy older than six hours is swept');
  assert(fs.existsSync(recent), 'another job\'s recent copy is left alone');
  assert.throws(() => start('../escape', opts), /Unknown job name/);

  // 6. Publishing: the launcher branch gets main's munshot-launcher/ folder and never main's history.
  {
    const pubBare = path.join(tmp, 'pub.git'), pubSrc = path.join(tmp, 'pub-src');
    sh(tmp, ['init', '--quiet', '--bare', '--initial-branch=main', pubBare]);
    sh(tmp, ['init', '--quiet', '--initial-branch=main', pubSrc]);
    write(pubSrc, 'public/data/a.json', '{}');
    write(pubSrc, 'munshot-launcher/launcher.mjs', '// launcher\n');
    write(pubSrc, 'munshot-launcher/README.md', '# launcher\n');
    write(pubSrc, 'munshot-launcher/.munshot/workflows/test-job.yml', 'name: test\n');
    sh(pubSrc, ['add', '-A']); sh(pubSrc, ['commit', '--quiet', '-m', 'history of main']);
    write(pubSrc, 'public/data/a.json', '{"more":1}'); sh(pubSrc, ['commit', '--quiet', '-am', 'more history']);
    sh(pubSrc, ['remote', 'add', 'origin', `file://${pubBare}`]); sh(pubSrc, ['push', '--quiet', 'origin', 'main']);
    const quiet = () => {};
    const first = publish({ cwd: pubSrc, log: quiet });
    assert.equal(first.published, true); assert.equal(first.parent, null, 'the first publish starts a branch with no history');
    assert.deepEqual(sh(pubBare, ['ls-tree', '-r', '--name-only', BRANCH]).split('\n').sort(), sh(pubSrc, ['ls-tree', '-r', '--name-only', `HEAD:${FOLDER}`]).split('\n').sort(), 'the branch holds the folder\'s files at its root, and no data');
    assert.equal(sh(pubBare, ['ls-tree', '-r', '--name-only', BRANCH]).split('\n').length, 3, 'the launcher, its README and the one job file');
    assert.equal(sh(pubBare, ['rev-list', '--count', BRANCH]), '1', 'none of main\'s history');
    assert.equal(publish({ cwd: pubSrc, log: quiet }).published, false, 'an unchanged folder publishes nothing');
    write(pubSrc, 'munshot-launcher/launcher.mjs', '// launcher v2\n'); sh(pubSrc, ['commit', '--quiet', '-am', 'launcher v2']);
    const second = publish({ cwd: pubSrc, log: quiet });
    assert.equal(second.parent, first.commit, 'a change is one commit on the branch\'s own tip');
    assert.equal(sh(pubBare, ['rev-list', '--count', BRANCH]), '2');
    assert.equal(sh(pubBare, ['show', `${BRANCH}:launcher.mjs`]), '// launcher v2');
    write(pubSrc, 'munshot-launcher/public/data/x.json', '{}'); sh(pubSrc, ['add', '-A']); sh(pubSrc, ['commit', '--quiet', '-m', 'data by mistake']);
    assert.throws(() => publish({ cwd: pubSrc, log: quiet }), /holds data; the launcher branch must not/);
  }

  // 7. Munshot's own checkout and its stored copy were never touched.
  assert.equal(snapshot(), untouched, 'the launcher wrote nothing into Munshot\'s checkout or its stored copy');
  console.log('PASS Munshot launcher: a one-commit copy of main without file contents holding only the job\'s scripts, their imports and its listed data; reading, testing or listing anything else fails the step (caught or not); the key reaches no collecting step; save refuses trial copies and partly checked-out paths and the copy is always deleted; job.mjs save from it changes only the saved path; Munshot\'s checkout is untouched; leftovers are swept; the published branch holds only the launcher folder and none of main\'s history');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
