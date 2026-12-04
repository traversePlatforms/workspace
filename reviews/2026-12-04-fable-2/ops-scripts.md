# Code review #2, Fri 4 Dec 2026: the behind-the-scenes scripts

Scope: what changed since 29 Nov in `traverse/ops` (backups, refresh jobs, deploys, the AWS / GoDaddy / WordPress / Surge Page key
savers, the SES watcher, VM timers, `runs-on-vm.txt`), `shared/tools`, and the Peak desk deploy guard
(`matthew/peak-pickleball-sponsorship/tools/deploy-desk.sh`). Also: the installed timers against the repo, their logs since 29 Nov, and
today's commit `70565ae6` (hail heap).

Nothing was sent, posted, deployed or pushed. No real backup, pull, refresh, DNS or AWS change was run. Every fix was tested in a
throwaway folder with a stub server. Read-only calls made: one Drive size count, one AWS "who am I", one SES status read, one desk
deploy `--check` (compares, sends nothing). No timer, cron line, `~/workspace`, `~/.ssh` or `~/backup` file was touched. No key or code
was printed.

## Needs Matthew first

1. **The weekly refresh still shows as failed until Mon 7 Dec, 4:40 am.** It has not finished once on this machine (16, 23, 30 Nov).
   The hail step that stopped it is fixed twice over (today's 5 GB heap, and the build now needs 1.5 GB, below). The overnight check
   will keep saying "1 problem" every half hour until Monday's run. To clear it sooner, run it by hand:
   `systemctl --user start traverse-refresh-weekly.service` (a real refresh with uploads, so his call; it took about 8 minutes on the laptop).
   Monday's will be the first run of the hail-hours and editions steps inside this job on this machine: look at
   `traverse/ops/logs/weekly.log` after.
2. **AWS email sending: the request still reads "DENIED"** (read Fri 4 Dec, 10:30 am). The 3 Dec note says that was AWS asking for
   more information and he replied in the console. The hourly watcher (`ses-approval-watch.sh`) only alerts on an approval, so a real
   "no" would never reach him. Worth a look at the AWS case. When it is settled either way, the cron line `7 * * * *
   ...ses-approval-watch.sh` can go (`crontab -e`; I do not edit cron).
3. **The quarterly new-homes refresh has no second try on this machine** (first run Mon 15 Feb 2027, 2:00 am). On the laptop the Wi-Fi
   queue re-ran it after a dropped connection (exit 4, "will resume"). Here a drop fails the timer, the overnight check flags it, and
   nothing resumes it until 15 May. Starting the timer again would name a new run and re-read the state layer from zero (2 to 3
   hours); the resume is by hand: `cd ~/main/traverse/data-pipeline/door-territory && bash every1115/refresh-quarterly.sh
   "$(cat every1115/refresh-run.txt)"`. Its big step asks for 14 GB on a machine with 8 GB and 12 GB of swap: it will lean on swap.
   Not changed since 29 Nov, so listed, not rebuilt: a retry needs a unit change (`Restart=on-failure` with a wrapper), his call.
4. **Still open from 29 Nov:** `desk.sqlite` goes into the nightly server backup as a plain file copy (item 3 then); the archive
   password is on 7-Zip's command line (item 4 then, low, left by choice).
   **Closed since:** Drive's media is back (videos: 43 files, 3.3 GB live, nothing in the trash); job photos reach the Sixfold shared
   drive through rclone since 29 Nov.

## Fixed

| What | Where | Fix | Check |
|---|---|---|---|
| The hail ground-report build held every door of every town and every report near it in memory at once: 3.4 GB, over Node's 2.2 GB default here, so the weekly refresh died at this step each week since 23 Nov | `traverse/data-pipeline/door-territory/hail/build-hail-reports.mjs` (`11e23b13`) | one town at a time against a grid of the reports; each door's list is cut down as soon as it is made | old and new build run on the real door files into a throwaway folder: 509 town files, 1,480,659 doors, every value the same; `hail-reports.json` byte for byte. Peak memory 1.5 GB (was 3.4), 35 s (was 1 min 50 s). Only the order of doors inside a file differs; the app looks doors up by id |
| The 4 Dec deploy guard change ("no live copy = new file, send it") also fired when the server's answer was cut short: every file missing from the reply read as new, and all of them would go over live with the hand-change check skipped | `matthew/peak-pickleball-sponsorship/tools/deploy-desk.sh` (`8d7f7612`) | the server prints "none" for a file it lacks; no line at all now stops the deploy ("list incomplete, run it again") | stub server, three cases: all "none" = 26 files offered (as intended); answer cut after 3 lines = stopped, nothing offered (the old script offered all 26); one unknown md5 = "changed by someone else", stopped. Real `--check` against live still reads cleanly |
| The three refresh jobs had only their own locks. Mon 1 Feb 2027: the permit refresh (4:10, about 47 min) and the weekly (4:40) would both rebuild `editions/dist` and upload at once. Mon 15 Feb 2027: the weekly would start beside the quarterly's 14 GB step | `traverse/ops/refresh-weekly.sh`, `refresh-permits.sh`, `every1115/refresh-quarterly.sh` (`0dbd9071`) | one shared lock (`traverse/ops/logs/refresh-heavy.lock`): the second job waits up to 6 hours, then runs; past that it stops with a line in its log. The laptop (no `flock`) is unchanged | three stub runs at once: the second waited for the first, the third (1 s limit) stopped with its log line; both scripts run in an empty copy of the tree reach their first step and release the lock |
| Job photos: a dropped connection while listing read as "no photos on the server": nothing came down, `photos.csv` was emptied, the day was marked done | `traverse/ops/pull-job-photos.sh` (`c8513256`) | it stops with "list FAILED"; `photos.csv` is replaced only by a good copy; the day is not marked, so the next half-hour check tries again | stub server and stub rclone: dropped list and dropped csv both stop, old csv kept, no day mark; a good run marks the day |
| A finder that crashed or hit its 40 minutes still ended the daily run "ok" (the result went through `tail`) | `matthew/peak-pickleball-sponsorship/tools/finders/run-finders.sh` (`ba71a509`) | the run fails, so the timer shows it and the overnight check flags it (it watches `peak-*`) | stub finders: one exits 1 = run exits 1 with "news-read FAILED" in the log; both fine = 0 |
| `aws.sh` built its `export` line from the saved file and ran it through `eval` unquoted; the saver checked the secret's length only | `traverse/ops/aws.sh`, `aws-key-save.sh` (`b2d38f7f`) | values are shell-quoted before the eval; the saver refuses a secret with any character AWS never uses | fake home, fake `aws`: a file with `$(touch ...)` in it ran the command under the old script and did not under the new; the saver refused a bad secret and saved a good one at 0600; the real key still works ("who am I" answered) |
| The backup notes still gave the cron line as `15 9 * * *` UTC | `traverse/ops/SERVER-BACKUP-CLOUD.md` (`da3f6e9a`) | now `15 2` and `45 2`, Colorado time | against `crontab -l` |

Nothing needs reinstalling: all of these run from `~/main`. The two installed backup scripts in `~/backup` are still byte for byte the
repo's, and all 24 unit files in `~/.config/systemd/user` match `traverse/ops/vm-timers`.

## Today's commit 70565ae6 (hail heap 5 GB)

Sound. Measured on the real data before my change: the build peaked at 3.41 GB with the 5 GB limit, no swapping, 1 min 50 s. The
machine has 7.9 GB of memory (5.4 GB available at 10:20 am with two editors and three sessions open) and 12 GB of swap (9 GB free);
at 4:40 am Monday nothing else heavy runs. So 5 GB fits. After `11e23b13` the build needs 1.5 GB, so the 5 GB is headroom only; the
flag is left in and its comment says so.

## Speed / load

- Hail reports: 3.4 GB to 1.5 GB, 1 min 50 s to 35 s (above).
- Night order, all Colorado time: server backup 2:15 (about 1 min), Peak pull 2:30 to 2:56, workspace backup 2:45 (0.8 GB most
  nights, about 1 min; 12 GB on Sundays), Outbox roster 3:10 to 3:19 (waits for the pull's lock), Peak finders 6:15 (1 min). Nothing
  heavy overlaps except the two dates fixed above.
- Clock change (3 Dec, UTC to America/Denver): cron lines were moved (2:15, 2:45), every timer names America/Denver or is an
  interval, the backup scripts use UTC dates on purpose and the overnight check reads their "Z" stamps correctly. The 6 PM backup's
  log switched from UTC to local stamps on 3 Dec (so 3 Dec shows 01:02 and 18:02: two different evenings, not a double run). No
  script in scope does its own hour arithmetic.
- `/tmp` holds 6.9 GB: 2.6 GB is live session scratch, most of the rest is today's test browsers (swept after a day).

## Clutter / dead code (listed, nothing removed)

- "Copies in Azure" in the server backup's log line counts every blob in the container, workspace parts included (9 on 29 Nov, 32
  today). Cosmetic; a fix means re-copying the script into `~/backup`, so left.
- The header comments of `cloud-server-backup.sh` and `workspace-backup.sh` still say `cron 15 9` / `45 9`. Left so the installed
  copies stay identical to the repo; change at the next real edit.
- `peak-finders` is in `runs-on-vm.txt`, which exists to make a laptop twin stand down; it never had one. Harmless.
- The overnight check prints "traverse-overnight-check: not run yet" every time (it is looking at itself mid-run), and sections 1 and 2
  (October builds) still print four "finished 10-16" lines. Same as 29 Nov.
- `surge-page-token-save.sh`: used once on 4 Dec; if its last server call drops, a small `_surge-tok.php` (no key in it) stays in
  `post-calendar-tools/` (beside, not inside, the public folder).
- `~/backup/*.before-*` (five old script copies) and ten `/tmp/tmp.*` folders from 23 and 29 Nov sessions (7 MB) are still there.

## Looked at and fine

- **Key savers** (`aws-key-save.sh`, `godaddy-key-save.sh`, `peak-wp-key-save.sh`, `surge-page-token-save.sh`): hidden prompts, no
  `set -x`, the secret never on a command line (shell built-ins and stdin only), `umask 077` and `chmod 600`. The three files in
  `~/.ssh` are 0600, the folder 0700. No AWS key in any tracked file or in any commit since 29 Nov; nothing key-like in shell
  history. The Surge saver checks the Page with Meta before saving and sends the key to the server on stdin.
- **The backup opening key:** no file named `jarvis-backup-age.key` on this machine, and no age secret key in `~/.ssh`, `~/backup` or
  `~/jarvis` (the one match is the backup script's own check).
- **Backups:** every night since 30 Nov ok (server 58 MB; workspace 0.7 to 0.8 GB, one part); the 1 Dec monthly and write-offs
  copies went up. The write-offs change of 30 Nov keeps the bank folder guard.
- **Timers:** 12 repo timers installed and identical, plus `jarvis-main-sync`. All seven names in `runs-on-vm.txt` have a timer.
  Failures since 29 Nov: the weekly refresh (30 Nov, item 1) and three Outbox poll / roster failures on 30 Nov and 1 Dec while the
  roster was being built; every Outbox, Peak and finder run since has ended ok.
- **`deploy-app.sh`:** the solar-exit edition was added to all four lists consistently. `deploy-client.sh`, `deploy-practice.sh`,
  `meta-social-snapshot.mjs`, `shared/tools` (EOD, Drive backup, GitHub copy): no change since the 29 Nov review's own commits.
- **`ses-approval-watch.sh`:** read only, alerts once, never prints the key.

## Commits

`11e23b13` hail build · `8d7f7612` desk deploy guard · `0dbd9071` refresh jobs take turns · `c8513256` job photos · `b2d38f7f` AWS
wrapper and saver · `ba71a509` Peak finders · `da3f6e9a` backup notes. All on `main`, own files only, nothing pushed.
