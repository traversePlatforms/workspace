<?php
declare(strict_types=1);
/* The homes' how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"). Made in
   assistant/home/howto/, kept beside public_html in home-private/how-to-use.pdf (0600; deploy.sh sends it), never in the web root.
   Matthew only: his one sign-in (owner-signin/owner.php, his Peak app or J.A.R.V.I.S. sign-in in this browser), as connections/ does. */
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: same-origin');
$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$SITE = ($TEST ? (string) getenv('HOME_SITE') : '') ?: dirname(__DIR__, 3);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
if (!function_exists('ownAnchor') || ownAnchor('home-bb5624') === null) {
    http_response_code(401); header('Content-Type: text/plain; charset=utf-8'); exit('Sign in to J.A.R.V.I.S. or the Peak app in this browser, then open How to use again.');
}
$f = $SITE . '/home-private/how-to-use.pdf';
if (!is_file($f)) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); exit('The guide is not on the server yet.'); }
header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="homes-how-to.pdf"'); header('Content-Length: ' . (string) filesize($f));
readfile($f);
