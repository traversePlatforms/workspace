#!/bin/bash
# Upload the Hiring desk (phase 1, 2026-12-07; the same shape as the Peak desk's deploy-desk.sh).
#   bash matthew/hiring-system/tools/deploy-hiring.sh <label> [--check] [--base <git rev>]
# What goes: the page (index.html, minified with shared/tools/minify-public.cjs so "view source" has no notes), every api/*.php, the ZIP
# table (api/zips-co.txt), the apply page (apply/index.php) and the self-booking page (book/index.php, 7 Dec additions; api/feed.php
# is the calendar feed), the QR check-in page (checkin/index.php, 1 Jan 2027) and qrcode.js (its poster's QR maker). Live at public_html/hire-d219d7/ (a private path, linked nowhere).
# Only files that differ from the live copy are sent. Before anything is sent, each live file must still be what git <base> (default HEAD)
# would have uploaded, or what an earlier commit of that file would have: if someone changed it by hand since, it stops and sends nothing.
# Then each file is backed up (cp -p to ~/upload-backups/<name>.before-<label>), sent as X.new, checked (php -l), given the old file's
# mode, moved into place, and the md5 of every file compared after. Ends "deploy: OK" or "deploy: FAILED ...". --check: compare only.
# The data (hiring-data/, beside public_html: 0700 folders, 0600 files) is never touched here; the first deploy makes it empty and the
# API sets it up (php hire.php init, owner) from the command line.
set -u
LABEL="${1:?label, e.g. hp1-20261207}"; shift
CHECK=0; BASE=HEAD
while [ $# -gt 0 ]; do case "$1" in --check) CHECK=1; shift;; --base) BASE="${2:?rev}"; shift 2;; *) echo "unknown option: $1"; exit 2;; esac; done
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; P="$REPO/matthew/hiring-system"; SRC="matthew/hiring-system/app"; cd "$REPO" || exit 1
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
SITE='$HOME/www/traverseplatforms.com'; PUB="public_html/hire-d219d7"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir -p "$T/new" "$T/base/src" "$T/base/out" "$T/basejv"
node shared/tools/minify-public.cjs "$P/app" "$T/new" index.html > /dev/null && node shared/tools/minify-public.cjs shared/jv-chat "$T/new" jv-chat.js > /dev/null || { echo "deploy: FAILED (the minified build)"; exit 1; }
# the list: <file as built here>|<its source in git>|<where on the server, under the site>|<min|copy>
L=("$T/new/index.html|$SRC/index.html|$PUB/index.html|min")
for f in "$P"/app/api/*.php "$P"/app/api/zips-co.txt; do b=$(basename "$f"); L+=("$f|$SRC/api/$b|$PUB/api/$b|copy"); done
L+=("$T/new/jv-chat.js|shared/jv-chat/jv-chat.js|$PUB/jv-chat.js|min" "$REPO/shared/jv-chat/jv-lib.php|shared/jv-chat/jv-lib.php|$PUB/api/jv-lib.php|copy")   # J.A.R.V.I.S. (9 Dec)
L+=("$P/app/apply/index.php|$SRC/apply/index.php|$PUB/apply/index.php|copy")
L+=("$P/app/book/index.php|$SRC/book/index.php|$PUB/book/index.php|copy")
L+=("$P/app/q/index.php|$SRC/q/index.php|$PUB/q/index.php|copy")   # the round questionnaire page (9 Dec)
L+=("$P/app/checkin/index.php|$SRC/checkin/index.php|$PUB/checkin/index.php|copy" "$P/app/qrcode.js|$SRC/qrcode.js|$PUB/qrcode.js|copy")   # the QR check-in page and the QR maker for its poster (1 Jan 2027)
for e in "${L[@]}"; do IFS='|' read -r loc src dst how <<< "$e"
  n=$(echo "$dst" | tr '/' '_')
  if git cat-file -e "$BASE:$src" 2>/dev/null; then
    if [ "$how" = min ]; then git show "$BASE:$src" > "$T/base/src/$(basename "$src")"; node shared/tools/minify-public.cjs "$T/base/src" "$T/base/out" "$(basename "$src")" > /dev/null; cp "$T/base/out/$(basename "$src")" "$T/basejv/$n"
    else git show "$BASE:$src" > "$T/basejv/$n"; fi
  fi
done
md5of() { [ -f "$1" ] && md5sum "$1" | cut -d' ' -f1 || echo none; }
REMOTE=""; for e in "${L[@]}"; do IFS='|' read -r loc src dst how <<< "$e"; REMOTE="$REMOTE $dst"; done
LIVE=$($SG "cd $SITE && for f in$REMOTE; do if [ -f \"\$f\" ]; then md5sum \"\$f\"; else echo \"none \$f\"; fi; done" < /dev/null) || { echo "deploy: FAILED (server not reachable)"; exit 1; }
was_committed() {
  local src="$1" how="$2" want="$3" r bn; bn=$(basename "$src")
  for r in $(git log -n 40 --format=%h "$BASE" -- "$src" 2>/dev/null); do
    rm -rf "$T/hist"; mkdir -p "$T/hist/src" "$T/hist/out"
    git show "$r:$src" > "$T/hist/src/$bn" 2>/dev/null || continue
    if [ "$how" = min ]; then node shared/tools/minify-public.cjs "$T/hist/src" "$T/hist/out" "$bn" > /dev/null 2>&1 || continue; else cp "$T/hist/src/$bn" "$T/hist/out/$bn"; fi
    [ "$(md5of "$T/hist/out/$bn")" = "$want" ] && { echo "$r"; return 0; }
  done
  return 1
}
SEND=(); STOP=0
for e in "${L[@]}"; do IFS='|' read -r loc src dst how <<< "$e"
  n=$(echo "$dst" | tr '/' '_'); new=$(md5of "$loc"); base=$(md5of "$T/basejv/$n"); live=$(printf '%s\n' "$LIVE" | awk -v d="$dst" '$2==d {print $1}' | head -1)
  [ -n "$live" ] || { echo "  $dst: the server gave no answer for this file (its reply was cut short?)"; STOP=2; continue; }
  if [ "$new" = "$live" ]; then continue; fi
  if [ "$live" != "$base" ] && [ "$live" != none ]; then
    was=$(was_committed "$src" "$how" "$live") && { echo "  $dst: live is the version from git $was (older than $BASE)"; base="$live"; }
  fi
  if [ "$live" = none ]; then SEND+=("$e"); echo "  $dst: new on the server, to send"; continue; fi
  if [ "$live" != "$base" ]; then echo "  $dst: the live copy ($live) is not what $BASE uploads ($base) nor any earlier committed version: changed by someone else since. Stopping."; STOP=1; continue; fi
  SEND+=("$e"); echo "  $dst: to send"
done
[ "$STOP" = 2 ] && { echo "deploy: FAILED (the server's list of live files was incomplete; nothing sent, run it again)"; exit 1; }
[ "$STOP" = 1 ] && { echo "deploy: FAILED (live differs from git $BASE; nothing sent)"; exit 1; }
[ ${#SEND[@]} = 0 ] && { echo "nothing to send: live is the same"; echo "deploy: OK"; exit 0; }
[ "$CHECK" = 1 ] && { echo "check only: ${#SEND[@]} file(s) would go"; exit 0; }
# the data folder beside public_html, private, made once (never emptied)
$SG "cd $SITE && umask 077 && mkdir -p hiring-data && chmod 700 hiring-data" < /dev/null || { echo "deploy: FAILED (the data folder)"; exit 1; }
for e in "${SEND[@]}"; do IFS='|' read -r loc src dst how <<< "$e"
  bn=$(basename "$dst"); d=$(dirname "$dst"); lint=":"; case "$bn" in *.php) lint="php -l $bn.new > /dev/null";; esac
  cat "$loc" | $SG "cd $SITE && mkdir -p $d && cd $d && mkdir -p \$HOME/upload-backups && { [ ! -f $bn ] || cp -p $bn \$HOME/upload-backups/$(echo "$dst" | tr '/' '_').before-$LABEL; } && cat > $bn.new && $lint && { [ -f $bn ] && chmod --reference=$bn $bn.new || chmod 644 $bn.new; } && mv $bn.new $bn" \
    || { echo "deploy: FAILED at $dst (the files before it are live; backups are in ~/upload-backups/*.before-$LABEL)"; exit 1; }
done
AFTER=$($SG "cd $SITE && md5sum$REMOTE 2>/dev/null" < /dev/null)
BAD=0; for e in "${SEND[@]}"; do IFS='|' read -r loc src dst how <<< "$e"
  [ "$(printf '%s\n' "$AFTER" | awk -v d="$dst" '$2==d {print $1}')" = "$(md5of "$loc")" ] && echo "  $dst: sent, md5 match" || { echo "  $dst: md5 MISMATCH"; BAD=1; }
done
[ "$BAD" = 0 ] && echo "deploy: OK (${#SEND[@]} file(s); backups ~/upload-backups/*.before-$LABEL)" || { echo "deploy: FAILED (md5)"; exit 1; }
