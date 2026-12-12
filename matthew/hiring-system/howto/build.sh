#!/bin/bash
# The Hiring desk "How to use" guide (12 Dec 2026). bash matthew/hiring-system/howto/build.sh [--no-shots]
# Pictures from a throwaway desk with invented applicants (howto/shots.mjs); PDF with shared/howto/kit.mjs. Deploy: tools/deploy-hiring.sh.
set -e
H="$(cd "$(dirname "$0")" && pwd)"; cd "$H"
[ "${1:-}" = --no-shots ] || node shots.mjs
node --input-type=module -e '
const k = await import(process.argv[1]);
await k.buildGuide({ md: "hiring-desk-how-to.md", out: "hiring-desk-how-to.pdf", kicker: "Traverse · Hiring desk", forWho: "For Surge’s hiring team", brand: { mark: "traverse", name: "Traverse", color: "#13294b", accent: "#d6400c" } });
' "$H/../../../shared/howto/kit.mjs"
# hire.php action=howto gives out the copy in the data folder: upload it there (0600)
[ "${UPLOAD:-}" = 1 ] && bash "$HOME/jarvis/bin/sg.sh" trav 'cd ~/www/traverseplatforms.com/hiring-data && mkdir -p howto && chmod 700 howto && cat > howto/hiring-desk-how-to.pdf && chmod 600 howto/hiring-desk-how-to.pdf && md5sum howto/hiring-desk-how-to.pdf' < hiring-desk-how-to.pdf || true
