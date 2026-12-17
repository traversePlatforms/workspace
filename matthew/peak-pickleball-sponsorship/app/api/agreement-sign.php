<?php
/* Scott's signing page for Matthew's own services agreement with Peak (17 Dec 2026; desk-agreement.php explains the whole flow).
   Public at https://traverseplatforms.com/sign-agreement/?t=<token> (a two-line index.php there requires this file).
     ?t=<token>          the agreement, his name and title (prefilled, editable), Type it for me or Draw it, "I agree to sign electronically",
                         Sign. Once he has signed: read only, his signed copy; once both have signed, the PDF too.
     ?t=<token>&pdf=1    the signed PDF (both signatures), once Matthew has countersigned
   Opening it only logs a view (link scanners open links too); only the Sign button (a POST carrying this page's form token and the SHA-256 of
   the words it showed) signs. Nothing of the Peak desk is on it, and nothing here lists or finds any other agreement. */
declare(strict_types=1);
require __DIR__ . '/desk-store.php';
require __DIR__ . '/tour-mail.php';
require __DIR__ . '/book-lib.php';
require __DIR__ . '/desk-email.php';
require __DIR__ . '/desk-deals.php';
require __DIR__ . '/desk-qbo.php';
require __DIR__ . '/desk-contracts.php';
require __DIR__ . '/desk-ach.php';
require __DIR__ . '/desk-agreement.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$tok = (string) ($_GET['t'] ?? ''); $r = agFind($tok); $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');

/* the signed PDF */
if (isset($_GET['pdf'])) {
    $f = $r && agState($r) === 'final' && $r['pdf'] !== '' ? agDir() . '/' . basename((string) $r['pdf']) : '';
    if ($f !== '' && is_file($f)) ctStream($f, 'Peak-services-agreement-signed');
    http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); echo 'Not found. The signed PDF is here once both have signed.'; exit;
}

$nonce = base64_encode(random_bytes(12));
header('Content-Type: text/html; charset=utf-8'); header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-$nonce'; img-src data:; font-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
$page = function (string $title, string $inner) use ($h): void {
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>', $h($title), '</title>',
        '<style>body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#F1F3F6;color:#1d2430;padding:14px}main{max-width:820px;margin:3vh auto;background:#fff;border-radius:14px;padding:22px 24px;box-shadow:0 1px 4px rgba(0,0,0,.08);border-top:6px solid #13294b}',
        'h1{font-size:23px;margin:0 0 6px;line-height:1.25;color:#13294b}h2{font-size:17px;margin:24px 0 8px;padding-bottom:4px;border-bottom:2px solid #13294b;color:#13294b}',
        '.doc{font:15px/1.6 Georgia,"Times New Roman",serif;border:1px solid #c9d0d8;border-radius:10px;padding:16px 18px;max-height:62vh;overflow:auto;background:#fff}',
        '.doc h3{font:700 15px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#13294b;margin:18px 0 6px;padding-bottom:3px;border-bottom:1px solid #c9d0d8}.doc h3.t1{font-size:19px;border:0;margin-top:0}.doc p{margin:0 0 9px}.doc p.li{margin-left:18px}',
        '.tw{overflow-x:auto;margin:8px 0 12px}.doc table{border-collapse:collapse;width:100%;font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}.doc th,.doc td{border:1px solid #c9d0d8;padding:7px 9px;text-align:left;vertical-align:top}.doc thead th{background:#eef1f5}',
        '.doc img.sig{display:block;max-width:220px;max-height:80px;background:#fff}.soft,small{color:#566070;font-size:13.5px}',
        'label{display:block;margin:12px 0 4px;font-weight:600}input[type=text]{width:100%;box-sizing:border-box;font:inherit;padding:9px;border:1px solid #9aa5b1;border-radius:8px;background:#fff;color:#1d2430}',
        '.two{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:560px){.two{grid-template-columns:1fr}main{padding:18px 14px}}',
        '.pad{position:relative;border:1px solid #566070;border-radius:10px;background:#fff;touch-action:none;margin-top:4px}.pad canvas{display:block;width:100%;height:170px;border-radius:10px}',
        '.pad .ln{position:absolute;left:16px;right:16px;bottom:34px;border-bottom:1px dashed #c9d0d8;pointer-events:none}.pad button{position:absolute;right:8px;top:8px;font:600 13px system-ui,sans-serif;background:#F1F3F6;border:1px solid #c9d0d8;border-radius:8px;padding:5px 10px;cursor:pointer}',
        '.agree{display:flex;gap:10px;align-items:flex-start;margin:16px 0 0;font-weight:500}.agree input{width:22px;height:22px;flex:none;margin-top:2px}',
        '.go{font:700 17px system-ui,sans-serif;background:#13294b;color:#fff;border:0;border-radius:10px;padding:13px 26px;cursor:pointer;margin-top:16px;min-height:48px}.go:disabled{opacity:.5;cursor:default}',
        '.err{margin:0 0 12px;padding:9px 12px;border-radius:9px;background:#fdecea;color:#7a1d12}.ok{font-size:26px;font-weight:800;color:#13294b;margin:4px 0 8px}',
        'a.btn{display:inline-block;background:#13294b;color:#fff;text-decoration:none;font-weight:700;border-radius:10px;padding:12px 18px}</style>',
        '<body><main><h1>', $h($title), '</h1>', $inner, '</main></body></html>';
    exit;
};
$ask = '<p class="soft" style="margin:14px 0 0">Questions? Reply to Matthew Sharpe at m.sharpe@traverseplatforms.com.</p>';
if (!$r) { http_response_code(404); $page('That link did not work', '<p style="margin:0">Check that the whole link was copied, or ask Matthew Sharpe for it again.</p>' . $ask); }
$st = agState($r); $P = $r['parties']['peak'];
$doc = fn(array $x) => '<div class="doc" data-doc="1">' . agHtml($h, $x) . '</div>';
$pdfBtn = '<p style="margin:14px 0 0"><a class="btn" href="?t=' . $h($tok) . '&amp;pdf=1">Download the signed agreement (PDF)</a></p>';
if ($st === 'void') $page('This link no longer works', '<p style="margin:0">Matthew Sharpe made a newer version of the agreement. Ask him for its link.</p>' . $ask);
if ($st === 'final') $page('Signed by both', '<p style="margin:0">' . $h($r['title']) . ' is signed by ' . $h($r['scott']['typed']) . ' (' . $h(agDay((int) $r['scott']['at'])) . ') and ' . $h($r['matthew']['typed']) . ' (' . $h(agDay((int) $r['matthew']['at'])) . '). Keep a copy:</p>' . $pdfBtn . '<h2>The agreement</h2>' . $doc($r) . $ask);
if ($st === 'countersign') $page('Signed. Thank you!', '<p style="margin:0">You signed on ' . $h(agWhen((int) $r['scott']['at'])) . '. Matthew Sharpe signs next; then the signed PDF is here, at this same link.</p><h2>The agreement as you signed it</h2>' . $doc($r) . $ask);
if ($st === 'expired') $page('This link has expired', '<p style="margin:0">Ask Matthew Sharpe for a new one.</p>' . $ask);

/* open: the form */
$ftok = substr(hash_hmac('sha256', 'agform|' . $r['id'] . '|' . (int) $r['at'], dlKey()), 0, 24);
$val = ['typed' => (string) $P['name'], 'title' => (string) $P['title']]; $err = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    foreach ($val as $k => $v) if (isset($_POST[$k])) $val[$k] = (string) $_POST[$k];
    if (!hash_equals($ftok, (string) ($_POST['ft'] ?? ''))) $page('That did not go through', '<p style="margin:0">Go back, reload the page and try again.</p>' . $ask);
    /* at most 20 tries an hour from one address */
    $ip = hash('sha256', 'ag|' . (string) ($_SERVER['REMOTE_ADDR'] ?? '')); $tf = agDir() . '/tries.json'; $tries = json_decode((string) @file_get_contents($tf), true); $tries = is_array($tries) ? $tries : []; $now = agNow();
    foreach ($tries as $k => $ts) { $tries[$k] = array_values(array_filter((array) $ts, fn($t) => $t > $now - 3600)); if (!$tries[$k]) unset($tries[$k]); }
    if (count($tries[$ip] ?? []) >= 20) $page('Too many tries', '<p style="margin:0">Wait a little and try again.</p>' . $ask);
    $tries[$ip][] = $now; @file_put_contents($tf, json_encode($tries)); @chmod($tf, 0600);
    $x = agSignScott($tok, $_POST + ['agree' => '']);
    if (!empty($x['ok'])) $page('Signed. Thank you!', '<p class="ok">Signed.</p><p style="margin:0">Matthew Sharpe signs next. This same link then has the signed PDF for you to keep.</p>' . $ask);
    $err = (string) ($x['why'] ?? 'That did not go through. Try again.');
} else agSeen((string) $r['id'], bkBot($ua, (int) $r['at']));

$f = ($err !== '' ? '<p class="err" role="alert">' . $h($err) . '</p>' : '')
    . '<p class="soft" style="margin:0">From Matthew Sharpe, Traverse Platforms, for ' . $h($P['name']) . ' at ' . $h($P['org']) . '. This link works until ' . $h(agDay((int) $r['exp'])) . '. Read the whole agreement, then sign at the bottom.</p>'
    . '<h2>The agreement</h2>' . $doc($r)
    . '<h2>Sign for ' . $h($P['org']) . '</h2><form method="post" id="sf"><input type="hidden" name="th" value="' . $h($r['th']) . '">'
    . '<div class="two"><div><label for="ty">Your full name</label><input type="text" id="ty" name="typed" maxlength="100" required autocomplete="name" value="' . $h($val['typed']) . '"></div>'
    . '<div><label for="ti">Your title</label><input type="text" id="ti" name="title" maxlength="100" required autocomplete="organization-title" value="' . $h($val['title']) . '"></div></div>';
$page($r['title'], $f . agPad($h, $nonce, $ftok, AG_AGREE, 'Sign the agreement')
    . '<p class="soft" style="margin:14px 0 0">When you sign, we keep your name and title, the time, your IP address, your device (the kind and the browser), how you signed (typed or drawn) and a fingerprint of these exact words with the agreement.</p>' . $ask);

/** the signature box: Type it for me (the name above in a script, Great Vibes, SIL Open Font License, from fonts/, as data so the page's
    policy allows it) or Draw it (finger or mouse); I agree; the button (ends the form). The same way as the sponsors' signing page. */
function agPad(callable $h, string $nonce, string $ftok, string $agree, string $btn): string {
    static $font = null; if ($font === null) { $ff = __DIR__ . '/../fonts/great-vibes.woff2'; $font = is_file($ff) ? base64_encode((string) file_get_contents($ff)) : ''; }
    return '<style>@font-face{font-family:"AgSig";src:url(data:font/woff2;base64,' . $font . ') format("woff2");font-display:block}'
        . '.sigsw{display:flex;margin:14px 0 8px;border:1px solid #c9d3df;border-radius:12px;padding:3px;background:#f1f3f6;max-width:420px}.sigsw button{flex:1;min-height:44px;border:0;border-radius:9px;background:transparent;font-family:inherit;font-weight:600;font-size:15px;color:#13294b;cursor:pointer}'
        . '.sigsw button[aria-checked="true"]{background:#fff;box-shadow:0 1px 4px rgba(19,41,75,.25)}.sigsw button:focus-visible{outline:2px solid #d6400c;outline-offset:1px}.sighint{font-size:13px;color:#566070;margin:0 0 6px}</style>'
        . '<div class="sigsw" role="radiogroup" aria-label="How to sign"><button type="button" role="radio" id="smT" aria-checked="false">Type it for me</button><button type="button" role="radio" id="smD" aria-checked="false">Draw it</button></div>'
        . '<label for="pad" id="padlab">Draw your signature <small>(with a finger or the mouse)</small></label><p class="sighint" id="sighint" hidden></p><div class="pad" id="padbox"><canvas id="pad" aria-label="Signature box"></canvas><div class="ln"></div><button type="button" id="clr">Clear</button></div>'
        . '<label class="agree"><input type="checkbox" name="agree" value="1" id="ag" required> <span>' . $h($agree) . '</span></label>'
        . '<input type="hidden" name="sig" id="sig"><input type="hidden" name="sigm" id="sigm" value="drawn"><input type="hidden" name="sigtext" id="sigtext"><input type="hidden" name="ft" value="' . $h($ftok) . '"><button class="go" type="submit" id="go">' . $h($btn) . '</button><p class="err" id="msg" hidden></p></form>'
        . '<script nonce="' . $h($nonce) . '">(function(){var cv=document.getElementById("pad"),g=cv.getContext("2d"),n=0,dn=false,last=null,r=Math.min(2,window.devicePixelRatio||1),mode="draw",ty=document.getElementById("ty");'
        . 'function size(){var w=cv.clientWidth||600;cv.width=w*r;cv.height=170*r;g.setTransform(r,0,0,r,0,0);g.fillStyle="#fff";g.fillRect(0,0,w,170);g.lineWidth=2.6;g.lineCap=g.lineJoin="round";g.strokeStyle="#111";n=0;}'
        . 'function pos(e){var b=cv.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top];}'
        . 'function nm(){return ty?ty.value.replace(/\\s+/g," ").trim():"";}'
        . 'function typed(){size();var w=cv.clientWidth||600,t=nm();if(!t){g.fillStyle="#8a94a0";g.font="15px system-ui,sans-serif";g.fillText("Type your name above and it appears here",16,96);return;}var fs=74;g.font=fs+"px AgSig";while(fs>26&&g.measureText(t).width>w-40){fs-=2;g.font=fs+"px AgSig";}g.fillStyle="#111";g.textBaseline="alphabetic";g.fillText(t,20,118);n=1;document.getElementById("sigtext").value=t;}'
        . 'function setMode(m){mode=m;document.getElementById("sigm").value=m==="type"?"typed":"drawn";document.getElementById("smT").setAttribute("aria-checked",String(m==="type"));document.getElementById("smD").setAttribute("aria-checked",String(m==="draw"));'
        . 'document.getElementById("clr").hidden=m==="type";var hn=document.getElementById("sighint");hn.hidden=m!=="type";hn.textContent="Your name, as typed above, in a signature style. Change the name above to change it.";'
        . 'document.getElementById("padlab").innerHTML=m==="type"?"Your signature <small>(typed for you from your name)</small>":"Draw your signature <small>(with a finger or the mouse)</small>";document.getElementById("sigtext").value="";if(m==="type"){(document.fonts&&document.fonts.load?document.fonts.load("74px AgSig"):Promise.resolve()).then(typed,typed);}else size();}'
        . 'document.getElementById("smT").addEventListener("click",function(){setMode("type");});document.getElementById("smD").addEventListener("click",function(){setMode("draw");});'
        . 'if(ty)ty.addEventListener("input",function(){if(mode==="type")typed();});'
        . 'cv.addEventListener("pointerdown",function(e){if(mode!=="draw")return;e.preventDefault();cv.setPointerCapture(e.pointerId);dn=true;last=pos(e);g.beginPath();g.arc(last[0],last[1],1.2,0,7);g.fillStyle="#111";g.fill();});'
        . 'cv.addEventListener("pointermove",function(e){if(!dn)return;e.preventDefault();var p=pos(e);g.beginPath();g.moveTo(last[0],last[1]);g.lineTo(p[0],p[1]);g.stroke();last=p;});'
        . 'function up(){if(dn){dn=false;n++;}}cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);document.getElementById("clr").addEventListener("click",size);'
        . 'document.getElementById("sf").addEventListener("submit",function(e){var m=document.getElementById("msg");if(mode==="type"){if(nm().length<2){e.preventDefault();m.hidden=false;m.textContent="Type your full name first: your signature is made from it.";if(ty)ty.focus();return;}typed();}if(!n){e.preventDefault();m.hidden=false;m.textContent="Draw your signature in the box first.";return;}'
        . 'document.getElementById("sig").value=cv.toDataURL("image/png");var b=document.getElementById("go");setTimeout(function(){b.disabled=true;b.textContent="Signing…";},0);});'
        . 'var touch=(window.matchMedia&&matchMedia("(pointer: coarse)").matches)||(navigator.maxTouchPoints||0)>0;size();setMode(touch?"draw":"type");window.__padMode=setMode;'
        . 'window.__padDraw=function(){if(mode!=="draw")setMode("draw");var w=cv.clientWidth;g.beginPath();g.moveTo(20,120);g.bezierCurveTo(w*0.3,20,w*0.5,160,w-30,60);g.stroke();n++;};})();</script>';
}
