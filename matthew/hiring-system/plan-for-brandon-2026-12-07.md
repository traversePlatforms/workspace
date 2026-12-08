# Surge hiring system: plan

Prepared by Matthew Sharpe for Brandon, 7 December 2026. Draft.

## What this replaces

Surge's hiring runs today on two outside systems:

- **ADA Business Solutions**, a resold GoHighLevel account: candidate pipelines, interview calendars, texts, emails and calls. **$500 a week (about $2,170 a month)**, texts and calls included.
- **Applicant Stream** (made by Ownerville): applications in from the job boards, the call list, interview rounds, templates and reports. Surge's cost for it is still to confirm.

The new system does the work of both in one place, built for Surge's office first, with more locations ready for Colorado Springs and other states.

## What it does

1. **Applications come in automatically.** Each new applicant from JazzHR (ZipRecruiter and the other boards behind it) lands in a queue within minutes. JazzHR has its own connection for this, so we don't depend on reading notification emails. Forwarded applications and resumes uploaded by hand go in the same queue.
2. **One screen to process an application.** Name, phone, email, job and source come in filled. A duplicate check runs before saving. AI reads the resume (work history, distance to the office, skills). If the resume's email differs from the application's, both are shown, so messages go to the right address. Then Save, Remove with a reason, or Book.
3. **Call Hub for the callers.** It shows today's numbers down the side: calls, connected, voicemails left, booked, confirmed, showed, no-shows, hires. In the middle is who to call next, with click-to-call. Each call is logged in one tap (no answer, left message 1 or 2, booked, not interested), and the matching text and email go out on their own.
4. **Interviews by round:** 1st, 2nd, training, then first day (brought on board). Each round has open times and a limit per slot. The system confirms, reminds, and marks showed or no-show, and the next round is booked from the same screen.
5. **Texts and emails from templates,** one per step (left message 1, left message 2, booked, reminder, no-show, training confirmation). Merge fields cover the name, office, address, pay range and the next business day. Every text carries an opt-out.
6. **Reports:** show rate by day, results by job board and by ad (which ad money turns into hires), bookings and show-ups per person, activity per caller, and how long hires stay.
7. **Locations.** Each location has its own inbox, phone number, time zone, interview times, templates and team. A caller can work several locations from one login. Adding Colorado Springs or another state is a setting, not a rebuild.
8. **Works on a phone.** The callers' screens work in a phone browser, so no app store install is needed.

## The number to move

In the Applicant Stream account we reviewed (the Tri-Valley Collective office, 1 to 10 December 2026): **428 interviews booked, 158 showed (50%)**, and 26% not yet marked. Half of the booked interviews didn't happen. Surge's own rate should be pulled from Surge's account before go-live, as the baseline. Confirmations, reminders and same-day follow-up are built in from the first phase to raise that rate. Every show-up gained is a hire chance that cost nothing extra in ads.

## Phases

| Phase | What goes live | Target |
|---|---|---|
| 1 | Applications in (JazzHR), processing, Call Hub, interview rounds and calendar, emails, reports, Surge office as the first location | About 2 weeks from the go-ahead |
| 2 | Texting: Surge's own registered number(s), automatic texts, two-way replies in the system | When the carriers approve the registration (each campaign is reviewed by hand) |
| 3 | AI assistant that answers applicant texts and books interviews, Facebook lead forms straight into the queue, more locations | After phase 2 |

ADA and Applicant Stream stay on until each phase is proven. Candidate records are exported from both and brought in before anything is switched off.

## Running costs

| Item | Cost | Notes |
|---|---|---|
| Texts | About $0.012 to $0.013 per text segment (Twilio's $0.0083 plus the carrier's fee, for example $0.0035 AT&T, $0.0045 T-Mobile) | ADA's numbers showed about 1,000 texts in 30 days. Longer texts count as 2 or 3 segments, so expect roughly $25 to $40 a month at that volume. |
| Text registration | $46 one time (brand), $15 per campaign review, then up to $10 a month per campaign | Required by the carriers for business texting |
| Hosting, email sending, updates, support | Included in the licence | |

## Ownership and access

- Matthew Sharpe builds and owns the system. Surge gets user access under a licence: **$[licence fee] a month** for the Surge office, plus **$[per location] a month** for each added location.
- **Surge's applicant data stays Surge's.** It is exported in full on request, and if the licence ends.
- Texting usage and carrier fees are passed through at cost, or included up to an agreed volume.

## Decisions for Brandon

1. **The licence terms above.**
2. **JazzHR access:** an API key from Surge's JazzHR account (Settings, Integrations), and the job-board settings.
3. **ADA:** the contract's notice period, and a full export of the candidate records before cancelling.
4. **Applicant Stream:** what Surge pays for it, and whether Surge's account can export its records.
5. **Criminal-record screening.** "Criminal Record" is the most-used removal reason in Applicant Stream (57 removals in June 2026 for one office). Fair-chance hiring laws limit when an employer may ask about or act on criminal history. California's applies until after a conditional offer, and Colorado's limits asking about it on the first application. How Surge screens is a legal question for Surge and its attorney. The new system won't include that removal reason until that answer is in.
6. **Who uses it:** the callers, interviewers and admins for the Surge office, and who runs each new location.

---

## Sources (fact-check log)

- **ADA cost** (Surge, $500/week, includes texts and calls) and texting volume (978 texts in 30 days): Surge's ADA account, reviewed 11 Nov 2026 from Cai's admin login.
- **Interview show rate (428 booked / 158 showed, 1-10 Dec 2026)** and the 57 June removals: Applicant Stream's Retention Summary and Removed Apps reports for the Tri-Valley Collective office (not Surge's own office), screenshots 7 Dec 2026. The month to date includes interviews not yet held.
- **Text pricing:** [Twilio US SMS pricing](https://www.twilio.com/en-us/sms/pricing/us), read 7 Dec 2026 ($0.0083 per segment; carrier fees listed per carrier).
- **Text registration fees:** [Twilio A2P 10DLC campaign vetting FAQ](https://support.twilio.com/hc/en-us/articles/11587910480155-A2P-10DLC-Campaign-Vetting-FAQ) and [Twilio A2P 10DLC registration](https://www.twilio.com/docs/messaging/compliance/a2p-10dlc/direct-standard-onboarding), per Twilio's August 2025 fee update. Check again before registering.
- **JazzHR connection:** JazzHR's REST API at api.resumatorapi.com/v1 (applicants endpoint), per [DataGrail's JazzHR integration docs](https://docs.datagrail.io/docs/integrations/api-documentation/jazz_hr). How the key is sent must be confirmed against JazzHR's own reference before building.
- **Fair-chance laws:** stated generally. California Fair Chance Act (Gov. Code §12952) and Colorado's Chance to Compete Act. Not legal advice; not checked against current text for this draft.
- **Unresolved:** Surge's own show rate; Applicant Stream's cost to Surge; ADA's notice period; the licence fee.
