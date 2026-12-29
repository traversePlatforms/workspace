<?php
/* Hiring (2026-12-01, Cai: "I'm going to start scheduling interviews for Brandon for an appointment setter. Can we make the calendar in the
   app so that I can input those in there as well so we aren't using multiple calendars? Or can we create a separate section for me to input
   candidates to follow up with and schedule them?"; Matthew: it goes in the Peak desk, and every desk seller and admin sees the candidates).

   - Candidates: name, phone, email, the role they applied for (Appointment setter unless typed), where they came from, a status (New,
     Contacted, Interview booked, Interviewed, Hired, Not a fit), the next follow-up date and notes. Remove hides one (Removed, with Bring
     back); nothing is ever deleted.
   - Interviews: a day, a time, a length (30 minutes unless picked), who interviews (a desk seller or admin, Brandon Long unless picked) and
     where (at Peak, by phone, by video). They show on the desk's Tours calendar, marked Interview, and they take the time on the shared
     booking schedule (bkBusy, book-lib.php) like a tour, so no sponsor booking link can be booked over one. Booking one sets the candidate
     to Interview booked; How it went: Interviewed (the candidate to Interviewed) or Did not show (back to Contacted), with a note.
   - Nothing here texts or calls anyone, and nothing is looked up about a candidate. Email: only the interview confirmation below.
   - Interview confirmations (2026-12-01, Cai: "can we set up an automatic email confirmation like we have with the sponsors"): Book
     interview has "Email them a confirmation" (ticked when the candidate has an email). Ticked, the candidate gets a short email from Peak
     Partnerships (partnerships@peakpickleball.us, the Peak email sender's mailbox: tmMailbox, its lock and its do-not-email list), signed
     "Peak Pickleball", never a person's name or signature, with a calendar invite (.ics, METHOD:REQUEST, one UID per interview,
     peak-interview-<iid>@peakpickleball.us). Moving it (a change the candidate would see: day, time, length, who, where, the video link)
     raises its sequence and sends the update with the same UID; cancelling it, or removing the candidate, sends METHOD:CANCEL, only when an
     invite had gone out. One email per version: the ref iv-<iid>-<seq>-<r|c>, checked on the interview and again in the sender's own log
     under its lock, so a retry or a second click never sends twice. Each try is an ivmail row here (shown on the interview, with a Retry)
     and an ivmail row in the sender's events.log (not a tourmail row: the sender's reply matching and My leads never see it). Reply-To: the
     booker's own reply address (My email & booking link), else Brandon Long's, else none. Nothing sends through J.A.R.V.I.S., nothing on its
     own, never a text. desk-settings.json "hiring": {"mail": false} turns it off on the server without a deploy.
   - Their answers stay here (the privacy of it): replies and calendar answers come back to Peak Partnerships' Inbox, which every seller
     reads on the desk. hrMailIn() is called first by the desk's Inbox door (deskInboxIn) for every email the sender reads: one from a
     candidate's address, with "Interview at Peak Pickleball" in its subject (their Re:, an Accepted: or Declined: answer, a bounce) or an
     interview UID in its words is written here (an hmail row) and never into inbox.log, so no Inbox list, card, count, alert or end-of-day
     email of anyone else can hold it. deskReplied / deskAutoReplied refuse it too (a candidate who is also a card's contact). Accepted,
     Declined or Tentative marks the interview so; a new time clears that. The Hiring people see the emails on the candidate (and the
     unmatched ones at the top of Hiring), and get the usual New Inbox mail alert as "A candidate emailed about their interview".
   - Who (Matthew, 1 Dec: changed from every seller): only the people named in one setting, hrPeople(): Matthew Sharpe, Brandon Long and
     Cai Silva (HR_PEOPLE below, or "hiring": {"people": [...]} in desk-settings.json to change it on the server without a deploy). Anyone
     else (other sellers, the research, outreach and expo accounts, Claude Check) gets no Hiring data from the server at all, and every
     Hiring action answers 403. Their Tours calendar has no interviews on it; the interview's time still counts as busy for the booking
     links (bkBusy). J.A.R.V.I.S. (php desk.php as) works with the same rule, as the person it acts for: only for those three, and it may
     read, add and change like a seller, never remove (hrAction refuses hiredel through it).

   The record is an append-only log, DATA_DIR/hiring/hiring.log (0600, the folder 0700), written under the desk's own lock (withLock) so a
   booking link and an interview can never take the same time at once; the state is the log read in order (hrState). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const HR_ST = ['new' => 'New', 'contacted' => 'Contacted', 'booked' => 'Interview booked', 'interviewed' => 'Interviewed', 'hired' => 'Hired', 'nofit' => 'Not a fit'];
const HR_PLACES = ['peak' => 'At Peak', 'frc' => 'At Front Range Coworking', 'phone' => 'By phone', 'video' => 'By video'];
/* 28 Dec 2026 (Matthew, Cai: "Tyler is doing the front desk interviews at peak, Brandon is doing the first rounds for lead setter at the new
   office space starting Wednesday. So we need two separate confirmation emails with the two different addresses"): the new office is a place
   of its own, with its own address and check-in words in the email and the calendar invite; front desk interviews stay "At Peak". */
const HR_FRC_ADDRESS = 'Front Range Coworking, First Floor, 7222 Commerce Center Dr, Colorado Springs, CO 80919';
/* interviewers who are not Hiring people on the desk (Tyler has an apps account): pickable as "who", with no access to Hiring */
const HR_WHO_EXTRA = ['Tyler Somogye'];
const HR_ROLE = 'Appointment setter';
const HR_WHO = 'Brandon Long';   /* who interviews unless someone else is picked */
const HR_MINS = [15, 20, 30, 45, 60, 90];
const HR_PEOPLE = ['Matthew Sharpe', 'Brandon Long', 'Cai Silva', 'Bria', 'Lance'];   /* who sees Hiring (Matthew, 1 Dec); desk-settings.json "hiring.people" overrides. 8 Dec: PEAK_LEADS (Brandon, Scott). 9 Dec 2026 (Matthew): Scott Wilson off Hiring, Bria and Lance on */
/** the people who see Hiring: the setting on the server when there is one, else HR_PEOPLE */
function hrPeople(): array {
    $s = jread('desk-settings.json', [])['hiring']['people'] ?? null;
    $L = is_array($s) ? array_values(array_filter(array_map(fn($x) => clean($x, 60), $s), fn($x) => $x !== '')) : HR_PEOPLE;
    return $L;
}
/** may this person see and work Hiring: named in the setting, a seller or an admin, never the read-only check account */
function hrMay(string $me, string $role): bool { return $me !== 'Claude Check' && in_array($role, ['admin', 'seller'], true) && in_array($me, hrPeople(), true); }
const HR_ACTIONS = ['hireadd', 'hireedit', 'hirest', 'hiredel', 'ivbook', 'ivquick', 'ivmove', 'ivoff', 'ivout', 'ivmail', 'ivpreview'];   /* ivquick: 10 Dec .8, below */
const HR_SEEN = ['date', 'time', 'mins', 'who', 'place', 'link'];   /* what the candidate sees: a change to one is a new version of the invite */

function hrDir(): string { $d = DATA_DIR . '/hiring'; if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); } return $d; }
function hrRows(): array {
    $o = []; $fh = @fopen(hrDir() . '/hiring.log', 'r'); if (!$fh) return $o;
    while (($l = fgets($fh)) !== false) { $r = json_decode($l, true); if (is_array($r)) $o[] = $r; }
    fclose($fh); return $o;
}
function hrAdd(array $rows): void {
    $f = hrDir() . '/hiring.log'; $s = ''; foreach ($rows as $r) $s .= jline($r);
    if (file_put_contents($f, $s, FILE_APPEND | LOCK_EX) === false) throw new RuntimeException('hiring log not written');
    @chmod($f, 0600);
}
/** the candidates and interviews as they stand: ['c' => [id => candidate], 'iv' => [iid => interview]] */
function hrState(): array {
    $C = []; $I = []; $U = [];
    foreach (hrRows() as $r) {
        $t = (string) ($r['t'] ?? ''); $id = (string) ($r['id'] ?? ''); $by = (string) ($r['by'] ?? ''); $at = (int) ($r['at'] ?? 0);
        if ($t === 'hire') { $C[$id] = (array) ($r['c'] ?? []) + ['id' => $id, 'next' => '', 'st' => 'new', 'stAt' => $at, 'off' => null, 'by' => $by, 'at' => $at, 'hist' => [['st' => 'new', 'by' => $by, 'at' => $at]]]; $C[$id]['id'] = $id; if (!empty($r['via'])) $C[$id]['via'] = (string) $r['via']; continue; }
        if ($t === 'hireedit' && isset($C[$id])) { foreach ((array) ($r['c'] ?? []) as $k => $v) $C[$id][$k] = $v; $C[$id]['ed'] = ['by' => $by, 'at' => $at]; continue; }
        if ($t === 'hirest' && isset($C[$id])) { $C[$id]['st'] = (string) $r['st']; $C[$id]['stAt'] = $at; $C[$id]['hist'][] = ['st' => (string) $r['st'], 'by' => $by, 'at' => $at] + (($r['note'] ?? '') !== '' ? ['note' => (string) $r['note']] : []); continue; }
        if ($t === 'hiredel' && isset($C[$id])) { $C[$id]['off'] = !empty($r['on']) ? ['by' => $by, 'at' => $at] : null; continue; }
        $iid = (string) ($r['iid'] ?? '');
        if ($t === 'hmail') {   /* an email from a candidate (or about an interview) that came to Peak Partnerships (2026-12-01) */
            $x = ['k' => (string) ($r['k'] ?? ''), 'iid' => $iid, 'from' => (string) ($r['from'] ?? ''), 'name' => (string) ($r['name'] ?? ''), 'subject' => (string) ($r['subject'] ?? ''), 'text' => (string) ($r['text'] ?? ''),
                'att' => (array) ($r['att'] ?? []), 'rsvp' => (string) ($r['rsvp'] ?? ''), 'kind' => (string) ($r['kind'] ?? 'mail'), 'at' => $at];
            if ($id !== '' && isset($C[$id])) $C[$id]['mails'][] = $x; else $U[] = $x;
            if ($x['rsvp'] !== '' && isset($I[$iid])) $I[$iid]['rsvp'] = ['r' => $x['rsvp'], 'at' => $at, 'from' => $x['from']];
            continue;
        }
        if ($t === 'iv') { $I[$iid] = ['iid' => $iid, 'id' => $id, 'date' => (string) $r['date'], 'time' => (string) $r['time'], 'mins' => (int) $r['mins'], 'who' => (string) $r['who'], 'place' => (string) $r['place'], 'link' => (string) ($r['link'] ?? ''), 'note' => (string) ($r['note'] ?? ''), 'by' => $by, 'at' => $at, 'off' => null, 'out' => '', 'outNote' => '',
            'seq' => 0, 'mail' => !empty($r['mail']), 'im' => null, 'ims' => [], 'rsvp' => null] + (!empty($r['via']) ? ['via' => (string) $r['via']] : []); continue; }
        if (!isset($I[$iid])) continue;
        if ($t === 'ivmove') {
            $ch = false; foreach (HR_SEEN as $k) if (array_key_exists($k, $r) && (string) $r[$k] !== (string) ($I[$iid][$k] ?? '')) $ch = true;
            foreach (['date', 'time', 'mins', 'who', 'place', 'link', 'note'] as $k) if (array_key_exists($k, $r)) $I[$iid][$k] = $k === 'mins' ? (int) $r[$k] : (string) $r[$k];
            if (array_key_exists('mail', $r)) $I[$iid]['mail'] = !empty($r['mail']);
            if ($ch) { $I[$iid]['seq']++; $I[$iid]['rsvp'] = null; }   /* a new version: their earlier Accepted was for the old time */
            $I[$iid]['moved'] = ['by' => $by, 'at' => $at];
        }
        elseif ($t === 'ivconf') { if ((int) ($r['seq'] ?? -1) === (int) $I[$iid]['seq']) $I[$iid]['rsvp'] = ['r' => 'confirmed', 'at' => $at, 'from' => 'link']; }   /* 29 Dec: Click here to confirm */
        elseif ($t === 'ivoff') $I[$iid]['off'] = ['by' => $by, 'at' => $at];
        elseif ($t === 'ivout') { $I[$iid]['out'] = (string) $r['out']; $I[$iid]['outNote'] = (string) ($r['note'] ?? ''); $I[$iid]['outBy'] = ['by' => $by, 'at' => $at]; }
        elseif ($t === 'ivmail') {   /* a confirmation, update or cancellation tried (2026-12-01): the last try, and every one that went */
            $x = ['seq' => (int) ($r['seq'] ?? 0), 'method' => (string) ($r['method'] ?? ''), 'to' => (string) ($r['to'] ?? ''), 'ok' => !empty($r['ok']), 'kind' => (string) ($r['kind'] ?? ''), 'why' => (string) ($r['why'] ?? ''), 'by' => $by, 'at' => $at];
            $I[$iid]['im'] = $x; if ($x['ok']) { $I[$iid]['ims'][] = $x; if ($x['method'] === 'REQUEST') $I[$iid]['imSent'] = $x['seq']; else $I[$iid]['imCx'] = $x['seq']; }
        }
    }
    return ['c' => $C, 'iv' => $I, 'u' => $U];
}
/** every interview that is not cancelled, for the calendar, the booking schedule and the calendar feed */
function hrInterviews(): array { return array_values(array_filter(hrState()['iv'], fn($i) => empty($i['off']))); }
/** what the page gets (sellers and admins): every candidate (removed ones too, marked off) and every interview, cancelled ones kept */
function hrOut(string $me = ''): array {
    $S = hrState(); $C = array_values($S['c']); usort($C, fn($a, $b) => $b['at'] <=> $a['at']);
    $I = array_values($S['iv']); usort($I, fn($a, $b) => strcmp($a['date'] . $a['time'], $b['date'] . $b['time']));
    foreach ($I as &$i) { $i['ims'] = hrMailState($i, $S['c'][$i['id']] ?? []); $i['sent'] = isset($i['imSent']); unset($i['im']); } unset($i);
    return ['cands' => $C, 'ivs' => $I, 'other' => array_reverse($S['u']), 'st' => HR_ST, 'places' => HR_PLACES, 'role' => HR_ROLE, 'who' => in_array(HR_WHO, hrWhoList(), true) ? HR_WHO : (hrWhoList()[0] ?? ''), 'whoList' => hrWhoList(), 'mins' => HR_MINS,
        'mail' => hrMailOut($me)];
}
/** who can interview: the desk's sellers and admins who see Hiring */
function hrWhoList(): array { return array_values(array_unique(array_merge(array_intersect(owners('sponsor'), hrPeople()), HR_WHO_EXTRA))); }

/** a candidate's fields from the page; $part: only the ones sent (an edit) */
function hrFields(array $b, bool $part): array {
    $o = [];
    $take = fn(string $k) => !$part || array_key_exists($k, $b);
    if ($take('name')) { $o['name'] = clean($b['name'] ?? '', 80); if ($o['name'] === '') fail('Give the candidate’s name.'); }
    if ($take('phone')) { $o['phone'] = clean($b['phone'] ?? '', 40); if ($o['phone'] !== '' && digits10($o['phone']) === '') fail('That phone number does not look right.'); }
    if ($take('email')) { $o['email'] = strtolower(clean($b['email'] ?? '', 160)); if ($o['email'] !== '' && !filter_var($o['email'], FILTER_VALIDATE_EMAIL)) fail('That email does not look right.'); }
    if ($take('role')) { $o['role'] = clean($b['role'] ?? '', 60); if ($o['role'] === '') $o['role'] = HR_ROLE; }
    if ($take('src')) $o['src'] = clean($b['src'] ?? '', 60);
    if ($take('next')) { $o['next'] = (string) ($b['next'] ?? ''); if ($o['next'] !== '' && !okDay($o['next'])) fail('Pick the follow-up day from the calendar.'); }
    if ($take('notes')) $o['notes'] = mb_substr(trim(str_replace("\r", '', (string) ($b['notes'] ?? ''))), 0, 2000);
    return $o;
}
/** an interview's day, time, length, interviewer and place from the page */
function hrIvFields(array $b, ?array $cur = null): array {
    $d = (string) ($b['date'] ?? $cur['date'] ?? ''); $t = (string) ($b['time'] ?? $cur['time'] ?? '');
    if (!okDay($d) || !okTime($t)) fail('Pick the day and the time.');
    $m = (int) ($b['mins'] ?? $cur['mins'] ?? 30); if (!in_array($m, HR_MINS, true)) fail('Pick how long it is.');
    $who = clean($b['who'] ?? $cur['who'] ?? HR_WHO, 60); if (!in_array($who, hrWhoList(), true)) fail('Pick who interviews them from the desk’s people.');
    $pl = (string) ($b['place'] ?? $cur['place'] ?? 'peak'); if (!isset(HR_PLACES[$pl])) fail('Pick where: at Peak, at Front Range Coworking, by phone or by video.');
    /* a video link (2026-12-01): only for a video interview; it goes in the confirmation */
    $lk = $pl === 'video' ? trim((string) ($b['link'] ?? $cur['link'] ?? '')) : '';
    if ($lk !== '' && (mb_strlen($lk) > 300 || !preg_match('#^https?://[^\s<>"]+$#i', $lk))) fail('That video link does not look right. Paste the whole link, starting with https://');
    return ['date' => $d, 'time' => $t, 'mins' => $m, 'who' => $who, 'place' => $pl, 'link' => $lk, 'note' => clean($b['note'] ?? $cur['note'] ?? '', 400)];
}
/** the same interviewer's other interviews at that time (a person can't be in two at once) */
function hrClash(array $f, string $skip = ''): ?array {
    $s = (int) strtotime($f['date'] . ' ' . $f['time']); $e = $s + $f['mins'] * 60;
    foreach (hrInterviews() as $i) {
        if ($i['iid'] === $skip || $i['who'] !== $f['who'] || $i['out'] !== '') continue;
        $a = (int) strtotime($i['date'] . ' ' . $i['time']); if ($s < $a + $i['mins'] * 60 && $e > $a) return $i;
    }
    return null;
}
/** tours at that time (the shared schedule allows one thing at a time): a warning, not a refusal, since a seller may book a tour Brandon doesn't give */
function hrTourWarn(array $f): string {
    $s = (int) strtotime($f['date'] . ' ' . $f['time']); $e = $s + $f['mins'] * 60; $o = [];
    foreach (['sponsor', 'expo'] as $w) foreach (toursOf($w) as $t) {
        if (!okDay((string) ($t['date'] ?? '')) || !okTime((string) ($t['time'] ?? ''))) continue;
        $a = (int) strtotime($t['date'] . ' ' . $t['time']); $m = (int) ($t['mins'] ?? 0); if ($s < $a + ($m > 0 ? $m : 30) * 60 && $e > $a) $o[] = date('g:i a', $a);
    }
    return $o ? 'A tour is booked at ' . implode(', ', array_unique($o)) . ' that day too. Check that ' . explode(' ', $f['who'])[0] . ' is free.' : '';
}
function hrNeed(array $S, string $id): array { $c = $S['c'][$id] ?? null; if (!$c) fail('No such candidate.', 404); return $c; }
function hrNeedIv(array $S, string $iid): array { $i = $S['iv'][$iid] ?? null; if (!$i || !empty($i['off'])) fail('No such interview.', 404); return $i; }

function hrAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!hrMay($ME, $ROLE)) fail('Hiring is not part of this account.', 403);
    if (!$isPost) fail('POST required', 405);
    if ($action === 'hiredel' && defined('DESK_VIA')) fail('Removing a candidate stays with the people on the desk.', 403);
    if ($action === 'ivmail' && defined('DESK_VIA')) fail('Emails to candidates are sent by the people on the desk.', 403);
    if ($action === 'ivpreview') return hrPreview($body, $ME);
    $via = defined('DESK_VIA') ? ['via' => DESK_VIA] : [];
    $res = withLock(function () use ($action, $body, $ME, $via) {
        $S = hrState(); $now = time(); $id = (string) ($body['id'] ?? ''); $rows = []; $out = ['ok' => true];
        $stRow = function (string $id, string $st, string $note = '') use ($ME, $now, $via) { return ['t' => 'hirest', 'id' => $id, 'st' => $st] + ($note !== '' ? ['note' => $note] : []) + ['by' => $ME, 'at' => $now] + $via; };
        switch ($action) {
            case 'hireadd':
                $f = hrFields($body, false); $id = 'h' . bin2hex(random_bytes(5));
                $rows[] = ['t' => 'hire', 'id' => $id, 'c' => $f, 'by' => $ME, 'at' => $now] + $via; $out['id'] = $id; break;
            case 'hireedit':
                $c = hrNeed($S, $id); $f = hrFields($body, true); $ch = [];
                foreach ($f as $k => $v) if ((string) ($c[$k] ?? '') !== (string) $v) $ch[$k] = $v;
                if ($ch) $rows[] = ['t' => 'hireedit', 'id' => $id, 'c' => $ch, 'by' => $ME, 'at' => $now] + $via; break;
            case 'hirest':
                $c = hrNeed($S, $id); $st = (string) ($body['st'] ?? ''); if (!isset(HR_ST[$st])) fail('Pick a status.');
                if (!empty($c['off'])) fail('That candidate was removed. Bring them back first.', 409);
                if ($st !== $c['st'] || clean($body['note'] ?? '', 400) !== '') $rows[] = $stRow($id, $st, clean($body['note'] ?? '', 400)); break;
            case 'hiredel':
                $c = hrNeed($S, $id); $on = !array_key_exists('on', $body) || !empty($body['on']);
                if ($on === !empty($c['off'])) break;
                $rows[] = ['t' => 'hiredel', 'id' => $id, 'on' => $on, 'by' => $ME, 'at' => $now];
                /* removing someone cancels their interviews still to come, so the time is free again */
                if ($on) foreach ($S['iv'] as $i) if ($i['id'] === $id && empty($i['off']) && $i['out'] === '' && $i['date'] >= date('Y-m-d')) { $rows[] = ['t' => 'ivoff', 'iid' => $i['iid'], 'id' => $id, 'by' => $ME, 'at' => $now]; $out['offs'][] = $i['iid']; }
                break;
            case 'ivquick':   /* 10 Dec .8 (Matthew: "under tours calendar where theres book a tour, make it also book and interview. and send
                                 confirmation to whoever i book too."): the Tours calendar's Interview form. The person typed in becomes a Hiring
                                 candidate (or, by email, the one already there and not removed), then the interview is booked exactly as ivbook */
                $p = hrFields(['name' => $body['name'] ?? '', 'phone' => $body['phone'] ?? '', 'email' => $body['email'] ?? '', 'role' => $body['role'] ?? '', 'src' => '', 'next' => '', 'notes' => ''], false);
                $id = ''; if ($p['email'] !== '') foreach ($S['c'] as $k => $x) if (empty($x['off']) && strtolower(trim((string) ($x['email'] ?? ''))) === $p['email'] && ($id === '' || $x['at'] > $S['c'][$id]['at'])) $id = (string) $k;
                if ($id === '') { $id = 'h' . bin2hex(random_bytes(5)); $rows[] = ['t' => 'hire', 'id' => $id, 'c' => $p, 'by' => $ME, 'at' => $now] + $via; $S['c'][$id] = $p + ['id' => $id, 'st' => 'new', 'off' => null, 'at' => $now]; $out['new'] = true; }
                $out['id'] = $id; $out['name'] = (string) $S['c'][$id]['name'];
                /* fall through: the booking itself */
            case 'ivbook':
                $c = hrNeed($S, $id); if (!empty($c['off'])) fail('That candidate was removed. Bring them back first.', 409);
                $f = hrIvFields($body); if ($f['date'] < date('Y-m-d')) fail('That day has passed.');
                if ($x = hrClash($f)) fail(explode(' ', $f['who'])[0] . ' already has an interview at ' . date('g:i a', (int) strtotime($x['date'] . ' ' . $x['time'])) . ' that day.', 409);
                $iid = bin2hex(random_bytes(5)); $rows[] = ['t' => 'iv', 'iid' => $iid, 'id' => $id] + $f + (!empty($body['mail']) ? ['mail' => true] : []) + ['by' => $ME, 'at' => $now] + $via;
                if ($c['st'] !== 'booked') $rows[] = $stRow($id, 'booked');
                $out['iid'] = $iid; $out['warn'] = hrTourWarn($f); break;
            case 'ivmove':
                $i = hrNeedIv($S, (string) ($body['iid'] ?? '')); $f = hrIvFields($body, $i);
                if ($f['date'] < date('Y-m-d')) fail('That day has passed.');
                if ($x = hrClash($f, $i['iid'])) fail(explode(' ', $f['who'])[0] . ' already has an interview at ' . date('g:i a', (int) strtotime($x['date'] . ' ' . $x['time'])) . ' that day.', 409);
                $rows[] = ['t' => 'ivmove', 'iid' => $i['iid'], 'id' => $i['id']] + $f + (array_key_exists('mail', $body) ? ['mail' => !empty($body['mail'])] : []) + ['by' => $ME, 'at' => $now] + $via; $out['warn'] = hrTourWarn($f);
                $out['iid'] = $i['iid']; $out['seq0'] = $i['seq']; break;
            case 'ivoff':
                $i = hrNeedIv($S, (string) ($body['iid'] ?? '')); $rows[] = ['t' => 'ivoff', 'iid' => $i['iid'], 'id' => $i['id'], 'by' => $ME, 'at' => $now] + $via;
                /* nothing else booked for them: back to Contacted */
                $more = false; foreach ($S['iv'] as $j) if ($j['id'] === $i['id'] && $j['iid'] !== $i['iid'] && empty($j['off']) && $j['out'] === '') $more = true;
                if (!$more && ($S['c'][$i['id']]['st'] ?? '') === 'booked') $rows[] = $stRow($i['id'], 'contacted', 'Interview cancelled'); break;
            case 'ivout':
                $i = hrNeedIv($S, (string) ($body['iid'] ?? '')); $o = (string) ($body['out'] ?? ''); if (!in_array($o, ['done', 'noshow'], true)) fail('Say how it went.');
                $note = clean($body['note'] ?? '', 600);
                $rows[] = ['t' => 'ivout', 'iid' => $i['iid'], 'id' => $i['id'], 'out' => $o, 'note' => $note, 'by' => $ME, 'at' => $now] + $via;
                $cst = (string) ($S['c'][$i['id']]['st'] ?? '');
                if (in_array($cst, ['new', 'contacted', 'booked', 'interviewed'], true)) { $to = $o === 'done' ? 'interviewed' : 'contacted'; if ($to !== $cst) $rows[] = $stRow($i['id'], $to, $o === 'noshow' ? 'Did not show for the interview' : ''); }
                break;
            case 'ivmail':   /* Retry / Send it now: the interview's current version (a cancellation when it is cancelled and an invite had gone) */
                $i = $S['iv'][(string) ($body['iid'] ?? '')] ?? null; if (!$i) fail('No such interview.', 404);
                if (!empty($i['off']) && !isset($i['imSent'])) fail('No invite went out for it, so there is nothing to cancel.', 409);
                if (empty($i['off']) && ($i['out'] !== '' || $i['date'] < date('Y-m-d'))) fail('That interview is over.', 409);
                $out['iid'] = $i['iid']; $out['cx'] = !empty($i['off']); break;
            default: fail('Unknown action.', 404);
        }
        if ($rows) hrAdd($rows);
        return $out;
    });
    /* the email, after the save and outside the desk's lock (as tour confirmations): only for the person's own booking, move or cancel */
    if ($action === 'ivbook') $res['mail'] = !empty($body['mail']) ? hrMailAfter((string) $res['iid'], false, $ME) : ['state' => 'none', 'why' => 'not ticked', 'to' => ''];
    elseif ($action === 'ivquick') {   /* 10 Dec .8: the switch off is said, never overridden; no email given is said */
        $em = strtolower(trim((string) (hrState()['c'][(string) $res['id']]['email'] ?? '')));
        $res['mail'] = !hrMailOn() ? ['state' => 'off', 'why' => 'interview confirmation emails are off in Settings', 'to' => ''] : ($em === '' ? ['state' => 'none', 'why' => 'no email given', 'to' => '']
            : (!empty($body['mail']) ? hrMailAfter((string) $res['iid'], false, $ME) : ['state' => 'none', 'why' => 'not ticked', 'to' => $em]));
    }
    elseif ($action === 'ivmove') {
        $i = hrState()['iv'][(string) $res['iid']] ?? null;
        if ($i && $i['seq'] !== (int) $res['seq0'] && (array_key_exists('mail', $body) ? !empty($body['mail']) : ($i['mail'] || isset($i['imSent'])))) $res['mail'] = hrMailAfter($i['iid'], false, $ME);
        else $res['mail'] = ['state' => 'none', 'why' => $i && $i['seq'] === (int) $res['seq0'] ? 'nothing the candidate sees changed' : 'not ticked', 'to' => ''];
        unset($res['seq0']);
    }
    elseif ($action === 'ivoff') $res['mail'] = hrMailCancel((string) ($body['iid'] ?? ''), $ME);
    elseif ($action === 'hiredel' && !empty($res['offs'])) { $L = []; foreach ($res['offs'] as $x) { $m = hrMailCancel((string) $x, $ME); if ($m['state'] !== 'none') $L[] = $m; } $res['mail'] = $L[0] ?? ['state' => 'none', 'why' => '', 'to' => '']; unset($res['offs']); }
    elseif ($action === 'ivmail') $res['mail'] = hrMailAfter((string) $res['iid'], !empty($res['cx']), $ME);
    return $res;
}

/* ---- interview confirmations (2026-12-01): the email, the invite, the send (header above) ---- */
const HR_MAIL_SIGN = 'Peak Pickleball';
const HR_SUBJ = 'Interview at Peak Pickleball';   /* in every subject: how their answers are known (hrMailMatch) */
/** the switch: on unless desk-settings.json "hiring": {"mail": false} */
function hrMailOn(): bool { return (jread('desk-settings.json', [])['hiring']['mail'] ?? true) !== false; }
/** who a candidate's reply goes to: the booker's own reply address, else Brandon Long's, else nobody (it comes to Peak Partnerships) */
function hrReplyTo(string $by): array {
    if (!function_exists('dmMine')) return ['email' => '', 'name' => ''];
    foreach ([$by, HR_WHO] as $n) { if ($n === '') continue; $e = strtolower(trim(dmMine($n)['replyto'])); if ($e !== '' && filter_var($e, FILTER_VALIDATE_EMAIL)) return ['email' => $e, 'name' => $n]; }
    return ['email' => '', 'name' => ''];
}
/** what the page needs: on, can it send now, from, where replies go for this person's bookings */
function hrMailOut(string $me): array {
    $o = ['on' => hrMailOn(), 'from' => TM_ORGANIZER_HR, 'ready' => true, 'why' => '', 'replyTo' => hrReplyTo($me)['email']];
    if (function_exists('tmMailbox')) { $mb = tmMailbox(); $o['ready'] = $mb['ok']; $o['why'] = $mb['why']; if ($mb['email'] !== '') $o['from'] = $mb['email']; }
    return $o;
}
const TM_ORGANIZER_HR = 'partnerships@peakpickleball.us';
/** the email for one version of an interview: subject, text, html, ics, ref, moved */
function hrCompose(array $c, array $i, bool $cancel, string $organizer): array {
    $ts = (int) strtotime($i['date'] . ' ' . $i['time']); $seq = (int) ($i['seq'] ?? 0); $moved = !$cancel && $seq > 0;
    $day = date('l, F j', $ts) . (date('Y', $ts) !== date('Y') ? ', ' . date('Y', $ts) : ''); $time = date('g:i a', $ts);
    $first = tmFirst((string) ($c['name'] ?? ''), (string) ($c['email'] ?? '')); $who = (string) $i['who']; $wf = explode(' ', $who)[0];
    $mins = (int) $i['mins']; $len = tmLen($mins); $role = (string) (($c['role'] ?? '') !== '' ? $c['role'] : HR_ROLE);
    $phone = trim((string) ($c['phone'] ?? '')); $link = (string) ($i['link'] ?? '');
    $where = match ((string) $i['place']) {
        'phone' => 'Where: by phone. ' . $wf . ' will call you at ' . ($phone !== '' ? $phone : 'the number you gave us') . '.',
        'video' => 'Where: by video call. ' . ($link !== '' ? 'Join here: ' . $link : 'The link to join will come before the interview.'),
        'frc' => 'Where: ' . HR_FRC_ADDRESS . "\nWhen you arrive: check in at the front desk and have a seat in the common area. " . $wf . ' will come out to greet you.',
        default => 'Where: ' . TM_ADDRESS . "\nEntrance: from the parking lot off Jamboree Drive. We're connected to Chapel Hills Mall, but there is no way in from inside the mall.",
    };
    $subject = ($cancel ? 'Cancelled: ' : ($moved ? 'Updated: ' : '')) . HR_SUBJ . ', ' . $day . ' at ' . $time;
    if ($cancel) $text = "Hi " . $first . ",\n\nYour interview with Peak Pickleball on " . $day . " at " . $time . " Mountain time is cancelled, and the calendar invite is withdrawn.\n\n"
        . "If you have any questions, reply to this email or call Peak at " . TM_PHONE . ".\n\nThanks,\n" . HR_MAIL_SIGN;
    else $text = "Hi " . $first . ",\n\n" . ($moved ? "Your interview with Peak Pickleball has changed. The new details are below, and the calendar invite is updated." : "This confirms your interview with Peak Pickleball.")
        . "\n\nRole: " . $role . "\nWhen: " . $day . ", " . $time . " Mountain time (" . $len . ")\nWith: " . $who . "\n" . $where
        . "\n\nPlease confirm you're coming: " . hrConfUrl($i)
        . "\n\nAdd it to your calendar:\nGoogle Calendar: " . hrGoogleUrl($c, $i) . "\nApple or Outlook: " . hrIcsUrl($i)
        . "\n\nA calendar invite is attached too. If you need a different time, reply to this email or call Peak at " . TM_PHONE . ".\n\nThanks,\n" . HR_MAIL_SIGN;
    $ref = 'iv-' . preg_replace('/[^a-z0-9]/', '', (string) $i['iid']) . '-' . $seq . '-' . ($cancel ? 'c' : 'r');
    return ['subject' => clean($subject, 200), 'text' => $text, 'html' => $cancel ? tmHtml($text) : hrHtml($text, $c, $i), 'ics' => hrIcs($c, $i, $cancel, $organizer, $wf), 'ref' => $ref, 'moved' => $moved, 'seq' => $seq, 'method' => $cancel ? 'CANCEL' : 'REQUEST'];
}
/* 29 Dec 2026 (Cai, via Matthew: "add a 'add to calendar' option in the confirmation emails ... and add a 'click here to confirm' in the
   confirmation email that marks them as confirmed in the calendar as well"): three links in every confirmation and update, on Peak's own link
   address (bkBase, links.peakpickleball.us/book/): Click here to confirm (a page with one button; only the button, a POST, confirms, so a mail
   scanner opening the link confirms nothing), Google Calendar (a ready event) and Apple or Outlook (the .ics). The confirm link carries the
   invite's version: after a move the old link says the time changed. A confirmation is an ivconf row; it shows as Confirmed on the calendar
   and in Hiring, like an Accepted invite, and tells the hiring people (alertNew). */
function hrConfSig(string $iid, int $seq): string { return bkSig('ivc|' . $iid . '|' . $seq, 12); }
function hrConfUrl(array $i): string { $iid = (string) $i['iid']; $seq = (int) ($i['seq'] ?? 0); return bkBase() . '?ivc=' . $iid . '-' . $seq . '-' . hrConfSig($iid, $seq); }
function hrIcsUrl(array $i): string { $iid = (string) $i['iid']; return bkBase() . '?ivics=' . $iid . '-' . bkSig('ivics|' . $iid, 12); }
function hrGoogleUrl(array $c, array $i): string {
    $st = new DateTime($i['date'] . ' ' . $i['time'], new DateTimeZone('America/Denver')); $en = (clone $st)->modify('+' . max(15, (int) $i['mins']) . ' minutes');
    $wf = explode(' ', (string) $i['who'])[0];
    $loc = match ((string) $i['place']) { 'phone' => 'Phone call (' . $wf . ' calls you)', 'video' => (string) ($i['link'] ?? '') !== '' ? (string) $i['link'] : 'Video call', 'frc' => HR_FRC_ADDRESS, default => TM_ADDRESS };
    $det = 'Role: ' . (($c['role'] ?? '') !== '' ? $c['role'] : HR_ROLE) . "\nWith: " . $i['who'] . "\n"
        . ((string) $i['place'] === 'frc' ? 'Check in at the front desk and have a seat in the common area; ' . $wf . " will come out to greet you.\n" : '')
        . ((string) $i['place'] === 'peak' ? "Entrance: from the parking lot off Jamboree Drive.\n" : '') . 'Peak: ' . TM_PHONE;
    return 'https://calendar.google.com/calendar/render?' . http_build_query(['action' => 'TEMPLATE', 'text' => 'Interview with Peak Pickleball (' . $i['who'] . ')',
        'dates' => $st->format('Ymd\THis') . '/' . $en->format('Ymd\THis'), 'ctz' => 'America/Denver', 'details' => $det, 'location' => $loc], '', '&', PHP_QUERY_RFC3986);
}
/** the email's HTML: the text, with the three links as a button and two plain links */
function hrHtml(string $text, array $c, array $i): string {
    $e = fn(string $s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); $html = tmHtml($text);
    $btn = '<a href="' . $e(hrConfUrl($i)) . '" style="display:inline-block;background:#1f6f4a;color:#ffffff;text-decoration:none;font-weight:bold;padding:9px 18px;border-radius:6px">Click here to confirm</a>';
    $html = str_replace($e("Please confirm you're coming: " . hrConfUrl($i)), "Please confirm you're coming:<br>\n" . $btn, $html);
    $html = str_replace($e(hrGoogleUrl($c, $i)), '<a href="' . $e(hrGoogleUrl($c, $i)) . '">Add to Google Calendar</a>', $html);
    $html = str_replace($e(hrIcsUrl($i)), '<a href="' . $e(hrIcsUrl($i)) . '">Add to Apple or Outlook calendar</a>', $html);
    return $html;
}
/** the public page's side: the interview a confirm link names, if the link is good: ['i' => interview, 'c' => candidate, 'cur' => still this version] or null */
function hrConfOpen(string $code): ?array {
    if (!preg_match('/^([0-9a-f]{10})-(\d{1,4})-([0-9a-f]{12})$/', $code, $m) || !hash_equals(hrConfSig($m[1], (int) $m[2]), $m[3])) return null;
    $S = hrState(); $i = $S['iv'][$m[1]] ?? null; if (!$i) return null; $c = $S['c'][$i['id']] ?? null; if (!$c) return null;
    return ['i' => $i, 'c' => $c, 'cur' => (int) $i['seq'] === (int) $m[2] && empty($i['off'])];
}
/** they pressed Confirm: an ivconf row (once per version) and a heads-up to the hiring people */
function hrConfirm(array $o): bool {
    $i = $o['i']; if (!$o['cur']) return false;
    if (is_array($i['rsvp'] ?? null) && ($i['rsvp']['r'] ?? '') === 'confirmed') return true;
    withLock(fn() => hrAdd([['t' => 'ivconf', 'iid' => (string) $i['iid'], 'id' => (string) $i['id'], 'seq' => (int) $i['seq'], 'by' => 'the candidate (confirm link)', 'at' => time()]]));
    if (function_exists('alertNew') && function_exists('alRecipients')) {
        try { alertNew('hrc:' . $i['iid'] . ':' . $i['seq'], 'inbox', trim((string) ($o['c']['name'] ?? 'A candidate')) . ' confirmed their interview', './#sponsor/more/hiring', array_values(array_intersect(alRecipients('any', ''), hrPeople()))); }
        catch (Throwable $e) { error_log('peak desk alert: ' . $e->getMessage()); }
    }
    return true;
}
function hrUid(string $iid): string { return 'peak-interview-' . preg_replace('/[^a-z0-9]/', '', $iid) . '@peakpickleball.us'; }
/** the calendar invite: one UID per interview, SEQUENCE per version, local times in America/Denver */
function hrIcs(array $c, array $i, bool $cancel, string $organizer, string $wf): string {
    $st = new DateTime($i['date'] . ' ' . $i['time'], new DateTimeZone('America/Denver')); $en = (clone $st)->modify('+' . max(15, (int) $i['mins']) . ' minutes');
    $to = strtolower((string) ($c['email'] ?? '')); $cn = trim((string) ($c['name'] ?? '')); $q = fn(string $s) => '"' . str_replace(['"', "\r", "\n", ';', ':'], '', $s) . '"';
    $loc = match ((string) $i['place']) { 'phone' => 'Phone call (' . $wf . ' calls you)', 'video' => (string) ($i['link'] ?? '') !== '' ? (string) $i['link'] : 'Video call', 'frc' => HR_FRC_ADDRESS, default => TM_ADDRESS };
    $L = ['BEGIN:VCALENDAR', 'PRODID:-//Peak Pickleball//Peak desk//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'METHOD:' . ($cancel ? 'CANCEL' : 'REQUEST')];
    array_push($L, ...TM_VTZ);
    array_push($L, 'BEGIN:VEVENT', 'UID:' . hrUid((string) $i['iid']), 'DTSTAMP:' . gmdate('Ymd\THis\Z'), 'SEQUENCE:' . (int) ($i['seq'] ?? 0),
        'DTSTART;TZID=America/Denver:' . $st->format('Ymd\THis'), 'DTEND;TZID=America/Denver:' . $en->format('Ymd\THis'),
        'SUMMARY:' . icsEsc('Interview with Peak Pickleball (' . $i['who'] . ')'), 'LOCATION:' . icsEsc($loc),
        'DESCRIPTION:' . icsEsc(($cancel ? "This interview is cancelled.\n" : '') . 'Role: ' . (($c['role'] ?? '') !== '' ? $c['role'] : HR_ROLE) . "\nWith: " . $i['who'] . "\n"
            . ((string) $i['place'] === 'peak' ? "Entrance: from the parking lot off Jamboree Drive (no way in from inside Chapel Hills Mall).\n" : '')
            . ((string) $i['place'] === 'frc' ? "Check in at the front desk and have a seat in the common area; " . $wf . " will come out to greet you.\n" : '') . 'Peak: ' . TM_PHONE . "\nTo change it, reply to the email this came with."),
        'ORGANIZER;CN=' . $q(HR_MAIL_SIGN) . ':mailto:' . $organizer,
        'ATTENDEE;CN=' . $q($cn !== '' ? $cn : $to) . ';ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:' . $to,
        'STATUS:' . ($cancel ? 'CANCELLED' : 'CONFIRMED'), 'TRANSP:OPAQUE', 'END:VEVENT', 'END:VCALENDAR');
    return implode("\r\n", array_map('icsFold', $L)) . "\r\n";
}
/** where an interview's email stands, for the page: s = sent | failed | stale | none | blocked, the words, and whether it can be sent now */
function hrMailState(array $i, array $c): array {
    $im = $i['im'] ?? null; $seq = (int) $i['seq']; $off = !empty($i['off']); $em = (string) ($c['email'] ?? '');
    $cur = is_array($im) && $im['seq'] === $seq && $im['method'] === ($off ? 'CANCEL' : 'REQUEST');
    $day = fn(int $at) => date('M j, g:i a', $at);
    $o = function (string $s, string $t, bool $can = false) use ($i) { return ['s' => $s, 'text' => $t, 'can' => $can] + (is_array($i['rsvp'] ?? null) ? ['rsvp' => $i['rsvp']['r'], 'rsvpAt' => $i['rsvp']['at']] : []); };
    $live = !$off && $i['out'] === '' && $i['date'] >= date('Y-m-d');
    if ($cur && $im['ok']) return $o('sent', ($off ? 'Cancellation sent to ' : ($seq > 0 ? 'Updated invite sent to ' : 'Confirmation sent to ')) . $im['to'] . ', ' . $day($im['at']) . ' (' . explode(' ', $im['by'])[0] . ')');
    if ($cur) return $o(in_array($im['kind'], ['noemail', 'dnc'], true) ? 'blocked' : 'failed', ($off ? 'Cancellation' : 'Confirmation') . ' not sent: ' . $im['why'], $im['kind'] !== 'noemail' && ($off || $live));
    if ($off) return isset($i['imSent']) ? $o('failed', 'Cancellation not sent yet', true) : $o('none', '');
    if (isset($i['imSent'])) return $o('stale', 'Changed since the invite went out: the new details have not been sent to ' . $em, $live && $em !== '');
    if (!$live) return $o('none', '');
    if ($em === '') return $o('none', 'No email for them, so no confirmation went out');
    return $o('none', $i['mail'] ? 'Confirmation not sent yet' : 'No confirmation email sent', true);
}
/** after a booking, a move or a Retry: send the interview's current version (or its cancellation). Never throws */
function hrMailAfter(string $iid, bool $cancel, string $me): array {
    if (defined('DESK_VIA')) return ['state' => 'none', 'why' => 'not sent from here', 'to' => ''];
    return hrMailSend($iid, $me, $cancel);
}
/** a cancelled interview: the cancellation, only when an invite had gone out */
function hrMailCancel(string $iid, string $me): array {
    if (defined('DESK_VIA')) return ['state' => 'none', 'why' => 'not sent from here', 'to' => ''];
    $i = hrState()['iv'][$iid] ?? null;
    if (!$i || empty($i['off']) || !isset($i['imSent'])) return ['state' => 'none', 'why' => 'no invite had gone out', 'to' => ''];
    return hrMailSend($iid, $me, true);
}
function hrMailSend(string $iid, string $me, bool $cancel): array {
    try {
        if (!hrMailOn()) return ['state' => 'off', 'why' => 'interview emails are off', 'to' => ''];
        $S = hrState(); $i = $S['iv'][$iid] ?? null; if (!$i) return ['state' => 'failed', 'why' => 'no such interview', 'to' => ''];
        $c = $S['c'][$i['id']] ?? null; if (!$c) return ['state' => 'failed', 'why' => 'no such candidate', 'to' => ''];
        $to = strtolower(trim((string) ($c['email'] ?? ''))); $seq = (int) $i['seq']; $method = $cancel ? 'CANCEL' : 'REQUEST';
        $im = $i['im']; if (is_array($im) && $im['ok'] && $im['seq'] === $seq && $im['method'] === $method) return ['state' => 'dup', 'why' => 'it already went', 'to' => $im['to']];
        $row = fn(array $x) => ['t' => 'ivmail', 'iid' => $iid, 'id' => (string) $i['id'], 'seq' => $seq, 'method' => $method, 'to' => $to, 'by' => $me, 'at' => time()] + $x;
        $put = fn(array $x) => withLock(fn() => hrAdd([$row($x)]));
        if ($to === '') { $put(['ok' => false, 'kind' => 'noemail', 'why' => 'no email for this candidate']); return ['state' => 'blocked', 'why' => 'no email for this candidate', 'to' => '']; }
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) { $put(['ok' => false, 'kind' => 'noemail', 'why' => $to . ' does not look like an email']); return ['state' => 'blocked', 'why' => $to . ' does not look like an email', 'to' => $to]; }
        $l = tmLoad(); if ($l !== '') { $put(['ok' => false, 'kind' => 'mailer', 'why' => $l]); return ['state' => 'failed', 'why' => $l, 'to' => $to]; }
        /* the sender's do-not-email list (unsubscribed, STOP, bounced, added by hand) stops this too; unreadable = no */
        $no = function_exists('pmNoEmail') ? pmNoEmail($to) : 'The do-not-email list could not be read: no email sent';
        if ($no !== '') { $put(['ok' => false, 'kind' => 'dnc', 'why' => $no]); return ['state' => 'blocked', 'why' => $no, 'to' => $to]; }
        $mb = tmMailbox(); if (!$mb['ok']) { $put(['ok' => false, 'kind' => 'mailer', 'why' => $mb['why']]); return ['state' => 'failed', 'why' => $mb['why'], 'to' => $to]; }
        $m = hrCompose($c, $i, $cancel, $mb['email']); $rt = hrReplyTo((string) $i['by']);
        $x = hrSendOut(['ref' => $m['ref'], 'to' => $to, 'name' => (string) $c['name'], 'subject' => $m['subject'], 'text' => $m['text'], 'html' => $m['html'], 'ics' => $m['ics'], 'method' => $method,
            'seq' => $seq, 'iid' => $iid, 'by' => $me, 'replyTo' => $rt['email'], 'replyName' => $rt['name']]);
        if (empty($x['ok'])) { $put(['ok' => false, 'kind' => (string) ($x['kind'] ?? 'other'), 'why' => (string) ($x['why'] ?? 'it did not send'), 'ref' => $m['ref']]); return ['state' => 'failed', 'why' => (string) ($x['why'] ?? 'it did not send'), 'to' => $to]; }
        $put(['ok' => true, 'ref' => $m['ref'], 'subject' => $m['subject']] + ($rt['email'] !== '' ? ['replyTo' => $rt['email']] : []) + (!empty($x['dup']) ? ['dup' => true] : []));
        return ['state' => !empty($x['dup']) ? 'dup' : 'sent', 'why' => '', 'to' => $to];
    } catch (Throwable $e) {
        error_log('peak desk interview mail: ' . $e->getMessage() . ' @' . $e->getLine());
        return ['state' => 'failed', 'why' => 'the desk hit a problem sending it', 'to' => ''];
    }
}
/** one interview email through the Peak email sender's mailbox: its From, its MIME (pmTourMime, with a Reply-To line), its last-gate
    do-not-email check (pmSendOne), its tour lock and its log (an ivmail row; a ref that already went is not sent again). Never throws. */
function hrSendOut(array $m): array {
    try {
        $ref = (string) $m['ref']; $to = strtolower(trim((string) $m['to']));
        if (!preg_match('/^iv-[a-z0-9]{4,20}-\d{1,4}-[rc]$/', $ref)) return ['ok' => false, 'kind' => 'other', 'why' => 'no reference for this email'];
        $lk = @fopen(pmData() . '/tour.lock', 'c'); if ($lk) flock($lk, LOCK_EX);
        try {
            foreach (pmRows() as $r) if (($r['t'] ?? '') === 'ivmail' && ($r['ref'] ?? '') === $ref && !empty($r['ok'])) return ['ok' => true, 'dup' => true];
            $F = pmFrom(); $head = pmFromHead($F);
            $rt = strtolower(trim((string) ($m['replyTo'] ?? ''))); $rn = trim(str_replace(['"', '\\', "\r", "\n", '<', '>'], '', (string) ($m['replyName'] ?? '')));
            if ($rt !== '' && filter_var($rt, FILTER_VALIDATE_EMAIL)) $head .= 'Reply-To: ' . ($rn !== '' ? (preg_match('/[\x80-\xFF]/', $rn) ? '=?UTF-8?B?' . base64_encode($rn) . '?=' : '"' . $rn . '"') . ' ' : '') . '<' . $rt . ">\r\n";
            $x = pmSendOne(['to' => $to, 'mime' => pmTourMime(['to' => $to, 'name' => (string) ($m['name'] ?? ''), 'fromHead' => $head, 'subject' => (string) $m['subject'], 'text' => (string) $m['text'], 'html' => (string) $m['html'], 'ics' => (string) $m['ics'], 'method' => (string) $m['method']])], null, $F);
            $row = ['t' => 'ivmail', 'ref' => $ref, 'to' => $to, 'from' => $F['email'], 'method' => (string) $m['method'], 'seq' => (int) $m['seq'], 'iid' => (string) $m['iid'], 'by' => pmClean($m['by'] ?? '', 60), 'subject' => pmClean($m['subject'] ?? '', 160), 'ok' => !empty($x['ok'])];
            if (empty($x['ok'])) { $row['kind'] = (string) ($x['kind'] ?? 'other'); $row['why'] = mb_substr((string) ($x['why'] ?? ''), 0, 200); }
            pmLog($row);
            if (!empty($x['ok'])) return ['ok' => true, 'dup' => false];
            return ['ok' => false, 'kind' => $row['kind'], 'why' => function_exists('pmWhyText') ? pmWhyText($row['kind'], $row['why']) : $row['why']];
        } finally { if ($lk) { flock($lk, LOCK_UN); fclose($lk); } }
    } catch (Throwable $e) { return ['ok' => false, 'kind' => 'other', 'why' => mb_substr($e->getMessage(), 0, 160)]; }
}
/** Preview the email (nothing is sent): the candidate and the interview as typed in the form */
function hrPreview(array $b, string $me): array {
    $S = hrState(); $c = $S['c'][(string) ($b['id'] ?? '')] ?? null;
    if (!$c && (string) ($b['id'] ?? '') === '' && array_key_exists('name', $b)) $c = hrFields(['name' => (string) $b['name'] !== '' ? $b['name'] : 'them', 'email' => $b['email'] ?? '', 'phone' => $b['phone'] ?? '', 'role' => $b['role'] ?? ''], true);   /* 10 Dec .8: the Tours calendar's Interview form, before the candidate exists */
    if (!$c) fail('No such candidate.', 404);
    $cur = isset($b['iid']) ? ($S['iv'][(string) $b['iid']] ?? null) : null; $f = hrIvFields($b, $cur);
    $i = ['iid' => (string) ($cur['iid'] ?? 'preview'), 'seq' => $cur ? (int) $cur['seq'] + (isset($cur['imSent']) ? 1 : 0) : 0] + $f;
    $from = TM_ORGANIZER_HR; if (function_exists('tmLoad') && tmLoad() === '') { $x = tmMailbox(); if ($x['email'] !== '') $from = $x['email']; }
    $m = hrCompose($c, $i, false, $from); $to = strtolower(trim((string) ($c['email'] ?? '')));
    $can = $to === '' ? 'there is no email for them' : (function_exists('tmLoad') && tmLoad() === '' && function_exists('pmNoEmail') ? pmNoEmail($to) : '');
    return ['ok' => true, 'to' => $to, 'from' => $from, 'replyTo' => hrReplyTo((string) ($cur['by'] ?? $me))['email'], 'subject' => $m['subject'], 'text' => $m['text'], 'on' => hrMailOn(), 'can' => $can];
}

/* ---- their answers (2026-12-01): kept here, never on the shared Inbox ---- */
/** is this email about Hiring: ['id' => candidate id ('' when only its subject says so), 'iid' => the interview ('' when unknown)], or null */
function hrMailMatch(string $from, string $subject, string $text): ?array {
    $from = strtolower(trim($from)); $S = hrState(); $iid = ''; $cid = '';
    if (preg_match('/peak-interview-([0-9a-f]{10})@peakpickleball\.us/i', $subject . ' ' . $text, $m)) $iid = strtolower($m[1]);
    $subj = stripos($subject, HR_SUBJ) !== false || (bool) preg_match('/\binterview with peak pickleball\b/i', $subject);
    if ($iid !== '' && isset($S['iv'][$iid])) $cid = (string) $S['iv'][$iid]['id'];
    $pick = function (callable $hit) use ($S): string { $best = null; foreach ($S['c'] as $c) if ($hit($c) && (!$best || [empty($c['off']) ? 1 : 0, $c['at']] > [empty($best['off']) ? 1 : 0, $best['at']])) $best = $c; return $best ? (string) $best['id'] : ''; };
    if ($cid === '' && $from !== '') $cid = $pick(fn($c) => strtolower(trim((string) ($c['email'] ?? ''))) === $from);
    if ($cid === '' && $subj) { $low = strtolower($text); $cid = $pick(fn($c) => ($e = strtolower(trim((string) ($c['email'] ?? '')))) !== '' && str_contains($low, $e)); }   /* a bounce names them */
    if ($cid === '' && $iid === '' && !$subj) return null;
    if ($iid === '' && $cid !== '') {   /* their interview the invite went out for, the newest */
        $best = null; foreach ($S['iv'] as $i) if ($i['id'] === $cid && (isset($i['imSent']) || isset($i['imCx'])) && (!$best || (int) ($i['im']['at'] ?? 0) >= (int) ($best['im']['at'] ?? 0))) $best = $i;
        if ($best) $iid = (string) $best['iid'];
    }
    return ['id' => $cid, 'iid' => isset($S['iv'][$iid]) ? $iid : ''];
}
/** the desk's Inbox door (deskInboxIn) asks first: true when the email is Hiring's, written here, and must not go on the shared Inbox */
function hrMailIn(array $m): bool {
    try { $hit = hrMailMatch((string) ($m['from'] ?? ''), (string) ($m['subject'] ?? ''), (string) ($m['text'] ?? '')); }
    catch (Throwable $e) { error_log('peak desk hiring mail match: ' . $e->getMessage()); return false; }
    if (!$hit) return false;
    try {
        $key = substr(sha1('hm|' . strtolower((string) (($m['imid'] ?? '') !== '' ? $m['imid'] : ($m['mid'] ?? '')))), 0, 12);
        foreach (hrRows() as $r) if (($r['t'] ?? '') === 'hmail' && ($r['k'] ?? '') === $key) return true;
        $subject = clean($m['subject'] ?? '', 200); $rsvp = '';
        if (preg_match('/^\s*(accepted|declined|tentative(?:ly accepted)?)\s*:/i', $subject, $mm)) $rsvp = stripos($mm[1], 'tent') === 0 ? 'tentative' : strtolower($mm[1]);
        $kind = $rsvp !== '' ? 'rsvp' : (($m['cat'] ?? '') === 'other' ? (clean($m['why'] ?? '', 40) ?: 'other') : 'mail');
        $text = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', str_replace("\r", '', (string) ($m['text'] ?? '')));
        $att = []; foreach ((array) ($m['att'] ?? []) as $a) if (is_array($a) && count($att) < 12) $att[] = clean($a['name'] ?? 'attachment', 120);
        hrAdd([['t' => 'hmail', 'k' => $key, 'id' => $hit['id'], 'iid' => $hit['iid'], 'from' => strtolower(clean($m['from'] ?? '', 160)), 'name' => clean($m['name'] ?? '', 80), 'subject' => $subject,
            'text' => mb_substr(trim($text), 0, 3200), 'att' => $att, 'rsvp' => $rsvp, 'kind' => $kind, 'mid' => clean($m['mid'] ?? '', 400), 'imid' => clean($m['imid'] ?? '', 300), 'mb' => strtolower(clean($m['mb'] ?? '', 160)),
            'at' => (int) ($m['at'] ?? 0) ?: time(), 'seen' => time()]]);
        if (empty($m['quiet']) && in_array($kind, ['mail', 'rsvp'], true) && function_exists('alertNew') && function_exists('alRecipients')) {
            try { alertNew('hr:' . $key, 'inbox', $rsvp !== '' ? 'A candidate answered their interview invite' : 'A candidate emailed about their interview', './#sponsor/more/hiring', array_values(array_intersect(alRecipients('any', ''), hrPeople()))); }
            catch (Throwable $e) { error_log('peak desk alert: ' . $e->getMessage()); }
        }
    } catch (Throwable $e) { error_log('peak desk hiring mail: ' . $e->getMessage()); }   /* matched: kept off the shared Inbox even if it could not be written here (it stays in the mailbox) */
    return true;
}
