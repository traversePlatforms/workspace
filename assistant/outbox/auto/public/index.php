<?php
/* The old Automations address (29 Nov to 12 Dec 2026). Since 12 Dec the automations are tabs of the one Emails page (../index.php; Matthew:
   "If one isn't needed get rid of it or merge the two"), so this only forwards there, keeping the query (?w=) and the #/route, and opening
   #/automations when there was none. Bookmarks, the Peak home screen's tile and its handoff, and links in old notes keep working. */
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: SAMEORIGIN');
$q = (string) ($_SERVER['QUERY_STRING'] ?? '');
$to = '../' . ($q !== '' ? '?' . $q : '');
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>Dispatch</title>
<script>location.replace(<?= json_encode($to, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?> + (location.hash && location.hash !== '#' ? location.hash : '#/automations'));</script>
<noscript><meta http-equiv="refresh" content="0;url=<?= htmlspecialchars($to, ENT_QUOTES) ?>"></noscript>
</head>
<body style="font:15px/1.5 system-ui,sans-serif;margin:15vh auto;max-width:30em;padding:0 20px">
<p>Automations are now part of Dispatch (was Emails). <a href="<?= htmlspecialchars($to, ENT_QUOTES) ?>#/automations">Open it</a>.</p>
</body>
</html>
