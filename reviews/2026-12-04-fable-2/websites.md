# Websites review #2, Fri 4 Dec 2026 (about 10:20 to 10:30 am MST)

Scope: code changed since 29 Nov 2026 in `traverse/marketing-site` (site-src, site, services-page, build scripts, tests), the private services page at `/services-8ff344/`, `sixfold/aeration365-site`, `surge/website/build`, `matthew/peak-pickleball-sponsorship/terms-site` (Peak's Sponsorship Terms page on links.peakpickleball.us) and the code in `matthew/clients/peak-pickleball` (weekly report tools, nightly pull, month-POC tools, email template). Read the code and every diff, rebuilt the Traverse site in a throwaway copy, compared every file with the live servers by MD5, and checked live headers as a visitor.

No wording, price, image or layout changed. Nothing private was opened. Nothing was uploaded to any site (one file permission was changed on the Traverse server, see Fixed #2). Nothing was pushed.

## Needs Matthew first

1. **The privacy page's built files are live but not committed.** `site-src/privacy/index.html` and `site/public_html/privacy/index.html` carry the 30 Nov QuickBooks wording (dated 30 November 2026, the Intuit paragraph, Intuit in the provider list, the "other apps Traverse runs for its clients" line). They are exactly what `build-legal.cjs` makes from the committed draft (`4d8c41fb`), and the live page is the same file (MD5 match), so nothing is waiting to go out. I left them alone as told. His call or the owner of that work: commit the two files so the repo matches live.
2. **The legal pages cannot be built on the cloud computer as the script says.** `build-legal.cjs` needs the `marked` package, which is not installed in the repo here. It works with `MARKED_DIR=$HOME/jarvis/tools/md2pdf` (I added that line to the script's header). Adding `marked` to the repo's own `package.json` would be cleaner, but that file is shared, so it is his call.
3. **Homepage screenshots are never kept by the browser.** `/shots/*` and `/og.png` answer "private, no-cache" (they are owner-only files, so they go through the site-wide no-cache rule). A returning visitor, or someone going from the homepage to the trades page, asks the server again for each picture (answer 304, about 0.1 s each, no bytes). A one-week cache rule for `/shots/` in `.htaccess` would stop that. Not done: it means editing the live `.htaccess` that every app and Peak's links run under, and a replaced screenshot would then take up to a week to show. Small gain; yes or no.
4. **34 MB of old review screenshots are tracked in git**: `traverse/marketing-site/review-1030`, `review-props-1030`, `review-site-1030b` (173 files) and `checkout-walkthrough` (25 files). No script, test or page refers to them. Archive or keep: his call (archive, never delete).
5. **Peak's Terms page has no upload script.** `terms-site/index.php` and the dated file went up by hand on 3 Dec (both match the repo by MD5). A new version of the Terms means a new dated file in `peak-terms-data/`, a new short code in `site-src/htaccess.txt`, a rebuild and an `.htaccess` upload. Worth a small script before version 2; not needed today.

## Fixed

| # | What | Where | Fix | Check |
|---|---|---|---|---|
| 1 | **The next site rebuild would have taken Peak's Sponsorship Terms page down.** The 3 Dec rules for `/sponsorship-terms-…/` and the short link `/t/k5zget` (printed on signed agreements) were added to the built and live `.htaccess` but not to the source, `site-src/htaccess.txt`. `build-site.cjs` deletes `site/` and rewrites `.htaccess` from the source, so the next rebuild and upload would have dropped them (both addresses 404). | `site-src/htaccess.txt`, `build-site.cjs` | The 10 lines are in the source now, and the build refuses a template without them. | Rebuild in a throwaway copy: every file in `site/public_html` identical to the tracked copy; `.htaccess` MD5 equals live (`e66bf5f3…`). Guard tested: rules removed, build stops with "lost Peak's Sponsorship Terms rules". `demo-booking-test.mjs` 15 passed, 0 failed. |
| 2 | **The private services page could be read without its noindex header, and under Peak's name.** Asked for as `/services-8ff344/index.html`, the host's front server handed the file out itself, skipping `.htaccess`: no `X-Robots-Tag`, a six-month cache, and the same page answered at `links.peakpickleball.us/services-8ff344/index.html`. (The page's own noindex meta was there throughout, and the folder name was still needed.) | Live server, `services-page/README.md` | `chmod 600` on the live `services-8ff344/index.html` (the same way `robots.txt`, `og.png` and `/shots/` are kept), so it always goes through the rules. README now carries the step for every upload. | Live, plain and cache-busted: `/services-8ff344/` 200, same MD5 as before (`6e8f623a…`); `/services-8ff344/index.html` 200 with `X-Robots-Tag: noindex, nofollow, noarchive` and `private, no-cache`; on links.peakpickleball.us both addresses 404; its pictures and the homepage unchanged. |
| 3 | Builder note | `build-legal.cjs` header | Where `marked` lives on the cloud computer (see Needs Matthew #2). | With that setting the four legal pages come out byte for byte as the live ones. |

**Commit:** `b153924b` (four files: `site-src/htaccess.txt`, `build-site.cjs`, `build-legal.cjs`, `services-page/README.md`). No attribution line. Not pushed.

**Deploy result: nothing to upload.** Fix 1 brings the source in line with what is already live, so the built site is unchanged (rebuild equals live, file for file). Fix 2 is a permission on one live file, no file content changed, so no backup was needed; to undo: `chmod 644 services-8ff344/index.html`. Had an upload been needed, the Traverse site would have carried the uncommitted privacy files; they are already live, so that would have been harmless, but none was made.

**Surge, 365aeration.com, sixfoldcolorado.com:** nothing uploaded, nothing changed.

## Speed

Measured live, Fri 4 Dec about 10:25 am MST, from the cloud computer (compressed transfer, whole request):

| Page | HTML over the wire | Time |
|---|---|---|
| traverseplatforms.com `/` | 18,046 bytes (117,297 unpacked) | 0.14 s |
| `/editions/` | 13,261 | 0.11 s |
| `/demo/` | 5,985 | 0.10 s |
| `/privacy/` | 5,587 | 0.09 s |
| `/terms/` | 11,316 | 0.09 s |
| `/services-8ff344/` (private) | 5,293 (20,679 unpacked) | 0.09 s |
| Peak Sponsorship Terms (`/t/k5zget`) | 6,245 | 0.13 s |
| 365aeration.com `/` | 8,886 | 0.17 s |
| surgeftw.com `/` | 8,621 | 0.13 s |

- **Services page:** 8 pictures of its own, 262 KB in total (23 to 57 KB each, WebP), plus two of the homepage's screenshots (149 KB and 82 KB). All ten have width and height set and load lazily; fonts come from the site's own `/fonts/` with the two opening faces asked for early; no script on the page; no outside request. Nothing to trim.
- **Fonts, icons, the services pictures, `/sv/v.js`:** kept by the browser for a year. **Screenshots and `og.png`:** not kept at all (Needs Matthew #3).
- **Traverse homepage:** two screenshots load on the page, both lazily, as WebP with the PNG as fallback (149 KB and 115 KB).
- Nothing got faster in this pass; nothing got slower. No timing gain is claimed.

## Clutter / dead code

- `site-src/icons/icon-48.png` and `icon-192.png` are built, uploaded and let through the noindex rule, but no page links them (`favicon.ico` already holds the 48 px mark). 6 KB; harmless.
- `build-site.cjs` header still says "Still noindex: the pricing is sample…"; `site-src/htaccess.txt` opens with "Out of search until Matthew opens it" and keeps the 15 Oct password notes. All out of date since the site opened on 30 Oct. Comments only; the live copies are served without them being visible to visitors. Left, since `.htaccess` text is also the live file.
- The PNG fallbacks in `/shots/` (554 KB, 530 KB, 355 KB, 176 KB) are only fetched by a browser without WebP. No page links `lawn-lot-phone.png`, `phone-door.png` or `phone-door.webp` (the trades page and the services page use `lawn-lot-phone.webp`); they must stay in `site-src/shots/` because `traverse/prospect-desk/make-app-pics.cjs` and `traverse/videos/tools/shots.mjs` read and write them there, so they ride along in every upload (about 800 KB nobody downloads). Leave.
- `matthew/clients/peak-pickleball/social/2026-12-month-poc/tools/build-media.py` reads its photos from a session scratch folder under `/tmp` by default. It will not run again once that folder is gone unless `PEAK_SRC` is set. One-off tool; note only.
- Untracked and left alone: `matthew/clients/peak-pickleball/website-mock/{fonts,img,tests}` (2.8 MB of test screenshots), `reports/RYVL-Pickleball-briefing-for-Nneka.*`, `tools/patch-export.mjs`.
- Old review folders: Needs Matthew #4.
- Still true from 29 Nov (settled, not re-reported): `sitemap.xml` says 2026-10-31 for every page although `/privacy/` changed on 30 Nov; Surge still loads Google Fonts and ships three unused office photos; the 365 share picture is 555 KB.

## Looked at and fine

- **Live equals the repo, by MD5:** all 10 Traverse pages (as minified copies), `.htaccess`, the three demo PHP files, `/sv/`, 8 font files, 9 screenshots, icons, `og.png`; the services page, its `.htaccess` and 8 pictures; Peak's `index.php` and `2026-12-03.html`; the 365 homepage and its 4 font files; Surge's `api/submit.php`. No drift anywhere except Fixed #1.
- **Services page stays private:** noindex meta, `X-Robots-Tag` (twice: the folder's and the site's), not in `sitemap.xml`, `robots.txt`, the homepage or any nav; `/services/` is 404; its `.htaccess` is 403. The build still refuses without the noindex meta or with a staff name or Google Fonts. Its links (`/`, `/demo/`, `/privacy/`, `/terms-of-use/`, 365aeration.com, surgeftw.com, the email and phone) all resolve; the three in-page anchors exist. The Surge picture shows the site only (no client logo); the Peak desk pictures show invented companies.
- **Public pages:** each of the 7 has one h1, its own canonical, a matching `og:url`, no noindex and no Google Fonts address. `/start/`, `/start/welcome/`, `/find/` keep noindex. No data source is named anywhere new.
- **Demo booking (cancel page, 29 Nov):** opening the link cancels nothing; only the button (a POST with the booking's 128-bit key, compared with `hash_equals`) cancels; wrong key 404. Test 15 of 15.
- **Peak Terms page:** answers only on links.peakpickleball.us (404 on traverseplatforms.com by folder or by file); the version asked for must be one of the dated files on disk (a made-up date is 404); the text sits outside the web root, owner-only; noindex header and meta; short link works with or without capitals or a trailing slash.
- **`make-icons.cjs`:** reads the mark from the built homepage, refuses if it is not the navy and orange mark; ICO header is well formed.
- **Surge form cap and 365 fonts** (last review's work): unchanged since, live copies match.
- **Peak client tools** (`peak-weekly.mjs`, `peak-talking-points.mjs`, `impact.mjs`, `nightly-pull.sh`, the two Python tools): syntax clean; the lead count no longer adds Meta's two lead figures together; the nightly lock waits 30 s; reports hold counts and dates only, no names. No key, code or token in any file changed since 29 Nov.
- **Known and accepted (X-16, closed 21 Nov):** plain files typed by full path still answer on links.peakpickleball.us (for example `/index.html`). Unchanged; the private services page is now out of that gap (Fixed #2).

## Not finished

- No headless-browser render at phone, tablet and computer this time (nothing visible changed, and every live page is byte for byte what was rendered on 29 and 30 Nov, apart from the privacy page's new paragraphs).
- The Peak weekly report was not run (its timer commits its own output); its code was read and syntax-checked only.
