#!/usr/bin/env bash
# Daily refresh: board snapshots (survivorship-free history), incremental backfills, leaderboards.
# Run by deploy/polymarket-daily.timer. One run at a time (perps jobs share one IP rate budget).
set -uo pipefail
cd "$(dirname "$0")/.."
NODE="${NODE:-node}"
LOG_DIR=data/logs
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/daily-$(date -u +%F).log"
exec 9>data/.daily.lock
flock -n 9 || { echo "another daily run holds the lock" >>"$LOG"; exit 0; }

step() { echo "== $(date -u +%T) $*" >>"$LOG"; "$NODE" "$@" >>"$LOG" 2>&1 || echo "!! failed: $*" >>"$LOG"; }

step scripts/perps-discover.mjs
step scripts/perps-backfill.mjs --board month:pnl --limit 1000
step scripts/perps-backfill.mjs --missing --limit 300
step scripts/perps-leaderboard.mjs --funding-top 60
step scripts/perps-portfolios.mjs --top 100
step scripts/pm-discover.mjs
step scripts/pm-backfill.mjs --board month:pnl --limit 500 --max-age-h 20
step scripts/pm-leaderboard.mjs
echo "== $(date -u +%T) done" >>"$LOG"
