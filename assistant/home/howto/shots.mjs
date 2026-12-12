#!/usr/bin/env node
/* The pictures in the homes how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures").
     node assistant/home/howto/shots.mjs [--only=name,...] [--serve]     pictures into assistant/home/howto/shots/
   Copies the Traverse home (assistant/home/) into a temp site on PHP's own server with Matthew's one sign-in stood in (a throwaway
   J.A.R.V.I.S. pass, the way tests/home-test.mjs does), made-up Posts and Prospect Desk counts, a made-up register count, and stand-ins for
   Site stats and the Peak app's counts (invented numbers). Nothing real is read or shown. The temp folder is deleted at the end. */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep } from '../../../shared/howto/kit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../../..'), OUT = join(HERE, 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const T = mkdtempSync(join(tmpdir(), 'howto-home-')), PUB = join(T, 'public_html'), HB = join(PUB, 'home-bb5624');
const w = (f, s) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
cpSync(join(REPO, 'assistant/home'), HB, { recursive: true, filter: (s) => !/\/(howto|tests|shots)(\/|$)/.test(s) });
w(join(T, 'owner-signin/owner.php'), readFileSync(join(REPO, 'shared/owner-signin/owner.php')));
const tok = randomBytes(32).toString('hex');
w(join(T, 'jv/owner-pass.json'), JSON.stringify({ [createHash('sha256').update(tok).digest('hex')]: { at: Math.floor(Date.now() / 1000) } }));
/* made-up counts */
const post = (client, status, type) => ({ client, status, type, requests: [] });
w(join(T, 'post-calendar-data/state.json'), JSON.stringify({ posts: { a: post('sixfold', 'draft', 'newsletter') } }));
w(join(T, 'post-calendar-surge-data/state.json'), JSON.stringify({ posts: { a: post('surge', 'draft', 'single'), b: post('surge', 'draft', 'photoset') } }));
w(join(T, 'post-calendar-traverse-data/state.json'), JSON.stringify({ posts: { a: post('traverse', 'draft', 'single') } }));
w(join(T, 'post-calendar-peak-data/state.json'), JSON.stringify({ posts: {} }));
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
const ev = [{ t: 'next', id: 'a', next: { date: day(-2), what: '' } }, { t: 'next', id: 'b', next: { date: day(0), what: '' } }, { t: 'next', id: 'c', next: { date: day(0), what: '' } }, { t: 'warm', id: 'e' }];
w(join(T, 'traverse-prospects-data/events.log'), ev.map((e) => JSON.stringify(e)).join('\n') + '\n');
w(join(T, 'home-private/register.json'), JSON.stringify({ open: 42, done: 17, lanes: { peak: 9, traverse: 14, cross: 6, personal: 3, sixfold: 7, surge: 3 }, changed: new Date().toISOString() }));
/* stand-ins: Site stats and the Peak app's counts (invented numbers) */
const days = Array.from({ length: 7 }, (_, i) => [day(i - 6), [8, 12, 6, 15, 11, 9, 14][i]]);
w(join(PUB, 'stats-54b859/index.php'), `<?php header('Content-Type: application/json'); echo ${JSON.stringify(JSON.stringify({ ok: true, today: { visitors: 14, views: 31 }, week: { visitors: 75, views: 212, conv: 3 }, month: { visitors: 290, views: 880 }, days }))};`);
w(join(PUB, 'peak-desk-28d38d/api/desk.php'), `<?php header('Content-Type: application/json'); if (($_GET['action'] ?? '') === 'myleads') { echo '{"ok":true,"counts":{"open":2}}'; exit; }
echo '{"ok":true,"name":"Matthew Sharpe","summary":{"five":{"n":3,"waiting":12},"tosign":{"n":1}},"tiles":[{"k":"reviews","n":{"waiting":5,"low":1}},{"k":"desk","n":{"due":4,"late":1,"inbox":2}}]}';`);
copyFileSync(join(REPO, 'matthew/peak-pickleball-sponsorship/app/peak-logo.png'), join(PUB, 'peak-desk-28d38d/peak-logo.png'));

const PORT = 19800 + Math.floor(Math.random() * 150);
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env: { ...process.env, HOME_SITE: T, OWNER_JV_DATA: join(T, 'jv'), OWNER_PEAK_DESK_DATA: join(T, 'nopeak') }, stdio: 'ignore' });
const stop = () => { try { php.kill(); } catch {} rmSync(T, { recursive: true, force: true }); };
await sleep(700);
const U = `http://127.0.0.1:${PORT}/home-bb5624/`;
if (process.argv.includes('--serve')) { console.log(U + '  (cookie jvown=' + tok + ')  Ctrl-C to stop'); process.on('SIGINT', () => { stop(); process.exit(0); }); await new Promise(() => {}); }

let c; try { c = await chrome({ out: OUT }); } catch (e) { stop(); throw e; }   /* no server or temp folder left behind */
await c.setCookie({ name: 'jvown', value: tok, url: `http://127.0.0.1:${PORT}/` });
const ready = 'document.readyState==="complete"&&!/Loading/.test(document.body.innerText)';
const open = (p = '') => c.go(U + p, ready, 900);
const sec = (t) => `$q('main section h2',/${t}/).parentElement`;
const S = [], def = (n, f) => S.push([n, f]);
def('h-top.png', async () => { await c.size(1100, 900); await open();
  await c.shot('h-top.png', { area: `[document.querySelector('header.top'), ${sec('To do')}]`, pad: 0, scroll: false,
    marks: [{ el: `document.querySelector('.tdtog')`, n: 1 }, { el: `document.querySelector('a.reg')`, n: 2 }, { el: `document.querySelector('.tdc[data-co=sixfold] li a')`, n: 3 }, { el: `document.querySelector('#look')`, n: 4, side: 'r' }] }); });
def('h-companies.png', async () => { await c.size(1100, 900); await open();
  await c.shot('h-companies.png', { area: `[${sec('Companies')}, ${sec('Reference')}, ${sec('Personal')}]`, pad: 10,
    marks: [{ el: `$q('a.client',/Sixfold/)`, n: 1 }, { el: `document.querySelector('[data-app=connections]')`, n: 2 }, { el: `document.querySelector('[data-app=howto]')`, n: 3 }, { el: `$q('[data-app=docs]',/Personal/)`, n: 4 }] }); });
def('h-traverse.png', async () => { await c.size(1100, 900); await open('traverse/');
  await c.shot('h-traverse.png', { area: `[document.querySelector('header.top'), ${sec('Traverse')}, ${sec('Site stats')}]`, pad: 0, scroll: false,
    marks: [{ el: `document.querySelector('a.tv-home')`, n: 1, side: 'r' }, { el: `document.querySelector('[data-app=posts]')`, n: 2 }, { el: `document.querySelector('[data-app=docs]')`, n: 3 }, { el: `document.querySelector('a.sv')`, n: 4 }] }); });
def('h-websites.png', async () => { await c.size(1100, 900); await open('traverse/');
  await c.shot('h-websites.png', { area: sec('Websites'), pad: 10 }); });
def('h-sixfold.png', async () => { await c.size(1100, 900); await open('sixfold/');
  await c.shot('h-sixfold.png', { area: `[document.querySelector('header.top'), ${sec('Sixfold')}]`, pad: 0, scroll: false, marks: [{ el: `document.querySelector('[data-app=docs]')`, n: 1 }] }); });
def('h-surge.png', async () => { await c.size(1100, 900); await open('surge/');
  await c.shot('h-surge.png', { area: `[document.querySelector('header.top'), ${sec('Surge')}]`, pad: 0, scroll: false }); });
def('h-phone.png', async () => { await c.size(390, 780, true); await open(); await c.shot('h-phone.png', { maxW: 780, scroll: false }); await c.size(1280, 860); });

try { const failed = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : '')); if (c.errors.length) console.log('page errors: ' + c.errors.slice(0, 3).join(' | ')); }
finally { await c.close(); stop(); }
