#!/usr/bin/env node
// FOLLOW-UPS A TOKEN-DISPATCHED RUN CANNOT TRIGGER.
//
// GitHub creates no `workflow_run` event for a run that the workflow token (GITHUB_TOKEN)
// dispatched: events caused by that token start no new workflow, and `workflow_dispatch` is the
// only exception. News capture recovery and Mutual Fund recovery dispatch their captures with that
// token, so when one of those captures finished, nothing listening for its completion ran.
// Measured over the 24 hours to 26 Nov 2026: none of ~60 recovery-dispatched TradingView, Market
// news, RSS and company-news runs started an Alert pool build, and their commits reached the site
// only when an unrelated Deploy came along (15-21 minutes in a busy hour).
//
// So a capture started that way asks for its follow-ups itself, with the one event the token can
// still raise. A run started any other way (a schedule, the Worker's own dispatch credential, a
// person) already fires `workflow_run` on completion, and asking again would only add a duplicate.
// Each follow-up's own concurrency group keeps one pending run, and that run reads the newest main.
//
// Usage: node scripts/request-follow-ups.mjs [--if-committed] <workflow.yml>...
//   --if-committed  ask only when this job made a commit in this checkout (read from its reflog)
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FOLLOW_UPS = ['deploy.yml', 'alert-pool-refresh.yml', 'broker-reports-refresh.yml'];
export const TOKEN_ACTOR = 'github-actions[bot]';

export function followUpDecision({ env = process.env, ifCommitted = false, committed = false } = {}) {
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_REF !== 'refs/heads/main') return { request: false, reason: 'not-main' };
  if (env.GITHUB_EVENT_NAME !== 'workflow_dispatch' || env.GITHUB_ACTOR !== TOKEN_ACTOR)
    return { request: false, reason: 'completion-starts-follow-ups' };
  if (ifCommitted && !committed) return { request: false, reason: 'nothing-committed' };
  return { request: true, reason: 'token-dispatched' };
}

// actions/checkout makes a fresh repository, so a `commit` entry in HEAD's reflog is this job's.
export function committedInCheckout(git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  try { return git(['reflog', 'show', '--format=%gs', 'HEAD']).split('\n').some(line => /^commit( \(|:)/.test(line)); }
  catch { return false; }
}

export async function requestFollowUps(files, { env = process.env, fetcher = fetch, ifCommitted = false, committed = false } = {}) {
  if (!files.length || files.some(file => !FOLLOW_UPS.includes(file))) throw Error(`Follow-ups are limited to ${FOLLOW_UPS.join(', ')}`);
  const decision = followUpDecision({ env, ifCommitted, committed });
  if (!decision.request) return { ...decision, results: [] };
  if (!/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY || '') || !env.GITHUB_TOKEN) throw Error('Repository or token unavailable');
  const results = [];
  for (const file of files) {
    // One attempt each: an ambiguous POST is never blindly repeated, and the follow-up's own
    // concurrency group already absorbs a duplicate.
    try {
      const response = await fetcher(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/workflows/${file}/dispatches`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'GlowFollowUps' },
        body: JSON.stringify({ ref: 'main' }),
      });
      await response.body?.cancel();
      results.push({ file, requested: response.status === 204, status: response.status });
    } catch (error) { results.push({ file, requested: false, error: error.name || 'request-failed' }); }
  }
  return { ...decision, results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), ifCommitted = args.includes('--if-committed');
  const files = args.filter(arg => !arg.startsWith('--'));
  const report = await requestFollowUps(files, { ifCommitted, committed: ifCommitted && committedInCheckout() });
  const lines = [`Follow-ups: ${report.reason}`, ...report.results.map(r => `- ${r.file}: ${r.requested ? 'requested' : `not requested (${r.status || r.error})`}`)];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${lines[0]}\n${lines.slice(1).join('\n')}\n`);
  if (report.results.some(r => !r.requested)) {
    console.log('::warning title=Follow-up not requested::The capture is published; a later Deploy or pool build will include it.');
    process.exitCode = 1;
  }
}
