/* Hiring desk tests (phase 1, 2026-12-07). Each run makes a throwaway data folder in Temp, starts its own PHP server on the app folder
   (HIRE_DATA = that folder; 4 workers so two bookings can really arrive at once) and deletes it all at the end. Never touches live data.
   Every applicant here is invented (Test Applicant N, 555-01xx numbers, example.com). The job-board emails are our own made-up samples in
   the general shape of those boards' notices, not copies of real ones.
     node matthew/hiring-system/tests/hiring-test.mjs            the API, the apply page, the CLI, the page's script
     node matthew/hiring-system/tests/hiring-test.mjs --page dist the same, with the minified page checked too */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import http from 'node:http';
import { createHash } from 'node:crypto';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), APP = join(ROOT, 'app'), REPO = join(ROOT, '..', '..');
const D = mkdtempSync(join(tmpdir(), 'hiring-')), DATA = join(D, 'data'), AIKEY = join(D, 'private', 'ai.key');
let pass = 0, fail = 0; const fails = [];
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; fails.push(name + (extra ? ' :: ' + extra : '')); console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); } };
const section = (s) => console.log('- ' + s);

/* an AI stand-in (the read is off unless its setting and key are both there) */
let aiCalls = 0;
const ai = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { aiCalls++; const j = JSON.parse(b || '{}');
  res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ stop_reason: 'end_turn', model: j.model, content: [{ type: 'text', text: JSON.stringify({ work: [{ role: 'Canvasser', company: 'Example Co', years: '2024-2026' }], skills: ['talking to people'], sales: true, city: 'Englewood' }) }] })); }); });
await new Promise((r) => ai.listen(0, '127.0.0.1', r));
const env = { ...process.env, HIRE_DATA: DATA, HIRE_NO_PDFTOTEXT: '1', HIRE_AI_KEY: AIKEY, HIRE_AI_URL: `http://127.0.0.1:${ai.address().port}/v1/messages`, PHP_CLI_SERVER_WORKERS: '4' };
const php = (args, input) => execFileSync('php', args, { env, input, cwd: join(APP, 'api') }).toString();
/* direct SQL for set-up the screens can't do (moving an interview into the past, a fixed report fixture) */
const sql = (s, ...a) => JSON.parse(php(['-r', `require 'lib.php'; $r = q($argv[1], json_decode($argv[2], true)); echo json_encode(stripos(trim($argv[1]), 'select') === 0 ? $r->fetchAll() : ['n' => $r->rowCount()]);`, s, JSON.stringify(a)]));

/* set up: the first location and the owner (the code from here, never printed) */
section('command line');
ok(/location 1 made with 5 rounds/.test(php(['hire.php', 'init'])), 'init makes Surge – Englewood with 5 rounds (10 Dec: a Final round)');
ok(/already set up/.test(php(['hire.php', 'init'])), 'init runs once');
const OWNER = { email: 'owner@example.com', code: String(10000000 + Math.floor(Math.random() * 89999999)) };
const o = php(['hire.php', 'owner', 'Test Owner', OWNER.email, '--code-stdin'], OWNER.code);
ok(/owner saved \(code not shown\)/.test(o) && !o.includes(OWNER.code), 'owner saved, code not printed');
const chk = JSON.parse(php(['hire.php', 'check']));
ok(chk.applicants === 0 && chk.owners === 1 && chk.emailSend === false && chk.aiOn === false, 'check: no applicants, email off, AI off');

const port = 18000 + Math.floor(Math.random() * 2000), BASE = `http://127.0.0.1:${port}/`;
const srv = spawn('php', ['-d', 'upload_max_filesize=12M', '-d', 'post_max_size=16M', '-S', `127.0.0.1:${port}`, '-t', APP], { env, stdio: ['ignore', 'ignore', 'pipe'] });
let srvErr = ''; srv.stderr.on('data', (d) => { const s = d.toString(); if (/PHP (Fatal|Warning|Notice|Deprecated)/.test(s)) srvErr += s; });
for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'api/hire.php?action=me'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

function client() {
  let cookie = '';
  const call = async (action, params = {}, body, raw = false) => {
    const u = new URL('api/hire.php', BASE); u.searchParams.set('action', action);
    let opt = { headers: { cookie } };
    if (body !== undefined) { const form = body instanceof FormData; opt = { method: 'POST', headers: { cookie, 'X-Hire': '1', ...(form ? {} : { 'Content-Type': 'application/json' }) }, body: form ? body : JSON.stringify(body) }; }
    else for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
    const r = await fetch(u, opt); const sc = r.headers.get('set-cookie'); if (sc) { const m = sc.match(/hiredesk=([^;]*)/); if (m) cookie = m[1] ? 'hiredesk=' + m[1] : ''; }
    if (raw) return r;
    const j = await r.json().catch(() => ({ ok: false, error: 'not json' })); j.status = r.status; return j;
  };
  return { call, get: (a, p) => call(a, p), post: (a, b) => call(a, {}, b), raw: (a, p, b) => call(a, p, b, true), get cookie() { return cookie; } };
}
const own = client();

section('sign-in and roles');
ok((await own.get('me')).status === 401, 'signed out answers 401');
ok((await own.post('signin', { email: OWNER.email, code: '00000000' })).status === 401, 'wrong code refused');
const noHdr = await fetch(BASE + 'api/hire.php?action=signin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: OWNER.email, code: OWNER.code }) });
ok(noHdr.status === 400, 'a POST without X-Hire is refused');
const si = await own.raw('signin', {}, { email: OWNER.email, code: OWNER.code });
const sc = si.headers.get('set-cookie') || '';
ok(si.status === 200 && /HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc) && /path=\/;/i.test(sc), 'owner signs in; cookie HttpOnly, SameSite=Lax', sc);
const me = await own.get('me');
ok(me.ok && me.owner && me.locations.length === 1 && me.locations[0].name === 'Surge – Englewood', 'owner sees Surge – Englewood');
const L1 = me.locations[0].id;
const loc1 = (await own.get('loc', { loc: L1 })).loc;
ok(loc1.rounds.map((r) => r.name).join('|') === '1st interview|2nd interview|Final round|Orientation|First day', 'default rounds (10 Dec: Final round; Training is Orientation)');
ok(loc1.settings.sources.slice(0, 4).join('|') === 'Indeed|Facebook ads|ZipRecruiter|Instagram ads', 'default sources start Indeed, Facebook ads, ZipRecruiter, Instagram ads');
ok(loc1.settings.email.send === false, 'email.send is false');
/* office ZIP and times, so booking and distance work */
ok((await own.post('locsave', { loc: L1, settings: { zip: '80112', phone: '303-555-0100', address: '100 Test Street, Englewood', email: { send: true } } })).ok, 'location settings saved');
ok((await own.get('loc', { loc: L1 })).loc.settings.email.send === false, 'email.send stays false even when asked for true');
const R = loc1.rounds; const slots7 = (cap, start = '10:00') => [1, 2, 3, 4, 5, 6, 7].map((dow) => ({ dow, start, len: 60, cap }));
ok((await own.post('roundsave', { loc: L1, rounds: [
  { id: R[0].id, name: R[0].name, cfg: { slots: [...slots7(2, '10:00'), ...slots7(1, '15:00')], who: 'Test Interviewer', where: '', closed: [] } },
  { id: R[1].id, name: R[1].name, cfg: { slots: slots7(5, '11:00'), who: '', where: '', closed: [] } },
  { id: R[2].id, name: R[2].name, cfg: { slots: slots7(5, '09:00'), who: '', where: '', closed: [] } },
  { id: R[3].id, name: R[3].name, cfg: { slots: slots7(5, '08:00'), who: '', where: '', closed: [] } }] })).ok, 'rounds and weekly slots saved');
ok((await own.post('roundsave', { loc: L1, rounds: [{ id: R[0].id, name: 'x', cfg: { slots: [{ dow: 9, start: 'noon' }] } }] })).status === 400, 'a bad slot is refused');
/* a second location (owner only) and a team */
const L2 = (await own.post('loccreate', { name: 'Test Location Two', tz: 'America/Chicago' })).id;
ok(L2 > L1, 'owner adds a second location');
const caller = await own.post('personsave', { loc: L1, name: 'Test Caller', email: 'caller@example.com', roles: ['caller'] });
const intv = await own.post('personsave', { loc: L1, name: 'Test Interviewer', email: 'interviewer@example.com', roles: ['interviewer'] });
const adm2 = await own.post('personsave', { loc: L2, name: 'Test Admin Two', email: 'admin2@example.com', roles: ['admin'] });
ok(/^\d{8}$/.test(caller.code || '') && /^\d{8}$/.test(intv.code || '') && /^\d{8}$/.test(adm2.code || ''), 'new people get an 8-digit code once');
/* 12 Dec 2026 (access review): an admin may not add someone named as Matthew, a "Claude..." or J.A.R.V.I.S., or a second person with a team member's name */
{ const a2c = client(); await a2c.post('signin', { email: 'admin2@example.com', code: adm2.code }); const bad = [];
  for (const n of ['Matthew Sharpe', '  matthew   SHARPE ', 'Claude', 'Claude Check', 'claude bot', 'J.A.R.V.I.S.', 'Jarvis', 'Test Admin Two', 'test  admin two']) { const r = await a2c.post('personsave', { loc: L2, name: n, email: 'x' + bad.length + Math.random().toString(36).slice(2, 7) + '@example.com', roles: ['caller'] }); if (r.status !== 400 || r.code) bad.push(n); }
  ok(!bad.length, 'personsave refuses Matthew\'s name, Claude..., J.A.R.V.I.S. and a duplicate name on the location, case and spaces ignored (' + bad.join('|') + ')');
}
const cl = client(), iv = client(), a2 = client();
ok((await cl.post('signin', { email: 'caller@example.com', code: caller.code })).ok, 'caller signs in');
ok((await iv.post('signin', { email: 'interviewer@example.com', code: intv.code })).ok, 'interviewer signs in');
ok((await a2.post('signin', { email: 'admin2@example.com', code: adm2.code })).ok, 'location-two admin signs in');
const clMe = await cl.get('me');
ok(clMe.locations.length === 1 && clMe.locations[0].id === L1, 'a caller sees only their location');
ok((await cl.post('locsave', { loc: L1, settings: { phone: '1' } })).status === 403, 'a caller cannot save settings (admin)');
ok((await cl.get('team', { loc: L1 })).status === 403, 'a caller cannot open the team (admin)');
ok((await cl.get('report', { loc: L1, kind: 'show' })).status === 403, 'a caller cannot open reports (admin)');
ok((await cl.get('list', { loc: L2 })).status === 403, 'a caller cannot list another location');
ok((await a2.get('list', { loc: L1 })).status === 403, 'an admin of location two cannot see location one');
ok((await a2.post('loccreate', { name: 'Nope' })).status === 403, 'only the owner adds a location');
ok((await a2.post('codereset', { loc: L2, id: me.id || 1 })).status === 403, 'an admin cannot reset the owner\'s code');

section('J.A.R.V.I.S. (9 Dec: the chat in every app)');
{ /* Matthew 9 Dec 2026: "Every application should have access to jarvis". Everyone but the owner is ASK mode: J.A.R.V.I.S. answers and
     passes changes to Matthew; jv.php hire look shows counts only; tool is refused */
  const cj = await cl.post('jvsend', { text: 'How do I book a second interview?', ctx: { screen: 'process' } });
  const oj = await own.post('jvsend', { text: 'Owner question' });
  const rows = readFileSync(join(DATA, 'jarvis', 'help.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const rc = rows.find((r) => r.id === (cj.ticket || {}).id), ro = rows.find((r) => r.id === (oj.ticket || {}).id);
  ok(cj.ok && rc && rc.mode === 'ask' && rc.from === 'Test Caller' && rc.role === 'caller' && /^\d+$/.test(rc.acct || ''), 'chat: the caller writes, ask mode, its person id on the row', JSON.stringify(rc));
  ok(oj.ok && ro && !ro.mode && ro.from === 'Matthew Sharpe', 'chat: the owner writes as Matthew, his own treatment (no mode)');
  ok((await cl.get('jvlist')).tickets.map((t) => t.id).join() === cj.ticket.id && (await own.get('jvlist')).tickets.length === 2 && (await own.get('jvlist')).admin === true, 'chat: the caller sees its own, the owner sees everyone\'s');
  ok((await iv.post('jvsend', { id: cj.ticket.id, text: 'into the caller\'s chat' })).status === 404, 'chat: another person\'s conversation answers no such');
  const JV = join(APP, '..', '..', '..', 'shared', 'jv-chat', 'jv.php');
  const jv = (args, input = '') => { try { return { code: 0, out: execFileSync('php', [JV, 'hire', ...args], { input, env: { ...env, JV_LIB: join(APP, '..', '..', '..', 'shared', 'jv-chat', 'jv-lib.php'), JV_HIRE_DIR: join(DATA, 'jarvis'), JV_HIRE_LIB: join(APP, 'api', 'lib.php') } }).toString() }; } catch (e) { return { code: e.status, out: String(e.stdout) }; } };
  ok(jv(['count']).out.trim() === '2', 'jv.php hire count: two waiting');
  const nx = JSON.parse(jv(['next']).out); ok(nx.id === cj.ticket.id && nx.app === 'hire' && nx.mode === 'ask', 'jv.php hire next: the caller\'s, ask mode');
  const lk = jv(['look', cj.ticket.id]); let LJ = null; try { LJ = JSON.parse(lk.out); } catch {}
  ok(lk.code === 0 && LJ && LJ.person === 'Test Caller' && LJ.locations.length === 1 && LJ.locations[0].roles.join() === 'caller' && !/@example/.test(lk.out), 'jv.php hire look: the caller\'s location, roles and counts only (no names, no emails)', lk.out.slice(0, 300));
  const tl = jv(['tool', cj.ticket.id, 'add'], '{}'); ok(tl.code === 3 && /view only/.test(tl.out), 'jv.php hire tool: REFUSED (ask mode)');
  ok(jv(['reply', cj.ticket.id, 'answered'], 'Open the applicant, then Book next round.').code === 0 && (await cl.get('jvlist')).tickets[0].status === 'answered', 'jv.php hire reply: the caller sees the answer');
  ok((await cl.post('jvclose', { id: cj.ticket.id })).ok && (await own.post('jvclose', { id: oj.ticket.id })).ok, 'chat: Clear closes each');
}

section('intake by hand and the duplicate check');
const add = (c, f, extra = {}) => c.post('add', { loc: L1, source: 'Walk-in', job: 'Sales representative', ...f, ...extra });
const A1 = await add(cl, { name: 'Test Applicant 1', phone: '(303) 555-0101', email: 'test.applicant1@example.com', zip: '80110' });
ok(A1.saved && A1.id, 'hand entry saved');
{ /* J.A.R.V.I.S.'s sign-in brief (14 Dec 2026, build jv-chips-brief): counts only, from the person's own locations and roles */
  const nNew = (r) => +((/(\d+) new applicants? to process/.exec((r.lines || []).join(' ')) || [0, 0])[1]);
  const c0 = await cl.get('jvbrief'), x0 = await a2.get('jvbrief');
  const B2 = await a2.post('add', { loc: L2, source: 'Walk-in', job: 'Sales representative', name: 'Brief Applicant Two', phone: '(303) 555-0177' });
  const c1 = await cl.get('jvbrief'), x1 = await a2.get('jvbrief'), i1 = await iv.get('jvbrief');
  ok(c0.ok && nNew(c0) >= 1 && c0.lines.length <= 3 && typeof c0.tag === 'string' && c0.tag.length > 3, 'brief: the caller hears of the new applicant at its own location: ' + (c0.lines || []).join(' | '));
  ok(B2.saved && nNew(c1) === nNew(c0) && nNew(x1) === nNew(x0) + 1, `brief: an applicant at location two counts for its admin (${nNew(x0)} -> ${nNew(x1)}), never for location one's caller (${nNew(c0)} -> ${nNew(c1)})`);
  ok(![c1, x1, i1].some((r) => /Brief Applicant|Test Applicant|@example|555-01/.test(JSON.stringify(r))), 'brief: counts only, never an applicant\'s name or details');
  ok(i1.ok && !/to process|Call Hub/.test((i1.lines || []).join(' ')), 'brief: an interviewer is not told about processing or calling (not its work)');
  ok((await cl.post('jvbrief', {})).status === 405, 'brief: GET only');
  const pg = readFileSync(join(APP, 'index.html'), 'utf8'); ok(pg.includes("brief: 'jvbrief'") && pg.includes("'Where do things stand?', 'How does the Call Hub work?', 'How do I book an interview?'") && pg.includes('jv-chat.js?v=20261215m'), 'chips: the Hiring desk offers its quick buttons and the brief, and loads the new chat');
}
ok((await cl.get('applicant', { id: A1.id })).a.phone === '+13035550101', 'phone normalised to E.164');
const d1 = await add(cl, { name: 'Someone Else', phone: '303.555.0101' });
ok(!d1.saved && d1.dup?.[0]?.id === A1.id && d1.dup[0].why.includes('same phone'), 'same phone is caught before saving');
const d2 = await add(cl, { name: 'Other Name', email: 'TEST.APPLICANT1@example.com' });
ok(!d2.saved && d2.dup[0].why.includes('same email'), 'same email is caught');
const d3 = await add(cl, { name: 'test applicant 1' });
ok(!d3.saved && d3.dup[0].why.some((w) => /same name and job within 90 days/.test(w)), 'same name + job within 90 days is caught');
const dm = await add(cl, { name: 'Test Applicant 1', phone: '3035550101', city: 'Englewood' }, { dupChoice: 'merge' });
ok(dm.saved && dm.merged && dm.id === A1.id, 'Merge adds to the old record');
const A1d = (await cl.get('applicant', { id: A1.id })).a;
ok(A1d.history.some((h) => h.kind === 'applied again') && A1d.city === 'Englewood', 'merge: history row and blank fields filled');
const dk = await add(cl, { name: 'Test Applicant 1b', phone: '3035550101' }, { dupChoice: 'keep' });
ok(dk.saved && dk.id !== A1.id && dk.keptBoth, 'Keep both makes a second record');
const ds = await add(cl, { name: 'Test Applicant 1c', phone: '3035550101' }, { dupChoice: 'skip' });
ok(!ds.saved && ds.skipped, 'Skip saves nothing');
ok((await add(cl, { name: '' , phone: '', email: '' })).saved === false, 'nothing to save without a name, phone or email');
ok((await iv.post('add', { loc: L1, name: 'Test X', phone: '3035550199' })).status === 403, 'an interviewer cannot enter applicants');
/* settings: the duplicate check's fields */
await own.post('locsave', { loc: L1, settings: { dup: { phone: false, email: true, namejob: true, days: 90 } } });
ok((await add(cl, { name: 'Test Phone Only', phone: '3035550101' }, {})).saved === true, 'with phone switched off, a same-phone entry saves');
await own.post('locsave', { loc: L1, settings: { dup: { phone: true, email: true, namejob: true, days: 90 } } });

section('apply page');
const ap = (q = '') => new URL('apply/' + q, BASE);
/* 12 Dec 2026 (access review): the apply page is closed until an admin opens it (SPEC: not live until Matthew's go) */
{ const c0 = await (await fetch(ap('?l=surge-englewood'))).text(); ok(/not taking applications here right now/.test(c0) && !/<form/i.test(c0), 'a new location\'s apply page is closed by default');
  ok((await own.get('loc', { loc: L1 })).loc.settings.apply.open === false, 'and its setting says closed');
  ok((await own.post('locsave', { loc: L1, settings: { apply: { open: true } } })).ok, 'the owner opens it (for the tests below)'); }
const g1 = await fetch(ap('?l=surge-englewood')); const gh = await g1.text();
ok(g1.status === 200 && /Apply to Surge – Englewood/.test(gh) && /noindex/.test(gh) && !/criminal|felony|convicted/i.test(gh), 'the apply page loads; no criminal-history question');
ok((await fetch(ap('?l=nowhere'))).status === 404, 'an unknown location is 404');
const before = (await own.get('list', { loc: L1, status: 'new' })).rows.length;
const applyPost = async (f, file) => { const fd = new FormData(); for (const [k, v] of Object.entries(f)) fd.append(k, v); if (file) fd.append('resume', new Blob([file.data]), file.name); const r = await fetch(ap('?l=surge-englewood&s=Test%20Ad'), { method: 'POST', body: fd }); return { status: r.status, text: await r.text() }; };
let r1 = await applyPost({ name: 'Test Applicant 2', phone: '303-555-0102', email: '', job: 'Sales representative', heard: 'Indeed', zip: '80112', consent: '1' });
ok(/Thank you/.test(r1.text), 'a good application is thanked');
const listNew = (await own.get('list', { loc: L1, status: 'new' })).rows;
const A2 = listNew.find((x) => x.name === 'Test Applicant 2');
ok(listNew.length === before + 1 && A2 && A2.source === 'Apply page' && /Heard: Indeed · Ad: Test Ad/.test(A2.source_detail), 'it lands in New, source Apply page, detail kept');
ok(/Thank you/.test((await applyPost({ name: 'Robot', phone: '3035550177', consent: '1', website: 'http://spam.example.com' })).text) && !(await own.get('list', { loc: L1, q: 'Robot' })).rows.length, 'the honeypot is thanked and nothing saved');
ok(/phone number or an email/.test((await applyPost({ name: 'Test No Contact', consent: '1' })).text), 'phone or email required');
ok(/tick the box/.test((await applyPost({ name: 'Test No Consent', phone: '3035550178' })).text), 'consent required');
ok(/not a real PDF/.test((await applyPost({ name: 'Test Bad File', phone: '3035550179', consent: '1' }, { name: 'resume.pdf', data: 'just text' })).text), 'a file that is not really a PDF is refused');
ok(/Only PDF, DOC or DOCX/.test((await applyPost({ name: 'Test Exe', phone: '3035550180', consent: '1' }, { name: 'resume.exe', data: 'MZ' })).text), 'other file types are refused');
ok(/Files up to 10 MB|did not upload|up to 10 MB/.test((await applyPost({ name: 'Test Big', phone: '3035550181', consent: '1' }, { name: 'big.pdf', data: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(10.5 * 1024 * 1024, 32)]) })).text), 'a file over 10 MB is refused');

/* PDF, DOCX made here (invented resumes) */
function makePdf(lines) {
  const content = 'BT /F1 12 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const z = deflateSync(Buffer.from(content));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>'];
  let out = Buffer.from('%PDF-1.4\n'); const parts = [out];
  objs.forEach((o, i) => parts.push(Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`)));
  parts.push(Buffer.from(`4 0 obj\n<< /Length ${z.length} /Filter /FlateDecode >>\nstream\n`), z, Buffer.from('\nendstream\nendobj\n'), Buffer.from('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'));
  return Buffer.concat(parts);
}
function makeZip(files) {   /* a stored (uncompressed) zip */
  const loc = [], cen = []; let off = 0;
  for (const [name, str] of Object.entries(files)) { const data = Buffer.from(str), nb = Buffer.from(name), c = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(c, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    loc.push(h, nb, data); const ce = Buffer.alloc(46); ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); ce.writeUInt32LE(c, 16); ce.writeUInt32LE(data.length, 20); ce.writeUInt32LE(data.length, 24); ce.writeUInt16LE(nb.length, 28); ce.writeUInt32LE(off, 42); cen.push(ce, nb); off += 30 + nb.length + data.length; }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(cen.length / 2, 8); e.writeUInt16LE(cen.length / 2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cd, e]);
}
const docx = (lines) => makeZip({ '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>', 'word/document.xml': '<?xml version="1.0"?><w:document xmlns:w="x"><w:body>' + lines.map((l) => `<w:p><w:r><w:t>${l}</w:t></w:r></w:p>`).join('') + '</w:body></w:document>' });
const pdf3 = makePdf(['Test Applicant Three', 'test.three@example.com | (720) 555-0103', 'Littleton, CO 80120', 'Experience: Door-to-door canvasser']);
r1 = await applyPost({ name: 'Test Applicant 4', email: 'test.four@example.com', consent: '1', zip: '80110' }, { name: 'four.pdf', data: makePdf(['Test Applicant 4', 'test.four.other@example.com', '303-555-0104']) });
ok(/Thank you/.test(r1.text), 'an application with a PDF resume');
const A4 = (await own.get('list', { loc: L1, q: 'Test Applicant 4' })).rows[0];
const A4d = (await own.get('applicant', { id: A4.id })).a;
ok(A4d.files.length === 1 && /test\.four\.other@example\.com/.test(A4d.files[0].text), 'our own PDF reader got the text (no pdftotext)', JSON.stringify(A4d.files[0]?.text));
ok(A4d.resumeEmail === 'test.four.other@example.com' && A4d.email === 'test.four@example.com', 'the resume\'s different email is shown beside the application\'s');
ok(A4d.miles !== null && A4d.miles > 3 && A4d.miles < 15, 'distance to the office from the ZIP table', String(A4d.miles));
ok(A4d.read === undefined && !/\bAI\b/.test(JSON.stringify(A4d)), 'no AI fields reach the page (phase 1: no AI in the screens)');
const pk = await own.post('pick', { id: A4.id, which: 'email' });
ok(pk.a.email === 'test.four.other@example.com' && !pk.a.resumeEmail && pk.a.history.some((h) => h.kind === 'picked email'), 'Use the resume\'s email');
for (let i = 0; i < 3; i++) await applyPost({ name: 'Test Rate ' + i, phone: '30355502' + (10 + i), consent: '1' });
const r6 = await applyPost({ name: 'Test Rate 9', phone: '3035550299', consent: '1' });
ok(r6.status === 429 && /Too many applications/.test(r6.text), 'the 6th application in an hour from one address is refused', String(r6.status));
sql("DELETE FROM tries WHERE k LIKE 'apply:%'");

section('resume upload (one applicant per file)');
{ const fd = new FormData(); fd.append('loc', L1); fd.append('job', 'Sales representative'); fd.append('source', 'Indeed'); fd.append('dupChoice', 'merge');
  fd.append('files[]', new Blob([pdf3]), 'three.pdf'); fd.append('files[]', new Blob([docx(['Test Applicant Five', 'test.five@example.com', '720-555-0105', 'Aurora, CO 80012'])]), 'five.docx');
  fd.append('files[]', new Blob(['hello']), 'notes.txt');
  const r = await cl.call('resumes', {}, fd);
  ok(r.ok && r.results.length === 3 && r.results[0].saved && r.results[1].saved && /Only PDF/.test(r.results[2].error), 'two resumes in, the .txt refused');
  const a3 = (await cl.get('applicant', { id: r.results[0].id })).a, a5 = (await cl.get('applicant', { id: r.results[1].id })).a;
  ok(a3.name === 'Test Applicant Three' && a3.email === 'test.three@example.com' && a3.phone === '+17205550103' && a3.zip === '80120' && a3.city === 'Littleton', 'PDF resume read: name, email, phone, city, ZIP', JSON.stringify([a3.name, a3.email, a3.phone, a3.city, a3.zip]));
  ok(a5.name === 'Test Applicant Five' && a5.email === 'test.five@example.com' && a5.zip === '80012', 'DOCX resume read', JSON.stringify([a5.name, a5.email, a5.zip]));
  const again = new FormData(); again.append('loc', L1); again.append('dupChoice', 'merge'); again.append('files[]', new Blob([pdf3]), 'three-again.pdf');
  const r2 = await cl.call('resumes', {}, again); ok(r2.results[0].merged && r2.results[0].id === a3.id, 'the same resume again merges into the first');
  const dl = await cl.raw('file', { fid: a3.files[0].id }); ok(dl.status === 200 && /attachment/.test(dl.headers.get('content-disposition') || ''), 'the resume downloads for a signed-in person');
  ok((await a2.raw('file', { fid: a3.files[0].id })).status === 403, 'not for someone outside the location');
}

section('job-board emails');
const eml = (o) => `From: ${o.from}\r\nTo: hiring-inbox@example.com\r\nSubject: ${o.subject}\r\n${o.replyTo ? 'Reply-To: ' + o.replyTo + '\r\n' : ''}MIME-Version: 1.0\r\nContent-Type: ${o.ct || 'text/plain; charset=utf-8'}\r\n${o.cte ? 'Content-Transfer-Encoding: ' + o.cte + '\r\n' : ''}\r\n${o.body}`;
const indeed = eml({ from: 'Indeed <alerts@indeed.example.com>', subject: 'New application: Sales representative - Test Applicant Six', replyTo: 'test.six@example.com',
  body: 'Test Applicant Six applied to your job Sales representative in Englewood, CO.\r\nPhone: 303-555-0106\r\nLocation: Englewood, CO 80110\r\n\r\nView the application on the employer dashboard.' });
const zr = eml({ from: '"ZipRecruiter" <notices@ziprecruiter.example.com>', subject: 'Test Applicant Seven applied to Sales representative', ct: 'multipart/alternative; boundary="b1"',
  body: '--b1\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<html><body><p>New candidate</p><table><tr><td>Name:</td><td>Test Applicant Seven</td></tr><tr><td>Email:</td><td>test.seven@example.com</td></tr><tr><td>Phone:</td><td>(720) 555-01=\r\n07</td></tr></table></body></html>\r\n--b1--\r\n' });
const nophone = eml({ from: 'Some Board <jobs@board.example.com>', subject: 'You have a new applicant', body: 'Someone applied. Log in to see more.' });
const t1 = await own.post('mailtest', { loc: L1, raw: indeed });
ok(t1.parsed.fields.name === 'Test Applicant Six' && t1.parsed.fields.job === 'Sales representative' && t1.parsed.fields.phone === '+13035550106' && t1.parsed.fields.email === 'test.six@example.com' && t1.parsed.fields.source === 'Indeed' && t1.parsed.fields.zip === '80110', 'Indeed-shaped email parsed', JSON.stringify(t1.parsed.fields));
const t2 = await own.post('mailtest', { loc: L1, raw: zr });
ok(t2.parsed.fields.name === 'Test Applicant Seven' && t2.parsed.fields.email === 'test.seven@example.com' && t2.parsed.fields.phone === '+17205550107' && t2.parsed.fields.source === 'ZipRecruiter', 'ZipRecruiter-shaped HTML, quoted-printable email parsed', JSON.stringify(t2.parsed.fields));
ok((await own.get('list', { loc: L1, q: 'Test Applicant Six' })).rows.length === 0, 'Test reads only, saves nothing');
const m1 = await own.post('mailin', { loc: L1, raw: indeed });
ok(m1.result === 'done' && m1.id, 'Take it in: applicant made');
const m3 = await own.post('mailin', { loc: L1, raw: nophone });
ok(m3.result === 'needs fix' && m3.parsed.missing.length === 2, 'an email missing fields waits for a fix');
ok((await cl.post('mailin', { loc: L1, raw: indeed })).status === 403, 'email intake is for admins');
const fx = await cl.post('mailfix', { mail: m3.mail, fields: { name: 'Test Applicant Eight', phone: '303-555-0108' } });
ok(fx.saved && fx.id, 'the manual fix makes the applicant');
ok((await cl.get('maillist', { loc: L1 })).mail.find((x) => x.id === m3.mail).status === 'done', 'and the email is marked done');
writeFileSync(join(D, 'zr.eml'), zr);
const cli = JSON.parse(execFileSync('php', [join(APP, 'api', 'intake-mail.php'), '--loc', 'surge-englewood'], { env, input: zr }).toString());
ok(cli.ok && cli.status === 'done' && cli.id, 'php api/intake-mail.php < file.eml takes one in');
ok((await fetch(BASE + 'api/intake-mail.php')).status === 404, 'intake-mail.php is not a web page');
ok((await fetch(BASE + 'api/lib.php')).status === 404, 'lib.php is not a web page');

section('CSV import');
const csv = 'First Name,Last Name,Mobile Phone,Email Address,Position,Lead Source,Campaign,Date Created,Notes\n' +
  'Test,Applicant Nine,303-555-0109,test.nine@example.com,Sales representative,Facebook ads,Test Spring Ad,2026-11-02,"from the old system, call after 5"\n' +
  'Test,Applicant Ten,303-555-0110,,Sales representative,Instagram ads,,2026-11-03,\n' +
  'Test,Applicant Six,(303) 555-0106,,Sales representative,Indeed,,2026-11-04,\n' +
  ',,,,,,,,\n';
const cp = await own.post('csvpreview', { loc: L1, csv });
ok(cp.map.first_name === 0 && cp.map.last_name === 1 && cp.map.phone === 2 && cp.map.email === 3 && cp.map.job === 4 && cp.map.source === 5 && cp.map.source_detail === 6 && cp.map.applied_at === 7 && cp.map.notes === 8, 'column guess', JSON.stringify(cp.map));
ok(cp.total === 3 && cp.preview[2].dup.length === 1 && cp.preview[0].fields.name === 'Test Applicant Nine', 'preview with the duplicate shown');
const ci = await own.post('csvimport', { loc: L1, csv, map: cp.map, dupChoice: 'skip', saveMap: true });
ok(ci.counts.added === 2 && ci.counts.skipped === 1, 'import: 2 added, the duplicate skipped', JSON.stringify(ci.counts));
const a9 = (await own.get('list', { loc: L1, q: 'Applicant Nine' })).rows[0];
ok(a9 && a9.source === 'Facebook ads' && a9.source_detail === 'Test Spring Ad' && new Date(a9.applied_at * 1000).toISOString().startsWith('2026-11-02'), 'source, ad and applied date kept');
ok(JSON.stringify((await own.get('loc', { loc: L1 })).loc.settings.csvmap) === JSON.stringify(cp.map), 'the column map is saved for the location');
ok((await cl.post('csvpreview', { loc: L1, csv })).status === 403, 'import is for admins');

section('processing');
const n1 = await cl.get('next', { loc: L1 });
const allNew = (await cl.get('list', { loc: L1, status: 'new' })).rows.sort((x, y) => y.applied_at - x.applied_at || y.id - x.id);
ok(n1.a && n1.a.id === allNew[0].id && n1.left === allNew.length, 'next: the newest New first (Cai, 9 Dec)');
ok((await cl.get('next', { loc: L1, order: 'old' })).a.id === allNew[allNew.length - 1].id, 'next: Oldest first is still a choice');
const sk = await cl.get('next', { loc: L1, skip: n1.a.id });
ok(sk.a && sk.a.id !== n1.a.id, 'skip for now');
/* the merged "keep both" pair shows on processing; resolve one by Skip */
const kb = (await cl.get('applicant', { id: dk.id })).a;
ok(kb.dups.some((d) => d.id === A1.id), 'the duplicate check result shows on the record');
const sres = await cl.post('dupresolve', { id: dk.id, how: 'skip' });
ok(sres.ok && (await cl.get('applicant', { id: dk.id })).a.status === 'removed', 'Skip removes it as a duplicate');
const P1 = await cl.post('process', { id: A1.id, fields: { name: 'Test Applicant 1', job: 'Sales representative' } });
ok(P1.a.status === 'processed' && P1.a.history.some((h) => h.kind === 'processed'), 'Save moves New to Processed');
ok((await cl.post('process', { id: A1.id })).status === 400, 'cannot process twice');
const rm = await cl.post('remove', { id: dk.id, reason: 'Not a fit' });
ok(rm.status === 400, 'already removed');
const rmA = await cl.post('remove', { id: A2.id, reason: 'Made-up reason' });
ok(rmA.status === 400, 'a reason must be from the list');
const rmB = await cl.post('remove', { id: A2.id, reason: 'Not a fit' });
ok(rmB.a.status === 'removed' && rmB.a.removed_reason === 'Not a fit', 'Remove with a reason');
const back = await cl.post('restore', { id: A2.id });
ok(back.a.status === 'new' && back.a.history.some((h) => h.kind === 'brought back'), 'Bring back undoes it');
ok((await cl.get('list', { loc: L1, status: '' })).rows.every((x) => x.status !== 'removed'), 'removed ones are hidden from the default list');
ok(Number(sql('SELECT COUNT(*) AS n FROM applicants')[0].n) >= 15, 'nothing is ever deleted');

section('Call Hub');
/* process the rest, so the call list has people */
for (const x of (await cl.get('list', { loc: L1, status: 'new' })).rows) await cl.post('process', { id: x.id });
const H = await cl.get('hubnext', { loc: L1 });
ok(H.a && H.why === 'New today', 'new today come first', H.why);
/* make one older, never called, and one with a follow-up due, to check the order */
sql('UPDATE applicants SET applied_at = applied_at - 864000 WHERE id = ?', a9.id);
const call = (id, outcome, extra = {}) => cl.post('call', { id, outcome, ...extra });
const c1 = await call(A1.id, 'noanswer');
ok(c1.a.status === 'contacting' && c1.a.tries === 1 && c1.a.owner === 'Test Caller' && Math.abs(c1.a.next_at - (Date.now() / 1000 + 86400)) < 120, 'No answer: tries 1, owner set, follow-up tomorrow');
ok(c1.a.outbox.length === 0, 'No answer queues nothing (no template for it)');
const c2 = await call(A1.id, 'lm1');
ok(c2.a.tries === 2 && Math.abs(c2.a.next_at - (Date.now() / 1000 + 86400)) < 120, 'Left message 1: next day');
ok(c2.a.outbox.filter((m) => m.trig === 'lm1').length === 2 && c2.a.outbox.every((m) => /^held/.test(m.status)), 'Left message 1 queues its email and text, held');
const lmText = c2.a.outbox.find((m) => m.channel === 'text'), lmMail = c2.a.outbox.find((m) => m.channel === 'email');
ok(/Reply STOP to opt out/.test(lmText.body) && /Test Caller|Test/.test(lmText.body) && /\(303\) 555-0100/.test(lmText.body), 'text: STOP line, caller, office phone');
ok(/^Hi Test,/.test(lmMail.body) && /Thanks,\nSurge – Englewood$/.test(lmMail.body), 'email: first name, ends "Thanks," and the location');
const c3 = await call(A1.id, 'lm2');
ok(c3.a.tries === 3 && Math.abs(c3.a.next_at - (Date.now() / 1000 + 2 * 86400)) < 120 && c3.a.outbox.some((m) => m.trig === 'lm2'), 'Left message 2: in 2 days, its template queued');
const c4 = await call(A1.id, 'noanswer');
ok(c4.a.status === 'removed' && c4.a.removed_reason === 'No response', 'after 4 tries: Removed, No response');
const A5 = (await cl.get('list', { loc: L1, q: 'Test Applicant Five' })).rows[0];
const w = await call(A5.id, 'wrong'); ok(w.a?.status === 'removed' && w.a.removed_reason === 'Wrong number', 'Wrong number removes', JSON.stringify(w).slice(0, 600));
await cl.post('restore', { id: A5.id });
const ni = await call(A5.id, 'notint'); ok(ni.a.status === 'removed' && ni.a.removed_reason === 'Not interested', 'Not interested removes');
const A9 = a9.id;
const cbAt = new Date(Date.now() + 3 * 86400000); const cbStr = cbAt.toLocaleString('sv-SE', { timeZone: 'America/Denver' }).slice(0, 16).replace(' ', 'T');
const cb = await call(A9, 'callback', { at: cbStr });
ok(cb.a.next_at && Math.abs(cb.a.next_at - Math.floor(cbAt.getTime() / 60000) * 60) < 61, 'Call back at: the follow-up is that time', cbStr);
ok((await call(A9, 'booked')).status === 400, 'Booked goes through the booking panel');
ok((await iv.post('call', { id: A9, outcome: 'noanswer' })).status === 403, 'an interviewer cannot log calls');
const st = await cl.get('hubstats', { loc: L1 });
ok(st.stats.calls.n === 7 && st.stats.connected.n === 2 && st.stats.messages.n === 2, "today's numbers: calls, connected, left messages", JSON.stringify([st.stats.calls.n, st.stats.connected.n, st.stats.messages.n]));
ok(st.stats.calls.ids.includes(A1.id), 'a number lists its applicants');
/* priority: a follow-up due beats the oldest untouched */
sql('UPDATE applicants SET next_at = ? WHERE id = ?', Math.floor(Date.now() / 1000) - 60, A9);
sql("UPDATE applicants SET applied_at = applied_at - 864000 WHERE status = 'processed'");
const hn = await cl.get('hubnext', { loc: L1 });
ok(hn.a.id === A9 && hn.why === 'Follow-up due', 'a follow-up that is due comes next', hn.why + ' ' + hn.a?.name);
const hs = await cl.get('hubnext', { loc: L1, skip: A9 });
ok(hs.why === 'Oldest not yet called', 'then the oldest not yet called', hs.why);

section('booking');
const r0 = R[0].id; const sl = await cl.get('slots', { round: r0, days: 14 });
ok(sl.slots.length >= 26 && sl.slots.every((s) => s.start > Date.now() / 1000), 'open slots, all ahead', String(sl.slots.length));
/* 17 Dec 2026: slots from tomorrow on, so both reminders are still ahead whatever the time of day the suite runs (a 3 pm slot today had none after 1 pm) */
const s1 = sl.slots.find((s) => s.cap === 1 && s.start > Date.now() / 1000 + 86400), s2 = sl.slots.find((s) => s.cap === 2 && s.start > Date.now() / 1000 + 86400);
const T3 = (await cl.get('list', { loc: L1, q: 'Test Applicant Three' })).rows[0].id, T6 = (await cl.get('list', { loc: L1, q: 'Test Applicant Six' })).rows[0].id, T7 = (await cl.get('list', { loc: L1, q: 'Test Applicant Seven' })).rows[0].id, T8 = (await cl.get('list', { loc: L1, q: 'Test Applicant Eight' })).rows[0].id, T10 = (await cl.get('list', { loc: L1, q: 'Applicant Ten' })).rows[0].id;
const b1 = await cl.post('book', { id: T3, round: r0, start: s1.start, fromCall: true });
ok(b1.ok && b1.a.status === 'booked' && b1.a.interviews[0].status === 'booked', 'booked');
ok(b1.a.calls.some((c) => c.outcome === 'booked'), 'booking from a call logs the call');
const bm = b1.a.outbox.filter((m) => m.trig === 'booked:' + r0);
ok(bm.length === 2 && /1st interview/.test(bm[0].body) && /100 Test Street/.test(bm.find((m) => m.channel === 'email').body), 'the confirmation is queued with the round and address');
const rem = b1.a.outbox.filter((m) => m.trig === 'reminder:' + r0);
ok(rem.length >= 2 && rem.every((m) => m.due_at < s1.start && m.due_at > Date.now() / 1000 - 5), 'reminders queued at their times', String(rem.length));
ok(b1.a.history.some((h) => h.kind === 'booked'), 'history row');
const full = await cl.post('book', { id: T6, round: r0, start: s1.start });
ok(full.status === 409 && /full/.test(full.error), 'a full slot cannot be overbooked');
ok((await cl.post('book', { id: T6, round: r0, start: s1.start + 60 })).status === 400, 'a time that is not a slot is refused');
/* two bookings at once for the last seat */
const s1b = sl.slots.filter((s) => s.cap === 1 && s.start > s1.start)[0];
const [x, y] = await Promise.all([cl.post('book', { id: T6, round: r0, start: s1b.start }), cl.post('book', { id: T7, round: r0, start: s1b.start })]);
ok([x, y].filter((q) => q.ok).length === 1 && [x, y].filter((q) => q.status === 409).length === 1, 'two bookings at once: one gets the last seat', JSON.stringify([x.status, y.status]));
ok(Number(sql("SELECT COUNT(*) AS n FROM interviews WHERE start = ? AND status = 'booked'", s1b.start)[0].n) === 1, 'and the slot holds one');
const slAfter = (await cl.get('slots', { round: r0 })).slots.find((s) => s.start === s1b.start); ok(slAfter.left === 0, 'seats left shows 0');
/* reschedule */
const bR = await cl.post('book', { id: T3, round: r0, start: s2.start });
const ivs = bR.a.interviews; ok(ivs.some((i) => i.status === 'rescheduled') && ivs.some((i) => i.status === 'booked' && i.start === s2.start), 'booking again in the same round reschedules');
ok(bR.a.outbox.some((m) => m.trig === 'rescheduled') && bR.a.outbox.filter((m) => m.trig === 'reminder:' + r0 && m.status === 'cancelled').length >= 2, 'rescheduled template queued; the old reminders cancelled');
ok((await iv.get('calendar', { loc: L1, from: Math.floor(Date.now() / 1000), to: Math.floor(Date.now() / 1000) + 14 * 86400 })).interviews.length === 3, 'the interviewer sees the calendar');

section('showed, no-show, next round, brought on board');
const ivT3 = bR.a.interviews.find((i) => i.status === 'booked');
ok((await iv.post('mark', { iv: ivT3.id, status: 'showed' })).status === 400, 'cannot mark showed before the time');
ok((await iv.post('mark', { iv: ivT3.id, status: 'confirmed' })).a.interviews.find((i) => i.id === ivT3.id).confirmed === 1, 'Confirmed');
sql('UPDATE interviews SET start = ? WHERE id = ?', Math.floor(Date.now() / 1000) - 3600, ivT3.id);
const sh = await iv.post('mark', { iv: ivT3.id, status: 'showed' });
ok(sh.a.status === 'showed' && sh.a.outbox.filter((m) => m.trig.startsWith('reminder') && /^held/.test(m.status)).length === 0, 'Showed; any reminders left are cancelled');
const nr = await iv.get('slots', { round: R[1].id });
const bn = await iv.post('book', { id: T3, round: R[1].id, start: nr.slots[0].start });
ok(bn.a.status === 'booked' && bn.a.round_id === R[1].id, 'the interviewer books the next round');
const ivT6 = (await cl.get('applicant', { id: x.ok ? T6 : T7 })).a.interviews.find((i) => i.status === 'booked'); const nsId = x.ok ? T6 : T7;
sql('UPDATE interviews SET start = ? WHERE id = ?', Math.floor(Date.now() / 1000) - 7200, ivT6.id);
const ns = await iv.post('mark', { iv: ivT6.id, status: 'noshow' });
ok(ns.a.status === 'noshow' && ns.a.outbox.some((m) => m.trig === 'noshow' && /^held/.test(m.status)), 'No-show: status and its template queued');
const hq = await cl.get('hubnext', { loc: L1 }); const queueIds = []; { let skip = []; for (let i = 0; i < 30; i++) { const q2 = await cl.get('hubnext', { loc: L1, skip: skip.join(',') }); if (!q2.a) break; queueIds.push(q2.a.id); skip.push(q2.a.id); } }
ok(queueIds.includes(nsId), 'a no-show is back on the call list');
const ivNext = bn.a.interviews.find((i) => i.status === 'booked'); sql('UPDATE interviews SET start = ? WHERE id = ?', Math.floor(Date.now() / 1000) - 600, ivNext.id);
await iv.post('mark', { iv: ivNext.id, status: 'showed' });
const hi = await iv.post('hire', { id: T3 });
ok(hi.a.status === 'hired' && hi.a.hired_at && hi.a.outbox.some((m) => m.trig === 'onboard'), 'Brought on board; its template queued');
const hl = await own.get('hired', { loc: L1 }); ok(hl.rows.length === 1 && hl.rows[0].rounds.length === 3, 'the brought-on-board list with round history');
const today = new Date().toLocaleString('sv-SE', { timeZone: 'America/Denver' }).slice(0, 10);
const lf = await iv.post('left', { id: T3, date: today, reason: 'Moved away' }); ok(lf.a.status === 'left' && lf.a.left_reason === 'Moved away', 'Left with a date and reason');
const rj = await iv.post('rejoin', { id: T3 }); ok(rj.a.status === 'hired', 'Back on board');
/* a cancelled booking puts them back on the call list */
const s8 = (await cl.get('slots', { round: r0 })).slots.find((s) => s.left > 0);
const b8 = await cl.post('book', { id: T8, round: r0, start: s8.start });
const can = await cl.post('mark', { iv: b8.iv, status: 'cancelled' }); ok(can.a.status === 'contacting', 'Cancel puts them back to Contacting');

section('templates');
const tl = await own.get('templates', { loc: L1 });
ok(['lm1', 'lm2', 'noshow', 'rescheduled', 'onboard', 'booked:' + r0, 'reminder:' + r0].every((k) => tl.templates.some((t) => t.tkey === k)), 'a template per trigger and round');
const pv = await own.post('tplpreview', { loc: L1, subject: 'For {first_name}', body: 'Hi {name}, {job} at {location}, {office_address}. {round} {date} {time}. Next: {next_business_day}. {caller_first_name} {phone}', text: 'Hi {first_name}' });
ok(pv.preview.subject === 'For Test' && /^Hi Test Applicant, Sales representative at Surge – Englewood, 100 Test Street, Englewood\. 1st interview \w+day, \w+ \d+ \d+:\d\d [ap]m\. Next: \w+day, \w+ \d+\. Test \(303\) 555-0100\n\nThanks,\nSurge – Englewood$/.test(pv.preview.body), 'every merge field filled', JSON.stringify(pv.preview.body));
ok(pv.preview.text === 'Hi Test Reply STOP to opt out.', 'the STOP line is added to texts', pv.preview.text);
ok(!/Saturday|Sunday/.test(pv.preview.body.match(/Next: (\w+day)/)[1]), 'the next business day is a weekday');
const ts = await own.post('tplsave', { loc: L1, tkey: 'new', name: 'Directions', subject: 'Finding us', body: 'Hi {first_name}, parking is behind the building.', text: 'Parking is behind the building.' });
ok(ts.tkey === 'free:directions', 'a free template');
const sent = await cl.post('send', { id: T10, tkey: 'free:directions' });
ok(sent.queued === 1 && sent.a.outbox.length === 1 && sent.a.outbox.every((m) => /^held/.test(m.status)), 'sent by hand = written to the outbox only');
ok((await cl.post('tplsave', { loc: L1, tkey: 'lm1', name: 'x', body: 'x' })).status === 403, 'templates are edited by admins');

section('additions (7 Dec) 1: rating and quick note');
const NOW = () => Math.floor(Date.now() / 1000);
const locDay = (plusDays) => new Date(Date.now() + plusDays * 86400000).toLocaleString('sv-SE', { timeZone: 'America/Denver' }).slice(0, 10);
const newApp = async (name, phone, email = '', extra = {}) => { const r = await add(cl, { name, phone, email, ...extra }); await cl.post('process', { id: r.id, fields: {} }); return r.id; };
const queueAll = async () => { const ids = []; const skip = []; for (let i = 0; i < 60; i++) { const q2 = await cl.get('hubnext', { loc: L1, skip: skip.join(',') }); if (!q2.a) break; ids.push(q2.a.id); skip.push(q2.a.id); } return ids; };
const sweepNow = async () => { sql("DELETE FROM kv WHERE k = 'sweep.at'"); await cl.get('list', { loc: L1 }); };
const N1 = await newApp('Test Applicant Twenty', '303-555-0130', 'test.twenty@example.com'), N2 = await newApp('Test Applicant Twentyone', '303-555-0131', 'test.twentyone@example.com');
ok((await own.get('loc', { loc: L1 })).loc.settings.quickNotes.length >= 3, 'quick-note buttons: a default list per location');
let rt = await cl.post('rate', { id: N1, rating: 4, qnote: 'Good on the phone' });
ok(rt.a.rating === 4 && rt.a.qnote === 'Good on the phone' && rt.a.history.some((x) => x.kind === 'rated'), 'stars and a quick note saved, in the history');
ok((await cl.post('rate', { id: N1, rating: 6 })).status === 400, 'stars are 1 to 5');
ok((await cl.post('rate', { id: N1, qnote: 'x'.repeat(300) })).a.qnote.length === 160, 'the quick note is cut at 160');
ok((await cl.post('rate', { id: N1, rating: 0 })).a.rating === null, '0 clears the stars');
ok((await iv.post('rate', { id: N1, rating: 5, qnote: 'Good on the phone; Has a car' })).a.rating === 5, 'an interviewer can rate too');
ok((await a2.post('rate', { id: N1, rating: 1 })).status === 403, 'not from another location');
await cl.post('rate', { id: N2, rating: 2 });
{ const rows = (await cl.get('list', { loc: L1, sort: 'rating' })).rows; const iN = (id) => rows.findIndex((r) => r.id === id);
  ok(rows[0].id === N1 && iN(N2) > iN(N1) && rows.slice(iN(N2) + 1).every((r) => r.rating === null || r.rating <= 2), 'the list sorts by rating, unrated last');
  ok(rows.find((r) => r.id === N1).qnote === 'Good on the phone; Has a car', 'the list carries the note for in-place editing'); }
{ const rows = (await cl.get('list', { loc: L1, minRating: 3 })).rows; ok(rows.length >= 1 && rows.every((r) => r.rating >= 3) && !rows.some((r) => r.id === N2), 'the list filters by rating'); }
ok((await own.post('locsave', { loc: L1, settings: { quickNotes: ['Test note A', 'Test note B'] } })).ok && (await own.get('loc', { loc: L1 })).loc.settings.quickNotes.join('|') === 'Test note A|Test note B', 'admins edit the quick-note list');

section('additions 2: On hold and Stagnant');
const hd = await cl.post('hold', { id: N2, until: locDay(3) });
ok(hd.a.status === 'hold' && hd.a.hold_until > NOW() + 86400, 'On hold with an until date');
ok(!(await queueAll()).includes(N2), 'On hold is off the call list');
ok((await cl.post('hold', { id: N2 })).status === 400, 'already on hold');
ok((await cl.post('hold', { id: N1, until: '2020-01-01' })).status === 400, 'the until date must be ahead');
sql('UPDATE applicants SET hold_until = ? WHERE id = ?', NOW() - 60, N2); await sweepNow();
{ const a = (await cl.get('applicant', { id: N2 })).a; ok(a.status === 'contacting' && a.hold_until === null && a.history.some((x) => x.kind === 'off hold'), 'when the date comes they are back on the call list by themselves'); }
ok((await queueAll()).includes(N2), 'and the Call Hub has them');
ok((await cl.post('hold', { id: N2 })).a.hold_until === null, 'On hold without a date');
ok((await cl.post('unhold', { id: N2 })).a.status === 'contacting', 'Take off hold by hand');
sql('UPDATE applicants SET updated = ? WHERE id = ?', NOW() - 8 * 86400, N1);
{ const st = (await cl.get('list', { loc: L1, status: 'stagnant' })).rows; ok(st.some((r) => r.id === N1) && !st.some((r) => r.id === N2), 'Stagnant: no activity in 7 days (the default)'); }
await own.post('locsave', { loc: L1, settings: { stagnantDays: 10 } });
ok(!(await cl.get('list', { loc: L1, status: 'stagnant' })).rows.some((r) => r.id === N1), 'the Stagnant days are a setting');
await own.post('locsave', { loc: L1, settings: { stagnantDays: 7 } });

section('additions 3: vetted by, done by');
ok((await cl.get('applicant', { id: N1 })).a.vetted_by === 'Test Caller', 'processing records who vetted them (the person processing)');
ok((await cl.post('edit', { id: N1, fields: { vetted_by: 'Test Interviewer' } })).a.vetted_by === 'Test Interviewer', 'vetted by is editable');
await cl.post('edit', { id: N1, fields: { vetted_by: 'Test Caller' } });
{ const N3p = (await add(cl, { name: 'Test Applicant Twentytwo', phone: '303-555-0132' })).id; ok((await cl.post('process', { id: N3p, fields: { vetted_by: 'Test Owner' } })).a.vetted_by === 'Test Owner', 'or set while processing'); }

section('additions 4: one-tap resend');
const rR1 = R[1].id, day2 = locDay(2);
const slR1 = (await cl.get('slots', { round: rR1, days: 5 })).slots.find((s) => s.date === day2);
const N4 = await newApp('Test Applicant Twentyfour', '303-555-0134', 'test.twentyfour@example.com'), N5 = await newApp('Test Applicant Twentyfive', '303-555-0135', '');
await cl.post('book', { id: N4, round: rR1, start: slR1.start }); await cl.post('book', { id: N5, round: rR1, start: slR1.start });
ok((await cl.post('hold', { id: N4 })).status === 400, 'On hold is refused while they have a booking');
const pv1 = await cl.get('resendplan', { round: rR1, day: day2 });
ok(pv1.booked === 2 && pv1.toSend === 2 && pv1.already === 0, 'the preview counts who would get it', JSON.stringify(pv1));
const tdef = await cl.get('resendplan', { round: rR1 }); ok(tdef.day === locDay(1), 'the day defaults to tomorrow', tdef.day);
const obBefore = Number(sql('SELECT COUNT(*) AS n FROM outbox')[0].n);
const rs1 = await cl.post('resend', { round: rR1, day: day2 });
ok(rs1.toSend === 2 && rs1.queued === 3 && Number(sql('SELECT COUNT(*) AS n FROM outbox')[0].n) === obBefore + 3, 'one tap writes the confirmation for everyone booked (email + text, text only without an email)', JSON.stringify(rs1));
ok(sql("SELECT attach_name FROM outbox WHERE trig = ? AND channel = 'email'", 'resend:booked:' + rR1).every((x) => x.attach_name === 'invite.ics'), 'the resent email carries the invite');
const rs2 = await cl.post('resend', { round: rR1, day: day2 });
ok(rs2.toSend === 0 && rs2.already === 2 && rs2.queued === 0 && Number(sql('SELECT COUNT(*) AS n FROM outbox')[0].n) === obBefore + 3, 'a second tap the same day writes nothing twice', JSON.stringify(rs2));
const N6 = await newApp('Test Applicant Twentysix', '303-555-0136'); await cl.post('book', { id: N6, round: rR1, start: slR1.start });
const rs3 = await cl.post('resend', { round: rR1, day: day2 }); ok(rs3.toSend === 1 && rs3.already === 2, 'someone booked since still gets theirs');
ok((await a2.get('resendplan', { round: rR1 })).status === 403, 'not from another location');

section('additions 3 (cont.) and 5: done by, brought on board details');
const ivN4 = (await cl.get('applicant', { id: N4 })).a.interviews.find((i) => i.status === 'booked');
const ivN1b = await cl.post('book', { id: N1, round: r0, start: (await cl.get('slots', { round: r0 })).slots.find((s) => s.left > 0).start });
ok(ivN1b.a.interviews.find((i) => i.status === 'booked').done_by === 'Test Interviewer', 'an interview is done by the round\'s "who runs it" by default');
sql('UPDATE interviews SET start = ? WHERE id = ?', NOW() - 1800, ivN4.id);
const shN4 = await iv.post('mark', { iv: ivN4.id, status: 'showed', done_by: 'Test Owner' });
ok(shN4.a.interviews.find((i) => i.id === ivN4.id).done_by === 'Test Owner', 'Done by is set when marking Showed');
ok((await iv.post('hire', { id: N4, role: 'Made-up role' })).status === 400, 'the role comes from the list');
const hN4 = await iv.post('hire', { id: N4, role: 'Team lead', start_date: locDay(7) });
ok(hN4.a.status === 'hired' && hN4.a.hire_role === 'Team lead' && hN4.a.start_date === locDay(7) && hN4.a.onboard_by === 'Test Interviewer', 'Brought on board with role, start date, and brought on by (defaults to who marks it)');
ok((await iv.post('hiredit', { id: N4, onboard_by: 'Test Owner', start_date: locDay(8) })).a.onboard_by === 'Test Owner', 'the details are editable after');
{ const hl2 = (await own.get('hired', { loc: L1 })).rows.find((x) => x.id === N4); ok(hl2.hire_role === 'Team lead' && hl2.start_date === locDay(8) && hl2.onboard_by === 'Test Owner', 'shown on the brought-on-board list'); }
ok((await own.post('locsave', { loc: L1, settings: { hireRoles: ['Field sales', 'Team lead', 'Office', 'Test role'] } })).ok && (await own.get('loc', { loc: L1 })).loc.settings.hireRoles.includes('Test role'), 'the roles list is edited in Admin');
{ const rr2 = (await own.get('report', { loc: L1, kind: 'retention' })).report; const last = rr2.rows[rr2.rows.length - 1];
  ok(rr2.cols.slice(-2).join('|') === 'Roles|Brought on by' && /Team lead 1/.test(last[6]) && /Test Owner 1/.test(last[7]), 'the retention report shows roles and who brought them on', JSON.stringify(rr2.rows)); }
{ const ra2 = (await own.get('report', { loc: L1, kind: 'activity' })).report; const col = (n) => ra2.cols.indexOf(n);
  const vetCaller = Number(sql("SELECT COUNT(*) AS n FROM applicants WHERE loc_id = ? AND vetted_by = 'Test Caller' AND processed_at IS NOT NULL", L1)[0].n);
  const rowC = ra2.rows.find((x) => x[0] === 'Test Caller'), rowO = ra2.rows.find((x) => x[0] === 'Test Owner');
  ok(col('Vetted') > 0 && col('Interviews run') > 0 && rowC[col('Vetted')] === vetCaller && rowO[col('Vetted')] === 1 && rowO[col('Interviews run')] === 1, 'the Activity report credits vetted by and done by', JSON.stringify(ra2.rows));
  const rb2 = (await own.get('report', { loc: L1, kind: 'bookedby' })).report;
  ok(rb2.cols.slice(-2).join('|') === 'Vetted|Interviews run' && rb2.rows.find((x) => x[0] === 'Test Owner')[8] === 1, 'and so does Booked by', JSON.stringify(rb2.rows)); }

section('additions 6: No email');
const ne = await add(cl, { name: 'Test Applicant Twentyseven', phone: '303-555-0137', email: 'typed.anyway@example.com' }, { noEmail: 1 });
{ const a = (await cl.get('applicant', { id: ne.id })).a; ok(a.no_email === 1 && a.email === '', '"No email" on hand entry: saved without an email, marked'); }
await cl.post('process', { id: ne.id, fields: {} });
{ const b = await cl.post('book', { id: ne.id, round: r0, start: (await cl.get('slots', { round: r0 })).slots.find((s) => s.left > 0).start }); ok(b.a.outbox.length > 0 && b.a.outbox.every((m) => m.channel === 'text'), 'no email is ever written for them, texts are'); }
ok((await cl.post('edit', { id: ne.id, fields: { email: 'test.twentyseven@example.com' } })).a.no_email === 0, 'adding an email later clears the mark');
ok(/phone number or an email/.test(readFileSync(join(APP, 'apply', 'index.php'), 'utf8')), 'the apply page still asks for a phone or an email');

section('additions 7: self-booking link');
/* 28 Dec 2026: these tests are from before the Preliminary booking window (Cai, round 10); it is switched off here (0 hours, no day limit:
   the old behaviour) and tested in its own section */
await own.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 0, openDays: 0 } } });
const bk = (q) => new URL('book/' + q, BASE);
const S1 = await newApp('Test Applicant Thirty', '303-555-0140', 'test.thirty@example.com');
const lk1 = await cl.post('booklink', { id: S1, fromCall: true, note: 'texted the link' });
const lkMail = lk1.a.outbox.find((m) => m.trig === 'bookinglink' && m.channel === 'email'), lkText = lk1.a.outbox.find((m) => m.trig === 'bookinglink' && m.channel === 'text');
const tokOf = (body) => (body.match(/book\/\?t=([a-f0-9]{32})/) || [])[1];
const tok1 = tokOf(lkMail?.body || '');
ok(lk1.a.calls[0].outcome === 'link' && lk1.a.status === 'contacting' && lk1.a.next_at > NOW() + 86400, '"Send booking link" is a Call Hub outcome (logged, next call set)');
ok(tok1 && lkMail.body.includes(BASE + 'book/?t=' + tok1) && tokOf(lkText.body) === tok1 && /^held/.test(lkMail.status), 'the Booking link template carries {booking_link}, written to the outbox (held)');
ok(Number(sql('SELECT COUNT(*) AS n FROM booklinks WHERE tok_hash = ?', tok1)[0].n) === 0 && Number(sql('SELECT COUNT(*) AS n FROM booklinks WHERE app_id = ?', S1)[0].n) === 1, 'the token is kept only as its hash');
const pg1 = await fetch(bk('?t=' + tok1)); const pg1t = await pg1.text();
ok(pg1.status === 200 && /Hi Test</.test(pg1t) && /1st interview/.test(pg1t) && /name="start"/.test(pg1t) && /noindex/.test(pg1t), 'the page shows their first name and the open seats of that round');
ok(!/Thirty|555-0140|5550140|test\.thirty|example\.com/.test(pg1t), 'nothing else about them is on the page');
ok(pg1.headers.get('x-frame-options') === 'DENY' && pg1.headers.get('referrer-policy') === 'no-referrer', 'no framing, no referrer');
ok((await fetch(bk('?t=' + 'ab'.repeat(16)))).status === 404 && (await fetch(bk('?t=nope'))).status === 404 && (await fetch(bk(''))).status === 404, 'a bad token is a 404');
sql('UPDATE booklinks SET expires = ? WHERE app_id = ?', NOW() - 1, S1);
ok((await fetch(bk('?t=' + tok1))).status === 404, 'an expired token is a 404');
sql('UPDATE booklinks SET expires = ? WHERE app_id = ?', NOW() + 86400, S1);
const lk2 = await cl.post('booklink', { id: S1, round: r0 }); const tok2 = tokOf(lk2.a.outbox.find((m) => m.trig === 'bookinglink').body);
ok((await own.get('loc', { loc: L1 })).loc.settings.bookLinkDays === 7 && Math.abs(Number(sql('SELECT expires - at AS d FROM booklinks WHERE app_id = ? ORDER BY id DESC LIMIT 1', S1)[0].d) - 7 * 86400) < 5, 'links expire after the setting (default 7 days)');
ok(lk2.queued === 2 && tok2 !== tok1 && (await fetch(bk('?t=' + tok1))).status === 404 && (await fetch(bk('?t=' + tok2))).status === 200, 'a newer link replaces the older one');
const slR0 = (await cl.get('slots', { round: r0 })).slots.filter((s) => s.left > 0);
const bookPost = (tok, start) => fetch(bk('?t=' + tok), { method: 'POST', body: new URLSearchParams({ start: String(start) }) }).then(async (r) => ({ status: r.status, text: await r.text() }));
const sb1 = await bookPost(tok2, slR0[0].start);
const S1a = (await cl.get('applicant', { id: S1 })).a, S1iv = S1a.interviews.find((i) => i.status === 'booked');
ok(sb1.status === 200 && /You&#039;re booked|You're booked/.test(sb1.text) && S1a.status === 'booked' && S1iv.start === slR0[0].start && +S1iv.self === 1 && S1iv.booked_by === 'Applicant (self-booked)', 'they pick a time: booked, marked booked by the applicant');
ok(S1a.outbox.some((m) => m.trig === 'booked:' + r0 && m.channel === 'email' && m.attach_name === 'invite.ics'), 'the confirmation is written with its invite');
const sb2 = await bookPost(tok2, slR0[1].start); const S1b = (await cl.get('applicant', { id: S1 })).a;
ok(sb2.status === 200 && S1b.interviews.filter((i) => i.status === 'booked').length === 1 && S1b.interviews.find((i) => i.status === 'booked').start === slR0[1].start && S1b.interviews.some((i) => i.status === 'rescheduled'), 'they can change it (a move, not a second booking)');
ok(/not one of the open slots/.test((await bookPost(tok2, slR0[1].start + 60)).text), 'a time that is not a slot is refused');
/* the capacity race: two applicants, two links, the last seat of a 1-seat slot, at once */
const oneSeat = (await cl.get('slots', { round: r0 })).slots.find((s) => s.cap === 1 && s.left === 1 && s.start > slR0[1].start);
const S2 = await newApp('Test Applicant Thirtyone', '303-555-0141', 'test.thirtyone@example.com'), S3 = await newApp('Test Applicant Thirtytwo', '303-555-0142', 'test.thirtytwo@example.com');
const tS2 = tokOf((await cl.post('booklink', { id: S2, round: r0 })).a.outbox.find((m) => m.trig === 'bookinglink').body), tS3 = tokOf((await cl.post('booklink', { id: S3, round: r0 })).a.outbox.find((m) => m.trig === 'bookinglink').body);
const [rqa, rqb] = await Promise.all([bookPost(tS2, oneSeat.start), bookPost(tS3, oneSeat.start)]);
const won = [rqa, rqb].filter((x) => /booked,/.test(x.text)).length, lost = [rqa, rqb].filter((x) => /just filled up/.test(x.text)).length;
ok(won === 1 && lost === 1 && Number(sql("SELECT COUNT(*) AS n FROM interviews WHERE round_id = ? AND start = ? AND status = 'booked'", r0, oneSeat.start)[0].n) === 1, 'two self-bookings at once for the last seat: one gets it, no overbooking', JSON.stringify([won, lost]));
{ const st2 = await cl.post('book', { id: rqa.text.includes('filled') ? S2 : S3, round: r0, start: oneSeat.start }); ok(st2.status === 409, 'and staff cannot overbook it either'); }
await cl.post('remove', { id: S3, reason: 'Not a fit' });
ok((await fetch(bk('?t=' + tS3))).status === 404, 'a link stops working once they are removed');
await cl.post('restore', { id: S3 });
/* limits */
const fill = (k, n) => { for (let i = 0; i < n; i++) sql('INSERT INTO tries (k, at) VALUES (?, ?)', k, NOW()); };
fill('book:127.0.0.1', 40); ok((await fetch(bk('?t=' + tok2))).status === 429, 'page loads are rate limited per address'); sql("DELETE FROM tries WHERE k = 'book:127.0.0.1'");
fill('bookbad:127.0.0.1', 20); ok((await fetch(bk('?t=' + tok2))).status === 429, 'bad tokens are rate limited per address'); sql("DELETE FROM tries WHERE k = 'bookbad:127.0.0.1'");
sql('UPDATE booklinks SET uses = 5 WHERE app_id = ?', S1); ok(/used to book 5 times/.test((await bookPost(tok2, slR0[2].start)).text), 'a link books at most 5 times');
const html0 = readFileSync(join(APP, 'index.html'), 'utf8');
ok(!/book\//.test(html0) && !/feed\.php/.test(html0), 'the desk page links neither the self-booking page nor a feed');
{ const pvl = await own.post('tplpreview', { loc: L1, tkey: 'bookinglink' }); ok(/book\/\?t=/.test(pvl.preview.body), 'the {booking_link} merge field previews'); }
await own.post('tplsave', { loc: L1, tkey: 'new', name: 'Pick a time', subject: 'Pick a time', body: 'Hi {first_name}, pick here: {booking_link}', text: 'Pick here: {booking_link}' });
{ const S4 = await newApp('Test Applicant Thirtyfour', '303-555-0144', 'test.thirtyfour@example.com'); const sn = await cl.post('send', { id: S4, tkey: 'free:pick-a-time' });
  const t4 = tokOf(sn.a.outbox[0].body); ok(t4 && (await fetch(bk('?t=' + t4))).status === 200, 'any template with {booking_link} gets a fresh working link when written'); }
{ const ra3 = (await own.get('report', { loc: L1, kind: 'activity' })).report; const sr = ra3.rows.find((x) => x[0] === 'Applicant (self-booked)'); ok(sr && sr[4] >= 2, 'self-booked interviews show as booked by the applicant in the reports', JSON.stringify(sr)); }

section('additions 8: calendar invites and feeds');
{ const ems = sql("SELECT trig, attach_name, attach FROM outbox WHERE app_id = ? AND channel = 'email' AND attach_name <> '' ORDER BY id", S1);
  const uid = (t) => (t.match(/UID:(\S+)/) || [])[1], seq = (t) => +(t.match(/SEQUENCE:(\d+)/) || [])[1];
  ok(ems.length === 2 && /METHOD:REQUEST/.test(ems[0].attach) && /BEGIN:VEVENT/.test(ems[0].attach) && /DTSTART:\d{8}T\d{6}Z/.test(ems[0].attach) && /\r\n/.test(ems[0].attach) && seq(ems[0].attach) === 0, 'a booking writes an invite (METHOD:REQUEST, SEQUENCE 0)');
  ok(ems[1].trig === 'rescheduled' && uid(ems[1].attach) === uid(ems[0].attach) && seq(ems[1].attach) === 1, 'a move keeps the UID and raises SEQUENCE');
  const ivS1 = (await cl.get('applicant', { id: S1 })).a.interviews.find((i) => i.status === 'booked');
  const cn = await cl.post('mark', { iv: ivS1.id, status: 'cancelled' });
  const cm = sql("SELECT attach_name, attach FROM outbox WHERE app_id = ? AND trig = 'cancelled' AND channel = 'email'", S1)[0];
  ok(cn.ok && cm && cm.attach_name === 'cancelled.ics' && /METHOD:CANCEL/.test(cm.attach) && /STATUS:CANCELLED/.test(cm.attach) && uid(cm.attach) === uid(ems[0].attach) && seq(cm.attach) === 2, 'a cancel writes METHOD:CANCEL with the same UID, SEQUENCE up'); }
ok(!(await iv.get('feed')).on, 'no feed until one is made');
const fm = await iv.post('feedmake', {}); const furl = fm.url;
ok(/api\/feed\.php\?t=[a-f0-9]{40}$/.test(furl) && !JSON.stringify(await iv.get('feed')).includes(furl.split('=')[1]), 'a private feed address, shown once (not readable again)');
const fd1 = await fetch(furl); const fdt = await fd1.text();
ok(fd1.status === 200 && /text\/calendar/.test(fd1.headers.get('content-type')) && /BEGIN:VCALENDAR/.test(fdt) && /SUMMARY:1st interview: Test/.test(fdt), 'the feed lists the interviews they run');
ok(!/555-01|\(303\)|\+1303|example\.com|Applicant|ATTENDEE|ORGANIZER|DESCRIPTION/.test(fdt), 'the feed has first name, round and place only (no phone, email or full name)');
ok(fdt.match(/SUMMARY:[^\r]*/g).every((x) => /^SUMMARY:1st interview: /.test(x)), 'only rounds they run (the 2nd interview has no "who runs it")');
{ const fc = await cl.post('feedmake', {}); const t = await (await fetch(fc.url)).text(); ok(!/BEGIN:VEVENT/.test(t), 'someone who runs no interviews gets an empty feed'); }
ok((await fetch(new URL('api/feed.php?t=' + 'c'.repeat(40), BASE))).status === 404 && (await fetch(new URL('api/feed.php', BASE))).status === 404, 'a bad feed token is a 404');
const fm2 = await iv.post('feedmake', {}); ok((await fetch(furl)).status === 404 && (await fetch(fm2.url)).status === 200, 'a new address ends the old one');
await iv.post('feedoff', {}); ok((await fetch(fm2.url)).status === 404 && !(await iv.get('feed')).on, 'Turn off ends it');
fill('feedbad:127.0.0.1', 30); ok((await fetch(new URL('api/feed.php?t=' + 'd'.repeat(40), BASE))).status === 429, 'bad feed tokens are rate limited'); sql("DELETE FROM tries WHERE k = 'feedbad:127.0.0.1'");

section('additions 9: reactivation');
ok((await own.get('loc', { loc: L1 })).loc.settings.reactivate.on === false && (await own.get('loc', { loc: L1 })).loc.settings.reactivate.days === 30, 'the rule is off by default, 30 days');
const RX = {};
for (const [k, n] of [['ns', 'Fifty'], ['ni', 'Fiftyone'], ['nr', 'Fiftytwo'], ['hold', 'Fiftythree'], ['holdF', 'Fiftyfour'], ['wrong', 'Fiftyfive'], ['fit', 'Fiftysix'], ['opt', 'Fiftyseven'], ['optNs', 'Fiftyeight'], ['man', 'Fiftynine']])
  RX[k] = await newApp('Test Applicant ' + n, '303-555-01' + (50 + Object.keys(RX).length), '');
sql("UPDATE applicants SET status = 'noshow' WHERE id IN (?, ?)", RX.ns, RX.optNs);
await cl.post('remove', { id: RX.ni, reason: 'Not interested' }); await cl.post('remove', { id: RX.nr, reason: 'No response' }); await cl.post('remove', { id: RX.wrong, reason: 'Wrong number' }); await cl.post('remove', { id: RX.fit, reason: 'Not a fit' });
await cl.post('hold', { id: RX.hold }); await cl.post('hold', { id: RX.holdF, until: locDay(20) });
await cl.post('remove', { id: RX.opt, reason: 'Asked not to be contacted' });
await cl.post('remove', { id: RX.optNs, reason: 'Asked not to be contacted' }); await cl.post('restore', { id: RX.optNs });
ok((await cl.get('applicant', { id: RX.optNs })).a.opted_out === 1, 'asking not to be contacted marks them opted out, and it stays after Bring back');
const old = ['ns', 'ni', 'nr', 'hold', 'holdF', 'wrong', 'fit', 'opt', 'optNs'].map((k) => RX[k]);
sql(`UPDATE applicants SET updated = ? WHERE id IN (${old.join(',')})`, NOW() - 31 * 86400);
await sweepNow();
ok(old.every((id) => sql('SELECT status FROM applicants WHERE id = ?', id)[0].status !== 'react'), 'with the rule off, nobody is reactivated');
await own.post('locsave', { loc: L1, settings: { reactivate: { on: true, days: 30 } } });
await sweepNow();
const stOf = (id) => sql('SELECT status, react_n FROM applicants WHERE id = ?', id)[0];
ok(['ns', 'ni', 'nr', 'hold'].every((k) => stOf(RX[k]).status === 'react' && stOf(RX[k]).react_n === 1), 'No-show, Not interested, No response and On hold come back as Reactivation after 30 days', JSON.stringify(['ns', 'ni', 'nr', 'hold'].map((k) => stOf(RX[k]))));
ok(stOf(RX.holdF).status === 'hold' && stOf(RX.wrong).status === 'removed' && stOf(RX.fit).status === 'removed', 'never a later hold date or another removal reason');
ok(stOf(RX.opt).status === 'removed' && stOf(RX.optNs).status === 'noshow', 'never anyone who opted out');
ok(['ns', 'ni', 'nr', 'hold'].every((k) => sql("SELECT COUNT(*) AS n FROM outbox WHERE app_id = ? AND trig = 'reactivation'", RX[k])[0].n >= 1) && Number(sql(`SELECT COUNT(*) AS n FROM outbox WHERE app_id IN (${RX.opt},${RX.optNs}) AND trig = 'reactivation'`)[0].n) === 0, 'each gets the Reactivation template (held); the opted-out get nothing');
{ const qa = await queueAll(); ok(['ns', 'ni', 'nr', 'hold'].every((k) => qa.includes(RX[k])), 'they are on the call list'); }
await sweepNow(); ok(stOf(RX.ns).react_n === 1, 'the sweep does not reactivate twice');
await cl.post('remove', { id: RX.man, reason: 'No response' });
const rman = await cl.post('reactivate', { id: RX.man }); ok(rman.a.status === 'react' && rman.a.history.some((x) => x.kind === 'reactivated'), 'Reactivate by hand');
ok((await cl.post('reactivate', { id: RX.wrong })).status === 400 && (await cl.post('reactivate', { id: RX.opt })).status === 400 && (await cl.post('reactivate', { id: RX.optNs })).status === 400, 'by hand too: never other reasons or the opted out');
{ const src = (await own.get('report', { loc: L1, kind: 'source' })).report.rows.find((x) => x[0] === 'Reactivation'); ok(src && src[2] === 5, 'Reactivation is its own source in the Source report', JSON.stringify(src)); }
ok(/"reactivated":0/.test(php(['hire.php', 'sweep'])), 'php hire.php sweep runs it from the command line');
await own.post('locsave', { loc: L1, settings: { reactivate: { on: false } } });

section('additions 10: missed-call text back (phase-2 stub)');
const MC = await newApp('Test Applicant Sixty', '303-555-0160', 'test.sixty@example.com');
ok((await own.get('loc', { loc: L1 })).loc.settings.missedCall.on === false, 'off by default');
{ const r = await cl.post('missedcall', { loc: L1, number: '(303) 555-0160' }); ok(r.on === false && r.queued === 0, 'off: nothing written'); }
await own.post('locsave', { loc: L1, settings: { missedCall: { on: true } } });
{ const r = await cl.post('missedcall', { loc: L1, number: '(303) 555-0160' }); const m = sql("SELECT channel, status, body FROM outbox WHERE app_id = ? AND trig = 'missedcall'", MC);
  ok(r.found && r.id === MC && r.queued === 1 && m.length === 1 && m[0].channel === 'text' && /^held: missed-call text back is phase 2/.test(m[0].status) && /Hi Test, this is Surge – Englewood/.test(m[0].body), 'on: finds the applicant by number, the text waits in the outbox (held)', JSON.stringify(m)); }
ok((await cl.post('missedcall', { loc: L1, number: '303-555-0199' })).found === false, 'an unknown number: nothing written');
ok((await iv.post('missedcall', { loc: L1, number: '303-555-0160' })).status === 403, 'for callers and admins');
{ const out = php(['hire.php', 'missedcall', '--loc', 'surge-englewood', '--from', '3035550160']); const j = JSON.parse(out); ok(j.ok && j.queued === 1 && j.id === MC && !/Sixty|example/.test(out), 'the command-line entry works and prints ids and counts only'); }
ok((await cl.post('missedcall', { loc: L1, number: '303-555-0157' })).queued === 0, 'nothing for someone who opted out');
await own.post('locsave', { loc: L1, settings: { missedCall: { on: false } } });
ok((await own.post('tplsave', { loc: L1, tkey: 'missedcall', name: 'Missed call (text back)', subject: '', body: '', text: 'Hi {first_name}, sorry we missed you.' })).ok, 'the missed-call template is editable');

section('reports (a fixed fixture in its own location)');
const LF = (await own.post('loccreate', { name: 'Test Fixture', tz: 'America/Denver' })).id;
const fr = (await own.get('loc', { loc: LF })).loc.rounds;
const T0 = Math.floor(new Date('2026-11-02T12:00:00-07:00').getTime() / 1000), DAY = 86400;
const mk = (name, src, det, at, extra = {}) => { sql(`INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, applied_at, status, processed_at, booked_by, hired_at, left_at, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  LF, name, '', '', 'Sales representative', src, det, at, extra.status || 'processed', 'processed' in extra ? extra.processed : at, extra.bookedBy || '', extra.hired ?? null, extra.left ?? null, '{}', at, at); return Number(sql('SELECT MAX(id) AS id FROM applicants')[0].id); };
const mkIv = (app, round, start, status, by) => sql('INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, booked_by, booked_at) VALUES (?,?,?,?,?,?,?,?)', app, LF, round, start, 60, status, by, start - DAY);
const mkCall = (app, at, by, outcome) => sql('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', app, LF, at, by, outcome, '');
const f1 = mk('Test Fixture 1', 'Indeed', 'Ad A', T0, { bookedBy: 'Caller A', hired: T0 + 3 * DAY, left: T0 + 20 * DAY });
const f2 = mk('Test Fixture 2', 'Indeed', 'Ad A', T0, { bookedBy: 'Caller A' });
const f3 = mk('Test Fixture 3', 'Indeed', 'Ad B', T0 + DAY, { bookedBy: 'Caller B' });
const f4 = mk('Test Fixture 4', 'Facebook ads', '', T0 + DAY, { status: 'new', processed: null });
mkIv(f1, fr[0].id, T0 + DAY, 'showed', 'Caller A'); mkIv(f1, fr[1].id, T0 + 2 * DAY, 'showed', 'Caller A');
mkIv(f2, fr[0].id, T0 + DAY, 'noshow', 'Caller A'); mkIv(f3, fr[0].id, T0 + DAY, 'showed', 'Caller B');
mkCall(f1, T0, 'Caller A', 'noanswer'); mkCall(f1, T0 + 100, 'Caller A', 'booked'); mkCall(f2, T0, 'Caller A', 'lm1'); mkCall(f2, T0 + 100, 'Caller A', 'booked'); mkCall(f3, T0, 'Caller B', 'booked'); mkCall(f4, T0, 'Caller B', 'notint');
await own.post('spendsave', { loc: LF, month: '2026-11', source: 'Indeed', amount: 300 });
const rep = async (kind, by = 'day') => (await own.get('report', { loc: LF, kind, from: '2026-11-01', to: '2026-11-30', by })).report;
const rs = await rep('show');
const row = (r, ...k) => r.rows.find((x) => k.every((v, i) => x[i] === v));
ok(JSON.stringify(row(rs, '2026-11-03', '1st interview')) === JSON.stringify(['2026-11-03', '1st interview', 3, 2, 1, 0, '67%']) && JSON.stringify(row(rs, 'Total')) === JSON.stringify(['Total', '', 4, 3, 1, 0, '75%']), 'show rate by day and round', JSON.stringify(rs.rows));
const rw = await rep('show', 'week'); ok(row(rw, '2026-11-02', '1st interview')?.[2] === 3, 'show rate by week');
const rsrc = await rep('source');
ok(JSON.stringify(row(rsrc, 'Indeed', '(all)')) === JSON.stringify(['Indeed', '(all)', 3, 3, '100%', 3, '100%', 2, '67%', 1, '50%', '300.00', '100.00', '150.00', '300.00']), 'source: counts, conversion and cost per application, show, hire', JSON.stringify(row(rsrc, 'Indeed', '(all)')));
ok(JSON.stringify(row(rsrc, 'Indeed', 'Ad A').slice(0, 11)) === JSON.stringify(['Indeed', 'Ad A', 2, 2, '100%', 2, '100%', 1, '50%', 1, '100%']), 'source: per ad');
ok(row(rsrc, 'Facebook ads', '(all)')[2] === 1 && row(rsrc, 'Facebook ads', '(all)')[3] === 0, 'source: an unprocessed application');
const ra = await rep('activity');
ok(JSON.stringify(row(ra, 'Caller A').slice(0, 8)) === JSON.stringify(['Caller A', 4, 2, 1, 3, 2, 1, '67%']) && JSON.stringify(row(ra, 'Caller B').slice(0, 8)) === JSON.stringify(['Caller B', 2, 2, 0, 1, 1, 0, '100%']), 'activity per caller', JSON.stringify(ra.rows));
const rb = await rep('bookedby');
ok(JSON.stringify(row(rb, 'Caller A').slice(0, 7)) === JSON.stringify(['Caller A', 2, 1, '50%', 1, 1, '50%']), 'booked by', JSON.stringify(rb.rows));
const rr = await rep('retention');
ok(JSON.stringify(rr.rows[0].slice(0, 6)) === JSON.stringify(['2026-11', 1, 0, '1 of 1 (100%)', '0 of 1 (0%)', 'not yet']), 'retention: 7 / 30 / 90 days', JSON.stringify(rr.rows));
const csvR = await own.raw('report', { loc: LF, kind: 'activity', from: '2026-11-01', to: '2026-11-30', csv: '1' });
const csvT = await csvR.text(); ok(/text\/csv/.test(csvR.headers.get('content-type')) && csvT.split('\n')[0].startsWith('Caller,Calls,Connected,"Left messages",Booked,"Their bookings showed",No-show,"Show rate"') && /"Caller A",4,2,1,3,2,1,67%/.test(csvT), 'a report downloads as CSV', csvR.headers.get('content-type') + ' ' + csvT);

section('resume batches (9 Dec): upload, the background read, the queue');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let RQB = 0, RQA2 = 0; const A2id = () => RQA2;
{
  const bt = await cl.post('rqbatch', { loc: L1, name: 'Test batch', source: 'Indeed', job: 'Sales representative', notes: 'Met at the test fair' });
  ok(bt.ok && bt.id > 0, 'a caller makes a batch (name, notes, job board, job)'); RQB = bt.id;
  ok((await iv.post('rqbatch', { loc: L1, name: 'x' })).status === 403 && (await iv.get('rqbatches', { loc: L1 })).status === 403, 'an interviewer cannot use resume batches');
  ok((await a2.get('rqbatches', { loc: L1 })).status === 403, 'nor someone from another location');
  ok((await cl.post('rqbatch', { loc: L1, source: 'Nowhere' })).status === 400, 'the job board comes from the location\'s list');
  const rtf = '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}{\\*\\generator Test}\\f0 Test Rtfperson\\par test.rtf@example.com\\par Cell: (303) 555-0163\\par}';
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const F = [['Test_Pdfperson_resume.pdf', makePdf(['TEST PDFPERSON', 'test.pdf@example.com | Cell: 720-555-0130', 'Englewood, CO 80110'])],
    ['docx-person.docx', docx(['Test Docxperson', 'test.docx@example.com', '(970) 555-0132'])],
    ['txt-person.txt', 'Name: Test Txtperson\nPhone: 719.555.0133\nEmail: test.txt@example.com\n'], ['rtf-person.rtf', rtf], ['scan.png', png],
    ['Jamie_Testcase_Resume.pdf', makePdf(['Objective: steady work', 'Skills: phones and people'])], ['pdf-again.pdf', makePdf(['Test Pdfperson', 'test.pdf@example.com'])],
    ['three.pdf', makePdf(['Test Threeagain', 'test.three@example.com', '(720) 555-0177'])], ['five.pdf', makePdf(['Test Fiveagain', 'test.five@example.com'])],
    ['tool.exe', 'MZ'], ['fake.pdf', 'hello'], ['big.pdf', Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 10)])]];
  const fd = new FormData(); fd.append('batch', RQB); for (const [n, d] of F) fd.append('files[]', new Blob([d]), n);
  const up = await cl.call('rqupload', {}, fd);
  const errs = Object.fromEntries(up.results.filter((x) => x.error).map((x) => [x.file, x.error]));
  ok(up.ok && up.results.filter((x) => x.id).length === 9, 'nine resumes in (PDF, DOCX, TXT, RTF, PNG)', JSON.stringify(errs));
  ok(/Only PDF, DOC, DOCX, TXT, RTF or PNG/.test(errs['tool.exe']) && /not a real PDF/.test(errs['fake.pdf']) && /up to 5 MB/.test(errs['big.pdf']), 'wrong type, a fake PDF and over 5 MB are refused', JSON.stringify(errs));
  const st = sql('SELECT r.readst, f.app_id, f.stored FROM rqueue r JOIN files f ON f.id = r.file_id WHERE r.batch_id = ?', RQB);
  ok(st.every((x) => x.app_id === null) && st.every((x) => existsSync(join(DATA, 'files', String(L1), x.stored))) && !existsSync(join(APP, 'files')), 'stored under the data folder, not yet on anyone');
  let bs; for (let i = 0; i < 30; i++) { bs = (await cl.get('rqbatches', { loc: L1 })).batches.find((x) => x.id === RQB); if (!bs.queued) break; await sleep(200); }
  ok(bs.files === 9 && bs.queued === 0 && bs.read === 9 && bs.saved === 0 && bs.removed === 0, 'the background read finishes; the summary counts files, read, saved, removed', JSON.stringify(bs));
  const rows = (await cl.get('rqlist', { loc: L1, batch: RQB })).rows; const by = (n) => rows.find((x) => x.file.name === n);
  ok(rows.length === 9 && rows.every((x) => x.notes === 'Met at the test fair' && x.source === 'Indeed' && x.job === 'Sales representative'), 'the batch notes, job board and job are on every resume');
  const f1 = by('Test_Pdfperson_resume.pdf'), f2 = by('docx-person.docx'), f3 = by('txt-person.txt'), f4 = by('rtf-person.rtf'), f5 = by('scan.png'), f6 = by('Jamie_Testcase_Resume.pdf');
  ok(f1.first === 'Test' && f1.last === 'Pdfperson' && f1.email === 'test.pdf@example.com' && f1.phone === '+17205550130', 'PDF read: an all-capitals name in Title Case, email, the cell number', JSON.stringify([f1.first, f1.last, f1.email, f1.phone]));
  ok(f2.first === 'Test' && f2.last === 'Docxperson' && f2.phone === '+19705550132', 'DOCX read', JSON.stringify([f2.first, f2.last, f2.phone]));
  ok(f3.first === 'Test' && f3.last === 'Txtperson' && f3.email === 'test.txt@example.com' && f3.phone === '+17195550133', 'TXT read ("Name:" line)', JSON.stringify([f3.first, f3.last, f3.email, f3.phone]));
  ok(f4.first === 'Test' && f4.last === 'Rtfperson' && f4.email === 'test.rtf@example.com' && f4.phone === '+13035550163', 'RTF read (our own reader)', JSON.stringify([f4.first, f4.last, f4.email, f4.phone]));
  ok(f5.readst === 'none' && !f5.first && !f5.last && !f5.email && !f5.phone, 'PNG: into the queue with empty fields (no OCR)');
  ok(f6.first === 'Jamie' && f6.last === 'Testcase' && f6.readst === 'done', 'no name in the text: from the file name', JSON.stringify([f6.first, f6.last]));
  const it1 = (await cl.get('rqitem', { id: f1.id })).item;
  ok(/test\.pdf@example\.com/.test(it1.text) && it1.file.ext === 'pdf' && Array.isArray(it1.dups), 'one resume: its text, file and duplicate check');
  const inl = await cl.raw('file', { fid: it1.file.id, inline: '1' });
  ok(inl.status === 200 && /^inline/.test(inl.headers.get('content-disposition') || '') && /application\/pdf/.test(inl.headers.get('content-type')), 'the PDF opens inline (shown large, or in a new tab)');
  ok((await iv.raw('file', { fid: it1.file.id })).status === 403 && (await a2.get('rqitem', { id: f1.id })).status === 403, 'a resume still in the queue is only for admins and callers of the location');
  /* edits */
  ok((await cl.post('rqedit', { id: f5.id, fields: { email: 'not an email' } })).status === 400, 'a bad email is refused');
  const e5 = await cl.post('rqedit', { id: f5.id, fields: { first: 'Test', last: 'Pngperson', phone: '303.555.0164', rating: 3, notes: 'Typed from the image' } });
  ok(e5.item.phone === '+13035550164' && e5.item.phoneShow === '(303) 555-0164' && e5.item.rating === 3 && e5.item.notes === 'Typed from the image', 'fields typed in; the phone normalised');
  ok((await cl.post('rqedit', { id: f5.id, fields: { source: 'Nowhere' } })).status === 400 && (await cl.post('rqedit', { id: f5.id, fields: { source: 'None' } })).item.source === 'None', 'the job board: the list or None');
  /* Save to the call list: a new person */
  const s2 = await cl.post('rqsave', { id: f2.id, fields: { rating: 4, notes: 'Good energy', send_email: 1, send_text: 1 } });
  ok(s2.ok && s2.saved && !s2.merged && s2.queued === 2, 'Save to the call list (email and text ticked: both written)', JSON.stringify(s2));
  const A2 = (await cl.get('applicant', { id: s2.id })).a; RQA2 = s2.id;
  ok(A2.status === 'processed' && A2.name === 'Test Docxperson' && A2.phone === '+19705550132' && A2.source === 'Indeed' && A2.source_detail === 'Resume batch: Test batch' && A2.job === 'Sales representative', 'the applicant: processed, on the call list, with the job board and batch', JSON.stringify([A2.status, A2.source, A2.source_detail]));
  ok(A2.rating === 4 && A2.notes === 'Good energy' && A2.vetted_by === 'Test Caller' && A2.files.length === 1 && /test\.docx@example\.com/.test(A2.files[0].text), 'stars, notes, vetted by and the resume go with them');
  ok(A2.outbox.length === 2 && A2.outbox.every((m) => m.trig === 'outreach' && /^held/.test(m.status)) && A2.outbox.some((m) => m.channel === 'text' && /phase 2/.test(m.status)), 'the First outreach waits in the outbox (held; text phase 2)');
  ok(A2.history.some((x) => x.kind === 'applied' && x.data.via === 'resume batch'), 'through the desk\'s normal intake (history: applied via resume batch)');
  ok((await cl.post('rqsave', { id: f2.id, fields: {} })).status === 400, 'a saved resume is out of the queue');
  const s3 = await cl.post('rqsave', { id: f3.id, fields: { send_email: 0, send_text: 0 } }); ok(s3.saved && s3.queued === 0, 'neither ticked: nothing written');
  /* the duplicate check: someone already on the desk */
  const f8 = by('three.pdf'); const d8 = await cl.post('rqsave', { id: f8.id, fields: {} });
  ok(!d8.saved && d8.dup?.length >= 1 && d8.dup[0].why.includes('same email'), 'a match on the desk is shown before saving', JSON.stringify(d8));
  const into = d8.dup[0].id, before = (await cl.get('applicant', { id: into })).a;
  const m8 = await cl.post('rqsave', { id: f8.id, fields: {}, dupChoice: 'merge', mergeInto: into }); const after = (await cl.get('applicant', { id: into })).a;
  ok(m8.saved && m8.merged && m8.id === into && after.files.length === before.files.length + 1 && after.status === before.status && after.outbox.length === before.outbox.length, 'Merge: the resume goes on their record; status kept; nothing written to the outbox');
  ok(after.history.some((x) => x.kind === 'note' && x.data.note === 'Met at the test fair'), 'Merge: the notes go into their history');
  /* Remove (with a reason), the Removed list, Restore */
  ok((await cl.post('rqremove', { id: f6.id, reason: 'Made up' })).status === 400, 'Remove needs a reason from the list');
  const rm6 = await cl.post('rqremove', { id: f6.id, reason: 'Not a fit', note: 'Test note' });
  ok(rm6.item.status === 'removed' && rm6.item.removed_reason === 'Not a fit' && rm6.item.removed_by === 'Test Caller', 'Remove resume (with a reason)');
  ok((await cl.get('rqlist', { loc: L1, view: 'removed' })).rows.some((x) => x.id === f6.id) && !(await cl.get('rqlist', { loc: L1 })).rows.some((x) => x.id === f6.id), 'it moves to the Removed list');
  ok((await cl.post('rqrestore', { id: f6.id })).item.status === 'open', 'Restore brings it back');
  /* Remove duplicates in the queue */
  const dd = await cl.post('rqdedupe', { loc: L1, batch: RQB });
  ok(dd.count === 2 && dd.inQueue === 1 && dd.onDesk === 1 && dd.removed === 0, 'duplicates counted first: one twice in the queue, one already on the desk', JSON.stringify(dd));
  const dd2 = await cl.post('rqdedupe', { loc: L1, batch: RQB, go: 1 }); const rmv = (await cl.get('rqlist', { loc: L1, view: 'removed', batch: RQB })).rows;
  ok(dd2.removed === 2 && rmv.some((x) => x.file.name === 'pdf-again.pdf' && x.removed_reason === 'Duplicate' && /in the queue/.test(x.removed_note)) && rmv.some((x) => x.file.name === 'five.pdf' && /on the desk/.test(x.removed_note)), 'then removed as Duplicate, saying what they matched');
  ok(!rmv.some((x) => x.file.name === 'Test_Pdfperson_resume.pdf'), 'the first of the pair stays in the queue');
  /* Skip on a match: removed as a duplicate */
  await cl.post('rqrestore', { id: rmv.find((x) => x.file.name === 'five.pdf').id });
  const sk = await cl.post('rqsave', { id: rmv.find((x) => x.file.name === 'five.pdf').id, fields: {}, dupChoice: 'skip' }); ok(sk.skipped === true, 'Skip on a match removes the resume as a duplicate');
  bs = (await cl.get('rqbatches', { loc: L1 })).batches.find((x) => x.id === RQB);
  ok(bs.files === 9 && bs.saved === 3 && bs.removed === 2 && bs.read === 4 && bs.queued === 0, 'the batch summary adds up', JSON.stringify(bs));
  /* a batch holds 100 */
  sql(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 90) INSERT INTO rqueue (batch_id, loc_id, file_id, status, readst, by, at, updated) SELECT ?, ?, 0, 'removed', 'none', 'test', 0, 0 FROM n`, RQB, L1);
  const fd2 = new FormData(); fd2.append('batch', RQB); fd2.append('files[]', new Blob([makePdf(['Test Hundred'])]), 'hundred.pdf'); fd2.append('files[]', new Blob([makePdf(['Test Hundredone'])]), 'hundredone.pdf');
  const u2 = await cl.call('rqupload', {}, fd2); ok(u2.results[0].id && /up to 100/.test(u2.results[1].error || ''), 'a batch holds up to 100 files', JSON.stringify(u2.results));
  sql("DELETE FROM rqueue WHERE batch_id = ? AND file_id = 0", RQB);
  /* the CLI reader */
  const bt2 = await cl.post('rqbatch', { loc: L1, name: 'CLI batch', source: 'None' }); const fd3 = new FormData(); fd3.append('batch', bt2.id); fd3.append('files[]', new Blob(['Test Clireader\ntest.cli@example.com\n']), 'cli.txt'); await cl.call('rqupload', {}, fd3);
  sql("UPDATE rqueue SET readst = 'wait', first = '', last = '' WHERE batch_id = ?", bt2.id);
  ok(JSON.parse(php(['hire.php', 'readq'])).read >= 1 && sql('SELECT first, readst, source FROM rqueue WHERE batch_id = ?', bt2.id)[0].first === 'Test', '`php hire.php readq` reads what is waiting; job board None');
  const exq = await own.raw('export', { loc: L1 }); writeFileSync(join(D, 'export-rq.zip'), Buffer.from(await exq.arrayBuffer()));
  const zq = execFileSync('unzip', ['-l', join(D, 'export-rq.zip')]).toString(), qcsv = execFileSync('unzip', ['-p', join(D, 'export-rq.zip'), 'resume-queue.csv']).toString();
  ok(/resume-queue\/\d+-scan\.png/.test(zq) && /Test batch/.test(qcsv) && /Pngperson/.test(qcsv), 'the export has the resume queue (list and files)');
}

section('Cai\'s email templates (9 Dec)');
{
  const t0 = Object.fromEntries((await own.get('templates', { loc: L1 })).templates.map((t) => [t.tkey, t]));
  ok(t0.outreach && t0.outreach.name === 'First outreach', 'every location has a First outreach template');
  const slug = (await own.get('loc', { loc: L1 })).loc.slug;
  sql("UPDATE locations SET settings = json_set(settings, '$.phone', '') WHERE id = ?", L1);   /* her number is filled where the phone is empty */
  const ap = JSON.parse(php(['hire.php', 'surgetemplates', '--loc', slug]));
  ok(ap.ok && JSON.stringify(ap.settingsFilled) === '["cadence","questionnaire","phone","directions"]', 'applied; the call-list sequence on; only the empty directions filled (the address set earlier stays)', JSON.stringify(ap));
  const L = (await own.get('loc', { loc: L1 })).loc; ok(L.settings.address === '100 Test Street, Englewood' && /Park in either lot/.test(L.settings.directions), 'the address is kept; the directions set');
  const t1 = Object.fromEntries((await own.get('templates', { loc: L1 })).templates.map((t) => [t.tkey, t]));
  const want = { ['booked:' + R[0].id]: /^We saved you a seat, \{first_name\}!/, ['booked:' + R[1].id]: /^Round Two \{first_name\}, Let's Do This!/, ['booked:' + R[2].id]: /^One more convo, \{first_name\} \| Meeting/,
    ['booked:' + R[3].id]: /^Welcome to the Team, \{first_name\}!/, reactivation: /^Knock Knock/, lm2: /^We'll take that as a maybe/, noshow: /^Should we try that again\?/, outreach: /^Your application didn't go unnoticed, \{first_name\}!/,
    'free:previous-application': /^In regards to your previous application/, 'free:follow-up': /^Following up on your previous application/ };
  ok(Object.entries(want).every(([k, re]) => re.test(t1[k]?.subject || '')), 'each of her ten emails on its trigger', JSON.stringify(Object.fromEntries(Object.keys(want).map((k) => [k, t1[k]?.subject]))));
  ok(t1.lm1.body === t0.lm1.body && t1.lm1.text === t0.lm1.text && t1['booked:' + R[1].id].text === t0['booked:' + R[1].id].text && t1['booked:' + R[0].id].text !== t0['booked:' + R[0].id].text, 'the text step changes only where she wrote one (Booked, 1st interview); other texts and the Left message 1 email stay');
  ok(!Object.values(t1).some((t) => /Out of office|Banner|Surge Logo|\[tel:/.test(t.subject + t.body)), 'no out-of-office, images or link targets');
  const allE = Object.values(t1).map((t) => t.subject + '\n' + t.body + '\n' + t.text).join('\n=====\n');
  ok(/With our growth, we are looking/.test(t1['free:previous-application'].body) && !/Wit's|wew |72—719|\(720\)719|303\) 917/.test(allE), 'Cai 9 Dec corrections: her typos fixed (Wit\'s/wew, 72—719-5495, the odd phone formats)');
  ok(!/gmail|axonjoz/i.test(allE) && t1['booked:' + R[3].id].body.includes('lance@surgeftw.com'), 'Lance\'s personal email is gone; lance@surgeftw.com instead');
  ok(!/preliminary/i.test(t1.noshow.body + t1.noshow.subject + t1.noshow.text) && /scheduled for an interview with our hiring team/.test(t1.noshow.body), 'the no-show email no longer says "preliminary"');
  ok(['booked:' + R[1].id, 'booked:' + R[2].id, 'booked:' + R[3].id, 'booked:' + R[0].id, 'noshow', 'reactivation', 'outreach', 'lm2', 'free:previous-application', 'free:follow-up'].every((k) => /720-719-5495/.test(t1[k].body)), 'the number 720-719-5495 is on every email that carries a number or signature');
  ok(/Paige/.test(t1['booked:' + R[2].id].body) && /\{questionnaire_link\}/.test(t1['booked:' + R[2].id].body) && /\{questionnaire_link\}/.test(t1['booked:' + R[2].id].text) && !/\{questionnaire_link\}/.test(t1['booked:' + R[0].id].body), 'the questionnaire link is inside the Final Round confirmation (email and text) and nowhere else in the bookings');
  ok((await own.get('loc', { loc: L1 })).loc.settings.phone === '720-719-5495', 'the location phone is 720-719-5495, so {phone} is hers everywhere');
  sql("UPDATE locations SET settings = json_set(settings, '$.phone', '303-555-0100') WHERE id = ?", L1);
  const pv1 = (await own.post('tplpreview', { loc: L1, tkey: 'booked:' + R[0].id, id: A4.id })).preview;
  ok(/^Hi Test,/.test(pv1.body) && /at \w+day, \w+ \d+, 20\d\d \d{1,2}:\d\d (AM|PM)\n/.test(pv1.body) && /Office Address:\n100 Test Street, Englewood\n/.test(pv1.body) && /Parking Instructions:\nPark in either lot/.test(pv1.body), 'merged: first name, the date and time in full, the address and directions settings', pv1.body.slice(0, 600));
  ok(/Surge Inc\n720-719-5495$/.test(pv1.body) && !/Thanks,\nSurge – Englewood/.test(pv1.body), 'her own sign-off; no "Thanks, <location>" added');
  const pv2 = (await own.post('tplpreview', { loc: L1, tkey: 'outreach', id: A2id() })).preview;
  ok(/applied for through Indeed\./.test(pv2.body) && pv2.subject === "Your application didn't go unnoticed, Test!", 'the job board they applied through', pv2.subject);
  const ap2 = JSON.parse(php(['hire.php', 'surgetemplates', '--loc', slug])); ok(ap2.ok && ap2.settingsFilled.length === 0 && sql("SELECT COUNT(*) AS n FROM kv WHERE k LIKE 'templates.before-surge.%'")[0].n >= 1, 'running it again is harmless; the earlier templates are kept in kv');
  /* the queue's Send email now writes her outreach */
  const open = (await cl.get('rqlist', { loc: L1, batch: RQB })).rows.find((x) => x.file.name === 'scan.png');
  const s5 = await cl.post('rqsave', { id: open.id, fields: { send_email: 1, send_text: 0, source: 'Facebook ads', email: 'test.png@example.com' } }); const A5 = (await cl.get('applicant', { id: s5.id })).a;
  ok(s5.saved && A5.outbox.length === 1 && A5.outbox[0].channel === 'email' && A5.outbox[0].subject === "Your application didn't go unnoticed, Test!" && /through Facebook ads\./.test(A5.outbox[0].body) && /^held/.test(A5.outbox[0].status), 'saving from the queue writes her outreach email, held');
}

section('Cai\'s call-list sequence (9 Dec): Open, Day 1-3, then reactivation');
{
  const Ls = (await own.get('loc', { loc: L1 })).loc.settings.cadence;
  ok(Ls.on && Ls.steps.map((x) => [x.label, x.day, x.outcome, x.email, x.text].join('/')).join('|') === 'Open / New/0//outreach/cad:open|Day 1/1/lm1//cad:lm1|Day 2/2/lm2/lm2/cad:lm2|Day 3/3/lm3//cad:lm3' && Ls.reactDays === 90 && Ls.workdays.join() === '1,2,3,4,5', 'on for Englewood: Open email + text, Day 1 text, Day 2 email + text, Day 3 text; Mon-Fri; back after 90 days', JSON.stringify(Ls));
  const tp = Object.fromEntries((await own.get('templates', { loc: L1 })).templates.map((t) => [t.tkey, t]));
  ok(tp['cad:lm2'].name === 'Text: Day 2, left message 2' && tp['cad:lm2'].text === '' && tp['cad:lm2'].text_on === 0 && ['cad:open', 'cad:lm1', 'cad:lm3'].every((k) => !/CAI TO WRITE/.test(tp[k].text) && tp[k].body === '' && tp[k].text_on === 1), 'Day 2 has no text (11 Dec: blank, its text off by default); Open, Day 1 and Day 3 are her texts, on', JSON.stringify(tp['cad:lm2']));
  const tpL2 = Object.fromEntries((await own.get('templates', { loc: L2 })).templates.map((t) => [t.tkey, t]));
  ok(tpL2['cad:lm2'].text === '' && tpL2['cad:lm2'].text_on === 0 && tpL2['cad:lm1'].text_on === 1 && tpL2.noshow.text_on === 1, 'a new location: Day 2 text off by default, the others on');
  const days = JSON.parse(php(['-r', `require 'lib.php'; $tz = new DateTimeZone('America/Denver'); $f = (new DateTimeImmutable('2026-12-11 10:00', $tz))->getTimestamp(); $d = fn($n, $w) => (new DateTimeImmutable('@' . cadDay($f, $n, $w, $tz)))->setTimezone($tz)->format('D Y-m-d H:i'); echo json_encode([$d(1, [1,2,3,4,5]), $d(3, [1,2,3,4,5]), $d(1, [1,2,3,4,5,6,7]), $d(0, [1,2,3,4,5])]);`]));
  ok(days.join('|') === 'Mon 2026-12-14 00:00|Wed 2026-12-16 00:00|Sat 2026-12-12 00:00|Fri 2026-12-11 00:00', 'Day 1 is the next work day in the location\'s time zone (in on a Friday: Day 1 Monday, Day 3 Wednesday)', days.join('|'));
  /* Open / New */
  const ad = await cl.post('add', { loc: L1, name: 'Test Sequence', phone: '303-555-0165', email: 'test.seq@example.com', source: 'Indeed', job: 'Sales representative' });
  let A = (await cl.get('applicant', { id: ad.id })).a;
  ok(A.outbox.length === 2 && A.outbox.some((m) => m.channel === 'email' && m.subject === "Your application didn't go unnoticed, Test!" && /through Indeed\./.test(m.body)) && A.outbox.some((m) => m.channel === 'text' && /^Good morning Test, this is /.test(m.body)) && A.outbox.every((m) => /^held/.test(m.status) && /^sequence: Open \/ New/.test(m.trig)), 'a new applicant: the Open step\'s email and text, held');
  ok(A.seq && A.seq.step === 'Day 1' && A.seq.outcome === 'lm1' && A.seq.when === 'ahead', 'next: Day 1 (left message 1)', JSON.stringify(A.seq));
  await cl.post('process', { id: ad.id, fields: {} });
  sql('UPDATE applicants SET applied_at = ? WHERE id = ?', Math.floor(Date.now() / 1000) - 8 * 86400, ad.id);
  const dueL = await cl.get('list', { loc: L1, status: 'sequence' }); const mine = dueL.rows.find((x) => x.id === ad.id);
  ok(mine && mine.seq.step === 'Day 1' && mine.seq.when === 'late' && dueL.rows.every((x) => x.seq && x.seq.when !== 'ahead'), 'the call list: who is due for which step today (or late)', JSON.stringify(mine?.seq));
  /* Day 1 to Day 3 by the call outcomes; a No answer on the way does not remove them */
  await cl.post('call', { id: ad.id, outcome: 'noanswer' });
  let c1 = (await cl.post('call', { id: ad.id, outcome: 'lm1' })).a; const n1 = c1.outbox.filter((m) => /Day 1/.test(m.trig));
  ok(n1.length === 1 && n1[0].channel === 'text' && c1.seq.step === 'Day 2' && c1.next_at !== null, 'Left message 1: Day 1\'s text only; next Day 2 (the follow-up date)', JSON.stringify(n1.map((m) => m.trig)));
  let c2 = (await cl.post('call', { id: ad.id, outcome: 'lm2' })).a; const n2 = c2.outbox.filter((m) => /Day 2/.test(m.trig));
  ok(n2.length === 1 && n2[0].channel === 'email' && /^We'll take that as a maybe/.test(n2[0].subject) && c2.seq.step === 'Day 3', 'Left message 2: Day 2\'s email (her "maybe") only: its text is off, so no text is written', JSON.stringify(n2.map((m) => m.channel)));
  let c3 = (await cl.post('call', { id: ad.id, outcome: 'lm3' })).a; const n3 = c3.outbox.filter((m) => /Day 3/.test(m.trig));
  ok(n3.length === 1 && n3[0].channel === 'text' && c3.status === 'hold' && c3.tries === 4 && c3.hold_until > Date.now() / 1000 + 89 * 86400 && c3.hold_until < Date.now() / 1000 + 91 * 86400 && !c3.seq, 'Left message 3: Day 3\'s text; four tries and not removed; On hold for 90 days', JSON.stringify([c3.status, c3.tries, c3.hold_until]));
  ok(c3.history.some((x) => x.kind === 'call' && /reactivation email in 90 days/.test(x.data.sequence || '')), 'the history says when they come back');
  /* 90 days later: back on the call list with the Reactivation template, due */
  const past = Math.floor(Date.now() / 1000) - 60; sql("UPDATE applicants SET hold_until = ?, extra = json_set(extra, '$.cadReact', ?) WHERE id = ?", past, past, ad.id);
  ok(JSON.parse(php(['hire.php', 'sweep'])).reactivated >= 1, 'the sweep brings them back');
  A = (await cl.get('applicant', { id: ad.id })).a; const rx = A.outbox.filter((m) => m.trig === 'reactivation');
  ok(A.status === 'react' && A.next_at <= Date.now() / 1000 && rx.some((m) => m.channel === 'email' && /^Knock Knock/.test(m.subject) && /^held/.test(m.status)), 'reactivated: her "Knock Knock" email (held), due on the call list', JSON.stringify([A.status, rx.map((m) => m.subject)]));
  ok(A.seq && A.seq.step === 'Day 1', 'and the sequence starts again from Day 1');
  /* leaving the sequence: an answer, no email, opted out */
  await sleep(1100);
  await cl.post('call', { id: ad.id, outcome: 'callback', at: new Date(Date.now() + 86400e3).toISOString().slice(0, 16) });
  ok(!(await cl.get('applicant', { id: ad.id })).a.seq, 'an answer (call back) takes them out of the sequence');
  const ad2 = await cl.post('add', { loc: L1, name: 'Test Noemail', phone: '303-555-0166', noEmail: 1, source: 'Indeed' });
  const B = (await cl.get('applicant', { id: ad2.id })).a; ok(!B.seq && B.outbox.length === 0, 'No email: not in the sequence, nothing written');
  for (const o of ['lm1', 'lm2']) await cl.post('call', { id: ad2.id, outcome: o });
  const B2 = (await cl.get('applicant', { id: ad2.id })).a; ok(B2.status === 'contacting' && !B2.outbox.some((m) => /^sequence/.test(m.trig)), 'their calls follow the desk\'s own rule, no sequence messages');
  const ad3 = await cl.post('add', { loc: L1, name: 'Test Optout', phone: '303-555-0167', email: 'test.optout@example.com', source: 'Indeed' });
  for (const o of ['lm1', 'lm2', 'lm3']) await cl.post('call', { id: ad3.id, outcome: o });
  sql("UPDATE applicants SET opted_out = 1, hold_until = ?, extra = json_set(extra, '$.cadReact', ?) WHERE id = ?", past, past, ad3.id); php(['hire.php', 'sweep']);
  const C = (await cl.get('applicant', { id: ad3.id })).a; ok(C.status === 'hold' && C.hold_until === null && !C.outbox.some((m) => m.trig === 'reactivation'), 'asked not to be contacted: never brought back; stays On hold for a person', JSON.stringify([C.status, C.hold_until]));
  /* admins edit it per location */
  ok((await own.post('locsave', { loc: L1, settings: { cadence: { steps: [{ label: 'Open', day: 0, email: 'nope' }] } } })).status === 400, 'a step must use a real template');
  ok((await cl.post('locsave', { loc: L1, settings: { cadence: { on: false } } })).status === 403, 'callers cannot change it');
  ok((await own.post('locsave', { loc: L1, settings: { cadence: { reactDays: 30, workdays: [1, 2, 3, 4, 5, 6], steps: [{ label: 'Open', day: 0, email: 'outreach', text: '' }, { label: 'Call 1', day: 2, outcome: 'lm1', email: 'lm1', text: '' }] } } })).ok, 'an admin changes the steps, days and reactivation days');
  const L2s = (await own.get('loc', { loc: L1 })).loc.settings.cadence; ok(L2s.steps.length === 2 && L2s.reactDays === 30 && L2s.workdays.length === 6 && L2s.steps[1].email === 'lm1', 'saved');
  await own.post('locsave', { loc: L1, settings: { cadence: { on: false } } });
  const ad4 = await cl.post('add', { loc: L1, name: 'Test Seqoff', phone: '303-555-0168', email: 'test.seqoff@example.com', source: 'Indeed' });
  ok((await cl.get('applicant', { id: ad4.id })).a.outbox.length === 0 && !(await cl.get('applicant', { id: ad4.id })).a.seq, 'off: nothing written at intake, no steps shown');
  await own.post('locsave', { loc: L1, settings: { cadence: { on: true, reactDays: 90, workdays: [1, 2, 3, 4, 5], steps: Ls.steps } } });
  /* the resume queue's ticks start from the sequence's first step */
  const bt3 = await cl.post('rqbatch', { loc: L1, name: 'Seq batch', source: 'ZipRecruiter' }); const fd4 = new FormData(); fd4.append('batch', bt3.id); fd4.append('files[]', new Blob(['Test Queueseq\ntest.queueseq@example.com\n(720) 555-0169\n']), 'q.txt');
  const u4 = await cl.call('rqupload', {}, fd4); const it4 = (await cl.get('rqitem', { id: u4.results[0].id })).item;
  ok(it4.send_email === 1 && it4.send_text === 1, 'resume queue: Send email and Send text start ticked (the Open step has both)');
  const s4 = await cl.post('rqsave', { id: it4.id, fields: {} }); const Q = (await cl.get('applicant', { id: s4.id })).a;
  ok(s4.queued === 2 && Q.outbox.every((m) => /^sequence: Open/.test(m.trig) && /^held/.test(m.status)) && Q.seq?.step === 'Day 1', 'saved from the queue: the Open step written (held); next Day 1');
}

section('Per-step text on/off (11 Dec, Cai)');
{
  const tget = async () => Object.fromEntries((await own.get('templates', { loc: L1 })).templates.map((t) => [t.tkey, t]));
  let tp = await tget(); const d1 = tp['cad:lm1'];
  ok((await cl.post('tplsave', { loc: L1, tkey: 'cad:lm1', name: d1.name, subject: '', body: '', text: d1.text, textOn: false })).status === 403, 'callers cannot switch a text');
  ok((await own.post('tplsave', { loc: L1, tkey: 'cad:lm1', name: d1.name, subject: '', body: '', text: d1.text, textOn: false })).ok, 'an admin switches Day 1\'s text off');
  tp = await tget(); ok(tp['cad:lm1'].text_on === 0 && tp['cad:lm1'].text === d1.text, 'off, and her wording is kept for later');
  const off = await cl.post('add', { loc: L1, name: 'Test Textoff', phone: '303-555-0194', email: 'test.textoff@example.com', source: 'Indeed' });
  await cl.post('process', { id: off.id, fields: {} });
  const o1 = (await cl.post('call', { id: off.id, outcome: 'lm1' })).a;
  ok(!o1.outbox.some((m) => /Day 1/.test(m.trig)) && o1.seq?.step === 'Day 2', 'Day 1 text off: nothing written for that step (no text, nothing missing); the sequence moves on', JSON.stringify(o1.outbox.map((m) => m.trig + ' ' + m.channel)));
  const pvOff = (await own.post('tplpreview', { loc: L1, tkey: 'cad:lm1' })).preview; ok(pvOff.text === '', 'the preview of a switched-off text is empty');
  ok((await own.post('tplsave', { loc: L1, tkey: 'cad:lm1', name: d1.name, subject: '', body: '', text: d1.text })).ok && (await tget())['cad:lm1'].text_on === 0, 'a save that leaves the switch out keeps it as it was');
  ok((await own.post('tplsave', { loc: L1, tkey: 'cad:lm1', name: d1.name, subject: '', body: '', text: d1.text, textOn: true })).ok && (await tget())['cad:lm1'].text_on === 1, 'switched back on');
  const on = await cl.post('add', { loc: L1, name: 'Test Texton', phone: '303-555-0195', email: 'test.texton@example.com', source: 'Indeed' });
  await cl.post('process', { id: on.id, fields: {} });
  const o2 = (await cl.post('call', { id: on.id, outcome: 'lm1' })).a; const t2 = o2.outbox.filter((m) => /Day 1/.test(m.trig));
  ok(t2.length === 1 && t2[0].channel === 'text' && /^held: texting is phase 2/.test(t2[0].status), 'on again: Day 1\'s text is written, and held (texting as a whole is still off)');
  const o3 = (await cl.post('call', { id: on.id, outcome: 'lm2' })).a; ok(!o3.outbox.some((m) => /Day 2/.test(m.trig) && m.channel === 'text'), 'Day 2 still writes no text');
  /* texting as a whole stays off: every text anywhere is held or cancelled, never sent; the scheduler's SMS stays off; email.send stays false */
  const tx = sql("SELECT status, COUNT(*) AS n FROM outbox WHERE channel = 'text' GROUP BY status");
  ok(tx.length > 0 && tx.every((r) => /^held/.test(r.status) || r.status === 'cancelled'), 'global texting off: no text in the outbox is anything but held (or cancelled)', JSON.stringify(tx));
  ok((await own.get('loc', { loc: L1 })).loc.settings.email.send === false && !/sendText|smsSend|twilio/i.test(readFileSync(join(APP, 'api', 'lib.php'), 'utf8')), 'nothing in the desk sends a text; email sending stays off');
  const pg = readFileSync(join(APP, 'index.html'), 'utf8'); ok(/id="tpton"/.test(pg) && /textOn: \$\('#tpton'\)\.checked/.test(pg), 'the page: a Text on switch in Admin, Templates, saved with the template');
}

section('Cai\'s texts (9 Dec) and the round questionnaire (9 Dec)');
{
  const tp = Object.fromEntries((await own.get('templates', { loc: L1 })).templates.map((t) => [t.tkey, t]));
  ok(tp['cad:open'].text.startsWith('Good morning {first_name}, this is {caller_first_name} with {location}. You applied for the {job} role through {job_board}') && tp['cad:lm1'].text.includes("reply 'Y'") && tp['cad:lm3'].text.startsWith('Hey {first_name}, I\'m reaching out again'), 'Open, Day 1 and Day 3 texts are hers, with the desk\'s merge fields');
  ok(tp['booked:' + R[0].id].text.startsWith("You're in, {first_name}! This is a confirmation") && tp['reminder:' + R[0].id].text.startsWith('Hey {first_name}, this is just a friendly reminder') && tp.noshow.text.includes('{date} at {time}') && tp.onboard.text.startsWith('Congratulations {first_name} and welcome') && tp.reactivation.text.startsWith('Hi {first_name}, this is {caller_first_name}'), 'Booked and Reminder (1st interview), No-show, Brought on board and Reactivation carry her texts', JSON.stringify([tp['booked:' + R[0].id]?.text?.slice(0,40), tp['reminder:' + R[0].id]?.text?.slice(0,40), tp.noshow.text.slice(0,30), tp.onboard.text.slice(0,30), tp.reactivation.text.slice(0,40)]));
  ok(tp['free:interview-calendar-link'].text.includes('{booking_link}') && tp['free:reactivation-day-2'].name === 'Reactivation Day 2' && tp['free:referral-pr-day-1'].name === 'Referral / PR Day 1', 'the calendar link, Reactivation Day 2 and Referral are named templates a caller can pick');
  const allT = Object.values(tp).map((t) => t.text).join('\n');
  ok(!/\{\{|ILet|leink|Referal/.test(allT + Object.values(tp).map((t) => t.name).join()) && !/[‘’]/.test(tp['cad:open'].text + tp['cad:lm3'].text) && tp['free:referral-pr-day-1'].text.includes('Let me know') && tp['free:referral-pr-day-1'].text.includes('send you a link'), 'her typos are fixed (ILet, leink, Referal, the missing "!") and no GoHighLevel fields are left');
  ok(['{position}', '{source}'].every((f) => !allT.includes(f)), 'the desk\'s own {job} and {job_board} are used (no new position/source fields needed)');
  const pv = (await own.post('tplpreview', { loc: L1, tkey: 'cad:open' })).preview; ok(/Reply STOP to opt out\.$/.test(pv.text) && !/\{[a-z_]+\}/.test(pv.text), 'the text preview fills every field and ends "Reply STOP to opt out."');
  const T1 = await newApp('Test Applicant Texts', '303-555-0171', 'test.texts@example.com', { source: 'Indeed', job: 'Sales representative' });
  const sd = await cl.post('send', { id: T1, tkey: 'free:interview-calendar-link' }); const tm = sd.a.outbox.find((m) => m.trig === 'free:interview-calendar-link' && m.channel === 'text');
  ok(tm && /book\/\?t=[a-f0-9]{32}/.test(tm.body) && /^held/.test(tm.status) && sd.a.outbox.every((m) => /^held/.test(m.status)), 'the calendar-link text carries a private booking link and is held (texting stays off)');

  /* the questionnaire: Admin questions */
  const S0 = (await own.get('loc', { loc: L1 })).loc.settings.questionnaire;
  ok(S0.questions.length === 25 && S0.questions.filter((x) => x.type === 'heading').length === 4 && S0.questions.every((x) => !x.example) && S0.questions[0].text === 'First and Last Name' && S0.questions.some((x) => x.type === 'date') && S0.questions.find((x) => /connected did you feel/.test(x.text)).options.length === 5 && S0.questions.find((x) => /financial goals/.test(x.text)).options[1].length > 100 && S0.autoRound === R[2].id && S0.days === 7, 'seeded with Cai\'s 25 form items (20 questions, 4 section headings, a date, a 1-5 scale) in place of the EXAMPLE; 3rd round (here "' + R[2].name + '"); 7 days', JSON.stringify(S0).slice(0, 300));
  { const ap3 = JSON.parse(php(['hire.php', 'surgetemplates', '--loc', (await own.get('loc', { loc: L1 })).loc.slug])); ok(ap3.ok && !ap3.settingsFilled.includes('questionnaire') && (await own.get('loc', { loc: L1 })).loc.settings.questionnaire.questions.length === 25, 'applying again does not touch real questions (admin edits are safe)'); }
  ok((await cl.post('locsave', { loc: L1, settings: { questionnaire: { questions: [] } } })).status === 403, 'a caller cannot edit the questionnaire');
  const sv = await own.post('locsave', { loc: L1, settings: { questionnaire: { questions: [{ id: 'q1', text: 'Why do you want to work in outside sales?', type: 'long', required: true }, { id: 'q2', text: 'Can you work Saturdays?', type: 'yesno', required: true }, { id: 'q3', text: 'Best time to start?', type: 'choice', options: ['This week', 'Next week'], required: true }, { id: 'q4', text: 'Anything else?', type: 'short' }, { text: 'Bad', type: 'choice', options: ['Only one'] }].slice(0, 4) } } });
  const Q = (await own.get('loc', { loc: L1 })).loc.settings.questionnaire.questions;
  ok(sv.ok && Q.length === 4 && Q.map((x) => x.id).join() === 'q1,q2,q3,q4' && Q[1].required && Q[2].options.length === 2 && !Q[3].required, 'Admin saves questions: short, long, yes/no, multiple choice, required flags, stable ids');
  ok((await own.post('locsave', { loc: L1, settings: { questionnaire: { questions: [{ text: 'Bad', type: 'choice', options: ['Only one'] }] } } })).status === 400, 'a multiple-choice question needs two choices');
  /* the interviewer runs round 3; a slot to book */
  sql('UPDATE rounds SET cfg = ? WHERE id = ?', JSON.stringify({ slots: slots7(5, '11:00'), who: 'Test Interviewer', where: '', closed: [] }), R[2].id);
  const QA = await newApp('Test Applicant Quest', '303-555-0172', 'test.quest@example.com', { source: 'Indeed', job: 'Sales representative' });
  const sl3 = (await cl.get('slots', { round: R[2].id, days: 14 })).slots.filter((x) => x.left > 0);
  const bq = await cl.post('book', { id: QA, round: R[2].id, start: sl3[0].start });
  const qm = bq.a.outbox.find((m) => m.trig === 'booked:' + R[2].id && m.channel === 'email'), qt = bq.a.outbox.find((m) => m.trig === 'booked:' + R[2].id && m.channel === 'text');
  ok(!bq.a.outbox.some((m) => m.trig === 'questionnaire') && qm && qt, 'booked into the Final Round: ONE confirmation (email and text), no separate "Round 3 questionnaire" message as well');
  const qtok = (qm?.body.match(/q\/\?t=([a-f0-9]{32})/) || [])[1];
  ok(qm && qtok && /^held/.test(qm.status) && /fill out this questionnaire/.test(qm.body) && /Paige/.test(qm.body) && qt && qt.body.includes('q/?t=' + qtok) && /Reply STOP/.test(qt.body), 'the link (made at booking time, for this person) is inside the confirmation email and text, both held');
  ok(Number(sql('SELECT COUNT(*) AS n FROM qlinks WHERE tok_hash = ?', qtok)[0].n) === 0 && Number(sql('SELECT COUNT(*) AS n FROM qlinks WHERE app_id = ?', QA)[0].n) === 1, 'the token is kept only as its hash');
  const sl3b = sl3.find((x) => x.start !== sl3[0].start); await cl.post('book', { id: QA, round: R[2].id, start: sl3b.start });
  ok(Number(sql('SELECT COUNT(*) AS n FROM qlinks WHERE app_id = ?', QA)[0].n) === 1, 'moving the booking does not send it again');
  const QB = await newApp('Test Applicant Other', '303-555-0173', 'test.other@example.com'); const sl1 = (await cl.get('slots', { round: R[0].id, days: 14 })).slots.filter((x) => x.left > 0);
  ok(Number(sql('SELECT COUNT(*) AS n FROM qlinks WHERE app_id = ?', (await cl.post('book', { id: QB, round: R[0].id, start: sl1[0].start }), QB))[0].n) === 0, 'booked into another round: nothing is sent');
  /* the public page */
  const qp = (t) => new URL('q/' + t, BASE); const pg = await fetch(qp('?t=' + qtok)), pgt = await pg.text();
  ok(pg.status === 200 && /Hi Test</.test(pgt) && /Can you work Saturdays/.test(pgt) && /name="q3"/.test(pgt) && /noindex/.test(pgt) && pg.headers.get('x-frame-options') === 'DENY' && !/Quest|555-0172|test\.quest|example\.com/.test(pgt), 'the page shows their first name and the questions, nothing else about them');
  ok((await fetch(qp('?t=' + 'ab'.repeat(16)))).status === 404 && (await fetch(qp('?t=nope'))).status === 404 && (await fetch(qp(''))).status === 404, 'a bad token is a 404');
  const qpost = async (fields) => { const r = await fetch(qp('?t=' + qtok), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) }); return { status: r.status, text: await r.text() }; };
  const miss = await qpost({ q1: '', q2: 'Yes' }); ok(/Please answer/.test(miss.text) && Number(sql('SELECT COUNT(*) AS n FROM qanswers WHERE app_id = ?', QA)[0].n) === 0, 'a required question left blank: asked again, nothing saved');
  const tell0 = Number(sql('SELECT COUNT(*) AS n FROM alerts')[0].n);
  const done = await qpost({ q1: 'I like people.', q2: 'Yes', q3: 'This week', q4: '' }); ok(/Your answers are saved/.test(done.text), 'submitting saves the answers');
  const A1 = (await own.get('applicant', { id: QA })).a;
  ok(A1.questionnaire.rows.length === 1 && A1.questionnaire.rows[0].items.map((i) => i.a).join('|') === 'I like people.|Yes|This week|' && A1.questionnaire.rows[0].items[0].q.startsWith('Why do you') && A1.history.some((x) => x.kind === 'questionnaire answered'), 'the profile shows each question with its answer and the date; history says so');
  const ia = await iv.get('alerts'); ok(ia.unseen === 1 && /Test Applicant Quest answered the questionnaire/.test(ia.alerts[0].text) && ia.alerts[0].app_id === QA, 'the interviewer who runs that round gets an alert in the desk');
  ok(Number(sql('SELECT COUNT(*) AS n FROM alerts')[0].n) === tell0 + 1 && (await own.get('alerts')).unseen === 0, 'only that interviewer (this round names one person)');
  const am = sql("SELECT * FROM outbox WHERE trig = 'questionnaire-answers' AND app_id = ?", QA); ok(am.length === 1 && am[0].dest === 'interviewer@example.com' && /^held/.test(am[0].status) && /I like people\./.test(am[0].body) && /Can you work Saturdays/.test(am[0].body), 'and a held email with the answers, ready for when email sending is on');
  ok((await iv.post('alertseen', { id: ia.alerts[0].id })).unseen === 0, 'alerts can be marked seen');
  const re = await qpost({ q1: 'I like people a lot.', q2: 'No', q3: 'Next week', q4: 'Thanks' }); const A2 = (await own.get('applicant', { id: QA })).a;
  ok(/saved/.test(re.text) && A2.questionnaire.rows.length === 1 && A2.questionnaire.rows[0].items[1].a === 'No' && A2.questionnaire.rows[0].versions === 2 && A2.history.some((x) => x.kind === 'questionnaire answers changed'), 'they can change their answers until the link expires (one answer set, history notes it)');
  sql('UPDATE qlinks SET expires = ? WHERE app_id = ?', NOW() - 1, QA); ok((await fetch(qp('?t=' + qtok))).status === 404 && (await qpost({ q1: 'x', q2: 'Yes', q3: 'This week' })).status === 404, 'an expired link is a 404, for reading and for submitting');
  /* by hand, and the other recipients */
  ok((await iv.post('qsend', { id: QB })).status === 403, 'an interviewer cannot send it');
  const hs = await cl.post('qsend', { id: QB, round: R[2].id }); ok(hs.queued === 2 && hs.a.outbox.filter((m) => m.trig === 'questionnaire').every((m) => /^held/.test(m.status)) && hs.a.history.some((x) => x.kind === 'questionnaire sent'), '"Send questionnaire" on a profile writes the email and text, held');
  const tokB = (hs.a.outbox.find((m) => m.trig === 'questionnaire' && m.channel === 'email').body.match(/q\/\?t=([a-f0-9]{32})/) || [])[1];
  sql('UPDATE rounds SET cfg = ? WHERE id = ?', JSON.stringify({ slots: slots7(5, '11:00'), who: 'Nobody Named', where: '', closed: [] }), R[2].id);
  await own.post('personsave', { loc: L1, name: 'Test Admin One', email: 'admin1@example.com', roles: ['admin'] }); const admins = Number(sql("SELECT COUNT(DISTINCT person_id) AS n FROM roles WHERE loc_id = ? AND role = 'admin'", L1)[0].n), a0 = Number(sql('SELECT COUNT(*) AS n FROM alerts')[0].n);
  await fetch(qp('?t=' + tokB), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ q1: 'Because.', q2: 'Yes', q3: 'This week' }) });
  ok(admins > 0 && Number(sql('SELECT COUNT(*) AS n FROM alerts')[0].n) === a0 + admins, 'a round that names nobody: the location\'s admins are told instead (' + admins + ')');
  sql('UPDATE rounds SET cfg = ? WHERE id = ?', JSON.stringify({ slots: slots7(5, '11:00'), who: 'Test Interviewer', where: '', closed: [] }), R[2].id);
  /* the setting, per location; off */
  ok((await own.post('locsave', { loc: L1, settings: { questionnaire: { autoRound: 0 } } })).ok && (await own.get('loc', { loc: L1 })).loc.settings.questionnaire.autoRound === 0, 'the automatic round is a per-location setting (off = by hand only)');
  const QC = await newApp('Test Applicant Auto Off', '303-555-0174', 'test.autooff@example.com'); const sl3c = (await cl.get('slots', { round: R[2].id, days: 14 })).slots.filter((x) => x.left > 0);
  await cl.post('book', { id: QC, round: R[2].id, start: sl3c[0].start }); ok(Number(sql('SELECT COUNT(*) AS n FROM qlinks WHERE app_id = ?', QC)[0].n) === 1 && Number(sql("SELECT COUNT(*) AS n FROM outbox WHERE app_id = ? AND trig = 'questionnaire'", QC)[0].n) === 0, 'with the automatic round off, the Final Round confirmation still carries its link (the template decides), and no separate message goes');
  await own.post('locsave', { loc: L1, settings: { questionnaire: { autoRound: R[2].id } } });
  /* a location whose confirmation does NOT carry the link: the separate "Round 3 questionnaire" message goes instead (still only once) */
  { const tk = 'booked:' + R[2].id, cur = (await own.get('templates', { loc: L1 })).templates.find((t) => t.tkey === tk);
    await own.post('tplsave', { loc: L1, tkey: tk, name: cur.name, subject: cur.subject, body: cur.body.replace('{questionnaire_link}', ''), text: cur.text.replace('{questionnaire_link}', '') });
    const QD = await newApp('Test Applicant Fallback', '303-555-0175', 'test.fallback@example.com'); const sld = (await cl.get('slots', { round: R[2].id, days: 14 })).slots.filter((x) => x.left > 0);
    const bd = await cl.post('book', { id: QD, round: R[2].id, start: sld[0].start });
    ok(bd.a.outbox.filter((m) => m.trig === 'questionnaire').length === 2 && Number(sql('SELECT COUNT(*) AS n FROM qlinks WHERE app_id = ?', QD)[0].n) === 1, 'without the link in the confirmation, the separate questionnaire message is sent instead (once)');
    await own.post('tplsave', { loc: L1, tkey: tk, name: cur.name, subject: cur.subject, body: cur.body, text: cur.text }); }
  /* the Google Form's CSV, the fallback */
  const csv = 'Timestamp,Email Address,Phone,Why do you want to work in outside sales?,Can you work Saturdays?,Best time to start?,Anything else?\n12/9/2026 10:00:00,TEST.OTHER@example.com,,"Outdoors, and people.",Yes,Next week,\n12/9/2026 10:05:00,,(303) 555-0173,Duplicate,No,This week,\n12/9/2026 10:09:00,nobody@example.org,,x,Yes,This week,\n';
  const pv2 = await own.post('qcsv', { loc: L1, csv, go: false }); ok(pv2.matched === 2 && pv2.unmatched.join() === 'nobody@example.org' && pv2.questionsFound === 4 && Number(sql("SELECT COUNT(*) AS n FROM qanswers WHERE app_id = ?", QB)[0].n) === 1, 'CSV check: matched by email, then phone; the unknown row listed; nothing saved yet');
  await own.post('qcsv', { loc: L1, csv, go: true }); const B2 = (await own.get('applicant', { id: QB })).a;
  ok(B2.questionnaire.rows[0].items[0].a === 'Duplicate' && B2.history.some((x) => x.kind === 'questionnaire answers imported') && (await cl.post('qcsv', { loc: L1, csv })).status === 403, 'CSV import saves the answers on the profile (admins only)');
  ok(sql('SELECT status FROM outbox').every((m) => /^held|^cancelled|^sent/.test(m.status) && !/^sent/.test(m.status)), 'nothing was sent: every message is held');
}

section('Cai, 9 Dec (round 4): Process newest first with a search; Call Hub status tiles; People merged into the Call Hub');
{
  const LT = (await own.post('loccreate', { name: 'Test Tiles', tz: 'America/Denver' })).id, NOWS = Math.floor(Date.now() / 1000), DAY = 86400;
  const mk = (name, status, at, f = {}) => { sql('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, processed_at, extra, created, updated, react_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    LT, name, f.phone || '', f.email || '', f.job || 'Sales representative', f.source || 'Indeed', '', f.city || '', f.zip || '', at, status, status === 'new' ? null : at, '{}', at, at, f.react ?? null); return Number(sql('SELECT MAX(id) AS id FROM applicants')[0].id); };
  const mkCall = (app, at, o) => sql('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', app, LT, at, 'Test Caller', o, '');
  const mkHist = (app, at, kind, data) => sql('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?,?,?,?,?,?)', app, LT, at, 'Test', kind, JSON.stringify(data));
  /* Process: newest first, Oldest first, the search */
  const n1 = mk('Test Tile Newold', 'new', NOWS - 5 * DAY, { email: 'old.one@example.com', city: 'Littleton', zip: '80120' });
  const n2 = mk('Test Tile Newmid', 'new', NOWS - 3 * DAY, { phone: '+13035550177', job: 'Team lead', source: 'Facebook ads' });
  const n3 = mk('Test Tile Newest', 'new', NOWS - 1 * DAY, { city: 'Aurora', zip: '80012' });
  const nA = await own.get('next', { loc: LT }), nO = await own.get('next', { loc: LT, order: 'old' });
  ok(nA.a.id === n3 && nA.left === 3 && nO.a.id === n1, 'Process: newest first by default; Oldest first still works');
  const sE = await own.get('next', { loc: LT, q: 'old.one@' }), sP = await own.get('next', { loc: LT, q: '303-555-0177' }), sC = await own.get('next', { loc: LT, q: 'aurora' }), sZ = await own.get('next', { loc: LT, q: '80120' }), sJ = await own.get('next', { loc: LT, q: 'team lead' });
  ok(sE.a.id === n1 && sE.matchN === 1 && sP.a.id === n2 && sC.a.id === n3 && sZ.a.id === n1 && sJ.a.id === n2 && sJ.matches.length === 1, 'Process search: by email, phone (any format), city, ZIP and job');
  const sAll = await own.get('next', { loc: LT, q: 'Test Tile New' }); ok(sAll.matchN === 3 && sAll.matches.map((x) => x.id).join() === [n3, n2, n1].join() && sAll.a.id === n3, 'Process search: every match listed, newest first');
  ok((await own.get('next', { loc: LT, q: 'Test Tile New', id: n2 })).a.id === n2, 'Process search: tapping a match opens that one');
  ok((await own.get('next', { loc: LT, q: 'nobody-matches-this' })).a === null && (await own.get('next', { loc: LT })).left === 3, 'Process search: no match shows none (the queue is untouched)');
  /* the Call Hub tiles */
  const o1 = mk('Test Tile Open', 'processed', NOWS - 2 * DAY);
  const o2 = mk('Test Tile Callback', 'contacting', NOWS - 4 * DAY); mkCall(o2, NOWS - 3 * DAY, 'callback');
  const t1 = mk('Test Tile Noanswer', 'contacting', NOWS - 4 * DAY); mkCall(t1, NOWS - 3 * DAY, 'lm1'); mkCall(t1, NOWS - 2 * DAY, 'noanswer');
  const t2 = mk('Test Tile Lm1', 'contacting', NOWS - 4 * DAY); mkCall(t2, NOWS - 3 * DAY, 'lm1');
  const t3 = mk('Test Tile Lm2', 'contacting', NOWS - 4 * DAY); mkCall(t3, NOWS - 3 * DAY, 'lm1'); mkCall(t3, NOWS - 2 * DAY, 'lm2');
  const t4 = mk('Test Tile Lm3', 'contacting', NOWS - 4 * DAY, { phone: '+13035550178' });
  const t5 = mk('Test Tile Hold', 'hold', NOWS - 9 * DAY); mkCall(t5, NOWS - 8 * DAY, 'lm2');
  const t6 = mk('Test Tile Offhold', 'hold', NOWS - 9 * DAY); mkCall(t6, NOWS - 8 * DAY, 'lm3');
  const t7 = mk('Test Tile Reactfromhold', 'react', NOWS - 99 * DAY, { react: NOWS - DAY }); mkCall(t7, NOWS - 95 * DAY, 'lm3'); mkHist(t7, NOWS - DAY, 'reactivated', { from: 'On hold', why: 'test' });
  const t8 = mk('Test Tile Reactfromremoved', 'react', NOWS - 99 * DAY, { react: NOWS - DAY }); mkCall(t8, NOWS - 95 * DAY, 'noanswer'); mkHist(t8, NOWS - DAY, 'reactivated', { from: 'Removed: No response', why: 'test' });
  mk('Test Tile Removed', 'removed', NOWS - 9 * DAY); mk('Test Tile Booked', 'booked', NOWS - 9 * DAY);
  await own.post('call', { id: t4, outcome: 'lm3' });
  ok((await own.post('unhold', { id: t6 })).a.status === 'contacting', 'setup: Take off hold');
  const tl = await own.get('calltiles', { loc: LT });
  ok(JSON.stringify(tl.tiles) === JSON.stringify({ open: 2, noanswer: 1, lm1: 1, lm2: 1, lm3: 1, react: 1, hold: 1, offhold: 2 }), 'tiles: New / Open, No answer, LM1, LM2, LM3, Reactivation (17 Dec), On hold, Came off hold counted from the calls and history', JSON.stringify(tl.tiles));
  ok(tl.names.open === 'New / Open' && tl.names.offhold === 'Came off hold' && tl.names.lm3 === 'LM3', 'tile names in plain words');
  const ids = async (k) => (await own.get('list', { loc: LT, status: 'c:' + k })).rows.map((x) => x.id).sort((a, b) => a - b).join();
  const want = { open: [o1, o2], noanswer: [t1], lm1: [t2], lm2: [t3], lm3: [t4], react: [t8], hold: [t5], offhold: [t6, t7] };
  let allOk = true; for (const [k, v] of Object.entries(want)) if ((await ids(k)) !== v.sort((a, b) => a - b).join()) { allOk = false; ok(false, 'tile list ' + k, await ids(k)); }
  ok(allOk, 'tapping a tile lists exactly those people (the last call wins; a call back stays Open; reactivated from Removed is Reactivation (17 Dec; was Open), from On hold is Came off hold)');
  ok(!(await ids('open')).split(',').includes(String(n1)), 'new applicants not yet processed are under Process, not in New / Open');
  await own.post('call', { id: t6, outcome: 'noanswer' });
  const tl2 = (await own.get('calltiles', { loc: LT })).tiles; ok(tl2.offhold === 1 && tl2.noanswer === 2, 'calling someone who came off hold moves them to their new tile', JSON.stringify(tl2));
  ok((await own.get('list', { loc: LT, status: 'c:lm2', q: 'Lm2' })).rows.length === 1 && (await own.get('list', { loc: LT, status: 'c:lm2', q: 'Lm1' })).rows.length === 0, 'a tile combines with the search');
  ok((await own.get('list', { loc: LT, status: 'c:made-up' })).rows.every((x) => x.status !== 'removed'), 'an unknown tile falls back to everyone but removed');
  ok((await own.get('list', { loc: LT, q: 'Aurora' })).rows.map((x) => x.id).join() === String(n3) && (await own.get('list', { loc: LT, q: '80120' })).rows.length === 1, 'the list search also finds city and ZIP');
  ok((await iv.get('calltiles', { loc: L1 })).tiles && (await iv.get('list', { loc: L1, status: 'c:open' })).rows, 'an interviewer sees the tiles and the list (what People showed them)');
  ok((await iv.get('calltiles', { loc: LT })).status === 403, 'only for locations you are on');
  /* the merged tab, in the page */
  const pg = readFileSync(join(APP, 'index.html'), 'utf8');
  ok(!/\['people', 'People'\]/.test(pg) && !/viewPeople/.test(pg) && /S\.view === 'people'\) S\.view = 'hub'/.test(pg) && /hv === 'people' \? 'hub'/.test(pg), 'People is no longer its own tab; old #people links land on the Call Hub');
  ok(/'New \/ Open'/.test(pg) && /'Came off hold'/.test(pg) && /data-cl="">Everyone</.test(pg) && /api\('calltiles'/.test(pg) && /hubTab\('c:' \+ b\.dataset\.c/.test(pg), 'the Call Hub has the status tiles, Everyone, and tapping filters the list');
  ok(/id="psearch"/.test(pg) && /Newest first<\/option><option value="old"/.test(pg) && /id="stats"/.test(pg.slice(pg.indexOf('async function hubProc'), pg.indexOf('async function procBody'))), 'New to process (was Process) has the search, Newest/Oldest first, and the Today tiles');
  /* 14 Dec 2026 (Cai): Process merged into the Call Hub */
  ok(!/\['process', 'Process'\]/.test(pg) && !/viewProcess/.test(pg) && /hv === 'process'\) \{ S\.view = 'hub'; S\.hubStart = 'new'/.test(pg) && /S\.view === 'process'\) \{ S\.view = 'hub'; S\.hubStart = 'new'/.test(pg), 'Process is no longer its own tab; #process lands on the Call Hub\'s New to process');
  ok(typeof (await own.get('calltiles', { loc: LT })).newN === 'number', 'the tiles carry the New to process count');
}

section('Cai, 10 Dec (round 5): On hold from Process, Came off hold by itself, the Dashboard, the Message scheduler, a Final round and Orientation');
{
  const LD = (await own.post('loccreate', { name: 'Test Dashboard', tz: 'America/Denver' })).id, DAY = 86400;
  const T0 = Number(php(['-r', "echo (new DateTimeImmutable('now', new DateTimeZone('America/Denver')))->setTime(0, 0)->getTimestamp();"])), NW = NOW();
  const ld = (await own.get('loc', { loc: LD })).loc, RD = ld.rounds;
  await own.post('personsave', { loc: LD, id: caller.id, roles: ['caller'] });   /* the test caller works this location too */
  /* 5: the Final round and Orientation */
  ok(RD.map((r) => r.name).join('|') === '1st interview|2nd interview|Final round|Orientation|First day' && ld.settings.questionnaire.autoRound === RD[2].id, 'a new location: 1st, 2nd, Final round, Orientation (was Training), First day; the questionnaire goes with the Final round', RD.map((r) => r.name).join('|'));
  ok((await own.get('templates', { loc: LD })).templates.some((t) => t.tkey === 'booked:' + RD[3].id && t.name === 'Booked: Orientation'), 'the templates carry the new names');
  ok(!/Training/.test(readFileSync(join(APP, 'index.html'), 'utf8')) && !/'Training'/.test(readFileSync(join(APP, 'api', 'lib.php'), 'utf8') + readFileSync(join(APP, 'api', 'demo.php'), 'utf8')), 'no "Training" left in the page, the defaults or the demo');
  { /* a location named like the live one (Preliminary, 2nd, Final Round, Orientation and Training, New Start) and one like the old defaults */
    const mkL = (nm, rounds) => { sql("INSERT INTO locations (slug, name, settings, at) VALUES (?, ?, '{}', ?)", nm.toLowerCase().replace(/\W+/g, '-'), nm, NW); const id = Number(sql('SELECT MAX(id) AS id FROM locations')[0].id); rounds.forEach((r, i) => sql("INSERT INTO rounds (loc_id, name, pos, cfg) VALUES (?, ?, ?, '{}')", id, r, i)); return id; };
    const lLive = mkL('Test Live Shape', ['Preliminary', '2nd interview', 'Final Round', 'Orientation and Training', 'New Start - Day 1']), lOld = mkL('Test Old Shape', ['1st interview', '2nd interview', 'Training', 'First day']);
    const rid = (l, n) => Number(sql('SELECT id FROM rounds WHERE loc_id = ? AND name = ?', l, n)[0].id), trOld = rid(lOld, 'Training');
    sql("INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, booked_by, booked_at) VALUES (999999, ?, ?, ?, 60, 'showed', 'Test', ?)", lOld, trOld, NW - DAY, NW - 2 * DAY);
    php(['-r', `require 'lib.php'; echo json_encode([roundsV5(db(), ${lLive}), roundsV5(db(), ${lOld})]);`]);
    const names = (l) => sql('SELECT name FROM rounds WHERE loc_id = ? ORDER BY pos, id', l).map((r) => r.name).join('|');
    ok(names(lLive) === 'Preliminary|2nd interview|Final Round|Orientation|New Start - Day 1', 'the live shape: "Orientation and Training" becomes Orientation; it already has a Final Round, so none is added', names(lLive));
    ok(names(lOld) === '1st interview|2nd interview|Final round|Orientation|First day' && sql('SELECT name FROM rounds WHERE id = ?', trOld)[0].name === 'Orientation' && sql('SELECT round_id FROM interviews WHERE app_id = 999999')[0].round_id === trOld, 'the old shape: Training becomes Orientation and a Final round goes in before it; an interview in Training stays with it (now Orientation)', names(lOld));
    ok(php(['-r', `require 'lib.php'; echo json_encode(roundsV5(db(), ${lOld}));`]).trim() === '[]', 'running it again changes nothing');
    sql('DELETE FROM interviews WHERE app_id = 999999');
  }
  /* 1: On hold straight from Process, with the day they come off it */
  const mk = (name, f = {}) => { sql("INSERT INTO applicants (loc_id, name, phone, email, job, source, applied_at, status, processed_at, hired_at, no_email, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,'{}',?,?)",
    LD, name, f.phone || '', f.email ?? '', f.job || 'Charity', 'Indeed', f.at ?? T0 + 60, f.status || 'new', f.status && f.status !== 'new' ? (f.at ?? T0 + 60) : null, f.hired ?? null, f.noEmail ? 1 : 0, f.at ?? T0 + 60, f.at ?? T0 + 60); return Number(sql('SELECT MAX(id) AS id FROM applicants')[0].id); };
  const H1 = mk('Test Hold Process', { email: 'test.hold@example.com' }), H2 = mk('Test Hold Later', { email: 'test.later@example.com', at: T0 - 3 * DAY });
  const tomorrow = new Date((NW + DAY) * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
  const h1 = await cl.post('hold', { id: H1, until: tomorrow }), T1 = Number(php(['-r', `echo (new DateTimeImmutable('${tomorrow}', new DateTimeZone('America/Denver')))->getTimestamp();`]));
  ok(h1.a.status === 'hold' && h1.a.hold_until === T1 && h1.a.vetted_by === 'Test Caller' && Number(sql('SELECT processed_at FROM applicants WHERE id = ?', H1)[0].processed_at) > 0 && h1.a.history[0].kind === 'on hold' && h1.a.history[0].data.from === 'Process', 'Process: On hold with a date (a new applicant counts as processed, vetted by who put them on hold); they come off at the start of that day', JSON.stringify([h1.status, h1.a?.hold_until, T1]));
  ok((await cl.post('hold', { id: H2, until: new Date((NW - DAY) * 1000).toISOString().slice(0, 10) })).status === 400 && (await cl.post('hold', { id: H2, until: tomorrow })).ok, 'a date before tomorrow is refused');
  ok((await cl.get('next', { loc: LD })).left === 0, 'once on hold they are out of Process');
  /* 2: the day comes: they move to Came off hold by themselves (the cloud computer's tick; no one opens the card) */
  sql('UPDATE applicants SET hold_until = ? WHERE id = ?', NW - 60, H1);
  const tk = JSON.parse(php(['hire.php', 'tick']));
  const a1 = sql('SELECT status, hold_until, next_at FROM applicants WHERE id = ?', H1)[0], hh = sql("SELECT by, kind FROM history WHERE app_id = ? ORDER BY id DESC LIMIT 1", H1)[0];
  ok(tk.store === 'real' && tk.sweep.offHold >= 1 && a1.status === 'contacting' && a1.hold_until === null && hh.kind === 'off hold' && hh.by === 'Hold date', 'php hire.php tick: the hold date came, back on the call list (by "Hold date")', JSON.stringify([tk, a1, hh]));
  ok(sql('SELECT status FROM applicants WHERE id = ?', H2)[0].status === 'hold', 'one whose day has not come stays On hold');
  const ctl = await cl.get('calltiles', { loc: LD }); ok(ctl.tiles.offhold === 1 && ctl.tiles.hold === 1 && (await cl.get('list', { loc: LD, status: 'c:offhold' })).rows.map((x) => x.id).join() === String(H1), 'they are in the Call Hub\'s Came off hold tile and list', JSON.stringify(ctl.tiles));
  ok((await cl.get('hubnext', { loc: LD })).a?.id === H1, 'and next to call');
  /* 3: the Dashboard */
  await own.post('locsave', { loc: LD, settings: { jobs: ['Charity', 'IBRE'] } });
  const A1 = mk('Test Dash One', { email: 'test.dash1@example.com', status: 'contacting' }), A2 = mk('Test Dash Two', { email: 'test.dash2@example.com', job: 'IBRE', status: 'booked' }), A3 = mk('Test Dash Three', { status: 'hired', hired: T0 + 120 }), A4 = mk('Test Dash Four', { job: 'IBRE', status: 'contacting', at: T0 - DAY + 60 });
  const A5 = mk('Test Dash Five', { noEmail: true, status: 'booked', at: T0 - 5 * DAY });
  const mkCall = (app, at, o) => sql('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', app, LD, at, 'Test Caller', o, '');
  mkCall(A1, T0 + 200, 'lm1'); mkCall(A2, T0 + 210, 'booked'); mkCall(A4, T0 - DAY + 300, 'noanswer');
  const mkIv = (app, r, start, st, bookedAt, conf = 0) => sql('INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, confirmed, booked_by, booked_at) VALUES (?,?,?,?,?,?,?,?,?)', app, LD, r, start, 60, st, conf, 'Test Caller', bookedAt);
  mkIv(A2, RD[0].id, T0 + 300, 'showed', T0 + 210, 1); mkIv(A1, RD[2].id, T0 + DAY + 11 * 3600, 'booked', T0 + 400); mkIv(A5, RD[2].id, T0 + DAY + 12 * 3600, 'booked', T0 - 2 * DAY);
  const dd = (await iv.get('dash', { loc: LD })).status; ok(dd === 403, 'the Dashboard is per location (the interviewer is not on this one)');
  const D = (await own.get('dash', { loc: LD })).dash, sec = (k) => D.sections.find((x) => x.key === k || x.title === k), tl = (s, k) => sec(s).tiles.find((t) => t.k === k);
  ok(D.range === 'today' && D.sections.map((x) => x.title).join('|') === 'Leads|Calls|1st interview|2nd interview|Final round|Orientation|First day|Brought on board|Coming up', 'grouped Leads → Calls → each round in order → Brought on board → Coming up', D.sections.map((x) => x.title).join('|'));
  ok(tl('leads', 'leads').n === 5 - 1 && tl('leads', 'leads').ids.includes(A1) && !tl('leads', 'leads').ids.includes(A4) && tl('leads', 'contacts').n >= 6, 'Leads: today\'s new leads (not yesterday\'s), Contacts = everyone on the desk', JSON.stringify(tl('leads', 'leads')));
  ok(tl('calls', 'calls').n === 2 && tl('calls', 'connected').n === 1 && tl('calls', 'lm').n === 1 && tl('calls', 'noanswer').n === 0 && tl('calls', 'offhold').ids.includes(H1), 'Calls: made, connected, left message, came off hold', JSON.stringify(sec('calls').tiles.map((t) => t.k + t.n)));
  ok(tl('1st interview', 'booked').n === 1 && tl('1st interview', 'showed').n === 1 && tl('1st interview', 'confirmed').n === 1 && tl('1st interview', 'booked').label === 'Booked', '1st round: booked, showed, confirmed');
  ok(tl('Final round', 'booked').n === 1 && tl('Final round', 'booked').label === 'Invited back (booked)' && tl('Final round', 'booked').ids.join() === String(A1), 'Final round: invited back (booked today; the older booking is not counted)');
  ok(tl('board', 'hired').ids.join() === String(A3), 'Brought on board today');
  ok(tl('next', 'next' + RD[2].id).n === 2 && tl('next', 'week' + RD[2].id).n === 2 && tl('next', 'next' + RD[0].id).n === 0, 'Coming up: the Final round tomorrow (next day and next 7 days)');
  ok(D.byJob && tl('leads', 'leads').by.Charity >= 2 && tl('1st interview', 'booked').by.IBRE === 1, 'with more than one job (her tracks, e.g. Charity and IBRE) each number is split per job', JSON.stringify(tl('leads', 'leads').by));
  const Dy = (await own.get('dash', { loc: LD, range: 'yesterday' })).dash, Dw = (await own.get('dash', { loc: LD, range: 'week' })).dash;
  ok(Dy.sections[0].tiles[0].ids.join() === String(A4) && Dy.sections[1].tiles.find((t) => t.k === 'noanswer').n === 1 && Dy.label === 'Yesterday', 'Yesterday', JSON.stringify(Dy.sections[0].tiles[0]));
  ok(Dw.label === 'This week' && Dw.sections[0].tiles[0].n >= 4 && Dw.from <= D.from, 'This week (from Monday)');
  ok((await cl.get('dash', { loc: LD })).ok && (await cl.get('list', { loc: LD, ids: tl('leads', 'leads').ids.join() })).rows.length === tl('leads', 'leads').n, 'a caller sees it; a tile lists exactly its people');
  /* 4: the Message scheduler */
  const C0 = { tkey: 'reminder:' + RD[2].id, time: '23:59', days: [1, 2, 3, 4, 5, 6, 7], email: true, sms: true, who: { kind: 'iv', round: RD[2].id, day: 1 } };
  ok((await cl.get('schedules', { loc: LD })).status === 403 && (await cl.post('schedsave', { loc: LD, name: 'x', cfg: C0 })).status === 403, 'the scheduler is for admins');
  ok((await own.post('schedsave', { loc: LD, name: 'No email', cfg: { ...C0, email: false } })).status === 400 && (await own.post('schedsave', { loc: LD, name: 'Bad', cfg: { ...C0, tkey: 'nope' } })).status === 400 && (await own.post('schedsave', { loc: LD, name: 'Bad', cfg: { ...C0, days: [] } })).status === 400 && (await own.post('schedsave', { loc: LD, name: 'Bad', cfg: { ...C0, time: '25:00' } })).status === 400, 'it needs Emails ticked, a real template, a day and a time');
  const sid = (await own.post('schedsave', { loc: LD, name: "Tomorrow's Final round", cfg: C0 })).id;
  const sl = await own.get('schedules', { loc: LD }), s1 = sl.schedules.find((x) => x.id === sid);
  ok(sl.emailOn === false && sl.canSwitch === true && s1.cfg.sms === false && s1.cfg.email === true && s1.who === 'Final round interviews tomorrow (still booked)' && s1.last === null && sl.tz === 'America/Denver', 'saved: SMS stays off (texting is off), email off until Matthew, Mountain time', JSON.stringify(s1));
  ok(s1.next === T0 + 23 * 3600 + 59 * 60 || s1.next === T0 + DAY + 23 * 3600 + 59 * 60, 'its next run is today (or tomorrow) at 11:59 pm');
  const pv = (await own.get('schedpreview', { loc: LD, id: sid })).preview;
  ok(pv.n === 1 && pv.skipped === 1 && pv.items.find((i) => i.id === A1).subject && pv.items.find((i) => i.id === A5).skip === 'no email' && pv.mode === 'dry run', 'Preview: who would get it (the one with no email listed as not sent)', JSON.stringify(pv));
  const pv2 = (await own.post('schedpreview', { loc: LD, name: 'try', cfg: { ...C0, who: { kind: 'tile', tile: 'offhold' }, tkey: 'lm1' } })).preview; ok(pv2.items.map((i) => i.id).join() === String(H1), 'Preview while editing: a Call Hub list (Came off hold)');
  const pv3 = (await own.post('schedpreview', { loc: LD, name: 'try', cfg: { ...C0, who: { kind: 'status', status: 'hold' }, tkey: 'lm1' } })).preview; ok(pv3.items.map((i) => i.id).join() === String(H2), 'Preview: everyone in a status (On hold)');
  const ob0 = Number(sql('SELECT COUNT(*) AS n FROM outbox')[0].n);
  /* its time comes (set to midnight here): the tick runs it once a day, as a dry run */
  sql("UPDATE schedules SET cfg = json_set(cfg, '$.time', '00:00'), last_day = '' WHERE id = ?", sid);
  const tk2 = JSON.parse(php(['hire.php', 'tick'])); const runs = (await own.get('schedruns', { id: sid })).runs;
  ok(tk2.scheduler.some((x) => x.id === sid && x.people === 1 && x.mode === 'dry run') && runs.length === 1 && runs[0].mode === 'dry run' && runs[0].items.length === 2 && Number(sql('SELECT COUNT(*) AS n FROM outbox')[0].n) === ob0, 'at its time: a dry run, kept in the run log; nothing written to the outbox', JSON.stringify(tk2));
  ok(JSON.parse(php(['hire.php', 'tick'])).scheduler.length === 0 && (await own.get('schedruns', { id: sid })).runs.length === 1, 'it runs once a day');
  ok((await own.post('schedsave', { loc: LD, id: sid, name: "Tomorrow's Final round", cfg: { ...C0, time: '00:00' } })).ok && (await own.get('schedules', { loc: LD })).schedules[0].next > NW, 'saving never runs it straight away (time passed: next is its next day)');
  /* Matthew's switch */
  ok((await a2.post('schedemail', { loc: L2, on: true })).status === 403 && (await cl.post('schedemail', { loc: LD, on: true })).status === 403, 'only Matthew (the owner) turns scheduler email on');
  ok((await own.post('schedemail', { loc: LD, on: true })).emailOn === true, 'Matthew turns it on');
  const rn = (await own.post('schedrun', { loc: LD, id: sid })).run; const ob = sql("SELECT status, channel, trig, app_id FROM outbox WHERE trig LIKE 'scheduler: %'");
  ok(rn.mode === 'written to the outbox (held)' && rn.written === 1 && ob.length === 1 && ob[0].app_id === A1 && ob[0].channel === 'email' && /^held/.test(ob[0].status), 'with it on, a run writes the emails to the outbox, held (no texts; nothing sent)', JSON.stringify([rn, ob]));
  ok((await own.post('schedemail', { loc: LD, on: false })).emailOn === false && (await own.post('schedrun', { loc: LD, id: sid })).run.mode === 'dry run' && (await own.get('schedruns', { id: sid })).runs[0].mode === 'dry run (run now by Test Owner)', 'off again: dry runs ("Run now" is logged as such)');
  ok((await own.post('schedsave', { loc: LD, id: sid, name: 'Off one', cfg: C0, active: 0 })).ok && (await own.get('schedules', { loc: LD })).schedules[0].active === 0, 'Turn off');
  ok((await own.post('schedremove', { loc: LD, id: sid })).ok && (await own.get('schedules', { loc: LD })).schedules.length === 0 && Number(sql('SELECT COUNT(*) AS n FROM schedruns WHERE sched_id = ?', sid)[0].n) >= 2, 'Remove: gone from the list, its run log kept');
  sql("UPDATE schedules SET active = -1, last_day = '' WHERE id = ?", sid); ok(JSON.parse(php(['hire.php', 'tick'])).scheduler.length === 0, 'a removed schedule never runs');
  /* 6: booked into the Final round, the questionnaire goes with the confirmation (Englewood: inside it; a plain location: its own held message) */
  await own.post('locsave', { loc: LD, settings: { questionnaire: { questions: [{ text: 'Why outside sales?', type: 'long' }] } } });
  await own.post('roundsave', { loc: LD, rounds: RD.map((r, i) => ({ id: r.id, name: r.name, cfg: { slots: i === 2 ? slots7(3, '13:00') : [], who: '', where: '', closed: [] } })) });
  const fs3 = (await own.get('slots', { round: RD[2].id, days: 14 })).slots.find((x) => x.left > 0); const A6 = mk('Test Dash Six', { email: 'test.dash6@example.com', phone: '+13035550179', status: 'showed' }), fb = await own.post('book', { id: A6, round: RD[2].id, start: fs3.start });
  ok(fb.a.outbox.some((m) => m.trig === 'booked:' + RD[2].id) && fb.a.outbox.some((m) => m.trig === 'questionnaire' && /q\/\?t=[a-f0-9]{32}/.test(m.body)) && fb.a.outbox.every((m) => /^held/.test(m.status)), 'booked into the Final round: its confirmation and the questionnaire link (held, as every message)');
  /* the page */
  const pg = readFileSync(join(APP, 'index.html'), 'utf8');
  ok(/\['dash', 'Dashboard'\]/.test(pg) && /api\('dash'/.test(pg) && /3600000/.test(pg) && /'updated '/.test(pg) && /id="drefresh"/.test(pg) && /\['today', 'Today'\], \['yesterday', 'Yesterday'\], \['week', 'This week'\]/.test(pg), 'the page: a Dashboard tab with Today / Yesterday / This week, Refresh, "updated", every hour');
  ok(/Not sending yet: Matthew turns this on\./.test(pg) && /id="scsms" disabled/.test(pg) && /texting is off/.test(pg) && /id="schedbox"/.test(pg.slice(pg.indexOf('Call-list sequence</h3>'), pg.indexOf('Calendar invites</h3>'))), 'the page: the scheduler under the call-list sequence; the banner; SMS greyed (texting is off)');
  await own.post('personsave', { loc: LD, id: caller.id, roles: [] });
  ok(/holdControl\('p'\)/.test(pg.slice(pg.indexOf('async function procBody'), pg.indexOf('function removeGo'))) && /id="\$\{p\}hold_until"/.test(pg), 'the page: On hold with its date on the New to process form');
}

section('Cai, 11 Dec (round 6): On hold with a time and a hold note; the Call Hub opens the first person of a tapped tile');
{
  const L6 = (await own.post('loccreate', { name: 'Test Round Six', tz: 'America/Denver' })).id, DAY = 86400, NW = NOW();
  await own.post('personsave', { loc: L6, id: caller.id, roles: ['caller'] }); await own.post('personsave', { loc: L6, id: intv.id, roles: ['interviewer'] });
  const mk = (name, st = 'contacting', at = NW - DAY) => { sql("INSERT INTO applicants (loc_id, name, phone, email, job, source, applied_at, status, processed_at, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,'{}',?,?)",
    L6, name, '+1303555017' + String(Math.floor(Math.random() * 10)), name.toLowerCase().replace(/\W+/g, '.') + '@example.com', 'Charity', 'Indeed', at, st, st === 'new' ? null : at, at, at); return Number(sql('SELECT MAX(id) AS id FROM applicants')[0].id); };
  const mkCall = (app, at, o) => sql('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', app, L6, at, 'Test Caller', o, '');
  const day = (d) => new Date((NW + d * DAY) * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
  const tsAt = (date, hm) => Number(php(['-r', `echo (new DateTimeImmutable('${date} ${hm}', new DateTimeZone('America/Denver')))->getTimestamp();`]));
  const P1 = mk('Test Six Timed'), P2 = mk('Test Six Day'), P3 = mk('Test Six New', 'new', NW - 3600);
  /* 1: a time on the hold day, and the hold note */
  const NOTE = 'Finishing finals.\nCall after 2:30; ask about the IBRE track.';
  const r1 = await cl.post('hold', { id: P1, until: day(2), time: '14:30', note: NOTE });
  ok(r1.a?.status === 'hold' && r1.a.hold_until === tsAt(day(2), '14:30') && r1.a.hold_note === NOTE && r1.a.hold_note_by === 'Test Caller' && r1.a.hold_note_at >= NW && r1.a.offHold === false, 'hold with a time: until that time on that day (office time); the hold note is kept with its line break, who wrote it and when', JSON.stringify(r1.a && [r1.a.hold_until, r1.a.hold_note]));
  ok(r1.a.history[0].kind === 'on hold' && r1.a.history[0].data.time === '14:30' && r1.a.history[0].data.until === day(2) && r1.a.history[0].data.note === NOTE, 'the hold note (and the day and time) go into their history');
  ok((await cl.post('hold', { id: P2, until: day(0), time: '00:01' })).status === 400, 'a time that has already passed is refused');
  ok((await cl.post('hold', { id: P2, time: '10:00' })).status === 400 && (await cl.post('hold', { id: P2, until: day(1), time: '25:00' })).status === 400 && (await cl.post('hold', { id: P2, until: day(1), time: '9am' })).status === 400, 'a time needs a day, and HH:MM');
  /* no time: exactly as round 5 (the start of the day; today refused) */
  const r2 = await cl.post('hold', { id: P2, until: day(1) });
  ok(r2.a?.hold_until === tsAt(day(1), '00:00') && r2.a.hold_note === '' && r2.a.hold_note_at === null && !('time' in r2.a.history[0].data), 'hold without a time: they come off when the day begins, as before (round 5); no note, none kept');
  ok((await cl.post('hold', { id: P3, until: day(0) })).status === 400 && (await cl.post('hold', { id: P3, until: day(1), note: 'Second job interview this week' })).a?.status === 'hold', 'without a time, today is still refused; from Process a hold note goes in too');
  ok(sql('SELECT hold_note FROM applicants WHERE id = ?', P3)[0].hold_note === 'Second job interview this week' && sql('SELECT processed_at FROM applicants WHERE id = ?', P3)[0].processed_at > 0, 'the Process hold stores its note and still counts as processed');
  /* who may: callers and admins, as today */
  ok((await iv.post('hold', { id: P2, until: day(3), time: '09:00', note: 'x' })).status === 403 && (await client().post('hold', { id: P2, until: day(3) })).status === 401, 'an interviewer cannot put anyone on hold; signed out cannot either');
  ok((await a2.post('hold', { id: P2, until: day(3) })).status === 403, 'an admin of another location cannot');
  /* 2: the time comes: off hold at that time, not at the start of the day */
  sql('UPDATE applicants SET hold_until = ? WHERE id = ?', NW + 600, P1); php(['hire.php', 'tick']);
  ok(sql('SELECT status FROM applicants WHERE id = ?', P1)[0].status === 'hold', 'before its time they stay On hold');
  sql('UPDATE applicants SET hold_until = ? WHERE id = ?', NW - 60, P1); php(['hire.php', 'tick']);
  const a1 = (await cl.get('applicant', { id: P1 })).a;
  ok(a1.status === 'contacting' && a1.hold_until === null && a1.offHold === true && a1.hold_note === NOTE, 'when the time comes they come off hold by themselves; their page has the hold note, marked Came off hold');
  const lo = await cl.get('list', { loc: L6, status: 'c:offhold' });
  ok(lo.rows.length === 1 && lo.rows[0].id === P1 && lo.rows[0].hold_note === NOTE && (await cl.get('calltiles', { loc: L6 })).tiles.offhold === 1, 'the Came off hold tile and its list carry the hold note');
  ok((await cl.get('hubnext', { loc: L6 })).a?.hold_note === NOTE, 'and the Call Hub card has it');
  /* the browser: the Call Hub's middle opens the first person of a tapped tile; an empty tile says so; a name opens that one; after a call the next one opens */
  const X1 = mk('Test Six Lmone First', 'contacting', NW - 2 * 3600), X2 = mk('Test Six Lmone Second', 'contacting', NW - 3 * 3600), X3 = mk('Test Six Lmone Third', 'contacting', NW - 4 * 3600);
  for (const x of [X1, X2, X3]) mkCall(x, NW - 1800, 'lm1');
  const PC = process.env.PUPPETEER_CORE;
  if (!PC) ok(false, 'the Call Hub browser checks ran', 'PUPPETEER_CORE is not set (path to a puppeteer-core folder)');
  else {
    const { pathToFileURL } = await import('node:url'); const puppeteer = (await import(pathToFileURL(join(PC, 'lib', 'esm', 'puppeteer', 'puppeteer-core.js')).href)).default;
    const prof = join(D, 'chrome-prof'); mkdirSync(prof);
    const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu', '--user-data-dir=' + prof] });
    const errs = [];
    try {
      const pg = await br.newPage(); await pg.setViewport({ width: 1024, height: 1366 }); pg.on('pageerror', (e) => errs.push(e.message)); pg.on('dialog', (d) => d.accept());
      const wait = (ms = 700) => new Promise((r) => setTimeout(r, ms));
      await pg.goto(BASE, { waitUntil: 'networkidle0' }); await pg.type('#em', 'caller@example.com'); await pg.type('#cd', caller.code); await pg.click('#si button'); await wait(1200);
      await pg.select('#locsel', String(L6)); await wait(900);
      await pg.evaluate(() => document.querySelector('nav button[data-v="hub"]').click()); await wait(1200);
      const mid = () => pg.evaluate(() => ({ text: document.querySelector('#nextc')?.textContent || '', name: document.querySelector('#cname')?.value ?? null, on: [...document.querySelectorAll('#lst tr.click.on')].map((t) => +t.dataset.id) }));
      await pg.evaluate(() => document.querySelector('#ctiles .stat[data-c="lm1"]').click()); await wait(1500);
      let m = await mid(); const order = await pg.evaluate(() => [...document.querySelectorAll('#lst tr.click')].map((t) => +t.dataset.id));
      ok(order.join() === [X1, X2, X3].join() && m.name === 'Test Six Lmone First' && /LM1 · 1 of 3/.test(m.text) && m.on.join() === String(X1), 'tapping a tile opens the first person of its list in the middle, with the Process form (name field), "1 of 3", and the row marked', JSON.stringify([order, m.name, m.on]));
      ok(await pg.evaluate(() => ['#cphone', '#cemail', '#cjob', '#csource', '#cnotes', '#choldgo', '#chold_time', '#chold_note', '[data-o="lm2"]'].every((s) => !!document.querySelector('#nextc ' + s))), 'the middle card has the contact form, the call buttons and the hold box (time, note)');
      ok(await pg.evaluate(() => { const e = document.querySelector('#nextc #cresume'); return !!e && (/View résumé/.test(e.textContent) ? /action=file&fid=\d+/.test(e.getAttribute('href')) : /No résumé on file/.test(e.textContent)); }), 'Cai 18 Dec: the Call Hub card has View résumé (a link to the stored file) or a quiet "No résumé on file"');
      await pg.evaluate((id) => document.querySelector(`#lst tr.click[data-id="${id}"] td`).click(), X3); await wait(1200);
      m = await mid(); ok(m.name === 'Test Six Lmone Third' && /3 of 3/.test(m.text), 'tapping another name opens that one in the middle');
      await pg.evaluate((id) => document.querySelector(`#lst tr.click[data-id="${id}"] td`).click(), X1); await wait(1000);
      await pg.evaluate(() => document.querySelector('#nextc [data-o="lm2"]').click()); await wait(2000);
      m = await mid(); ok(m.name === 'Test Six Lmone Second' && /1 of 2/.test(m.text) && sql('SELECT outcome FROM calls WHERE app_id = ? ORDER BY id DESC LIMIT 1', X1)[0].outcome === 'lm2', 'logging a call opens the next one in the list (the one done has moved to LM2)', m.text.slice(0, 80));
      await pg.evaluate(() => document.querySelector('#ctiles .stat[data-c="lm3"]').click()); await wait(1500);
      m = await mid(); ok(/Nobody here\./.test(m.text) && m.name === null, 'an empty tile: "Nobody here."');
      await pg.evaluate(() => document.querySelector('#ctiles .stat[data-c="offhold"]').click()); await wait(1500);
      m = await mid(); ok(m.name === 'Test Six Timed' && /Came off hold/.test(m.text) && /Finishing finals\./.test(m.text) && /View notes/.test(m.text), 'Came off hold: the hold note is shown big on the card, with View notes');
      await pg.evaluate(() => document.querySelector('#nextc [data-vnotes]').click()); await wait(1200);
      ok(await pg.evaluate(() => /notes/.test(document.querySelector('.modal h2')?.textContent || '') && /Finishing finals/.test(document.querySelector('.modal')?.textContent || '') && /History/.test(document.querySelector('.modal')?.textContent || '')), 'View notes opens their notes and full history');
      await pg.evaluate(() => document.querySelector('.modal #nmx').click());
      await pg.evaluate(() => document.querySelector('[data-cl=""]').click()); await wait(1500);
      m = await mid(); const ev = await pg.evaluate(() => +document.querySelector('#lst tr.click')?.dataset.id);
      ok(m.on.join() === String(ev) && m.name, 'Everyone opens its first person too');
      await pg.evaluate((id) => openApp(id), P1); await wait(1200);
      ok(await pg.evaluate(() => /Came off hold/.test(document.querySelector('#nextc .hpage .holdnote')?.textContent || '') && /Finishing finals/.test(document.querySelector('#nextc .hpage .holdnote')?.textContent || '') && !document.querySelector('.drawer')), 'their page shows the hold note when they come off hold (in the middle on the Call Hub)');
      /* 14 Dec 2026 (Cai: "instead of it opening up separately, can we make it open up in the middle?"): Open their page fills the middle, Back returns */
      await pg.evaluate(() => document.querySelector('#ctiles .stat[data-c="lm2"]').click()); await wait(1500);
      const cardName = await pg.evaluate(() => document.querySelector('#cname')?.value);
      await pg.evaluate(() => document.querySelector('#copen').click()); await wait(1200);
      ok(await pg.evaluate((n) => !document.querySelector('.drawer') && !!document.querySelector('#nextc .hpage') && /Back to the call card/.test(document.querySelector('#nextc #dx')?.textContent || '') && document.querySelector('#nextc .hpage h2')?.textContent.includes(n) && !!document.querySelector('#nextc #dsave'), cardName), 'Open their page opens the full page in the middle (no drawer), with Back to the call card', cardName);
      await pg.evaluate(() => document.querySelector('#nextc #dx').click()); await wait(1200);
      ok((await mid()).name === cardName && !!(await pg.evaluate(() => document.querySelector('#nextc [data-o="lm3"]'))), 'Back to the call card opens the same person\'s call card again');
      /* New to process: the tile, the form in the middle, save opens the next new one; #process lands here */
      const NP1 = mk('Test Six Newone Older', 'new', NW - 3 * 3600), NP2 = mk('Test Six Newtwo Newer', 'new', NW - 3600);
      await pg.evaluate(() => document.querySelector('#ctiles .stat[data-c="lm2"]').click()); await wait(1200);
      ok(await pg.evaluate(() => !document.querySelector('nav button[data-v="process"]') && !!document.querySelector('#ntile .stat[data-c="new"]')), 'no Process tab; the Call Hub has a New to process tile');
      await pg.evaluate(() => document.querySelector('#ntile .stat').click()); await wait(1600);
      let np = await pg.evaluate(() => ({ name: document.querySelector('#nextc #fname')?.value, hash: location.hash, on: document.querySelector('#ntile .stat')?.classList.contains('on'), list: [...document.querySelectorAll('#lst tr.click')].map((t) => +t.dataset.id), srch: !!document.querySelector('#nextc #psearch'), ord: !!document.querySelector('#nextc #porder'), hold: !!document.querySelector('#nextc #pholdgo') && !!document.querySelector('#nextc #phold_until'), today: !!document.querySelector('#nextc #stats') }));
      ok(np.name === 'Test Six Newtwo Newer' && np.hash === '#process' && np.on && np.list.includes(NP1) && np.list.includes(NP2) && np.srch && np.ord && np.hold && np.today, 'the New to process tile opens the newest new applicant in the middle with the Process form (search, order, hold, Today); the right list has the new ones', JSON.stringify(np));
      await pg.evaluate(() => document.querySelector('#nextc #save').click()); await wait(1800);
      np = await pg.evaluate(() => document.querySelector('#nextc #fname')?.value);
      ok(np === 'Test Six Newone Older' && sql('SELECT status FROM applicants WHERE id = ?', NP2)[0].status === 'processed', 'Save moves them to the call list and the next new one opens', np);
      await pg.evaluate(() => document.querySelector('#nextc #popen').click()); await wait(1200);
      ok(await pg.evaluate(() => /Back to New to process/.test(document.querySelector('#nextc #dx')?.textContent || '')), 'Open their page from New to process: Back to New to process');
      await pg.evaluate(() => document.querySelector('#nextc #dx').click()); await wait(1200);
      ok((await pg.evaluate(() => document.querySelector('#nextc #fname')?.value)) === 'Test Six Newone Older', 'Back returns to the same new applicant');
      await pg.evaluate((id) => document.querySelector(`#lst tr.click[data-id="${id}"] td`)?.click(), NP1); await wait(1000);
      await pg.goto(BASE + '#dash', { waitUntil: 'networkidle0' }); await wait(800); await pg.goto(BASE + '#process', { waitUntil: 'networkidle0' }); await wait(1600);
      ok(await pg.evaluate(() => document.querySelector('nav button.on')?.dataset.v === 'hub' && !!document.querySelector('#nextc #psearch')), 'an old #process link lands on the Call Hub\'s New to process');
      await pg.close();
    } catch (e) { errs.push(e.message); }
    await br.close(); ok(errs.length === 0, 'no script errors in the Call Hub checks', errs.join(' | ').slice(0, 500));
  }
  /* once called, they leave Came off hold; the note stays in their history */
  await cl.post('call', { id: P1, outcome: 'noanswer' });
  const a1c = (await cl.get('applicant', { id: P1 })).a; ok(a1c.offHold === false && a1c.history.some((x) => x.kind === 'on hold' && x.data.note === NOTE), 'once called they leave Came off hold; the hold note stays in their history');
  for (const p of [caller, intv]) await own.post('personsave', { loc: L6, id: p.id, roles: [] });
}

section('export');
const ex = await own.raw('export', { loc: L1 }); const zb = Buffer.from(await ex.arrayBuffer());
writeFileSync(join(D, 'export.zip'), zb); const zl = execFileSync('unzip', ['-l', join(D, 'export.zip')]).toString();
ok(/application\/zip/.test(ex.headers.get('content-type')) && /applicants\.csv/.test(zl) && /calls\.csv/.test(zl) && /interviews\.csv/.test(zl) && /outbox\.csv/.test(zl) && /resumes\/\d+-\d+-four\.pdf/.test(zl), 'the zip has applicants, calls, interviews, outbox and resumes', zl);
const apCsv = execFileSync('unzip', ['-p', join(D, 'export.zip'), 'applicants.csv']).toString();
ok(apCsv.split('\n')[0].startsWith('id,name,phone,email,job,source') && /Test Applicant 1/.test(apCsv) && !/Test Fixture/.test(apCsv), 'applicants.csv is this location only');
ok((await cl.raw('export', { loc: L1 })).status === 403, 'export is for admins');

section('AI read (off unless its setting and key are both there)');
ok((await own.post('aiset', { on: true })).aiOn === false && aiCalls === 0, 'setting on but no key file: still off');
execFileSync('mkdir', ['-p', dirname(AIKEY)]); writeFileSync(AIKEY, 'test-key-not-real\n');
ok((await cl.post('aiset', { on: false })).status === 403, 'only the owner switches it');
{ const fd = new FormData(); fd.append('loc', L1); fd.append('files[]', new Blob([makePdf(['Test Applicant Eleven', 'test.eleven@example.com'])]), 'eleven.pdf');
  const r = await own.call('resumes', {}, fd); const x = JSON.parse(sql('SELECT extra FROM applicants WHERE id = ?', r.results[0].id)[0].extra);
  ok(aiCalls === 1 && x.read.ai === true && x.read.sales === true && x.read.work[0].role === 'Canvasser', 'with both, the read asks the model (a local stand-in here), kept on the server');
  ok(!/"(ai|read|skills|sales|aiCity)"/.test(JSON.stringify((await own.get('applicant', { id: r.results[0].id })).a)), 'and still nothing of it reaches the page'); }
await own.post('aiset', { on: false }); rmSync(AIKEY);

section('demo mode (the Demo switch, a separate made-up store)');
{
  const sqlDemo = (s, ...a) => JSON.parse(php(['-r', `require 'lib.php'; setMode('demo'); $r = q($argv[1], json_decode($argv[2], true)); echo json_encode(stripos(trim($argv[1]), 'select') === 0 ? $r->fetchAll() : ['n' => $r->rowCount()]);`, s, JSON.stringify(a)]));
  const realFile = () => { const f = join(DATA, 'hire.sqlite'); return createHash('sha256').update(readFileSync(f)).digest('hex') + ':' + (existsSync(f + '-wal') ? statSync(f + '-wal').size : 0); };
  const realCounts = () => JSON.stringify(sql('SELECT (SELECT COUNT(*) FROM applicants) a, (SELECT COUNT(*) FROM calls) c, (SELECT COUNT(*) FROM interviews) i, (SELECT COUNT(*) FROM outbox) o, (SELECT COUNT(*) FROM history) h, (SELECT COUNT(*) FROM people) p, (SELECT COUNT(*) FROM booklinks) b, (SELECT COUNT(*) FROM files) f, (SELECT COUNT(*) FROM mailin) m, (SELECT COUNT(*) FROM templates) t, (SELECT COUNT(*) FROM spend) s, (SELECT group_concat(settings) FROM locations) l')[0]);
  /* not signed in: no switch */
  ok((await client().post('demo', { on: true })).status === 401, 'a visitor who is not signed in cannot switch to demo');
  { const r = await fetch(BASE + 'api/hire.php?action=demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hire': '1', cookie: 'hiredesk=' + 'a'.repeat(48) }, body: '{"on":true}' }); ok(r.status === 401 && !existsSync(join(DATA, 'demo', 'sessions', createHash('sha256').update('a'.repeat(48)).digest('hex') + '.json')), 'a made-up session cookie cannot switch either'); }
  const dA = client(), dB = client(), dC = client();
  for (const c of [dA, dB, dC]) await c.post('signin', { email: OWNER.email, code: OWNER.code });
  ok((await dA.get('me')).demo === false, 'Demo starts off');
  const c0 = realCounts(), realList0 = (await dB.get('list', { loc: 'all' })).rows.length, set0 = JSON.stringify((await dB.get('loc', { loc: L1 })).loc.settings);
  const on = await dA.post('demo', { on: true }); await dC.post('demo', { on: true });
  const dm = await dA.get('me'), rm = await dB.get('me');
  ok(on.ok && dm.demo === true && /^Demo: made-up data\. Nothing here is real\.$/.test(dm.band) && dm.canReset === true, 'switched on: this session is in demo, with the band');
  ok(rm.demo === false && rm.locations.length === me.locations.length + 2 - 2 + (rm.locations.length - me.locations.length), 'another session of the same person stays real (the mode is per session)');
  ok(dm.owner === true && dm.name === 'Test Owner' && dm.locations.map((l) => l.name).join('|') === 'Surge – Englewood|Colorado Springs (demo)', 'the same account in demo: owner there too, the two demo locations', dm.locations.map((l) => l.name).join('|'));
  const DL1 = dm.locations[0].id, DL2 = dm.locations[1].id;
  const all0 = (await dA.get('list', { loc: 'all', status: 'open' })).rows.length + (await dA.get('list', { loc: 'all', status: 'removed' })).rows.length + (await dA.get('list', { loc: 'all', status: 'left' })).rows.length;
  ok(all0 >= 200 && all0 <= 300, 'demo holds about 250 made-up applicants', String(all0));
  const cover = {}; for (const st of Object.keys(dm.statuses)) cover[st] = (await dA.get('list', { loc: 'all', status: st })).rows.length;
  ok(Object.values(cover).every((n) => n > 0), 'every status has people in demo', JSON.stringify(cover));
  { const dt = (await dA.get('calltiles', { loc: DL1 })).tiles; ok(Object.values(dt).length === 8 && Object.values(dt).every((n) => n > 0), 'demo: every Call Hub tile has people (New / Open, No answer, LM1-3, Reactivation, On hold, Came off hold)', JSON.stringify(dt));
    const dl3 = (await dA.get('list', { loc: DL1, status: 'c:lm3' })).rows; ok(dl3.length === dt.lm3 && (await dA.get('next', { loc: DL1, q: dl3[0].name.split(' ')[1] })).others.some((x) => x.id === dl3[0].id), 'demo: a tile lists its people; the Process search finds them on the desk', String(dl3.length)); }
  const team = (await dA.get('team', { loc: DL1 })).people;
  ok(team.length >= 10 && team.filter((p) => p.roles.includes('caller')).length >= 4 && team.filter((p) => p.roles.includes('admin')).length >= 2 && team.filter((p) => p.roles.includes('interviewer')).length >= 3 && team.every((p) => p.owner || /@example\.net$/.test(p.email)), 'invented staff: 2 admins, 4 callers, 3 interviewers (example.net)', JSON.stringify(team.map((p) => p.roles.join('+'))));
  /* 9 Dec: Cai's texts and the questionnaire are in demo too */
  { const dtp = Object.fromEntries((await dA.get('templates', { loc: DL1 })).templates.map((t) => [t.tkey, t])); const dq = (await dA.get('loc', { loc: DL1 })).loc.settings.questionnaire;
    ok(/^Good morning {first_name}/.test(dtp['cad:open'].text) && dtp['free:referral-pr-day-1'] && dtp['free:interview-calendar-link'] && dtp.questionnaire && /{questionnaire_link}/.test(dtp.questionnaire.body), 'demo: Cai\'s texts and the Round 3 questionnaire template are on the demo Englewood');
    ok(dq.questions.length === 25 && dq.questions.some((x) => x.type === 'heading') && !dq.questions.some((x) => x.example) && dq.autoRound > 0, 'demo: the questionnaire has Cai\'s real questions and an automatic round');
    const withQ = sqlDemo('SELECT app_id FROM qanswers').map((x) => x.app_id); ok(withQ.length >= 3, 'demo: a few made-up applicants already have answers');
    const dap = (await dA.get('applicant', { id: withQ[0] })).a; ok(dap.questionnaire.rows.length === 1 && dap.questionnaire.rows[0].items.some((i) => i.a !== '') && /@example\.(com|net)$/.test(dap.email), 'demo: the profile\'s Questionnaire panel shows answers');
    const dal = await dA.get('alerts'); ok(dal.alerts.length >= 3 && dal.unseen >= 1, 'demo: the owner sees the interviewer alerts');
    const dsend = await dA.post('qsend', { id: (await dA.get('list', { loc: DL1, status: 'contacting' })).rows.find((r) => r.email)?.id }); const dtok = (dsend.a.outbox.find((m) => m.trig === 'questionnaire' && m.channel === 'email')?.body.match(/q\/\?t=(demo-[a-f0-9]{32})/) || [])[1];
    ok(dtok, 'demo: a questionnaire link made in demo carries demo- in its token');
    const dpg = await fetch(new URL('q/?t=' + dtok, BASE)), dpt = await dpg.text(); ok(dpg.status === 200 && /Demo: made-up data\. Nothing here is real\./.test(dpt) && (await fetch(new URL('q/?t=' + dtok.replace('demo-', ''), BASE))).status === 404, 'demo: the page opens in demo with the band; the same token without demo- is a 404 in the real store');
    const dpost = await fetch(new URL('q/?t=' + dtok, BASE), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.fromEntries(dq.questions.filter((x) => x.type !== 'heading').map((x) => [x.id, x.type === 'choice' ? x.options[0] : x.type === 'date' ? '2026-12-20' : 'Demo answer.']))) }); ok(/saved/.test(await dpost.text()), 'demo: an applicant can answer from the link');
    const dqp = await (await fetch(new URL("q/?t=" + dtok, BASE))).text(); ok((dqp.match(/<h2 class="sec">/g) || []).length === 4 && /type="date"/.test(dqp) && /Fired up/.test(dqp) && /First and Last Name/.test(dqp), 'demo: the page shows her four section headings, the date field and her choices'); }
  /* 10 Dec (Cai, round 5): the Final round, Orientation, the Dashboard and the scheduler are in demo too */
  { const dl = (await dA.get('loc', { loc: DL1 })).loc, dr = dl.rounds.map((r) => r.name).join('|');
    ok(dr === '1st interview|2nd interview|Final round|Orientation|First day' && dl.settings.questionnaire.autoRound === dl.rounds[2].id, 'demo: the rounds are 1st, 2nd, Final round, Orientation, First day; the questionnaire goes with the Final round', dr);
    ok(sqlDemo("SELECT COUNT(*) AS n FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE r.name = 'Final round'")[0].n > 3 && sqlDemo("SELECT COUNT(*) AS n FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE r.name = 'Orientation'")[0].n > 3, 'demo: made-up people in the Final round and in Orientation');
    const dd = (await dA.get('dash', { loc: DL1, range: 'week' })).dash; const nums = dd.sections.flatMap((x) => x.tiles.map((t) => t.n));
    ok(dd.sections.map((x) => x.title).join('|') === 'Leads|Calls|1st interview|2nd interview|Final round|Orientation|First day|Brought on board|Coming up' && nums.filter((n) => n > 0).length >= 10 && dd.byJob, 'demo: the Dashboard is filled in (this week), per job', JSON.stringify(dd.sections.map((x) => x.title + ':' + x.tiles.map((t) => t.n).join(','))));
    const ds = await dA.get('schedules', { loc: DL1 }); ok(ds.schedules.length === 3 && ds.emailOn === false && ds.schedules.every((x) => x.cfg.sms === false && x.next) && ds.schedules.some((x) => x.last && /dry run/.test(x.last.mode)), 'demo: three made-up schedules, email off (dry runs), with runs in the log', JSON.stringify(ds.schedules.map((x) => [x.name, x.last])));
    const dlog = (await dA.get('schedruns', { id: ds.schedules[0].id })).runs; ok(dlog.length >= 1 && dlog.every((u) => u.mode === 'dry run'), 'demo: the run log shows who would have got it');
    const dfin = dl.rounds[2], dslot = (await dA.get('slots', { round: dfin.id, days: 21 })).slots.find((x) => x.left > 0), dwho = (await dA.get('list', { loc: DL1, status: 'showed' })).rows.find((x) => x.email && x.status === 'showed');
    const dbk = await dA.post('book', { id: dwho.id, round: dfin.id, start: dslot.start }); const dm2 = dbk.a.outbox.find((m) => m.trig === 'booked:' + dfin.id && m.channel === 'email');
    ok(dm2 && /q\/\?t=demo-[a-f0-9]{32}/.test(dm2.body) && /^held/.test(dm2.status), 'demo: booked into the Final round, the confirmation email carries the questionnaire link (held)', dm2?.body?.slice(0, 200));
    const dnew = (await dA.get('next', { loc: DL1 })).a; const dh = await dA.post('hold', { id: dnew.id, until: new Date(Date.now() + 3 * 86400e3).toLocaleDateString('en-CA', { timeZone: 'America/Denver' }) });
    ok(dh.a.status === 'hold' && dh.a.hold_until > NOW(), 'demo: On hold from Process with a date'); }
  const allApps = (await dA.get('list', { loc: 'all', status: 'open' })).rows;
  ok(allApps.every((a) => /^\+1(303|720|719|970)5550[12]\d\d$/.test(a.phone) || a.phone === '') && allApps.every((a) => a.email === '' || /@example\.(com|net)$/.test(a.email)), 'demo phones are 555-01xx, emails example.com / example.net');
  ok((await dB.get('list', { loc: 'all' })).rows.length === realList0, 'the real session still sees only the real applicants');
  /* a busy demo session: every kind of action (from here until the check below, only demo requests) */
  const h0 = realFile(), later = [];
  const nx = (await dA.get('next', { loc: DL1 })).a; ok(nx && (await dA.post('process', { id: nx.id, fields: {} })).a.status === 'processed', 'demo: processing');
  const hn = (await dA.get('hubnext', { loc: DL1 })).a; const c1 = await dA.post('call', { id: hn.id, outcome: 'lm1' });
  ok(c1.ok && c1.a.outbox.some((o) => (o.trig === 'lm1' || /^sequence: /.test(o.trig)) && /^held/.test(o.status)) && (c1.a.next_at >= NOW() - 5 || c1.a.status === 'hold'), 'demo: Call Hub outcome, its template held, the follow-up rule (the demo Englewood runs Cai\'s sequence)', JSON.stringify([c1.status, c1.a?.status, c1.a?.next_at, c1.a?.outbox?.slice(0, 3).map((o) => o.trig + ' ' + o.status)]));
  const hn2 = (await dA.get('hubnext', { loc: DL1, skip: String(hn.id) })).a; ok((await dA.post('call', { id: hn2.id, outcome: 'callback', at: new Date(Date.now() + 86400e3).toISOString().slice(0, 13) + ':00' })).ok, 'demo: call back at');
  const hn3 = (await dA.get('hubnext', { loc: DL1, skip: hn.id + ',' + hn2.id })).a; const bl = await dA.post('booklink', { id: hn3.id, fromCall: 1 });
  const ltxt = bl.a.outbox.find((o) => o.trig === 'bookinglink' && o.channel === 'text'); const dtok = (ltxt?.body.match(/book\/\?t=(demo-[a-f0-9]{32})/) || [])[1];
  ok(bl.ok && dtok, 'demo: a self-booking link carries demo- in its token', ltxt?.body);
  const R1 = (await dA.get('loc', { loc: DL1 })).loc.rounds[0];
  const sl = (await dA.get('slots', { round: R1.id, days: 21 })).slots; const full = sl.find((s) => s.left === 0), open = sl.find((s) => s.left > 1);
  const bookee = (await dA.get('list', { loc: DL1, status: 'contacting' })).rows[0];
  ok(full && (await dA.post('book', { id: bookee.id, round: R1.id, start: full.start })).status === 409, 'demo: a full slot (made full by the seed) cannot be booked');
  const bk = await dA.post('book', { id: bookee.id, round: R1.id, start: open.start, fromCall: 1 }); ok(bk.ok && bk.a.status === 'booked', 'demo: booking an open seat');
  const ivb = bk.a.interviews.find((i) => i.status === 'booked'); ok((await dA.post('mark', { iv: ivb.id, status: 'confirmed' })).ok && (await dA.post('mark', { iv: ivb.id, status: 'cancelled' })).a.status === 'contacting', 'demo: confirm and cancel');
  const sh = (await dA.get('list', { loc: 'all', status: 'showed' })).rows[0]; ok((await dA.post('hire', { id: sh.id, role: 'Field sales' })).a.status === 'hired', 'demo: brought on board');
  const ho = (await dA.get('list', { loc: DL1, status: 'processed' })).rows[0]; ok((await dA.post('hold', { id: ho.id })).a.status === 'hold' && (await dA.post('unhold', { id: ho.id })).a.status === 'contacting', 'demo: on hold and back');
  const rc = (await dA.get('list', { loc: 'all', status: 'removed' })).rows.find((x) => x.removed_reason === 'No response'); ok((await dA.post('reactivate', { id: rc.id })).a.status === 'react', 'demo: reactivate by hand');
  ok((await dA.post('rate', { id: ho.id, rating: 5, qnote: 'Has a car' })).a.rating === 5, 'demo: stars and a note');
  const ad = await dA.post('add', { loc: DL1, name: 'Demo Only Person', phone: '303-555-0188', email: 'demo.only@example.com', source: 'Walk-in', job: 'Sales representative' });
  ok(ad.ok && ad.saved, 'demo: add by hand');
  ok((await dA.post('remove', { id: ad.id, reason: 'Not a fit' })).a.status === 'removed' && (await dA.post('restore', { id: ad.id })).a.status === 'new', 'demo: remove and bring back');
  const samples = (await dA.get('demosample', {})).samples.map((s) => s.name);
  ok(['indeed-new-application.eml', 'ziprecruiter-candidate.eml', 'ad-lead-form.eml', 'board-missing-contact.eml', 'import-sample.csv'].every((n) => samples.includes(n)) && samples.some((n) => n.endsWith('.pdf')), 'demo: intake samples (emails, resumes, a CSV)', samples.join());
  const getS = async (n) => Buffer.from(await (await dA.raw('demosample', { name: n })).arrayBuffer());
  const m1 = await dA.post('mailin', { loc: DL1, raw: (await getS('indeed-new-application.eml')).toString() }), m2 = await dA.post('mailin', { loc: DL1, raw: (await getS('indeed-new-application.eml')).toString() });
  ok(m1.result === 'done' && !m1.merged && m2.merged === true, 'demo: a pasted job-board email comes in; the same again is a duplicate', JSON.stringify([m1.result, m2.merged]));
  ok((await dA.post('mailin', { loc: DL1, raw: (await getS('board-missing-contact.eml')).toString() })).result === 'needs fix', 'demo: one with no contact waits for a fix');
  const ci = await dA.post('csvimport', { loc: DL1, csv: (await getS('import-sample.csv')).toString(), dupChoice: 'skip' }); ok(ci.ok && ci.counts.added === 3 && ci.counts.skipped === 1, 'demo: CSV import, with the duplicate check', JSON.stringify(ci.counts));
  { const fd = new FormData(); fd.append('loc', DL1); fd.append('files[]', new Blob([await getS(samples.find((n) => n.endsWith('.pdf')))]), 'resume.pdf'); const r = await dA.call('resumes', {}, fd); ok(r.ok && r.results[0].saved, 'demo: resume upload'); }
  let repOk = true; for (const k of ['show', 'source', 'activity', 'bookedby', 'retention']) { const r = await dA.get('report', { loc: DL1, kind: k, from: new Date(Date.now() - 95 * 86400e3).toISOString().slice(0, 10) }); if (!r.ok || !r.report.rows.length) repOk = false; }
  ok(repOk, 'demo: every report has rows');
  { const r = await dA.get('report', { loc: DL1, kind: 'source', from: new Date(Date.now() - 95 * 86400e3).toISOString().slice(0, 10) }); const ci2 = r.report.cols.findIndex((c) => /hire/i.test(c) && /cost|per/i.test(c)); ok(r.report.rows.some((row) => row[0] === 'Indeed' && row[ci2] !== '' && row[ci2] !== undefined), 'demo: the monthly spend gives cost per hire', JSON.stringify(r.report.cols)); }
  { const r = await dA.raw('report', { loc: DL1, kind: 'activity', csv: '1' }); ok(r.status === 200 && /DEMO-hiring-activity\.csv/.test(r.headers.get('content-disposition')), 'demo: report CSV, named DEMO-'); }
  { const r = await dA.raw('export', { loc: DL1 }); const zb = Buffer.from(await r.arrayBuffer()); writeFileSync(join(D, 'demo-export.zip'), zb); const csv = execFileSync('unzip', ['-p', join(D, 'demo-export.zip'), 'applicants.csv']).toString();
    ok(/DEMO-hiring-export/.test(r.headers.get('content-disposition')) && csv.includes('Demo Only Person') && !/Test Applicant/.test(csv), 'demo: the export is the demo store only'); }
  { const rb = await dA.get('rqbatches', { loc: DL1 }); const b0 = rb.batches[0]; const dd = await dA.post('rqdedupe', { loc: DL1 });
    ok(rb.batches.length === 1 && b0.files === 7 && b0.read === 6 && b0.removed === 1 && dd.inQueue === 1 && dd.onDesk === 1, 'demo: a made-up resume batch waits in the queue (one twice, one already on the desk, one removed)', JSON.stringify([b0, dd]));
    const tp = (await dA.get('templates', { loc: DL1 })).templates; ok(tp.some((t) => /^We saved you a seat/.test(t.subject)) && tp.some((t) => t.tkey === 'free:follow-up'), 'demo: Cai\'s templates on the demo Englewood'); }
  const tA = await dA.post('tplsave', { loc: DL1, tkey: 'new', name: 'Demo note', subject: 'Hi', body: 'Hi {first_name}', text: 'Hi {first_name}' }); ok(tA.ok, 'demo: templates');
  ok((await dA.post('locsave', { loc: DL1, settings: { phone: '303-555-0177', stagnantDays: 9 } })).ok, 'demo: settings');
  const fdm = await dA.post('feedmake', {}); ok(/api\/feed\.php\?t=demo-[a-f0-9]{40}$/.test(fdm.url), 'demo: a calendar feed address carries demo-');
  { const r = await fetch(fdm.url); const t = await r.text(); ok(r.status === 200 && /X-WR-CALNAME:DEMO/.test(t), 'the demo feed opens and says DEMO'); later.push(async () => ok((await fetch(fdm.url.replace('t=demo-', 't='))).status === 404, 'the same token without demo- is a 404 (the real store has no such feed)')); }
  { const r = await fetch(new URL('book/?t=' + dtok, BASE)); const t = await r.text(); ok(r.status === 200 && /Demo: made-up data\. Nothing here is real\./.test(t), 'a demo booking link opens in demo, with the band');
    later.push(async () => ok((await fetch(new URL('book/?t=' + dtok.replace('demo-', ''), BASE))).status === 404, 'the demo token without demo- is a 404 in the real store'));
    const st = (t.match(/name="start" value="(\d+)"/) || [])[1]; const fd = new FormData(); fd.append('start', st);
    const p = await fetch(new URL('book/?t=' + dtok, BASE), { method: 'POST', body: fd }); ok(p.status === 200 && /booked/.test(await p.text()), 'demo: the applicant books from their link'); }
  { const day = new Date(open.start * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' }); const pv = await dA.get('resendplan', { round: R1.id, day }); const rs = await dA.post('resend', { round: R1.id, day }); ok(pv.ok && rs.ok && rs.queued >= 1, 'demo: one-tap resend', JSON.stringify(rs)); }
  { const ph = allApps.find((a) => a.phone && a.loc_id === DL1 && !['removed'].includes(a.status)).phone; const r = await dA.post('missedcall', { loc: DL1, number: ph }); ok(r.on === true && r.found === true && r.queued === 1, 'demo: the missed-call stub (on in demo Englewood) writes a held text', JSON.stringify(r)); }
  { const r = await fetch(new URL('apply/?l=surge-englewood', BASE), { headers: { cookie: dA.cookie } }); const t = await r.text(); ok(/Demo: made-up data/.test(t), 'the apply page preview in demo carries the band');
    later.push(async () => { const r2 = await fetch(new URL('apply/?l=surge-englewood', BASE)); ok(!/Demo: made-up data/.test(await r2.text()), 'the apply page without a demo session is the real one'); });
    await dA.post('locsave', { loc: DL1, settings: { apply: { open: true } } });   /* closed by default since 12 Dec 2026, in demo too */
    const fd = new FormData(); for (const [k, v] of Object.entries({ name: 'Demo Apply Person', phone: '303-555-0187', email: '', job: 'Sales representative', heard: 'Indeed', consent: '1' })) fd.append(k, v);
    await fetch(new URL('apply/?l=surge-englewood', BASE), { method: 'POST', body: fd, headers: { cookie: dA.cookie } });
    ok((await dA.get('list', { loc: DL1, q: 'Demo Apply Person' })).rows.length === 1, 'an application from the demo preview lands in demo'); }
  ok((await dA.get('calendar', { loc: DL1 })).interviews.length > 5 && (await dA.get('hubstats', { loc: DL1 })).stats.calls.n >= 1 && (await dA.get('hired', { loc: DL1 })).rows.length > 5, 'demo: calendar, Call Hub numbers, brought on board are filled');
  /* the real store was never opened */
  ok(realFile() === h0, 'after a busy demo session the real hire.sqlite is byte for byte the same');
  ok(realCounts() === c0, 'and its row counts and settings are unchanged');
  for (const f of later) await f();
  ok(sqlDemo('SELECT status FROM outbox').every((m) => /^held|^cancelled/.test(m.status)) && sqlDemo("SELECT COUNT(*) n FROM outbox WHERE trig = 'missedcall'")[0].n === 1, 'demo: nothing sent either (outbox held)');
  /* real writes stay out of demo; demo data stays out of real */
  const ra = await dB.post('add', { loc: L1, name: 'Test Real Only', phone: '303-555-0186', source: 'Walk-in', job: 'Sales representative' }); ok(ra.saved, 'a real write meanwhile');
  ok((await dA.get('list', { loc: 'all', q: 'Real Only' })).rows.length === 0, 'real data never appears in demo');
  ok((await dB.get('list', { loc: 'all', q: 'Demo Only' })).rows.length === 0 && (await dB.get('list', { loc: 'all', q: allApps[0].name })).rows.length === 0, 'demo data never appears in real lists');
  { const r = await dB.raw('export', { loc: L1 }); writeFileSync(join(D, 'real-export.zip'), Buffer.from(await r.arrayBuffer())); const csv = execFileSync('unzip', ['-p', join(D, 'real-export.zip'), 'applicants.csv']).toString();
    ok(!/DEMO/.test(r.headers.get('content-disposition')) && !csv.includes('Demo Only Person') && !csv.includes(allApps[0].name) && csv.includes('Test Real Only'), 'the real export has no demo data'); }
  ok(JSON.stringify((await dB.get('loc', { loc: L1 })).loc.settings) === set0, 'demo settings changes did not touch the real settings');
  { const rf = await dB.post('feedmake', {}); ok(!/demo-/.test(rf.url) && (await fetch(rf.url.replace('t=', 't=demo-'))).status === 404, 'a real feed token with demo- is a 404 (feeds kept apart)'); const t = await (await fetch(rf.url)).text(); ok(!/DEMO|Demo Only/.test(t), 'the real feed has no demo interviews'); await dB.post('feedoff', {}); }
  { const rt = (sql("SELECT body FROM outbox WHERE trig = 'bookinglink' AND channel = 'text' ORDER BY id DESC LIMIT 1")[0]?.body.match(/t=([a-f0-9]{32})/) || [])[1]; ok(rt && (await fetch(new URL('book/?t=demo-' + rt, BASE))).status === 404, 'a real booking token never opens in demo'); }
  /* a caller in demo: their roles mirrored */
  ok((await cl.post('demo', { on: true })).ok, 'a caller switches on');
  { const m = await cl.get('me'); ok(m.demo && m.locations.length === 2 && m.locations.every((l) => l.roles.join() === 'caller') && !m.canReset, 'the caller has the same role in demo (every demo location), no reset');
    ok((await cl.get('team', { loc: DL1 })).status === 403 && (await cl.post('demoreset', {})).status === 403, 'a caller in demo still cannot open admin or reset');
    ok((await cl.post('demo', { on: false })).ok && (await cl.get('me')).demo === false && (await cl.get('me')).locations.length === 1, 'switched off: the real desk again'); }
  ok((await dB.post('demoreset', {})).status === 403, 'Reset demo is refused outside demo');
  /* reset */
  const rs = await dA.post('demoreset', {});
  ok(rs.ok && (await dA.get('list', { loc: 'all', q: 'Demo Only' })).rows.length === 0 && (await dA.get('list', { loc: 'all', q: 'Demo Apply' })).rows.length === 0, 'Reset demo puts the seed back (what was added is gone)');
  { const n = (await dA.get('list', { loc: 'all', status: 'open' })).rows.length + (await dA.get('list', { loc: 'all', status: 'removed' })).rows.length + (await dA.get('list', { loc: 'all', status: 'left' })).rows.length; ok(Math.abs(n - all0) <= 2, 'the same number of made-up applicants again', n + ' vs ' + all0); }
  ok((await dA.get('me')).demo === true && (await dC.get('me')).demo === true && (await dC.get('me')).owner === true, 'every demo session survives the reset');
  ok((await fetch(fdm.url)).status === 404, 'feeds and links made before the reset are gone with it');
  ok(realFile() !== '' && realCounts() !== c0 && JSON.parse(realCounts()).a === JSON.parse(c0).a + 1, 'the reset did not touch the real store (only the one real write)');
  /* sign out from demo ends the session */
  ok((await dC.post('signout', {})).ok && (await dC.get('me')).status === 401, 'signing out from demo ends the sign-in');
  ok((await dA.post('demo', { on: false })).ok && (await dA.get('me')).demo === false, 'switched off');
  /* the seed: deterministic, every status and source */
  const T = Math.floor(Date.now() / 1000);
  const dump = () => php(['-r', `require 'lib.php'; setMode('demo'); $o = []; foreach (['people','roles','locations','rounds','applicants','files','history','calls','interviews','outbox','templates','spend','mailin','booklinks','qlinks','qanswers','alerts'] as $t) $o[$t] = all("SELECT * FROM $t ORDER BY 1"); echo md5(json_encode($o));`]);
  const s1 = JSON.parse(php(['hire.php', 'demoreset', '--seed', '11', '--now', String(T)])); const d1 = dump();
  const s2 = JSON.parse(php(['hire.php', 'demoreset', '--seed', '11', '--now', String(T)])); const d2 = dump();
  ok(s1.ok && d1 === d2 && JSON.stringify(s1.status) === JSON.stringify(s2.status), 'the seed is deterministic (same seed and day: the same rows)');
  ok(Object.keys(me.statuses || dm.statuses).every((k) => (s1.status[k] || 0) > 0), 'the seed covers every status', JSON.stringify(s1.status));
  ok(['Indeed', 'Facebook ads', 'ZipRecruiter', 'Instagram ads', 'Apply page', 'Referral', 'Walk-in', 'Import'].every((k) => (s1.source[k] || 0) > 0) && s1.totals.applicants >= 230 && s1.totals.applicants <= 270, 'every source, about 250 applicants', JSON.stringify(s1.source));
  ok(dump() !== (php(['hire.php', 'demoreset', '--seed', '12', '--now', String(T)]), dump()), 'another seed, another picture');
  ok(JSON.parse(php(['hire.php', 'check'])).store === 'real' && JSON.parse(php(['hire.php', 'check', '--demo'])).store === 'demo' && JSON.parse(php(['hire.php', 'check'])).applicants === JSON.parse(c0).a + 1, 'the command line: check is real, --demo the demo store');
}

section('Cai, 17 Dec: her two templates, the booking panel\'s confirmation email, the versions (Blank, ADA export), nothing sends');
{
  /* 4: Cai's two templates of 16 Dec, only where missing */
  const c8 = JSON.parse(php(['hire.php', 'cai8', '--loc', 'surge-englewood'])), c8b = JSON.parse(php(['hire.php', 'cai8', '--loc', 'surge-englewood']));
  const r0 = R[0].id, vk = 'booked:' + r0 + ':virtual';
  ok(c8.templates[vk] === 'added' && c8.templates['free:referral-outreach'] === 'added' && c8b.templates[vk] === 'already there (kept)', 'cai8 adds the virtual 1st-round confirmation and Referral outreach once; a second run keeps them', JSON.stringify([c8, c8b]));
  const tp = Object.fromEntries((await own.get('templates', { loc: L1 })).templates.map((t) => [t.tkey, t]));
  ok(/^We saved you a seat, \{first_name\}! Interview Confirmation for Surge Inc$/.test(tp[vk].subject) && /preliminary virtual interview/.test(tp[vk].body) && /\[ZOOM LINK NEEDED: paste the plain zoom\.us meeting link here\]/.test(tp[vk].body) && /Zoom ID: 226 444 4576/.test(tp[vk].body) && /Zoom Passcode: FullSend/.test(tp[vk].body) && /\{when\}/.test(tp[vk].body) && !/http/.test(tp[vk].body) && +tp[vk].text_on === 0, 'the virtual confirmation: her words, {when}, a marked Zoom-link blank (no tracking link), no text');
  ok(tp['free:referral-outreach'].name === 'Referral outreach (email)' && /^We heard you're worth meeting/.test(tp['free:referral-outreach'].subject) && /Englewood - on W\. Hampden/.test(tp['free:referral-outreach'].body) && /Best Regards,\n\nThe Executive Team\nSurge Inc\n720-719-5495$/.test(tp['free:referral-outreach'].body.trim()) && tp['free:referral-pr-day-1'] === undefined || tp['free:referral-outreach'], 'Referral outreach is a named template sent by hand');
  { const pv = await own.post('tplpreview', { loc: L1, tkey: 'free:referral-outreach' }); ok(/Best Regards,\n\nThe Executive Team\nSurge Inc\n720-719-5495$/.test(pv.preview.body.trim()) && !/Thanks,\nSurge/.test(pv.preview.body), 'Cai 18 Dec: the Referral email carries her usual signature (The Executive Team / Surge Inc / 720-719-5495)');
    ok(/If you have any trouble joining the Zoom call or need anything before your interview, don't hesitate to reach out\.\n\nThe Executive Team/.test(tp[vk].body) && !/finding our office/.test(tp[vk].body), 'Cai 18 Dec: the VIRTUAL confirmation ends with the Zoom line, not the office line'); ok(Object.entries(tp).some(([k, t]) => k !== vk && /finding our office/.test(t.body)), 'the in-person confirmations keep the office line'); }
  ok(sql("SELECT COUNT(*) n FROM kv WHERE k LIKE 'templates.before-cai8.%'")[0].n >= 1, 'the templates before are kept (kv templates.before-cai8.*)');

  /* 3: the booking panel's confirmation email */
  const sv = await own.get('slots', { round: r0, days: 21 });
  ok(sv.formats.map((f) => f.k).join() === ',virtual' && sv.formats[1].needs === true && sv.fmtDefault === '', 'the panel lists in person and virtual (marked: a blank to fill); in person first', JSON.stringify(sv.formats));
  const fA = (await own.post('add', { loc: L1, name: 'Test Format One', phone: '303-555-0491', email: 'format.one@example.com', source: 'Walk-in', job: 'Sales representative' })).id;
  const fB = (await own.post('add', { loc: L1, name: 'Test Format Two', phone: '303-555-0492', email: 'format.two@example.com', source: 'Walk-in', job: 'Sales representative' })).id;
  const fs = sv.slots.filter((s) => s.left >= 2 && s.start > NOW() + 86400);
  { const bp = await own.post('book', { id: fA, round: r0, start: fs[0].start, format: 'phone' }); ok(bp.status === 400 && /no phone confirmation/.test(bp.error), 'a format the round has no confirmation for is refused', JSON.stringify([bp.status, bp.error, fA, fs.length])); }
  const bv = await own.post('book', { id: fA, round: r0, start: fs[0].start, format: 'virtual' });
  const ivv = bv.a.interviews.find((i) => i.status === 'booked');
  ok(bv.ok && ivv.format === 'virtual' && bv.a.outbox.some((m) => m.trig === vk && m.channel === 'email' && /preliminary virtual interview/.test(m.body) && /ZOOM LINK NEEDED/.test(m.body) && /^held/.test(m.status)) && !bv.a.outbox.some((m) => m.trig === 'booked:' + r0), 'booked with Virtual: the virtual confirmation is written (held), not the in-person one; the format is on the interview', JSON.stringify(bv.a.outbox.map((m) => m.trig)));
  ok(bv.a.outbox.filter((m) => m.trig === 'reminder:' + r0).length >= 1 && bv.a.history.some((h) => h.kind === 'booked' && h.data.format === 'Virtual'), 'its reminders fall back to the round\'s reminder (no virtual one); history says Virtual');
  { const ics = bv.a.outbox.find((m) => m.trig === vk && m.channel === 'email'); const raw = sql('SELECT attach FROM outbox WHERE app_id = ? AND trig = ? AND channel = ?', fA, vk, 'email')[0].attach; ok(/LOCATION:Virtual interview/.test(raw), 'the invite says Virtual interview, not the office', ics?.attach_name); }
  { const cal = await own.get('calendar', { loc: L1, from: fs[0].start - 60, to: fs[0].start + 60 }); ok(cal.interviews.some((i) => i.app_id === fA && i.format === 'virtual'), 'the calendar carries the format'); }
  const bk2 = await own.post('book', { id: fB, round: r0, start: fs[0].start }); ok(bk2.a.interviews.find((i) => i.status === 'booked').format === '' && bk2.a.outbox.some((m) => m.trig === 'booked:' + r0), 'no format given: in person, as before');
  /* a move keeps the format and sends the virtual confirmation again (it carries the new time) */
  const mv = await own.post('book', { id: fA, round: r0, start: fs[1].start }); ok(mv.a.interviews.find((i) => i.status === 'booked').format === 'virtual' && mv.a.outbox.filter((m) => m.trig === vk && m.channel === 'email').length === 2 && !mv.a.outbox.some((m) => m.trig === 'rescheduled'), 'a move keeps Virtual and writes the virtual confirmation with the new time');
  const sw = await own.post('book', { id: fA, round: r0, start: fs[1].start, format: '' }); ok(sw.ok && sw.a.interviews.find((i) => i.status === 'booked').format === '', 'the same time, switched to in person (rebooked)');
  /* the location's "virtual until" default */
  const til = new Date(Date.now() + 5 * 86400e3).toLocaleDateString('en-CA', { timeZone: 'America/Denver' }), past = new Date(Date.now() - 2 * 86400e3).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
  ok((await own.post('locsave', { loc: L1, settings: { formatFor: { format: 'virtual', until: til } } })).ok && (await own.get('slots', { round: r0 })).fmtDefault === 'virtual' && (await own.get('slots', { round: R[1].id })).fmtDefault === '', 'Virtual until a date: the panel starts on Virtual (only where the round has one)');
  ok((await own.post('locsave', { loc: L1, settings: { formatFor: { format: 'virtual', until: past } } })).ok && (await own.get('slots', { round: r0 })).fmtDefault === '', 'after that date: in person again');
  ok((await own.post('locsave', { loc: L1, settings: { formatFor: { format: 'zoom', until: til } } })).status === 400, 'only in person, virtual or phone');
  await own.post('locsave', { loc: L1, settings: { formatFor: { format: '', until: '' } } });
  { const day = new Date(fs[0].start * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' }); await own.post('book', { id: fB, round: r0, start: fs[0].start, format: 'virtual' });
    const rs = await own.post('resend', { round: r0, day }); const ob = (await own.get('applicant', { id: fB })).a.outbox; ok(rs.queued >= 1 && ob.some((m) => /^resend/.test(m.trig) && /preliminary virtual interview/.test(m.body)), 'one-tap resend sends each one\'s own format', JSON.stringify(rs)); }
  /* Admin: a phone version made, refused for a round that is not this location's, taken out */
  ok((await own.post('tplsave', { loc: L1, tkey: 'booked:' + r0 + ':phone', name: 'Booked: 1st interview (phone)', subject: 'Your phone interview', body: 'Hi {first_name}, we will call you {when}.', text: '' })).ok && (await own.get('slots', { round: r0 })).formats.length === 3, 'Admin: + Phone version shows in the panel');
  ok((await own.post('tplsave', { loc: L1, tkey: 'booked:99999:phone', name: 'x', subject: 'x', body: 'x', text: '' })).status === 400, 'a version for a round that is not here is refused');
  ok((await own.post('tpldel', { loc: L1, tkey: vk })).status === 400, 'a version someone is booked with cannot be taken out'); 
  ok((await own.post('tpldel', { loc: L1, tkey: 'booked:' + r0 })).status === 400 && (await own.post('tpldel', { loc: L1, tkey: 'booked:' + r0 + ':phone' })).ok && (await own.get('slots', { round: r0 })).formats.length === 2, 'the in-person one stays; the phone version is taken out');
  ok((await cl.post('tplsave', { loc: L1, tkey: 'booked:' + r0 + ':phone', name: 'x', subject: 'x', body: 'x', text: '' })).status === 403 && (await cl.post('tpldel', { loc: L1, tkey: vk })).status === 403, 'templates are for admins');

  /* 1 and 2: the versions. Cai (careers@surgeftw.com) and the owner may pick Blank and ADA export; nobody else */
  const cai = await own.post('personsave', { loc: L1, name: 'Test Cai', email: 'careers@surgeftw.com', roles: ['admin', 'caller', 'interviewer'] });
  const cc = client(); ok((await cc.post('signin', { email: 'careers@surgeftw.com', code: cai.code })).ok, 'Cai signs in');
  ok((await own.get('me')).stores.map((x) => x.k).join() === 'real,demo,blank,ada' && (await cc.get('me')).stores.map((x) => x.k).join() === 'real,demo,blank,ada', 'the owner and Cai see all four versions');
  ok((await cl.get('me')).stores.map((x) => x.k).join() === 'real,demo' && (await cl.post('store', { store: 'blank' })).status === 403 && (await cl.post('store', { store: 'ada' })).status === 403 && (await a2.post('store', { store: 'ada' })).status === 403, 'anyone else: real and Demo only; Blank and ADA export refused on the server');
  ok((await client().post('store', { store: 'ada' })).status === 401 && (await own.post('store', { store: 'nope' })).status === 400, 'signed out: no; an unknown version: no');
  /* a forged marker for a caller is dropped (checked again on every request) */
  { const tok = cl.cookie.replace('hiredesk=', ''); const f = join(DATA, 'demo', 'sessions', createHash('sha256').update(tok).digest('hex') + '.json'); mkdirSync(join(DATA, 'demo', 'sessions'), { recursive: true });
    writeFileSync(f, JSON.stringify({ email: 'caller@example.com', name: 'Test Caller', owner: false, roles: ['caller'], at: NOW(), seen: NOW(), store: 'ada' }), { mode: 0o600 });
    const m = await cl.get('me'); ok(m.store === 'real' && !existsSync(f), 'a hand-made ADA marker for someone else is ignored and removed', m.store); }
  /* the ADA export: invented rows (never the real file), covering the tag order and duplicates */
  mkdirSync(join(DATA, 'imports'), { recursive: true, mode: 0o700 });
  const rows = [['c1', 'Test', 'Ada One', '+13035550301', 'ada1@example.com', '2026-10-01T10:00:00-06:00', 'Nov 02 2026 10:15 AM', 'day 1, responded, estream'],
    ['c2', 'Test', 'Ada Two', '+13035550302', 'ada2@example.com', '2026-10-02T10:00:00-06:00', '', 'ada reactivation, charity- no response'],
    ['c3', 'Test', 'Ada Three', '+13035550303', '', '2026-10-03T10:00:00-06:00', 'Oct 05 2026 01:00 PM', 'confirmed, day 1, no show, responded, unconfirmed'],
    ['c4', 'Test', 'Ada Four', '', 'ada4@example.com', '2026-10-04T10:00:00-06:00', '', 'rejected, day 2'],
    ['c5', 'Test', 'Ada Five', '+13035550305', 'ada5@example.com', '2026-10-05T10:00:00-06:00', '', 'day 2, day 4'],
    ['c6', 'Test', 'Ada One Again', '+13035550301', '', '2026-09-01T10:00:00-06:00', '', 'meta, day 2'],
    ['c7', 'Test', 'Ada Seven', '+13035550307', 'ada7@example.com', '2026-10-07T10:00:00-06:00', '', 'confirmed, todays appointments'],
    ['c8', 'Test', 'Ada Eight', '+13035550308', '', '2026-10-08T10:00:00-06:00', '', 'upload'],
    ['c9', 'Test', 'Ada Nine', '+13035550309', '', '2026-10-09T10:00:00-06:00', '', 'on hold, confirmed'],
    ['c10', 'Test', 'Ada Ten', '123', 'ADA10@Example.com', '2026-10-10T10:00:00-06:00', '', 'open reactivations'],
    ['c11', 'Test', 'Ada Eleven', '+13035550311', 'ada11@example.com', '2026-10-11T10:00:00-06:00', '', 'no show x 2, no show, confirmed'],
    ['c12', 'Test', 'Ada Twelve', '+13035550312', 'ada12@example.com', '2026-10-12T10:00:00-06:00', '', 'reschedule requested, no show'],
    ['c13', 'Test', 'Ada Thirteen', '+13035550313', 'ada13@example.com', '2026-10-13T10:00:00-06:00', '', 'charity- no response, day 1'],
    ['c14', 'Test', 'Ada Fourteen', '+13035550314', 'ADA4@EXAMPLE.COM', '2026-10-14T10:00:00-06:00', '', 'declined, fb-eventstaff'],
    ['c15', 'Test', 'Ada Fifteen', '+13035550315', 'ada15@example.com', '2026-10-15T10:00:00-06:00', '', 'day 1, cai, 110']];
  const csvq = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  writeFileSync(join(DATA, 'imports', 'ada-export-2026-12-14.csv'), '"Contact Id","First Name","Last Name","Phone","Email","Business Name","Created","Last Activity","Tags"\n' + rows.map((r) => [r[0], r[1], r[2], r[3], r[4], '', r[5], r[6], r[7]].map(csvq).join(',')).join('\n') + '\n', { mode: 0o600 });
  const realFile = () => { const f = join(DATA, 'hire.sqlite'); return createHash('sha256').update(readFileSync(f)).digest('hex') + ':' + (existsSync(f + '-wal') ? statSync(f + '-wal').size : 0); };
  const vA = client(), vC = client(); await vA.post('signin', { email: OWNER.email, code: OWNER.code }); await vC.post('signin', { email: 'careers@surgeftw.com', code: cai.code });
  const realTpl = (await own.get('templates', { loc: L1 })).templates.length, realLocs = (await own.get('me')).locations.map((l) => l.name).join('|'), realApps = sql('SELECT COUNT(*) n FROM applicants')[0].n;
  const toBlank = await vA.post('store', { store: 'blank' });
  ok(toBlank.ok && toBlank.store === 'blank' && existsSync(join(DATA, 'store-setup.json')) && (statSync(join(DATA, 'store-setup.json')).mode & 0o777) === 0o600 && existsSync(join(DATA, 'blank', 'hire.sqlite')), 'picking Blank from the real desk saves the real setup (0600) and makes hiring-data/blank/');
  const toAda = await vC.post('store', { store: 'ada' }); ok(toAda.ok && existsSync(join(DATA, 'ada', 'hire.sqlite')), 'Cai picks ADA export: hiring-data/ada/');
  const h0 = realFile(), c0 = JSON.stringify(sql('SELECT (SELECT COUNT(*) FROM applicants) a, (SELECT COUNT(*) FROM outbox) o, (SELECT COUNT(*) FROM calls) c, (SELECT COUNT(*) FROM interviews) i, (SELECT COUNT(*) FROM templates) t, (SELECT COUNT(*) FROM history) h'));
  /* Blank */
  const bm = await vA.get('me'); ok(bm.store === 'blank' && bm.demo === true && /^Blank version/.test(bm.band) && bm.canReset && bm.locations.map((l) => l.name).join('|') === realLocs, 'Blank: the band, the same locations as the real desk', bm.locations.map((l) => l.name).join('|'));
  const BL = bm.locations.find((l) => l.name === 'Surge – Englewood').id;
  ok((await vA.get('list', { loc: 'all', status: 'open' })).rows.length === 0 && (await vA.get('templates', { loc: BL })).templates.length === realTpl && (await vA.get('loc', { loc: BL })).loc.rounds.map((r) => r.name).join() === R.map((r) => r.name).join(), 'Blank: no applicants; the real rounds and templates (Cai\'s two new ones too)');
  /* switch every send setting on in Blank: still nothing can send */
  await vA.post('locsave', { loc: BL, settings: { email: { send: true }, missedCall: { on: true }, reactivate: { on: true, days: 1 }, cadence: { on: true } } }); await vA.post('schedemail', { loc: BL, on: true }); await vA.post('aiset', { on: true }); writeFileSync(AIKEY, 'test-key-not-real');
  const bs = await vA.get('schedules', { loc: BL }); ok(bs.emailOn === false && (await vA.get('loc', { loc: BL })).loc.settings.email.send === false, 'Blank: email.send stays false; the scheduler email switch stays off');
  const ba = await vA.post('add', { loc: BL, name: 'Test Blank Person', phone: '303-555-0401', email: 'blank.person@example.com', source: 'Walk-in', job: 'Sales representative' }); ok(ba.saved, 'Blank: add by hand');
  await vA.post('process', { id: ba.id, fields: {} }); await vA.post('call', { id: ba.id, outcome: 'lm1' }); await vA.post('booklink', { id: ba.id });
  const bsl = (await vA.get('slots', { round: r0, days: 21 })); const bbk = await vA.post('book', { id: ba.id, round: r0, start: bsl.slots.find((s) => s.left > 0).start, format: 'virtual' });
  ok(bbk.ok && bbk.a.interviews[0].format === 'virtual', 'Blank: booking with the virtual confirmation works');
  await vA.post('missedcall', { loc: BL, number: '303-555-0401' });
  const bsid = (await vA.post('schedsave', { loc: BL, name: 'Blank test', cfg: { tkey: 'lm1', time: '23:59', days: [1, 2, 3, 4, 5, 6, 7], email: true, sms: true, who: { kind: 'tile', tile: 'open' } } })).id; const brun = await vA.post('schedrun', { loc: BL, id: bsid });
  ok(brun.run && /dry run/.test(brun.run.mode) && brun.run.written === 0, 'Blank: a scheduler run is a dry run even with its switch on', JSON.stringify(brun.run));
  { const fd = new FormData(); fd.append('loc', BL); fd.append('files[]', new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')]), 'resume.pdf'); const before = aiCalls; await vA.call('resumes', {}, fd); ok(aiCalls === before, 'Blank: no AI read, even with its setting on and a key'); }
  const bob = JSON.parse(php(['-r', `require 'lib.php'; setMode('blank'); echo json_encode(all('SELECT channel, status FROM outbox'));`]));
  ok(bob.length >= 4 && bob.every((m) => /^held: Blank version, never sends$|^cancelled/.test(m.status)), 'Blank: every outbox row says "never sends"', JSON.stringify([...new Set(bob.map((m) => m.status))]));
  /* ADA export */
  const am = await vC.get('me'); ok(am.store === 'ada' && /^ADA export/.test(am.band) && am.canReset && am.adaImport && am.adaImport.rows === 15, 'ADA export: the band; Cai is admin there', JSON.stringify(am.adaImport));
  const imp = am.adaImport, AL = am.locations[0].id;
  ok(imp.people === 13 && imp.mergedDuplicates === 2 && imp.phoneNotUsable === 1 && imp.noTags === 0, 'duplicates by phone (One Again) and by email in another case (Fourteen into Four) merged; a bad phone counted', JSON.stringify(imp));
  ok(JSON.stringify(Object.fromEntries(Object.entries(imp.placed).filter(([, n]) => n))) === JSON.stringify({ rejected: 1, hold: 1, resched: 1, noshow2: 1, noshow: 1, confirmed: 1, responded: 1, react: 2, noresponse: 1, day4: 1, day1: 1, new: 1 }), 'each placed by its most advanced tag', JSON.stringify(imp.placed));
  const ad = async (q) => { const r = [...(await vC.get('list', { loc: AL, q })).rows, ...(await vC.get('list', { loc: AL, q, status: 'removed' })).rows].filter((x) => x.name === 'Test ' + q); return r.length ? (await vC.get('applicant', { id: r[0].id })).a : null; };
  const one1 = await ad('Ada One'), two = await ad('Ada Two'), three = await ad('Ada Three'), four = await ad('Ada Four'), five = await ad('Ada Five'), seven = await ad('Ada Seven'), eight = await ad('Ada Eight'), nine = await ad('Ada Nine'), ten = await ad('Ada Ten'), thirteen = await ad('Ada Thirteen'), fifteen = await ad('Ada Fifteen');
  ok(one1.status === 'contacting' && one1.tags.join('|') === 'day 1|responded|estream|meta|day 2' && one1.source === 'eStream' && one1.calls[0].outcome === 'callback' && /responded/.test(one1.calls[0].note) && one1.applied_at === Math.floor(Date.parse('2026-09-01T16:00:00Z') / 1000), 'responded: on the call list (New / Open); both rows\' tags kept; the earliest Created; eStream is the source');
  ok(two.status === 'react' && two.tags.includes('charity- no response') && two.email === 'ada2@example.com', 'ADA reactivation outranks no response: Reactivation');
  ok(three.status === 'noshow' && four.status === 'removed' && four.removed_reason === 'Not a fit' && four.source === 'Facebook ads' && four.tags.includes('declined') && four.phone === '+13035550314' && five.status === 'contacting' && five.calls[0].outcome === 'lm3' && five.tries === 3, 'no show beats confirmed; rejected = Removed: Not a fit; Day 4 = LM3');
  ok(seven.status === 'booked' && seven.interviews.length === 0 && seven.ada.booked === 'confirmed' && /date unknown/.test(seven.ada.placed), 'confirmed: Booked, date unknown (no date made up)');
  ok(eight.status === 'new' && eight.source === 'Import' && nine.status === 'hold' && nine.hold_until === null && /On hold in ADA/.test(nine.hold_note), 'no state tag: New to process; on hold: On hold with no date');
  ok(ten.phone === '' && ten.email === 'ada10@example.com' && ten.status === 'react' && thirteen.status === 'removed' && thirteen.removed_reason === 'No response' && fifteen.calls[0].outcome === 'lm1' && fifteen.tags.includes('110') && fifteen.tags.includes('cai'), 'bad phone left empty, email lowercased; no response over Day 1; Day 1 = LM1; every tag kept (cai, 110)');
  ok((await vC.get('list', { loc: AL, q: 'todays appointments' })).rows.some((r) => r.id === seven.id) && (await vC.get('list', { loc: AL, q: 'estream' })).rows.length === 1, 'the search finds people by their tags');
  const at = (await vC.get('calltiles', { loc: AL })).tiles; ok(at.react === 2 && at.lm3 === 1 && at.lm1 === 1 && at.hold === 1 && at.open === 4, 'the Call Hub tiles: they are not all under New / Open', JSON.stringify(at));
  ok(JSON.parse(php(['-r', `require 'lib.php'; setMode('ada'); echo json_encode(['o' => (int) val('SELECT COUNT(*) FROM outbox'), 'l' => (int) val('SELECT COUNT(*) FROM booklinks')]);`])).o === 0, 'the import itself writes no message at all');
  /* in ADA export, every send setting on, every kind of action: nothing can send */
  await vC.post('locsave', { loc: AL, settings: { email: { send: true }, missedCall: { on: true }, reactivate: { on: true, days: 1 }, cadence: { on: true } } }); await vA.post('store', { store: 'ada' }); await vA.post('schedemail', { loc: AL, on: true }); await vA.post('aiset', { on: true });
  ok((await vA.get('schedules', { loc: AL })).emailOn === false, 'ADA export: the scheduler email switch cannot turn on');
  await vC.post('call', { id: one1.id, outcome: 'lm2' }); await vC.post('booklink', { id: five.id }); await vC.post('reactivate', { id: thirteen.id }); await vC.post('send', { id: one1.id, tkey: 'free:referral-outreach' });
  const asl = (await vC.get('slots', { round: r0, days: 21 })); const abk = await vC.post('book', { id: seven.id, round: r0, start: asl.slots.find((s) => s.left > 0).start, format: 'virtual' }); ok(abk.ok && abk.a.interviews[0].format === 'virtual' && abk.a.status === 'booked', 'ADA export: a "date unknown" booking gets a real time from the panel');
  await vC.post('missedcall', { loc: AL, number: '303-555-0305' }); await vC.post('resend', { round: r0, day: new Date(asl.slots.find((s) => s.left > 0).start * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' }) });
  const asid = (await vC.post('schedsave', { loc: AL, name: 'ADA test', cfg: { tkey: 'reactivation', time: '23:59', days: [1, 2, 3, 4, 5, 6, 7], email: true, sms: true, who: { kind: 'tile', tile: 'react' } } })).id; const arun = await vC.post('schedrun', { loc: AL, id: asid });
  ok(/dry run/.test(arun.run.mode) && arun.run.written === 0 && arun.run.n >= 1, 'ADA export: the scheduler finds people but only lists them (dry run)', JSON.stringify(arun.run));
  JSON.parse(php(['hire.php', 'tick', '--store', 'ada'])); JSON.parse(php(['hire.php', 'sweep', '--store', 'ada']));
  { const fd = new FormData(); fd.append('loc', AL); fd.append('files[]', new Blob([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')]), 'resume.pdf'); const before = aiCalls; await vC.call('resumes', {}, fd); ok(aiCalls === before, 'ADA export: no AI read either'); }
  const aob = JSON.parse(php(['-r', `require 'lib.php'; setMode('ada'); echo json_encode(all('SELECT channel, status, trig FROM outbox'));`]));
  ok(aob.length >= 5 && aob.every((m) => /^held: ADA export version, never sends$|^cancelled/.test(m.status)), 'ADA export: every outbox row says "never sends"', JSON.stringify([...new Set(aob.map((m) => m.status))]) + ' ' + aob.length);
  { const r = await vC.raw('export', { loc: AL }); ok(/ADA-EXPORT-hiring-export/.test(r.headers.get('content-disposition')), 'its export file is named ADA-EXPORT-'); await r.arrayBuffer(); }
  /* the stores stay apart; the real store was never opened */
  ok(realFile() === h0, 'after busy Blank and ADA export sessions the real hire.sqlite is byte for byte the same');
  ok(JSON.stringify(sql('SELECT (SELECT COUNT(*) FROM applicants) a, (SELECT COUNT(*) FROM outbox) o, (SELECT COUNT(*) FROM calls) c, (SELECT COUNT(*) FROM interviews) i, (SELECT COUNT(*) FROM templates) t, (SELECT COUNT(*) FROM history) h')) === c0 && sql('SELECT COUNT(*) n FROM applicants')[0].n === realApps, 'and its rows are unchanged');
  { const lk = JSON.parse(php(['-r', `require 'lib.php'; setMode('ada'); echo json_encode(all("SELECT body FROM outbox WHERE trig = 'bookinglink' AND channel = 'text'"));`]))[0]?.body.match(/book\/\?t=(ada-[a-f0-9]{32})/)?.[1];
    ok(lk && /ADA export/.test(await (await fetch(new URL('book/?t=' + lk, BASE))).text()) && (await fetch(new URL('book/?t=' + lk.replace('ada-', ''), BASE))).status === 404 && (await fetch(new URL('book/?t=' + lk.replace('ada-', 'blank-'), BASE))).status === 404, 'an ADA export booking link carries ada- and opens only there, with its band'); }
  ok((await vA.get('list', { loc: 'all', q: 'Test Blank Person' })).rows.length === 0 && (await vC.get('list', { loc: 'all', q: 'Ada' })).rows.length > 0 && (await own.get('list', { loc: 'all', q: 'Ada One' })).rows.length === 0 && (await own.get('list', { loc: 'all', q: 'Test Blank Person' })).rows.length === 0, 'Blank, ADA export and the real desk never see each other\'s people');
  const h1 = realFile();   /* the checks just above opened the real store on purpose (a real session, a stripped token) */
  /* reset: ADA export imports again; Blank starts again from the setup */
  const ar = await vC.post('demoreset', {}); ok(ar.ok && ar.store === 'ada' && ar.import.people === 13 && ar.totals.outbox === 0 && (await vC.get('list', { loc: AL, q: 'Ada Seven' })).rows[0].status === 'booked', 'Reset ADA export: emptied and imported again', JSON.stringify(ar.totals));
  await vA.post('store', { store: 'blank' }); const br = await vA.post('demoreset', {}); ok(br.ok && br.totals.applicants === 0 && (await vA.get('me')).store === 'blank', 'Reset Blank: no applicants again; still in Blank');
  ok(JSON.parse(php(['hire.php', 'check', '--store', 'ada'])).applicants === 13 && JSON.parse(php(['hire.php', 'check', '--store', 'blank'])).store === 'blank' && JSON.parse(php(['hire.php', 'storereset', '--store', 'ada'])).import.people === 13, 'the command line: check and storereset per version (counts only)');
  { const out = php(['hire.php', 'storereset', '--store', 'ada']); ok(!/Ada|example\.com|303555/.test(out), 'the command line prints counts, never a name, phone or email'); }
  ok(realFile() === h1, 'the resets did not touch the real store');
  ok((await cl.post('demoreset', {})).status === 403, 'reset is refused on the real desk');
  ok((await vA.post('store', { store: 'real' })).ok && (await vA.get('me')).store === 'real' && (await vC.post('store', { store: 'demo' })).ok && (await vC.get('me')).store === 'demo' && (await vC.post('store', { store: 'real' })).ok, 'back to the real desk; Demo still works for Cai');
  rmSync(AIKEY, { force: true }); await own.post('aiset', { on: false });
}

section('Cai, 28 Dec (round 10): the Preliminary self-booking window, one-off hours, the Conversation thread');
{
  const ow = client(); await ow.post('signin', { email: OWNER.email, code: OWNER.code });
  const r0 = R[0].id, r1 = R[1].id, tzD = (t) => new Date(t * 1000).toLocaleString('sv-SE', { timeZone: 'America/Denver' }).slice(0, 10);
  const pageStarts = (t) => [...t.matchAll(/name="start" value="(\d+)"/g)].map((m) => +m[1]);
  const pageOf = async (tok) => (await fetch(bk('?t=' + tok))).text();
  /* 1: the booking window, per location, default 3 hours and 3 open days */
  const d2 = (await ow.get('loc', { loc: L2 })).loc.settings.selfBook;
  ok(d2 && d2.noticeHours === 3 && d2.openDays === 3, 'the booking window defaults to 3 hours\' notice and 3 open days (Cai: ADA\'s numbers)', JSON.stringify(d2));
  ok((await cl.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 1 } } })).status === 403, 'a caller cannot change the window (Admin)');
  await ow.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 999, openDays: -4 } } });
  { const w = (await ow.get('loc', { loc: L1 })).loc.settings.selfBook; ok(w.noticeHours === 168 && w.openDays === 0, 'the window is kept within 0-168 hours and 0-30 days', JSON.stringify(w)); }
  ok((await ow.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 3, openDays: 3 } } })).ok, 'the window is saved from Admin (locsave selfBook)');
  const W1 = await newApp('Test Applicant Window', '970-555-0151', 'test.window@example.com');
  const tW = tokOf((await cl.post('booklink', { id: W1, round: r0 })).a.outbox.find((m) => m.trig === 'bookinglink').body);
  const staffAll = (await ow.get('slots', { round: r0, days: 30 })).slots;
  const after = staffAll.filter((s) => s.start >= NOW() + 3 * 3600 && s.left > 0), first3 = [...new Set(after.map((s) => s.date))].slice(0, 3);
  let pg = await pageOf(tW), ps = pageStarts(pg);
  const expect3 = after.filter((s) => first3.includes(s.date) && s.left > 0).map((s) => s.start);
  ok(ps.length > 0 && ps.every((t) => t >= NOW() + 3 * 3600 - 5) && [...new Set(ps.map(tzD))].length <= 3 && JSON.stringify(ps) === JSON.stringify(expect3), 'the Preliminary link shows only times at least 3 hours ahead, on the next 3 open days (days with a free time)', JSON.stringify([ps.length, expect3.length, first3]));
  ok(staffAll.some((s) => !first3.includes(s.date) && s.start > NOW()), 'the staff booking panel still lists times past the window (not limited)');
  { const far = after.find((s) => !first3.includes(s.date) && s.left > 0); const rf = await bookPost(tW, far.start);
    ok(/can no longer be booked from this link/.test(rf.text) && !(await cl.get('applicant', { id: W1 })).a.interviews.some((i) => i.status === 'booked'), 'a time past the window is refused on the page, also when posted by hand');
    const W2 = await newApp('Test Applicant Window Two', '970-555-0152', 'test.window2@example.com');
    ok((await ow.post('book', { id: W2, round: r0, start: far.start })).ok, 'staff can book that same time from the desk'); }
  await ow.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 30, openDays: 3 } } });
  ps = pageStarts(await pageOf(tW)); ok(ps.length > 0 && ps.every((t) => t >= NOW() + 30 * 3600 - 5) && staffAll.some((s) => s.start < NOW() + 30 * 3600 && s.left > 0), 'the notice is the setting (30 hours: nothing sooner)');
  await ow.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 0, openDays: 0 } } });
  ps = pageStarts(await pageOf(tW)); ok([...new Set(ps.map(tzD))].length > 3 && Math.max(...ps) > NOW() + 14 * 86400, 'open days 0: no day limit (the next three weeks, as before)');
  await ow.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 3, openDays: 1 } } });
  { const tR1 = tokOf((await cl.post('booklink', { id: W1, round: r1 })).a.outbox.find((m) => m.trig === 'bookinglink').body); const p1 = pageStarts(await pageOf(tR1));
    ok([...new Set(p1.map(tzD))].length > 1, 'only the Preliminary (first) round\'s link has the window: another round\'s link shows the next three weeks', String([...new Set(p1.map(tzD))].length)); }
  await ow.post('locsave', { loc: L1, settings: { selfBook: { noticeHours: 3, openDays: 3 } } });
  const tW3 = tokOf((await cl.post('booklink', { id: W1, round: r0 })).a.outbox.find((m) => m.trig === 'bookinglink').body);

  /* 4: one-off hours on a single date */
  const D = first3[1], today = tzD(NOW());
  const bookedOn = staffAll.find((s) => s.date === D && s.left > 0 && /10:00/.test(s.time));
  const W4 = await newApp('Test Applicant Oneoff', '970-555-0154', 'test.oneoff@example.com'); if (bookedOn) await ow.post('book', { id: W4, round: r0, start: bookedOn.start });
  ok((await cl.post('oneoffsave', { round: r0, date: D, slots: [{ start: '13:00' }] })).status === 403, 'a caller cannot set one-off hours (Admin)');
  ok((await ow.post('oneoffsave', { round: r0, date: '2026-02-30', slots: [{ start: '13:00' }] })).status === 400 && (await ow.post('oneoffsave', { round: r0, date: '2020-01-02', slots: [{ start: '13:00' }] })).status === 400
    && (await ow.post('oneoffsave', { round: r0, date: D, slots: [] })).status === 400 && (await ow.post('oneoffsave', { round: r0, date: D, slots: [{ start: 'noon' }] })).status === 400, 'a bad date, a past date, no times or a bad time is refused');
  const oo = await ow.post('oneoffsave', { round: r0, date: D, slots: [{ start: '13:30', len: 30, cap: 3 }, { start: '13:00', len: 30, cap: 3 }] });
  ok(oo.ok && oo.oneoff[D].map((x) => x.start).join() === '13:00,13:30' && (!bookedOn || oo.bookedOff >= 1), 'one-off hours saved for one date (sorted); it counts who is already booked that day at another time', JSON.stringify(oo));
  { const st = (await ow.get('slots', { round: r0, days: 30 })).slots; const onD = st.filter((s) => s.date === D);
    ok(onD.map((s) => s.time).join() === '1:00 pm,1:30 pm' && onD.every((s) => s.len === 30 && s.cap === 3) && st.some((s) => s.date !== D && s.time === '10:00 am'), 'the staff booking panel: that date has only the one-off times; other dates keep the weekly times', JSON.stringify(onD.map((s) => s.time)));
    const pD = pageStarts(await pageOf(tW3)).filter((t) => tzD(t) === D); ok(pD.length === 2, 'the self-booking page uses them too');
    if (bookedOn) ok((await ow.get('applicant', { id: W4 })).a.interviews.some((i) => i.status === 'booked' && i.start === bookedOn.start), 'someone booked that day before keeps their interview');
    const cal = await ow.get('calendar', { loc: L1, from: NOW(), to: NOW() + 30 * 86400 }); ok((cal.slots || []).filter((s) => s.round_id === r0 && tzD(s.start) === D).length === 2 , 'the calendar shows the one-off times');
    const oneD = onD.find((s) => s.time === '1:00 pm'); ok(/You&#039;re booked|You're booked/.test((await bookPost(tW3, oneD.start)).text), 'an applicant can book a one-off time from their link'); }
  { const lr = (await ow.get('loc', { loc: L1 })).loc.rounds; ok(lr.find((r) => r.id === r0).cfg.oneoff[D] && !Array.isArray(lr.find((r) => r.id === r1).cfg.oneoff), 'the rounds carry their one-off hours (an object, empty when none)');
    /* closing the same day: closed wins; a Save rounds keeps the one-off hours; the window skips the closed day */
    const rsv = lr.map((r) => ({ id: r.id, name: r.name, off: !r.active, cfg: { ...r.cfg, closed: r.id === r0 ? [...r.cfg.closed, D] : r.cfg.closed } }));
    ok((await ow.post('roundsave', { loc: L1, rounds: rsv })).ok, 'Save rounds with that date closed');
    const st2 = (await ow.get('slots', { round: r0, days: 30 })).slots; const lr2 = (await ow.get('loc', { loc: L1 })).loc.rounds.find((r) => r.id === r0);
    ok(!st2.some((s) => s.date === D) && lr2.cfg.oneoff[D], 'a closed day stays closed (closed wins); Save rounds keeps the one-off hours');
    const pc = pageStarts(await pageOf(tW3)), pcd = [...new Set(pc.map(tzD))];
    ok(!pcd.includes(D) && pcd.length === 3 && pcd.includes(first3[2]), 'closed days don\'t count as open days: the window reaches one day further', JSON.stringify([pcd, first3]));
    await ow.post('roundsave', { loc: L1, rounds: lr.map((r) => ({ id: r.id, name: r.name, off: !r.active, cfg: r.cfg })) }); }
  { const rw = sql('SELECT cfg FROM rounds WHERE id = ?', r0)[0]; const c = JSON.parse(rw.cfg); c.oneoff['2020-01-01'] = [{ start: '09:00', len: 60, cap: 1 }]; sql('UPDATE rounds SET cfg = ? WHERE id = ?', JSON.stringify(c), r0);
    const D2 = first3[2]; const o2 = await ow.post('oneoffsave', { round: r0, date: D2, slots: [{ start: '16:00', len: 45, cap: 2 }] });
    ok(!('2020-01-01' in o2.oneoff) && o2.oneoff[D2] && o2.oneoff[D], 'past dates drop off the list');
    ok((await ow.post('oneoffdel', { round: r0, date: D2 })).ok && (await ow.post('oneoffdel', { round: r0, date: D2 })).status === 404, 'Remove takes a date\'s one-off hours out (a second time: not there)');
    const d3 = await ow.post('oneoffdel', { round: r0, date: D }); const st3 = (await ow.get('slots', { round: r0, days: 30 })).slots.filter((s) => s.date === D);
    ok(d3.ok && !Array.isArray(d3.oneoff) && Object.keys(d3.oneoff).length === 0 && st3.some((s) => s.time === '10:00 am'), 'removed: the date has its weekly times again'); }
  ok(today <= D, 'one-off dates are today or later');

  /* 6: the Conversation thread */
  const Wa = (await cl.get('applicant', { id: W1 })).a, cv = Wa.conversation;
  ok(Array.isArray(cv) && cv.length >= 4 && cv.every((m, i) => i === 0 || m.at >= cv[i - 1].at), 'their page has the Conversation: every email and text, oldest first', String(cv?.length));
  ok(cv.some((m) => m.dir === 'out' && m.channel === 'email' && m.subject && m.body && m.state === 'held' && /^held/.test(m.status) && m.via && m.by) && cv.some((m) => m.channel === 'text' && m.dir === 'out'), 'each out message: email or text, subject, words, who or which template, state "held" (would send: sending is off)');
  ok(cv.some((m) => m.state === 'scheduled' && m.at > NOW() && /^Reminder/.test(m.via)), 'reminders still to come show as scheduled (held), at their time', JSON.stringify(cv.map((m) => m.state + ':' + m.via)));
  ok(cv.some((m) => m.via === 'Booking link'), 'the template\'s name shows, not its key', JSON.stringify(cv.map((m) => m.via)));
  { const ivb = (await cl.get('applicant', { id: W1 })).a.interviews.find((i) => i.status === 'booked'); const st = (await ow.get('slots', { round: r0, days: 30 })).slots.find((s) => s.left > 0 && s.start > ivb.start + 86400);
    const mv = await ow.post('book', { id: W1, round: r0, start: st.start }); ok(mv.a.conversation.some((m) => m.state === 'cancelled'), 'a move: the old reminders show as cancelled'); }
  sql("INSERT INTO inbox (app_id, loc_id, at, channel, from_addr, subject, body, src) VALUES (?, ?, ?, 'text', '+19705550151', '', 'Test reply: see you then', 'Test')", W1, L1, NOW() + 2);
  { const c2 = (await cl.get('applicant', { id: W1 })).a.conversation; const last = c2[c2.length - 1];
    ok(c2.some((m) => m.dir === 'in' && m.channel === 'text' && m.body === 'Test reply: see you then' && m.state === 'received' && m.from === '+19705550151'), 'an incoming text (the inbox table, phase 2) shows on their side as received'); ok(last.at >= c2[0].at, 'newest at the bottom'); }
  ok(Number(sql('SELECT COUNT(*) AS n FROM inbox WHERE app_id != ?', W1)[0].n) === 0, 'nothing else writes the inbox in the real desk (no mailbox, no texting)');
  { const mi = sql('SELECT app_id FROM mailin WHERE app_id IS NOT NULL ORDER BY id LIMIT 1')[0]; const cm = (await ow.get('applicant', { id: mi.app_id })).a.conversation;
    ok(cm.some((m) => m.dir === 'in' && m.channel === 'email' && m.subject && m.body.length > 20 && /Job-board email about them/.test(m.via)), 'a job-board email taken in about them (pasted .eml / intake) shows as received', JSON.stringify(cm.map((m) => m.dir + m.via))); }
  { let sid = sql('SELECT id FROM schedules WHERE loc_id = ? LIMIT 1', L1)[0]?.id;
    if (!sid) { sql("INSERT INTO schedules (loc_id, name, active, cfg, by, at, updated) VALUES (?, 'Test schedule', 1, '{}', 'test', ?, ?)", L1, NOW(), NOW()); sid = sql('SELECT id FROM schedules WHERE loc_id = ? LIMIT 1', L1)[0].id; }
    sql("INSERT INTO schedruns (sched_id, loc_id, at, day, mode, n, items) VALUES (?, ?, ?, ?, 'dry run', 1, ?)", sid, L1, NOW() - 30, today, JSON.stringify([{ id: W1, name: 'Test Applicant Window', to: 'test.window@example.com', subject: 'Test scheduled subject' }]));
    const c3 = (await cl.get('applicant', { id: W1 })).a.conversation; ok(c3.some((m) => m.state === 'dry run' && m.subject === 'Test scheduled subject' && /^scheduler: /.test(m.via) && m.by === 'Message scheduler'), 'the message scheduler\'s dry runs that listed them show (nothing written)'); }
  { const fresh = await newApp('Test Applicant Quiet', '970-555-0159', ''); const cq = (await cl.get('applicant', { id: fresh })).a.conversation; ok(Array.isArray(cq), 'someone with nothing yet: an empty thread', JSON.stringify(cq).slice(0, 200)); }
  { const ht = readFileSync(join(APP, 'index.html'), 'utf8'); ok(/<h3>Conversation /.test(ht) && /function convoHtml/.test(ht) && /wireConvo\(d\)/.test(ht) && /Self-booking window/.test(ht) && /One-off hours/.test(ht) && /oneoffsave/.test(ht) && /<h3>History<\/h3>\$\{histHtml\(a\)\}/.test(ht), 'the page: Conversation on their page (drawer and the Call Hub middle), the History list kept; Admin, Rounds: the window and one-off hours'); }

  /* Demo, Blank: the same */
  const dD = client(); await dD.post('signin', { email: OWNER.email, code: OWNER.code }); await dD.post('demo', { on: true });
  const sqlD = (s, ...a) => JSON.parse(php(['-r', `require 'lib.php'; setMode('demo'); $r = q($argv[1], json_decode($argv[2], true)); echo json_encode($r->fetchAll());`, s, JSON.stringify(a)]));
  { const dm = await dD.get('me'), DL = dm.locations[0].id, dl = (await dD.get('loc', { loc: DL })).loc, dr0 = dl.rounds[0]; const ds = Object.keys(dr0.cfg.oneoff || {})[0];
    ok(dm.demo && ds && dl.settings.selfBook.noticeHours === 3 && dl.settings.selfBook.openDays === 3, 'demo: the window settings and a one-off date on the first round', ds);
    const dsl = (await dD.get('slots', { round: dr0.id, days: 14 })).slots.filter((s) => s.date === ds); ok(dsl.map((s) => s.time).join() === '1:00 pm,2:00 pm,3:00 pm', 'demo: that date has afternoon times only', JSON.stringify(dsl.map((s) => s.time)));
    const ib = sqlD('SELECT app_id, channel FROM inbox'); ok(ib.length >= 3 && ib.some((x) => x.channel === 'email') && ib.some((x) => x.channel === 'text'), 'demo: made-up replies (an email and texts) in the inbox', String(ib.length));
    const dc = (await dD.get('applicant', { id: ib.find((x) => x.channel === 'email').app_id })).a.conversation; const iIn = dc.findIndex((m) => m.dir === 'in');
    ok(iIn > 0 && dc.slice(0, iIn).some((m) => m.dir === 'out') && /^Re: /.test(dc[iIn].subject), 'demo: a thread with our confirmation and their reply after it', JSON.stringify(dc.map((m) => m.dir))); }
  await dD.post('demo', { on: false });
  const vB = client(); await vB.post('signin', { email: OWNER.email, code: OWNER.code });
  if ((await vB.post('store', { store: 'blank' })).ok) { const bm = await vB.get('me'), BL = bm.locations[0].id, bl = (await vB.get('loc', { loc: BL })).loc;
    ok(bm.store === 'blank' && bl.settings.selfBook && 'oneoff' in bl.rounds[0].cfg, 'Blank: the window setting and one-off hours are there too');
    const realCfg = sql('SELECT cfg FROM rounds WHERE id = ?', r0)[0].cfg; const bo = await vB.post('oneoffsave', { round: bl.rounds[0].id, date: first3[0], slots: [{ start: '12:00' }] });
    ok(bo.ok && bo.oneoff[first3[0]] && sql('SELECT cfg FROM rounds WHERE id = ?', r0)[0].cfg === realCfg, 'Blank: one-off hours save there, the real desk is untouched');
    const ba = (await vB.get('list', { loc: BL })).rows?.[0]; if (ba) ok(Array.isArray((await vB.get('applicant', { id: ba.id })).a.conversation), 'Blank: their page has the Conversation');
    await vB.post('store', { store: 'real' }); }
}

section('QR check-in (1 Jan 2027, Cai): the check-in page, its window, alerts, the poster link, isolation');
{
  const ow = client(); await ow.post('signin', { email: OWNER.email, code: OWNER.code });
  const sqlQ = (store, s, ...a) => JSON.parse(php(['-r', `require 'lib.php'; setMode($argv[3]); $r = q($argv[1], json_decode($argv[2], true)); echo json_encode(stripos(trim($argv[1]), 'select') === 0 ? $r->fetchAll() : ['n' => $r->rowCount()]);`, s, JSON.stringify(a), store]));
  const clearT = () => sql("DELETE FROM tries WHERE k LIKE 'checkin%'");
  const page = async (url, opt) => { const r = await fetch(url, opt); return { status: r.status, text: await r.text() }; };
  const ckPost = (url, who, now, hdr = {}) => page(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(now ? { 'X-Hire-Test-Now': String(now) } : {}), ...hdr }, body: new URLSearchParams({ who }) });
  const ci = (await ow.get('checkin', { loc: L1 })).checkin, KEY = /k=([a-f0-9]{24})$/.exec(ci?.url || '')?.[1] || '';
  ok(ci && /\/checkin\/\?l=surge-englewood&k=[a-f0-9]{24}$/.test(ci.url) && ci.window.before === 120 && ci.window.after === 60, 'an admin gets the location\'s check-in link (made the first time); window 2 hours before to 1 hour after', ci?.url);
  ok((await ow.get('checkin', { loc: L1 })).checkin.url === ci.url, 'the same link each time it is opened (the poster can be printed again)');
  ok((await cl.get('checkin', { loc: L1 })).status === 403 && (await iv.get('checkin', { loc: L1 })).status === 403 && (await cl.post('checkinreset', { loc: L1 })).status === 403, 'callers and interviewers cannot see or reset it (admins only)');
  { const kv = JSON.stringify(sql("SELECT v FROM kv WHERE k = ?", 'checkin.' + L1)); ok(kv.includes(createHash('sha256').update(KEY).digest('hex')) && !kv.includes(KEY), 'only the key\'s hash is in the database'); }
  const g = await page(ci.url); ok(g.status === 200 && /Here for an interview\?/.test(g.text) && /Surge – Englewood/.test(g.text) && /name="who"/.test(g.text), 'the page loads: big check-in form with the location name');
  const bad1 = await page(ci.url.replace(/k=[a-f0-9]{4}/, 'k=0000')), bad2 = await page(ci.url.replace('l=surge-englewood', 'l=test-location-two')), bad3 = await page(BASE + 'checkin/');
  ok([bad1, bad2, bad3].every((x) => x.status === 404 && /isn't working/.test(x.text) && !/name="who"/.test(x.text)), 'a wrong key, a key for another location, or none: 404 and no form');
  ok((await page(ci.url.replace('k=', 'k=demo-'))).status === 404, 'the real key with a demo- prefix opens nothing (the demo store has its own key)');
  /* a fixed clock (the test server only): today's noon at the office */
  const nd = new Date(); nd.setHours(12, 0, 0, 0); const NOON = Math.floor(nd.getTime() / 1000);
  const mkIv = (app, start, loc = L1, round = R[0].id, who = 'Test Interviewer') => { sql('INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, booked_by, booked_at, done_by) VALUES (?,?,?,?,?,?,?,?,?)', app, loc, round, start, 60, 'booked', 'Test Caller', NOON - 86400, who); return Number(sql('SELECT MAX(id) AS id FROM interviews')[0].id); };
  const ivRow = (id) => sql('SELECT arrived_at, arrived_via, status FROM interviews WHERE id = ?', id)[0];
  const C1 = await newApp('Test Applicant Checkin', '719-555-0181', 'test.checkin1@example.com'), C2 = await newApp('Test Applicant Checktwo', '719-555-0182', 'test.checkin2@example.com'), C3 = await newApp('Test Applicant Checkthree', '719-555-0183', 'test.checkin3@example.com');
  const I1 = mkIv(C1, NOON + 1800), I2 = mkIv(C2, NOON - 1800), I3 = mkIv(C3, NOON);
  clearT();
  const al0 = Number(sql("SELECT COUNT(*) AS n FROM alerts WHERE kind = 'checkin'")[0].n);
  let r = await ckPost(ci.url, '(719) 555-0181', NOON + 1800 - 7200 - 60);
  ok(/couldn't find an interview for you today/.test(r.text) && ivRow(I1).arrived_at === null, 'window edge: 2 hours and a minute before the start is too early (no match)');
  r = await ckPost(ci.url, '719-555-0182', NOON - 1800 + 3600 + 60);
  ok(/couldn't find an interview/.test(r.text) && ivRow(I2).arrived_at === null, 'window edge: a minute past 1 hour after the start is too late');
  r = await ckPost(ci.url, '719.555.0181', NOON + 1800 - 7200 + 60);
  ok(r.status === 200 && /You're checked in/.test(r.text) && /12:30 pm interview/.test(r.text) && /Have a seat, we'll be right with you/.test(r.text), 'a match 2 hours before (just inside): "You\'re checked in for your 12:30 pm interview"', r.text.slice(-400));
  ok(ivRow(I1).arrived_at === NOON + 1800 - 7200 + 60 && ivRow(I1).arrived_via === 'qr' && ivRow(I1).status === 'booked', 'arrived_at and arrived_via = qr are set; the status stays booked (staff mark showed)');
  r = await ckPost(ci.url, '7195550182', NOON - 1800 + 3600 - 60); ok(/You're checked in/.test(r.text) && /11:30 am/.test(r.text) && ivRow(I2).arrived_at !== null, 'a match 59 minutes after the start (just inside)');
  r = await ckPost(ci.url, 'TEST.Checkin3@Example.com', NOON - 300); ok(/You're checked in/.test(r.text) && /12:00 pm/.test(r.text), 'an email works too (any case)');
  for (const t of [r.text, g.text]) ok(!/Test Applicant|Checkin|Checktwo|Checkthree|example\.com|555-01/.test(t.replace(/value="[^"]*"/, '')), 'no data leak: the page never shows a name, email or number from the desk');
  const again = await ckPost(ci.url, '719-555-0181', NOON + 1800 - 3000);
  ok(/already checked in/.test(again.text) && /12:30 pm/.test(again.text) && ivRow(I1).arrived_at === NOON + 1800 - 7200 + 60, 'idempotent: a second scan says "already checked in" and keeps the first time');
  ok(Number(sql("SELECT COUNT(*) AS n FROM alerts WHERE kind = 'checkin'")[0].n) === al0 + 3, 'one alert per check-in (none for the second scan)');
  const ia = (await iv.get('alerts')).alerts.find((x) => x.kind === 'checkin' && x.iv === I1);
  ok(ia && ia.text === 'Test C. checked in for 12:30 pm 1st interview.' && ia.ivStatus === 'booked' && ia.app_id === C1, 'the interviewer (done by) gets the alert "Test C. checked in for 12:30 pm 1st interview."', JSON.stringify(ia));
  ok(!(await cl.get('alerts')).alerts.some((x) => x.kind === 'checkin'), 'nobody else gets it (the caller does not)');
  { const d = (await cl.get('applicant', { id: C1 })).a; ok(d.interviews.find((i) => i.id === I1)?.arrived_at > 0 && d.history.some((h) => h.kind === 'checked in' && h.by === 'Applicant (check-in)'), 'their page: the interview carries arrived_at, the history says "checked in"'); }
  { const cal = await ow.get('calendar', { loc: L1, from: NOON - 43200, to: NOON + 43200 }); ok(cal.interviews.some((i) => i.id === I1 && i.arrived_at > 0), 'the calendar has the arrival (for its badge)'); }
  { const ar = await cl.get('arrivals', { loc: L1 }); ok(ar.ok && [I1, I2, I3].every((x) => ar.arrivals.some((y) => y.iv === x && y.status === 'booked')), 'the Call Hub\'s "Checked in today" list', JSON.stringify(ar).slice(0, 300)); }
  { const dsh = (await ow.get('dash', { loc: L1, range: 'today' })).dash; const t = dsh.sections.find((x) => x.round === R[0].id)?.tiles.find((x) => x.k === 'arrived'); ok(t && t.n >= 3, 'the Dashboard counts check-ins per round'); }
  { const far = mkIv(C3, NOON + 3 * 86400, L1, R[1].id); ok((await iv.post('mark', { iv: far, status: 'showed' })).status === 400, 'an interview not checked in still cannot be marked before its time');
    sql('UPDATE interviews SET start = ? WHERE id = ?', Math.floor(Date.now() / 1000) + 5 * 3600, I1);
    ok((await iv.post('mark', { iv: I1, status: 'showed', done_by: 'Test Interviewer' })).ok && ivRow(I1).status === 'showed', 'Mark showed works once they have checked in, even hours early (the alert\'s one tap)');
    ok((await iv.get('alerts')).alerts.find((x) => x.iv === I1).ivStatus === 'showed', 'the alert then no longer offers Mark showed'); sql("UPDATE interviews SET status = 'cancelled' WHERE id = ?", far); }
  /* no match: a walk-in alert with what was typed */
  const w0 = Number(sql("SELECT COUNT(*) AS n FROM alerts WHERE kind = 'walkin'")[0].n);
  r = await ckPost(ci.url, '720 555 0199', NOON);
  ok(/We couldn't find an interview for you today\. *<br><br>Please let the front desk know\./.test(r.text.replace(/<\/b>/, '')), 'no match: "We couldn\'t find an interview for you today. Please let the front desk know."');
  const wa = (await iv.get('alerts')).alerts.find((x) => x.kind === 'walkin');
  ok(wa && /\(720\) 555-0199/.test(wa.text) && wa.ref === '+17205550199' && wa.app_id === 0, 'a walk-in alert to the location\'s interviewers and admins with what they typed', JSON.stringify(wa));
  await ckPost(ci.url, '(720) 555-0199', NOON + 60); ok(Number(sql("SELECT COUNT(*) AS n FROM alerts WHERE kind = 'walkin'")[0].n) === Number(sql("SELECT COUNT(*) AS n FROM alerts WHERE kind = 'walkin' AND ref = '+17205550199'")[0].n) + w0 && Number(sql("SELECT COUNT(DISTINCT at) AS n FROM alerts WHERE kind = 'walkin' AND ref = '+17205550199'")[0].n) === 1, 'the same walk-in twice in half an hour: one alert');
  r = await ckPost(ci.url, 'hello there', NOON); ok(/Please type the phone number \(or email\) you applied with/.test(r.text), 'something that is not a phone or email: asked again, no alert');
  /* another location: its own link, its own interviews */
  const ci2 = (await ow.get('checkin', { loc: L2 })).checkin; const O1 = (await add(own, { loc: L2, name: 'Test Applicant Otherloc', phone: '719-555-0184' })).id; mkIv(O1, NOON, L2, (await ow.get('loc', { loc: L2 })).loc.rounds[0].id, '');
  ok(ci2.url !== ci.url && /l=test-location-two/.test(ci2.url), 'each location has its own link');
  r = await ckPost(ci.url, '719-555-0184', NOON); ok(/couldn't find/.test(r.text), 'another location\'s candidate is not found on this location\'s link');
  r = await ckPost(ci2.url, '719-555-0183', NOON); ok(/couldn't find/.test(r.text), 'and this location\'s candidate not on the other\'s');
  r = await ckPost(ci2.url, '719-555-0184', NOON); ok(/You're checked in/.test(r.text) && /1:00 pm|12:00 pm/.test(r.text), 'the other location checks in its own');
  ok((await a2.get('alerts')).alerts.some((x) => x.kind === 'checkin' && /Test O\./.test(x.text)), 'no interviewer named there: the location\'s admin gets the alert');
  /* from another site */
  r = await ckPost(ci.url, '719-555-0183', NOON, { Origin: 'https://evil.example.com' }); ok(r.status === 403, 'a form on another site cannot check anyone in (Origin)');
  /* limits */
  clearT(); let codes = []; for (let i = 0; i < 16; i++) codes.push((await ckPost(ci.url, 'x', NOON)).status);
  ok(codes.slice(0, 15).every((c) => c === 200) && codes[15] === 429, 'rate limit: 15 check-ins per address in 10 minutes, then "please wait"', codes.join());
  clearT(); for (let i = 0; i < 60; i++) sql('INSERT INTO tries (k, at) VALUES (?, ?)', 'checkinloc:real:' + L1, Math.floor(Date.now() / 1000));
  ok((await ckPost(ci.url, 'x', NOON)).status === 429 && (await ckPost(ci2.url, 'x', NOON)).status === 200, 'rate limit per location: 60 in 10 minutes (the other location is unaffected)');
  clearT(); for (let i = 0; i < 20; i++) await page(ci.url.replace(/k=[a-f0-9]{3}/, 'k=fff'));
  ok((await page(ci.url)).status === 429, 'rate limit: after 20 bad keys in an hour even the right one waits'); clearT();
  ok((await own.post('signin', { email: 'nobody@example.com', code: '12345678' })).status === 401, 'check-in tries never count toward the sign-in pause');
  /* reset */
  const rs = (await ow.post('checkinreset', { loc: L1 })).checkin;
  ok(rs && rs.url !== ci.url && (await page(ci.url)).status === 404 && (await page(rs.url)).status === 200, 'Reset: a new link; the old poster\'s link stops working');
  ok(!(await ckPost(rs.url, '719-555-0181', NOON)).text.includes('Test'), 'the new link works');
  /* demo, blank: their own store and key */
  const dq = client(); await dq.post('signin', { email: OWNER.email, code: OWNER.code }); await dq.post('demo', { on: true });
  const dm = await dq.get('me'), DL = dm.locations[0].id, dci = (await dq.get('checkin', { loc: DL })).checkin;
  ok(dci && /k=demo-[a-f0-9]{24}$/.test(dci.url) && dci.url.replace(/k=.*/, '') === rs.url.replace(/k=.*/, ''), 'Demo: its own link (demo- key) for the same location slug');
  ok((await page(dci.url)).text.includes('Demo: made-up data'), 'Demo: the page carries the demo band');
  ok((await page(dci.url.replace('k=demo-', 'k='))).status === 404, 'the demo key without its prefix does not open the real store');
  const realArr = Number(sql('SELECT COUNT(*) AS n FROM interviews WHERE arrived_at IS NOT NULL')[0].n);
  r = await ckPost(dci.url, '719-555-0183', NOON); ok(/couldn't find/.test(r.text) && Number(sql('SELECT COUNT(*) AS n FROM interviews WHERE arrived_at IS NOT NULL')[0].n) === realArr, 'Demo: a real candidate\'s number is not found there, and the real desk is untouched');
  ok(Number(sqlQ('demo', 'SELECT COUNT(*) AS n FROM interviews WHERE arrived_at IS NOT NULL')[0].n) >= 1 && Number(sqlQ('demo', "SELECT COUNT(*) AS n FROM alerts WHERE kind = 'checkin'")[0].n) >= 1 && Number(sqlQ('demo', "SELECT COUNT(*) AS n FROM alerts WHERE kind = 'walkin'")[0].n) >= 1, 'Demo seed: made-up check-ins today, their alerts and a walk-in alert');
  { const dv = sqlQ('demo', "SELECT i.id, a.phone FROM interviews i JOIN applicants a ON a.id = i.app_id WHERE i.loc_id = ? AND i.status = 'booked' AND i.arrived_at IS NULL AND i.start > ? AND a.phone <> '' ORDER BY i.start LIMIT 1", DL, Math.floor(Date.now() / 1000) + 86400)[0];
    if (dv) { const st = Number(sqlQ('demo', 'SELECT start FROM interviews WHERE id = ?', dv.id)[0].start); r = await ckPost(dci.url, dv.phone, st - 600); ok(/You're checked in/.test(r.text) && Number(sqlQ('demo', 'SELECT arrived_at FROM interviews WHERE id = ?', dv.id)[0].arrived_at) === st - 600, 'Demo: a made-up candidate checks in on the demo link, in the demo store'); } }
  await dq.post('demo', { on: false });
  const bq = client(); await bq.post('signin', { email: OWNER.email, code: OWNER.code });
  if ((await bq.post('store', { store: 'blank' })).ok) { const BL = (await bq.get('me')).locations[0].id, bci = (await bq.get('checkin', { loc: BL })).checkin;
    ok(bci && /k=blank-[a-f0-9]{24}$/.test(bci.url) && (await page(bci.url)).status === 200 && /couldn't find/.test((await ckPost(bci.url, '719-555-0181', NOON)).text), 'Blank: its own link; nobody there, so nobody found');
    await bq.post('store', { store: 'real' }); }
  clearT();
}

section('a new location set up like another (1 Jan 2027: loccopy, for Surge – Colorado Springs)');
{
  sql("UPDATE templates SET body = body || ? WHERE loc_id = ? AND tkey = 'outreach'", '\nOur Englewood office is on Test Street.', L1);
  const before = sql('SELECT COUNT(*) AS n FROM templates WHERE loc_id = ?', L1)[0].n, srcRounds = sql('SELECT name, active FROM rounds WHERE loc_id = ? ORDER BY pos, id', L1);
  const dry = JSON.parse(php(['hire.php', 'loccopy', '--from', 'surge-englewood', '--name', 'Test Copy Office', '--replace', 'Englewood office=>Copy office', '--watch', 'Englewood', '--dry']));
  ok(dry.dry && dry.templates === Number(before) && dry.replacedIn.outreach && !sql("SELECT 1 FROM locations WHERE slug = 'test-copy-office'").length, 'loccopy --dry: says what it would copy and changes nothing');
  const r = JSON.parse(php(['hire.php', 'loccopy', '--from', 'surge-englewood', '--name', 'Test Copy Office', '--address', '1 Copy Road, Test City', '--zip', '80919', '--phone', '303-555-0100', '--replace', 'Englewood office=>Copy office', '--team', 'interviewer@example.com=interviewer']));
  const NL = r.id, nr = sql('SELECT name, active, cfg FROM rounds WHERE loc_id = ? ORDER BY pos, id', NL), nl = (await own.get('loc', { loc: NL })).loc;
  ok(r.ok && r.slug === 'test-copy-office' && JSON.stringify(nr.filter((x) => x.active).map((x) => x.name)) === JSON.stringify(srcRounds.filter((x) => x.active).map((x) => x.name)), 'the new location has the same rounds', JSON.stringify(r['rounds now']));
  ok(nr.every((x) => JSON.parse(x.cfg).slots.length === 0), 'no weekly slot times copied');
  ok(Number(sql('SELECT COUNT(*) AS n FROM templates WHERE loc_id = ?', NL)[0].n) >= Number(before) && /Copy office is on Test Street/.test(sql("SELECT body FROM templates WHERE loc_id = ? AND tkey = 'outreach'", NL)[0].body) && /Englewood office/.test(sql("SELECT body FROM templates WHERE loc_id = ? AND tkey = 'outreach'", L1)[0].body), 'the templates are copied with the words replaced; the source keeps its own');
  ok(sql("SELECT COUNT(*) AS n FROM templates WHERE loc_id = ? AND tkey LIKE 'booked:%'", NL)[0].n > 0 && !sql("SELECT tkey FROM templates WHERE loc_id = ? AND tkey LIKE 'booked:%'", NL).some((t) => !nr.length || !sql('SELECT 1 FROM rounds WHERE loc_id = ? AND id = ?', NL, Number(t.tkey.split(':')[1])).length), 'its booked / reminder templates point at its own rounds');
  ok(nl.settings.address === '1 Copy Road, Test City' && nl.settings.zip === '80919' && nl.settings.directions === '' && nl.settings.apply.open === false && JSON.stringify(nl.settings.selfBook) === JSON.stringify((await own.get('loc', { loc: L1 })).loc.settings.selfBook) && nl.settings.cadence.on === (await own.get('loc', { loc: L1 })).loc.settings.cadence.on, 'its own address; no directions; apply page closed; the booking window and call-list sequence copied');
  ok(Number(sql('SELECT COUNT(*) AS n FROM applicants WHERE loc_id = ?', NL)[0].n) === 0 && sql('SELECT role FROM roles WHERE loc_id = ?', NL).map((x) => x.role).join() === 'interviewer', 'no applicants; only the named team');
  const cci = (await own.get('checkin', { loc: NL })).checkin; ok(/l=test-copy-office&k=[a-f0-9]{24}$/.test(cci.url) && (await fetch(cci.url)).status === 200, 'its own check-in link');
  { let refused = false; try { php(['hire.php', 'loccopy', '--from', 'surge-englewood', '--name', 'Test Copy Office']); } catch { refused = true; } ok(refused, 'a second copy with the same name is refused'); }
}

section('nothing is ever sent');
const ob = sql('SELECT status, channel FROM outbox');
ok(ob.length > 10 && ob.every((m) => /^held|^cancelled/.test(m.status)), 'every outbox row is held or cancelled', String(ob.length));
ok(ob.filter((m) => m.channel === 'text').every((m) => /phase 2|cancelled/.test(m.status)), 'texts held for phase 2');
const code = readdirSync(join(APP, 'api')).filter((f) => f.endsWith('.php')).map((f) => readFileSync(join(APP, 'api', f), 'utf8')).join('\n') + readFileSync(join(APP, 'apply', 'index.php'), 'utf8') + readFileSync(join(APP, 'book', 'index.php'), 'utf8');
ok(!/(?<![-\w$>:?])(mail|mb_send_mail|fsockopen|stream_socket_client|imap_open)\s*\(/.test(code), 'no mail(), sockets or IMAP in the code');
ok((code.match(/curl_init\(/g) || []).length === 1 && /function aiRead[\s\S]*curl_init/.test(code), 'the only outside call is the AI read (off)');
ok(existsSync(join(DATA, 'outbox.log')) && readFileSync(join(DATA, 'outbox.log'), 'utf8').trim().split('\n').length === ob.length, 'every would-be message is in the outbox log too');

section('privacy on disk');
const modes = []; const walk = (p) => { for (const f of readdirSync(p, { withFileTypes: true })) { const q = join(p, f.name); modes.push([q, statSync(q).mode & 0o777, f.isDirectory()]); if (f.isDirectory()) walk(q); } };
walk(DATA); const badM = modes.filter(([, m, d]) => d ? m !== 0o700 : m !== 0o600);
ok(statSync(DATA).mode % 512 === 0o700 && badM.length === 0, 'data folders 0700, files 0600', JSON.stringify(badM.map(([p, m]) => p.replace(DATA, '') + ' ' + m.toString(8))));

section('the page');
const html = readFileSync(join(APP, 'index.html'), 'utf8'); const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
writeFileSync(join(D, 'page.js'), js); try { execFileSync('node', ['--check', join(D, 'page.js')]); ok(true, 'the page script parses'); } catch (e) { ok(false, 'the page script parses', e.message); }
ok(!/\bAI\b/.test(html), 'no AI in the page (phase 1)');
ok(!/apply\//.test(html.replace(/new URL\('apply\/\?l=/, '')), 'the desk page links the apply page only inside Admin');
if (process.argv.includes('--page')) { execFileSync('node', [join(REPO, 'shared/tools/minify-public.cjs'), APP, join(D, 'min'), 'index.html']); const mjs = readFileSync(join(D, 'min', 'index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]; writeFileSync(join(D, 'min.js'), mjs); try { execFileSync('node', ['--check', join(D, 'min.js')]); ok(true, 'the minified page parses'); } catch (e) { ok(false, 'the minified page parses', e.message); } }
try { const dom = execFileSync('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=4000', '--dump-dom', BASE], { timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  ok(/Sign in with your email and the 8-digit code/.test(dom), 'the page draws the sign-in in a browser'); } catch (e) { ok(false, 'the page draws the sign-in in a browser', e.message); }

section('sign-in limits');
for (let i = 0; i < 10; i++) await client().post('signin', { email: OWNER.email, code: '1111111' + (i % 10) });
ok((await client().post('signin', { email: OWNER.email, code: OWNER.code })).status === 429, 'after 10 wrong codes from one address: wait 15 minutes');
ok((await own.post('signout', {})).ok && (await own.get('me')).status === 401, 'sign out ends the session');


section('migration (7 Dec additions): an older database keeps its data and settings');
try {
  const OLD = join(D, 'old', 'api'), OLDDATA = join(D, 'olddata'); mkdirSync(OLD, { recursive: true });
  for (const f of ['lib.php', 'hire.php', 'mail.php', 'reports.php', 'resume.php']) writeFileSync(join(OLD, f), execFileSync('git', ['-C', REPO, 'show', '18ec979d:matthew/hiring-system/app/api/' + f]));
  const oenv = { ...env, HIRE_DATA: OLDDATA }, run = (cwd, args) => execFileSync('php', args, { env: oenv, cwd }).toString();
  run(OLD, ['hire.php', 'init']);
  writeFileSync(join(D, 'old-setup.php'), `<?php require 'lib.php'; $l = one('SELECT * FROM locations'); $s = json_decode($l['settings'], true);
$s['phone'] = '303-555-0199'; $s['jobs'] = ['Test job kept']; $s['followup']['maxTries'] = 6; q('UPDATE locations SET settings = ? WHERE id = ?', [json_encode($s), $l['id']]);
q("UPDATE templates SET body = 'Edited before the change' WHERE tkey = 'lm1'");
q("INSERT OR REPLACE INTO templates (loc_id, tkey, name, subject, body, text) VALUES (?, 'cad:lm2', 'Text: Day 2, left message 2 (Cai to write)', '', '', 'CAI TO WRITE. Hi {first_name}, {location} again.')", [$l['id']]);
$a = appCreate((int) $l['id'], ['name' => 'Test Applicant Old', 'phone' => '+13035550198', 'email' => '', 'job' => '', 'source' => 'Other', 'source_detail' => '', 'city' => '', 'zip' => ''], 'test', 'test');
q("UPDATE applicants SET status = 'removed', removed_reason = 'Asked not to be contacted' WHERE id = ?", [$a['id']]);
q("INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?, ?, ?, 'Test Caller', 'on hold', ?)", [$a['id'], $l['id'], time() - 60, json_encode(['until' => '', 'note' => 'Old hold note'])]);`);
  run(OLD, [join(D, 'old-setup.php')]);
  ok(!/schema\.v/.test(run(OLD, ['-r', "require 'lib.php'; echo json_encode(all('SELECT k FROM kv'));"])), 'an older database (made by the code before the additions)');
  const chk2 = JSON.parse(run(join(APP, 'api'), ['hire.php', 'check']));
  writeFileSync(join(D, 'new-read.php'), `<?php require 'lib.php'; $l = one('SELECT * FROM locations'); echo json_encode(['eff' => locSettings($l), 'stored' => json_decode($l['settings'], true),
  'tpl' => array_column(all('SELECT tkey, body FROM templates'), 'body', 'tkey'), 'lm2' => one("SELECT name, text, text_on FROM templates WHERE tkey = 'cad:lm2'"), 'tson' => (int) val("SELECT COUNT(*) FROM templates WHERE text_on = 1"), 'app' => one('SELECT status, removed_reason, opted_out, rating, no_email, vetted_by, hold_note, hold_note_by, hold_note_at FROM applicants'), 'v' => kvGet('schema.v'),
  'cols' => array_column(all('PRAGMA table_info(interviews)'), 'name'), 'rounds' => array_column(all('SELECT name FROM rounds ORDER BY pos, id'), 'name'),
  'tnames' => array_column(all("SELECT t.name FROM templates t JOIN rounds r ON t.tkey = 'booked:' || r.id WHERE r.name = 'Orientation'"), 'name')]);`);
  const nr = JSON.parse(run(join(APP, 'api'), [join(D, 'new-read.php')]));
  ok(chk2.applicants === 1 && chk2.locations.length === 1 && nr.app.status === 'removed', 'the new code opens it: the data is all there');
  ok(nr.eff.phone === '303-555-0199' && nr.eff.jobs.join() === 'Test job kept' && nr.eff.followup.maxTries === 6 && nr.eff.followup.link === 2 && nr.eff.reactivate.on === false && nr.eff.quickNotes.length > 0 && nr.eff.missedCall.on === false, 'settings saved before are kept; the new ones come in as defaults', JSON.stringify(nr.eff).slice(0, 300));
  ok(!('quickNotes' in nr.stored) && nr.stored.phone === '303-555-0199', 'the stored settings are not rewritten');
  ok(nr.tpl.lm1 === 'Edited before the change' && ['cancelled', 'bookinglink', 'reactivation', 'missedcall'].every((k) => k in nr.tpl), 'an edited template is kept; the new templates are added');
  ok(nr.app.opted_out === 1 && nr.app.rating === null && nr.app.no_email === 0 && ['done_by', 'self', 'uid', 'seq'].every((c) => nr.cols.includes(c)), 'the new columns are added; an earlier "Asked not to be contacted" counts as opted out');
  ok(nr.rounds.join('|') === '1st interview|2nd interview|Final round|Orientation|First day' && nr.tnames.join() === 'Booked: Orientation', 'version 5 (10 Dec): Training became Orientation, a Final round went in before it, the template names follow', JSON.stringify([nr.rounds, nr.tnames]));
  ok(nr.lm2 && nr.lm2.text === '' && nr.lm2.text_on === 0 && nr.lm2.name === 'Text: Day 2, left message 2' && nr.tson > 5, 'version 6 (11 Dec): the Day 2 placeholder text is gone and its text is off; the others stay on', JSON.stringify(nr.lm2));
  ok(nr.app.hold_note === 'Old hold note' && nr.app.hold_note_by === 'Test Caller' && nr.app.hold_note_at > 0, 'version 7 (11 Dec): the hold note columns, filled from their latest "on hold" entry', JSON.stringify(nr.app));
  ok(nr.v === 10 && 'outreach' in nr.tpl && 'questionnaire' in nr.tpl && JSON.parse(run(join(APP, 'api'), ['hire.php', 'check'])).applicants === 1, 'it runs once (version 10, 1 Jan 2027: arrived_at and alert columns; 9, 28 Dec: the inbox table; 8, 17 Dec: tags and interview format) and again is harmless; the First outreach and Round 3 questionnaire templates are added');
} catch (e) { ok(false, 'the migration test ran', e.message.slice(0, 500)); }

ok(srvErr === '', 'no PHP warnings or errors on the server', srvErr.slice(0, 800));
srv.kill(); ai.close(); rmSync(D, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`); if (fails.length) console.log(fails.map((f) => '  - ' + f).join('\n'));
process.exit(fail ? 1 : 0);
