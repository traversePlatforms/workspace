<?php
declare(strict_types=1);
/* Outbox automations: a counted link in a sent email (7 Dec 2026, PK-45; tracking.php has the whole story). Logs a click (or a mail
   scanner's 'scan') and forwards at once to the address that email really carried, read from the send's own row. The signature covers the
   workspace, the email, the link number and the address, so a link cannot be made up or edited. Anything not right lands on a plain page that
   forwards nowhere: never an open redirect. */
require __DIR__ . '/lib.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
$to = oaReady() ? oaTrackClick((string) ($_GET['w'] ?? ''), (string) ($_GET['c'] ?? ''), (string) ($_GET['s'] ?? ''), (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') : null;
if ($to !== null) { header('Location: ' . $to, true, 302); exit; }
http_response_code(404); header('Content-Type: text/html; charset=utf-8');
echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Link not found</title></head>'
   . '<body style="margin:0;background:#f3f4f6;font:16px/1.5 Arial,Helvetica,sans-serif;color:#1f2937"><div style="max-width:520px;margin:12vh auto;padding:0 18px">'
   . '<p>This link is not complete. Please use the link in your email again, or reply to that email and we will help.</p></div></body></html>';
