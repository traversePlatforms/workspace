<?php
declare(strict_types=1);
/* Peak Pickleball Sponsorship Terms (3 Dec 2026, Matthew with Tyler's go: keep the long terms off the one-page agreement, at an address
   nobody can guess). Served ONLY at https://links.peakpickleball.us/sponsorship-terms-<token>/ (the rewrite in traverse/marketing-site's
   .htaccess); any other host is 404. Each version is a dated file in ~/www/traverseplatforms.com/peak-terms-data/ (outside the web root):
   /sponsorship-terms-<token>/            the current version (the newest date)
   /sponsorship-terms-<token>/2026-12-03/ that version, for ever, so a sponsor can always see what they signed.
   Not in search engines (noindex header + meta), no referrer sent. Source: matthew/peak-pickleball-sponsorship/terms-site/. */
header('X-Robots-Tag: noindex, nofollow, noarchive'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
$host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
$dir = dirname(__DIR__, 2) . '/peak-terms-data';
$all = array_map(fn($f) => basename($f, '.html'), glob($dir . '/20[0-9][0-9]-[01][0-9]-[0-3][0-9].html') ?: []); sort($all);
$v = trim((string) ($_GET['v'] ?? ''), '/');
if ($host !== 'links.peakpickleball.us' || !$all || ($v !== '' && !in_array($v, $all, true))) { http_response_code(404); header('Content-Type: text/plain'); exit("Not found\n"); }
$cur = end($all); $show = $v !== '' ? $v : $cur;
$when = (new DateTime($show))->format('j F Y');
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: public, max-age=300');
?><!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive">
<title>Peak Pickleball Sponsorship Terms</title>
<style>
body{margin:0;background:#f4f6f8;color:#231F20;font:16px/1.6 Arial,Helvetica,sans-serif}
main{max-width:780px;margin:0 auto;background:#fff;padding:28px 34px 40px}
.top{border-bottom:3px solid #23C5E2;padding-bottom:14px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}
.top img{width:210px;height:auto;display:block}
h1{font-size:26px;color:#1F3D67;margin:8px 0 4px}
.ver{color:#5b6573;font-size:14px;margin:0 0 18px}
.ver a{color:#1F3D67}
h2{font-size:18px;color:#1F3D67;margin:26px 0 8px;padding-top:6px;border-top:1px solid #e3e8ee}
p{margin:0 0 10px}
.foot{margin-top:28px;padding-top:12px;border-top:1px solid #e3e8ee;color:#5b6573;font-size:13px}
.pr{font:600 14px Arial,sans-serif;background:#1F3D67;color:#fff;border:0;border-radius:6px;padding:8px 14px;cursor:pointer}
@media print{body{background:#fff}main{padding:0;max-width:none}.pr{display:none}h2{break-after:avoid}}
</style></head><body><main>
<div class="top"><img src="/peak-logo.png" alt="Peak Pickleball"><button class="pr" onclick="window.print()">Print or save as PDF</button></div>
<h1>Sponsorship Terms</h1>
<p class="ver">Version dated <?= htmlspecialchars($when) ?><?php if ($show !== $cur): ?>. A newer version is dated <?= htmlspecialchars((new DateTime($cur))->format('j F Y')) ?>; this one stays here so every sponsor can see the version they signed.<?php endif; ?></p>
<?= file_get_contents($dir . '/' . $show . '.html') ?>
<p class="foot">ST4C Holdings LLC, doing business as Peak Pickleball · 1730 Briargate Blvd, Colorado Springs, CO 80920</p>
</main></body></html>
