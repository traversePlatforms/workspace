/* Hiring desk: the screens in headless Chrome (7 Dec 2026 additions). A throwaway data folder and PHP server, invented applicants only
   (Test Applicant N, 555-01xx, example.com); signs in through the page, opens every screen and the new panels at desktop (1366 wide) and
   phone (390 wide) size, and fails on any script error. Screenshots go to the folder given as --shots (default: none kept).
     PUPPETEER_CORE=/path/to/node_modules/puppeteer-core node matthew/hiring-system/tests/hiring-screens.mjs [--shots <dir>] */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const pc = process.env.PUPPETEER_CORE; if (!pc) { console.log('PUPPETEER_CORE is not set (path to a puppeteer-core folder); skipped'); process.exit(0); }
const puppeteer = (await import(pathToFileURL(join(pc, 'lib', 'esm', 'puppeteer', 'puppeteer-core.js')).href)).default;
const APP = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
const D = mkdtempSync(join(tmpdir(), 'hiring-scr-')), DATA = join(D, 'data');
const si = process.argv.indexOf('--shots'); const SHOTS = si > 0 ? process.argv[si + 1] : ''; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const env = { ...process.env, HIRE_DATA: DATA, HIRE_NO_PDFTOTEXT: '1' };
const php = (args, input) => execFileSync('php', args, { env, input, cwd: join(APP, 'api') }).toString();
php(['hire.php', 'init']); const CODE = String(10000000 + Math.floor(Math.random() * 89999999)); php(['hire.php', 'owner', 'Test Owner', 'owner@example.com', '--code-stdin'], CODE);
const port = 20000 + Math.floor(Math.random() * 2000), BASE = `http://127.0.0.1:${port}/`;
const srv = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', APP], { env, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'api/hire.php?action=me'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
let cookie = '';
const api = async (action, body) => { const r = await fetch(BASE + 'api/hire.php?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hire': '1', cookie }, body: JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r.json(); };
await api('signin', { email: 'owner@example.com', code: CODE });
const loc = (await (await fetch(BASE + 'api/hire.php?action=loc&loc=1', { headers: { cookie } })).json()).loc;
const slots = [1, 2, 3, 4, 5, 6, 7].map((dow) => ({ dow, start: '10:00', len: 60, cap: 3 }));
await api('roundsave', { loc: 1, rounds: loc.rounds.map((r, i) => ({ id: r.id, name: r.name, cfg: { slots, who: i === 0 ? 'Test Owner' : '', where: '', closed: [] } })) });
await api('locsave', { loc: 1, settings: { address: '100 Test Street, Englewood', phone: '303-555-0100' } });
const ids = [];
for (let i = 1; i <= 6; i++) { const r = await api('add', { loc: 1, name: 'Test Applicant ' + ['One', 'Two', 'Three', 'Four', 'Five', 'Six'][i - 1], phone: '303-555-01' + (60 + i), email: `test.applicant${i}@example.com`, source: 'Walk-in', job: 'Sales representative', noEmail: i === 6 ? 1 : 0 }); ids.push(r.id); }
for (const id of ids.slice(1)) await api('process', { id, fields: {} });
await api('rate', { id: ids[1], rating: 4, qnote: 'Good on the phone' });
await api('hold', { id: ids[2] });
const sl = (await (await fetch(BASE + 'api/hire.php?action=slots&round=' + loc.rounds[0].id, { headers: { cookie } })).json()).slots;
const tomorrow = sl.find((s) => s.start > Date.now() / 1000 + 86400 - 3600 * 14) || sl[0];
await api('book', { id: ids[3], round: loc.rounds[0].id, start: tomorrow.start });
await api('booklink', { id: ids[4], round: loc.rounds[0].id });
await api('book', { id: ids[1], round: loc.rounds[0].id, start: sl[0].start });

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
let errors = [], shots = 0;
const run = async (w, hgt, tag) => {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: hgt, isMobile: w < 500, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Test Owner' : undefined));
  const snap = async (n) => { if (SHOTS) { await page.screenshot({ path: join(SHOTS, `${tag}-${n}.png`), fullPage: false }); shots++; } };
  const wait = (ms = 500) => new Promise((r) => setTimeout(r, ms));
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  if (await page.$('#em')) { await page.type('#em', 'owner@example.com'); await page.type('#cd', CODE); await page.click('#si button'); await wait(900); }
  const view = async (v) => { await page.evaluate((v) => document.querySelector(`nav button[data-v="${v}"]`).click(), v); await wait(700); };
  const has = async (sel) => !!(await page.$(sel));
  const need = async (sel, what) => { if (!(await has(sel))) errors.push(`${tag}: missing ${what} (${sel})`); };
  /* 14 Dec (Cai): Process is the Call Hub's "New to process" tile */
  const proc = async () => { await view('hub'); await wait(600); await page.evaluate(() => document.querySelector('#ntile .stat').click()); await wait(1000); };
  await proc(); await need('#fvetted_by', 'vetted by on Process'); await need('#fno_email', 'No email on Process'); await need('.stars', 'stars on Process'); await snap('process');
  await need('#stats .stat', 'the Today tiles on Process'); await need('#porder', 'Newest / Oldest first'); await page.type('#psearch', 'Test Applicant'); await wait(900); await need('#psr [data-pp]', 'Process search results'); await snap('process-search');
  await page.evaluate(() => document.querySelector('#stats .stat')?.click()); await wait(600); await need('#lst #lst_rows', 'the list from a Today tile'); await snap('process-today-list'); await page.evaluate(() => document.querySelector('#pclr')?.click()); await wait(1500);
  /* 10 Dec (Cai): On hold with its date on the Process form; the Dashboard; the Message scheduler */
  await need('#phold_until', 'the On hold date on Process'); await need('#pholdgo', 'On hold on Process'); await page.evaluate(() => document.querySelector('#pholdgo').scrollIntoView({ block: 'center' })); await snap('process-hold');
  await view('dash'); await wait(600); await need('#dbody .dtile', 'the Dashboard tiles'); await need('#drefresh', 'Refresh'); await snap('dashboard');
  await page.evaluate(() => document.querySelector('[data-dr="week"]').click()); await wait(800); await page.evaluate(() => document.querySelector('#dbody .dtile:not([data-none])')?.click()); await wait(800); await need('#dlist #lst_rows', 'the list from a Dashboard tile'); await snap('dashboard-list');
  await view('resumes'); await wait(400); await page.evaluate(() => document.querySelector('[data-rt="upload"]')?.click()); await wait(500); await need('#drop', 'the resume drop zone'); await need('#bs', 'job board on the batch'); await snap('resumes-upload');
  await view('hub'); await wait(600); await need('#clink', 'Send booking link'); await need('#choldgo', 'On hold'); await need('#nextc .stars', 'stars in the Call Hub'); await need('#lst_r', 'rating filter'); await need('#lst_o', 'sort'); await snap('hub');
  await page.select('#lst_s', 'stagnant'); await wait(500); await page.select('#lst_s', 'hold'); await wait(500); await page.select('#lst_o', 'rating'); await wait(500); await snap('hub-list');
  await page.evaluate(() => document.querySelector('#lst_rows .stars button[data-v="5"]')?.click()); await wait(500);
  /* 9 Dec (Cai): People merged into the Call Hub: status tiles filter the list; Everyone shows what People showed */
  await need('#ctiles .stat[data-c="lm3"]', 'the LM3 tile'); await need('#ctiles .stat[data-c="offhold"]', 'the Came off hold tile'); await page.evaluate(() => document.querySelector('#ctiles .stat[data-c="open"]').click()); await wait(600); await snap('hub-tile-open');
  await page.evaluate(() => document.querySelector('[data-cl=""]').click()); await wait(600); await snap('people');
  /* 11 Dec (Cai): a name in the Call Hub list opens in the middle; 14 Dec: "Open their page" opens the full page in the middle too */
  await page.evaluate(() => document.querySelector('#lst_rows tr.click td')?.click()); await wait(800); await need('#nextc #cname', 'the person in the middle'); await need('#nextc .stars', 'stars on the middle card');
  await page.evaluate(() => document.querySelector('#copen')?.click()); await wait(800); await need('#nextc .hpage .stars', 'stars on their page in the middle'); await need('#nextc .hback #dx', 'Back to the call card'); await snap('page-in-middle');
  await page.evaluate(() => document.querySelector('#dlink')?.click()); await wait(500); await need('#lgo', 'booking link panel'); await snap('link'); await page.evaluate(() => document.querySelector('#lx')?.click());
  await page.evaluate(() => document.querySelector('#dx')?.click());
  await view('calendar'); await need('#rsp', 'Resend'); await page.click('#rsp'); await wait(600); await snap('calendar');
  /* 17 Dec (Cai): the booking panel's Confirmation email picker (Reschedule from the calendar opens the panel) */
  await page.evaluate(() => document.querySelector('[data-rs]')?.click()); await wait(900); await need('#bfmt', 'the Confirmation email picker'); await need('#bday', 'the Date dropdown (30 Dec, Cai)'); await need('#btime', 'the Time dropdown'); await need('#bgo', 'Book this time'); await snap('book-confirmation');
  { const n = await page.evaluate(() => { const d = document.querySelector('#bday'); const o = [...d.options].filter((x) => !x.disabled); if (o.length < 2) return -1; d.value = o[1].value; d.dispatchEvent(new Event('change')); return o.length; }); if (n > 1) { await wait(900); const t = await page.evaluate(() => [...document.querySelector('#btime').options].map((o) => o.textContent)); if (!t.length || !t.every((x) => / seats left|: full/.test(x))) throw new Error('times after a date change: ' + JSON.stringify(t)); await snap('book-other-day'); } } await page.evaluate(() => document.querySelector('#bx')?.click()); await wait(300);
  await view('hired'); await snap('hired');
  await view('reports'); await page.evaluate(() => document.querySelector('.tabs2 button[data-k="activity"]').click()); await wait(600); await snap('report-activity');
  await view('admin'); await need('#lqn', 'quick notes setting'); await need('#lre', 'reactivation setting'); await need('#lmc', 'missed-call setting'); await need('#lhr', 'roles setting'); await snap('admin');
  await wait(600); await need('#schedbanner', 'the scheduler banner'); await page.evaluate(() => document.querySelector('#schednew').click()); await wait(400); await need('#scsms[disabled]', 'SMS greyed'); await page.evaluate(() => document.querySelector('#scprev').click()); await wait(700);
  await page.evaluate(() => document.querySelector('#schedbox').scrollIntoView({ block: 'start' })); await snap('admin-scheduler');
  await page.click('#feedbtn'); await wait(500); await need('#fmake', 'My calendar feed'); await page.click('#fmake'); await wait(600); await need('#furl', 'the feed address'); await snap('feed'); await page.click('#fx');
  await page.click('#addbtn'); await wait(300); await need('#ano_email', 'No email on hand entry'); await snap('add'); await page.click('#ax');
  /* hire details from the drawer of the booked person (moved into the past first) */
  await page.close();
};
await run(1366, 900, 'desktop'); await run(820, 1180, 'tablet'); await run(390, 844, 'phone');
/* demo mode: the switch, the band, every screen full of made-up data, at both widths; no script errors and nothing wider than the screen */
const runDemo = async (w, hgt, tag) => {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: hgt, isMobile: w < 500, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) errors.push(`${tag} console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Elena Varga' : undefined));
  const snap = async (n) => { if (SHOTS) { await page.screenshot({ path: join(SHOTS, `${tag}-${n}.png`), fullPage: false }); shots++; } };
  const wait = (ms = 600) => new Promise((r) => setTimeout(r, ms));
  const wide = async (what) => { const x = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (x > 2) errors.push(`${tag}: ${what} is ${x}px wider than the screen`); };
  const band = async (what) => { if (!(await page.evaluate(() => /Demo: made-up data\. Nothing here is real\./.test(document.querySelector('#demoband')?.textContent || '')))) errors.push(`${tag}: no demo band on ${what}`); };
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  if (!(await page.evaluate(() => document.querySelector('#demosw')?.checked))) { await page.evaluate(() => { const x = document.querySelector('#demosw'); x.checked = true; x.dispatchEvent(new Event('change')); }); await wait(1500); }
  if (!(await page.evaluate(() => document.querySelector('#demosw')?.checked))) errors.push(`${tag}: the Demo switch did not stay on`);
  const view = async (v) => { await page.evaluate((v) => document.querySelector(`nav button[data-v="${v}"]`).click(), v); await wait(900); await band(v); await wide(v); };
  await page.reload({ waitUntil: 'networkidle0' }); await wait(600); await band('a reload (the mode is remembered)');
  for (const loc of ['1', 'all']) {
    await page.select('#locsel', loc); await wait(900);
    await view('hub'); await wait(600); await page.evaluate(() => document.querySelector('#ntile .stat')?.click()); await wait(1000); await wide('New to process'); await snap(`demo-${loc}-process`);
    await view('hub'); await wait(500); await snap(`demo-${loc}-hub`);
    for (const st of ['due', 'stagnant', 'booked', 'hold', 'react', 'removed']) { await page.select('#lst_s', st); await wait(500); await wide('the list: ' + st); }
    await view('hub'); await wait(600); await snap(`demo-${loc}-hub-tiles`);
    await page.evaluate(() => document.querySelector('#lst_rows tr.click')?.click()); await wait(900); await wide('the applicant drawer'); await snap(`demo-${loc}-drawer`); await page.evaluate(() => document.querySelector('#dx')?.click());
    await view('calendar'); await snap(`demo-${loc}-calendar`);
    await page.evaluate(() => document.querySelector('#cm')?.click()); await wait(700); await wide('the calendar (other view)');
    await view('hired'); await snap(`demo-${loc}-hired`);
    await view('reports'); for (const k of ['show', 'source', 'activity', 'bookedby', 'retention']) { await page.evaluate((k) => document.querySelector(`.tabs2 button[data-k="${k}"]`)?.click(), k); await wait(700); await wide('report ' + k); await snap(`demo-${loc}-report-${k}`); }
  }
  await page.select('#locsel', '1'); await wait(800);
  /* 9 Dec: the resume queue, its batches and Removed list; the call-list sequence filter */
  await view('resumes'); await wait(600); if (!(await page.$('#qfirst'))) errors.push(`${tag}: no resume in the demo queue`); await snap('demo-resumes-queue');
  for (const t of ['batches', 'removed', 'upload']) { await page.evaluate((t) => document.querySelector(`[data-rt="${t}"]`)?.click(), t); await wait(700); await band('resumes ' + t); await wide('resumes ' + t); await snap('demo-resumes-' + t); }
  await view('hub'); await page.select('#lst_s', 'sequence'); await wait(700); await wide('the list: sequence'); await snap('demo-hub-sequence');
  /* 10 Dec: the Dashboard and the scheduler's made-up schedules in demo */
  await view('dash'); await wait(700); await page.evaluate(() => document.querySelector('[data-dr="week"]').click()); await wait(900); await band('dashboard'); await wide('dashboard'); await snap('demo-dashboard');
  await view('admin'); await wait(900); if (!(await page.$('#schedbox [data-sl]'))) errors.push(`${tag}: no demo schedules`); await page.evaluate(() => document.querySelector('#schedbox [data-sl]')?.click()); await wait(700); await page.evaluate(() => document.querySelector('#schedout [data-gi]')?.click()); await wait(600);
  await page.evaluate(() => document.querySelector('#schedbox').scrollIntoView({ block: 'start' })); await wide('the scheduler'); await snap('demo-scheduler');
  await view('admin'); for (const k of ['loc', 'rounds', 'team', 'tpl', 'apply', 'import', 'mail', 'export', 'demo']) { await page.evaluate((k) => document.querySelector(`.tabs2 button[data-k="${k}"]`)?.click(), k); await wait(700); await band('admin ' + k); await wide('admin ' + k); await snap(`demo-admin-${k}`); }
  if (!(await page.$('#dreset'))) errors.push(`${tag}: no Reset demo in Admin`);
  await page.close();
};
await runDemo(1366, 900, 'demo-desktop'); await runDemo(390, 844, 'demo-phone');
/* Reset demo from the band, then the switch off again */
{ const page = await browser.newPage(); await page.setViewport({ width: 1366, height: 900 }); page.on('pageerror', (e) => errors.push('demo reset: ' + e.message)); page.on('dialog', (d) => d.accept());
  await page.goto(BASE, { waitUntil: 'networkidle0' }); await page.evaluate(() => document.querySelector('#demoreset')?.click()); await new Promise((r) => setTimeout(r, 2500));
  if (!(await page.$('#demoband'))) errors.push('demo reset: the band is gone after a reset');
  await page.evaluate(() => { const x = document.querySelector('#demosw'); x.checked = false; x.dispatchEvent(new Event('change')); }); await new Promise((r) => setTimeout(r, 1500));
  if (await page.$('#demoband')) errors.push('demo off: the band is still there'); await page.close(); }
/* 17 Dec 2026: the version picker (the owner sees Blank and ADA export too): each version's band, its Reset, every main screen without a script error */
for (const [w, hgt, tag] of [[1366, 900, 'versions-desktop'], [390, 844, 'versions-phone']]) {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: hgt, isMobile: w < 500 }); page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`)); page.on('dialog', (d) => d.accept());
  const wait = (ms = 900) => new Promise((r) => setTimeout(r, ms)); await page.goto(BASE, { waitUntil: 'networkidle0' });
  if (!(await page.$('#storesel'))) errors.push(`${tag}: no version picker for the owner`);
  for (const [st, re] of [['blank', /^Blank version/], ['ada', /^ADA export/]]) {
    await page.select('#storesel', st); await wait(2000);
    if (!re.test(await page.evaluate(() => document.querySelector('#demoband')?.textContent || ''))) errors.push(`${tag}: no ${st} band`);
    for (const v of ['dash', 'hub', 'calendar', 'admin']) { await page.evaluate((v) => document.querySelector(`nav button[data-v="${v}"]`)?.click(), v); await wait(); const x = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (x > 2) errors.push(`${tag}: ${st} ${v} is ${x}px wider than the screen`); }
    await page.evaluate(() => document.querySelector('.tabs2 button[data-k="demo"]')?.click()); await wait(); if (!(await page.$('#dreset'))) errors.push(`${tag}: no Reset in ${st}`);
    if (SHOTS) { await page.screenshot({ path: join(SHOTS, `${tag}-${st}.png`) }); shots++; }
  }
  await page.select('#storesel', 'real'); await wait(1500); if (await page.$('#demoband')) errors.push(`${tag}: the band stayed on the real desk`); await page.close();
}
/* the self-booking page at phone size */
{ const tok = (execFileSync('php', ['-r', "require 'lib.php'; echo json_encode(all(\"SELECT body FROM outbox WHERE trig = 'bookinglink' AND channel = 'text'\"));"], { env, cwd: join(APP, 'api') }).toString().match(/t=([a-f0-9]{32})/) || [])[1];
  const page = await browser.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true }); page.on('pageerror', (e) => errors.push('book: ' + e.message));
  const r = await page.goto(BASE + 'book/?t=' + tok); if (r.status() !== 200) errors.push('book page ' + r.status()); if (SHOTS) { await page.screenshot({ path: join(SHOTS, 'phone-selfbook.png') }); shots++; }
  await page.close(); }
/* 1 Jan 2027: the QR check-in: the page at phone size (form, a match, no match), the Admin "Check-in QR" box and its poster, the Call Hub's
   "Checked in today" box, the badge and the alert */
{ const sq = (s) => execFileSync('php', ['-r', `require 'lib.php'; echo json_encode(q($argv[1])->fetchAll());`, s], { env, cwd: join(APP, 'api') }).toString();
  const ci = (await api('checkin', { loc: 1 })).checkin; if (!ci?.url) errors.push('check-in: no link');
  sq(`UPDATE interviews SET start = ${Math.floor(Date.now() / 1000) + 1800}, done_by = 'Test Owner' WHERE app_id = ${ids[1]} AND status = 'booked'`);
  const page = await browser.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true }); page.on('pageerror', (e) => errors.push('checkin: ' + e.message));
  const snapP = async (n) => { if (SHOTS) { await page.screenshot({ path: join(SHOTS, 'phone-checkin-' + n + '.png') }); shots++; } };
  let r = await page.goto(ci.url); if (r.status() !== 200 || !(await page.$('#who'))) errors.push('checkin page ' + r.status()); await snapP('form');
  await page.type('#who', '(303) 555-0162'); await Promise.all([page.waitForNavigation(), page.click('button')]); if (!/checked in/.test(await page.content())) errors.push('checkin: no match for the booked person'); await snapP('done');
  await page.goto(ci.url); await page.type('#who', '303-555-0199'); await Promise.all([page.waitForNavigation(), page.click('button')]); if (!/couldn't find/.test(await page.content())) errors.push('checkin: the no-match answer'); await snapP('nomatch');
  if ((await page.goto(ci.url.replace(/k=[a-f0-9]{4}/, 'k=0000'))).status() !== 404) errors.push('checkin: a wrong key is not 404'); await page.close();
  for (const [w, hgt, tag] of [[1366, 900, 'desktop'], [390, 844, 'phone']]) {
    const p = await browser.newPage(); await p.setViewport({ width: w, height: hgt, isMobile: w < 500 }); p.on('pageerror', (e) => errors.push(`checkin ${tag}: ${e.message}`)); p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Test Owner' : undefined));
    const wait = (ms = 900) => new Promise((r) => setTimeout(r, ms)); const snap = async (n) => { if (SHOTS) { await p.screenshot({ path: join(SHOTS, `${tag}-checkin-${n}.png`) }); shots++; } };
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    if (await p.$('#storesel')) { await p.select('#storesel', 'real'); await wait(1200); }
    await p.evaluate(() => document.querySelector('nav button[data-v="admin"]').click()); await wait(1500);
    await p.evaluate(() => document.querySelector('#cibox')?.scrollIntoView({ block: 'start' })); await wait(800); if (!(await p.$('#cibox svg'))) errors.push(`checkin ${tag}: no QR in Admin`); await snap('admin-qr');
    if (tag === 'desktop') { const tp = new Promise((res) => browser.once('targetcreated', (t) => res(t))); await p.click('#cipost'); const pp = await (await tp).page(); await new Promise((r) => setTimeout(r, 800));
      if (pp) { await pp.setViewport({ width: 900, height: 1164 }); if (!/Scan to check in/.test(await pp.content())) errors.push('checkin: the poster'); if (SHOTS) { await pp.screenshot({ path: join(SHOTS, 'desktop-checkin-poster.png'), fullPage: true }); shots++; } await pp.close(); } else errors.push('checkin: no poster window'); }
    await p.evaluate(() => document.querySelector('nav button[data-v="hub"]').click()); await wait(1500); if (!(await p.$('#arrbox [data-ivshow]'))) errors.push(`checkin ${tag}: no Checked in today box`);
    await p.evaluate(() => document.querySelector('#arrbox')?.scrollIntoView({ block: 'center' })); await snap('hub-arrived');
    await p.evaluate(() => document.querySelector('nav button[data-v="calendar"]').click()); await wait(1200); if (!(await p.$('.arrchip'))) errors.push(`checkin ${tag}: no Arrived badge on the calendar`); await p.evaluate(() => document.querySelector('.arrchip')?.scrollIntoView({ block: 'center' })); await snap('calendar-badge');
    await p.evaluate(() => document.querySelector('#alertbtn')?.click()); await wait(900); if (!(await p.$('[data-alshow]'))) errors.push(`checkin ${tag}: no Mark showed on the alert`); await snap('alert'); await p.evaluate(() => document.querySelector('#alx')?.click());
    await p.close(); } }
await browser.close(); srv.kill(); rmSync(D, { recursive: true, force: true });
console.log(errors.length ? 'SCREEN ERRORS:\n' + errors.join('\n') : `screens: no script errors at desktop and phone width${SHOTS ? ` (${shots} screenshots)` : ''}`);
process.exit(errors.length ? 1 : 0);
