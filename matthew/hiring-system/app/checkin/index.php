<?php
/* Hiring desk: the QR check-in page (1 Jan 2027; Cai Silva: "Can we have a qr code linked to the calendar for candidates to check in with
 * like we do for ada?"). SPEC: matthew/hiring-system/SPEC.md, "QR check-in". checkin/?l=<location slug>&k=<key>, printed on the
 * location's poster (Admin, Location, Check-in QR); linked from nowhere else.
 * The candidate types the phone number (or email) they applied with; the desk looks for their interview at this location today (2 hours
 * before the start to 1 hour after; checkin-lib.php). The answer says only their own check-in's result and its time: never a name, never
 * whether a number is on the desk beyond that. No match: the front desk is told (a walk-in alert with what was typed).
 * A bad or reset key is a plain 404. Limits per address: 60 page loads and 15 check-ins in 10 minutes, 20 bad keys an hour; per location
 * 60 check-ins in 10 minutes. Nothing is sent to anyone. A key made in Demo, Blank or ADA export opens only that store ("demo-" ...). */
declare(strict_types=1);
require dirname(__DIR__) . '/api/lib.php';
$slug = (string) ($_GET['l'] ?? ''); $rawKey = (string) ($_GET['k'] ?? ''); $key = tokMode($rawKey);   /* the store, from the key, before any query */
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('X-Frame-Options: DENY'); header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
const CI_LOADS_10MIN = 60; const CI_POSTS_10MIN = 15; const CI_BAD_HOUR = 20; const CI_LOC_10MIN = 60;
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
function cpage(string $title, string $inner, int $code = 200): never {
    http_response_code($code);
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>' . htmlspecialchars($title) . '</title><style>'
        . '*{box-sizing:border-box}body{margin:0;font:19px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#16202b;background:#f4f6f8}main{max-width:560px;margin:0 auto;padding:26px 18px 48px}'
        . 'h1{font-size:30px;line-height:1.2;margin:6px 0 10px}.card{background:#fff;border:1px solid #d9e0e7;border-radius:14px;padding:22px}.loc{font-size:15px;color:#5b6875;margin:0 0 4px}'
        . 'label{display:block;font-size:17px;font-weight:600;margin:4px 0 8px}input{font:inherit;font-size:24px;width:100%;padding:14px;border:2px solid #c9d2db;border-radius:10px;background:#fff}'
        . 'button{font:inherit;font-size:22px;font-weight:700;width:100%;margin-top:16px;padding:16px;border:0;border-radius:10px;background:#173a5e;color:#fff;min-height:64px;cursor:pointer}button:hover{background:#0f2a45}'
        . '.small{font-size:15px;color:#5b6875}.err{background:#fdecea;border:1px solid #f3b8b2;border-radius:10px;padding:12px 14px;color:#8c1d16}'
        . '.ok{background:#eef8f1;border:2px solid #bfe2cb;border-radius:14px;padding:22px;font-size:22px}.ok b{font-size:26px}.no{background:#fff7e6;border:2px solid #f0d49a;border-radius:14px;padding:22px;font-size:22px}'
        . 'a{color:#173a5e}:focus-visible{outline:3px solid #2f6fb0;outline-offset:2px}'
        . '.demoband{background:#ffd54a;color:#3a2a00;font-weight:600;text-align:center;padding:8px 12px;border-bottom:2px solid #c99a00;font-size:15px}</style></head><body>'
        . storeBandHtml() . '<main>' . $inner . '</main></body></html>';
    exit;
}
/* the local test server (php -S) may say what time it is, for the window tests; the live server never reads it */
$now = PHP_SAPI === 'cli-server' && preg_match('/^\d{9,11}$/', (string) ($_SERVER['HTTP_X_HIRE_TEST_NOW'] ?? '')) ? (int) $_SERVER['HTTP_X_HIRE_TEST_NOW'] : time();
$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $t0 = time();
$tries = fn(string $k, int $secs) => (int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', [$k, $t0 - $secs]);
$try = fn(string $k) => q('INSERT INTO tries (k, at) VALUES (?, ?)', [$k, $t0]);
if (random_int(1, 50) === 1) q("DELETE FROM tries WHERE at < ? AND k LIKE 'checkin%'", [$t0 - 86400]);
$wait = fn() => cpage('Please wait', '<div class="card"><h1>Please wait a moment</h1><p>Too many tries from here. Please let the front desk know you\'re here.</p></div>', 429);
if ($tries('checkinbad:' . $ip, 3600) >= CI_BAD_HOUR || $tries('checkin:' . $ip, 600) >= CI_LOADS_10MIN) $wait();
$try('checkin:' . $ip);
$loc = ciFind($slug, $key);
if (!$loc) { $try('checkinbad:' . $ip); cpage('Not found', '<div class="card"><h1>This check-in code isn\'t working</h1><p>Please let the front desk know you\'re here.</p></div>', 404); }
$name = (string) $loc['name']; $self = '?l=' . rawurlencode($slug) . '&amp;k=' . $e($rawKey);
$head = '<p class="loc">' . $e($name) . '</p>';
$err = ''; $typed = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    /* a form on another site can't check someone in (its browser sends its own Origin) */
    $org = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($org !== '' && $org !== 'null' && strcasecmp((string) parse_url($org, PHP_URL_HOST), (string) preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? ''))) !== 0) cpage('Not allowed', '<div class="card"><h1>Please scan the code again</h1></div>', 403);
    if ($tries('checkinpost:' . $ip, 600) >= CI_POSTS_10MIN || $tries('checkinloc:' . storeName() . ':' . $loc['id'], 600) >= CI_LOC_10MIN) $wait();
    $try('checkinpost:' . $ip); $try('checkinloc:' . storeName() . ':' . $loc['id']);
    $typed = mb_substr((string) ($_POST['who'] ?? ''), 0, 200);
    try {
        $r = ciCheckIn($loc, $typed, $now);
        if ($r['state'] === 'ok') cpage('Checked in', $head . '<div class="ok" role="status"><b>You\'re checked in</b><br>for your ' . $e($r['time']) . ' interview.<br><br>Have a seat, we\'ll be right with you.</div>');
        if ($r['state'] === 'already') cpage('Checked in', $head . '<div class="ok" role="status"><b>You\'re already checked in</b><br>for your ' . $e($r['time']) . ' interview.<br><br>Have a seat, we\'ll be right with you.</div>');
        if ($r['state'] === 'none') cpage('Front desk', $head . '<div class="no" role="status"><b>We couldn\'t find an interview for you today.</b><br><br>Please let the front desk know.</div>');
        $err = 'Please type the phone number (or email) you applied with.';
    } catch (Throwable $x) { error_log('hiring check-in: ' . $x->getMessage()); $err = 'Something went wrong on our side. Please let the front desk know you\'re here.'; }
}
cpage($name . ': check in', $head . '<h1>Here for an interview?</h1><p>Check in with the phone number you applied with (or your email).</p>'
    . ($err !== '' ? '<p class="err" role="alert">' . $e($err) . '</p>' : '')
    . '<form class="card" method="post" action="' . $self . '"><label for="who">Phone number or email</label><input id="who" name="who" autocomplete="tel" autocapitalize="off" spellcheck="false" required maxlength="200" value="' . $e($typed) . '"><button>Check in</button></form>'
    . '<p class="small">Only used to find your interview today.</p>');
