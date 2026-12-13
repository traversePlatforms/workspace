#!/bin/bash
# The Emails how-tos: take the pictures (made-up data on a throwaway local copy), then build the PDFs.
#   bash assistant/outbox/howto/build.sh [--no-shots]      Peak's (shots.mjs), Sixfold's and Surge's (shots-co.mjs, 13 Dec 2026)
# Each goes up as <that app's data folder>/how-to-use.pdf (outbox-data/, outbox-sixfold-data/, outbox-surge-data/), served by howto.php.
set -e; H="$(cd "$(dirname "$0")" && pwd)"
if [ "${1:-}" != --no-shots ]; then node "$H/shots.mjs"; node "$H/shots-co.mjs" sixfold; node "$H/shots-co.mjs" surge; fi
node "$H/build.mjs"
