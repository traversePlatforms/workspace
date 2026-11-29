#!/bin/bash
# Off-site nightly backup of the WORKSPACE on the cloud computer (Matthew 23 Nov 2026: everything moves to the cloud computer; back it up
# to Azure "like the server"). Runs on Jarvis beside server-backup.sh, into the same Azure storage (jarvisbackup4821, container
# server-backups, under workspace/). Install: cp traverse/ops/workspace-backup.sh ~/backup/; cron 45 9 * * * (2:45 am Colorado).
#
# What: the one git history (a bundle of ~/jarvis/repo.git, every branch), everything in ~/main that git does not track (door data,
#   research, caches, Surge's restricted notes, personal/pay, the editions' codes files), ~/.ssh (codes files and service keys), the
#   memory, ~/.claude/CLAUDE.md, and ~/jarvis's config and state (not its tools or repo copy).
# Left out (rebuilt, not stored): traverse/editions/dist (node ../editions/build-editions.cjs, ~4 min), node_modules, ~/main/.git (the
#   bundle has the history), *.lock, Chrome profiles.
# How: Sunday a full archive (level 0); other nights only what changed since (GNU tar --listed-incremental). Each archive is ENCRYPTED with
#   age to ~/backup/recipient.txt before it leaves; the only key that opens it is on the laptop (~/.ssh/jarvis-backup-age.key), never here.
#   Keeps 5 weeks. Restore: unpack the Sunday full, then each night after it in order (tar -x -g /dev/null), git clone the bundle.
# 29 Nov 2026 (Matthew's go): failed 25-29 Nov with "No space left on device" (the whole archive was built on a 90%-full disk before
#   upload). Now tar | age | split streams it to Azure in 1 GB parts (<name>.part-000, -001 ...; restore: cat the parts in order | age -d |
#   tar -x), so it needs ~1 GB free, never the whole archive. Also left out, like the laptop's core archive: downloads that can be fetched
#   again (door-territory raw county files, lidar-cache, buildings, caches, se-cache, days, logs-*, elpaso-imagery, pictures).
# Log: ~/backup/backup.log (one line per run, beside the server backup's).
set -u -o pipefail
B="$HOME/backup"; LOG="$B/backup.log"; D=$(date -u +%Y-%m-%d); C=server-backups; P=workspace
export AZURE_STORAGE_ACCOUNT=jarvisbackup4821 AZURE_STORAGE_KEY="$(cat "$B/secrets/storage.key")" AZURE_CORE_ONLY_SHOW_ERRORS=1   # as server-backup.sh
R=$(cat "$B/recipient.txt"); S="$B/workspace-snap"; mkdir -p "$S"
W=$(mktemp -d "$B/wtmp.XXXXXX"); trap 'rm -rf "$W"' EXIT
log() { echo "$(date -u '+%Y-%m-%d %H:%M')Z workspace: $*" >> "$LOG"; }
LEVEL=inc; { [ "$(date -u +%u)" = 7 ] || [ ! -s "$S/snap" ] || [ "${1:-}" = --full ]; } && LEVEL=full
[ $LEVEL = full ] && rm -f "$S/snap"
cp "$S/snap" "$W/snap" 2>/dev/null || :   # work on a copy: a failed night must not move the snapshot on

git -C "$HOME/jarvis/repo.git" bundle create "$W/repo.bundle" --all > /dev/null 2>&1 || { log "FAILED: git bundle"; exit 1; }
cd "$HOME" || exit 1
git -C main ls-files --others --ignored --exclude-standard -z --directory --no-empty-directory \
  | tr '\0' '\n' | grep -v -E '^traverse/editions/dist/|(^|/)node_modules(/|$)|\.lock$|/Chrome[^/]*/|chrome-profile' | sed 's#^#main/#' > "$W/list"
git -C main ls-files --others --exclude-standard -z | tr '\0' '\n' | sed 's#^#main/#' >> "$W/list"   # untracked, not ignored (work in progress)
for p in .ssh .claude/projects/-home-yard-main/memory .claude/CLAUDE.md jarvis/config jarvis/state jarvis/secrets jarvis/memory-base jarvis/localappdata backup/secrets backup/recipient.txt; do
  [ -e "$p" ] && echo "$p" >> "$W/list"; done
sort -u -o "$W/list" "$W/list"
# the opening key must never leave: check the paths first (nothing is uploaded if it is there)
tr '\n' '\0' < "$W/list" | (cd "$HOME" && xargs -0 -r find 2>/dev/null) | grep -q 'jarvis-backup-age.key' && { log "FAILED: the backup opening key is in the list; nothing uploaded"; exit 1; }
# 29 Nov: and by what it IS, not only its name: any age key in the small private folders whose public half is the backup's recipient
for f in $(grep -rIl 'AGE-SECRET-KEY-' .ssh jarvis/config jarvis/state jarvis/secrets backup/secrets .claude/CLAUDE.md .claude/projects/-home-yard-main/memory 2>/dev/null); do
  [ "$(age-keygen -y "$f" 2>/dev/null)" = "$R" ] && { log "FAILED: a copy of the backup opening key is on this machine under another name ($f); nothing uploaded"; exit 1; }
done
DT='main/traverse/data-pipeline/door-territory'
NAME="$P/$D-$LEVEL.tgz.age"
# stale parts from an earlier try of the same night go first
drop_parts() { az storage blob list -c "$C" --prefix "$NAME.part-" --query "[].name" -o tsv | while read -r n; do az storage blob delete -c "$C" -n "$n" -o none; done; }
drop_parts
export C NAME W
tar -czf - -g "$W/snap" --ignore-failed-read --index-file="$W/index" -v \
  --exclude='main/traverse/editions/dist' --exclude='*/node_modules' \
  --exclude="$DT/*/raw" --exclude="$DT/*/lidar-cache" --exclude="$DT/*/buildings" --exclude="$DT/*cache" --exclude="$DT/*/se-cache" \
  --exclude="$DT/*/days" --exclude="$DT/*/days-dfw" --exclude="$DT/*/logs-*" --exclude="$DT/*/elpaso-imagery" --exclude="$DT/*/pictures" \
  -C "$HOME" -T "$W/list" "${W#$HOME/}/repo.bundle" 2> "$W/err" \
  | age -r "$R" \
  | split -b 1G -d -a 3 --filter='cat > "$W/part" && az storage blob upload -c "$C" -n "$NAME.$FILE" -f "$W/part" --overwrite --no-progress -o none && rm -f "$W/part"' - part-
rcs=("${PIPESTATUS[@]}")
if [ "${rcs[0]}" -gt 1 ] || [ "${rcs[1]}" -ne 0 ] || [ "${rcs[2]}" -ne 0 ]; then
  drop_parts   # 29 Nov: a half-uploaded night must not sit in Azure looking like a backup (restore cats every part it finds)
  log "FAILED: stream (tar ${rcs[0]}, age ${rcs[1]}, upload ${rcs[2]}: $(tail -c 200 "$W/err" | tr '\n' ' ')); its parts deleted"; exit 1; fi
grep -q 'jarvis-backup-age.key' "$W/index" && { drop_parts; log "FAILED: the opening key got into the archive; parts deleted"; exit 1; }
N=$(grep -vc '/$' "$W/index"); PARTS=$(az storage blob list -c "$C" --prefix "$NAME.part-" --query "length(@)" -o tsv)
SZ=$(az storage blob list -c "$C" --prefix "$NAME.part-" --query "sum([].properties.contentLength)" -o tsv | awk '{printf "%.1fG", $1/1073741824}')
cp "$W/snap" "$S/snap"   # only now: the next night's top-up starts from this one
# keep 5 weeks (36 days, so the oldest kept nightly still has its Sunday full)
cut=$(date -u -d '36 days ago' +%Y-%m-%d)
az storage blob list -c "$C" --prefix "$P/" --query "[].name" -o tsv | while read -r n; do d=${n#$P/}; d=${d:0:10}; [[ "$d" < "$cut" ]] && az storage blob delete -c "$C" -n "$n" -o none; done
log "ok $LEVEL: $N files, $SZ in $PARTS part(s), encrypted and uploaded as $NAME.part-*"
