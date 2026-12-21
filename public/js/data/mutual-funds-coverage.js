import {checkedOnSchedule} from './mutual-funds-freshness.js';
// Fund houses follow the collector's daily timetable; the MF Scanner still checks every 15 minutes.
const fresh=(value,now)=>checkedOnSchedule(value,now);
const scannerFresh=(value,now)=>Number.isFinite(Date.parse(value))&&now-Date.parse(value)>=-60000&&now-Date.parse(value)<=45*60000;
const monthText=m=>/^20\d\d-\d\d$/.test(m||'')?new Date(`${m}-01T00:00:00Z`).toLocaleString('en-IN',{month:'short',year:'numeric',timeZone:'UTC'}):'';
// A fund's name in the source's capitals, read as words: "TATA MID CAP FUND" -> "Tata Mid Cap Fund".
const fundLabel=name=>String(name||'').toLowerCase().replace(/(^|[\s(\-/&])([a-z])/g,(m,p,c)=>p+c.toUpperCase());
// Why a fund house is not current, in the source's own terms: the month a newer file failed a
// check and the check, a house read only in part, or a file not yet published.
export function coverageNote(a={}) {
  const f=a.heldBack?.findings?.[0];
  if(a.heldBack&&f)return `${monthText(a.heldBack.month)} file held back: ${f.detail}${a.heldBack.findings.length>1?` (+${a.heldBack.findings.length-1} more)`:''}. Showing ${monthText(a.month)}.`;
  if(a.reason==='fewer-funds-than-second-source'&&a.secondSource)return `Only ${a.secondSource.published} of about ${a.secondSource.count} funds read. Not complete.`;
  if(a.reason==='source-not-yet-published')return 'Newer month not yet in the open data.';
  if(a.reason==='not-in-open-data')return `Not in the open data yet. ${a.month?`Showing ${monthText(a.month)}, the last month stored.`:'No month stored.'}`;
  if(a.reason==='no-month-passed-checks')return 'No month passed the checks yet.';
  if(a.reason==='not-newer-than-stored')return `Nothing newer than ${monthText(a.month)} in the open data yet.`;
  if(a.reason==='replaced-file-pending')return 'A replaced file waits for the monthly full re-read.';
  if(a.reason==='download-failed')return 'The newest file could not be downloaded; showing the copy read before. Trying again.';
  if(a.reason==='unread-rows')return 'Some rows of the source file could not be read; shown as partial.';
  if(a.reason==='funds-read-short'&&a.shortFunds?.length){
    const n=a.shortFunds.length,list=a.shortFunds.slice(0,6).map(f=>`${fundLabel(f.name)} ${Number(f.total).toFixed(2)}%`).join(', ');
    return `${n} fund${n>1?'s':''} in ${monthText(a.month)} add${n>1?'':'s'} up to less than 100% in the open data: ${list}${n>6?`, +${n-6} more`:''}. Shown as partial.`;
  }
  if(a.status==='partial'&&a.validationFindings>0)return `${a.validationFindings} fund${a.validationFindings>1?'s':''} in ${monthText(a.month)} need${a.validationFindings>1?'':'s'} checking; shown as partial.`;
  return '';
}
export const coverageTime=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST':'—';
export function coverageRows(meta={},now=Date.now()) {
  const date=new Date(now);date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-1);
  const target=date.toISOString().slice(0,7);
  const rows=(meta.amcs||[]).map(a=>{
    const checkedAt=a.lastCompleteCheckedAt||(a.status==='ok'?a.checkedAt:null);
    let status='Unavailable',tone='caution';
    if(a.status==='ok')status=a.month!==target?'Older report':!fresh(a.checkedAt,now)?'Check overdue':meta.readFailed?'Saved report':meta.state!=='complete'?'Partial':'Current';
    else if(a.status==='partial')status='Partial';
    if(status==='Current')tone='positive';
    return {name:a.name||a.slug,month:a.month,status,tone,checkedAt,attemptAt:a.lastAttemptAt||a.checkedAt,note:coverageNote(a)};
  });
  const s=meta.supplement;
  if(s){
    const companies=s.companies||[],current=companies.filter(c=>c.state==='ok'&&c.month===target&&scannerFresh(c.checkedAt,now)).length;
    const complete=s.expectedCompanies>0&&current===s.expectedCompanies&&!meta.supplementReadFailed&&s.catalogue?.state==='ok'&&!(s.cooldownUntil>now);
    rows.push({name:'MF Scanner · supplemental',month:companies.map(c=>c.month).filter(Boolean).sort().at(-1),
      status:meta.supplementReadFailed?'Read unavailable':s.cooldownUntil>now?'Source paused':`${current}/${s.expectedCompanies||0} checked`,tone:complete?'positive':'caution',
      checkedAt:companies.map(c=>c.checkedAt).filter(Boolean).sort().at(-1),attemptAt:companies.map(c=>c.lastAttemptAt).filter(Boolean).sort().at(-1)});
  }
  return rows.sort((a,b)=>(a.tone==='positive'?0:1)-(b.tone==='positive'?0:1)||a.name.localeCompare(b.name));
}
