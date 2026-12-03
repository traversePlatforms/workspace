#!/usr/bin/env bash
# Saves a WordPress Application Password for Peak's website (peakpickleball.us) into ~/.ssh/peak-wp.json, readable only by this user.
# Matthew runs it in the VM terminal and pastes when asked; nothing is echoed or printed. Usage: bash traverse/ops/peak-wp-key-save.sh
set -euo pipefail
umask 077
read -r -p "WordPress username you were logged in as: " WPUSER
read -r -s -p "Application password (hidden as you paste; spaces are fine): " WPPASS; echo
WPPASS="$(printf '%s' "$WPPASS" | tr -d '[:space:]')"
[[ -n "$WPUSER" && ${#WPPASS} -eq 24 && "$WPUSER$WPPASS" != *'"'* ]] || { echo "That doesn't look like an application password (24 letters/numbers). Nothing saved."; exit 1; }
F="$HOME/.ssh/peak-wp.json"
printf '{"site":"https://peakpickleball.us","user":"%s","appPassword":"%s"}\n' "$WPUSER" "$WPPASS" > "$F"
chmod 600 "$F"
echo "Saved to $F (only you can read it). Tell Claude it's in."
