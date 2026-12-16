<?php
/* Emails (12 Dec 2026): ONE page per company. Matthew: "I guess I still dont really know the difference between outbox and automations. If
   one isn't needed get rid of it or merge the two", and "make look like and operate like peaks version of patch retention ... (make this the
   same for sixfolds email version as well)". Both jobs stay, as tabs of one app with one header, one Home button and one sign-in:
     Sending      every email that goes out by itself now (was Outbox: Peak's list blasts and the Sixfold and Traverse apps' own emails)
                  sending.js, beside this page, with Outbox's own api.php
     Automations, Approvals, Newsletters, Results, Status, Settings
                  the follow-up journeys (the Patch Retention replica; shadow only, nothing sends): auto/app.js with auto/api.php
   The old Automations address (auto/) forwards here, to #/automations. Who sees what is unchanged: Sending needs Outbox's own sign-in
   (Matthew, Claude Check); the automations tabs take that or a workspace user's sign-in (the Peak staff), each as before. Surge has no
   automations, so its page is Sending alone. Served through PHP so the host's front server never keeps an old copy. */
require __DIR__ . '/lib.php';
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: SAMEORIGIN');
$I = obInst(); $co = (string) $I['co']; $auto = is_file(__DIR__ . '/auto/app.js'); $ob = obSignedIn();
$name = (string) $I['name'];
$mt = fn(string $f) => (string) @filemtime(__DIR__ . '/' . $f);
$v = substr(md5($mt('sending.js') . $mt('app.css') . $mt('auto/app.js') . $mt('jv-chat.js')), 0, 8);
$e = fn(string $s) => htmlspecialchars($s, ENT_QUOTES);
?><!doctype html>
<html lang="en"<?= $auto ? ' data-oa="auto/"' : '' ?> data-ob="<?= $ob ? '1' : '0' ?>" data-co="<?= $e($co) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>Dispatch<?= $name !== '' ? ' · ' . $e($name) : '' ?></title>
<?php /* 16 Dec 2026 (Matthew: white label, "Dispatch is good"; icons in each company's colours): was Emails. Same addresses. icon.svg and the
   PNGs beside this page are this company's Dispatch icon (assemble.mjs copies icons/<co>/; shared/app-icons) */ ?>
<link rel="icon" href="icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<script>/* the page's own Light/Dark, else the hub's (sixfold.theme), else the device */try{var t=localStorage.getItem("om-theme")||localStorage.getItem("sixfold.theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}</script>
<link rel="stylesheet" href="app.css?v=<?= $v ?>">
<style>/* 16 Dec 2026: the Dispatch icon as the header mark */
.logo i.kit{background:none;width:24px;height:24px;border-radius:6px;overflow:hidden}.logo i.kit::after{content:none}.logo i.kit img{display:block;width:24px;height:24px}
/* 12 Dec 2026: How to use in the header, 40 px tall on a phone (the book alone when narrow) */
.btn.howto{font-weight:650}@media (max-width:640px){.btn.sm.howto{height:40px;min-width:40px;padding:0 10px}}@media (max-width:480px){.btn.sm.howto span{display:none}}
/* 11 Dec 2026: the Peak Home button, the same at the top left of every page a Peak home tile opens; shown in Peak's app (and on the Peak workspace) */
/* peak-home-btn */
a.pk-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#1F3D67;color:#fff;border:1.5px solid #23C5E2;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}
a.pk-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
a.pk-home[href] span{display:inline;color:inherit;font:inherit}
a.pk-home[href]:hover{background:#2a5286;color:#fff;text-decoration:none}
a.pk-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #23C5E2}
a.pk-home[hidden]{display:none!important}
/* /peak-home-btn */
/* 12 Dec 2026: the Traverse homes' Home button (shared/tools/home-btn.mjs): the other companies' apps, only in a tab that came from a home */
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
</style>
<script>/* tv-home-js */window.tvHomeShow=function(){var a=document.getElementById("tvhome");if(!a)return false;var h="";try{h=sessionStorage.getItem("tv.home")||""}catch(e){}var m=/^\/home-bb5624\/(?:(traverse|sixfold|surge)\/)?$/.exec(h);if(!m){a.hidden=true;return false}a.href=h;a.setAttribute("data-co",m[1]||"traverse");a.hidden=false;return true};/* /tv-home-js */</script>
</head>
<body data-page="">
<div class="mockbar" id="mockbar" role="note"></div>
<header>
  <a class="pk-home" id="pkhome" href="https://traverseplatforms.com/peak-desk-28d38d/home/" aria-label="Back to the Peak home screen" hidden><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>
  <a class="tv-home" id="tvhome" href="/home-bb5624/" aria-label="Back to the home screen" hidden><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>
  <a class="logo" href="./"><i aria-hidden="true" class="kit"><img src="icon.svg" alt="" width="24" height="24"></i>Dispatch<?= $name !== '' ? '<span class="lco">' . $e($name) . '</span>' : '' ?></a>
  <label class="ws<?= $auto ? '' : ' hide' ?>" title="Client workspace"><small>Workspace</small><select id="wsel" class="wsel" aria-label="Workspace"></select></label>
  <span class="hsp"></span>
<?php $hf = obData() . '/how-to-use.pdf'; if ($co !== 'traverse' && is_file($hf)): /* 12 Dec 2026: the app's how-to (assistant/outbox/howto/), in this app's data folder, served by howto.php to signed-in people. 13 Dec: Sixfold's and Surge's
   too (each its own guide); never Traverse's (Matthew: "Traverse doesn't need any since its all my stuff"). Surge has no auto/ folder, so its link is howto.php beside this page */ ?>  <a class="btn sm howto" id="howto" href="<?= $auto ? 'auto/' : '' ?>howto.php?v=<?= (string) @filemtime($hf) ?>" target="_blank" rel="noopener" title="How to use this app (PDF)" aria-label="How to use (PDF guide)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.5 5.2 8 4.5 4 4.5v13c4 0 6.5.7 8 2 1.5-1.3 4-2 8-2v-13c-4 0-6.5.7-8 2zM12 6.5v13"/></svg><span>How to use</span></a>
<?php endif; ?>  <span class="thm" role="group" aria-label="Theme"><button type="button" data-t="auto">Auto</button><button type="button" data-t="light">Light</button><button type="button" data-t="dark">Dark</button></span>
  <span class="who" id="who"><?php if (!$auto && $ob): ?><span>Matthew Sharpe<small>Owner</small></span><button type="button" class="btn sm ghost" id="sxout">Sign out</button><?php endif; ?></span>
</header>
<div class="navw"><nav class="tabs" id="nav" aria-label="Sections">
  <a href="#/sending" data-r="sending"<?= $ob ? '' : ' hidden' ?> title="Every email that goes out by itself now">Sending</a>
<?php if ($auto): ?>  <a href="#/automations" data-r="automations" title="Follow-up journeys: shadow only, nothing sends">Automations</a>
  <a href="#/approvals" data-r="approvals">Approvals <span class="nb" id="nbA"></span></a>
  <a href="#/blasts" data-r="blasts">Newsletters</a>
  <a href="#/results" data-r="results">Results</a>
  <a href="#/status" data-r="status">Status</a>
  <a href="#/settings" data-r="settings">Settings</a>
<?php endif; ?></nav></div>
<main id="view"><p class="soft">Loading…</p></main>
<div id="drbg" class="hide"></div>
<aside id="dr" class="hide" role="dialog" aria-modal="true" aria-labelledby="drt"></aside>
<div id="ed" class="hide" role="dialog" aria-modal="true" aria-label="Change the words"></div>
<div id="toast" role="status" aria-live="polite"></div>
<script>/* See through their eyes (13 Dec 2026, Matthew: "click on apps in their homepage so i can see what they see inside the apps"): the Peak home's
   See someone's home keeps the person in this tab (peakhome.viewas). Peak's Emails then shows their page only: no Sending tab, every call with
   X-View-As (the automations script), which the server honours on Matthew's own sign-in only and answers look only (auto/lib.php oaViewAs). */
(function(){var n="";try{n=sessionStorage.getItem("peakhome.viewas")||""}catch(e){}var d=document.documentElement;if(!n||d.dataset.co!=="peak")return;
d.dataset.ob="0";d.dataset.va="1";window.OA_VA=n;var s=document.querySelector('#nav [data-r=sending]');if(s)s.hidden=true;
var f=n.split(" ")[0],b=document.createElement("div");b.id="vabar";b.setAttribute("role","status");
b.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 12px;background:#23C5E2;color:#1F3D67;font:700 14px/1.3 Inter,system-ui,sans-serif";
var t=document.createElement("span");t.style.flex="1";t.textContent="Viewing "+n+"’s Member emails & texts — look only";b.appendChild(t);
var a=document.createElement("a");a.href="/peak-desk-28d38d/home/";a.textContent="Back to "+f+"’s home";a.style.cssText="color:#1F3D67;text-decoration:underline";b.appendChild(a);
var x=document.createElement("button");x.type="button";x.id="vaexit";x.textContent="Exit";x.style.cssText="min-height:36px;padding:0 14px;border-radius:999px;border:0;background:#1F3D67;color:#fff;font:700 14px Inter,system-ui,sans-serif;cursor:pointer";
x.addEventListener("click",function(){try{sessionStorage.removeItem("peakhome.viewas");sessionStorage.removeItem("peakhome.vaapp")}catch(e){}location.reload()});b.appendChild(x);
document.body.insertBefore(b,document.body.firstChild);document.title="Viewing "+n+" · Dispatch"})();</script>
<script src="jv-chat.js"></script>
<script src="sending.js?v=<?= $v ?>"></script>
<?php if ($auto): ?><script src="auto/app.js?v=<?= $v ?>"></script>
<?php endif; ?><script>/* the Home button: Peak's app goes back to the Peak home screen; the others to the Traverse home this tab came from */
(function(){var pk=document.getElementById("pkhome");if(document.documentElement.dataset.co==="peak"){pk.hidden=false;var t=document.getElementById("tvhome");if(t)t.hidden=true}else if(window.tvHomeShow)tvHomeShow()})();</script>
</body>
</html>
