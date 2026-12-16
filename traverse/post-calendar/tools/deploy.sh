#!/bin/bash
# Post calendar upload (2026-10-31): bash traverse/post-calendar/tools/deploy.sh [--check]
#   builds dist/ (index.html and sw.js minified like the other private desks; the rest as is), backs up what it replaces to
#   ~/upload-backups/before-postcal-<stamp>.tgz, uploads with ~/bin/safe-extract.sh (rename into place), and compares every file by md5.
#   --check: build and compare with the live copy, send nothing.
# Server: public_html/<path>/ (page, api/cal.php + api/linkedin-oauth.php, media/.htaccess) and post-calendar-tools/ (lib.php, linkedin.php, runner.php,
# public-path.txt) beside it;
# post-calendar-data/ (+ private/) made with chmod 700. Never touches post-calendar-data's files or the pictures in media/.
# 2026-12-09: one calendar per company (server/instances.php): the same page goes to every company's folder, the tools once.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; PC="$REPO/traverse/post-calendar"
PUBS="$(grep -o "'public' => '[a-z0-9-]*'" "$PC/server/instances.php" | sed "s/.*=> '//; s/'//" | tr '\n' ' ')"; SITE='$HOME/www/traverseplatforms.com'
[ -n "$PUBS" ] || { echo "no calendars in server/instances.php"; exit 1; }
SG_DEF=(bash /c/Users/SURGEI~1/.ssh/sg.sh trav); [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF=(bash $HOME/jarvis/bin/sg.sh trav); SG=("${SG_DEF[@]}"); [ -n "${JARVIS_SG:-}" ] && SG=($JARVIS_SG)   # 23 Nov: laptop or VM
MIN="$REPO/shared/tools/minify-public.cjs"; [ -d "$REPO/node_modules/terser" ] || MIN="$REPO/../../../shared/tools/minify-public.cjs"
STAMP="$(date +%Y%m%d-%H%M%S)"
D="$PC/dist"; rm -rf "${D:?}"; mkdir -p "$D/public/api" "$D/public/media" "$D/tools"
node "$MIN" "$PC/app" "$D/public" index.html sw.js onboard.js ads.js >/dev/null   # onboard.js: the brand guide interview (2026-12-11); ads.js: ads, Peak only (2026-12-14)
node "$MIN" "$REPO/shared/jv-chat" "$D/public" jv-chat.js >/dev/null   # J.A.R.V.I.S. chat (2026-11-21), shared with the Peak desk
# 11 Dec: the host caches scripts for a year (max-age=31536000), so the page asks for each by its own content stamp (?v=) and a change is seen at once
for JS in onboard.js ads.js jv-chat.js; do V="$(md5sum "$D/public/$JS" | cut -c1-10)"; sed -i "s#src=\"$JS\"#src=\"$JS?v=$V\"#; s#src=\"$JS?v=[0-9a-f]*\"#src=\"$JS?v=$V\"#" "$D/public/index.html"; grep -q "src=\"$JS?v=$V\"" "$D/public/index.html" || { echo "deploy: could not stamp $JS in index.html"; exit 1; }; done
cp "$PC/app/manifest.json" "$D/public/"   # the icons: per company, below (inst_icons)
cp "$PC/howto/posts-how-to.pdf" "$D/tools/how-to-use.pdf"   # 12 Dec 2026: the how-to, beside public_html; api/cal.php?action=howto serves it to a signed-in person
cp "$PC/app/api/cal.php" "$PC/app/api/linkedin-oauth.php" "$D/public/api/"; cp "$PC/app/media/.htaccess" "$D/public/media/"
cp "$PC/server/lib.php" "$PC/server/linkedin.php" "$PC/server/runner.php" "$PC/server/public-path.txt" "$PC/server/instances.php" "$PC/server/onboard.php" "$PC/server/onboard-api.php" "$PC/server/newsletter.php" "$PC/server/nl-bridge.php" "$PC/server/ads.php" "$D/tools/"   # + newsletters (2026-12-12)
mkdir -p "$D/jvtools"; cp "$REPO/shared/jv-chat/jv.php" "$REPO/shared/jv-chat/jv-look.php" "$REPO/shared/jv-chat/jv-history.php" "$D/jvtools/"   # 2026-12-11: jv-tools/ (jv.php posts build|guide; 15 Dec: jv-history.php, memory); deploy-desk.sh sends the same files
cp "$REPO/shared/jv-chat/jv-lib.php" "$D/tools/"   # the chat code cal.php and jv-tools/jv.php load (2026-11-21)
# 16 Dec 2026 (Matthew: icons "branded in the company colors"): each calendar gets its company's Posts icon (app/icons/<co>/, made by
# shared/app-icons/make.cjs): icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png; public.md5 is per calendar
inst_icons() { local co; co="$(grep -o "'[a-z]*' *=> \['public' => '$1'" "$PC/server/instances.php" | sed "s/^'\([a-z]*\)'.*/\1/")"; [ -n "$co" ] && [ -d "$PC/app/icons/$co" ] || { echo "no icons for $1"; exit 1; }
  cp "$PC/app/icons/$co/"* "$D/public/"; ( cd "$D/public" && find . -type f | sed 's#^\./##' | xargs md5sum ) | norm > "$D/public.md5"; }
norm() { tr -d '*' | awk '{print $1, $2}' | LC_ALL=C sort -k2; }   # "hash path", whatever md5sum's flavour
( cd "$D/public" && find . -type f | sed 's#^\./##' | xargs md5sum ) | norm > "$D/public.md5"
( cd "$D/tools" && find . -type f | sed 's#^\./##' | xargs md5sum ) | norm > "$D/tools.md5"
( cd "$D/jvtools" && find . -type f | sed 's#^\./##' | xargs md5sum ) | norm > "$D/jvtools.md5"
live() { "${SG[@]}" "cd $SITE/$1 2>/dev/null && md5sum $(awk '{printf "%s ", $2}' "$D/$2.md5") 2>/dev/null" < /dev/null | norm || true; }
if [ "${1:-}" = "--check" ]; then
  for PUBP in $PUBS; do inst_icons "$PUBP"; echo "page $PUBP:"; diff "$D/public.md5" <(live "public_html/$PUBP" public) && echo "  same as live"; done
  echo "tools:"; diff "$D/tools.md5" <(live post-calendar-tools tools) && echo "  same as live"
  echo "jv-tools:"; diff "$D/jvtools.md5" <(live jv-tools jvtools) && echo "  same as live"
  exit 0
fi
# back up what is there (nothing on the first upload)
BK="jv-tools"; for PUBP in $PUBS; do BK="$BK public_html/$PUBP/index.html public_html/$PUBP/sw.js public_html/$PUBP/onboard.js public_html/$PUBP/ads.js public_html/$PUBP/jv-chat.js public_html/$PUBP/manifest.json public_html/$PUBP/api/cal.php public_html/$PUBP/api/linkedin-oauth.php public_html/$PUBP/media/.htaccess public_html/$PUBP/icon.svg public_html/$PUBP/icon-192.png public_html/$PUBP/icon-512.png public_html/$PUBP/icon-maskable-512.png public_html/$PUBP/apple-touch-icon.png"; done
"${SG[@]}" "cd $SITE && mkdir -p \$HOME/upload-backups && f=\$(ls -d $BK post-calendar-tools 2>/dev/null || true); if [ -n \"\$f\" ]; then tar czf \$HOME/upload-backups/before-postcal-$STAMP.tgz \$f && echo backed up to upload-backups/before-postcal-$STAMP.tgz; else echo nothing to back up; fi" < /dev/null
ok=1
tar -C "$D/tools" -cf - . | "${SG[@]}" "mkdir -p $SITE/post-calendar-tools && \$HOME/bin/safe-extract.sh $SITE/post-calendar-tools -" > "$D/tools.placed"
diff "$D/tools.md5" <(norm < "$D/tools.placed") >/dev/null || { echo "tools: md5 MISMATCH"; ok=0; }
tar -C "$D/jvtools" -cf - . | "${SG[@]}" "mkdir -p $SITE/jv-tools && \$HOME/bin/safe-extract.sh $SITE/jv-tools -" > "$D/jvtools.placed"
diff "$D/jvtools.md5" <(norm < "$D/jvtools.placed") >/dev/null || { echo "jv-tools: md5 MISMATCH"; ok=0; }
for PUBP in $PUBS; do
  inst_icons "$PUBP"
  "${SG[@]}" "cd $SITE && mkdir -p public_html/$PUBP/media && chmod 755 public_html/$PUBP public_html/$PUBP/media" < /dev/null
  tar -C "$D/public" -cf - . | "${SG[@]}" "\$HOME/bin/safe-extract.sh $SITE/public_html/$PUBP -" > "$D/public.placed"
  diff "$D/public.md5" <(norm < "$D/public.placed") >/dev/null || { echo "page $PUBP: md5 MISMATCH"; ok=0; }
  "${SG[@]}" "php -l $SITE/public_html/$PUBP/api/cal.php && php -l $SITE/public_html/$PUBP/api/linkedin-oauth.php" < /dev/null
done
[ $ok = 1 ] && echo "uploaded: $(wc -l < "$D/public.md5") page files to each of $PUBS, $(wc -l < "$D/tools.md5") tool files, md5 match"
"${SG[@]}" "php -l $SITE/post-calendar-tools/lib.php && php -l $SITE/post-calendar-tools/linkedin.php && php -l $SITE/post-calendar-tools/runner.php && php -l $SITE/post-calendar-tools/instances.php && php -l $SITE/post-calendar-tools/onboard.php && php -l $SITE/post-calendar-tools/onboard-api.php && php -l $SITE/post-calendar-tools/newsletter.php && php -l $SITE/post-calendar-tools/nl-bridge.php && php -l $SITE/post-calendar-tools/ads.php && php -l $SITE/jv-tools/jv.php && php -l $SITE/jv-tools/jv-history.php" < /dev/null
