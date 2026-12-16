# Peak Pickleball: clickable website mock (draft, 23 Nov 2026)

Matthew Sharpe's own work for Peak. A clickable mock to show Tyler and Cammie before the platform decision on Mon 30 Nov 2026. It follows [website-plan-2026-11-23.md](../website-plan-2026-11-23.md) §3 (site map), §4 (conversion path) and §5 (must-haves). **Nothing on peakpickleball.us, WordPress, CourtReserve or Peak's shared Drive was changed.** Every page carries the banner "Draft mock for Peak, not the live site".

## Where it is

- **Private URL:** https://traverseplatforms.com/peak-site-mock-3384b5/ (sign-in code only in `~/.ssh/peak-mock-code.txt`, never in git or chat logs).
- **Server:** `public_html/peak-site-mock-3384b5/` holds only `index.php` (the gate, = `server/gate.php`) and `.htaccess` (= `server/htaccess.txt`). The pages, CSS, images and fonts sit outside public_html in `~/www/traverseplatforms.com/peak-site-mock-private/site/` (0700/0600), with `config.php` (the code's sha256 only) and `data/` (sessions, attempts). Same pattern as `/stats-54b859/`.
- **No indexing:** `<meta name="robots" content="noindex, nofollow, noarchive">` on every page; `X-Robots-Tag: noindex, nofollow, noarchive` from both the gate and `.htaccess`; `robots.txt` has `Disallow: /peak-site-mock-` (the prefix only, so robots.txt doesn't publish the full address). Not linked from anywhere. Backup of the old robots.txt: `~/upload-backups/robots.before-peak-mock-20261123.txt`.
- **Not signed in**, every path (pages and images) returns the sign-in form; 10 wrong codes per IP per 15 minutes.

**To update:** edit the files here, then upload `site` again (tar over `sg.sh trav`, as on 23 Nov) and re-check. To take it down: delete both folders on the server and the robots line.

## Pages

`index.html` (Home), `free-class.html` (the main conversion page), `memberships.html`, `play.html` (play schedule, leagues and tournaments, lessons and learning), `events.html` (upcoming events, private events, venue and expo rental, fundraisers, enquiry form), `sponsors.html` (Partner with Peak), `beyond.html` (Beyond the Court: Peak Golf, Peak Fitness, The Ernie, Senior Club, pro shop, amenities; added 26 Nov), and `coming-soon.html?p=<name>` for every other site-map item (PPU, FAQ, Give 'Em Heaven, Visit & Contact, Tournaments, privacy, terms, accessibility, About, Work with us, Volunteer).

**Added 26 Nov 2026** (Matthew: "Add all 5 if they can provide purpose and use for us"): real dated events on `events.html` and a "Coming up" block on Home; a "Compare all plans" table on `memberships.html` (a real `<table>` with a caption and `scope` headers; scrolls sideways on phones with the plan-name column pinned); a "Community & partners" strip on Home (Give 'Em Heaven / $100,000 Club and Hotel Polaris as text cards, then "Your business here? Partner with Peak"); a "Book [type]" button for every play type on `play.html` plus a one-tap row of all nine; and `beyond.html`, linked from the Beyond the Court menu on every page. Employment and Volunteer stay footer links only. Event Register buttons carry `data-event="event_register_click"` (plan §3, Tournaments). The stylesheet link carries `?v=20261126` because the gate caches CSS for an hour.

**Added 11 Dec 2026** (Matthew: "lets update it with the new ideas, dont be an exact copy obviously make it with peak branding images colors themes etc. But take what they do and lets make it better"). Ideas from [../competitor-springs-pickleball-review-2026-12-11.md](../competitor-springs-pickleball-review-2026-12-11.md), built in Peak's own colours, fonts and library photos; none of the competitor's wording, images, colours or fonts.
- **SEO on every page:** "[Topic] in Colorado Springs | Peak Pickleball" titles; one meta description each, leading with a fact already on the page; canonical + og:/twitter tags pointing at future `https://www.peakpickleball.us/...` paths (`/`, `/free-class/`, `/memberships/`, `/play/`, `/leagues/`, `/coaches/`, `/events/`, `/partner-with-peak/`, `/beyond-the-court/`, `/faq/`; coming-soon has no canonical); `SportsActivityLocation` JSON-LD (name, address, phone, email, hours, Instagram/Facebook, all from the footer) on every page; `SportsEvent` JSON-LD for the Christmas Cup and Golden Ring on `events.html`; `FAQPage` JSON-LD on `faq.html` (answers still holding a [bracket] are left out of the schema). **The noindex robots meta, the X-Robots-Tag headers, the gate and the robots.txt rule are unchanged: the mock stays private and unindexed.** Drop the noindex only at launch; og:image URLs assume `/img/` at launch.
- **Utility bar** above the header on every page: phone, today's hours with Open now / Closed now (Colorado time, from the footer's hours, in `js/site.js`; no JS = "Open 7 days a week"), Instagram, Facebook, and the app-badge placeholder. On phones it shows only today's hours (Call is in the phone bar).
- **Menu:** Play gets Leagues & tournaments and Lessons & coaches; Memberships gets Find your best plan and Membership questions; "Visit" becomes a menu with FAQ and Hours & getting here. Footer "Peak" column adds Leagues & tournaments, Lessons & coaches, FAQ.
- **Home:** hero stats card (24 indoor courts / 2 levels / 4.9 stars from 587 Google reviews / open 7 days); "Coming up at Peak" moved directly under the hero as photo event cards; "Find your game" is now 8 photo tiles (Open Play, DUPR, Leagues & tournaments, Lessons & coaches, Women's, Senior Club, Veterans, Junior) linking to `play.html#open-play` etc., `leagues.html`, `coaches.html`, `beyond.html#senior-club`.
- **Dated events hide themselves** the day after they end (`data-ends` in `js/site.js`; a "no dated events" note shows if all have passed), on Home, Events and Leagues. Better than the competitor's static cards; the real site still pulls them from CourtReserve.
- **Memberships:** "Find your best plan" (`#calculator`, `js/plan-finder.js`): hours a week, all-off-peak, military/senior, 14-22, and under-18s with their hours. Monthly cost per plan from the cards' prices (month = 52/12 weeks), cheapest highlighted, Join button follows the winner. Flex only counts when all play is off-peak (its fee outside those hours isn't listed); Family Plan children at $7 (the site says $7 and $6); children on plans without the Family Plan at the Drop-In rate; 5% applied to dues only. Peak Unlimited's badge is now a navy "Most popular" badge, with a Tyler bracket. Compare table and rules kept.
- **Sponsors:** "The Peak audience" band (24 courts and 4.9 stars real; check-ins, members, Instagram followers and tournament turnout are brackets); "More ways to partner" (tournament and event sponsor, event table, category exclusivity add-on, every price "[price: Brandon]"); 4-step "How it works" (Talk to us, Pick your level, We make your sign + QR, Your sign goes up); form adds those options and an exclusivity tick. Levels, sponsor list and form kept.
- **New pages:** `leagues.html` (leagues & ladders, PPL with the Combine, upcoming tournaments; `play.html#leagues` is now a short teaser linking to it), `coaches.html` (learning path, coach-card layout with placeholders only, Book a Pro, Peak Fitness, Become a Professor), `faq.html` (29 questions in 5 groups, every answer from facts already in this mock; 7 held for Peak). `coming-soon.html` lists them.
- **Better than theirs where cheap:** on-page topic buttons are compact chips on phones; placeholder text inside stats is readable; program tiles are single links with empty alt (no doubled screen-reader text); `.wrap.btn-row` centring fixed (it sat left at 1440 px); header fits at 1440 with the extra menu.
- `tests/check-pages.mjs` (new): node, no packages. Every page: noindex meta, one title, one description, canonical, og: tags, JSON-LD parses and has the business, utility bar, every internal link and #anchor resolves, every src exists; Event and FAQPage schema present, FAQ schema holds no [bracket].
- The shared head/header/footer were stamped by a one-off scratch script; edit the HTML directly from now on, the same block on every page. Stylesheet and scripts now carry `?v=20261211`.

Shared header (logo, menus, "Try a free class" and "Book now"), footer (address, hours, phone, emails, Instagram, Facebook, policy links), a working phone menu, and the fixed phone bar (Free class / Book / Call), all per plan §3. Forms are mock only: submit shows a note and sends nothing.

**Added 13 Dec 2026** (Matthew: "Alright lets build all the stuff you think looks good", then "yes add the heavier headings, navy band and button colors"), from [../colorado-sites-deep-dive-2026-12-13/report.md](../colorado-sites-deep-dive-2026-12-13/report.md) §4:
- **F2, new `book.html`:** three cards (Book a court / Join a session / Book a lesson), court fees by plan, booking and cancelling rules, CourtReserve app badges, and a [bracket] where the live court schedule would embed. Every generic "Book now" / "Book a court" (header, phone menu, fixed phone bar, Home hero, Play, Events) now opens `book.html`; the CourtReserve landing link lives on that page. Per-session "Book [type]" buttons still go straight to their CourtReserve lists.
- **F1, `free-class.html` "Pick a date":** the next 6 free Learn to Play classes, each linking to its own class in CourtReserve. Hand-kept list copied from Peak's CourtReserve event list (read-only pull, `data/pulls/store/courtreserve/eventlist/`, 13 Dec 2026), 12 dates through 3 Jan 2027; past dates hide themselves and only the next 6 show (`data-limit` in `js/site.js`). Cammie updates it until the full build pulls it from CourtReserve. "Class times" now gives the usual days and times from the same pull.
- **F5, the ladder:** "Where to go next" is a numbered 4-step ladder with a price at each step: Free intro (free), PPU 101/102 ($25 a class), Guided Open Play (free), Leagues ([price: Tyler]); memberships and the Starter bracket sit under it.
- **U6/S1, new `visit.html`** (replaces the "Visit & Contact" coming-soon): title "Indoor Pickleball at Chapel Hills Mall, North Colorado Springs"; address, the way in, parking, hours, phone, emails; a plain OpenStreetMap embed (no Google embed, lazy-loaded) with the pin from Peak's Google Business place, and link-out buttons to Google Maps and Apple Maps. Linked from the Visit menu, the footer, coming-soon and the free-class "Before your first class".
- **F7:** Home hero line adds "No membership needed: drop in from $12 an hour."
- **L1:** `img/hero-video-poster.webp` is now a frame at 9.4 s of Peak's own hero video (courts with players), 1280x720, 34 KB (was the dim doorway shot). Not in git, like every image.
- **L2:** headings use the same self-hosted Golos Text (a variable font, 400-900, no new font file) at 900 (h1), 850 (h2), 750 (h3); a smaller h1 size on phones.
- **L3:** button colours: cyan only for the free class; navy for booking (Book, Register, Join, and form Send buttons); everything else outlined (`btn-ghost`, or `btn-ghost-light` on dark backgrounds). On dark backgrounds a navy button gets a white edge. Changed on Beyond, Events, FAQ, Leagues, Home, Play, Memberships and Sponsors. The fixed phone bar already followed it (cyan Free class, navy Book, grey Call).
- **L5:** Home has one full-width navy band, now behind "Play your way: drop in or join"; the facility section (navy until now) takes the cyan tint, so there is still only one.
- Stylesheet and script now carry `?v=20261213`.

**Facts checked 13 Dec 2026** (peakpickleball.us, curl): /membership/ (Drop-In $12/h court fee, booking windows, every plan price, the 4 h court and Open Play cancel and no-refund rule, 24 h classes/clinics/lessons, PPU $10 late-cancel fee, payment at booking, QR or photo ID check-in, court moves, Family Plan $7/h); /contact/ (address, hours, phone, emails, the Jamboree Drive directions, "no entrance from inside the mall"; its map is a Google embed, not used); /peak-pickleball-university/ (the free intro, then 101 and 102, then Guided Open Play and membership; its CourtReserve list link PH9MXCRBS811811); /guided-open-play/ (free, paddles and balls provided). CourtReserve event list: class dates, times and per-class links (PublicEventUrl). Map pin: Peak's Google Business place, 38.94851, -104.79467 (the link already in the Home stats).

**Placeholders added 13 Dec:**
- Tyler: guest booking without a CourtReserve account; whether the live court schedule can be embedded (Peak's CourtReserve plan); court fee per player or per court; Family rate $7 or $6 (also on Book); lesson prices (also on Book); league price (ladder); parking (free? marked spaces? where the Platinum parking is); holiday closures for the free-class dates and hours.
- Cammie: keep the free-class dates list current (or the full build pulls it).

**Changed 14 Dec 2026** (Matthew's answers to the 46-question list; findings and the questions still open are in [QUESTIONS-2026-12-14.md](QUESTIONS-2026-12-14.md)). Resolved text is plain, with its source in an HTML comment beside it; anything still open keeps the yellow `tbc` bracket.
- **Prices settled from data** (Matthew: "nothing else should be different then whats listed in data we have"): Family Plan $7 an hour (CourtReserve plan texts and charges; the live FAQ's $6 is stale); court fees are per player, per hour (CourtReserve sales); cancel notice 15 days before the next billing date, every plan, by phone or at the desk, not in the app (Tyler, 9 Dec); "Most popular" on Unlimited kept (CourtReserve, 13 Dec: 203 on Unlimited incl. annual, 183 Play); discounts don't combine (Tyler, 9 Dec); annual wording from the live FAQ, the price left as a question. New true conflicts marked: Drop-In booking window 3 (site) vs 5 days (CourtReserve), Student court fee $7 vs $6, Flex military/senior discount no vs yes.
- **Free class:** no late-cancel fee (Matthew); ladder's league step reads "Priced per league" (prices live on each CourtReserve league).
- **Book:** the court-schedule box is now "in the full build: open courts, live" (our read-only API returns 14 days of court availability; no embed needed).
- **Events:** list "comes from CourtReserve" (Matthew: yes); venue rates ($40 a court-hour, $60 add-ons) taken off everywhere, incl. FAQ and meta description; expo path is "Book a tour" (the desk's general link with `t=expo`, so expo-hours times go to Nneka) plus the enquiry form.
- **Sponsors:** the three package cards and the "More ways" prices are gone (Matthew: packages and deals are done after a tour, by phone or in person); new "Start with a walk through Peak" section with the desk's `t=sponsor` tour link; steps reworded; form asks the best way to reach you instead of a level. Audience band: 6,139 check-ins (Nov 2026) and 720 members on paid plans (13 Dec), from CourtReserve.
- **Visit:** parking is free; founding-member spaces noted, with a question for Tyler.
- **Coaches/Play:** Stephen Moore and Coach K from the live Book a Pro page; Book a Pro now opens Peak's real CourtReserve lesson booking; the Professor bracket is gone (Matthew: don't worry about it).
- **Leagues:** PPL Pre-Season Player Social (Thu 17 Dec, 5-7 pm, CourtReserve) and the commissioner route from the live page; standings feed is Matthew's later item.
- **FAQ:** aligned to the live FAQ (walk-in play, lockers and showers, pets, paying a year up front added); FAQPage schema rebuilt from the answers with no bracket (25). Matthew signs off on every answer before launch.
- Every page's banner now reads "Prices and rules from peakpickleball.us, Peak's CourtReserve and Tyler's answers (checked 14 Dec 2026)".

## Review mode (15 Dec 2026)

Matthew: "make a website editor in a sense that I can give cammie my mock website and she can make edits on the pages them self whether its highlighting things and making notations or crossing out stuff that doesnt belong, requesting changes and color palletts whatever pretty much the works ... Keep it hidden for now but build it out". **Hidden: nothing was sent to Cammie or anyone, and nothing links to it.**

**What it does.** A tool layer on top of the real mock pages (the page files are not changed; the gate adds the tools on the way out). A floating toolbar (bottom of the screen; on phones a full-width bar you can scroll sideways) with:
- **Highlight** (yellow, green, pink, blue), **Cross out** (= remove this) and **New wording** (old text struck, new text beside it in green): select text, then tap the tool (or tap the tool, then select). Each takes an optional note.
- **Pin a note**: tap anywhere; a numbered pin sticks to that part of the page.
- **Pick a part**: tap a section, image or button (a "Pick the bigger part" button widens it), then Remove this / Change this image / Move this / Something else, with details.
- **Colours**: the site's 8 colours (its CSS custom properties: `--cyan`, `--navy`, `--black`, the greys, `--tint`, `--white`) with colour pickers, hex and names; "Preview on the site" swaps them live on every page element; add extra colours; save it as a palette suggestion (the export lists before and after). "Colour one part": pick a button or section, try background / text / edge colours live, save it ("make this button this colour"). Saved palettes have a Preview button.
- **Page note** (about the whole page), **Marks** (the side panel), **Page done** (per person; then "Next page"), **Next page**, **Smaller**, and for Matthew **Hide review**.
- **The panel**: This page / All pages / Pages / Colours. Each mark shows its number, kind, the text, note, who and when, and its status (Open / Done / Won't do), with Show on page (scrolls to it and flashes it), Reply (a thread both of them write in), Edit and Delete (your own marks only), and the status (Matthew: any mark; Cammie: her own). Filter by status and by person. Clicking a mark on the page opens it in the panel. Pages lists every page with its open marks and who has finished it. New replies show up within 30 seconds (not while a form is open).
- **Marks survive small edits**: text marks are found again by the quoted words (whitespace ignored) plus 32 characters either side and a CSS path; pins and requests by a CSS path checked against the element's text. A mark that can't be found stays in the panel with "Couldn't find this text on the page any more."

**Who is who** (always from the sign-in, never the browser): Matthew = the mock code or his own sign-in (owner: sees everything, resolves anything, exports, can hide review). Cammie = her own review code (reviewer: review mode always on, can't hide it, edits/deletes only her own marks). Anyone else who holds the mock code also counts as Matthew; they see nothing new unless they add `?review=1`.

**How Matthew turns it on**: add `?review=1` to any mock page address (e.g. `/peak-site-mock-3384b5/?review=1`); it stays on in that browser (cookie `pm_rv`, path of the mock only). **Hide review** in the toolbar (or `?review=0`) gives the clean page back, with a small "Review" button bottom left to turn it on again. A browser that has never used `?review=1` sees the plain mock, exactly as before.

**Giving Cammie access later** (not done; Matthew decides when): her code is in `~/.ssh/peak-mock-review-codes.txt` on the VM (0600, never in git or chat; read it there). She opens https://traverseplatforms.com/peak-site-mock-3384b5/ and types that code in the same "Private preview" box; she lands in review mode. To give someone else a review code: add a person to `$PEOPLE` in `server/gate.php`, put `sha256('pmr|' . code)` under `review` in the server's `config.php`, keep the code in the same codes file. To take her access away: delete her line under `review` in `config.php` (no new sign-ins with her code) and remove her entries from `data/sessions.json` (the ones with `"w":"cammie"`; sessions otherwise last 30 days).

**Export (Matthew only)**: the panel's Export button, or `/peak-site-mock-3384b5/?review-export=md`: a Markdown file of every mark grouped by page in site order (a done table first, then each mark with its text, request, colours before/after, note and replies), for Claude to work through.

**Where things are**
- Repo: `server/gate.php` (sign-in per person, the `?review` switch, adds the tags), `server/review-api.php` (the marks API and export), `review/review.js` (the tools: vanilla JS, no build, nothing from outside; its UI sits in a shadow root so the site's CSS can't touch it), `review/review.css` (only the marks drawn in the page).
- Server: `public_html/peak-site-mock-3384b5/index.php` = `server/gate.php`; `peak-site-mock-private/review-api.php` (0600) = `server/review-api.php`; `peak-site-mock-private/site/review/` (0700, files 0600) = `review/`; `config.php` now also holds `review => ['cammie' => sha256]`.
- Data: `peak-site-mock-private/data/review.json` (0600, written whole under `data/review.lock`, made on the first mark). Not in git. It started empty on 15 Dec after the tests.
- API: `GET ?review-api=1` (everything; `&since=<rev>` returns `{same:true}` when nothing changed); `POST ?review-api=1` JSON `{op: create | update | delete | status | reply | unreply | done}`. POSTs need JSON, the page's `X-Review-Token` (an HMAC tied to that sign-in) and a same-origin Origin / Sec-Fetch-Site; 64 KB a request, 4,000 marks, 200 replies a mark, notes 4,000 characters. All text is stored as plain text and shown with `textContent`.

**Turning it off**: for one browser, Hide review. Completely: put back the previous gate (`~/upload-backups/peak-site-mock.before-review-1215.tar.gz` holds the old `index.php`, `.htaccess`, `config.php` and the site's text files) or delete `peak-site-mock-private/review-api.php` and `site/review/` (the API then fails and no tools load; pages still serve).

**Checks (15 Dec 2026)**
- `node tests/check-pages.mjs`: all 13 pages pass (pages unchanged).
- `node tests/review-api-test.mjs` (new; php's test server on the real gate and API, a throwaway private folder and made-up codes, a stand-in for Matthew's own sign-in): **67/67** (sign-in per person, clean by default, `?review=1`/`0`, injected tags and Content-Length, noindex kept, byte ranges, Cammie can't turn it off, create/edit/reply/status/delete/done, authorship from the session, every permission rule, CSRF: no token / another session's token / foreign Origin / cross-site / form post, size limits, bad input, export Matthew-only and in page order, own sign-in = Matthew, `review.json` 0600, sign-out ends the session).
- `PUPPETEER_CORE=<puppeteer-core folder> node tests/review-browser-test.mjs` (new; headless Chrome 158 at 1440 and 390): **56/56**: highlight, cross out (both orders: select first or tool first), new wording, pin (didn't follow the link underneath), pick a part with "bigger part", page note, palette preview swaps `--cyan` and turns back off, palette saved with before/after, colour one part previews live and stops after saving, Matthew sees the clean page, turns review on, replies and resolves, Hide review leaves the Review button; Cammie sees the faded resolved mark, opens a mark by clicking it, reads the reply and answers; whitespace differences still anchor; a lost quote shows "Couldn't find"; Page done then Next page goes to Free class; Pages tab shows it done; no sideways overflow; no console errors. Screenshots `tests/2026-12-15-review-*.png` (not committed), looked at.
- Deploy: live files matched the repo first (md5 of the gate, `.htaccess` and all 16 HTML/CSS/JS); backup `~/upload-backups/peak-site-mock.before-review-1215.tar.gz` (0600, 24 entries, no images/fonts/video); uploaded the gate, `review-api.php` and `site/review/`; md5 of all 4 on the server match. Over HTTPS with the real codes (read from the files, never printed): signed out = the sign-in form for pages, `review.js`, the API (401) and the export (401); Matthew: all 13 pages clean and byte-identical to the repo, CSS/JS/review files match by md5, unknown path 404, `?review=1` on, `?review=0` the pill; Cammie: always on; create, reply, resolve, Matthew can't delete hers, export (Matthew 200, Cammie 403), no token 403; headless Chrome as Cammie at 1440 and 390 on the live site: the tools load, the mark draws, no console errors. Then the test mark was deleted, both test sessions signed out (`sessions.json` back to its 5 older sessions), and `review.json` removed so the store starts empty.
- Seen while checking, not changed: SiteGround's edge turns the gate's `Cache-Control: no-store` into `private, no-cache` on HTML, and `X-Robots-Tag` arrives twice (gate + `.htaccess`). Both were already so before today.

## Peak's new tagline (14 Dec 2026, later)

Matthew: "the new tagline for peak is Learn. Play. CONNECT. Belong. Can you make this headline apply across everything". The line is set in type, exactly so (CONNECT in capitals, in cyan; never all capitals, which is why Peak's own Slogan logo file, all capitals, is not used): under the logo in the Home hero (`.hero-tagline`) and under the logo in every page's footer (`.foot-tagline`), Golos Text 600, quiet pale grey. CSS at the end of `css/site.css`, version `?v=20261214` on every page.

- `node tests/check-pages.mjs`: all 13 pages pass. Headless Chrome at 1440 and 390, Home hero and the Visit footer, looked at by eye: `tests/2026-12-14-tagline-*.jpg`.
- Deploy: the live files matched commit 1bed5642 first; backup `~/upload-backups/peak-site-mock-site.before-tagline-1214.tar.gz` (0600, images/fonts/video left out); 13 HTML pages and `css/site.css` uploaded (modes kept: pages 0600, CSS 0644); md5 of all 14 on the server matches local. Signed out: the sign-in form; signed in: all 14 match by md5 over HTTPS, unknown path 404.

## Tyler's answers (14 Dec 2026, evening)

Tyler Somogye (GM) answered the question list inline ("Re: Questions for the new Peak website", received 2026-12-15T00:21Z); Matthew: "yes do all three". Attachments in [../source-2026-12-14-tyler/](../source-2026-12-14-tyler/) (the Wellhub PDF stays out of git: it holds a portal login). Every answer is marked in [QUESTIONS-2026-12-14.md](QUESTIONS-2026-12-14.md) with what changed; still-open items are in its part (c).

- **Every page:** hours Mon-Sat 7am-9pm, Sunday 7am-8pm (footer, JSON-LD, utility bar: `data-weekday` / `data-sunday`); holiday line (24 Dec until 1pm, 25 Dec closed, 1 Jan regular, 31 Dec bracket); JSON-LD `specialOpeningHoursSpecification` for 24 and 25 Dec; `js/site.js` shows holiday hours in the utility bar. "Parties and group events" goes to info@ (groupevents@ isn't monitored).
- **Memberships:** Monthly / Annual toggle (Tyler's ask, after springspickleball.com; our own build in the plan filter's style: `role="group"` with `aria-pressed` buttons and a polite live note; hidden without JS, so monthly prices show and the annual prices stay in the compare table and the "Paying for a year up front" note). Annual = the 2026 membership guide: Unlimited $1,812.60, Platinum $2,268.60, other plans "Billed monthly only". Drop-In 5 days; Student $7, ages 18-24 with verification (guide); Flex no discount, $12/h outside its hours (plan finder now prices it); 5% dues only; founding-member parking for Annual Platinum; Starter mentioned after the free class, not as a card; Wellhub note.
- **Book:** 5 days, guest booking link, no account approval, lesson price line, Book a pro straight to CourtReserve. **Coaches:** lesson price table (Klaus Schwarz and Stephen Moore, same pricing), blank fourth card removed, brackets now name Cammie and Ernie. **Play:** Courtside Social card with court assignments and its CourtReserve event; lesson prices; "Meet the coaches" was an invisible white button on white, now `btn-ghost`.
- **FAQ:** answers updated, Wellhub question added, FAQPage schema rebuilt (33 questions, the bracketed holiday one left out). **Events:** "tell us what you're planning", programs director, no packages or prices; Member Hold "set up to fit"; form inbox info@. **Visit:** parking, hours, holidays. **Free class:** no approval, minimum age and waiver, Starter after class, holiday note. **Beyond:** The Ernie $50 a month, demo paddles $30 a month, golf instructors' CourtReserve link (no personal contacts), no golf leagues, Joey's Pizza off. **Sponsors:** 20 names removed, 8 left. **Leagues:** brackets name Yen, Cammie, Nneka; Hotel Polaris link. **Home:** new Hotel Polaris link; logo strip names the current title sponsors.
- Version stamp `?v=20261214b` on CSS and both scripts.
- Checks: `node tests/check-pages.mjs` all 13 pass. Headless Chrome (CDP, reduced motion) at 1440 and 390 on Memberships (monthly and annual), Sponsors, Book, Visit, Coaches, Play, Events: no console errors, no sideways overflow, toggle switches and announces; looked at by eye. Saved as `tests/2026-12-14-tyler-*.jpg`.
- Deploy: live files matched commit 1f76c2f7's versions first; backup `~/upload-backups/peak-site-mock-site.before-tyler-1214.tar.gz` (0600, images/fonts/video left out); 13 pages, `css/site.css`, `js/site.js`, `js/plan-finder.js` uploaded, modes kept; md5 of all 16 on the server and over HTTPS (signed in) match local; signed out shows the sign-in form; unknown path 404.

## $100,000 Club (14 Dec 2026)

Scott's answer (14 Dec), via Matthew: "what if we could find 100 individuals or businesses that would give $1000 once a year. They would be a part of the give them heaven $100,000 club. So join the $100,000 dollar club." The Give 'Em Heaven card on Home now says "Join the $100,000 Club. 100 people or businesses, each giving $1,000 once a year to Give 'Em Heaven." How to join is not known, so a bracket asks Scott for it (no join method, payment detail or deadline written). Marked answered in QUESTIONS-2026-12-14.md. check-pages 13/13; the card looked at in Chrome at 1440 and 390 (`tests/2026-12-14-club-*.png`). Deployed with the same checks as the tagline (index.html md5 matched).

## Checks run (14 Dec 2026)

- `node tests/check-pages.mjs`: all 13 pages pass. Headless Chrome at 1440 and 390 on Sponsors, Events, Memberships, FAQ, Leagues, Coaches, Book, Visit and Free class: no sideways overflow, no console errors.
- Deploy: the live files matched the previous commit (4e360f2d) first; backup `~/upload-backups/peak-site-mock-site.before-q1214.tar.gz` (0600, images/fonts/video left out); 13 HTML pages and `js/plan-finder.js` uploaded, md5 of all 14 on the server matches local. Signed out: pages return the sign-in form with the noindex header; signed in: every page 200 with matching md5, unknown path 404. Gate, `.htaccess`, CSS and images not touched.

## Checks run (13 Dec 2026)

- `node tests/check-pages.mjs`: all 13 pages pass.
- Headless Chrome (puppeteer-core, local `python3 -m http.server`, reduced motion so the poster shows), Home, Book, Visit, Free class, Events, Sponsors and Play at 1440 and 390: no console messages, no failed requests, no sideways overflow. Looked at by eye. Saved as `tests/2026-12-13-<page>-desktop.jpg` (half size) and `-phone.jpg`, plus `tests/2026-12-13-index-BEFORE-*.jpg` and `-first.jpg` first screens for Home.
- Deploy: live `site/` backed up first to `~/upload-backups/peak-site-mock-site.before-site-dd-1213.tar.gz` (0600; the live files matched git HEAD before upload); 13 HTML pages, `css/site.css`, `js/site.js` and `img/hero-video-poster.webp` uploaded; md5 of all 16 on the server matches local. Signed out: `/`, `book.html`, `visit.html` and the poster return the sign-in form with the noindex header; signed in: every page 200 with the noindex meta, CSS/JS/poster 200 with matching md5, unknown path 404; robots.txt prefix rule still there. Gate and `.htaccess` not touched.

## Built for WordPress (Option B)

Plain HTML, one CSS file and 50 lines of JS: no framework, no build step. The header and footer are the same block on every page (becomes `header.php`/`footer.php` or block-theme template parts). Colours are CSS custom properties (map to `theme.json`). Buttons carry `data-event` names from plan §4 (`free_class_click`, `book_click`, `join_click`, `call_click`, `email_click`) ready for GA4 tagging. Forms name their inbox in `data-inbox` (Ninja Forms in the build). The pages were stamped once from a scratch script; edit the HTML directly from now on.

## Brand and assets (copied read-only from Cammie's "Peak Brand & Marketing Library")

Only `rclone lsf` / `copy` FROM the library with `--drive-shared-with-me`; nothing was written there.

| Used here | From library folder |
|---|---|
| `logo-fit-black.png`, `logo-fit-white.png`, `logo-slogan-white.png`, `favicon.png` (from the Swish) | Peak Branding / Peak Pickleball Brand Kit (Logo Fit Black/White, Peak Slogan White, Peak Swish Isolated Black). Resized only, transparent edges trimmed; not recoloured or altered |
| Colours #23C5E2, #1F3D67, #231F20, #5D6670, #BAC1C7, #F3F5F7, #FFFFFF | Peak_Pickleball_Branding_Package.xlsx, Color Palette tab |
| `hero-courts`, `class-group`, `junior-play`, `courts-in-play` | Play Types Content / Youth Clinic (IMG_8077, 8152, 8101, 8096) |
| `womens-play`, `members-smiles` | Play Types Content / Women's Play (IMG_4741, 4744) |
| `open-play-action`, `dupr-serve`, `players-laughing`, `sponsor-wall` | Tournaments / 5th Annual Veteran's Tournament / Day 2 Gender Doubles Content (_MG_0931, 0044, 0716, 0615) |
| `tournament-podium`, `adaptive-play` | Tournaments / Pike Peak or Bust Tournament (IMG_5724, 5779) |
| `neon-nights` | Events / Neon Nights / Neon Nights (IMG_4560) |
| `fitness-gym` (26 Nov) | Peak Fitness / Peak fitness Branding (IMG_4834: the private gym, no people), cropped to 4:3, 1200 px, 62 KB |
| `lounge-social`, `senior-group` | Holidays / Labor Day BBQ Bash (IMG_4396, 4403) |
| "No experience needed / No equipment needed / Bring your friends / Bring your family / All ages welcome" | Peak Branding / Intro to Pickleball / "Your First Class Is Free at Peak Pickleball.png" (the flyer's text only; its photo was not used) |

Photos are WebP, 900-1600 px wide, 37-191 KB each. Fonts: the brand sheet has no typography yet, so the mock uses the live site's own fonts (Golos Text headings, Inter body, from its Avada CSS), self-hosted woff2 from Google Fonts (OFL). Cammie decides.

Not used: "Random Peak Content" (an Air Force Academy event, not Peak's building); the Intro flyer photos and "ChatGPT Image" files (AI-made; plan §5 says real photos only).

**Photo permission (plan question 3):** these are Peak's own photos, but the people in them (including children in the Youth Clinic shots) haven't been confirmed as cleared for the website. Cammie to confirm before anything goes public; the class photo on the free-class page should be swapped for a real Learn to Play class.

## Fact-check log

**From peakpickleball.us, fetched 23 Nov 2026 (curl):**

| Fact | Page |
|---|---|
| 1730 Briargate Blvd, Colorado Springs, CO 80920; (719) 377-4725; open 7 days; Mon-Fri 7:00am-9:00pm, Sat-Sun 7:00am-8:00pm; info@, groupevents@, lessons@ addresses; Chapel Hills Mall between Dillard's and American Freight, enter from the parking lot off Jamboree Drive, no entrance from inside the mall | /contact/ |
| 24 courts; 4 championship 34'x64' with spectator seating; 19 recreational 32'x62'; 1 private court; 2 dink practice courts with full-width nets; two-level, air-conditioned; oversized concrete courts; spectator areas; noise-dampening; ADA accessible; guest Wi-Fi; event room for parties; ping pong; cornhole | /about/ |
| Every plan, price and feature on Memberships (Drop-In $12/h, Play $39 + $7/h, Flex $99 with Mon-Sat 12-5pm and Sunday, Unlimited $159, Platinum $199, Student $9 for 14-22, PPU $25 a class, booking windows 3/7/10/14 days, guest passes, BOGO and free Whistle Pig drinks, parking pass, 5% military/senior, Family Plan), and the fine print (4 h court/Open Play cancel, 24 h classes/clinics/lessons, check-in by QR or photo ID, payment at booking, court moves, guest pass rules and blackouts, no holds, annual non-refundable, re-joining at current prices) | /membership/ |
| Free intro class content (rules, court positions, key terminology, scoring; equipment provided); every play type description; the 9 CourtReserve list links | /play-pickleball/ |
| Guided Open Play: bridge from PPU to Open Play, light coaching, free, paddles and balls provided; its CR link | /guided-open-play/ |
| PPL: elite coed league, combine, drafted teams, Monday or Tuesday nights, standings, stats, playoffs; its CR links | /peak-premier-league/ |
| Loaner paddles; balls by sponsor Selkirk; ball machine $10/h with pickup tubes; reservations needed; account first; call the front desk for help | /faqs/ |
| Whistle Pig Brewing on site; free daily coffee "courtesy of Peak Pickleball" (Ziggi's not mentioned anywhere in the mock); The Kitchen seats up to 20 with tables, marker board, TV | /amenities/ |
| Multi-court rental $40 per court per hour, max 24 courts, add-ons $60/h (Kitchen, Golf Sim, Cornhole/Ping pong) | /multi-court-event/ |
| Court Sponsor items (6'x3' inner-court sign, medallions, 2 paddles + group lesson for 4); Title items (premium visibility, medallions, VIP events and mentions) | /partner-with-peak/ (prices left off, per plan proposal §3) |
| Sponsor names by tier; signs carry QR codes; many sponsors are local businesses | /peak-sponsors/ |
| Instagram and Facebook links; CourtReserve memberships link | Home page |

**From peakpickleball.us, fetched 26 Nov 2026 (curl), for the five additions:**

| Fact | Page |
|---|---|
| Second Annual Christmas Cup: 12-13 Dec 2026, two-day team-based tournament, MLP-style format, competitive DUPR divisions, holiday spirit; its CR register link. Golden Ring: "Hotel Polaris Presents", 3rd annual, 15-17 Jan 2027, round robin and medal brackets, five event categories, multiple skill divisions, gold championship ring, early-bird registration open; its pickleballtournaments.com link. Friendsgiving Potluck (Wed 18 Nov 2026, 1-4pm) still listed but past, so left off | /events/ |
| Every play type's CR list link used by the "Book [type]" buttons: Open Play WA5NF6FGDO, Leagues & Ladders 3ZAOTOKFQ5, Classes & Clinics WF1ZXMT7OM, Women's CJEBGYSSYM, Junior Z274XUWMY9, Senior 3KBXMKOKI7, DUPR S7K8LHTIRD, Veterans NTT4EPACS7 (all ...11811) | /play-pickleball/ |
| Guided Open Play CR link HPD4A9BCX711811 | /guided-open-play/ |
| Compare table: no new facts; every cell is from the plan cards (already logged from /membership/ on 23 Nov). Platinum's "everything in Unlimited" carries Unlimited's no-limits, discount and Family Plan rows | /membership/ (23 Nov) |
| Community tiles: "Donate to Give'em Heaven" with the "$100,000 Club" tile image (text read from the image) and its GiveSmart donate link; "Hotel Polaris: Lowest Rates Hotel Polaris Offers Exclusive To Peak Pickleball" and its synxis booking link (promo H-PBAL, arrive 2026-03-10) | Home page |
| Hotel Polaris "just minutes from Peak Pickleball"; "Visiting for a tournament" | /amenities/ |
| Peak Golf: TrackMan indoor golf simulator upstairs by the private courts; lounge with couches and tables; food and drinks from Whistle Pig and Joey's Pizza; book in CourtReserve like a court; own clubs or Peak's; $50/hour Mon-Fri 7am-9pm and Sat-Sun 7am-8pm; CR booking link sId=20367; peakgolf.us | /peak-golf-simulator/ |
| Peak Fitness: personal training in the private gym inside Peak; Alex Sistar, ISSA-certified; strength, mobility and injury prevention, conditioning, pickleball-specific performance; 30/60-minute sessions in 5 or 10 packs, 5 x 30 min $125; partner, online and hybrid options; CR account, book 24 h ahead, package first; CR booking link sId=22065 | /peak-fitness/ |
| The Ernie: fitness for adults 55+, supportive weekly class, strength, balance, confidence on and off the court; join via the front counter (Member Group "The Ernie - Fitness Group"), then sign up in CR at no charge; monthly billing separate, by membership type; CR list QCC5SF4YP111811 | /the-ernie/ |
| Senior Club: active adults 55+; Senior Open Play, Senior Drilling Sessions, 55+ DUPR Days, Top Gun Challenge Courts; CR list 3KBXMKOKI711811 | /senior-club/ |
| Pro shop: Paddle Demo Program, 30 days to test demo paddles in the facility, demo fee refunded if you buy a paddle by the end of the trial; Player Assistance Desk; Komodo paddles and Bio Ball, Montis shoes, Dingk Sports | /visit-the-pro-shop/ |
| Whistle Pig Brewing "a Colorado Springs favorite for over a decade", now pouring at Peak; free daily coffee, self-serve, courtesy of Peak (the Ziggi's vendor link on that page is not used); The Kitchen seats up to 20, tables, chairs, marker board, TV, near the courts, cornhole and table tennis | /amenities/ |
| Employment ("collecting resumes", not hiring now) and Volunteer: footer links only, no sections | /employment/, /volunteer-at-peak/ |

Not used: the golf leagues and lesson series on /peak-golf-simulator/ (February-April dates, not current); Alex Sistar's and the golf pro's personal phone numbers and emails; the 2024 construction posts.

**From the plan (website-plan-2026-11-23.md):** the site map and menu structure; BOOK NOW link (CR public bookings); 4.9 stars from 587 Google reviews (Google Business Profile, 23 Nov); Starter $35 for Intro grads (CR sales data); partnerships@peakpickleball.us for sponsor forms; Title / Court / Logo tiers; the conflicts flagged below; the fixed phone bar; contrast rule (dark text on cyan).

**Copy written for the mock (not factual claims):** headings, intros and button labels. Lines that would have needed a source were cut: "thousands of active members" (live sponsor page; Peak's own data doesn't support it), "one of the largest privately owned indoor pickleball facilities", the expo's square footage and the April 2026 Senior Lifestyle Expo (not on Peak's site, brand files or the plan).

**Placeholders still waiting on Peak** (yellow brackets on the pages):
- Tyler: family court rate ($7 or $6); membership notice (cancel anytime / 15 / 30 days); Starter shown or not; Wellhub and app wording; annual payment wording; holiday hours; whether CR account approval is still needed for the free class; late-cancel fee on the free class; party, corporate and expo packages and prices; expo day rate, layout, load-in, nets; Member-Hold rules; lesson prices; who answers event enquiries and how fast; fundraiser terms. Tyler signs off every price.
- Cammie: headline and tagline; usual class days and times; what to wear; minimum age; the events list (Neon Nights dates etc.); Social Play description and CR link; whether Junior Play stays; sponsor logos and the current sponsor list; photo permissions.
- Brandon: final sponsor package contents, including Logo tier.
- League lead: season dates, levels, formats.
- Book a Pro booking link (the plan's "existing lesson link" wasn't on the pages fetched).
- Added 26 Nov: Tyler, whether the events list (Home and Events) can come straight from CourtReserve; Cammie, Neon Nights and other club nights; Scott, a line on what Give 'Em Heaven does and what the $100,000 Club is; Peak, a fresh Hotel Polaris booking link (the live one opens on March 2026 dates); Peak Golf, 2027 leagues and lessons; Peak, The Ernie's monthly price by membership type and the demo paddle fee; Cammie, whether Whataburger Mondays still runs; Tyler, every cell of the compare table with the prices.

**Unresolved:** the Veterans Play CR link exists on /play-pickleball/ today (the plan said it had none); used as found.

## Checks run (23 Nov 2026)

- curl: gate page 200 with X-Robots-Tag; any path without a session returns the sign-in form; a wrong code gets 401; with the code (read from the file, never printed) all 7 pages, CSS, JS, images and fonts return 200 with the right types; unknown paths 404; robots.txt shows the prefix rule.
- Headless Chrome (CDP, signed in, 390 px wide): `tests/phone-index.png`, `tests/phone-free-class.png` (full page, phone bar hidden for the capture), `*-first-screen.png` (with the phone bar), `tests/phone-menu-open.png`. Desktop checked at 1440, 1280 and 1024 px. The phone menu shows below 1100 px.
- Not yet done: Lighthouse speed run and a full WCAG pass (plan week 4).

## Checks run (26 Nov 2026)

- Headless Chrome (puppeteer-core, local `python3 -m http.server`), every page at 1440 and 390 wide: no console errors, no failed requests, no broken internal links or #anchors, no sideways page overflow, no visible button under 44 px. Screenshots of Home, Events, Memberships, Play and Beyond looked at by eye.
- Deploy: the live private `site/` was backed up first to `~/upload-backups/peak-site-mock-site.before-5adds-20261126.tar.gz` (0600), then the HTML, CSS, JS, images and fonts were uploaded (0700/0600). Signed out, `/`, `beyond.html` and an image return the sign-in form; signed in (code read from the file, never printed), all 8 pages, CSS, JS and images return 200 with the right types; an unknown path is 404.

## Checks run (11 Dec 2026)

- `node tests/check-pages.mjs`: all 11 pages pass.
- Headless Chrome (`google-chrome --headless=new`, fresh profile per shot, local `python3 -m http.server`), every changed page at 1440 and 390 wide: no console messages (method checked against a page with a deliberate error), JS ran (today's hours filled in, plan finder showed "Peak Unlimited: about $159 a month" at 4 h a week). Screenshots looked at by eye; saved as `tests/2026-12-11-<page>-desktop.jpg` (1440 shot at half size) and `-phone.jpg`. Note: `decoding="async"` left images blank in headless shots, so it isn't used.
- Deploy: the live private `site/` backed up first to `~/upload-backups/peak-site-mock-site.before-competitor-ideas-20261211.tar.gz` (0600), then the 11 HTML pages, `css/site.css`, `js/site.js` and the new `js/plan-finder.js` uploaded (0600, folders 0700); no new images. Signed out, `/`, `faq.html`, `coaches.html`, `leagues.html`, `js/plan-finder.js` and `css/site.css` return the sign-in form with `X-Robots-Tag: noindex, nofollow, noarchive`; signed in (code read from the file, never printed), all 11 pages, CSS, both scripts and an image return 200 with the right types and the noindex header, each page still carries the noindex meta; an unknown path is 404; robots.txt still has the prefix rule. The gate and `.htaccess` were not touched.

**Placeholders added 11 Dec** (on top of the list above):
- Tyler: CourtReserve app badges (does Peak use the app?); "Most popular" on Unlimited (from sales); plan finder: court fee per player or per court, 5% off dues only or court fees too, Family rate $7 or $6; monthly check-ins and active members (CourtReserve, dated); typical tournament turnout; league prices; 2027 tournament calendar and past results.
- Cammie: link to the Google profile from the hero stats card; Instagram follower count (dated).
- Brandon: prices and contents for tournament/event sponsorship, event tables (and any season rate), category exclusivity (which categories, how long); who designs and prints the sign and the lead time; how long a sponsorship runs.
- League lead: league cards (who, night, start, length, format); next Combine date and PPL season; standings only if the league software can feed them.
- Peak: coach names, photos and one line each (plus any certification they want shown); Book a Pro booking link; what the Professor role involves and whether applications are open; minimum age; what to wear.
