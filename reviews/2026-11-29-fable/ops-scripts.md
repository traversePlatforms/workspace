# Code review, 29 Nov 2026: the behind-the-scenes scripts

Scope: `shared/tools` (EOD reports, backups, GitHub copy), `traverse/ops` (server and workspace backups, deploys, refresh jobs, the
overnight check, VM timers), the Peak nightly pull, the Outbox poller, `jarvis-status.sh`. Added by the coordinator mid-pass: the Peak
desk deploy guard.

Nothing was sent, posted or published. Nothing was pushed. No real backup, pull or report was run end to end: every test used a
throwaway folder and stub `az` / `rclone` / server. Two reads touched real services (Drive sizes, one Meta ad-insights count), both
read only, counts only.

## Needs Matthew first

1. **Drive's media copy is in Drive's trash, and it empties itself about 27 Dec.** On 27 Nov the weekly media step ran `rclone sync`
   from this machine to `Backups/claude test 2/media/`. This machine holds very little of the media (videos and `_archive` were never
   sent here), so Drive was made to match it. In the trash now, measured today:
   - `surge/brand/videos`: 40 files, 3.3 GB (live: 3 files, 17 KB)
   - `surge/brand/photos`: 308 files, 428 MB (live: 24 files)
   - `traverse/videos`: 3,159 files, 923 MB (live: 69 files)
   - `_archive`: nothing lost. Its run stopped on Google's rate limit before it deleted anything (2,096 files still live).

   The script is fixed (below), so it cannot happen again. I did not restore anything: the restore puts ~4.6 GB back into Drive's live
   storage and is his call. Two ways: in Drive's own Trash, select and Restore; or from here
   `rclone backend untrash "gtrav:Backups/claude test 2/media"`. Also worth knowing: since 23 Nov the laptop's Drive backup stands
   down, so the laptop's media has no running backup at all until this is decided (restore and leave it, or move the media here: about
   4.7 GB on a disk with 13 GB free).
2. **Job photos no longer reach the Sixfold shared drive.** `pull-job-photos.sh` copies new photos to `I:\Shared drives\Sixfold\08
   Photos and content\Job photos`. It now runs on the cloud computer (inside the overnight check, which stands down on the laptop), and
   there is no `I:` here, so since 23 Nov the photos land in `sixfold/brand/job-photos` only. Not fixed: it needs a Drive sign-in for
   the Sixfold shared drive on this machine (rclone), or the laptop running that one step again.
3. **`desk.sqlite` is copied as a plain file** in the nightly server backup (new, see below). A copy caught mid-write could be
   unreadable for that night; the desk's `events.log` is in the same archive. A proper fix is `sqlite3 .backup` on the server before the
   tar; small, but it changes the server command, so it is listed, not done.
4. **The archive password is on 7-Zip's command line** (`drive-backup.sh`, `-p"$PASS"`): visible to other processes on this machine
   for the half hour the archive runs. One user here, so low. 7-Zip has no clean way to take it otherwise; left as is.

## Fixed (high)

| What | Where | Fix | Check |
|---|---|---|---|
| Media step deleted Drive's copies (item 1) | `shared/tools/drive-backup.sh` step 3 | `rclone copy`, not `sync`: adds and updates only | stub rclone: only `copy` and `rcat` calls made |
| Nightly server backup skipped the desks' own data: only their `.log` files went. Not in any off-site copy: `peak-desk-data/desk.sqlite` (the Peak desk's database), its accounts, booking links and settings; `peak-mail-data` (lists, links, mailbox sign-in); `post-calendar-data` (state.json, pages, accounts); `traverse-prospects-data`; `outbox-data` | `traverse/ops/cloud-server-backup.sh` (and the laptop's `pull-server-backup.sh`, same list) | those five folders go whole, like `outbox-auto-data` | the new file list run on the server, counts only: 4,962 files (was 4,829), 56 MB (was 51), 0 bank files, desk.sqlite / state.json / lists.json present |
| A failed workspace backup left its uploaded parts in Azure, looking like a backup (restore cats every part it finds) | `traverse/ops/workspace-backup.sh` | a failed night deletes its own parts | fake home + stub Azure: upload fails, 0 parts left |
| `jarvis-status.sh` lost builds when several builders reported at once (read, change, write with no lock; a half-written list read as empty) | `assistant/jarvis/tools/jarvis-status.sh` | calls take turns (flock, where it exists); the list is written whole (temp file, rename) | 14 at once against a stub server: old script kept 4 of 14, new keeps 14; the laptop's builds kept |
| Peak desk deploy refused every deploy after a commit (coordinator's item) | `matthew/peak-pickleball-sponsorship/tools/deploy-desk.sh` | see "Peak desk deploy" below | deployed, md5 match |

## Fixed (medium)

| What | Where | Fix |
|---|---|---|
| Opening-key check was by file name only | `workspace-backup.sh` | also by what a file is: any age key in `~/.ssh`, `~/jarvis` config/state/secrets, `~/backup/secrets` or the memory whose public half is the backup's recipient stops the run. Tested with a throwaway key under another name. Checked today: no age secret key on this machine at all, none named `jarvis-backup-age.key` |
| One failed look at Drive ended the night as "not connected" and skipped the GitHub copy too (this is what happened at 1 am on 29 Nov; Drive answers fine now) | `drive-backup.sh` | a second try after a minute, the real error in the log, the GitHub copy runs either way |
| A failed media week still wrote "done", so it was not tried again for 7 days | `drive-backup.sh` | the marker is written only when every folder copied |
| Weekly and permit refresh: a lock left by a killed run (reboot, out of memory) made every later run log "skipped" and end ok, for good | `traverse/ops/refresh-weekly.sh`, `refresh-permits.sh` | a lock older than 13 hours is cleared (the timer allows 12) |
| Each stopped weekly refresh left ~340 MB in `/tmp` (two from 23 Nov were there) | same two | the saved copies are removed on any exit; the two leftovers removed (676 MB) |
| Permit refresh: an unreachable server read as "this install carries no permits": the run ended ok with nothing uploaded | `refresh-permits.sh` | it stops with "could not reach the server" |
| A failed Peak nightly pull was silent (the overnight check watched only `traverse-*` and `jarvis-*` timers) | `shared/tools/overnight-check.sh` | `peak-*` timers watched too. The Outbox poll is left out: it alerts by itself after 3 failures |
| The weekly report's timer committed with a bare `git commit`: anything else staged in `~/main` at 8:30 pm Sunday went into "Weekly business numbers report" | `traverse/ops/vm-timers/traverse-weekly-report.service` | commits only its own two files. Tried in a scratch repo |
| Meta ad leads counted twice in the weekly numbers and Peak's scorecard: Meta's `lead` already holds the form leads (`onsite_conversion.lead_grouped`) and the code added the two. Sixfold's last 90 days: both say 23, the report would say 46 | `traverse/ops/meta-social-snapshot.mjs:78`, `matthew/clients/peak-pickleball/tools/impact.mjs:384` | `lead`, else `lead_grouped`. The last two weeks had 0 ad leads, so no report shown so far carried a wrong figure for them; older weeks with form leads would have |

## Fixed (low)

- `github-sync.sh`: the 1.1 GB stripped copy stayed on the disk between runs; it is rebuilt from nothing each night, so it is now removed
  after the push (a `--dry` run still leaves it to look at). The Surge-notes check before the push is unchanged.
- `overnight-check.sh`: day-old test-browser folders in `/tmp` are swept on the cloud computer (337 folders, about 2.6 GB today; the
  system only clears `/tmp` after 30 days; the old sweep looked in the laptop's Temp only). Its log is kept to about a month (it grew
  130 KB a day, for good). The cloud finishers stay the laptop's: here their record looked unstarted and every check tried the old build
  machine with a key that is not on this one.
- `nightly-pull.sh`: waits 30 s for its lock. The Outbox poll tests that lock for an instant every 10 minutes; starting in that instant
  read as "another pull is still running" and would have skipped the night.
- `cloud-server-backup.sh`: a failed monthly upload now shows in the log line; pruning only touches names that carry a date.
- `shared/tools/eod/README.md`: said the weekly timer was not installed; it is.

## Peak desk deploy (coordinator's item)

`deploy-desk.sh` stopped with "live copy is not what HEAD uploads ... changed by someone else" for `jv-chat.js` and `api/jv-lib.php`.

- **The guard was comparing with the wrong baseline, nobody changed live.** It compared live only with what `HEAD` uploads. After a
  commit, `HEAD` is the new version, so live (the previous version) never matched unless `--base <old commit>` was given.
- **Proof:** live `jv-chat.js` is byte for byte what commit `f5e775ff` builds; live `api/jv-lib.php` is commit `0ccdf261`'s file.
- **Fix:** a live file that is the version from one of the last 40 commits of that same file (built the same way) is ours; the deploy
  says which commit and goes on. A live file that matches no committed version still stops everything (tested with a stub server
  returning unknown md5s: stopped, nothing sent).
- **Deployed with the script** (label `fable-jvchat-20261129`): the two files sent, md5 match, backups
  `~/upload-backups/*.before-fable-jvchat-20261129` (2). Live after: desk page 200, `jv-chat.js` 200, `api/desk.php` 401 signed out,
  library files 404 as before, `jv-lib.php` lints clean, no fatal errors, a second `--check` says "nothing to send".

## Installed on this machine

| Installed copy | Old copy kept as | Check |
|---|---|---|
| `~/backup/server-backup.sh` | `~/backup/server-backup.sh.before-fable-20261129` | `bash -n`, same bytes as the repo |
| `~/backup/workspace-backup.sh` | `~/backup/workspace-backup.sh.before-fable-20261129` | `bash -n`, same bytes as the repo |
| `~/.config/systemd/user/traverse-weekly-report.service` | `~/backup/traverse-weekly-report.service.before-fable-20261129` | `daemon-reload`, next run Sun 8:30 pm MT |

Everything else runs straight from `~/main`, so the commits are the install. The server's `~/bin/safe-extract.sh` was not touched.

## Looked at, no change

- **Deploys** (`deploy-app.sh`, `deploy-client.sh`, `deploy-practice.sh`, `cloud-guard.sh`, `safe-extract.sh`): backup first, md5 after,
  live checks, refuse on stale builds. No bug found. Two small things left: `deploy-app.sh` writes `sh.tgz`, `sh-files.txt` and
  `sh-local.md5` straight into `/tmp` under fixed names (two deploys at once on this machine would collide; one deploy at a time is the
  rule), and `safe-extract.sh` leaves a small `.incoming-*.list` beside the site when it fails. Both need a deploy or a server change to
  fix, so not done.
- **Outbox poll** (`poll.sh`): nothing sends; lock, alert once an hour, skips while the nightly pull runs. Its log is only trimmed on
  a good run (one line per 10 minutes while failing: harmless).
- **Secrets:** the server backup refuses an archive with the bank folder in it; the workspace backup carries `~/.ssh` by design,
  encrypted to a key that is not here; the GitHub copy strips Surge's notes and the restricted boards from every commit and checks
  before pushing. `sg.sh`, `laptop-job.sh`: fine.
- **Timer overlap:** server backup 2:15 am, Peak pull 2:30 to 2:40 am (about 14 minutes), workspace backup 2:45 am (about 40 minutes on
  a Sunday full). They overlap for a few minutes on CPU only; all run at low priority. Monday adds the weekly refresh at 4:40 am, after
  them. No change.
- **`peak-weekly.mjs --send`**: sends the PDF to Matthew's own J.A.R.V.I.S. only (his 25 Nov ask). `overnight-check.sh` runs
  `profit-check.php --monthly`, which emails him once a month (his 16 Nov ask). Both as designed.
- **Weekly refresh** failed 16 and 23 Nov (`wind/cache` missing on this machine); the 23 Nov fix is in. Monday 4:40 am is its first
  real run since: worth a look at `traverse/ops/logs/weekly.log` after.

## Declutter: listed, nothing removed

Nothing was deleted: none of these could be proven unused by a search alone (hand-run tools leave no caller).

- No reference anywhere in code or docs: `traverse/ops/launch-precheck-2026-10-29.sh`, `traverse/ops/wifi-queue/switch-over-2026-10-20.sh`
  (dated one-offs, both done), `shared/tools/md2pdf.mjs`, Peak `rescrub-store.mjs`, `cr-pull-year.mjs`, `cr-read.mjs` (hand tools).
- Laptop only, no caller in code: `Backup-ToOneDrive.ps1`, `Register-BackupSchedule.ps1`, `Open-Desktops.ps1`, `drag-guard*.ps1`,
  `Build-Marks.py`, `Trace-Logo.py`, `Declient-Photo.py`. `Backup-ToGoogleDrive.ps1` stands down while `drive-backup` is in
  `runs-on-vm.txt`.
- `overnight-check.sh` sections 1 and 2 (the October `batch5` builds and their two uploads) only print four "ok ... finished 10-16" lines
  now. One thing to know before anyone tidies the data folders: section 2 re-runs the October upload if `logs-upload/<label>.done` is
  ever missing while `done.flag` is there. Worth removing both sections on a quiet day.
- `run-cloud-finishers.sh`: every stage in its list is finished (the laptop's record); now skipped on this machine.
- `~/backup/*.before-*` (five old script copies) and `~/jarvis/localappdata/ProjectBackup/github-mirror` (1.1 GB, goes by itself at
  tonight's 6 pm run).

## Disk

89% used, 14 GB free (was 91%, 12 GB). Freed: 676 MB of leftover refresh copies and 337 old test-browser folders (the new overnight
check, run once through its own timer unit: Peak's timers show, the finishers line reads "runs on the laptop"). Frees itself tonight:
1.1 GB (the GitHub copy). The big items are the door data in `~/main` (83 GB),
not the scripts.

## Commits

`9cccc9d3` desk deploy guard · drive backup and GitHub copy · server backup · workspace backup · weekly and permit refresh · overnight
check · jarvis-status · nightly pull lock and weekly report unit · Meta ad leads · EOD readme · this report. All on `main`, own files
only, nothing pushed by hand.
