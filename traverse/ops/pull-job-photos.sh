#!/bin/bash
# Nightly copy of the crews' job photos (2026-10-26, Matthew: "go ahead and set up the nightly copy"): the server groups every job photo
# into a folder per job ("YYYY-MM-DD street, town", sixfold-tools/job-photo-export.php), then only the photos this laptop doesn't have yet
# come down into sixfold/brand/job-photos (gitignored; the Google Drive backup carries it), plus photos.csv. Once a day: the overnight
# check calls it every 30 minutes and it runs only after 1 am when today's copy hasn't happened. Prints counts only.
#   bash traverse/ops/pull-job-photos.sh [--now]
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"   # 23 Nov: laptop or VM
LOCALAPPDATA="${LOCALAPPDATA:-$HOME/jarvis/localappdata}"   # 23 Nov: laptop or VM
DEST="$REPO/sixfold/brand/job-photos"
STAMP="$LOCALAPPDATA/ProjectBackup/job-photos-last.txt"
SG_DEF="bash /c/Users/SURGEI~1/.ssh/sg.sh trav"; [ -f /c/Users/SURGEI~1/.ssh/sg.sh ] || SG_DEF="bash $HOME/jarvis/bin/sg.sh trav"; SG="${JARVIS_SG:-$SG_DEF}"   # 23 Nov: laptop or VM
TODAY=$(date +%F)
if [ "${1:-}" != "--now" ]; then
  [ "$(cat "$STAMP" 2>/dev/null)" = "$TODAY" ] && { echo "job photos: already copied today"; exit 0; }
  [ "$(date +%H)" -lt 1 ] && { echo "job photos: waits until after 1 am"; exit 0; }
fi
mkdir -p "$DEST"
$SG 'rm -rf ~/job-photos-export && php ~/www/traverseplatforms.com/sixfold-tools/job-photo-export.php' < /dev/null || { echo "job photos: export FAILED"; exit 1; }
# 4 Dec (code review): a dropped connection here read as "no photos on the server": nothing came down, photos.csv was emptied, and the
# day was still marked done, so it was not tried again until the next night
REMOTE=$($SG 'cd ~/job-photos-export && find . -type f -name "*.jpg" | sed "s#^\./##" | sort' < /dev/null) || { echo "job photos: list FAILED (server not reachable)"; exit 1; }
# 1 Nov: the server names every folder "date Customer - street, Town" now; a photo already here under an old folder name is moved, not
# downloaded again (file names are unique: the time and a short hash), and emptied old folders are removed
while IFS= read -r rp; do
  [ -n "$rp" ] || continue; [ -f "$DEST/$rp" ] && continue
  old=$(cd "$DEST" && find . -type f -name "$(basename "$rp")" | sed 's#^\./##' | head -1); [ -n "$old" ] || continue
  mkdir -p "$DEST/$(dirname "$rp")" && mv "$DEST/$old" "$DEST/$rp"
done <<< "$REMOTE"
find "$DEST" -mindepth 1 -type d -empty -delete
HAVE=$(cd "$DEST" && find . -type f -name "*.jpg" | sed 's#^\./##' | sort)
MISSING=$(comm -23 <(printf '%s\n' "$REMOTE" | grep -v '^$') <(printf '%s\n' "$HAVE" | grep -v '^$'))
N=$(printf '%s\n' "$MISSING" | grep -c . || true)
if [ "$N" -gt 0 ]; then
  printf '%s\n' "$MISSING" | base64 -w0 | $SG 'cd ~/job-photos-export && base64 -d > /tmp/jp-list.txt && tar czf - -T /tmp/jp-list.txt photos.csv | base64 -w0; rm -f /tmp/jp-list.txt' | base64 -d | tar xzf - -C "$DEST" || { echo "job photos: download FAILED"; exit 1; }
else
  $SG 'cat ~/job-photos-export/photos.csv' < /dev/null > "$DEST/photos.csv.new" && [ -s "$DEST/photos.csv.new" ] && mv "$DEST/photos.csv.new" "$DEST/photos.csv" || { rm -f "$DEST/photos.csv.new"; echo "job photos: photos.csv FAILED"; exit 1; }
fi
# 15 Nov 2026 (Matthew, the handover to Jen and Brad: "put it in a shared drive and give her access so she has everything. And we keep
# pulling you and I on our end as brad adds new photos"): every photo is also copied into the Sixfold "Photo content dump" shared drive
# (I:, the contact@sixfoldcolorado.com account), named as that drive already is: "YYYY-MM/YYYY-MM-DD Street, Town", with no customer name
# and no house number. Copy only, never delete; a missing drive is a note, not a failure.
# 29 Nov 2026 (Matthew: "do whatever you need to to allow for the cloud computer to continue the job"): on the cloud computer there is
# no I: drive, so the same layout is built in a temp folder and sent with rclone through the Traverse login (m.sharpe@traverseplatforms.com is
# a manager on the "Sixfold" shared drive since 29 Nov). `rclone copy --ignore-existing`: it only adds, never deletes or overwrites.
SHARE="/i/Shared drives/Sixfold/08 Photos and content/Job photos"; SN=0   # 16 Nov: the Photo content dump drive was merged into the Sixfold drive (Matthew: one drive to share with Jen)
SIXDRIVE_ID="0AEjSrNUEQC13Uk9PVA"; RDEST="08 Photos and content/Job photos"
jp_target() { local rp="$1" d day rest; d=$(dirname "$rp"); day=${d:0:10}
  rest=$(printf '%s' "${d:11}" | sed -E 's/^.* - //; s/^[0-9]+[A-Za-z]? +//')
  case "${d:11}" in *" - "*) ;; *) rest="";; esac   # no " - ": the folder holds only a name, never copy it
  [ -n "$rest" ] || rest="Street not on file"
  printf '%s/%s %s' "${day:0:7}" "$day" "$rest"; }
ALLJPG="$(cd "$DEST" && find . -type f -name "*.jpg" | sed 's#^\./##' | sort)"
if [ -d "$SHARE" ]; then
  while IFS= read -r rp; do
    [ -n "$rp" ] || continue
    tgt="$SHARE/$(jp_target "$rp")"; f=$(basename "$rp")
    [ -f "$tgt/$f" ] && continue
    mkdir -p "$tgt" && cp -p "$DEST/$rp" "$tgt/$f" && SN=$((SN + 1))
  done <<< "$ALLJPG"
  echo "job photos: $SN copied to the shared drive"
elif command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -qx 'gtrav:'; then
  STG=$(mktemp -d); trap 'rm -rf "$STG"' EXIT
  while IFS= read -r rp; do
    [ -n "$rp" ] || continue
    tgt="$STG/$(jp_target "$rp")"; mkdir -p "$tgt" && ln -f "$DEST/$rp" "$tgt/$(basename "$rp")" 2>/dev/null || cp -p "$DEST/$rp" "$tgt/$(basename "$rp")"
  done <<< "$ALLJPG"
  if out=$(rclone copy "$STG" "gtrav:$RDEST" --drive-team-drive "$SIXDRIVE_ID" --ignore-existing --stats-one-line -v 2>&1); then
    SN=$(printf '%s\n' "$out" | grep -c ': Copied (new)')
    echo "job photos: $SN copied to the Sixfold shared drive (rclone)"
  else
    echo "job photos: shared drive copy FAILED: $(printf '%s' "$out" | tail -2 | tr '\n' ' ')"; exit 1
  fi
else
  echo "job photos: no shared drive (no I: and no rclone gtrav), nothing copied there"
fi
echo "$TODAY" > "$STAMP"
echo "job photos: $N new, $(printf '%s\n' "$REMOTE" | grep -c .) on the server, folders $(find "$DEST" -mindepth 1 -maxdepth 1 -type d | wc -l)"
