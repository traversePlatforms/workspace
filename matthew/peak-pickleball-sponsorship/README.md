# Peak Pickleball corporate sponsorships — Brandon + Matthew (2026-10-19)

**Names (16 Dec 2026, Matthew; white label):** the desk is **Waypoint** (was Peak Sponsor Desk / Sponsors & Expo; expo view "Waypoint ·
Expo"), the home screen is **Base Camp** (was the Peak home), Peak numbers is **Benchmark**, QR codes is **QR Maker**, Review replies is
**Reviews**, Member emails & texts is **Dispatch**; Posts is the **Marketing Calendar**; Contracts, Tours, Design studio keep their names.
Visible names only: addresses, folders, API actions, data keys and cookies are unchanged. Icons: the same drawings in Peak navy/cyan
(`shared/app-icons/make.cjs` writes app/icon*, home/icon*, numbers/, qr/, reviews/, tours/, design/, contracts/ and app/app-icons.js).

**The arrangement (proposed, nothing signed):** Brandon sells corporate sponsorships for Peak Pickleball (Colorado
Springs); Matthew provides the infrastructure (prospect lists, sponsor pipeline, proposal maker, tracked QR codes,
monthly sponsor reports, inventory and renewal tracking). Paid by commission. Peak offered office space.

**Kept separate from Surge.** Memberships and the nonprofit are a Surge client prospect, filed in
[surge/clients/peak-pickleball/](../../surge/clients/peak-pickleball/README.md). Surge's voice specs and RESTRICTED.md
don't govern this side. Flagged once in the doc: agree with Surge who owns which part before starting.

**The research:** Claude Doc "Peak Pickleball: sponsorships and memberships deep dive"
https://claude.ai/artifact/MSvAAG6Eay4uGbN84RtCaH (private until shared).

## Facts the plan rests on (checked 19 Oct 2026; sources in the doc)

- Peak sells a court sponsorship at $12,000 a year and a title spot at $24,000; it lists 10 title, 15 court and 3 logo
  sponsors for 24 courts, so up to 9 courts may be open (confirm with Peak).
- Agency commission norms: 15–20% on new deals, about 10% on renewals (trade commentary, not a survey).
- Nothing gets built until the commission terms are in writing (the doc lists what to agree).

## Step 1 lists (2026-10-21)

`Peak-Sponsor-Leads-2026-10.xlsx` (built by `tools/build_leads.py`): 41 sponsor leads (8 A-priority), 14 employers with 400+
staff, 5 checked outside prices, a short pitch + tour-invite draft (not sent), and a fact-check tab. Summary added to the Claude
Doc as "Sponsor leads, employers and prices (21 Oct)". Most leads: Colorado Springs Sports Corp 2026 members. Contacts are
mostly "to find"; a paid contact tool needs Matthew's go.

## J.A.R.V.I.S. on the desk (built 2026-11-21, TASKS JV-APPS)

Matthew, 21 Nov: "I need cai brandon and nneka to be able to make changes to the peak application. The goal is to have jarvis handle a
lot of the tasks that they would reach out to me about". A blue chat button on every screen, for every desk sign-in (sellers, expo
accounts, admins; Claude Check only looks). Each person sees their own chats; the admin sees everyone's. Photos (up to 4), voice notes (2
minutes), PDFs in replies, Earlier, Clear, Refresh now. The reply reaches the writer through the desk's own alerts (push per device, the
email heads-up if they turned it on); a tap opens `#jarvis/<id>`. Code: `shared/jv-chat/` (README there), `jvAction()` in api/desk.php,
`jvMount()` in index.html; the chat lives in `peak-desk-data/jarvis/`.

9 Dec 2026 (Matthew: "add jarvis to the peak homepage for everyone ... Every application should have access to jarvis"): the chat is on the home screen, the QR maker and Peak numbers too, for every sign-in. The apps role (Tyler, Cammie) is ACT mode, QR codes only (`jv.php peak tool` → `desk.php as` qrlist/qrone/qrnew/qredit/qrpause/qrresume/qrback/qrfrom/qrstyle, never remove); research and outreach are ASK mode. Desk accounts keep the working session. The mode is set in `jvAction()` from the sign-in. Prompts: `traverse/ops/jarvis-peakapps-prompt.md` + `jarvis-app-tool-prompt.md`. Peak Posts stays demo-only.

What J.A.R.V.I.S. does (traverse/ops/jarvis-peak-prompt.md): the person's desk work through `php desk.php as "<name>" <action> < body.json`
(the same code as their button, with their role; rows marked `via: J.A.R.V.I.S.`; tours booked this way never email the visitor), bug
fixes and normal changes (tested, then `bash tools/deploy-desk.sh <label>`, which checks live against git, backs up each file, uploads
and compares md5; `--check` sends nothing). `desk.php as` refuses, whoever asks: sending email, the email, booking and desk settings,
prices, packages, proposals, signed deals, P&L, Hunter, devices and alerts. Those, the blasts and Outbox, deleting, accounts and drastic
changes go to Matthew.

Upload since 21 Nov: `bash matthew/peak-pickleball-sponsorship/tools/deploy-desk.sh <label>` (page minified, api/*.php, jv-lib.php and the
server tool jv-tools/jv.php).

## The research account (built 2026-11-21, for Claire)

Role `research` (`php desk.php addaccount "Name" research`). She sees the sponsor and expo cards and may only: add or correct a website
(`site`, sponsors), a phone or a general email (`contact`, `contactedit`), add notes (Mark looked up = a note that starts "Looked up:"), and
run the free look-up of a company's own website (`scan`, never Hunter). `RESEARCH_OK` in api/desk.php is the whole list; everything else
answers 403, from the page and through `php desk.php as` (J.A.R.V.I.S.). Her data has no Inbox, tours, proposals, packages, templates, desk
emails or the words of emails received, and she never owns a company. On the page: Companies and More (Look) only, phones and emails as
text (no call, text or email links), no Remove, no Don't contact. Since 9 Dec she has the J.A.R.V.I.S. chat in ASK mode (answers; any change goes to Matthew). Her how-to: `matthew/claire/`.

## The Peak apps account and home screen B (built 2026-12-05 night, BUILD 2026-12-05.4)

Matthew, 5 Dec: "go with B and create their accounts but use cammies and tylers design for everyone. I just wanna keep it simple".
The home screen (app/home/) is mock-up B for everyone: a rounded navy top (logo, theme button, initial menu, the date, "Hi, <first name>"),
one summary card with the same three figures for every account (paying members, dues this week, Google reviews to reply to; from Peak
numbers, api/desk-qr.php homeSummary; a figure it can't have is left out, none = no card), and square tiles, one per app with one short line.
Member emails & texts and Posts show as dashed Coming soon tiles to admins and to the people given them while they are Off.

**View only in Member emails & texts and Posts (5 Dec 2026 night, BUILD 2026-12-05.5).** Matthew: "remove the coming soon, let them have
view and read only access to the post and emails" and "I just wanna keep it simple" (no extra codes). Both are on (`homeapp emails on`,
`homeapp posts on`). For a person with the app on their apps list the tile reads "View only" and a tap signs them straight in, view only:
the page asks the desk for a handoff (`homego`, POST with X-Desk; desk-qr.php homeGo) and posts it as a form to the app
(`outbox-092b0f/auto/api.php?action=handoff`, `posts-9f88b1/api/cal.php?action=handoff` (Peak's own post calendar since 9 Dec 2026)), which makes its own session: viewer on the Peak
workspace / the Peak client, 12 hours, nothing else. The handoff is signed (HMAC-SHA256) with `~/www/traverseplatforms.com/peak-handoff/handoff.key`
(made by the desk on first use, 0600 in a 0700 folder, never printed), names the person and the app, says role viewer and scope peak, lasts
60 seconds and is used once (each app keeps the used ones). An admin gets no handoff: Matthew's tiles open the apps at his own sign-ins.
(9 Dec 2026: a level per person, view, full or draft, and Claude Check uses the handoff too: see Access per person below.)
`php desk.php as` cannot make one. Each handoff is a line in peak-desk-data/home-go.log (who, which app, when; never the handoff).

Role `apps` (`php desk.php addaccount "Name" apps`, then `setapps "Name" qr,numbers,emails,posts`): the home screen and its apps, no sponsor
desk. Every desk action answers 403 (handleIn, from the page and through `php desk.php as`), the desk page sends it to home/, no desk calendar
feed. Sellers, expo, research, outreach and admins keep the desk as before. Tyler and Cammie have this role; their codes are only in
`~/.ssh/peak-desk-new-codes.txt` on the cloud machine (Matthew hands them out).

## Digital business cards in the QR maker (built 2026-12-16)

Matthew, 16 Dec: "yes build the digital business card option". For Cammie: QR codes for Peak's pros (lesson coaches) that open their card;
QRCG's ~15 staff vCards are marked "vCard, rebuild as a business card".
- In the QR maker (app/qr/): + New code, then Link or Digital business card. Fields: name, title (Pickleball Pro), photo, phone, email,
  Book a lesson link, website, Instagram and Facebook (@handle or link), DUPR or other link, a short bio; folder Pros; "Keep it paused as a
  draft". Peak's colours, white logo, org, address (1730 Briargate Blvd, Colorado Springs, CO 80920) and peakpickleball.us are added by
  themselves. The code page adds Preview the card (even paused, nothing counted), Contact file (.vcf), and Card page opens / unique /
  contacts saved. Edit, Pause, Remove, the look and the PNG/SVG downloads are the same as any code. Permissions: the QR maker's (qrOk).
- Addresses: the QR code is links.peakpickleball.us/q/<code> (qr-go.php: a scan, then a 302 to the card); the card page is
  links.peakpickleball.us/c/<code> (api/card.php, no script, no cookie, noindex; the root .htaccess /c/ rules); Save contact is
  /c/<code>/vcf (vCard 3.0, CRLF, folded, photo as a 240 px JPEG, Peak's org, address and site, links labelled); the photo is
  /c/<code>/p-<16 hex>.jpg, a new name at every upload (the old address stops; files are never overwritten).
- Photos are decoded and drawn again by GD (desk-design.php dsGd), so no EXIF/GPS survives; kept in peak-qr-data/card/ (0700).
- Counts: card_day in qr.sqlite (opens, unique opens by the daily-salted hash, saves), never an IP; bots and HEAD not counted.
- API (desk.php): qrcard, qrcardimg (photo, logo, icon, vcf for the maker), qrcardprev (GET); qrcardnew, qrcardedit (POST). J.A.R.V.I.S.
  (php desk.php as) may run qrcard, qrcardnew, qrcardedit as the person; the chat's own QR tool list (shared/jv-chat/jv-look.php) is unchanged.
- Tests: tests/qr-card-test.mjs (API, the page, the .vcf, counts, permissions, screens at 390 and 1440 px).

## My commissions (built 2026-12-17)

Matthew, 17 Dec: "Add this statement of peak commission artifact to my peak homepage so that I can view it from there and make sure it gets
updated as things go in." A **My commissions** tile on Matthew's own Peak home (rose, its line: this month's owed total) opens
`commissions/` (page) → `api/desk.php?action=comm|commset` → `api/desk-commissions.php`.

- **The rules (Schedule C, Surge pays):** on money Peak collects from a sponsor, after refunds, never contract value. 2% on every payment; a
  sponsor that was Matthew's or Claire's lead: 10% of the first payment, then 5% of each later one, instead of the 2%. 2% and 5% are paid on
  the last paycheck of the month the money came in; 10% on the paycheck after it came in (the next Friday).
- **Whose lead:** his choice on the page wins (`deals/commissions.json` lead, per sponsor card). Otherwise the desk's history: Claire added
  the contact his email reached → Claire; the card became his through the reply/booking rule (a `Peak email` touch with mail.his, or a tour
  booked from his email) → Matthew; else Other. The five deals landed by 17 Dec (Zenith, Active Nutrition, Castle Rock, Traveling Tom's,
  Lux & Lav) are Other by his decision (`CM_SEED_OTHER`) until he changes one.
- **New sponsors only** (Matthew 17 Dec: "the 2% only include new sponsors obtained since start of employment"): a desk sponsor whose
  QuickBooks customer paid Peak before 14 Aug 2026 (`CM_START`, his start date) is left out entirely and named on the page as not counted.
- **The money:** Peak's QuickBooks Online, read only (Payments, Sales receipts, Refund receipts since 1 Nov 2026), matched to the desk's
  sponsors (deals not removed, signed or with money in; `matt house`, `Brandon test`, `matt test`, `brqnd 2wr` left out) by the customer the
  desk used, else a unique name match. A sponsor QuickBooks has nothing for uses the desk's own payment records, never both. A Payment left
  unapplied beside a same-size payment from the same customer within 14 days is counted once and flagged (Traveling Tom's 1 Dec, Payment 10462).
  Peak's other QuickBooks customers (sponsors from before the desk) are not counted.
- **Fresh:** QuickBooks is read on page open when the copy is over 10 minutes old, on Refresh (at most every 30 s), and by the hourly
  `php desk.php rescan`; the home tile only reads the copy (`deals/commissions-cache.json`). `php desk.php commissions [--fresh]` prints it.
- **Received:** a tick per month (what Surge has actually paid him), kept in `deals/commissions.json`.
- **Who:** Matthew's own sign-in only. Every other account (admins, sellers, apps, Claude Check), See someone's home in either direction
  (X-View-As) and J.A.R.V.I.S. (`php desk.php as`, refused) get 403 and no tile; the page holds no figures.
- Link on the page: the signing-time statement, https://claude.ai/artifact/EkkBAo1b6b1DjRdDAhZPi9 ("Statement for the Surge agreement").

## My agreements: Matthew's services agreement with Peak (built 2026-12-17)

Matthew, 17 Dec: "build it so that it can be easily signed by scott and returned to me to be signed similiarlly to how we handle the
contracts for sponsors", and "allow him to have an esign option as well instead of just signing with finger". His own contract and pay, so
NOT a desk contract (never in contracts.json, Contracts, anyone else's home, Waypoint, Claude Check, See someone's home or J.A.R.V.I.S.).

- **The words:** `contracts/matthew-peak-services/peak-services-agreement-2026-12-17.md`, put in once on the server:
  `php desk.php agrnew <name> [--replace] < the.md` (prints Scott's link; nothing is emailed). `php desk.php agrlink` prints the newest one's
  state and link. Kept with their SHA-256; a page opened on other words, or words changed on disk, cannot be signed.
- **Scott:** https://traverseplatforms.com/sign-agreement/?t=<64-hex token> (`sign-agreement/index.php` → `api/agreement-sign.php`). 30 days to
  sign. The whole agreement, name and title (prefilled, editable), Type it for me (Great Vibes, self-hosted) or Draw it, "I agree to sign
  electronically", Sign. Kept: time, IP, device, browser, typed or drawn, the words' SHA-256. Then read only; the PDF there once both signed.
  Matthew hears it from J.A.R.V.I.S. (his main thread), not email (Peak staff mail goes through the shared Peak Partnerships mailbox).
- **Matthew:** the **My agreements** tile on his own Peak home → `agreement/` → `api/desk.php?action=agr|agrsign|agrpdf|agrsend`
  (`api/desk-agreement.php`). Copy Scott's link; countersign after Scott (Type or Draw); download the PDF; **Send copy to Scott** emails Scott
  the link from Matthew's own Peak mailbox, only on his press.
- **The PDF:** the words, both signatures and dates in Section 7, the fingerprint, and a signing record page (who, when, IP, device, browser,
  typed or drawn).
- **Where:** `matthew-agreements/` beside public_html (0700), not peak-desk-data/. **Who:** Matthew's own sign-in only; everyone else 403.
- Tests: `tests/agreement-test.mjs`.

## Website review tile (built 2026-12-16)

Matthew, 16 Dec: "make the website builder an app on my peak homepage so that I can view it and see how it functions. Add it to cammies
homepage as well but keep it hidden". The review mode on the private website mock (matthew/clients/peak-pickleball/website-mock/, its README's
"Review mode" and "Website review tile" sections) as a home tile, api/desk-qr.php (SR_*, homeSiteReview, srTeamAction).

- **Matthew's home:** a **Website review** tile ("Mark up the new site. Only you see it") linking to `/peak-site-mock-3384b5/?review=1`; the
  mock lets him in by his own sign-in. **Website preview** stays and now links to `?review=0` (the clean site, with the small Review button),
  so it isn't left in review mode after the review tile.
- **Cammie (role apps, exact name):** nothing until Matthew's switch is on. **Off by default** (peak-desk-data/sitereview-team.json missing =
  Off) and left Off. On: her tile asks the desk for a handoff (`homesitereview`, POST from the page) and posts it to the mock's gate
  (`?review-handoff=1`), which signs her in as Cammie in review mode, no code to type. The handoff is the Emails / Posts format and key
  (peak-handoff|, v 1), app sitereview, name Cammie, level review, scope peak, 60 seconds, one use. Never Matthew, never `php desk.php as`,
  never while seeing someone's home.
- **The switch:** More, Settings, "Website review for Cammie" (Matthew's own login only), or on the server
  `php desk.php sitereviewteam on|off|status` (in public_html/peak-desk-28d38d/api). Turning it on tells nobody.
- **Nobody else** (Tyler, Brandon, Nneka, Scott, Bria, Claude Check...) gets the tile or a handoff. **See someone's home** as Cammie shows
  her tile when the switch is on; tapping it says it opens only from her own sign-in (no handoff is made, so no marks as her).
- Tests (desk-test.mjs, "16 Dec 2026"): tiles per person off and on, the switch (who may flip it, the command line), the handoff's contents
  and signature, every refusal, view-as. The gate's side is in the mock's tests/review-api-test.mjs.
- Checks 16 Dec: desk-test **3216/3216** (27 new). Deployed with `deploy-desk.sh sitereview-1216` (index.html, home/index.html, desk.php,
  desk-qr.php; live matched git first, backups `~/upload-backups/*.before-sitereview-1216`, md5 match). Live, through the server with
  temporary desk sessions (removed after; Cammie's and Matthew's last-active entries and this run's home-go.log lines put back): Matthew's
  home has both tiles; switch Off, Cammie has no tile and no handoff; switched On for the check, her tile's handoff signed her into the live
  mock as Cammie in review mode, used once, a foreign Origin refused; signed out, switch Off again and the file removed (missing = Off).

## Renaming a company card (built 2026-12-09, BUILD 2026-12-09.5)

Matthew, 9 Dec: the desk had no way to rename a company card (contactedit renames a person only); Platt Floral is Platte Floral.
A card shows **Rename this company** (expo: **Rename this organisation**) to admins and to the card's owner, and the server refuses everyone
else (403; Claude Check and the research account too). A blank name, the same name, or another card's name is refused. It is a `rename` row
(expo `xrename`) in the log; the card's Activity shows "Company renamed" with the old and new name. Proposals and contracts already made keep
the name they were made with. From the server: `php desk.php rename sponsor|expo <id> "<new name>" [--by "Name"] [--dry-run]`.

## Access per person (built 2026-12-09, BUILD 2026-12-09.4)

Matthew, 9 Dec: everyone signs in once on the Peak home screen with their own desk code; Member emails & texts and Posts open from the
home tiles through the handoff, no second code; in those two apps nobody but Matthew ever sees Surge, Sixfold or Traverse: Peak only.
Each person's access is a setting beside their code in `peak-desk-data/accounts.json`, set from the server (never a code printed):

- `php desk.php setapps "Name" qr,numbers,emails:view|full,posts:view|full|draft` (or `none`): the home tiles. QR codes and Peak numbers
  have no level (on the list = full). Member emails & texts: `view` = viewer on the Peak workspace, `full` = editor on Peak (automations,
  newsletters, the Peak list and its suppressions; never Peak's settings, approving or the send switch, never another workspace). Posts:
  `view` = viewer, `full` = the Peak client's own approver (role client, as Jen is Sixfold's: writes, approves, posting days), `draft` =
  drafter (writes and edits Peak drafts that wait for an approver; never approves, removes or changes the posting days). A plain `emails`
  or `posts` (5 Dec) is view. The level rides in the signed handoff (`level`; still v 1, 60 seconds, once, scope peak; a view handoff
  still says role viewer); each app maps it to its own Peak-only role and refuses anything else (Outbox `oaHandoffTake`, Posts
  `pcHandoffTake`; a Posts handoff session whose clients are not exactly Peak is signed out). Handoff sessions have no J.A.R.V.I.S. chat
  in Posts (no account there for it to act as). Matthew's own tiles keep linking to the apps' own sign-ins; every other admin (Claude
  Check) gets the handoff, Claude Check always view (it only looks). Each handoff is a line in `home-go.log` with its level.
- `php desk.php setdesk "Name" leads=all|mine props=all|credited|own` (desk-qr.php `deskSee`): `leads=all` = Leads' Mine / Everyone
  switch, as Matthew has it (every card, who reached whom, how many). `props=all` = every proposal, deal, contract and expo quote, read
  only (status, where it is, payments); `props=credited` = besides their own, the proposals credited to them (desk-deals.php `dlCredit`:
  the name set on the proposal, else who booked the company's latest tour). Changing a proposal stays with its maker, Matthew and
  PEAK_LEADS (prAll), making one with prMakes; both are checked on the server for every deal and contract action.
- `php desk.php removeaccount "Name" [--go]`: someone who left. The code stops working and their sign-ins end; their cards keep them as
  owner, their touches, tours and proposals stay (the record). Without `--go` it only says what it would do and how many cards they own.
- Hiring: `HR_PEOPLE` in desk-hiring.php (Matthew, Brandon, Cai, Bria, Lance), or `hiring.people` in desk-settings.json.
- The expo account's proposals are the Expo leads' quotes (Quote sent, an amount and what for), on Expo leads and golf courses alike. It
  makes no sponsor proposal and gets no sponsor data (prMakes is false for role expo; this overturns 8 Dec .3, Nneka's sponsor proposals).

Set live on 9 Dec (Matthew's list):

| Person | Desk | Leads | Proposals | Hiring | QR | Numbers | Emails | Posts |
|---|---|---|---|---|---|---|---|---|
| Matthew Sharpe (admin) | all | Everyone | all, makes | yes | full | full | own sign-in | own sign-in |
| Scott Wilson (seller) | seller | Everyone | all, makes, early send | no | full | full | view | view |
| Brandon Long (seller) | seller | Everyone | all, makes, early send | yes | full | full | view | view |
| Nneka (expo) | Expo leads + Golf | own | expo and golf quotes only | no | full | full | full | none |
| Tyler (apps) | none | - | - | - | full | full | view | view |
| Cammie (apps) | none | - | - | - | full | full (kept, Matthew 9 Dec) | full | full |
| Bria (seller) | seller | own | all, read only | yes | full | full | none | draft (Peak drafts; Cammie or Matthew approves; Matthew 9 Dec) |
| Lance (seller) | seller | own | all, read only | yes | full | full | none | none |
| Cai Silva (seller) | seller | own | own + credited to her, read only | yes | none | none | none | none |
| Claire (seller) | unchanged | own | own | no | none | none | none | none |
| Claude Check (admin) | looks at all | Everyone | all, read only | no | full (looks) | full | view | view |
| Chris Hale | account removed 9 Dec (code and sign-ins ended; cards kept) | | | | | | | |

## Sponsor deals: build, sign, pay (built 2026-11-30)

Matthew, 30 Nov: "Go ahead and build out 1-2-3-4. Have 5 be an internal thing within my app". Brandon closes on the tour.

- **Build a deal** (a card's Deals section, sellers and admins): Tyler's packages with a quantity, a term (6, 12, 24 months or custom), a price
  per line, add-ons from the catalog, other lines; pay in full, monthly or quarterly, the first payment at signing (a deposit on deals of
  $50,000+); live totals. Each save is a version, plus a proposal row (Proposals list, Proposal sent, counts). A price more than the floor
  (10%, or an add-on's own floor) under the list waits for an admin's OK; Matthew gets a push. Code: `app/api/desk-deals.php`, page
  `dealBuilder()`, `dealCalc()` (the same sums as `dlCalc()`).
- **The builder in three steps** (30 Nov evening, Matthew: "lets simplify how building a deal functions for brandon it looks over
  complicated"): 1. What are they buying? (Tyler's packages as tiles, name and price; by price band past six), 2. Extras (the priced
  add-ons as tiles; More add-ons and Something else folded), 3. How do they pay? (12 months picked, 6/24/Other; Up front, Monthly,
  Quarterly; one line "$X total · $Y today" and one sentence for the rest; the deposit line only when it applies; Start later?; More
  options = first payment, Prepared for, team note). "2×?" and "Change price" sit under a picked tile; the floor shows only when a price
  is under it ("Below $10,800 needs Matthew's OK"). A bar at the bottom: total, Back/Next; Show the sponsor saves and opens the sponsor's
  screen (Send to Matthew when the price needs his OK), Save for later only saves. A phone or tablet shows one step at a time; 1200px and
  up shows all three. Same saved data as before.
- **Proposals start at the top** (30 Nov late, Matthew: "I just want a proposal button up top so he can just go right there"): on the
  Sponsors side, sellers and admins only, the bar has Make a proposal and a Proposals link (a computer) or a compact "+ Proposal" by the
  initials (a phone). It opens Who is it for? (search the companies; picked lately and your own first; New company = the usual add, then
  the contact if typed) and then `dealBuilder()`. The Proposals page (`#sponsor/proposals`): every proposal, newest first, with company,
  total, status (Needs Matthew's OK, Ready to sign, Price declined, Signed, Paid) and date; a seller sees their own companies, open ones
  and the ones they made, an admin all (page-side filter of the data the server already sends). A card keeps one small line,
  "Proposals: 2 · Make another", each proposal a short line that opens to its block.
- **Show the sponsor / sign**: a full-screen page with nothing internal, Peak's agreement terms (More, Deals; signing is refused while the
  placeholder is there), a finger signature. Kept in `peak-desk-data/deals/` (0700): `deals.json`, `sig-<deal>.png` and `copy-<deal>.html`
  (0600). The card moves to Signed. Signed copy prints to PDF; Email them the copy is a desk email from Peak Partnerships, only on the tap,
  with a signed link (`action=dealcopy&d=&token=`).
- **Take payment** (QuickBooks Online, `app/api/desk-qbo.php`): customer found or added, an invoice for the first payment (ACH and card),
  its pay link as a QR on the tablet, the rest as a recurring invoice on the 1st (or a balance invoice); the page asks every 6 s whether it
  is paid. No pay link = QuickBooks Payments off, said plainly. Keys: `tools/qbo-keys.sh` copies `~/.ssh/intuit-qbo.json` to
  `peak-desk-data/deals/qbo-app.json` (0600, never printed). Connect: More, Deals, Make a connect link (admin; 7 days, once), opened by an
  admin or sent to Nathan; Intuit returns to `api/qbo-callback.php` (the registered redirect URI). Tokens sealed in `deals/qbo.json`.
- **Matthew's commission**: More, My commission, his login only (`dlMyBook()`; `mybook`/`mytick` answer 404 to anyone else and are refused
  through J.A.R.V.I.S.). His rates live only in the code (10% new, 5% renewal); nobody else's exist.
- `php desk.php as` refuses every deal, payment and QuickBooks action. Tests: the "Sponsor deals" sections of `tests/desk-test.mjs`, with a
  stand-in for Intuit (`DESK_QBO_MOCK`). The add-on catalog seed is generated: `tools/build-add-ons.py` writes `app/api/deal-addons.php`.

## Contracts: send to sign, sign online, the welcome package (built 2026-11-30 night)

Matthew, 30 Nov: "when brandon selects packages and addons that it will automatically develop a form that can be sent that has all that
information but all the company information of the company that is signing. And then automatically send it to them and some sort of welcome
package". Code: `app/api/desk-contracts.php` (engine, PDF writer), `app/api/sign.php` (the public page, at `/peak-sign/` through
`app/peak-sign/index.php`), the page's `ctSendSheet()`, `ctLines()`, `ctPostSheet()`, `ctSettings()`.

- **The agreement** (More, Proposals, admins): Tyler's contract uploaded (.docx, .pdf or .txt: its text comes into the box to check) or pasted,
  with merge fields `{sponsor.legal_name} {sponsor.address} {sponsor.signer_name} {sponsor.signer_title} {sponsor.email} {sponsor.phone}
  {sponsor.billing_email} {sponsor.website} {packages} {addons} {lines_table} {term} {start_date} {total} {first_payment} {schedule}
  {peak.legal_name} {peak.signer} {date}`. Each save is a version; each contract keeps the version it was sent with. Until Tyler's contract
  is in, version 0 is a marked PLACEHOLDER (it merges every field) and sending is refused: "Waiting on Peak's contract from Tyler." Also
  refused while the template uses `{peak.legal_name}` with Peak's legal name blank, or `{peak.signer}` with the signer's title blank ("[title]").
  Who signs for Peak is set under Peak's signature (below).
- **Send to sign** (a proposal's block, the Proposals page, or "Send it to sign by email" at the end of the builder): the contract filled from
  the proposal and the card (name, website, phone, the contact; what was typed for that company last time), every detail editable, the
  contract and the email previewed; ONE tap of Send = one desk email (dmSend: Peak Partnerships, the seller's signature and reply address,
  Don't contact and the do-not-email list, no opt-out line, as tour confirmations) with a signed link. Links last 30 days (a setting), can be
  voided, and are voided by sending again or by a new version of the proposal.
- **On hold** (16 Dec 2026, `cthold`, whoever may void a link): Put on hold / Take off hold on the proposal's contract line, for any agreement
  not signed. On hold closes an open link at once (voided: put on hold); off hold only removes the label, the link stays closed and going ahead
  is Send to sign again. While the newest agreement is on hold Send to sign, Change terms and the automatic agreement refuse. The "On hold"
  bubble shows on the card's contract line, the Proposals page (its own step, last) and the Contracts page (its own group after Live, counted
  in no total except Money in). Kept on the contract (`hold`; `holdOff` when taken off) and in the deals log. Through `php desk.php as`
  only as Matthew with his words (`--go`), and never on a link that is still open.
- **The signing page**: the contract, the company's details to confirm (legal name, billing address, signer and title, billing email, phone,
  an optional logo: png/svg/pdf up to 5 MB, kept 0600), a typed name, a drawn signature, I agree. Kept: name, title, time, IP and device.
  The contract is filled again with what they entered; the signed PDF is made in plain PHP (`ctPdf`, `ctPngDecode`: no tools needed on the
  server). The deal becomes Signed (`signed.online`, `signed.cid`, `signed.billing`: Take payment invoices the billing email), the card moves
  to Signed, the seller and Matthew get an alert. Peak's signature (below) decides whether Peak signs too.
- **After signing**: the signed copy (PDF link; the QuickBooks pay link when connected, else "we'll send your first invoice"; copying the seller
  and Matthew if set) and the welcome package (wording: `mail/welcome-package-DRAFT.md`). OFF behind "Send the welcome package
  automatically"; until then each is a Preview and send on the signed proposal. An email with a `[bracketed note]` never goes. Automatic ones
  go by "Peak email", so replies are Matthew's (`inViaOf`); the seller's own go to the card.
- `php desk.php as` refuses ctsend, ctvoid, ctpost, ctset, cttplsave, cttplread, ctfile, ctadopt. Nothing here reads or writes the commission.
- Files: `peak-desk-data/deals/contracts.json`, `csig-*.png`, `cpsig-*.png`, `psig-*.png`, `clogo-*`, `contract-*.pdf` (0600). Tests: the "Contracts"
  sections of `tests/desk-test.mjs` (`DESK_SIGN_BASE` points the links at the test server). Screens: `reviews/2026-11-30-sponsor-deals/contracts/`.
- **Peak's own agreement, live 3 Dec 2026** (Matthew: "rather than sending a document we send a url that they can load it up and sign it"):
  the template is `contracts/sponsorship-agreement-DESK-TEMPLATE.txt` (the one-page agreement; optional sections 6-8 of the Word draft left
  out, since proposals don't say when they apply). Peak = ST4C Holdings LLC dba Peak Pickleball; Peak's contact line is Peak Partnerships,
  never Matthew's own details; Peak's signer Tyler Somogye, General Manager (settings). Extra fields: `{end_date} {fee} {first_payment_terms}
  {next_payments} {terms_date} {terms_url}`. A deposit recorded on the proposal (Paid another way) shows as "in two parts: a $X deposit,
  paid on ..., and the remaining $Y, which Peak invoices once this agreement is signed", and Send to sign is offered once any part of the
  first payment is in (QuickBooks then invoices only the rest). The signing page shows the Sponsorship Terms link (new tab) and needs a
  second tick; the Terms version (date, short link, full link) is kept per contract, on the signed record and printed on the PDF. A new
  Terms version is a setting (More, Proposals); links already sent keep theirs. **Online signing live** (More, Proposals) is OFF to start:
  only Matthew's own login (and, since 3 Dec evening, the early list: Brandon Long) can Send to sign; everyone else sees "Online signing isn't switched on yet." Since 3 Dec night every deal
  defaults to a deposit of half the first payment, taken as part of it (Close this sponsor, below); the old 25% rule from $50,000 is gone.
- **Peak's signature, built 3 Dec 2026, left at None** (Matthew: "Dont set a counter signer yet, but lets build it out so we can make it
  quick if we need it ... we can decide if they need to sign it or if i or brandon or if we can use a auto signer"). More, Proposals, card
  "Peak's signature", admins only (`as` refuses ctset and ctadopt). Three choices: **None** (the default: the sponsor's signature alone
  makes it final), **A person countersigns** (the person gets a one-time link after the sponsor signs; final once they sign), **Automatic
  signature** (the person adopts a signature ONCE through their own emailed link, `/peak-sign/?adopt=`: what it is for, name, title, a
  drawn signature, an authorization tick; kept with time, IP, device and the exact words, `psig-<id>.png` 0600; from then on it goes on each
  agreement the moment the sponsor signs, and the PDF reads "Name, Title — signature adopted <date> and applied automatically on <date>"
  with the adoption record). Who signs: quick picks Tyler Somogye (General Manager), Brandon Long, Matthew Sharpe (titles typed), or anyone
  typed; that person is also `{peak.signer}` (stored as peakSigner = csName, peakTitle, csEmail). Automatic can't be picked before the
  signer has adopted; changing the signer or switching Automatic off voids the adoption (they adopt again).
  **Tomorrow's clicks** (More, Proposals, Peak's signature): person = tap the name (type the title if blank), pick "A person countersigns",
  Save. Automatic = tap the name, Save, "Email the link to adopt a signature" (they open it and adopt), then pick "Automatic signature",
  Save. None = pick None, Save.
- **The signed copy always goes** (3 Dec 2026, Matthew): once a contract is final (sponsor only, after the countersign, or with the
  automatic signature) the signer gets the signed copy by email automatically (Peak Partnerships; the pay link when QuickBooks is
  connected). The welcome package keeps its own switch.

## Close this sponsor: the checklist on a proposal (built 2026-12-03, BUILD 2026-12-03.3)

Matthew, 3 Dec: deposit, then the welcome email, then the agreement to sign, then (once signed) invoice the rest of the first month. A
proposal's block shows **Close this sponsor**, four steps worked out on the server (`dlClose()` in desk-deals.php, sent as `deal.close`):
each is Done (with its day), Next, or Later until the one before is done. It replaces the 1 Dec three-step close order on the page.

1. **Take the deposit.** The deposit is now part of the first payment, **half of it by default** (More, Deals: "Deposit (% of the first
   payment)" = 50, "Deposit on deals from ($)" = 0, every deal). The builder's "Take a deposit today: half the first month ($X)" line has an
   amount box to change it per proposal (`depAmt`), or untick it (then step 1 takes the whole first payment). It no longer changes the payment
   schedule (versions saved from now carry `depOf: 'first'`; the old 25%-of-the-deal-from-$50,000 rule is gone). Record the deposit (by hand),
   or, once QuickBooks is connected, Invoice the deposit: an invoice of its own (`dpay`, `dealpay`/`dealpaycheck` with `part: 'dep'`).
2. **Send the welcome email.** Blake's welcome (matthew/clients/peak-pickleball/templates/sponsor-welcome-email.html) as the desk's plain
   wording, with `{pay_line}` (deposit received, the agreement to follow, the rest invoiced once signed). Preview, then one tap; from Peak
   Partnerships with the seller's signature (no name typed in the body). Wording saved before 3 Dec (the old draft) no longer applies
   (`welcomeV` 2). A receipt sits beside it, optional.
3. **Send the agreement to sign.** The usual Send to sign, behind "Online signing live".
4. **Invoice the rest of the first payment.** When they sign: QuickBooks connected = the invoice for the rest is made at once (`dlAfterSign`,
   also after tablet signing). Not connected (now: Intuit's approval is pending) = the step turns into a reminder, "Invoice the remaining $X",
   and the seller and Matthew get an alert; the tap shows what to send from QuickBooks and marks it done (`dealrestinv`; nothing is emailed).
   Paid another way also completes it. `php desk.php as` refuses `dealrestinv`.

Tests: "Close this sponsor" in `tests/desk-test.mjs` (server) and the close order on the screen. Screens: `reviews/2026-11-30-sponsor-deals/
close-sponsor-checklist*.png`, `reviews/2026-12-01-close-order/*close*`.

## ACH autopay: every payment after the deposit pulled automatically (built 2026-12-07, BUILD 2026-12-07.4)

Matthew, 7 Dec: "I want everything to be automated"; Nathan (Peak's bookkeeper): invoices, not one-time pay links, "one screen to see
everything". Code: `app/api/desk-ach.php` (the engine; its head comment has the rules), `app/api/autopay.php` (the public page, at
`/peak-autopay/` through `app/peak-autopay/index.php`), `qbTakePay`/`qbRestRecurring` in desk-qbo.php, `achBox()` and the switch card on the page.

- **The sponsor's page**: the link is in the signed-copy email and on the proposal (Copy their autopay link). It lists every payment with its
  day (the rest of the first payment today if still owed, then every 28 days from the deposit's day; quarterly on the 1st), the bank form and
  the ACH authorization in words matching the agreement (cancel by emailing partnerships@ at least 3 business days ahead; a returned debit
  tried once more). Routing and account numbers have no `name`: the page's script sends them to Intuit's token endpoint and only Intuit's
  one-time token is posted; the desk turns it into a bank account on file (`createFromToken`) for the QuickBooks customer and keeps only
  Intuit's id and the last 4. Kept with it: typed name, title, time, IP, device, the exact words, their hash and version `ach-2026-12-07`.
- **The run** `php desk.php achrun`, made once a day from 6 am by the hourly `rescan` (no new cron line): each due payment gets its own QuickBooks
  invoice (ACH only, not emailed; the rest of the first payment uses the invoice made at signing), then an eCheck against the bank on file
  (`paymentMode` WEB, a Request-Id per deal, payment and try, so a dropped call never debits twice). When Intuit says SUCCEEDED the
  QuickBooks payment is received against the invoice, linked to the eCheck (`CCTransId`, `TxnSource` IntuitPayment), and the deal gets an
  `ach` payment. DECLINED: alert to the seller and Matthew, one more try 3 days later; a second return pauses autopay for that sponsor.
  An invoice already paid another way is skipped. Admins: Stop autopay (the sponsor cancelled), Resume, "It's gone in QuickBooks".
- **No double billing**: a sponsor on autopay never also gets the repeating invoice; one made before is deleted in QuickBooks (if QuickBooks
  refuses, autopay waits and Matthew is told). With the switch on, new signings hold the repeating invoice back and make it two days before
  the first payment only if the sponsor never set autopay up.
- **Switches**: `deals/ach-switch.json`, More, Proposals, "Automatic ACH pulls", Matthew's own login only (`achswitch`), default OFF.
  Production pulls nothing and the page is closed while it is off, and also without reCAPTCHA keys (`recaptcha_site`, `recaptcha_secret`
  in qbo-app.json: Intuit requires reCAPTCHA on payment pages). The sandbox works without either. `php desk.php as` refuses achswitch,
  achstop, achresume, achrecoff.
- **Payments scope**: `"payments": true` in qbo-app.json makes the next connect link ask for `com.intuit.quickbooks.payment` too; Nathan
  approves it; qbo.json keeps the scopes asked for.
- Tests: "ACH autopay" in `tests/desk-test.mjs`, with a stand-in for Intuit's Payments API (tokens, bank accounts, eChecks) and reCAPTCHA.
- **Intro price on the repeating invoice (same build; Matthew: "yes fix the intro price").** `qbRestRecurring` groups the payments left
  into runs of the same amount (`qbRestRuns`) and makes one QuickBooks repeating invoice per run, chained every 28 days (quarterly: on the
  1st, every 3 months): an intro price gives two (the intro payments left, then the usual amount from 28 days after the last intro one); an
  odd last payment gets its own. `pay.rest` keeps `id` (the first), `ids` (all) and `runs`; autopay deletes every one, and its pulls use
  the same per-payment amounts.
- **Hand payments into QuickBooks (same build; Matthew: "add cash/check invoices"; Nathan: "one screen to see everything").** A check,
  cash, card at the front desk, bank transfer or other recorded on a proposal (`dealpaid`) while QuickBooks is connected is received in
  QuickBooks (`qbHandPay` in desk-qbo.php): against the open invoice for that part (the deposit's own, the rest of the first payment, the
  balance), else against a new invoice made for it (not emailed, no pay-online buttons), on the day paid; the method is QuickBooks' own
  Cash/Check/... when one exists by that name, else in the memo; a check number in the note becomes the reference number. The desk's
  record saves first; when QuickBooks fails the proposal shows "QuickBooks didn't get ..." with Retry (`dealpayqb`, the same invoice).
  Recorded through J.A.R.V.I.S. (`php desk.php as`): saved on the desk, sent to QuickBooks only on that tap; `dealpayqb` is refused there.

## Private calendar link guard and tour hosts by schedule (built 2026-12-04, BUILD 2026-12-04.1)

**The guard.** 4 Dec a seller pasted her My calendar link (`api/desk.php?action=calfeed&p=..&t=..`) into a reply to a prospect instead of
her booking link. Matthew: the desk refuses any email whose subject or words carry a private calendar link (`action=calfeed`, also
%3D-encoded, or a `webcal:` link to the desk). `deskCalLink()` in desk-store.php; the message tells the seller to use "Insert my booking
link". Checked in: `dmIn()` (every desk email: a card's Send and Preview, Inbox replies, the outreach templates, Send to sign, the signed
copy, welcome, receipt and invoice emails, all through dmSend), `dmDeliver()` (the email as composed, signature included, and every
Retry: kept on the card as blocked), `inReply()` off a card, `tmSend()` / `tmHostSend()` / `tmTest()` (tour confirmations, moves,
cancellations, the host's invite, the Settings test), and on saving a signature (`myset`), a message template and the tour email wording.
The compose box and the Inbox reply box warn as soon as one is typed and Send, Copy and Open in my mail app refuse; My calendar says the
link is private, only for your own calendar, never to send to anyone. Not covered: the desk's internal emails to staff (end-of-day, alerts,
the countersign link) and the Peak email sender's own blasts (Outbox), which never carry a desk calendar link.

**Tour hosts by schedule** (Matthew 4 Dec: "We know brandons times for tours ... And we know nnekas times for tours when it comes to
expos ... IF anything falls out of those time frames it will fall on scott based on his calendar availability"). `bkSlotsHosted()`:
a sponsor link's times inside the sponsor weekly hours ("week") are Brandon Long's, an expo link's inside the expo hours ("xweek") Nneka
Smith's (`book.hosts`, Settings, Booking links, admins; default Brandon Long / Nneka Smith at @peakpickleball.us). Any other time in Peak's
staffed hours is Scott's, offered only while his calendar can be read and shows him free (15 minutes either side); can't be read or off =
the weekly hours only. Brandon's and Nneka's calendars are never read. The tour's `calhost` is whoever the time belongs to (`k`: week or
cal): they get the invite (tmHostSend), are on the visitor's invite and are named to the visitor ("with Brandon Long", "You'll meet");
the desk shows "Brandon Long gives this tour". Desk tours, interviews, blocked dates, notice and how far ahead still apply; tours booked
before keep their host. A tour typed on the desk gets no host (no invite); its confirmation names the list's weekly host when it falls in
those hours, else "Who meets visitors". Tests: "Tour hosts by schedule", "The private calendar link guard", "Tour hosts on the screen".

**Send to sign while Online signing live is off** (Matthew, 3 Dec evening): Matthew's own login and an early list (More, Proposals, "While
off, these people can Send to sign too"; `early`, default Brandon Long) may send; every other seller sees "Online signing isn't switched
on yet." `as` (J.A.R.V.I.S.) stays refused while it is off.

**Alerts by sender, push on each device, no email by default** (Matthew, 3 Dec evening: "make sure its catered to only whoever replies to
their specific email. Cai shouldnt get notification for someone responding to an email bria sent"; then "We dont want to email people
notifications"). `alPrefs()`: the email heads-up stays OFF by default (and still needs "Replies to my emails go to" before it can be turned
on), "replies to my emails" (mine) stays ON, New Inbox mail defaults ON for admins and OFF for sellers, quiet hours unchanged. Push is the
alert: Today shows a "Turn on notifications on this device" card (`pushPrompt()`) on any device that is not signed up for alerts; one tap
runs the same sign-up as Alerts (pushsub). On an iPhone in Safari it first explains Add to Home Screen (iOS 16.4 or later). "Not now" hides
it on that device only (`localStorage peakdesk.pushask`), so it comes back on a new device. A reply on a card alerts whoever sent the email
it answers (`alSenderOf()`: the newest send to their address before it came, else to the card, from the Peak email sender's log, the same
rule My leads uses), never another seller and not the card's owner when someone else sent it; a reply to Matthew's own email (his blast,
his desk email, an outreach email Claire or Bria sent for him, an automatic one) is Matthew's alone, as before; no send found = the card's
owner, else the Inbox watchers. A new Inbox email on no card that answers a seller's desk email tells that seller ("A reply to your email in
the Inbox") besides the Inbox watchers. Hiring emails go to the Hiring people with either alert on. Saved settings are not changed by this
build (a seller who saved New Inbox mail on keeps it).

**Report counts leave out removed companies** (Matthew, of a company he removed: "It wasnt done through the app so we dont need it
documented as such"): `counts()` counts Tours, Proposals and Signed (the expo's Quotes and Booked too) only for companies whose card is not
removed, and Proposals leaves out a company whose every proposal is removed (off). Calls, emails and texts count as before. No log row is
deleted: put the card back and it counts again.

**Bounce notices are gone, not Removed** (Matthew, 3 Dec evening: "they probably should just be gone right?"): an Other notice the bounce
check takes off (hide by "The bounce check") is in no Inbox list or count; Removed keeps only what a person removed. The bounce stays on the
card ("Email bounced", the contact Bounced) and on the do-not-email list; inbox.log keeps every row.

## Lead finders and Suggested, Claire's review queue (built 2026-12-04, BUILD 2026-12-04.2)

Brandon via Matthew (3 Dec): reach local businesses that already market locally. Local advertisers (2 Dec, commit b88ef027) is the list:
a company plus "Where we saw them" (AD_SRC: sponsors something local, Meta/Google ad, Gazette, Indy, magazine, mailer, Nextdoor, radio,
billboard, chamber, and since 4 Dec **news**, In local business news), Hot/Warm on the Leads board until someone reaches them.

- **Two finders** on the cloud J.A.R.V.I.S. machine, `tools/finders/` (Node, no packages): `sponsor-watch.cjs` reads the public sponsor /
  partner / member pages in `sources.json` (31 kept, the dropped ones with the reason beside them) and suggests only businesses a page did
  not list on the last run; `news-read.cjs` reads the RSS feeds there (Gazette business + main, KRDO; headline and summary only, article
  pages never opened, so no paywall or meter is touched), keeps items that pass a keyword sieve (openings, expansions, awards,
  sponsorships...) and asks Claude which local businesses they name. Both use one short Claude pass (haiku through the `claude` CLI on the
  VM, the J.A.R.V.I.S. pattern: no key in the code) to write proper names and drop chains, government, schools, nonprofits, media and
  people; `blocklist.json` is the cheap first cut and the backstop when Claude is unavailable. Polite: robots.txt obeyed, one generic
  User-Agent (`LocalSponsorWatch/1.0`, nothing about us), 3 s between requests to a site. Pages whose terms forbid robots are out (castlerock.org;
  the KOAA, KKTV and FOX21 feeds are listed as dropped until Matthew decides).
- **When:** systemd --user `peak-finders.timer`, daily 6:15 am America/Denver (`run-finders.sh`; unit files also in
  `traverse/ops/vm-timers/`; `peak-finders` in traverse/ops/runs-on-vm.txt). State and each day's finds: `~/jarvis/state/peak-finders/`
  (sponsor-seen.json = what each page listed last time; news-seen.json = links read in the last 60 days; finds-*.json kept 30 days; run.log).
  By hand: `node sponsor-watch.cjs [--only <id>] [--dry] [--no-ai] [--push]`, `node news-read.cjs [--days N] [--push]`.
- **Into the desk:** `push.cjs` pipes the finds to `php desk.php adseen-auto` on the server (through `~/jarvis/bin/sg.sh trav`). Since 4 Dec
  that hook files each find under **Suggested** (`api/desk-suggest.php`, data `peak-desk-data/suggest.json`, log `suggest.log`) and never on
  a card. Skipped there: a business Claire rejected (by name or website), a company taken off the desk, a sighting its card already has; a
  find for one already waiting adds its sighting to that one.
- **Suggested on the desk:** a box at the top of Leads (sponsors) for Claire's research and outreach accounts and the admins (`sgMay`);
  sellers get no count, no list and 403 on `sglist`/`sgkeep`/`sgreject`. Each find: name, kind, where it was seen (sponsor page or news
  headline, link, day), why, a website guess, "already on the desk as X". **Keep** = `adSeen` for each sighting (onto the card already on
  the desk, else a new card on Local advertisers, nobody owns it, looked up within about 5 minutes: website, phone, general email), marked
  auto, by whoever kept it. **Reject** = with an optional reason, remembered so it never comes back. Claude Check only looks.
  Claire's how-to has it: `matthew/claire/peak/local-advertisers-how-to.html/.pdf`.
- **Notes and the look-up before the pipeline (BUILD 2026-12-04.3).** Matthew, 4 Dec: "she needs the option to put notes in there as well
  for when she confirms or declines a lead. And when she confirms a lead we need to pull data on that company before it enters our
  pipeline". Keep opens a sheet and calls `sglookup`: the item stays in Suggested marked running, and `php desk.php sglookups` runs in the
  background (`sgKick`, like the added-company `lkKick`; `sglist` restarts a lost one; log `sg-lookup.log`). It reads only the company's own
  website (`scanSite`; with no website, up to 6 likely addresses checked the `lkVerify` way): website, first phone, a general business
  email only (`SG_ROLE_MAIL`: info@, office@, events@...; anything that may be a person's is dropped, also from what scans.json keeps),
  address, social pages, what they do, contact page. Never Hunter, never the state filings, never a people-search. A look-up with no
  answer after `SG_LK_WAIT` (180 s) shows as found nothing. **Add to the pipeline** (`sgkeep`, refused 409 until the look-up has answered
  or given up) takes the fields as Claire checked them and her note: the `adSeen` add, then only blank fields filled (contacts marked with
  their source), one note by "Looked up automatically" (what was found, or "the look-up found nothing"), her note as her own card note,
  the website read saved to scans.json, and no second after-adding look-up queued. **Reject** takes a note beside the reason, kept on the
  item and the remembered name; admins see the last 50 rejections under the list (`sglist` `rejectedList`).
- **The look (BUILD 2026-12-04.4).** Matthew, 4 Dec: "it all kind of just blends and I need it digestible for claire". Page only: each find
  its own card (two columns on a computer, one on a phone), the name big, the kind and "Hot if kept" as chips (a red edge on Hot cards),
  each sighting as a tinted line (where, the day, open, the headline), Why and the website guess on their own lines, "Already on the desk
  as X" as an amber notice, Keep and Reject at the bottom of every card; a look-up running shows as a blue strip on the card. One short
  line and the count ("8 waiting · 3 Hot if kept") replace the long paragraph. The Keep sheet's state is coloured (blue looking up, green
  found, amber nothing found) and the extra finds sit in an "Also found" panel. Screens: `reviews/2026-12-04-suggested-facelift/`.
- **Local advertisers private (BUILD 2026-12-04.5).** Matthew, 4 Dec: "Only allow me to see it for now. And Claire. I will open it up to
  the sellers and Brandon once I review it". While `peak-desk-data/ads-team.json` "on" is false (the default: no file), the Local
  advertisers cards (list `ads`) exist only for Matthew's own login (by name, `adsSees()`; Brandon is an admin and does not see them) and
  Claire's accounts (research, outreach). For everyone else `handleIn()` sets `DESK_ADS_HIDE` and `recs()` leaves them out, so the data,
  every action on one ("No such lead.", 404), the by-person counts, tours, proposals, deals and contracts never carry them; `php desk.php as`
  goes the same way. Adding one by name says only "That company is already on the list." They also get no Suggested and no + Local
  advertiser (`adseen` and `sg*` 403). An `ads` card a person owns or has a touch on stays visible to that person. The end-of-day email
  leaves every `ads` card out while it is off. The switch: More, Settings, "Local advertisers for the whole team", Matthew's own login only
  (`adsteam`; refused to other admins and through `php desk.php as`). Tests: "Local advertisers private" in `tests/desk-test.mjs` (the run
  writes the file ON at the start so the older checks see the open behaviour).
  **Per person (BUILD 2026-12-07.4; Matthew, 7 Dec: "build it per person for bria and brandon").** ads-team.json also has `"who"`: desk
  account names (sellers and admins; not Claude Check) who see them while "on" is off. Settings shows a tick per person under the switch,
  Matthew's own login only (`adsteam` with `who`; refused through `php desk.php as`). The end-of-day email still leaves them out unless
  "on". Nobody is ticked by the build: Matthew ticks Bria, Brandon Long and Cai Silva after the deploy (Matthew, 7 Dec: "you can unlock hot leads for cai as well").
- **The radio pilot (TASKS PK-37, 4 Dec).** `tools/finders/radio.cjs` on the cloud machine, systemd --user `peak-radio.timer` (weekdays
  6 am and 3 pm America/Denver; units also in `traverse/ops/vm-timers/`): records the drive-time windows (6-10 am, 3-7 pm) of KDZA/KQSC,
  KRDO NewsRadio, KILO and KRXP (these four only, `radio-streams.json`), only stations that `radio-permissions.json` marks permitted with a
  proof; whisper.cpp base.en turns each 10-minute chunk to text on the VM and the audio is deleted at once; transcripts 14 days in
  `~/peak-radio/` (outside the repo and the backups); a sieve plus one haiku pass names the local advertisers, which go to Suggested as
  type `radio` with a note like "KRDO NewsRadio, Mon Dec 7, 7:42 am: '...'". How it runs, the gate, switching a station off or on, and
  stopping it: the Pilot section of `tools/finders/radio-stations.md`. Tests: `node tests/radio-test.cjs`.

## Golf courses: Nneka's own tab on the expo side (built 2026-12-09, BUILD 2026-12-09.3)

Nneka (expo account), 9 Dec: "May you do a scape of all outdoor golf courses in the area and add them to the expo section, please?" Matthew:
"build this into expos but have it be a different tab then the expo leads for her" (for Peak's golfing platform).

- **The list:** `tools/finders/golf-courses.cjs` (Node, no packages, the finders' polite fetch: robots.txt, one generic User-Agent, 3 s a
  site). OpenStreetMap `leisure=golf_course` within 40 miles of Peak (1730 Briargate Blvd, Chapel Hills Mall: the desk has no set expo or
  sponsor radius, so the brief's 40), then each course's OWN website (home page and one contact page): phone, a general email only
  (info@, proshop@ ...), address, and public / private / semi-private if the site says so. Hand notes, each with its reason:
  `tools/finders/golf-courses-notes.json` (a course's real website, municipal / military / resort from the city, base or operator page, a
  driving range and a closed course left out, two map shapes of one course folded together, a course OpenStreetMap lacks). Output:
  `data/golf-courses-<date>.json` and `.csv`, a source line per course. Never Hunter, never a person.
- **On the desk:** expo-world cards with `list: 'golf'` (`GOLF_LIST` in desk-store.php, `golfOrg()` in desk.php): the tab "Golf courses"
  on the expo bar (between Leads and Tours) for everyone who sees the Expo leads. A strip of counts (courses, to contact, working, follow-ups
  due, moved to Expo leads), search, stages, sort nearest first, filter by public / private. The card is an expo card (calls, emails,
  notes, follow-ups, tours, owner) plus "The course" (address, town, miles, public or private and what said so, website, the source line)
  and **Move to Expo leads** (`golfmove`: the list comes off, everything on the card stays, `golfMoved` kept). + Add a golf course on the tab.
  The page's `recs()` keeps golf cards out of every other expo view (Leads, Home, counts); the sponsor side never has them.
- **Never emailed automatically:** the Peak email sender's expo blast skips every golf card, moved or not (`pmCompanySkip` 'golf' in
  mail/public/lib.php).
- **Loading:** `bash tools/load-golf.sh data/golf-courses-<date>.json [--go]` (backs up expo-events.log and desk.sqlite, then
  `php desk.php golfload [--go] < file`: one xlead + xcontact per course by "Golf course list", unowned, no look-up queued; a name
  already in the expo world is skipped). Tests: "Golf courses" in `tests/desk-test.mjs`.

## Hiring: candidates and their interviews (built 2026-12-01)

Cai (1 Dec): "I'm going to start scheduling interviews for Brandon for an appointment setter. Can we make the calendar in the app so that I
can input those in there as well so we aren't using multiple calendars? Or can we create a separate section for me to input candidates to
follow up with and schedule them?" Code: `app/api/desk-hiring.php`; the page's More, Hiring (`#sponsor/more/hiring`).

- **Who sees it: only Matthew Sharpe, Brandon Long and Cai Silva** (Matthew, 1 Dec). One setting: `HR_PEOPLE` in desk-hiring.php, or
  `"hiring": {"people": ["Name", ...]}` in `peak-desk-data/desk-settings.json` to change it on the server without a deploy. Everyone else
  gets no Hiring data from the server and a 403 on every Hiring action; their Tours week shows no interviews. J.A.R.V.I.S. follows the
  same rule as the person it acts for, and never removes a candidate.
- Candidates: name, phone, email, role (Appointment setter unless typed), source, status (New, Contacted, Interview booked, Interviewed,
  Hired, Not a fit), next follow-up, notes. Follow up now (due or late, or an interview with no answer yet) is the first filter. Remove
  hides one under Removed (Bring back); nothing is deleted.
- Interviews: day, time, length (30 min), interviewer (a Hiring person; Brandon Long by default), at Peak / phone / video. On the Tours
  week in violet, marked Interview; a tap opens the candidate. Each one is busy time on the shared booking schedule (`bkBusy`), so no
  booking link lands on it; the interviewer's calendar feed has it (name and role only). Outcome: Interviewed or Did not show, with a note.
- Nothing emails, texts or looks up a candidate. Record: `peak-desk-data/hiring/hiring.log` (append-only, 0600), written under the desk lock.
- Tests: the "Hiring" and "Hiring on the screen" sections of `tests/desk-test.mjs`. Screens: `reviews/2026-12-01-hiring/`.

## Peak numbers: Ads, Cancellations and Costs (built 2026-12-09)

Tyler (GM, 9 Dec, after approving $500 a week of Meta ads): "a simple report showing what we spent and what converted into sales so I can justify the
expense at our monthly cash flow meetings." Matthew, same day: "Add those metrics to our peak numbers app". Three cards on `numbers/`, after Sponsors,
carried in `numbers.json` as `ads`, `cancellations` and `costs` (the import already refuses names, emails and phones; nothing new on the server).
**Print this month's report** (button on the Ads card) prints just that month: spend, campaigns, what joined, with the "not proven" note.

Where each figure comes from (all read-only, nightly, `matthew/clients/peak-pickleball/tools/`):

| Figure | Source | Meaning |
|---|---|---|
| Spent, times shown, link clicks | `ads-campaign-pull.mjs` (Meta Graph GET, per campaign per day, both Peak ad accounts) -> `ads-report.mjs` | Summed by Monday-Sunday week and calendar month. Cost per click = spend / link clicks. Recent days can be restated by Meta; the account day totals in `meta-pull.mjs` can differ by cents from the campaign rows. |
| Budget | $500 a week from the week of Mon 7 Dec (Tyler, 9 Dec) | A month's budget = $500 / 7 a day from 7 Dec to the last full day. Weeks before 7 Dec show none. |
| Free-class first-timers | `impact.mjs --ads-windows` (CourtReserve registrations) | People whose first-ever Learn to Play class fell in the window and already happened. |
| New accounts, new paid memberships, their monthly dues | `impact.mjs --ads-windows` (member list, sales) | New = first-ever dues payment (or prepaid annual) in the window. Monthly value = that first payment (an annual counts as a twelfth); a part month can be lower. |
| Said Facebook or Instagram | member list "How did you hear about us?" | New accounts in the window that named them, out of those that answered at all. Blank on about 95%, so it is a floor, not a count of ad sales. |
| Golden Ring registrations | `golden-ring-ad.mjs` (public player count on pickleballtournaments.com, 4 at launch 25 Nov) | New players in the window, ad or not. |
| Leavers, reasons, how soon, plans | `cr-leavers-import.py` from Tyler's CourtReserve membership report (`data/from-tyler-2026-12-09/`), method `matthew/clients/peak-pickleball/cancellation-reasons-2026-12-09.md` | Paid plans only; staff housekeeping, admin/auto cancels and plan switches left out; reasons are staff free text grouped by keyword (approximate). A dated export: drop a newer `MembersReport_*.xlsx` in `data/` and run the importer. |
| Music licence | `leavers-report.mjs` COSTS, from `music-licence-2026-12-09.md` | SESAC $434 for 2026; due again by 1 Jan 2027 at least $455.70; notice to end by about 2 Aug 2027. |

What the report never claims: that an ad brought a sale. CourtReserve can't say who came from an ad, so the club's figures are "joined in the same days".
The nightly pull runs `ads-campaign-pull.mjs` before `numbers-export.mjs`; `numbers-export.mjs` calls `impact.mjs --ads-windows` and reads the leavers snapshot.

## Websites: Claire's "Website needs work" box (built 2026-12-09, BUILD 2026-12-09.6)

Matthew, 9 Dec: Claire ticks "Website needs work" on a Suggested find's **Keep** sheet or **Reject** sheet, or with the switch on a company card. The company
goes in **Websites**, a list on Leads (under Suggested) for Matthew's OWN website-fixing and landing-page outreach. It is NOT Peak business.

- **Keep + ticked:** the card goes on the desk as always (Local advertisers, Hot leads for everyone who sees them) and is also listed in Websites, with a link to the card.
- **Reject + ticked:** rejected as always (never suggested again, never a card, never in Hot leads), but saved in Websites with its name, website guess and where it was seen.
- **Who sees it:** Matthew and Claire only (`webMay()`: the team list Suggested uses), and the Claude Check account, which only looks. Nobody else gets the list, its count or the box:
  the server leaves `data.websites` out of everyone else's data and answers `weblist` / `webtoggle` with 403.
- **Columns:** company, website, marked by, when, kept or rejected, and the hot-lead link if kept. Data: `websites.json` in the desk data, own lock. Code: `api/desk-websites.php`;
  `sgkeep` / `sgreject` take `web: true`; `webtoggle {id, on}` is the card switch; `weblist` is the list.
- **Automated emails (later):** a marked spot sits in the Websites tile and each record has `mail.state = off`. Nothing sends from here, and nothing may until Matthew approves the
  wording. They would go from M.Sharpe@TraversePlatforms.com.

## Undo and My recent decisions in Suggested (built 2026-12-09, BUILD 2026-12-09.8)

Matthew, 9 Dec, for Claire: make it easy to fix mistakes after Keep or Reject (both were final). `desk-suggest.php` sgmine, sgundo, sgedit; in `RESEARCH_OK` and `OUTREACH_OK`.

- **Undo on the toast:** for 10 seconds after every Keep or Reject (`sgundo` from toast, suggest.log `undo`).
- **My recent decisions** (under Suggested, folded): your own Keep and Reject of the last 7 days; an admin (Matthew) sees everyone's with who; Claude Check looks (it also sees
  Suggested now) and changes nothing. A decision is changed only by whoever made it or an admin, and only within 7 days.
  - **Bring back to Suggested** / **Bring back and keep** (a rejected one; suggest.log `reopen`): the remembered name and website are forgotten, so finders may suggest it again; "and keep" opens the Keep sheet.
  - **Undo Keep** (`reopen`): the card comes off the desk with the desk's own Remove row (`leaddel`, history kept, never deleted) and a note saying who undid it; the company is back in Suggested
    with its look-up. Only when Keep made the card (not one already on the desk) and nobody worked it since: any row on the card after Keep that is not Keep's own, the look-up's, a sighting,
    or ours (`sg` marker) counts as work (touch, note, stage, owner, follow-up, tour, desk email, contact change, rename, Don't contact, website), plus a proposal or an Inbox email on it.
    Refused with what happened and who. Keeping it again brings the same card back (`leadback`).
  - **Fix note or Website box** (`edit`): the note (on a kept one her Keep note on the card is replaced), the reject reason (also on the remembered name), "Website needs work" in or out of Websites.
- Websites: `webtoggle` now refuses ticking a card that is off the desk.

**Change terms is Matthew's own login only** since .8 (Matthew: "only you and i need to be able to change terms"): `moreOk`; any other admin gets 403 and no button; J.A.R.V.I.S. as Matthew with `--go` stays.

## Change terms, Finder doubles, Inbox auto-filing (built 2026-12-09, BUILD 2026-12-09.7)

**Change terms** (a proposal's **Change terms** button; Matthew's own login only since .8, and J.A.R.V.I.S. only as Matthew with his words: `php desk.php as "Matthew Sharpe" dealterms --go "<his words>"`).
Changes the price per payment (or each repeating line's price), the months and the start of a proposal or agreement, even with money in or a link out.

- **Why / who asked** is required and kept on the new version (`versions[].change`: why, the line, what it was, how money in was applied); the proposal's history shows it.
- **Money already paid:** "In order" (default) counts it toward the new first payment. If more was paid than the new first payment, pick "Carry the extra into the next payment"
  (Casey's case: the first payment becomes what was paid and the next one is lowered; the total stays). Refused if the extra would cover a whole later payment.
- **A link out:** the SAME link keeps working and shows the new version, with "Updated <date>: <what changed>." on the page. The old text, its views and when it was replaced stay in
  the contract's `vhist`. A page opened before the change cannot sign (it asks them to reload); the signature records the version signed (`signed.v`).
- **Already signed:** it may change too, but must be signed again. The old signature stays in `signedWas`, a signed link is marked `superseded`, and ACH set up for the old terms is stopped.
  QuickBooks invoices made for the old terms are only flagged (`qbStale`, and an alert to Matthew): change them by hand.
- **"Email them the updated agreement"** is off by default. Ticked, it emails the same link with a short note, or a new link when the old one is already signed. Nothing emails while a
  price below the floor waits for Matthew's OK (the link says "being updated" meanwhile). Below-floor prices need his OK as always.

**Finder doubles.** A finder's sighting of a company that already has a live card goes on the card's `seen` and never into Suggested. One-off cleanup: `php desk.php sgdoubles` (lists) /
`--go` (puts each waiting item's sightings on its card and closes it as kept by J.A.R.V.I.S., note "already on the desk").

**Inbox auto-filing (Filed for you).** Run with the bounce check whenever the Inbox is read. It files a reply on a card that has already passed the step it answers: a tour that
happened, a payment that is in, an agreement that is signed, the welcome after the agreement went out. Each one gets an `afile` row, a card note ("... was filed automatically from
the Inbox: <why>") and the **Filed for you** folder (the last 30 days). A calendar answer (Accepted / Declined / Tentative) that marked its tour files itself too. It is only filed
when their own words are a short thanks or yes. Anything else stays in To answer: a question mark, a file, more than 40 words, or words that ask, change, cancel or add something.
Never filed: claimed, put back, Mine, our own team's emails. **Put back** (`inboxunfile`) returns one; it is never filed by itself again. A reply sent from Outlook outside the
desk changes nothing here.

## Autopay is QuickBooks' own; invoice numbers; Win back (built 2026-12-14)

Matthew, 14 Dec: "yes do all three", after Zenith's first API pull was declined by Intuit (reports/autopay-decline-2026-12-14.md).

- **Autopay**: sponsors pay QuickBooks' emailed invoices (a repeating invoice for a plan, one-off ones otherwise; bank and card on) and tick
  Set up autopay on the first one; QuickBooks pays each later one. The desk's own API eCheck pulls (the ACH autopay section above) are off
  behind `deals/ach-api.json` (missing = off; `{"on": true}` on the server turns them back on): no eCheck for anyone, the autopay link shows
  the QuickBooks words, no new sponsor is offered it, the daily config alert is quiet; every record stays. Sponsor-facing words:
  `QB_AUTOPAY_LINE` in desk-qbo.php. `QB_CARD_REST` (false again since 15 Dec: bank only after the deposit; true lets the later invoices take a card).
- **QuickBooks invoices on the proposal** (`dealqbinv`, whoever sees the proposal; never through `php desk.php as`): the sponsor's QuickBooks
  invoices with number, amount, dates, paid / part / unpaid / past due and the payments on each. "Autopay: ask the sponsor / see QuickBooks"
  (the API can't read it). **Make the repeating invoice in QuickBooks** (`dealrecur`, an admin; refused through `as`): for a signed sponsor
  without one (also an agreement of its own's monthly series once its start date is set).
- **Invoice numbers**: Peak uses custom transaction numbers, so every invoice the desk makes gets DocNumber = highest numeric + 1
  (`qbInvoiceNew`, under qbo-doc.lock, once more on error 6140); templates get none (QuickBooks numbers what it makes from them). People see
  the number or "no number yet", never QuickBooks' Id.
- **Win back** (Leads, sponsor side): former sponsors, unowned, for a seller to claim and win back in person. A log row `{"t": "lapsed", "id",
  "why"}` moves a card there and holds when the database is rebuilt from peak-records.json. The Peak email sender reads list 'winback' as an
  ordinary lead, so each Win back card is held on its pick list (`peak-mail-data/picks.json`, `"<id>": "hold: ..."`): never an automatic cold
  email; sellers' own desk emails still work. 14 Dec: the 20 Tyler named (Lapsed per Tyler, 14 Dec).
- Tests: "QuickBooks autopay, invoice numbers, Win back (2026-12-14)" in tests/desk-test.mjs; the QuickBooks stand-in now has custom numbers
  on, preferences, invoice and payment queries and the duplicate-number error. Draft wording for the agreement and the per-deal move-over:
  `drafts/autopay-wording-2026-12-14.md`.

## Bank only, new agreement wording, the two move-overs (2026-12-15)

Matthew, 15 Dec: "Bank only" and "Yes, do all of it".

- **Bank only after the deposit** (the 7 Dec rule back): `QB_CARD_REST` = false in desk-qbo.php. The deposit invoice takes any method; the rest
  of the first payment, the balance and every repeating invoice (a plan's, and an agreement of its own's monthly series, which had card on by
  itself) are ACH only. The autopay page, the pay-link email and the QR line say "by bank transfer (ACH)" with no card.
- **New wording, new agreements only**: the one-page agreement (contracts/sponsorship-agreement-DESK-TEMPLATE.txt) and Scott's full agreement
  (contracts/sponsorship-agreement-FULL-TEMPLATE-2026-12-15.txt) are new template versions on the server; the Sponsorship Terms dated
  15 December 2026 (terms-site/2026-12-15.html in peak-terms-data, contracts/sponsorship-terms-2026-12-15.md; 2.1 only) are `CT_TERMS` and
  the server's `set.terms`. A contract keeps the template version (`tv`) and Terms it was sent with, so signed ones and open links keep their
  words. drafts/autopay-wording-2026-12-14.md has the wording as applied.
- **Making QuickBooks' repeating invoice from the server** (never through `as`, which still refuses `dealrecur`):
  `php desk.php dealrecur <did> --preview` (read only: the customer QuickBooks has, the product, any repeating invoice it already has for
  that customer, and each RecurringTransaction body exactly as it would be sent), `php desk.php dealrecur <did> --go "<Matthew's words>"`
  (makes it as "Matthew Sharpe (server)", his words on pay.rest and in the log), `php desk.php qbrecurlist <did>` (read back). Both the tap
  and the server refuse while QuickBooks already has an active repeating invoice for the same customer (Nathan's by hand included).
- Tests: the dealrecur block of "QuickBooks autopay, invoice numbers, Win back" in tests/desk-test.mjs (preview, words, read back, the
  existing-invoice stop); the QuickBooks stand-in answers RecurringTransaction queries and GET customer.
- 15 Dec, done: Active Nutrition's repeating invoice (QuickBooks Id 10603, 17 × $1,500 every 4 weeks from 6 Jan 2027, ACH only). Lux & Lav's
  is NOT made: the desk links no QuickBooks customer for it (their 2 Dec receipt 1232 is on "Ball, Natalie", company "Elke"); waiting on
  Matthew to say which customer (drafts/autopay-wording-2026-12-14.md, Move-overs).
