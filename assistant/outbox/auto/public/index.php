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
</head>
<body>
<div class="mockbar" role="note"><b>Shadow only: nothing sends.</b> Automations work out who they would email. Sending is switched off in this build and for every workspace.</div>
<header>
  <a class="logo" href="../"><i aria-hidden="true"></i>Outbox</a>
  <label class="ws" title="Client workspace"><small>Workspace</small><select id="wsel" class="wsel" aria-label="Workspace"></select></label>
  <span class="hsp"></span>
  <a class="backob pk" id="pkhome" href="https://traverseplatforms.com/peak-desk-28d38d/home/" aria-label="Back to the Peak home screen" hidden>&lsaquo; Peak<span class="lg"> home</span></a>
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
