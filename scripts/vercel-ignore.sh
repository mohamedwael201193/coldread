#!/usr/bin/env bash
# Vercel "Ignored Build Step" (vercel.json ignoreCommand), run from the project's root directory (app/ or api/).
# Exit 0 = skip the build, exit 1 = build (https://vercel.com/docs/project-configuration/project-settings#ignored-build-step).
# Builds only when a file the deployed output is made from changed since the last deployed commit
# (VERCEL_GIT_PREVIOUS_SHA, else HEAD^): the project's sources and configs, or the root package files.
# README/docs (*.md), unit tests, e2e specs and helper scripts that the build does not run never deploy.
# Any git error (shallow clone without the base, first deploy) builds, so a real change is never skipped.
# Note: Vercel still counts a skipped build as a deployment; this saves the build and keeps production unchanged.
set -u
project="${1:?app|api}"
base="${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}"
changed=$(git diff --name-only --relative "$base" HEAD -- . 2>/dev/null) || { echo "no diff base ($base): build"; exit 1; }
root=$(git diff --name-only "$base" HEAD -- ../package.json ../package-lock.json 2>/dev/null) || { echo "no diff base ($base): build"; exit 1; }
[ -n "$root" ] && { echo "root package files changed: build"; exit 1; }
[ -z "$changed" ] && { echo "nothing under $project/ changed since $base: skip"; exit 0; }
relevant=""
while IFS= read -r f; do
  case "$f" in
    *.md|test/*|e2e/*|test-results/*|playwright*.ts|vitest*.ts|eslint.config.*) continue ;;
  esac
  if [[ "$f" == scripts/* ]]; then
    # api's build runs its bundle scripts; app's build runs none of scripts/
    if [ "$project" = api ] && [[ "$f" == scripts/bundle-*.mjs || "$f" == scripts/common.mjs ]]; then :; else continue; fi
  fi
  relevant+="$f"$'\n'
done <<< "$changed"
if [ -z "$relevant" ]; then echo "only docs/tests/helper scripts changed under $project/ since $base: skip"; exit 0; fi
printf 'build, changed:\n%s' "$relevant" | head -20
exit 1
