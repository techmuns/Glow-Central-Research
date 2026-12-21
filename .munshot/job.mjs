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
// Munshot's checkout is a git worktree of ONE stored copy of the repository, shared by every run on
// the machine. Save never fetches, commits or pushes there: a "git fetch --depth=1" into it makes the
// stored copy shallow, and Munshot's next fetch then becomes a forced update that may be refused. It
// only reads the checkout (its HEAD, its tree at the start and the files the capture wrote) and does
// the rest in a temporary clone of main, one commit deep and without file contents
// (--depth=1 --filter=blob:none: a second and well under a megabyte), deleted when save ends.
//
// What "save" refuses, and why:
//   - a key that is missing: nothing can be saved, so the run stops and says which secret to add;
//   - a path outside public/data/: these jobs capture data and nothing else;
//   - an empty or unreadable .json/.json.gz, a listed file that disappeared, or a listed directory
//     left with no files: a failed capture must never overwrite good data (each capture script's own
//     checks run first, unchanged);
//   - a newer main that changed any of the same files since this run began: another run saved newer
//     data first, and overwriting it would drop that data. Nothing is saved and the next run starts
//     from the newer copy, which is what the GitHub copies' "git rebase || abort" does too.
// The repository is about 79 GB (1,600+ branches), so main is only ever fetched one commit deep. The key is
// never printed, never put in a URL or on a command line: git reads it through a credential helper
// that names the environment variable, and only the temporary clone's git and the follow-up
// requests see it.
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
// THE OTHER KEYS (batch 2, 21 December 2026). Munshot's saved keys are shared by every project on it,
// so a Glow job reads only these names, each mapped in its own step's env to the name the script
// expects, and only in the step that needs it. `run --keys GCR_…` checks each is there before the
// step starts: a missing one stops the job with its name, and nothing is saved this run. Never printed.
export const KEY_NAMES = { GCR_MUNS_TOKEN: 'MUNS_TOKEN', GCR_SCREENER_USERNAME: 'SCREENER_USERNAME',
  GCR_SCREENER_PASSWORD: 'SCREENER_PASSWORD', GCR_CLAUDE_KEY: 'CLAUDE_KEY' };
// Files a job may save outside public/data/: exactly what its GitHub copy commits there
// (scripts/ci/commit-funnel-universe.sh: the tracked list and the walk's checkpoint).
export const EXTRA_SAVE_PATHS = { 'funnel-universe-refresh': ['scripts/fixtures/funnel-universe-rich.json', 'scripts/fixtures/tracked-universe.csv'] };
// The browser for the two Screener walks: the GitHub copies' pinned version, installed OUTSIDE the
// checkout, in the launcher's temporary copy folder, and deleted with it.
export const PLAYWRIGHT = { version: '1.62.1' };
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

const GIT_REDIRECTS = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR'];
// Child processes never inherit the key, whatever the runner exported.
export function cleanEnv(env = process.env, cwd = process.cwd()) {
  const out = { ...env };
  for (const key of Object.keys(out)) if (key.toUpperCase().includes(TOKEN_NAME)) delete out[key];
  // A runner that exported one of these would point every git command here at another repository.
  for (const key of GIT_REDIRECTS) delete out[key];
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
  const browser = needs.includes('playwright') ? browserInstaller({ cwd, job, log }) : 'not needed';
  log(`Prepared ${job}: starts from ${base.slice(0, 12)}; node ${node.version}; curl ${curl}; browser ${browser}; memory ${Math.round(os.totalmem() / 1048576)} MB.`);
  return { base, node: node.version, curl, browser };
}

// The browser for the Screener walks (batch 2). It goes in the launcher's temporary copy folder, BESIDE
// the checkout (<copy>/browser next to <copy>/repo), never inside it, so deleting the copy deletes it.
// Its system libraries come from Debian's signed packages (playwright install --with-deps, as root) and
// stay on the machine: other projects share it, so they are not removed.
export function browserRoot(cwd) {
  const copy = path.dirname(path.resolve(cwd));
  if (path.basename(path.resolve(cwd)) !== 'repo' || !path.basename(copy).startsWith('glow-munshot-'))
    fail('The browser is installed only beside the launcher\'s temporary copy (run this job through launcher.mjs)');
  return path.join(copy, 'browser');
}
const dirBytes = (dir) => {
  let total = 0;
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) total += fs.statSync(p).size; } };
  if (fs.existsSync(dir)) walk(dir);
  return total;
};
export function installPlaywright({ cwd = process.cwd(), job, log = console.log, spawn = spawnSync, isRoot = () => typeof process.getuid === 'function' && process.getuid() === 0 } = {}) {
  const root = browserRoot(cwd);
  if (!isRoot()) fail('The browser needs root to install its system libraries (Debian), and this runner is not root');
  if (!has('npm', cwd)) fail('This job needs npm (it comes with setup-node) to install the pinned browser, and the runner has none');
  const env = { ...cleanEnv(process.env, cwd), PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'ms-playwright'), DEBIAN_FRONTEND: 'noninteractive',
    npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' };
  // The installers touch nothing of the checkout, so the read guard is not loaded into them.
  for (const key of Object.keys(env)) if (key === 'NODE_OPTIONS' || key.startsWith('GLOW_SPARSE_')) delete env[key];
  fs.mkdirSync(root, { recursive: true });
  const began = Date.now();
  const steps = [['npm', ['install', '--prefix', root, '--no-save', '--package-lock=false', `playwright@${PLAYWRIGHT.version}`]],
    [process.execPath, [path.join(root, 'node_modules', 'playwright', 'cli.js'), 'install', '--with-deps', 'chromium']]];
  for (const [command, args] of steps) {
    const result = spawn(command, args, { cwd: root, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (result.status !== 0) fail(`The pinned browser could not be installed (${path.basename(command)} ${args[0]}: ${String(result.stderr || result.error?.message || result.status).trim().split('\n').pop().slice(0, 200)})`);
  }
  fs.writeFileSync(path.join(stateDir(cwd, job), 'playwright'), `${root}\n`);
  log(`Playwright ${PLAYWRIGHT.version} and Chromium installed beside the checkout (${(dirBytes(root) / 1048576).toFixed(0)} MB, ${((Date.now() - began) / 1000).toFixed(0)} s); deleted with the temporary copy.`);
  return 'installed';
}
let browserInstaller = installPlaywright;
export const setBrowserInstaller = (fn) => { browserInstaller = fn || installPlaywright; };

// ---------------------------------------------------------------------------------------------
// run
// ---------------------------------------------------------------------------------------------
// The environment of one collecting step: no GitHub key, no Munshot key under its GCR_ name, and of the
// mapped keys only those this step declared with --keys; the browser where prepare installed one.
export function stepEnv(job, { cwd = process.cwd(), env = process.env, keys = [] } = {}) {
  const out = cleanEnv(env, cwd);
  for (const key of Object.keys(out)) if (/^GCR_/i.test(key)) delete out[key];
  for (const [name, local] of Object.entries(KEY_NAMES)) if (!keys.includes(name)) delete out[local];
  const marker = path.join(stateDir(cwd, job), 'playwright');
  if (fs.existsSync(marker)) {
    const root = fs.readFileSync(marker, 'utf8').trim();
    out.PLAYWRIGHT_ROOT = path.join(root, 'node_modules', 'playwright');
    out.PLAYWRIGHT_BROWSERS_PATH = path.join(root, 'ms-playwright');
  }
  return out;
}
export function run(job, command, { cwd = process.cwd(), sourceRefused = null, partial = null, keys = [], mayFail = false, keepGoing = false,
  env = process.env, log = console.log } = {}) {
  const dir = stateDir(cwd, job);
  if (!fs.existsSync(path.join(dir, 'base'))) fail('The prepare step did not run for this job');
  if (fs.existsSync(path.join(dir, 'source-refused'))) { log('Skipped: the source refused this runner earlier in this run; the committed data is unchanged.'); return 0; }
  if (fs.existsSync(path.join(dir, 'missing-key'))) { log('Skipped: a key was missing earlier in this run, so nothing is collected or saved.'); return 0; }
  if (!command.trim()) fail('No command to run');
  for (const name of keys) if (!KEY_NAMES[name]) fail(`Unknown key ${name}: Glow's Munshot jobs read only ${Object.keys(KEY_NAMES).join(', ')} (and ${TOKEN_NAME} in the save step)`);
  const missing = keys.filter((name) => !String(env[KEY_NAMES[name]] || '').trim());
  if (missing.length) {
    fs.writeFileSync(path.join(dir, 'missing-key'), `${missing.join('\n')}\n`);
    fail(`${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not saved in Munshot (this step reads ${missing.map((n) => KEY_NAMES[n]).join(' and ')}), so the step did not run and nothing is saved this run. Add ${missing.length > 1 ? 'them' : 'it'} to Munshot's secrets.`);
  }
  const result = spawnSync('bash', ['-c', command], { cwd, env: stepEnv(job, { cwd, env, keys }), stdio: 'inherit' });
  if (result.error) fail(`The step could not start (${result.error.code || result.error.message})`);
  if (result.signal) fail(`The step was stopped by ${result.signal}`);
  if (sourceRefused !== null && result.status === sourceRefused) {
    fs.writeFileSync(path.join(dir, 'source-refused'), `${command}\n`);
    log(`The source refused this runner (exit ${result.status}). The committed data is unchanged and nothing will be saved this run.`);
    return 0;
  }
  if (partial !== null && result.status === partial) { log(`Partial read (exit ${result.status}): what was read is kept, and the next run resumes.`); return 0; }
  // --may-fail is the GitHub copy's continue-on-error: the job goes on and stays green.
  if (result.status && mayFail) { log(`::warning::This step failed (exit ${result.status}); the job goes on, as the GitHub copy's continue-on-error does.`); return 0; }
  // --keep-going is a step whose GitHub copy is followed by always() steps: the rest of the job runs and
  // saves what was read, and the run then fails naming this step (save reads the record).
  if (result.status && keepGoing) {
    fs.appendFileSync(path.join(dir, 'failed-steps'), `${command.split('\n')[0].slice(0, 160)} (exit ${result.status})\n`);
    log(`::error::This step failed (exit ${result.status}). The rest of the job still runs and saves what was read, as on GitHub; the run will be marked failed.`);
    return 0;
  }
  return result.status;
}
// What --keep-going recorded, for the save step to report after saving.
export const failedSteps = (job, { cwd = process.cwd() } = {}) => {
  const file = path.join(stateDir(cwd, job), 'failed-steps');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [];
};
// After a save: a run with a --keep-going step that failed ends failed, naming it, once its data is saved.
export function finishSave(job, { cwd = process.cwd() } = {}) {
  const failed = failedSteps(job, { cwd });
  if (failed.length) fail(`What was read is saved, but ${failed.length} step(s) failed this run: ${failed.join('; ')}.`);
}

// ---------------------------------------------------------------------------------------------
// save
// ---------------------------------------------------------------------------------------------
export function checkPaths(paths, job = null) {
  if (!paths.length) fail('save needs --paths');
  const extra = EXTRA_SAVE_PATHS[job] || [];
  for (const p of paths) if (!extra.includes(p) && (!/^public\/data\/[A-Za-z0-9._-][A-Za-z0-9._/-]*$/.test(p) || p.split('/').some((part) => part === '..' || part === '.' || part === '')))
    fail(`Refusing to save "${p}": these jobs save only data under public/data/${extra.length ? ` and ${extra.join(', ')}` : ''}`);
  return paths;
}
const readable = (file) => {
  const bytes = fs.readFileSync(file);
  if (!bytes.length) return false;
  if (file.endsWith('.json.gz')) { JSON.parse(gunzipSync(bytes).toString('utf8')); return true; }
  if (file.endsWith('.json')) { JSON.parse(bytes.toString('utf8')); return true; }
  return true;
};
// Files under the listed paths at a commit: path -> "mode oid". Read-only, from either repository.
function entries(repo, rev, paths) {
  const out = new Map();
  for (const line of git(repo, ['ls-tree', '-r', '-z', '--full-tree', rev, '--', ...paths]).stdout.split('\0').filter(Boolean)) {
    const tab = line.indexOf('\t');
    const [mode, , oid] = line.slice(0, tab).split(' ');
    out.set(line.slice(tab + 1), `${mode} ${oid}`);
  }
  return out;
}
const differing = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((file) => a.get(file) !== b.get(file)).sort();
function staged(repo, tip, paths) {
  const listed = git(repo, ['diff', '--cached', '--name-status', '--no-renames', '-z', tip, '--', ...paths]).stdout.split('\0').filter(Boolean);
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
  fetcher = fetch, now = new Date(), log = console.log, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), tempRoot = os.tmpdir() } = {}) {
  const dir = stateDir(cwd, job);
  if (fs.existsSync(path.join(dir, 'missing-key'))) fail(`Nothing was saved: ${fs.readFileSync(path.join(dir, 'missing-key'), 'utf8').trim().split('\n').join(' and ')} is not saved in Munshot (see the step that needs it).`);
  const token = env[TOKEN_NAME];
  if (!token || /\s/.test(token)) fail(`${TOKEN_NAME} is not set for this job's save step, so nothing was saved. Add it to Munshot's secrets: a fine-grained GitHub key for ${REPOSITORY} only, with Contents and Actions read and write, made while signed in to GitHub as the repository's owner (a collaborator's key cannot reach it).`);
  secret = token;
  if (!message || /[\r\n]/.test(message)) fail('save needs a one-line --message');
  checkPaths(paths, job);
  for (const file of followUps) if (!FOLLOW_UPS.includes(file)) fail(`Refusing to start ${file}: follow-ups are limited to ${FOLLOW_UPS.join(', ')}`);
  const baseFile = path.join(dir, 'base');
  if (!fs.existsSync(baseFile)) fail('The prepare step did not run for this job');
  if (fs.existsSync(path.join(dir, 'source-refused'))) { log('Nothing to save: the source refused this runner this run, and the committed data is unchanged.'); return { saved: false, reason: 'source-refused' }; }
  const base = fs.readFileSync(baseFile, 'utf8').trim();
  // Reads only, on the stored copy: where this run started, and its files there.
  if (git(cwd, ['rev-parse', 'HEAD']).stdout.trim() !== base) fail('This checkout moved during the run; nothing was saved');
  const atBase = entries(cwd, base, paths);

  const temp = fs.mkdtempSync(path.join(tempRoot, 'glow-munshot-save-'));
  try {
    const repo = path.join(temp, 'repo');
    const withKey = { env: { ...cleanEnv(env, cwd), [TOKEN_NAME]: token, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '' } };
    const auth = ['-c', 'credential.helper=', '-c', `credential.helper=${CREDENTIAL_HELPER}`, '-c', 'credential.useHttpPath=false'];
    git(temp, [...auth, 'clone', '--quiet', '--depth=1', '--single-branch', '--branch', 'main', '--no-tags', '--no-checkout', '--filter=blob:none', remote, repo], withKey);
    const stamp = now.toISOString().slice(0, 16).replace('T', ' ');
    let pushed = null;
    for (let attempt = 1; attempt <= 4 && !pushed; attempt++) {
      if (attempt > 1) git(repo, [...auth, 'fetch', '--quiet', '--depth=1', '--no-tags', 'origin', '+refs/heads/main:refs/remotes/origin/main'], withKey);
      const tip = git(repo, ['rev-parse', 'refs/remotes/origin/main']).stdout.trim();
      if (tip !== base) {
        const overlap = differing(atBase, entries(repo, tip, paths));
        if (overlap.length) fail(`Nothing was saved: main changed ${overlap.length} of this job's files since this run began (another run saved newer data first, e.g. ${overlap[0]}). Nothing was overwritten; the next run starts from the newer copy.`);
      }
      // main's tip, then this run's copy of exactly the listed paths, read from the checkout. Main
      // holds the same copy of those paths as this run's start (checked above), so the commit is
      // exactly this run's change, on top of everything else main has.
      git(repo, ['read-tree', tip]);
      for (const p of paths) {
        if (fs.existsSync(path.join(cwd, p)) || git(repo, ['ls-files', '--', p]).stdout.trim()) git(repo, [`--work-tree=${cwd}`, 'add', '-A', '--', p]);
      }
      const rows = staged(repo, tip, paths);
      if (!rows.length) { log('No changes to save.'); return { saved: false, reason: 'unchanged' }; }
      for (const { status, file } of rows) {
        if (status === 'D') { if (paths.includes(file)) fail(`Refusing to save: the capture removed ${file}; the committed copy is kept`); continue; }
        let ok = false;
        try { ok = readable(path.join(cwd, file)); } catch { ok = false; }
        if (!ok) fail(`Refusing to save: ${file} is empty or unreadable; the committed copy is kept`);
      }
      for (const p of paths) {
        const had = git(repo, ['ls-tree', '-r', '--name-only', '--full-tree', tip, '--', p]).stdout.trim();
        if (had && had !== p && !git(repo, ['ls-files', '--', p]).stdout.trim()) fail(`Refusing to save: the capture left ${p} with no files; the committed copy is kept`);
      }
      // The blobs main already has are not downloaded: the tree is written without checking for them.
      const tree = git(repo, ['write-tree', '--missing-ok']).stdout.trim();
      const commit = git(repo, [...COMMITTER, 'commit-tree', tree, '-p', tip, '-m', `${message} (${stamp} UTC)`, '-m', `Munshot-Job: ${job}`]).stdout.trim();
      // --no-thin: a thin pack would read main's older copies of the changed files, which this clone
      // does not hold, to send them as differences.
      const push = git(repo, [...auth, 'push', '--quiet', '--no-thin', 'origin', `${commit}:refs/heads/main`], { ...withKey, allowFail: true });
      if (push.status === 0) { pushed = commit; break; }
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
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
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
    const o = options(rest, ['source-refused', 'partial', 'keys', 'may-fail', 'keep-going']);
    if (!o.rest?.length) fail('run needs -- <command>');
    return run(job, o.rest.join(' '), { sourceRefused: code(o['source-refused'], 'source-refused'), partial: code(o.partial, 'partial'),
      keys: o.keys || [], mayFail: Boolean(o['may-fail']), keepGoing: Boolean(o['keep-going']) });
  }
  if (command === 'save') {
    const o = options(rest, ['message', 'paths', 'follow-ups']);
    await save(job, { message: (o.message || []).join(' '), paths: o.paths || [], followUps: o['follow-ups'] || [] });
    finishSave(job);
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
