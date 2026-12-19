// THE ONE PUBLISHER OF THIS WORKER IS .github/workflows/deploy.yml. Run by Wrangler as the custom
// build (`build.command` in wrangler.jsonc) before every `wrangler deploy`, it refuses a production
// publication from Cloudflare's own Git build (Workers Builds) of a checkout that lacks the
// prepared reader files.
//
// Why (measured 19 December 2026): deploy.yml installs the prepared files that are never committed
// (`public/generated-views/<feature>/…`, the encrypted reader views of Mutual Funds, breakouts,
// summaries, price levels and the newsletter, and `public/data/capture-status.json`; all
// gitignored) and uploads. The Git build stayed connected after deploy.yml took over on 15 October
// and redeploys production from a plain clone after nearly every data commit, seconds after each
// deploy.yml upload (version fcde4f02 went live at 10:12:51 UTC and was replaced by Git build
// ebe389f4 at 10:12:57). With no `generated-views/mutual-funds/head.json` in the assets, the Worker
// falls back to the pre-migration `mutual-funds-data` release, whose only manifest is run
// 38763380011 of 15 October, so the Mutual Funds tab kept showing "Sept 2026" disclosures and
// "attempts through 15 Oct" while every capture since then succeeded and was published.
//
// Outside a Cloudflare Git build (deploy.yml, the Verify and template-sync dry runs, local dev)
// this passes silently. A Git preview (`wrangler versions upload`) is left alone: it does not
// replace production. The lasting fix is the owner's: disconnect the Git build in the Cloudflare
// dashboard (Workers & Pages → glow-central-research → Settings → Build). Until then each Git build
// on main fails here, saying why, and production keeps deploy.yml's upload.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

// Files every deploy.yml upload carries and no checkout of this repository can (see .gitignore).
export const PREPARED_INPUTS=['public/data/capture-status.json','public/generated-views/mutual-funds/head.json'];

const REPO_ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function deployPublisherCheck({env=process.env,root=REPO_ROOT,exists=fs.existsSync}={}) {
  // Workers Builds injects WORKERS_CI=1 and a build UUID; GitHub Actions and local shells set neither.
  const gitBuild=env.WORKERS_CI==='1'||!!env.WORKERS_CI_BUILD_UUID;
  if(!gitBuild)return {ok:true,reason:'not-a-cloudflare-git-build'};
  // Wrangler names the command it is building for. An unnamed one is treated as a deploy.
  const command=env.WRANGLER_COMMAND||'deploy';
  if(command!=='deploy')return {ok:true,reason:'not-a-production-deploy',command};
  const missing=PREPARED_INPUTS.filter(file=>!exists(path.join(root,file)));
  if(!missing.length)return {ok:true,reason:'prepared-inputs-present'};
  return {ok:false,reason:'git-build-without-prepared-inputs',missing,branch:env.WORKERS_CI_BRANCH||null,commit:env.WORKERS_CI_COMMIT_SHA||null};
}

export function refusalMessage(result) {
  return [
    `Refusing to publish this Worker from a Cloudflare Git build${result.branch?` of ${result.branch}`:''}: the checkout lacks the prepared reader files that .github/workflows/deploy.yml installs (missing: ${result.missing.join(', ')}).`,
    'deploy.yml publishes production with them. This build would replace that upload, and the Mutual Funds tab would fall back to the 15 October 2026 release.',
    'Nothing was deployed; the live version is unchanged. Disconnect this Git build in the Cloudflare dashboard: Workers & Pages → glow-central-research → Settings → Build.'
  ].join('\n');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const result=deployPublisherCheck();
  if(!result.ok){console.error(refusalMessage(result));process.exitCode=1;}
}
