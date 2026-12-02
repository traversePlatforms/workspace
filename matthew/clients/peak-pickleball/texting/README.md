# Peak Pickleball texting prep (2 Dec 2026)

Matthew, 2 Dec 2026: "go ahead and prep the 4 items". Route: Peak starts on **its own Twilio account in ST4C Holdings LLC's name** now; it moves under Traverse Platforms later, once Traverse's LLC exists (about $61 to re-register then). Background: ../texting-provider-research-2026-12-02.md.

**Drafts only. No account opened, nothing bought, nothing published, nothing sent.**

## What's here

| File | What it is | State |
|---|---|---|
| privacy-policy-DRAFT.md | Privacy policy for peakpickleball.us: site, CourtReserve, email, Google Analytics, Meta Pixel, and a texting section that meets Twilio's and CTIA's rules | Ready for Tyler and Peak's attorney |
| terms-DRAFT.md | Terms of use with text-message terms | Ready for Tyler and Peak's attorney |
| consent-record.md | How members opted in (CourtReserve), consent counts from the 2 Dec pull (2,913 said yes to texts), who is excluded, the open question, the one-time "new number" text | Ready; screenshots and the attorney's answer outstanding |
| needs-from-peak.md | Checklist, plus a plain-text email for Matthew to send Tyler and Scott | Ready to send (Matthew's call) |
| twilio-registration-draft.md | Every field to paste into Twilio: brand, MIXED campaign, description, opt-in flow, 5 sample texts, HELP/STOP/opt-in replies, URLs, volume, toll-free fallback. Sources cited | Ready except the blanks |

## What's blocked

1. **Privacy policy and terms not published.** Needs Tyler's OK and the attorney's review, then they go on peakpickleball.us. Twilio rejects 10DLC campaigns without both URLs (required since 30 Jun 2026).
2. **EIN and the IRS letter** from Peak (the legal name must match the letter exactly).
3. **Authorised representative, Peak's card and Peak's Twilio sign-in.**
4. **Screenshots of CourtReserve's text opt-in window and its disclosure wording** from a staff test account (the opt-in is behind a login, so Twilio needs them at a public link).
5. **The consent decision**: whether members' CourtReserve yes covers a new number (Peak and its attorney; consent-record.md §4).

## Order of steps once those arrive

1. Peak's attorney and Tyler approve the policy and terms; they're published at /privacy-policy/ and /terms/ (putting them on Peak's site still needs Matthew's go for that request).
2. Peak creates the Twilio account in ST4C's name (Peak's sign-in and card); Matthew gets a user login.
3. Trust Hub primary business profile, "direct customer" (about 2 days).
4. Submit the **Standard brand** with vetting (about $46 one-time; 1-7 business days).
5. Create the Messaging Service, switch on Advanced Opt-Out with the replies in the registration draft.
6. Submit the **MIXED campaign** with the screenshots link and the two URLs ($15 review; 5-10 business days, longer if sent back).
7. Once approved, **buy a local 719 number** ($1.15 a month) and add it to the Messaging Service.
8. Test texts to Matthew and Peak staff only.
9. **Later:** connect the number to Outbox's text sender (none exists yet; every text step in the Patch replica says "waits for texting to be set up"). Then the "new number" text, then the automations' text steps, each only with Peak's yes and Matthew's go.

## Found while preparing (worth knowing)

- **Most of the yes answers were never Patch's.** 1,666 of the 2,913 accounts that said yes to texts were created in July 2025 or later, after Patch stopped texting. The consent sits in CourtReserve and was given to Peak.
- **CourtReserve's pop-up starts with the text boxes ticked** (its own help article). Members still have to tick a disclosure box to save, but whether that is "express written consent" for offers is a question for the attorney.
- **CourtReserve can send texts itself** from a local number it assigns (its "Text Alerts" feature, same article). Not compared with Twilio in the research; it may be worth asking CourtReserve what it costs before Peak signs up for Twilio.
- **The status file's "CourtReserve text-alert unsubscribe flag is set on 0 accounts"** doesn't match the 2 Dec pull (3,228 marketing-text and 2,398 organization-text unsubscribe flags). Probably a different field; check before relying on it.
- The Patch replica has **no class-reminder text** (the free-class reminder is email). A class-reminder sample is drafted as a spare in case Peak wants one.
