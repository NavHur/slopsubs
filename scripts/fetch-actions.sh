#!/usr/bin/env bash
# Fetches NavHur/actions into <dir> at the commit verify.yml pins its checks to.
set -euo pipefail
cd "$(dirname "$0")/.."

pin=$(sed -nE 's|.*uses: NavHur/actions/checks@([0-9a-f]{40}).*|\1|p' .github/workflows/verify.yml | sort -u)
# An empty or unmatched refspec would fetch the default branch instead.
[[ $pin =~ ^[0-9a-f]{40}$ ]] || {
	echo 'fetch-actions: verify.yml must pin NavHur/actions/checks to one full SHA' >&2
	exit 1
}
git init -q "$1"
git -C "$1" fetch -q --depth 1 https://github.com/NavHur/actions.git "$pin"
git -C "$1" checkout -q FETCH_HEAD
