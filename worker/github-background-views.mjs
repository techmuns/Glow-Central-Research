import {boundedJson} from '../public/js/data/family-book-contract.js';
import {openForReader,decode64,hash} from './mutual-funds-seal.mjs';
import {mfRepo} from './mutual-funds-github.mjs';
const address=(repo,feature,name)=>`${repo}:github-prepared:${feature}:${name}:v1`;
const text=new TextDecoder();
async function boundedBytes(response,maxBytes) {
  if(!response.ok)throw Error(`Prepared view returned HTTP ${response.status}`);
  const reader=response.body?.getReader();if(!reader)throw Error('Prepared view was empty');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw Error('Prepared view exceeded its size limit');chunks.push(value);}}
  finally{reader.releaseLock?.();}
  const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.byteLength;}
  return bytes;
}
// Read the exact bytes this deployment serves. Their digest is the file's identity:
// it is checked against the manifest and keys the shared copy below.
async function preparedFile(env,origin,feature,name,expectedHash) {
  const response=await env.ASSETS.fetch(new Request(new URL(`/generated-views/${feature}/${name}`,origin)));
  if(response.status===404){await response.body?.cancel();return null;}
  const raw=await boundedBytes(response,8*1024*1024),digest=await hash(raw);
  let envelope=null;const parsed=()=>envelope??=JSON.parse(text.decode(raw));
  // The publisher writes JSON.stringify(envelope) verbatim, so the raw digest is the
  // published digest. Re-serialising is kept only as the older equivalent check.
  if(expectedHash&&digest!==expectedHash&&await hash(new TextEncoder().encode(JSON.stringify(parsed())))!==expectedHash)throw Error('Prepared file integrity failed');
  return {digest,envelope:parsed};
}
async function openEnvelope(env,feature,name,envelope) {
  const plain=await openForReader(envelope,env.GH_DISPATCH_TOKEN,address(mfRepo(env),feature,name));
  if(plain.byteLength>5*1024*1024)throw Error('Prepared envelope exceeds delivery budget');
  return plain;
}
const validAddress=(feature,name,maxBytes)=>/^[a-z][a-z0-9-]{1,30}$/.test(feature)&&/^[a-z0-9-]{1,180}\.json$/.test(name)&&Number.isSafeInteger(maxBytes)&&maxBytes>=1&&maxBytes<=8*1024*1024;
// Prepared encrypted files belong to static hosting. Background restart state
// never enters ASSETS. The calling API must authenticate private readers first.
export async function readBackgroundViewBytes(env,origin,feature,name,{maxBytes=5*1024*1024,expectedHash}={}) {
  if(!validAddress(feature,name,maxBytes))throw Error('Invalid prepared view address');
  if(!env.ASSETS)return null;
  const file=await preparedFile(env,origin,feature,name,expectedHash);
  return file?openEnvelope(env,feature,name,file.envelope()):null;
}
async function inflate(plain,maxBytes) {
  const packed=JSON.parse(text.decode(plain));
  if(packed.format!=='gzip-json'||typeof packed.gzip!=='string'||packed.gzip.length>7*1024*1024)throw Error('Invalid prepared compression');
  return boundedJson(new Response(new Response(decode64(packed.gzip)).body.pipeThrough(new DecompressionStream('gzip'))),maxBytes);
}
// ONE decoded copy per Worker isolate of a file that holds no private facts (a
// manifest, a public index or part). Decrypting, unzipping and parsing the
// 1,500-company public index costs several times the Free plan's 10 ms of CPU, and
// every page of a walk used to repeat it, concurrently, one copy each: error 1102,
// "Worker exceeded resource limits". The key is the digest of the served bytes, so
// a changed or corrupt file is never answered from here, and concurrent readers
// share one pending decode. Decrypted PRIVATE files are never shared. Callers
// receive the same object and must not modify it.
const shared=new Map(),SHARED_FILES=6;
export const sharedBackgroundViews={size:()=>shared.size,names:()=>[...shared.keys()].map(key=>key.split(':')[2]),clear:()=>shared.clear()};
export async function readBackgroundView(env,origin,feature,name,{maxBytes=5*1024*1024,expectedHash,share=false}={}) {
  if(!validAddress(feature,name,maxBytes))throw Error('Invalid prepared view address');
  if(!env.ASSETS)return null;
  const file=await preparedFile(env,origin,feature,name,expectedHash);
  if(!file)return null;
  if(!share)return inflate(await openEnvelope(env,feature,name,file.envelope()),maxBytes);
  // The reader key is part of the identity: a rotated key never reuses a decode.
  const reader=await hash(new TextEncoder().encode(String(env.GH_DISPATCH_TOKEN||'')));
  const key=`${mfRepo(env)}:${feature}:${name}:${maxBytes}:${file.digest}:${reader}`;
  let pending=shared.get(key);
  if(pending){shared.delete(key);shared.set(key,pending);} // Least recently read leaves first.
  else {
    pending=(async()=>inflate(await openEnvelope(env,feature,name,file.envelope()),maxBytes))();
    if(shared.size>=SHARED_FILES)shared.delete(shared.keys().next().value);
    shared.set(key,pending);
    pending.catch(()=>{if(shared.get(key)===pending)shared.delete(key);});
  }
  return pending;
}
