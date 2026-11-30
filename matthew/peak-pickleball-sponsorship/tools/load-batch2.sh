#!/bin/bash
# Put Batch 2 (Dec) on the live Peak Sponsor Desk: ONLY after Matthew approves it (built 30 Nov 2026 and held for his review).
#   bash matthew/peak-pickleball-sponsorship/tools/load-batch2.sh            a dry run on live: checks and counts, writes nothing
#   bash matthew/peak-pickleball-sponsorship/tools/load-batch2.sh --go       loads it
# Before --go, the page must know the new list (else its cards show only under All): apply batches/batch-2-2026-12/ui-list-chip.patch
# (git apply), run the desk tests, commit, and deploy with tools/deploy-desk.sh. This script checks the live page for it and refuses if not.
# What it does: sends batch-2.json and tools/load-batch.php to ~/peak-batches/ on the server (outside public_html), then runs the loader
# there against the live desk (backup of seed.json, append the batch as list 'batch2', rebuild, compare counts: "load: OK").
# Nothing is emailed, queued or assigned; every card starts at To contact, owned by nobody.
# Undo: cp -p ~/www/traverseplatforms.com/peak-desk-data/seed.json.before-batch2-<time> .../seed.json && php .../api/desk.php rebuild
set -u
GO=""; [ "${1:-}" = "--go" ] && GO="--go"
if [ -n "$GO" ] && [ "${JARVIS_CLOUD:-}" = 1 ]; then
  W="${JARVIS_HOME:-$HOME/jarvis}/state/write-ok"
  [ -s "$W" ] && [ $(( $(date +%s) - $(stat -c %Y "$W") )) -lt 10800 ] || { echo "REFUSED (cloud): the laptop is on, so it does the live changes."; exit 1; }
fi
P="$(cd "$(dirname "$0")/.." && pwd)"; B="$P/batches/batch-2-2026-12/batch-2.json"
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"; SG="${JARVIS_SG:-$SG_DEF}"
SITE='$HOME/www/traverseplatforms.com'; DESK="$SITE/public_html/peak-desk-28d38d/api/desk.php"
[ -f "$B" ] || { echo "no batch file at $B"; exit 1; }
if ! $SG "grep -qE \"batch2: ?['\\\"]Batch 2 \\(Dec\\)\" $SITE/public_html/peak-desk-28d38d/index.html" < /dev/null; then
  echo "REFUSED: the live desk page does not know the Batch 2 list yet. Apply batches/batch-2-2026-12/ui-list-chip.patch, test, commit, deploy-desk.sh first."
  [ -z "$GO" ] && echo "(dry run continues so the counts can be read)" || exit 1
fi
$SG 'mkdir -p $HOME/peak-batches' < /dev/null || { echo "server not reachable"; exit 1; }
cat "$B" | $SG 'cat > $HOME/peak-batches/batch-2.json' && cat "$P/tools/load-batch.php" | $SG 'cat > $HOME/peak-batches/load-batch.php' || { echo "upload failed"; exit 1; }
LM=$(md5sum "$B" | cut -d' ' -f1); RM=$($SG 'md5sum $HOME/peak-batches/batch-2.json' < /dev/null | cut -d' ' -f1)
[ "$LM" = "$RM" ] || { echo "the uploaded batch differs (md5): stopping"; exit 1; }
$SG "php \$HOME/peak-batches/load-batch.php \$HOME/peak-batches/batch-2.json $DESK $GO" < /dev/null
