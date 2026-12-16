<?php
declare(strict_types=1);
/* Peak website mock: private viewer (2026-11-23). Same pattern as /stats-54b859/: a small PHP gate in public_html, everything else
 * outside it. Lives at public_html/peak-site-mock-<hex>/index.php; .htaccess sends every request in the folder here.
 *
 *   ~/www/traverseplatforms.com/peak-site-mock-private/        0700
 *       config.php   0600  ['code_hash' => sha256('pm|' . code)]   written on the server from ~/.ssh/peak-mock-code.txt, never in git
 *       site/              the mock's files (html, css, js, img, fonts), uploaded from matthew/clients/peak-pickleball/website-mock/
 *       data/        0700  sessions.json, attempts.json
 *
 * Signed in: serves site/<path> with no-store and noindex headers. Not signed in: the sign-in form only. 10 wrong codes per IP per 15 min.
 *
 * Review mode (15 Dec 2026, Matthew: "make a website editor in a sense that I can give cammie my mock website and she can make edits on the
 * pages them self ... Keep it hidden for now but build it out"). Who is signed in comes from the session, never the browser:
 *   matthew  the mock code (config code_hash) or his own sign-in (ownAnchor): the owner. Review mode is off unless he turns it on (?review=1,
 *            cookie pm_rv; ?review=0 or "Hide review" turns it off again, leaving a small Review button once he has used it).
 *   cammie   her own review code (config review['cammie'] = sha256('pmr|' . code); the code itself only in the VM's
 *            ~/.ssh/peak-mock-review-codes.txt): a reviewer. Review mode is always on for her.
 * With review mode on, HTML pages get review/review.css + review/review.js added on the way out (the files in site/ are not changed).
 * The marks API (?review-api=1) and the Markdown export (?review-export=md, Matthew only) live in review-api.php beside config.php. */

$P = getenv('PM_PRIVATE') ?: dirname(__DIR__, 2) . '/peak-site-mock-private';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow, noarchive'); header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer'); header('X-Frame-Options: SAMEORIGIN');
$cfg = is_readable("$P/config.php") ? (array) (require "$P/config.php") : [];
$hash = (string) ($cfg['code_hash'] ?? '');
if (strlen($hash) !== 64) { http_response_code(503); exit('Not set up.'); }
$D = "$P/data"; if (!is_dir($D)) @mkdir($D, 0700, true);
$base = '/' . trim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/') . '/';
$ck = 'pm_s';

function pmPut(string $f, string $s): void { $t = $f . '.tmp' . bin2hex(random_bytes(3)); file_put_contents($t, $s); @chmod($t, 0600); rename($t, $f); }
function pmJson(string $f): array { $j = json_decode((string) @file_get_contents($f), true); return is_array($j) ? $j : []; }
/* a session is its expiry (older ones: Matthew) or ['e' => expiry, 'w' => who] (15 Dec) */
function pmSessions(string $D): array { $now = time(); return array_filter(pmJson("$D/sessions.json"), fn($e) => (int) (is_array($e) ? ($e['e'] ?? 0) : $e) > $now); }
function pmAttempts(string $D, string $ip, bool $fail): bool {
    $fp = fopen("$D/att.lock", 'c'); if ($fp) flock($fp, LOCK_EX);
    $j = pmJson("$D/attempts.json"); $b = intdiv(time(), 900); if (($j['b'] ?? null) !== $b) $j = ['b' => $b, 'c' => []];
    $k = substr(hash('sha256', 'pm|' . $ip), 0, 16); $n = (int) ($j['c'][$k] ?? 0);
    if ($fail) { $j['c'][$k] = $n + 1; pmPut("$D/attempts.json", json_encode($j)); }
    if ($fp) { flock($fp, LOCK_UN); fclose($fp); }
    return $n < 10;
}

$PEOPLE = ['matthew' => ['Matthew', 'owner'], 'cammie' => ['Cammie', 'reviewer']];
/** which person a sign-in code belongs to: the mock code is Matthew's; each review code (sha256('pmr|' . code)) its reviewer's */
function pmWhoFor(string $code, string $hash, array $review, array $people): ?string {
    if (hash_equals($hash, hash('sha256', 'pm|' . $code))) return 'matthew';
    $h = hash('sha256', 'pmr|' . $code);
    foreach ($review as $w => $rh) if ($w !== 'matthew' && isset($people[$w]) && strlen((string) $rh) === 64 && hash_equals((string) $rh, $h)) return (string) $w;
    return null;
}

/* 16 Dec 2026 (Matthew: "make the website builder an app on my peak homepage ... Add it to cammies homepage as well but keep it hidden"): the
   Peak home's Website review tile. Matthew's opens ?review=1 with his own sign-in (ownAnchor, below). Cammie's (only while Matthew's switch in
   the Peak app is on) posts a one-use handoff here: POST ?review-handoff=1, field h. Signed by the Peak desk with the key the Emails and Posts
   handoffs use (peak-handoff/handoff.key beside public_html, read only here; label peak-handoff|), and taken only when it says exactly
   v 1, app sitereview, level review, scope peak, a name in PM_HANDOFF_WHO (Cammie, nobody else, never Matthew), unexpired (60 seconds from the
   desk, 2 minutes at most), never used before (data/handoff-used.json keeps the used ones until they would have run out anyway), from this
   site (Origin / Sec-Fetch-Site), and only while her review code is still in config.php (taking her code away closes this door too). It
   becomes the same session her review code makes (who cammie, review mode always on), for 12 hours. Anything else: 403, counted with the
   wrong codes (10 per IP per 15 minutes). */
const PM_HANDOFF_WHO = ['Cammie' => 'cammie'];
const PM_HANDOFF_HOURS = 12;
function pmHandoffKey(): ?string {
    $f = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('PM_HANDOFF_KEY') : '') ?: dirname(__DIR__, 2) . '/peak-handoff/handoff.key';
    $k = @file_get_contents($f); return is_string($k) && strlen(trim($k)) >= 64 ? trim($k) : null;
}
/** the reviewer a good handoff names ('cammie'), or null; a good one is marked used */
function pmHandoffTake(string $tok, string $D, array $review, array $people): ?string {
    $key = pmHandoffKey(); if ($key === null || strlen($tok) > 2000 || !preg_match('/^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/', $tok, $m)) return null;
    $want = rtrim(strtr(base64_encode(hash_hmac('sha256', 'peak-handoff|' . $m[1], $key, true)), '+/', '-_'), '=');
    if (!hash_equals($want, $m[2])) return null;
    $p = json_decode((string) base64_decode(strtr($m[1], '-_', '+/'), true), true); $now = time();
    if (!is_array($p) || ($p['v'] ?? 0) !== 1 || ($p['app'] ?? '') !== 'sitereview' || ($p['level'] ?? '') !== 'review' || ($p['scope'] ?? '') !== 'peak' || array_key_exists('role', $p)) return null;
    $name = (string) ($p['name'] ?? ''); $w = PM_HANDOFF_WHO[$name] ?? null;   /* exact: "Cammie" only */
    if ($w === null || $w === 'matthew' || !isset($people[$w]) || strlen((string) ($review[$w] ?? '')) !== 64) return null;
    $exp = (int) ($p['exp'] ?? 0); $iat = (int) ($p['iat'] ?? 0); $n = (string) ($p['n'] ?? '');
    if ($exp < $now || $exp > $now + 120 || $iat > $now + 5 || $iat < $now - 120 || !preg_match('/^[a-f0-9]{32}$/', $n)) return null;
    $fp = fopen("$D/handoff.lock", 'c'); if (!$fp || !flock($fp, LOCK_EX)) return null;
    try {
        $U = pmJson("$D/handoff-used.json"); foreach ($U as $k => $t) if ((int) $t < $now) unset($U[$k]);
        $h = hash('sha256', $n); if (isset($U[$h])) return null;
        $U[$h] = $exp + 60; pmPut("$D/handoff-used.json", json_encode($U));
    } finally { flock($fp, LOCK_UN); fclose($fp); }
    return $w;
}
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && isset($_GET['review-handoff'])) {
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $org = (string) ($_SERVER['HTTP_ORIGIN'] ?? ''); $sfs = (string) ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '');
    $same = ($org === '' || strtolower((string) parse_url($org, PHP_URL_HOST) . (parse_url($org, PHP_URL_PORT) ? ':' . parse_url($org, PHP_URL_PORT) : '')) === $host) && ($sfs === '' || $sfs === 'same-origin');
    $w = $same && pmAttempts($D, $ip, false) ? pmHandoffTake((string) ($_POST['h'] ?? ''), $D, (array) ($cfg['review'] ?? []), $PEOPLE) : null;
    if ($w === null) {
        pmAttempts($D, $ip, true); http_response_code(403); header('Content-Type: text/html; charset=utf-8');
        exit('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex,nofollow,noarchive"><title>Private preview</title><p style="font:16px Arial,sans-serif;margin:40px">That link didn’t work or was already used. Open Website review again from your Peak home screen.</p>');
    }
    $old = (string) ($_COOKIE[$ck] ?? ''); $t = bin2hex(random_bytes(32)); $s = pmSessions($D);
    if ($old !== '' && preg_match('/^[0-9a-f]{64}$/', $old)) unset($s[hash('sha256', $old)]);   /* whoever was signed in here before: replaced */
    $s[hash('sha256', $t)] = ['e' => time() + 3600 * PM_HANDOFF_HOURS, 'w' => $w, 'h' => 1]; pmPut("$D/sessions.json", json_encode($s));
    setcookie($ck, $t, ['expires' => time() + 3600 * PM_HANDOFF_HOURS, 'path' => $base, 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
    header('Location: ' . $base, true, 303); exit;
}

$tok = (string) ($_COOKIE[$ck] ?? '');
$who = null;
if ($tok !== '' && preg_match('/^[0-9a-f]{64}$/', $tok)) {
    $se = pmSessions($D)[hash('sha256', $tok)] ?? null;
    if ($se !== null) { $w = is_array($se) ? (string) ($se['w'] ?? 'matthew') : 'matthew'; $who = isset($PEOPLE[$w]) ? $w : null; }
}
$signed = $who !== null;
/* 10 Dec 2026 (Matthew: "yes let me straight in when im signed in"): his own Peak app sign-in (the desk's peakdesk cookie, path /) opens the
   preview with no code. Matthew Sharpe's session only, within its year; nobody else's, Claude Check's included. Read only: the desk's file is
   never written here. Later the same day (one sign-in) the check moved to owner-signin/owner.php, which also takes his J.A.R.V.I.S. sign-in. */
$ownF = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('OWNER_SIGNIN') : '') ?: dirname(__DIR__, 2) . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
if (!$signed && function_exists('ownAnchor') && !isset($_POST['out']) && ownAnchor(trim($base, '/')) !== null) { $signed = true; $who = 'matthew'; }
$msg = '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'POST' && isset($_POST['out'])) {
    $s = pmSessions($D); unset($s[hash('sha256', $tok)]); pmPut("$D/sessions.json", json_encode($s));
    setcookie($ck, '', ['expires' => 1, 'path' => $base, 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
    if (function_exists('ownSignedOut')) ownSignedOut(trim($base, '/'));
    header('Location: ' . $base, true, 303); exit;
}
if (!$signed && $method === 'POST') {
    $code = trim((string) ($_POST['code'] ?? ''));
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    if (!pmAttempts($D, $ip, false)) $msg = 'Too many tries. Wait 15 minutes.';
    elseif ($code !== '' && ($w = pmWhoFor($code, $hash, (array) ($cfg['review'] ?? []), $PEOPLE)) !== null) {
        $t = bin2hex(random_bytes(32)); $s = pmSessions($D); $s[hash('sha256', $t)] = ['e' => time() + 86400 * 30, 'w' => $w]; pmPut("$D/sessions.json", json_encode($s));
        setcookie($ck, $t, ['expires' => time() + 86400 * 30, 'path' => $base, 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
        if (function_exists('ownClearOut')) ownClearOut(trim($base, '/'));
        header('Location: ' . $base, true, 303); exit;
    } else { pmAttempts($D, $ip, true); $msg = 'That code did not work.'; }
}

if (!$signed && (isset($_GET['review-api']) || isset($_GET['review-export']))) {
    http_response_code(401); header('Content-Type: application/json'); exit('{"error":"Signed out. Reload the page and sign in again."}');
}
if (!$signed) {
    http_response_code($msg ? 401 : 200);
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'self'");
    $m = $msg ? '<p class="err" role="alert">' . htmlspecialchars($msg, ENT_QUOTES) . '</p>' : '';
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex,nofollow,noarchive"><title>Private preview</title><style>'
        . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F3F5F7;font:16px/1.5 Arial,Helvetica,sans-serif;color:#231F20}'
        . 'main{background:#fff;border:1px solid #dfe5ea;border-radius:14px;padding:32px;width:min(360px,90vw);box-shadow:0 8px 24px rgba(31,61,103,.08)}'
        . 'h1{font-size:1.3rem;color:#1F3D67;margin:0 0 6px}p{margin:0 0 18px;color:#5D6670}label{display:block;font-weight:600}'
        . 'input{display:block;width:100%;box-sizing:border-box;margin:6px 0 16px;padding:12px;font:inherit;border:1.5px solid #BAC1C7;border-radius:10px}'
        . 'button{width:100%;min-height:48px;border:0;border-radius:999px;background:#1F3D67;color:#fff;font:700 1rem Arial,sans-serif;cursor:pointer}'
        . '.err{color:#a3001b;font-weight:600}</style></head><body><main><h1>Private preview</h1><p>Enter the sign-in code you were given.</p>' . $m
        . '<form method="post" autocomplete="off"><label>Sign-in code<input name="code" type="password" autofocus required></label><button>Open</button></form></main></body></html>';
    exit;
}

// Review mode (15 Dec 2026): the marks API, Matthew's on/off switch, and which pages get the review layer
// the page's API token is tied to this sign-in: the session cookie, or (his own sign-in) the anchor cookies
$sid = $tok !== '' && preg_match('/^[0-9a-f]{64}$/', $tok) && isset(pmSessions($D)[hash('sha256', $tok)])
    ? hash('sha256', $tok) : hash('sha256', 'own|' . ($_COOKIE['tvpk'] ?? '') . '|' . ($_COOKIE['peakdesk'] ?? '') . '|' . ($_COOKIE['jvown'] ?? ''));
$rvToken = hash_hmac('sha256', 'rv|' . $who . '|' . $sid, $hash);
if (isset($_GET['review-api']) || isset($_GET['review-export'])) { require "$P/review-api.php"; exit; }
$rvC = (string) ($_COOKIE['pm_rv'] ?? '');
if ($who === 'matthew' && $method === 'GET' && isset($_GET['review'])) {
    $rvC = $_GET['review'] === '1' ? '1' : '0';
    setcookie('pm_rv', $rvC, ['expires' => time() + 86400 * 365, 'path' => $base, 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
    $q = $_GET; unset($q['review']);
    header('Location: ' . (string) parse_url($_SERVER['REQUEST_URI'] ?? $base, PHP_URL_PATH) . ($q ? '?' . http_build_query($q) : ''), true, 303); exit;
}
$rvMode = $who === 'cammie' || ($who === 'matthew' && $rvC === '1') ? 'on' : ($who === 'matthew' && $rvC === '0' ? 'pill' : '');

// Signed in: serve the requested file from site/
$uri = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
$rel = substr($uri, strlen($base)); if ($rel === false || $rel === '') $rel = 'index.html';
if (str_ends_with($rel, '/')) $rel .= 'index.html';
$root = realpath("$P/site");
$f = realpath("$root/$rel");
if ($f === false || !str_starts_with($f, $root . '/') || !is_file($f)) { http_response_code(404); header('Content-Type: text/plain'); exit('Not found'); }
$types = ['html' => 'text/html; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'webp' => 'image/webp',
    'png' => 'image/png', 'jpg' => 'image/jpeg', 'svg' => 'image/svg+xml', 'woff2' => 'font/woff2', 'pdf' => 'application/pdf', 'mp4' => 'video/mp4'];
$ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
if (!isset($types[$ext])) { http_response_code(404); exit; }
header('Content-Type: ' . $types[$ext]);
if ($ext !== 'html') header('Cache-Control: private, max-age=3600'); // assets: cached in this browser only
if ($ext === 'html' && $rvMode !== '') {
    $rvV = substr(md5((string) @filemtime("$root/review/review.js") . '|' . (string) @filemtime("$root/review/review.css")), 0, 8);
    $a = fn(string $v) => htmlspecialchars($v, ENT_QUOTES);
    $tag = '<link rel="stylesheet" href="' . $a($base) . 'review/review.css?v=' . $rvV . '">';
    $js = '<script src="' . $a($base) . 'review/review.js?v=' . $rvV . '" defer data-mode="' . $rvMode . '" data-base="' . $a($base)
        . '" data-who="' . $a($who) . '" data-name="' . $a($PEOPLE[$who][0]) . '" data-role="' . $a($PEOPLE[$who][1]) . '" data-token="' . $rvToken . '"></script>';
    $h = (string) file_get_contents($f);
    $h = stripos($h, '</head>') !== false ? substr_replace($h, $tag . "\n</head>", stripos($h, '</head>'), 7) : $tag . $h;
    $h = strripos($h, '</body>') !== false ? substr_replace($h, $js . "\n</body>", strripos($h, '</body>'), 7) : $h . $js;
    header('Content-Length: ' . strlen($h)); echo $h; exit;
}
$size = filesize($f); header('Accept-Ranges: bytes');
// Byte ranges (23 Nov, for the hero video): Safari on iPhone won't play a video without them.
if (preg_match('/^bytes=(\d*)-(\d*)$/', (string) ($_SERVER['HTTP_RANGE'] ?? ''), $r)) {
    $a = $r[1] === '' ? max(0, $size - (int) $r[2]) : (int) $r[1];
    $z = ($r[1] !== '' && $r[2] !== '') ? min((int) $r[2], $size - 1) : $size - 1;
    if ($a > $z || $a >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
    http_response_code(206); header("Content-Range: bytes $a-$z/$size"); header('Content-Length: ' . ($z - $a + 1));
    $h = fopen($f, 'rb'); fseek($h, $a); $left = $z - $a + 1;
    while ($left > 0 && !feof($h)) { $c = fread($h, min(65536, $left)); echo $c; $left -= strlen($c); }
    fclose($h); exit;
}
header('Content-Length: ' . $size);
readfile($f);
