#!/bin/bash
# The Peak "How to use" guides (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures").
#   bash matthew/peak-pickleball-sponsorship/howto/build.sh [--no-shots]
# Takes the pictures from a seeded desk with made-up companies and sellers (tools/howto-shots.mjs; nothing real on screen), then prints
# peak-desk-how-to.pdf (sellers), peak-admin-how-to.pdf (admins: More and Peak numbers) and, since 13 Dec 2026, one guide per app:
# peak-qr-how-to.pdf, peak-reviews-how-to.pdf, peak-design-how-to.pdf, with shared/howto/kit.mjs. Deploy with tools/deploy-desk.sh.
set -e
H="$(cd "$(dirname "$0")" && pwd)"; cd "$H/.."
[ "${1:-}" = --no-shots ] || node tools/howto-shots.mjs
node -e '
const k = await import(process.argv[1]); const B = { name: "Peak Pickleball", color: "#1F3D67", accent: "#23C5E2", logo: "app/peak-logo.png", logoWhite: true };
await k.buildGuide({ md: "howto/peak-desk-how-to.md", out: "howto/peak-desk-how-to.pdf", title: "How to use the Peak Sponsor Desk", kicker: "Peak Pickleball · Sponsor desk", forWho: "For sellers", brand: B, tocDepth: 3 });
await k.buildGuide({ md: "howto/peak-admin-how-to.md", out: "howto/peak-admin-how-to.pdf", kicker: "Peak Pickleball · Admin tools", forWho: "For Peak admins", brand: B });
await k.buildGuide({ md: "howto/peak-qr-how-to.md", out: "howto/peak-qr-how-to.pdf", kicker: "Peak Pickleball · QR codes", forWho: "For the people who make QR codes", brand: B });
await k.buildGuide({ md: "howto/peak-reviews-how-to.md", out: "howto/peak-reviews-how-to.pdf", kicker: "Peak Pickleball · Review replies", forWho: "For the people who answer reviews", brand: B });
await k.buildGuide({ md: "howto/peak-design-how-to.md", out: "howto/peak-design-how-to.pdf", kicker: "Peak Pickleball · Design studio", forWho: "For the people who make designs", brand: B });
' --input-type=module "$(cd "$H/../../.." && pwd)/shared/howto/kit.mjs"
