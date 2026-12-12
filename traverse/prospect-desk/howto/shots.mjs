#!/usr/bin/env node
/* Pictures for the Prospect Desk how-to (12 Dec 2026). A throwaway copy of the desk on PHP's own server with an INVENTED seed (made-up
   companies, 555 phones, @example.com emails; the real seed is never read), invented website leads in the Peak hand-off file, its own
   sign-in codes (never printed) and a mail stand-in (nothing sent). Shots go to howto/shots/.
     node traverse/prospect-desk/howto/shots.mjs [--only=name,name] [--probe] */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep } from '../../../shared/howto/kit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'howto', 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), PROBE = process.argv.includes('--probe');
const T = mkdtempSync(join(tmpdir(), 'pd-howto-')), WWW = join(T, 'www'), DATA = join(T, 'data');
mkdirSync(WWW); mkdirSync(join(DATA, 'handoff'), { recursive: true });
cpSync(join(ROOT, 'app'), join(WWW, 'prospects-test'), { recursive: true }); cpSync(join(ROOT, 'go'), join(WWW, 'go'), { recursive: true });
try { cpSync(join(ROOT, '../../shared/jv-chat/jv-chat.js'), join(WWW, 'prospects-test/jv-chat.js')); } catch {}

/* ---- the invented seed ---- */
const CO = [
  ['Summit Shield Roofing', 'roofing', 'Lakewood', 'A'], ['Bright Ridge Solar', 'solar', 'Littleton', 'A'], ['Front Range Pest Pros', 'pest', 'Arvada', 'B'],
  ['Clearwater Lawn & Tree', 'yards', 'Englewood', 'A'], ['Iron Gate Security', 'security', 'Aurora', 'B'], ['Mesa Top Roofing & Solar', 'roofsolar', 'Golden', 'A'],
  ['Prairie Fox Pest Control', 'pest', 'Parker', 'B'], ['Copper Leaf Landscaping', 'yards', 'Centennial', 'B'], ['High Country Exteriors', 'roofing', 'Westminster', 'B'],
  ['Sunline Energy Co.', 'solar', 'Thornton', 'B'], ['Guardian Bell Alarms', 'security', 'Highlands Ranch', 'C'], ['Aspen Hollow Roofing', 'roofing', 'Castle Rock', 'A'],
  ['Juniper Lawn Care', 'yards', 'Broomfield', 'B'], ['Rocky Hearth Pest', 'pest', 'Lone Tree', 'C'], ['Bluebird Roof Works', 'roofing', 'Wheat Ridge', 'B'],
  ['Northstar Solar Partners', 'solar', 'Longmont', 'B'], ['Cedar Point Yard Co.', 'yards', 'Louisville', 'C'], ['Granite Peak Roofing', 'roofing', 'Erie', 'A']
];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const leads = CO.map(([name, trade, city, grade], i) => ({ id: (0x1a2b3c0000 + i * 7919).toString(16).slice(0, 10), name, trade, type: 'LLC', city, zip: '80' + String(110 + i), formed: String(2008 + (i % 12)),
  where: 'in our towns', phone: '(303) 555-01' + String(10 + i).padStart(2, '0'), email: 'office@' + slug(name) + '.example.com', emailOk: 'yes', site: 'https://' + slug(name) + '.example.com/',
  score: grade === 'A' ? 80 - i : grade === 'B' ? 55 - i : 30, grade, why: ['in our towns', 'phone and email', 'a door-to-door trade'] }));
writeFileSync(join(DATA, 'seed.json'), JSON.stringify({ built: '2026-12-12', from: 'howto (invented)', leads }));
const now = Math.floor(Date.now() / 1000);
const put = (name, x = {}) => JSON.stringify({ v: 1, from: 'peak', do: 'put', at: now - 3600, nk: name, name, site: 'https://' + slug(name) + '.example.com/', note: 'Site is broken on phones', by: 'Ad Research', marked: now - 3600, state: 'kept', card: 'c:' + name.length, seen: [{ type: 'facebook', date: '2026-12-10', link: 'https://facebook.com/example' }], phone: '7195550142', email: 'owner@' + slug(name) + '.example.com', town: 'Colorado Springs', ...x });
writeFileSync(join(DATA, 'handoff', 'peak-website-leads.jsonl'), [put('Willow Creek Bakery'), put('Fountain Valley Auto Glass', { note: 'No website, only a Facebook page' }), put('Pikes View Dental', { state: 'rejected', card: '', note: 'Old site, no booking' })].join('\n') + '\n');

const env = { ...process.env, DESK_DATA: DATA, DESK_MAIL_MOCK: join(T, 'mail.jsonl'), DESK_FOLDER: 'prospects-test', DESK_JV_TOOL: '/bin/true' };
const desk = (a) => execFileSync('php', [join(WWW, 'prospects-test/api/desk.php'), ...a], { env, encoding: 'utf8' });
const CODE = { admin: desk(['addaccount', 'Matthew Sharpe', 'admin']).match(/(\d{6})/)[1], outreach: desk(['addaccount', 'Claire', 'outreach']).match(/(\d{6})/)[1] };
const PORT = 8600 + Math.floor(Math.random() * 300), U = `http://127.0.0.1:${PORT}/prospects-test/`;
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', WWW], { env, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { await fetch(U); break; } catch { await sleep(150); } }
let ck = ''; const api = async (who, action, body) => { const r = await fetch(U + 'api/desk.php?action=' + action, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Desk': '1', cookie: ck }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; return r.json().catch(() => ({})); };

const c = await chrome({ out: OUT });
const stop = async () => { await c.close(); php.kill(); await sleep(300); rmSync(T, { recursive: true, force: true }); };
const signIn = async (who) => {
  await c.clearCookies(); await c.go(U, `!!document.querySelector('.signin input')`, 400);
  await c.js(`(()=>{try{localStorage.setItem('pdesk.theme','light')}catch(e){}const i=document.querySelector('.signin input');i.value=${JSON.stringify(CODE[who])};document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await sleep(2500); await c.help();
};
const tab = async (re) => { await c.tap(`[...document.querySelectorAll('.tabs button, nav button')].find(b=>b.getClientRects().length&&${re}.test(b.textContent))`, 1200); };
try {
  await signIn('admin');
  /* a little history: a call with a follow-up and a status, so Home and Leads have something to show */
  await c.js(`(async()=>{const call=(a,b)=>fetch('api/desk.php?action='+a,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Desk':'1'},body:JSON.stringify(b)}).then(r=>r.json());
    const ids=${JSON.stringify(leads.map((l) => l.id))};const d=new Date();d.setDate(d.getDate()+2);const fu=d.toISOString().slice(0,10);
    await call('status',{id:ids[0],status:'called'}).catch(()=>0);await call('note',{id:ids[0],text:'Spoke to the office manager. Call back Monday.'}).catch(()=>0);
    await call('status',{id:ids[1],status:'interested'}).catch(()=>0);await call('status',{id:ids[3],status:'demo'}).catch(()=>0);return 1})()`);
  await sleep(500);
  if (process.argv.includes('--visible')) {   /* 12 Dec 2026: How to use sits in the top bar without opening anything, 1366 and 390, admin and outreach */
    const { checkVisible } = await import('../../../shared/howto/visible.mjs'); let bad = 0;
    for (const who of ['admin', 'outreach']) { await signIn(who); bad += await checkVisible(c, { name: 'Prospect Desk (' + who + ')', sel: '#howto', pdf: 'api/desk.php?action=howto&k=all', shotName: 'vis-' + who }); }
    process.exitCode = bad ? 1 : 0;
  } else if (PROBE) {
    const tabs = await c.js(`[...document.querySelectorAll('.tabs button, nav button')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())`); console.log('admin tabs:', tabs.join(' / '));
    for (const t of tabs) { await tab(new RegExp('^' + t.replace(/[^\w ]/g, '.').slice(0, 12))); await c.shot('probe-admin-' + t.replace(/\W+/g, '') + '.png', {}); }
    await signIn('outreach'); const t2 = await c.js(`[...document.querySelectorAll('.tabs button, nav button')].filter(b=>b.getClientRects().length).map(b=>b.textContent.trim())`); console.log('outreach tabs:', t2.join(' / '));
    for (const t of t2) { await tab(new RegExp('^' + t.replace(/[^\w ]/g, '.').slice(0, 12))); await c.shot('probe-out-' + t.replace(/\W+/g, '') + '.png', {}); }
  } else {
    const S = (await import('./shot-list.mjs')).default({ c, tab, signIn, U, sleep });
    const failed = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : ''));
  }
} finally { await stop(); }
