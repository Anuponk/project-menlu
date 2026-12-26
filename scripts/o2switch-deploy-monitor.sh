#!/usr/bin/env bash
set -Eeuo pipefail
# Called every ten minutes by the o2switch cron. #1498: holds the daily publication window
# (scripts/o2switch-release-window.py), which alerts by itself, once a day at most.
# Its former fallback publication could not publish any more: it looked for a quality run
# on main, which pull requests have replaced (#1039).
exec python3 -B "${HOME}/lumen-staging/scripts/o2switch-release-window.py"
