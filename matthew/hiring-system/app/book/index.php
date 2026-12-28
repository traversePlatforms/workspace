<?php
/* Hiring desk: the self-booking page (addition 7, 7 Dec 2026; SPEC, Additions). book/?t=<token>, linked from nowhere but the Booking link
 * and Reactivation templates (which are not sent in phase 1).
 * The token (32 random hex, kept only as its sha256) names one applicant and one round. The page shows the applicant's first name and that
 * location's open seats for that round (next 3 weeks), and books or moves their time through the same bookSlot() as the staff screens:
 * the same SQLite write lock, the same seat count, so a slot cannot be overbooked, also by two at once. A bad, old or replaced token is a
 * plain 404 page that says nothing about anyone. Limits per address: 40 page loads in 10 minutes, 20 bad tokens an hour; 5 bookings per
 * link. The booking is credited to "Applicant (self-booked)".
 * Demo mode: a link made in demo has "demo-" before its token; it opens only the demo store (hiring-data/demo/) and the page carries the
 * demo band. A real token never opens the demo store, and a demo token never the real one. */
declare(strict_types=1);
require dirname(__DIR__) . '/api/lib.php';
$rawTok = (string) ($_GET['t'] ?? ''); $tok = tokMode($rawTok);   /* the store, from the token, before any query */
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('X-Frame-Options: DENY'); header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
const BOOK_LOADS_10MIN = 40; const BOOK_BAD_HOUR = 20; const BOOK_PER_LINK = 5;
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
function bpage(string $title, string $inner, int $code = 200): never {
    http_response_code($code);
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>' . htmlspecialchars($title) . '</title><style>'
        . '*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#16202b;background:#f4f6f8}main{max-width:560px;margin:0 auto;padding:22px 16px 40px}'
        . 'h1{font-size:24px;margin:6px 0 8px}h2{font-size:17px;margin:18px 0 8px}.card{background:#fff;border:1px solid #d9e0e7;border-radius:12px;padding:18px}'
        . '.slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}button{font:inherit;width:100%;padding:12px;border:1px solid #c9d2db;border-radius:8px;background:#fff;min-height:54px;cursor:pointer;text-align:left}'
        . 'button:hover{border-color:#173a5e}.small{font-size:13.5px;color:#5b6875}.err{background:#fdecea;border:1px solid #f3b8b2;border-radius:8px;padding:9px 11px;color:#8c1d16}'
        . '.ok{background:#eef8f1;border:1px solid #bfe2cb;border-radius:8px;padding:9px 11px}a{color:#173a5e}:focus-visible{outline:2px solid #2f6fb0;outline-offset:1px}'
        . '.demoband{background:#ffd54a;color:#3a2a00;font-weight:600;text-align:center;padding:8px 12px;border-bottom:2px solid #c99a00}</style></head><body>'
        . storeBandHtml() . '<main>' . $inner . '</main></body></html>';
    exit;
}
$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $now = time();
if (random_int(1, 50) === 1) q('DELETE FROM tries WHERE at < ? AND (k LIKE ? OR k LIKE ?)', [$now - 86400, 'book:%', 'bookbad:%']);
$notFound = function () use ($ip, $now): never {
    q('INSERT INTO tries (k, at) VALUES (?, ?)', ['bookbad:' . $ip, $now]);
    bpage('Not found', '<div class="card"><h1>Not found</h1><p>This link isn\'t working. It may have expired or been replaced by a newer one. If someone sent it to you, reply to their message or call them for a new one.</p></div>', 404);
};
if ((int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', ['bookbad:' . $ip, $now - 3600]) >= BOOK_BAD_HOUR
    || (int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', ['book:' . $ip, $now - 600]) >= BOOK_LOADS_10MIN)
    bpage('Please wait', '<div class="card"><h1>Please wait a little</h1><p>Too many tries from this connection. Try again later.</p></div>', 429);
q('INSERT INTO tries (k, at) VALUES (?, ?)', ['book:' . $ip, $now]);

$lk = bookLinkFind($tok); if (!$lk) $notFound();
$a = app((int) $lk['app_id']); $loc = loc((int) $lk['loc_id']); $round = one('SELECT * FROM rounds WHERE id = ? AND active = 1', [$lk['round_id']]);
if (!$round || !empty($a['opted_out']) || in_array($a['status'], ['removed', 'hired', 'left'], true)) $notFound();
$S = locSettings($loc); $tz = tzOf($loc); $first = firstName((string) $a['name']); $phone = showPhone(normPhone((string) $S['phone']) ?: (string) $S['phone']);
$when = fn(int $t) => (new DateTimeImmutable('@' . $t))->setTimezone($tz)->format('l, F j \a\t g:i a');
$where = ivWhere(['round_id' => $round['id'], 'loc_id' => $loc['id']], $round, $loc);
$self = '?t=' . $e($rawTok);
$err = '';
/* 28 Dec 2026 (Cai, round 10): the first round's link offers only the booking window (selfBook: at least N hours' notice, the next N
   open days); a time outside it is refused here too. Other rounds: the next three weeks, as before. Staff booking is not limited. */
$win = selfSlots($round, $loc, $now);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $start = (int) ($_POST['start'] ?? 0);
    try {
        /* a real time with a seat that is outside the window: refused (a full one goes on to bookSlot's "just filled up") */
        if ($win['window'] && !in_array($start, array_map(fn($s) => (int) $s['start'], $win['slots']), true) && array_filter(slotsFor($round, $loc, 60), fn($s) => (int) $s['start'] === $start && $s['left'] > 0))
            fail('That time can no longer be booked from this link. Please pick one of the times below' . ($phone !== '' ? ', or call ' . $phone : '') . '.');
        $iv = tx(function () use ($lk, $start, $now) {
            $l2 = one('SELECT * FROM booklinks WHERE id = ?', [$lk['id']]);
            if ((int) $l2['uses'] >= BOOK_PER_LINK) fail('This link has been used to book ' . BOOK_PER_LINK . ' times. Please call us to change your time.');
            $iv = bookSlot(app((int) $lk['app_id']), (int) $lk['round_id'], $start, SELF_BY, $now, false, true);
            q('UPDATE booklinks SET uses = uses + 1 WHERE id = ?', [$lk['id']]);
            return $iv;
        });
        bpage('Booked', '<h1>You\'re booked, ' . $e($first) . '</h1><div class="card"><p class="ok"><b>' . $e($round['name']) . '</b><br>' . $e($when((int) $iv['start'])) . '</p>'
            . ($where !== '' ? '<p><b>Where:</b> ' . $e($where) . '</p>' : '') . '<p class="small">Need a different time? <a href="' . $self . '">Change it here</a>' . ($phone !== '' ? ', or call ' . $e($phone) : '') . '.</p></div>');
    } catch (HireFail $x) { $err = $x->getMessage() === 'That slot is full. Pick another time.' ? 'Sorry, that time just filled up. Please pick another.' : $x->getMessage(); }
    catch (Throwable $x) { error_log('hiring self-book: ' . $x->getMessage()); $err = 'Something went wrong on our side. Please try again.'; }
}
$cur = one("SELECT * FROM interviews WHERE app_id = ? AND round_id = ? AND status = 'booked' ORDER BY start LIMIT 1", [$a['id'], $round['id']]);
$win = selfSlots($round, $loc, time());
$slots = array_values(array_filter($win['slots'], fn($s) => $s['left'] > 0 && (!$cur || $s['start'] !== (int) $cur['start'])));
$days = []; foreach ($slots as $s) $days[(new DateTimeImmutable('@' . $s['start']))->setTimezone($tz)->format('l, F j')][] = $s;
bpage($loc['name'] . ': pick a time', '<h1>Hi ' . $e($first) . '</h1><p>Pick a time for your <b>' . $e($round['name']) . '</b> with ' . $e($loc['name']) . '.</p>'
    . ($err !== '' ? '<p class="err" role="alert">' . $e($err) . '</p>' : '')
    . ($cur ? '<p class="ok">You\'re booked for ' . $e($when((int) $cur['start'])) . '. Pick another time below to change it.</p>' : '')
    . ($where !== '' ? '<p class="small"><b>Where:</b> ' . $e($where) . '</p>' : '')
    . '<form class="card" method="post" action="' . $self . '">'
    . ($days ? implode('', array_map(fn($d, $ss) => '<h2>' . $e($d) . '</h2><div class="slots">' . implode('', array_map(fn($s) => '<button name="start" value="' . (int) $s['start'] . '">' . $e($s['time']) . '<br><span class="small">' . (int) $s['left'] . ' open</span></button>', $ss)) . '</div>', array_keys($days), $days))
        : '<p>There are no open times ' . ($win['window'] ? 'to book here right now' : 'in the next three weeks') . '.' . ($phone !== '' ? ' Please call ' . $e($phone) . ' and we\'ll find one.' : '') . '</p>')
    . '</form>');
