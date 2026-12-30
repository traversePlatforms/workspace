#!/usr/bin/env node
/* Peak's newsletter sender, Paste HTML and the picture library (16 Dec 2026, Matthew: "yes build the newsletter sender for peak. Also add the
 * ability for her to add html as an option"; "Is there a way that would allow us to have images hosted within our app"; "let cammie approve
 * peak newsletters herself").
 * One throwaway copy of the server's layout: every company's Posts (page, api/cal.php, post-calendar-tools/), and Outbox with its automations
 * (public_html/outbox-092b0f/ + auto/, the Peak workspace seeded, made-up people only). Sending uses Outbox's FAKE sender (a file this test
 * reads): nothing leaves this computer and no real address is used.
 *   node traverse/post-calendar/test/peak-newsletter-test.mjs [screenshot-folder] */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, createHash, randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'); const REPO = join(ROOT, '..', '..'); const SHOTS = process.argv[2] || '';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } return !!c; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
const crc = (b) => { let x = 0xffffffff; for (const v of b) x = crcT[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(w, h, shade = 90, text = '') {
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.alloc(1 + w * 3, shade); row[0] = 0; const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), ...(text ? [chunk('tEXt', Buffer.from('Comment\0' + text))] : []), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/* a JPEG with an EXIF block that names a GPS position */
function jpegWithGps() {
  const r = spawnSync('php', ['-r', '$i=imagecreatetruecolor(400,300); imagefill($i,0,0,imagecolorallocate($i,30,90,160)); ob_start(); imagejpeg($i,null,90); echo base64_encode(ob_get_clean());'], { encoding: 'utf8' });
  const j = Buffer.from(r.stdout, 'base64'); const exif = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from('GPSLatitude 38.9 GPSLongitude -104.8 SECRET-PLACE')]);
  const len = Buffer.alloc(2); len.writeUInt16BE(exif.length + 2);
  return Buffer.concat([j.subarray(0, 2), Buffer.from([0xff, 0xe1]), len, exif, j.subarray(2)]);
}

/* ---- the site ---- */
const INST = JSON.parse(spawnSync('php', ['-r', "define('PC',1); echo json_encode(require $argv[1]);", join(ROOT, 'server', 'instances.php')], { encoding: 'utf8' }).stdout);
ok(INST.peak.newsletter && INST.peak.newsletter.html === true && /outbox-092b0f\/auto\/posts-nl\.php$/.test(INST.peak.newsletter.api) && JSON.stringify(INST.peak.newsletter.approvers) === '["Cammie","Tyler"]', 'Peak\'s calendar: newsletter sender = Outbox\'s Peak workspace, Paste HTML on, Cammie and Tyler may approve');
ok(INST.sixfold.newsletter && !INST.sixfold.newsletter.html && !INST.sixfold.newsletter.approvers, 'Sixfold\'s calendar: its own sender, no Paste HTML, Matthew only');
const T = mkdtempSync(join(tmpdir(), 'pknl-')); const SITE = join(T, 'site'); const now = Math.floor(Date.now() / 1000);
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(REPO, 'shared', 'jv-chat', 'jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
const pch = (c) => createHash('sha256').update('postcal|' + c).digest('hex');
const CODES = { matthew: '11111111', viewer: '33333333', drafter: '44444444', editor: '55555555', check: '66666666', other: '77777777', jen: '88888888' };
for (const [co, v] of Object.entries(INST)) {
  const P = join(SITE, 'public_html', v.public); mkdirSync(join(P, 'media'), { recursive: true });
  cpSync(join(ROOT, 'app', 'api'), join(P, 'api'), { recursive: true }); for (const f of ['index.html', 'manifest.json', 'sw.js', 'icon-192.png', 'apple-touch-icon.png']) cpSync(join(ROOT, 'app', f), join(P, f));
  cpSync(join(REPO, 'shared', 'jv-chat', 'jv-chat.js'), join(P, 'jv-chat.js'));
  const D = join(SITE, v.data); mkdirSync(join(D, 'private'), { recursive: true });
  const acc = { [pch(CODES.matthew)]: { name: 'Matthew Sharpe', role: 'admin', at: now }, [pch(CODES.editor)]: { name: 'Claude drafts', role: 'editor', at: now }, [pch(CODES.check)]: { name: 'Claude Check', role: 'admin', at: now }, [pch(CODES.other)]: { name: 'Someone Else', role: 'admin', at: now } };
  if (co === 'peak') Object.assign(acc, { [pch(CODES.viewer)]: { name: 'Tyler Test', role: 'viewer', clients: ['peak'], at: now }, [pch(CODES.drafter)]: { name: 'Bria Test', role: 'drafter', clients: ['peak'], at: now } });
  if (co === 'sixfold') Object.assign(acc, { [pch(CODES.jen)]: { name: 'Jen Test', role: 'client', clients: ['sixfold'], at: now } });
  writeFileSync(join(D, 'accounts.json'), JSON.stringify({ codes: acc }));
  writeFileSync(join(D, 'state.json'), JSON.stringify({ clients: { [co]: { id: co, name: co === 'peak' ? 'Peak Pickleball' : co, color: '#123456', page_id: 'pg-' + co, page_name: co, ig_id: '', ig_user: '', conn: 'pipeline', slots: [], rules: '', archived: false, created: { by: 't', at: now } } }, posts: {} }));
}
/* Sixfold's field app (its newsletter sender) so Sixfold's calendar has a sender too */
mkdirSync(join(SITE, 'public_html', 'api'), { recursive: true });
for (const f of readdirSync(join(REPO, 'traverse', 'app', 'api'))) if (f.endsWith('.php')) cpSync(join(REPO, 'traverse', 'app', 'api', f), join(SITE, 'public_html', 'api', f));
/* Outbox + automations, the Peak workspace with made-up people */
const OB = join(SITE, 'public_html', 'outbox-092b0f');
cpSync(join(REPO, 'assistant', 'outbox', 'public'), OB, { recursive: true }); cpSync(join(REPO, 'assistant', 'outbox', 'auto', 'public'), join(OB, 'auto'), { recursive: true });
const OAD = join(T, 'outbox-auto-data'), FAKE = join(T, 'fake-sends.jsonl'), PEAKSTATE = join(SITE, INST.peak.data, 'state.json');
const oaEnv = { OA_DATA: OAD, OA_POSTS_STATE: PEAKSTATE, OA_FAKE_SENDER: FAKE, OA_FAST: '1', HOME: T };
const init = spawnSync('php', [join(OB, 'auto', 'cli.php'), 'init'], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
ok(init.status === 0 && existsSync(join(OAD, 'ws', 'peak', 'workspace.json')), 'Outbox automations set up with the Peak workspace' + (init.status ? ': ' + init.stderr : ''));
const wsFile = join(OAD, 'ws', 'peak', 'workspace.json');
const setWs = (fn) => { const W = JSON.parse(readFileSync(wsFile, 'utf8')); fn(W); writeFileSync(wsFile, JSON.stringify(W)); };
setWs((W) => { W.on = true; W.sending = { ...(W.sending || {}), adapter: 'ses', fromName: 'Peak Pickleball', fromEmail: '', domain: 'email.peakpickleball.us', on: false }; });
const person = (id, email, x = {}) => ({ id, email, first_name: 'P' + id, email_ok: true, unsubscribed: false, tags: [], plan: { name: '', paid: false }, created: '2025-01-01', checkins: [], bookings: [], jobs: [], seen: now, ...x });
const PEOPLE = [person('1', 'a1@example.com'), person('2', 'a2@example.com'), person('3', 'a3@example.com'), person('4', 'a4@example.com'), person('5', 'A1@example.com'),
  person('6', 'unsub@example.com', { unsubscribed: true }), person('7', 'nocons@example.com', { email_ok: false }), person('8', 'staff@example.com', { tags: ['staff'] }),
  person('9', 'sup@example.com'), person('10', '')];
writeFileSync(join(OAD, 'ws', 'peak', 'people.json'), JSON.stringify({ people: PEOPLE, compare: [], at: now, source: 'courtreserve' }));
writeFileSync(join(OAD, 'ws', 'peak', 'suppress.json'), JSON.stringify({ ids: {}, emails: { [createHash('sha256').update('sup@example.com').digest('hex')]: { why: 'Patch opt-out', src: 'test', at: now } }, phones: {}, smsIds: {} }));
const EXPECT = ['1', '2', '3', '4'];   /* 5 shares 1's address; 6-10 are out */
/* the Peak desk (handoff key, people) */
const DESK = join(T, 'peak-desk-data'); mkdirSync(DESK);
writeFileSync(join(DESK, 'accounts.json'), JSON.stringify({ codes: { a: { name: 'Cammie', role: 'staff', apps: ['posts:full'] }, b: { name: 'Tyler', role: 'staff', apps: ['posts:view'] }, c: { name: 'Bria', role: 'staff', apps: ['posts:draft'] } } }));
writeFileSync(join(DESK, 'home-apps.json'), JSON.stringify({ apps: { posts: { on: true } } }));
mkdirSync(join(SITE, 'peak-handoff')); const KEY = randomBytes(40).toString('hex'); writeFileSync(join(SITE, 'peak-handoff', 'handoff.key'), KEY);
const handoff = (name, level) => { const p = Buffer.from(JSON.stringify({ v: 1, app: 'posts', name, scope: 'peak', level, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, n: randomBytes(16).toString('hex') })).toString('base64url'); return p + '.' + createHmac('sha256', KEY).update('peak-handoff|' + p).digest('base64url'); };
/* the cloud computer's read-only Drive copy (made-up pictures): files/<id>.jpg|png, thumbs/<id>.jpg, index.json */
const DRIVE = join(T, 'peak-design-drive'); mkdirSync(join(DRIVE, 'files'), { recursive: true }); mkdirSync(join(DRIVE, 'thumbs'));
for (const [id, sh] of [['aaaaaaaaaaaaaaa1', 40], ['aaaaaaaaaaaaaaa2', 80], ['aaaaaaaaaaaaaaa3', 120], ['aaaaaaaaaaaaaaa4', 160]]) { writeFileSync(join(DRIVE, 'files', id + '.png'), png(60, 40, sh)); writeFileSync(join(DRIVE, 'thumbs', id + '.jpg'), png(30, 20, sh)); }
writeFileSync(join(DRIVE, 'index.json'), JSON.stringify({ at: Math.floor(Date.now() / 1000), source: 'test', photos: [
  { id: 'aaaaaaaaaaaaaaa1', name: 'sponsor-drive.png', folder: 'Sponsors', w: 60, h: 40, ext: 'png', mtime: '2026-12-01 10:00:00' },
  { id: 'aaaaaaaaaaaaaaa2', name: 'cup-photo.webp', folder: 'Events /Christmas Cup', w: 60, h: 40, ext: 'png', mtime: '2026-12-02 10:00:00' },
  { id: 'aaaaaaaaaaaaaaa3', name: 'flyer-art.pdf', folder: 'Events /Christmas Cup', w: 60, h: 40, ext: 'png', mtime: '2026-12-03 10:00:00' },
  { id: 'aaaaaaaaaaaaaaa4', name: 'root.jpg', folder: '', w: 60, h: 40, ext: 'png', mtime: '2026-12-04 10:00:00' }], skipped: {} }));
const FETCHDIR = join(T, 'elsewhere'); mkdirSync(FETCHDIR); writeFileSync(join(FETCHDIR, '671730_LogoFitWhite.png'), png(240, 80, 200));

const port = 24000 + Math.floor(Math.random() * 2000); const ORIGIN = 'http://127.0.0.1:' + port;
const env = { ...process.env, ...oaEnv, PC_SITE: SITE, PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/', PC_NL_FETCH_DIR: FETCHDIR, PC_NL_DRIVE_DIR: DRIVE, OWNER_SIGNIN: join(REPO, 'shared', 'owner-signin', 'owner.php'), OWNER_PEAK_DESK_DATA: DESK, OWNER_JV_DATA: join(T, 'nojv'), TRAV_MAIL_MOCK: join(T, 'mail.jsonl') };
delete env.PC_PUBLIC; delete env.PC_DATA; delete env.PC_INSTANCE; delete env.PC_COMPANY;
const php = spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const peakState = () => JSON.parse(readFileSync(PEAKSTATE, 'utf8'));
const fakes = () => existsSync(FAKE) ? readFileSync(FAKE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Peak Pickleball Biweekly Newsletter</title>
<link rel="stylesheet" href="https://evil.example/x.css"><script src="https://evil.example/x.js"></script>
<style>
body{margin:0;padding:0;background:#eef1f4;color:#231f20;font-family:Arial,Helvetica,sans-serif}
.pad{padding:30px 40px}
.button{display:inline-block;background:#23c5e2;color:#231f20!important;text-decoration:none;padding:14px 22px}
.bad{background:url(https://evil.example/track.gif)}
@import url(https://evil.example/more.css);
@media(max-width:620px){.pad{padding:24px 19px!important}.sponsor-cell{display:inline-block!important;width:48%!important}}
</style></head>
<body>
<center><table role="presentation" width="100%" bgcolor="#eef1f4"><tr><td align="center">
<table role="presentation" class="wrap" width="700"><tr><td class="pad">
<img src="https://s.citygro.com/edn/public/671730_LogoFitWhite.png" alt="Peak logo" width="200">
<h1>Holiday Cheer &amp; New Year Plans</h1>
<p>Holiday hours, our <b>New Year's Eve</b> celebration and 10% off lessons.</p>
<a class="button" href="https://www.peakpickleball.us/pickleball-lessons/" onclick="steal()">Book a lesson</a>
<img src="assets/christmas-cup-division-12.jpg" alt="Division 12 winners">
<img src="assets/sponsor-salus.jpg" alt="Salus">
<img src='assets/peak-slogan.png' alt="Learn. Play. Connect. Belong.">
<form action="https://evil.example/f"><input name="x"></form>
<iframe src="https://evil.example/frame"></iframe>
<script>alert(1)</script>
</td></tr></table></td></tr></table></center>
</body></html>`;

try {
  for (let i = 0; i < 60; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
  const jar = {};
  const call = async (who, action, body, q = '', co = 'peak', hdr = {}) => {
    const o = { headers: { cookie: jar[who] ? 'postcal=' + jar[who] : '', ...hdr }, redirect: 'manual' };
    if (body instanceof FormData) { o.method = 'POST'; o.headers['X-PC'] = '1'; o.body = body; }
    else if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; o.body = JSON.stringify(body); }
    const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=' + action + q, o);
    const sc = r.headers.get('set-cookie'); if (sc && /postcal=([a-f0-9]+)/.test(sc)) jar[who] = /postcal=([a-f0-9]+)/.exec(sc)[1];
    const txt = await r.text(); let j = {}; try { j = JSON.parse(txt); } catch { j = { raw: txt.slice(0, 600) }; } j._status = r.status; return j;
  };
  for (const w of ['matthew', 'viewer', 'drafter', 'editor', 'check', 'other']) ok((await call(w, 'signin', { code: CODES[w] })).ok, w + ' signs in to Peak\'s Posts');
  const home = async (who, name, level) => { const r = await fetch(ORIGIN + '/' + INST.peak.public + '/api/cal.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff(name, level) }), redirect: 'manual' }); jar[who] = (/postcal=([a-f0-9]+)/.exec(r.headers.get('set-cookie') || '') || [])[1]; return r.status === 303 && !!jar[who]; };
  ok(await home('cammie', 'Cammie', 'full'), 'Cammie from the Peak home screen (full) gets a session');
  ok(await home('tyler', 'Tyler', 'view'), 'Tyler from the Peak home screen (view) gets a session');
  ok(await home('bria', 'Bria', 'draft'), 'Bria from the Peak home screen (draft) gets a session');
  ok((await call('cammie', 'me')).nlApprove === true && (await call('matthew', 'me')).nlApprove === true, 'Cammie and Matthew are newsletter approvers on Peak');
  for (const w of ['tyler', 'bria', 'viewer', 'drafter', 'editor', 'check', 'other']) ok((await call(w, 'me')).nlApprove === false, w + ' is not a newsletter approver');
  const d = await call('cammie', 'data', undefined, '&client=peak'); const cnl = d.clients && d.clients[0].nl;
  ok(cnl && cnl.connected && cnl.html === true && /opted in to marketing email/.test(cnl.list) && /Never sponsor or expo leads/.test(cnl.list), 'Peak\'s client: sender connected, Paste HTML offered, the list says marketing consent only, never desk leads');

  /* ---- Cammie writes one in HTML ---- */
  let r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NP = r.id || r.dup; ok(!!NP, 'Cammie makes a newsletter');
  const day = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date(Date.now() + n * 86400e3));
  r = await call('cammie', 'edit', { id: NP, subject: 'Holiday Cheer & New Year Plans!', pre: 'Holiday hours and 10% off lessons', body: HTML, mode: 'html', date: day(3), time: '09:00' });
  ok(r.ok && peakState().posts[NP].nl.mode === 'html' && peakState().posts[NP].nl.body === HTML.trim(), 'saved in Paste HTML mode, her HTML kept exactly' + (r.ok ? '' : ': ' + r.error));
  ok(r.post.problems.some((x) => /3 pictures still need uploading: christmas-cup-division-12\.jpg, sponsor-salus\.jpg, peak-slogan\.png/.test(x)), 'approval waits: "3 pictures still need uploading" with their names');
  /* the preview, drawn by Outbox */
  let pv = await call('cammie', 'nlpreview', undefined, '&id=' + NP);
  ok(pv.ok && pv.connected && pv.recipients === 4, 'preview: goes to 4 people now (opted in, less unsubscribed, suppressed, no consent, staff, no address, one per address)' + (pv.ok ? ' got ' + pv.recipients : ': ' + pv.error));
  ok(pv.left && pv.left['on the do-not-contact list'] === 1 && pv.left['not opted in to marketing email'] === 1 && pv.left['same address as another account (one email each)'] === 1, 'preview: who is left out, by reason');
  /* the always-include list (Matthew 16 Dec: "yes add the staff and the 5 people. They should always recieve a newsletter") */
  writeFileSync(join(OAD, 'ws', 'peak', 'always-include.json'), JSON.stringify({ people: [
    { email: 'A1@example.com', name: 'Already In' }, { email: 'staff@example.com', name: 'Staff Person' }, { email: 'sup@example.com', name: 'Suppressed Person' },
    { email: 'unsub@example.com', name: 'Unsubscribed Person' }, { email: 'new.person@example.com', name: 'New Person' }, { email: 'NEW.person@example.com', name: 'Twice' }] }));
  pv = await call('cammie', 'nlpreview', undefined, '&id=' + NP);
  ok(pv.recipients === 6 && pv.always && pv.always.listed === 5 && pv.always.added === 2 && pv.always.already === 1 && pv.always.held === 2, 'always-include: staff and a new person added (6 now), one already in, the suppressed and the unsubscribed held off ' + JSON.stringify([pv.recipients, pv.always]));
  { const ai = spawnSync('php', ['-r', 'require $argv[1]; $W = oaWs("peak"); $a = oaPnlAudience($W, true); echo json_encode(["held" => $a["held"], "extra" => array_keys($a["extra"]), "n" => count($a["ids"])]);', join(OB, 'auto', 'posts-nl.php')], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' }); const aj = JSON.parse(ai.stdout || '{}');
    ok(aj.n === 6 && aj.extra.length === 1 && /^ai-[0-9a-f]{16}$/.test(aj.extra[0]) && aj.held && aj.held['Suppressed Person'] && aj.held['Unsubscribed Person'] === 'unsubscribed at CourtReserve', 'held off by name with the reason; a person not in CourtReserve gets an ai- id ' + ai.stdout + ai.stderr); }
  ok(pv.ready === false && pv.blockers.some((x) => /Newsletter sending is off for this workspace/.test(x)), 'preview: the sender is off (Matthew\'s switch), and says so');
  const H = pv.html || '';
  ok(/<style>[^<]*\.pad\{padding:30px 40px\}/.test(H) && /@media\(max-width:620px\)/.test(H) && /class="pad"/.test(H) && /bgcolor="#eef1f4"/.test(H), 'her <style> block, classes, tables and colours are kept');
  ok(!/<script|onclick|<iframe|<form|<input|evil\.example\/x\.css|@import|url\(/i.test(H), 'scripts, onclick, iframe, form, external CSS/JS, @import and url() are gone');
  ok(/Holiday Cheer &amp; New Year Plans/.test(H) && /New Year's Eve|New Year&#039;s Eve/.test(H) && /href="https:\/\/www\.peakpickleball\.us\/pickleball-lessons\/"/.test(H), 'her words and links are there');
  ok(/1730 Briargate Blvd, Colorado Springs, CO 80920/.test(H) && /auto\/u\.php\?t=/.test(H) && /Unsubscribe<\/a>/.test(H), 'the sender adds the footer: Peak\'s postal address and the unsubscribe link');
  ok(/display:none[^>]*>Holiday hours and 10% off lessons/.test(H) && /<title>Holiday Cheer &amp; New Year Plans!<\/title>/.test(H), 'the preheader and the subject are the sender\'s');
  ok(!/assets\/sponsor-salus/.test(H) && pv.notes.some((x) => /3 pictures with no web address/.test(x)), 'pictures with no web address are left out and the preview says so');
  ok(pv.missing.length === 3 && pv.elsewhere.length === 1 && /s\.citygro\.com/.test(pv.elsewhere[0]), 'the preview lists the 3 missing pictures and the 1 on another site ' + JSON.stringify([pv.missing, pv.elsewhere]));
  ok(/Book a lesson: https:\/\/www\.peakpickleball\.us/.test(pv.text) && /Unsubscribe: /.test(pv.text), 'a plain-text copy goes with it');

  /* ---- the picture library ---- */
  const up = async (who, name, bytes, post) => { const fd = new FormData(); fd.append('file', new Blob([bytes]), name); if (post) fd.append('post', post); return call(who, 'nlimgup', fd); };
  r = await up('cammie', 'sponsor-salus.jpg', jpegWithGps(), NP);
  ok(r.ok && /\/media\/nl-[0-9a-f]{24}\.jpg$/.test(r.image.url) && r.image.name === 'sponsor-salus.jpg', 'Cammie uploads a picture: kept on our server under a new name');
  const media = join(SITE, 'public_html', INST.peak.public, 'media');
  const jf = readdirSync(media).find((f) => f.endsWith('.jpg')); ok(jf && !readFileSync(join(media, jf)).includes('SECRET-PLACE') && !readFileSync(join(media, jf)).includes('Exif'), 'the JPEG\'s EXIF/GPS is stripped');
  ok(r.post && peakState().posts[NP].nl.body.includes(r.image.url) && !peakState().posts[NP].nl.body.includes('assets/sponsor-salus.jpg') && /Picture uploaded/.test(JSON.stringify(peakState().posts[NP].log)), 'its matching src (assets/sponsor-salus.jpg) switched to our address at once');
  r = await up('cammie', 'peak-slogan.png', png(330, 60, 40, 'GPS 38.9,-104.8 by Cammie phone'));
  const pf = readdirSync(media).find((f) => f.endsWith('.png')); ok(r.ok && pf && !readFileSync(join(media, pf)).includes('GPS 38.9'), 'a PNG\'s text chunk (metadata) is stripped');
  r = await up('cammie', 'Peak-Slogan.PNG', png(330, 60, 40, 'GPS 38.9,-104.8 by Cammie phone'));
  ok(r.ok && r.image.same === true && readdirSync(media).filter((f) => f.endsWith('.png')).length === 1, 'the same picture again: no second file');
  ok((await up('cammie', 'x.gif', Buffer.from('GIF89a......'))).error && (await up('cammie', 'big.jpg', Buffer.alloc(6 * 1024 * 1024, 1))).error, 'GIF and over 5 MB refused');
  ok((await up('tyler', 'a.png', png(10, 10)))._status === 403 && (await up('viewer', 'a.png', png(10, 10)))._status === 403 && (await up('check', 'a.png', png(10, 10)))._status === 403, 'view-only sign-ins and Claude Check cannot upload');
  let lib = await call('tyler', 'nlimages'); ok(lib.ok && lib.images.length === 2 && lib.images.every((x) => !x.file && !x.md5), 'anyone signed in sees the library (no file names or hashes)');
  /* saving matches too: re-save the HTML with the relative slogan path */
  r = await call('cammie', 'edit', { id: NP, body: peakState().posts[NP].nl.body, mode: 'html' });
  ok(!peakState().posts[NP].nl.body.includes("'assets/peak-slogan.png'") && peakState().posts[NP].nl.body.includes(lib.images.find((x) => x.name === 'peak-slogan.png').url), 'Save swaps pictures already in the library too (single-quoted src)');
  ok(r.post.problems.some((x) => /1 picture still needs uploading: christmas-cup-division-12\.jpg/.test(x)), 'now "1 picture still needs uploading"');
  r = await up('bria', 'christmas-cup-division-12.jpg', png(600, 400, 150), NP); ok(r.ok, 'Bria (draft level) can add pictures too');
  /* keep a copy of a picture on another site (Patch's host ends with Patch) */
  r = await call('cammie', 'nlimgfetch', { url: 'https://s.citygro.com/edn/public/671730_LogoFitWhite.png', post: NP });
  ok(r.ok && r.image.name === '671730_logofitwhite.png' && !peakState().posts[NP].nl.body.includes('s.citygro.com'), 'Keep a copy here: the picture on Patch\'s host is copied to ours and swapped in');
  ok((await call('cammie', 'nlimgfetch', { url: 'http://s.citygro.com/a.png' })).error && (await call('cammie', 'nlimgfetch', { url: 'https://127.0.0.1/a.png' })).error, 'only https addresses are copied');
  pv = await call('cammie', 'nlpreview', undefined, '&id=' + NP);
  ok(pv.ok && pv.missing.length === 0 && pv.elsewhere.length === 0 && (pv.html.match(/\/media\/nl-[0-9a-f]{24}\.(jpg|png)/g) || []).length === 4, 'every picture now comes from our server ' + JSON.stringify([pv.missing, pv.elsewhere, (pv.html||'').match(/src="[^"]*"/g)]));
  ok(!(await call('cammie', 'nlpreview', undefined, '&id=' + NP)).notes.some((x) => /picture/.test(x)), 'no picture left out now');

  /* ---- who may approve ---- */
  let p = peakState().posts[NP]; ok(p.status === 'draft', 'still a draft');
  const fp = () => peakState() && (async () => (await call('matthew', 'nlpreview', undefined, '&id=' + NP)).fingerprint)();
  r = await call('cammie', 'approve', { id: NP, fingerprint: await fp(), seen: await fp() });
  ok(r._status === 409 && /sender is not on yet/.test(r.error) && peakState().posts[NP].status === 'draft', 'with Peak\'s sender off, nothing can be approved (Cammie)');
  r = await call('matthew', 'approve', { id: NP, fingerprint: await fp(), seen: await fp() });
  ok(r._status === 409 && /sender is not on yet/.test(r.error), 'nor by Matthew');
  setWs((W) => { W.sending.nlOn = true; W.sending.nlOnBy = 'Matthew Sharpe'; W.sending.fromEmail = 'newsletter@email.peakpickleball.us'; W.sending.replyTo = 'cammie@example.com'; });   /* the newsletter switch only; the automations' switch stays off */   /* the test's fake sender stands in for SES */
  pv = await call('cammie', 'nlpreview', undefined, '&id=' + NP); ok(pv.ready === true && pv.from === 'newsletter@email.peakpickleball.us' && pv.replyTo === 'cammie@example.com', 'with the switch on (test only), the sender is ready');
  for (const w of ['tyler', 'bria', 'viewer', 'drafter', 'editor', 'check', 'other']) { const x = await call(w, 'approve', { id: NP, fingerprint: pv.fingerprint, seen: pv.fingerprint }); ok(x._status === 403 && peakState().posts[NP].status === 'draft', w + ' cannot approve a Peak newsletter (' + x._status + ')'); }
  { const x = await call('matthew', 'approve', { id: NP, fingerprint: pv.fingerprint, seen: pv.fingerprint }, '', 'peak', { 'X-View-As': 'Cammie' }); ok(x._status >= 400 && peakState().posts[NP].status === 'draft', 'Matthew looking through Cammie\'s eyes cannot approve (' + x._status + ')'); }
  r = await call('cammie', 'approve', { id: NP, fingerprint: pv.fingerprint });
  ok(r._status === 409 && /Open the newsletter's preview/.test(r.error), 'Cammie must have looked at the current preview first');
  r = await call('cammie', 'approve', { id: NP, fingerprint: pv.fingerprint, seen: pv.fingerprint });
  ok(r.ok && peakState().posts[NP].status === 'approved' && peakState().posts[NP].approval.by === 'Cammie', 'Cammie approves; the approval names her');
  r = await call('cammie', 'unapprove', { id: NP }); ok(r.ok && peakState().posts[NP].status === 'draft', 'Cammie can unapprove');
  r = await call('cammie', 'approve', { id: NP, fingerprint: pv.fingerprint, seen: pv.fingerprint }); ok(r.ok, 'approved again');
  r = await call('cammie', 'edit', { id: NP, subject: 'Holiday Cheer & New Year Plans!!' }); ok(r.ok && peakState().posts[NP].status === 'draft', 'a change drops the approval');
  r = await call('cammie', 'edit', { id: NP, mode: 'markup' }); ok(peakState().posts[NP].status === 'draft' && r.post.fingerprint !== pv.fingerprint, 'switching the mode changes the fingerprint');
  await call('cammie', 'edit', { id: NP, mode: 'html', subject: 'Holiday Cheer & New Year Plans!' });
  pv = await call('matthew', 'nlpreview', undefined, '&id=' + NP);
  r = await call('matthew', 'approve', { id: NP, fingerprint: pv.fingerprint, seen: pv.fingerprint }); ok(r.ok && peakState().posts[NP].approval.by === 'Matthew Sharpe', 'Matthew approves too');
  /* the library: a picture in an approved newsletter stays */
  lib = await call('cammie', 'nlimages'); const used = lib.images.find((x) => x.name === 'sponsor-salus.jpg');
  ok(used.uses.length === 1 && used.uses[0].holds, 'the library knows which newsletters use a picture');
  r = await call('cammie', 'nlimgdel', { image: used.id }); ok(r._status === 409 && /approved, scheduled or sent/.test(r.error), 'a picture in an approved newsletter cannot be deleted');
  r = await up('cammie', 'spare.png', png(50, 50, 10)); const spare = r.image;
  r = await call('cammie', 'nlimgdel', { image: spare.id }); ok(r.ok && !(await call('cammie', 'nlimages')).images.some((x) => x.id === spare.id) && readdirSync(media).length === 4, readdirSync(media).join() + ' an unused picture can be deleted (its file goes)');
  ok((await call('tyler', 'nlimgdel', { image: used.id }))._status === 403, 'a viewer cannot delete');

  /* ---- Sixfold stays as it was ---- */
  jar.jen = null; ok((await call('jen', 'signin', { code: CODES.jen }, '', 'sixfold')).ok, 'Jen signs in to Sixfold\'s Posts');
  jar.ms = null; await call('ms', 'signin', { code: CODES.matthew }, '', 'sixfold');
  ok((await call('jen', 'me', undefined, '', 'sixfold')).nlApprove === false && (await call('ms', 'me', undefined, '', 'sixfold')).nlApprove === true, 'Sixfold: Jen is not a newsletter approver, Matthew is');
  const sd = await call('ms', 'data', undefined, '&client=sixfold', 'sixfold'); ok(sd.clients[0].nl.connected && !sd.clients[0].nl.html, 'Sixfold: sender connected, no Paste HTML');
  r = await call('ms', 'create', { client: 'sixfold', type: 'newsletter', unscheduled: true }, '', 'sixfold'); const SP = r.id;
  r = await call('ms', 'edit', { id: SP, subject: 's', body: '<p>x</p>', mode: 'html' }, '', 'sixfold'); ok(!r.ok && /does not take pasted HTML/.test(r.error), 'Sixfold refuses Paste HTML');

  /* ---- at its time: the runner hands it to Outbox, which sends to the 4 (the fake sender), once only ---- */
  const at = peakState().posts[NP].at;
  const run = (t) => spawnSync('php', [join(SITE, 'post-calendar-tools', 'runner.php')], { env: { ...env, PC_INSTANCE: 'peak', PC_NOW: String(t) }, encoding: 'utf8' });
  let rr = run(at + 30);
  p = peakState().posts[NP];
  ok(['publishing', 'published'].includes(p.status), 'the runner hands it over (' + p.status + ')' + (p.error ? ': ' + p.error : ''));
  rr = run(at + 330); p = peakState().posts[NP];
  const F = fakes();
  ok(p.status === 'published' && p.done.email.ok === 6 && p.done.email.bad === 0, 'published with the counts: 6 emailed' + (p.done && p.done.email ? '' : ' (' + p.status + ' ' + (p.error || '') + ')'));
  ok(F.length === 6 && F.map((x) => x.to).sort().join() === 'a1@example.com,a2@example.com,a3@example.com,a4@example.com,new.person@example.com,staff@example.com', 'exactly the 4 opted-in addresses plus the 2 always-include people got it, one each; nobody suppressed');
  ok(F.every((x) => /^<https?:\/\/[^>]+\/auto\/u\.php\?t=/.test(x.headers['List-Unsubscribe']) && x.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click' && /newsletter@email\.peakpickleball\.us/.test(x.headers.From) && x.headers['Reply-To'] === 'cammie@example.com' && !/mailto:/.test(x.headers['List-Unsubscribe'])), 'each with List-Unsubscribe (one-click) and the From on Peak\'s sending domain');
  rr = run(at + 630); ok(fakes().length === 6, 'nobody twice');
  ok(!existsSync(join(OAD, 'ws', 'peak', 'posts-nl', 'n' + NP.slice(1) + '-sent.jsonl')) || !readFileSync(join(OAD, 'ws', 'peak', 'posts-nl', 'n' + NP.slice(1) + '-sent.jsonl'), 'utf8').includes('@'), 'the sent log keeps person ids, never addresses');
  /* a newsletter approved by someone else (state edited by hand) is refused by the runner and by Outbox */
  r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NP2 = r.id;
  const e2 = await call('cammie', 'edit', { id: NP2, subject: 'Second', body: '# Hello\n\nA short one.', date: day(4), time: '10:00' });
  const s2 = JSON.parse(readFileSync(PEAKSTATE, 'utf8')); const q2 = s2.posts[NP2]; q2.status = 'approved'; q2.approval = { by: 'Bria', at: now, hash: e2.post.fingerprint }; writeFileSync(PEAKSTATE, JSON.stringify(s2));
  run(q2.at + 30); ok(peakState().posts[NP2].status === 'failed' && fakes().length === 6, 'approved by anyone else: failed, nothing sent ' + peakState().posts[NP2].status + ' ' + fakes().length);
  const br = spawnSync('php', [join(SITE, 'post-calendar-tools', 'nl-bridge.php'), join(OB, 'auto', 'posts-nl.php'), 'handoff'], { input: JSON.stringify({ post: NP2, fp: 'f'.repeat(64), at: q2.at, by: 'Bria', subject: 'Second', body: 'x' }), env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
  ok(/only on Matthew's, Cammie's or Tyler's own approval/.test(br.stdout) && fakes().length === 6, 'Outbox itself refuses a handoff not approved by Matthew, Cammie or Tyler');
  /* ---- send when approved (16 Dec 2026, Matthew: "for this particular newsletter dont set a time just allow cammie to approve it when its done") ---- */
  const rcli = (...a) => spawnSync('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...a], { env: { ...env, PC_INSTANCE: 'peak' }, encoding: 'utf8' });
  r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NS = r.id;
  r = await call('cammie', 'edit', { id: NS, subject: 'Right away', body: '# Now\n\nGoes when approved.' });
  ok(r.post.at === null && r.post.problems.some((x) => /Pick a date/.test(x)), 'no time and not "send when approved": it needs a date');
  ok(rcli('sendnow', NS, 'on').status === 1, 'sendnow on needs a reason');
  ok(rcli('sendnow', NS, 'on', 'test: Matthew\'s words').status === 0 && peakState().posts[NS].sendNow === true && peakState().posts[NS].at === null, 'runner.php sendnow on: no time, send when approved');
  pv = await call('cammie', 'nlpreview', undefined, '&id=' + NS);
  ok(pv.ok && pv.recipients === 6 && pv.from === 'newsletter@email.peakpickleball.us', 'its preview: 6 people, From shown');
  r = await call('cammie', 'approve', { id: NS, fingerprint: pv.fingerprint, seen: pv.fingerprint });
  const apAt = peakState().posts[NS].at;
  ok(r.ok && peakState().posts[NS].status === 'approved' && apAt && Math.abs(apAt - Date.now() / 1000) < 60 && /sends now/.test(peakState().posts[NS].log.at(-1).what), 'approving gives it the approval\'s own time (goes at the next pass)');
  r = await call('cammie', 'unapprove', { id: NS }); ok(r.ok && peakState().posts[NS].at === null && peakState().posts[NS].status === 'draft', 'unapprove takes the time off again');
  pv = await call('cammie', 'nlpreview', undefined, '&id=' + NS);
  r = await call('cammie', 'approve', { id: NS, fingerprint: pv.fingerprint, seen: pv.fingerprint }); ok(r.ok, 'approved again');
  { const t = peakState().posts[NS].at; run(t + 20); run(t + 320); const q = peakState().posts[NS];
    ok(q.status === 'published' && q.done.email.ok === 6 && fakes().length === 12, 'the next pass sends it to everyone (' + q.status + ', ' + fakes().length + ' fake sends)'); }
  r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NS2 = r.id; rcli('sendnow', NS2, 'on', 'test');
  r = await call('cammie', 'edit', { id: NS2, subject: 'Dated after all', body: 'x', date: day(9), time: '10:30' }); ok(r.ok && !peakState().posts[NS2].sendNow && peakState().posts[NS2].at, 'picking a date turns "send when approved" off');
  /* ---- a saved audience: Likely league players (16 Dec 2026, Matthew: "yes build the league players audience and show me the count") ---- */
  {
    const acli = (args, input) => spawnSync('php', [join(OB, 'auto', 'cli.php'), ...args], { input, env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
    const doc = { day: '2026-12-16', defs: { A: 'league', B: 'competitive', C: 'active' }, tiers: { A: ['1', '6', 'x@bad'], B: ['3', '7'], C: ['4'] } };
    let r1 = acli(['audience-set', 'peak', 'league', 'test'], JSON.stringify(doc));
    ok(r1.status === 0 && /"A":2,"B":2,"C":1/.test(r1.stdout), 'audience-set keeps the ids per tier (a bad id dropped): ' + r1.stdout.trim());
    ok(!readFileSync(join(OAD, 'ws', 'peak', 'audiences', 'league.json'), 'utf8').includes('@'), 'the saved audience holds ids only');
    const cnt = JSON.parse(acli(['audience-count', 'peak', 'league']).stdout);
    ok(cnt.newsletter === 4 && cnt.tiers.A.found === 2 && cnt.tiers.A.onNewsletterList === 1 && cnt.tiers.B.onNewsletterList === 1 && cnt.cumulative.A === 1 && cnt.cumulative['A+B'] === 2 && cnt.cumulative['A+B+C'] === 3 && cnt.pick === null, 'audience-count: each tier, running totals, overlap with the newsletter list (unsubscribed and no-consent left out)');
    ok(acli(['audience-pick', 'peak', 'league', 'AB']).status === 1 && acli(['audience-pick', 'peak', 'league', 'AX', 'x']).status === 1, 'a pick needs his words and A, AB or ABC');
    /* not picked yet: offered in Posts but not ready; the sender refuses it */
    r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NL1 = r.id; rcli('sendnow', NL1, 'on', 'test');
    r = await call('cammie', 'edit', { id: NL1, subject: 'League time', body: '# League\n\nSpring league.', list: 'nope' }); ok(r.ok && peakState().posts[NL1].nl.list === 'everyone', 'an unknown list is ignored (stays Everyone)');
    r = await call('cammie', 'edit', { id: NL1, list: 'league' }); ok(r.ok && peakState().posts[NL1].nl.list === 'league', 'Cammie can pick the league list');
    pv = await call('cammie', 'nlpreview', undefined, '&id=' + NL1);
    ok(pv.ok && pv.listReady === false && pv.recipients === 0 && pv.lists && pv.lists.league && pv.lists.league.ready === false && pv.lists.everyone.count === 6, 'before Matthew picks tiers: not ready, 0 people; Everyone still 6');
    r = await call('cammie', 'approve', { id: NL1, fingerprint: pv.fingerprint, seen: pv.fingerprint });
    { const t = peakState().posts[NL1].at || now; run(t + 20); run(t + 320); const q = peakState().posts[NL1];
      ok(q.status === 'failed' && /not ready/.test(q.error || '') && fakes().length === 12, 'approved before the pick: the sender refuses it, nothing sent (' + q.status + ' ' + (q.error || '') + ')'); }
    /* Matthew picks A+B */
    ok(acli(['audience-pick', 'peak', 'league', 'AB', 'Matthew Sharpe, 16 Dec, test pick']).status === 0, 'audience-pick AB with his words');
    r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NL2 = r.id; rcli('sendnow', NL2, 'on', 'test');
    r = await call('cammie', 'edit', { id: NL2, subject: 'League time 2', body: '# League\n\nSpring league.', list: 'league' });
    pv = await call('cammie', 'nlpreview', undefined, '&id=' + NL2);
    ok(pv.ok && pv.listReady === true && pv.recipients === 4 && pv.lists.league.count === 4 && /tier A \+ B/.test(pv.audience || ''), 'after the pick: tiers A+B on the newsletter list (1, 3) plus the always-include two = 4: ' + pv.recipients);
    const fpBefore = pv.fingerprint;
    r = await call('cammie', 'edit', { id: NL2, list: 'everyone' }); ok(peakState().posts[NL2].fingerprint !== fpBefore || (await call('cammie', 'nlpreview', undefined, '&id=' + NL2)).fingerprint !== fpBefore, 'the list is part of what is approved');
    r = await call('cammie', 'edit', { id: NL2, list: 'league' }); pv = await call('cammie', 'nlpreview', undefined, '&id=' + NL2);
    r = await call('cammie', 'approve', { id: NL2, fingerprint: pv.fingerprint, seen: pv.fingerprint }); ok(r.ok, 'approved with the league list');
    { const t = peakState().posts[NL2].at; run(t + 20); run(t + 320); const q = peakState().posts[NL2]; const F2 = fakes().slice(12);
      ok(q.status === 'published' && F2.length === 4 && F2.map((x) => x.to).sort().join() === 'a1@example.com,a3@example.com,new.person@example.com,staff@example.com', 'sent to tiers A+B only (plus the always-include list): ' + F2.map((x) => x.to).sort().join()); }
    ok(acli(['audience-pick', 'peak', 'league', 'off']).status === 0, 'the pick can be taken away');
    pv = await call('cammie', 'nlpreview', undefined, '&id=' + NL1); ok(pv.listReady === false, 'then the league list is not ready again');
  }
  /* ---- the Newsletters section in Automations (16 Dec 2026, Matthew: "can we add the newsletter to the automation section so we can view the metrics?") ---- */
  {
    const iss = () => JSON.parse(spawnSync('php', ['-r', 'require $argv[1]; echo json_encode(oaPnlIssues(oaWs("peak")));', join(OB, 'auto', 'posts-nl.php')], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' }).stdout || '[]');
    let I = iss(); const i1 = I.find((x) => x.post === NP), i2 = I.find((x) => /league/i.test(x.list));
    ok(I.length === 3 && i1 && i1.ok === 6 && i1.n === 6 && i1.bad === 0 && i1.done && i1.by === 'Matthew Sharpe' && i1.list === 'Everyone on the newsletter list' && i2 && i2.ok === 4 && /league/i.test(i2.list), 'each issue: sent of N, failed, who approved, its list (' + I.map((x) => x.post + ':' + x.ok + '/' + x.n + ':' + x.by + ':' + x.list + ':' + x.done + ':' + x.bad).join(' ') + ')');
    ok(i1.tracking && i1.tracking.sent === 6 && i1.tracking.opened === 0 && i2.tracking.sent === 4, 'each real send is tracked, counted per issue (its own post id in the tracking rows)');
    ok(!JSON.stringify(I).includes('@example.com'), 'no address anywhere in the section');
    /* an open and a click on the first issue's first send */
    const rows = readFileSync(join(OAD, 'ws', 'peak', 'track', 'sends.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.a === 'newsletter-' + NP);
    ok(rows.length === 6 && rows.every((r) => r.links.every((u) => !/u\.php|unsubscribe|mailto:|tel:/.test(u))), 'the unsubscribe link, mailto and tel are never wrapped');
    writeFileSync(join(OAD, 'ws', 'peak', 'track', 'events.jsonl'), JSON.stringify({ t: 'open', id: rows[0].id, at: now }) + '\n' + JSON.stringify({ t: 'open', id: rows[0].id, at: now }) + '\n' + (rows[0].links.length ? JSON.stringify({ t: 'click', id: rows[0].id, n: 0, at: now }) + '\n' : ''), { flag: 'a' });
    I = iss(); const j1 = I.find((x) => x.post === NP);
    ok(j1.tracking.opened === 1 && j1.tracking.opens === 2 && j1.tracking.clicked === (rows[0].links.length ? 1 : 0), 'opens counted once per email, every open too; clicks by link');
    /* an unsubscribe from someone in the queue, after the issue started */
    { const sf = join(OAD, 'ws', 'peak', 'suppress.json'); const S = JSON.parse(readFileSync(sf, 'utf8')); S.ids['2'] = { why: 'unsubscribed (link)', src: 'unsubscribe link', at: now + 5 }; writeFileSync(sf, JSON.stringify(S)); }
    I = iss(); ok(I.find((x) => x.post === NP).counts.unsubs === 1, 'unsubscribes since it started, from its own queue');
    { const sf = join(OAD, 'ws', 'peak', 'suppress.json'); const S = JSON.parse(readFileSync(sf, 'utf8')); delete S.ids['2']; writeFileSync(sf, JSON.stringify(S)); }
    /* the first live issue's rows were named "newsletter-" (no post id): counted by its sending window; an issue with no rows says not tracked */
    { const sd = join(OAD, 'ws', 'peak', 'posts-nl'); const f = join(sd, 'n' + NP.slice(1) + '.json'); const x = JSON.parse(readFileSync(f, 'utf8')); delete x.tv; writeFileSync(f, JSON.stringify(x));
      const tf = join(OAD, 'ws', 'peak', 'track', 'sends.jsonl'); writeFileSync(tf, readFileSync(tf, 'utf8').split('"a":"newsletter-' + NP + '"').join('"a":"newsletter-"'));
      I = iss(); ok(I.find((x) => x.post === NP).tracking.sent === 6, 'old rows named "newsletter-" are counted for the issue sending then'); }
    /* a test copy is not tracked */
    { const before = readFileSync(join(OAD, 'ws', 'peak', 'track', 'sends.jsonl'), 'utf8').split('\n').length;
      spawnSync('php', [join(OB, 'auto', 'cli.php'), 'nltest', 'peak', NP, 'm@example.com'], { env: { ...process.env, ...oaEnv, OA_SES_KEY: join(T, 'fake-ses-key.json') }, encoding: 'utf8' });
      ok(readFileSync(join(OAD, 'ws', 'peak', 'track', 'sends.jsonl'), 'utf8').split('\n').length === before, 'test copies are never tracked'); }
    const web = await fetch(ORIGIN + '/outbox-092b0f/auto/posts-nl.php'); ok(web.status === 404, 'posts-nl.php itself still answers 404 on the web');
  }
  /* ---- a newsletter every 2 weeks (16 Dec 2026) ---- */
  writeFileSync(join(SITE, INST.peak.data, 'nl-cadence.json'), JSON.stringify({ peak: { on: true, every: 14, anchor: '2026-12-16', time: '10:30', remind: 7, for: 'Cammie' } }));
  const slots = () => Object.values(peakState().posts).filter((x) => x.slot);
  const latest = Math.max(...Object.values(peakState().posts).filter((x) => x.type === 'newsletter' && x.at).map((x) => x.at));
  run(latest - 3600); ok(slots().length === 0, 'no slot while a newsletter is still ahead');
  run(latest + 60); let sl = slots();
  const wd = (t) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(t * 1000));
  ok(sl.length === 1 && sl[0].status === 'draft' && sl[0].nl.mode === 'html' && sl[0].nl.body === '' && sl[0].at > latest && sl[0].at - latest <= 14 * 86400 && wd(sl[0].at) === 'Wed 10:30 AM', 'an empty Paste HTML draft on the next Wednesday 10:30 of the grid (' + (sl[0] ? wd(sl[0].at) : '-') + ')');
  ok(Math.round((sl[0].at - Date.UTC(2026, 11, 16, 17, 30) / 1000) / 86400) % 14 === 0, 'on the 2-week grid from 16 Dec');
  run(latest + 400); ok(slots().length === 1, 'one slot, not two');
  const S1 = sl[0]; run(Math.max(latest + 500, S1.at - 6 * 86400)); let q = peakState().posts[S1.id];
  ok(q.notice && q.notice.kind === 'remind' && /^Cammie: this newsletter is due/.test(q.notice.text) && q.status === 'draft', 'a week ahead: a reminder on the post for Cammie');
  ok(/Not approved = not sent/.test(q.notice.text), 'the reminder says it is not sent unless approved');
  run(S1.at + 60); q = peakState().posts[S1.id]; sl = slots();
  ok(q.status === 'draft' && sl.length === 2 && sl.some((x) => x.at === S1.at + 14 * 86400), 'an unapproved slot stays a draft (nothing sent); the next one is made two weeks on');
  { const st = JSON.parse(readFileSync(PEAKSTATE, 'utf8')); const nx = Object.values(st.posts).find((x) => x.slot && x.at === S1.at + 14 * 86400); nx.status = 'removed'; writeFileSync(PEAKSTATE, JSON.stringify(st));
    run(S1.at + 120); ok(slots().length === 2, 'a removed slot is not made again before its date'); }
  ok(/peak: on, every 14 days from 2026-12-16 10:30, reminder 7 days ahead for Cammie; next: (Wed [^,]+, ){2}Wed /.test(rcli('cadence').stdout), 'runner.php cadence lists the next 3 dates');
  ok(fakes().length === 16, 'the slots sent nothing');
  /* ---- the Newsletter tab (16 Dec 2026): the next in line; none: the next 2-week slot is made ---- */
  { let nx = await call('cammie', 'nlnext', undefined, '&client=peak'); const st = peakState(); const un = Object.values(st.posts).filter((x) => x.type === 'newsletter' && ['draft', 'changes', 'approved', 'publishing'].includes(x.status) && (x.at || x.sendNow || x.nl.subject || x.nl.body));
    const want = un.sort((a, b) => (a.sendNow && !a.at ? 0 : a.at || 9e12) - (b.sendNow && !b.at ? 0 : b.at || 9e12))[0];
    ok(nx.ok && want && nx.id === want.id, 'nlnext: the earliest newsletter not sent yet');
    ok((await call('tyler', 'nlnext', undefined, '&client=peak')).id === nx.id, 'a viewer sees the same next one (read only)');
    ok((await call('ms', 'nlnext', undefined, '&client=sixfold', 'sixfold'))._status === 404, 'Sixfold has no Newsletter tab');
    const s2 = JSON.parse(readFileSync(PEAKSTATE, 'utf8')); for (const q of Object.values(s2.posts)) if (q.type === 'newsletter' && ['draft', 'changes', 'approved'].includes(q.status)) q.status = 'removed'; writeFileSync(PEAKSTATE, JSON.stringify(s2));
    ok((await call('tyler', 'nlnext', { client: 'peak' }))._status === 403 && (await call('tyler', 'nlnext', undefined, '&client=peak')).id === null, 'none: a viewer cannot make one');
    nx = await call('cammie', 'nlnext', { client: 'peak' }); const q = peakState().posts[nx.id];
    ok(nx.made && q && q.slot && q.status === 'draft' && q.nl.mode === 'html' && wd(q.at) === 'Wed 10:30 AM', 'none: Cammie\'s tab makes the next 2-week slot (' + (q ? wd(q.at) : '-') + ')');
    ok((await call('cammie', 'nlnext', { client: 'peak' })).id === nx.id, 'and opens that one next time (not a second)'); }
  /* ---- the same name in another format (her page says .jpg, the file is .png) ---- */
  r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NX = r.id;
  await up('cammie', 'logo-stem.png', png(30, 30, 7));
  r = await call('cammie', 'edit', { id: NX, subject: 'x', mode: 'html', body: '<p><img src="assets/logo-stem.jpg"><img src="assets/two-stem.jpg"></p>' });
  ok(/media\/nl-[0-9a-f]{24}\.png/.test(r.post.nl.body) && /assets\/two-stem\.jpg/.test(r.post.nl.body), 'a .jpg name matches the one .png of that name');
  await up('cammie', 'two-stem.png', png(31, 31, 8)); await up('cammie', 'two-stem.gif.png', png(32, 32, 9)); await up('cammie', 'two-stem.jpeg', jpegWithGps());
  r = await call('cammie', 'edit', { id: NX, body: '<p><img src="assets/two-stem.jpg"></p>' });
  ok(/assets\/two-stem\.jpg/.test(r.post.nl.body), 'two pictures with that name: no guess');
  /* ---- a TEST copy (16 Dec 2026): allowlist only; its unsubscribe link changes nothing (no network here: only refusals are tried) ---- */
  { setWs((W) => { W.sending.testTo = ['me@example.com']; }); writeFileSync(join(T, 'fake-ses-key.json'), JSON.stringify({ accessKeyId: 'AKIAFAKEFORTESTS', secretAccessKey: 'not-a-real-secret', region: 'us-east-2' }));
    const nt = spawnSync('php', [join(OB, 'auto', 'cli.php'), 'nltest', 'peak', NP, 'other@example.com'], { env: { ...process.env, ...oaEnv, OA_SES_KEY: join(T, 'fake-ses-key.json') }, encoding: 'utf8' });
    ok(nt.status === 1 && /other@example\.com: NOT sent: not on the test allowlist/.test(nt.stdout), 'nltest refuses an address not on the test allowlist');
    const tok = spawnSync('php', ['-r', "require $argv[1]; echo oaUnsubToken(oaWs('peak'), 'test-nl', 'test-send@invalid');", join(OB, 'auto', 'lib.php')], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' }).stdout;
    const before = readFileSync(join(OAD, 'ws', 'peak', 'suppress.json'), 'utf8');
    const ur = await fetch(ORIGIN + '/outbox-092b0f/auto/u.php?t=' + encodeURIComponent(tok), { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    ok(/This was a test email/.test(await ur.text()) && readFileSync(join(OAD, 'ws', 'peak', 'suppress.json'), 'utf8') === before, 'a test copy\'s unsubscribe link changes nothing'); }
  /* ---- the From with its name, in the MIME and in what SES is asked (16 Dec 2026: the test copies showed no name) ---- */
  { const r2 = spawnSync('php', ['-r', "require $argv[1]; require_once $argv[2]; $W = oaWs('peak'); $m = oaPnlMessage($W, ['subject' => 'S', 'pre' => '', 'body' => '# Hi', 'mode' => 'markup', 'post' => 'p0000000000'], ['id' => 'x', 'email' => 'a@example.com']); $mime = oaMime($m); $q = oaSesRequest($W, $mime, ['id' => 'AKIDEXAMPLE', 'secret' => 'not-a-real-secret', 'region' => 'us-east-2'], 'a@example.com', 1764000000); preg_match('/^From: [^\\r\\n]+/m', $mime, $f); echo json_encode(['hdr' => $f[0], 'ses' => json_decode($q['body'], true)['FromEmailAddress']]);", join(OB, 'auto', 'lib.php'), join(OB, 'auto', 'posts-nl.php')], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
    const fr = JSON.parse(r2.stdout || '{}');
    ok(fr.hdr === 'From: "Peak Pickleball" <newsletter@email.peakpickleball.us>', 'the MIME From header carries the name: ' + fr.hdr);
    ok(fr.ses === '"Peak Pickleball" <newsletter@email.peakpickleball.us>', 'SES is asked for the same From, name and all (it writes FromEmailAddress over the header): ' + fr.ses);
    ok(fakes().every((x) => x.headers.From === '"Peak Pickleball" <newsletter@email.peakpickleball.us>'), 'every fake send had the named From'); }
  /* ---- the contacts line (16 Dec 2026, Matthew: "add that contacts line to the newsletter"): top of every Peak newsletter, after the hidden preheader ---- */
  { const pr = spawnSync('php', [join(SITE, 'post-calendar-tools', 'nl-bridge.php'), join(OB, 'auto', 'posts-nl.php'), 'preview'], { input: JSON.stringify({ subject: 'S', pre: 'The preheader', body: '<html><body><p>Her own HTML</p></body></html>', mode: 'html' }), env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
    const pj = JSON.parse(pr.stdout || '{}'); const line = 'Add newsletter@email.peakpickleball.us to your contacts so you never miss an issue.';
    const iPre = pj.html.indexOf('The preheader'), iLine = pj.html.indexOf(line), iHer = pj.html.indexOf('Her own HTML');
    ok(pj.ok && iPre > 0 && iLine > iPre && iHer > iLine, 'the contacts line: after the hidden preheader, before her HTML');
    ok(/color:#5D6670/.test(pj.html.slice(iLine - 300, iLine)) && /font:12px/.test(pj.html.slice(iLine - 300, iLine)) && pj.text.startsWith(line), 'small grey, and first in the plain-text copy too'); }
  /* ---- clearing stale bounces (16 Dec 2026, Matthew: "clear the staff bounces"): bounces only; an unsubscribe stays ---- */
  { const php = (code) => spawnSync('php', ['-r', "require $argv[1]; " + code, join(OB, 'auto', 'lib.php')], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
    php("oaSupAdd('peak', [], ['bounced.staff@example.com'], 'bounced (Patch export 1 Dec 2026)', 'Patch'); oaSupAdd('peak', [], ['gone.staff@example.com'], 'unsubscribed in Patch', 'Patch');");
    const sc = spawnSync('php', [join(OB, 'auto', 'cli.php'), 'supclear', 'peak', 'Matthew Sharpe, 16 Dec, cleared stale Patch bounce'], { input: 'bounced.staff@example.com\ngone.staff@example.com\n', env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
    ok(/2 address\(es\) read, 1 bounce record\(s\) taken off/.test(sc.stdout) && !/@/.test(sc.stdout), 'supclear: the bounce comes off, the unsubscribe stays (counts only printed)');
    const left = php("echo json_encode([oaSupWhy(oaSup('peak'), ['id' => 'x', 'email' => 'bounced.staff@example.com']), oaSupWhy(oaSup('peak'), ['id' => 'y', 'email' => 'gone.staff@example.com'])]);").stdout;
    ok(left === '[null,"unsubscribed in Patch"]', 'after it: the bounced address is clear, the unsubscribed one is still held ' + left);
    const lg = readdirSync(join(OAD, 'ws', 'peak')).filter((f) => /log/.test(f)).map((f) => readFileSync(join(OAD, 'ws', 'peak', f), 'utf8')).join('');
    ok(/cleared stale Patch bounce/.test(lg) && !/bounced\.staff@/.test(lg), 'the removal is in the workspace log, without the address');
    /* the next roster import of the same old Patch history does not put a cleared bounce back; an unsubscribe still goes on */
    writeFileSync(join(OAD, 'ws', 'peak', 'sup-cleared.json'), JSON.stringify({ ids: { 'cr-cleared1': { by: 'test', at: 1 }, 'cr-cleared2': { by: 'test', at: 1 } } }));
    const ig = php("$r = oaIngest(oaWs('peak'), ['day' => '2026-12-16', 'people' => [], 'compare' => [], 'suppress' => [['p' => 'cr-cleared1', 'why' => 'bounced in Patch'], ['p' => 'cr-cleared2', 'why' => 'unsubscribed in Patch']]], 'courtreserve', true); $S = oaSup('peak'); echo json_encode([isset($S['ids']['cr-cleared1']), isset($S['ids']['cr-cleared2'])]);");
    ok(ig.stdout.trim().endsWith('[false,true]'), 'a cleared bounce stays off at the next import; an unsubscribe still goes on ' + ig.stdout.slice(-40) + ig.stderr.slice(0, 200)); }
  /* ---- From Drive (16 Dec 2026): the read-only copy, Matthew and Cammie only; Add goes through the library's store ---- */
  { let d = await call('cammie', 'nldrive');
    ok(d.ok && d.path === '' && d.folders.map((f) => f.name.trim() + ':' + f.n).join() === 'Events:1,Sponsors:1' && d.files.length === 1 && d.files[0].name === 'root.jpg', 'From Drive: the top folder (PDF artwork left out, counts per folder)');
    d = await call('cammie', 'nldrive', undefined, '&path=' + encodeURIComponent('Events /Christmas Cup')); ok(d.ok && d.files.length === 1 && d.files[0].name === 'cup-photo.webp', 'a subfolder lists its own pictures');
    const th = await fetch(ORIGIN + '/' + INST.peak.public + '/api/cal.php?action=nldrivethumb&id=aaaaaaaaaaaaaaa2', { headers: { cookie: 'postcal=' + jar.cammie } }); ok(th.status === 200 && th.headers.get('content-type') === 'image/jpeg', 'a thumbnail comes through Posts');
    ok((await call('cammie', 'nldrive', undefined, '&path=..%2F..'))._status === 200 && (await fetch(ORIGIN + '/' + INST.peak.public + '/api/cal.php?action=nldrivethumb&id=../index', { headers: { cookie: 'postcal=' + jar.cammie } })).status === 404, 'no way out of the copy');
    for (const w of ['tyler', 'bria', 'viewer', 'drafter', 'editor', 'check', 'other']) ok((await call(w, 'nldrive'))._status === 403 && (await call(w, 'nldriveadd', { id: 'aaaaaaaaaaaaaaa1' }))._status === 403, w + ' does not see the Drive');
    ok((await call('matthew', 'nldrive', undefined, '', 'peak', { 'X-View-As': 'Cammie' }))._status >= 400, 'not while looking through someone\'s eyes');
    ok((await call('matthew', 'nldrive')).ok, 'Matthew sees it');
    const n0 = (await call('cammie', 'nlimages')).images.length;
    const a1 = await call('cammie', 'nldriveadd', { id: 'aaaaaaaaaaaaaaa2' }); const L1 = (await call('cammie', 'nlimages')).images;
    ok(a1.ok && a1.image.name === 'cup-photo.png' && L1.length === n0 + 1 && /media\/nl-[0-9a-f]{24}\.png$/.test(a1.image.url), 'Add: into the library under its name (new file name on our server)');
    ok((await call('cammie', 'nldriveadd', { id: 'aaaaaaaaaaaaaaa3' }))._status === 404 && (await call('cammie', 'nldriveadd', { id: 'zz' }))._status === 404, 'only pictures the copy lists'); }
  /* ---- the client page: newsletters waiting for approval at the top ---- */
  /* the markup mode in Peak's brand */
  const bm = spawnSync('php', [join(SITE, 'post-calendar-tools', 'nl-bridge.php'), join(OB, 'auto', 'posts-nl.php'), 'preview'], { input: JSON.stringify({ subject: 'S', pre: 'P', body: '# Hello\n\nA **bold** [link](https://peakpickleball.us)\n\n## ! Book now\n\n- one\n- two', mode: 'markup' }), env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
  const bj = JSON.parse(bm.stdout || '{}'); ok(bj.ok && /<h1[^>]*>Hello<\/h1>/.test(bj.html) && /<b>bold<\/b>/.test(bj.html) && /#23C5E2/i.test(bj.html) && /<li[^>]*>one<\/li>/.test(bj.html) && /u\.php\?t=/.test(bj.html), 'Write it here renders in Peak\'s brand with the footer');
  ok(JSON.parse(readFileSync(wsFile, 'utf8')).sending.on !== true, 'the automations\' switch was never turned on: only the newsletter switch (nlOn)');
  { const sc = spawnSync('php', [join(OB, 'auto', 'cli.php'), 'sescheck', 'peak', 'a1@example.com'], { env: { ...process.env, ...oaEnv }, encoding: 'utf8' });
    ok(sc.status === 1 && /Only an Amazon SES mailbox-simulator address/.test(sc.stdout), 'the SES check refuses any address but the mailbox simulator'); }
  writeFileSync(join(T, 'fake-ses-key.json'), JSON.stringify({ accessKeyId: 'AKIAFAKEFORTESTS', secretAccessKey: 'not-a-real-secret', region: 'us-east-2' }));   /* made up: nlswitch only checks it is there */
  { const sw = (...a) => spawnSync('php', [join(OB, 'auto', 'cli.php'), 'nlswitch', 'peak', ...a], { env: { ...process.env, ...oaEnv, OA_SES_KEY: join(T, 'fake-ses-key.json') }, encoding: 'utf8' });
    ok(sw('on').status === 1 && /Say who and why/.test(sw('on').stdout), 'nlswitch on needs who and why');
    ok(sw('on', 'Matthew Sharpe, 16 Dec (test)').status === 0 && JSON.parse(readFileSync(wsFile, 'utf8')).sending.nlOn === true && JSON.parse(readFileSync(wsFile, 'utf8')).sending.on !== true, 'nlswitch on: newsletters only');
    ok(/newsletter sending: ON \(Matthew Sharpe, 16 Dec \(test\)\); automations sending: off; code switch: on/.test(sw('status').stdout), 'nlswitch status says both switches');
    ok(sw('off').status === 0 && JSON.parse(readFileSync(wsFile, 'utf8')).sending.nlOn === false, 'nlswitch off'); }

  /* ---- the page (headless Chrome, 1440 and 390) ---- */
  const CH = process.env.CHROME || '/usr/bin/google-chrome';
  if (!existsSync(CH)) console.log('  (no Chrome here: page checks skipped)');
  else {
    r = await call('cammie', 'create', { client: 'peak', type: 'newsletter', unscheduled: true }); const NP3 = r.id;
    await call('cammie', 'edit', { id: NP3, subject: 'Peak Pickleball Newsletter | Holiday Cheer', pre: 'Holiday hours, NYE, 10% off lessons', body: HTML.replace('assets/sponsor-salus.jpg', 'assets/sponsor-new.jpg'), mode: 'html', date: day(5), time: '09:00' });
    setWs((W) => { W.sending.nlOn = false; });
    const prof = mkdtempSync(join(tmpdir(), 'pknl-chrome-')); const dport = 9600 + Math.floor(Math.random() * 300);
    const chrome = spawn(CH, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + dport, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
    let tg; for (let i = 0; i < 40 && !tg; i++) { await sleep(250); try { tg = (await (await fetch('http://127.0.0.1:' + dport + '/json')).json()).find((x) => x.type === 'page'); } catch {} }
    const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((res) => (ws.onopen = res));
    let mid = 0; const pend = new Map(); const errors = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
    const send = (m, prm = {}) => new Promise((res) => { const i = ++mid; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: prm })); });
    const js = async (e) => { const x = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (x.exceptionDetails) errors.push(x.exceptionDetails.exception?.description || x.exceptionDetails.text); return x.result?.value; };
    const shot = async (name) => { if (!SHOTS) return; const x = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); mkdirSync(SHOTS, { recursive: true }); writeFileSync(join(SHOTS, name + '.png'), Buffer.from(x.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
    for (const [wd, ht, tag] of [[1440, 1000, 'desk'], [390, 844, 'phone']]) {
      await send('Emulation.setDeviceMetricsOverride', { width: wd, height: ht, deviceScaleFactor: tag === 'phone' ? 2 : 1, mobile: tag === 'phone' });
      await send('Network.setCookie', { name: 'postcal', value: jar.cammie, url: ORIGIN + '/' });
      await send('Page.navigate', { url: ORIGIN + '/' + INST.peak.public + '/?client=peak' }); await sleep(1800);
      ok(await js(`!!document.getElementById('nltab')`), tag + ': the Newsletter tab is in the header');
      ok(await js(`(function(){var h=[].map.call(document.querySelectorAll('h2'),function(x){return x.textContent});var ri=h.indexOf('Ready to send'),ci=h.indexOf('Coming up');var n=[].filter.call(document.querySelectorAll('.card'),function(c){return /Holiday Cheer/.test(c.textContent)&&/Draft/.test(c.textContent)}).length;return ri>=0&&ri<ci&&n===1})()`), tag + ': newsletters waiting for approval sit at the top (Ready to send), each once');
      await js(`(function(){var c=[].find.call(document.querySelectorAll('.card'),function(c){return /Holiday Cheer/.test(c.textContent)&&/Draft/.test(c.textContent)});if(c)c.click()})()`); await sleep(2800);
      ok(await js(`!!document.querySelector('[data-nlmode="html"][aria-pressed="true"]') && !!document.querySelector('[data-nlmode="markup"]')`), tag + ': the editor offers Write it here / Paste HTML, Paste HTML chosen');
      ok(await js(`!!document.querySelector('.nltabs') && /Coming up/.test(document.querySelector('.nltabs').textContent) && document.querySelectorAll('.nltabs [data-nlgo]').length >= 1`), tag + ': the newsletter shows the Newsletters list (coming up, sent)');
      ok(await js(`/1 picture still needs uploading/.test(document.getElementById('nlpics').textContent) && /sponsor-new\\.jpg/.test(document.getElementById('nlpics').textContent)`), tag + ': the Pictures box lists the one still to upload');
      ok(await js(`document.querySelectorAll('#nlpics .nlpic').length >= 3 && !!document.getElementById('nlpicadd')`), tag + ': the library shows with thumbnails and Add pictures');
      await js(`document.getElementById('nldrivebtn').click()`); await sleep(1200);
      ok(await js(`!document.getElementById('nldrive').hidden && /Peak's Drive/.test(document.getElementById('nldrive').textContent) && document.querySelectorAll('#nldrive [data-nldp]').length >= 3`), tag + ': From Drive opens the folder browser');
      await js(`[].find.call(document.querySelectorAll('#nldrive button[data-nldp]'),function(b){return /Sponsors/.test(b.textContent)}).click()`); await sleep(1200);
      ok(await js(`document.querySelectorAll('#nldrive .nlpic img').length === 1 && document.querySelector('#nldrive .nlpic img').naturalWidth > 0 && !!document.querySelector('#nldrive [data-nldadd]')`), tag + ': a folder shows its thumbnails with Add');
      await shot('pknl-' + tag + '-0-drive'); await js(`document.getElementById('nldrivebtn').click()`);
      ok(await js(`/The sender is off/.test(document.getElementById('nlpv').textContent) && !!document.querySelector('#nlpv iframe')`), tag + ': the preview shows, with "the sender is off"');
      await js(`document.getElementById('nbody').scrollIntoView()`); await sleep(300); await shot('pknl-' + tag + '-1-editor');
      await js(`document.getElementById('nlpics').scrollIntoView()`); await sleep(500); await shot('pknl-' + tag + '-2-pictures');
      await js(`document.getElementById('nlpv').scrollIntoView()`); await sleep(500); await shot('pknl-' + tag + '-3-preview');
      /* switch to Write it here: Insert appears */
      await js(`document.querySelector('[data-nlmode="markup"]').click()`); await sleep(600);
      ok(await js(`!!document.querySelector('[data-nlins]') && !document.getElementById('savebar').hidden`), tag + ': Write it here: Insert buttons, and Save waits');
      await js(`document.getElementById('nlpics').scrollIntoView()`); await sleep(400); await shot('pknl-' + tag + '-4-write-here');
      await js(`document.getElementById('undo').click()`); await sleep(500);
    }
    ok(!errors.length, 'no script errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
    ws.close(); chrome.kill(); try { rmSync(prof, { recursive: true, force: true }); } catch {}
  }
} catch (e) { console.log("EXCEPTION", e); fail++; } finally {
  php.kill();
  console.log(`peak newsletter: ${pass} passed, ${fail} failed`);
  try { rmSync(T, { recursive: true, force: true }); } catch {}
  process.exit(fail ? 1 : 0);
}
