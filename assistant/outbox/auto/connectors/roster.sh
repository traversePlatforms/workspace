#!/usr/bin/env bash
# Outbox automations: Peak's daily ROSTER (1 Dec 2026, the Patch rebuild). Runs on the cloud computer from the outbox-auto-roster timer
# (3:10 am, after the nightly pull). Everyone in CourtReserve opted in to marketing email (READ ONLY: GET only, the nightly pull's 1.1 s
# pacing; about 165 calls, 8 to 10 minutes) is streamed straight to the server's ingest for the birthday, the win-back and newsletter
# audiences; every CourtReserve email unsubscribe goes on Peak's suppression list. Nothing with a name or an address is written here.
# Its own unit (not inside the 10-minute poll, whose 9-minute limit it outgrew on its first run). It waits while the nightly pull runs.
# NOTHING SENDS.
set -uo pipefail
export TZ=America/Denver
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../../../.." && pwd)"
STATE="$HOME/.local/state/outbox-poll"; mkdir -p "$STATE"; chmod 700 "$STATE"; LOG="$STATE/poll.log"
CLI='/usr/local/bin/php ~/www/traverseplatforms.com/public_html/outbox-092b0f/auto/cli.php'
NIGHTLY="$REPO/matthew/clients/peak-pickleball/data/pulls/.nightly.lock"
exec 8>"$STATE/roster.lock"; flock -n 8 || { echo "$(date -Is) roster skip: already running" >> "$LOG"; exit 0; }
[ -e "$NIGHTLY" ] && flock -w 3600 "$NIGHTLY" true
# the roster is held in memory (never on disk) until it is read in full, then sent: an SSH session left idle for the 8 to 10 minutes of
# reading was dropped on 1 Dec, so the connection only opens once there is something to send
if R=$(node "$HERE/courtreserve.mjs" --roster --i-mean-it 2>>"$LOG") && [ -n "$R" ] && printf '%s' "$R" | bash "$HOME/jarvis/bin/sg.sh" trav "$CLI ingest peak courtreserve" >> "$LOG" 2>&1; then
  unset R; date +%F > "$STATE/roster.day"; echo "$(date -Is) roster ok" >> "$LOG"
else
  unset R; echo "$(date -Is) roster FAIL" >> "$LOG"
  bash "$REPO/assistant/jarvis/tools/jarvis-status.sh" needs "Outbox automations: Peak's daily roster (birthdays, win-back, newsletter audiences) failed. Nothing sends; it runs again tomorrow at 3:10 am." >/dev/null 2>&1 || true
  exit 1
fi
