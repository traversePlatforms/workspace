#!/bin/bash
# Upload Sponsor fulfillment (28 Dec 2026) to public_html/fulfill-7ac602/ on traverseplatforms.com, its data folder fulfill-data/ beside
# public_html (0700; this script only makes it, never writes its files).
#   bash traverse/sponsor-fulfill/deploy.sh <label> [--check]
# Only files that differ from the live copy are sent. Each live file it replaces is backed up first (~/upload-backups/fulfill-7ac602_<f>.before-<label>),
# sent as <f>.new, php -l'd (PHP files), moved into place, and every md5 is compared after. Ends "deploy: OK" or "deploy: FAILED ...".
set -u
LABEL="${1:?label}"; CHECK=0; [ "${2:-}" = --check ] && CHECK=1
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
SRC="$(cd "$(dirname "$0")" && pwd)/public"
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"; SITE='$HOME/www/traverseplatforms.com'; PUB=public_html/fulfill-7ac602
FILES=(index.html app.js app.css qrcode.js api.php auth.php lib.php done.php q.php run.php .htaccess)
LIVE=$($SG "cd $SITE && mkdir -p fulfill-data && chmod 700 fulfill-data && mkdir -p $PUB && for f in ${FILES[*]}; do if [ -f $PUB/\$f ]; then echo \"\$(md5sum < $PUB/\$f | cut -c1-32) \$f\"; else echo \"none \$f\"; fi; done" < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
SEND=()
for f in "${FILES[@]}"; do l=$(printf '%s\n' "$LIVE" | awk -v d="$f" '$2==d {print $1}'); [ -n "$l" ] || { echo "deploy: FAILED (no answer for $f)"; exit 1; }
  [ "$(md5sum < "$SRC/$f" | cut -c1-32)" = "$l" ] || { SEND+=("$f"); echo "  $f: to send ($([ "$l" = none ] && echo new || echo changed))"; }; done
[ ${#SEND[@]} = 0 ] && { echo "nothing to send: live is the same"; echo "deploy: OK"; exit 0; }
[ "$CHECK" = 1 ] && { echo "check only: ${#SEND[@]} file(s) would go"; exit 0; }
for f in "${SEND[@]}"; do
  LINT=true; case "$f" in *.php) LINT="php -l $f.new > /dev/null";; esac
  $SG "cd $SITE/$PUB && mkdir -p \$HOME/upload-backups && { [ ! -f $f ] || cp -p $f \$HOME/upload-backups/fulfill-7ac602_$f.before-$LABEL; } && cat > $f.new && chmod 644 $f.new && { $LINT || { rm -f $f.new; echo 'php -l failed'; exit 1; }; } && mv $f.new $f" < "$SRC/$f" \
    || { echo "deploy: FAILED at $f"; exit 1; }
done
AFTER=$($SG "cd $SITE && for f in ${SEND[*]}; do echo \"\$(md5sum < $PUB/\$f | cut -c1-32) \$f\"; done" < /dev/null); BAD=0
for f in "${SEND[@]}"; do [ "$(printf '%s\n' "$AFTER" | awk -v d="$f" '$2==d {print $1}')" = "$(md5sum < "$SRC/$f" | cut -c1-32)" ] && echo "  $f: sent, md5 match" || { echo "  $f: md5 MISMATCH"; BAD=1; }; done
[ "$BAD" = 0 ] && echo "deploy: OK (${#SEND[@]} file(s))" || { echo "deploy: FAILED (md5)"; exit 1; }
