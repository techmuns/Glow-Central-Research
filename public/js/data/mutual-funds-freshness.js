// A failed source attempt is a check, never a successful disclosure. Keep these
// two clocks separate so one old success cannot date every subsequent attempt.
//
// THE CHECK CLOCK FOLLOWS THE COLLECTOR'S TIMETABLE (20 Dec 2026). Our own holdings collector
// (scripts/collect-mf-holdings.mjs) checks every fund house once a day from the 5th to the 25th of
// the month (IST) and re-reads every file once more on the 26th; monthly disclosures are not
// published at any other time. Inside that window a check is current for 26 hours. Outside it the
// last daily check (the 25th's) stands until the window opens again on the 5th, because no check is
// scheduled in between — "overdue" then would describe a timetable, not a missed check. Before
// 20 Dec 2026 the limit was 45 minutes, for a 15-minute importer.
export const MF_CHECK_MAX_AGE_MS = 26 * 60 * 60000;
export const MF_DAILY_WINDOW = Object.freeze({ from: 5, to: 25 });
const IST = 330 * 60000;
export function checkDeadline(now = Date.now()) {
  const d = new Date(now + IST), day = d.getUTCDate();
  if (day >= MF_DAILY_WINDOW.from && day <= MF_DAILY_WINDOW.to) return now - MF_CHECK_MAX_AGE_MS;
  const month = day > MF_DAILY_WINDOW.to ? d.getUTCMonth() : d.getUTCMonth() - 1;
  // From 22:00 IST on the 24th: the 25th's run, at whatever hour GitHub starts it.
  const lastDay = Date.UTC(d.getUTCFullYear(), month, MF_DAILY_WINDOW.to) - IST - 2 * 3600000;
  return Math.min(now - MF_CHECK_MAX_AGE_MS, lastDay);
}
export function checkedOnSchedule(value, now = Date.now()) {
  const t = Date.parse(value);
  return Number.isFinite(t) && t <= now + 60000 && t >= checkDeadline(now);
}
export function sourceFreshness(meta={},now=Date.now()) {
  meta ||= {};
  const amcs=meta.amcs||[];
  const fresh=value=>checkedOnSchedule(value,now);
  const date=new Date(now);date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-1);
  const target=date.toISOString().slice(0,7);
  const attempts=amcs.map(a=>a.lastAttemptAt||a.partialCheckedAt||a.checkedAt||null);
  const checkedAmcs=attempts.filter(fresh).length;
  const currentAmcs=amcs.filter(a=>a.status==='ok'&&a.month===target).length;
  const freshAmcs=amcs.filter(a=>a.status==='ok'&&a.month===target&&fresh(a.checkedAt)).length;
  return {state:!amcs.length?'unavailable':checkedAmcs<amcs.length?'stale':freshAmcs<amcs.length||meta.state!=='complete'?'partial':'current',
    targetMonth:target,currentAmcs,totalAmcs:amcs.length,freshAmcs,checkedAmcs,overdueAmcs:amcs.length-checkedAmcs,
    checkedAt:meta.checkedAt||null,
    // The oldest latest attempt establishes that the whole inventory was checked.
    // Missing/invalid clocks must never be dropped from this minimum.
    lastAttemptAt:attempts.length&&attempts.every(t=>Number.isFinite(Date.parse(t)))?[...attempts].sort((a,b)=>Date.parse(a)-Date.parse(b))[0]:null};
}
