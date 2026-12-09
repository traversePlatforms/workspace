<?php
declare(strict_types=1);
/* Outbox's command line (never a web page).
     php cli.php setcode < the sign-in code     makes this app's data folder (0700) if needed and saves the code hashed; reads a pipe, prints nothing of it
     php cli.php addcode < a second code        adds one more code that signs in here (2026-12-09: Claude Check), kept hashed the same way
     php cli.php summary                        one line: sent today, waiting, failed, and what needs attention
     php cli.php check                          what is set up (never a code) */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/lib.php';
$cmd = $argv[1] ?? '';
if ($cmd === 'setcode' || $cmd === 'addcode') {
    if (!is_dir(obData()) && !@mkdir(obData(), 0700, true)) { fwrite(STDERR, "cannot make the data folder\n"); exit(1); }
    @chmod(obData(), 0700);
    $code = strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', (string) stream_get_contents(STDIN)));
    if (strlen($code) < 10) { fwrite(STDERR, "code too short\n"); exit(1); }
    $f = obData() . '/code.hash'; $old = $cmd === 'addcode' ? trim((string) @file_get_contents($f)) : '';
    if ($cmd === 'addcode' && $old === '') { fwrite(STDERR, "set Matthew's code first (setcode)\n"); exit(1); }
    file_put_contents($f, ($old !== '' ? $old . "\n" : '') . password_hash($code, PASSWORD_DEFAULT)); chmod($f, 0600);
    echo "sign-in code saved (hashed)\n"; exit(0);
}
if ($cmd === 'check') {
    echo 'data folder: ', obReady() ? 'yes' : 'NO', "\n", 'sign-in code set: ', is_file(obData() . '/code.hash') ? 'yes' : 'NO', "\n",
         'company: ', obCo() !== '' ? obInst()['name'] : 'every company (test)', "\n", 'Peak copy: ', is_file(__DIR__ . '/peak/lib.php') && is_file(__DIR__ . '/peak/site.php') ? 'yes' : 'NO', "\n", 'Microsoft returns to: ', obPeakRedirect(), "\n";
    exit(0);
}
if ($cmd === 'summary') {
    if (!obReady()) { echo "Outbox: not set up\n"; exit(1); }
    $v = obView(); $s = $v['summary']; $f = fn(array $a) => array_sum($a) . ' (' . implode(', ', array_map(fn($k) => ucfirst($k) . ' ' . $a[$k], array_keys($a))) . ')';
    echo obCo() !== '' ? 'Emails (' . obInst()['name'] . ')' : 'Outbox', ': sent today ', $f($s['sent']), '; waiting ', $f($s['waiting']), ($s['waitingPaused'] ? ' + ' . $s['waitingPaused'] . ' on paused Peak lists' : ''), '; failed today ', $f($s['failed']), "\n";
    foreach ($s['attention'] as $a) echo '  ', $a['level'] === 'bad' ? '! ' : '- ', $a['text'], "\n";
    exit(0);
}
fwrite(STDERR, "usage: php cli.php setcode | addcode | summary | check\n"); exit(1);
