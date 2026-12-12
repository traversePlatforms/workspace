<?php
/* One person signs in: Matthew. The first password is made with a one-time setup code (set on the server by hand, then gone);
   after that, the password only. Eight wrong tries in 15 minutes from one address locks that address out for the rest of them. */
declare(strict_types=1);

function aSessionStart(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = (($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('asst');
    /* stays signed in for a year on this device (2026-11-10, Matthew: 'make it so when i log in it stays logged in'); was a browser-session cookie (lost whenever the hub window closed) and 14 days at most */
    session_set_cookie_params(['lifetime' => 365 * 86400, 'path' => rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/') . '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
    ini_set('session.save_path', aDataDir());
    ini_set('session.gc_maxlifetime', (string) (365 * 86400));
    session_start();
}
function signedIn(): bool {
    aSessionStart();
    $ok = !empty($_SESSION['ok']) && ($_SESSION['at'] ?? 0) > time() - 365 * 86400;
    /* 12 Dec 2026: a session made from his passkey sign-in ends when that passkey sign-in ends (Sign out everywhere, the passkey removed) */
    if ($ok && !empty($_SESSION['pk']) && !(aOwnerLib() && function_exists('ownMintOk') && ownMintOk(['pk' => (string) $_SESSION['pk']]))) {
        $_SESSION = []; $ok = false;
    }
    /* one sign-in (10 Dec 2026): his own Peak app sign-in in this browser signs him in here too, unless he signed out of J.A.R.V.I.S. here;
       12 Dec 2026: and his passkey sign-in (Face ID / fingerprint on the Traverse home) */
    if (!$ok && ($_GET['action'] ?? '') !== 'signout' && !headers_sent() && aOwnerLib() && in_array($via = ownAnchor('jarvis', ['jarvis']), ['peak-desk', 'passkey'], true)) {
        session_regenerate_id(true); $_SESSION['ok'] = 1; $_SESSION['at'] = time(); $_SESSION['via'] = $via;
        if ($via === 'passkey') $_SESSION['pk'] = (string) (ownMintTag()['pk'] ?? ''); else unset($_SESSION['pk']);
        alog('signin', ['ip' => ip(), 'via' => $via === 'passkey' ? 'his passkey (Face ID / fingerprint)' : 'his Peak app sign-in']);
        $ok = true;
    }
    if ($ok) aKeep();
    return $ok;
}
/* ---- One sign-in for Matthew (10 Dec 2026, Matthew: "automaticcaly sign me into the post calendar too i noticed im logged out. logged me in
   to everything that I should be logged into"). owner-signin/owner.php beside public_html is the shared check every one of his apps uses.
   Here: (1) his Peak app sign-in (peakdesk, Matthew Sharpe's own) signs him in to J.A.R.V.I.S. (above); (2) a browser signed in here with his
   PASSWORD gets the J.A.R.V.I.S. pass, cookie jvown (path /, so his other apps see it), whose sha256 alone is kept in data/owner-pass.json,
   so his other apps let him in from it; a sign-in that came from the Peak app gets no pass (no chain). Signing out here drops the pass and
   leaves the "signed out here" mark. (3) His sign-in here is a rolling year: renewed at most once a day. OWNER_SIGNIN: the tests' copy. */
function aOwnerLib(): bool {
    static $ok = null; if ($ok !== null) return $ok;
    $f = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('OWNER_SIGNIN') : '') ?: dirname(__DIR__, 2) . '/owner-signin/owner.php';
    if (is_file($f)) require_once $f;
    return $ok = function_exists('ownAnchor');
}
function aHttps(): bool { return (($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'); }
function aKeep(): void {
    static $done = false; if ($done || headers_sent()) return; $done = true;
    $now = time();
    if ((int) ($_SESSION['at'] ?? 0) < $now - 86400) {   /* a rolling year */
        $_SESSION['at'] = $now; $p = session_get_cookie_params();
        setcookie(session_name(), session_id(), ['expires' => $now + 365 * 86400, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
    }
    if (in_array($_SESSION['via'] ?? '', ['peak-desk', 'passkey'], true)) return;   /* no pass from a borrowed sign-in */
    $t = (string) ($_COOKIE['jvown'] ?? ''); $h = preg_match('/^[0-9a-f]{64}$/', $t) ? hash('sha256', $t) : '';
    $cur = $h !== '' ? (jget('owner-pass.json')[$h] ?? null) : null;
    if (is_array($cur) && (int) ($cur['at'] ?? 0) > $now - 86400) return;   /* fresh: nothing to write */
    if (!is_array($cur)) { $t = bin2hex(random_bytes(32)); $h = hash('sha256', $t); }
    jedit('owner-pass.json', function ($P) use ($h, $now) {
        foreach ($P as $k => $e) if ((int) ($e['at'] ?? 0) < $now - 365 * 86400) unset($P[$k]);
        $P[$h] = ['at' => $now]; return $P;
    });
    setcookie('jvown', $t, ['expires' => $now + 365 * 86400, 'path' => '/', 'secure' => aHttps(), 'httponly' => true, 'samesite' => 'Lax']);
}
/** signing out of J.A.R.V.I.S.: this browser's pass goes, and the "signed out here" mark is left so the Peak app does not sign him straight back in */
function aSignOutOwner(): void {
    $t = (string) ($_COOKIE['jvown'] ?? '');
    if (preg_match('/^[0-9a-f]{64}$/', $t)) { $h = hash('sha256', $t); jedit('owner-pass.json', function ($P) use ($h) { unset($P[$h]); return $P; }); }
    if (!headers_sent()) setcookie('jvown', '', ['expires' => 1, 'path' => '/', 'secure' => aHttps(), 'httponly' => true, 'samesite' => 'Lax']);
    if (aOwnerLib()) ownSignedOut('jarvis');
}
function ip(): string { return (string) ($_SERVER['REMOTE_ADDR'] ?? '?'); }
function tooManyTries(): bool {
    $r = jget('tries.json'); $mine = array_filter((array) ($r[ip()] ?? []), fn($t) => $t > time() - 900);
    return count($mine) >= 8;
}
function noteTry(): void { jedit('tries.json', function ($r) { $r[ip()] = array_values(array_filter((array) ($r[ip()] ?? []), fn($t) => $t > time() - 900)); $r[ip()][] = time(); return $r; }); }
function signIn(string $password): bool {
    if (tooManyTries()) return false;
    $h = (string) (cfg()['passwordHash'] ?? '');
    if ($h === '' || !password_verify($password, $h)) { noteTry(); alog('signin failed', ['ip' => ip()]); return false; }
    aSessionStart(); session_regenerate_id(true); $_SESSION['ok'] = 1; $_SESSION['at'] = time(); unset($_SESSION['via'], $_SESSION['pk']);
    if (aOwnerLib()) ownClearOut('jarvis');   /* signed in here with the password: the "signed out here" mark goes */
    alog('signin', ['ip' => ip()]);
    return true;
}
/** the first password, with the setup code */
function firstPassword(string $code, string $password): ?string {
    if (tooManyTries()) return 'Too many tries. Wait 15 minutes.';
    $c = cfg();
    if (!empty($c['passwordHash'])) return 'A password is already set.';
    if (empty($c['setupCodeHash']) || !password_verify($code, (string) $c['setupCodeHash'])) { noteTry(); return 'That setup code is not right.'; }
    if (mb_strlen($password) < 12) return 'Use at least 12 characters.';
    jedit('config.json', function ($c) use ($password) { $c['passwordHash'] = password_hash($password, PASSWORD_DEFAULT); unset($c['setupCodeHash']); return $c; });
    aSessionStart(); session_regenerate_id(true); $_SESSION['ok'] = 1; $_SESSION['at'] = time();
    alog('password set', ['ip' => ip()]);
    return null;
}
/** a POST from another site is refused (the cookie is Lax already; this is the second lock) */
function sameOrigin(): bool {
    $o = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($o === '') return true;
    $p = parse_url($o); $h = ($p['host'] ?? '') . (isset($p['port']) ? ':' . $p['port'] : '');
    return $h === ($_SERVER['HTTP_HOST'] ?? '');
}
