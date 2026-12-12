#!/bin/bash
# A throwaway local copy of the field app for the how-to pictures (12 Dec 2026). Nothing real leaves it and nothing goes out:
# PHP runs with curl, sockets and URL opening switched off, so no email, text, alert or outside call can be made.
#   bash traverse/app/howto/serve.sh six <dir> <port>   Sixfold 365 (the source page), towns Monument and Palmer Lake
#   bash traverse/app/howto/serve.sh ty  <dir> <port>   Traverse Yards (the built edition; build-editions.cjs first)
# Accounts get fresh random codes, written to <dir>/codes.txt (name<TAB>role<TAB>code); the folder is deleted by shots.mjs when done.
# The door data carries real owner names: scrub.mjs swaps every owner for a made-up name, and seed.mjs adds made-up people only.
set -e
KIND=${1:?six or ty}; T=${2:?dir}; PORT=${3:?port}
A=$(cd "$(dirname "$0")/.." && pwd); E=$(cd "$A/../editions" && pwd)
rm -rf "$T"; mkdir -p "$T/www/api"
if [ "$KIND" = six ]; then
  DATA=$T/sixfold-data/rounds; PRIV=$T/sixfold-private; PAGE=summit-de59ae83
  mkdir -p "$DATA" "$PRIV"; cp "$A"/api/*.php "$T/www/api/"; cp -r "$A/summit-de59ae83" "$T/www/$PAGE"; SRCD=$A/data/rounds
else
  DATA=$T/traverse-yards-data/rounds; PRIV=$T/traverse-yards-private; PAGE=ty-25604fff
  mkdir -p "$DATA" "$PRIV"; cp "$E"/dist/public_html/api/traverse-yards-*.php "$T/www/api/"; cp -r "$E/dist/public_html/$PAGE" "$T/www/$PAGE"; SRCD=$E/dist/traverse-yards-data/rounds
fi
node -e "const fs=require('fs');const j=JSON.parse(fs.readFileSync('$SRCD/index.json'));j.regions=j.regions.filter(r=>['monument','palmer-lake'].includes(r.key));fs.writeFileSync('$DATA/index.json',JSON.stringify(j))"
for f in "$SRCD"/*; do b=$(basename "$f"); case $b in index.json) ;; monument*|palmer-lake*|*-monument.json|*-palmer-lake.json|company*.json|permit-index.json|sample-door.json|training.json|*settings*.json) cp -r "$f" "$DATA/";; esac; done
# the owners on the door files are real people: every "owner" becomes a made-up name (the pictures show streets, never a real owner); the
# mailing-address file goes, and the town cache is rebuilt from the scrubbed files
rm -rf "$DATA/town-cache" "$DATA"/mail-*.json
node "$A/howto/scrub.mjs" "$DATA"
c() { printf '%06d' $(( $(od -An -N4 -tu4 /dev/urandom) % 900000 + 100000 )); }
CA=$(c); CF=$(c); CO=$(c); CS=$(c)
FR=crew; [ "$KIND" = ty ] && FR=setter
printf 'Matthew Sharpe\tsuper\t%s\nAlex Rivera\t%s\t%s\nJordan Office\toffice\t%s\nSam Owner\tadmin\t%s\n' "$CA" "$FR" "$CF" "$CO" "$CS" > "$T/codes.txt"
cat > "$PRIV/rounds-codes.php" <<P
<?php
return ['session_key' => '$(openssl rand -hex 32)', 'session_days' => 45, 'people' => ['$CA' => ['Matthew Sharpe', 'super'], '$CF' => ['Alex Rivera', '$FR'], '$CO' => ['Jordan Office', 'office'], '$CS' => ['Sam Owner', 'admin']]];
P
# Sixfold: the practice copy's company file (live Sixfold's switches, made-up phone and email); the repo's company.json is older than live
[ "$KIND" = six ] && cp "$E/practice-company.json" "$DATA/company.json"
echo "$PAGE" > "$T/page.txt"
cd "$T" && exec php -d log_errors=1 -d error_log="$T/php-errors.log" -d memory_limit=768M -d allow_url_fopen=0 -d disable_functions=curl_init,curl_multi_init,curl_exec,curl_multi_exec,fsockopen,pfsockopen,stream_socket_client,mail -S 127.0.0.1:$PORT -t "$T/www"
