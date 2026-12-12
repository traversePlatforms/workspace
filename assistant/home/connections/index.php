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
        /* 12 Dec 2026 (Matthew: "what type of pulls we do like backups ... dates frequency of pulls"): the scheduled jobs part. The PDF's copy is
           as of its build; connections-jobs.html, sent every 30 minutes by assistant/connections/jobs.mjs --push (connections-jobs.timer on the
           cloud computer), has the live last and next runs and goes in its place when it is there and under a day old. */
        $live = $PRIV . '/connections-jobs.html';
        $ja = strpos($body, '<!-- jobs:start -->'); $jb = strpos($body, '<!-- jobs:end -->');
        if ($ja !== false && $jb !== false && $jb > $ja && is_file($live) && time() - (int) filemtime($live) < 86400) {
            $frag = (string) @file_get_contents($live);
            if (strncmp($frag, '<!-- jobs:start -->', 19) === 0 && str_ends_with(rtrim($frag), '<!-- jobs:end -->'))
                $body = substr($body, 0, $ja) . $frag . substr($body, $jb + strlen('<!-- jobs:end -->'));
        }
        $body = cxGroup($body);
    }
}
/* By company (12 Dec 2026, Matthew: "For the connections portion of my homepage can we group those by company, and if its a system that handles
   multiple companies call it like universal or something along those lines"). Every row of the list carries data-co (connections.html for the
   accounts and services; jobs.mjs for the scheduled jobs, with data-bad on a job that failed, is late or flagged a problem). The page shows one
   foldable group a company: Universal (serves more than one company) first, then Peak, Sixfold, Traverse, Surge, Personal; on the group line
   how many connections and jobs it holds and how many need a look. Inside, the connections (with the kind they are, e.g. Money) and then the
   jobs (with Backups / Pulls / Scans and checks / On the laptop). The "How to read this" note, the jobs' live "as of" note and "Scans we still
   need" stay outside the groups. A row with no data-co goes under Universal. The PDF keeps its own order (by kind). */
function cxGroup(string $b): string {
    $G = ['universal' => ['Universal', 'Serves more than one company: the cloud computer, backups, J.A.R.V.I.S., Posts, email'], 'peak' => ['Peak Pickleball', ''],
        'sixfold' => ['Sixfold', ''], 'traverse' => ['Traverse', ''], 'surge' => ['Surge', ''], 'personal' => ['Personal', 'Yours, not a company’s']];
    $ja = strpos($b, '<!-- jobs:start -->'); $jb = strpos($b, '<!-- jobs:end -->');
    $stat = $ja === false ? $b : substr($b, 0, $ja); $jobs = ($ja !== false && $jb !== false && $jb > $ja) ? substr($b, $ja, $jb - $ja) : '';
    $rows = []; foreach (array_keys($G) as $k) $rows[$k] = ['c' => [], 'j' => [], 'bad' => 0];
    $co = function (string $tr) use ($G): string { return preg_match('/data-co="([a-z]+)"/', $tr, $m) && isset($G[$m[1]]) ? $m[1] : 'universal'; };
    /* the accounts and services: <h2>Kind</h2> <table> rows </table> */
    $intro = ''; if (preg_match('#^(.*?)(?=<h2)#s', $stat, $m)) $intro = $m[1];
    if (!preg_match_all('#<h2[^>]*>(.*?)</h2>\s*<table[^>]*>(.*?)</table>#s', $stat, $S, PREG_SET_ORDER)) return $b;
    foreach ($S as $sec) if (preg_match_all('#<tr\b[^>]*>.*?</tr>#s', $sec[2], $R)) foreach ($R[0] as $tr) {
        $k = $co($tr); $rows[$k]['c'][] = preg_replace('#^(<tr\b[^>]*><td>)(.*?)</td>#s', '$1$2<span class="cx-kind">' . str_replace('$', '\\$', strip_tags($sec[1])) . '</span></td>', $tr, 1);
    }
    /* the jobs: <h3>Kind</h3> ... <table class="jobs"> rows </table>; the note above them and "Scans we still need" kept as they are */
    $jIntro = ''; $gaps = '';
    if ($jobs !== '') {
        if (preg_match('#<div class="tv-callout">.*?</div>(?=\s*<h3)#s', $jobs, $m)) $jIntro = $m[0];
        if (preg_match('#<h2 id="gaps">.*$#s', $jobs, $m)) $gaps = $m[0];
        if (preg_match_all('#<h3>(.*?)</h3>.*?<table class="jobs">(.*?)</table>#s', $jobs, $J, PREG_SET_ORDER)) foreach ($J as $sec) if (preg_match_all('#<tr\b[^>]*>.*?</tr>#s', $sec[2], $R)) foreach ($R[0] as $tr) {
            $k = $co($tr); if (strpos($tr, 'data-bad="1"') !== false || strpos($tr, 'jobs-st jobs-bad') !== false) $rows[$k]['bad']++;
            $rows[$k]['j'][] = preg_replace('#^(<tr\b[^>]*><td>)#s', '$1<span class="cx-kind cx-kind-j">' . str_replace('$', '\\$', strip_tags($sec[1])) . '</span>', $tr, 1);
        }
    }
    $n = fn(int $x, string $one, string $many) => $x . ' ' . ($x === 1 ? $one : $many);
    $o = $intro . '<h2 id="groups">By company</h2>' . $jIntro . '<p class="cg-tools"><button type="button" class="cgall" data-open="1">Open all</button> · <button type="button" class="cgall" data-open="0">Close all</button></p><div class="cgs">';
    foreach ($G as $k => [$name, $sub]) {
        $r = $rows[$k]; if (!$r['c'] && !$r['j']) continue;
        $cnt = []; if ($r['c']) $cnt[] = $n(count($r['c']), 'connection', 'connections'); if ($r['j']) $cnt[] = $n(count($r['j']), 'job', 'jobs');
        $o .= '<details class="cg" data-co="' . $k . '"' . ($r['bad'] ? ' data-bad="' . $r['bad'] . '"' : '') . '><summary><span class="cg-dot"></span><b>' . $name . '</b><span class="cg-n">' . implode(' · ', $cnt) . '</span>'
            . ($r['bad'] ? '<em class="cg-bad">' . $n($r['bad'], 'job needs a look', 'jobs need a look') . '</em>' : '<em class="cg-ok">No problems</em>') . '<i aria-hidden="true">⌄</i></summary>'
            . ($sub !== '' ? '<p class="cg-sub">' . $sub . '</p>' : '')
            . ($r['c'] ? '<h3>Connections</h3><table class="cxc">' . implode("\n", $r['c']) . '</table>' : '')
            . ($r['j'] ? '<h3>Scheduled jobs</h3><table class="jobs">' . implode("\n", $r['j']) . '</table>' : '') . '</details>';
    }
    return $o . '</div>' . $gaps;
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
.cx h3{margin:18px 0 2px;color:var(--ink);font:700 16px/1.2 var(--disp)}
.cx .jobs-sub{margin:0 0 6px;color:var(--soft);font-size:14px}
.cx table.jobs td:first-child{width:26%}
.cx table.jobs td:nth-child(2){width:44%;padding-right:14px}
.cx table.jobs span{display:block}
.cx .jobs-co,.cx .jobs-n{font-weight:400;font-size:13px;color:var(--soft)}
.cx .jobs-how{margin-top:4px;font-size:14px}
.cx .jobs-how b{color:var(--ink)}
.cx .jobs-st{font-weight:700;color:var(--ink)}
.cx .jobs-ok{color:#1d7a43}.cx .jobs-bad{color:#c4321f}
.cx .jobs-t{font-size:14px}
/* 12 Dec 2026: the groups by company (cxGroup) */
.cgs{margin:14px 0 6px;display:flex;flex-direction:column;gap:10px}
.cg{border:1px solid var(--line);border-radius:14px;background:var(--bg);overflow:hidden}
.cg>summary{list-style:none;cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:12px 14px;min-height:52px}
.cg>summary::-webkit-details-marker{display:none}.cg>summary:hover{background:var(--tileH)}
.cg>summary:focus-visible{outline:3px solid var(--acc);outline-offset:-3px}
.cg>summary b{font:700 17px/1.2 var(--disp);color:var(--ink)}
.cg-dot{width:11px;height:11px;border-radius:4px;background:var(--acc);flex:none}
.cg[data-co=universal] .cg-dot{background:#6b7a90}.cg[data-co=peak] .cg-dot{background:#23C5E2}.cg[data-co=sixfold] .cg-dot{background:#E4703A}.cg[data-co=surge] .cg-dot{background:#4abe4a}.cg[data-co=personal] .cg-dot{background:#9b6bd6}
.cg-n{color:var(--soft);font-size:14px}
.cg em{font-style:normal;font-size:13px;font-weight:700;padding:2px 9px;border-radius:999px;margin-left:auto}
.cg-ok{color:#1d7a43;background:#1d7a4314}.cg-bad{color:#c4321f;background:#c4321f17}
.cg>summary i{font-style:normal;color:var(--soft);transition:transform .15s}.cg[open]>summary i{transform:rotate(180deg)}
.cg[open]>summary{border-bottom:1px solid var(--line)}
.cg>:not(summary){margin-left:14px;margin-right:14px}.cg>table{width:calc(100% - 28px);margin-bottom:10px}
.cg-sub{margin:10px 14px 0;color:var(--soft);font-size:14px}
.cx .cg h3{margin:14px 14px 2px;font:700 13px var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--soft)}
.cx .cx-kind{display:block;font-weight:400;font-size:12.5px;color:var(--soft)}.cx .cx-kind-j{margin-bottom:1px}
.cx table.cxc td:first-child{width:30%}
.cgall{all:unset;cursor:pointer;font-size:14px;font-weight:700;color:var(--acc);padding:6px 2px}
.cgall:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
@media (max-width:520px){.cx td{display:block;width:auto!important;padding:2px 0!important}.cx td:first-child{padding-top:10px}.cx td + td{border-top:0;padding-bottom:10px}}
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
  <p class="sub">Everything Claude can reach from the cloud computer, and every job that backs up, pulls or checks on a clock. Names only: no codes or passwords.</p>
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
  <p class="note">Kept in assistant/connections/ and updated when a connection is added, removed or changes. Job times refresh every 30 minutes.</p>
  <script>/* the groups by company: Open all / Close all, and which groups are open is remembered on this device (localStorage "home.cx.open") */
  (function () { var K = 'home.cx.open', D = [].slice.call(document.querySelectorAll('details.cg')), o = {};
    try { o = JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) {}
    D.forEach(function (d) { if (o[d.getAttribute('data-co')]) d.open = true; d.addEventListener('toggle', function () { o[d.getAttribute('data-co')] = d.open ? 1 : 0; try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) {} }); });
    [].forEach.call(document.querySelectorAll('.cgall'), function (b) { b.addEventListener('click', function () { var on = b.getAttribute('data-open') === '1'; D.forEach(function (d) { d.open = on; }); }); });
  })();</script>
<?php endif; ?>
</main>
<footer class="foot"><img class="mk-l" src="../traverse-mark-color.svg" alt=""><img class="mk-d" src="../traverse-mark-reverse.svg" alt=""><b>Traverse</b></footer>
</body>
</html>
