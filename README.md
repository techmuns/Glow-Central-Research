# munshot-launcher — how Glow's jobs run on Munshot Actions

**Nothing is started on Munshot from this repository, on any branch, this one included.** Munshot
downloads **every branch** of the repository a job is started on, not only the chosen branch, and
`techmuns/Glow-Central-Research` has 1,600+ branches (about 79 GB). So Glow's Munshot jobs are started
from a small private repository, **`techmuns/glow-central-munshot`, branch `main`**, which holds only
an exact copy of `launcher.mjs` and a README.

This branch is the **reviewed source** of what runs there:

- `launcher.mjs` — the launcher, below. The copy in `techmuns/glow-central-munshot` must stay exactly
  this file. **Whenever `launcher.mjs` changes, copy it there by hand** (the pull request that changes
  it says so); nothing copies it automatically, because no key here may write to that repository.
- `README.md` — this file;
- `.munshot/workflows/*.yml` — the job files (batch 1), each entered in Munshot as a job started from
  `techmuns/glow-central-munshot`.

Do not edit this branch by hand. Its source is the `munshot-launcher/` folder on `main`; a change
there is reviewed in a pull request like any other, and `.github/workflows/munshot-launcher-publish.yml`
copies the folder here as a new commit on this branch (never with `main`'s history).

## What one run does

1. **`node launcher.mjs start <job>`** makes a temporary copy of `main` in the system's temporary
   folder: one commit deep, without file contents (`git clone --depth=1 --filter=blob:none`), and with
   a sparse checkout of only what this job needs — `.munshot/`, the job's scripts and every module
   they import (the launcher finds them by reading the imports), and the data listed for the job in
   `.munshot/sparse.json` on `main`. Then the job's own prepare step (`.munshot/job.mjs prepare`):
   Node 22 and, where needed, curl.
2. **`node launcher.mjs run <job> … -- <command>`** runs each collecting step in the copy, exactly as
   the GitHub copy runs it. The key `GCR_GITHUB_TOKEN` never reaches these steps. A read guard is
   loaded into every Node process: reading, listing or testing for a file of `main` that the copy did
   not check out **fails the step** and names the file, even if the script catches the error. A job
   therefore cannot mistake a file it was not given for one that does not exist — for example rebuild
   an archive without its history. Fix: add the file to the job's `data` in `.munshot/sparse.json` on
   `main`.
3. **`node launcher.mjs save <job> …`** is the only step given `GCR_GITHUB_TOKEN`. It refuses to save
   a path that was not checked out whole, then runs `.munshot/job.mjs save` unchanged: the change is
   saved to `main` from its own temporary clone, on top of the newest `main`, **never over newer data**
   (if another run changed the same files first, nothing is saved), and the GitHub jobs that follow
   this one are started. The copy is then deleted.
4. **`node launcher.mjs cleanup <job>`** runs last whatever happened and deletes the copy if a failed
   step left it. A later start also removes this job's leftover and any copy older than six hours.

The launcher never runs git in Munshot's own checkout of `techmuns/glow-central-munshot` and writes
nothing into it. Its temporary copy is of `techmuns/Glow-Central-Research`'s `main` alone, one commit
deep, so Munshot never downloads this repository's branches.

## Measured (19 December 2026, start and collecting steps, nothing saved)

On 20 December 2026 all thirteen batch 1 jobs were run by hand on Munshot from
`techmuns/glow-central-munshot` and all thirteen passed and saved. Their Munshot timers are not on yet.


| Job | Time | Downloaded | Largest process |
| --- | --- | --- | --- |
| rss-news-refresh | 17.8 s | 15.4 MB | 587 MB |
| nse-announcements-refresh | 9.4 s | 8.3 MB | 120 MB |
| private-company-news | 8.2 s | 15.5 MB | 190 MB |

## Timers

Munshot reads a timer in **Indian time (IST)**, GitHub in UTC. Each job's timer here is its GitHub
timer rewritten to fire at the same moments; an hourly timer keeps its minute. The GitHub copies stay
on, timers included, until the owner turns one off (see `.munshot/README.md` on `main`).

## The one key

`GCR_GITHUB_TOKEN`: a fine-grained GitHub key for `techmuns/Glow-Central-Research` only, with
**Contents: Read and write** and **Actions: Read and write**. It must be made while signed in to
GitHub as `techmuns`: that is a personal account, so a collaborator's key cannot reach this
repository (steps in `.munshot/README.md` on `main`). It goes only to the save step, is never
printed, and if it is missing the save step stops and says so.
