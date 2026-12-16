<?php
declare(strict_types=1);
/* Outbox automations: the unsubscribe page (29 Nov 2026). The link in every email's footer and in its List-Unsubscribe header.
   GET shows one button and changes nothing (mail scanners open links). POST unsubscribes at once: the button, or a mail app's one-click
   request (RFC 8058: body "List-Unsubscribe=One-Click"). The person goes on the workspace's suppression list and is never emailed again. */
require __DIR__ . '/lib.php';
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer');
$tok = (string) ($_GET['t'] ?? ''); $x = oaReady() ? oaUnsubRead($tok) : null; $W = $x ? oaWs($x[0]) : null;
$page = function (string $title, string $body) use ($W): never {
    $c = $W ? $W['brand']['colors'] : ['button' => '#0f766e', 'buttonText' => '#ffffff', 'heading' => '#111827'];
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>' . oaH($title) . '</title>',
        '<style>body{font:16px/1.5 system-ui,sans-serif;background:#f3f4f6;margin:0;color:#1f2937}main{max-width:460px;margin:12vh auto;background:#fff;border-radius:12px;padding:28px}h1{font-size:20px;margin:0 0 12px;color:' . oaH($c['heading']) . '}button{font:700 16px system-ui,sans-serif;border:0;border-radius:8px;padding:12px 20px;background:' . oaH($c['button']) . ';color:' . oaH($c['buttonText']) . ';cursor:pointer}</style></head><body><main>',
        '<h1>' . oaH($title) . '</h1>' . $body . '</main></body></html>';
    exit;
};
if (!$W) { http_response_code(404); $page('This link has expired', '<p>We could not read this unsubscribe link. Reply to the email and ask to be taken off the list, and we will do it by hand.</p>'); }
/* a test email's link (16 Dec 2026, posts-nl.php oaPnlTest): answered, nothing changed */
if (str_starts_with((string) $x[1], 'test-')) $page('This was a test email', '<p>This unsubscribe link came in a test copy, so nothing was changed. The real newsletter has its own link.</p>');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $mark = ['why' => 'unsubscribed (link)', 'src' => 'unsubscribe link', 'at' => obNow()];
    $new = oaSupEdit((string) $W['id'], function (array &$S) use ($x, $mark): int {
        /* the account and the address both go on, whichever is missing (4 Dec 2026): when the account was already there for another reason
           (a bounce in the old system, say) the address was left off, so another account with the same address could still be emailed */
        $n = 0; if (!isset($S['ids'][$x[1]])) { $S['ids'][$x[1]] = $mark; $n = 1; } if (!isset($S['emails'][$x[2]])) { $S['emails'][$x[2]] = $mark; $n = 1; } return $n; });
    if ($new) oaLog((string) $W['id'], ['by' => 'unsubscribe link', 'what' => 'one person unsubscribed']);
    $page('You are unsubscribed', '<p>You will not get these emails from ' . oaH(oaPublicName($W)) . ' again.</p>');
}
$page('Unsubscribe from ' . oaPublicName($W) . '?', '<p>Press the button and you will not get these emails from ' . oaH(oaPublicName($W)) . ' again.</p><form method="post"><button type="submit">Unsubscribe</button></form>');
