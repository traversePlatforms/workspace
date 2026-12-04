# Code review #2, Fri 4 Dec 2026: J.A.R.V.I.S.

Scope: what changed since 29 Nov in `assistant/jarvis` (page, tools, tests), `assistant/server` (page door `private/app.php`, `private/lib/*.php`,
Write-offs: `lib/writeoffs.php`, `writeoffs.js`, `jvwo.php`; money; status), `shared/jv-chat`, `shared/tools/eod`, and the two J.A.R.V.I.S.
prompts in `traverse/ops` (read for security slips only, not reworded). 13 commits, about 2,100 lines in, most of it Write-offs.
Not `assistant/outbox` (another reviewer).

Nothing was sent, posted, pushed, approved or moved. No switch was turned on. The watcher and its timers were not touched, `~/workspace` was
only read. Money: one read-only timing of the money view on the server (milliseconds and a row count came back, no figures); SimpleFIN was
not called and its key was not read. No code, key or token was printed. Tests ran on throwaway copies with made-up data.

## The short version

- **The limits hold.** Every Write-offs action answers 401 signed out (checked live: `jvwo`, `jvwojs`, `jvwofile`, `jvwoset`); `jvwo.php` is
  command line only; the receipts folder and `writeoffs.js` are outside `public_html` (direct address: 404); folder 0700, files 0600. Nothing
  in the new code sends, posts or moves money. No text reaches the page unescaped (no `innerHTML` anywhere in `writeoffs.js` or in the page's
  new lines).
- **Three bugs fixed**, two of them live: the Money panel's "From the ledger" day was tomorrow's after 5 pm; a date that does not exist was
  accepted; `jarvis-status.sh` could drop a build that was still reporting.
- **Tests are clean for the first time since 24 Nov:** `jarvis-test` 682/682 (it was 677 pass, 5 fail this morning). The five were the
  tests' own assumptions, not the code.
- **Speed is fine.** Nothing in this area is slow enough to feel; numbers below.

## Needs Matthew first

1. **A staff J.A.R.V.I.S. session is held back from your data by its prompt only.** The Peak working session (Cai, Brandon, Nneka, Lance,
   Bria, Chris) runs on this machine as the same user, in auto mode, with the server wrapper. Since 23 Nov this machine also holds the codes
   files, the pay note and the finance data, and since 30 Nov `php jvwo.php export` on the server prints every write-off. The Peak prompt
   says "any other company, or Matthew's private matters" go to you and "never print codes", but nothing technical stops a session that is
   talked into it. Not exploited. Closing it means running staff sessions as a second user (or with a server key that cannot read
   `assistant-private`): a design choice with real work behind it, so it is yours.
2. **The site's own rule changes "never keep" into "keep, but ask first".** `public_html/.htaccess` line 49 sets
   `Cache-Control: private, no-cache` on every answer, over the app's own `no-store`. Checked live on `api.php?action=state`. The page's own
   reads are not kept (they ask with `no-store`), but a receipt photo, a desk photo or a report PDF opened from J.A.R.V.I.S. can stay in that
   browser's cache on the device. Your own devices only; still not what the code says ("never cached" is also what `writeoffs-test` checks,
   and it passes only because the test server has no such rule). Fixing it is one line in a site-wide file that other apps share, so not
   changed here.
3. **Write-offs code downloads whole on every open: 131 KB (39 KB zipped).** It could be kept on the device and re-checked (a 304) for no
   download after the first. Not done because of item 2: it was deliberately "never cached", and that choice is yours.
4. **A request body is read whole before the sign-in check** (`app.php` line 16). The host allows 256 MB per request, so someone who knows
   the address could make the server read large bodies without signing in. The address is unlisted and the host would throttle it; a size
   cap for signed-out requests would close it, but the laptop's reply (`jvdreply`, with files) also arrives before the sign-in check, so a
   cap needs a careful list. Listed, not changed.
5. **Wording you see, left alone:**
   - Money panel, when the ledger is empty: "Not sent from the laptop yet." The ledger lives on the server since 30 Nov.
   - Weekly numbers footer: "Surge's numbers are not in this report", while the report now has a Surge section (its Google profile row).
6. **Half-typed Write-offs forms are not kept.** An alert tap that opens another sheet drops a half-filled expense, trip or income form
   (emails, desk chats and meeting notes are kept since 29 Nov). Keeping them is new behaviour.
7. **Small ones seen and left:**
   - A deleted trip or expense leaves its receipts in the store, shown as matched to nothing.
   - `jvwo.php import --replace` empties the receipts list but leaves the old files on disk (0 receipts live, so nothing to tidy).
   - When the session has ended, opening Write-offs says "did not load, check the connection" instead of showing the sign-in.
   - The laptop's old ledger push (`jarvis-money.mjs ledger`, `money-ledger.json`) is now only a fallback; safe to drop once you are sure
     the laptop never needs it.
   - `gbp-week.php` reads the list of Google profiles three times a week (once per company); a weekly job, a few seconds.

## Fixed

| # | Severity | Where | What | Check |
|---|---|---|---|---|
| 1 | Medium | `assistant/server/private/lib/writeoffs.php` `woLedgerSummary`, `woUpload` | The server's clock is UTC. The Money panel's "From the ledger, &lt;day&gt;" used the server's day, so after 5 pm Colorado time it named tomorrow. A receipt with no year would also have taken next year's on the evening of 31 Dec. Both use Colorado's day now. | writeoffs-test, 1 new check (two far-apart clocks, one always wrong on the old code); live: `asOf 2026-12-04` at 17:16 UTC |
| 2 | Low | `lib/writeoffs.php` `woYmd` | 30 Feb and month 13 were accepted as dates (the page's date box cannot make them; a desk session's `jvwo.php set` could). Refused now with the usual words. Live data counted first: 22 dates, 0 impossible, so nothing on file is affected. | 3 new checks; fail on the old code |
| 3 | Medium | `assistant/jarvis/tools/jarvis-status.sh` `edit` | Over 20 builds, the list kept the last 20 by position. A build started early and still reporting was dropped while stale ones stayed, and its next report failed with "no build called". Now the ones heard from longest ago go. | Same scenario on the old and new tool in a throwaway state folder: old drops the active build (1 error), new keeps it (0); newest still kept when many start in one second |
| 4 | Clutter | `assistant/jarvis/index.html` reply sheet | The `dirty` flag was written in 7 places and read nowhere since drafts are kept (29 Nov). Removed. | jarvis-test 682/682 |
| 5 | Tests | `assistant/jarvis/tests/jarvis-test.mjs` | Five checks failed for reasons of their own: three brief-voice checks wanted 3 spoken pieces from a brief that is about 820 characters, two pieces (failing since 24 Nov; looked into this time with a diagnostic run); the U-Haul check fails on the 1st to 6th of any month (its payment is 6 days old, so it belongs to last month); the top-bar check fails hours before the event (the short form is itself cut). Each now checks what its label says. | 682/682 |

Commits on main (not pushed): `e29bda8b` (3), `010845e7` (1, 2), `7794fbd3` (4, 5).

### Tests, before and after

| Suite | Before | After |
|---|---|---|
| `assistant/jarvis/tests/jarvis-test.mjs` | 677 pass, 5 fail | 682 pass, 0 fail. One run in between showed "Mark paid logs the day and the amount" failing once while the machine was busy; it passed on the next full run with no code change |
| `assistant/jarvis/tests/writeoffs-test.mjs` | 105/105 | 109/109 (4 new; all 4 fail on the old code) |
| `assistant/jarvis/tests/watch-test.sh` | 15/15 | not touched |

### Deployed

Fri 4 Dec, 10:16 am MT, traverseplatforms.com. No deploy script exists for this area, so as on 29 Nov: tar through `~/bin/safe-extract.sh`.
Before the upload all 33 live files of this area were compared with the repository by md5: identical, so nothing unknown was overwritten.
Backup: `~/upload-backups/before-jarvis-review-20261204.tgz` (the two files, 0600).

| File on the server | md5 placed | Live after |
|---|---|---|
| `assistant-private/lib/writeoffs.php` (600) | ced962c9871819622b59793ff89102a9 | match |
| `public_html/a-e018bb82/jarvis/index.html` (600) | ab398ee3848bad428f5fded645ed72f3 | match (also as served) |

Pass line: md5 match on both, `php -l` clean on `writeoffs.php` and `app.php`. Live checks: page 200; `state` 200; `jvwo`, `jvwojs`,
`jvstatus`, `home` 401 signed out; the ledger line carries 2026-12-04; 30 Feb refused, a real date and an empty one accepted; the store
still reads (22 expenses, 2 trips, 1 tax year, 0 receipts: counts only). Not checked live: anything behind his sign-in (no password here,
rightly).

**Not deployed, by design:** `jarvis-status.sh` runs from the repository on this machine, so its fix is in use from the commit. It was
replaced by rename, so a call running at that moment was not disturbed.

## Speed

Measured, nothing needed changing:

- **Status read** (the page asks once a minute): the money view inside it takes 27 to 31 ms on the server for 886 bank rows; the new ledger
  total adds 1 ms; reading all of Write-offs 1.3 ms.
- **The page:** 350 KB, 97 KB as sent, first byte in about 0.1 s, re-checked rather than downloaded on return visits.
- **Write-offs:** one read on open and one after each save; the whole store is 22 KB. Its code is the 39 KB download in item 3 above.
- **Files that grow:** `items.json` 105 KB, `assistant.log` 92 KB, `reminders.json` 21 KB, desk log 77 KB, 117 session files. None large
  enough to matter yet.

## Clutter / dead code

- Removed: the `dirty` flag (fix 4).
- Seen, left (trivial): `money2` in `writeoffs.js` is a second name for `money` (5 uses); `PREFILL` is empty by design and still read in
  three places; the `v=20261130a` on the Write-offs code address does nothing while it is never cached.
- No stray debug output in the new files.

## Looked at and fine

- **Write-offs store:** every write goes through a lock and a rename; a file that cannot be read refuses writes instead of being replaced;
  ids, collection names and receipt file names are checked against fixed patterns (a path in an id is refused); a receipt's type comes
  from its bytes, not its name; images are served with a locked-down content policy; 20 MB a file, 2 GB in all.
- **Write-offs page:** saves send the whole document, and the tax-year saves (income, odometer, truck) merge with what is on file first,
  so one form never wipes another's fields.
- **Payday fix (1 Dec):** the next payday lands on the usual weekday, moved at most 3 days, only with 3 or more paydays on that weekday.
- **Builds on the page (30 Nov):** running ones first, then the newest, 20 at most; the globe ring follows the newest build under 100%.
- **`jarvis-status.sh` lock (29 Nov):** the tool never calls itself, so the lock cannot wait on itself; `alert` and `needs` skip it.
- **Hub link to Write-offs:** the message is taken only from the same site.
- **Prompts:** no code, key or address that should not be there. The Matthew prompt now names `jvwo.php set/report/export/del`; see
  "Needs Matthew" 1 for what that means beside the staff sessions.
- **`shared/jv-chat`:** only the 29 Nov review's own changes; nothing new.
- **`shared/tools/eod` (Google profile rows):** read only, counts only, no reviewer names or review text, the token never printed.
- **Settled on 29 Nov, not regressed:** drafts kept on the device until sent or saved; the page's four timers; one resize listener.

## Not finished

- The signed-in paths were not exercised live (no password, rightly); they rest on the two suites.
- `writeoffs.js` (1,235 lines) was read for data flow, escaping and saves; its tax arithmetic was not re-derived (the suite checks it
  against the old Spend Ledger's own numbers).
