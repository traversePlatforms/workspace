// Passkey sign-in (12 Dec 2026): Matthew signs in once on the Traverse home with Face ID / fingerprint and his apps open with no code.
// A throwaway copy of the site's layout (public_html/<app>, the data beside it, owner-signin/owner.php + passkey.php), served by php -S, and
// headless Chrome with a virtual authenticator (CDP WebAuthn.addVirtualAuthenticator) standing in for Face ID. No real code, cookie or data.
//   PUPPETEER_CORE=/path/to/node_modules/puppeteer-core node shared/owner-signin/tests/passkey-test.mjs      (PK_PORT= to move the port)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const PORT = +process.env.PK_PORT || 8873;
const PC = [process.env.PUPPETEER_CORE, '/tmp/claude-1000/s/112285916551/scratchpad/node_modules/puppeteer-core', path.join(REPO, 'node_modules/puppeteer-core')].find(p => p && fs.existsSync(path.join(p, 'lib/esm/puppeteer/puppeteer-core.js')));
if (!PC) { console.log('passkey: PUPPETEER_CORE is not set (a puppeteer-core folder): FAILED to run'); process.exit(1); }
const puppeteer = (await import(pathToFileURL(path.join(PC, 'lib/esm/puppeteer/puppeteer-core.js')).href)).default;

const R = fs.mkdtempSync(path.join(os.tmpdir(), 'passkey-'));
const PUB = path.join(R, 'public_html');
let pass = 0, failN = 0;
const ok = (c, what) => { if (c) pass++; else { failN++; console.log('FAIL:', what); } };
const mk = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(R, to)), { recursive: true }); fs.cpSync(path.join(REPO, from), path.join(R, to), { recursive: true }); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hex = n => crypto.randomBytes(n).toString('hex');
const now = Math.floor(Date.now() / 1000);
const phpHash = s => spawnSync('php', ['-r', 'echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'], { input: s }).stdout.toString();
const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(R, f), 'utf8')); } catch { return {}; } };

/* ---- the shared check, the home ---- */
cp('shared/owner-signin/owner.php', 'owner-signin/owner.php');
cp('shared/owner-signin/passkey.php', 'owner-signin/passkey.php');
for (const f of ['api/passkey.php', 'signin/index.html', 'pk.js', 'home.css', 'api/todo.php', 'traverse-mark-reverse.svg']) cp('assistant/home/' + f, 'public_html/home-bb5624/' + f);
/* the stand-ins for the anchors: Matthew's J.A.R.V.I.S. pass (his "usual way"), a staff Peak sign-in (Cammie) */
const JV = hex(32), CAMMIE = hex(24);
mk(path.join(R, 'assistant-private', 'data', 'owner-pass.json'), JSON.stringify({ [sha(JV)]: { at: now - 60 } }));
/* the J.A.R.V.I.S. alert stand-in: writes what it was given */
mk(path.join(R, 'jv-stand-in.php'), `<?php file_put_contents(${JSON.stringify(path.join(R, 'alerts.txt'))}, json_encode(array_slice($argv, 1)) . ' ' . stream_get_contents(STDIN) . "\\n", FILE_APPEND);`);

/* ---- the apps ---- */
cp('assistant/docs/gate/index.php', 'public_html/docs-6c1f4e/index.php');
mk(path.join(R, 'docs-private', 'config.php'), `<?php return ['code_hash' => '${sha('docs|111111')}'];`);
mk(path.join(R, 'docs-private', 'index.json'), '{}');
cp('shared/site-analytics/stats.php', 'public_html/stats-54b859/index.php');
cp('shared/site-analytics/lib.php', 'site-analytics/lib.php');
mk(path.join(R, 'site-analytics', 'config.php'), `<?php return ['code_hash' => '${sha('sv|111111')}', 'key' => '${hex(16)}'];`);
cp('traverse/post-calendar/app/api/cal.php', 'public_html/posts-9f88b1/api/cal.php');
for (const f of fs.readdirSync(path.join(REPO, 'traverse/post-calendar/server'))) cp('traverse/post-calendar/server/' + f, 'post-calendar-tools/' + f);
const pcH = c => sha('postcal|' + c);
mk(path.join(R, 'post-calendar-peak-data', 'accounts.json'), JSON.stringify({ codes: { [pcH('11111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pcH('22222222')]: { name: 'Claude Check', role: 'admin' } } }));
mk(path.join(R, 'post-calendar-peak-data', 'state.json'), JSON.stringify({ clients: { peak: { id: 'peak', name: 'Peak Pickleball', slots: [] } }, posts: {} }));
cp('assistant/outbox/public/lib.php', 'public_html/outbox-092b0f/lib.php'); cp('assistant/outbox/public/api.php', 'public_html/outbox-092b0f/api.php'); cp('shared/jv-chat/jv-lib.php', 'public_html/outbox-092b0f/jv-lib.php');
mk(path.join(R, 'outbox-data', 'code.hash'), phpHash('MATTHEWCODE1') + '\n');
cp('traverse/prospect-desk/app/api', 'public_html/prospects-47bfe6/api');
const pdH = c => sha('prospectdesk|' + c);
mk(path.join(R, 'traverse-prospects-data', 'accounts.json'), JSON.stringify({ codes: { [pdH('111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pdH('222222')]: { name: 'Claire', role: 'outreach' } } }));
cp('matthew/hiring-system/app/api', 'public_html/hire-d219d7/api');
cp('shared/jv-chat/jv-lib.php', 'public_html/hire-d219d7/api/jv-lib.php');
fs.mkdirSync(path.join(R, 'hiring-data'), { recursive: true });
const hireCli = (args, input = '') => spawnSync('php', [path.join(PUB, 'hire-d219d7/api/hire.php'), ...args], { input, env: { ...process.env, HIRE_DATA: path.join(R, 'hiring-data') } });
ok(hireCli(['init']).status === 0 && hireCli(['owner', 'Matthew Sharpe', 'matthew@example.test', '--code-stdin'], '12345678\n').status === 0, 'hiring: set up');
cp('assistant/server/public/api.php', 'public_html/a-e018bb82/api.php');
fs.cpSync(path.join(REPO, 'assistant/server/private'), path.join(R, 'assistant-private'), { recursive: true, filter: s => !/\/data(\/|$)/.test(s.slice(path.join(REPO, 'assistant/server/private').length)) });
mk(path.join(R, 'assistant-private', 'data', 'config.json'), JSON.stringify({ passwordHash: phpHash('pk-test-password-1'), stub: true }));
cp('matthew/peak-pickleball-sponsorship/app/api', 'public_html/peak-desk-28d38d/api');
cp('shared/jv-chat/jv-lib.php', 'public_html/peak-desk-28d38d/api/jv-lib.php');
const pkCode = c => sha('peakdesk|' + c);
mk(path.join(R, 'peak-desk-data', 'accounts.json'), JSON.stringify({ codes: { [pkCode('111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pkCode('333333')]: { name: 'Cammie', role: 'apps', apps: ['posts:full'] } } }));
mk(path.join(R, 'peak-desk-data', 'sessions.json'), JSON.stringify({ [sha(CAMMIE)]: { name: 'Cammie', role: 'apps', at: now } }));
mk(path.join(R, 'peak-desk-data', 'home-apps.json'), JSON.stringify({ apps: { posts: { on: true }, emails: { on: true } } }));

/* ---- serve ---- */
const ORIGIN = 'http://localhost:' + PORT;
const env = { ...process.env, OWNER_SIGNIN: path.join(R, 'owner-signin', 'owner.php'), HOME_SITE: R, PC_SITE: R, HIRE_DATA: path.join(R, 'hiring-data'), TZ: 'America/Denver',
  PASSKEY_RP: 'localhost', PASSKEY_ORIGIN: ORIGIN, PASSKEY_JV_TOOL: path.join(R, 'jv-stand-in.php') };
for (const k of ['OWNER_PEAK_DESK_DATA', 'OWNER_JV_DATA', 'PC_PUBLIC', 'OUTBOX_INSTANCE', 'DESK_DATA', 'PASSKEY_DATA', 'OWNER_PASSKEY']) delete env[k];
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B = 'http://127.0.0.1:' + PORT;
async function req(p, cookies = {}, opt = {}) {
  const headers = { Cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(opt.headers || {}) };
  const r = await fetch(B + p, { method: opt.method || 'GET', headers, body: opt.body, redirect: 'manual' });
  const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch {}
  return { status: r.status, text, j, set, cookie: n => { const m = set.map(s => s.match(new RegExp('^' + n + '=([^;]*)'))).find(Boolean); return m ? m[1] : null; } };
}
const pkPost = (a, cookies, body = {}, extra = {}) => req('/home-bb5624/api/passkey.php?a=' + a, cookies, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PK': '1', ...extra }, body: JSON.stringify(body) });
for (let i = 0; i < 50; i++) { try { await fetch(B + '/'); break; } catch { await sleep(100); } }

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--host-resolver-rules=MAP localhost 127.0.0.1'] });
const page = await browser.newPage();
const cdp = await page.createCDPSession();
await cdp.send('WebAuthn.enable');
const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
page.on('dialog', d => d.accept());
const cookiesNow = async () => Object.fromEntries((await cdp.send('Network.getAllCookies')).cookies.map(c => [c.name, c]));
const setCk = (name, value) => cdp.send('Network.setCookie', { name, value, domain: 'localhost', path: '/', httpOnly: true });
const clearCk = () => cdp.send('Network.clearBrowserCookies');
const text = async id => (await page.$eval('#' + id, e => e.textContent)) || '';
const waitText = async (id, re) => { for (let i = 0; i < 60; i++) { const t = await text(id); if (re.test(t)) return t; await sleep(100); } return text(id); };
const SIGNIN = ORIGIN + '/home-bb5624/signin/';
let shotN = 0; const shots = process.env.PK_SHOTS; const shot = async n => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, (++shotN) + '-' + n + '.png'), fullPage: true }); } };

try {
  /* 1. nobody signed in, no passkey yet: the page says to sign in the usual way first; set-up is refused by the server */
  await page.goto(SIGNIN, { waitUntil: 'networkidle0' });
  ok(/Not signed in/.test(await text('st')) && await page.$eval('#first', e => !e.hidden) && await page.$eval('#setup', e => e.hidden), 'signed out, no passkey: "First time" shows, no set-up');
  await shot('first-time');
  ok((await pkPost('regopts', {})).status === 401, 'set-up challenge refused when not signed in');
  ok((await pkPost('authopts', {})).status === 404, 'sign-in challenge: no passkey yet');

  /* 2. signed in the usual way (his J.A.R.V.I.S. pass): set up this device */
  await setCk('jvown', JV);
  await page.goto(SIGNIN, { waitUntil: 'networkidle0' });
  ok(/Signed in \(the usual way\)/.test(await text('st')) && await page.$eval('#setup', e => !e.hidden), 'signed in with his code/password: set-up shows');
  await shot('set-up');
  await page.$eval('#dname', e => { e.value = 'Test laptop'; });
  await page.click('#add');
  const m2 = await waitText('m2', /set up|did not|not/i);
  ok(/is set up/.test(m2), 'set up on this device: ' + m2);
  const creds = rd('owner-signin/passkey-data/creds.json'); const cid = Object.keys(creds)[0];
  ok(Object.keys(creds).length === 1 && /BEGIN PUBLIC KEY/.test(creds[cid].key) && creds[cid].name === 'Test laptop' && !/PRIVATE/.test(JSON.stringify(creds)), 'only the public key is kept, with the name given');
  const al = fs.existsSync(path.join(R, 'alerts.txt')) ? fs.readFileSync(path.join(R, 'alerts.txt'), 'utf8') : '';
  ok(/h202611181123486ccb/.test(al) && /new passkey/.test(al) && /Test laptop/.test(al), 'J.A.R.V.I.S. told him about the new device');
  const st = fs.statSync(path.join(R, 'owner-signin/passkey-data')); ok((st.mode & 0o777) === 0o700, 'the passkey folder is 0700');
  ok(((fs.statSync(path.join(R, 'owner-signin/passkey-data/creds.json')).mode) & 0o777) === 0o600, 'creds.json is 0600');
  await page.waitForSelector('#klist li'); ok(/Test laptop/.test(await page.$eval('#klist', e => e.textContent)), 'the device list shows it');
  await shot('set-up-done');
  /* the same device again: refused (excludeCredentials) */
  await page.click('#add'); const again = await waitText('m2', /already|did not/i); ok(/already/.test(again), 'the same device twice is refused: ' + again);

  /* 3. sign in with the passkey, with no other sign-in in the browser */
  await clearCk();
  await page.goto(SIGNIN + '?back=/docs-6c1f4e/', { waitUntil: 'networkidle0' });
  ok(/Not signed in/.test(await text('st')) && await page.$eval('#inrow', e => !e.hidden), 'signed out with a passkey set up: the Face ID button shows');
  await shot('sign-in');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), page.click('#signin')]);
  ok(new URL(page.url()).pathname === '/docs-6c1f4e/', 'after signing in, back to the app that sent him (' + page.url() + ')');
  ok(!/name="code"/.test(await page.content()), 'Documents opened with no code');
  const C = await cookiesNow(); const tv = C.tvpk;
  ok(tv && tv.httpOnly && tv.sameSite === 'Lax' && tv.path === '/' && tv.expires > now + 29 * 86400, 'the cookie: HttpOnly, SameSite=Lax, path /, 30 days');
  ok(await page.evaluate(() => localStorage.getItem('tv.pk')) === '1', 'this browser is marked as his (the apps show the Face ID button)');
  const PK = { tvpk: tv.value };
  const sess = rd('owner-signin/passkey-data/sessions.json'); const sid = Object.keys(sess)[0];
  ok(Object.keys(sess).length === 1 && sess[sid].cred === cid, 'one passkey sign-in on the list');
  ok(rd('owner-signin/passkey-data/creds.json')[cid].count >= 1 && rd('owner-signin/passkey-data/creds.json')[cid].last >= now, 'the sign counter and last use are kept');
  const log = fs.readFileSync(path.join(R, 'owner-signin/passkey-data/passkey.log'), 'utf8'); ok(/"signed in"/.test(log) && /"passkey added"/.test(log) && !log.includes(tv.value), 'the log has the sign-in and the new passkey, never the cookie');

  /* 4. every app trusts it */
  const mine = {};
  ok(!/name="code"/.test((await req('/docs-6c1f4e/', PK)).text), 'Documents: open');
  ok(!/name="code"/.test((await req('/stats-54b859/', PK)).text), 'Site stats: open');
  ok((await req('/home-bb5624/api/todo.php', PK)).status === 200, 'Home to-do: open');
  let r = await req('/posts-9f88b1/api/cal.php?action=me', PK); ok(r.status === 200 && r.j && r.j.name === 'Matthew Sharpe' && r.j.role === 'admin', 'Posts: his admin account (' + r.status + ')'); mine.postcal = r.cookie('postcal');
  ok(Object.values(rd('post-calendar-peak-data/sessions.json')).some(s => s.pk === sid), 'Posts: its session is tied to the passkey sign-in');
  r = await req('/outbox-092b0f/api.php?action=nosuch', PK); ok(r.status === 404 && /Unknown action/.test(r.text), 'Emails: open (' + r.status + ')'); mine.outbox = r.cookie('outbox');
  r = await req('/prospects-47bfe6/api/desk.php?action=me', PK); ok(r.status === 200 && r.j && r.j.name === 'Matthew Sharpe' && r.j.role === 'admin', 'Prospects: his admin account (' + r.status + ')'); mine.prospectdesk = r.cookie('prospectdesk');
  r = await req('/hire-d219d7/api/hire.php?action=me', PK); ok(r.status === 200 && r.j && r.j.name === 'Matthew Sharpe' && r.j.owner === true, 'Hiring: the owner (' + r.status + ' ' + r.text.slice(0, 80) + ')'); mine.hiredesk = r.cookie('hiredesk');
  r = await req('/a-e018bb82/api.php?action=state', PK); ok(r.j && r.j.signedIn === true && !r.cookie('jvown'), 'J.A.R.V.I.S.: signed in, and no J.A.R.V.I.S. pass made from it'); mine.asst = r.cookie('asst');
  r = await req('/peak-desk-28d38d/api/desk.php?action=me', PK); ok(r.status === 200 && r.j && r.j.name === 'Matthew Sharpe' && r.j.role === 'admin', 'Peak app: his own account (' + r.status + ' ' + r.text.slice(0, 80) + ')'); mine.peakdesk = r.cookie('peakdesk');
  ok(Object.values(rd('peak-desk-data/sessions.json')).some(s => s.name === 'Matthew Sharpe' && s.pk === sid), 'Peak app: its session is tied to the passkey sign-in');
  for (const [k, v] of Object.entries(mine)) ok(/^[0-9a-zA-Z,-]{20,}$/.test(v || ''), `${k}: a session of its own was made`);
  /* each app's own session works by itself (no passkey cookie sent) */
  ok((await req('/posts-9f88b1/api/cal.php?action=me', { postcal: mine.postcal })).status === 200, 'Posts: its session alone works');
  ok((await req('/prospects-47bfe6/api/desk.php?action=me', { prospectdesk: mine.prospectdesk })).status === 200, 'Prospects: its session alone works');
  ok((await req('/hire-d219d7/api/hire.php?action=me', { hiredesk: mine.hiredesk })).status === 200, 'Hiring: its session alone works');
  ok((await req('/peak-desk-28d38d/api/desk.php?action=me', { peakdesk: mine.peakdesk })).status === 200, 'Peak app: its session alone works');
  ok((await req('/a-e018bb82/api.php?action=state', { asst: mine.asst })).j?.signedIn === true, 'J.A.R.V.I.S.: its session alone works');
  /* the Peak session made from the passkey is not an anchor of its own: alone it opens no other app */
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { peakdesk: mine.peakdesk })).text), 'the Peak session made from the passkey does not open Documents by itself');
  /* signed out of one app: not straight back in there */
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { ...PK, 'own_out_docs-6c1f4e': '1' })).text), 'Documents: with the "signed out here" mark, the passkey does not sign him straight back in');
  r = await req('/peak-desk-28d38d/api/desk.php?action=signout', { peakdesk: mine.peakdesk, ...PK }, { method: 'POST', headers: { 'X-Desk': '1', 'Content-Type': 'application/json' }, body: '{}' });
  ok(r.status === 200 && r.cookie('own_out_peak-desk') === '1', 'Peak app: signing out leaves the mark');
  ok((await req('/peak-desk-28d38d/api/desk.php?action=me', { ...PK, 'own_out_peak-desk': '1' })).status === 401, 'Peak app: with the mark, not straight back in');
  r = await req('/peak-desk-28d38d/api/desk.php?action=me', PK); mine.peakdesk = r.cookie('peakdesk'); ok(r.status === 200, 'Peak app: in again without the mark');

  /* 5. other people unaffected */
  r = await req('/prospects-47bfe6/api/desk.php?action=signin', PK, { method: 'POST', headers: { 'X-Desk': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '222222' }) });
  ok(r.status === 200 && r.j.role === 'outreach' && r.j.name === 'Claire', 'Prospects: Claire\'s code still signs in as Claire, even with his passkey cookie in the browser');
  r = await req('/prospects-47bfe6/api/desk.php?action=me', { prospectdesk: r.cookie('prospectdesk') }); ok(r.j && r.j.name === 'Claire' && r.j.role === 'outreach', 'Prospects: Claire stays Claire');
  r = await req('/posts-9f88b1/api/cal.php?action=signin', {}, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '22222222' }) });
  ok(r.status === 200 && r.j.name === 'Claude Check', 'Posts: Claude Check\'s code as before');
  r = await req('/peak-desk-28d38d/api/desk.php?action=me', { peakdesk: CAMMIE }); ok(r.status === 200 && r.j && r.j.name === 'Cammie' && r.j.role === 'apps', 'Peak app: Cammie\'s sign-in as before');
  ok((await req('/home-bb5624/api/todo.php', { peakdesk: CAMMIE })).status === 401 && /name="code"/.test((await req('/docs-6c1f4e/', { peakdesk: CAMMIE })).text), 'a staff sign-in opens none of his apps');
  ok((await req('/peak-desk-28d38d/api/desk.php?action=signin', {}, { method: 'POST', headers: { 'X-Desk': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '333333' }) })).j?.name === 'Cammie', 'Peak app: Cammie\'s code as before');

  /* 6. tampered, forged, expired, slid */
  const [body, mac] = tv.value.split('.');
  const flip = s => s.slice(0, -2) + (s.at(-2) === 'A' ? 'B' : 'A') + s.at(-1);
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { tvpk: body + '.' + flip(mac) })).text), 'a tampered signature is refused');
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  const forged = Buffer.from(JSON.stringify({ ...payload, e: payload.e + 999999 })).toString('base64url');
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { tvpk: forged + '.' + mac })).text), 'a changed body with the old signature is refused');
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { tvpk: 'x.' + mac })).text) && /name="code"/.test((await req('/docs-6c1f4e/', { tvpk: hex(40) })).text), 'junk cookies are refused');
  const SEC = fs.readFileSync(path.join(R, 'owner-signin/passkey-data/secret.key'), 'utf8').trim();
  const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString('base64url'); return b + '.' + crypto.createHmac('sha256', SEC).update('tvpk|' + b).digest('base64url'); };
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { tvpk: sign({ s: sid, i: now - 40 * 86400, e: now - 10 }) })).text), 'an expired cookie is refused');
  ok(/name="code"/.test((await req('/docs-6c1f4e/', { tvpk: sign({ s: hex(16), i: now, e: now + 86400 }) })).text), 'a well-signed cookie for a sign-in not on the list is refused');
  r = await req('/docs-6c1f4e/', { tvpk: sign({ s: sid, i: now - 2 * 86400, e: now + 28 * 86400 }) });
  const slid = r.cookie('tvpk'); ok(!/name="code"/.test(r.text) && slid && slid !== tv.value && /expires=/i.test(r.set.find(s => s.startsWith('tvpk=')) || ''), 'a two-day-old cookie works and is renewed (30 days from last use)');
  /* the line's own last-seen: 31 days unused ends it even with a good cookie */
  { const S = rd('owner-signin/passkey-data/sessions.json'); const keep = S[sid].seen; S[sid].seen = now - 31 * 86400; mk(path.join(R, 'owner-signin/passkey-data/sessions.json'), JSON.stringify(S));
    ok(/name="code"/.test((await req('/docs-6c1f4e/', PK)).text), '31 days unused: refused'); S[sid].seen = keep; mk(path.join(R, 'owner-signin/passkey-data/sessions.json'), JSON.stringify(S)); }
  ok(!/name="code"/.test((await req('/docs-6c1f4e/', PK)).text), 'used again: open');

  /* 7. the ceremony's own checks: a bad signature, a replayed challenge, a counter gone back, another site's POST, the rate limit */
  await page.goto(SIGNIN, { waitUntil: 'networkidle0' });
  const raw = await page.evaluate(async () => {
    const u2b = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer; };
    const b2u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const o = (await (await fetch('/home-bb5624/api/passkey.php?a=authopts', { method: 'POST', headers: { 'X-PK': '1', 'Content-Type': 'application/json' }, body: '{}' })).json()).options;
    o.challenge = u2b(o.challenge); o.allowCredentials = o.allowCredentials.map(c => ({ type: c.type, id: u2b(c.id) }));
    const c = await navigator.credentials.get({ publicKey: o });
    return { id: c.id, clientDataJSON: b2u(c.response.clientDataJSON), authenticatorData: b2u(c.response.authenticatorData), signature: b2u(c.response.signature) };
  });
  const sig = Buffer.from(raw.signature, 'base64url'); sig[sig.length - 3] ^= 0x55;
  r = await pkPost('authdone', {}, { ...raw, signature: sig.toString('base64url') }); ok(r.status === 401 && /signature|did not/.test(r.j?.error || ''), 'a bad signature is refused (' + (r.j?.error || r.status) + ')');
  r = await pkPost('authdone', {}, raw); ok(r.status === 401 && /challenge/.test(r.j?.error || ''), 'a used challenge cannot be used again (' + (r.j?.error || r.status) + ')');
  { const Cr = rd('owner-signin/passkey-data/creds.json'); Cr[cid].count = 999999; mk(path.join(R, 'owner-signin/passkey-data/creds.json'), JSON.stringify(Cr)); }
  await clearCk(); await page.goto(SIGNIN, { waitUntil: 'networkidle0' }); await page.click('#signin');
  ok(/counter/.test(await waitText('m1', /counter|Signed in|did not/)), 'a counter that went backwards (a copied key) is refused');
  { const Cr = rd('owner-signin/passkey-data/creds.json'); Cr[cid].count = 0; mk(path.join(R, 'owner-signin/passkey-data/creds.json'), JSON.stringify(Cr)); }
  ok((await pkPost('authopts', {}, {}, { Origin: 'https://evil.example' })).status === 403, 'a POST from another site is refused');
  ok((await req('/home-bb5624/api/passkey.php?a=authopts', {}, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status === 400, 'a POST without the header is refused');
  ok((await req('/home-bb5624/api/passkey.php?a=remove', {}, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PK': '1' }, body: JSON.stringify({ id: cid }) })).status === 401, 'removing a passkey needs a sign-in');
  ok((await pkPost('signoutall', {})).status === 401, 'sign out everywhere needs a sign-in');
  ok((await req('/home-bb5624/api/passkey.php?a=state')).j?.list === undefined, 'signed out, the list of devices is not shown');

  /* 8. sign out everywhere: every passkey sign-in and every session made from one ends */
  await page.click('#signin'); await waitText('m1', /Signed in/);
  const PK2 = { tvpk: (await cookiesNow()).tvpk.value };
  ok(Object.keys(rd('owner-signin/passkey-data/sessions.json')).length === 2, 'two passkey sign-ins on the list (two browsers)');
  r = await pkPost('signoutall', PK2); ok(r.status === 200 && r.j.ended === 2, 'sign out everywhere ended both');
  ok(/name="code"/.test((await req('/docs-6c1f4e/', PK)).text) && /name="code"/.test((await req('/docs-6c1f4e/', PK2)).text), 'after it, neither cookie opens Documents');
  ok((await req('/posts-9f88b1/api/cal.php?action=me', { postcal: mine.postcal })).status === 401, 'Posts: the session made from it ended');
  ok((await req('/outbox-092b0f/api.php?action=nosuch', { outbox: mine.outbox })).status === 401, 'Emails: the session made from it ended');
  ok((await req('/prospects-47bfe6/api/desk.php?action=me', { prospectdesk: mine.prospectdesk })).status === 401, 'Prospects: the session made from it ended');
  ok((await req('/hire-d219d7/api/hire.php?action=me', { hiredesk: mine.hiredesk })).status === 401, 'Hiring: the session made from it ended');
  ok((await req('/peak-desk-28d38d/api/desk.php?action=me', { peakdesk: mine.peakdesk })).status === 401, 'Peak app: the session made from it ended');
  ok((await req('/a-e018bb82/api.php?action=state', { asst: mine.asst })).j?.signedIn === false, 'J.A.R.V.I.S.: the session made from it ended');
  ok((await req('/peak-desk-28d38d/api/desk.php?action=me', { peakdesk: CAMMIE })).j?.name === 'Cammie', 'Cammie still signed in');
  ok(!/name="code"/.test((await req('/docs-6c1f4e/', { jvown: JV })).text), 'his usual sign-in (J.A.R.V.I.S. password) is separate and still works');

  /* 9. remove a passkey: its sign-ins end, and it no longer signs in */
  await page.goto(SIGNIN, { waitUntil: 'networkidle0' }); await page.click('#signin'); await waitText('m1', /Signed in/);
  const PK3 = { tvpk: (await cookiesNow()).tvpk.value };
  ok(!/name="code"/.test((await req('/docs-6c1f4e/', PK3)).text), 'signed in again after sign out everywhere');
  r = await pkPost('remove', PK3, { id: cid }); ok(r.status === 200, 'passkey removed');
  ok(/name="code"/.test((await req('/docs-6c1f4e/', PK3)).text), 'its sign-in ended with it');
  ok(Object.keys(rd('owner-signin/passkey-data/creds.json')).length === 0, 'no passkeys left');
  await page.goto(SIGNIN, { waitUntil: 'networkidle0' }); ok(await page.$eval('#inrow', e => e.hidden), 'no passkey: no Face ID button');

  /* 10. sign out on this device only */
  await setCk('jvown', JV); await page.goto(SIGNIN, { waitUntil: 'networkidle0' }); await page.$eval('#dname', e => { e.value = 'Second'; });
  await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
  await page.click('#add'); ok(/is set up/.test(await waitText('m2', /set up|did not|not/i)), 'set up again');
  await page.waitForSelector('#inrow:not([hidden])'); await page.click('#signin'); await waitText('m1', /Signed in/); const PK4 = { tvpk: (await cookiesNow()).tvpk.value };
  r = await pkPost('signout', PK4); ok(r.status === 200 && /tvpk=;|tvpk=deleted/.test(r.set.join('\n')), 'sign out here drops the cookie');
  ok(/name="code"/.test((await req('/docs-6c1f4e/', PK4)).text), 'and ends that sign-in on the server');

  /* 11. the app buttons: shown on his browser only */
  await clearCk(); await page.goto(ORIGIN + '/stats-54b859/', { waitUntil: 'networkidle0' });
  ok(/Face ID/.test(await page.content()), 'Site stats sign-in shows the Face ID link');
  await page.goto(ORIGIN + '/home-bb5624/signin/', { waitUntil: 'networkidle0' });
  const mount = async mark => page.evaluate(async m => { if (m) localStorage.setItem('tv.pk', '1'); else localStorage.removeItem('tv.pk'); delete window.TVPasskey; const d = document.createElement('div'); d.id = 'x' + Math.random(); document.body.appendChild(d);
    await new Promise(r => { const s = document.createElement('script'); s.src = '/home-bb5624/pk.js'; s.onload = r; document.head.appendChild(s); }); window.TVPasskey.mount(d); await new Promise(r => setTimeout(r, 600)); return !!d.querySelector('button'); }, mark);
  ok(await mount(true) === true, 'pk.js: the button shows on a browser that used his passkey');
  ok(await mount(false) === false, 'pk.js: never on another browser (the staff share these sign-in screens)');

  /* 12. the rate limit */
  let last = 0; for (let i = 0; i < 25; i++) last = (await pkPost('authopts', {})).status;
  ok(last === 429, 'sign-in tries are rate limited (' + last + ')');
  ok(/"why":"rate"/.test(fs.readFileSync(path.join(R, 'owner-signin/passkey-data/passkey.log'), 'utf8')), 'and the refusals are logged');
} catch (e) { failN++; console.log('FAIL: threw', e && e.stack || e); }

await browser.close();
php.kill();
fs.rmSync(R, { recursive: true, force: true });
console.log(`passkey sign-in: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
