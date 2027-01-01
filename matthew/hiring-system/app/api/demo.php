<?php
/* Hiring desk: demo mode (7 Dec 2026; Matthew: "a slider that switches in demo mode, and the demo mode has a bunch of made up people and
 * applicants"). SPEC: matthew/hiring-system/SPEC.md, "Demo mode". Required by hire.php; never opened on its own (404).
 *
 * The demo store is DATA_DIR/demo/ (its own hire.sqlite, files/, mail/, audit.log, outbox.log); lib.php chooses it per request. This file:
 *   demoPerson()   the signed-in person's account in the demo store (same name and email, owner there too if owner here; their roles here
 *                  given in every demo location). Made again by itself after a reset, so a demo session survives one.
 *   demoReset()    empties the demo store and fills it again from the seed (deterministic: the same seed and the same "now" give the same
 *                  rows; dates are relative to today). One transaction, so a screen open meanwhile sees the old or the new, never half.
 *   demoSamples()  made-up job-board emails, resumes and a CSV, for trying the intake screens in demo.
 * Everything here is invented: names from two lists of common first and last names put together, 555-01xx numbers, example.com and
 * example.net addresses, made-up street addresses. No data from any other product. Nothing is sent: the outbox rows are "held", as in real. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const DEMO_SEED = 20261207;
const DEMO_BAND = 'Demo: made-up data. Nothing here is real.';

/* ---- the person in demo ---- */
function demoPerson(array $m, bool $sync = false): array {
    if (!isDemo()) throw new LogicException('demoPerson outside demo');
    $owner = !empty($m['owner']) ? 1 : 0; $name = oneLine($m['name'] ?? '', 80); $email = normEmail((string) ($m['email'] ?? ''));
    if ($email === '') fail('Signed out.', 401);
    $p = one('SELECT * FROM people WHERE email = ?', [$email]);
    if ($p && !$sync && $p['name'] === $name && (int) $p['owner'] === $owner && (int) $p['active'] === 1) return $p;
    return tx(function () use ($m, $owner, $name, $email, $sync) {
        $p = one('SELECT * FROM people WHERE email = ?', [$email]); $new = !$p;
        if ($new) q('INSERT INTO people (name, email, code_hash, owner, at) VALUES (?, ?, ?, ?, ?)', [$name, $email, '', $owner, time()]);
        else q('UPDATE people SET name = ?, owner = ?, active = 1 WHERE id = ?', [$name, $owner, $p['id']]);
        $p = one('SELECT * FROM people WHERE email = ?', [$email]);
        if ($new || $sync) {
            q('DELETE FROM roles WHERE person_id = ?', [$p['id']]);
            if (!$owner) foreach (all('SELECT id FROM locations') as $l) foreach (array_intersect((array) ($m['roles'] ?? []), ROLES) as $r) q('INSERT OR IGNORE INTO roles (person_id, loc_id, role) VALUES (?, ?, ?)', [$p['id'], $l['id'], $r]);
        }
        return $p;
    });
}
function demoSeeded(): bool { return (int) val('SELECT COUNT(*) FROM locations') > 0; }

/* ---- reset ---- */
function rmTree(string $d): void {
    if (!is_dir($d) || is_link($d)) return;
    foreach (scandir($d) ?: [] as $f) { if ($f === '.' || $f === '..') continue; $p = $d . '/' . $f; is_dir($p) && !is_link($p) ? rmTree($p) : @unlink($p); }
    @rmdir($d);
}
function demoReset(int $seed = DEMO_SEED, ?int $now = null, string $base = ''): array {
    if (!isDemo() || dataDir() !== demoDir()) throw new LogicException('demoReset outside demo');
    $now ??= time(); $base = $base !== '' ? $base : (string) kvGet('desk.base', '');
    $out = tx(function () use ($seed, $now, $base) {
        foreach (['people', 'roles', 'sessions', 'tries', 'locations', 'rounds', 'applicants', 'files', 'history', 'calls', 'interviews', 'outbox', 'templates', 'spend', 'mailin', 'booklinks', 'rbatches', 'rqueue', 'qlinks', 'qanswers', 'alerts', 'schedules', 'schedruns', 'inbox'] as $t) q("DELETE FROM $t");
        q("DELETE FROM kv WHERE k <> 'schema.v'");
        if ($base !== '') kvSet('desk.base', $base);
        rmTree(demoDir() . '/files'); rmTree(demoDir() . '/mail');
        foreach (['audit.log', 'outbox.log'] as $f) @unlink(demoDir() . '/' . $f);
        return (new DemoSeed($seed, $now))->run();
    });
    logLine('audit.log', ['at' => time(), 'by' => 'demo reset', 'kind' => 'demo reset', 'seed' => $seed] + $out['totals']);
    return $out;
}

/* ---- the seed ---- */
final class DemoSeed {
    private DateTimeZone $tz; private int $today0; private array $used = []; private array $L = []; private int $phoneN = 0; private array $names = [];
    private array $made = []; private array $count = ['status' => [], 'source' => []]; private int $fileN = 0;
    const FIRST = ['Avery', 'Jordan', 'Maya', 'Elijah', 'Sofia', 'Isaiah', 'Camila', 'Noah', 'Aaliyah', 'Mateo', 'Hannah', 'Darius', 'Lucia', 'Owen', 'Imani', 'Caleb',
        'Grace', 'Andre', 'Valeria', 'Wyatt', 'Nadia', 'Xavier', 'Chloe', 'Malik', 'Brooke', 'Diego', 'Jasmine', 'Logan', 'Zoe', 'Tristan', 'Leah', 'Kofi', 'Paige',
        'Emilio', 'Sienna', 'Rowan', 'Talia', 'Gavin', 'Amara', 'Quinn', 'Marisol', 'Desmond', 'Ivy', 'Cole', 'Renata', 'Jalen', 'Morgan', 'Ezra', 'Keira', 'Felix',
        'Bianca', 'Rhys', 'Anika', 'Tobias', 'Lena', 'Damian', 'Esme', 'Micah', 'Priscilla', 'Hugo', 'Yara', 'Silas', 'Daphne', 'Omar', 'Celeste', 'Bryson', 'Naomi',
        'Joaquin', 'Tamsin', 'Reggie', 'Alana', 'Dominic', 'Juniper', 'Kendrick', 'Mirela', 'Santiago', 'Harper', 'Ronan', 'Selah', 'Tariq'];
    const LAST = ['Alvarez', 'Bennett', 'Castillo', 'Dawson', 'Ellison', 'Fitzgerald', 'Gallagher', 'Holloway', 'Ibarra', 'Jennings', 'Kessler', 'Larkin', 'Mercado',
        'Nakamura', 'Okonkwo', 'Pruitt', 'Quintero', 'Rasmussen', 'Salazar', 'Thornton', 'Underhill', 'Vasquez', 'Whitaker', 'Yilmaz', 'Zamora', 'Ashby', 'Barrow',
        'Calloway', 'Delgado', 'Eastman', 'Forsyth', 'Guerrero', 'Hartley', 'Iverson', 'Jaramillo', 'Kowalski', 'Lindsey', 'Montoya', 'Novak', 'Ortega', 'Pemberton',
        'Rivera', 'Sandoval', 'Tran', 'Upton', 'Villareal', 'Wexler', 'Youngblood', 'Abernethy', 'Bustamante', 'Crowder', 'Dunleavy', 'Escobar', 'Fairbanks', 'Gutierrez',
        'Haddad', 'Ingram', 'Kaminski', 'Lowell', 'Marchetti', 'Nguyen', 'Oyelaran', 'Pacheco', 'Redfern', 'Soto', 'Trujillo', 'Vance', 'Winslow', 'Yates', 'Zielinski'];
    /* the made-up staff (never real names of anyone we know of) */
    const STAFF = [
        ['Corinne Abernathy', 'corinne.abernathy@example.net', ['admin'], [0, 1]],
        ['Rafael Osei', 'rafael.osei@example.net', ['admin'], [0]],
        ['Priya Lindqvist', 'priya.lindqvist@example.net', ['caller'], [0]],
        ['Marcus Delacroix', 'marcus.delacroix@example.net', ['caller'], [0]],
        ['Tessa Kowalczyk', 'tessa.kowalczyk@example.net', ['caller'], [0]],
        ['Jonah Ferreira', 'jonah.ferreira@example.net', ['caller'], [0, 1]],
        ['Elena Varga', 'elena.varga@example.net', ['interviewer'], [0]],
        ['Theo Lindgren', 'theo.lindgren@example.net', ['interviewer'], [0, 1]],
        ['Hollis Achebe', 'hollis.achebe@example.net', ['interviewer'], [0, 1]],
    ];
    const SOURCES = [['Indeed', 30], ['Facebook ads', 20], ['ZipRecruiter', 12], ['Instagram ads', 10], ['Apply page', 10], ['Referral', 8], ['Walk-in', 5], ['Import', 5]];
    const DETAIL = ['Indeed' => ['Sales rep – entry level', 'Event booth rep'], 'Facebook ads' => ['Winter hiring – video', 'Winter hiring – carousel', 'Site visitors'],
        'ZipRecruiter' => ['Sales representative'], 'Instagram ads' => ['Reels – team day', 'Story – apply now'], 'Import' => ['Old applicant list'], 'Walk-in' => [''], 'Referral' => [''], 'Apply page' => ['']];
    const LEFT_WHY = ['Moved away', 'Found other work', 'School schedule', 'Did not like field work', 'No reason given'];

    public function __construct(private int $seed, private int $now) { mt_srand($seed); foreach (['Marisol Fairbanks', 'Desmond Okonkwo', 'Selah Pemberton', 'Tobias Quintero', 'Anika Redfern', 'Harper Vance', 'Ronan Escobar', 'Ivy Hartley', 'Kofi Haddad'] as $n) $this->names[$n] = 1; $this->tz = new DateTimeZone('America/Denver'); $this->today0 = (new DateTimeImmutable('@' . $now))->setTimezone($this->tz)->setTime(0, 0)->getTimestamp(); }
    private function r(int $a, int $b): int { return mt_rand($a, $b); }
    private function ch(float $p): bool { return mt_rand(0, 999999) < $p * 1000000; }
    private function pick(array $a) { return $a[mt_rand(0, count($a) - 1)]; }
    private function wpick(array $w) { $t = array_sum(array_column($w, 1)); $x = mt_rand(1, $t); foreach ($w as [$v, $n]) { $x -= $n; if ($x <= 0) return $v; } return $w[0][0]; }
    private function dt(int $t): DateTimeImmutable { return (new DateTimeImmutable('@' . $t))->setTimezone($this->tz); }
    /* a time in office hours (9 am to 7 pm), on or after $t */
    private function work(int $t): int { $d = $this->dt($t); $h = (int) $d->format('G'); if ($h < 9) $d = $d->setTime(9, $this->r(0, 50)); elseif ($h >= 19) $d = $d->modify('+1 day')->setTime(9, $this->r(0, 50)); return $d->getTimestamp(); }

    public function run(): array {
        $this->locations(); $this->staff();
        foreach ($this->L as $i => $l) $this->people($i);
        $this->duplicates(); $this->spend(); $this->mailIn(); $this->resumeBatch();
        /* 9 Dec 2026: Cai's email templates on the demo Englewood too (its own made-up address; made-up directions) */
        $s = json_decode((string) val('SELECT settings FROM locations WHERE id = ?', [$this->L[0]['id']]), true); $s['directions'] = 'Park in any open spot out front and check in at the front desk on the second floor.';
        q('UPDATE locations SET settings = ? WHERE id = ?', [jenc($s), $this->L[0]['id']]); surgeTemplatesApply($this->L[0]['id'], 'demo seed', false);
        surgeTemplatesAdd8($this->L[0]['id'], 'demo seed');   /* 17 Dec 2026: Cai's virtual 1st-round confirmation and referral outreach */
        $this->questionnaire(); $this->schedules(); $this->formatsAndTags(); $this->replies();
        $this->checkins();   /* 1 Jan 2027: the QR check-in */
        q("UPDATE rqueue SET send_text = 1 WHERE loc_id = ? AND status = 'open'", [$this->L[0]['id']]);   /* the sequence's first step has a text too */
        $st = []; foreach (all('SELECT status, COUNT(*) n FROM applicants GROUP BY status') as $r) $st[$r['status']] = (int) $r['n'];
        $src = []; foreach (all('SELECT source, COUNT(*) n FROM applicants GROUP BY source') as $r) $src[$r['source']] = (int) $r['n'];
        return ['seed' => $this->seed, 'status' => $st, 'source' => $src, 'totals' => ['applicants' => (int) val('SELECT COUNT(*) FROM applicants'), 'calls' => (int) val('SELECT COUNT(*) FROM calls'),
            'interviews' => (int) val('SELECT COUNT(*) FROM interviews'), 'outbox' => (int) val('SELECT COUNT(*) FROM outbox'), 'files' => (int) val('SELECT COUNT(*) FROM files'), 'people' => (int) val('SELECT COUNT(*) FROM people')]];
    }

    /* 17 Dec 2026: the booking panel's confirmation picker and the tags, in demo too: every third upcoming 1st interview at the demo
       Englewood is a virtual one (its confirmation is the virtual version, with the made-up Zoom placeholder as live), and some made-up
       applicants carry made-up tags (as the ADA export's people do) */
    private function formatsAndTags(): void {
        $L = $this->L[0]; $r1 = (int) $L['rounds'][0]['id']; $t = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$L['id'], 'booked:' . $r1 . ':virtual']); $loc = loc((int) $L['id']);
        if ($t) foreach (all("SELECT * FROM interviews WHERE loc_id = ? AND round_id = ? AND status = 'booked' AND start > ? ORDER BY id", [$L['id'], $r1, $this->now]) as $i => $iv) {
            if ($i % 3 !== 0) continue;
            q("UPDATE interviews SET format = 'virtual' WHERE id = ?", [$iv['id']]); $iv['format'] = 'virtual'; $A = app((int) $iv['app_id']);
            $r = tplRender($t, $A, $loc, $iv, (string) $iv['booked_by']);
            q("UPDATE outbox SET trig = ?, subject = ?, body = ? WHERE iv_id = ? AND trig = ? AND channel = 'email'", [$t['tkey'], $r['subject'], $r['body'], $iv['id'], 'booked:' . $r1]);
            q("DELETE FROM outbox WHERE iv_id = ? AND trig = ? AND channel = 'text'", [$iv['id'], 'booked:' . $r1]);
        }
        $tags = ['job fair', 'referral', 'spanish speaker', 'evenings only', 'returning applicant', 'day 1', 'responded'];
        foreach (all('SELECT id FROM applicants ORDER BY id') as $a) if ($this->ch(0.15)) { $n = $this->r(1, 2); $pick = []; for ($j = 0; $j < $n; $j++) $pick[$this->pick($tags)] = 1; q('UPDATE applicants SET tags = ? WHERE id = ?', [implode(', ', array_keys($pick)), $a['id']]); }
    }
    /* 1 Jan 2027 (the QR check-in, Cai): the demo Englewood's check-in link (its own demo- key), two made-up candidates checked in for
       today's interviews (moved to today, around now, when the seed has none in the window), their alerts for the interviewer, and one
       walk-in alert with a made-up number */
    private function checkins(): void {
        $L = $this->L[0]; $lid = (int) $L['id']; $loc = loc($lid); $tz = tzOf($loc); $now = $this->now; ciGet($loc, 'demo seed');
        $day = fn(int $t) => (new DateTimeImmutable('@' . $t))->setTimezone($tz)->format('Y-m-d'); $today = $day($now);
        $ivs = array_values(array_filter(all("SELECT * FROM interviews WHERE loc_id = ? AND status = 'booked' AND start >= ? AND start <= ? ORDER BY start", [$lid, $now - CHECKIN_AFTER + 600, $now + CHECKIN_BEFORE - 600]), fn($i) => $day((int) $i['start']) === $today));
        $base = intdiv($now, 900) * 900;
        foreach ([$base - 900, $base + 1800] as $k => $st) {
            if (count($ivs) >= 2) break;
            if ($day($st) !== $today) continue;
            $mv = one("SELECT * FROM interviews WHERE loc_id = ? AND status = 'booked' AND start > ? AND id NOT IN (" . inList(array_column($ivs, 'id')) . ") ORDER BY start LIMIT 1", [$lid, $now + CHECKIN_BEFORE]); if (!$mv) break;
            q('UPDATE interviews SET start = ? WHERE id = ?', [$st, $mv['id']]); $mv['start'] = $st; $ivs[] = $mv;
        }
        foreach (array_slice($ivs, 0, 2) as $iv) {
            $at = min($now - 300, (int) $iv['start'] - 600); $a = app((int) $iv['app_id']); $rn = (string) val('SELECT name FROM rounds WHERE id = ?', [$iv['round_id']]);
            q("UPDATE interviews SET arrived_at = ?, arrived_via = 'qr' WHERE id = ?", [$at, $iv['id']]);
            q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$a['id'], $lid, $at, CHECKIN_BY, 'checked in', jenc(['round' => $rn, 'start' => (int) $iv['start'], 'via' => 'the QR code'])]);
            $text = shortName((string) $a['name']) . ' checked in for ' . (new DateTimeImmutable('@' . $iv['start']))->setTimezone($tz)->format('g:i a') . ' ' . $rn . '.';
            foreach (ciWho($iv) as $p) q('INSERT INTO alerts (person_id, loc_id, app_id, at, kind, text, iv_id) VALUES (?,?,?,?,?,?,?)', [$p['id'], $lid, $a['id'], $at, 'checkin', $text, $iv['id']]);
        }
        ciWalkin($loc, 'phone', '+15550100199', showPhone('+15550100199'), $now - 600);
    }
    /* 28 Dec 2026 (Cai, round 10): the Conversation thread in demo. Made-up replies from made-up applicants (the inbox table, which
       nothing writes in the real desk until a mailbox and texting are connected): an email reply to a booking confirmation, a text asking
       for another time, and a text reply to a left-message text, each after the message it answers. */
    private function replies(): void {
        $L = $this->L[0]; $n = 0;
        $pick = function (string $sql) use ($L) { return all($sql, [$L['id']]); };
        $add = function (array $o, string $ch, string $sub, string $body, int $after) use ($L, &$n) {
            $a = app((int) $o['app_id']); $at = min($this->now - 60, (int) $o['at'] + $after);
            q('INSERT INTO inbox (app_id, loc_id, at, channel, from_addr, subject, body, src) VALUES (?,?,?,?,?,?,?,?)', [$a['id'], $L['id'], $at, $ch, $ch === 'email' ? $a['email'] : $a['phone'], $sub, $body, 'Their reply (demo: made up)']);
            q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$a['id'], $L['id'], $at, $a['name'], 'reply received', jenc(['channel' => $ch === 'email' ? 'email' : 'text'])]); $n++;
        };
        $bk = $pick("SELECT o.* FROM outbox o JOIN applicants a ON a.id = o.app_id WHERE o.loc_id = ? AND o.channel = 'email' AND o.trig LIKE 'booked:%' AND a.status = 'booked' AND a.email != '' AND o.at < " . ($this->now - 7200) . " ORDER BY o.id DESC LIMIT 2");
        foreach ($bk as $i => $o) $add($o, 'email', 'Re: ' . $o['subject'], $i === 0 ? "Thanks! I'll be there. Is there parking close by?

> " . str_replace("
", "
> ", mb_substr($o['body'], 0, 300)) : "Got it, thank you. See you then.", 3600 + $i * 1800);
        $tx = $pick("SELECT o.* FROM outbox o JOIN applicants a ON a.id = o.app_id WHERE o.loc_id = ? AND o.channel = 'text' AND o.trig LIKE 'booked:%' AND a.status = 'booked' AND o.at < " . ($this->now - 7200) . " ORDER BY o.id LIMIT 1");
        foreach ($tx as $o) $add($o, 'text', '', 'Hi, could I come in the afternoon instead? I work until noon that day.', 2400);
        $lm = $pick("SELECT o.* FROM outbox o JOIN applicants a ON a.id = o.app_id WHERE o.loc_id = ? AND o.channel = 'text' AND a.status IN ('contacting','processed') AND o.at < " . ($this->now - 7200) . " ORDER BY o.id DESC LIMIT 1");
        foreach ($lm as $o) $add($o, 'text', '', 'Sorry I missed your call, I can talk after 5 today.', 5400);
    }
    /* 9 Dec 2026: the round questionnaire in demo: Cai's real questions (loaded by surgeTemplatesApply, as live) with MADE-UP answers on four made-up
       applicants, an open link on one (demo- token, as booking links), and alerts for the interviewer who runs that round */
    private function questionnaire(): void {
        $lid = $this->L[0]['id']; $l = loc($lid); $s = locSettings($l);
        $qs = $s['questionnaire']['questions']; $rid = (int) $s['questionnaire']['autoRound'];
        $pool = ['I like talking with people and I want pay that follows effort.', 'My last job was retail; I want to build something of my own.', 'A friend on the team told me about it, and the office felt friendly.',
            'I am good at follow-up and I like a clear target.', 'I coached a youth soccer team, and I learned to stay calm when a plan fell apart.', 'I would stay late or come in early, and give up a weekend if the goal needed it.',
            'Quiet focus with a clear goal; I bring patience and good listening.', 'Direct and kind; a manager once showed me a better way to open a conversation.', 'Hit my targets and move up to training new people.',
            'Eye of the Tiger, and "one more door".', 'Large iced americano, cream on the side: steady, a little sweet, never skips a day.', 'A long hike, then a very good sandwich.', 'Not that I can think of; looking forward to the next step.'];
        $who = all("SELECT id, name, phone FROM applicants WHERE loc_id = ? AND status IN ('booked','showed','hired','contacting') AND email <> '' ORDER BY id LIMIT 8", [$lid]);
        $now = $this->now;
        foreach ([0, 1, 2, 3] as $k) {
            if (!isset($who[$k * 2])) break; $a = app((int) $who[$k * 2]['id']); $ans = []; $n = 0;
            foreach ($qs as $q) {
                if ($q['type'] === 'heading') continue; $n++;
                $ans[$q['id']] = match (true) {
                    $q['type'] === 'choice' => $q['options'][($k + $n) % count($q['options'])],
                    $q['type'] === 'date' => gmdate('Y-m-d', $now + (7 + 7 * $k) * 86400),
                    $q['type'] === 'long' => $pool[($k * 3 + $n) % count($pool)],
                    stripos($q['text'], 'name') !== false => (string) $a['name'],
                    stripos($q['text'], 'number') !== false => (string) $a['phone'],
                    stripos($q['text'], 'interview') !== false => 'Elena Varga',
                    default => '',
                };
            }
            $t = $now - ($k + 1) * 3600 * 7;
            q('INSERT OR IGNORE INTO qanswers (app_id, loc_id, round_id, questions, answers, at, updated) VALUES (?,?,?,?,?,?,?)', [$a['id'], $lid, $rid, jenc($qs), jenc($ans), $t, $t]);
            q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$a['id'], $lid, $t, 'Applicant (questionnaire)', 'questionnaire answered', jenc(['round' => (string) val('SELECT name FROM rounds WHERE id = ?', [$rid])])]);
            foreach (qWho($a, $rid) as $p) q('INSERT INTO alerts (person_id, loc_id, app_id, at, kind, text, seen) VALUES (?,?,?,?,?,?,?)', [$p['id'], $lid, $a['id'], $t, 'questionnaire', $a['name'] . ' answered the questionnaire.', $k > 1 ? 1 : 0]);
        }
        if (isset($who[1])) { $a = app((int) $who[1]['id']); q('INSERT INTO qlinks (app_id, loc_id, round_id, tok_hash, by, at, expires) VALUES (?,?,?,?,?,?,?)', [$a['id'], $lid, $rid, hash('sha256', 'demo-seed-' . $a['id']), 'demo seed', $now - 86400, $now + 6 * 86400]); }
    }

    /* 10 Dec 2026 (Cai): the message scheduler in demo: three made-up schedules on the demo Englewood, with yesterday's run (and today's, once
       its time has passed) in the log. The demo scheduler email stays off like the real one, so every run is a dry run. */
    private function schedules(): void {
        $lid = $this->L[0]['id']; $R = $this->L[0]['rounds']; $tz = $this->tz;
        $S = [["Tomorrow's 1st interviews: reminder", ['tkey' => 'reminder:' . $R[0]['id'], 'time' => '18:00', 'days' => [1, 2, 3, 4, 5, 7], 'who' => ['kind' => 'iv', 'round' => $R[0]['id'], 'day' => 1]]],
            ['Came off hold: follow-up email', ['tkey' => 'free:follow-up', 'time' => '09:30', 'days' => [1, 2, 3, 4, 5], 'who' => ['kind' => 'tile', 'tile' => 'offhold']]],
            ["Tomorrow's Final round: reminder", ['tkey' => 'reminder:' . $R[2]['id'], 'time' => '17:00', 'days' => [1, 2, 3, 4, 5, 6, 7], 'who' => ['kind' => 'iv', 'round' => $R[2]['id'], 'day' => 1]]]];
        foreach ($S as [$name, $cfg]) {
            $c = schedClean($lid, $cfg + ['email' => true]);
            q('INSERT INTO schedules (loc_id, name, active, cfg, by, at, updated, last_day) VALUES (?,?,?,?,?,?,?,?)', [$lid, $name, 1, jenc($c), 'Corinne Abernathy', $this->now - 20 * 86400, $this->now - 20 * 86400, '']);
            $row = one('SELECT * FROM schedules WHERE id = ?', [(int) db()->lastInsertId()]); [$hh, $mm] = array_map('intval', explode(':', $c['time']));
            $today = (new DateTimeImmutable('@' . $this->now))->setTimezone($tz)->setTime(0, 0);
            foreach ([$today->modify('-1 day'), $today] as $d) {
                $t = $d->setTime($hh, $mm)->getTimestamp(); if ($t > $this->now || !in_array((int) $d->format('N'), $c['days'], true)) continue;
                schedRun($row, $t, 'Message scheduler', true); q('UPDATE schedules SET last_day = ? WHERE id = ?', [$d->format('Y-m-d'), $row['id']]);
            }
        }
    }

    /* two locations, their rounds with weekly slots and seats, the templates */
    private function locations(): void {
        $mk = function (string $name, array $set, array $rounds) {
            q('INSERT INTO locations (slug, name, settings, at) VALUES (?, ?, ?, ?)', [slugify($name), $name, jenc($set + locDefaults()), $this->now]);
            $id = (int) db()->lastInsertId(); $rs = [];
            foreach ($rounds as $i => [$rn, $slots, $who]) {
                $cfg = ['slots' => array_map(fn($s) => ['dow' => $s[0], 'start' => $s[1], 'len' => $s[2], 'cap' => $s[3]], $slots), 'who' => $who, 'where' => '', 'closed' => []];
                if ($i === 0) $cfg['closed'] = [$this->dt($this->now)->modify('+12 days')->format('Y-m-d')];
                /* 28 Dec 2026 (Cai, round 10): one-off hours on one date, afternoon only, in the first round */
                if ($i === 0) $cfg['oneoff'] = [$this->dt($this->now)->modify('+5 days')->format('Y-m-d') => [['start' => '13:00', 'len' => 45, 'cap' => 4], ['start' => '14:00', 'len' => 45, 'cap' => 4], ['start' => '15:00', 'len' => 45, 'cap' => 4]]];
                q('INSERT INTO rounds (loc_id, name, pos, cfg) VALUES (?, ?, ?, ?)', [$id, $rn, $i, jenc($cfg)]);
                $rs[] = ['id' => (int) db()->lastInsertId(), 'name' => $rn, 'cfg' => $cfg, 'who' => $who];
            }
            tplDefaults($id);
            q('INSERT INTO templates (loc_id, tkey, name, subject, body, text) VALUES (?, ?, ?, ?, ?, ?)', [$id, 'free:directions', 'Directions and parking', 'Directions to {location}',
                "Hi {first_name},\n\nWe're at {office_address}. Park in any open spot out front and check in at the front desk.\n\nThanks,\n{location}", "Hi {first_name}, we're at {office_address}. Park out front and check in at the front desk."]);
            foreach ($rs as &$r) $r['slots'] = $this->slotList($r['cfg']); unset($r);
            return ['id' => $id, 'name' => $name, 'rounds' => $rs, 'set' => $set + locDefaults()];
        };
        $wk = fn(array $days, string $t, int $len, int $cap) => array_map(fn($d) => [$d, $t, $len, $cap], $days);
        $this->L[0] = $mk('Surge – Englewood', ['address' => '4410 Sample Parkway, Suite 200, Englewood, CO 80112', 'zip' => '80112', 'phone' => '303-555-0100', 'intakeAddress' => 'hiring-englewood@example.com',
            'jobs' => ['Sales representative', 'Field sales trainee', 'Event booth rep'], 'missedCall' => ['on' => true]], [
            ['1st interview', array_merge($wk([1, 2, 3, 4, 5], '10:00', 45, 6), $wk([1, 2, 3, 4, 5], '14:00', 45, 6), $wk([6], '10:00', 45, 4)), 'Elena Varga'],
            ['2nd interview', array_merge($wk([2, 4], '11:00', 60, 4), $wk([5], '15:00', 60, 4)), 'Theo Lindgren'],
            /* 10 Dec 2026 (Cai): a Final round before Orientation (was Training) */
            ['Final round', array_merge($wk([3], '13:00', 60, 3), $wk([5], '11:00', 60, 3)), 'Rafael Osei'],
            ['Orientation', $wk([1, 3], '09:00', 240, 8), 'Hollis Achebe'],
            ['First day', $wk([1], '08:30', 480, 10), 'Corinne Abernathy'],
        ]);
        $this->L[1] = $mk('Colorado Springs (demo)', ['address' => '1780 Example Avenue, Colorado Springs, CO 80903', 'zip' => '80903', 'phone' => '719-555-0100', 'intakeAddress' => 'hiring-springs@example.com',
            'jobs' => ['Sales representative', 'Event booth rep']], [
            ['1st interview', array_merge($wk([2, 4], '13:00', 45, 4), $wk([3], '10:00', 45, 4)), 'Theo Lindgren'],
            ['2nd interview', $wk([3], '15:00', 60, 3), 'Hollis Achebe'],
            ['Final round', $wk([5], '13:00', 60, 2), 'Corinne Abernathy'],
            ['Orientation', $wk([1], '09:00', 240, 6), 'Hollis Achebe'],
            ['First day', $wk([1], '08:30', 480, 6), 'Corinne Abernathy'],
        ]);
        $this->L[0]['callers'] = ['Priya Lindqvist', 'Marcus Delacroix', 'Tessa Kowalczyk', 'Jonah Ferreira']; $this->L[1]['callers'] = ['Jonah Ferreira'];
        $this->L[0]['admins'] = ['Corinne Abernathy', 'Rafael Osei']; $this->L[1]['admins'] = ['Corinne Abernathy'];
        $this->L[0]['places'] = [['Englewood', ['80110', '80112', '80113']], ['Littleton', ['80120', '80122', '80123']], ['Centennial', ['80121', '80122']], ['Aurora', ['80012', '80014', '80015']],
            ['Denver', ['80210', '80219', '80222', '80231']], ['Highlands Ranch', ['80126', '80129', '80130']], ['Lakewood', ['80226', '80227']]];
        $this->L[1]['places'] = [['Colorado Springs', ['80903', '80904', '80905', '80907', '80909', '80910', '80915', '80917', '80918', '80920']], ['Fountain', ['80817']], ['Monument', ['80132']]];
    }
    /* every slot of a round from 100 days back to 35 days ahead */
    private function slotList(array $cfg): array {
        $out = []; $closed = array_flip($cfg['closed']); $oo = (array) ($cfg['oneoff'] ?? []); $d = $this->dt($this->today0)->modify('-100 days');
        for ($i = 0; $i < 136; $i++, $d = $d->modify('+1 day')) {
            if (isset($closed[$d->format('Y-m-d')])) continue;
            $day = isset($oo[$d->format('Y-m-d')]) ? array_map(fn($x) => $x + ['dow' => (int) $d->format('N')], $oo[$d->format('Y-m-d')]) : $cfg['slots'];
            foreach ($day as $s) if ((int) $s['dow'] === (int) $d->format('N')) { [$hh, $mm] = array_map('intval', explode(':', $s['start'])); $out[] = [$d->setTime($hh, $mm)->getTimestamp(), (int) $s['len'], (int) $s['cap']]; }
        }
        usort($out, fn($a, $b) => $a[0] <=> $b[0]);
        return $out;
    }
    /* the first slot of the round at or after $t with a seat left (null past the end) */
    private function slotAfter(array $round, int $t): ?array {
        foreach ($round['slots'] as $s) if ($s[0] >= $t && ($this->used[$round['id'] . ':' . $s[0]] ?? 0) < $s[2]) return $s;
        return null;
    }
    private function staff(): void {
        foreach (self::STAFF as [$n, $e, $roles, $locs]) {
            q('INSERT INTO people (name, email, code_hash, owner, at) VALUES (?, ?, ?, 0, ?)', [$n, $e, '', $this->now - 120 * 86400]);
            $pid = (int) db()->lastInsertId();
            foreach ($locs as $li) foreach ($roles as $r) q('INSERT INTO roles (person_id, loc_id, role) VALUES (?, ?, ?)', [$pid, $this->L[$li]['id'], $r]);
        }
    }

    /* the fates, per location: how many end in each place (Englewood; the Springs gets about a third) */
    private function fates(int $li): array {
        $F = ['new' => [12, [0, 2]], 'newold' => [3, [4, 7]], 'processed' => [10, [0.4, 4]], 'contacting' => [22, [2, 20]], 'stagnant' => [8, [16, 45]], 'callback' => [4, [1, 9]],
            'link' => [5, [2, 10]], 'booked1' => [20, [1, 7]], 'noshow1' => [10, [5, 50]], 'showed1' => [5, [4, 11]], 'booked2' => [8, [6, 16]], 'noshow2' => [3, [10, 30]],
            /* bookedT: booked into the Final round (round 3); bookedF: into Orientation (round 4) */
            'bookedT' => [4, [12, 24]], 'bookedF' => [3, [16, 30]], 'hired' => [16, [24, 88]], 'left' => [7, [40, 89]], 'holddate' => [4, [5, 30]], 'holdnone' => [4, [10, 80]],
            'react' => [4, [45, 85]], 'notint' => [8, [3, 70]], 'noresp' => [10, [8, 85]], 'wrong' => [3, [2, 60]], 'notfit' => [4, [8, 60]], 'optout' => [3, [5, 70]],
            /* 9 Dec 2026: Cai's Call Hub tiles: some on their third message, some back from On hold */
            'lm3' => [5, [5, 20]], 'offhold' => [4, [12, 40]]];
        $out = [];
        foreach ($F as $k => [$n, $age]) { $n = $li === 0 ? $n : max(1, (int) round($n / 3)); for ($i = 0; $i < $n; $i++) $out[] = [$k, $age]; }
        return $out;
    }
    private function name(): string {
        for ($i = 0; $i < 500; $i++) { $n = $this->pick(self::FIRST) . ' ' . $this->pick(self::LAST); if (!isset($this->names[$n])) { $this->names[$n] = 1; return $n; } }
        return 'Demo Applicant ' . count($this->names);
    }
    private function phone(): string { $n = $this->phoneN++; return '+1' . ['303', '720', '719', '970'][$n % 4] . '5550' . str_pad((string) (101 + intdiv($n, 4)), 3, '0', STR_PAD_LEFT); }

    /* one applicant's whole story, played forward from the day they applied and stopped at "now" */
    private function people(int $li): void {
        $L = $this->L[$li]; $fates = $this->fates($li); $full = 0;
        foreach ($fates as $k => [$fate, [$lo, $hi]]) {
            $age = $lo + (mt_rand(0, 1000) / 1000) * ($hi - $lo);
            $src = $this->wpick(self::SOURCES); if ($fate === 'react' && $this->ch(.5)) $src = 'Indeed';
            $this->person($li, $fate, (int) ($this->now - $age * 86400), $src, $fate === 'booked1' && $full++ < ($li === 0 ? 16 : 4));
        }
    }
    private function person(int $li, string $fate, int $t0, string $src, bool $fillFirst): void {
        $L = $this->L[$li]; $now = $this->now;
        if ($fate !== 'new' && $fate !== 'newold' && $fate !== 'processed') $t0 = min($t0, $now - 86400);
        $name = $this->name(); [$fn, $ln] = explode(' ', $name, 2);
        $noEmail = $this->ch(.07);
        $email = $noEmail ? '' : strtolower(preg_replace('/[^a-z]/i', '', $fn) . '.' . preg_replace('/[^a-z]/i', '', $ln)) . $this->r(1, 99) . '@' . ($this->ch(.6) ? 'example.com' : 'example.net');
        [$city, $zips] = $this->pick($L['places']); $hasPlace = $this->ch(.8);
        $detail = $this->pick(self::DETAIL[$src]);
        if ($src === 'Apply page') $detail = 'Heard: ' . $this->pick(['Instagram', 'A friend', 'Indeed', 'Saw the office', 'Facebook']);
        if ($src === 'Referral') $detail = 'Referred by ' . $this->pick(['a current rep', 'a friend on the team', 'a past applicant']);
        $A = ['name' => $name, 'phone' => $this->phone(), 'email' => $email, 'job' => $this->wpick(array_map(fn($j, $i) => [$j, $i === 0 ? 8 : 2], $L['set']['jobs'], array_keys($L['set']['jobs']))),
            'source' => $src, 'source_detail' => $detail, 'city' => $hasPlace ? $city : '', 'zip' => $hasPlace ? $this->pick($zips) : '', 'applied_at' => $t0, 'status' => 'new', 'round_id' => null,
            'owner' => '', 'notes' => '', 'next_at' => null, 'tries' => 0, 'removed_reason' => '', 'prev_status' => '', 'processed_at' => null, 'booked_by' => '', 'hired_at' => null, 'left_at' => null,
            'left_reason' => '', 'rating' => null, 'qnote' => '', 'hold_until' => null, 'vetted_by' => '', 'hire_role' => '', 'start_date' => '', 'onboard_by' => '', 'no_email' => $noEmail ? 1 : 0,
            'opted_out' => 0, 'react_at' => null, 'react_n' => 0, 'updated' => $t0];
        $E = ['hist' => [], 'calls' => [], 'ivs' => [], 'out' => [], 'links' => []];
        $via = ['Indeed' => 'job-board email', 'ZipRecruiter' => 'job-board email', 'Apply page' => 'apply page', 'Import' => 'CSV import', 'Walk-in' => 'by hand', 'Referral' => 'by hand', 'Facebook ads' => 'ad form (import)', 'Instagram ads' => 'ad form (import)'][$src];
        $E['hist'][] = [$t0, $via === 'by hand' ? $this->pick($L['callers']) : ($via === 'apply page' ? 'Apply page' : ($via === 'CSV import' ? $this->pick($L['admins']) : 'Mail intake')), 'applied', ['via' => $via, 'source' => $src, 'job' => $A['job']]];
        $caller = $this->pick($L['callers']); $t = $t0;
        $end = function () use (&$A, &$E, $li) { $this->save($li, $A, $E); };
        if ($fate === 'new' || $fate === 'newold') { if ($this->ch(.3)) $this->resume($li, $A, $E); $end(); return; }
        /* processed: vetted by the caller who processed them */
        $t = $this->work($t + $this->r(1800, 20 * 3600));
        if ($t >= $now - 600) { $end(); return; }
        $A['status'] = 'processed'; $A['processed_at'] = $t; $A['vetted_by'] = $caller; $A['updated'] = $t; $E['hist'][] = [$t, $caller, 'processed', []];
        if ($this->ch(.3)) $this->resume($li, $A, $E);
        if ($this->ch(.45)) { $A['rating'] = $this->wpick([[3, 4], [4, 4], [5, 2], [2, 2], [1, 1]]); if ($this->ch(.6)) $A['qnote'] = $this->pick($L['set']['quickNotes']); $E['hist'][] = [$t + 60, $caller, 'rated', array_filter(['stars' => $A['rating'], 'note' => $A['qnote']])]; }
        if ($fate === 'processed') { $end(); return; }
        $rule = $L['set']['followup'];
        /* one call; returns false once "now" is reached */
        $call = function (string $o, ?int $at = null) use (&$A, &$E, &$t, $caller, $rule, $li, $now): bool {
            $tt = $at ?? $this->work($t + $this->r(16 * 3600, 50 * 3600)); if ($tt >= $now - 300) return false; $t = $tt;
            $by = $A['owner'] !== '' ? $A['owner'] : $caller; $A['owner'] = $by;
            $E['calls'][] = [$t, $by, $o, '']; $data = ['outcome' => OUTCOMES[$o]];
            if (in_array($A['status'], ['new', 'processed', 'noshow', 'react', 'hold'], true)) { $A['status'] = 'contacting'; $A['hold_until'] = null; }
            if (in_array($o, TRIES, true)) { $A['tries']++; $A['next_at'] = $t + (int) $rule[$o] * 86400; }
            $A['updated'] = $t; $E['hist'][] = [$t, $by, 'call', $data];
            if ($o === 'lm1' || $o === 'lm2') $this->msg($li, $A, $E, $o, $by, $t);
            return true;
        };
        $tries = function (int $n) use ($call): bool { foreach (array_slice(['noanswer', 'lm1', 'lm2', 'noanswer'], 0, $n) as $o) if (!$call($o)) return false; return true; };
        $remove = function (string $reason, string $by, int $at, array $data = []) use (&$A, &$E) { $A['prev_status'] = $A['status']; $A['status'] = 'removed'; $A['removed_reason'] = $reason; $A['next_at'] = null; $A['hold_until'] = null; $A['updated'] = $at; $E['hist'][] = [$at, $by, 'removed', ['reason' => $reason] + $data]; if ($reason === OPT_OUT_REASON) $A['opted_out'] = 1; };
        /* the interview rounds, in order: book, then showed or no-show once the time has come */
        $R = $L['rounds'];
        $book = function (int $ri, string $by, int $at, bool $self = false, ?int $slotAt = null) use (&$A, &$E, &$t, $R, $li, $now): ?array {
            $round = $R[$ri]; $s = $slotAt !== null ? $this->slotAfter($round, $slotAt) : $this->slotAfter($round, $at + $this->r(14 * 3600, 3 * 86400)); if (!$s) return null;
            $this->used[$round['id'] . ':' . $s[0]] = ($this->used[$round['id'] . ':' . $s[0]] ?? 0) + 1;
            $iv = ['round' => $ri, 'start' => $s[0], 'len' => $s[1], 'status' => 'booked', 'confirmed' => 0, 'booked_by' => $by, 'booked_at' => $at, 'marked_by' => '', 'marked_at' => null, 'note' => '', 'done_by' => $round['who'], 'self' => $self ? 1 : 0, 'seq' => 0];
            $E['ivs'][] = $iv; $k = count($E['ivs']) - 1;
            if ($by !== SELF_BY && $ri === 0) $E['calls'][] = [$at, $by, 'booked', ''];
            $A['status'] = 'booked'; $A['round_id'] = $round['id']; $A['next_at'] = null; $A['hold_until'] = null; $A['updated'] = $at; if ($A['booked_by'] === '') $A['booked_by'] = $by; if ($A['owner'] === '' && !$self) $A['owner'] = $by;
            $E['hist'][] = [$at, $by, 'booked', ['round' => $round['name'], 'start' => $s[0]] + ($self ? ['by' => 'the applicant, from their link'] : [])];
            $this->msg($li, $A, $E, 'booked:' . $round['id'], $by, $at, $k);
            $rem = $this->dt($s[0])->modify('-1 day')->setTime(18, 0)->getTimestamp(); if ($rem > $at) $this->msg($li, $A, $E, 'reminder:' . $round['id'], $by, $at, $k, $rem);
            if ($s[0] - 7200 > $at) $this->msg($li, $A, $E, 'reminder:' . $round['id'], $by, $at, $k, $s[0] - 7200);
            $t = $at; return ['k' => $k, 'start' => $s[0], 'len' => $s[1]];
        };
        $mark = function (array $b, string $st) use (&$A, &$E, &$t, $R, $li, $now): bool {
            $iv = $E['ivs'][$b['k']]; if ($iv['start'] > $now - 3600) return false;
            $at = $iv['start'] + $iv['len'] * 60 + $this->r(0, 3600); if ($at > $now) $at = $now - 60;
            $iv['status'] = $st; $iv['marked_by'] = $iv['done_by']; $iv['marked_at'] = $at; $rn = $R[$iv['round']]['name'];
            if ($st === 'showed' && $this->ch(.25)) $iv['note'] = $this->pick(['Good energy', 'Asked about the schedule', 'Quiet but sharp', 'Bring back for a ride-along', 'Strong on the role play']);
            $E['ivs'][$b['k']] = $iv;
            $A['status'] = $st; $A['next_at'] = $st === 'noshow' ? $at : null; $A['updated'] = $at; $t = $at;
            $E['hist'][] = [$at, $iv['done_by'], $st === 'noshow' ? 'no-show' : 'showed', ['round' => $rn] + ($iv['note'] !== '' ? ['note' => $iv['note']] : [])];
            if ($st === 'noshow') $this->msg($li, $A, $E, 'noshow', $iv['done_by'], $at, $b['k']);
            return true;
        };
        $rounds = function (int $upTo, int $noshowAt = -1) use (&$A, &$E, &$t, $book, $mark, $tries, $R, $caller): bool {
            if (!$tries($this->r(0, 2))) return false;
            $by = $A['owner'] !== '' ? $A['owner'] : $caller;
            for ($ri = 0; $ri <= $upTo; $ri++) {
                $at = $ri === 0 ? $this->work($t + $this->r(10 * 3600, 40 * 3600)) : $t + $this->r(600, 20 * 3600);
                if ($at >= $this->now - 300) return false;
                $b = $book($ri, $ri === 0 ? ($A['owner'] !== '' ? $A['owner'] : $by) : $R[$ri - 1]['who'], $at); if (!$b) return false;
                if ($ri === 0 && $this->ch(.3)) { $E['ivs'][$b['k']]['confirmed'] = 1; }
                if (!$mark($b, $ri === $noshowAt ? 'noshow' : 'showed')) return false;
                if ($ri === $noshowAt) return true;
            }
            return true;
        };
        switch ($fate) {
            case 'contacting': $tries($this->r(1, 3)); if ($this->ch(.2)) $A['next_at'] = $this->work($now + $this->r(3600, 2 * 86400)); break;
            case 'stagnant': $t = $t0; $tries($this->r(1, 2)); break;
            case 'callback': $tries($this->r(0, 1)); if ($call('callback')) { $A['next_at'] = $this->work($now + $this->r(2 * 3600, 3 * 86400)); $E['hist'][count($E['hist']) - 1][3]['callBack'] = $this->dt($A['next_at'])->format('Y-m-d\TH:i'); } break;
            case 'link':
                $tries($this->r(0, 1));
                if ($call('link')) { $A['next_at'] = $t + (int) $rule['link'] * 86400; $this->link($li, $A, $E, 0, $A['owner'], $t);
                    /* some booked themselves from the link: an upcoming 1st interview, booked by the applicant */
                    if ($this->ch(.4)) { $at = min($now - 600, $t + $this->r(3600, 30 * 3600)); $book(0, SELF_BY, $at, true, max($at, $now) + $this->r(3600, 4 * 86400)); } }
                break;
            case 'booked1':
                $tries($this->r(0, 2));
                $at = $this->work(max($t + 3600, $now - $this->r(3600, 3 * 86400))); if ($at >= $now) $at = $now - $this->r(600, 3000);
                if ($at <= $t) $at = $t + 600;
                if ($at < $now) { $first = $this->firstUpcoming($R[0]); $b = $book(0, $A['owner'] !== '' ? $A['owner'] : $caller, $at, false, $fillFirst && $first ? $first : $now + $this->r(3600, 6 * 86400));
                    if ($b && $this->ch(.35)) { $E['ivs'][$b['k']]['confirmed'] = 1; $E['hist'][] = [$at + 600, $A['owner'], 'confirmed', ['round' => $R[0]['name']]]; }
                    /* a couple were moved once: the old booking stays as "rescheduled" */
                    if ($b && $this->ch(.12)) { $E['ivs'][$b['k']]['status'] = 'rescheduled'; $E['ivs'][$b['k']]['marked_by'] = $A['owner']; $E['ivs'][$b['k']]['marked_at'] = $at + 900; $this->used[$R[0]['id'] . ':' . $b['start']]--;
                        $b2 = $book(0, $A['owner'], $at + 900, false, $b['start'] + 86400); if ($b2) { $E['ivs'][$b2['k']]['seq'] = 1; $E['hist'][count($E['hist']) - 1][2] = 'rescheduled'; } } }
                break;
            case 'noshow1': if ($rounds(0, 0) && $this->ch(.5)) $call('lm1'); break;
            case 'showed1': $rounds(0); break;
            case 'booked2': if ($rounds(0)) { $at = $t + $this->r(600, 3600); if ($at < $now) $book(1, $R[0]['who'], $at, false, max($at, $now) + $this->r(3600, 5 * 86400)); } break;
            case 'noshow2': $rounds(1, 1); break;
            case 'bookedT': if ($rounds(1)) { $at = $t + 900; if ($at < $now) $book(2, $R[1]['who'], $at, false, max($at, $now) + 3600); } break;
            case 'bookedF': if ($rounds(2)) { $at = $t + 900; if ($at < $now) $book(3, $R[2]['who'], $at, false, max($at, $now) + 3600); } break;
            case 'hired': case 'left':
                if ($rounds(3)) {
                    $by = $this->pick($L['admins']); $fd = $E['ivs'][count($E['ivs']) - 1];
                    $A['status'] = 'hired'; $A['hired_at'] = $t; $A['next_at'] = null; $A['hire_role'] = $this->wpick([['Field sales', 8], ['Team lead', 1], ['Office', 1]]);
                    $A['start_date'] = $this->dt($fd['start'])->format('Y-m-d'); $A['onboard_by'] = $by; $A['updated'] = $t;
                    $E['hist'][] = [$t, $by, 'brought on board', ['role' => $A['hire_role'], 'start' => $A['start_date'], 'by' => $by]];
                    $this->msg($li, $A, $E, 'onboard', $by, $t);
                    if ($fate === 'left') { $lt = $this->dt($t + $this->r(6, 45) * 86400)->setTime(12, 0)->getTimestamp();
                        if ($lt < $now - 86400) { $A['status'] = 'left'; $A['left_at'] = $lt; $A['left_reason'] = $this->pick(self::LEFT_WHY); $A['updated'] = $lt; $E['hist'][] = [$lt, $by, 'left', ['date' => $this->dt($lt)->format('Y-m-d'), 'reason' => $A['left_reason']]]; } }
                }
                break;
            case 'holddate': case 'holdnone':
                $tries($this->r(0, 1));
                if ($call('callback', $this->work($t + $this->r(16 * 3600, 40 * 3600)))) {
                    $A['status'] = 'hold'; $A['next_at'] = null; $A['updated'] = $t + 300;
                    if ($fate === 'holddate') $A['hold_until'] = $this->dt($now + $this->r(2, 20) * 86400)->setTime(8, 0)->getTimestamp();
                    $E['hist'][] = [$t + 300, $A['owner'], 'on hold', array_filter(['until' => $A['hold_until'] ? $this->dt($A['hold_until'])->format('Y-m-d') : '', 'note' => $this->pick(['Finishing a semester', 'Waiting on a car', 'Out of town for two weeks', 'Wants to start after the holidays'])])];
                }
                break;
            case 'lm3': $tries(3); $call('lm3'); break;
            case 'offhold':
                $tries($this->r(0, 1));
                if ($call('callback', $this->work($t + $this->r(16 * 3600, 40 * 3600)))) {
                    $A['status'] = 'hold'; $A['next_at'] = null; $A['updated'] = $t + 300;
                    $E['hist'][] = [$t + 300, $A['owner'], 'on hold', ['note' => $this->pick(['Finishing a semester', 'Waiting on a car', 'Out of town for two weeks'])]];
                    $ot = $this->work($t + $this->r(3, 8) * 86400);
                    if ($ot < $now - 3600) { $byHand = $this->ch(.5); $A['status'] = 'contacting'; $A['hold_until'] = null; $A['next_at'] = $ot; $A['updated'] = $ot;
                        $E['hist'][] = [$ot, $byHand ? $A['owner'] : 'Hold date', 'off hold', $byHand ? [] : ['why' => 'the hold date came']]; }
                }
                break;
            case 'react':
                if ($tries(4)) { $remove('No response', 'Call rule', $t + 60, ['rule' => 'removed after 4 tries']);
                    $rt = $this->work($now - $this->r(2, 12) * 86400); if ($rt > $t + 30 * 86400) {
                        $A['status'] = 'react'; $A['prev_status'] = ''; $A['removed_reason'] = ''; $A['next_at'] = $rt; $A['tries'] = 0; $A['react_at'] = $rt; $A['react_n'] = 1; $A['updated'] = $rt;
                        $E['hist'][] = [$rt, 'Reactivation rule', 'reactivated', ['from' => 'Removed: No response', 'why' => 'no activity in 30 days']];
                        $this->link($li, $A, $E, 0, 'Reactivation rule', $rt, 'reactivation'); } }
                break;
            case 'notint': $tries($this->r(0, 2)); if ($call('notint')) $remove('Not interested', $A['owner'], $t); break;
            case 'noresp': if ($tries(4)) $remove('No response', 'Call rule', $t + 60, ['rule' => 'removed after 4 tries']); break;
            case 'wrong': if ($call('wrong')) $remove('Wrong number', $A['owner'], $t); break;
            case 'notfit': if ($rounds(0)) $remove('Not a fit', $R[0]['who'], $t + 1800, ['note' => 'Not looking for field work']); break;
            case 'optout': $tries($this->r(0, 1)); if ($call('notint')) $remove(OPT_OUT_REASON, $A['owner'] !== '' ? $A['owner'] : $caller, $t); break;
        }
        /* a call removed them (Not interested, Wrong number, the tries rule) the same way the Call Hub does */
        $end();
    }
    private function firstUpcoming(array $round): ?int { foreach ($round['slots'] as $s) if ($s[0] > $this->now + 3600 && ($this->used[$round['id'] . ':' . $s[0]] ?? 0) < $s[2]) return $s[0]; return null; }

    /* a template written to the outbox (held), as queueMsg() does; $ivk = which interview, $due for reminders */
    private function msg(int $li, array &$A, array &$E, string $tkey, string $by, int $at, ?int $ivk = null, ?int $due = null, array $vars = []): void {
        if (!empty($A['opted_out'])) return;
        $E['out'][] = [$tkey, $by, $at, $ivk, $due ?? $at, $vars];
    }
    /* a self-booking link that works in demo (its token is made from the seed, so the same seed gives the same links) */
    private function link(int $li, array &$A, array &$E, int $ri, string $by, int $at, string $tkey = 'bookinglink'): void {
        $tok = substr(hash('sha256', 'demo-link-' . $this->seed . '-' . count($this->made) . '-' . $ri . '-' . $at), 0, 32);
        $E['links'][] = [$ri, $tok, $by, $at, $at + (int) $this->L[$li]['set']['bookLinkDays'] * 86400];
        $E['hist'][] = [$at, $by, 'booking link made', ['round' => $this->L[$li]['rounds'][$ri]['name'], 'days' => (int) $this->L[$li]['set']['bookLinkDays']]];
        $this->msg($li, $A, $E, $tkey, $by, $at, null, null, ['{booking_link}' => deskBase() . 'book/?t=' . DEMO_TOK . $tok, '{round}' => $this->L[$li]['rounds'][$ri]['name']]);
    }
    /* a resume, a small generated PDF with made-up lines */
    private function resume(int $li, array &$A, array &$E): void {
        $lines = [$A['name'], ($A['email'] !== '' ? $A['email'] . ' | ' : '') . showPhone($A['phone']), ($A['city'] !== '' ? $A['city'] . ', CO ' . $A['zip'] : 'Colorado'),
            'Experience: ' . $this->pick(['Retail sales associate, 2 years', 'Server and host, 3 years', 'Door-to-door canvasser, one summer', 'Call center rep, 1 year', 'Warehouse team member, 2 years', 'Barista, 18 months']),
            'Skills: ' . $this->pick(['talking with people, scheduling', 'cash handling, customer service', 'Spanish and English', 'team sports, early mornings', 'social media, events'])];
        $E['file'] = $lines; $E['hist'][] = [$A['applied_at'] + 5, 'Mail intake', 'resume', ['file' => preg_replace('/\s+/', '-', $A['name']) . '-resume.pdf']];
    }
    /* 9 Dec 2026: one resume batch waiting in the demo Englewood queue: made-up resumes (PDF, text, RTF and a PNG with nothing to read), one
       the same person twice, one already on the desk, one removed */
    private function resumeBatch(): void {
        $L = $this->L[0]; $at = $this->now - 3 * 3600; $dir = dataDir() . '/files/' . $L['id']; ensureDir(dataDir() . '/files'); ensureDir($dir);
        q('INSERT INTO rbatches (loc_id, name, notes, source, job, by, at) VALUES (?,?,?,?,?,?,?)', [$L['id'], 'Job fair – made-up resumes', 'Met at the made-up job fair; asked about evening shifts.', 'Indeed', $L['set']['jobs'][0], 'Priya Lindqvist', $at]);
        $bid = (int) db()->lastInsertId();
        $on = one("SELECT name, phone, email FROM applicants WHERE loc_id = ? AND email <> '' AND phone <> '' ORDER BY id LIMIT 1", [$L['id']]);
        $docs = [
            ['Wren Calder', 'wren.calder@example.com', '(303) 555-0181', 'Englewood, CO 80110', 'pdf'],
            ['Dario Feliciano', 'dario.feliciano@example.net', '(720) 555-0182', 'Littleton, CO 80123', 'txt'],
            ['Opal Strickland', 'opal.strickland@example.com', '(970) 555-0183', 'Aurora, CO 80014', 'rtf'],
            ['Wren Calder', 'wren.calder@example.com', '(303) 555-0181', 'Englewood, CO 80110', 'pdf'],
            [$on['name'], $on['email'], showPhone($on['phone']), 'Denver, CO 80219', 'pdf'],
            ['', '', '', '', 'png'],
            ['Thatcher Bowen', 'thatcher.bowen@example.net', '(719) 555-0184', 'Centennial, CO 80122', 'pdf'],
        ];
        foreach ($docs as $i => [$name, $email, $phone, $city, $ext]) {
            $lines = [$name, $email . ' | Cell: ' . $phone, $city, 'Experience: ' . ['Retail sales associate, 2 years', 'Server and host, 3 years', 'Call center rep, 1 year', 'Barista, 18 months'][$i % 4], 'Skills: talking with people, early mornings'];
            $body = match ($ext) { 'pdf' => demoPdf($lines), 'txt' => implode("\n", $lines) . "\n", 'rtf' => '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 ' . implode('\\par ', $lines) . '\\par}', 'png' => demoPng() };
            $stored = substr(hash('sha256', 'demo-rq-' . $this->seed . '-' . $i), 0, 16) . '.' . $ext; file_put_contents($dir . '/' . $stored, $body); @chmod($dir . '/' . $stored, 0600);
            $fname = $ext === 'png' ? 'scan-' . ($i + 1) . '.png' : ($name !== '' ? str_replace(' ', '_', $name) . '_resume.' . $ext : 'resume.' . $ext);
            $text = $ext === 'png' ? '' : resumeText($dir . '/' . $stored, $ext); $g = resumeFields($text, $fname);
            q('INSERT INTO files (app_id, loc_id, name, stored, mime, size, text, at) VALUES (?,?,?,?,?,?,?,?)', [null, $L['id'], $fname, $stored, RQ_EXT[$ext], strlen($body), $text, $at]);
            $fid = (int) db()->lastInsertId(); $removed = $i === 6;
            q('INSERT INTO rqueue (batch_id, loc_id, file_id, status, readst, first, last, email, phone, city, zip, source, job, rating, notes, removed_reason, removed_note, removed_by, removed_at, read_at, by, at, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$bid, $L['id'], $fid, $removed ? 'removed' : 'open', $text !== '' ? 'done' : 'none', $g['first'], $g['last'], $g['email'], $g['phone'], $g['city'], $g['zip'], 'Indeed', $L['set']['jobs'][0], $i === 0 ? 4 : null,
                 'Met at the made-up job fair; asked about evening shifts.', $removed ? 'Not a fit' : '', $removed ? 'Only looking for remote work' : '', $removed ? 'Priya Lindqvist' : '', $removed ? $at + 600 : null, $at + 30, 'Priya Lindqvist', $at, $at + ($removed ? 600 : 30)]);
        }
    }
    private function save(int $li, array $A, array $E): void {
        $L = $this->L[$li];
        if (in_array($A['status'], ['processed', 'contacting', 'noshow', 'react', 'showed', 'booked'], true) && $A['owner'] === '' && $A['status'] !== 'processed') $A['owner'] = $this->pick($L['callers']);
        if (!empty($A['opted_out'])) $E['out'] = array_values(array_filter($E['out'], fn($o) => $o[2] < $A['updated']));
        q('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, round_id, owner, notes, next_at, tries, removed_reason, prev_status, processed_at, booked_by, hired_at, left_at, left_reason, extra, created, updated, rating, qnote, hold_until, vetted_by, hire_role, start_date, onboard_by, no_email, opted_out, react_at, react_n)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$L['id'], $A['name'], $A['phone'], $A['email'], $A['job'], $A['source'], $A['source_detail'], $A['city'], $A['zip'], $A['applied_at'], $A['status'], $A['round_id'], $A['owner'], $A['notes'], $A['next_at'], $A['tries'],
             $A['removed_reason'], $A['prev_status'], $A['processed_at'], $A['booked_by'], $A['hired_at'], $A['left_at'], $A['left_reason'], '{}', $A['applied_at'], $A['updated'], $A['rating'], $A['qnote'], $A['hold_until'],
             $A['vetted_by'], $A['hire_role'], $A['start_date'], $A['onboard_by'], $A['no_email'], $A['opted_out'], $A['react_at'], $A['react_n']]);
        $id = (int) db()->lastInsertId(); $A['id'] = $id; $A['loc_id'] = $L['id']; $this->made[] = ['id' => $id, 'li' => $li] + $A;
        usort($E['hist'], fn($x, $y) => $x[0] <=> $y[0]);
        foreach ($E['hist'] as [$at, $by, $kind, $data]) q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$id, $L['id'], $at, $by, $kind, jenc($data)]);
        holdNoteSync($id);   /* 11 Dec: the hold note from the made-up "on hold" entry */
        foreach ($E['calls'] as [$at, $by, $o, $note]) q('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', [$id, $L['id'], $at, $by, $o, $note]);
        $ivIds = [];
        foreach ($E['ivs'] as $k => $iv) {
            q('INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, confirmed, booked_by, booked_at, marked_by, marked_at, note, done_by, self, uid, seq) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$id, $L['id'], $L['rounds'][$iv['round']]['id'], $iv['start'], $iv['len'], $iv['status'], $iv['confirmed'], $iv['booked_by'], $iv['booked_at'], $iv['marked_by'], $iv['marked_at'], $iv['note'], $iv['done_by'], $iv['self'], 'hire-demo-' . $id . '-' . $k . '@hiring-desk', $iv['seq']]);
            $ivIds[$k] = (int) db()->lastInsertId();
        }
        foreach ($E['links'] as [$ri, $tok, $by, $at, $exp]) q('INSERT INTO booklinks (app_id, loc_id, round_id, tok_hash, by, at, expires) VALUES (?,?,?,?,?,?,?)', [$id, $L['id'], $L['rounds'][$ri]['id'], hash('sha256', $tok), $by, $at, $exp]);
        if (!empty($E['file'])) {
            $dir = demoDir() . '/files/' . $L['id']; ensureDir(demoDir() . '/files'); ensureDir($dir);
            $stored = substr(hash('sha256', 'demo-file-' . $this->seed . '-' . $id), 0, 16) . '.pdf'; $pdf = demoPdf($E['file']);
            file_put_contents($dir . '/' . $stored, $pdf); @chmod($dir . '/' . $stored, 0600);
            q('INSERT INTO files (app_id, loc_id, name, stored, mime, size, text, at) VALUES (?,?,?,?,?,?,?,?)', [$id, $L['id'], preg_replace('/\s+/', '-', $A['name']) . '-resume.pdf', $stored, 'application/pdf', strlen($pdf), implode("\n", $E['file']), $A['applied_at']]);
        }
        $loc = loc($L['id']); $tpl = [];
        foreach ($E['out'] as [$tkey, $by, $at, $ivk, $due, $vars]) {
            $tpl[$tkey] ??= one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$L['id'], $tkey]); if (!$tpl[$tkey]) continue;
            $iv = $ivk !== null ? one('SELECT * FROM interviews WHERE id = ?', [$ivIds[$ivk]]) : null;
            $r = tplRender($tpl[$tkey], $A, $loc, $iv, $by, $vars);
            $att = ['', ''];
            if ($iv && str_starts_with($tkey, 'booked:')) $att = ['invite.ics', icsDoc('REQUEST', [['UID:' . $iv['uid'], 'SEQUENCE:' . (int) $iv['seq'], 'DTSTAMP:' . gmdate('Ymd\THis\Z', $at), 'DTSTART:' . gmdate('Ymd\THis\Z', (int) $iv['start']),
                'DTEND:' . gmdate('Ymd\THis\Z', (int) $iv['start'] + (int) $iv['len'] * 60), 'SUMMARY:' . icsEsc($L['rounds'][$ivk === null ? 0 : $E['ivs'][$ivk]['round']]['name'] . ' – ' . $L['name']), 'LOCATION:' . icsEsc((string) $L['set']['address']), 'STATUS:CONFIRMED']])];
            $rows = [];
            if ($A['email'] !== '' && !$A['no_email'] && trim($r['body']) !== '') $rows[] = ['email', $A['email'], $r['subject'], $r['body'], 'held: email sending is off (phase 1)', $att];
            if (trim($r['text']) !== '') $rows[] = ['text', $A['phone'], '', $r['text'], 'held: texting is phase 2', ['', '']];
            $ivDone = $iv && $iv['status'] !== 'booked' && str_starts_with($tkey, 'reminder:');
            foreach ($rows as [$c, $to, $sub, $body, $st, $a2]) q('INSERT INTO outbox (app_id, loc_id, at, by, trig, channel, dest, subject, body, due_at, status, iv_id, attach_name, attach) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$id, $L['id'], $at, $by, $tkey, $c, $to, $sub, $body, $due, $ivDone ? 'cancelled' : $st, $iv['id'] ?? null, $a2[0], $a2[1]]);
        }
    }
    /* duplicates to merge: a few new applications whose phone or email matches someone already in */
    private function duplicates(): void {
        $old = array_values(array_filter($this->made, fn($m) => $m['li'] === 0 && in_array($m['status'], ['removed', 'contacting', 'noshow', 'left'], true) && $m['email'] !== ''));
        foreach ([0, 3, 7, 11] as $n => $i) {
            if (!isset($old[$i])) continue; $o = $old[$i]; $L = $this->L[0]; $at = $this->now - $this->r(2, 40) * 3600;
            $byPhone = $n % 2 === 0; [$fn] = explode(' ', $o['name']);
            $name = $n === 3 ? $o['name'] : ($byPhone ? $fn . ' ' . $this->pick(self::LAST) : $o['name']);
            q('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$L['id'], $name, $byPhone ? $o['phone'] : $this->phone(), $byPhone ? '' : $o['email'], $o['job'], $n % 2 ? 'ZipRecruiter' : 'Indeed', '', $o['city'], $o['zip'], $at, 'new', '{}', $at, $at]);
            $id = (int) db()->lastInsertId(); q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$id, $L['id'], $at, 'Mail intake', 'applied', jenc(['via' => 'job-board email', 'source' => $n % 2 ? 'ZipRecruiter' : 'Indeed', 'job' => $o['job']])]);
        }
        /* two that were merged already: the second record removed as "Duplicate (merged into #…)" */
        $tgt = array_values(array_filter($this->made, fn($m) => $m['li'] === 0 && $m['status'] === 'hired'));
        foreach (array_slice($tgt, 0, 2) as $o) {
            $at = (int) $o['applied_at'] + 2 * 86400; if ($at > $this->now) continue;
            q('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, removed_reason, prev_status, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$o['loc_id'], $o['name'], $o['phone'], '', $o['job'], 'Facebook ads', 'Winter hiring – video', '', '', $at, 'removed', 'Duplicate (merged into #' . $o['id'] . ')', 'new', '{}', $at, $at + 7200]);
            $id = (int) db()->lastInsertId();
            q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$id, $o['loc_id'], $at, 'Mail intake', 'applied', jenc(['via' => 'ad form (import)', 'source' => 'Facebook ads', 'job' => $o['job']])]);
            q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$id, $o['loc_id'], $at + 7200, $this->L[0]['callers'][0], 'removed', jenc(['reason' => 'Duplicate'])]);
            q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$o['id'], $o['loc_id'], $at + 7200, $this->L[0]['callers'][0], 'applied again', jenc(['via' => 'merged from #' . $id, 'source' => 'Facebook ads'])]);
        }
    }
    /* typed-in monthly spend per paid source, so cost per application, show and hire show in the Source report */
    private function spend(): void {
        $m = $this->dt($this->now)->modify('first day of this month');
        for ($i = 0; $i < 4; $i++, $m = $m->modify('-1 month')) foreach ($this->L as $li => $L)
            foreach (['Indeed' => [650, 900], 'Facebook ads' => [400, 700], 'ZipRecruiter' => [300, 450], 'Instagram ads' => [180, 340]] as $src => [$a, $b])
                q('INSERT INTO spend (loc_id, month, source, amount) VALUES (?,?,?,?)', [$L['id'], $m->format('Y-m'), $src, round($this->r($a, $b) * ($li === 0 ? 1 : .35), 2)]);
    }
    /* job-board emails taken in: one done, one waiting for a fix */
    private function mailIn(): void {
        $S = demoSamples(); $L = $this->L[0]; ensureDir(demoDir() . '/mail');
        $kofi = str_replace(['Marisol Fairbanks', 'marisol.fairbanks@example.com', '(720) 555-0198', 'Littleton, CO 80120'], ['Kofi Haddad', 'kofi.haddad@example.net', '(303) 555-0189', 'Englewood, CO 80113'], $S['indeed-new-application.eml'][1]);
        foreach ([[$kofi, 'done'], [$S['board-missing-contact.eml'][1], 'needs fix']] as $i => [$raw, $st]) { $fn = 'mail/demo-' . $i . '.eml'; file_put_contents(demoDir() . '/' . $fn, $raw); @chmod(demoDir() . '/' . $fn, 0600);
            $p = emlParse($raw, loc($L['id'])); $at = $this->now - (3 - $i) * 3600; $app = null;
            if ($st === 'done') { $f = $p['fields']; q('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                    [$L['id'], $f['name'], $f['phone'], $f['email'], $f['job'], $f['source'], $f['source_detail'], $f['city'], $f['zip'], $at, 'new', '{}', $at, $at]);
                $app = (int) db()->lastInsertId(); q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', [$app, $L['id'], $at, 'Mail intake', 'applied', jenc(['via' => 'job-board email', 'source' => $f['source'], 'job' => $f['job']])]); }
            q('INSERT INTO mailin (loc_id, at, by, raw, parsed, status, app_id) VALUES (?,?,?,?,?,?,?)', [$L['id'], $at, 'Mail intake', $fn, jenc($p), $st, $app]);
        }
    }
}

/* a one-page PDF with the lines (Helvetica, the same shape the tests use) */
function demoPdf(array $lines): string {
    $content = 'BT /F1 12 Tf 72 720 Td ' . implode(' ', array_map(fn($l, $i) => ($i ? '0 -16 Td ' : '') . '(' . preg_replace('/[()\\\\]/', '\\\\$0', iconv('UTF-8', 'ASCII//TRANSLIT', $l) ?: $l) . ') Tj', $lines, array_keys($lines))) . ' ET';
    $z = gzcompress($content);
    $objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'];
    $o = "%PDF-1.4\n"; foreach ($objs as $i => $b) $o .= ($i + 1) . " 0 obj\n$b\nendobj\n";
    return $o . "4 0 obj\n<< /Length " . strlen($z) . " /Filter /FlateDecode >>\nstream\n" . $z . "\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n";
}
/* a small made-up PNG (a grey page with nothing to read), for the demo resume queue */
function demoPng(): string {
    $w = 40; $h = 52; $raw = ''; for ($y = 0; $y < $h; $y++) $raw .= "\0" . str_repeat("\xEE", $w);
    $chunk = fn(string $t, string $d) => pack('N', strlen($d)) . $t . $d . pack('N', crc32($t . $d));
    return "\x89PNG\r\n\x1A\n" . $chunk('IHDR', pack('NNCCCCC', $w, $h, 8, 0, 0, 0, 0)) . $chunk('IDAT', (string) gzcompress($raw)) . $chunk('IEND', '');
}
/* made-up intake samples: name => [mime, bytes]. The emails are our own invented ones in the general shape of job-board notices. */
function demoSamples(): array {
    $eml = fn(string $from, string $subject, string $body, string $replyTo = '', string $ct = 'text/plain; charset=utf-8') => "From: $from\r\nTo: hiring-englewood@example.com\r\nSubject: $subject\r\n"
        . ($replyTo !== '' ? "Reply-To: $replyTo\r\n" : '') . "Date: Mon, 7 Dec 2026 09:14:00 -0700\r\nMIME-Version: 1.0\r\nContent-Type: $ct\r\n\r\n" . str_replace("\n", "\r\n", $body);
    $S = [];
    $S['indeed-new-application.eml'] = ['message/rfc822', $eml('Indeed <alerts@indeed.example.com>', 'New application: Sales representative - Marisol Fairbanks',
        "Marisol Fairbanks applied to your job Sales representative in Englewood, CO.\n\nName: Marisol Fairbanks\nPhone: (720) 555-0198\nEmail: marisol.fairbanks@example.com\nLocation: Littleton, CO 80120\n\nView the full application on the board.", 'marisol.fairbanks@example.com')];
    $S['ziprecruiter-candidate.eml'] = ['message/rfc822', $eml('"ZipRecruiter" <notices@ziprecruiter.example.com>', 'Desmond Okonkwo applied to Event booth rep',
        "--b1\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<p>Desmond Okonkwo has applied to Event booth rep.</p><table><tr><td>Phone</td><td>: 303-555-0197</td></tr><tr><td>Email</td><td>: desmond.okonkwo@example.net</td></tr><tr><td>City</td><td>: Aurora, CO 80014</td></tr></table>\r\n--b1--\r\n",
        '', 'multipart/alternative; boundary="b1"')];
    $S['ad-lead-form.eml'] = ['message/rfc822', $eml('Lead forms <leads@ads.example.net>', 'New lead: Winter hiring – video',
        "A new lead came in from your form.\n\nFull name: Selah Pemberton\nPhone number: 970-555-0196\nEmail: selah.pemberton@example.com\nJob: Sales representative\nCity: Englewood, CO 80110")];
    $S['board-missing-contact.eml'] = ['message/rfc822', $eml('Some Board <jobs@board.example.com>', 'You have a new applicant', "Someone applied to Sales representative. Log in to the board to see their details.")];
    $S['resume-tobias-quintero.pdf'] = ['application/pdf', demoPdf(['Tobias Quintero', 'tobias.quintero@example.com | (719) 555-0195', 'Colorado Springs, CO 80909', 'Experience: Retail sales associate, 2 years', 'Skills: talking with people'])];
    $S['resume-anika-redfern.pdf'] = ['application/pdf', demoPdf(['Anika Redfern', 'anika.redfern@example.net | (303) 555-0194', 'Centennial, CO 80122', 'Experience: Server, 3 years', 'Skills: Spanish and English'])];
    $S['import-sample.csv'] = ['text/csv', "First name,Last name,Phone,Email,Position,Source,Date applied,Notes\r\n"
        . "Harper,Vance,(303) 555-0193,harper.vance@example.com,Sales representative,Import,2026-11-02,Old list\r\n"
        . "Ronan,Escobar,720.555.0192,ronan.escobar@example.net,Event booth rep,Import,2026-11-09,\r\n"
        . "Ivy,Hartley,9705550191,,Sales representative,Import,2026-11-15,No email given\r\n"
        . "Marisol,Fairbanks,(720) 555-0198,marisol.fairbanks@example.com,Sales representative,Import,2026-11-20,Same person as the Indeed sample\r\n"];
    return $S;
}
