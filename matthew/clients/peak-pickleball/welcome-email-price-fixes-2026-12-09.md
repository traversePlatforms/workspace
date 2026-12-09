# Welcome-email price and notice fixes, from Tyler's answers (Wed 9 Dec 2026)

**Update 9 Dec 2026: Matthew said "Go ahead and fix the emails." The fixes marked Done below were applied the same day (see "Status after the fix" at the end). Nothing was switched on or started sending.**

## Where I looked

- **LIVE** = the Peak automations in the Outbox (`/outbox-092b0f/auto`), read-only through the server (`outbox-auto-data/ws/peak/automations.json`, latest version of each email). Every one is in Shadow or Draft: nothing sends.
- **DRAFT** = the 7 Dec rewrites in `automation-emails-2026-12-07/` (`NN-name.txt`). These are not loaded live except the full-design ones noted.
- **DOC** = planning files that repeat the wrong facts.

Tyler's facts (his email of 9 Dec): 15 days' notice before the next billing date for ALL memberships; court reservations cancel at least 4 hours before; Senior Play court $6 an hour during senior programming since 1 Oct 2026; Senior Unlimited $129 (price protected to 1 Oct 2027) and closed to new members; seniors 60+ join Peak Unlimited $159 with 5% off (= $151.05); 5% veteran discount; the two discounts do not stack; Starter is monthly only; cancelling is by phone or at the front desk (self-service is off in the app).

## The standard lines to paste

**Cancellation line (every plan email):**
> To cancel your membership, call us or stop by the front desk at least 15 days before your next billing date. Cancelling is not available in the app.

**Court line (every plan email; already close):**
> Court reservations are cancelled separately: cancel at least 4 hours before to avoid a fee.

**Discount line (Starter, Play, Flex, Unlimited):**
> Veterans get 5% off. Ask the front desk. Discounts do not combine.

**Senior line (add to the Unlimited welcome and the win-back plan grid where Unlimited is shown):**
> Players 60 and over get 5% off Peak Unlimited: $151.05 a month instead of $159. Ask the front desk to apply it.

## Every line to fix

"Status" says what is wrong. W = wrong fact, M = missing (Tyler's rule is not stated), R = reword.

| # | Where | Line now | Status | Corrected wording |
|---|---|---|---|---|
| 1 | LIVE `welcome-starter` | "Just $35/month (or $399/year)" | W | "$35 a month. Peak Starter is monthly only." (Tyler: no $399 year) |
| 2 | LIVE `welcome-platinum` | "Just $199/month (cancel anytime with 30 days' notice)" | W | "$199 a month." + the cancellation line |
| 3 | LIVE `welcome-play` | "$39/month - cancel anytime with 15 days' notice" | R | "$39 a month." + the cancellation line ("anytime" is not what Tyler said) |
| 4 | LIVE `welcome-flex` | "Cancel anytime with 15 days' notice" | R | the cancellation line |
| 5 | LIVE `welcome-starter` | (no notice line) | M | add the cancellation line |
| 6 | LIVE `welcome-unlimited` | (no notice line) | M | add the cancellation line and the senior line |
| 7 | LIVE `welcome-senior-play` | (no notice line) | M | add the cancellation line |
| 8 | LIVE `welcome-senior-unlimited` | (no notice line) | M | add the cancellation line |
| 9 | LIVE `welcome-student` | (no notice line) | M | add the cancellation line (Tyler said all memberships) |
| 10 | LIVE `welcome-senior-play` | "Special $6/hour rate during Senior Open Play (8:00 AM - 12:00 PM)" | R | "$6 an hour for court time during senior programming." (Tyler: "during senior programming", not only the 8 to 12 open play; confirm with him if the hours should still be printed) |
| 11 | LIVE `welcome-senior-play` | "Individual court reservations & regular open play sessions: $10/hour" | unconfirmed | Tyler did not answer this. Keep [FILL: rate outside senior programming; Patch said $10, Drop In is $12] |
| 12 | LIVE `welcome-senior-unlimited` | "Just $129/month - billed month-to-month" | M | "$129 a month, billed month to month. Your rate is price protected until 1 October 2027." |
| 13 | LIVE `welcome-senior-unlimited` | (nothing on who can join) | M | This plan is closed to new members, so this welcome should only ever reach people already on it. See "Decisions" below. |
| 14 | LIVE `welcome-starter` | "Military discount available" | R | the discount line (veteran, 5%, does not combine) |
| 15 | LIVE `welcome-play` | "5% military discount available" | R | the discount line |
| 16 | LIVE `welcome-flex` | "5% military/senior discount available" | R | **Hold.** Tyler's answer covers Unlimited, not Flex. CourtReserve and the website disagree on Flex (already on the list for Tyler). Use the discount line only after he confirms |
| 17 | LIVE `free-class-follow-up` v2 | "a military discount is available" | R | the discount line |
| 18 | LIVE `win-back` step 1 | "Senior Play: $29/mo. For players 55+ $6 an hour at Senior Open Play, 8 am-12 pm" | R | "Senior Play: $29 a month. $6 an hour during senior programming." Age: see "Not confirmed" |
| 19 | DRAFT 06 Starter | "A military discount is available." and no notice line | R, M | discount line + cancellation line (draft already has no $399) |
| 20 | DRAFT 07 Play | "To cancel, give us 15 days' notice." / "5% military discount available." | R | cancellation line / discount line |
| 21 | DRAFT 08 Unlimited | no notice line | M | cancellation line + senior line |
| 22 | DRAFT 09 Senior Play | "$6 an hour during Senior Open Play, 8:00 am to 12:00 pm." and no notice | R, M | "$6 an hour during senior programming." + cancellation line; keep the [FILL] for outside programming |
| 23 | DRAFT 10 Senior Unlimited | "$129 a month, billed month to month." and no notice | M | add the price-protection sentence (row 12) + cancellation line |
| 24 | DRAFT 11 Platinum | no notice line | M | cancellation line (the live one says 30 days: row 2) |
| 25 | DRAFT 13 Flex | "$99 a month ... To cancel, give us 15 days' notice." | R | cancellation line |
| 26 | DRAFT 14 Student | no notice line | M | cancellation line |
| 27 | DRAFT 02 Starter unlock | "a military discount is available" | R | discount line |
| 28 | DRAFT 12a win-back | "Senior Play ... $6 an hour at Senior Open Play, 8 am-12 pm" | R | same as row 18 |
| 29 | DOC `patch-automations-2026-11-23.md` line 193 | "15 days' cancellation notice for Play and Flex" | R | all plans |
| 30 | DOC `patch-automations-2026-11-23.md` line 400 and `needs-from-tyler.md` item 27 | "Play's notice period (15 or 30 days)" and "$6 / 30 days" | answered | mark answered: 15 days, all plans. The $6 vs $7 court rate for Starter and Play was not in Tyler's answers: still open |

**Count:** 30 lines. Plainly wrong facts: 2 in the live templates (rows 1 and 2). Missing the notice rule: 10 emails (rows 5 to 9, 21, 23, 24, 26 and the Starter draft in 19). The rest are wording changes (discount, senior hours, "anytime").

## Decisions for Cammie and Tyler (not mine to make)

1. **Welcome-senior-unlimited.** The plan is closed to new members and a welcome fires when a plan starts. Either switch it off or let it fire only for the move to $129 on 1 Oct, which is past. Suggest off, and let the Unlimited welcome carry the senior line. Her call.
2. **Annual lines.** "Pay yearly and save 5%. Annual plans are not refundable if cancelled" is in drafts 07, 08, 09, 10, 11. Tyler did not mention annual. The member list shows "Unlimited Annual" and "Platinum Annual" exist. For annual plans, "15 days before your next billing date" may not read right. Ask Tyler how annual cancellation works, and whether Senior Play and Senior Unlimited have a yearly option at all.
3. **Phone number in the cancel line.** The drafts use (719) 377-4725 in the footer. Tyler's own signature shows (302) 235-9517. Confirm the front desk number to print.

## Not confirmed (left as it is)

- **Senior age: 55 or 60.** The drafts and win-backs say "players 55+" (Senior Play, Senior Club). Tyler said "seniors 60+" for the 5% Unlimited discount. They may be two different rules. Ask.
- Starter and Play court rate $7 vs $6 (the live text uses $7, as CourtReserve's plan text says). Student $6 vs $7. Flex hours and discounts. Drop In $12 per person or per court. None were in Tyler's answers.
- Senior Unlimited hours (8 am to 2 pm): taken from CourtReserve's plan text; Tyler's answer gave the price only.
- The website says "Cancel anytime" on /membership/ in one place (`website-plan-2026-11-23.md` line 36). It should match the 15-day rule. Not part of this task.

## Status after the fix (9 Dec 2026)

Live: each change is a NEW VERSION of the email in the Peak Emails app (old version kept; "Put this back" restores it). Backup of the whole file before: `~/upload-backups/peak-automations.before-emailfix-20261209.json` on the server. Every email is still Shadow; on/off, pause, rules and audiences are unchanged. Nothing sends.

| Row | Status | Where it landed |
|---|---|---|
| 1, 5, 14 | Done 9 Dec | LIVE `welcome-starter` v2 |
| 2 | Done 9 Dec | LIVE `welcome-platinum` v2 |
| 3, 15 | Done 9 Dec | LIVE `welcome-play` v2 |
| 4 | Done 9 Dec | LIVE `welcome-flex` v2 (discount line left: row 16) |
| 6 | Done 9 Dec | LIVE `welcome-unlimited` v2 |
| 7, 10 | Done 9 Dec | LIVE `welcome-senior-play` v2 |
| 8, 12 | Done 9 Dec | LIVE `welcome-senior-unlimited` v2 |
| 9 | Done 9 Dec | LIVE `welcome-student` v2 (the placeholder note about "no cancellation notice" updated) |
| 11 | Not changed 9 Dec | Unconfirmed: the $10/hour line stays, still to confirm with Tyler |
| 13 | Held 9 Dec | Decision for Cammie (switch off or not); nothing changed |
| 16 | Held 9 Dec | Flex discount: waits for Tyler |
| 17 | Done 9 Dec | LIVE `free-class-follow-up` v3 (full design: HTML and plain text) |
| 18 | Done 9 Dec | LIVE `win-back` step 1 v3 (full design: HTML and plain text; "For players 55+" kept, age unconfirmed) |
| 19 to 26 | Done 9 Dec | DRAFT files 06, 07, 08, 09, 10, 11, 13, 14 (`.txt` and `.html`) |
| 27 | Done 9 Dec | DRAFT 02 (`.txt` and `.html`) |
| 28 | Done 9 Dec | DRAFT 12a (`.txt` and `.html`) |
| 29 | Done 9 Dec | `patch-automations-2026-11-23.md` line 193 |
| 30 | Done 9 Dec | `patch-automations-2026-11-23.md` line 400 and `needs-from-tyler.md` item 27: notice marked answered; the $6 vs $7 court rate stays open |

Not touched: "Decisions for Cammie and Tyler" and "Not confirmed" above. Annual lines and the phone number were left as they were. The generated previews (`automation-emails-2026-12-07/previews/`, `automation-emails-review.pdf`) were not rebuilt and still show the old wording.
