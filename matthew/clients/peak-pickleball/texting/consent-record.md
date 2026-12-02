# Peak Pickleball: text consent record (2 Dec 2026)

**DRAFT for Peak and its attorney. Nothing has been texted. Counts only; no member names, numbers or emails are in this file.**

This is the written record of how Peak's members agreed to texts, which the Twilio registration asks for (the "message flow" / opt-in description) and which CTIA expects senders to keep (Messaging Principles and Best Practices, May 2023, §5.1.2).

## 1. Where the consent lives: CourtReserve

Peak's members said yes or no to texts inside **CourtReserve**, Peak's booking system, not in Patch.

**How CourtReserve asks** (CourtReserve help article "Text Alerts", dated 21 Oct 2026, read 2 Dec 2026):
- When a player logs in, CourtReserve shows a **Text Message opt-in pop-up**.
- The choices are **marketing** alerts and/or **organization** alerts. "By default, the page enables all text message alerts" (both boxes start ticked).
- To opt in to either, the player must also **tick a disclosure box** and press Save. Ticking the opt-out box stops all texts.
- Players can change this later in the Member Portal or app, under **Notifications**.
- The article does not quote the disclosure wording, does not mention STOP, and does not say whether the consent may be used by a texting provider outside CourtReserve.

**Still needed from Peak:** screenshots of (a) the pop-up and its disclosure text, (b) the sign-up page's text section if there is one, and (c) the Notifications screen, taken by Peak's staff (a test account, not a member's). Twilio needs these hosted at a public link because CourtReserve's screens sit behind a login (Twilio docs, "Collect business info for A2P 10DLC", dateModified 30 Oct 2026: "If opt-in isn't publicly visible at the URL, provide hosted screenshots").

## 2. What the nightly pull shows (counts only, CourtReserve pull of 2 Dec 2026)

The read-only nightly pull (`tools/cr-pull.mjs`, `/api/v1/member/get` with `includeMarketingConsent=true`) keeps three consent fields per account and drops names, phones and emails. It also keeps CourtReserve's unsubscribe flags.

| Field | Accounts |
|---|---|
| All accounts | 16,361 |
| `SmsOptedIn` = yes (marketing texts) | **2,913** (23 Nov pull: 2,882; 1 Dec: 2,910) |
| `SmsAnswered` = yes (the person answered the text question) | 6,141 |
| Answered and said no | 3,228 |
| Never answered | 10,220 |
| `UnsubscribeFromMarketingTextAlerts` | 3,228 (the same accounts as "said no"; none of the 2,913) |
| `UnsubscribeFromOrganizationTextAlerts` | 2,398 (**18 of the 2,913** have this flag) |
| `EmailOptedIn` (for comparison) | 13,848 |

**When the 2,913 accounts were created** (account creation date, not the consent date): 1,247 before July 2025, **1,666 in July 2025 or later**, after Patch stopped texting. So most of the yes answers were never used by Patch; they were given to Peak in CourtReserve.

**What the pull does not hold:** when each person said yes, the exact wording they saw, or the phone number. CTIA §5.1.2 lists what a sender should keep (timestamp, how, the wording shown, the campaign, the phone number, who). Ask Peak (or CourtReserve support) whether CourtReserve keeps a consent date per member and can export it. The pull could add a date field if the API returns one; that would be a one-line change to keep a date, still with no names.

**Who must never get a text, whatever CourtReserve says:**
- The 1,054 phone fingerprints already on Peak's do-not-contact list from Patch's export (Patch STOPs and unsubscribes; patch-rebuild-status-2026-12-01.md).
- Anyone with CourtReserve's marketing-text or organization-text unsubscribe flag (18 of the 2,913 have the organization flag; leave them out of everything until Peak decides).
- Anyone who replies STOP to the new number (Twilio's default opt-out handling records this).

Planning figure: **about 2,890 people** could get texts (2,913 less the 18 above, less any Patch STOP matches, which can only be counted once phones are matched on the server).

## 3. What the registration will say about opt-in

Draft wording for Twilio's opt-in description (full text in twilio-registration-draft.md):

> Players opt in inside CourtReserve, Peak Pickleball's booking system (Peak's portal at app.courtreserve.com and the CourtReserve app). When a player creates an account or logs in, a Text Message window asks whether they agree to marketing and/or organization text alerts from Peak Pickleball; to opt in they must tick a disclosure box and press Save. They can change this any time under Notifications. Screenshots: [public URL].

Plus, only if they are built before submitting: a website sign-up form with an unticked box, and the keyword PEAK texted to the new number.

## 4. The open question (Peak and its attorney decide)

**Does the yes a member gave in CourtReserve cover texts from a new number, sent by Peak through Twilio?**

What points each way, for the attorney (not legal advice):
- **For:** the consent was given to Peak (the CourtReserve pop-up is Peak's), not to Patch. CTIA §5.1.2.2: an opt-in "should apply only to the campaign(s) and specific Message Sender for which it was intended". Peak is still the sender, and the messages are the same kinds (offers and organization alerts).
- **Against / unclear:** CTIA §5.1.1 says the call-to-action should tell people "the telephone number(s) ... from which messaging will originate"; members agreed when texts came from CourtReserve's or Patch's number, not a new 719 number. The pop-up starts with both boxes ticked; CTIA §5.1 expects **express written consent** for marketing texts (Exhibit II: "check a box online"); whether a pre-ticked box plus a required disclosure tick meets that is a legal question. The disclosure wording is unknown until Peak sends the screenshot.
- **Also:** CTIA §5.1.4 says not to use opt-in lists that were "rented, sold, or shared". This list is Peak's own, so that does not seem to apply, but it is worth the attorney's eye since the texts go out through a new provider.

**Safer options, in order of caution:**
1. Use the 2,913 yeses, and send each one the one-time "new number" text below first (STOP works from the first text).
2. Treat the CourtReserve yes as account/organization texts only, and ask again for offers (a web form or keyword, or the welcome text asking "Reply YES for offers").
3. Start fresh: only people who opt in on the new website form or by keyword.

## 5. Suggested one-time "new number" text

To each consented member, once, before any other text from the new number. Not to be sent without Peak's yes and Matthew's go.

> Peak Pickleball: Texts from Peak now come from this number. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.

147 characters, one standard text. It names Peak, says it is recurring, the charges, HELP and STOP, which is CTIA's list for an opt-in confirmation (§5.1.2.1). A longer version that also reminds them where they agreed (2 texts' worth, 190 characters or so):

> Peak Pickleball: This is Peak's new number for member texts. You said yes to texts from Peak in CourtReserve. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.

Send times: daytime only, Mountain time. Federal rules bar telephone solicitations before 8 am or after 9 pm at the recipient's location (47 CFR 64.1200(c)(1)); keep to 9 am to 8 pm to be safe.

## Fact-check log

- Verified (2 Dec 2026): counts above, from `data/pulls/2026-12-02/courtreserve/members.noname.json.gz` and `membership-status.json` (counts only, nothing printed per member). The 1 Dec count from the 1 Dec pull. The 1,054 phone fingerprints from patch-rebuild-status-2026-12-01.md. CourtReserve's pop-up behaviour from its "Text Alerts" help article (dated 21 Oct 2026). CTIA quotes from the May 2023 PDF (read 2 Dec 2026).
- Correction: the status file says CourtReserve's text-alert unsubscribe flag "is set on 0 accounts"; the 2 Dec pull shows 3,228 marketing-text and 2,398 organization-text unsubscribe flags. That line likely refers to the Outbox roster's own field; check before relying on either.
- Not verified: the disclosure wording, whether the sign-up form (as opposed to the login pop-up) has its own text box, and whether CourtReserve stores consent dates. The 23 Nov figure (2,882) checked against the 23 Nov pull's `membership-status.json`.
- 47 CFR 64.1200(c)(1) quiet hours: cited from the regulation's known text, not re-opened today; the attorney should confirm.
