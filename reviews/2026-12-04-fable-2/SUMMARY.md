# Fable code review #2: summary for Matthew

Run Fri 4 Dec 2026, 9:00 to 10:40 am (Colorado time), on the cloud computer. Covers everything changed since Sun 29 Nov.
Six areas, one report each in this folder. Nothing was sent, posted, scheduled or approved. No switch was turned on. Nothing was pushed.

Commits: `4300fa4f` to `da3f6e9a` on main (20 of them are this review's; the TASKS and radio-station commits in between are from
your other session).

## What got faster

- **Outbox automations, Peak's list page:** 4.5 to 4.9 seconds down to about 1.5 seconds on the server. Same output.
- **Weekly refresh, hail step:** 3.4 GB of memory down to 1.5 GB, and 1 min 50 s down to 35 s. This is the step that has stopped
  the weekly refresh every Monday since 23 Nov. Old and new results compared on the real data: identical.
- **Prospect Desk site scorer:** no longer sits 12 seconds before it exits.
- Measured and already fine: Peak desk (0.1 s load), J.A.R.V.I.S. (0.1 s), Claire's list (0.17 s), every website page (under 0.2 s).

## Bugs fixed (all tested; live where it says live)

**Peak desk** (live, "deploy: OK")
- Lead finders: if the hand-over to the desk failed, that day's finds were lost for good. Now they are kept and tried again.
- A sponsor page that comes back empty no longer causes everything on it to be suggested again later.
- A finder that crashes now shows as failed (it said "ok" before).
- A Suggested website with no `https://` opened a broken link. Fixed.
- The desk's deploy check: a cut-short answer from the server could have sent every file up without the hand-change check. Fixed.

**Outbox automations** (live, 5 of 5 files match)
- Two connector runs at the same time could drop people from a list (12 runs at once kept 400 of 4,800). Now one at a time.
- The unsubscribe link now always records the address.
- The nightly roster stops on an empty CourtReserve read instead of taking marketing consent off everyone.
- The bounce endpoint only accepts Amazon's own certificate address.
- The Outbox test suite itself was broken since 1 Dec; repaired (162 of 162).

**J.A.R.V.I.S.** (live, files match)
- Write-offs: after 5 pm the Money panel showed tomorrow's date. Now Colorado's day. Impossible dates (30 Feb) are refused.
- The build ring: with more than 20 builds, a running build could be dropped from the list. Fixed.
- Five checks in its test suite were out of date; brought in line (682 of 682).

**Post calendar, field app, Claire's list**
- Post calendar: an alert to you that failed to send was marked as sent. Now it is kept and sent on the next run.
- Field app (live on Sixfold, all editions, practice copy and Houston; "all checks passed"): Change on a note-only hand measure
  offered "Keep 0 sq ft"; now "Keep the note as it is".
- Claire's hand-measure log: dates are Colorado's day, not the next day for evening saves.

**Websites**
- The next rebuild of the Traverse site would have taken Peak's Sponsorship Terms page and its short link (printed on signed
  agreements) offline. The rules were only on the live site, not in the source. Now in the source, and the build refuses to run
  without them.
- The private services page could be reached at a second address without its "do not index" header, and on Peak's links domain.
  Closed (a file permission on the server). The page itself is unchanged and still private.

**Behind-the-scenes scripts**
- The weekly, permit and quarterly refresh jobs now take turns instead of running on top of each other.
- Job photos: a dropped connection no longer reads as "no photos" and empties the list.
- The AWS helper handles saved values safely.

## Needs your call

Most important first. Details and reasons are in each area's report.

1. **Staff J.A.R.V.I.S. (Peak) is kept away from your data by its instructions only.** It runs as the same user on this machine,
   which now holds the codes, pay and finance files. Nothing was misused. A real wall (a separate user) is a build. (jarvis.md)
2. **The nightly off-site backup now includes 12,723 real Peak members.** Your 29 Nov OK covered made-up data only.
   (outbox-automations.md)
3. **The weekly refresh has not finished once on the cloud computer.** It should now. It shows as failed until Mon 7 Dec, 4:40 am.
   Say so if you want it run sooner (it is a real refresh with uploads). (ops-scripts.md)
4. **Amazon SES production request still reads "DENIED"** (checked Fri 4 Dec, 10:30 am). The watcher only alerts on approval.
   (ops-scripts.md)
5. **196 finds are waiting in Suggested** from the finders' first run. They include cannabis, casino and alcohol businesses:
   block those kinds, or leave it to Claire? Also: any business on a `.us` website is skipped by mistake. (peak-desk.md)
6. **Post calendar:** Surge's first posts are Mon 7 Dec, 9:00 am, none approved yet, and the 24-hour "not approved" alert covers
   Sixfold only. Want it for Surge too? Sixfold's Thu 3 Dec, 3:00 pm post did not go out (Jen's). (post-calendar-claire.md)
7. **Picture requests in the post calendar fail on the cloud computer** (happened Tue 1 Dec). Fixing it means giving the
   unattended helper more tools. (post-calendar-claire.md)
8. **Receipt photos and report PDFs can stay in your browser's cache** because of one site-wide rule. (jarvis.md)
9. **An Outbox client "owner" can change the From and reply-to settings.** The sending switch stays yours alone, and no client
   users exist yet. (outbox-automations.md)
10. **The public signing page carries a small test helper.** Harmless, but it is test code sponsors receive. (peak-desk.md)
11. **Claire finished all 37 lots on Thu 3 Dec.** The next list is yours to send. (post-calendar-claire.md)
12. **Clutter to archive, your yes needed:** 34 MB of old review screenshots in the Traverse site folder, 276 MB of `.bak` files in
    door-territory, 45 old backup files in the Prospect Desk data folder, 20 in the Peak desk data folder. None is public.
13. **Two built privacy-page files are uncommitted.** They match what is live; they belong to the 30 Nov draft and just need
    committing. (websites.md)
14. **Still open from 29 Nov:** the desk database is backed up as a plain file copy; the archive password is on a command line.
    Closed since then: Drive media restored, job photos reach the Sixfold drive. (ops-scripts.md)

## What was not covered

- Peak desk: the deals pricing maths, the PDF writer and the hiring screens were covered by the test suite, not read line by line.
- Signed-in pages of J.A.R.V.I.S. were tested locally, not on the live site.
- No full dry run of the weekly refresh; Monday's run is the real test.
- Two test checks failed once and passed on a second run (a Peak desk search check, a J.A.R.V.I.S. "Mark paid" check). Timing, noted.
- While this ran, another session was editing the Peak desk (uncommitted changes to the Suggested queue). Left alone.

## Reports

- [peak-desk.md](peak-desk.md)
- [outbox-automations.md](outbox-automations.md)
- [post-calendar-claire.md](post-calendar-claire.md)
- [jarvis.md](jarvis.md)
- [websites.md](websites.md)
- [ops-scripts.md](ops-scripts.md)
