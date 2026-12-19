# Repository size: what takes the space, and how to reduce it (plan only)

Written 19 December 2026, after GitHub warned on push that the repository "is approaching its size
quota". **Nothing here deletes a file or rewrites history**; every step below is a proposal for the
owner to approve.

## What takes the space

| Measure | Value |
| --- | --- |
| Size GitHub reports for the repository | about **81 GB** (`size` 81,255,420 KB in the GitHub API) |
| Commits on `main` | 16,284, about **229 a day** (18–19 December) |
| Files on `main` today | 16,012 files, about **1.2 GB** |

So about 98% of the space is **old versions of data files kept in history**, not today's files. Every
time a job commits a changed data file, git keeps a new compressed copy of it for ever. Regenerated
JSON compresses against its old version only partly, and a `.gz` file not at all.

What the jobs rewrote in one day (18 Dec 11:00 – 19 Dec 11:00 UTC; raw size of every changed file,
before git compresses it):

| Path | Rewritten in 24 h | Changes | Written by |
| --- | --- | --- | --- |
| `public/data/tradingview-news/` | 435 MB | 1,218 | TradingView portfolio news (29 commits) |
| `public/data/filing-capture/` | 356 MB | 1,715 | Insider trades refresh (filing capture) |
| `public/data/insider-trades.json` | 135 MB | 7 | Insider trades refresh |
| `public/data/corporate-actions.json` | 59 MB | 7 | Corporate actions refresh |
| `public/data/metric-history/` | 58 MB | 230 | Metric history refresh |
| `public/data/broker-channels/` | 39 MB | 10 | Broker channels refresh |
| `public/data/shareholding-filings.json.gz` | 37 MB | 3 | Investor holdings refresh (gzip: cannot be stored as a difference) |
| everything else | about 140 MB | | |
| **Total** | **about 1.26 GB a day** | | |

Largest folders on `main` today: `company-news` 421 MB, `filing-capture` 207 MB,
`announcements-archive` 107 MB, `metric-history` 62 MB, `news.parts` 57 MB, `market-news` 52 MB,
`nse-filings` 44 MB.

## How to reduce it

1. **Measure exactly, once.** On a machine with ~100 GB free, make one full mirror clone and run
   `git rev-list --objects --all | git cat-file --batch-check='%(objectsize:disk) %(rest)'` (or
   `git-sizer`) to rank paths by their real size in history. The table above ranks today's churn; this
   ranks what is already stored.
2. **Stop the growth (largest saving, no history change).** Move the files that change most out of
   git into storage that keeps only the latest copy, and let `deploy.yml` fetch them when it deploys —
   the way Mutual Funds (a GitHub Release), the alert pool and the announcement index (Actions
   artifacts) already work. In order of daily churn: TradingView news shards, filing capture,
   `insider-trades.json`, `corporate-actions.json`, metric history, broker channels,
   `shareholding-filings.json.gz`. These seven are about 1.1 GB of the 1.26 GB a day.
3. **Write less per run, for what stays in git.** Commit only when the content changed (TradingView
   commits 29 times a day); add new shard files instead of rewriting a whole month's file; keep key
   order stable so git can store small differences; do not keep gzip files in git.
4. **Watch it.** A weekly check of the size GitHub reports, with an alert before the next threshold.
5. **Getting the existing ~80 GB back** needs one of two owner decisions, both disruptive and neither
   done here: rewrite history (`git filter-repo` to drop old data versions, a force-push, every clone
   re-made, GitHub support to clean up), or start a fresh repository from today's files and keep this
   one read-only as the archive. Steps 2–4 are worth doing first either way, or the space fills again.
