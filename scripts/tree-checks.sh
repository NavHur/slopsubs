#!/usr/bin/env bash
# The shared file-size and complexity checks over every file, from the NavHur/actions in <dir>.
set -uo pipefail
cd "$(dirname "$0")/.."

status=0
# Without a base, the checks action measures complexity only.
SCOPE=tree BASE='' bash "$1/checks/run.sh" || status=1
# The report exits 0 even when it lists files over the cap.
over=$(python3 "$1/file-size/file_size.py" report) || status=1
echo "$over"
[[ $over == 'No file over '* ]] || status=1
exit "$status"
