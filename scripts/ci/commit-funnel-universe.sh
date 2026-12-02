#!/usr/bin/env bash
# Commit the funnel universe artifacts straight to main, like every other capture. $1 is a short label
# for the commit message (e.g. "list" or "metrics"). Used by .github/workflows/funnel-universe-refresh.yml
# at two points: once to PUBLISH THE FULL LIST before the long per-company walk (so the universe goes live
# regardless of how far the walk gets), and once after to publish the metrics the walk filled. A no-op when
# nothing changed. No `set -e`: the push/rebase retry loop handles its own failures.
set -uo pipefail
label="${1:-refresh}"

git config user.name "github-actions[bot]"
git config user.email "github-actions[bot]@users.noreply.github.com"
git add public/data/funnel-fundamentals.json scripts/fixtures/funnel-universe-rich.json \
        scripts/fixtures/tracked-universe.csv public/data/tracked-universe.json
if git diff --cached --quiet; then
  echo "No funnel universe changes to commit (${label})."
  exit 0
fi
git commit -m "Funnel universe ${label} refresh ($(date -u +%Y-%m-%dT%H:%MZ))"
for i in 1 2 3 4; do
  if git push origin HEAD:main; then exit 0; fi
  git fetch origin main && (git rebase origin/main || git rebase --abort)
  sleep $((i * 5))
done
echo "::error::Could not push the funnel universe ${label} refresh after retries."
exit 1
