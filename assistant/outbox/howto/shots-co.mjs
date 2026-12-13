#!/usr/bin/env node
/* The pictures in Sixfold's and Surge's Emails how-tos (13 Dec 2026, Matthew: "For Sixfold: Sixfold app, Post calendar, Emails. For Surge: Post
   calendar, Hiring desk, Emails").
     node assistant/outbox/howto/shots-co.mjs sixfold|surge [--only=name,...]     pictures into assistant/outbox/howto/shots/<co>-*.png
   Builds the Emails apps the way they go up (tools/assemble.mjs) into a temp folder, gives the company's app a throwaway Outbox code (Matthew's
   own sign-in, never printed), for Sixfold the Sixfold automations seed (draft placeholders) and a made-up approver (Casey Brooks), runs it on
   PHP's own server and takes the pictures with shared/howto/kit.mjs. No customer data exists in the temp folder, so the Sending lists show
   only the email kinds and zero counts. Nothing is sent. The temp folder is deleted at the end. */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep } from '../../../shared/howto/kit.mjs';

const CO = process.argv[2];
const APP = { sixfold: 'emails-946ea2', surge: 'emails-edef7a' }[CO];
if (!APP) { console.error('usage: node shots-co.mjs sixfold|surge [--only=...]'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../../..'), OUT = join(HERE, 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const R = mkdtempSync(join(tmpdir(), 'howto-emails-' + CO + '-')), PUB = join(R, 'public_html');
const env = { ...process.env, HOME: R }; delete env.OUTBOX_INSTANCE;
const rnd = (p) => p + Math.random().toString(36).slice(2, 12).toUpperCase();
const OWNER = rnd('HOWTO'), APPR = rnd('APPR');
execFileSync('node', [join(REPO, 'assistant/outbox/tools/assemble.mjs'), PUB], { stdio: 'ignore' });
const A = join(PUB, APP);
execFileSync('php', [join(A, 'cli.php'), 'setcode'], { input: OWNER, env });
if (CO === 'sixfold') {
  /* a stand-in 365 mailbox (made-up address, dry run, never used: nothing here sends) and today's markers, so the page shows a working set-up */
  const mk = (rel, x) => { const f = join(R, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, x); };
  mk('sixfold-private/a365-mail.json', JSON.stringify({ user: 'hello@example.com', pass: 'stand-in', from: 'hello@example.com', from_name: '365 Aeration & Seeding', dryrun: true }));
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' }); for (const m of ['last-sent.txt', 'eod-last-sent.txt']) mk('sixfold-data/digest/' + m, today);
  const cli = (args, input) => execFileSync('php', [join(A, 'auto/cli.php'), ...args], { input, env, encoding: 'utf8' });
  cli(['init']); cli(['seed', 'sixfold']);
  cli(['adduser', 'casey', 'Casey Brooks'], APPR); cli(['role', 'casey', 'aeration365', 'approver']);
}
const PORT = 19400 + Math.floor(Math.random() * 500), U = `http://127.0.0.1:${PORT}/${APP}/`;
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env, stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { await fetch(U); break; } catch { await sleep(150); } }
const stop = () => { try { php.kill(); } catch {} rmSync(R, { recursive: true, force: true }); };

const c = await chrome({ out: OUT });
const owner = async () => { await c.clearCookies(); await c.go(U); await c.js(`(()=>{document.querySelector('#code').value=${JSON.stringify(OWNER)};document.querySelector('#go').click();return 1})()`); await sleep(2500); };
const appr = async () => { await c.clearCookies(); await c.go(U); await c.js(`fetch('auto/api.php?action=signin',{method:'POST',headers:{'Content-Type':'application/json','X-OB':'1'},body:JSON.stringify({code:${JSON.stringify(APPR)}})}).then(r=>r.json())`); };
const open = (h, wait = 2000) => c.go(U + h, 'document.readyState==="complete"&&!/Loading/.test((document.querySelector("#view")||document.body).innerText)', wait);
const S = [], def = (n, fn) => S.push([CO + '-' + n, fn]), P = (n) => CO + '-' + n;
def('signin.png', async () => { await c.clearCookies(); await c.size(390, 700, true); await c.go(U); await sleep(600);
  await c.shot(P('signin.png'), { maxW: 780, area: `[document.querySelector('header'), $q('button',/Sign in/)]`, pad: 16, marks: [{ el: `document.querySelector('#code')`, n: 1 }, { el: `$q('button',/Sign in/)`, n: 2 }] }); await c.size(1280, 860); });
def('sending.png', async () => { await owner(); await open('#/sending', 2500);
  await c.shot(P('sending.png'), { maxW: 1400, area: `[document.querySelector('header'), ...[...document.querySelectorAll('#view > *')].slice(0, ${CO === "surge" ? 8 : 4})]`, pad: 6 }); });
if (CO === 'sixfold') {
  def('sending-list.png', async () => { await owner(); await open('#/sending', 2500);
    await c.shot(P('sending-list.png'), { maxW: 1400, area: `[...document.querySelectorAll('#view table tr')].slice(0, 7)`, pad: 6, marks: [
      { el: `$q('#view table tbody tr',/Aftercare/)`, n: 1, pad: 1 }] }); });
  def('drawer.png', async () => { await owner(); await open('#/sending', 2500); await c.tap(`$q('#view table tbody tr',/Aftercare/).querySelector('[data-view]')`, 1500);
    await c.shot(P('drawer.png'), { maxW: 1400, area: `document.querySelector('#dr')`, pad: 0, marks: [{ el: `document.querySelector('#dr [data-ed]')`, n: 1, pad: 2 }] }); });
  def('automations.png', async () => { await appr(); await open('?w=aeration365#/automations');
    await c.shot(P('automations.png'), { maxW: 1400, area: `[document.querySelector('header'), document.querySelector('.navw'), ...[...document.querySelectorAll('#view > *')].slice(0, 6)]`, pad: 6, marks: [
      { el: `document.querySelector('#who')`, n: 1 }] }); });
  def('approvals.png', async () => { await appr(); await open('?w=aeration365#/approvals');
    await c.shot(P('approvals.png'), { maxW: 1400, area: `[...document.querySelectorAll('#view > *')].slice(0, 4)` }); });
}
try { const failed = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : '')); if (c.errors.length) console.log('page errors: ' + c.errors.slice(0, 3).join(' | ')); }
finally { await c.close(); stop(); }
