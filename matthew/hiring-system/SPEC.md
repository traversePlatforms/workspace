# Hiring desk: phase 1 spec

Owner: Matthew Sharpe (his own product; Surge gets user access under a licence). Working name "Hiring desk" until he picks one.
Plan it serves: [plan-for-brandon-2026-12-07.md](plan-for-brandon-2026-12-07.md). Started 7 Dec 2026 on his go ("alright lets build it out").

## Ground rules

- **Separate from the Peak desk.** The Peak desk's own Hiring section (Cai's Peak candidates) stays as it is. This app has its own folder, data,
  accounts, sign-in and deploy script. It may copy patterns from `matthew/peak-pickleball-sponsorship/app/` (PHP API, one-page JS, append-only
  logs or SQLite, withLock, minify-public.cjs for served pages); it never includes or reads Peak files or data.
- **No reference-account data, ever.** The screens Matthew showed came from a friend's office account in another recruiting product. Build the
  functions in our own design and our own words. No names, layout copies, wording, numbers or applicant data from it, not in code, tests,
  fixtures or docs. Test data is invented (`Test Applicant 1`, 555-01xx numbers, example.com emails).
- **Nothing reaches an applicant in phase 1.** Email sending is built but **off** (a setting, default false, no mailbox connected). Texting is
  phase 2: templates exist for it, nothing sends. Every would-be message is written to an outbox log, shown on the applicant as "would send"
  so the flow can be checked.
- **The apply page is built but not linked anywhere** until Matthew says. Its words are a setting per location (draft defaults, plain, no
  claims about pay or the company beyond what the location's settings hold). It's Surge public copy once live, so the words stay Surge's to set.
- **Applicant data is Surge's.** Export everything per location (CSV + the resume files) from the admin screen.
- **Privacy.** Applicant data lives outside public_html, files 0600, folders 0700. No people-search, no lookups about applicants. No
  criminal-history question on the apply page and no auto-removal for it (plan decision 5, open).
- Codes and keys only in `~/.ssh/` on the VM (`~/.ssh/hiring-codes.txt`); never printed, never in git.

## AI: as little as possible (Cai, 7 Dec 2026)

Cai doesn't want much AI in it. Phase 1 shows no AI anywhere: the resume read code stays behind its off setting and out of the screens.
For later (logged, not built): AI writes and sends the **initial outreach** to new applicants, and later **automated replies** to applicants.
Nothing else is AI-driven unless she asks.

## Where it lives

- Code: `matthew/hiring-system/app/` (index.html, api/*.php, apply/index.php or apply/index.html + api).
- Live: `~/www/traverseplatforms.com/public_html/hire-<6 hex>/` (private path), data `~/www/traverseplatforms.com/hiring-data/` (beside
  public_html, never served).
- Deploy: `matthew/hiring-system/tools/deploy-hiring.sh <label>`, the same shape as the Peak `deploy-desk.sh` (live-vs-git check, backups,
  php -l, md5 compare, ends "deploy: OK"). Served pages go up as minified copies (shared/tools/minify-public.cjs).
- Tests: `matthew/hiring-system/tests/hiring-test.mjs` against a local PHP server with a throwaway data dir. Never against live data.

## Accounts and roles

- Roles: **owner** (Matthew: everything, every location, licence settings), **admin** (a location's settings, team, templates, reports,
  export), **caller** (Call Hub, processing, booking), **interviewer** (their calendar, mark showed/no-show, notes, book next round).
- A person can hold roles in several locations; the top bar switches location ("All locations" for owner/admin of more than one).
- Sign-in: email + code, same style as the Peak desk (hashed codes, session cookie, HttpOnly, SameSite=Lax, Secure). Phase 1 makes only
  Matthew's owner account; he adds others from the admin screen.

## Locations

Each location: name, office address, time zone (IANA), phone (for display), interview rounds and their slots, templates, team, apply-page
words, job titles offered, sources list. The first is "Surge – Englewood" (America/Denver). Adding one is a form, not code.

## Applicants

Record: id, location, name, phone (normalised E.164), email, job, source (job board / ad / apply page / walk-in / referral / import / other),
source detail (ad name), applied at, status, owner (caller), notes, resume file(s), resume read (fields below), history (every change, who,
when). Statuses: New → Processed → Contacting → Booked (round) → Showed / No-show → … → Brought on board → Active / Left (date + reason).
Removed (with a reason, from a per-location list) hides; Bring back undoes; nothing is ever deleted.

### Intake (all land in one New queue)

1. **Apply page** (public, per location): name, phone, email, job, how they heard, optional resume upload (pdf/doc/docx, 10 MB), a
   consent line for calls/texts/emails (wording a setting). Honeypot + rate limit per IP. Phone or email required.
2. **Job-board emails:** an inbox address per location. Phase 1: a parser that takes a raw .eml (paste or upload on the admin screen, and a
   `php api/intake-mail.php < file.eml` entry for a future mail hook) and pulls name/phone/email/job/source from common job-board email shapes,
   with a manual-fix screen when a field is missing. Reading a real mailbox is wired later when Surge gives access.
3. **Upload resume(s):** drop one or more files; each becomes an applicant from the resume read.
4. **Enter by hand:** a short form.
5. **CSV import** (for the ADA export): upload, map columns once (saved per location), preview, import. Each row goes through the duplicate check.

### Duplicate check

Before any save: same phone, or same email, or same name + same job within 90 days, in that location. Shows the match and offers Merge
(adds the new application to the old record's history), Keep both, or Skip. Settings: window days, which fields count.

### Resume read

Text from the file (pdftotext / docx unzip). If an AI key is configured on the server (setting off by default; the key in a 0600 file
outside public_html), ask the model for: work history (role, company, years), skills, sales/customer-facing experience yes/no, city; else
just store the text. Distance to the office: from the city/ZIP the applicant gives, by a local ZIP centroid table (no outside lookup about the
person). If the resume's email or phone differs from the application's, show both and let the processor pick the one to use.

## Processing screen

One applicant at a time from New, oldest first: the fields filled in, the resume on the side, duplicate check result, the resume read.
Buttons: Save (→ Processed, to the call list), Remove (reason), Book now (opens the booking panel). Keyboard: Enter saves and opens next.

## Call Hub

- **Left:** today's numbers for the location (or the caller): calls, connected, left message, booked, confirmed, showed, no-show, brought
  on board. Click a number to list those applicants.
- **Middle:** the next person to call (priority: new today first, then follow-ups due, then oldest untouched), with click-to-call (tel:
  link), their history, and the outcome buttons: No answer, Left message 1, Left message 2, Wrong number, Not interested, Booked (opens the
  booking panel), Call back at (date/time). Each outcome logs a call row and queues the matching template (email now; text in phase 2), and
  sets the next follow-up by a per-location rule (e.g. No answer → tomorrow, after LM2 → 2 days, after 3 tries → Removed: no response).
- **Right:** the list (filter by status, follow-up due, source, job, owner) and search.
- Works on a phone (single column, big buttons).

## Interviews

- Rounds per location (defaults: 1st interview, 2nd interview, Training, First day). Each round: weekly slots (day, start, length),
  capacity per slot, who runs it, where (address or video link), and exceptions (closed days).
- Booking panel: next open slots for the chosen round, with seats left. Booking sets the status and queues the confirmation template.
  Reminders queue at settings times (e.g. day before 6 pm, 2 hours before).
- Calendar: day and week views per round, seats used/left, the list per slot. Mark Showed / No-show / Rescheduled / Cancelled per
  person; Showed opens "book next round" from the same panel. No-show queues the no-show template and puts them back on the call list.
- "Brought on board": the list of people hired (date, round history, source), Active and Left (with the date left), for the retention
  report.

## Templates

Per location, per trigger: Left message 1, Left message 2, Booked (per round), Reminder (per round), No-show, Rescheduled, Brought on board,
plus free ones a caller can send by hand. Each has an email subject/body and a text body. Merge fields: {first_name}, {name}, {job},
{location}, {office_address}, {round}, {date}, {time}, {next_business_day}, {caller_first_name}, {phone}. Text bodies carry "Reply STOP to
opt out" automatically. Email drafts end "Thanks," with the location's name on the next line. Preview with a test applicant.
Sending: phase 1 writes to the outbox log only. Settings flag `email.send` stays false until Matthew connects a mailbox; the sender, when on,
will use tracked links per the house rule (opens + clicks; never wrap unsubscribe links). Not in phase 1.

## Reports (per location, date range, by day/week)

- **Show rate:** booked vs showed vs no-show per round, per day.
- **Source:** applications, processed, booked, showed, brought on board, per source and source detail (ad), with conversion % at each step.
  A per-source spend box (typed in per month) gives cost per application, per show and per hire.
- **Activity:** per caller: calls, connected, left messages, booked, and their bookings' show rate.
- **Booked by:** who first booked each person, and how those went.
- **Retention:** hires by month, still active after 7/30/90 days.
- Every report downloads as CSV.

## Admin

Location settings, rounds and slots, team (add person, roles per location, reset code), templates, removal reasons, sources list, follow-up
rules, apply-page words, CSV import, email-intake test, export all (zip: applicants.csv, calls.csv, interviews.csv, resumes/).

## Done means

- Tests cover: sign-in and roles (a caller can't open admin; a person sees only their locations), each intake path, duplicate check,
  processing, every Call Hub outcome and its follow-up rule, booking capacity (a full slot can't be overbooked, also under two bookings at
  once), showed/no-show, template merge, reports' counts on a fixed fixture, CSV import mapping, export, the apply page's rate limit and file
  checks, and that nothing is ever sent (outbox only).
- Deployed to the private path with Matthew's owner account; the "Surge – Englewood" location set up with default rounds; no applicants.
- A one-page how-to for Matthew (PDF via shared/tools/md2pdf.mjs).

## Additions (7 Dec 2026)

Ten additions on top of phase 1, same ground rules (nothing sent, no AI in the screens, invented test data, applicant data outside
public_html). The database changes are a migration (`schema.v` in the kv table): columns are added, nothing is dropped or rewritten,
and settings already saved in Admin are kept (new settings come in as defaults only where a key is missing; new templates are added
with INSERT OR IGNORE, so edited ones stay).

1. **Rating and quick note.** Each applicant gets 1–5 stars and a short note (160 characters), edited in place from the call list and
   the Call Hub. Quick-note buttons come from a per-location list (Admin, Location). The list sorts by rating and filters by a minimum
   rating.
2. **On hold and Stagnant.** A status "On hold" with an optional "until" date; on that date they go back on the call list by
   themselves (a sweep that runs with the screens and from `php hire.php sweep`). "Take off hold" does it by hand. The list's
   "Stagnant" filter: open people with no activity for N days (Admin setting, default 7).
3. **Vetted by / Done by.** Processing records who vetted the applicant (defaults to the person processing, editable). Each interview
   records who ran it: it defaults to the round's "who runs it" and can be changed when marking Showed. The Activity and Booked-by
   reports gain "Vetted" and "Interviews run" columns.
4. **One-tap resend.** On the calendar, per round and day (tomorrow by default): a preview count, then the round's confirmation
   template queued to everyone booked. A second tap the same day queues nobody twice (each interview is checked against today's
   resends); someone booked since then still gets theirs.
5. **Brought on board details.** Role (a per-location list in Admin), start date and "brought on by" (defaults to the person marking
   it). Shown and editable on the Brought on board list; the Retention report gains Roles and Brought-on-by columns.
6. **No email.** A "No email" box on hand entry: the email is left empty on purpose, and no email is ever queued for them. The apply
   page still asks for a phone or an email.
7. **Self-booking link.** A private link per applicant and round (random token, kept hashed; expires after a setting, default 7 days)
   opens a public page, `book/?t=…`, showing only that location's open seats for that round. The applicant picks a time or changes it;
   booking goes through the same lock and seat count as staff booking (no overbooking, also with two at once). Rate limited per
   address; a bad or expired token is a plain 404 page. The page shows the applicant's first name and nothing else about them.
   Templates gain `{booking_link}` (a fresh link is made when a template that uses it is queued). The Call Hub has a "Send booking link"
   outcome, and the booking panel a "Send a booking link instead" button; both write the "Booking link" template to the outbox (held).
   Interviews booked this way are booked by "Applicant (self-booked)", which is how they show in the reports. The page is linked from
   nowhere but those (unsent) templates.
8. **Calendar invites.** Every booking, move and cancel writes an .ics (METHOD:REQUEST or METHOD:CANCEL, one UID per interview kept
   through a move, SEQUENCE up by one on each change) attached to the queued email in the outbox (a new "Cancelled" template carries the
   cancel). Each staff person can make a private calendar feed address (random token, kept hashed, shown once; "New address" or "Turn
   off" in My calendar feed) listing the interviews they run, for Google, Outlook or Apple. The feed holds first name, round and place
   only: no phone, no email, no notes.
9. **Reactivation.** A per-location rule, off by default: after N days (default 30) with no activity, No-show, Not interested, On hold
   (without a future "until" date) and Removed for No response go back on the call list with the status "Reactivation", queue their
   own "Reactivation" template, and count in the Source report under their own "Reactivation" source row. A "Reactivate" button does it
   by hand. Never other removal reasons, and never anyone who opted out (removed as "Asked not to be contacted" at any time).
10. **Missed-call text back (phase 2 stub).** A setting (off), a "Missed call" template, and `action=missedcall` /
    `php hire.php missedcall --loc <slug> --from <number>`: with the setting on, it finds the applicant by number and writes the text to
    the outbox as held. No telephony; nothing is sent.

## Demo mode (7 Dec 2026)

Matthew, 7 Dec: "a slider that switches in demo mode, and the demo mode has a bunch of made up people and applicants and such so that we can
see what it looks like filled out but also so we can test the functionality ... I still want the blank version". Same ground rules
(nothing sent, no AI in the screens, invented data only, applicant data outside public_html).

- **The switch.** A "Demo" switch in the top bar for everyone signed in; default off. On, a yellow band on every screen (and atop the
  drawer and dialogs, the self-booking page and the apply-page preview): "Demo: made-up data. Nothing here is real." The mode belongs to
  the session (`action=demo`, POST, signed in only): a marker file `hiring-data/demo/sessions/<sha256 of the session cookie>.json`
  (0600) holds the person's email, name, owner mark and roles; it expires 60 days after last use and goes when they sign out, switch off,
  or their real code is reset.
- **Two stores, chosen on the server per request.** The real store is `hiring-data/` (hire.sqlite, files/, mail/, audit.log,
  outbox.log); the demo store is `hiring-data/demo/` with the same layout. lib.php picks the store once, before any query, from the
  session's marker (`demoSession()`, `setMode()`, `dataDir()`); every query, file, log, export, report and feed of that request uses it.
  In demo the real hire.sqlite is not opened at all (tested: byte for byte unchanged after a busy demo session). Signing in is always
  against the real accounts. Not a client-side filter.
- **Tokens.** Self-booking links and calendar feeds made in demo carry `demo-` before the token (`book/?t=demo-…`,
  `api/feed.php?t=demo-…`); the prefix chooses the demo store, and the token is looked up only there. A real token never opens in demo
  and a demo token never in real. The apply page uses the session cookie (the Admin preview in demo shows the demo store).
- **The person in demo.** The same account, mirrored on first use (`demoPerson()`): same name and email, owner in demo if owner in
  real, otherwise their real roles in every demo location. No code in the demo store (codes are only for signing in, which is real).
- **The seed** (`api/demo.php`, `DemoSeed`): deterministic from a seed number (default 20261207) and "now" (dates relative to today):
  two locations ("Surge – Englewood" demo copy with weekly slots and seats, one closed day; "Colorado Springs (demo)"), four rounds each,
  nine invented staff (2 admins, 4 callers, 3 interviewers; example.net), about 245 applicants over 90 days across Indeed, Facebook ads,
  ZipRecruiter, Instagram ads, Apply page, Referral, Walk-in and Import, each played forward from the day they applied through the same
  steps the desk takes (processing, calls by the follow-up rule, booking into real slots within seats, showed / no-show, next rounds,
  brought on board with role and start date, left, on hold with and without a date, removal for each reason, opt-out, reactivation),
  plus duplicates waiting to merge and two merged, stars and quick notes, booking links that work, resumes (small generated PDFs),
  monthly spend per paid source for four months, outbox rows "held" with invites, and two job-board emails (one done, one needing a fix).
  Names come from lists of common first and last names put together; phones 555-01xx (303, 720, 719, 970); example.com / example.net;
  made-up street addresses. The missed-call stub is on in the demo Englewood; reactivation is off (as in real) so its candidates stay
  visible.
- **Reset.** "Reset demo" on the band and in Admin, Demo (owner and admins, demo only), and `php hire.php demoreset [--seed N] [--now T]
  [--base <desk address>]`: one transaction empties every demo table (the schema stays), the demo files and logs, and runs the seed. The
  session markers are outside the store, so every demo session survives a reset (the person is mirrored again on the next request).
  `--demo` runs check, sweep and missedcall on the demo store; `intake-mail.php --demo` too.
- **Samples** (`action=demosample`, demo only): made-up job-board emails (Indeed-shaped, ZipRecruiter-shaped HTML, a lead form, one with
  no contact), two resumes and a CSV, for trying intake.
- **Kept apart.** Demo exports and report CSVs are named `DEMO-…`; the demo feed is called "DEMO interviews (made-up data)". Real exports,
  feeds and reports read only the real store.

## Resume batches (9 Dec 2026)

Cai asked for a way to take in a pile of resumes at once (she showed the resume upload in the other product her friend's office uses;
reference only: our own design and words, none of its look, names or data). A "Resumes" tab for admins and callers of a location.

- **Upload a batch:** batch name, batch notes (copied onto every resume's notes, editable per resume), job board (the location's sources,
  or None) and job. Drop zone or click; up to 100 files a batch; PDF, DOC, DOCX, TXT, RTF or PNG, 5 MB each, first bytes checked. The
  page sends 8 files a request (the server takes 20). Files live under `hiring-data/files/<location>/` (0600, never served); tables
  `rbatches` and `rqueue` (schema v3).
- **The read (no AI, Cai 7 Dec):** after the upload, a background job (after the answer has gone, PHP-FPM `fastcgi_finish_request`;
  otherwise each look at the batches reads for 1.5 s, and opening a resume reads it at once; `php hire.php readq` from the command line)
  takes the text out (our own PDF reader, DOCX unzip, the old-DOC text runs, TXT, our own RTF reader; the server has no pdftotext,
  antiword or tesseract) and fills first name, last name, email and phone by plain rules (`resumeFields` in resume.php: a "Name:" line,
  else the first top line that reads as 2–4 capitalised words, "Last, First" swapped, else the file name; the phone marked cell/mobile/
  phone first). PNG: no OCR on the server, so the fields stay empty. A field typed in before the read finishes is kept.
- **Batches:** files, being read, read and in the queue, saved, removed per batch; updates itself while reading.
- **Queue:** one resume at a time, shown large (PDF inline, PNG as an image, other types as their text), "Open in a new tab"; job board,
  job, first, last, email, phone (normalised), 1–5 stars, notes; Send email / Send text ticks; Previous / Next (edits kept); a batch
  filter. **Save to the call list** goes through the desk's intake (`intakeSave`, the duplicate check): a match shows Merge into #,
  Keep both, Skip (removed as Duplicate). New: Processed, vetted by the saver, with notes, stars and the file; the ticks write the call-list
  sequence's first step (or the First outreach template where the sequence is off), held. Merge: the file and notes go on their record,
  nothing is written. **Remove resume** needs a reason from the location's list; **Removed** lists them with Restore. **Remove duplicates
  in the queue** counts first, then removes as Duplicate the later of two resumes with the same phone or email, and any already on the desk.
- Export: `resume-queue.csv` and `resume-queue/` (files not yet on an applicant).

## Cai's email templates (9 Dec 2026)

`api/surge-templates.php`, applied by `php hire.php surgetemplates --loc surge-englewood` (also on the demo Englewood by the seed). Her
wording as written (typos kept and listed for Matthew); blanks become `{first_name}`, `{job_board}` (new: the source), `{when}` (new:
"Wednesday, December 9, 2026 9:59 AM" style), `{office_address}` and `{directions}` (new location setting). A template with its own
sign-off gets no "Thanks, <location>" added. Triggers: Preliminary booked = "We saved you a seat"; 2nd interview booked = "Round Two";
Final Round booked = "One more convo" (location manager); Orientation and Training booked = "Welcome to the Team"; reactivation = "Knock
Knock"; lm2 = "We'll take that as a maybe"; noshow = "Should we try that again?"; outreach (new, First outreach) = "didn't go unnoticed";
free:previous-application and free:follow-up by hand. Email only; texts unchanged. The office address, ZIP and directions are filled from
her emails only where empty. "Out of office" is an auto-reply, not used.

## Call-list sequence (9 Dec 2026)

Cai's sequence for new applicants: Open / New: email + text; Day 1: Left message 1 + text; Day 2: Left message 2 + email + text; Day 3:
Left message 3 + text; then (Cai via Matthew, 9 Dec: "From day 3 they should go to reactivation to automatically follow up again in 3
months") On hold and back on the call list after 90 days with the Reactivation template ("Knock Knock"), due, and the sequence starts again.

- Location setting `cadence` (Admin, Location): on/off, the days counted (Mon–Fri to start; the desk had no business-day setting, so this
  is new), reactivation days (90; 0 = never), and the steps (label, day, the call outcome that marks it, email template, text template).
  Off by default; on for Surge – Englewood from the first `surgetemplates` run (kv `surge.cadence.<id>`; later runs keep an admin's changes).
- Day N = the Nth counted day after they came in (or were reactivated), in the location's time zone. The list and the applicant show the
  step and its day; the list's "Call-list sequence: due today" filter shows who is due today or late.
- The first step is written at intake (not CSV imports; the resume queue uses its ticks). Left message 1/2/3 (new outcome "Left message 3")
  write that step's messages instead of the lm1/lm2 templates, and set the follow-up to the next step's day. Inside the sequence the
  "remove after N tries" rule does not apply.
- Out of the sequence, never brought back by it: anyone who answers (Not interested, Call back, Booked), is booked or removed, has No email,
  or asked not to be contacted (their hold stays, with no date, for a person to decide).
- Day texts are placeholders (`cad:open`, `cad:lm1`–`cad:lm3`, "CAI TO WRITE."). Everything is held: email sending is off, texting phase 2.

## J.A.R.V.I.S. (9 Dec 2026)

9 Dec 2026 (Matthew: "add jarvis to the peak homepage for everyone ... Every application should have access to jarvis"): a chat button for every sign-in; chats in `hiring-data/jarvis/` (0700/0600). The owner (Matthew) sees all; everyone else is ASK mode: answers, and any change goes to Matthew. `jv.php hire look` returns counts for the person's own locations only, never an applicant's name; `tool` is refused. Nothing is ever sent. Prompt `traverse/ops/jarvis-hire-prompt.md`.

## Cai's texts and the round questionnaire (9 Dec 2026)

Cai Silva (Surge's recruiter) asked for both on 9 Dec. Everything is held: email sending is off, texting is phase 2. Both are also in Demo mode (seed: `api/demo.php`).

**Texts.** Her "SMS Templates" email (templates-source/cai-surge-sms-2026-12-09.txt) is loaded by `php hire.php surgetemplates --loc <slug>` (same command as the emails; the earlier templates stay in kv `templates.before-surge.<time>`; only the text column of a trigger changes, plus three named templates). Her GoHighLevel fields became the desk's: first_name {first_name}, location.name {location}, appointment start time/date {time}/{date}, full_address {office_address}, user.first_name {caller_first_name}, contact.position {job}, contact.jobsite {job_board}, "(Insert link here)" {booking_link}. No new merge fields were needed. Slots: Open -> cad:open; Day 1/LM1 -> cad:lm1; Day 3/LM3 -> cad:lm3 (no Day 2 text was in her email; cad:lm2 stays "Cai to write"); Preliminary Interview Confirmation -> Booked, 1st interview; Evening Text Reminder -> Reminder, 1st interview; No Show -> noshow; Welcome/Orientation -> onboard; Reactivation Day 1 -> reactivation; named, picked by hand: free:interview-calendar-link, free:reactivation-day-2, free:referral-pr-day-1. Typos fixed: "ILet" -> "Let", "leink" -> "link", "Referal" -> "Referral", "You're in, {first_name}" -> "You're in, {first_name}!"; curly apostrophes made straight. Her text said 12 templates; the email holds 11.

**Questionnaire** (`api/questionnaire.php`, page `q/index.php`). Per location, in settings.questionnaire: `questions` (id, text, type short/long/yesno/choice, options, required), `autoRound` (round id; 0 = by hand only), `days` (link life, 7). Admin, Questionnaire edits them (locsave, admins only) and holds the Google Form CSV fallback (`qcsv`: columns matched to questions by their exact words, rows to applicants by email then phone; check first, then import). Seeded for Englewood: one marked EXAMPLE question; autoRound = the 3rd round (Final Round; Training if there is no 3rd).
- Tables (schema v4): `qlinks` (hashed token, like booklinks), `qanswers` (one row per applicant and round, questions kept with the answers), `alerts`. Template `questionnaire` ("Round 3 questionnaire", {questionnaire_link}, email + text).
- Page `q/?t=<token>`: 32 hex, kept as sha256, 7 days, linked nowhere; bad/old/replaced = plain 404; same limits as book/. Answer once, change until it expires. A demo link carries `demo-` and opens only the demo store.
- Sending: "Send questionnaire" on the profile (`qsend`, admin/caller), and automatically when booked into the autoRound (first booking only; not on a move; not if answered or a live link exists). History: questionnaire sent / answered / answers changed.
- On answers: an alert (bell "Alerts" in the top bar, `alerts` / `alertseen`) and a held email with the answers (outbox trig `questionnaire-answers`) to the interviewer who runs that round (its Who runs it, or the booked interview's done-by); with none named, the location's admins; with no admin, the owner.

## Cai's questions in the desk, the link in the Final Round email, her corrections (9 Dec 2026, build 2026-12-09.3)

Cai's answers (relayed by Matthew, 9 Dec) and her 11:03 am corrections email. Held as everything else; also in Demo.

- **Her real questions.** Her link (a click-tracking redirect) led to the public Google Form "Post - Interview Questionnaire"; read from its page (nothing submitted) and loaded into Surge - Englewood, live and demo, in place of the EXAMPLE (`surgeQuestionList()` in surge-templates.php; `php hire.php surgetemplates --loc surge-englewood [--demo]`). 25 items: 20 questions and 4 section headings (with their notes), her required flags kept. The scale question is a 1-5 choice ("1 - Didn't feel it", "5 - Strong connection"). New question types: **Date** (`<input type=date>`) and **Section heading** (title + note, no answer, shown as a heading on the page, the profile and the held answers email). Choice answers may be up to 250 characters (her third choice is 170). Loaded only where the questions are empty or only the EXAMPLE, so an admin's later edits are never overwritten. The CSV fallback skips headings.
- **The link rides in the Final Round confirmation.** `{questionnaire_link}` is in the booked:<Final Round> email and text (her sentence "Please take a few minutes to fill out this questionnaire before your interview. Brandon will be looking it over before your meeting!" then the link). `queueMsg()` makes the private link (`qLinkForMessage`: hashed token, 7 days, one live link per person) at the moment the message is written, i.e. at booking time, and for a resend of the confirmation. Her text for the Final Round is the Round 1 text with the questionnaire line (not from her email; say so if she wants it changed).
- **No double send.** `qAutoOnBook` does nothing when the booked template of that round already carries `{questionnaire_link}` (`qBookedCarriesLink`). So for Englewood the confirmation is the only message; the autoRound setting stays on Final Round (it names the round the answers belong to and the CSV import). A location whose confirmation has no link still gets the separate "Round 3 questionnaire" message, once. The "Send questionnaire" button on a profile is unchanged (manual send, held).
- **Corrections applied** (templates and settings): the number is 720-719-5495 (Englewood's location phone is set to it, so `{phone}` is hers; the welcome email's HR line (303) 917-1140 and "(720)719-5495" are now 720-719-5495; "72—719-5495" fixed); Lance's address is lance@surgeftw.com (his personal Gmail removed from the welcome email); the no-show email says "an interview", not "a preliminary interview" (it has no "through"; Cai's note about "through" seems to mean the "applied for through {job_board}" emails, which keep it); Paige is named in the Final Round email (Englewood is the Denver office; she is not a desk user, so it is plain text). Typos: see HOW-TO. The two other "preliminary" (reactivation, round 1 confirmation) were not part of her request and stay.
- Tests: 501 (`hiring-test.mjs --page`). Live DB backup before: hiring-data/backup-before-cai2/ (live and demo).

## Cai's round 4: Process newest first and a search; Call Hub status tiles; People merged (9 Dec 2026, build 2026-12-09.4)

Her texts of 9 Dec. No schema change; nothing sends; templates untouched. Also in Demo (two new seed fates, `lm3` and `offhold`, so every tile has people).

- **Process.** `next` takes `order` (default newest first; `old` = oldest first, kept per browser), `q` (search) and `id` (a tapped match). With `q` it returns `matches` (new ones, up to 50), `matchN`, and `others` (anyone else on the desk who matches, up to 20; tap opens the profile). The search (`searchWhere`, shared with the list) covers name, email, phone by digits, job, source, ad / detail, city, ZIP. The "Today" tiles (`hubstats`, "just mine") moved here from the Call Hub; tapping lists the people under them.
- **Call Hub tiles** (`calltiles`, `callStates` in lib.php; list filter `status=c:<tile>`), for people on the call list (Processed, Contacting, No-show, Reactivation) plus On hold. New applicants not yet processed are under Process, not here.
  - On hold = status On hold.
  - Came off hold = back on the call list from On hold (Take off hold, its hold date, or reactivated from On hold, i.e. the call-list sequence's 90-day comeback) and not called since.
  - No answer / LM1 / LM2 / LM3 = their last call (since any reactivation) was that button (No answer, Left message 1/2/3).
  - New / Open = everyone else on the call list: not called yet since they came on (or were reactivated from Removed), or the last call was something else (Call back, Send booking link, a booking that ended in a no-show).
- **People merged.** The People tab is gone; the Call Hub's list keeps every People filter (status, search, source, job, owner, rating, sort) and Everyone / Follow-up due buttons sit under the tiles. Anyone who had People (interviewers too) sees the Call Hub: tiles and list, without the next-to-call card when they cannot log calls. Old `#people` links land on the Call Hub (the page now keeps the tab in the address, `#process`, `#hub`, ...).
- Tests: 523 (`hiring-test.mjs --page`); screens script updated (`hiring-screens.mjs`).

## Cai's round 5: On hold from Process, Came off hold, Dashboard, Message scheduler, Final round (10 Dec 2026, build 2026-12-10.1)

- **On hold from Process** (`hold` from status New): also sets processed_at and vetted_by (whoever put them on hold, if empty); history "on hold" with from: Process. A hold date now means the start of that day (00:00, the office's time zone), not 8 am.
- **Came off hold without anyone opening them**: the sweep (lib.php) already moves a due hold to Contacting with "off hold" by "Hold date", which the Call Hub tile counts. It runs with the screens (list, hubnext, calltiles, dash, schedules...; at most every 5 minutes) and now from `php hire.php tick` (sweep + scheduler), which the cloud computer's user timer `hiring-tick` runs every 15 minutes against the real store and `--demo` (SiteGround has no crontab).
- **Dashboard** (`dash`, dash.php; every role that can view the location): range today / yesterday / week (Monday on) in the office's time zone. Sections: Leads (applied, processed, waiting in Process, contacts), Calls (calls rows by outcome; came off hold from history), one per active round in order (booked_at in range and not rescheduled; start in range: on the calendar, confirmed, showed, no-show), Brought on board (hired_at, left_at), Coming up (booked, tomorrow and the next 7 days, per round). Each tile carries its applicant ids (the list opens with them) and, when the location has more than one job, a count per job (Cai's tracks are job titles). The page refreshes it every hour and shows "updated".
- **Message scheduler** (dash.php; tables schedules, schedruns; admin actions schedules, schedsave, schedremove, schedpreview, schedrun, schedruns; owner-only schedemail). A schedule: template (with email words), time HH:MM, ISO days, email (required), sms (always false: texting is off), who = interviews on a day (round or every round; today / tomorrow / in 2 days; status booked), a status, or a Call Hub tile. schedTick (screens, at most every 2 minutes, and `tick`) runs each active schedule once a day after its time (last_day), in a transaction. Saving one whose time has passed today starts it the next day. A run lists every person (with the subject, or why not: no email, opted out), keeps the list in schedruns (last 60 per schedule), and only when the owner's per-location switch kv `sched.email.<location>` is on writes the emails through queueMsg (outbox, held, trig "scheduler: <name>"). Off (the start): a dry run, nothing written. Remove = active -1 (log kept).
- **Final round and Orientation** (schema v5): ROUND_DEFAULTS 1st interview, 2nd interview, Final round, Orientation, First day; a new location's questionnaire autoRound is its Final round. roundsV5 renames any round with "Training" (Training -> Orientation; "Orientation and Training" -> Orientation) and inserts "Final round" before Orientation where a location has a 2nd round and no final/3rd one (kv rounds.v5.<location> keeps what changed). Interviews keep round_id, so bookings and history are untouched. tplNamesFromRounds renames booked:/reminder: templates to their round's name (also on every Rounds save).
- **Questionnaire with the Final round**: unchanged rule (09.3): the Final round's confirmation carries {questionnaire_link} at Englewood; elsewhere qAutoOnBook sends the Round 3 questionnaire message when booked into autoRound. Held, as every message.
- **Demo**: five rounds per demo location (Final round run by Rafael Osei / Corinne Abernathy), three schedules on the demo Englewood (tomorrow's 1st interviews 6 pm; Came off hold 9:30 am; tomorrow's Final round 5 pm) with yesterday's and today's dry runs.

## Cai's round 6: On hold with a time and a hold note; the Call Hub opens the first person (11 Dec 2026, build 2026-12-11.1)

- **A time on the hold day** (`hold`: until YYYY-MM-DD, time HH:MM optional). With a time, hold_until is that minute on that day in the office's time zone and must still be ahead (today is fine). With no time nothing changes from round 5: the start of the day, and the day must be after today. A time needs a day. History "on hold" keeps until, time, note, from. The sweep (screens, at most every 5 minutes) and the VM's `hiring-tick` timer (now every 5 minutes, was 15) bring them off hold, so a timed hold lands within about 5 minutes of its time.
- **Hold note** (schema v7: applicants.hold_note, hold_note_at, hold_note_by): up to 1,000 characters, line breaks kept, written with the hold (Process, the Call Hub card, their page; callers and admins only, as before). A new hold replaces it (a hold without a note clears it); the call-list sequence's own end-of-steps hold clears it. Migration fills it from each person's latest "on hold" history entry; the demo does the same for its made-up holds.
- **Shown when they come off hold**: detail() carries hold_note, hold_note_at, hold_note_by and offHold (back on the call list from On hold and not called since: the Came off hold tile's own rule, for one person). The Call Hub card and their page show a "Came off hold" box with the note, who wrote it and when, and **View notes** (a panel with the hold note, Notes, quick note, call notes and full history, and Open their page). While still On hold the same box shows "On hold until ..." with the note. The list rows of the Came off hold tile show the note's first 80 characters. Once called they leave Came off hold; the note stays in history.
- **Call Hub middle = the first person of the tapped tile**: tapping a tile (New / Open ... Came off hold) or Follow-up due / Everyone loads the list on the right and opens its first person in the middle; tapping a name opens that one there (people who can't call still get the drawer). The middle card is the Process form's layout: name, status, the hold-note box, tap-to-call number, call note and outcome buttons, call back, the contact fields, Notes, stars and quick note, Save changes / Next / Open their page, the hold box (day, optional time, hold note), history. After an outcome, booking link, booking or hold the list reloads (filters kept) and the next person after the one done opens; "Next" moves on without logging. An empty tile: "Nobody here." With no tile tapped the middle is "Next to call" as before. Edited fields are saved before an outcome is logged.
- **iPad (1001-1279 px wide)**: two columns, tiles and the list on the left, the card on the right; the list's rating column is hidden there. Under 1000 px one column as before.

## Cai's round 7: Process merged into the Call Hub; their page opens in the middle (14 Dec 2026, build 2026-12-14.1)

Cai (14 Dec, forwarded by Matthew: "yes do all three"): "So in the call hub, on the right side when clicking a candidate, instead of it opening up separately, can we make it open up in the middle?" and "I don't think we need a separate process and call hub tab I think they're serving the same function?"

- **No Process tab.** Its job is the Call Hub's **New to process** tile (above the call-list tiles; `calltiles` returns `newN`, the count of status New). Tapping it opens the next new applicant in the middle with the same form: the search (with "Also on the desk" matches, which open their page in the middle), Newest / Oldest first, the Today tiles with "just mine" (folded under Today; a tile lists its people in the right list, Clear goes back to the new ones), fields, notes, resume read, stars and quick note, Save (Enter) to the call list, Book now, Skip for now (and show them again), Open their page, Remove with a reason, On hold with its day / time / note (ids phold_until, phold_time, phold_note, pholdgo as before). After a save, remove or hold the next new one opens. The right list shows status New; a tap on a new person there opens them in the form, anyone else on the call card. The resume sits under the form (the middle is narrower than the old two-column page). No API change for processing (`next`, `process`, `hold` as before).
- **#process** (old bookmarks and links) lands on the Call Hub with New to process open; the address reads #process while it is open and #hub otherwise. Opening the desk with no address does the same (Process used to be the first screen). People who can't call (interviewers, viewers) never had Process: they land on the Dashboard and see the Call Hub as before (tiles and list, no middle).
- **Their full page in the middle.** On the Call Hub, for people who call, "Open their page" (call card and New to process), "Also on the desk" results, and alerts or View notes' "Open their page" opened while on the Call Hub, put the full applicant page in the middle column instead of the slide-in drawer, with "Back to the call card" (or "Back to New to process") which reopens the same person's card (in Next to call: the next one due). Actions on the page reload it there and refresh the tiles and list. Everywhere else (Dashboard, Calendar, Brought on board, Reports) and for people who can't call it is the drawer as before. On a phone (one column) the middle scrolls into view when a name in the list opens there.
- **Dashboard:** "Waiting in Process" reads "Waiting to process"; Processed's tip says "from New to process on the Call Hub".
- **Demo:** the same front end, so all of it works in Demo; the demo seed already has 15 new applicants (fates new and newold) for the New to process tile. No schema change, no reseed.

## Cai, 17 Dec: Blank / Demo / ADA export versions, the confirmation email picker, her two new templates (build 2026-12-17.1, schema v8)

Matthew (17 Dec, his notes of Cai's call, and her 16 Dec emails): "we should have the blank version, the demo version, and then the export version. So she can compare it with her current system ... Make sure that none of it has sending functionality that would cause an email or something go out." Cai: "a drop down to give which email template to give them like one over phone and one in person ... instead of having to go into the admin and switch a bunch of stuff over." And on her ADA export: "the tags ... should tell you like where in the loop they are ... day 1 day 2 day 3 ... so that we know where to place people so they aren't all in the open".

### Versions (the version picker)

- Four stores, each its own folder with its own hire.sqlite, files and logs, picked per session on the server (lib.php `storeName()`, `storeDir()`): **Real desk** (hiring-data/, untouched), **Demo** (hiring-data/demo/, as before), **Blank** (hiring-data/blank/), **ADA export** (hiring-data/ada/). The session's marker stays demo/sessions/<sha256 of the cookie>.json with a `store` field (no field = Demo, so earlier Demo sessions carry on).
- **Who:** everyone signed in has the Demo switch as before. **Blank and ADA export: the owner and Cai only** (`SANDBOX_FULL` = careers@surgeftw.com), checked on the server when picking (403 otherwise) and again on every request (a marker for anyone else is deleted). The top bar shows a **Version** picker (Real desk / Demo / Blank / ADA export) only to them. Reset (the band, or Admin's last tab) for the owner and admins of that version.
- **The real hire.sqlite is never opened by the other versions** (tested byte for byte, as Demo). Blank and ADA export start from **hiring-data/store-setup.json** (0600): the real desk's locations, settings, rounds (same ids), templates and schedules, no applicants or people. It is written only by a real-store request: picking Blank or ADA export from the real desk, or `php hire.php setupsnap`. With no snapshot, a new "Surge – Englewood" with Cai's templates.
- **Blank** = that setup, no applicants: what a new office would start with. **ADA export** = that setup plus the import below. Reset: Blank empties and sets up again; ADA export empties and imports again (the newest hiring-data/imports/ada-export-*.csv). Command line: `php hire.php storereset --store blank|ada`, `check|tick|sweep --store blank|ada` (counts only).
- Links and feeds made there carry `blank-` / `ada-` in the token and open only there; files are named BLANK- / ADA-EXPORT-; each has its own band and colour (green / indigo).
- **Ticks:** the VM's hiring-tick timer is NOT run for Blank or ADA export. Their sweep (hold dates) runs with the screens as everywhere; their scheduler is a dry run regardless, so a timer adds nothing.

### Nothing sends from Blank or ADA export (enforced in code, keyed on the store)

- `mayReallySend()` is false for every store but the real one (and false there too in phase 1). `queueMsg()` marks every Blank / ADA export outbox row "held: <version> version, never sends" whatever the trigger; `schedEmailOn()` is false there whatever kv sched.email says (every run a dry run, nothing written); the AI resume read (the only outside call) never runs there (`aiOn()` and `aiRead()`); email.send stays forced false everywhere. There is still no sender anywhere in the code. The import itself writes no messages at all. Tested with every send setting switched on (email.send, missed call, reactivation, sequence, scheduler email, AI with a key).

### The ADA export import (stores.php `adaImport()`)

- Columns: Contact Id, First Name, Last Name, Phone, Email, Business Name (empty), Created, Last Activity, Tags. Name = First + Last; phone normalised (+1…; unusable numbers left empty, counted); email lowercased; Created = applied; Last Activity kept (on the call rows and the profile). Location = the first (Surge – Englewood); job empty (Cai's tracks are not in the export).
- **Duplicates inside the file** (same phone, or same email in any case) become one person: tags joined, the earliest Created kept, every Contact Id kept.
- **Every original tag stays on the person** (new column applicants.tags): shown as chips on their page, and the search finds them by any tag.
- **Placed by the most advanced tag** (the first rule that matches wins):

| Order | ADA tag(s) | Placed on the desk as |
|---|---|---|
| 1 | rejected | Removed: Not a fit |
| 2 | declined | Removed: Not interested |
| 3 | no availability | Removed: No availability |
| 4 | duplicate | Removed: Duplicate |
| 5 | on hold | On hold, no date (hold note "On hold in ADA") |
| 6 | reschedule requested, management reschedule, weather reschedules, rescheduled, cancelled | Call list, New / Open (a call row "needs a new interview time") |
| 7 | no show x 2 | No-show (noted: twice) |
| 8 | no show | No-show |
| 9 | confirmed, todays appointments | Booked, **date unknown** (confirmed in ADA): status Booked, 1st round, no interview row; their page says so and Book gives it a time |
| 10 | unconfirmed | Booked, date unknown (unconfirmed) |
| 11 | responded | Call list, New / Open (a "Call back" call row: replied in ADA) |
| 12 | ada reactivation, open reactivations | Reactivation (the Call Hub's new **Reactivation** tile) |
| 13 | charity- no response, no response | Removed: No response (Reactivate brings them back) |
| 14 | day 4 | Call list, LM3 (the desk's last day step; tries 3) |
| 15 | day 2 | Call list, LM2 |
| 16 | day 1 | Call list, LM1 |
| — | none of these | New to process |

  Source tags go to Source (the tag itself in Source detail): fb-eventstaff, fb-clientrep, fb ad, meta = Facebook ads; estream = eStream; upload = Import; otherwise "ADA import". Tags with no meaning found (cai, 110, ada, database, out of office: an auto-reply, not a state) stay as tags only. Call rows the import writes are by "ADA import" at the Last Activity time.
- **Not in the export:** no hired, brought on board, fired, left or moved tags, so nobody is placed as Brought on board or Left; ask Cai for a fuller export (ADA's pipeline stage, or those tags) if she wants them placed. Interview dates are not in it either (hence "date unknown").
- The live counts are kept in the ADA store (kv ada.import) and shown in Admin, ADA export. Names, phones and emails are never printed by the import or the command line.

### Call Hub: the Reactivation tile

- New tile **Reactivation** between LM3 and On hold, in every version: status Reactivation and not called since being reactivated (by hand, the rule, the sequence's end, or an ADA reactivation tag). Before, they showed under New / Open. Came off hold (reactivated from On hold) is unchanged.

### The booking panel's Confirmation email (interview format)

- Next to Round, **Confirmation email** lists that round's in-person confirmation (the default, `booked:<round>`) and any **virtual** (`booked:<round>:virtual`) or **phone** (`booked:<round>:phone`) version. The pick goes on the interview (new column interviews.format: '' in person, virtual, phone), shows as a chip on their page and the calendar, and the history says it. The confirmation written (held) is the picked one; reminders use `reminder:<round>:<format>` if there is one, else the round's reminder; a move keeps the format and writes that format's confirmation with the new time (in person: Rescheduled, as before); one-tap Resend writes each interview's own format; the invite's LOCATION reads "Virtual interview" / "Phone interview". A format the round has no template for is refused.
- **Admin, Templates:** on a round's confirmation (or reminder), **+ Virtual version** / **+ Phone version** start a copy (text off) to edit and save; a version can be **taken out** (not while someone is booked with it; kept in kv templates.deleted.*). The list marks versions and any template with a blank to fill ("NEEDED:").
- **Admin, Location: "Interviews for a while"**: Virtual (or Phone) until a date. While it lasts the panel starts on that format for rounds that have it; after the date, in person again. The self-booking page uses it too (a self-move keeps its format).

### Cai's two templates of 16 Dec (`php hire.php cai8 --loc surge-englewood`, only where missing; backup kv templates.before-cai8.*)

- **"We saved you a seat, {first_name}! Interview Confirmation for Surge Inc"**: the virtual version of the first round's confirmation (live: Booked: Preliminary (virtual)). Her words; her "{date} {time}" written {when} as in the in-person one; Zoom ID 226 444 4576, passcode FullSend. **The Zoom link is a marked blank** ("[ZOOM LINK NEEDED: paste the plain zoom.us meeting link here]"): her email had only a click-tracking redirect. Cai or Matthew pastes the plain link in Admin, Templates. No text (she wrote none; the in-person text names the office): text off.
- **"We heard you're worth meeting, {first_name}!"**: **Referral outreach (email)**, a named template sent by hand (free:referral-outreach), beside the existing "Referral / PR Day 1" text. It ends "Best Regards," with no name, as she wrote it.
- Both on the real Englewood, in Blank (from the setup) and in Demo (seed). Demo also has every third upcoming 1st interview at its Englewood as Virtual, and made-up tags on some made-up applicants.

Schema v8: applicants.tags, interviews.format (added by the migration; nothing else changes). Tests: hiring-test 703/703 (versions access, the byte-for-byte check, every send setting on with nothing sendable, import mapping, precedence and dedupe on invented rows, the picker).

## Cai round 10 (28 Dec): the Preliminary booking window, one-off hours, the Conversation thread (build 2026-12-28.1, schema v9)

Cai (28 Dec, answering Matthew's questions about the Preliminary self-booking calendar): booking window "This is fine but with the option to change if needed"; daily cap "Not necessary to have a cap"; buffers "No buffers"; one-off hours or closed days "I'd like the option for both"; "This would just be for prelims since they are the only interviews to self schedule"; and "I'd like to be able to see what communication has been sent/received in the history, ie what emails/texts. In ada you can see it in conversations as a thread".

- **Booking window** (location setting `selfBook`, defaults `noticeHours` 3, `openDays` 3: her ADA numbers). The **first active round's** self-booking link (the Preliminary; `selfSlots()` in lib.php) offers only times at least noticeHours from now, on the next openDays **open days**: a day counts when it has a time after the notice with a seat left, so closed days, days without slots and fully booked days are skipped (decided here: the applicant always has that many days to pick from). openDays 0 = no day limit (the next three weeks, as before); noticeHours 0 = anything still ahead. Kept within 0-168 hours and 0-30 days. The page refuses a real, free time outside the window even when posted by hand ("That time can no longer be booked from this link..."); a full one still gets "just filled up". **Other rounds' links**: the next three weeks, as before. **Staff booking** (the booking panel, the calendar) is not limited. Admin, Rounds, at the top: "Self-booking window", Save the window (locsave `selfBook`, admins).
- **No daily cap, no buffers**: nothing built, as she said.
- **Closed days**: already there (Admin, Rounds, Closed days, one date per line; the whole day has no times for staff or the link).
- **One-off hours** (round cfg `oneoff`: `{"YYYY-MM-DD": [{start, len, cap}, ...]}`): on that date the round's weekly slots are replaced by these times, in `slotsFor()`, so the booking panel, the calendar and the self-booking page all use them. A closed day stays closed (closed wins; the list marks it). Admin, Rounds, under each round's Closed days: the list of dates from today on (past dates drop off the list, and out of the data on the next save), Remove per date, and a form (date, times "13:00, 14:00", length, seats; defaults from the round's first weekly slot) that saves at once (`oneoffsave` / `oneoffdel`, admins; audit.log). The answer counts people already booked that day at a time not in the new hours: they keep their interview. Save rounds keeps the one-off hours as they are. A new round gets its one-off hours after its first save.
- **Prelims only**: the window is the first round's link only (above); one-off hours are per round, like closed days.
- **Conversation** (`detail().conversation`, `convoFor()` in hire.php; on their page in the drawer and in the Call Hub's middle): every email and text to and from the person in one thread, oldest at the top and newest at the bottom (the box opens scrolled to the bottom; past 30, "Show N earlier"), ours on the right, theirs on the left. Each: Email / Text, its state, when (the due time), the template's name (or the automation: "sequence: ...", "scheduler: ...") and who, the address, the subject, the words (Show all past 220 characters), an attachment (invite.ics). Sources: the **outbox** (states: Held "would send" = sending off; Scheduled = held and due later, e.g. reminders; Cancelled = a reminder after a move; Sent and Failed are mapped for when sending is on, and nothing has them today), the **message scheduler's dry runs** that listed them (state "Dry run (not written)", with the subject; runs with the scheduler's email on wrote outbox rows, shown as those), **job-board emails** taken in about them (mailin with their id: the .eml's from, subject and text; received), and the new **inbox** table (schema v9: app_id, loc_id, at, channel email|text, from_addr, subject, body, src) for their own replies. Nothing writes the inbox in the real desk: no mailbox is connected and texting is phase 2, so the real thread shows only what really exists (tested). The "Would send" list and History stay as they were.
- **Demo**: a one-off date 5 days ahead on each demo location's first round (13:00, 14:00, 15:00, 45 min, 4 seats; the seed books into it like any slot), the window at its defaults, and made-up replies in the inbox on the demo Englewood (an email "Re:" reply to a booking confirmation, a text asking for an afternoon, a text after a left message; src "Their reply (demo: made up)", with a "reply received" history line). **Blank / ADA export**: the setting comes from the location defaults, one-off hours from the rounds of the setup snapshot; everything works there, no sending as before.
- Sending is unchanged: off everywhere, nothing reaches an applicant. Schema v9 adds only the inbox table (and an index on outbox.app_id). Tests: hiring-test 751/751.

## QR check-in (1 Jan 2027, build 2027-01-01.1, schema v10)

Cai (Head of Talent Acquisition, admin on Surge – Englewood): "Can we have a qr code linked to the calendar for candidates to check in with like we do for ada?" A first version, before her samples of ADA's page; her samples may change the wording or the fields.

- **The page**: `hire-d219d7/checkin/?l=<location slug>&k=<key>` (app/checkin/index.php), linked only from the location's poster. Phone-first, big type, the neutral style of the booking and questionnaire pages. One field, "Phone number or email"; **Check in**.
- **The key** (checkin-lib.php): 24 hex, `HMAC-SHA256(secret, "checkin|<location id>|<nonce>")`. The secret is a file in the store's own folder (`checkin.secret`, 0600, never in the database); kv `checkin.<location id>` keeps the nonce and the key's sha256, which is all the page checks (hash_equals). The admin screen makes the key again from the two, so the poster can be printed again; **Reset** (`checkinreset`, admins) picks a new nonce and every old poster stops working. Made the first time an admin opens Admin, Location (`checkin`, admins/owner). A key made in Demo, Blank or ADA export has that store's prefix (`demo-` ...) and opens only that store; not copied by setupsnap.
- **The match** (`ciCheckIn`): what was typed is read as a phone (normPhone) or an email (has "@", normEmail, any case); the applicants **at that location** with it; their interviews there with status booked (or showed, for the "already" answer) whose start is **from 1 hour ago to 2 hours ahead** (the window: from 2 hours before the start to 1 hour after; CHECKIN_BEFORE / CHECKIN_AFTER) and on **today's date in the location's time zone**. Several: booked first, then the nearest start. Chosen because candidates come early and the window must not reach the next day's or another round's slot; a later no-show window is the staff's call.
- **On a match**: `interviews.arrived_at` (now) and `arrived_via` = 'qr' (only if empty: idempotent, a second scan says "You're already checked in for your <time> interview."), a history line "checked in" by "Applicant (check-in)", and an alert (kind checkin, alerts.iv_id) to the people named as its interviewer (done by, else the round's "who runs it"), else the location's admins, else the owner: "Jordan D. checked in for 10:00 am 1st interview." The page answers "You're checked in for your <time> interview. Have a seat, we'll be right with you." and nothing else: no name, no round, no other detail.
- **No match**: "We couldn't find an interview for you today. Please let the front desk know." and a walk-in alert (kind walkin, app_id 0, alerts.ref = the phone or email typed) to the location's admins and interviewers (else the owner), at most once per value per half hour and 20 per location per hour. Something that is neither a phone nor an email: "Please type the phone number (or email) you applied with." and no alert.
- **Limits** (tries table, `checkin*` keys, never counted toward the sign-in pause): per address 60 page loads and 15 check-ins in 10 minutes, 20 bad keys an hour; per location 60 check-ins in 10 minutes; a POST whose Origin is another site is refused. A bad, reset or missing key is a plain 404 with no form.
- **Staff side**: the Arrived badge (calendar rows, the interviews on their page, the Call Hub card with Mark showed); the Call Hub's left "Checked in today" box (`arrivals`, today's arrivals in the location's day, Mark showed for the ones still booked); the Alerts bell: Mark showed on a check-in alert while the interview is booked, Find on a walk-in (the Call Hub list searched for what was typed). Staff still mark showed / no-show; `markIv` now allows Showed before the time once the interview has arrived_at. Dashboard: **Checked in** per round (arrived_at in the range).
- **Admin, Location, Check-in QR** (admins/owner): the code (qrcode.js, Kazuhiko Arase's MIT qrcode-generator 2.0.4, a copy served beside the page; no CDN), drawn as SVG; **Print poster…** (a Letter page in a new window: "Here for an interview?", "Scan to check in", the code at about 5.2 in, the link under it, the location's name; Print / Save as PDF), **Download PNG** (1200 px with the quiet zone), **Copy link**, **Reset link…**.
- **Nothing sends**: no email, no text, no call; alerts stay in the desk. Every store works with its own data. Demo seed: the demo Englewood's link, two made-up candidates checked in for today's interviews (moved to about now when none is in the window), their interviewer alerts, and a walk-in alert with a made-up 555 number.
- Schema v10: interviews.arrived_at, interviews.arrived_via, alerts.iv_id, alerts.ref (added by the migration; nothing else changes). Tests: hiring-test 800/800 (the match, no match, both window edges each side, wrong key / other location's key / none, rate limits per address, per location and bad keys, the other location, idempotent, no data leak, Origin, reset, demo / blank / real isolation, the migration to v10).

## Surge – Colorado Springs, the second office (1 Jan 2027, deploy label hire-springs-20270101)

Matthew (via Cai, 1 Jan): Colorado Springs is a second Surge office and needs its own hiring location. Address: Front Range Coworking, First Floor, 7222 Commerce Center Dr, Colorado Springs, CO 80919.

- **`php hire.php loccopy`** (new; `locCopy()` in lib.php): a new location made through `locCreate()` (slug, default rounds and templates), then given an existing location's current setup: its rounds (names, order, on/off; **no weekly slot times, one-off hours or closed days**), its templates as they stand (round keys mapped to the new rounds; `--replace "old=>new"` applied to subject, body and text; `--watch` lists words of the old office still left), its settings (jobs, sources, removal reasons, follow-up rules, reminders, quick notes, roles, the call-list sequence, the self-booking window, the questionnaire with its round mapped) but **never** its address, ZIP, directions, intake / calendar address, CSV mapping or "interviews for a while"; the apply page stays closed. No applicants, people or schedules; `--team email=roles` gives roles to people already on the desk. Its own check-in link is made. `--dry` says what it would do. Tests 809/809.
- **Live, real store** (backup first: hiring-data/backup-before-springs/ hire-r.sqlite + store-setup.json): `loccopy --from surge-englewood --name "Surge – Colorado Springs"` with the address above, ZIP 80919, phone 720-719-5495 (as Englewood), America/Denver; slug `surge-colorado-springs` (id 2). Rounds Preliminary, 2nd interview, Final Round, Orientation, New Start - Day 1 (no times yet). All 32 of Englewood's templates, the three that named Englewood changed: Referral outreach and Reactivation ("We are in Englewood - on W. Hampden, right off Santa Fe." -> "We are in Colorado Springs - at Front Range Coworking, 7222 Commerce Center Dr (first floor).") and First outreach ("our Englewood location" -> "our Colorado Springs location"); no template mentions Englewood now. Questionnaire (25 questions) sent with its Final Round; the call-list sequence on, as Englewood's; booking window 3 hours / 3 open days; reminders 17:00 the day before and 2 hours before. Team: Cai Silva (admin, caller, interviewer); the owner sees it as on every location; nobody else. Its apply page closed and linked nowhere; nothing sends. Check-in link made (Admin, Location, Check-in QR with Surge – Colorado Springs picked). `php hire.php setupsnap` re-run, so a Blank / ADA export reset will include it (until then they have Englewood only).
- **Left for Cai**: weekly interview times per round (Admin, Rounds; nothing can be booked until then), directions and parking ({directions} in the Preliminary and 2nd interview confirmations: empty), who runs each round, the office phone if the Springs has its own, whether the virtual Preliminary should use the same Zoom link, whether "fully in-office role" and the new location sentence read right, and to print the Springs check-in poster.
- Demo already had a made-up "Colorado Springs (demo)" location; nothing changed there.
