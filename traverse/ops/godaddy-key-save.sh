#!/usr/bin/env bash
# Saves GoDaddy API access for Peak's account (peakpickleball.us) into ~/.ssh/godaddy-peak.json, readable only by this user. Either a
# Personal Access Token (new portal, one value) or a Classic API key + secret. Matthew runs it in the VM terminal and pastes when asked;
# nothing is echoed or printed. Usage: bash traverse/ops/godaddy-key-save.sh
set -euo pipefail
umask 077
read -r -s -p "Paste the GoDaddy token (or Classic API Key), hidden as you paste: " TOKEN; echo
read -r -s -p "Classic API Secret, or just press Enter if you used a Personal Access Token: " SECRET; echo
TOKEN="$(printf '%s' "$TOKEN" | tr -d '[:space:]')"; SECRET="$(printf '%s' "$SECRET" | tr -d '[:space:]')"
[[ ${#TOKEN} -ge 20 && "$TOKEN" != *'"'* && "$SECRET" != *'"'* ]] || { echo "That doesn't look like a GoDaddy token. Nothing saved."; exit 1; }
F="$HOME/.ssh/godaddy-peak.json"
if [[ -n "$SECRET" ]]; then printf '{"type":"classic","key":"%s","secret":"%s"}\n' "$TOKEN" "$SECRET" > "$F"
else printf '{"type":"pat","token":"%s"}\n' "$TOKEN" > "$F"; fi
chmod 600 "$F"
echo "Saved to $F (only you can read it). Tell Claude it's in."
