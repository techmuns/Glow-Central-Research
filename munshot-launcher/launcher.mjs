#!/usr/bin/env node
// THE MUNSHOT LAUNCHER FOR GLOW CENTRAL RESEARCH (19 December 2026).
//
// Munshot downloads the full history of the branch a job is scheduled on. main's history is about
// 72 GB, so the Glow jobs are scheduled on the tiny orphan branch `munshot-launcher` instead, which
// holds this file, its README and the job files. Each job runs in four steps:
//
//   node launcher.mjs start <job> [--needs curl]
//       A temporary copy of main, one commit deep, without file contents (--depth=1
//       --filter=blob:none), checking out only what this job needs: .munshot/, the job's scripts and
//       every module they import (found by reading the imports), and the data paths listed for the
//       job in main's .munshot/sparse.json. Then the job's own prepare step (.munshot/job.mjs).
//   node launcher.mjs run <job> [--source-refused N] [--partial N] -- <command…>
//       One collecting step, run inside the copy by .munshot/job.mjs (which strips GCR_GITHUB_TOKEN).
//       A read guard runs in every Node process of the step: reading, listing or testing for a file
//       of main that the copy did not check out FAILS the step, so a job can never mistake a file it
//       was not given for one that does not exist (and, say, rebuild an archive without its history).
//   node launcher.mjs save <job> --message <title> --paths <path…> [--follow-ups <workflow.yml…>] [--keep-copy]
//       The only step given GCR_GITHUB_TOKEN: .munshot/job.mjs save, unchanged (its own temporary
//       clone, never over newer data), after checking that every path it saves was checked out in
//       full. The copy is deleted afterwards, saved or not.
//   node launcher.mjs cleanup <job>
//       Deletes the copy if a failed step left it (a later start also removes leftovers).
//
// The launcher never runs git in Munshot's own checkout of this branch, and writes nothing into it.
// The copy lives in the system temporary folder, named after the job and this checkout.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const REPOSITORY = 'techmuns/Glow-Central-Research';
export const TOKEN_NAME = 'GCR_GITHUB_TOKEN';
const STALE_MS = 6 * 3600 * 1000;
const GIT_REDIRECTS = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR'];
const IMPORT = /(?:^|[^\w$.])(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"\n]+)['"]|(?:^|[^\w$.])import\s*\(\s*['"]([^'"\n]+)['"]\s*\)|(?:^|[^\w$.])import\s+['"]([^'"\n]+)['"]/g;

export class LaunchError extends Error {}
const fail = (message) => { throw new LaunchError(message); };
const jobName = (value) => /^[a-z0-9][a-z0-9-]{1,60}$/.test(value || '') ? value : fail(`Unknown job name "${String(value).slice(0, 60)}"`);

export const settings = (env = process.env) => ({
  remote: env.GLOW_LAUNCHER_REMOTE || `https://github.com/${REPOSITORY}.git`,
  tmp: env.GLOW_LAUNCHER_TMP || os.tmpdir(),
  // Only for a trial run of a pull request's branch; such a copy can never be saved.
  branch: env.GLOW_LAUNCHER_BRANCH || 'main',
});
// One copy per job and per checkout of this branch: the next step of the same run finds it, and two
// different runs never share one.
export const copyDir = (job, { cwd = process.cwd(), env = process.env } = {}) =>
  path.join(settings(env).tmp, `glow-munshot-${jobName(job)}-${createHash('sha256').update(path.resolve(cwd)).digest('hex').slice(0, 12)}`);

// The key and any git redirection never reach a child the launcher starts, except the save.
export function cleanEnv(env = process.env) {
  const out = { ...env };
  for (const key of Object.keys(out)) if (key.toUpperCase().includes(TOKEN_NAME)) delete out[key];
  for (const key of GIT_REDIRECTS) delete out[key];
  return out;
}
function git(cwd, args, { env = cleanEnv(), allowFail = false } = {}) {
  const result = spawnSync('git', args, { cwd, env: { ...env, GIT_TERMINAL_PROMPT: '0' }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.error) fail(`git could not start (${result.error.code || result.error.message})`);
  if (result.status !== 0 && !allowFail) fail(`git ${args.find((a) => !a.startsWith('-')) || ''} failed: ${String(result.stderr || '').trim().split('\n').slice(-2).join(' ').replace(/(https?:\/\/)[^\s/@]+@/g, '$1')}`);
  return result;
}
const dirBytes = (dir) => {
  let total = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) total += fs.statSync(p).size; } };
  if (fs.existsSync(dir)) walk(dir);
  return total;
};
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
// The job's memory peak, where the runner's control group publishes one (cgroup v2).
const memoryPeak = () => { for (const f of ['/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory/memory.max_usage_in_bytes']) { try { const n = Number(fs.readFileSync(f, 'utf8').trim()); if (n > 0) return n; } catch { /* not published */ } } return null; };

// -------------------------------------------------------------------------------------------------
// The read guard, loaded with --import into every Node process of a collecting step.
// -------------------------------------------------------------------------------------------------
export const GUARD_SOURCE = String.raw`// Written by the Munshot launcher. Reading a file of main the copy did not check out fails.
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = process.env.GLOW_SPARSE_ROOT;
const mode = process.env.GLOW_SPARSE_MODE === 'record' ? 'record' : 'enforce';
if (root) {
  const original = { existsSync: fs.existsSync, appendFileSync: fs.appendFileSync, readFileSync: fs.readFileSync };
  const lines = (file) => file ? original.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
  const missing = new Set(lines(process.env.GLOW_SPARSE_MISSING_FILE));
  const partialDirs = new Set(lines(process.env.GLOW_SPARSE_PARTIAL_DIRS_FILE));
  const report = process.env.GLOW_SPARSE_REPORT;
  const rel = (value) => {
    try {
      let p = value;
      if (p instanceof URL) p = fileURLToPath(p);
      else if (Buffer.isBuffer(p)) p = p.toString();
      else if (typeof p !== 'string') return null;
      else if (p.startsWith('file:')) p = fileURLToPath(p);
      const r = path.relative(root, path.resolve(p));
      if (r === '' ) return '.';
      if (r.startsWith('..') || path.isAbsolute(r)) return null;
      return r.split(path.sep).join('/');
    } catch { return null; }
  };
  const check = (kind, value) => {
    const r = rel(value);
    if (r === null) return;
    if (mode === 'record') { if (report) original.appendFileSync(report, kind + '\t' + r + '\n'); return; }
    // A folder of main none of whose files were checked out does not exist in the copy at all, so
    // testing for it would say "absent" about a folder that is there.
    const absent = kind === 'list' ? partialDirs.has(r)
      : ((missing.has(r) || partialDirs.has(r)) && !original.existsSync(path.join(root, r)));
    if (!absent) return;
    const message = 'Munshot launcher: this job ' + (kind === 'list' ? 'listed the folder ' : 'read ') + r + ', which the launcher did not check out. Add it to this job\'s "data" in .munshot/sparse.json on main.';
    if (report) original.appendFileSync(report, kind + '\t' + r + '\n');
    const error = new Error(message); error.code = 'ESPARSE'; error.path = r;
    throw error;
  };
  const wrap = (target, name, kind) => {
    const fn = target[name];
    if (typeof fn !== 'function') return;
    target[name] = function (p, ...rest) {
      if (kind === 'open') {
        const flags = String(rest[0] ?? 'r');
        if (/^[wa]|x/.test(flags) && !flags.includes('+')) return fn.call(this, p, ...rest);
      }
      check(kind === 'open' ? 'read' : kind, p);
      return fn.call(this, p, ...rest);
    };
  };
  for (const name of ['readFileSync', 'readFile', 'createReadStream', 'copyFileSync', 'copyFile']) wrap(fs, name, 'read');
  for (const name of ['openSync', 'open']) wrap(fs, name, 'open');
  for (const name of ['existsSync', 'exists', 'statSync', 'lstatSync', 'stat', 'lstat', 'accessSync', 'access']) wrap(fs, name, 'test');
  for (const name of ['readdirSync', 'readdir', 'opendirSync', 'opendir']) wrap(fs, name, 'list');
  wrap(fs.promises, 'readFile', 'read'); wrap(fs.promises, 'copyFile', 'read'); wrap(fs.promises, 'open', 'open');
  for (const name of ['stat', 'lstat', 'access']) wrap(fs.promises, name, 'test');
  for (const name of ['readdir', 'opendir']) wrap(fs.promises, name, 'list');
  syncBuiltinESMExports();
}
`;

// Every file of main whose content the copy did not check out, and every folder whose listing in
// the copy is therefore incomplete.
function sparseState(repo) {
  const missing = [];
  for (const line of git(repo, ['ls-files', '-t', '-z']).stdout.split('\0')) if (line.startsWith('S ')) missing.push(line.slice(2));
  const partial = new Set();
  for (const file of missing) {
    let child = file;
    for (;;) {
      const parent = path.posix.dirname(child);
      partial.add(parent === '.' ? '.' : parent);
      if (parent === '.' || fs.existsSync(path.join(repo, parent))) break;
      child = parent;
    }
  }
  return { missing, partial: [...partial] };
}

// The job's scripts and every module they import, by reading the imports of each file checked out.
function importsOf(text, from, tracked) {
  const out = [];
  for (const m of text.matchAll(IMPORT)) {
    const spec = m[1] || m[2] || m[3];
    if (!spec || !(spec.startsWith('./') || spec.startsWith('../'))) continue;
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec.split('?')[0]));
    if (tracked.has(target)) out.push(target);
  }
  return out;
}
export function sparsePatterns(entry, codeFiles) {
  const anchor = (p) => `/${p.replace(/^\/+/, '')}`;
  return [...new Set(['/.munshot/', ...codeFiles.map(anchor), ...(entry.data || []).map(anchor)])];
}

// -------------------------------------------------------------------------------------------------
// The four steps
// -------------------------------------------------------------------------------------------------
export function start(job, { cwd = process.cwd(), env = process.env, needs = [], log = console.log, now = Date.now } = {}) {
  const began = now();
  const { remote, tmp, branch } = settings(env);
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,120}$/.test(branch) || branch.includes('..')) fail('GLOW_LAUNCHER_BRANCH is not a branch name');
  const dir = copyDir(job, { cwd, env });
  fs.mkdirSync(tmp, { recursive: true });
  // Leftovers: this job's own from an earlier failed run, and any copy older than six hours.
  for (const name of fs.readdirSync(tmp)) {
    if (!name.startsWith('glow-munshot-')) continue;
    const p = path.join(tmp, name);
    try { if (p === dir || now() - fs.statSync(p).mtimeMs > STALE_MS) fs.rmSync(p, { recursive: true, force: true }); } catch { /* gone already */ }
  }
  fs.mkdirSync(dir, { recursive: true });
  const repo = path.join(dir, 'repo');
  try {
    git(dir, ['clone', '--quiet', '--depth=1', '--single-branch', '--branch', branch, '--no-tags', '--no-checkout', '--filter=blob:none', remote, repo], { env: cleanEnv(env) });
    const tracked = new Set(git(repo, ['ls-tree', '-r', '--name-only', '-z', 'HEAD']).stdout.split('\0').filter(Boolean));
    const apply = (patterns) => { git(repo, ['sparse-checkout', 'set', '--no-cone', '--', ...patterns]); git(repo, ['checkout', '--quiet', branch]); };
    apply(['/.munshot/']);
    const listFile = path.join(repo, '.munshot', 'sparse.json');
    if (!fs.existsSync(listFile)) fail('main has no .munshot/sparse.json, so this launcher cannot tell what the job needs');
    const entry = JSON.parse(fs.readFileSync(listFile, 'utf8')).jobs?.[job];
    if (!entry || !Array.isArray(entry.scripts) || !entry.scripts.length) fail(`.munshot/sparse.json on main lists no scripts for ${job}`);
    for (const p of [...entry.scripts, ...(entry.data || [])]) if (typeof p !== 'string' || !p || p.includes('..') || p.startsWith('/')) fail(`.munshot/sparse.json: bad path "${p}" for ${job}`);
    // The import closure, a round at a time: each round checks out the files it found.
    const code = new Set(), read = new Set();
    for (const s of entry.scripts) { if (!tracked.has(s)) fail(`${job}: ${s} is not on main`); code.add(s); }
    for (let round = 0; round < 40; round++) {
      apply(sparsePatterns({ data: [] }, [...code]));
      let added = 0;
      for (const f of [...code]) {
        if (read.has(f) || !/\.(?:mjs|js|cjs)$/.test(f)) continue;
        read.add(f);
        for (const t of importsOf(fs.readFileSync(path.join(repo, f), 'utf8'), f, tracked)) if (!code.has(t)) { code.add(t); added++; }
      }
      if (!added) break;
    }
    const patterns = sparsePatterns(entry, [...code]);
    apply(patterns);
    const state = sparseState(repo);
    fs.writeFileSync(path.join(dir, 'missing.txt'), state.missing.join('\n'));
    fs.writeFileSync(path.join(dir, 'partial-dirs.txt'), state.partial.join('\n'));
    fs.writeFileSync(path.join(dir, 'guard.mjs'), GUARD_SOURCE);
    fs.writeFileSync(path.join(dir, 'violations.txt'), '');
    const present = git(repo, ['ls-files', '-t', '-z']).stdout.split('\0').filter((l) => l.startsWith('H ')).length;
    log(`Copy of main for ${job}: ${present} files checked out (${code.size} code), ${state.missing.length} left out; download ${mb(dirBytes(path.join(repo, '.git')))}, files ${mb(dirBytes(repo) - dirBytes(path.join(repo, '.git')))}; ${((now() - began) / 1000).toFixed(1)} s.`);
    const prep = spawnSync(process.execPath, ['.munshot/job.mjs', 'prepare', job, ...(needs.length ? ['--needs', ...needs] : [])], { cwd: repo, env: guardedEnv(cleanEnv(env), dir, repo), stdio: 'inherit' });
    if (prep.status !== 0) fail(`The job's prepare step failed (exit ${prep.status ?? prep.signal})`);
    return { dir, repo, patterns, present, missing: state.missing.length };
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

function guardedEnv(env, dir, repo, mode = 'enforce') {
  const guard = pathToFileURL(path.join(dir, 'guard.mjs')).href;
  return { ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ? `${env.NODE_OPTIONS} ` : ''}--import=${guard}`,
    GLOW_SPARSE_ROOT: repo, GLOW_SPARSE_MODE: mode, GLOW_SPARSE_MISSING_FILE: path.join(dir, 'missing.txt'),
    GLOW_SPARSE_PARTIAL_DIRS_FILE: path.join(dir, 'partial-dirs.txt'), GLOW_SPARSE_REPORT: path.join(dir, 'violations.txt') };
}
const located = (job, opts) => {
  const dir = copyDir(job, opts), repo = path.join(dir, 'repo');
  if (!fs.existsSync(path.join(repo, '.munshot', 'job.mjs'))) fail(`No copy of main for ${job}: the start step did not run, or failed`);
  return { dir, repo };
};

export function run(job, args, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const { dir, repo } = located(job, { cwd, env });
  const report = path.join(dir, 'violations.txt');
  fs.writeFileSync(report, '');
  const result = spawnSync(process.execPath, ['.munshot/job.mjs', 'run', job, ...args], { cwd: repo, env: guardedEnv(cleanEnv(env), dir, repo), stdio: 'inherit' });
  // A script that caught the guard's error still fails the step: the guard wrote down what it refused.
  const refused = [...new Set(fs.readFileSync(report, 'utf8').split('\n').filter(Boolean))];
  if (refused.length) fail(`This step touched ${refused.length} path(s) of main the launcher did not check out (${refused.slice(0, 5).map((l) => l.split('\t')[1]).join(', ')}). Nothing was saved. Add them to this job's "data" in .munshot/sparse.json on main.`);
  if (result.error) fail(`The step could not start (${result.error.code || result.error.message})`);
  if (result.signal) fail(`The step was stopped by ${result.signal}`);
  const peak = memoryPeak();
  if (peak) log(`Memory peak of this runner's memory group so far (the job's own where the runner gives each job one): ${mb(peak)}.`);
  return result.status;
}

export function save(job, args, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const { dir, repo } = located(job, { cwd, env });
  // --keep-copy: a check that runs after the save (sector-kpis' --check-book) still needs the copy;
  // the job's last step, cleanup, deletes it.
  const keep = args.includes('--keep-copy');
  args = args.filter((a) => a !== '--keep-copy');
  try {
    if (settings(env).branch !== 'main') fail(`Refusing to save: this copy is of ${settings(env).branch}, not main (a trial run is never saved)`);
    const paths = [];
    for (let i = args.indexOf('--paths') + 1; i > 0 && i < args.length && !args[i].startsWith('--'); i++) paths.push(args[i]);
    // A path saved from a partly checked-out folder would read every file left out as deleted.
    if (paths.length) {
      const absent = git(repo, ['ls-files', '-t', '-z', '--', ...paths]).stdout.split('\0').filter((l) => l.startsWith('S ')).map((l) => l.slice(2));
      if (absent.length) fail(`Refusing to save: ${absent.length} file(s) under the saved paths were not checked out (e.g. ${absent[0]}). Add the whole path to this job's "data" in .munshot/sparse.json on main.`);
    }
    // The key reaches this child and no other: job.mjs save gives it only to its own git and to the
    // follow-up requests.
    const saveEnv = { ...env };
    for (const key of GIT_REDIRECTS) delete saveEnv[key];
    const result = spawnSync(process.execPath, ['.munshot/job.mjs', 'save', job, ...args], { cwd: repo, env: saveEnv, stdio: 'inherit' });
    if (result.error) fail(`The save step could not start (${result.error.code || result.error.message})`);
    const peak = memoryPeak();
    if (peak) log(`Memory peak of this runner's memory group (the job's own where the runner gives each job one): ${mb(peak)}.`);
    return result.status ?? 1;
  } finally {
    if (!keep) { fs.rmSync(dir, { recursive: true, force: true }); log(`Deleted the copy of main for ${job}.`); }
  }
}

export function cleanup(job, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const dir = copyDir(job, { cwd, env });
  if (fs.existsSync(dir)) { fs.rmSync(dir, { recursive: true, force: true }); log(`Deleted the copy of main for ${job}.`); }
  return 0;
}

// -------------------------------------------------------------------------------------------------
// command line
// -------------------------------------------------------------------------------------------------
async function main(argv) {
  const [command, job, ...rest] = argv;
  jobName(job);
  if (command === 'start') {
    const needs = rest[0] === '--needs' ? rest.slice(1) : [];
    if (rest.length && rest[0] !== '--needs') fail(`Unknown option ${rest[0]}`);
    start(job, { needs });
    return 0;
  }
  if (command === 'run') return run(job, rest);
  if (command === 'save') return save(job, rest);
  if (command === 'cleanup') return cleanup(job);
  fail('Usage: node launcher.mjs start|run|save|cleanup <job> …');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then((status) => { process.exitCode = status; }, (error) => {
    console.log(`::error::${error instanceof LaunchError ? error.message : `${error.name}: ${error.message}`}`);
    process.exitCode = 1;
  });
}
