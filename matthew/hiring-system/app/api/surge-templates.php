<?php
/* Hiring desk: Cai Silva's email templates for Surge – Englewood (9 Dec 2026). Matthew: "she emailed me several templates that she uses.
 * please use review those and apply these into the hiring application thing we are building for cai". Source (with the tracking links
 * stripped): matthew/hiring-system/templates-source/cai-surge-templates-2026-12-09.txt. Required by hire.php; never opened on its own (404).
 *
 * Her wording is kept as she wrote it, EXCEPT the corrections she asked for in her 9 Dec 11:03 am email (build 2026-12-09.3, all listed in SPEC "Cai's corrections"):
 * the office phone 720-719-5495 everywhere a number appears, Lance's address lance@surgeftw.com instead of his personal one, "preliminary" out of the
 * no-show email, and the typos and grammar slips fixed. Before that only these changed:
 * the blanks become merge fields ({first_name}; {job_board} for "applied for through ."; {when} for her test date "Wednesday, December 9,
 * 2026 9:59 AM"), the office address becomes {office_address} and the parking lines {directions} (the location's settings), the lines
 * her mail program wrapped are joined again, and the images ("Banner", "Surge Logo") and link targets in brackets are left out (the desk
 * writes plain text). "Out of office" is an auto-reply, not a template, so it is not here.
 *
 * Which trigger each goes on (rounds found by name, else by their place in the order):
 *   welcome / orientation        booked:<round 4: Orientation (was "Orientation and Training"; renamed 10 Dec)>   (her "Time for Orientation! WHEN …")
 *   still open (on hold)          reactivation
 *   round two (top trainer)       booked:<round 2: 2nd interview>
 *   didn't go unnoticed           outreach (First outreach: the resume queue's Send email / Send text)
 *   we'll take that as a maybe    lm2 (Left message 2: "after multiple follow-ups")
 *   one more convo (loc. manager) booked:<round 3: Final Round>
 *   we saved you a seat           booked:<round 1: Preliminary>
 *   should we try that again?     noshow
 *   previous application          free:previous-application (sent by hand)
 *   following up                  free:follow-up (sent by hand)
 * Email only: the text (phase 2) of each trigger stays as it was. Applied by `php hire.php surgetemplates --loc <slug> [--demo]`; the
 * templates it replaces are kept in kv "templates.before-surge.<time>". Nothing is sent: email sending is off, everything waits in the outbox. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

/* her office, from her emails (Surge's own published office): used only where the location's own fields are still empty */
const SURGE_ADDRESS = 'The Chase Tower, 333 W. Hampden Ave. Ste 300, Englewood, CO 80110';
const SURGE_ZIP = '80110';
const SURGE_PHONE = '720-719-5495';   /* Cai, 9 Dec 11:03 am: the number on every template */
const SURGE_DIRECTIONS = "Park in either lot (the one across the street is free and typically has more spots!)\nEntrance to the building is next to the Chase ATM, go down the hall (elevators are around the corner).\nWe're on the 3rd floor, first door on the left out of the elevator with the glass door.";

function surgeTemplateList(): array {
    $cai = "Cai Silva; Talent Acquisition Specialist\nSurge Inc\nDirect Line: +1 720-719-5495\nLinktr.ee";
    return [
        'welcome' => ['Welcome to the Team, {first_name}!', <<<T
Hello {first_name},

Congratulations!

We would like to OFFICIALLY welcome YOU to Surge's Charity Team! We are excited for you to join us. Surge believes you will make an excellent fit and valuable addition to our team!

At Surge, we believe that together we can achieve more. Our collaborative approach is the foundation of our success. We are a tight-knit group of professionals who complement each other's strengths and work together to deliver expected results. We are excited to get you onboarded for your first day! If you have any questions, contact us at info@surgeftw.com or 720-719-5495.

Here is your pre-first-day checklist:
1. Foxit E-Sign will send you a packet that includes your Employment Agreement, W-2 or 1099, and direct deposit form. Please complete these ASAP so we can complete your onboarding. Your pay details can be found on the Compensation Agreement page. These documents need to be completed before your first day!
2. Please come prepared with a smartphone, a notebook, and a pen or pencil. If you do not have any of these, please let us know.
3. A leader will be in touch with you before your start date to answer any questions that pop up before your first day.

Time for Orientation!
- WHEN: {when}
- WHERE: {office_address}
- WHAT: We'll cover an in-depth background of Surge, company culture, standards & expectations, documentation & pay, and getting set up with our systems.

Questions, Comments, Concerns?!
Taking on a new role and stepping into a new journey can feel a little overwhelming. Don't hesitate to reach out to our HR team or Leadership members.
Cai Silva - HR Manager 720-719-5495 info@surgeftw.com
Lance Jozefkowicz - Operations Manager (720) 390-2703 lance@surgeftw.com

We are excited to see you. Let's grow together!

The Executive Team
Surge Inc
Linktree Bio
Surge HOURS: 7AM - 6PM MST
T],
        'reactivation' => ['Knock Knock . . . Still open to new opportunities?', <<<T
Dear {first_name},

I hope you've been well! I wanted to follow up on your application, which we previously placed on hold. Thanks to our continued growth, we are currently filling a couple of positions and wanted to check in to see if you were still exploring opportunities. If the role is still a good fit, we'd love to revisit next steps with you!

Below, I've included some logistics to make sure everything still aligns. If you are still actively looking, just confirm that the following details still work for you:

Location: We are in Englewood - on W. Hampden, right off Santa Fe. This is a fully in-office role, would that be a comfortable commute for you?
Availability: Are you available to start within the next 30 days? If so, what would your ideal start date be?
Interview Availability: If everything aligns, would you be able to come into the office for an in-person interview?
Schedule: This is a full-time position with hours falling between 7 a.m. and 6 p.m., depending on the client schedule. Does that time frame align with your availability?

If everything aligns, please reply here directly or call us at 720-719-5495 to schedule a preliminary interview. We're actively interviewing and would love to connect.

Why Work With Surge:
Surge is a fast-growing advertising company that helps businesses connect with their target audience through cutting-edge solutions to drive engagement, brand awareness, and revenue growth. We offer a dynamic and collaborative work environment that fosters personal and professional growth. Our team is dedicated to innovation, and we provide competitive compensation and benefits to ensure our employees' well-being. Join us and be a part of a company that values its people and is committed to driving success.

I'm looking forward to hearing from you!

Best Regards,
$cai
T],
        'round2' => ["Round Two {first_name}, Let's Do This!", <<<T
Hi {first_name},

We had a great time speaking with you, and we're excited to move you forward in the interview process! Next is a one-on-one interview with one of our top trainers, which is scheduled for {when}.

Office Address:
{office_address}

Parking Instructions:
{directions}

To help us both get the most out of our conversation:
* Dress to impress: Our dress code is Business Professional!
* Come prepared: Have a few questions ready to ask us – it shows your interest. Plus, this is your opportunity to gain as much information as possible about our careers and culture!

The Executive Team
Surge Inc
720-719-5495
T],
        'outreach' => ["Your application didn't go unnoticed, {first_name}!", <<<T
Hi {first_name},

This is Cai with Surge—thanks so much for your interest in the role you applied for through {job_board}. Your background stood out, and we'd love to connect further!

We're currently reviewing your application and would like to invite you for an in-person interview at our office, {office_address}. This will give us a chance to learn more about your experience and share more about the role, team, and growth opportunities.

To help us move forward quickly, we'd like to confirm a few logistics:
* Would commuting to our Englewood location be comfortable for you, and do you have reliable transportation to get there consistently?
* Are you available to start within the next 2–3 weeks? If so, what would be your ideal start date?
* Would you be available to come in for an in-person interview?

If everything sounds good, feel free to reply here or give us a call at 720-719-5495 to schedule your interview.

Looking forward to connecting!

Best regards,
$cai
T],
        'maybe' => ["We'll take that as a maybe - Regarding Your Resume", <<<T
Hey {first_name},

Our hiring team has tried reaching out to you at the number listed on your resume, but we haven't heard back after multiple follow-ups. We are wrapping up interviews this week and will need to remove your resume from consideration if we don't hear back from you. If you are still actively looking, you can reach out to us directly to move forward with an in-person interview.

Looking forward to hopefully chatting soon!

Best Regards,
$cai
T],
        'manager' => ['One more convo, {first_name} | Meeting with Our Location Manager', <<<T
Hi {first_name},

We are excited to move you forward in the interview process! Next is a one-on-one interview with our location manager, Paige.

Paige has been in the industry for three years. Outside of work, she loves staying active and embracing new adventures. Whether she's wakeboarding, playing pickleball or basketball, mountain biking, or camping, she's always looking for ways to stay moving and enjoy the outdoors.

Her biggest motivation is living up to her full potential and setting an example for those around her of what's possible when you commit to growth and push beyond your limits. She strives to build a life that speaks for itself and inspires others to do the same.

Here's what you need to know:
Time and Date: {when}
Office Address:
{office_address}

Come prepared! If you have any questions left, please have those ready. This is your opportunity to gain as much information about our careers and culture as possible!

Please take a few minutes to fill out this questionnaire before your interview. Brandon will be looking it over before your meeting!
{questionnaire_link}

The Executive Team
Surge Inc
720-719-5495
T],
        'seat' => ['We saved you a seat, {first_name}! Interview Confirmation for Surge', <<<T
Hi {first_name},

We're looking forward to meeting you for your preliminary IN-PERSON interview at Surge, and learning more about you and your goals!

Here's what you need to know:
You'll be interviewing with one of our hiring managers at {when}

Office Address:
{office_address}

Parking Instructions:
{directions}

Once in our lobby, please use the QR code on the coffee table to check in (it'll notify our team you're here) and have a seat. One of our hiring managers will be out to greet you shortly!

Quick Tips for a Great Interview:
Dress for Success: Business professional attire is the way to go.
Arrive Early: Plan to be 5-10 minutes early so we can start on time.
Be Prepared: Bring a notebook and pen—questions for us are a great way to show your interest!
Do Some Homework: Check out our social media links below or visit our Linktr.ee bio to get a feel for Surge.
Confirm: Please confirm you received the details by replying to this email.

We appreciate your interest in joining our team and can't wait to meet you!

If you need any help finding our office or need anything before your interview, don't hesitate to reach out.

The Executive Team
Surge Inc
720-719-5495
T],
        'noshow' => ['Should we try that again?', <<<T
Hey {first_name},

We noticed you were scheduled for an interview with our hiring team, but didn't show up.

We're always looking to improve our candidate experience and would appreciate any quick feedback you're willing to share. Was there something about the opportunity, timing, or process that didn't align with what you were expecting?

If you're still interested in learning more, we'd also be happy to help coordinate another time with the hiring team.

Thanks in advance for your time, and we appreciate any insight you're able to provide.

Sincerely,
Quality Assurance Team
Surge Inc
720-719-5495
Linktree Bio
T],
        'previous' => ['In regards to your previous application with Surge', <<<T
Hi {first_name},

This is Cai with Surge. We are reaching out in regards to your previous application for the role you applied for through {job_board}! With our growth, we are looking to fill positions again and wanted to extend another invitation to meet with us for an interview.

The interview will allow us to discuss your background, skills, and aspirations, and provide insights into our company culture and role responsibilities. This is an onsite position, and our office address is {office_address}.

Let me know if you would like to move forward with an in-person interview.

We look forward to hearing from you soon!

Thank you,
$cai
T],
        'followup' => ['Following up on your previous application with Surge', <<<T
Hey {first_name},

Just a quick check-in. We're still interested in meeting with you for our open position, and we'd love to get to know you a bit better.

Would you be up for sitting down for an in-person interview? It's a great chance for us to dive deeper into your skills and background.

Our office is located at {office_address}.

Feel free to reach out directly if you're interested in moving forward with an in-person interview.

Looking forward to hopefully chatting soon!

Best Regards,
$cai
T],
    ];
}

/* ---- Cai's questionnaire (9 Dec 2026, build 2026-12-09.3): her Google Form "Post - Interview Questionnaire", read from the form's public page
 * (docs.google.com/forms ... viewform; nothing was submitted). 25 items: 20 questions and 4 section headings with their notes, plus the scale
 * question made a 1-5 choice (labels "Didn't feel it" and "Strong connection" kept on 1 and 5), and the date question a date. Her required flags kept.
 * Line breaks inside a question became a space. Loaded only where the location has no questions yet or only the EXAMPLE placeholder. */
function surgeQuestionList(): array {
    return [
        ['type' => 'short', 'text' => 'First and Last Name', 'required' => true],
        ['type' => 'short', 'text' => 'Best Contact Number', 'required' => true],
        ['type' => 'date', 'text' => 'If offered a position, what would your earliest start date be?', 'required' => true],
        ['type' => 'long', 'text' => 'Any restrictions or conflicts we should be aware of?', 'required' => false],
        ['type' => 'short', 'text' => 'Who did your interview today?', 'required' => true],
        ['type' => 'heading', 'text' => '🧐 Reflections - Where\'s your head at?', 'note' => 'We’d love to hear your honest thoughts about today. There’s no right or wrong answer here — this just helps us understand what stood out to you and how you felt about the experience overall.'],
        ['type' => 'choice', 'text' => 'After today, how are you feeling about moving forward with us?', 'required' => true, 'options' => ['Fired up - I\'m very interested', 'Good — solid conversation', 'Neutral', 'Not great', 'Confusing or Unclear']],
        ['type' => 'long', 'text' => 'What stood out most (positively or negatively) about your experience with us so far?', 'required' => true],
        ['type' => 'long', 'text' => 'Did anything about the role or environment surprise you (in a good or bad way)?', 'required' => true],
        ['type' => 'choice', 'text' => 'How connected did you feel to the team and culture you met today?', 'required' => true, 'options' => ['1 - Didn\'t feel it', '2', '3', '4', '5 - Strong connection']],
        ['type' => 'long', 'text' => 'Any hesitations, questions, or “I’m not sure about…” thoughts we should talk through?', 'required' => true],
        ['type' => 'heading', 'text' => '🚀 Growth & Leadership', 'note' => 'We want to get a better sense of how you think about leadership, growth, and how you navigate challenges.'],
        ['type' => 'long', 'text' => 'Think of a recent setback or challenge you experienced in life. What happened, and how did you respond?', 'required' => true],
        ['type' => 'long', 'text' => 'When you\'re behind on a clearly defined goal, how far are you personally willing to stretch your habits, schedule, or comfort zone to make sure you achieve it? List some examples.', 'required' => true],
        ['type' => 'choice', 'text' => 'Based on your financial goals and comfort with risk, which opportunity would you choose?', 'required' => true, 'options' => ['A guaranteed $80,000 salary with 5% yearly increase, in a role with no growth potential that you don’t find fulfilling', 'An uncapped income opportunity fully tied to performance, with professional and personal growth potential and the possibility of early retirement, but no guaranteed income', 'An average income doing work you enjoy, planning for retirement at 65']],
        ['type' => 'long', 'text' => 'What factors most influenced your choice?', 'required' => true],
        ['type' => 'heading', 'text' => '🤝 Personal Style & Team Fit', 'note' => 'Everyone works a little differently. This section helps us understand how you operate in a team, how you adapt, and how we can support you in bringing your best to the table.'],
        ['type' => 'long', 'text' => 'What kind of work environment brings out your best — and what strengths do you contribute in that kind of setting?', 'required' => true],
        ['type' => 'long', 'text' => 'How do you like to give and receive feedback? What\'s an example of a time feedback helped you improve?', 'required' => true],
        ['type' => 'long', 'text' => 'If you joined our team, what would success look like for you in the first 6–12 months — personally and professionally?', 'required' => true],
        ['type' => 'heading', 'text' => '🌟 Final Vibe Check', 'note' => 'Now for the fun part — we want to get a feel for your personality, style, and what makes you you. Don’t overthink it — just have fun with these!'],
        ['type' => 'long', 'text' => 'What’s your current go-to hype song, quote, or mantra? (Whatever gets you fired up or keeps you grounded!)', 'required' => true],
        ['type' => 'long', 'text' => 'If your work style were a coffee order, what would it be — and why? (Get creative! We love a good metaphor.)', 'required' => true],
        ['type' => 'long', 'text' => 'You get a surprise day off — what are you doing?', 'required' => true],
        ['type' => 'long', 'text' => 'Is there anything else you\'d like to share with us before we wrap up? (Thoughts, questions, fun facts — we’re all ears.)', 'required' => true]
    ];
}

/* ---- Cai's text (SMS) templates, 9 Dec 2026 (her "SMS Templates" email). Source: templates-source/cai-surge-sms-2026-12-09.txt.
 * Her merge fields were GoHighLevel's; here they are the desk's own: contact.first_name {first_name}, location.name {location},
 * appointment.only_start_time {time}, appointment.only_start_date {date}, location.full_address {office_address}, user.first_name
 * {caller_first_name}, contact.position {job} (the role they applied for), contact.jobsite {job_board} (the source they came through),
 * "(Insert link here)" {booking_link} (the private self-booking link, made when the text is written).
 * Typos fixed (listed in the report to Matthew): "ILet" -> "Let", "leink" -> "link", the name "Referal" -> "Referral", "You're in,
 * {first_name}" got its "!". Her curly apostrophes became straight ones (a curly one turns a text into a longer, costlier message).
 * The text bodies carry "Reply STOP to opt out" automatically (tplRender). Only the TEXT of a trigger changes; the email stays.
 * Where each goes: Open -> cad:open; Day 1/LM1 -> cad:lm1; Day 3/LM3 -> cad:lm3 (Day 2 has no text: cad:lm2 is blank with its text off, 11 Dec);
 * Preliminary Interview Confirmation -> Booked, 1st interview; Evening Text Reminder -> Reminder, 1st interview; No Show -> noshow;
 * Welcome/Orientation -> onboard (Brought on board); Reactivation Day 1 -> reactivation; Reactivation Day 2, the calendar link and the
 * referral text -> named templates a caller picks (free:...). */
function surgeTextList(): array {
    return [
        'cad:open' => ['Text: Open / New', "Good morning {first_name}, this is {caller_first_name} with {location}. You applied for the {job} role through {job_board}, and we'd like to invite you for an in-person interview at our office. This is an onsite position, and our office address is {office_address}. Let me know if you would like me to send you a link to schedule an appointment."],
        'cad:lm1' => ['Text: Day 1, left message 1', "Hi {first_name}, just following up regarding the onsite interview for the {job} role at {location}. If you have any questions, feel free to give me a call, or reply here. If you'd like to schedule a time via a calendar link, reply 'Y', or if you are no longer interested, reply 'N'."],
        'cad:lm3' => ['Text: Day 3, left message 3', "Hey {first_name}, I'm reaching out again regarding the on-site interview for the {job} role at {location}. We'd love to connect and discuss your qualifications further before we wrap up our interview process. If you have any questions, feel free to ask. If you're still interested in moving forward, let me know, and we can send you a calendar link to schedule a time. If not, no problem—just let us know!"],
        'noshow' => ['', "Hey {first_name}, we're following up on your missed interview scheduled {date} at {time}. We're currently gathering quick feedback to help improve our process. Was there a specific reason the hiring team wasn't able to meet with you? We appreciate any insight you're able to share."],
        'onboard' => ['', "Congratulations {first_name} and welcome to the {location} team! I have emailed over information for your orientation on {date} at {time}. We look forward to working with you!"],
        'reactivation' => ['', "Hi {first_name}, this is {caller_first_name} with {location}. I'm reaching out regarding your previous application for our {job} role, which you applied for through {job_board}. With our growth, we are looking to fill some positions again and wanted to extend another invitation to meet with us for an interview, which will allow us to discuss your background, skills, and aspirations, and provide insights into our company and the role responsibilities. This is an onsite position, and our office address is {office_address}. We look forward to reconnecting!"],
        'booked:1' => ['', "You're in, {first_name}! This is a confirmation of your in-person interview with {location} on {date} at {time} for the open {job} role. Your interview will be at our office located at {office_address}. Please make sure to read through your confirmation email for additional details, we look forward to meeting with you!"],
        /* 9 Dec (Cai 2): the Final Round confirmation also carries the questionnaire; her text for it is the Round 1 text with that line (not from her email) */
        'booked:3' => ['', "You're in, {first_name}! This is a confirmation of your in-person interview with {location} on {date} at {time}. Your interview will be at our office located at {office_address}. Please take a few minutes to fill out this questionnaire before you come in: {questionnaire_link}"],
        'reminder:1' => ['', "Hey {first_name}, this is just a friendly reminder of your interview with {location} tomorrow at {time}. See you then!"],
        'free:interview-calendar-link' => ['Interview calendar link', "Here is your link to book your interview!\n\n{booking_link}"],
        'free:reactivation-day-2' => ['Reactivation Day 2', "Hey {first_name}, this is {caller_first_name} with {location}. I wanted to follow up with you regarding the open position you previously applied for on {job_board}. Please let me know if you're interested in scheduling an in-person interview."],
        'free:referral-pr-day-1' => ['Referral / PR Day 1', "Hi {first_name}, this is Cai with Surge. I'm reaching out because one of our team members thought you'd be a good fit for an opportunity here and passed your information along to our leadership team. We'd like to set up a time for you to come in and meet with one of our hiring managers. Let me know if you'd like me to send you a link to schedule an interview. I've also sent an email over if that's easier for you, I look forward to hearing from you!"],
    ];
}
/* the location's rounds in order; each of her four interview emails finds its round by name, else by place (1st, 2nd, 3rd, 4th) */
function surgeRoundMap(int $locId): array {
    $rs = rounds($locId); $find = function (string $re, int $pos) use ($rs) { foreach ($rs as $r) if (preg_match($re, $r['name'])) return $r; return $rs[$pos] ?? null; };
    return ['seat' => $find('/prelim|^1st|first interview/i', 0), 'round2' => $find('/2nd|second/i', 1), 'manager' => $find('/final|3rd|third|manager/i', 2), 'welcome' => $find('/orientation|welcome/i', 3)];
}
/* apply them to one location; $place: also fill the office address, ZIP and directions where they are still empty */
function surgeTemplatesApply(int $locId, string $by, bool $place = true): array {
    return tx(function () use ($locId, $by, $place) {
        $l = loc($locId); $T = surgeTemplateList(); $R = surgeRoundMap($locId); $now = time();
        $keys = ['reactivation' => 'reactivation', 'outreach' => 'outreach', 'maybe' => 'lm2', 'noshow' => 'noshow', 'previous' => 'free:previous-application', 'followup' => 'free:follow-up'];
        foreach (['seat', 'round2', 'manager', 'welcome'] as $k) if ($R[$k]) $keys[$k] = 'booked:' . $R[$k]['id'];
        $T2 = surgeTextList(); $bk = $T2['booked:1']; $rm = $T2['reminder:1']; $b3 = $T2['booked:3']; unset($T2['booked:1'], $T2['reminder:1'], $T2['booked:3']); if ($R['seat']) { $T2['booked:' . $R['seat']['id']] = $bk; $T2['reminder:' . $R['seat']['id']] = $rm; } if ($R['manager']) $T2['booked:' . $R['manager']['id']] = $b3;
        $names = ['previous' => 'Previous application (invite back)', 'followup' => 'Follow-up (previous application)'];
        kvSet('templates.before-surge.' . $now, all('SELECT * FROM templates WHERE loc_id = ?', [$locId]));
        tplDefaults($locId); $done = [];
        foreach ($keys as $k => $tkey) {
            [$subject, $body] = $T[$k];
            $cur = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$locId, $tkey]);
            if ($cur) q('UPDATE templates SET subject = ?, body = ? WHERE loc_id = ? AND tkey = ?', [$subject, $body, $locId, $tkey]);
            else q('INSERT INTO templates (loc_id, tkey, name, subject, body, text) VALUES (?,?,?,?,?,?)', [$locId, $tkey, $names[$k] ?? $k, $subject, $body, '']);
            $done[$k] = $tkey . ($R[$k]['name'] ?? false ? ' (' . $R[$k]['name'] . ')' : '');
        }
        /* Cai's texts (9 Dec): only the text column of an existing trigger; the named ones are made (or their text updated) */
        $textDone = [];
        foreach ($T2 as $tkey => [$nm, $txt]) {
            $cur = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$locId, $tkey]);
            if ($cur) { q('UPDATE templates SET text = ?' . ($nm !== '' ? ', name = ?' : '') . ' WHERE loc_id = ? AND tkey = ?', $nm !== '' ? [$txt, $nm, $locId, $tkey] : [$txt, $locId, $tkey]); }
            else q('INSERT INTO templates (loc_id, tkey, name, subject, body, text) VALUES (?,?,?,?,?,?)', [$locId, $tkey, $nm !== '' ? $nm : $tkey, '', '', $txt]);
            $textDone[] = $tkey;
        }
        /* Cai's call-list sequence (9 Dec): on, with the defaults (Open: her outreach email + text; Day 1: text; Day 2: her "maybe"
           email + text; Day 3: text; then On hold and back with her "Knock Knock" reactivation email after 90 days). Only the first time it is
           applied to a location (kv surge.cadence.<id>), so a later run never undoes an admin's changes. */
        $set = []; $s = json_decode((string) $l['settings'], true) ?: [];
        if (!kvGet('surge.cadence.' . $locId, false)) { $s['cadence'] = ['on' => true, 'workdays' => [1, 2, 3, 4, 5], 'reactDays' => 90, 'steps' => CADENCE_STEPS]; $set[] = 'cadence'; kvSet('surge.cadence.' . $locId, $now); }
        /* the round questionnaire (9 Dec): one clearly marked example question, sent by itself when booked into the 3rd interview (her "Final Round",
           which her booking email already points to; Orientation (was Training) if there is no 3rd round). Only the first time (kv surge.questionnaire.<id>). */
        if (!kvGet('surge.questionnaire.' . $locId, false)) {
            $rs = rounds($locId); $third = $R['manager'] && count($rs) >= 3 ? $R['manager'] : null; if (!$third) foreach ($rs as $r) if (preg_match('/orientation|training/i', $r['name'])) { $third = $r; break; }
            $qq = $s['questionnaire'] ?? locDefaults()['questionnaire'];
            if (!(int) $qq['autoRound'] && $third) $qq['autoRound'] = (int) $third['id'];
            $s['questionnaire'] = $qq; $set[] = 'questionnaire'; kvSet('surge.questionnaire.' . $locId, $now);
        }
        /* her real questions replace the EXAMPLE placeholder (or fill an empty list); once real questions are there, an admin's edits are never overwritten */
        $qq = $s['questionnaire'] ?? locDefaults()['questionnaire'];
        if (!$qq['questions'] || !array_filter($qq['questions'], fn($x) => empty($x['example']))) { $qq['questions'] = qNormalize(surgeQuestionList()); $s['questionnaire'] = $qq; if (!in_array('questionnaire', $set, true)) $set[] = 'questionnaire'; }
        if ($place) {
            if (trim((string) ($s['phone'] ?? '')) === '') { $s['phone'] = SURGE_PHONE; $set[] = 'phone'; }
            if (trim((string) ($s['address'] ?? '')) === '') { $s['address'] = SURGE_ADDRESS; $set[] = 'address'; }
            if (trim((string) ($s['zip'] ?? '')) === '') { $s['zip'] = SURGE_ZIP; $set[] = 'zip'; }
            if (trim((string) ($s['directions'] ?? '')) === '') { $s['directions'] = SURGE_DIRECTIONS; $set[] = 'directions'; }
        }
        if ($set) q('UPDATE locations SET settings = ? WHERE id = ?', [jenc($s), $locId]);
        logLine('audit.log', ['at' => $now, 'by' => $by, 'kind' => 'surge templates', 'loc' => $locId, 'templates' => array_values($keys), 'texts' => $textDone, 'settings' => $set]);
        return ['templates' => $done, 'texts' => $textDone, 'settingsFilled' => $set];
    });
}

/* ---- Cai's two templates of 16 Dec 2026 (build 2026-12-17.1; from cai@hr.surgeftw.com, forwarded by Matthew 17 Dec) ----
 * "We saved you a seat ... Interview Confirmation for Surge Inc": her VIRTUAL preliminary (1st round) confirmation. It goes on as the
 *   virtual version of the first round's confirmation (booked:<round 1>:virtual), picked in the booking panel's "Confirmation email".
 *   Her email had only a click-tracking redirect for the Zoom link, so the link is a marked placeholder until she or Matthew pastes the
 *   plain zoom.us address in Admin, Templates. Her date line "{date} {time}" is written {when}, as in the in-person version. No text
 *   (she wrote none; the in-person text names the office, wrong for a virtual one), so its text is off until she writes one.
 * "We heard you're worth meeting": a REFERRAL outreach email, a named template sent by hand (free:referral-outreach), beside the
 *   "Referral / PR Day 1" text that was already there. Her email ended "Best Regards," with no name; 18 Dec she OK'd her usual signature (The Executive Team / Surge Inc / 720-719-5495). The virtual one's last line reads "trouble joining the Zoom call" (her 18 Dec word).
 * Added only where missing, so a later run never overwrites her edits; the templates before are kept in kv templates.before-cai8.<time>. */
const ZOOM_PLACEHOLDER = '[ZOOM LINK NEEDED: paste the plain zoom.us meeting link here]';
function surgeTemplates8(): array {
    return [
        'virtual' => ['Booked: {round} (virtual)', 'We saved you a seat, {first_name}! Interview Confirmation for Surge Inc', <<<T
Hi {first_name},

We're looking forward to meeting you for your preliminary virtual interview at Surge, and learning more about you and your goals!

Here's what you need to know:

You'll be interviewing with one of our hiring managers at {when}

Zoom Meeting Link: ZOOMLINK
Zoom ID: 226 444 4576
Zoom Passcode: FullSend

Quick Tips for a Great Interview:

Dress for Success: Business professional attire is the way to go.

Be Prepared: Bring a notebook and pen—questions for us are a great way to show your interest!

Do Some Homework: Check out our social media links below or visit our Linktr.ee bio to get a feel for Surge.

Confirm: Please confirm you received the details by replying to this email.

We appreciate your interest in joining our team and can't wait to meet you!

If you have any trouble joining the Zoom call or need anything before your interview, don't hesitate to reach out.

The Executive Team
Surge Inc
720-719-5495
T],
        'referral' => ['Referral outreach (email)', "We heard you're worth meeting, {first_name}!", <<<T
Hi {first_name},

You were recently referred to us by someone on our team who thought you would be a good fit for an opportunity here at Surge. We are currently expanding and would love to connect and share more about what we do, the team, and the growth potential available!

We'd love to set up a time for an introduction! If you are actively looking and open to learning more, please reply directly to this email and attach a copy of your resume for our hiring team's consideration.

In the meantime, you can check out our Linktree Bio to get a feel for Surge. Please attach a copy of your resume for our hiring team's consideration and reply to this email directly confirming the following logistics:

Location: We are in Englewood - on W. Hampden, right off Santa Fe. This is a fully in-office role. Would that be a comfortable commute for you?

Availability: Are you available to start within the next 30 days? If so, when would your ideal start date be?

Interview Availability: If everything aligns, would you be able to come into the office for an in-person interview?

Schedule: This is a full-time position with hours falling between 7a.m.– 6p.m., depending on the client schedule. Does that time frame align with your availability?

Looking forward to hearing from you!

Best Regards,

The Executive Team
Surge Inc
720-719-5495
T],
    ];
}
function surgeTemplatesAdd8(int $locId, string $by): array {
    return tx(function () use ($locId, $by) {
        $R = surgeRoundMap($locId); $T = surgeTemplates8(); $now = time(); $done = [];
        kvSet('templates.before-cai8.' . $now, all('SELECT * FROM templates WHERE loc_id = ?', [$locId]));
        $keys = ['referral' => 'free:referral-outreach']; if ($R['seat']) $keys['virtual'] = 'booked:' . $R['seat']['id'] . ':virtual';
        foreach ($keys as $k => $tkey) {
            [$name, $subject, $body] = $T[$k]; $name = str_replace('{round}', (string) ($R['seat']['name'] ?? '1st interview'), $name); $body = str_replace('ZOOMLINK', ZOOM_PLACEHOLDER, $body);
            $n = q('INSERT OR IGNORE INTO templates (loc_id, tkey, name, subject, body, text, text_on) VALUES (?,?,?,?,?,?,?)', [$locId, $tkey, $name, $subject, $body, '', 0])->rowCount();
            $done[$tkey] = $n ? 'added' : 'already there (kept)';
        }
        logLine('audit.log', ['at' => $now, 'by' => $by, 'kind' => 'cai templates (17 Dec)', 'loc' => $locId, 'templates' => $done]);
        return ['templates' => $done];
    });
}

