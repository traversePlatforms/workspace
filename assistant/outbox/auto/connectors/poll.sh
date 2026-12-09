#!/usr/bin/env bash
# Outbox automations: the 10-minute poll (29 Nov 2026, Matthew: "go ahead and start app connections but go ahead and just connect peak also.
# If its read only there no harm is just making the attachment"). Runs on the cloud computer (Jarvis) from the outbox-auto-poll timer:
#   1. Peak <- CourtReserve, READ ONLY (GET only, the nightly pull's 1.1 s pacing; the key stays in ~/.ssh here). Skipped while the Peak
#      nightly pull holds its lock and from 2:25 to 2:45 am, so the two never share the key's 60 calls a minute. The facts are piped to the
#      server's ingest (only email, first name, consent and trigger facts; kept in outbox-auto-data, 0700).
#   2. On the server: `cli.php poll` reads the Sixfold app's and Traverse's own files there (read only) and runs the SHADOW for every workspace
#      that is on. (SiteGround's cron lives in Site Tools, so this timer starts it.)
#   3. Alerts: after 3 failures in a row, or an hour without a good poll, for CourtReserve or a server connector: jarvis-status.sh needs (once an hour at most).
# NOTHING SENDS: sending is off for every workspace and Live is not reachable.
set -uo pipefail
export TZ=America/Denver
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../../../.." && pwd)"
STATE="$HOME/.local/state/outbox-poll"; mkdir -p "$STATE"; chmod 700 "$STATE"; LOG="$STATE/poll.log"
CLI='/usr/local/bin/php ~/www/traverseplatforms.com/public_html/outbox-092b0f/auto/cli.php'   # Peak's Emails app (CourtReserve -> Peak)
# 9 Dec 2026: one Emails app per company, each with its own automations (Peak outbox-092b0f, Sixfold emails-946ea2, Traverse emails-e0c051;
# Surge has none). The server step polls and shadows each one in turn.
APPS='outbox-092b0f emails-946ea2 emails-e0c051'
EACH() { local c="" a; for a in $APPS; do c="$c${c:+ && }/usr/local/bin/php ~/www/traverseplatforms.com/public_html/$a/auto/cli.php $1"; done; printf '%s' "$c"; }
SG="bash $HOME/jarvis/bin/sg.sh trav"
NIGHTLY="$REPO/matthew/clients/peak-pickleball/data/pulls/.nightly.lock"
exec 9>"$STATE/poll.lock"; flock -n 9 || { echo "$(date -Is) skip: last poll still running" >> "$LOG"; exit 0; }
alert() {   # once an hour at most per subject
  local key="$1" msg="$2" f="$STATE/alerted-$1"
  if [ ! -f "$f" ] || [ $(( $(date +%s) - $(stat -c %Y "$f") )) -ge 3600 ]; then
    bash "$REPO/assistant/jarvis/tools/jarvis-status.sh" needs "$msg" >/dev/null 2>&1 || true; touch "$f"
  fi
}

# ---- 1. CourtReserve -> Peak
F="$STATE/cr.state"; fails=0; last=$(date +%s); [ -f "$F" ] && . "$F"
hm=$(date +%H%M)
if [ "$hm" -ge 0225 ] && [ "$hm" -le 0245 ]; then echo "$(date -Is) cr skip: nightly pull window" >> "$LOG"
elif [ -e "$NIGHTLY" ] && ! flock -n "$NIGHTLY" true; then echo "$(date -Is) cr skip: nightly pull running" >> "$LOG"
else
  if node "$HERE/courtreserve.mjs" --facts --i-mean-it 2>>"$LOG" | $SG "$CLI ingest peak courtreserve" >> "$LOG" 2>&1; then
    printf 'fails=0\nlast=%s\n' "$(date +%s)" > "$F"; echo "$(date -Is) cr ok" >> "$LOG"
  else
    fails=$((fails + 1)); printf 'fails=%s\nlast=%s\n' "$fails" "$last" > "$F"; echo "$(date -Is) cr FAIL ($fails in a row)" >> "$LOG"
    if [ "$fails" -ge 3 ] || [ $(( $(date +%s) - last )) -ge 3600 ]; then
      alert cr "Outbox automations: the CourtReserve poll for Peak has failed $fails times in a row (last good one $(date -d @"$last" '+%-I:%M %p')). Nothing sends; Peak's shadow is out of date."
    fi
  fi
fi

# ---- (1 Dec 2026) Peak's daily roster runs from its own unit, outbox-auto-roster (roster.sh), not here: it takes longer than this poll's limit.

# ---- 2. the server's own connectors (Sixfold app, Traverse) + the shadow for every workspace that is on
if out=$($SG "$(EACH poll) && echo --- && $(EACH pollstatus)" 2>&1); then
  echo "$(date -Is) server: $(echo "$out" | sed -n '1,/^---$/p' | grep -v '^---$' | tr '\n' ';')" >> "$LOG"
  now=$(date +%s)
  echo "$out" | sed -n '/^---$/,$p' | grep -v '^---$' | while read -r ws f ok err; do
    [ -z "$ws" ] && continue
    if [ "${f:-0}" -ge 3 ] || [ $(( now - ${ok:-0} )) -ge 3600 ]; then
      alert "srv-$ws" "Outbox automations: the $ws connector has failed $f times in a row (${err//_/ }). Nothing sends; its shadow is out of date."
    fi
  done
else
  echo "$(date -Is) server poll FAILED: $(echo "$out" | tail -1)" >> "$LOG"
  n=$(( $(cat "$STATE/srv.fails" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STATE/srv.fails"
  [ "$n" -ge 3 ] && alert srv "Outbox automations: the server poll (Sixfold app, Traverse, shadow) has failed $n times in a row. Nothing sends."
  exit 1
fi
echo 0 > "$STATE/srv.fails"
# keep the log short
tail -n 3000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
exit 0
