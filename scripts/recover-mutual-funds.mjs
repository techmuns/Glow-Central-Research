#!/usr/bin/env node
// Fixed main-branch workflows only. Recovery never scrapes, cancels, reruns,
// deploys, or treats a successful import as a successful AMC source check.
import {appendFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {latestRun,isInFlight,dispatchWorkflow} from '../worker/github-actions.mjs';

const REPO='techmuns/Glow-Central-Research',INTERVAL=15*60000;
// A failure streak is a source condition, not a transport blip. One or two failed runs keep the
// normal cadence (partial coverage is ordinary). From the third consecutive failure the wait
// doubles, 30 then 60 minutes, and stops at two hours. Measured on 26 Nov 2026: the scanner failed
// every run for a day with the same 88/170 pages current (16 holdings have no source page at all),
// and each retry repeated the same ~20-minute walk every 15 minutes. One success restores the
// 15-minute cadence, and a newly published source snapshot still wakes the importer at once.
export const MF_FAILURE_STREAK=3,MF_MAX_BACKOFF=120*60000;
const FAILED=['failure','timed_out','startup_failure'];
export function mutualFundsFailureStreak(runs,now=Date.now()) {
  let streak=0;
  for(const run of [...runs].sort((a,b)=>time(b.createdAt,now)-time(a.createdAt,now))) {
    if(run.status!=='completed')continue;
    if(run.conclusion==='success')break;
    if(FAILED.includes(run.conclusion))streak++;
  }
  return streak;
}
export const mutualFundsRetryInterval=streak=>streak<MF_FAILURE_STREAK?INTERVAL:Math.min(MF_MAX_BACKOFF,INTERVAL*2**(streak-MF_FAILURE_STREAK+1));
export const MF_RECOVERY_TARGETS=[
  {repo:REPO,file:'mutual-funds-refresh.yml',inputs:{source:'automatic-recovery'}},
  {repo:REPO,file:'mutual-funds-scanner.yml',inputs:{source:'automatic-recovery'}}
];
// THE IMPORTER'S CLOCK (20 Dec 2026). The importer is now our own collector
// (scripts/collect-mf-holdings.mjs, open data in place of techmuns/AmfiBeas): once a day from the
// 5th to the 25th (IST) for the fund houses not yet at the month, and once a month from the 26th a
// full re-read for files a house replaced. GitHub drops some scheduled runs; this starts the one
// that is due. A failed day is retried at most twice, two hours apart; the next day starts afresh. From the 1st to the 4th one
// run refreshes company share counts only (mode `shares`, nothing read from the open data): they
// expire after seven days, and the 26th to the 5th is nine or ten.
export const MF_DAILY_FROM=5,MF_DAILY_TO=25,MF_FULL_FROM=26,MF_DAILY_ATTEMPTS=3,MF_RETRY_AFTER=2*3600000;
const IST=330*60000,istDate=t=>new Date(t+IST).toISOString().slice(0,10);
export function mutualFundsImporterDecision(runs,{now=Date.now()}={}) {
  if(runs.some(isInFlight))return {due:false,reason:'already-running'};
  for(const r of runs){time(r.createdAt,now);time(r.updatedAt,now);}
  const sorted=[...runs].sort((a,b)=>time(b.createdAt,now)-time(a.createdAt,now));
  const today=istDate(now),day=+today.slice(8,10),fullFrom=`${today.slice(0,8)}${MF_FULL_FROM}`;
  const full=/·\s*full\s*$/;
  const attempts=(list,sinceDay)=>list.filter(r=>istDate(time(r.createdAt,now))>=sinceDay);
  const DONE={'monthly-full':'monthly-full-done','share-count-refresh':'share-counts-done'};
  // A success anywhere in the window (today, the month since the 26th, or since the 1st) is done.
  // Failed attempts count against today only, so a one-day outage on the 26th does not give up the
  // monthly re-read for the rest of the month (Codex review on #1711).
  const pace=(list,reason,inputs)=>{
    if(list.some(r=>r.conclusion==='success'))return {due:false,reason:DONE[reason]||'checked-today',run:list.find(r=>r.conclusion==='success').id};
    const tries=attempts(list,today);
    if(tries.length>=MF_DAILY_ATTEMPTS)return {due:false,reason:'attempts-used',run:tries[0].id};
    if(list.length&&now-time(list[0].updatedAt,now)<MF_RETRY_AFTER)return {due:false,reason:'failure-backoff',run:list[0].id};
    return {due:true,reason,inputs,...(list[0]?{run:list[0].id}:{})};
  };
  if(day>=MF_FULL_FROM)return pace(attempts(sorted.filter(r=>full.test(r.title||'')),fullFrom),'monthly-full',{mode:'full'});
  // Any successful run since the 1st refreshed the share counts.
  if(day<MF_DAILY_FROM)return pace(attempts(sorted,`${today.slice(0,8)}01`),'share-count-refresh',{mode:'shares'});
  return pace(attempts(sorted,today),'daily-check',{mode:'missing'});
}
function time(value,now) {
  const t=Date.parse(value);
  if(!Number.isFinite(t)||t>now+60000)throw Error('Invalid workflow time');
  return t;
}
export function mutualFundsRecoveryDecision(runs,{now=Date.now(),importer=false}={}) {
  // The importer keeps its own calendar (above); the scanner keeps the 15-minute clock below.
  if(importer)return mutualFundsImporterDecision(runs,{now});
  if(runs.some(isInFlight))return {due:false,reason:'already-running'};
  const latest=[...runs].sort((a,b)=>time(b.createdAt,now)-time(a.createdAt,now))[0];
  if(!latest)return {due:true,reason:'no-run'};
  const completed=time(latest.updatedAt,now);time(latest.createdAt,now);
  // A partial disclosure is not a transport outage. The source collectors retain
  // their own refusal cooldowns; don't back off every other healthy source too —
  // until the same failure has repeated (see MF_FAILURE_STREAK above).
  const streak=mutualFundsFailureStreak(runs,now),interval=mutualFundsRetryInterval(streak);
  if(now-completed>=interval)return {due:true,reason:'overdue',run:latest.id,...(streak>=MF_FAILURE_STREAK?{failureStreak:streak}:{})};
  return {due:false,reason:interval>INTERVAL&&now-completed>=INTERVAL?'failure-backoff':'recent-run',run:latest.id,...(streak>=MF_FAILURE_STREAK?{failureStreak:streak}:{})};
}
export async function recoverMutualFunds({repository=REPO,token,fetcher=fetch,now=Date.now(),apply=false}={}) {
  if(repository!==REPO)throw Error('Recovery is restricted to Glow');
  const results=[],inventories=new Map();
  // The source is open data our own collector reads; there is no upstream manifest to watch.
  const source={repository:'captn3m0/india-mutual-funds-info',reason:'open-data'};
  // Inventory all targets before writes. A failed read must not mean an empty
  // queue. Collector workflow concurrency protects retained state across targets.
  for(const target of MF_RECOVERY_TARGETS) {
    const result={repository:target.repo,workflow:target.file,due:false};results.push(result);
    if(!token){result.reason='credential-unavailable';continue;}
    const [owner,repo]=target.repo.split('/'),cfg={owner,repo,token,ref:'main'};
    try {
      const runs=await latestRun(fetcher,cfg,target.file,{perPage:20});
      inventories.set(target.file,{target,cfg,runs,result});
    }catch(error){result.reason='check-failed';result.error=error.code||'invalid-runs';}
  }
  for(const {target,cfg,runs,result} of inventories.values()) {
    try {
      Object.assign(result,mutualFundsRecoveryDecision(runs,{now,importer:target.file==='mutual-funds-refresh.yml'}));
      if(!result.due)continue;
      if(!apply){result.reason='would-dispatch';continue;}
      // dispatchWorkflow rechecks every active status immediately before POST,
      // refuses failed queue reads and never retries an ambiguous POST response.
      const out=await dispatchWorkflow(fetcher,cfg,target.file,'main',{...target.inputs,...(result.inputs||{})});
      result.reason=out.dispatched?'dispatched':'already-running';
    }catch(error){result.reason=result.due?'dispatch-failed':'check-failed';result.error=error.code||'invalid-runs';}
  }
  return {checkedAt:new Date(now).toISOString(),mode:apply?'automatic-recovery':'read-only',
    ok:!results.some(r=>['credential-unavailable','check-failed','dispatch-failed'].includes(r.reason)),source,results};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const apply=process.argv.includes('--apply');
  if(apply&&(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main'))
    throw Error('Automatic recovery writes run only in the main-branch Actions watchdog');
  const report=await recoverMutualFunds({repository:process.env.GITHUB_REPOSITORY,token:process.env.GITHUB_TOKEN,apply});
  const lines=['## Mutual Fund automatic recovery','',`- source: ${report.source.repository} (${report.source.reason})`,
    ...report.results.map(r=>`- ${r.repository}/${r.workflow}: ${r.reason}${r.error?` (${r.error})`:''}`)];
  console.log(lines.join('\n'));
  if(process.env.MF_RECOVERY_REPORT)writeFileSync(process.env.MF_RECOVERY_REPORT,JSON.stringify(report,null,2)+'\n');
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
  process.exitCode=report.ok?0:1;
}
