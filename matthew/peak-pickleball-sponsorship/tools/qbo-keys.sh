#!/bin/bash
# Put the QuickBooks app keys on the server for the Peak desk (2026-11-30, PK-15). Reads /home/yard/.ssh/intuit-qbo.json
# {client_id, client_secret, env: sandbox|production, redirect_uri} and writes it to peak-desk-data/deals/qbo-app.json on the server (0600,
# outside public_html). Prints only which fields are there and the env, never a key. --check: look at the local file only, send nothing.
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
cat "$F" | $SG 'umask 077; D=$HOME/www/traverseplatforms.com/peak-desk-data/deals; mkdir -p "$D" && chmod 700 "$D" && cat > "$D/qbo-app.json.new" && chmod 600 "$D/qbo-app.json.new" && mv "$D/qbo-app.json.new" "$D/qbo-app.json" && php -r "\$j=json_decode(file_get_contents(\"$D/qbo-app.json\"),true); echo is_array(\$j)&&!empty(\$j[\"client_id\"]) ? \"server: keys in place (0600)\n\" : \"server: the file did not arrive whole\n\";"' \
  || { echo "qbo-keys: FAILED"; exit 1; }
echo "qbo-keys: OK. Next: the desk, More, Deals, Make a connect link (Matthew signs in to the sandbox company)."
