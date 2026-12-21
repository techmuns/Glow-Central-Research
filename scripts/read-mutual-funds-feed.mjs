import fs from 'node:fs';
import {loadSharedHoldings} from './lib/mutual-funds-feed.mjs';
// Our own holdings feed (scripts/collect-mf-holdings.mjs) since 20 Dec 2026; AMFIBEAS_PATH is
// read only as the old name of the same setting.
const root=process.env.MF_HOLDINGS_PATH||process.env.AMFIBEAS_PATH;
if(!root)throw Error('MF_HOLDINGS_PATH required');
const {snapshots,amcs,manifest}=loadSharedHoldings(root);
fs.mkdirSync('artifacts',{recursive:true});
fs.writeFileSync('artifacts/mutual-funds-source.json',JSON.stringify({sourceRevision:process.env.MF_HOLDINGS_REVISION||process.env.AMFIBEAS_REVISION||null,manifest},null,2));
console.log(`Verified ${snapshots.length} shared snapshots; ${amcs.length} source checks; source publication ${manifest.generatedAt}`);
