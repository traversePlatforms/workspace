// The Traverse home's two server pages (12 Dec 2026): api/todo.php (the to-do card's counts) and connections/ (the Connections list), on
// PHP's own server over a made-up site: Matthew's one sign-in (a stand-in J.A.R.V.I.S. pass), posts, prospects and the private list.
//   node assistant/home/tests/home-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'home-test-')), PUB = path.join(T, 'public_html', 'home-bb5624');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const w = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
for (const f of ['api/todo.php', 'connections/index.php']) w(path.join(PUB, f), fs.readFileSync(path.join(REPO, 'assistant/home', f)));
w(path.join(T, 'owner-signin/owner.php'), fs.readFileSync(path.join(REPO, 'shared/owner-signin/owner.php')));
const tok = crypto.randomBytes(32).toString('hex');
w(path.join(T, 'jv/owner-pass.json'), JSON.stringify({ [crypto.createHash('sha256').update(tok).digest('hex')]: { at: Math.floor(Date.now() / 1000) } }));
const post = (client, status, type, req) => ({ client, status, type, requests: req ? [{ answered: false }] : [] });
w(path.join(T, 'post-calendar-data/state.json'), JSON.stringify({ posts: { a: post('sixfold', 'draft', 'single'), b: post('sixfold', 'draft', 'newsletter'), c: post('sixfold', 'published', 'newsletter') } }));
w(path.join(T, 'post-calendar-surge-data/state.json'), JSON.stringify({ posts: { a: post('surge', 'draft', 'single'), b: post('surge', 'draft', 'single', true), c: post('surge', 'draft', 'photoset') } }));
fs.mkdirSync(path.join(T, 'post-calendar-traverse-data'), { recursive: true });   // a new calendar: no state yet = 0
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
const ev = [{ t: 'next', id: 'a', next: { date: day(-2), what: '' } }, { t: 'next', id: 'b', next: { date: day(0), what: '' } }, { t: 'next', id: 'c', next: { date: day(3), what: '' } },
  { t: 'next', id: 'd', next: { date: day(-1), what: '' } }, { t: 'status', id: 'd', status: 'no' }, { t: 'warm', id: 'e' }, { t: 'warm', id: 'f' }, { t: 'status', id: 'f', status: 'talking' }, { t: 'sent', id: 'g' }];
w(path.join(T, 'traverse-prospects-data/events.log'), ev.map(e => JSON.stringify(e)).join('\n') + '\n');
w(path.join(T, 'home-private/connections.html'), fs.readFileSync(path.join(REPO, 'assistant/connections/connections.html')));
w(path.join(T, 'home-private/connections.pdf'), '%PDF-1.4 test');
w(path.join(T, 'home-private/register.json'), JSON.stringify({ open: 7, done: 3, lanes: { peak: 4, traverse: 3 }, changed: '2026-12-11T18:20:51-07:00' }));
const port = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn('php', ['-S', '127.0.0.1:' + port, '-t', path.join(T, 'public_html')], { env: { ...process.env, HOME_SITE: T, OWNER_JV_DATA: path.join(T, 'jv'), OWNER_PEAK_DESK_DATA: path.join(T, 'nopeak') }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 700));
const get = async (u, signed) => { const r = await fetch('http://127.0.0.1:' + port + '/home-bb5624/' + u, { headers: signed ? { Cookie: 'jvown=' + tok } : {} }); return { s: r.status, t: r.headers.get('content-type') || '', b: await r.text() }; };
try {
  let r = await get('api/todo.php'); ok(r.s === 401 && !r.b.includes('posts'), 'todo: signed out = 401, no counts');
  r = await get('api/todo.php', true); const j = JSON.parse(r.b);
  ok(r.s === 200 && j.ok, 'todo: Matthew signed in');
  ok(j.posts.sixfold_nl.n === 1, 'Sixfold: newsletters only (1 draft newsletter; its social drafts are Jen\'s)');
  ok(j.posts.surge.n === 2, 'Surge: drafts waiting, less one with an open change request');
  ok(j.posts.traverse.n === 0, 'Traverse: a calendar with no posts yet counts 0');
  ok(j.posts.peak === null, 'Peak: no data folder = null (left out, never 0)');
  ok(j.prospects.due.n === 2 && j.prospects.due.late === 1, 'prospects: due today and late, not future or knocked off');
  ok(j.register && j.register.open === 7 && j.register.lanes.peak === 4, 'register: the Full to-do list counts come through');
  ok(j.prospects.warm.n === 1, 'prospects: warm reply counted until the company moves on');
  r = await get('connections/'); ok(r.s === 200 && !r.b.includes('<table') && r.b.includes('yours only'), 'connections: signed out sees no list');
  r = await get('connections/?pdf=1'); ok(!r.t.includes('pdf'), 'connections: signed out gets no PDF');
  r = await get('connections/', true); const r0 = r; ok(r.b.includes('<table') && r.b.includes('Stripe') && r.b.includes('Updated 12 Dec 2026') && !r.b.includes('tv-foot'), 'connections: the list, its date, without the PDF\'s header and footer');
  ok(r.b.includes('class="tv-home"') && r.b.includes('?pdf=1'), 'connections: Home button and the PDF link');
  r = await get('connections/?pdf=1', true); ok(r.t === 'application/pdf' && r.b.startsWith('%PDF'), 'connections: the PDF for Matthew');
  // 12 Dec: the scheduled jobs part: the PDF's copy, replaced by the live copy when it is there and under a day old
  ok(r0.b.includes('Scheduled jobs') && r0.b.includes('data-job="srv-azure"') && r0.b.includes('Scans we still need') && r0.b.includes('As of'), 'jobs: the PDF copy is on the page');
  const lf = path.join(T, 'home-private/connections-jobs.html');
  w(lf, '<!-- jobs:start -->\n<h2>Scheduled jobs</h2><p>LIVE-COPY-X</p>\n<!-- jobs:end -->\n');
  r = await get('connections/', true); ok(r.b.includes('LIVE-COPY-X') && !r.b.includes('data-job="srv-azure"') && r.b.includes('Stripe'), 'jobs: the live copy goes in its place');
  r = await get('connections/'); ok(!r.b.includes('LIVE-COPY-X'), 'jobs: signed out sees no live copy');
  const old = Date.now() / 1000 - 2 * 86400; fs.utimesSync(lf, old, old);
  r = await get('connections/', true); ok(!r.b.includes('LIVE-COPY-X') && r.b.includes('data-job="srv-azure"'), 'jobs: a live copy over a day old is not used');
  w(lf, '<script>x</script>'); r = await get('connections/', true); ok(!r.b.includes('<script>x') && r.b.includes('data-job="srv-azure"'), 'jobs: a file without the markers is not used');
  /* 12 Dec 2026 (Matthew: "go ahead with the compact to do strip"): the To do card in a real browser: one line per company, zeros hidden,
     "all clear", every count a link to its old place, the register on one line, Show/Hide remembered; screenshots at 1366 and 390 wide
     (HOME_SHOTS=<folder>). Needs PUPPETEER_CORE (a puppeteer-core folder); without it these checks are skipped and say so. */
  const PC = [process.env.PUPPETEER_CORE, '/tmp/claude-1000/s/112285916551/scratchpad/node_modules/puppeteer-core'].find(p => p && fs.existsSync(path.join(p, 'lib/esm/puppeteer/puppeteer-core.js')));
  if (!PC) console.log('home-test: PUPPETEER_CORE not set: the To do strip checks were skipped');
  else {
    for (const f of ['index.html', 'home.js', 'home.css', 'traverse-mark-reverse.svg', 'traverse-mark-color.svg', 'pk.js']) w(path.join(PUB, f), fs.readFileSync(path.join(REPO, 'assistant/home', f)));
    /* a stand-in for the Peak app's answer (his Peak sign-in): 435 five-star waiting, 2 to sign, reviews 9 (7 low), 0 follow-ups, 1 inbox, 4 leads */
    w(path.join(T, 'public_html/peak-desk-28d38d/api/desk.php'), `<?php header('Content-Type: application/json'); if (($_GET['action'] ?? '') === 'myleads') { echo '{"ok":true,"counts":{"open":4}}'; exit; }
echo json_encode(['ok' => true, 'name' => 'Matthew Sharpe', 'summary' => ['five' => ['n' => 12, 'waiting' => 435], 'tosign' => ['n' => 2]], 'tiles' => [['k' => 'reviews', 'n' => ['waiting' => 9, 'low' => 7]], ['k' => 'desk', 'n' => ['due' => 0, 'late' => 0, 'inbox' => 1]]]]);`);
    const puppeteer = (await import(pathToFileURL(path.join(PC, 'lib/esm/puppeteer/puppeteer-core.js')).href)).default;
    const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
    try {
      const pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
      await pg.setCookie({ name: 'jvown', value: tok, domain: '127.0.0.1', path: '/' });
      await pg.setViewport({ width: 1366, height: 900 });
      await pg.goto('http://127.0.0.1:' + port + '/home-bb5624/', { waitUntil: 'networkidle0' });
      await pg.waitForFunction(() => !document.querySelector('#todo-body') || !/Loading/.test(document.querySelector('#todo-body').textContent), { timeout: 5000 }).catch(() => {});
      const S = await pg.evaluate(() => {
        const b = document.getElementById('todo-body'); const line = co => b.querySelector('.tdl[data-co=' + co + ']');
        const links = co => [...line(co).querySelectorAll('a.tdi')].map(a => ({ t: a.textContent.trim(), h: a.getAttribute('href'), title: a.title }));
        const reg = b.querySelector('a.reg');
        return { lines: b.querySelectorAll('.tdl').length, peak: links('peak'), sixfold: links('sixfold'), traverse: links('traverse'), surge: links('surge'),
          sixText: line('sixfold').textContent, travText: line('traverse').textContent, reg: reg && reg.textContent.replace(/\s+/g, ' ').trim(), regH: reg && reg.getAttribute('href'),
          regLines: reg ? Math.round(reg.getBoundingClientRect().height / parseFloat(getComputedStyle(reg).lineHeight || '20')) : 0, h: b.getBoundingClientRect().height,
          peakTop: line('peak').getBoundingClientRect().height };
      });
      ok(S.lines === 4, 'strip: one line per company (' + S.lines + ')');
      ok(S.peak.map(x => x.t).join('|') === '12 5-star replies|2 to sign|9 reviews 7 at 1–3 stars|4 leads|1 inbox', 'strip: Peak counts in order, zeros hidden, sub-notes small (' + S.peak.map(x => x.t).join('|') + ')');
      ok(S.peak.find(x => /reviews/.test(x.t)).h === '/peak-desk-28d38d/reviews/' && S.peak.find(x => /leads/.test(x.t)).h === '/peak-desk-28d38d/#myleads' && /Review replies to approve \(7 at 1–3 stars\)/.test(S.peak.find(x => /reviews/.test(x.t)).title), 'strip: each count links where its row did, the full words as its tooltip');
      ok(S.sixfold.length === 1 && S.sixfold[0].t === '1 newsletter' && /issues only/.test(S.sixfold[0].title) && S.sixfold[0].h === '/posts-ab8c57/', 'strip: Sixfold newsletter count ' + JSON.stringify(S.sixfold));
      ok(S.traverse.map(x => x.t).join('|') === '2 follow-ups 1 late|1 warm reply' && !/posts/.test(S.travText), 'strip: Traverse follow-ups and warm replies; its 0 posts hidden ' + JSON.stringify(S.traverse));
      ok(S.surge.length === 1 && S.surge[0].t === '2 posts', 'strip: Surge posts');
      ok(/^7 open · 4 Peak · 3 Traverse ?›$/.test(S.reg) && /claude\.ai\/artifact/.test(S.regH), 'register: one line, linking to the register (' + S.reg + ')');
      ok(S.h < 260, 'strip: compact on a 1366 screen (' + Math.round(S.h) + 'px)');
      if (process.env.HOME_SHOTS) { fs.mkdirSync(process.env.HOME_SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'todo-strip-1366.png') }); }
      /* a company with nothing: "all clear" */
      w(path.join(T, 'post-calendar-surge-data/state.json'), JSON.stringify({ posts: {} }));
      await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      ok(await pg.evaluate(() => { const l = document.querySelector('.tdl[data-co=surge]'); return !l.querySelector('a') && /all clear/.test(l.textContent); }), 'strip: a company with nothing waiting says all clear');
      /* Show / Hide remembered */
      await pg.click('.tdtog'); ok(await pg.evaluate(() => document.getElementById('todo-body').hidden && localStorage.getItem('home.todo.open') === '0'), 'strip: Hide folds it and is remembered');
      await pg.reload({ waitUntil: 'networkidle0' }); ok(await pg.evaluate(() => document.getElementById('todo-body').hidden), 'strip: still folded after a reload');
      await pg.click('.tdtog'); ok(await pg.evaluate(() => !document.getElementById('todo-body').hidden), 'strip: Show opens it again');
      await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      const sw = await pg.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 391, 'strip: a phone does not scroll sideways (' + sw + ')');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'todo-strip-390.png') });
      ok(await pg.evaluate(() => !!document.querySelector('a.ib[href="/home-bb5624/signin/"]')), 'the Sign-in key button is on the home');
      ok(!errs.length, 'no page errors ' + errs.join(' '));
    } finally { await br.close(); }
  }
} finally { srv.kill(); fs.rmSync(T, { recursive: true, force: true }); }
console.log(`home-test: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
