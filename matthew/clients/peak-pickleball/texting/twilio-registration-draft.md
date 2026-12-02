# Peak Pickleball: Twilio registration, ready to paste (DRAFT, 2 Dec 2026)

**DRAFT. Nothing submitted, no account opened, no number bought.** Everything below is for Peak's own Twilio account in ST4C Holdings LLC's name (Matthew, 2 Dec 2026). Blanks `[...]` wait on Peak (needs-from-peak.md). Sources are listed at the end with the date each page carried; each requirement names its source in brackets, e.g. [T1].

## 0. Order of work in Twilio

1. Peak creates the Twilio account (Peak's sign-in, Peak's card).
2. Trust Hub: **Primary Business Profile** for ST4C Holdings LLC, business identity **Direct customer** (Peak is registering itself, not reselling) [T1]. Review up to about 48 hours (research file).
3. **A2P 10DLC Brand**: Standard (with secondary vetting, $41.50) [T2].
4. **Messaging Service** for Peak; leave Twilio's default STOP/HELP handling on or switch on Advanced Opt-Out to use the replies in §5 [T4].
5. **A2P 10DLC Campaign** on that Messaging Service (§2-§6).
6. Buy a **local 719 number** and add it to the Messaging Service once the campaign is approved.
7. Test texts to Matthew and Peak staff only. Connect to Outbox's text sender later. Nothing to members without Peak's yes and Matthew's go.

## 1. Brand (Standard)

| Twilio field | Value | Note |
|---|---|---|
| business_name | `ST4C Holdings LLC` [confirm against the EIN letter] | Exact legal name on the CP 575 or 147C [T1] |
| business_type | `Limited Liability Corporation` | [T1] |
| business_industry | `HOSPITALITY` | No sports/fitness value in Twilio's list; `CONSUMER` is the alternative [T1] |
| business_registration_identifier | `EIN` | [T1] |
| business_registration_number | `[__-_______]` | Waits on Peak |
| business_identity | `direct_customer` | [T1] |
| business_regions_of_operation | `USA_AND_CANADA` | [T1] |
| company_type | `private` | [T1] |
| website_url | `https://peakpickleball.us` | Must work, match the business, not be parked or login-gated; Twilio screenshots it [T1] |
| social_media_profile_urls | `[Peak's Facebook and Instagram URLs]` | |
| Address | 1730 Briargate Blvd, Colorado Springs, CO 80920, US | |
| Authorised rep: first_name, last_name | `[Tyler or Scott]` | |
| business_title | `[exact job title, e.g. General Manager]` | [T1] |
| job_position | `[GM / CEO / Other]` | Twilio's list: Director, GM, VP, CEO, CFO, General Counsel, Other [T1] |
| phone_number | `[+1 E.164]` | [T1] |
| email | `[rep's work email @peakpickleball.us]` | Free or distribution addresses can fail [T1] |
| skip_automatic_sec_vet | `false` | Leave false for Standard [T1] |

**Why Standard, not Low-Volume Standard:** Low-Volume Standard is about 6,000 texts a day across carriers (2,000 to T-Mobile) and fixed at the lowest throughput; a one-time text to all ~2,900 consented members is tight on that. Standard is "from 2,000 and up to unlimited" a day to T-Mobile by trust score [T2]. If Peak wants the cheapest start and will never text everyone at once, Low-Volume Standard + the `LOW_VOLUME` use case is the fallback [T1].

## 2. Campaign use case: **MIXED**

**Choice: `MIXED`** (marketing + account notifications), not `MARKETING`.

Why:
- Peak's texts are two kinds. Offers (birthday, come-back, join-a-membership: Twilio's `MARKETING`, "Promotional content such as sales and limited time offers") and notices about the person's own account or booking (payment didn't go through, membership ended, class reminder: Twilio's `ACCOUNT_NOTIFICATION`, "Notifications about the status of an account or related to being a part of an account") [T1].
- `MIXED` is "A campaign that covers multiple use cases" [T1]. Twilio rejects campaigns whose samples don't match the use case (error 30893) [T5].
- **The use case can't be changed after submission**; a wrong one means delete, recreate and pay vetting again [T5]. So pick right the first time.
- Cost: Twilio says Mixed is "likely to have lower throughput and a higher cost per message" [T1]. The monthly campaign fee for Marketing and Mixed is the same $10 on TCR's table (research file).

**Use `MARKETING` instead only if** Peak decides texts are offers only (no payment, renewal or class texts).

## 3. Campaign description (paste; 40-4,096 characters [T1])

> Peak Pickleball (ST4C Holdings LLC) is an indoor pickleball club at 1730 Briargate Blvd, Colorado Springs, CO. This campaign sends text messages from Peak's own local number to players and members who opted in to texts from Peak Pickleball. Messages are: account and booking notices (a membership payment that did not go through, a membership that has ended, reminders for classes they booked, a welcome after they join), and offers (birthday offers, come-back offers for players who have not visited in a while, and membership offers). Each message names Peak Pickleball and tells people how to opt out. Players can reply to reach Peak's front desk. Consent to texts is never a condition of booking or buying.

## 4. Message flow / opt-in description (paste; 40-2,048 characters [T1])

Twilio asks for every opt-in method, the consent wording at each one (naming the brand and the kinds of messages), hosted screenshots if the opt-in is not public, and, in the Console, the privacy and terms URLs inside this text [T1].

> Players opt in to Peak Pickleball texts in CourtReserve, Peak's booking system (Peak's member portal at app.courtreserve.com and the CourtReserve mobile app). When a player creates an account or logs in, a Text Message window asks whether they agree to receive marketing text alerts and/or organization text alerts from Peak Pickleball. To opt in they must tick the disclosure box and press Save; they can opt out in the same window, and change their choice at any time under Notifications in their account. Because this is behind a login, screenshots of the window and disclosure are here: [PUBLIC SCREENSHOT URL]. [ONLY IF BUILT: Players can also opt in on peakpickleball.us/[texts page] by entering their mobile number and ticking an unticked box that reads: "Yes, text me reminders, account notices and offers from Peak Pickleball. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out." And by texting PEAK to [719 NUMBER], shown on signs at the front desk; the reply confirms they are signed up.] Opting in is not required to book or buy. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. Privacy Policy: https://peakpickleball.us/privacy-policy/ Terms: https://peakpickleball.us/terms/

**To do before submitting:**
- [ ] Peak's screenshots of the CourtReserve window, disclosure text and Notifications screen (consent-record.md §1). Host them at a public link on peakpickleball.us (e.g. a plain unlisted page) [T1, T5].
- [ ] Check the CourtReserve disclosure actually names Peak Pickleball and the kinds of messages; if it doesn't, Twilio may reject. Then the website form (unticked box) becomes the main opt-in.
- [ ] Delete the bracketed website-form and PEAK parts if they won't exist at submission.
- [ ] Privacy policy and terms **published** at those two URLs. Since 30 Jun 2026 Twilio requires both URLs on new 10DLC campaigns (research file, Twilio changelog 6 Apr 2026). The pages must be public, the policy must say mobile numbers are not shared, state frequency and "Message and data rates may apply"; the terms must be on peakpickleball.us [T1].

## 5. Sample messages (2-5 allowed, 20-1,024 characters each [T1])

Rules applied: each names Peak Pickleball; variables in square brackets; any link or phone number the campaign will send is shown [T1]; opt-out wording in each (Twilio asks for it in at least one [T6]; doing it in all is stricter). No link shorteners (error 30892 [T5]). Straight apostrophes only and no emoji, so each stays a single plain text (160 characters).

Drawn from the Patch replica's real texts in `assistant/outbox/auto/public/seed/peak.json` (Patch's 2025 copy, offers still "Peak to confirm"):

1. **Come-back offer** (from 07 Non-Member Reengagement, 35 days; 147 characters)
   > Peak Pickleball: We miss you! Show this text at the front desk for 10% off your next Open Play, lesson or court reservation. Reply STOP to opt out.
2. **Birthday offer** (from 01 Birthday text; 159 characters)
   > Peak Pickleball: [First name], happy birthday month! To help you celebrate, you and 3 Pickle-friends get 50% off your next court rental. Reply STOP to opt out.
3. **Membership offer, with link** (from 05 Non-Member Pushing Convert to Member; 152 characters)
   > Peak Pickleball: [First name], the more you play, the farther your money goes! Memberships: https://peakpickleball.us/membership/ Reply STOP to opt out.
4. **Membership ended, with phone** (from 12 Expired Membership Winback, 31 days; 149 characters)
   > Peak Pickleball: [First name], renew your membership today and your next court reservation is free. Call us at (719) 377-4725. Reply STOP to opt out.
5. **Payment didn't go through** (account notice; the replica's payment step is email today, so this is new wording; 153 characters)
   > Peak Pickleball: [First name], your membership payment didn't go through. Update your card in CourtReserve or call (719) 377-4725. Reply STOP to opt out.

Spare, if Peak wants class reminders by text (the replica's free-class reminder is email only today; 133 characters):
> Peak Pickleball: Reminder, your [class name] is [tomorrow at 6:00 PM]. Need to change it? Call (719) 377-4725. Reply STOP to opt out.

Flags: `has_embedded_links` = **true** (sample 3), `has_embedded_phone` = **true** (samples 4, 5) [T1]. Age-gated content: no.

## 6. Opt-in, HELP and STOP replies

| Field | Text | Chars |
|---|---|---|
| opt_in_keywords | `PEAK, START` (only if the PEAK keyword is used; START is reserved by Twilio anyway [T4]) | |
| opt_in_message | Peak Pickleball: You're in for Peak texts: reminders, account notices, offers. Msg frequency varies. Msg & data rates may apply. HELP for help, STOP to opt out. | 160 |
| help_keywords | `HELP, INFO` | |
| help_message | Peak Pickleball: For help call (719) 377-4725 or email [contact email]. Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out. | 144 |
| opt_out_keywords | `STOP, STOPALL, UNSUBSCRIBE, CANCEL, END, QUIT, REVOKE, OPTOUT` (Twilio's defaults [T4]) | |
| opt_out_message | Peak Pickleball: You're unsubscribed and will get no more texts from this number. Reply START to resubscribe. | 109 |
| START reply | Peak Pickleball: You're subscribed to texts again. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out. | 138 |

- `opt_in_message` is required only if people can text a keyword to opt in; it should name the brand, confirm recurring messages, and say how to get help and opt out [T1]. CTIA's list for the confirmation adds frequency and charges (May 2023 §5.1.2.1) [C1].
- `opt_out_message`, `help_message` and their keywords are required only if Peak handles them itself rather than Twilio's default or Advanced Opt-Out [T1]. **Recommendation:** use Advanced Opt-Out on the Messaging Service with the texts above, so the replies name Peak [T4]. Opt-out text: acknowledge, confirm no more messages, name the brand [T1]; CTIA §5.1.3: one confirmation, then nothing [C1].

## 7. Privacy and terms URLs (to be published)

- privacy_policy_url: `https://peakpickleball.us/privacy-policy/` (draft: privacy-policy-DRAFT.md)
- terms_and_conditions_url: `https://peakpickleball.us/terms/` (draft: terms-DRAFT.md)
- Neither exists yet. Both wait on Tyler's OK and Peak's attorney.

## 8. Volume

- Planning figure: **up to about 5,000 texts a month**; usually a few hundred from the automations; one text to everyone is about 2,900 (consent-record.md). Estimate; Peak to confirm.
- Throughput comes from the brand's trust score after vetting, not from this figure [T2].

## 9. Toll-free fallback (if 10DLC is rejected twice or Peak needs to start in days)

Fields from Twilio's toll-free verification [T3] (review "within three business days" [T3]):

| Field | Value |
|---|---|
| BusinessName | `ST4C Holdings LLC` |
| DoingBusinessAs | `Peak Pickleball` |
| BusinessWebsite | `https://peakpickleball.us` |
| BusinessType | `PRIVATE_PROFIT` |
| BusinessRegistrationNumber / Authority / Country | `[EIN]` / `EIN` / `US` (required for every type but sole proprietors [T3]) |
| Business address | 1730 Briargate Blvd, Colorado Springs, CO 80920, US |
| BusinessContactFirstName / LastName / Email / Phone | `[authorised rep]` |
| NotificationEmail | `[who gets the result: Matthew or Peak]` |
| UseCaseCategories | `MARKETING`, `ACCOUNT_NOTIFICATIONS` |
| UseCaseSummary | The campaign description in §3 |
| ProductionMessageSample | Sample 1 or 5 from §5 |
| OptInType | `WEB_FORM` (CourtReserve's window; add `VIA_TEXT` if the PEAK keyword exists) |
| OptInImageUrls | The public screenshot link(s) from §4 |
| OptInConfirmationMessage | The opt_in_message in §6 |
| HelpMessageSample | The help_message in §6 |
| PrivacyPolicyUrl / TermsAndConditionsUrl | The two URLs in §7 (separate links required since 15 Sep 2026, per research file) |
| MessageVolume | `5,000` (free text) |
| AgeGatedContent | `false` |
| OptInKeywords | `PEAK` (only if used) |
| TollfreePhoneNumberSid | The toll-free number, once bought |

## Sources (all read 2 Dec 2026)

- [T1] Twilio Docs, "Collect business info for A2P 10DLC" (dateModified 30 Oct 2026): brand fields and allowed values, use case definitions, description and message-flow lengths and contents, sample rules, opt-in/opt-out/help fields, privacy and terms criteria. https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/collect-business-info
- [T2] Twilio Docs, "A2P 10DLC Brand Registration" (dateModified 25 Sep 2026): $41.50 vetting; Standard "from 2,000 and up to unlimited" a day to T-Mobile by trust score. https://static0.twilio.com/docs/trust-hub/registrations/a2p-10dlc-brand.md
- [T3] Twilio Docs, "Toll-free verification API onboarding" (dateModified 1 Dec 2026): fields, allowed values, three business days. https://www.twilio.com/docs/messaging/compliance/toll-free/api-onboarding
- [T4] Twilio Docs, "Advanced Opt-Out" (dateModified 25 Sep 2026): default keywords; START/UNSTOP and HELP reserved; customising replies on a Messaging Service. https://www.twilio.com/docs/messaging/tutorials/advanced-opt-out
- [T5] Twilio Docs, "Troubleshooting and rectifying A2P campaigns" (dateModified 30 Oct 2026, marked Private Beta): errors 30886, 30892, 30893; use case can't be changed; hosted screenshots; "At least one of the sample messages needs to include your business name". https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/troubleshooting-a2p-brands/troubleshooting-and-rectifying-a2p-campaigns
- [T6] Twilio Help Center, "A2P 10DLC Campaign Registration Recommendations" (opt-out language in at least one sample): search snippet only; support pages refused direct fetch (403). https://support.twilio.com/hc/en-us/articles/26149060902555
- [T7] Twilio Docs, "UsAppToPersonUsecase resource" (dateModified 9 Mar 2026): MARKETING "Any communication with marketing or promotional content"; ACCOUNT_NOTIFICATION "All reminders, alerts, and notifications". https://www.twilio.com/docs/messaging/api/usapptopersonusecase-resource
- [C1] CTIA, "Messaging Principles and Best Practices" (May 2023) §5.1-5.2. https://api.ctia.org/wp-content/uploads/2023/05/230523-CTIA-Messaging-Principles-and-Best-Practices-FINAL.pdf
- Fees, timings, the 30 Jun 2026 privacy/terms URL rule and the 15 Sep 2026 toll-free rule: ../texting-provider-research-2026-12-02.md and its sources.

## Fact-check log

- **Verified on Twilio's own pages (2 Dec 2026):** every brand field and allowed value used; use case definitions and the Mixed throughput/cost caveat; character limits; sample, link and phone rules; opt-in/HELP/STOP field rules; privacy/terms criteria; toll-free fields; default opt-out keywords; use case can't be edited after submission.
- **Character counts** of every text above computed with Node on 2 Dec 2026 (all plain GSM characters; square-bracket placeholders count double in GSM but are replaced before sending).
- **Conflict, left open:** the research file (Twilio support snippet) says the $15 campaign review is charged per submission; Twilio's troubleshooting page [T5] says vetting is charged once per campaign and edits can be resubmitted without a new fee. Budget for $15 per submission to be safe.
- **Search snippet only:** [T6] "opt-out language in at least one sample".
- **Not verified:** that `HOSPITALITY` suits a sports club (closest listed value); Peak's social URLs; the CourtReserve disclosure wording; Peak is described as "indoor" from its own website line "Colorado Springs' Top Indoor Pickleball Club" (website-plan-2026-11-23.md).
- **Offers in the samples** are Patch's 2025 offers, unconfirmed by Peak. If Peak changes an offer, change the sample before submitting; samples must reflect real messages [T5].
