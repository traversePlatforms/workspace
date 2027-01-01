<?php
/* Hiring desk: the QR-code check-in (1 Jan 2027; Cai Silva, Head of Talent Acquisition: "Can we have a qr code linked to the calendar for
 * candidates to check in with like we do for ada?"). SPEC: matthew/hiring-system/SPEC.md, "QR check-in". Required by lib.php.
 *
 * One check-in link per location and store: checkin/?l=<location slug>&k=<key>. The key is 24 hex made from a secret file in the store's
 * own folder (checkin.secret, 0600, never in the database) and a random nonce kept in kv checkin.<location id> with the key's sha256. The
 * page checks the key against that hash only. The admin screen makes the key again from the secret and the nonce (so the poster can be
 * printed again); Reset picks a new nonce, which kills every old poster. A key made in Demo, Blank or ADA export carries that store's
 * prefix ("demo-" ...), as booking links do, and opens only that store.
 *
 * The check-in: the candidate types the phone (or email) they applied with. The desk looks for their interview at THAT location, TODAY
 * (the location's time zone), booked, starting between CHECKIN_AFTER ago and CHECKIN_BEFORE ahead (2 hours before the start to 1 hour
 * after). Match: interviews.arrived_at / arrived_via = 'qr', a history line, and an alert to the interview's interviewer (done by),
 * else the location's admins. No match: an alert to the location's admins and interviewers with what they typed (a walk-in). The page says
 * nothing else about anyone. Nothing is ever sent (no email, text or call); alerts stay inside the desk. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const CHECKIN_BEFORE = 7200;   /* from 2 hours before the start */
const CHECKIN_AFTER = 3600;    /* to 1 hour after it */
const CHECKIN_BY = 'Applicant (check-in)';
const CI_WALKIN_HOUR = 20;     /* walk-in alerts per location per hour, at most (the page still answers) */

/* the store's check-in secret (made once, 0600; a lost file just means new keys) */
function ciSecret(): string {
    ensureDir(dataDir()); $f = dataDir() . '/checkin.secret';
    if (!is_file($f)) { $h = @fopen($f, 'x'); if ($h) { fwrite($h, bin2hex(random_bytes(32))); fclose($h); @chmod($f, 0600); } }
    $s = trim((string) @file_get_contents($f)); if (strlen($s) < 32) throw new RuntimeException('No check-in secret.');
    return $s;
}
function ciRaw(int $locId, string $nonce): string { return substr(hash_hmac('sha256', 'checkin|' . $locId . '|' . $nonce, ciSecret()), 0, 24); }
function ciState(int $locId): ?array { $s = kvGet('checkin.' . $locId, null); return is_array($s) && ($s['hash'] ?? '') !== '' ? $s : null; }
/* a new key for a location (the old one stops working) */
function ciMake(int $locId, string $by, string $why = 'made'): array {
    $nonce = bin2hex(random_bytes(12)); $raw = ciRaw($locId, $nonce); $now = time();
    kvSet('checkin.' . $locId, ['nonce' => $nonce, 'hash' => hash('sha256', $raw), 'at' => $now, 'by' => $by]);
    logLine('audit.log', ['at' => $now, 'by' => $by, 'kind' => 'check-in link ' . $why, 'loc' => $locId]);
    return ciState($locId);
}
function ciUrl(array $loc, string $raw): string { return deskBase() . 'checkin/?l=' . rawurlencode((string) $loc['slug']) . '&k=' . tokPrefix() . $raw; }
/* the admin screen: the link (made the first time an admin looks) */
function ciGet(array $loc, string $by): array {
    $lid = (int) $loc['id']; $st = ciState($lid);
    if (!$st || !hash_equals((string) $st['hash'], hash('sha256', ciRaw($lid, (string) $st['nonce'])))) $st = ciMake($lid, $by, $st ? 'made again (the secret changed)' : 'made');
    $raw = ciRaw($lid, (string) $st['nonce']);
    return ['url' => ciUrl($loc, $raw), 'at' => (int) $st['at'], 'by' => (string) $st['by'], 'slug' => (string) $loc['slug'], 'name' => (string) $loc['name'],
        'window' => ['before' => CHECKIN_BEFORE / 60, 'after' => CHECKIN_AFTER / 60]];
}
/* the page: the location behind a slug and a key (the key without its store prefix), or null */
function ciFind(string $slug, string $raw): ?array {
    if (!preg_match('/^[a-z0-9-]{1,60}$/', $slug) || !preg_match('/^[a-f0-9]{24}$/', $raw)) return null;
    $l = one('SELECT * FROM locations WHERE slug = ?', [$slug]); if (!$l) return null;
    $st = ciState((int) $l['id']);
    return $st && hash_equals((string) $st['hash'], hash('sha256', $raw)) ? $l : null;
}
/* "Jordan D." */
function shortName(string $n): string { $p = preg_split('/\s+/', trim($n)) ?: []; if (!$p || $p[0] === '') return 'Someone'; $last = count($p) > 1 ? end($p) : ''; return $p[0] . ($last !== '' ? ' ' . mb_strtoupper(mb_substr($last, 0, 1)) . '.' : ''); }
/* who hears about an arrival: the people named as its interviewer (done by, else the round's "who runs it"), else the location's admins, else the owner */
function ciWho(array $iv): array {
    $who = trim((string) ($iv['done_by'] ?? '')); if ($who === '') $who = (string) (roundCfg(one('SELECT * FROM rounds WHERE id = ?', [$iv['round_id']]) ?? ['cfg' => '{}'])['who'] ?? '');
    $ppl = all("SELECT DISTINCT p.* FROM people p JOIN roles r ON r.person_id = p.id WHERE p.active = 1 AND r.loc_id = ? AND r.role IN ('interviewer', 'admin')", [$iv['loc_id']]);
    $hit = array_values(array_filter($ppl, fn($p) => $who !== '' && runsIt($who, (string) $p['name']))); if ($hit) return $hit;
    $adm = all("SELECT p.* FROM people p JOIN roles r ON r.person_id = p.id WHERE p.active = 1 AND r.loc_id = ? AND r.role = 'admin' GROUP BY p.id", [$iv['loc_id']]);
    return $adm ?: all('SELECT * FROM people WHERE owner = 1 AND active = 1');
}
function ciWalkWho(int $locId): array {
    $p = all("SELECT p.* FROM people p JOIN roles r ON r.person_id = p.id WHERE p.active = 1 AND r.loc_id = ? AND r.role IN ('admin', 'interviewer') GROUP BY p.id", [$locId]);
    return $p ?: all('SELECT * FROM people WHERE owner = 1 AND active = 1');
}
/* what they typed, read as a phone or an email: [column, value, shown] or null */
function ciValue(string $typed): ?array {
    $t = trim($typed); if ($t === '' || mb_strlen($t) > 200) return null;
    if (str_contains($t, '@')) { $e = normEmail($t); return $e === '' ? null : ['email', $e, $e]; }
    $p = normPhone($t); return $p === '' ? null : ['phone', $p, showPhone($p)];
}
/* the check-in itself. Returns state ok | already | none | bad, with the interview's time for ok / already, and nothing else */
function ciCheckIn(array $loc, string $typed, int $now, string $via = 'qr'): array {
    $v = ciValue($typed); if (!$v) return ['state' => 'bad'];
    [$col, $val, $shown] = $v; $lid = (int) $loc['id']; $tz = tzOf($loc); $today = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->format('Y-m-d');
    return tx(function () use ($col, $val, $shown, $lid, $loc, $tz, $today, $now, $via) {
        $w = $col === 'email' ? 'LOWER(a.email) = ?' : 'a.phone = ?';
        $rows = all("SELECT i.*, a.name, r.name AS round_name FROM interviews i JOIN applicants a ON a.id = i.app_id JOIN rounds r ON r.id = i.round_id
            WHERE i.loc_id = ? AND a.loc_id = ? AND $w AND i.status IN ('booked', 'showed') AND i.start >= ? AND i.start <= ?", [$lid, $lid, $val, $now - CHECKIN_AFTER, $now + CHECKIN_BEFORE]);
        $rows = array_values(array_filter($rows, fn($r) => (new DateTimeImmutable('@' . $r['start']))->setTimezone($tz)->format('Y-m-d') === $today));
        usort($rows, fn($x, $y) => [$x['status'] === 'booked' ? 0 : 1, abs((int) $x['start'] - $now)] <=> [$y['status'] === 'booked' ? 0 : 1, abs((int) $y['start'] - $now)]);
        if (!$rows) { ciWalkin($loc, $col, $val, $shown, $now); return ['state' => 'none']; }
        $iv = $rows[0]; $time = (new DateTimeImmutable('@' . $iv['start']))->setTimezone($tz)->format('g:i a');
        if ($iv['arrived_at'] !== null || $iv['status'] === 'showed') return ['state' => 'already', 'time' => $time];
        q('UPDATE interviews SET arrived_at = ?, arrived_via = ? WHERE id = ? AND arrived_at IS NULL', [$now, $via, $iv['id']]);
        $a = app((int) $iv['app_id']);
        hist($a, CHECKIN_BY, 'checked in', ['round' => $iv['round_name'], 'start' => (int) $iv['start'], 'via' => $via === 'qr' ? 'the QR code' : $via]);
        q('UPDATE applicants SET updated = ? WHERE id = ?', [$now, $a['id']]);
        $text = shortName((string) $a['name']) . ' checked in for ' . $time . ' ' . $iv['round_name'] . '.';
        foreach (ciWho($iv) as $p) q('INSERT INTO alerts (person_id, loc_id, app_id, at, kind, text, iv_id) VALUES (?,?,?,?,?,?,?)', [$p['id'], $lid, $a['id'], $now, 'checkin', $text, $iv['id']]);
        return ['state' => 'ok', 'time' => $time];
    });
}
/* no interview found: the location's admins and interviewers hear what was typed (once per value per half hour; at most CI_WALKIN_HOUR an hour) */
function ciWalkin(array $loc, string $col, string $val, string $shown, int $now): void {
    $lid = (int) $loc['id'];
    if (val("SELECT 1 FROM alerts WHERE loc_id = ? AND kind = 'walkin' AND ref = ? AND at > ?", [$lid, $val, $now - 1800])) return;
    if ((int) val("SELECT COUNT(DISTINCT at || ref) FROM alerts WHERE loc_id = ? AND kind = 'walkin' AND at > ?", [$lid, $now - 3600]) >= CI_WALKIN_HOUR) return;
    $t = (new DateTimeImmutable('@' . $now))->setTimezone(tzOf($loc))->format('g:i a');
    $text = 'Walk-in at ' . $t . ': someone checked in with ' . $shown . ' and no interview was found for today. Please find them at the front desk.';
    foreach (ciWalkWho($lid) as $p) q('INSERT INTO alerts (person_id, loc_id, app_id, at, kind, text, ref) VALUES (?,?,?,?,?,?,?)', [$p['id'], $lid, 0, $now, 'walkin', $text, $val]);
    logLine('audit.log', ['at' => $now, 'by' => CHECKIN_BY, 'kind' => 'walk-in (no interview found)', 'loc' => $lid]);
}
/* the staff screens: today's arrivals at these locations (the Call Hub's "Checked in" box) */
function ciArrivals(array $locIds, int $now): array {
    $out = [];
    foreach ($locIds as $lid) {
        $tz = tzOf(loc((int) $lid)); $d0 = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0); $a = $d0->getTimestamp(); $z = $d0->modify('+1 day')->getTimestamp();
        foreach (all('SELECT i.id, i.app_id, i.loc_id, i.start, i.status, i.arrived_at, i.arrived_via, i.done_by, a.name, r.name AS round_name FROM interviews i JOIN applicants a ON a.id = i.app_id JOIN rounds r ON r.id = i.round_id
            WHERE i.loc_id = ? AND i.arrived_at IS NOT NULL AND i.arrived_at >= ? AND i.arrived_at < ? ORDER BY i.arrived_at DESC', [$lid, $a, $z]) as $r)
            $out[] = ['iv' => (int) $r['id'], 'app_id' => (int) $r['app_id'], 'loc_id' => (int) $r['loc_id'], 'name' => $r['name'], 'round' => $r['round_name'], 'start' => (int) $r['start'], 'status' => $r['status'], 'arrived_at' => (int) $r['arrived_at'], 'via' => $r['arrived_via'], 'done_by' => $r['done_by']];
    }
    usort($out, fn($x, $y) => $y['arrived_at'] <=> $x['arrived_at']);
    return $out;
}
