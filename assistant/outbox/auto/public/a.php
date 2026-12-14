<?php
declare(strict_types=1);
/* Outbox automations: a workspace's own brand images (its logo files), for emails and previews. Public, like any image in an email:
   only image files in that workspace's assets folder, by exact name.
   14 Dec 2026: and ?p= the photos uploaded for photo blanks (lib.php oaPhotoStore): only <32 hex>.jpg in the workspace's photos folder.
   The random name is the only key; there is no listing, and anything else answers a plain 404. */
require __DIR__ . '/lib.php';
$w = (string) ($_GET['w'] ?? ''); $f = (string) ($_GET['f'] ?? ''); $ph = (string) ($_GET['p'] ?? '');
header('X-Content-Type-Options: nosniff'); header('X-Robots-Tag: noindex');
if ($ph !== '') {
    $p = oaPhotoDir($w) . '/' . $ph;
    if (!oaSafeId($w) || !preg_match('/^[a-f0-9]{32}\.jpg$/', $ph) || !is_file($p)) { http_response_code(404); exit; }
    header('Content-Type: image/jpeg'); header('Cache-Control: public, max-age=31536000, immutable'); header('Content-Length: ' . filesize($p));
    readfile($p); exit;
}
$T = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'webp' => 'image/webp'];
$ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
$p = oaData() . '/ws/' . $w . '/assets/' . $f;
if (!oaSafeId($w) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/', $f) || !isset($T[$ext]) || !is_file($p)) { http_response_code(404); exit; }
header('Content-Type: ' . $T[$ext]); header('Cache-Control: public, max-age=86400'); header('Content-Length: ' . filesize($p));
readfile($p);
