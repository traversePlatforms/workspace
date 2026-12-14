#!/bin/bash
# Peak posts go live once Cammie finishes her brand guide interview (12 Dec 2026, Matthew: "You can lift the posts once cammie does her
# interview. And allow for her to approve and start scheduling and making post. And when she approves post allow them to go as schedule.").
# Runs on the cloud computer every 15 minutes (systemd user timer peak-golive-watch.timer). Each run asks the server whether the interview is
# finished; until it is, it changes nothing. The first run that sees "finished", in order, stopping at the first thing that fails:
#   1. backs up Peak's calendar data (~/upload-backups/posts-peak.before-golive-<stamp>.tgz on the server)
#   2. every Peak post still APPROVED from practice mode (approved while Facebook and Instagram were held, so it was never going out) goes
#      back to Draft with a note, so nothing she approved as practice publishes by surprise; she approves again for real
#   3. lifts the Facebook and Instagram hold for Peak (php runner.php unhold peak fb,ig): from then on a post Cammie approves goes out at its
#      date and time, like every other company's
#   4. marks it done on the server (post-calendar-peak-data/golive-done.json) and tells Matthew in J.A.R.V.I.S.
# 14 Dec 2026, the brand redraft (Matthew: "when cammie finishes her interview the post calendar should populate customize to her answers and
# brand vision and board but so should the design studio ... all the updated version of the email html I want it to also redo those updated
# versions based on her answers"): every run also asks Peak's Emails app about the brand guide (php cli.php brand peak status, outbox
# auto/brand.php). The Design studio reads the guide by itself on every J.A.R.V.I.S. design, so it needs nothing here. For the emails:
#   pending (a finished guide no run has finished: the first Finish, or she changed her answers and finished again)
#      -> a copy of Peak's automations to ~/upload-backups, then the redraft starts on the server, detached (php cli.php brand peak run:
#         one J.A.R.V.I.S. answer an email, new versions waiting for her approval, nothing sends; it picks up where it stopped if cut off)
#   running -> nothing;  done and not told yet -> tells Matthew in J.A.R.V.I.S. and marks it told;  none -> nothing.
# So the timer is no longer switched off after going live: after that each run is this one brand check (one SSH call).
#   bash traverse/post-calendar/tools/peak-golive-watch.sh [--check]     --check: say what it sees, change nothing
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"
SG=(bash "$HOME/jarvis/bin/sg.sh" trav); SITE='$HOME/www/traverseplatforms.com'; R="PC_INSTANCE=peak php $SITE/post-calendar-tools/runner.php"
OA="php $SITE/public_html/outbox-092b0f/auto/cli.php"
srv() { "${SG[@]}" "$1" < /dev/null; }
CHECK=0; [ "${1:-}" = --check ] && CHECK=1
brand_step() {
  local B L1 STAMP2
  B=$(srv "$OA brand peak status" 2>&1) || { echo "brand: could not ask the Emails app: $(printf '%s' "$B" | head -1)"; return 0; }
  L1=$(printf '%s' "$B" | head -1)
  case "$L1" in
    "brand: pending")
      [ "$CHECK" = 1 ] && { echo "brand: pending: would start the email redraft now"; return 0; }
      STAMP2=$(date +%Y%m%d-%H%M%S)
      srv "mkdir -p \$HOME/upload-backups && cp $SITE/outbox-auto-data/ws/peak/automations.json \$HOME/upload-backups/outbox-peak-automations.before-brand-$STAMP2.json && chmod 600 \$HOME/upload-backups/outbox-peak-automations.before-brand-$STAMP2.json && (setsid nohup $OA brand peak run --by 'peak-golive-watch (Cammie finished her brand guide)' >> $SITE/outbox-auto-data/ws/peak/brand-run.log 2>&1 < /dev/null &) && echo started" \
        && echo "brand: email redraft started (backup outbox-peak-automations.before-brand-$STAMP2.json)" || echo "brand: could not start the email redraft";;
    "brand: done")
      if printf '%s' "$B" | grep -q 'Matthew told'; then echo "brand: done"; return 0; fi
      [ "$CHECK" = 1 ] && { echo "brand: done: would tell Matthew"; return 0; }
      local RUN; RUN=$(printf '%s' "$B" | sed -n '2,40p')
      bash "$REPO/assistant/jarvis/tools/jarvis-reply.sh" main answered <<EOF2 && srv "$OA brand peak notified" > /dev/null || true
Peak's member emails are redrafted to Cammie's brand guide. Each one is a new version waiting in Approvals in Peak's Emails app, side by side with the version before (kept; Restore puts it back). Automations she had approved are waiting for her approval again. Links, merge fields, pictures, facts and the footer are unchanged, and nothing sends.
$RUN
EOF2
      ;;
    *) echo "$L1";;
  esac
}
ST=$(srv "$R onboarding peak status; [ -f $SITE/post-calendar-peak-data/golive-done.json ] && echo GOLIVE-DONE || true")
if printf '%s' "$ST" | grep -q GOLIVE-DONE; then echo "already live"; brand_step; exit 0; fi
if ! printf '%s' "$ST" | grep -q 'answers: finished'; then echo "waiting: $(printf '%s' "$ST" | head -1)"; brand_step; exit 0; fi
[ "$CHECK" = 1 ] && { echo "finished: would go live now"; brand_step; exit 0; }
STAMP=$(date +%Y%m%d-%H%M%S)
echo "1. backup"; srv "cd $SITE && mkdir -p \$HOME/upload-backups && tar czf \$HOME/upload-backups/posts-peak.before-golive-$STAMP.tgz post-calendar-peak-data"
echo "2. practice approvals back to draft"
N=$(srv "cd $SITE/post-calendar-tools && PC_INSTANCE=peak php -r 'define(\"PC\",1); require \"lib.php\"; echo pcMutate(function (array &\$S) { \$n = 0; foreach (\$S[\"posts\"] as &\$p) { if ((\$p[\"client\"] ?? \"\") !== \"peak\" || (\$p[\"status\"] ?? \"\") !== \"approved\") continue; \$p[\"status\"] = \"draft\"; \$p[\"approval\"] = null; \$p[\"claimed\"] = 0; pcLog(\$p, \"server (go live)\", \"Back to draft: approved while Peak was practice only. Posts now really go out, so approve it again (Matthew 12 Dec)\"); \$n++; } unset(\$p); return \$n; });'")
echo "   $N post(s) back to draft"
echo "3. lift the hold"; srv "$R unhold peak fb,ig"
echo "4. done"; srv "cd $SITE && printf '{\"at\":%s,\"by\":\"peak-golive-watch (Matthew 12 Dec go)\",\"redrafted\":%s}' \$(date +%s) $N > post-calendar-peak-data/golive-done.json && chmod 600 post-calendar-peak-data/golive-done.json"
bash "$REPO/assistant/jarvis/tools/jarvis-reply.sh" main answered <<EOF || true
Cammie finished her brand guide interview, so Peak's posts are live, as you said. Facebook and Instagram are no longer held for Peak: a post Cammie approves now goes out at its date and time. $N post(s) she had approved in practice went back to draft so nothing goes out by surprise; she approves those again. Backup: posts-peak.before-golive-$STAMP.tgz on the server.
EOF
brand_step
