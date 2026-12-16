# Traverse Prospect Desk (TR-21, built 2026-10-26)

**Name (16 Dec 2026, white label):** on screen it is the **Prospect Desk** (no "Traverse" in front); icons from `shared/app-icons/make.cjs`
(the old `tools/desk-icons.cjs` is superseded).

Matthew's desk for selling Traverse: the Colorado companies by trade (roofing, roofing and solar, solar, pest, security, yards) from
the prospect list, worked like the Peak Sponsor Desk. Status from Not contacted to Customer, notes, next steps, contact details,
add a company by hand, knock a company off (No / Not now, one tap to undo), and email many companies at once.

- **Live:** https://traverseplatforms.com/prospects-47bfe6/ (also the fourth tab of the hub, `/hub-cc1f31de/`). Sign-in code for
  Matthew in `~/.ssh/traverse-prospects-code.txt` on the laptop; never printed. More codes: `php .../prospects-47bfe6/api/desk.php
  addaccount "Name" admin` on the server (prints the code once).
- **Files:** `app/` (index.html, api/desk.php, manifest, sw.js, icons from `tools/desk-icons.cjs`), `tools/build-seed.mjs` (the seed
  from a prospect CSV), `tools/push-seed.sh` (rebuild and upload the seed). Upload copy: `node shared/tools/minify-public.cjs
  traverse/prospect-desk/app traverse/prospect-desk/dist index.html sw.js`, then dist/index.html and dist/sw.js plus the rest of
  app/ to `public_html/prospects-47bfe6/`. `.public-path` holds the folder name.
- **Data:** `~/www/traverseplatforms.com/traverse-prospects-data/` (outside public_html): seed.json (company contact details: never in
  git or a public folder), events.log (everything done on the desk, append-only, replayed over the seed), queue.json, accounts,
  sessions. A new seed never drops desk history: ids are the state register's record numbers.

## Layout and Website leads (12 Dec 2026)

Remade to work like the Peak Sponsor Desk (Matthew: "look and feel like we did for the peak desk"): **Home** (the next company to
reach, the numbers, follow-ups due, coming up, in play, and **To contact** as a sortable table with All / Hot / Warm; Hot = a click on a
desk email or an A fit, Warm = a B fit), **Leads** (a tile per stage), **Companies** (the old list), **Website leads**, Email,
Settings. Company cards have Call / Email / Website up top, a follow-up date in the same tap as a logged call (admins), and Activity.
The outreach account (Claire) sees Home and Companies only; her server access is unchanged. No Inbox: replies go to Gmail.

**Website leads** (admins only) are Matthew's own website-service leads: companies Claire marks "Website needs work" on the Peak desk.
The Peak desk (`desk-websites.php`, same server) appends a line to `traverse-prospects-data/handoff/peak-website-leads.jsonl` on each
tick (put: name, site, her note, who, when, where seen, the card's phone / email / address / socials / up to 3 people) and each untick
(drop). This desk reads that file; its own work on them is `wl*` rows in events.log (stage, notes, calls with a follow-up, next step,
edits, take off). Unticked before anyone worked it: gone; after: kept, marked. They are kept apart from the prospects, so the queue
and the templates can never reach them. Nothing here sends an email.

## How to use (12 Dec 2026)

**How to use** in the top bar opens `api/desk.php?action=howto&k=all` (every sign-in); **Matthew's tabs** opens `k=admin` (admins only,
403 for outreach). The PDFs live in the data folder, `traverse-prospects-data/howto/` (0700, never public). Sources in `howto/`:
`prospect-desk-how-to.md` and `prospect-desk-admin-how-to.md`, the pictures from `howto/shots.mjs` (a throwaway desk with an invented
seed; the real seed is never read), `bash howto/build.sh` rebuilds, then upload the two PDFs to `traverse-prospects-data/howto/`.

## Email to many

One message per company, written from the trade's template (Settings; merge fields {company}, {city}, {first}, {trade}), each to one
address (never everyone in To/CC/BCC). Matthew picks companies (from the Prospects filter, ticks, or the Email page's own filters),
reads every message, and taps Queue. The hourly cron job (`traverse/app/tools/morning-email.php`, in `sixfold-tools/`) runs
`desk.php sendqueue 10` in the background: up to 10 an hour, any day and any hour (since 30 Oct, Matthew; `DESK_HOURS=1` for weekdays 8 to 5 only), about 2 minutes apart, at most the daily cap
(Settings; default 40, highest 80). Sent from m.sharpe@traverseplatforms.com through the same Gmail login as the website's demo
bookings (`traverse-site-private/site-config.php`).

- **Off until the postal address is set** (Settings): CAN-SPAM wants a physical postal address in every commercial email. A PO box or
  a registered mailbox is fine.
- Every message ends with the signature, the address and an unsubscribe link (also as List-Unsubscribe headers for one-click). The
  link works without a sign-in and marks the company never to be emailed again; "They said no more emails" on the desk does the same.
- Skipped at queue time and again at send time: no usable email, unsubscribed, an email whose domain cannot take mail (email_ok = no
  from the cloud check), knocked off, customers, already waiting.
- A Not contacted company moves to Emailed when its message goes. Stop on the Email page empties the queue.
- The starting templates are drafts: they describe the app plainly, claim nothing about anyone's results and name no data source.

## Plain or With map (2026-10-30)

Matthew: plain text "reads as a phishing scam or a don't-click-that-link type email ... I am fine with trying out a halfway". A
per-send choice on the Email page (and on Send yourself a test): **Plain text** (the default until he picks; remembered on the device)
or **With map**. With map sends multipart/alternative: the exact plain-text email as today, plus a light HTML version that still reads
as a personal note: the Traverse wordmark, the same words (lists as lists, addresses as plain links), one map of the company's own
city, and a business signature (name, title, company, phone, email, website, small logo, postal address) from Settings. No tracking
pixel, no click tracking, no shortener, no buttons. About 4.5 KB of HTML; the map is hosted, not attached (lighter, no attachment
clip, shown inline in Gmail through its image proxy), and the email reads the same with images off (alt text says what the map shows,
and the caption is repeated as text under it). Tests get "(plain)" or "(with map)" at the end of the subject.

- **The maps:** `node traverse/prospect-desk/tools/build-maps.mjs` (about 30 s) writes `app/m/<family>-<city>-<yyyymmdd>.png`
  (840 x 588, 20-60 KB, gitignored) and `app/m/maps.json` (captions and counts, tracked), from the door files in the main tree. One
  picture per city and trade family: **hail** (Roofing, Roofing and solar, Solar): this year's radar hail paths, NOAA/NSSL MRMS
  (`hail-paths.json`), and the homes whose radar square had 1 in or more on any 2026 day; **moved** (Pest, Security): homes sold in
  the 12 whole months ending two months before the county file's date (recent deeds reach the files late), `moved-<town>.json`;
  **lawn** (Yards): homes with an estimated lawn of 5,000 sq ft or more (NAIP 2023, our measurement). Basemap: grey squares where homes
  are and U.S. Census TIGER/Line roads (public domain); no tiles. Nothing picks out a house: hail on the radar's ~1 km grid, counts in
  squares of at least ~470 m with 3 or more. Cities: Colorado Springs = the four cs- files, Denver = Denver + South Denver.
- **Falls back to plain** when the company's city has no picture for its trade (no file, under 300 homes, too little county sale
  data, or no home under 1 in hail this year: Boulder, Longmont, Fort Collins, Loveland, Grand Junction, Highlands Ranch ...). The
  preview says which go plain.
- The hail count is stricter than the door card's "near the house" rule (the 3 x 3 radar squares around it): Denver 31,772 in-square
  against 66,948 near. The caption uses the stricter count so it matches the picture.
- After a rebuild, upload `app/m/` (new names carry the date, so emails already sent keep their picture; don't delete old ones).

## Tracked links (2026-11-18)

Matthew: "I want tracked links built into the plain traverse prospects emails". Every web address in an email (the words, the
signature, the address line), in every style, becomes `https://traverseplatforms.com/go/<code>`: nine letters and digits, one per
company, style and address, the same every time (an HMAC with the desk's `secret.key`). Email addresses, phone numbers and the
unsubscribe link are left alone, and so is a bare other-domain name in a company's name. The HTML version carries the same tracked
words as the plain part.

- **The codes** are written to `links.log` in the data folder when an email goes (and for a test email), never by a preview. A message
  queued before 18 Nov has its bare addresses wrapped as it goes.
- **`go/`** (source `traverse/prospect-desk/go/`, live `public_html/go/`): `.htaccess` sends `/go/<code>` to `index.php`, which hands it
  to `desk.php?action=link`. That looks the code up, logs a `click` (`id`, `u` page, `c` code, `s` style) or a `scan`, and forwards with
  a 302. Our own pages get `utm_source=email&utm_medium=prospect&utm_campaign=desk-<style>`. An unknown code goes to the homepage and
  logs nothing. A test email's link logs `testclick`, which counts for nobody.
- **Scanners:** the rule the picture links already used, plus HEAD: within 60 s of the company's last email, no browser name, a known
  scanner or script (Safelinks, Barracuda, Mimecast, Proofpoint, curl, python ...), or a HEAD request. Logged as `scan`, never as a person.
- **Numbers:** `sent` rows now carry `style` and `links`. The Email page's "Clicks by email style" card and Outbox's Traverse card split
  sent, companies who clicked, clicks and scanner hits by style. Rows from before 18 Nov have no style and are one group: their clicks
  came only from the picture emails' links (`action=go`, still answered for emails already sent).

## Site score (2026-11-29)

Matthew: "add the site score filter to the prospect desk". Display only: no status, queue or email reads it, and it is not a merge field.
`tools/site-score.mjs` (prepare, run, report) fetches each company's homepage once and scores it 0-100 (higher = more in need of a new
site); `site-score.mjs publish` writes `sitescore.json` (by company id: score, category scored/down/parked/social/skip, reason, day
checked, the site's host) and uploads it to the data folder beside seed.json (old copy kept as sitescore.before-*.json; md5 checked).
A new seed keeps it; a score is dropped once the company's website is changed on the desk.

- **Chips** on each company: 60+ red "Needs a new site · N", 40-59 amber "Dated site · N", "Site down" (may have closed; a 403 or reset
  may only be a wall against automatic checks), "Parked site", "No website" (none on the desk, or only a social or directory page). Under
  40 or not checked: no chip. The reason (and the day) is the chip's tooltip and a line on the company.
- **Filters** (Website row): Site score 60+, 40+, Site down or parked, No website; they combine with trade, town, fit, reach and stage.
  **Sort** "Best web-service leads first": No website 100, parked 95, down 90, then the score.
- Monthly refresh: export leads-raw.json from the server, `prepare`, move progress.json aside, `run`, `report`, `publish`.

## Tests

`node traverse/prospect-desk/tests/desk-test.mjs` (moved from a session scratchpad on 18 Nov; `DESK_TEST_DIR` for where the throwaway
copy goes): php -S with `DESK_DATA` (throwaway data) and `DESK_MAIL_MOCK` (messages to a file; nothing is sent), `DESK_ANYTIME=1` and
`DESK_GAP` for the queue, the page in headless Chrome. 145/145 on 2026-11-18, the tracked links included. Needs the local seed in
`desk-data-local/`. The sender alone: `php traverse/prospect-desk/tests/desk-queue-test.php` (49). Hub with the fourth tab:
`ptest/hub-test4.mjs` 14/14. Node 24's fetch trips on big replies from php -S (it closes the connection): the test talks to the API
with node:http.
