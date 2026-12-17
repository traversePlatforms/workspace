#!/usr/bin/env node
/* Pictures for traverseplatforms.com/work/ (17 Dec 2026, Matthew: "Add any more portfolio stuff that we have built out").
     node traverse/marketing-site/work-page/shots.mjs [--only=hire,posts] [--probe]
   Each app runs as a THROWAWAY copy on PHP's own server in a temp folder, with made-up people and companies only (555 phones,
   @example.com), the way each app's how-to pictures are made. Nothing real is read, nothing is sent. The office / company name
   on screen is a made-up one ("Sample Sales Co", "Sample Lawn Co"): clients are described by type on the site, never named.
   Before a picture is saved the page text is checked against a list of client, staff and product words; any hit stops the run.
   Writes webp files to work-page/src/img/. The temp folders are deleted at the end. (The sponsor desk pictures come from
   matthew/peak-pickleball-sponsorship/tests/portfolio-shots.mjs with this folder as outDir.) */
import { spawn, execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chrome, sleep, sharp } from '../../../shared/howto/kit.mjs';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../../..'), OUT = join(HERE, 'src', 'img');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), PROBE = process.argv.includes('--probe');
const want = (k) => !ONLY.length || ONLY.includes(k);
mkdirSync(OUT, { recursive: true });

/* words that must never be on a portfolio picture: clients, staff, internal names, data sources */
export const BANNED = /\b(surge|peak|pickleball|sixfold|365\s?aeration|aeration 365|brandon|scott|cai|jen|jenn|brad|cammie|tyler|nneka|claire|bria|matthew|sharpe|ada|j\.?a\.?r\.?v\.?i\.?s|jarvis|waypost|englewood|courtreserve|patch|noaa|lidar|county records|public records|aerial)\b/i;
const SCRUB = (pairs) => `(()=>{const P=${JSON.stringify(pairs)};const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){let t=n.nodeValue;for(const[a,b]of P)t=t.split(a).join(b);if(t!==n.nodeValue)n.nodeValue=t}
document.querySelectorAll('input,textarea').forEach(e=>{for(const[a,b]of P)if(e.value.includes(a))e.value=e.value.split(a).join(b)});document.querySelectorAll('option').forEach(o=>{for(const[a,b]of P)if(o.textContent.includes(a))o.textContent=o.textContent.split(a).join(b)});return 1})()`;
const VISIBLE = `(()=>{const v=[];document.querySelectorAll('input,textarea,select').forEach(e=>v.push(e.value||'',e.placeholder||''));return document.body.innerText+' '+v.join(' ')+' '+[...document.querySelectorAll('img')].map(i=>i.alt+' '+i.src).join(' ')})()`;

async function save(c, name, { w, scale = 1 }) {
  const txt = await c.js(VISIBLE); const m = txt.match(BANNED);
  if (m) throw new Error(name + ': a word that must not show is on screen: "' + m[0] + '" ... ' + txt.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' '));
  const png = Buffer.from((await c.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  await sharp(png).resize({ width: w }).webp({ quality: 82 }).toFile(join(OUT, name));
  console.log('  wrote ' + name + ' (checked: no client or internal word on screen)');
}

/* ---------------- Hiring desk ---------------- */
async function hire() {
  const ROOT = join(REPO, 'matthew/hiring-system'), APP = join(ROOT, 'app');
  const D = mkdtempSync(join(tmpdir(), 'work-hire-')), DATA = join(D, 'data');
  const env = { ...process.env, HIRE_DATA: DATA, HIRE_NO_PDFTOTEXT: '1' };
  const php = (args, input) => execFileSync('php', args, { env, input, cwd: join(APP, 'api') }).toString();
  php(['hire.php', 'init']); const CODE = String(10000000 + Math.floor(Math.random() * 89999999));
  php(['hire.php', 'owner', 'Jordan Reyes', 'owner@example.com', '--code-stdin'], CODE);
  /* the made-up office name */
  execFileSync('php', ['-r', '$d=new PDO("sqlite:".$argv[1]."/hire.sqlite");$d->exec("UPDATE locations SET name=\'Sample Sales Co – Denver\', slug=\'sample\'");', DATA]);
  const port = 8700 + Math.floor(Math.random() * 200), BASE = `http://127.0.0.1:${port}/`;
  const srv = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', APP], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'api/hire.php?action=me'); break; } catch { await sleep(100); } }
  let cookie = '';
  const api = async (action, body) => { const r = await fetch(BASE + 'api/hire.php?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hire': '1', cookie }, body: JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r.json(); };
  const get = async (q) => (await fetch(BASE + 'api/hire.php?action=' + q, { headers: { cookie } })).json();
  await api('signin', { email: 'owner@example.com', code: CODE });
  const loc = (await get('loc&loc=1')).loc;
  const slots = [1, 2, 3, 4, 5, 6, 7].map((dow) => ({ dow, start: '10:00', len: 60, cap: 3 }));
  await api('roundsave', { loc: 1, rounds: loc.rounds.map((r, i) => ({ id: r.id, name: r.name, cfg: { slots, who: i === 0 ? 'Jordan Reyes' : '', where: '', closed: [] } })) });
  await api('locsave', { loc: 1, settings: { address: '100 Example Street, Denver', phone: '303-555-0100' } });
  const NAMES = ['Avery Collins', 'Marcus Bell', 'Priya Shah', 'Diego Morales', 'Hannah Kim', 'Tyrell Woods', 'Sofia Petrov', 'Liam Gallagher', 'Grace Okafor', 'Noah Lindqvist', 'Mia Torres', 'Ethan Brooks'];
  const SRC = ['Indeed', 'Facebook ads', 'ZipRecruiter', 'Referral', 'Walk-in', 'Indeed', 'Instagram ads', 'Indeed', 'Referral', 'ZipRecruiter', 'Indeed', 'Facebook ads'];
  const ids = [];
  for (let i = 0; i < NAMES.length; i++) { const r = await api('add', { loc: 1, name: NAMES[i], phone: '303-555-01' + (60 + i), email: NAMES[i].toLowerCase().replace(/\W+/g, '.') + '@example.com', source: SRC[i], job: 'Sales representative', noEmail: 0 }); ids.push(r.id); }
  for (const id of ids.slice(2)) await api('process', { id, fields: {} });
  await api('rate', { id: ids[3], rating: 4, qnote: 'Good on the phone' }); await api('rate', { id: ids[8], rating: 5, qnote: 'Great energy' });
  await api('hold', { id: ids[4] });
  const sl = (await get('slots&round=' + loc.rounds[0].id)).slots;
  const tomorrow = sl.find((s) => s.start > Date.now() / 1000 + 86400 - 3600 * 14) || sl[0];
  for (const k of [5, 3, 8, 9]) await api('book', { id: ids[k], round: loc.rounds[0].id, start: k === 3 ? sl[0].start : tomorrow.start });
  await api('booklink', { id: ids[6], round: loc.rounds[0].id });

  const c = await chrome({ out: OUT, dsf: 1.25 });
  const HIDE = `(()=>{const s=document.createElement('style');s.textContent='#demoband,.demoband,label:has(#demo),.demosw,#storesel,.jvfab,#howtobtn,#tvhome{display:none!important}';document.head.appendChild(s);[...document.querySelectorAll('header *')].filter(e=>/^\\s*Demo\\s*$/.test(e.textContent)&&e.children.length<3).forEach(e=>{(e.closest('label')||e).style.display='none'});return 1})()`;
  const signIn = async () => { await c.clearCookies(); await c.go(BASE, `!!document.querySelector('#em')`, 400); await c.js(`(()=>{document.querySelector('#em').value='owner@example.com';document.querySelector('#cd').value=${JSON.stringify(CODE)};document.querySelector('#si button').click();return 1})()`); await sleep(1800); await c.help(); };
  const view = async (v) => { await c.tap(`document.querySelector('nav button[data-v="${v}"]')`, 1400); await c.js(HIDE); };
  try {
    await c.size(1200, 680); await signIn(); await c.js(HIDE);
    if (PROBE) { const vs = await c.js(`[...document.querySelectorAll('nav button[data-v]')].map(x=>x.dataset.v)`); for (const v of vs) { await view(v); await save(c, 'probe-hire-' + v + '.webp', { w: 1200 }); } return; }
    await view('hub'); await save(c, 'hiring-desk-desktop.webp', { w: 1440 });
    await c.size(390, 700, true); await c.go(BASE, 'document.readyState==="complete"', 1500); await c.js(HIDE); await sleep(300);
    await save(c, 'hiring-desk-phone.webp', { w: 585 });
  } finally { await c.close(); srv.kill(); await sleep(300); rmSync(D, { recursive: true, force: true }); }
}

/* ---------------- Marketing Calendar (posts + newsletters) ---------------- */
async function posts() {
  const ROOT = join(REPO, 'traverse/post-calendar');
  const T = mkdtempSync(join(tmpdir(), 'work-posts-')), SITE = join(T, 'site'), PUB = 'posts-sample';
  const mk = (rel, s) => { const f = join(SITE, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
  mkdirSync(join(SITE, 'public_html', PUB, 'media'), { recursive: true });
  for (const f of ['index.html', 'manifest.json', 'sw.js', 'onboard.js', 'icon-192.png', 'apple-touch-icon.png']) cpSync(join(ROOT, 'app', f), join(SITE, 'public_html', PUB, f));
  cpSync(join(ROOT, 'app', 'icon.svg'), join(SITE, 'public_html', PUB, 'icon.svg')); cpSync(join(ROOT, 'app', 'icons', 'traverse'), join(SITE, 'public_html', PUB, 'icons', 'sixfold'), { recursive: true });   /* Traverse's own icon colours, not the client's */
  cpSync(join(ROOT, 'app', 'api'), join(SITE, 'public_html', PUB, 'api'), { recursive: true });
  cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
  cpSync(join(REPO, 'shared/jv-chat/jv-chat.js'), join(SITE, 'public_html', PUB, 'jv-chat.js')); cpSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
  mkdirSync(join(SITE, 'post-calendar-data', 'private'), { recursive: true });
  mkdirSync(join(SITE, 'public_html', 'api'), { recursive: true });
  for (const f of readdirSync(join(REPO, 'traverse/app/api'))) if (f.endsWith('.php')) cpSync(join(REPO, 'traverse/app/api', f), join(SITE, 'public_html/api', f));
  const NOW = Math.floor(Date.now() / 1000), DAY = 86400;
  mk('sixfold-private/rounds-codes.php', "<?php\nreturn ['session_key' => '" + randomBytes(32).toString('hex') + "', 'session_days' => 45, 'people' => []];\n");
  mk('sixfold-private/a365-mail.json', JSON.stringify({ user: 'sample@example.com', pass: 'not-a-password', from: 'hello@example.com', reply_to: 'office@example.com', dryrun: true }));
  mk('sixfold-data/rounds/company.json', JSON.stringify({ name: 'Sample Lawn Co', short: 'Sample', phone: '(555) 010-0100', email: 'office@example.com', a365: { name: 'Sample Lawn Co', phone: '(555) 010-0199', web: 'example.com', base: [39.65, -104.99], radius: 45 } }));
  mk('sixfold-data/rounds/index.json', '{"regions":[]}');
  mk('sixfold-data/leads/leads.log', ['Alex Alpha', 'Bea Bravo'].map((n, i) => JSON.stringify({ id: 'w2026121200000' + i + 'abc00' + i, name: n, phone: '555010010' + i, email: 'p' + i + '@example.com', src: 'web', town: 'Testville', at: NOW - 40 * DAY, by: 'sample' })).join('\n') + '\n');
  mk('sixfold-data/rounds/newsletter.json', JSON.stringify({ address: '100 Example Ave, Denver, CO 80202', issues: [] }));
  const port = 23000 + Math.floor(Math.random() * 2000), ORIGIN = 'http://127.0.0.1:' + port, U = ORIGIN + '/' + PUB + '/';
  const env = { ...process.env, PC_SITE: SITE, PC_PUBLIC: PUB, PC_COMPANY: 'sixfold', PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/', PC_LI_API: 'http://127.0.0.1:9/', PC_LI_OAUTH: 'http://127.0.0.1:9/', TRAV_MAIL_MOCK: join(T, 'mail.jsonl'), NL_FAST: '1' };
  const srv = spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
  const runPhp = (args) => new Promise((r) => execFile('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...args], { env }, (e, so) => r(so)));
  for (let i = 0; i < 60; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
  const code = async (n, role, extra = []) => (await runPhp(['addaccount', n, role, ...extra, '--code-only'])).trim();
  const CODE = { M: await code('Alex Morgan', 'admin'), A: await code('Casey Brooks', 'client', ['--clients', 'sixfold']), E: await code('Riley Drafts', 'editor') };
  const client = () => { let ck = ''; return async (a, b) => { const o = { method: b ? 'POST' : 'GET', headers: { Cookie: ck } }; if (b instanceof FormData) { o.body = b; o.headers['X-PC'] = '1'; } else if (b) { o.body = JSON.stringify(b); o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; }
    const r = await fetch(ORIGIN + '/' + PUB + '/api/cal.php?action=' + a, o); const sc = r.headers.get('set-cookie'); if (sc && /postcal=/.test(sc)) ck = sc.split(';')[0]; return r.json().catch(() => ({ ok: false })); }; };
  const M = client(), A = client(), E = client();
  await M('signin', { code: CODE.M }); await A('signin', { code: CODE.A }); await E('signin', { code: CODE.E });
  const card = (bg, a, b) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="${bg}"/><rect x="70" y="70" width="940" height="1210" rx="40" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="6"/>
    <text x="540" y="600" font-family="Arial" font-weight="700" font-size="96" fill="#fff" text-anchor="middle">${a}</text><text x="540" y="740" font-family="Arial" font-size="60" fill="#fff" fill-opacity=".85" text-anchor="middle">${b}</text></svg>`)).png().toBuffer();
  const up = async (id, buf) => { const fd = new FormData(); fd.append('id', id); fd.append('file', new Blob([buf], { type: 'image/png' }), 'card.png'); return E('upload', fd); };
  const wd = (n, dow) => { const d = new Date(); d.setDate(d.getDate() + 1); let k = 0; for (;;) { if (d.getDay() === dow && ++k === n) break; d.setDate(d.getDate() + 1); } return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const P = {};
  const post = async (k, o, img) => { const r = await E('create', { client: 'sixfold', targets: ['fb', 'ig'], time: '15:00', ...o }); P[k] = r.id; if (img) await up(r.id, await card(...img)); return r.id; };
  await post('water', { fb: 'Winter watering: once a month when it is above 40 F.', ig: 'Winter watering: once a month above 40 F.', date: wd(1, 2) }, ['#2f5d2c', 'Winter watering', 'Once a month above 40 F']);
  await post('snow', { fb: 'Snow mold shows up as grey or pink patches in spring. A light rake helps the grass dry out.', ig: 'Snow mold: rake it lightly in spring.', date: wd(1, 4) }, ['#4c7a3f', 'Snow mold', 'What to do in spring']);
  await post('plan', { fb: 'Planning your spring lawn care? Booking opens in February.', ig: 'Spring booking opens in February.', date: wd(2, 2) }, ['#c8642f', 'Plan ahead', 'Spring booking']);
  await post('event', { fb: 'See us at the home and garden show this weekend.', ig: 'Home and garden show this weekend.', date: wd(2, 4) }, ['#1d3b2a', 'Home &amp; garden show', 'Booth 12']);
  await A('approve', { id: P.water }); await A('request', { id: P.snow, text: 'Say "a light rake" in the first line.' });
  const n1 = new Date(); n1.setMonth(n1.getMonth() + 1, 1);
  await E('create', { client: 'sixfold', type: 'newsletter', subject: 'Winter lawn notes', pre: 'Winter watering and a spring list', body: '# Winter lawn notes\n\nA short hello.\n\n## Winter watering\n\nWater once a month when it is above 40 F.', date: `${n1.getFullYear()}-${String(n1.getMonth() + 1).padStart(2, '0')}-01`, time: '09:00' });
  const c = await chrome({ out: OUT, dsf: 1.25 });
  const PAIRS = [['Sixfold 365', 'Sample Lawn Co'], ['Sixfold', 'Sample Lawn Co'], ['@365aeration', '@samplelawnco'], ['365aeration', 'samplelawnco']];
  const signIn = async (who) => { await c.clearCookies(); await c.go(U, 'document.readyState==="complete"', 400); await c.js(`(()=>{try{localStorage.setItem('sixfold.theme','light')}catch(e){}return 1})()`);
    await c.js(`(()=>{document.getElementById('code').value=${JSON.stringify(CODE[who])};document.getElementById('sf').requestSubmit();return 1})()`); await c.waitFor(`!document.getElementById('app').hidden&&document.querySelector('#main').children.length>0`, 'signed in'); await sleep(1000);
    await c.js(`(()=>{const s=document.createElement('style');s.textContent='[id^=jv],[class^=jv],[class*=" jv"]{display:none!important}';document.head.appendChild(s);return 1})()`); await c.js(SCRUB(PAIRS)); };
  try {
    await c.size(1200, 680); await signIn('A'); await save(c, 'calendar-desktop.webp', { w: 1440 });
    await c.size(390, 700, true); await c.go(U, 'document.readyState==="complete"', 1500); await c.js(SCRUB(PAIRS)); await c.js(`(()=>{const s=document.createElement('style');s.textContent='[id^=jv],[class^=jv],[class*=" jv"]{display:none!important}';document.head.appendChild(s);return 1})()`); await sleep(300);
    await save(c, 'calendar-phone.webp', { w: 585 });
  } finally { await c.close(); srv.kill(); rmSync(T, { recursive: true, force: true }); }
}

try { if (want('hire')) await hire(); if (want('posts')) await posts(); }
catch (e) { console.error(String(e.message || e)); process.exitCode = 1; }
