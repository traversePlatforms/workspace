# Why Peak members cancel: breakdown of Tyler's membership report (Wed 9 Dec 2026)

Source: `MembersReport_2026-12-09_12-19-PM.xlsx`, run by Tyler in CourtReserve (Reports > Membership, "Membership Cancelled From / To") and attached to his email of 9 Dec. The file is in `data/from-tyler-2026-12-09/` (private, untracked). **This document has totals only: no member names, emails or phone numbers.**

## What the report holds

- 3,284 rows: one row per membership record (a member who changed plans has several rows). 3,261 are Cancelled and 23 are still Active.
- Cancelled dates run **2 Oct 2024 to 9 Dec 2026**.
- Only 7 rows are from 2024 and 617 from 2025. Of the real paid-plan cancellations (below), 98% are dated Oct 2025 or later (13 of 891 are earlier). Treat the first year as thin.
- "Cancellation Reason" is **free text typed by whoever cancelled** (849 different spellings). I grouped it by keywords. About 8% of paid cancellations could not be placed ("Other / unclear"). Treat every count as approximate to within a few percent.

## Step 1: most "cancellations" are not people leaving

Of 3,261 cancelled rows:

| What the reason says | Rows | Share |
|---|---|---|
| Staff housekeeping: "Admin changed Member Membership" (976), "pre-purchased by an admin" (about 530, one per staff member), test, duplicate, free/complimentary, expired | 1,581 | 48% |
| "Canceled by admin" with nothing else | 182 | 6% |
| "Auto Cancel" (system) | 134 | 4% |
| No reason typed | 12 | under 1% |
| **Member moved to another plan** ("Member has updated Membership" 225, upgrades, family plan, etc.) | 351 | 11% |
| **A member actually left or stepped down** (the rest) | **1,001** | 31% |

The 1,001 are on 899 different members. Of the 1,001 records, **891 were paid recurring plans** (monthly or annual dues above $0); the other 110 were Drop In or free records. Everything below is the **891 paid-plan cancellations**.

The 316 "canceled by admin" and "auto cancel" rows have no reason, so I can't tell if they were member-driven. They are left out.

## Step 2: reasons for the 891 paid-plan cancellations

| Reason (my grouping) | Count | Share |
|---|---|---|
| Travel / away for a stretch (out of town, vacation, snowbird, "for a month") | 139 | 15.6% |
| Cancel request with no reason given (called, emailed, walked in) | 138 | 15.5% |
| Injury, surgery, health | 130 | 14.6% |
| Not using it enough | 99 | 11.1% |
| Dropped to Drop In or a cheaper plan | 81 | 9.1% |
| Moving away | 72 | 8.1% |
| Other / unclear | 70 | 7.9% |
| Plays elsewhere or too far ("Springs", other pickleball places, outdoors; the notes don't say which Springs) | 47 | 5.3% |
| Busy, work, time, personal | 37 | 4.2% |
| Payment problem (declined, unpaid, "update payment profile") | 37 | 4.2% |
| Cost | 13 | 1.5% |
| Dislikes something (rules, sign-in hassle, ownership, open play format, card on file) | 11 | 1.2% |
| Charged after asking to cancel, or cancellation never set up | 10 | 1.1% |
| Wanted one month only | 7 | 0.8% |

Price is not what people say: **cost is named in 13 of 891**.

## Step 3: by membership type (paid-plan cancellations)

| Plan | Cancellations | Median days on that plan | Top reasons (counts) |
|---|---|---|---|
| Peak Starter | 303 (34%) | 64 | no reason 42, not using 41, injury 36, dropped to Drop In 36, unclear 29 |
| Peak Play | 267 (30%) | 89 | no reason 52, travel 41, not using 40, injury 27, moving 25 |
| Peak Unlimited | 187 (21%) | 74 | travel 44, injury 36, no reason 35, moving 16, dropped 14 |
| Peak Senior Play | 97 (11%) | 73 | travel 22, injury 20, unclear 12, moving 10 |
| Peak Senior Unlimited | 27 (3%) | 88 | travel 11, injury 10 |
| Platinum, Flex, sponsor plans | 8 | n/a | too few to read |

The report has no count of current members per plan, so these are volumes, not churn rates. Starter is the biggest source of leavers, but it is also the plan most people join on (310 of 336 converts paid $35 first, per `meta-ad-plan-2026-11-23.md`).

## Step 4: by month (paid-plan cancellations, by the date the cancellation was entered)

| 2025 | | 2026 | |
|---|---|---|---|
| Apr-Aug | 4 | Jan | 74 |
| Sep | 9 | Feb | 71 |
| Oct | 36 | **Mar** | **100** |
| Nov | 63 | Apr | 79 |
| Dec | 63 | May | 66 |
| | | Jun | 64 |
| | | Jul | 56 |
| | | Aug | 65 |
| | | Sep | 48 |
| | | Oct | 42 |
| | | Nov | 47 |
| | | Dec (to the 9th) | 4 |

March 2026 was the high point (100). October and November 2026 are the two lowest full months since Oct 2025. One winter of data cannot show seasonality; the Meta plan already says to compare against the same weeks last year.

## Step 5: how long they stayed

Days from the plan's start date to the date the cancellation was entered, per plan record (a member who switched plans starts a new clock, so this is time on that plan, not total membership). The end date is a median 3 days after the entry date.

| Time on the plan | Count | Share |
|---|---|---|
| 30 days or less | 241 | 27% |
| 31 to 60 | 156 | 18% |
| 61 to 90 | 126 | 14% |
| 91 to 180 | 217 | 24% |
| 181 to 365 | 137 | 15% |
| Over a year | 14 | 2% |

Median 72 days, mean 101. **59% are gone within 90 days.** Starter: 74 of 303 (24%) gone within 30 days, 145 (48%) within 60.

## The five most useful findings

1. **Only about a third of the report is real churn.** 3,261 cancelled rows shrink to 891 paid-plan cancellations. Quote 891, not 3,261.
2. **A third of leavers say they are stepping away, not quitting.** Travel (139), injury (130) and busy (37) together are 306, or 34%; 84 of the travel/injury/pause rows say outright they plan to come back. A hold option or a return-date reminder is the cheapest save. (I could not confirm from CourtReserve's docs whether it offers a membership freeze; check.)
3. **Over a quarter leave within 30 days of starting.** 27% within 30 days, and Starter is worst (48% gone within 60). The first month is where onboarding, the 2 included PPU classes and the "Members not playing" emails matter most.
4. **We don't know why 23% left** (138 "called to cancel, no reason" plus 70 unclear). Front desk takes the call and does not ask or record. That is the same gap Tyler named about cancellations with no record. See `cancellation-log-plan-2026-12-09.md`.
5. **Price is almost never the reason (13 of 891), but billing and process are:** 37 payment problems plus 10 people charged after asking to cancel or whose cancellation was never entered. Small in number, high in complaints. See `failed-payment-reminders-DRAFT-2026-12-09.md`.

## Fixable first (ranked by size)

1. Not using it enough, dropped to Drop In: 180 (20%). Fix: the 14/30/45-day "Members not playing" emails (drafted 7 Dec), and offer Flex or a pause before they go.
2. Temporary stops (travel, injury, pause): 306 (34%). Fix: offer a hold, then a "welcome back" at their return date.
3. No reason on file: 208 (23%). Fix: ask one question and write the answer in the cancel box.
4. Early drop-off: 241 within 30 days. Fix: week-1 check-in and class follow-up. This is a guess from the pattern; the report cannot say why.
5. Payment and process: 47 (5%). Fix: the reminder before suspension; a written cancel record.

Not much to fix: moving away (72), plays elsewhere (47), cost (13).

## Method and limits

- Rows with Status "Cancelled" only; 23 Active rows ignored. Plan-change, staff housekeeping, auto-cancel and admin-cancel rows are not counted as leavers (Step 1).
- Keyword grouping by me, one pass, not hand-checked row by row.
- Reasons are what staff typed, sometimes "per Scott" or just "na". Reasons are staff's summary, not the member's words.
- The report does not show current members per plan, so no churn rate.
- Suspended accounts: 138 rows carry a suspended date; 65 of them have a payment reason. The report only lists cancelled memberships, so it can't show the five long-suspended accounts Tyler mentioned.
