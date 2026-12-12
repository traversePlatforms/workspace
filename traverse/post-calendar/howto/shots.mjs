#!/usr/bin/env node
/* The pictures in the Posts how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures").
     node traverse/post-calendar/howto/shots.mjs [--only=name,...] [--serve]
   One throwaway copy of the server's layout (as test/newsletter-test.mjs builds it): the post calendar as the Sixfold 365 company app, and
   the field app's api with a DRY-RUN mailbox and five made-up people, so the newsletter preview is the real one and nothing can leave. Made-up
   sign-ins: Matthew Sharpe (admin), Casey Brooks (the company's approver), Claude drafts (editor), Taylor Reed (view only). Made-up posts with
   drawn cards (no photos of anyone's home). No Meta, no LinkedIn: the Graph address points nowhere. Pictures into howto/shots/. */
import { spawn, execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep, sharp } from '../../../shared/howto/kit.mjs';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..'), REPO = resolve(ROOT, '../..'), OUT = join(HERE, 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), SERVE = process.argv.includes('--serve');
const T = mkdtempSync(join(tmpdir(), 'howto-posts-')), SITE = join(T, 'site'), PUB = 'posts-howto';
const mk = (rel, s) => { const f = join(SITE, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
mkdirSync(join(SITE, 'public_html', PUB, 'media'), { recursive: true });
for (const f of ['index.html', 'manifest.json', 'sw.js', 'onboard.js', 'icon-192.png', 'apple-touch-icon.png']) cpSync(join(ROOT, 'app', f), join(SITE, 'public_html', PUB, f));
cpSync(join(ROOT, 'app', 'api'), join(SITE, 'public_html', PUB, 'api'), { recursive: true });
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(REPO, 'shared/jv-chat/jv-chat.js'), join(SITE, 'public_html', PUB, 'jv-chat.js')); cpSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
mkdirSync(join(SITE, 'post-calendar-data', 'private'), { recursive: true });
/* the field app's api, for the newsletter preview: made-up people, a DRY-RUN mailbox */
mkdirSync(join(SITE, 'public_html', 'api'), { recursive: true });
for (const f of readdirSync(join(REPO, 'traverse/app/api'))) if (f.endsWith('.php')) cpSync(join(REPO, 'traverse/app/api', f), join(SITE, 'public_html/api', f));
const NOW = Math.floor(Date.now() / 1000), DAY = 86400;
mk('sixfold-private/rounds-codes.php', "<?php\nreturn ['session_key' => '" + randomBytes(32).toString('hex') + "', 'session_days' => 45, 'people' => []];\n");
mk('sixfold-private/a365-mail.json', JSON.stringify({ user: 'howto@example.com', pass: 'not-a-password', from: 'hello@example.com', reply_to: 'office@example.com', dryrun: true }));
mk('sixfold-data/rounds/company.json', JSON.stringify({ name: 'Sixfold 365', short: 'Sixfold', phone: '(555) 010-0100', email: 'office@example.com', features: { walkdesk: true }, a365: { name: 'Sixfold 365', phone: '(555) 010-0199', web: '365aeration.com', base: [39.65, -104.99], radius: 45 } }));
mk('sixfold-data/rounds/index.json', '{"regions":[]}');
mk('sixfold-data/leads/leads.log', ['Alex Alpha', 'Bea Bravo', 'Cal Charlie', 'Dee Delta', 'Eve Echo'].map((n, i) => JSON.stringify({ id: 'w2026121200000' + i + 'abc00' + i, name: n, phone: '555010010' + i, email: n.split(' ')[0].toLowerCase() + i + '@example.com', src: 'a365web', town: 'Testville', at: NOW - 40 * DAY, by: 'howto' })).join('\n') + '\n');
mk('sixfold-data/rounds/newsletter.json', JSON.stringify({ address: '100 Example Ave, Englewood, CO 80110', issues: [] }));

const port = 23000 + Math.floor(Math.random() * 2000), ORIGIN = 'http://127.0.0.1:' + port, U = ORIGIN + '/' + PUB + '/';
const env = { ...process.env, PC_SITE: SITE, PC_PUBLIC: PUB, PC_COMPANY: 'sixfold', PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/', PC_LI_API: 'http://127.0.0.1:9/', PC_LI_OAUTH: 'http://127.0.0.1:9/', TRAV_MAIL_MOCK: join(T, 'mail.jsonl'), NL_FAST: '1' };
const php = spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const stop = () => { try { php.kill(); } catch {} rmSync(T, { recursive: true, force: true }); };
const runPhp = (args) => new Promise((r) => execFile('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...args], { env }, (e, so) => r(so)));
for (let i = 0; i < 60; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
const code = async (n, role, extra = []) => (await runPhp(['addaccount', n, role, ...extra, '--code-only'])).trim();
const CODE = { M: await code('Matthew Sharpe', 'admin'), A: await code('Casey Brooks', 'client', ['--clients', 'sixfold']), E: await code('Claude drafts', 'editor'), V: await code('Taylor Reed', 'viewer', ['--clients', 'sixfold']) };
const client = () => { let ck = ''; return async (a, b, q = '') => { const o = { method: b ? 'POST' : 'GET', headers: { Cookie: ck } }; if (b instanceof FormData) { o.body = b; o.headers['X-PC'] = '1'; } else if (b) { o.body = JSON.stringify(b); o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; }
  const r = await fetch(ORIGIN + '/' + PUB + '/api/cal.php?action=' + a + q, o); const sc = r.headers.get('set-cookie'); if (sc && /postcal=/.test(sc)) ck = sc.split(';')[0]; return r.json().catch(() => ({ ok: false })); }; };
const M = client(), A = client(), E = client();
await M('signin', { code: CODE.M }); await A('signin', { code: CODE.A }); await E('signin', { code: CODE.E });

/* drawn cards (made up, no photos): a colour, two lines of words */
const card = (bg, a, b) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="${bg}"/><rect x="70" y="70" width="940" height="1210" rx="40" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="6"/>
  <text x="540" y="600" font-family="Arial" font-weight="700" font-size="96" fill="#fff" text-anchor="middle">${a}</text><text x="540" y="740" font-family="Arial" font-size="60" fill="#fff" fill-opacity=".85" text-anchor="middle">${b}</text></svg>`)).png().toBuffer();
const up = async (id, buf) => { const fd = new FormData(); fd.append('id', id); fd.append('file', new Blob([buf], { type: 'image/png' }), 'card.png'); return E('upload', fd); };
const wd = (n, dow) => { const d = new Date(); d.setDate(d.getDate() + 1); let k = 0; for (;;) { if (d.getDay() === dow && ++k === n) break; d.setDate(d.getDate() + 1); } return d.toISOString().slice(0, 10).replace(/T.*/, '') && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const P = {};
const post = async (k, o, img) => { const r = await E('create', { client: 'sixfold', targets: ['fb', 'ig'], time: '15:00', ...o }); P[k] = r.id; if (img) await up(r.id, await card(...img)); return r.id; };
await post('water', { fb: 'Winter watering: once a month when it is above 40 F.\n\nWater early in the day so it soaks in before night.', ig: 'Winter watering: once a month above 40 F. #lawncare', date: wd(1, 2) }, ['#2f5d2c', 'Winter watering', 'Once a month above 40 F']);
await post('snow', { fb: 'Snow mold shows up as grey or pink patches in spring. A light rake helps the grass dry out.', ig: 'Snow mold: rake it lightly in spring.', date: wd(1, 4) }, ['#4c7a3f', 'Snow mold', 'What to do in spring']);
await post('plan', { fb: 'Planning spring aeration? Booking opens in February.', ig: 'Spring aeration booking opens in February.', date: wd(2, 2) }, ['#e4703a', 'Plan ahead', 'Spring aeration']);
await post('event', { fb: 'See us at the home and garden show this weekend.', ig: 'Home and garden show this weekend.', date: wd(2, 4) }, ['#0e1512', 'Home &amp; garden show', 'Booth 12']);
await post('tips', { fb: 'Three quick lawn tips for the cold months.', ig: 'Three lawn tips for winter.', date: wd(3, 2) }, ['#2f5d2c', 'Three winter tips', 'For your lawn']);
const ps = await E('create', { client: 'sixfold', type: 'photoset', fb: 'This week on the job.', ig: 'This week on the job.', targets: ['fb', 'ig'], date: wd(1, 6), time: '14:00' }); P.set = ps.id;
await up(ps.id, await card('#4c7a3f', 'Before', 'Front lawn')); await up(ps.id, await card('#2f5d2c', 'After', 'Front lawn'));
/* one approved by the approver, one waiting on changes, one keeps its date */
await A('approve', { id: P.water }); await A('request', { id: P.snow, text: 'Say "a light rake" in the first line.' });
await M('pin', { id: P.event, on: true });
/* the newsletter (Sixfold 365 only), a draft for the 1st of next month */
const n1 = new Date(); n1.setMonth(n1.getMonth() + 1, 1);
const nl = await E('create', { client: 'sixfold', type: 'newsletter', subject: 'Winter lawn notes from Sixfold 365', pre: 'Winter watering and a spring list', body: '# Winter lawn notes\n\nA short hello for everyone who got in touch.\n\n## Winter watering\n\nWater once a month when it is above 40 F.\n\n## ! Spring list\n\nReply to get on the spring list.', date: `${n1.getFullYear()}-${String(n1.getMonth() + 1).padStart(2, '0')}-01`, time: '09:00' }); P.nl = nl.id;
console.log('posts made: ' + Object.keys(P).join(', '));

const c = await chrome({ out: OUT });
const signIn = async (who) => { await c.clearCookies(); await c.go(U, 'document.readyState==="complete"', 400); await c.js(`(()=>{try{localStorage.setItem('sixfold.theme','light')}catch(e){}return 1})()`);
  await c.js(`(()=>{document.getElementById('code').value=${JSON.stringify(CODE[who])};document.getElementById('sf').requestSubmit();return 1})()`); await c.waitFor(`!document.getElementById('app').hidden&&document.querySelector('#main').children.length>0`, 'signed in'); await sleep(900); await c.help(); };
const openPost = async (id) => { await c.tap(`document.querySelector('[data-p="${id}"]')`, 1200); };
if (SERVE) { await signIn('M'); console.log('serving ' + U + ' (Ctrl+C stops)'); await new Promise(() => {}); }
const S = []; const def = (n, fn) => S.push([n, fn]);
def('p-signin.png', async () => { await c.clearCookies(); await c.size(390, 700, true); await c.go(U, 'document.readyState==="complete"', 600);
  await c.shot('p-signin.png', { maxW: 780, area: `document.getElementById('sf')`, pad: 20, marks: [{ el: `document.getElementById('code')`, n: 1 }] }); await c.size(1280, 860); });
def('p-list.png', async () => { await signIn('A');
  await c.shot('p-list.png', { scroll: false, area: `[...document.querySelector('#main').children].slice(0, 9)`, marks: [
    { el: `$q('#newp')`, n: 1, pad: 2 }, { el: `$q('.card .pill',/approved/i)`, n: 2, pad: 2 }, { el: `$q('.card .pill',/changes/i)`, n: 3, pad: 2 }, { el: `$q('.pill.s-keep')`, n: 4, pad: 2 }] }); });
def('p-post.png', async () => { await signIn('A'); await openPost(P.plan);
  await c.shot('p-post.png', { scroll: false, area: `[...$qa('#sheet .box').slice(0, 2)]`, marks: [{ el: `$q('#sheet button',/^Approve/)`, n: 1, pad: 2 }] });
  await c.shot('p-request.png', { scroll: false, area: `$q('#sheet .box',/Request changes/)`, marks: [{ el: `$q('#sheet .box',/Request changes/).querySelector('textarea')`, n: 1, pad: 2 }, { el: `$q('#sheet button',/Attach photos/)`, n: 2, pad: 2 }, { el: `$q('#sheet button',/Send request/)`, n: 3, pad: 2 }] });
  await c.shot('p-preview.png', { scroll: false, area: `$q('#sheet .box',/^\\s*Preview/)`, maxW: 1000 }); });
def('p-tools.png', async () => { await signIn('A'); await openPost(P.tips);
  await c.shot('p-tools.png', { scroll: false, area: `$q('#sheet .box',/Keep on its date/)`, marks: [{ el: `$q('#sheet label.keep')`, n: 1, pad: 2 }, { el: `document.getElementById('pskip')`, n: 2, pad: 2 }, { el: `document.getElementById('premove')`, n: 3, pad: 2 }] }); });
def('p-skip.png', async () => { await signIn('A'); await openPost(P.water); await c.tap(`document.getElementById('pskip')`, 1500);
  await c.shot('p-skip.png', { scroll: false, area: `$qa('#sheet .box')`, marks: [{ el: `$q('#sheet button',/^Move|^Skip/)`, n: 1, pad: 2 }] }); });
def('p-nl.png', async () => { await signIn('M'); await openPost(P.nl); await sleep(1500);
  await c.shot('p-nl.png', { scroll: false, area: `[...$qa('#sheet .box').slice(0, 1)]`, marks: [{ el: `$q('#sheet button',/Approve/)`, n: 1, pad: 2 }] });
  await c.shot('p-nl-preview.png', { scroll: false, area: `document.querySelector('#sheet .nlpv')`, maxW: 1100 }); });
def('p-nl-approver.png', async () => { await signIn('A'); await openPost(P.nl); await sleep(1500);
  await c.shot('p-nl-approver.png', { scroll: false, area: `[$qa('#sheet .box')[0]]`, marks: [{ el: `$qa('#sheet .box')[0]`, n: 1, pad: 1 }] }); });
def('p-menu.png', async () => { await signIn('A'); await c.tap(`document.getElementById('pick')`, 600);
  await c.shot('p-menu.png', { area: `[document.querySelector('header')||document.getElementById('pick'), document.getElementById('mbox')]`, marks: [{ el: `$q('#mbox button',/How to use/)`, n: 1, pad: 1, side: 'br' }, { el: `$q('#mbox button',/Posting days/)`, n: 2, pad: 1 }] }); });
def('p-days.png', async () => { await signIn('A'); await c.tap(`document.getElementById('pick')`, 500); await c.tap(`$q('#mbox button',/Posting days/)`, 1200);
  await c.shot('p-days.png', { scroll: false, area: `$qa('#sheet .box')` }); });
def('p-drafter.png', async () => { await signIn('E'); await openPost(P.plan);
  await c.shot('p-drafter.png', { scroll: false, area: `[$qa('#sheet .box')[0]]` }); });
def('p-phone.png', async () => { await signIn('A'); await c.size(390, 844, true); await c.go(U, 'document.readyState==="complete"', 1500);
  await c.shot('p-phone.png', { maxW: 780 }); await c.size(1280, 860); });
try { const failed = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : '')); if (c.errors.length) console.log('page errors: ' + c.errors.slice(0, 3).join(' | ')); }
finally { await c.close(); stop(); }
