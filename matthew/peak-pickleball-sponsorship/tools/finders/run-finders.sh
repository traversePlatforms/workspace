#!/bin/bash
# Peak desk lead finders, the daily run (2026-12-04): the sponsor-page watcher, then the news reader, each handing its finds to the desk's
# Suggested queue (php desk.php adseen-auto on the Traverse server, through ~/jarvis/bin/sg.sh). Claire keeps or rejects them on the desk.
# Run by the VM's systemd --user timer peak-finders.timer, 6:15 am Colorado time (listed in traverse/ops/runs-on-vm.txt).
# State and each day's finds: ~/jarvis/state/peak-finders/ (small JSON; finds files older than 30 days are deleted). Log: run.log there.
set -u
cd "$(dirname "$0")" || exit 1
ST="${FINDERS_STATE:-$HOME/jarvis/state/peak-finders}"; mkdir -p "$ST"
export TZ=America/Denver
RC=0   # 4 Dec (code review): a finder that crashed or ran out its 40 minutes ended the run "ok" (only run.log knew); now the timer shows failed and the overnight check flags it
{
  echo "== $(date '+%Y-%m-%d %H:%M %Z')"
  timeout 40m node sponsor-watch.cjs --push 2>&1 | tail -n 5; r=${PIPESTATUS[0]}; [ "$r" = 0 ] || { RC=1; echo "sponsor-watch FAILED (exit $r)"; }
  timeout 40m node news-read.cjs --push 2>&1 | tail -n 5; r=${PIPESTATUS[0]}; [ "$r" = 0 ] || { RC=1; echo "news-read FAILED (exit $r)"; }
} >> "$ST/run.log"
find "$ST" -name 'finds-*.json' -mtime +30 -delete 2>/dev/null
tail -c 200000 "$ST/run.log" > "$ST/run.log.tmp" && mv "$ST/run.log.tmp" "$ST/run.log"
exit $RC
