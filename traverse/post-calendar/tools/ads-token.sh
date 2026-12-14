#!/bin/bash
# The Meta token for Peak's ads in Posts (2026-12-14). Never prints the token: it goes from ~/.ssh/traverse-meta-token.txt (the "Traverse
# Claude" system user, ads_management on Peak's ad account) to the server only through a pipe.
#   bash traverse/post-calendar/tools/ads-token.sh compare   same / different / none on the server
#   bash traverse/post-calendar/tools/ads-token.sh push      writes post-calendar-peak-data/private/ads-token.json (chmod 600)
set -euo pipefail
SG_DEF=(bash /c/Users/SURGEI~1/.ssh/sg.sh trav); [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF=(bash $HOME/jarvis/bin/sg.sh trav); SG=("${SG_DEF[@]}"); [ -n "${JARVIS_SG:-}" ] && SG=($JARVIS_SG)
F='$HOME/www/traverseplatforms.com/post-calendar-peak-data/private/ads-token.json'
TOK() { tr -d '\r\n ' < "$HOME/.ssh/traverse-meta-token.txt"; }
case "${1:-}" in
  compare) TOK | "${SG[@]}" "php -r '\$t=stream_get_contents(STDIN); \$j=json_decode((string)@file_get_contents(\$argv[1]),true); \$s=(string)(\$j[\"token\"]??\"\"); echo (\$t!==\"\" && hash_equals(\$s,\$t)) ? \"same token\n\" : (\$s===\"\" ? \"none on the server\n\" : \"different token\n\");' $F" ;;
  push) TOK | "${SG[@]}" "umask 077; d=\$(dirname $F); mkdir -p \"\$d\" && chmod 700 \"\$d\" && php -r '\$t=trim(stream_get_contents(STDIN)); if(\$t===\"\"){fwrite(STDERR,\"empty\n\");exit(1);} file_put_contents(\$argv[1].\".tmp\", json_encode([\"token\"=>\$t,\"at\"=>time()])); chmod(\$argv[1].\".tmp\",0600); rename(\$argv[1].\".tmp\",\$argv[1]); echo \"written, chmod 600\n\";' $F" ;;
  *) echo "usage: ads-token.sh compare|push"; exit 1 ;;
esac
