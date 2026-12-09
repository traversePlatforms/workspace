#!/bin/bash
# Put the golf courses on the live Peak desk's Golf courses tab (9 Dec 2026, Nneka via Matthew).
#   bash matthew/peak-pickleball-sponsorship/tools/load-golf.sh <data/golf-courses-YYYY-MM-DD.json>         a dry run on live: what it would add
#   bash matthew/peak-pickleball-sponsorship/tools/load-golf.sh <data/golf-courses-YYYY-MM-DD.json> --go    loads them
# The list comes from tools/finders/golf-courses.cjs. The live page and the Peak email sender must know the golf list first (deploy the
# desk build 2026-12-09.3 and the sender's lib.php with the 'golf' skip): this script checks both on the server and refuses if not.
# What it does: sends the file to ~/peak-batches/ (outside public_html), backs up expo-events.log and desk.sqlite beside them
# (<file>.before-golf-<time>, cp -p), then runs `php desk.php golfload [--go]` there: each course is added the normal way (an xlead row and
# its phone / general email as an xcontact row, one commit each, under the desk's lock) by "Golf course list", so nobody owns them.
# Nothing is emailed, no look-up is queued, no data file is rewritten. A course already in the expo world (by name) is skipped.
# Undo: the loaded rows are expo-events.log lines with "by":"Golf course list"; Remove on each card, or restore the backups + desk.php rebuild.
set -u
F="${1:?the golf-courses JSON}"; GO=""; [ "${2:-}" = "--go" ] && GO="--go"
if [ -n "$GO" ] && [ "${JARVIS_CLOUD:-}" = 1 ]; then
  W="${JARVIS_HOME:-$HOME/jarvis}/state/write-ok"
  [ -s "$W" ] && [ $(( $(date +%s) - $(stat -c %Y "$W") )) -lt 10800 ] || { echo "REFUSED (cloud): the laptop is on, so it does the live changes."; exit 1; }
fi
[ -f "$F" ] || { echo "no file at $F"; exit 1; }
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"; SG="${JARVIS_SG:-$SG_DEF}"
SITE='$HOME/www/traverseplatforms.com'; API="$SITE/public_html/peak-desk-28d38d/api"; DATA="$SITE/peak-desk-data"
if ! $SG "grep -q 'GOLF_LIST' $API/desk-store.php && grep -q \"'golf' =>\" $SITE/public_html/outbox-092b0f/peak/lib.php" < /dev/null; then
  echo "REFUSED: the live desk or the Peak email sender does not know the golf list yet (deploy the desk and the sender's lib.php first)."
  [ -z "$GO" ] && echo "(dry run continues so the counts can be read)" || exit 1
fi
$SG 'mkdir -p $HOME/peak-batches' < /dev/null || { echo "server not reachable"; exit 1; }
B=$(basename "$F"); cat "$F" | $SG "cat > \$HOME/peak-batches/$B" || { echo "upload failed"; exit 1; }
LM=$(md5sum "$F" | cut -d' ' -f1); RM=$($SG "md5sum \$HOME/peak-batches/$B" < /dev/null | cut -d' ' -f1)
[ "$LM" = "$RM" ] || { echo "the uploaded file differs (md5): stopping"; exit 1; }
if [ -n "$GO" ]; then
  T=$(date +%Y%m%d-%H%M%S)
  $SG "cp -p $DATA/expo-events.log $DATA/expo-events.log.before-golf-$T && cp -p $DATA/desk.sqlite $DATA/desk.sqlite.before-golf-$T && echo backed up: expo-events.log, desk.sqlite .before-golf-$T" < /dev/null || { echo "backup failed: nothing loaded"; exit 1; }
fi
$SG "php $API/desk.php golfload $GO < \$HOME/peak-batches/$B" < /dev/null
