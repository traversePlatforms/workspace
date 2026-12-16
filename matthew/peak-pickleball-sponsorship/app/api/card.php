<?php
/* https://links.peakpickleball.us/c/<code> (16 Dec 2026, Matthew: "yes build the digital business card option"): a Peak pro's digital
 * business card. The site's .htaccess sends /c/<code> here (?c=<code>) and /c/<code>/<file> (?c=<code>&f=<file>), on
 * links.peakpickleball.us only. The files: vcf (Save contact, a vCard 3.0), p-<16 hex>.jpg (the photo, only the card's current one),
 * logo.png and icon.png (Peak's), manifest.webmanifest (Add to Home Screen). A paused, removed or unknown card: Peak's small "This code
 * isn't active" page (qr-lib.php), as for the QR codes. Each open of the page and each Save contact is counted (card-lib.php cardCount:
 * per card per day, unique by the daily-salted hash, never an IP); bots, link previews and HEAD requests are not. No script, no cookie.
 * The details come from card-lib.php; see there. */
declare(strict_types=1);
require __DIR__ . '/card-lib.php';
$host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
if ($host !== 'links.peakpickleball.us' && PHP_SAPI !== 'cli-server') qrInactivePage();   /* only on Peak's own link name (the test server excepted) */
$c = qrNorm((string) ($_GET['c'] ?? '')); $f = (string) ($_GET['f'] ?? '');
if ($c === '' || ($f !== '' && !preg_match('/^(vcf|logo\.png|icon\.png|manifest\.webmanifest|p-[a-f0-9]{16}\.jpg)$/', $f))) qrInactivePage();
try {
    $q = qrDb()->prepare("SELECT id, status, hidden FROM code WHERE id = ? AND src = 'ours' AND kind = 'card'"); $q->execute([$c]); $r = $q->fetch();
    $card = $r ? cardGet((string) $r['id']) : null;
} catch (Throwable $e) { error_log('peak card: ' . $e->getMessage()); $r = null; $card = null; }
if (!$r || !$card || $r['status'] !== 'active' || (int) $r['hidden']) qrInactivePage();
$id = (string) $r['id']; $d = $card['data'];
$ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400); $real = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && !qrIsBot($ua);
header('X-Robots-Tag: noindex, nofollow'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
$u = fn(string $file) => cardUrl($id, $file);
if ($f === 'logo.png' || $f === 'icon.png') {
    $p = cardAsset($f); if ($p === null) qrInactivePage();
    header('Content-Type: image/png'); header('Cache-Control: public, max-age=86400'); header('Content-Length: ' . filesize($p)); readfile($p); exit;
}
if (str_starts_with($f, 'p-')) {
    $name = substr($f, 0, -4); $p = cardPhotoFile($name);
    if ($name !== $card['photo'] || !is_file($p)) qrInactivePage();   /* only the card's own current photo; a new upload has a new name */
    header('Content-Type: image/jpeg'); header('Cache-Control: public, max-age=86400'); header('Content-Length: ' . filesize($p)); readfile($p); exit;
}
if ($f === 'manifest.webmanifest') { header('Content-Type: application/manifest+json'); header('Cache-Control: no-cache'); echo cardManifest($d, $id, $u); exit; }
if ($f === 'vcf') {
    $ph = $card['photo'] !== '' && is_file(cardPhotoFile($card['photo'], true)) ? (string) file_get_contents(cardPhotoFile($card['photo'], true)) : '';
    $v = cardVcf($d, $ph, cardUrl($id));
    if ($real) { try { cardCount($id, 'save', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), $ua); } catch (Throwable $e) { error_log('peak card count: ' . $e->getMessage()); } }
    header('Content-Type: text/vcard; charset=utf-8'); header('Cache-Control: no-store'); header('Content-Disposition: attachment; filename="' . cardSlug($d['name']) . '.vcf"');
    header('Content-Length: ' . strlen($v)); echo $v; exit;
}
if ($real) { try { cardCount($id, 'view', (string) ($_SERVER['REMOTE_ADDR'] ?? ''), $ua); } catch (Throwable $e) { error_log('peak card count: ' . $e->getMessage()); } }
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-cache, max-age=0');
header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
echo cardPage($d, $card['photo'], $u);
