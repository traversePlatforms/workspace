# Code review, 29 Nov 2026: Peak desk, Peak sender, Outbox (and automations), Prospect Desk

Asked for by Matthew on 29 Nov ("do a good scan and fix any bad code ... help it speed things up, declutter code").
Scope: `matthew/peak-pickleball-sponsorship/app/` (desk), `.../mail/public/` (sender), `assistant/outbox/` (Outbox and `auto/`),
`traverse/prospect-desk/`. About 1.5 MB of PHP, JS and HTML. Nothing was sent during the work: every test ran on throwaway copies.

## In short

- 14 real defects fixed, tested and live. Seven of them were on a path that can send an email.
- Nothing sent a wrong email that I can see in the live logs. The one defect with a visible effect was the send rate (below).
- 2 slow paths fixed. Three other "slow" suspicions were measured on the server and left alone (1 to 13 ms).
- The code has very little dead weight: every function in all four areas is used, bar three small ones. Three unused CSS rules removed.
- Tests before: Peak desk 914/914, sender 195/196, Outbox 154/157, automations 246/246, Prospect Desk could not start (Windows-only
  browser path), its queue test 49/49. After: 921/921, 203/203, 157/157, 247/247, 164/164, 49/49.

## Fixed and live

### Emails that should not go (top severity)

| # | What | Where | Notes |
|---|---|---|---|
| 1 | **Lists sent at half the set rate.** The hour's allowance counted "the last 60 minutes", and a run spreads its emails over up to 55 minutes, so the next hour's run still saw them and sent nothing. Live `run.log`, 24 Nov 10:00: "this hour's 6 already went"; sends landed about every other hour. Now it counts the clock hour. | `mail/public/lib.php` `pmHourBudget` | **Changes what a future list does: 6 an hour now means 6 every hour.** Both lists are finished (0 waiting), so nothing changes today. See "For Matthew" 1. |
| 2 | **A log that cannot be written led to the same people being emailed again every hour.** "Already emailed" and the hour's count come only from the log's `sent` rows, and a failed write was silent. Now a `try` row is written before each email; if that fails, nothing is sent and the run says why. | `lib.php` `pmLog`, `pmCronRun` | Needs a full disk or lost permissions to happen; it has not happened. |
| 3 | **Adding an unsubscribed (or bounced, or STOP) address by hand and taking it off again erased the unsubscribe.** Lists still skipped the person ("already emailed"), but a desk email or a Cc could reach them. | `lib.php` `pmState`, `suppress` row | Confirmed on a throwaway log before the fix. |
| 4 | **`desk.php as "<person>" osend` sent a real email** (J.A.R.V.I.S. acting for the outreach account), against the rule that nothing is emailed that way. `myset` (a person's reply address) was open too. Both are refused now. | `app/api/desk.php` `$NO` | Latent: the outreach templates are still drafts, so it could not have fired yet. |
| 5 | **A tour cancelled through `desk.php as` emailed the visitor a cancellation** when its invite had gone out. The `mail: false` the code sets was ignored for cancellations. Now nothing is emailed from that path. | `app/api/tour-mail.php` `tmAfter` | Tour confirmations are live, so this one was reachable. |
| 6 | **Don't contact missed an email held on an "add the new details to" entry.** A person keyed by name or phone, whose email came later, was hidden on the card, but a typed desk email, an Inbox reply or a tour confirmation to that address passed. | `app/api/desk-store.php` `deskNoContactOf` | The sender reads the same list, so it is covered too. |
| 7 | **Automations: an unsubscribe could be written over.** The suppression list was read, changed and saved with no lock; the connector poll runs every 10 minutes. With 12 saves at once the old code kept 1, 10 and 7 of 12. Now every change takes the workspace's lock. | `auto/public/lib.php` `oaSupEdit`, `u.php` | Sending is off in this build, so nobody was emailed; the list itself could have lost entries. |

Also on the send path, smaller:

- **STOP is read with a polite word first, or "us"** ("Please stop", "please unsubscribe", "Hi, please remove us", "Stop sending
  these", "No more emails please"). They were logged as ordinary replies. `lib.php` `pmIsStop`.
- **The name in `To:` is quoted.** A desk name with a comma or an address in it ("Doe, Jane") was read as two mailboxes. `lib.php` `pmMime`.
- **Don't contact fails closed** if the desk's code is ever older than the sender's, and the other list is read fresh before each email.
  `lib.php` `pmDeskLoad`, `pmSkipNow`.
- **An Inbox reply always goes to the person who wrote.** An address in the request used to win. `desk-inbox.php` `inReply`.

### Access

- **The My leads check read the id in the address, the save acted on the id in the body.** A seller who knew a hidden email's id could
  claim or answer it. Both are checked now. `desk.php` (Inbox gate). Hard to reach: I found no place a seller is shown those ids.

### Speed

- **Peak desk: a website look-up held the desk's one lock while it fetched pages** (12 seconds a page, up to two minutes). Every other
  save, the sender's notes and bookings waited behind it. The fetch now runs outside the lock (`lockPause` in `desk-store.php`). The
  paid Hunter search stays under the lock on purpose, so two at once cannot pass the same "searches left" check.
- **Prospect Desk: one page load decoded the 1 MB log four times.** It is now read once a request while unchanged
  (`logRows`). About 15 to 20 ms saved per load on a 1 MB log; small, and it grows with the log.
- **Automations:** the time zone object is kept per zone instead of being built for every person, anchor and step.
- **Peak desk:** the desk-email numbers read the settings file once, not once per sent email.

Measured on the server and left alone: the sender's log replay (1 ms), its desk import (13 ms, 3 ms warm). The reviewers' ideas to
cache those would add risk for nothing.

### Declutter

- Three CSS rules nothing uses (`.warnc`, `.daygrp`, `.newinfo`) out of the desk page; one unused line in `oaWhyNot`.
- 149 lines added, 39 removed across 16 files. More was added than removed because each fix carries a test (58 of the added lines are tests).
- No leftover debug output anywhere. Every JS function in the three pages is referenced.

### Tests repaired

- Prospect Desk's page test had a Windows-only Chrome path, so it could not run on the cloud computer. It runs now (164/164).
- Outbox: three checks had failed since 28 Nov. The test wrote "called 3 days ago" from a fixed date (16 Nov) while the page's Bring in
  uses the real clock, so the call fell out of the 14 days. Not a code fault.
- Sender: one check still expected a follow-up on the shared Today after a reply to a list email. Since the 24 Nov My leads change that
  reply is Matthew's alone and gets none (the desk's own suite checks this). The check now matches.
- New checks: desk +7, sender +8, automations +1.

## Deployed

All on 29 Nov, about 18:35 to 18:55 UTC. Before each file went, the live copy was compared with what git had last uploaded (all matched).

| What | Files | Backup | md5 after |
|---|---|---|---|
| Automations | `outbox-092b0f/auto/lib.php`, `u.php` | `~/upload-backups/outbox-092b0f_auto_*.before-fable-review-20261129` | a8032f93…, baffcc36… (match) |
| Prospect Desk | `prospects-47bfe6/api/desk.php` | `~/upload-backups/prospects-47bfe6_api_desk.php.before-fable-review-20261129` | f846f1d7… (match) |
| Peak desk | `index.html` (minified), `api/desk.php`, `desk-store.php`, `desk-inbox.php`, `desk-email.php`, `tour-mail.php`, by `tools/deploy-desk.sh` | `~/upload-backups/*.before-fable-review-20261129` | "deploy: OK", 6 files, md5 match |
| Peak sender | `outbox-092b0f/peak/lib.php` (assembled; every other Outbox file was already identical to live) | `~/upload-backups/outbox-092b0f_peak_lib.php.before-fable-review-20261129` | bbec2c57… (match) |

Live checks from the server: each page 200, each API 401 signed out, the click link 302 to peakpickleball.us, the unsubscribe and open
pages 200, `/go/<code>` 302, the booking page 200. `cron.php check` and `stats` read as before (connected, both lists done, 0 waiting).
The sender loads the desk's code and reads both lists with no error. `cli.php check` for the automations: four workspaces on, sending off.
`desk.php as ... osend` and `myset` answer REFUSED (exit 3).
After the upload: the 12:00 hourly run (19:00 UTC) wrote its usual line with the new sender code, and the 18:50 connector poll took
the new suppression lock in three workspaces with the lists unchanged in size.

Not uploaded: `tools/assemble.mjs` now copies `peak-logo.png` (build tool only; the live logo is already there).

## For Matthew

1. **The send rate.** A list set to 6 an hour will now send 6 every hour, about twice what the last two lists actually did. If the
   slower pace was welcome for the mailbox, set the rate to 3 before the next Start.
2. **Tour confirmations ignore the do-not-email list** (unsubscribed, STOP, bounced); they check only the desk's Don't contact.
   A seller who books a tour for someone who unsubscribed sends them a confirmation. Not changed: a confirmation for a visit they
   asked for may be what you want. Say which, and for bounced addresses.
3. **Booking links die once a company leaves the list.** After a reply the company moves on, lists.json drops the person, and their
   `{book}` link answers "That link did not work". Clicks and opens for them stop counting too. Fixable (look the person up in the
   `sent` rows); it changes what an old link does, so it is yours to call.
4. **Two STOP false positives are older than this review and still there:** a reply that opens "Stop by anytime" or "Remove the
   Tuesday slot" is read as STOP. Rare; tightening it risks missing a real STOP.
5. **Sessions end only at someone's next sign-in** (desk, 60 days; Prospect Desk the same). An old cookie works until then. Low.
6. **Any seller or expo sign-in can call the sender's `emailed` / `emailreply` / `emailbounce`** on the desk. The comment says "key or
   a seller's sign-in", so it looks meant; a service key only would be tighter.
7. **Push alerts accept any https address** as a device endpoint, so a signed-in person can make the server post to a host of their
   choosing. Low; the fix is a list of the four push services.
8. **Alerts hold their lock across the push and email calls**, so one slow phone endpoint (10 s) can stall saves. Not changed: it
   needs the queue restructured.
9. **The desk page reloads everything after every save**, including the fixed seed content. A slimmer reload is a real change to
   the page, so it is listed, not done.
10. **`webpushDecrypt`, `wpEcdsaRawToDer` (desk) and `pmUnsubUrl` (sender) have no callers** outside tests. Left in: the first two
    belong to a copied library, the third is used by a test of the unsubscribe page.

## How it was done

Two read-only reviewers went through the desk and the sender plus Outbox; I took the automations and the Prospect Desk, then verified
every finding against the code (and the live run log for the rate) before touching anything. Findings that did not hold up or were not
worth the risk are not listed as fixed. Commits: 51483578, 0d22e0eb, 1bd737f9, 5e111088, 06e167e9.

## Added later on 29 Nov: "No emails should go to anyone who has unsubscribed" (Matthew's decision on item 2)

One rule now sits at every way an email leaves these apps. The do-not-email list is everyone who unsubscribed, replied STOP, bounced
or was added by hand, plus the desk's Don't contact marks.

- **Peak sender** (`mail/public/lib.php`): `pmNoEmail()` is checked in tour confirmations, updated invites and cancellations
  (`pmTourSend`, which had no check), desk emails and Inbox replies (`pmDeskSend`), each copied address, and as the last gate inside
  `pmSendOne`, which every email passes through. A refusal is written to the log (`refused`, with the path and the reason).
- **Peak desk** (`app/api/tour-mail.php` `tmMayGet`, used by every desk path): tours booked by a seller or on the booking page, tour
  moves and cancellations, typed emails, the outreach account's emails, Inbox replies and Reply all. The seller reads, for example,
  "Not sent: This person unsubscribed: no email sent." A tour is still booked; only the email is held, and the tour shows why.
- **It fails closed.** If the list cannot be read, nothing goes: the sender, the desk, the Prospect Desk's queue (it stops and the
  messages keep their place) and the automations sender (which also never writes over a list it cannot read).
- **Prospect Desk** already skipped unsubscribed, bounced and Not interested companies at send time; now tested by name.
- **Outbox automations** already checked the suppression list last before a send (sending is off in this build).

Tests: desk 927/927 (+6), sender 208/208 (+5), automations 250/250 (+3), Prospect Desk queue 51/51 (+2), page 164/164, Outbox 157/157.
Live 29 Nov about 19:40 UTC, backups `~/upload-backups/*.before-no-email-unsub-20261129`, md5 matched: `peak-desk-28d38d/api/tour-mail.php`
and `desk-email.php`, `outbox-092b0f/peak/lib.php`, `outbox-092b0f/auto/lib.php` and `send.php`, `prospects-47bfe6/api/desk.php`.
Checked on the server: both addresses on Peak's live list are refused, a made-up address is not, the desk loads the sender's rule,
all four automation lists read fine, pages and APIs answer as before.

Not done, and why:
- **Complaints.** None of these senders gets a complaint feed (they send from ordinary mailboxes, and the automations have no sender
  yet), so there is nothing to read. A complaint someone forwards has to be added by hand in Outbox; when the automations get a real
  sender (SES), its complaint feed must be wired to the suppression list before sending is switched on.
- **The booking page** is covered by the same function as a seller's booking and is tested at that level, not through the page (the
  suite's hourly booking limit left no room for one more page booking).
- **Test emails to yourself** follow the rule too: an address on the list gets none.
- The desk's two files went up one by one, not with `deploy-desk.sh`: the script wanted to send someone else's newer `jv-chat` files
  as well, which are not mine to deploy.
