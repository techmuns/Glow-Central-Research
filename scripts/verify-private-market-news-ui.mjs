<<<<<<< ours
import { returnAfterWorkerUpdate } from './lib/return-after-worker-update.mjs';
=======
>>>>>>> theirs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { emptyCapture } from './lib/private-market-news.mjs';
const { chromium } = await import(`${process.env.PLAYWRIGHT_ROOT}/index.mjs`);
const root = resolve('public');
const output=resolve('.cache/private-market');mkdirSync(output,{recursive:true});
const sourceUrl='https://inc42.com/buzz/fixture-funding-this-week/';
let capture=emptyCapture(), unavailable=false, reads=0, legacy=true;
<<<<<<< ours
// The family's private companies, as build-book.mjs publishes them: one named as the deal is, one
// matched through its legal name, one with no captured round.
const privateCompanies=[{id:'private:fixturecompany3',name:'Fixture Company 3',legalName:null,aliases:[],categories:['private-investment'],isins:[],securityKeys:['fixture-company-3-a-person'],bookNames:['Fixture Company 3 - A Person']},
  {id:'private:fixturebrand',name:'Fixture Brand',legalName:'Fixture Company 7 Private Limited',aliases:[],categories:['unlisted'],isins:[],securityKeys:['fixture-brand'],bookNames:['Fixture Brand']},
  {id:'private:unfunded',name:'Unfunded Holding',legalName:null,aliases:[],categories:['private-investment'],isins:[],securityKeys:['unfunded'],bookNames:['Unfunded Holding']},
  // B3: no captured round, but its sector is on the reviewed list.
  {id:'private:integrismedtech',name:'Integris Medtech',legalName:null,aliases:[],categories:['private-investment'],isins:[],securityKeys:['integris-medtech'],bookNames:['Integris Medtech']}];
// B5: sector news, as scripts/build-private-sector-news.mjs writes it.
const sectorNewsFile={version:1,newsCapturedAt:'2026-12-07T10:00:00Z',windowDays:30,keepPerSector:30,sectors:{Healthtech:{count:2,items:[{id:'h1',title:'Hospitals add <b>beds</b> as diagnostics demand grows',url:'https://example.com/h1',publisher:'Mint',at:'2026-12-06T08:00:00Z',term:'diagnostics'},{id:'h2',title:'Medtech exports rise',url:'https://example.com/h2',publisher:'Economic Times',at:'2026-12-05T08:00:00Z',term:'Medtech'}]},AI:{count:0,items:[]}}};
capture.generatedAt=new Date().toISOString();capture.sourceCheckedAt=capture.generatedAt;capture.archive.complete=true;
capture.articles=[{url:sourceUrl,title:'Fixture funding this week',status:'ok',publishedAt:'2026-10-17T09:00:00+05:30',notes:['* Mix of equity and debt']}];
const variants=['Series A1','series A','Series A**','Seed funding','Seed Round','$1 Mn','bp Ventures','Pre-Series A','pre–Series A','Credit','Debt'];
const row=(i,round=variants[i]||'Series A')=>({id:i.toString(16).padStart(24,'0'),company:`Fixture Company ${i}`,date:i===499?'01 Jan 2020':'16 Oct 2026',dateISO:i===499?'2020-01-01':'2026-10-16',sector:i%2?'AI':'Health Tech',subsector:i%2?(i%4===1?'Application Layer':'AI infrastructure & Development'):(i%6===0?'':'Software'),businessModel:'B2B',amount:'$11.4 Mn *',round,investors:i===499?'Older History Investor':'Fixture Investor',leadInvestor:'Fixture Investor',sourceFields:{Date:'16 Oct 2026',Name:`Fixture Company ${i}`,'Funding Round Type':round},sourceUrl:i===499?'https://inc42.com/buzz/older-funding-this-week/':sourceUrl,sourceTitle:'Fixture funding this week',publishedAt:i===499?'2020-01-04T09:00:00+05:30':'2026-10-17T09:00:00+05:30',firstSeenAt:capture.generatedAt,updatedAt:capture.generatedAt,revisions:[]});
capture.deals=Array.from({length:500},(_,i)=>row(i));
// Company descriptions as the runner writes them: one found on the company's own site, one checked
// and not found; every other company has not been looked up yet.
let profilesUnavailable=false;
const profileFile={version:1,generatedAt:capture.generatedAt,companies:500,looked:2,found:1,profiles:{
  fixturecompany0:{name:'Fixture Company 0',status:'found',website:'https://fixture0.in/',checkedAt:capture.generatedAt,foundAt:capture.generatedAt,sources:[{kind:'website',text:'Fixture Company 0 builds <b>software</b> for clinics across India.',url:'https://fixture0.in/'},{kind:'wikidata',text:'Indian health-tech company',url:'https://www.wikidata.org/wiki/Q42'}]},
  fixturecompany2:{name:'Fixture Company 2',status:'not-found',website:null,checkedAt:capture.generatedAt,sources:[]}}};
// The other publishers' capture: one report of Fixture Company 5's round, from a less credible desk
// printing a different size. It must fold into the Inc42 row (no new row) and show the disagreement.
let dealDispatches=0;
// Two hours old: an open tab must start a fresh read on its own.
const newsDeals={version:1,generatedAt:new Date(Date.parse(capture.generatedAt)-2*3600000).toISOString(),feeds:[{id:'entrackr',publisher:'Entrackr',ok:true,items:10,deals:1,checkedAt:capture.generatedAt,lastOkAt:capture.generatedAt}],
  observations:[{id:'f'.repeat(24),kind:'funding',status:'announced',company:'Fixture Company 5',acquirer:'',round:'Series A',amount:'$12.5 Mn',currency:'USD',amountValue:12.5,investors:'Fixture Investor',leadInvestor:'',date:'2026-10-15',publisher:'Entrackr',credibility:90,sourceId:'entrackr',url:'https://entrackr.com/2026/10/fixture-company-5-raises/',title:'Fixture Company 5 raises $12.5 Mn',publishedAt:'2026-10-15T10:00:00Z',feed:'entrackr',origin:'news',firstSeenAt:capture.generatedAt}]};
=======
capture.generatedAt=new Date().toISOString();capture.sourceCheckedAt=capture.generatedAt;capture.archive.complete=true;
capture.articles=[{url:sourceUrl,title:'Fixture funding this week',status:'ok',publishedAt:'2026-10-17T09:00:00+05:30',notes:['* Mix of equity and debt']}];
const variants=['Series A1','series A','Series A**','Seed funding','Seed Round','$1 Mn','bp Ventures','Pre-Series A','pre–Series A','Credit','Debt'];
const row=(i,round=variants[i]||'Series A')=>({id:i.toString(16).padStart(24,'0'),company:`Fixture Company ${i}`,date:i===499?'01 Jan 2020':'16 Oct 2026',dateISO:i===499?'2020-01-01':'2026-10-16',sector:i%2?'AI':'Health Tech',subsector:'Software',businessModel:'B2B',amount:'$11.4 Mn *',round,investors:i===499?'Older History Investor':'Fixture Investor',leadInvestor:'Fixture Investor',sourceFields:{Date:'16 Oct 2026',Name:`Fixture Company ${i}`,'Funding Round Type':round},sourceUrl:i===499?'https://inc42.com/buzz/older-funding-this-week/':sourceUrl,sourceTitle:'Fixture funding this week',publishedAt:i===499?'2020-01-04T09:00:00+05:30':'2026-10-17T09:00:00+05:30',firstSeenAt:capture.generatedAt,updatedAt:capture.generatedAt,revisions:[]});
capture.deals=Array.from({length:500},(_,i)=>row(i));
// The family book as resolve-portfolio-companies.mjs writes it: one private company named as the deal
// is, one matched through its legal name, one with no captured round, plus a warrant line and a listed
// line that are not private companies.
const holdings=[{isin:'INE000F00003',name:'Fixture Company 3',bookName:'Fixture Company 3 Ltd',ticker:null,listed:false,reason:'unlisted — private company, held directly'},
  {isin:'INE000F00007',name:'Fixture Brand',bookName:'Fixture Company 7 Private Limited',ticker:null,listed:false,reason:'unlisted — private company, held directly'},
  {isin:'INE000F00099',name:'Unfunded Holding',bookName:'Unfunded Holding Ltd',ticker:null,listed:false,reason:'unlisted — private company, held directly'},
  {isin:'INE000F00005',name:'Fixture Company 5 — warrants',bookName:'Fixture Company 5 Warrants',ticker:null,listed:false,reason:'warrants, not the equity line'},
  {isin:'INE000F00009',name:'Fixture Company 9',bookName:'Fixture Company 9 Ltd',ticker:'FIX9',listed:true}];
>>>>>>> theirs
const index=readFileSync('public/index.html','utf8');
const overlays=index.slice(index.indexOf('    <div id="drill-overlay"'),index.indexOf('    <!--',index.indexOf('id="workspace-content"')));
const html=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/css/tailwind.css"><link rel="stylesheet" href="/css/theme.css"><main id="root"></main>${overlays}<script type="module">
import * as tab from '/js/tabs/private-market-news.js';import * as feed from '/js/data/private-market-news.js';
<<<<<<< ours
import {enterView,captureTableReading} from '/js/core/view-reading.js';
const root=document.querySelector('#root'),saved=JSON.parse(sessionStorage.getItem('funding-reading')||'null');
enterView({root,key:'funding-fixture',preset:saved?{reading:saved}:null});
window.fixture={tab,feed};tab.render({root,scope:'universe'});
if(location.search.includes('worker-upgrade')){window.addEventListener('pagehide',()=>sessionStorage.setItem('funding-reading',JSON.stringify(captureTableReading(root))));await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;}
window.fixtureReady=true;</script>`;
// The AI company lookup (/api/private-company-ai) answered by a stub: a saved copy per company, and a
// generated answer after a short delay — the popup must show the captured data first, then the AI reading.
const aiSaved=new Map(),aiPosts=[];let aiDelayMs=400;
const aiEntry=name=>({name,generatedAt:new Date().toISOString(),model:'global.anthropic.claude-sonnet-5',
  profile:{description:`${name} runs an <b>online</b> clinic network for small Indian towns.`,businessModel:'B2C: patients pay per consultation.',customers:'Families in tier-2 towns',sector:'Healthtech',subsector:null,founded:'2021',headquarters:'Pune',founders:[],
    highlights:[{text:'Raised a seed round to add 40 clinics.',sources:[2]}],
    peers:[{name:'Practo',kind:'private',country:'India',whatTheyDo:'Doctor booking app',whySimilar:'Online consultations'},{name:'Apollo Hospitals',kind:'listed',country:'India',whatTheyDo:'Hospital chain with tele-health',whySimilar:'Same patients'},{name:'Teladoc',kind:'global',country:'US',whatTheyDo:'Virtual care',whySimilar:'Same model abroad'}],
    basis:{description:[1],businessModel:[],peers:[]},confidence:'medium'},
  sources:[{n:1,kind:'website',title:`${name} — clinics`,url:'https://fixture0.in/',publisher:'fixture0.in',date:''},{n:2,kind:'news',title:`${name} raises seed`,url:'https://news.example/1',publisher:'Inc42',date:'2026-12-01'}],
  grounding:{news:1,website:1,round:1}});
=======
import {watchWorkerChanges} from '/js/core/app-updates.js';import {enterView,captureTableReading} from '/js/core/view-reading.js';
const root=document.querySelector('#root'),saved=JSON.parse(sessionStorage.getItem('funding-reading')||'null');
enterView({root,key:'funding-fixture',preset:saved?{reading:saved}:null});
window.fixture={tab,feed};tab.render({root,scope:'universe'});
if(location.search.includes('worker-upgrade')){watchWorkerChanges(navigator.serviceWorker,()=>{sessionStorage.setItem('funding-reading',JSON.stringify(captureTableReading(root)));location.reload();});await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;}
window.fixtureReady=true;</script>`;
>>>>>>> theirs
const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  res.setHeader('cache-control','no-cache');
  if(pathname==='/'||pathname==='/index.html'){res.setHeader('content-type','text/html');res.end(html);return;}
<<<<<<< ours
  if(pathname==='/data/portfolio-companies.json'){res.setHeader('content-type','application/json');res.end(JSON.stringify({holdings:[],privateCompanies}));return;}
  if(pathname==='/sdk-fixture.js'){res.setHeader('content-type','text/javascript');res.end('/* fixture */');return;}
  if(pathname==='/data/private-company-profiles.json'){res.setHeader('content-type','application/json');if(profilesUnavailable){res.writeHead(503);res.end('{}');}else res.end(JSON.stringify(profileFile));return;}
  if(pathname==='/api/private-company-ai'){res.setHeader('content-type','application/json');
    if(req.method==='GET'){const name=new URL(req.url,'http://localhost').searchParams.get('name');const entry=aiSaved.get(name.toLowerCase())||null;res.end(JSON.stringify({ok:true,configured:true,entry,generating:false}));return;}
    let body='';req.on('data',c=>body+=c);req.on('end',()=>{const input=JSON.parse(body||'{}');aiPosts.push(input);const entry=aiEntry(input.name);setTimeout(()=>{aiSaved.set(input.name.toLowerCase(),entry);res.end(JSON.stringify({ok:true,generated:true,entry}));},aiDelayMs);});return;}
  if(pathname==='/api/private-deals/refresh'&&req.method==='POST'){dealDispatches++;res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,dispatched:true,reason:'dispatched'}));return;}
  if(pathname==='/data/private-sector-news.json'){res.setHeader('content-type','application/json');res.end(JSON.stringify(sectorNewsFile));return;}
  if(pathname==='/data/private-deals.json'){res.setHeader('content-type','application/json');res.end(JSON.stringify(newsDeals));return;}
=======
  if(pathname==='/data/portfolio-companies.json'){res.setHeader('content-type','application/json');res.end(JSON.stringify({holdings}));return;}
  if(pathname==='/sdk-fixture.js'){res.setHeader('content-type','text/javascript');res.end('/* fixture */');return;}
>>>>>>> theirs
  if(pathname==='/data/private-market-news.json'){reads++;res.setHeader('content-type','application/json');if(unavailable){res.writeHead(503);res.end('{}');}else res.end(JSON.stringify(capture));return;}
  const path=resolve(root,`.${pathname}`);if(!path.startsWith(root+sep)){res.writeHead(404);res.end();return;}
  try{let body=readFileSync(path);
    if(pathname==='/sw.js'){body=body.toString().replace(/const MUNSHOT_SDK = .*;/,"const MUNSHOT_SDK = new URL('/sdk-fixture.js', self.location).href;");if(legacy)body=body.replace(/const CACHE_NAME = .*;/,'const CACHE_NAME = `${CACHE_PREFIX}before-funding-round-types`;');}
    if(legacy&&pathname==='/js/tabs/private-market-news.js')body=body.toString().replace('fundingRoundFilter(rows)',"options('round','Round types')");
    res.setHeader('content-type',{'.js':'text/javascript','.css':'text/css','.json':'application/json'}[extname(path)]||'text/plain');res.end(body);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const origin=`http://127.0.0.1:${server.address().port}`,browser=await chromium.launch({downloadsPath:output,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
try{
  const warm=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),returning=await warm.newPage(),warmErrors=[];
  returning.on('pageerror',error=>warmErrors.push(error.message));
  await warm.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await returning.goto(origin+'/?worker-upgrade');await returning.waitForFunction(()=>window.fixtureReady&&navigator.serviceWorker.controller);
  await returning.reload();await returning.waitForFunction(()=>window.fixtureReady);
  const warmRounds=returning.getByRole('combobox',{name:'Round types',exact:true});
  await warmRounds.selectOption('Seed funding');assert((await warmRounds.locator('option').allTextContents()).includes('$1 Mn'),'Warm the actual prior dropdown with erroneous amount options');
<<<<<<< ours
  legacy=false;await returnAfterWorkerUpdate(returning);
=======
  legacy=false;await returning.evaluate(async()=>{await(await navigator.serviceWorker.getRegistration()).update();});
>>>>>>> theirs
  try { await returning.waitForFunction(()=>document.querySelector('[aria-label="Round types"]')?.value==='Seed'); }
  catch(error) {
    const state=await returning.evaluate(async()=>({ready:window.fixtureReady,reading:sessionStorage.getItem('funding-reading'),selects:[...document.querySelectorAll('select')].map(s=>({label:s.getAttribute('aria-label'),value:s.value,options:[...s.options].map(o=>o.value)})),caches:await caches.keys(),workers:(await navigator.serviceWorker.getRegistrations()).map(r=>({active:r.active?.state,waiting:r.waiting?.state,installing:r.installing?.state}))}));
    writeFileSync(resolve(output,'upgrade-failure.json'),JSON.stringify({state,warmErrors},null,2));
    await returning.screenshot({path:resolve(output,'upgrade-failure.png'),fullPage:true});console.error(JSON.stringify({state,warmErrors}));throw error;
  }
  assert.equal(await returning.locator('tbody tr[data-row-key]').count(),2,'A returning raw Seed selection migrates to the whole Seed group');
  assert.deepEqual(await warmRounds.locator('option').allTextContents(),['All round types','Seed','Pre-Series A','Series A','Debt','Unspecified']);
  assert(!(await returning.evaluate(()=>caches.keys())).some(key=>key.includes('before-funding-round-types')));
  await returning.evaluate(()=>{window.exportedRows=[];window.ExcelJS={Workbook:class{constructor(){this.xlsx={writeBuffer:async()=>new Uint8Array([1])};}addWorksheet(){const records=new Map();return {getRow:i=>{if(!records.has(i))records.set(i,{});return records.get(i);},getColumn:()=>({}),addRow:row=>window.exportedRows.push(row)};}}};});
  await Promise.all([returning.waitForEvent('download'),returning.getByRole('button',{name:'Export Excel',exact:true}).click()]);
  const exported=await returning.evaluate(()=>window.exportedRows);assert.deepEqual(exported.map(row=>row.round).sort(),['Seed Round','Seed funding']);assert(exported.every(row=>row.amount==='$11.4 Mn *'),'Grouped export preserves original values and funding footnotes');
  await returning.screenshot({path:resolve(output,'round-types-upgrade.png'),fullPage:true});assert.deepEqual(warmErrors,[]);await warm.close();
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
<<<<<<< ours
  dealDispatches=0; // earlier pages each start their own; this page must start exactly one
  await page.clock.install({time:new Date(capture.generatedAt)});
  await page.goto(origin);await page.getByRole('heading',{name:'Funding rounds',exact:true}).waitFor();
=======
  await page.clock.install({time:new Date(capture.generatedAt)});
  await page.goto(origin);await page.getByRole('heading',{name:'Private Market',exact:true}).waitFor();
>>>>>>> theirs
  await page.waitForFunction(()=>document.querySelector('[data-table-count]')?.textContent.includes('499')||document.querySelector('main')?.textContent.includes('499 of 500'));
  assert.equal(await page.locator('[data-watch-toggle]').count(),0);
  assert(await page.locator('tbody tr[data-row-key]').count()<100,'Shared table bounds mounted rows');
  const headers=(await page.locator('thead th').allTextContents()).map(text=>text.replace(/[▴▾]/g,'').trim());
  assert(!headers.includes('CMP')&&!headers.includes('Market cap'),'Private funding retains its funding fields without listed-equity market columns');
  assert(headers.includes('Round size')&&headers.includes('Round type'),'Funding size and round remain visible');
  assert.equal((await page.locator(`[data-row-key="${capture.deals[0].id}"] td`).nth(headers.indexOf('Round size')).innerText()).trim(),'$11.4 Mn *','Original funding amount and footnote marker remain intact');
<<<<<<< ours
  const folded=page.locator(`[data-row-key="${capture.deals[5].id}"]`);
  assert.match(await folded.innerText(),/Entrackr/,'A second publisher reporting the same round folds into the one row');
  assert.match(await folded.innerText(),/Sources differ/,'A disagreement between sources is shown, not hidden');
  assert.equal((await folded.locator('td').nth(headers.indexOf('Round size')).innerText()).trim(),'$11.4 Mn *','The more credible source (Inc42 table) supplies the shown size');
  await page.waitForFunction(()=>document.querySelector('main')?.textContent.includes('fetching the latest now'));
  assert.equal(dealDispatches,1,'A stale publisher capture starts exactly one collection from the open tab');
  newsDeals.generatedAt=capture.generatedAt;await page.clock.fastForward(61000);
  await page.waitForFunction(()=>!document.querySelector('main')?.textContent.includes('fetching the latest now'));
  assert.equal(dealDispatches,1,'A fresh capture lands and starts nothing more');
=======
>>>>>>> theirs
  const rounds=page.getByRole('combobox',{name:'Round types',exact:true});
  await rounds.selectOption('Seed');assert.equal(await page.locator('tbody tr[data-row-key]').count(),2);
  await rounds.selectOption('Unspecified');assert.equal(await page.locator('tbody tr[data-row-key]').count(),2,'Misplaced amount and investor text remain reachable without invalid options');
  await rounds.selectOption('Series A');assert.match(await page.locator('main').innerText(),/491 of 500/,'Series sub-rounds and footnotes match one canonical group');
  await rounds.selectOption('all');assert.match(await page.locator('main').innerText(),/499 of 500/,'All keeps every observation in the selected period');
<<<<<<< ours
  await page.getByText('Fixture Company 0',{exact:true}).click();
  // THE COMPANY POPUP (9 Dec 2026): centred, the captured data at once, then the AI reading (stubbed).
  const card=page.locator('#modal-content [data-pcp]');
  await card.waitFor();
  assert.equal(await page.locator('#drill-overlay.is-open').count(),0,'the company opens in a centred popup, not the side panel');
  assert.match(await card.textContent(),/Mix of equity and debt/,'the captured record is in the popup');
  // While the AI runs, the scraped description shows (escaped) and the AI box says what it is doing.
  await card.getByText('Fixture Company 0 builds <b>software</b> for clinics across India.',{exact:true}).waitFor();
  assert.match(await card.locator('[data-pcp-about]').innerText(),/Claude is reading/,'the lookup is visible while it runs');
  assert.doesNotMatch(await card.innerText(),/No description found/,'never "No description found"');
  // The AI reading lands: description, business model, competitors table, sources — all escaped text.
  await card.locator('[data-pcp-about]',{hasText:'online'}).waitFor();
  assert.equal(await card.locator('b').count(),0,'AI text is text, never markup');
  assert.match(await card.locator('[data-pcp-about]').innerText(),/AI READING[\s\S]*clinic network[\s\S]*Business model[\s\S]*patients pay/i);
  assert.equal(await card.locator('[data-pcp-peers] tbody tr').count(),3,'competitors are a table');
  assert.match(await card.locator('[data-pcp-peers]').innerText(),/Practo[\s\S]*Private[\s\S]*Apollo Hospitals[\s\S]*Listed[\s\S]*Teladoc[\s\S]*Global/);
  assert.equal(aiPosts.length,1,'opening the popup runs one lookup');
  assert.equal(aiPosts[0].context.deals.length>=1,true,'the captured rounds go with the request');
  assert.equal(aiPosts[0].force,false);
  // The big Refresh runs it again, forced.
  await card.locator('[data-pcp-refresh]').click();
  await page.waitForFunction(()=>!document.querySelector('[data-pcp-refresh]')?.disabled);
  assert.equal(aiPosts.length,2);assert.equal(aiPosts[1].force,true,'Refresh forces a fresh lookup');
  // Captured data: rounds as a table, captured peers, sector news.
  assert.equal(await card.locator('[data-company-round]').count(),1);
  assert.match(await card.innerText(),/Healthtech/);
  const peers=card.locator('[data-company-peers]');
  assert.match(await peers.innerText(),/Also raising in Healthtech/i);
  assert.equal(await peers.locator('[data-peer]').count(),8,'the closest eight captured peers are listed');
  assert.doesNotMatch(await peers.innerText(),/Fixture Company 0\b/,'the company is not its own peer');
  const sn=card.locator('[data-company-sector-news]');
  await sn.locator('[data-sector-news-item]').first().waitFor();
  assert.match(await sn.innerText(),/Healthtech · 2 headlines in 30 days/);
  assert.equal(await sn.locator('b').count(),0,'a headline is text, never markup');
  await page.screenshot({path:resolve(output,'company-popup.png')});
  const firstPeer=await peers.locator('[data-peer]').first().innerText();
  await peers.locator('[data-peer]').first().click();
  await page.locator('#modal-content .pcp-title',{hasText:firstPeer}).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('#modal-overlay.is-open'));
  // A second open of the same company reads the saved answer and does not pay again.
  await page.getByText('Fixture Company 0',{exact:true}).click();
  await page.locator('#modal-content [data-pcp-about]',{hasText:'clinic network'}).waitFor();
  assert.equal(aiPosts.filter(p=>p.name==='Fixture Company 0').length,2,'a saved, fresh answer is not regenerated on open');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('#modal-overlay.is-open'));
  // Sector news is its own Private Market tab (founder, 9 Dec 2026): no Show/Hide toggle; it follows the
  // scope and lists the chosen sector's headlines.
  assert.equal(await page.locator('[data-sector-news-toggle], [data-fund-toggle]').count(),0,'no Show/Hide toggles remain');
  assert.equal(await page.locator('[data-sector-news]').count(),0,'Funding rounds does not carry the sector news panel');
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.renderSection('news',{root:document.querySelector('#root'),scope:'universe'});});
  await page.getByRole('heading',{name:'Sector news',exact:true}).waitFor();
  assert.equal(await page.locator('[data-table-scroll]').count(),0,'the Sector news tab is the news alone, not the deals table');
  const pickSector=async(x)=>{const d=page.locator('[data-sector-news-select]');if(!(await d.evaluate(e=>e.open)))await d.locator('summary').click();await d.locator(`[data-sector-news-box][value="${x}"]`).check();};const allSectors=async()=>{const d=page.locator('[data-sector-news-select]');if(!(await d.evaluate(e=>e.open)))await d.locator('summary').click();await d.locator('[data-sector-news-all]').check();};
  await allSectors();
  await pickSector('Healthtech');
  assert.equal(await page.locator('[data-sector-news] [data-sector-news-item]').count(),2);
  assert.match(await page.locator('[data-sector-news-select] summary').innerText(),/Sector: Healthtech/);
  assert.match(await page.locator('[data-sector-news] thead').innerText(),/Date\s+Headline\s+Sector\s+Source/i,'the headlines are a table');
  assert.equal(await page.locator('[data-sector-news] [data-sector-news-item] b').count(),0,'escaped headline');
  // A newer sector-news capture reaches an open page on return to it (and on the 5-minute tick and
  // Refresh), not only on the first read.
  sectorNewsFile.newsCapturedAt='2026-12-07T11:00:00Z';sectorNewsFile.generatedAt='2026-12-07T11:01:00Z';
  sectorNewsFile.sectors.Healthtech={count:3,items:[{id:'h3',title:'Diagnostics chain opens new labs',url:'https://example.com/h3',publisher:'Mint',at:'2026-12-07T09:00:00Z',term:'diagnostics'},...sectorNewsFile.sectors.Healthtech.items]};
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(()=>document.querySelectorAll('[data-sector-news] [data-sector-news-item]').length===3,null,{timeout:10000});
  assert.match(await page.locator('[data-sector-news]').innerText(),/Diagnostics chain opens new labs/,'the newer capture is shown without a reload');
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.render({root:document.querySelector('#root'),scope:'universe'});});
  assert.equal(await page.locator('[data-sector-news]').count(),0,'Funding rounds shows the deals, not the news');
  // A company the daily collection found no description for still gets one: the AI lookup (never
  // "No description found"), and one with no scraped profile at all the same.
  for(const name of ['Fixture Company 2','Fixture Company 1']){
    await page.getByText(name,{exact:true}).click();
    await page.locator('#modal-content [data-pcp-about]',{hasText:'clinic network'}).waitFor();
    assert.doesNotMatch(await page.locator('#modal-content [data-pcp]').innerText(),/No description found|Not looked up yet/,`${name}: never an empty description`);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#modal-overlay.is-open'));
  }
=======
  await page.getByText('Fixture Company 0',{exact:true}).click();assert((await page.locator('#drill-content').textContent()).includes('Mix of equity and debt'));
  await page.keyboard.press('Escape');
>>>>>>> theirs
  const period=page.getByRole('combobox',{name:'Funding period',exact:true});await period.selectOption('all');
  const search=page.getByPlaceholder('Search company, investor, sector or round...');await search.fill('Older History Investor');
  await page.getByText('Fixture Company 499',{exact:true}).waitFor();
  assert.equal(await page.locator('tbody tr[data-row-key]').count(),1,'Search reaches retained history beyond mounted rows');
<<<<<<< ours
  await search.fill('');
  // From–To on the deal's own funding date: rows, the count and the export follow one value.
  assert.deepEqual(await period.locator('option').evaluateAll(o=>o.map(x=>x.value)),['latest','1m','3m','6m','12m','all'],'Quick picks replace the roundup-year list');
  const from=page.getByLabel('Funding from',{exact:true}),to=page.getByLabel('Funding to',{exact:true});
  await from.fill('2019-12-01');await to.fill('2020-02-01');
  assert.equal(await period.inputValue(),'range:2019-12-01:2020-02-01','A typed range becomes the period');
  assert.equal(await page.locator('tbody tr[data-row-key]').count(),1);assert.match(await page.locator('main').innerText(),/1 of 500/,'The count follows the range');
  await page.evaluate(()=>{window.exportedRows=[];window.ExcelJS={Workbook:class{constructor(){this.xlsx={writeBuffer:async()=>new Uint8Array([1])};}addWorksheet(){const records=new Map();return {getRow:i=>{if(!records.has(i))records.set(i,{});return records.get(i);},getColumn:()=>({}),addRow:row=>window.exportedRows.push(row)};}}};});
  await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export Excel',exact:true}).click()]);
  assert.deepEqual(await page.evaluate(()=>window.exportedRows.map(r=>r.company)),['Fixture Company 499'],'The export follows the range');
  await page.evaluate(()=>window.fixture.tab.render({root:document.querySelector('#root'),scope:'universe'}));
  assert.equal(await period.inputValue(),'range:2019-12-01:2020-02-01','A repaint keeps the range');assert.equal(await from.inputValue(),'2019-12-01');
  await to.fill('2026-10-01');await from.fill('2026-10-20');
  assert.equal(await period.inputValue(),'range:2026-10-01:2026-10-20','Reversed ends are swapped');assert.equal(await from.inputValue(),'2026-10-01');
  assert.match(await page.locator('main').innerText(),/499 of 500/);
  await period.selectOption('12m');assert(await from.inputValue(),'A quick pick shows its own From date');assert.match(await page.locator('main').innerText(),/499 of 500/);
  await period.selectOption('all');assert.equal(await from.inputValue(),'');
  await period.selectOption('latest');
  // A4: several sectors at once, through one filter value the table, count and export all read.
  await page.locator('[data-sector-pick]').click();const box=v=>page.locator(`[data-sector-menu] input[value="${v}"]`);
  await box('AI').check();await box('Healthtech').check();await page.locator('[data-sector-apply]').click();
  assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),'sectors:AI|Healthtech','Several sectors are one filter value');
  assert.match(await page.locator('main').innerText(),/499 of 500/,'AI + Healthtech keep every latest row');
  await page.locator('[data-sector-pick]').click();assert(await box('AI').isChecked(),'The picker reopens with the chosen sectors ticked');await box('Healthtech').uncheck();await page.locator('[data-sector-apply]').click();
  assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),'AI');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('all');
  // A5: sector → sub-sector. AI opens to its two sub-sectors; ticking one narrows to it alone, and the
  // AI box reads "some" (half-ticked) rather than all or none.
  await page.locator('[data-sector-pick]').click();
  const aiNode=page.locator('[data-sector-menu] [data-sector-node="AI"]');
  await aiNode.locator('[data-sector-expand]').click();
  assert.deepEqual((await aiNode.locator('[data-sub-row] span.truncate').allTextContents()).sort(),['AI infrastructure & Development','Application Layer'],'AI lists its own sub-sectors');
  assert.equal(await aiNode.locator('[data-sub-box]').count(),2,'AI has two sub-sectors');
  await box('AI › Application Layer').check();
  assert(await aiNode.locator('[data-sector-box]').evaluate(b=>b.indeterminate&&!b.checked),'one of two sub-sectors reads as "some"');
  await page.locator('[data-sector-apply]').click();
  assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),'AI › Application Layer','one sub-sector is the filter value');
  const subCount=await page.locator('main').innerText();
  assert.match(subCount,/\b125 of 500/,'only the Application Layer deals stay');
  // The find box: typing a sub-sector name shows its sector, opened to the match.
  await page.locator('[data-sector-pick]').click();
  await page.locator('[data-sector-find]').fill('infrastructure');
  assert(await aiNode.isVisible(),'AI stays for a matching sub-sector');
  assert(!(await page.locator('[data-sector-menu] [data-sector-node="Healthtech"]').isVisible()),'a sector with no match hides');
  assert(!(await aiNode.locator('[data-sub-box][value="AI › Application Layer"]').isVisible()),'a non-matching sub-sector really hides');
  // Healthtech's deals with no sub-sector are their own child, so its children add up to the sector.
  await page.locator('[data-sector-find]').fill('');
  const htNode=page.locator('[data-sector-menu] [data-sector-node="Healthtech"]');
  await htNode.locator('[data-sector-expand]').click();
  assert.deepEqual(await htNode.locator('[data-sub-row] span.truncate').allTextContents(),['Software','Not sub-classified'],'unfiled deals are their own child, listed last');
  // On a short window the picker's Clear / Show these row stays on screen (it used to run off the bottom).
  await page.locator('[data-sector-pick]').click();await page.setViewportSize({width:1440,height:560});
  await page.locator('[data-sector-pick]').click();await aiNode.locator('[data-sector-expand]').click();
  await page.locator('[data-sector-pick]').click();await page.locator('[data-sector-pick]').click();
  const applyBox=await page.locator('[data-sector-apply]').boundingBox(),pickBox=await page.locator('[data-sector-pick]').boundingBox();
  assert(applyBox&&applyBox.y>=0&&applyBox.y+applyBox.height<=560,`Show these is inside the window (button at ${pickBox?.y}, Show these ${applyBox?.y}–${applyBox&&applyBox.y+applyBox.height})`);
  await page.setViewportSize({width:1440,height:1000});
  // Ticking the whole sector takes all of it again.
  await page.locator('[data-sector-find]').fill('');await aiNode.locator('[data-sector-box]').check();
  assert.equal(await aiNode.locator('[data-sub-box]:checked').count(),2,'ticking the sector ticks its sub-sectors');
  await page.locator('[data-sector-apply]').click();
  assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),'AI','a whole sector is one sector');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('all');
  // B2: funding by sector, quarter by quarter. Opens on request, stacks each quarter by sector, and a
  // click on a piece narrows the table to that sector and quarter.
  assert.equal(await page.locator('[data-fund-chart]').count(),0,'the chart lives on its own tab, not on Funding rounds');
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.renderSection('sectors',{root:document.querySelector('#root'),scope:'universe'});});
  await page.getByRole('heading',{name:'Funding by sector',exact:true}).waitFor();
  await page.locator('[data-fund-chart] svg').waitFor();
  assert(await page.locator('[data-fund-piece][data-sector="AI"]').count()>=1,'AI has a bar piece');
  assert.doesNotMatch(await page.locator('[data-fund-chart]').innerText(),/funding rounds filed under a sector/,'the long counting note is not printed on the chart');
  await page.locator('[data-fund-how]').click();
  assert.match(await page.locator('#modal-content').innerText(),/US dollars/,'"How this is counted" says only dollars are added');
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('#modal-overlay.is-open'));
  await page.locator('[data-fund-measure="count"]').click();
  assert.equal(await page.locator('[data-fund-measure="count"]').getAttribute('aria-pressed'),'true','the measure switch holds');
  await page.locator('[data-fund-piece][data-sector="AI"]').last().click();
  assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),'AI','a click narrows to the sector');
  assert.match(await page.getByRole('combobox',{name:'Funding period'}).inputValue(),/^range:2026-10-01:2026-12-31$/,'and to its quarter');
  assert.match(await page.locator('main').innerText(),/\b249 of 500/,'the table shows that sector and quarter');
  assert.equal(await page.getByRole('combobox',{name:'Deal types'}).inputValue(),'announced-funding','the drill-down counts what the chart counts: announced funding rounds only');
  // An "Other sectors" piece narrows to the sectors it groups, not to the sector chosen before it.
  const ht=await page.locator('[data-fund-legend]').evaluateAll(b=>b.map(x=>x.dataset.sector).find(x=>x!=='AI'));
  await page.locator('[data-fund-chart] svg').evaluate((svg,ht)=>{const r=document.createElementNS('http://www.w3.org/2000/svg','rect');r.setAttribute('data-fund-piece','');r.setAttribute('data-sector','Other sectors');r.setAttribute('data-quarter','2026-Q4');r.setAttribute('data-sectors',JSON.stringify([ht]));r.setAttribute('width','40');r.setAttribute('height','40');svg.appendChild(r);},ht);
  await page.locator('[data-fund-piece][data-sector="Other sectors"]').dispatchEvent('click');
  assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),ht,'an Other piece narrows to its grouped sectors');
  assert.match(await page.locator('main').innerText(),/\b250 of 500/,'the table shows the grouped sectors only');
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.render({root:document.querySelector('#root'),scope:'universe'});});
  assert.equal(await page.locator('[data-fund-chart]').count(),0,'Funding rounds carries no chart');
  await page.getByRole('combobox',{name:'Deal types'}).selectOption('all');
  await page.getByRole('combobox',{name:'Funding period'}).selectOption('latest');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('all');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('AI');await rounds.selectOption('Series A');await search.fill('Fixture Investor');
  // The 5-minute tick reaches the source through load(), which joins a read already in flight. A
  // read begun by an earlier focus check could still be carrying the previous capture when the tick
  // fires, and the next tick is five fake minutes of real time away. Settle it before the change.
  const settleFundingRead=()=>page.evaluate(()=>window.fixture.feed.load());
  await settleFundingRead();
=======
  await search.fill('');await period.selectOption('latest');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('AI');await rounds.selectOption('Series A');await search.fill('Fixture Investor');
>>>>>>> theirs
  capture={...capture,generatedAt:new Date(Date.parse(capture.generatedAt)+60000).toISOString(),deals:[...capture.deals,{...row(500,'Series A2'),sector:'AI'}]};
  await page.clock.fastForward(5*60000);await page.waitForFunction(()=>window.fixture.feed.rows().length===501);
  assert.equal(await search.inputValue(),'Fixture Investor');assert.equal(await page.getByRole('combobox',{name:'Sectors',exact:true}).inputValue(),'AI');
  assert.equal(await rounds.inputValue(),'Series A','Grouped selection survives new source aliases');
  assert.equal(await search.evaluate(el=>document.activeElement===el),true,'Incoming captures retain active search focus');
  await page.clock.fastForward(13*3600000);await page.getByText('Source check overdue',{exact:true}).waitFor();
  assert.equal(await search.inputValue(),'Fixture Investor','An unchanged publication still ages its source freshness');
<<<<<<< ours
  await settleFundingRead();unavailable=true;await page.clock.fastForward(5*60000);await page.waitForFunction(()=>!!window.fixture.feed.meta().readError);assert.equal(await search.inputValue(),'Fixture Investor');assert(await page.locator('tbody tr[data-row-key]').count()>0);
  await page.getByRole('button',{name:'Sources & coverage'}).click();assert((await page.locator('#modal-content').textContent()).includes('Saved rows remain readable'));
=======
  unavailable=true;await page.clock.fastForward(5*60000);await page.waitForFunction(()=>!!window.fixture.feed.meta().readError);assert.equal(await search.inputValue(),'Fixture Investor');assert(await page.locator('tbody tr[data-row-key]').count()>0);
  await page.getByRole('button',{name:'Coverage & source notes'}).click();assert((await page.locator('#modal-content').textContent()).includes('Saved rows remain readable'));
>>>>>>> theirs
  await page.keyboard.press('Escape');
  await page.reload();await page.waitForFunction(()=>window.fixture?.feed.rows().length===501 && !!window.fixture.feed.meta().readError);
  assert(await page.locator('tbody tr[data-row-key]').count()>0,'IndexedDB preserves captured history across an offline reload');
  unavailable=false;await page.evaluate(()=>window.fixture.feed.refresh());
  await page.getByPlaceholder('Search company, investor, sector or round...').fill('Fixture Investor');
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.render({root:document.querySelector('#root'),scope:'portfolio'});});
<<<<<<< ours
  await page.getByRole('heading',{name:'Funding rounds',exact:true}).waitFor();assert.equal(await search.inputValue(),'Fixture Investor');
=======
  await page.getByRole('heading',{name:'Private Market',exact:true}).waitFor();assert.equal(await search.inputValue(),'Fixture Investor');
>>>>>>> theirs
  // Portfolio is the family's own private companies, matched by exact name, labelled on the row.
  await page.getByText('Family holding',{exact:true}).waitFor();
  await page.getByText('Family holding · Fixture Brand').waitFor();
  assert.equal(await page.getByText('Family holding · Fixture Company 3').count(),0,'A row named as the holding is not named twice');
  assert.deepEqual((await page.locator('tbody tr[data-row-key]').evaluateAll(rows=>rows.map(r=>r.dataset.rowKey))).sort(),[capture.deals[3].id,capture.deals[7].id],'Portfolio keeps only the family companies, a legal-name match joining its brand');
  assert.equal(await page.getByRole('combobox',{name:'Funding period',exact:true}).inputValue(),'all','Portfolio opens on all captured history');
<<<<<<< ours
  assert.match(await page.locator('main').innerText(),/2 of 4 family private companies have a captured round/,'The denominator names every private company');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('all');await rounds.selectOption('all');await search.fill('');
  assert.equal(await page.locator('tbody tr[data-row-key]').count(),2,'Clearing every filter still shows only the family companies');
  assert(!(await page.locator('main').innerText()).includes('Fixture Company 30'),'Exact names only: no prefix match');
  // B3: under Portfolio the sector-news panel places every family company — its deal's sector, else
  // the reviewed list — names the companies under the chosen sector, and names the ones with none.
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.renderSection('news',{root:document.querySelector('#root'),scope:'portfolio'});});
  await page.locator('[data-sector-news-select]').waitFor();
  assert.deepEqual(await page.locator('[data-sector-news-box]').evaluateAll(b=>b.map(x=>x.value)),['AI','Healthtech'],'Portfolio offers the family companies\' sectors, most companies first');
  await allSectors();
  assert.match(await page.locator('[data-sector-news-companies]').innerText(),/AI\s+Fixture Brand, Fixture Company 3/);
  assert.match(await page.locator('[data-sector-news-companies]').innerText(),/Healthtech\s+Integris Medtech/,'a company with no captured round gets its reviewed sector');
  await pickSector('Healthtech');
  assert.equal(await page.locator('[data-sector-news] [data-sector-news-item]').count(),3,'and that sector\'s headlines');
  assert.doesNotMatch(await page.locator('[data-sector-news-companies]').innerText(),/Fixture Brand/,'only the chosen sectors are listed');
  await pickSector('AI');
  assert.match(await page.locator('[data-sector-news-select] summary').innerText(),/AI, Healthtech|Healthtech, AI/,'several sectors at once');
  assert.match(await page.locator('[data-sector-news-unknown]').innerText(),/Not known\s+Unfunded Holding/);
  // The denominator is reachable (the count line's own title), not written out on the page.
  assert.match(await page.locator('[data-sector-news] [title*="known sector"]').first().getAttribute('title'),/3 of 4 family companies have a known sector/);
  assert.doesNotMatch(await page.locator('[data-sector-news]').innerText(),/known sector|Headlines that carry/,'no method sentence is printed in the panel');
=======
  assert.match(await page.locator('main').innerText(),/2 of 3 have a captured round/,'The denominator names every private company, never warrants or a listed line');
  await page.getByRole('combobox',{name:'Sectors',exact:true}).selectOption('all');await rounds.selectOption('all');await search.fill('');
  assert.equal(await page.locator('tbody tr[data-row-key]').count(),2,'Clearing every filter still shows only the family companies');
  assert(!(await page.locator('main').innerText()).includes('Fixture Company 30'),'Exact names only: no prefix match');
  assert(!(await page.locator('main').innerText()).includes('Fixture Company 5'),'Warrants on a listed company are not a private company');
>>>>>>> theirs
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.render({root:document.querySelector('#root'),scope:'watchlist'});});
  await page.getByText('None of your watchlist companies appears in the captured funding records.').waitFor();
  await page.evaluate(()=>{window.fixture.tab.destroy();window.fixture.tab.render({root:document.querySelector('#root'),scope:'universe'});});
  await page.waitForFunction(()=>document.querySelectorAll('tbody tr[data-row-key]').length>2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'Wide funding columns stay inside their scroller');
  mkdirSync('.cache/private-market',{recursive:true});await page.screenshot({path:'.cache/private-market/reader-light.png',fullPage:true});
  await page.emulateMedia({colorScheme:'dark'});await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.screenshot({path:'.cache/private-market/reader-dark.png',fullPage:true});
<<<<<<< ours
  assert.deepEqual(errors,[]);assert(reads>=4);console.log('PASS private funding browser: canonical round options, native warm-worker upgrade and saved-filter migration, exact grouped export, raw amount/footnotes, complete retained rows, filters/focus across arrivals and failures, source coverage and contained table.');
=======
  assert.deepEqual(errors,[]);assert(reads>=4);console.log('PASS private funding browser: canonical round options, native warm-worker upgrade and saved-filter migration, exact grouped export, raw amount/footnotes, complete retained rows, filters/focus across arrivals and failures, Portfolio/Watchlist/Universe scope by exact name, source coverage and contained table.');
>>>>>>> theirs
}finally{await browser.close();await new Promise(done=>server.close(done));}
