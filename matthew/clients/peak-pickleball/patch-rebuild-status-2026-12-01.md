# Peak Pickleball: Patch rebuild in Outbox, status (1 Dec 2026)

**SHADOW ONLY. NOTHING SENDS.** Outbox works out who each email would go to, every day, and sends nothing. Sending is switched off in the code and for the Peak workspace, there is no Amazon SES account or key, and nobody (not Cammie, not Tyler, not a member) has been emailed or texted.

Matthew, 1 Dec 2026: "They want us to recreate it ... pull what we need and cancel it for them. And then start working on the rebuild." Tyler (Peak's GM) is cancelling Patch Retention. Patch sends nothing at the moment: Cammie switched every automation off on 23 Nov to redesign them.

Live page: https://traverseplatforms.com/outbox-092b0f/auto/?w=peak (Matthew's Outbox sign-in). How it works: `assistant/outbox/README.md`, "Peak's Patch rebuild". Plan: `outbox-patch-replacement-plan-2026-11-23.md`. Audit: `patch-automations-2026-11-23.md`.

## What is built (phase 1 of the plan, plus the newsletter composer pulled forward)

1. **The do-not-contact list.** Patch's own export (unsubscribes, bounces, spam complaints, drops; texts: STOP and unsubscribes) is loaded into Peak's suppression list, kept only as fingerprints with the reason and Patch's last-seen date. CourtReserve's own "unsubscribed from marketing email" flag now goes on the list for every account, every day (before, the poll only saw the recently changed ones). Any "no" wins and nobody is ever taken off. Counts: see "Numbers" below.
2. **Twelve automations, all in Shadow**, with Patch's own words (or the 23 Nov audit's, where Patch no longer holds them), marked DRAFT PLACEHOLDER so approval stays blocked until Cammie's redesign replaces them. In the order of their likely effect:
   - Birthday: 50% off Peak gear. Birth month, a few people a day (spread over days 1 to 28), 10 am, once a year.
   - "Thank you for visiting today!" Google review. The morning after a first check-in, 8 am, once per person.
   - Six plan welcomes, one per plan, as Patch had: Starter, Play, Unlimited, Senior Play, Senior Unlimited, Platinum. The morning after the plan starts, 8 am. Fixed: $7 an hour for Starter and Play (CourtReserve), 15 days' notice to cancel Play, and the Play welcome no longer points to the Starter Facebook group.
   - "You're in!" for a new free account. 9 am the next morning.
   - Free class: the reminder at 4 pm the day before, and "Unlock your Starter" at 8 am the morning after (it stops if they join).
   - Lapsed-member win-back: 36, 46 and 60 days after the last dues payment, for people with no paid plan now. Email only.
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

## Still needed before anything sends

1. **Amazon SES on Matthew's own AWS account**, with production access (out of the sandbox).
2. **The sending domain on peakpickleball.us** (for example mail.peakpickleball.us): SES DKIM (3 CNAMEs), a custom MAIL FROM with its MX and SPF records. Added only with Tyler's and Wes's OK, after confirming who owns the GoDaddy account. All additions; nothing existing changes.
3. **The From address, its display name and where replies go**: Cammie and Tyler choose.
4. **Cammie's own sign-in** as Peak's approver (Matthew makes it).
5. **Cammie's redesign of each email, and her approval of each one** in Outbox.
6. **Switching on one at a time**: Matthew switches sending on; then each automation goes on alone, about a week apart, watching bounces and complaints. The newsletter last, to the most engaged people first.

## From Patch's own screens, before Patch is cancelled

- Cammie's email designs: header images, photos and layout (Patch's API returns text only).
- The words of the Unlimited, Senior Play, Senior Unlimited and Platinum welcomes, the two Senior subjects, and the "You're in!" body (the API no longer returns them).
- Each automation's exact settings: trigger, delay, send window, audience filters and exit rules, to confirm the ones inferred from the sends.
- The links Patch kept only as tracking addresses: Hotel Polaris, the Facebook groups, the free-class booking page.
- Patch's contract: price, notice period and end date (from Tyler).
- Any forms, the review-request settings (the Google review link) and the From address and reply-to Patch uses.
- One last export of unsubscribes, bounces and complaints on the day Patch is switched off (`tools/patch-export.mjs`, then `cli.php supimport`).

## Open decisions for Matthew

- **Birthday timing.** Patch sent 23 to 41 a day, probably on each birthday. Outbox keeps only the birth month, so it spreads each month's birthdays over days 1 to 28. Sending on the actual birthday would mean keeping each member's birth day on the server.
- **Plan changes.** Patch welcomed "new or changed" plans, so an upgrade got the new plan's welcome. Outbox does the same; the audit suggested welcoming only brand-new members.
- **Flex and Student** have no welcome in Patch. The 15-day notice fix applies to Flex too, if Cammie wants a Flex welcome.
- **Win-back and suspended plans.** A plan suspended for an unpaid charge counts as "no paid plan", so the win-back reaches people whose card failed. A failed-payment email (audit D) would suit them better.
- **Service emails and consent.** The free-class reminder is marked a service email, but Peak's workspace still requires marketing consent for it (the plan's default). Tyler and Cammie decide.

## Fact-check log

- Verified: the plan prices and cancellation terms quoted in the welcomes and DRAFT notes are from CourtReserve's membership-type list in the 1 Dec nightly pull (Starter and Play $7 an hour; Play "cancel 15 days in advance"; Unlimited $159 and 15 days' written notice; Senior Play $29 and $6/hour in Senior Open Play; Senior Unlimited $129 and 30 days' notice; Platinum $199). Patch's words are from `data/pulls/store/patch/templates.json` (23 Nov and 1 Dec pulls). Which Patch block is the Senior Play or Senior Unlimited welcome was worked out from the plans of the members each went to.
- Corrected: "FREE Unlimited" and "FREE Platinum" (comped) memberships were counted as paying members by the connector; they no longer are.
- Unresolved: the trigger timings are inferred from Patch's sends (the audit's method), not read from Patch's settings; the four welcomes and "You're in!" body still need Patch's screens.
