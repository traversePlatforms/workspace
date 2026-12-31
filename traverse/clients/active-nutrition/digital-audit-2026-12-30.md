# Active Nutrition: digital presence audit (30 Dec 2026)

**Status:**
- Working notes for Matthew; not for the client as written.
- Runs under Traverse (Matthew, 31 Dec 2026).

**About the business:**
- Owner: Angelica Camuñez. That's the website's spelling; Matthew had "Anjelica".
- A Peak sponsor (desk card c92f13dc45, Bria's).

All checks were done on 30 Dec 2026, from public pages only. Nobody looked up the owner personally and nobody contacted the business.

## Summary

The website is new (built 22–23 Sep 2026), finished-looking and set up for phones, but it has none of the local-search basics:
- no street address;
- no hours;
- no analytics.

It never came up in any search tried, not even for its own name.

The strongest thing they have is a Google listing with about 105–109 ratings, averaging around 4.7–4.9. It sits under a different name, "Active Nutrition Protein Smoothie Bar". The site doesn't use it: the Contact page shows "Review coming soon" placeholders instead.

## Website: activenutritioncos.com

- **Built on:**
  - WordPress with Elementor Pro and the Hello Elementor theme.
  - The footer credits "Sweet Brand Studio, © 2026".
  - Nothing has changed since 23 Sep.
- **Pages:**
  - Home, About Us, Services & Menu, Contact.
  - HTTPS works, and www and http both redirect.
- **WordPress leftovers still live:**
  - /sample-page/ and the "Hello world" post, which still has an open comment form.
  - /readme.html.
  - The admin username is visible at /author/ and /wp-json/wp/v2/users.
- **Search basics:**
  - No meta descriptions and no Open Graph tags.
  - Two H1s on the home page.
  - "Loaded tea" isn't used anywhere; the site says "energy teas" and "lit teas".
- **Address, phone and hours:**
  - Phone (719) 645-8079 is the same everywhere.
  - **No street address and no hours on any page.**
  - The structured data has only the name, phone and city.
- **Menu (/services-menu/):**
  - Full menu with prices.
  - The Large combo line is garbled: "20oz tea and 32oz shake 20oz shake and 32oz tea $15".
  - Bowls and waffles have no prices.
- **Ordering:** phone only. Every button is a call link, and there's no online ordering.
- **Tracking:** none. No GA4, Tag Manager or Meta Pixel.
- **Speed:**
  - The menu page is about 6.4 MB. Most of that is two PNG photos (2.65 MB and 1.86 MB).
  - The logo PNG is 789 KB and loads on every page.
- **Facebook link:** it's a share link, not the page itself.
- **Claims to review:**
  - "Independent Herbalife distributor".
  - "Fat Burner", "Metabolism Booster" and "Allergy Aid" add-ons.
  - A "10-Day Weight Loss Challenge" where people "can win money for losing weight".

  These are worth checking against Herbalife's distributor rules and the FTC before any advertising push.

## Google and listings

**Google:** a place exists, "Active Nutrition Protein Smoothie Bar". Its rating, categories, website field and owner access couldn't be seen, because Google blocks automated checks.

**Restaurantji** (updated 29 Nov 2026):
- 3609 Austin Bluffs Pkwy Suite 18, 80918.
- Hours Mon–Fri 7–4, Sat 8–12, Sun 9–1.
- 4.7 from 109 ratings; a search snapshot said 4.9 from 104.
- No website listed.

**Atly:** score 8.9, and #3 on its "healthy smoothies in Colorado Springs" list.

**Name used:** three versions.

| Where | Name |
|---|---|
| Website | Active Nutrition |
| Google and directories | Active Nutrition Protein Smoothie Bar |
| Facebook | Active Nutrition Protein Bar |

**Not checked:**
- Yelp (blocked).
- DoorDash (blocked).
- Apple Maps (not tried).
- Uber Eats and Grubhub (none found).

**Update 31 Dec (Matthew's own Google search, screenshots):**
- 4.7 stars from 126 Google reviews; category "Juice shop"; $10–20; hours as Restaurantji lists them.
- **No website on the listing** ("Add missing information: Add website").
- **"Own this business?" is shown.** Correction 31 Dec: that link shows to anyone who isn't a manager; her reviews have owner replies, so someone manages the listing.
- Results under it: Facebook 1.7K+ followers (5.0 from 23), Yelp 4.7 from 18, Instagram active.nutritionn 1.2K+ followers. The website wasn't on the screen.

**Update 31 Dec (her Facebook page, Matthew's screenshot):** 100% recommend from 20 reviews (the page's own figure, which replaces Google's 5.0/23 snippet); website link herbalife.com, not her site; address "Suit 18" with the city repeated; contact email a personal AOL address; latest post 18 Dec.

**Update 31 Dec (live re-check):** findings above all still true; also the inner pages are titled only "About Us", "Contact", "Services & Menu", and every page has two H1s.

## Social

- **Instagram @active.nutritionn:** blocked, so nothing was seen. The doubled "n" is easy to miss.
- **Facebook /Active107:**
  - 1,675 followers, 2 talking about this, 463 were here (from Facebook's link preview).
  - Posts, About and reviews weren't visible.
  - The vanity URL doesn't match the brand.

## Nearby competitors (thin evidence, mostly from aggregator sites)

- **Whealthy Unlimited, 121 E Bijou:**
  - #1 on Atly.
  - Local press coverage (KOAA, Pikes Peak Bulletin).
  - A clear hook: each purchase gives two hours of free gym time.
- **New UpLift Nutrition Club:** #2 on Atly. No website found, so it's no stronger online.
- **Chains (Smoothie King, Clean Juice, Keva Juice):** online ordering and delivery.

## Top 10 fixes, highest impact first

| # | Fix | Why | Effort |
|---|---|---|---|
| 1 | Street address and hours on the site (footer, Contact page, structured data), matching Google exactly | Local search needs them; today the site has neither | Small |
| 2 | Claim and check the Google Business Profile: owner access, website link, categories, photos, hours | Their busiest asset, and it may not link to the site | Small |
| 3 | One business name everywhere | Three names split recognition and search | Small |
| 4 | Online ordering for pickup, maybe delivery | Every order is a phone call; the chains take orders online | Medium |
| 5 | Real Google reviews in place of "Review coming soon", plus a QR code at the counter asking for reviews | Placeholders look unfinished while 100+ ratings sit unused | Small |
| 6 | Compress images (PNG to WebP; the logo to SVG or WebP) | Menu page goes from about 6.4 MB to under 1.5 MB | Small |
| 7 | Meta descriptions, one H1 on the home page, Open Graph tags, "loaded tea" and the area in titles | The site doesn't show in search, even for its own name | Small |
| 8 | GA4, a Meta Pixel and Google Search Console, with the sitemap submitted | Nothing is measured today, so no result can be shown | Small |
| 9 | Remove the WordPress leftovers and hide the user list; fix the menu's combo line and missing prices | Looks unprofessional and invites spam | Small |
| 10 | Review the health and money claims against Herbalife's rules and the FTC | A liability once advertising grows | Medium (owner + Herbalife compliance) |

## Could not check

- Instagram (all of it).
- Facebook's About section, posts and reviews.
- Google profile details.
- Real Google rankings.
- Yelp, DoorDash and Apple Maps.
- Real phone rendering and a PageSpeed test.
- Logo consistency across platforms.
- Whether the contact form delivers.
- Competitors in depth.

## Fact-check log

- **Verified on 30 Dec 2026** from the live pages: the site's source, sitemap, menu text, sizes and structured data; Restaurantji; Atly; Facebook's preview counts.
- **Unresolved:**
  - The Google rating conflicts (4.7 from 109 against 4.9 from 104). Quote neither until the Google profile has been seen directly.
  - Instagram figures are unknown.
- **Corrected:** the owner's name spelling, which comes from the site.
