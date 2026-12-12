<?php
declare(strict_types=1);
/* Passkey sign-in for Matthew (12 Dec 2026, Matthew: "I want to minimize sign in efforts across the board. So being able to sign into the
 * homepage should make it so no codes are needed" ... "yes build the passkey").
 *
 * Lives beside owner.php at ~/www/traverseplatforms.com/owner-signin/passkey.php (outside the web root; shared/owner-signin/deploy.sh puts it
 * there). owner.php loads it only when a browser carries the passkey cookie, and the home's api/passkey.php loads it for the sign-in itself.
 *
 * What it keeps, in owner-signin/passkey-data/ (folder 0700, files 0600, never in public_html, never in git):
 *   secret.key     64 random hex: signs the cookie. Made on first use. Never leaves the server.
 *   creds.json     his passkeys: the PUBLIC key only (PEM), the algorithm, the sign counter, the device name he gave, when added, last used.
 *   sessions.json  one line per browser signed in with a passkey: when, last seen, which passkey, the browser's name. "Sign out everywhere"
 *                  empties it, which ends every passkey sign-in at once (each cookie names its line; no line, no sign-in).
 *   chal.json      the one-time challenges handed out (5 minutes, used once).
 *   rate.json      tries per address (and in all), for the rate limit.
 *   passkey.log    one JSON line per sign-in, refusal, new passkey, removal and sign-out (address, browser, result). No keys, no tokens.
 *
 * The cookie: tvpk, path /, HttpOnly, Secure, SameSite=Lax, 30 days from last use (renewed at most once a day). Its value is
 * base64url({s: session id, i: issued, e: expires}) . "." . HMAC-SHA256 with secret.key. Valid only while its sessions.json line exists.
 *
 * WebAuthn checks (both ceremonies): the challenge is one we issued and have not seen used; the type; the origin is the site's own
 * (https://traverseplatforms.com); the rpId hash; user present AND user verified (Face ID, fingerprint, PIN); for a sign-in, the signature over
 * authenticatorData + sha256(clientDataJSON) with the stored public key, and the sign counter (must go up, unless the device always sends 0,
 * as iPhone passkeys do). Algorithms: ES256 (-7), RS256 (-257), EdDSA (-8). Attestation: none (we trust the device he registers while signed
 * in, not a maker's certificate).
 *
 * Tests only (php on the command line or php's own test server): PASSKEY_DATA moves the data folder, PASSKEY_RP and PASSKEY_ORIGIN the site. */

const PK_RP = 'traverseplatforms.com';
const PK_ORIGIN = 'https://traverseplatforms.com';
const PK_COOKIE = 'tvpk';
const PK_DAYS = 30;            /* from last use */
const PK_CHAL_SECS = 300;
const PK_MAX_CREDS = 20;
const PK_RATE_IP = 20;         /* sign-in tries per address per 15 minutes */
const PK_RATE_ALL = 120;       /* and from everywhere per hour */
const PK_USER_ID = 'tv-owner-matthew-sharpe';   /* the one user: a fixed handle (not secret) */

function pkTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function pkRp(): string { return (pkTest() ? (string) getenv('PASSKEY_RP') : '') ?: PK_RP; }
function pkOrigin(): string { return (pkTest() ? (string) getenv('PASSKEY_ORIGIN') : '') ?: PK_ORIGIN; }
function pkDir(): string {
    $d = (pkTest() ? (string) getenv('PASSKEY_DATA') : '') ?: __DIR__ . '/passkey-data';
    if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); }
    return $d;
}
function pkB64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function pkUnb64(string $s): ?string {
    if (!preg_match('/^[A-Za-z0-9_-]*={0,2}$/', $s)) return null;
    $r = base64_decode(strtr(rtrim($s, '='), '-_', '+/') . str_repeat('=', (4 - strlen(rtrim($s, '=')) % 4) % 4), true);
    return $r === false ? null : $r;
}
function pkHttps(): bool { return (($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'); }
function pkIp(): string { return substr((string) ($_SERVER['REMOTE_ADDR'] ?? '?'), 0, 64); }
function pkUa(): string { return mb_substr((string) preg_replace('/[\x00-\x1f]/', '', (string) ($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 200); }

/* ---- files: read, and change under a lock ---- */
function pkRead(string $f): array { $j = json_decode((string) @file_get_contents(pkDir() . '/' . $f), true); return is_array($j) ? $j : []; }
/** run $fn on the file's contents under an exclusive lock and write back what it returns (null: leave the file as it was) */
function pkEdit(string $f, callable $fn) {
    $d = pkDir(); $lk = @fopen("$d/.lock", 'c'); if ($lk) flock($lk, LOCK_EX);
    try {
        $cur = pkRead($f); $out = $fn($cur);
        if (is_array($out)) { $t = "$d/$f.tmp" . bin2hex(random_bytes(3)); file_put_contents($t, json_encode($out, JSON_UNESCAPED_SLASHES)); @chmod($t, 0600); rename($t, "$d/$f"); }
        return $out;
    } finally { if ($lk) { flock($lk, LOCK_UN); fclose($lk); } }
}
function pkSecret(): string {
    $f = pkDir() . '/secret.key'; $k = trim((string) @file_get_contents($f));
    if (preg_match('/^[0-9a-f]{64}$/', $k)) return $k;
    $d = pkDir(); $lk = @fopen("$d/.lock", 'c'); if ($lk) flock($lk, LOCK_EX);
    $k = trim((string) @file_get_contents($f));
    if (!preg_match('/^[0-9a-f]{64}$/', $k)) { $k = bin2hex(random_bytes(32)); $t = "$f.tmp"; file_put_contents($t, $k); @chmod($t, 0600); rename($t, $f); }
    if ($lk) { flock($lk, LOCK_UN); fclose($lk); }
    return $k;
}
function pkLog(string $what, array $x = []): void {
    $l = json_encode(['at' => date('c'), 'what' => $what, 'ip' => pkIp(), 'ua' => mb_substr(pkUa(), 0, 120)] + $x, JSON_UNESCAPED_SLASHES);
    @file_put_contents(pkDir() . '/passkey.log', $l . "\n", FILE_APPEND | LOCK_EX); @chmod(pkDir() . '/passkey.log', 0600);
}

/* ---- the cookie ---- */
function pkCookieSet(string $v, int $exp): void {
    if (headers_sent()) return;
    setcookie(PK_COOKIE, $v, ['expires' => $exp, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => pkHttps()]);
    $_COOKIE[PK_COOKIE] = $v;
}
function pkCookieDrop(): void {
    if (!headers_sent()) setcookie(PK_COOKIE, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => pkHttps()]);
    unset($_COOKIE[PK_COOKIE]);
}
function pkToken(string $sid, int $now): string {
    $body = pkB64(json_encode(['s' => $sid, 'i' => $now, 'e' => $now + PK_DAYS * 86400]));
    return $body . '.' . pkB64(hash_hmac('sha256', 'tvpk|' . $body, pkSecret(), true));
}
/** this browser's passkey sign-in: its session id, or null. Renews the cookie (and the line's last-seen) at most once a day */
function pkSession(bool $slide = true): ?string {
    static $memo = null; if ($memo !== null) return $memo ?: null;
    $memo = '';
    $t = (string) ($_COOKIE[PK_COOKIE] ?? '');
    if ($t === '' || strlen($t) > 400 || !preg_match('/^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/', $t, $m)) return null;
    if (!is_file(pkDir() . '/secret.key')) return null;
    if (!hash_equals(pkB64(hash_hmac('sha256', 'tvpk|' . $m[1], pkSecret(), true)), $m[2])) return null;
    $p = json_decode((string) pkUnb64($m[1]), true); $now = time();
    if (!is_array($p) || !is_string($p['s'] ?? null) || !preg_match('/^[0-9a-f]{32}$/', $p['s']) || (int) ($p['e'] ?? 0) < $now || (int) ($p['i'] ?? 0) > $now + 60) return null;
    $sid = $p['s']; $line = pkRead('sessions.json')[$sid] ?? null;
    if (!is_array($line) || (int) ($line['seen'] ?? 0) < $now - PK_DAYS * 86400) return null;
    if (!isset(pkRead('creds.json')[(string) ($line['cred'] ?? '')])) return null;   /* its passkey was removed */
    if ($slide && (int) ($p['i'] ?? 0) < $now - 86400 && !headers_sent()) {
        pkEdit('sessions.json', function ($S) use ($sid, $now) { if (!isset($S[$sid])) return null; $S[$sid]['seen'] = $now; return $S; });
        pkCookieSet(pkToken($sid, $now), $now + PK_DAYS * 86400);
    }
    return $memo = $sid;
}

/* ---- rate limit ---- */
/** false when this address (or everyone) has tried too often; $note: count this try */
function pkRateOk(bool $note): bool {
    $ok = true; $ip = substr(hash('sha256', 'pk|' . pkIp()), 0, 16);
    pkEdit('rate.json', function ($R) use ($ip, $note, &$ok) {
        $now = time(); $all = 0;
        foreach ($R as $k => $ts) { $R[$k] = array_values(array_filter((array) $ts, fn($t) => (int) $t > $now - 3600)); if (!$R[$k]) unset($R[$k]); else $all += count($R[$k]); }
        $mine = count(array_filter((array) ($R[$ip] ?? []), fn($t) => (int) $t > $now - 900));
        $ok = $mine < PK_RATE_IP && $all < PK_RATE_ALL;
        if ($note && $ok) $R[$ip][] = $now;
        return $R;
    });
    return $ok;
}

/* ---- challenges ---- */
function pkChallenge(string $kind): string {
    $c = random_bytes(32); $h = hash('sha256', $c); $now = time();
    pkEdit('chal.json', function ($C) use ($h, $kind, $now) {
        foreach ($C as $k => $e) if ((int) ($e['exp'] ?? 0) < $now) unset($C[$k]);
        if (count($C) > 200) $C = array_slice($C, -200, null, true);
        $C[$h] = ['kind' => $kind, 'exp' => $now + PK_CHAL_SECS]; return $C;
    });
    return pkB64($c);
}
/** the challenge in a response is one we issued for this kind, still live: used up now (true), or not ours (false) */
function pkTakeChallenge(string $b64, string $kind): bool {
    $c = pkUnb64($b64); if ($c === null || strlen($c) !== 32) return false;
    $h = hash('sha256', $c); $ok = false;
    pkEdit('chal.json', function ($C) use ($h, $kind, &$ok) {
        $e = $C[$h] ?? null; if (!is_array($e)) return null;
        unset($C[$h]); $ok = ($e['kind'] ?? '') === $kind && (int) ($e['exp'] ?? 0) >= time(); return $C;
    });
    return $ok;
}

/* ---- CBOR (just what WebAuthn sends: ints, byte and text strings, arrays, maps, true/false/null) ---- */
function pkCbor(string $s, int &$o, int $depth = 0) {
    if ($depth > 16 || $o >= strlen($s)) throw new RuntimeException('cbor');
    $b = ord($s[$o++]); $mt = $b >> 5; $ai = $b & 31;
    if ($ai < 24) $n = $ai;
    elseif ($ai === 24) { $n = ord($s[$o] ?? "\0"); $o += 1; }
    elseif ($ai === 25) { $n = unpack('n', substr($s, $o, 2))[1]; $o += 2; }
    elseif ($ai === 26) { $n = unpack('N', substr($s, $o, 4))[1]; $o += 4; }
    elseif ($ai === 27) { $n = unpack('J', substr($s, $o, 8))[1]; $o += 8; }
    else throw new RuntimeException('cbor length');
    if ($o > strlen($s)) throw new RuntimeException('cbor short');
    switch ($mt) {
        case 0: return $n;
        case 1: return -1 - $n;
        case 2: case 3: if ($n > strlen($s) - $o) throw new RuntimeException('cbor short'); $v = substr($s, $o, $n); $o += $n; return $v;
        case 4: if ($n > 1000) throw new RuntimeException('cbor big'); $a = []; for ($i = 0; $i < $n; $i++) $a[] = pkCbor($s, $o, $depth + 1); return $a;
        case 5: if ($n > 1000) throw new RuntimeException('cbor big'); $m = []; for ($i = 0; $i < $n; $i++) { $k = pkCbor($s, $o, $depth + 1); $m[is_int($k) ? $k : (string) $k] = pkCbor($s, $o, $depth + 1); } return $m;
        case 7: if ($ai === 20) return false; if ($ai === 21) return true; if ($ai === 22) return null; throw new RuntimeException('cbor simple');
    }
    throw new RuntimeException('cbor type');
}

/* ---- COSE public key -> PEM ---- */
function pkDerLen(int $n): string { if ($n < 128) return chr($n); $b = ltrim(pack('N', $n), "\0"); return chr(0x80 | strlen($b)) . $b; }
function pkDer(int $tag, string $v): string { return chr($tag) . pkDerLen(strlen($v)) . $v; }
function pkDerInt(string $v): string { $v = ltrim($v, "\0"); if ($v === '' || (ord($v[0]) & 0x80)) $v = "\0" . $v; return pkDer(0x02, $v); }
function pkPem(string $der): string { return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n"; }
/** [alg, pem] from a COSE key map, or null when we do not take that kind of key */
function pkCoseToPem(array $k): ?array {
    $kty = $k[1] ?? null; $alg = $k[3] ?? null;
    if ($kty === 2 && $alg === -7 && ($k[-1] ?? null) === 1 && is_string($k[-2] ?? null) && is_string($k[-3] ?? null) && strlen($k[-2]) === 32 && strlen($k[-3]) === 32) {
        $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . "\x04" . $k[-2] . $k[-3];
        return [-7, pkPem($der)];
    }
    if ($kty === 3 && $alg === -257 && is_string($k[-1] ?? null) && is_string($k[-2] ?? null) && strlen($k[-1]) >= 256) {
        $rsa = pkDer(0x30, pkDerInt($k[-1]) . pkDerInt($k[-2]));
        $der = pkDer(0x30, pkDer(0x30, hex2bin('06092a864886f70d0101010500')) . pkDer(0x03, "\0" . $rsa));
        return [-257, pkPem($der)];
    }
    if ($kty === 1 && $alg === -8 && ($k[-1] ?? null) === 6 && is_string($k[-2] ?? null) && strlen($k[-2]) === 32) {
        return [-8, 'ed25519:' . bin2hex($k[-2])];
    }
    return null;
}
function pkVerifySig(int $alg, string $key, string $data, string $sig): bool {
    if ($alg === -8) { if (!function_exists('sodium_crypto_sign_verify_detached') || !str_starts_with($key, 'ed25519:') || strlen($sig) !== 64) return false;
        return sodium_crypto_sign_verify_detached($sig, $data, (string) hex2bin(substr($key, 8))); }
    $pub = @openssl_pkey_get_public($key); if ($pub === false) return false;
    return openssl_verify($data, $sig, $pub, OPENSSL_ALGO_SHA256) === 1;
}

/* ---- the shared checks on clientDataJSON and authenticatorData ---- */
/** null when good, else why not */
function pkCheckClient(string $cdj, string $type): ?string {
    $c = json_decode($cdj, true);
    if (!is_array($c)) return 'client data';
    if (($c['type'] ?? '') !== $type) return 'type';
    if (!hash_equals(pkOrigin(), (string) ($c['origin'] ?? ''))) return 'origin';
    if (!empty($c['crossOrigin'])) return 'cross-origin';
    if (!pkTakeChallenge((string) ($c['challenge'] ?? ''), $type === 'webauthn.create' ? 'reg' : 'auth')) return 'challenge';
    return null;
}
/** [flags, counter] when the rpId hash matches and the person was present and verified; else why not (string) */
function pkCheckAuth(string $ad) {
    if (strlen($ad) < 37) return 'authenticator data';
    if (!hash_equals(hash('sha256', pkRp(), true), substr($ad, 0, 32))) return 'rp id';
    $f = ord($ad[32]);
    if (!($f & 0x01)) return 'not present';
    if (!($f & 0x04)) return 'not verified';
    return [$f, unpack('N', substr($ad, 33, 4))[1]];
}

/* ---- the two ceremonies ---- */
function pkRegOptions(): array {
    $ex = []; foreach (pkRead('creds.json') as $id => $c) $ex[] = ['type' => 'public-key', 'id' => $id];
    return ['challenge' => pkChallenge('reg'), 'rp' => ['id' => pkRp(), 'name' => 'Traverse'],
        'user' => ['id' => pkB64(PK_USER_ID), 'name' => 'Matthew Sharpe', 'displayName' => 'Matthew Sharpe'],
        'pubKeyCredParams' => [['type' => 'public-key', 'alg' => -7], ['type' => 'public-key', 'alg' => -8], ['type' => 'public-key', 'alg' => -257]],
        'authenticatorSelection' => ['residentKey' => 'preferred', 'requireResidentKey' => false, 'userVerification' => 'required'],
        'excludeCredentials' => $ex, 'attestation' => 'none', 'timeout' => PK_CHAL_SECS * 1000];
}
/** a new passkey: [ok, error or the passkey's id] */
function pkRegFinish(array $b): array {
    $cdj = pkUnb64((string) ($b['clientDataJSON'] ?? '')); $att = pkUnb64((string) ($b['attestationObject'] ?? '')); $id = (string) ($b['id'] ?? '');
    $name = trim(mb_substr((string) preg_replace('/[\x00-\x1f<>]/', '', (string) ($b['name'] ?? '')), 0, 40)) ?: 'This device';
    if ($cdj === null || $att === null || pkUnb64($id) === null || $id === '' || strlen($id) > 400) return [false, 'Bad request.'];
    if (($why = pkCheckClient($cdj, 'webauthn.create')) !== null) { pkLog('register refused', ['why' => $why]); return [false, 'That did not work (' . $why . '). Try again.']; }
    try { $o = 0; $A = pkCbor($att, $o); } catch (Throwable $e) { return [false, 'Bad request.']; }
    $ad = is_array($A) ? (string) ($A['authData'] ?? '') : '';
    $chk = pkCheckAuth($ad); if (is_string($chk)) { pkLog('register refused', ['why' => $chk]); return [false, 'That did not work (' . $chk . ').']; }
    [$flags, $count] = $chk;
    if (!($flags & 0x40) || strlen($ad) < 55) return [false, 'The device sent no key.'];
    $len = unpack('n', substr($ad, 53, 2))[1]; $cid = substr($ad, 55, $len);
    if (strlen($cid) !== $len || !hash_equals(pkB64($cid), rtrim($id, '='))) return [false, 'The key does not match.'];
    try { $o = 55 + $len; $K = pkCbor($ad, $o); } catch (Throwable $e) { return [false, 'Bad key.']; }
    $pk = is_array($K) ? pkCoseToPem($K) : null; if ($pk === null) return [false, 'This device uses a kind of key we do not take.'];
    $cidB = pkB64($cid); $now = time(); $full = false; $dup = false;
    pkEdit('creds.json', function ($C) use ($cidB, $pk, $count, $name, $now, &$full, &$dup) {
        if (isset($C[$cidB])) { $dup = true; return null; }
        if (count($C) >= PK_MAX_CREDS) { $full = true; return null; }
        $C[$cidB] = ['name' => $name, 'alg' => $pk[0], 'key' => $pk[1], 'count' => $count, 'at' => $now, 'last' => 0, 'ua' => mb_substr(pkUa(), 0, 120)];
        return $C;
    });
    if ($dup) return [false, 'That passkey is already set up.'];
    if ($full) return [false, 'There are ' . PK_MAX_CREDS . ' passkeys already. Remove one first.'];
    pkLog('passkey added', ['cred' => substr($cidB, 0, 12), 'name' => $name]);
    return [true, $cidB];
}
function pkAuthOptions(): array {
    $al = []; foreach (pkRead('creds.json') as $id => $c) $al[] = ['type' => 'public-key', 'id' => $id];
    return ['challenge' => pkChallenge('auth'), 'rpId' => pkRp(), 'allowCredentials' => $al, 'userVerification' => 'required', 'timeout' => PK_CHAL_SECS * 1000];
}
/** a sign-in: [ok, error or the passkey's name]. On success the cookie is set */
function pkAuthFinish(array $b): array {
    $id = rtrim((string) ($b['id'] ?? ''), '=');
    $cdj = pkUnb64((string) ($b['clientDataJSON'] ?? '')); $ad = pkUnb64((string) ($b['authenticatorData'] ?? '')); $sig = pkUnb64((string) ($b['signature'] ?? ''));
    if ($cdj === null || $ad === null || $sig === null || $id === '' || strlen($id) > 400) return [false, 'Bad request.'];
    $cred = pkRead('creds.json')[$id] ?? null;
    if (!is_array($cred)) { pkLog('sign-in refused', ['why' => 'unknown passkey']); return [false, 'That passkey is not set up here.']; }
    if (($why = pkCheckClient($cdj, 'webauthn.get')) !== null) { pkLog('sign-in refused', ['why' => $why]); return [false, 'That did not work (' . $why . '). Try again.']; }
    $chk = pkCheckAuth($ad); if (is_string($chk)) { pkLog('sign-in refused', ['why' => $chk]); return [false, 'That did not work (' . $chk . ').']; }
    [, $count] = $chk;
    if (!pkVerifySig((int) $cred['alg'], (string) $cred['key'], $ad . hash('sha256', $cdj, true), $sig)) { pkLog('sign-in refused', ['why' => 'signature', 'cred' => substr($id, 0, 12)]); return [false, 'That did not work (signature).']; }
    $old = (int) ($cred['count'] ?? 0); $bad = false; $now = time();
    pkEdit('creds.json', function ($C) use ($id, $count, $now, &$bad) {
        if (!isset($C[$id])) { $bad = true; return null; }
        $old = (int) ($C[$id]['count'] ?? 0);
        if (($count !== 0 || $old !== 0) && $count <= $old) { $bad = true; return null; }   /* a copied key: the counter went back */
        $C[$id]['count'] = $count; $C[$id]['last'] = $now; return $C;
    });
    if ($bad) { pkLog('sign-in refused', ['why' => 'counter', 'cred' => substr($id, 0, 12), 'old' => $old, 'new' => $count]); return [false, 'That passkey was refused (its counter went backwards). Remove it and set it up again.']; }
    $sid = bin2hex(random_bytes(16));
    pkEdit('sessions.json', function ($S) use ($sid, $id, $now) {
        foreach ($S as $k => $s) if ((int) ($s['seen'] ?? 0) < $now - PK_DAYS * 86400) unset($S[$k]);
        $S[$sid] = ['at' => $now, 'seen' => $now, 'cred' => $id, 'ua' => mb_substr(pkUa(), 0, 120)]; return $S;
    });
    pkCookieSet(pkToken($sid, $now), $now + PK_DAYS * 86400);
    /* a fresh sign-in on his own device: the "signed out here" marks in this browser go, so every app opens again */
    if (!headers_sent()) foreach (array_keys($_COOKIE) as $n) if (is_string($n) && str_starts_with($n, 'own_out_')) {
        setcookie($n, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => pkHttps()]); unset($_COOKIE[$n]);
    }
    pkLog('signed in', ['cred' => substr($id, 0, 12), 'name' => (string) ($cred['name'] ?? '')]);
    return [true, (string) ($cred['name'] ?? '')];
}

/* ---- the list, removing, signing out ---- */
function pkList(): array {
    $S = pkRead('sessions.json'); $n = [];
    foreach ($S as $s) $n[(string) ($s['cred'] ?? '')] = ($n[(string) ($s['cred'] ?? '')] ?? 0) + 1;
    $L = []; foreach (pkRead('creds.json') as $id => $c) $L[] = ['id' => $id, 'name' => (string) ($c['name'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'last' => (int) ($c['last'] ?? 0), 'browsers' => $n[$id] ?? 0];
    usort($L, fn($a, $b) => $a['at'] <=> $b['at']);
    return $L;
}
function pkRemove(string $id): bool {
    $hit = false;
    pkEdit('creds.json', function ($C) use ($id, &$hit) { if (!isset($C[$id])) return null; $hit = true; unset($C[$id]); return $C; });
    if ($hit) { pkEdit('sessions.json', function ($S) use ($id) { foreach ($S as $k => $s) if (($s['cred'] ?? '') === $id) unset($S[$k]); return $S; }); pkLog('passkey removed', ['cred' => substr($id, 0, 12)]); }
    return $hit;
}
/** this browser only */
function pkSignOutHere(): void {
    $sid = pkSession(false);
    if ($sid !== null) pkEdit('sessions.json', function ($S) use ($sid) { unset($S[$sid]); return $S; });
    pkCookieDrop(); pkLog('signed out here');
}
/** every browser: every passkey sign-in ends now. Returns how many were ended */
function pkSignOutAll(): int {
    $n = 0; pkEdit('sessions.json', function ($S) use (&$n) { $n = count($S); return []; });
    pkCookieDrop(); pkLog('signed out everywhere', ['ended' => $n]);
    return $n;
}
