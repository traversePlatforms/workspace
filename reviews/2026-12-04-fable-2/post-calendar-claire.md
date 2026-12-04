# Code review #2, Fri 4 Dec 2026: the post calendar, Claire's measure list and the field tools around it

Scope: code changed since Sun 29 Nov 2026 in `traverse/post-calendar` (app, server, tools, test), `matthew/claire/tools`, `traverse/app/api`,
`traverse/app/tools`, `traverse/app/summit-de59ae83`, `traverse/data-pipeline/door-territory`, `traverse/prospect-desk` (app, tools, tests)
and the Sixfold card scripts the calendar runs (`sixfold/content/card-rebuild.mjs`). 40 text files changed in that time; the main pieces are
the card-words rebuild, the notice line and the deadline guard (30 Nov), door money on the job card (29 Nov), the measure note and Claire's
"My lawns to measure" list (2 Dec), the Site score on the Prospect Desk (30 Nov) and the solar-exit installer fetch (30 Nov).

Nothing was approved, posted, scheduled, queued or emailed. No hold was touched. Every test ran on throwaway copies. Live was only read
(sizes, counts, the loader's read-only `list`), except the one field-app upload below.

**State as found (left as found):** Surge has no hold on it (the note of Thu 3 Dec says Matthew lifted it); Peak has Facebook and Instagram
held. 78 posts: Sixfold 19 drafts and 9 published, Surge 27 drafts, Peak 23 drafts. Nothing is approved anywhere. The Prospect Desk queue is empty.

## Needs Matthew first

1. **The request helper cannot touch a picture on the cloud computer.** Since it moved there (23 Nov) it has no `python` command (the
   machine has `python3`; the helper is allowed `python -I` only) and the Sixfold job photos drive is not there. So any change of Jen's that
   needs a new, cropped or replaced picture ends "cannot" and an alert to you (it happened Tue 1 Dec on the fall clean-up card). Captions,
   reordering, card words and a card photo she attaches herself still work. Making it work means allowing `python3 -I` in
   `request-watch.sh` and the prompt, and copying the job photos to the cloud computer. Your call: it widens what the unattended session
   may run, which is the same open question as item 1 of the 29 Nov review.
2. **The 24-hour guard watches Sixfold only.** With Surge's hold lifted and its first posts set for Mon 7 Dec 9:00 am, a Surge draft you have
   not approved gets no "due within 24 hours" alert. One setting (`POSTREQ_GUARD_CLIENTS="sixfold surge"`). Your call: it changes what
   alerts you get.
3. **Sixfold's Thu 3 Dec 3:00 pm post did not go out** (p881f123c73, still a draft; the guard told you on Wed 2 Dec). Sat 5 Dec 2:00 pm is
   also an unapproved draft; the guard will alert at 2:00 pm today. Jen's to approve; stated only.
4. **Old copies in the Prospect Desk's live data folder:** 45 `*.before-*` files, about 45 MB (old queues, seeds, logs, two old copies of
   the desk code). They are beside public_html, not inside it, so nothing is exposed, but the rule is that such copies live in
   `~/upload-backups`. They are the only copies of those old queues, so I did not move them.
5. **The site scorer says it is Chrome on Windows** when it reads a company's homepage (it does obey robots.txt). An honest name would get
   it turned away more often. Your call.
6. **314 `.bak-allsizes` / `.bak-gapfix` files, 276 MB,** sit untracked in `traverse/data-pipeline/door-territory` and fill `git status`.
   Not deleted (archive, never delete); a line in `.gitignore` or a move to `_archive/` clears it.
7. Claire finished all 37 lots of the 2 Dec list on Thu 3 Dec. None of them is in the tune's KEY yet, and her app now says "All done":
   the next list is yours to send.

## Fixed

| # | What | Where | Fix | Check |
|---|---|---|---|---|
| 1 | An alert to Matthew that failed to send was written off as sent. The deadline guard marked the post "alerted" either way, and a "cannot" was never retried, so the 30 Nov "never silent" rule could go silent again. | `traverse/post-calendar/tools/request-watch.sh` | A failed alert is kept in `alerts-unsent.txt` and sent at the start of the next run that can; kept once, not piling up. | pc-test, 4 new checks; the old script fails them. Commit `1562df7c` |
| 2 | On a house with a note and no size, Change offered "Keep 0 sq ft, measured by hand". | `traverse/app/summit-de59ae83/index.html` (`handBox`) | It says "Keep the note as it is". One line; same source builds every edition. | measure-test, 3 new checks. Commit `d4acde63` |
| 3 | `hand-logs.mjs` printed each measure's day in UTC, so an evening save showed the next day. | `traverse/data-pipeline/door-territory/lawn-trial/hand-logs.mjs` | The day in Colorado. | Run read-only against the server: 77 measures listed. Commit `d9bf2a35` |
| 4 | The site scorer left a 12-second timer running after every fetch; three dead lines. | `traverse/prospect-desk/tools/site-score.mjs` | Timer dropped when the fetch ends; dead lines out. Scoring unchanged. | Fetch run against a local stand-in, old and new: same answers. Commit `807ff9b2` |

Tests, before and after (each on its own fresh copy):

| Suite | Before | After |
|---|---|---|
| `traverse/post-calendar/test/pc-test.mjs` | 440/440 | 444/444 |
| `traverse/post-calendar/test/pc-ui-test.mjs` | 98/98 | not touched (see the note below) |
| `traverse/app/review-measure-1121/tests/measure-test.mjs` | 143/143 | 146/146 |
| `traverse/prospect-desk/tests/desk-test.mjs` | 183/183 | not touched (the desk's code did not change) |

**Deployed, Fri 4 Dec 10:05 am:**

- Field app (fix 2): built with `sync-es`, `build-editions.cjs`, `minify-page.cjs`; before the upload `deploy-app.sh --check` showed live
  the same as the repository (0 of 84 differ), so only this change went. `bash traverse/ops/deploy-app.sh fable2-keepnote`:
  **"all checks passed"**, backup `before-fable2-keepnote-20261204-100548.tgz`, md5 match on 84 files and 75 template files.
- Practice copy: `deploy-practice.sh`, **"all checks passed"**, backup `before-practice-20261204-100614.tgz`.
- Houston test install: `deploy-client.sh c-houston-lawn-test`, **"all checks passed"**, backup `before-c-houston-lawn-test-20261204-100617.tgz`.
- Checked live, plain address and cache-busted: Sixfold 365, Roofing, Yards, Solar, Pest, Security, Solar exit, the practice copy and
  Houston all carry the new line, and each `version.txt` matches its build.
- Fixes 1, 3 and 4 run from the repository on the cloud computer, so there is nothing to upload. The watcher's 10:00 am run used the new
  script and ended clean. The post calendar's server and page were not changed, so `deploy.sh` was not run.

## Speed

- Site scorer: the tool exits 13 ms after its last fetch instead of 12 s (measured, old against new).
- Claire's list on the server: 0.17 s for her 37 lots, start to finish from the command line (three runs). Nothing to fix.
- Prospect Desk, 9,019 companies: the new "Best web-service leads first" sort takes 36 ms here, the four Website chip counts 2 ms.
  Keeping each company's rank first would make the sort 10 ms; not worth a change to a page that sends email.
- Post calendar live: `state.json` 312 KB, sessions 50 KB (197 editor sessions, the leftovers from before 29 Nov; no longer growing),
  `events.log` 255 KB. The watcher signs in twice every 10 minutes (once for the guard, once for the requests); it could be once. Left.
- A card-words rebuild starts Chrome seven times (three pictures, four measurements). Only on a request, so left.

## Clutter / dead code

- `site-score.mjs`: `lastHit` (never read), an empty `if`, a `.then(r => r)`. Removed (fix 4).
- Prospect Desk data folder and the door-territory `.bak` files: items 4 and 6 above.
- Each `site-score.mjs publish` leaves a `sitescore.before-<stamp>.json` beside the live one. One a month; left.
- No stray debug output and no key, code or token in any changed file (40 files scanned).

## Looked at and fine

- **No way out without an approval.** The two new server actions (`cardwords`, `notice`) are editor-or-Matthew only, refused to a client
  sign-in; `cardwords` is a picture change like any other (the approval drops, checked again inside the lock); `notice` is not part of the
  fingerprint and changes nothing that goes out. The runner was not changed since 29 Nov. The editor still cannot approve.
- Card words: only plain text or `<b>` reaches the card page; the build script is named by the card's own recipe and must sit under
  `sixfold/content`; the rebuild refuses when the words do not fit or the live card is not what the script draws. Works on the cloud computer.
- The notice text is escaped everywhere the page shows it.
- **Claire's measure-only role.** `measurelist` gives her only her own list; the office and sales reps get 403; another install's admin
  gets 403; the command-line action cannot be reached from the web. She still cannot change anyone else's measure or note. The list
  shows no owner and none of our lawn figures. Every reader of a hand measure checks the size, so a note alone is never used as a
  lawn size or a quote size.
- Door money (29 Nov): the door payment is written only after the card charge succeeds, so a failed charge does not count it twice.
- Site score on the desk: display only, never part of the queue or a merge field; a score is dropped when the website changes.
- `fetch-installers.mjs`: reads the company field only, no keys. Its "fetched" day is UTC's (a data stamp, not shown to anyone).
- `pc-ui-test.mjs` failed 7 checks once while another reviewer's suites were running, then 98/98 alone. Timing under load, not the code.

## Not finished

- The post calendar's page and runner were read only where they changed since 29 Nov; I did not re-audit the whole runner.
- The other field-app browser suites (lead fixes, pay now, the 29 Nov review suite) were not re-run for the one-line label change.
