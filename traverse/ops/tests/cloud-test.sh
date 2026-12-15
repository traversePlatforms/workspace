#!/bin/bash
# Tests for the cloud J.A.R.V.I.S. (2026-11-19, TASKS X-15). Runs ON THE VM (bash ~/jarvis/ops/tests/cloud-test.sh, or jarvis-cloud.sh test
# from the laptop) against stand-ins only: a stand-in server (every command the watcher or a session sends is answered from files here and
# logged), a stand-in Claude (answers through the reply script the prompt names, or edits and commits, or queues for the laptop), and a
# throwaway copy of the repo (cloned from ~/jarvis/repo.git with shared objects). Nothing reaches the live server, Claude, or a real ticket;
# the live service is not touched (its own state folder is never used).
set -u
SRC="${CLOUD_SRC:-$HOME/jarvis/ops/help-watch-cloud.sh}"; BARE0="${CLOUD_BARE:-$HOME/jarvis/repo.git}"
W=$(mktemp -d); [ -n "${KEEP:-}" ] || trap 'rm -rf "$W"' EXIT; echo "work: $W"
pass=0; fail=0; ok() { if eval "$1"; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL: $2"; fi; }
export JARVIS_HOME="$W/jarvis" JARVIS_WS="$W/ws" JARVIS_MEM="$W/mem" JARVIS_CLAUDE="$W/stub-claude.sh" JARVIS_STANDIN="$W/stub-srv.sh" JARVIS_SIGNED_IN=1
mkdir -p "$W/jarvis/ops" "$W/jarvis/bin" "$W/jarvis/incoming" "$W/jarvis/secrets" "$W/srv" "$W/mem"
cp "$SRC" "$W/jarvis/ops/help-watch-cloud.sh"; cp "$(dirname "$SRC")/jarvis-cloud-prompt.md" "$W/jarvis/ops/" 2>/dev/null
cp "$HOME/jarvis/bin/laptop-job.sh" "$W/jarvis/bin/" 2>/dev/null || cp "$(dirname "$SRC")/../cloud-bin/laptop-job.sh" "$W/jarvis/bin/"
H="$W/jarvis/ops/help-watch-cloud.sh"
# the repo: a bare stand-in for ~/jarvis/repo.git and a clone of it on branch cloud
git clone -q --bare --shared "$BARE0" "$W/bare.git" && git clone -q "$W/bare.git" "$W/ws" || { echo "FAIL: no repo to clone (run jarvis-cloud.sh sync + init first)"; exit 1; }
git -C "$W/ws" config user.name T; git -C "$W/ws" config user.email t@t; git -C "$W/ws" checkout -q -B cloud origin/main
printf -- '- [Old note](old.md) — one\n' > "$W/mem/MEMORY.md"; echo "old" > "$W/mem/old.md"
# the stand-in server (also the sessions' sg.sh)
cat > "$W/stub-srv.sh" <<EOF
#!/bin/bash
C="\$*"; [ "\$1" = trav ] && { shift; C="\$*"; }; echo "\$C" >> "$W/srv/calls.log"; IN=\$(cat)
case "\$C" in
  *"jv.php "*" history "*|*"help-history.php "*) set -- \$C; HI=\$(echo "\$C" | grep -o 'h[0-9]\{14\}[0-9a-f]\{4\}' | head -1); Q=\$(echo "\$C" | sed -n 's/.*jv\.php \([a-z]*\) history.*/\1/p; s/.*help-history\.php [^ ]*\( --install=\(c-[a-z0-9-]*\)\)\{0,1\}\$/six\2/p')   # 15 Dec: memory
    case "\$HI" in *ff99) : ;; *) printf '## Your earlier conversations with Someone\n\n### Mon 14 Dec 2026, 9:00 am\nSomeone: MEMO-%s-%s earlier words\n' "\$Q" "\$HI";; esac ;;
  *"help-next.php --peek --practice"*|*"help-next.php --practice"*) : ;;
  *"help-next.php --peek --install="*) : ;;
  *"help-next.php --install="*) [ -f "$W/srv/inst.json" ] && { cat "$W/srv/inst.json"; mv "$W/srv/inst.json" "$W/srv/inst.taken"; } ;;   # 12 Dec
  *"help-next.php --peek") cat "$W/srv/staff.json" 2>/dev/null ;;
  *"help-next.php") [ -f "$W/srv/staff.json" ] && { cat "$W/srv/staff.json"; mv "$W/srv/staff.json" "$W/srv/staff.taken"; } ;;
  *"help-reply.php "*) set -- \$C; echo "\$3 \$4 \$IN" >> "$W/srv/staff-replies.log"; echo "{\"id\":\"\$3\",\"t\":\"reply\",\"status\":\"\$4\",\"at\":\$(date +%s)}" >> "$W/srv/helplog"; echo "replied (\$4)" ;;
  *"grep '\"id\":"*"help.log"*) grep "\$(echo "\$C" | grep -o 'h[0-9]\{14\}[0-9a-f]\{4\}' | head -1)" "$W/srv/helplog" 2>/dev/null ;;
  *"jvdesk.php next --peek"*) cat "$W/srv/desk.json" 2>/dev/null ;;
  *"jvdesk.php next"*) [ -f "$W/srv/desk.json" ] && { cat "$W/srv/desk.json"; mv "$W/srv/desk.json" "$W/srv/desk.taken"; } ;;
  *"jvdesk.php count"*) [ -f "$W/srv/desk.json" ] && echo 1 || echo 0 ;;
  *"jvdesk.php reply"*) set -- \$C; echo "\$4 \$5 \$IN" >> "$W/srv/desk-replies.log"; echo "replied (\$5) in J.A.R.V.I.S." ;;
  *"jvdesk.php final-since"*) set -- \$C; grep -q "^\$4 \(answered\|matthew\)" "$W/srv/desk-replies.log" 2>/dev/null ;;
  *"jv.php "*" next --peek") set -- \$C; cat "$W/srv/\$3.json" 2>/dev/null ;;   # the apps (21 Nov): peak / posts
  *"jv.php "*" next") set -- \$C; [ -f "$W/srv/\$3.json" ] && { cat "$W/srv/\$3.json"; mv "$W/srv/\$3.json" "$W/srv/\$3.taken"; } ;;
  *"jv.php "*" count") set -- \$C; [ -f "$W/srv/\$3.json" ] && echo 1 || echo 0 ;;
  *"jv.php "*" reply "*) set -- \$C; echo "\$3 \$5 \$6 \$7 \$IN" >> "$W/srv/app-replies.log"; echo "replied (\$6)" ;;
  *"jv.php "*" final-since "*) set -- \$C; grep -q "^\$3 \$5 \(answered\|matthew\)" "$W/srv/app-replies.log" 2>/dev/null ;;
  *"jv.php posts act "*) echo "\$C" >> "$W/srv/acts.log"; echo '{"ok":true}' ;;
  *"desk.php as "*) echo "\$C \$IN" >> "$W/srv/acts.log"; echo '{"ok":true}' ;;   # 12 Dec: the confined Peak session's desk.sh
  *"jv-staff.php as "*) echo "\$C \$IN" >> "$W/srv/acts.log"; case "\$C" in *--yes*) echo '{"ok":true}';; *) echo 'PREVIEW, nothing changed yet.';; esac ;;   # 12 Dec: the Sixfold staff tool
  *"jv.php "*" look "*|*"jv.php "*" tool "*) echo "\$C \$IN" >> "$W/srv/acts.log"; echo '{"ok":true}' ;;   # 9 Dec: the ask/act tool session
  *"jarvis-cloud/laptop.txt") cat "$W/srv/laptop.txt" 2>/dev/null ;;
  *"jarvis-cloud/beat.txt") printf '%s' "\$IN" > "$W/srv/beat.txt" ;;
  *) : ;;
esac
EOF
cp "$W/stub-srv.sh" "$W/jarvis/bin/sg.sh"
# the stand-in Claude: STUB=reply|edit|queue|none; the quick pass (--tools Read,Grep,Glob) says HANDOFF
cat > "$W/stub-claude.sh" <<'EOF'
#!/bin/bash
P=$(cat); printf '%s\n=====\n' "$P" >> "$STUBLOG.p"; echo "$*" >> "$STUBLOG"; echo "JARVIS_CLOUD=${JARVIS_CLOUD:-} SG=${JARVIS_SG:-} MDS=${CLAUDE_CODE_DISABLE_CLAUDE_MDS:-}" >> "$STUBLOG"
case " $* " in *" --restricted --tools Read,Grep,Glob,Write,Bash "*) [ -f jv-sixfold.sh ] && {   # 12 Dec: the confined staff session (jv-sixfold.sh since the jen tool)
  if printf '%s' "$P" | grep -q "please mark"; then echo '{"id":"m1","status":"contacted"}' > b.json; bash jv-sixfold.sh leadstatus b.json >> "$STUBLOG" 2>&1; bash jv-sixfold.sh leadstatus b.json --yes >> "$STUBLOG" 2>&1
    printf 'STATUS: answered\n\nMarked contacted. Refresh the page to see it.\n'; exit 0; fi
  printf 'STATUS: matthew\n\nPassed to Matthew: record the check.\n'; exit 0; };; esac
case " $* " in *" --restricted "*) [ -f desk.sh ] && { echo '{"world":"sponsor","id":"c1","note":"hi"}' > b.json; bash desk.sh note b.json >> "$STUBLOG" 2>&1; printf 'STATUS: answered\n\nNoted.\n'; exit 0; }; esac   # 12 Dec: the confined Peak session
case " $* " in *" --tools Read,Grep,Glob "*) printf 'HANDOFF\nOn it, sir.\n'; exit 0;; esac
case " $* " in *" --restricted "*) [ -f jv-app.sh ] && { bash jv-app.sh look qr >> "$STUBLOG" 2>&1; if printf '%s' "$P" | grep -q "MODE act"; then echo '{"title":"Open play","url":"https://example.com/x"}' > b.json; bash jv-app.sh tool qrnew b.json >> "$STUBLOG" 2>&1; printf 'STATUS: answered\nMade it.\n'; else printf 'STATUS: matthew\nPassed it to Matthew: move the post.\n'; fi; exit 0; }; esac   # 9 Dec: the ask/act session
case " $* " in *" --restricted "*) [ -f jv-posts.sh ] && { bash jv-posts.sh date p0123456789 2027-12-07 15:00 >> "$STUBLOG" 2>&1; printf 'STATUS: answered\nMoved it to Tuesday.\n'; exit 0; }; printf 'STATUS: matthew\nPassed it on.\n'; exit 0;; esac   # the post calendar / install sessions (21 Nov)
ID=$(printf '%s' "$P" | grep -o 'h[0-9]\{14\}[0-9a-f]\{4\}' | head -1)
RPL="bash traverse/ops/help-reply.sh"; printf '%s' "$P" | grep -q "J.A.R.V.I.S. desk" && RPL="bash assistant/jarvis/tools/jarvis-reply.sh"
AQ=$(printf '%s' "$P" | grep -o 'jv-reply.sh [a-z0-9-]* ' | head -1 | cut -d' ' -f2); [ -n "$AQ" ] && RPL="bash traverse/ops/jv-reply.sh $AQ"   # the apps (21 Nov)
printf '%s' "$P" | grep -q "holds the write turn" && echo "WRITE=yes" >> "$STUBLOG" || echo "WRITE=no" >> "$STUBLOG"
case "${STUB:-reply}" in
  reply) printf 'Done, ma%sam.' "'" | $RPL "$ID" answered >> "$STUBLOG" 2>&1;;
  edit) [ -n "${STUB_DURING:-}" ] && bash -c "$STUB_DURING" > /dev/null 2>&1   # something else pushes while the session works
        echo "- $(date +%F) stub learned line" >> traverse/ops/jarvis-learned-office.md; echo "cloud memory note" > "$JARVIS_MEM/new-note.md"
        echo "// stub code change" >> traverse/ops/cloud-guard.sh
        git add traverse/ops/cloud-guard.sh && git commit -q -m "stub: a code fix" >> "$STUBLOG" 2>&1; echo "commit rc=$?" >> "$STUBLOG"
        printf 'Fixed.' | $RPL "$ID" answered >> "$STUBLOG" 2>&1;;
  queue) printf 'Needs the laptop: rebuild the page.' | bash "$JARVIS_HOME/bin/laptop-job.sh" "$ID" >> "$STUBLOG" 2>&1
         printf 'Queued for the laptop.' | $RPL "$ID" working >> "$STUBLOG" 2>&1;;
  none) : ;;
esac
EOF
chmod +x "$W/stub-srv.sh" "$W/stub-claude.sh" "$W/jarvis/bin/"*.sh; export STUBLOG="$W/stub.log"
LD="/home/x/www/traverseplatforms.com/sixfold-data/rounds/help-files"; DD="/home/x/www/traverseplatforms.com/assistant-private/data/jarvis/desk/files"
STAFF=h20261119120000ab12; MINE=h20261119120100cd34; OTHER=h20261119120200ef56
staff() { local B="${1:-Matthew Sharpe}" TX="${2:-fix the button}"; echo "{\"id\":\"$STAFF\",\"by\":\"$B\",\"conversation\":[{\"from\":\"$B\",\"role\":\"admin\",\"when\":\"x\",\"text\":\"$TX\"}],\"photoDir\":\"$LD/$STAFF\",\"audioDir\":\"$LD/$STAFF\"}" > "$W/srv/staff.json"; }   # 12 Dec: Matthew's own (working session) unless named
desk() { echo "{\"id\":\"$1\",\"by\":\"Matthew Sharpe\",\"desk\":\"jarvis\",\"conversation\":[{\"from\":\"$2\",\"when\":\"x\",\"text\":\"hello\"}],\"photoDir\":\"$DD/$1\",\"audioDir\":\"$DD/$1\"}" > "$W/srv/desk.json"; }
run() { JARVIS_MODE="$1" JARVIS_TEST_COUNTS="$2" timeout 120 bash "$H" --once > /dev/null 2>&1; }
F0=$(git -C "$W/bare.git" rev-parse main); LAP=0123456789abcdef0123456789abcdef01234567
echo "$LAP $F0" > "$W/jarvis/incoming/commit-map"
laptop_on() { echo "$(date +%s) $LAP" > "$W/srv/laptop.txt"; }
laptop_away() { echo "$(( $(date +%s) - 3600 )) $LAP" > "$W/srv/laptop.txt"; }

echo "--- 1. the guard"
ok 'bash "$H" --guard-test | tail -1 | grep -q "all PASS"' "guard test"

echo "--- 2. shadow: looks, takes nothing, answers nothing"
staff "Jen McPherson"; desk "$MINE" "Matthew Sharpe"; laptop_on; : > "$W/srv/calls.log"
run shadow "L=1 J=1 P=0"
ok 'grep -q "	staff	$STAFF	1	office	" "$W/jarvis/state/shadow/shadow.tsv"' "shadow row for the staff ticket"
ok 'grep -q "	jarvis	$MINE	1	matthew	" "$W/jarvis/state/shadow/shadow.tsv"' "shadow row for his desk thread"
ok '! grep -qE "help-next.php$|jvdesk.php next$|help-reply|jvdesk.php reply|transcript" "$W/srv/calls.log"' "shadow sent nothing but looks"
ok '[ -f "$W/srv/staff.json" ] && [ -f "$W/srv/desk.json" ]' "shadow left both tickets waiting"
ok 'grep -q "may change the repo: no (the laptop is on" "$W/jarvis/state/help-watch.log"' "shadow says the write turn is no while the laptop is on"
ok 'ls "$W/jarvis/state/shadow/"$MINE-1.quick > /dev/null 2>&1' "shadow ran the read-only quick pass for his thread"
run shadow "L=1 J=1 P=0"
ok '[ "$(grep -c "$STAFF" "$W/jarvis/state/shadow/shadow.tsv")" = 1 ]' "shadow logs a ticket version once"
rm -f "$W/srv/desk.json"

echo "--- 3. live, laptop on: answers, may not change the repo"
staff; : > "$STUBLOG"; STUB=reply run live "L=1"   # 12 Dec: Matthew's own Sixfold chat (Jen's from section 2 is confined: 11d)
ok 'grep -q "^$STAFF answered Done" "$W/srv/staff-replies.log"' "staff ticket answered through help-reply.sh"
ok 'grep -q "WRITE=no" "$STUBLOG"' "session told: no write turn"
ok 'grep -q "JARVIS_CLOUD=1 SG=bash $W/jarvis/bin/sg.sh trav" "$STUBLOG"' "session runs with the cloud switch and its own server wrapper"
ok 'grep -q "$STAFF: done" "$W/jarvis/state/help-watch.log"' "watcher saw the final reply"
ok '[ ! -f "$W/jarvis/state/write-ok" ]' "no write turn left behind"

echo "--- 4. live, laptop on: a repo job is queued for the laptop, not passed to Matthew"
staff; : > "$STUBLOG"; STUB=queue run live "L=1"
ok '[ -s "$W/jarvis/outbox/jobs/$STAFF.json" ]' "job file written"
ok 'grep -q "queued for the laptop" "$W/jarvis/state/help-watch.log"' "watcher logged it queued"
ok '! grep -q "^$STAFF matthew" "$W/srv/staff-replies.log"' "no 'passed to Matthew' note"
staff; STUB=reply run live "L=1"
ok 'grep -q "$STAFF: still queued for the laptop" "$W/jarvis/state/help-watch.log"' "the same conversation, nothing new: left for the laptop"
mv "$W/jarvis/outbox/jobs/$STAFF.json" "$W/jarvis/outbox/merged/"

echo "--- 5. live, laptop away: edit, commit (Cloud-Id), notes and memory caught for the laptop"
staff; laptop_away; : > "$STUBLOG"; STUB=edit run live "L=1"
ok 'grep -q "WRITE=yes" "$STUBLOG"' "session told: write turn held"
ok 'grep -q "commit rc=0" "$STUBLOG"' "the commit went in"
ok 'git -C "$W/ws" log -1 --format=%B cloud | grep -qE "^Cloud-Id: c[0-9]{14}-[0-9a-f]{4}$"' "the commit carries a Cloud-Id"
B=$(ls -d "$W/jarvis/outbox/changes/"*"-$STAFF" 2>/dev/null | tail -1)
ok '[ -n "$B" ] && ls "$B/patches/"*.patch > /dev/null 2>&1' "bundle has the commit as a patch"
ok '[ -n "$B" ] && jq -e ".files[] | select(.path == \"traverse/ops/jarvis-learned-office.md\" and .kind == \"notes\")" "$B/meta.json" > /dev/null' "bundle has the learned note (notes)"
ok '[ -n "$B" ] && jq -e ".files[] | select(.area == \"memory\" and .path == \"new-note.md\" and .state == \"new\")" "$B/meta.json" > /dev/null' "bundle has the new memory note"
ok '[ ! -f "$W/jarvis/state/write-ok" ]' "write turn dropped after the session"

echo "--- 6. no commit without the write turn (the hook)"
laptop_on; ( cd "$W/ws" && echo x >> README.md 2>/dev/null; git add -A >/dev/null 2>&1; git commit -q -m "should fail" > "$W/c6" 2>&1 )
ok '! git -C "$W/ws" log -1 --format=%s | grep -q "should fail" && grep -q "REFUSED: no commits on the cloud machine" "$W/c6"' "commit refused without the write turn"
git -C "$W/ws" reset -q --hard HEAD; git -C "$W/ws" clean -fdq

echo "--- 7. the next refresh keeps the unmerged cloud commit on top; drops it once the laptop has it"
CID=$(git -C "$W/ws" log -1 --format='%(trailers:key=Cloud-Id,valueonly)' cloud | head -1)
bash "$H" --sync-workspace > /dev/null 2>&1
ok 'git -C "$W/ws" log -1 --format=%s cloud | grep -q "stub: a code fix"' "unmerged cloud commit kept on top after a refresh"
ok 'grep -q "stub learned line" "$W/ws/traverse/ops/jarvis-learned-office.md"' "unmerged learned note laid back over the fresh copy"
T2=$(mktemp -d); git clone -q "$W/bare.git" "$T2/l" && git -C "$T2/l" config user.name L && git -C "$T2/l" config user.email l@l \
  && git -C "$T2/l" -c core.hooksPath=/dev/null am -q -3 "$B"/patches/*.patch && git -C "$T2/l" push -q origin HEAD:main; rm -rf "$T2"
mv "$B" "$W/jarvis/outbox/merged/"
bash "$H" --sync-workspace > /dev/null 2>&1
ok '[ "$(git -C "$W/ws" rev-parse cloud)" = "$(git -C "$W/ws" rev-parse origin/main)" ]' "once the laptop has it (same Cloud-Id), the cloud branch is just the laptop's copy"
ok 'git -C "$W/ws" log -1 --format=%B origin/main | grep -q "Cloud-Id: $CID"' "the laptop's copy carries the same Cloud-Id"

echo "--- 8. his desk: only his own threads, his reply script"
desk "$MINE" "Matthew Sharpe"; : > "$STUBLOG"; STUB=reply run live "J=1"
ok 'grep -q "^$MINE working On it" "$W/srv/desk-replies.log"' "quick pass HANDOFF sent the 'on it' note in his desk"
ok 'grep -q "^$MINE answered Done" "$W/srv/desk-replies.log"' "desk thread answered through jarvis-reply.sh"
desk "$OTHER" "Jen McPherson"; run live "J=1"
ok 'grep -q "GUARD: desk thread $OTHER has a writer other than Matthew" "$W/jarvis/state/help-watch.log"' "a desk thread with another writer is left alone"
rm -f "$W/srv/desk.json"

echo "--- 9. no final reply: the watcher's own note"
staff; laptop_on; STUB=none run live "L=1"
ok 'grep -q "^$STAFF matthew I couldn" "$W/srv/staff-replies.log"' "a session with no reply passes it to Matthew"

echo "--- 10. the deploy guard on this machine"
( cd "$W/ws" && R="$W/ws/traverse" SG="bash $W/stub-srv.sh trav" JARVIS_CLOUD=1 bash -c '. traverse/ops/cloud-guard.sh; cloud_guard_before t' ) > "$W/g1" 2>&1
ok 'grep -q "REFUSED (cloud): the laptop is on" "$W/g1"' "deploy refused without the write turn"
echo "t $(date +%s)" > "$W/jarvis/state/write-ok"
( cd "$W/ws" && R="$W/ws/traverse" SG="bash $W/stub-srv.sh trav" JARVIS_CLOUD=1 bash -c '. traverse/ops/cloud-guard.sh; cloud_guard_before t' ) > "$W/g2" 2>&1
ok 'grep -q "REFUSED (cloud): no record of the laptop" "$W/g2"' "deploy refused with no record of the laptop's last deploy"
rm -f "$W/jarvis/state/write-ok"

echo "--- 11b. the apps (21 Nov): Peak gets a working session that replies with jv-reply.sh; the post calendar a restricted one with jv-posts.sh"
KD="/home/x/www/traverseplatforms.com/peak-desk-data/jarvis/help-files"; OD="/home/x/www/traverseplatforms.com/post-calendar-data/jarvis/help-files"
PK=h20261121120000aa11; PO=h20261121120100bb22
echo "{\"id\":\"$PK\",\"app\":\"peak\",\"by\":\"Cai Test\",\"role\":\"seller\",\"conversation\":[{\"from\":\"Cai Test\",\"when\":\"x\",\"text\":\"add a note\"}],\"photoDir\":\"$KD/$PK\",\"audioDir\":\"$KD/$PK\"}" > "$W/srv/peak.json"
laptop_on; : > "$STUBLOG"; : > "$W/srv/acts.log"; STUB=reply run live "L=0 peak=1"
ok 'grep -q "php desk.php as .Cai Test. .note. {\"world\":\"sponsor\"" "$W/srv/acts.log"' "12 Dec: a seller's Peak ticket acts only through desk.sh (desk.php as that seller)"
ok 'grep -q "^peak $PK answered refresh Noted" "$W/srv/app-replies.log"' "its text is the reply, with Refresh now after a change"
ok 'grep -q -- "-p --restricted --tools Read,Grep,Glob,Write,Bash --allowedTools Bash(bash desk.sh \*) Bash(bash ./desk.sh \*) Edit(./\*.json) --add-dir $W/ws/matthew/peak-pickleball-sponsorship/app --strict-mcp-config --setting-sources project --permission-mode dontAsk" "$STUBLOG" && ! grep -q -- "--permission-mode auto" "$STUBLOG" && grep -q "MDS=1" "$STUBLOG"' "the seller's session is confined (no working session, no memory, no CLAUDE.md)"
echo "{\"id\":\"$PO\",\"app\":\"posts\",\"by\":\"Jen Test\",\"role\":\"client\",\"conversation\":[{\"from\":\"Jen Test\",\"when\":\"x\",\"text\":\"move it to Tuesday\"}],\"photoDir\":\"$OD/$PO\",\"audioDir\":\"$OD/$PO\"}" > "$W/srv/posts.json"
STUB=reply run live "L=0 posts=1"
ok 'grep -q "posts act $PO date p0123456789 2027-12-07 15:00" "$W/srv/acts.log"' "the post calendar session acts only through jv-posts.sh (jv.php posts act, its own ticket)"
ok 'grep -q "^posts $PO answered refresh Moved it" "$W/srv/app-replies.log"' "its text is the reply, with Refresh now after a change"
ok 'grep -q -- "--restricted --tools Read,Write,Bash" "$STUBLOG"' "the post calendar session is the restricted one"
echo "{\"id\":\"$PK\",\"app\":\"posts\",\"by\":\"Cai Test\",\"conversation\":[],\"photoDir\":\"$KD/$PK\",\"audioDir\":\"$KD/$PK\"}" > "$W/srv/posts.json"
run live "L=0 posts=1"
ok 'grep -q "GUARD: ticket $PK is not from posts" "$W/jarvis/state/help-watch.log"' "a ticket from another app's folder is left untouched"
rm -f "$W/srv/posts.json"

echo "--- 11c. J.A.R.V.I.S. in every app (9 Dec): ask and act conversations get the tool session (jv-app.sh look/tool), never a working one"
ED="/home/x/www/traverseplatforms.com/emails-jarvis-data/help-files"; HRD="/home/x/www/traverseplatforms.com/hiring-data/jarvis/help-files"
PA=h20261209120000cc33; HA=h20261209120100dd44; VA=h20261209120200ee55
echo "{\"id\":\"$PA\",\"app\":\"peak\",\"by\":\"Tyler Test\",\"role\":\"apps\",\"mode\":\"act\",\"lastBy\":\"Tyler Test\",\"lastRole\":\"apps\",\"conversation\":[{\"from\":\"Tyler Test\",\"role\":\"apps\",\"mode\":\"act\",\"when\":\"x\",\"text\":\"make a QR code\"}],\"photoDir\":\"$KD/$PA\",\"audioDir\":\"$KD/$PA\"}" > "$W/srv/peak.json"
: > "$STUBLOG"; : > "$W/srv/acts.log"; STUB=reply run live "L=0 peak=1"
ok 'grep -q "jv.php peak tool $PA .qrnew. {\"title\":\"Open play\"" "$W/srv/acts.log" && grep -q "jv.php peak look $PA .qr." "$W/srv/acts.log"' "a Peak apps-account (act) conversation: the tool session looks and makes the QR code through jv.php peak tool, its own ticket"
ok 'grep -q "^peak $PA answered refresh Made it" "$W/srv/app-replies.log"' "its text is the reply, with Refresh now after a change"
ok '! grep -q "jv-reply.sh peak $PA" "$STUBLOG" && grep -q -- "--restricted --tools Read,Write,Bash --allowedTools Bash(bash jv-app.sh \*)" "$STUBLOG"' "never the Peak working session: the restricted one, jv-app.sh only"
echo "{\"id\":\"$HA\",\"app\":\"hire\",\"by\":\"Cai Test\",\"role\":\"admin\",\"mode\":\"ask\",\"conversation\":[{\"from\":\"Cai Test\",\"when\":\"x\",\"text\":\"change the template\"}],\"photoDir\":\"$HRD/$HA\",\"audioDir\":\"$HRD/$HA\"}" > "$W/srv/hire.json"
: > "$W/srv/acts.log"; run live "L=0 hire=1"
ok 'grep -q "jv.php hire look $HA" "$W/srv/acts.log" && ! grep -q "jv.php hire tool" "$W/srv/acts.log"' "a Hiring desk (ask) conversation: looks, never acts"
ok 'grep -q "^hire $HA matthew  Passed it to Matthew" "$W/srv/app-replies.log"' "and passes the change to Matthew (STATUS: matthew, the alert path)"
echo "{\"id\":\"$VA\",\"app\":\"emails\",\"by\":\"Vera Viewer\",\"role\":\"viewer\",\"mode\":\"ask\",\"conversation\":[],\"photoDir\":\"$HRD/$VA\",\"audioDir\":\"$HRD/$VA\"}" > "$W/srv/emails.json"
run live "L=0 emails=1"
ok 'grep -q "GUARD: ticket $VA is not from emails" "$W/jarvis/state/help-watch.log"' "a ticket from another app's folder is left untouched (Emails)"
rm -f "$W/srv/emails.json" "$W/srv/hire.json" "$W/srv/peak.json"

echo "--- 11d. 12 Dec (access review): everyone but Matthew gets a confined session, never the working one"
staff "Jen McPherson"; laptop_on; : > "$STUBLOG"; run live "L=1"
ok 'grep -q -- "-p --restricted --tools Read,Grep,Glob,Write,Bash --allowedTools Bash(bash jv-sixfold.sh \*) Bash(bash ./jv-sixfold.sh \*) Edit(./\*.json) --add-dir $W/ws/traverse/app --strict-mcp-config --setting-sources project --permission-mode dontAsk" "$STUBLOG"' "Jen's Sixfold chat: the confined staff session (read-only app code, Bash only for jv-sixfold.sh, dontAsk)"
ok '! grep -qE -- "--permission-mode auto|--add-dir $W/mem|--add-dir $HOME/main" "$STUBLOG" && ! grep -q "SG=bash" "$STUBLOG"' "no working session, no memory, no ~/main, no server wrapper for her"
ok 'grep -q "^$STAFF matthew Passed to Matthew: record the check" "$W/srv/staff-replies.log"' "what it cannot do goes to Matthew (its STATUS line, posted by the watcher)"
ok 'grep -q "$STAFF: done (matthew, confined)" "$W/jarvis/state/help-watch.log"' "the watcher logged it confined"
# 12 Dec, later (the jen tool): her record work through jv-sixfold.sh = jv-staff.php as Jen, a preview first, then --yes
staff "Jen McPherson" "please mark Pat Lawn contacted"; : > "$STUBLOG"; : > "$W/srv/acts.log"; run live "L=1"
ok 'grep -q "php sixfold-tools/jv-staff.php as .Jen McPherson. .leadstatus. --ticket=$STAFF {\"id\":\"m1\",\"status\":\"contacted\"}" "$W/srv/acts.log"' "Jen's change: the preview first, as Jen (jv-staff.php as Jen McPherson)"
ok 'grep -q "jv-staff.php as .Jen McPherson. .leadstatus. --ticket=$STAFF --yes {\"id\":\"m1\"" "$W/srv/acts.log" && [ "$(grep -c "jv-staff.php as" "$W/srv/acts.log")" = 2 ]' "then --yes, the same body, as Jen only"
ok '! grep -q "jv-staff.php as .Matthew" "$W/srv/acts.log"' "never as Matthew"
ok 'grep -q "help-reply.php $STAFF answered refresh" "$W/srv/calls.log" && grep -q "^$STAFF answered Marked contacted" "$W/srv/staff-replies.log"' "her reply carries Refresh (help-reply.php answered refresh)"
ok 'grep -q "$STAFF: done (answered, changed something as Jen McPherson, confined)" "$W/jarvis/state/help-watch.log"' "the watcher logged the change as Jen's"
staff "Jen McPherson" "please mark Pat Lawn contacted"; sed -i "s/\"conversation\":\[/\"conversation\":[{\"from\":\"Matthew Sharpe\",\"role\":\"admin\",\"when\":\"x\",\"text\":\"hi\"},/" "$W/srv/staff.json"
: > "$STUBLOG"; : > "$W/srv/acts.log"; run live "L=1"
ok '! grep -q "jv-staff.php" "$W/srv/acts.log" && grep -q "REFUSED: this conversation.s writer cannot be acted for" "$STUBLOG"' "a chat Matthew also wrote in: the tool acts for no one"
JP=h20261212120000ff66
echo "{\"id\":\"$JP\",\"app\":\"posts\",\"by\":\"Jen McPherson\",\"role\":\"client\",\"conversation\":[{\"from\":\"Jen McPherson\",\"role\":\"client\",\"scope\":[\"sixfold\"],\"when\":\"x\",\"text\":\"move it to Tuesday\"}],\"photoDir\":\"$OD/$JP\",\"audioDir\":\"$OD/$JP\"}" > "$W/srv/posts.json"
: > "$STUBLOG"; JARVIS_WRITE=vm run live "L=0 posts=1"
ok 'grep -q "posts act $JP date p0123456789 2027-12-07 15:00" "$W/srv/acts.log" && grep -q -- "--restricted --tools Read,Write,Bash" "$STUBLOG" && ! grep -q -- "--permission-mode auto" "$STUBLOG"' "Jen's post calendar chat (her working session until 12 Dec): the restricted posts session"
HDIR="/home/x/www/traverseplatforms.com/c-houston-lawn-test-data/rounds/help-files"; HJ=h20261212120100aa77
echo "{\"id\":\"$HJ\",\"by\":\"Bryce Test\",\"conversation\":[{\"from\":\"Bryce Test\",\"role\":\"admin\",\"when\":\"x\",\"text\":\"fix my lead\"}],\"photoDir\":\"$HDIR/$HJ\",\"audioDir\":\"$HDIR/$HJ\"}" > "$W/srv/inst.json"
: > "$STUBLOG"; run live "L=0 c-houston-lawn-test=1"
ok 'grep -q -- "-p --restricted --tools Read --strict-mcp-config --setting-sources project --permission-mode dontAsk" "$STUBLOG" && ! grep -q -- "--permission-mode auto" "$STUBLOG"' "the Houston install (FULL) for someone else: the read-only restricted session"
ok 'grep -q "^$HJ matthew Passed it on" "$W/srv/staff-replies.log"' "and its hand-off reaches the install's chat"

echo "--- 11e. memory (15 Dec): every session but the brand guide build and his desk gets the writer's own earlier chats (history_of)"
: > "$W/srv/calls.log"; : > "$STUBLOG.p"
echo "{\"id\":\"$PK\",\"app\":\"peak\",\"by\":\"Cai Test\",\"role\":\"seller\",\"conversation\":[{\"from\":\"Cai Test\",\"when\":\"x\",\"text\":\"what did we say yesterday\"}],\"photoDir\":\"$KD/$PK\",\"audioDir\":\"$KD/$PK\"}" > "$W/srv/peak.json"
run live "L=0 peak=1"
ok 'grep -qx "php \$HOME/www/traverseplatforms.com/jv-tools/jv.php peak history $PK" "$W/srv/calls.log"' "Peak (confined desk session): the watcher asks jv.php peak history for this ticket only"
ok 'grep -q "^## Your earlier conversations with Someone" "$STUBLOG.p" && grep -q "MEMO-peak-$PK" "$STUBLOG.p"' "and the section is in that session's prompt"
ok 'grep -q "peak $PK: memory: 1 earlier conversation" "$W/jarvis/state/help-watch.log"' "the watcher logs how much it added (no words)"
staff "Jen McPherson" "which customer did I ask about"; : > "$STUBLOG.p"; run live "L=1"
ok 'grep -q "help-history.php $STAFF$" "$W/srv/calls.log" && grep -q "MEMO-six-$STAFF" "$STUBLOG.p"' "Sixfold (confined staff session): help-history.php, in the prompt"
echo "{\"id\":\"$HJ\",\"by\":\"Bryce Test\",\"conversation\":[{\"from\":\"Bryce Test\",\"role\":\"admin\",\"when\":\"x\",\"text\":\"same lead as before\"}],\"photoDir\":\"$HDIR/$HJ\",\"audioDir\":\"$HDIR/$HJ\"}" > "$W/srv/inst.json"
: > "$STUBLOG.p"; run live "L=0 c-houston-lawn-test=1"
ok 'grep -q "help-history.php $HJ --install=c-houston-lawn-test$" "$W/srv/calls.log" && grep -q "MEMO-sixc-houston-lawn-test-$HJ" "$STUBLOG.p"' "the Houston install: help-history.php --install, in the prompt"
echo "{\"id\":\"$JP\",\"app\":\"posts\",\"by\":\"Jen McPherson\",\"role\":\"client\",\"conversation\":[{\"from\":\"Jen McPherson\",\"role\":\"client\",\"when\":\"x\",\"text\":\"the post from yesterday\"}],\"photoDir\":\"$OD/$JP\",\"audioDir\":\"$OD/$JP\"}" > "$W/srv/posts.json"
: > "$STUBLOG.p"; run live "L=0 posts=1"
ok 'grep -q "jv.php posts history $JP$" "$W/srv/calls.log" && grep -q "MEMO-posts-$JP" "$STUBLOG.p"' "the post calendar (restricted posts session): in the prompt"
PM=h20261215120000ab01
echo "{\"id\":\"$PM\",\"app\":\"posts\",\"by\":\"Matthew Sharpe\",\"role\":\"admin\",\"conversation\":[{\"from\":\"Matthew Sharpe\",\"role\":\"admin\",\"when\":\"x\",\"text\":\"same as last time\"}],\"photoDir\":\"$OD/$PM\",\"audioDir\":\"$OD/$PM\"}" > "$W/srv/posts.json"
: > "$STUBLOG.p"; STUB=reply JARVIS_QUICK=0 run live "L=0 posts=1"
ok 'grep -q "jv.php posts history $PM$" "$W/srv/calls.log" && grep -q "MEMO-posts-$PM" "$STUBLOG.p" && grep -q "jv-reply.sh posts $PM" "$STUBLOG.p"' "Matthew's own post calendar chat (working session): his own history too"
PT=h20261215120100ab02; PN=h20261215120200ff99
echo "{\"id\":\"$PT\",\"app\":\"posts\",\"by\":\"Cammie Test\",\"role\":\"viewer\",\"mode\":\"ask\",\"lastBy\":\"Cammie Test\",\"lastRole\":\"viewer\",\"conversation\":[{\"from\":\"Cammie Test\",\"role\":\"viewer\",\"mode\":\"ask\",\"when\":\"x\",\"text\":\"like last week\"}],\"photoDir\":\"$OD/$PT\",\"audioDir\":\"$OD/$PT\"}" > "$W/srv/posts.json"
: > "$STUBLOG.p"; run live "L=0 posts=1"
ok 'grep -q "jv.php posts history $PT$" "$W/srv/calls.log" && grep -q "MEMO-posts-$PT" "$STUBLOG.p"' "an ask-mode chat (tool session): in the prompt"
sed "s/$PT/$PN/g" <<< "{\"id\":\"$PT\",\"app\":\"posts\",\"by\":\"Cammie Test\",\"role\":\"viewer\",\"mode\":\"ask\",\"lastBy\":\"Cammie Test\",\"conversation\":[{\"from\":\"Cammie Test\",\"role\":\"viewer\",\"mode\":\"ask\",\"when\":\"x\",\"text\":\"hi\"}],\"photoDir\":\"$OD/$PT\",\"audioDir\":\"$OD/$PT\"}" > "$W/srv/posts.json"
: > "$STUBLOG.p"; run live "L=0 posts=1"
ok '! grep -q "Your earlier conversations" "$STUBLOG.p" && grep -q "jv.php posts history $PN$" "$W/srv/calls.log"' "nothing to remember: no section"
desk "$MINE" "Matthew Sharpe"; : > "$W/srv/calls.log"; JARVIS_QUICK=0 run live "L=0 J=1"
ok '! grep -q "history" "$W/srv/calls.log"' "his own J.A.R.V.I.S. desk: no history call (his working session has his memory)"
echo "{\"id\":\"$PK\",\"app\":\"peak\",\"by\":\"Cai Test\",\"role\":\"seller\",\"conversation\":[{\"from\":\"Cai Test\",\"when\":\"x\",\"text\":\"again\"}],\"photoDir\":\"$KD/$PK\",\"audioDir\":\"$KD/$PK\"}" > "$W/srv/peak.json"
: > "$W/srv/calls.log"; : > "$STUBLOG.p"; JARVIS_HISTORY=0 run live "L=0 peak=1"
ok '! grep -q "history" "$W/srv/calls.log" && ! grep -q "Your earlier conversations" "$STUBLOG.p"' "JARVIS_HISTORY=0: off"
ok '! sed -n "/^build_session() {/,/^}/p" "$H" | grep -q history_of && grep -q "history_of" "$H"' "the brand guide build session never asks for history"
rm -f "$W/srv/peak.json" "$W/srv/posts.json" "$W/srv/inst.json" "$W/srv/staff.json" "$W/srv/desk.json"

echo "--- 11. beat"
echo 1 > "$W/jarvis/state/ready"; ( JARVIS_MODE=shadow bash -c ". <(sed -n '1,/^# ---- test modes/p' '$H'); beat_loop \$\$" & BP=$!; sleep 3; kill $BP 2>/dev/null ) > /dev/null 2>&1
ok 'grep -qE "^[0-9]{10} shadow 1$" "$W/srv/beat.txt"' "beat written as '<time> <mode> <ready>'"

echo "--- 12. VM mode (22 Nov, VM-MAIN-WORKSPACE.md): the VM's history is the only one; the write turn is always here"
export JARVIS_SG="bash $W/stub-srv.sh trav" JARVIS_DESK_KEYFILE="$W/no-key"   # any alert from here goes to the stand-in, never the live server
rm -f "$W/jarvis/state/stuck"; rm -rf "$W/jarvis/outbox/changes/"* "$W/jarvis/outbox/review"; bash "$H" --sync-workspace > /dev/null 2>&1
staff; laptop_on; : > "$STUBLOG"; B0=$(git -C "$W/bare.git" rev-parse main)
JARVIS_WRITE=vm STUB=edit run live "L=1"
ok 'grep -q "WRITE=yes" "$STUBLOG"' "VM mode: write turn held although the laptop is on"
ok 'git -C "$W/bare.git" log --format=%s "$B0..main" | grep -q "stub: a code fix"' "VM mode: the session's commit is in the one history (pushed by the watcher)"
ok 'git -C "$W/bare.git" log --format=%s "$B0..main" | grep -q "notes from $STAFF"' "VM mode: the learned note it left was committed for it"
ok 'git -C "$W/bare.git" show main:traverse/ops/jarvis-learned-office.md | grep -q "stub learned line"' "VM mode: the note is in the history"
ok '[ -z "$(ls "$W/jarvis/outbox/changes" 2>/dev/null)" ]' "VM mode: no bundle for a laptop"
ok '[ -f "$W/mem/new-note.md" ] && [ ! -d "$W/jarvis/outbox/review" ]' "VM mode: memory written in place; nothing left for review"
ok '[ "$(git -C "$W/ws" rev-parse HEAD)" = "$(git -C "$W/bare.git" rev-parse main)" ]' "VM mode: the copy is level with the one history"
# ~/main pushed first (another file): the session's commit is rebased on top, both kept
T3=$(mktemp -d); git clone -q "$W/bare.git" "$T3/m"; git -C "$T3/m" config user.name M; git -C "$T3/m" config user.email m@m
echo "main side" >> "$T3/m/README.md"; git -C "$T3/m" commit -qam "main: readme"; git -C "$T3/m" push -q origin HEAD:main
staff; : > "$STUBLOG"; JARVIS_WRITE=vm STUB=edit run live "L=1"
ok '[ "$(git -C "$W/bare.git" log -3 --format=%s main | grep -c "main: readme\|stub: a code fix")" = 2 ]' "VM mode: a newer ~/main commit and the session's commit both in the history (rebased, pushed)"
# code left uncommitted: kept for review, not in the history, the copy put back clean
staff; ( cd "$W/ws" && : ); cat > "$W/stub-claude2.sh" <<'EOF'
#!/bin/bash
cat > /dev/null; case " $* " in *" --tools Read,Grep,Glob "*) printf 'HANDOFF\nOn it.\n'; exit 0;; esac
echo "// left uncommitted" >> traverse/ops/deploy-app.sh; printf 'Done.' | bash traverse/ops/help-reply.sh "$(ls "$JARVIS_TICKET_DIR" | head -1 | sed 's/.json//')" answered > /dev/null 2>&1
EOF
chmod +x "$W/stub-claude2.sh"; rm -f "$W/jarvis/state/cur/"*.json
JARVIS_CLAUDE="$W/stub-claude2.sh" JARVIS_WRITE=vm run live "L=1"
ok 'ls "$W/jarvis/outbox/review/"*"-$STAFF/repo/traverse/ops/deploy-app.sh.cloud" > /dev/null 2>&1' "VM mode: uncommitted code kept for review"
ok '[ -z "$(git -C "$W/ws" status --porcelain -uno)" ] && ! git -C "$W/bare.git" show main:traverse/ops/deploy-app.sh | grep -q "left uncommitted"' "VM mode: not in the history; the copy is clean"
# a clash with ~/main: kept as stuck-*, writes stop
staff; : > "$STUBLOG"; JARVIS_WRITE=vm STUB=edit STUB_DURING="git -C '$T3/m' pull -q; echo '# rewritten on ~/main' > '$T3/m/traverse/ops/cloud-guard.sh'; git -C '$T3/m' commit -qam 'main: clash'; git -C '$T3/m' push -q origin HEAD:main" run live "L=1"
ok '[ -f "$W/jarvis/state/stuck" ] && git -C "$W/ws" branch --list "stuck-*" | grep -q stuck' "VM mode: a clash is kept as a stuck-* branch and writes stop"
ok 'git -C "$W/bare.git" log -1 --format=%s main | grep -q "main: clash"' "VM mode: the history keeps ~/main's change (nothing forced)"
staff; : > "$STUBLOG"; JARVIS_WRITE=vm STUB=reply run live "L=1"
ok 'grep -q "WRITE=no" "$STUBLOG"' "VM mode: no write turn while stuck"
rm -f "$W/jarvis/state/stuck"
# vm-main-sync.sh: ~/main brought level (fast-forward), its own commit pushed, a clean two-sided merge, a clash left alone
SYNC="$(dirname "$SRC")/vm-main-sync.sh"
if [ -f "$SYNC" ]; then
  git -C "$T3/m" config jarvis.role main; git -C "$T3/m" checkout -q -B main origin/main 2>/dev/null; git -C "$T3/m" branch -q --set-upstream-to=origin/main main
  T4=$(mktemp -d); git clone -q "$W/bare.git" "$T4/w"; git -C "$T4/w" config user.name W; git -C "$T4/w" config user.email w@w
  echo "watcher side" >> "$T4/w/TASKS.md"; git -C "$T4/w" commit -qam "watcher: tasks"; git -C "$T4/w" push -q origin HEAD:main
  JARVIS_MAIN="$T3/m" bash "$SYNC" > /dev/null 2>&1
  ok '[ "$(git -C "$T3/m" rev-parse HEAD)" = "$(git -C "$W/bare.git" rev-parse main)" ]' "main-sync: ~/main fast-forwarded to the history"
  echo "x" >> "$T3/m/CHANGELOG.md"; git -C "$T3/m" -c core.hooksPath=/dev/null commit -qam "main: own"; JARVIS_MAIN="$T3/m" bash "$SYNC" > /dev/null 2>&1
  ok 'git -C "$W/bare.git" log -1 --format=%s main | grep -q "main: own"' "main-sync: ~/main's own commit pushed"
  git -C "$T4/w" pull -q; echo "w2" >> "$T4/w/TASKS.md"; git -C "$T4/w" commit -qam "watcher: two"; git -C "$T4/w" push -q origin HEAD:main
  echo "y" >> "$T3/m/CHANGELOG.md"; echo "dirty" >> "$T3/m/README.md"; git -C "$T3/m" -c core.hooksPath=/dev/null commit -qm "main: three" CHANGELOG.md; JARVIS_MAIN="$T3/m" bash "$SYNC" > /dev/null 2>&1
  ok 'git -C "$W/bare.git" log -1 --format=%s main | grep -q "Merge the cloud" && git -C "$T3/m" diff --name-only | grep -qx README.md' "main-sync: both sides merged cleanly and pushed; the uncommitted edit untouched"
  git -C "$T3/m" checkout -q -- README.md
  git -C "$T4/w" pull -q; echo "w3" >> "$T4/w/CHANGELOG.md"; git -C "$T4/w" commit -qam "watcher: clash"; git -C "$T4/w" push -q origin HEAD:main
  echo "m3" >> "$T3/m/CHANGELOG.md"; git -C "$T3/m" -c core.hooksPath=/dev/null commit -qam "main: clash"; HM=$(git -C "$T3/m" rev-parse HEAD); JARVIS_MAIN="$T3/m" bash "$SYNC" > /dev/null 2>&1
  ok '[ "$(git -C "$T3/m" rev-parse HEAD)" = "$HM" ] && grep -q "STOPPED: ~/main and the watcher changed the same lines" "$W/jarvis/state/main-sync.log"' "main-sync: a clash is left alone (nothing merged, nothing lost)"
  git -C "$T3/m" config jarvis.role standby; HS=$(git -C "$T3/m" rev-parse HEAD); JARVIS_MAIN="$T3/m" bash "$SYNC" > /dev/null 2>&1
  ok '[ "$(git -C "$T3/m" rev-parse HEAD)" = "$HS" ]' "main-sync: does nothing on the standby copy"
  rm -rf "$T4"
else echo "(vm-main-sync.sh not beside the watcher: its tests skipped)"; fi
rm -rf "$T3"

echo "$pass passed, $fail failed"; [ "$fail" = 0 ]
