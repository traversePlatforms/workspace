<?php
/* Hiring desk: the Dashboard and the Message scheduler (10 Dec 2026, Cai via Matthew). Required by hire.php; never opened on its own (404).
 *
 * Dashboard: a snapshot of one office's day from the desk's own data, grouped the way the work flows: Leads, Calls, then each interview round
 * in order (1st interview, 2nd interview, Final round, Orientation, ...), Brought on board, and what is coming up (next day, next 7 days).
 * A range: today (default), yesterday, this week (Monday on), in the office's time zone. Every number lists its people (tap a tile).
 * In place of her old ADA tiles: "1st Rounds Booked / Showed" = the first round's Booked / Showed; "Invited back" and "2nd / Final Rounds
 * Booked" = a later round's Booked; "Starts / Starts Showed" = Orientation's Booked / Showed; "Hired" = Brought on board; "Today's Leads" =
 * New leads; "Contacts" = everyone on the desk; "Next Day / Next Week" = Coming up. Her tracks (Charity, IBRE) are the location's job
 * titles: with more than one job, each tile also shows its count per job.
 *
 * Message scheduler: an admin picks a template, a time, the days of the week, Emails (and SMS, which stays off: texting is off), and who it
 * goes to (a day's interviews in a round, everyone in a status, or one of the Call Hub's tiles). At that time on those days (the office's
 * time zone, Mountain for Englewood) a run makes the list of who would get it and keeps it in the run log (schedruns), so it can be checked.
 * Nothing goes to anyone: until Matthew turns on "Email for the scheduler" (owner only, per location; kv sched.email.<location>) a run is a
 * dry run (the list only, nothing written). With it on, the messages are written to the outbox like every other message, held, since the
 * desk's email sending is itself off in phase 1. Runs come from the screens (with the sweep) and from `php hire.php tick` (the cloud
 * computer's timer, every 15 minutes). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

/* ---- the dashboard ---- */
const DASH_RANGES = ['today' => 'Today', 'yesterday' => 'Yesterday', 'week' => 'This week'];
function dashRange(DateTimeZone $tz, string $range, int $now): array {
    $d0 = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0);
    if ($range === 'yesterday') return [$d0->modify('-1 day'), $d0];
    if ($range === 'week') { $m = $d0->modify('-' . ((int) $d0->format('N') - 1) . ' days'); return [$m, $m->modify('+7 days')]; }
    return [$d0, $d0->modify('+1 day')];
}
function dashboard(int $locId, string $range, ?int $now = null): array {
    $now ??= time(); $l = loc($locId); $s = locSettings($l); $tz = tzOf($l); $range = isset(DASH_RANGES[$range]) ? $range : 'today';
    [$d0, $d1] = dashRange($tz, $range, $now); $a = $d0->getTimestamp(); $z = $d1->getTimestamp();
    $jobs = array_values(array_unique(array_filter(array_merge((array) $s['jobs'], array_column(all("SELECT DISTINCT job FROM applicants WHERE loc_id = ? AND job <> '' AND status <> 'removed'", [$locId]), 'job')))));
    $jobOf = []; foreach (all('SELECT id, job FROM applicants WHERE loc_id = ?', [$locId]) as $r) $jobOf[(int) $r['id']] = (string) $r['job'];
    $byJob = count($jobs) > 1;
    $tile = function (string $k, string $label, array $ids, ?int $n = null, string $hint = '') use ($jobOf, $byJob, $jobs): array {
        $ids = array_values(array_unique(array_map('intval', $ids))); $t = ['k' => $k, 'label' => $label, 'n' => $n ?? count($ids), 'ids' => $ids, 'hint' => $hint];
        if ($byJob && $ids) { $by = []; foreach ($ids as $i) { $j = $jobOf[$i] ?? ''; $by[$j !== '' ? $j : '(no job)'] = ($by[$j !== '' ? $j : '(no job)'] ?? 0) + 1; } $t['by'] = $by; }
        return $t;
    };
    $col = fn(string $sql, array $args) => array_map('intval', array_column(all($sql, $args), 'id'));
    $S = [];
    /* Leads */
    $S[] = ['key' => 'leads', 'title' => 'Leads', 'tiles' => [
        $tile('leads', 'New leads', $col('SELECT id FROM applicants WHERE loc_id = ? AND applied_at >= ? AND applied_at < ?', [$locId, $a, $z]), null, 'Applied in the range'),
        $tile('processed', 'Processed', $col('SELECT id FROM applicants WHERE loc_id = ? AND processed_at >= ? AND processed_at < ?', [$locId, $a, $z]), null, 'Saved to the call list (or put on hold) from New to process on the Call Hub'),
        $tile('waiting', 'Waiting to process', $col("SELECT id FROM applicants WHERE loc_id = ? AND status = 'new'", [$locId]), null, 'Right now'),
        ['k' => 'contacts', 'label' => 'Contacts', 'n' => (int) val("SELECT COUNT(*) FROM applicants WHERE loc_id = ? AND status <> 'removed'", [$locId]), 'ids' => [], 'hint' => 'Everyone on the desk (not removed), right now'],
    ]];
    /* Calls */
    $calls = all('SELECT app_id, outcome FROM calls WHERE loc_id = ? AND at >= ? AND at < ?', [$locId, $a, $z]);
    $cids = fn(array $os) => array_map(fn($c) => (int) $c['app_id'], array_filter($calls, fn($c) => !$os || in_array($c['outcome'], $os, true)));
    $ccount = fn(array $os) => count(array_filter($calls, fn($c) => !$os || in_array($c['outcome'], $os, true)));
    $S[] = ['key' => 'calls', 'title' => 'Calls', 'tiles' => [
        $tile('calls', 'Calls made', $cids([]), $ccount([])),
        $tile('connected', 'Connected', $cids(CONNECTED), $ccount(CONNECTED), 'Booked, call back or not interested'),
        $tile('lm', 'Left message', $cids(LEFT_MSG), $ccount(LEFT_MSG)),
        $tile('noanswer', 'No answer', $cids(['noanswer']), $ccount(['noanswer'])),
        $tile('links', 'Booking links sent', $cids(['link']), $ccount(['link'])),
        $tile('offhold', 'Came off hold', $col("SELECT DISTINCT app_id AS id FROM history WHERE loc_id = ? AND kind = 'off hold' AND at >= ? AND at < ?", [$locId, $a, $z]), null, 'Back on the call list from On hold'),
    ]];
    /* each round, in order */
    foreach (rounds($locId) as $i => $r) {
        $rid = (int) $r['id']; $iv = fn(string $w, array $args) => array_map('intval', array_column(all("SELECT app_id FROM interviews WHERE round_id = $rid AND $w", $args), 'app_id'));
        $first = $i === 0;
        $S[] = ['key' => 'round' . $rid, 'title' => $r['name'], 'round' => $rid, 'tiles' => [
            $tile('booked', $first ? 'Booked' : 'Invited back (booked)', $iv("booked_at >= ? AND booked_at < ? AND status <> 'rescheduled'", [$a, $z]), null, 'Bookings made in the range' . ($first ? '' : ', for this round')),
            $tile('sched', 'On the calendar', $iv("start >= ? AND start < ? AND status IN ('booked','showed','noshow')", [$a, $z]), null, 'Interviews in the range'),
            $tile('confirmed', 'Confirmed', $iv("start >= ? AND start < ? AND confirmed = 1 AND status IN ('booked','showed','noshow')", [$a, $z])),
            $tile('arrived', 'Checked in', $iv('arrived_at >= ? AND arrived_at < ?', [$a, $z]), null, 'Checked in with the QR code at the office (1 Jan 2027)'),
            $tile('showed', 'Showed', $iv("start >= ? AND start < ? AND status = 'showed'", [$a, $z])),
            $tile('noshow', 'No-show', $iv("start >= ? AND start < ? AND status = 'noshow'", [$a, $z])),
        ]];
    }
    /* brought on board */
    $S[] = ['key' => 'board', 'title' => 'Brought on board', 'tiles' => [
        $tile('hired', 'Brought on board', $col('SELECT id FROM applicants WHERE loc_id = ? AND hired_at >= ? AND hired_at < ?', [$locId, $a, $z]), null, 'Hired in the range'),
        $tile('left', 'Left', $col('SELECT id FROM applicants WHERE loc_id = ? AND left_at >= ? AND left_at < ?', [$locId, $a, $z])),
    ]];
    /* coming up (from today, whatever the range) */
    $t0 = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0); $n1 = $t0->modify('+1 day')->getTimestamp(); $n2 = $t0->modify('+2 days')->getTimestamp(); $n8 = $t0->modify('+8 days')->getTimestamp();
    $up = []; foreach (rounds($locId) as $r) {
        $q = fn(int $x, int $y) => array_map('intval', array_column(all("SELECT app_id FROM interviews WHERE round_id = ? AND status = 'booked' AND start >= ? AND start < ?", [$r['id'], $x, $y]), 'app_id'));
        $up[] = $tile('next' . $r['id'], $r['name'] . ': next day', $q($n1, $n2), null, 'Booked for tomorrow');
        $up[] = $tile('week' . $r['id'], $r['name'] . ': next 7 days', $q($n1, $n8), null, 'Booked from tomorrow through a week out');
    }
    $S[] = ['key' => 'next', 'title' => 'Coming up', 'tiles' => $up];
    return ['range' => $range, 'label' => DASH_RANGES[$range], 'from' => $d0->format('Y-m-d'), 'to' => $d1->modify('-1 day')->format('Y-m-d'), 'updated' => $now, 'tz' => $tz->getName(),
        'byJob' => $byJob, 'jobs' => $jobs, 'sections' => $S];
}

/* ---- the message scheduler ---- */
const SCHED_WHO = ['iv' => 'Interviews on a day', 'status' => 'Everyone in a status', 'tile' => 'A Call Hub list'];
const SCHED_DAYS = [0 => 'today', 1 => 'tomorrow', 2 => 'in 2 days'];
const SCHED_MAX = 500;
/* 17 Dec 2026: Blank and ADA export are always a dry run, whatever the switch says (keyed on the store) */
function schedEmailOn(int $locId): bool { return !in_array(storeName(), ['blank', 'ada'], true) && (bool) kvGet('sched.email.' . $locId, false); }
function schedCfg(array $row): array {
    $c = json_decode((string) $row['cfg'], true) ?: [];
    return $c + ['tkey' => '', 'time' => '09:00', 'days' => [1, 2, 3, 4, 5], 'email' => true, 'sms' => false, 'who' => ['kind' => 'iv', 'round' => 0, 'day' => 1, 'status' => '', 'tile' => '']];
}
/* the settings from a request, checked; SMS is never on (texting is off) */
function schedClean(int $locId, array $in): array {
    $tk = (string) ($in['tkey'] ?? ''); $t = one('SELECT tkey, body, subject FROM templates WHERE loc_id = ? AND tkey = ?', [$locId, $tk]);
    if (!$t) fail('Pick a message (a template).'); if (trim((string) $t['body']) === '') fail('That template has no email words (Admin, Templates).');
    $time = (string) ($in['time'] ?? ''); if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) fail('The time, as HH:MM.');
    $days = array_values(array_unique(array_filter(array_map('intval', (array) ($in['days'] ?? [])), fn($d) => $d >= 1 && $d <= 7))); sort($days); if (!$days) fail('Pick at least one day.');
    if (empty($in['email'])) fail('Tick Emails (texting is off, so SMS cannot carry it).');
    $w = (array) ($in['who'] ?? []); $kind = (string) ($w['kind'] ?? ''); if (!isset(SCHED_WHO[$kind])) fail('Pick who it goes to.');
    $who = ['kind' => $kind, 'round' => 0, 'day' => 1, 'status' => '', 'tile' => ''];
    if ($kind === 'iv') { $rid = (int) ($w['round'] ?? 0); if ($rid && !one('SELECT id FROM rounds WHERE id = ? AND loc_id = ?', [$rid, $locId])) fail('Pick one of this location\'s rounds.'); $who['round'] = $rid; $who['day'] = max(0, min(2, (int) ($w['day'] ?? 1))); }
    if ($kind === 'status') { $st = (string) ($w['status'] ?? ''); if (!isset(STATUSES[$st]) || in_array($st, ['removed', 'left'], true)) fail('Pick a status.'); $who['status'] = $st; }
    if ($kind === 'tile') { $tl = (string) ($w['tile'] ?? ''); if (!isset(CALL_TILES[$tl])) fail('Pick a Call Hub list.'); $who['tile'] = $tl; }
    return ['tkey' => $tk, 'time' => $time, 'days' => $days, 'email' => true, 'sms' => false, 'who' => $who];
}
function schedWhoText(int $locId, array $c): string {
    $w = $c['who'];
    if ($w['kind'] === 'iv') return ($w['round'] ? (string) val('SELECT name FROM rounds WHERE id = ?', [$w['round']]) : 'Every round') . ' interviews ' . SCHED_DAYS[$w['day']] . ' (still booked)';
    if ($w['kind'] === 'status') return 'Everyone ' . (STATUSES[$w['status']] ?? $w['status']);
    return 'Call Hub: ' . (CALL_TILES[$w['tile']] ?? $w['tile']);
}
/* who it goes to now: [applicant, interview or null] pairs */
function schedAudience(int $locId, array $c, int $now): array {
    $w = $c['who']; $out = [];
    if ($w['kind'] === 'iv') {
        $tz = tzOf(loc($locId)); $d = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0)->modify('+' . (int) $w['day'] . ' days');
        $rows = all("SELECT * FROM interviews WHERE loc_id = ? AND status = 'booked' AND start >= ? AND start < ?" . ($w['round'] ? ' AND round_id = ' . (int) $w['round'] : '') . ' ORDER BY start, id LIMIT ' . SCHED_MAX, [$locId, $d->getTimestamp(), $d->modify('+1 day')->getTimestamp()]);
        foreach ($rows as $iv) $out[] = [app((int) $iv['app_id']), $iv];
    } elseif ($w['kind'] === 'status') {
        foreach (all('SELECT * FROM applicants WHERE loc_id = ? AND status = ? ORDER BY applied_at DESC LIMIT ' . SCHED_MAX, [$locId, $w['status']]) as $a) $out[] = [$a, null];
    } else {
        $ids = array_keys(array_filter(callStates([$locId]), fn($v) => $v === $w['tile']));
        foreach (array_slice($ids, 0, SCHED_MAX) as $id) $out[] = [app((int) $id), null];
    }
    return $out;
}
/* one run: the list of who would get it (each with the subject it would carry, or why not); with the scheduler's email on, also written
   to the outbox (held). $go false = a preview (nothing kept). */
function schedRun(array $row, int $now, string $by, bool $go, string $why = 'its time'): array {
    $locId = (int) $row['loc_id']; $c = schedCfg($row); $l = loc($locId); $emailOn = schedEmailOn($locId);
    $t = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$locId, $c['tkey']]);
    $items = []; $n = 0; $written = 0;
    foreach (schedAudience($locId, $c, $now) as [$a, $iv]) {
        $it = ['id' => (int) $a['id'], 'name' => (string) $a['name'], 'to' => (string) $a['email']] + ($iv ? ['when' => (int) $iv['start']] : []);
        if (!$t) $it['skip'] = 'the template is gone';
        elseif (!empty($a['opted_out'])) $it['skip'] = 'asked not to be contacted';
        elseif ((int) $a['no_email'] || $a['email'] === '') $it['skip'] = 'no email';
        else {
            $r = tplRender($t, $a, $l, $iv, $by, ['{booking_link}' => '(their private booking link, made when it is written)', '{questionnaire_link}' => '(their private questionnaire link, made when it is written)']);
            $it['subject'] = $r['subject']; $n++;
            if ($go && $emailOn) { $q = queueMsg($a, $c['tkey'], $by, $iv, null, ['channels' => ['email'], 'trig' => 'scheduler: ' . $row['name']]); $written += $q; if ($q) hist($a, $by, 'message queued', ['scheduler' => $row['name']]); }
        }
        $items[] = $it;
    }
    $mode = !$emailOn ? 'dry run' : 'written to the outbox (held)';
    $res = ['n' => $n, 'skipped' => count($items) - $n, 'mode' => $mode, 'emailOn' => $emailOn, 'written' => $written, 'items' => $items, 'who' => schedWhoText($locId, $c), 'sms' => 'off: texting is off'];
    if ($go) {
        $day = (new DateTimeImmutable('@' . $now))->setTimezone(tzOf($l))->format('Y-m-d');
        q('INSERT INTO schedruns (sched_id, loc_id, at, day, mode, n, items) VALUES (?,?,?,?,?,?,?)', [$row['id'], $locId, $now, $day, $mode . ($why !== 'its time' ? ' (' . $why . ')' : ''), $n, jenc($items)]);
        q('DELETE FROM schedruns WHERE sched_id = ? AND id NOT IN (SELECT id FROM schedruns WHERE sched_id = ? ORDER BY id DESC LIMIT 60)', [$row['id'], $row['id']]);
        logLine('audit.log', ['at' => $now, 'by' => $by, 'kind' => 'scheduler run', 'loc' => $locId, 'schedule' => (int) $row['id'], 'mode' => $mode, 'people' => $n, 'written' => $written, 'why' => $why]);
    }
    return $res;
}
/* the next time a schedule runs, from now (null when it has no days) */
function schedNext(array $row, int $now): ?int {
    $c = schedCfg($row); $tz = tzOf(loc((int) $row['loc_id'])); [$hh, $mm] = array_map('intval', explode(':', $c['time']));
    $d = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0);
    for ($i = 0; $i < 8; $i++, $d = $d->modify('+1 day')) { if (!in_array((int) $d->format('N'), $c['days'], true) || ($i === 0 && ($row['last_day'] ?? '') === $d->format('Y-m-d'))) continue; return $d->setTime($hh, $mm)->getTimestamp(); }
    return null;
}
/* every schedule whose time has come today and has not run today: run it (from the screens with the sweep, and `php hire.php tick`) */
function schedTick(bool $force = false, ?int $now = null): array {
    $now ??= time(); if (!$force && (int) kvGet('sched.at', 0) > $now - 120) return ['skipped' => true];
    kvSet('sched.at', $now); $ran = [];
    foreach (all('SELECT * FROM schedules WHERE active = 1') as $row) {
        $c = schedCfg($row); $l = one('SELECT * FROM locations WHERE id = ?', [$row['loc_id']]); if (!$l) continue;
        $d = (new DateTimeImmutable('@' . $now))->setTimezone(tzOf($l)); $day = $d->format('Y-m-d');
        if ($row['last_day'] === $day || !in_array((int) $d->format('N'), $c['days'], true) || $d->format('H:i') < $c['time']) continue;
        tx(function () use ($row, $day, $now, &$ran) {
            $cur = one('SELECT * FROM schedules WHERE id = ?', [$row['id']]); if (!$cur || $cur['last_day'] === $day || (int) $cur['active'] !== 1) return;   /* another tick got it first */
            q('UPDATE schedules SET last_day = ? WHERE id = ?', [$day, $row['id']]);
            $r = schedRun($cur, $now, 'Message scheduler', true); $ran[] = ['id' => (int) $row['id'], 'n' => $r['n'], 'mode' => $r['mode']];
        });
    }
    return ['ran' => $ran];
}
/* what the Admin screen shows for one schedule */
function schedOut(array $row, int $now): array {
    $c = schedCfg($row); $last = one('SELECT id, at, day, mode, n FROM schedruns WHERE sched_id = ? ORDER BY id DESC LIMIT 1', [$row['id']]);
    $tn = (string) (val('SELECT name FROM templates WHERE loc_id = ? AND tkey = ?', [$row['loc_id'], $c['tkey']]) ?? '');
    return ['id' => (int) $row['id'], 'name' => $row['name'], 'active' => (int) $row['active'], 'cfg' => $c, 'tname' => $tn !== '' ? $tn : $c['tkey'] . ' (gone)', 'who' => schedWhoText((int) $row['loc_id'], $c),
        'next' => (int) $row['active'] === 1 ? schedNext($row, $now) : null, 'last' => $last ? ['at' => (int) $last['at'], 'mode' => $last['mode'], 'n' => (int) $last['n']] : null, 'by' => $row['by'], 'updated' => (int) $row['updated']];
}
/* save (new or edit): a schedule whose time already passed today starts tomorrow (saving never sends a run straight away) */
function schedSave(int $locId, array $b, string $by, int $now): int {
    $name = oneLine($b['name'] ?? '', 80); if ($name === '') fail('A name for it.');
    $c = schedClean($locId, (array) ($b['cfg'] ?? [])); $active = array_key_exists('active', $b) ? (!empty($b['active']) ? 1 : 0) : 1;
    $d = (new DateTimeImmutable('@' . $now))->setTimezone(tzOf(loc($locId))); $lastDay = $d->format('H:i') >= $c['time'] ? $d->format('Y-m-d') : '';
    $id = (int) ($b['id'] ?? 0);
    if ($id) {
        $cur = one('SELECT * FROM schedules WHERE id = ? AND loc_id = ? AND active >= 0', [$id, $locId]); if (!$cur) fail('No such schedule.', 404);
        $keep = $cur['last_day'] === $d->format('Y-m-d') ? $cur['last_day'] : $lastDay;
        q('UPDATE schedules SET name = ?, active = ?, cfg = ?, updated = ?, last_day = ? WHERE id = ?', [$name, $active, jenc($c), $now, $keep, $id]);
    } else {
        if ((int) val('SELECT COUNT(*) FROM schedules WHERE loc_id = ? AND active >= 0', [$locId]) >= 40) fail('Up to 40 schedules per location.');
        q('INSERT INTO schedules (loc_id, name, active, cfg, by, at, updated, last_day) VALUES (?,?,?,?,?,?,?,?)', [$locId, $name, $active, jenc($c), $by, $now, $now, $lastDay]); $id = (int) db()->lastInsertId();
    }
    logLine('audit.log', ['at' => $now, 'by' => $by, 'kind' => 'schedule saved', 'loc' => $locId, 'schedule' => $id, 'active' => $active]);
    return $id;
}
