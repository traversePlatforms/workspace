# Code review #2, Fri 4 Dec 2026: Outbox and Outbox automations

Scope: `assistant/outbox/` code changed since 29 Nov 2026 (16 commits): `auto/public/` (lib.php, api.php, send.php, ses-events.php,
connectors.php, u.php, a.php, cli.php, render.php, app.js, the Peak seed), `auto/connectors/` (courtreserve.mjs, poll.sh, roster.sh),
`public/lib.php` and `index.php` (the sponsor follow-up row), and the three test files. Done Fri 4 Dec, 9:00 to 9:25 am Colorado time.
Nothing was sent. Every test ran on throwaway copies with made-up people. The sender, its build switch and Matthew's sending switch
were not touched.

## In short

- 6 fixes, tested and live (5 server files, md5 match), plus 1 test repair.
- The Peak automations list is about 3 times faster on the server: 4.5 to 4.9 s down to 1.5 to 1.7 s, same numbers out.
- One real data-loss fault found: two connector runs at the same moment threw people away (test: 400 kept of 4,800). Fixed.
- Tests: automations 413/413 before, 444/444 after (+31). Outbox would not run before (stopped part-way); 162/162 after the repair
  and 162/162 after the fixes.

## Needs Matthew first

1. **A client "owner" can change a workspace's sender settings** (From address, sending domain, which sender, the reply-to) in
   Settings. Only you can flip the sending switch, and a change that breaks the sender turns sending off, so nothing can go out
   because of it today. But once sending is on for a workspace, an owner could change the From name or reply-to on their own. No
   client user exists yet (users besides you: 0). Your call before the first client login: owner keeps it, or it becomes yours only.
2. **The README says the server refuses old-style (SHA1) signatures from Amazon; the code accepts them** when Amazon really signed
   them. The topic is set to the new style, so none arrive. Refusing the old style in code is one line, but if the topic's setting were
   ever reset, bounces and complaints would be turned away without a word. Say which you want; I left it as it is.
3. **Peak's list page still takes about 1.5 s on the server for every load, and the page reloads everything after every save.**
   Getting it under half a second means keeping the week's numbers on disk between loads, or working out only the days asked for.
   Both change how the engine is built, so they are listed, not done.
4. **Nothing in the automations data is ever tidied.** Each workspace's log gets a "facts in" line every 10 minutes (Peak: 88 KB in
   5 days, about 6 MB a year, and the Settings log reads the whole file to show 25 lines). A shadow file is kept for every day for ever
   (about 50 KB a day for Peak) and `removed/` holds 138 old copies of automations from the rebuilds. Harmless today. Say how long
   to keep them and I will add the tidy-up.
5. **The nightly off-site backup now carries Peak members.** On 29 Nov you OK'd backing `outbox-auto-data` up whole, when it held
   only made-up people. Since 2 Dec it holds 12,723 Peak members (first name, email, plan, dates) in `people.json`. It is encrypted
   like the rest. Telling you because what is in it changed after you said yes.
6. **A value cleared in CourtReserve is not cleared here.** By design the 10-minute poll keeps the old value when a field comes back
   empty, so someone who stops being staff keeps the staff tag (and stays left out) and an ended plan's name stays. It errs on the
   side of not emailing. Listed in case you would rather the daily roster reset them.

## Fixed

All in commit `857fb17f` unless noted. Checks are in `auto/tests/auto-test.mjs` and `auto/tests/engine-test.php`.

| # | What | Where | Fix | Check |
|---|---|---|---|---|
| 1 | **Two connector runs at once lost people.** The 10-minute poll and the 3:10 am roster come from two timers. Both read `people.json`, add to it and write it back, with no lock. Whichever wrote last threw the other's work away (the poll only sends what changed, so a lost poll means missed check-ins and bookings). | `connectors.php` `oaIngest` | One run at a time per workspace (`people.lock`, 0600). | Twelve runs at the same instant, 400 people each: old code kept 400 of 4,800, new keeps 4,800. |
| 2 | **The unsubscribe link skipped the address when the account was already on the list.** Someone listed by account for another reason (a bounce in the old system) who then pressed Unsubscribe did not get their address added, so a second account with the same address could still be emailed. | `u.php` | Account and address both go on, whichever is missing. The first reason is kept. | Account pre-listed, link pressed: address added, reason unchanged; pressed again: nothing added. |
| 3 | **Amazon's bounce address would fetch and keep a certificate under any number of addresses.** Anyone who knew the topic's name could post messages naming the certificate as `...pem?x=1`, `?x=2` and so on. Each made the server call Amazon and keep one more file. No message could be forged; it was a way to fill the disk and tie up the page. | `send.php` `oaSnsHostOk`, new `oaSnsCertUrlOk`, `oaSnsVerify` | The certificate address must be Amazon's SNS host, https, the usual port, no `user@`, and a plain `/name.pem` with nothing after it. Every signed field must be text. The kept certificate is 0600. Checked before anything is fetched, under the test server too. | 8 bad addresses refused in the engine test; 6 more through the live-style page, with no certificate fetched, nobody suppressed and no line written. Amazon's real certificate and subscribe addresses still pass. |
| 4 | **An empty or cut-short CourtReserve read would have taken marketing consent off everyone.** The roster treats "not in today's roster" as "opted out". A 200 answer with nothing readable in it (a maintenance page) counted as a good, empty roster. | `courtreserve.mjs` new `rosterMembers` | The read stops on a failed page, a page with nothing readable, or no members at all. Nothing is sent on; the roster script alerts as it does for any failure. | 4 checks on made-up pages (no network). This file runs from `~/main` on the cloud machine, so it is in use from tonight's 3:10 am roster. |
| 5 | **The wrong-sign-in file only grew.** Every place that ever typed a wrong code stayed in `tries.json`. | `api.php` signin | Places not seen for 15 minutes are dropped when the file is next written. The 10-in-15-minutes pause is unchanged. | Old entries gone, the fresh one kept and counted. |
| 6 | **Speed: the date helpers remember their answers** (see Speed). | `lib.php` `oaDay`, `oaAt`, `oaAddDays`, `oaQuiet` | Same answers, kept for the request. | Remembered answers equal fresh ones across two time zones and both clock changes; the shadow rows and the week numbers are byte-identical before and after (md5) on made-up and on live data. |
| 7 | **The Outbox suite could not run.** The Peak desk's `desk-inbox.php` has loaded `desk-hiring.php` since 1 Dec; the test's throwaway desk did not have it, so the sender could not read the desk and the run stopped at "Bring the lists in again". Not a code fault. | `tests/outbox-test.mjs` (commit `4300fa4f`) | The fourth file is copied too. | 162/162. |

Test results:

| Suite | Before | After |
|---|---|---|
| `auto/tests/auto-test.mjs` (includes `engine-test.php`) | 413 passed, 0 failed | 444 passed, 0 failed |
| `tests/outbox-test.mjs` | crashed at line 311 (test fault, row 7) | 162 passed, 0 failed (after the repair, and again after the fixes) |

Each run builds its own fresh throwaway copy.

Deploy, Fri 4 Dec 9:12 am:

- Before uploading, all 37 live files under `outbox-092b0f/` were compared with what git last built: every one matched.
- Backup: `~/upload-backups/before-fable2-outbox-auto-20261204-091230.tgz` (0600, the 5 files).
- Sent with `~/bin/safe-extract.sh` (the README's way; this area has no deploy script of its own): `auto/api.php`, `connectors.php`,
  `lib.php`, `send.php`, `u.php`. **md5 match: 5 of 5.**
- Live after: page 200, `api.php` 401 signed out, a bad unsubscribe link 404, `lib.php` / `send.php` / `connectors.php` / `cli.php`
  and the seed files 404, `ses-events.php` GET 405 and junk POST 403, no syntax errors on the server's PHP 8.2, `cli.php check`
  reads as before (four workspaces, sending off everywhere, "live sending in this build: no").
- The 9:20 am poll ran on the new code: `people.lock` made, Peak still 12,723 people and 49 would-send, the others unchanged.

## Speed

| What | Before | After | How measured |
|---|---|---|---|
| Peak's week numbers for the list page (runs on every load of the Peak workspace) | 4.45 s, 4.85 s | 1.48 s, 1.68 s | On the server, live data (12,723 people, 35 automations), old code from the backup against the new, read-only, two runs each. Same result (md5). |
| Peak's shadow day (runs in the 10-minute poll) | 2.5 s | 1.0 to 1.5 s | Cloud machine, 12,700 made-up people. Same rows (md5). |

Why it was slow: for every person, anchor and step the engine built a new date object to ask the same few thousand questions ("day 1
of the month", "9 am that day") about a million times. Six automations made 90% of the work: the monthly one, the two birthdays, the
three "days since last visit" ones.

Measured and left alone:

- Reading `people.json` (11.5 MB): 0.06 s. A poll's merge and rewrite of it: 0.15 s.
- The page's state answer for Peak: about 150 KB of automations (91 KB of it is every saved version of every email), about 23 KB
  compressed. `app.js` and `app.css` go out compressed with a one-year cache.
- Memory: one Peak request peaks near 220 MB (limit 768 MB). It will need a look if a workspace ever reaches about 40,000 people.
- The Sixfold connector loops every job for every lead each poll. With 256 people it does not show.

## Clutter / dead code

- No dead functions found in the changed code; no debug output.
- Stray `php_errorlog` files on the server in `outbox-092b0f/peak/`, `peak-desk-28d38d/api/`, `prospects-47bfe6/api/`, `api/` and the
  site root. The Outbox one is 5 lines from a hand-run command on 1 Dec. They answer 403 from outside. Left where they are.
- `suppress.lock` on the server is 0644 (empty file, inside a 0700 folder). Harmless.
- Leftovers listed under "Needs Matthew" 4 (log, shadow days, `removed/`).

## Looked at and fine

- **The sender is off, and stays off.** `OA_SENDING_IN_BUILD` is false; Live is refused by the API; the sending switch is yours alone;
  cold outreach can never pick SES (refused in settings, in the rules and again at send time); the only "send" is the test file
  adapter, which needs the command line. Suppression is checked last and fails closed.
- **Sign-in on every endpoint.** `api.php`: every action after sign-in needs a signed-in user and a role in the named workspace;
  POSTs need the `X-OB` header. `cli.php` is command line only. `lib.php`, `send.php`, `render.php`, `connectors.php` answer 404 when
  asked for directly. `a.php` serves only image files by exact name from that workspace's own folder (no `../`). `u.php` and
  `ses-events.php` are public by design.
- **Unsubscribe links** are signed with the workspace's own secret, compared in constant time; GET changes nothing (mail scanners
  open links); POST is the one-click form mail apps use. The secret never reaches the page.
- **Bounces and complaints:** the message must name our topic and carry Amazon's signature over it, so another AWS account cannot
  sign for us. The only fetch the server makes is to Amazon's SNS host, no redirects.
- **CourtReserve connector:** GET only, one fixed host, the key read from `~/.ssh` and never printed or logged; nothing with a name
  is written on the cloud machine; `--facts` and `--roster` refuse without `--i-mean-it`.
- **Keys and codes:** none printed anywhere in the changed code; `cli.php check` and the page say only whether the AWS key file is
  there. User codes are kept hashed.
- **The page (`app.js`)** escapes everything it puts into HTML; the email preview sits in a sandboxed frame.
- **Workspaces as found live:** Peak, Sixfold 365 and Traverse are ON for the shadow only (your go, 29 Nov), sending off in all
  four. Left exactly as found. No client users.
- **The sponsor follow-up row in Outbox** (30 Nov): times shown in Colorado time, read-only wording; nothing to fix.
- **The hints patch** from the cut-off first attempt: each idea was checked on its own. The ingest lock, the unsubscribe fix, the
  certificate address check, the date memory and the test repair were redone and tested here. Its roster guard was moved into a
  function a test can reach, and now also catches a 200 answer with nothing readable in it.

Commits: `4300fa4f` (test repair), `857fb17f` (the six fixes and their tests). Not pushed.
