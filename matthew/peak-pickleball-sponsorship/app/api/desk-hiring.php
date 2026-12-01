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
   - Nothing here emails, texts or calls anyone, and nothing is looked up about a candidate.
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
const HR_PLACES = ['peak' => 'At Peak', 'phone' => 'By phone', 'video' => 'By video'];
const HR_ROLE = 'Appointment setter';
const HR_WHO = 'Brandon Long';   /* who interviews unless someone else is picked */
const HR_MINS = [15, 20, 30, 45, 60, 90];
const HR_PEOPLE = ['Matthew Sharpe', 'Brandon Long', 'Cai Silva'];   /* who sees Hiring (Matthew, 1 Dec); desk-settings.json "hiring.people" overrides */
/** the people who see Hiring: the setting on the server when there is one, else HR_PEOPLE */
function hrPeople(): array {
    $s = jread('desk-settings.json', [])['hiring']['people'] ?? null;
    $L = is_array($s) ? array_values(array_filter(array_map(fn($x) => clean($x, 60), $s), fn($x) => $x !== '')) : HR_PEOPLE;
    return $L;
}
/** may this person see and work Hiring: named in the setting, a seller or an admin, never the read-only check account */
function hrMay(string $me, string $role): bool { return $me !== 'Claude Check' && in_array($role, ['admin', 'seller'], true) && in_array($me, hrPeople(), true); }
const HR_ACTIONS = ['hireadd', 'hireedit', 'hirest', 'hiredel', 'ivbook', 'ivmove', 'ivoff', 'ivout'];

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
    $C = []; $I = [];
    foreach (hrRows() as $r) {
        $t = (string) ($r['t'] ?? ''); $id = (string) ($r['id'] ?? ''); $by = (string) ($r['by'] ?? ''); $at = (int) ($r['at'] ?? 0);
        if ($t === 'hire') { $C[$id] = (array) ($r['c'] ?? []) + ['id' => $id, 'next' => '', 'st' => 'new', 'stAt' => $at, 'off' => null, 'by' => $by, 'at' => $at, 'hist' => [['st' => 'new', 'by' => $by, 'at' => $at]]]; $C[$id]['id'] = $id; if (!empty($r['via'])) $C[$id]['via'] = (string) $r['via']; continue; }
        if ($t === 'hireedit' && isset($C[$id])) { foreach ((array) ($r['c'] ?? []) as $k => $v) $C[$id][$k] = $v; $C[$id]['ed'] = ['by' => $by, 'at' => $at]; continue; }
        if ($t === 'hirest' && isset($C[$id])) { $C[$id]['st'] = (string) $r['st']; $C[$id]['stAt'] = $at; $C[$id]['hist'][] = ['st' => (string) $r['st'], 'by' => $by, 'at' => $at] + (($r['note'] ?? '') !== '' ? ['note' => (string) $r['note']] : []); continue; }
        if ($t === 'hiredel' && isset($C[$id])) { $C[$id]['off'] = !empty($r['on']) ? ['by' => $by, 'at' => $at] : null; continue; }
        $iid = (string) ($r['iid'] ?? '');
        if ($t === 'iv') { $I[$iid] = ['iid' => $iid, 'id' => $id, 'date' => (string) $r['date'], 'time' => (string) $r['time'], 'mins' => (int) $r['mins'], 'who' => (string) $r['who'], 'place' => (string) $r['place'], 'note' => (string) ($r['note'] ?? ''), 'by' => $by, 'at' => $at, 'off' => null, 'out' => '', 'outNote' => ''] + (!empty($r['via']) ? ['via' => (string) $r['via']] : []); continue; }
        if (!isset($I[$iid])) continue;
        if ($t === 'ivmove') { foreach (['date', 'time', 'mins', 'who', 'place', 'note'] as $k) if (array_key_exists($k, $r)) $I[$iid][$k] = $k === 'mins' ? (int) $r[$k] : (string) $r[$k]; $I[$iid]['moved'] = ['by' => $by, 'at' => $at]; }
        elseif ($t === 'ivoff') $I[$iid]['off'] = ['by' => $by, 'at' => $at];
        elseif ($t === 'ivout') { $I[$iid]['out'] = (string) $r['out']; $I[$iid]['outNote'] = (string) ($r['note'] ?? ''); $I[$iid]['outBy'] = ['by' => $by, 'at' => $at]; }
    }
    return ['c' => $C, 'iv' => $I];
}
/** every interview that is not cancelled, for the calendar, the booking schedule and the calendar feed */
function hrInterviews(): array { return array_values(array_filter(hrState()['iv'], fn($i) => empty($i['off']))); }
/** what the page gets (sellers and admins): every candidate (removed ones too, marked off) and every interview, cancelled ones kept */
function hrOut(): array {
    $S = hrState(); $C = array_values($S['c']); usort($C, fn($a, $b) => $b['at'] <=> $a['at']);
    $I = array_values($S['iv']); usort($I, fn($a, $b) => strcmp($a['date'] . $a['time'], $b['date'] . $b['time']));
    return ['cands' => $C, 'ivs' => $I, 'st' => HR_ST, 'places' => HR_PLACES, 'role' => HR_ROLE, 'who' => in_array(HR_WHO, hrWhoList(), true) ? HR_WHO : (hrWhoList()[0] ?? ''), 'whoList' => hrWhoList(), 'mins' => HR_MINS];
}
/** who can interview: the desk's sellers and admins who see Hiring */
function hrWhoList(): array { return array_values(array_intersect(owners('sponsor'), hrPeople())); }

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
    $pl = (string) ($b['place'] ?? $cur['place'] ?? 'peak'); if (!isset(HR_PLACES[$pl])) fail('Pick where: at Peak, by phone or by video.');
    return ['date' => $d, 'time' => $t, 'mins' => $m, 'who' => $who, 'place' => $pl, 'note' => clean($b['note'] ?? $cur['note'] ?? '', 400)];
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
                if ($on) foreach ($S['iv'] as $i) if ($i['id'] === $id && empty($i['off']) && $i['out'] === '' && $i['date'] >= date('Y-m-d')) $rows[] = ['t' => 'ivoff', 'iid' => $i['iid'], 'id' => $id, 'by' => $ME, 'at' => $now];
                break;
            case 'ivbook':
                $c = hrNeed($S, $id); if (!empty($c['off'])) fail('That candidate was removed. Bring them back first.', 409);
                $f = hrIvFields($body); if ($f['date'] < date('Y-m-d')) fail('That day has passed.');
                if ($x = hrClash($f)) fail(explode(' ', $f['who'])[0] . ' already has an interview at ' . date('g:i a', (int) strtotime($x['date'] . ' ' . $x['time'])) . ' that day.', 409);
                $iid = bin2hex(random_bytes(5)); $rows[] = ['t' => 'iv', 'iid' => $iid, 'id' => $id] + $f + ['by' => $ME, 'at' => $now] + $via;
                if ($c['st'] !== 'booked') $rows[] = $stRow($id, 'booked');
                $out['iid'] = $iid; $out['warn'] = hrTourWarn($f); break;
            case 'ivmove':
                $i = hrNeedIv($S, (string) ($body['iid'] ?? '')); $f = hrIvFields($body, $i);
                if ($f['date'] < date('Y-m-d')) fail('That day has passed.');
                if ($x = hrClash($f, $i['iid'])) fail(explode(' ', $f['who'])[0] . ' already has an interview at ' . date('g:i a', (int) strtotime($x['date'] . ' ' . $x['time'])) . ' that day.', 409);
                $rows[] = ['t' => 'ivmove', 'iid' => $i['iid'], 'id' => $i['id']] + $f + ['by' => $ME, 'at' => $now] + $via; $out['warn'] = hrTourWarn($f); break;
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
            default: fail('Unknown action.', 404);
        }
        if ($rows) hrAdd($rows);
        return $out;
    });
    return $res;
}
