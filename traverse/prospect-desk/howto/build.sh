#!/bin/bash
# The Prospect Desk "How to use" guides (12 Dec 2026). bash traverse/prospect-desk/howto/build.sh [--no-shots]
# Pictures from a throwaway desk with an invented seed (howto/shots.mjs), PDFs with shared/howto/kit.mjs.
set -e
H="$(cd "$(dirname "$0")" && pwd)"; cd "$H"
[ "${1:-}" = --no-shots ] || node shots.mjs
node --input-type=module -e '
const k = await import(process.argv[1]); const B = { mark: "traverse", name: "Traverse", color: "#13294b", accent: "#d6400c" };
await k.buildGuide({ md: "prospect-desk-how-to.md", out: "prospect-desk-how-to.pdf", kicker: "Traverse · Prospect desk", forWho: "For Matthew and outreach callers", brand: B });
await k.buildGuide({ md: "prospect-desk-admin-how-to.md", out: "prospect-desk-admin-how-to.pdf", kicker: "Traverse · Prospect desk", forWho: "For Matthew", brand: B });
' "$H/../../../shared/howto/kit.mjs"
