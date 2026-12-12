#!/usr/bin/env node
/* Pictures for the Hiring desk how-to (12 Dec 2026). A throwaway copy of the desk on PHP's own server (HIRE_DATA = a temp folder) with
   invented applicants (555 phones, @example.com emails), an invented owner and code (never printed). Nothing is sent: the desk only
   writes to its outbox. Shots go to howto/shots/.   node matthew/hiring-system/howto/shots.mjs [--only=a,b] [--probe] */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep } from '../../../shared/howto/kit.mjs';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), APP = join(ROOT, 'app'), OUT = join(ROOT, 'howto', 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean), PROBE = process.argv.includes('--probe');
const D = mkdtempSync(join(tmpdir(), 'hire-howto-')), DATA = join(D, 'data');
const env = { ...process.env, HIRE_DATA: DATA, HIRE_NO_PDFTOTEXT: '1' };
const php = (args, input) => execFileSync('php', args, { env, input, cwd: join(APP, 'api') }).toString();
php(['hire.php', 'init']); const CODE = String(10000000 + Math.floor(Math.random() * 89999999));
php(['hire.php', 'owner', 'Jordan Reyes', 'owner@example.com', '--code-stdin'], CODE);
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
await api('locsave', { loc: 1, settings: { address: '100 Example Street, Englewood', phone: '303-555-0100' } });
const NAMES = ['Avery Collins', 'Marcus Bell', 'Priya Shah', 'Diego Morales', 'Hannah Kim', 'Tyrell Woods', 'Sofia Petrov', 'Liam Gallagher'];
const SRC = ['Indeed', 'Facebook ads', 'ZipRecruiter', 'Referral', 'Walk-in', 'Indeed', 'Instagram ads', 'Indeed'];
const ids = [];
for (let i = 0; i < NAMES.length; i++) { const r = await api('add', { loc: 1, name: NAMES[i], phone: '303-555-01' + (60 + i), email: NAMES[i].toLowerCase().replace(/\W+/g, '.') + '@example.com', source: SRC[i], job: 'Sales representative', noEmail: 0 }); ids.push(r.id); }
for (const id of ids.slice(2)) await api('process', { id, fields: {} });
await api('rate', { id: ids[3], rating: 4, qnote: 'Good on the phone' });
await api('hold', { id: ids[4] });
const sl = (await get('slots&round=' + loc.rounds[0].id)).slots;
const tomorrow = sl.find((s) => s.start > Date.now() / 1000 + 86400 - 3600 * 14) || sl[0];
await api('book', { id: ids[5], round: loc.rounds[0].id, start: tomorrow.start });
await api('book', { id: ids[3], round: loc.rounds[0].id, start: sl[0].start });
await api('booklink', { id: ids[6], round: loc.rounds[0].id });

const c = await chrome({ out: OUT });
const stop = async () => { await c.close(); srv.kill(); await sleep(300); rmSync(D, { recursive: true, force: true }); };
const signIn = async () => { await c.clearCookies(); await c.go(BASE, `!!document.querySelector('#em')`, 400); await c.js(`(()=>{document.querySelector('#em').value='owner@example.com';document.querySelector('#cd').value=${JSON.stringify(CODE)};document.querySelector('#si button').click();return 1})()`); await sleep(1800); await c.help(); };
const view = async (v) => { await c.tap(`document.querySelector('nav button[data-v="${v}"]')`, 1300); };
try {
  await signIn();
  if (process.argv.includes('--visible')) {   /* 12 Dec 2026: How to use sits in the top bar without opening anything, 1366 and 390 */
    const { checkVisible } = await import('../../../shared/howto/visible.mjs'); process.exitCode = await checkVisible(c, { name: 'Hiring desk', sel: '#howtobtn', pdf: 'api/hire.php?action=howto', shotName: 'vis' });
  } else if (PROBE) { const vs = await c.js(`[...document.querySelectorAll('nav button[data-v]')].map(x=>x.dataset.v+'='+x.textContent.trim())`); console.log(vs.join(' / '));
    for (const v of vs) { await view(v.split('=')[0]); await c.shot('probe-' + v.split('=')[0] + '.png', {}); } }
  else { const S = (await import('./shot-list.mjs')).default({ c, view, signIn, sleep }); const f = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (f ? ', ' + f + ' failed' : '')); }
} finally { await stop(); }
