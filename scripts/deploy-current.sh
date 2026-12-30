#!/usr/bin/env bash
# Publishes dist/ unless the run's commit left its branch tip, as when an old run is rerun.
set -euo pipefail
tip=$(git ls-remote origin "$GITHUB_REF")
if [[ ${tip%%$'\t'*} != "$GITHUB_SHA" ]]; then
	echo "::warning::Not deployed: ${GITHUB_SHA::7} is no longer the tip of $GITHUB_REF."
	exit 0
fi
vp exec wrangler deploy --message "${GITHUB_SHA::7}"
