# Post calendar (built 2026-10-31)

**16 Dec 2026:** on screen it is the **Marketing Calendar** (Matthew: "Marketing calendar is a good name lets go with that"; was Posts / Post calendar; addresses, folders, data and keys unchanged); its icon is the new Posts drawing in each company's colours
(`app/icons/<co>/`, `shared/app-icons/make.cjs`); `tools/deploy.sh` sends each calendar its company's set (`inst_icons`).

## One calendar per company (9 Dec 2026)

Matthew, 9 Dec 2026: "build out one post app for each company ... Rather than having the ability to switch between them inside the app itself." `server/instances.php` lists four calendars; the code (`post-calendar-tools/`) is shared, each company has its own page folder and data folder, and every view, change, handoff and runner pass keeps to that one company (`lib.php` `PC_COMPANY`, `pcMine`), Matthew's admin included.

| Company | Address | Data |
|---|---|---|
| Sixfold 365 | https://traverseplatforms.com/posts-ab8c57/ (the original: Jen's sign-in, the request watcher, jen-learn unchanged) | `post-calendar-data` |
| Surge | https://traverseplatforms.com/posts-5b27dc/ | `post-calendar-surge-data` |
| Peak Pickleball | https://traverseplatforms.com/posts-9f88b1/ (the Peak home handoff lands here) | `post-calendar-peak-data` |
| Traverse | https://traverseplatforms.com/posts-b7bd0e/ (a Traverse client with no Page: nothing can post) | `post-calendar-traverse-data` |

- **Runner:** the cron's plain `php runner.php` starts one pass per company (each its own `runner.lock`). Other commands: `PC_INSTANCE=<company> php runner.php ...`; `hold`, `unhold`, `roll`, `show` and `requests` pick the named client's calendar by themselves.
- **Peak is a demo (Matthew 9 Dec):** Facebook and Instagram are held for Peak (`holds` fb, ig, kept through the move), and Peak has no LinkedIn, so nothing can publish even when Cammie approves. Lift only on Matthew's go: `php runner.php unhold peak fb,ig`.
- **Codes:** Matthew's and Claude Check's admin codes per calendar in `~/.ssh/company-apps-codes.txt`; the editor (Claude drafts) has the same code on all four: `node tools/pc.mjs <cmd> --app surge|peak|traverse|sixfold` (or `PC_APP=`; Sixfold when neither). Jen's code is unchanged.
- **J.A.R.V.I.S.:** one chat log for all four (`post-calendar-data/jarvis/`, what the watchers read); each conversation carries its calendar (`app`) and each calendar lists only its own; `jv.php posts act` works in the conversation's own calendar.
- **The move (9 Dec, `tools/split-move.php`):** under the original state and runner locks, Surge's 27 and Peak's 24 posts (all drafts), their client records, Page tokens, pictures (copied, addresses pointed at the new folders) and history lines went to their own data; then they were taken out of the original. Backup: `~/upload-backups/before-split-20261209-20261209-122057.tgz`.
- **LinkedIn (Surge):** a new Connect LinkedIn from Surge's calendar returns to `posts-5b27dc/api/linkedin-oauth.php`, which must be added in the LinkedIn app's redirect URLs first; the app keys go to Surge's data (`tools/linkedin-app.sh push`).
- **Tests:** `test/company-apps-test.mjs` (nothing of another company reachable, the handoff only on Peak's, the runner per company, the chat kept apart).


Matthew's approval calendar for the clients' Facebook and Instagram posts, with the server runner that publishes them. Built on his ask
("build the calendar and server runner, also set that up for surge as well"); clients beyond Sixfold 365 and Surge are added in the page.

- **Live:** https://traverseplatforms.com/posts-ab8c57/ (also tab 5, "Posts", of the Traverse hub `/hub-cc1f31de/`). Matthew's sign-in
  code is only in `~/.ssh/post-calendar-code.txt` on the laptop (admin: every client, approves, client setup). The laptop's loader uses
  `~/.ssh/post-calendar-editor-code.txt` (editor: drafts, pictures, answers to change requests; it can never approve). Jen McPherson's
  Sixfold-only code is in `~/.ssh/post-calendar-jen-code.txt` (client sign-in, below). Never print any of them.
- **Accounts** (on the server, `php ~/www/traverseplatforms.com/post-calendar-tools/runner.php ...`):
  `addaccount "Name" admin|editor|client [--clients id1,id2] [--code-only]`, `removeaccount "Name" [role]` (signs its sessions out at
  once), `accounts` (names, roles and scopes; never codes). Sessions made since 16 Nov point at their account, so removing an account or
  changing its scope counts on the next call.
- **Client sign-ins (16 Nov 2026, Matthew: "Create a sixfold only sign in for jen. I want her to be able to write, schedule, and approve the
  content. And make changes and request changes as its needed ... she needs to be able to change the dates as well"):** role `client` with
  `clients: ["sixfold"]` on the account. Inside its clients it does everything a post needs: write, edit captions, pictures, date and
  time, upload/replace/remove/reorder pictures and videos, approve, unapprove, request changes, withdraw a request, answer by editing, failed
  back to draft, remove. It may change the **posting days** (slots) of its own client and nothing else of the client: the API refuses
  (403) a `client` call carrying anything but `id` and `slots`, never calls Meta for it, and refuses add, archive and the Meta Pages list.
  Every other client, and every post of one, answers 404 to it exactly as if it did not exist (`data`, `slots`, `requests`, every post
  action, `upload` before any file is kept). The page opens straight on its client, with no client switcher, no "All clients", no client
  setup, and a "Posting days" screen instead. Approvals record the approver's name; cards and the post sheet show "Approved by".
- **The rule:** nothing goes out unless an approver tapped Approve on that post: Matthew (any client) or a client's own approver (its own
  client only). The editor can never approve. Approve records who, when and a fingerprint of the client, time,
  targets, captions and pictures; any change drops it back to draft, and the runner checks the fingerprint again. No bulk approve. Change
  requests ("Request changes") block approval until they are answered.
- **Clients never mix:** each post belongs to one client for life; each client posts only to its assigned Page and Instagram account (a
  Page belongs to one active client at a time); the page shows one client at a time (the all-clients view is counts only). A client
  connects through the Pipeline token (the client adds Matthew's business as a partner on its Page) or with its own Page token, kept in
  `post-calendar-data/private/client-<id>.json` and never shown.
- **Runner:** `post-calendar-tools/runner.php`, started every 5 minutes by `sixfold-tools/meta-leads.php` (the SiteGround cron), so a post
  goes within about 5 minutes of its time. Posts each approved, due post once (claimed under a lock first, each platform recorded as it
  goes), never retries a failed one (Back to draft, then Approve again; what already went is not sent twice), skips anything over 6 hours
  late, and emails m.sharpe@traverseplatforms.com once per failure through the travMail sender. Same Graph calls as the 27 Oct scripts:
  FB `/{page}/photos` with the picture's address (photo set since 16 Nov: each photo to `/{page}/photos` with `published=false`, then one `/{page}/feed` post with `attached_media`; Meta refused this app Page albums at the first real photo set, 16 Nov 1:15 pm, "(#3) Application does not have the capability", so no album name is asked for any more), IG `/{ig}/media` then `/media_publish`
  (photo set: carousel). Token: `post-calendar-data/private/meta-token.json` if present, else `sixfold-private/meta-social.json` (the same
  Pipeline token, checked 31 Oct). `php runner.php check` is a read-only look at which Pages the token sees.
- **Pictures:** `public_html/posts-ab8c57/media/` under random names (Instagram fetches them from there). The page turns a phone picture
  into a JPEG (no location data, at most 2160 px) before upload.
- **Videos from the page (16 Nov 2026, Matthew: "What if she wants to do a video, how will that work"):** a single post takes an mp4, mov or
  m4v; it goes out as a Reel on Facebook and Instagram (photo sets still refuse video). The server makes the MP4 (`pcStoreVideo` in lib.php):
  with an ffmpeg that has libx264 it converts anything not H.264 + AAC, or over 1920 px on the long side, to H.264 CRF 23 + AAC, long side at
  most 1920, at most 60 fps, +faststart. **The host's `/usr/local/bin/ffmpeg` has no H.264 encoder** (checked 16 Nov: only a hardware
  wrapper with no device), so live it **re-packs** instead: H.264 or HEVC video (what phones record; both Reels take either) copied into
  MP4 with +faststart, sound made AAC if it is not, location and other metadata dropped. A video that would need real converting (4K, over
  60 fps, another codec) is refused in plain words asking for 1080p. To get full converting, put the path of an ffmpeg built with libx264
  in `post-calendar-tools/ffmpeg-path.txt` (checked once and kept in `post-calendar-data/video-tools.json`). The 90-second and 100 MB limits
  are checked on the result. The page checks length, size and 4K before uploading where the phone's browser can read the video, shows the
  upload percentage, then "Converting/Preparing the video...". Host limits: upload_max_filesize and post_max_size 256 MB (a 90 s 1080p phone
  clip is about 90 MB). Page note: "Phone videos: record in 1080p, under 90 seconds."

- **View only (5 Dec 2026 night, Matthew: "remove the coming soon, let them have view and read only access to the post and emails"):** role
  `viewer` (`addaccount "Name" viewer --clients id`) sees its clients' calendar, posts, pictures and statuses; every write answers 403 before
  anything is read, kept or sent (approve, request changes, edit, upload, posting days, cards, notices, Meta, LinkedIn, the chat, anything);
  every other client answers 404 as for a client sign-in. The page shows "View only" by the name and no button that changes anything.
  **The Peak home screen's handoff:** the Peak people with Posts on their home screen (Tyler, Cammie, Brandon Long, Nneka) tap the tile and land
  here as a viewer of the **peak** client, no code: the Peak desk signs a 60-second, one-use handoff (`peak-handoff/handoff.key` beside
  public_html, 0600) and posts it to `api/cal.php?action=handoff`; `pcHandoffTake` (lib.php) checks it (app posts, role viewer, scope peak,
  unexpired, never used; used ones in `post-calendar-data/handoff-used.json`) and makes a 12-hour viewer session (no account, no code).
  Anything else is refused and changes nothing.
  **Levels (2026-12-09, Matthew: per person "view" or "full", a "draft" level to give later; nobody but Matthew sees Surge, Sixfold or
  Traverse):** the handoff names a `level`: `view` = viewer, `full` = `client` (the Peak client's own approver, as Jen is Sixfold's),
  `draft` = `drafter` (a new role: writes and edits drafts, pictures and answers to change requests for its clients only; never approves,
  unapproves, requests changes, withdraws, moves back to draft, changes the posting days, card recipes or notices; since 12 Dec it may
  Remove / Bring back, Keep on its date and Skip this day, like everyone who writes the posts). Every level
  is the Peak client only; a handoff session whose role or clients are anything else is signed out. Handoff sessions get no J.A.R.V.I.S.
  chat (no post calendar account for it to act as). Who has which level is set on the Peak desk (`php desk.php setapps "Name" posts:view|full|draft`).

## Ads, Peak only (14 Dec 2026)

Matthew, 14 Dec: "Is it possible for the post calendar to also post ads?" ... "yes build it for peak, only i can start spending". Code:
`server/ads.php` (loaded by lib.php), the `ad*` actions in api/cal.php, `app/ads.js` (the screens), the runner's pass. Switch:
instances.php `'ads' => ['account' => 'act_1188880533429803']` on Peak only; every other calendar answers 404 and shows nothing new.

- **Make:** "Run as an ad" on a post (its picture or video and words) or Ads > "+ New ad" (upload). Primary text, headline, button
  (Learn more, Sign up, Book now, Contact us, Get tickets, Shop now), https link (utm tags added when it has none), daily budget ($1-$500),
  start and end (at most 120 days), places (Colorado Springs 15, Denver 15, Pueblo 10, Castle Rock 10, or a city from Meta's list, 10-50 mi),
  ages 18-65+, optional interests, Facebook and/or Instagram, goal landing page views (or link clicks). Leads ads are not built. The form
  shows daily x days = the most it can spend. Who: anyone who writes posts here (not a viewer, not Claude Check).
- **Save and send to Meta (paused):** picture (adimages) or video (advideos; the runner carries on once Meta has processed it), creative
  (AI enhancements opted out), campaign OUTCOME_TRAFFIC **PAUSED**, ad set **PAUSED** (cities + miles only, home/recent, advantage_audience 0),
  ad ACTIVE inside them so Meta reviews it; nothing can show or spend while the campaign and ad set are paused. Each id is kept, so a
  refusal is retried from that step ("Try again"). Kept in `post-calendar-peak-data/ads.json`, history in events.log (t: ad).
- **Start spending:** Matthew's own sign-in only (`pcAdOwner`: admin named Matthew Sharpe; not a Peak home or staff session, not "see
  through their eyes", never the editor or Claude Check). A confirm shows daily, days and the most it can spend; the server refuses if
  the numbers changed. The command line (jv.php, runner.php, any script) can never start, un-pause or raise a budget (`pcAdCli`).
  Budget / end-date changes and the monthly cap: Matthew only. **Pause:** Matthew or the client's own approver (Cammie, posts:full).
- **Monthly cap:** `ads-settings.json`, default **$300** (a placeholder for Matthew), changed in Ads by Matthew. Start and budget changes on
  a running ad are refused when, in any calendar month, daily x the run's days in that month for every running ad here plus this one would
  pass it. Ads made outside this app (Ads Manager, the Golden Ring ad) are not counted.
- **Results:** status (Draft, Paused, In review, Active, Rejected with Meta's reason, Ended), spend, reach, impressions, clicks, CTR, cost per
  click, link clicks, cost per link click, landing page views, with the time read. Read (GET only) when Ads opens (at most every 2 minutes
  per ad) and by the runner hourly (ended ads for 3 more days). `PC_INSTANCE=peak php runner.php ads [--json]` lists them.
- **Token:** `post-calendar-peak-data/private/ads-token.json` (the Traverse Claude system user's token), `bash tools/ads-token.sh compare|push`.
- **Known gap:** on 25 Nov Meta refused this app ad creatives because the "Traverse Claude" app was in development mode. If it still is,
  Save stops at the creative with that reason and a plain fix (switch the app Live, or make the ad in Ads Manager); nothing else is made.
- **Tests:** `test/ads-test.mjs` (API against a stand-in Marketing API: paused on create, Start refused for every non-Matthew sign-in,
  view-as and the command line, the cap, pause by Cammie, no un-pause by her, insights, other companies 404), `test/ads-ui-test.mjs
  [pictures]` (390 and 820 wide; the how-to's ads pictures come from it).

## Remove, Keep on its date, Skip this day (12 Dec 2026)

Matthew, 12 Dec: "give me the option also to remove posts from the post calendars in case we dont want something to post or want to skip a
day, also an optoin maybe like skip this day, and everything will go down a date. with the exceptions of holidays, or post we said we want
schedule like for peak for exmaple tournaments events etc." Code: lib.php (`pcRemoveOut`, `pcBringBack`, `pcHoliday`, `pcSkipPlan`,
`pcSkipDo`, `pcSkipUndo`), api/cal.php (`remove`, `restore`, `pin`, `skip`, `skipundo`), the page (`toolsBox`, `skipForm`).

- **Who:** everyone who writes posts in that calendar: Matthew, a client's approver (Jen, Cammie), the editor, a drafter. Never a viewer and
  never the account named Claude Check (read only): 403 before anything is read or changed. Approving is unchanged.
- **Remove** (post sheet, "On the calendar" box): any post not publishing/published, an approved one too (its approval goes with it). Asks
  first, naming the post's first words and date. Never deleted: status Removed + `removed` (by, at, was, approvedBy), logged. Listed under
  **Removed** at the bottom of the calendar with **Bring back** (a draft on its own date, needing approval again; a post J.A.R.V.I.S.
  replaced comes back the same way). The runner only ever sends `approved` posts, so a Removed one never goes (tested with a stale approval
  record left on it).
- **Keep on its date** (a tick box on the post, badge "Keeps its date" on its card): the old `pinned` flag, now settable from the page
  (`pinned` = why, at, by). For tournaments, events, holidays. Not part of the fingerprint, so it never drops an approval. Roll forward and
  J.A.R.V.I.S. already respect it.
- **Skip this day** ("Skip a day" on the calendar, or "Skip <day>..." on a post): every post of that client on that day or later that has not
  gone out (draft, changes, approved) moves, in date order, to the client's next posting slot after its own time (and after the post before
  it), using slots of its own type when the client has any of that type; a client with no posting days: the next day at the same time.
  **Stay where they are:** Keep on its date, posts dated on a US federal holiday (`pcHoliday`: the 11 federal dates themselves, not the
  observed Friday/Monday), newsletters, failed/published/publishing posts, undated posts, posts before the day. **Never lands on:** the
  skipped day, a federal holiday, or a day where a post that stays goes to one of the same places (so a Facebook post may share a day with a
  newsletter). Preview first: "N posts move, M stay (kept on their date). K approved posts will need approval again", each old -> new date
  and each stay with why; the go sends the preview's hash and is refused if the calendar changed. Moved approved posts become drafts
  (their date is in the fingerprint); open change requests stay open. Each move logged on the post with the skip's id.
- **Undo:** "Skipped days" on the calendar (last 10, `S['skips']`, last 100 kept) has Undo until something of that client has gone out
  since (a count of sent places, not a clock) or is going out now: each post it moved goes back to its old date and time unless it was
  moved, removed or sent since (those are left and listed). Undo never re-approves.
- Tests: pc-test "remove, keep on its date, skip this day" (+ the viewer and drafter lists), pc-ui (Keep, Skip preview and go, Undo,
  Remove with its question, Bring back).

### The Facebook / Instagram split (16 Dec 2026)

Matthew, 16 Dec: "i want them split between facebook and instagram 5$ is a low amount so its a bit silly but it is what it is." Meta was
sending about 95% of each $5 ad to Facebook. `ads.php` pcAdSplit*:
- **Prepare** (`PC_INSTANCE=peak php runner.php adsplit <ad id> prepare`; nothing spends, the live ad set is untouched): reads the ad's live
  ad set back from Meta and makes, PAUSED, an Instagram-only copy in the same campaign (same targeting, goal, billing, end; positions feed,
  stories, reels; half the daily budget) with its own ad and creative (same video and words; the link's utm_source says instagram).
- **Start split** (the ad's page, box "Facebook and Instagram"; Matthew's own sign-in only, action `adsplit`, never the command line): the
  existing ad set goes to Facebook only (feed, stories, reels) at the other half, then the Instagram ad and ad set go on. A refusal at any
  step puts everything back (old targeting and budget, the Instagram pair paused) and shows the error. The confirm says that changing the
  placements restarts Meta's learning on the existing ad set and needs a tick for it.
- After: Pause also pauses the Instagram ad set; Start again starts it; a budget change is halved between the two (each at least $1).
- Results: Meta's insights by `publisher_platform` (impressions, clicks, link clicks, spend), Facebook and Instagram side by side, on every
  sync. Meta's minimum for these ad sets (impressions billing, landing page views) is $1.00 a day (account `minimum_budgets`, and a
  validate-only check on 16 Dec: $2.50 and $1.00 accepted, $0.50 "Budget Is Too Low").
- Tests: ads-test "the Facebook / Instagram split", ads-ui-test (the table, the confirm, the approver has no Start split).

## Newsletters (12 Dec 2026)

Matthew, 12 Dec: "can we move news letters to the post calendar instead of in the sixfold app. All newletters should be into the post
calendars that way we can approve it similiarly to a post since it is going to likely go into the promotions inbox. I may move it into email
automation section but from now lets just put it there." Code: `server/newsletter.php`, `server/nl-bridge.php`, the field app's
`api/rounds.php` (action `nlpost`, `nlPostsCheck` in `nlSweep`).

- **The item:** a post of type `newsletter`, targets `["email"]`, with `nl` = subject, pre (preheader), body (the newsletter markup: # headline,
  ## section, ## ! call-to-action band, - list, [text](https://link), **bold**, ![alt](https://image)), list (`everyone`: customers and leads
  with an email, less unsubscribes). "+ New newsletter" on every company's calendar; it sits on its send date and time like a post.
- **Preview:** `api/cal.php?action=nlpreview&id=` asks the company's own sender to draw the SAVED version (subject, preheader, the email with
  its footer, unsubscribe link and postal address, the mailbox it comes from, how many people it goes to now). The page shows it in a
  sandboxed frame; Approve stays off until the preview of the saved version is on screen, and sends that version's fingerprint (`seen`).
- **Approve: Matthew's own sign-in only** (admin named Matthew Sharpe, not a Peak home session, not Claude Check). Jen and other client
  approvers may write, change, request changes and unapprove, never approve. The fingerprint covers subject, preheader, body, list, date and
  time: any change drops it to draft (a note does not).
- **Sending is the company's own sender, never Posts:** `instances.php` `'newsletter' => ['api' => ..., 'label' => ...]`; only Sixfold 365 has
  one (the field app's newsletter code: same list, unsubscribes, 365 mailbox, CAN-SPAM address, once-only `newsletter-sent-<issue>.log`,
  opens/clicks). At its time the runner re-checks the fingerprint, marks it publishing and hands it over (`nl-bridge.php <api> handoff`); the
  field app makes issue `n<post id>` approved `via: posts` and sends about one a second, in its 5-minute job too. **Before every sending run it
  reads this calendar's state again** and sends only while the post is publishing with the same approval fingerprint, time and words (else it
  holds the issue with the reason). An approval made on the field app's old Newsletter screen never sends; that screen no longer approves or
  writes issues (it keeps the mailing address, add-backs and the sent issues, and links here).
- **Progress:** each runner pass asks the sender (`status`); done = Published with the counts; not finished 6 hours after the handover =
  failed + one email to Matthew (the sender stops at its next run). Over 6 hours late at its time = missed, as posts. A failure Back to draft
  + Approve with the same words goes on to the people not reached (nobody twice).
- **No sender** (Surge, Traverse; Peak since 16 Dec has one, below): "No newsletter sender connected": a draft can be written, never approved, previewed or sent.
- **Loader:** `pc.mjs import` takes `{ "brand": "sixfold", "type": "newsletter", "subject", "pre", "body", "date", "time", "note" }` (a draft).
- **12 Dec 2026:** the December issue (n3c2951fb0d, never approved) moved here as a DRAFT on Fri 1 Jan 2027 9:00 am, words unchanged, with a
  notice (December's issue as is in January, or a rewritten January issue: Matthew's call). The November issue that went stays in the field
  app's history.
- **Tests:** `node test/newsletter-test.mjs [shots]`: the real field app `rounds.php` with a dry-run 365 mailbox beside the calendar, end to end
  (63 checks on 12 Dec, page included).

## Peak newsletters: the sender, Paste HTML, the picture library, Cammie approves (16 Dec 2026)

Matthew, 16 Dec: "yes build the newsletter sender for peak. Also add the ability for her to add html as an option." Then: "She also said she
has to host her images on a hosting site typically. Is there a way that would allow us to have images hosted within our app so she no longer
needs to go off line for that." And: "let cammie approve peak newsletters herself". Tests: `node test/peak-newsletter-test.mjs [shots]`.

- **The sender is Outbox's Peak workspace**, not new code with its own list: `instances.php` peak `'newsletter' => ['api' =>
  'public_html/outbox-092b0f/auto/posts-nl.php', 'html' => true, 'approvers' => ['Cammie'], 'list' => ...]`; `nl-bridge.php` requires
  `posts-nl.php` and calls `oaPostsNl(op, input)` (same four questions as Sixfold: info, preview, handoff, status). Why: one Peak audience, one
  suppression list, one unsubscribe (Outbox's `u.php`), the same sender gates as the automations. See the Outbox README, "Peak newsletters
  from Posts".
- **Saved audiences (16 Dec 2026, Matthew: "yes build the league players audience and show me the count"):** the newsletter's "Goes to"
  offers Everyone (the default) or "Likely league players" (`instances.php` peak `'lists'`, `nl.list`, part of the approval fingerprint).
  Outbox keeps the audience and refuses it until Matthew picks its tiers (see the Outbox README); the page then says "not ready" and
  Approve stays off.
- **Who it goes to (Matthew, 2 Dec: newsletters are promotional):** the workspace's people (the CourtReserve roster: opted in to marketing
  email), less anyone unsubscribed at CourtReserve, on the suppression list (Patch opt-outs, CourtReserve flags, our unsubscribes, SES bounces
  and complaints), staff/test tags, no address; one email per address (`oaBlastAudience` who=consent). Sponsor/expo desk leads and Claire's
  research lists are never in those people. Read again at the handover and before every sending run. 16 Dec: **11,004** people.
- **Sending stays off.** `info`/`preview` say `ready: false` with the reasons (the code switch `OA_SENDING_IN_BUILD = false`; the Peak
  workspace's sending switch, Matthew only, off; no From address). While not ready, **Approve is refused** (409), so nothing waits to fail.
- **Paste HTML** (only where the sender says `html`: Peak; Sixfold's calendar never offers it and refuses `mode: html`): the editor's "Write
  it here" / "Paste HTML" choice; `nl.mode = 'html'` (no mode = the markup, so older newsletters keep their fingerprint; the fingerprint adds
  `html` only for HTML). Her page is kept exactly as pasted (up to 100,000 characters). The sender makes it safe when it draws it
  (`oaPnlSanitize`: her `<style>` blocks kept minus @import, @font-face, url(), expression and the like; the body through Outbox's whitelist:
  tables, inline styles, classes, http(s) images and links; scripts, forms, iframes, on* handlers, external CSS/JS, comments removed) and adds
  the preheader, Peak's postal address, the unsubscribe link and the List-Unsubscribe headers. The preview is that exact email and lists what
  was left out.
- **Picture library** (every calendar; `newsletter.php` `pcNlLib`): `<data>/nl-images.json`, files in `public_html/<path>/media/` as
  `nl-<24 hex>.jpg|png` (new names, never overwritten; same picture again = one file). JPEG or PNG up to 5 MB; JPEG re-encoded (no EXIF/GPS),
  PNG text/time/EXIF chunks dropped. `nlimages` (GET, anyone signed in here), `nlimgup` (multipart file, optional `post`), `nlimgfetch`
  (`url`, https only, public address, no redirects: "Keep a copy here" for a picture on another site such as Patch's image host
  s.citygro.com, which ends with Patch), `nlimgdel` (refused while an approved, dated or sent newsletter uses it). Writers only (never a viewer
  or Claude Check). **Matching:** on Save and on each upload, every `<img src>` / `background=` (HTML) or `![..](..)` (markup) whose FILE NAME
  matches a library picture (a relative `assets/sponsor-salus.jpg`, or a copy on another host) becomes our address. Pictures with no web
  address block approval: "N pictures still need uploading: ...". The editor's Pictures box: Add pictures (several at once), thumbnails,
  Insert (Write it here), Copy address, Delete, the missing list and the pictures on other sites.
- **Cammie approves Peak's newsletters** (and unapproves): `pcNlApprover(client)` = Matthew's own admin sign-in, or a name in the sender's
  `approvers` from that person's own sign-in: the Peak home's full level (role client), never view-as, view/draft levels, Claude Check, the
  editor or another admin; J.A.R.V.I.S. never approves. Same preview-first and fingerprint rules. The runner (`pcNlApprovedByOk`) and Outbox
  (`OA_PNL_APPROVERS`) each refuse a newsletter approved by anyone else. Sixfold stays Matthew only.
- **Cammie's draft p52b659c72f** (her own full HTML: 24 pictures in `assets/` plus the header logo on Patch's image host) set to Paste HTML
  with her HTML untouched on 16 Dec (body md5 unchanged; state backup `~/upload-backups/peak-state.before-newsletter-sender-1216.json`). Its
  time (16 Dec 10:30 am) has passed, so it needs a new date as well as her pictures.

### Sending on, send when approved, every 2 weeks (16 Dec 2026)
- Peak's newsletter sending is ON (Outbox's newsletter switch only; see assistant/outbox/README.md). Matthew: "go ahead and switch it on
  but for this particular newsletter dont set a time just allow cammie to approve it when its done".
- **Send when approved** (`sendNow` on the post; `php runner.php sendnow <post> on "why" | off`, a draft only): no time; approving gives it
  the approval's own time, so the runner hands it over at its next pass (within 5 minutes). Unapprove takes the time off again; picking a
  date turns it off. In the fingerprint only when set. The approve button reads "Approving sends now to N people"; the From and Reply-To
  show under it. Set on Cammie's 16 Dec issue (p52b659c72f).
- **Every 2 weeks** (Matthew's standing rule): `nl-cadence.json` in the calendar's data folder, e.g. `{"peak": {"on": true, "every": 14,
  "anchor": "2026-12-16", "time": "10:30", "remind": 7, "for": "Cammie"}}`. Each runner pass (`pcNlCadence`): with no newsletter dated
  after now, an empty Paste HTML draft on the next grid date (anchor + 14 days, 10:30 am MT); 7 days before, while still a draft, a
  "Reminder" notice for Cammie. It never approves: an unapproved slot stays a draft and nothing is sent. A removed slot is not remade.
  `php runner.php cadence` lists the next 3 dates.
- **From Drive** (Matthew: "it needs to be able to pull from the drive as well"; "yes do option 1"): the Pictures box's From Drive, for
  Matthew and Cammie only (`pcNlApprover`; never view-as or a view-only handoff). It reads the cloud computer's read-only copy of Peak's
  shared Drive "Peak Brand & Marketing Library" (`peak-design-drive/` beside public_html, 0700, made hourly by the Design studio's
  `design-drive-sync.sh`; instances.php `'drive' => 'peak-design-drive'`). Folder browser + thumbnails (`nldrive`, `nldrivethumb`); Add
  (`nldriveadd`) copies the picture into the library through `pcNlStoreImage`. JPEG, PNG, WebP and HEIC originals only (the studio's drawn
  PDF/SVG artwork is left out here). Posts never reaches Google; nothing in the Drive is ever changed. Test: `PC_NL_DRIVE_DIR`.
- **Newsletter tab** (Matthew: "lets just make a newsletter tab up top like we have the ads and stuff. And that will just automatically go
  to the next newsletter in line to build out"): Peak only (instances.php `'tab' => true`), in the client header beside Ads. It opens the
  next newsletter in line (`nlnext`, `pcNlNextId`: send-when-approved first, then the earliest date; an undated draft only if it has
  words). A writer with none in line gets the next 2-week slot made (`pcNlMakeSlot`); a viewer only opens. The newsletter view lists the
  coming and sent newsletters.
- **Ready to send** (Matthew: "move it to the top of all the posts please"): the client page opens with newsletters waiting for approval
  (send when approved, or written and in draft), above Needs attention and Coming up, each once.
- Picture names: her page may say `.jpg` where the file is `.png`; the library matches the same name in another format when exactly one
  picture has it (`pcNlLibFind`, and `nlLibFind` on the page).

## LinkedIn (Surge only, built 18 Nov 2026)

Matthew, 18 Nov: "I want this connected to my posts app under the surge section. We are going to schedule posts similiar to how we do with
surge. I am still putting surge facebook on hold until i gain access to the appropriate surge account." Code: `server/linkedin.php`
(loaded by lib.php) and `app/api/linkedin-oauth.php`.

- **The app:** Surge Inc's own LinkedIn developer app, Community Management API only (Development tier requested 18 Nov). Keys on the
  laptop in `~/.ssh/surge-linkedin-app.txt` (line 1 client ID, line 2 secret); on the server in `post-calendar-data/private/linkedin-app.json`
  (chmod 600), sent with `bash tools/linkedin-app.sh push` (`compare` says same/different). Never printed. Optional keys in that file:
  `version` (LinkedIn-Version, YYYYMM; the code says 202611, bump it before about Nov 2027) and `scopes_extra`.
- **Connect (Matthew only):** Manage clients > Surge > Connect LinkedIn. Opens LinkedIn in a new tab with scopes `w_organization_social
  rw_organization_admin r_organization_social r_basicprofile`; LinkedIn returns to `api/linkedin-oauth.php` (registered in the app). That
  page works only with Matthew's sign-in cookie and a one-use state under 15 minutes old; it swaps the code, reads his name and his Pages
  (organizationAcls), and he picks Surge Inc. Tokens are sealed (AES-256-GCM, key = `private/linkedin.key` mixed with the app secret) in
  `private/linkedin-surge.json`. A refusal is said plainly ("LinkedIn hasn't approved posting yet" + LinkedIn's words); if LinkedIn refuses
  only an extra scope (r_organization_social, r_basicprofile) it is left out next time and he presses Connect again.
- **Staying signed in:** the runner refreshes the access token when it has under 7 days left (refresh tokens last a year from the first
  Connect, then Connect again). If it can't, the page says "Needs reconnecting" and Matthew gets one email.
- **Posts:** target `li` (Surge only), with its own words (`li`, at most 3,000 characters after LinkedIn's little-text escaping, no links)
  and an optional first comment (`li_comment`, at most 1,250; the place for links, per Surge's voice spec). Words alone, one picture, or a
  photo set of 2-20 pictures; no video. Same approve, fingerprint, once-only, failure email and Back to draft rules: the post and the first
  comment are recorded separately, so a refused comment is the only thing tried again. The post's address
  (linkedin.com/feed/update/urn:li:share:.../) is kept.
- **Numbers:** likes, comments, shares, impressions and clicks (organizationalEntityShareStatistics), read about 2 hours, 1 day, 3 days and
  7 days after a post went, shown on the post. Needs Matthew to be a Super admin (ADMINISTRATOR) of the Page.
- `php runner.php linkedin`: the connection as the page shows it (never tokens).

## Facebook / Instagram hold (18 Nov 2026)

`php runner.php hold <client> fb,ig "why"` / `unhold <client> fb,ig`. A held platform can't be approved (the reason shows on the post),
approved posts using it go back to draft, and the runner never sends to it or asks Meta about it. **Surge fb,ig is on hold since 18 Nov**
(Matthew: until he has access to the right Surge account). Lift only on his word.

**Roll forward (21 Nov 2026; Matthew: "dont get rid of post that havent been posted yet, instead keep moving the schedule further and further to the next dates until we have the sign ins that we need"):** `php runner.php roll <client> on "why"` / `roll <client> off`. While it is on, every runner pass checks that client. When its earliest unposted dated post (draft or approved) is under a day away, ALL its unposted dated posts move forward by the same whole number of weeks in Colorado time, keeping the weekday, the clock time, the gaps and the order. Approved posts go back to draft. Undated, published, publishing and failed posts are never touched, and nothing is deleted. Each move is written in the post history. **Surge: ON since 21 Nov** (until the Surge Facebook ownership and sign-ins are in). Watch dated wording: countdowns and holiday greetings stay as written when they move. **Pinned posts never move:** `php runner.php pin <post id> on "why"` / `pin <post id> off`. 21 Nov: the 2 Thanksgiving posts (Matthew: "Keep the thanksgiving posts for thanksgivig") and 10 toy-drive posts (the drive ends 23 Dec) are pinned on their own dates. The 3 toy-drive posts whose dates had already passed (the announcement, where to find the boxes, "Thirty-five days left") have no date now and are kept as drafts.

**Practice approvals (11 Dec 2026):** `php runner.php practice <client> on|off` (needs a hold on that client). While on, the client's
approver may approve posts on the held platforms; the runner leaves them approved and unsent, with one log line ("Not sent: ...
(practice approvals). Nothing went out."), no failure and no email. Off puts those approvals back to draft. Peak only, as part of
switching on the brand-guide interview.

## Brand guide interview, Peak only (built 11 Dec 2026, SWITCHED OFF)

A first-run interview (21 questions, chips + "Type my own", uploads at Q13/Q14, series and event rows at Q18) that builds the
client's brand guide and then a first month of DRAFT posts. Code: `server/onboard.php` (questions, store, plan, guide),
`server/onboard-api.php` (ob* actions in cal.php), `app/onboard.js` (the screens), `tools/brand-build.sh` + `tools/peak-card/`
(the build session and designed cards), `traverse/ops/jarvis-posts-build-prompt.md` (its rules), `shared/jv-chat/jv.php posts
build|guide` (the only tools the build session has). Only `PC_OB_APPS` (peak) has it; every other calendar answers 404.

- **Switch** (`post-calendar-<co>-data/onboarding.json`): `php runner.php onboarding peak on "Cammie"|off|status`. While off,
  Cammie sees exactly the old calendar. Matthew's own sign-in always has menu > Brand guide > "Preview the interview": answers go
  to `brand-preview/`, are never built, and never touch the calendar.
- **Turn it on, all steps together:** `bash traverse/post-calendar/tools/peak-onboarding-on.sh on --matthew-said-go` (status:
  `... status`; undo the switch: `... off`). It backs up Peak's data and media, removes the demo drafts (`clearposts peak --keep-by
  Cammie --go`, JSON backup in ~/upload-backups; `restoreposts <backup>` undoes it), turns roll forward off, turns practice
  approvals on, makes sure Cammie's desk apps include `posts:full`, then switches the interview on for Cammie.
- **On finish:** `brand/brand-guide.md` + `.json` are saved, the plan is frozen in `brand/first-plan.json`, and a build ticket goes
  into the J.A.R.V.I.S. chat (mode `build`). The cloud watcher runs `brand-build.sh`: one draft per plan slot, pictures from her
  good uploads, then real Peak Drive photos, then designed cards; never AI. It writes a summary into her chat and alerts Matthew.
  Helpers named at Q4 only go to Matthew as an alert; nobody is added.
- **The globe (11 Dec, Matthew: "add jarvis globe in there ... animations ... mainly for fun"):** a trimmed copy of JvGlobe
  (assistant/jarvis/index.html) inside `app/onboard.js`, Peak cyan on a navy disc, decorative (aria-hidden). Big on the greeting and the
  build screen, small beside each question; its ring follows the question count. Answers kick it (spin + glow, the chip pops), typing
  nudges it, each upload swirls in, questions slide in (Back from the left). The build screen spins it up with status lines (aria-live)
  tied to the real build: the conversation's status from `jvlist` and the `onboard:` drafts made since Finish; "Your drafts are ready" and
  the burst only once the conversation is answered. The preview plays a simulation marked "Preview: nothing is being built" and asks the
  server nothing. Reduced motion: a still globe, fades only. Visual only: questions, data, the build and the switch are unchanged.
- The guide is added to every later posts and tool session's prompt for that company. `php runner.php brandguide peak [--preview]`
  prints it (`--kit`: the short kit below).
- **One brand guide for every Peak app (14 Dec, Matthew: "when cammie finishes her interview the post calendar should populate ... but
  so should the design studio ... all the updated version of the email html I want it to also redo"):** Finish also writes
  `brand/brand-kit.json` (`pcObKit`: her voice, emoji, words she loves and never, audience, call to action, logo rule, look, #hex
  colours and studio fonts she typed, who may be in photos, off-limits; `sha` = her answers' fingerprint, the same answers finished
  again keep it). The Peak desk's Design studio reads the guide and the kit on every J.A.R.V.I.S. design (assistant-private/design-chat.php)
  and says "following Cammie's brand guide". Peak's Emails app redrafts every email to it once per sha (outbox `auto/public/brand.php`,
  started by `tools/peak-golive-watch.sh`, which now keeps running after going live for this one check).
- **Peak's tagline (14 Dec 2026, Matthew: "the new tagline for peak is Learn. Play. CONNECT. Belong."):** set by Peak, not an
  interview answer: `PC_OB_TAGLINES` in onboard.php puts it in the kit (`tagline`, outside the sha, so it never starts a redraft) and in the
  guide's standing rules; the build prompt and the Design studio say to write it exactly so. The designed card (`tools/peak-card/`) now
  shows the Fit logo with the tagline set in type, CONNECT in cyan, because Peak's own Slogan logo file has it in all capitals.

## Designed cards: Change photo, and photos on a change request (19 Nov 2026)

Matthew, 19 Nov: Jen "wanted to put her own photo as the background of today's designed post card, and couldn't ... Is there a way we can
build it so this is something she can do? it might not be the last time she wants to."

- **What she does:** on a designed card, under the picture, **Change photo** opens the phone's photos; the card is drawn in the page with
  her photo behind its words (drag to move it, Zoom, Darker), then **Save the card** or Cancel. Afterwards **Move the photo** (same photo,
  new place) and **Put the original card back**. Saving is a normal picture change through `upload`: an approved post drops back to draft
  (fingerprint rule) and waits for an approver's tap. Matthew can do the same.
- **The recipe** lives on the post as `card` (not part of the fingerprint): template, the box the photo fills, ground colour, tint and
  default darkness, the **layer** (the card's words, badge and shapes as a see-through PNG in `media/`), the original card (`orig`), and
  the photo now behind it (`bg`, in `media/`) with where it sits (`pos`). Files a recipe holds are never deleted as "unused".
- **Why it matches the local cards:** the layer is rendered by the same Chrome and HTML as the card (the build scripts' `--layers` mode:
  ground, glow, rings and photo band left out, a light scrim top and bottom, stronger shadows under the words). The page only draws the
  photo (cover, then zoom and position), a tint, then the layer, so every word is the card's own pixels. Differences from the original PNG
  are by design (no rings, glow or band; the scrim and shadows) plus JPEG at quality 0.92. `pc.mjs` draws the same way with sharp (mean
  difference under 3/255 in the UI test).
- **Templates:** `sixfold-card` (Nov/Dec green cards; full-card photo, tint #142813 at 0.5), `sixfold-photo` (Nov job-photo posts; photo
  in the top 1080 x 900, no tint), `sixfold-oct` (October job-photo posts; full-card photo under the bottom fade).
- **Setting a recipe** (editor or Matthew only, never a client): `pc.mjs card <post> <name>.card.json` (refused unless the post's picture is
  that card, by md5 or size), or a manifest item's `"card": "<name>.card.json"`. Build scripts write `posts/<name>.layer.png` and
  `.card.json` beside each card (`node build-november.mjs --layers`, `build-december.mjs --layers`, `365-social-2026-10/job-photo-posts/build-posts.mjs --layers`).
  Cards without a recipe simply have no Change photo button. `bash tools/backfill-cards.sh` gives the 16 upcoming Sixfold drafts that are cards (24 Nov to 31 Dec + the 4 unscheduled
  October tips; not Thu 19 Nov) their recipes; checked 19 Nov that every one still has the very card it was built from. **Not run yet:** it
  writes to the live calendar, so it waits for Matthew's go.
- **Request photos:** Request changes takes up to 3 photos (made JPEGs in the page, no location, at most 2160 px; re-encoded on the server
  when PHP has GD). Kept privately in `post-calendar-data/reqphotos/`, shown only through `api/cal.php?action=reqphoto` to a sign-in that can
  see the post. `pc.mjs requests` lists them and the card recipe; `pc.mjs photos <post> --out dir` saves them; `pc.mjs look <post> --card-bg
  f --card-out f` draws without sending; `pc.mjs answer <post> --card-bg f [--zoom --x --y --dim]` or `--card-orig` answers with the card.
  The request watcher's prompt says how.

## Card words, the notice line, never silent, the deadline guard (30 Nov 2026)

What went wrong: on Tue 24 Nov Jen asked for "!" at the end of the Thanksgiving card's headline (p9271affb2e). The request helper could
only change captions, so it logged "cannot" to needs-person.txt, which nobody was alerted to, and its note sat in the post's Note box where
Jen didn't see it. The post stayed in "changes" and missed Thanksgiving (Matthew, 30 Nov: fix, test, deploy).

- **Card words:** a designed card's recipe names the script that drew it (`src`); each month's build script has a `--rebuild` mode
  (`sixfold/content/card-rebuild.mjs`: same template, fonts, badge, colours and photo; only the words change). `pc.mjs card-words <post>`
  prints the words, `pc.mjs look <post> --card-words w.json --card-out f.png` draws without sending, `pc.mjs answer <post> --card-words
  w.json` sends it (action `cardwords`, editor or Matthew only): the new card becomes the picture and its new original, the words are kept
  on the recipe (`card.words`, so the next change starts from them), a photo Jen put behind the words stays, the request is answered and
  the post goes back to draft for her to approve. Refused (then step 2) when: the words don't fit (measured in Chrome against the card as
  it is now: a line outside its box, the kicker wrapping, a long word, overlaps), a key the card lacks or markup, the post's picture is no
  longer the card, or the script no longer draws the card the calendar has (mean difference over 3/255). Scripts:
  november-2026/build-november.mjs, december-2026/build-december.mjs, 365-social-2026-10/job-photo-posts/build-posts.mjs (gitignored).
  They run on the cloud computer (Chrome /usr/bin/google-chrome; the brand pack unzipped to
  sixfold/brand/combined-365-2026-10/brand-pack/365-Sixfold-Brand-Pack/, kept out of git by .git/info/exclude).
- **The notice line:** `notice` (editor or Matthew; `pc.mjs notice <post> --text "..." [--waiting]`, `--text ""` takes it off): a line
  shown on the post's card in the calendar (with a "Waiting on Matthew" or "Note" tag) and at the top of the post. A `waiting` notice goes
  by itself when the change request is answered or closed. Not part of the fingerprint.
- **Never silent (request-watch.sh):** a "cannot" from the session, or a request still open after 3 tries, now sends Matthew a
  J.A.R.V.I.S. "needs you" alert at once (`jarvis-status.sh needs`: post, what Jen asked, why) and puts "Waiting on Matthew: <reason>"
  on the post. The session writes `cannot: <why>` and a `jen: <plain reason>` line; it no longer uses `pc.mjs note` (that replaced the
  post's own note). needs-person.txt is still written.
- **Deadline guard:** every watcher run (every 10 min), `pc.mjs due sixfold --hours 24` lists Sixfold posts due within 24 hours that are
  still a draft or waiting on changes; each alerts Matthew once (`deadline-alerted.txt`: post + time, so a post moved to a new time can
  alert again).
- **p9271affb2e** (Thanksgiving) was left in "changes", not posted and not deleted; it carries a notice that it missed its date.

## Loading drafts (manifests)

`node traverse/post-calendar/tools/pc.mjs import <manifest.json>` (add `--dry-run` first to see what would load). Each item: `brand`
("sixfold", "surge" or a client id), `type` ("single" or "photoset"), `date` + `time` (Mountain; leave both out for "not scheduled yet"),
`targets`, `image` or `images` (2-10, paths or `{path, caption}`), `fb_caption`, `ig_caption`, `li_caption` + `li_comment` (LinkedIn), `album` (photo sets; kept but not used since 16 Nov), `note`. Everything
arrives as an unapproved draft; importing the same manifest again adds nothing twice. `pc.mjs list <client>` shows each post and what still
blocks its approval; `pc.mjs requests` (or `php runner.php requests` on the server) lists open change requests as JSON; `pc.mjs answer
<post-id> --image new.png --fb fb.txt --ig ig.txt` sends the new version and puts the post back to draft.

## Upload and tests

- `bash traverse/post-calendar/tools/deploy.sh` (backup to `~/upload-backups/before-postcal-<stamp>.tgz`, rename-into-place, md5 of every
  file); `--check` compares with live and sends nothing. `tools/token.sh compare|push` handles the token without printing it.
- `node traverse/post-calendar/test/pc-test.mjs`: API and runner against a local stand-in for graph.facebook.com (nothing reaches Meta):
  566 checks on 12 Dec (Remove, Keep on its date, Skip this day), 477 on 9 Dec (the handoff levels), 465 on 5 Dec (440 on 30 Nov, 336 on 19 Nov), LinkedIn against a local stand-in for linkedin.com included (the client sign-in and phone-video sections need ffmpeg +
  ffprobe on PATH, else the video part is skipped).
  `node traverse/post-calendar/test/pc-ui-test.mjs [shots-folder]`: the page in headless Chrome at phone size, 121 checks on 12 Dec (102 on 5 Dec, 98 on 30 Nov) (87 on 19 Nov) (Change photo and request photos included; 68 on 18 Nov).
- The old runner (`sixfold-tools/social-queue.php`, queue `sixfold-private/social-queue.json`) is folded in with `php runner.php
  migrate-queue <file>`: approvals kept; the new runner leaves migrated posts alone until the old queue file is retired.

## J.A.R.V.I.S. (built 2026-11-21, TASKS JV-APPS)

9 Dec 2026 (Matthew: "add jarvis to the peak homepage for everyone ... Every application should have access to jarvis"): every sign-in has the chat, viewers and Peak home handoffs included. Viewers and handoffs are ASK mode (`jv.php posts look` = their own posts; `posts act` and `tool` refused; changes go to Matthew; prompt `traverse/ops/jarvis-posts-ask-prompt.md`). Accounts and drafters keep `posts act` (drafters added to its roles).

Matthew, 21 Nov: "I need Jarvis built into the post application ... That way everyone has access to a version of Jarvis they can use to
make changes that they need." A blue chat button for every sign-in; your own chats, Matthew's admin sign-in sees everyone's. Kept in
`post-calendar-data/jarvis/`; each message records the account it came from (its key, role and clients; never sent to the page). No
alerts: the calendar has none for anyone, so the button's dot shows a reply. Code: `shared/jv-chat/` (README there), the `jv*` actions in
api/cal.php, `jvMount()` in index.html; deploy.sh now also sends jv-chat.js (page) and jv-lib.php (tools).

What it may do (traverse/ops/jarvis-posts-prompt.md, a restricted session): through `jv-tools/jv.php posts act` only, as the person who
wrote and only while that chat is being worked on: list and show their posts; change a draft's words (fb, ig, li, li_comment), date and
time, or take the date off; put a photo from the chat on a post. Never: approve (an edit to an approved post drops it to draft for their
own tap), publish, remove, change a pinned post's date or the dates of a client that is rolling forward or held (Surge), touch holds,
roll forward, pins or the Meta/LinkedIn connections, act on a client the person can't see, a designed card's photo (Change photo is
theirs), video. Those go to Matthew. History lines read "<name> (by J.A.R.V.I.S.)".

**New posts, and a date that already has one (11 Dec 2026, Matthew: "when cammie talks to jarvis and she asks for a post to be made on x date
and there's already a post there, ask her if she wants to replace the current post on that date, rather than having a double post for that
date. If she says no then it will be a double post for that date but if she says yes it will replace the current post with the new one."):**

- `jv.php posts act <id> create <YYYY-MM-DD> <HH:MM> [replace:<post>|keep-both] < post.json` makes a DRAFT as the writer (`create <file>
  undated`, no date); post.json: fb, ig (li, li_comment where LinkedIn is set up), targets (default fb+ig), note, photos (files sent in that
  chat). Same limits as the rest of act: never approves, never on a held (non-practice) or rolling-forward client's dates, never another company.
- **Taken** = a post of the same client, not Removed, on the same Colorado date, sharing at least one place (the calendar holds any number of
  posts a day, so it is decided per date + platform, not per slot; lib.php `pcSameDay`). `create` and `date` then change nothing, exit 4 and
  print `dateTaken`: each post there (time, places, first words, status, approved and by whom, id) and `ask`, the question as J.A.R.V.I.S.
  asks it: "There's already a post on Fri 18 Dec (11:00 am, "Want competitive games that count?"). Replace it with the new one, or keep
  both?" (says "already APPROVED by ..." when it is; names each when there are several). A new post waiting on the answer is kept in
  `<data>/jarvis-pending/<ticket>.json`; `create pending replace:<post>|keep-both` makes it.
- **replace:<post>** (approvers only: Matthew, a client's approver such as Jen or Cammie; the editor and drafters are REFUSED and offered keep
  both): the old post goes to Removed with `replaced` (what replaced it, who, when, its status before, who had approved it); its approval is
  cleared, so it can never go out. An approved post is replaced only with that explicit word. Published, publishing and pinned posts can't be
  replaced. **keep-both**: both stay (a double post, written in the history). Bring one back: `act <id> replaced` lists them, `act <id>
  restore <post>` (approvers) or `PC_INSTANCE=<co> php runner.php replaced` / `restorepost <post>`: a draft again on its own date.
- **Cammie and the Peak home levels:** a Peak home sign-in at level full (role client) or draft (drafter) is no longer ask mode: the chat row
  carries acct `handoff`, and `act` checks the person's Posts level again each time in the Peak desk's own `peak-desk-data/accounts.json`
  (exactly one account by that name with `posts:full` / `posts:draft`), Peak only. View stays ask. Peak's `holds` are real holds (no
  practice) and roll forward is on until the interview is switched on, so until then her date changes still go to Matthew.
- **Practice holds** (Peak after `peak-onboarding-on.sh`) are no hold on dates; a real hold still is.
- The prompt (traverse/ops/jarvis-posts-prompt.md) makes J.A.R.V.I.S. ask that one question every time and wait; jarvis-learned-posts.md
  has the lesson; Jen's working session uses the same act commands.
- **The brand guide build never stacks:** the plan (onboard.php `pcObPlan`) skips days the calendar already has a post on (same places) and
  moves that regular post to the next free day of her chosen days (her number a week kept; said in the plan's notes); series and event
  posts keep their own dates (the notes name any day that gets a second post that way). `jv.php posts build create` refuses a regular slot
  whose day got a post since Finish ("skip it and say so").
- Tests: pc-test 517 (the date clash, replace, keep both, approved, restore, the editor, the handoff level read live), onboard-test (the plan
  skips taken days).
