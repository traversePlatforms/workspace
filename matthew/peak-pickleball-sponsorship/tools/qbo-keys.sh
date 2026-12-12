#!/bin/bash
# Put the QuickBooks app keys on the server for the Peak desk (2026-11-30, PK-15). Reads /home/yard/.ssh/intuit-qbo.json
# {client_id, client_secret, env: sandbox|production, redirect_uri} and puts them in peak-desk-data/deals/qbo-app.json on the server (0600,
# outside public_html). Prints only which fields are there and the env, never a key. --check: look at the local file only, send nothing.
# 12 Dec 2026 (bug fix 3): it MERGES (tools/qbo-keys-merge.php, run on the server): only those four fields change; "payments", the reCAPTCHA
# keys and anything else in the file are kept; the file is backed up first; it refuses when the result would leave autopay without what it
# needs. It used to replace the file whole, which wiped them and quietly closed autopay.
#   bash matthew/peak-pickleball-sponsorship/tools/qbo-keys.sh [--check]
set -u
F="${INTUIT_QBO_FILE:-$HOME/.ssh/intuit-qbo.json}"; WANT='https://traverseplatforms.com/peak-desk-28d38d/api/qbo-callback.php'
[ -f "$F" ] || { echo "no key file at $F (Matthew makes it at developer.intuit.com: PK-15)"; exit 1; }
CHK=$(F="$F" WANT="$WANT" php -r '$j = json_decode((string) file_get_contents(getenv("F")), true); if (!is_array($j)) { echo "not JSON"; exit(1); }
  $miss = array_values(array_filter(["client_id", "client_secret", "redirect_uri"], fn($k) => trim((string) ($j[$k] ?? "")) === ""));
  if ($miss) { echo "missing: ", implode(", ", $miss); exit(1); }
  $env = ($j["env"] ?? "sandbox") === "production" ? "production" : "sandbox";
  if ($j["redirect_uri"] !== getenv("WANT")) { echo "redirect_uri is not the registered one (", getenv("WANT"), ")"; exit(1); }
  echo "ok: client_id, client_secret, redirect_uri present; env ", $env;') || { echo "key file: $CHK"; exit 1; }
echo "key file: $CHK"
[ "${1:-}" = "--check" ] && exit 0
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
M="$(dirname "$0")/qbo-keys-merge.php"; [ -f "$M" ] || { echo "qbo-keys: $M is missing"; exit 1; }
B64=$(base64 -w0 < "$M")
# the merge script goes as base64 in the command (letters, digits, + / = only); the keys go on stdin, never in the command
OUT=$(php -r '$j = json_decode((string) file_get_contents($argv[1]), true); echo json_encode(array_intersect_key($j, array_flip(["client_id", "client_secret", "env", "redirect_uri"])));' "$F" \
  | $SG 'umask 077; D=$HOME/www/traverseplatforms.com/peak-desk-data/deals; mkdir -p "$D" && chmod 700 "$D" && T=$(mktemp "$D/.qbo-merge-XXXXXX") && echo '"$B64"' | base64 -d > "$T" && php "$T" "$D"; rc=$?; rm -f "$T"; exit $rc')
RC=$?; echo "$OUT"
[ $RC -eq 0 ] || { echo "qbo-keys: FAILED (qbo-app.json on the server was not changed)"; exit 1; }
echo "qbo-keys: OK. Next: the desk, More, Deals, Make a connect link (Matthew signs in to the sandbox company)."
