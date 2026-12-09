<?php
/* Hiring desk: the round questionnaire page (9 Dec 2026; SPEC, Round questionnaire). q/?t=<token>, linked from nowhere but the
 * "Round 3 questionnaire" message (held in phase 1). Modelled on book/index.php: the token (32 random hex, kept only as its sha256)
 * names one applicant; it works for the location's setting (7 days); a bad, old or replaced token is a plain 404 that says nothing about
 * anyone. The applicant answers and submits; they can come back and change the answers until the link expires. The answers are saved on
 * their profile and the interviewer is told (questionnaire.php). Limits per address: 40 loads in 10 minutes, 20 bad tokens an hour.
 * Demo: a link made in demo has "demo-" before its token and opens only the demo store (the page carries the demo band). */
declare(strict_types=1);
require dirname(__DIR__) . '/api/lib.php';
$rawTok = (string) ($_GET['t'] ?? ''); $tok = tokMode($rawTok);
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('X-Frame-Options: DENY'); header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
const Q_LOADS_10MIN = 40; const Q_BAD_HOUR = 20;
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
function qpage(string $title, string $inner, int $code = 200): never {
    http_response_code($code);
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>' . htmlspecialchars($title) . '</title><style>'
        . '*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#16202b;background:#f4f6f8}main{max-width:620px;margin:0 auto;padding:22px 16px 40px}'
        . 'h1{font-size:24px;margin:6px 0 8px}.card{background:#fff;border:1px solid #d9e0e7;border-radius:12px;padding:18px}.q{margin:0 0 18px}.q>b{display:block;margin-bottom:6px}'
        . 'input[type=text],input[type=date],textarea{width:100%;font:inherit;padding:10px;border:1px solid #c9d2db;border-radius:8px}textarea{min-height:110px}label.o{display:block;padding:8px 4px}'
        . 'button{font:inherit;padding:12px 20px;border:1px solid #173a5e;border-radius:8px;background:#173a5e;color:#fff;min-height:48px;cursor:pointer}.small{font-size:13.5px;color:#5b6875}'
        . '.err{background:#fdecea;border:1px solid #f3b8b2;border-radius:8px;padding:9px 11px;color:#8c1d16}.ok{background:#eef8f1;border:1px solid #bfe2cb;border-radius:8px;padding:9px 11px}'
        . '.req{color:#8c1d16}h2.sec{font-size:19px;margin:24px 0 4px;border-top:1px solid #e3e8ee;padding-top:16px}h2.sec:first-child{margin-top:0;border:0;padding:0}.q>b{white-space:pre-line}:focus-visible{outline:2px solid #2f6fb0;outline-offset:1px}.demoband{background:#ffd54a;color:#3a2a00;font-weight:600;text-align:center;padding:8px 12px;border-bottom:2px solid #c99a00}</style></head><body>'
        . (isDemo() ? '<div class="demoband" role="note">Demo: made-up data. Nothing here is real.</div>' : '') . '<main>' . $inner . '</main></body></html>';
    exit;
}
$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $now = time();
if (random_int(1, 50) === 1) q('DELETE FROM tries WHERE at < ? AND (k LIKE ? OR k LIKE ?)', [$now - 86400, 'q:%', 'qbad:%']);
$notFound = function () use ($ip, $now): never {
    q('INSERT INTO tries (k, at) VALUES (?, ?)', ['qbad:' . $ip, $now]);
    qpage('Not found', '<div class="card"><h1>Not found</h1><p>This link isn\'t working. It may have expired or been replaced by a newer one. If someone sent it to you, reply to their message or call them for a new one.</p></div>', 404);
};
if ((int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', ['qbad:' . $ip, $now - 3600]) >= Q_BAD_HOUR
    || (int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', ['q:' . $ip, $now - 600]) >= Q_LOADS_10MIN)
    qpage('Please wait', '<div class="card"><h1>Please wait a little</h1><p>Too many tries from this connection. Try again later.</p></div>', 429);
q('INSERT INTO tries (k, at) VALUES (?, ?)', ['q:' . $ip, $now]);

$lk = qLinkFind($tok); if (!$lk) $notFound();
$a = app((int) $lk['app_id']); $loc = loc((int) $lk['loc_id']);
if (!empty($a['opted_out']) || in_array($a['status'], ['removed', 'hired', 'left'], true)) $notFound();
$qs = qCfg($loc)['questions']; if (!$qs) $notFound();
$first = firstName((string) $a['name']); $S = locSettings($loc); $phone = showPhone(normPhone((string) $S['phone']) ?: (string) $S['phone']);
$tz = tzOf($loc); $until = (new DateTimeImmutable('@' . (int) $lk['expires']))->setTimezone($tz)->format('l, F j');
$cur = one('SELECT * FROM qanswers WHERE app_id = ? AND round_id = ?', [$a['id'], (int) $lk['round_id']]); $have = $cur ? (json_decode((string) $cur['answers'], true) ?: []) : [];
$err = ''; $vals = $have; $done = false;
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    [$ans, $miss] = qClean($qs, $_POST); $vals = $ans;
    if ($miss) $err = 'Please answer: ' . implode('; ', $miss);
    else { try { tx(fn() => qSave($lk, $ans)); $done = true; } catch (Throwable $x) { error_log('hiring questionnaire: ' . $x->getMessage()); $err = 'Something went wrong on our side. Please try again.'; } }
}
$self = '?t=' . $e($rawTok);
$form = '';
foreach ($qs as $q) {
    if ($q['type'] === 'heading') { $form .= '<h2 class="sec">' . $e($q['text']) . '</h2>' . (trim((string) ($q['note'] ?? '')) !== '' ? '<p class="small" style="white-space:pre-wrap">' . $e($q['note']) . '</p>' : ''); continue; }
    $id = $e($q['id']); $v = (string) ($vals[$q['id']] ?? ''); $mark = $q['required'] ? ' <span class="req" aria-label="required">*</span>' : '';
    $in = match ($q['type']) {
        'long' => '<textarea name="' . $id . '" maxlength="3000"' . ($q['required'] ? ' required' : '') . '>' . $e($v) . '</textarea>',
        'yesno' => implode('', array_map(fn($o) => '<label class="o"><input type="radio" name="' . $id . '" value="' . $o . '"' . ($v === $o ? ' checked' : '') . ($q['required'] ? ' required' : '') . '> ' . $o . '</label>', ['Yes', 'No'])),
        'choice' => implode('', array_map(fn($o) => '<label class="o"><input type="radio" name="' . $id . '" value="' . $e($o) . '"' . ($v === $o ? ' checked' : '') . ($q['required'] ? ' required' : '') . '> ' . $e($o) . '</label>', $q['options'])),
        'date' => '<input type="date" name="' . $id . '" value="' . $e($v) . '"' . ($q['required'] ? ' required' : '') . '>',
        default => '<input type="text" name="' . $id . '" maxlength="300" value="' . $e($v) . '"' . ($q['required'] ? ' required' : '') . '>',
    };
    $form .= '<div class="q"><b>' . $e($q['text']) . $mark . '</b>' . $in . '</div>';
}
if ($done) qpage('Thank you', '<h1>Thank you, ' . $e($first) . '</h1><div class="card"><p class="ok">Your answers are saved.</p><p class="small">Want to change something? <a href="' . $self . '">Open the questions again</a> until ' . $e($until) . '.' . ($phone !== '' ? ' Questions: ' . $e($phone) . '.' : '') . '</p></div>');
qpage($loc['name'] . ': a few questions', '<h1>Hi ' . $e($first) . '</h1><p>A few questions for ' . $e($loc['name']) . ' before your interview.' . ($cur ? ' You answered already; you can change your answers until ' . $e($until) . '.' : '') . '</p>'
    . ($err !== '' ? '<p class="err" role="alert">' . $e($err) . '</p>' : '') . '<form class="card" method="post" action="' . $self . '">' . $form . '<button>' . ($cur ? 'Save my changes' : 'Submit') . '</button><p class="small">* required</p></form>');
