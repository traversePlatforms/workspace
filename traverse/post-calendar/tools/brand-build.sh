#!/bin/bash
# The brand guide build (2026-12-11): J.A.R.V.I.S. makes a calendar's DRAFT posts from the brand guide interview's answers.
#   bash traverse/post-calendar/tools/brand-build.sh <ticket id> <work folder>
# Run by the cloud watcher (help-watch-cloud.sh build_session) for a post calendar conversation marked "build" (the one the interview's Finish
# opens), and by test/onboard-test.mjs --e2e against a throwaway site. Writes the session's one tool (jv-build.sh) into the work folder, then
# runs a restricted Claude session (no settings, no MCP, only that tool) with traverse/ops/jarvis-posts-build-prompt.md. Prints the session's
# output (first line STATUS: answered|matthew, then the note for their chat).
# Env: JV_RUN   how to run one command on the server (default: bash ~/jarvis/bin/sg.sh trav); tests: bash -c
#      JVT      jv.php on the server (default: $HOME/www/traverseplatforms.com/jv-tools/jv.php, expanded there)
#      CLAUDE, BUILD_MODEL (sonnet), BUILD_MAX (seconds, 4800: under the chat's 90-minute "working" limit)
set -u
ID="${1:-}"; W="${2:-}"
[[ "$ID" =~ ^h[0-9]{14}[0-9a-f]{4}$ ]] && [ -n "$W" ] || { echo "usage: brand-build.sh <ticket id> <work folder>" >&2; exit 2; }
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../../.." && pwd)"
PROMPT="$REPO/traverse/ops/jarvis-posts-build-prompt.md"; CARD="$HERE/peak-card/card.mjs"
[ -f "$PROMPT" ] && [ -f "$CARD" ] || { echo "brand-build.sh: missing $PROMPT or $CARD" >&2; exit 2; }
RUN="${JV_RUN:-bash $HOME/jarvis/bin/sg.sh trav}"; [ -n "${JVT:-}" ] || JVT='\$HOME/www/traverseplatforms.com/jv-tools/jv.php'   # expanded on the server
CLAUDE="${CLAUDE:-$HOME/.local/bin/claude}"
mkdir -p "$W"
cat > "$W/jv-build.sh" <<EOF
#!/bin/bash
# J.A.R.V.I.S.'s one tool for the brand guide build, conversation $ID (made by brand-build.sh). jv.php posts build, as the person who wrote.
set -u
cd "\$(dirname "\$0")"
srv() { $RUN "php $JVT posts build $ID \$*"; }
for a in "\$@"; do [[ "\$a" =~ ^[A-Za-z0-9._:-]{0,60}\$ ]] || { echo "bad argument: \$a"; exit 2; }; done
case "\${1:-}" in
  plan|uploads) srv "\$1" < /dev/null;;
  drive) shift; srv drive "\$@" < /dev/null;;
  look-upload) [[ "\${2:-}" =~ ^u[0-9a-f]{16}\$ ]] || { echo "look-upload <u + 16 hex>"; exit 2; }
     srv upload "\$2" < /dev/null | tr -d '\n' | base64 -d > "up-\$2.jpg" 2>/dev/null && [ -s "up-\$2.jpg" ] && echo "saved up-\$2.jpg" || { rm -f "up-\$2.jpg"; echo "REFUSED: could not fetch that photo"; exit 3; };;
  look-drive) [[ "\${2:-}" =~ ^[0-9a-f]{16}\$ ]] || { echo "look-drive <16 hex>"; exit 2; }
     srv drivephoto "\$2" < /dev/null | tr -d '\n' | base64 -d > "drive-\$2.jpg" 2>/dev/null && [ -s "drive-\$2.jpg" ] && echo "saved drive-\$2.jpg" || { rm -f "drive-\$2.jpg"; echo "REFUSED: could not fetch that photo"; exit 3; };;
  card) [[ "\${2:-}" =~ \.json\$ ]] && [ -f "\$2" ] && [[ "\${3:-}" =~ ^card-[A-Za-z0-9_-]+\.jpg\$ ]] || { echo "card <spec.json> <card-N.jpg>"; exit 2; }
     node "$CARD" "\$2" "\$3";;
  create) [[ "\${2:-}" =~ ^[0-9]{1,3}\$ ]] && [[ "\${3:-}" =~ \.json\$ ]] && [ -f "\$3" ] || { echo "create <n> <post-N.json>"; exit 2; }
     jq -e . "\$3" > /dev/null 2>&1 || { echo "REFUSED: \$3 is not JSON"; exit 3; }
     B="\$3"; S=\$(jq -r '.image.src // ""' "\$3")
     if [ "\$S" = card ]; then F=\$(jq -r '.image.file // ""' "\$3"); [[ "\$F" =~ ^card-[A-Za-z0-9_-]+\.(jpg|png)\$ ]] && [ -f "\$F" ] || { echo "REFUSED: image.file must be a card you drew here"; exit 3; }
       base64 -w0 "\$F" > .b64 && jq --rawfile b .b64 '.image = {src: "card", b64: \$b}' "\$3" > .send.json && B=.send.json; fi
     srv create "\$2" < "\$B"; RC=\$?; rm -f .b64 .send.json; [ "\$RC" = 0 ] && touch changed; exit \$RC;;
  *) echo "use: plan | uploads | look-upload <u...> | drive <words> | look-drive <id> | card <spec.json> <card-N.jpg> | create <n> <post-N.json>"; exit 2;;
esac
EOF
chmod 700 "$W/jv-build.sh"
PR="Build the calendar now for conversation $ID: start with bash jv-build.sh plan, then make every slot's draft as your instructions say, then write the note."
cd "$W" && printf '%s' "$PR" | timeout "${BUILD_MAX:-4800}" "$CLAUDE" -p --restricted --tools "Read,Write,Bash" \
  --allowedTools "Bash(bash jv-build.sh *)" "Bash(bash ./jv-build.sh *)" "Edit(./*.json)" \
  --strict-mcp-config --setting-sources project --permission-mode dontAsk --model "${BUILD_MODEL:-sonnet}" --system-prompt-file "$PROMPT" --output-format text
