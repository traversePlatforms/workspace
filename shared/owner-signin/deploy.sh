#!/bin/bash
# Upload the one-sign-in check (10 Dec 2026): shared/owner-signin/owner.php -> ~/www/traverseplatforms.com/owner-signin/owner.php (beside
# public_html, never in it; folder 0700, file 0600). The live file is backed up first (~/upload-backups/owner-signin_owner.php.before-<label>),
# sent as .new, checked with php -l, moved into place, and its md5 compared. Ends "deploy: OK" or "deploy: FAILED ...".
#   bash shared/owner-signin/deploy.sh <label> [--check]
set -u
LABEL="${1:?label}"; CHECK=0; [ "${2:-}" = --check ] && CHECK=1
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; SRC="$REPO/shared/owner-signin/owner.php"
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
php -l "$SRC" > /dev/null || { echo "deploy: FAILED (php -l)"; exit 1; }
WANT=$(md5sum < "$SRC" | cut -c1-32)
LIVE=$($SG 'f=~/www/traverseplatforms.com/owner-signin/owner.php; [ -f $f ] && md5sum < $f | cut -c1-32 || echo none' < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
[ "$LIVE" = "$WANT" ] && { echo "nothing to send: live is the same"; echo "deploy: OK"; exit 0; }
[ "$CHECK" = 1 ] && { echo "check only: owner.php would go ($([ "$LIVE" = none ] && echo new || echo changed))"; exit 0; }
$SG "cd ~/www/traverseplatforms.com && mkdir -p owner-signin && chmod 700 owner-signin && cd owner-signin && mkdir -p ~/upload-backups && { [ ! -f owner.php ] || cp -p owner.php ~/upload-backups/owner-signin_owner.php.before-$LABEL; } && cat > owner.php.new && php -l owner.php.new > /dev/null && chmod 600 owner.php.new && mv owner.php.new owner.php" < "$SRC" || { echo "deploy: FAILED (upload)"; exit 1; }
AFTER=$($SG 'md5sum < ~/www/traverseplatforms.com/owner-signin/owner.php | cut -c1-32' < /dev/null)
[ "$AFTER" = "$WANT" ] && echo "  owner-signin/owner.php: sent, md5 match" && echo "deploy: OK" || { echo "deploy: FAILED (md5)"; exit 1; }
