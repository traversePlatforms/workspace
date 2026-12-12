// The Traverse home's two server pages (12 Dec 2026): api/todo.php (the to-do card's counts) and connections/ (the Connections list), on
// PHP's own server over a made-up site: Matthew's one sign-in (a stand-in J.A.R.V.I.S. pass), posts, prospects and the private list.
//   node assistant/home/tests/home-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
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
} finally { srv.kill(); fs.rmSync(T, { recursive: true, force: true }); }
console.log(`home-test: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
