<?php
/* Peak contracts at a glance (11 Dec 2026, Matthew: "Can we just build out a different page kinda like a peak numbers page. That has the
   contracts and where they are at in the process for both tyler and I to look at so neither of us have to load up the peak desk and its just a
   stand alone with info on it.").
   One read-only page at /peak-numbers-7a33b1/ on traverseplatforms.com: every Peak contract and where it stands, with a few totals on top and
   what needs Peak first. It reads the Peak desk's own files live (peak-desk-data/deals/deals.json and contracts.json) and the contracts the
   desk does not track (extra.php beside this file: Zenith & Sky). It never writes anything: no form, no POST (405), no session of its own.
   Who: Matthew (owner-signin/owner.php ownAnchor: his Peak app or J.A.R.V.I.S. sign-in in this browser) and Tyler (ownStaffPeak: his own
   Peak app sign-in, account "Tyler", role apps). Matthew's explicit go for Tyler on THIS page only: the desk's Contracts switch
   (contracts-team.json) and every other switch stay as they are. Anyone else signed in to the Peak app (staff, Claude Check): 403. Nobody
   signed in: 401. Both get a plain "Sign in to the Peak app first" page and no data.
   Never on the page: card or bank details, emails, tokens, signature files, IPs, codes. Test contracts (a company or legal name with the word
   "test" or "sample") and removed proposals are left out, as the desk's Contracts page leaves them out.
   11 Dec, later (Matthew: "Give brandon Contracts at a glance. Give bria contracts at a glance. Give scott contracts at a glance ... I think
   contract and contracts at a glance should be combined. Dont give bria access to the pdfs though only brandon scott me and tyler should be
   able to see them"): this is now THE Contracts page, the one tile on the Peak home (desk-qr.php homeTiles, desk-cosign.php CC_PAGE); the
   desk's own contracts/ page only sends people here.
   - Who: Matthew, Tyler, Brandon Long, Scott Wilson and Bria (PN_WHO, each by their own Peak app sign-in; Matthew also by J.A.R.V.I.S.).
   - To sign, on top: the agreements the sponsor signed that wait on Peak's countersigner, the viewer's own (Matthew: all of them, with
     whose). Open & sign is the desk's own (api/desk.php ccopen: the countersign link for the countersigner's own session only); the button
     shows only for the countersigner, and for everyone but Matthew only while the desk's Contracts switch (contracts-team.json) is On, as
     signing in the app was before. Who countersigns does not change here.
   - View PDF on each signed agreement: Matthew, Tyler, Brandon and Scott only (PN_PDF), a link to the desk's ccpdf, which checks the
     sign-in itself and refuses Bria (403). Bria sees where everything stands, never a PDF link, never a sign button.
   The page still writes nothing; its one script asks the desk for a signing link when the countersigner taps Open & sign.
   11 Dec, late: an agreement of its own (Zenith and Sky Vending) shows its title, its one-time fee and its monthly series, and is not shown as
   waiting while autopay runs it. Its Operational Start Date is set here by Matthew, Tyler or Brandon Long: the page's script sends it to the
   desk (api/desk.php ccstart, desk-ach.php achStartSet), which checks the sign-in itself; this page still writes no file.
   Tests: matthew/peak-pickleball-sponsorship/tests/peak-numbers-test.mjs. Upload: peak-numbers/deploy.sh. */
declare(strict_types=1);
date_default_timezone_set('America/Denver');

const PN_APP = 'peak-numbers-7a33b1';
const PN_DESK = '/peak-desk-28d38d/';
const PN_STEPS = ['Drafted', 'Sent', 'They signed', 'Peak signed', 'Paid'];
const PN_WHO = ['Tyler', 'Brandon Long', 'Scott Wilson', 'Bria'];   /* 11 Dec: besides Matthew, by their own Peak app sign-in */
const PN_PDF = ['Matthew Sharpe', 'Tyler', 'Brandon Long', 'Scott Wilson'];   /* 11 Dec: the signed PDFs; never Bria */
/* the countersigner's email per sign-in, where the sign-in's name is not the signer's full name (desk-cosign.php CC_EMAIL) */
const PN_CS_EMAIL = ['tyler' => 'tylersomogye@peakpickleball.us', 'matthew sharpe' => 'matthewsharpe@peakpickleball.us', 'brandon long' => 'brandonlong@peakpickleball.us'];

header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store, private');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: SAMEORIGIN');   /* 11 Dec: J.A.R.V.I.S. opens it in its own frame on this site; other sites still can't */
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");   /* 11 Dec: connect-src for Open & sign (the desk's ccopen) */

$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: dirname(__DIR__, 2) . '/owner-signin/owner.php';
if (!is_file($ownF)) { http_response_code(503); header('Content-Type: text/plain; charset=utf-8'); echo 'Not available right now.'; exit; }
require_once $ownF;

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
if ($method !== 'GET' && $method !== 'HEAD') { http_response_code(405); header('Allow: GET, HEAD'); header('Content-Type: text/plain; charset=utf-8'); echo 'This page only shows. Nothing can be changed here.'; exit; }

function h($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** who is looking: Matthew, one of PN_WHO, or null with the status to answer (401 nobody signed in, 403 someone else) */
function pnWho(): array {
    if (ownAnchor(PN_APP) !== null) return ['Matthew Sharpe', 200];
    $s = ownStaffPeak();   /* the session's role must match the account's (owner.php), so a forged role gets nothing */
    if ($s !== null && $s['name'] === 'Tyler' && $s['role'] === 'apps') return ['Tyler', 200];
    if ($s !== null && $s['name'] !== 'Tyler' && in_array($s['name'], PN_WHO, true) && $s['role'] !== 'apps') return [$s['name'], 200];
    $t = (string) ($_COOKIE['peakdesk'] ?? '');
    $someone = $s !== null || (preg_match('/^[0-9a-f]{48}$/', $t) && isset(ownJson(ownPeakDir() . '/sessions.json')[hash('sha256', $t)]));
    return [null, $someone ? 403 : 401];
}

[$ME, $code] = pnWho();

/* ---- the shared look: the desk's fonts and logo, its colours, and its light/dark setting on this device ---- */
function pnHead(string $title): void { ?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>(function(){var q=window.matchMedia?matchMedia("(prefers-color-scheme: light)"):null;function a(){var t="";try{t=localStorage.getItem("peakdesk.theme")||""}catch(e){}var m=t==="light"||(t==="auto"&&q&&q.matches)?"light":"dark";document.documentElement.setAttribute("data-theme",m)}a();window.__lookApply=a;if(q&&q.addEventListener)q.addEventListener("change",a)})();</script>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#1F3D67">
<title><?= h($title) ?></title>
<style>/* 16 Dec 2026: the Contracts icon (Peak colours, shared/app-icons) beside the name; white label: "Contracts", no "Peak" */ .top img.appic{height:30px!important;width:30px!important;filter:none!important;border-radius:8px;flex:none;box-shadow:0 0 0 1.5px #ffffff66}@media (min-width:521px){.top img.appic{display:block!important}}</style>
<link rel="icon" href="<?= PN_DESK ?>contracts/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="<?= PN_DESK ?>contracts/apple-touch-icon.png">
<style>
@font-face{font-family:"Golos Text";font-style:normal;font-weight:400 900;font-display:swap;src:url(<?= PN_DESK ?>fonts/golos-text.woff2) format("woff2")}
@font-face{font-family:"Inter";font-style:normal;font-weight:400 700;font-display:swap;src:url(<?= PN_DESK ?>fonts/inter.woff2) format("woff2")}
:root{--navy:#1F3D67;--cyan:#23C5E2;--bg:#0f0f0e;--card:#1a1a18;--ink:#f3f3ef;--soft:#a9a9a3;--line:#2c2c29;--chip:#22221f;--acc:#23C5E2;--warn:#f4a259;--bad:#f48080;--good:#5fd38d;
  --sans:Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;--disp:"Golos Text",Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:dark}
:root[data-theme="light"]{--bg:#f4f5f6;--card:#fff;--ink:#1d2430;--soft:#555b66;--line:#e3e5e8;--chip:#eef1f4;--acc:#1F3D67;--warn:#9a4d00;--bad:#b42318;--good:#1d7a3e;color-scheme:light}
*{box-sizing:border-box}html,body{margin:0}
body{background:var(--bg);color:var(--ink);font:15.5px/1.45 var(--sans);min-height:100vh;-webkit-font-smoothing:antialiased}
a{color:var(--acc)}a:focus-visible,button:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
.top{background:var(--navy);color:#fff;padding:calc(env(safe-area-inset-top) + 12px) 16px 12px;display:flex;align-items:center;gap:12px;border-bottom:3px solid var(--cyan);position:sticky;top:0;z-index:5}
.top img{height:18px;width:auto;filter:invert(1);display:block}
.top .t{font:700 17px var(--disp)}.top .sp{flex:1}
.vabar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 16px;background:var(--cyan);color:var(--navy);font:700 14px/1.3 var(--sans)}.vabar span{flex:1;min-width:0}.vabar a,.vabar button{flex:none;min-height:36px;padding:0 14px;border-radius:999px;border:0;background:var(--navy);color:#fff;font:700 14px var(--sans);text-decoration:none;display:inline-flex;align-items:center;cursor:pointer}   /* 13 Dec: See someone's home */
.pbtn[disabled]{opacity:.55;cursor:not-allowed}
.top a,.top button{color:#fff;text-decoration:none;font:600 14px var(--sans);border:1px solid #ffffff55;border-radius:10px;min-height:40px;padding:0 12px;display:inline-flex;align-items:center;background:transparent;cursor:pointer}
.top a:hover,.top button:hover{background:#ffffff1a}
@media (max-width:520px){.top img{display:none}}
/* peak-home-btn */
a.pk-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#1F3D67;color:#fff;border:1.5px solid #23C5E2;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}
a.pk-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
a.pk-home[href] span{display:inline;color:inherit;font:inherit}
a.pk-home[href]:hover{background:#2a5286;color:#fff;text-decoration:none}
a.pk-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #23C5E2}
a.pk-home[hidden]{display:none!important}
/* /peak-home-btn */
a.hwtop{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;min-height:40px;min-width:40px;padding:0 12px;border:1px solid #ffffff40;border-radius:999px;color:#fff;text-decoration:none;font-weight:650;font-size:14px}a.hwtop:hover{background:#ffffff1a}a.hwtop svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}@media (max-width:640px){a.hwtop{padding:0;width:40px}a.hwtop span{display:none}}   /* 12 Dec 2026: How to use in the header */
main{max-width:980px;margin:0 auto;padding:18px 14px 70px}
h1{font:800 24px/1.2 var(--disp);margin:4px 0 4px}
.soft{color:var(--soft)}.small{font-size:13.5px}
.totals{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:16px 0 6px}
@media (max-width:700px){.totals{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tot{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.tot b{display:block;font:800 24px/1.15 var(--disp);font-variant-numeric:tabular-nums}
.tot span{display:block;font-size:13px;color:var(--soft);margin-top:2px}
.tot.hot{border-color:var(--warn)}.tot.hot b{color:var(--warn)}
h2{font:700 18px/1.3 var(--disp);margin:26px 0 10px;display:flex;align-items:center;gap:8px}
h2 .n{font:700 13px var(--sans);background:var(--chip);border:1px solid var(--line);border-radius:999px;padding:2px 9px;color:var(--soft)}
h2 .n.hot{background:var(--warn);border-color:var(--warn);color:#1b1b1b}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:0 0 12px}
.card.peak{border-left:4px solid var(--warn)}
.card .hd{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px 12px}
.card .co{font:700 17px/1.3 var(--disp);flex:1 1 220px;min-width:0}
.card .co small{display:block;font:400 13.5px var(--sans);color:var(--soft)}
.stage{font:700 12.5px var(--sans);border-radius:999px;padding:4px 10px;border:1px solid var(--line);white-space:nowrap}
.stage.peak{color:#1b1b1b;background:var(--warn);border-color:var(--warn)}
.stage.them{color:var(--acc);border-color:var(--acc)}
.stage.live{color:var(--good);border-color:var(--good)}
.stage.ach{color:var(--warn);border-color:var(--warn)}
.stage.hold{color:#b4bcff;background:#2a2f4a;border-color:#2a2f4a}:root[data-theme="light"] .stage.hold{color:#36407f;background:#e8eafb;border-color:#e8eafb}.card.hold{border-left:4px solid #6b74c9}
.pills{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}
.what{margin:6px 0 0;font-size:14.5px}
.what .val{font-weight:700}
.steps{display:flex;gap:4px;margin:12px 0 4px;list-style:none;padding:0}
.steps li{flex:1;font-size:11.5px;color:var(--soft);text-align:center;min-width:0}
.steps li::before{content:"";display:block;height:6px;border-radius:3px;background:var(--line);margin-bottom:5px}
.steps li.done::before{background:var(--cyan)}
.steps li.done{color:var(--ink)}
.steps li.now::before{background:var(--warn)}
.steps li.now{color:var(--ink);font-weight:600}
.facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 16px;margin:10px 0 0;font-size:13.5px}
@media (max-width:620px){.facts{grid-template-columns:1fr}}
.facts div b{display:block;font-weight:600;color:var(--soft);font-size:12px;text-transform:uppercase;letter-spacing:.03em}
.next{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:var(--chip);font-size:14.5px}
.next b{font-weight:700}
.src{margin:8px 0 0;font-size:12px;color:var(--soft)}
.empty{color:var(--soft);padding:8px 0 4px}
.foot{margin-top:30px;font-size:13px;color:var(--soft)}
.gate{max-width:460px;margin:12vh auto 0;padding:0 18px;text-align:center}
.gate .card{padding:26px 22px}
.gate h1{font-size:22px}
.card.mine{border:1.5px solid var(--cyan)}
/* 12 Dec: each contract folds; folded it shows the company, its stage and the stage line with dates */
details.ct{padding:0}details.ct>summary{list-style:none;cursor:pointer;padding:12px 40px 12px 16px;min-height:48px;border-radius:16px;display:block;position:relative}
details.ct>summary::-webkit-details-marker{display:none}details.ct>summary:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
details.ct[open]>summary{border-bottom:1px solid var(--line);border-radius:16px 16px 0 0}
details.ct>:not(summary){margin-left:16px;margin-right:16px}details.ct>:last-child{margin-bottom:14px}
.chev{position:absolute;right:18px;top:20px;width:10px;height:10px;border-right:2px solid var(--soft);border-bottom:2px solid var(--soft);transform:rotate(45deg);transition:transform .15s}
details.ct[open] .chev{transform:rotate(-135deg);top:25px}
.sline{display:flex;flex-wrap:wrap;gap:6px;list-style:none;margin:8px 0 0;padding:0}
.sline li{font:600 12.5px var(--sans);border-radius:999px;padding:3px 10px;border:1px solid var(--line);white-space:nowrap}
.sline li.done{color:var(--ink);border-color:var(--cyan)}.sline li.done::before{content:"\2713  ";color:var(--cyan)}.sline li time{font-weight:400;color:var(--soft)}
.sline li.todo{color:var(--soft);border-style:dashed;opacity:.8}.sline li.dep{border-color:var(--good)}.sline li.dep::before{color:var(--good)}
.folds{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0 -8px}.sub{margin:-4px 0 10px}
/* 12 Dec: Completed contracts, one folder (closed until tapped): the company and its signed date; a row opens the signed PDF */
details.folder{padding:0;margin-top:18px}details.folder>summary{list-style:none;cursor:pointer;padding:12px 40px 12px 16px;min-height:48px;border-radius:16px;display:flex;align-items:center;gap:8px;position:relative;font:700 17px/1.3 var(--disp)}
details.folder>summary::-webkit-details-marker{display:none}details.folder>summary:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
details.folder>summary .n{font:700 13px var(--sans);background:var(--chip);border:1px solid var(--line);border-radius:999px;padding:2px 9px;color:var(--soft)}
details.folder[open]>summary{border-bottom:1px solid var(--line);border-radius:16px 16px 0 0}details.folder[open] .chev{transform:rotate(-135deg);top:25px}
.done-list{list-style:none;margin:0;padding:6px 8px 8px}.done-list li+li{border-top:1px solid var(--line)}
.done-list a{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;padding:6px 8px;border-radius:10px;color:var(--ink);text-decoration:none;font-weight:600}
.done-list a:hover{background:var(--chip)}.done-list a:focus-visible{outline:2px solid var(--cyan);outline-offset:1px}.done-list time{font:400 13px var(--sans);color:var(--soft);white-space:nowrap}
.acts{margin:10px 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.pbtn{font:600 14.5px var(--sans);min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--chip);color:var(--ink);padding:0 16px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.pbtn:hover:not([disabled]){border-color:var(--cyan)}
.pbtn.go{background:var(--navy);border-color:var(--navy);color:#fff}
:root:not([data-theme="light"]) .pbtn.go{background:#23C5E2;border-color:#23C5E2;color:#0b1d33}
.pbtn[disabled]{opacity:.5;cursor:default}
.msg{font-size:14px}.msg.bad{color:var(--bad)}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 18px;border-radius:12px;background:var(--navy);color:#fff;text-decoration:none;font:600 15px var(--sans);margin-top:14px}
:root:not([data-theme="light"]) .btn{background:#23C5E2;color:#0b1d33}
</style>
</head>
<body>
<?php }

if ($ME === null) {
    http_response_code($code);
    pnHead('Contracts');
    ?><header class="top"><a class="pk-home" href="<?= PN_DESK ?>home/" aria-label="Back to the Peak home screen"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a><img src="<?= PN_DESK ?>peak-logo.png" alt="Peak Pickleball"><img class="appic" src="<?= PN_DESK ?>contracts/icon.svg" alt="" width="26" height="26"><span class="t">Contracts</span></header>
<main class="gate"><div class="card">
<h1>Sign in to the Peak app first</h1>
<p class="soft"><?= $code === 403 ? 'This page is for Matthew, Tyler, Brandon, Scott and Bria. The Peak app in this browser is signed in as someone else.' : 'This page opens for Matthew, Tyler, Brandon, Scott and Bria once the Peak app is signed in on this phone or computer.' ?></p>
<a class="btn" href="<?= PN_DESK ?>home/">Open the Peak app</a>
</div></main>
</body></html>
<?php
    exit;
}

/* ---- See someone's home (13 Dec 2026, Matthew: "build in an options so that I can click on apps in their homepage so i can see what they see
   inside the apps"): the Peak home, while Matthew looks at someone's home, opens this page as ?as=<name>. On Matthew's own sign-in only (the
   address means nothing on anyone else's: they stay themselves); only someone this page is for (PN_WHO). The page is then theirs: their To
   sign, their PDFs or none, their Operational Start Date row, drawn with every button off; its two scripts send X-View-As so the desk refuses
   them too (ccopen, ccstart: 403 while seeing through someone's eyes). A cyan bar says whose it is, with Back to their home and Exit. ---- */
$VIEW = '';
$asQ = trim((string) ($_GET['as'] ?? ''));
if ($asQ !== '' && $ME === 'Matthew Sharpe') {
    foreach (PN_WHO as $n) if (strcasecmp($n, $asQ) === 0) $VIEW = $n;
    if ($VIEW === '') {
        http_response_code(404); pnHead('Contracts');
        ?><main class="gate"><div class="card"><h1>Not on their home</h1><p class="soft"><?= h(mb_substr($asQ, 0, 40)) ?> does not have Contracts on their Peak home.</p><a class="btn" href="<?= PN_DESK ?>home/">Back to the Peak home</a> <a class="btn" href="./">Your own Contracts</a></div></main></body></html><?php
        exit;
    }
    $ME = $VIEW;
}

/* ---- the desk's files, read only ---- */
function pnJ(string $f): array { $j = json_decode((string) @file_get_contents($f), true); return is_array($j) ? $j : []; }
$DD = ownPeakDir() . '/deals';
$deals = (array) (pnJ($DD . '/deals.json')['deals'] ?? []);
$cts = (array) (pnJ($DD . '/contracts.json')['c'] ?? []);
$depPct = (int) (pnJ($DD . '/settings.json')['depositPct'] ?? 50);
$NOW = time();

function pnUsd(int $c): string { return '$' . number_format($c / 100, $c % 100 ? 2 : 0); }
function pnDay(int $t): string { return $t > 0 ? date('M j, Y', $t) : ''; }
function pnDayS(string $d): string { return preg_match('/^\d{4}-\d\d-\d\d$/', $d) ? date('M j, Y', (int) strtotime($d . ' 12:00')) : ''; }
function pnFirst(string $n): string { $n = trim($n); return $n === '' ? '' : explode(' ', $n)[0]; }
function pnTest(string ...$names): bool { foreach ($names as $s) if (preg_match('/\b(test|sample)\b/i', $s)) return true; return false; }
function pnState(array $c, int $now): string { $s = (string) ($c['state'] ?? 'sent'); return $s === 'sent' && (int) ($c['exp'] ?? 0) < $now ? 'expired' : $s; }
function pnSeen(array $c): int { $t = 0; foreach ((array) ($c['views'] ?? []) as $v) if (is_array($v) && empty($v['bot']) && empty($v['ours'])) $t = max($t, (int) ($v['at'] ?? 0)); return $t; }

$rows = [];
foreach ($deals as $D) {
    if (!is_array($D) || !empty($D['off']) || empty($D['versions']) || !is_array($D['versions'])) continue;
    $did = (string) ($D['did'] ?? '');
    /* its agreements: the newest one that is not voided or replaced */
    $c = null; $legal = ''; $hc = null;
    foreach ($cts as $x) {
        if (!is_array($x) || (string) ($x['did'] ?? '') !== $did) continue;
        $legal = $legal ?: (string) ($x['signed']['fields']['legal_name'] ?? '');
        if (empty($x['superseded']) && ($hc === null || (int) ($x['at'] ?? 0) >= (int) ($hc['at'] ?? 0))) $hc = $x;   /* 16 Dec: the newest one, voided or not, for On hold */
        if (in_array((string) ($x['state'] ?? ''), ['void'], true) || !empty($x['superseded'])) continue;
        if ($c === null || (int) $x['at'] > (int) $c['at']) $c = $x;
    }
    $company = (string) ($D['company'] ?? '');
    if (pnTest($company, $legal, (string) ($c['fields']['legal_name'] ?? ''))) continue;
    $vs = array_values($D['versions']); $v = $vs[count($vs) - 1];
    $sv = (int) ($D['signed']['v'] ?? ($c && in_array(pnState($c, $NOW), ['signed', 'countersign'], true) ? (int) ($c['v'] ?? 0) : 0));
    if ($sv) foreach ($vs as $x) if ((int) ($x['v'] ?? 0) === $sv) $v = $x;
    $tot = (array) ($v['totals'] ?? []); $total = (int) ($tot['total'] ?? 0); $first = (int) ($tot['first'] ?? 0);
    $months = (int) ($v['months'] ?? 0); $plan = (string) ($v['plan'] ?? '');
    $sch = array_values((array) ($v['schedule'] ?? [])); $each = isset($sch[1]['amount']) ? (int) $sch[1]['amount'] : (int) ($tot['period'] ?? 0);
    $dep = ($v['depOf'] ?? '') === 'first' ? (!empty($v['deposit']) ? max(1, min($first, (int) ($v['depositAmt'] ?? 0))) : $first) : max(1, (int) round($first * $depPct / 100));

    /* money in: payments recorded on the proposal, and autopay pulls that went through (amounts only) */
    $paid = 0; $paidAt = 0; $lastPay = 0;
    foreach ((array) ($D['pays'] ?? []) as $p) if (is_array($p) && (int) ($p['amount'] ?? 0) > 0) { $paid += (int) $p['amount']; $lastPay = max($lastPay, (int) ($p['at'] ?? 0)); if (!$paidAt) $paidAt = (int) ($p['at'] ?? 0); }
    $achInv = []; foreach ((array) ($D['pays'] ?? []) as $p) if (is_array($p) && ($p['how'] ?? '') === 'ach') $achInv[(string) ($p['inv'] ?? '')] = true;   /* 11 Dec, late: a pull that went through is also on pays (desk-ach.php achSucceeded): counted once */
    foreach ((array) ($D['ach']['pulls'] ?? []) as $p) if (is_array($p) && ($p['state'] ?? '') === 'paid' && !isset($achInv[(string) ($p['inv'] ?? '')])) { $paid += (int) ($p['amount'] ?? 0); $lastPay = max($lastPay, (int) ($p['paidAt'] ?? $p['at'] ?? 0)); }
    $firstIn = $paid >= $first && $first > 0 || !empty($D['pay']['paid']);
    $restInvoiced = !empty($D['pay']['inv']) || !empty($D['restInv']);

    /* where it stands */
    $st = $c ? pnState($c, $NOW) : 'none';
    $sponsorSigned = $st === 'countersign' || $st === 'signed' || !empty($D['signed']);
    $peakSigned = $st === 'signed' || (!empty($D['signed']) && $st !== 'countersign');
    $signer = (string) ($c['signed']['typed'] ?? '') ?: (string) ($c['fields']['signer_name'] ?? '') ?: (string) ($D['signed']['name'] ?? '');
    $title = (string) ($c['signed']['fields']['signer_title'] ?? '') ?: (string) ($c['fields']['signer_title'] ?? '');
    $who = pnFirst($signer) ?: $company;
    $seen = $c ? pnSeen($c) : 0;
    $sAt = (int) ($c['signed']['at'] ?? ($D['signed']['at'] ?? 0));
    $kAt = (int) ($c['counter']['at'] ?? 0);
    $depLine = $paid > 0 ? pnUsd($paid) . ' in' . ($paidAt ? ' (first on ' . pnDay($paidAt) . ')' : '') : 'Nothing in yet';
    $last = max((int) ($D['at'] ?? 0), (int) ($v['at'] ?? 0), (int) ($c['at'] ?? 0), $seen, $sAt, $kAt, $lastPay, (int) ($D['dpay']['paid'] ?? 0), (int) ($D['pay']['paid'] ?? 0));
    $lastWhat = '';
    $acts = [[(int) ($D['at'] ?? 0), 'Proposal made'], [(int) ($v['at'] ?? 0), 'Proposal updated'], [(int) ($c['at'] ?? 0), 'Agreement sent'], [$seen, 'They opened the agreement'], [$sAt, 'They signed'], [$kAt, 'Peak signed'], [$lastPay, 'Payment recorded']];
    foreach ($acts as $a) if ($a[0] === $last && $a[0] > 0) $lastWhat = $a[1];

    $steps = $peakSigned && $firstIn ? 5 : ($peakSigned ? 4 : ($sponsorSigned ? 3 : ($c ? 2 : 1)));
    /* 11 Dec 2026, late: an agreement of its own (Zenith and Sky Vending): its title, its one-time fee, and its monthly series counted from the
       Operational Start Date (desk-ach.php). Once signed both sides it is not "waiting" while autopay runs it. */
    $cu = is_array($D['custom'] ?? null) && trim((string) ($D['custom']['text'] ?? '')) !== '' ? $D['custom'] : null;
    $cuM = $cu && is_array($cu['monthly'] ?? null) && (int) ($cu['monthly']['amount'] ?? 0) > 0 && (int) ($cu['monthly']['n'] ?? 0) > 0 ? $cu['monthly'] : null;
    $mo = null;
    $peak = false; $kind = 'them';
    /* 11 Dec (Matthew: "add that we are also waiting on ach auto pay if they havent connected it yet"): signed both sides, paying over time, bank not connected */
    $auto = is_array($D['ach'] ?? null) && !empty($D['ach']['on']) && empty($D['ach']['stop']);
    $achWait = $peakSigned && $plan !== 'full' && !$auto;
    /* 16 Dec 2026 (Matthew: "Mark toms contract on hold anywhere the contract is", "On hold, link stays dead"): the newest agreement is on hold
       (desk-contracts.php ctHold) and nothing is signed: its own group, not open, not out to sign, not waiting on Peak, not signed value */
    $held = is_array($hc) && !empty($hc['hold']) && !in_array((string) ($hc['state'] ?? ''), ['signed', 'countersign'], true) && empty($D['signed']);
    if ($held) {
        $hw = trim((string) ($hc['hold']['why'] ?? ''));
        $label = 'On hold'; $kind = 'hold'; $waiting = 'Nobody (on hold)'; $achWait = false; $st = 'hold';
        $next = 'On hold since ' . pnDay((int) ($hc['hold']['at'] ?? 0)) . ($hw !== '' ? ': ' . $hw : '') . '. The signing link stays closed; to go ahead, take it off hold on the desk and send the agreement again.';
    } elseif ($cu && $peakSigned) {
        $A = is_array($D['ach'] ?? null) ? $D['ach'] : []; $achOn = !empty($A['on']) && empty($A['stop']); $stopped = !empty($A['stop']);
        $fee = trim((string) ($cu['fee'] ?? 'fee')) . (trim((string) ($cu['feeRef'] ?? '')) !== '' ? ' (' . trim((string) $cu['feeRef']) . ')' : '');
        $st0 = (string) ($D['opStart']['day'] ?? ''); $seriesOk = !empty($A['series']); $parts = []; $waiting = 'Nobody (autopay)'; $achWait = false;
        if (!$firstIn) $parts[] = $achOn ? 'The ' . pnUsd($first) . ' ' . $fee . ' is pulled by ACH at the next daily run.' : ($stopped ? 'Autopay was cancelled: Peak invoices the ' . pnUsd(max(0, $first - $paid)) . ' ' . $fee . ' by hand.' : 'Waiting on ACH autopay: ' . $who . ' connects their bank from the link sent with the signed copy.');
        if (!$achOn && !$stopped) { $waiting = $company . ' (autopay)'; $achWait = true; } elseif ($stopped) { $waiting = 'Peak (invoices by hand)'; $peak = true; }
        if ($cuM) {
            $amt = (int) $cuM['amount']; $nM = (int) $cuM['n']; $fromM = (int) ($cuM['from'] ?? 4); $nextDue = '';
            foreach ((array) ($A['plan'] ?? []) as $p) if ((int) ($p['k'] ?? 0) > 0 && !in_array((string) ($A['pulls'][(string) $p['k']]['state'] ?? ''), ['paid', 'skip'], true)) { $nextDue = (string) $p['due']; break; }
            if ($st0 === '') $parts[] = 'Peak sets the Operational Start Date once the machines are running (on this page or the desk); the ' . $nM . ' monthly ' . pnUsd($amt) . ' dates follow from it.';
            elseif ($achOn && !$seriesOk) { $parts[] = 'Waiting on ' . $who . ' to authorize the monthly ' . pnUsd($amt) . ' payments (the link is in the start-date email).'; $waiting = $company . ' (monthly authorization)'; $achWait = true; }
            elseif ($achOn) $parts[] = 'Monthly ' . pnUsd($amt) . ' on autopay' . ($nextDue !== '' ? ', next on ' . pnDayS($nextDue) : '') . '.';
            elseif (!$stopped) $parts[] = 'The monthly ' . pnUsd($amt) . ' payments start once autopay is set up.';
            $mo = ['start' => $st0, 'by' => (string) ($D['opStart']['by'] ?? ''), 'dates' => array_values(array_filter(array_map('strval', (array) ($D['opStart']['dates'] ?? [])))), 'rule' => pnUsd($amt) . ' on the ' . (int) ($cuM['day'] ?? 7) . 'th of each month, months ' . $fromM . ' to ' . ($fromM + $nM - 1) . ', from the Operational Start Date', 'did' => $did];
        }
        $label = $firstIn ? ($cuM && $st0 !== '' && $achOn && !$seriesOk ? 'Live, monthly ACH not authorized yet' : 'Live') : ($achOn ? 'Signed, on autopay' : 'Signed, waiting on ACH');
        $kind = $achWait ? 'them' : 'live'; $next = $parts ? implode(' ', $parts) : 'Nothing waiting. Paid in full.';
    } elseif ($peakSigned && $firstIn) {
        $label = 'Live'; $kind = 'live'; $waiting = $achWait ? $company . ' (autopay)' : 'Nobody';
        $next = $plan === 'full' ? 'Nothing waiting. Paid in full.' : ($auto ? 'Nothing waiting. Monthly payments run on autopay.' : 'Waiting on ACH autopay: ' . $who . ' connects their bank from the autopay link sent with the signed copy.');
        /* 1 Jan 2027 (Oak & Loom, signed on paper): no signed-copy email went, so no autopay link; QuickBooks' repeating invoices (bank only) are set up */
        $rr = is_array($D['pay']['rest'] ?? null) ? $D['pay']['rest'] : [];
        if (!empty($D['signed']['paper']) && !$auto && ($rr['kind'] ?? '') === 'recurring' && !empty($rr['ok'])) { $achWait = false; $waiting = 'Nobody'; $next = 'Signed on paper. QuickBooks emails each invoice (bank payment only) from ' . pnDayS((string) ($rr['from'] ?? '')) . '.'; }
    } elseif ($peakSigned) {
        $label = 'Signed, first payment not in'; $due = max(0, $first - $paid);
        if ($restInvoiced) { $waiting = $company; $next = 'Invoiced: ' . $who . ' pays the rest of the first payment (' . pnUsd($due) . ').'; }
        else { $waiting = 'Peak (Matthew)'; $peak = true; $next = 'Invoice the rest of the first payment (' . pnUsd($due) . ').'; }
        if ($achWait) $next .= ' Also waiting on ACH autopay (bank not connected yet).';
    } elseif ($st === 'countersign') {
        $cs = trim((string) ($c['csWho']['name'] ?? '')) ?: 'Peak';
        $label = 'They signed, waiting on Peak'; $waiting = $cs; $peak = true;
        $next = $cs . ' signs for Peak (the countersign email' . (strcasecmp(pnFirst($cs), 'Tyler') === 0 ? '; it can land in junk' : '') . ').';
    } elseif ($st === 'expired') {
        $label = 'Signing link ran out'; $waiting = 'Peak (Matthew)'; $peak = true;
        $next = 'Send the agreement again from the desk (the link ran out ' . pnDay((int) $c['exp']) . ').';
    } elseif ($st === 'sent') {
        $label = 'Out for signature'; $waiting = $company;
        $next = $who . ' signs the agreement (' . ($seen ? 'last opened ' . pnDay($seen) : 'not opened yet') . ').' . ($paid < $dep ? ' Deposit (' . pnUsd($dep) . ') not in yet.' : '');
    } else {
        $a = $v['appr']['state'] ?? null;
        if ($a === 'wait') { $label = 'Price waiting on Matthew’s OK'; $waiting = 'Matthew'; $peak = true; $next = 'Matthew OKs or changes the price in the desk.'; }
        elseif ($a === 'no') { $label = 'Price declined'; $waiting = 'Peak (the seller)'; $peak = true; $next = 'Change the proposal, then send it to sign.'; }
        else { $label = 'Proposal drafted, not sent'; $waiting = 'Peak (the seller)'; $peak = true; $next = 'Take the deposit and send the agreement to sign.'; }
    }
    if ($peak && !$held) $kind = 'peak';

    $term = $plan === 'full' ? 'paid in full' : ($each ? pnUsd($each) . ($plan === 'quarterly' ? ' a quarter' : ' a month') : '');
    if (trim((string) ($v['termLine'] ?? '')) !== '') $term = trim((string) $v['termLine']);   /* 1 Jan 2027: payments that change over the term (Oak & Loom), in words */
    $what = 'Sponsorship' . ($months ? ', ' . $months . ' months' : '') . (!empty($v['start']) ? ' from ' . pnDayS((string) $v['start']) : '');
    if ($cu) { $what = (string) ($cu['title'] ?? 'Agreement') . ($cuM ? ', ' . ($months ?: 12) . ' months from the Operational Start Date' : '');
        $term = ''; if ($cuM) { $total = $first + (int) $cuM['amount'] * (int) $cuM['n']; $term = pnUsd($first) . ' up front, then ' . pnUsd((int) $cuM['amount']) . ' a month for months ' . (int) ($cuM['from'] ?? 4) . ' to ' . ((int) ($cuM['from'] ?? 4) + (int) $cuM['n'] - 1); } }
    $rows[] = [
        'company' => $company, 'legal' => $legal && strcasecmp($legal, $company) !== 0 ? $legal : '',
        'contact' => $signer !== '' ? $signer . ($title !== '' ? ', ' . $title : '') : '',
        'what' => $what, 'monthly' => $mo,
        'value' => $total ? pnUsd($total) . ($term ? ' (' . $term . ')' : '') : '', 'cents' => $total,
        'stage' => $st, 'label' => $label, 'kind' => $kind, 'waiting' => $waiting, 'last' => $last, 'lastWhat' => $lastWhat, 'next' => $next,
        'steps' => $steps, 'peak' => $peak, 'paid' => $paid, 'money' => $depLine, 'live' => $kind === 'live', 'signedBoth' => $peakSigned, 'ach' => $achWait,
        'out' => in_array($st, ['sent', 'countersign', 'expired'], true), 'src' => '', 'did' => $did, 'hold' => $held,
        /* 12 Dec: the dates of each step for the stage line on the folded card; Deposit taken only once a payment is recorded */
        'dates' => ['Drafted' => min(array_filter([(int) ($D['at'] ?? 0), (int) ($vs[0]['at'] ?? 0)]) ?: [0]), 'Sent' => $c ? (int) ($c['at'] ?? 0) : 0, 'Signed' => $sAt, 'Countersigned' => $kAt, 'Deposit taken' => $paid > 0 ? ($paidAt ?: $lastPay) : 0],
        /* 11 Dec: the signed PDF (a link to the desk's ccpdf by contract id, never the file name) and who signed for Peak */
        'cid' => $c ? (string) ($c['cid'] ?? '') : '', 'pdf' => $c && $st === 'signed' && !empty($c['pdf']) && is_file($DD . '/' . basename((string) $c['pdf'])),
        'counter' => $c && $st === 'signed' && !empty($c['counter']['name']) ? (string) $c['counter']['name'] . ($kAt ? ', ' . pnDay($kAt) : '') . (!empty($c['counter']['auto']) ? ' (automatic)' : '') : '',
    ];
}
/* ---- To sign (11 Dec): the agreements the sponsor signed that wait on Peak's countersigner; the viewer's own, or for Matthew all of them ---- */
function pnIsMe(array $c, string $me): bool {   /* desk-cosign.php ccIsMe: the countersigner by name, or by the email the sign-in stands for */
    $w = is_array($c['csWho'] ?? null) ? $c['csWho'] : []; $n = trim((string) ($w['name'] ?? '')); $e = strtolower(trim((string) ($w['email'] ?? '')));
    if ($n !== '' && strcasecmp($n, trim($me)) === 0) return true;
    $mine = PN_CS_EMAIL[strtolower(trim($me))] ?? ''; return $mine !== '' && $e !== '' && $e === $mine;
}
$isM = $ME === 'Matthew Sharpe';
$teamOn = (pnJ(ownPeakDir() . '/contracts-team.json')['on'] ?? false) === true;   /* the desk's Contracts switch: signing in the app for the team */
$toSign = [];
foreach ($cts as $x) {
    if (!is_array($x) || ($x['state'] ?? '') !== 'countersign') continue;
    $D = $deals[(string) ($x['did'] ?? '')] ?? null; if (!is_array($D) || !empty($D['off'])) continue;
    if (pnTest((string) ($x['company'] ?? ''), (string) ($x['signed']['fields']['legal_name'] ?? ''), (string) ($x['fields']['legal_name'] ?? ''))) continue;
    $mine = pnIsMe($x, $ME); if (!$mine && !$isM) continue;
    $toSign[] = ['cid' => (string) ($x['cid'] ?? ''), 'company' => (string) ($x['company'] ?? ''), 'signer' => (string) ($x['signed']['typed'] ?? ''), 'title' => (string) ($x['signed']['fields']['signer_title'] ?? ''),
        'at' => (int) ($x['signed']['at'] ?? 0), 'who' => trim((string) ($x['csWho']['name'] ?? '')) ?: 'Peak', 'mine' => $mine, 'canSign' => $mine && ($isM || $teamOn)];
}
usort($toSign, fn($a, $b) => $a['at'] <=> $b['at']);
$mayPdf = in_array($ME, PN_PDF, true);
$mayStart = in_array($ME, ['Matthew Sharpe', 'Tyler', 'Brandon Long'], true);
$OFF = $VIEW !== '' ? ' disabled title="Look only: you are seeing ' . h($VIEW) . '’s Contracts"' : '';   /* 13 Dec: their buttons, off */   /* 11 Dec, late: who sets the Operational Start Date (desk-ach.php ACH_START_WHO) */
/* the contracts the desk does not track (extra.php) */
$extraF = ($TEST ? (string) getenv('PN_EXTRA') : '') ?: __DIR__ . '/extra.php';
$extra = is_file($extraF) ? (static function (string $f) { return require $f; })($extraF) : [];
foreach (is_array($extra) ? $extra : [] as $x) {
    if (!is_array($x) || trim((string) ($x['company'] ?? '')) === '') continue;
    $live = ($x['stage'] ?? '') === 'live'; $peak = !$live && !empty($x['peak']);
    $rows[] = [
        'company' => (string) $x['company'], 'legal' => '', 'contact' => (string) ($x['contact'] ?? ''), 'what' => (string) ($x['what'] ?? ''),
        'value' => (string) ($x['value'] ?? ''), 'cents' => isset($x['cents']) ? (int) $x['cents'] : 0, 'stage' => (string) ($x['stage'] ?? ''),
        'label' => (string) ($x['label'] ?? ''), 'kind' => $live ? 'live' : ($peak ? 'peak' : 'them'), 'waiting' => (string) ($x['waiting'] ?? ''),
        'last' => (int) strtotime((string) ($x['last'] ?? '') . ' 12:00'), 'lastWhat' => (string) ($x['lastWhat'] ?? ''), 'next' => (string) ($x['next'] ?? ''),
        'steps' => max(0, min(5, (int) ($x['steps'] ?? 0))), 'peak' => $peak, 'paid' => 0, 'money' => '', 'live' => $live,
        'signedBoth' => in_array($x['stage'] ?? '', ['signed', 'live'], true), 'out' => in_array($x['stage'] ?? '', ['sent', 'countersign'], true), 'src' => (string) ($x['src'] ?? ''),
        'did' => 'x' . substr(sha1((string) $x['company']), 0, 10), 'dates' => [],
    ];
}

/* 12 Dec 2026 (Matthew: "we should order it differently perhaps? Like Active Nutrition and Natalie have both done their final signature done
   but in between them is Zenith who haven't yet"): grouped by stage, the most to do first. Needs Peak; then Signed by both sides (still
   finishing: the first payment or the bank for autopay); then Out for signature (waiting on them to sign); then Live with nothing waiting.
   Inside a group the furthest along first, then the oldest first (Live: the newest first). */
$byStage = fn($a, $b) => [$b['steps'], $a['last']] <=> [$a['steps'], $b['last']];
$held = array_values(array_filter($rows, fn($r) => !empty($r['hold'])));   /* 16 Dec: On hold, a group of its own, counted nowhere else */
$rows = array_values(array_filter($rows, fn($r) => empty($r['hold'])));
$needs = array_values(array_filter($rows, fn($r) => $r['peak']));
$signedG = array_values(array_filter($rows, fn($r) => !$r['peak'] && $r['signedBoth'] && (!$r['live'] || !empty($r['ach']))));
$them = array_values(array_filter($rows, fn($r) => !$r['peak'] && !$r['signedBoth'] && !$r['live']));
$live = array_values(array_filter($rows, fn($r) => !$r['peak'] && $r['live'] && empty($r['ach'])));
usort($needs, $byStage); usort($signedG, $byStage); usort($them, $byStage);
usort($live, fn($a, $b) => $b['last'] <=> $a['last']);
usort($held, fn($a, $b) => $b['last'] <=> $a['last']);
/* 12 Dec 2026 (Matthew: "lets have a folder section in contract that have complete contracts, do [not] add the not yet signed just completely
   contract that have the company name and when you click it it opens the pdf up"): only agreements final on both sides (state signed, the signed
   PDF on file), from the rows above, so removed, voided, replaced and test ones are already out; never one still out or waiting on Peak. The
   company and the day it became final, newest first; only for the people who may see the PDFs (PN_PDF), through the same ccpdf link. */
$completed = $mayPdf ? array_values(array_filter($rows, fn($r) => $r['stage'] === 'signed' && !empty($r['pdf']) && preg_match('/^c[0-9a-f]{10}$/', (string) $r['cid']))) : [];
foreach ($completed as &$r) $r['final'] = max((int) ($r['dates']['Signed'] ?? 0), (int) ($r['dates']['Countersigned'] ?? 0)); unset($r);
usort($completed, fn($a, $b) => $b['final'] <=> $a['final']);

$signedVal = array_sum(array_map(fn($r) => $r['signedBoth'] ? $r['cents'] : 0, $rows));
$moneyIn = array_sum(array_column($rows, 'paid')) + array_sum(array_column($held, 'paid'));   /* 16 Dec: money that came in on a deal now on hold still came in */
$open = count($needs) + count($them) + count(array_filter($signedG, fn($r) => !$r['live']));
$outVal = array_sum(array_map(fn($r) => $r['out'] && !$r['signedBoth'] ? $r['cents'] : 0, $rows));

/** the stage line (12 Dec, Matthew: "when they are in their collapse state maybe we can show the lines that you created that says drafted, sent,
    signed etc. Also to those lines I think we should include deposit taken when there is a deposit taken"): each step reached with its date,
    the ones still to come faded, and Deposit taken only once a payment is recorded */
function pnLine(array $r): string {
    $L = ['Drafted' => 1, 'Sent' => 2, 'Signed' => 3, 'Countersigned' => 4]; $D = (array) ($r['dates'] ?? []); $o = '';
    foreach ($L as $k => $n) { $done = $r['steps'] >= $n; $t = (int) ($D[$k] ?? 0);
        $o .= '<li class="' . ($done ? 'done' : 'todo') . '" data-step="' . h($k) . '">' . h($k) . ($done && $t > 0 ? ' <time>' . h(date('M j', $t)) . '</time>' : '') . '</li>'; }
    if ((int) ($D['Deposit taken'] ?? 0) > 0) $o .= '<li class="done dep" data-step="Deposit taken">Deposit taken <time>' . h(date('M j', (int) $D['Deposit taken'])) . '</time></li>';
    return '<ol class="sline" aria-label="Where it is">' . $o . '</ol>';
}
function pnCard(array $r, bool $mayPdf = false): void {
    $cls = !empty($r['hold']) ? 'hold' : ($r['kind'] === 'peak' ? 'peak' : ($r['kind'] === 'live' ? 'live' : 'them')); ?>
<details class="card ct<?= !empty($r['hold']) ? ' hold' : ($r['peak'] ? ' peak' : '') ?>" id="ct-<?= h($r['did']) ?>">
  <summary><div class="hd"><div class="co"><?= h($r['company']) ?><?php if ($r['legal'] !== ''): ?><small><?= h($r['legal']) ?></small><?php endif; ?></div><span class="pills"><span class="stage <?= $cls ?>"><?= h($r['label']) ?></span><?php if (!empty($r['ach'])): ?><span class="stage ach">Waiting on ACH autopay</span><?php endif; ?></span><span class="chev" aria-hidden="true"></span></div>
  <?= pnLine($r) ?></summary>
  <p class="what"><?= h($r['what']) ?><?php if ($r['value'] !== ''): ?> · <span class="val"><?= h($r['value']) ?></span><?php endif; ?></p>
  <ol class="steps" aria-label="Where it is"><?php foreach (PN_STEPS as $i => $s): ?><li class="<?= $i < $r['steps'] ? 'done' : ($i === $r['steps'] && !$r['live'] ? 'now' : '') ?>"><?= h($s) ?></li><?php endforeach; ?></ol>
  <div class="facts">
    <div><b>Contact</b><?= h($r['contact'] !== '' ? $r['contact'] : '–') ?></div>
    <div><b>Last activity</b><?= h($r['last'] ? pnDay($r['last']) : '–') ?><?= $r['lastWhat'] !== '' ? '<br><span class="soft">' . h($r['lastWhat']) . '</span>' : '' ?></div>
    <div><b>Waiting on</b><?= h($r['waiting'] !== '' ? $r['waiting'] : '–') ?><?= $r['money'] !== '' ? '<br><span class="soft">Money: ' . h($r['money']) . '</span>' : '' ?></div>
  </div>
  <p class="next"><b>Next:</b> <?= h($r['next']) ?></p>
  <?php if (!empty($r['counter'])): ?><p class="src">Signed for Peak by <?= h($r['counter']) ?></p><?php endif; ?>
  <?php if (!empty($r['monthly'])): $M = $r['monthly']; /* 11 Dec, late: the Operational Start Date and the dates it makes; Matthew, Tyler and Brandon set it here */ ?>
  <div class="next opstart" data-did="<?= h($M['did']) ?>"><b>Operational Start Date:</b> <?= h($M['start'] !== '' ? pnDayS($M['start']) . ($M['by'] !== '' ? ' (set by ' . pnFirst($M['by']) . ')' : '') : 'not set yet') ?><br><span class="soft"><?= h($M['rule']) ?><?= $M['dates'] ? ': ' . h(implode(', ', array_map('pnDayS', $M['dates']))) : '' ?></span>
  <?php if ($GLOBALS['mayStart']): ?><p class="acts"><input type="date" class="pbtn" aria-label="Operational Start Date" value="<?= h($M['start']) ?>"><button type="button" class="pbtn go" data-act="opstart"<?= $GLOBALS['OFF'] ?> data-did="<?= h($M['did']) ?>"><?= $M['start'] !== '' ? 'Change the start date' : 'Set the start date' ?></button><span class="msg" role="status"></span></p>
  <p class="src">Set it once every machine is installed, powered, connected, stocked and operational. The vendor gets an email with the monthly dates; changing it moves the dates not yet paid.</p><?php endif; ?></div>
  <?php endif; ?>
  <?php if ($mayPdf && !empty($r['pdf']) && preg_match('/^c[0-9a-f]{10}$/', (string) $r['cid'])): ?><p class="acts"><a class="pbtn" data-act="pdf" href="<?= h(PN_DESK . 'api/desk.php?action=ccpdf&cid=' . $r['cid']) ?>" target="_blank" rel="noopener">View PDF</a></p><?php endif; ?>
  <?php if ($r['src'] !== ''): ?><p class="src">From: <?= h($r['src']) ?> (kept by hand; the desk does not track this one)</p><?php endif; ?>
</details>
<?php }

http_response_code(200);
pnHead('Contracts');
?><header class="top"><a class="pk-home" href="<?= PN_DESK ?>home/" aria-label="Back to the Peak home screen"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a><img src="<?= PN_DESK ?>peak-logo.png" alt="Peak Pickleball"><img class="appic" src="<?= PN_DESK ?>contracts/icon.svg" alt="" width="26" height="26"><span class="t">Contracts</span><span class="sp"></span><a class="hwtop" id="hwtop" href="<?= PN_DESK ?>api/desk.php?action=howto&k=admin" target="_blank" rel="noopener" aria-label="How to use (PDF guide)" title="How to use (PDF guide)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 6.5C10.5 5.2 8 4.5 4 4.5v13c4 0 6.5.7 8 2 1.5-1.3 4-2 8-2v-13c-4 0-6.5.7-8 2zM12 6.5v13"/></svg><span>How to use</span></a><button type="button" id="look">Light</button><?php if ($isM) { ?><a href="<?= PN_DESK ?>#sponsor/proposals">Open the desk</a><?php } ?></header><script>(function(){var a=document.getElementById("hwtop");if(!a)return;a.addEventListener("click",function(e){e.preventDefault();var u=a.getAttribute("href"),s=u.replace("k=admin","k=seller"),w=window.open("","_blank");if(!w){location.href=u;return}fetch(u,{credentials:"same-origin"}).then(function(r){w.location.href=r.ok?u:s}).catch(function(){w.location.href=s})})})();</script>
<?php if ($VIEW !== ''): ?><div class="vabar" id="vabar" role="status"><span>Viewing <?= h($VIEW) ?>’s Contracts — look only</span><a href="<?= PN_DESK ?>home/">Back to <?= h(pnFirst($VIEW)) ?>’s home</a><button type="button" id="vaexit">Exit</button></div>
<script>(function(){document.getElementById('vaexit').addEventListener('click',function(){try{sessionStorage.removeItem('peakhome.viewas');sessionStorage.removeItem('peakhome.vaapp')}catch(e){}location.replace('./')})})();</script><?php endif; ?>
<main>
<h1>Every contract and where it stands</h1>
<p class="soft small">Live from the Peak desk, read only. As of <?= h(date('D M j, g:i a')) ?> (Mountain). Hi <?= h(pnFirst($ME)) ?>.</p>
<section class="totals" aria-label="Totals">
  <div class="tot"><b><?= h(pnUsd($signedVal)) ?></b><span>Signed value (both sides signed)</span></div>
  <div class="tot"><b><?= h(pnUsd($moneyIn)) ?></b><span>Money in from sponsors</span></div>
  <div class="tot"><b><?= h((string) $open) ?></b><span>Open contracts<?= $outVal ? ', ' . h(pnUsd($outVal)) . ' out to sign' : '' ?></span></div>
  <div class="tot<?= $needs ? ' hot' : '' ?>"><b><?= h((string) count($needs)) ?></b><span>Waiting on Peak</span></div>
</section>
<?php if (in_array($ME, PN_PDF, true)): /* the four who countersign (Bria never signs, so no To sign for her) */ ?>
<h2 id="tosign">To sign <span class="n<?= array_filter($toSign, fn($x) => $x['mine']) ? ' hot' : '' ?>"><?= count($toSign) ?></span></h2>
<?php if (!$toSign) echo '<p class="empty">' . ($isM ? 'Nothing waiting on Peak’s signature.' : 'Nothing waiting on your signature.') . '</p>';
foreach ($toSign as $x): ?>
<article class="card sign<?= $x['mine'] ? ' mine' : '' ?>" data-cid="<?= h($x['cid']) ?>">
  <div class="hd"><div class="co"><?= h($x['company']) ?></div><span class="pills"><span class="stage peak"><?= h($x['mine'] ? 'Waiting on your signature' : 'Waiting on ' . $x['who'] . '’s signature') ?></span></span></div>
  <p class="what">Signed by <?= h($x['signer'] . ($x['title'] !== '' ? ', ' . $x['title'] : '')) ?><?= $x['at'] ? ' on ' . h(pnDay($x['at'])) : '' ?></p>
  <?php if ($x['canSign']): ?><p class="acts"><button type="button" class="pbtn go" data-act="sign"<?= $OFF ?> data-cid="<?= h($x['cid']) ?>">Open &amp; sign</button><span class="msg" role="status"></span></p>
  <?php elseif ($x['mine']): ?><p class="src">Sign it from the countersign email for now.</p><?php endif; ?>
</article>
<?php endforeach; endif; ?>
<?php if ($mayPdf): ?>
<details class="card folder" id="completed">
  <summary>Completed contracts <span class="n"><?= count($completed) ?></span><span class="chev" aria-hidden="true"></span></summary>
  <?php if ($completed): ?><ul class="done-list"><?php foreach ($completed as $r): ?><li><a data-act="cpdf" href="<?= h(PN_DESK . 'api/desk.php?action=ccpdf&cid=' . $r['cid']) ?>" target="_blank" rel="noopener"><span><?= h($r['company']) ?></span><?php if ($r['final']): ?><time>Signed <?= h(pnDay($r['final'])) ?></time><?php endif; ?></a></li><?php endforeach; ?></ul>
  <?php else: ?><p class="empty" style="margin:0 16px 12px">No completed contracts yet.</p><?php endif; ?>
</details>
<?php endif; ?>
<p class="folds"><button type="button" class="pbtn" id="foldall" aria-pressed="false">Open all</button><span class="soft small">Tap a contract to open it.</span></p>
<h2 id="needs">Needs Peak <span class="n<?= $needs ? ' hot' : '' ?>"><?= count($needs) ?></span></h2>
<?php if ($needs) foreach ($needs as $r) pnCard($r, $mayPdf); else echo '<p class="empty">Nothing waiting on Peak.</p>'; ?>
<h2 id="signed">Signed by both sides <span class="n"><?= count($signedG) ?></span></h2>
<p class="soft small sub">Signed by them and by Peak; the first payment or the bank for autopay still to come.</p>
<?php if ($signedG) foreach ($signedG as $r) pnCard($r, $mayPdf); else echo '<p class="empty">Nothing here.</p>'; ?>
<h2 id="out">Out for signature <span class="n"><?= count($them) ?></span></h2>
<?php if ($them) foreach ($them as $r) pnCard($r, $mayPdf); else echo '<p class="empty">Nothing out with anyone.</p>'; ?>
<h2 id="live">Live <span class="n"><?= count($live) ?></span></h2>
<?php if ($live) foreach ($live as $r) pnCard($r, $mayPdf); else echo '<p class="empty">No live contracts yet.</p>'; ?>
<?php if ($held): /* 16 Dec 2026 */ ?><h2 id="hold">On hold <span class="n"><?= count($held) ?></span></h2>
<p class="soft small sub">Paused. Their signing links stay closed, and they count in none of the totals above.</p>
<?php foreach ($held as $r) pnCard($r, $mayPdf); endif; ?>
<p class="foot">Money in counts payments recorded in the desk and autopay that went through. Signed value is each signed agreement’s full term. Test and removed proposals are left out. Nothing on this page can change anything.</p>
</main>
<script>/* 11 Dec: Open & sign asks the desk (ccopen) for this one contract's countersign link; the desk gives it to the countersigner's own sign-in only */
(function(){document.querySelectorAll('[data-act="sign"]').forEach(function(b){var m=b.nextElementSibling;b.addEventListener('click',function(){b.disabled=true;b.textContent='Opening…';m.textContent='';m.className='msg';
var bad=function(t){b.disabled=false;b.textContent='Open & sign';m.className='msg bad';m.textContent=t};
fetch('<?= PN_DESK ?>api/desk.php?action=ccopen',{method:'POST',credentials:'same-origin',headers:Object.assign({'Content-Type':'application/json','X-Desk':'1'},<?= $VIEW !== '' ? json_encode(['X-View-As' => $VIEW], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) : '{}' ?>),body:JSON.stringify({cid:b.getAttribute('data-cid')})})
.then(function(r){if(r.status===401){bad('Sign in to the Peak app on this device first.');return null}return r.json()}).then(function(j){if(!j)return;if(j.ok&&j.url){location.assign(j.url);return}bad(j.error||'It did not open. Try again.')})
.catch(function(){bad('No connection. Try again.')})})})})();</script>
<script>/* 11 Dec, late: the Operational Start Date goes to the desk (ccstart), which checks who is signed in; then the page reloads */
(function(){document.querySelectorAll('[data-act="opstart"]').forEach(function(b){var i=b.previousElementSibling,m=b.nextElementSibling;b.addEventListener('click',function(){var v=i.value;m.className='msg';m.textContent='';
if(!/^\d{4}-\d\d-\d\d$/.test(v)){m.className='msg bad';m.textContent='Pick the date first.';return}
if(!confirm('Save '+v+' as the Operational Start Date? The monthly dates follow from it, and the vendor gets an email with them.'))return;b.disabled=true;
fetch('<?= PN_DESK ?>api/desk.php?action=ccstart',{method:'POST',credentials:'same-origin',headers:Object.assign({'Content-Type':'application/json','X-Desk':'1'},<?= $VIEW !== '' ? json_encode(['X-View-As' => $VIEW], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) : '{}' ?>),body:JSON.stringify({did:b.getAttribute('data-did'),day:v})})
.then(function(r){return r.json()}).then(function(j){b.disabled=false;if(j&&j.ok){m.textContent='Saved.';location.reload();return}m.className='msg bad';m.textContent=(j&&j.error)||'Not saved. Try again.'})
.catch(function(){b.disabled=false;m.className='msg bad';m.textContent='No connection. Try again.'})})})})();</script>
<script>/* 12 Dec: Open all / Close all, and an address with #ct-<id> opens that contract */
(function(){var D=function(){return [].slice.call(document.querySelectorAll('details.ct'))},b=document.getElementById('foldall');if(b)b.addEventListener('click',function(){var o=b.getAttribute('aria-pressed')!=='true';D().forEach(function(d){d.open=o});b.setAttribute('aria-pressed',String(o));b.textContent=o?'Close all':'Open all'});
var h=location.hash.slice(1);if(/^ct-[A-Za-z0-9]+$/.test(h)){var d=document.getElementById(h);if(d&&d.tagName==='DETAILS'){d.open=true;d.scrollIntoView({block:'start'})}}})();</script>
<script>(function(){var b=document.getElementById('look');function L(){return document.documentElement.getAttribute('data-theme')==='light'}function p(){b.textContent=L()?'Dark':'Light'}b.addEventListener('click',function(){try{localStorage.setItem('peakdesk.theme',L()?'dark':'light')}catch(e){}window.__lookApply();p()});p()})();</script>
</body>
</html>
