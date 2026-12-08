# Hiring desk: how to use it (phase 1)

Built 7 December 2026. Your own product; Surge gets user access under a licence. Nothing reaches an applicant yet: every email and text it would send is written to an outbox and shown on the person as "Would send".

## Getting in

- Address: **traverseplatforms.com/hire-d219d7/** (private, linked nowhere).
- Sign in with **m.sharpe@traverseplatforms.com** and your 8-digit code. The code is in `~/.ssh/hiring-codes.txt` on the cloud computer. It is not written anywhere else.
- You are the owner: every location, every screen. Sessions last 60 days.

## First things to set (Admin)

1. **Location**: the office address, office ZIP (used for distance), the phone shown in messages, job titles, sources, removal reasons, follow-up rules, duplicate check, reminder times. The sources start Indeed, Facebook ads, ZipRecruiter, Instagram ads, then Apply page, Referral, Walk-in, Import, Other.
2. **Rounds**: 1st interview, 2nd interview, Training and First day exist but have **no times yet**. Add the weekly slots (day, start, length, seats), who runs each round, where, and any closed days. Booking only offers these slots.
3. **Team**: add each person with their email and roles for this location: admin, caller, interviewer. Their code shows once on screen; give it to them by phone or in person. "New code" replaces a lost one.
4. **Templates**: the draft wording for Left message 1 and 2, Booked and Reminder per round, No-show, Rescheduled and Brought on board. Edit and preview with a test applicant. Add free templates for a caller to send by hand.
5. **Apply page**: its words are Surge's to set. It is built but not linked anywhere until you say.

## Day to day

- **Process**: one new applicant at a time, oldest first, the resume's text beside it (download the file for the original). Fix the fields, deal with any duplicate (Merge, Keep both, Skip), then press Enter to save to the call list. Remove needs a reason. Book now opens the booking panel.
- **Call Hub**: today's numbers on the left (tap one to list those people), the next person to call in the middle with a tap-to-call number, the list and search on the right. One tap logs the outcome; the follow-up date is set by the location's rule. After 4 unanswered tries they are removed as No response (the number is a setting). Works on a phone.
- **Calendar**: by day or week, seats used and left. Mark Confirmed, Showed, No-show, Reschedule or Cancel. Showed offers the next round. A no-show goes back on the call list.
- **People**: search everyone. Removed people are hidden, never deleted; Bring back undoes it.
- **Brought on board**: hires, their rounds and source; mark Left with a date and reason for the retention report.
- **Reports** (admins): Show rate, Source (type in monthly spend per source for cost per application, show and hire), Activity per caller, Booked by, Retention. Each downloads as CSV.

## Getting applicants in

- **+ Add applicant**: by hand, or upload resumes (one applicant per file; the resume is read for name, email, phone, city and ZIP).
- **Admin, CSV import**: for the ADA export or Facebook and Instagram lead-form downloads. Match the columns once; they are remembered.
- **Admin, Job-board emails**: paste or upload an Indeed or ZipRecruiter "new applicant" email (.eml). Ones missing a name or a way to reach them wait for a quick fix. Reading a real inbox comes when Surge gives access.
- **Export** (Admin): everything for a location in one zip, applicants, calls, interviews, outbox and resumes. The applicant data is Surge's.

## Still to come

Email sending (off until a mailbox is connected), texting (phase 2, after the carrier registration), reading the job-board inbox and Facebook lead forms (phase 3). No AI in phase 1 (Cai, 7 Dec): the resume shows as its plain text. The AI she wants later is the first outreach to new applicants and automatic replies, in later phases.

## For changes

Code: `matthew/hiring-system/` in the repo. Tests: `node matthew/hiring-system/tests/hiring-test.mjs`. Deploy: `bash matthew/hiring-system/tools/deploy-hiring.sh <label>` (must end "deploy: OK"). The data lives beside public_html in `hiring-data/`, never served.
