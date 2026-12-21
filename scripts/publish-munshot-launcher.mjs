#!/usr/bin/env node
// Copies the munshot-launcher/ folder of the current commit of main to the branch munshot-launcher, as
// one new commit on that branch. The branch keeps its own short history and never main's. It is the
// reviewed record of the launcher and the job files; nothing is started on Munshot from it (Munshot
// downloads every branch of the repository a job starts on, and this one has 1,600+, about 79 GB). The
// jobs start from the small private repository techmuns/glow-central-munshot, whose launcher.mjs is
// copied there by hand from this folder.
//
//   node scripts/publish-munshot-launcher.mjs [--dry-run]
//
// Needs only main's commit and trees here (a one-commit, blob-less checkout is enough). Fetches the
// launcher branch one commit deep, makes the commit with `git commit-tree` (the folder's own tree
// object, the branch's tip as parent, or none the first time), and pushes it. Pushes nothing when the
// branch already holds exactly this folder. The credentials are whatever `origin` already has
// (GitHub's workflow key in the publish workflow); nothing here reads a secret.
import { spawnSync } from 'node:child_process';

export const BRANCH = 'munshot-launcher', FOLDER = 'munshot-launcher';
// Named by their path on main, so nothing here reads like a docs-lane file (see .github/verify-scope.mjs).
const NEEDED = ['munshot-launcher/launcher.mjs', 'munshot-launcher/README.md', 'munshot-launcher/.munshot/workflows'];
const run = (cwd) => (args, { allowFail = false } = {}) => {
  const r = spawnSync('git', ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', ...args], { cwd, encoding: 'utf8' });
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args[0]} failed: ${String(r.stderr).trim().split('\n').slice(-2).join(' ')}`);
  return r;
};
export function publish({ dryRun = false, log = console.log, cwd = process.cwd() } = {}) {
  const git = run(cwd);
  const tree = git(['rev-parse', `HEAD:${FOLDER}`]).stdout.trim();
  const listing = git(['ls-tree', '-r', '--name-only', tree]).stdout.split('\n').filter(Boolean);
  for (const need of NEEDED) if (!listing.some((f) => `${FOLDER}/${f}` === need || `${FOLDER}/${f}`.startsWith(`${need}/`))) throw new Error(`${need} is missing; nothing published`);
  if (listing.some((f) => f.startsWith('public/') || f.endsWith('.json.gz'))) throw new Error(`${FOLDER}/ holds data; the launcher branch must not`);
  const fetched = git(['fetch', '--quiet', '--depth=1', '--no-tags', 'origin', `+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}`], { allowFail: true });
  const parent = fetched.status === 0 ? git(['rev-parse', `refs/remotes/origin/${BRANCH}`]).stdout.trim() : null;
  if (parent && git(['rev-parse', `${parent}^{tree}`]).stdout.trim() === tree) { log(`${BRANCH} already holds this ${FOLDER}/ (${tree.slice(0, 12)}); nothing to publish.`); return { published: false, tree }; }
  const source = git(['rev-parse', 'HEAD']).stdout.trim();
  const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', `Munshot launcher from main ${source.slice(0, 12)}`, '-m', `Copied from ${FOLDER}/ at ${source}. This branch never holds main's history.`]).stdout.trim();
  if (dryRun) { log(`Would push ${commit.slice(0, 12)} (tree ${tree.slice(0, 12)}${parent ? `, on ${parent.slice(0, 12)}` : ', a new branch'}) to ${BRANCH}.`); return { published: false, commit, tree, parent }; }
  git(['push', '--quiet', 'origin', `${commit}:refs/heads/${BRANCH}`]);
  log(`Published ${commit.slice(0, 12)} to ${BRANCH} (${listing.length} files${parent ? `, on ${parent.slice(0, 12)}` : ', a new branch with no history'}).`);
  return { published: true, commit, tree, parent };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  try { publish({ dryRun: process.argv.includes('--dry-run') }); } catch (error) { console.log(`::error::${error.message}`); process.exitCode = 1; }
}
