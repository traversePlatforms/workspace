/* One post calendar per company (2026-12-09, Matthew: "build out one post app for each company ... Rather than having the ability to switch
 * between them inside the app itself"): the four calendars as they go up (server/instances.php: each company's own page folder and data
 * folder, one shared tools folder), on a throwaway site served by php -S. Checks that no calendar shows, changes, hands off to or publishes
 * another company's client or posts, whoever signs in (Matthew's admin included), and that J.A.R.V.I.S.'s one chat log stays apart.
 * Nothing reaches Meta (a dead graph address).   node traverse/post-calendar/test/company-apps-test.mjs */
import { spawn, execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, createHash, randomBytes } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const INST = JSON.parse(spawnSync('php', ['-r', "define('PC',1); echo json_encode(require $argv[1]);", join(ROOT, 'server', 'instances.php')], { encoding: 'utf8' }).stdout);
ok(Object.keys(INST).join() === 'sixfold,surge,peak,traverse', 'four company calendars: ' + Object.keys(INST).join());
ok(INST.sixfold.public === 'posts-ab8c57' && INST.sixfold.data === 'post-calendar-data', 'Sixfold kept the original address and data (Jen, the request watcher)');
ok(new Set(Object.values(INST).map((v) => v.public)).size === 4 && new Set(Object.values(INST).map((v) => v.data)).size === 4, 'every company has its own page folder and data folder');

const T = mkdtempSync(join(tmpdir(), 'pcapps-')); const SITE = join(T, 'site');
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
mkdirSync(join(SITE, 'jv-tools')); cpSync(join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv.php'), join(SITE, 'jv-tools', 'jv.php'));
const pch = (c) => createHash('sha256').update('postcal|' + c).digest('hex');
const CODES = { sixfold: '11111111', surge: '22222222', peak: '33333333', traverse: '44444444' };
const EDITOR = '55555555';
const now = Math.floor(Date.now() / 1000);
const post = (id, client, extra = {}) => ({ id, client, type: 'single', status: 'draft', at: now + 7 * 86400, targets: ['fb'], fb: client + ' words', ig: '', note: '', images: [], album: '', src: '', log: [], requests: [], approval: null, ...extra });
const client = (id) => ({ id, name: id.toUpperCase(), color: '#123456', page_id: 'pg-' + id, page_name: id, ig_id: '', ig_user: '', conn: 'pipeline', slots: [], rules: '', archived: false, created: { by: 'test', at: now } });
for (const [co, v] of Object.entries(INST)) {
  const P = join(SITE, 'public_html', v.public); mkdirSync(join(P, 'media'), { recursive: true });
  cpSync(join(ROOT, 'app', 'api'), join(P, 'api'), { recursive: true }); cpSync(join(ROOT, 'app', 'index.html'), join(P, 'index.html'));
  const D = join(SITE, v.data); mkdirSync(join(D, 'private'), { recursive: true });
  writeFileSync(join(D, 'accounts.json'), JSON.stringify({ codes: { [pch(CODES[co])]: { name: 'Matthew Sharpe', role: 'admin', at: now }, [pch(EDITOR)]: { name: 'Claude drafts', role: 'editor', at: now } } }));
  /* the Sixfold data still holding everyone's posts (as before the move): its calendar must show only Sixfold's anyway */
  const S = co === 'sixfold' ? { clients: { sixfold: client('sixfold'), surge: client('surge'), peak: client('peak') }, posts: { p0000000001: post('p0000000001', 'sixfold'), p0000000002: post('p0000000002', 'surge'), p0000000003: post('p0000000003', 'peak') } }
    : { clients: { [co]: client(co) }, posts: { ['p00000000' + { surge: '12', peak: '13', traverse: '14' }[co]]: post('p00000000' + { surge: '12', peak: '13', traverse: '14' }[co], co) } };
  writeFileSync(join(D, 'state.json'), JSON.stringify(S));
}
/* an approved, due Surge post left in the Sixfold data: the Sixfold runner must not send it */
{ const f = join(SITE, 'post-calendar-data', 'state.json'); const S = JSON.parse(readFileSync(f, 'utf8')); S.posts.p0000000002.status = 'approved'; S.posts.p0000000002.at = now - 60; S.posts.p0000000002.approval = { by: 'x', at: now, hash: 'x' }; writeFileSync(f, JSON.stringify(S)); }
/* Jen-style client account on Sixfold */
{ const f = join(SITE, 'post-calendar-data', 'accounts.json'); const A = JSON.parse(readFileSync(f, 'utf8')); A.codes[pch('66666666')] = { name: 'Jen Test', role: 'client', clients: ['sixfold'], at: now }; writeFileSync(f, JSON.stringify(A)); }
/* the handoff key, as the Peak desk makes it */
mkdirSync(join(SITE, 'peak-handoff')); const KEY = randomBytes(40).toString('hex'); writeFileSync(join(SITE, 'peak-handoff', 'handoff.key'), KEY);
const handoff = (level) => { const p = Buffer.from(JSON.stringify({ v: 1, app: 'posts', name: 'Pat Peak', scope: 'peak', level, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, n: randomBytes(16).toString('hex') })).toString('base64url'); return p + '.' + createHmac('sha256', KEY).update('peak-handoff|' + p).digest('base64url'); };

const port = 21000 + Math.floor(Math.random() * 2000); const ORIGIN = 'http://127.0.0.1:' + port;
const env = { ...process.env, PC_SITE: SITE, PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/' }; delete env.PC_PUBLIC; delete env.PC_DATA; delete env.PC_INSTANCE; delete env.PC_COMPANY;
const php = spawn('php', ['-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
  const jar = {};
  const call = async (co, action, body, q = '', who = co) => {
    const o = { headers: { cookie: jar[who] ? 'postcal=' + jar[who] : '' }, redirect: 'manual' };
    if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; o.body = JSON.stringify(body); }
    const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=' + action + q, o);
    const sc = r.headers.get('set-cookie'); if (sc && /postcal=([a-f0-9]+)/.test(sc)) jar[who] = /postcal=([a-f0-9]+)/.exec(sc)[1];
    let j = {}; try { j = JSON.parse(await r.text()); } catch {} j._status = r.status; return j;
  };
  for (const co of Object.keys(INST)) { const r = await call(co, 'signin', { code: CODES[co] }); ok(r.ok, co + ': Matthew signs in with that calendar\'s own code'); }
  ok((await call('peak', 'signin', { code: CODES.sixfold }, '', 'x'))._status === 401, 'one company\'s code does not open another company\'s calendar');
  /* Matthew's admin on each: only its own client and posts */
  for (const co of Object.keys(INST)) {
    const d = await call(co, 'data', undefined, '&client=' + co);
    ok(d.ok && d.me.app === co && d.clients.map((c) => c.id).join() === co && d.posts.every((p) => p.client === co) && d.posts.length === 1, co + ': admin sees its own client and its posts only (' + (d.clients || []).map((c) => c.id) + ')');
    for (const other of Object.keys(INST).filter((x) => x !== co)) {
      const o = await call(co, 'data', undefined, '&client=' + other);
      ok(!o.posts && !(o.clients || []).some((c) => c.id === other), co + ': asking for ' + other + ' gives nothing of it');
    }
    const ov = await call(co, 'data'); ok(Object.keys(ov.counts || {}).every((k) => k === co), co + ': the counts carry its own company only');
  }
  /* 13 Dec 2026 (Matthew: "For Peak ... Post calendars", "For Sixfold: ... Post calendar", "For Surge: Post calendar"; "Traverse doesn't need any"):
     the how-to opens in Peak's, Sixfold's and Surge's calendars, never Traverse's; the page hides its link there too */
  writeFileSync(join(SITE, 'post-calendar-tools', 'how-to-use.pdf'), '%PDF-1.4 posts guide');
  for (const co of Object.keys(INST)) {
    const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=howto', { headers: { cookie: 'postcal=' + jar[co] } });
    const b = await r.text();
    ok(co === 'traverse' ? r.status === 404 : r.status === 200 && b.includes('posts guide'), co + ': How to use ' + (co === 'traverse' ? 'answers 404' : 'opens the guide') + ' (' + r.status + ')');
  }
  { const pg = readFileSync(join(ROOT, 'app', 'index.html'), 'utf8');
    ok(/function noHowto\(\) \{ return !!\(D\.me && D\.me\.app === 'traverse'\); \}/.test(pg) && /\$\('howtobar'\)\.style\.display = noHowto\(\) \? 'none'/.test(pg) && /if \(!noHowto\(\)\) h \+= '<button data-a="howto">/.test(pg), 'the page hides How to use (bar and menu) in Traverse\'s calendar'); }
  /* the Sixfold data still holds Surge's and Peak's posts: unreachable by id, by edit, by requests */
  for (const pid of ['p0000000002', 'p0000000003']) {
    ok((await call('sixfold', 'reqphoto', undefined, '&post=' + pid + '&f=000000000000000000000000.jpg'))._status === 404, 'Sixfold calendar: another company\'s post ' + pid + ' answers 404 (request photos)');
    ok((await call('sixfold', 'edit', { id: pid, fb: 'x' }))._status === 404, 'Sixfold calendar: editing another company\'s post ' + pid + ' answers 404');
  }
  ok((await call('sixfold', 'requests')).requests.every((r) => r.client === 'sixfold'), 'requests: its own company only');
  ok((await call('peak', 'slots', undefined, '&client=sixfold'))._status === 404, 'Peak calendar: another company\'s slots answer 404');
  /* a new client: only its own company, once */
  const nc = await call('traverse', 'client', { name: 'Someone Else', color: '#000000', conn: 'pipeline', slots: [] });
  ok(nc._status === 409 || nc._status === 400 || nc._status === 403, 'a company calendar holds that one company: no second client (' + nc._status + ' ' + (nc.error || '') + ')');
  /* the editor (Claude drafts): same code everywhere, its own company in each */
  for (const co of ['surge', 'peak']) { ok((await call(co, 'signin', { code: EDITOR }, '', 'ed-' + co)).ok, co + ': the editor code signs in');
    const d = await call(co, 'data', undefined, '&client=sixfold', 'ed-' + co); ok(!d.posts, co + ': the editor cannot read Sixfold there'); }
  /* Jen on Sixfold */
  ok((await call('sixfold', 'signin', { code: '66666666' }, '', 'jen')).ok && (await call('sixfold', 'data', undefined, '&client=sixfold', 'jen')).posts.length === 1, 'Jen\'s client sign-in on Sixfold works and sees Sixfold\'s post');
  ok((await call('peak', 'signin', { code: '66666666' }, '', 'jen2'))._status === 401, 'Jen\'s code is not an account on Peak\'s calendar');
  /* the Peak home screen handoff: only Peak's calendar takes it */
  const ho = async (co, level) => { const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff(level) }), redirect: 'manual' }); return [r.status, (/postcal=([a-f0-9]+)/.exec(r.headers.get('set-cookie') || '') || [])[1]]; };
  for (const co of ['sixfold', 'surge', 'traverse']) ok((await ho(co, 'full'))[0] === 403, co + ': refuses a Peak home handoff');
  const [hs, hc] = await ho('peak', 'full'); ok(hs === 303 && hc, 'Peak\'s calendar takes the handoff');
  jar.pk = hc; const pd = await call('peak', 'data', undefined, '&client=peak', 'pk'); ok(pd.ok && pd.me.role === 'client' && pd.posts.length === 1, 'the Peak person lands on Peak\'s posts');
  for (const co of ['sixfold', 'surge', 'traverse']) { const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=data', { headers: { cookie: 'postcal=' + hc } }); ok(r.status === 401, 'that Peak session opens nothing on ' + co + '\'s calendar (' + r.status + ')'); }
  /* an unknown page folder: 404 */
  mkdirSync(join(SITE, 'public_html', 'posts-unknown'), { recursive: true }); cpSync(join(ROOT, 'app', 'api'), join(SITE, 'public_html', 'posts-unknown', 'api'), { recursive: true });
  ok((await fetch(ORIGIN + '/posts-unknown/api/cal.php?action=me')).status === 404, 'a page folder not in instances.php answers 404');
  /* J.A.R.V.I.S.: one log, each calendar its own conversations */
  const sj = await call('surge', 'jvsend', { text: 'Move the Surge post to Friday', ctx: { screen: 'client', client: 'surge' } });
  ok(sj.ok, 'Surge: a J.A.R.V.I.S. message is saved');
  ok(existsSync(join(SITE, 'post-calendar-data', 'jarvis', 'help.log')) && /"app":"surge"/.test(readFileSync(join(SITE, 'post-calendar-data', 'jarvis', 'help.log'), 'utf8')), 'it goes to the one chat log the watchers read, marked with its calendar');
  ok((await call('surge', 'jvlist')).tickets.length === 1 && (await call('sixfold', 'jvlist')).tickets.length === 0 && (await call('peak', 'jvlist')).tickets.length === 0, 'only Surge\'s calendar lists it, even for Matthew');
  ok((await call('peak', 'jvsend', { id: sj.ticket.id, text: 'hijack' }))._status === 404, 'another calendar cannot write into it');
  const jv = (args) => spawnSync('php', [join(SITE, 'jv-tools', 'jv.php'), 'posts', ...args], { env: { ...env, JV_SITE: SITE }, encoding: 'utf8' });
  const nx = jv(['next']); ok(nx.status === 0 && JSON.parse(nx.stdout).id === sj.ticket.id, 'the watcher\'s jv.php posts next still sees every calendar\'s conversation');
  const ls = jv(['act', sj.ticket.id, 'list']); let L = null; try { L = JSON.parse(ls.stdout); } catch {}
  ok(L && L.posts.length === 1 && L.posts[0].client === 'surge', 'jv.php posts act works in the calendar the conversation came from (Surge\'s posts only): ' + ls.stdout.slice(0, 160) + ls.stderr);
  /* the runner: the cron's plain pass starts one per company; the Sixfold pass never sends the Surge post left in its data */
  spawnSync('php', [join(SITE, 'post-calendar-tools', 'runner.php')], { env });
  await sleep(2500);
  const S6 = JSON.parse(readFileSync(join(SITE, 'post-calendar-data', 'state.json'), 'utf8'));
  ok(S6.posts.p0000000002.status === 'approved' && !(S6.posts.p0000000002.log || []).length, 'the Sixfold runner pass leaves another company\'s approved post alone');
  ok(Object.values(INST).every((v) => existsSync(join(SITE, v.data, 'runner.lock'))), 'the cron\'s pass ran one runner per company calendar (each its own lock)');
  const hold = spawnSync('php', [join(SITE, 'post-calendar-tools', 'runner.php'), 'show', 'surge'], { env, encoding: 'utf8' });
  ok(/p0000000012/.test(hold.stdout) && !/p0000000002/.test(hold.stdout), 'runner.php show surge reads Surge\'s own calendar');
} finally { php.kill(); }
console.log(`\n${pass} passed, ${fail} failed  (throwaway site: ${T})`);
process.exit(fail ? 1 : 0);
