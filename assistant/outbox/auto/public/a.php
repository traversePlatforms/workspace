<?php
declare(strict_types=1);
/* Outbox automations: a workspace's own brand images (its logo files), for emails and previews. Public, like any image in an email:
   only image files in that workspace's assets folder, by exact name. */
require __DIR__ . '/lib.php';
$w = (string) ($_GET['w'] ?? ''); $f = (string) ($_GET['f'] ?? '');
$T = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'webp' => 'image/webp'];
$ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
$p = oaData() . '/ws/' . $w . '/assets/' . $f;
if (!oaSafeId($w) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/', $f) || !isset($T[$ext]) || !is_file($p)) { http_response_code(404); exit; }
header('Content-Type: ' . $T[$ext]); header('Cache-Control: public, max-age=86400'); header('X-Content-Type-Options: nosniff'); header('Content-Length: ' . filesize($p));
readfile($p);
