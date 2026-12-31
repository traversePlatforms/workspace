<?php
declare(strict_types=1);
/* Documents (9 Dec 2026, Matthew: "with my homepage for each company we should just have another section that is PDF/Documents. Where I can
 * review all the pdfs and documents we've made for each company. Organized appropriately and what note." Then: "yes add the personal page").
 * Matthew only. Lives at public_html/docs-6c1f4e/index.php; .htaccess sends every request in the folder here. Nothing is in public_html but
 * this gate: the files and the index are beside it, built and uploaded by assistant/docs/docs-index.mjs.
 *
 *   ~/www/traverseplatforms.com/docs-private/        0700
 *       config.php   0600  ['code_hash' => sha256('docs|' . code)]   from ~/.ssh/docs-code.txt (docs-index.mjs --gate), never in git
 *       index.json   0600  every company's documents: folder, title, note, status, date, files
 *       files/       0700  the documents as they are in the repo (Markdown as a rendered page, <path>.md.html), and the pictures and styles
 *                          the pages use
 *       data/        0700  sessions.json, attempts.json, handoff-used.json
 *
 * Two ways in, both Matthew's alone:
 *   - the sign-in code (10 wrong codes per IP per 15 minutes), a 30-day session for this folder only;
 *   - from his Peak home screen: the Documents tile asks the desk for a one-use handoff (desk-qr.php homeDocs: Matthew's own login only, signed
 *     with the Peak handoff key under its own label "docs-handoff|", app docs, 60 seconds, used once) and posts it here; this checks it and
 *     opens the same session. Peak's staff get no tile and no handoff (the desk refuses them, 403), and nothing here takes anyone else's.
 * Signed in: ?c=<company> lists that company's documents by folder; f/<path> serves a listed file (PDF in the browser, Word as a download,
 * Markdown and HTML as pages). Anything not in the index is 404. */

$SITE = getenv('DOCS_SITE') ?: dirname(__DIR__, 2);
$P = getenv('DOCS_PRIVATE') ?: $SITE . '/docs-private';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow, noarchive'); header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin'); header('X-Frame-Options: SAMEORIGIN');
$cfg = is_readable("$P/config.php") ? (array) (require "$P/config.php") : [];
$hash = (string) ($cfg['code_hash'] ?? '');
if (strlen($hash) !== 64) { http_response_code(503); exit('Not set up.'); }
$D = "$P/data"; if (!is_dir($D)) { @mkdir($D, 0700, true); @chmod($D, 0700); }
$base = '/' . trim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/') . '/';
$ck = 'dc_s';
const DOCS_HOMES = ['peak' => '/peak-desk-28d38d/home/', 'traverse' => '/home-bb5624/traverse/', 'sixfold' => '/home-bb5624/sixfold/', 'surge' => '/home-bb5624/surge/', 'personal' => '/home-bb5624/', 'activenutrition' => '/home-bb5624/traverse/'];   /* 31 Dec 2026: Traverse consulting client */

function dcPut(string $f, string $s): void { $t = $f . '.tmp' . bin2hex(random_bytes(3)); file_put_contents($t, $s); @chmod($t, 0600); rename($t, $f); }
function dcJson(string $f): array { $j = json_decode((string) @file_get_contents($f), true); return is_array($j) ? $j : []; }
function dcSessions(string $D): array { $now = time(); return array_filter(dcJson("$D/sessions.json"), fn($e) => (int) $e > $now); }
function dcAttempts(string $D, string $ip, bool $fail): bool {
    $fp = fopen("$D/att.lock", 'c'); if ($fp) flock($fp, LOCK_EX);
    $j = dcJson("$D/attempts.json"); $b = intdiv(time(), 900); if (($j['b'] ?? null) !== $b) $j = ['b' => $b, 'c' => []];
    $k = substr(hash('sha256', 'dc|' . $ip), 0, 16); $n = (int) ($j['c'][$k] ?? 0);
    if ($fail) { $j['c'][$k] = $n + 1; dcPut("$D/attempts.json", json_encode($j)); }
    if ($fp) { flock($fp, LOCK_UN); fclose($fp); }
    return $n < 10;
}
function dcStart(string $D, string $ck, string $base, string $to): void {
    if (function_exists('ownClearOut')) ownClearOut(trim($base, '/'));   /* one sign-in: signed in here, the "signed out here" mark goes */
    $t = bin2hex(random_bytes(32)); $s = dcSessions($D); $s[hash('sha256', $t)] = time() + 86400 * 30; dcPut("$D/sessions.json", json_encode($s));
    setcookie($ck, $t, ['expires' => time() + 86400 * 30, 'path' => $base, 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
    header('Location: ' . $to, true, 303); exit;
}
function dcB64d(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true); }
/** the Peak home's handoff: signed with the Peak handoff key under the label docs-handoff|, for Matthew, app docs, unexpired, never used */
function dcHandoff(string $SITE, string $D, string $h): bool {
    if (!preg_match('/^([A-Za-z0-9_-]{20,600})\.([A-Za-z0-9_-]{43})$/', $h, $m)) return false;
    $key = trim((string) @file_get_contents($SITE . '/peak-handoff/handoff.key')); if (strlen($key) < 64) return false;
    $want = rtrim(strtr(base64_encode(hash_hmac('sha256', 'docs-handoff|' . $m[1], $key, true)), '+/', '-_'), '=');
    if (!hash_equals($want, $m[2])) return false;
    $p = json_decode(dcB64d($m[1]), true); $now = time();
    if (!is_array($p) || ($p['v'] ?? 0) !== 1 || ($p['app'] ?? '') !== 'docs' || strcasecmp((string) ($p['name'] ?? ''), 'Matthew Sharpe') !== 0) return false;
    $iat = (int) ($p['iat'] ?? 0); $exp = (int) ($p['exp'] ?? 0); $n = (string) ($p['n'] ?? '');
    if ($exp < $now || $iat > $now + 5 || $exp - $iat > 60 || !preg_match('/^[a-f0-9]{32}$/', $n)) return false;
    $fp = fopen("$D/handoff.lock", 'c'); if ($fp) flock($fp, LOCK_EX);
    $U = array_filter(dcJson("$D/handoff-used.json"), fn($e) => (int) $e > $now); $ok = !isset($U[$n]);
    if ($ok) { $U[$n] = $exp + 60; dcPut("$D/handoff-used.json", json_encode($U)); }
    if ($fp) { flock($fp, LOCK_UN); fclose($fp); }
    return $ok;
}

$tok = (string) ($_COOKIE[$ck] ?? '');
$signed = $tok !== '' && preg_match('/^[0-9a-f]{64}$/', $tok) && isset(dcSessions($D)[hash('sha256', $tok)]);
/* One sign-in (10 Dec 2026, Matthew: "logged me in to everything that I should be logged into"): his own Peak app or J.A.R.V.I.S. sign-in in
   this browser opens Documents with no code (owner-signin/owner.php beside public_html, read only; Matthew alone, never Claude Check or
   staff), unless he signed out of Documents here. OWNER_SIGNIN points the tests at the repo's copy. */
$ownF = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
if (!$signed && function_exists('ownAnchor') && !isset($_POST['out'])) $signed = ownAnchor(trim($base, '/')) !== null;
$msg = '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
if ($method === 'POST' && isset($_POST['out'])) {
    $s = dcSessions($D); unset($s[hash('sha256', $tok)]); dcPut("$D/sessions.json", json_encode($s));
    setcookie($ck, '', ['expires' => 1, 'path' => $base, 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
    if (function_exists('ownSignedOut')) ownSignedOut(trim($base, '/'));
    header('Location: ' . $base, true, 303); exit;
}
if ($method === 'POST' && isset($_POST['h'])) {   /* from the Peak home's Documents tile */
    if (!dcAttempts($D, $ip, false)) $msg = 'Too many tries. Wait 15 minutes.';
    elseif (dcHandoff($SITE, $D, (string) $_POST['h'])) dcStart($D, $ck, $base, $base . '?c=peak');
    else { dcAttempts($D, $ip, true); $msg = 'That link has expired. Open Documents again from the Peak home screen, or sign in with your code.'; }
}
if (!$signed && $method === 'POST' && isset($_POST['code'])) {
    $code = trim((string) $_POST['code']);
    if (!dcAttempts($D, $ip, false)) $msg = 'Too many tries. Wait 15 minutes.';
    elseif ($code !== '' && hash_equals($hash, hash('sha256', 'docs|' . $code))) {
        $c = (string) ($_POST['c'] ?? ''); dcStart($D, $ck, $base, $base . (isset(DOCS_HOMES[$c]) ? '?c=' . $c : ''));
    } else { dcAttempts($D, $ip, true); $msg = 'That code did not work.'; }
}
$e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES);

if (!$signed) {
    http_response_code($msg ? 401 : 200);
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'self'");
    $c = (string) ($_GET['c'] ?? ''); $c = isset(DOCS_HOMES[$c]) ? $c : '';
    $m = $msg ? '<p class="err" role="alert">' . $e($msg) . '</p>' : '';
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex,nofollow,noarchive"><title>Documents</title><style>'
        . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef1f5;font:16px/1.5 -apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1b2430}'
        . 'main{box-sizing:border-box;background:#fff;border:1px solid #dbe1e8;border-radius:16px;padding:32px;width:min(360px,92vw);box-shadow:0 8px 24px rgba(20,40,70,.08)}'
        . 'h1{font-size:1.3rem;margin:0 0 6px}p{margin:0 0 18px;color:#5b6673}label{display:block;font-weight:600}'
        . 'input{display:block;width:100%;box-sizing:border-box;margin:6px 0 16px;padding:12px;font:inherit;border:1.5px solid #b9c2cc;border-radius:10px}'
        . 'button{width:100%;min-height:48px;border:0;border-radius:999px;background:#17324f;color:#fff;font:700 1rem inherit;cursor:pointer}'
        . '.err{color:#a3001b;font-weight:600}@media (prefers-color-scheme:dark){body{background:#0f1318;color:#e3e7ec}main{background:#181d24;border-color:#2a323c}p{color:#a5afba}input{background:#0f1318;color:#e3e7ec;border-color:#3a4450}button{background:#3d7bd1}}'
        . '</style></head><body><main><h1>Documents</h1><p>Matthew only. Enter your Documents code.</p>' . $m
        . '<form method="post" autocomplete="off"><input type="hidden" name="c" value="' . $e($c) . '"><label>Code<input name="code" type="password" autofocus required></label><button>Open</button></form></main></body></html>';
    exit;
}

$IX = dcJson("$P/index.json");
$items = is_array($IX['items'] ?? null) ? $IX['items'] : [];
$uri = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
$rel = substr($uri, strlen($base)); if ($rel === false) $rel = '';

/* ---- the how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"): made in
   assistant/docs/howto/, kept beside the index as docs-private/how-to-use.pdf (0600), served to Matthew's session only ---- */
if ($rel === 'how-to-use.pdf') {
    $f = "$P/how-to-use.pdf";
    if (!is_file($f)) { http_response_code(404); header('Content-Type: text/plain'); exit('Not found'); }
    header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="documents-how-to.pdf"'); header('Content-Length: ' . filesize($f));
    readfile($f); exit;
}

/* ---- a file ---- */
if (str_starts_with($rel, 'f/')) {
    $p = substr($rel, 2);
    $ok = null; foreach ($items as $it) foreach (($it['files'] ?? []) as $f) if (($f['p'] ?? '') === $p) $ok = $f['t'];
    if ($ok === null && in_array($p, (array) ($IX['assets'] ?? []), true)) $ok = 'asset';
    $root = realpath("$P/files");
    $f = $ok === null || $root === false ? false : realpath("$root/" . ($ok === 'md' ? $p . '.html' : $p));
    if ($f === false || !str_starts_with($f, $root . '/') || !is_file($f)) { http_response_code(404); header('Content-Type: text/plain'); exit('Not found'); }
    $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
    $types = ['html' => 'text/html; charset=utf-8', 'pdf' => 'application/pdf', 'css' => 'text/css; charset=utf-8', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
        'webp' => 'image/webp', 'gif' => 'image/gif', 'svg' => 'image/svg+xml', 'woff2' => 'font/woff2', 'woff' => 'font/woff', 'ttf' => 'font/ttf', 'otf' => 'font/otf',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
    $name = basename($p);
    if ($ext === 'docx') header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $name) . '"');
    elseif ($ext === 'pdf') header('Content-Disposition: inline; filename="' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $name) . '"');
    /* the pages are Matthew's own documents; still, a page can't send anything anywhere or submit a form, and only loads from here */
    if ($ext === 'html' || $ext === 'svg') header("Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; frame-ancestors 'self'; base-uri 'none'");
    header('Content-Length: ' . filesize($f));
    readfile($f); exit;
}

if ($rel !== '' && $rel !== 'index.php') { http_response_code(404); header('Content-Type: text/plain'); exit('Not found'); }

/* ---- the pages ---- */
$nonce = base64_encode(random_bytes(12));
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-$nonce'; img-src 'self' data:; form-action 'self'; frame-ancestors 'self'; base-uri 'none'");
$C = []; foreach ((array) ($IX['companies'] ?? []) as $c) $C[$c['k']] = $c['name'];
$c = (string) ($_GET['c'] ?? ''); if (!isset($C[$c])) $c = '';
$months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
$day = function (string $d) use ($months): string {
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $d, $m)) return (int) $m[3] . ' ' . $months[(int) $m[2]] . ' ' . $m[1];
    if (preg_match('/^(\d{4})-(\d{2})$/', $d, $m)) return $months[(int) $m[2]] . ' ' . $m[1];
    return '';
};
$count = []; foreach ($items as $it) $count[$it['c']] = ($count[$it['c']] ?? 0) + 1;
$built = (string) ($IX['built'] ?? ''); $bt = strtotime($built);
$builtTxt = $bt ? (new DateTime('@' . $bt))->setTimezone(new DateTimeZone('America/Denver'))->format('D j M, g:i a') : '';

echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive">'
    . '<title>' . $e($c ? $C[$c] . ' documents' : 'Documents') . '</title><style>
:root{--bg:#eef1f5;--card:#fff;--ink:#1b2430;--mute:#5b6673;--line:#dbe1e8;--acc:#17324f;--chip:#eef2f7;--link:#1556b8}
@media (prefers-color-scheme:dark){:root{--bg:#0f1318;--card:#181d24;--ink:#e3e7ec;--mute:#a5afba;--line:#2a323c;--acc:#9cc3ff;--chip:#232a33;--link:#8cb8ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}
header{background:#17324f;color:#fff;padding:18px 20px 22px}header .w,main{max-width:1000px;margin:0 auto}
header a{color:#cfe0f5;text-decoration:none;font-weight:600}
header .w{position:relative}header a.howto-top{position:absolute;top:0;right:0;display:inline-flex;align-items:center;gap:6px;min-height:44px;min-width:44px;justify-content:center;padding:0 14px;border:1.5px solid rgba(255,255,255,.45);border-radius:999px;color:#fff}header a.howto-top:hover{background:rgba(255,255,255,.14)}@media (max-width:520px){header a.howto-top{padding:0;width:44px}header a.howto-top span{display:none}}   /* 12 Dec 2026: How to use at the top right */h1{margin:8px 0 4px;font-size:26px}header p{margin:0;color:#c3d2e3;font-size:14px}
nav.co{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}nav.co a{padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.12);color:#fff;font-size:14px}nav.co a[aria-current]{background:#fff;color:#17324f}
main{padding:18px 16px 60px}.bar{display:flex;gap:10px;align-items:center;margin-bottom:14px;flex-wrap:wrap}
.bar input{flex:1;min-width:200px;padding:11px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font:inherit}
.bar select{padding:10px;border-radius:10px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font:inherit}
details{background:var(--card);border:1px solid var(--line);border-radius:14px;margin:0 0 12px;overflow:hidden}
summary{cursor:pointer;padding:14px 16px;font-weight:700;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:10px}summary::-webkit-details-marker{display:none}
summary::before{content:"\25B8";margin-right:8px;color:var(--mute)}details[open] summary::before{content:"\25BE"}summary span.n{color:var(--mute);font-weight:600;font-size:14px;margin-left:auto}
ul{list-style:none;margin:0;padding:0}li{padding:12px 16px;border-top:1px solid var(--line)}
li .t{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:baseline}li .t a{color:var(--link);font-weight:700;text-decoration:none;font-size:16px}li .t a:hover{text-decoration:underline}
.d{color:var(--mute);font-size:13px;white-space:nowrap}.note{margin:4px 0 6px;color:var(--ink);opacity:.86}
.st{font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;border:1px solid}.st-Draft{color:#8a5a00;border-color:#e0b860;background:#fff6df}.st-Sent{color:#0b6b3a;border-color:#7fcca0;background:#e7f7ee}
.st-Signed{color:#5b2a91;border-color:#b79be0;background:#f3ecfc}.st-Current{color:#0a4f8f;border-color:#8bb9e8;background:#e8f2fc}.st-Superseded{color:#6b6f75;border-color:#c4c8cd;background:#f1f2f4}
@media (prefers-color-scheme:dark){.st{background:transparent!important}}
.f{display:flex;flex-wrap:wrap;gap:6px}.f a{font-size:12.5px;padding:3px 9px;border-radius:7px;background:var(--chip);color:var(--ink);text-decoration:none;border:1px solid var(--line)}.f a:hover{border-color:var(--link)}
.p{color:var(--mute);font-size:12px;word-break:break-all}.hub{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.hub a{display:block;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;color:var(--ink);text-decoration:none}.hub a b{display:block;font-size:18px}.hub a span{color:var(--mute)}
.foot{color:var(--mute);font-size:13px;margin-top:18px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.foot button{background:none;border:0;color:var(--link);font:inherit;cursor:pointer;padding:0}.foot a.howto{color:var(--link);font-weight:600;text-decoration:none}
/* 12 Dec 2026: room on the right for the round J.A.R.V.I.S. button, which sat over "Sign out of Documents" below 1100px wide */
.foot{padding-right:72px}
.none{color:var(--mute);padding:20px 4px}
/* 12 Dec 2026 (Matthew: phones and tablets run smooth): on a touch screen the company tabs, the file buttons (PDF, Page, Word) and the
   titles get a thumb-sized tap area (40px); the look stays the same */
@media (pointer:coarse){nav.co a,.f a{min-height:40px;display:inline-flex;align-items:center}.f a{padding:6px 12px}.f{gap:8px}
li .t a{display:inline-block;padding:8px 0}.foot button{min-height:40px}.foot a.howto{min-height:40px;display:inline-flex;align-items:center}.bar select{min-height:44px}}
/* peak-home-btn */
a.pk-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#1F3D67;color:#fff;border:1.5px solid #23C5E2;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}
a.pk-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
a.pk-home[href] span{display:inline;color:inherit;font:inherit}
a.pk-home[href]:hover{background:#2a5286;color:#fff;text-decoration:none}
a.pk-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #23C5E2}
a.pk-home[hidden]{display:none!important}
/* /peak-home-btn */
/* tv-home-btn */
a.tv-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#13294b;color:#fff;border:1.5px solid #d6400c;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}
a.tv-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
a.tv-home[href] span{display:inline;color:inherit;font:inherit}
a.tv-home[href]:hover{background:#1d3a66;color:#fff;text-decoration:none}
a.tv-home[href][data-co=sixfold]{background:#0E1512;border-color:#E4703A}a.tv-home[href][data-co=sixfold]:hover{background:#1F2A25}
a.tv-home[href][data-co=surge]{background:#0a0a0a;border-color:#4abe4a}a.tv-home[href][data-co=surge]:hover{background:#1f1f1f}
a.tv-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #d6400c}
a.tv-home[hidden]{display:none!important}
/* /tv-home-btn */
</style></head><body><header><div class="w">';
$back = $c ? DOCS_HOMES[$c] : '/home-bb5624/';
/* 11 Dec 2026: opened on Peak, the way back is the Peak Home button, the same one at the top left of every page a Peak home tile opens (shared/tools/peak-home-btn.mjs) */
if ($c === 'peak') echo '<a class="pk-home" href="/peak-desk-28d38d/home/" aria-label="Back to the Peak home screen"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>';
/* 12 Dec 2026: anywhere else, the Traverse homes' Home button (shared/tools/home-btn.mjs), in the same spot, back to the home that holds this
   company's Documents tile (Personal and the list of companies: the Traverse home), in that home's colours */
else echo '<a class="tv-home" href="' . $e($back) . '" data-co="' . ($c === 'sixfold' || $c === 'surge' ? $c : 'traverse') . '" aria-label="Back to the home screen"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>';
if (is_file("$P/how-to-use.pdf")) echo '<a class="howto-top" href="' . $e($base . 'how-to-use.pdf') . '" target="_blank" rel="noopener" aria-label="How to use (PDF guide)" title="How to use (PDF guide)"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.5 5.2 8 4.5 4 4.5v13c4 0 6.5.7 8 2 1.5-1.3 4-2 8-2v-13c-4 0-6.5.7-8 2zM12 6.5v13"/></svg><span>How to use</span></a>';   /* 12 Dec 2026: in the header, top right, not only the footer link */
echo '<h1>' . $e($c ? $C[$c] . ' documents' : 'Documents') . '</h1><p>' . ($c ? $e(($count[$c] ?? 0) . ' documents, newest first in each folder') : 'Every PDF and document made for each company') . '</p>';
echo '<nav class="co" aria-label="Companies">'; foreach ($C as $k => $n) echo '<a href="' . $e($base . '?c=' . $k) . '"' . ($k === $c ? ' aria-current="page"' : '') . '>' . $e($n) . ' <small>' . ($count[$k] ?? 0) . '</small></a>'; echo '</nav>';
echo '</div></header><main>';
if (!$c) {
    echo '<div class="hub">'; foreach ($C as $k => $n) echo '<a href="' . $e($base . '?c=' . $k) . '"><b>' . $e($n) . '</b><span>' . ($count[$k] ?? 0) . ' documents</span></a>'; echo '</div>';
} else {
    $mine = array_values(array_filter($items, fn($it) => ($it['c'] ?? '') === $c));
    $by = []; foreach ($mine as $it) $by[$it['folder']][] = $it;
    $order = (array) ($IX['folders'] ?? []); uksort($by, function ($a, $b) use ($order) { $x = array_search($a, $order, true); $y = array_search($b, $order, true); return ($x === false ? 99 : $x) <=> ($y === false ? 99 : $y); });
    echo '<div class="bar"><input id="q" type="search" placeholder="Find a document (title, note, file name)" aria-label="Find a document">'
        . '<select id="s" aria-label="Status"><option value="">Any status</option><option>Draft</option><option>Signed</option><option>Sent</option><option>Current</option><option>Superseded</option></select></div>';
    if (!$mine) echo '<p class="none">No documents yet.</p>';
    $lbl = ['pdf' => 'PDF', 'html' => 'Page', 'md' => 'Text', 'docx' => 'Word ↓'];
    foreach ($by as $folder => $L) {
        /* 12 Dec 2026 (Matthew: "make it so all the documents in the document sections of the homepages are collapsed by default"): every folder
           starts closed; a tap opens it, and a search or status filter still opens the folders that match */
        echo '<details data-folder><summary>' . $e($folder) . '<span class="n">' . count($L) . '</span></summary><ul>';
        foreach ($L as $it) {
            $files = (array) ($it['files'] ?? []); $first = $files[0]['p'] ?? '';
            $href = fn($p) => $base . 'f/' . implode('/', array_map('rawurlencode', explode('/', $p)));
            $st = (string) ($it['status'] ?? '');
            $hay = strtolower(($it['title'] ?? '') . ' ' . ($it['note'] ?? '') . ' ' . ($it['path'] ?? ''));
            echo '<li data-q="' . $e($hay) . '" data-s="' . $e($st) . '"><div class="t"><a href="' . $e($href($first)) . '" target="_blank" rel="noopener">' . $e($it['title'] ?? '') . '</a>'
                . ($st ? '<span class="st st-' . $e($st) . '">' . $e($st) . '</span>' : '')
                . '<span class="d" title="' . $e(($it['changed'] ?? '') ? 'Last changed ' . $day((string) $it['changed']) : '') . '">' . $e($day((string) ($it['date'] ?? ''))) . '</span></div>';
            if (($it['note'] ?? '') !== '') echo '<p class="note">' . $e($it['note']) . '</p>';
            echo '<div class="f">'; foreach ($files as $f) echo '<a href="' . $e($href($f['p'])) . '" target="_blank" rel="noopener" title="' . $e(basename($f['p'])) . '">' . $e($lbl[$f['t']] ?? strtoupper((string) $f['t'])) . ' · ' . ((int) $f['kb'] >= 1024 ? round($f['kb'] / 1024, 1) . ' MB' : (int) $f['kb'] . ' KB') . '</a>'; echo '</div>';
            echo '<div class="p">' . $e($it['path'] ?? '') . '</div></li>';
        }
        echo '</ul></details>';
    }
    echo '<script nonce="' . $nonce . '">(function(){var q=document.getElementById("q"),s=document.getElementById("s");function f(){var t=q.value.trim().toLowerCase().split(/\s+/).filter(Boolean),v=s.value;'
        . 'document.querySelectorAll("details[data-folder]").forEach(function(d){var n=0;d.querySelectorAll("li").forEach(function(li){var h=li.getAttribute("data-q"),ok=t.every(function(w){return h.indexOf(w)>=0})&&(!v||li.getAttribute("data-s")===v);li.hidden=!ok;if(ok)n++;});'
        . 'd.hidden=n===0;d.querySelector(".n").textContent=n;if(t.length||v)d.open=n>0;});}q.addEventListener("input",f);s.addEventListener("change",f);})();</script>';
}
echo '<div class="foot"><span>' . ($builtTxt ? 'Index rebuilt ' . $e($builtTxt) . ' (nightly, 3:40 am)' : '') . '</span>'
    . (is_file("$P/how-to-use.pdf") ? '<a class="howto" href="' . $e($base . 'how-to-use.pdf') . '" target="_blank" rel="noopener">How to use (PDF)</a>' : '')
    . '<form method="post"><button name="out" value="1">Sign out of Documents</button></form></div>';
/* J.A.R.V.I.S. (2026-12-09, Matthew: "Every application should have access to jarvis"): Documents is Matthew's only, so its button opens his own J.A.R.V.I.S. app (its own sign-in) */
echo '<a href="/a-e018bb82/jarvis/" title="J.A.R.V.I.S." aria-label="Open J.A.R.V.I.S." style="position:fixed;right:18px;bottom:18px;z-index:900;width:56px;height:56px;border-radius:50%;background:#1F5FAD;color:#fff;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.3)">'
    . '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/></svg></a>';
echo '</main></body></html>';
