#!/usr/bin/env bash
# Every check on a fresh clone, without secrets or a deploy; exits 0 only if all passed.
# buildbox runs it when main has changed and sets VITEST_MAX_WORKERS for the shared machine.
set -euo pipefail
cd "$(dirname "$0")/.."

# A hung step must fail the run.
[ -n "${CI_HEAVY_BOUNDED:-}" ] || CI_HEAVY_BOUNDED=1 exec timeout --kill-after=1m 30m bash scripts/ci-heavy.sh

export CI=true TSRS_FAST=1 PATH="$PWD/node_modules/.bin:$PATH"
# On disk, for this run and every tool in it: buildbox's /tmp is a RAM disk whose quota all its agents share.
mkdir -p "$HOME/.cache"
scratch=$(mktemp -d "$HOME/.cache/ci-heavy.XXXXXX")
export TMPDIR=$scratch
trap 'rm -rf "$scratch"' EXIT

bun install --frozen-lockfile
playwright-core install --only-shell chromium

# CI's lane runner and shared checks, at the version verify.yml pins.
bash scripts/fetch-actions.sh "$scratch/actions"
COMMANDS="shared-checks=bash scripts/tree-checks.sh '$scratch/actions'
check=vp check
doctor=vp run doctor
test=vp test run
build=vp build" bash "$scratch/actions/run-parallel/run.sh"

# The browser checks of docs/browser-checks.md, on that build. One at a time, since they
# wait fixed times for the page to settle; all run, so one failure does not hide another.
failed=
browser_check() {
	echo "== $1"
	node "scripts/$@" || failed+=" $1"
}
browser_check check-shared-links.ts
browser_check check-comparison-fit.ts
browser_check complexity-smoke.ts --out "$scratch/smoke"
[ -z "$failed" ] || {
	echo "ci-heavy: failed:$failed" >&2
	exit 1
}
echo 'ci-heavy: passed'
