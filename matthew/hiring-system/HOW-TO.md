# Hiring desk: how to use it (phase 1)

Built 7 December 2026; ten additions the same evening (below). Your own product; Surge gets user access under a licence. Nothing reaches an applicant yet: every email and text it would send is written to an outbox and shown on the person as "Would send".

## Getting in

- Address: **traverseplatforms.com/hire-d219d7/** (private, linked nowhere).
- Sign in with **m.sharpe@traverseplatforms.com** and your 8-digit code. The code is in `~/.ssh/hiring-codes.txt` on the cloud computer. It is not written anywhere else.
- You are the owner: every location, every screen. Sessions last 60 days.

## First things to set (Admin)

1. **Location**: the office address, office ZIP (used for distance), the phone shown in messages, job titles, sources, removal reasons, follow-up rules, duplicate check, reminder times. The sources start Indeed, Facebook ads, ZipRecruiter, Instagram ads, then Apply page, Referral, Walk-in, Import, Other.
2. **Rounds**: 1st interview, 2nd interview, Final round, Orientation (was Training) and First day exist but have **no times yet**. Add the weekly slots (day, start, length, seats), who runs each round, where, and any closed days. Booking only offers these slots.
3. **Team**: add each person with their email and roles for this location: admin, caller, interviewer. Their code shows once on screen; give it to them by phone or in person. "New code" replaces a lost one.
4. **Templates**: the draft wording for Left message 1 and 2, Booked and Reminder per round, No-show, Rescheduled and Brought on board. Edit and preview with a test applicant. Add free templates for a caller to send by hand.
5. **Apply page**: its words are Surge's to set. It is built but not linked anywhere until you say.

## Day to day

- **Process**: one new applicant at a time, newest first (Oldest first is a choice beside the search), the resume's text beside it (download the file for the original). Fix the fields, deal with any duplicate (Merge, Keep both, Skip), then press Enter to save to the call list. Remove needs a reason. Book now opens the booking panel. The search box at the top filters as you type (name, phone, email, job, source, city, ZIP) and also lists anyone already on the desk who matches. Today's numbers (Calls, Connected, Left message, Booked, Confirmed, Showed, No-show, Brought on board) sit under the search: tap one to see who.
- **Call Hub** (People is part of it since 9 Dec): tiles on the left for where everyone on the call list stands: New / Open, No answer, LM1, LM2, LM3 (left message 1, 2, 3), On hold, Came off hold. Tap one to list those people; Everyone lists all but removed (what People showed), Follow-up due the ones to call now. The next person to call is in the middle with a tap-to-call number; the list, search and filters on the right. One tap logs the outcome; the follow-up date is set by the location's rule. Without the call-list sequence, after 4 unanswered tries they are removed as No response (the number is a setting). Works on a phone.
- **Calendar**: by day or week, seats used and left. Mark Confirmed, Showed, No-show, Reschedule or Cancel. Showed offers the next round. A no-show goes back on the call list.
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

## Demo mode (added 7 December, late)

- **The Demo switch** sits in the top bar, beside your name, for everyone signed in. Off (the start) is the real desk, still blank. On, the whole desk runs on a separate made-up copy: a yellow band across the top of every screen says "Demo: made-up data. Nothing here is real." Your switch is remembered for that sign-in only; your phone and laptop can be in different modes.
- **What it holds**: two locations (a demo copy of "Surge – Englewood" with times and seats filled in, and "Colorado Springs (demo)"), nine invented staff (2 admins, 4 callers, 3 interviewers) and about 245 invented applicants from the last 90 days across every source and every status: a New queue waiting, people being called with left messages, call-backs, booking links, upcoming interviews (some slots full), no-shows, second rounds, training, first days, hires (some left), on hold, reactivation, removed for each reason, opted out, people stagnant or due for reactivation, and duplicates to merge. Calls per caller per day, stars and notes, monthly spend per source (so cost per hire shows) and the would-send messages in the outbox are all there. Names are made up, numbers are 555-01xx, emails are example.com and example.net.
- **Everything works in demo** exactly as in the real desk: processing, the Call Hub and its follow-up rules, booking with seat limits, booking links (the link opens a page with the same band), resend, reactivation, reports and CSV, export, CSV import, job-board emails, the missed-call stub (on in the demo Englewood). Nothing is sent in either mode.
- **Try intake**: Admin, Demo has made-up samples to download: job-board emails (paste one on the Job-board emails tab; take the Indeed one in twice to see the duplicate check), two resumes (+ Add applicant, Upload resumes) and a CSV (CSV import).
- **Reset demo** (on the band, or Admin, Demo; owner and admins): puts the made-up picture back as it started, with dates moved to today. Everyone's switch stays on.
- **Kept apart on the server**: in demo the real data is not opened at all, so nothing you do there can reach the real desk, its export, its reports or its calendar feeds, and real data never shows in demo. Calendar feeds and booking links made in demo only work in demo. Your sign-in, code and real roles are the same; in demo you are the owner too.

## Added 9 December

- **Resumes** (tab, admins and callers): **Upload a batch** (name, notes copied onto every resume, job board, job; drop up to 100 PDF, DOC, DOCX, TXT, RTF or PNG files, 5 MB each). Each is read in the background for first name, last name, email and phone, by plain rules (no AI). PNG files can't be read here, so their fields start empty. **Batches** shows each batch's progress. **Queue**: one resume at a time, shown large, with the fields beside it; fix them, add stars and notes, tick Send email / Send text, then **Save to the call list** (the duplicate check asks Merge, Keep both or Skip) or **Remove resume** with a reason. Previous / Next keeps your edits. **Removed** has Restore. **Remove duplicates in the queue** counts first, then removes them.
- **Cai's emails** are on Surge – Englewood's templates (Admin, Templates): the four interview bookings, reactivation, Left message 2, No-show, First outreach, and two to send by hand (previous application, follow-up). Her wording as she wrote it. New merge fields: {job_board}, {when}, {directions} (Admin, Location: Directions and parking).
- **Call-list sequence** (Admin, Location; on for Englewood): Open: email + text; Day 1: Left message 1 + text; Day 2: Left message 2 + email (no text); Day 3: Left message 3 + text; then On hold for 90 days and back with the "Knock Knock" email. Days count Mon–Fri. The list shows each person's step and day; "Call-list sequence: due today" in the list's menu. Anyone who answers, books, is removed, has no email or opted out leaves it. Day 2 has no text (switched off, 11 Dec). Nothing is sent.

## Added 9 December, later: Cai's texts and the round questionnaire

- **Texts**: Surge – Englewood's text templates are Cai's (Admin, Templates): Open, Day 1, Day 3, Booked and Reminder (1st interview), No-show, Brought on board, Reactivation. Three are picked by hand from the profile's menu: Interview calendar link, Reactivation Day 2, Referral / PR Day 1. Day 2 has no text (its text is off; see below). Texting is still off; they wait in the outbox as "held".
- **Text on / off per step** (11 Dec, Cai; Admin, Templates, beside each template's text): untick "Text on for this step" and Save, and that step writes no text at all (nothing in the outbox, nothing flagged missing); the wording stays for later. Admins (Cai, you) can change it; the list marks switched-off ones "text off".
- **Day 2 has no text**: its text is off and blank, ready for Cai to write and switch on. This switch only says which steps *would* text: texting as a whole and the scheduler's email stay off, and nothing is sent.
- **Questionnaire** (Cai's Google Form, inside the desk): **Admin, Questionnaire**: type the questions (short text, long text, yes/no, multiple choice, required or not), pick the round that sends it by itself (or none) and how many days the link works. The first question there is a marked EXAMPLE: replace it. **Send questionnaire** on a profile writes the invitation (the "Round 3 questionnaire" template) to the outbox; being booked into the chosen round does it automatically. The applicant answers on a private page and can change answers until the link expires. Their answers show on the profile under **Questionnaire**, with the date. The interviewer who runs that round gets an alert (**Alerts** in the top bar) and a held email with the answers; if the round names no one, the location's admins do. Nothing is sent yet. If they already answered the Google Form, **Admin, Questionnaire, CSV** matches its export to applicants by email, then phone.
- Both are in **Demo** too: a few made-up applicants have answers, and the demo owner sees the alerts.

## Added 11 December: Cai's round 6

- **On hold with a time and a hold note** (Process, the Call Hub card, their page): pick the day, a time if you like, and write a hold note (why, and what to say on the call back). With no time it works as before: they come off when the day begins. With a time they come off at that time (within about 5 minutes: the cloud computer's tick now runs every 5 minutes).
- **When they come off hold** their card in the Call Hub (Came off hold) and their page show the hold note in a purple box, with who wrote it and when, and **View notes** opens all their notes and history. The note is in their history too.
- **Call Hub**: tap a tile (or Follow-up due, Everyone) and the first person in that list opens in the middle, laid out like the Process form, ready to call. Tap another name to open that one. Log the call and the next one in the list opens. "Next" skips ahead. An empty tile says "Nobody here." On an iPad the tiles and the list sit on the left, the person on the right.

## Getting applicants in

- **+ Add applicant**: by hand, or upload resumes (one applicant per file; the resume is read for name, email, phone, city and ZIP).
- **Admin, CSV import**: for the ADA export or Facebook and Instagram lead-form downloads. Match the columns once; they are remembered.
- **Admin, Job-board emails**: paste or upload an Indeed or ZipRecruiter "new applicant" email (.eml). Ones missing a name or a way to reach them wait for a quick fix. Reading a real inbox comes when Surge gives access.
- **Export** (Admin): everything for a location in one zip, applicants, calls, interviews, outbox and resumes. The applicant data is Surge's.

## Still to come

Email sending (off until a mailbox is connected), texting (phase 2, after the carrier registration), reading the job-board inbox and Facebook lead forms (phase 3). No AI in phase 1 (Cai, 7 Dec): the resume shows as its plain text. The AI she wants later is the first outreach to new applicants and automatic replies, in later phases.

## For changes

Code: `matthew/hiring-system/` in the repo. Tests: `node matthew/hiring-system/tests/hiring-test.mjs` (630 checks) and, for the screens in a browser, `tests/hiring-screens.mjs`. Deploy: `bash matthew/hiring-system/tools/deploy-hiring.sh <label>` (must end "deploy: OK"). The data lives beside public_html in `hiring-data/`, never served; the demo copy in `hiring-data/demo/`. `php hire.php demoreset` (in the api folder) refills the demo from the command line; `php hire.php check --demo` counts it.

## Added 9 December, evening: Cai's real questions and corrections

- **The questionnaire is now Cai's Google Form** (Admin, Questionnaire): 25 items, with her four section headings (Reflections, Growth and Leadership, Personal Style and Team Fit, Final Vibe Check), a date for the start date and a 1-5 scale. You can add a **Date** question or a **Section heading** (its note goes in the Choices box).
- **The link is in the Final Round confirmation.** When someone is booked into the Final Round, the confirmation email and text carry their own private questionnaire link (7 days) and no second message goes. The "Send questionnaire" button on a profile still writes one by hand.
- **Her corrections are in:** 720-719-5495 on every template and as Englewood's phone; Lance's address is lance@surgeftw.com; the no-show email says "an interview"; typos fixed: "Wit's our growth, wew are" to "With our growth, we are"; "our role" to "the role"; "72—719-5495" to "720-719-5495"; "in person" to "in-person"; "W2" to "W-2"; "Info@" to "info@"; "any question that pops up" to "any questions that pop up"; the smartphone-notebook line reworded; "7a.m.– 6p.m." to "7 a.m. and 6 p.m."; "Knock Knock . . .Still" spacing; "didn't show" to "didn't show up"; missing full stops after "{when}" and the office address; a comma added in the outreach address line and the reactivation text; "This is" lowercased after "Hey/Hi {first_name},"; a double space in the Final Round email.

## Added 10 December: Cai's round 5

- **On hold from Process**: beside Save, Book now and Skip, pick the day they come off hold and tap **On hold**. They leave Process (counted as processed, vetted by you) and wait On hold. The same date box is on the Call Hub card and their page.
- **Came off hold by itself**: on that day (from midnight, the office's time) they move to the Call Hub's **Came off hold** tile and are next to call. Nobody has to open them: the cloud computer runs the desk's tick every 15 minutes (`hiring-tick` timer: `php hire.php tick`, real and demo), and the screens do it too when they load.
- **Dashboard** (first tab): one office's day at a glance, like Cai's old ADA dashboard but in the order the work flows: **Leads** (new leads, processed, waiting in Process, contacts), **Calls** (made, connected, left message, no answer, booking links, came off hold), then **each round in order** (booked, or "invited back" for the later rounds; on the calendar; confirmed; showed; no-show), **Brought on board**, and **Coming up** (each round's next day and next 7 days). **Today**, **Yesterday** or **This week** (from Monday). Tap a number to list those people. It refreshes itself every hour (Refresh does it now) and shows when it was updated. Her ADA tracks (Charity, IBRE): add them as job titles in Admin, Location; with more than one job each number shows its split per job.
- **Message scheduler** (Admin, Location, under the call-list sequence; admins): pick the message (any template with email words), the time, the days of the week, Emails (SMS is greyed: texting is off) and who it goes to: a day's interviews in a round (today, tomorrow, in 2 days; still booked), everyone in a status, or a Call Hub list (for example Came off hold). Times are Mountain time. **Preview** shows who it would go to right now; **Run now** runs it once; **Log** shows each run and who was on it. **Not sending yet: Matthew turns this on.** Until you flip "Turn scheduler email on" (only you see it, per location), every run is a dry run: the list is kept and nothing is written or sent. With it on, runs write their emails to the outbox like every other message (still held while the desk's email sending is off).
- **A Final round and Orientation**: new locations have 1st interview, 2nd interview, Final round, Orientation, First day. "Training" is now "Orientation" everywhere (Englewood's "Orientation and Training" is "Orientation"; it already had its Final Round). Bookings stay with their round. Template names follow the round names.
- **The questionnaire goes with the Final round**: Englewood's Final Round confirmation already carries the private questionnaire link (Cai's 25 questions); a new location sends it by itself when someone is booked into its Final round (once it has questions). Held like every message.
- All of it is in **Demo** too: the five rounds with people in each, the Dashboard filled in, and three made-up schedules with their dry runs in the log.

## Added 14 December: Cai's round 7

- **Process is part of the Call Hub** (Cai: "I don't think we need a separate process and call hub tab"). The **New to process** tile at the top left of the Call Hub opens the next new applicant in the middle with the same form as before: search, Newest / Oldest first, Today's numbers, Save (Enter) to the call list, Book now, Skip, Remove, On hold with a day, time and note. After Save the next new one opens. The new ones are listed on the right. Old #process links land there.
- **Their page opens in the middle** (Cai: "instead of it opening up separately, can we make it open up in the middle?"). On the Call Hub, **Open their page** shows the full page in the middle column; **Back to the call card** (or Back to New to process) returns. Elsewhere (Dashboard, Calendar, Brought on board, Reports) it still slides in from the right.
- Both are in **Demo** too.

## Added 17 December: Blank and ADA export, the Confirmation email picker, Cai's two templates

- **Version picker** (top bar, Matthew and Cai only): **Real desk**, **Demo**, **Blank**, **ADA export**. Everyone else keeps the Demo switch. Each version has its own band and colour and its own copy of everything; none of them touches the real desk.
  - **Blank**: the desk as a new office would start it, set up like the real Englewood (rounds, templates, settings), with no applicants.
  - **ADA export**: Cai's ADA contacts (the 14 December export), placed by their ADA tags instead of all landing in Open: Day 1 / 2 / 4 on LM1 / LM2 / LM3, replied ("responded") and reschedules on New / Open, confirmed and unconfirmed as booked with the date unknown (Book gives them a time), no-shows as No-show, on hold as On hold, reactivation lists on the new **Reactivation** tile, rejected / declined / no response as Removed with that reason. Every ADA tag stays on the person and the search finds it. Admin, ADA export shows how many landed where. The export had no hired / fired / moved tags, so nobody is placed as Brought on board.
  - **Nothing sends from Blank or ADA export**, whatever a setting says: every would-be message there is marked "never sends", the scheduler only lists who it would reach, and nothing leaves the server.
  - **Reset** (the band, or Admin's last tab): Blank starts again from the real setup; ADA export imports the file again.
- **Confirmation email when booking** (Cai): next to Round, pick **In person** or the round's **Virtual** / **Phone** version. That email is written for them, the interview is marked Virtual or Phone (on their page and the calendar), and a move keeps it. Admin, Templates: open a round's confirmation and tap **+ Virtual version** or **+ Phone version** to make one. Admin, Location, **Interviews for a while**: "Virtual until Friday" makes the panel start on Virtual until then.
- **Cai's two templates**: the virtual Preliminary confirmation ("We saved you a seat ...") is the 1st round's Virtual version. **Its Zoom link is a blank to fill**: paste the plain zoom.us link in Admin, Templates (her email only had a tracking link). And **Referral outreach (email)** ("We heard you're worth meeting ..."), sent by hand from a person's page.
