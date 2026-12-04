#!/bin/bash
# Jen's change requests on the Sixfold 365 post calendar, answered without Matthew (16 Nov 2026, Matthew: "I dont want to have to approve
# changes, so id rather you just do them for her"; "Go with the 5-10 minute option"). The Windows task "Post calendar requests" runs this
# every 10 minutes. The check itself costs nothing: one sign-in with the EDITOR code and one list of open Sixfold requests. Only when a
# request is waiting does it start a headless Claude session (Sonnet) with request-answer-prompt.md. That session can only run pc.mjs
# (editor: can never approve), python -I for pictures, and read/write in its work folder. It makes the change; the post goes back to
# draft for Jen to approve.
# One try per run. A request that is still open after 3 tries, or that the session marks "cannot", is left for a person: the overnight
# check shows it (needs-person.txt). Log: %LOCALAPPDATA%/ProjectBackup/post-requests/watch.log
# 23 Nov: the cloud computer runs this every 10 minutes now (traverse/ops/runs-on-vm.txt); the laptop's Windows task stands down
# 30 Nov (Jen's "!" on the Thanksgiving card was logged "cannot" on 24 Nov and nobody heard: the post missed Thanksgiving):
#  - never silent: whenever a request can't be answered ("cannot", or still open after 3 tries) Matthew gets a J.A.R.V.I.S. "needs you"
#    alert at once (jarvis-status.sh needs) and the post shows Jen "Waiting on Matthew: <why>" (pc.mjs notice --waiting; it goes by itself
#    when the request is answered or closed). needs-person.txt is still written.
#  - card words: the session can now rebuild a designed card with new words (pc.mjs answer --card-words; request-answer-prompt.md).
#  - deadline guard: every run, any Sixfold post due within 24 hours that is still a draft or waiting on changes alerts Matthew once
#    (deadline-alerted.txt keeps "<post> <time>": a post moved to a new time can alert again).
# Test hooks: POSTREQ_DIR, POSTREQ_CLAUDE (the claude to run), POSTREQ_ALERT (instead of jarvis-status.sh needs), POSTREQ_GUARD_CLIENTS.
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) grep -qx "post-requests" "$(dirname "${BASH_SOURCE[0]}")/../../ops/runs-on-vm.txt" 2>/dev/null && exit 0;; esac
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../../.." && pwd)"; cd "$REPO" || exit 1
LOCALAPPDATA="${LOCALAPPDATA:-$HOME/jarvis/localappdata}"   # 23 Nov: laptop or VM
B="${POSTREQ_DIR:-$(cygpath -u "$LOCALAPPDATA" 2>/dev/null || echo "$LOCALAPPDATA")/ProjectBackup/post-requests}"; mkdir -p "$B"   # POSTREQ_DIR: tests only
LOG="$B/watch.log"; STATE="$B/state.txt"; NEED="$B/needs-person.txt"; touch "$STATE" "$NEED"
say() { echo "$(date '+%F %T') $*" >> "$LOG"; }
mkdir "$B/lock" 2>/dev/null || { [ -n "$(find "$B/lock" -maxdepth 0 -mmin +40 2>/dev/null)" ] && rmdir "$B/lock" && mkdir "$B/lock" || exit 0; }
trap 'rmdir "$B/lock" 2>/dev/null' EXIT
PC=(node traverse/post-calendar/tools/pc.mjs)
# tell Matthew now (his J.A.R.V.I.S. "needs you"); the alert is logged either way. 4 Dec: an alert that did not go through is kept in
# alerts-unsent.txt and sent again at the start of the next runs (before, a failed alert was written off as sent: silent again)
UNSENT="$B/alerts-unsent.txt"
send_alert() { if [ -n "${POSTREQ_ALERT:-}" ]; then $POSTREQ_ALERT "$1" >> "$LOG" 2>&1 < /dev/null; else bash "$REPO/assistant/jarvis/tools/jarvis-status.sh" needs "$1" >> "$LOG" 2>&1 < /dev/null; fi; }
alert() {
  if send_alert "$1"; then say "alerted Matthew: $1"; return 0; fi
  say "ALERT TO MATTHEW FAILED (kept, sent again next run): $1"; printf '%s\n' "$(printf '%s' "$1" | tr '\n' ' ')" >> "$UNSENT"; return 1
}
[ -s "$UNSENT.now" ] && cat "$UNSENT.now" >> "$UNSENT"   # a run that stopped mid-way: better twice than never
if [ -s "$UNSENT" ]; then
  mv "$UNSENT" "$UNSENT.now"
  while IFS= read -r MSG; do [ -n "$MSG" ] && alert "$MSG"; done < "$UNSENT.now"
  rm -f "$UNSENT.now"
fi
# a request that can't be answered: Matthew alerted, Jen told on the post, needs-person.txt (args: post, request, reason for Matthew, words for Jen)
stuck() {
  local pid="$1" rid="$2" why="$3" jen="$4" ask when
  ask=$(printf '%s' "$PICK" | node -e 'const q=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(String(q.text||"").replace(/\s+/g," ").slice(0,300))')
  when=$(printf '%s' "$PICK" | node -e 'const q=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(q.when||"no date yet")')
  echo "$(date '+%F %T') $pid request $rid: $why" >> "$NEED"
  alert "Post calendar: Jen's change request on Sixfold post $pid ($when) was NOT made. She asked: \"$ask\". Why: $why. The post can't go out until it is answered (pc.mjs answer $pid ..., or she closes the request)."
  timeout 60 "${PC[@]}" notice "$pid" --waiting --text "Waiting on Matthew: $jen" >> "$LOG" 2>&1 && say "$pid: notice for Jen: Waiting on Matthew: $jen" || say "$pid: could not put the Waiting on Matthew notice on the post"
}

# the deadline guard (30 Nov): due within 24 hours and not approved -> one alert per post and time
GUARD="$B/deadline-alerted.txt"; touch "$GUARD"
for GC in ${POSTREQ_GUARD_CLIENTS:-sixfold}; do
  DUE=$(timeout 60 "${PC[@]}" due "$GC" --hours 24 2>>"$LOG") || { say "deadline guard: could not read $GC (offline?)"; continue; }
  printf '%s' "$DUE" | node -e '
const fs=require("fs");const d=JSON.parse(fs.readFileSync(0,"utf8")||"[]");const seen=new Set(fs.readFileSync(process.argv[1],"utf8").split("\n").filter(Boolean));
for(const p of d){const k=p.post+" "+p.at;if(seen.has(k))continue;
const what=p.status==="changes"?"it is waiting on a change request"+(p.request?" (\""+String(p.request).replace(/\s+/g," ").slice(0,200)+"\")":"")+(p.notice?"; the post says: "+p.notice:""):"it is still a draft nobody has approved";
console.log(k+"\t"+p.client+" post "+p.post+" goes out "+p.when+" (Mountain) but "+what+". Nothing goes out without the approver'"'"'s tap ("+(p.line||"no caption")+").");}' "$GUARD" |
  while IFS=$'\t' read -r KEY MSG; do [ -n "$KEY" ] || continue; alert "Post calendar, due within 24 hours: $MSG"; echo "$KEY" >> "$GUARD"; done
done

REQ=$(timeout 60 node traverse/post-calendar/tools/pc.mjs requests sixfold 2>>"$LOG") || { say "could not read the calendar (offline?)"; exit 0; }
[ "$(printf '%s' "$REQ" | tr -d '[:space:]')" = "[]" ] && exit 0

# the first open request not already given up on
PICK=$(printf '%s' "$REQ" | node -e '
const fs=require("fs");const r=JSON.parse(fs.readFileSync(0,"utf8"));const st=fs.readFileSync(process.argv[1],"utf8");
const gone=new Set(st.split("\n").filter(l=>/ (cannot|gave-up)$/.test(l)).map(l=>l.split(" ")[0]));
const x=r.find(q=>!gone.has(q.request));if(x)console.log(JSON.stringify(x));' "$STATE")
[ -n "$PICK" ] || exit 0
RID=$(printf '%s' "$PICK" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).request)')
PID=$(printf '%s' "$PICK" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0,"utf8")).post)')
TRIES=$(grep -c "^$RID try$" "$STATE")
if [ "$TRIES" -ge 3 ]; then echo "$RID gave-up" >> "$STATE"; say "$RID gave up after 3 tries"; stuck "$PID" "$RID" "still open after 3 tries by the helper (see $B/$RID/session.txt)" "the helper could not make this change. Matthew has been told."; exit 0; fi
echo "$RID try" >> "$STATE"

WORK="$B/$RID"; mkdir -p "$WORK"; RES="$WORK/result.txt"; rm -f "$RES"
WW=$(cygpath -m "$WORK" 2>/dev/null || echo "$WORK"); RW=$(cygpath -m "$RES" 2>/dev/null || echo "$RES")   # 23 Nov: laptop or VM
C=$(ls -d "/c/Users/Matthew sharpe/.vscode/extensions/"anthropic.claude-code-*-win32-* 2>/dev/null | sort -V | tail -1)/resources/native-binary/claude.exe
[ -x "$C" ] || C="$(command -v claude 2>/dev/null)"   # 23 Nov: on the VM the claude on PATH
[ -n "${POSTREQ_CLAUDE:-}" ] && C="$POSTREQ_CLAUDE"   # tests: a stand-in
[ -n "$C" ] && [ -x "$C" ] || { say "no Claude CLI found under the VS Code extensions"; exit 0; }
PROMPT="$(sed -e "s#\$WORK#$WW#g" -e "s#\$RESULT#$RW#g" traverse/post-calendar/tools/request-answer-prompt.md)

WORK = $WW
RESULT = $RW

REQUEST_JSON:
$PICK"
say "$PID request $RID: answering (try $((TRIES + 1)))"
timeout 900 "$C" -p "$PROMPT" --model sonnet --permission-mode acceptEdits \
  --allowedTools "Read" "Glob" "Grep" "Write" "Bash(node traverse/post-calendar/tools/pc.mjs:*)" "Bash(python -I:*)" "Bash(ls:*)" "Bash(mkdir:*)" "Bash(curl -s -o:*)" \
  $( [ -d "I:/Shared drives/Sixfold/08 Photos and content" ] && echo --add-dir "I:/Shared drives/Sixfold/08 Photos and content" ) --add-dir "$WW" > "$WORK/session.txt" 2>&1 < /dev/null
R=$(cat "$RES" 2>/dev/null | head -1)
JEN=$(grep -m1 '^jen:' "$RES" 2>/dev/null | sed 's/^jen:[[:space:]]*//' | cut -c1-200)
case "$R" in
  cannot:*) echo "$RID cannot" >> "$STATE"; say "$RID $R"
    stuck "$PID" "$RID" "${R#cannot: }" "${JEN:-this change needs Matthew. He has been told.}";;
  done:*) say "$RID $R";;
  *) say "$RID no result written (session: $(tail -c 300 "$WORK/session.txt" | tr '\n' ' '))";;
esac
exit 0
