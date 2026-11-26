#!/usr/bin/env node
// MERGE A FINISHED PULL REQUEST THE MOMENT ITS VERIFY RUN PASSES.
//
// Nothing wakes an agent session when CI goes green, so a finished pull request waited for a
// person to notice. Measured on the 26 pull requests merged 25-26 Nov 2026: one sat 408 minutes
// after its last Verify run finished, three more sat 30-45 minutes. GitHub's own auto-merge cannot
// do this here: it only holds a pull request for REQUIRED checks, `main` has none, and requiring
// them would also refuse the ~240 capture commits a day that push straight to `main`.
//
// So the author says "finished" with a label, and this decides the rest on every Verify success:
//
//   merge-when-green   on an open, non-draft pull request from a branch of THIS repository into main
//   + the newest Verify run for its CURRENT head commit completed with `success`
//   + GitHub reports no merge conflict
//   + nothing merged to main since that run started changed a code file this pull request also
//     changes (Verify tested the pull request merged into main AS IT WAS THEN). That is read from
//     git tree hashes, directory by directory: GitHub's compare endpoint answers "this diff is
//     taking too long to generate" on this repository's multi-megabyte capture files.
//   = squash-merge, pinned to that head commit, so a push in between refuses the merge.
//
// A conflict or an overlapping change is said once on the pull request (which wakes a session
// with Auto-fix on) and never guessed at. With the merge token, an overlap is first brought up to
// date by GitHub's own "update branch" (at most twice), which starts a fresh Verify run.
//
// TWO TOKENS. A merge made with the workflow token starts no push workflow (no Deploy, no Verify
// on main, no collector restart) and cannot land a change to `.github/workflows/`. So the merge is
// made with MERGE_TOKEN when there is one, exactly as a person's merge, and only falls back to
// the workflow token, after which it dispatches the push workflows the change would have started.
//
// It never checks out, reads or runs a pull request's code: everything here is an API call about it.
import { readFileSync, readdirSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const LABEL = 'merge-when-green';
export const VERIFY = 'verify.yml';
export const MAX_UPDATES = 2;
const API = 'https://api.github.com';
const MARK = (sha, kind) => `<!-- merge-when-green:${sha}:${kind} -->`;
// Robot captures and prose cannot change what Verify tested for another pull request.
const isCode = file => !file.startsWith('public/data/') && !/\.md$/i.test(file);

/**
 * The newest pull_request Verify run for exactly this head commit, from this repository. Only that
 * event tests the pull request MERGED INTO main; a run somebody dispatched on the branch tests the
 * branch alone, so it is extra evidence for a person and never the signal to merge.
 */
export function latestVerify(runs, { sha, repo }) {
  return [...runs].filter(run => run.head_sha === sha && run.head_repository?.full_name === repo && run.event === 'pull_request')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id)[0] || null;
}

/** Everything that can be decided from the pull request and its runs alone. Pure. */
export function mergeDecision({ pr, runs, repo }) {
  if (pr.state !== 'open') return { merge: false, reason: 'closed' };
  if (!(pr.labels || []).some(label => label.name === LABEL)) return { merge: false, reason: 'not-labelled' };
  if (pr.draft) return { merge: false, reason: 'draft' };
  if (pr.base?.ref !== 'main' || pr.base?.repo?.full_name !== repo) return { merge: false, reason: 'not-main' };
  if (pr.head?.repo?.full_name !== repo) return { merge: false, reason: 'fork' };
  if (!/^[a-f0-9]{40}$/.test(pr.head?.sha || '')) return { merge: false, reason: 'head-unknown' };
  const run = latestVerify(runs, { sha: pr.head.sha, repo });
  if (!run) return { merge: false, reason: 'no-verify-run' };
  if (run.status !== 'completed') return { merge: false, reason: 'verify-running', run };
  if (run.conclusion !== 'success') return { merge: false, reason: `verify-${run.conclusion || 'unknown'}`, run };
  if (pr.mergeable === false) return { merge: false, reason: 'conflict', run };
  if (pr.mergeable !== true) return { merge: false, reason: 'mergeability-unknown', run };
  return { merge: true, reason: 'green', run };
}

export const codeOverlap = (prFiles, mainFiles) => {
  const moved = new Set(mainFiles.filter(isCode));
  return prFiles.filter(file => isCode(file) && moved.has(file)).sort();
};

// GitHub's path-filter globs, the subset these workflows use. Anything else answers "matches":
// asking for a run that was not needed is harmless, missing one is not.
export function globMatch(glob, file) {
  if (/[?+\[\]{}]/.test(glob)) return true;
  const source = glob.replace(/[.^$()|\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*');
  return new RegExp(`^${source}$`).test(file);
}
const list = text => text.split(',').map(item => item.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
/** Every workflow a push to main starts, with its path filter (null = every push). */
export function pushWorkflows(dir = fileURLToPath(new URL('../.github/workflows/', import.meta.url))) {
  const found = [];
  for (const file of readdirSync(dir).filter(name => /\.ya?ml$/.test(name)).sort()) {
    const lines = readFileSync(join(dir, file), 'utf8').split('\n');
    const start = lines.findIndex(line => /^ {2}push:\s*$/.test(line));
    if (start < 0) continue;
    const block = [];
    for (let i = start + 1; i < lines.length && !/^ {0,2}\S/.test(lines[i]); i++) block.push(lines[i]);
    const read = key => {
      const at = block.findIndex(line => new RegExp(`^ {4}${key}:`).test(line));
      if (at < 0) return null;
      const inline = block[at].match(/\[(.*)\]\s*$/);
      if (inline) return list(inline[1]);
      const items = [];
      for (let i = at + 1; i < block.length && /^ {6}- /.test(block[i]); i++) items.push(...list(block[i].replace(/^ {6}- /, '').replace(/\s+#.*$/, '')));
      return items;
    };
    const branches = read('branches');
    if (branches && !branches.some(branch => globMatch(branch, 'main'))) continue;
    // A filter this cannot read (paths-ignore, tags) means "every push": never a missed run.
    const unreadable = block.some(line => /^ {4}(paths-ignore|tags|tags-ignore|branches-ignore):/.test(line));
    found.push({ file, paths: unreadable ? null : read('paths') });
  }
  return found;
}
export function followUpsFor(files, workflows) {
  return workflows.filter(({ paths }) => {
    if (!paths) return true;
    // Later patterns win, and a leading "!" excludes, as GitHub evaluates them.
    return files.some(file => paths.reduce((hit, glob) => glob.startsWith('!') ? (globMatch(glob.slice(1), file) ? false : hit) : (globMatch(glob, file) || hit), false));
  }).map(({ file }) => file);
}

function client({ repo, fetcher }) {
  return async (token, method, path, body) => {
    const response = await fetcher(`${API}/repos/${repo}${path}`, { method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'GlowMergeWhenGreen', ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    let value = null; try { value = text ? JSON.parse(text) : null; } catch { /* a non-JSON refusal is still a refusal */ }
    return { status: response.status, ok: response.ok, value };
  };
}

export async function mergeWhenGreen({ env = process.env, fetcher = fetch, sleep = ms => new Promise(done => setTimeout(done, ms)), workflows = pushWorkflows() } = {}) {
  const repo = env.GITHUB_REPOSITORY, own = env.GITHUB_TOKEN, merger = env.MERGE_TOKEN || '';
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !own) throw Error('Repository or workflow token unavailable');
  const call = client({ repo, fetcher });
  const get = async path => { const reply = await call(own, 'GET', path); if (!reply.ok) throw Error(`GitHub read failed (${reply.status}) ${path.split('?')[0]}`); return reply.value; };
  const pages = async (path, limit = 10) => {
    const all = [];
    for (let page = 1; page <= limit; page++) {
      const batch = await get(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      if (!Array.isArray(batch)) throw Error('GitHub list was not a list');
      all.push(...batch); if (batch.length < 100) return all;
    }
    throw Error(`GitHub list too long ${path.split('?')[0]}`);
  };
  // Code files that differ between two commits, from tree hashes alone. Only directories whose
  // hash differs are opened, and the capture data is never opened at all.
  const trees = new Map();
  const tree = async sha => {
    if (!sha) return new Map();
    if (!trees.has(sha)) {
      const value = await get(`/git/trees/${sha}`);
      if (value.truncated || !Array.isArray(value.tree)) throw Error('a directory listing was incomplete');
      trees.set(sha, new Map(value.tree.map(entry => [entry.path, entry])));
    }
    return trees.get(sha);
  };
  const changedCode = async (before, after, prefix = '') => {
    if (before === after) return [];
    const [a, b] = [await tree(before), await tree(after)], out = [];
    for (const name of new Set([...a.keys(), ...b.keys()])) {
      const x = a.get(name), y = b.get(name), path = prefix + name;
      if (x?.sha === y?.sha && x?.type === y?.type) continue;
      if (path === 'public/data') continue;
      if (x?.type === 'tree' || y?.type === 'tree') out.push(...await changedCode(x?.type === 'tree' ? x.sha : null, y?.type === 'tree' ? y.sha : null, `${path}/`));
      if ((x && x.type !== 'tree') || (y && y.type !== 'tree')) out.push(path);
    }
    return out;
  };
  const results = [];
  const labelled = (await pages(`/issues?state=open&labels=${LABEL}`, 2)).filter(issue => issue.pull_request).map(issue => issue.number).sort((a, b) => a - b);
  const consider = async (number, result) => {
    try {
      let pr = await get(`/pulls/${number}`);
      // GitHub computes mergeability lazily after main moves; one short second look is enough.
      if (pr.mergeable == null && pr.state === 'open') { await sleep(4000); pr = await get(`/pulls/${number}`); }
      const sha = pr.head?.sha;
      const runs = (await get(`/actions/workflows/${VERIFY}/runs?head_sha=${sha}&per_page=50`)).workflow_runs || [];
      const decision = mergeDecision({ pr, runs, repo });
      Object.assign(result, { title: pr.title, sha, reason: decision.reason });
      const comments = ['conflict', 'green'].includes(decision.reason) ? await pages(`/issues/${number}/comments`) : [];
      delete result.message;
      const said = kind => comments.some(comment => String(comment.body || '').includes(MARK(sha, kind)));
      const say = async (kind, text) => { if (!said(kind)) await call(own, 'POST', `/issues/${number}/comments`, { body: `${text}\n\n${MARK(sha, kind)}` }); };
      if (decision.reason === 'conflict') {
        await say('conflict', `**merge-when-green:** Verify passed, but this pull request conflicts with \`main\`, so it cannot merge itself. Merge \`main\` into the branch, resolve the conflict and push. It merges on the next green Verify run.`);
        return;
      }
      if (!decision.merge) return;

      // What Verify did not see: main as it moved after this run was created.
      // The run tested the pull request merged into main as main was when the run was created.
      // Everything main gained after that is what Verify did not see.
      const tested = (await get(`/commits?sha=main&until=${encodeURIComponent(decision.run.created_at)}&per_page=1`))[0]?.sha;
      const current = (await get('/git/ref/heads/main')).object?.sha;
      if (!/^[a-f0-9]{40}$/.test(tested || '') || !/^[a-f0-9]{40}$/.test(current || '')) throw Error('the main commit this Verify run tested against is unknown');
      const mainFiles = await changedCode(tested, current);
      const files = (await pages(`/pulls/${number}/files`, 30)).map(file => file.filename);
      const overlap = codeOverlap(files, mainFiles);
      if (overlap.length) {
        const updates = comments.filter(comment => /<!-- merge-when-green:[a-f0-9]{40}:updated -->/.test(String(comment.body || ''))).length;
        const names = `${overlap.slice(0, 8).map(file => `\`${file}\``).join(', ')}${overlap.length > 8 ? ` and ${overlap.length - 8} more` : ''}`;
        if (merger && updates < MAX_UPDATES) {
          const updated = await call(merger, 'PUT', `/pulls/${number}/update-branch`, { expected_head_sha: sha });
          if (updated.status === 202) {
            Object.assign(result, { reason: 'updated-branch', overlap });
            await say('updated', `**merge-when-green:** \`main\` changed ${names} after this pull request's Verify run started, and this pull request changes ${overlap.length === 1 ? 'it' : 'them'} too. \`main\` has been merged into the branch so Verify tests the two together. It merges when that run passes.`);
            return;
          }
        }
        Object.assign(result, { reason: 'main-overlap', overlap });
        await say('overlap', `**merge-when-green:** Verify passed, but \`main\` has since changed ${names}, which this pull request also changes. Merge \`main\` into the branch, re-check and push. It merges on the next green Verify run.`);
        return;
      }

      const request = { merge_method: 'squash', sha };
      let merged = merger ? await call(merger, 'PUT', `/pulls/${number}/merge`, request) : null, by = 'merge-token';
      // An expired or under-scoped merge token must not stop a finished pull request.
      if (!merged || [401, 403, 404].includes(merged.status)) { result.mergeTokenStatus = merged?.status || 'absent'; merged = await call(own, 'PUT', `/pulls/${number}/merge`, request); by = 'workflow-token'; }
      if (!merged.ok || merged.value?.merged !== true) {
        Object.assign(result, { reason: `merge-refused-${merged.status}`, message: String(merged.value?.message || '').slice(0, 200) });
        if (merged.status === 403 && files.some(file => file.startsWith('.github/workflows/')))
          await say('needs-token', `**merge-when-green:** Verify passed, but this pull request changes a workflow file and the workflow token is not allowed to land one. Merge it by hand, or add a \`MERGE_TOKEN\` secret (Contents, Pull requests and Workflows: read and write).`);
        return;
      }
      Object.assign(result, { reason: 'merged', merged: true, by, commit: merged.value.sha });
      if (by === 'workflow-token') {
        // That merge started no push workflow. Start what a person's merge would have started.
        result.followUps = [];
        for (const file of followUpsFor(files, workflows)) {
          const asked = await call(own, 'POST', `/actions/workflows/${file}/dispatches`, { ref: 'main' });
          result.followUps.push({ file, requested: asked.status === 204 });
        }
      }
    } catch (error) { Object.assign(result, { reason: 'check-failed', message: String(error.message || error).slice(0, 200) }); }
  };
  for (const number of labelled) { const result = { number }; results.push(result); await consider(number, result); }
  // A merge above makes GitHub recompute every other pull request's mergeability. Give the ones
  // it had not finished one more look, so two that went green together both land in this run.
  const waiting = results.filter(result => result.reason === 'mergeability-unknown');
  if (waiting.length) { await sleep(10000); for (const result of waiting) await consider(result.number, result); }
  return { checked: labelled.length, results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await mergeWhenGreen();
  const lines = [`## Merge when green`, '', report.checked ? `${report.checked} pull request(s) carry the \`${LABEL}\` label.` : `No open pull request carries the \`${LABEL}\` label.`, '',
    ...report.results.map(r => `- #${r.number}${r.title ? ` ${r.title}` : ''}: **${r.reason}**${r.by ? ` (${r.by}${r.mergeTokenStatus ? `; merge token ${r.mergeTokenStatus}` : ''})` : ''}${r.overlap ? ` — ${r.overlap.slice(0, 5).join(', ')}` : ''}${r.message ? ` — ${r.message}` : ''}${r.followUps ? ` — started ${r.followUps.filter(f => f.requested).map(f => f.file).join(', ') || 'nothing'}` : ''}`)];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  for (const r of report.results) {
    if (r.by === 'workflow-token') console.log(`::warning title=Merged with the workflow token::#${r.number} merged, but the merge token was ${r.mergeTokenStatus}. Push workflows were dispatched instead; a pull request that changes a workflow file cannot merge this way.`);
    if (r.reason === 'check-failed' || /^merge-refused/.test(r.reason)) console.log(`::error title=Could not finish #${r.number}::${r.reason} ${r.message || ''}`);
  }
  // A pull request that is simply not ready is not a failure; a read or a merge that broke is.
  process.exitCode = report.results.some(r => r.reason === 'check-failed' || /^merge-refused-(?!405|409)/.test(r.reason)) ? 1 : 0;
}
