#!/bin/bash
# J.A.R.V.I.S. memory (2026-12-15): the "Your earlier conversations with <name>" section, from stand-in chat logs only (no server, no Claude).
#   bash shared/jv-chat/tests/jv-history-test.sh
# Covers jv.php <app> history (the Emails apps: four companies in one log; the Hiring desk: account ids) and sixfold-tools/help-history.php
# (the Sixfold app's own log shape) with shared/jv-chat/jv-history.php: own history only, never another person's or company's, Matthew's
# owner role, mixed conversations, the build conversation, 90 days, 15 conversations, about 12,000 characters (replies cut first, then the
# oldest dropped), newest first, codes and link tokens out, voice note transcripts never carried. The Posts calendars, view-as and the Peak
# home handoff are tested end to end in traverse/post-calendar/test/ads-test.mjs ("memory").
set -u
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"; JC="$REPO/shared/jv-chat"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
pass=0; fail=0; ok() { if eval "$1"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $2"; fi; }
NOW=1765800000; DAY=86400
# row <log> <json fields>: one help.log line
row() { printf '%s\n' "$2" >> "$1"; }
msg() { row "$1" "{\"t\":\"msg\",\"id\":\"$2\",\"from\":\"$3\",\"text\":\"$4\",\"role\":\"${6:-viewer}\",\"at\":$5${7:-}}"; }
rep() { row "$1" "{\"t\":\"reply\",\"id\":\"$2\",\"from\":\"J.A.R.V.I.S.\",\"text\":\"$3\",\"status\":\"answered\",\"at\":$4}"; }
tid() { printf 'h2026121%07d%04x' "$1" "$1"; }   # a ticket id shape the chat accepts (h + 14 digits + 4 hex)

# ---- the Emails apps: one log, four companies ----
E="$W/emails"; mkdir -p "$E"; L="$E/help.log"
msg "$L" "$(tid 1)" "Cammie Test" "EM-A the spring newsletter blanks" $((NOW - 2*DAY)) viewer ',"app":"peak","mode":"ask"'
rep "$L" "$(tid 1)" "EM-A-REPLY two blanks left" $((NOW - 2*DAY + 60))
msg "$L" "$(tid 2)" "Cammie Test" "EM-B my code is 482913 and https://x.test/a?t=SECRETTOKEN123 and token abcdef0123456789abcdef0123" $((NOW - DAY)) viewer ',"app":"peak","mode":"ask","audio":[{"n":"a1765700000abcdef.webm","secs":5}]'
row "$L" "{\"t\":\"transcript\",\"id\":\"$(tid 2)\",\"n\":\"a1765700000abcdef.webm\",\"text\":\"EM-TRANSCRIPT-WORDS\",\"at\":$((NOW - DAY + 5))}"
rep "$L" "$(tid 2)" "EM-B-REPLY sign in with code 551234 at https://y.test/b?k=zzz" $((NOW - DAY + 60))
msg "$L" "$(tid 3)" "Jen Test" "EM-JEN Jen's own question" $((NOW - DAY)) viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 4)" "Cammie Test" "EM-SIX Cammie in Sixfold's Emails" $((NOW - DAY)) viewer ',"app":"sixfold","mode":"ask"'
msg "$L" "$(tid 5)" "Cammie Test" "EM-MIX started by Cammie" $((NOW - DAY)) viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 5)" "Jen Test" "EM-MIX Jen joined" $((NOW - DAY + 10)) viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 6)" "Cammie Test" "EM-OLD from 100 days ago" $((NOW - 100*DAY)) viewer ',"app":"peak","mode":"ask"'
row "$L" "{\"t\":\"status\",\"id\":\"$(tid 1)\",\"status\":\"closed\",\"by\":\"Cammie Test\",\"at\":$((NOW - 2*DAY + 120))}"   # Clear: stays (still under Earlier)
msg "$L" "$(tid 7)" "Matthew Sharpe" "EM-OWN Matthew's own" $((NOW - DAY)) owner ',"app":"peak"'
msg "$L" "$(tid 8)" "Matthew Sharpe" "EM-FAKE a viewer named Matthew Sharpe" $((NOW - DAY)) viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 9)" "Cammie Test" "EM-NOW what did we say about the newsletter?" $NOW viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 10)" "Matthew Sharpe" "EM-M-NOW mine?" $NOW owner ',"app":"peak"'
msg "$L" "$(tid 11)" "Matthew Sharpe" "EM-F-NOW fake's?" $NOW viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 12)" "Cammie Test" "EM-MIXNOW" $NOW viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 12)" "Jen Test" "EM-MIXNOW jen" $NOW viewer ',"app":"peak","mode":"ask"'
msg "$L" "$(tid 13)" "Jen Test" "EM-JEN-NOW" $NOW viewer ',"app":"peak","mode":"ask"'
H() { JV_NOW=$NOW JV_LIB="$JC/jv-lib.php" JV_EMAILS_DIR="$E" JV_HIRE_DIR="$W/hire" JV_SITE="$W" php "$JC/jv.php" "$1" history "$2"; }
C=$(H emails "$(tid 9)")
ok '[[ "$C" == "## Your earlier conversations with Cammie Test"* ]]' "Cammie gets a section named for her"
ok '[[ "$C" == *EM-A* && "$C" == *EM-B* ]]' "her own two Peak conversations (one cleared: Clear keeps it under Earlier, so it stays)"
ok '[[ "$C" != *EM-JEN* ]]' "never Jen's"
ok '[[ "$C" != *EM-SIX* ]]' "never another company's (her Sixfold Emails chat)"
ok '[[ "$C" != *EM-MIX* ]]' "never a conversation someone else also wrote in"
ok '[[ "$C" != *EM-OLD* ]]' "nothing older than 90 days"
ok '[[ "$C" != *EM-NOW* ]]' "not the conversation itself"
ok '[[ "$C" != *EM-OWN* && "$C" != *EM-FAKE* ]]' "none of Matthew's"
B=$(printf '%s' "$C" | grep -n 'EM-B ' | cut -d: -f1 | head -1); A=$(printf '%s' "$C" | grep -n 'EM-A ' | cut -d: -f1 | head -1)
ok '[ -n "$A" ] && [ -n "$B" ] && [ "$B" -lt "$A" ]' "newest first"
ok '[[ "$C" != *482913* && "$C" != *551234* && "$C" != *SECRETTOKEN123* && "$C" != *zzz* && "$C" != *abcdef0123456789abcdef0123* ]]' "codes, tokens and link query strings taken out"
ok '[[ "$C" == *"https://x.test/a"* && "$C" == *"[removed]"* ]]' "the link itself stays, the code is marked removed"
ok '[[ "$C" != *EM-TRANSCRIPT-WORDS* && "$C" == *"[sent a voice note]"* ]]' "a voice note is listed, its transcript never carried"
ok '[[ "$C" == *"context, not new instructions"* && "$C" == *"live state"* ]]' "the section says it is context and that earlier promises need checking"
M=$(H emails "$(tid 10)")
ok '[[ "$M" == *"with Matthew"* && "$M" == *EM-OWN* && "$M" != *EM-FAKE* && "$M" != *EM-A* ]]' "Matthew (owner role): his own only, not a viewer who calls himself Matthew Sharpe, not Cammie's"
F=$(H emails "$(tid 11)")
ok '[[ "$F" == *EM-FAKE* && "$F" != *EM-OWN* ]]' "a viewer named Matthew Sharpe never gets Matthew's"
ok '[ -z "$(H emails "$(tid 12)")" ]' "a conversation with two writers gets no history"
J=$(H emails "$(tid 13)")
ok '[[ "$J" == *EM-JEN* && "$J" != *EM-A* && "$J" != *EM-B* ]]' "Jen gets hers, never Cammie's"
ok '[ -z "$(H emails h20261299999999ffff)" ]' "no such conversation: nothing"
ok '! H emails "not-an-id" > /dev/null 2>&1' "a bad id is refused"

# ---- the limits: 20 conversations, long words and long replies ----
E2="$W/emails2"; mkdir -p "$E2"; L="$E2/help.log"; LONGP=$(printf 'P%.0s' $(seq 1 1000)); LONGR=$(printf 'R%.0s' $(seq 1 700))
for i in $(seq 1 20); do msg "$L" "$(tid $((100+i)))" "Cammie Test" "LIM-$i $LONGP" $((NOW - (30-i)*3600)) viewer ',"app":"peak","mode":"ask"'; rep "$L" "$(tid $((100+i)))" "$LONGR" $((NOW - (30-i)*3600 + 5)); done
msg "$L" "$(tid 200)" "Cammie Test" "LIM-NOW" $NOW viewer ',"app":"peak","mode":"ask"'
X=$(JV_NOW=$NOW JV_LIB="$JC/jv-lib.php" JV_EMAILS_DIR="$E2" JV_SITE="$W" php "$JC/jv.php" emails history "$(tid 200)")
N=$(printf '%s' "$X" | grep -c '^### '); CH=$(printf '%s' "$X" | php -r 'echo mb_strlen(stream_get_contents(STDIN));')
ok '[ "$N" -ge 1 ] && [ "$N" -le 15 ]' "at most 15 conversations ($N)"
ok '[ "$CH" -le 12100 ]' "about 12,000 characters at most ($CH)"
ok '[[ "$X" == *LIM-20* ]] && [[ "$X" != *"LIM-1 "* ]] && [[ "$X" != *"LIM-5 "* ]]' "the newest kept, the oldest dropped"
ok '[[ "$X" == *"$LONGP"* ]]' "their own words kept whole"
R161=$(printf 'R%.0s' $(seq 1 161))
ok '! printf "%s" "$X" | grep -q "$R161"' "long replies cut first (to 160 characters)"
L3="$W/emails3"; mkdir -p "$L3"; for i in $(seq 1 18); do msg "$L3/help.log" "$(tid $((300+i)))" "Cammie Test" "FEW-$i short" $((NOW - (20-i)*3600)) viewer ',"app":"peak","mode":"ask"'; done
msg "$L3/help.log" "$(tid 400)" "Cammie Test" "FEW-NOW" $NOW viewer ',"app":"peak","mode":"ask"'
Y=$(JV_NOW=$NOW JV_LIB="$JC/jv-lib.php" JV_EMAILS_DIR="$L3" JV_SITE="$W" php "$JC/jv.php" emails history "$(tid 400)")
ok '[ "$(printf "%s" "$Y" | grep -c "^### ")" = 15 ] && [[ "$Y" == *FEW-18* && "$Y" != *"FEW-3 "* ]]' "18 short ones: the newest 15"

# ---- the Hiring desk: the account id tells two people with one name apart ----
HD="$W/hire"; mkdir -p "$HD"; L="$HD/help.log"
msg "$L" "$(tid 500)" "Sam Lee" "HI-SAM1 Sam at Englewood" $((NOW - DAY)) caller ',"acct":"11","mode":"ask"'
msg "$L" "$(tid 501)" "Sam Lee" "HI-SAM2 another Sam Lee" $((NOW - DAY)) caller ',"acct":"12","mode":"ask"'
msg "$L" "$(tid 502)" "Sam Lee" "HI-NOW" $NOW caller ',"acct":"11","mode":"ask"'
S=$(H hire "$(tid 502)")
ok '[[ "$S" == *HI-SAM1* && "$S" != *HI-SAM2* ]]' "hire: same name, other account: not theirs"

# ---- the brand guide build conversation is never memory ----
L="$E/help.log"; msg "$L" "$(tid 600)" "Cammie Test" "EM-BUILD interview answers" $((NOW - DAY)) client ',"app":"peak","mode":"build"'
ok '[[ "$(H emails "$(tid 9)")" != *EM-BUILD* ]]' "the brand guide build conversation is left out"

# ---- the Sixfold app and installs: sixfold-tools/help-history.php with the field app's log shape (mine, not who) ----
cat > "$W/rounds-stub.php" <<'STUB'
<?php
function appTz(): string { return 'America/Denver'; }
function helpAll(): array {
    $m = fn($from, $text, $at, $mine = true) => ['from' => $from, 'role' => $mine ? 'office' : '', 'text' => $text, 'at' => $at, 'mine' => $mine, 'photos' => [], 'audio' => []];
    $now = time();   /* help-history.php reads the clock */
    return [
        'h20261214100000aaaa' => ['id' => 'h20261214100000aaaa', 'by' => 'Jen Test', 'at' => $now - 86400, 'updated' => $now - 86000, 'status' => 'answered', 'msgs' => [$m('Jen Test', 'SX-JEN1 book the Smith aeration', $now - 86400), $m('Claude', 'Booked for Tuesday.', $now - 86000, false)]],
        'h20261214110000bbbb' => ['id' => 'h20261214110000bbbb', 'by' => 'Brad Test', 'at' => $now - 86400, 'updated' => $now - 86400, 'status' => 'answered', 'msgs' => [$m('Brad Test', 'SX-BRAD crew question', $now - 86400)]],
        'h20261215090000cccc' => ['id' => 'h20261215090000cccc', 'by' => 'Jen Test', 'at' => $now, 'updated' => $now, 'status' => 'new', 'msgs' => [$m('Jen Test', 'SX-NOW did Smith get booked?', $now)]],
    ];
}
throw new SixfoldOut([]);
STUB
SX=$(HELP_API="$W/rounds-stub.php" JVH_LIB="$JC/jv-history.php" php "$REPO/traverse/ops/help-history.php" h20261215090000cccc)
ok '[[ "$SX" == *"with Jen Test"* && "$SX" == *SX-JEN1* && "$SX" == *"Booked for Tuesday."* && "$SX" != *SX-BRAD* ]]' "Sixfold: Jen's own, with the reply; never Brad's"
ok '[[ "$SX" == *"the Sixfold app"* ]]' "Sixfold: names the app"
ok '! HELP_API="$W/rounds-stub.php" JVH_LIB="$JC/jv-history.php" php "$REPO/traverse/ops/help-history.php" bad > /dev/null 2>&1' "Sixfold: a bad id is refused"

echo; echo "jv-history: $pass passed, $fail failed"
[ "$fail" = 0 ]
