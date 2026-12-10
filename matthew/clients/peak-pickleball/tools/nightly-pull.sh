#!/usr/bin/env bash
# Peak Pickleball nightly pull (23 Nov 2026): CourtReserve + Patch Retention, READ-ONLY (GET only; Tyler's consent 4 and 11 Nov 2026).
# Safe to re-run: each run replaces the last two months' store files whole and rewrites today's dated snapshot.
# Writes data/pulls/<date>/ and data/pulls/store/ (gitignored), then recomputes the impact numbers (tools/impact.mjs).
# Meta (Facebook, Instagram, ads) and Google Business Profile (gbp-pull.mjs, since 25 Nov) are pulled after Patch; their failures are logged but never fail the run.
# Logs one line per run to data/pulls/pull.log. Exits non-zero if either pull fails.
# Backfill (once, or to rebuild the store): node cr-pull.mjs --from=2024-09-01 ; node patch-pull.mjs --full
set -uo pipefail
export TZ=America/Denver
TOOLS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PULLS="$TOOLS/../data/pulls"
mkdir -p "$PULLS"
DAY="$(date +%F)"
LOG="$PULLS/pull.log"
RUNLOG="$PULLS/$DAY/run.log"
mkdir -p "$PULLS/$DAY"

# one run at a time
exec 9>"$PULLS/.nightly.lock"
# 29 Nov: waits up to 30 s. The Outbox poll tests this lock for an instant every 10 minutes (poll.sh); starting in that instant used to
# read as "another pull is still running" and the whole night's pull was skipped.
if ! flock -w 30 9; then echo "$(date -Is) SKIP another pull is still running" >> "$LOG"; exit 75; fi

NODE="$(command -v node || echo /usr/bin/node)"
start=$(date +%s)
cd "$TOOLS" || exit 1

"$NODE" cr-pull.mjs >> "$RUNLOG" 2>&1; cr=$?
"$NODE" patch-pull.mjs >> "$RUNLOG" 2>&1; pa=$?
# Facebook / Instagram / Meta ads (meta-pull.mjs, GET only). A failure here never stops the other pulls or the exit code: it is logged as meta=fail.
"$NODE" meta-pull.mjs >> "$RUNLOG" 2>&1; me=$?
"$NODE" ads-campaign-pull.mjs >> "$RUNLOG" 2>&1 || echo "ads campaign pull failed" >> "$RUNLOG"   # 9 Dec: per-campaign day rows for the Ads report (never stops the pull)
# Google Business Profile (gbp-pull.mjs: fetched on the server, stored here). Same rule as Meta: logged as gbp=fail, never stops the run.
"$NODE" gbp-pull.mjs >> "$RUNLOG" 2>&1; gb=$?
# Google review replies (9 Dec 2026, Matthew approves every reply): on the server, read every review with its words (kept there only), draft a
# reply for each one waiting and tell Matthew in J.A.R.V.I.S. when new drafts wait. Nothing is posted from here. Counts only come back. Logged only.
bash "$HOME/jarvis/bin/sg.sh" trav 'php ~/www/traverseplatforms.com/assistant-private/gbp-reviews.php sync' < /dev/null >> "$RUNLOG" 2>&1 || echo "review replies sync failed" >> "$RUNLOG"
# Peak's QR codes (qr-pull.mjs: QRCG by Bitly, GET only, key in ~/.ssh/peak-qr-key.txt; 5 Dec 2026). Same rule: logged as qr=fail, never stops the run.
"$NODE" qr-pull.mjs >> "$RUNLOG" 2>&1; qr=$?
# Then those codes into Peak's own QR maker on the desk (qr-import.mjs, 5 Dec 2026: "Printed with QRCG" records and their daily counts; QRCG is
# never written to). Only after a good QR pull. Same rule: logged as qrimport=fail or skip, never stops the run.
qi=skip; if [ $qr -eq 0 ]; then "$NODE" qr-import.mjs >> "$RUNLOG" 2>&1 && qi=ok || qi="fail($?)"; fi
# Golden Ring 2027 ad proof of concept (golden-ring-ad.mjs: Meta campaign day rows + the public registered-player count). Logged only.
"$NODE" golden-ring-ad.mjs >> "$RUNLOG" 2>&1 || echo "golden ring tracker failed" >> "$RUNLOG"
im=0
if [ $cr -eq 0 ] && [ $pa -eq 0 ]; then "$NODE" impact.mjs --quiet >> "$RUNLOG" 2>&1; im=$?; fi
# The Peak numbers app (numbers-export.mjs, 5 Dec 2026): the report's figures, aggregates only, sent to the desk on the server. Last, after
# every pull; whatever pulled tonight goes, and a source that didn't shows its own older "as of" day. Tonight's results go with it
# (PEAK_PULL_TONIGHT, read like a pull.log line: this run's line is written after). Logged as numbers=ok|fail, never stops the run.
# Cancelled bookings (cr-cancels-import.py, 5 Dec 2026): the newest CourtReserve Cancellations Report export dropped in data/ by hand, kept
# without names for the numbers below (nothing to do when it is already in). Logged only, never stops the run.
python3 -I cr-cancels-import.py >> "$RUNLOG" 2>&1 || echo "cancellations import failed" >> "$RUNLOG"
python3 -I cr-leavers-import.py >> "$RUNLOG" 2>&1 || echo "leavers import failed" >> "$RUNLOG"   # 9 Dec: Tyler's membership report, when a new one is in data/
nu=ok; PEAK_PULL_TONIGHT="day=$DAY courtreserve=$cr patch=$pa meta=$me gbp=$gb qr=$qr" "$NODE" numbers-export.mjs >> "$RUNLOG" 2>&1 || nu="fail($?)"

secs=$(( $(date +%s) - start ))
members=$(grep -o '^cr members [0-9]*' "$RUNLOG" | tail -1 | awk '{print $3}')
patchrows=$(grep -o 'store rows [0-9]*' "$RUNLOG" | tail -1 | awk '{print $3}')
if [ $cr -eq 0 ] && [ $pa -eq 0 ] && [ $im -eq 0 ]; then
  echo "$(date -Is) OK day=$DAY courtreserve=ok members=${members:-?} patch=ok patch_rows=${patchrows:-?} meta=$([ $me -eq 0 ] && echo ok || echo "fail($me)") gbp=$([ $gb -eq 0 ] && echo ok || echo "fail($gb)") qr=$([ $qr -eq 0 ] && echo ok || echo "fail($qr)") qrimport=$qi impact=ok numbers=$nu secs=$secs" >> "$LOG"
  exit 0
fi
echo "$(date -Is) FAIL day=$DAY courtreserve=$cr patch=$pa meta=$me gbp=$gb qr=$qr qrimport=$qi impact=$im numbers=$nu secs=$secs see $RUNLOG" >> "$LOG"
exit 1
