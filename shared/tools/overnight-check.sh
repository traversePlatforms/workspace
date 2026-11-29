#!/bin/bash
# Overnight check (2026-10-16, Matthew: "make sure u are running periodic scans while i am asleep to make sure nothing randomly stops").
# Run every 30 minutes by the Windows task "Overnight check" (runs whether or not a Claude session is open). Reads only, except one
# thing: when a town build has finished and its Sixfold upload has not happened (the session that would have done it was closed),
# it runs that upload, which Matthew asked for. Report: %LOCALAPPDATA%\ProjectBackup\overnight-checks.log (one block per run) and
# overnight-latest.txt (the last run only). Never prints secrets; server checks go through sg.sh.
# 23 Nov: the cloud computer runs this every 30 min now (traverse/ops/runs-on-vm.txt); the laptop's Windows task stands down
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) grep -qx "overnight-check" "$(dirname "${BASH_SOURCE[0]}")/../../traverse/ops/runs-on-vm.txt" 2>/dev/null && exit 0;; esac
set -u
LOCALAPPDATA="${LOCALAPPDATA:-$HOME/jarvis/localappdata}"   # 23 Nov: laptop or VM
LOGDIR="$LOCALAPPDATA/ProjectBackup"; mkdir -p "$LOGDIR"
LOG="$LOGDIR/overnight-checks.log"; LATEST="$LOGDIR/overnight-latest.txt"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"; DT="$REPO/traverse/data-pipeline/door-territory"
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"; SG="${JARVIS_SG:-$SG_DEF}"   # 23 Nov: laptop or VM
OUT=""; BAD=0
say() { OUT="$OUT$1"$'\n'; }
ok() { say "  ok    $1"; }
bad() { say "  PROBLEM  $1"; BAD=$((BAD+1)); }
age_min() { echo $(( ( $(date +%s) - $(stat -c %Y "$1") ) / 60 )); }
say "== $(date '+%Y-%m-%d %H:%M')"

# 1. Town builds: running, finished, or stopped part-way
SSID=$(command -v netsh >/dev/null 2>&1 && netsh wlan show interfaces 2>/dev/null | tr -d '
' | awk -F': ' '/^ *SSID/{print $2; exit}')
case "$SSID" in *iPhone*) say "  info  network: $SSID (phone hotspot: tree downloads stay paused)";; *) say "  info  network: ${SSID:-wired}";; esac
if [ -f "$DT/logs-paused.flag" ]; then ok "tree work PAUSED since $(date -r "$DT/logs-paused.flag" "+%m-%d %H:%M") (hotspot); resume: bash traverse/data-pipeline/door-territory/resume-trees-2026-10-16.sh"; else
NODES=$(tasklist //FI "IMAGENAME eq node.exe" 2>/dev/null | grep -c node.exe)
for run in batch5:run-batch5-2026-10-15.sh batch5-fix:run-batch5-fix-2026-10-16.sh; do   # boulder-trees retired 2026-10-20: the Wi-Fi queue's refine does Boulder's trees
  name=${run%%:*}; L="$DT/logs-$name"
  [ -d "$L" ] || continue
  if [ -f "$L/done.flag" ]; then ok "build $name finished $(date -r "$L/done.flag" '+%m-%d %H:%M')"; continue; fi
  newest=$(ls -t "$L"/*.log 2>/dev/null | head -1)
  last=$( [ -n "$newest" ] && basename "$newest" .log || echo none )
  if [ "$name" = batch5-fix ] && [ ! -f "$DT/logs-batch5/done.flag" ]; then ok "build $name waiting for batch5"
  elif [ "$name" = boulder-trees ] && [ ! -f "$DT/logs-batch5-fix/done.flag" ]; then ok "build $name waiting for the catch-up"
  elif [ "$NODES" -gt 0 ]; then
    m=$( [ -n "$newest" ] && age_min "$newest" || echo 0 )
    if [ "$m" -gt 180 ]; then bad "build $name: node is running but nothing written for $m min (last step: $last)"
    else ok "build $name running, step $last (written $m min ago)"; fi
  else bad "build $name STOPPED before finishing (no node running; last step: $last). Restart it from its runner script."; fi
done

fi

# 2. Uploads the builds owe the live app (only the ones Matthew asked for)
T40="bow-mar columbine-valley glendale columbine ken-caryl dove-valley morrison twin-lakes foxfield stonegate sherrelwood welby federal-heights roxborough-park northglenn evergreen the-pinery broomfield superior watkins louisville brighton lafayette perry-park idaho-springs lochbuie elizabeth dacono gunbarrel frederick bennett fort-lupton niwot firestone hudson nederland kiowa longmont"
SIX="strasburg platteville mead keenesburg byers lyons"
up() { # label flag towns...
  local label=$1 flag=$2; shift 2
  [ -f "$flag" ] || return 0
  if [ -f "$DT/logs-upload/$label.done" ]; then ok "upload $label done $(date -r "$DT/logs-upload/$label.done" '+%m-%d %H:%M')"; return; fi
  case "$SSID" in *iPhone*) ok "upload $label held: on the phone hotspot"; return;; esac
  [ -f "$DT/logs-paused.flag" ] && { ok "upload $label held: tree work paused"; return; }
  [ -f "$flag" ] || return 0
  if [ -d "$DT/logs-upload/lock" ]; then ok "upload $label in progress"; return; fi
  r=$(bash "$DT/upload-towns-sixfold.sh" "$label" "$@" 2>&1 | tail -3 | tr '\n' ' ')
  [ -f "$DT/logs-upload/$label.done" ] && ok "upload $label run by this check: $r" || bad "upload $label failed: $r"
}
up towns-trees-2026-10-16 "$DT/logs-batch5/done.flag" $T40
up towns-catchup-2026-10-16 "$DT/logs-batch5-fix/done.flag" $T40 $SIX
# up towns-final-2026-10-16 ... retired 2026-10-20: the Wi-Fi queue uploads every town it rebuilds; an upload from here could land mid-rebuild

# 2b. The Wi-Fi queue (2026-10-20): its status line, a parked job, or a runner that stopped updating
QS="$REPO/traverse/ops/wifi-queue/state/status.txt"   # 23 Nov: laptop or VM
ONVM=0; [ -d /c ] || ONVM=1   # 23 Nov: on the cloud computer the queue's state here is a stale copy: the queue runs on the laptop
if [ $ONVM = 1 ]; then say "  info  Wi-Fi queue: runs on the laptop (its state is not visible from the cloud computer)"
elif [ -f "$QS" ]; then
  say "  info  Wi-Fi queue: $(sed -n 2p "$QS" | cut -c1-160)"
  grep -q "PARKED" "$QS" && bad "Wi-Fi queue: a job is parked after 3 failures (traverse/ops/wifi-queue/state/status.txt)"
  if ! grep -q "everything in the queue is done" "$QS"; then qm=$(age_min "$QS")
    if [ "$qm" -gt 60 ]; then
      # one town can take all night (Westminster's lawn fill: 9 h, 2026-10-21): the status only changes between units, so a
      # runner still writing its step log is working, not stopped
      QL="$(dirname "$(dirname "$QS")")/logs"; sl=$(ls -t "$QL"/step-*.log 2>/dev/null | head -1)
      if [ -n "$sl" ] && [ "$(age_min "$sl")" -le 20 ]; then say "  ok    Wi-Fi queue: one long unit, still working ($(basename "$sl" .log) written $(age_min "$sl") min ago)"
      else bad "Wi-Fi queue: status not updated for $qm min and no step log written in 20 min (runner stopped? the task restarts it every 30 min)"; fi
    fi
  fi
fi

# 2c. The off-site server backup on the cloud J.A.R.V.I.S. machine (22 Nov 2026, traverse/ops/cloud-server-backup.sh): last night's run
#     must be "ok" and under 30 hours old. One quiet retry: hotel Wi-Fi drops single SSH connections now and then.
CBL=""; if [ $ONVM = 1 ]; then CBL=$(grep -v ' workspace: ' "$HOME/backup/backup.log" 2>/dev/null | tail -1)   # 23 Nov: this IS the cloud machine
  WBL=$(grep ' workspace: ' "$HOME/backup/backup.log" 2>/dev/null | tail -1)
  if [ -n "$WBL" ]; then wbt=$(date -d "$(echo "$WBL" | cut -c1-16)Z" +%s 2>/dev/null || echo 0); wbh=$(( ( $(date +%s) - wbt ) / 3600 ))
    if echo "$WBL" | grep -q "workspace: ok " && [ "$wbh" -lt 30 ]; then ok "Workspace backup: ${WBL#*workspace: }"; else bad "Workspace backup: last run ${wbh} h ago: ${WBL#*workspace: } (~/backup/backup.log)"; fi
  else bad "Workspace backup: no run logged yet (~/backup/workspace-backup.sh)"; fi
else for t in 1 2; do CBL=$(ssh -i "$HOME/.ssh/azure_yard" -o BatchMode=yes -o ConnectTimeout=20 yard@40.78.175.13 'tail -1 ~/backup/backup.log 2>/dev/null' < /dev/null 2>/dev/null) && break; sleep 20; done; fi
if [ -z "$CBL" ]; then say "  info  Cloud backup: the cloud machine did not answer (checked again next run)"
else cbt=$(date -d "$(echo "$CBL" | cut -c1-16)Z" +%s 2>/dev/null || echo 0); cbh=$(( ( $(date +%s) - cbt ) / 3600 ))
  if echo "$CBL" | grep -q " ok " && [ "$cbh" -lt 30 ]; then say "  ok    Cloud backup: ${CBL#*Z }"
  else bad "Cloud backup: last run ${cbh} h ago: ${CBL#*Z } (cloud machine ~/backup/backup.log)"; fi
fi

# 3. The live server: app page, API answering, Sixfold town list readable, PHP fatal errors in the last hour
SRV=$($SG "cd ~/www/traverseplatforms.com && \
  echo page \$(curl -s -o /dev/null -w '%{http_code}' https://traverseplatforms.com/summit-de59ae83/); \
  echo api \$(curl -s -o /dev/null -w '%{http_code}' 'https://traverseplatforms.com/api/rounds.php?action=regions'); \
  echo towns \$(python3 -c \"import json;print(len(json.load(open('sixfold-data/rounds/index.json'))['regions']))\" 2>/dev/null || echo unreadable); \
  echo fatal \$(find public_html/api/php_errorlog -mmin -60 2>/dev/null | xargs -r tail -200 | grep -c 'PHP Fatal'); \
  echo fbsetup \$([ -f sixfold-private/meta-setup.json ] && echo waiting || echo done); \
  echo disk \$(df -P ~ | awk 'NR==2{print \$5}')" < /dev/null 2>/dev/null)
v() { echo "$SRV" | awk -v k="$1" '$1==k{print $2}'; }
[ -z "$SRV" ] && bad "could not reach the server over SSH (internet down?)" || {
  [ "$(v page)" = 200 ] && ok "app page 200" || bad "app page answered $(v page)"
  case "$(v api)" in 401|403|200) ok "API answering ($(v api) signed out, as expected)";; *) bad "API answered $(v api)";; esac
  [ "$(v towns)" -ge 84 ] 2>/dev/null && ok "Sixfold town list readable: $(v towns) towns" || bad "Sixfold town list: $(v towns) (expected 84 or more)"
  [ "$(v fatal)" = 0 ] && ok "no PHP fatal errors in the last hour" || bad "$(v fatal) PHP fatal error lines in the API log in the last hour"
  say "  info  server disk used $(v disk)"
  # SX-62 (2026-10-19): the Facebook lead setup retries hourly on the server until Meta lifts the app restriction
  [ "$(v fbsetup)" = waiting ] && say "  info  Facebook leads: still waiting on Meta (app restricted); the server retries every hour" || say "  ok    Facebook leads: CONNECTED (setup done; tell Matthew, check the backlog came in)"
}

# 4. Windows tasks on this computer (backups)
TASKS=""; command -v powershell.exe >/dev/null 2>&1 && TASKS=$(powershell.exe -NoProfile -Command "foreach(\$n in 'Backup claude test 2 to Google Drive','Traverse server backup','Traverse new homes refresh'){ \$i=Get-ScheduledTaskInfo -TaskName \$n -ErrorAction SilentlyContinue; if(\$i){ '{0}|{1:MM-dd HH:mm}|{2}' -f \$n,\$i.LastRunTime,\$i.LastTaskResult } }" 2>/dev/null | tr -d '\r')
while IFS='|' read -r n t r; do [ -z "$n" ] && continue
  # 267009 (0x41301) is Task Scheduler for "running right now", not a failure: the check used to land mid-backup and call it a problem (10 Nov)
  if [ "$r" = 0 ]; then ok "$n: last run $t ok"; elif [ "$r" = 267009 ]; then ok "$n: running now (started $t)"; elif [ "$r" = 267011 ]; then ok "$n: not run yet"; else bad "$n: last run $t ended with code $r"; fi
done <<< "$TASKS"
GD=$(tail -1 "$LOGDIR/gdrive.log" 2>/dev/null); say "  info  Drive backup log: ${GD:-none}"
# 4b. 23 Nov: the cloud computer's own timers (the jobs moved off the laptop, traverse/ops/runs-on-vm.txt)
#     29 Nov: Peak's nightly pull and weekly report too (a failed pull only wrote to its own log). The Outbox poll alerts by itself.
if [ $ONVM = 1 ]; then for u in $(systemctl --user list-unit-files 'traverse-*.timer' 'jarvis-*.timer' 'peak-*.timer' --no-legend 2>/dev/null | awk '{print $1}'); do
  sv=${u%.timer}.service; res=$(systemctl --user show "$sv" -p Result --value 2>/dev/null); last=$(systemctl --user show "$sv" -p ExecMainExitTimestamp --value 2>/dev/null)
  if [ -z "$last" ] || [ "$last" = n/a ]; then ok "${u%.timer}: not run yet"; elif [ "$res" = success ]; then ok "${u%.timer}: last run ${last% *} ok"; else bad "${u%.timer}: last run ${last% *} ended: $res (journalctl --user -u $sv)"; fi
done; fi

# 5. This computer's disk
# throwaway Chrome profiles from test and print scripts (cdp-*), more than a day old (2026-10-25: 10,717 had piled up, about 170 GB)
# 29 Nov: on the cloud computer they land in /tmp under several names (2.6 GB more than a day old on a 90% full disk; the system only clears /tmp after 30 days)
SWEEP=("$LOCALAPPDATA/Temp" -maxdepth 1 -type d -name 'cdp-*' -mtime +1)
[ $ONVM = 1 ] && SWEEP=(/tmp -maxdepth 1 -type d -user "$(id -un)" \( -name 'cdp*' -o -name 'com.google.Chrome.*' -o -name '.com.google.Chrome.*' -o -name 'jarvischrome-*' -o -name 'oachrome*' -o -name 'md2pdf*' -o -name 'eod-chrome-*' \) -mtime +1)
SWEPT=$(find "${SWEEP[@]}" 2>/dev/null | head -2000 | while IFS= read -r d; do rm -rf "$d" 2>/dev/null && echo x; done | wc -l)
[ "$SWEPT" -gt 0 ] && say "  info  removed $SWEPT old test-browser folders from Temp"
DFP=/c; [ -d /c ] || DFP="$REPO"   # 23 Nov: laptop or VM
FREE=$(df -Pm "$DFP" | awk 'NR==2{print int($4/1024)}'); DL="C:"; [ -d /c ] || DL="disk"; [ "$FREE" -lt 20 ] && bad "$DL has only ${FREE} GB free" || ok "$DL ${FREE} GB free"

# 6. The crews' job photos, copied once a day by address (2026-10-26, Matthew: "go ahead and set up the nightly copy")
JP=$(bash "$REPO/traverse/ops/pull-job-photos.sh" 2>&1 | tail -1)
case "$JP" in *FAILED*) bad "$JP";; *) say "  info  $JP";; esac

# 7. The cloud machine's stages: copy back, build and upload each one when it finishes (2026-10-26)
# 29 Nov: only on the laptop. Its record of finished stages is the laptop's; here the list looked unstarted ("waiting for layers") and
# every check tried to reach the old build machine with a key that is not on this one.
if [ $ONVM = 1 ]; then CF="cloud finish: runs on the laptop (its record of finished stages is not on the cloud computer)"; else
CF=$(bash "$REPO/traverse/ops/run-cloud-finishers.sh" 2>&1 | tail -1); fi
case "$CF" in *FAILED*) bad "$CF";; *) say "  info  $CF";; esac

# 8. Website visitors since the site opened, bots and our own visits left out (2026-10-31, Matthew: "how many website views have we had").
# The server's access log is written once a day (~10:40 pm MT), so this moves once a day. Source: traverse/ops/site-visitors.php.
SV=$($SG 'php ~/www/traverseplatforms.com/traverse-tools/site-visitors.php --line' < /dev/null 2>/dev/null | tail -1)
[ -n "$SV" ] && say "  info  $SV"
# 8b. Our own cookie-free site counting (2026-11-20, Matthew: "Lets track traverse and sixfold analytics as well"): yesterday's visitors,
# views and conversions for traverseplatforms.com and 365aeration.com, live (not once a day). Full page: the hub's Site stats tab.
SA=$($SG 'php ~/www/traverseplatforms.com/site-analytics/report.php --line' < /dev/null 2>/dev/null | tail -1)
case "$SA" in "") bad "site analytics report did not answer";; *"not reachable"*) bad "$SA";; *) say "  info  $SA";; esac

# 9. Sixfold profit, for Matthew's 5% share (2026-11-15, Matthew: "alert me when we are profitable"). Source: traverse/app/tools/profit-check.php
# (sixfold-tools on the server). --alert emails him once, and only after the unknown costs are set (profit-costs.json unknownMonthly).
PF=$($SG 'cd ~/www/traverseplatforms.com/sixfold-tools && php profit-check.php --line && php profit-check.php --monthly' < /dev/null 2>/dev/null)
[ -n "$PF" ] && say "  info  $(printf '%s' "$PF" | head -1)"
case "$PF" in *"monthly email sent"*) say "  info  monthly profit email sent to Matthew";; *"NOT sent"*) bad "monthly profit email could not be sent";; esac   # 16 Nov: monthly email replaces the one-time alert

# 10. The quarterly new-construction refresh on this laptop (2026-11-15, Matthew: "Go ahead and schedule that"): its last log line. The task
# names the run; the Wi-Fi queue job everyq runs it off the hotspot (traverse/data-pipeline/door-territory/every1115/refresh-quarterly.sh).
NH=$(tail -1 "$DT/logs-refresh-quarterly.log" 2>/dev/null)
case "$NH" in *FAILED*|*STOPPED*) bad "new homes refresh: $(printf '%s' "$NH" | cut -c1-160)";; "") ;; *) say "  info  new homes refresh: $(printf '%s' "$NH" | cut -c1-160)";; esac

# 11. Jen's change requests on the Sixfold post calendar (2026-11-16, Matthew: "id rather you just do them for her"): the task "Post calendar
# requests" answers them every 10 minutes (traverse/post-calendar/tools/request-watch.sh). Shown here: anything it could not do in the last
# day, and how many requests are open right now.
PQ="$(cygpath -u "$LOCALAPPDATA" 2>/dev/null || echo "$LOCALAPPDATA")/ProjectBackup/post-requests"
PN=$(awk -v d="$(date -d yesterday '+%F')" '$1 >= d' "$PQ/needs-person.txt" 2>/dev/null)
while IFS= read -r l; do [ -n "$l" ] && bad "post calendar request needs a person: $(printf '%s' "$l" | cut -c1-170)"; done <<< "$PN"
PO=$(timeout 60 node "$REPO/traverse/post-calendar/tools/pc.mjs" requests sixfold 2>/dev/null | node -e 'try{console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).length)}catch(e){console.log("?")}')
say "  info  Sixfold post requests open: $PO (last answer: $(grep -E ' (done|cannot):' "$PQ/watch.log" 2>/dev/null | tail -1 | cut -c1-120))"

# 12. The Peak outreach email (2026-11-17, Matthew: hourly batches from his Peak Outlook to the sponsor and expo lists): one line per list
# (sent, waiting, replied, bounced, unsubscribed, clicked) and the last hourly run. A Microsoft sign-in that needs reconnecting is a problem.
# Source: matthew/peak-pickleball-sponsorship/mail/public/cron.php (stats).
PM=$($SG 'php ~/www/traverseplatforms.com/public_html/peak-mail-31dc56/cron.php stats' < /dev/null 2>/dev/null | tail -1)
case "$PM" in *"NEEDS RECONNECT"*) bad "$PM";; "") ;; *) say "  info  $PM";; esac

say "  => $( [ $BAD = 0 ] && echo 'all fine' || echo "$BAD problem(s)")"
printf '%s' "$OUT" >> "$LOG"; printf '%s' "$OUT" > "$LATEST"; printf '%s' "$OUT"
# 29 Nov: the log is kept to about a month (it grew ~130 KB a day, for good)
[ "$(stat -c %s "$LOG" 2>/dev/null || echo 0)" -gt 6000000 ] && tail -c 4000000 "$LOG" > "$LOG.tmp" && mv -f "$LOG.tmp" "$LOG"

# 13. J.A.R.V.I.S. (2026-11-18, the merged page): this run's ok count and PROBLEM lines, and the builds list, go up to the Assistant's private
# data, so the page's Today panel and "Laptop online" stay current. Source: assistant/jarvis/tools/jarvis-status.sh (one SSH call).
bash "$REPO/assistant/jarvis/tools/jarvis-status.sh" push >> "$LOG" 2>&1
