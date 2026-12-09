# A record for every cancel request: plan (9 Dec 2026)

**The problem (Tyler, 9 Dec):** self-service cancelling is off in the app, so members call or come in. Members later say they asked months ago, and Peak has no record to confirm. Tyler is "open to ideas".

**What the data shows:** staff already type notes in the cancellation reason box ("called to cancel", "emailed about cancelling", "walked in to cancel"), but of 1,001 real leavers, only about 120 say how the request came in and 208 have no reason at all. Ten paid records say the member was charged after asking, or someone forgot to enter the cancel (`cancellation-reasons-2026-12-09.md`). So the gap is real but small, and it is a habit problem more than a tool problem.

## What every request should record

1. Date and time the member asked
2. Member name (and member number)
3. How they asked (phone, front desk, email, text)
4. Who took it
5. Reason (one line; "didn't say" is fine)
6. Cancellation effective date (15 days before the next billing date, per Tyler)
7. Confirmation sent to the member (yes, date, how)

## Option A: CourtReserve itself (recommended to start)

CourtReserve's own help says: member profile > Membership tab > Cancel Membership. The popup has an optional **cancellation reason** and a **"Cancels On" date** that sets the exact day the membership ends in the system ([CourtReserve: Cancel a member's membership](https://intercom.help/courtreserve/en/articles/4836757-cancel-a-member-s-membership)). I found no separate member-notes field in the help pages I could reach; check the menu in Peak's account.

How: whoever takes the request enters the cancellation in CourtReserve **while the member is on the phone or at the desk**, with a Cancels On date, and writes the reason in a set format:
`PHONE | initials | asked 12/9 | moving` (channel, who took it, date asked, reason). The Membership Cancelled report Tyler ran already includes the reason column, so every request shows up there with no extra work.

- Good: no new tool, the record sits in the same place as billing, it stops the charge, and it makes the report better.
- Weak: the reason box is optional, so it only works if the desk always fills it. Confirmation to the member is not recorded (add "confirm sent" to the format). It does not catch an email or text that nobody has entered yet.

## Option B: a short form that writes to a sheet

A one-page form (Google Form or a page on Peak's own tools) with the 7 fields above; each submission becomes a row in a sheet Tyler can sort. The desk fills it after or while the member is on the call.

- Good: forces every field, catches requests that are not yet entered in CourtReserve, easy to count and search, and nothing to teach beyond one link on the desk computers.
- Weak: a second place to enter the same thing (double entry), so staff skip it when busy. I'd need Peak's Google account choice; nothing is created until Tyler OKs.

## Option C: a tile in the Peak app

A "Cancel request" tile on the Peak home screen (Matthew's own Peak app, the same one the desk and Tyler open) with the 7 fields, saving to a list Tyler and Cammie can see. It could also email the front desk inbox with a copy and send the member a confirmation (when email sending is on).

- Good: lives where staff already look, can send the member a confirmation, can show "due to cancel this week" so nothing is missed.
- Weak: it has to be built and kept up. Also double entry unless it later pushes into CourtReserve (not available; CourtReserve's API is read-only for us today).

## Recommendation

1. **Start now with Option A**, with one rule at the desk: *no cancel request ends until it is entered in CourtReserve with a Cancels On date and the 4-part reason.* It costs nothing and fixes most of the "no record" cases. Put the format on a sticky note by both desk computers.
2. **Add a confirmation step:** the person who took it sends the member a one-line email ("We have your cancellation, effective {date}") the same day and writes "conf sent" in the reason. This is the proof Tyler is missing.
3. **Review weekly:** Tyler's Monday billing check also reads the cancellation report for the last 7 days, to catch any request with no reason or no date.
4. **If after a month the desk still skips it, build Option C** (the tile), because it can prompt the confirmation. Option B is the cheaper fallback.

## Questions for Tyler

1. Who takes cancel calls: anyone at the front desk, or one or two people?
2. Does Peak's CourtReserve account show a notes field on the member profile, besides the cancel reason? (Check the menu name.)
3. Do members also ask by email or text? Which inbox, and who reads it?
4. Is he OK with a confirmation email from Peak to every member who cancels?
