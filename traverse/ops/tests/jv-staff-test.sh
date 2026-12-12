#!/bin/bash
# The Sixfold staff tool (traverse/ops/jv-staff.php, 12 Dec 2026): J.A.R.V.I.S. acting in Sixfold 365 as the signed-in staff member only.
# A throwaway install from the source (traverse/app/api) in a fresh temp folder, throwaway codes, no server, no network:
#   bash traverse/ops/tests/jv-staff-test.sh
set -u
R="$(cd "$(dirname "$0")/../.." && pwd)"; TOOL="$R/ops/jv-staff.php"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/public_html/api" "$T/sixfold-data/rounds" "$T/sixfold-private"
cp "$R"/app/api/*.php "$T/public_html/api/"
cat > "$T/sixfold-data/rounds/company.json" <<'EOF'
{"name":"Sixfold Test","short":"Sixfold","phone":"(555) 010-0100","features":{"crew":true,"walkdesk":true,"quote":true},
 "a365":{"name":"365 Test Aeration","phone":"(555) 010-0199","base":[39.65,-104.99],"radius":45}}
EOF
echo '{"regions":[]}' > "$T/sixfold-data/rounds/index.json"
KEY=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
cat > "$T/sixfold-private/rounds-codes.php" <<EOF
<?php
return ['session_key' => '$KEY', 'session_days' => 45, 'people' => [
  '715301' => ['Matthew Sharpe', 'super'], '715302' => ['Jen McPherson', 'admin'], '715303' => ['Brad McPherson', 'crew'],
  '715304' => ['Claude Check', 'admin'], '715305' => ['Two Same', 'office'], '715306' => ['Two Same', 'crew'], '715307' => ['Tess Test', 'office'],
  '715308' => ['Other Boss', 'super'], '715309' => ['Gone Person', 'office']]];
EOF
GONE=$(php -r 'echo substr(hash_hmac("sha256", "code|715309", $argv[1]), 0, 20);' "$KEY")
echo "{\"people\":{},\"off\":{\"$GONE\":1},\"over\":{}}" > "$T/sixfold-private/rounds-accounts.json"
export JVS_ROOT="$T"
P=0; F=0; ok() { if [ "$1" = 0 ]; then echo "  PASS  $2"; P=$((P+1)); else echo "  FAIL  $2"; F=$((F+1)); fi; }
run() { php "$TOOL" "$@"; }   # body on stdin
LOG="$T/sixfold-data/rounds/jv-staff.log"; LEADST="$T/sixfold-data/leads/leadst.log"

echo "Who it acts as"
o=$(run as "Jen McPherson" me < /dev/null); rc=$?
[ $rc = 0 ] && [[ "$o" == *'"name": "Jen McPherson"'* ]] && [[ "$o" == *'"role": "admin"'* ]]; ok $? "as Jen: the app signs in as Jen McPherson, admin (exit $rc)"
for n in "Matthew Sharpe" "matthew  sharpe" "Other Boss" "Claude Check" "Tess Test" "Two Same" "Nobody Here" "Gone Person" "Jen'x;id" $'Jen\nid' ""; do
  o=$(run as "$n" me < /dev/null 2>&1); rc=$?
  [ $rc = 3 ] && [[ "$o" == REFUSED:* || "$o" == *"REFUSED"* ]] && [[ "$o" != *'"ok"'* ]]; ok $? "never as $(printf '%s' "$n" | tr '\n' '?') (exit $rc)"
done
o=$(run as "Brad McPherson" me < /dev/null); [[ "$o" == *'"name": "Brad McPherson"'* && "$o" == *'"role": "crew"'* ]]; ok $? "as Brad: crew, his own role"
[ ! -s "$T/sixfold-private/rounds-sessions.json" ] || [ "$(php -r '$a=json_decode(file_get_contents($argv[1]),true); echo count($a["s"]??[]);' "$T/sixfold-private/rounds-sessions.json")" = 0 ]; ok $? "no extra line in the signed-in list"
o=$(php "$TOOL" --inner < /dev/null 2>&1); rc=$?; [ $rc = 3 ] && [[ "$o" == *"backstop is off"* ]]; ok $? "the acting process refuses to run without the no-sending backstop"

echo "What it refuses"
for a in mailsend jobcharge jobpaylink jobpaid accountedit accountcode a365pricingset companyset smssend followupsend customersexport signin helpsend zzzz backups; do
  o=$(run as "Jen McPherson" "$a" < /dev/null); rc=$?; [ $rc = 3 ] && [[ "$o" == REFUSED:* ]]; ok $? "$a refused (${o#REFUSED: })"
done
o=$(run as "Jen McPherson" 'leads;id' < /dev/null 2>&1); [ $? = 2 ]; ok $? "a chained action is bad use"
o=$(run as "Jen McPherson" leadadd extra < /dev/null 2>&1); [ $? != 0 ] && [ ! -s "$T/sixfold-data/leads/leads.log" ]; ok $? "an extra argument does nothing"

echo "A change: preview first, then --yes"
B='{"name":"Pat Lawn","phone":"3035550111","town":"123 Main St, Englewood","need":"aeration","src":"phone"}'
o=$(echo "$B" | run as "Jen McPherson" leadadd); rc=$?
[ $rc = 0 ] && [[ "$o" == PREVIEW* && "$o" == *"Pat Lawn"* ]]; ok $? "without --yes: a preview"
n=$(run as "Jen McPherson" leads < /dev/null | php -r '$j=json_decode(stream_get_contents(STDIN),true); echo count($j["leads"]??[]);'); [ "$n" = 0 ]; ok $? "the preview changed nothing ($n leads)"
o=$(echo "$B" | run as "Jen McPherson" leadadd --yes --ticket=h20261212test); rc=$?
LID=$(printf '%s' "$o" | php -r '$j=json_decode(stream_get_contents(STDIN),true); echo $j["id"]??"";')
[ $rc = 0 ] && [ -n "$LID" ]; ok $? "with --yes the lead is added ($LID)"
by=$(run as "Jen McPherson" leads < /dev/null | php -r '$j=json_decode(stream_get_contents(STDIN),true); foreach($j["leads"] as $l) if($l["id"]===$argv[1]) echo $l["by"]??"";' "$LID")
[ "$by" = "Jen McPherson" ]; ok $? "the app records it as Jen's own ($by)"
tail -1 "$LOG" | grep -q '"as":"Jen McPherson","action":"leadadd","ticket":"h20261212test"' && tail -1 "$LOG" | grep -q '"ok":true' && tail -1 "$LOG" | grep -q '"ran":"Jen McPherson"'; ok $? "jv-staff.log: who, what, the ticket, the result"
o=$(run as "Jen McPherson" find "pat lawn" < /dev/null); [[ "$o" == *"lead $LID | Pat Lawn"* ]]; ok $? "find: her lead by name"
o=$(echo "{\"id\":\"$LID\",\"status\":\"contacted\"}" | run as "Jen McPherson" leadstatus --yes); [ $? = 0 ]; ok $? "leadstatus on her own lead, with --yes"
st=$(run as "Jen McPherson" leads < /dev/null | php -r '$j=json_decode(stream_get_contents(STDIN),true); foreach($j["leads"] as $l) if($l["id"]===$argv[1]) echo $l["status"];' "$LID"); [ "$st" = contacted ]; ok $? "and the status is contacted"
o=$(echo "{\"id\":\"$LID\",\"status\":\"contacted\",\"del\":1}" | run as "Jen McPherson" leadstatus --yes); [ $? = 3 ]; ok $? "a body with del is refused"
o=$(echo "{\"id\":\"$LID\",\"pay\":{\"s\":\"paid\"}}" | run as "Jen McPherson" qwon --yes); [ $? = 3 ]; ok $? "a body with pay is refused"
o=$(echo "$B" | sed 's/}$/,"came":"call"}/' | run as "Jen McPherson" leadadd --yes); [ $? = 3 ]; ok $? "taking over one of Matthew's leads (came) is refused"
o=$(echo '{"status":"lost"}' | run as "Jen McPherson" leadstatus --yes); [ $? = 3 ]; ok $? "a lead change with no lead named is refused"

echo "Matthew's data"
echo "{\"id\":\"$LID\",\"fromjen\":true,\"by\":\"Matthew Sharpe\",\"at\":$(date +%s)}" >> "$LEADST"
o=$(echo "{\"id\":\"$LID\",\"status\":\"lost\"}" | run as "Jen McPherson" leadstatus --yes); rc=$?
[ $rc = 3 ] && [[ "$o" == *"not in Jen McPherson's Pipeline"* ]]; ok $? "a lead moved to Matthew's pipeline: refused (${o#REFUSED: })"
o=$(run as "Jen McPherson" find "pat" < /dev/null); [[ "$o" != *"$LID"* ]]; ok $? "and find no longer shows it to her"
grep -q '"refused":"that lead is not in' "$LOG"; ok $? "the refusal is logged"
o=$(echo '{"job":"j000000000000","note":"hi"}' | run as "Jen McPherson" jobcnote --yes); [ $? = 3 ]; ok $? "a job that does not exist is refused"

echo "The app's own permissions still apply"
o=$(echo '{"name":"Crew Add","phone":"3035550199","town":"1 Elm St"}' | run as "Brad McPherson" leadadd --yes); rc=$?
[ $rc = 1 ] && [[ "$o" == *"Not allowed"* ]]; ok $? "Brad (crew) adding a lead: the app says Not allowed (exit $rc)"
o=$(run as "Jen McPherson" jobs <<< "{\"from\":\"$(date +%F)\",\"to\":\"$(date -d '+7 days' +%F)\"}"); [ $? = 0 ] && [[ "$o" == *'"jobs"'* ]]; ok $? "a read with its dates (jobs this week)"

echo; echo "jv-staff-test: $P passed, $F failed"
[ "$F" = 0 ]
