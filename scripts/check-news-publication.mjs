#!/usr/bin/env node
// Read-only, end-to-end publication check. Never dispatches, deploys, retries or repairs a job.
import { readFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hydrateJsonShards } from '../public/js/core/json-shards.js';

const PATHS = ['news.json', 'tradingview-news/latest.json', 'market-news.json'];
const revision = value => Math.max(...[value?.capturedAt, value?.newsUpdatedAt, value?.enrichmentCoverage?.capturedAt]
  .map(at => Date.parse(at || '') || 0));

export async function checkNewsPublication({ dataDir, base, fetcher = fetch, now = Date.now() }) {
  const findings = [], sources = [];
  for (const path of PATHS) {
    try {
      const expected = JSON.parse(readFileSync(join(dataDir, path), 'utf8'));
      const url = new URL(`data/${path}`, base.endsWith('/') ? base : `${base}/`).href;
      const response = await fetcher(url, { cache: 'no-cache', signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error('snapshot-unavailable');
      const raw = await response.json();
      if (!revision(raw) || revision(raw) > now + 600000) throw Error('snapshot-time-invalid');
      if (revision(raw) < revision(expected)) throw Error('capture-not-published');
      // The same decoder used by the dashboard checks every referenced byte and record count.
      // This probe certifies current delivery at the origin. A previously verified RAM part is
      // useful to readers during an outage, but cannot certify that the server still serves it.
      const value = await hydrateJsonShards(raw, url, { fetcher: (...args) => fetcher(...args) });
      const rows = value.byTicker ? Object.values(value.byTicker).reduce((n, list) => n + list.length, 0) : value.articles?.length;
      if (!Number.isSafeInteger(rows)) throw Error('snapshot-shape-invalid');
      sources.push({ path, capturedAt: value.capturedAt, rows, completeTransport: true });
    } catch (error) {
      const code = ['snapshot-unavailable', 'snapshot-time-invalid', 'capture-not-published', 'snapshot-shape-invalid'].includes(error.message)
        ? error.message : 'snapshot-or-part-unreadable';
      findings.push({ path, code });
    }
  }
  return { checkedAt: new Date(now).toISOString(), ok: !findings.length, sources, findings,
    note: 'Publication integrity only. Source completeness and capture cadence have independent health checks.' };
}

// THE DEPLOY THAT CARRIES THE CHECKED COMMIT. A capture reaches the site only through a Deploy
// run, one at a time: a commit that lands while one is uploading waits for it to finish and then
// for its own run (about 5 minutes each, so up to about 11 minutes). A fixed 8-minute wait therefore
// failed on busy mornings although the site caught up within 1-3 minutes of giving up (20 Dec 2026:
// four failures, each a deploy still running). So past the base wait this check keeps waiting only
// while a Deploy run that INCLUDES the checked commit is queued or running, and reports a Deploy
// that included it and did not succeed. It never starts, re-runs or cancels anything.
export async function carryingDeploy({ repository, token, sha, fetcher = fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !/^[a-f0-9]{40}$/.test(sha || '') || !token) return { state: 'unknown' };
  const read = async path => {
    const response = await fetcher(`https://api.github.com/repos/${repository}/${path}`, { redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' } });
    if (!response.ok) throw Error(`GitHub read returned HTTP ${response.status}`);
    return response.json();
  };
  try {
    const runs = (await read('actions/workflows/deploy.yml/runs?branch=main&per_page=20')).workflow_runs || [];
    let failed = null;
    for (const run of runs) {
      if (!/^[a-f0-9]{40}$/.test(run.head_sha || '')) continue;
      const includes = run.head_sha === sha || ['ahead', 'identical'].includes((await read(`compare/${sha}...${run.head_sha}`)).status);
      // Runs are newest first and main only moves forward: once a run predates the commit, so do the rest.
      if (!includes) break;
      if (run.status !== 'completed') return { state: 'running', run: { id: run.id, status: run.status, createdAt: run.created_at } };
      if (run.conclusion === 'success') return { state: 'done', run: { id: run.id, conclusion: run.conclusion } };
      // A superseded queued run is cancelled by design; only a run that ran and failed is a failure.
      if (run.conclusion !== 'cancelled' && run.conclusion !== 'skipped') failed ||= { id: run.id, conclusion: run.conclusion };
    }
    return failed ? { state: 'failed', run: failed } : { state: 'none' };
  } catch (error) { return { state: 'unknown', detail: error.message }; }
}

// THE WAIT. Up to `waitMs` for normal publication; past it, up to a further `deployWaitMs` but only
// while a Deploy run carrying the checked commit is queued or running. A Deploy can finish between a
// snapshot read and the run-list read, so a finished one ends the wait only after the site has been
// read again (and, for edge propagation, for up to `settleMs` more): the answer is always a reading
// taken after the deploy, never the one taken before it (20 Dec 2026).
export async function awaitPublication({ check, deployState, waitMs, deployWaitMs, settleMs = 120000,
  clock = Date.now, sleep = ms => new Promise(r => setTimeout(r, ms)), log = () => {} }) {
  const started = clock(), until = started + waitMs, hardUntil = until + deployWaitMs;
  let report, deploy = null, settledFrom = 0;
  do {
    report = await check();
    if (report.ok || report.findings.some(f => f.code !== 'capture-not-published')) break;
    const now = clock();
    if (settledFrom) {
      if (now - settledFrom >= settleMs || now >= hardUntil) break;
      log('The Deploy carrying this commit has finished; reading the site again.');
    } else if (now >= until) {
      if (now >= hardUntil) break;
      deploy = await deployState();
      if (deploy.state === 'done') { settledFrom = clock(); continue; }
      if (deploy.state !== 'running') break;
      log(`A Deploy run carrying this commit is ${deploy.run.status} (run ${deploy.run.id}); waiting for it, no production action is requested.`);
    } else log('Awaiting normal Git publication; no production action is requested.');
    const target = settledFrom ? Math.min(hardUntil, settledFrom + settleMs) : clock() < until ? until : hardUntil;
    await sleep(Math.max(1000, Math.min(30000, target - clock())));
  } while (true);
  if (!report.ok && deploy && deploy.state !== 'unknown') report.deploy = deploy;
  if (!report.ok && deploy?.state === 'failed') report.findings.push({ path: 'deploy', code: 'deploy-failed', run: deploy.run.id });
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const waitMs = Math.min(8 * 60000, Math.max(0, Number(process.env.PUBLICATION_WAIT_MS || 0)));
  // Past the base wait, only a Deploy run carrying this commit that is still going may extend it,
  // by at most this much more.
  const deployWaitMs = Math.min(16 * 60000, Math.max(0, Number(process.env.PUBLICATION_DEPLOY_WAIT_MS || 0)));
  let head = null;
  try { head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* no checkout */ }
  const report = await awaitPublication({ waitMs, deployWaitMs, log: line => console.log(line),
    check: () => checkNewsPublication({ dataDir: fileURLToPath(new URL('../public/data/', import.meta.url)),
      base: process.env.NEWS_PUBLICATION_BASE || 'https://glow-central-research.tech-441.workers.dev' }),
    deployState: () => carryingDeploy({ repository: process.env.GITHUB_REPOSITORY, token: process.env.GITHUB_TOKEN, sha: head }) });
  console.log(JSON.stringify(report));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `## News delivery to customers\n\n${report.ok ? 'Published captures and all referenced parts verified.' : 'Publication incomplete; customer data is not confirmed current.'}\n\n${report.findings.map(f => `- ${f.path}: ${f.code}`).join('\n')}\n`);
  process.exitCode = report.ok ? 0 : 1;
}
