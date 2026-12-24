// tabs/ai-insights.js — AI Insights: a table of companies with Glow's verdict, opening a
// full "5-minute" one-pager (What We Like / What We Don't Like) per company on "More →".
//
// Sits in the "alerts" navigation group, so it appears as a pill beside AI Alerts and All
// Alerts. The table themes with the app; the one-pager paints its own light surface (it opens
// in the shared white modal) so it reads the same in light and dark, like a printed report.
//
// Real data today: the live price/day-move come from the technicals feed; the company list is
// the family's real book (coverage). The verdict, the points and the financials are written
// from Glow's sector rulebook + research (Screener, concalls, web/news) — authored per company
// as each sector is wired. HAL (Defence) is the first live one-pager.

import { TAB_META } from './catalog.js';
import { escapeHtml as esc } from '../core/dom.js';
import { openModal } from '../ui/screener.js';
import { push as pushNote } from '../ui/notifications.js';
import * as coverage from '../data/coverage.js';
import * as technicals from '../data/technicals.js';
import * as watchlist from '../core/watchlist.js';
import { watchScopeCompanies, isPreviousScope } from '../data/scope.js';
import { themesForCompany } from '../data/theme-exposures.js';
import * as fundamentals from '../data/fundamentals.js';
import { stockIdeas, themeById } from '../data/stock-ideas.js';
import { dcf } from '../data/dcf.js';
import { buyPriceModel, earningsPredictability, valuationStance, decisionMatrix, BAND_LABEL, businessQualityBreakdown, clampWeight, BQ_PARAMS, sectorValuation, kpiTrends, sparkPoints, technicalEntry } from '../data/insights-decision.js';
import * as brokerReports from '../data/broker-reports.js';
import { mergeReports, brokerCall, brokerDirection, BROKER_WINDOW_DAYS } from '../data/broker-reports-shared.js';
import { RESEARCHED_SECTORS, getInsight } from '../data/ai-insights-data.js';
import * as aiRuns from '../core/ai-runs.js';
import * as peerList from '../core/peer-list.js';
import { PEER_PER_COMPANY_LIMIT } from '../data/peer-list-shared.js';
import { searchCompanies } from '../data/stock-search.js';

export const meta = TAB_META['ai-insights'];
let ctxRef = null;
let offTech = null;
let offRuns = null;   // the mounted tab's subscription to run-state changes
let offProg = null;   // the open progress screen's subscription
let offPeers = null;  // the open one-pager's subscription to shared peer-list + price changes
let offPeerSync = null; // the tab's poll of the shared peer map, stopped in destroy()
let peerSearchTimer = null; // debounce for the "add a peer" company search
let offPeerNews = null;  // the open one-pager's "Peer news" subscription (#314)
let peerNewsToken = null; // guards a slow peer-news read from painting into another company's pager
// Auto-update (AI Alerts → sector KPIs): the live result per ticker, and a token so a slow lookup
// for one company can't paint into another company's open one-pager. Zero credits — ai-insights-live.js.
const liveData = new Map();
let liveToken = null;
// The AI-written "Our view" per ticker, cached for the session so re-opening a run company never
// re-spends the metered AI step. Kept across tab mounts (not cleared in destroy) for the same reason.
const aiIdeaData = new Map();
// Which pool the Run picker offers: the family's holdings, the shared watchlist, or the wider universe.
let runScope = 'portfolio';
// When the one-pager is opened from the Framework/Screener 5-Minute Idea drill, this holds the callback
// that reopens that drill, so the pager can show a "← Back" button. Null when opened from the AI
// Insights tab itself (there is nothing to go back to — the × closes it).
let pagerBack = null;

/* ---------------- styles (scoped, injected once) ---------------- */
const STYLE_ID = 'gi-insights-style';
const CSS = `
.gi-tab{max-width:1400px;margin:0 auto;}
.gi-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:2px 0 16px;flex-wrap:wrap;}
.gi-head h2{font-family:"Plus Jakarta Sans","Inter",sans-serif;font-size:1.55rem;font-weight:800;letter-spacing:-.02em;margin:0;color:rgb(var(--text-slate-900,15 23 42));}
.gi-info{appearance:none;border:1px solid rgb(var(--edge-slate-200,226 232 240));background:rgb(var(--surface-white,255 255 255));color:rgb(var(--text-slate-500,100 116 139));border-radius:999px;padding:6px 13px;font-size:.74rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:7px;white-space:nowrap;}
.gi-info:hover{color:var(--brand-600);border-color:var(--brand-600);}
.gi-info .d{width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,#6366f1,#a855f7 55%,#ec4899);}
.gi-card{background:rgb(var(--surface-white,255 255 255));border:1px solid rgb(var(--edge-slate-200,226 232 240));border-radius:18px;overflow:hidden;box-shadow:0 1px 3px rgb(15 23 42 / .05),0 18px 40px -28px rgb(79 70 229 / .35);}
.gi-table{width:100%;border-collapse:collapse;font-size:.9rem;}
.gi-table th.c-co{width:32%;} .gi-table th.c-tk{width:38%;} .gi-table th.c-sc{width:162px;}
.gi-table th.c-px,.gi-table th.c-mo{width:1%;white-space:nowrap;}
.gi-table thead th{text-align:left;font-size:.63rem;letter-spacing:.08em;text-transform:uppercase;font-weight:800;
  color:rgb(var(--text-slate-500,100 116 139));padding:13px 16px;
  background:linear-gradient(180deg,rgb(var(--surface-indigo-50,238 242 255)) 0%,rgb(var(--surface-white,255 255 255)) 100%);
  border-bottom:1px solid rgb(var(--edge-slate-200,226 232 240));}
.gi-table thead th.num{text-align:right;}
.gi-table tbody td{padding:15px 16px;border-bottom:1px solid rgb(var(--edge-slate-100,241 245 249));vertical-align:top;}
.gi-table tbody tr:last-child td{border-bottom:0;}
.gi-row{cursor:pointer;transition:background .14s ease;}
.gi-row:hover{background:rgb(var(--surface-indigo-50,238 242 255));}
.gi-row:focus-visible{outline:2px solid var(--brand-600);outline-offset:-2px;}
.gi-cco{display:flex;align-items:center;gap:12px;min-width:0;}
.gi-av{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;color:#fff;font-weight:800;
  font-size:.84rem;font-family:"Plus Jakarta Sans",sans-serif;box-shadow:0 4px 10px -3px rgb(15 23 42 / .35);}
.gi-cometa{min-width:0;}
.gi-co{font-weight:700;color:rgb(var(--text-slate-900,15 23 42));display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-cometa small{display:block;font-weight:500;color:rgb(var(--text-slate-500,100 116 139));font-size:.72rem;margin-top:3px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-cmp{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;color:rgb(var(--text-slate-900,15 23 42));font-weight:700;}
.gi-cmp small{display:block;font-weight:700;font-size:.72rem;margin-top:3px;}
.gi-up{color:var(--positive);} .gi-dn{color:var(--negative);} .gi-flat{color:rgb(var(--text-slate-400,148 163 184));}
.gi-pill{display:inline-block;font-weight:800;font-size:.64rem;letter-spacing:.05em;text-transform:uppercase;
  padding:4px 11px;border-radius:999px;margin-bottom:8px;}
.gi-pill.watchlist{background:#fff3e0;color:#b45309;box-shadow:inset 0 0 0 1px #f7d49c;}
.gi-pill.buy{background:#e8fbf1;color:#047857;box-shadow:inset 0 0 0 1px #a3e6c4;}
.gi-pill.avoid{background:#fff0f2;color:#be123c;box-shadow:inset 0 0 0 1px #f5bcc5;}
.gi-pill.soon{background:rgb(var(--surface-slate-100,241 245 249));color:rgb(var(--text-slate-500,100 116 139));}
.gi-keys{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px;}
.gi-keys li{font-size:.82rem;color:rgb(var(--text-slate-700,51 65 85));padding-left:16px;position:relative;line-height:1.45;}
.gi-keys li::before{content:"";position:absolute;left:0;top:.5em;width:6px;height:6px;border-radius:2px;background:linear-gradient(135deg,#6366f1,#a855f7);}
.gi-take{font-size:.82rem;color:rgb(var(--text-slate-600,71 85 105));}
.gi-meters{display:flex;flex-direction:column;gap:11px;}
.gi-meter{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-items:baseline;}
.gi-meter .ml{font-size:.6rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:rgb(var(--text-slate-500,100 116 139));}
.gi-meter .mv{font-size:.82rem;font-weight:800;font-variant-numeric:tabular-nums;color:rgb(var(--text-slate-800,30 41 59));}
.gi-meter .mbar{grid-column:1/-1;height:6px;border-radius:999px;background:rgb(var(--surface-slate-100,241 245 249));overflow:hidden;}
.gi-meter .mbar i{display:block;height:100%;border-radius:999px;}
.gi-meter .mbar i.q{background:linear-gradient(90deg,#6366f1,#a855f7);}
.gi-meter .mbar i.p{background:linear-gradient(90deg,#f59e0b,#ec4899);}
.gi-mo{display:flex;justify-content:flex-end;padding-top:2px;}
.gi-chev{display:inline-flex;align-items:center;gap:5px;font-weight:800;font-size:.76rem;color:var(--brand-600);white-space:nowrap;transition:gap .14s ease;}
.gi-row:hover .gi-chev{gap:9px;}
.gi-chev.ghost{color:rgb(var(--text-slate-400,148 163 184));}

/* ---- the one-pager (self-contained light surface) ---- */
.gi-pager{background:#fff;color:#111827;font-family:"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  line-height:1.55;max-height:86vh;overflow:auto;-webkit-font-smoothing:antialiased;}
.gi-pager *{box-sizing:border-box;}
.gi-pager .in{padding:0 22px 26px;}
.gi-pg-h1,.gi-pg-sh,.gi-badge,.gi-disp{font-family:"Plus Jakarta Sans","Inter",system-ui,sans-serif;}
.gi-hero{position:relative;overflow:hidden;color:#f4f2ff;padding:22px 24px 22px;
  background:linear-gradient(135deg,#312e81 0%,#4f46e5 44%,#7c3aed 74%,#c0287e 100%);}
.gi-hero::after{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(135% 130% at 90% -15%,rgb(255 255 255 / .22),transparent 55%);}
.gi-hero>*{position:relative;}
.gi-kick{display:flex;align-items:center;gap:9px;flex-wrap:wrap;font-family:"Plus Jakarta Sans",sans-serif;
  font-weight:800;letter-spacing:.15em;font-size:.65rem;text-transform:uppercase;color:#fff;}
.gi-dot{width:14px;height:14px;border-radius:5px;background:linear-gradient(135deg,#fde68a,#fb7185);box-shadow:0 0 0 3px rgb(255 255 255 / .14);}
.gi-kick .thin{font-weight:600;letter-spacing:.12em;color:#d4d1f7;}
.gi-demo{margin-left:auto;font-size:.6rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#fff;
  background:rgb(255 255 255 / .15);border:1px solid rgb(255 255 255 / .34);padding:4px 9px;border-radius:999px;}
.gi-co2{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-top:14px;}
.gi-co2 h1{font-size:1.9rem;font-weight:800;margin:0;color:#fff;letter-spacing:-.015em;line-height:1.08;}
.gi-tk{font-weight:700;font-size:.78rem;letter-spacing:.04em;color:#fff;background:rgb(255 255 255 / .17);
  border:1px solid rgb(255 255 255 / .3);border-radius:999px;padding:3px 11px;}
.gi-lead{margin-top:9px;font-size:.98rem;color:#fff;opacity:.96;max-width:64ch;}
.gi-facts{display:flex;flex-wrap:wrap;gap:6px 18px;padding:12px 24px;border-bottom:1px solid #e5e8f1;
  font-size:.83rem;color:#56617a;}
.gi-facts span{white-space:nowrap;} .gi-facts b{color:#111827;font-weight:700;}
.gi-facts .live{color:#047857;font-weight:700;} .gi-facts .asof{color:#8b94a7;font-style:italic;}
.gi-sh{display:flex;align-items:center;gap:10px;margin:22px 0 11px;font-size:1.02rem;font-weight:800;color:#111827;}
.gi-sh::before{content:"";width:4px;height:18px;border-radius:3px;background:linear-gradient(180deg,#4f46e5,#7c3aed);}
.gi-reswrap{padding:12px 14px;}
.gi-resrow{display:flex;flex-wrap:wrap;gap:10px;}
.gi-res{display:flex;flex-direction:column;gap:3px;min-width:118px;padding:9px 13px;border-radius:10px;background:#f8fafc;border:1px solid #eef2f7;}
.gi-res-k{font-size:.72rem;color:#64748b;font-weight:600;}
.gi-res b{font-size:1.02rem;color:#0f172a;}
.gi-res-yoy{font-size:.74rem;font-weight:700;margin-left:5px;}
.gi-res-yoy.pos{color:#059669;}
.gi-res-yoy.neg{color:#e11d48;}
.gi-prose{font-size:.95rem;color:#56617a;max-width:74ch;} .gi-prose b{color:#111827;}
.gi-verdict{display:grid;grid-template-columns:150px 1fr;gap:16px 20px;align-items:center;
  border:1px solid #e5e8f1;border-radius:14px;padding:18px 20px;}
.gi-call{display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center;}
.gi-badge{font-weight:800;font-size:1.02rem;letter-spacing:.05em;text-transform:uppercase;padding:10px 20px;
  border-radius:999px;color:#fff;white-space:nowrap;box-shadow:0 7px 18px rgb(217 119 6 / .28);
  background:linear-gradient(135deg,#f59e0b,#d97706);}
.gi-badge.buy{background:linear-gradient(135deg,#10b981,#047857);box-shadow:0 7px 18px rgb(5 150 105 / .28);}
.gi-badge.avoid{background:linear-gradient(135deg,#fb7185,#be123c);box-shadow:0 7px 18px rgb(190 18 60 / .28);}
.gi-call small{color:#8b94a7;font-size:.64rem;letter-spacing:.06em;text-transform:uppercase;font-weight:700;}
/* The AI "Our view" verdict: a badge beside a full, readable sentence (never the all-caps label style). */
.gi-aiverdict{display:flex;align-items:flex-start;gap:12px;margin:8px 0 4px;}
.gi-aiverdict .gi-badge{flex-shrink:0;}
.gi-aiverdict-why{font-size:.9rem;color:#374151;line-height:1.55;}
.gi-scorebox{display:flex;flex-direction:column;gap:13px;min-width:0;}
.gi-score .row{display:flex;justify-content:space-between;align-items:baseline;font-size:.84rem;margin-bottom:6px;}
.gi-score .lab{color:#111827;font-weight:700;} .gi-score .lab span{color:#8b94a7;font-weight:500;font-size:.75rem;}
.gi-score .num{font-weight:800;font-size:.95rem;font-variant-numeric:tabular-nums;}
.gi-track{height:10px;border-radius:999px;background:#e3e7f1;overflow:hidden;}
.gi-fill{height:100%;border-radius:999px;} .gi-fill.q{background:linear-gradient(90deg,#4f46e5,#7c3aed);}
.gi-fill.p{background:linear-gradient(90deg,#f59e0b,#e11d48);}
.gi-why{grid-column:1/-1;color:#56617a;font-size:.91rem;border-top:1px dashed #e5e8f1;padding-top:13px;}
.gi-why b{color:#111827;}
.gi-trig{display:block;margin-top:11px;font-size:.87rem;color:#065f46;background:#f0fdf6;border:1px solid #bdecd1;border-radius:11px;padding:9px 13px;}
.gi-cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;}
.gi-col{border-radius:14px;border:1px solid;overflow:hidden;min-width:0;}
.gi-col.like{border-color:#bdecd1;background:#f0fdf6;} .gi-col.dislike{border-color:#f8ccd4;background:#fff5f6;}
.gi-colhd{display:flex;align-items:center;gap:9px;padding:12px 15px;font-family:"Plus Jakarta Sans",sans-serif;
  font-weight:800;font-size:.95rem;color:#fff;} .gi-col.like .gi-colhd{background:#059669;} .gi-col.dislike .gi-colhd{background:#e11d48;}
.gi-mk{width:22px;height:22px;border-radius:7px;background:rgb(255 255 255 / .22);display:grid;place-items:center;font-size:.82rem;font-weight:800;flex:none;}
.gi-colbody{padding:3px 15px 14px;}
.gi-pt{padding:12px 0;border-top:1px solid rgb(203 213 225 / .55);} .gi-pt:first-child{border-top:0;}
.gi-pt .t{font-weight:700;font-size:.93rem;letter-spacing:-.01em;margin-bottom:4px;display:flex;gap:8px;}
.gi-pt .t .b{flex:none;font-weight:800;opacity:.55;} .gi-col.like .gi-pt .t .b{color:#047857;} .gi-col.dislike .gi-pt .t .b{color:#be123c;}
.gi-pt .d{font-size:.86rem;color:#56617a;}
.gi-pt .tag{display:inline-block;margin-top:8px;font-size:.61rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;
  color:#4338ca;background:#eef2ff;border-radius:999px;padding:3px 9px;}
.gi-ftable{width:100%;border-collapse:collapse;font-size:.88rem;}
.gi-ftable thead th{text-align:right;font-weight:800;color:#8b94a7;font-size:.64rem;letter-spacing:.05em;text-transform:uppercase;padding:9px 12px;border-bottom:2px solid #e5e8f1;}
.gi-ftable thead th:first-child{text-align:left;}
.gi-ftable tbody td{padding:10px 12px;text-align:right;border-bottom:1px solid #eef0f5;font-variant-numeric:tabular-nums;}
.gi-ftable tbody td:first-child{text-align:left;font-weight:600;color:#56617a;}
.gi-ftable tbody tr:nth-child(even){background:#f7f8fc;} .gi-ftable tbody tr:last-child td{border-bottom:0;}
.gi-ftable td.pos{color:#047857;font-weight:700;}
.gi-fnote{font-size:.77rem;color:#8b94a7;margin-top:11px;line-height:1.5;}
.gi-gd{width:100%;border-collapse:collapse;font-size:.87rem;}
.gi-gd thead th{text-align:left;font-weight:800;color:#8b94a7;font-size:.63rem;letter-spacing:.05em;text-transform:uppercase;padding:9px 12px;border-bottom:2px solid #e5e8f1;}
.gi-gd tbody td{padding:11px 12px;border-bottom:1px solid #eef0f5;vertical-align:top;}
.gi-gd tbody tr:last-child td{border-bottom:0;}
.gi-gd .gd-th{font-weight:700;color:#111827;}
.gi-gd .gd-gd{color:#56617a;font-size:.82rem;margin-top:2px;}
.gi-gd .gd-note{color:#56617a;}
.gi-st{display:inline-block;font-weight:800;font-size:.6rem;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px;margin-right:7px;white-space:nowrap;}
.gi-st.kept{background:#ecfdf5;color:#047857;} .gi-st.watch{background:#fffbeb;color:#b45309;} .gi-st.missed{background:#fff1f2;color:#be123c;}
.gi-trend{margin-top:13px;font-size:.9rem;color:#111827;font-weight:600;line-height:1.5;border-left:3px solid #4f46e5;padding-left:12px;}
.gi-wrapcard{border:1px solid #e5e8f1;border-radius:14px;padding:16px 18px;}
.gi-close{margin-top:22px;display:flex;gap:13px;align-items:flex-start;font-family:"Plus Jakarta Sans",sans-serif;
  font-size:1.02rem;font-weight:700;line-height:1.5;color:#111827;letter-spacing:-.01em;}
.gi-close .q{flex:none;width:5px;align-self:stretch;border-radius:3px;background:linear-gradient(180deg,#4f46e5,#7c3aed);}
.gi-foot{margin-top:18px;color:#8b94a7;font-size:.76rem;line-height:1.55;border-top:1px solid #e5e8f1;padding-top:13px;}
.gi-foot b{color:#56617a;}
.gi-coming{padding:26px 26px 30px;color:#111827;font-family:"Inter",system-ui,sans-serif;}
.gi-coming h3{font-family:"Plus Jakarta Sans",sans-serif;font-size:1.2rem;margin:6px 0 10px;}
.gi-coming p{color:#56617a;font-size:.94rem;line-height:1.6;}
/* Intrinsic value vs price + sector KPIs */
.gi-iv{border:1px solid #e5e8f1;border-radius:14px;padding:15px 16px;}
.gi-iv-nums{display:flex;gap:12px;flex-wrap:wrap;}
.gi-iv-box{flex:1;min-width:150px;border-radius:12px;padding:12px 14px;background:#f7f8fc;border:1px solid #eceff5;}
.gi-iv-box span{display:block;font-size:.62rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#8b94a7;}
.gi-iv-box b{display:block;font-size:1.3rem;font-weight:800;color:#111827;margin-top:4px;letter-spacing:-.01em;}
.gi-iv-box small{color:#8b94a7;font-size:.72rem;}
.gi-iv-box.live{background:linear-gradient(135deg,#eef2ff,#faf0fb);border-color:#e3d9fb;}
.gi-iv-box.live b{color:#4f46e5;}
.gi-iv-read{margin-top:11px;font-size:.84rem;font-weight:600;border-radius:10px;padding:9px 12px;}
.gi-iv-read.good{background:#f0fdf6;color:#047857;border:1px solid #bdecd1;}
.gi-iv-read.watch{background:#fffbeb;color:#b45309;border:1px solid #fde8b0;}
.gi-iv-read.rich{background:#fff1f2;color:#be123c;border:1px solid #f8ccd4;}
.gi-iv-metric{margin-top:9px;font-size:.8rem;color:#56617a;} .gi-iv-metric b{color:#111827;}
.gi-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;}
.gi-kpi{border-radius:11px;border:1px solid #eceff5;background:#fff;padding:10px 12px 10px 26px;position:relative;}
.gi-kpi::before{content:"";position:absolute;left:12px;top:14px;width:7px;height:7px;border-radius:50%;background:#94a3b8;}
.gi-kpi.good::before{background:#10b981;} .gi-kpi.watch::before{background:#f59e0b;} .gi-kpi.rich::before{background:#f43f5e;}
.gi-kpi span{display:block;font-size:.7rem;color:#56617a;line-height:1.3;} .gi-kpi b{display:block;font-size:.95rem;color:#111827;font-weight:800;margin-top:3px;}
/* Deep fundamentals (Screener, reproduced) + the fair-value band's "Glow estimate" label. */
.gi-src-tag{font-size:.6rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#0369a1;background:#e0f2fe;border:1px solid #bae6fd;border-radius:999px;padding:3px 8px;margin-left:8px;vertical-align:middle;}
.gi-fratios{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:2px 0 10px;}
.gi-fchip{border-radius:11px;border:1px solid #eceff5;background:#fff;padding:8px 12px;}
.gi-fchip span{display:block;font-size:.68rem;color:#56617a;} .gi-fchip b{display:block;font-size:.98rem;color:#111827;font-weight:800;margin-top:2px;}
.gi-fgrows{display:flex;flex-wrap:wrap;gap:8px 20px;margin:0 0 11px;}
.gi-fgrow{font-size:.78rem;color:#56617a;} .gi-fgrow span{font-weight:700;color:#4b4257;} .gi-fgrow b{color:#111827;font-weight:700;}
.gi-fpc{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:11px;}
.gi-fpc-col{border-radius:12px;border:1px solid #eceff5;padding:10px 13px;}
.gi-fpc-col.pros{background:#f0fdf6;border-color:#bbf7d0;} .gi-fpc-col.cons{background:#fff5f7;border-color:#fecdd3;}
.gi-fpc-h{font-size:.74rem;font-weight:800;color:#374151;margin-bottom:5px;}
.gi-fpc-col ul{margin:0;padding-left:16px;} .gi-fpc-col li{font-size:.79rem;color:#4b5563;line-height:1.45;margin:3px 0;}
@media (max-width:640px){.gi-fpc{grid-template-columns:1fr;}}
/* Auto-update: "What's changed" (AI Alerts → sector KPIs). Free, 0 credits. Light surface like the rest of the pager. */
.gi-live{margin:14px 0 2px;border:1px solid #e6e9f2;border-radius:14px;background:linear-gradient(180deg,#faf9ff,#fff);padding:13px 15px;}
.gi-live-meta{font-size:.72rem;color:#56617a;margin:-2px 0 10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gi-live-meta b{color:#059669;}
.gi-live-badge{display:inline-flex;align-items:center;gap:5px;font-weight:800;font-size:.62rem;letter-spacing:.04em;text-transform:uppercase;color:#6d28d9;background:#f0ebff;border:1px solid #e3d9ff;border-radius:999px;padding:3px 9px;}
.gi-live-wait{font-size:.82rem;color:#8b94a7;}
.gi-live-empty{font-size:.82rem;color:#56617a;}
.gi-upds{display:flex;flex-direction:column;gap:9px;}
.gi-upd{background:#fff;border:1px solid #eceff5;border-left:3px solid #cbd5e1;border-radius:10px;padding:9px 12px;}
.gi-upd.good{border-left-color:#10b981;} .gi-upd.watch{border-left-color:#f59e0b;} .gi-upd.bad{border-left-color:#f43f5e;}
.gi-upd-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gi-upd-top b{font-size:.86rem;color:#111827;font-weight:800;}
.gi-upd-tag{font-size:.58rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#56617a;background:#f1f3f9;border-radius:999px;padding:2px 8px;}
.gi-upd-when{margin-left:auto;font-size:.72rem;color:#8b94a7;font-weight:700;}
.gi-upd.link{display:block;text-decoration:none;color:inherit;cursor:pointer;transition:border-color .12s,box-shadow .12s,background .12s;}
.gi-upd.link:hover{border-color:#c7b9ff;box-shadow:0 2px 12px rgba(109,40,217,.10);background:#fcfbff;}
.gi-upd-head{font-size:.9rem;color:#111827;font-weight:700;line-height:1.42;margin-top:5px;}
.gi-upd-figs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
.gi-upd-fig{font-size:.74rem;color:#0f172a;background:#eef2ff;border:1px solid #e0e7ff;border-radius:7px;padding:2px 8px;} .gi-upd-fig b{color:#4338ca;font-weight:800;}
.gi-upd-kpi{font-size:.68rem;color:#475569;background:#f1f3f9;border:1px solid #e7ebf3;border-radius:7px;padding:2px 8px;font-weight:600;}
.gi-upd-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:9px;font-size:.72rem;}
.gi-upd-src{color:#6d28d9;font-weight:700;} .gi-upd-srcoff{color:#8b94a7;font-weight:600;}
.gi-upd-side{margin-left:auto;font-weight:700;color:#475569;}
.gi-live-more{font-size:.74rem;color:#8b94a7;margin-top:8px;}
.gi-brk-wrap{overflow-x:auto;border:1px solid #eceff5;border-radius:12px;background:#fff;}
.gi-brk-tbl{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;}
.gi-brk-tbl th{text-align:left;font-size:.58rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#56617a;background:#f7f8fc;padding:8px 10px;border-bottom:1px solid #e7ebf3;white-space:nowrap;}
.gi-brk-tbl td{padding:9px 10px;border-bottom:1px solid #f1f3f9;font-size:.82rem;color:#1f2937;vertical-align:top;}
.gi-brk-tbl tbody tr:last-child td{border-bottom:none;}
.gi-brk-tbl .good{color:#047857;font-weight:700;} .gi-brk-tbl .bad{color:#be123c;font-weight:700;}
.gi-brk-row{cursor:pointer;transition:background .12s;border-left:3px solid transparent;}
.gi-brk-row:hover{background:#fcfbff;} .gi-brk-row:focus{outline:2px solid #c7b9ff;outline-offset:-2px;}
.gi-brk-row.good{border-left-color:#10b981;} .gi-brk-row.bad{border-left-color:#f43f5e;}
.gi-brk-broker{min-width:150px;} .gi-brk-bname{font-weight:800;color:#111827;}
.gi-brk-note{font-size:.72rem;color:#6b7280;margin-top:3px;line-height:1.35;max-width:300px;}
.gi-brk-date{white-space:nowrap;color:#475569;font-weight:600;font-size:.78rem;}
.gi-brk-rec{display:inline-block;font-weight:800;font-size:.72rem;letter-spacing:.02em;padding:2px 8px;border-radius:999px;background:#f1f3f9;color:#475569;}
.gi-brk-rec.good{background:#e7f8f0;color:#047857;} .gi-brk-rec.bad{background:#fdecef;color:#be123c;} .gi-brk-rec.init{background:#eef2ff;color:#4338ca;}
.gi-brk-prev{font-size:.7rem;color:#8b94a7;margin-top:3px;white-space:nowrap;}
.gi-brk-tp{font-weight:700;color:#0f172a;white-space:nowrap;}
.gi-brk-fig{color:#1f2937;max-width:150px;} .gi-brk-na{color:#b6bdcc;}
.gi-live-net{margin-top:11px;font-size:.8rem;color:#1f2937;background:#f6f4ff;border:1px solid #ece7ff;border-radius:10px;padding:9px 12px;} .gi-live-net b{color:#6d28d9;}
.gi-peers-list{display:flex;flex-direction:column;gap:7px;}
.gi-peer{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #eceff5;border-radius:10px;padding:8px 10px;}
.gi-peer-id{min-width:0;flex:1;}
.gi-peer-nm{font-size:.86rem;color:#111827;font-weight:700;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-peer-tk{font-size:.68rem;color:#8b94a7;font-weight:700;letter-spacing:.02em;}
.gi-peer-px{text-align:right;font-size:.82rem;color:#111827;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;}
.gi-peer-px small{display:block;font-size:.68rem;font-weight:700;}
.gi-peer-px small.up{color:#059669;} .gi-peer-px small.dn{color:#e11d48;} .gi-peer-px small.flat{color:#9aa3b2;}
.gi-peer-rm{flex:none;border:1px solid #e6e9f2;background:#fff;color:#8b94a7;border-radius:8px;width:26px;height:26px;font-size:.9rem;line-height:1;cursor:pointer;transition:color .12s,border-color .12s,background .12s;}
.gi-peer-rm:hover{color:#e11d48;border-color:#f4b8c4;background:#fff5f7;}
.gi-peer-add{position:relative;margin-top:11px;}
.gi-peer-in{width:100%;box-sizing:border-box;border:1px solid #e6e9f2;border-radius:10px;padding:9px 12px;font-size:.84rem;color:#111827;background:#fff;}
.gi-peer-in:focus{outline:none;border-color:#c7b9ff;box-shadow:0 0 0 3px rgba(124,58,237,.12);}
.gi-peer-in:disabled{background:#f4f5f9;color:#9aa3b2;cursor:not-allowed;}
.gi-peer-results{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:5;background:#fff;border:1px solid #e6e9f2;border-radius:10px;box-shadow:0 12px 30px rgba(17,24,39,.12);max-height:240px;overflow:auto;}
.gi-peer-results:empty{display:none;}
.gi-peer-res{display:flex;align-items:center;gap:10px;padding:8px 12px;cursor:pointer;border-bottom:1px solid #f1f3f9;}
.gi-peer-res:last-child{border-bottom:0;} .gi-peer-res:hover,.gi-peer-res.on{background:#f6f4ff;}
.gi-peer-res .nm{font-size:.84rem;color:#111827;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-peer-res .tk{margin-left:auto;font-size:.68rem;color:#8b94a7;font-weight:700;}
.gi-peer-res .held{font-size:.6rem;font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:#6d28d9;background:#f0ebff;border:1px solid #e3d9ff;border-radius:999px;padding:2px 7px;margin-left:8px;}
.gi-peer-note{font-size:.72rem;color:#8b94a7;margin-top:7px;}
.gi-peer-note.err{color:#b45309;}
.gi-pn-group{padding:9px 0;border-top:1px solid #f1f3f9;}
.gi-pn-group:first-child{border-top:0;padding-top:1px;}
.gi-pn-head{display:flex;align-items:center;gap:8px;margin-bottom:5px;}
.gi-pn-co{display:flex;flex-direction:column;line-height:1.2;min-width:0;}
.gi-pn-nm{font-size:.84rem;font-weight:800;color:#111827;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-pn-co small{font-size:.66rem;color:#8b94a7;font-weight:700;letter-spacing:.02em;}
.gi-pn-item{display:block;background:#fff;border:1px solid #eceff5;border-radius:9px;padding:7px 10px;margin-top:5px;text-decoration:none;color:inherit;}
.gi-pn-item.link{cursor:pointer;transition:border-color .12s,background .12s;}
.gi-pn-item.link:hover{border-color:#c7b9ff;background:#fcfbff;}
.gi-pn-item-head{font-size:.84rem;color:#111827;font-weight:600;line-height:1.4;}
.gi-pn-item-meta{display:flex;gap:9px;margin-top:4px;font-size:.68rem;color:#8b94a7;font-weight:700;}
.gi-pn-src{color:#6d28d9;}
.gi-pn-open{display:inline-block;margin-top:5px;font-size:.66rem;color:#6d28d9;font-weight:700;}
.gi-pn-none{font-size:.76rem;color:#8b94a7;margin:2px 0;}
.gi-livedelta{font-size:.6rem;font-weight:800;letter-spacing:.03em;border-radius:999px;padding:2px 7px;margin-left:6px;vertical-align:middle;white-space:nowrap;}
.gi-livedelta.up{color:#059669;background:#e7f7f0;} .gi-livedelta.down{color:#e11d48;background:#fdeaef;}
/* Run-any-company live auto-read: the honest note at the top of the generated page. */
.gi-autonote{font-size:.8rem;color:#4b4257;background:#f6f4ff;border:1px solid #ece7ff;border-radius:10px;padding:10px 13px;margin:2px 0 11px;} .gi-autonote b{color:#6d28d9;}
/* Run picker scope toggle: Portfolio | Watchlist | Universe. */
.gi-rp-scope{display:flex;gap:6px;margin:0 0 10px;}
.gi-rp-scope button{flex:1;appearance:none;cursor:pointer;border:1px solid #e6e9f2;background:#fff;color:#56617a;font-weight:700;font-size:.8rem;border-radius:9px;padding:7px 8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;}
.gi-rp-scope button b{font-weight:800;font-size:.7rem;color:#94a3b8;}
.gi-rp-scope button.on{background:linear-gradient(135deg,#6366f1,#a855f7);border-color:transparent;color:#fff;}
.gi-rp-scope button.on b{color:rgba(255,255,255,.85);}
.gi-rp-empty{padding:20px 6px;color:#8b94a7;font-size:.85rem;text-align:center;}
/* AI-written "Our view" on the live auto-read. */
.gi-ai-tag{font-size:.6rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#6d28d9;background:#f0ebff;border:1px solid #e3d9ff;border-radius:999px;padding:3px 8px;margin-left:8px;vertical-align:middle;}
.gi-ai-note{font-size:.72rem;color:#8b94a7;margin:-3px 0 9px;}
.gi-ai-wait{font-size:.82rem;color:#8b94a7;padding:2px 0 6px;}
.gi-ai-body{font-size:.86rem;color:#1f2937;line-height:1.55;}
.gi-ai-body h1,.gi-ai-body h2,.gi-ai-body h3,.gi-ai-body h4{font-size:.9rem;font-weight:800;margin:12px 0 5px;color:#111827;}
.gi-ai-body p{margin:7px 0;}
.gi-ai-body ul,.gi-ai-body ol{margin:6px 0;padding-left:20px;}
.gi-ai-body li{margin:3px 0;}
.gi-ai-body strong{color:#111827;}
.gi-ai-body blockquote{margin:8px 0;padding:6px 12px;border-left:3px solid #c7bdf0;color:#4b4257;background:#faf9ff;border-radius:0 8px 8px 0;}
.gi-ai-body table{border-collapse:collapse;margin:8px 0;font-size:.8rem;}
.gi-ai-body th,.gi-ai-body td{border:1px solid #eceff5;padding:5px 9px;text-align:left;}
.gi-ai-tail{margin:6px 0 2px;}
.gi-ai-tail h1,.gi-ai-tail h2,.gi-ai-tail h3,.gi-ai-tail h4{font-size:1rem;font-weight:800;margin:16px 0 7px;color:#111827;letter-spacing:-.01em;}
.gi-ai-tail p{font-size:.86rem;color:#1f2937;line-height:1.55;margin:7px 0;}
.gi-ai-tail ul,.gi-ai-tail ol{margin:6px 0;padding-left:20px;font-size:.86rem;color:#1f2937;}
.gi-ai-tail li{margin:3px 0;}
.gi-ai-tail strong{color:#111827;}
.gi-ai-tail table{border-collapse:collapse;margin:8px 0;font-size:.82rem;width:100%;}
.gi-ai-tail th,.gi-ai-tail td{border:1px solid #eceff5;padding:6px 10px;text-align:left;}
.gi-ai-tail th{background:#f7f8fc;font-weight:700;color:#374151;}
.gi-emptycol{font-size:.82rem;color:#8b94a7;padding:4px 2px;}
.gi-ai-unavail{font-size:.84rem;color:#4b4257;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px 14px;margin:6px 0 12px;line-height:1.5;}
.gi-rerun{appearance:none;cursor:pointer;margin-left:6px;font-weight:700;font-size:.8rem;border-radius:9px;padding:5px 12px;border:1px solid #c7d2fe;background:#eef2ff;color:#4338ca;}
.gi-rerun:hover{background:#e0e7ff;}
.gi-pill.done2{background:#ecfdf5;color:#047857;box-shadow:inset 0 0 0 1px #a7f3d0;}
/* Per-company "exposed to <theme>" chip on a one-pager (reviewed, cited). */
.gi-head-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.gi-theme-chip{font-size:.8rem;color:#4b4257;background:#faf6ff;border:1px solid #efe6ff;border-radius:10px;padding:8px 12px;margin:0 0 4px;} .gi-theme-chip b{color:#6d28d9;}
/* Compact one-pager — smaller type, tighter spacing, shorter scroll (desk request). */
.gi-pager{line-height:1.48;}
.gi-pager .in{padding:0 20px 18px;}
.gi-co2 h1{font-size:1.32rem;}
.gi-lead{font-size:.86rem;margin-top:6px;}
.gi-hero{padding:15px 20px;}
.gi-facts{padding:9px 20px;font-size:.77rem;}
.gi-sh{margin:15px 0 8px;font-size:.86rem;}
.gi-prose{font-size:.83rem;}
.gi-verdict{padding:13px 15px;gap:11px 16px;}
.gi-badge{font-size:.8rem;padding:7px 14px;}
.gi-call small{font-size:.58rem;}
.gi-score .row{font-size:.77rem;margin-bottom:5px;} .gi-score .num{font-size:.85rem;} .gi-score .lab span{font-size:.7rem;}
.gi-track{height:8px;}
.gi-why{font-size:.82rem;padding-top:10px;} .gi-trig{font-size:.79rem;padding:8px 11px;margin-top:9px;}
.gi-cols{gap:12px;} .gi-colhd{font-size:.85rem;padding:9px 13px;}
.gi-pt{padding:9px 0;} .gi-pt .t{font-size:.83rem;} .gi-pt .d{font-size:.79rem;} .gi-pt .tag{font-size:.57rem;}
.gi-ftable{font-size:.79rem;} .gi-ftable tbody td{padding:7px 11px;}
.gi-gd{font-size:.78rem;} .gi-gd tbody td{padding:8px 11px;} .gi-gd .gd-gd{font-size:.75rem;}
.gi-trend{font-size:.83rem;} .gi-wrapcard{padding:13px 15px;}
.gi-close{font-size:.85rem;margin-top:16px;}
/* Download-PDF button in the one-pager hero. */
.gi-pdf{margin-left:auto;appearance:none;cursor:pointer;color:#fff;font-weight:800;font-size:.6rem;letter-spacing:.06em;
  text-transform:uppercase;background:rgb(255 255 255 / .18);border:1px solid rgb(255 255 255 / .36);border-radius:999px;
  padding:5px 11px;display:inline-flex;align-items:center;gap:6px;}
.gi-pdf:hover{background:rgb(255 255 255 / .28);}
.gi-refresh{margin-left:auto;appearance:none;cursor:pointer;color:#fff;font-weight:800;font-size:.6rem;letter-spacing:.06em;
  text-transform:uppercase;background:rgb(255 255 255 / .18);border:1px solid rgb(255 255 255 / .36);border-radius:999px;
  padding:5px 11px;display:inline-flex;align-items:center;gap:6px;}
.gi-refresh:hover{background:rgb(255 255 255 / .28);}
.gi-refresh:disabled{opacity:.6;cursor:default;}
.gi-refresh + .gi-pdf{margin-left:8px;}
.gi-live-hint{color:#9aa3b2;font-weight:400;font-size:.75rem;}
/* "← Back" to the Framework 5-Minute Idea drill (only when the pager was opened from it). Leftmost in the hero. */
.gi-back{appearance:none;cursor:pointer;color:#fff;font-weight:800;font-size:.62rem;letter-spacing:.06em;text-transform:uppercase;
  background:rgb(255 255 255 / .2);border:1px solid rgb(255 255 255 / .42);border-radius:999px;padding:5px 12px;margin-right:10px;
  display:inline-flex;align-items:center;gap:6px;}
.gi-back:hover{background:rgb(255 255 255 / .32);}
@media print{.gi-pdf,.gi-refresh,.gi-back{display:none;}}
/* Run a company — button, running chips, picker and the background progress screen. */
.gi-run-btn{appearance:none;border:0;cursor:pointer;color:#fff;font-weight:800;font-size:.82rem;border-radius:999px;
  padding:9px 18px;display:inline-flex;align-items:center;gap:8px;white-space:nowrap;
  background:linear-gradient(135deg,#6366f1,#7c3aed 55%,#ec4899);box-shadow:0 8px 20px -8px rgb(124 58 237 / .6);}
.gi-run-btn:hover{filter:brightness(1.07);}
.gi-runchips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;}
.gi-runchips:empty{display:none;margin:0;}
.gi-runchip{appearance:none;cursor:pointer;border:1px solid rgb(var(--edge-indigo-100,224 231 255));
  background:rgb(var(--surface-indigo-50,238 242 255));color:var(--brand-600);font-weight:700;font-size:.76rem;
  border-radius:999px;padding:6px 13px;display:inline-flex;align-items:center;gap:8px;}
.gi-runchip b{font-variant-numeric:tabular-nums;}
.gi-spin{width:12px;height:12px;border-radius:50%;border:2px solid currentColor;border-top-color:transparent;
  display:inline-block;animation:gi-spin .7s linear infinite;}
@keyframes gi-spin{to{transform:rotate(360deg);}}
.gi-pill.firstcut{background:#eef2ff;color:#4338ca;box-shadow:inset 0 0 0 1px #c7d2fe;}
.gi-picker{padding:22px 22px 10px;font-family:"Inter",system-ui,sans-serif;color:#111827;}
.gi-picker-h h3{font-family:"Plus Jakarta Sans",sans-serif;font-size:1.25rem;font-weight:800;margin:0 0 4px;}
.gi-picker-h p{color:#56617a;font-size:.86rem;margin:0 0 14px;line-height:1.5;}
.gi-picker-search{width:100%;border:1px solid #e5e8f1;border-radius:11px;padding:10px 13px;font-size:.9rem;margin-bottom:12px;outline:none;color:#111827;}
.gi-picker-search:focus{border-color:#6366f1;box-shadow:0 0 0 3px rgb(99 102 241 / .15);}
.gi-picker-list{max-height:56vh;overflow:auto;display:flex;flex-direction:column;gap:3px;margin:0 -6px;padding:0 6px 14px;}
.gi-rp-row{appearance:none;cursor:pointer;background:transparent;border:0;border-radius:12px;padding:10px 12px;display:flex;align-items:center;gap:12px;text-align:left;width:100%;}
.gi-rp-row:hover{background:#f4f5fb;}
.gi-av.sm{width:34px;height:34px;border-radius:10px;font-size:.74rem;box-shadow:0 3px 7px -3px rgb(15 23 42 / .35);}
.gi-av.lg{width:52px;height:52px;border-radius:15px;font-size:1.05rem;}
.gi-rp-meta{min-width:0;flex:1;}
.gi-rp-name{font-weight:700;color:#111827;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-rp-meta small{display:block;color:#8b94a7;font-size:.74rem;margin-top:2px;}
.gi-rp-st{font-weight:800;font-size:.72rem;white-space:nowrap;}
.gi-rp-st.go{color:#6366f1;} .gi-rp-st.run{color:#b45309;} .gi-rp-st.done{color:#047857;}
.gi-rp-rec{display:block;margin-top:3px;font-size:.72rem;color:#6d28d9;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.gi-rp-rec .gi-rp-held,.gi-rp-rec .gi-rp-new{margin-left:6px;padding:1px 6px;border-radius:999px;font-size:.64rem;font-weight:800;letter-spacing:.02em;}
.gi-rp-rec .gi-rp-held{background:#eef2ff;color:#4338ca;} .gi-rp-rec .gi-rp-new{background:#e7f8f0;color:#047857;}
.gi-run{padding:26px 24px 24px;font-family:"Inter",system-ui,sans-serif;color:#111827;}
.gi-run-hero{display:flex;align-items:center;gap:14px;margin-bottom:18px;}
.gi-run-name{font-family:"Plus Jakarta Sans",sans-serif;font-size:1.3rem;font-weight:800;}
.gi-run-sub{color:#8b94a7;font-size:.8rem;margin-top:2px;}
.gi-run-barwrap{height:8px;border-radius:999px;background:#eef0f7;overflow:hidden;margin-bottom:18px;}
.gi-run-bar{height:100%;border-radius:999px;background:linear-gradient(90deg,#6366f1,#7c3aed 55%,#ec4899);transition:width .5s cubic-bezier(.4,0,.2,1);}
.gi-run-steps{display:flex;flex-direction:column;gap:11px;}
.gi-run-step{display:flex;align-items:center;gap:11px;font-size:.92rem;color:#8b94a7;transition:color .2s;}
.gi-run-step.done{color:#111827;} .gi-run-step.active{color:#4338ca;font-weight:700;}
.gi-run-dot{width:22px;height:22px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:.72rem;font-weight:800;color:#fff;background:#dfe3ee;}
.gi-run-step.done .gi-run-dot{background:#10b981;}
.gi-run-step.active .gi-run-dot{background:#6366f1;}
.gi-run-foot{margin-top:18px;color:#56617a;font-size:.84rem;background:#f6f7fb;border-radius:11px;padding:11px 14px;line-height:1.5;}
/* Decide in 30 seconds — the matrix */
.gi-matrix{border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;margin-bottom:8px;}
.gi-mx-cells{display:grid;grid-template-columns:repeat(3,1fr);}
.gi-mx-cell{padding:12px 14px;border-right:1px solid #eef0f3;display:flex;flex-direction:column;gap:3px;position:relative;}
.gi-mx-cell:last-child{border-right:none;}
.gi-mx-k{font-size:.62rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#6b7280;}
.gi-mx-b{font-size:1.0rem;font-weight:800;color:#111827;}
.gi-mx-dot{position:absolute;top:11px;right:12px;font-size:.7rem;}
.gi-mx-cell.good{background:#ecfdf5;} .gi-mx-cell.good .gi-mx-dot{color:#059669;}
.gi-mx-cell.watch{background:#fffbeb;} .gi-mx-cell.watch .gi-mx-dot{color:#d97706;}
.gi-mx-cell.bad{background:#fef2f2;} .gi-mx-cell.bad .gi-mx-dot{color:#e11d48;}
.gi-mx-cell.muted{background:#f8fafc;} .gi-mx-cell.muted .gi-mx-dot{color:#94a3b8;}
.gi-mx-verdict{display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid #eef0f3;background:#fff;}
.gi-mx-vd{font-size:.92rem;font-weight:800;padding:4px 13px;border-radius:999px;white-space:nowrap;}
.gi-mx-vd.good{background:#059669;color:#fff;} .gi-mx-vd.watch{background:#d97706;color:#fff;}
.gi-mx-vd.bad{background:#e11d48;color:#fff;} .gi-mx-vd.muted{background:#64748b;color:#fff;}
.gi-mx-reason{font-size:.85rem;color:#475569;}
/* Buy-price chain */
.gi-buyprice{border:1px solid #e5e7eb;border-radius:14px;padding:14px;margin-bottom:4px;}
.gi-bp-chain{display:flex;align-items:stretch;gap:8px;flex-wrap:wrap;margin-bottom:11px;}
.gi-bp-step{flex:1;min-width:96px;background:#f8fafc;border:1px solid #eef0f3;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:2px;}
.gi-bp-step.hl{background:#eef2ff;border-color:#c7d2fe;}
.gi-bp-step span{font-size:.6rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:#6b7280;}
.gi-bp-step b{font-size:1.02rem;font-weight:800;color:#111827;font-variant-numeric:tabular-nums;}
.gi-bp-step small{font-size:.66rem;color:#94a3b8;}
.gi-bp-op{display:flex;align-items:center;color:#9ca3af;font-weight:800;font-size:1.1rem;}
.gi-bp-ctl{display:flex;flex-wrap:wrap;gap:12px;margin-top:11px;}
.gi-bp-ctl label{display:flex;align-items:center;gap:5px;font-size:.72rem;color:#6b7280;font-weight:600;}
.gi-bp-ctl input{width:60px;padding:5px 7px;border:1px solid #e5e7eb;border-radius:8px;font-size:.82rem;font-variant-numeric:tabular-nums;color:#111827;background:#fff;}
.gi-bp-none{color:#6b7280;font-size:.88rem;}
.gi-sv{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;margin-top:11px;padding-top:11px;border-top:1px dashed #eef0f3;}
.gi-sv-k{font-size:.72rem;font-weight:700;letter-spacing:.02em;text-transform:uppercase;color:#6b7280;}
.gi-sv-v{font-size:.86rem;color:#374151;}
.gi-sv-v b{color:#111827;font-variant-numeric:tabular-nums;}
.gi-sv-good{color:#059669;} .gi-sv-bad{color:#e11d48;} .gi-sv-watch{color:#d97706;}
/* Technical entry (A5.6) — the second path to a buy price */
.gi-tentry{margin-top:11px;padding:9px 12px;border-radius:10px;background:#f8fafc;border:1px solid #eef0f3;}
.gi-tentry-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 10px;}
.gi-tentry-k{font-size:.72rem;font-weight:700;letter-spacing:.02em;text-transform:uppercase;color:#6b7280;}
.gi-tentry-vd{font-size:.86rem;color:#111827;}
.gi-tentry-facts{font-size:.78rem;color:#6b7280;margin-top:3px;font-variant-numeric:tabular-nums;}
.gi-tentry-good .gi-tentry-vd{color:#059669;} .gi-tentry-bad .gi-tentry-vd{color:#e11d48;}
.gi-tentry-good{border-left:3px solid #059669;} .gi-tentry-bad{border-left:3px solid #e11d48;}
/* Business-quality breakdown */
.gi-bq{border:1px solid #e5e7eb;border-radius:14px;padding:6px 14px 12px;}
.gi-bq-row{display:grid;grid-template-columns:150px 42px 1fr 56px;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #f1f3f5;}
.gi-bq-row:last-child{border-bottom:none;}
.gi-bq-label{font-size:.82rem;font-weight:700;color:#111827;}
.gi-bq-dots{display:inline-flex;gap:3px;align-items:center;}
.gi-bq-dot{width:9px;height:9px;border-radius:50%;background:#e5e7eb;display:inline-block;}
.gi-bq-dot.on{background:#059669;}
.gi-bq-na{color:#cbd5e1;font-weight:700;}
.gi-bq-note{font-size:.8rem;color:#475569;}
.gi-bq-w{display:inline-flex;align-items:center;gap:3px;font-size:.78rem;color:#9ca3af;font-weight:700;}
.gi-bq-w input{width:40px;padding:4px 6px;border:1px solid #e5e7eb;border-radius:7px;font-size:.8rem;text-align:center;color:#111827;background:#fff;}
.gi-bq-total{display:flex;align-items:baseline;gap:7px;margin-top:10px;padding-top:11px;border-top:1px solid #eef0f3;}
.gi-bq-total>span{font-size:.82rem;font-weight:700;color:#374151;}
.gi-bq-total b{font-size:1.4rem;font-weight:800;color:#4f46e5;font-variant-numeric:tabular-nums;}
.gi-bq-total em{margin-left:auto;font-style:normal;font-size:.7rem;color:#9ca3af;}
/* Multi-year KPI trend */
.gi-trends{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;}
.gi-traj-card{border:1px solid #eef0f3;border-radius:12px;padding:10px 12px;background:#fcfcfd;}
.gi-trend-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;}
.gi-trend-lab{font-size:.78rem;font-weight:800;color:#111827;}
.gi-trend-cagr{display:inline-flex;gap:5px;flex-wrap:wrap;}
.gi-cagr{font-size:.66rem;font-weight:700;color:#64748b;background:#f1f5f9;border-radius:5px;padding:1px 5px;font-variant-numeric:tabular-nums;}
.gi-cagr.up{color:#047857;background:#ecfdf5;} .gi-cagr.down{color:#be123c;background:#fef2f2;}
.gi-spark{width:100%;height:30px;display:block;}
/* Technicals own section */
.gi-tech{display:grid;grid-template-columns:repeat(auto-fit,minmax(122px,1fr));gap:8px;}
.gi-tech-chip{background:#f8fafc;border:1px solid #eef0f3;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:2px;}
.gi-tech-chip span{font-size:.6rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:#6b7280;}
.gi-tech-chip b{font-size:.96rem;font-weight:800;color:#111827;}
.gi-tech-chip.good b{color:#059669;} .gi-tech-chip.bad b{color:#e11d48;}
@media (max-width:680px){
  .gi-cols{grid-template-columns:1fr;}
  .gi-verdict{grid-template-columns:1fr;justify-items:center;text-align:center;} .gi-why{text-align:left;}
  .gi-co2 h1{font-size:1.5rem;}
  .gi-table thead .hide-sm,.gi-table td.hide-sm{display:none;}
  .gi-mx-cells{grid-template-columns:1fr;} .gi-mx-cell{border-right:none;border-bottom:1px solid #eef0f3;}
  .gi-mx-verdict{flex-direction:column;align-items:flex-start;}
  .gi-bq-row{grid-template-columns:1fr auto 56px;row-gap:3px;} .gi-bq-note{grid-column:1 / -1;}
}`;

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

/* ---------------- data helpers ---------------- */
function market(ticker) {
  let row = null;
  try { row = technicals.rowFor(ticker); } catch { row = null; }
  const cmp = row && Number.isFinite(row.cmp) ? row.cmp : null;
  const chg = row && Number.isFinite(row.pct_change_today) ? row.pct_change_today : null;
  return { cmp, chg };
}
const rupee = (n) => (Number.isFinite(n) ? '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : null);
const signed = (n) => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const clampPct = (n) => Math.max(0, Math.min(100, Number(n) || 0));

// A deterministic, colourful gradient mark per company — adds a visual anchor to each row.
const GI_AV = [['#6366f1', '#4338ca'], ['#8b5cf6', '#6d28d9'], ['#ec4899', '#be185d'], ['#0ea5e9', '#1d4ed8'],
  ['#14b8a6', '#0f766e'], ['#f59e0b', '#c2410c'], ['#f43f5e', '#be123c'], ['#a855f7', '#7c3aed']];
function avatar(name) {
  const s = String(name || '').replace(/\b(ltd|limited|inc|corporation|co|the)\b/gi, ' ').trim();
  const w = s.split(/\s+/).filter(Boolean);
  const ini = ((w[0]?.[0] || '') + (w[1]?.[0] || w[0]?.[1] || '')).toUpperCase() || '•';
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = GI_AV[h % GI_AV.length];
  return { ini, bg: `linear-gradient(135deg,${a},${b})` };
}
function meters(q, p) {
  return `<div class="gi-meters">
    <div class="gi-meter"><span class="ml">Quality</span><span class="mv">${esc(String(q))}</span><span class="mbar"><i class="q" style="width:${clampPct(q)}%"></i></span></div>
    <div class="gi-meter"><span class="ml">Value</span><span class="mv">${esc(String(p))}</span><span class="mbar"><i class="p" style="width:${clampPct(p)}%"></i></span></div>
  </div>`;
}

function tableRows() {
  const held = new Map((coverage.holdings() || []).map((h) => [h.ticker, h]));
  const out = [];
  const seen = new Set();
  for (const g of RESEARCHED_SECTORS) {
    for (const t of g.tickers) {
      const h = held.get(t);
      if (!h) continue; // only the family's real holdings
      const insight = getInsight(t);
      const rec = runs.get(t);
      const done = rec?.done === true;
      const running = !!rec && !rec.done;
      if (!insight && !done && !running) continue; // show authored + anything that's been run
      out.push({ ticker: t, name: h.name, sector: g.sector, insight, firstCut: !insight && done, running });
      seen.add(t);
    }
  }
  // Any company a reader has RUN that isn't in the researched map above — it must still appear in
  // the table, or a run would vanish the moment its one-pager is closed. Name/sector come from the
  // run record, then the holdings book.
  for (const rec of runs.values()) {
    if (seen.has(rec.ticker) || getInsight(rec.ticker)) continue;
    const h = held.get(rec.ticker);
    out.push({
      ticker: rec.ticker,
      name: rec.name || h?.name || rec.ticker,
      sector: rec.sector || h?.sector || '',
      insight: null,
      firstCut: rec.done === true,
      running: !rec.done,
    });
    seen.add(rec.ticker);
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

/* ---------------- "Run a company" — background run + progress screen ---------------- */
const RUN_STEPS = [
  'Reading the dashboard',
  'Checking recent alerts',
  'Reading the sector KPIs',
  'Writing the one-pager',
];
const RUN_STEP_MS = 1600;
// ticker -> { ticker, name, sector, step, done, failed, opened, timer, built }
// `built` is the FULLY assembled one-pager content (AI view + live alerts + sector KPIs). A run is
// only marked `done` once `built` is ready, so opening it never shows a half-written page.
const runs = new Map();
const runSubs = new Set();
function onRunChange(fn) { runSubs.add(fn); return () => runSubs.delete(fn); }
function emitRuns() { for (const fn of [...runSubs]) { try { fn(); } catch { /* keep going */ } } }
function isRunning(t) { const r = runs.get(t); return !!r && !r.done; }
function isRun(t) { return !!getInsight(t) || runs.get(t)?.done === true; }
function activeRuns() { return [...runs.values()].filter((r) => !r.done); }

// A run's AI "Our view" is the one metered step, so a completed run is kept on the DEVICE and survives
// a reload — otherwise a company a reader ran would vanish from the table the moment the page reloaded
// (the Aarti Drugs case), and re-opening it would re-spend an AI credit. Only the written view (the
// costly part) is stored; the live alerts and sector scorecard are free, so a restored run re-reads
// them when opened. Same rule as the Deep Dive reports: keep what cost money, re-check the cheap parts.
const RUNS_KEY = 'glow:ai-insights:runs:v1';
const RUNS_MAX = 60;
function loadStoredRuns() {
  try { const a = JSON.parse(localStorage.getItem(RUNS_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function saveStoredRuns(list) {
  try { localStorage.setItem(RUNS_KEY, JSON.stringify(list.slice(0, RUNS_MAX))); }
  catch { /* private window or storage full — the run still works for this session */ }
}
function persistRun(rec) {
  if (!rec?.ticker || rec.built?.aiStatus !== 'ok') return;   // keep only a run whose AI view actually wrote
  const list = loadStoredRuns().filter((r) => r.ticker !== rec.ticker);
  list.unshift({ ticker: rec.ticker, name: rec.name || rec.ticker, sector: rec.sector || '',
    idea: rec.built.idea || null, rawText: rec.built.rawText || null, savedAt: Date.now() });
  saveStoredRuns(list);
  // Share it with the desk, so a company one person ran is not re-run (and re-paid for) by another.
  // Fire-and-forget: a static origin or an outage just leaves it on this device, where it already is.
  aiRuns.writeSharedRun({ ticker: rec.ticker, name: rec.name || rec.ticker, sector: rec.sector || '',
    idea: rec.built.idea || null, rawText: rec.built.rawText || null }).catch(() => {});
}
let runsHydrated = false;
function hydrateRuns() {
  if (runsHydrated) return;
  runsHydrated = true;
  for (const r of loadStoredRuns()) {
    if (!r?.ticker || runs.has(r.ticker)) continue;
    runs.set(r.ticker, { ticker: r.ticker, name: r.name || r.ticker, sector: r.sector || '',
      step: RUN_STEPS.length, done: true, failed: false, opened: false, restored: true,
      built: { aiStatus: 'ok', idea: r.idea || null, rawText: r.rawText || null, live: null, sectorProfile: null } });
    if (r.rawText && !aiIdeaData.has(r.ticker)) aiIdeaData.set(r.ticker, { status: 'ok', text: r.rawText });
  }
}
// Bring in the desk's SHARED runs — the ones colleagues built on other laptops. A run is merged into
// the table only when this device does not already hold it (a reader's own run is never clobbered by
// a shared copy) and is not an authored one-pager already; then the list repaints. A static origin or
// an outage returns null and changes nothing, and does not spend the once-guard, so it retries.
let sharedRunsHydrated = false;
async function hydrateSharedRuns(ctx) {
  if (sharedRunsHydrated) return;
  const shared = await aiRuns.loadSharedRuns();
  if (shared) sharedRunsHydrated = true;
  if (!shared || ctxRef !== ctx) return;
  let added = false;
  for (const r of shared) {
    if (!r?.ticker || runs.has(r.ticker) || getInsight(r.ticker)) continue;
    runs.set(r.ticker, { ticker: r.ticker, name: r.name || r.ticker, sector: r.sector || '',
      step: RUN_STEPS.length, done: true, failed: false, opened: false, restored: true, shared: true,
      built: { aiStatus: 'ok', idea: r.idea || null, rawText: r.rawText || null, live: null, sectorProfile: null } });
    if (r.rawText && !aiIdeaData.has(r.ticker)) aiIdeaData.set(r.ticker, { status: 'ok', text: r.rawText });
    added = true;
  }
  if (!added) return;
  const body = ctx.root.querySelector('[data-gi-body]');
  if (body) body.innerHTML = tableRows().map(rowHtml).join('');
  paintRunChips(ctx);
  emitRuns();
}
// Fetch the FREE parts of an auto one-pager — the recent-alerts box, and the sector scorecard if it
// wasn't built yet — and patch those two sections in place, after the page is already open. Used for a
// fresh run (which opens on the AI view and fills the alerts box after) and for a run restored from the
// device. Runs once per run: guarded by `built.live` becoming set, so re-opening never refetches.
async function fillAutoFree(rec) {
  if (!rec?.built || rec.built.live || rec._liveFilling) return;   // never read, and not already in flight
  rec._liveFilling = true;
  try {
    const live = await import('../data/ai-insights-live.js');
    const needSector = !rec.built.sectorProfile;
    const [prof, cardRes] = await Promise.all([
      needSector ? withTimeout(live.sectorProfileFor(rec.ticker), 12000, null) : Promise.resolve(rec.built.sectorProfile),
      withTimeout(live.cardFor(rec.ticker, () => true), 150000, { status: 'cold', card: null }),
    ]);
    if (needSector) rec.built.sectorProfile = prof;
    rec.built.live = { status: cardRes?.status || 'cold', data: cardRes?.card ? live.updatesFromCard(cardRes.card) : null };
  } catch {
    rec.built.live = { status: 'cold', data: null };
  }
  const host = document.getElementById('modal-content');
  const pager = host?.querySelector(`.gi-pager[data-ticker="${cssEsc(rec.ticker)}"]`);
  if (!pager) return;                                         // reader closed it or switched company
  const liveEl = pager.querySelector('#gi-auto-live');
  if (liveEl) liveEl.innerHTML = liveSectionHtml({ ticker: rec.ticker, name: rec.name }, rec.built.live);
  const kpiEl = pager.querySelector('#gi-auto-kpis');
  const label = rec.built.sectorProfile?.groupLabel || rec.sector || '';
  if (kpiEl) kpiEl.innerHTML = autoKpisHtml({ ticker: rec.ticker, name: rec.name, ourSector: label }, rec.built.sectorProfile || { names: [] });
}
function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

// Resolve `promise`, or `fallback` if it rejects or doesn't settle within `ms` — so a slow or failed
// build step degrades to a safe value instead of hanging the run.
function withTimeout(promise, ms, fallback) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; clearTimeout(timer); resolve(v); } };
    const timer = setTimeout(() => done(fallback), ms);
    Promise.resolve(promise).then(done, () => done(fallback));
  });
}

// A run is a module-level job: it keeps going after the reader switches tabs, and announces itself
// in the header bell when it finishes. It does the REAL build in the background — the live alert
// read, the sector KPIs and the one AI write — and is only marked `done` once all of that is
// assembled into `rec.built`. So the page a reader opens is always complete, never half-written.
// The step bar is visual pacing that holds on the last step until the real work lands.
async function startRun(ticker, name, sector) {
  if (runs.has(ticker)) { openRunProgress(ticker); return; } // already running or done — just show it
  const rec = { ticker, name, sector, step: 0, done: false, failed: false, opened: false, built: null };
  runs.set(ticker, rec);
  emitRuns();
  openRunProgress(ticker);

  // Visual pacing: advance through the steps but HOLD on the last one (spinner) until the real
  // work below settles — the last step genuinely is "writing", and it is honest to wait on it.
  const tick = () => {
    if (rec.done) return;
    if (rec.step < RUN_STEPS.length - 1) { rec.step += 1; emitRuns(); rec.timer = setTimeout(tick, RUN_STEP_MS); }
  };
  rec.timer = setTimeout(tick, RUN_STEP_MS);

  // The real build. Every piece runs in parallel and is bounded by a timeout + a safe fallback, so
  // one slow or failed step can never hang the run or leave a half page. The AI "Our view" is the one
  // metered step (cached per ticker, so a re-run in the same session never re-spends); the sector
  // scorecard and the recent-alerts read are free. A step that doesn't land in time degrades to an
  // honest "couldn't read just now" state — never a spinner the reader is left staring at.
  try {
    const live = await import('../data/ai-insights-live.js');
    const cached = aiIdeaData.get(ticker) || null;
    // Open on the AI view + sector scorecard; the "What's changed" alerts read is FREE but can take
    // ~90s on a cold load, so it must not hold the page shut. It fills in after open (fillAutoFree),
    // leaving `live: null` here, which renders the "Reading recent alerts…" state until it lands.
    const [prof, ideaRes] = await Promise.all([
      withTimeout(live.sectorProfileFor(ticker), 12000, null),
      cached ? Promise.resolve(cached)
        : // The report thinks before it writes, which takes minutes; the run is in the background and
          // announces itself, so it is given the time. It uses what the desk has already read.
          withTimeout(live.writeIdea({ ticker, name, isCurrent: () => true, startReading: false }), 8 * 60_000, { status: 'error' }),
    ]);
    if (ideaRes?.status === 'ok' && !cached) aiIdeaData.set(ticker, ideaRes);
    rec.built = {
      aiStatus: ideaRes?.status || 'error',
      idea: ideaRes?.status === 'ok' ? parseIdea(ideaRes.text) : null,
      rawText: ideaRes?.status === 'ok' ? ideaRes.text : null,
      live: null,
      sectorProfile: prof,
    };
    if (!rec.sector && prof?.groupLabel) rec.sector = prof.groupLabel;
  } catch {
    rec.built = { aiStatus: 'error', idea: null, rawText: null, live: { status: 'cold', data: null }, sectorProfile: null };
  }

  if (rec.timer) clearTimeout(rec.timer);
  rec.step = RUN_STEPS.length;
  rec.done = true;
  emitRuns();
  persistRun(rec);   // keep this completed run on the device so it survives a reload (and never re-spends)
  try {
    pushNote({ key: `ai-run:${ticker}`, kind: 'research',
      title: `One-pager ready — ${name}`, detail: 'Your AI Insights one-pager is ready to open.' });
  } catch { /* notifications are optional */ }
}

// Watchlist follows the list chosen on the header's Watchlist menu (Bookmarked or Previously owned).
const RUN_SCOPES = [['portfolio', 'Current portfolio'], ['watchlist', 'Watchlist'], ['universe', 'Universe'], ['recommended', 'Recommended']];

// The companies the Run picker offers, for one scope. Portfolio = the family's holdings; Watchlist =
// the shared watchlist; Universe = the wider screener universe. Sector is filled from the researched
// map, then the matching holding/universe row, so every row shows one. De-duped by ticker, by name.
function runScopeCompanies(scope) {
  const sectorOf = new Map();
  for (const g of RESEARCHED_SECTORS) for (const t of g.tickers) sectorOf.set(t, g.sector);
  const uni = ctxRef?.data?.universe || [];
  const uniMap = new Map(uni.map((u) => [u.ticker, u]));
  const holdMap = new Map((coverage.holdings() || []).map((h) => [h.ticker, h]));
  const sec = (t, fallback) => sectorOf.get(t) || fallback || '';
  // Recommended: the transparent stock-ideas screen (data/stock-ideas.js) — every universe company
  // that clears at least one of the four themes, strongest first (most themes cleared). This is the
  // old AI Recommendations tab, now folded into the Run picker so a reader runs the 5-min read on any
  // recommendation from one place. It carries its own best-first order, so it is NOT name-sorted.
  if (scope === 'recommended') {
    const ideas = stockIdeas(fundamentals.all(), (sym) => { try { return coverage.has(sym); } catch { return false; } });
    const seen = new Set();
    return ideas.filter((i) => i.symbol && !seen.has(i.symbol) && seen.add(i.symbol)).map((i) => ({
      ticker: i.symbol, name: i.name, sector: i.sector || sec(i.symbol, ''),
      recScore: i.score, recThemes: i.themes, recLead: i.lead, recHeld: i.held,
    }));
  }
  let rows = [];
  if (scope === 'watchlist') {
    rows = (watchScopeCompanies() || []).filter((w) => w.ticker).map((w) => ({
      ticker: w.ticker,
      name: w.name || holdMap.get(w.ticker)?.name || uniMap.get(w.ticker)?.name || w.ticker,
      sector: sec(w.ticker, holdMap.get(w.ticker)?.sector || uniMap.get(w.ticker)?.sector),
    }));
  } else if (scope === 'universe') {
    rows = uni.map((u) => ({ ticker: u.ticker, name: u.name || u.ticker, sector: sec(u.ticker, u.sector) }));
  } else {
    rows = (coverage.holdings() || []).map((h) => ({ ticker: h.ticker, name: h.name, sector: sec(h.ticker, h.sector) }));
  }
  const seen = new Set();
  return rows.filter((r) => r.ticker && !seen.has(r.ticker) && seen.add(r.ticker))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

// The recommendation signal on a picker row: ★ themes-cleared, the theme names, and whether the
// family already holds it. The themes are the transparent screen's own words, never a score of ours.
function recMarkup(c) {
  if (c.recScore == null) return '';
  const labels = (c.recThemes || []).map((id) => themeById(id)?.label).filter(Boolean);
  const tag = c.recHeld ? '<span class="gi-rp-held">Held</span>' : '<span class="gi-rp-new">New idea</span>';
  return `<span class="gi-rp-rec" title="Clears ${c.recScore} of 4 transparent themes — ${esc(labels.join(', '))}">★ ${c.recScore}/4 · ${esc(labels.join(' · '))} ${tag}</span>`;
}

function pickerRowsHtml(scope) {
  const list = runScopeCompanies(scope);
  if (!list.length) {
    const msg = scope === 'watchlist' ? isPreviousScope(scope) ? 'No previously owned company carries an NSE symbol yet.' : 'No companies on the watchlist yet — star some from any table.'
      : scope === 'universe' ? 'The universe list is still loading — try again in a moment.'
        : scope === 'recommended' ? 'The recommendation screen is still loading its fundamentals — try again in a moment.'
          : 'No holdings found.';
    return `<div class="gi-rp-empty">${msg}</div>`;
  }
  return list.map((c) => {
    const av = avatar(c.name);
    const st = isRunning(c.ticker) ? '<span class="gi-rp-st run">Running…</span>'
      : isRun(c.ticker) ? '<span class="gi-rp-st done">Ready ↗</span>'
        : '<span class="gi-rp-st go">Run ▶</span>';
    const rec = recMarkup(c);
    const themesHay = (c.recThemes || []).map((id) => themeById(id)?.label || '').join(' ');
    return `<button type="button" class="gi-rp-row" data-run="${esc(c.ticker)}" data-name="${esc(c.name)}" data-sector="${esc(c.sector)}" data-themes="${esc(themesHay)}">
      <span class="gi-av sm" style="background:${av.bg}">${av.ini}</span>
      <span class="gi-rp-meta"><span class="gi-rp-name">${esc(c.name)}</span><small>${esc(c.ticker)}${c.sector ? ` · ${esc(c.sector)}` : ''}</small>${rec}</span>
      ${st}
    </button>`;
  }).join('');
}

function openRunPicker() {
  const scopeTabs = RUN_SCOPES.map(([s, label]) =>
    `<button type="button" data-scope="${s}" class="${s === runScope ? 'on' : ''}">${label} <b>${runScopeCompanies(s).length}</b></button>`).join('');
  openModal(`<div class="gi-picker">
    <div class="gi-picker-h"><h3>Run a company</h3><p>Pick a company to build its one-pager — from your portfolio, your watchlist, the wider universe, or <b>Recommended</b> (the transparent themes screen). Running a recommendation builds its 5-minute read. It runs in the background while you keep working.</p></div>
    <div class="gi-rp-scope" data-run-scope>${scopeTabs}</div>
    <input type="search" class="gi-picker-search" placeholder="Search companies…" data-run-search aria-label="Search companies">
    <div class="gi-picker-list" data-run-list>${pickerRowsHtml(runScope)}</div>
  </div>`, { size: 'default' });
  const root = document.getElementById('modal-content');
  const search = root?.querySelector('[data-run-search]');
  const listEl = root?.querySelector('[data-run-list]');
  const applyFilter = () => {
    const q = (search?.value || '').trim().toLowerCase();
    for (const row of listEl.querySelectorAll('.gi-rp-row')) {
      const hay = `${row.dataset.name} ${row.dataset.run} ${row.dataset.sector} ${row.dataset.themes || ''}`.toLowerCase();
      row.style.display = hay.includes(q) ? '' : 'none';
    }
  };
  root?.querySelector('[data-run-scope]')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-scope]');
    if (!btn || btn.dataset.scope === runScope) return;
    runScope = btn.dataset.scope;
    for (const b of root.querySelectorAll('[data-run-scope] [data-scope]')) b.classList.toggle('on', b.dataset.scope === runScope);
    listEl.innerHTML = pickerRowsHtml(runScope);
    applyFilter();
  });
  search?.addEventListener('input', applyFilter);
  listEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-run]');
    if (!btn) return;
    const t = btn.dataset.run;
    if (isRun(t) && !isRunning(t)) openCompany(t);
    else startRun(t, btn.dataset.name, btn.dataset.sector);
  });
  // Recommended needs the Screener fundamentals; load them (idempotent) and, when they land, refresh
  // the scope-tab counts and the list so the picker fills in rather than showing "still loading".
  fundamentals.load().then(() => {
    if (document.getElementById('modal-content') !== root) return;   // picker closed or replaced
    for (const b of root.querySelectorAll('[data-run-scope] [data-scope]')) {
      const n = b.querySelector('b'); if (n) n.textContent = runScopeCompanies(b.dataset.scope).length;
    }
    if (runScope === 'recommended' && listEl) { listEl.innerHTML = pickerRowsHtml('recommended'); applyFilter(); }
  }).catch(() => {});
  setTimeout(() => search?.focus(), 40);
}

// A small "exposed to <theme>" line for a company's one-pager, when it is mapped to a reviewed theme.
function themeChipHtml(ticker) {
  const themes = themesForCompany(ticker);
  if (!themes.length) return '';
  const names = themes.map((t) => esc(t.short || t.label)).join(', ');
  return `<div class="gi-theme-chip">💡 Exposed to <b>${names}</b> — ${esc(themes[0].role)}</div>`;
}

function openRunProgress(ticker) {
  ensureStyles();
  const rec = runs.get(ticker);
  if (!rec) return;
  openModal(runProgressHtml(rec), { size: 'default', onClose: () => { offProg?.(); offProg = null; } });
  offProg?.();
  offProg = onRunChange(() => paintRunProgress(ticker));
  paintRunProgress(ticker);
}

function runProgressHtml(rec) {
  const av = avatar(rec.name);
  return `<div class="gi-run" data-run-progress="${esc(rec.ticker)}">
    <div class="gi-run-hero">
      <span class="gi-av lg" style="background:${av.bg}">${av.ini}</span>
      <div><div class="gi-run-name">${esc(rec.name)}</div><div class="gi-run-sub">${esc(rec.ticker)}${rec.sector ? ` · ${esc(rec.sector)}` : ''}</div></div>
    </div>
    <div class="gi-run-barwrap"><div class="gi-run-bar" data-run-bar style="width:0%"></div></div>
    <div class="gi-run-steps" data-run-steps></div>
    <div class="gi-run-foot" data-run-foot>Building your one-pager — you can switch tabs and keep working. We'll tell you the moment it's ready.</div>
  </div>`;
}

function paintRunProgress(ticker) {
  const rec = runs.get(ticker);
  const host = document.querySelector(`[data-run-progress="${cssEsc(ticker)}"]`);
  if (!rec || !host) return;
  const bar = host.querySelector('[data-run-bar]');
  const steps = host.querySelector('[data-run-steps]');
  const foot = host.querySelector('[data-run-foot]');
  const pct = Math.round((Math.min(rec.step, RUN_STEPS.length) / RUN_STEPS.length) * 100);
  if (bar) bar.style.width = `${rec.done ? 100 : pct}%`;
  if (steps) steps.innerHTML = RUN_STEPS.map((s, i) => {
    const state = rec.done || i < rec.step ? 'done' : i === rec.step ? 'active' : 'wait';
    const mark = state === 'done' ? '✓' : state === 'active' ? '<span class="gi-spin"></span>' : '';
    return `<div class="gi-run-step ${state}"><span class="gi-run-dot">${mark}</span>${esc(s)}</div>`;
  }).join('');
  if (rec.done && !rec.opened) {
    rec.opened = true;
    if (foot) foot.textContent = 'Ready — opening your one-pager…';
    offProg?.(); offProg = null;
    setTimeout(() => {
      const still = document.getElementById('modal-content');
      if (still && still.querySelector(`[data-run-progress="${cssEsc(ticker)}"]`)) openCompany(ticker);
    }, 800);
  }
}

function paintRunChips(ctx) {
  const host = ctx.root.querySelector('[data-gi-runs]');
  if (!host) return;
  host.innerHTML = activeRuns().map((r) => {
    const pct = Math.round((r.step / RUN_STEPS.length) * 100);
    return `<button type="button" class="gi-runchip" data-run-open="${esc(r.ticker)}"><span class="gi-spin"></span> Running ${esc(r.name)}… <b>${pct}%</b></button>`;
  }).join('');
}

function firstCutHtml(ticker) {
  const rec = runs.get(ticker) || {};
  const held = (coverage.holdings() || []).find((h) => h.ticker === ticker);
  const name = held?.name || rec.name || ticker;
  const sector = rec.sector || '';
  const m = market(ticker);
  const price = m.cmp != null ? `${rupee(m.cmp)}${m.chg == null ? '' : ` · ${signed(m.chg)} today`}` : '—';
  return `<div class="gi-pager">
    <div class="gi-hero">
      <div class="gi-kick"><span class="gi-dot"></span> Glow AI Insights <span class="thin">The 5-minute stock read</span></div>
      <div class="gi-co2"><h1>${esc(name)}</h1><span class="gi-tk">${esc(ticker)} · NSE</span></div>
      <div class="gi-lead">First cut ready. The full read — what we like, what we don't, the verdict and the numbers — is being written from ${esc(name)}'s own data and its sector KPIs, and will land here shortly.</div>
    </div>
    <div class="gi-facts"><span>Sector <b>${esc(sector)}</b></span><span class="live">CMP ${esc(price)} · live</span></div>
    <div class="in">
      <h2 class="gi-sh">What happens next</h2>
      <p class="gi-prose">We read ${esc(name)}'s latest results and earnings calls, score its business quality and value against its sector's key numbers, and write the one-pager the same way as the live examples. You'll get a notification the moment the full write-up is ready.</p>
    </div>
  </div>`;
}

/* ---------------- render ---------------- */
export function render(ctx) {
  destroy();
  ctxRef = ctx;
  ensureStyles();
  hydrateRuns();

  const rows = tableRows();

  ctx.root.innerHTML = `
    <div class="gi-tab">
      <div class="gi-head">
        <h2>AI Insights</h2>
        <div class="gi-head-actions">
          <button class="gi-run-btn" type="button" data-gi-run>▶ Run a company</button>
        </div>
      </div>
      <div class="gi-runchips" data-gi-runs></div>
      <div class="gi-card">
        <table class="gi-table">
          <thead><tr>
            <th class="c-co">Company</th>
            <th class="c-px num hide-sm">Price</th>
            <th class="c-tk">Key takeaways</th>
            <th class="c-sc hide-sm">Scores</th>
            <th class="c-mo"></th>
          </tr></thead>
          <tbody data-gi-body>${rows.map(rowHtml).join('')}</tbody>
        </table>
      </div>
    </div>`;

  const body = ctx.root.querySelector('[data-gi-body]');
  const openFromEvent = (e) => {
    const row = e.target.closest('[data-open]');
    if (!row) return;
    e.preventDefault();
    openCompany(row.dataset.open);
  };
  body.addEventListener('click', openFromEvent);
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') openFromEvent(e); });

  ctx.root.querySelector('[data-gi-run]').addEventListener('click', openRunPicker);
  ctx.root.querySelector('[data-gi-runs]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-run-open]');
    if (b) openRunProgress(b.dataset.runOpen);
  });
  const repaintRuns = () => {
    if (ctxRef !== ctx) return;
    const b = ctx.root.querySelector('[data-gi-body]');
    if (b) b.innerHTML = tableRows().map(rowHtml).join('');
    paintRunChips(ctx);
  };
  offRuns = onRunChange(repaintRuns);
  paintRunChips(ctx);

  // Start the recent-alerts read NOW, in the background, so the "What's changed" box on a one-pager
  // is warm (often instant) by the time the reader opens one — the first read is a full collection
  // and is slow cold, and it used to run only when a page was opened, so it looked stuck on "reading".
  import('../data/ai-insights-live.js').then((l) => l.prewarm?.('portfolio')).catch(() => {});
  // Load the Screener fundamentals once so the "What it's worth" + "The fundamentals" sections are
  // ready (synchronous byTicker) by the time a one-pager opens. A missing file is not an error.
  fundamentals.load().then(() => { if (ctxRef === ctx) { const b = ctx.root.querySelector('[data-gi-body]'); if (b) b.innerHTML = tableRows().map(rowHtml).join(''); } }).catch(() => {});
  // Warm the broker-reports feed so the "What the Street says" block (and the PDF) is ready when a
  // one-pager opens. A missing or failed file is not an error — the block shows its own honest state.
  brokerReports.load().then(() => brokerReports.loadOlder()).catch(() => {});
  // Bring in the desk's shared runs (colleagues' runs on other laptops), then repaint the list. A
  // static origin or an outage changes nothing.
  hydrateSharedRuns(ctx);

  // The technicals capture may still be loading at mount; repaint prices once it lands.
  if (!technicals.isLoaded?.()) {
    technicals.load?.().then(() => {
      if (ctxRef === ctx) {
        const body = ctx.root.querySelector('[data-gi-body]');
        if (body) body.innerHTML = tableRows().map(rowHtml).join('');
      }
    }).catch(() => {});
  }
  offTech = technicals.onChange?.(() => {
    if (ctxRef !== ctx) return;
    const body = ctx.root.querySelector('[data-gi-body]');
    if (body) body.innerHTML = tableRows().map(rowHtml).join('');
  }) || null;
}

function rowHtml(r) {
  const m = market(r.ticker);
  const price = rupee(m.cmp);
  const chgCls = m.chg == null ? 'gi-flat' : m.chg > 0 ? 'gi-up' : m.chg < 0 ? 'gi-dn' : 'gi-flat';
  const priceCell = price
    ? `${price}<small class="${chgCls}">${m.chg == null ? '' : signed(m.chg)}</small>`
    : '<span class="gi-flat">—</span>';

  const av = avatar(r.name);

  let view, scores, chev;
  if (r.insight) {
    const d = r.insight;
    const cls = d.verdict.toLowerCase();
    const keys = (d.takeaways || []).slice(0, 3).map((k) => `<li>${esc(k)}</li>`).join('');
    view = `<span class="gi-pill ${cls}">${esc(d.verdict)}</span>`
      + (keys ? `<ul class="gi-keys">${keys}</ul>` : `<span class="gi-take">${esc(d.verdictSub)}</span>`);
    scores = meters(d.quality, d.price);
    chev = '<span class="gi-chev">More →</span>';
  } else if (r.running) {
    view = '<span class="gi-pill firstcut"><span class="gi-spin"></span> Writing…</span><span class="gi-take">Building the one-pager — tap to watch</span>';
    scores = '<span class="gi-flat" style="font-size:.78rem">—</span>';
    chev = '<span class="gi-chev">View →</span>';
  } else if (r.firstCut) {
    view = '<span class="gi-pill done2">Ready</span><span class="gi-take">AI one-pager built — tap to open</span>';
    scores = '<span class="gi-flat" style="font-size:.78rem">—</span>';
    chev = '<span class="gi-chev">Open →</span>';
  } else {
    view = '<span class="gi-pill soon">Researching</span><span class="gi-take">Sector rulebook ready — one-pager rolling out</span>';
    scores = '<span class="gi-flat" style="font-size:.78rem">—</span>';
    chev = '<span class="gi-chev ghost">More →</span>';
  }

  return `<tr class="gi-row" data-open="${esc(r.ticker)}" role="button" tabindex="0" aria-label="Open ${esc(r.name)} one-pager">
    <td><div class="gi-cco"><span class="gi-av" style="background:${av.bg}">${av.ini}</span><span class="gi-cometa"><span class="gi-co">${esc(r.name)}</span><small>${esc(r.ticker)} · ${esc(r.sector)}</small></span></div></td>
    <td class="gi-cmp hide-sm">${priceCell}</td>
    <td>${view}</td>
    <td class="hide-sm">${scores}</td>
    <td><div class="gi-mo">${chev}</div></td>
  </tr>`;
}

/* ---------------- the one-pager ---------------- */
// Exported so the unified Framework tab (tabs/funnel.js) can open the full "5-minute" one-pager for a
// company that has one. The pager carries its own <style> inline, so it is styled without this tab
// having mounted. A company with no authored insight and no completed run falls to the coming-soon card.
export function openCompany(ticker, opts = {}) {
  ensureStyles();   // the one-pager is opened from the Framework/Screener drill too, where this tab never mounted — without its stylesheet the whole card renders as flat, unstyled text.
  pagerBack = typeof opts?.onBack === 'function' ? opts.onBack : null;
  if (isRunning(ticker)) return openRunProgress(ticker);
  const d = getInsight(ticker);
  if (d) {
    const mroot = document.getElementById('modal-content') || document;
    openModal(pagerHtml(d), { size: 'magazine' });
    wirePdf(d); wireDecide(mroot, d); wireBq(mroot, d); fillLive(d); fillBrokers(d); wirePeers(d); fillPeerNews(d);
    // The business-quality score breakdown, the decision matrix and the (reverse) DCF / buy-price are
    // rendered SYNCHRONOUSLY from the Screener fundamentals feed. Opened from the Framework/Screener drill,
    // that feed may not be loaded yet — so those sections render empty and never return. Load it and
    // re-paint when it lands (this is the "how do we score business quality / why is it hidden?" fix).
    if (!fundamentals.isLoaded()) fundamentals.load().then(() => {
      const host = document.getElementById('modal-content');
      if (host?.querySelector('.gi-pager')?.dataset.ticker === d.ticker) {
        host.innerHTML = pagerHtml(d); wirePdf(d); wireDecide(host, d); wireBq(host, d); fillLive(d); fillBrokers(d); wirePeers(d); fillPeerNews(d);
      }
    }).catch(() => {});
    return;
  }
  if (runs.get(ticker)?.done) return openAuto(ticker);
  return openModal(comingHtml(ticker), { size: 'default' });
}

// Wire the one-pager's header buttons: Download PDF, and Refresh report (re-pull the live read and
// re-paint with the latest price and alerts). Called on first open and after every re-render.
function wirePdf(d) {
  const host = document.getElementById('modal-content');
  host?.querySelector('[data-gi-back]')?.addEventListener('click', () => { const cb = pagerBack; if (cb) cb(); });
  host?.querySelector('[data-pdf]')?.addEventListener('click', () => downloadPdf(d));
  host?.querySelector('[data-refresh]')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '↻ Refreshing…';
    refreshAuthored(d);
  });
}

// Refresh an authored one-pager: the written verdict / case / financials are Glow's own research and
// stand, so what updates is the live layer — the latest price and the "What's changed" alerts. Force
// a fresh alert read (drop the memo), re-paint to the reading state, then fill it in.
async function refreshAuthored(d) {
  try { const live = await import('../data/ai-insights-live.js'); live.invalidateReports?.(); } catch { /* fall through */ }
  liveData.delete(d.ticker);
  const host = document.getElementById('modal-content');
  if (host?.querySelector('.gi-pager')?.dataset.ticker === d.ticker) { host.innerHTML = pagerHtml(d); wirePdf(d); wireDecide(host, d); wireBq(host, d); }
  fillLive(d);
  fillBrokers(d);
  wirePeers(d);
  fillPeerNews(d);
}
function downloadPdf(d) {
  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(d.name)} — Glow AI Insights</title>
<style>${CSS}
  *{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}
  html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  .gi-pager{max-height:none;overflow:visible;}
  .gi-pdf,.gi-refresh,.gi-peer-add,.gi-peer-rm,#gi-peer-news{display:none;}
  .gi-hero,.gi-col.like,.gi-col.dislike,.gi-colhd{break-inside:avoid;}
  @page{margin:11mm;}
</style></head><body>${pagerHtml(d)}</body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { try { win.print(); } catch { /* reader can print manually */ } }, 400);
}

function pagerHtml(d) {
  const like = d.like.map((p, i) => ptHtml(p, i)).join('');
  const dislike = d.dislike.map((p, i) => ptHtml(p, i)).join('');
  const fcols = d.financials.cols.map((c) => `<th>${esc(c)}</th>`).join('');
  const frows = d.financials.rows.map((row) => `<tr><td>${esc(row.k)}</td>${row.v
    .map((v, i) => `<td class="${row.pos && row.pos[i] ? 'pos' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('');
  const vcls = d.verdict.toLowerCase();
  const live = liveData.get(d.ticker);
  const qd = live?.data?.qualityDelta || 0;
  const qAdj = Math.max(0, Math.min(100, d.quality + qd));
  const qChip = qd ? ` <span class="gi-livedelta ${qd > 0 ? 'up' : 'down'}" title="Auto-adjusted from recent AI Alerts; the written score is ${d.quality}.">${qd > 0 ? '▲ +' : '▼ '}${qd} live</span>` : '';

  return `<div class="gi-pager" data-ticker="${esc(d.ticker)}">
    <div class="gi-hero">
      <div class="gi-kick">${pagerBack ? '<button class="gi-back" type="button" data-gi-back>← Back</button>' : ''}<span class="gi-dot"></span> Glow AI Insights <span class="thin">The 5-minute stock read</span>
        <button class="gi-refresh" type="button" data-refresh="${esc(d.ticker)}">↻ Refresh report</button>
        <button class="gi-pdf" type="button" data-pdf>⬇ Download PDF</button></div>
      <div class="gi-co2"><h1>${esc(d.name)}</h1><span class="gi-tk">${esc(d.ticker)} · NSE</span></div>
    </div>
    <div class="in">
      ${decideBlockHtml(d)}
      <h2 class="gi-sh" style="margin-top:4px">Our view</h2>
      <div class="gi-verdict">
        <div class="gi-call"><span class="gi-badge ${vcls}">${esc(d.verdict)}</span><small>${esc(d.verdictSub)}</small></div>
        <div class="gi-scorebox">
          <div class="gi-score"><div class="row"><span class="lab">Business quality <span>— how good is the company?</span></span><span class="num">${d.quality} / 100${qChip}</span></div><div class="gi-track"><div class="gi-fill q" style="width:${qAdj}%"></div></div></div>
          <div class="gi-score"><div class="row"><span class="lab">Price / value <span>— cheap or expensive today?</span></span><span class="num">${d.price} / 100</span></div><div class="gi-track"><div class="gi-fill p" style="width:${d.price}%"></div></div></div>
        </div>
        <div class="gi-why">${d.why}<span class="gi-trig">↗ ${d.trigger}</span></div>
      </div>

      ${qualityBreakdownHtml(d)}
      ${kpiTrendHtml(d)}
      ${d.results ? resultsHtml(d) : ''}
      ${themeChipHtml(d.ticker)}
      ${liveSectionHtml(d, live)}
      ${techHtml(d)}

      ${d.intrinsic ? ivHtml(d) : ''}
      ${dcfHtml(d.ticker)}
      ${d.kpis ? kpisHtml(d) : ''}

      ${brokerBlockHtml(d)}
      ${peersBlockHtml(d)}
      ${peerNewsBlockHtml(d)}

      <h2 class="gi-sh">The case — for and against</h2>
      <div class="gi-cols">
        <div class="gi-col like"><div class="gi-colhd"><span class="gi-mk">✓</span> What we like</div><div class="gi-colbody">${like}</div></div>
        <div class="gi-col dislike"><div class="gi-colhd"><span class="gi-mk">✕</span> What we don't like</div><div class="gi-colbody">${dislike}</div></div>
      </div>

      ${d.concalls ? concallHtml(d) : ''}

      ${fundamentals.byTicker(d.ticker) ? fundamentalsHtml(d.ticker) : `
      <h2 class="gi-sh">Financials at a glance</h2>
      <div class="gi-wrapcard">
        <table class="gi-ftable"><thead><tr><th>₹ crore</th>${fcols}</tr></thead><tbody>${frows}</tbody></table>
      </div>`}

      <div class="gi-close"><span class="q"></span><span>${d.close}</span></div>
    </div>
  </div>`;
}

// ---- Decide in 30 seconds: the matrix + the buy-price maths (data/insights-decision.js) --------
// Both are computed deterministically from the Screener fundamentals, with editable assumptions
// remembered on this device. A company we hold no fundamentals for simply shows neither.
const BP_KEY = 'glow:insights:buyprice:v1';
function loadBuyAssumptions() {
  try {
    const r = JSON.parse(localStorage.getItem(BP_KEY) || 'null');
    if (r && typeof r === 'object') {
      return {
        years: Number.isFinite(r.years) && r.years > 0 ? r.years : 3,
        requiredIrr: Number.isFinite(r.requiredIrr) ? r.requiredIrr : 0.20,
        exitMultiple: Number.isFinite(r.exitMultiple) && r.exitMultiple > 0 ? r.exitMultiple : null,
      };
    }
  } catch {}
  return { years: 3, requiredIrr: 0.20, exitMultiple: null };
}
function saveBuyAssumptions(a) { try { localStorage.setItem(BP_KEY, JSON.stringify(a)); } catch {} }

const cellTone = (key, band) => {
  if (band === 'unknown' || band == null) return 'muted';
  if (key === 'valuation') return band === 'under' ? 'good' : band === 'fair' ? 'watch' : 'bad';
  if (band === 'good' || band === 'high') return 'good';
  if (band === 'average' || band === 'medium' || band === 'fair') return 'watch';
  return 'bad';
};

// One compute, two surfaces (the matrix and the buy-price display); the controls are rendered once
// and never re-rendered, so editing them keeps focus and nothing the reader is typing into is removed.
function computeDecide(d, a) {
  const f = fundamentals.byTicker(d.ticker);
  const cmp = market(d.ticker).cmp;
  const model = buyPriceModel(f, { cmp, ...a });
  const pred = earningsPredictability(f).level;
  const valu = model.ok ? valuationStance(cmp, model.buyPrice) : 'unknown';
  const matrix = decisionMatrix({ quality: d.quality, predictability: pred, valuation: valu });
  return { model, matrix };
}

function decideBlockHtml(d) {
  const f = fundamentals.byTicker(d.ticker);
  if (!f) return '';
  const a = loadBuyAssumptions();
  const { model, matrix } = computeDecide(d, a);
  return `<div id="gi-decide">
    <h2 class="gi-sh" style="margin-top:4px">Decide in 30 seconds</h2>
    <div id="gi-mx">${matrixMarkup(matrix)}</div>
    <h2 class="gi-sh">What price makes this a buy</h2>
    <div class="gi-buyprice">
      <div id="gi-bp-display">${buyDisplayMarkup(model, a)}</div>
      ${buyControls(a)}
      ${sectorValuationHtml(d)}
      ${technicalEntryHtml(d)}
      <div class="gi-fnote">Arithmetic on disclosed figures with the assumptions shown — a guide, not a price target or advice.</div>
    </div>
  </div>`;
}

// The right valuation yardstick for the company's sector (P/B for lenders, P/E vs its own median
// otherwise) — A5.7. Static, so it is not re-rendered when the buy-price assumptions change.
function sectorValuationHtml(d) {
  const f = fundamentals.byTicker(d.ticker);
  if (!f) return '';
  const sv = sectorValuation(f, f.sector || d.ourSector || d.sector || '');
  if (!sv) return '';
  const toneDot = sv.tone === 'good' ? '▲' : sv.tone === 'bad' ? '▼' : '•';
  const right = sv.metric === 'P/B'
    ? `— ${esc(sv.why)}`
    : sv.median != null
      ? `vs its ${sv.median}× median — <b class="gi-sv-${esc(sv.tone)}">${esc(sv.stance)}</b>`
      : `(no median history to compare)`;
  return `<div class="gi-sv"><span class="gi-sv-k">On the right yardstick for ${esc(d.ourSector || f.sector || 'this sector')}</span>
    <span class="gi-sv-v">${esc(sv.metric)} <b>${sv.value}×</b> ${right}</span></div>`;
}

// A5.6 — the client's SECOND path to a buy price: technical TIMING, beside the valuation buy price
// above ("two ways. One is AI driven … is it possible to embed some technical indicators?"). Static —
// it reads the end-of-day capture, not the buy-price assumptions — so it stays out of the recompute path.
function technicalEntryHtml(d) {
  let r = null; try { r = technicals.rowFor(d.ticker); } catch {}
  const e = technicalEntry(r);
  if (!e) return '';
  const rupeeN = (n) => (Number.isFinite(n) ? rupee(Math.round(n)) : '—');
  const supportTxt = e.supports.length
    ? `pullback supports ${e.supports.slice(0, 2).map((s) => `${esc(s.label)} ${rupeeN(s.price)}`).join(' · ')}`
    : 'trading below its moving averages';
  const rsiTxt = e.rsi != null ? `RSI ${e.rsi.toFixed(0)}${e.rsiState && e.rsiState !== 'neutral' ? ` (${esc(e.rsiState)})` : ''}` : '';
  const volTxt = e.volState ? `volume ${esc(e.volState)}` : '';
  const facts = [supportTxt, rsiTxt, volTxt].filter(Boolean).join(' · ');
  return `<div class="gi-tentry gi-tentry-${esc(e.tone || 'neutral')}">
    <div class="gi-tentry-head"><span class="gi-tentry-k">The other way in — technical timing</span><b class="gi-tentry-vd">${esc(e.verdict)}</b></div>
    <div class="gi-tentry-facts">${facts}</div>
  </div>`;
}

function matrixMarkup(m) {
  const cells = m.cells.map((c) => {
    const tone = cellTone(c.key, c.band);
    return `<div class="gi-mx-cell ${tone}">
      <span class="gi-mx-k">${esc(c.label)}</span>
      <b class="gi-mx-b">${esc(BAND_LABEL[c.band] || '—')}</b>
      <span class="gi-mx-dot">${c.green ? '●' : '○'}</span>
    </div>`;
  }).join('');
  return `<div class="gi-matrix ${esc(m.tone)}">
    <div class="gi-mx-cells">${cells}</div>
    <div class="gi-mx-verdict">
      <span class="gi-mx-vd ${esc(m.tone)}">${esc(m.verdict)}</span>
      <span class="gi-mx-reason">${esc(m.reason)}</span>
    </div>
  </div>`;
}

function buyControls(a) {
  const irrPct = Math.round(a.requiredIrr * 100);
  return `<div class="gi-bp-ctl">
    <label>Hold<input type="number" inputmode="numeric" min="1" max="10" data-bp-years value="${a.years}"><span>yrs</span></label>
    <label>Target return<input type="number" inputmode="numeric" min="1" max="60" data-bp-irr value="${irrPct}"><span>%/yr</span></label>
    <label>Exit multiple<input type="number" inputmode="decimal" min="1" data-bp-mult value="${a.exitMultiple ?? ''}" placeholder="auto"><span>×</span></label>
  </div>`;
}

function buyDisplayMarkup(model, a) {
  const irrPct = Math.round(a.requiredIrr * 100);
  if (!model.ok) return `<div class="gi-bp-none">Can't compute a buy price — ${esc(model.reason)}.</div>`;
  const projEps = rupee(round2(model.projEps));
  const exit = rupee(Math.round(model.exitPrice));
  const buy = rupee(Math.round(model.buyPrice));
  const now = model.price != null ? rupee(Math.round(model.price)) : '—';
  const impl = model.impliedIrrAtCmp != null ? Math.round(model.impliedIrrAtCmp * 100) : null;
  const above = model.cmpVsBuy != null ? Math.round(model.cmpVsBuy * 100) : null;
  const tone = model.price == null ? 'watch' : model.price <= model.buyPrice ? 'good' : 'bad';
  const read = model.price == null
    ? `Buy below <b>${buy}</b> to earn about ${irrPct}%/yr over ${model.years} years.`
    : model.price <= model.buyPrice
      ? `At <b>${now}</b> it's already at or below the buy price — on these assumptions it clears your ${irrPct}%/yr bar.`
      : `At <b>${now}</b> you'd earn about <b>${impl}%/yr</b> to the exit — below your ${irrPct}% target. The price that clears it is <b>${buy}</b>${above != null ? `, about ${above}% under today` : ''}.`;
  return `<div class="gi-bp-chain">
      <div class="gi-bp-step"><span>Projected EPS (${model.years}y)</span><b>${projEps}</b><small>from ~${Math.round(model.g * 100)}%/yr growth</small></div>
      <span class="gi-bp-op">×</span>
      <div class="gi-bp-step"><span>Exit multiple</span><b>${round1(model.mult)}×</b><small>${esc(model.multSource)}</small></div>
      <span class="gi-bp-op">=</span>
      <div class="gi-bp-step"><span>Exit price</span><b>${exit}</b><small>in ${model.years} years</small></div>
      <span class="gi-bp-op">→</span>
      <div class="gi-bp-step hl"><span>Buy below</span><b>${buy}</b><small>for ${irrPct}%/yr</small></div>
    </div>
    <div class="gi-iv-read ${tone}">${read}</div>`;
}

const round2 = (n) => Math.round(n * 100) / 100;
const round1 = (n) => Math.round(n * 10) / 10;

// ---- Business-quality breakdown (the client's 5 params, 0–2, tweakable weights → 0–10) ----------
const BQW_KEY = 'glow:insights:bq-weights:v1';
function loadBqWeights() {
  try {
    const r = JSON.parse(localStorage.getItem(BQW_KEY) || 'null');
    if (r && typeof r === 'object') { const o = {}; for (const k of BQ_PARAMS) o[k] = clampWeight(r[k]); return o; }
  } catch {}
  return {};
}
function saveBqWeights(w) { try { localStorage.setItem(BQW_KEY, JSON.stringify(w)); } catch {} }

function qualityBreakdownHtml(d) {
  const f = fundamentals.byTicker(d.ticker);
  if (!f) return '';
  const w = loadBqWeights();
  const b = businessQualityBreakdown(f, w);
  if (!b.scored) return '';
  const dots = (s) => s == null ? '<span class="gi-bq-na">—</span>' : `<span class="gi-bq-dot ${s >= 1 ? 'on' : ''}"></span><span class="gi-bq-dot ${s >= 2 ? 'on' : ''}"></span>`;
  const rows = b.params.map((p) => `<div class="gi-bq-row">
    <span class="gi-bq-label">${esc(p.label)}</span>
    <span class="gi-bq-dots" title="${p.score == null ? 'no data' : p.score + ' of 2'}">${dots(p.score)}</span>
    <span class="gi-bq-note">${esc(p.note)}</span>
    <label class="gi-bq-w" title="Weight for ${esc(p.label)}">×<input type="number" inputmode="numeric" min="0" max="3" data-bq-w="${p.key}" value="${p.weight}"></label>
  </div>`).join('');
  return `<h2 class="gi-sh">Business quality — the breakdown</h2>
    <div id="gi-bq" class="gi-bq">
      <div class="gi-bq-rows">${rows}</div>
      <div class="gi-bq-total"><span>Quality score</span><b id="gi-bq-total">${b.total == null ? '—' : b.total.toFixed(1)}</b><span>/ 10</span><em>computed from the fundamentals · weights editable</em></div>
    </div>`;
}

function recomputeBq(root, d) {
  const f = fundamentals.byTicker(d.ticker);
  if (!f) return;
  const b = businessQualityBreakdown(f, loadBqWeights());
  const el = root.querySelector('#gi-bq-total');
  if (el) el.textContent = b.total == null ? '—' : b.total.toFixed(1);
}

function wireBq(root, d) {
  const host = root.querySelector('#gi-bq');
  if (!host) return;
  host.querySelectorAll('[data-bq-w]').forEach((inp) => inp.addEventListener('change', () => {
    const w = loadBqWeights();
    w[inp.dataset.bqW] = clampWeight(inp.value);
    saveBqWeights(w);
    recomputeBq(root, d);
  }));
}

// Multi-year KPI trend (A5.8, historical part): revenue, net profit and operating-margin sparklines
// with the 3/5/10-year CAGRs the feed carries. Deterministic from the annual series; no model call.
function sparkSvg(series, tone) {
  const pts = sparkPoints(series);
  if (pts.length < 2) return '';
  const W = 120, H = 30, P = 2;
  const line = pts.map((p) => `${(P + p.x * (W - 2 * P)).toFixed(1)},${(H - P - p.y * (H - 2 * P)).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return `<svg class="gi-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${line}" fill="none" stroke="${tone === 'good' ? '#059669' : tone === 'bad' ? '#e11d48' : '#6366f1'}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${(P + last.x * (W - 2 * P)).toFixed(1)}" cy="${(H - P - last.y * (H - 2 * P)).toFixed(1)}" r="2" fill="${tone === 'good' ? '#059669' : tone === 'bad' ? '#e11d48' : '#6366f1'}"/>
  </svg>`;
}
function cagrChips(cagr) {
  const chip = (lab, v) => (v == null ? '' : `<span class="gi-cagr ${v >= 0 ? 'up' : 'down'}">${esc(lab)} ${v >= 0 ? '+' : ''}${v}%</span>`);
  return `${chip('3Y', cagr.y3)}${chip('5Y', cagr.y5)}${chip('10Y', cagr.y10)}`;
}
function trendRow(label, series, rightHtml) {
  const up = series[series.length - 1] >= series[0];
  return `<div class="gi-traj-card">
    <div class="gi-trend-head"><span class="gi-trend-lab">${esc(label)}</span><span class="gi-trend-cagr">${rightHtml}</span></div>
    ${sparkSvg(series, up ? 'good' : 'bad')}
  </div>`;
}
function kpiTrendHtml(d) {
  const f = fundamentals.byTicker(d.ticker);
  if (!f) return '';
  const t = kpiTrends(f);
  if (!t.revenue && !t.profit && !t.margin) return '';
  const rows = [];
  if (t.revenue) rows.push(trendRow('Revenue', t.revenue.series, cagrChips(t.revenue.cagr)));
  if (t.profit) rows.push(trendRow('Net profit', t.profit.series, cagrChips(t.profit.cagr)));
  if (t.margin) rows.push(trendRow('Operating margin', t.margin.series, `<span class="gi-cagr">${t.margin.latest}% now</span>`));
  const span = t.years.length ? `${esc(t.years[0])} → ${esc(t.years[t.years.length - 1])}` : 'recent years';
  return `<h2 class="gi-sh">The trajectory <span class="gi-ai-tag">${span}</span></h2>
    <div class="gi-trends">${rows.join('')}</div>
    <div class="gi-fnote">Annual figures from Screener; CAGRs are the feed's own. The trend, not a forecast.</div>`;
}

// The technicals in their own section (the desk asked for them out of the "like / don't like" case).
function techHtml(d) {
  let r = null;
  try { r = technicals.rowFor(d.ticker); } catch {}
  if (!r) return '';
  const pct = (n) => (Number.isFinite(n) ? (n > 0 ? '+' : '') + n.toFixed(1) + '%' : '—');
  const num = (n, dp = 0) => (Number.isFinite(n) ? n.toFixed(dp) : '—');
  const chip = (label, value, tone) => `<div class="gi-tech-chip ${tone || ''}"><span>${esc(label)}</span><b>${esc(value)}</b></div>`;
  const rsiTone = Number.isFinite(r.rsi14) ? (r.rsi14 >= 70 ? 'bad' : r.rsi14 >= 55 ? 'good' : r.rsi14 <= 30 ? 'good' : '') : '';
  const trendTone = r.above_200dma ? 'good' : 'bad';
  const rsTone = Number.isFinite(r.relative_strength_6m) ? (r.relative_strength_6m > 0 ? 'good' : 'bad') : '';
  return `<h2 class="gi-sh">How it looks technically</h2>
    <div class="gi-tech">
      ${chip('Trend', r.above_200dma ? 'Above 200-DMA' : 'Below 200-DMA', trendTone)}
      ${chip('RSI (14)', num(r.rsi14, 1), rsiTone)}
      ${chip('ADX (14)', num(r.adx14, 1), Number.isFinite(r.adx14) && r.adx14 >= 25 ? 'good' : '')}
      ${chip('6-month return', pct(r.return_6m), Number.isFinite(r.return_6m) && r.return_6m > 0 ? 'good' : 'bad')}
      ${chip('vs index (6m)', Number.isFinite(r.relative_strength_6m) ? (r.relative_strength_6m > 0 ? '+' : '') + r.relative_strength_6m.toFixed(1) + 'pp' : '—', rsTone)}
      ${chip('52-wk proximity', Number.isFinite(r.high_proximity_pct) ? r.high_proximity_pct.toFixed(0) + '% to high' : '—', '')}
    </div>
    <div class="gi-fnote">From the dashboard's end-of-day technicals capture (${esc(r.bar_date || 'latest')}). Participation, not a signal to act.</div>`;
}

// Update only the matrix and the buy-price DISPLAY — never the control inputs the reader is editing,
// so focus is kept and there is no detached-node removal.
function recomputeDecide(root, d) {
  const host = root.querySelector('#gi-decide');
  if (!host) return;
  const a = loadBuyAssumptions();
  const { model, matrix } = computeDecide(d, a);
  const mx = host.querySelector('#gi-mx');
  if (mx) mx.innerHTML = matrixMarkup(matrix);
  const bp = host.querySelector('#gi-bp-display');
  if (bp) bp.innerHTML = buyDisplayMarkup(model, a);
}

function wireDecide(root, d) {
  const host = root.querySelector('#gi-decide');
  if (!host) return;
  const read = () => {
    const yEl = host.querySelector('[data-bp-years]');
    const iEl = host.querySelector('[data-bp-irr]');
    const mEl = host.querySelector('[data-bp-mult]');
    const years = yEl ? Number(yEl.value) : 3;
    const irr = iEl ? Number(iEl.value) / 100 : 0.20;
    const multRaw = mEl && String(mEl.value).trim() !== '' ? Number(mEl.value) : null;
    saveBuyAssumptions({
      years: Number.isFinite(years) && years > 0 ? years : 3,
      requiredIrr: Number.isFinite(irr) ? irr : 0.20,
      exitMultiple: Number.isFinite(multRaw) && multRaw > 0 ? multRaw : null,
    });
    recomputeDecide(root, d);
  };
  host.querySelectorAll('[data-bp-years],[data-bp-irr],[data-bp-mult]').forEach((el) => el.addEventListener('change', read));
}

// Intrinsic value vs the live price — the one thing the desk said was missing.
function ivHtml(d) {
  const iv = d.intrinsic;
  const m = market(d.ticker);
  const now = m.cmp != null ? rupee(m.cmp) : (iv.price || '—');
  const v = d.valuation;
  return `<h2 class="gi-sh">What it's worth vs where it trades</h2>
    <div class="gi-iv">
      <div class="gi-iv-nums">
        <div class="gi-iv-box"><span>Our fair value</span><b>${esc(iv.low)} – ${esc(iv.high)}</b><small>${esc(iv.basis)}</small></div>
        <div class="gi-iv-box live"><span>Trading now</span><b>${esc(now)}</b><small>live price</small></div>
      </div>
      <div class="gi-iv-read ${esc(iv.tone || 'watch')}">${esc(iv.read)}</div>
      ${v ? `<div class="gi-iv-metric">${esc(v.metric)}: <b>${esc(v.now)}</b> vs ${esc(v.fair)} fair${v.extra ? ` · ${esc(v.extra)}` : ''}</div>` : ''}
    </div>`;
}

// A second, cash-based opinion on value (#453/#454): a transparent two-stage DCF and the growth the
// current price is paying for, both computed in data/dcf.js from the same Screener fundamentals as the
// fair-value band — every assumption on the face, a guide and never a price target. It renders only
// where earnings can carry it; a loss-maker or a company with no live price shows nothing.
function dcfHtml(ticker) {
  const f = fundamentals.byTicker(ticker);
  if (!f) return '';
  const m = market(ticker);
  const r = dcf(f, { cmp: m.cmp });
  if (!r.meaningful) return '';
  const up = Math.round(r.upside * 100);
  const g = Math.round(r.growthUsed * 100);
  const fread = r.tone === 'cheap'
    ? `Our DCF lands about ${Math.abs(up)}% above today's price — undervalued if it keeps compounding near ${g}% a year.`
    : r.tone === 'rich'
      ? `Our DCF lands about ${Math.abs(up)}% below today's price — the market is paying up for faster growth than we assume.`
      : `Our DCF lands roughly on today's price on a ${g}%-a-year assumption.`;

  // "What's in the price" — the growth the price pays for, against what the company has actually grown.
  // Figures are numbers we compute, so the <b> markup here is safe (no external text).
  let rread;
  const impl = r.impliedGrowth;
  if (impl <= -0.10) rread = `At today's price the market is pricing earnings to <b>shrink</b> — a very low bar.`;
  else if (impl >= 0.60) rread = `At today's price the market needs <b>more than 60% a year</b> for a decade — an extremely high bar.`;
  else {
    const ig = Math.round(impl * 100);
    let cmpTxt = '';
    if (r.historicalGrowth != null) {
      const h = Math.round(r.historicalGrowth * 100);
      const diff = impl - r.historicalGrowth;
      cmpTxt = diff > 0.03 ? ` — ahead of the ~${h}% a year it has actually grown, so a demanding bar`
        : diff < -0.03 ? ` — below the ~${h}% a year it has actually grown, so an undemanding bar`
          : ` — about what it has actually grown (~${h}% a year)`;
    }
    rread = `At today's price the market is paying for about <b>${ig}% a year</b> earnings growth for 10 years${cmpTxt}.`;
  }

  return `<h2 class="gi-sh">A second opinion — our DCF <span class="gi-ai-tag">Glow model</span></h2>
    <div class="gi-iv">
      <div class="gi-iv-nums">
        <div class="gi-iv-box"><span>DCF value</span><b>${rupee(r.fairLow)} – ${rupee(r.fairHigh)}</b><small>on ${esc(r.epsBasis)}, ~${g}%/yr growth${r.limited ? ' (thin record)' : ''}</small></div>
        <div class="gi-iv-box live"><span>Trading now</span><b>${rupee(r.price)}</b><small>live price</small></div>
      </div>
      <div class="gi-iv-read ${r.tone === 'cheap' ? 'good' : r.tone === 'rich' ? 'bad' : 'watch'}">${esc(fread)}</div>
      <div class="gi-iv-metric">${rread}</div>
      <div class="gi-fnote">Our model: earnings treated as owner cash, 12% discount rate, 4% long-run growth, 10-year horizon. A guide, not a price target.</div>
    </div>`;
}

// The sector's own KPIs, shown on the page (the back-end ontology, surfaced).
function kpisHtml(d) {
  const items = d.kpis.map((x) => `<div class="gi-kpi ${esc(x.tone || '')}"><span>${esc(x.k)}</span><b>${esc(x.v)}</b></div>`).join('');
  return `<h2 class="gi-sh">The numbers that matter in ${esc(d.ourSector)}</h2>
    <div class="gi-kpis">${items}</div>`;
}

/* ---- What the Street says: broker report titles, one row per broker (#452) ---- */
// The broker-reports feed (data/broker-reports.json) carries one record per (broker, company), read
// from the research channel's post titles: rating and target ONLY where a post printed them, the
// cited words verbatim, and the post link. The PDF behind a post is not read. We show this company's
// reports as posted — never a target derived from an upside, never a stance inferred from one.
function brokersFor(ticker) {
  if (!brokerReports.isLoaded()) return null;                 // feed not read yet → show the reading state
  const mine = brokerReports.reports().filter((r) => r.ticker === ticker && r.url && r.publishedAt);
  // One row per broker per day: a report posted on its own and again in that broker's digest is one.
  const merged = mergeReports(mine);
  merged.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)) || String(b.id).localeCompare(String(a.id)));
  return merged;
}

// A figure the broker STATED, verbatim — from the post, or (A9) read from the PDF the post carried —
// or an em dash whose title says the PDF has not been read, never a 0 and never a guess. This is the
// honesty line for the two columns the client asked for (revenue growth, EPS).
function statedCell(value, fromPdf) {
  if (value) {
    const src = fromPdf ? 'Read from the broker’s PDF report, verbatim' : 'Stated in the broker’s post, verbatim';
    return `<td class="gi-brk-fig"><span title="${src}">${esc(value)}</span></td>`;
  }
  return '<td class="gi-brk-fig"><span class="gi-brk-na" title="Not stated in the post, and its PDF report has not been read">—</span></td>';
}

// One broker's row in the valuation table. The whole row links to the post it was read from.
function brokerRowHtml(r) {
  const dir = brokerDirection(r);                             // positive | neutral | negative
  const tone = dir === 'positive' ? 'good' : dir === 'negative' ? 'bad' : '';  // neutral → grey, no colour claim
  const rec = r.kind === 'initiation'
    ? `<span class="gi-brk-rec init" title="Initiated coverage">INITIATE${r.rating ? ` · ${esc(r.rating)}` : ''}</span>`
    : r.rating
      ? `<span class="gi-brk-rec ${tone}">${esc(r.rating)}</span>`
      : '<span class="gi-brk-na" title="No rating word in the post">—</span>';
  // The honest second date: the broker's previous rated call and when it was made ("was HOLD · 25 Jun").
  const prev = r.previous?.rating
    ? `<div class="gi-brk-prev" title="The same broker's previous rated report">was ${esc(r.previous.rating)}${r.previous.target != null ? ` · TP ₹${Number(r.previous.target).toLocaleString('en-IN')}` : ''} · ${esc(fmtDay(r.previous.publishedAt))}</div>`
    : '';
  const target = r.target != null ? `₹${Number(r.target).toLocaleString('en-IN')}` : '<span class="gi-brk-na" title="No target printed in the post">—</span>';
  const upside = r.upsidePct != null
    ? `<span class="${r.upsidePct < 0 ? 'bad' : r.upsidePct > 0 ? 'good' : ''}">${r.upsidePct < 0 ? '' : '+'}${esc(String(r.upsidePct))}%</span>`
    : '<span class="gi-brk-na">—</span>';
  const note = r.points ? `<div class="gi-brk-note">${esc(r.points)}</div>` : '';
  return `<tr class="gi-brk-row ${tone}" tabindex="0" role="link" data-brk-url="${esc(r.url)}" title="Open the broker post ↗">
    <td class="gi-brk-broker"><div class="gi-brk-bname">${esc(r.broker)}</div>${note}</td>
    <td class="gi-brk-date">${esc(fmtDay(r.publishedAt))}</td>
    <td class="gi-brk-reccell">${rec}${prev}</td>
    <td class="gi-brk-tp">${target}</td>
    <td class="gi-brk-up">${upside}</td>
    ${statedCell(r.revGrowth, r.figuresFromPdf)}
    ${statedCell(r.eps, r.figuresFromPdf)}
  </tr>`;
}

// The broker-view block, as the valuation TABLE the client asked for — one row per broker, columns
// for the call, target, upside, revenue growth and EPS. Wrapped in #gi-brokers so fillBrokers can
// patch it in place once the feed lands. Honest about its three states (reading, couldn't read, none
// captured), never a fabricated rating or a target invented from an upside. Revenue growth and EPS
// come from the post's own words where stated; the full estimate tables are in the broker's PDF,
// which the capture does not hold — stated in the provenance line below, never implied as zero.
function brokerBlockHtml(d) {
  const head = `<h2 class="gi-sh">What the Street says <span class="gi-ai-tag">broker reports</span></h2>
    <div class="gi-live-meta">🏦 One row per broker from the research channel · last ${BROKER_WINDOW_DAYS} days · rating &amp; target are the post's own words; revenue growth and EPS are read verbatim from the post or, where available, the broker's PDF report — blank where neither states them, never derived</div>`;
  const list = brokersFor(d.ticker);
  if (list == null) {
    return `<div id="gi-brokers" class="gi-live">${head}<div class="gi-live-wait"><span class="gi-spin"></span> Reading broker reports…</div></div>`;
  }
  if (!list.length) {
    const why = brokerReports.meta().error
      ? 'Couldn’t read broker reports just now — this box fills in automatically next time it can.'
      : `No broker report naming ${esc(d.name)} came through the research channel in the last ${BROKER_WINDOW_DAYS} days.`;
    return `<div id="gi-brokers" class="gi-live">${head}<div class="gi-live-empty">${why}</div></div>`;
  }
  const rows = list.slice(0, 10).map(brokerRowHtml).join('');
  const extra = list.length - 10;
  const more = extra > 0 ? `<div class="gi-live-more">+${extra} more broker report${extra > 1 ? 's' : ''}</div>` : '';
  return `<div id="gi-brokers" class="gi-live">${head}
    <div class="gi-brk-wrap" data-table-scroll>
      <table class="gi-brk-tbl">
        <thead><tr>
          <th scope="col">Broker</th><th scope="col">Report date</th><th scope="col">Recommendation</th>
          <th scope="col">Target</th><th scope="col">Upside</th><th scope="col">Revenue growth</th><th scope="col">EPS</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>${more}</div>`;
}

/* ---- Peers & competitors: the desk's own editable rival list (#312) ---- */
// A SHARED, hand-curated map of each company's direct competitors — core/peer-list.js, one list the
// whole desk edits. Distinct from the reviewed theme map (data/theme-exposures.js): that connects two
// companies through a market they both sell into and is committed; this names direct rivals and is
// edited at runtime. Live prices come from the technicals capture (market()), shown ONLY where it
// carries the peer — a peer it does not price shows "—", never a fabricated quote. A later phase
// reads this list to surface a peer's news beside the company; today it is the curated list itself.

function peerPxHtml(peer) {
  const m = market(peer);
  const price = rupee(m.cmp);
  if (!price) return '<div class="gi-peer-px" title="Not in the price capture"><small class="flat">—</small></div>';
  const cls = m.chg == null ? 'flat' : m.chg > 0 ? 'up' : m.chg < 0 ? 'dn' : 'flat';
  return `<div class="gi-peer-px">${esc(price)}<small class="${cls}">${m.chg == null ? '' : esc(signed(m.chg))}</small></div>`;
}

function peerRowHtml(p) {
  const name = p.name || p.peer;
  return `<div class="gi-peer" data-peer="${esc(p.peer)}">
    <div class="gi-peer-id"><div class="gi-peer-nm">${esc(name)}</div><div class="gi-peer-tk">${esc(p.peer)} · NSE</div></div>
    ${peerPxHtml(p.peer)}
    <button type="button" class="gi-peer-rm" data-rm-peer="${esc(p.peer)}" aria-label="Remove ${esc(name)} as a peer" title="Remove">✕</button>
  </div>`;
}

function peersListHtml(d) {
  const peers = peerList.peersOf(d.ticker);
  if (!peers.length) {
    return `<div class="gi-live-empty">No peers added yet. Add ${esc(d.name)}'s direct competitors below — the desk shares one list, so everyone sees the same set.</div>`;
  }
  return `<div class="gi-peers-list">${peers.map(peerRowHtml).join('')}</div>`;
}

function peerStatusHtml(d) {
  const m = peerList.meta();
  if (m.error) return `<div class="gi-peer-note err">${esc(m.error)}</div>`;
  const where = m.origin === 'live' ? 'shared with the desk' : m.origin === 'pending' ? 'saving…' : 'on this device';
  return `<div class="gi-peer-note">${peerList.countFor(d.ticker)} of ${PEER_PER_COMPANY_LIMIT} peers · ${where}</div>`;
}

const peerAddPlaceholder = (atCap) => (atCap
  ? 'Peer list is full — remove one to add another'
  : 'Add a competitor — type a company name or symbol');

// The block, wrapped in #gi-peers so it patches in place exactly as the broker and live boxes do. The
// list and the status line repaint on every edit and on another device's change; the input is left
// alone while it is focused so a half-typed name is never wiped.
function peersBlockHtml(d) {
  const atCap = peerList.countFor(d.ticker) >= PEER_PER_COMPANY_LIMIT;
  return `<div id="gi-peers" class="gi-live" data-ticker="${esc(d.ticker)}">
    <h2 class="gi-sh">Peers &amp; competitors <span class="gi-ai-tag">desk-editable</span></h2>
    <div class="gi-live-meta">🤝 The desk's own list of ${esc(d.name)}'s direct rivals, shared across every device · live price where the capture carries it</div>
    <div id="gi-peers-list">${peersListHtml(d)}</div>
    <div class="gi-peer-add">
      <input type="text" class="gi-peer-in" id="gi-peer-in" autocomplete="off" spellcheck="false" aria-label="Add a competitor"
        placeholder="${esc(peerAddPlaceholder(atCap))}"${atCap ? ' disabled' : ''}>
      <div class="gi-peer-results" id="gi-peer-results" role="listbox"></div>
    </div>
    <div id="gi-peers-status">${peerStatusHtml(d)}</div>
  </div>`;
}

// Repaint the list and status in place, leaving a focused input untouched. Returns false when the
// one-pager has moved on, which is the signal for the subscriptions to drop themselves.
function repaintPeers(d) {
  const host = document.getElementById('modal-content');
  const block = host?.querySelector('#gi-peers');
  if (!block || block.dataset.ticker !== d.ticker) return false;
  const list = block.querySelector('#gi-peers-list');
  if (list) list.innerHTML = peersListHtml(d);
  const status = block.querySelector('#gi-peers-status');
  if (status) status.innerHTML = peerStatusHtml(d);
  const input = block.querySelector('#gi-peer-in');
  if (input && document.activeElement !== input) {
    const atCap = peerList.countFor(d.ticker) >= PEER_PER_COMPANY_LIMIT;
    input.disabled = atCap;
    input.placeholder = peerAddPlaceholder(atCap);
  }
  return true;
}

function renderPeerResults(d, results) {
  const box = document.getElementById('gi-peer-results');
  if (!box) return;
  const self = d.ticker;
  const have = new Set(peerList.peersOf(d.ticker).map((p) => p.peer));
  const rows = (results || [])
    .filter((r) => { const t = String(r.ticker || '').toUpperCase(); return t && t !== self && !have.has(t); })
    .slice(0, 8)
    .map((r) => {
      const t = String(r.ticker || '').toUpperCase();
      const held = coverage.has?.(t) ? '<span class="held">in book</span>' : '';
      return `<div class="gi-peer-res" role="option" data-add-peer="${esc(t)}" data-add-name="${esc(r.name || t)}">
        <span class="nm">${esc(r.name || t)}</span>${held}<span class="tk">${esc(t)}</span>
      </div>`;
    }).join('');
  box.innerHTML = rows;
}

// Wire the one-pager's peer editor: remove buttons, the company-search add box, and a subscription to
// the shared map (another device's edit) and the price capture (a peer's quote landing). The
// subscription drops itself when the one-pager is gone, so no modal-close hook is needed.
function wirePeers(d) {
  offPeers?.();
  offPeers = null;
  offPeerSync = offPeerSync || peerList.startPeerSync();
  const host = document.getElementById('modal-content');
  const block = host?.querySelector('#gi-peers');
  if (!block) return;

  // Remove — delegated on the block, which persists across list repaints.
  block.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rm-peer]');
    if (!btn) return;
    peerList.removePeer(d.ticker, btn.getAttribute('data-rm-peer'));
    repaintPeers(d);
  });

  const input = block.querySelector('#gi-peer-in');
  const results = block.querySelector('#gi-peer-results');
  let searchToken = 0;

  const pick = (ticker, name) => {
    if (!peerList.addPeer(d.ticker, ticker, name)) {
      // addPeer refuses only an invalid symbol or a full list; the status line says which.
      repaintPeers(d);
      return;
    }
    if (input) { input.value = ''; input.focus(); }
    if (results) results.innerHTML = '';
    repaintPeers(d);
  };

  results?.addEventListener('mousedown', (e) => {
    // mousedown, not click: the input's blur (below) must not clear the list before the pick lands.
    const row = e.target.closest('[data-add-peer]');
    if (!row) return;
    e.preventDefault();
    pick(row.getAttribute('data-add-peer'), row.getAttribute('data-add-name'));
  });

  input?.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(peerSearchTimer);
    if (q.length < 2) { if (results) results.innerHTML = ''; return; }
    const token = ++searchToken;
    peerSearchTimer = setTimeout(async () => {
      try {
        const found = await searchCompanies(q);
        if (token === searchToken) renderPeerResults(d, found);
      } catch {
        // Search needs the Worker-held credential; a static origin has none. Say so rather than
        // leaving the reader typing into a box that never answers.
        if (token === searchToken && results) {
          results.innerHTML = '<div class="gi-peer-res" aria-disabled="true"><span class="nm">Company search is unavailable here.</span></div>';
        }
      }
    }, 250);
  });
  input?.addEventListener('blur', () => { setTimeout(() => { if (results) results.innerHTML = ''; }, 150); });

  const refresh = () => { if (!repaintPeers(d)) { offPeers?.(); offPeers = null; } };
  const offMap = peerList.onChange(refresh);
  const offPx = technicals.onChange?.(refresh) || null;
  offPeers = () => { offMap?.(); offPx?.(); };
  // Pull the shared map so a peer somebody else added appears without waiting for the poll.
  void peerList.syncNow({ force: true });
}

/* ---- Peer news: a company's peers' OWN recent developments, surfaced beside it (#314) ---- */
// The reader named these peers (#312); this shows what is happening AT them, read from the SAME free
// AI Alerts window the "What's changed" box uses (ai-insights-live.cardFor — 0 credits, no model, no
// scrape). It is the theme-exposures read-across (data/theme-exposures.js) sourced from the runtime
// peer list instead of a committed map — and it is even stricter about the honesty line, because it
// surfaces each peer's OWN news under the PEER's own name and ticker: nothing is copied onto this
// company, nothing is attributed to it, and nothing here touches its score, its KPIs or the alert
// pipeline. Phase one is display only, exactly as theme-exposures' phase one was.

const PEER_NEWS_MAX_PEERS = 8;  // how many peers to read per open
const PEER_NEWS_PER_PEER = 2;   // how many of each peer's developments to show
const PEER_NEWS_READ_MS = 12000; // bound each peer's free alert read so a group never spins forever

function peerNewsEmptyHtml(d) {
  return `<div class="gi-live-empty">Add ${esc(d.name)}'s competitors above, and their latest news shows up here — so you can watch them together.</div>`;
}

// The peer's own recent events, newest first, deduped by headline, capped. Every field is the alert's
// own (headline, day, source, link); nothing is composed here and no direction is shown — this is the
// peer's news on another company's page, so it carries no signal about this company.
function peerNewsItemsFrom(card) {
  const events = (card?.events || []).filter((e) => e && (e.headline || e.title)).slice();
  events.sort((a, b) => String(b.day || '').localeCompare(String(a.day || '')));
  const seen = new Set();
  const out = [];
  for (const e of events) {
    const head = String(e.headline || e.title || '').trim();
    const key = head.toLowerCase();
    if (!head || seen.has(key)) continue;
    seen.add(key);
    out.push({ head, day: e.day || null, url: e.url || null, source: e.feedLabel || e.source || '' });
    if (out.length >= PEER_NEWS_PER_PEER) break;
  }
  return out;
}

function peerNewsRowHtml(it) {
  const when = it.day ? fmtDay(it.day) : '';
  const meta = [when ? `<span>${esc(when)}</span>` : '', it.source ? `<span class="gi-pn-src">${esc(it.source)}</span>` : ''].filter(Boolean).join('');
  const inner = `<div class="gi-pn-item-head">${esc(it.head)}</div>${meta ? `<div class="gi-pn-item-meta">${meta}</div>` : ''}`;
  return it.url
    ? `<a class="gi-pn-item link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${inner}<span class="gi-pn-open">Open the source ↗</span></a>`
    : `<div class="gi-pn-item">${inner}</div>`;
}

// The peer's group header plus a body placeholder — painted immediately so the section reacts the
// moment a peer is added; the body fills in as the free, shared alert read resolves.
function peerNewsGroupShell(peer) {
  const name = peer.name || peer.peer;
  const av = avatar(name);
  return `<div class="gi-pn-group" data-peer="${esc(peer.peer)}">
    <div class="gi-pn-head"><span class="gi-av sm" style="background:${av.bg}">${av.ini}</span>
      <span class="gi-pn-co"><span class="gi-pn-nm" title="${esc(name)}">${esc(name)}</span><small>${esc(peer.peer)} · NSE</small></span></div>
    <div class="gi-pn-body"><div class="gi-pn-none"><span class="gi-spin"></span> Reading its news…</div></div>
  </div>`;
}

// The body for one peer, from its card. 'cold' = the alert window couldn't be read at all (honest,
// and different from "nothing happened"); otherwise the peer's own items, or an explicit none.
function peerNewsBodyHtml({ card, status }) {
  if (status === 'cold') return '<div class="gi-pn-none">Couldn’t read its news just now — this fills in automatically next time it can.</div>';
  const items = peerNewsItemsFrom(card);
  return items.length ? items.map(peerNewsRowHtml).join('') : '<div class="gi-pn-none">No notable developments in the last 14 days.</div>';
}

// The block, wrapped in #gi-peer-news so fillPeerNews patches it in place as the broker and live boxes
// do. It opens on a reading state (or the empty state when no peer is set) and fills after open.
function peerNewsBlockHtml(d) {
  const peers = peerList.peersOf(d.ticker);
  const body = peers.length
    ? '<div class="gi-live-wait"><span class="gi-spin"></span> Reading the peers’ latest news…</div>'
    : peerNewsEmptyHtml(d);
  return `<div id="gi-peer-news" class="gi-live" data-ticker="${esc(d.ticker)}">
    <h2 class="gi-sh">What’s new at the peers <span class="gi-ai-tag">their own news</span></h2>
    <div class="gi-live-meta">🛰️ The latest developments at ${esc(d.name)}'s peers — each company’s own news, shown so you can watch them together. Not ${esc(d.name)}'s news, and it moves nothing on this page.</div>
    <div id="gi-peer-news-list">${body}</div>
  </div>`;
}

// Fill the peer-news list after open, and refill when the reader edits the peer list or the shared map
// syncs in. The read is the free AI Alerts window (cardFor), shared and memoised per scope, so eight
// peers cost at most the two scope reads the "What's changed" box already makes — never eight.
async function fillPeerNews(d) {
  offPeerNews?.();
  offPeerNews = null;
  const token = {};
  peerNewsToken = token;
  const isCurrent = () => peerNewsToken === token &&
    document.getElementById('gi-peer-news')?.dataset.ticker === d.ticker;

  const render = async () => {
    if (!isCurrent()) return;
    const list = document.getElementById('gi-peer-news-list');
    if (!list) return;
    const peers = peerList.peersOf(d.ticker).slice(0, PEER_NEWS_MAX_PEERS);
    if (!peers.length) { list.innerHTML = peerNewsEmptyHtml(d); return; }
    // Paint every peer's group at once (reading state), so the section reacts immediately; then fill
    // each group's body as its free, shared alert read resolves — bounded, so a group never spins forever.
    list.innerHTML = peers.map(peerNewsGroupShell).join('');
    let aiLive;
    try { aiLive = await import('../data/ai-insights-live.js'); } catch { aiLive = null; }
    if (!isCurrent()) return;
    await Promise.all(peers.map(async (p) => {
      let card = null;
      let status = 'cold';
      if (aiLive) {
        try {
          const read = await Promise.race([
            aiLive.cardFor(p.peer, isCurrent),
            new Promise((res) => setTimeout(() => res({ card: null, status: 'cold' }), PEER_NEWS_READ_MS)),
          ]);
          card = read.card;
          status = read.status;
        } catch { status = 'cold'; }
      }
      if (!isCurrent()) return;
      const body = document.querySelector(`#gi-peer-news-list .gi-pn-group[data-peer="${p.peer}"] .gi-pn-body`);
      if (body) body.innerHTML = peerNewsBodyHtml({ card, status });
    }));
  };

  await render();
  // A peer added/removed, or the shared map arriving, changes which peers to show — refill, debounced.
  let timer = null;
  const off = peerList.onChange(() => { clearTimeout(timer); timer = setTimeout(() => { void render(); }, 300); });
  offPeerNews = () => { off?.(); clearTimeout(timer); };
}

/* ---- Deep fundamentals (Screener, reproduced) + a fair-value band (ours) ---- */

// A ₹-crore figure: large caps as "₹2.98 L Cr", smaller as "₹1,234 Cr".
function crVal(n) {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} L Cr`;
  return `₹${Math.round(n).toLocaleString('en-IN')} Cr`;
}
const pctTxt = (n) => (Number.isFinite(n) ? `${n}%` : '—');

// The fair-value band for ANY captured company — OUR rule of thumb (js/data/fair-value.js), labelled
// "Glow estimate", built on Screener's EPS + growth + quality. An honest refusal for a loss-making
// company rather than a made-up number. Authored pages keep their hand-written intrinsic value instead.
function fairValueBandHtml(ticker) {
  const f = fundamentals.byTicker(ticker);
  if (!f) return '';
  const m = market(ticker);
  const fv = fundamentals.fairValueFor(ticker, { cmp: m.cmp });
  if (!fv) return '';
  if (!fv.meaningful) {
    return `<h2 class="gi-sh">What it's worth vs where it trades</h2>
      <div class="gi-iv"><div class="gi-iv-read watch">${esc(fv.reason)}</div></div>`;
  }
  const now = m.cmp != null ? rupee(m.cmp) : (Number.isFinite(fv.price) ? rupee(fv.price) : '—');
  const up = Number.isFinite(fv.upside) ? Math.round(fv.upside * 100) : null;
  const readTone = fv.tone === 'cheap' ? 'good' : fv.tone === 'rich' ? 'bad' : 'watch';
  const read = up == null ? 'No live price to compare against right now.'
    : fv.tone === 'cheap' ? `Trading about ${Math.abs(up)}% below our fair-value band — looks cheap on these numbers.`
      : fv.tone === 'rich' ? `Trading about ${Math.abs(up)}% above our fair-value band — looks rich on these numbers.`
        : `Trading roughly in line with our fair-value band${up ? ` (${up > 0 ? '+' : ''}${up}% to the middle)` : ''}.`;
  const peLine = Number.isFinite(fv.currentPe)
    ? `Priced at <b>${fv.currentPe}×</b> earnings vs a fair <b>~${fv.fairPe.toFixed(0)}×</b>${fv.limited ? ' · based on a thin growth record' : ''}`
    : '';
  return `<h2 class="gi-sh">What it's worth vs where it trades <span class="gi-ai-tag">Glow estimate</span></h2>
    <div class="gi-iv">
      <div class="gi-iv-nums">
        <div class="gi-iv-box"><span>Our fair value</span><b>${rupee(fv.fairLow)} – ${rupee(fv.fairHigh)}</b><small>${esc(fv.basis)}</small></div>
        <div class="gi-iv-box live"><span>Trading now</span><b>${esc(now)}</b><small>live price</small></div>
      </div>
      <div class="gi-iv-read ${readTone}">${esc(read)}</div>
      ${peLine ? `<div class="gi-iv-metric">${peLine}</div>` : ''}
    </div>`;
}

// The multi-year fundamentals, reproduced from Screener and labelled as theirs: headline ratios,
// compounded growth, a compact annual table (Sales / Net profit / OPM / EPS), and Screener's pros/cons.
function fundamentalsHtml(ticker) {
  const f = fundamentals.byTicker(ticker);
  if (!f) return '';
  const r = f.ratios || {};
  const chip = (label, val) => (val == null || val === '—') ? '' : `<div class="gi-fchip"><span>${esc(label)}</span><b>${esc(val)}</b></div>`;
  const ratios = [
    chip('Market cap', r.marketCap != null ? crVal(r.marketCap) : null),
    chip('P/E', Number.isFinite(r.pe) ? `${r.pe}×` : null),
    chip('ROE', Number.isFinite(r.roe) ? `${r.roe}%` : null),
    chip('ROCE', Number.isFinite(r.roce) ? `${r.roce}%` : null),
    chip('Debt / equity', Number.isFinite(r.debtToEquity) ? `${r.debtToEquity}` : null),
    chip('Div yield', Number.isFinite(r.divYield) ? `${r.divYield}%` : null),
    chip('Book value', Number.isFinite(r.bookValue) ? rupee(r.bookValue) : null),
  ].filter(Boolean).join('');

  const g = f.growth || {};
  const grow = (lbl, obj) => obj ? `<div class="gi-fgrow"><span>${lbl}</span> <b>${pctTxt(obj.y3)}</b> 3y · <b>${pctTxt(obj.y5)}</b> 5y · <b>${pctTxt(obj.y10)}</b> 10y</div>` : '';
  const growth = [grow('Sales growth', g.sales), grow('Profit growth', g.profit)].filter(Boolean).join('');

  const a = f.annual || {};
  const yrs = a.years || [];
  const n = yrs.length;
  const take = Math.max(0, n - 6);
  const cell = (arr, idx, kind) => {
    const v = (arr || [])[idx];
    if (!Number.isFinite(v)) return '—';
    if (kind === 'cr') return v.toLocaleString('en-IN');
    if (kind === '%') return `${v}%`;
    return v;
  };
  let table = '';
  if (n) {
    const cols = yrs.slice(take);
    const head = cols.map((y) => `<th>${esc(y.replace('Mar ', "FY'").replace("FY'20", "FY'").replace('TTM', 'TTM'))}</th>`).join('');
    const rowFor = (label, arr, kind) => `<tr><td>${esc(label)}</td>${cols.map((_, j) => `<td>${cell(arr, take + j, kind)}</td>`).join('')}</tr>`;
    table = `<div class="gi-wrapcard"><table class="gi-ftable"><thead><tr><th>₹ cr / %</th>${head}</tr></thead><tbody>
      ${rowFor('Sales', a.sales, 'cr')}
      ${rowFor('Net profit', a.netProfit, 'cr')}
      ${rowFor('OPM', a.opm, '%')}
      ${rowFor('EPS (₹)', a.eps, '')}
    </tbody></table></div>`;
  }

  const li = (xs) => xs.slice(0, 4).map((p) => `<li>${esc(p)}</li>`).join('');
  const pros = (f.pros || []).length ? `<div class="gi-fpc-col pros"><div class="gi-fpc-h">✓ Screener sees in favour</div><ul>${li(f.pros)}</ul></div>` : '';
  const cons = (f.cons || []).length ? `<div class="gi-fpc-col cons"><div class="gi-fpc-h">✕ Screener flags</div><ul>${li(f.cons)}</ul></div>` : '';
  const proscons = (pros || cons) ? `<div class="gi-fpc">${pros}${cons}</div>` : '';

  return `<h2 class="gi-sh">The fundamentals <span class="gi-src-tag">Source: Screener · ${esc(f.basis || '')}</span></h2>
    <div class="gi-fratios">${ratios}</div>
    ${growth ? `<div class="gi-fgrows">${growth}</div>` : ''}
    ${table}
    ${proscons}`;
}

// AUTO-UPDATE — fill the one-pager's "What's changed" box from the AI Alerts the dashboard already
// holds. The alerts engine is imported lazily, only when a one-pager opens (never on the tab), so it
// stays on-click and the tab stays lean. Zero credits. A slow lookup for one company can't paint
// into another's: `liveToken` is renewed per open, and the result is stored by ticker so the PDF
// (which re-renders pagerHtml) carries the same resolved box the screen shows.
async function fillLive(d) {
  const token = (liveToken = {});
  try {
    const live = await import('../data/ai-insights-live.js');
    // Bounded: if the alert read can't land in time, show the honest "couldn't read" state rather
    // than leaving the box stuck on "Reading…" forever.
    const res = await withTimeout(live.cardFor(d.ticker, () => token === liveToken), 150000, { status: 'cold', card: null });
    liveData.set(d.ticker, { status: res.status, data: res.card ? live.updatesFromCard(res.card) : null });
  } catch {
    liveData.set(d.ticker, { status: 'cold', data: null });
  }
  if (token !== liveToken) return;                          // a different company was opened meanwhile
  const host = document.getElementById('modal-content');
  const pager = host?.querySelector('.gi-pager');
  if (!pager || pager.dataset.ticker !== d.ticker) return;  // modal closed, or switched away
  host.innerHTML = pagerHtml(d);                            // one re-render, so screen and PDF match
  wirePdf(d);
}

// Fill the broker-view block once data/broker-reports.json has loaded (warmed at mount, so usually
// already there). Patches #gi-brokers in place so it never disturbs the live-alerts box's own fill.
async function fillBrokers(d) {
  try { await brokerReports.load(); await brokerReports.loadOlder(); } catch { /* keep whatever is already held */ }
  const host = document.getElementById('modal-content');
  const pager = host?.querySelector('.gi-pager');
  if (!pager || pager.dataset.ticker !== d.ticker) return;    // modal closed, or switched away
  const el = pager.querySelector('#gi-brokers');
  if (el) { el.outerHTML = brokerBlockHtml(d); wireBrokers(host); }
}

// The broker table's rows are role="link" (a <tr> can't be an <a>), so opening the post is wired
// here. The block is replaced wholesale by fillBrokers, so the listener attaches to the fresh node
// each time — no stacking. A modified click (new tab, etc.) and the keyboard both open the post.
function wireBrokers(host) {
  const block = host?.querySelector?.('#gi-brokers');
  if (!block) return;
  const open = (e) => {
    const row = e.target.closest('[data-brk-url]');
    const url = row?.getAttribute('data-brk-url');
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  };
  block.addEventListener('click', open);
  block.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e); } });
}

const GI_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDay(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return esc(iso || '');
  const [, m, dd] = iso.slice(0, 10).split('-');
  return `${Number(dd)} ${GI_MONTHS[Number(m) - 1] || ''}`.trim();
}

// The "What's changed since we wrote this" box — AI Alerts that moved this company's sector KPIs,
// newest first, each with WHAT / WHY / HOW (good/watch/bad) / WHEN, and the 0-credits badge. Honest
// about the three states: checking, cold cache (not checked), and genuinely nothing in 14 days.
function liveSectionHtml(d, live) {
  const head = `<h2 class="gi-sh">What's changed since we wrote this</h2>
    <div class="gi-live-meta"><span class="gi-live-badge">⚡ Auto-updated from AI Alerts</span> last 14 days · <b>0 credits</b></div>`;
  if (!live) return `<div class="gi-live">${head}<div class="gi-live-wait"><span class="gi-spin"></span> Reading recent alerts… <span class="gi-live-hint">the first read can take up to a minute — the rest of the page is ready to use</span></div></div>`;
  if (live.status === 'cold') {
    return `<div class="gi-live">${head}<div class="gi-live-empty">Couldn't read recent alerts just now — this box will fill in automatically next time it can.</div></div>`;
  }
  const ups = live.data?.updates || [];
  if (!ups.length) {
    return `<div class="gi-live">${head}<div class="gi-live-empty">No alerts moved ${esc(d.name)}'s key numbers in the last 14 days — the view above stands.</div></div>`;
  }
  const SIDE = { positive: '👍 adds to What we like', negative: '👎 to What we don\'t like', neutral: '• one to watch' };
  const rows = ups.slice(0, 10).map((u) => {
    const figs = (u.figures || []).map((f) => `<span class="gi-upd-fig">${esc(f.kpi)} <b>${esc(f.value)}</b></span>`).join('');
    const tags = (u.kpis || []).map((k) => `<span class="gi-upd-kpi">${esc(k)}</span>`).join('');
    const chips = figs || tags ? `<div class="gi-upd-figs">${figs}${tags}</div>` : '';
    const src = u.url ? `<span class="gi-upd-src">${esc(u.source || 'Open the filing')} ↗</span>`
      : (u.source ? `<span class="gi-upd-srcoff">${esc(u.source)}</span>` : '');
    const inner = `
      <div class="gi-upd-top">${u.trigger ? `<span class="gi-upd-tag">${esc(u.trigger)}</span>` : ''}<span class="gi-upd-when">${fmtDay(u.when)}</span></div>
      <div class="gi-upd-head">${esc(u.headline)}</div>
      ${chips}
      <div class="gi-upd-foot">${src}<span class="gi-upd-side">${SIDE[u.direction] || SIDE.neutral}</span></div>`;
    return u.url
      ? `<a class="gi-upd link ${esc(u.tone)}" href="${esc(u.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
      : `<div class="gi-upd ${esc(u.tone)}">${inner}</div>`;
  }).join('');
  const extra = ups.length - 10;
  const more = extra > 0 ? `<div class="gi-live-more">+${extra} more recent alert${extra > 1 ? 's' : ''}</div>` : '';
  const qd = live.data?.qualityDelta || 0;
  // The quality-nudge line only makes sense where the view carries a quality score (the scored pager).
  // The auto one-pager passes no `quality`, so render nothing there rather than "written undefined → now NaN".
  const net = (qd && Number.isFinite(d.quality))
    ? `<div class="gi-live-net">Net read: <b>${qd > 0 ? 'slightly stronger' : 'slightly softer'}</b> — Business quality auto-nudged ${qd > 0 ? '+' : ''}${qd} (written ${d.quality} → now ${Math.max(0, Math.min(100, d.quality + qd))}). The written view and every number above stay visible.</div>`
    : '';
  return `<div class="gi-live">${head}<div class="gi-upds">${rows}</div>${more}${net}</div>`;
}

// RUN ANY COMPANY — a real LIVE page, built free (0 credits) from the dashboard's own data: the
// company's recent developments (the auto-update box) and the numbers that matter for its sector
// (the KPI rulebook). It writes no analyst verdict — that is the team's hand-written layer — so it
// says so plainly rather than inventing one. The full written report for any company is the next
// layer (the GitHub + AI step, which needs the one-time token).
function openAuto(ticker) {
  ensureStyles();
  const rec = runs.get(ticker);
  if (!rec || !rec.built) { openModal(comingHtml(ticker), { size: 'default' }); return; }
  // Pre-render the Markdown parts (the financials table, what-to-watch, or a prose fallback) to HTML
  // up front, so the page opens FULLY FORMED in one paint — a reader (or a client) never sees an
  // empty slot, a spinner, or a half-written report.
  Promise.all([
    mdToHtml(rec.built.idea?.tail || ''),
    rec.built.idea ? Promise.resolve('') : mdToHtml(rec.built.rawText || ''),
    fundamentals.load().catch(() => null),   // so "What it's worth" + "The fundamentals" are ready in the first paint
  ]).then(([tailHtml, proseHtml]) => {
    openModal(autoPagerHtml(rec, { tailHtml, proseHtml }), { size: 'magazine' });
    wireAutoPdf();
    wireRerun();
    fillAutoFree(rec);   // fill the free alerts box (and sector if missing) after open; runs once per run
    wirePeers({ ticker: rec.ticker, name: rec.name || rec.ticker });
    fillPeerNews({ ticker: rec.ticker, name: rec.name || rec.ticker });
  });
}

// Render a KNOWN Markdown string to safe HTML up front (no streaming, no network — the AI text was
// already written during the run) using the shared research renderer, so the one-pager opens whole.
async function mdToHtml(md) {
  if (!md) return '';
  const div = document.createElement('div');
  try {
    const renderer = await import('../research/renderer.js');
    if (renderer?.renderResearchAnswer) renderer.renderResearchAnswer(div, md, { cite: null });
    else div.textContent = md;
  } catch { div.textContent = md; }
  return div.innerHTML;
}

function autoPagerHtml(rec, pre = {}) {
  const b = rec.built || {};
  const ticker = rec.ticker;
  const name = rec.name || ticker;
  const sectorLabel = b.sectorProfile?.groupLabel || rec.sector || '';
  const m = market(ticker);
  const price = m.cmp != null ? `${rupee(m.cmp)}${m.chg == null ? '' : ` · ${signed(m.chg)} today`}` : '—';

  // "Our view" — the AI verdict and the for/against columns, when the structured idea parsed cleanly.
  let viewBlock;
  if (b.idea) {
    const idea = b.idea;
    const vcls = (idea.verdict || 'watch').toLowerCase();
    const like = idea.like.length ? idea.like.map((p, i) => ptHtml(p, i)).join('') : '<div class="gi-emptycol">No clear positives in the data read.</div>';
    const dislike = idea.dislike.length ? idea.dislike.map((p, i) => ptHtml(p, i)).join('') : '<div class="gi-emptycol">No clear concerns in the data read.</div>';
    viewBlock = `
      <h2 class="gi-sh">Our view <span class="gi-ai-tag">✨ AI-written</span></h2>
      <div class="gi-ai-note">Written from Glow's own dashboard data — recent developments, filings and sector signals. Not investment advice.</div>
      ${idea.verdict ? `<div class="gi-aiverdict"><span class="gi-badge ${vcls}">${esc(idea.verdict)}</span><span class="gi-aiverdict-why">${esc(idea.verdictWhy)}</span></div>` : ''}
      <h2 class="gi-sh">The case — for and against</h2>
      <div class="gi-cols">
        <div class="gi-col like"><div class="gi-colhd"><span class="gi-mk">✓</span> What we like</div><div class="gi-colbody">${like}</div></div>
        <div class="gi-col dislike"><div class="gi-colhd"><span class="gi-mk">✕</span> What we don't like</div><div class="gi-colbody">${dislike}</div></div>
      </div>`;
  } else if (b.aiStatus === 'ok' && b.rawText) {
    // The AI wrote a view but not in the expected shape — render the whole answer as prose. Complete,
    // just not split into columns; never half.
    viewBlock = `
      <h2 class="gi-sh">Our view <span class="gi-ai-tag">✨ AI-written</span></h2>
      <div class="gi-ai-note">Written from Glow's own dashboard data. Not investment advice.</div>
      <div class="gi-ai-body">${pre.proseHtml || ''}</div>`;
  } else {
    // The AI step was unavailable — say so plainly and offer a re-run. The live read and the sector
    // KPIs below still make this a complete page, not a broken one.
    viewBlock = `<div class="gi-ai-unavail">The written view couldn't be generated just now. Below is Glow's live read for ${esc(name)} — its recent developments and the numbers that matter for its sector. <button type="button" class="gi-rerun" data-rerun="${esc(ticker)}">Try again</button></div>`;
  }

  const tailBlock = pre.tailHtml ? `<div class="gi-ai-tail">${pre.tailHtml}</div>` : '';

  return `<div class="gi-pager" data-ticker="${esc(ticker)}" data-auto="1">
    <div class="gi-hero">
      <div class="gi-kick"><span class="gi-dot"></span> Glow AI Insights <span class="thin">The 5-minute stock read</span>
        <button class="gi-refresh" type="button" data-refresh-auto="${esc(ticker)}">↻ Refresh report</button>
        <button class="gi-pdf" type="button" data-pdf-auto>⬇ Download PDF</button></div>
      <div class="gi-co2"><h1>${esc(name)}</h1><span class="gi-tk">${esc(ticker)} · NSE</span></div>
    </div>
    <div class="in">
      <div class="gi-facts"><span>Sector <b>${esc(sectorLabel || '—')}</b></span><span class="live">CMP ${esc(price)} · live</span></div>
      ${themeChipHtml(ticker)}
      ${viewBlock}
      ${fairValueBandHtml(ticker)}
      ${dcfHtml(ticker)}
      ${fundamentalsHtml(ticker)}
      ${fundamentals.byTicker(ticker) ? '' : tailBlock}
      <div id="gi-auto-live">${liveSectionHtml({ ticker, name }, b.live)}</div>
      <div id="gi-auto-kpis">${autoKpisHtml({ ticker, name, ourSector: sectorLabel }, b.sectorProfile || { names: [] })}</div>
      ${peersBlockHtml({ ticker, name })}
      ${peerNewsBlockHtml({ ticker, name })}
      <div class="gi-close"><span class="q"></span><span>A quick, data-grounded read built from Glow's own dashboard — not investment advice.</span></div>
    </div>
  </div>`;
}

function autoKpisHtml(d, sector) {
  const label = d.ourSector || sector?.groupLabel || 'this sector';
  if (sector === null) {
    return `<h2 class="gi-sh">The numbers that matter in ${esc(label)}</h2><div class="gi-live-wait">Loading the sector scorecard…</div>`;
  }
  if (!sector.names?.length) {
    return `<h2 class="gi-sh">The numbers that matter in ${esc(label)}</h2><div class="gi-live-empty">A sector scorecard isn't available for this company yet.</div>`;
  }
  const chips = sector.names.map((n) => `<div class="gi-kpi"><span>Key metric</span><b>${esc(n)}</b></div>`).join('');
  return `<h2 class="gi-sh">The numbers that matter in ${esc(label)}</h2>
    <p class="gi-prose" style="margin:-2px 0 9px;color:#56617a">These are the metrics ${esc(label)} companies are judged on — live values fill in from results and filings as they land.</p>
    <div class="gi-kpis">${chips}</div>`;
}

// Download the auto one-pager as a PDF — print the pager exactly as rendered (the AI view is already
// in the DOM), so nothing is regenerated and the file matches the screen.
function wireAutoPdf() {
  const host = document.getElementById('modal-content');
  host?.querySelector('[data-pdf-auto]')?.addEventListener('click', () => {
    const pager = host.querySelector('.gi-pager');
    if (!pager) return;
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Glow AI Insights</title>
<style>${CSS}
  *{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}
  html,body{margin:0;background:#fff;}
  .gi-pager{max-height:none;overflow:visible;}
  .gi-pdf,.gi-rerun,.gi-refresh,.gi-peer-add,.gi-peer-rm,#gi-peer-news{display:none;}
  .gi-hero,.gi-col.like,.gi-col.dislike,.gi-colhd{break-inside:avoid;}
  @page{margin:11mm;}
</style></head><body>${pager.outerHTML}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch { /* reader can print manually */ } }, 400);
  });
}

// "Refresh report" and "Try again" on an auto page — both re-run the whole build from scratch
// (fresh alerts + a fresh AI write), showing the progress screen and reopening the complete page.
function wireRerun() {
  const host = document.getElementById('modal-content');
  const rerun = (t) => {
    const rec = runs.get(t);
    const name = rec?.name;
    const sector = rec?.sector;
    import('../data/ai-insights-live.js').then((l) => l.invalidateReports?.()).catch(() => {});
    runs.delete(t);
    aiIdeaData.delete(t);     // drop the cached AI view so the refresh writes a fresh one
    emitRuns();
    startRun(t, name || t, sector || '');
  };
  host?.querySelector('[data-rerun]')?.addEventListener('click', (e) => rerun(e.currentTarget.dataset.rerun));
  host?.querySelector('[data-refresh-auto]')?.addEventListener('click', (e) => rerun(e.currentTarget.dataset.refreshAuto));
}

// Parse the AI's structured idea Markdown into a verdict + for/against + a Markdown tail (financials
// and what-to-watch). Lenient: if the expected shape isn't found, returns null and the caller renders
// the whole answer as prose instead — so a differently-shaped answer is still shown in full.
function parseIdea(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  let verdict = '';
  let verdictWhy = '';
  const vm = text.match(/(?:^|\n)\s*(?:\*\*)?\s*verdict\s*(?:\*\*)?\s*[:\-–—]\s*(?:\*\*)?\s*(buy|watch|avoid|hold|add|accumulate|reduce|sell|neutral)\b(?:\*\*)?\s*[-–—:]*\s*(.*)/i);
  if (vm) { verdict = vm[1].charAt(0).toUpperCase() + vm[1].slice(1).toLowerCase(); verdictWhy = cleanInline(vm[2]); }
  const secs = sectionSpans(text);
  const find = (re) => secs.find((s) => re.test(s.key));
  const likeSec = find(/what we like|the case for|in (its )?favou?r|positives/);
  const dislikeSec = find(/do ?n'?t like|do not like|concern|risk|the case against|negatives/);
  const like = likeSec ? bullets(likeSec.body) : [];
  const dislike = dislikeSec ? bullets(dislikeSec.body) : [];
  const tail = secs.filter((s) => s !== likeSec && s !== dislikeSec)
    .map((s) => `## ${s.title}\n\n${s.body}`).join('\n\n').trim();
  if (!like.length && !dislike.length && !verdict) return null; // not the expected shape → prose
  return { verdict, verdictWhy, like, dislike, tail };
}

// Split a Markdown answer into its `## ` sections, each with a normalised key for matching.
function sectionSpans(text) {
  const re = /^##\s+(.+)$/gm;
  const heads = [];
  let m;
  while ((m = re.exec(text))) heads.push({ title: m[1].trim(), start: m.index, bodyStart: re.lastIndex });
  return heads.map((h, i) => ({
    title: h.title,
    key: h.title.toLowerCase().replace(/[^a-z' ]/g, '').trim(),
    body: text.slice(h.bodyStart, i + 1 < heads.length ? heads[i + 1].start : text.length).trim(),
  }));
}

// A section's bullet lines, parsed into { t: point, d: detail } for the for/against columns.
function bullets(body) {
  return String(body || '').split('\n').map((l) => l.trim())
    .filter((l) => /^[-*]\s+/.test(l))
    .map((l) => {
      let s = l.replace(/^[-*]\s+/, '');
      // #457 — an optional trailing [KPI: …] (or (KPI: …)) names the one sector KPI / metric the point
      // rests on, so the AI-written case carries the same basis the curated one-pagers already show.
      let tag = '';
      const km = s.match(/[[(]\s*KPI\s*[:\-]\s*([^\])]+?)\s*[\])]\s*$/i);
      if (km) { tag = cleanInline(km[1]); s = s.slice(0, km.index).trim(); }
      let mm = s.match(/^\*\*(.+?)\*\*\s*[—–\-:]\s*(.+)$/);
      if (!mm) mm = s.match(/^(.+?)\s+[—–]\s+(.+)$/);
      if (mm) return { t: cleanInline(mm[1]), d: cleanInline(mm[2]), tag };
      return { t: cleanInline(s), d: '', tag };
    })
    .filter((p) => p.t)
    .slice(0, 6);
}

// A linked source keeps its name here and loses its address: these cells are plain text.
function cleanInline(s) { return String(s || '').replace(/(\[(?:Web|Filing):[^\]]*\])\(https:[^)\s]*\)/g, '$1').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); }

// #431 — the latest reported quarter's headline P&L, led at the top of the one-pager (Yamini: "put
// the latest results near the top"). Figures are the curated company's own, from Screener and dated;
// no figure is computed here. Absent (d.results) → nothing renders.
function resultsHtml(d) {
  const r = d.results;
  if (!r || !Array.isArray(r.rows) || !r.rows.length) return '';
  const chips = r.rows.map((x) => {
    const neg = /^-|down|loss|narrow/i.test(x.yoy || '');
    const yoy = x.yoy ? `<span class="gi-res-yoy ${neg ? 'neg' : 'pos'}">${esc(x.yoy)}</span>` : '';
    return `<div class="gi-res"><span class="gi-res-k">${esc(x.k)}</span><div><b>${esc(x.v)}</b>${yoy}</div></div>`;
  }).join('');
  return `<h2 class="gi-sh">Latest reported results <span class="gi-ai-tag">${esc(r.period)}</span></h2>
    <div class="gi-wrapcard gi-reswrap">
      <div class="gi-resrow">${chips}</div>
      <div class="gi-fnote">${esc(r.note ? r.note + ' · ' : '')}Source: ${esc(r.source)}</div>
    </div>`;
}

function ptHtml(p, i) {
  const n = String(i + 1).padStart(2, '0');
  const detail = p.d ? `<div class="d">${esc(p.d)}</div>` : '';
  const tag = p.tag ? `<span class="tag">${esc(p.tag)}</span>` : '';
  return `<div class="gi-pt"><div class="t"><span class="b">${n}</span><span>${esc(p.t)}</span></div>${detail}${tag}</div>`;
}

function concallHtml(d) {
  const c = d.concalls;
  const LABEL = { kept: 'Kept', watch: 'Watch', missed: 'Slipping' };
  const rows = c.rows.map((r) => `<tr>
    <td><div class="gd-th">${esc(r.theme)}</div><div class="gd-gd">${esc(r.guided)}</div></td>
    <td><span class="gi-st ${r.status}">${LABEL[r.status] || ''}</span><span class="gd-note">${esc(r.note)}</span></td>
  </tr>`).join('');
  return `<h2 class="gi-sh">Guidance vs delivery — the last 3 earnings calls</h2>
    <div class="gi-wrapcard">
      <table class="gi-gd"><thead><tr><th>What management said</th><th>How it’s tracking</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="gi-trend">${c.trend}</div>
      <div class="gi-fnote">${esc(c.note)}</div>
    </div>`;
}

function comingHtml(ticker) {
  const held = (coverage.holdings() || []).find((h) => h.ticker === ticker);
  const name = held?.name || ticker;
  let sector = '';
  for (const g of RESEARCHED_SECTORS) if (g.tickers.includes(ticker)) sector = g.sector;
  return `<div class="gi-coming">
    <span class="gi-pill soon" style="font-size:.7rem">Rolling out</span>
    <h3>${esc(name)}</h3>
    <p>This company sits in a sector Glow has already researched${sector ? ` — <b>${esc(sector)}</b>` : ''}, so its signal rulebook is ready. Its full one-pager (What We Like / What We Don't Like, verdict and numbers) is being written from Screener, con-calls and web research, the same way as the live examples.</p>
    <p style="margin-top:12px;font-size:.84rem;color:#8b94a7">Illustrative feature preview — not investment advice.</p>
  </div>`;
}

export function destroy() {
  offTech?.();
  offTech = null;
  offRuns?.();
  offRuns = null;
  offPeers?.();
  offPeers = null;
  offPeerSync?.();
  offPeerSync = null;
  clearTimeout(peerSearchTimer);
  peerSearchTimer = null;
  offPeerNews?.();
  offPeerNews = null;
  peerNewsToken = null;
  liveData.clear();
  liveToken = null;
  ctxRef = null;
}
