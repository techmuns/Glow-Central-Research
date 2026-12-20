// /api/mutual-funds within the Workers Free plan's limits.
//
// On 19 December 2026 (16:09–16:11 IST) the route answered Cloudflare error 1102,
// "Worker exceeded resource limits". Every page of a 1,500-company walk decrypted,
// unzipped and parsed the WHOLE public index again (measured ~47 ms of CPU a page
// against the Free plan's 10 ms), and seven pages in flight held seven parsed copies
// (~70-94 MB of the 128 MB an isolate may use). This suite holds the fix to its
// rules: one decode per isolate, shared by concurrent pages; byte-identical answers;
// private files never shared; a changed or corrupt file never answered from memory;
// and a page kept at the edge only for as long as it provably stays the same.
// Offline: no Worker, no network.
import assert from 'node:assert/strict';
import {MF_CHECK_MAX_AGE_MS} from '../public/js/data/mutual-funds-freshness.js';
import fs from 'node:fs';
import {readerKeys,encode64} from '../worker/mutual-funds-seal.mjs';
import {sealBackgroundView} from './lib/github-background-views.mjs';
import {sharedBackgroundViews} from '../worker/github-background-views.mjs';
import {releaseAsset,sharedReleaseAssets,pageStableFor,mfPageCode,MF_RELEASE} from '../worker/mutual-funds-github.mjs';
import {handleMutualFunds} from '../worker/mutual-funds.mjs';
import {MF_ORIGIN,coverageState} from '../worker/mutual-funds-model.mjs';
import {readableOwnership,SHARE_COUNT_MAX_AGE} from '../public/js/data/mutual-funds-ownership.js';

const repo='techmuns/Glow-Central-Research',secret='budget-fixture-reader-secret-123456789';
// A realistic universe: the committed sample repeated under distinct ISINs (~1,500 rows).
const sample=JSON.parse(fs.readFileSync('public/data/mutual-funds/index.json','utf8'));
const now=Date.now(),day=86400000,stamp=t=>new Date(t).toISOString();
const rows=[];
for(let n=0;n<1500;n++){
  const base=sample.rows[n%sample.rows.length],isin=`INE${String(n).padStart(5,'0')}A01${n%10}`;
  // Every row's share count is fresh except one that turns stale in ~10 minutes.
  const denominator=base.denominator?{...base.denominator,checkedAt:stamp(n===7?now-SHARE_COUNT_MAX_AGE+600000:now-day)}:null;
  rows.push({...base,isin,denominator,...(denominator?{quoteAt:undefined}:{})});
}
const amcs=sample.meta.amcs.map(a=>({...a,checkedAt:stamp(now-10*60000),lastAttemptAt:stamp(now-10*60000)}));
const index={meta:{...sample.meta,amcs},rows};
const keys=await readerKeys(secret),recipient={kid:keys.kid,publicKey:encode64(keys.publicKey)};
const seal=(value,name)=>sealBackgroundView(value,recipient,{repo,feature:'mutual-funds',name});
const pub=await seal(index,'mf-1-1-public-index.json'),priv=await seal({meta:index.meta,rows:rows.slice(0,3)},'mf-1-1-private-index.json');
const files=new Map([['mf-1-1-public-index.json',pub.bytes],['mf-1-1-private-index.json',priv.bytes]]);
files.set('head.json',(await seal({version:1,repo,delivery:'static-v1',publicIndex:'mf-1-1-public-index.json',privateIndex:'mf-1-1-private-index.json',
  files:{'mf-1-1-public-index.json':pub.hash,'mf-1-1-private-index.json':priv.hash},publicParts:{},privateParts:{}},'head.json')).bytes);
let assetReads=0;
const env={GH_REPO:repo,GH_DISPATCH_TOKEN:secret,CAPTURE_REGISTRY:{getByName(){throw Error('Prepared readers must not use Cloudflare SQL');}},
  ASSETS:{fetch:async request=>{assetReads++;const name=new URL(request.url).pathname.split('/').pop();return files.has(name)?new Response(files.get(name)):new Response(null,{status:404});}}};
// Count unpackings: every decode of a prepared file inflates through DecompressionStream.
const Native=globalThis.DecompressionStream;let inflations=0;
globalThis.DecompressionStream=class extends Native{constructor(...a){super(...a);inflations++;}};
const noNetwork=async()=>{throw Error('Readers must not use the network');};
const get=(query='',{headers={},edgeCache=null,environment=env}={})=>handleMutualFunds(new Request(`${MF_ORIGIN}/api/mutual-funds${query}`,{headers}),environment,{fetcher:noNetwork,edgeCache,authorise:async()=>({ok:true})});
const fresh=()=>{sharedBackgroundViews.clear();sharedReleaseAssets.clear();inflations=0;};

// The answer the route gave before the fix, built straight from the index.
const sorted=[...rows].sort((a,b)=>a.isin.localeCompare(b.isin));
const expected=(cursor,at)=>{const eligible=sorted.filter(r=>r.isin>cursor),page=eligible.slice(0,250);
  return {rows:page.map(r=>readableOwnership(r,at)),nextCursor:eligible.length>250?page.at(-1).isin:null};};

// 1. A whole walk unpacks the head and the index ONCE, and every page is exact.
fresh();
const walk=[];let cursor='',pages=0;
do{const response=await get(cursor?`?cursor=${cursor}`:'');assert.equal(response.status,200);const value=await response.json();
  const want=expected(cursor,Date.now());assert.deepEqual(value.rows,JSON.parse(JSON.stringify(want.rows)),`page ${pages+1} rows are unchanged`);
  assert.equal(value.nextCursor,want.nextCursor);assert.equal(value.meta.delivery,'static-assets');assert.equal(value.meta.health.state,coverageState(index.meta).state);
  walk.push(response.headers.get('etag'));cursor=value.nextCursor||'';pages++;}while(cursor);
assert.equal(pages,6);assert.equal(inflations,2,'A six-page walk unpacks the head and the public index once each, not once a page');
assert.equal(new Set(walk).size,pages,'Each page has its own ETag');

// 2. Seven pages in flight share ONE pending decode, so one parsed copy in memory.
fresh();
const cursors=['',...sorted.filter((_,i)=>i%250===249).map(r=>r.isin)].slice(0,7);
const concurrent=await Promise.all(cursors.map(c=>get(c?`?cursor=${c}`:'')));
assert(concurrent.every(r=>r.status===200));assert.equal(inflations,2,'Concurrent pages wait on one decode');

// 3. The ETag is stable, answers a 304, and follows the clock where the page does.
const first=await get();const tag=first.headers.get('etag');await first.body.cancel();
const again=await get();assert.equal(again.headers.get('etag'),tag);await again.body.cancel();
const cached=await get('',{headers:{'if-none-match':tag}});assert.equal(cached.status,304,'An unchanged page is answered with a 304');
const realNow=Date.now;
try {
  Date.now=()=>realNow()+11*60000; // Row 7's share count is now older than its limit.
  const later=await get();const value=await later.json();
  assert.notEqual(later.headers.get('etag'),tag,'A share count turning stale changes the ETag');
  assert.deepEqual(value.rows,JSON.parse(JSON.stringify(expected('',Date.now()).rows)),'and the page reads it as stale');
  assert(value.rows.some(r=>r.ownershipUnavailable==='stale-share-count'));
}finally{Date.now=realNow;}

// 4. A private read decrypts per request and is never shared or kept.
fresh();
const edge=new Map(),puts=[];
const edgeCache={match:async key=>{const hit=edge.get(key.url);return hit&&hit.until>Date.now()?new Response(hit.body,{headers:hit.headers}):undefined;},
  put:async(key,response)=>{const ttl=Number(/max-age=(\d+)/.exec(response.headers.get('cache-control'))?.[1]||0);puts.push({url:key.url,ttl});
    edge.set(key.url,{body:await response.text(),headers:Object.fromEntries(response.headers),until:Date.now()+ttl*1000});}};
const privately=await handleMutualFunds(new Request(`${MF_ORIGIN}/api/mutual-funds/private?isins=${rows[0].isin}`),env,{fetcher:noNetwork,edgeCache,authorise:async()=>({ok:true})});
assert.equal(privately.status,200);assert.match(privately.headers.get('cache-control'),/private.*no-store/);
assert(!sharedBackgroundViews.names().includes('mf-1-1-private-index.json'),'A decrypted private file is never shared between requests');
assert.equal(puts.length,0,'A private read is never kept at the edge');

// 5. A page is kept at the edge for as long as it provably stays the same, and a Worker
// copy started by a new deployment answers from it without unpacking the index.
fresh();
const kept=await get('?cursor='+cursors[2],{edgeCache});const keptBody=await kept.text();
assert.equal(puts.length,1);assert(puts[0].url.startsWith(`${MF_ORIGIN}/api/mutual-funds/page-cache?`),'The edge key belongs to this Worker');
assert(puts[0].url.includes(`code=${mfPageCode()}&`),'The edge key carries the page code\'s fingerprint, so an older page shape is never served');
assert(puts[0].ttl>=30&&puts[0].ttl<=300);
fresh();assetReads=0;
const reused=await get('?cursor='+cursors[2],{edgeCache});
assert.equal(reused.headers.get('x-sattva-cache'),'github-snapshot-edge');assert.equal(await reused.text(),keptBody,'The kept page is byte-identical');
assert.equal(reused.headers.get('etag'),kept.headers.get('etag'));
assert.equal(inflations,1,'A new Worker copy unpacks only the small head, never the index');
const notModified=await get('?cursor='+cursors[2],{edgeCache,headers:{'if-none-match':kept.headers.get('etag')}});assert.equal(notModified.status,304);
// The first page holds row 7, whose share count turns stale in ~10 minutes: at most 300 s.
fresh();await (await get('',{edgeCache})).text();assert.equal(puts.at(-1).ttl,300);
// An empty company scope answers no rows; it must never be kept as, or served for, the
// unscoped first page (or the reverse), whichever is asked first.
for(const order of [['?isins=',''],['','?isins='],['?isins=,',''],['?isins=&cursor='+cursors[2],'?cursor='+cursors[2]]]) {
  const own=new Map(),ownCache={match:async key=>{const hit=own.get(key.url);return hit?new Response(hit.body,{headers:hit.headers}):undefined;},
    put:async(key,response)=>own.set(key.url,{body:await response.text(),headers:Object.fromEntries(response.headers)})};
  fresh();const first=await (await get(order[0],{edgeCache:ownCache})).json();
  fresh();const second=await (await get(order[1],{edgeCache:ownCache})).json();
  const [scoped,open]=order[0].startsWith('?isins')?[first,second]:[second,first];
  assert.equal(scoped.rows.length,0,`${order} — the empty company scope has no rows`);
  assert(open.rows.length>0,`${order} — the unscoped page is not served the empty scope's answer`);
}
// A fund house whose last check reaches its limit within 20 s: kept for none of it. The limit
// follows the collector's timetable (mutual-funds-freshness.js): 26 hours from the 5th to the 25th
// (IST), when it moves with the clock; outside that the 25th's check stands until the 5th.
const inWindow=Date.parse('2026-12-10T06:00:00Z'),outside=Date.parse('2026-12-27T06:00:00Z');
const turnAt=t=>({...index.meta,amcs:index.meta.amcs.map((a,i)=>i?a:{...a,checkedAt:t,lastAttemptAt:t})});
assert.equal(pageStableFor(turnAt(stamp(inWindow-MF_CHECK_MAX_AGE_MS+20000)),sorted.slice(0,250),inWindow),0,'A page about to change is not kept');
assert.equal(pageStableFor(turnAt(stamp(Date.parse('2026-12-25T04:00:00Z'))),sorted.slice(0,250),outside),300,'Outside the daily window the 25th check does not turn');
assert.equal(pageStableFor(index.meta,sorted.slice(250,500),Date.now()),300);
assert.equal(pageStableFor(index.meta,[rows[7]],Date.now()),300,'Row 7 turns stale after the longest window');
assert.equal(pageStableFor(index.meta,[{...rows[7],denominator:{...rows[7].denominator,checkedAt:stamp(Date.now()-SHARE_COUNT_MAX_AGE+90000)}}],Date.now()),60,'A share count turning stale in 90 s keeps the page 60 s');

// 6. A changed file, a corrupt file or another reader key is never answered from memory.
fresh();await (await get()).text();
const original=files.get('mf-1-1-public-index.json');
files.set('mf-1-1-public-index.json',Buffer.from('{"corrupt":true}'));
assert.equal((await get()).status,503,'A corrupt index is refused although a shared copy exists');
files.set('mf-1-1-public-index.json',original);
assert.equal((await get('',{environment:{...env,GH_DISPATCH_TOKEN:secret+'-rotated'}})).status,503,'Another reader key never reuses a decode');
assert.equal((await get()).status,200);

// 7. The release fallback keeps one validated copy per asset and expected digest.
let downloads=0,valid=true;
const asset={id:42,name:'mf-1-1-public-index.json',browser_download_url:`https://github.com/${repo}/releases/download/${MF_RELEASE}/mf-1-1-public-index.json`};
const download=async()=>{downloads++;return Response.json({rows:[1,2,3]});};
const validate=async()=>{if(!valid)throw Error('Snapshot integrity failed');};
sharedReleaseAssets.clear();valid=false;
await assert.rejects(releaseAsset(asset,repo,{fetcher:download,edgeCache:null,validate,share:'digest-a'}));
valid=true;
assert.deepEqual(await releaseAsset(asset,repo,{fetcher:download,edgeCache:null,validate,share:'digest-a'}),{rows:[1,2,3]},'A failed validation is not kept');
await Promise.all([1,2,3].map(()=>releaseAsset(asset,repo,{fetcher:download,edgeCache:null,validate,share:'digest-a'})));
assert.equal(downloads,2,'One download serves every later and concurrent read of the same asset');
await releaseAsset(asset,repo,{fetcher:download,edgeCache:null,validate,share:'digest-b'});assert.equal(downloads,3,'A different expected digest is a different file');

globalThis.DecompressionStream=Native;
console.log('PASS mutual-funds Worker budget: one decode per isolate shared by concurrent pages, exact pages and ETags that follow the clock, private files never shared or kept, edge-kept pages only while provably unchanged, corrupt/rotated files refused');
