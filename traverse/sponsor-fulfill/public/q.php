<?php
/* A sponsor's trackable QR code: q.php?c=<code> counts the scan (per day; no IP, no cookie; bots and link previews skipped) and sends the
   person on to the sponsor's site (the link Matthew set, else the website on the sponsor's desk card). No site yet: a plain holding page. */
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

$c = (string) ($_GET['c'] ?? '');
$hit = null;
if (preg_match('/^[A-Za-z0-9_-]{7}$/', $c)) {
    $st = fxState();
    foreach ($st['companies'] as $co => $C) foreach ($C['sponsors'] as $id => $x) if (($x['qr']['code'] ?? '') === $c) $hit = ['co' => $co, 'id' => $id, 'dest' => (string) ($x['qr']['dest'] ?? '')];
}
if (!$hit) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); echo "This code is not in use.\n"; exit; }
$dest = $hit['dest'];
if ($dest === '' && $hit['co'] === 'peak') $dest = (string) (fxPeakSponsors()[$hit['id']]['site'] ?? '');

$ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
$bot = $ua === '' || preg_match('/bot|crawl|spider|preview|facebookexternalhit|slurp|curl|wget|python|headless|monitor|scan/i', $ua);
if (!$bot && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $f = fxDir() . '/qr-scans.json'; $h = fopen($f . '.lock', 'c');
    if ($h && flock($h, LOCK_EX)) {
        $j = fxJ($f, []); $d = fxDay(fxNow());
        $e = is_array($j[$c] ?? null) ? $j[$c] : ['co' => $hit['co'], 'id' => $hit['id'], 'total' => 0, 'days' => []];
        $e['total'] = (int) $e['total'] + 1; $e['days'][$d] = (int) ($e['days'][$d] ?? 0) + 1;
        if (count($e['days']) > 800) $e['days'] = array_slice($e['days'], -800, null, true);
        $j[$c] = $e; fxPut($f, $j); flock($h, LOCK_UN);
    }
    if ($h) fclose($h);
}
if ($dest !== '' && preg_match('#^https?://[^\s<>"]+$#i', $dest)) { header('Location: ' . $dest, true, 302); exit; }
header('Content-Type: text/html; charset=utf-8');
echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sponsor</title></head>'
    . '<body style="font:18px system-ui,sans-serif;text-align:center;padding:60px 20px;color:#1F3D67"><p>Thanks for scanning. This sponsor’s page is on its way.</p></body></html>';
