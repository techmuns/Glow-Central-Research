// The Worker has one publisher, .github/workflows/deploy.yml. Cloudflare's Git build (Workers
// Builds) of a plain clone replaced its uploads seconds after each one, so the deployed assets had
// no prepared Mutual Funds view and the tab served the 15 October 2026 release (measured
// 19 December 2026). scripts/check-deploy-publisher.mjs, run by Wrangler as the custom build,
// refuses that build's production deploy. This checks the rule, its wiring and its consequence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {deployPublisherCheck,refusalMessage,PREPARED_INPUTS} from './check-deploy-publisher.mjs';
import {readBackgroundViewBytes} from '../worker/github-background-views.mjs';
import {githubMutualFunds} from '../worker/mutual-funds-github.mjs';
import {CAPTURE_STATUS_FILE} from '../worker/capture-status-contract.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const none=()=>false,all=()=>true;
const gitBuild={WORKERS_CI:'1',WORKERS_CI_BUILD_UUID:'00000000-0000-4000-8000-000000000000',WORKERS_CI_BRANCH:'main',WORKERS_CI_COMMIT_SHA:'a'.repeat(40)};

// 1. The rule. Only a Cloudflare Git build's production deploy of a checkout without the prepared
//    files is refused; everything that legitimately runs `wrangler deploy` passes.
{
  const github={GITHUB_ACTIONS:'true',CI:'true',WRANGLER_COMMAND:'deploy'};
  assert.equal(deployPublisherCheck({env:github,exists:none}).ok,true,'The Verify and template-sync dry runs (no prepared files, not a Git build) still pass');
  assert.equal(deployPublisherCheck({env:{...github},exists:all}).ok,true,'deploy.yml uploads after installing the prepared files');
  assert.equal(deployPublisherCheck({env:{},exists:none}).ok,true,'Local wrangler dev and deploy pass');
  const refused=deployPublisherCheck({env:{...gitBuild,WRANGLER_COMMAND:'deploy'},exists:none});
  assert.equal(refused.ok,false,'A Git build of main cannot replace the GitHub upload');
  assert.deepEqual(refused.missing,PREPARED_INPUTS,'The refusal names every missing prepared file');
  assert.equal(deployPublisherCheck({env:{WORKERS_CI:'1'},exists:none}).ok,false,'A Git build whose command Wrangler did not name is treated as a deploy');
  assert.equal(deployPublisherCheck({env:{WORKERS_CI_BUILD_UUID:gitBuild.WORKERS_CI_BUILD_UUID,WRANGLER_COMMAND:'deploy'},exists:none}).ok,false,'The build UUID alone identifies a Git build');
  assert.equal(deployPublisherCheck({env:{...gitBuild,WRANGLER_COMMAND:'versions upload',WORKERS_CI_BRANCH:'feature'},exists:none}).ok,true,'A preview upload does not replace production and is left alone');
  assert.equal(deployPublisherCheck({env:{...gitBuild,WRANGLER_COMMAND:'deploy'},exists:all}).ok,true,'The rule is about the upload carrying the prepared files, not about who runs it');
  const partial=deployPublisherCheck({env:{...gitBuild,WRANGLER_COMMAND:'deploy'},exists:file=>file.endsWith('capture-status.json')});
  assert.deepEqual(partial.missing,['public/generated-views/mutual-funds/head.json'],'One missing prepared view is enough to refuse');
  const message=refusalMessage(refused);
  for(const words of ['.github/workflows/deploy.yml','15 October 2026','Nothing was deployed','Cloudflare dashboard','Settings → Build',...PREPARED_INPUTS])assert(message.includes(words),`The refusal says ${words}`);
}

// 2. The files it checks are the files the Worker reads, and no clone can carry them.
{
  assert.equal(`public${CAPTURE_STATUS_FILE}`,PREPARED_INPUTS[0],'The capture-status file is the one the status route reads');
  const asked=[];
  const env={GH_REPO:'techmuns/Glow-Central-Research',ASSETS:{fetch:async request=>{asked.push(new URL(request.url).pathname);return new Response(null,{status:404});}}};
  assert.equal(await readBackgroundViewBytes(env,'https://example.invalid/api/mutual-funds','mutual-funds','head.json'),null);
  assert.deepEqual(asked,['/generated-views/mutual-funds/head.json']);
  assert.equal(`public${asked[0]}`,PREPARED_INPUTS[1],'The guarded view is the one the Mutual Funds route reads first');
  for(const file of PREPARED_INPUTS)assert.equal(spawnSync('git',['check-ignore','-q',file],{cwd:root}).status,0,`${file} is gitignored, so a Git build never has it`);
}

// 3. The consequence it prevents: with no prepared head in the assets, the Mutual Funds route
//    reads the pre-migration `mutual-funds-data` release (frozen at the 15 October 2026 run).
{
  const asked=[];
  const env={GH_REPO:'techmuns/Glow-Central-Research',ASSETS:{fetch:async()=>new Response(null,{status:404})}};
  const fetcher=async url=>{asked.push(String(url));return new Response(null,{status:404});};
  assert.equal(await githubMutualFunds(new Request('https://example.invalid/api/mutual-funds'),env,{fetcher}),null);
  assert.deepEqual(asked,['https://api.github.com/repos/techmuns/Glow-Central-Research/releases/tags/mutual-funds-data'],'A missing prepared view falls back to the legacy release');
}

// 4. The wiring: Wrangler runs the check before every deploy, and deploy.yml installs the prepared
//    files before its real upload.
{
  const config=fs.readFileSync(path.join(root,'wrangler.jsonc'),'utf8');
  assert.match(config,/"build":\s*\{\s*"command":\s*"node scripts\/check-deploy-publisher\.mjs"/,'wrangler.jsonc runs the publisher check as the custom build');
  const workflow=fs.readFileSync(path.join(root,'.github/workflows/deploy.yml'),'utf8');
  const upload=workflow.indexOf('run: npx --yes wrangler@4 deploy\n');
  assert(upload>0,'deploy.yml uploads with wrangler deploy');
  for(const step of ['node scripts/github-deploy-state.mjs prepare','node scripts/prepare-capture-status.mjs'])assert(workflow.indexOf(step)>0&&workflow.indexOf(step)<upload,`deploy.yml runs ${step} before its upload`);
  assert(!/WORKERS_CI/.test(workflow),'deploy.yml never presents itself as a Cloudflare Git build');
}

// 5. Real Wrangler, as a Git build runs it: the custom build fails before anything is bundled.
if(PREPARED_INPUTS.some(file=>fs.existsSync(path.join(root,file)))) {
  console.log('SKIP real Wrangler refusal: this checkout holds prepared deploy files');
} else {
  const env={...process.env,...gitBuild,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'};
  for(const name of ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','WRANGLER_COMMAND'])delete env[name];
  const run=spawnSync('npx',['--yes','wrangler@4','deploy','--dry-run'],{cwd:root,env,encoding:'utf8',timeout:240000});
  const output=`${run.stdout}\n${run.stderr}`;
  assert.notEqual(run.status,0,'wrangler deploy fails in a Git build');
  assert.match(output,/Refusing to publish this Worker from a Cloudflare Git build of main/);
  assert.match(output,/Running custom build `node scripts\/check-deploy-publisher\.mjs` failed/);
  assert(!/Total Upload/.test(output),'Nothing is bundled for upload');
}
console.log('Deploy publisher checks passed: only deploy.yml can replace production.');
