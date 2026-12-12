#!/usr/bin/env node
/* The pictures in Peak's Emails how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures").
     node assistant/outbox/howto/shots.mjs [--only=name,...]     pictures into assistant/outbox/howto/shots/
   Builds the four Emails apps the way they go up (tools/assemble.mjs) into a temp folder, gives Peak's app a throwaway Outbox code, the Peak
   automations seed, two made-up workspace users (Casey Brooks, approver; Taylor Reed, viewer), made-up sender log lines (invented companies,
   @example.com) and a stand-in Microsoft connection, runs it on PHP's own server and takes the pictures with shared/howto/kit.mjs. Nothing
   real, nothing sent (this build has no sender for automations; the Peak sender is never started here). The temp folder is deleted at the end. */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep, sharp } from '../../../shared/howto/kit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../../..'), OUT = join(HERE, 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const R = mkdtempSync(join(tmpdir(), 'howto-emails-')), PUB = join(R, 'public_html');
const env = { ...process.env, HOME: R }; delete env.OUTBOX_INSTANCE;
const OWNER = 'HOWTO' + Math.random().toString(36).slice(2, 10).toUpperCase(), APPR = 'APPR' + Math.random().toString(36).slice(2, 12).toUpperCase(), VIEW = 'VIEW' + Math.random().toString(36).slice(2, 12).toUpperCase(), EDIT = 'EDIT' + Math.random().toString(36).slice(2, 12).toUpperCase();
execFileSync('node', [join(REPO, 'assistant/outbox/tools/assemble.mjs'), PUB], { stdio: 'ignore' });
const A = join(PUB, 'outbox-092b0f');
execFileSync('php', [join(A, 'cli.php'), 'setcode'], { input: OWNER, env });
const cli = (args, input) => execFileSync('php', [join(A, 'auto/cli.php'), ...args], { input, env, encoding: 'utf8' });
cli(['init']); cli(['seed', 'peak']);
cli(['adduser', 'casey', 'Casey Brooks'], APPR); cli(['role', 'casey', 'peak', 'approver']);
cli(['adduser', 'taylor', 'Taylor Reed'], VIEW); cli(['adduser', 'morgan', 'Morgan Lee'], EDIT); cli(['role', 'morgan', 'peak', 'editor']); cli(['role', 'taylor', 'peak', 'viewer']);
/* the Peak sender's data: invented sends only */
const mk = (rel, s) => { const f = join(R, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
mkdirSync(join(PUB, 'peak-desk-28d38d/api'), { recursive: true });
for (const f of ['desk-store.php', 'desk-inbox.php', 'webpush.php', 'desk-hiring.php', 'desk-staffmail.php']) copyFileSync(join(REPO, 'matthew/peak-pickleball-sponsorship/app/api', f), join(PUB, 'peak-desk-28d38d/api', f));
for (const [f, c] of [['seed.json', '{"leads":[]}'], ['expo-seed.json', '{"leads":[]}'], ['events.log', ''], ['desk-settings.json', '{"tourmail":{"on":true}}'], ['peak-records.json', '{"leads":[]}'], ['scans.json', '{}']]) mk('peak-desk-data/' + f, c);
mk('peak-mail-data/app.json', JSON.stringify({ client_id: '11111111-2222-3333-4444-555555555555', tenant: '66666666-7777-8888-9999-000000000000', secret: 'stand-in' }));
const N = Math.floor(Date.now() / 1000), ev = [{ t: 'import', by: 'howto', at: N - 90000 }];
[['Kestrel Creek Dental', 'Jordan Ellis'], ['Bluestem Auto Care', 'Sam Ortiz'], ['Copper Hollow Coffee Co.', 'Jordan Ellis']].forEach(([co, by], i) => {
  ev.push({ t: 'tourmail', ref: 'tc-howto-' + i, to: `contact${i}@example.com`, method: 'REQUEST', seq: 0, w: 'sponsor', org: 'o' + i, company: co, tid: 't' + i, by, ok: true, at: N - 3600 * (i * 20 + 2) });
  ev.push({ t: 'deskmail', ref: 'dm' + String(i).padStart(10, '0'), to: `owner${i}@example.com`, w: 'sponsor', org: 'o' + i, company: co, by, subject: 'Following up', ok: true, at: N - 3600 * (i * 30 + 1) });
});
mk('peak-mail-data/events.log', ev.map((e) => JSON.stringify(e)).join('\n') + '\n'); mk('peak-mail-data/run.log', 'idle\n');
execFileSync('php', ['-r', "require 'lib.php'; pmW('ms.json', ['email' => 'partnerships@example.com', 'name' => 'Peak Partnerships', 'status' => 'ok', 'tok' => pmSeal(['r' => 'RT', 'a' => 'AT', 'x' => time() + 360000]), 'at' => time(), 'refreshed' => time()]);"], { cwd: join(A, 'peak'), env });

const PORT = 18900 + Math.floor(Math.random() * 500), U = `http://127.0.0.1:${PORT}/outbox-092b0f/`;
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { await fetch(U); break; } catch { await sleep(150); } }
const stop = () => { try { php.kill(); } catch {} rmSync(R, { recursive: true, force: true }); };

/* as Matthew (Outbox's own code): a postal address, new words on one automation (no placeholders), sent for approval, one comment */
const client = () => { const ck = []; return async (a, b, q = '') => { const r = await fetch(U + 'auto/api.php?action=' + a + q, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-OB': '1', Cookie: ck.join('; ') }, body: b ? JSON.stringify(b) : undefined }); for (const c of r.headers.getSetCookie?.() || []) ck.push(c.split(';')[0]); return r.json(); }; };
const M = client(); await M('signin', { code: OWNER });
await M('settings', { w: 'peak', settings: { address: '100 Example Way, Colorado Springs, CO 80903' } });
const st = await M('state', null, '&w=peak');
const words = async (id) => { const a = st.automations.find((x) => x.id === id); for (let si = 0; si < a.steps.length; si++) { const s = a.steps[si]; if (s.ch === 'sms' || s.unwired) continue; const v = s.versions.at(-1);
  const blocks = v.blocks.filter((b) => !(b.t === 'text' && /^\[DRAFT/.test(b.v))).map((b) => (b.t === 'text' ? { ...b, v: b.v.replace(/\[[^\]]*\]/g, 'Peak Pickleball') } : b));
  await M('save', { w: 'peak', a: id, s: si, subject: v.subject.replace(/\[[^\]]*\]/g, ''), pre: (v.pre || '').replace(/\[[^\]]*\]/g, ''), blocks, design: v.design, note: 'New words' }); } };
await words('google-review'); await M('state-to', { w: 'peak', a: 'google-review', to: 'Shadow' }); const sa = await M('state-to', { w: 'peak', a: 'google-review', to: 'Awaiting approval' });
if (!sa.ok) console.log('  (could not send for approval: ' + sa.error + ')');
await M('comment', { w: 'peak', a: 'google-review', text: 'New words from the brand kit. Ready for a look.' });

const c = await chrome({ out: OUT });
const signIn = async (code) => { await c.clearCookies(); await c.go(U); await c.js(`fetch('auto/api.php?action=signin',{method:'POST',headers:{'Content-Type':'application/json','X-OB':'1'},body:JSON.stringify({code:${JSON.stringify(code)}})}).then(r=>r.json())`); };
const open = (h, wait = 1600) => c.go(U + '?w=peak' + h, 'document.readyState==="complete"&&!/Loading/.test(document.querySelector("#view").innerText)', wait);
const S = [];
const def = (n, fn) => S.push([n, fn]);
def('e-signin.png', async () => { await c.clearCookies(); await c.size(390, 700, true); await c.go(U); await sleep(600);
  await c.shot('e-signin.png', { maxW: 780, area: `[document.querySelector('header'), $q('button',/Sign in/)]`, pad: 16, marks: [{ el: `document.querySelector('#code, input[type=password], input')`, n: 1 }, { el: `$q('button',/Sign in/)`, n: 2 }] }); await c.size(1280, 860); });
def('e-header.png', async () => { await signIn(APPR); await open('#/automations');
  await c.shot('e-header.png', { area: `[document.querySelector('header'), document.querySelector('.navw')]`, pad: 6, marks: [
    { el: `document.querySelector('#pkhome')`, n: 1 }, { el: `document.querySelector('.ws')`, n: 2 }, { el: `document.querySelector('#nav')`, n: 3, side: 'bl' }, { el: `document.querySelector('#who')`, n: 4 }] }); });
def('e-automations.png', async () => { await signIn(APPR); await open('#/automations');
  await c.shot('e-automations.png', { area: `(()=>{const k=[...document.querySelectorAll('#view > *')];const i=k.findIndex(e=>e.tagName==='TABLE'||e.querySelector('table'));const t=k[i];return k.slice(0,i<0?6:i).concat([...(t?t.querySelectorAll('tr'):[])].slice(0,6))})()`, marks: [
    { el: `$q('#view select',/Draft/)`, n: 1 }, { el: `$q('#view tr, #view .row',/Thank you for visiting/)`, n: 2, pad: 1 }] }); });
def('e-drawer.png', async () => { await signIn(APPR); await open('#/automations/google-review', 2000);
  await c.shot('e-drawer.png', { area: `document.querySelector('#dr')`, pad: 0 }); });
def('e-approvals.png', async () => { await signIn(APPR); await open('#/approvals');
  await c.shot('e-approvals.png', { area: `[...document.querySelectorAll('#view > *')].slice(0, 4)`, marks: [
    { el: `$q('#view button',/Approve/)`, n: 1 }, { el: `$q('#view button',/Ask for changes/)`, n: 2 }, { el: `document.querySelector('#view textarea')`, n: 3 }, { el: `$q('#view a, #view button',/Open in the editor/)`, n: 4, pad: 2 }] }); });
def('e-editor.png', async () => { await signIn(EDIT); await open('#/edit/google-review/0', 2500);
  await c.shot('e-editor.png', { area: `[...document.querySelectorAll('#view > *')]`, maxW: 1400, marks: [
    { el: `$q('#view button',/^Save$/)`, n: 1, pad: 2 }, { el: `$q('#view input')`, n: 2, pad: 2 }, { el: `$qa('#view button',/^\\+ (Text|Image|Button|Divider|Spacer)$/)`, n: 3, pad: 2 }, { el: `$q('#view button',/^\\s*Phone/)`, n: 4, pad: 2 }] });
  const f = join(OUT, 'e-editor.png'), m = await sharp(f).metadata(); const b = await sharp(f).extract({ left: 0, top: 0, width: m.width, height: Math.min(m.height, Math.round(m.width * 0.98)) }).toBuffer(); await sharp(b).toFile(f); });
def('e-newsletters.png', async () => { await signIn(APPR); await open('#/blasts');
  await c.shot('e-newsletters.png', { area: `[...document.querySelectorAll('#view > *')]` }); });
def('e-results.png', async () => { await signIn(APPR); await open('#/results');
  await c.shot('e-results.png', { area: `[...document.querySelectorAll('#view > *')].slice(0, 6)` }); });
def('e-viewer.png', async () => { await signIn(VIEW); await open('#/approvals');
  await c.shot('e-viewer.png', { area: `[document.querySelector('header'), ...[...document.querySelectorAll('#view > *')].slice(0, 3)]`, marks: [{ el: `document.querySelector('#who')`, n: 1 }] }); });
def('e-sending.png', async () => { await c.clearCookies(); await c.go(U); await c.js(`(()=>{document.querySelector('#code').value=${JSON.stringify(OWNER)};document.querySelector('#go').click();return 1})()`); await sleep(2500);
  await open('#/sending', 2500);
  await c.shot('e-sending.png', { area: `[document.querySelector('#view h1, #view h2'), $qa('#view p, #view div',/^Microsoft:/).pop()]`, marks: [{ el: `$qa('#view p, #view div',/^Microsoft:/).pop()`, n: 1, pad: 2 }] }); });
def('e-sending-list.png', async () => { await open('#/sending', 2500);
  await c.shot('e-sending-list.png', { area: `[document.querySelector('#view table')]`, marks: [{ el: `[...document.querySelectorAll('#view table tbody tr')].map(r=>r.querySelector('.sw, input[type=checkbox], [role=switch]')).filter(Boolean)`, n: 1 }] }); });
def('e-phone.png', async () => { await signIn(APPR); await c.size(390, 844, true); await open('#/approvals');
  await c.shot('e-phone.png', { maxW: 780 }); await c.size(1280, 860); });

if (process.argv.includes('--visible')) {   /* 12 Dec 2026: How to use in the header without opening anything, 1366 and 390, for Matthew's Outbox code and for each workspace role */
  copyFileSync(join(HERE, 'peak-emails-how-to.pdf'), join(R, 'outbox-data', 'how-to-use.pdf'));
  const { checkVisible } = await import('../../../shared/howto/visible.mjs'); let bad = 0;
  try {
    for (const [who, code] of [['Matthew (Outbox code)', OWNER], ['approver', APPR], ['viewer', VIEW], ['editor', EDIT]]) {
      await signIn(code); await open('#/automations'); await sleep(500);
      bad += await checkVisible(c, { name: 'Peak Emails, ' + who, sel: '#howto', pdf: 'auto/howto.php', shotName: 'vis-' + who.split(' ')[0] });
    }
  } finally { await c.close(); stop(); }
  process.exit(bad ? 1 : 0);
}
try { const failed = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : '')); if (c.errors.length) console.log('page errors: ' + c.errors.slice(0, 3).join(' | ')); }
finally { await c.close(); stop(); }
