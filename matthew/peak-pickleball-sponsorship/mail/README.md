# Peak outreach email (built 17 Nov 2026)

Hourly batches of plain-text emails, sent as **Peak Partnerships <partnerships@peakpickleball.us>** (the shared mailbox, since 19 Nov 2026
evening; before that Matthew's own Peak Outlook), to two lists from the Peak desk: sponsor
prospects and expo-space rental leads. Built on Matthew's ask of 17 Nov ("sending X amount out each hour until our list is tapped").
**Nothing has been sent. Each list starts PAUSED; only Matthew's Start on the page sends.**

- **Page (since 17 Nov evening): inside Outbox**, https://traverseplatforms.com/outbox-092b0f/ (the Peak section; see `assistant/outbox/README.md`). Outbox's sign-in is the way in; the old Peak code (`~/.ssh/peak-mail-code.txt`) is no longer used. The old address `/peak-mail-31dc56/` forwards to Outbox and keeps `oauth.php` (Microsoft's registered redirect), `r.php`, `u.php` and `cron.php` as pointers to the Outbox copy.
- **Where this source goes:** `public/` goes up as `public_html/outbox-092b0f/peak/` (built by `assistant/outbox/tools/assemble.mjs`, which adds a `site.php`). Without a `site.php` the same files still work stand-alone at `/peak-mail-31dc56/` (that is how the test runs them).
- **Data:** private data lives in `~/www/traverseplatforms.com/peak-mail-data/`
  (0700, never in git): app keys, sealed Microsoft token, hashed code, lists, `events.log`, `run.log`.
- **Microsoft:** the Entra app "Matthew outreach" in Peak's tenant. It uses delegated `offline_access User.Read Mail.ReadWrite Mail.Send`
  and redirects to `/peak-mail-31dc56/oauth.php`. If sign-in says *Need admin approval*, Peak's Global admin grants consent once
  (the page shows how).
- **Hourly run:** `sixfold-tools/morning-email.php` (the hourly SiteGround cron) starts `cron.php run` in the background. Each run:
  1. reads the inbox and junk folder for replies and bounce notices. It only reads; it never moves, marks or deletes mail.
  2. skips anyone the desk has since moved on.
  3. sends up to the hourly rate (default 12, max 30; 10 on the first sending day), spread over about 55 minutes. Sending runs only
     inside the window (Mon–Fri 9–4 Colorado time, with holidays off).
- **Safety:**
  - Start is refused while:
    - a template still says DRAFT
    - Peak's postal address is missing
    - Microsoft isn't connected
  - Editing a template, or a re-import that adds people, pauses a running list.
  - A list pauses itself if its bounces pass 8% after 20 sends.
  - Both lists pause if Microsoft blocks the mailbox.
  - Unsubscribed, bounced, STOP and hand-added addresses are never emailed.
  - Every web address in an email goes through `r.php` so clicks are counted.
- **Opens (18 Nov, a setting, on by default):** each email goes as MIME multipart/alternative: the plain text as before, plus the same words in HTML ending in a 1x1 image from `o.php`. First open, total opens and last open are counted per person; the page shows open, click, reply, bounce and booking rates per list. Opens are rough: Apple Mail loads the image as the email arrives (high), Outlook often blocks images (low). The image slightly lowers inbox placement. Off = plain text only.
- **Book a time (18 Nov, off until Matthew turns it on):** `{book}` in an email is the person's own link to `b.php`. They pick a tour or call time from the weekly hours in Settings (no calendar is read). A booking is logged (`booked`), goes on the Peak desk as a tour (`deskBooked`, Meeting / tour booked), and Matthew gets a short heads-up in his Peak Outlook (matthewsharpe@peakpickleball.us, from Peak Partnerships through Microsoft Graph, 16 Dec 2026; `pmNotify`; it used to go to his Traverse Gmail through the website's mailbox). Replies are never moved or hidden: they stay in Matthew's inbox. Start is refused while an email has `{book}` and booking is off.
- **The Peak desk (18 Nov):** the sender requires the desk's own code (`public_html/peak-desk-28d38d/api/desk-store.php`):
  - the lists are read through it (the same reading as the desk);
  - after each send `deskEmailed` (ref = the send's own id, `pm-...`); a reply `deskReplied`, a STOP or unsubscribe `deskReplied(stop)` (Not now, back in 90 days, unless a person owns the company: then the owner gets a follow-up today); a bounce `deskBounced`; a booking `deskBooked`. All by "Peak email".
  - **Matthew's own sends stay his (16 Dec 2026, Matthew: "no one should have access to my own personal automations", "besides you and i").**
    A send as Matthew (`pmAsMe`: the Hot leads list) goes on the desk card as "Sent to <address> (automatic email)" by "Emailed by Matthew"
    (`PM_BY_ME`): no subject, no list name. Every other list keeps its subject, by "Peak email". The lists, their words, queue, logs and
    stats are behind Outbox's own sign-in only (Matthew's code; Claude Check's code reads only); Peak staff come in through the desk
    handoff, which makes an Automations session only, so Sending, this sender's api.php and the header stats answer 401/403 for them, and
    view-as on Sending is refused (409). Their J.A.R.V.I.S. chats read Automations only. Tests: `assistant/outbox/tests/company-apps-test.mjs`
    (Cammie, Nneka, Tyler, Scott, Brandon at both levels), `tests/mail-test.mjs` (the card line). Not changed: a reply to his send shows on
    the card with its own subject and words ("in Matthew's mailbox"), as since 19 Nov.
  - A desk write that fails never stops or repeats a send. It is logged (`desk` rows) and retried at the start of each hourly run (48 tries, then shown as given up). The page and Outbox say how many are waiting.
  - **Skipped** (a setting, on by default): a company someone owns (any owner but "Peak email"), or one a person touched in the last 14 days, as well as the desk stages beyond To contact (except Emailed / Contacted set by this sender). The counts are on each list ("Skipped on the desk: owned by someone, 3"), and each company is checked again just before its email.
- **Tour confirmations from the Peak desk (19 Nov 2026; OFF until Matthew approves the wording in the desk, More, Settings):**
  - When someone books, moves or cancels a tour with the contact's email and the box ticked, the desk (`app/api/tour-mail.php`) writes the email and a calendar invite. The .ics has one UID per tour and a SEQUENCE per version, with METHOD:CANCEL on a cancel.
  - `pmTourSend()` here sends it from this mailbox, once per ref. The check runs under a lock against `events.log` (rows `tourmail`).
  - It is outside the lists, the hourly rate and the sending window. No open image, no tracked links.
  - Outbox counts them and flags the ones not sent. Retry is on the tour in the desk.
  - A calendar's "Accepted:" answer is not read as a reply.
  - The wording and a sample invite are in `tour-confirmation-DRAFT.md`.
- **Desk emails and booking links (19 Nov 2026; both OFF until Matthew turns them on in the desk, More, Settings):**
  - A seller writes an email on a card (`app/api/desk-email.php`); `pmDeskSend()` here sends it from this mailbox, once per ref (`dm` + 10 hex), with Reply-To the seller's own address if they set one. Rows `deskmail`; Outbox counts them and flags the ones not sent (Retry is on the card). Never to the do-not-email list.
  - `{book}` now leads to the desk's own booking page (`app/api/book.php`, public at `/peak-book/`): b.php counts the view (`bookview`, `desk: 1`) and sends the person on with a link the desk signs (`pmBookDesk`). One shared schedule for the whole desk; a booking there is logged here as `booked` too, so the rates stay right. Start's `{book}` check follows the desk's Booking links switch.
  - Wording, the booking page and how to turn them on: `desk-email-and-booking-DRAFT.md`.
  - Who meets visitors (20 Nov): the booking page, its .ics and the tour confirmation/cancellation emails name the desk setting More › Settings › Booking links › Who meets visitors (`{meet}`), never the seller; empty (as now) leaves the name out. The email is still signed by whoever booked it (`{me}`). The seller stays the tour's host inside the desk.
- **Peak Partnerships (19 Nov 2026 evening):** Matthew made the shared mailbox "Peak Partnerships" <partnerships@peakpickleball.us> in Peak's
  Microsoft 365, with Send As and Full Access for himself, and added the delegated permissions Mail.Send.Shared and Mail.ReadWrite.Shared
  (admin consent granted) to "Matthew outreach". `PM_SCOPE` asks for both by name on the next Connect.
  - **Send from** (Outbox › Peak › Settings; the desk shows it read only): Peak Partnerships by default, or the connected mailbox. Every
    Peak email (these lists, tour confirmations, desk emails) goes through `/v1.0/users/partnerships@peakpickleball.us/sendMail`, with a
    From: line in the MIME, and is kept in Peak Partnerships' Sent Items. The .ics ORGANIZER is that address.
  - **Send As refused** (403, ErrorSendAsDenied, the mailbox gone): said plainly on the page, in Outbox, on the desk and in the overnight
    line ("Microsoft hasn't finished giving Send As yet, or it was removed: ..."). Nothing goes from Matthew's own mailbox instead; the
    hourly run stops and tries again next hour. `from.json` keeps the last answer; the hourly run looks at the mailbox every 6 hours
    (read only), and Settings has Check now.
  - **Replies:** every hourly run reads Peak Partnerships' Inbox and Junk (and Matthew's own, only for people emailed from it before).
    Replies, STOP, bounce notices and auto-replies from people on the lists, people a desk email or tour confirmation went to, or an
    address on one desk card go onto that card: their own words (quoted history cut, 3,000 characters at most), attachments by name, a
    follow-up today; an auto-reply shown as one and not counted. Handled ones are marked read in Peak Partnerships; nothing is moved or
    deleted, and Matthew's own mailbox is never changed. The run line counts mail there that matched nobody (left unread).
  - **Reply** on the desk: `pmReplySend` uses Microsoft's own reply (createReply on the message in Peak Partnerships, the seller's words
    above theirs, send), so the thread holds; a message no longer there goes as a new email with In-Reply-To.
- **Peak's own link address (X-16, 20 Nov 2026; Matthew: "we want to try and seperate the two in terms of the wordage"):** every address
  in a Peak email (r.php, o.php, b.php, u.php, the logo) and on the desk (booking links, the desk-email and tour-confirmation open image)
  is built on one setting, `peak-desk-data/peak-links.json` `{"base": "https://links.peakpickleball.us"}` (`pmLinkBase()` here,
  `bkBase()` in `app/api/book-lib.php`). No file = traverseplatforms.com as before; only https on a peakpickleball.us name is accepted.
  - The name is parked on the traverseplatforms.com SiteGround site; the site's root `.htaccess` (source
    `traverse/marketing-site/site-src/htaccess.txt`) answers on it ONLY `/r.php /o.php /u.php /peak-logo.png` and `/book.php` (= b.php:
    SiteGround's front server refuses `/b.php`, `/a.php`, `/c.php`, `/s.php`, `/t.php`, `/x.php` at the top of a site with a 403) from
    this folder in Outbox, and `/book/` (the desk's booking page); `/` goes to peakpickleball.us; everything else is 404. Plain files
    (index.html, og.png ...) are served by SiteGround's nginx before .htaccess, so the alias needs `settings.static_direct=0`
    (`site-tools-client domain-alias update id=<id> settings.static_direct=0`); `links` fails on `/index.html` until it is.
  - `php cron.php links` checks it (DNS to this site, a valid certificate, every handler, no traverseplatforms.com in any answer) and
    changes nothing; `php cron.php links-on` switches on only if that passes; `links-off` goes back. Logged in `peak-desk-data/peak-links.log`.
  - Links already sent keep working at their old addresses. Microsoft's redirect (oauth.php) and the admin page never move.
  - Tour invites: tours made from 21 Nov 2026 carry UID `peak-tour-<id>@peakpickleball.us`; older tours keep `@traverseplatforms.com` so a
    move or cancel still matches the invite already in the person's calendar (`tmUid()` in `app/api/tour-mail.php`).
- **The desk's Inbox and reply alerts (X-17, 20 Nov 2026):** `php cron.php inbox` every 5 minutes (started in the background by the
  5-minute SiteGround cron, `sixfold-tools/meta-leads.php`; source `traverse/app/tools/meta-leads.php`) reads Peak Partnerships' Inbox
  only (the last 15 minutes plus anything not seen), puts every email on the desk's Inbox tab (`deskInboxIn`, desk-inbox.php) and replies
  on their cards as before, then delivers the desk's alerts that are due. One lock (`peak-mail-data/scan.lock`) covers it and the hourly
  read, so two reads never overlap; a 429 from Microsoft pauses reads for 10 minutes. It writes a run.log line only when something came in.
  Emails that matched no card stay unread in Outlook until a seller opens them on the desk.
  `php cron.php inbox-backfill [days]` (run once at go-live, 20 Nov) put the emails already in the Inbox (14 days) on the desk's Inbox:
  read only, no alerts; the ones already read in Outlook went straight to Done. Counts only.
- **Folder sorting (inbox-sort.php, after each 5-minute read; kill switch `peak-mail-data/inbox-sort.off`; moves only, nothing deleted, read state kept):**
  Matthew's own Inbox goes into folders by sender (16 Dec: Tyler, Cammie, Nneka, Scott, Bookkeeping, Peak team; `inbox-sort.json` "folders").
  **Peak Partnerships' Inbox, one narrow case (17 Dec, Matthew: "I gave Cai permission to use that email for Indeed so u can just folder those"):**
  emails from indeed.com / indeedemail.com go to "Indeed (Cai)" under Partnerships' Inbox (`inbox-sort.json` "shared"; ids in
  `inbox-folders-shared.json`). It runs after the desk's read, so reply/bounce/STOP detection is untouched, and it never moves anything the
  desk matched to a company (by address or domain), a bounce, an auto-reply or a calendar answer. `php cron.php inbox-sort-shared [days]` runs it by hand.
- **Sponsor follow-up (30 Nov 2026; Matthew: "approve all four, load 1 for tuesday"):** a small third list, `followup` ("Sponsor follow-up"),
  with the approved wording of `drafts-2026-11-26-sponsor-followup.md` section 1. Loaded PAUSED; only Matthew's Start sends, and never before
  `settings.followup.notBefore` (Tue 1 Dec 2026, 9:00 am MT): Start earlier and the hourly run says it waits.
  - Nobody is imported into it. `pmFollowRoster()` works it out from the log each time: everyone the sponsors list emailed on 23-24 Nov, less
    anyone who has since opened, clicked, replied (an auto-reply too), booked or looked at the booking page, unsubscribed, replied STOP,
    bounced, is on the do-not-email list, or whose company the desk moved on, someone owns, a person touched in 14 days, or marked Don't
    contact; and anyone at a company where someone else wrote back. Checked again just before each email. The held second and third contacts
    are never on it.
  - Each email is Microsoft's own reply to their first email in Peak Partnerships' Sent Items (found by address, subject and time; createReply
    via `pmReplySend`, To set to them alone), so it sits in the same thread; if that message is gone it goes as a new email with In-Reply-To.
    If the first email cannot be found at all it is not sent (a `fail`, final): never outside the thread.
  - Same rate (shared with the other lists), window, opens, tracked links, signature, address and STOP line, bounce pause and desk touch
    (`deskEmailed`, an automatic touch) as the first email. A follow-up's `sent` row keeps the person on the sponsors list (its own time is
    `fsent` in the replay), so the sponsors numbers stay as they were.
  - Outbox shows it as its own row (Start/Pause, "begins no earlier than", the count, and every email in the drawer); the Peak controls
    preview every email and show who is left out and why.
  - `php cron.php followup show [look]` (look also finds each first email in Sent Items, read only); `php cron.php followup load < JSON`.
- **Commands (server):** `php cron.php run | inbox | stats | import | check | dns | links | links-on | links-off`. `setapp` and `setcode` read from a pipe.
- **Overnight check:** section 12 of `shared/tools/overnight-check.sh` prints `cron.php stats`.
- **Test:** `node matthew/peak-pickleball-sponsorship/mail/tests/mail-test.mjs`. It mocks Microsoft and uses throwaway data, and
  sends nothing.
