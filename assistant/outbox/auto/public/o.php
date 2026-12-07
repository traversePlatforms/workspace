<?php
declare(strict_types=1);
/* Outbox automations: the open image at the end of each sent email (7 Dec 2026, PK-45; tracking.php has the whole story). Always the same
   1x1 GIF, whatever the link says, so it reveals nothing; an open is logged only when the workspace, the signature and the send are good.
   Opens are rough: Apple Mail loads every image on arrival (high), Outlook often blocks images (low). Nothing about the reader is kept. */
require __DIR__ . '/lib.php';
header('Content-Type: image/gif'); header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0'); header('Pragma: no-cache');
header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
if (oaReady() && ($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD')
    oaTrackOpen((string) ($_GET['w'] ?? ''), (string) ($_GET['o'] ?? ''), (string) ($_GET['s'] ?? ''), (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''));
echo base64_decode(OA_TRACK_GIF);
