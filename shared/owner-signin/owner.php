<?php
declare(strict_types=1);
/* One sign-in for Matthew (10 Dec 2026, Matthew: "automaticcaly sign me into the post calendar too i noticed im logged out. logged me in to
 * everything that I should be logged into").
 *
 * Lives beside public_html at ~/www/traverseplatforms.com/owner-signin/owner.php (outside the web root; shared/owner-signin/deploy.sh puts it
 * there). Each of Matthew's own apps requires it on its sign-in check: when that app has no sign-in of its own in this browser, a valid sign-in
 * of Matthew's in one of the two anchors lets him in as himself, at his normal rights in that app. Nobody else is ever let in by this.
 *
 * The anchors (read only; nothing here writes their files or copies their tokens):
 *   peak-desk  the Peak app's own sign-in: cookie peakdesk (path /, 48 hex), its sha256 in peak-desk-data/sessions.json, the entry's name
 *              exactly "Matthew Sharpe" and role admin, used within a year (the desk renews it daily while he uses it). Claude Check, the
 *              staff, and "See through their eyes" (a header, never a session) never match.
 *   jarvis     his J.A.R.V.I.S. sign-in: J.A.R.V.I.S. (assistant-private/lib/auth.php) gives a browser that signed in there with his password a
 *              cookie jvown (path /, 64 hex) and keeps only its sha256 in assistant-private/data/owner-pass.json, used within a year;
 *              signing out of J.A.R.V.I.S. drops it. J.A.R.V.I.S. is Matthew's alone, so any live entry is his.
 *
 * Signing out of one app: that app calls ownSignedOut(app), which leaves a cookie own_out_<app> (path /, 12 hours) so the anchor does not sign
 * him straight back in there; signing in to that app with its code clears it (ownClearOut). The marker only ever turns this off.
 *
 * Tests: OWNER_PEAK_DESK_DATA and OWNER_JV_DATA point at stand-in folders, on the command line and php's test server only. */

const OWN_NAME = 'Matthew Sharpe';
const OWN_DAYS = 365;
const OWN_OUT_HOURS = 12;

function ownTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function ownSite(): string { return dirname(__DIR__); }
function ownJson(string $f): array { $j = json_decode((string) @file_get_contents($f), true); return is_array($j) ? $j : []; }
function ownApp(string $app): string { return substr((string) preg_replace('/[^a-z0-9-]/', '', strtolower($app)), 0, 40); }
function ownHttps(): bool { return (($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'); }

/** the Peak app's sign-in, Matthew's own only */
function ownPeakDesk(): bool {
    $t = (string) ($_COOKIE['peakdesk'] ?? '');
    if (!preg_match('/^[0-9a-f]{48}$/', $t)) return false;
    $dir = (ownTest() ? (string) getenv('OWNER_PEAK_DESK_DATA') : '') ?: ownSite() . '/peak-desk-data';
    $e = ownJson($dir . '/sessions.json')[hash('sha256', $t)] ?? null;
    return is_array($e) && ($e['name'] ?? '') === OWN_NAME && ($e['role'] ?? '') === 'admin' && (int) ($e['at'] ?? 0) > time() - OWN_DAYS * 86400;
}
/** J.A.R.V.I.S.'s pass for this browser */
function ownJvDir(): string { return (ownTest() ? (string) getenv('OWNER_JV_DATA') : '') ?: ownSite() . '/assistant-private/data'; }
function ownJarvis(): bool {
    $t = (string) ($_COOKIE['jvown'] ?? '');
    if (!preg_match('/^[0-9a-f]{64}$/', $t)) return false;
    $e = ownJson(ownJvDir() . '/owner-pass.json')[hash('sha256', $t)] ?? null;
    return is_array($e) && (int) ($e['at'] ?? 0) > time() - OWN_DAYS * 86400;
}
/** which anchor lets Matthew into $app now (null: none, or he signed out of $app in this browser). $skip: anchors this app must not use */
function ownAnchor(string $app, array $skip = []): ?string {
    if (isset($_COOKIE['own_out_' . ownApp($app)])) return null;
    if (!in_array('peak-desk', $skip, true) && ownPeakDesk()) return 'peak-desk';
    if (!in_array('jarvis', $skip, true) && ownJarvis()) return 'jarvis';
    return null;
}
/** he signed out of $app: no anchor sign-in there from this browser for OWN_OUT_HOURS, or until he signs in there with its code */
function ownSignedOut(string $app): void {
    if (headers_sent()) return;
    setcookie('own_out_' . ownApp($app), '1', ['expires' => time() + OWN_OUT_HOURS * 3600, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => ownHttps()]);
}
function ownClearOut(string $app): void {
    $n = 'own_out_' . ownApp($app);
    if (!isset($_COOKIE[$n]) || headers_sent()) return;
    setcookie($n, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => ownHttps()]);
}
