#!/usr/bin/env node
// Failure injection against a fixture GitHub. No network, no merge, no dispatch.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { mergeWhenGreen, mergeDecision, latestVerify, codeOverlap, globMatch, pushWorkflows, followUpsFor, LABEL, MAX_UPDATES } from './merge-when-green.mjs';

const repo = 'techmuns/Glow-Central-Research', sha = n => String(n).repeat(40).slice(0, 40), HEAD = sha('a'), T0 = '2026-11-26T08:00:00Z';
const run = (over = {}) => ({ id: 10, head_sha: HEAD, event: 'pull_request', status: 'completed', conclusion: 'success', created_at: T0, head_repository: { full_name: repo }, ...over });
const pull = (over = {}) => ({ number: 7, state: 'open', title: 'A change', draft: false, mergeable: true, labels: [{ name: LABEL }],
  base: { ref: 'main', repo: { full_name: repo } }, head: { sha: HEAD, repo: { full_name: repo } }, ...over });

// --- The decision alone -----------------------------------------------------------------------
const decide = (pr, runs = [run()]) => mergeDecision({ pr, runs, repo }).reason;
assert.equal(decide(pull()), 'green');
for (const [change, reason] of [[{ labels: [] }, 'not-labelled'], [{ labels: [{ name: 'bug' }] }, 'not-labelled'], [{ draft: true }, 'draft'], [{ state: 'closed' }, 'closed'],
  [{ base: { ref: 'release', repo: { full_name: repo } } }, 'not-main'], [{ head: { sha: HEAD, repo: { full_name: 'someone/fork' } } }, 'fork'],
  [{ head: { sha: HEAD, repo: null } }, 'fork'], [{ mergeable: false }, 'conflict'], [{ mergeable: null }, 'mergeability-unknown']])
  assert.equal(decide(pull(change)), reason);
assert.equal(decide(pull(), []), 'no-verify-run');
assert.equal(decide(pull(), [run({ head_sha: sha('b') })]), 'no-verify-run', 'A green run for an older commit says nothing about this one');
assert.equal(decide(pull(), [run({ head_repository: { full_name: 'someone/fork' } })]), 'no-verify-run');
assert.equal(decide(pull(), [run({ event: 'push' })]), 'no-verify-run');
assert.equal(decide(pull(), [run({ status: 'in_progress', conclusion: null })]), 'verify-running');
for (const conclusion of ['failure', 'cancelled', 'timed_out', 'action_required', 'skipped']) assert.equal(decide(pull(), [run({ conclusion })]), `verify-${conclusion}`);
assert.equal(decide(pull(), [run(), run({ id: 11, created_at: '2026-11-26T08:30:00Z', conclusion: 'failure' })]), 'verify-failure', 'The newest run for the commit decides, not the best one');
assert.equal(decide(pull(), [run({ conclusion: 'failure' }), run({ id: 12, created_at: '2026-11-26T08:40:00Z', event: 'workflow_dispatch' })]), 'verify-failure',
  'A run dispatched on the branch tested the branch alone, so it never stands in for the pull request run');
assert.equal(decide(pull(), [run({ event: 'workflow_dispatch' })]), 'no-verify-run');
assert.equal(latestVerify([run({ id: 3 }), run({ id: 9 })], { sha: HEAD, repo }).id, 9, 'Equal times fall back to the run id');
assert.deepEqual(codeOverlap(['public/js/a.js', 'public/data/news.json', 'docs/EXAMPLE.md', 'scripts/b.mjs'], ['public/js/a.js', 'public/data/news.json', 'docs/EXAMPLE.md', 'worker/c.mjs']), ['public/js/a.js'],
  'Capture data and prose are not a reason to hold a pull request');

// --- Path filters ------------------------------------------------------------------------------
assert(globMatch('public/**', 'public/js/a/b.js') && globMatch('worker/upstox*.mjs', 'worker/upstox-auth.mjs') && globMatch('wrangler.jsonc', 'wrangler.jsonc'));
assert(!globMatch('worker/upstox*.mjs', 'worker/lib/upstox.mjs') && !globMatch('scripts/*mutual-funds*.mjs', 'scripts/lib/mutual-funds.mjs') && !globMatch('wrangler.jsonc', 'wranglerXjsonc'));
assert(globMatch('scripts/lib/breakout-*.mjs', 'scripts/lib/breakout-handover.mjs') && globMatch('**/*.js', 'a/b/c.js') && globMatch('src/[ab].js', 'anything'), 'Unsupported syntax answers yes');
const real = pushWorkflows();
const byFile = Object.fromEntries(real.map(w => [w.file, w.paths]));
assert.equal(byFile['verify.yml'], null, 'Verify runs on every push to main');
assert(byFile['deploy.yml'].includes('public/**') && byFile['deploy.yml'].includes('wrangler.jsonc'));
assert(byFile['ipo-platform-refresh.yml'].includes('scripts/collect-ipo-platform.mjs'), 'Inline path lists are read too');
assert(!('merge-when-green.yml' in byFile) && !('sync-upstream.yml' in byFile));
for (const file of Object.keys(byFile)) assert(byFile[file] === null || byFile[file].length > 0, `${file} has a readable push filter`);
// Every workflow with a push trigger is found: a missed one would never restart after a token merge.
for (const file of readdirSync(new URL('../.github/workflows/', import.meta.url)).filter(name => name.endsWith('.yml')))
  assert.equal(/^ {2}push:/m.test(readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8')), file in byFile, `${file} push trigger`);
assert.deepEqual(followUpsFor(['docs/EXAMPLE.md'], real), ['verify.yml']);
assert(followUpsFor(['public/js/app.js'], real).includes('deploy.yml') && !followUpsFor(['public/js/app.js'], real).includes('breakouts-refresh.yml'));
assert(followUpsFor(['worker/index.js'], real).includes('breakouts-refresh.yml') && followUpsFor(['scripts/lib/alert-pool-build.mjs'], real).includes('alert-pool-refresh.yml'));
assert.deepEqual(followUpsFor(['a/x.js', 'a/skip.js'], [{ file: 'w.yml', paths: ['a/**', '!a/skip.js'] }]), ['w.yml']);
assert.deepEqual(followUpsFor(['a/skip.js'], [{ file: 'w.yml', paths: ['a/**', '!a/skip.js'] }]), []);

// --- The whole sweep against a fixture GitHub --------------------------------------------------
// Two commits of main as git trees: `mainFiles` are the paths that differ between them.
const BASE = ['public/js/a.js', 'public/js/b.js', 'public/js/tabs/t.js', 'public/data/news.json', 'public/data/x.json', 'public/sw.js', 'docs/EXAMPLE.md', 'worker/other.mjs', 'scripts/lib/alert-pool-build.mjs', '.github/workflows/deploy.yml', 'gone.txt'];
function trees(mainFiles, { added = [], removed = [] } = {}) {
  const store = new Map(), blob = (path, version) => createHash('sha1').update(`${path}@${version}`).digest('hex');
  const build = (files, prefix = '') => {
    const names = new Map();
    for (const [path, id] of files) if (path.startsWith(prefix)) { const rest = path.slice(prefix.length), cut = rest.indexOf('/'); names.set(cut < 0 ? rest : rest.slice(0, cut), cut < 0 ? id : null); }
    const entries = [...names].map(([name, id]) => id ? { path: name, type: 'blob', sha: id } : { path: name, type: 'tree', sha: build(files, `${prefix}${name}/`) });
    const id = createHash('sha1').update(JSON.stringify(entries)).digest('hex'); store.set(id, entries); return id;
  };
  const before = new Map([...new Set([...BASE, ...mainFiles, ...removed])].filter(path => !added.includes(path)).map(path => [path, blob(path, 1)]));
  const after = new Map([...before].filter(([path]) => !removed.includes(path)).map(([path]) => [path, blob(path, mainFiles.includes(path) ? 2 : 1)]));
  for (const path of added) after.set(path, blob(path, 2));
  const data = files => store.get(store.get(build(files)).find(e => e.path === 'public').sha).find(e => e.path === 'data').sha;
  return { store, before: build(before), after: build(after), dataTrees: [data(before), data(after)] };
}
function github({ prs = [pull()], runs = [run()], prFiles = { 7: ['public/js/a.js'], 8: ['public/js/b.js'] }, mainFiles = [], added = [], removed = [], comments = {}, mergeStatus = {}, updateStatus = 202, mergeableAfter = null, failPull = null, truncated = false } = {}) {
  const calls = [], state = { prs: new Map(prs.map(pr => [pr.number, structuredClone(pr)])), comments: structuredClone(comments), merged: [], reads: {}, opened: [] };
  const git = trees(mainFiles, { added, removed }), MAIN_WAS = sha('c'), MAIN_IS = sha('f');
  const fetcher = async (url, options = {}) => {
    const u = new URL(url), path = u.pathname.replace(`/repos/${repo}`, ''), method = options.method || 'GET', token = options.headers.authorization.replace('Bearer ', '');
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ method, path, token, body });
    assert.equal(options.redirect, 'error'); assert.equal(u.origin, 'https://api.github.com');
    if (method === 'GET') assert.equal(token, 'workflow', 'Reads never use the merge token');
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
    let m;
    if (method === 'GET' && path === '/issues') { assert.equal(u.searchParams.get('labels'), LABEL); return json(u.searchParams.get('page') !== '1' ? [] : [...state.prs.values()].filter(pr => pr.state === 'open' && pr.labels.some(l => l.name === LABEL)).map(pr => ({ number: pr.number, pull_request: {} })).concat([{ number: 999 }])); }
    if (method === 'GET' && (m = path.match(/^\/pulls\/(\d+)$/))) {
      if (+m[1] === failPull) return json({ message: 'Server Error' }, 500);
      const pr = state.prs.get(+m[1]); state.reads[m[1]] = (state.reads[m[1]] || 0) + 1;
      return json(mergeableAfter && state.reads[m[1]] >= mergeableAfter ? { ...pr, mergeable: true } : pr);
    }
    if (method === 'GET' && path === `/actions/workflows/verify.yml/runs`) return json({ workflow_runs: runs.filter(r => r.head_sha === u.searchParams.get('head_sha')) });
    if (method === 'GET' && (m = path.match(/^\/issues\/(\d+)\/comments$/))) return json(u.searchParams.get('page') === '1' ? (state.comments[m[1]] || []) : []);
    if (method === 'GET' && path === '/commits') { state.until = u.searchParams.get('until'); assert.equal(u.searchParams.get('sha'), 'main'); return json([{ sha: MAIN_WAS }]); }
    if (method === 'GET' && path === '/git/ref/heads/main') return json({ object: { sha: MAIN_IS } });
    if (method === 'GET' && (m = path.match(/^\/git\/trees\/([a-f0-9]{40})$/))) {
      const id = m[1] === MAIN_WAS ? git.before : m[1] === MAIN_IS ? git.after : m[1]; state.opened.push(id);
      return json({ sha: id, truncated, tree: git.store.get(id) });
    }
    if (method === 'GET' && (m = path.match(/^\/pulls\/(\d+)\/files$/))) return json(u.searchParams.get('page') === '1' ? (prFiles[m[1]] || []).map(filename => ({ filename })) : []);
    if (method === 'POST' && (m = path.match(/^\/issues\/(\d+)\/comments$/))) { assert.equal(token, 'workflow'); (state.comments[m[1]] ||= []).push({ body: body.body }); return json({}, 201); }
    if (method === 'PUT' && (m = path.match(/^\/pulls\/(\d+)\/update-branch$/))) { assert.equal(token, 'person'); assert.equal(body.expected_head_sha, HEAD); return json({}, updateStatus); }
    if (method === 'PUT' && (m = path.match(/^\/pulls\/(\d+)\/merge$/))) {
      assert.deepEqual(body, { merge_method: 'squash', sha: state.prs.get(+m[1]).head.sha }, 'Squash, pinned to the verified head commit');
      const status = mergeStatus[token] ?? 200;
      if (status !== 200) return json({ message: `refused ${status}` }, status);
      state.merged.push({ number: +m[1], token }); state.prs.get(+m[1]).state = 'closed';
      return json({ merged: true, sha: sha('e') });
    }
    if (method === 'POST' && (m = path.match(/^\/actions\/workflows\/([\w.-]+)\/dispatches$/))) { assert.equal(token, 'workflow'); assert.deepEqual(body, { ref: 'main' }); return new Response(null, { status: 204 }); }
    throw Error(`Unexpected ${method} ${path}`);
  };
  const sweep = (env = {}) => mergeWhenGreen({ env: { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: 'workflow', MERGE_TOKEN: 'person', ...env }, fetcher, sleep: async () => {}, workflows: real });
  return { calls, state, sweep, git, writes: () => calls.filter(c => c.method !== 'GET') };
}

// Green, clean, nothing moved: merged as a person, and nothing else is written.
let g = github(), report = await g.sweep();
assert.deepEqual(g.state.merged, [{ number: 7, token: 'person' }]); assert.equal(report.results[0].reason, 'merged'); assert.equal(report.results[0].by, 'merge-token');
assert.deepEqual(g.writes().map(c => c.path), ['/pulls/7/merge'], 'A merge by a person starts its own push workflows');
assert.equal(g.state.until, T0, 'Main is read as it was when the run was created');
assert.equal(g.state.opened.length, 2, 'Identical trees are settled at the root');

// Not ready in every way: nothing is merged, nothing is said.
for (const fixture of [{ prs: [pull({ labels: [] })] }, { prs: [pull({ draft: true })] }, { prs: [pull({ head: { sha: HEAD, repo: { full_name: 'someone/fork' } } })] },
  { runs: [run({ conclusion: 'failure' })] }, { runs: [run({ status: 'queued', conclusion: null })] }, { runs: [] }, { runs: [run({ event: 'workflow_dispatch' })] }, { prs: [pull({ mergeable: null })] }]) {
  g = github(fixture); report = await g.sweep(); assert.equal(g.state.merged.length, 0); assert.equal(g.writes().length, 0, JSON.stringify(report.results));
}

// GitHub had not finished computing mergeability: one more look in the same run lands it.
g = github({ prs: [pull({ mergeable: null })], mergeableAfter: 3 }); report = await g.sweep();
assert.equal(g.state.merged.length, 1, 'Two pull requests that go green together both land in one run');

// A conflict is said once per head commit, never merged, never repeated.
g = github({ prs: [pull({ mergeable: false })] }); report = await g.sweep(); report = await g.sweep();
assert.equal(g.state.merged.length, 0); assert.equal(g.state.comments[7].length, 1); assert.match(g.state.comments[7][0].body, /conflicts with `main`/);
assert.match(g.state.comments[7][0].body, new RegExp(`<!-- merge-when-green:${HEAD}:conflict -->`));

// Main changed the same code after the run: the branch is brought up to date, at most twice, then it is said.
g = github({ mainFiles: ['public/js/a.js', 'public/data/x.json'] }); report = await g.sweep();
assert.equal(report.results[0].reason, 'updated-branch'); assert.deepEqual(report.results[0].overlap, ['public/js/a.js']); assert.equal(g.state.merged.length, 0);
assert.deepEqual(g.writes().map(c => c.path), ['/pulls/7/update-branch', '/issues/7/comments']);
const twice = Array.from({ length: MAX_UPDATES }, (_, i) => ({ body: `x <!-- merge-when-green:${sha(i + 1)}:updated -->` }));
g = github({ mainFiles: ['public/js/a.js'], comments: { 7: twice } }); report = await g.sweep(); report = await g.sweep();
assert.equal(report.results[0].reason, 'main-overlap'); assert.equal(g.writes().filter(c => c.path.endsWith('update-branch')).length, 0, 'No third automatic update');
assert.equal(g.state.comments[7].length, MAX_UPDATES + 1, 'The overlap is said once');
g = github({ mainFiles: ['public/js/a.js'] }); report = await g.sweep({ MERGE_TOKEN: '' });
assert.equal(report.results[0].reason, 'main-overlap', 'The workflow token cannot start Verify, so it never updates a branch'); assert.equal(g.state.merged.length, 0);
g = github({ mainFiles: ['public/js/a.js'], updateStatus: 422 }); report = await g.sweep(); assert.equal(report.results[0].reason, 'main-overlap');
// Captures and prose moving on main hold nothing.
g = github({ mainFiles: ['public/data/news.json', 'docs/EXAMPLE.md', 'worker/other.mjs'], prFiles: { 7: ['public/js/a.js', 'docs/EXAMPLE.md', 'public/data/news.json'] } }); await g.sweep(); assert.equal(g.state.merged.length, 1);

// The capture data is never opened, however much of it moved; only directories that differ are.
g = github({ mainFiles: ['public/data/news.json', 'public/data/x.json'] }); await g.sweep(); assert.equal(g.state.merged.length, 1);
assert(!g.state.opened.some(id => g.git.dataTrees.includes(id)), 'public/data is skipped by name, not walked');
assert.equal(g.state.opened.length, 4, 'Root and public/, before and after');
// A file main added or deleted counts as changed; a deeper directory is opened only when it differs.
g = github({ prs: [pull()], prFiles: { 7: ['public/js/tabs/new.js', 'gone.txt'] }, added: ['public/js/tabs/new.js'], removed: ['gone.txt'] }); report = await g.sweep({ MERGE_TOKEN: '' });
assert.deepEqual(report.results[0].overlap, ['gone.txt', 'public/js/tabs/new.js']);
// A directory listing GitHub cut short is not a clean answer.
g = github({ mainFiles: ['worker/other.mjs'], truncated: true }); report = await g.sweep(); assert.equal(report.results[0].reason, 'check-failed'); assert.equal(g.state.merged.length, 0);

// The merge token is refused or absent: the workflow token merges and starts what a person's merge would have.
for (const env of [{}, { MERGE_TOKEN: '' }]) {
  g = github({ mergeStatus: { person: 403 }, prFiles: { 7: ['public/js/a.js', 'scripts/lib/alert-pool-build.mjs'] } }); report = await g.sweep(env);
  assert.deepEqual(g.state.merged, [{ number: 7, token: 'workflow' }]); assert.equal(report.results[0].by, 'workflow-token');
  assert.deepEqual(report.results[0].followUps.map(f => f.file).sort(), ['alert-pool-refresh.yml', 'deploy.yml', 'verify.yml']);
  assert(report.results[0].followUps.every(f => f.requested));
}
// Neither token may land it: reported, and a workflow change says which token it needs.
g = github({ mergeStatus: { person: 403, workflow: 403 }, prFiles: { 7: ['.github/workflows/deploy.yml'] } }); report = await g.sweep();
assert.equal(report.results[0].reason, 'merge-refused-403'); assert.match(g.state.comments[7][0].body, /MERGE_TOKEN/); assert.equal(g.state.merged.length, 0);
// The head moved between the check and the merge: GitHub refuses the pinned commit, and nothing else happens.
g = github({ mergeStatus: { person: 409 } }); report = await g.sweep(); assert.equal(report.results[0].reason, 'merge-refused-409'); assert.equal(g.state.merged.length, 0); assert.equal(g.writes().length, 1);

// Several labelled pull requests: every one is considered, oldest first, and one failing read stops nothing.
g = github({ prs: [pull({ number: 9, head: { sha: sha('b'), repo: { full_name: repo } } }), pull(), pull({ number: 8, draft: true })], runs: [run()] }); report = await g.sweep();
assert.deepEqual(report.results.map(r => [r.number, r.reason]), [[7, 'merged'], [8, 'draft'], [9, 'no-verify-run']]); assert.equal(report.checked, 3);
g = github({ prs: [pull(), pull({ number: 8 })], failPull: 7 }); report = await g.sweep();
assert.deepEqual(report.results.map(r => [r.number, r.reason]), [[7, 'check-failed'], [8, 'merged']]); assert.match(report.results[0].message, /read failed \(500\)/);
await assert.rejects(mergeWhenGreen({ env: { GITHUB_REPOSITORY: 'not a repo', GITHUB_TOKEN: 'x' } }), /unavailable/);
await assert.rejects(mergeWhenGreen({ env: { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: '' } }), /unavailable/);

// --- The workflow itself -----------------------------------------------------------------------
const workflow = readFileSync(new URL('../.github/workflows/merge-when-green.yml', import.meta.url), 'utf8');
assert.match(workflow, /^ {10}ref: main$/m, 'Only main is ever checked out');
assert(!/head\.sha|head_sha|head\.ref|head_branch\s*}}|pull_request\.head\.ref|download-artifact|cancel-in-progress: true/.test(workflow.replace(/head_branch == 'main'/, '')), 'No pull request code, ref or artifact reaches the runner');
assert.match(workflow, /persist-credentials: false/); assert.match(workflow, /group: merge-when-green\n\s+cancel-in-progress: false/);
assert.match(workflow, /workflow_run\.head_repository\.full_name == github\.repository/); assert.match(workflow, /pull_request\.head\.repo\.full_name == github\.repository/);
assert.match(workflow, /github\.event\.label\.name == 'merge-when-green'/); assert.match(workflow, /workflows: \[Verify\]/);
assert(!/^\s+schedule:/m.test(workflow), 'Verify completions are the clock; a cron here would only read as overdue');
assert.equal((workflow.match(/secrets\./g) || []).length, 2, 'The merge token is the only secret, and only the merge step sees it');
console.log('PASS merge when green: label, draft, fork and base gates; newest run for the exact commit; conflicts and overlaps said once; bounded branch updates; pinned squash merge; token fallback with the push workflows a merge by hand would start.');
