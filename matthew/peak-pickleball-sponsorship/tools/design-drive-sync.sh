#!/bin/bash
# Peak Design studio, the Drive photos (10 Dec 2026, Matthew: "take the image builder we just built out of demo for me so i can test it out").
# Peak's shared Drive "Peak Brand & Marketing Library" (shared with the Traverse Google account; rclone remote gtrav, --drive-shared-with-me)
# is reachable only from this cloud computer, so this keeps a copy of its PICTURES on the Peak server for the studio's "From Peak Drive":
#   ~/www/traverseplatforms.com/peak-design-drive/ (0700, beside public_html, never served directly; the desk's dsimg reads it)
#     files/<id>.jpg|png  at most 2000 px, saved again (no EXIF, no GPS)     thumbs/<id>.jpg  360 px     index.json  names, folders, sizes
# READ ONLY on the Drive: the only rclone commands here are `lsf` (list) and `copy` FROM the Drive TO a temp folder on this machine (rc
# refuses anything else, and any Drive destination). Nothing in Peak's Drive is ever written, moved, renamed or deleted. Pictures only
# (jpg, jpeg, png, webp, and HEIC/HEIF converted with heif-convert since 11 Dec; without it HEIC is counted and left out), videos and documents are never fetched. New or changed pictures
# go up in batches; one gone from the Drive is taken out of the server copy (our copy only). Not in the nightly backup: it comes back from
# the Drive. Runs on a timer here (systemd --user peak-design-drive.timer, hourly); prints counts only.
#   bash matthew/peak-pickleball-sponsorship/tools/design-drive-sync.sh [--dry-run] [--max N]
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REMOTE='gtrav:Peak Brand & Marketing Library'
SITE='$HOME/www/traverseplatforms.com'; DEST="$SITE/peak-design-drive"
STATE_DIR="${PEAK_DS_STATE:-$HOME/jarvis/state/peak-design-drive}"; STATE="$STATE_DIR/state.tsv"
SG="${JARVIS_SG:-bash $HOME/jarvis/bin/sg.sh trav}"
DRY=0; MAX=100000; BATCH=60
while [ $# -gt 0 ]; do case "$1" in --dry-run) DRY=1; shift;; --max) MAX="${2:?N}"; shift 2;; *) echo "unknown option: $1"; exit 2;; esac; done
mkdir -p "$STATE_DIR"; touch "$STATE"
exec 9>"$STATE_DIR/run.lock"; flock -n 9 || { echo "design drive: already running"; exit 0; }
# the only way this script talks to rclone: list, or copy from the Drive to a folder here
rc() {
  case "${1:-}" in
    lsf) ;;
    copy) case "${3:-}" in gtrav:*|*:*) echo "design drive: REFUSED (a copy may only land on this machine)"; return 9;; esac; case "${2:-}" in gtrav:*) ;; *) echo "design drive: REFUSED (copy only from the Drive)"; return 9;; esac;;
    *) echo "design drive: REFUSED rclone $1 (list and copy-from only)"; return 9;;
  esac
  rclone "$@" --drive-shared-with-me
}
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
# HEIC is read when this machine has heif-convert (11 Dec 2026); without it HEIC stays counted and left out, as before
PREP_PY=python3; [ -x "$HOME/jarvis/venv-heif/bin/python" ] && PREP_PY="$HOME/jarvis/venv-heif/bin/python"
{ command -v heif-convert >/dev/null || [ "$PREP_PY" != python3 ]; } && export DS_HEIC=1
rc lsf "$REMOTE" -R --files-only --format pist --separator $'\t' > "$T/all.tsv" 2> "$T/lsf.err" || { echo "design drive: Drive list FAILED: $(tail -1 "$T/lsf.err")"; exit 1; }
# pictures only: <hid> <path> <size> <mtime>; hid = the first 16 of sha1(Drive file id)
DS_HEIC="${DS_HEIC:-}" python3 -I - "$T/all.tsv" > "$T/pics.tsv" 2> "$T/heic.txt" <<'PY'
import sys, hashlib, os, re
# 11 Dec 2026 (phase 2): Peak's own finished artwork kept as PDF or SVG comes too, drawn to a picture (a PDF's first page): only a PDF
# whose name says it is artwork (flyer, poster, invitation, logo...), never one that could hold people's details (reports, members,
# labels, sheets, agreements...); SVG unless its name says private. Adobe .ai/.eps stay out (nothing here can draw them safely).
ART = re.compile(r'flyer|poster|invitation|invatation|letter[ _-]?size|logo|badge|brochure|11x17|wall[ _-]sponsorship|banner|rack[ _-]?card', re.I)
PRIV = re.compile(r'report|member|status|roster|invoice|agreement|contract|waiver|statement|payroll|tax|w-?9|bank|receipt|private|confidential|budget|financ|label|sheet|site ?map|sign[ _-]?in', re.I)
for l in open(sys.argv[1], encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if len(p) < 4: continue
    path, fid, size, mt = p[0], p[1], p[2], p[3]
    base = os.path.basename(path)
    if base.startswith('.') or base.startswith('._'): continue
    ext = base.rsplit('.', 1)[-1].lower() if '.' in base else ''
    if ext in ('heic', 'heif') and not os.environ.get('DS_HEIC'): print(path, file=sys.stderr); continue
    if ext == 'pdf' and (not ART.search(base) or PRIV.search(path)): continue
    if ext == 'svg' and PRIV.search(path): continue
    if ext not in ('jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf', 'svg'): continue
    print('\t'.join([hashlib.sha1(fid.encode()).hexdigest()[:16], path, size, mt]))
PY
HEIC=$(grep -c . "$T/heic.txt" || true); NPIC=$(grep -c . "$T/pics.tsv" || true)
# state.tsv: <hid> <size> <mtime> <meta json> for what is on the server now
awk -F'\t' 'FILENAME==ARGV[1] { have[$1]=$2"\t"$3; next } !(($1) in have) || have[$1] != $3"\t"$4' "$STATE" "$T/pics.tsv" | head -n "$MAX" > "$T/todo.tsv"
awk -F'\t' 'FILENAME==ARGV[1] { keep[$1]=1; next } !(($1) in keep) { print $1 }' "$T/pics.tsv" "$STATE" > "$T/gone.txt"
NTODO=$(grep -c . "$T/todo.tsv" || true); NGONE=$(grep -c . "$T/gone.txt" || true)
# a Drive that answers with no pictures at all (sharing changed, a glitch) never empties the server copy
if [ "$NPIC" = 0 ] && [ "$NGONE" -gt 0 ]; then echo "design drive: the Drive listed no pictures; the server copy is left as it is"; : > "$T/gone.txt"; NGONE=0; fi
echo "design drive: $NPIC pictures in the Drive ($HEIC HEIC left out); $NTODO new or changed, $NGONE gone"
[ "$DRY" = 1 ] && exit 0
$SG "mkdir -p $DEST/files $DEST/thumbs && chmod 700 $DEST $DEST/files $DEST/thumbs" < /dev/null || { echo "design drive: server not reachable"; exit 1; }
SENT=0; SKIP=0
if [ "$NTODO" -gt 0 ]; then
  split -l "$BATCH" "$T/todo.tsv" "$T/batch."
  for B in "$T"/batch.*; do
    rm -rf "$T/raw" "$T/out"; mkdir -p "$T/raw" "$T/out"
    cut -f2 "$B" > "$T/files.txt"
    rc copy "$REMOTE" "$T/raw" --files-from-raw "$T/files.txt" --transfers 6 --retries 2 2> "$T/copy.err" || echo "design drive: some files didn't come down: $(tail -1 "$T/copy.err")"
    awk -F'\t' '{ print $1"\t"$2"\t"$4 }' "$B" | "$PREP_PY" -I "$HERE/design-drive-prep.py" "$T/raw" "$T/out" > "$T/meta.jsonl"
    ( cd "$T/out" && tar czf - files thumbs ) | $SG "cd $DEST && tar xzf - --no-same-permissions && chmod 700 files thumbs && find files thumbs -type f ! -perm 600 -exec chmod 600 {} +" || { echo "design drive: upload FAILED (state kept; the next run tries again)"; exit 1; }
    # remember what went up (a changed picture replaces its line)
    python3 -I - "$B" "$T/meta.jsonl" "$STATE" <<'PY'
import sys, json
batch, meta, state = sys.argv[1:4]
rows = {}
for l in open(state, encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if len(p) >= 4: rows[p[0]] = p
info = {}
for l in open(batch, encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if len(p) >= 4: info[p[0]] = p
for l in open(meta, encoding='utf-8'):
    m = json.loads(l)
    b = info.get(m['hid'])
    if not b: continue
    if 'skip' in m: rows[m['hid']] = [m['hid'], b[2], b[3], json.dumps({'skip': m['skip'], 'name': m.get('name', '')})]
    else: rows[m['hid']] = [m['hid'], b[2], b[3], json.dumps(m, ensure_ascii=False)]
with open(state + '.new', 'w', encoding='utf-8') as f:
    for r in rows.values(): f.write('\t'.join(r) + '\n')
import os; os.replace(state + '.new', state)
PY
    n=$(grep -vc '"skip"' "$T/meta.jsonl" || true); s=$(grep -c '"skip"' "$T/meta.jsonl" || true); SENT=$((SENT + n)); SKIP=$((SKIP + s))
  done
fi
if [ "$NGONE" -gt 0 ]; then
  { printf 'cd %s || exit 1\n' "$DEST"; while read -r h; do [[ "$h" =~ ^[a-f0-9]{16}$ ]] && printf 'rm -f files/%s.jpg files/%s.png thumbs/%s.jpg\n' "$h" "$h" "$h"; done < "$T/gone.txt"; } > "$T/rm.sh"
  $SG "bash -s" < "$T/rm.sh" || echo "design drive: removing gone pictures FAILED (next run)"
  awk -F'\t' 'FILENAME==ARGV[1] { g[$1]=1; next } !(($1) in g)' "$T/gone.txt" "$STATE" > "$STATE.new" && mv "$STATE.new" "$STATE"
fi
# the index the desk reads: every picture on the server, plus what was left out
python3 -I - "$STATE" "$T/heic.txt" > "$T/index.json" <<'PY'
import sys, json, time
photos, skipped = [], {'heic': 0, 'unreadable': 0}
for l in open(sys.argv[1], encoding='utf-8'):
    p = l.rstrip('\n').split('\t')
    if len(p) < 4: continue
    m = json.loads(p[3])
    if 'skip' in m: skipped['unreadable'] += 1; continue
    photos.append({'id': m['hid'], 'name': m['name'], 'folder': m['folder'], 'w': m['w'], 'h': m['h'], 'ext': m['ext'], 'mtime': m['mtime']})
skipped['heic'] = sum(1 for l in open(sys.argv[2], encoding='utf-8') if l.strip())
photos.sort(key=lambda x: (x['folder'].lower(), x['name'].lower()))
print(json.dumps({'at': int(time.time()), 'source': 'Peak Brand & Marketing Library (read only)', 'photos': photos, 'skipped': skipped}, ensure_ascii=False))
PY
$SG "cd $DEST && cat > index.json.new && chmod 600 index.json.new && mv index.json.new index.json" < "$T/index.json" || { echo "design drive: index upload FAILED"; exit 1; }
echo "design drive: $SENT sent, $SKIP unreadable, $NGONE removed; $(python3 -I -c 'import json,sys; print(len(json.load(open(sys.argv[1]))["photos"]))' "$T/index.json") on the server"
