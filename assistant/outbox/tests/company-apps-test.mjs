/* One Emails app per company (2026-12-09, Matthew: "one email app for each company. Rather than having the ability to switch between them
 * inside the app itself"): the four folders exactly as assemble.mjs builds them (public/lib.php OB_INSTANCES), each with its own sign-in data
 * and automations data, on a throwaway site served by php -S. Checks that no app shows, reads or changes another company's emails or
 * automation workspaces, whoever signs in, and that only Peak's app takes a Peak home screen handoff. Sends nothing.
 *   node assistant/outbox/tests/company-apps-test.mjs */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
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
const handoff = () => { const p = Buffer.from(JSON.stringify({ v: 1, app: 'emails', name: 'Pat Peak', scope: 'peak', level: 'full', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, n: randomBytes(16).toString('hex') })).toString('base64url'); return p + '.' + createHmac('sha256', KEY).update('peak-handoff|' + p).digest('base64url'); };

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
} finally { srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed  (throwaway site: ${R})`);
process.exit(fail ? 1 : 0);
