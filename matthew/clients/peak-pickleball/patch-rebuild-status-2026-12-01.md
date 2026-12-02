# Peak Pickleball: Patch rebuild in Outbox, status (1 Dec 2026)

**SHADOW ONLY. NOTHING SENDS.** Outbox works out who each email would go to, every day, and sends nothing. Sending is switched off in the code and for the Peak workspace, there is no Amazon SES account or key, and nobody (not Cammie, not Tyler, not a member) has been emailed or texted.

Matthew, 1 Dec 2026: "They want us to recreate it ... pull what we need and cancel it for them. And then start working on the rebuild." Tyler (Peak's GM) is cancelling Patch Retention. Patch sends nothing at the moment: Cammie switched every automation off on 23 Nov to redesign them. **Matthew started the Patch cancellation on 2 Dec 2026.** Cammie already has all her email designs saved, so no design pull from Patch is needed.

## Matthew's decisions (2 Dec 2026)

1. **Birthday email:** stays spread over the birth month (days 1 to 28, a few a day). No birth day is kept. **Two branches, as Patch had** (Matthew's Patch screenshot, 2 Dec): Patch's "Birthday Email" was one daily schedule with two branches. Contacts whose CourtReserve membership is not "Non-Member" / not "Non-Member Corporate" (more conditions were cut off in the screenshot) got "Celebrate your birthday with 50% OFF Peak gear!". Contacts whose membership contains "Non-Member" got "Celebrate with 50% OFF Open Play for you + a friend". Patch matched the birthday's month and day to today; Matthew chose to keep the spread. Outbox now has two automations on the same spread days: **Birthday (members)**, for anyone on a paid plan, gets the gear email. **Birthday (non-members)**, for anyone with no paid plan (Drop In, non-members), gets the Open Play + a friend email. Both are promotional (marketing consent). The Open Play email has Patch's subject only: Patch's API no longer returns its words or offer terms, so they are DRAFT PLACEHOLDER brackets until they are copied from Patch's screens. Built to the visible conditions; the full filter text comes later from Matthew's screenshots. A member whose paid plan is suspended counts as having no paid plan, so they get the Open Play version.
2. **Plan welcomes:** keep sending on new plans and on plan changes or upgrades, as Patch did. No change.
3. **Flex and Student welcomes:** added (Patch had none). Two new automations in the same style as the other plan welcomes, DRAFT PLACEHOLDER words, Shadow. The plan facts are only what CourtReserve's own plan text states (2 Dec pull): Flex $99 a month, no hourly court fees, no contract, billed monthly, cancel 15 days in advance, book 7 days ahead, 5% military/senior discount, Family Plan; Student $9 a month ($99 a year), $6 an hour, no contract, billed monthly, book 7 days ahead (CourtReserve states no notice period for Student, so the email gives none). Cammie reviews them before anything could send.
4. **Failed payments:** a new "Your payment didn't go through" email (short and plain: their membership payment didn't go through; update the card in CourtReserve or at the front desk; (719) 377-4725). DRAFT PLACEHOLDER, Shadow. Those members no longer get the win-back. **The rule:** the plan is a paid plan type (not Drop In, FREE/comped, staff or sponsor) and its CourtReserve status is **Suspended**. CourtReserve suspends a plan 10 days after an unpaid due date (every Peak plan type is set that way), and while it is suspended the next payment date stays on the missed one. The email counts from that missed date (or, if there is no date, the earliest unpaid Membership Dues charge in the nightly pull) and goes 11 days after it at 10 am, the morning after the suspension. Someone who pays first is no longer suspended and gets nothing. A suspension from months ago is not emailed now.
5. **Consent:** emails about something the person booked or their own membership are **service** emails and go to everyone involved who has not unsubscribed, bounced or complained (the do-not-contact list always wins): the free-class reminder, the plan welcomes (Flex and Student included) and the payment email. **Promotional** emails still need CourtReserve marketing consent: the birthday offer, the Google review ask, "You're in!", "Unlock your Starter", the win-back and every newsletter. Each automation now carries this (Rules, "Email type"), its drawer says "Goes to: everyone who booked" (or who starts the plan, or whose payment didn't go through) or "Goes to: people who said yes to marketing email", and the Status tab's counts follow it.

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
- **Peak's suppression list now:** 4,201 accounts by CourtReserve id (1,498 of them added from CourtReserve's own unsubscribe flag by the first roster; the rest from Patch's per-message unsubscribes, bounces, drops and complaints, loaded since 29 Nov), 1,946 email fingerprints, 1,054 phone fingerprints (for texts later). CourtReserve's text-alert unsubscribe flag is set on 0 accounts.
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
- The words and offer terms of the birthday "50% OFF Open Play for you + a friend" email, and the Birthday Email's full branch filters (Matthew is sending screenshots).
- The words of the Unlimited, Senior Play, Senior Unlimited and Platinum welcomes, the two Senior subjects, and the "You're in!" body (the API no longer returns them).
- Each automation's exact settings: trigger, delay, send window, audience filters and exit rules, to confirm the ones inferred from the sends.
- The links Patch kept only as tracking addresses: Hotel Polaris, the Facebook groups, the free-class booking page.
- Patch's contract: price, notice period and end date (from Tyler).
- Any forms, the review-request settings (the Google review link) and the From address and reply-to Patch uses.
- One last export of unsubscribes, bounces and complaints on the day Patch is switched off (`tools/patch-export.mjs`, then `cli.php supimport`).

## Open decisions for Matthew

All five were decided on 2 Dec 2026 (see "Matthew's decisions" above). Still to confirm with Tyler: CourtReserve's plan settings also say "auto-cancel 11 days past due", yet suspended paid plans in the 2 Dec pull have stayed suspended for weeks or months, so Peak may clear them by hand.

## Fact-check log

- Verified: the plan prices and cancellation terms quoted in the welcomes and DRAFT notes are from CourtReserve's membership-type list in the 1 Dec nightly pull (Starter and Play $7 an hour; Play "cancel 15 days in advance"; Unlimited $159 and 15 days' written notice; Senior Play $29 and $6/hour in Senior Open Play; Senior Unlimited $129 and 30 days' notice; Platinum $199). Patch's words are from `data/pulls/store/patch/templates.json` (23 Nov and 1 Dec pulls). Which Patch block is the Senior Play or Senior Unlimited welcome was worked out from the plans of the members each went to.
- Corrected: "FREE Unlimited" and "FREE Platinum" (comped) memberships were counted as paying members by the connector; they no longer are.
- Verified (2 Dec): the Flex and Student plan text and prices, and every plan's "suspend 10 days past due", from CourtReserve's membership-type list in the 2 Dec nightly pull. The failed-payment rule was checked against the 2 Dec member snapshot and the transactions store (counts only): 140 suspended accounts, 22 of them on paid plans (Starter 13, Play 6, Senior Play 2, Unlimited 1; the other 118 are Drop In, FREE or corporate and are never sent the payment email); 24 unpaid dues charges since October, 22 of them on active plans waiting for their charge (CourtReserve bills a day before the due date), so an unpaid charge alone is not treated as a failed payment.
- Unresolved: the trigger timings are inferred from Patch's sends (the audit's method), not read from Patch's settings; the four welcomes and "You're in!" body still need Patch's screens.
