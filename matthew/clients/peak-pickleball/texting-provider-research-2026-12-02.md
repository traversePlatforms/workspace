# Texting provider for Peak and Traverse: research, 2 Dec 2026

Prepared for Matthew. Research only: no accounts made, nothing signed up, nothing bought. Every price below was read on the provider's own page on 2 Dec 2026 unless the source list says otherwise. Providers change these without notice, so check the live page before paying.

## The short answer

- **Provider: Twilio.** Traverse's texting is already written for Twilio (`traverse/app/api/sms-config.example.php`, one private config per install). Twilio has a documented way for a software company to register and send for many separate client businesses (its "ISV" setup: one subaccount and one registration per client). Its documentation is the most complete of the group, which matters because Claude does the building. Telnyx is cheaper per text and also supports this, and is the fallback if Twilio's price ever matters.
- **Number for Peak: a local 719 number on 10DLC**, registered under Peak's own company (ST4C Holdings LLC and its EIN). Toll-free is a reasonable second choice; see §4.
- **What waits on the Traverse LLC:** Traverse's own "ISV" profile at Twilio, and through it every client registration, including Peak's if Peak goes under Traverse.
- **What can start now:** Peak's paperwork and website pages (the biggest blocker today: peakpickleball.us has no published privacy policy or terms page, per the 23 Nov website review). If Peak wants texts before the LLC exists, Peak can open its own Twilio account in ST4C's name and register itself directly; Traverse's app can send through that account. Moving it under Traverse later means registering again (about $61 one-time on Twilio's current fees).

## 1. The three ways to text Americans from a business

All three need the business to be registered or verified before carriers will deliver. All three need the business's legal name and tax ID (EIN), a working website that matches the business, a public privacy policy that says mobile numbers are not shared, a description of how people agreed to texts, and sample messages that name the business and say how to stop.

### 10DLC (an ordinary local number, e.g. 719)

- **How:** register a "brand" (the business) and a "campaign" (what you send and why) with The Campaign Registry (TCR), through the provider.
- **Needs:** the exact legal name as registered with the IRS for the EIN (Twilio says to copy it from the IRS CP 575 or 147C letter), the EIN, address, an authorised person's name/title/email/phone, a website, a privacy policy stating mobile numbers aren't shared with third parties, message frequency and "Message and data rates may apply", a campaign description, an opt-in description (every way people sign up), 2-5 sample messages, and STOP/HELP replies. Since 30 Jun 2026 Twilio also requires a privacy policy URL and a terms URL on every new campaign sent through its API.
- **Brand types (Twilio):** Sole Proprietor (only for businesses with no EIN; about 3,000 texts a day across carriers), Low-Volume Standard (about 6,000 a day), Standard (from 2,000 a day to unlimited on T-Mobile, set by a trust score from vetting). An LLC with an EIN is a Standard or Low-Volume brand, never Sole Proprietor.
- **Fees on Twilio:** brand $4.50 one-time; Standard brand vetting $41.50 one-time; campaign review $15 per submission (not refunded if rejected); campaign $1.50-$10 a month depending on use case. TCR's table (as published by Telnyx, dated 22 Jul 2025) puts Marketing and Mixed campaigns at $10 a month. Number $1.15 a month.
- **Time:** Twilio's business profile: up to 48 hours. Brand vetting: 1-7 business days (Telnyx). Campaign review: 5-10 business days (Telnyx); Plivo says 1-2 weeks. Plan on 2-3 weeks end to end, longer if a campaign is rejected and resubmitted.

### Toll-free (an 8XX number)

- **How:** submit a "toll-free verification" for the number. No TCR brand or campaign.
- **Needs:** business name, website, the business registration number (an EIN; required on new Twilio submissions since 17 Feb 2026 for every business type except sole proprietors), use case, sample message, opt-in type and a public image or link showing the opt-in, expected volume. Since 15 Sep 2026 Twilio rejects submissions without separate privacy policy and terms links (per Twilio's support guide; search snippet, page refused direct fetch).
- **Fees on Twilio:** no verification fee found. Number $2.15 a month.
- **Time:** "Twilio reviews TFV requests within three business days" (Twilio API docs).
- **Speed of sending:** 3 texts per second by default, can be raised (Twilio support, via search snippet).

### Short code (a 5-6 digit number)

- Twilio lists $1,000 (billed quarterly) for a random short code and $1,500 for a vanity code, plus a setup fee and $500 more for picture messages. Twilio's own pages give approval times from 4-8 up to 8-12 weeks. Built for very high volume. **Not worth it for Peak or for small Traverse clients.**

### Per-text carrier fees

On top of the provider's price, carriers charge each text. These differ slightly between providers' tables (Verizon is $0.005 on Twilio's and Plivo's pages, $0.0045 on Telnyx's), so the range is given rather than one figure: about **0.3-0.5 cents per text** (AT&T, T-Mobile, Verizon, US Cellular) and about 0.7-1 cent per picture text. Same order of size for local and toll-free.

## 2. Can Traverse register its clients before it has an LLC?

**Each client is always registered under the client's own name and tax ID, never Traverse's.** Twilio says a client's profile holds "business information about your customer's business"; Telnyx's ISV guide asks, for each customer, for "legal business name, EIN/tax ID, business address, website". So Peak's registration is ST4C Holdings LLC with ST4C's EIN no matter what Traverse is.

**But on Twilio the software company's own profile comes first.** Twilio's ISV setup is: one Primary Customer Profile for the software company, with its business identity set to "ISV Reseller or Partner", approved; then one Secondary Customer Profile per client, each with its own brand and campaign, ideally each in its own subaccount. "You must have an approved primary business compliance profile before you can create a secondary compliance profile." Twilio's "individual" profile (for a sole proprietor exploring Twilio) cannot create secondary profiles.

**Does Traverse's primary profile need an EIN?** Twilio's profile page asks for the "exact legal business name" and says to create a business profile "if you're operating as a business and can provide supporting business documentation". It does not say an EIN is required for the primary. **Unresolved.** Practical answer: don't build Traverse's platform account under Matthew personally and then redo it when the LLC exists. Wait for Traverse Platforms LLC and its EIN, then create the primary profile once.

**What Traverse needs first, in order:** the LLC, the EIN letter, a business bank card for Twilio billing, a Twilio account owned by the LLC, and traverseplatforms.com with a public privacy policy and terms page. Then the ISV primary profile (about 2 days).

**Can Peak go ahead while Traverse is still a sole proprietorship?** Yes, as Peak's own direct customer: Peak (ST4C) opens a Twilio account in its own name, registers its own brand and campaign, and gives the app an API key. That is ordinary direct registration, not reselling. Trade-offs: Peak's card pays Twilio; Peak owns the account; moving Peak under Traverse later means a new secondary profile, brand and campaign (about $61 one-time at today's Twilio fees, plus another 2-3 weeks of review, though the old setup keeps working meanwhile). Whether a number can be moved between Twilio accounts without a gap was not checked.

**Other providers:** Telnyx has an ISV/partner path (one brand and campaign per customer, "a Level 2 verified account" for the platform). Plivo has reseller profiles linked to subaccounts and says it cannot bulk-register (one customer at a time). Whether either needs the platform's own EIN was not stated. **Unresolved.**

## 3. Provider comparison (US, pay as you go, 2 Dec 2026)

| | Twilio | Telnyx | Plivo | Bandwidth (direct) |
|---|---|---|---|---|
| SMS, local, per text (before carrier fee) | $0.0083 | $0.004 | $0.0077 | $0.004 |
| SMS, toll-free | $0.0083 | $0.0055 | $0.0079 | $0.007 |
| Picture text (MMS), local | $0.022 | $0.015 | $0.018 | $0.015 |
| Local number a month | $1.15 | $1.00 (any number) | $0.50 | not on the page |
| Toll-free number a month | $2.15 | $1.00 (any number) | $1.00 | not on the page |
| 10DLC registration fees | passed on (§1) | passed on at cost, no markup | passed on; vetting $41.50 | passed on |
| Separate businesses under one platform | Yes: ISV primary + secondary profiles, subaccount per client, API for all of it | Yes: partner setup, one brand per customer, API | Yes: reseller profiles + subaccounts, one at a time | Built for large platforms; terms "on request" |
| STOP handling | Automatic by default (STOP, UNSUBSCRIBE, END, QUIT, STOPALL, REVOKE, OPTOUT, CANCEL); custom words with Advanced Opt-Out | Automatic per messaging profile; optional AI opt-out detection | Not checked | Not checked |
| Already built into Traverse | **Yes** | No | No | No |

Notes:
- **Cost difference is small at Peak's size.** 3,000 single-part texts a month on Twilio is about $37-$40 including carrier fees; on Telnyx about $22-$27. A text over 160 plain characters, or any emoji (which cuts the limit to 70), is billed as 2 or more parts.
- **Bandwidth:** its pricing page offers a free trial and "Request a quote"; whether there is a minimum spend is disputed between third-party sites, so it is left out. It suits a platform sending far more than Traverse will for some time.
- **Sinch and Vonage:** not compared in depth; nothing found that would beat the four above for this size.
- **Reliability and support:** no independent, dated delivery-rate figures were found for any of these. Left out.

## 4. Peak's number: local 719 or toll-free?

**Local 719 (10DLC), recommended.**
- Looks like a Colorado Springs club, not a call centre. Members can reply and the club can answer.
- The same registration path every Traverse client will use, so it is built and tested once.
- Costs more to set up (about $61 one-time plus about $10 a month for the campaign) and takes 2-3 weeks.
- With a Standard brand and vetting, the daily limit should cover a 2,900-member blast; a Low-Volume brand (about 6,000 a day across carriers, 2,000 to T-Mobile) is tight for bursts.

**Toll-free, the fallback.**
- No TCR fees; verification "within three business days" on Twilio; 3 texts a second by default.
- An 8XX number reads as a company, not the club down the road. Replies work.
- Use it if the 10DLC campaign is rejected twice, or if Peak needs to start in days rather than weeks.

**Patch's old toll-free number** (on Bandwidth, through Patch) has not sent since July 2025, so keeping it is low value; it would mean a port and a fresh verification anyway. Members will see a new number, so the first text from it should say it is Peak and how to stop.

## 5. Recommendation and steps

**Twilio, 10DLC, a local 719 number for Peak, registered under ST4C Holdings LLC. Traverse runs it as a Twilio ISV once Traverse Platforms LLC exists.**

**Can start now (Peak):**
1. Publish Peak's privacy policy and terms on peakpickleball.us (already overdue for the ads; see the website plan). The privacy policy needs a texting section: mobile numbers and texting consent are not sold or shared with third parties for marketing, message frequency varies, "Msg & data rates may apply", reply STOP to stop and HELP for help. Peak's attorney reviews; the legal text is Peak's.
2. Write down how the 2,900 members agreed to texts (where, what words, when) and confirm the consent was given to Peak, not only to Patch. Registration asks for this, and it is Peak's call whether old consent carries to a new number; ask the attorney if unsure.
3. Collect from Peak: ST4C's exact legal name from the EIN letter (CP 575 or 147C), the EIN, address, and the authorised person (name, title, email, phone).
4. Draft the campaign (Mixed: reminders, welcomes, offers), 3-5 sample texts that start "Peak Pickleball:" and end with "Reply STOP to opt out", and the STOP/HELP replies. Drafts only, for Peak to approve.

**Choose one for Peak's start:**
- 5a. *Wait for the LLC* (no rework): steps 6-9 below, Peak's registration comes after Traverse's primary profile.
- 5b. *Start sooner:* Peak opens its own Twilio account in ST4C's name (Peak's card, Peak's sign-in), registers brand + campaign + a 719 number directly, gives Traverse an API key. Re-register under Traverse later (about $61).

**Waits on Traverse Platforms LLC:**
6. Form the LLC, get the EIN, a business card. Publish the privacy policy and terms on traverseplatforms.com.
7. Open Twilio in the LLC's name; primary business profile with "ISV Reseller or Partner"; wait for approval (about 2 days).
8. In the app: one Twilio subaccount per client install (the app already keeps one private SMS config per install), secondary profile, brand, campaign and number per client through Twilio's API, so new Traverse clients register from inside the app.
9. Peak as the first client: secondary profile for ST4C, Standard brand with vetting, Mixed campaign, 719 number, Messaging Service; leave Twilio's default STOP handling on.
10. Test texts to Matthew and Peak staff only. Then the automations' text steps switch on only with Peak's yes and Matthew's go (the posting/sending rule applies: nothing goes to members without a per-request go-ahead).

## Sources (all read 2 Dec 2026)

- Twilio, A2P 10DLC Brand Registration (fees, brand types, daily limits): https://static0.twilio.com/docs/trust-hub/registrations/a2p-10dlc-brand.md
- Twilio, Collect business info for A2P 10DLC (legal name, privacy policy wording, campaign fields): https://static0.twilio.com/docs/messaging/compliance/a2p-10dlc/collect-business-info
- Twilio, ISV onboarding (architectures, subaccounts): https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv
- Twilio, ISV API onboarding (primary must be "Twilio Approved", ISV Reseller or Partner): https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/onboarding-isv-api.md
- Twilio, Trust Hub profiles (business vs individual profile, 48 hours): https://static0.twilio.com/docs/trust-hub/profiles.md
- Twilio, US SMS pricing (per text, carrier fees, numbers, short codes): https://www.twilio.com/en-us/sms/pricing/us
- Twilio, Toll-free verification API onboarding (fields, three business days): https://www.twilio.com/docs/messaging/compliance/toll-free/api-onboarding
- Twilio changelog 17 Feb 2026, BRN required for toll-free: https://www.twilio.com/en-us/changelog/business-registration-numbers-required-for-toll-free-messaging-p
- Twilio changelog 6 Apr 2026, privacy and terms URLs required for 10DLC campaigns from 30 Jun 2026: https://www.twilio.com/en-us/changelog/a2p-10dlc-campaign-registration-will-require-privacy-policy-and-
- Twilio support, campaign vetting FAQ ($15 review, $1.50-$10 monthly) and toll-free onboarding guide (15 Sep 2026 separate URLs; 3 per second): read through search snippets only, direct fetch refused (403): https://support.twilio.com/hc/en-us/articles/11587910480155 , https://support.twilio.com/hc/en-us/articles/13264118705051
- Twilio, opt-out keywords and Advanced Opt-Out: https://www.twilio.com/docs/messaging/tutorials/advanced-opt-out (via search snippet)
- Telnyx, messaging pricing: https://telnyx.com/pricing/messaging
- Telnyx support, 10DLC fees and charges (TCR fees "as of 7/22/2025"): https://support.telnyx.com/en/articles/5634625-10dlc-fees-and-charges
- Telnyx, ISV/reseller onboarding (customer's EIN, 1-7 and 5-10 business days): https://developers.telnyx.com/docs/messaging/10dlc/isv-reseller-onboarding.md
- Telnyx support, toll-free verification now mirrors 10DLC (BRN from 17 Feb 2026): https://support.telnyx.com/en/articles/13765655
- Plivo, US SMS pricing: https://www.plivo.com/sms/pricing/us/
- Plivo, 10DLC registration process (reseller profiles, 1-2 weeks, $41.50 vetting): https://plivo.com/docs/messaging/a2p-10dlc/registration-process (via search snippet)
- Bandwidth, pricing: https://bandwidth.com/pricing
- Peak's own notes: wordpress-review-2026-11-23.md and website-plan-2026-11-23.md (no published privacy policy or terms page)

## Fact-check log

**Verified on the provider's own page:** Twilio brand $4.50, vetting $41.50, brand daily limits; Twilio per-text, carrier and number prices; Twilio short code list prices; Twilio rule that a secondary profile needs an approved primary business profile; individual profiles can't; profile review up to 48 hours; client profiles hold the client's business details; exact legal name per EIN letter; privacy policy must say mobile numbers aren't shared; toll-free BRN required from 17 Feb 2026 except sole proprietors; Twilio toll-free review within three business days; 10DLC privacy/terms URLs required from 30 Jun 2026; Telnyx, Plivo and Bandwidth per-text prices; Telnyx TCR fee table and ISV timings.

**Read only through search snippets (support pages refused fetch):** Twilio $15 campaign review and $1.50-$10 monthly; 15 Sep 2026 separate URL rule for toll-free; toll-free 3 per second default; Twilio default STOP keyword list; Plivo reseller details and 1-2 weeks.

**Corrected / left out:**
- TCR brand fee: Twilio and Telnyx say $4.50 (raised from $4 on 1 Aug 2025); Bandwidth's blog said $4. Used $4.50 (two providers' own pages, newer).
- Carrier fees: providers' tables disagree by fractions of a cent (Verizon $0.005 vs $0.0045; Telnyx's two pages differ from each other). Given as a range.
- Short code approval: Twilio's own pages say 4-8, 6-10 and 8-12 weeks. Given as a range; not relevant to the recommendation.
- Bandwidth minimum spend: third-party sites conflict ($500/month vs none). Left out.
- Reliability and support quality: no dated independent figures found. Left out.

**Unresolved:**
- Whether Twilio (or Telnyx, Plivo) will approve an ISV primary profile for an unincorporated sole proprietor. Recommendation avoids it by waiting for the LLC.
- Whether a Peak-owned Twilio number and registration can be moved into Traverse's account without re-registering. Assumed not; budgeted as a re-registration.
- Whether Peak's members' existing text consent (collected under Patch) covers texts from a new number. Peak's and its attorney's call.
- Whether Peak's existing phone line could be text-enabled instead of a new 719 number. Not researched; see phone-system-plan-2026-11-25.md.
- Exact monthly TCR fee Twilio charges for a Mixed campaign (Twilio gives a range; TCR's table via Telnyx says $10).
