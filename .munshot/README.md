# Glow jobs on Munshot Actions — batch 1

Fourteen data jobs that run on GitHub Actions today also have a Munshot Actions copy here, in
`.munshot/workflows/`. Each copy runs **the same scripts on the same timer** as its GitHub copy in
`.github/workflows/` (timers are UTC, written exactly as on GitHub), plus a manual start. The
GitHub copies are unchanged and **their timers stay on** until each Munshot copy has been seen to work.

The shared steps live in one script, `.munshot/job.mjs`:

| Step | What it does |
| --- | --- |
| `prepare` | Node 22 (the setup-node step, else Node v22.24.0 from nodejs.org checked against its pinned SHA-256), curl for the five jobs whose scripts use it, and the commit this run starts from. |
| `run` | One collecting step. The key is removed from its environment whatever the runner passes. If the source refuses the runner (the same exit code the GitHub copy turns into a warning), nothing later runs and nothing is saved. |
| `save` | The only step given `GCR_GITHUB_TOKEN`. Saves the job's data files to `main`, then starts on GitHub the jobs that follow this one there. |

## The one key: `GCR_GITHUB_TOKEN`

A **fine-grained** GitHub personal access token:

- Resource owner: `techmuns`. Repository access: **Only select repositories → `Glow-Central-Research`**.
- Repository permissions: **Contents: Read and write** (to save data to `main`) and **Actions: Read
  and write** (to start the follow-up jobs). Metadata: Read is added automatically. Nothing else.
- Set an expiry date and a reminder to renew it. If the `techmuns` organisation requires approval for
  fine-grained tokens, an owner approves it once.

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
4. The change is put on top of the **newest** `main`, fetched one commit deep (the history is ~72 GB
   and is never fetched in full). If `main` changed any of this job's files since the run began,
   another run saved newer data first: **nothing is saved**, nothing is overwritten, and the next run
   starts from the newer copy. That is what the GitHub copies' `git rebase || abort` does too.
5. The commit says which job made it (`Munshot-Job: <name>`).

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
| the other nine | nothing besides Deploy |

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

| Job | Timer (UTC) | Needs | Ready? |
| --- | --- | --- | --- |
| rss-news-refresh | `20 * * * *` | curl | yes, switch on first |
| nse-announcements-refresh | `0 4-15 * * 1-5` | — | yes, switch on first |
| private-company-news | `47 * * * *` | — | yes, switch on first |
| market-news-refresh | `*/30 3-14 * * *`, `0 15-23,0-2 * * *` | curl | yes |
| private-deals-refresh | `23 * * * *` | curl | yes |
| private-company-profiles | `23 1,13 * * *` | — | yes (reads the committed funding file, its own fallback, because the step has no GitHub read key) |
| sector-kpis-refresh | `37 1 * * *` | curl | yes |
| fundamentals-refresh | `19 2 * * 0` | — | yes |
| fpi-activity-refresh | `30 14 * * 1-5`, `30 17 * * 1-5` | — | yes (no run artifact: Munshot ignores `upload-artifact`) |
| sheet-history-refresh | `43 2 * * 1-5` | — | yes |
| framework-ideas-archive | `23 */6 * * *` | — | yes |
| dcf-dash-sync | `37 3 * * *` | — | yes |
| theme-tracker | `53 * * * *` | curl | yes |
| private-market-funding-copy | `17 * * * *` | a GitHub read key | **no** — its copy step reads Sattva's release through GitHub's GraphQL API, which needs a key, and a collecting step may not have `GCR_GITHUB_TOKEN`. Keep it on GitHub. |

No batch-1 job reads BSE. **curl**: the runner has none, and two RSS publishers, Moneycontrol,
Screener's classification pages and the theme market reader refuse node's fetch. If curl is missing,
`prepare` installs it once with `apt-get install curl` (Debian's signed packages, as root). If you
would rather Munshot add curl to the runner image, do that and the step does nothing.

Memory: the heaviest step measured here (splitting the news archive) peaked at about 800 MB, inside
the 4 GB limit.

## Switching a job on

1. Make sure `GCR_GITHUB_TOKEN` is saved in Munshot.
2. Start the job by hand once. A good run's save step ends with `Saved <commit> to main` and, where
   it has follow-ups, `Follow-up <name>: started on GitHub` for each.
3. Leave its timer on. While both copies run, either one can lose a race and show one red run saying
   `main changed … of this job's files`; nothing is lost. Turn the GitHub timer off soon after.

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
- **rss-news-refresh / market-news-refresh**: they share one group (`market-news-capture`) on both
  sides, because both write the same news files; move them together.

## Note

`AGENTS.md` asks that no other runner be introduced. This move is the owner's explicit request
(19 December 2026).
