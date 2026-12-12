#!/bin/bash
# The J.A.R.V.I.S. chat "How to use" guide (12 Dec 2026). bash shared/jv-chat/howto/build.sh
# The pictures are the Peak desk guide's chat shots (matthew/peak-pickleball-sponsorship/tools/howto-shots.mjs, made-up data): copy them in
# again when the chat changes. Upload: UPLOAD=1 (public_html/jv-help-5e1c2a/, linked from the chat's ? button; nothing private in it).
set -e
H="$(cd "$(dirname "$0")" && pwd)"; cd "$H"
P="$H/../../../matthew/peak-pickleball-sponsorship/howto/shots"; [ -f "$P/10-chat.png" ] && cp "$P/10-chat.png" shots/chat.png && cp "$P/11-phone.png" shots/chat-phone.png
node --input-type=module -e '
const k = await import(process.argv[1]);
await k.buildGuide({ md: "jarvis-chat-how-to.md", out: "jarvis-chat-how-to.pdf", kicker: "Traverse · In every app", forWho: "For everyone", brand: { mark: "traverse", name: "Traverse", color: "#13294b", accent: "#d6400c" } });
' "$H/../../howto/kit.mjs"
[ "${UPLOAD:-}" = 1 ] && bash "$HOME/jarvis/bin/sg.sh" trav 'cd ~/www/traverseplatforms.com/public_html && mkdir -p jv-help-5e1c2a && cat > jv-help-5e1c2a/jarvis-chat-how-to.pdf && chmod 644 jv-help-5e1c2a/jarvis-chat-how-to.pdf && md5sum jv-help-5e1c2a/jarvis-chat-how-to.pdf' < jarvis-chat-how-to.pdf || true
