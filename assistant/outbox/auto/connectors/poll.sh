#!/usr/bin/env bash
# Outbox automations: the 10-minute CourtReserve poll for one workspace (29 Nov 2026). NOT INSTALLED and NOT SCHEDULED: Peak is not switching
# from Patch yet (Matthew, 29 Nov). When a client goes live, a VM timer runs this every 10 minutes (template units beside it), and it:
#   - skips while the Peak nightly pull holds its lock, and from 2:25 to 2:45 am (the nightly pull's start window), so the two never share the key's 60 calls a minute
#   - reads CourtReserve (GET only, the shared 1.1 s pacing) and pipes the facts to the server's ingest
#   - alerts Matthew (jarvis-status.sh needs) after 3 failed polls in a row, or 60 minutes without a good one
# Usage: poll.sh <workspace>
set -uo pipefail
export TZ=America/Denver
WS="${1:?workspace}"; HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../../../.." && pwd)"
STATE="$HOME/.local/state/outbox-poll"; mkdir -p "$STATE"; chmod 700 "$STATE"; F="$STATE/$WS.state"; LOG="$STATE/$WS.log"
NIGHTLY="$REPO/matthew/clients/peak-pickleball/data/pulls/.nightly.lock"
hm=$(date +%H%M); if [ "$hm" -ge 0225 ] && [ "$hm" -le 0245 ]; then echo "$(date -Is) skip: nightly pull window" >> "$LOG"; exit 0; fi
if [ -e "$NIGHTLY" ] && ! flock -n "$NIGHTLY" true; then echo "$(date -Is) skip: nightly pull running" >> "$LOG"; exit 0; fi
exec 9>"$STATE/$WS.lock"; flock -n 9 || { echo "$(date -Is) skip: last poll still running" >> "$LOG"; exit 0; }
fails=0; last=$(date +%s); [ -f "$F" ] && . "$F"
if node "$HERE/courtreserve.mjs" --facts --i-mean-it | bash "$HOME/jarvis/bin/sg.sh" trav "php ~/www/traverseplatforms.com/public_html/outbox-092b0f/auto/cli.php ingest $WS courtreserve" >> "$LOG" 2>&1; then
  printf 'fails=0\nlast=%s\n' "$(date +%s)" > "$F"; echo "$(date -Is) ok" >> "$LOG"; exit 0
fi
fails=$((fails + 1)); printf 'fails=%s\nlast=%s\n' "$fails" "$last" > "$F"; echo "$(date -Is) FAIL ($fails in a row)" >> "$LOG"
if [ "$fails" -ge 3 ] || [ $(( $(date +%s) - last )) -ge 3600 ]; then
  bash "$REPO/assistant/jarvis/tools/jarvis-status.sh" needs "Outbox automations: the CourtReserve poll for $WS has failed $fails times in a row (no good poll since $(date -d @"$last" '+%-I:%M %p')). Nothing sends; the shadow is out of date." || true
fi
exit 1
