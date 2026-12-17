<?php
/* Hiring desk: a staff person's private calendar feed (addition 8, 7 Dec 2026; SPEC, Additions).
 *   GET api/feed.php?t=<token>   text/calendar for Google, Outlook or Apple to subscribe to
 * The token is 40 random hex, made from "My calendar feed" in the desk (shown once, kept only as its sha256; "New address" or "Turn off"
 * there ends the old one). It lists the interviews the person runs (each interview's "done by", which starts as the round's "who runs
 * it"), 30 days back to 90 days ahead, in the locations they belong to. Each event carries the applicant's first name, the round and the
 * place only: no phone, no email, no notes. A bad token is a plain 404; 30 bad tokens an hour from one address, then 429.
 * Demo mode: a feed made while Demo is on has "demo-" before its token and reads only the demo store (hiring-data/demo/); a real feed
 * reads only the real one, so neither ever lists the other's interviews. */
declare(strict_types=1);
require __DIR__ . '/lib.php';
$t = tokMode((string) ($_GET['t'] ?? ''));   /* the store, from the token: "demo-…" = the demo store, else the real one */
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: no-referrer'); header('X-Robots-Tag: noindex');
$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $now = time();
$notFound = function () use ($ip, $now): never {
    q('INSERT INTO tries (k, at) VALUES (?, ?)', ['feedbad:' . $ip, $now]);
    http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); echo "Not found\n"; exit;
};
if ((int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', ['feedbad:' . $ip, $now - 3600]) >= 30) { http_response_code(429); header('Content-Type: text/plain; charset=utf-8'); echo "Too many tries. Wait an hour.\n"; exit; }
if (!preg_match('/^[a-f0-9]{40}$/', $t)) $notFound();
$p = one("SELECT * FROM people WHERE feed_hash = ? AND feed_hash <> '' AND active = 1", [hash('sha256', $t)]);
if (!$p) $notFound();
$locIds = (int) $p['owner'] ? array_map('intval', array_column(all('SELECT id FROM locations'), 'id')) : array_map('intval', array_column(all('SELECT DISTINCT loc_id FROM roles WHERE person_id = ?', [$p['id']]), 'loc_id'));
$events = [];
if ($locIds) {
    $u = fn(int $x) => gmdate('Ymd\THis\Z', $x);
    $rows = all('SELECT i.*, a.name AS app_name, r.name AS round_name, r.cfg AS round_cfg, l.name AS loc_name FROM interviews i JOIN applicants a ON a.id = i.app_id JOIN rounds r ON r.id = i.round_id JOIN locations l ON l.id = i.loc_id
        WHERE i.loc_id IN (' . implode(',', $locIds) . ") AND i.status IN ('booked','showed','noshow','cancelled') AND i.start >= ? AND i.start < ? ORDER BY i.start", [$now - 30 * 86400, $now + 90 * 86400]);
    foreach ($rows as $iv) {
        $who = (string) $iv['done_by'] !== '' ? (string) $iv['done_by'] : (string) (json_decode((string) $iv['round_cfg'], true)['who'] ?? '');
        if (!runsIt($who, (string) $p['name'])) continue;
        $st = (int) $iv['start'];
        $events[] = ['UID:' . ivUid($iv), 'SEQUENCE:' . (int) $iv['seq'], 'DTSTAMP:' . $u($now), 'DTSTART:' . $u($st), 'DTEND:' . $u($st + (int) $iv['len'] * 60),
            'SUMMARY:' . icsEsc($iv['round_name'] . ': ' . firstName((string) $iv['app_name'])), 'LOCATION:' . icsEsc(ivWhere($iv)),
            'STATUS:' . ($iv['status'] === 'cancelled' ? 'CANCELLED' : 'CONFIRMED')];
    }
}
header('Content-Type: text/calendar; charset=utf-8'); header('Content-Disposition: inline; filename="interviews.ics"');
echo icsDoc('PUBLISH', $events, ['real' => 'Interviews (Hiring desk)', 'demo' => 'DEMO interviews (made-up data)', 'blank' => 'BLANK version interviews', 'ada' => 'ADA export interviews (copy, nothing sends)'][storeName()]);
