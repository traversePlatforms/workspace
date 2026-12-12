<?php
/* Outbox automations: the page (29 Nov 2026). The screens of the approved mock (Automations list and drawer, the block editor, Approvals,
   Results, Settings), wired to real data through api.php. Served through PHP so the host's front server never keeps an old copy. */
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: SAMEORIGIN');
$v = substr(md5((string) @filemtime(__DIR__ . '/app.js') . (string) @filemtime(__DIR__ . '/app.css')), 0, 8);
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<title>Outbox automations</title>
<script>try{var t=localStorage.getItem("om-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}</script>
<link rel="stylesheet" href="app.css?v=<?= $v ?>">
<style>/* 11 Dec 2026: the Peak Home button, the same at the top left of every page a Peak home tile opens; shown on the Peak workspace only (app.js) */
/* peak-home-btn */
a.pk-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#1F3D67;color:#fff;border:1.5px solid #23C5E2;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}
a.pk-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
a.pk-home[href] span{display:inline;color:inherit;font:inherit}
a.pk-home[href]:hover{background:#2a5286;color:#fff;text-decoration:none}
a.pk-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #23C5E2}
a.pk-home[hidden]{display:none!important}
/* /peak-home-btn */
/* 12 Dec 2026: the Traverse homes' Home button (shared/tools/home-btn.mjs): on the other workspaces, only in a tab that came from a home (app.js) */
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
<body>
<div class="mockbar" role="note"><b>Shadow only: nothing sends.</b> Automations work out who they would email. Sending is switched off in this build and for every workspace.</div>
<header>
  <a class="pk-home" id="pkhome" href="https://traverseplatforms.com/peak-desk-28d38d/home/" aria-label="Back to the Peak home screen" hidden><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>
  <a class="tv-home" id="tvhome" href="/home-bb5624/" aria-label="Back to the home screen" hidden><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span></a>
  <a class="logo" href="../"><i aria-hidden="true"></i>Outbox</a>
  <label class="ws" title="Client workspace"><small>Workspace</small><select id="wsel" class="wsel" aria-label="Workspace"></select></label>
  <span class="hsp"></span>
  <a class="backob" id="obback" href="../" aria-label="Back to Outbox">&larr;<span class="lg"> Back to</span> Outbox</a>
  <span class="thm" role="group" aria-label="Theme"><button type="button" data-t="auto">Auto</button><button type="button" data-t="light">Light</button><button type="button" data-t="dark">Dark</button></span>
  <span class="who" id="who"></span>
</header>
<div class="navw"><nav class="tabs" id="nav" aria-label="Sections">
  <a href="#/automations" data-r="automations">Automations</a>
  <a href="#/approvals" data-r="approvals">Approvals <span class="nb" id="nbA"></span></a>
  <a href="#/blasts" data-r="blasts">Newsletters</a>
  <a href="#/results" data-r="results">Results</a>
  <a href="#/status" data-r="status">Status</a>
  <a href="#/settings" data-r="settings">Settings</a>
</nav></div>
<main id="view"><p class="soft">Loading…</p></main>
<div id="drbg" class="hide"></div>
<aside id="dr" class="hide" role="dialog" aria-modal="true" aria-labelledby="drt"></aside>
<div id="toast" role="status" aria-live="polite"></div>
<script src="../jv-chat.js?v=<?= $v ?>"></script>
<script src="app.js?v=<?= $v ?>"></script>
</body>
</html>
