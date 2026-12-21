# Glow jobs on Munshot Actions — batch 1

Thirteen data jobs that run on GitHub Actions today also have a Munshot Actions job.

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
| rss-news-refresh | `20 * * * *` (hourly) | `20 * * * *` (hourly) | curl | yes, switch on first |
| nse-announcements-refresh | `30 9-20 * * 1-5` | `0 4-15 * * 1-5` | — | yes, switch on first |
| private-company-news | `47 * * * *` (hourly) | `47 * * * *` (hourly) | — | yes, switch on first |
| market-news-refresh | `*/30 9-19 * * *`, `0 20 * * *`, `30 0-8,20-23 * * *` | `*/30 3-14 * * *`, `0 15-23,0-2 * * *` | curl | yes |
| private-deals-refresh | `23 * * * *` (hourly) | `23 * * * *` (hourly) | curl | yes |
| private-company-profiles | `53 6,18 * * *` | `23 1,13 * * *` | — | yes (reads the committed funding file, its own fallback, because the step has no GitHub read key) |
| sector-kpis-refresh | `7 7 * * *` | `37 1 * * *` | curl | yes |
| fundamentals-refresh | `49 7 * * 0` | `19 2 * * 0` | — | yes |
| fpi-activity-refresh | `0 20 * * 1-5`, `0 23 * * 1-5` | `30 14 * * 1-5`, `30 17 * * 1-5` | — | yes (no run artifact: Munshot ignores `upload-artifact`) |
| sheet-history-refresh | `13 8 * * 1-5` | `43 2 * * 1-5` | — | yes |
| framework-ideas-archive | `53 5,11,17,23 * * *` | `23 */6 * * *` | — | yes |
| dcf-dash-sync | `7 9 * * *` | `37 3 * * *` | — | yes |
| theme-tracker | `53 * * * *` (hourly) | `53 * * * *` (hourly) | curl | yes |

**private-market-funding-copy stays on GitHub** and has no Munshot job: its copy step reads Sattva's
release through GitHub's GraphQL API, which needs a key, and a collecting step may not have
`GCR_GITHUB_TOKEN`.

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
  NSE announcements, private deals). Their Munshot timers then carry them.
- **rss-news-refresh and market-news-refresh write the same news files**, so their GitHub timers are
  turned off **together, in one pull request, and only after both Munshot copies are proven** (each
  started by hand and seen to save, then a few of its timed runs saved). They share one group
  (`market-news-capture`) on each side, but the two runners cannot see each other's group: with one
  on Munshot and the other on GitHub they would race for those files, and every lost race is a red
  run (nothing is overwritten, but the alarms are noise).
- **private-market-funding-copy** stays on GitHub: never turn its GitHub timer off.

## Note

`AGENTS.md` asks that no other runner be introduced. This move is the owner's explicit request
(19 December 2026). Every GitHub timer stays on until the owner says otherwise.
