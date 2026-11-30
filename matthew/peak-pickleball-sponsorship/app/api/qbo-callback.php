<?php
/* Connect Peak's QuickBooks (2026-11-30): the address registered with Intuit as the redirect URI,
   https://traverseplatforms.com/peak-desk-28d38d/api/qbo-callback.php
   ?start=<link token>  an admin's connect link (More, Settings, Deals; valid 7 days, for the admin or Nathan): on to Intuit's sign-in
   ?code=&state=&realmId=  Intuit coming back after the QuickBooks admin approved: the desk keeps the keys, sealed (desk-qbo.php)
   No desk sign-in is needed here: the link's token and Intuit's state are the proof. */
declare(strict_types=1);
require __DIR__ . '/desk-store.php';
if (!defined('DESK_URL')) define('DESK_URL', 'https://traverseplatforms.com/peak-desk-28d38d/');
require __DIR__ . '/desk-deals.php';
require __DIR__ . '/desk-qbo.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer');
function qbPage(string $title, string $msg, bool $ok): void {
    header('Content-Type: text/html; charset=utf-8'); if (!$ok) http_response_code(400);
    $h = fn($s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $h($title) . '</title>',
        '<style>body{font:17px/1.5 Arial,Helvetica,sans-serif;max-width:560px;margin:60px auto;padding:0 20px;color:#111}h1{font-size:22px;color:', $ok ? '#1e7a3c' : '#a3260c', '}</style></head><body>',
        '<h1>', $h($title), '</h1><p>', $h($msg), '</p><p><small>Peak Pickleball sponsor desk</small></p></body></html>';
    exit;
}
try {
    $start = (string) ($_GET['start'] ?? '');
    if ($start !== '') {
        if (!preg_match('/^[0-9a-f]{32}$/', $start)) qbPage('Link not recognised', 'Ask Matthew for a new connect link.', false);
        $x = qbGoIntuit($start); if (isset($x['error'])) qbPage('Link not usable', $x['error'], false);
        header('Location: ' . $x['url'], true, 302); exit;
    }
    $state = (string) ($_GET['state'] ?? '');
    if (!preg_match('/^[0-9a-f]{32}$/', $state)) qbPage('Nothing to do here', 'This page finishes connecting QuickBooks to the Peak sponsor desk. Open the connect link Matthew sent instead.', false);
    $x = qbFinish((string) ($_GET['code'] ?? ''), $state, (string) ($_GET['realmId'] ?? ''), mb_substr(preg_replace('/[^a-z_ ]/i', '', (string) ($_GET['error'] ?? '')) ?? '', 0, 40));
    if (isset($x['error'])) qbPage('QuickBooks not connected', $x['error'], false);
    qbPage('QuickBooks connected', 'The Peak sponsor desk is connected to ' . ($x['company'] !== '' ? $x['company'] : 'your QuickBooks company') . ($x['env'] === 'sandbox' ? ' (the test company)' : '') . '. It can add customers, make invoices and read whether they are paid. You can close this page.', true);
} catch (Throwable $e) { error_log('peak desk qbo callback: ' . $e->getMessage()); qbPage('Something went wrong', 'Try the link again in a minute.', false); }
