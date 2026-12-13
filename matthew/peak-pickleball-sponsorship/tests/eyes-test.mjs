/* See someone's home, inside their apps (13 Dec 2026, Matthew: "Go through see through their eyes options and review everything also build in
   an options so that I can click on apps in their homepage so i can see what they see inside the apps incase i need to remove or add stuff").
   The desk's X-View-As on the Peak home's own apps (QR codes, Peak numbers, Review replies, Contracts, Tours, the Design studio), an apps
   account (Tyler, Cammie) included; look only (every change 409); the header means nothing on anyone else's sign-in; va.js, the page side.
   The desk on its own PHP server with a fresh copy of desk-data-local and stand-in accounts; nothing is sent anywhere.
     node matthew/peak-pickleball-sponsorship/tests/eyes-test.mjs */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, rmSync, mkdtempSync, cpSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), REPO = join(ROOT, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, failN = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { failN++; console.log('  FAIL ' + m); } };

const T = mkdtempSync(join(tmpdir(), 'peakeyes-')), LD = join(T, 'desk'), WEB = join(LD, 'web');
mkdirSync(LD, { recursive: true }); for (const f of ['seed.json', 'expo-seed.json', 'peak-records.json', 'accounts.json', 'scans.json']) if (existsSync(join(ROOT, 'desk-data-local', f))) copyFileSync(join(ROOT, 'desk-data-local', f), join(LD, f));
mkdirSync(WEB); cpSync(join(ROOT, 'app/api'), join(WEB, 'api'), { recursive: true }); copyFileSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(WEB, 'api', 'jv-lib.php'));
for (const f of ['manifest.json', 'va.js']) copyFileSync(join(ROOT, 'app', f), join(WEB, f));
const denv = { ...process.env, DESK_DATA: LD, DESK_CAL_DEFAULT: 'off', PEAK_HANDOFF_KEY: join(LD, 'peak-handoff', 'handoff.key') };
const dphp = (args) => spawnSync('php', [join(WEB, 'api/desk.php'), ...args], { encoding: 'utf8', env: denv });
const acct = (n, r, apps) => { const c = dphp(['addaccount', n, r]).stdout.match(/(\d{6})/)[1]; if (apps) dphp(['setapps', n, apps]); return c; };
const MC = acct('Matthew Sharpe', 'admin'), TYC = acct('Tyler', 'apps', 'qr,numbers'), CAC = acct('Cammie', 'apps', 'qr,numbers'), BRC = acct('Brandon Long', 'seller', 'qr,numbers'), LAC = acct('Lance', 'seller', 'qr');
let server;
try {
  const PORT = 8800 + Math.floor(Math.random() * 300), ORIGIN = `http://127.0.0.1:${PORT}`, API = ORIGIN + '/api/desk.php';
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', WEB], { env: denv, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/manifest.json'); break; } catch { await sleep(100); } }
  const client = (hdr0 = {}) => { let ck = ''; return async (action, body, hdr = {}) => { const r = await fetch(`${API}?action=${action}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json', 'X-Desk': '1' } : {}), ...(ck ? { Cookie: ck } : {}), ...hdr0, ...hdr }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const j = await r.json().catch(() => ({})); j._status = r.status; return j; }; };
  const m = client(), ty = client(), la = client();
  ok((await m('signin', { code: MC })).name === 'Matthew Sharpe' && (await ty('signin', { code: TYC })).name === 'Tyler' && (await la('signin', { code: LAC })).name === 'Lance', 'Matthew, Tyler (Peak apps) and Lance (a seller) sign in');
  const as = (n) => ({ 'X-View-As': n });

  console.log('Matthew opens their apps as them');
  const me = await m('me', undefined, as('Tyler'));
  ok(me.ok && me.name === 'Tyler' && me.viewing === true && me.tiles.map((t) => t.k).sort().join() === 'contracts,numbers,qr', 'Tyler’s home as Matthew: his tiles (Contracts, QR codes, Peak numbers), look only');
  const ql = await m('qrlist', undefined, as('Tyler')), qm = await m('qrlist');
  ok(ql.ok && Array.isArray(ql.codes) && ql.canEdit === true && qm.ok, 'QR codes as Tyler: his list, as he sees it (an apps account, which before only showed its home)');
  const nl = await m('numbers', undefined, as('Tyler'));
  ok(nl.ok, 'Peak numbers as Tyler: his page');
  ok((await m('numbers', undefined, as('Lance')))._status === 403, 'Peak numbers as Lance (not on his home): 403, as he gets');
  ok((await m('thlist', undefined, as('Tyler')))._status === 403 && (await m('rvlist', undefined, as('Tyler')))._status === 403, 'Tours and Review replies as Tyler (not on his home): 403, as he gets');
  const th = await m('thlist', undefined, as('Brandon Long'));
  ok(th.ok, 'Tours as Brandon Long: his read-only tours');
  ok([403, 404].includes((await m('data', undefined, as('Tyler')))._status), 'the sponsor desk as Tyler: refused (the Peak apps account has no desk)');
  ok((await m('dslib', undefined, as('Cammie')))._status === 403, 'the Design studio as Cammie while its switch is off: 403, as she gets');

  console.log('Look only: the server refuses every change');
  const before = (await m('qrlist')).codes.length;
  const q1 = await m('qrnew', { title: 'Eyes test', dest: 'https://peakpickleball.us/', folder: '' }, as('Tyler'));
  ok(q1._status === 409 && q1.why === 'viewing' && (await m('qrlist')).codes.length === before, 'a new QR code as Tyler: 409 (look only), nothing made');
  const q2 = await m('qrremove', { id: 'x' }, as('Brandon Long'));
  ok(q2._status === 409 && q2.why === 'viewing', 'removing a QR code as Brandon Long: 409');
  ok((await m('ccopen', { cid: 'c0000000000' }, as('Tyler')))._status === 409 && (await m('ccstart', { did: 'd1', day: '2027-01-01' }, as('Tyler')))._status === 409, 'Open & sign and the start date as Tyler: 409');
  ok((await m('rvpost', { id: 'x', text: 'x', approve: true }, as('Tyler')))._status === 409 && (await m('dssave', { name: 'x' }, as('Cammie')))._status === 409, 'posting a review reply and saving a design as them: 409');
  ok((await m('homego', { app: 'emails' }, as('Brandon Long')))._status >= 400 && (await m('homedocs', {}, as('Tyler')))._status >= 400, 'no handoff to their Emails, Posts or Documents from Matthew’s sign-in (Emails and Posts read the header themselves)');
  ok((await m('jvsend', { text: 'hello' }, as('Tyler')))._status >= 400 && (await m('jvsend', { text: 'hello' }, as('Brandon Long')))._status === 409, 'the chat as Tyler or Brandon Long: refused, nothing sent');

  console.log('Nobody else can use it');
  const tme = await ty('me', undefined, as('Brandon Long')), lme = await la('me', undefined, as('Tyler'));
  ok(tme.name === 'Tyler' && !tme.viewing && !tme.canView && lme.name === 'Lance' && !lme.viewing, 'the header on Tyler’s and Lance’s own sign-ins: they stay themselves');
  ok((await la('qrlist', undefined, as('Tyler'))).canEdit === true && (await la('numbers', undefined, as('Tyler')))._status === 403, 'Lance with the header: his own QR codes, still no Peak numbers (never Tyler’s)');
  ok((await ty('viewaslist&home=1'))._status === 403 && (await la('viewaslist&home=1'))._status === 403, 'the picker: 403 for anyone but Matthew');

  console.log('Leaving it');
  const back = await m('me');
  ok(back.name === 'Matthew Sharpe' && !back.viewing && back.canView === true, 'without the header Matthew is himself again');

  console.log('The page side (va.js, the home)');
  const run = (stored, url) => { const calls = []; const ss = { getItem: (k) => (k === 'peakhome.viewas' ? stored : null), removeItem() {} };
    const doc = { body: { insertBefore() {}, firstChild: null }, getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {} }), addEventListener() {}, title: '' };
    const w = { sessionStorage: ss, location: { href: ORIGIN + url, origin: ORIGIN, pathname: url }, document: doc, URL, Headers, Object, fetch: (u, o) => { calls.push([String(u), o]); return Promise.resolve(); } };
    w.window = w; vm.runInNewContext(readFileSync(join(ROOT, 'app/va.js'), 'utf8'), w); return { w, calls }; };
  { const { w, calls } = run('Tyler', '/qr/'); w.fetch('../api/desk.php?action=qrlist', { credentials: 'same-origin' }); w.fetch('https://example.com/x'); w.fetch('../api/desk.php?action=qrnew', { method: 'POST', headers: { 'X-Desk': '1' } });
    ok(calls[0][1].headers['X-View-As'] === 'Tyler' && !(calls[1][1] && calls[1][1].headers) && calls[2][1].headers['X-View-As'] === 'Tyler' && calls[2][1].headers['X-Desk'] === '1', 'va.js: X-View-As on every desk call (reads and writes, the server refuses the writes), never on another site'); }
  { const { w, calls } = run('', '/qr/'); w.fetch('../api/desk.php?action=qrlist', {}); ok(!calls[0][1].headers, 'va.js: nobody picked, nothing added'); }
  const home = readFileSync(join(ROOT, 'app/home/index.html'), 'utf8');
  ok(home.includes("location.href = CT + '?as=' + encodeURIComponent(ME.name)") && home.includes("emails: '/outbox-092b0f/auto/?w=peak', posts: '/posts-9f88b1/?from=peak'") && /\(qr\|numbers\|reviews\|tours\|design\)/.test(home), 'the home: Contracts with ?as=, Emails and Posts, and the Peak apps open as them');
  for (const d of ['qr', 'numbers', 'reviews', 'tours', 'design']) ok(readFileSync(join(ROOT, 'app', d, 'index.html'), 'utf8').includes('<script src="../va.js"></script>'), d + ': loads va.js');
} finally {
  if (server) server.kill(); rmSync(T, { recursive: true, force: true });
}
console.log(`eyes: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
