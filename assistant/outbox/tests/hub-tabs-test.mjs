// The hub with the Outbox tab (2026-11-17): every tab opens, in order, with its Alt number, in headless Chrome. Each app's address is a
// stub page on a local test server (the real apps are not loaded), so this checks the hub itself: its tab list, frames and keys.
//   node assistant/outbox/tests/hub-tabs-test.mjs            (local copy of assistant/hub)
//   HUB_URL=https://traverseplatforms.com/hub-cc1f31de/ node ... (the live hub: only that the page parses and lists the tabs; it does not sign in)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HUB = path.resolve(HERE, '..', '..', 'hub');
const CHROME = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
const WANT = ['Base Camp', 'J.A.R.V.I.S.'];   /* 16 Dec: Home is called Base Camp */   /* 8 Dec: the Traverse home and J.A.R.V.I.S. only (the other tools are tiles on the Traverse home) */
let pass = 0, failN = 0; const ok = (c, w) => { if (c) pass++; else { failN++; console.log('FAIL:', w); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const live = process.env.HUB_URL || '';
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'hubt-')); let srv = null; const PORT = 8797;
if (!live) {
  fs.cpSync(HUB, path.join(R, 'hub-cc1f31de'), { recursive: true });
  fs.cpSync(path.resolve(HUB, '..', 'home'), path.join(R, 'home-bb5624'), { recursive: true });   /* 8 Dec: the real Traverse home, its tiles opening the stubs */
  for (const p of ['summit-de59ae83', 'a-e018bb82', 'a-e018bb82/jarvis', 'peak-desk-28d38d/home', 'prospects-47bfe6', 'posts-ab8c57', 'outbox-092b0f', 'stats-54b859']) { fs.mkdirSync(path.join(R, p), { recursive: true }); fs.writeFileSync(path.join(R, p, 'index.html'), '<!doctype html><title>stub ' + p + '</title><p>' + p); }
  fs.writeFileSync(path.join(R, 'index.html'), '<!doctype html><title>stub site</title>');
  srv = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', R], { stdio: 'ignore' }); await sleep(800);
}
const url = live || 'http://127.0.0.1:' + PORT + '/hub-cc1f31de/';
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hubchrome-'));
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9233', '--user-data-dir=' + prof, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let ws;
try {
  let ver = null; for (let i = 0; i < 40 && !ver; i++) { await sleep(250); try { ver = await (await fetch('http://127.0.0.1:9233/json/list')).json(); } catch {} }
  const pg = ver.find(t => t.type === 'page'); ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) { wait[d.id](d); delete wait[d.id]; } };
  const cdp = (method, params = {}) => new Promise(r => { const n = ++id; wait[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async e => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await cdp('Page.enable'); await cdp('Runtime.enable');
  const errs = []; ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.text); });
  await cdp('Page.navigate', { url }); await sleep(2500);
  const names = await ev('[...document.querySelectorAll(".tab")].map(t=>t.title)');
  ok(Array.isArray(names) && names.length === WANT.length, 'the hub lists ' + WANT.length + ' tabs (got ' + (names || []).length + ')');
  WANT.forEach((n, i) => ok((names || [])[i] === n + ' (Alt+' + (i + 1) + ')', 'tab ' + (i + 1) + ' is ' + n + ' with Alt+' + (i + 1)));
  ok(errs.length === 0, 'no script errors: ' + errs.join(' | '));
  ok(await ev('(()=>{const a=document.getElementById("writeoffs");return !!a && a.tagName==="BUTTON" && !a.getAttribute("href") && /Write-offs/.test(a.textContent)})()'), 'Write-offs is a button that opens it inside the J.A.R.V.I.S. tab (30 Nov)');
  if (!live) {
    await ev('document.getElementById("writeoffs").click()'); await sleep(700);
    const w = await ev('(()=>{const f=[...document.querySelectorAll("#frames iframe")].filter(x=>!x.hidden);return {n:f.length,src:f[0]&&f[0].getAttribute("src"),sel:document.querySelector(".tab[aria-selected=true]").title}})()');
    ok(w && w.n === 1 && /^\/a-e018bb82\/jarvis\/(\?writeoffs=1)?$/.test(w.src) && /^J\.A\.R\.V\.I\.S\./.test(w.sel), 'Write-offs shows the J.A.R.V.I.S. tab, which opens it (' + JSON.stringify(w) + ')');
  }
  if (!live) {
    for (let i = 0; i < WANT.length; i++) {
      await ev('document.querySelectorAll(".tab")[' + i + '].click()'); await sleep(700);
      const r = await ev('(()=>{const f=[...document.querySelectorAll("#frames iframe")].filter(x=>!x.hidden);let t="";try{t=f[0].contentDocument.title}catch(e){t="cross"}return {n:f.length,src:f[0]&&f[0].getAttribute("src"),t,sel:document.querySelector(".tab[aria-selected=true]").title}})()');
      ok(r && r.n === 1 && (/^stub /.test(r.t) || (WANT[i] === 'Base Camp' && r.t === 'Base Camp')) && r.sel.startsWith(WANT[i]), WANT[i] + ' opens in its frame (' + JSON.stringify(r) + ')');
    }
    await ev('document.dispatchEvent(new KeyboardEvent("keydown",{key:"2",altKey:true,bubbles:true}))'); await sleep(500);
    ok((await ev('document.querySelector(".tab[aria-selected=true]").title')).startsWith('J.A.R.V.I.S.'), 'Alt+2 opens J.A.R.V.I.S.');
    await ev('document.dispatchEvent(new KeyboardEvent("keydown",{key:"1",altKey:true,bubbles:true}))'); await sleep(500);
    ok((await ev('document.querySelector(".tab[aria-selected=true]").title')).startsWith('Base Camp'), 'Alt+1 opens Home');
    /* 8 Dec: a tile opens inside the Home frame; clicking Home again brings the frame back to the Traverse home */
    const hf = 'document.querySelector("#frames iframe[src=\'/home-bb5624/\']")';
    const tiles = await ev('(()=>{const d=' + hf + '.contentDocument;return [...d.querySelectorAll(".client,.tile")].map(a=>a.getAttribute("href"))})()');
    ok(JSON.stringify(tiles) === JSON.stringify(['traverse/', '/peak-desk-28d38d/home/?from=traverse', 'sixfold/', 'surge/', 'connections/', '/docs-6c1f4e/?c=personal']), 'the Traverse home lists four companies: Traverse, Peak, Sixfold, Surge (8 Dec evening), then Connections (12 Dec), then Personal documents (9 Dec); Websites moved to the Traverse page (10 Dec) (' + JSON.stringify(tiles) + ')');
    await ev(hf + '.contentDocument.querySelector("a.client[href=\'traverse/\']").click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/home-bb5624/traverse/', 'the Traverse card opens Traverse\'s own home in the frame');
    ok(await ev(hf + '.contentWindow.document.querySelector("a.jvgo[href=\'/a-e018bb82/jarvis/\']") !== null'), 'J.A.R.V.I.S.: the blue button on the Traverse home pages opens his J.A.R.V.I.S. app (9 Dec)');
    ok(JSON.stringify(await ev('(()=>{const d=' + hf + '.contentDocument;return [...d.querySelectorAll("section > .tiles > a.tile")].map(a=>a.getAttribute("href"))})()')) === JSON.stringify(['/prospects-47bfe6/', '/emails-e0c051/', '/posts-b7bd0e/', '/docs-6c1f4e/?c=traverse']), 'Traverse\'s home has its tools (Emails and Posts its own since 9 Dec) and Documents (9 Dec); Site stats and Website are cards since 12 Dec (the Field sales app group, 14 Dec, is a button)');
    await ev(hf + '.contentDocument.querySelector("[data-app=outbox]").click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/emails-e0c051/', 'a Traverse tile opens inside the Home frame');
    await ev('document.querySelectorAll(".tab")[0].click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/home-bb5624/', 'clicking Home again goes back to the Traverse home');
    await ev(hf + '.contentDocument.querySelector("a.client[href=\'sixfold/\']").click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/home-bb5624/sixfold/', 'the Sixfold card opens the Sixfold home in the frame');
    await ev(hf + '.contentDocument.querySelector("[data-app=posts]").click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/posts-ab8c57/', 'Sixfold Posts opens Sixfold\'s own post calendar (9 Dec: one per company)');
    await ev('document.querySelectorAll(".tab")[0].click()'); await sleep(900);
    await ev(hf + '.contentDocument.querySelector("a.client[href=\'surge/\']").click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/home-bb5624/surge/', 'the Surge card opens the Surge home in the frame');
    ok(await ev(hf + '.contentWindow.sessionStorage.getItem("tv.home")') === '/home-bb5624/surge/', 'the Surge home remembers itself for the apps\' Home button (12 Dec)');
    await ev(hf + '.contentDocument.querySelector("a.tv-home").click()'); await sleep(900);
    ok(await ev(hf + '.contentWindow.location.pathname') === '/home-bb5624/', 'the Home button goes back to the Traverse home, in the frame (12 Dec)');
    ok((await ev('document.querySelectorAll("#frames iframe").length')) === WANT.length, 'every opened tab stays loaded');
    /* 29 Nov: the bar's right-hand buttons were cut off below 1,506 px (eight tabs): all of it fits at 1440, and narrower it slides sideways */
    for (const [w, mobile] of [[1440, false], [820, true], [390, true]]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: 800, deviceScaleFactor: 1, mobile }); await sleep(400);
      const m = await ev('(()=>{const b=document.querySelector(".bar"),k=[...b.children],last=k[k.length-1];b.scrollLeft=1e6;const r=last.getBoundingClientRect();return {fits:b.scrollWidth<=b.clientWidth+1,right:Math.round(r.right),left:Math.round(r.left),w:innerWidth}})()');
      ok(m && m.right <= m.w + 1 && m.left >= 0 && (w < 1440 || m.fits), 'at ' + w + ' px the last button of the bar can be reached' + (w >= 1440 ? ' without sliding' : '') + ' (' + JSON.stringify(m) + ')');
    }
    await ev('localStorage.setItem("hub.tab","outbox")'); await cdp('Page.reload'); await sleep(2000);
    ok((await ev('document.querySelector(".tab[aria-selected=true]").title')).startsWith('Base Camp'), 'a remembered tab that no longer exists (outbox) opens Home');
  }
} finally { try { ws && ws.close(); } catch {} ch.kill(); if (srv) srv.kill(); }
console.log('\n' + pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
