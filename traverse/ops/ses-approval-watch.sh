#!/usr/bin/env bash
# Hourly (cron on the VM, 3 Dec 2026): has AWS decided the SES production access request? When it has (granted or denied), sends Matthew
# a J.A.R.V.I.S. reminder (phone alert) once, writes ~/.cache/ses-approval-done, and the cron line can be removed. Never prints a key.
set -u
DONE="$HOME/.cache/ses-approval-done"; [ -f "$DONE" ] && exit 0
cd "$HOME/main" || exit 0
read -r PROD STATUS < <(bash traverse/ops/aws.sh sesv2 get-account --query '[ProductionAccessEnabled,Details.ReviewDetails.Status]' --output text 2>/dev/null) || exit 0
case "$PROD/$STATUS" in
  True/*) MSG="AWS approved Traverse's email sending (out of the test sandbox). Ask Claude for the next steps: From and reply-to addresses, then your switch." ;;
  # 3 Dec: "DENIED" here was really AWS asking for more information (case 179632676000463); he was told. Only an approval alerts now.
  *) exit 0 ;;
esac
mkdir -p "$(dirname "$DONE")"
TXT="$MSG" bash "$HOME/jarvis/bin/sg.sh" trav 'php -r '"'"'$d=getenv("HOME")."/www/traverseplatforms.com/assistant-private"; if (is_file($d."/vendor/autoload.php")) require $d."/vendor/autoload.php"; foreach (["store","auth","google","mail","claude","sorter","jarvis","desk","meet","brief","money","paystub"] as $f) require $d."/lib/".$f.".php"; $t=stream_get_contents(STDIN); $tz=new DateTimeZone("America/Denver"); $n=new DateTime("now",$tz); $n->modify("+2 minutes"); $r=jvRemAdd(trim($t),$n->format("Y-m-d"),$n->format("H:i"),null,"claude"); echo $r["ok"]?"reminder ok\n":"reminder failed\n";'"'" <<<"$MSG" && date -u +%FT%TZ > "$DONE"
