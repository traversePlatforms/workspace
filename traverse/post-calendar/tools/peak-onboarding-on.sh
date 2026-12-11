#!/bin/bash
# Turn on Cammie's brand guide interview in Peak's Posts (built 11 Dec 2026, kept HIDDEN until Matthew says go).
#   bash traverse/post-calendar/tools/peak-onboarding-on.sh status          what is on now (changes nothing)
#   bash traverse/post-calendar/tools/peak-onboarding-on.sh on --matthew-said-go
#   bash traverse/post-calendar/tools/peak-onboarding-on.sh off             the interview hidden again (posts and answers stay as they are)
# "on", in order, stopping at the first thing that fails:
#   1. backs up Peak's whole calendar data and pictures to ~/upload-backups/posts-peak.before-onboarding-on-<stamp>.tgz (on the server)
#   2. clears Peak's demo posts (the 25 Dec Christmas card test included) to Removed, every one but those Cammie made herself; the posts first
#      to ~/upload-backups/posts-peak-demo-cleared-<stamp>.json (php runner.php restoreposts <that file> brings them back)
#   3. roll forward off for Peak (it was keeping the demo's dates moving)
#   4. practice approvals on: Facebook and Instagram STAY on hold for Peak (nothing is sent anywhere), but Cammie can approve her own posts
#   5. makes sure Cammie's Posts level on the Peak home screen is "full" (approver of Peak's posts only; nobody else is changed)
#   6. the interview's switch on for "Cammie": the next time she opens Posts, J.A.R.V.I.S. greets her
# Nothing is published, scheduled out, emailed or connected by any of it.
set -euo pipefail
SG=(bash "$HOME/jarvis/bin/sg.sh" trav); SITE='$HOME/www/traverseplatforms.com'; R="PC_INSTANCE=peak php $SITE/post-calendar-tools/runner.php"
WHO="${PEAK_ONBOARD_FOR:-Cammie}"; STAMP=$(date +%Y%m%d-%H%M%S)
srv() { "${SG[@]}" "$1" < /dev/null; }
case "${1:-status}" in
  status) srv "$R onboarding peak status; $R show peak | head -40; php -r '\$a=json_decode(file_get_contents(getenv(\"HOME\").\"/www/traverseplatforms.com/peak-desk-data/accounts.json\"),true); foreach(\$a[\"codes\"] as \$x) if(strcasecmp(\$x[\"name\"],\"$WHO\")===0) echo \"$WHO apps: \",implode(\",\",(array)(\$x[\"apps\"]??[])),\"\\n\";'";;
  off) srv "$R onboarding peak off";;
  on)
    [ "${2:-}" = "--matthew-said-go" ] || { echo "Only on Matthew's go: add --matthew-said-go"; exit 1; }
    echo "1. backup"; srv "cd $SITE && mkdir -p \$HOME/upload-backups && tar czf \$HOME/upload-backups/posts-peak.before-onboarding-on-$STAMP.tgz post-calendar-peak-data public_html/posts-9f88b1/media && echo \$HOME/upload-backups/posts-peak.before-onboarding-on-$STAMP.tgz"
    echo "2. clear the demo posts"; srv "$R clearposts peak --backup \$HOME/upload-backups/posts-peak-demo-cleared-$STAMP.json --keep-by '$WHO' --go"
    echo "3. roll forward off"; srv "$R roll peak off"
    echo "4. practice approvals"; srv "$R practice peak on"
    echo "5. $WHO's Posts level"
    APPS=$(srv "php -r '\$a=json_decode(file_get_contents(getenv(\"HOME\").\"/www/traverseplatforms.com/peak-desk-data/accounts.json\"),true); \$n=0; foreach(\$a[\"codes\"] as \$x) if(strcasecmp(\$x[\"name\"],\"$WHO\")===0){\$n++; echo implode(\",\",(array)(\$x[\"apps\"]??[]));} if(\$n!==1) exit(4);'") || { echo "not exactly one Peak account named $WHO: stopped before the switch"; exit 1; }
    if printf '%s' "$APPS" | tr ',' '\n' | grep -qx 'posts:full'; then echo "   already posts:full ($APPS)"
    else NEW=$(printf '%s' "$APPS" | tr ',' '\n' | grep -v '^posts' | grep -v '^$' | paste -sd, -); NEW="${NEW:+$NEW,}posts:full"
      srv "cd $SITE/public_html/peak-desk-28d38d/api && php desk.php setapps '$WHO' '$NEW'"; fi
    echo "6. the switch"; srv "$R onboarding peak on '$WHO'"
    echo "done: the interview opens for $WHO the next time she opens Posts";;
  *) echo "use: status | on --matthew-said-go | off"; exit 2;;
esac
