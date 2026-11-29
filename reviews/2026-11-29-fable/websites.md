# Websites review, 29 Nov 2026

Scope: traverseplatforms.com (marketing pages, /demo/, /start/, /find/), surgeftw.com, 365aeration.com (and what is left on sixfoldcolorado.com), and the private Peak website mock. Read the code, the form handlers and the live headers; loaded every main page in headless Chrome at phone (390), tablet (820) and computer (1440).

No wording, design, noindex or tracking was changed. Nothing was pushed.

## What was wrong and what happened to it

### Fixed and live

| # | Severity | Where | What | Status |
|---|---|---|---|---|
| 1 | High | `traverse/marketing-site/site-src/demo/_lib.php` (`clean_fields`, `mail_payload`, `ics`) | A line break typed into the company or name field of the demo form went straight into the email Subject and the calendar invite. Tested locally: a post could add its own headers and its own body text to the confirmation that goes out from the Traverse mailbox to any address. One-line fields now lose their line breaks (the notes box keeps them), the Subject and To are forced to one line, and invite names are quoted. | Fixed, live |
| 2 | Medium | `traverse/ops/deploy-app.sh:76` and the live server | Every app deploy wrote its own file list into the upload, so `traverseplatforms.com/files.txt` was public: 75 lines naming every app folder and every api file. The live file is moved to `~/upload-backups/files.txt.removed-from-public_html-20261129` (now 404) and the script no longer lists itself. | Fixed, live |
| 3 | Medium | `site-src/demo/_lib.php` (`with_bookings`) | If the bookings list ever failed to encode, the file was written empty and every booking was lost. It now refuses to write and answers with the "could not be saved" message. | Fixed, live |
| 4 | Low | `site-src/demo/api.php` (slots) | A made-up date (`from=2026-13-45`) threw and answered 500. Now falls back to today (200). | Fixed, live |
| 5 | Speed | Traverse, all 10 pages (`build-site.cjs`) | Every page waited on a stylesheet from fonts.googleapis.com and font files from a second Google server. The same font files are now served from `/fonts/` with the two opening faces asked for early. No request leaves the site on any page. | Fixed, live |
| 6 | Speed | 365aeration.com homepage (`sixfold/aeration365-site/index.html`) | Same change for Outfit and DM Sans (`/assets/fonts/`). | Fixed, live |
| 7 | SEO / sharing | Traverse `/demo/`, `/terms/`, `/terms-of-use/`, `/privacy/`, `/cancellation/` | No share tags, so a link showed a blank card on LinkedIn or Messages. Each now carries the homepage's set, made from its own existing title, description and canonical address, with `og.png`. No new words. `/start/` and `/find/` (noindex) stay without. | Fixed, live |

### Fixed in the repo, not uploaded (needs Matthew's go)

| # | Severity | Where | What |
|---|---|---|---|
| 8 | Medium | `surge/website/build/api/submit.php`, `api/config.php` | The Surge form has a hidden-field check but no limit: a script can post without end, each post an email to info@ and, on two forms, a file of up to 10 MB saved on the server. Added a cap of 12 forms an hour per connection, counted outside public_html; a broken counter never blocks a real enquiry. Tested locally (12 accepted, 13th refused with 429). **Not uploaded** because Surge live changes wait for Matthew's go and the refusal shows one new sentence ("Too many messages from this connection in the last hour."). The next Surge bundle built from the repo will carry it. |

### Found, not changed (decisions)

| # | Severity | Where | What | Why not |
|---|---|---|---|---|
| 9 | Medium | `site-src/demo/api.php:36` (cancel) | The cancel link in the confirmation email cancels the demo on a plain page load. Some mail systems (Outlook Safe Links, company mail scanners) open every link in an email before the person does, which would cancel a prospect's demo without anyone tapping. The usual fix is a page with a "Cancel my demo" button. | Needs a new button and sentence on a customer page: wording is Matthew's. |
| 10 | Low | Traverse `/terms/` on a computer | The page still moves once after first paint (layout shift 0.21, was 0.36): the heading wraps differently until the font arrives. Under 0.1 on every other page and size. | A fix means tuning the fallback font's metrics: a design choice. |
| 11 | Low | sixfoldcolorado.com `/api/submit.php` | The domain only forwards to 365aeration.com, but the old contact-form handler is still there and still accepts posts (405 on GET, rate-limited). Nothing links to it. | Sixfold's site: only changes Matthew asks for. Suggest retiring it. |
| 12 | Low | 365aeration.com `/q/`, `/sign/`, `/card/` etc. | Still load Google Fonts. | Deposit and signing pages: left alone on purpose; same change as #6 if wanted. |
| 13 | Low | surgeftw.com | Still loads Google Fonts (Anton, Archivo) on all 23 pages. | Surge live changes need a go. |
| 14 | Low | Surge live `assets/img/` | Three unused photos ship with the site (`office-floor-a.jpg`, `office-floor-wide.jpg`, `.webp`, about 800 KB). No visitor downloads them. | Declutter only; needs a Surge upload. |
| 15 | Low | 365 homepage photos | `beds`, `haul-truck`, `crew-felling` are 160 to 198 KB each at 1000 px. Could be about half. | Re-saving a WebP from a WebP loses quality; needs the original photos. |
| 16 | Low | Traverse `sitemap.xml` | `lastmod` still says 2026-10-31. The file is made on the server by `open-site.sh`, not by the build. | Harmless; update at the next content change. |
| 17 | Info | Peak mock `js/site.js` | A badly formed `?p=%` on coming-soon.html throws a console error (nothing else breaks). | Private mock; not worth an upload. |

### Checked and sound

- **Traverse checkout and Find my app** (`traverse/app/api/traverse-start.php`, `traverse-findapp.php`, `/start/`, `/find/` pages): rate limits on every step, the checkout address comes only from our own API, Find my app gives the same answer to everyone before it looks anything up, pages write with `textContent`. No changes needed.
- **Demo manage page**: key checked with `hash_equals`, 404 without it, every value escaped.
- **365 relay** (`api/lead.php`): passes on only six named actions, key kept above public_html. **Scan counter**: time and piece only.
- **Surge form**: header fields forced to one line, upload names random, type and extension both checked, uploads folder refuses web access.
- **Peak mock gate**: path check with `realpath`, 10 wrong codes per 15 minutes, cookie is Secure/HttpOnly, noindex header on every answer, robots prefix only.
- **Headers**: HSTS, nosniff and Referrer-Policy on all three public sites; frame rules as documented.
- **Rendering, all sites, three sizes**: no sideways scroll, no console errors, layout shift under 0.1 everywhere except #10. Canonicals, titles, descriptions, one h1 and alt text present on every public page. No broken internal links.
- **Live copies carry no notes**: HTML comments and build notes are stripped on all three public sites.

## Speed

The sites were already light; this pass did not shrink page weight. What changed is who the page waits on.

| Page | Before | After |
|---|---|---|
| Traverse, every page | 2 outside servers (fonts.googleapis.com, fonts.gstatic.com), 1 render-blocking outside stylesheet | 0 outside servers, 0 outside stylesheets |
| Traverse homepage HTML (live, uncompressed) | 113,413 bytes | 117,297 bytes (the font declarations are in the page now) |
| Traverse layout shift on a computer | `/terms/` 0.36, `/start/` 0.064, `/demo/` 0.016 | 0.21, 0.001, 0 |
| 365 homepage | 2 outside servers | 0 |
| 365 homepage HTML (live) | 28,069 bytes | about 32,000 bytes |

First-paint times measured before and after were within the run-to-run noise (roughly 100 to 600 ms on every page), so no timing gain is claimed. Surge's homepage is the heaviest page (about 1 MB on a phone, 1.9 MB on a computer), nearly all of it the hero video.

Renders before and after were compared pixel by pixel at 390, 820 and 1440: identical on Traverse `/demo/`, `/editions/`, `/find/`, `/privacy/`, `/terms/` and on the 365 homepage. The Traverse homepage differs only where its hero animates.

## What was uploaded

**traverseplatforms.com** (`sg.sh trav`)
- Backup: `~/upload-backups/before-site-20261129-fable-sites.tgz` (the 12 files replaced).
- Uploaded 20 files: 10 pages as `minify-public.cjs` copies, `demo/_lib.php`, `demo/api.php`, 8 font files in `fonts/`. MD5 match 20 of 20.
- Cache flushed (domain id 1).
- Live checks: all 10 pages 200; the 7 sitemap pages 200 with their own canonical; share tags on the 7 public pages; no Google Fonts address on any page; noindex still on `/start/`, `/find/`, `/start/welcome/` and on none of the public pages; slots API 200 (and 200 on a made-up date); plans API 200; `_lib.php` 404; fonts served as `font/woff2`; `/files.txt` 404.
- Tests: local booking run (book, double-book refused, cancel, wrong cancel link 404, injected line breaks flattened); `mailtrack-all-test.mjs` 42 passed.

**365aeration.com** (`sg.sh a365`)
- Backup: `~/upload-backups/index.html.before-fable-sites-20261129`.
- Uploaded `index.html` (minified copy) and 4 font files in `assets/fonts/`. MD5 match 5 of 5.
- Cache flushed for both names.
- Live checks: `/`, `/q/`, `/sign/`, `/card/` 200; plain and cache-busted homepage identical to the uploaded file; canonical unchanged; www and aeration365.com still 301; security headers unchanged.

**surgeftw.com, sixfoldcolorado.com, Peak mock**: nothing uploaded.

## Commits

- `0522145b` Traverse demo booking fixes
- `5d0e2793` App deploy: file list no longer names itself
- `e40a3e13` Traverse website: own fonts, share tags
- `2b2d75fb` Surge form cap (not uploaded)
- `3cdc5748` 365 homepage: own fonts

## Left for Matthew

1. **Surge form cap (#8)**: say go and it uploads (one file pair, backup first).
2. **Demo cancel link (#9)**: yes or no to a confirm page with a "Cancel my demo" button.
3. **Old Sixfold form handler (#11)**: yes or no to retiring it.
4. Optional, same change as done on Traverse: own fonts on Surge (#13) and on the 365 quote and signing pages (#12).

## Follow-up, same day (Matthew's go on the three open items, relayed by the coordinator)

| Item | What was done | Checks |
|---|---|---|
| #8 Surge form cap | `api/submit.php` and `api/config.php` uploaded to live surgeftw.com. Backup `~/upload-backups/surge-live-form-before-cap-20261129.tgz`; MD5 match 2 of 2; cache id=1 flushed. Staging not touched. | From the server: GET 405; hidden-field post answers ok and sends nothing; 12 empty posts answer 422 (validation), the 13th and 14th 429; `submissions.log` unchanged (12 lines before and after), so no email went to info@; the test counter was deleted afterwards. `/`, `/contact/`, `/book/`, `/careers/` 200, `config.php` 403. **A full real submission was not sent** (it would email the office inbox). |
| #9 Demo cancel link | The link now opens "Cancel your Traverse demo?" with the day and time, the button "Yes, cancel it" (a POST with the booking's key) and the link "Keep my demo". Opening the link cancels nothing; pressing twice is harmless; old emails' links land on the same page; noindex. Commit `3aaa355a`. Backup `~/upload-backups/before-demo-cancel-confirm-20261129.tgz`; MD5 match; cache flushed. | New `traverse/marketing-site/tests/demo-booking-test.mjs`: 15 passed (book, double-book refused, GET/HEAD several times cancels nothing, wrong key 404, button cancels, second press unchanged, time reopens). `mailtrack-all-test.mjs` 42 passed. Live: slots 200, a link that matches nothing 404 on GET and POST, the 6 Nov cancelled test booking's link says cancelled. No live booking was made (it would email Matthew), so the asking page itself was seen only on the test copy and in a render. |
| #11 Old Sixfold form handler | Nothing posts to it: no reference in the 365 site, the apps or the QR pages, and no request to `/api/` in the server's recent logs. `sixfoldcolorado.com/api/submit.php` is replaced by a stub that reads, saves and sends nothing: GET forwards (301) to https://365aeration.com/, anything else answers 410 with one line pointing to the site and (720) 830-4553. Source of the stub: `sixfold/site/api/submit.retired-2026-11-29.php`. Old handler kept in `~/upload-backups/sixfold-api-submit.before-retire-20261129.php`; `submissions.log`, `config.php` and `smtp.php` untouched. | GET 301, POST 410, `config.php` 403, homepage still 301. |
