#!/bin/bash
# The Posts how-to: take the pictures (made-up posts on a throwaway local copy), then build the PDF. deploy.sh sends it as how-to-use.pdf.
#   bash traverse/post-calendar/howto/build.sh [--no-shots]
set -e; H="$(cd "$(dirname "$0")" && pwd)"
[ "${1:-}" = --no-shots ] || node "$H/shots.mjs"
node "$H/build.mjs"
