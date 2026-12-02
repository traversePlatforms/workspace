#!/bin/bash
# Deploy the field app to traverseplatforms.com: Sixfold 365 + the five editions (2026-10-27, code review item 9).
#   bash traverse/ops/deploy-app.sh <label> [--check]   e.g. perf-regions; --check compares with live and sends nothing
# Run after building: (cd traverse/app && node i18n/sync-es.cjs && node ../editions/build-editions.cjs && node ../editions/minify-page.cjs)
# What it sends: Sixfold's page folder (index.html, version.txt, sw.js, es.json when present), api/rounds.php, billing.php, square-oauth.php,
# webpush.php; each edition's page folder (index.html, version.txt, q.html, sign.html, es.json when present) and its api/<name>-rounds,
# -billing, -sms, -webpush.php. Backup first (~/upload-backups/before-<label>-<stamp>.tgz), then ~/bin/safe-extract.sh renames every
# file into place (no half-written rounds.php ever served), md5 of every placed file against the local one, version stamps, and each
# API answering 401 to a signed-out request. Exits non-zero on any mismatch.
# Not sent here: the practice copy (bash traverse/ops/deploy-practice.sh) and the client installs built from editions/clients/*.json
# (bash traverse/ops/deploy-client.sh c-<slug>, e.g. c-houston-lawn-test, 2026-11-16): run both after this one, or they lag.
# + (2026-10-29) the website's checkout and central Stripe webhook (api/traverse-start.php, traverse-hook.php, traverse-clients-lib.php), the five
# client templates (traverse-shared/client-templates/, from build-editions.cjs) and traverse-tools/clients.php; then on the server
# "clients.php regen" remakes every client install's page and API from the new templates.
set -u
LABEL="${1:?usage: deploy-app.sh <label>}"
R0="/c/Users/Surge Inc/Desktop/claude test 2"; [ -d "$R0" ] || R0="$(cd "$(dirname "$0")/../.." && pwd)"   # off the laptop (the VM): the repo this script is in
R="${JARVIS_REPO:-$R0}/traverse"; D="$R/editions/dist/public_html"
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"   # off the laptop: the VM's own wrapper (VM-MAIN-WORKSPACE.md)
SG="${JARVIS_SG:-$SG_DEF}"
ST="$(mktemp -d)"; trap 'rm -rf "$ST"' EXIT
STAMP=$(date +%Y%m%d-%H%M%S)
[ "${2:-}" = "--check" ] && CG_CHECK=1; . "$R/ops/cloud-guard.sh"; cloud_guard_before "$LABEL" || exit 1   # two places can deploy since 19 Nov (the cloud J.A.R.V.I.S.): never older code over newer
cp_if() { [ -f "$1" ] && { mkdir -p "$ST/$2"; cp "$1" "$ST/$2/"; }; return 0; }
# the Spanish dictionary lives beside each page since 2026-10-27: without it a Spanish phone shows English, so it must be there
for p in summit tr-cb2e8587 ty-25604fff ts-016064fc tq-9cf8d9de tg-3b0b89e7 tx-5e1f0a3c; do
  f="$D/$p/es.json"; [ "$p" = summit ] && f="$R/app/summit-de59ae83/es.json"
  [ -s "$f" ] || { echo "MISSING $f: run node i18n/sync-es.cjs and build-editions.cjs first"; exit 1; }; done
# 18 Nov: refuse a stale build. Jen's 13:16 help-desk fix was committed and "deployed" (all checks passed) without a rebuild, so the old page
# went up again and she never saw it. The source page or rounds.php edited after the last build = build first.
SRCP="$R/app/summit-de59ae83/index.html"
for b in "$R/app/dist/summit-de59ae83/index.html" "$D/tr-cb2e8587/index.html"; do
  [ -s "$b" ] && [ ! "$SRCP" -nt "$b" ] || { echo "STALE BUILD: the source page is newer than $b. Build first: (cd traverse/app && node i18n/sync-es.cjs && node ../editions/build-editions.cjs && node ../editions/minify-page.cjs)"; exit 1; }; done
for f in index.html version.txt; do cp_if "$R/app/dist/summit-de59ae83/$f" summit-de59ae83; done
for f in sw.js es.json; do cp_if "$R/app/summit-de59ae83/$f" summit-de59ae83; done
for f in rounds.php billing.php square-oauth.php webpush.php; do cp_if "$R/app/api/$f" api; done
# Sixfold 365 customer emails' opens and clicks (2026-11-18): the tracker, public_html/m/index.php (source app/mailtrack/), standalone; since 2026-11-20 it
# finds a send in Sixfold's log, Traverse's (traverse-shared/mailtrack) or a client install's own. + Sixfold's eod-report.php and profit-check.php
# go with the other sixfold-tools now (2026-11-20: their emails are counted too; the server copies were the committed ones)
cp_if "$R/app/mailtrack/index.php" m
# Sign in with Google / Microsoft for Setup › Email (2026-10-30): the one callback and the library every install's rounds.php loads beside it
for f in mail-oauth.php mail-oauth-lib.php care-lib.php; do cp_if "$R/app/api/$f" api; done   # + plans and customer emails (care-lib.php, 2026-10-30), loaded the same way
# the editions' end-of-day email (2026-10-30): the shared drawing every install's rounds.php loads beside it
cp_if "$R/app/api/eod-lib.php" api
# opens and clicks for every other automatic email (2026-11-20): the one library every install's API, the website's demo/_lib.php, sixfold-tools
# and the post calendar load beside public_html/api; the tracker m/index.php (above) counts them all
cp_if "$R/app/api/mailtrack-lib.php" api
# the aerial photo tile cache (TR-52, 2026-10-31): one endpoint every install's page asks (../api/satcache.php), tiles kept in traverse-shared/satcache
cp_if "$R/app/api/satcache.php" api
# Facebook lead ads for the editions and client installs (2026-10-30): the one Connect Facebook callback and the library every install loads
for f in fb-oauth.php fb-leads-lib.php; do cp_if "$R/app/api/$f" api; done
# Jobber for Sync from another system (TR-46, 2026-10-31): the one Connect Jobber callback, the APP_DISCONNECT webhook and the library every install loads
for f in jobber-oauth.php jobber-hook.php jobber-lib.php; do cp_if "$R/app/api/$f" api; done
EDS="tr-cb2e8587 ty-25604fff ts-016064fc tq-9cf8d9de tg-3b0b89e7 tx-5e1f0a3c"   # + the solar contract-exit proof of concept (solarexit, 2026-11-30)
for e in $EDS; do for f in index.html version.txt q.html sign.html sw.js es.json; do cp_if "$D/$e/$f" "$e"; done; done
for a in traverse traverse-yards traverse-solar traverse-pest traverse-security traverse-solarexit; do for k in rounds billing sms webpush; do cp_if "$D/api/$a-$k.php" api; done; done
# the website's checkout, the central Stripe webhook and the client-install library (2026-10-29; the shared billing.php above is theirs too)
# + the website's find-my-app (traverse-findapp.php, 2026-10-30)
for f in traverse-clients-lib.php traverse-start.php traverse-hook.php traverse-findapp.php; do cp_if "$R/app/api/$f" api; done
# client installs made on the server (2026-10-29): each edition's client template goes to traverse-shared/client-templates/, and
# traverse-tools/clients.php with it; after the upload every client's page and API is remade from them (clients.php regen), so client
# installs get each deploy exactly when the editions do. Staged apart: they unpack beside public_html, not in it.
SH="$(mktemp -d)"; trap 'rm -rf "$ST" "$SH"' EXIT
TPL="$R/editions/dist/client-templates"
for e in roofing yards solar pest security; do [ -s "$TPL/$e/edition.json" ] || { echo "MISSING $TPL/$e: run build-editions.cjs first"; exit 1; }; done
mkdir -p "$SH/traverse-shared" "$SH/traverse-tools"; cp -r "$TPL" "$SH/traverse-shared/"; cp "$R/editions/dist/traverse-tools/clients.php" "$R/editions/dist/traverse-tools/push-alerts.sh" "$R/editions/dist/traverse-tools/fb-leads.php" "$SH/traverse-tools/"   # push-alerts.sh: + every client install's alerts; + fb-leads.php, the Facebook lead ads (2026-10-30)
# the rest of what push-alerts.sh runs every 5 minutes, and the storm job (review 9 Nov 2026: push-alerts.sh had been shipped with its
# "crm-sync.php --pull" line since 30 Oct while the server still ran the 8 Oct crm-sync.php, which knew no --pull, so the editions'
# Sync from another system never pulled on schedule). Everything the built traverse-tools folder holds goes up together now.
cp "$R/editions/dist/traverse-tools/crm-sync.php" "$R/editions/dist/traverse-tools/push-alerts.php" "$R/editions/dist/traverse-tools/storm-update.php" "$SH/traverse-tools/"
cp "$R/ops/billing-mark-live.php" "$SH/traverse-tools/"   # the command-line Release to client (ops/ is its source; the server copy was the 27 Oct one)
mkdir -p "$SH/sixfold-tools"; cp "$R/app/tools/nightly-backup.php" "$R/app/tools/regions-warm.php" "$R/app/tools/fuel-prices.php" "$R/app/tools/morning-email.php" "$R/app/tools/edition-eod.php" "$R/app/tools/care-sweep.php" "$R/app/tools/setup-trial-sweep.php" "$R/app/tools/prospect-bounce-scan.php" "$R/app/tools/prospect-bounce-log.php" "$R/app/tools/push-alerts.php" "$R/app/tools/eod-report.php" "$R/app/tools/profit-check.php" "$R/app/tools/measure-list.php" "$SH/sixfold-tools/"   # + Sixfold's push-alerts.php (9 Nov 2026: the server ran the 5 Oct copy; same behaviour with no --api, now the one file)   # + plans and customer emails (care-sweep.php) + the free-trial setup sweep (setup-trial-sweep.php, 2026-11-06) + the editions' end-of-day emails (2026-10-30); backups and the towns warm-up include client installs; + the weekly EIA fuel prices (2026-10-30)
for f in $(find "$SH" -name '*.php'); do php -l "$f" > /dev/null 2>&1 || { echo "LINT FAIL $f"; exit 1; }; done
cd "$ST" || exit 1
for f in $(find api -name '*.php'); do php -l "$f" > /dev/null 2>&1 || { echo "LINT FAIL $f"; exit 1; }; done
# 29 Nov 2026 (code review): the list is made before files.txt exists in this folder. The shell used to create files.txt first, so the list named
# itself, went into the package and was served at traverseplatforms.com/files.txt: every app folder and api file name, open to anyone.
LIST=$(find . -type f | sed 's#^\./##' | sort); printf '%s\n' "$LIST" > files.txt
N=$(wc -l < files.txt)
while IFS= read -r f; do md5sum "$f"; done < files.txt | sed 's/ \*/  /' | sort -k2 > local.md5
tar czf pkg.tgz -T files.txt
echo "deploy $LABEL: $N files, $(( $(stat -c %s pkg.tgz) / 1024 )) KB"
if [ "${2:-}" = "--check" ]; then   # compare with what is live, send nothing
  base64 -w0 files.txt | $SG "cd ~/www/traverseplatforms.com/public_html && base64 -d | while read f; do [ -f \"\$f\" ] && md5sum \"\$f\" || echo \"none  \$f\"; done" | sort -k2 > live.md5
  join -1 2 -2 2 local.md5 live.md5 | awk '$2!=$3{print "  differs: "$1} END{}'; echo "check only: $(join -1 2 -2 2 local.md5 live.md5 | awk '$2!=$3' | wc -l) of $N differ from live"; exit 0
fi
base64 -w0 files.txt | $SG "cd ~/www/traverseplatforms.com/public_html && base64 -d > /tmp/dl-$STAMP.txt && tar czf ~/upload-backups/before-$LABEL-$STAMP.tgz \$(while read f; do [ -f \"\$f\" ] && echo \"\$f\"; done < /tmp/dl-$STAMP.txt) && rm -f /tmp/dl-$STAMP.txt && echo backed-up" || { echo "backup FAILED"; exit 1; }
cat pkg.tgz | $SG "~/bin/safe-extract.sh ~/www/traverseplatforms.com/public_html -" | sed 's/ \*/  /' | sort -k2 > placed.md5 || { echo "upload FAILED"; exit 1; }
if diff -q local.md5 placed.md5 > /dev/null; then echo "MD5 MATCH ($N)"; else echo "MD5 MISMATCH"; diff local.md5 placed.md5 | head; exit 1; fi
# the client templates and clients.php, then every client install remade from them (2026-10-29)
( cd "$SH" && find . -type f | sed 's#^\./##' | sort > ../sh-files.txt && while IFS= read -r f; do md5sum "$f"; done < ../sh-files.txt | sed 's/ \*/  /' | sort -k2 > ../sh-local.md5 && tar czf ../sh.tgz -T ../sh-files.txt )
cat "$SH/../sh.tgz" | $SG "~/bin/safe-extract.sh ~/www/traverseplatforms.com -" | sed 's/ \*/  /' | sort -k2 > sh-placed.md5 || { echo "template upload FAILED"; exit 1; }
if diff -q "$SH/../sh-local.md5" sh-placed.md5 > /dev/null; then echo "templates MD5 MATCH ($(wc -l < sh-placed.md5))"; else echo "templates MD5 MISMATCH"; exit 1; fi
rm -f "$SH/../sh.tgz" "$SH/../sh-files.txt" "$SH/../sh-local.md5"
$SG "cd ~/www/traverseplatforms.com && php traverse-tools/clients.php regen && { php traverse-tools/clients.php check || echo '  (check: see above; the shared config waits for clients.php setup)'; }" < /dev/null || { echo "client regen FAILED"; exit 1; }
bad=0
# the checks are fetched FROM THE SERVER (one SSH call), not from this laptop: on 9 Nov 2026 SiteGround's bot captcha was answering the
# laptop's address with a 202 page, which would have failed every check below after a sound upload. Same checks, same pass rule.
CHK=$($SG 'U=https://traverseplatforms.com; for p in summit-de59ae83 tr-cb2e8587 ty-25604fff ts-016064fc tq-9cf8d9de tg-3b0b89e7 tx-5e1f0a3c; do echo "v $p $(curl -s "$U/$p/version.txt?x=$RANDOM" | head -c 40 | tr -d "\r\n")"; done
for a in rounds traverse-rounds traverse-yards-rounds traverse-solar-rounds traverse-pest-rounds traverse-security-rounds traverse-solarexit-rounds; do echo "a $a $(curl -s -o /dev/null -w "%{http_code}" "$U/api/$a.php?action=leads")"; done
echo "s $(curl -s -o /dev/null -w "%{http_code}" "$U/api/satcache.php?l=xx&z=1&x=0&y=0")"; echo "m $(curl -s -o /dev/null -w "%{http_code}" "$U/m/?c=0") $(curl -s -o /dev/null -w "%{http_code}:%{content_type}" "$U/m/?o=0")"; echo "j $(curl -s -o /dev/null -w "%{http_code}" "$U/api/jobber-oauth.php")"; echo "h $(curl -s -o /dev/null -w "%{http_code}" "$U/api/jobber-hook.php")"' < /dev/null)
chk() { printf '%s\n' "$CHK" | awk -v k="$1" -v n="$2" '$1==k && $2==n {print $3}'; }
for p in summit-de59ae83 $EDS; do
  [ -f "$p/version.txt" ] || continue
  live=$(chk v "$p"); want=$(cat "$p/version.txt")
  [ "$live" = "$want" ] && echo "  $p version $live" || { echo "  $p VERSION live=$live want=$want"; bad=1; }
done
for a in rounds traverse-rounds traverse-yards-rounds traverse-solar-rounds traverse-pest-rounds traverse-security-rounds traverse-solarexit-rounds; do
  c=$(chk a "$a"); [ "$c" = 401 ] || { echo "  api/$a.php answered $c"; bad=1; }
done
# the tile cache refuses anything but a Colorado NAIP tile (400), without fetching (TR-52)
c=$(printf '%s\n' "$CHK" | awk '$1=="s"{print $2}'); [ "$c" = 400 ] || { echo "  api/satcache.php answered $c"; bad=1; }
# the email tracker: a link it never sent answers 404 (no redirect), a broken open image still answers the image (2026-11-18)
c=$(printf '%s\n' "$CHK" | awk '$1=="m"{print $2" "$3}'); [ "$c" = "404 200:image/gif" ] || { echo "  m/ (email tracker) answered $c"; bad=1; }
# Jobber's callback with no state answers 400 in plain words; its webhook refuses a GET (405) (TR-46)
c=$(printf '%s\n' "$CHK" | awk '$1=="j"{print $2}'); [ "$c" = 400 ] || { echo "  api/jobber-oauth.php answered $c"; bad=1; }
c=$(printf '%s\n' "$CHK" | awk '$1=="h"{print $2}'); [ "$c" = 405 ] || { echo "  api/jobber-hook.php answered $c"; bad=1; }
[ $bad = 0 ] && echo "deploy $LABEL: all checks passed (backup before-$LABEL-$STAMP.tgz)" || { echo "deploy $LABEL: CHECK FAILED"; exit 1; }
cloud_guard_after "$LABEL"
# the towns answer rebuilt now, in the background on the server, so the first phone after a deploy doesn't wait 7-16 s (2026-10-29)
$SG "f=~/www/traverseplatforms.com/sixfold-tools/regions-warm.php; [ -f \$f ] && (nohup php \$f >> ~/www/traverseplatforms.com/sixfold-data/digest/regions-warm.log 2>&1 &) ; echo '  towns answer: warming in the background'" < /dev/null
echo "  next: bash traverse/ops/deploy-practice.sh$(cd "$R/editions/clients" 2>/dev/null && for f in *.json; do [ -f "$f" ] && printf ', bash traverse/ops/deploy-client.sh c-%s' "${f%.json}"; done)"
