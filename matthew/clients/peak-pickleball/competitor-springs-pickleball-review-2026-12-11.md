# Springs Pickleball site review: what to borrow for Peak's site (11 Dec 2026)

Competitor: https://springspickleball.com/. I read their homepage and 8 inner pages (book, memberships, events, events-parties, instructors, leagues, FAQ, become-a-sponsor), plus their sitemap.xml and robots.txt, and took desktop and phone screenshots. Compared against our mock in `website-mock/` (8 pages).

Matthew says they rank #1. I did not check search rankings myself. Everything below comes from what is on their pages.

---

## 1. Why they likely index well (SEO): do these first, they're cheap

| What they do | Ours today | What to do |
|---|---|---|
| **Every page title has the keyword and the city**: "Book Indoor Pickleball Courts in Colorado Springs", "Pickleball Leagues in Colorado Springs", "Pickleball Memberships in Colorado Springs" | Only Home has "Colorado Springs". The others read "Memberships \| Peak Pickleball", "Play \| Peak Pickleball" | Rewrite all 8 titles as "[Thing] in Colorado Springs \| Peak Pickleball", e.g. "Pickleball Memberships in Colorado Springs \| Peak Pickleball" |
| **Business schema** (`SportsActivityLocation`) with address, hours and social links, on the homepage and sponsor page | No schema on any page | Add `SportsActivityLocation` (Chapel Hills Mall address, hours, phone, Instagram/Facebook) to every page |
| **sitemap.xml** listing all 10 pages; robots.txt allows everything | Mock is noindex on purpose (private) | At launch: sitemap.xml, robots.txt, submit to Google Search Console |
| **Open Graph tags** (title, description, image) + canonical | None | Add og: tags + canonical per page, so links shared to Facebook/texts show a photo and title |
| **A page per search intent** (separate Leagues, Instructors, Events, Parties, FAQ, Book pages) | Leagues, lessons and play are combined in `play.html`; FAQ is a menu item, not a page | Split out at least: **Leagues**, **Lessons & coaches**, **FAQ**. Each one is another page that can rank for "pickleball leagues Colorado Springs" etc. |
| No FAQ schema, and no Event schema | — | **We can beat them here**: `FAQPage` schema on the FAQ, `Event` schema on Christmas Cup / Golden Ring. Both can show as rich results in Google |

Rankings also depend on the Google Business Profile, reviews and links from other sites, not only on the page. Peak's 4.9 stars from 587 reviews is a real asset. Keep it in the hero (we already do) and link to the profile.

---

## 2. Look and layout (graphic)

1. **Top utility bar**: a thin strip above the menu with phone, today's hours, app badges and social icons. It's quick to scan and tells people you're open. *Ours:* hours and phone sit only in the footer. **Add it** (phone, "Open today 6am-10pm", Instagram, Facebook).
2. **Sticky menu with one bright "Book Now" pill.** *Ours:* we have Book now plus Try a free class. That's fine. Make sure it stays fixed on scroll.
3. **Hero stats card**: a small card over the hero photo with big numbers (19 courts, 2 locations, 50% member savings). *Ours:* the facts are there but in body text. **Add a stats card**: **24 indoor courts · 2 levels · 4.9★ (587 reviews) · Open 7 days**. We beat them on court count, so put it up front.
4. **Featured event cards near the top** of the homepage. *Ours:* "Coming up at Peak" exists, but lower down. Consider moving it up under the hero, especially for tournaments.
5. **Program cards grid**: 8 tiles with a photo, one line and a button (open play, youth, reserve, lessons, social, tournaments, court cameras, intro). *Ours:* 4 "Find your game" cards. Expand to 6-8 using real Peak photos (Senior, Veterans, DUPR, PPU, Leagues, Events).
6. **Fonts**: theirs are Kanit (bold, sporty headings) and Mulish. Ours are Golos Text and Inter, which is cleaner but quieter. This is Cammie's call. A heavier heading weight would give us the same energy.
7. **"Most popular" badge** on one membership tier. *Ours:* "Unlimited play" label on Peak Unlimited. Fine. Make it a coloured badge so it stands out.

## 3. Features (functional)

1. **Membership toggles**: Monthly/Annual and Single/Couples switches that change the prices shown. *Ours:* a static list. Peak has no annual or couples plan listed, so **a toggle only makes sense if Tyler adds one**. Skip it for now.
2. **"Compare at a glance" table.** *Ours:* already built (26 Nov). ✔
3. **Savings calculator ("Find your best plan")**: you enter how many hours a week you play and it suggests the cheapest plan. **Recommended**: it fits Peak's pricing well (Drop-In $12/hr vs Play $39 + $7/hr vs Unlimited $159). Example: someone who plays 6 hours a week pays about $312/month on Drop-In against $159 on Unlimited. That's a strong selling tool for the membership push. Prices need Tyler's sign-off first (already flagged on the page).
4. **Key policies box** on the memberships page. *Ours:* "Membership rules, in one place". ✔
5. **Public prices for play** ("Premium without the premium price": open play $16/$20, courts $34-40/hr). *Ours:* Drop-In $12/hr is on Home and Memberships. ✔ Ours are cheaper, so say so plainly.
6. **App download badges** (App Store / Google Play). They have their own branded app. Peak books through CourtReserve. If Peak uses the CourtReserve app, add those badges to the utility bar and footer.
7. **Coach / instructor page with bios and photos.** *Ours:* none. **Add a Coaches page** once Peak sends names, photos and a line each. It builds trust for lessons and PPU, and it's another page that can rank.
8. **Parties & fundraisers with clear packages** (party package, nonprofit fundraiser, court rental). *Ours:* events.html has birthday/corporate/fundraiser/rental with add-on pricing. ✔ Close to theirs. Adding a starting price per package would help.
9. **Leagues page with standings.** Hold off unless Peak's league software can feed standings. A plain Leagues page (schedule, how to join) is enough to start.
10. **FAQ page.** They have a full one (booking, memberships, open play, cameras). **Build ours as a real page with FAQPage schema** (see §1).

## 4. Sponsor page: the biggest gap

Their sponsor page "Put your brand where Colorado Springs plays" sells on numbers:

- **Audience stats**: 20K+ players, 4K+ followers, 65+ per Paddle Up session, 100-300 per event.
- **Public price menu**: court naming $5k-$35k/yr; tournaments $250-$15k; event tables $250/$500/$800 (15% off for a season); leagues from $1,500 per 6 months; category exclusivity as an add-on.
- **"ROI math"** section showing what a sponsor gets for the money.
- **4-step "How it works"** and an inquiry form.

*Ours:* three levels with no prices ("prices stay off the page until they're set", Brandon), a sponsor list and a form.

What to borrow:
1. **Audience numbers**: use Peak's real ones (monthly check-ins, members, Instagram followers, tournament turnout), pulled from CourtReserve/Instagram and dated. Don't guess.
2. **"How it works" in 4 steps**: Talk to us → Pick a level → We make your sign + QR → Your sign goes up.
3. **"Starting at" prices** once Brandon sets them. Even "from $X" filters out tyre-kickers.
4. **Category exclusivity** as an upsell (one realtor, one bank). This fits the sales-rehash upsell approach.
5. **Event tables and tournament sponsorship** as smaller entry products, alongside court signs.

---

## 5. Suggested order

1. Page titles, schema, OG tags, sitemap (an hour's work, and most of the ranking value).
2. Utility bar + hero stats card.
3. Sponsor page: audience stats + how it works (prices when Brandon has them).
4. Savings calculator on Memberships (after Tyler confirms prices).
5. FAQ page, Coaches page, Leagues page.
6. More program cards; event cards higher on Home.

Nothing here copies their wording, design or images. These are layout and feature ideas, built in Peak's own brand and photos.

---

## Fact-check log

- **Verified from springspickleball.com (fetched 11 Dec 2026):**
  - page titles; JSON-LD types (SportsActivityLocation on the home and sponsor pages only; no FAQPage or Event schema)
  - og: tags + canonical on the homepage; sitemap.xml has 10 URLs
  - prices and audience stats are as printed on their pages
  - membership tiers: Free Guest $0, Flex $39, Unlimited $119, Ultimate $159
- **Verified from our mock:** titles, the absence of schema, OG and canonical tags, and the prices as listed in memberships.html (from peakpickleball.us on 23 Nov, still awaiting Tyler's sign-off).
- **Not verified:** Springs' #1 ranking (Matthew's observation). Their audience numbers are their own claims. The $312 Drop-In example is 6 h × 52 weeks ÷ 12 × $12, rounded.
