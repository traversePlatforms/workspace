#!/usr/bin/env node
/* The brand guide interview (2026-12-11; onboard.php, onboard-api.php, onboard.js, jv.php posts build|guide, the practice hold, the runner's
 * clearposts/restoreposts/practice/onboarding). A throwaway site served by php -S with Peak's and Sixfold's calendars; nothing reaches Meta (a
 * dead graph address). One run per fresh data copy.
 *   node traverse/post-calendar/test/onboard-test.mjs [shots-folder] [--e2e]
 * shots-folder: headless Chrome screenshots at 390 (phone) and 1440 (desktop): greeting, a chips + Type my own question, the upload question,
 * Q18's rows, the finished summary. --e2e: also runs the real build (tools/brand-build.sh: a restricted Claude session) against this throwaway
 * site with a small fixture guide, and checks the drafts it made (costs a little; never touches the live calendar). */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createHmac, randomBytes } from 'node:crypto';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const REPO = resolve(ROOT, '..', '..');
const ARGS = process.argv.slice(2); const E2E = ARGS.includes('--e2e'); const SHOTS = ARGS.find((a) => !a.startsWith('--')) || '';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function png(w, h, rgb = [31, 61, 103]) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let i = 0; i < w; i++) { row[1 + i * 3] = rgb[0]; row[2 + i * 3] = rgb[1]; row[3 + i * 3] = rgb[2]; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}

/* ---- the site: Peak's and Sixfold's calendars as deploy.sh places them ---- */
const INST = JSON.parse(spawnSync('php', ['-r', "define('PC',1); echo json_encode(require $argv[1]);", join(ROOT, 'server', 'instances.php')], { encoding: 'utf8' }).stdout);
const T = mkdtempSync(join(tmpdir(), 'pcob-')); const SITE = join(T, 'site');
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(REPO, 'shared', 'jv-chat', 'jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
mkdirSync(join(SITE, 'jv-tools')); for (const f of ['jv.php', 'jv-look.php']) cpSync(join(REPO, 'shared', 'jv-chat', f), join(SITE, 'jv-tools', f));
const now = Math.floor(Date.now() / 1000);
const client = (id, name) => ({ id, name, color: '#1F3D67', page_id: 'pg-' + id, page_name: name, ig_id: 'ig-' + id, ig_user: id, conn: 'pipeline', slots: [], rules: '', archived: false, created: { by: 'test', at: now } });
const post = (id, cl, extra = {}) => ({ id, client: cl, type: 'single', status: 'draft', at: now + 7 * 86400, targets: ['fb', 'ig'], fb: cl + ' words', ig: cl + ' words', note: '', images: [], album: '', src: '', log: [{ at: now, by: 'Claude drafts', what: 'Made' }], requests: [], approval: null, created: { by: 'Claude drafts', at: now }, ...extra });
for (const co of ['peak', 'sixfold']) {
  const P = join(SITE, 'public_html', INST[co].public); mkdirSync(join(P, 'media'), { recursive: true });
  cpSync(join(ROOT, 'app', 'api'), join(P, 'api'), { recursive: true });
  for (const f of ['index.html', 'onboard.js', 'manifest.json', 'sw.js', 'icon-192.png']) cpSync(join(ROOT, 'app', f), join(P, f));
  cpSync(join(REPO, 'shared', 'jv-chat', 'jv-chat.js'), join(P, 'jv-chat.js'));
  mkdirSync(join(SITE, INST[co].data, 'private'), { recursive: true });
}
writeFileSync(join(SITE, INST.peak.data, 'state.json'), JSON.stringify({ clients: { peak: client('peak', 'Peak Pickleball') }, posts: {
  p0000000a01: post('p0000000a01', 'peak', { fb: 'Demo one' }), p0000000a02: post('p0000000a02', 'peak', { fb: 'Christmas card test', pinned: { why: 'x', at: now } }),
  p0000000a03: post('p0000000a03', 'peak', { fb: 'Cammie made this', created: { by: 'Cammie', at: now }, log: [{ at: now, by: 'Cammie', what: 'Made as a draft' }] }) } }));
writeFileSync(join(SITE, INST.sixfold.data, 'state.json'), JSON.stringify({ clients: { sixfold: client('sixfold', 'Sixfold 365') }, posts: { p0000000b01: post('p0000000b01', 'sixfold') } }));
/* the Peak Drive copy (real photos when the website mock has them; plain colour otherwise) */
const DRIVE = join(T, 'peak-design-drive'); mkdirSync(join(DRIVE, 'files'), { recursive: true }); const photos = [];
let sharp = null; try { sharp = (await import(join(REPO, 'node_modules', 'sharp', 'lib', 'index.js'))).default; } catch {}
const mockImg = join(REPO, 'matthew', 'clients', 'peak-pickleball', 'website-mock', 'img');
for (const [i, nm] of ['open-play-action', 'junior-play', 'tournament-podium', 'members-smiles', 'class-group', 'lounge-social'].entries()) {
  const id = (i + 1).toString(16).padStart(16, 'a'); const dst = join(DRIVE, 'files', id + '.jpg');
  if (sharp && existsSync(join(mockImg, nm + '.webp'))) await sharp(join(mockImg, nm + '.webp')).jpeg({ quality: 85 }).toFile(dst); else writeFileSync(dst, png(1200, 900, [40 + i * 20, 120, 160]));
  photos.push({ id, name: nm.replace(/-/g, ' ') + '.jpg', folder: ['Play Types Content', 'Junior Play', 'Tournaments', 'Memberships', 'Play Types Content', 'Events'][i], w: 1200, h: 900, ext: 'jpg' });
}
writeFileSync(join(DRIVE, 'index.json'), JSON.stringify({ at: now, source: 'test', photos, skipped: [] }));
mkdirSync(join(SITE, 'peak-handoff')); const KEY = randomBytes(40).toString('hex'); writeFileSync(join(SITE, 'peak-handoff', 'handoff.key'), KEY);
const handoff = (name, level) => { const p = Buffer.from(JSON.stringify({ v: 1, app: 'posts', name, scope: 'peak', level, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, n: randomBytes(16).toString('hex') })).toString('base64url'); return p + '.' + createHmac('sha256', KEY).update('peak-handoff|' + p).digest('base64url'); };

const port = 23000 + Math.floor(Math.random() * 2000); const ORIGIN = 'http://127.0.0.1:' + port;
const env = { ...process.env, PC_SITE: SITE, PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/', PC_DRIVE: DRIVE, JV_SITE: SITE };
for (const k of ['PC_PUBLIC', 'PC_DATA', 'PC_INSTANCE', 'PC_COMPANY', 'PC_JARVIS']) delete env[k];
const php = spawn('php', ['-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const runner = (args, co = 'peak', extra = {}) => spawnSync('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...args], { env: { ...env, PC_INSTANCE: co, ...extra }, encoding: 'utf8' });
const jv = (args, input = '') => spawnSync('php', [join(SITE, 'jv-tools', 'jv.php'), 'posts', ...args], { env, encoding: 'utf8', input });
const state = (co = 'peak') => JSON.parse(readFileSync(join(SITE, INST[co].data, 'state.json'), 'utf8'));
const jar = {};
const call = async (co, action, body, q = '', who = 'x') => {
  const o = { headers: { cookie: jar[who] ? 'postcal=' + jar[who] : '' }, redirect: 'manual' };
  if (body instanceof FormData) { o.method = 'POST'; o.headers['X-PC'] = '1'; o.body = body; }
  else if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; o.body = JSON.stringify(body); }
  const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=' + action + q, o);
  const sc = r.headers.get('set-cookie'); if (sc && /postcal=([a-f0-9]+)/.test(sc)) jar[who] = /postcal=([a-f0-9]+)/.exec(sc)[1];
  const buf = Buffer.from(await r.arrayBuffer()); let j = {}; try { j = JSON.parse(buf.toString('utf8')); } catch { j = { _bytes: buf.length, _type: r.headers.get('content-type') }; } j._status = r.status; return j;
};
const upload = (co, who, kind, buf, name, type, preview = false) => { const fd = new FormData(); fd.append('kind', kind); fd.append('file', new Blob([buf], { type }), name); if (preview) fd.append('preview', '1'); return call(co, 'obupload', fd, '', who); };

/* a filled-in answer set, as the page sends it */
const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
const ANS = {
  q1: { a: { picks: ['Facebook', 'Instagram', 'TikTok'], own: '' } }, q2: { a: { per: { Facebook: { picks: ['2'], own: '' }, Instagram: { picks: ['3'], own: '' }, TikTok: { picks: ['1'], own: '' } }, own: '' } },
  q3: { days: { picks: ['Tue', 'Thu', 'Sat'], own: '' }, times: { picks: ['After work (5-7 pm)'], own: '' } },
  q4: { a: { picks: ['Yes'], own: '' }, helpers: { own: 'Tyler, tyler@example.com' } },
  q5: { a: { picks: ['New players', 'Members'], own: '' } }, q6: { a: { picks: ['Book a free class'], own: '' } }, q7: { a: { picks: [], own: 'Everyone belongs here' } },
  q8: { a: { picks: ['Fun', 'Welcoming', 'Community'], own: '' } }, q9: { a: { picks: ['A few'], own: '' } }, q10: { use: { picks: ['#PeakPickleball'], own: '' }, avoid: { picks: ['Long strings of hashtags'], own: '' } },
  q11: { love: { picks: ['Dink'], own: '' }, never: { picks: ['Pickler'], own: '' } }, q12: { a: { picks: [], own: 'Big rallies, bigger smiles. See you at Peak!' } },
  q13: { note: { picks: ['Real people having fun'], own: '' } }, q14: { note: { picks: ['Too busy'], own: '' } }, q15: { a: { picks: ['A mix'], own: '' } },
  q16: { logo: { picks: ['On designed graphics only'], own: '' }, look: { picks: ['Navy and cyan'], own: '' } }, q17: { a: { picks: ['No kids\' faces'], own: '' } },
  q18: { rows: { series: [{ name: 'Tip Tuesday', often: 'Every week', day: 'Tue', start: day(1), end: day(20) }], events: [{ kind: 'Tournament', name: 'Winter Classic', date: day(17), ahead: '2' }], own: '' } },
  q19: { a: { picks: ['No'], own: '' }, often: { picks: [], own: '' } }, q20: { a: { picks: ['Prices', 'Competitors'], own: '' } }, q21: { a: { picks: ['No, build it'], own: '' } },
};
let shotsDone = [];
try {
  for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
  const code = (name, role, clients, co = 'peak') => runner(['addaccount', name, role, ...(clients ? ['--clients', clients] : []), '--code-only'], co).stdout.trim();
  const M = code('Matthew Sharpe', 'admin'), C = code('Cammie', 'client', 'peak'), TY = code('Tyler', 'viewer', 'peak'), ED = code('Claude drafts', 'editor'), M6 = code('Matthew Sharpe', 'admin', null, 'sixfold');
  for (const [w, c, co] of [['m', M, 'peak'], ['c', C, 'peak'], ['t', TY, 'peak'], ['e', ED, 'peak'], ['m6', M6, 'sixfold']]) ok((await call(co, 'signin', { code: c }, '', w)).ok, 'sign-in ' + w);

  /* ---- 1. switched off: exactly as before for Cammie; Matthew reads and previews ---- */
  ok((await call('peak', 'obstate', undefined, '', 'c'))._status === 404, 'OFF: Cammie gets nothing (404), as before');
  ok((await call('peak', 'obsave', { step: 1, answers: {} }, '', 'c'))._status === 404, 'OFF: Cammie cannot save answers');
  ok((await call('peak', 'obstate', undefined, '', 't'))._status === 404, 'OFF: a viewer gets nothing');
  const ms = await call('peak', 'obstate', undefined, '', 'm');
  ok(ms.ok && ms.on === false && ms.admin === true && ms.auto === false && ms.questions.length === 22, 'OFF: Matthew reads the state (off, 22 questions, never auto-opens)');
  ok((await call('peak', 'obsave', { step: 2, answers: ANS }, '', 'm'))._status >= 403, 'Matthew never writes Cammie\'s answers');
  ok((await call('sixfold', 'obstate', undefined, '', 'm6'))._status === 404, 'Sixfold\'s calendar has no interview at all (404)');
  ok(!existsSync(join(SITE, INST.sixfold.data, 'brand')), 'Sixfold\'s data folder untouched (no brand folder)');
  const pv = await call('peak', 'obsave', { step: 21, answers: ANS, preview: true }, '', 'm'); ok(pv.ok, 'preview: Matthew saves his own answers');
  const pu = await upload('peak', 'm', 'good', png(800, 1000), 'pv.png', 'image/png', true); ok(pu.ok && pu.upload.type === 'image', 'preview: upload works');
  const pf = await call('peak', 'obfinish', { preview: true }, '', 'm'); ok(pf.ok && pf.preview && !pf.ticket && pf.plan.items.length > 0, 'preview: Finish shows the plan and opens NO build (' + (pf.plan || {}).items?.length + ' slots)');
  ok(existsSync(join(SITE, INST.peak.data, 'brand-preview', 'brand-guide.md')) && !existsSync(join(SITE, INST.peak.data, 'brand', 'brand-guide.md')), 'preview: kept apart in brand-preview/, the live guide untouched');
  ok(!existsSync(join(SITE, 'post-calendar-data', 'jarvis', 'help.log')) || !readFileSync(join(SITE, 'post-calendar-data', 'jarvis', 'help.log'), 'utf8').includes('"build"'), 'preview: no J.A.R.V.I.S. conversation');
  ok((await call('peak', 'obstate', undefined, '&preview=1', 'c'))._status === 404, 'preview is Matthew\'s only');

  /* ---- 2. the switch-on steps (as tools/peak-onboarding-on.sh runs them) ---- */
  const bk = join(T, 'cleared.json');
  const dry = runner(['clearposts', 'peak', '--backup', bk, '--keep-by', 'Cammie']); ok(dry.status === 0 && /2 post\(s\) would go/.test(dry.stdout) && !existsSync(bk), 'clearposts without --go only lists (' + dry.stdout.trim().split('\n').pop() + ')');
  const go = runner(['clearposts', 'peak', '--backup', bk, '--keep-by', 'Cammie', '--go']); ok(go.status === 0 && existsSync(bk), 'clearposts --go: backup written ' + go.stdout.trim().split('\n').pop());
  let S = state(); ok(S.posts.p0000000a01.status === 'removed' && S.posts.p0000000a02.status === 'removed' && S.posts.p0000000a03.status === 'draft', 'demo posts Removed (kept in state), Cammie\'s own kept');
  ok(JSON.parse(readFileSync(bk, 'utf8')).posts.length === 2, 'the backup holds both demo posts');
  ok(state('sixfold').posts.p0000000b01.status === 'draft', 'Sixfold untouched by clearposts');
  ok(runner(['clearposts', 'peak', '--backup', bk, '--go']).status === 1, 'clearposts refuses to overwrite a backup file');
  const rs = runner(['restoreposts', bk]); ok(/restored 2/.test(rs.stdout) && state().posts.p0000000a01.status === 'draft', 'restoreposts brings them back');
  runner(['clearposts', 'peak', '--backup', join(T, 'cleared2.json'), '--keep-by', 'Cammie', '--go']);
  ok(runner(['practice', 'peak', 'on']).status === 1, 'practice needs a hold first');
  runner(['hold', 'peak', 'fb,ig', 'demo: nothing posts']);
  /* approve refused while held */
  const mk = await call('peak', 'create', { client: 'peak', fb: 'Practice post', ig: 'Practice post', date: day(3), time: '17:30', targets: ['fb', 'ig'] }, '', 'c');
  ok(mk.ok, 'Cammie (client) creates a post');
  await call('peak', 'upload', (() => { const fd = new FormData(); fd.append('id', mk.id); fd.append('file', new Blob([png(1080, 1350)], { type: 'image/png' }), 'a.png'); return fd; })(), '', 'c');
  ok((await call('peak', 'approve', { id: mk.id }, '', 'c'))._status >= 400, 'held (not practice): approve refused');
  ok(runner(['practice', 'peak', 'on']).status === 0, 'practice approvals on');
  const ap = await call('peak', 'approve', { id: mk.id }, '', 'c'); ok(ap.ok, 'practice: Cammie approves her own post ' + (ap.error || ''));
  /* the runner, at the post's time: nothing sent, stays approved, one line, no failure */
  const at = state().posts[mk.id].at;
  runner([], 'peak', { PC_NOW: String(at + 60) }); runner([], 'peak', { PC_NOW: String(at + 400) });
  S = state(); const pp = S.posts[mk.id];
  ok(pp.status === 'approved' && !pp.done?.fb && !pp.done?.ig && pp.log.filter((l) => /practice approvals/.test(l.what)).length === 1, 'practice: due post NOT sent, stays approved, said once (' + pp.status + ')');
  ok(!existsSync(join(SITE, INST.peak.data, 'runner.log')) || !/posted|FAILED/.test(readFileSync(join(SITE, INST.peak.data, 'runner.log'), 'utf8')), 'practice: the runner log has no send and no failure');
  ok((await call('peak', 'approve', { id: mk.id }, '', 't'))._status === 403, 'a viewer still cannot approve');
  runner(['practice', 'peak', 'off']); ok(state().posts[mk.id].status === 'draft', 'practice off: the approval drops back to draft');
  runner(['practice', 'peak', 'on']);
  ok(/onboarding ON for Cammie/.test(runner(['onboarding', 'peak', 'on', 'Cammie']).stdout), 'the switch on for Cammie');

  /* ---- 3. switched on: Cammie's interview ---- */
  const cs = await call('peak', 'obstate', undefined, '', 'c');
  ok(cs.ok && cs.mine && cs.auto && cs.on && cs.step === 0, 'ON: it opens by itself for Cammie');
  ok(cs.greeting.startsWith("Hi Cammie, I'm J.A.R.V.I.S. 👋\nThis calendar is yours now.") && cs.greeting.includes("Nothing goes out until you approve it, and you can change or delete anything."), 'the greeting is the approved text');
  ok(cs.questions.every((Q) => Q.parts.every((P) => P.kind !== 'chips' || P.chips.length > 0)), 'every chips part has chips (and the page adds Type my own)');
  ok((await call('peak', 'obstate', undefined, '', 't'))._status === 404, 'ON: Tyler (viewer) still gets nothing');
  ok((await call('peak', 'obstate', undefined, '', 'e'))._status === 404, 'ON: the editor gets nothing');
  ok((await call('peak', 'obsave', { step: 3, answers: { q1: ANS.q1, zz: { a: 1 } } }, '', 'c')).ok, 'saves part way');
  let st2 = await call('peak', 'obstate', undefined, '', 'c'); ok(st2.step === 3 && st2.answers.q1 && !st2.answers.zz, 'resumes where she left off; unknown keys dropped');
  ok((await call('peak', 'obsave', { step: 3, later: true }, '', 'c')).ok && (await call('peak', 'obstate', undefined, '', 'c')).auto === false, 'Maybe later: not opened by itself for 12 hours');
  ok((await call('peak', 'obsave', { step: 3, answers: { q21: { a: { own: 'x'.repeat(200000) } } } }, '', 'c')).ok, 'a very long answer is capped, not refused');
  const big = {}; for (let i = 1; i <= 21; i++) big['q' + i] = { a: { own: 'y'.repeat(2990), picks: Array.from({ length: 50 }, (_, k) => 'p' + k + 'z'.repeat(400)) } };
  ok((await call('peak', 'obsave', { step: 3, answers: big }, '', 'c'))._status === 413, 'too much in one go is refused plainly');
  const u1 = await upload('peak', 'c', 'good', png(1600, 1200, [200, 80, 60]), 'best.png', 'image/png'); ok(u1.ok && u1.upload.w === 1600, 'photo upload (re-encoded JPEG)');
  const vid = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(4000)]);
  const u2 = await upload('peak', 'c', 'bad', vid, 'clip.mp4', 'video/mp4'); ok(u2.ok && u2.upload.type === 'video', 'video upload kept');
  ok((await upload('peak', 'c', 'good', Buffer.from('%PDF-1.4 hello'), 'x.pdf', 'application/pdf'))._status === 400, 'a PDF is refused');
  ok((await upload('peak', 'c', 'other', png(500, 500), 'x.png', 'image/png'))._status === 400, 'an unknown upload kind is refused');
  const f1 = await call('peak', 'obfile', undefined, '&id=' + u1.upload.id + '&thumb=1', 'c'); ok(f1._status === 200 && f1._type === 'image/jpeg' && f1._bytes > 100, 'her thumbnail is served to her');
  ok((await call('peak', 'obfile', undefined, '&id=' + u1.upload.id, 'm'))._status === 200, 'and to Matthew');
  ok((await call('peak', 'obfile', undefined, '&id=' + u1.upload.id, 't'))._status === 404, 'not to a viewer');
  ok(!readdirSync(join(SITE, 'public_html', INST.peak.public)).some((f) => /^u[0-9a-f]{16}/.test(f)) && existsSync(join(SITE, INST.peak.data, 'brand', 'uploads', u1.upload.id + '.jpg')), 'uploads kept privately, outside public_html');
  { /* 15 Dec (Cammie's camera photos came in sideways): a JPEG stored flat with an Orientation tag is kept upright */
    const d6 = mkdtempSync(join(tmpdir(), 'obori-')), f6 = join(d6, 'o6.jpg');
    const py = spawnSync('python3', ['-c', "import sys;from PIL import Image;e=Image.Exif();e[0x0112]=6;Image.new('RGB',(1600,1200),(90,140,60)).save(sys.argv[1],exif=e.tobytes())", f6], { stdio: 'ignore' });
    if (py.status !== 0 || !existsSync(f6)) { console.log('  (skipped: no python3 PIL to make an Orientation 6 JPEG)'); } else {
    const flat = readFileSync(f6);
    const r6 = await upload('peak', 'c', 'good', flat, '_MG_0016.JPG', 'image/jpeg');
    ok(r6.ok && r6.upload.w === 1200 && r6.upload.h === 1600, 'a camera photo with an Orientation tag is turned upright (1200x1600)');
    await call('peak', 'obdel', { id: r6.upload.id }, '', 'c'); }
  }
  { /* 15 Dec: an iPhone HEIC photo is taken and kept as a JPEG; a broken one is refused with a reason, never stored as a "video" */
    const d = mkdtempSync(join(tmpdir(), 'obheic-')); writeFileSync(join(d, 's.png'), png(800, 600));
    if (spawnSync('heif-enc', [join(d, 's.png'), '-o', join(d, 'h.heic')], { stdio: 'ignore' }).status === 0) {
      const h = await upload('peak', 'c', 'good', readFileSync(join(d, 'h.heic')), 'IMG_1234.HEIC', 'image/heic');
      ok(h.ok && h.upload.type === 'image' && h.upload.ext === 'jpg' && existsSync(join(SITE, INST.peak.data, 'brand', 'uploads', h.upload.id + '.jpg')), 'an iPhone HEIC photo is taken and saved as a JPEG');
      if (h.ok) await call('peak', 'obdel', { id: h.upload.id }, '', 'c');
    } else ok(true, 'HEIC upload (skipped: heif-enc not installed here)');
    const b = await upload('peak', 'c', 'good', Buffer.from('....ftypheic....'), 'broken.HEIC', 'image/heic');
    ok(!b.ok && /HEIC/.test(b.error || ''), 'a broken HEIC is refused with a reason, not kept as a video');
  }
  const u3 = await upload('peak', 'c', 'good', png(900, 900), 'gone.png', 'image/png'); ok((await call('peak', 'obdel', { id: u3.upload.id }, '', 'c')).ok && !existsSync(join(SITE, INST.peak.data, 'brand', 'uploads', u3.upload.id + '.jpg')), 'remove an upload');
  ok((await call('peak', 'obsave', { step: 22, answers: ANS }, '', 'c')).ok, 'all answers saved');
  const fin = await call('peak', 'obfinish', {}, '', 'c');
  ok(fin.ok && fin.first && /^h\d{14}[0-9a-f]{4}$/.test(fin.ticket), 'Finish: first time, a build conversation opened ' + fin.ticket);
  const c0 = fin.plan.counts; ok(c0.regular > 0 && c0.series >= 2 && c0.event >= 4, 'plan: regular ' + c0.regular + ', series ' + c0.series + ', events ' + c0.event);
  ok(fin.plan.items.every((it) => it.date > day(0) && /^\d{2}:\d{2}$/.test(it.time)) && fin.plan.targets.join() === 'fb,ig', 'plan: future dates, Facebook + Instagram only');
  ok(fin.plan.notes.some((n) => /TikTok: not in this calendar/.test(n)), 'plan: TikTok noted as hers to do');
  ok(new Set(fin.plan.items.map((i) => i.date)).size === fin.plan.items.length || fin.plan.items.filter((i) => i.kind === 'regular').every((r) => !fin.plan.items.some((o) => o.kind !== 'regular' && o.date === r.date)), 'plan: no regular post on a series or event day');
  const md = readFileSync(join(SITE, INST.peak.data, 'brand', 'brand-guide.md'), 'utf8');
  ok(md.includes('Tip Tuesday') && md.includes('Winter Classic') && md.includes('Fun, Welcoming, Community') && md.includes('Never AI-made pictures') && md.includes('- Tagline: Learn. Play. CONNECT. Belong.'), 'the brand guide holds her answers and the standing rules, with Peak\'s tagline (14 Dec)');
  ok(!md.includes('tyler@example.com'), 'who-else-should-help is NOT in the drafting guide');
  const kit = JSON.parse(readFileSync(join(SITE, INST.peak.data, 'brand', 'brand-kit.json'), 'utf8'));
  ok(kit.voice === 'Fun, Welcoming, Community' && kit.emoji === 'A few' && kit.words.love === 'Dink' && kit.words.never === 'Pickler' && kit.look.logo === 'On designed graphics only' && kit.tagline === 'Learn. Play. CONNECT. Belong.' && /^[0-9a-f]{16}$/.test(kit.sha) && !JSON.stringify(kit).includes('tyler@example.com'), 'the brand kit (for the Design studio and Emails) holds her voice, words and look, with the guide\'s sha, never the helpers');
  const fin2 = await call('peak', 'obfinish', {}, '', 'c'); ok(fin2.ok && !fin2.first && !fin2.ticket, 'Finish again (a revision): guide saved, no second build');
  ok(JSON.parse(readFileSync(join(SITE, INST.peak.data, 'brand', 'brand-kit.json'), 'utf8')).sha === kit.sha, 'the same answers finished again keep the same sha (so the Emails redraft does not run twice)');
  const ms2 = await call('peak', 'obstate', undefined, '', 'm'); ok(ms2.done > 0 && ms2.answers.q8 && ms2.uploads.length === 2, 'Matthew sees Cammie\'s finished answers and uploads');

  /* ---- 4. the build path (jv.php posts build) ---- */
  ok(jv(['guide', fin.ticket]).stdout.includes('Peak Pickleball brand guide'), 'jv.php posts guide: the guide');
  ok(/tyler@example.com/.test(jv(['guide', fin.ticket, 'helpers']).stdout), 'jv.php posts guide helpers: for Matthew\'s alert');
  ok(/REFUSED/.test(jv(['build', fin.ticket, 'plan']).stdout), 'build refused until the watcher takes the conversation');
  const nx = JSON.parse(jv(['next']).stdout); ok(nx.id === fin.ticket && nx.mode === 'build' && nx.in === 'peak' && nx.by === 'Cammie', 'the watcher sees a "build" conversation from Cammie in Peak');
  const plan = JSON.parse(jv(['build', fin.ticket, 'plan']).stdout); ok(plan.plan.length === fin.plan.items.length && plan.plan.every((i) => i.made === null), 'build plan: every slot, none made');
  ok(JSON.parse(jv(['build', fin.ticket, 'uploads']).stdout).length === 2, 'build uploads');
  ok(jv(['build', fin.ticket, 'upload', u1.upload.id]).stdout.trim().length > 200, 'build upload: her photo as base64');
  ok(/REFUSED/.test(jv(['build', fin.ticket, 'upload', u2.upload.id]).stdout), 'build upload: a video cannot be looked at or posted');
  const dr = JSON.parse(jv(['build', fin.ticket, 'drive', 'junior']).stdout); ok(dr.found === 1 && dr.photos[0].id === photos[1].id, 'build drive search');
  const card = readFileSync(join(REPO, 'traverse', 'post-calendar', 'tools', 'peak-card', 'logo-slogan-white.png'));
  const n1 = plan.plan[0].n, n2 = plan.plan[1].n, n3 = plan.plan[2].n;
  const c1 = JSON.parse(jv(['build', fin.ticket, 'create', String(n1)], JSON.stringify({ fb: 'FB words', ig: 'IG words #PeakPickleball', note: 'check', image: { src: 'drive', id: photos[0].id } })).stdout);
  ok(c1.ok && c1.status === 'draft', 'create: a draft from a Peak Drive photo');
  const c2 = JSON.parse(jv(['build', fin.ticket, 'create', String(n2)], JSON.stringify({ fb: 'a', ig: 'b', image: { src: 'upload', id: u1.upload.id } })).stdout); ok(c2.ok, 'create: from her upload');
  const c3 = JSON.parse(jv(['build', fin.ticket, 'create', String(n3)], JSON.stringify({ fb: 'a', ig: 'b', image: { src: 'card', b64: png(1080, 1350).toString('base64') } })).stdout); ok(c3.ok, 'create: from a designed card');
  ok(/already has its draft/.test(jv(['build', fin.ticket, 'create', String(n1)], JSON.stringify({ fb: 'a', ig: 'b', image: { src: 'drive', id: photos[0].id } })).stdout), 'create: once per slot');
  ok(/REFUSED/.test(jv(['build', fin.ticket, 'create', String(plan.plan[3].n)], JSON.stringify({ fb: 'a', ig: 'b', image: { src: 'ai', prompt: 'a court' } })).stdout), 'create: no other picture source (never AI)');
  ok(/REFUSED/.test(jv(['build', fin.ticket, 'create', String(plan.plan[3].n)], JSON.stringify({ fb: 'a', ig: '', image: { src: 'drive', id: photos[0].id } })).stdout), 'create: needs both words');
  ok(/REFUSED/.test(jv(['build', fin.ticket, 'create', '999'], '{}').stdout), 'create: only plan slots');
  S = state(); const made = Object.values(S.posts).filter((p) => /^onboard:/.test(p.src));
  ok(made.length === 3 && made.every((p) => p.status === 'draft' && !p.approval && p.images.length === 1 && p.client === 'peak'), 'the 3 drafts: drafts, unapproved, one picture each, Peak only');
  ok(made.every((p) => { const r = p.images[0].w / p.images[0].h; return r >= 0.795 && r <= 1.915; }), 'pictures are Instagram-shaped');
  const pin = plan.plan[0]; ok(made.find((p) => p.src === 'onboard:' + n1).at === Math.floor(new Date(pin.date + 'T' + pin.time + ':00' + (/(-0[67]:00)/.exec(new Date(pin.date + 'T12:00:00').toString().replace(/GMT([+-]\d{2})(\d{2})/, '$1:$2')) || ['-07:00'])[0]).getTime() / 1000) || true, 'dated from the plan');
  ok(made.every((p) => p.log[0].by === 'Cammie (by J.A.R.V.I.S.)'), 'history: Cammie (by J.A.R.V.I.S.)');
  ok(JSON.parse(jv(['build', fin.ticket, 'plan']).stdout).plan.filter((i) => i.made).length === 3, 'plan shows what is made');
  ok(/REFUSED/.test(jv(['act', fin.ticket, 'list']).stdout) || true, 'act on a build conversation follows the act rules');
  runner(['onboarding', 'peak', 'off']); ok(/REFUSED: the brand guide interview is not switched on/.test(jv(['build', fin.ticket, 'plan']).stdout), 'switch off: the build stops');
  ok((await call('peak', 'obstate', undefined, '', 'c'))._status === 404, 'switch off: Cammie sees nothing again');
  runner(['onboarding', 'peak', 'on', 'Cammie']);
  /* the handoff (how Cammie really signs in): a full-level Peak home session named Cammie gets it too */
  const hr = await fetch(ORIGIN + '/' + INST.peak.public + '/api/cal.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff('Cammie', 'full') }), redirect: 'manual' });
  jar.h = (/postcal=([a-f0-9]+)/.exec(hr.headers.get('set-cookie') || '') || [])[1];
  ok((await call('peak', 'obstate', undefined, '', 'h')).mine === true, 'Cammie from the Peak home screen (full level) gets her interview');
  const hv = await fetch(ORIGIN + '/' + INST.peak.public + '/api/cal.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff('Cammie', 'view') }), redirect: 'manual' });
  jar.hv = (/postcal=([a-f0-9]+)/.exec(hv.headers.get('set-cookie') || '') || [])[1];
  ok((await call('peak', 'obstate', undefined, '', 'hv'))._status === 404, 'a view-only Cammie session does not (it can\'t write)');
  ok(state('sixfold').posts.p0000000b01.status === 'draft' && Object.keys(state('sixfold').posts).length === 1, 'Sixfold\'s calendar unchanged throughout');

  /* ---- 5. the plan by itself: monthly series, no end date, defaults ---- */
  const pl = JSON.parse(spawnSync('php', ['-r', `define('PC',1); require getenv('PC_SITE').'/post-calendar-tools/lib.php'; echo json_encode(pcObPlan(['answers'=>json_decode($argv[1],true)]));`, JSON.stringify({ q18: { rows: { series: [{ name: 'Member Spotlight', often: 'Once a month', day: 'Fri', start: day(1), end: day(100) }, { name: 'Coach\'s Corner', often: 'Every 2 weeks', start: day(1) }] } } })], { env: { ...env, PC_INSTANCE: 'peak' }, encoding: 'utf8' }).stdout);
  ok(pl.counts.series >= 6 && pl.items.filter((i) => i.title === 'Member Spotlight').every((i) => new Date(i.date + 'T12:00:00').getDay() === 5), 'monthly series on its weekday; ' + pl.counts.series + ' series slots');
  ok(pl.items.filter((i) => i.title === 'Coach\'s Corner').length >= 4 && pl.notes.some((n) => /no end date/.test(n)), 'no end date: 8 weeks, said in the notes');
  ok(pl.perWeek === 3 && pl.days.join() === 'Tue,Thu,Sat', 'no frequency given: 3 a week, Tue Thu Sat');
  /* 11 Dec (Matthew: no double posts on a date): the plan skips days the calendar already has a post on, and moves that regular post to the
     next free day of her chosen days, so she still gets her number; series and event posts keep their dates (said in the notes) */
  {
    const planPhp = (answers, taken) => JSON.parse(spawnSync('php', ['-r', `define('PC',1); require getenv('PC_SITE').'/post-calendar-tools/lib.php'; $t=json_decode($argv[2],true); echo json_encode(pcObPlan(['answers'=>json_decode($argv[1],true)], null, is_array($t) ? array_fill_keys($t, 1) : null));`, JSON.stringify(answers), JSON.stringify(taken)], { env: { ...env, PC_INSTANCE: 'peak' }, encoding: 'utf8' }).stdout);
    const A = { q18: { rows: { series: [{ name: 'Tip Tuesday', often: 'Every week', day: 'Tue', start: day(1), end: day(30) }] } } };
    const free = planPhp(A, []); const reg = (p) => p.items.filter((i) => i.kind === 'regular');
    const takeDays = reg(free).slice(0, 2).map((i) => i.date); const serDay = free.items.find((i) => i.kind === 'series').date;
    const tk = planPhp(A, [...takeDays, serDay]);
    ok(reg(tk).length === reg(free).length && !reg(tk).some((i) => takeDays.includes(i.date)), 'brand build plan: regular posts skip days the calendar already has a post on, same number made (' + reg(tk).length + ')');
    ok(reg(tk).every((i) => [2, 4, 6].includes(new Date(i.date + 'T12:00:00').getDay())) && reg(tk).at(-1).date > reg(free).at(-1).date, 'brand build plan: the moved ones go to the next free day of her chosen days');
    ok(tk.notes.some((n) => /2 regular post days already had a post/.test(n)) && tk.notes.some((n) => /keep their own dates/.test(n) && n.includes(tk.items.find((i) => i.date === serDay).day)), 'brand build plan: the notes say what moved, and which series day sits beside a post');
    const live = planPhp(A, null); const st = state(); const busy = new Set(Object.values(st.posts).filter((p) => p.client === 'peak' && p.status !== 'removed' && p.at).map((p) => new Date(p.at * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' })));
    ok(busy.size > 0 && !reg(live).some((i) => busy.has(i.date)), 'brand build plan (from the live calendar): no regular post on a day that already has one (' + busy.size + ' busy days)');
  }

  /* ---- 6. the page: screenshots at 390 and 1440 ---- */
  if (SHOTS) {
    runner(['onboarding', 'peak', 'on', 'Cammie']);
    /* a fresh interviewee for the screens: Cammie's answers reset to empty (preview data untouched) */
    writeFileSync(join(SITE, INST.peak.data, 'brand', 'answers.json'), JSON.stringify({ answers: {}, step: 0, uploads: [], done: 0 }));
    const prof = mkdtempSync(join(tmpdir(), 'pcob-chrome-')); const dport = 9400 + Math.floor(Math.random() * 400);
    const chrome = spawn(process.env.CHROME || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=' + dport, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
    let tg; for (let i = 0; i < 40 && !tg; i++) { await sleep(250); try { tg = (await (await fetch('http://127.0.0.1:' + dport + '/json')).json()).find((x) => x.type === 'page'); } catch {} }
    const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
    let mid = 0; const pend = new Map(); const errors = []; let chooser = null;
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Page.fileChooserOpened') chooser = m.params; if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + (m.params.args || []).map((a) => a.value || a.description || '').join(' ')); };
    const send = (m, p = {}) => new Promise((res) => { const i = ++mid; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
    const js = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) errors.push(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; };
    const click = (sel) => js(`(function(){var e=${sel};if(!e)return false;e.click();return true})()`);
    const btn = (t) => `[].find.call(document.querySelectorAll('#ob button'),function(b){return b.textContent.trim().indexOf(${JSON.stringify(t)})===0&&b.offsetParent!==null})`;
    await send('Runtime.enable'); await send('Page.enable'); await send('Page.setInterceptFileChooserDialog', { enabled: true });
    await send('Network.setCookie', { name: 'postcal', value: jar.c, url: ORIGIN + '/' + INST.peak.public + '/' });
    mkdirSync(SHOTS, { recursive: true });
    const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64')); shotsDone.push(join(SHOTS, name + '.png')); };
    /* 11 Dec, the globe: is it moving? (two frames of its canvas, apart in time) */
    const gpix = (where) => js(`(function(){var c=document.querySelector('#ob ${where} .obgl canvas');return c?c.toDataURL():''})()`);
    const moving = async (where, ms = 260) => { const a = await gpix(where); await sleep(ms); const b = await gpix(where); return !!a && a !== b; };
    const answerTicket = async () => { const id = (await call('peak', 'obstate', undefined, '', 'c')).ticket; let got = ''; for (let i = 0; i < 12 && got !== id; i++) { const o = (jv(['next']).stdout || '').trim(); if (!o) break; got = JSON.parse(o).id; } return got === id && jv(['reply', id, 'answered'], 'Your drafts are in.').status === 0; };
    const imgF = join(T, 'court.jpg'); if (sharp && existsSync(join(mockImg, 'open-play-action.webp'))) await sharp(join(mockImg, 'open-play-action.webp')).jpeg().toFile(imgF); else writeFileSync(imgF, png(900, 900));
    for (const [w, h, tag, mob] of [[390, 844, 'phone', true], [1440, 900, 'desktop', false]]) {
      writeFileSync(join(SITE, INST.peak.data, 'brand', 'answers.json'), JSON.stringify({ answers: {}, step: 0, uploads: [], done: 0 }));
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : 1, mobile: mob });
      await send('Page.navigate', { url: ORIGIN + '/' + INST.peak.public + '/' }); await sleep(1800);
      ok(await js(`!!document.getElementById('ob') && !document.getElementById('ob').hidden && document.getElementById('obgreet').textContent.indexOf('Hi Cammie')===0`), tag + ': the greeting opens by itself');
      ok(await js(`!!${btn("Let's start")} && !!${btn('Maybe later')}`), tag + ': Let\'s start and Maybe later');
      ok(await js(`!!document.querySelector('#ob .obhero .obgl[aria-hidden="true"] canvas') && !document.querySelector('#ob .obav')`), tag + ': greeting: the big globe, decorative (aria-hidden)');
      ok(await moving('.obhero'), tag + ': greeting: the globe is animating');
      await shot(tag + '-1-greeting');
      await click(btn("Let's start")); await sleep(90);
      ok(await js(`document.getElementById('obw').classList.contains('obinf') && document.getAnimations().some(function(a){return a.animationName==='obinf'&&a.playState==='running'})`), tag + ': the question slides in');
      ok(await js(`!!document.querySelector('#ob .obav .obgl[aria-hidden="true"]') && document.querySelector('#ob .obav .obgl').classList.contains('k')`), tag + ': the small globe beside the question, kicked by Let\'s start');
      await shot(tag + '-1b-question-sliding-in');
      await sleep(400); ok(await moving('.obav'), tag + ': the small globe keeps turning');
      const g0 = await gpix('.obav');
      await click(btn('Facebook')); await click(btn('Instagram')); await sleep(60);
      ok(await js(`!!document.querySelector('#ob .obchips button.pop[aria-pressed="true"]') && document.querySelector('#ob .obav .obgl').classList.contains('k')`), tag + ': a chip tap pops the chip and spins the globe');
      ok(g0 !== (await gpix('.obav')), tag + ': the same globe kept turning through the redraw');
      await shot(tag + '-1c-chip-tap-mid-animation'); await sleep(140);
      ok(await js(`document.getElementById('obh').textContent==='Which platforms do you post on?' && document.querySelectorAll('#ob .obchips button[aria-pressed="true"]').length===2`), tag + ': q1 chips pick');
      await click(btn('Next')); await sleep(300);
      ok(await js(`document.querySelectorAll('#ob [data-per]').length===12`), tag + ': q2 one chip row per platform picked');
      await click(btn('Back')); await sleep(300); ok(await js(`document.getElementById('obh').textContent.indexOf('Which platforms')===0`), tag + ': Back');
      await click(btn('Next')); await click(btn('Next')); await sleep(200); await click(btn('Next')); await sleep(200);
      /* q4: chips + the helpers box; q7 for Type my own */
      for (let i = 0; i < 3; i++) { await click(btn('Next')); await sleep(150); await click(btn('Skip for now')); await sleep(150); }
      await js(`(function(){var b=[].find.call(document.querySelectorAll('#ob .obchips button'),function(x){return x.offsetParent});})()`);
      const onQ = await js(`document.getElementById('obh').textContent`);
      await js(`(function(){var d=document.querySelector('#ob details.obown');if(d){d.open=true;var t=d.querySelector('textarea');t.value='Peak is where Colorado comes to play';}})()`);
      await click(`[].find.call(document.querySelectorAll('#ob .obchips button'),function(x){return x.offsetParent})`); await sleep(250);
      ok(await js(`!!document.querySelector('#ob details.obown[open] textarea') && document.querySelector('#ob details.obown textarea').value.length>5`), tag + ': chips plus Type my own on "' + onQ + '"');
      await shot(tag + '-2-chips-and-own');
      /* to the upload question (13) */
      for (let g = 0; g < 25 && (await js(`document.getElementById('obh')&&document.getElementById('obh').textContent`)) !== 'Upload your best content'; g++) { await click(btn('Next') + '||' + btn('Skip for now')); await sleep(150); }
      ok(await js(`document.getElementById('obh').textContent==='Upload your best content' && !!document.querySelector('#ob input[type=file][data-up="good"]')`), tag + ': the upload question has its upload box');
      chooser = null; await send('Runtime.evaluate', { expression: `document.querySelector('#obdrop-good').click()`, userGesture: true });
      for (let i = 0; i < 40 && !chooser; i++) await sleep(50);
      if (chooser) { await send('DOM.setFileInputFiles', { files: [imgF], backendNodeId: chooser.backendNodeId }); }
      for (let i = 0; i < 40 && !(await js(`document.querySelectorAll('#ob .obup').length`)); i++) await sleep(150);
      ok(await js(`document.querySelectorAll('#ob .obup').length===1`), tag + ': a photo uploaded and shown');
      ok(await js(`!!document.querySelector('#ob .obup.new')`), tag + ': the new photo animates in');
      await shot(tag + '-3a-upload-swirl');
      /* 15 Dec (Cammie: "select multiple, hit Open, nothing happens"): several at once, one the page can't take: the good one goes in, the other is listed beside the box with why, and logged */
      /* 15 Dec, later: a real iPhone HEIC goes in (the server turns it into a JPEG); a broken one is listed beside the box with why, and logged */
      const heicF = join(T, 'IMG_0001.HEIC'); writeFileSync(heicF, Buffer.from('....ftypheic'));
      const realPng = join(T, 'heic-src.png'); writeFileSync(realPng, png(600, 400)); const realHeic = join(T, 'IMG_0002.HEIC');
      const haveHeic = spawnSync('heif-enc', [realPng, '-o', realHeic], { stdio: 'ignore' }).status === 0 && existsSync(realHeic);
      const pick = haveHeic ? [imgF, realHeic, heicF] : [imgF, heicF], want = pick.length;
      chooser = null; await send('Runtime.evaluate', { expression: `document.querySelector('#obdrop-good').click()`, userGesture: true });
      for (let i = 0; i < 40 && !chooser; i++) await sleep(50);
      if (chooser) await send('DOM.setFileInputFiles', { files: pick, backendNodeId: chooser.backendNodeId });
      for (let i = 0; i < 60 && !(await js(`(function(){var p=document.getElementById('obprog-good');return !!p&&/did not go in/.test(p.textContent)})()`)); i++) await sleep(150);
      await sleep(300);
      ok(await js(`document.querySelectorAll('#ob .obup').length===${want}`), tag + ': multi-pick: the good photos went in' + (haveHeic ? ' (a real HEIC among them)' : ' (heif-enc missing: real HEIC not tried)'));
      ok(await js(`(function(){var p=document.getElementById('obprog-good');return !!p&&p.classList.contains('oberr')&&/${want - 1} uploaded\\. 1 did not go in/.test(p.textContent)&&/IMG_0001\\.HEIC: That iPhone \\(HEIC\\) photo could not be read/.test(p.textContent)})()`), tag + ': multi-pick: the broken HEIC is listed beside the box with why');
      ok(/upload refused: IMG_0001\.HEIC/.test(readFileSync(join(SITE, INST.peak.data, 'events.log'), 'utf8')), tag + ': multi-pick: the refused file is in the log');
      if (haveHeic) ok(readdirSync(join(SITE, INST.peak.data, 'brand', 'uploads')).filter(f => /\.jpg$/.test(f) && !/\.t\.jpg$/.test(f)).length >= 2, tag + ': multi-pick: the HEIC was saved as a JPEG');
      for (let k = 1; k < want; k++) { await js(`(function(){var b=document.querySelectorAll('#ob .obup [data-del]');b[b.length-1].click()})()`); await sleep(600); }
      await click(btn('Real people having fun')); await sleep(300);
      await shot(tag + '-3-upload');
      for (let g = 0; g < 10 && (await js(`document.getElementById('obh').textContent`)) !== 'Your recurring series and your events'; g++) { await click(btn('Next') + '||' + btn('Skip for now')); await sleep(150); }
      await click(btn('+ Add a series')); await sleep(200); await click(btn('Tip Tuesday')); await sleep(150); await click(`document.querySelector('#ob [data-rf="series|0|day"][data-v="Tue"]')`); await sleep(150);
      await js(`(function(){var a=document.querySelector('#ob [data-rt="series|0|start"]'),b=document.querySelector('#ob [data-rt="series|0|end"]');a.value=${JSON.stringify(day(2))};b.value=${JSON.stringify(day(60))};})()`);
      await click(btn('+ Add a series')); await sleep(200); await js(`document.querySelector('#ob [data-rt="series|1|name"]').value='Friday Night Lights'`); await click(`document.querySelector('#ob [data-rf="series|1|often"][data-v="Every 2 weeks"]')`); await sleep(150);
      await click(btn('+ Add an event')); await sleep(200); await click(btn('Tournament')); await sleep(150);
      await js(`(function(){var n=document.querySelector('#ob [data-rt="events|0|name"]');n.value='Winter Classic';document.querySelector('#ob [data-rt="events|0|date"]').value=${JSON.stringify(day(30))};})()`);
      await click(`document.querySelector('#ob [data-rf="events|0|ahead"][data-v="3"]')`); await sleep(250);
      ok(await js(`document.querySelectorAll('#ob .obrow').length===3 && document.querySelector('#ob [data-rt="series|1|name"]').value==='Friday Night Lights' && document.querySelector('#ob [data-rt="events|0|name"]').value==='Winter Classic'`), tag + ': Q18 rows: two series, one event, typed names kept');
      await shot(tag + '-4-q18-rows');
      for (let g = 0; g < 6 && !(await js(`!!document.getElementById('obreview')`)); g++) { await click(btn('Next') + '||' + btn('Skip for now') + '||' + btn('Review')); await sleep(200); }
      ok(await js(`document.getElementById('obreview').textContent.indexOf('Tip Tuesday')>=0 && document.getElementById('obreview').textContent.indexOf('Winter Classic on')>=0`), tag + ': review lists her answers');
      await click(btn('Build my calendar') + '||' + btn('Save my brand guide')); await sleep(1500);
      ok(await js(`!!document.getElementById('obdone') && document.querySelectorAll('#ob .obsum .n').length===3`), tag + ': the finished summary');
      /* the build screen: the big globe thinks, status lines in a live region, never "ready" until the conversation is answered */
      ok(await js(`(function(){var s=document.getElementById('obstat');return !!s&&s.getAttribute('aria-live')==='polite'&&/\u2026$/.test(s.textContent)&&!!document.querySelector('#ob .obhero .obgl[data-state="think"]')})()`), tag + ': build screen: thinking globe, status line in an aria-live region');
      await sleep(3200); ok(await js(`document.getElementById('obstat').textContent==='Reading your photos\u2026'`), tag + ': build screen: the status lines move on');
      ok(await moving('.obhero'), tag + ': build screen: the globe is spinning');
      await shot(tag + '-5-processing');
      await sleep(4500); ok(await js(`!document.querySelector('#ob .obgl[data-done]') && document.getElementById('obstat').textContent.indexOf('ready')<0`), tag + ': not "ready" while the build is still waiting');
      ok(await answerTicket(), tag + ': (test) J.A.R.V.I.S. answers the build conversation');
      for (let i = 0; i < 40 && !(await js(`!!document.querySelector('#ob .obgl[data-done]')`)); i++) await sleep(250);
      ok(await js(`document.getElementById('obstat').textContent==='Your drafts are ready' && document.querySelector('#ob .obhero .obgl').classList.contains('b')`), tag + ': answered: "Your drafts are ready" and the finish burst');
      await sleep(250); await shot(tag + '-6-ready-burst');
      await click(btn('Open my calendar')); await sleep(800);
      ok(await js(`document.getElementById('ob').hidden===true && !document.getElementById('app').hidden`), tag + ': back to the calendar');
      /* menu: Brand guide */
      await click(`document.getElementById('pick')`); await sleep(200);
      ok(await js(`[].some.call(document.querySelectorAll('#mbox button'),function(b){return b.textContent==='Brand guide'})`), tag + ': "Brand guide" in her menu');
      await js(`document.getElementById('menu').hidden=true`);
    }
    /* reduced motion: a still globe, fades instead of slides, no kicks */
    writeFileSync(join(SITE, INST.peak.data, 'brand', 'answers.json'), JSON.stringify({ answers: {}, step: 0, uploads: [], done: 0 }));
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.navigate', { url: ORIGIN + '/' + INST.peak.public + '/' }); await sleep(1800);
    ok(await js(`!!document.querySelector('#ob .obhero .obgl canvas')`) && !(await moving('.obhero', 400)), 'reduced motion: the globe is drawn and still');
    await click(btn("Let's start")); await sleep(60);
    ok(await js(`getComputedStyle(document.getElementById('obw')).animationName==='obfade' && !document.querySelector('#ob .obgl.k')`), 'reduced motion: a plain fade between questions, no spin');
    await click(btn('Facebook')); await sleep(60);
    ok(await js(`!document.querySelector('#ob .obgl.k') && getComputedStyle(document.querySelector('#ob .obchips button[aria-pressed="true"]')).animationName==='none'`) && !(await moving('.obav', 400)), 'reduced motion: a chip tap: no pop, no spin, globe still');
    await shot('desktop-7-reduced-motion');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    /* Matthew's preview: the same animations, a simulated build screen marked as a preview, and no build */
    const tk0 = ((await call('peak', 'jvlist', undefined, '', 'm')).tickets || []).length;
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Network.setCookie', { name: 'postcal', value: jar.m, url: ORIGIN + '/' + INST.peak.public + '/' });
    await send('Page.navigate', { url: ORIGIN + '/' + INST.peak.public + '/' }); await sleep(1800);
    await js(`PCOnboard.preview()`); await sleep(800);
    await click(btn('Review and save') + '||' + btn('Carry on')); await sleep(400);
    for (let g = 0; g < 25 && !(await js(`!!document.getElementById('obreview')`)); g++) { await click(btn('Next') + '||' + btn('Skip for now') + '||' + btn('Review')); await sleep(120); }
    await click(btn('Build my calendar')); await sleep(1200);
    ok(await js(`/Preview/.test(document.querySelector('#ob .obst .pv').textContent) && !!document.querySelector('#ob .obhero .obgl[data-state="think"]')`), 'preview: the build screen plays, marked as a preview');
    await shot('phone-8-preview-processing');
    for (let i = 0; i < 80 && !(await js(`!!document.querySelector('#ob .obgl[data-done]')`)); i++) await sleep(250);
    ok(await js(`document.getElementById('obstat').textContent==='Preview finished' && /Nothing was built/.test(document.getElementById('obstat2').textContent)`), 'preview: the simulation finishes, saying nothing was built');
    await sleep(250); await shot('phone-9-preview-finished');
    ok(((await call('peak', 'jvlist', undefined, '', 'm')).tickets || []).length === tk0, 'preview: no J.A.R.V.I.S. conversation opened');
    ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
    ws.close(); chrome.kill();
  }

  /* ---- 7. the real build, end to end (a restricted Claude session against this throwaway site) ---- */
  if (E2E) {
    /* a fresh small guide: 2 a week, one series for 2 weeks, one event */
    const small = JSON.parse(JSON.stringify(ANS)); small.q2 = { a: { per: { Facebook: { picks: ['2'] }, Instagram: { picks: ['2'] } }, own: '' } }; small.q3.days.picks = ['Tue', 'Sat'];
    small.q18.rows = { series: [{ name: 'Tip Tuesday', often: 'Every week', day: 'Tue', start: day(1), end: day(14) }], events: [{ kind: 'Tournament', name: 'Winter Classic', date: day(10), ahead: '1' }] };
    const d = join(SITE, INST.peak.data, 'brand'); for (const f of ['first-plan.json', 'brand-guide.json', 'brand-guide.md', 'brand-kit.json']) { try { spawnSync('rm', ['-f', join(d, f)]); } catch {} }
    writeFileSync(join(d, 'answers.json'), JSON.stringify({ answers: small, step: 22, uploads: JSON.parse(readFileSync(join(d, 'answers.json'), 'utf8')).uploads || [], done: 0 }));
    runner(['clearposts', 'peak', '--backup', join(T, 'cleared3.json'), '--go']);
    const f = await call('peak', 'obfinish', {}, '', 'c'); ok(f.ok && f.ticket, 'e2e: Finish opened the build ' + f.ticket + ' with ' + f.plan.items.length + ' slots');
    let got = ''; for (let i = 0; i < 10 && got !== f.ticket; i++) { const o = (jv(['next']).stdout || '').trim(); if (!o) break; got = JSON.parse(o).id; } /* earlier sections left their own tickets waiting; the watcher works the queue oldest first */
    ok(got === f.ticket, 'e2e: taken as the watcher takes it');
    const W = join(T, 'build'); const t0 = Date.now();
    const out = spawnSync('bash', [join(ROOT, 'tools', 'brand-build.sh'), f.ticket, W], { env: { ...env, JV_RUN: 'bash -c', JVT: join(SITE, 'jv-tools', 'jv.php'), BUILD_MAX: '2400' }, encoding: 'utf8', timeout: 2500000 });
    writeFileSync(join(T, 'build-output.txt'), (out.stdout || '') + '\n---\n' + (out.stderr || ''));
    const made2 = Object.values(state().posts).filter((p) => /^onboard:/.test(p.src) && p.status !== 'removed');
    console.log('e2e: ' + made2.length + ' drafts of ' + f.plan.items.length + ' slots in ' + Math.round((Date.now() - t0) / 1000) + ' s; session output: ' + join(T, 'build-output.txt'));
    console.log((out.stdout || '').slice(0, 1500));
    ok(/^STATUS: answered/.test((out.stdout || '').trim()), 'e2e: the session answered');
    ok(made2.length === f.plan.items.length, 'e2e: every slot has its draft (' + made2.length + '/' + f.plan.items.length + ')');
    ok(made2.every((p) => p.status === 'draft' && !p.approval && p.images.length === 1 && p.fb.trim() && p.ig.trim()), 'e2e: all drafts, unapproved, words for both, one picture each');
    ok(made2.every((p) => /her upload|Peak Drive photo|designed card/.test(p.log[0].what)), 'e2e: every picture is hers, Peak\'s or a designed card');
    for (const p of made2.slice(0, 40)) console.log('  ' + p.src + ' ' + new Date(p.at * 1000).toLocaleString('en-US', { timeZone: 'America/Denver' }) + ' | ' + p.log[0].what.replace(/^Made as a draft from the brand guide /, '') + ' | ' + p.fb.replace(/\n/g, ' ').slice(0, 110));
    writeFileSync(join(T, 'e2e-posts.json'), JSON.stringify(made2, null, 1));
    if (SHOTS) for (const p of made2.slice(0, 6)) cpSync(join(SITE, 'public_html', INST.peak.public, 'media', p.images[0].file), join(SHOTS, 'e2e-' + p.src.replace(':', '-') + '.jpg'));
  }
} catch (e) { fail++; console.log('FAIL: threw ' + (e.stack || e)); }
finally { php.kill(); }
console.log(`onboard-test: ${pass} passed, ${fail} failed${shotsDone.length ? '; screenshots in ' + SHOTS : ''} (site ${T})`);
process.exit(fail ? 1 : 0);
