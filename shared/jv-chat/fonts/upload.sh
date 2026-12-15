#!/bin/bash
# Upload the J.A.R.V.I.S. chat's fonts (14 Dec 2026) to public_html/jv-help-5e1c2a/fonts/ on traverseplatforms.com, the one shared spot every
# app's jv-chat.js loads them from. Any live copy that differs is backed up first (~/upload-backups/<name>.before-<label>); each file goes up
# as X.new, is moved into place (0644) and the md5 of every file is compared after. Ends "fonts: OK" or "fonts: FAILED ...".
#   bash shared/jv-chat/fonts/upload.sh <label>
set -u
LABEL="${1:?label}"; [[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
H="$(cd "$(dirname "$0")" && pwd)"; SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
D='$HOME/www/traverseplatforms.com/public_html/jv-help-5e1c2a/fonts'
$SG "mkdir -p $D ~/upload-backups && chmod 755 $D" < /dev/null || { echo "fonts: FAILED (server not reachable)"; exit 1; }
for f in inter.woff2 jetbrains-mono.woff2 rajdhani-600.woff2 rajdhani-700.woff2 OFL.txt; do
  want=$(md5sum "$H/$f" | cut -d' ' -f1)
  live=$($SG "[ -f $D/$f ] && md5sum $D/$f | cut -d' ' -f1 || echo none" < /dev/null)
  [ "$live" = "$want" ] && { echo "  $f: same as live"; continue; }
  [ "$live" != none ] && { $SG "cp -p $D/$f ~/upload-backups/jv-fonts_$f.before-$LABEL" < /dev/null || { echo "fonts: FAILED (backup of $f)"; exit 1; }; }
  $SG "cat > $D/$f.new && chmod 644 $D/$f.new && mv $D/$f.new $D/$f" < "$H/$f" || { echo "fonts: FAILED (sending $f)"; exit 1; }
  echo "  $f: sent"
done
BAD=0
for f in inter.woff2 jetbrains-mono.woff2 rajdhani-600.woff2 rajdhani-700.woff2 OFL.txt; do
  [ "$($SG "md5sum $D/$f | cut -d' ' -f1" < /dev/null)" = "$(md5sum "$H/$f" | cut -d' ' -f1)" ] || { echo "  $f: live md5 differs"; BAD=1; }
done
[ $BAD = 0 ] && echo "fonts: OK" || { echo "fonts: FAILED (md5)"; exit 1; }
