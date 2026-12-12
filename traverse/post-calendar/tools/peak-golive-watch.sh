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
#   4. marks it done on the server (post-calendar-peak-data/golive-done.json), tells Matthew in J.A.R.V.I.S., and switches this timer off
#   bash traverse/post-calendar/tools/peak-golive-watch.sh [--check]     --check: say what it sees, change nothing
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../../.." && pwd)"
SG=(bash "$HOME/jarvis/bin/sg.sh" trav); SITE='$HOME/www/traverseplatforms.com'; R="PC_INSTANCE=peak php $SITE/post-calendar-tools/runner.php"
srv() { "${SG[@]}" "$1" < /dev/null; }
ST=$(srv "$R onboarding peak status; [ -f $SITE/post-calendar-peak-data/golive-done.json ] && echo GOLIVE-DONE || true")
if printf '%s' "$ST" | grep -q GOLIVE-DONE; then echo "already live"; systemctl --user disable --now peak-golive-watch.timer 2>/dev/null || true; exit 0; fi
if ! printf '%s' "$ST" | grep -q 'answers: finished'; then echo "waiting: $(printf '%s' "$ST" | head -1)"; exit 0; fi
[ "${1:-}" = --check ] && { echo "finished: would go live now"; exit 0; }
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
systemctl --user disable --now peak-golive-watch.timer 2>/dev/null || true
