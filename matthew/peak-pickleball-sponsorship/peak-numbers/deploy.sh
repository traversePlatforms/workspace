#!/bin/bash
# Upload Peak contracts at a glance (11 Dec 2026): peak-numbers/index.php and extra.php -> public_html/peak-numbers-7a33b1/ on
# traverseplatforms.com. Each live file is backed up first (~/upload-backups/peak-numbers_<file>.before-<label>), sent as .new, checked with
# php -l, moved into place, and its md5 compared. Only these two files; nothing else on the site is touched (the desk's data never).
# Ends "deploy: OK" or "deploy: FAILED ...".
#   bash matthew/peak-pickleball-sponsorship/peak-numbers/deploy.sh <label> [--check]
set -u
LABEL="${1:?label}"; CHECK=0; [ "${2:-}" = --check ] && CHECK=1
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
HERE="$(cd "$(dirname "$0")" && pwd)"; SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
DIR='~/www/traverseplatforms.com/public_html/peak-numbers-7a33b1'
for f in index.php extra.php; do php -l "$HERE/$f" > /dev/null || { echo "deploy: FAILED (php -l $f)"; exit 1; }; done
for f in index.php extra.php; do
  WANT=$(md5sum < "$HERE/$f" | cut -c1-32)
  LIVE=$($SG "f=$DIR/$f; [ -f \$f ] && md5sum < \$f | cut -c1-32 || echo none" < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
  [ "$LIVE" = "$WANT" ] && { echo "  $f: live is the same"; continue; }
  [ "$CHECK" = 1 ] && { echo "  $f: would go ($([ "$LIVE" = none ] && echo new || echo changed))"; continue; }
  $SG "mkdir -p $DIR && chmod 755 $DIR && cd $DIR && mkdir -p ~/upload-backups && { [ ! -f $f ] || cp -p $f ~/upload-backups/peak-numbers_$f.before-$LABEL; } && cat > $f.new && php -l $f.new > /dev/null && chmod 644 $f.new && mv $f.new $f" < "$HERE/$f" || { echo "deploy: FAILED (upload $f)"; exit 1; }
  AFTER=$($SG "md5sum < $DIR/$f | cut -c1-32" < /dev/null)
  [ "$AFTER" = "$WANT" ] && echo "  $f: sent, md5 match" || { echo "deploy: FAILED (md5 $f)"; exit 1; }
done
echo "deploy: OK"
