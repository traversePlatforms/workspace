<?php
declare(strict_types=1);
/* The app's how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"). The PDF is made in
   assistant/outbox/howto/ and kept in this app's data folder beside public_html (<data>/how-to-use.pdf, 0600; Peak's: outbox-data/), never in
   the web root. Served only to someone signed in here: Outbox's own sign-in (Matthew), or a workspace user (or a Peak staff handoff) with a
   role in one of this app's workspaces. Anyone else: 401. */
require __DIR__ . '/lib.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: no-referrer');
$ok = obSignedIn();
if (!$ok && is_file(__DIR__ . '/auto/lib.php')) {
    require_once __DIR__ . '/auto/lib.php';
    $u = oaUser();
    if ($u !== null) foreach ((array) (obInst()['ws'] ?? []) as $w) if (!empty($u['super']) || isset($u['roles'][$w])) $ok = true;
}
if (obCo() === 'traverse') { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); exit('Not found.'); }   /* 13 Dec 2026: no guide for Traverse's own Emails app */
if (!$ok) { http_response_code(401); header('Content-Type: text/plain; charset=utf-8'); exit('Sign in to this Emails app first, then open How to use again.'); }
$f = obData() . '/how-to-use.pdf';
if (!is_file($f)) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); exit('No guide here yet.'); }
header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="emails-how-to.pdf"'); header('Content-Length: ' . (string) filesize($f));
readfile($f);
