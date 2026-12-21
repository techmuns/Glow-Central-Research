# Mutual Funds on GitHub Actions

The 15 October 2026 invoice exposed repeated Cloudflare SQLite reads/writes from
`mutual-funds:v1`. Collection already ran in Actions, but its transport wrote back
to that object. PR #239 introduced the retained store on 20 September and PR #249
added the private supplement on 21 September in the Sattva template. Both were
authored/merged through `ceekay-munshot`; account attribution does not identify
which person or coding agent used it.

## Runtime and data

Both existing 15-minute workflows now restore a local SQLite database, execute the
existing reconciliation and source-cooldown rules on a standard GitHub runner, and
publish prepared reader views. A shared concurrency group with the 100-run FIFO queue prevents one collector
from overwriting the other's state. Capture duration and GitHub scheduling delays
can make checks late; source timestamps and partial/failure states remain truthful.
Since 20 December 2026 the holdings importer is our own collector (`collect-mf-holdings.mjs`, open
data in place of AmfiBeas, which stopped on 26 November 2026). It runs once a day from the 5th to
the 25th, once in full on the 26th, and on the 1st for company share counts only (no open-data
read); the private supplement keeps its 15-minute cadence.

`recover-mutual-funds.mjs` runs as the last step of every Deploy job (`deploy.yml`),
which completes after every capture that changed the site, both Mutual Fund
collectors included. `mutual-funds-recovery.yml` runs the same check on a sparse
four-hourly fallback schedule and on demand; it no longer starts once per Deploy
completion (520 runs a day on 26 November 2026). The script recovers Glow's importer
and private supplement once their latest run has finished at least fifteen minutes
ago (the supplement), and the importer on its own calendar: once a day from the 5th to
the 25th (IST), at most three attempts a day two hours apart, one full re-read from the 26th (retried
the next day if the 26th's three fail), and from
the 1st to the 4th one share-count run (mode `shares`).
The importer still verifies the complete inventory and file checksums before adopting a
feed. A failure streak is different: from the third consecutive failed
run of the same workflow the wait doubles (30, then 60 minutes) and stops at two
hours, and one success restores fifteen minutes. The supplement failed every run on
26 November 2026 with the same 88 of 170 pages current, because 16 holdings have no
source page, and each retry repeated a twenty-minute walk. A run that recovery dispatched with the workflow token fires no
`workflow_run` when it completes, so both collectors end by requesting the Deploy that
publishes their prepared files (`scripts/request-follow-ups.mjs`).

Until 26 November 2026, AMC source recovery belonged to `techmuns/AmfiBeas` (PR #242).
Glow now reads no other repository's clock: the open data is downloaded by the
collector itself, and recovery never dispatches another repository's workflow or
needs a broader automation token.

All active statuses are checked again before dispatch; failed queue reads fail
closed, ambiguous dispatches are not retried, and active jobs are never cancelled
or restarted. Queued collectors check out current reviewed main code and record
its `MF_SOURCE_SHA`. The publisher binds its bundle to that actual checkout,
independently of the earlier trigger SHA, and still rejects a claimed commit
that differs from Git HEAD. Transfer diagnostics expose only fixed failure codes
and HTTP statuses, never private source facts. The watchdog
reads no private holdings or untrusted artifacts, performs no source scraping or
deployment, and retains its decisions as Actions summaries/artifacts. This provides
extra catch-up opportunities, not a scheduling SLA during a GitHub-wide outage.
Source refusals and source-local cooldowns remain in force.

Freshness and completeness use separate clocks. The oldest latest attempt across
the full AMC inventory determines whether source checks are overdue. A recent
failed attempt yields partial coverage; it never advances the last successful
check, certifies a disclosure, or makes the health endpoint return 200. Only
fresh successful checks and current reporting months for every AMC establish
current coverage. Import/publication times cannot establish source freshness.

No Cloudflare timer, collector write or database-side MF calculation is allowed.
Old MF alarms retire on their next invocation and cannot be re-armed by a request
or a missing configuration variable. Existing Cloudflare data is not deleted.

The first main-branch Actions run copies every row of the named MF tables through
a bounded, authenticated, read-only export. Source rowids, corrections, private
observations and refusal cooldowns survive. Any unavailable table/page or count
mismatch blocks publication instead of replacing history with an empty store.
The one-time export streams up to 2,000 rows per response and stops below 2 MiB,
so small observations do not require thousands of tiny requests. Wide revisions
retain the same byte ceiling. Transfer logs show aggregate row counts only.
The original `mutual-funds-data` publication remains a migration backup. The next
runner restores that verified encrypted archive before creating the new delivery
format; it does not repeat the Cloudflare history export. During rollout the old
reader path remains until the first static head exists. Once a static head exists,
missing, corrupt or inaccessible parts fail visibly instead of selecting old SQL
or another dataset.

GitHub Release `mutual-funds-runner-data` holds one bundle per publication: the
AES-GCM encrypted restart database plus a compressed package of individually
encrypted reader files. A completed single upload is the generation marker. The
runner authenticates the restart archive before uploading; GitHub acknowledges its
size and digest before it becomes current. The two newest complete bundles and
the generation preceding a ten-minute grace window are retained. Every restart
database retains all observation, correction and scanner history. Pruning old
transport bundles never deletes source history. A previously initialized release
with missing state fails instead of silently resetting from an older source.

The existing automatic GitHub deployment reads the latest generation ID alongside
the code tree IDs. A new data generation triggers deployment even if the source
commit is unchanged. Only individually encrypted reader JSON files are installed
under `public/generated-views/mutual-funds/`; the restart database stays in runner
scratch and on GitHub. This generated directory is Git-ignored. Website requests
use the ASSETS binding to read prepared files without GitHub API calls or
Cloudflare database access. Cloudflare performs request-time authentication and
bounded decryption only. Unchanged ciphertext is cached inside the encrypted
restart database, so it survives independent runners and avoids re-encrypting all
historical files. Reader-key rotation regenerates both public and private files.

No retained state relies on expiring Actions artifacts, caches, LFS or Git
commits. Existing small aggregate health reports remain diagnostic artifacts.
No large or paid Actions runner is used.

## Private records

The public GitHub repository never receives plaintext supplemental holdings or
portfolio identities. Private views use X25519/HKDF/AES-GCM authenticated envelopes
for the existing Worker reader. Only its derived public publishing key is sent to
the runner. The Worker credential is never sent to GitHub. The Worker authenticates
the existing reader before downloading/decrypting a private view and returns
`private, no-store`; the existing browser session/cache boundary remains intact.
This is request-time delivery of a prepared file, not scheduled processing.

The private page directory is inside the encrypted private index. Public manifests
contain no private ISIN/month hash ranges, and private filenames use keyed opaque
bucket labels. A plain hash alone would allow readers to enumerate likely ISINs
and infer private portfolio membership. Routing metadata follows the same privacy
boundary as the holdings it addresses.

Runner restart state is streamed through gzip and AES-GCM using `MF_STATE_KEY`,
or the existing repository-specific Family/Glow read secret supplied as that
workflow environment value. Keep this key stable. Before rotating it, preserve the
old key and re-encrypt the retained state; an unknown key fails closed. Reader-key
rotation requires the next capture to regenerate all prepared view envelopes.
GitHub and Cloudflare remain different recipients with different keys. Repository
identity, asset origin, hashes, plaintext size and authorization are validated.

## Builds and remaining platform work

This change removes MF capture writes, timers and data-processing work from
Cloudflare. It does not claim the account-wide build-minute overage is disabled:
Cloudflare Git build integrations must be disconnected only after a verified
GitHub Actions deployment path exists. The existing deploy.yml can publish from
GitHub when its deployment credential is available. Other features' timers and
interactive storage are separate from the MF transfer and must not be described
as migrated by this patch. Do not delete their namespaces or disable unrelated
features as a shortcut. Production setting changes require the user's exact
authorization under AGENTS.md.

## Verification

`verify-mutual-funds-github.mjs` covers local SQLite persistence, complete history
transfer, encrypted state restoration, wrong-key rejection, immutable part reuse,
public/private separation, authorization, and zero DO calls after publication.
`verify-mutual-funds-budget-runtime.mjs` checks Node-to-Worker crypto compatibility
and retirement of an existing MF alarm in the actual local Worker runtime. Existing
MF arithmetic, source, denominator, coverage, correction and scanner checks remain.


## Switching deployment off paid Workers Builds

`.github/workflows/deploy.yml` is ready to validate and upload the existing Worker and static files directly from the standard GitHub runner. It reports the actual deploy result and watches its own configuration. The Cloudflare account ID is public configuration; the deployment API token stays in the repository's encrypted Actions secrets.

The currently active Cloudflare Git build connection is separate from this code. Before disconnecting it, an operator must authorize and install a user API token scoped to this account with the minimum Worker deployment permissions, then verify a successful GitHub deployment. Do not reuse Wrangler's broad personal OAuth token. Disconnect the Cloudflare Git trigger only after that path works, and verify a subsequent normal main-branch push reaches the live site without a Workers Build. Creating the credential, changing the build connection, or manually starting a production deployment requires the user's specific authorization under AGENTS.md.

**The Git build was never disconnected, and that is why Mutual Funds stayed on 15 October 2026**
(measured 19 December 2026). Both publishers stayed live from 15 October: `deploy.yml` uploads with
the prepared reader files, and the Workers Build of a plain clone (no `public/generated-views/`, no
`public/data/capture-status.json`; both gitignored) replaced each upload seconds later. Version
`fcde4f02` from `deploy.yml` went live at 10:12:51 UTC and Git build `ebe389f4` replaced it at
10:12:57. In a 4-second window at 10:18:35 the Mutual Funds route answered `delivery: static-assets`
with that morning's run `50473161696:1`; outside such windows the assets had no
`generated-views/mutual-funds/head.json`, so `githubMutualFunds()` read the pre-migration
`mutual-funds-data` release, whose only manifest is run `38763380011` of 15 October (`targetMonth`
2026-09). Every capture since then succeeded and published, and none of it reached readers. The same
race removed the prepared breakouts, summaries, price-level and newsletter views and the prepared
capture status (`/api/capture-status` answered `prepared-status-unavailable`).

`wrangler.jsonc` now runs `scripts/check-deploy-publisher.mjs` as the custom build. Inside a
Cloudflare Git build (`WORKERS_CI=1`) a production `wrangler deploy` of a checkout without the
prepared files fails before anything is bundled, so the live version stays `deploy.yml`'s upload.
GitHub uploads, the Verify and template-sync dry runs, local development and Git preview uploads
pass. Until an operator disconnects the Git build in the Cloudflare dashboard (Workers & Pages →
glow-central-research → Settings → Build), each main-branch Git build reports a failed check that
says why. `node scripts/verify-deploy-publisher.mjs` is the test, and it runs real Wrangler as a Git
build would.

Collector commits made with GITHUB_TOKEN do not create another push-triggered Actions run. A five-minute best-effort GitHub schedule therefore checks the current main commit as well. The deployment record stores the exact successfully uploaded SHA; unchanged public/worker/configuration trees are skipped. Only an acknowledged Wrangler upload advances this baseline. The comparison uses Git tree IDs before downloading the full site, never data blobs or Cloudflare database work. Publication is serialized so one upload can finish while a newer main commit waits. GitHub scheduling delays remain possible.

The transitional old reader uses cached anonymous GitHub release metadata. The
static delivery path removes that dependency entirely. GitHub API calls and full
bundle downloads occur only on authenticated GitHub runners. The Actions-only
Worker dispatch token is never sent to a Contents endpoint. Private plaintext
remains uncached. An incomplete upload leaves the preceding publication intact.

The scanner limits its source walk to twenty minutes. Separate restore, capture and publication step limits leave time to upload progress even when a source is slow. Either fixed main-branch MF workflow can authenticate the one-time read-only history transfer. Monthly views use independently addressed, size-bounded pages: new history can add pages instead of enlarging one permanent hash bucket. Each prepared part has a manifest hash and authenticated document context; decrypted private views remain uncached.

Release uploads and pruning wait a full second between mutative requests, following GitHub REST API guidance; unchanged logical parts reuse encrypted files from the retained runner state. A failed upload leaves the prior complete publication available.

## Fast holdings reads

The browser restores a complete public snapshot before waiting for revalidation,
and can reuse its full Universe cache for Portfolio or Watchlist reads. Cache
restoration runs beside network requests; a blocked IndexedDB open does not delay
those requests. A first visit displays each verified API page as it arrives.
Incomplete delivery stays visible and cannot export a truncated company list.

Public API metadata includes `publicSnapshotId`, the verified digest of the entire
prepared public index. When it matches a complete saved snapshot, one API probe
revalidates all its rows. A changed or missing digest requires full pagination,
including changes outside the first page. This does not advance source check
times, weaken private authorization or persist private supplemental rows.

## Staying inside the Worker's limits (19 December 2026)

Between 16:09 and 16:11 IST on 19 December the live `/api/mutual-funds` answered
Cloudflare error 1102, "Worker exceeded resource limits". The account is on Workers
Free: about 10 ms of CPU per request and 128 MB of memory per Worker copy. Every page
of the 1,527-company walk decrypted, unzipped and parsed the WHOLE public index again,
then re-serialised it to check its digest and re-serialised the ~600 KB page to hash an
ETag. Rebuilt from the live pages and timed in V8: about 47 ms a page, and seven pages
in flight held about 70-94 MB. Cloudflare's own logs were not readable from this
session, so the exact limit hit (CPU or memory) is inferred from these measurements.

What changed, with nothing in the answers changed:

- A file holding no private facts (the head, the public index, a public detail part)
  is decoded once per Worker copy and shared, keyed by the SHA-256 of the exact bytes
  served, the file name and the reader key. Concurrent pages wait on the one pending
  decode. A changed, corrupt or differently keyed file is never answered from memory.
  A decrypted private file is never shared; the release fallback keeps the validated
  copy of a release asset (still ciphertext for a private one) per asset id and
  expected digest.
- The digest check reads the raw bytes, which are what the publisher hashed.
- A public page's ETag is taken from what fixes its content (the published index
  digest, the request, the coverage reading and each row's share-count reading), not
  by hashing the serialised page.
- A public page is kept at the edge under this Worker's own origin, keyed by the
  index digest, for at most five minutes and only while `pageStableFor` shows every
  fund house's freshness and every row's share-count reading unchanged, so a copy of
  the Worker started by a new deployment answers without unpacking the index. Private
  reads are never kept.

Measured on the same rebuilt index: about 7 ms a page warm, one decode for a whole walk
or for seven concurrent pages, about 0 MB growth for seven pages in flight. The first
read in a fresh Worker copy that misses the edge still pays the decode once.
`verify-mutual-funds-worker-budget.mjs` holds each rule.
