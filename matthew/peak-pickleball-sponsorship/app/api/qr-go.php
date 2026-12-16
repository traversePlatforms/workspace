<?php
/* https://links.peakpickleball.us/q/<code> (5 Dec 2026): Peak's own QR codes. The site's .htaccess sends /q/<code> here (?c=<code>), on
 * links.peakpickleball.us only. An active code: a 302 to where it points now, and one count (qr-lib.php qrCount: per code per day, total,
 * unique by a daily-salted hash, the device). A paused, removed or unknown code: Peak's small "This code isn't active" page.
 * Kept fast: one SQLite read and one short write, nothing slow, nothing from outside. A count that fails never stops the redirect. */
declare(strict_types=1);
require __DIR__ . '/qr-lib.php';
$host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
if ($host !== 'links.peakpickleball.us' && PHP_SAPI !== 'cli-server') qrInactivePage();   /* only on Peak's own link name (the test server excepted) */
$c = qrNorm((string) ($_GET['c'] ?? ''));
if ($c === '') qrInactivePage();
try {
    $q = qrDb()->prepare("SELECT id, kind, url, status, hidden FROM code WHERE id = ? AND src = 'ours'"); $q->execute([$c]); $r = $q->fetch();
    /* 16 Dec 2026: a digital business card's code opens its card page (card-lib.php), wherever that lives now */
    if ($r && $r['kind'] === 'card') { require_once __DIR__ . '/card-lib.php'; $r['url'] = cardUrl((string) $r['id']); }
} catch (Throwable $e) { error_log('peak qr: ' . $e->getMessage()); $r = null; }
if (!$r || $r['status'] !== 'active' || (int) $r['hidden'] || !preg_match('#^https?://#i', (string) $r['url'])) qrInactivePage();
$ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && !qrIsBot($ua)) {
    try { qrCount((string) $r['id'], (string) ($_SERVER['REMOTE_ADDR'] ?? ''), $ua); } catch (Throwable $e) { error_log('peak qr count: ' . $e->getMessage()); }
}
header('Cache-Control: no-store, max-age=0'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer');
header('Location: ' . $r['url'], true, 302);
exit;
