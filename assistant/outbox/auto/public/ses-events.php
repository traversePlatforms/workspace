<?php
declare(strict_types=1);
/* Outbox automations: bounces and complaints from Amazon SES, by way of an SNS topic (3 Dec 2026). Amazon POSTs here; anything not signed by
   Amazon for our own topic is refused. The subscription is confirmed once, automatically. A hard bounce or a complaint goes on the workspace's
   suppression list (see oaSesEvent in send.php); nothing here sends anything. */
require __DIR__ . '/lib.php';
/** the only network read in Outbox automations: a GET to Amazon's SNS (its signing certificate, the subscribe link). Anything else: null. */
function oaSnsGet(string $url): ?string {
    if (!oaSnsHostOk($url) || (obTestOk() && (string) getenv('OA_SNS_CERT') !== '')) return null;
    $r = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 10, 'follow_location' => 0]])); return is_string($r) ? $r : null;
}
header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); exit("POST only\n"); }
$raw = (string) file_get_contents('php://input');
$m = strlen($raw) < 262144 ? json_decode($raw, true) : null;
if (!is_array($m) || !oaReady() || !oaSnsVerify($m)) { http_response_code(403); exit("refused\n"); }
$type = (string) $m['Type'];
if ($type === 'SubscriptionConfirmation') {
    $url = (string) $m['SubscribeURL']; $ok = false;
    if (oaSnsHostOk($url)) {
        if (obTestOk() && (string) getenv('OA_SNS_CERT') !== '') $ok = true;   /* the test server never calls out */
        else { $r = oaSnsGet($url); $ok = is_string($r) && str_contains($r, 'SubscriptionArn'); }
    }
    oaSesEventLog(['kind' => 'subscription ' . ($ok ? 'confirmed' : 'NOT confirmed'), 'n' => 0]);
    http_response_code($ok ? 200 : 502); exit($ok ? "confirmed\n" : "could not confirm\n");
}
if ($type === 'UnsubscribeConfirmation') { oaSesEventLog(['kind' => 'topic unsubscribed this address', 'n' => 0]); exit("noted\n"); }
$e = json_decode((string) $m['Message'], true);
if (!is_array($e)) { oaSesEventLog(['kind' => 'unreadable message', 'n' => 0]); exit("unreadable\n"); }
$r = oaSesEvent($e);
echo $r['kind'], ' ', $r['added'], "\n";
