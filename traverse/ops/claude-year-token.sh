#!/usr/bin/env bash
# claude-year-token.sh: keeps the cloud J.A.R.V.I.S. signed in to Claude (15 Dec 2026, Matthew: "fix whatever needs to be fixed with jarvis
# sign in so that he doesnt stop responding").
#
# Why: the watcher used the normal Claude sign-in (~/.claude/.credentials.json). Its refresh runs out on a FIXED date (the 22 Nov sign-in
# ends 20 Dec 2026, 2:01 am MT); hourly refreshes do not move it. When it ends, every cloud answer stops.
# Fix: a one-year sign-in from `claude setup-token`, kept at ~/.ssh/claude-oauth-token (0600, never printed, never in git). The watcher
# (help-watch-cloud.sh) loads it into CLAUDE_CODE_OAUTH_TOKEN when the file is there; without it, it falls back to the normal sign-in.
#
#   bash claude-year-token.sh          Matthew runs this ONCE in the VS Code terminal on the cloud computer: it opens Claude's sign-in
#                                      (a link to open, then a code to paste back), saves the token, tests it, restarts the watcher.
#   bash claude-year-token.sh check    daily (claude-signin-check.timer): which sign-in the watcher uses and how long it has left; when
#                                      under 5 days, a "needs you" alert to Matthew's J.A.R.V.I.S. app (once a day).
#   bash claude-year-token.sh status   the same, printed only (no alert)
set -uo pipefail
TOK="$HOME/.ssh/claude-oauth-token"
META="$HOME/.ssh/claude-oauth-token.made"        # the day the token was made (a year token runs 365 days)
CRED="$HOME/.claude/.credentials.json"
STATUS_SH="$HOME/main/assistant/jarvis/tools/jarvis-status.sh"
STATE="$HOME/jarvis/state/claude-signin-alert.txt"
umask 077

days_left() {   # prints "<days> <what>"
  if [ -s "$TOK" ]; then
    local made; made=$(cat "$META" 2>/dev/null || echo 0)
    echo "$(( (made + 365*86400 - $(date +%s)) / 86400 )) year-token"
  else
    python3 -c "
import json,time
v=json.load(open('$CRED'))['claudeAiOauth']; e=v.get('refreshTokenExpiresAt') or v.get('expiresAt')
print(int((e/1000-time.time())//86400), 'normal-sign-in')" 2>/dev/null || echo "-1 none"
  fi
}

case "${1:-}" in
  status|check)
    read -r d what < <(days_left)
    echo "J.A.R.V.I.S. Claude sign-in: $what, $d days left"
    if [ "${1}" = check ] && [ "$d" -lt 5 ]; then
      today=$(date +%F); [ "$(cat "$STATE" 2>/dev/null)" = "$today" ] && exit 0
      echo "$today" > "$STATE"
      bash "$STATUS_SH" needs "J.A.R.V.I.S.'s Claude sign-in on the cloud computer ends in $d days. In the VS Code terminal there, run: bash ~/main/traverse/ops/claude-year-token.sh (open the link, sign in, paste the code back)." >/dev/null 2>&1
    fi
    exit 0 ;;
  "") ;;
  *) echo "usage: claude-year-token.sh [check|status]"; exit 2 ;;
esac

# ---- make the year token (interactive, Matthew) ----
[ -t 0 ] || { echo "Run this in a terminal: it needs you to sign in."; exit 1; }
CAP=$(mktemp "$HOME/.ssh/.claude-setup-XXXXXX")
trap 'shred -u "$CAP" 2>/dev/null || rm -f "$CAP"' EXIT
echo "Claude's sign-in opens next. Open the link it shows, sign in as you normally do, then paste the code back here."
echo
script -q -f -c "claude setup-token" "$CAP"
# the token as setup-token printed it (colour codes and line wraps removed)
t=$(python3 - "$CAP" <<'EOF'
import re,sys
s=open(sys.argv[1],errors='ignore').read()
s=re.sub(r'\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07|\r','',s)
m=re.findall(r'sk-ant-oat[0-9]{2}-[A-Za-z0-9_\-\n]{40,}',s)
print(re.sub(r'\s','',m[-1]).rstrip('-') if m else '')
EOF
)
try() { local out; out=$(cd "$(mktemp -d)" && CLAUDE_CODE_OAUTH_TOKEN="$1" timeout 120 claude -p "Reply with the single word OK" --max-turns 1 2>&1); [[ "$out" == *OK* ]]; }
if [ -z "$t" ] || ! try "$t"; then
  echo
  echo "I couldn't read the token off the screen. Copy the long line that starts with sk-ant-oat from above and paste it here (it stays hidden):"
  read -rs t; echo
  t=$(printf '%s' "$t" | tr -d '[:space:]')
  try "$t" || { echo "That token didn't work, so nothing was saved. Run this again."; exit 1; }
fi
printf '%s' "$t" > "$TOK"; chmod 600 "$TOK"; date +%s > "$META"; chmod 600 "$META"
systemctl --user restart jarvis-cloud.service && echo "Saved and tested. J.A.R.V.I.S. restarted on the one-year sign-in (good until $(date -d '+365 days' '+%-d %b %Y'))."
echo "You can clear the screen now (the token was shown above): type clear."
