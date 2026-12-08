<?php
/* Hiring desk: the public apply page, one per location (?l=<location slug>). Built in phase 1 but NOT linked anywhere until Matthew says
 * (SPEC). Its words are the location's settings (Admin, Apply page): Surge's to set, no claims about pay or the company. No
 * criminal-history question (plan decision 5, open).
 * Name, phone, email, job, how they heard, an optional resume (PDF, DOC or DOCX, 10 MB), the consent line. Phone or email required. A
 * hidden field robots fill in (the honeypot: they are told thanks, nothing is saved) and 5 applications an hour per address.
 * Every application lands in the location's New queue; the duplicate check shows on the processing screen. ?s=<ad name> is kept as the
 * source detail, for links from an ad.
 * Demo mode: opened by a signed-in person whose session has Demo on (the "Apply page" preview in Admin), it reads and writes only the demo
 * store and carries the demo band; anyone else gets the real page. */
declare(strict_types=1);
require dirname(__DIR__) . '/api/lib.php';
modeFromCookie();   /* the store, from the session cookie (Demo on = the demo store), before any query */
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('X-Frame-Options: DENY'); header('Referrer-Policy: no-referrer');
const APPLY_PER_HOUR = 5;
$slug = preg_replace('/[^a-z0-9-]/', '', (string) ($_GET['l'] ?? '')) ?? '';
$loc = $slug !== '' ? one('SELECT * FROM locations WHERE slug = ?', [$slug]) : null;
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
function page(string $title, string $inner): never {
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>' . htmlspecialchars($title) . '</title><style>'
        . '*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#16202b;background:#f4f6f8}main{max-width:560px;margin:0 auto;padding:22px 16px 40px}'
        . 'h1{font-size:24px;margin:6px 0 8px}.card{background:#fff;border:1px solid #d9e0e7;border-radius:12px;padding:18px}label{display:block;font-size:14px;color:#3d4955;margin:12px 0 4px}'
        . 'input,select{font:inherit;width:100%;padding:10px;border:1px solid #c9d2db;border-radius:8px;background:#fff;min-height:46px}input[type=checkbox]{width:auto;min-height:0;margin:3px 8px 0 0}'
        . 'button{font:inherit;width:100%;margin-top:18px;padding:12px;border:0;border-radius:8px;background:#173a5e;color:#fff;font-weight:600;min-height:50px;cursor:pointer}'
        . '.small{font-size:13.5px;color:#5b6875}.err{background:#fdecea;border:1px solid #f3b8b2;border-radius:8px;padding:9px 11px;color:#8c1d16}.cons{display:flex;align-items:flex-start;font-size:14px;color:#3d4955;margin-top:14px}'
        . '.hp{position:absolute;left:-5000px;width:1px;height:1px;overflow:hidden}:focus-visible{outline:2px solid #2f6fb0;outline-offset:1px}.demoband{background:#ffd54a;color:#3a2a00;font-weight:600;text-align:center;padding:8px 12px;border-bottom:2px solid #c99a00}</style></head><body>' . (isDemo() ? '<div class="demoband" role="note">Demo: made-up data. Nothing here is real.</div>' : '') . '<main>' . $inner . '</main></body></html>';
    exit;
}
if (!$loc) { http_response_code(404); page('Not found', '<div class="card"><h1>Not found</h1><p>This page isn\'t open.</p></div>'); }
$S = locSettings($loc); $W = $S['apply']; $name = (string) $loc['name'];
$words = fn(string $s) => $e(strtr($s, ['{location}' => $name]));
if (empty($W['open'])) page($name, '<div class="card"><h1>' . $e($name) . '</h1><p>We are not taking applications here right now.</p></div>');
$err = ''; $v = ['name' => '', 'phone' => '', 'email' => '', 'job' => '', 'heard' => '', 'zip' => ''];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    foreach ($v as $k => $_) $v[$k] = oneLine($_POST[$k] ?? '', $k === 'name' ? 120 : 120);
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $now = time();
    if (trim((string) ($_POST['website'] ?? '')) !== '') page($name, '<div class="card"><h1>Thank you</h1><p>' . $words($W['thanks']) . '</p></div>');   /* the honeypot */
    if (!$_POST && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) { http_response_code(413); $err = 'That was too big to send. Resumes up to 10 MB.'; }
    $recent = (int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', ['apply:' . $ip, $now - 3600]);
    $F = $_FILES['resume'] ?? null; $hasFile = $F && ($F['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
    if ($err !== '') {}
    elseif ($recent >= APPLY_PER_HOUR) { http_response_code(429); $err = 'Too many applications from this connection. Please try again in an hour.'; }
    elseif ($v['name'] === '') $err = 'Please add your name.';
    elseif (normPhone($v['phone']) === '' && normEmail($v['email']) === '') $err = 'Please add a phone number or an email address we can reach you at.';
    elseif ($v['phone'] !== '' && normPhone($v['phone']) === '') $err = 'That phone number doesn\'t look right.';
    elseif ($v['email'] !== '' && normEmail($v['email']) === '') $err = 'That email address doesn\'t look right.';
    elseif (empty($_POST['consent'])) $err = 'Please tick the box to say we may contact you.';
    elseif ($hasFile && $F['error'] !== UPLOAD_ERR_OK) $err = 'The file did not upload. Files up to 10 MB.';
    elseif ($hasFile && ($fe = fileCheck((string) $F['name'], (string) $F['tmp_name'], (int) $F['size'])) !== '') $err = $fe;
    if ($err === '') {
        $job = in_array($v['job'], (array) $S['jobs'], true) ? $v['job'] : '';
        $heard = in_array($v['heard'], (array) $S['sources'], true) ? $v['heard'] : '';
        $ad = oneLine($_GET['s'] ?? '', 120);
        $f = ['name' => $v['name'], 'phone' => normPhone($v['phone']), 'email' => normEmail($v['email']), 'job' => $job, 'source' => 'Apply page',
            'source_detail' => trim(($heard !== '' ? 'Heard: ' . $heard : '') . ($ad !== '' ? ($heard !== '' ? ' · ' : '') . 'Ad: ' . $ad : '')), 'city' => '', 'zip' => preg_match('/^\d{5}$/', $v['zip']) ? $v['zip'] : '', 'rawPhone' => ''];
        try {
            tx(function () use ($loc, $f, $W, $name, $hasFile, $F, $ip, $now) {
                q('INSERT INTO tries (k, at) VALUES (?, ?)', ['apply:' . $ip, $now]);
                $r = intakeSave((int) $loc['id'], $f, 'Apply page', 'apply page', 'keep', 0, ['consent' => ['words' => strtr((string) $W['consent'], ['{location}' => $name]), 'at' => $now]]);
                if ($hasFile && !empty($r['id'])) resumeAttach(app((int) $r['id']), (string) $F['name'], (string) $F['tmp_name'], 'Apply page');
            });
        } catch (Throwable $ex) { error_log('hiring apply: ' . $ex->getMessage()); $err = 'Something went wrong on our side. Please try again.'; }
        if ($err === '') page($name, '<div class="card"><h1>Thank you</h1><p>' . $words($W['thanks']) . '</p></div>');
    }
}
$jobs = (array) $S['jobs']; $heard = array_values(array_filter((array) $S['sources'], fn($s) => !in_array($s, ['Import', 'Apply page'], true)));
$opt = fn(array $l, string $sel) => implode('', array_map(fn($x) => '<option' . ($x === $sel ? ' selected' : '') . '>' . $e($x) . '</option>', $l));
page(strtr((string) $W['title'], ['{location}' => $name]), '<h1>' . $words($W['title']) . '</h1><p>' . $words($W['intro']) . '</p>'
    . ($err !== '' ? '<p class="err" role="alert">' . $e($err) . '</p>' : '')
    . '<form class="card" method="post" enctype="multipart/form-data" action="?l=' . $e($slug) . (isset($_GET['s']) ? '&amp;s=' . $e(rawurlencode((string) $_GET['s'])) : '') . '">'
    . '<label for="n">Your name</label><input id="n" name="name" autocomplete="name" required value="' . $e($v['name']) . '">'
    . '<label for="p">Phone</label><input id="p" name="phone" type="tel" autocomplete="tel" value="' . $e($v['phone']) . '">'
    . '<label for="m">Email</label><input id="m" name="email" type="email" autocomplete="email" value="' . $e($v['email']) . '">'
    . '<p class="small">A phone number or an email, so we can reach you.</p>'
    . (count($jobs) > 1 ? '<label for="j">Job</label><select id="j" name="job"><option value="">Choose one</option>' . $opt($jobs, $v['job']) . '</select>' : '<input type="hidden" name="job" value="' . $e($jobs[0] ?? '') . '">')
    . '<label for="z">ZIP code (optional)</label><input id="z" name="zip" inputmode="numeric" maxlength="5" autocomplete="postal-code" value="' . $e($v['zip']) . '">'
    . '<label for="h">How did you hear about us? (optional)</label><select id="h" name="heard"><option value="">Choose one</option>' . $opt($heard, $v['heard']) . '</select>'
    . '<label for="r">Resume (optional: PDF, DOC or DOCX, up to 10 MB)</label><input id="r" name="resume" type="file" accept=".pdf,.doc,.docx">'
    . '<div class="hp" aria-hidden="true"><label for="w">Leave this empty</label><input id="w" name="website" tabindex="-1" autocomplete="off"></div>'
    . '<label class="cons"><input type="checkbox" name="consent" value="1" required>' . $words($W['consent']) . '</label>'
    . '<button>Send application</button></form>');
