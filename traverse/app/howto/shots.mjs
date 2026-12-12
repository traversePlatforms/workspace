#!/usr/bin/env node
/* The pictures in the field app's how-to guides (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with
   pictures"). Starts a throwaway local copy (serve.sh: made-up owners on the doors, nothing can leave it), seeds made-up people (seed.mjs),
   signs in as each role and takes the pictures with the shared kit (shared/howto/kit.mjs), then stops the copy and deletes it.
     node traverse/app/howto/shots.mjs six|ty [--only=name,...]    pictures into shots-six/ or shots-ty/
     node traverse/app/howto/shots.mjs six --serve                  keep the copy running (codes in its folder), Ctrl+C stops it */
import { spawn } from 'node:child_process';
import { readFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep } from '../../../shared/howto/kit.mjs';
import { seed } from './seed.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const KIND = process.argv[2] === 'ty' ? 'ty' : 'six';
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const SERVE = process.argv.includes('--serve');
const T = mkdtempSync(join(tmpdir(), 'howto-field-')), PORT = 8930 + Math.floor(Math.random() * 60), ORIGIN = 'http://127.0.0.1:' + PORT;
const srv = spawn('bash', [join(HERE, 'serve.sh'), KIND, join(T, 'c'), String(PORT)], { stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-srv.pid); } catch {} rmSync(T, { recursive: true, force: true }); };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop(); process.exit(1); });
for (let i = 0; i < 200; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(500); } }
const PAGE = readFileSync(join(T, 'c/page.txt'), 'utf8').trim(), BASE = ORIGIN + '/' + PAGE + '/';
const API = KIND === 'six' ? '/api/rounds.php' : '/api/traverse-yards-rounds.php';
const CODE = Object.fromEntries(readFileSync(join(T, 'c/codes.txt'), 'utf8').trim().split('\n').map((l) => { const p = l.split('\t'); return [p[0], p[2]]; }));
await seed(ORIGIN, API, CODE['Matthew Sharpe'], 'Alex Rivera');
if (SERVE) { console.log('serving ' + BASE + ' (codes in ' + join(T, 'c/codes.txt') + '); Ctrl+C stops'); await new Promise(() => {}); }

const c = await chrome({ out: join(HERE, 'shots-' + KIND) });
const { js, tap, size, go } = c;
/* real street addresses never reach a picture: mask.js swaps them for invented ones before every shot */
const MASK = readFileSync(join(HERE, 'mask.js'), 'utf8');
const shot = async (n, o) => { await js(MASK); await sleep(150); await js(MASK); return c.shot(n, o); };
let who = '';
const signIn = async (name, w, h, mob) => {
  await size(w, h, mob);
  if (who !== name) {
    await c.clearCookies(); await go(BASE, 'document.readyState==="complete"', 600);
    await js(`localStorage.clear();localStorage.setItem('sixfold.theme','light');fetch('..${API}?action=signin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:${JSON.stringify(CODE[name])},dev:'p'})}).then(r=>r.json()).then(j=>j.terms&&j.terms.due?fetch('..${API}?action=termsaccept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({terms:j.terms.terms,agreement:j.terms.agreement||''})}):0)`);
    who = name;
  }
  await go(BASE, 'document.readyState==="complete"', 3500);
  await js(`(()=>{const n=[...document.querySelectorAll('button')].find(b=>/^Not now$/.test(b.textContent.trim())&&b.offsetParent);if(n)n.click();return 1})()`); await sleep(400);
};
const PHONE = [390, 844, true], DESK = [1280, 860, false];
const L = [];
const def = (n, f) => L.push([n, f]);
if (process.argv.includes('--visible')) {   /* 12 Dec 2026: the How to use button is in the bar without opening a menu (visible.mjs) */
  const { mkdirSync, copyFileSync } = await import('node:fs');
  mkdirSync(join(T, 'c/traverse-shared/howto'), { recursive: true });
  for (const f of ['sixfold-365-field-how-to.pdf', 'sixfold-365-office-how-to.pdf', 'traverse-app-how-to.pdf']) copyFileSync(join(HERE, f), join(T, 'c/traverse-shared/howto', f));
  const bad = await (await import('./visible.mjs')).default({ signIn, js, size, shot, sleep, go, c, API, KIND, BASE, T });
  try { await c.close(); } catch {} stop(); process.exit(bad ? 1 : 0);
}
const shots = (await import(join(HERE, 'shots-' + KIND + '.mjs'))).default;
shots({ def, signIn, js, tap, shot, size, go, sleep, PHONE, DESK, KIND });
const failed = await runShots(L, ONLY);
if (c.errors.length) console.log('page errors: ' + c.errors.slice(0, 4).join(' | '));
console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : ''));
try { await c.close(); } catch {} stop(); process.exit(failed ? 1 : 0);
