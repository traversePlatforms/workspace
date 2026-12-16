/* One Emails app per company (2026-12-09, Matthew: "one email app for each company. Rather than having the ability to switch between them
 * inside the app itself"): the four folders exactly as assemble.mjs builds them (public/lib.php OB_INSTANCES), each with its own sign-in data
 * and automations data, on a throwaway site served by php -S. Checks that no app shows, reads or changes another company's emails or
 * automation workspaces, whoever signs in, and that only Peak's app takes a Peak home screen handoff. Sends nothing.
 *   node assistant/outbox/tests/company-apps-test.mjs */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, randomBytes } from 'node:crypto';

const HERE = path.dirname(fileURLToPath(import.meta.url)); const REPO = path.resolve(HERE, '..', '..', '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
delete process.env.OUTBOX_INSTANCE;
const R = mkdtempSync(path.join(tmpdir(), 'emailapps-')); const PUB = path.join(R, 'public_html'); mkdirSync(PUB);
const as = spawnSync('node', [path.join(REPO, 'assistant', 'outbox', 'tools', 'assemble.mjs'), PUB], { encoding: 'utf8' }); ok(as.status === 0, 'assemble: ' + as.stderr);
const lib = readFileSync(path.join(REPO, 'assistant', 'outbox', 'public', 'lib.php'), 'utf8');
const APPS = {}; for (const m of lib.matchAll(/'([a-z0-9-]+)' => \['co' => '([a-z]+)', 'name' => '[^']*', 'data' => '([a-z0-9-]+)', 'auto' => '([a-z0-9-]*)', 'ws' => \[([^\]]*)\]/g)) APPS[m[2]] = { dir: m[1], data: m[3], auto: m[4], ws: m[5].replace(/'/g, '').split(',').map((s) => s.trim()).filter(Boolean) };
ok(Object.keys(APPS).sort().join() === 'peak,sixfold,surge,traverse', 'four company apps: ' + Object.keys(APPS).join());
ok(APPS.peak.dir === 'outbox-092b0f' && APPS.peak.data === 'outbox-data' && APPS.peak.auto === 'outbox-auto-data', 'Peak kept the original address and data (its live sender, crons and links)');
ok(existsSync(path.join(PUB, 'outbox-092b0f', 'peak', 'lib.php')) && !['sixfold', 'traverse', 'surge'].some((c) => existsSync(path.join(PUB, APPS[c].dir, 'peak'))), 'the Peak sender goes up only in Peak\'s app');
ok(!existsSync(path.join(PUB, APPS.surge.dir, 'auto')) && ['peak', 'sixfold', 'traverse'].every((c) => existsSync(path.join(PUB, APPS[c].dir, 'auto', 'api.php'))), 'automations in Peak, Sixfold and Traverse; Surge has none');
const env = { ...process.env, HOME: R }; delete env.OUTBOX_INSTANCE;
const CODE = { peak: 'PEAKCODE1234', sixfold: 'SIXFCODE1234', traverse: 'TRAVCODE1234', surge: 'SURGCODE1234' };
for (const [co, a] of Object.entries(APPS)) {
  ok(spawnSync('php', [path.join(PUB, a.dir, 'cli.php'), 'setcode'], { input: CODE[co], env }).status === 0, co + ': its own sign-in code set');
  if (!a.auto) continue;
  const init = spawnSync('php', [path.join(PUB, a.dir, 'auto', 'cli.php'), 'init'], { env, encoding: 'utf8' });
  ok(init.status === 0, co + ': automations init ' + init.stderr);
  for (const s of ['demo', 'peak', 'traverse', 'aeration365']) spawnSync('php', [path.join(PUB, a.dir, 'auto', 'cli.php'), 'seed', s], { env });
  const have = spawnSync('php', ['-r', 'require $argv[1]; echo implode(",", oaWsIds());', path.join(PUB, a.dir, 'auto', 'lib.php')], { env, encoding: 'utf8' }).stdout;
  ok(have === [...a.ws].sort().join(), co + ': seeding every workspace leaves only its own (' + have + ')');
}
ok(spawnSync('php', [path.join(PUB, APPS.peak.dir, 'cli.php'), 'addcode'], { input: 'CHECKCODE1234', env }).status === 0, 'a second code (Claude Check) added to Peak\'s app');
ok(spawnSync('php', [path.join(PUB, APPS.sixfold.dir, 'auto', 'cli.php'), 'ingest', 'peak', 'courtreserve'], { input: '{"people":[]}', env }).status !== 0, 'Sixfold\'s automations refuse a Peak ingest');
mkdirSync(path.join(R, 'peak-handoff')); const KEY = randomBytes(40).toString('hex'); spawnSync('sh', ['-c', 'printf %s "$K" > "$F"'], { env: { ...env, K: KEY, F: path.join(R, 'peak-handoff', 'handoff.key') } });
const handoff = (level = 'full', name = 'Pat Peak') => { const p = Buffer.from(JSON.stringify({ v: 1, app: 'emails', name, scope: 'peak', level, ...(level === 'view' ? { role: 'viewer' } : {}), iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, n: randomBytes(16).toString('hex') })).toString('base64url'); return p + '.' + createHmac('sha256', KEY).update('peak-handoff|' + p).digest('base64url'); };

const PORT = 23000 + Math.floor(Math.random() * 2000); const O = 'http://127.0.0.1:' + PORT;
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (let i = 0; i < 50; i++) { try { await fetch(O + '/'); break; } catch { await sleep(100); } }
  const jar = {};
  const call = async (co, file, action, body, who = co, q = '') => {
    const o = { headers: { cookie: Object.entries(jar[who] || {}).map(([k, v]) => k + '=' + v).join('; ') }, redirect: 'manual' };
    if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.headers['X-OB'] = '1'; o.headers['X-OA'] = '1'; o.body = JSON.stringify(body); }
    const r = await fetch(O + '/' + APPS[co].dir + '/' + file + '?action=' + action + q, o);
    for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) { const m = /^([a-z]+)=([a-f0-9]+)/.exec(c); if (m) (jar[who] = jar[who] || {})[m[1]] = m[2]; }
    let j = {}; try { j = JSON.parse(await r.text()); } catch {} j._status = r.status; return j;
  };
  for (const co of Object.keys(APPS)) {
    ok((await call(co, 'api.php', 'signin', { code: CODE[co] })).ok, co + ': Matthew signs in with its own code');
    const V = await call(co, 'api.php', 'state');
    const others = ['peak', 'sixfold', 'traverse', 'surge'].filter((x) => x !== co);
    ok(V.ok && V.company === co && others.every((x) => !(x in V)) && Object.keys(V.streams).join() === co && Object.keys(V.summary.sent).join() === co, co + ': the state is its own company only (' + Object.keys(V).join() + ')');
    for (const x of others) ok((await call(x, 'api.php', 'state', undefined, co))._status === 401, co + '\'s sign-in opens nothing in ' + x + '\'s app');
  }
  ok((await call('peak', 'api.php', 'signin', { code: 'CHECKCODE1234' }, 'chk')).ok && (await call('peak', 'api.php', 'state', undefined, 'chk')).company === 'peak', 'the second code signs in to Peak\'s app');
  ok((await call('sixfold', 'api.php', 'signin', { code: 'CHECKCODE1234' }, 'chk2'))._status === 401, 'and is not a code anywhere it was not added');
  /* 12 Dec 2026 (access review): the second code (Claude Check's, read only by design) presses nothing in the Peak sender, flips no
     automation switch, approves nothing, and is not the owner in the chat; Matthew's own code still does */
  {
    mkdirSync(path.join(R, 'peak-mail-data'), { recursive: true });   /* the Peak sender answers only with its data folder there */
    const pm = async (action, body, who) => { const r = await fetch(O + '/' + APPS.peak.dir + '/peak/api.php?action=' + action, { method: 'POST', headers: { cookie: Object.entries(jar[who] || {}).map(([k, v]) => k + '=' + v).join('; '), 'Content-Type': 'application/json', 'X-PM': '1' }, body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(await r.text()); } catch {} j._status = r.status; return j; };
    const bad = []; for (const [a, b] of [['start', { list: 'x' }], ['pause', { list: 'x' }], ['template', { list: 'x', subject: 's', body: 'b' }], ['settings', { s: { rate: 5 } }], ['connect', {}], ['disconnect', {}], ['unsuppress', { address: 'a@b.co' }], ['import', {}]]) { const r = await pm(a, b, 'chk'); if (r._status !== 403) bad.push(a + ':' + r._status); }
    ok(!bad.length, 'Peak sender: the second code is refused Start, Pause, the email, settings, Connect, Disconnect, un-suppress and import (' + bad.join() + ')');
    ok((await pm('pause', { list: 'nosuchlist' }, 'peak'))._status === 400, 'Peak sender: Matthew\'s own code still gets past that check (to "Which list?")');
    const me = await call('peak', 'auto/api.php', 'me', undefined, 'chk'); ok(me._status === 200 && me.me.name === 'Claude Check', 'automations: the second code is logged as Claude Check, not Matthew (' + (me.me && me.me.name) + ')');
    const cs = await call('peak', 'auto/api.php', 'state', undefined, 'chk', '&w=peak'); ok(cs.me && cs.me.can && !cs.me.can.approve && !cs.me.can.settings && !cs.me.can.sendswitch && !cs.me.can.pause, 'automations: the second code may not approve, pause or change settings or the send switch');
    ok((await call('peak', 'auto/api.php', 'sendswitch', { w: 'peak', on: false }, 'chk'))._status === 403 && (await call('peak', 'auto/api.php', 'wson', { w: 'peak', on: false }, 'chk'))._status === 403, 'automations: the second code is refused the send switch and the workspace switch');
    const ms = await call('peak', 'auto/api.php', 'state', undefined, 'peak', '&w=peak'); ok(ms.me && ms.me.name === 'Matthew Sharpe' && ms.me.can.settings && ms.me.can.sendswitch, 'automations: Matthew\'s own code keeps settings and the send switch');
    ok((await call('peak', 'api.php', 'jvlist', undefined, 'chk')).admin === false && (await call('peak', 'api.php', 'jvlist', undefined, 'peak')).admin === true, 'the chat: the second code sees only its own conversations; Matthew\'s code sees everyone\'s');
    ok((await call('peak', 'api.php', 'peakreturn', { to: 'old' }, 'chk'))._status === 403, 'Peak\'s Microsoft return switch: not for the second code');
    ok(spawnSync('php', [path.join(PUB, APPS.sixfold.dir, 'cli.php'), 'addcode'], { input: 'CHECKCODE5678', env }).status === 0 && (await call('sixfold', 'api.php', 'signin', { code: 'CHECKCODE5678' }, 'chk6')).ok, 'a second code on Sixfold\'s app signs in');
    ok((await call('sixfold', 'api.php', 'sxsave', { kind: 'aftercare', lines: {} }, 'chk6'))._status === 403 && (await call('sixfold', 'api.php', 'sxrestore', { kind: 'aftercare', v: '1' }, 'chk6'))._status === 403, 'Sixfold\'s Change the words: save and put back refused for the second code');
  }
  ok((await call('peak', 'api.php', 'sxwords'))._status === 404 && (await call('traverse', 'api.php', 'sxsave', { kind: 'aftercare', lines: {} }))._status === 404, 'Sixfold\'s Change the words answers 404 outside Sixfold\'s app');
  ok((await call('sixfold', 'api.php', 'peakreturn', { to: 'old' }))._status === 404, 'Peak\'s redirect switch answers 404 outside Peak\'s app');
  /* automations: each app's own workspaces, Matthew included */
  for (const co of ['peak', 'sixfold', 'traverse']) {
    const st = await call(co, 'auto/api.php', 'me');
    const ids = (st.workspaces || st.ws || []).map((w) => w.id || w).sort().join();
    ok(st._status === 200 && ids === [...APPS[co].ws].sort().join(), co + ': automations list only its own workspaces (' + ids + ')');
    for (const w of ['peak', 'aeration365', 'traverse', 'demo'].filter((w) => !APPS[co].ws.includes(w))) {
      const r = await call(co, 'auto/api.php', 'state', undefined, co, '&w=' + w); ok(!JSON.stringify(r).includes('"id":"' + w + '"'), co + ': workspace ' + w + ' is not there');
    }
  }
  /* the Peak home screen handoff: only Peak's app */
  const ho = async (co) => (await fetch(O + '/' + APPS[co].dir + '/auto/api.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff() }), redirect: 'manual' })).status;
  ok(await ho('sixfold') === 403 && await ho('traverse') === 403, 'Sixfold\'s and Traverse\'s automations refuse a Peak handoff');
  ok(await ho('peak') === 303, 'Peak\'s automations take it');
  ok((await fetch(O + '/' + APPS.surge.dir + '/auto/api.php?action=handoff', { method: 'POST' })).status === 404, 'Surge has no automations folder');
  /* J.A.R.V.I.S. (2026-12-09, Matthew: "Every application should have access to jarvis"): the chat in every Emails app. Matthew's sign-in in
     Outbox and in Automations; a Peak home viewer (ask mode) and editor (act mode) in Automations; one chat log beside public_html, each
     conversation seen only in its own company's app; jv.php emails look shows a writer their own workspaces, tool is refused */
  {
    const hoAs = async (who, level, name) => { const r = await fetch(O + '/outbox-092b0f/auto/api.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff(level, name) }), redirect: 'manual' });
      for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) { const m = /^([a-z]+)=([a-f0-9]+)/.exec(c); if (m) (jar[who] = jar[who] || {})[m[1]] = m[2]; } return r.status; };
    ok(await hoAs('vw', 'view', 'Vera Viewer') === 303 && await hoAs('ed', 'full', 'Eddie Editor') === 303, 'chat: a viewer and an editor come in from the Peak home');
    const log = () => readFileSync(path.join(R, 'emails-jarvis-data', 'help.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const v = await call('peak', 'auto/api.php', 'jvsend', { text: 'What does the birthday email say?' }, 'vw');
    const e = await call('peak', 'auto/api.php', 'jvsend', { text: 'Change the welcome subject line please' }, 'ed');
    const m = await call('sixfold', 'api.php', 'jvsend', { text: 'Matthew from Sixfold emails' }, 'sixfold');
    const rv = log().find((r) => r.id === (v.ticket || {}).id), re = log().find((r) => r.id === (e.ticket || {}).id), rm = log().find((r) => r.id === (m.ticket || {}).id);
    ok(v.ok && rv && rv.mode === 'ask' && rv.role === 'viewer' && rv.app === 'peak' && JSON.stringify(rv.scope) === '["peak"]', 'chat: the viewer writes, ask mode, Peak, its workspaces');
    ok(e.ok && re && re.mode === 'act' && re.role === 'editor' && re.app === 'peak', 'chat: the editor writes, act mode');
    ok(m.ok && rm && !rm.mode && rm.from === 'Matthew Sharpe' && rm.app === 'sixfold', 'chat: Matthew from Outbox itself (Sixfold\'s app), his own, no mode');
    const lv = await call('peak', 'auto/api.php', 'jvlist', undefined, 'vw'); ok(lv.ok && lv.admin === false && lv.tickets.map((t) => t.id).join() === v.ticket.id, 'chat: the viewer sees only its own conversation');
    const lp = await call('peak', 'api.php', 'jvlist', undefined, 'peak'); ok(lp.ok && lp.admin === true && [v.ticket.id, e.ticket.id].every((id) => lp.tickets.some((t) => t.id === id)) && !lp.tickets.some((t) => t.id === m.ticket.id), 'chat: Matthew in Peak\'s app sees Peak\'s conversations, never Sixfold\'s');
    const ls = await call('sixfold', 'api.php', 'jvlist', undefined, 'sixfold'); ok(ls.ok && ls.tickets.length === 1 && ls.tickets[0].id === m.ticket.id, 'chat: Sixfold\'s app sees only Sixfold\'s');
    ok((await call('peak', 'auto/api.php', 'jvsend', { id: e.ticket.id, text: 'into the editor\'s chat' }, 'vw'))._status === 404, 'chat: another person\'s conversation answers no such');
    ok((await call('peak', 'auto/api.php', 'state', undefined, 'vw', '&w=peak')).ok && (await call('peak', 'auto/api.php', 'pause', { w: 'peak', a: 'x', paused: true }, 'vw'))._status === 403, 'chat: the viewer is still view only for everything else');
    const JV = path.join(REPO, 'shared', 'jv-chat', 'jv.php');
    const jv = (args, input = '') => spawnSync('php', [JV, 'emails', ...args], { input, encoding: 'utf8', env: { ...env, JV_SITE: R, JV_LIB: path.join(PUB, 'outbox-092b0f', 'jv-lib.php'), JV_EMAILS_DIR: path.join(R, 'emails-jarvis-data'), JV_AUTO_LIB: path.join(PUB, 'outbox-092b0f', 'auto', 'lib.php') } });
    ok(jv(['count']).stdout.trim() === '3', 'jv.php emails count: three waiting');
    const n1 = JSON.parse(jv(['next']).stdout); ok(n1.id === v.ticket.id && n1.app === 'emails' && n1.mode === 'ask' && n1.in === 'peak', 'jv.php emails next: the oldest, with its mode and company');
    const lk = jv(['look', v.ticket.id]); let LJ = null; try { LJ = JSON.parse(lk.stdout); } catch {}
    ok(lk.status === 0 && LJ && LJ.company === 'peak' && LJ.workspaces.length === 1 && LJ.workspaces[0].id === 'peak' && LJ.workspaces[0].automations.length > 0, 'jv.php emails look: the viewer\'s Peak workspace and its automations' + (lk.status ? ' ' + lk.stdout + lk.stderr : ''));
    ok(LJ && !/Hot leads|"hot"|peak-mail|asMe/i.test(lk.stdout) && Object.keys(LJ).every((k) => !/send|stream|summary|lists/i.test(k)), 'jv.php emails look (a staff chat): automations only, nothing of Matthew\'s own sends (' + (LJ ? Object.keys(LJ).join() : '') + ')');
    /* the sign-in brief (14 Dec 2026, build jv-chips-brief): read only, from the sign-in's own workspaces; blanks in look for "What blanks still need filling?" */
    ok(LJ && LJ.workspaces[0].automations.every((a) => typeof a.blanks === 'number'), 'jv.php emails look: each automation says how many blanks are left');
    const bv = await call('peak', 'auto/api.php', 'jvbrief', undefined, 'vw'), be = await call('peak', 'auto/api.php', 'jvbrief', undefined, 'ed');
    ok(bv.ok && bv.lines.length === 0 && bv.tag === '', 'brief: a viewer is told nothing (it can neither fill nor approve)');
    const want = LJ ? LJ.workspaces[0].automations.filter((a) => ['Draft', 'Shadow', 'Awaiting approval'].includes(a.state)).reduce((n, a) => n + a.blanks, 0) : -1;
    const got = (/(\d+) blanks? still to fill in/.exec(be.lines.join(' ')) || [0, 0])[1] | 0;
    ok(be.ok && got === want && !/waiting for your approval/.test(be.lines.join(' ')) && be.lines.length <= 3, `brief: the editor hears the blanks left in its own workspace (${got} of ${want}), never approvals it cannot give`);
    ok((await call('peak', 'auto/api.php', 'jvbrief', {}, 'ed'))._status === 405, 'brief: GET only');
    ok(readFileSync(path.join(PUB, 'outbox-092b0f', 'auto', 'app.js'), 'utf8').includes("chips: ['What’s waiting for approval?', 'What blanks still need filling?'"), 'chips: the Emails page offers What’s waiting for approval? and What blanks still need filling?');
    const tl = jv(['tool', v.ticket.id, 'save'], '{}'); ok(tl.status === 3 && /view only/.test(tl.stdout), 'jv.php emails tool (viewer, ask mode): REFUSED');
    ok(jv(['reply', v.ticket.id, 'matthew'], 'Passed to Matthew.').status === 0, 'jv.php emails reply');
    const n2 = JSON.parse(jv(['next']).stdout); const t2 = jv(['tool', n2.id, 'save'], '{}');
    ok(n2.id === e.ticket.id && t2.status === 3 && /goes to Matthew/.test(t2.stdout), 'jv.php emails tool (editor, act mode): no act path into Automations yet, REFUSED: it goes to Matthew');
    ok(readFileSync(path.join(PUB, 'outbox-092b0f', 'index.php'), 'utf8').includes('<script src="jv-chat.js"></script>') && existsSync(path.join(PUB, 'emails-edef7a', 'jv-chat.js')) && readFileSync(path.join(PUB, 'outbox-092b0f', 'auto', 'app.js'), 'utf8').includes('JVChat.mount'), 'chat: every Emails app carries the chat (jv-chat.js, jv-lib.php), Outbox and Automations pages load it');
  }
  /* 16 Dec 2026 (Matthew: "no one should have access to my own personal automations", "besides you and i"): his own sends (the Hot leads
     list and every list sent as him) live only behind Outbox's own sign-in. Cammie, Nneka, Tyler, Scott and Brandon, from the Peak home at
     either level, get no Outbox session: Sending's state (his lists, queue, logs, header stats), the Peak sender's read and every press
     answer 401/403, the page carries no Sending tab, and a view-as header on Sending is refused. Matthew sees everything; Claude Check
     reads only (above) */
  {
    const PM = O + '/' + APPS.peak.dir + '/peak/api.php?action=';
    const ck = (who) => Object.entries(jar[who] || {}).map(([k, v]) => k + '=' + v).join('; ');
    for (const name of ['Cammie', 'Nneka', 'Tyler', 'Scott', 'Brandon']) for (const level of ['full', 'view']) {
      const who = 'st-' + name + level;
      const r = await fetch(O + '/' + APPS.peak.dir + '/auto/api.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff(level, name + ' Staff') }), redirect: 'manual' });
      for (const c of (r.headers.getSetCookie ? r.headers.getSetCookie() : [])) { const m = /^([a-z]+)=([a-f0-9]+)/.exec(c); if (m) (jar[who] = jar[who] || {})[m[1]] = m[2]; }
      const inAuto = (await call('peak', 'auto/api.php', 'state', undefined, who, '&w=peak')).ok === true;
      const st = await call('peak', 'api.php', 'state', undefined, who);
      const reads = []; for (const a of ['state', 'people&list=hot', 'preview&list=hot']) reads.push((await fetch(PM + a, { headers: { cookie: ck(who) } })).status);
      const presses = []; for (const [a, b] of [['start', { list: 'hot' }], ['pause', { list: 'hot' }], ['template', { list: 'hot', subject: 's', body: 'b' }], ['settings', { s: { rate: 5 } }]]) presses.push((await fetch(PM + a, { method: 'POST', headers: { cookie: ck(who), 'Content-Type': 'application/json', 'X-PM': '1' }, body: JSON.stringify(b) })).status);
      const page = await (await fetch(O + '/' + APPS.peak.dir + '/', { headers: { cookie: ck(who) } })).text();
      ok(r.status === 303 && inAuto && [401, 403].includes(st._status) && !st.streams && !st.summary && reads.every((s) => s === 401 || s === 403) && presses.every((s) => s === 401 || s === 403) && page.includes('data-ob="0"') && /data-r="sending" hidden/.test(page),
        `${name} (${level}): Automations opens; Matthew's sends do not (Sending state ${st._status}, sender reads ${reads.join('/')}, presses ${presses.join('/')}, no Sending tab)`);
    }
    const mv = await fetch(O + '/' + APPS.peak.dir + '/api.php?action=state', { headers: { cookie: ck('peak'), 'X-View-As': 'Cammie' } });
    ok(mv.status === 409, 'view-as: Sending is refused while viewing as someone else (' + mv.status + ')');
    const ms = await call('peak', 'api.php', 'state', undefined, 'peak'); const mp = await fetch(PM + 'state', { headers: { cookie: ck('peak') } });
    ok(ms.ok && ms.streams && ms.summary && mp.status !== 401 && mp.status !== 403, 'Matthew\'s own sign-in still sees Sending and the Peak sender (' + mp.status + ')');
  }
  /* 12 Dec 2026: one Emails page per company (Matthew: "merge the two"): Sending first, the automations tabs beside it where there are
     automations; the old auto/ address forwards to it; each page still shows only its own company */
  for (const co of Object.keys(APPS)) {
    const p = await fetch(O + '/' + APPS[co].dir + '/', { headers: { cookie: Object.entries(jar[co] || {}).map(([k, v]) => k + '=' + v).join('; ') } }); const t = await p.text();
    const tabs = [...t.matchAll(/data-r="([a-z]+)"(?![^>]*hidden)/g)].map((m) => m[1]).join();
    ok(p.status === 200 && tabs === (co === 'surge' ? 'sending' : 'sending,automations,approvals,blasts,results,status,settings') && t.includes('sending.js') && (co === 'surge') === !t.includes('auto/app.js') && existsSync(path.join(PUB, APPS[co].dir, 'app.css')), co + ': one Emails page, tabs ' + tabs);
    ok(new RegExp('<title>Dispatch · ' + { peak: 'Peak Pickleball', sixfold: 'Sixfold 365', traverse: 'Traverse', surge: 'Surge' }[co] + '</title>').test(t) && (t.match(/<header>/g) || []).length === 1, co + ': its own name in the one header');
    if (co === 'surge') continue;
    const fw = await (await fetch(O + '/' + APPS[co].dir + '/auto/?w=x')).text();
    ok(/location\.replace\("\.\.\/\?w=x" \+/.test(fw) && fw.includes("'#/automations'"), co + ': the old Automations address forwards to the one page, #/automations');
  }
  /* 13 Dec 2026 (Matthew: Emails how-tos for Peak, Sixfold and Surge; "Traverse doesn't need any"): each app links its own guide from its data
     folder (Surge's beside the page, it has no auto/), Traverse's never, even with a PDF there */
  for (const co of Object.keys(APPS)) writeFileSync(path.join(R, APPS[co].data, 'how-to-use.pdf'), '%PDF-1.4 ' + co + ' guide');
  for (const co of Object.keys(APPS)) {
    const ck = Object.entries(jar[co] || {}).map(([k, v]) => k + '=' + v).join('; ');
    const t = await (await fetch(O + '/' + APPS[co].dir + '/', { headers: { cookie: ck } })).text(); const m = /id="howto" href="([^"?]+)\?/.exec(t);
    if (co === 'traverse') { ok(!m && !/id="howto"/.test(t) && /Sending/.test(t), 'traverse: no How to use in its Emails app');
      ok((await fetch(O + '/' + APPS[co].dir + '/howto.php', { headers: { cookie: ck } })).status === 404, 'traverse: howto.php answers 404'); continue; }
    ok(m && m[1] === (co === 'surge' ? 'howto.php' : 'auto/howto.php'), co + ': How to use links ' + (m && m[1]));
    const g = m ? await fetch(O + '/' + APPS[co].dir + '/' + m[1], { headers: { cookie: ck } }) : null; const b = g ? await g.text() : '';
    ok(g && g.status === 200 && /pdf/.test(g.headers.get('content-type') || '') && b.includes(co + ' guide'), co + ': the link opens its own guide');
    ok(m && (await fetch(O + '/' + APPS[co].dir + '/' + m[1])).status === 401, co + ': the guide needs a sign-in');
  }
  const signedOut = await (await fetch(O + '/emails-e0c051/')).text();
  ok(/data-r="sending" hidden/.test(signedOut) && signedOut.includes('data-ob="0"'), 'signed out: no Sending tab until Outbox\'s own sign-in');
} finally { srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed  (throwaway site: ${R})`);
process.exit(fail ? 1 : 0);
