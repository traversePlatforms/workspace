/* Portfolio pictures of the sponsor desk with MADE-UP data (Matthew, 30 Nov 2026: "use the sponsor desk with sample data for peak").
   A throwaway data folder in Temp gets an invented seed (companies, contacts, expo organisers: example.com emails, 555-01xx phones),
   two invented sellers, and activity made through the desk's own API (touches, stages, follow-ups, tours, notes). Nothing from
   desk-data-local or the live desk is copied; the real seed is only READ, to fail the run if any of its names shows on screen.
     node matthew/peak-pickleball-sponsorship/tests/portfolio-shots.mjs [outDir]
   writes sponsor-desk-desktop.webp (1200x600, Leads board) and sponsor-desk-phone.webp (390x700, Leads list) to outDir
   (default: traverse/marketing-site/services-page/src/img). The folder is deleted at the end. */
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdtempSync, cpSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), REPO = resolve(ROOT, '..', '..');
const OUT = resolve(process.argv[2] || join(REPO, 'traverse/marketing-site/services-page/src/img'));
const LD = mkdtempSync(join(tmpdir(), 'peakdesk-sample-')), PROF = mkdtempSync(join(tmpdir(), 'cdp-'));
let server, chrome;
const cleanup = () => { try { server && server.kill(); } catch {} try { chrome && chrome.kill(); } catch {} for (const d of [LD, PROF]) try { rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); } catch {} };
process.on('exit', cleanup);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (s, n) => execFileSync('php', ['-r', 'echo substr(sha1($argv[1]),0,' + n + ');', s], { encoding: 'utf8' });

/* ---- the invented seed ---- */
const P = (n) => '719-555-01' + String(n).padStart(2, '0');
const co = (name, kind, list, why, contacts, score = 6) => ({ id: hex('sample|' + name, 10), list, name, kind, score, why, route: '', contacts });
const ct = (name, pos, user, dom, n) => ({ name, pos, email: user + '@' + dom + '.example.com', conf: null, pick: true, phone: P(n) });
const leads = [
  co('Bluestem Family Dental', 'Dentist', 'new', 'Family practice near the courts; sponsors youth leagues.', [ct('Avery Holt', 'Office manager', 'avery', 'bluestem', 11)], 8),
  co('Copperline Coffee Roasters', 'Coffee shop', 'local', 'Two cafes nearby; runs a weekend run club.', [ct('Dana Whitfield', 'Owner', 'dana', 'copperline', 12)], 7),
  co('Pinewhistle Realty', 'Real estate', 'new', 'Agents host client events; open to a court sign.', [ct('Morgan Tate', 'Managing broker', 'morgan', 'pinewhistle', 13)], 7),
  co('Kestrel Ridge Credit Union', 'Credit union', 'new', 'Member events each quarter.', [ct('Riley Banner', 'Marketing lead', 'riley', 'kestrelridge', 14)], 9),
  co('Redtail Physical Therapy', 'Rehab / therapy', 'local', 'Sports injury clinic; a natural fit for players.', [ct('Casey Lund', 'Clinic director', 'casey', 'redtailpt', 15)], 8),
  co('Sandstone Auto Group', 'Car dealer', 'new', 'Sponsors local events; title spot candidate.', [ct('Jamie Corwin', 'General manager', 'jamie', 'sandstoneauto', 16)], 8),
  co('Juniper Lane Orthodontics', 'Orthodontist', 'local', 'Families with teens; clinic close by.', [ct('Quinn Ashby', 'Practice manager', 'quinn', 'juniperlane', 17)], 6),
  co('Tallgrass Brewing Works', 'Brewery', 'local', 'Taproom hosts league nights.', [ct('Drew Kessler', 'Events', 'drew', 'tallgrassbrew', 18)], 6),
  co('Meadowlark Insurance Partners', 'Insurance', 'new', 'Agency with a community budget.', [ct('Parker Vance', 'Agency owner', 'parker', 'meadowlarkins', 19)], 7),
  co('Silver Aspen Veterinary', 'Veterinary', 'local', 'Two clinics; sponsors 5K races.', [ct('Rowan Ellis', 'Practice owner', 'rowan', 'silveraspenvet', 20)], 5),
  co('Quartzline Sporting Goods', 'Sporting goods', 'local', 'Sells paddles; could run demo days.', [ct('Skyler Moss', 'Store manager', 'skyler', 'quartzline', 21)], 8),
  co('Northwind Roofing Co.', 'Home services', 'new', 'Spring marketing push; likes signage.', [ct('Taylor Brandt', 'Marketing', 'taylor', 'northwindroof', 22)], 6),
  co('Cobalt Ridge Fitness', 'Fitness', 'local', 'Gym next door; cross-promotion.', [ct('Jordan Pike', 'Owner', 'jpike', 'cobaltridge', 23)], 5),
  co('Harvest Table Bistro', 'Restaurant', 'local', 'Caters events; post-match specials.', [ct('Emerson Clay', 'Owner', 'emerson', 'harvesttable', 24)], 5),
  co('Brightwater Pediatrics', 'Clinic', 'new', 'Family health; youth clinic sponsor.', [ct('Hayden Cross', 'Practice administrator', 'hayden', 'brightwaterpeds', 25)], 7),
  co('Lodgepole Financial Advisors', 'Financial services', 'renew', 'Court sponsor since spring; renewal due.', [ct('Sawyer Grant', 'Partner', 'sawyer', 'lodgepolefa', 26)], 9),
  co('Ridgeback Mortgage', 'Bank', 'renew', 'Logo sponsor; asked about a court.', [ct('Blake Rhodes', 'Branch manager', 'blake', 'mesamortgage', 27)], 7),
  co('Foxglove Florals', 'Retail', 'local', 'Event flowers; small budget.', [ct('Reese Carter', 'Owner', 'reese', 'foxglove', 28)], 4),
];
const pk = [{ k: 'court', name: 'Court sponsor', price: 10000, per: 'year', note: 'Sample price' }, { k: 'title', name: 'Title sponsor', price: 20000, per: 'year', note: 'Sample price' }];
writeFileSync(join(LD, 'seed.json'), JSON.stringify({ built: '2026-11-30', leads, offer: [], better: [], packages: pk }));
const org = (name, cat, events, c) => ({ id: 'x' + hex('sample-expo|' + name, 9), pri: 2, cat, name, events, venue: 'Sample venue', size: 'Sample', last: '', why: 'Sample organiser', site: '', route: '', srcs: [], checked: '2026-11-30',
  contacts: [{ best: true, name: c[0], role: c[1], email: c[2] + '@' + c[3] + '.example.com', estat: '', phone: P(c[4]), other: '', srcs: [] }] });
const orgs = [
  org('Cascade Wedding Showcase', 'Bridal & family expos', 'Spring bridal show (sample)', ['Logan Reyes', 'Show manager', 'logan', 'cascadeshow', 31]),
  org('Evergreen Living Expo', 'Senior & health expos', 'Senior living fair (sample)', ['Morgan Ames', 'Organiser', 'mames', 'evergreenexpo', 32]),
  org('Juniper Home & Garden Show', 'Home shows', 'Home show (sample)', ['Kendall Price', 'Exhibitor sales', 'kendall', 'juniperhome', 33]),
  org('Kids Active Fair', 'Youth & sports', 'Youth sports fair (sample)', ['Alexis Ford', 'Director', 'alexis', 'kidsactive', 34]),
];
writeFileSync(join(LD, 'expo-seed.json'), JSON.stringify({ built: '2026-11-30', from: 'sample', orgs, questions: [], venues: [], venueNote: '' }));

/* ---- the web folder, as the tests make it ---- */
const WEB = join(LD, 'web'); mkdirSync(WEB); cpSync(join(ROOT, 'app/api'), join(WEB, 'api'), { recursive: true });
copyFileSync(join(ROOT, 'app/index.html'), join(WEB, 'index.html'));
for (const f of ['manifest.json', 'sw.js', 'icon-192.png']) copyFileSync(join(ROOT, 'app', f), join(WEB, f));
cpSync(join(ROOT, 'app/fonts'), join(WEB, 'fonts'), { recursive: true });
copyFileSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(WEB, 'api/jv-lib.php')); copyFileSync(join(REPO, 'shared/jv-chat/jv-chat.js'), join(WEB, 'jv-chat.js'));
writeFileSync(join(LD, 'fakeweb.json'), JSON.stringify({ pass: [], pages: {}, json: {} }));
const env = { ...process.env, DESK_DATA: LD, DESK_LOOKUP_NOKICK: '1', DESK_FAKE_WEB: join(LD, 'fakeweb.json') };
const php = (args) => execFileSync('php', [join(WEB, 'api/desk.php'), ...args], { encoding: 'utf8', env });
const codeOf = (s) => s.match(/(\d{6})/)[1];
const SELLER = codeOf(php(['addaccount', 'Jordan Lee', 'seller'])); const SELLER2 = codeOf(php(['addaccount', 'Sam Ortiz', 'seller']));

const PORT = 8400 + Math.floor(Math.random() * 300), ORIGIN = 'http://127.0.0.1:' + PORT, API = ORIGIN + '/api/desk.php';
server = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', WEB], { env, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
function client() { let ck = ''; return async (action, body) => { const r = await fetch(`${API}?action=${action}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json', 'X-Desk': '1' } : {}), ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const j = await r.json().catch(() => ({})); if (!j.ok && action !== 'data') throw new Error(action + ': ' + JSON.stringify(j)); return j; }; }
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const later = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const ago = (days, h = 0) => Math.floor(Date.now() / 1000) - days * 86400 - h * 3600;
const A = client(), B = client();
await A('signin', { code: SELLER }); await B('signin', { code: SELLER2 });
const id = (n) => leads.find((l) => l.name === n).id, xid = (n) => orgs.find((o) => o.name === n).id;
const S = 'sponsor', X = 'expo';
const t = (c, w, i, m, out, when, extra = {}) => c('touch', { world: w, id: i, m, out, when, ...extra });
/* Jordan's companies */
await t(A, S, id('Bluestem Family Dental'), 'call', 'noanswer', ago(6)); await t(A, S, id('Bluestem Family Dental'), 'email', 'sent', ago(5), { fu: later(1), fuWhat: 'Call Avery about a court sign' });
await t(A, S, id('Pinewhistle Realty'), 'call', 'talked', ago(4), { note: 'Wants a tour for the agents', fu: later(2), fuWhat: 'Send tour times' });
await A('tour', { world: S, id: id('Pinewhistle Realty'), date: later(3), time: '10:30', who: 'Morgan Tate', note: 'Agent group, 4 people', mins: 30 });
await t(A, S, id('Kestrel Ridge Credit Union'), 'email', 'replied', ago(9)); await A('tour', { world: S, id: id('Kestrel Ridge Credit Union'), date: later(1), time: '14:00', who: 'Riley Banner', mins: 45 });
await A('stage', { world: S, id: id('Kestrel Ridge Credit Union'), stage: 'proposal' }); await A('next', { world: S, id: id('Kestrel Ridge Credit Union'), date: later(4), what: 'Check in on the court proposal' });
await t(A, S, id('Redtail Physical Therapy'), 'voicemail', 'left', ago(2), { fu: later(2), fuWhat: 'Call again' });
await t(A, S, id('Sandstone Auto Group'), 'inperson', 'met', ago(12), { note: 'Met at the dealership' }); await A('stage', { world: S, id: id('Sandstone Auto Group'), stage: 'proposal' });
await A('note', { world: S, id: id('Sandstone Auto Group'), note: 'Interested in the title spot for spring.' });
await t(A, S, id('Quartzline Sporting Goods'), 'text', 'replied', ago(3), { fu: later(0), fuWhat: 'Demo day dates' });
await t(A, S, id('Lodgepole Financial Advisors'), 'call', 'talked', ago(15)); await A('stage', { world: S, id: id('Lodgepole Financial Advisors'), stage: 'signed' });
await t(A, S, id('Harvest Table Bistro'), 'email', 'sent', ago(1));
/* Sam's */
await t(B, S, id('Copperline Coffee Roasters'), 'inperson', 'met', ago(7), { note: 'Dropped off the sponsor sheet' }); await B('tour', { world: S, id: id('Copperline Coffee Roasters'), date: later(5), time: '09:00', who: 'Dana Whitfield', mins: 30 });
await t(B, S, id('Juniper Lane Orthodontics'), 'call', 'noanswer', ago(2), { fu: later(1), fuWhat: 'Try the front desk' });
await t(B, S, id('Tallgrass Brewing Works'), 'email', 'sent', ago(4)); await t(B, S, id('Tallgrass Brewing Works'), 'text', 'sent', ago(2));
await t(B, S, id('Meadowlark Insurance Partners'), 'call', 'talked', ago(10)); await B('stage', { world: S, id: id('Meadowlark Insurance Partners'), stage: 'notnow', back: later(30), why: 'Budget opens in January' });
await t(B, S, id('Silver Aspen Veterinary'), 'voicemail', 'left', ago(5));
await t(B, S, id('Northwind Roofing Co.'), 'email', 'sent', ago(8)); await t(B, S, id('Northwind Roofing Co.'), 'call', 'talked', ago(3), { note: 'Wants spring dates' });
await t(B, S, id('Ridgeback Mortgage'), 'call', 'talked', ago(11)); await B('stage', { world: S, id: id('Ridgeback Mortgage'), stage: 'signed' });
await t(B, S, id('Cobalt Ridge Fitness'), 'linkedin', 'sent', ago(6));
/* expo */
await t(A, X, xid('Cascade Wedding Showcase'), 'call', 'talked', ago(4)); await A('tour', { world: X, id: xid('Cascade Wedding Showcase'), date: later(6), time: '11:00', who: 'Logan Reyes', mins: 60 });
await t(B, X, xid('Evergreen Living Expo'), 'email', 'sent', ago(3), { fu: later(2), fuWhat: 'Send the floor plan' });
await t(A, X, xid('Kids Active Fair'), 'call', 'talked', ago(9)); await A('stage', { world: X, id: xid('Kids Active Fair'), stage: 'quote', amount: 2500, note: 'One Saturday (sample)' });

/* ---- the real names, read only to make sure none shows ---- */
const real = new Set(); const addN = (s) => { s = String(s || '').trim(); if (s.length >= 5 && !/inbox|general|office|front desk|sponsorship/i.test(s)) real.add(s.toLowerCase()); };
const rj = (f) => { const p = join(ROOT, 'desk-data-local', f); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {}; };
for (const l of (rj('seed.json').leads || []).concat(rj('peak-records.json').leads || [])) { addN(l.name); for (const c of l.contacts || []) addN(c.name); }
for (const o of rj('expo-seed.json').orgs || []) { addN(o.name); for (const c of o.contacts || []) addN(c.name); }
for (const a of Object.values(rj('accounts.json').codes || {})) addN(a.name);
for (const n of ['Matthew', 'Brandon', 'Cammie', 'Tyler', 'Nneka', 'Claire', 'Bria', 'Sharpe']) real.add(n.toLowerCase());
const mine = new Set([...leads.flatMap((l) => [l.name, ...l.contacts.map((c) => c.name)]), ...orgs.flatMap((o) => [o.name, o.contacts[0].name]), 'Jordan Lee', 'Sam Ortiz'].map((s) => s.toLowerCase()));
const clash = [...mine].filter((n) => real.has(n)); if (clash.length) { console.error('A sample name matches a real one: ' + clash.join(', ')); process.exit(1); }

/* ---- Chrome ---- */
const CDP = 9500 + Math.floor(Math.random() * 300);
chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=' + CDP, '--user-data-dir=' + PROF, 'about:blank'], { stdio: 'ignore' });
let tg; for (let i = 0; i < 80 && !tg; i++) { try { tg = (await (await fetch('http://127.0.0.1:' + CDP + '/json/list')).json()).find((y) => y.type === 'page'); } catch {} if (!tg) await sleep(200); }
const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let k = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
const send = (m, p = {}) => new Promise((res) => { const i = ++k; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value;
const until = async (e, n = 80) => { for (let i = 0; i < n; i++) { if (await js(e)) return true; await sleep(150); } return false; };
const visible = `(()=>{const c=document.body.cloneNode(true);c.querySelectorAll('script,style,template').forEach(x=>x.remove());return (c.innerText||c.textContent)+' '+c.outerHTML})()`;
const checkNames = async (label) => { const h = (await js(visible)).toLowerCase(); const hit = [...real].filter((n) => h.includes(n)); if (hit.length) { console.error(label + ': real name(s) on screen: ' + hit.join(', ')); process.exit(1); } console.log('  ok  ' + label + ': no real name on screen (' + real.size + ' checked)'); };
const shot = async (file) => { const r = await send('Page.captureScreenshot', { format: 'webp', quality: 82 }); writeFileSync(join(OUT, file), Buffer.from(r.data, 'base64')); console.log('  wrote ' + join(OUT, file)); };
await send('Page.enable');
const signIn = async (w, h, mobile) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
  await send('Network.clearBrowserCookies'); await send('Page.navigate', { url: ORIGIN + '/' }); await until("!!document.querySelector('.signin input')");
  await js(`(()=>{try{localStorage.clear()}catch(e){}const i=document.querySelector('.signin input');i.value='${SELLER}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await until("!!document.querySelector('.tabs [data-tab=leads]')");
  await js("document.querySelector('.tabs [data-tab=leads]').click()"); await until("!!document.querySelector('.list .row, .board, .bhead')"); await sleep(400);
  /* the "What's new" note: Got it (kept on this device); the chat button hidden so it does not cover a card */
  await js("(document.querySelector('[data-act=\\\"note-seen\\\"]')||{click(){}}).click()"); await sleep(300);
  await js("(()=>{const s=document.createElement('style');s.textContent='.jvfab{display:none!important}';document.head.appendChild(s);return 1})()");
  await scrub();
};
/* 17 Dec 2026 (Matthew: clients by TYPE only on the site): the desk's own title and list names say the club's name; on these pictures they read as a
   made-up club, and the run stops if the club's name is still on screen */
const scrub = () => js(`(()=>{const P=[['Peak Sponsor Desk','Sponsor Desk'],['Peak Pickleball','Sample Club'],['Peak sponsors','Current sponsors'],['For Peak','For the club'],['Peak','Club']];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){let t=n.nodeValue;for(const[a,b]of P)t=t.split(a).join(b);if(t!==n.nodeValue)n.nodeValue=t}
document.querySelectorAll('header img, .brand img, .logo, [class*=logo]').forEach(e=>e.style.visibility='hidden');const st=document.createElement('style');st.textContent='[id^=jv],[class^=jv],[class*=" jv"]{display:none!important}';document.head.appendChild(st);return 1})()`);
const checkClub = async (label) => { const t = await js('document.body.innerText'); const m = /peak|pickleball|surge|sixfold|j\.a\.r\.v\.i\.s/i.exec(t || ''); if (m) { console.error(label + ': "' + m[0] + '" still on screen'); process.exit(1); } console.log('  ok  ' + label + ': no client name on screen'); };
await send('Network.enable');
/* desktop: the Leads board */
await signIn(1200, 600, false);
await js("(document.querySelector('.controls [data-view=\"board\"]')||{click(){}}).click()"); await until("document.querySelectorAll('.bhead').length>0"); await sleep(1500);
/* 17 Dec 2026: the Leads page now opens on stage tiles; open one so companies show */
await js(`(()=>{const b=[...document.querySelectorAll('button,[role=button],a')].filter(e=>/Emailed/.test(e.textContent)&&e.getClientRects().length&&e.textContent.length<40)[0];if(b)b.click();return !!b})()`); await sleep(3000);   /* toasts gone */
await scrub(); await checkNames('desktop board'); await checkClub('desktop board'); await shot('sponsor-desk-desktop.webp');
/* phone: the Leads list */
await signIn(390, 700, true);
await js("(document.querySelector('.controls [data-view=\"list\"]')||{click(){}}).click()"); await until("!!document.querySelector('.list .row')"); await sleep(3500);
await scrub(); await checkNames('phone list'); await checkClub('phone list'); await shot('sponsor-desk-phone.webp');
ws.close(); process.exit(0);
