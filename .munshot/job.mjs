#!/usr/bin/env node
// THE SHARED STEPS OF EVERY GLOW JOB THAT RUNS ON MUNSHOT ACTIONS (batch 1, 19 December 2026).
//
// Each .munshot/workflows/<job>.yml runs the same scripts on the same timer as its GitHub copy in
// .github/workflows/, through three commands here:
//
//   node .munshot/job.mjs prepare <job> [--needs curl]
//       Node 22 (setup-node, else the pinned release below, checked against its SHA-256), curl when
//       the job's scripts shell out to it, and the commit this run's capture starts from.
//   node .munshot/job.mjs run <job> [--source-refused N] [--partial N] -- <command…>
//       One collecting step. GCR_GITHUB_TOKEN is removed from its environment, whatever the runner
//       passes. Exit N from --source-refused means the source refused this runner: the committed data
//       stays as it is and every later step of the job does nothing (the GitHub copies print a warning
//       and skip their commit for the same exit code). Exit N from --partial is a partial read that
//       still saves what it has (the FPI capture's exit 2).
//   node .munshot/job.mjs save <job> --message <title> --paths <path…> [--follow-ups <workflow.yml…>]
//       The only step given GCR_GITHUB_TOKEN. It saves the listed data paths to main on top of the
//       newest main, never over somebody else's newer copy of the same files, then starts on GitHub
//       the jobs that follow this one there (Munshot runs fire no workflow_run on GitHub).
//
// What "save" refuses, and why:
//   - a key that is missing: nothing can be saved, so the run stops and says which secret to add;
//   - a path outside public/data/: these jobs capture data and nothing else;
//   - an empty or unreadable .json/.json.gz, or a listed file that disappeared: a failed capture must
//     never overwrite good data (each capture script's own checks run first, unchanged);
//   - a newer main that changed any of the same files since this run began: another run saved newer
//     data first, and overwriting it would drop that data. Nothing is saved and the next run starts
//     from the newer copy, which is what the GitHub copies' "git rebase || abort" does too.
// The repository's history is about 72 GB, so main is only ever fetched one commit deep. The key is
// never printed, never put in a URL or on a command line: git reads it through a credential helper
// that names the environment variable, and only the push and the follow-up requests see it.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

export const REPOSITORY = 'techmuns/Glow-Central-Research';
export const REMOTE = `https://github.com/${REPOSITORY}.git`;
export const TOKEN_NAME = 'GCR_GITHUB_TOKEN';
// GitHub jobs a batch-1 job may start when it saves. Deploy is not here: every batch-1 job saves only
// under public/data/, and a push there starts deploy.yml through its own `push: paths: public/**`.
// Newsletter processing is not here: its cheap "is a brief due?" check runs only on workflow_run (a
// plain dispatch is taken as a request to process). News capture recovery, which is a follow-up, wakes
// it on completion through that check, as a GitHub capture does.
export const FOLLOW_UPS = ['alert-pool-refresh.yml', 'announcement-index-refresh.yml', 'news-publication-health.yml',
  'news-recovery.yml', 'private-company-news.yml', 'theme-tracker.yml'];
// Inputs a follow-up needs so it runs as it would after a GitHub capture, not as a person's request:
// publication health keeps its heavy browser probe for its own timer and explicit runs.
export const FOLLOW_UP_INPUTS = { 'news-publication-health.yml': { after_capture: 'true' } };
// Node 22 for a runner whose setup-node did nothing. Checksums from nodejs.org/dist/v22.24.0/SHASUMS256.txt,
// and the x64 one confirmed against a download on 19 Dec 2026.
export const NODE = { version: 'v22.24.0', builds: {
  x64: { name: 'node-v22.24.0-linux-x64', sha256: '041b90ba23e6cdf953295aa9eb437e4eba1e161eb492d52b63c1860ae428a463' },
  arm64: { name: 'node-v22.24.0-linux-arm64', sha256: 'c43161714546e5d65752727747aa2cec49248b03429bc26d406a8c1b097cee85' },
} };
const NODE_MAX_BYTES = 120 * 1024 * 1024;
const COMMITTER = ['-c', 'user.name=Munshot Actions', '-c', 'user.email=munshot-actions@users.noreply.github.com'];
// The helper prints the key from the environment when git asks for it; the key is in no argument.
const CREDENTIAL_HELPER = `!f() { test "$1" = get || exit 0; echo username=x-access-token; echo "password=$${TOKEN_NAME}"; }; f`;

export class JobError extends Error {}
const fail = (message) => { throw new JobError(message); };
const jobName = (value) => /^[a-z0-9][a-z0-9-]{1,60}$/.test(value || '') ? value : fail(`Unknown job name "${String(value).slice(0, 60)}"`);
export const stateDir = (cwd, job) => path.join(cwd, '.munshot', '.state', jobName(job));
const toolsBin = (cwd) => path.join(cwd, '.munshot', '.tools', 'bin');

// Child processes never inherit the key, whatever the runner exported.
export function cleanEnv(env = process.env, cwd = process.cwd()) {
  const out = { ...env };
  for (const key of Object.keys(out)) if (key.toUpperCase().includes(TOKEN_NAME)) delete out[key];
  out.PATH = `${toolsBin(cwd)}${path.delimiter}${out.PATH || ''}`;
  return out;
}

function git(cwd, args, { env = cleanEnv(process.env, cwd), input, allowFail = false } = {}) {
  const result = spawnSync('git', args, { cwd, env, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error) fail(`git could not start (${result.error.code || result.error.message})`);
  if (result.status !== 0 && !allowFail) fail(`git ${args.find((a) => !a.startsWith('-') && !a.includes('=')) || ''} failed: ${scrub(result.stderr).trim().split('\n').slice(-2).join(' ')}`);
  return result;
}
// Anything git or GitHub prints is passed through this first, so the key cannot reach the log.
let secret = null;
const scrub = (text) => {
  let value = String(text || '');
  if (secret) value = value.split(secret).join('[redacted]');
  return value.replace(/\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+/g, '[redacted]').replace(/(https?:\/\/)[^\s/@]+@/g, '$1');
};

// ---------------------------------------------------------------------------------------------
// prepare
// ---------------------------------------------------------------------------------------------
async function sha256File(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
export async function installNode({ cwd = process.cwd(), arch = process.arch, fetcher = fetch, log = console.log } = {}) {
  const build = NODE.builds[arch] || fail(`No pinned Node 22 build for this runner's architecture (${arch})`);
  const tools = path.join(cwd, '.munshot', '.tools');
  const archive = path.join(tools, `${build.name}.tar.gz`);
  fs.mkdirSync(toolsBin(cwd), { recursive: true });
  log(`Node 22 is not on this runner; downloading ${build.name} from nodejs.org and checking its SHA-256.`);
  const response = await fetcher(`https://nodejs.org/dist/${NODE.version}/${build.name}.tar.gz`, { redirect: 'error', signal: AbortSignal.timeout(300000) });
  if (!response.ok) fail(`nodejs.org answered HTTP ${response.status} for Node ${NODE.version}`);
  const out = fs.createWriteStream(archive);
  let bytes = 0;
  try {
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > NODE_MAX_BYTES) fail('The Node download is larger than expected');
      if (!out.write(chunk)) await new Promise((resolve) => out.once('drain', resolve));
    }
  } finally { await new Promise((resolve) => out.end(resolve)); }
  const got = await sha256File(archive);
  if (got !== build.sha256) { fs.rmSync(archive, { force: true }); fail(`The Node download's SHA-256 does not match the pinned value; nothing was installed`); }
  const untar = spawnSync('tar', ['-xzf', archive, '-C', tools], { encoding: 'utf8' });
  fs.rmSync(archive, { force: true });
  if (untar.status !== 0) fail(`Node could not be unpacked (${(untar.stderr || untar.error?.message || '').trim().slice(0, 200)})`);
  const link = path.join(toolsBin(cwd), 'node');
  fs.rmSync(link, { force: true });
  fs.symlinkSync(path.join('..', build.name, 'bin', 'node'), link);
  return link;
}
const nodeMajor = (cwd) => {
  const result = spawnSync('node', ['-v'], { env: cleanEnv(process.env, cwd), encoding: 'utf8' });
  const match = /^v(\d+)\./.exec((result.stdout || '').trim());
  return match ? { major: Number(match[1]), version: result.stdout.trim() } : { major: 0, version: 'none' };
};
const has = (command, cwd) => spawnSync('sh', ['-c', `command -v ${command}`], { env: cleanEnv(process.env, cwd), encoding: 'utf8' }).status === 0;
export function ensureCurl({ cwd = process.cwd(), log = console.log } = {}) {
  if (has('curl', cwd)) return 'present';
  // Two of the RSS publishers, Moneycontrol, Screener's classification pages and the theme market
  // reader refuse node's fetch and are read with curl. Debian's apt checks its own package signatures.
  if (typeof process.getuid !== 'function' || process.getuid() !== 0 || !has('apt-get', cwd))
    fail('This job needs curl and the runner has none. Ask for curl on the Munshot runner (Debian: apt-get install curl), then run again.');
  log('curl is not on this runner; installing it from Debian\'s signed packages (apt-get install curl).');
  const env = { ...cleanEnv(process.env, cwd), DEBIAN_FRONTEND: 'noninteractive' };
  for (const args of [['update', '-qq'], ['install', '-y', '-qq', '--no-install-recommends', 'curl', 'ca-certificates']]) {
    const result = spawnSync('apt-get', args, { env, encoding: 'utf8' });
    if (result.status !== 0) fail(`curl could not be installed (apt-get ${args[0]}: ${(result.stderr || '').trim().split('\n').pop() || result.status})`);
  }
  if (!has('curl', cwd)) fail('curl was installed but is still not on PATH');
  return 'installed';
}
export async function prepare(job, { cwd = process.cwd(), needs = [], log = console.log, nodeInstaller = installNode } = {}) {
  if (!fs.existsSync(path.join(cwd, '.git')) || !fs.existsSync(path.join(cwd, 'scripts')) || !fs.existsSync(path.join(cwd, '.munshot')))
    fail('Run this from the root of the Glow-Central-Research checkout');
  const dir = stateDir(cwd, job);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const base = git(cwd, ['rev-parse', 'HEAD']).stdout.trim();
  if (!/^[0-9a-f]{40}$/.test(base)) fail('This checkout has no commit to start from');
  fs.writeFileSync(path.join(dir, 'base'), `${base}\n`);
  let node = nodeMajor(cwd);
  if (node.major < 22) { await nodeInstaller({ cwd, log }); node = nodeMajor(cwd); }
  if (node.major < 22) fail(`Node 22 is required and this runner has ${node.version}`);
  const curl = needs.includes('curl') ? ensureCurl({ cwd, log }) : 'not needed';
  log(`Prepared ${job}: starts from ${base.slice(0, 12)}; node ${node.version}; curl ${curl}; memory ${Math.round(os.totalmem() / 1048576)} MB.`);
  return { base, node: node.version, curl };
}

// ---------------------------------------------------------------------------------------------
// run
// ---------------------------------------------------------------------------------------------
export function run(job, command, { cwd = process.cwd(), sourceRefused = null, partial = null, log = console.log } = {}) {
  const dir = stateDir(cwd, job);
  if (!fs.existsSync(path.join(dir, 'base'))) fail('The prepare step did not run for this job');
  if (fs.existsSync(path.join(dir, 'source-refused'))) { log('Skipped: the source refused this runner earlier in this run; the committed data is unchanged.'); return 0; }
  if (!command.trim()) fail('No command to run');
  const result = spawnSync('bash', ['-c', command], { cwd, env: cleanEnv(process.env, cwd), stdio: 'inherit' });
  if (result.error) fail(`The step could not start (${result.error.code || result.error.message})`);
  if (result.signal) fail(`The step was stopped by ${result.signal}`);
  if (sourceRefused !== null && result.status === sourceRefused) {
    fs.writeFileSync(path.join(dir, 'source-refused'), `${command}\n`);
    log(`The source refused this runner (exit ${result.status}). The committed data is unchanged and nothing will be saved this run.`);
    return 0;
  }
  if (partial !== null && result.status === partial) { log(`Partial read (exit ${result.status}): what was read is kept, and the next run resumes.`); return 0; }
  return result.status;
}

// ---------------------------------------------------------------------------------------------
// save
// ---------------------------------------------------------------------------------------------
export function checkPaths(paths) {
  if (!paths.length) fail('save needs --paths');
  for (const p of paths) if (!/^public\/data\/[A-Za-z0-9._-][A-Za-z0-9._/-]*$/.test(p) || p.split('/').some((part) => part === '..' || part === '.' || part === ''))
    fail(`Refusing to save "${p}": batch-1 jobs save only data under public/data/`);
  return paths;
}
const readable = (file) => {
  const bytes = fs.readFileSync(file);
  if (!bytes.length) return false;
  if (file.endsWith('.json.gz')) { JSON.parse(gunzipSync(bytes).toString('utf8')); return true; }
  if (file.endsWith('.json')) { JSON.parse(bytes.toString('utf8')); return true; }
  return true;
};
function staged(cwd, paths) {
  const listed = git(cwd, ['diff', '--cached', '--name-status', '--no-renames', '-z', '--', ...paths]).stdout.split('\0').filter(Boolean);
  const rows = [];
  for (let i = 0; i < listed.length; i += 2) rows.push({ status: listed[i], file: listed[i + 1] });
  return rows;
}
async function dispatch(files, { token, fetcher, log }) {
  const results = [];
  for (const file of files) {
    try {
      const response = await fetcher(`https://api.github.com/repos/${REPOSITORY}/actions/workflows/${file}/dispatches`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), body: JSON.stringify({ ref: 'main', ...(FOLLOW_UP_INPUTS[file] ? { inputs: FOLLOW_UP_INPUTS[file] } : {}) }),
        headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'GlowMunshotFollowUps', 'x-github-api-version': '2022-11-28' },
      });
      await response.body?.cancel?.();
      results.push({ file, ok: response.status === 204, status: response.status });
    } catch (error) { results.push({ file, ok: false, status: error.name || 'request-failed' }); }
  }
  for (const r of results) log(`Follow-up ${r.file}: ${r.ok ? 'started on GitHub' : `NOT started (${r.status})`}`);
  return results;
}
export async function save(job, { cwd = process.cwd(), message, paths = [], followUps = [], env = process.env, remote = REMOTE,
  fetcher = fetch, now = new Date(), log = console.log, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const dir = stateDir(cwd, job);
  const token = env[TOKEN_NAME];
  if (!token || /\s/.test(token)) fail(`${TOKEN_NAME} is not set for this job's save step, so nothing was saved. Add it to Munshot's secrets: a fine-grained GitHub key for ${REPOSITORY} only, with Contents and Actions read and write.`);
  secret = token;
  if (!message || /[\r\n]/.test(message)) fail('save needs a one-line --message');
  checkPaths(paths);
  for (const file of followUps) if (!FOLLOW_UPS.includes(file)) fail(`Refusing to start ${file}: follow-ups are limited to ${FOLLOW_UPS.join(', ')}`);
  const baseFile = path.join(dir, 'base');
  if (!fs.existsSync(baseFile)) fail('The prepare step did not run for this job');
  if (fs.existsSync(path.join(dir, 'source-refused'))) { log('Nothing to save: the source refused this runner this run, and the committed data is unchanged.'); return { saved: false, reason: 'source-refused' }; }
  const base = fs.readFileSync(baseFile, 'utf8').trim();
  if (git(cwd, ['rev-parse', 'HEAD']).stdout.trim() !== base) fail('This checkout moved during the run; nothing was saved');

  // Stage exactly the listed paths. A listed directory may lose files (pruned days, old parts);
  // a listed FILE may not vanish.
  for (const p of paths) {
    const tracked = git(cwd, ['ls-files', '--', p]).stdout.trim();
    if (fs.existsSync(path.join(cwd, p)) || tracked) git(cwd, ['add', '-A', '--', p]);
  }
  const rows = staged(cwd, paths);
  if (!rows.length) { log('No changes to save.'); return { saved: false, reason: 'unchanged' }; }
  for (const { status, file } of rows) {
    if (status === 'D') { if (paths.includes(file)) fail(`Refusing to save: the capture removed ${file}; the committed copy is kept`); continue; }
    let ok = false;
    try { ok = readable(path.join(cwd, file)); } catch { ok = false; }
    if (!ok) fail(`Refusing to save: ${file} is empty or unreadable; the committed copy is kept`);
  }
  const patch = path.join(dir, 'capture.patch');
  git(cwd, ['diff', '--cached', '--binary', '--no-renames', `--output=${patch}`, base, '--', ...paths]);
  const stamp = now.toISOString().slice(0, 16).replace('T', ' ');
  const commitArgs = [...COMMITTER, 'commit', '--quiet', '--no-verify', '-m', `${message} (${stamp} UTC)`, '-m', `Munshot-Job: ${job}`];

  let pushed = null;
  for (let attempt = 1; attempt <= 4 && !pushed; attempt++) {
    // Always land on main's newest commit, so a checkout that is not main's tip can only ever add
    // this run's data to main, never the commits underneath it.
    git(cwd, ['fetch', '--quiet', '--depth=1', '--no-tags', remote, 'refs/heads/main']);
    const tip = git(cwd, ['rev-parse', 'FETCH_HEAD']).stdout.trim();
    if (tip !== base) {
      const overlap = git(cwd, ['diff', '--name-only', '--no-renames', base, tip, '--', ...paths]).stdout.split('\n').filter(Boolean);
      if (overlap.length) fail(`Nothing was saved: main changed ${overlap.length} of this job's files since this run began (another run saved newer data first, e.g. ${overlap[0]}). Nothing was overwritten; the next run starts from the newer copy.`);
    }
    // The same rebuild every attempt: main's tip, this job's paths cleared of anything untracked,
    // then exactly this run's change to those paths. Nothing else in the checkout is carried over.
    git(cwd, ['checkout', '--quiet', '--detach', '--force', tip]);
    git(cwd, ['clean', '-fdq', '--', ...paths]);
    git(cwd, ['apply', '--index', '--binary', patch]);
    git(cwd, commitArgs);
    const push = git(cwd, ['-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`, '-c', 'credential.useHttpPath=false',
      'push', '--quiet', remote, 'HEAD:refs/heads/main'], { env: { ...cleanEnv(env, cwd), [TOKEN_NAME]: token, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '' }, allowFail: true });
    if (push.status === 0) { pushed = git(cwd, ['rev-parse', 'HEAD']).stdout.trim(); break; }
    const why = scrub(push.stderr);
    if (/\b40[13]\b|Authentication failed|Permission to .* denied|could not read Username|Invalid username or password|Write access to repository not granted/i.test(why))
      fail(`GitHub refused ${TOKEN_NAME} for the push, so nothing was saved. The key needs Contents: read and write on ${REPOSITORY}.`);
    log(`Push not accepted (attempt ${attempt} of 4): ${why.trim().split('\n').pop() || 'no reason given'}`);
    if (attempt < 4) await sleep(attempt * 3000);
  }
  if (!pushed) fail('Nothing was saved: main did not accept the push after 4 attempts');
  log(`Saved ${pushed.slice(0, 12)} to main. Deploy starts from this push (public/data changed).`);
  const results = followUps.length ? await dispatch(followUps, { token, fetcher, log }) : [];
  const failed = results.filter((r) => !r.ok);
  if (failed.length) fail(`The data is saved, but ${failed.length} follow-up job(s) did not start: ${failed.map((r) => `${r.file} (${r.status})`).join(', ')}. The key needs Actions: read and write.`);
  return { saved: true, commit: pushed, followUps: results };
}

// ---------------------------------------------------------------------------------------------
// command line
// ---------------------------------------------------------------------------------------------
function options(argv, flags) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') { out.rest = argv.slice(i + 1); break; }
    if (!arg.startsWith('--')) { out._.push(arg); continue; }
    const name = arg.slice(2);
    if (!flags.includes(name)) fail(`Unknown option ${arg}`);
    const values = [];
    while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) values.push(argv[++i]);
    out[name] = values;
  }
  return out;
}
const code = (values, name) => {
  if (!values) return null;
  const n = Number(values[0]);
  return Number.isInteger(n) && n > 0 && n < 256 ? n : fail(`--${name} needs an exit code`);
};
async function main(argv) {
  const [command, job, ...rest] = argv;
  jobName(job);
  if (command === 'prepare') {
    const o = options(rest, ['needs']);
    await prepare(job, { needs: o.needs || [] });
    return 0;
  }
  if (command === 'run') {
    const o = options(rest, ['source-refused', 'partial']);
    if (!o.rest?.length) fail('run needs -- <command>');
    return run(job, o.rest.join(' '), { sourceRefused: code(o['source-refused'], 'source-refused'), partial: code(o.partial, 'partial') });
  }
  if (command === 'save') {
    const o = options(rest, ['message', 'paths', 'follow-ups']);
    await save(job, { message: (o.message || []).join(' '), paths: o.paths || [], followUps: o['follow-ups'] || [] });
    return 0;
  }
  fail('Usage: node .munshot/job.mjs prepare|run|save <job> …');
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then((status) => { process.exitCode = status; }, (error) => {
    console.log(`::error::${error instanceof JobError ? error.message : scrub(`${error.name}: ${error.message}`)}`);
    process.exitCode = 1;
  });
}
