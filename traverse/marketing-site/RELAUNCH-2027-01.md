# Traverse site relaunch, January 2027

Matthew, 12 Dec 2026: "put the traverse site back up in january. We will make some changes and relaunch it as a final product now that we are adding more services and such."

The site has been paused since 10 Dec (503 "We'll be back soon" on the home page, services, editions, demo and start; legal pages, Find my app and every app stay up). It comes back only on Matthew's word, on a day he picks, after he approves the changes below. Traverse posts start 1 Jan 2027, so the relaunch should land on or before the first post that links to the site.

## 17 Dec 2026: SITE REOPENED, with a portfolio page (Matthew: "open up traverse platforms. Add any more portfolio stuff that we have built out")

Reopened early on his word (the January plan below is superseded for the reopening; the open items stay open). Done the same day:
- [x] **/work/** (new, linked as "Work" in the homepage and editions nav and "Our work" in the footer, and from /services/): hiring desk, sponsor desk with online contracts and payments, marketing calendar, email automations (HTML sample screen), the field app, numbers and the end-of-day email; cards for quotes signed online, review replies, design studio, QR codes and digital business cards, website visitor stats, staff home screen, built-in assistant, prospect desk, online checkout; websites (traverseplatforms.com, a lawn care company with name and logo blurred, surgeftw.com). Source traverse/marketing-site/work-page/ (build-work.cjs, shots.mjs, make-og.cjs, blur-lawn.cjs).
- [x] Clients by TYPE only (Matthew 17 Dec): /services/ no longer names the club or the lawn company; build guards refuse client, staff and internal names on both pages.
- [x] Screenshots: throwaway app copies on made-up data only; each picture is checked for client/staff/internal words before it is saved.
- [x] Cookie-free site stats on /work/ and (newly) /services/; /work/ in sitemap.xml and the root .htaccess indexable list; title, description, share image.
- [x] The SITE PAUSED block removed from the root .htaccess; every public page answers 200; apps keep noindex; demo booking slots answer.
- Still open: the assistant's public name (described generically on the site, no name); everything marked (M) below.

Status key: [ ] open · [~] in progress · [x] done · (M) = Matthew's call

---

## 1. What the site sells (decide first)

Today the site is two separate things:
- **traverseplatforms.com home page:** the Traverse field app ("Stop guessing. Work the real territory."): properties, phones, office, appointments, pipeline, admin; editions by trade; pricing; demo booking.
- **/services/ (public since 6 Dec):** websites, email and Google setup for small businesses: landing page, small business website, email that lands in inboxes, Google Business Profile, automated customer emails; recent work; contact form.

Built since the site went up. **Matthew 12 Dec: all of these go on the site** ("I think all of those are fine but we might have to relabel jarvis for outside sales"). Still open per item: product, service or add-on, and the price line.
- [ ] (M) **Automated customer emails / retention** (the Outbox automations build: welcome, birthday, win-back journeys; the Patch replica). Already a line on /services/.
- [ ] (M) **Hiring desk** (applicant tracking, call hub, rounds, templates, questionnaire; built for Surge first). Product, service, or not public yet?
- [ ] (M) **Sponsor desk** (the Peak build: leads, proposals, online contracts and signing, payments every 28 days, ACH). Shown on /services/ as recent work with sample data only.
- [ ] (M) **Posts approval calendar** (drafts, approve-to-publish, Facebook/Instagram, newsletters now too).
- [ ] (M) **Google review replies** (drafts, a person approves each).
- [ ] (M) **Design studio** (graphics from a brand kit).
- [ ] (M) **The in-app assistant** (J.A.R.V.I.S. inside each app). **Needs a new name for outside sales** (Matthew 12 Dec). J.A.R.V.I.S. is a Marvel character name, so a public product needs its own name, cleared with a trademark search before it goes on the site. Internally it can stay J.A.R.V.I.S. **Picked: Waypost** (Matthew 12 Dec, after asking about Waypoint, which is crowded: 217 results, 16 live in software). Still to do before it goes public: a trademark attorney's clearance, and check the domain and app-store names.
- [ ] (M) **Site stats** (cookie-free visitor numbers) as part of the website service.
- [ ] (M) **Editions:** which trades are public (Roofing, Yards/lawn, Solar, Pest, Security, Solar exit). Go-to-market note says lawn and roofing first.

## 2. Site structure

- [ ] (M) One site with two halves (the field app + services), or the services as the front door with the app as one product among them?
- [~] Navigation that reaches every product and service in one tap (Work and Services in the homepage nav, 17 Dec).
- [ ] Home page headline and first screen rewritten for the chosen structure.
- [ ] A page per product or service that's going public (what it does, who it's for, starting price or "ask", one real screenshot).
- [ ] Pricing: field app pricing (7-day trial, Stripe live) and services starting prices on one consistent pricing page, or kept on each page (M).
- [ ] Contact: one "Talk to us" that routes by what they want (demo of the app vs a website or service quote).

## 3. Proof and examples

- [x] Recent work: on /work/ since 17 Dec (clients by type only; surgeftw.com the one named site).
- [ ] Proof wording rule: "a client has had success"; never lawn-trade proof (proof-wording note).
- [ ] No client logos or names without their written OK.
- [x] Screenshots: real app screens with made-up data only (work-page/shots.mjs).

## 4. Rules the copy has to follow

- [ ] Never name data sources on the website (prospect emails may).
- [ ] Every factual claim traceable; fact-check log kept with the copy.
- [ ] Phone (303) 596-9515 is Traverse only.
- [ ] Signed Matthew Sharpe / Traverse; no Surge or Horizon branding.

## 5. Technical, before it goes back up

- [ ] Copy and design changes built in traverse/marketing-site and reviewed by Matthew on a private preview first.
- [ ] Legal pages current with the new services (privacy: QuickBooks/Intuit and Google already in; add anything new the services collect).
- [ ] Demo booking (/demo/) and Start (/start/) still work end to end.
- [x] Site stats on every new page (cookie-free; /work/ and /services/ since 17 Dec).
- [ ] sitemap.xml and page titles/descriptions for the new pages; Search Console re-check after launch.
- [ ] Open graph images for the new pages.
- [x] The "SITE PAUSED" block removed 17 Dec (by hand, not open-site.sh, which is the October launch script); every page checked 200.
- [ ] Old /services-8ff344/ private URL still redirects to /services/.

## 6. Launch day

- [ ] (M) Pick the day (on or before the first Traverse post that links to the site).
- [ ] (M) Final approval of the preview.
- [ ] Take the 503 off, check every page, check the demo form, check site stats count visits.
- [ ] Traverse Facebook Page info updated to match (Matthew may edit info; posts still need his go).

---

Open questions for Matthew are every (M) above. Started 12 Dec 2026.

## Assistant name shortlist (USPTO search, 12 Dec 2026)

**Matthew picked Waypost (12 Dec).**

Searched tmsearch.uspto.gov (federal register only) for each word; counted LIVE marks containing it, and those in software classes 9 or 42.

| Name | What it is | Live marks with the word | In software (9/42) |
|---|---|---|---|
| Trigpoint | the survey marker on high ground you take bearings from | 0 | 0 |
| Rangepole | the striped pole a surveyor holds up to sight on | 0 | 0 |
| Flagline | the line of flags that marks a boundary in the field | 1 | 0 |
| Trailmark | the blaze that marks the trail | 7 | 1 (TRAILMARK BANK, a bank) |
| Waypost | a signpost on the way | 3 | 1 (0xBF, Inc., class 9) |

Ruled out (crowded in software): Scout, Waypoint (217 results; 16 live in classes 9/42, rechecked 12 Dec), Wayfinder, Lookout, Datum, Cairn, Lodestar, Waymark, Benchmark, Bearing, Sextant, Outrider, Plumbline, Backsight, Fieldnote, Fieldmate.

Not covered: state registrations, unregistered (common-law) use, domains, app-store names. A trademark attorney's clearance before it goes on the site.
