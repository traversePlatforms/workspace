// One sign-in for the staff (11 Dec 2026, Matthew: "Make sure the one sign in applies across the board for everyone"): owner.php ownStaff
// and the apps that take it (Peak's Posts and Member emails & texts, Sixfold's Posts), on a throwaway copy of the site's layout served by
// php -S. Stand-in Peak desk sessions and accounts, a stand-in Sixfold codes file, key and signed-in list; no real code, cookie or data.
//   node shared/owner-signin/tests/staff-test.mjs        (ST_PORT= to move the port)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const PORT = +process.env.ST_PORT || 8873;
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'staff-'));
const PUB = path.join(R, 'public_html');
let pass = 0, failN = 0;
const ok = (c, what) => { if (c) pass++; else { failN++; console.log('FAIL:', what); } };
const mk = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(R, to)), { recursive: true }); fs.cpSync(path.join(REPO, from), path.join(R, to), { recursive: true }); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hex = n => crypto.randomBytes(n).toString('hex');
const now = Math.floor(Date.now() / 1000);
const phpHash = s => spawnSync('php', ['-r', 'echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'], { input: s }).stdout.toString();
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/* ---- the shared check ---- */
cp('shared/owner-signin/owner.php', 'owner-signin/owner.php');

/* ---- the Peak desk: sessions and accounts as on the server (names, roles and apps lists; the codes are made up) ---- */
const P = {}; const ses = {}; const acc = {};
const person = (k, name, role, apps, at = now - 60) => { P[k] = hex(24); ses[sha(P[k])] = { name, role, at }; if (apps !== undefined) acc[sha('c' + k)] = { name, role, ...(apps ? { apps } : {}) }; };
person('matthew', 'Matthew Sharpe', 'admin', null);
person('claude', 'Claude Check', 'admin', ['qr', 'numbers', 'emails:full', 'posts:full']);
person('tyler', 'Tyler', 'apps', ['qr', 'numbers', 'emails:view', 'posts:view']);
person('cammie', 'Cammie', 'apps', ['qr', 'numbers', 'emails:full', 'posts:full']);
person('bria', 'Bria', 'seller', ['qr', 'numbers', 'posts:draft']);
person('nneka', 'Nneka', 'expo', ['qr', 'numbers', 'emails:full']);
person('lance', 'Lance', 'seller', ['qr', 'numbers']);
person('cai', 'Cai Silva', 'seller', null);
person('brandon', 'Brandon Long', 'seller', ['emails:view', 'posts:view'], now - 61 * 86400);   /* past the desk's 60 days */
person('ghost', 'Ghost', 'seller');                                                              /* a session whose account is gone */
P.scott = hex(24); ses[sha(P.scott)] = { name: 'Scott Wilson', role: 'admin', at: now };         /* a session whose role is not the account's */
acc[sha('cscott')] = { name: 'Scott Wilson', role: 'seller', apps: ['emails:view', 'posts:view'] };
const DESK = path.join(R, 'peak-desk-data');
mk(path.join(DESK, 'sessions.json'), JSON.stringify(ses));
mk(path.join(DESK, 'accounts.json'), JSON.stringify({ codes: acc }));
const homeApps = (e, p) => mk(path.join(DESK, 'home-apps.json'), JSON.stringify({ apps: { emails: { on: e }, posts: { on: p } } }));
homeApps(true, true);

/* ---- the Sixfold 365 app: codes file, key, the app's own accounts, the signed-in list ---- */
const KEY = hex(32), SFP = path.join(R, 'sixfold-private');
const codeId = c => crypto.createHmac('sha256', KEY).update('code|' + c).digest('hex').slice(0, 20);
mk(path.join(SFP, 'rounds-codes.php'), `<?php return ['session_key' => '${KEY}', 'session_days' => 45, 'people' => ['100001' => ['Matthew Sharpe', 'super'], '100002' => ['Brandon Long', 'admin'], '100003' => ['Old Name', 'crew']]];`);
const sfAcct = { people: { '200001': ['Jen McPherson', 'admin', 'Matthew', now], '200002': ['Brad McPherson', 'crew', 'Matthew', now], '200003': ['Cai Silva', 'office', 'Matthew', now], '200004': ['Claude Check', 'admin', 'Matthew', now] }, off: {}, over: { [codeId('100003')]: ['Renamed Person', 'office'] }, kick: {} };
const sfSes = { s: {}, o: {}, since: now - 86400 };
const sfr = (code, opt = {}) => {
  const p = { n: opt.n || 'x', r: opt.r || 'crew', c: codeId(code), exp: opt.exp || now + 45 * 86400, j: hex(4) };
  const body = b64u(JSON.stringify(p)); const tok = body + '.' + b64u(crypto.createHmac('sha256', opt.key || KEY).update(body).digest());
  if (opt.listed !== false) sfSes.s[sha('sid|' + tok).slice(0, 20)] = [p.c, p.exp, now, 'iPhone', 'm'];
  return tok;
};
const S = { jen: sfr('200001'), brad: sfr('200002'), cai: sfr('200003'), claude: sfr('200004'), matthew: sfr('100001'), brandon: sfr('100002'),
  jenForged: sfr('200001', { key: hex(32) }), jenUnlisted: sfr('200001', { listed: false }), jenOld: sfr('200001', { exp: now - 10 }), jenKicked: sfr('200001'), oldName: sfr('100003') };
const saveSf = () => { mk(path.join(SFP, 'rounds-accounts.json'), JSON.stringify(sfAcct)); mk(path.join(SFP, 'rounds-sessions.json'), JSON.stringify(sfSes)); };
saveSf();

/* ---- Posts: Peak's and Sixfold's calendars ---- */
for (const k of ['posts-9f88b1', 'posts-ab8c57']) cp('traverse/post-calendar/app/api/cal.php', `public_html/${k}/api/cal.php`);
for (const f of fs.readdirSync(path.join(REPO, 'traverse/post-calendar/server'))) cp('traverse/post-calendar/server/' + f, 'post-calendar-tools/' + f);
const pcH = c => sha('postcal|' + c);
mk(path.join(R, 'post-calendar-peak-data', 'accounts.json'), JSON.stringify({ codes: { [pcH('11111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pcH('22222222')]: { name: 'Claude Check', role: 'admin' } } }));
mk(path.join(R, 'post-calendar-peak-data', 'state.json'), JSON.stringify({ clients: { peak: { id: 'peak', name: 'Peak Pickleball', slots: [] } }, posts: {} }));
mk(path.join(R, 'post-calendar-data', 'accounts.json'), JSON.stringify({ codes: { [pcH('11111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pcH('44444444')]: { name: 'Jen McPherson', role: 'client', clients: ['sixfold'] }, [pcH('55555555')]: { name: 'Claude drafts', role: 'editor' } } }));
mk(path.join(R, 'post-calendar-data', 'state.json'), JSON.stringify({ clients: { sixfold: { id: 'sixfold', name: 'Sixfold 365', slots: [] } }, posts: {} }));

/* ---- Emails: the whole Outbox build (Peak's, Sixfold's and Traverse's folders), as it goes up ---- */
ok(spawnSync('node', [path.join(REPO, 'assistant/outbox/tools/assemble.mjs'), PUB]).status === 0, 'Emails: assembled');
for (const d of ['outbox-data', 'outbox-sixfold-data', 'outbox-traverse-data']) mk(path.join(R, d, 'code.hash'), phpHash('MATTHEWCODE1') + '\n');
const init = spawnSync('php', [path.join(PUB, 'outbox-092b0f/auto/cli.php'), 'init'], { env: { ...process.env, OUTBOX_INSTANCE: 'all' } });
ok(init.status === 0 && fs.existsSync(path.join(R, 'outbox-auto-data/ws/peak/workspace.json')), 'Emails: Peak workspace set up ' + init.stderr);
fs.cpSync(path.join(R, 'outbox-auto-data'), path.join(R, 'outbox-auto-sixfold-data'), { recursive: true });   /* a Sixfold app with data in it */
fs.cpSync(path.join(R, 'outbox-auto-data'), path.join(R, 'outbox-auto-traverse-data'), { recursive: true });

/* ---- Surge's Hiring desk: Matthew (owner), Cai (her own account), and Tyler (an account that no link points at) ---- */
cp('matthew/hiring-system/app/api', 'public_html/hire-d219d7/api');
cp('shared/jv-chat/jv-lib.php', 'public_html/hire-d219d7/api/jv-lib.php');
fs.mkdirSync(path.join(R, 'hiring-data'), { recursive: true });
const hireEnv = { ...process.env, HIRE_DATA: path.join(R, 'hiring-data') };
const hireCli = (args, input = '') => spawnSync('php', [path.join(PUB, 'hire-d219d7/api/hire.php'), ...args], { input, env: hireEnv });
ok(hireCli(['init']).status === 0, 'Hiring: init');
ok(hireCli(['owner', 'Matthew Sharpe', 'matthew@example.test', '--code-stdin'], '12345678\n').status === 0, 'Hiring: owner made');
const hireSql = sql => spawnSync('php', ['-r', '$d = new PDO("sqlite:" . getenv("HIRE_DATA") . "/hire.sqlite"); $d->exec(stream_get_contents(STDIN));'], { input: sql, env: hireEnv }).status === 0;
ok(hireSql(`INSERT INTO people (name, email, code_hash, owner, active, at) VALUES ('Cai Silva', 'cai@example.test', '', 0, 1, ${now}), ('Tyler', 'tyler@example.test', '', 0, 1, ${now});`), 'Hiring: Cai and Tyler added');

/* ---- serve ---- */
const env = { ...process.env, HIRE_DATA: path.join(R, 'hiring-data'), OWNER_SIGNIN: path.join(R, 'owner-signin', 'owner.php'), OWNER_PEAK_DESK_DATA: DESK, OWNER_SIXFOLD_PRIVATE: SFP, PC_SITE: R, TZ: 'America/Denver' };
delete env.OWNER_JV_DATA; delete env.PC_PUBLIC; delete env.OUTBOX_INSTANCE; delete env.OA_DATA;
const php = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env, stdio: 'ignore' });
process.on('exit', () => { try { php.kill(); } catch {} });   /* a crashed run leaves no server behind */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B = 'http://127.0.0.1:' + PORT;
async function req(p, cookies = {}, opt = {}) {
  const headers = { Cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(opt.headers || {}) };
  const r = await fetch(B + p, { method: opt.method || 'GET', headers, body: opt.body, redirect: 'manual' });
  const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {}
  return { status: r.status, text, j, set, cookie: n => { const m = set.map(s => s.match(new RegExp('^' + n + '=([^;]*)'))).find(Boolean); return m ? m[1] : null; } };
}
for (let i = 0; i < 50; i++) { try { await fetch(B + '/'); break; } catch { await sleep(100); } }

const D = k => ({ peakdesk: P[k] });
const posts = (app, c) => req(`/${app}/api/cal.php?action=me`, c);
const emails = (app, c) => req(`/${app}/auto/api.php?action=me`, c);
const peakRole = r => (r.j.workspaces || []).find(w => w.id === 'peak')?.role;

/* Peak's Posts: each Peak person at exactly their home tile's level, Peak only */
const wantPosts = { tyler: 'viewer', cammie: 'client', bria: 'drafter', nneka: null, lance: null, cai: null, claude: null, brandon: null, ghost: null, scott: null };
for (const [k, want] of Object.entries(wantPosts)) {
  const r = await posts('posts-9f88b1', D(k));
  if (want) ok(r.status === 200 && r.j.name === ses[sha(P[k])].name && r.j.role === want && JSON.stringify(r.j.clients) === '["peak"]' && r.j.handoff === true && /^[0-9a-f]{48}$/.test(r.cookie('postcal') || ''),
    `Peak Posts: ${k} gets in as ${want} on Peak only (${r.status} ${r.text.slice(0, 120)})`);
  else ok(r.status === 401, `Peak Posts: ${k} is refused (${r.status} ${r.text.slice(0, 80)})`);
}
/* Peak's Member emails & texts */
const wantEmails = { tyler: 'viewer', cammie: 'editor', nneka: 'editor', bria: null, lance: null, cai: null, claude: null, brandon: null, ghost: null, scott: null };
for (const [k, want] of Object.entries(wantEmails)) {
  const r = await emails('outbox-092b0f', D(k));
  if (want) ok(r.status === 200 && r.j.me?.name === ses[sha(P[k])].name && r.j.me?.super === false && peakRole(r) === want && r.j.workspaces.length === 1 && /^[0-9a-f]{48}$/.test(r.cookie('oauto') || ''),
    `Peak Emails: ${k} gets in as ${want} on Peak only (${r.status} ${r.text.slice(0, 120)})`);
  else ok(r.status === 401, `Peak Emails: ${k} is refused (${r.status} ${r.text.slice(0, 80)})`);
}
{ const s = JSON.parse(fs.readFileSync(path.join(R, 'outbox-auto-data', 'sessions.json'), 'utf8'));
  ok(Object.values(s).every(e => e.handoff && ['viewer', 'editor'].includes(e.handoff.role) && e.handoff.from === 'staff-signin'), 'Peak Emails: every session made is a Peak-only viewer or editor, like the tile\'s'); }
/* a session made this way works by itself, like a tile's */
{ const r = await posts('posts-9f88b1', D('cammie')); const again = await posts('posts-9f88b1', { postcal: r.cookie('postcal') }); ok(again.status === 200 && again.j.role === 'client', 'Peak Posts: the session works by itself'); }

/* company A never reaches company B: Peak people get nothing in Sixfold's or Traverse's apps */
for (const k of ['tyler', 'cammie', 'nneka', 'bria', 'cai']) {
  ok((await posts('posts-ab8c57', D(k))).status === 401, `Sixfold Posts: Peak's ${k} is refused`);
  ok((await emails('emails-946ea2', D(k))).status === 401, `Sixfold Emails: Peak's ${k} is refused`);
  ok((await emails('emails-e0c051', D(k))).status === 401, `Traverse Emails: Peak's ${k} is refused`);
}

/* Sixfold's Posts: Jen, from her Sixfold 365 sign-in, on her own approver account; nobody else */
{
  const r = await posts('posts-ab8c57', { sfr: S.jen });
  ok(r.status === 200 && r.j.name === 'Jen McPherson' && r.j.role === 'client' && JSON.stringify(r.j.clients) === '["sixfold"]' && !r.j.handoff, `Sixfold Posts: Jen gets in on her own client account (${r.status} ${r.text.slice(0, 120)})`);
  const tok = r.cookie('postcal'); ok(/^[0-9a-f]{48}$/.test(tok || ''), 'Sixfold Posts: Jen: a session of her own here');
  const s = JSON.parse(fs.readFileSync(path.join(R, 'post-calendar-data', 'sessions.json'), 'utf8'))[sha(tok)];
  ok(s && s.acct === pcH('44444444') && s.via === 'staff', 'Sixfold Posts: the session points at her own account');
  ok((await posts('posts-ab8c57', { postcal: tok })).status === 200, 'Sixfold Posts: that session works by itself');
  for (const k of ['brad', 'cai', 'claude', 'brandon', 'matthew', 'jenForged', 'jenUnlisted', 'jenOld', 'oldName']) ok((await posts('posts-ab8c57', { sfr: S[k] })).status === 401, `Sixfold Posts: ${k} is refused`);
  ok((await posts('posts-ab8c57', { sfr: S.jen.slice(0, -2) + 'xx' })).status === 401, 'Sixfold Posts: a cookie with a broken signature is refused');
  sfAcct.kick[codeId('200001')] = now + 5; saveSf();   /* an admin signed Jen out of the Sixfold app */
  ok((await posts('posts-ab8c57', { sfr: S.jenKicked })).status === 401, 'Sixfold Posts: Jen signed out by an Sixfold admin is refused');
  delete sfAcct.kick[codeId('200001')]; sfAcct.off = {}; saveSf();
  /* Sixfold people get nothing in Peak's apps */
  for (const k of ['jen', 'brad', 'cai', 'brandon']) {
    ok((await posts('posts-9f88b1', { sfr: S[k] })).status === 401, `Peak Posts: Sixfold's ${k} is refused`);
    ok((await emails('outbox-092b0f', { sfr: S[k] })).status === 401, `Peak Emails: Sixfold's ${k} is refused`);
    ok((await emails('emails-946ea2', { sfr: S[k] })).status === 401, `Sixfold Emails: ${k} has no account there, refused`);
  }
  /* her account gone, or made an admin, or a second of the same name: nothing */
  const pa = path.join(R, 'post-calendar-data', 'accounts.json'), orig = fs.readFileSync(pa, 'utf8'), A = JSON.parse(orig);
  A.codes[pcH('44444444')].role = 'admin'; fs.writeFileSync(pa, JSON.stringify(A));
  ok((await posts('posts-ab8c57', { sfr: S.jen })).status === 401, 'Sixfold Posts: an admin account is never signed in this way');
  A.codes[pcH('44444444')].role = 'client'; A.codes[pcH('66666666')] = { name: 'Jen McPherson', role: 'viewer' }; fs.writeFileSync(pa, JSON.stringify(A));
  ok((await posts('posts-ab8c57', { sfr: S.jen })).status === 401, 'Sixfold Posts: two accounts by her name: never guess');
  delete A.codes[pcH('44444444')]; delete A.codes[pcH('66666666')]; fs.writeFileSync(pa, JSON.stringify(A));
  ok((await posts('posts-ab8c57', { sfr: S.jen })).status === 401, 'Sixfold Posts: no account of hers: refused');
  fs.writeFileSync(pa, orig);
  /* her Sixfold 365 line renamed away from her: refused */
  sfAcct.people['200001'][0] = 'Jen M'; saveSf(); ok((await posts('posts-ab8c57', { sfr: S.jen })).status === 401, 'Sixfold Posts: her Sixfold line renamed: refused (the current name counts)');
  sfAcct.people['200001'][0] = 'Jen McPherson'; saveSf();
}

/* the switches stay where they are: Posts switched off on the Peak home screen = no Posts for anyone through this */
homeApps(true, false);
ok((await posts('posts-9f88b1', D('tyler'))).status === 401, 'Peak Posts: switched off on the Peak home screen, nobody gets in this way');
ok((await emails('outbox-092b0f', D('tyler'))).status === 200, 'Peak Emails: still on, still in');
homeApps(true, true);

/* signing out: each person's own mark */
{
  const r = await posts('posts-9f88b1', D('tyler')); const tok = r.cookie('postcal');
  const o = await req('/posts-9f88b1/api/cal.php?action=signout', { postcal: tok, ...D('tyler') }, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: '{}' });
  const mark = o.cookie('own_out_posts-9f88b1');
  ok(o.status === 200 && /^[0-9a-f]{12}$/.test(mark || ''), `Posts: Tyler's sign-out leaves his own mark (${o.status} ${mark})`);
  ok((await posts('posts-9f88b1', { ...D('tyler'), 'own_out_posts-9f88b1': mark })).status === 401, 'Posts: with his mark, Tyler is not signed straight back in');
  ok((await posts('posts-9f88b1', { postcal: tok })).status === 401, 'Posts: his signed-out session is gone');
  ok((await posts('posts-9f88b1', { ...D('cammie'), 'own_out_posts-9f88b1': mark })).status === 200, 'Posts: Tyler\'s mark does not stop Cammie on the same browser');
  ok((await posts('posts-9f88b1', { ...D('matthew'), 'own_out_posts-9f88b1': mark })).status === 401, 'Posts: any mark still stops Matthew\'s one sign-in, as before');
  ok((await posts('posts-9f88b1', { ...D('cammie'), 'own_out_posts-9f88b1': '1' })).status === 401, 'Posts: Matthew\'s mark (1) stops everyone');
  ok((await posts('posts-9f88b1', { ...D('cammie'), 'own_out_posts-9f88b1': 'junk' })).status === 401, 'Posts: a mark that can\'t be read stops everyone');
  const o2 = await req('/posts-9f88b1/api/cal.php?action=signout', { postcal: (await posts('posts-9f88b1', D('cammie'))).cookie('postcal'), ...D('cammie'), 'own_out_posts-9f88b1': mark }, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: '{}' });
  const both = o2.cookie('own_out_posts-9f88b1'); ok(/^[0-9a-f]{12}\.[0-9a-f]{12}$/.test(both || '') && both.startsWith(mark), 'Posts: a second person\'s sign-out adds their mark beside the first');
  /* Jen in Sixfold's Posts */
  const j = await posts('posts-ab8c57', { sfr: S.jen });
  const jo = await req('/posts-ab8c57/api/cal.php?action=signout', { postcal: j.cookie('postcal'), sfr: S.jen }, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: '{}' });
  const jm = jo.cookie('own_out_posts-ab8c57'); ok(jo.status === 200 && /^[0-9a-f]{12}$/.test(jm || ''), 'Sixfold Posts: Jen\'s sign-out leaves her own mark');
  ok((await posts('posts-ab8c57', { sfr: S.jen, 'own_out_posts-ab8c57': jm })).status === 401, 'Sixfold Posts: with her mark, Jen is not signed straight back in');
  /* a code sign-in clears the mark */
  const si = await req('/posts-ab8c57/api/cal.php?action=signin', { 'own_out_posts-ab8c57': jm }, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '44444444' }) });
  ok(si.status === 200 && si.j.name === 'Jen McPherson' && si.set.some(s => /^own_out_posts-ab8c57=(;|deleted)/.test(s)), 'Sixfold Posts: Jen\'s code signs in as before and clears the mark');
  /* Emails */
  const e = await emails('outbox-092b0f', D('cammie'));
  const eo = await req('/outbox-092b0f/auto/api.php?action=signout', { oauto: e.cookie('oauto'), ...D('cammie') }, { method: 'POST', headers: { 'X-OB': '1', 'Content-Type': 'application/json' }, body: '{}' });
  const em = eo.cookie('own_out_outbox-092b0f'); ok(eo.status === 200 && /^[0-9a-f]{12}$/.test(em || ''), `Emails: Cammie's sign-out leaves her own mark (${eo.status} ${eo.text.slice(0, 80)})`);
  ok((await emails('outbox-092b0f', { ...D('cammie'), 'own_out_outbox-092b0f': em })).status === 401, 'Emails: with her mark, Cammie is not signed straight back in');
  ok((await emails('outbox-092b0f', { oauto: e.cookie('oauto') })).status === 401, 'Emails: her signed-out session is gone');
  ok((await emails('outbox-092b0f', { ...D('nneka'), 'own_out_outbox-092b0f': em })).status === 200, 'Emails: Cammie\'s mark does not stop Nneka');
}

/* a Peak tile session that has run out (12 hours) is made again from the home sign-in; one still running is kept */
{
  const r = await posts('posts-9f88b1', D('bria')); const tok = r.cookie('postcal'); const f = path.join(R, 'post-calendar-peak-data', 'sessions.json');
  const s = JSON.parse(fs.readFileSync(f, 'utf8')); s[sha(tok)].at = now - 13 * 3600; fs.writeFileSync(f, JSON.stringify(s));
  const again = await posts('posts-9f88b1', { postcal: tok, ...D('bria') }); ok(again.status === 200 && again.j.role === 'drafter' && again.cookie('postcal') && again.cookie('postcal') !== tok, 'Peak Posts: a run-out tile session is made again at the same level');
  ok((await posts('posts-9f88b1', { postcal: tok })).status === 401, 'Peak Posts: the run-out one is gone');
}

/* Surge's Hiring desk: Cai, from her Peak app sign-in, on her own account; nobody else */
{
  const hire = c => req('/hire-d219d7/api/hire.php?action=me', c);
  const r = await hire(D('cai'));
  ok(r.status === 200 && r.j.name === 'Cai Silva' && r.j.owner === false && /^[0-9a-f]{48}$/.test(r.cookie('hiredesk') || ''), `Hiring: Cai gets in on her own account (${r.status} ${r.text.slice(0, 100)})`);
  ok(/expires=/i.test(r.set.find(x => x.startsWith('hiredesk=')) || '') && (await hire({ hiredesk: r.cookie('hiredesk') })).status === 200, 'Hiring: her session works by itself');
  for (const k of ['tyler', 'cammie', 'nneka', 'bria', 'lance', 'claude', 'brandon', 'scott']) ok((await hire(D(k))).status === 401, `Hiring: Peak's ${k} is refused (no link to an account here)`);
  for (const k of ['jen', 'cai', 'brad']) ok((await hire({ sfr: S[k] })).status === 401, `Hiring: Sixfold's ${k} is refused (Sixfold is not Cai's home for this)`);
  const tok = r.cookie('hiredesk');
  const o = await req('/hire-d219d7/api/hire.php?action=signout', { hiredesk: tok, ...D('cai') }, { method: 'POST', headers: { 'X-Hire': '1', 'Content-Type': 'application/json' }, body: '{}' });
  const m = o.cookie('own_out_hire-d219d7'); ok(o.status === 200 && /^[0-9a-f]{12}$/.test(m || ''), `Hiring: Cai's sign-out leaves her own mark (${o.status} ${m})`);
  ok((await hire({ ...D('cai'), 'own_out_hire-d219d7': m })).status === 401, 'Hiring: with her mark, Cai is not signed straight back in');
  ok((await hire({ hiredesk: tok })).status === 401, 'Hiring: her signed-out session is gone');
  ok(hireSql(`INSERT INTO people (name, email, code_hash, owner, active, at) VALUES ('Cai Silva', 'cai2@example.test', '', 0, 1, ${now});`), 'Hiring: a second Cai Silva');
  ok((await hire(D('cai'))).status === 401, 'Hiring: two accounts by her name: never guess');
  ok(hireSql(`UPDATE people SET active = 0 WHERE email = 'cai2@example.test'; UPDATE people SET owner = 1 WHERE email = 'cai@example.test';`), 'Hiring: Cai made an owner');
  ok((await hire(D('cai'))).status === 401, 'Hiring: an owner account is never signed in this way');
  ok(hireSql(`UPDATE people SET owner = 0, active = 0 WHERE email = 'cai@example.test';`) && (await hire(D('cai'))).status === 401, 'Hiring: her account switched off: refused');
  ok(hireSql(`UPDATE people SET active = 1 WHERE email = 'cai@example.test';`) && (await hire(D('cai'))).status === 200, 'Hiring: switched back on: in again');
  const mh = await hire(D('matthew')); ok(mh.status === 200 && mh.j.name === 'Matthew Sharpe' && mh.j.owner === true, 'Matthew: Hiring opens him as the owner, as before');
}

/* Matthew: unchanged */
{
  const p = await posts('posts-9f88b1', D('matthew')); ok(p.status === 200 && p.j.name === 'Matthew Sharpe' && p.j.role === 'admin' && !p.j.handoff, 'Matthew: Peak Posts opens his own admin account, as before');
  const e = await req('/outbox-092b0f/api.php?action=nosuch', D('matthew')); ok(e.status === 404 && /^[0-9a-f]{48}$/.test(e.cookie('outbox') || ''), 'Matthew: Emails opens his own Outbox sign-in, as before');
  const a = await emails('outbox-092b0f', { outbox: e.cookie('outbox') }); ok(a.status === 200 && a.j.me?.super === true, 'Matthew: automations see him as the super user, as before');
  ok((await posts('posts-ab8c57', D('matthew'))).status === 200, 'Matthew: Sixfold Posts opens for him from his Peak sign-in, as before');
}

/* See through their eyes (13 Dec 2026): X-View-As on Matthew's own sign-in answers as the Peak person, look only; on anyone else's it means nothing */
{
  const VA = n => ({ 'X-View-As': n });
  const pfile = path.join(R, 'post-calendar-peak-data', 'sessions.json'), efile = path.join(R, 'outbox-auto-data', 'sessions.json');
  const mp = (await posts('posts-9f88b1', D('matthew'))).cookie('postcal'); const MP = { postcal: mp };
  const me = await req('/outbox-092b0f/api.php?action=nosuch', D('matthew')); const ME = { outbox: me.cookie('outbox') };
  const pBefore = fs.readFileSync(pfile, 'utf8'), eBefore = fs.existsSync(efile) ? fs.readFileSync(efile, 'utf8') : '';
  /* Posts: each person at their own level, Peak only, no cookie made */
  for (const [n, want] of [['Tyler', 'viewer'], ['Cammie', 'client'], ['Bria', 'drafter']]) {
    const r = await req('/posts-9f88b1/api/cal.php?action=me', MP, { headers: VA(n) });
    ok(r.status === 200 && r.j.name === n && r.j.role === want && JSON.stringify(r.j.clients) === '["peak"]' && r.j.viewing === true && !r.set.length, `Posts eyes: Matthew sees ${n} as ${want}, Peak only, no cookie (${r.status} ${r.text.slice(0, 120)})`);
    const d = await req('/posts-9f88b1/api/cal.php?action=data&client=peak', MP, { headers: VA(n) });
    ok(d.status === 200 && d.j.me?.name === n && d.j.pages === null && d.j.clients.length === 1, `Posts eyes: ${n}'s data, their scope`);
  }
  const pw = await req('/posts-9f88b1/api/cal.php?action=create', MP, { method: 'POST', headers: { ...VA('Cammie'), 'X-PC': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ client: 'peak' }) });
  ok(pw.status === 409 && pw.j.why === 'viewing', `Posts eyes: a change as Cammie is refused by the server (${pw.status} ${pw.text.slice(0, 100)})`);
  ok((await req('/posts-9f88b1/api/cal.php?action=jvlist', MP, { headers: VA('Cammie') })).status === 409, 'Posts eyes: the chat is refused');
  ok((await req('/posts-9f88b1/api/cal.php?action=signout', MP, { method: 'POST', headers: { ...VA('Cammie'), 'X-PC': '1', 'Content-Type': 'application/json' }, body: '{}' })).status === 409, 'Posts eyes: signing out is refused');
  ok((await req('/posts-9f88b1/api/cal.php?action=me', MP, { headers: VA('Lance') })).status === 403, 'Posts eyes: someone without Posts: 403');
  ok((await req('/posts-9f88b1/api/cal.php?action=me', MP, { headers: VA('Nobody Here') })).status === 404, 'Posts eyes: no such person: 404');
  ok((await req('/posts-9f88b1/api/cal.php?action=me', MP, { headers: VA('Matthew Sharpe') })).status === 404, 'Posts eyes: not himself');
  ok((await req('/posts-ab8c57/api/cal.php?action=me', D('matthew'), { headers: VA('Cammie') })).status === 403, 'Posts eyes: Sixfold\'s Posts never takes it');
  const t = await req('/posts-9f88b1/api/cal.php?action=me', D('tyler'), { headers: VA('Cammie') });
  ok(t.status === 200 && t.j.name === 'Tyler' && t.j.role === 'viewer' && !t.j.viewing, `Posts eyes: on Tyler's own sign-in the header means nothing (${t.status} ${t.text.slice(0, 100)})`);
  const back = await req('/posts-9f88b1/api/cal.php?action=me', MP);
  ok(back.status === 200 && back.j.name === 'Matthew Sharpe' && back.j.role === 'admin' && !back.j.viewing, 'Posts eyes: without the header Matthew is himself again');
  ok(fs.readFileSync(pfile, 'utf8').length >= pBefore.length - 0 && JSON.parse(fs.readFileSync(pfile, 'utf8'))[sha(mp)]?.name === 'Matthew Sharpe', 'Posts eyes: his own session is still his');
  /* Emails */
  for (const [n, want] of [['Tyler', 'viewer'], ['Cammie', 'editor'], ['Nneka', 'editor']]) {
    const r = await req('/outbox-092b0f/auto/api.php?action=me', ME, { headers: VA(n) });
    ok(r.status === 200 && r.j.me?.name === n && r.j.me?.super === false && peakRole(r) === want && r.j.workspaces.length === 1 && !r.set.length, `Emails eyes: Matthew sees ${n} as ${want}, Peak only, no cookie (${r.status} ${r.text.slice(0, 120)})`);
  }
  const st = await req('/outbox-092b0f/auto/api.php?action=state&w=peak', ME, { headers: VA('Cammie') });
  ok(st.status === 200, `Emails eyes: Cammie's Peak state reads (${st.status} ${st.text.slice(0, 80)})`);
  const ew = await req('/outbox-092b0f/auto/api.php?action=create', ME, { method: 'POST', headers: { ...VA('Cammie'), 'X-OB': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ w: 'peak', name: 'x' }) });
  ok(ew.status === 409 && ew.j.why === 'viewing', `Emails eyes: a change as Cammie is refused by the server (${ew.status} ${ew.text.slice(0, 100)})`);
  ok((await req('/outbox-092b0f/auto/api.php?action=csv&w=peak', ME, { headers: VA('Cammie') })).status === 409, 'Emails eyes: a change by GET is refused too');
  ok((await req('/outbox-092b0f/auto/api.php?action=csv&w=peak', ME)).status === 405, 'Emails: a change by GET is refused for anyone (POST required)');
  ok((await req('/outbox-092b0f/auto/api.php?action=jvlist', ME, { headers: VA('Cammie') })).status === 409, 'Emails eyes: the chat is refused');
  ok((await req('/outbox-092b0f/api.php?action=nosuch', ME, { headers: VA('Cammie') })).status === 409, 'Emails eyes: Sending (Matthew\'s alone) is refused');
  ok((await req('/outbox-092b0f/auto/api.php?action=me', ME, { headers: VA('Bria') })).status === 403, 'Emails eyes: someone without Emails: 403');
  const ct = await req('/outbox-092b0f/auto/api.php?action=me', D('cammie'), { headers: VA('Tyler') });
  ok(ct.status === 200 && ct.j.me?.name === 'Cammie' && peakRole(ct) === 'editor', `Emails eyes: on Cammie's own sign-in the header means nothing (${ct.status} ${ct.text.slice(0, 100)})`);
  const eb = await req('/outbox-092b0f/auto/api.php?action=me', ME);
  ok(eb.status === 200 && eb.j.me?.super === true, 'Emails eyes: without the header Matthew is the super user again');
}

/* nothing wrote the homes */
const deskNow = JSON.parse(fs.readFileSync(path.join(DESK, 'sessions.json'), 'utf8'));
ok(JSON.stringify(deskNow) === JSON.stringify(ses), 'the Peak desk\'s sessions file is untouched');
ok(JSON.stringify(JSON.parse(fs.readFileSync(path.join(SFP, 'rounds-sessions.json'), 'utf8'))) === JSON.stringify(sfSes), 'the Sixfold signed-in list is untouched');

php.kill();
fs.rmSync(R, { recursive: true, force: true });
console.log(`staff sign-in: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
