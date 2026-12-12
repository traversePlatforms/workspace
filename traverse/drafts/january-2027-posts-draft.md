# Traverse posts, January 2027 (draft)

## 12 Dec 2026 afternoon rework: every offer gets its turn

Matthew, 12 Dec 2026: "In the post calendar for traverse make sure it shifts between the field sales app, website, but also include the other stuff I offer like CRM building, Hiring tool building (what ever you wanna call it) lead generation, dkim email setups. Anything that I offer should have a post and be split between the posts." Also 12 Dec: Traverse posts are **Facebook only** (no Instagram). Later he may post as himself on his personal LinkedIn (not built, not now).

- **Where:** the Traverse Posts app, https://traverseplatforms.com/posts-b7bd0e/ (client "Traverse"), loaded with the editor code. **All drafts, none approved, none scheduled to go out:** approving is Matthew's tap, and nothing can go out anyway until the Traverse Facebook Page is assigned to the Traverse client (the Meta token can't see a Traverse Page yet).
- **Backup before the change:** ~/upload-backups/post-calendar-traverse-state-before-mix-20261212-122351.json (on the server).
- **Slots:** Traverse has no posting days of its own in the app, so the morning's pattern stays: Fri 1 Jan 10:00 am, then Tue / Thu 3:00 pm and Sat 2:00 pm, Mountain, to Sat 30 Jan. 13 dated posts plus the undated relaunch placeholder.
- **Links:** none. The site is paused until the January relaunch (day not set), so every post ends "Send us a message"; the 1 Jan post also gives Traverse's phone, (303) 596-9515.
- **Facebook only:** the manifest now targets `fb` only and carries no Instagram words (the Instagram captions and hashtags below in the history section are no longer used).

### What Traverse offers (only what he really offers; where each came from)

| Offer | What it is | Source |
|---|---|---|
| **Field sales app** (TraverseRoofing, Traverse Lawn & Landscape; also Solar, Pest, Security editions) | Territory sales app: best doors first, quote, sign, deposit, office plan, pipeline | traverse/README.md; traverse/editions/build-editions.cjs; the demo copy's screens; TR-33 quote and agreement kit (memory tr33-quote-agreement-kit) |
| **Websites** | Main site, up to 3/5/7 pages, words written, domain and hosting connected, Google linked, basic SEO | traverse/marketing-site/services-page/src/index.html (public /services/ since 6 Dec) |
| **Landing pages** | One page for one offer or campaign, built from a template with the words you send, phones first | same services page |
| **Email setup** | SPF, DKIM and DMARC on your domain, test send and pass report; no passwords; Google Workspace, Microsoft 365, Zoho and most email tools | same services page; Matthew's "dkim email setups" |
| **Google Business Profile** | New profile or cleanup: services, service area, hours, photos, review link | same services page |
| **CRM building** | A sales desk built around how a business sells: pipeline stages, call/email/text log, follow-ups, tours, contracts signed online, payments | Matthew 12 Dec; built examples: the Peak sponsor desk (shown on /services/ with sample data only) and the Sixfold 365 app |
| **Hiring desk** (applicant tracking built for you) | Applicant queue, call list with follow-ups, interview rounds with seats, source report, self-booking link | Matthew 12 Dec; matthew/hiring-system/HOW-TO.md (memory hiring-desk) |
| **Lead generation** | Lead lists of the businesses you sell to by trade and town with a checked email, outreach written with you and sent from your own address in spaced batches, replies/bounces/bookings logged | Matthew 12 Dec; built examples: the Traverse Prospect Desk (memory traverse-prospect-desk) and the Peak outreach in Outbox (memory peak-outreach-email) |
| **Post calendar** (social posts drafted, you approve each) | Facebook/Instagram drafts, nothing goes out until Approve, any change needs approval again | traverse/post-calendar/README.md; RELAUNCH-2027-01.md section 1 |

### January calendar (Facebook only)

Field sales app 4 posts (+ the 1 Jan overview), websites 2 (main site, landing page), and one each for email setup, CRM building, lead generation, hiring desk, Google Business Profile and the post calendar.

| # | Date (MT) | Offer | First line | Picture | Post id | Change |
|---|---|---|---|---|---|---|
| 1 | Fri 1 Jan, 10:00 am | Everything (overview) | "Traverse builds the sales side of a small business." | 01-traverse-intro: list card "What we build" | pe16bbc61a8 | words + picture new |
| 2 | Tue 5 Jan, 3:00 pm | Field app: TraverseRoofing | "TraverseRoofing puts the doors worth knocking at the top of the list..." | 02-roofing-best-doors (app screen) | p5623178801 | unchanged |
| 3 | Thu 7 Jan, 3:00 pm | Websites | "We build websites for small businesses: your main site..." | 04-websites: list card, websites only | p0814c9c226 | moved from Sat 9; words + picture now websites only |
| 4 | Sat 9 Jan, 2:00 pm | Email setup (SPF, DKIM, DMARC) | "Since February 2024, Gmail has asked every sender to set up SPF or DKIM..." | 16-email-setup: list card | p92287a4b4d | **new** |
| 5 | Tue 12 Jan, 3:00 pm | Field app: Lawn & Landscape | "Traverse Lawn & Landscape shows each lawn's size in square feet..." | 03-lawn-size (app screen) | p3099aa70ad | moved from Thu 7 |
| 6 | Thu 14 Jan, 3:00 pm | CRM building | "We build CRMs around how your business sells..." | 17-crm: sponsor desk board, sample data | p26d45d8ca4 | **new** |
| 7 | Sat 16 Jan, 2:00 pm | Lead generation | "We build lead lists of the businesses you want to sell to..." | 18-lead-lists: list card | p5af0659123 | **new** |
| 8 | Tue 19 Jan, 3:00 pm | Field app: quote at the door | "At the door, build the quote from the house's own size..." | 05-quote-at-the-door (app screen) | p1531dd5d7e | moved from Tue 12 |
| 9 | Thu 21 Jan, 3:00 pm | Hiring desk | "We build hiring desks: applicant tracking for companies that hire often." | 11-hiring-desk (demo mode screen) | p80d2abdce6 | moved from Tue 26; first line now says we build it |
| 10 | Sat 23 Jan, 2:00 pm | Google Business Profile | "We set up your Google Business Profile, or clean up the one you have..." | 07-google-profile: list card | p720dd45b19 | moved from Sat 16 |
| 11 | Tue 26 Jan, 3:00 pm | Field app: plan to phone | "In the office, tick the streets you want worked..." | 08-plan-to-phone (app screens) | p89361efe6d | moved from Tue 19 |
| 12 | Thu 28 Jan, 3:00 pm | Post calendar | "Our post calendar holds your Facebook and Instagram posts as drafts." | 10-post-calendar (app screen) | pdeb8fa7711 | moved from Sat 23 |
| 13 | Sat 30 Jan, 2:00 pm | Landing pages | "A landing page is one page for one offer..." | 15-landing-page: list card | p1265edd0bf | **new** |
| - | No date | Relaunch placeholder | "Our new site is up." | 14-relaunch: list card, new list | p0226055436 | words + picture list updated |

**Removed from January (status Removed, not deleted; "Bring back" on the calendar restores each, e.g. for February):** p08bd76b503 signing and deposit (was Thu 14), pe8cd4640ae aftercare email (was Thu 21), pf9ef4629e2 end-of-day email (was Thu 28), p55d8003d7e one pipeline (was Sat 30). All four are field-app features; they made way for the new offers. Their words, pictures and fact-check stay in the history section below.

### The new and changed posts (Facebook words, exactly as loaded)

**1. Fri 1 Jan: overview** (picture: WHAT WE BUILD / The sales side of a small business. · The field sales app, by trade · Websites and landing pages · Email that lands in inboxes · CRMs and hiring desks · Lead lists and outreach)

> Traverse builds the sales side of a small business.
>
> The field sales app, TraverseRoofing and Traverse Lawn & Landscape, puts the best doors in your area first and keeps every lead, quote and job in one place. We also build websites and landing pages, set up business email so it lands in inboxes, set up Google Business Profiles, build CRMs and hiring desks around how you work, and put together lead lists with the outreach to go with them.
>
> Send us a message, or call (303) 596-9515.

- Alternate hook: "One shop for the app your reps use and everything around it."
- Cut: the old 1 Jan words (field app + "we also build websites..."), now covered by the list. The old map card is kept as out/01-traverse-intro-map.png. Cut "and draft your Facebook posts for you to approve" for length (post 12 covers it).
- Flag: the phone number is here because the brief allowed it; Matthew prefers digital first (8 Nov). Take it out if he'd rather not get calls.

**3. Thu 7 Jan: websites** (picture: WEBSITES / Your main site, written and set up for you. · Home, services and contact · Your domain connected · Google linked · Basic SEO)

> We build websites for small businesses: your main site with home, services and contact, the words written for you, your domain connected, Google linked and basic SEO set up.
>
> You get a fixed price before any work starts, and you keep the files. Send us a message with what you need.

- Cut: "We also set up business email so it lands in inboxes, and your Google Business Profile." (each has its own post now). "Up to 3 pages" (a limit). Prices (may change with the relaunch).

**4. Sat 9 Jan: email setup** (picture: EMAIL SETUP / Email that lands in inboxes. · SPF · DKIM · DMARC · A test send and a pass report)

> Since February 2024, Gmail has asked every sender to set up SPF or DKIM on their domain, and bulk senders to set up all three: SPF, DKIM and DMARC. Yahoo asks the same.
>
> We set all three up on your domain, then do a test send and give you the pass report. No passwords needed. It works with Google Workspace, Microsoft 365, Zoho and most email tools.
>
> Send us a message to get your email set up.

- Alternate hook: "Are your quotes landing in spam?" (a question about the reader's inbox; not used: no evidence for any one reader).
- Cut: "Bulk senders are those sending more than 5,000 a day to Gmail" (true, Google's page; too much detail for the post). Microsoft's Outlook rules for high-volume senders (not checked against a primary source this time, so left out).

**6. Thu 14 Jan: CRM building** (picture: CRM BUILDING / A CRM built around how you sell. + the sponsor desk's board on invented sample data)

> We build CRMs around how your business sells: your stages, your leads, every call, email and text logged on the lead, and the day to follow up, on phone and desktop.
>
> One we built runs sponsorship sales from the first call to a signed contract, with tours booked and payments tracked.
>
> Send us a message with how you sell today.

- Alternate hook: "If your leads live in a spreadsheet and three inboxes, we can build the place they go."
- Cut: "A client has had success with it." (no evidence of results to point to yet; add back only if Matthew says so). Naming the client (never). "Payments every 28 days" (detail of one client's setup).

**7. Sat 16 Jan: lead generation** (picture: LEAD GENERATION / The businesses you sell to, and a way to reach them. · Picked by trade and town · A checked email for each · Outreach sent from your own address · Replies and bookings logged)

> We build lead lists of the businesses you want to sell to, in the trades and towns you pick, with a checked email for each.
>
> Then we write the outreach with you and send it from your own address, spaced out through the day, with every reply, bounce and booking logged.
>
> Send us a message with who you want to reach.

- Alternate hook: "Who should you be emailing this month?"
- Cut: how many companies are on our own list (a headcount; and it would read as self-credit). Where the lists come from (never name data sources). Any reply rate or result (none we can stand behind).

**9. Thu 21 Jan: hiring desk** (picture unchanged: HIRING DESK / Every applicant, from the first call to the first day.)

> We build hiring desks: applicant tracking for companies that hire often. Every applicant in one place, a queue to process, a call list with follow-ups, interview rounds with set seats, and reports by job board. Applicants pick their own interview time from a booking link.
>
> Send us a message if you're hiring.

- Changed from the morning: opens with "We build hiring desks: applicant tracking..." so it reads as something we build for them; a message line added.

**13. Sat 30 Jan: landing pages** (picture: LANDING PAGE / One page for one offer. · Built for phones first · Made from the words you send · One offer or campaign)

> A landing page is one page for one offer: a seasonal deal, an ad campaign or a new service. We build it for phones first, from the words you send.
>
> Send us a message with the offer.

- Cut: "Ready in about 2 days" (a time promise; on the services page, but it's a limit-style claim). "Connected to your domain" (not stated for landing pages on the services page).

**Relaunch placeholder (no date)** (picture: NEW SITE / The new Traverse site is up. · The field sales app, by trade · Websites, email and Google setup · CRMs and hiring desks · Lead lists and outreach)

> Our new site is up. It covers the field sales app by trade, websites and landing pages, business email and Google setup, the CRMs and hiring desks we build, and lead generation.
>
> Have a look: [ADD LINK: traverseplatforms.com, on relaunch day only]

- Fixed: the Facebook words had a stray line ("Link added to the Facebook caption...") where the link should go. "Built for small crews" taken off the picture (close to a headcount). Before approving: set the date, put the link in, take out anything that didn't make the site.

Unchanged words (posts 2, 5, 8, 10, 11, 12): as in the history section below, Facebook version.

### Pictures

- No AI pictures. Real app screens on made-up data (posts 2, 5, 8, 9, 11, 12, and the CRM board on post 6), or words-only cards in the Traverse look (1, 3, 4, 7, 10, 13, relaunch).
- **Would be better with a real picture (his call, none needed to approve):** 4 email setup (a real pass report screen from a test domain), 7 lead generation (no real prospect screen can be used: it shows real company names), 13 landing page (a sample landing page on made-up content). The other list cards follow the 04/07 cards he already has.
- Post 6's board: `src/crm-board.png`, cropped from the services page's sponsor desk sample shot (traverse/marketing-site/services-page/src/img/peak-desk-desktop.webp, made by matthew/peak-pickleball-sponsorship/tests/portfolio-shots.mjs on invented data). Cropped below the top bar so the desk's name and the client's name don't show; the "Called" column dropped (its card said "no answer"); four sample dates (late Nov / 1 Dec) painted out so the picture doesn't date.
- Cards: `node traverse/drafts/january-2027-posts/build-cards.mjs [name-prefix]` -> out/.

### Fact-check log (rework)

**Verified:**
- Gmail: "Starting February 1, 2024, all email senders who send email to Gmail accounts must meet the requirements"; all senders "SPF or DKIM"; bulk senders (more than 5,000 messages a day to Gmail accounts) "SPF, DKIM, and DMARC". Google Workspace Admin Help, Email sender guidelines, https://support.google.com/a/answer/81126 (read 12 Dec 2026).
- Yahoo: all senders "Implement SPF or DKIM at a minimum"; bulk senders "Implement both SPF & DKIM" and "Publish a valid DMARC policy with at least p=none". Yahoo Sender Hub best practices, https://senders.yahooinc.com/best-practices/ (read 12 Dec 2026). Yahoo's page gives no start date, so the post dates only Gmail's rule and says "Yahoo asks the same" without a date.
- Email setup: SPF, DKIM, DMARC, test send and pass report, no passwords, Google Workspace / Microsoft 365 / Zoho / most email tools: services page.
- Websites: home, services, contact; words written; domain connected; Google linked; basic SEO; fixed price before work; you keep the files: services page.
- Landing page: one page for one offer or campaign, from the words you send, phones first: services page.
- CRM: stages, call / email / text / LinkedIn / meeting logged on each lead, follow-up day, tours, phone and desktop: the sponsor desk's sample screens; signed contracts and payments: RELAUNCH-2027-01.md section 1 ("leads, proposals, online contracts and signing, payments every 28 days, ACH").
- Lead generation: lists by trade and town with checked emails, sends from the client's own address in spaced hourly batches, replies / bounces / bookings logged: memory traverse-prospect-desk (per-trade templates, verified addresses, bounce log) and peak-outreach-email (sends from the client's own shared mailbox, hourly batches in business hours, stop on reply / bounce, bookings on the desk).
- Hiring desk: as in the morning log (HOW-TO.md).

**Corrected while drafting:**
- CRM post: "A client has had success with it" taken out; no evidence of an outcome.
- Websites post: email and Google split into their own posts.

**Unresolved (his call):**
- Whether the CRM, hiring desk, lead generation and post calendar get prices or pages on the relaunched site (RELAUNCH-2027-01.md section 1). The posts name no price and no sign-up.
- Google review replies, automated customer emails ("coming soon" on the services page), the design studio and site stats: left out of January. Review replies and automated customer emails are built but their public status is still open; the other two aren't offered on any page. Add a post for any he says is on sale.
- The Traverse Facebook Page still has to be assigned to the Traverse client before anything can be approved.

---

## History: the 12 Dec morning version (superseded where the rework above differs)

Kept for the unchanged posts' words, the removed posts' words, the cut lines and the original fact-check log. Instagram lines no longer apply (Facebook only).


Matthew, 12 Dec 2026: "Lets go ahead and create a posts for the post calendar starting with Janurary 1st as the start date. We will start pushing traverse again this month."

- **Where:** the Traverse Posts app, https://traverseplatforms.com/posts-b7bd0e/ (client "Traverse"). 14 drafts loaded 12 Dec 2026 with the editor code: 13 dated (Fri 1 Jan, then Tue / Thu / Sat to Sat 30 Jan) and 1 relaunch placeholder with no date. **None approved. Approving is Matthew's tap.**
- **Nothing can post yet anyway:** the Traverse calendar has no Facebook Page and no Instagram account assigned (the list shows "No Facebook Page is assigned to Traverse yet", "No Instagram account is assigned"). The Traverse Platforms Page (1405686169302553) has to be assigned to the Traverse client in Clients before any of these can be approved. Instagram: no Traverse Instagram account was found in the notes.
- **Times:** Traverse had no posting days set, so I used the Tue / Thu / Sat pattern at the times the other calendars use: weekdays 3:00 pm, Saturdays 2:00 pm, Mountain. Fri 1 Jan at 10:00 am.
- **Links:** no post links to traverseplatforms.com: the site is paused until the January relaunch, day not set. CTAs are "send us a message" (Facebook) / "send us a DM" (Instagram). Which posts need a link added later is in the table and in each post's note on the calendar. The calendar has no first-comment option for Facebook (only LinkedIn, Surge only), so a link goes in the Facebook caption.
- **Pictures:** 1080 x 1350, built by `build-cards.mjs` in the Traverse Facebook-kit look (navy grid, the mark, Familjen Grotesk). Each carries a real app screen on made-up data, or a short list for the services. No prices, dates, seasons or web address on any picture. Files: `traverse/drafts/january-2027-posts/out/`; crops in `src/`; how they were made in `crop-shots.py`.
- **Voice:** plain and short; no hype, no headcounts or limits, no self-credit, no why-it-matters line. The assistant is not named anywhere.

| # | Date (MT) | Topic | Picture | Post id | Link to add after the relaunch |
|---|---|---|---|---|---|
| 1 | Fri 1 Jan, 10:00 am | What Traverse is (field app + services) | 01-traverse-intro: map and a house card (computer) | pe16bbc61a8 | Home page |
| 2 | Tue 5 Jan, 3:00 pm | Roofing: best doors first, each says why | 02-roofing-best-doors: the phone list with hail, wind, built, roof size | p5623178801 | Roofing edition page |
| 3 | Thu 7 Jan, 3:00 pm | Lawn & Landscape: lawn size on the photo | 03-lawn-size: the lawn shaded inside the property line | p3099aa70ad | Lawn edition page |
| 4 | Sat 9 Jan, 2:00 pm | Websites, email, Google setup | 04-websites: list card | p0814c9c226 | **Services page (needs it most)** |
| 5 | Tue 12 Jan, 3:00 pm | Quote at the door, Good / Better / Best | 05-quote-at-the-door: Build a quote (phone) | p1531dd5d7e | Demo booking |
| 6 | Thu 14 Jan, 3:00 pm | Homeowner signs, deposit on the job | 06-sign-and-deposit: Sign + Deposit and form (two phones) | p08bd76b503 | Demo booking |
| 7 | Sat 16 Jan, 2:00 pm | Google Business Profile setup | 07-google-profile: list card | p720dd45b19 | **Services page (needs it most)** |
| 8 | Tue 19 Jan, 3:00 pm | Tick a street, it's on the rep's phone | 08-plan-to-phone: Plan (computer) + Assigned (phone) | p89361efe6d | Demo booking |
| 9 | Thu 21 Jan, 3:00 pm | Aftercare email after a job is done | 09-aftercare-email: Customer emails setup (computer) | pe8cd4640ae | Demo booking or services |
| 10 | Sat 23 Jan, 2:00 pm | Post calendar (new product) | 10-post-calendar: the Approve screen (phone) | pdeb8fa7711 | Its page, if it gets one |
| 11 | Tue 26 Jan, 3:00 pm | Hiring desk (new product) | 11-hiring-desk: the dashboard (demo mode) | p80d2abdce6 | Its page, if it gets one |
| 12 | Thu 28 Jan, 3:00 pm | End-of-day email | 12-end-of-day: the email preview | pf9ef4629e2 | Demo booking |
| 13 | Sat 30 Jan, 2:00 pm | Every lead in one pipeline | 13-one-pipeline: Pipeline (computer) | p55d8003d7e | Demo booking |
| 14 | **No date** | Relaunch announcement (placeholder) | 14-relaunch: list card | p0226055436 | **Home page, required: the post is the link** |

If the relaunch lands mid-month, the posts after it can carry links; the ones before it go out as they are. Post 14 has an [ADD] line for whichever products go public; fill it and set the date before approving.

---

## The posts

Facebook and Instagram carry the same words. Instagram swaps "send us a message" for "send us a DM" and adds the hashtags shown.

### 1. Fri 1 Jan: what Traverse is
**Picture words:** TERRITORY SALES PLATFORM / Stop guessing. Work the real territory.

> Traverse is a territory sales app for field-service companies. Every property in your area comes with the facts that matter to your trade, and the best ones come up first. Reps work them on their phones, and the office sees every lead, quote and job in one place.
>
> We also build websites and set up business email and Google profiles for small businesses.
>
> Send us a message if you want to see it on your own area.

IG: #fieldsales #doortodoorsales #roofing #lawncare

**Alternate hooks:**
- "Traverse is a sales app for roofing and lawn crews, and a small shop that builds websites."
- "New year, same question: which doors are worth the knock?" (seasonal; caption only)

**Lines cut:**
- "Built for a crew of one to ten." Cut: a headcount/limit; Matthew cuts those.
- "Every plan comes with every feature." Cut: plans are being redone for the relaunch; true of the old pricing page only.
- "7-day free trial." Cut: true today (Stripe live), but pricing may change with the relaunch; add back once the relaunch pricing is set.

### 2. Tue 5 Jan: roofing
**Picture words:** TRAVERSEROOFING / Best doors first. Each one says why.

> TraverseRoofing puts the doors worth knocking at the top of the list, and each one says why: the hail size and date, the wind, the year it was built, the roof's size in squares, and whether it has been re-roofed since.
>
> Send us a message to see it on your own area.

IG: #roofing #roofingcontractor #roofingsales #doortodoorsales

**Alternate hooks:**
- "Hail on 22 June, built in 2004, no re-roof since. That's a door worth knocking." (the screen's made-up house; reads as real data, so not used)
- "Know which roofs took the hail before you leave the truck."

**Lines cut:**
- "Live radar and storm alerts for your towns." Cut for length; true (demo scene 11). A later storm post can use it.
- Where the hail data comes from. Cut: never name data sources in public copy.

### 3. Thu 7 Jan: lawn
**Picture words:** LAWN & LANDSCAPE / The lawn's size, before you knock.

> Traverse Lawn & Landscape shows each lawn's size in square feet, shaded on the photo inside the property line. The card also flags trees close to the house.
>
> Send us a message to see it on your own area.

IG: #lawncare #lawncarebusiness #landscaping #fieldsales

**Alternate hooks:**
- "Price the lawn from the truck."
- "Every lawn on the street, measured."

**Lines cut:**
- "so you can price it before you knock" (after "property line"). Cut: the why-it-matters clause; the picture says "before you knock".
- "The town's watering days are on the card." Cut: shown for the demo town; not checked for every town.
- Any line about a lawn company using it. Never: proof wording rule.

### 4. Sat 9 Jan: websites
**Picture words:** WEBSITES / Websites, email and Google setup for small businesses. (Landing pages · Small business websites · Email that lands in inboxes · Google Business Profile)

> We build websites for small businesses: a landing page for one offer, or your main site with the words written for you, your domain connected and Google linked.
>
> We also set up business email so it lands in inboxes, and your Google Business Profile.
>
> You get a fixed price before any work starts. Send us a message with what you need.

IG: #smallbusiness #websitedesign #smallbusinessmarketing

**Alternate hooks:**
- "Need a website that's done in days, not months?" (the "about 2 days" is for landing pages only; check before using)
- "Your website, your email and your Google listing, set up together."

**Lines cut:**
- "Landing pages from $50, websites from $150." Cut: prices may change with the relaunch, and a price on a post outlives the price.
- "Up to 3 pages." Cut: a limit.
- "You keep the files." Could go back in; it's on the services page.

### 5. Tue 12 Jan: quote at the door
**Picture words:** AT THE DOOR / Quote from the house's own size, at your prices.

> At the door, build the quote from the house's own size at your own prices. Good, Better and Best side by side, with add-ons ticked or left off. Text or email it from your phone, or save it for the office.

IG: #roofing #roofingsales #fieldsales #doortodoorsales

**Alternate hooks:**
- "Three prices, one tap, standing on the porch."

**Lines cut:**
- "No more driving back to measure." Cut: a claim about the customer's day, and a reassurance line.

### 6. Thu 14 Jan: signing and deposit
**Picture words:** AT THE DOOR / They sign on their phone. The deposit goes on the job.

> When they say yes, the homeowner reads the agreement and signs on their phone. Mark the deposit taken by card, cash, check or the app they pay with, and send the form. Or leave it for the office to finish.

IG: #fieldsales #doortodoorsales #roofing #lawncare

**Alternate hooks:**
- "Yes at the door, signed at the door."

**Lines cut:**
- "Take card payments at the door." Cut: paying on the homeowner's own phone needs the company's Square or Stripe connected; "mark the deposit taken" is true either way.

### 7. Sat 16 Jan: Google Business Profile
**Picture words:** GOOGLE BUSINESS PROFILE / Your Google profile, set up right. (Services and service area · Hours and photos · A review link for your customers)

> We set up your Google Business Profile, or clean up the one you have: your services, service area, hours, photos and a review link to send customers.
>
> Send us a message to get started.

IG: #googlebusinessprofile #smallbusiness #localbusiness

**Alternate hooks:**
- "When someone searches for you, what do they find?"

**Lines cut:**
- "Drafted replies to your Google reviews; you approve each one." Cut: review replies are built (Peak) but whether they're a public product is still open (RELAUNCH-2027-01.md section 1). Add back once he decides.
- "Get more reviews." Cut: an outcome claim.
- "set up and kept tidy" (first picture line). Cut: the service is a one-time set-up or clean-up, not upkeep.

### 8. Tue 19 Jan: plan to phone
**Picture words:** PLAN / Tick a street. It's on your rep's phone.

> In the office, tick the streets you want worked and assign them to a rep. The houses are on the rep's phone, tagged for them, before they leave the lot.

IG: #fieldsales #doortodoorsales #salesteam #roofing

**Alternate hooks:**
- "Monday's streets, on every phone by 8." (a time claim; not used)

**Lines cut:**
- "No more paper maps." Cut: definition by contrast.

### 9. Thu 21 Jan: aftercare email
**Picture words:** CUSTOMER EMAILS / Job marked done. The thank-you goes out.

> Mark a job done and your aftercare email goes to the customer at the time you set, with a line asking for a Google review if you want one. Write the words once for each service.

IG: #smallbusiness #fieldservice #customerservice #lawncare

**Alternate hooks:**
- "The thank-you email you keep meaning to send."

**Lines cut:**
- "Welcome emails, birthday emails and win-backs, approved before they run." Cut: that's the separate automated-customer-emails service, still "coming soon" on the services page. Add when it launches.
- "Google does not allow discounts for reviews, so the line is the same for everyone." Cut: true (the screen says it) but a reassurance line.

### 10. Sat 23 Jan: post calendar
**Picture words:** POST CALENDAR / Nothing posts until you tap Approve.

> Our post calendar holds your Facebook and Instagram posts as drafts. Each one goes out only after you tap Approve. Change a post and it needs approving again.

IG: #smallbusinessmarketing #socialmediamarketing #smallbusiness

**Alternate hooks:**
- "We write your posts. You tap Approve."  (only if writing posts becomes part of the offer; his call)

**Lines cut:**
- "It does your newsletter too." Cut: newsletters on the calendar are new (12 Dec) and Sixfold-only so far.
- "Videos go out as Reels." Cut for length; true.

### 11. Tue 26 Jan: hiring desk
**Picture words:** HIRING DESK / Every applicant, from the first call to the first day.

> Our hiring desk keeps every applicant in one place: a queue to process, a call list with follow-ups, interview rounds with set seats, and reports by job board. Applicants pick their own interview time from a booking link.

IG: #hiring #recruiting #smallbusiness

**Alternate hooks:**
- "Hiring a sales team? Every applicant, one desk."

**Lines cut:**
- "Texts and emails go out on their own." Cut: not true yet. The desk writes every email and text to an outbox; nothing is sent (HOW-TO.md).
- "Resumes read for you." Cut: true (plain rules, no AI) but too much for one post.

### 12. Thu 28 Jan: end-of-day email
**Picture words:** END OF DAY / A picture of the day, by email, every night.

> Every night the app emails a picture of the day: money in, jobs booked, jobs done and estimates sent, with the week and the month below.

IG: #smallbusiness #fieldservice #roofing #lawncare

**Alternate hooks:**
- "Know how the day went without opening the app."

**Lines cut:**
- "At 8 pm." Cut: that's Sixfold's setting; not checked as the same everywhere.

### 13. Sat 30 Jan: pipeline
**Picture words:** THE OFFICE / Every lead in one pipeline.

> Every lead goes into one pipeline, whether it came from the door, a phone call, your website or a Facebook lead ad. Log each call, set the day to call back, and see which ones turn into jobs.

IG: #fieldsales #salespipeline #roofing #lawncare

**Alternate hooks:**
- "Where did this week's jobs come from?"

**Lines cut:**
- "Connect your Facebook lead ads in a few clicks." Cut: "a few clicks" not measured.

### 14. No date: relaunch placeholder
**Picture words:** NEW SITE / The new Traverse site is up. (The field app, by trade · Websites and email · Google setup · Built for small crews)

> Our new site is up. It covers the field app by trade, and the websites, email and Google setup we build for small businesses. [ADD: the other products going public, once decided.]
>
> Have a look: [ADD LINK: traverseplatforms.com, on relaunch day only]

IG ends "Link in bio." + #smallbusiness #fieldsales #websitedesign

**Before approving:** set the date (relaunch day), fill the [ADD] line, put the link in the Facebook caption and the Instagram bio. The picture lists only what was public before the pause; if the relaunch adds products to the picture, change the list in build-cards.mjs, rebuild and `pc.mjs answer p0226055436 --image out/14-relaunch.png`.

**Lines cut:**
- "Built for small crews" on the picture is close to a headcount; it names no number. Cut it from the picture if he reads it as one.

---

## Fact-check log

Checked against the code, the app's own screens and the docs, 12 Dec 2026.

**Verified (first-party: the app's screens or docs):**
- Best first, each door says why; hail size and date, wind, year built, roof in squares, re-roof: the Roofing edition's own list and house card (demo scenes 2 and 4; `traverse/marketing-site/site-src/shots/phone-door.png`).
- Lawn size in sq ft, shaded on the photo inside the property line; trees near the house: the Lawn & Landscape card (demo scene 5; the "Trees against house" / "Some trees within 30 ft" tags). Customer-facing edition name "Traverse Lawn & Landscape": `traverse/editions/build-editions.cjs` line 85.
- Good / Better / Best from the house's own size at the company's prices, add-ons, text / email / save the quote: demo scenes 12 and 15 (Build a quote screen: "Text the quote", "Email the quote", "Save the quote").
- Homeowner signs on their phone; deposit marked by Card (Square), Cash, Zelle, Venmo, Cash App, PayPal, Check, Other; Send the form; the office can take it on instead: demo scenes 13 to 15 and the dry-run README's notes.
- Tick a street, assign to a rep, on their phone tagged "Assigned to you": demo scenes 9 and 10.
- Aftercare after a job: sent the set hours after Done, words per service, optional Google review line: the Customer emails setup screen (demo copy, raw still scene-22; picture 9).
- End-of-day email with money in, jobs booked, jobs done, estimates sent, this week and this month: demo scene 20.
- Pipeline; lead sources door ("At the property"), phone calls, website, Facebook lead ads, imported lists; call outcomes; call-back day; "which houses turn into jobs": the Stats and Pipeline screens (demo scenes 17 and 19; `site-src/shots/stats-desktop.png`).
- Websites, email (SPF, DKIM, DMARC), Google Business Profile, "we write the words, connect your domain ... link Google", fixed price before work starts: `traverse/marketing-site/services-page/src/index.html`.
- Post calendar: drafts, approve per post, any change drops the approval, Facebook + Instagram: `traverse/post-calendar/README.md`.
- Hiring desk: process queue, call list with follow-up rules, rounds with weekly slots and seats, Source report, booking links where applicants pick their time: `matthew/hiring-system/HOW-TO.md`.

**Corrected while drafting:**
- "Take card payments at the door" became "mark the deposit taken": card on the homeowner's phone needs Square or Stripe connected.
- "Texts and emails go out on their own" (hiring desk) cut: the desk sends nothing yet.
- First draft linked to the site; all links taken out (site paused).

**Pictures: what's on them and where it came from:**
- Pictures 1-3, 5, 6, 8, 9, 12, 13: the ONE local demo copy from 8 Nov 2026 (`traverse/videos/tools/out/demo-universal/raw/`, the same screens as the published demo video): made-up company Example Co, 555 numbers, example.com emails, made-up people (Taylor Brooks, Morgan Ellis, Alex Rivera), homeowner names hidden, real streets and house numbers swapped for made-up ones by `mask-demo.mjs`. The aerial photos and the hail and wind figures are the real ones for the area under the made-up addresses, exactly as in the demo video. Picture 12's date was painted out.
- Picture 10: the post calendar's own UI test on a throwaway local site (`test/pc-ui-test.mjs`); the test client's name is cropped off and the date on the Approve button painted over with "Approve". (The UI test ended with an error after its screenshots, at line 337, "Cannot read properties of undefined (reading 'length')", in a later step; not looked into, and nothing of it is in the picture.)
- Picture 11: the Hiring desk's demo mode (invented applicants; `matthew/hiring-system/tests/hiring-cai5-demo-desktop-demo-dashboard.png`), cropped below the top bar so the location name doesn't show.
- No client name or logo, no real customer, no AI picture, no price, date or season in the picture words, no web address.

**Unresolved (his call):**
- Traverse has no Facebook Page or Instagram assigned in its calendar; none can be approved until the Page is assigned (and an Instagram account, or the posts switched to Facebook only).
- Whether the post calendar and hiring desk are public products, services or add-ons (RELAUNCH-2027-01.md section 1). Posts 10 and 11 describe them without a price or a sign-up.
- The relaunch day, which sets which posts can carry a link.
- Times: 3:00 pm weekdays / 2:00 pm Saturdays copied from the other calendars; Traverse has no posting days of its own.
