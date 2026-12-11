// One sign-in for Matthew (10 Dec 2026): every app that takes owner-signin/owner.php, on a throwaway copy of the site's layout.
// Each app is copied into a temp folder laid out like ~/www/traverseplatforms.com (public_html/<its folder>, its data beside it, the shared
// check at owner-signin/owner.php, a stand-in Peak desk sessions file and a stand-in J.A.R.V.I.S. pass file) and served by php -S.
// No real code, cookie or data is used; nothing is sent anywhere.
//   node shared/owner-signin/tests/owner-test.mjs        (OT_PORT= to move the port; runs on the cloud computer and on the server alike)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const PORT = +process.env.OT_PORT || 8871;
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'owner-'));
const PUB = path.join(R, 'public_html');
let pass = 0, failN = 0;
const ok = (c, what) => { if (c) pass++; else { failN++; console.log('FAIL:', what); } };
const mk = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(R, to)), { recursive: true }); fs.cpSync(path.join(REPO, from), path.join(R, to), { recursive: true }); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hex = n => crypto.randomBytes(n).toString('hex');
const now = Math.floor(Date.now() / 1000);
const phpHash = s => spawnSync('php', ['-r', 'echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'], { input: s }).stdout.toString();

/* ---- the shared check and its anchors ---- */
cp('shared/owner-signin/owner.php', 'owner-signin/owner.php');
const T = { matthew: hex(24), old: hex(24), claude: hex(24), cammie: hex(24), lower: hex(24) };
mk(path.join(R, 'peak-desk-data', 'sessions.json'), JSON.stringify({
  [sha(T.matthew)]: { name: 'Matthew Sharpe', role: 'admin', at: now - 3600 },
  [sha(T.old)]: { name: 'Matthew Sharpe', role: 'admin', at: now - 400 * 86400 },
  [sha(T.claude)]: { name: 'Claude Check', role: 'admin', at: now },
  [sha(T.cammie)]: { name: 'Cammie', role: 'apps', at: now },
  [sha(T.lower)]: { name: 'matthew sharpe', role: 'seller', at: now },
}));
const JV = hex(32), JVOLD = hex(32);
mk(path.join(R, 'assistant-private', 'data', 'owner-pass.json'), JSON.stringify({ [sha(JV)]: { at: now - 60 }, [sha(JVOLD)]: { at: now - 400 * 86400 } }));

/* ---- the apps ---- */
// Documents
cp('assistant/docs/gate/index.php', 'public_html/docs-6c1f4e/index.php');
mk(path.join(R, 'docs-private', 'config.php'), `<?php return ['code_hash' => '${sha('docs|111111')}'];`);
mk(path.join(R, 'docs-private', 'index.json'), '{}');
// Site stats
cp('shared/site-analytics/stats.php', 'public_html/stats-54b859/index.php');
cp('shared/site-analytics/lib.php', 'site-analytics/lib.php');
mk(path.join(R, 'site-analytics', 'config.php'), `<?php return ['code_hash' => '${sha('sv|111111')}', 'key' => '${hex(16)}'];`);
// Peak site preview and the automations mock
cp('matthew/clients/peak-pickleball/website-mock/server/gate.php', 'public_html/peak-site-mock-test/index.php');
mk(path.join(R, 'peak-site-mock-private', 'config.php'), `<?php return ['code_hash' => '${sha('pm|111111')}'];`);
mk(path.join(R, 'peak-site-mock-private', 'site', 'index.html'), '<!doctype html><title>Peak preview page</title>');
cp('assistant/outbox/mock-automations/server/gate.php', 'public_html/outbox-automations-mock-test/index.php');
mk(path.join(R, 'outbox-automations-mock-private', 'config.php'), `<?php return ['code_hash' => '${sha('om|111111')}'];`);
mk(path.join(R, 'outbox-automations-mock-private', 'site', 'index.html'), '<!doctype html><title>Automations mock page</title>');
// Posts (Peak's calendar)
cp('traverse/post-calendar/app/api/cal.php', 'public_html/posts-9f88b1/api/cal.php');
for (const f of fs.readdirSync(path.join(REPO, 'traverse/post-calendar/server'))) cp('traverse/post-calendar/server/' + f, 'post-calendar-tools/' + f);
const pcH = c => sha('postcal|' + c);
mk(path.join(R, 'post-calendar-peak-data', 'accounts.json'), JSON.stringify({ codes: { [pcH('11111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pcH('22222222')]: { name: 'Claude Check', role: 'admin' }, [pcH('33333333')]: { name: 'Claude drafts', role: 'editor' } } }));
mk(path.join(R, 'post-calendar-peak-data', 'state.json'), JSON.stringify({ clients: { peak: { id: 'peak', name: 'Peak Pickleball', slots: [] } }, posts: {} }));
// Emails (Peak's and Traverse's): Outbox's own two files are enough for the sign-in
for (const k of ['outbox-092b0f', 'emails-e0c051']) { cp('assistant/outbox/public/lib.php', `public_html/${k}/lib.php`); cp('assistant/outbox/public/api.php', `public_html/${k}/api.php`); cp('shared/jv-chat/jv-lib.php', `public_html/${k}/jv-lib.php`); }
for (const d of ['outbox-data', 'outbox-traverse-data']) mk(path.join(R, d, 'code.hash'), phpHash('MATTHEWCODE1') + '\n' + phpHash('CLAUDECHECK1') + '\n');
// Prospect desk
cp('traverse/prospect-desk/app/api/desk.php', 'public_html/prospects-47bfe6/api/desk.php');
for (const f of fs.readdirSync(path.join(REPO, 'traverse/prospect-desk/app/api'))) if (f !== 'desk.php') cp('traverse/prospect-desk/app/api/' + f, 'public_html/prospects-47bfe6/api/' + f);
const pdH = c => sha('prospectdesk|' + c);
mk(path.join(R, 'traverse-prospects-data', 'accounts.json'), JSON.stringify({ codes: { [pdH('111111')]: { name: 'Matthew Sharpe', role: 'admin' }, [pdH('222222')]: { name: 'Claire', role: 'outreach' } } }));
// Hiring desk
cp('matthew/hiring-system/app/api', 'public_html/hire-d219d7/api');
cp('shared/jv-chat/jv-lib.php', 'public_html/hire-d219d7/api/jv-lib.php');
fs.mkdirSync(path.join(R, 'hiring-data'), { recursive: true });
const hireCli = (args, input = '') => spawnSync('php', [path.join(PUB, 'hire-d219d7/api/hire.php'), ...args], { input, env: { ...process.env, HIRE_DATA: path.join(R, 'hiring-data') } });
ok(hireCli(['init']).status === 0, 'hiring: init');
ok(hireCli(['owner', 'Matthew Sharpe', 'matthew@example.test', '--code-stdin'], '12345678\n').status === 0, 'hiring: owner made');
// J.A.R.V.I.S.
cp('assistant/server/public/api.php', 'public_html/a-e018bb82/api.php');
fs.cpSync(path.join(REPO, 'assistant/server/private'), path.join(R, 'assistant-private'), { recursive: true });
const JPASS = 'owner-test-password-1';
mk(path.join(R, 'assistant-private', 'data', 'config.json'), JSON.stringify({ passwordHash: phpHash(JPASS), stub: true }));

/* ---- serve ---- */
const env = { ...process.env, OWNER_SIGNIN: path.join(R, 'owner-signin', 'owner.php'), PC_SITE: R, HIRE_DATA: path.join(R, 'hiring-data'), DESK_DATA: path.join(R, 'traverse-prospects-data'), TZ: 'America/Denver' };
delete env.OWNER_PEAK_DESK_DATA; delete env.OWNER_JV_DATA; delete env.PC_PUBLIC; delete env.OUTBOX_INSTANCE;
/* OT_CLI=1 (the shared host, where php may not listen on a port): each request runs through cli-req.php instead; it sees status and body but
   no headers, so the checks that need Set-Cookie or a JSON body, and the Hiring and Prospect desks (whose scripts are their own command line
   there), are left to the full run */
const CLI = process.env.OT_CLI === '1';
const php = CLI ? null : spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env, stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B = 'http://127.0.0.1:' + PORT;
async function req(p, cookies = {}, opt = {}) {
  if (CLI) {
    const r = spawnSync('php', [path.join(HERE, 'cli-req.php'), PUB, opt.method || 'GET', p, JSON.stringify(cookies), opt.body || ''], { env });
    const out = r.stdout.toString(); const i = out.indexOf('\n');
    return { status: +out.slice(0, i), text: out.slice(i + 1), set: [], cookie: () => null };
  }
  const headers = { Cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(opt.headers || {}) };
  const r = await fetch(B + p, { method: opt.method || 'GET', headers, body: opt.body, redirect: 'manual' });
  const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, text: await r.text(), set, cookie: n => { const m = set.map(s => s.match(new RegExp('^' + n + '=([^;]*)'))).find(Boolean); return m ? m[1] : null; } };
}
if (!CLI) for (let i = 0; i < 50; i++) { try { await fetch(B + '/'); break; } catch { await sleep(100); } }

const C = {
  none: {}, fake: { peakdesk: hex(24), jvown: hex(32) }, claude: { peakdesk: T.claude }, cammie: { peakdesk: T.cammie }, lower: { peakdesk: T.lower },
  old: { peakdesk: T.old }, jvold: { jvown: JVOLD }, matthew: { peakdesk: T.matthew }, jarvis: { jvown: JV },
};
const NO = ['none', 'fake', 'claude', 'cammie', 'lower', 'old', 'jvold'], YES = ['matthew', 'jarvis'];

/* the gate apps: signed out shows the code form */
const gates = [['Documents', '/docs-6c1f4e/', 'docs-6c1f4e'], ['Site stats', '/stats-54b859/', 'stats-54b859'], ['Peak site preview', '/peak-site-mock-test/', 'peak-site-mock-test'],
  ['Automations mock', '/outbox-automations-mock-test/', 'outbox-automations-mock-test']];
for (const [name, url, app] of gates) {
  for (const k of NO) { const r = await req(url, C[k]); ok(/name="code"/.test(r.text), `${name}: ${k} still asks for the code`); }
  for (const k of YES) { const r = await req(url, C[k]); ok(r.status === 200 && !/name="code"/.test(r.text), `${name}: Matthew's ${k} sign-in lets him in (${r.status})`); }
  if (!CLI) { const out = await req(url, C.matthew, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'out=1' });
    ok(out.cookie('own_out_' + app) === '1', `${name}: signing out leaves the "signed out here" mark`); }
  const after = await req(url, { ...C.matthew, ['own_out_' + app]: '1' }); ok(/name="code"/.test(after.text), `${name}: with the mark, his Peak sign-in does not sign him straight back in`);
}

/* Posts */
{
  const api = '/posts-9f88b1/api/cal.php?action=me';
  for (const k of NO) { const r = await req(api, C[k]); ok(r.status === 401, `Posts: ${k} is signed out (${r.status})`); }
  for (const k of YES) {
    const r = await req(api, C[k]); let j = {}; try { j = JSON.parse(r.text); } catch {}
    ok(r.status === 200 && j.name === 'Matthew Sharpe' && j.role === 'admin', `Posts: Matthew's ${k} sign-in opens his own admin account (${r.status} ${r.text.slice(0, 80)})`);
    if (CLI) continue;
    const tok = r.cookie('postcal'); ok(/^[0-9a-f]{48}$/.test(tok || ''), `Posts: ${k}: a session of its own here`);
    const again = await req(api, { postcal: tok }); ok(again.status === 200, 'Posts: that session works by itself');
    if (k === 'matthew') {
      const o = await req('/posts-9f88b1/api/cal.php?action=signout', { postcal: tok, ...C.matthew }, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: '{}' });
      ok(o.status === 200 && o.cookie('own_out_posts-9f88b1') === '1', 'Posts: sign out works and leaves the mark');
      const back = await req(api, { ...C.matthew, 'own_out_posts-9f88b1': '1' }); ok(back.status === 401, 'Posts: with the mark, not straight back in');
      const gone = await req(api, { postcal: tok }); ok(gone.status === 401, 'Posts: the signed-out session is gone');
    }
  }
  const ses = JSON.parse(fs.readFileSync(path.join(R, 'post-calendar-peak-data', 'sessions.json'), 'utf8'));
  ok(Object.values(ses).every(s => s.name === 'Matthew Sharpe' && s.role === 'admin' && s.acct === pcH('11111111')), 'Posts: every session made is on Matthew\'s own account');
  // a code sign-in clears the mark; Claude Check's code still signs in as Claude Check
  if (!CLI) {
  const si = await req('/posts-9f88b1/api/cal.php?action=signin', { 'own_out_posts-9f88b1': '1' }, { method: 'POST', headers: { 'X-PC': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '22222222' }) });
  ok(si.status === 200 && JSON.parse(si.text).name === 'Claude Check' && si.set.some(s => /^own_out_posts-9f88b1=;/.test(s) || /^own_out_posts-9f88b1=deleted/.test(s)), 'Posts: a code sign-in is as before and clears the mark');
  }
}

/* Emails: Peak's and Traverse's */
for (const k0 of ['outbox-092b0f', 'emails-e0c051']) {
  const api = `/${k0}/api.php?action=state`;
  for (const k of NO) { const r = await req(api, C[k]); ok(r.status === 401, `Emails ${k0}: ${k} is signed out (${r.status})`); }
  for (const k of YES) {
    /* past the sign-in check, an action that does not exist answers 404 (the page's state needs the whole Outbox beside it) */
    const r = await req(`/${k0}/api.php?action=nosuch`, C[k]); ok(r.status === 404 && /Unknown action/.test(r.text), `Emails ${k0}: Matthew's ${k} sign-in lets him in (${r.status} ${r.text.slice(0, 60)})`);
    if (!CLI) ok(/^[0-9a-f]{48}$/.test(r.cookie('outbox') || ''), `Emails ${k0}: ${k}: a session of its own here`);
  }
  const s = JSON.parse(fs.readFileSync(path.join(R, k0 === 'outbox-092b0f' ? 'outbox-data' : 'outbox-traverse-data', 'sessions.json'), 'utf8'));
  ok(Object.values(s).every(e => e.code === 0), `Emails ${k0}: every session made is on Matthew's own code line`);
  if (CLI) continue;
  const r = await req(api, C.matthew); const tok = r.cookie('outbox');
  const o = await req(`/${k0}/api.php?action=signout`, { outbox: tok, ...C.matthew }, { method: 'POST', headers: { 'X-OB': '1', 'Content-Type': 'application/json' }, body: '{}' });
  ok(o.status === 200 && o.cookie('own_out_' + k0) === '1', `Emails ${k0}: sign out leaves the mark`);
  const back = await req(api, { ...C.matthew, ['own_out_' + k0]: '1' }); ok(back.status === 401, `Emails ${k0}: with the mark, not straight back in`);
}

/* Prospect desk */
if (!CLI) {
  const api = '/prospects-47bfe6/api/desk.php?action=me';
  for (const k of NO) { const r = await req(api, C[k]); ok(r.status === 401, `Prospects: ${k} is signed out (${r.status})`); }
  for (const k of YES) { const r = await req(api, C[k]); let j = {}; try { j = JSON.parse(r.text); } catch {} ok(r.status === 200 && j.name === 'Matthew Sharpe' && j.role === 'admin', `Prospects: Matthew's ${k} sign-in opens his admin account (${r.status} ${r.text.slice(0, 80)})`); }
  if (!CLI) {
  const r = await req(api, C.matthew); const tok = r.cookie('prospectdesk');
  const o = await req('/prospects-47bfe6/api/desk.php?action=signout', { prospectdesk: tok, ...C.matthew }, { method: 'POST', headers: { 'X-Desk': '1', 'Content-Type': 'application/json' }, body: '{}' });
  ok(o.status === 200 && o.cookie('own_out_prospects-47bfe6') === '1', 'Prospects: sign out leaves the mark');
  ok((await req(api, { ...C.matthew, 'own_out_prospects-47bfe6': '1' })).status === 401, 'Prospects: with the mark, not straight back in');
  const c = await req('/prospects-47bfe6/api/desk.php?action=signin', {}, { method: 'POST', headers: { 'X-Desk': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '222222' }) });
  ok(c.status === 200 && JSON.parse(c.text).role === 'outreach' && /expires=/i.test(c.set.find(s => s.startsWith('prospectdesk=')) || ''), 'Prospects: Claire\'s code signs in as before');
  }
}

/* Hiring desk */
if (!CLI) {
  const api = '/hire-d219d7/api/hire.php?action=me';
  for (const k of NO) { const r = await req(api, C[k]); ok(r.status === 401, `Hiring: ${k} is signed out (${r.status})`); }
  for (const k of YES) { const r = await req(api, C[k]); let j = {}; try { j = JSON.parse(r.text); } catch {} ok(r.status === 200 && j.name === 'Matthew Sharpe' && j.owner === true, `Hiring: Matthew's ${k} sign-in opens him as the owner (${r.status} ${r.text.slice(0, 80)})`); }
  const r = await req(api, C.matthew); const tok = r.cookie('hiredesk');
  const o = await req('/hire-d219d7/api/hire.php?action=signout', { hiredesk: tok, ...C.matthew }, { method: 'POST', headers: { 'X-Hire': '1', 'Content-Type': 'application/json' }, body: '{}' });
  ok(o.status === 200 && o.cookie('own_out_hire-d219d7') === '1', 'Hiring: sign out leaves the mark');
  ok((await req(api, { ...C.matthew, 'own_out_hire-d219d7': '1' })).status === 401, 'Hiring: with the mark, not straight back in');
  const si = await req('/hire-d219d7/api/hire.php?action=signin', { 'own_out_hire-d219d7': '1' }, { method: 'POST', headers: { 'X-Hire': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'matthew@example.test', code: '12345678' }) });
  ok(si.status === 200 && /^[0-9a-f]{48}$/.test(si.cookie('hiredesk') || '') && si.set.some(x => /^own_out_hire-d219d7=(;|deleted)/.test(x)), `Hiring: his code signs in as before and clears the mark (${si.status})`);
}

/* J.A.R.V.I.S.: the Peak sign-in lets him in (no pass from that); his password gives the pass; signing out drops it */
{
  const st = async c => { const r = await req('/a-e018bb82/api.php?action=state', c); let j = {}; try { j = JSON.parse(r.text); } catch {} return { r, j }; };
  for (const k of [...NO, 'jarvis']) { const { j } = await st(C[k]); ok(j.signedIn === false, `J.A.R.V.I.S.: ${k} is signed out`); }
  const m = await st(C.matthew); ok(m.j.signedIn === true && (CLI || (m.r.cookie('asst') && !m.r.cookie('jvown'))), 'J.A.R.V.I.S.: his Peak sign-in signs him in, with no pass from it');
  if (!CLI) {
  const asst = m.r.cookie('asst');
  const again = await st({ asst }); ok(again.j.signedIn === true && !again.r.cookie('jvown'), 'J.A.R.V.I.S.: that session works by itself, still no pass');
  const pw = await req('/a-e018bb82/api.php?action=signin', {}, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: JPASS }) });
  const a2 = pw.cookie('asst'); ok(pw.status === 200 && a2, 'J.A.R.V.I.S.: password sign-in as before');
  const s2 = await st({ asst: a2 }); const jv = s2.r.cookie('jvown');
  ok(s2.j.signedIn === true && /^[0-9a-f]{64}$/.test(jv || '') && s2.r.set.some(s => /^jvown=.*path=\//i.test(s)), 'J.A.R.V.I.S.: a password sign-in gets the pass (path /)');
  const d = await req('/docs-6c1f4e/', { jvown: jv }); ok(!/name="code"/.test(d.text), 'the new pass opens Documents');
  const p = await req('/posts-9f88b1/api/cal.php?action=me', { jvown: jv }); ok(p.status === 200, 'the new pass opens Posts');
  const o = await req('/a-e018bb82/api.php?action=signout', { asst: a2, jvown: jv }, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  ok(o.status === 200 && o.cookie('own_out_jarvis') === '1', 'J.A.R.V.I.S.: sign out leaves the mark');
  const d2 = await req('/docs-6c1f4e/', { jvown: jv }); ok(/name="code"/.test(d2.text), 'after signing out of J.A.R.V.I.S., its pass opens nothing');
  const back = await st({ ...C.matthew, own_out_jarvis: '1' }); ok(back.j.signedIn === false, 'J.A.R.V.I.S.: with the mark, the Peak sign-in does not sign him straight back in');
  const pass = JSON.parse(fs.readFileSync(path.join(R, 'assistant-private', 'data', 'owner-pass.json'), 'utf8'));
  ok(!pass[sha(jv)] && pass[sha(JV)], 'J.A.R.V.I.S.: only the signed-out pass was dropped');
  }
}

/* nothing wrote the anchors */
const desk = JSON.parse(fs.readFileSync(path.join(R, 'peak-desk-data', 'sessions.json'), 'utf8'));
ok(Object.keys(desk).length === 5 && desk[sha(T.matthew)].at === now - 3600, 'the Peak desk\'s sessions file is untouched');

if (php) php.kill();
fs.rmSync(R, { recursive: true, force: true });
console.log(`owner sign-in${CLI ? ' (command-line requests)' : ''}: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
