#!/bin/bash
# Upload the Traverse home and the Sixfold and Surge homes (8 Dec 2026) to public_html/home-bb5624/ on traverseplatforms.com.
#   bash assistant/home/deploy.sh <label> [--check]
# The pages and home.js go up as minified copies (shared/tools/minify-public.cjs: notes out); everything else as it is. Only files that differ
# from the live copy are sent. Each live file it replaces is backed up first (~/upload-backups/home-bb5624_<path>.before-<label>), sent as X.new,
# given the old file's mode (a new file: 644; manifest.json, sw.js, home.css and home.js 600, so SiteGround's front server does not cache them for 6 months),
# moved into place, and every md5 is compared after. Ends "deploy: OK" or "deploy: FAILED ...". Never removes a live file.
set -u
LABEL="${1:?label}"; CHECK=0; [ "${2:-}" = --check ] && CHECK=1
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$REPO" || exit 1; SRC=assistant/home
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"; SITE='$HOME/www/traverseplatforms.com'; PUB=public_html/home-bb5624
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
# 31 Dec 2026: consulting/ (a consulting client's online numbers page) and api/presence.php (its server; data in consulting-presence-data/)
# 12 Dec 2026: passkey sign-in: signin/ (the Sign-in page), pk.js (the Face ID button other apps load), api/passkey.php (the page's server)
MIN=(index.html sixfold/index.html surge/index.html traverse/index.html home.js signin/index.html pk.js consulting/index.html)
COPY=(.htaccess home.css manifest.json sw.js app-icons.js icon.svg traverse/icon.svg traverse/apple-touch-icon.png sixfold/icon.svg sixfold/apple-touch-icon.png surge/icon.svg surge/apple-touch-icon.png icon-192.png icon-512.png icon-maskable-512.png apple-touch-icon.png traverse-mark-color.svg traverse-mark-reverse.svg
  fonts/FamiljenGrotesk-700-normal.woff2 fonts/AtkinsonHyperlegible-400-normal.woff2 fonts/AtkinsonHyperlegible-700-normal.woff2 sixfold/sixfold-mark.svg surge/surge-wordmark-white.svg traverse/365-badge.png
  api/todo.php api/passkey.php api/numbers.php api/presence.php connections/index.php)
# 12 Dec 2026: the Connections list (assistant/connections/, names only) goes BESIDE public_html, in home-private/ (0700, files 0600); only
# connections/index.php reads it, for Matthew's one sign-in. Sent the same way (backup, .new, md5), under the names below.
# 13 Dec 2026: the homes' how-to is off the homes (Matthew: "Remove the how to use document from my main home page"); api/howto.php and
# home-private/how-to-use.pdf were moved off the server into ~/upload-backups/ (this script never removes a live file itself)
PRIV_SRC=(assistant/connections/connections.html assistant/connections/connections.pdf); PRIV=(connections.html connections.pdf); PDIR=home-private
node shared/tools/minify-public.cjs "$SRC" "$T/b" "${MIN[@]}" > /dev/null || { echo "deploy: FAILED (the minified build)"; exit 1; }
for f in "${COPY[@]}"; do mkdir -p "$T/b/$(dirname "$f")"; cp "$SRC/$f" "$T/b/$f"; done
ALL=("${MIN[@]}" "${COPY[@]}")
LIVE=$($SG "cd $SITE && for f in ${ALL[*]}; do if [ -f $PUB/\$f ]; then echo \"\$(md5sum < $PUB/\$f | cut -c1-32) \$f\"; else echo \"none \$f\"; fi; done" < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
SEND=()
for f in "${ALL[@]}"; do l=$(printf '%s\n' "$LIVE" | awk -v d="$f" '$2==d {print $1}'); [ -n "$l" ] || { echo "deploy: FAILED (no answer for $f)"; exit 1; }
  [ "$(md5sum < "$T/b/$f" | cut -c1-32)" = "$l" ] || { SEND+=("$f"); echo "  $f: to send ($([ "$l" = none ] && echo new || echo changed))"; }; done
for i in "${!PRIV[@]}"; do cp "${PRIV_SRC[$i]}" "$T/p_${PRIV[$i]}"; done
LIVEP=$($SG "cd $SITE && for f in ${PRIV[*]}; do if [ -f $PDIR/\$f ]; then echo \"\$(md5sum < $PDIR/\$f | cut -c1-32) \$f\"; else echo \"none \$f\"; fi; done" < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
SENDP=()
for f in "${PRIV[@]}"; do l=$(printf '%s\n' "$LIVEP" | awk -v d="$f" '$2==d {print $1}'); [ -n "$l" ] || { echo "deploy: FAILED (no answer for $PDIR/$f)"; exit 1; }
  [ "$(md5sum < "$T/p_$f" | cut -c1-32)" = "$l" ] || { SENDP+=("$f"); echo "  $PDIR/$f: to send ($([ "$l" = none ] && echo new || echo changed))"; }; done
[ $(( ${#SEND[@]} + ${#SENDP[@]} )) = 0 ] && { echo "nothing to send: live is the same"; echo "deploy: OK"; exit 0; }
[ "$CHECK" = 1 ] && { echo "check only: $(( ${#SEND[@]} + ${#SENDP[@]} )) file(s) would go"; exit 0; }
for f in "${SEND[@]}"; do d=$(dirname "$f"); b=$(basename "$f"); mode=644; case "$b" in manifest.json|sw.js|home.css|home.js|pk.js|app-icons.js) mode=600;; esac
  $SG "cd $SITE && mkdir -p $PUB/$d && cd $PUB/$d && mkdir -p \$HOME/upload-backups && { [ ! -f $b ] || cp -p $b \$HOME/upload-backups/home-bb5624_$(echo "$f" | tr '/' '_').before-$LABEL; } && cat > $b.new && { [ -f $b ] && chmod --reference=$b $b.new || chmod $mode $b.new; } && mv $b.new $b" < "$T/b/$f" \
    || { echo "deploy: FAILED at $f"; exit 1; }
done
for f in "${SENDP[@]}"; do
  $SG "cd $SITE && mkdir -p $PDIR && chmod 700 $PDIR && cd $PDIR && mkdir -p \$HOME/upload-backups && { [ ! -f $f ] || cp -p $f \$HOME/upload-backups/home-private_$f.before-$LABEL; } && cat > $f.new && chmod 600 $f.new && mv $f.new $f" < "$T/p_$f" \
    || { echo "deploy: FAILED at $PDIR/$f"; exit 1; }
done
BAD=0
if [ ${#SEND[@]} -gt 0 ]; then AFTER=$($SG "cd $SITE && for f in ${SEND[*]}; do echo \"\$(md5sum < $PUB/\$f | cut -c1-32) \$f\"; done" < /dev/null)
  for f in "${SEND[@]}"; do [ "$(printf '%s\n' "$AFTER" | awk -v d="$f" '$2==d {print $1}')" = "$(md5sum < "$T/b/$f" | cut -c1-32)" ] && echo "  $f: sent, md5 match" || { echo "  $f: md5 MISMATCH"; BAD=1; }; done; fi
if [ ${#SENDP[@]} -gt 0 ]; then AFTERP=$($SG "cd $SITE && for f in ${SENDP[*]}; do echo \"\$(md5sum < $PDIR/\$f | cut -c1-32) \$f\"; done" < /dev/null)
  for f in "${SENDP[@]}"; do [ "$(printf '%s\n' "$AFTERP" | awk -v d="$f" '$2==d {print $1}')" = "$(md5sum < "$T/p_$f" | cut -c1-32)" ] && echo "  $PDIR/$f: sent, md5 match" || { echo "  $PDIR/$f: md5 MISMATCH"; BAD=1; }; done; fi
[ "$BAD" = 0 ] && echo "deploy: OK ($(( ${#SEND[@]} + ${#SENDP[@]} )) file(s))" || { echo "deploy: FAILED (md5)"; exit 1; }
