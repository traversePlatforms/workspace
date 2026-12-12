#!/usr/bin/env node
/* The pictures in the Documents how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures").
     node assistant/docs/howto/shots.mjs [--only=name,...] [--serve]     pictures into assistant/docs/howto/shots/
   Runs the gate (assistant/docs/gate/index.php) on PHP's own server in a temp folder with a made-up index: invented titles and notes, no
   person's name, no real document. docs-index.mjs is not run. A throwaway code, the temp folder deleted at the end. */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chrome, runShots, sleep } from '../../../shared/howto/kit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../../..'), OUT = join(HERE, 'shots');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const T = mkdtempSync(join(tmpdir(), 'howto-docs-')), SITE = join(T, 'site'), P = join(SITE, 'docs-private'), G = join(SITE, 'public_html', 'docs-6c1f4e');
mkdirSync(join(P, 'files'), { recursive: true }); mkdirSync(G, { recursive: true });
copyFileSync(join(REPO, 'assistant/docs/gate/index.php'), join(G, 'index.php'));
const CODE = 'HOWTO-' + randomBytes(6).toString('hex');
writeFileSync(join(P, 'config.php'), `<?php return ['code_hash' => '${createHash('sha256').update('docs|' + CODE).digest('hex')}'];\n`);
writeFileSync(join(P, 'how-to-use.pdf'), '%PDF-1.4\n%stand-in\n');   /* so the footer shows its How to use link */

/* ---- the made-up index ---- */
const folders = ['Agreements & contracts', 'Proposals & quotes', 'Plans', 'Training', 'How-to guides', 'Questions & asks', 'Reports & reviews', 'Research & lists', 'Marketing & social', 'Brand', 'Website copy', 'Letters & emails', 'Meetings & notes', 'Operations', 'Other documents', 'Superseded'];
const items = [];
const add = (c, folder, title, note, date, status, kinds, path) => {
  const files = kinds.map((t) => ({ p: path.replace(/\.\w+$/, '') + '.' + t, t, kb: t === 'pdf' ? 312 + title.length * 7 : 14 + title.length }));
  items.push({ c, folder, title, note, date, changed: date, status, path, files });
};
/* Sixfold, the company shown open */
add('sixfold', 'How-to guides', 'Lawn aeration crew sheet', 'One page for the truck: the steps on the day, what to bring, what to leave the customer.', '2026-12-08', 'Current', ['pdf', 'md'], 'sixfold/ops/crew-sheet-2026-12-08.pdf');
add('sixfold', 'How-to guides', 'Quote walk sheet', 'How to measure a yard and fill in the quote on a phone.', '2026-11-20', '', ['pdf'], 'sixfold/ops/quote-walk-sheet-2026-11-20.pdf');
add('sixfold', 'How-to guides', 'Field app quick start', 'Signing in, the day\'s list, marking a job done.', '2026-10-29', '', ['pdf', 'html'], 'sixfold/field/field-app-quick-start.pdf');
add('sixfold', 'Marketing & social', 'Spring aeration flyer', 'Front and back, for door hangers. Prices left out.', '2026-12-04', 'Draft', ['pdf', 'html'], 'sixfold/print/spring-flyer-DRAFT-2026-12-04.pdf');
add('sixfold', 'Marketing & social', 'December newsletter', 'Snow on the lawn, winter watering, booking spring early.', '2026-12-01', 'Sent', ['md'], 'sixfold/newsletter/2026-12-newsletter.md');
add('sixfold', 'Plans', 'Spring route plan', 'Which neighbourhoods go on which days in April.', '2026-11-28', 'Draft', ['md'], 'sixfold/plans/spring-routes-2026-11-28.md');
add('sixfold', 'Plans', 'Winter work list', 'What the crew does between seasons.', '2026-11-14', '', ['md'], 'sixfold/plans/winter-work-list.md');
add('sixfold', 'Agreements & contracts', 'Service agreement (homeowner)', 'The plain one-page agreement a customer signs before the first job.', '2026-11-10', 'Current', ['pdf', 'docx'], 'sixfold/agreements/service-agreement-2026-11-10.pdf');
add('sixfold', 'Reports & reviews', 'November season review', 'Jobs done, weather days lost, what to change next year.', '2026-12-02', '', ['pdf', 'md'], 'sixfold/reports/november-review-2026-12-02.pdf');
add('sixfold', 'Training', 'Aftercare talk track', 'What to say at the door when the job is done.', '2026-10-21', '', ['md'], 'sixfold/training/aftercare-talk-track.md');
add('sixfold', 'Superseded', 'Old price sheet', 'Replaced by the November prices.', '2026-09-30', 'Superseded', ['pdf'], 'sixfold/_superseded/price-sheet-2026-09.pdf');
/* the others, so the counts look real */
const fill = (c, n, words) => { for (let i = 0; i < n; i++) add(c, folders[(i * 3) % 15], words[i % words.length] + ' ' + (i + 1), 'Made-up example.', `2026-1${i % 2}-${String(10 + (i % 18)).padStart(2, '0')}`, '', ['pdf'], `${c}/x/doc-${i}.pdf`); };
fill('peak', 24, ['Sponsor packet', 'Court calendar', 'Member welcome', 'Event plan']);
fill('traverse', 31, ['Product sheet', 'Setup guide', 'Pricing page', 'Release notes']);
fill('surge', 18, ['Training step', 'Job ad', 'Booth plan', 'Weekly report']);
fill('personal', 6, ['Car notes', 'Home list', 'Trip plan']);
for (const it of items) for (const f of it.files) {
  const fp = join(P, 'files', f.t === 'md' ? f.p + '.html' : f.p); mkdirSync(dirname(fp), { recursive: true });
  writeFileSync(fp, f.t === 'pdf' ? '%PDF-1.4\n%stand-in\n' : `<!doctype html><meta charset="utf-8"><title>${it.title}</title><body style="font:16px/1.5 Arial;max-width:720px;margin:40px auto"><h1>${it.title}</h1><p>${it.note}</p></body>`);
}
writeFileSync(join(P, 'index.json'), JSON.stringify({ built: new Date().toISOString(), companies: [{ k: 'peak', name: 'Peak Pickleball' }, { k: 'traverse', name: 'Traverse' }, { k: 'sixfold', name: 'Sixfold' }, { k: 'surge', name: 'Surge' }, { k: 'personal', name: 'Personal' }], folders, items, assets: [] }));

writeFileSync(join(T, 'router.php'), `<?php $u = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); if (!str_starts_with($u, '/docs-6c1f4e/')) { http_response_code(404); return true; }
$_SERVER['SCRIPT_NAME'] = '/docs-6c1f4e/index.php'; $_SERVER['SCRIPT_FILENAME'] = '${G}/index.php'; chdir('${G}'); require '${G}/index.php';`);
const PORT = 19400 + Math.floor(Math.random() * 400);
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, join(T, 'router.php')], { env: { ...process.env, DOCS_SITE: SITE, DOCS_PRIVATE: P }, stdio: 'ignore' });
const stop = () => { try { php.kill(); } catch {} rmSync(T, { recursive: true, force: true }); };
await sleep(700);
const U = `http://localhost:${PORT}/docs-6c1f4e/`;
if (process.argv.includes('--serve')) { console.log(U + '  code ' + CODE + '  (Ctrl-C to stop)'); process.on('SIGINT', () => { stop(); process.exit(0); }); await new Promise(() => {}); }

let c; try { c = await chrome({ out: OUT }); } catch (e) { stop(); throw e; }   /* no server or temp folder left behind */
const signIn = async () => {
  await c.go(U); if (await c.js('!!document.querySelector("input[name=code]")')) {
    await c.js(`(()=>{document.querySelector('input[name=code]').value=${JSON.stringify(CODE)};document.querySelector('form').submit();return 1})()`); await sleep(1200);
  }
  if (await c.js('!!document.querySelector("input[name=code]")')) throw new Error('sign-in did not take');
};
const desk = () => c.size(860, 900);
const S = [], def = (n, f) => S.push([n, f]);
def('d-signin.png', async () => { await c.clearCookies(); await c.size(390, 700, true); await c.go(U); await sleep(400);
  await c.shot('d-signin.png', { maxW: 780, area: `document.querySelector('main')`, pad: 14, marks: [{ el: `document.querySelector('input[name=code]')`, n: 1 }, { el: `document.querySelector('main button')`, n: 2 }] }); await c.size(1280, 860); });
def('d-hub.png', async () => { await desk(); await signIn(); await c.go(U);
  await c.shot('d-hub.png', { area: `[document.querySelector('header'), document.querySelector('.hub')]`, pad: 0, scroll: false, marks: [{ el: `document.querySelector('nav.co')`, n: 1 }, { el: `$q('.hub a',/Sixfold/)`, n: 2 }, { el: `document.querySelector('a.tv-home')`, n: 3, side: 'r' }] }); });
def('d-company.png', async () => { await desk(); await signIn(); await c.go(U + '?c=sixfold');
  await c.shot('d-company.png', { area: `[document.querySelector('header'), ...document.querySelectorAll('details')]`, pad: 0, scroll: false, marks: [{ el: `document.querySelector('#q')`, n: 1 }, { el: `document.querySelector('#s')`, n: 2 }, { el: `$q('summary',/How-to guides/)`, n: 3 }] }); });
def('d-folder.png', async () => { await desk(); await signIn(); await c.go(U + '?c=sixfold'); await c.js(`(()=>{$q('summary',/How-to guides/).parentElement.open=true;return 1})()`); await sleep(300);
  const li = `$q('details[open] li',/crew sheet/)`;
  await c.shot('d-folder.png', { area: `document.querySelector('details[open]')`, pad: 10, marks: [{ el: `${li}.querySelector('.t a')`, n: 1 }, { el: `${li}.querySelector('.st')`, n: 2, side: 'r' }, { el: `[...${li}.querySelectorAll('.f a')]`, n: 3 }] }); });
def('d-search.png', async () => { await desk(); await signIn(); await c.go(U + '?c=sixfold');
  await c.js(`(()=>{const q=document.querySelector('#q');q.value='spring';q.dispatchEvent(new Event('input'));return 1})()`); await sleep(400);
  await c.shot('d-search.png', { area: `[document.querySelector('.bar'), ...[...document.querySelectorAll('details')].filter(d=>!d.hidden)]`, pad: 10, marks: [{ el: `document.querySelector('#q')`, n: 1 }] }); });
def('d-status.png', async () => { await desk(); await signIn(); await c.go(U + '?c=sixfold');
  await c.js(`(()=>{const s=document.querySelector('#s');s.value='Draft';s.dispatchEvent(new Event('change'));return 1})()`); await sleep(400);
  await c.shot('d-status.png', { area: `[document.querySelector('.bar'), ...[...document.querySelectorAll('details')].filter(d=>!d.hidden)]`, pad: 10, marks: [{ el: `document.querySelector('#s')`, n: 1 }] }); });
def('d-foot.png', async () => { await signIn(); await c.size(860, 700); await c.go(U + '?c=sixfold');
  await c.shot('d-foot.png', { area: `[document.querySelector('.foot'), document.querySelector('a[href*=jarvis]')]`, pad: 14, marks: [{ el: `document.querySelector('.foot a.howto')`, n: 1 }, { el: `document.querySelector('.foot button')`, n: 2 }, { el: `document.querySelector('a[href*=jarvis]')`, n: 3, side: 'tl' }] }); await c.size(1280, 860); });
def('d-phone.png', async () => { await signIn(); await c.size(390, 760, true); await c.go(U + '?c=sixfold');
  await c.shot('d-phone.png', { maxW: 780, scroll: false }); await c.size(1280, 860); });

try { const failed = await runShots(S, ONLY); console.log(c.made.length + ' pictures' + (failed ? ', ' + failed + ' failed' : '')); if (c.errors.length) console.log('page errors: ' + c.errors.slice(0, 3).join(' | ')); }
finally { await c.close(); stop(); }
