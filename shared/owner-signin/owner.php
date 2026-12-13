<?php
declare(strict_types=1);
/* One sign-in for Matthew (10 Dec 2026, Matthew: "automaticcaly sign me into the post calendar too i noticed im logged out. logged me in to
 * everything that I should be logged into").
 *
 * Lives beside public_html at ~/www/traverseplatforms.com/owner-signin/owner.php (outside the web root; shared/owner-signin/deploy.sh puts it
 * there). Each of Matthew's own apps requires it on its sign-in check: when that app has no sign-in of its own in this browser, a valid sign-in
 * of Matthew's in one of the two anchors lets him in as himself, at his normal rights in that app. Nobody else is ever let in by ownAnchor;
 * the staff have their own, narrower check at the end of this file (ownStaff, 11 Dec 2026).
 *
 * The anchors (read only; nothing here writes their files or copies their tokens):
 *   peak-desk  the Peak app's own sign-in: cookie peakdesk (path /, 48 hex), its sha256 in peak-desk-data/sessions.json, the entry's name
 *              exactly "Matthew Sharpe" and role admin, used within a year (the desk renews it daily while he uses it). Claude Check, the
 *              staff, and "See through their eyes" (a header, never a session) never match.
 *   jarvis     his J.A.R.V.I.S. sign-in: J.A.R.V.I.S. (assistant-private/lib/auth.php) gives a browser that signed in there with his password a
 *              cookie jvown (path /, 64 hex) and keeps only its sha256 in assistant-private/data/owner-pass.json, used within a year;
 *              signing out of J.A.R.V.I.S. drops it. J.A.R.V.I.S. is Matthew's alone, so any live entry is his.
 *   passkey    (12 Dec 2026) his Face ID / fingerprint sign-in on the Traverse home: cookie tvpk, checked by passkey.php beside this file
 *              (signed with the server's key, its line still in passkey-data/sessions.json). Tried first. Sign out everywhere ends them all.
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
    return is_array($e) && ($e['name'] ?? '') === OWN_NAME && ($e['role'] ?? '') === 'admin' && (int) ($e['at'] ?? 0) > time() - OWN_DAYS * 86400
        && !isset($e['pk']);   /* 12 Dec 2026: a Peak sign-in the Peak app made from his passkey is not an anchor of its own (it ends with the passkey's) */
}
/** J.A.R.V.I.S.'s pass for this browser */
function ownJvDir(): string { return (ownTest() ? (string) getenv('OWNER_JV_DATA') : '') ?: ownSite() . '/assistant-private/data'; }
function ownJarvis(): bool {
    $t = (string) ($_COOKIE['jvown'] ?? '');
    if (!preg_match('/^[0-9a-f]{64}$/', $t)) return false;
    $e = ownJson(ownJvDir() . '/owner-pass.json')[hash('sha256', $t)] ?? null;
    return is_array($e) && (int) ($e['at'] ?? 0) > time() - OWN_DAYS * 86400;
}
/* passkey (12 Dec 2026, Matthew: "being able to sign into the homepage should make it so no codes are needed"): his Face ID / fingerprint
   sign-in on the Traverse home (/home-bb5624/signin/) leaves cookie tvpk (path /, 30 days from last use); passkey.php beside this file checks
   it (signature with the server's own key, and its line still in passkey-data/sessions.json: "Sign out everywhere" empties that). Loaded only
   when the cookie is there. OWNER_PASSKEY: the tests' copy of passkey.php. */
function ownPasskeyLib(): bool {
    static $ok = null; if ($ok !== null) return $ok;
    $f = (ownTest() ? (string) getenv('OWNER_PASSKEY') : '') ?: __DIR__ . '/passkey.php';
    if (!function_exists('pkSession') && is_file($f)) require_once $f;
    return $ok = function_exists('pkSession');
}
/** this browser's passkey sign-in (its session id), or null */
function ownPasskey(): ?string {
    if ((string) ($_COOKIE['tvpk'] ?? '') === '' || !ownPasskeyLib()) return null;
    return pkSession();
}
/** which anchor lets Matthew into $app now (null: none, or he signed out of $app in this browser). $skip: anchors this app must not use */
function ownAnchor(string $app, array $skip = []): ?string {
    if (isset($_COOKIE['own_out_' . ownApp($app)])) return null;
    if (!in_array('passkey', $skip, true) && ownPasskey() !== null) return 'passkey';
    if (!in_array('peak-desk', $skip, true) && ownPeakDesk()) return 'peak-desk';
    if (!in_array('jarvis', $skip, true) && ownJarvis()) return 'jarvis';
    return null;
}
/* An app that makes a session of its own from ownAnchor (Posts, Emails, Prospects, Hiring, J.A.R.V.I.S., the Peak app) adds ownMintTag() to
   that session, and checks ownMintOk(session) each time it reads it: a session made from a passkey sign-in ends when that passkey sign-in
   ends (Sign out here, Sign out everywhere, the passkey removed, 30 days unused). A session made any other way is untouched. */
function ownMintTag(): array { $s = ownPasskey(); return $s !== null ? ['pk' => $s] : []; }   /* ownAnchor tries the passkey first */
function ownMintOk(array $session): bool {
    $pk = (string) ($session['pk'] ?? ''); if ($pk === '') return true;
    if (!ownPasskeyLib()) return false;
    return ownPasskeyAlive($pk);
}
/** is passkey sign-in $sid still on the list (any browser: the session that was made from it may be read with another cookie set) */
function ownPasskeyAlive(string $sid): bool {
    if (!preg_match('/^[0-9a-f]{32}$/', $sid) || !ownPasskeyLib()) return false;
    $l = pkRead('sessions.json')[$sid] ?? null;
    return is_array($l) && (int) ($l['seen'] ?? 0) >= time() - PK_DAYS * 86400 && isset(pkRead('creds.json')[(string) ($l['cred'] ?? '')]);
}
/** someone signed out of $app: no anchor sign-in there from this browser for OWN_OUT_HOURS, or until a code sign-in there. $who: the name
    of the sign-in that ended. Matthew's (or an unknown one) leaves '1', which stops everyone's; a staff person's adds only their own mark
    (11 Dec 2026), so it stops them and Matthew (any mark stops him, as before) but not a colleague who shares the browser */
function ownSignedOut(string $app, string $who = ''): void {
    if (headers_sent()) return;
    $n = 'own_out_' . ownApp($app); $cur = (string) ($_COOKIE[$n] ?? '');
    if ($who === '' || strcasecmp(trim($who), OWN_NAME) === 0 || $cur === '1') $v = '1';
    else { $k = preg_match('/^[0-9a-f]{12}(\.[0-9a-f]{12})*$/', $cur) ? explode('.', $cur) : []; $k[] = ownStaffKey($who); $v = implode('.', array_slice(array_values(array_unique($k)), -8)); }
    setcookie($n, $v, ['expires' => time() + OWN_OUT_HOURS * 3600, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => ownHttps()]);
    $_COOKIE[$n] = $v;
}
function ownClearOut(string $app): void {
    $n = 'own_out_' . ownApp($app);
    if (!isset($_COOKIE[$n]) || headers_sent()) return;
    setcookie($n, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => ownHttps()]);
}

/* ==== One sign-in for the staff (11 Dec 2026, Matthew: "Make sure the one sign in applies across the board for everyone") ====
 * A staff person signed in to their HOME app in this browser is let into the other apps they ALREADY have, at exactly the level they
 * already have there, with no second code. Nothing here gives anyone an app or a level they did not have: each app below says where the
 * level comes from, and the app itself still applies every rule it applies to a code sign-in. Matthew never matches here (his own path is
 * above, unchanged), nor does Claude Check, nor the Sixfold super line. No other company's app is ever reached: each app names the one home
 * it takes. Customer installs (tr-, ty-, tx-, ts-, tg-, tq-, hl-, summit-, practice-) never call this. Read only: nothing here writes a
 * home's files. See STAFF-SIGNIN.md beside this file for who gets what.
 *
 * Homes:
 *   peak-desk  the Peak app (cookie peakdesk): the session's name and role, used within OWN_STAFF_PEAK_DAYS (the desk's own limit for
 *              everyone but Matthew), and an account of that name and role still in peak-desk-data/accounts.json (one only).
 *   sixfold    the Sixfold 365 app (cookie sfr, api/rounds.php): the cookie checked as the app checks it (signed with the app's session key
 *              from sixfold-private/rounds-codes.php, not run out, its sign-in still on the signed-in list rounds-sessions.json, not ended by
 *              an admin's Sign out), and the person's CURRENT name and role from the merged list (codes file + rounds-accounts.json).
 * Apps (OWN_STAFF_APPS, keyed by the app's folder, the same name its "signed out here" mark uses):
 *   desk:  the level the Peak home screen's tile gives (desk-qr.php homeLevel: the person's apps list, view/full/draft; the app switched on
 *          in home-apps.json). The app turns it into exactly the session its 60-second handoff makes (Peak only, 12 hours, then again).
 *   link:  home name => the person's OWN account name in that app. The app signs in that one account (refused if there are two, or if it
 *          is an admin), so the role and scope are the account's own, as if its code had been typed.
 * Signing out of one of these apps leaves the person's own mark (ownSignedOut with their name): no silent sign-in there for them from this
 * browser for OWN_OUT_HOURS or until they sign in there with a code. OWNER_SIXFOLD_PRIVATE: the tests' stand-in for sixfold-private. */
const OWN_STAFF_PEAK_DAYS = 60;
const OWN_STAFF_APPS = [
    'outbox-092b0f' => ['home' => 'peak-desk', 'desk' => 'emails'],   /* Peak's Member emails & texts (/outbox-092b0f/auto/) */
    'posts-9f88b1'  => ['home' => 'peak-desk', 'desk' => 'posts'],    /* Peak's Posts */
    'posts-ab8c57'  => ['home' => 'sixfold', 'link' => ['Jen McPherson' => 'Jen McPherson']],   /* Sixfold's Posts: Jen's own approver account */
    'hire-d219d7'   => ['home' => 'peak-desk', 'link' => ['Cai Silva' => 'Cai Silva']],         /* Surge's Hiring desk: Cai's own account */
];
const OWN_STAFF_LEVELS = ['emails' => ['view', 'full'], 'posts' => ['view', 'full', 'draft']];

function ownStaffKey(string $name): string { return substr(hash('sha256', 'own-out|' . strtolower(trim($name))), 0, 12); }
/** this person signed out of $app in this browser (their own mark, or the everyone mark '1', or a mark this code can't read) */
function ownStaffOut(string $app, string $name): bool {
    $v = (string) ($_COOKIE['own_out_' . ownApp($app)] ?? ''); if ($v === '') return false;
    if (!preg_match('/^[0-9a-f]{12}(\.[0-9a-f]{12})*$/', $v)) return true;
    return in_array(ownStaffKey($name), explode('.', $v), true);
}
function ownNotStaff(string $name): bool { $n = strtolower(trim($name)); return $n === '' || $n === strtolower(OWN_NAME) || str_starts_with($n, 'claude'); }
function ownPeakDir(): string { return (ownTest() ? (string) getenv('OWNER_PEAK_DESK_DATA') : '') ?: ownSite() . '/peak-desk-data'; }
/** the Peak app's sign-in in this browser, a staff person's only: [name, role, apps] or null */
function ownStaffPeak(): ?array {
    $t = (string) ($_COOKIE['peakdesk'] ?? '');
    if (!preg_match('/^[0-9a-f]{48}$/', $t)) return null;
    $e = ownJson(ownPeakDir() . '/sessions.json')[hash('sha256', $t)] ?? null;
    if (!is_array($e) || (int) ($e['at'] ?? 0) <= time() - OWN_STAFF_PEAK_DAYS * 86400) return null;
    $name = trim((string) ($e['name'] ?? '')); $role = (string) ($e['role'] ?? '');
    if (ownNotStaff($name) || $role === '') return null;
    $hit = null;
    foreach ((array) (ownJson(ownPeakDir() . '/accounts.json')['codes'] ?? []) as $a) if (is_array($a) && strcasecmp(trim((string) ($a['name'] ?? '')), $name) === 0) {
        if ($hit !== null) return null;   /* two accounts by that name: never guess */
        $hit = $a;
    }
    if ($hit === null || (string) ($hit['role'] ?? '') !== $role) return null;
    return ['name' => $name, 'role' => $role, 'apps' => array_values(array_map('strval', is_array($hit['apps'] ?? null) ? $hit['apps'] : []))];
}
/** the level the Peak home screen's tile gives this person for emails or posts (desk-qr.php homeLevel + homeConf), or null */
function ownPeakLevel(array $p, string $app): ?string {
    if (!isset(OWN_STAFF_LEVELS[$app]) || empty(ownJson(ownPeakDir() . '/home-apps.json')['apps'][$app]['on'])) return null;
    $lv = null;
    foreach ($p['apps'] as $x) { [$k, $l] = array_pad(explode(':', strtolower(trim($x)), 2), 2, ''); if ($k === $app) $lv = in_array($l, OWN_STAFF_LEVELS[$app], true) ? $l : 'view'; }
    return $p['role'] === 'admin' ? ($lv ?? 'view') : $lv;
}
function ownB64d(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true); }
/** the Sixfold 365 app's sign-in in this browser, a staff person's only: [name, role] or null */
function ownStaffSixfold(): ?array {
    $t = (string) ($_COOKIE['sfr'] ?? '');
    if ($t === '' || strlen($t) > 2000 || substr_count($t, '.') !== 1) return null;
    $priv = (ownTest() ? (string) getenv('OWNER_SIXFOLD_PRIVATE') : '') ?: ownSite() . '/sixfold-private';
    $f = $priv . '/rounds-codes.php'; if (!is_file($f) || !is_readable($f)) return null;
    $cfg = (static function (string $f) { return require $f; })($f); if (!is_array($cfg)) return null;
    $key = (string) ($cfg['session_key'] ?? ''); if (strlen($key) < 32 || $key === 'REPLACE-WITH-64-RANDOM-HEX-CHARACTERS') return null;
    [$body, $mac] = explode('.', $t, 2);
    if (!hash_equals(rtrim(strtr(base64_encode(hash_hmac('sha256', $body, $key, true)), '+/', '-_'), '='), $mac)) return null;
    $p = json_decode(ownB64d($body), true); $now = time();
    if (!is_array($p) || (int) ($p['exp'] ?? 0) < $now) return null;
    $c = (string) ($p['c'] ?? ''); if (!preg_match('/^[0-9a-f]{20}$/', $c)) return null;
    $acct = json_decode((string) @file_get_contents($priv . '/rounds-accounts.json'), true); if (!is_array($acct)) return null;
    $id = fn(string $code): string => substr(hash_hmac('sha256', 'code|' . $code, $key), 0, 20);
    /* the merged list, as rounds.php makes it: the codes file less the lines turned off, renamed or re-roled ones, then the app's own */
    $base = (array) ($cfg['people'] ?? []); $people = $base;
    foreach ($base as $code => $who) { $i = $id((string) $code);
        if (isset($acct['off'][$i])) { unset($people[$code]); continue; }
        if (isset($acct['over'][$i]) && is_array($acct['over'][$i])) $people[$code] = [(string) ($acct['over'][$i][0] ?? ''), (string) ($acct['over'][$i][1] ?? '')]; }
    foreach ((array) ($acct['people'] ?? []) as $code => $x) if (is_array($x) && !isset($base[$code])) $people[(string) $code] = [(string) ($x[0] ?? ''), (string) ($x[1] ?? 'crew')];
    $line = null; foreach ($people as $code => $who) if (is_array($who) && hash_equals($id((string) $code), $c)) $line = $who;
    if ($line === null) return null;
    $days = isset($p['d']) ? (int) $p['d'] : (int) ($cfg['session_days'] ?? 45);
    $kick = (int) ($acct['kick'][$c] ?? 0); if ($kick && (int) $p['exp'] - $days * 86400 <= $kick) return null;   /* signed out by an admin */
    $tag = preg_match('/^[0-9a-f]{20}$/', (string) ($p['t'] ?? '')) ? (string) $p['t'] : substr(hash('sha256', 'sid|' . $t), 0, 20);
    $l = (json_decode((string) @file_get_contents($priv . '/rounds-sessions.json'), true)['s'] ?? [])[$tag] ?? null;   /* signed out on the phone: its line is gone */
    if (!is_array($l) || (string) ($l[0] ?? '') !== $c || (int) ($l[1] ?? 0) < $now) return null;
    $name = trim((string) ($line[0] ?? '')); $role = (string) ($line[1] ?? '');
    if (ownNotStaff($name) || $role === '' || $role === 'super') return null;
    return ['name' => $name, 'role' => $role];
}
/** what a staff person signed in to their home in this browser gets in $app: ['name' => their name there, 'level' => view|full|draft]
    (desk apps) or ['name' => their own account's name there] (linked apps); null: nothing (not staff, not theirs, signed out here) */
function ownStaff(string $app): ?array {
    $app = ownApp($app); $cfg = OWN_STAFF_APPS[$app] ?? null; if ($cfg === null) return null;
    $who = match ($cfg['home']) { 'peak-desk' => ownStaffPeak(), 'sixfold' => ownStaffSixfold(), default => null };
    if ($who === null) return null;
    if (isset($cfg['desk'])) { $lv = ownPeakLevel($who, $cfg['desk']); if ($lv === null) return null; $o = ['name' => $who['name'], 'level' => $lv]; }
    else { $to = $cfg['link'][$who['name']] ?? null; if (!is_string($to) || $to === '') return null; $o = ['name' => $to]; }
    if (ownStaffOut($app, $o['name'])) return null;
    return $o + ['home' => $cfg['home']];
}

/* ==== See through their eyes in the desk apps (13 Dec 2026, Matthew: "build in an options so that I can click on apps in their homepage so i
 * can see what they see inside the apps incase i need to remove or add stuff") ====
 * The Peak home's See someone's home keeps the person in this browser tab (sessionStorage peakhome.viewas, the same site), and Member emails
 * & texts and Posts send it as a header, X-View-As: <Peak person>, exactly as the Peak desk's own See through their eyes does. A header, never
 * a session: nothing is signed in as them and nothing is written here. ownViewAsPeak only says who the person is and the level their own
 * home tile gives them in that app; THE APP must first have decided the real sign-in is Matthew's own (his own session there, or ownAnchor),
 * because the header means nothing on anyone else's, and the app must refuse every change while it answers as them (look only).
 * Returns null when there is no header; ['name', 'role', 'level' => view|full|draft|null] otherwise (level null: the app is not on their home,
 * or the app is switched off; the app says so and shows nothing). Refused (['error']): no such Peak account, two by that name, or Matthew. */
function ownViewAsHeader(): string { return trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')); }
function ownViewAsPeak(string $deskApp): ?array {
    $n = ownViewAsHeader(); if ($n === '') return null;
    if (mb_strlen($n) > 60 || strcasecmp($n, OWN_NAME) === 0) return ['error' => 'No such person to look through.'];
    $hit = null;
    foreach ((array) (ownJson(ownPeakDir() . '/accounts.json')['codes'] ?? []) as $a) if (is_array($a) && strcasecmp(trim((string) ($a['name'] ?? '')), $n) === 0) {
        if ($hit !== null) return ['error' => 'Two accounts have that name.'];
        $hit = $a;
    }
    if ($hit === null || trim((string) ($hit['role'] ?? '')) === '') return ['error' => 'No such person to look through.'];
    $p = ['name' => trim((string) $hit['name']), 'role' => (string) $hit['role'], 'apps' => array_values(array_map('strval', is_array($hit['apps'] ?? null) ? $hit['apps'] : []))];
    return ['name' => $p['name'], 'role' => $p['role'], 'level' => ownPeakLevel($p, $deskApp)];
}
