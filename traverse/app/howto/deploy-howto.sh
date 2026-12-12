#!/bin/bash
# Puts the how-to PDFs in traverse-shared/howto/ on the Traverse server (beside public_html, never public). rounds.php ?action=howto serves
# them to signed-in people: Sixfold 365 gets its field and office guides, every other install (editions, practice copy, client installs)
# the one Traverse guide. Old copies are kept as <name>.<stamp>.bak. Ends with an md5 check of each file against the server.
#   bash traverse/app/howto/deploy-howto.sh
set -u
H="$(cd "$(dirname "$0")" && pwd)"
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
DIR='~/www/traverseplatforms.com/traverse-shared/howto'
STAMP=$(date +%Y%m%d-%H%M%S)
$SG "mkdir -p $DIR" || exit 1
bad=0
for f in sixfold-365-field-how-to.pdf sixfold-365-office-how-to.pdf traverse-app-how-to.pdf; do
  [ -s "$H/$f" ] || { echo "MISSING $H/$f: node build.mjs first"; exit 1; }
  $SG "cd $DIR && { [ -f $f ] && cp -p $f $f.$STAMP.bak; true; } && cat > $f.tmp && mv $f.tmp $f" < "$H/$f" || { echo "upload failed: $f"; exit 1; }
  l=$(md5sum < "$H/$f" | cut -c1-32); r=$($SG "md5sum < $DIR/$f" | cut -c1-32)
  if [ "$l" = "$r" ]; then echo "ok  $f $l"; else echo "MD5 MISMATCH $f local $l server $r"; bad=1; fi
done
[ $bad = 0 ] && echo "all checks passed" || exit 1
