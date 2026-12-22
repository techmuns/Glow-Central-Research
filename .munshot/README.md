# Glow jobs on Munshot Actions — batches 1 and 2

Nineteen data jobs that run on GitHub Actions today also have a Munshot Actions job: thirteen in
batch 1 and six in batch 2 (see *Batch 2* below).

**Nothing may be started on Munshot from this repository, on any branch** — not `main`, not
`munshot-launcher`. Munshot downloads **every branch** of the repository a job is started on, not
only the chosen one, and this repository has 1,600+ branches (about 79 GB). The jobs are started
from a small private repository, **`techmuns/glow-central-munshot`, branch `main`**, which holds only
an exact copy of `munshot-launcher/launcher.mjs` and a README. From there, the launcher copies only
what each job needs from this repository's `main`, one commit deep.

The reviewed source stays here: the `munshot-launcher/` folder on `main` (`launcher.mjs`, its
`README.md` and the job files, `.munshot/workflows/`), copied to the branch `munshot-launcher` by
`.github/workflows/munshot-launcher-publish.yml` whenever that folder changes on `main`. That branch
is kept as the reviewed record; nothing is started from it. **Whenever `launcher.mjs` changes, it must
be copied to `techmuns/glow-central-munshot` by hand** (nothing here holds a key that can write there);
the pull request that changes it says so.

**Status (21 December 2026).** All thirteen were run by hand on Munshot on 20 December 2026, from
`techmuns/glow-central-munshot`, and all thirteen passed and saved correctly. Their Munshot timers are
not on yet: Munshot's server returns an error when a schedule is created, and its team is fixing it.
Every GitHub timer stays on.

Each job runs **the same scripts on the same timer** as its GitHub copy in `.github/workflows/`, plus
a manual start. **Munshot reads a timer in Indian time (IST), GitHub in UTC** (checked on live Munshot
runs, 19 December 2026), so every fixed-hour timer is rewritten to fire at the same moments: GitHub's
`0 4-15 * * 1-5` (UTC) is Munshot's `30 9-20 * * 1-5` (IST). An hourly timer keeps its minute past the
hour. The GitHub copies are unchanged and **their timers stay on until the owner says to turn one off**.

## The launcher

Each job is four steps of `node launcher.mjs`, run in Munshot's checkout of `techmuns/glow-central-munshot`:

| Step | What it does |
| --- | --- |
| `start <job>` | A temporary copy of `main`, one commit deep and without file contents (`--depth=1 --filter=blob:none`), checking out only `.munshot/`, the job's scripts and every module they import (the launcher reads the imports itself), and the data paths listed for the job in `.munshot/sparse.json` on `main`. Then the job's own `prepare` step below. |
| `run <job> … -- <command>` | One collecting step in the copy, through `.munshot/job.mjs run`. A **read guard** runs in every Node process of the step: reading, listing or testing for a file of `main` that the copy did not check out **fails the step**, even if the script catches the error, so a job can never mistake a file it was not given for one that does not exist. |
| `save <job> …` | The only step given `GCR_GITHUB_TOKEN`: `.munshot/job.mjs save`, unchanged (below), after checking every saved path was checked out whole. Then the copy is deleted. A copy of any branch but `main` (a trial) is never saved. |
| `cleanup <job>` | The last step, whatever happened: deletes the copy if a failed step left it. A later start also removes this job's leftover and any copy older than six hours. |

The launcher never runs git in Munshot's own checkout of `techmuns/glow-central-munshot` and writes
nothing into it.

Measured on 19 December 2026 with a copy of the launcher (start and collecting steps, no save):

| Job | Time | Downloaded | Largest process |
| --- | --- | --- | --- |
| rss-news-refresh | 17.8 s | 15.4 MB | 587 MB |
| nse-announcements-refresh | 9.4 s | 8.3 MB | 120 MB |
| private-company-news | 8.2 s | 15.5 MB | 190 MB |

A new script or data file a job starts reading is caught on its first run (the step fails and names
the file, nothing is saved): add it to that job's `data` in `.munshot/sparse.json` on `main`.
`scripts/verify-munshot-launcher.mjs` tests the launcher; `scripts/verify-munshot-jobs.mjs` checks every
job file against its GitHub copy and against `.munshot/sparse.json`.

Inside the copy, the shared steps live in one script on `main`, `.munshot/job.mjs`:

| Step | What it does |
| --- | --- |
| `prepare` | Node 22 (the setup-node step, else Node v22.24.0 from nodejs.org checked against its pinned SHA-256), curl for the jobs whose scripts use it, and the commit this run starts from. Run by `launcher.mjs start`. |
| `run` | One collecting step. The key is removed from its environment whatever the runner passes. If the source refuses the runner (the same exit code the GitHub copy turns into a warning), nothing later runs and nothing is saved. |
| `save` | The only step given `GCR_GITHUB_TOKEN`. Saves the job's data files to `main` from a temporary copy (below), then starts on GitHub the jobs that follow this one there. |

## The one key: `GCR_GITHUB_TOKEN`

A **fine-grained** GitHub personal access token for this repository only.

**It must be made while signed in to GitHub as `techmuns`.** `techmuns` is a personal account, not an
organisation, and a fine-grained key can only reach repositories its own account owns. A
collaborator cannot make it: their key can choose only repositories that they own, so
`techmuns/Glow-Central-Research` is never offered to them. There is no organisation approval step.

Signed in as `techmuns`:

1. **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.**
2. Name it, for example `GCR Munshot save`. Set an expiry date, and a reminder to renew it before then.
3. Resource owner: `techmuns` (the only choice on a personal account).
4. Repository access: **Only select repositories → `Glow-Central-Research`**.
5. Repository permissions: **Contents: Read and write** (to save data to `main`) and **Actions: Read
   and write** (to start the follow-up jobs). Metadata: Read is added automatically. Nothing else.
6. Generate it, copy it once, and save it in Munshot's secrets as `GCR_GITHUB_TOKEN`. Do not paste it
   anywhere else.

Saved keys on Munshot are shared by every project, so these jobs use this one key and no other
(not `CLOUDFLARE_API_TOKEN`). The key goes only to the save step. It is never printed, never put in a
URL or on a command line: git reads it through a credential helper that names the environment
variable. If it is missing, the save step stops with a message naming it and saves nothing.

## How a save works, and what it refuses

1. Each capture script's own checks run first, exactly as on GitHub (a refused source, a shrunken
   capture, a broken contract all stop before anything is saved).
2. Only the files the GitHub copy commits are saved, and only paths under `public/data/`.
3. An empty or unreadable `.json` / `.json.gz`, or a listed file that disappeared, is refused: the
   committed copy is kept. Files inside a listed folder may be pruned (old days, old parts).
4. A listed folder the capture left with no files at all is refused too.
5. **Munshot's stored copy is never changed.** Munshot's checkout (of `techmuns/glow-central-munshot`)
   is a git worktree of one stored copy of that repository, shared by every run on the machine; a `git fetch --depth=1` into it would make
   that copy shallow, and Munshot's next fetch would become a forced update that may be refused. So
   save only *reads* the checkout (where the run started, and the files the capture wrote) and does
   the fetch, the commit and the push in a **temporary clone** of `main`: one commit deep, with
   folder listings but no file contents (`--depth=1 --filter=blob:none`, about a second and well
   under a megabyte), deleted when save ends, whether it saved or not. The push sends whole files
   (`--no-thin`), because that clone does not hold main's older copies to send differences against.
6. The change is put on top of the **newest** `main` (the repository is about 79 GB and its history
   is never fetched in full). If `main` changed any of this job's files since the run began, another run saved newer data
   first: **nothing is saved**, nothing is overwritten, and the next run starts from the newer copy.
   That is what the GitHub copies' `git rebase || abort` does too.
7. The commit says which job made it (`Munshot-Job: <name>`).

## What a Munshot save starts on GitHub

A push made with this key starts GitHub's `on: push` jobs, which pushes made with GitHub's own
workflow key never do. Checked for every workflow in `.github/workflows/`:

- **Deploy** starts from the push itself (`public/**`), so no follow-up is needed for it. This
  replaces the `workflow_run` that a GitHub run of these jobs fires on completion.
- **Verify** does not start: its push trigger now ignores `public/data/**`. A data push never started
  it before; a pull request that changes data still runs Verify as a pull request.
- No other push-triggered workflow watches these files, and nothing GitHub runs in response pushes
  with this key, so there is no loop.

Munshot runs fire no `workflow_run` on GitHub, so the save step starts the GitHub jobs that follow
each job there, through `workflow_dispatch` (each keeps its own one-at-a-time group):

| Munshot job | Starts on GitHub |
| --- | --- |
| rss-news-refresh | Alert pool refresh, News publication health, News capture recovery, Private company headlines, Theme tracker |
| market-news-refresh | the same five |
| nse-announcements-refresh | Announcement index refresh, News capture recovery, Theme tracker |
| sector-kpis-refresh | Announcement index refresh |
| private-deals-refresh | Theme tracker |
| the other eight | nothing besides Deploy |

Two details keep these runs the same as after a GitHub capture:

- **News publication health** is started with `after_capture`, so it runs only its light checks. Its
  browser probe stays on its own half-hourly timer and on a person's manual run, as before.
- **Newsletter processing** follows Market news refresh on GitHub but is not started directly. A plain
  start would skip its cheap "is a brief due?" check, which runs only after another job finishes. News
  capture recovery, which these saves do start, is one of the jobs it waits for, so it still wakes
  through that check. It also has its own 5-minute timer.

`scripts/verify-munshot-jobs.mjs` recomputes this table from `.github/workflows/` and fails if a link
is missing, so a new follower on GitHub cannot be forgotten here.

## The jobs

| Job | Munshot timer (IST) | GitHub timer (UTC), the same moments | Needs | Ready? |
| --- | --- | --- | --- | --- |
| rss-news-refresh | `20 * * * *` (hourly) | off (was `20 * * * *`, hourly) | curl | yes, switch on first |
| nse-announcements-refresh | `30 9-20 * * 1-5` | off (was `0 4-15 * * 1-5`) | — | yes, switch on first |
| private-company-news | `47 * * * *` (hourly) | `47 * * * *` (hourly), stays on (see below) | — | yes, switch on first |
| market-news-refresh | `*/30 9-19 * * *`, `0 20 * * *`, `30 0-8,20-23 * * *` | off (was `*/30 3-14 * * *`, `0 15-23,0-2 * * *`) | curl | yes |
| private-deals-refresh | `23 * * * *` (hourly) | off (was `23 * * * *`, hourly) | curl | yes |
| private-company-profiles | `53 6,18 * * *` | off (was `23 1,13 * * *`) | — | yes (reads the committed funding file, its own fallback, because the step has no GitHub read key) |
| sector-kpis-refresh | `7 7 * * *` | off (was `37 1 * * *`) | curl | yes |
| fundamentals-refresh | `49 7 * * 0` | `19 2 * * 0` | — | yes |
| fpi-activity-refresh | `0 20 * * 1-5`, `0 23 * * 1-5` | off (was `30 14 * * 1-5`, `30 17 * * 1-5`) | — | yes (no run artifact: Munshot ignores `upload-artifact`) |
| sheet-history-refresh | `13 8 * * 1-5` | off (was `43 2 * * 1-5`) | — | yes |
| framework-ideas-archive | `53 5,11,17,23 * * *` | off (was `23 */6 * * *`) | — | yes |
| dcf-dash-sync | `7 9 * * *` | off (was `37 3 * * *`) | — | yes |
| theme-tracker | `53 * * * *` (hourly) | `53 * * * *` (hourly), stays on (see below) | curl | yes |

**GitHub timers off (22 December 2026, the owner's request):** eleven of the jobs above, after a
full day of Munshot timed runs that all saved. Each keeps its manual start on GitHub as the backup.
**theme-tracker and private-company-news keep their GitHub timers**: turning them off also needs the two
extra steps under *Turning a GitHub timer off* (below), and the second one changes the Munshot job
files of rss, market news, NSE announcements and private deals. **fundamentals-refresh** keeps its
GitHub timer until its first timed Munshot run (Sunday 27 December 2026).

**private-market-funding-copy stays on GitHub** and has no Munshot job: its copy step reads Sattva's
release through GitHub's GraphQL API, which needs a key, and a collecting step may not have
`GCR_GITHUB_TOKEN`.

**Munshot allows one timer per job.** Two rows above have several lines; on Munshot each runs on one
line (set by the owner, 21 December 2026), and their job files keep the lines above:

- **fpi-activity-refresh**: `0 20,23 * * 1-5`, the same moments as its two lines.
- **market-news-refresh**: `*/30 * * * *`, the closest single line. It also runs on the hour from 21:00
  to 08:00 IST, 12 more runs a night than its GitHub timer.

Every batch 2 job has one line already (below).

An hourly Munshot timer fires at its minute past each Indian hour, which is half an hour away from the
same minute on GitHub (`20 * * * *` is :20 IST on Munshot and :50 IST on GitHub); the cadence is the
same. `scripts/verify-munshot-jobs.mjs` expands every timer to the minutes of the week it fires at and
fails unless each fixed-hour Munshot timer, read in IST, fires at exactly the GitHub timer's moments.

No batch-1 job reads BSE. **curl**: the runner has none, and two RSS publishers, Moneycontrol,
Screener's classification pages and the theme market reader refuse node's fetch. If curl is missing,
`prepare` installs it once with `apt-get install curl` (Debian's signed packages, as root). If you
would rather Munshot add curl to the runner image, do that and the step does nothing.

Memory: each job has a 4 GB limit. The heaviest process measured (the RSS capture) peaked at about
600 MB; with the launcher the news split works on the checked-out news files only.

## Batch 2 (21 December 2026)

Six more jobs, made the same way as batch 1: the same scripts, the same launcher, the same save rules
and the same follow-ups as the GitHub copies, with timers in Indian time at the same moments. Their
files are in `munshot-launcher/.munshot/workflows/` beside batch 1. **launcher.mjs did not change**, so
nothing new has to be copied to `techmuns/glow-central-munshot` for them.

| Job | Munshot timer (IST) | GitHub timer (UTC) | Keys it needs | Notes |
| --- | --- | --- | --- | --- |
| technicals-refresh | `0 7 * * 1-5` | `30 1 * * 1-5` | `GCR_MUNS_TOKEN`, `GCR_GITHUB_TOKEN` | the scrape only; its market-caps job stays on GitHub (below) |
| price-move-verify | `30 8-20 * * 1-5` | `0 3-15 * * 1-5` | `GCR_MUNS_TOKEN`, `GCR_GITHUB_TOKEN` | moves with technicals-refresh |
| private-company-sectors | `41 * * * *` (hourly) | off (was `41 * * * *`, hourly) | `GCR_CLAUDE_KEY`, `GCR_GITHUB_TOKEN` | paid AI |
| framework-answers-refresh | `53 9 * * *` | off (was `23 4 * * *`) | `GCR_CLAUDE_KEY`, `GCR_GITHUB_TOKEN` | paid AI |
| metric-history-refresh | `5 1-3 * * *` (3 runs a day) | off (was `53 0 * * *`, 1 run) | `GCR_SCREENER_USERNAME`, `GCR_SCREENER_PASSWORD`, `GCR_GITHUB_TOKEN` | browser; split |
| funnel-universe-refresh | `35 3-5 * * 0` (3 runs on Sunday) | `23 1 * * 0` (1 run) | `GCR_SCREENER_USERNAME`, `GCR_SCREENER_PASSWORD`, `GCR_GITHUB_TOKEN` | browser; split |

**Keys.** Munshot's saved keys are shared by every project there, so these jobs use only the `GCR_`
names: `GCR_GITHUB_TOKEN` (the save step only), `GCR_MUNS_TOKEN`, `GCR_SCREENER_USERNAME`,
`GCR_SCREENER_PASSWORD` and `GCR_CLAUDE_KEY`. Each is given, under the name its script reads
(`MUNS_TOKEN`, `SCREENER_USERNAME`, `SCREENER_PASSWORD`, `CLAUDE_KEY`), only to the step that needs it,
and that step names it with `--keys`. The launcher removes every other key from that step, never prints
one, and **stops the step with a message naming the missing key** if it is not saved; the job then
saves nothing. Both AI jobs run on `CLAUDE_KEY` on GitHub today (their logs show `CLAUDE_KEY` set and
`AWS_BEARER_TOKEN_BEDROCK` empty), so the Munshot copies use `GCR_CLAUDE_KEY`.

**The browser jobs** (metric-history-refresh, funnel-universe-refresh) start with
`start <job> --needs playwright`: the launcher, as root, installs the GitHub copy's pinned Playwright
(1.62.1) and its Chromium **beside the temporary copy, outside the checkout**, and `cleanup` deletes
it with the copy. `--with-deps` adds the system libraries Chromium needs through Debian's `apt` once;
those stay on the machine.

**Long walks split into shorter runs.** Munshot has two machines, shared with other projects, and these
two walks take 40 to 47 minutes on GitHub. Both resume where the last run stopped, so each Munshot run
is limited to 13 to 15 minutes of walking (a 30-minute time limit) and runs three times at quiet hours
in India, so the total work is the same:

- metric-history-refresh: 01:05, 02:05 and 03:05 IST every day, `MH_BUDGET_MIN` 15 each (GitHub: one
  run at 06:23 IST with 45).
- funnel-universe-refresh: 03:35, 04:35 and 05:35 IST every Sunday, `FUNIV_BUDGET_MS` 760000 each
  (GitHub: one run at 06:53 IST with 2280000). Its first step (the Screener universe export) runs in
  each of the three runs, so Screener is asked for that export three times on Sunday instead of once.
  Its one save carries the four paths both GitHub commits carry; two of them are fixtures under
  `scripts/fixtures/`, which `verify.yml` ignores on push, as it does `public/data/`.

**market-caps stays on GitHub.** technicals-refresh has a second GitHub job, market-caps, on the same
timer. It is not copied: `public/data/market-caps.json` is in `announcement-index-refresh.yml`'s push
filter, so a Munshot save (made with `GCR_GITHUB_TOKEN`, a person's token) would start Announcement
index refresh one extra time; GitHub's own token never starts a job. `scripts/verify-munshot-jobs.mjs`
checks that this reason still holds. **Keep technicals-refresh's GitHub timer on** until market caps
has another home (for example a small change so that job ignores the save account's pushes, which
needs the owner's yes).

**Racing for the same files.** technicals-refresh and price-move-verify share one group
(`data-refresh`) on each side and both write `technicals.json`, `company-quotes.json` and
`price-move-checks.json`; series-refresh on GitHub writes `technicals.json` and `company-quotes.json`
too. These files are one-line JSON, so two different edits always conflict: a GitHub writer's
`git rebase origin/main` stops and the push fails, and a Munshot save refuses when main has changed one
of its files since the copy was made. A lost race is one red run; newer data is never overwritten.
Turn the two jobs' GitHub timers off **together**, as for the two news jobs.

**Paid AI on both sides.** While both timers are on, each AI job can run twice:

- private-company-sectors: the cap of 60 lookups a day is counted from the saved file, so it is shared
  by both copies (the two timers are 30 minutes apart: :41 IST on Munshot, :11 IST on GitHub).
- framework-answers-refresh: both copies fire at 09:53 IST, read the same saved file and answer the
  same up to 120 companies; one save loses the race, so those answers are bought twice and one copy is
  thrown away. **Turn its GitHub timer off the day its Munshot timer goes on.**

**Follow-ups.** technicals-refresh starts alert-pool-refresh, announcement-index-refresh and
theme-tracker after its save; price-move-verify starts alert-pool-refresh. Newsletter processing also
follows the data refresh on GitHub; it is reached without a dispatch, because its own timer checks every
five minutes whether a brief is due.

Munshot ignores `upload-artifact`; the short diagnostics the GitHub copies upload are in the step logs.

**Measured** (21 December 2026, through the real launcher from a pushed branch, on a 16 GB cloud
machine, with no keys given, so nothing was saved). Download is the copy of main; files are what it
checked out; memory is the whole process tree's peak.

| Job | Download / files | Time for one run | Peak memory |
| --- | --- | --- | --- |
| technicals-refresh | 3.8 MB / 8.5 MB | 29 min (prices 24 min, con-calls 5 min) | 257 MB |
| price-move-verify | 3.0 MB / 3.6 MB | 25 min with no key (every check refused, so it used its whole budget) | 196 MB |
| private-company-sectors | 3.1 MB / 4.9 MB | stopped at the missing key, as it should | 83 MB |
| framework-answers-refresh | 6.1 MB / 22.8 MB | stopped at the missing key, as it should | 83 MB |
| metric-history-refresh | 18.5 MB / 73.9 MB, plus the browser (671 MB on disk, installed in 12–17 s) | 16 min (15 min walk) | 459 MB; Chromium with five pages open: 851 MB |
| funnel-universe-refresh | 5.1 MB / 24.5 MB, plus the browser | 13 min (12.7 min walk) | 418 MB (the browser install); the walk 244 MB |

Without the Screener login neither walk opens Chromium; with it, add about 850 MB (measured
separately), well inside the 4 GB limit. Moneycontrol refused this test machine, so the earnings and
calendar steps failed and the job went on, as the GitHub copy does when they fail; on GitHub they
succeed. Whether Munshot's machine can read Moneycontrol shows on its first run.

## Switching a job on

1. Make sure `GCR_GITHUB_TOKEN` is saved in Munshot.
2. In Munshot, create the job from the repository **`techmuns/glow-central-munshot`, branch `main`**
   (never from `techmuns/Glow-Central-Research`, on any branch: Munshot would download all its
   branches), using its job file in `munshot-launcher/.munshot/workflows/` on `main`, then start it
   by hand once. A good run's save step ends with `Saved <commit> to main` and, where
   it has follow-ups, `Follow-up <name>: started on GitHub` for each.
3. Leave its timer on. While both copies run, either one can lose a race and show one red run saying
   `main changed … of this job's files`; nothing is lost. **The GitHub timer stays on until the owner
   says to turn it off.**

## Turning a GitHub timer off (after the Munshot copy works)

In a pull request, delete the `schedule:` block (the `schedule:` line and its `- cron:` lines) from
`.github/workflows/<job>.yml`. **Keep `workflow_dispatch:`** — it is the backup, and News capture
recovery still uses it to restart a news capture whose data goes stale. Do **not** press "Disable
workflow" in GitHub: that removes the backup and makes the scheduler watchdog raise
`workflow-disabled`.

Once a workflow has no timer, the scheduler watchdog (`scripts/check-workflow-health.mjs`, run by
Filings health) no longer judges it by GitHub run history, so a moved job raises no false
"overdue" alarm. The data checks (Filings health, News publication health) still watch its data.

Two extra steps for the jobs other jobs start:

- **theme-tracker** and **private-company-news**: also delete their `workflow_run:` block on GitHub,
  and remove them from the `--follow-ups` of the Munshot jobs that start them (rss, market news,
  NSE announcements, private deals). Their Munshot timers then carry them. Until both steps are made, their GitHub
  timers stay on; `scripts/verify-munshot-jobs.mjs` fails if one goes off while a workflow_run or a
  Munshot follow-up still starts it.
- **rss-news-refresh and market-news-refresh write the same news files**, so their GitHub timers are
  turned off **together, in one pull request, and only after both Munshot copies are proven** (each
  started by hand and seen to save, then a few of its timed runs saved). They share one group
  (`market-news-capture`) on each side, but the two runners cannot see each other's group: with one
  on Munshot and the other on GitHub they would race for those files, and every lost race is a red
  run (nothing is overwritten, but the alarms are noise). Both went off together on 22 December 2026.
- **private-market-funding-copy** stays on GitHub: never turn its GitHub timer off.
- **technicals-refresh and price-move-verify** write the same files: turn their GitHub timers off
  together, and keep technicals-refresh's until market caps has another home (see *Batch 2*).
- **framework-answers-refresh and private-company-sectors** call Claude, which is paid, so with both
  copies on a timer every call is paid twice. Run each once by hand on Munshot, then switch its Munshot
  timer on and its GitHub timer off on the same day. One pull request removes both GitHub timers;
  `scripts/verify-munshot-jobs.mjs` keeps the moments they fired at and holds each Munshot timer to them.

## Note

`AGENTS.md` (*Background processing budget*) records this move as the owner's explicit request
(batch 1 on 19 December 2026, batch 2 on 21 December 2026) and lists the jobs copied so far; keep
that list in step with this file when a batch is added. Every GitHub timer stays on until the owner
says otherwise.
