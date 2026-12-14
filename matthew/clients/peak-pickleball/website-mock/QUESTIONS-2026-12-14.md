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
1. Drop-In: can people book courts 3 days ahead or 5? (The site says 3, CourtReserve says 5.)
2. Peak Student court fee: $7 or $6 an hour?
3. Peak Flex: does the 5% military/senior discount apply?
4. Does the 5% discount come off monthly dues only, or court fees too?
5. Paying for a year up front: is it still offered, and at what price? (The site says no discount. September's annual presale was $1,526 Unlimited and $2,088 Platinum.)
6. Is the $35 Starter plan shown on the site, or only offered after the free class?
7. Holiday hours: closed on 25 Dec? Early close on 24 and 31 Dec? Normal hours on 1 Jan?
8. Saturday closing time: 8 pm or 9 pm?
9. Founding-member parking: where are the spaces, how many are there, and is that the same as Platinum's parking pass?
10. Does a new CourtReserve account still need approval? If yes, how long does it take?
11. Can a guest book a court without an account?
12. Lesson types and prices to show (private, semi-private, group), or keep it "email lessons@"?
13. Birthday parties and corporate events: is there a set package, or is everything quoted after a call?
14. Member Hold: what are the rules for members holding courts for their group?
15. Who reads groupevents@peakpickleball.us, and how fast do they reply?
16. Community groups and fundraisers: what does Peak offer, and on what terms? (with Cammie)
17. The 2027 tournament calendar after the Golden Ring, and any past results to show.
18. Typical number of players at a tournament, for the sponsor page.
19. Wellhub and the Peak app: what should the site say about each?

### Cammie
1. Instagram follower count, with the month, for the sponsor page.
2. Which sponsors are current? (The site lists 28; CourtReserve has 14 active sponsor accounts.) Also logos from the library.
3. Whataburger Mondays (free breakfast): still running?
4. Club nights to feature on Events (Neon Nights and others).
5. Junior Play: keep it on the site? (It's not on her site map.)

### Scott
1. ~~What is the $100,000 Club?~~ Answered (Scott, 14 Dec): "what if we could find 100 individuals or businesses that would give $1000 once a year. They would be a part of the give them heaven $100,000 club. So join the $100,000 dollar club." The Home card now says so. Still open: how to join (the card keeps a bracket for it; the Donate button is Give 'Em Heaven's existing GiveSmart page).

### Peak (front desk or whoever knows)
1. Coach photos, an OK on each coach's line, and any coaches beyond Ernie, Stephen and Coach K.
2. Coach Ernie's DUPR or certification, if he wants it shown.
3. Minimum age for the free class and for play, if any.
4. Paddle demo fee.
5. The Ernie's monthly price by membership type.
6. Social Play: a one-line description. (CourtReserve has "Courtside Social: $5/$10/$15 Open Play" on Friday and Saturday at 6 pm. What do the three prices mean?)
7. Peak Golf: the 2027 league and lesson dates. (The live page still shows February-April.)
8. Hotel Polaris: a booking link without the old March dates. (Peak's code is H-PBAL.)

### League lead (Stephen Moore and Dennis Mason for PPL; Craig Duncan, commissioner)
1. The next Combine date and the 2027 PPL season dates.
2. How to describe each league's format and level on the site.
3. OK to print the commissioner's phone and email? (The live PPL page shows both.)

### Matthew (later)
1. League standings and stats feed (Swish), after you see how the tournaments run.
2. Whether to ask Peak to take down the public $40 multi-court calculator and the $12,000/$24,000 sponsor prices on the current site, now that rates and packages aren't published.
