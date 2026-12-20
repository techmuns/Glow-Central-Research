import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sourceFreshness} from '../public/js/data/mutual-funds-freshness.js';
import {coverageState} from '../worker/mutual-funds-model.mjs';
import {reconcileSourceChecks} from './lib/mutual-funds-checks.mjs';
import {mutualFundsRecoveryDecision as decision,recoverMutualFunds,MF_RECOVERY_TARGETS,MF_SOURCE_MANIFEST} from './recover-mutual-funds.mjs';
const now=Date.parse('2026-10-22T06:00:00Z'),iso=ms=>new Date(ms).toISOString(),recent=iso(now-60000),old=iso(now-3*86400000);
const a={slug:'a',month:'2026-09',status:'ok',checkedAt:recent,lastAttemptAt:recent};
const b={slug:'b',month:'2026-09',status:'unavailable',checkedAt:old,lastCompleteCheckedAt:old,lastAttemptAt:recent};
const meta={state:'complete',checkedAt:old,amcs:[a,b]};
let health=sourceFreshness(meta,now);
assert.equal(health.state,'partial');assert.equal(health.checkedAmcs,2);assert.equal(health.freshAmcs,1);assert.equal(health.checkedAt,old);
assert.equal(health.lastAttemptAt,recent);assert.equal(health.overdueAmcs,0);
assert.deepEqual(coverageState(meta,now),health,'Server and browser use the same source clocks');
assert.equal(reconcileSourceChecks([b],[{...b,checkedAt:null}])[0].checkedAt,old,'The last successful check survives another failure');
for(const attempt of [null,'invalid',iso(now-46*60000),iso(now+120000)]) {
  health=sourceFreshness({...meta,amcs:[a,{...b,lastAttemptAt:attempt,checkedAt:null}]},now);
  assert.equal(health.state,'stale');assert.equal(health.overdueAmcs,1);
}
assert.equal(sourceFreshness({...meta,amcs:[a,{...a,checkedAt:old}]},now).state,'partial','A recent attempt cannot certify an old successful disclosure');
assert.equal(sourceFreshness({...meta,amcs:[a]},now).state,'current','Only a fresh successful whole inventory is current');
assert.equal(sourceFreshness({...meta,amcs:[{...a,month:'2026-08'}]},now).state,'partial');
assert.equal(sourceFreshness({...meta,state:'collecting',amcs:[a]},now).state,'partial');
assert.equal(sourceFreshness(null,now).state,'unavailable');
assert.equal(sourceFreshness({...meta,amcs:[a]},Date.parse('2026-11-01T00:00:00Z')).state,'stale');

const run=(age,{id=1,status='completed',conclusion='success',duration=0}={})=>({id,status,conclusion,createdAt:iso(now-age*60000-duration*60000),updatedAt:iso(now-age*60000)});
assert(decision([run(16)],{now}).due);assert(!decision([run(14)],{now}).due);
assert(decision([run(16,{conclusion:'failure'})],{now}).due,'Incomplete sources continue at the normal cadence');
// A repeated failure backs off (30, 60, then at most 120 minutes); one success restores 15 minutes.
const streak=(n,age,extra=[])=>[...Array.from({length:n},(_,i)=>run(age+i*20,{id:100+i,conclusion:'failure'})),...extra];
assert(decision(streak(2,16),{now}).due,'Two failures keep the normal cadence');
assert.equal(decision(streak(3,16),{now}).reason,'failure-backoff');assert(decision(streak(3,31),{now}).due);
assert(!decision(streak(4,59),{now}).due);assert(decision(streak(4,61),{now}).due);
assert(!decision(streak(9,119),{now}).due);assert(decision(streak(9,121),{now}).due,'The back-off stops at two hours');
assert(decision(streak(2,16,[run(60,{id:1}),...streak(5,80)]),{now}).due,'Only the streak since the newest success counts');
assert(decision(streak(3,16).map((r,i)=>i?r:{...r,conclusion:'cancelled'}),{now}).due,'A cancelled run is neither a success nor a failure');
assert(decision(streak(9,2,[]).map(r=>({...r,createdAt:iso(now-30*60000)})),{now,importer:true,sourcePublishedAt:iso(now-2*60000)}).due,'A new source snapshot still wakes a failing importer');
for(const status of ['queued','in_progress','waiting','requested','pending'])assert.equal(decision([run(1),run(120,{id:2,status})],{now}).reason,'already-running');
assert(decision([],{now}).due);
assert.throws(()=>decision([{...run(16),updatedAt:'invalid'}],{now}));
assert.throws(()=>decision([{...run(16),createdAt:iso(now+120000)}],{now}));
assert(decision([run(1,{duration:20})],{now,importer:true,sourcePublishedAt:iso(now-2*60000)}).due,'Import newly published partial progress after an older import');
assert(!decision([run(1)],{now,importer:true,sourcePublishedAt:iso(now-2*60000)}).due);
// The importer copies a published snapshot: an unchanged source is never re-imported on a clock.
assert.equal(decision([run(16)],{now,importer:true}).reason,'source-unchanged','No source change, no import, however old the last import');
assert.equal(decision([run(24*60)],{now,importer:true,sourcePublishedAt:iso(now-3*86400000)}).reason,'source-unchanged');
assert.equal(decision(streak(9,121),{now,importer:true}).reason,'source-unchanged');
assert(decision([],{now,importer:true}).due,'A never-run importer still runs once');

let mode='ok',posts=[];
const fetcher=async(url,options={})=>{
  const u=new URL(url);
  if(u.origin==='https://raw.githubusercontent.com'){
    assert.equal(u.href,MF_SOURCE_MANIFEST);assert.equal(options.redirect,'error');
    assert(!options.headers.authorization,'Public source observation never carries a credential');
    if(mode==='bad-source')return new Response(null,{status:503});
    return Response.json({schemaVersion:mode==='bad-schema'?2:1,state:'interrupted',generatedAt:mode==='future-source'?iso(now+120000):iso(now-2*60000),amcs:[{slug:'fixture'}],files:[]});
  }
  const file=decodeURIComponent(u.pathname.split('/workflows/')[1]?.split('/')[0]);
  assert.equal(u.origin,'https://api.github.com');assert.equal(options.redirect,'manual');
  assert.equal(options.headers.authorization,'Bearer fixture-glow-token');
  assert(u.pathname.startsWith('/repos/techmuns/Glow-Central-Research/'),'No cross-repository Actions requests');
  assert.equal(u.searchParams.get('branch')||JSON.parse(options.body).ref,'main');
  if(options.method==='POST'){
    const body=JSON.parse(options.body);posts.push({file,body});
    assert(MF_RECOVERY_TARGETS.some(t=>u.pathname===`/repos/${t.repo}/actions/workflows/${t.file}/dispatches`));
    if(mode==='ambiguous')return new Response(null,{status:503});
    return new Response(null,{status:204});
  }
  const status=u.searchParams.get('status');
  if(mode==='bad-active'&&status==='waiting')return new Response(null,{status:403});
  const shape=r=>({...r,created_at:r.createdAt,updated_at:r.updatedAt,event:'schedule'});
  return Response.json({workflow_runs:status?mode==='old-waiting'&&status==='waiting'?[shape(run(120,{status}))]:[]:[shape(run(mode==='recent'?1:120))]});
};
const opts={token:'fixture-glow-token',fetcher,now};
let report=await recoverMutualFunds(opts);assert.equal(posts.length,0);assert(report.results.every(r=>r.reason==='would-dispatch'));assert.equal(report.source.reason,'source-owned');
report=await recoverMutualFunds({...opts,apply:true});assert.equal(posts.length,2);assert(report.ok);
assert.deepEqual(posts[0].body,{ref:'main',inputs:{source:'automatic-recovery'}});
for(const test of ['recent','old-waiting','bad-active']){
  mode=test;posts=[];report=await recoverMutualFunds({...opts,apply:true});assert.equal(posts.length,0,test);
  assert.equal(report.ok,test!=='bad-active');
}
for(const test of ['bad-source','bad-schema','future-source']){
  mode=test;posts=[];report=await recoverMutualFunds({...opts,apply:true});
  assert.deepEqual(posts.map(p=>p.file),['mutual-funds-scanner.yml'],'A source that cannot be read has nothing new to import; the supplement still runs');
  assert(!report.ok,'A failed public source observation is reported');
  assert.equal(report.source.reason,'check-failed');
}
mode='ambiguous';posts=[];report=await recoverMutualFunds({...opts,apply:true});assert.equal(posts.length,2);assert(report.results.every(r=>r.error==='dispatch-uncertain'),'Each ambiguous POST is attempted exactly once');
mode='ok';posts=[];report=await recoverMutualFunds({...opts,token:null,apply:true});assert.equal(posts.length,0);assert(report.results.every(r=>r.reason==='credential-unavailable'));assert(!report.ok);
await assert.rejects(recoverMutualFunds({...opts,repository:'fixture/other'}));
const workflow=readFileSync('.github/workflows/mutual-funds-recovery.yml','utf8');
assert.match(workflow,/ref: main/);assert.match(workflow,/head_repository.full_name == github.repository/);
assert.match(workflow,/actions: write/);assert.match(workflow,/cron:/,'The standalone workflow remains the fallback clock');
assert(!/^\s+workflow_run:/m.test(workflow),'Deploy completions no longer start one recovery run each');
assert(!/SYNC_PUSH_TOKEN|AMFI_ACTIONS_TOKEN|secrets\.|cancel-in-progress: true|cloudflare|wrangler/.test(workflow));
// The completion clock: every Deploy run ends with the same bounded check, never failing the publication.
const deploy=readFileSync('.github/workflows/deploy.yml','utf8'),step=deploy.slice(deploy.indexOf('- name: Recover missed Mutual Fund'));
assert(deploy.indexOf('- name: Recover missed Mutual Fund')>deploy.indexOf('- name: Report actual publication'),'Recovery runs after the publication is reported');
assert.match(step,/^\s+if: always\(\) && steps\.checkout\.outcome == 'success'\n\s+continue-on-error: true\n\s+run: node scripts\/recover-mutual-funds\.mjs --apply$/m);
assert.match(deploy,/^permissions:\n(?:  .*\n)*  actions: write$/m);
for(const name of ['Mutual Fund disclosure capture','Private MF Scanner capture'])assert(deploy.includes(`- "${name}"`),`${name} completions reach the recovery clock`);
for(const file of ['mutual-funds-refresh.yml','mutual-funds-scanner.yml']){
  const content=readFileSync('.github/workflows/'+file,'utf8');assert.match(content,/ref: main/);assert.match(content,/MF_SOURCE_SHA=\$\(git rev-parse HEAD\)/);
  // A recovery-dispatched run fires no workflow_run, so it requests the Deploy for its prepared files.
  const followUp=content.slice(content.indexOf("- name: Request the follow-ups this run's completion cannot start"));
  assert(followUp.length<content.length&&content.indexOf('id: save')<content.indexOf("- name: Request the follow-ups"),`${file} requests Deploy after saving`);
  assert.match(followUp,/^\s+if: always\(\) && steps\.save\.outcome == 'success'\n\s+continue-on-error: true\n(?:.*\n){2}\s+run: node scripts\/request-follow-ups\.mjs deploy\.yml\n/m);
  assert.match(content,/^permissions:\n(?:  .*\n)*  actions: write\n/m);
}
console.log('PASS MF recovery: public source observation, no cross-repository credentials/dispatch, missed schedules, partial publication, all active statuses, failed/ambiguous requests and truthful source clocks');
