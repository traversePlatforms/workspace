# Field app code-quality pass, 29 Nov 2026

Scope: the field app, which is Sixfold 365's install and the Traverse editions built from it. Server (`traverse/app/api/rounds.php`
and the libraries beside it), the page (`summit-de59ae83/index.html`: phone, tablet and computer layouts), the service worker, the
customer pages, the cron tools, the editions build and the deploy scripts. Not the door-data pipeline.

## Summary

- Every line was read once: 13 read-only reviewers, each on one slice (rounds.php in 5, index.html in 6, the libraries, tools,
  build and deploy scripts in 2). About 140 findings came back. I checked each one against the code before touching it.
- **56 fixes are in and live** on Sixfold 365, the five editions, the practice copy and the Houston test install.
- **Two were serious.** A new client's company name could write PHP into its own sign-in file (a stranger with a card could have
  run code on the server). Square could mark a repeat customer's second job "Paid in full" from the payment for their first job.
- **39 items are not fixed and are listed for you below** (some group several small findings). They either change what staff see, touch money or outgoing email, or
  need your call.
- Tests: 672 of 683 passed before and after (the same 11 fail both times; none is in the app, see Tests). A new suite adds 63
  checks, all passing.
- Code lines: 127 added, 147 removed across the app code. The page is 584 bytes smaller. Decluttering was modest on purpose: I
  only removed what I could prove nothing uses.

## Fixed, by severity

### Security

| What | Where | Note |
|---|---|---|
| A new install's company name could close the comment in `rounds-codes.php` and run as PHP on every request. Reproduced by the reviewer (`**// system(...); /*` ran). The name in that comment is now letters, digits and plain punctuation only. | `api/traverse-clients-lib.php` (the `$php =` line, about 557) | High. Website checkout, signed-out |
| A newsletter subject kept line breaks, which went into the mail header as-is. | `api/care-lib.php` `careNlRender` | Low. An install's own admin, own mailbox |
| The tile cache's id and layer checks accepted a trailing line break (a second cache tree for the same pictures). | `api/satcache.php:39`, `:216` | Low |
| Answers fetched while looking through someone's eyes were saved under the super admin's own addresses, so they could show as his after "Back to mine" with no signal. Not kept now. | `summit-de59ae83/sw.js` fetch handler | Low. Super admin only |
| Taps made while looking through someone's eyes were queued and later saved as the super admin's own once "Make changes" was on. Nothing queues while looking only. | `index.html` `enqueue`, `enqueueSave` | Medium. Super admin only |

### Bugs that lose or misstate data

| What | Where |
|---|---|
| **Square marked a second job paid from the first job's payment.** `squareBalancePaid` only left out this job's own payments, so a payment already counted on the same customer's other job settled the new one. It now also skips anything another job or lead has counted. | `rounds.php` `squareBalancePaid` |
| **"Collected at the door" turned cents into dollars**: "75.50" became $7,550, which also sent the "settled" aftercare email. It is whole dollars now (76). | `index.html` job Done form |
| A JSON save that failed to encode wrote an **empty file and reported success** (one bad byte in a provider's error text could empty `jobnimbus.json`; the accounts file had the same shape). Now it answers false and keeps the file. | `rounds.php` `writeJsonAtomic`, `saveAccounts` |
| The payments export wrote a correction as `'-50.00` (text), so the column no longer added up to the file's own Total. | `rounds.php` `paymentsexport` |
| Tapping the Follow-up switch dropped `past` ("every past customer once"), so those customers silently never got theirs. | `rounds.php` `followupset` |
| Moving a job that had a part payment turned "Paid $350 so far" into "Deposit $350 paid". | `rounds.php` `jobsave` |
| A website-lead email queued while others were sending was dropped by the queue rewrite. | `rounds.php` `a365WebMailFlush` |
| Two requests ending together could each make the same customer from one lead. | `rounds.php` `ensureBookedCustomers` (lock) |
| The 365 newsletter showed 0 sent until its last run (`break 2` skipped the tally). | `rounds.php` `nlSweep` |
| A lead whose import was undone stayed in the morning email; a corrected name or phone showed the old one. | `rounds.php` `digest` |
| The permissions file was written in place; a request reading mid-write saw no permissions at all. | `rounds.php` `permset` |
| A Square alert read a `job` key that visit and no-job candidates do not have (PHP warning, wrong "website lead" flag). | `rounds.php` `squareConfirmAlert` |
| A Stripe event delivered twice at once passed the repeat check both times. Re-checked inside the lock. | `api/billing.php` `billingTakeEvent` |
| An unreadable edition `index.json` (mid-rewrite) unlinked every town a client install had. | `api/traverse-clients-lib.php` `tcLinkTowns` |
| **An edition's Backups screen found none of its nightly copies.** The build renamed the file name the screen looks for, but the nightly job writes `sixfold-backup-…` everywhere. Checked on the server: Yards and Roofing each hold 31 nightly copies their screen could not list. | `editions/build-editions.cjs:415`, `rounds.php` `backupget` |
| A customer import with a quote mark inside a note (`5" mulch bed`) swallowed every row after it, with no error. | `index.html` `csvRows` |
| Follow-up emails: "How many" set down then up again copied email 1 over emails 2 and 3. | `index.html` `careFuCard` |
| A phone-lookup run threw when a field was changed mid-run, and stuck on "Looking up…" if you left the screen. | `index.html` `runSkip` |
| A failed property lookup could hang for 95 s: stderr was a pipe nobody read. | `rounds.php` `proppull`, `lawnrange` |
| An oversized entry in a price-list spreadsheet died on memory instead of a plain refusal. | `rounds.php` `prcUnzip` |
| End-of-day report: "Not interested:spouse said no" lost its first letter (`:s*` for `:\s*`). | `tools/eod-report.php:195` |
| A failed backup on the server did not stop the practice or client deploy (the remote command's status was `rm`'s). | `ops/deploy-practice.sh:28`, `ops/deploy-client.sh:70` |

### Bugs on screen

| What | Where |
|---|---|
| **The "Add a house" form was one squeezed row** (inputs 26 px wide): a later button rule shares its class name. Rendered at phone, tablet and computer widths before and after. | `index.html` CSS `.crewadd` |
| **On a phone, tapping Undo on a toast opened the chat instead**: the chat button sat on top of it. Toasts are above it now, which also shows the chat's own "Not sent" toasts that were hidden under a full-screen chat. | `index.html` CSS `.toast` |
| The chat button only appeared after a page reload, never after a sign-in, and stayed on the sign-in screen after sign-out (still polling). | `index.html` `helpFab`, `signedIn`, `signinView` |
| On an edition, opening a customer's quote page saved it as the app's offline page, so the next open with no signal showed the quote page. | `sw.js` navigation rule |
| "Ask for a review" redrew a second customer page inside the left column. | `index.html` `drawCustomer` |
| On a computer with location allowed but no fix, the home redrew in a loop (search box wiped, five fetches each time). | `index.html` `deskHome` |
| Pick a day on the schedule never scrolled to a day that has a town set. | `index.html` `schedFocus` |
| Stats: every ad-spend Save or Cancel added another "Square payments are waiting" banner. | `index.html` stats `load` |
| Opening an alert already read took one off the bell. | `index.html` `alertsView` |
| One failed fetch turned the Money and Water lines off until a reload; Accounts kept its permissions skeleton the same way. | `index.html` `moneyLine`, `permLoad` |
| Crime map credit links opened in the app instead of a new tab. | `index.html` `crimeMapView` |
| Territories crashed ("need signal") on an install with no towns yet; a cut-off sign-in link left a blank page. | `index.html` `drawTerritories`, `boot` |

### Speed

| What | Gain |
|---|---|
| Office, quote, manager and Jen's admin sign-ins replayed the leads and jobs logs on **every request** for a check that only matters when the request names a lead or job. Polls skip it now. | Two log replays saved per poll. Not timed on live data |
| `regionLabel` decoded index.json per call, inside loops. Once per request now. | 0.51 ms per call measured on the 101 KB index; about 3.5 s on the Security edition's 6,841-neighbourhood list |
| `report` and the JobNimbus list decoded every town's door file. Only towns with marks (or a booking) now. | The same pattern cost Results 27 s before its own fix in October; not timed here |
| Customers export scanned every visit for every customer. One pass. | n × m to n + m |
| Around-our-jobs: crew and office each threw away the other's cache. One signature for non-admins. | One rebuild instead of alternating |
| Route plan list sort used `localeCompare` with options per compare. One collator. | 156 ms to 6 ms on 3,000 rows, 515 ms to 15 ms on 9,000 (node) |
| Pipeline: two page-wide listeners were added on every visit, each holding its old lead list. Bound once. | A leak, gone |
| Pipeline search and the neighbourhood picker rebuilt on every key. They wait about 0.2 s. | Fewer full rebuilds while typing |
| Small aerial maps on lead cards were never taken down (one per card per redraw, each with a resize listener). | A leak, gone |
| The Office tab polled twice a minute while hidden. | No requests from a hidden tab |
| The search warm-up never covered client installs (regex without digits). | Their first search no longer rebuilds the index. This tool is not shipped by any deploy script, see below |

### Declutter

- 34 CSS rules and 3 selector parts for classes nothing sets (the old jobs-board grid and a few others). Proven by a whole-word
  search of the page outside its stylesheet, the customer pages, the build and the 365 site.
- Removed: `a365AerOnly` (server and page, "no longer used" by its own comment), `tcCidOf`, the `if (false)` walks card, a one-pass
  `for` loop, two unused variables.

## Tests

| | Before | After |
|---|---|---|
| The 11 app suites that run on this machine | 672 pass, 11 fail | 672 pass, 11 fail (the same 11) |
| New: `traverse/app/review-fable-1129/tests/fable1129-test.mjs` | | 63 pass, 0 fail |

- The 11 that fail are not from this pass and not in the app's code:
  - 9 in `mailstats`: they test the Outbox page, which has changed since (22 Nov: 112 of 112).
  - 1 in `trial-copy-check`: the website build is not run here.
  - 1 in `words-same`: it only passes while one old edit is uncommitted.
- Five suites had the Windows Chrome path hard-wired. They now use `CHROME`, or `/usr/bin/google-chrome` off Windows.
- The new suite runs the shipped functions cut from the source (Square, the JSON save, the export line, the codes file with the
  attack name, the service worker's fetch rule, the import reader), one throwaway install on PHP's test server (follow-up switch,
  report, backups, permissions) and the stylesheet in headless Chrome at 430, 820 and 1400 px.
- About a third of its checks only confirm the fix is present in the source (they do not run it): the page fixes that need a
  signed-in screen with data. The existing browser suites (lead fixes, customer form, pay now, measure, stay signed in) ran the
  changed page end to end and passed.
- The 10 older harness suites (auditfix, billlock, deep, care, fbleads, satcache, storm) still need the Windows scratchpad data
  and were not run.

## Deployed

| Step | Result |
|---|---|
| `deploy-app.sh fable-review-1129 --check` first | 33 of 74 files differed, exactly the files changed here; live matched the commit before this pass byte for byte |
| `deploy-app.sh fable-review-1129` (19:12 UTC) | Backup `~/upload-backups/before-fable-review-1129-20261129-191241.tgz`; MD5 MATCH (74); templates MD5 MATCH (74); six versions match; **all checks passed** |
| `deploy-practice.sh` | backed up, MD5 MATCH (25), **all checks passed** |
| `deploy-client.sh c-houston-lawn-test` | **all checks passed** |
| Live, from the server | `rounds.php` md5 equals local (`9384a925…`); all 8 APIs answer `company` 200 and `leads` 401 signed out; pages 200; the new `sw.js` and CSS are served; the tile cache refuses the line-break id (400); no new PHP errors |
| Live, signed in (Claude Check, read only; no code printed) | Sixfold 365 and Yards: sign-in, `me`, `regionsig`, `alertcount` all 200; sign-out 200 |

Commits on `main` (not pushed): `c77e016f` libraries, `e7e22870` API, `55860a53` page and service worker, `9902f8ed` build, tools
and deploy scripts, `5e7b1676` tests, plus the Chrome path commit before them.

## Left for you

Not fixed, because each one changes what people see, touches money or outgoing email, or needs your decision. None is deployed.

**Decide first** (items 1 and 2 were decided and fixed the same day, see the section after this list)

1. **Charge the card for money already collected.** A job marked Done with $150 collected in cash still shows "Charge the $150
   balance to their Visa" and "Balance $150 still owing"; one tap and a confirm charges it. The aftercare side already counts the
   cash (`jobOwedNow`). Fix: the job card and `jobcharge` subtract what was collected. `index.html` about 8355-8371, 8411, 8455.
2. **Jen's admin account can open your calendar and My doors** by asking for them by name, and add or delete entries on your
   calendar. Stats refuses this; `calendar`, `calsave` and `mydoors` do not. The 15 Nov spec does not name calendars, so this may
   be as you want it. `rounds.php` about 7110-7130, 6240.
3. **Follow-ups, aftercare and newsletters never send on a `c-<slug>` client install**, and its unfinished trial is never swept:
   `care-sweep.php` and `setup-trial-sweep.php` only look at `traverse*-rounds.php`. Houston (billing off) is the only one today.
   I did not turn this on because it starts emails and billing actions on an install.
4. **A walker's note on a door walk is thrown away** while the app says "Note saved" (`walkdone`, `rounds.php` about 10156).
   Lead walks are fine. It needs a place to keep the note.
5. **Storm list before the role checks.** `hail` and `hailmap` answer with only the cookie checked, so "See scores" turned off
   for crew, or a phone signed out by another sign-in, still gets storm days (no customer data). `rounds.php` 2308-2326.
6. **A signed-in person can make the server call any https address** by subscribing a made-up push endpoint, and read the reply
   in the test's error. Fix: allow only the real push hosts. `api/webpush.php:232`.
7. **Texts have no per-person limit** (`smssend`). Texting is off, so this only matters when it goes on.
8. **Stripe events are not ordered.** A late "past due" arriving after "active" would show a paid install as past due and lock
   it in 3 days. `api/billing.php` `billingTakeEvent`.

**Bugs, smaller**

9. Pipedrive: more than 25 won deals in one run, and the rest are skipped for good (`syncPipedrive`, about 13490).
10. Phone alerts: the 5-minute job can overwrite a subscription made while it was sending (`pushcron`, about 10550).
11. The quote login's "Taken on by" note is written before checks that can still refuse the request (about 4473).
12. The search index rebuild (near 900 MB) has no lock, so several can run at once after a town upload (`searchIndexFile`).
13. `deploy-app.sh` only checks the page for a stale build, not `rounds.php`; an API-only edit deployed without a build sends the
    editions' old API and still says all checks passed. The practice and client deploys have no stale check.
14. `search-index-warm.php`, `square-check.php`, `meta-leads.php`, `clickup-leads.php`, `social-queue.php`, `skip-trace.php` and
    `eod-image.php` are shipped by no deploy script, so fixes to them (one here) do not reach the server by a deploy.
15. Signed-out visitors can read staff names and lead routing from `?action=company` (`handTo`, `metaMine…`, `webMineTo`).
16. The set-password link's token goes in a query string (`pwinfo`), so it lands in the access log while still usable.
17. Three "Sign out" buttons (terms, measure, locked screens) skip the step that stops phone alerts to that device.
18. The top bar lights the wrong button when two items share a key (Customers and Payments; Import and Company).
19. About 15 buttons have no failure handler, so with no signal they grey out or do nothing (End plan, Start this plan,
    "Sent lately", Connect Square, others). List: `index.html` about 13011, 15172-15987.
20. Several small settings files are read, changed and written with no lock (`mailtpl`, `kit.json`, customer documents,
    `careplanset`, `mywalks` seen times, sheet links). Two taps at once can lose one.
21. Import ids are 24 random bits a second: about a 5% chance of one clash in a 5,000-row import.
22. `calfeedurl` under view-as shows or creates the viewed person's private calendar link (super admin only).
23. Six text colours use `--muted`, which is defined nowhere, so that text is full ink instead of soft.
24. `.jnrow`, `.alist`, `.sqrow` and the `pop` animation each mean two things; the later rule wins. Small visual effects.
25. The view-as bar covers the Home tab on a phone; the practice copy's filter bar sits 30-40 px too high.
26. Other maps (door map, hail, crime, aerial viewer) are not taken down either; same leak as the small ones fixed here.
27. Eight `if (S.regions)` tests are always true, so a screen opened before the towns load never fetches them.
28. Smaller ones in the tools: the end-of-day Messenger count stops at 100; Facebook forms past 100 are not polled; a carousel
    with no images is marked posted; a client slug over 38 characters cannot connect Facebook, Google or Jobber; a client named
    with an apostrophe fails the build.
29. The mail tracker reads every install's whole sends log for each open or click, and for any made-up id.
30. The tile cache's "no photo" markers are never cleaned and sit outside its size cap.

**Speed, not done**

31. Communities decodes every town's door file on each open, with no cache (the pattern fixed for around-our-jobs).
32. `houseFacts` and `streets` decode a whole town to answer about one house.
33. The Square page makes one Square call per customer per open (30 customers = 30 calls); a day's file cache would do.
34. Plan state loops the whole visits log and jobs list once per customer (`care-lib.php`).
35. `pipeStage` runs about 15 times per item per draw; the computer workspace restyles pins in O(n²).
36. Chat and radar polls keep running in a hidden tab.

**Declutter, not done**

37. The older quote builder (`kitQuoteView` body, `kitPriceC`, about 120 lines) looks unreachable. I could not prove it to the
    standard used above, so it stays.
38. `chooseView` and `dnavItems0` carry branches that cannot run; `eod-report.php` computes about ten values it never prints
    (one of them replays the leads and jobs logs).
39. Twelve more exact-duplicate or fully overridden CSS rules; five copies of the map credit handler; two copies each of the
    NAIP search, the haversine, the OAuth launch and the iCalendar escape; eleven identical append helpers.

## Added the same day: Matthew's two decisions (items 1 and 2 above), fixed and live

**1. Money collected at the door is never charged again** ("yes fix the cash charge issue").
- The job card works out what is still owing after the door money. With $150 owing and $150 collected it offers no card charge and no
  pay link. With $75 collected it offers "Charge the $75 balance". "Balance still owing: charge the card on file" shows only for a real
  remaining balance.
- The server refuses too: `jobcharge` charges only price less deposit less door money, refuses a request for the old amount ("The balance
  is now $75"), and refuses outright when the door money covers it ("The crew collected $150 at the door, so nothing is left to charge.
  Mark the job paid instead."). `jobpaylink` makes its link for the same remaining amount.
- When the rest is then paid by card or link, the door money is written first as its own payment, so Payments and receipts show it apart
  from the card instead of counting the whole balance as the card's.
- Unchanged on purpose: "Mark it paid" still shows the whole balance. That is how the office records the door money when it covers
  everything; until someone marks it, the job still counts as owing in Stats and the "balance to collect" reminders.
- One source, so every install has it. The card-on-file button itself only exists on Sixfold 365; the server rule is in all of them.

**2. Your own calendar, doors and the rest are yours alone** ("Jen should have access to calendar and door but she shouldn't have access
to my personal calendar or doors").
- One rule, `superPrivate()`: a super admin's name asked for by anyone who is not a super admin is refused (403). It is on every action
  that takes a person by name: `calendar`, `calsave` (add, change, delete), `mydoors`, `stats`, `myleads`, `mywalks`, `myjobs`, `mygoal`,
  `hoursset`. Admins, the office, managers, crew, in every install.
- The calendar's person picker leaves you out. Everyone else's calendars, doors and stats open for admins and the office exactly as before.
- You keep everything: your own, everyone else's, and view-as.
- Two places the office still needs something of yours, kept narrow:
  - A walk or job booked with you still opens by itself from the walk desk or Jobs board; your list of them does not.
  - On the walk desk's day view and in a booking clash, your own entries show as "Busy" with their time, so a walk can be booked around
    them without anyone reading them. Your work hours can still be read for booking, not changed.
- The calendar feed (.ics) was already safe: it opens only with each person's own secret link.
- Not changed: the leaderboard and team totals still count you where they did (Jen's admin account already has you hidden there since
  15 Nov; an office account still sees your name on the board, and a tap on it now says "Not allowed").

**Tests:** the new suite is 88 checks, all passing (25 added: the charge rule run with six money cases, the job card's balance, and a
throwaway install with a super admin, an admin, an office account and a crew account trying each action). The 11 existing suites: 672
pass, the same 11 fail as before.

**Deployed:** `deploy-app.sh fable-decisions-1129`: backup `before-fable-decisions-1129-20261129-194247.tgz`, MD5 MATCH (74), templates
MD5 MATCH (74), all checks passed. Practice copy: MD5 MATCH (25), all checks passed. Houston test: MD5 MATCH (17), all checks passed.
Live from the server: `rounds.php` md5 equals local, all 8 APIs carry the two rules and answer 200 / 401 as expected, no new PHP errors.
Signed in read-only as the Claude Check admin on Sixfold 365: its own calendar and another person's open (200); yours by name is refused
(403) for calendar, My doors, stats, walks and jobs; you are not in the calendar picker. Commit `06037e51`.

**Not tested live:** a real card charge after door money (it would move money). It is covered by running the shipped charge lines with
stand-ins, not by a charge against Square.

## Notes

- The mailstats suite's 9 failures belong with the Outbox work, not here.
- `DEPLOY-ROUNDS.md` has not been kept since 6 Oct, so this deploy is recorded here and in the commits, not there.
