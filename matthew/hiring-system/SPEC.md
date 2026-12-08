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
