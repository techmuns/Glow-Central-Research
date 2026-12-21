// Whole-source success and a partial attempt have separate clocks. Preserve the
// last complete check through repeated failed runs, including collector restarts.
export const lastCompleteCheck=check=>check?.lastCompleteCheckedAt||(check?.status==='ok'?check.checkedAt:null)||null;
// File-by-file progress the retired AmfiBeas reader kept on each row. The open-data collector reads
// one file per house and never writes these, so a row it built does not carry the old reader's
// failures forward (Tata showed a September 2026 file failure under its November row).
const RETIRED_FILE_FIELDS=['expectedFiles','completedFiles','failedFiles','pendingFiles','resumeUrl','byMonth','fileFailures','failure'];
const withoutRetired=c=>c&&Object.fromEntries(Object.entries(c).filter(([k])=>!RETIRED_FILE_FIELDS.includes(k)));
export function reconcileSourceChecks(previous,incoming) {
  const prior=new Map((previous||[]).map(c=>[c.slug,c]));
  return incoming.map(next=>{
    const stored=prior.get(next.slug),old=next.source==='open-data'?withoutRetired(stored):stored,attempt=next.lastAttemptAt||next.partialCheckedAt||next.checkedAt||null;
    const complete=lastCompleteCheck(old);
    if(next.status==='ok'&&next.checkedAt)return {...next,lastCompleteCheckedAt:next.checkedAt,lastAttemptAt:attempt};
    return {...old,...next,month:next.month||old?.month||null,reason:next.reason||null,
      checkedAt:complete,lastCompleteCheckedAt:complete,lastAttemptAt:attempt||old?.lastAttemptAt||null,
      partialCheckedAt:next.partialCheckedAt||(next.schemeCount&&attempt?attempt:old?.partialCheckedAt||null)};
  });
}
