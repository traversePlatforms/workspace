# Peak Pickleball: Patch rebuild in Outbox, status (1 Dec 2026; matched to Patch's export and made a full replica 2 Dec 2026)

**SHADOW ONLY. NOTHING SENDS.** Outbox works out who each email would go to, every day, and sends nothing. Sending is switched off in the code and for the Peak workspace, there is no Amazon SES account or key, and nobody (not Cammie, not Tyler, not a member) has been emailed or texted.

Matthew, 1 Dec 2026: "They want us to recreate it ... pull what we need and cancel it for them. And then start working on the rebuild." Tyler (Peak's GM) is cancelling Patch Retention. Patch sends nothing at the moment: Cammie switched every automation off on 23 Nov to redesign them. **Matthew started the Patch cancellation on 2 Dec 2026.** Cammie already has all her email designs saved, so no design pull from Patch is needed.

## The replica rule (Matthew, 2 Dec 2026)

Matthew, 2 Dec 2026: Peak's rebuild in Outbox Automations "should really just be a replica of Patch Retention and their flow chart and processes, and we can make whatever changes we need along the way, and add or remove email automations as well." The birthday stays exactly as Patch had it (as built). Scott (Peak's owner) approved texting, so Patch's texts are in the replica, but **no text sender exists**: every text step waits for texting to be set up and can never send.

**How it works now.** Peak's list shows Patch's 16 automations first, in Patch's order and with Patch's names (a header for each, with what Patch's list showed), the parts we built under each, then **"Added by us (not in Patch)"**. "One list" in the bar turns the headers off. Each automation's drawer says where it came from. Patch's names, triggers, waits, splits, exits and words come from the 2 Dec export. Blocks Patch never connected are kept and shown as "not connected in Patch": they never run. Merge tokens are mapped. Patch's smartlinks are placeholders such as "[LINK: JOIN NOW (a Patch smartlink; where it pointed is not in the export)]". Every offer says "Patch's offer; Peak to confirm before use". Text steps are marked "waits for texting to be set up", never send, and the shadow counts them apart from the emails.

**Off/Draft vs Shadow.** Patch has all 16 off (status DRAFT, Cammie switched them off on 23 Nov).
- **Shadow:** the four Peak was really sending until Nov 2026 (01, 02, 03 and 04). They work out who each email would go to every day and send nothing.
- **Off (Draft):** everything else from Patch. Patch's Off ones stay Off here.
- **Our additions** stay as they were (Shadow).

| Patch | Name in Patch | In Outbox (state) |
|---|---|---|
| 01 | Birthday Email | Birthday (members): 50% off Peak gear; Birthday (non-members): Open Play + a friend (**Shadow**, unchanged); Birthday texts, not connected in Patch (Off) |
| 02 | PPU PIPELINE | Free class: reminder; Free class: Unlock your Starter (**Shadow**); PPU PIPELINE: blocks not connected in Patch (the four PPU 101/102 emails; the 101/102 selections and follow-up triggers that lead nowhere) (Off) |
| 03 | Google Review | Thank you for visiting: Google review (**Shadow**); Google review text, not connected in Patch (Off) |
| 04 | Membership Create | Seven welcomes: Drop In ("You're in!"), Starter, Play, Unlimited, Platinum, Senior Play, Senior Unlimited (**Shadow**) |
| 05 | Non-Member Pushing Convert to Member | From Matthew's Patch screens (2 Dec): monthly at 10:10 am (10 am here; the day of the month is not on the screens, day 1 here), plan exactly "Non-Member", then a text and an email at the same time: "Join Peak and Save on Pickleball Court Time". The text (full, from Matthew, 2 Dec): "{first_name}, the more you play with us, the farther your money goes! Sign up for one of our memberships to save on court time and join our amazing community." Patch's 2025 copy; Peak to confirm. 47,341 sent, 0 clicks, stopped 26 Jun 2025 (Off) |
| 06 | Target New Non-Members (Conversion) | A new account with no paid plan: emails on day 1 and day 8; leaves on a paid plan (Off) |
| 07 | Non-Member Reengagement | Plan exactly "Non-Member", 35/60/90 days after the last visit: an email at 10 am, then a text 4 days later; 10/15/20% off (Off) |
| 08 | PEAK QR Code Automation | Inbound text "PEAK": a reply text with the sign-up link. Cannot start (no text number or sender) (Off) |
| 09 | test | A text 45 minutes after an Intro check-in (Off) |
| 10 | Non-Member At-Risk/Lost Winback Campaign | Plan has "Non-Member": At-Risk at 120 days and Lost at 365 days since the last visit; a text and an email each time; 15% then 20% off (Off) |
| 11 | New Paid Membership Welcome | The 2025 welcome on the old plan names, at once and 7 days later; Patch's duplicate copy not connected. **Superseded by 04: built, left Off** |
| 12 | Expired Membership Winback | A paid plan ends: a text and an email 7, 17 and 31 days later; free court on renewal; leaves on a paid plan (Off) |
| 13 | Member Recapture (check-in) | Plan not "Non-Member": 30 days (Patch's "56 Days" branch really filtered -30D) and 65 days after the last check-in; a text and an email; 15% then 20% off (Off) |
| 14 | Intro Automation | Texts 20 minutes and 25 days after an Intro check-in (placeholder copy) (Off) |
| 15 | 101 People Automation (copy) | The same after a PPU 101 check-in (Off) |
| 16 | Instructor Reminders | Empty, as in Patch (Off) |
| Added by us | (not in Patch) | Flex and Student welcomes; "Your payment didn't go through"; the four wired PPU 101/102 emails; the lapsed-member win-back (36/46/60 days after the last dues) (**Shadow**) |

**Patch's sender, for 05 (Matthew's Patch screens, 2 Dec 2026):** From **Peak Pickleball <notifications@peakmail.peakpickleball.us>**, Peak's own Patch gateway (DKIM verified, SPF not, DMARC p=none). This is one of the aliases the export could not name. It is also in Peak's workspace (Settings, "The old sender"). The From behind the other aliases is still unknown.

**Where ours differs from Patch, and why** (each automation's Notes say the same):
- **"Last order" (07):** Outbox has no orders, so it counts from the last CourtReserve check-in. A new check-in restarts the count, which matches Patch's "an order takes them out".
- **RFM segments (10):** Patch scored recency, frequency and money spent. Outbox has none of that, so it uses days since the last check-in.
  - At-Risk = 120 days. This is our choice: Patch's At-Risk cut-off is not in the export, and 07 already covers 35, 60 and 90 days.
  - Lost = 365 days, Patch's own setting.
  - Ours does not look at how often people came or what they spent. It also does not need them to have been Loyal, New or Promising first.
- **Patch's plan-name filters are kept exactly.** Peak renamed its plans in Jul 2025, so those filters behave as they did in Patch:
  - 07's "Non-Member" reaches almost nobody now (non-members are on Peak Drop In).
  - 13's "not Non-Member" takes in Drop In and people with no plan.
  - Each one is a single Rules setting to change.
- **Intro and 101 texts (14, 15):** Patch also started on a booking (next event type). Ours starts on the check-in only.
- **12 overlaps our own win-back.** When anything is switched on, run one or the other.

**Numbers after the replica (2 Dec 2026, server, counts only).** The rebuild added 15 and rebuilt 20, all from the seed. A fresh 14-day backfill on today's facts ("worked out afterwards") gives these figures. **Sent: 0. Texts sent: 0.**
- **The shadow is unchanged by the replica:** 16 to 78 emails a day, 552 over 19 Nov to 2 Dec, 41 on 2 Dec. No automation in Shadow has a text step, so the shadow holds 0 texts.
- **What the Off ones would match this week** (on the facts held now; Off, so never in the shadow):
  - 06: 69 people.
  - 10: 1 person (2 emails, 2 texts).
  - 13: 408 people (454 emails, 454 texts). This is because Drop In counts as "not Non-Member", as in Patch.
  - 07: 0 (Drop In is not "Non-Member").
  - 05, 08, 09, 11, 12, 14, 15, 16 and the not-connected blocks: 0.

## Matthew's decisions (2 Dec 2026)

1. **Birthday email:** stays spread over the birth month (days 1 to 28, a few a day). No birth day is kept. **Two branches, as Patch had** (Matthew's Patch screenshot, 2 Dec): Patch's "Birthday Email" was one daily schedule with two branches. Contacts whose CourtReserve membership is not "Non-Member" / not "Non-Member Corporate" (more conditions were cut off in the screenshot) got "Celebrate your birthday with 50% OFF Peak gear!". Contacts whose membership contains "Non-Member" got "Celebrate with 50% OFF Open Play for you + a friend". Patch matched the birthday's month and day to today; Matthew chose to keep the spread. Outbox now has two automations on the same spread days: **Birthday (members)**, for anyone on a paid plan, gets the gear email. **Birthday (non-members)**, for anyone with no paid plan (Drop In, non-members), gets the Open Play + a friend email. Both are promotional (marketing consent). The Open Play email has Patch's subject only: Patch's API no longer returns its words or offer terms, so they are DRAFT PLACEHOLDER brackets until they are copied from Patch's screens. Built to the visible conditions; the full filter text comes later from Matthew's screenshots. A member whose paid plan is suspended counts as having no paid plan, so they get the Open Play version.
2. **Plan welcomes:** keep sending on new plans and on plan changes or upgrades, as Patch did. No change.
3. **Flex and Student welcomes:** added (Patch had none). Two new automations in the same style as the other plan welcomes, DRAFT PLACEHOLDER words, Shadow. The plan facts are only what CourtReserve's own plan text states (2 Dec pull): Flex $99 a month, no hourly court fees, no contract, billed monthly, cancel 15 days in advance, book 7 days ahead, 5% military/senior discount, Family Plan; Student $9 a month ($99 a year), $6 an hour, no contract, billed monthly, book 7 days ahead (CourtReserve states no notice period for Student, so the email gives none). Cammie reviews them before anything could send.
4. **Failed payments:** a new "Your payment didn't go through" email (short and plain: their membership payment didn't go through; update the card in CourtReserve or at the front desk; (719) 377-4725). DRAFT PLACEHOLDER, Shadow. Those members no longer get the win-back. **The rule:** the plan is a paid plan type (not Drop In, FREE/comped, staff or sponsor) and its CourtReserve status is **Suspended**. CourtReserve suspends a plan 10 days after an unpaid due date (every Peak plan type is set that way), and while it is suspended the next payment date stays on the missed one. The email counts from that missed date (or, if there is no date, the earliest unpaid Membership Dues charge in the nightly pull) and goes 11 days after it at 10 am, the morning after the suspension. Someone who pays first is no longer suspended and gets nothing. A suspension from months ago is not emailed now.
5. **Consent:** emails about something the person booked or their own membership are **service** emails and go to everyone involved who has not unsubscribed, bounced or complained (the do-not-contact list always wins): the free-class reminder, the plan welcomes (Flex and Student included) and the payment email. **Promotional** emails still need CourtReserve marketing consent: the birthday offer, the Google review ask, "You're in!", "Unlock your Starter", the win-back and every newsletter. Each automation now carries this (Rules, "Email type"), its drawer says "Goes to: everyone who booked" (or who starts the plan, or whose payment didn't go through) or "Goes to: people who said yes to marketing email", and the Status tab's counts follow it.

## Matched to Patch's real flows (2 Dec 2026, later)

Patch's automations were exported in full on 2 Dec 2026, read-only, through Patch's MCP (private folder `data/patch-export-2026-12-01/automations/`: README.md, FLOW-DIGEST.txt, one JSON per automation; Peak's own email copy and settings only, no member data). The rebuild now follows what Patch actually did, in Patch's own words. Still Shadow, still DRAFT PLACEHOLDER (approval blocked until Cammie's redesign), still nothing sends.

- **Google review:** Patch's trigger was a contact's **3rd check-in** (once per contact), then a 2-hour wait. Ours was the morning after a first check-in; now the 3rd check-in, 2 hours later (if that lands in quiet hours, 8 pm to 7 am, it waits for 7 am). Patch's words, with its preview "Leave us a review! ⭐⭐⭐⭐⭐" now as the preview text. The button goes to Peak's Google Maps review page (the full link was already in the seed from the 23 Nov audit; the export's copy was partly redacted but shows the same place).
- **Free class:** the reminder now goes at **5 pm** the day before (Patch's daily 5 pm run; ours was 4 pm), in Patch's words, to anyone booked (Patch had no plan filter). "Unlock your Starter" now goes **2 hours after they check in** to the Intro class (ours was 8 am the next morning), quiet hours respected; Patch's words. Ours still leaves out anyone already on a paid plan and stops if they join (Patch had neither).
- **Plan welcomes (Patch's "Membership Create"):** every welcome now goes **2 hours after the plan starts** (ours was 8 am the next morning; Flex and Student follow the same timing), in Patch's real words for all seven: Drop In ("You're in!"), Starter, Play, Unlimited, Platinum, Senior Play, Senior Unlimited. The four the API no longer returned on 1 Dec (Unlimited, Platinum, Senior Play, Senior Unlimited) and the two Senior subjects are now in. Where Patch's figures disagree with CourtReserve's plan text, the email carries CourtReserve's figure and the automation's Notes say "Patch said X; CourtReserve says Y; confirm with Peak" (table below). The audit's other change (Play no longer pointing at the Starter Facebook group) is undone: Patch's Play welcome did point there, so ours does too. The Play, Unlimited and Platinum welcomes no longer go to the under-18 Family plans (Patch matched those plan names exactly).
- **"You're in!":** in Patch this is the **Peak Drop In membership welcome**, sent 2 hours after a new contact's Drop In membership started that day. The connector does see Drop In starts (CourtReserve gives the plan start and the account date; 251 of the 252 Drop In accounts opened since 1 Nov 2026 have both on the same day), so ours now triggers the same way: a Peak Drop In plan that started the day the account was opened, 2 hours later. Still promotional (Matthew's decision 5).
- **Birthday:** Patch's real body text in both branches (members: 50% off any full-price Peak clothing item, valid 1 month; non-members: 50% off Open Play for you and a friend, show the email at the front counter, valid 1 month), each ending with the Hotel Polaris partner-rates block (its link is still a placeholder: Patch kept only a SendGrid tracking address). Matthew's spread over the birth month stays; the hour is now 11 am, Patch's. **The split is now exactly Patch's filters, on the CourtReserve plan name:** member = any plan except Non-Member, Non-Member Corporate, Partner Non-Member and Non-member Family (and not empty); non-member = plan name contains "Non-Member". **Consequence to know:** Peak renamed its plans in Jul 2025 and Patch's filter was never updated, so **Peak Drop In counts as a member**: Drop In accounts get the 50% off gear email (as they did in Patch: 12,685 gear emails against 2,250 Open Play ones in its lifetime), and the Open Play email only reaches Non-Member Corporate and Non-member Family plans (about 20 accounts today; none in the last 14 days). Matthew's earlier split (paid plan = gear, no paid plan = Open Play) is one setting away (Rules, "Their plan name has / is not") if he wants it back.
- **The PPU class journey Patch wrote but never wired** (in 02 PPU PIPELINE), added as **new Shadow DRAFTs, marked "new: never sent by Patch; Peak to OK"**: "Reminder: Your PPU 101 Class is tomorrow!" and "Reminder: Your PPU 102 Class is tomorrow!" (5 pm the day before a CourtReserve "Peak Pickleball University / Classes" class whose name has 101 or 102; service), "Great work in 101 — here's what's next!" and "Great work in 102 — now it's time to play!" (2 hours after checking in to that class; promotional). Their CourtReserve class-list and Facebook links are Patch's own. The connector now also carries PPU classes, each class's name and the check-in time; the shadow shows them from the next polls (the 14-day backfill had no PPU bookings, so 0).
- **Merge tokens:** `{{ contact.first_name }}` = `{first_name}` (Patch's fallbacks "Friend" / "there" become the workspace's "there"); `{{ account.display_name }}` = "Peak Pickleball" written out; `{{ account.settings.phone }}` (only in an old 2025 text) = (719) 377-4725; `{{ contact.next_event_date }}` = "tomorrow at {class_time}".
- **Engine and page** (`lib.php`, `api.php`, `app.js`, `connectors.php`, `connectors/courtreserve.mjs`): a step can wait N hours after the trigger (quiet hours respected); class triggers can match the class name and count from the check-in; a plan-start trigger can take a free plan and "only a new account"; an audience can filter on the plan name; each automation has Notes (shown in its drawer); a class that reaches Outbox from two polls is one booking and one email. Tests: auto-test 362/362.

### Prices: where Patch's emails and CourtReserve's plan text disagree (CourtReserve's membership types, 2 Dec 2026 pull)

The emails now carry CourtReserve's figure; each one is in that automation's Notes for Peak to confirm.

| Email | Patch said | CourtReserve says |
|---|---|---|
| You're in! (Drop In) | $10 per person per hour | $12 per hour court fee (not stated per person) |
| Starter welcome, and "Unlock your Starter" | $6 per hour | $7 per hour |
| Play welcome | $6 per hour; cancel with 30 days' notice | $7 per hour; must cancel 15 days in advance |
| Unlimited welcome | $149/month | $159 per month |
| Senior Play welcome | $4/hour in Senior Open Play | $6/hour in Senior Open Play |
| Senior Unlimited welcome | $119/month; unlimited 8:00 AM – 12:00 PM; Drop-In rate $10/hour | $129/month; 8:00 AM – 2:00 PM only; Drop In $12 per hour |

Kept as Patch had them and flagged as unconfirmed (CourtReserve's text is silent, not contrary): Starter "$399/year"; Platinum "cancel anytime with 30 days' notice"; Senior Play "court reservations and regular open play: $10/hour"; the annual "5% off" lines. Platinum's $199, its passes, booking window and tournament line all match.

### Old Patch flows not rebuilt (need Peak's OK on offers)

**Superseded later on 2 Dec 2026: every one below is now built, Off (Draft), as the replica (see "The replica rule" above).** Kept as the record of what the export showed. All off; the 2025 ones use the old plan names and an SMS line that no longer exists.

- **05 Non-Member Pushing Convert to Member:** recurring, SMS and email, off since 26 Jun 2025 (47,341 sent). Trigger and offer unknown: its export stopped partway (open it in Patch's app).
- **06 Target New Non-Members (Conversion):** a new contact with no membership billing date: email "Pickleball is calling! Will you answer?" a day later, then "Sign-up to enjoy Peak Pickleball's membership perks." 7 days after; no discount (a Visitor vs Member perks table and a JOIN NOW link); leaves when they get a billing date.
- **07 Non-Member Reengagement:** daily, non-members whose last order was 35, 60 or 90 days ago: an email, then a text 4 days later, 10%, 15% or 20% off the next Open Play, lesson or court (show it at the front desk).
- **10 Non-Member At-Risk/Lost Winback:** Patch's own RFM segment moving to At-Risk or Lost: a text and an email at once with 15% off, then 20% off 7 days (At-Risk) or 4 days (Lost, "Final Offer") later; leaves on a check-in or order.
- **12 Expired Membership Winback:** membership status Active to Expired: a text and an email 7, 17 and 31 days later; the last offers the next court reservation free on renewal; leaves when Active again.
- **13 Member Recapture (check-in):** daily, members whose last check-in was 30 days ago (branch named "56 Days") or 65 days ago: text and email at 15% off, then 20% off 7 or 4 days later; never sent anything.
- **08 PEAK QR Code Automation:** an inbound text containing "PEAK": turns texts on, tags "Qr Code", texts a profile link (a Patch smartlink); no offer; sent once (a test).
- **09 test:** a check-in to an event named "Intro": a text "Your session ends in 15 minutes" 45 minutes later; never ran.
- **14 Intro Automation / 15 101 People Automation (copy):** a text 20 minutes after an Intro (or 101) check-in or booking with a Guided Open Play sign-up link, and "hey don't forget" 25 days later; placeholder copy, never ran.
- **16 Instructor Reminders:** a name only (no trigger, no blocks).
- Also not rebuilt: the unwired birthday and review texts (no text sender exists), and 11 New Paid Membership Welcome (2025 plan names; superseded by Patch's own 04).

Our **lapsed-member win-back** (36, 46 and 60 days after the last dues payment, email only) stays as Matthew's decisions left it. The export shows it is not a copy of any Patch flow: Patch's own 2025 win-back was 12 above (7, 17 and 31 days after the plan went Expired, with texts and a free-court offer). Its Notes now say so.

### What the export showed about Patch itself

- **16 automations, not 17** (0 archived); **all off** (active = false, status DRAFT). The last automation sends were Birthday on 19 Nov 2026 and Google Review, Membership Create and PPU Pipeline on 2 Nov 2026.
- **Billing** (from `read_integrations`; there are no invoices or renewal dates): add-on **BUNDLE-PATCH-FULL**, a custom minimum of 39500, probably cents, so **about $395 a month (unconfirmed)**; our earlier $499 came from Tyler. Minimum 30,000 contacts; **1¢ per contact and 1¢ per SMS**, 3¢ per MMS; gateways carry a "Monthly Gateway Fee".
- **No quiet hours, no frequency caps, no suppression rules** in Patch (autonomy policy "recommend", quietHours null). Ours keeps quiet hours (8 pm to 7 am) and the cap (3 promotional emails per person in 7 days).
- **Sending:** Patch's newer emails went through its shared Amazon SES sender ("Mailgro", gateway 5). Peak also has **its own Patch email gateway at peakmail.peakpickleball.us: DKIM verified, SPF not, DMARC p=none.** Worth knowing before adding Outbox's own sending domain on peakpickleball.us.
- **The data came from CourtReserve** (Patch's COURTRESERVE add-on; its health showed "warning").
- **Still not obtained:** automation 05 in full; the From names and addresses behind Patch's email aliases (690136, 671745, 726121) and where replies went; the real URLs behind Patch's smartlinks and SendGrid tracking (Hotel Polaris, JOIN NOW, the review text link, the QR sign-up); invoices, renewal date and the exact monthly price.

## Numbers after matching Patch (2 Dec 2026, shadow)

Counts only, from the server after the rebuild from the seed (`php cli.php rebuild peak peak`: 4 added, 16 rebuilt) and a fresh 14-day backfill on today's facts ("worked out afterwards"). Sent: 0.

- **Would have sent, 19 Nov to 2 Dec:** 16 to 78 a day; 551 in all. By automation: birthday (members, gear) 310, "You're in!" 107, win-back 78, Starter welcome 12, Google review 12, Play welcome 10, free-class reminder 9, Unlimited welcome 6, Student welcome 2, Senior Play welcome 2, "Unlock your Starter" 2, payment didn't go through 1; birthday (non-members, Open Play), Senior Unlimited, Platinum, Flex and the four PPU emails 0.
- **Against Patch:** on 19 Nov, Patch's last birthday run, Patch sent 26 birthday emails and ours would have sent 27.
- **2 Dec:** 40 (birthday 28, "You're in!" 6, win-back 4, review ask 1, Play welcome 1).
- **Next 7 days (people):** birthday (members) 210, win-back 29, "You're in!" 6, payment didn't go through 2, review ask 1, Play welcome 1, everything else 0. The non-member birthday leaves out 196 Drop In people and 22 with no plan ("plan not in this branch").
- Compared with the morning's numbers: the gear email takes the Drop In birthdays (24 → 310; Open Play 318 → 0) and the review ask drops (36 → 12) because it now waits for the 3rd check-in.

Live page: https://traverseplatforms.com/outbox-092b0f/auto/?w=peak (Matthew's Outbox sign-in). How it works: `assistant/outbox/README.md`, "Peak's Patch rebuild". Plan: `outbox-patch-replacement-plan-2026-11-23.md`. Audit: `patch-automations-2026-11-23.md`.

## What is built (phase 1 of the plan, plus the newsletter composer pulled forward)

1. **The do-not-contact list.** Patch's own export (unsubscribes, bounces, spam complaints, drops; texts: STOP and unsubscribes) is loaded into Peak's suppression list, kept only as fingerprints with the reason and Patch's last-seen date. CourtReserve's own "unsubscribed from marketing email" flag now goes on the list for every account, every day (before, the poll only saw the recently changed ones). Any "no" wins and nobody is ever taken off. Counts: see "Numbers" below.
2. **Sixteen automations, all in Shadow** (twelve on 1 Dec; on 2 Dec: Flex, Student, the payment email and the non-member birthday), with Patch's own words (or the 23 Nov audit's, where Patch no longer holds them), marked DRAFT PLACEHOLDER so approval stays blocked until Cammie's redesign replaces them. In the order of their likely effect:
   - Birthday, two branches (2 Dec): members on a paid plan get 50% off Peak gear; no paid plan gets 50% off Open Play for you + a friend. Birth month, a few people a day (spread over days 1 to 28), 10 am, once a year.
   - "Thank you for visiting today!" Google review. The morning after a first check-in, 8 am, once per person.
   - Six plan welcomes, one per plan, as Patch had: Starter, Play, Unlimited, Senior Play, Senior Unlimited, Platinum. The morning after the plan starts, 8 am. Fixed: $7 an hour for Starter and Play (CourtReserve), 15 days' notice to cancel Play, and the Play welcome no longer points to the Starter Facebook group.
   - "You're in!" for a new free account. 9 am the next morning.
   - Free class: the reminder at 4 pm the day before, and "Unlock your Starter" at 8 am the morning after (it stops if they join).
   - Flex and Student welcomes (new, 2 Dec): the morning after the plan starts, 8 am.
   - "Your payment didn't go through" (new, 2 Dec): 11 days after a missed payment on a paid plan that CourtReserve has suspended, 10 am.
   - Lapsed-member win-back: 36, 46 and 60 days after the last dues payment, for people with no paid plan now (never someone whose paid plan is suspended for a failed payment). Email only.
   - Not rebuilt (they mainly caused opt-outs): the 2025 monthly Drop In nudge and the birthday texts. Texts in general wait for a text sender.
3. **Newsletters** (the Newsletters tab). Write a one-off email in Peak's brand layout, pick who gets it (everyone opted in, active paying members, no paid plan, a plan such as Drop In; by last visit), see how many would get it after everyone who must be left out, preview it, and send it for approval. Only Peak's approver can approve. **An approved newsletter stays approved and cannot send in this build**: pressing Send says "Nothing was sent", and that is kept in its history with every version and step.
4. **Status** (the Status tab): for each automation, how many it would have emailed each day (last 14 days), the do-not-contact list by reason, and the checklist below. This is the page to show Peak that it works before anything is switched on.
5. **The daily roster.** Once a day from 3 am, the cloud computer reads everyone in CourtReserve who is opted in to marketing email (read only, the nightly pull's pacing) and sends it straight to Outbox's private data folder on the server. Birthdays, the win-back and newsletter audiences need it.

## Numbers (1 Dec 2026, shadow)

Counts only, from the server on the evening of 1 Dec 2026. No names or addresses are in this file.

- **Patch's do-not-contact export** (`tools/patch-export.mjs`, 401,225 sent messages read): 1,947 email addresses (1,024 unsubscribed, 567 dropped, 435 bounced, 25 spam complaints; one row had no readable address, so 1,946 were added) and 1,054 phone numbers (unsubscribed or replied STOP). Piped straight from the cloud computer into the server; no copy was written there.
- **Peak's suppression list now:** 4,201 accounts by CourtReserve id (1,498 of them added from CourtReserve's own unsubscribe flag by the first roster; the rest from Patch's per-message unsubscribes, bounces, drops and complaints, loaded since 29 Nov), 1,946 email fingerprints, 1,054 phone fingerprints (for texts later). ~~CourtReserve's text-alert unsubscribe flag is set on 0 accounts.~~ **Corrected 2 Dec 2026:** that was wrong. The roster never read the text flags, and the 2 Dec nightly pull has `UnsubscribeFromMarketingTextAlerts` on 3,228 accounts and `UnsubscribeFromOrganizationTextAlerts` on 2,398. Both now feed Peak's do-not-text list from the roster and the 10-minute poll, by account id and never the email list. An organization-text opt-out blocks all texts, and a marketing-text opt-out blocks promotional texts. After the 2 Dec afternoon roster the list holds 3,247 accounts: 2,398 for all texts and 849 for promotional texts only. Nothing texts: texting is not set up.
- **The roster:** 12,607 CourtReserve accounts opted in to marketing email with an address; 12,674 people held in all (with the poll's recent ones), 12,005 with a birth month, 2,300 with a past dues payment.
- **The shadow** (recomputed for the last 14 days on today's facts, marked "worked out afterwards"): 32 to 70 emails a day would have gone out. 1 Dec: 53 (birthday 29, win-back 9, review ask 6, new free account 5, Starter welcome 2, free-class reminder 2). This week the twelve would reach 279 people. Birthdays fall on days 1 to 28, so the 29th to 31st have none; the review ask is low on the older days because check-in history only builds up from the 10-minute poll.
- **Newsletter audiences** (after everyone left out): everyone opted in 10,914; active paying members 673; Drop In accounts 9,342; came in within the last 30 days 1,176.
- **Sent: 0.**

## Numbers after Matthew's decisions (2 Dec 2026, shadow)

Counts only, from the server on 2 Dec after the rebuild, a fresh roster (16,362 CourtReserve accounts read, 12,610 opted in with an email) and a 14-day backfill on today's facts ("worked out afterwards"). Sent: 0.

- **Would have sent, 19 Nov to 2 Dec:** 30 to 69 a day; 603 in all. By automation: birthday (non-members, Open Play) 318, "You're in!" 105, win-back 78, Google review 36, birthday (members, gear) 24, Starter welcome 12, Play welcome 10, free-class reminder 7, Unlimited welcome 6, Senior Play welcome 2, Student welcome 2, "Unlock your Starter" 2, payment didn't go through 1, Platinum, Senior Unlimited and Flex welcomes 0.
- **2 Dec:** 43 (birthday non-members 30, "You're in!" 5, win-back 4, birthday members 2, review ask 2).
- **Next 7 days (people):** birthday non-members 218, win-back 29, birthday members 14, "You're in!" 8, review ask 2, payment didn't go through 2, Play welcome 1, everything else 0.
- **Failed payments:** 21 people held have a paid plan suspended for a missed payment (the 2 Dec snapshot has 22; one is not held). Only those whose missed date is 11 days back fall due, so most long-standing suspensions are never emailed; they are also kept out of the win-back.
- The service emails (welcomes, the class reminder, the payment email) now count people with no marketing consent too; the review ask, "You're in!", "Unlock your Starter", the birthdays, the win-back and newsletters still count only people who said yes.

## Still needed before anything sends

1. **Amazon SES on Matthew's own AWS account**, with production access (out of the sandbox).
2. **The sending domain on peakpickleball.us** (for example mail.peakpickleball.us): SES DKIM (3 CNAMEs), a custom MAIL FROM with its MX and SPF records. Added only with Tyler's and Wes's OK, after confirming who owns the GoDaddy account. All additions; nothing existing changes.
3. **The From address, its display name and where replies go**: Cammie and Tyler choose.
4. **Cammie's own sign-in** as Peak's approver (Matthew makes it).
5. **Cammie's redesign of each email, and her approval of each one** in Outbox.
6. **Switching on one at a time**: Matthew switches sending on; then each automation goes on alone, about a week apart, watching bounces and complaints. The newsletter last, to the most engaged people first.

## From Patch's own screens, before Patch is cancelled (Matthew started the cancellation 2 Dec)

- ~~Cammie's email designs~~: not needed. Cammie already has all her designs saved (2 Dec).
- ~~The birthday Open Play words and the full branch filters; the four missing welcomes, the Senior subjects and the "You're in!" body; each automation's exact settings~~: all in the 2 Dec export (see "Matched to Patch's real flows").
- ~~The Facebook group link~~: in the export (the Starter Community group). ~~The free-class booking page~~: not needed (the reminder goes after they book).
- ~~Automation 05 in full~~: from Matthew's screens, 2 Dec. Still to copy: the day of the month it ran.
- The links Patch kept only as tracking addresses: Hotel Polaris, and Patch's smartlinks (JOIN NOW, the review text link, the QR sign-up).
- Patch's contract: price, notice period and end date (from Tyler; the export shows BUNDLE-PATCH-FULL with a minimum of about $395 a month, unconfirmed).
- The From name and address behind Patch's email aliases (690136, 671745, 726121) and where replies went.
- Peak's answers on the price conflicts (table under "Matched to Patch's real flows").
- One last export of unsubscribes, bounces and complaints on the day Patch is switched off (`tools/patch-export.mjs`, then `cli.php supimport`).

## Open decisions for Matthew

All five were decided on 2 Dec 2026 (see "Matthew's decisions" above). Still to confirm with Tyler: CourtReserve's plan settings also say "auto-cancel 11 days past due", yet suspended paid plans in the 2 Dec pull have stayed suspended for weeks or months, so Peak may clear them by hand.

## Fact-check log

- Verified: the plan prices and cancellation terms quoted in the welcomes and DRAFT notes are from CourtReserve's membership-type list in the 1 Dec nightly pull (Starter and Play $7 an hour; Play "cancel 15 days in advance"; Unlimited $159 and 15 days' written notice; Senior Play $29 and $6/hour in Senior Open Play; Senior Unlimited $129 and 30 days' notice; Platinum $199). Patch's words are from `data/pulls/store/patch/templates.json` (23 Nov and 1 Dec pulls). Which Patch block is the Senior Play or Senior Unlimited welcome was worked out from the plans of the members each went to.
- Corrected: "FREE Unlimited" and "FREE Platinum" (comped) memberships were counted as paying members by the connector; they no longer are.
- Verified (2 Dec): the Flex and Student plan text and prices, and every plan's "suspend 10 days past due", from CourtReserve's membership-type list in the 2 Dec nightly pull. The failed-payment rule was checked against the 2 Dec member snapshot and the transactions store (counts only): 140 suspended accounts, 22 of them on paid plans (Starter 13, Play 6, Senior Play 2, Unlimited 1; the other 118 are Drop In, FREE or corporate and are never sent the payment email); 24 unpaid dues charges since October, 22 of them on active plans waiting for their charge (CourtReserve bills a day before the due date), so an unpaid charge alone is not treated as a failed payment.
- ~~Unresolved: the trigger timings are inferred from Patch's sends~~ (2 Dec, later): the triggers, waits, filters and words are now read from Patch's own automation settings (the 2 Dec read-only export), not inferred.
- Verified (2 Dec, later): every price in the welcomes against CourtReserve's membership-type list in the 2 Dec nightly pull (the conflicts are in the table above); the Drop In "You're in!" trigger against the 2 Dec member snapshot (counts only: 251 of 252 Drop In accounts opened since 1 Nov have the plan start on the account's first day); the birthday split against the same snapshot (counts only: 13,981 active Drop In accounts, 18 Non-Member Corporate, 2 Non-member Family, 1,214 with no plan); the PPU class names against the event-registration store ("Peak Pickleball University • 101 (Dinking/Dropping/Resetting)", "• 102 (Serves & Returns)", category "Peak Pickleball University / Classes"). The shadow's 19 Nov birthday count (27) against Patch's own sends that day (26).
- Verified (2 Dec, the replica): every Patch name, trigger, wait, split, exit and word of 05 to 16 is from the export's FLOW-DIGEST (Peak's own copy only, no member data); 05's figures are from Patch's list (the export of 05 itself stopped partway). Not verified, flagged in the Notes: every offer (10/15/20% off, the free court on renewal: "Patch's offer; Peak to confirm before use"); the 2025 Visitor vs Member perks tables; what each Patch smartlink pointed to; 10's At-Risk cut-off (ours, 120 days).
- Unresolved: Patch's "next_event_type = Intro to Pickleball" is not a CourtReserve category name; ours uses the "Learn to Play Pickleball" category, which holds Peak's free Intro classes. The billing minimum's unit (cents) is a reading of a number, not a statement from Patch. Whether "$12 per hour court fee" for Drop In is per person.

## Cammie's four blueprint journeys (5 Dec 2026, Matthew: "yes build 1 through 4"; SHADOW ONLY, nothing sends)

Built in the Peak workspace under "Cammie-blueprint additions": **members not playing** (an active paid member, 14/30/45 days after the last completed check-in; a check-in is the exit; once per absence), **regulars who are not members** (the numbers page's 3+ check-ins in 60 days, no paid plan of any status, de-duplicated rows; email, then one follow-up 14 days later; each step at most once per 90 days; saving line from their own court-booking fees if known, else the plan prices: Drop In $12 an hour, Peak Play $39 a month + $7 an hour, Peak Flex $99 a month with no hourly court fees; at most 30 a day), **first visit, no return** (7/14/30 days; not members, not anyone who signed up for a free or PPU class), **visit milestones** (10/25/50/100 completed visits, once ever each, recognition only). All email, marketing consent, words are DRAFT PLACEHOLDERs for Cammie.

- **Cap:** 2 marketing emails per person in 7 days across all of Peak (was 3); service emails not counted. Order (lower goes first): birthday 10, welcome and class moments 20, review ask 25, milestones 30, first visit 40, not playing 50, win-back 70, regulars pitch 80. A held-back message waits (not playing 5 days, first visit 3, milestones 7, birthday and win-back 7), then is skipped. The four are kept a week from the birthday and win-back emails (and those from them).
- **Overlaps noted:** Patch 13 "Member Recapture" (Off) does the same job as journey 1 at 30 and 65 days: run one or the other. Patch 05, 06, 07 and 10 (non-member pushes, all Off) aim at journey 2's people: leave them Off. "You're in!" and "Unlock your Starter" go to people journey 3 leaves out or long before day 7.
- **Shadow, counts only (14 days to 5 Dec, worked out afterwards on today's facts; today plus 6 days ahead):** not playing 207 / 79; regulars 360 / 186 (30 a day; the first days are the people who already qualify); first visit 169 / 64; milestones 45 / 6. Nobody gets more than 2 marketing emails in any 7 days.
- **Gaps:** members who have never checked in are not emailed (nothing to count from). Open-play fees are not in the saving line (a plan's "no hourly court fees" may not cover them); confirm Flex's wording with Peak. Replies: no reply-to is set yet.
