# Peak Pickleball texting: what we need from Peak (2 Dec 2026)

**Route changed 4 Dec 2026 (Matthew: "I own this account, it's a service I am providing for Peak... They are paying the costs"):** the Twilio account is MATTHEW's, signed up with m.sharpe@traverseplatforms.com; inside it the business profile is still ST4C Holdings LLC (direct customer), since carriers register the business that texts. Peak pays the costs (Peak's card on the account, or Matthew bills Peak). Becomes a Traverse ISV setup once the LLC exists. Items 8-9 below are superseded.

Old route (2 Dec 2026): Peak opens **its own Twilio account in ST4C Holdings LLC's name** now; it moves under Traverse Platforms later, once Traverse's LLC exists. Nothing has been signed up for, bought or sent.

## Checklist

| # | Item | What exactly | Have it? |
|---|---|---|---|
| 1 | Exact legal name | As printed on the IRS EIN letter (CP 575 or 147C). Twilio: "must be the exact legal name on the EIN document". A photo or PDF of the letter is best | We have "ST4C Holdings LLC"; needs checking against the letter |
| 2 | EIN | Format 00-0000000 | **No** |
| 3 | Business address | As registered | Have: 1730 Briargate Blvd, Colorado Springs, CO 80920 (confirm it matches the IRS letter) |
| 4 | Website | Working, matches the business, not login-gated | Have: peakpickleball.us |
| 5 | Business type | Twilio's list: "Limited Liability Corporation" | Have (LLC); confirm |
| 6 | Industry | Twilio's list; proposed `HOSPITALITY` (no sports or fitness option exists; `CONSUMER` is the other fit) | Peak to OK |
| 7 | Authorised representative | Name, exact job title, position (Twilio's list: Director, GM, VP, CEO, CFO, General Counsel, Other), email (not a free Gmail-type address), mobile phone | **No** (Tyler as GM, or Scott) |
| 8 | Who pays Twilio | A Peak card on Peak's own Twilio account. About $61 one-time to register, about $10 a month for the campaign plus $1.15 a month for the number, plus per-text costs (about $37-$40 a month for 3,000 texts; research file §1, §3) | **No** |
| 9 | Who opens the account | A Peak person's sign-in (Peak owns it); Matthew gets a user login or an API key | **No** |
| 10 | Expected monthly volume | Planning figure below; Peak to confirm | Estimate only |
| 11 | Privacy policy and terms | Peak's OK and attorney review of the two drafts, then published on peakpickleball.us | **No** (drafts ready) |
| 12 | Opt-in screenshots | CourtReserve's text pop-up with its disclosure wording, and the Notifications screen, from a staff test account | **No** |
| 13 | Consent decision | Whether the 2,913 CourtReserve yeses cover the new number (consent-record.md §4) | **No** (Peak + attorney) |
| 14 | Who answers replies | Members can reply to a local number. Whose phone or inbox do replies go to? | **No** |
| 15 | Contact email for HELP replies and the policies | e.g. info@peakpickleball.us | Confirm |
| 16 | Message frequency ceiling | A number for the privacy policy, e.g. "no more than 4 a month" | **No** |

**Volume, planning figure (estimate, Peak to confirm):** about 2,900 people have said yes to texts. The rebuilt automations would text a few hundred people a month (come-back offers, birthdays, expired memberships, payment problems). One text to everyone (like the "new number" text) is about 2,900. Say **up to about 5,000 texts a month**, most months far fewer.

Sources: Twilio docs "Collect business info for A2P 10DLC" (dateModified 30 Oct 2026, read 2 Dec 2026) for items 1, 2, 5, 6, 7; costs from texting-provider-research-2026-12-02.md (read on Twilio's pages 2 Dec 2026).

---

## Email to Tyler and Scott (plain text, for Matthew to send)

To: Tyler, Scott
Subject: Texting for Peak: what we need to register the new number

Hi Tyler and Scott,

To get Peak texting again, Peak needs its own Twilio account (the texting company) in ST4C Holdings LLC's name, and the carriers need Peak registered before they deliver anything. Nothing has been signed up for or sent yet. Here is what I need from you:

1. A photo or PDF of ST4C's IRS EIN letter (CP 575 or 147C). The registration has to match its legal name exactly.
2. The EIN.
3. Who signs off for Peak: name, job title, work email and mobile number (Tyler or Scott).
4. Which card pays Twilio, and who at Peak should own the login. Setup is about $61 one-time, then roughly $12 a month plus about 1 to 1.5 cents per text.
5. Your OK on the privacy policy and terms pages for the website (drafts attached). Your attorney should look them over before they go up. The carriers will not approve texting without them.
6. Screenshots of the text-message sign-up window members see in CourtReserve, and the Notifications screen, from a staff test account.
7. A yes or no from you and your attorney on whether members who agreed to texts in CourtReserve can be texted from a new number. My suggestion is that the first text from the new number tells them it's Peak and how to stop.
8. Who should get members' replies to texts.
9. Roughly how many texts a month you expect, and the most a member should get in a month.

Once I have 1 to 4, registration takes about 2 to 3 weeks. Nothing goes to members without your yes.

Sent from J.A.R.V.I.S., Matthew's assistant, on his behalf. If anything here looks off, reply and Matthew will sort it out.

---

## Fact-check log

- Verified (2 Dec 2026): Twilio brand fields and allowed values (business type, industry list, job positions, email rule) from Twilio docs dateModified 30 Oct 2026. Costs from the 2 Dec research file (Twilio's own pages). Monthly figure in the email: $10 campaign (TCR table via Telnyx, 22 Jul 2025; Twilio's own range $1.50-$10) + $1.15 number = about $12; per text $0.0083 + carrier fee about $0.003-$0.005 = about 1.1-1.3 cents (rounded in the email to "about 1 to 1.5 cents").
- Estimate, not verified: monthly volume.
- Not checked: whether Twilio accepts `HOSPITALITY` for a sports club without question; it is the closest listed value.
