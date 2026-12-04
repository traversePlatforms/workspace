#!/bin/bash
# Monthly permit refresh (Matthew 2026-10-11): re-roof and solar permits re-fetched from the three sources that publish them
# (Pikes Peak Regional Building, Douglas County, Centennial), the per-town permit files rebuilt, and the ones that changed
# uploaded to every Traverse install that carries permits (Roofing and Solar today), with a backup first and an md5 check.
# Parker and Thornton came from records requests (files, not a feed): they are rebuilt from the files already here and only
# change when a new request is answered.
# 2026-10-29 (permits per trade, every edition): the open-data cities too, Denver, Aurora, Boulder and Longmont (fetch-open.mjs),
# and every kind the departments record (new building, addition, pool, fence, deck, irrigation, landscaping). Each edition's
# permit files carry only its own kinds (build-editions.cjs); the upload goes to every install that already carries permit files.
# Aurora's and Longmont's feeds are rolling windows (about five years and two), so they shrink a little as old months drop off.
#
# Safety: nothing is uploaded if a source or a town comes back noticeably smaller than last time (a site down or changed
# its format looks like that), or if any step fails. The previous source files are put back. One line per run in
# traverse/ops/logs/permit-refresh.log; the full output of the last run beside it.
# Run by Windows Task Scheduler ("Traverse permit refresh", 1st of each month, 4:10 am; runs when the laptop next wakes if
# it was off). By hand:  bash traverse/ops/refresh-permits.sh  [--no-upload]
# 23 Nov: once the VM runs this job (runs-on-vm.txt), the laptop's Windows task stands down
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) grep -qx "refresh-permits" "$(dirname "${BASH_SOURCE[0]}")/runs-on-vm.txt" 2>/dev/null && { echo "$(date '+%F %T') refresh-permits: runs on the cloud computer now (runs-on-vm.txt); not run here" >> "$(dirname "${BASH_SOURCE[0]}")/logs/runs-on-vm.log"; exit 0; };; esac
set -u
exec < /dev/null   # review 12 Nov: md5sum fails when a job is started with its input closed (push-edition.sh, 11 Nov), and here that read as "no change"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"   # 23 Nov: the laptop or the VM (VM-MAIN-WORKSPACE.md)
[ -d "/c/Users/Surge Inc/AppData/Local/nodejs" ] && export PATH="/c/Users/Surge Inc/AppData/Local/nodejs:/usr/bin:/mingw64/bin:$PATH"
P="$REPO/traverse/data-pipeline/door-territory/permits"
DATA="$REPO/traverse/app/data/rounds"
ED="$REPO/traverse/editions"
LOGD="$REPO/traverse/ops/logs"; mkdir -p "$LOGD"
LOG="$LOGD/permit-refresh.log"; OUT="$LOGD/permit-refresh-last.out"
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"; SG="${JARVIS_SG:-$SG_DEF}"
UPLOAD=1; [ "${1:-}" = "--no-upload" ] && UPLOAD=0
ONLYUP=0; [ "${1:-}" = "--upload-only" ] && ONLYUP=1   # send what the last run built (it must be less than a day old)
STAMP=$(date +%Y-%m-%d)
LOCK="$LOGD/permit-refresh.lock"
# 4 Dec (code review): one heavy data job at a time on the cloud computer (see refresh-weekly.sh): the second one waits, up to 6 hours
if command -v flock >/dev/null 2>&1; then exec 9> "$LOGD/refresh-heavy.lock"; flock -w 21600 9 || { echo "$STAMP STOPPED: another refresh job was still running after 6 hours" >> "$LOG"; exit 1; }; fi
# 29 Nov: a lock left by a run that was killed (reboot, out of memory) is cleared after 13 hours (the timer allows a run 12): before, every
# later run logged "skipped" and ended ok, for good
[ -d "$LOCK" ] && [ -n "$(find "$LOCK" -maxdepth 0 -mmin +780 2>/dev/null)" ] && rmdir "$LOCK" 2>/dev/null && echo "$STAMP cleared a lock left by a run that never finished" >> "$LOG"
if ! mkdir "$LOCK" 2>/dev/null; then echo "$STAMP skipped: another run holds the lock" >> "$LOG"; exit 0; fi
trap 'rmdir "$LOCK" 2>/dev/null; [ -n "${SAVE:-}" ] && rm -rf "$SAVE"' EXIT   # 29 Nov: the saved copies too (each stopped run left ~340 MB in /tmp)
exec > "$OUT" 2>&1
say() { echo "$(date +%H:%M:%S) $*"; }
fail() { say "STOPPED: $*"; echo "$STAMP STOPPED: $*" >> "$LOG"; restore; exit 1; }
SAVE=$(mktemp -d)
SOURCES="pprbd douglas centennial denver aurora boulder longmont"
OPEN=" denver aurora boulder longmont "   # read by fetch-open.mjs <city>
restore() { for f in $SOURCES; do [ -f "$SAVE/$f-permits.json" ] && cp "$SAVE/$f-permits.json" "$P/$f-permits.json"; done; for f in "$SAVE"/app-permit-*.json; do [ -f "$f" ] && cp "$f" "$DATA/$(basename "$f" | sed 's/^app-//')"; done; }

# counts before
count() { node -e "const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));const o=j.permits||j.doors||{};console.log(Array.isArray(o)?o.length:Object.keys(o).length)" "$1" 2>/dev/null || echo 0; }
for f in $SOURCES; do cp "$P/$f-permits.json" "$SAVE/" 2>/dev/null; eval "BEFORE_$f=$(count "$P/$f-permits.json")"; done
for f in "$DATA"/permit-*.json; do cp "$f" "$SAVE/app-$(basename "$f")"; done

if [ $ONLYUP = 1 ]; then
  fresh=$(find "$ED/dist" -path '*-data/rounds/permit-index.json' -mmin -1440 2>/dev/null | head -1)
  [ -n "$fresh" ] || fail "--upload-only: no permit files built in the last day; run without it"
  say "upload only: using the permit files built $(date -r "$fresh" '+%Y-%m-%d %H:%M')"
else
# 1. fetch
cd "$P" || fail "no permits folder"
for f in $SOURCES; do
  say "fetch $f"
  if [ "${OPEN#* $f }" != "$OPEN" ]; then node fetch-open.mjs "$f" || fail "fetch-open.mjs $f failed"
  else node "fetch-$f.mjs" || fail "fetch-$f.mjs failed"; fi
  n=$(count "$P/$f-permits.json"); eval "b=\$BEFORE_$f"
  say "  $f: $b -> $n permits"
  [ "$n" -ge $(( b * 95 / 100 )) ] || fail "$f came back with $n permits, last time $b (more than 5% fewer)"
done

# 2. rebuild the per-town files, then compare each town with last time
say "build-permits"
node build-permits.mjs || fail "build-permits.mjs failed"
for f in "$SAVE"/app-permit-*.json; do
  t=$(basename "$f" | sed 's/^app-//'); [ "$t" = "permit-index.json" ] && continue
  b=$(count "$f"); n=$(count "$DATA/$t")
  if [ "$b" -ge 50 ] && [ "$n" -lt $(( b * 90 / 100 )) ]; then fail "$t has $n doors with permits, last time $b"; fi
done

# 3. the editions (their permit files are packed per install)
say "build-editions"
cd "$ED" && node build-editions.cjs > "$LOGD/permit-refresh-editions.out" 2>&1 || fail "build-editions.cjs failed (see permit-refresh-editions.out)"
fi

# 4. upload what changed, install by install
TOTAL=0
if [ $UPLOAD = 1 ]; then
  for dd in "$ED"/dist/*-data; do
    d=$(basename "$dd"); ls "$dd/rounds"/permit-*.json >/dev/null 2>&1 || continue
    has=$($SG "ls ~/www/traverseplatforms.com/$d/rounds 2>/dev/null | grep -c '^permit-'; true" < /dev/null) || fail "$d: could not reach the server"   # 29 Nov: an unreachable server read as "this install carries no permits" and the run ended ok with nothing uploaded
    [ "${has:-0}" -gt 0 ] || continue                                   # only installs that already carry permits
    cd "$dd/rounds" || continue
    md5sum permit-*.json | sed 's/ \*/  /' | LC_ALL=C sort -k2 > "$SAVE/loc.md5"
    [ -s "$SAVE/loc.md5" ] || fail "$d: could not checksum the local permit files"   # review 12 Nov
    $SG "cd ~/www/traverseplatforms.com/$d/rounds && md5sum permit-*.json" < /dev/null | LC_ALL=C sort -k2 > "$SAVE/srv.md5"
    CH=$(awk 'NR==FNR { s[$2] = $1; next } s[$2] != $1 { print $2 }' "$SAVE/srv.md5" "$SAVE/loc.md5" | tr '\n' ' ')   # new or different
    [ -n "${CH// /}" ] || { say "$d: no change"; continue; }
    say "$d: uploading $CH"
    $SG "cd ~/www/traverseplatforms.com/$d/rounds && tar -czf ~/upload-backups/permits-$d-before-$STAMP.tgz permit-*.json" < /dev/null || fail "$d: backup failed"
    tar -cf - $CH | $SG "~/bin/safe-extract.sh ~/www/traverseplatforms.com/$d/rounds - > /dev/null" || fail "$d: upload failed"   # rename into place (2026-10-27)
    $SG "cd ~/www/traverseplatforms.com/$d/rounds && md5sum $CH" < /dev/null | LC_ALL=C sort -k2 > "$SAVE/after.md5"
    md5sum $CH | sed 's/ \*/  /' | LC_ALL=C sort -k2 > "$SAVE/want.md5"
    diff -q "$SAVE/want.md5" "$SAVE/after.md5" > /dev/null || fail "$d: md5 mismatch after upload (backup ~/upload-backups/permits-$d-before-$STAMP.tgz)"
    TOTAL=$(( TOTAL + $(echo $CH | wc -w) ))
  done
fi
SUM=$(for f in $SOURCES; do eval "b=\$BEFORE_$f"; printf '%s %s->%s, ' "$f" "$b" "$(count "$P/$f-permits.json")"; done); SUM=${SUM%, }
say "done: $SUM; $TOTAL files uploaded"
echo "$STAMP ok: $SUM; $TOTAL files uploaded$([ $UPLOAD = 0 ] && echo ' (no-upload run)')" >> "$LOG"
rm -rf "$SAVE"
