#!/usr/bin/env bash
# Saves the AWS access key for Traverse (SES sending + Route 53 DNS) into ~/.ssh/aws-ses.json, readable only by this user.
# Matthew runs it in the VM terminal and pastes the two values when asked; nothing is echoed or printed, and the key never
# goes through chat. Usage: bash traverse/ops/aws-key-save.sh
set -euo pipefail
umask 077
read -r -p "Access key ID (starts AKIA): " ID
read -r -s -p "Secret access key (hidden as you paste): " SECRET; echo
[[ "$ID" =~ ^AKIA[A-Z0-9]{16}$ ]] || { echo "That access key ID doesn't look right (should be AKIA + 16 letters/numbers). Nothing saved."; exit 1; }
[[ ${#SECRET} -eq 40 ]] || { echo "The secret should be 40 characters; got ${#SECRET}. Nothing saved."; exit 1; }
[[ "$SECRET" =~ ^[A-Za-z0-9/+=]{40}$ ]] || { echo "The secret has a character AWS never uses (only letters, numbers, / + =). Nothing saved."; exit 1; }   # 4 Dec review: it goes into JSON and a shell
F="$HOME/.ssh/aws-ses.json"
printf '{"accessKeyId":"%s","secretAccessKey":"%s","region":"us-east-2"}\n' "$ID" "$SECRET" > "$F"
chmod 600 "$F"
echo "Saved to $F (only you can read it). Tell Claude it's in."
