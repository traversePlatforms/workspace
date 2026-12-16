#!/usr/bin/env node
/* Post calendar, the page in a real browser (2026-10-31): headless Chrome at phone size against a throwaway site (php -S), no Meta at all
 * (no runner here). Signs in, switches clients, opens a post, previews, approves, requests changes, and saves screenshots.
 *   node traverse/post-calendar/test/pc-ui-test.mjs [screenshot-folder] */
import { spawn, execFile } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { deflateSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, '..'); const SHOTS = process.argv[2] || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, failN = 0; const ok = (c, m) => { if (c) pass++; else { failN++; console.log('  FAIL ' + m); } };
function png(w, h, rgb) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let i = 0; i < w; i++) { row[1 + i * 3] = rgb[0]; row[2 + i * 3] = rgb[1]; row[3 + i * 3] = rgb[2]; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}
const T = mkdtempSync(join(tmpdir(), 'pcui-')); const SITE = join(T, 'site'); const PUB = 'posts-test';
mkdirSync(join(SITE, 'public_html', PUB, 'media'), { recursive: true });
for (const f of ['index.html', 'manifest.json', 'sw.js', 'icon-192.png', 'apple-touch-icon.png']) cpSync(join(ROOT, 'app', f), join(SITE, 'public_html', PUB, f));
cpSync(join(ROOT, 'app', 'api'), join(SITE, 'public_html', PUB, 'api'), { recursive: true });
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
/* J.A.R.V.I.S. (2026-11-21): the chat, as deploy.sh places it */
cpSync(join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv-chat.js'), join(SITE, 'public_html', PUB, 'jv-chat.js')); cpSync(join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
mkdirSync(join(SITE, 'post-calendar-data', 'private'), { recursive: true });
const port = 20000 + Math.floor(Math.random() * 2000), ORIGIN = 'http://127.0.0.1:' + port;
/* a LinkedIn stand-in that counts every request (2026-11-18): opening pages must not reach it; only Connect does */
const lihits = [];
const lisrv = http.createServer((req, res) => { const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), path = u.pathname.replace(/^\/+/, ''); lihits.push(req.method + ' ' + path);
  const send = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (path === 'oauth/authorization') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<p>stand-in LinkedIn consent</p>'); }
  if (path === 'oauth/accessToken') return send({ access_token: 'LI-AT-UI', expires_in: 5184000, refresh_token: 'LI-RT-UI', refresh_token_expires_in: 31536000, scope: 'r_basicprofile,r_organization_social,rw_organization_admin,w_organization_social' });
  if (path === 'v2/me') return send({ localizedFirstName: 'Matt', localizedLastName: 'Sharpe' });
  if (path === 'rest/organizationAcls') return send({ elements: [{ organization: 'urn:li:organization:111', role: 'ADMINISTRATOR', state: 'APPROVED' }] });
  if (path === 'rest/organizations/111') return send({ localizedName: 'Surge Inc' });
  res.writeHead(404); res.end('{}');
}); });
await new Promise((r) => lisrv.listen(0, '127.0.0.1', r)); const LIBASE = 'http://127.0.0.1:' + lisrv.address().port + '/';
writeFileSync(join(SITE, 'post-calendar-data', 'private', 'linkedin-app.json'), JSON.stringify({ client_id: 'LI-CLIENT', client_secret: 'LI-SECRET' }));
const env = { ...process.env, PC_SITE: SITE, PC_PUBLIC: PUB, PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/', PC_LI_API: LIBASE + 'rest/', PC_LI_OAUTH: LIBASE + 'oauth/' };
const php = spawn('php', ['-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const runPhp = (args) => new Promise((r) => execFile('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...args], { env }, (e, so) => r(so)));
for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
const ADMIN = (await runPhp(['addaccount', 'Matthew Sharpe', 'admin', '--code-only'])).trim();
const EDITOR = (await runPhp(['addaccount', 'Claude drafts', 'editor', '--code-only'])).trim();
const JEN = (await runPhp(['addaccount', 'Jen Test', 'client', '--clients', 'sixfold', '--code-only'])).trim();   /* a client's own approver (2026-11-16) */
/* two drafts per client through the API as the editor */
let ck = ''; const call = async (a, b) => { const o = { method: b ? 'POST' : 'GET', headers: { Cookie: ck } }; if (b instanceof FormData) { o.body = b; o.headers['X-PC'] = '1'; } else if (b) { o.body = JSON.stringify(b); o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; } const r = await fetch(ORIGIN + '/' + PUB + '/api/cal.php?action=' + a, o); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; return r.json(); };
await call('signin', { code: EDITOR });
const up = (id, buf) => { const fd = new FormData(); fd.append('id', id); fd.append('file', new Blob([buf], { type: 'image/png' }), 'p.png'); return call('upload', fd); };
const s1 = await call('create', { client: 'sixfold', fb: 'Leave the plugs where they fall.\n\nAfter we aerate you will see little cores of soil all over the lawn.', ig: 'Leave the plugs where they fall.\n\n#lawnaeration', targets: ['fb', 'ig'], date: '2027-11-09', time: '15:00', note: '' });
await up(s1.id, png(1080, 1350, [47, 93, 44]));
const s2 = await call('create', { client: 'sixfold', type: 'photoset', album: 'Saturday jobs', fb: 'This week on the job.', ig: 'This week on the job.', targets: ['fb', 'ig'], date: '2027-11-13', time: '14:00' });
await up(s2.id, png(1080, 1350, [76, 122, 63])); await up(s2.id, png(1080, 1080, [228, 112, 58]));
const g1 = await call('create', { client: 'surge', fb: 'Building a sales team is its own job.', targets: ['fb'], date: '2027-11-11', time: '15:00', note: "NEEDS MATTHEW'S REVIEW: loaded from a draft." });
await up(g1.id, png(1080, 1350, [20, 20, 20]));
await runPhp(['hold', 'surge', 'fb,ig', 'Matthew 18 Nov: Surge Facebook on hold']);   /* as it is live */

/* ---- Chrome ---- */
const prof = mkdtempSync(join(tmpdir(), 'pcui-chrome-')); const dport = 9600 + Math.floor(Math.random() * 300);
const chrome = spawn(process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'), ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + dport, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
let tg; for (let i = 0; i < 40 && !tg; i++) { await sleep(250); try { tg = (await (await fetch('http://127.0.0.1:' + dport + '/json')).json()).find((x) => x.type === 'page'); } catch {} }
const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let mid = 0; const pend = new Map(); const errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Page.fileChooserOpened') chooser = m.params; };
let chooser = null;   /* 19 Nov: a file picker the page opened, answered with test files */
const pickFiles = async (sel, paths) => { chooser = null; await send('Runtime.evaluate', { expression: '(' + sel + ').click()', userGesture: true });   /* a file picker needs a tap, not a script */
  for (let i = 0; i < 40 && !chooser; i++) await sleep(50); if (!chooser) return false; await send('DOM.setFileInputFiles', { files: paths, backendNodeId: chooser.backendNodeId }); return true; };
const send = (m, p = {}) => new Promise((res) => { const i = ++mid; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const js = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) { errors.push(r.exceptionDetails.exception?.description || r.exceptionDetails.text); } return r.result?.value; };
const shot = async (name) => { if (!SHOTS) return; const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); mkdirSync(SHOTS, { recursive: true }); writeFileSync(join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64')); };
const click = (sel) => js(`(function(){var e=${sel};if(!e)return false;e.click();return true})()`);
const byText = (t) => `[].find.call(document.querySelectorAll('button'),function(b){return b.textContent.trim().indexOf(${JSON.stringify(t)})===0&&b.offsetParent!==null})`;
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/' }); await sleep(1200);
ok(await js(`!document.getElementById('signin').hidden`), 'opens on the sign-in');
await shot('01-signin');
await js(`document.getElementById('code').value=${JSON.stringify(ADMIN)};document.getElementById('sf').requestSubmit()`); await sleep(1000);
ok(await js(`document.getElementById('app').hidden===false`), 'signed in');
/* J.A.R.V.I.S. (2026-11-21): the blue button, the chat window full screen on a phone, a message sent and shown */
ok(await js(`!!document.getElementById('jvfab') && getComputedStyle(document.getElementById('jvfab')).position==='fixed'`), 'J.A.R.V.I.S.: the chat button is on the page');
await click(`document.getElementById('jvfab')`); await sleep(500);
ok(await js(`(function(){var w=document.querySelector('.jvchat');if(!w)return false;var r=w.getBoundingClientRect();return r.width>=389&&r.top<=1&&w.textContent.indexOf('J.A.R.V.I.S. at your service')>=0})()`), 'J.A.R.V.I.S.: opens full screen on a phone with the greeting');
ok(await js(`(function(){var w=document.querySelector('.jvchat');return getComputedStyle(w).backgroundColor==='rgb(3, 6, 12)'&&!!w.querySelector('.jvhd .jvorb')&&/Marketing Calendar/.test(w.querySelector('.jvstt').textContent)})()`), "J.A.R.V.I.S.: his own look (always dark, the globe), the app's name on the status line");   /* 14 Dec: Matthew's look */
/* 14 Dec 2026 (build jv-chips-brief): the quick buttons for an approver in an empty conversation, 44 px, a fill button only starts the message */
ok(await js(`(function(){var b=[].slice.call(document.querySelectorAll('.jvbody .jvchipsb .jvchip'));return b.length>=3&&b[0].textContent==='What’s waiting on me?'&&b.every(function(x){return x.getBoundingClientRect().height>=44})})()`), 'J.A.R.V.I.S.: quick buttons in the empty conversation (an approver: What’s waiting on me?, Draft a post, Move a post), 44 px tall');
await click(`[].find.call(document.querySelectorAll('.jvchipsb .jvchip'),function(b){return b.classList.contains('fill')})`); await sleep(150);
ok(await js(`document.querySelector('.jvbar textarea').value==='Draft a post about ' && !document.querySelector('.jvmsg.me')`), 'J.A.R.V.I.S.: a fill button puts the start of the message in the box, nothing sent');
await shot('19-jarvis-chips');
await js(`(function(){var t=document.querySelector('.jvbar textarea');t.value='Matthew test message for the chat';t.dispatchEvent(new Event('input'))})()`); await click(`document.querySelector('.jvsend')`); await sleep(900);
ok(await js(`(function(){var r=document.querySelector('.jvchat > .jvchips');return !!r&&!r.hidden&&r.querySelectorAll('.jvchip').length>=3&&r.getBoundingClientRect().bottom<=document.querySelector('.jvbar').getBoundingClientRect().top+1})()`), 'J.A.R.V.I.S.: once a conversation is on, the quick buttons sit in a row above the input');
await click(`[].find.call(document.querySelectorAll('.jvchat > .jvchips .jvchip'),function(b){return b.textContent==='What’s waiting on me?'})`); await sleep(900);
ok(await js(`[].some.call(document.querySelectorAll('.jvmsg.me'),function(m){return m.querySelector('.jvtxt').textContent==='What’s waiting on me?'})`), 'J.A.R.V.I.S.: a quick button sends its words exactly as if typed');
ok(await js(`[].some.call(document.querySelectorAll('.jvmsg.me'),function(m){return m.textContent.indexOf('Matthew test message')>=0}) && document.querySelector('.jvwork')!==null`), 'J.A.R.V.I.S.: the message shows on the right, with the waiting line');
await shot('20-jarvis-chat');
await click(`document.querySelector('.jvx')`); await sleep(200); ok(await js(`!document.querySelector('.jvchat') && !!document.getElementById('jvfab')`), 'J.A.R.V.I.S.: closes back to the button');
/* 11 Dec (Matthew: "make sure each tab in the homepage has a button to bring them back to the home page ... in the same spot"): opened from the
   Peak home (?from=peak) on Peak's calendar, the shared Peak Home button is the first thing at the top left of the bar; no other client shows it */
await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/?from=peak' }); await sleep(1200);
if (await js(`[].some.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Peak Pickleball'})`)) {
  await click(`document.getElementById('pick')`); await sleep(200); await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Peak Pickleball'})`); await sleep(800);
  ok(await js(`(function(){var a=document.getElementById('pkhome');if(!a||!a.offsetParent)return false;var r=a.getBoundingClientRect(),b=document.querySelector('.bar');return b.firstElementChild===a&&a.className==='pk-home'&&a.textContent.trim()==='Home'&&!!a.querySelector('svg')&&r.height>=44&&r.left<=20&&getComputedStyle(a).backgroundColor==='rgb(31, 61, 103)'&&document.documentElement.scrollWidth<=390})()`), 'from the Peak home, Peak’s calendar: the Peak Home button (house, Home, 44px) at the top left of the bar, nothing off the side');
  await shot('21-peak-home-button');
} else ok(await js(`document.getElementById('pkhome').hidden`), 'no Peak client here: the Peak Home button stays hidden');
await click(`document.getElementById('pick')`); await sleep(200); await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Sixfold 365'})`); await sleep(800);
ok(await js(`!document.getElementById('pkhome').offsetParent`), 'another client (Sixfold), even after opening from Peak: no Peak Home button');
await click(`document.getElementById('pick')`); await sleep(200);
await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Sixfold 365'})`); await sleep(800);
ok(await js(`document.querySelector('.band h1').textContent.indexOf('Sixfold 365')>=0`), 'Sixfold 365 lane');
ok(await js(`document.querySelectorAll('.card').length===2 && document.body.textContent.indexOf('Building a sales team')<0`), 'only Sixfold posts on the Sixfold lane');
ok(await js(`document.querySelectorAll('.open').length>0`), 'open default slots shown');
ok(await js(`document.documentElement.scrollWidth<=390`), 'no sideways scroll at phone width');
await shot('02-sixfold-lane');
await click(`document.querySelector('.card')`); await sleep(500);
ok(await js(`!!document.getElementById('approve')`), 'a ready draft shows Approve');
ok(await js(`document.getElementById('approve').textContent.indexOf('Tue, Nov 9')>=0 && document.getElementById('approve').textContent.indexOf('MST')>=0`), 'Approve says the Mountain time');
ok(await js(`!!document.querySelector('#pv .pv img') && document.querySelector('#pv').textContent.indexOf('Leave the plugs')>=0`), 'Facebook preview shows picture and caption');
await shot('03-post');
await click(`document.querySelector('[data-pv="ig"]')`); await sleep(150);
ok(await js(`document.querySelector('#pv').textContent.indexOf('365aeration')>=0`), 'Instagram preview shows @365aeration');
await js(`document.getElementById('pv').scrollIntoView()`); await shot('04-preview-ig');
await js(`document.querySelector('.sheet').scrollTop=0`);
await click(`document.getElementById('approve')`); await sleep(700);
ok(await js(`document.querySelector('.good') && document.querySelector('.good').textContent.indexOf('Approved')>=0`), 'tapping Approve approves it (who and when shown)');
await shot('05-approved');
await js(`var t=document.getElementById('ffb');t.value=t.value+' Edited.';t.dispatchEvent(new Event('input',{bubbles:true}))`); await sleep(100);
ok(await js(`!document.getElementById('savebar').hidden && document.getElementById('save').textContent.indexOf('drops the approval')>=0`), 'editing an approved post warns that saving drops the approval');
ok(await js(`(function(){var a=document.getElementById('jvfab').getBoundingClientRect(),b=document.getElementById('save').getBoundingClientRect();return a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom})()`), 'J.A.R.V.I.S.: on a phone the chat button does not sit on the Save button (29 Nov)');
await js(`window.confirm=function(){return true}`);
await click(`document.getElementById('save')`); await sleep(700);
ok(await js(`document.querySelector('.sheethead .pill').textContent==='Draft' && !!document.getElementById('approve')`), 'saved: back to draft, Approve offered again');
await js(`document.getElementById('rq').value='Crop tighter.'`); await click(`document.getElementById('rqgo')`); await sleep(700);
ok(await js(`document.querySelector('.req') && document.querySelector('.req').textContent.indexOf('Crop tighter.')>=0 && !document.getElementById('approve')`), 'change request shown; no Approve while it is open');
await shot('06-changes');
await click(`document.getElementById('back')`); await sleep(700);
ok(await js(`document.body.textContent.indexOf('Needs attention')>=0`), 'requested post listed under Needs attention');
await click(`[].find.call(document.querySelectorAll('.card'),function(c){return c.textContent.indexOf('Photo set')>=0})`); await sleep(500);
ok(await js(`document.querySelectorAll('.pic').length===2 && !document.getElementById('falbum') && document.getElementById('sheet').innerText.toLowerCase().indexOf('album')<0`), 'photo set: two pictures, no album name asked for');
await shot('07-photoset');
/* a picture full size (2026-11-03) */
await click(`document.querySelectorAll('.pic img')[1]`); await sleep(300);
ok(await js(`!!document.querySelector('.zoom') && document.querySelector('.zoom .zc').textContent==='2 of 2' && document.querySelector('.zoom img').src===document.querySelectorAll('.pic img')[1].src`), 'tapping a picture opens it full size (2 of 2)');
ok(await js(`(function(){var r=document.querySelector('.zoom').getBoundingClientRect();return r.width>=380&&r.height>=700})()`), 'full size covers the screen');
await shot('07b-zoom');
await click(`document.querySelector('.zoom .zn')`); await sleep(200);
ok(await js(`document.querySelector('.zoom .zc').textContent==='1 of 2'`), 'next steps round to picture 1');
await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})) || true`); await sleep(200);
ok(await js(`!document.querySelector('.zoom') && !document.getElementById('sheet').hidden`), 'Escape closes the picture, the post stays open');
await click(`document.querySelector('#pv img')`); await sleep(300);
ok(await js(`!!document.querySelector('.zoom') && document.querySelector('.zoom .zc').textContent.indexOf('of 2')>0`), 'a preview picture opens full size too');
await click(`document.querySelector('.zoom .zx')`); await sleep(200);
ok(await js(`!document.querySelector('.zoom')`), 'the X closes it');
await click(`document.getElementById('back')`); await sleep(500);
await click(`document.getElementById('pick')`); await sleep(200);
await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Surge'})`); await sleep(800);
ok(await js(`document.querySelectorAll('.card').length===1 && document.body.textContent.indexOf('Leave the plugs')<0 && document.body.textContent.indexOf('Needs review')>=0`), 'Surge lane: only Surge, marked needs review');
ok(await js(`getComputedStyle(document.documentElement).getPropertyValue('--client').trim()==='#111111'`), 'Surge lane in Surge colour');
await shot('08-surge-lane');
await click(`document.getElementById('pick')`); await sleep(200);
await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent.indexOf('All clients')===0})`); await sleep(700);
ok(await js(`document.querySelectorAll('.ovc').length===2 && document.querySelectorAll('.card').length===0`), 'overview: counts only');
await shot('09-overview');
/* the way back to the client list (2026-10-31): a "‹ All clients" control on every client view, and the phone's Back */
const onList = `document.querySelectorAll('.ovc').length===2 && !document.getElementById('toall')`;
for (const width of [390, 1280]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 800, deviceScaleFactor: width === 390 ? 2 : 1, mobile: width === 390 });
  await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/' }); await sleep(1200);   /* remembers the last client opened */
  await click(`[].find.call(document.querySelectorAll('.ovc'),function(b){return b.textContent.indexOf('Sixfold 365')===0})`); await sleep(800);
  const r = await js(`(function(){var b=document.getElementById('toall');if(!b)return null;var r=b.getBoundingClientRect();return {top:r.top,vis:r.width>0&&r.height>=40,text:b.textContent}})()`);
  ok(r && r.vis && r.top < 140 && /All clients/.test(r.text), width + ' px: "All clients" at the top of the client view, 44 px tall');
  /* 12 Dec 2026: How to use in the bar, no menu opened, 40 px or more, inside the screen, opening the guide */
  const hb = await js(`(function(){var a=document.getElementById('howtobar');if(!a||!a.offsetParent)return null;var r=a.getBoundingClientRect();return {w:r.width,h:r.height,r:r.right,l:r.left,words:!!a.querySelector('span').offsetParent,bar:!!a.closest('.bar'),href:a.getAttribute('href'),lab:a.getAttribute('aria-label')}})()`);
  ok(hb && hb.bar && hb.w >= 40 && hb.h >= 40 && hb.l >= 0 && hb.r <= width && hb.lab && /action=howto$/.test(hb.href) && (width === 390 ? !hb.words : hb.words), width + ' px: How to use is in the bar without opening the menu ' + JSON.stringify(hb));
  ok(await js(`document.documentElement.scrollWidth<=${width}`), width + ' px: no sideways scroll');
  await shot('10-back-' + width);
  await click(`document.getElementById('toall')`); await sleep(700);
  ok(await js(onList), width + ' px: "All clients" opens the client list');
  await click(`[].find.call(document.querySelectorAll('.ovc'),function(b){return b.textContent.indexOf('Sixfold 365')===0})`); await sleep(700);
  await click(`document.querySelector('.card')`); await sleep(500);
  ok(await js(`!document.getElementById('sheet').hidden`), width + ' px: post open');
  await js(`history.back()`); await sleep(800);
  ok(await js(`document.getElementById('sheet').hidden && !!document.getElementById('toall') && document.querySelector('.band h1').textContent.indexOf('Sixfold 365')>=0`), width + ' px: Back closes the post, back on Sixfold 365');
  await js(`history.back()`); await sleep(800);
  ok(await js(onList), width + ' px: Back again reaches the client list');
}
/* a fresh open lands on the remembered client, and Back still reaches the list */
await click(`[].find.call(document.querySelectorAll('.ovc'),function(b){return b.textContent.indexOf('Surge')===0})`); await sleep(700);
await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/' }); await sleep(1200);
ok(await js(`!!document.getElementById('toall') && document.querySelector('.band h1').textContent.indexOf('Surge')>=0`), 'reopened: lands on the remembered client (Surge)');
await js(`history.back()`); await sleep(800);
ok(await js(onList), 'reopened: Back reaches the client list');
/* LinkedIn for Surge (2026-11-18): Connect in Surge's client setup for Matthew; the LinkedIn target and fields on Surge posts; the hold */
{
  const hits0 = lihits.length;
  await click(`document.getElementById('pick')`); await sleep(200);
  await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Manage clients'})`); await sleep(500);
  ok(await js(`[].some.call(document.querySelectorAll('.cl small'),function(x){return x.textContent==='LinkedIn: Not connected'}) && [].some.call(document.querySelectorAll('.cl small'),function(x){return x.textContent==='On hold: Facebook and Instagram'})`), 'Clients: Surge shows "LinkedIn: Not connected" and its hold');
  await click(`document.querySelector('[data-ed="sixfold"]')`); await sleep(500);
  ok(await js(`!document.getElementById('libox') && document.getElementById('sheet').textContent.indexOf('Connect LinkedIn')<0`), 'Sixfold\'s setup: no LinkedIn at all');
  await click(`document.getElementById('fback')`); await sleep(400);
  await click(`document.querySelector('[data-ed="surge"]')`); await sleep(600);
  ok(await js(`!!document.getElementById('liconnect') && document.getElementById('liconnect').textContent==='Connect LinkedIn' && document.getElementById('lisum').textContent==='Not connected'`), 'Surge\'s setup (Matthew): "Connect LinkedIn", status "Not connected"');
  ok(await js(`document.getElementById('sheet').textContent.indexOf('On hold: Facebook and Instagram')>=0`), 'Surge\'s setup shows the Facebook/Instagram hold');
  await shot('14-surge-linkedin-setup');
  ok(lihits.length === hits0, 'opening the calendar, the client list and Surge\'s setup sent nothing to LinkedIn');
  /* Connect: a new tab at LinkedIn's authorization page */
  { /* a real tap (a trusted mouse event), as on the phone: the new tab opens inside the tap, so no pop-up blocker */
    await js(`document.getElementById('liconnect').scrollIntoView({block:'center'})`); await sleep(200);
    const b = await js(`(function(){var r=document.getElementById('liconnect').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
    await sleep(1500); }
  ok(await js(`location.pathname`) === '/' + PUB + '/', 'the calendar stays where it was');
  const tabs = await (await fetch('http://127.0.0.1:' + dport + '/json')).json();
  const liTab = tabs.find((x) => x.type === 'page' && x.url.indexOf(LIBASE + 'oauth/authorization?') === 0);
  ok(!!liTab && /client_id=LI-CLIENT/.test(liTab.url) && /redirect_uri=/.test(liTab.url) && /w_organization_social/.test(liTab.url) && lihits.slice(hits0).filter((x) => !/favicon/.test(x)).join() === 'GET oauth/authorization', 'Connect LinkedIn opens LinkedIn\'s authorization page in a new tab (the only LinkedIn request)');
  /* LinkedIn's answer, as Matthew's browser would bring it back (his cookie), then pick the Page */
  const st = liTab && new URL(liTab.url).searchParams.get('state');
  const cookies = (await send('Network.getAllCookies')) || {}; const pc = (cookies.cookies || []).find((x) => x.name === 'postcal');
  const back = await fetch(ORIGIN + '/' + PUB + '/api/linkedin-oauth.php?code=GOOD&state=' + st, { headers: { Cookie: 'postcal=' + (pc ? pc.value : '') } }); const bh = await back.text();
  ok(back.status === 200 && /LinkedIn connected/.test(bh) && !/LI-AT-UI|LI-RT-UI|LI-SECRET/.test(bh), 'the return page: connected, no token');
  await js(`window.dispatchEvent(new Event('focus'))`); await sleep(700);
  ok(await js(`document.getElementById('lisum').textContent==='Connected as Matt Sharpe \\u00b7 pick the Page' && !!document.querySelector('[data-lio="111"]')`), 'back on the calendar: "Connected as Matt Sharpe · pick the Page", Surge Inc offered');
  await click(`document.querySelector('[data-lio="111"]')`); await sleep(700);
  ok(await js(`document.getElementById('lisum').textContent==='Connected as Matt Sharpe \\u00b7 Surge Inc' && document.getElementById('liconnect').textContent==='Connect LinkedIn again' && !!document.getElementById('lidisc')`), 'Surge Inc picked: "Connected as Matt Sharpe · Surge Inc"');
  await shot('15-surge-linkedin-connected');
  await js(`location.reload()`); await sleep(1500);
  /* a Surge post: LinkedIn target, its words, first comment, preview; Facebook on hold */
  await click(`document.getElementById('pick')`); await sleep(200);
  await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Surge'})`); await sleep(800);
  ok(await js(`document.querySelector('.band .where').textContent.indexOf('LinkedIn: Surge Inc')>=0 && document.querySelector('.band .where').textContent.indexOf('(on hold)')>=0`), 'Surge lane: "LinkedIn: Surge Inc", Facebook on hold');
  await click(`document.querySelector('.card')`); await sleep(500);
  ok(await js(`!!document.querySelector('[data-t="li"]') && document.querySelector('[data-t="fb"]').textContent==='Facebook (on hold)' && document.getElementById('sheet').textContent.indexOf('Facebook is on hold for Surge')>=0`), 'Surge post: a LinkedIn button; Facebook marked on hold and listed as the reason it cannot be approved');
  await click(`document.querySelector('[data-t="fb"]')`); await sleep(200);
  await click(`document.querySelector('[data-t="li"]')`); await sleep(300);
  ok(await js(`!!document.getElementById('fli') && !!document.getElementById('flic') && document.querySelector('[data-t="fb"]').disabled`), 'LinkedIn ticked: the LinkedIn post and first comment boxes appear; held Facebook can no longer be ticked');
  await js(`(function(){var t=document.getElementById('fli');t.value='Building a sales team (part 1). See https://x.test';t.dispatchEvent(new Event('input',{bubbles:true}))})()`); await sleep(150);
  ok(await js(`/^52 \\/ 3,000 \\(a link: move it to the first comment\\)$/.test(document.getElementById('lic').textContent)`), 'the count uses LinkedIn\'s escaping and flags a link');
  await click(`document.getElementById('copyli')`); await sleep(150);
  await js(`(function(){var t=document.getElementById('flic');t.value='More: https://surgeftw.com/';t.dispatchEvent(new Event('input',{bubbles:true}))})()`); await sleep(150);
  await click(`document.querySelector('[data-pv="li"]')`); await sleep(200);
  ok(await js(`document.getElementById('pv').textContent.indexOf('Surge Inc')>=0 && document.getElementById('pv').textContent.indexOf('Building a sales team is its own job.')>=0 && !!document.querySelector('#pv a[href="https://surgeftw.com/"]')`), 'LinkedIn preview: as Surge Inc, the words, the first comment with its link');
  await js(`window.confirm=function(){return true}`); await click(`document.getElementById('save')`); await sleep(800);
  ok(await js(`!!document.getElementById('approve') && document.getElementById('approve').nextElementSibling.textContent.indexOf('Goes to LinkedIn as shown')>=0`), 'saved: LinkedIn only, ready to approve ("Goes to LinkedIn")');
  await shot('16-surge-linkedin-post');
  await click(`document.getElementById('back')`); await sleep(600);
  ok(lihits.filter((x) => x.indexOf('rest/posts') >= 0 || x.indexOf('images') >= 0).length === 0, 'nothing posted to LinkedIn from the page (only the runner posts)');
  /* the editor: no client setup, so no Connect */
  await click(`document.getElementById('pick')`); await sleep(200);
  await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Sign out'})`); await sleep(700);
  await js(`document.getElementById('code').value=${JSON.stringify(EDITOR)};document.getElementById('sf').requestSubmit()`); await sleep(1200);
  await click(`document.getElementById('pick')`); await sleep(200);
  ok(await js(`[].every.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent!=='Manage clients'}) && document.body.innerText.indexOf('Connect LinkedIn')<0`), 'the editor\'s menu: no Manage clients, no Connect LinkedIn');
  await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Sign out'})`); await sleep(700);
  await js(`document.getElementById('code').value=${JSON.stringify(ADMIN)};document.getElementById('sf').requestSubmit()`); await sleep(1200);
}
/* a Sixfold-only sign-in (2026-11-16): straight to Sixfold 365, no client switcher, no client setup, Approve, and its posting days */
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await click(`document.getElementById('pick')`); await sleep(200);
await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Sign out'})`); await sleep(700);
ok(await js(`!document.getElementById('signin').hidden`), 'signed out');
await js(`document.getElementById('code').value=${JSON.stringify(JEN)};document.getElementById('sf').requestSubmit()`); await sleep(1200);
ok(await js(`!!document.querySelector('.band h1') && document.querySelector('.band h1').textContent.indexOf('Sixfold 365')>=0 && !document.getElementById('toall')`), 'client sign-in: opens on Sixfold 365 (remembered Surge ignored), no "All clients"');
await click(`document.getElementById('jvfab')`); await sleep(700);
ok(await js(`!!document.querySelector('.jvchat') && document.querySelector('.jvchat').textContent.indexOf('Matthew test message')<0`), "J.A.R.V.I.S.: Jen's chat never shows Matthew's conversation");
await click(`document.querySelector('.jvx')`); await sleep(200);
{ const t = await js(`document.body.textContent`); const i = t.indexOf('Surge'); ok(t.indexOf('Building a sales team') < 0 && i < 0, 'client sign-in: no Surge anywhere on the page' + (i >= 0 ? ' (found: ...' + t.slice(Math.max(0, i - 60), i + 40) + ')' : '')); ok((await js(`document.body.innerText`)).indexOf('LinkedIn') < 0, 'client sign-in: no LinkedIn anywhere on the page'); }
await click(`document.getElementById('pick')`); await sleep(200);
ok(await js(`(function(){var t=[].map.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent});return t.indexOf('Posting days')>=0 && t.indexOf('Manage clients')<0 && !t.some(function(x){return /All clients|Surge|Sixfold/.test(x)})})()`), 'menu: Posting days, no client list, no Manage clients');
await shot('11-client-menu');
await click(`[].find.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Posting days'})`); await sleep(400);
ok(await js(`document.querySelectorAll('.slotrow').length===3 && !document.getElementById('cp') && !document.getElementById('ct') && !document.getElementById('cn')`), 'posting days: the three slots, no Page, token or name fields');
await shot('12-client-days');
await js(`(function(){var s=document.querySelector('[data-sd="0"]');s.value='1';s.dispatchEvent(new Event('change'))})()`);
await click(`document.getElementById('dsave')`); await sleep(900);
ok(await js(`document.getElementById('sheet').hidden && [].some.call(document.querySelectorAll('.open'),function(o){return o.textContent.indexOf('Mon')>=0})`), 'saved: the calendar offers Monday now');
await click(`[].find.call(document.querySelectorAll('.card'),function(c){return c.textContent.indexOf('Photo set')<0})`); await sleep(500);
ok(await js(`!!document.querySelector('.req') || !!document.getElementById('approve') || !!document.getElementById('withdraw')`), 'her post sheet offers the approver\'s buttons');
ok(await js(`document.body.textContent.indexOf('Only his sign-in')<0 && document.body.textContent.indexOf('Ready for Matthew')<0`), 'no "Matthew only" wording');
ok(await js(`/\\.mov/.test(document.getElementById('file').accept) && document.body.textContent.indexOf('Phone videos: record in 1080p, under 90 seconds')>=0`), 'a single post takes a phone video (.mov too) and says how to record it');
await shot('13-client-post');

/* Change photo on a designed card, and photos on a change request (2026-11-19), as Jen on a phone */
{
  const sharp = createRequire(join(ROOT, '..', '..', 'node_modules', 'x.js'))('sharp');
  const { composeCard } = await import(pathToFileURL(join(ROOT, 'tools', 'pc.mjs')).href);
  /* a layer with see-through parts (a cream panel and a gold bar on nothing), a photo with detail (a gradient), as JPEG like a phone's */
  const LAYER = await sharp({ create: { width: 1080, height: 1350, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: { create: { width: 900, height: 300, channels: 4, background: { r: 255, g: 248, b: 236, alpha: 1 } } }, left: 90, top: 700 }, { input: { create: { width: 400, height: 40, channels: 4, background: { r: 242, g: 193, b: 78, alpha: 0.8 } } }, left: 90, top: 300 }]).png().toBuffer();
  const grad = Buffer.alloc(1600 * 1200 * 3); for (let y = 0; y < 1200; y++) for (let x = 0; x < 1600; x++) { const o = (y * 1600 + x) * 3; grad[o] = x * 255 / 1600; grad[o + 1] = y * 255 / 1200; grad[o + 2] = (x + y) % 256; }
  const PHOTO = join(T, 'phone-photo.jpg'); await sharp(grad, { raw: { width: 1600, height: 1200, channels: 3 } }).jpeg({ quality: 92 }).toFile(PHOTO);
  const recipe = { tpl: 'sixfold-card', title: 'UI card', src: 'test', w: 1080, h: 1350, box: [0, 0, 1080, 1350], base: '#2F5D2C', tint: [20, 40, 19], dim: 0.5 };
  ck = ''; await call('signin', { code: EDITOR });
  const s3 = await call('create', { client: 'sixfold', fb: 'A designed card.', ig: 'A designed card.', targets: ['fb', 'ig'], date: '2027-11-16', time: '15:00' });
  await up(s3.id, png(1080, 1350, [47, 93, 44]));
  { const fd = new FormData(); fd.append('id', s3.id); fd.append('recipe', JSON.stringify(recipe)); fd.append('overlay', new Blob([LAYER], { type: 'image/png' }), 'layer.png'); const r = await call('cardset', fd); ok(r.ok && r.post.card, 'setup: a card with a recipe'); }
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.reload'); await sleep(1500);
  await click(`[].find.call(document.querySelectorAll('.card'),function(c){return c.textContent.indexOf('A designed card')>=0})`); await sleep(600);
  ok(await js(`!!document.getElementById('cphoto') && !document.getElementById('corig') && !document.getElementById('cmove')`), 'a designed card offers Change photo (no "original" button while it is the original)');
  ok(await pickFiles(`document.getElementById('cphoto')`, [PHOTO]), 'Change photo opens the phone\'s photo picker'); await sleep(1500);
  ok(await js(`!!document.getElementById('ced') && document.getElementById('cedc').width===1080 && document.getElementById('cedc').height===1350`), 'the card editor opens with the card drawn at full size');
  /* the page's drawing against the laptop's (pc.mjs composeCard), same layer, photo and place */
  const dataUrl = await js(`document.getElementById('cedc').toDataURL('image/png')`);
  const pagePx = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).removeAlpha().raw().toBuffer();
  const nodePx = await sharp(await composeCard(recipe, LAYER, readFileSync(PHOTO), { x: 0.5, y: 0.5, zoom: 1, dim: 0.5 })).removeAlpha().raw().toBuffer();
  let diff = 0; for (let i = 0; i < pagePx.length; i++) diff += Math.abs(pagePx[i] - nodePx[i]); diff /= pagePx.length;
  ok(pagePx.length === nodePx.length && diff < 3, 'the page draws the card as the laptop does (mean difference ' + diff.toFixed(2) + ' of 255)');
  ok(await js(`(function(){var c=document.getElementById('cedc').getContext('2d').getImageData(540,850,1,1).data;return c[0]===255&&c[1]===248&&c[2]===236})()`), 'the card\'s words layer sits on top, exact');
  await shot('14-card-editor');
  /* drag the photo right, zoom in, a little darker, save */
  const box = await js(`(function(){var r=document.getElementById('cedc').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 5; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + i * 12, y: box.y, button: 'left', buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x + 60, y: box.y, button: 'left', clickCount: 1 });
  await js(`(function(){var z=document.getElementById('cedz');z.value='1.5';z.dispatchEvent(new Event('input'));var d=document.getElementById('cedd');d.value='0.6';d.dispatchEvent(new Event('input'))})()`); await sleep(200);
  await click(`document.getElementById('ceds')`); await sleep(1500);
  ok(await js(`!document.getElementById('ced') && !!document.getElementById('corig') && !!document.getElementById('cmove')`), 'saved: the editor closes; Move the photo and Put the original card back appear');
  let sp = (await call('data&client=sixfold')).posts.find((p) => p.id === s3.id);
  ok(sp.status === 'draft' && sp.card.bg && sp.card.pos.x < 0.5 && sp.card.pos.zoom === 1.5 && sp.card.pos.dim === 0.6 && sp.images[0].w === 1080 && sp.images[0].h === 1350, 'the server has the new card: dragged right, zoomed, darker, 1080 x 1350, still a draft');
  ok(sp.log.some((l) => l.by === 'Jen Test' && l.what === 'Card photo changed'), 'the log says Jen changed the card photo');
  ok(await js(`document.querySelector('.pic img').src.indexOf(${JSON.stringify(sp.images[0].file)})>0`), 'the post shows the new card');
  await shot('15-card-saved');
  /* Move the photo: opens on the photo it has, where she left it */
  await click(`document.getElementById('cmove')`); await sleep(1200);
  ok(await js(`!!document.getElementById('ced') && document.getElementById('cedz').value==='1.5' && document.getElementById('cedd').value==='0.6'`), 'Move the photo opens with her zoom and darkness');
  await click(`document.getElementById('cedx')`); await sleep(200); ok(await js(`!document.getElementById('ced')`), 'Cancel closes it, nothing saved');
  /* the original back */
  await js(`window.confirm=function(){return true}`); await click(`document.getElementById('corig')`); await sleep(900);
  sp = (await call('data&client=sixfold')).posts.find((p) => p.id === s3.id);
  ok(sp.images[0].file === sp.card.orig.file && !sp.card.bg && await js(`!document.getElementById('corig') && !document.getElementById('cmove')`), 'Put the original card back: the first card again');
  /* a change request with photos */
  ok(await pickFiles(`document.getElementById('rqadd')`, [PHOTO, PHOTO]), 'Attach photos opens the picker');
  for (let i = 0; i < 100 && !(await js(`document.querySelectorAll('#rqph img').length===2`)); i++) await sleep(100);   /* 12 Dec: the phone-size JPEGs take longer on a busy machine; a fixed 1.5 s sent the request without them */
  ok(await js(`document.querySelectorAll('#rqph img').length===2`), 'two photos wait with the request');
  await click(`document.querySelector('[data-rqx="1"]')`); await sleep(200);
  ok(await js(`document.querySelectorAll('#rqph img').length===1`), 'she can take one off again');
  await js(`document.getElementById('rq').value='Use this photo on the card please.'`); await click(`document.getElementById('rqgo')`);
  for (let i = 0; i < 80 && !(await js(`!!document.querySelector('.req .rqph img')`)); i++) await sleep(100);
  ok(await js(`!!document.querySelector('.req .rqph img') && document.querySelector('.req .rqph img').src.indexOf('action=reqphoto')>0`), 'the open request shows her photo');
  await js(`document.querySelector('.req').scrollIntoView()`); for (let i = 0; i < 40 && !(await js(`document.querySelector('.req .rqph img').naturalWidth>0`)); i++) await sleep(100); ok(await js(`document.querySelector('.req .rqph img').naturalWidth>0`), 'and it loads (through the sign-in, not a public address)');
  sp = (await call('data&client=sixfold')).posts.find((p) => p.id === s3.id);
  ok(sp.status === 'changes' && ((sp.openRequest || {}).photos || []).length === 1 && sp.openRequest.photos[0].w === 1600, 'the server has the request and its photo (made a JPEG at full size, under 2160 px)');
  await shot('16-request-photo');
  /* 30 Nov: the notice line the request helper puts on a post it can't change ("Waiting on Matthew: ..."), on its card and at the top of the post */
  const nt = await call('notice', { id: s3.id, text: 'Waiting on Matthew: the new words need him.', kind: 'waiting' }); ok(nt.ok, 'the editor puts a Waiting on Matthew line on the post');
  await send('Page.reload'); await sleep(1800);
  ok(await js(`(function(){var c=document.querySelector('.card[data-p="${s3.id}"]');return !!c && c.querySelector('.ntc').textContent==='Waiting on Matthew: the new words need him.' && /Waiting on Matthew/.test(c.querySelector('.tags').textContent)})()`), 'the calendar card shows the line and a Waiting on Matthew tag');
  if (await js(`document.getElementById('sheet').hidden`)) { await click(`document.querySelector('.card[data-p="${s3.id}"]')`); await sleep(900); }
  ok(await js(`!!document.getElementById('notice') && document.getElementById('notice').textContent.indexOf('Waiting on Matthew: the new words need him.')===0`), 'the post opens with the line at the top');
  await shot('17-notice');
  await call('notice', { id: s3.id, text: '' }); await send('Page.reload'); await sleep(1800);
  ok(await js(`!document.getElementById('notice') && !document.querySelector('.card[data-p="${s3.id}"] .ntc')`), 'taken off: gone from the post and the card');
}
/* Remove, Keep on its date, Skip this day (2026-12-12), as Jen on a phone */
{
  ck = ''; await call('signin', { code: EDITOR });
  const x1 = await call('create', { client: 'sixfold', fb: 'Alpha UI post words', ig: 'Alpha UI', targets: ['fb', 'ig'], date: '2029-11-13', time: '15:00' });
  const x2 = await call('create', { client: 'sixfold', fb: 'Bravo UI post words', ig: 'Bravo UI', targets: ['fb', 'ig'], date: '2029-11-15', time: '15:00' });
  const x3 = await call('create', { client: 'sixfold', fb: 'Tournament UI day', ig: 'Tournament UI', targets: ['fb', 'ig'], date: '2029-11-14', time: '10:00' });
  const post = async (id) => (await call('data&client=sixfold')).posts.find((p) => p.id === id);
  const waitFor = async (e, n = 60) => { for (let i = 0; i < n && !(await js(e)); i++) await sleep(100); return js(e); };
  await js(`window.confirm=function(m){window.__cm=m;return true}`);
  await send('Page.reload'); await sleep(1800); await js(`window.confirm=function(m){window.__cm=m;return true}`);
  ok(await js(`!!document.getElementById('skipday')`), 'the calendar has Skip a day');
  await click(`document.querySelector('.card[data-p="${x3.id}"]')`); await waitFor(`!!document.getElementById('ptools')`);
  ok(await js(`!!document.getElementById('pkeep') && !document.getElementById('pkeep').checked && !!document.getElementById('premove') && !!document.getElementById('pskip')`), 'a post shows Keep on its date (off), Skip and Remove');
  await click(`document.getElementById('pkeep')`); await sleep(900);
  ok(!!(await post(x3.id)).pinned && await js(`document.getElementById('pkeep').checked && document.getElementById('savebar').hidden`), 'Keep on its date: one tap, kept on the server, nothing left unsaved');
  await shot('20-keep-on-date');
  await click(`document.getElementById('back')`); await sleep(900);
  ok(await js(`/Keeps its date/.test(document.querySelector('.card[data-p="${x3.id}"] .tags').textContent)`), 'its card shows "Keeps its date"');
  /* Skip this day from a post: the preview, then the move */
  await click(`document.querySelector('.card[data-p="${x1.id}"]')`); await waitFor(`!!document.getElementById('pskip')`);
  ok(await js(`document.getElementById('pskip').textContent==='Skip Tue, Nov 13...'`), 'the post offers Skip with its day ("Skip Tue, Nov 13...")');
  await click(`document.getElementById('pskip')`); await waitFor(`!!document.getElementById('ksum')`);
  ok(await js(`document.getElementById('kday').value==='2029-11-13' && document.getElementById('ksum').textContent==='2 posts move, 1 stay (kept on their date).'`), 'preview: "2 posts move, 1 stay (kept on their date)."');
  ok(await js(`(function(){var t=document.getElementById('kprev').textContent;return t.indexOf('Tue 13 Nov, 3:00 pm →')>=0 && t.indexOf('Alpha UI post words')>=0 && t.indexOf('Tournament UI day')>=0 && /kept on its date/.test(t)})()`), 'preview lists old -> new and the post that stays, with why');
  ok((await post(x1.id)).at === Math.floor(Date.parse('2029-11-13T22:00:00Z') / 1000), 'nothing moved by the preview');
  await shot('21-skip-preview');
  await click(`document.getElementById('kgo')`); await waitFor(`document.getElementById('sheet').hidden`);
  const m1 = await post(x1.id);
  ok(m1.at > Math.floor(Date.parse('2029-11-13T22:00:00Z') / 1000) && m1.log.some((l) => l.by === 'Jen Test' && /was skipped/.test(l.what)), 'skipped: the post moved to a later slot, logged as Jen');
  ok((await post(x3.id)).at === Math.floor(Date.parse('2029-11-14T17:00:00Z') / 1000), 'the kept post stayed');
  await waitFor(`!!document.querySelector('[data-undo]')`);
  ok(await js(`!!document.querySelector('[data-undo]') && document.body.textContent.indexOf('Skipped days')>=0`), 'Skipped days lists it with Undo');
  await shot('22-skipped-days');
  await click(`document.querySelector('[data-undo]')`); await sleep(1200);
  ok((await post(x1.id)).at === Math.floor(Date.parse('2029-11-13T22:00:00Z') / 1000) && /Undo the skip of Tue 13 Nov 2029/.test(await js(`window.__cm`)), 'Undo (after a confirm) puts the dates back');
  /* Remove: the confirm names the first words and the date; Removed lists it; Bring back */
  await click(`document.querySelector('.card[data-p="${x2.id}"]')`); await waitFor(`!!document.getElementById('premove')`);
  await click(`document.getElementById('premove')`); await waitFor(`document.getElementById('sheet').hidden`);
  ok(/^Remove "Bravo UI post words" \(Thu, Nov 15/.test(await js(`window.__cm`)), 'Remove asks first, naming the post\'s first words and date');
  ok(!(await post(x2.id)) && (await call('data&client=sixfold')).removed.some((p) => p.id === x2.id), 'removed: off the calendar, kept as Removed');
  await waitFor(`!!document.querySelector('[data-back="${x2.id}"]')`);
  ok(await js(`!document.querySelector('.card[data-p="${x2.id}"]') && !!document.querySelector('[data-back="${x2.id}"]')`), 'the page lists it under Removed with Bring back');
  await js(`document.querySelector('details.rmlist').open=true`); await shot('23-removed');
  await click(`document.querySelector('[data-back="${x2.id}"]')`); await sleep(1200);
  const b2 = await post(x2.id); ok(b2 && b2.status === 'draft' && await js(`!!document.querySelector('.card[data-p="${x2.id}"]')`), 'Bring back: a draft on the calendar again');
}
/* view only (2026-12-05 night, Matthew: "let them have view and read only access to the post and emails"): a viewer sign-in sees the
   calendar and its posts with a small "View only" label, and no button that changes anything */
{
  const VW = (await runPhp(['addaccount', 'Val Viewer', 'viewer', '--clients', 'sixfold', '--code-only'])).trim();
  await js(`fetch('api/cal.php?action=signout',{method:'POST',headers:{'X-PC':'1','Content-Type':'application/json'},body:'{}'}).then(function(){return 1})`);
  await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/' }); await sleep(1200);
  await js(`document.getElementById('code').value=${JSON.stringify(VW)};document.getElementById('sf').requestSubmit()`); await sleep(1500);
  ok(await js(`!!document.querySelector('.band h1') && document.querySelector('.band h1').textContent.indexOf('Sixfold 365')>=0 && document.getElementById('viewonly') && document.getElementById('viewonly').textContent==='View only' && document.querySelectorAll('.card').length>0`), 'viewer: its client\'s calendar and posts, a "View only" label by the name');
  ok(await js(`!document.getElementById('newp') && !document.getElementById('news') && !document.getElementById('days') && !document.querySelector('[data-slot]') && !document.getElementById('skipday') && !document.querySelector('[data-undo],[data-back]')`), 'viewer: no + New post, + New photo set, Posting days, + Add on an open slot'); await sleep(800); ok(await js(`!!document.getElementById('jvfab')`), 'viewer: the J.A.R.V.I.S. button (9 Dec: every sign-in; ask mode)');
  await click(`document.getElementById('pick')`); await sleep(200);
  ok(await js(`(function(){var t=[].map.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent});return t.indexOf('Posting days')<0 && t.indexOf('Manage clients')<0 && t.indexOf('Sign out')>=0})()`), 'viewer menu: no Posting days, no client setup; Sign out');
  await js(`document.getElementById('menu').hidden=true`);
  await shot('18-viewer');
  await click(`document.querySelector('.card')`); await sleep(700);
  ok(await js(`!document.getElementById('sheet').hidden && !document.getElementById('approve') && !document.getElementById('unapprove') && !document.getElementById('rqgo') && !document.getElementById('withdraw') && !document.getElementById('todraft') && !document.getElementById('addpic') && !document.querySelector('[data-rep],[data-rm],#cphoto,#copyfb,#ptools,#premove,#pkeep,#pskip') && document.getElementById('ffb').disabled && document.getElementById('fdate').disabled && document.querySelectorAll('.pic img, .pic video').length>=0 && !!document.querySelector('[data-pv]')`), 'viewer post: words, date, pictures and preview shown, every field disabled, no approve, request, picture or save buttons');
  await shot('19-viewer-post');
}
{ /* 12 Dec 2026: Published folds away, closed by default, one fold per month; the newsletter tile keeps its word inside the box */
  const SF = join(SITE, 'post-calendar-data', 'state.json'); const St = JSON.parse(readFileSync(SF, 'utf8'));
  const PV = Object.values(St.posts); const base = PV.find((p) => p.client === 'sixfold' && p.type !== 'newsletter') || PV[0];
  const mk = (id, at) => Object.assign(JSON.parse(JSON.stringify(base)), { id, status: 'published', at, client: base.client });
  for (const q of [mk('ppubnov1', Date.UTC(2026, 10, 17, 22) / 1000), mk('ppubnov2', Date.UTC(2026, 10, 19, 22) / 1000), mk('ppubdec1', Date.UTC(2026, 11, 1, 22) / 1000)]) St.posts[q.id] = q;
  St.posts.pnltile = Object.assign(JSON.parse(JSON.stringify(base)), { id: 'pnltile', type: 'newsletter', status: 'draft', at: 0, nl: { subject: '' } });
  writeFileSync(SF, JSON.stringify(St));
  await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/' }); await sleep(1800);
  ok(await js(`(function(){var d=document.querySelector('details.pubs');return !!d && !d.open && /Published \\(3\\)/.test(d.querySelector('summary').textContent)})()`), 'Published: one fold, closed by default, with the count');
  ok(await js(`(function(){var m=[].map.call(document.querySelectorAll('details.pubs details.pubm>summary'),function(s){return s.textContent});return m.join('|')==='December 2026 (1)|November 2026 (2)'})()`), 'Published: a fold per month, newest month first, each with its count');
  await click(`document.querySelector('details.pubs>summary')`); await sleep(300);
  ok(await js(`document.querySelector('details.pubs').open && !document.querySelector('details.pubm').open`), 'Published opens; the months stay closed until tapped');
  ok(await js(`(function(){var t=[].filter.call(document.querySelectorAll('.thumb.nlth'),function(x){return x.offsetParent});return t.length>0 && t.every(function(x){return x.scrollWidth<=x.clientWidth+1})})()`), 'the newsletter tile: the word stays inside the box (390px)');
}
ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
ws.close(); chrome.kill(); php.kill(); lisrv.close();
setTimeout(() => { try { rmSync(prof, { recursive: true, force: true }); rmSync(T, { recursive: true, force: true }); } catch {} }, 500);
console.log(`${pass} passed, ${failN} failed`); if (failN) process.exitCode = 1;
setTimeout(() => process.exit(), 800);
