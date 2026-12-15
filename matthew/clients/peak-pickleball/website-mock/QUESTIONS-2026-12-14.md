# Peak website mock: what we found, and what's still open (14 Dec 2026)

From Matthew's answers (14 Dec) to the 46-question list built from the mock's yellow brackets. Each item was checked against what we already have: Tyler's email of 9 Dec (as logged in `../welcome-email-price-fixes-2026-12-09.md`) and of 11 Nov (`../data/tyler-2026-11-11/README.md`), the nightly read-only CourtReserve pull (`../data/pulls/`, latest 13 Dec 2026), the live peakpickleball.us (fetched 14 Dec 2026) and the Peak desk's booking settings. Nothing was sent to anyone. The mock changes are listed in [README.md](README.md), "Changed 14 Dec 2026".

## (a) What we found

| # | Question | Answer | Source and date |
|---|---|---|---|
| 1 | Sign off every price | Done from our data. Only true conflicts stay open (in part b). | Tyler 9 Dec; CourtReserve membership types, 13 Dec; peakpickleball.us/membership, 14 Dec |
| 2 | Most popular plan | Peak Unlimited: 176 monthly + 27 annual = 203 active. Peak Play 183, Peak Starter 178 (not a public plan), Senior Play 98. The badge stays on Unlimited. It's close to Play, so recheck before launch. | CourtReserve membership status, 13 Dec 2026 |
| 3 | Court fee per player or per court | Per player, per hour. Each player on a booking pays their own plan's rate ($12 Drop-In, $7 Play/Starter, $6 Senior Play). The Above The Clouds plan text also says "$7/person/hour". | CourtReserve sales, court reservations Oct-Dec 2026 |
| 4 | Family rate $7 or $6 | $7. Every Family plan text in CourtReserve, the live /membership/ page (twice) and all family court charges say $7. The $6 is the live FAQ's old figure. | CourtReserve, 13 Dec; peakpickleball.us/membership and /faqs, 14 Dec |
| 5 | 5% off dues only, or court fees too | Not answered. Tyler said veterans get 5%, seniors 60+ get 5% off Unlimited ($151.05), and discounts don't combine. He didn't say whether it applies to court fees. The mock now says "Discounts don't combine". | Tyler, 9 Dec |
| 6 | Cancel notice 15 or 30 days | 15 days before the next billing date, every plan, by phone or at the front desk, not in the app. | Tyler, 9 Dec |
| 9 | Annual payment wording | The mock already matched the live site ("non-refundable"). The worry: the live FAQ says Peak gives no discount for paying yearly, the email drafts said "save 5%", and the September annual presale was billed at $1,526 (Unlimited) and $2,088 (Platinum), well under 12 months' dues. The mock now uses the live FAQ's wording (locks your rate for a year, no refund) without the "no discount" line. The price is a question for Tyler. | peakpickleball.us/faqs, 14 Dec; CourtReserve sales, Sep-Oct 2026 |
| 10 | Lesson prices | Not on the live site. In CourtReserve a "Private Lesson" was mostly $60 (also $70 and $90) and semi-private $40-60, Oct-Dec 2026. These vary, so they aren't published. Still a Tyler/coaches question. | CourtReserve sales; peakpickleball.us/pickleball-lessons, 14 Dec |
| 11 | League price | Set per league in CourtReserve, $65-$110 a season (Oct-Dec 2026). Not on the live site. The mock says "Priced per league", and the real site shows each league's price from CourtReserve. | CourtReserve sales and event list |
| 12 | Late-cancel fee on the free class | None. The mock now says the free class has no charge. Checked: the live site's $10 late-cancel fee is printed under PPU classes ($25). CourtReserve's 37 "$10 no-show fee" charges in 2026 (Feb-Jul, none since) match Open Play and Social Play sign-ups, not one Learn to Play class. | Matthew, 14 Dec; peakpickleball.us/membership; CourtReserve sales and sign-ups |
| 14 | Guest booking without an account | For sessions, yes: CourtReserve shows public (no-account) sign-ups for Learn to Play, Open Play, Social Play, Senior and Veterans Play, Oct-Dec 2026. For courts our data doesn't show it, so that part stays a question. | CourtReserve event sign-ups |
| 15 | Live court schedule on the site | Yes, without an embed. Our read-only API key (Momentum plan) already returns each court's open hours and booked times for the next 14 days. The real site can show open times from it and link each to CourtReserve. The API limit is 60 calls a minute, so the page caches. | Nightly pull `availability-next14`, 13 Dec |
| 16 | Events from CourtReserve | Yes (Matthew). Our key already pulls the event list nightly, with each event's public link. | Matthew, 14 Dec; CourtReserve event list |
| 17 | Holiday hours | Not on the live site. Only the guest-pass blackout (18 Dec-1 Jan) is listed. CourtReserve has every 25 Dec session cancelled and 24 Dec sessions ending at 3 pm, but courts still show open 5 am-9 pm both days. Still a Tyler question. | peakpickleball.us/membership, 14 Dec; CourtReserve event list and availability |
| 18 | Parking | Free, with some spaces for founding members (Matthew). The live site lists a "Platinum Member Parking Pass". The mock is updated. Where and how many: Tyler. | Matthew, 14 Dec; peakpickleball.us/membership |
| 19 | Party / event packages | Not on the live site. It only lists groupevents@peakpickleball.us for parties and group events, an event room for parties, and The Kitchen (seats 20). | peakpickleball.us/contact, /about, /amenities, 14 Dec |
| 20 | Member-Hold rules | Not on the live site. CourtReserve has a "Member Hold" event type (128 holds Dec-Jan) but no written rules. | CourtReserve event list |
| 21 | Expo / full-day rate | Not published (Matthew). Rates are off the mock. Expos go to a tour: the desk's booking link with `t=expo`. Times in the expo tour hours (Mon-Tue 1:00-4:00 pm; Wed-Fri 8:30 am-4:00 pm) are Nneka's. **Note:** the live site has a public "Multi-Court Rental Calculator" page (/multi-court-event/, in the menu as "Book a Multi-Court Event") showing $40 a court-hour and $60 add-ons. That's Matthew's call to raise or leave. | Matthew, 14 Dec; desk Settings, Booking links (set 4 Dec); peakpickleball.us/multi-court-event, 14 Dec |
| 22 | Community groups | Not on the live site beyond "We partner with veterans groups" (home) and Veterans Play. Still open. | peakpickleball.us home, /play-pickleball, 14 Dec |
| 23 | Who answers event enquiries | Expos: Nneka, through the tour link. Parties and group events: groupevents@peakpickleball.us (live contact page). Who reads that inbox, and how fast: Tyler. | Desk booking settings; peakpickleball.us/contact, 14 Dec |
| 24 | 2027 tournament calendar | Only the Golden Ring National Championships, 15-17 Jan 2027, is published (live /events/ and CourtReserve). Nothing later yet. | peakpickleball.us/events, 14 Dec; CourtReserve event list |
| 25 | FAQ | Aligned to the live FAQ. Added: walk-in play, lockers and showers, pets, paying a year up front. Kept the newer facts where the live FAQ is out of date: court cancellation is 4 hours (live /membership/ and Tyler, 11 Nov), not the FAQ's 24, and the family rate is $7, not $6. Matthew signs off before launch. | peakpickleball.us/faqs and /membership, 14 Dec |
| 33 | Coach hiring | Dropped (Matthew). The Professor card uses the live page's line and links to Peak's Professor Lab sign-up. | peakpickleball.us/become-a-pickleball-professor, 14 Dec |
| 41 | League standings feed | Matthew's later item. The leagues use the Swish app for scores and standings. | Matthew, 14 Dec; peakpickleball.us/must-have-apps |
| 42-46 | Sponsor packages | Removed from the mock (Matthew). The page now leads to a tour: the desk link with `t=sponsor` (sponsor-hours times are Brandon's), a phone number and the form. **Note:** the live /partner-with-peak/ page still shows $12,000 and $24,000 a year. | Matthew, 14 Dec; peakpickleball.us/partner-with-peak, 14 Dec |
| Other | Coaches, Book a Pro, PPL | Filled from the live site: coaches Stephen Moore and Klaus "Coach K" Schwarz with one line each; Book a Pro opens Peak's real CourtReserve lesson booking. PPL: league organizers Stephen Moore and Dennis Mason, commissioner Craig Duncan, and the PPL Pre-Season Player Social on Thu 17 Dec, 5-7 pm. | peakpickleball.us/pickleball-lessons and /peak-premier-league, 14 Dec; CourtReserve announcement, 10 Dec |
| Other | Sponsor audience numbers | 6,139 check-ins in November 2026 (1,436 different players); 720 members on paid plans on 13 Dec. Tyler OK'd sharing Peak's own numbers with prospects on 26 Nov. | CourtReserve check-ins and membership status |

**New conflicts found while checking** (the live site and CourtReserve disagree; none came up in Tyler's answers). Each is marked yellow in the mock:
- Drop-In booking window: 3 days (site) or 5 days (CourtReserve).
- Peak Student court fee: $7 (site) or $6 (CourtReserve).
- Peak Flex military/senior discount: "not available" (site) or "available" (CourtReserve). This was already open on the welcome emails.
- Hours: the site says weekends close at 8 pm. CourtReserve's website settings say Saturday closes at 9 pm, and weekday courts open at 5 am for Early Play. The mock keeps the site's hours.
- Sponsors listed on the site (10 title, 15 court, 3 logo) vs CourtReserve's active sponsor accounts (8 title, 4 court, 2 logo). The list probably needs pruning (Cammie).

## (b) Still open, by person

### Tyler
1. ~~Drop-In: 3 days ahead or 5?~~ **Answered (Tyler, 14 Dec 2026):** 5 days. Mock updated (Memberships, Book, FAQ).
2. ~~Peak Student court fee: $7 or $6?~~ **Answered (Tyler, 14 Dec 2026):** $7. Mock updated. Note: his 2026 membership guide (attached) gives Peak Student as **ages 18-24, verification required, no senior/veteran discount**; the old site said 14-22. The mock now follows the guide; Matthew to confirm.
3. ~~Peak Flex: does the 5% military/senior discount apply?~~ **Answered (Tyler, 14 Dec 2026):** No. Mock updated. Note: the same membership guide says Flex is "eligible for one 5% discount"; the mock follows Tyler's answer. Worth a one-line check with him.
4. ~~5% off dues only or court fees too?~~ **Answered (Tyler, 14 Dec 2026):** Dues only. Mock updated (plan finder, FAQ).
5. ~~Paying for a year up front?~~ **Answered (Tyler, 14 Dec 2026):** Pay annually and get 5% off the total membership price; the September presale was a one-month special and is no longer available. His membership guide offers annual on Unlimited ($1,812.60) and Platinum ($2,268.60) only. Mock: Monthly / Annual toggle on Memberships (his ask, after springspickleball.com), an annual row in the compare table, a note, FAQ. New small question: does the annual 5% combine with the military/senior 5%? (bracket on Memberships)
6. ~~Starter shown?~~ **Answered (Tyler, 14 Dec 2026):** Only offered after the free intro class. Not shown as a plan; Memberships, Free class and FAQ say it's offered after the class (no price shown).
7. Holiday hours. **Answered (Tyler, 14 Dec 2026):** 24 Dec closed 1-9 pm (open until 1 pm); 25 Dec closed all day; 1 Jan regular hours. In the footer, Visit, FAQ, the utility bar (site.js) and the JSON-LD. **Still open: 31 Dec** (not answered; bracket in the footer, Visit and FAQ).
8. ~~Saturday closing?~~ **Answered (Tyler, 14 Dec 2026):** 9 pm. Hours are now Mon-Sat 7am-9pm, Sunday 7am-8pm everywhere (footer, utility bar, JSON-LD, Visit, FAQ, Peak Golf).
9. ~~Founding-member parking?~~ **Answered (Tyler, 14 Dec 2026):** 16 spaces out front next to the accessible spaces; only Platinum Annual members get the parking pass for them. Mock updated (Visit, Platinum card, compare table).
10. ~~Account approval?~~ **Answered (Tyler, 14 Dec 2026):** New accounts need no approval. Mock updated (Free class, Book, FAQ).
11. ~~Guest booking without an account?~~ **Answered (Tyler, 14 Dec 2026):** Yes, under the public booking link (app.courtreserve.com/Online/publicbookings/11811/landing). Mock updated (Book, FAQ).
12. ~~Lesson types and prices?~~ **Answered (Tyler, 14 Dec 2026):** Two pickleball instructors, Klaus Schwarz and Stephen Moore, same pricing (CourtReserve screenshot, saved in `../source-2026-12-14-tyler/`): an hour, members on Play/Starter/Unlimited/Platinum vs Drop-In: Private $60/$70, Semi-private $50/$60, Pro + 3 $40/$50. Book a pro: sId=17342. Mock updated (Coaches table, Book, Play, FAQ); the blank fourth coach card is gone. New small question (bracket on Coaches): per player or per lesson, and the Flex and Student prices (cut off in the screenshot).
13. ~~Party and corporate packages?~~ **Answered (Tyler, 14 Dec 2026):** No set packages; groups are connected with the programs director and it's customised (courts, the cornhole area, the kitchen conference room). He'd like a menu-style selection built later. Mock: "tell us what you're planning" (Events, FAQ); no packages or prices written.
14. ~~Member-Hold rules?~~ **Answered (Tyler, 14 Dec 2026):** Customised (who, how long, how much, time of day); no set rules yet. Mock: "set up to fit; ask the front desk".
15. ~~Who reads groupevents@?~~ **Answered (Tyler, 14 Dec 2026):** Nobody is monitoring it at the moment. Replaced everywhere (every footer, Events text, form inbox, Visit) with info@peakpickleball.us, the general address on Peak's contact page.
16. Community groups. Tyler asked back: "Community groups as in what exactly - like discounts for teachers or something?" **Matthew to answer** (bracket kept on Events).
17. 2027 tournament calendar. Tyler: get it from **Nneka** (updated since his version). Bracket now names Nneka (Leagues).
18. Typical tournament turnout: asked with the calendar, so **Nneka** (bracket on Sponsors).
19. Wellhub. **Answered (Tyler, 14 Dec 2026):** If your company offers Wellhub, show the front desk you're enrolled in the app and they assign the Wellhub membership; it covers private reservations and Open Play free; check in on both the Wellhub app and with the CourtReserve QR code at the desk, every visit. Wording also from his 13 Feb 2026 staff email (attached; kept out of git because it holds a portal login). Mock: Memberships note and FAQ. **The Peak app part wasn't answered** (still open).
20. **Matthew to answer** Tyler's question on sponsors: "When you say there are 14 active in CourtReserve, are you looking at memberships or court assignments?" (The 14 came from CourtReserve's active sponsor accounts.)
21. New: Joey's Pizza is off the sponsor list; the Peak Golf card said food comes from "Whistle Pig and Joey's Pizza". Taken off the mock until someone confirms Joey's still serves at Peak.

### Cammie
1. Instagram follower count, with the month, for the sponsor page.
2. ~~Which sponsors are current?~~ **Answered by Tyler, 14 Dec 2026:** remove Phil Long Ford, KKTV, Rally Back Therapy, Dr. Electric, Joey's Pizza, Red Rock Pizzeria, Hi-Tech PDR, Sign Shop Illuminated, Orthopedic Centers of Colorado, StretchLab, Prime IV, Air O Sport, Choice Floors, ThinkSmart, Integrity Bank, Monarch Merchandising, Denver Iconics, Asian Chamber of Commerce, Together Won and Colorado Health & Fitness Expo. Left on the mock: Hotel Polaris, Medicare Mentors, Whataburger (title); The Cutting Edge Realtors, Sourdough & Co., Salus Financial Advisors, Red Oak Exteriors (court); Whistle Pig Brewing (logo). **Still Cammie:** logos from the library.
6. Coach photos and an OK on each coach's one-line bio (Tyler: Cammie).
7. The next PPL Combine date and the 2027 season (Tyler: Cammie has this).
3. Whataburger Mondays (free breakfast): still running?
4. Club nights to feature on Events (Neon Nights and others).
5. Junior Play: keep it on the site? (It's not on her site map.)

### Scott
1. ~~What is the $100,000 Club?~~ Answered (Scott, 14 Dec): "what if we could find 100 individuals or businesses that would give $1000 once a year. They would be a part of the give them heaven $100,000 club. So join the $100,000 dollar club." The Home card now says so. Still open: how to join (the card keeps a bracket for it; the Donate button is Give 'Em Heaven's existing GiveSmart page).

### Peak (front desk or whoever knows)
1. ~~Coach photos and bios~~ Tyler: **Cammie** (moved to her list). Pickleball instructors are Klaus Schwarz and Stephen Moore.
2. Coach Ernie's certification. Tyler: **ask Ernie directly** (his email is in Tyler's reply of 14 Dec, not copied here).
3. ~~Minimum age?~~ **Answered (Tyler, 14 Dec 2026):** 13; younger must be with an adult; 17 and under need a waiver signed by a parent or guardian. Mock updated (FAQ, Free class).
4. ~~Paddle demo fee?~~ **Answered (Tyler, 14 Dec 2026):** $30 a month for the Demo Paddle Program; loaner paddles free your first time in or for occasional use. Mock updated (Beyond, FAQ, Visit, Free class).
5. ~~The Ernie's monthly price?~~ **Answered (Tyler, 14 Dec 2026):** $50 a month (The Ernie is the 55+ fitness class). Mock updated (Beyond).
6. ~~Social Play description?~~ **Answered (Tyler, 14 Dec 2026):** Courtside Social, the weekend hangout, with court assignments (beginner A3-A7/B3-B7; intermediate-advanced A8-A10/B8-B12; all levels as needed; challenge A1, A2, B1, B2, B13, rotate off after 3 games). Used on Play with the duplicated lines removed; the card now books the CourtReserve event. The $5/$10/$15 prices still aren't explained, so they're left off.
7. ~~Peak Golf 2027?~~ **Answered (Tyler, 14 Dec 2026):** No golf leagues scheduled. Instructors book via CourtReserve sId=22052 (their personal phone and email are not published). Mock updated (Beyond).
8. ~~Hotel Polaris link?~~ **Answered (Tyler, 14 Dec 2026):** New link used (Home, and now Leagues). It opens on 14-15 Dec 2026, so guests change the dates on the hotel page; a dateless link would be better if the hotel has one.

### League lead (Stephen Moore and Dennis Mason for PPL; Craig Duncan, commissioner)
1. Next Combine date and 2027 PPL season: Tyler says **Cammie** has this (moved to her list; bracket on Leagues).
2. League formats and levels: Tyler says **Yen** can provide this (bracket on Leagues).
3. ~~Commissioner's phone and email?~~ **Answered (Tyler, 14 Dec 2026):** No. Not on the mock.

### Matthew (later)
1. League standings and stats feed (Swish), after you see how the tournaments run.
2. Whether to ask Peak to take down the public $40 multi-court calculator and the $12,000/$24,000 sponsor prices on the current site, now that rates and packages aren't published.

## (c) Tyler's reply, 14 Dec 2026 (received 2026-12-15T00:21Z), applied

Tyler answered inline in the Peak Partnerships mailbox; Matthew approved applying it ("yes do all three", 14 Dec). Attachments are in `../source-2026-12-14-tyler/` (see its README). Each answer is marked in part (b) above, with what changed. Still owed after his reply:

| What | Who |
|---|---|
| New Year's Eve hours | Tyler |
| The Peak app: what the site says about it | Tyler |
| Does the annual 5% combine with the military/senior 5%? | Tyler |
| Lesson prices: per player or per lesson; Flex and Student prices | Tyler |
| Student 18-24 (guide) vs 14-22 (old site), and Flex discount (guide says yes, Tyler says no) | Matthew to check with Tyler |
| Coach photos and an OK on each bio | Cammie |
| PPL Combine date and 2027 season | Cammie |
| Sponsor logos; Instagram followers; Whataburger Mondays; club nights; Junior Play | Cammie |
| 2027 tournament calendar, past results, typical turnout | Nneka |
| League formats and levels | Yen |
| Coach Ernie's certification | Ernie (ask him directly) |
| What "14 active in CourtReserve" meant (memberships or court assignments) | Matthew to answer Tyler |
| What "community groups" means | Matthew to answer Tyler |
| Joey's Pizza: still serving food at Peak? | Peak |
| How to join the $100,000 Club | Scott |
