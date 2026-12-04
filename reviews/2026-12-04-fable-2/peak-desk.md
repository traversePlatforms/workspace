# Code review #2, Fri 4 Dec 2026: Peak sponsor desk

Scope: `matthew/peak-pickleball-sponsorship` (app/, tools/ with tools/finders, contracts and signing, mail/, terms-site/, tests/), code
changed since 29 Nov (44 commits, about 7,200 lines added: sponsor deals and QuickBooks, contracts and online signing, hiring, the inbox
bounce check, tour hosts by schedule, the calendar link guard, push alerts, the finders and Suggested, the deploy guard change).
`matthew/clients/peak-pickleball/tools` has no tracked change in the window. Nothing was sent, approved or switched on. Tests ran on
throwaway copies; the finders test reads no real website.

## In short

- One real defect, in the lead finders (fixed): a failed hand-over to the desk lost that day's finds for good.
- Two small page fixes, live. No security hole found: every new endpoint was checked signed out on the live site.
- The live PHP error log has nothing from the desk's own code since 1 Dec (the entries after that are from one-off scripts in /tmp).
- Speed is fine as measured; one thing to decide (the first load is about 1.1 MB).
- Very little dead code: no PHP or page function without a caller (bar the two settled last time), six unused style rules removed.

## Needs Matthew first

1. **196 finds are waiting in Suggested from the first run.** That is the whole back catalogue of 31 sponsor pages, not a daily rate
   (today's run added 1). Claire's first pass is a big one. Yours to say if she should work through it or if I should thin it first.
2. **The finders suggest cannabis, casino and alcohol businesses** (for example Star Buds, Triple Crown Casinos, several breweries and
   distilleries) and one podcast (Small Town Murder). Claire can reject each; a block list entry would stop them arriving. Whether Peak
   wants those sponsors is not mine to decide.
3. **Any business on a .us website is dropped by the finders**, because `.us` sits in the government and schools filter
   (`lib.cjs` `GOVEDU`). Peak's own site is a .us. Narrowing it to `.gov`, `.edu`, `.mil`, `k12.co.us`, `state.co.us` would let local
   .us businesses through; it changes what gets suggested, so it is listed.
4. **A site whose robots.txt cannot be fetched (network error or a 5xx) is read anyway.** A 401 or 403 is treated as closed, which is
   right. The stricter reading is "could not get robots.txt, skip the site today". It would mean a missed day now and then.
5. **J.A.R.V.I.S. can Keep or Reject a suggestion as Claire or an admin** (`php desk.php as ... sgkeep / sgreject` is not on the refuse
   list). Keep only does what "Local advertisers" add already does, so it may be meant. If Suggested is for Claire's own judgement,
   two lines add them to the refuse list.
6. **The first load of the desk is about 1.1 MB of data** (432 sponsor cards 878 KB, 64 expo cards 247 KB). The website look-up
   results (`scan`) are 274 KB of that, and most cards are never opened. Sending `scan` only when a card is opened would cut the first
   load by about a quarter. Saves after that already send only what changed (30 Nov). It changes how the page loads a card, so it is
   listed, not done.
7. **The public signing page carries a test helper** (`window.__padDraw`, draws a line in the signature box). It can only do what the
   visitor can do with a finger, so it is not a hole, but it is test code on a page sponsors see. Taking it out means changing how the
   tests draw a signature.
8. **Old backups sit in the live data folder**: 20 `*before-*` files (most from 21 Oct, one from 30 Nov), about 1.5 MB, outside the
   web root. Harmless. Say the word and they move to `~/upload-backups`.
9. **Three smaller things, all low:** the signing page's "20 tries an hour" counter is read and written without a lock (two posts at
   once can lose a count; it is only a brake); Suggested shows at most 400, and above 400 waiting the page asks for the list again on
   every redraw; a second finder run on the same day writes over that day's `finds-*.json` (the desk already has them).

## Fixed

| # | What | Where | Fix | Check |
|---|---|---|---|---|
| 1 | **A failed hand-over lost the day's finds.** The sponsor watcher saved "what each page listed" and the news reader saved "links read" before handing the finds to the desk. If the server could not be reached, the finds were written to a file nobody reads and were never new again. | `tools/finders/sponsor-watch.cjs`, `news-read.cjs` | The memory is saved only after the hand-over worked. After a failure the finds are new again the next morning, and the desk skips any that did arrive (already waiting). The run log says `notRemembered`. | `tests/finders-test.cjs` (new): 10/10. The old code fails 5 of the 10. |
| 2 | **A sponsor page that came back empty wiped its memory**, so the day it loaded properly again its whole list counted as new and went to Claire a second time (a kept business is suggested again when seen on a new date). | `sponsor-watch.cjs` | A page that listed businesses before and shows none now is reported as failed and its memory is kept. | Same test, two checks. |
| 3 | A Suggested "website guess" with no `https://` in front would open a page under the desk's own address. Today's finders always send the full address, so nobody has hit it. | `app/index.html` `sgRow` | The link gets `https://` when it has none. | Desk suite, the Suggested screens. |
| 4 | Six style rules nothing uses: `.bf`, `.disp`, `.dmake`, `.dpaid`, `.tbody2` (two rules), `.tdays`. | `app/index.html` | Removed (223 bytes). Checked against the page, `jv-chat.js` and the tests; class names built in code (`h-`, `m-`, `tone-`, `qc-`, `b-`) were left alone. | Desk suite. |

Commits: `eaaa4c12` (finders and their test), `c19d4da6` (page). No attribution lines. Not pushed.

**Tests.** Desk suite (`node tests/desk-test.mjs`, each run on its own fresh copy):

- Before: 1707/1708. The one failure is the known P&L date check. The other known one (interview slot) passed today.
- After: 1707/1708, the same one. A first run after the change showed 1706/1708: the extra failure ("a card: a note with HTML shows
  as text") is a timing check that types in the search box and clicks 200 ms later; it does not touch anything changed, it passed
  before and it passed on the second run. Noted as a flaky check, not fixed.
- Finders: `node tests/finders-test.cjs` 10/10 (a stand-in web server on 127.0.0.1, Claude off, the hand-over faked).

**Deploy.** Fri 4 Dec 2026, 9:39 am Colorado time, `bash tools/deploy-desk.sh fable2-review-20261204`:

- `public_html/peak-desk-28d38d/index.html: sent, md5 match`, then `deploy: OK (1 file(s); backups ~/upload-backups/*.before-fable2-review-20261204)`.
- Before sending, the script found live equal to git (95ac2c77), so nobody had changed it by hand.
- After: the page as a visitor gets it, the cache-busted copy and a local minified build all have the same md5 (c93cc3e1...). The API
  answers 401 signed out.
- The finders run from this machine's own copy (`peak-finders.timer`, 6:15 am), so their fix is in place with the commit. Next run
  Sat 5 Dec, 6:15 am.

## Speed

Measured on the server, read only (three runs each):

| What | Time | Size | Note |
|---|---|---|---|
| Full data load (admin) | 0.11 to 0.12 s, 60 MB peak memory | about 1.1 MB of JSON | See "Needs Matthew" 6. A save's reload sends only changed cards. |
| Inbox list | 0.06 s | 3.5 KB | The bounce check adds at most 6 Microsoft look-ups, each remembered. |
| Suggested list | 0.06 s | 196 items | `suggest.json` is 87 KB; the count on every load costs under 1 ms. |
| The page itself | | 474 KB, 125 KB compressed | 223 bytes smaller after this review. |

Nothing here needed a fix. The finders' daily run took about 1 minute for 31 pages and 3 feeds (3 s between requests to one site).
The follow-up list rebuilds its whole roster before each email; at 6 an hour that is nothing.

## Clutter / dead code

- Removed: the six style rules above.
- No PHP function in `app/api` without a caller except `webpushDecrypt` and `wpEcdsaRawToDer` (a copied library, settled 29 Nov).
  No page function without a caller. No `console.log` or `debugger` in the page. All PHP files lint clean.
- `dist/` (ignored by git) holds a 1 Dec copy of the page. The deploy script builds its own minified copy and does not use it, so it
  only matters to someone who runs the tests with `--page dist/index.html` without rebuilding. Left alone.
- `deal-addons.php` answers 200 with an empty body when opened directly (it only returns a list to the code that includes it). Harmless.
- Old backups in the live data folder: "Needs Matthew" 8.

## Looked at and fine

- **Signed out, on the live site:** `sglist`, `ctfile`, `inboxfile`, `pushsub` answer 401; a wrong calendar link, signing link, adopt
  link, signed-copy link and a wrong-host Terms page answer 404; the QuickBooks callback 400; the data folder 404; the error log 403.
  Every library file in `api/` answers 404 when opened directly (`desk-suggest.php` included).
- **Suggested:** the list, Keep and Reject refuse sellers and the expo account (403) and Claude Check cannot save. Finder text reaches
  the page as text only, links must be http(s), and the batch hook is command line only. The queue has its own lock, taken inside the
  desk's.
- **Signing:** link tokens are 128-bit HMACs compared in constant time, one per purpose (sign, pdf, countersign, adopt). A signature
  needs the page's own form token and a POST, so a link scanner only logs a view. Everything is checked again under the lock. An SVG
  logo downloads as a file under a sandbox policy. The page allows no outside script. Signing stays off for everyone but Matthew and
  the early list, and never through J.A.R.V.I.S.
- **Terms page:** only on links.peakpickleball.us, version checked against the files that exist, not indexed. Live files match git.
- **Calendar link guard:** on every send path the README lists, plus the saves of a signature, a template and the tour wording.
- **Push alerts:** a device address must be a browser push service (item 7 of the last review, fixed 30 Nov and still in place).
- **Hiring, deals, QuickBooks, My book:** role checks at the top of each; the money and sending actions are on J.A.R.V.I.S.'s refuse list.
- **Follow-up list in the sender:** do-not-email is checked last before each email, the roster is rebuilt before each one, the desk
  not readable means nobody is queued, loading it always leaves it paused. Not changed.
- **Deploy guard change (e20e1773):** a file with no live copy is sent; a live file that differs from every committed version still
  stops the deploy. It behaved that way today.
- **Secrets:** nothing in tracked files but test stand-ins. `qbo-keys.sh` prints field names only. The data folder's key files are 0600.
- **The finders' output so far** (194 sponsor-page finds, 4 news finds): business names only, no person's name.

## Not finished

- I did not read every line of the 7,200 added. The deals pricing maths, the PDF writer, the hiring screens and most of the page's
  new screens were covered by the test suite and a scan for callers, not by a line-by-line read.
- The flaky search-then-click check in the desk suite is noted, not fixed.
