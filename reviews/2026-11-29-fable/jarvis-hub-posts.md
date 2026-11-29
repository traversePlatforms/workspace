# Code review, 29 Nov 2026: J.A.R.V.I.S., the hub, the staff chat, the post calendar

Scope: `assistant/jarvis`, `assistant/server` (page door, `private/app.php`, `private/lib/*.php`, the `jv*.php` tools), `assistant/hub`,
`shared/jv-chat`, `traverse/post-calendar`. Nothing was sent, posted, approved or moved while this ran; every test ran on throwaway copies
with stand-ins for Gmail, Meta, LinkedIn, SimpleFIN and Anthropic.

## The short version

- **The limits hold.** Every endpoint checked: the Assistant has no send tool and Send needs his tap; voice requests that would send become
  a desk draft; the meeting recorder is refused by the server without the consent line; money makes one read-only call and nothing else;
  the Posts chat can list, show, edit a draft's words/date/photo and nothing more; an editor can never approve; a client sign-in sees only
  its own client. No unescaped text reaches the page anywhere (chat, email subjects, calendar titles); no cross-site holes found.
- **One serious bug, fixed and live:** words that are not valid UTF-8 could silently replace the post calendar's whole `state.json` (every
  post, hold and approval) with an empty file, and the next run would start the calendar again from the two first clients. The same flaw
  sat in the Assistant's own store (`config.json` with the password hash and keys, `accounts.json`, meetings).
- **Speed:** the post calendar's sessions file had grown to 501 KB (2,038 sessions left by the loader) and was read on every call; it is
  48 KB now and no longer grows. The J.A.R.V.I.S. page no longer stacks timers and listeners, and the hub's bar no longer cuts its buttons off.

## Findings

### Fixed

| # | Severity | Where | What | Test |
|---|---|---|---|---|
| 1 | High | `traverse/post-calendar/server/lib.php` `pcJwrite`, `pcState` | `json_encode` fails on bytes that are not UTF-8 (an error reply cut mid-letter at `lib.php:220`, `linkedin.php:128`); `file_put_contents(false)` wrote 0 bytes and the rename went through; `pcState` then took the empty file for a first run. Now: such bytes become the replacement mark, a failed encode or short write leaves the file alone, and an unreadable `state.json` stops (the runner exits) instead of reseeding. | pc-test, 6 checks; fail on the old code |
| 2 | High | `assistant/server/private/lib/store.php` `jput`; `lib/meet.php` `mtPut` | The same flaw for `config.json`, `accounts.json`, `items.json`, each meeting's `meta.json`. Same fix. | jarvis-test section 21, 2 checks |
| 3 | Medium | `lib/desk.php` `jdAppend`; `shared/jv-chat/jv-lib.php` `jvAppend` | A row that could not be encoded wrote an empty line and reported "saved". Now a failure. | covered by 1-2's mechanism; existing chat checks pass |
| 4 | Medium | `traverse/post-calendar/app/api/cal.php` sign-in, sign-out; `lib.php` `pcRemoveAccount` | The wrong-code counter and the sessions file were read-change-written with no lock: a burst of wrong codes could all read the same count (the 10-per-address and 100-an-hour caps did not hold), and two sign-ins at once could lose one. Now under a lock (`pcJedit`, and one sign-in try at a time). | existing sign-in checks; the race itself cannot be shown on PHP's one-at-a-time test server |
| 5 | Medium | `cal.php` `request` | A failed post could take Request changes; closing the request returned it to draft without clearing "emailed", so its next failure sent Matthew no email. Now cleared there, as Back to draft does. | pc-test, 4 checks |
| 6 | Medium | `assistant/jarvis/index.html` `start`, `signin` | When the session ended, the page rebuilt the sign-in form every minute (wiping a half-typed password), kept its four timers running, and added four more at each sign-in. | jarvis-test section 21, 5 checks |
| 7 | Medium | `index.html` `draw` | The minute's redraw sent the phone's list and the laptop's side panels back to the top. The same screen now keeps its place; another tab still opens at its top. | 2 checks |
| 8 | Medium | `assistant/hub/index.html` | Eight tabs with their Alt+N hints need 1,506 px; below that the right-hand buttons (alerts, look, reload, open) were cut off with no way to reach them: measured in headless Chrome at 1440, 1024, 820 and phone width. Hints now go below 1,520 px (they stay in each tab's title) and the bar slides sideways when it must. Fits whole at 1440. | hub-tabs-test, 3 checks; fail on the old hub |
| 9 | Low | `index.html` desk chat | A closed chat's 10-second timer lived on if another chat opened within 10 s, marking the old chat read for ever (a later "needs you" on it never raised the badge). | by reading |
| 10 | Low | `index.html` `cmd` | One more window resize listener at every redraw. One for the page now. | 1 check |
| 11 | Low | `index.html` voice note | Closing the chat while recording a voice note left the microphone on for up to 2 minutes. | by reading |
| 12 | Low | `index.html` "Done, take it off" | No failure path: a refusal still took the email off the list, and no signal left the buttons dead. | by reading |
| 13 | Low | `index.html` `sheet` | A replaced sheet kept answering Escape. | by reading |
| 14 | Low | `traverse/post-calendar/app/index.html` | On a phone the chat button sat on the Save button. Moved up as on the Peak desk (`offsetPhone: 86`). | pc-ui-test, 1 check; failed before |
| 15 | Low | `app/api/linkedin-oauth.php:53` | The client's name went into a script string HTML-escaped ("&amp;" shown; a trailing backslash broke the script). Admin-only. Now `json_encode`. | by reading |
| 16 | Low | `app/media/.htaccess` | The folder's own rule allowed only .jpg and .png while videos are kept there as .mp4. Live, the host's front server serves plain files past the rule (checked: mp4 200), so nothing was broken; the rule now says what is true. | live check |

### Speed

- **Post calendar sessions:** `tools/pc.mjs` signed in on every run and never signed out (the request watcher runs every 10 minutes). Live:
  2,038 editor sessions, 501 KB, decoded on every API call. The loader now signs out; 1,848 day-old editor sessions removed live under the
  lock (backup kept); 48 KB now. The 190 from the last day age out of use but stay until someone prunes again: harmless.
- **Post calendar list:** `pcLiRead` decoded the LinkedIn file once per LinkedIn post; now once a request (keyed on the file's time, size
  and inode, so another process's write is always seen).
- **Desk look:** `jvdesk` (every 10-15 s while a chat is open) parsed the whole desk log twice; once now.
- **Staff chat (`jv-chat.js`):** no reads while the tab is hidden; reads at once on return.
- **J.A.R.V.I.S. page:** timers no longer stack (finding 6); the 20-second clock tick skips a hidden tab; the recording level bar draws
  about 15 times a second instead of every frame for up to 3 hours.

### Declutter

- `assistant/jarvis/index.html`: `localTeam()` (never called), a nested copy of `connectCal`, two `.brain.bdesk` CSS rules (class never set),
  an unused `deskDue()` call.
- `traverse/post-calendar/app/index.html`: `var now` / `void now`, the `falbum` read (no such field), `W._when` (written, never read).
- Production code: 87 lines in, 50 out across 15 files (most of the "in" is the fixes' comments and the lock helper). Tests: +90.
- No stray debug output anywhere in scope.

### Tests brought in line (they were wrong, not the code)

- `pc-test.mjs` and `pc-ui-test.mjs` could not run on the cloud computer (a fake MP4 that assumes no ffprobe; a Windows-only Chrome path).
- `jarvis-test.mjs`: three checks still counted eight panels; Reports (panel 10) came 25 Nov.
- `hub-tabs-test.mjs`: still listed the Assistant tab (left 19 Nov) and not Site stats (came 20 Nov).

## Tests, before and after

| Suite | Before | After |
|---|---|---|
| `assistant/jarvis/tests/jarvis-test.mjs` | 654 pass, 6 fail (3 stale panel counts, 3 brief-voice) | 668 pass, 3 fail (the same 3 brief-voice checks); one of four runs also failed "alert settings saved from the sheet" once, under load, and passed on the repeat |
| `traverse/post-calendar/test/pc-test.mjs` | crashed at the video section on this machine; 387/387 once runnable | 398/398 |
| `traverse/post-calendar/test/pc-ui-test.mjs` | could not start on this machine; 93/93 once runnable | 94/94 |
| `assistant/outbox/tests/hub-tabs-test.mjs` | 11 pass, 13 fail (stale tab list) | 24/24 |
| `assistant/jarvis/tests/watch-test.sh` | 15/15 | not touched |

The new checks were also run against the old code to confirm they fail there (post calendar: 4 fail, then the run dies on the emptied
state; hub: 3 fail; J.A.R.V.I.S.: 6 fail). One exception: the resize-listener check passed on the old code because it ran on the phone
layout, where the listener is not added; it now runs on the laptop layout but was not re-run against the old page.

## Deployed

All on traverseplatforms.com, 29 Nov. Before each upload the live files were compared with the repository by md5: identical, so nothing
unknown was overwritten.

**Post calendar** (`bash traverse/post-calendar/tools/deploy.sh`): backup `~/upload-backups/before-postcal-20261129-193054.tgz`; 11 page
files and 5 tool files, md5 match, `php -l` clean on all five PHP files. Live checks from the server: `runner.php check` lists the Pages
as before (Surge still not ready, as before); `state.json` reads, 52 posts, 2 clients; data without a sign-in 401; a wrong code 401 with
the usual words; page 200; an mp4 in media 200 and `.htaccess` 403. The loader's read-only `list` run against live: worked, and the
session count was the same before and after (2,043). Then the one-off tidy: sessions file copied to
`~/upload-backups/postcal-sessions-before-prune-20261129.json`, 1,848 editor sessions over a day old removed under the lock; 3 admin,
2 client and 190 editor remain; nobody's own sign-in was touched.

**Assistant, J.A.R.V.I.S. page, hub** (no script of their own: tar through `~/bin/safe-extract.sh`, as the post calendar does): backup
`~/upload-backups/before-jarvis-review-20261129.tgz` (6 files).

| File on the server | md5 placed |
|---|---|
| `assistant-private/app.php` (600) | 8bc3ca2be23f1f78ce79a209783e0f19 |
| `assistant-private/lib/desk.php` (600) | 8a5cc450c98d8220bb00de58a7fc63b2 |
| `assistant-private/lib/meet.php` (600) | 9fb88bd36ae80c726dd66d215726808c |
| `assistant-private/lib/store.php` (644) | 7b918bc7b36131a1de70d76ceabd8542 |
| `public_html/a-e018bb82/jarvis/index.html` (600) | 5837745a0fb3515c433c7f43f9ace59b |
| `public_html/hub-cc1f31de/index.html` (644) | 77e4187e17228a6408bd18a6cc1f0f54 |

All six match the local files; modes as they were; `php -l` clean. Live checks: `state` 200; `home` and `jvdesk` without a sign-in 401; the
page 200 and carrying the fix; the hub 200 and carrying the fix, and `hub-tabs-test.mjs` against the live hub 10/10; `jvdesk.php count`
answers (0 waiting); `config.json`, `accounts.json` and `items.json` read. Not checked live: anything behind his sign-in (I have no
password, rightly), so the signed-in paths rest on the local suite.

**Not uploaded:** the Peak desk's copies of the chat files (see below). The cloud watcher on this machine was not touched or restarted;
the request watcher picks up the new `pc.mjs` from the repository on its next run.

## Left for Matthew

1. **Request watcher's allowed tools** (`traverse/post-calendar/tools/request-watch.sh:49-50`): the session that reads a client approver's
   free text may run `python -I` and `curl -s -o`, on the machine that holds the codes files. Not exploited; dropping those two tools, or
   running it as a user that cannot read `~/.ssh`, closes it. Not changed: it may need them to fetch a request's photos, so it is his call.
2. **Unsaved text when one sheet replaces another** (`assistant/jarvis/index.html` `sheet()` and the two Meeting-list buttons): an alert tap
   that opens another sheet drops a half-written email reply or meeting notes with no "Close without saving?". Fixing it changes what an
   alert tap does (it would ask first), so it is listed, not changed.
3. **J.A.R.V.I.S. on an iPad held sideways (980-1150 px wide):** the side columns stay 300 px, leaving about 220 px for the globe and the
   command bar. Needs a layout choice (narrower columns, or the phone layout up to 1100 px).
4. **`assistant/jarvis/globe-preview.html`** (210 KB, 148 KB of it fonts): a design preview nothing links to; it is also on the server. Safe
   to take off both if he no longer wants it. Left in place.
5. **Brief-voice checks (3) fail before and after**, as they have since at least 24 Nov. Not looked into here.
6. **Peak desk's copies of `jv-lib.php` and `jv-chat.js`** get findings 3 and the hidden-tab change at the next Peak desk upload
   (`deploy-desk.sh`); the post calendar's copies are live.
7. Small ones seen and left: `shared/jv-chat/jv.php:116-130` checks pinned/held/rolling outside the lock (a narrow race, same person only);
   a refused upload inside the lock leaves its file in `media/`; the post sheet rebuilds its preview on every keystroke (a video preview
   reloads); the page is served unminified (345 KB before compression).
8. An unreadable `state.json` now stops the calendar instead of silently restarting it empty. If that ever happens the page shows an error
   and the runner sends nothing until the file is put back from a backup: that is the intent.

## Follow-up, same day (Matthew's go on items 2-4: "do what you think is the best fixes")

1. **Drafts are kept instead of asking.** What he types and does not send is kept per email (`r:<inbox>:<id>`), per desk chat
   (`d:<chat id>` or `d:new`) and for the meeting notes, in memory and on the device (`localStorage` `jarvis.drafts`, the newest 30, 20,000
   characters each), put back when he opens it again, with a small "Draft saved" line under the box. Cleared on Send, Save draft, Done,
   Delete, and when a desk message or the notes go. So an alert tap that opens another sheet loses nothing. The three "Close without…?"
   questions are gone for words; the desk chat still asks when a photo or a voice note is attached, because those are not kept.
   A reply draft now sits in the browser's storage on his own devices until sent or saved (it did not before).
2. **Sideways iPad (980-1199 px).** Side panels 250 px (were 300) and tighter edges and gaps in that range only; the status line above the
   command bar wraps onto its own line there. Middle column at 1024 x 768: 220 px -> 356 px (the globe is 316 px, so it now fits; the
   command bar 160 -> 296 px). At 1180 x 820: 376 -> 496 px. From 1200 px up nothing changed: at 1440 the measured middle, globe, bar and
   panel widths are the same numbers before and after (556 / 528 / 496 / 394); the phone layout's code was not touched. Screens:
   `reviews/2026-11-29-fable/shots/` (1024 and 1180 before and after, 1440 and phone before and after).
3. **`globe-preview.html` removed** from the repo and the server. Nothing linked to it (only a code comment, the README and a closed TASKS
   line named it); the README sentence now says where it went. It stays in git history and in the server backup below.

Tests: `jarvis-test.mjs` 678 pass, 3 fail (the same brief-voice checks); 10 new checks (drafts 6, iPad 4). The draft checks and the two
iPad-size checks fail on the old page. Upload: backup `~/upload-backups/before-jarvis-followup-20261129.tgz` (the page and the preview
page); `jarvis/index.html` md5 34942df373d2961151143feb141d02e4 on both sides, chmod 600; live: page 200 and carrying both changes,
`globe-preview.html` 404.
