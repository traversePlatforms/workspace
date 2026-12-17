#!/bin/bash
# Upload the Peak Sponsor Desk (2026-11-21, TASKS JV-APPS: written for J.A.R.V.I.S.'s own fixes, and used for its first deploy).
#   bash matthew/peak-pickleball-sponsorship/tools/deploy-desk.sh <label> [--check] [--base <git rev>]
# What goes: the page (index.html, sw.js and jv-chat.js, minified like before with shared/tools/minify-public.cjs), the home screen and
# the QR maker (home/, qr/, 5 Dec), every api/*.php, /peak-sign/index.php (30 Nov), the
# chat code api/jv-lib.php (from shared/jv-chat/), and the J.A.R.V.I.S. server tool jv-tools/jv.php (beside public_html, never served).
# Only files that differ from the live copy are sent. Before anything is sent, each live file must still be what git <base> (default HEAD)
# would have uploaded, or what an earlier commit of that file would have (29 Nov: so commits made since the last deploy go up without
# --base): if someone changed it by hand since, it stops and sends nothing. Then each file is backed up
# (cp -p to ~/upload-backups/<name>.before-<label>), sent as X.new, checked (php -l), given the old file's mode, moved into place, and the
# md5 of every file is compared after. Ends "deploy: OK" or "deploy: FAILED ...". --check: compare only, send nothing.
# The data (peak-desk-data/) is never touched. On the cloud J.A.R.V.I.S. machine it refuses unless that machine holds the write turn.
set -u
LABEL="${1:?label, e.g. jv-h20261121...}"; shift
CHECK=0; BASE=HEAD
while [ $# -gt 0 ]; do case "$1" in --check) CHECK=1; shift;; --base) BASE="${2:?rev}"; shift 2;; *) echo "unknown option: $1"; exit 2;; esac; done
[[ "$LABEL" =~ ^[A-Za-z0-9._-]{1,60}$ ]] || { echo "label: letters, digits, dot, dash, underscore"; exit 2; }
if [ "${JARVIS_CLOUD:-}" = 1 ] && [ "$CHECK" = 0 ]; then
  W="${JARVIS_HOME:-$HOME/jarvis}/state/write-ok"
  [ -s "$W" ] && [ $(( $(date +%s) - $(stat -c %Y "$W") )) -lt 10800 ] || { echo "REFUSED (cloud): the laptop is on, so it does the deploys. Queue this for the laptop (laptop-job.sh)."; exit 1; }
fi
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; P="$REPO/matthew/peak-pickleball-sponsorship"; cd "$REPO" || exit 1
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"; SG="${JARVIS_SG:-$SG_DEF}";   # 23 Nov: laptop or VM
 SITE='$HOME/www/traverseplatforms.com'; PUB="public_html/peak-desk-28d38d"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir -p "$T/new" "$T/base/src" "$T/base/out" "$T/basejv"
# the list: <file as built here> <its source in git (for the base)> <where on the server, under the site> <how: min|copy>
node shared/tools/minify-public.cjs "$P/app" "$T/new" index.html sw.js home/index.html qr/index.html numbers/index.html reviews/index.html contracts/index.html design/index.html tours/index.html commissions/index.html agreement/index.html va.js > /dev/null && node shared/tools/minify-public.cjs shared/jv-chat "$T/new" jv-chat.js > /dev/null || { echo "deploy: FAILED (the minified build)"; exit 1; }
L=()
for f in index.html sw.js; do L+=("$T/new/$f|matthew/peak-pickleball-sponsorship/app/$f|$PUB/$f|min"); done
L+=("$T/new/jv-chat.js|shared/jv-chat/jv-chat.js|$PUB/jv-chat.js|min")
for f in "$P"/app/api/*.php; do b=$(basename "$f"); L+=("$f|matthew/peak-pickleball-sponsorship/app/api/$b|$PUB/api/$b|copy"); done
L+=("$REPO/shared/jv-chat/jv-lib.php|shared/jv-chat/jv-lib.php|$PUB/api/jv-lib.php|copy" "$REPO/shared/jv-chat/jv.php|shared/jv-chat/jv.php|jv-tools/jv.php|copy" "$REPO/shared/jv-chat/jv-look.php|shared/jv-chat/jv-look.php|jv-tools/jv-look.php|copy" "$REPO/shared/jv-chat/jv-history.php|shared/jv-chat/jv-history.php|jv-tools/jv-history.php|copy")   # jv-look.php: 9 Dec, look/tool; jv-history.php: 15 Dec, memory
# 5 Dec: the Peak app's home screen and the QR maker (pages minified like the desk; the QR encoder qrcode.js goes as is, its MIT licence kept;
# the logo pictures and the home screen's manifest as they are). Their API is api/desk-qr.php, api/qr-lib.php and the redirect api/qr-go.php (above).
# 5 Dec later: Peak numbers (numbers/; its API is api/desk-numbers.php, above)
# 9 Dec: Review replies (reviews/; its API is api/desk-reviews.php, above; the server tool assistant-private/gbp-reviews.php goes up by hand, not here)
# 10 Dec: Contracts (contracts/; its API is api/desk-cosign.php, above)
# 11 Dec: Tours on the home screen, read only (tours/; its API is api/desk-tours-home.php, above). contracts/ now only sends people on to
# the one Contracts page, /peak-numbers-7a33b1/ (peak-numbers/deploy.sh)
# 10 Dec .6/.7: the Design studio (real for Matthew since .7; design/ and its Brand Kit logo files design/kit/; its API is api/desk-design.php, above;
# its photo copy peak-design-drive/ comes from tools/design-drive-sync.sh on the VM, its chat tool assistant-private/design-chat.php is uploaded by hand)
# 10 Dec .10: J.A.R.V.I.S. designs freely (api/design-lib.php, above, cleans and sizes it); the studio's fonts fonts/*.woff2 (SIL Open Font
# Licence, fonts/OFL.txt) and design/kit/swish-black.png. Its downloads are drawn by tools/design-render.mjs on the VM (not uploaded: it reads the
# render queue over SSH), and the chat tool assistant-private/design-chat.php still goes up by hand.
# 16 Dec: Digital business cards: api/card.php (the public card page, links.peakpickleball.us/c/<code>) and api/card-lib.php go with api/*.php;
# qr/card-icon.png is the card's home-screen icon; the card's logo is design/kit/logo-fit-white.png. The /c/ rule is in the site's root .htaccess.
# 13 Dec: va.js (See someone's home inside their apps: X-View-As on the Peak app pages' desk calls), minified like the pages
# 17 Dec: My commissions (commissions/; its API is api/desk-commissions.php, above; Matthew only)
for f in home/index.html qr/index.html numbers/index.html reviews/index.html contracts/index.html design/index.html tours/index.html commissions/index.html agreement/index.html va.js; do L+=("$T/new/$f|matthew/peak-pickleball-sponsorship/app/$f|$PUB/$f|min"); done
# 16 Dec 2026 (the rename: Waypoint, Base Camp, Benchmark; icons in Peak's colours from shared/app-icons/make.cjs): the desk's manifest and
# icons, Base Camp's (home/), each app's favicon and Apple icon, and app-icons.js (the tiles' icons; the home asks for it with ?v=)
for f in manifest.json icon.svg icon-192.png icon-512.png icon-maskable-512.png apple-touch-icon.png app-icons.js home/icon.svg home/icon-192.png home/icon-512.png home/icon-maskable-512.png home/apple-touch-icon.png \
  numbers/icon.svg numbers/apple-touch-icon.png qr/icon.svg qr/apple-touch-icon.png reviews/icon.svg reviews/apple-touch-icon.png tours/icon.svg tours/apple-touch-icon.png \
  design/icon.svg design/apple-touch-icon.png contracts/icon.svg contracts/apple-touch-icon.png; do L+=("$P/app/$f|matthew/peak-pickleball-sponsorship/app/$f|$PUB/$f|copy"); done
for f in home/manifest.json qr/qrcode.js qr/peak-mark.png qr/card-icon.png peak-logo.png design/kit/logo-fit-white.png design/kit/logo-fit-black.png design/kit/swish-white.png design/kit/slogan-white.png design/kit/swish-black.png fonts/golos-text.woff2 fonts/inter.woff2 fonts/montserrat.woff2 fonts/bebas-neue.woff2 fonts/great-vibes.woff2 fonts/cormorant-garamond.woff2 fonts/cormorant-garamond-italic.woff2 fonts/OFL.txt; do L+=("$P/app/$f|matthew/peak-pickleball-sponsorship/app/$f|$PUB/$f|copy"); done
L+=("$P/app/peak-sign/index.php|matthew/peak-pickleball-sponsorship/app/peak-sign/index.php|public_html/peak-sign/index.php|copy")   # 30 Nov: the public contract signing page (it requires api/sign.php)
L+=("$P/app/peak-autopay/index.php|matthew/peak-pickleball-sponsorship/app/peak-autopay/index.php|public_html/peak-autopay/index.php|copy")   # 7 Dec: the public ACH autopay page (it requires api/autopay.php)
L+=("$P/app/sign-agreement/index.php|matthew/peak-pickleball-sponsorship/app/sign-agreement/index.php|public_html/sign-agreement/index.php|copy")   # 17 Dec: Scott's signing page for Matthew's own services agreement (it requires api/agreement-sign.php); agreement/ is Matthew's own page (api/desk-agreement.php)
# what git <base> would have uploaded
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
# was_committed <source in git> <min|copy> <live md5>: the newest of the last 40 commits (reachable from the base) whose version of that
# file, built the same way, is the live copy. Prints its short id; fails when none is (then someone changed live by hand).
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
  # 4 Dec (code review): the server answers "none <file>" for a file it does not have. No line at all means its answer was cut short, and
  # since "none" now means "new, send it", a cut answer would have sent every file over live without the hand-change check
  [ -n "$live" ] || { echo "  $dst: the server gave no answer for this file (its reply was cut short?)"; STOP=2; continue; }
  if [ "$new" = "$live" ]; then continue; fi
  if [ "$live" != "$base" ] && [ "$live" != none ]; then   # 29 Nov: not the base, but an earlier committed version of the same file is still ours (a commit made since the last deploy)
    was=$(was_committed "$src" "$how" "$live") && { echo "  $dst: live is the version from git $was (older than $BASE)"; base="$live"; }
  fi
  if [ "$live" = none ]; then SEND+=("$e"); echo "  $dst: new on the server, to send"; continue; fi   # 4 Dec: a file new in git (desk-suggest.php) has no live copy to protect
  if [ "$live" != "$base" ]; then echo "  $dst: the live copy ($live) is not what $BASE uploads ($base) nor any earlier committed version: changed by someone else since. Stopping."; STOP=1; continue; fi
  SEND+=("$e"); echo "  $dst: to send${CHECK:+}"
done
[ "$STOP" = 2 ] && { echo "deploy: FAILED (the server's list of live files was incomplete; nothing sent, run it again)"; exit 1; }
[ "$STOP" = 1 ] && { echo "deploy: FAILED (live differs from git $BASE; nothing sent)"; exit 1; }
[ ${#SEND[@]} = 0 ] && { echo "nothing to send: live is the same"; echo "deploy: OK"; exit 0; }
[ "$CHECK" = 1 ] && { echo "check only: ${#SEND[@]} file(s) would go"; exit 0; }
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
