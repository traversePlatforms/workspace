#!/bin/bash
# The Documents how-to: take the pictures (made-up documents on a throwaway local gate), then build the PDF.
#   bash assistant/docs/howto/build.sh [--no-shots]
set -e; H="$(cd "$(dirname "$0")" && pwd)"
[ "${1:-}" = --no-shots ] || node "$H/shots.mjs"
node "$H/build.mjs"
