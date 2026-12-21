import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sourceFreshness,checkedOnSchedule,checkDeadline} from '../public/js/data/mutual-funds-freshness.js';
import {coverageState} from '../worker/mutual-funds-model.mjs';
import {reconcileSourceChecks} from './lib/mutual-funds-checks.mjs';
import {mutualFundsRecoveryDecision as decision,recoverMutualFunds,MF_RECOVERY_TARGETS} from './recover-mutual-funds.mjs';
const now=Date.parse('2026-10-22T06:00:00Z'),iso=ms=>new Date(ms).toISOString(),recent=iso(now-60000),old=iso(now-3*86400000);
const a={slug:'a',month:'2026-09',status:'ok',checkedAt:recent,lastAttemptAt:recent};
const b={slug:'b',month:'2026-09',status:'unavailable',checkedAt:old,lastCompleteCheckedAt:old,lastAttemptAt:recent};
const meta={state:'complete',checkedAt:old,amcs:[a,b]};
let health=sourceFreshness(meta,now);
assert.equal(health.state,'partial');assert.equal(health.checkedAmcs,2);assert.equal(health.freshAmcs,1);assert.equal(health.checkedAt,old);
assert.equal(health.lastAttemptAt,recent);assert.equal(health.overdueAmcs,0);
assert.deepEqual(coverageState(meta,now),health,'Server and browser use the same source clocks');
assert.equal(reconcileSourceChecks([b],[{...b,checkedAt:null}])[0].checkedAt,old,'The last successful check survives another failure');
for(const attempt of [null,'invalid',iso(now-27*3600000),iso(now+120000)]) {
  health=sourceFreshness({...meta,amcs:[a,{...b,lastAttemptAt:attempt,checkedAt:null}]},now);
  assert.equal(health.state,'stale');assert.equal(health.overdueAmcs,1);
}
assert.equal(sourceFreshness({...meta,amcs:[a,{...a,checkedAt:old}]},now).state,'partial','A recent attempt cannot certify an old successful disclosure');
assert.equal(sourceFreshness({...meta,amcs:[a]},now).state,'current','Only a fresh successful whole inventory is current');
assert.equal(sourceFreshness({...meta,amcs:[{...a,month:'2026-08'}]},now).state,'partial');
assert.equal(sourceFreshness({...meta,state:'collecting',amcs:[a]},now).state,'partial');
assert.equal(sourceFreshness(null,now).state,'unavailable');
assert.equal(sourceFreshness({...meta,amcs:[a]},Date.parse('2026-11-01T00:00:00Z')).state,'stale');
// The check clock follows the collector's timetable: daily from the 5th to the 25th (IST), so a
// check is current for 26 hours inside it, and the 25th's check stands until the 5th.
assert(checkedOnSchedule(iso(now-25*3600000),now)&&!checkedOnSchedule(iso(now-27*3600000),now),'26 hours inside the window');
const dec3=Date.parse('2026-12-03T06:00:00Z');
assert(checkedOnSchedule('2026-11-25T04:00:00Z',dec3),'The 25th check stands until the 5th');
assert(checkedOnSchedule('2026-11-24T17:00:00Z',dec3),'A 25th run GitHub started early (22:30 IST on the 24th) still counts');
assert(!checkedOnSchedule('2026-11-23T04:00:00Z',dec3),'A check before the 25th is overdue on the 3rd');
assert(checkedOnSchedule('2026-11-26T05:00:00Z',Date.parse('2026-11-28T06:00:00Z')),'The 26th full re-read is current after it');
assert(!checkedOnSchedule('2026-11-22T05:00:00Z',Date.parse('2026-11-28T06:00:00Z')));
assert.equal(checkDeadline(Date.parse('2026-01-02T06:00:00Z')),Date.parse('2025-12-24T16:30:00Z'),'January looks back to December');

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
for(const status of ['queued','in_progress','waiting','requested','pending'])assert.equal(decision([run(1),run(120,{id:2,status})],{now}).reason,'already-running');
assert(decision([],{now}).due);
assert.throws(()=>decision([{...run(16),updatedAt:'invalid'}],{now}));
assert.throws(()=>decision([{...run(16),createdAt:iso(now+120000)}],{now}));
// THE IMPORTER KEEPS THE COLLECTOR'S CALENDAR (20 Dec 2026): once a day from the 5th to the 25th
// (IST), at most three attempts two hours apart; one full re-read from the 26th.
const imp=(runs,at=now)=>decision(runs,{now:at,importer:true});
assert.equal(imp([run(16)]).reason,'checked-today','A day with a successful check is done');
assert.equal(imp([run(24*60)]).reason,'daily-check');assert.deepEqual(imp([run(24*60)]).inputs,{mode:'missing'});
assert(imp([]).due,'A never-run importer runs');
assert.equal(imp([run(60,{conclusion:'failure'})]).reason,'failure-backoff','A failed day waits two hours');
assert.equal(imp([run(121,{conclusion:'failure'})]).reason,'daily-check','then tries again');
assert.equal(imp(streak(3,130)).reason,'attempts-used','At most three attempts a day');
assert.equal(imp([run(1,{status:'in_progress',conclusion:null})]).reason,'already-running');
const at3=Date.parse('2026-11-03T06:00:00Z'),at27=Date.parse('2026-10-27T06:00:00Z');
// The 1st to the 4th: one share-count run (no open-data read), because share counts expire after
// seven days and the 26th to the 5th is nine or ten.
assert.deepEqual(imp([run(3*24*60,{createdAt:iso(at3-3*86400000),updatedAt:iso(at3-3*86400000)})],at3).inputs,{mode:'shares'},'Before the 5th only the share counts are due');
const at1=Date.parse('2026-11-01T06:00:00Z');
assert.equal(imp([{...run(0),createdAt:iso(at1-3600000),updatedAt:iso(at1-3600000)}],at3).reason,'share-counts-done','A successful run since the 1st refreshed them');
assert.equal(imp([{...run(0),conclusion:'failure',createdAt:iso(at3-3600000),updatedAt:iso(at3-3600000)}],at3).reason,'failure-backoff','A failed share-count run waits two hours too');
const titled=(t,age,at,extra={})=>({...run(0),id:7,createdAt:iso(at-age*60000),updatedAt:iso(at-age*60000),title:t,...extra});
assert.deepEqual(imp([titled('Mutual Fund capture · schedule · missing',60,at27)],at27).inputs,{mode:'full'},'The 26th onwards: one full re-read');
assert.equal(imp([titled('Mutual Fund capture · schedule · full',24*60,at27)],at27).reason,'monthly-full-done');
assert.equal(imp([titled('Mutual Fund capture · schedule · full',3*24*60,at27)],at27).reason,'monthly-full','A full run before the 26th is last month\'s');
// Failed attempts count against the current day only (Codex review on #1711): three failed full
// runs on the 26th leave the 27th free to try again; three on the 27th itself are the day's limit.
const failedOn=(at,n)=>Array.from({length:n},(_,i)=>titled('Mutual Fund capture · schedule · full',i*121,at,{id:40+i,conclusion:'failure'}));
const at26late=Date.parse('2026-10-26T14:00:00Z'); // 19:30 IST on the 26th
assert.equal(imp(failedOn(at26late,3),at27).reason,'monthly-full','a day of failed full runs on the 26th does not give up the month');
assert.deepEqual(imp(failedOn(at26late,3),at27).inputs,{mode:'full'});
assert.equal(imp(failedOn(at27-7*3600000,3),at27).reason,'attempts-used','three failed full runs on one day are that day\'s limit');
const at2=Date.parse('2026-11-02T06:00:00Z');
assert.equal(imp(Array.from({length:3},(_,i)=>({...run(0),id:60+i,conclusion:'failure',createdAt:iso(at1-(i+1)*3*3600000),updatedAt:iso(at1-(i+1)*3*3600000)})),at2).reason,'share-count-refresh','three failed share-count runs on the 1st leave the 2nd free to try');

let mode='ok',posts=[];
const fetcher=async(url,options={})=>{
  const u=new URL(url);
  assert.notEqual(u.origin,'https://raw.githubusercontent.com','No upstream manifest is read any more');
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
  return Response.json({workflow_runs:status?mode==='old-waiting'&&status==='waiting'?[shape(run(120,{status}))]:[]:[shape(run(mode==='recent'?1:26*60))]});
};
const opts={token:'fixture-glow-token',fetcher,now};
let report=await recoverMutualFunds(opts);assert.equal(posts.length,0);assert(report.results.every(r=>r.reason==='would-dispatch'));assert.equal(report.source.reason,'open-data');
report=await recoverMutualFunds({...opts,apply:true});assert.equal(posts.length,2);assert(report.ok);
assert.deepEqual(posts.find(p=>p.file==='mutual-funds-refresh.yml').body,{ref:'main',inputs:{source:'automatic-recovery',mode:'missing'}});
assert.deepEqual(posts.find(p=>p.file==='mutual-funds-scanner.yml').body,{ref:'main',inputs:{source:'automatic-recovery'}});
for(const test of ['recent','old-waiting','bad-active']){
  mode=test;posts=[];report=await recoverMutualFunds({...opts,apply:true});assert.equal(posts.length,0,test);
  assert.equal(report.ok,test!=='bad-active');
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
console.log('PASS MF recovery: the collector calendar (daily 5th-25th, monthly full), check clock on the timetable, no cross-repository credentials/dispatch, missed schedules, partial publication, all active statuses, failed/ambiguous requests and truthful source clocks');
