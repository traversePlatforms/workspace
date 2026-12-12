<?php
declare(strict_types=1);
/* Passkey sign-in on the Traverse home (12 Dec 2026, Matthew: "I want to minimize sign in efforts across the board. So being able to sign
   into the homepage should make it so no codes are needed" ... "yes build the passkey"). The page is /home-bb5624/signin/; the work is in
   owner-signin/passkey.php beside public_html (the checks, the files), this only answers the page.
     GET  ?a=state      this browser: signed in with a passkey or not, signed in at all (his one sign-in), and (signed in) his passkeys
     POST ?a=authopts   a sign-in challenge (rate limited)            POST ?a=authdone  the device's answer: sets the cookie
     POST ?a=regopts    a set-up challenge (signed in only)           POST ?a=regdone   the new passkey: kept, and J.A.R.V.I.S. tells him
     POST ?a=remove     a passkey goes (signed in only)               POST ?a=signout   this browser's passkey sign-in ends
     POST ?a=signoutall every passkey sign-in ends, on every device (signed in only)
   POSTs need the X-PK: 1 header and, when the browser sends one, this site's own Origin. Only Matthew has a sign-in here; nobody else's
   changes. Tests: HOME_SITE, OWNER_SIGNIN, PASSKEY_JV_TOOL (php on the command line or its own test server only). */
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff');
date_default_timezone_set('America/Denver');
$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$SITE = ($TEST ? (string) getenv('HOME_SITE') : '') ?: dirname(__DIR__, 3);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
function out(array $j, int $code = 200): void { http_response_code($code); echo json_encode($j, JSON_UNESCAPED_SLASHES); exit; }
if (!function_exists('ownAnchor') || !function_exists('ownPasskeyLib') || !ownPasskeyLib()) out(['ok' => false, 'error' => 'Passkeys are not set up on this server yet.'], 503);

$a = (string) ($_GET['a'] ?? 'state');
$post = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
if ($post) {
    if (($_SERVER['HTTP_X_PK'] ?? '') !== '1') out(['ok' => false, 'error' => 'Bad request.'], 400);
    $o = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($o !== '' && $o !== pkOrigin()) out(['ok' => false, 'error' => 'Bad request.'], 403);
}
$B = $post ? json_decode((string) file_get_contents('php://input'), true) : [];
if (!is_array($B)) $B = [];
$anchor = ownAnchor('home-bb5624');
$need = function () use ($anchor) { if ($anchor === null) out(['ok' => false, 'signin' => true, 'error' => 'Sign in first.'], 401); };

/** J.A.R.V.I.S. tells him (his main thread, which alerts his phone): the tool beside the site, as the Prospect Desk's jvAlert does */
function pkAlert(string $text, string $site, bool $test): bool {
    $tool = ($test ? (string) getenv('PASSKEY_JV_TOOL') : '') ?: $site . '/assistant-private/jvdesk.php';
    if (!is_file($tool)) return false;
    $bin = PHP_BINARY !== '' && is_executable(PHP_BINARY) && $test ? PHP_BINARY : (is_executable('/usr/local/bin/php') ? '/usr/local/bin/php' : 'php');
    $p = @proc_open([$bin, $tool, 'reply', 'h202611181123486ccb', 'answered'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($p)) return false;
    fwrite($pipes[0], $text); fclose($pipes[0]); stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]);
    return proc_close($p) === 0;
}

switch ($a) {
    case 'state':
        $L = pkList();
        out(['ok' => true, 'passkey' => ownPasskey() !== null, 'signedIn' => $anchor !== null, 'via' => $anchor, 'any' => count($L) > 0]
            + ($anchor !== null ? ['list' => $L] : []));
    case 'authopts':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        if (!pkRead('creds.json')) out(['ok' => false, 'error' => 'No passkey is set up yet. Sign in with your code, then set one up here.'], 404);
        if (!pkRateOk(true)) { pkLog('sign-in refused', ['why' => 'rate']); out(['ok' => false, 'error' => 'Too many tries. Wait 15 minutes.'], 429); }
        out(['ok' => true, 'options' => pkAuthOptions()]);
    case 'authdone':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        if (!pkRateOk(false)) out(['ok' => false, 'error' => 'Too many tries. Wait 15 minutes.'], 429);
        [$ok, $x] = pkAuthFinish($B);
        if (!$ok) { pkRateOk(true); out(['ok' => false, 'error' => $x], 401); }
        out(['ok' => true, 'name' => $x]);
    case 'regopts':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        $need();
        out(['ok' => true, 'options' => pkRegOptions()]);
    case 'regdone':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        $need();
        [$ok, $x] = pkRegFinish($B);
        if (!$ok) out(['ok' => false, 'error' => $x], 400);
        $name = trim(mb_substr((string) preg_replace('/[\x00-\x1f<>]/', '', (string) ($B['name'] ?? '')), 0, 40)) ?: 'This device';
        $sent = pkAlert('A new passkey (Face ID / fingerprint sign-in) was set up for your Traverse apps: "' . $name . '", ' . date('D j M, g:i a') . '. If this was not you, open the Traverse home, Sign-in, and remove it, then Sign out everywhere.', $GLOBALS['SITE'], $GLOBALS['TEST']);
        if (!$sent) pkLog('alert not sent', ['cred' => substr($x, 0, 12)]);
        out(['ok' => true, 'id' => $x, 'alerted' => $sent]);
    case 'remove':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        $need();
        if (!pkRemove((string) ($B['id'] ?? ''))) out(['ok' => false, 'error' => 'No such passkey.'], 404);
        out(['ok' => true]);
    case 'signout':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        pkSignOutHere(); out(['ok' => true]);
    case 'signoutall':
        if (!$post) out(['ok' => false, 'error' => 'POST required'], 405);
        $need();
        out(['ok' => true, 'ended' => pkSignOutAll()]);
}
out(['ok' => false, 'error' => 'Unknown action.'], 404);
