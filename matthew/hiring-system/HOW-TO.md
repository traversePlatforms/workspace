# Hiring desk: how to use it (phase 1)

Built 7 December 2026; ten additions the same evening (below). Your own product; Surge gets user access under a licence. Nothing reaches an applicant yet: every email and text it would send is written to an outbox and shown on the person as "Would send".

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

## Added 7 December (evening)

- **Stars and a quick note**: 1 to 5 stars and a short note (160 characters) on each person, right in the call list, the Call Hub and their page. The quick-note buttons come from Admin, Location. The list sorts by rating ("Best rated first") and filters by it.
- **On hold**: put someone on hold, with or without a date. On that date they come back on the call list by themselves; "Take off hold" does it now. **Stagnant** (in the list's status menu): open people with nothing done for 7 days (a setting).
- **Vetted by / Done by**: processing records who vetted them (you, unless you type another name). Each interview is "done by" the round's "who runs it"; marking Showed asks who ran it. The Activity and Booked-by reports show Vetted and Interviews run per person.
- **Resend confirmations** (Calendar): pick the round and day (tomorrow to start), see how many it would reach, then "Write them". A second tap the same day writes nothing twice.
- **Brought on board**: asks for the role (list in Admin, Location), start date and who brought them on (you to start). Edit them later from the Brought on board list. The Retention report shows roles and who brought them on.
- **No email**: tick it on hand entry when they have none; no email is ever written for them. The apply page still needs a phone or an email.
- **Booking links**: "Send booking link" in the Call Hub, on their page, or in the booking panel writes the Booking link template with a private link. The link opens a page where they see only your open seats for that round and pick or change their time (first name only, nothing else about them). It works for 7 days (a setting); a newer link replaces it. Same seat limits as booking by hand. Their bookings show as "Applicant (self-booked)" in the reports. Use `{booking_link}` in any template. Nothing is sent yet, so no applicant sees a link until sending is turned on.
- **Calendar invites**: each booking, move and cancel puts an invite (.ics) on the email in the outbox. **My calendar feed** (top bar): make a private address to subscribe to in Google, Outlook or Apple; it lists the interviews you run with first name, round and place only. "New address" or "Turn off" ends the old one.
- **Reactivation** (Admin, Location, off to start): after 30 days with nothing done, No-show, Not interested, On hold and Removed for No response come back on the call list as "Reactivation" with their own template, and count as their own row in the Source report. "Reactivate" on their page does it by hand. Never other removal reasons, never anyone removed as "Asked not to be contacted".
- **Missed-call text back** (Admin, Location, off): ready for when a phone line is connected (phase 2). "Try it" with a number finds the applicant and writes the Missed call text to the outbox, held.

## Getting applicants in

- **+ Add applicant**: by hand, or upload resumes (one applicant per file; the resume is read for name, email, phone, city and ZIP).
- **Admin, CSV import**: for the ADA export or Facebook and Instagram lead-form downloads. Match the columns once; they are remembered.
- **Admin, Job-board emails**: paste or upload an Indeed or ZipRecruiter "new applicant" email (.eml). Ones missing a name or a way to reach them wait for a quick fix. Reading a real inbox comes when Surge gives access.
- **Export** (Admin): everything for a location in one zip, applicants, calls, interviews, outbox and resumes. The applicant data is Surge's.

## Still to come

Email sending (off until a mailbox is connected), texting (phase 2, after the carrier registration), reading the job-board inbox and Facebook lead forms (phase 3). No AI in phase 1 (Cai, 7 Dec): the resume shows as its plain text. The AI she wants later is the first outreach to new applicants and automatic replies, in later phases.

## For changes

Code: `matthew/hiring-system/` in the repo. Tests: `node matthew/hiring-system/tests/hiring-test.mjs` (284 checks) and, for the screens in a browser, `tests/hiring-screens.mjs`. Deploy: `bash matthew/hiring-system/tools/deploy-hiring.sh <label>` (must end "deploy: OK"). The data lives beside public_html in `hiring-data/`, never served.
