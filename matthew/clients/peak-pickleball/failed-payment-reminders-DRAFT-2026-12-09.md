# DRAFT: declined dues payment, reminder to suspension to cancellation (9 Dec 2026)

**DRAFT. Nothing sent, scheduled or loaded anywhere.** For Tyler to OK, then Cammie for wording.

## What Tyler told us (email of 9 Dec)

- He usually runs **batch billing on Mondays**. He emails anyone whose payment declined, asking them to update their payment method in the app or contact the front desk.
- If it is still unpaid when he runs billing **the following week, he suspends the account**.
- He is not sure whether CourtReserve retries or emails on its own.
- Five accounts have been suspended since January and never cancelled. He wants: **"cancel the paid membership if the balance is still unpaid after a month on suspension."**
- He is **OK with a reminder email and text before the 10-day suspension.**

Facts from our own files: CourtReserve's plan settings suspend a plan 10 days past due (`patch-automations-2026-11-23.md`, section D). The 7 Dec draft `automation-emails-2026-12-07/15-payment-failed` goes out 11 days after the missed payment, i.e. after the suspension. These new messages go before it.

## Timeline

| Step | When | Channel | Who gets it |
|---|---|---|---|
| 1. Reminder | The day after a declined payment (Tuesday after Monday billing) | Email, and text if opted in | Paid member whose dues payment declined |
| 2. Last reminder (optional) | Day 7, before the Monday check | Email, and text if opted in | Still unpaid |
| 3. Suspension notice | Same day the account is suspended (day 10 or the Monday run) | Email, and text if opted in | Suspended account |
| 4. Cancellation notice | 30 days after the suspension, if the balance is still unpaid | Email (text only if opted in) | Suspended 30+ days |

## Limits to know before anything goes live

- **Texting is not live.** Peak's Twilio registration is pending (privacy policy and terms unpublished, EIN letter and sign-off outstanding; see `texting/README.md`). Until then the text versions are for later and the email is the only channel.
- **Email sending is also not on yet** in the automations tool. For now Tyler keeps emailing by hand on Mondays; these drafts are his wording.
- **Tyler's Monday batch** drives the timing. If he runs billing Monday and emails Monday or Tuesday, step 1 lines up with his habit. If billing is skipped a week, step 2 and 3 move with it.
- Text only goes to people who said yes to texts in CourtReserve (consent record: `texting/consent-record.md`). Include "Reply STOP to opt out."
- Do not send step 4 until Tyler confirms in writing what happens to the unpaid balance (see the open question below).

## Step 1: reminder

**Email**

Subject: Your Peak membership payment did not go through
(Alternate: A quick fix for your Peak membership)

> Hi {first_name},
>
> Your latest Peak Pickleball membership payment did not go through. This happens: a card expires or the bank declines it.
>
> To fix it, update your payment method in the CourtReserve app, or stop by the front desk and we will help. It takes a minute.
>
> If you do not update it, your membership will be suspended on {suspension_date} and you will not be able to book courts.
>
> If you meant to cancel, call us or stop by the front desk. We need at least 15 days' notice before your next billing date.
>
> Thanks,
> The Peak Pickleball Team
> (719) 377-4725

**Text**

> Peak Pickleball: Hi {first_name}, your membership payment didn't go through. Update your card in the CourtReserve app or at the front desk before {suspension_date} to keep playing. Reply STOP to opt out.

## Step 2: last reminder (optional)

**Email**

Subject: Last reminder: update your Peak payment method

> Hi {first_name},
>
> Your membership payment is still unpaid. Your membership will be suspended on {suspension_date} unless we get a working payment method before then.
>
> Update your card in the CourtReserve app, or stop by the front desk.
>
> Thanks,
> The Peak Pickleball Team

**Text**

> Peak Pickleball: Your membership payment is still unpaid. Update your card by {suspension_date} to avoid suspension. Reply STOP to opt out.

## Step 3: suspension notice

**Email**

Subject: Your Peak membership is on hold

> Hi {first_name},
>
> Because your payment did not go through, your Peak membership is now suspended. You can not book courts until it is paid.
>
> To turn it back on, update your payment method in the CourtReserve app or stop by the front desk, and we will take care of the rest.
>
> If we do not hear from you, we will cancel the membership after one month on hold.
>
> Thanks,
> The Peak Pickleball Team
> (719) 377-4725

**Text**

> Peak Pickleball: Your membership is on hold because the payment didn't go through. Update your card in the app or at the front desk to turn it back on. Reply STOP to opt out.

## Step 4: cancellation after one month suspended

**Email** (sent by the front desk or Tyler the day the membership is cancelled)

Subject: Your Peak membership has been cancelled

> Hi {first_name},
>
> Your Peak membership payment has been unpaid for a month, so we have cancelled your membership.
>
> [FILL: Tyler to say whether the unpaid balance stays owed, and how the member settles it.]
>
> You are always welcome back. Stop by the front desk or book a court as a Drop In, and we can sign you up for a plan again any time.
>
> Thanks,
> The Peak Pickleball Team
> (719) 377-4725

**Text** (only if opted in): skip. A cancellation is better as email and, if Tyler likes, a phone call.

## Questions for Tyler

1. Does CourtReserve retry a failed payment or email the member by itself? (He wasn't sure.) If it does, member may get two notices; ours would need to match.
2. Does the unpaid balance stay owed after cancelling? Step 4 has a [FILL] for it.
3. For the five accounts suspended since January: send step 4 to them, or call first? Suggest a call.
4. When he suspends or cancels, does the front desk or Tyler do it by hand in CourtReserve? (The log in `cancellation-log-plan-2026-12-09.md` should record these too.)
5. The last-reminder email (step 2): keep or skip? He only agreed to "a reminder email and text before the 10-day suspension".

## Fact-check log

- Verified from Tyler's email: Monday batch billing; emails declined payments; suspends on the next weekly run; cancel after a month on suspension; OK with reminder email and text.
- From our files, not CourtReserve itself: 10 days past due suspension.
- Not confirmed: whether CourtReserve retries or sends its own email; what happens to the balance.
- Phone (719) 377-4725 is the number in the existing drafts. Tyler's signature shows (302) 235-9517. Confirm which to print.
