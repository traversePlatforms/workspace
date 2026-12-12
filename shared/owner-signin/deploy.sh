#!/bin/bash
# Upload the one-sign-in check (10 Dec 2026) and the passkey check (12 Dec 2026): shared/owner-signin/owner.php and passkey.php ->
# ~/www/traverseplatforms.com/owner-signin/ (beside public_html, never in it; folder 0700, files 0600). passkey.php makes its own data folder
# owner-signin/passkey-data/ (0700) on first use; this never sends or touches it. Each live file is backed up first
# (~/upload-backups/owner-signin_<file>.before-<label>), sent as .new, checked with php -l, moved into place, and its md5 compared.
# passkey.php goes before owner.php (owner.php loads it). Ends "deploy: OK" or "deploy: FAILED ...".
#   bash shared/owner-signin/deploy.sh <label> [--check]
set -u
LABEL="${1:?label}"; CHECK=0; [ "${2:-}" = --check ] && CHECK=1
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
SENT=0
for F in passkey.php owner.php; do
  SRC="$REPO/shared/owner-signin/$F"
  php -l "$SRC" > /dev/null || { echo "deploy: FAILED (php -l $F)"; exit 1; }
  WANT=$(md5sum < "$SRC" | cut -c1-32)
  LIVE=$($SG "f=~/www/traverseplatforms.com/owner-signin/$F; [ -f \$f ] && md5sum < \$f | cut -c1-32 || echo none" < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
  [ "$LIVE" = "$WANT" ] && { echo "  $F: live is the same"; continue; }
  [ "$CHECK" = 1 ] && { echo "  check only: $F would go ($([ "$LIVE" = none ] && echo new || echo changed))"; continue; }
  $SG "cd ~/www/traverseplatforms.com && mkdir -p owner-signin && chmod 700 owner-signin && cd owner-signin && mkdir -p ~/upload-backups && { [ ! -f $F ] || cp -p $F ~/upload-backups/owner-signin_$F.before-$LABEL; } && cat > $F.new && php -l $F.new > /dev/null && chmod 600 $F.new && mv $F.new $F" < "$SRC" || { echo "deploy: FAILED (upload $F)"; exit 1; }
  AFTER=$($SG "md5sum < ~/www/traverseplatforms.com/owner-signin/$F | cut -c1-32" < /dev/null)
  [ "$AFTER" = "$WANT" ] && { echo "  owner-signin/$F: sent, md5 match"; SENT=$((SENT+1)); } || { echo "deploy: FAILED (md5 $F)"; exit 1; }
done
[ "$CHECK" = 1 ] && exit 0
echo "deploy: OK ($SENT file(s))"
