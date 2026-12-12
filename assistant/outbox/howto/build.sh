#!/bin/bash
# Peak's Emails how-to: take the pictures (made-up data on a throwaway local copy), then build the PDF.
#   bash assistant/outbox/howto/build.sh [--no-shots]
set -e; H="$(cd "$(dirname "$0")" && pwd)"
[ "${1:-}" = --no-shots ] || node "$H/shots.mjs"
node "$H/build.mjs"
