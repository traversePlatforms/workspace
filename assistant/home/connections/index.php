<?php
declare(strict_types=1);
/* Connections (12 Dec 2026, Matthew: "include that connectivity pdf we made, so i know what all traverse is connected to. Make it a separate
   page and bubble."). The list of every account, key and service Claude can reach from the cloud computer (assistant/connections/
   connections.html and its PDF; names only, never a code), shown in the Traverse home's look, with the PDF to open or save.
   The two files sit beside public_html in home-private/ (0700; files 0600; assistant/home/deploy.sh sends them), never in the web root.
   Matthew only: his one sign-in (owner-signin/owner.php, his Peak app or J.A.R.V.I.S. sign-in in this browser); nobody else sees a word. */
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; form-action 'none'");
$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$SITE = ($TEST ? (string) getenv('HOME_SITE') : '') ?: dirname(__DIR__, 3);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
$signed = function_exists('ownAnchor') && ownAnchor('home-bb5624') !== null;
$PRIV = $SITE . '/home-private';
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');

if ($signed && isset($_GET['pdf'])) {
    $f = $PRIV . '/connections.pdf';
    if (!is_file($f)) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); exit('The PDF is not on the server yet.'); }
    header('Content-Type: application/pdf'); header('Content-Length: ' . filesize($f));
    header('Content-Disposition: ' . (isset($_GET['save']) ? 'attachment' : 'inline') . '; filename="Traverse-connections.pdf"');
    readfile($f); exit;
}
header('Content-Type: text/html; charset=utf-8');
$body = ''; $upd = '';
if ($signed) {
    $src = (string) @file_get_contents($PRIV . '/connections.html');
    if ($src !== '') {
        if (preg_match('#<div class="tv-meta"><b>Updated</b>([^<]*)</div>#', $src, $m)) $upd = trim($m[1]);
        /* the list itself: the "how to read" note and the sections with their tables, without the PDF's own header and footer */
        $a = strpos($src, '<div class="tv-bar"></div>'); $b = strpos($src, '<div class="tv-foot">');
        if ($a !== false && $b !== false && $b > $a) $body = substr($src, $a + strlen('<div class="tv-bar"></div>'), $b - $a - strlen('<div class="tv-bar"></div>'));
    }
}
$LOOK = '<script>(function(){function a(){try{var t=localStorage.getItem("sixfold.theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);else document.documentElement.removeAttribute("data-theme")}catch(e){}}a();window.__lookApply=a;window.addEventListener("storage",function(e){if(!e.key||e.key==="sixfold.theme")a()})})();</script>';
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<?= $LOOK ?>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>Connections · Traverse</title>
<meta name="theme-color" content="#13294b">
<link rel="stylesheet" href="../home.css">
<link rel="icon" href="../traverse-mark-color.svg">
<style>
.cx{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:6px 20px 18px}
.cx h2{margin:22px 0 8px;color:var(--ink);font:700 18px/1.2 var(--disp);letter-spacing:0;text-transform:none}
.cx table{width:100%;border-collapse:collapse;font-size:15px}
.cx td{padding:9px 0;border-top:1px solid var(--line);vertical-align:top}
.cx td:first-child{font-weight:700;width:34%;padding-right:14px}
.cx td + td{color:var(--soft)}
.cx .tv-callout{margin:16px 0 4px;padding:12px 14px;border-radius:12px;background:var(--bg);border-left:4px solid var(--acc);font-size:15px;color:var(--soft)}
.cx .tv-label{font:700 12px var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--ink);margin-bottom:4px}
.acts{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 18px}
.acts a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;background:var(--card);border:1px solid var(--line);color:var(--ink);font-weight:700;text-decoration:none}
.acts a:hover{border-color:var(--acc);background:var(--tileH)}
.acts svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.note{color:var(--soft);font-size:14px;margin:14px 2px 0}
.msg{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px 20px}
@media (max-width:520px){.cx td{display:block;width:auto!important;padding:2px 0}.cx td:first-child{padding-top:10px}.cx td + td{border-top:0;padding-bottom:10px}}
</style>
</head>
<body>
<header class="top"><div class="wrap">
  <div class="bar">
    <a class="tv-home" href="../" data-co="traverse" aria-label="Back to the home screen" title="Back to the Traverse home"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>
    <span class="sp"></span>
  </div>
  <p class="date"><?= $upd !== '' ? 'Updated ' . $h($upd) : 'Your own reference' ?></p>
  <h1>Connections</h1>
  <p class="sub">Everything Claude can reach from the cloud computer. Names only: no codes or passwords.</p>
</div></header>
<main class="wrap">
<?php if (!$signed): ?>
  <p class="msg">This page is yours only. Sign in to J.A.R.V.I.S. or the Peak app in this browser, then reload. <a href="/a-e018bb82/jarvis/">Open J.A.R.V.I.S. ›</a></p>
<?php elseif ($body === ''): ?>
  <p class="msg">The list is not on the server yet.</p>
<?php else: ?>
  <div class="acts">
    <a href="?pdf=1" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/></svg>Open the PDF</a>
    <a href="?pdf=1&amp;save=1"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>Save the PDF</a>
  </div>
  <div class="cx"><?= $body ?></div>
  <p class="note">Kept in assistant/connections/ and updated when a connection is added, removed or changes.</p>
<?php endif; ?>
</main>
<footer class="foot"><img class="mk-l" src="../traverse-mark-color.svg" alt=""><img class="mk-d" src="../traverse-mark-reverse.svg" alt=""><b>Traverse</b></footer>
</body>
</html>
