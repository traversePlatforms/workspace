/* Peak digital business cards tests (16 Dec 2026, Matthew: "yes build the digital business card option"). The QR maker's new kind of code:
   a pro's card (api/card-lib.php, api/card.php, api/desk-qr.php qrcard*), its public page, its Save contact file, its counts, and the maker's
   screens. Runs on a fresh copy of desk-data-local and its own PHP server (DESK_DATA); the copy is deleted at the end. Nothing leaves 127.0.0.1.
     node tests/qr-card-test.mjs
   Screenshots (tests/card-*.png, never committed): the maker's card form and code page, and the card page, at 390 and 1440 px. */
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdtempSync, cpSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';
import pngjs from 'pngjs';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), REPO = join(ROOT, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, failN = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { failN++; console.log('  FAIL ' + m); } };

/* ---- the copies ---- */
const T = mkdtempSync(join(tmpdir(), 'peakcard-')), LD = join(T, 'desk'), WEB = join(LD, 'web');
mkdirSync(LD, { recursive: true }); for (const f of ['seed.json', 'expo-seed.json', 'peak-records.json', 'accounts.json', 'scans.json']) if (existsSync(join(ROOT, 'desk-data-local', f))) copyFileSync(join(ROOT, 'desk-data-local', f), join(LD, f));
mkdirSync(WEB); cpSync(join(ROOT, 'app/api'), join(WEB, 'api'), { recursive: true }); copyFileSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(WEB, 'api', 'jv-lib.php'));
for (const d of ['home', 'qr', 'fonts']) cpSync(join(ROOT, 'app', d), join(WEB, d), { recursive: true });
mkdirSync(join(WEB, 'design', 'kit'), { recursive: true }); copyFileSync(join(ROOT, 'app/design/kit/logo-fit-white.png'), join(WEB, 'design/kit/logo-fit-white.png'));
copyFileSync(join(ROOT, 'app/index.html'), join(WEB, 'index.html')); for (const f of ['manifest.json', 'sw.js', 'icon-192.png', 'apple-touch-icon.png', 'peak-logo.png', 'va.js']) copyFileSync(join(ROOT, 'app', f), join(WEB, f));
copyFileSync(join(REPO, 'shared/jv-chat/jv-chat.js'), join(WEB, 'jv-chat.js'));
const code = (f) => readFileSync(join(ROOT, 'desk-data-local', f), 'utf8').match(/(\d{6})/)[1];
const ADMIN = code('test-admin-code.txt'), SELLER = code('test-seller-code.txt');
const PORT = 8800 + Math.floor(Math.random() * 400), ORIGIN = `http://127.0.0.1:${PORT}`, API = ORIGIN + '/api/desk.php';
const env = { ...process.env, DESK_DATA: LD, DESK_MORE_OWNERS: 'Test Admin', DESK_CAL_DEFAULT: 'off', PEAK_HANDOFF_KEY: join(LD, 'peak-handoff', 'handoff.key'),
  DESK_QR_BASE: ORIGIN + '/api/qr-go.php?c=', DESK_CARD_BASE: ORIGIN + '/api/card.php?c=' };
const dphp = (args, input = '') => spawnSync('php', [join(WEB, 'api/desk.php'), ...args], { input, encoding: 'utf8', env });
const sql = (q) => JSON.parse(execFileSync('php', ['-r', '$d = new PDO("sqlite:" . getenv("F")); echo json_encode($d->query(getenv("Q"))->fetchAll(PDO::FETCH_ASSOC));'], { encoding: 'utf8', env: { ...env, F: join(LD, 'qr', 'qr.sqlite'), Q: q } }));

/* a JPEG with EXIF and GPS in it (an APP1 segment with a GPS IFD and a marker string), as a phone's photo would carry */
function jpegWithGps() {
  const base = execFileSync('php', ['-r', '$i = imagecreatetruecolor(640, 480); for ($y = 0; $y < 480; $y += 40) imagefilledrectangle($i, 0, $y, 639, $y + 39, imagecolorallocate($i, 30 + $y / 3, 90, 160)); imagefilledellipse($i, 320, 200, 220, 260, imagecolorallocate($i, 235, 200, 170)); ob_start(); imagejpeg($i, null, 90); echo base64_encode(ob_get_clean());'], { encoding: 'utf8' });
  const jpg = Buffer.from(base, 'base64');
  const tiff = Buffer.alloc(56); tiff.write('II', 0); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8); tiff.writeUInt16LE(0x8825, 10); tiff.writeUInt16LE(4, 12); tiff.writeUInt32LE(1, 14); tiff.writeUInt32LE(26, 18); tiff.writeUInt32LE(0, 22);
  tiff.writeUInt16LE(1, 26); tiff.writeUInt16LE(0x0001, 28); tiff.writeUInt16LE(2, 30); tiff.writeUInt32LE(2, 32); tiff.write('N\0', 36); tiff.writeUInt32LE(0, 40);
  const payload = Buffer.concat([Buffer.from('Exif\0\0'), tiff, Buffer.from('SECRET-GPS-MARK 38.9339N 104.7957W')]);
  const seg = Buffer.alloc(4); seg.writeUInt16BE(0xffe1, 0); seg.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpg.subarray(0, 2), seg, payload, jpg.subarray(2)]);
}

let server, chrome, ws;
try {
  const CAMMIE = dphp(['addaccount', 'Cammie Test', 'apps']).stdout.match(/(\d{6})/)[1]; dphp(['setapps', 'Cammie Test', 'qr']);
  const CC = dphp(['addaccount', 'Claude Check', 'admin']).stdout.match(/(\d{6})/)[1], MSH = dphp(['addaccount', 'Matthew Sharpe', 'admin']).stdout.match(/(\d{6})/)[1];
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', WEB], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/manifest.json'); break; } catch { await sleep(100); } }
  const client = () => { let ck = ''; const f = async (action, body, hdr = {}) => { const r = await fetch(`${API}?action=${action}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json', 'X-Desk': '1' } : {}), ...(ck ? { Cookie: ck } : {}), ...hdr }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { j = { _text: t, _type: r.headers.get('content-type') }; } j._status = r.status; return j; }; f.cookie = () => ck; return f; };
  const m = client(), cam = client(), sl = client(), cc = client(), ms = client(); await ms('signin', { code: MSH });   /* view-as is Matthew's own login */
  ok((await m('signin', { code: ADMIN })).ok && (await cam('signin', { code: CAMMIE })).ok && (await sl('signin', { code: SELLER })).ok && (await cc('signin', { code: CC })).ok, 'the test admin (Matthew), Cammie (apps account with QR), a seller and Claude Check sign in');

  console.log('Making a card (the API)');
  const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';
  const bad = async (b) => { const r = await cam('qrcardnew', b); return r._status === 400 ? r.error : 'status ' + r._status; };
  ok(/person’s name/.test(await bad({ name: ' ' })) && /phone number/.test(await bad({ name: 'X', phone: 'call me' })) && /email address/.test(await bad({ name: 'X', email: 'nope@' }))
    && /web address/.test(await bad({ name: 'X', book: 'javascript:alert(1)' })) && /web address/.test(await bad({ name: 'X', other: 'ftp://x.example/a' })) && /spaces/.test(await bad({ name: 'X', site: 'not a link' })),
    'the checks: a name, a real phone and email, every link a web address (no javascript:, ftp:, spaces)');
  const JPG = jpegWithGps(); ok(JPG.includes(Buffer.from('Exif')) && JPG.includes(Buffer.from('SECRET-GPS-MARK')), 'the test photo carries EXIF with GPS');
  const BOOK = 'https://app.courtreserve.com/Online/Reservations/Bookings/11811?sId=17342';
  const N = await cam('qrcardnew', { name: 'Pat Example', title: 'Pickleball Pro', phone: '(719) 555-0142', email: 'pat@example.com', book: BOOK, site: 'pat.example.com',
    ig: '@pat.plays', fb: 'patplays', other: 'https://dashboard.dupr.com/dashboard/player/123', bio: 'Coach, 4.5 player; drills <script>alert(1)</script> & "fun".\nSecond line.', photo: 'data:image/jpeg;base64,' + JPG.toString('base64') });
  if (!N.ok) console.log(JSON.stringify(N).slice(0, 300));
  ok(N.ok && /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/.test(N.id) && N.short === ORIGIN + '/api/qr-go.php?c=' + N.id && N.page === ORIGIN + '/api/card.php?c=' + N.id && N.status === 'active', 'Cammie makes a card: a code on the short link, its card page, active');
  const ID = N.id, CARDURL = N.page, cardF = (f) => CARDURL + '&f=' + encodeURIComponent(f);
  let one = await cam('qrone&id=' + ID);
  ok(one.ok && one.code.kind === 'card' && one.code.title === 'Pat Example' && one.code.folder === 'Pros' && one.card.data.ig === 'https://www.instagram.com/pat.plays' && one.card.data.fb === 'https://www.facebook.com/patplays'
    && one.card.data.site === 'https://pat.example.com' && /^p-[a-f0-9]{16}$/.test(one.card.photo) && one.code.style && one.code.style.mid === 'peak', 'qrone: kind card, named after the person, folder Pros, @handles made into links, https added, a photo, Peak style');
  const P1 = one.card.photo;
  const big = readFileSync(join(LD, 'qr', 'card', P1 + '.jpg')), small = readFileSync(join(LD, 'qr', 'card', P1 + '-s.jpg'));
  const dims = (b) => JSON.parse(execFileSync('php', ['-r', 'echo json_encode(getimagesizefromstring(base64_decode(stream_get_contents(STDIN))));'], { input: b.toString('base64'), encoding: 'utf8' }));
  ok(big[0] === 0xff && big[1] === 0xd8 && !big.includes(Buffer.from('Exif')) && !big.includes(Buffer.from('SECRET-GPS')) && !small.includes(Buffer.from('Exif')) && !small.includes(Buffer.from('SECRET-GPS'))
    && ![...Array(big.length - 1).keys()].some((i) => big[i] === 0xff && big[i + 1] === 0xe1), 'the kept photo is drawn again: no EXIF, no GPS, no APP1 segment at all');
  ok(dims(small)[0] === 240 && dims(small)[1] === 240 && dims(big)[0] === 640, 'two copies: the photo as sent (at most 900 px) and a 240 px square for the contact file');
  ok((await sl('qrcardnew', { name: 'Seller Card' }))._status === 403 && (await sl('qrcard&id=' + ID))._status === 403 && (await sl('qrcardedit', { id: ID, phone: '7195550000' }))._status === 403 && (await sl('qrcardprev&id=' + ID))._status === 403,
    'a seller without QR: 403 on every card action');
  ok((await cc('qrcard&id=' + ID)).ok && (await cc('qrcardnew', { name: 'Check Card' }))._status === 403 && (await cc('qrcardedit', { id: ID, phone: '7195550000' }))._status === 403, 'Claude Check looks (qrcard) but makes and changes nothing (403)');
  ok((await ms('qrcardedit', { id: ID, phone: '7195550000' }, { 'X-View-As': 'Cammie Test' }))._status === 409 && (await ms('qrcardnew', { name: 'VA' }, { 'X-View-As': 'Cammie Test' }))._status === 409 && (await ms('qrcard&id=' + ID, null, { 'X-View-As': 'Cammie Test' })).ok, 'seeing Cammie’s apps (view-as): her cards open, changes refused (409)');

  console.log('The card page');
  const get = (u, ua = IPH, method = 'GET') => fetch(u, { method, redirect: 'manual', headers: { 'User-Agent': ua } });
  let r = await get(CARDURL), html = await r.text();
  ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')) && !r.headers.get('set-cookie') && /noindex/.test(r.headers.get('x-robots-tag') || '') && /default-src 'none'/.test(r.headers.get('content-security-policy') || ''),
    'the page: 200, no cookie, noindex, a strict content policy');
  ok(!/<script/i.test(html.replace(/&lt;script&gt;/g, '')) && /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;fun&quot;\.<br \/>/.test(html), 'no script on the page; the bio is escaped (its <script> shows as text), its line break kept');
  ok(/<h1>Pat Example<\/h1>/.test(html) && /<p class="ti">Pickleball Pro<\/p>/.test(html) && html.includes('href="tel:+17195550142"') && html.includes('href="mailto:pat@example.com"')
    && html.includes('href="' + BOOK.replace(/&/g, '&amp;') + '"') && />Book a lesson</.test(html), 'the photo’s person, title, tap to call (+1 added), tap to email, Book a lesson');
  ok(html.includes('id="save" href="' + cardF('vcf').replace(/&/g, '&amp;') + '"') && />Save contact</.test(html) && html.includes('src="' + cardF(P1 + '.jpg').replace(/&/g, '&amp;') + '"')
    && html.includes('data-k="ig" href="https://www.instagram.com/pat.plays"') && html.includes('data-k="fb"') && /<b class="dupr">DUPR<\/b>/.test(html) && html.includes('data-k="site"'), 'Save contact, the photo, and the Instagram, Facebook, DUPR and website buttons');
  ok(/<title>Pat Example · Peak Pickleball<\/title>/.test(html) && /apple-mobile-web-app-title" content="Pat Example"/.test(html) && /apple-mobile-web-app-capable" content="yes"/.test(html) && /theme-color" content="#1F3D67"/.test(html)
    && html.includes('rel="apple-touch-icon" href="' + cardF('icon.png').replace(/&/g, '&amp;') + '"') && html.includes('rel="manifest"'), 'Add to Home Screen: its title, the person’s name as the app name, Peak navy, Peak’s icon, a manifest');
  ok(/1730 Briargate Blvd, Colorado Springs, CO 80920/.test(html) && html.includes('href="https://peakpickleball.us/"') && /#23C5E2/.test(html) && /#1F3D67/.test(html) && /#231F20/.test(html), 'Peak’s address, website and colours on every card');
  for (const [f, type] of [['logo.png', 'image/png'], ['icon.png', 'image/png'], [P1 + '.jpg', 'image/jpeg']]) { const x = await get(cardF(f)); ok(x.status === 200 && x.headers.get('content-type') === type && (await x.arrayBuffer()).byteLength > 500, `the card’s ${f} is served (${type})`); }
  const mf = await (await get(cardF('manifest.webmanifest'))).json(); ok(mf.name === 'Pat Example · Peak Pickleball' && mf.start_url === CARDURL && mf.icons[0].src === cardF('icon.png'), 'its manifest: the name, the card as the start, Peak’s icon');
  ok((await get(cardF('p-0000000000000000.jpg'))).status === 404 && (await get(cardF('../qr.sqlite'))).status === 404 && (await get(ORIGIN + '/api/card.php?c=zzzzzz')).status === 404, 'a photo that isn’t the card’s, a strange file and an unknown card: 404');

  console.log('Save contact (the .vcf)');
  r = await get(cardF('vcf'), AND); const vb = Buffer.from(await r.arrayBuffer()), vcf = vb.toString('utf8');
  ok(r.status === 200 && /^text\/vcard; charset=utf-8$/.test(r.headers.get('content-type')) && /attachment; filename="pat-example\.vcf"/.test(r.headers.get('content-disposition') || ''), 'text/vcard, downloaded as pat-example.vcf');
  const lines = vcf.split('\r\n'); const unf = vcf.replace(/\r\n /g, '');
  ok(vcf.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n') && vcf.endsWith('END:VCARD\r\n') && !/[^\r]\n/.test(vcf) && lines.every((l) => Buffer.byteLength(l) <= 75), 'vCard 3.0, CRLF line endings, every line folded at 75 octets');
  ok(unf.includes('\r\nN:Example;Pat;;;\r\n') && unf.includes('\r\nFN:Pat Example\r\n') && unf.includes('\r\nORG:Peak Pickleball\r\n') && unf.includes('\r\nTITLE:Pickleball Pro\r\n') && unf.includes('\r\nTEL;TYPE=CELL,VOICE:(719) 555-0142\r\n')
    && unf.includes('\r\nEMAIL;TYPE=INTERNET,WORK:pat@example.com\r\n') && unf.includes('\r\nADR;TYPE=WORK:;;1730 Briargate Blvd;Colorado Springs;CO;80920;USA\r\n'), 'name, organisation Peak Pickleball, title, phone, email, Peak’s address');
  ok(/item1\.URL:https:\/\/peakpickleball\.us\r\nitem1\.X-ABLabel:Peak Pickleball/.test(unf) && unf.includes('URL:' + BOOK + '\r\n') && /X-ABLabel:Book a lesson/.test(unf) && /X-ABLabel:Instagram/.test(unf) && /X-ABLabel:DUPR/.test(unf) && unf.includes('URL:' + CARDURL + '\r\n'),
    'the links with their names: peakpickleball.us, Book a lesson, Instagram, DUPR, the card itself');
  ok(unf.includes('NOTE:Coach\\, 4.5 player\\; drills <script>alert(1)</script> & "fun".\\nSecond line.\r\n'), 'the bio as the note, commas, semicolons and line breaks escaped');
  const pm = unf.match(/\r\nPHOTO;ENCODING=b;TYPE=JPEG:([A-Za-z0-9+/=]+)\r\n/); const pb = pm ? Buffer.from(pm[1], 'base64') : Buffer.alloc(0);
  ok(pm && pb.equals(small) && pb.length < 40000 && !pb.includes(Buffer.from('Exif')), `the photo inside it: the 240 px square, ${pb.length} bytes, no EXIF`);

  console.log('Counting');
  const day = (await cam('qrone&id=' + ID)).card;
  ok(day.views === 1 && day.uniq === 1 && day.saves === 1, 'one open and one save counted so far (the files and manifest are not opens)');
  await get(CARDURL); await get(CARDURL, AND); await get(CARDURL, 'facebookexternalhit/1.1'); await get(CARDURL, 'curl/8.0'); await get(CARDURL, IPH, 'HEAD'); await get(cardF('vcf'), 'WhatsApp/2.0');
  one = await cam('qrone&id=' + ID);
  ok(one.card.views === 3 && one.card.uniq === 2 && one.card.saves === 1 && one.card.days.length === 1, 'opens 3, unique 2 (same phone twice), link previews, scripts and HEAD not counted, a bot’s vcf not counted');
  ok(!JSON.stringify([sql('SELECT * FROM card_day'), sql('SELECT * FROM scan_day'), sql('SELECT * FROM seen'), sql('SELECT * FROM meta')]).includes('127.0.0.1') && sql("SELECT h FROM seen WHERE id LIKE 'card:%'").every((x) => /^[0-9a-f]{32}$/.test(x.h)), 'only numbers per day and a daily hash: never an IP');
  r = await get(ORIGIN + '/api/qr-go.php?c=' + ID);
  ok(r.status === 302 && r.headers.get('location') === CARDURL, 'the QR code (the short link) opens the card page: a 302, so the details change without reprinting');
  ok((await cam('qrone&id=' + ID)).code.total === 1, 'and the scan is counted as for every code');

  console.log('Edit, pause, remove');
  const P1url = cardF(P1 + '.jpg');
  const png = execFileSync('php', ['-r', '$i = imagecreatetruecolor(300, 500); imagefill($i, 0, 0, imagecolorallocate($i, 35, 197, 226)); ob_start(); imagepng($i); echo base64_encode(ob_get_clean());'], { encoding: 'utf8' });
  let e = await cam('qrcardedit', { id: ID, phone: '719-555-0199', photo: 'data:image/png;base64,' + png, folder: 'Coaches' }); one = await cam('qrone&id=' + ID);
  const P2 = one.card.photo;
  ok(e.ok && P2 !== P1 && /^p-[a-f0-9]{16}$/.test(P2) && one.card.data.phone === '719-555-0199' && one.card.data.email === 'pat@example.com' && one.code.folder === 'Coaches', 'edit: the phone, a new photo under a NEW name, the folder; what wasn’t sent stays');
  ok((await get(P1url)).status === 404 && (await get(cardF(P2 + '.jpg'))).status === 200 && existsSync(join(LD, 'qr', 'card', P1 + '.jpg')), 'the old photo’s address stops (the file itself is left as it was, never overwritten); the new one is served');
  html = await (await get(CARDURL)).text(); ok(html.includes('tel:+17195550199') && html.includes(P2 + '.jpg') && !html.includes(P1), 'the card page shows the change at once');
  const ev = readFileSync(join(LD, 'qr', 'qr-events.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.id === ID);
  ok(ev[0].t === 'create' && ev[0].kind === 'card' && ev[0].by === 'Cammie Test' && ev.some((x) => x.t === 'edit' && x.kind === 'card' && Object.keys(x.changes).sort().join(',') === 'folder,phone,photo'), 'the history: made by Cammie, changed phone, photo, folder');
  e = await cam('qrcardedit', { id: ID, name: 'Pat Q. Example' }); ok(e.ok && (await cam('qrlist')).codes.find((c) => c.id === ID).title === 'Pat Q. Example', 'a new name renames the code in the list');
  ok((await cam('qredit', { id: ID, url: 'https://elsewhere.example' }))._status === 400 && (await get(ORIGIN + '/api/qr-go.php?c=' + ID)).headers.get('location') === CARDURL, 'the code of a card can’t be pointed elsewhere (it always opens the card)');
  ok((await cam('qrcardedit', { id: ID, photo: '' })).ok && !(await cam('qrone&id=' + ID)).card.photo && /class="ph none"/.test(await (await get(CARDURL)).text()), 'Take the photo off: the card shows the initials');
  ok((await cam('qrpause', { id: ID })).ok, 'pause');
  ok((await get(CARDURL)).status === 404 && /isn’t active/.test(await (await get(CARDURL)).text()) && (await get(cardF('vcf'))).status === 404 && (await get(ORIGIN + '/api/qr-go.php?c=' + ID)).status === 404, 'paused: the card, its contact file and its QR code show Peak’s “This code isn’t active”');
  const v0 = (await cam('qrone&id=' + ID)).card.views;
  const pv = await cam('qrcardprev&id=' + ID);
  ok(pv._status === 200 && /text\/html/.test(pv._type) && /Preview: this card is paused/.test(pv._text) && /<h1>Pat Q\. Example<\/h1>/.test(pv._text) && (await cam('qrone&id=' + ID)).card.views === v0, 'the maker’s Preview still shows a paused card (with a band saying so), and counts nothing');
  const mv = await fetch(API + '?action=qrcardimg&f=vcf&id=' + ID, { headers: { Cookie: cam.cookie() } }); ok(mv.status === 200 && /BEGIN:VCARD/.test(await mv.text()) && (await cam('qrone&id=' + ID)).card.saves === 1, 'the maker’s own contact file: not counted');
  ok((await cam('qrresume', { id: ID })).ok && (await get(CARDURL)).status === 200, 'turn back on: the card works again');
  ok((await cam('qrremove', { id: ID })).ok && (await get(CARDURL)).status === 404 && (await cam('qrcardedit', { id: ID, phone: '7195550000' }))._status === 400 && (await cam('qrback', { id: ID })).ok && (await get(CARDURL)).status === 200, 'Remove hides it (it stops) and refuses edits; Bring back');

  console.log('Drafts and J.A.R.V.I.S.');
  const D = await m('qrcardnew', { name: 'Draft Pro', title: 'Pickleball Pro', book: BOOK, draft: true });
  ok(D.ok && D.status === 'paused' && (await get(D.page)).status === 404 && (await m('qrone&id=' + D.id)).card.data.phone === '' && !(await m('qrone&id=' + D.id)).card.photo, 'a draft: made paused, so nothing shows; phone, email and photo left blank');
  const as = dphp(['as', 'Cammie Test', 'qrcardnew'], JSON.stringify({ name: 'Jarvis Made', draft: true }));
  ok(as.status === 0 && JSON.parse(as.stdout).ok && readFileSync(join(LD, 'qr', 'qr-events.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).some((x) => x.title === 'Jarvis Made' && x.via === 'J.A.R.V.I.S.' && x.by === 'Cammie Test'), 'php desk.php as (J.A.R.V.I.S.) may make a card as the person, marked via J.A.R.V.I.S.');
  ok((await cam('qrlist')).codes.filter((c) => c.kind === 'card').every((c) => 'photo' in c), 'the list carries each card’s photo name (for its row)');
  /* a link code is unchanged by all this */
  const L1 = await m('qrnew', { title: 'Plain link', url: 'https://peakpickleball.us/x' }); r = await get(ORIGIN + '/api/qr-go.php?c=' + L1.id);
  ok(r.status === 302 && r.headers.get('location') === 'https://peakpickleball.us/x' && (await m('qrcard&id=' + L1.id))._status === 404 && (await m('qrcardedit', { id: L1.id, name: 'x' }))._status === 400, 'a link code still goes where it points; it isn’t a card');
  await cam('qrcardedit', { id: ID, photo: 'data:image/jpeg;base64,' + JPG.toString('base64') });

  console.log('The screens');
  const CPORT = 9600 + Math.floor(Math.random() * 300);
  chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${CPORT}`, `--user-data-dir=${join(T, 'cdp')}`, 'about:blank'], { stdio: 'ignore' });
  let k = 0; const pend = new Map(), errors = [];
  let tg; for (let i = 0; i < 60 && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${CPORT}/json/list`)).json()).find((y) => y.type === 'page'); } catch {} if (!tg) await sleep(200); }
  ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((rs) => (ws.onopen = rs));
  const send = (mth, pr = {}) => new Promise((res) => { const i = ++k; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: mth, params: pr })); });
  ws.onmessage = (ev2) => { const x = JSON.parse(ev2.data); if (x.method === 'Runtime.exceptionThrown') errors.push(x.params.exceptionDetails.exception?.description || x.params.exceptionDetails.text); if (x.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); if (x.id && pend.has(x.id)) { pend.get(x.id)(x.result || {}); pend.delete(x.id); } };
  const js = async (ex) => (await send('Runtime.evaluate', { expression: ex, awaitPromise: true, returnByValue: true })).result?.value;
  const waitFor = async (ex, lab, ms = 15000) => { for (let i = 0; i < ms; i += 150) { if (await js(ex)) return true; await sleep(150); } throw new Error('timeout: ' + lab); };
  const shot = async (n, full = false) => { let clip; if (full) { const h = await js('Math.ceil(document.documentElement.scrollHeight)'), w = await js('innerWidth'); clip = { x: 0, y: 0, width: w, height: Math.min(h, 4000), scale: 1 }; }
    writeFileSync(join(ROOT, 'tests', n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip, captureBeyondViewport: true } : {}) })).data, 'base64')); };
  const fits = `document.documentElement.scrollWidth<=innerWidth+1`;
  const size = (w, h, mob) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : 1, mobile: mob });
  await send('Page.enable'); await send('Runtime.enable');
  await size(390, 844, true);
  await send('Page.navigate', { url: ORIGIN + '/qr/' }); await waitFor(`!!document.querySelector('.signin input')`, 'sent to sign in');
  await js(`(()=>{const i=document.querySelector('.signin input');i.value='${CAMMIE}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`location.pathname==='/qr/'&&!!document.querySelector('#list .row')`, 'the QR list as Cammie');
  ok(await js(`(()=>{const r=document.querySelector('#list .row[data-id="${ID}"]');return !!r&&/Business card/.test(r.textContent)&&!!r.querySelector('img.thumb.round')})()`), 'the list: the card’s row says Business card, with the round photo');
  await js(`document.querySelector('[data-view="cards"]').click()`); await sleep(150);
  ok(await js(`[...document.querySelectorAll('#list .row')].every(r=>/Business card/.test(r.textContent))&&document.querySelectorAll('#list .row').length===3`), 'the Business cards filter shows the cards only');
  await shot('card-list-phone.png');
  await js(`document.querySelector('[data-view="all"]').click();document.getElementById('newbtn').click()`); await sleep(200);
  ok(await js(`!!document.querySelector('form[data-form="new"] [data-kind="card"]')&&document.querySelector('[data-kind="url"]').getAttribute('aria-pressed')==='true'`), '+ New code: Link (picked) or Digital business card');
  await js(`document.querySelector('form[data-form="new"] [data-kind="card"]').click()`); await waitFor(`!!document.querySelector('form[data-form="cardnew"]')`, 'the card form');
  ok(await js(`(()=>{const f=document.querySelector('form[data-form="cardnew"]');return f.querySelector('[name=title]').value==='Pickleball Pro'&&f.querySelector('[name=folder]').value==='Pros'&&!!f.querySelector('[name=bio]')&&!!f.querySelector('[name=draft]')&&['name','phone','email','book','site','ig','fb','other'].every(k=>!!f.querySelector('[name='+k+']'))})()`), 'the card form: name, title (Pickleball Pro), photo, phone, email, Book a lesson, website, Instagram, Facebook, DUPR, bio, folder Pros, draft');
  /* a photo picked as a person would (a File in the file input) */
  await js(`(async()=>{const c=document.createElement('canvas');c.width=900;c.height=1200;const x=c.getContext('2d');x.fillStyle='#1F3D67';x.fillRect(0,0,900,1200);x.fillStyle='#e8c9a8';x.beginPath();x.arc(450,480,230,0,7);x.fill();x.fillStyle='#23C5E2';x.fillRect(150,820,600,380);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',0.9));const dt=new DataTransfer();dt.items.add(new File([b],'me.jpg',{type:'image/jpeg'}));const i=document.getElementById('cardphotofile');i.files=dt.files;i.dispatchEvent(new Event('change'));return 1})()`);
  await waitFor(`(()=>{const i=document.querySelector('.cph img');return !i.hidden&&/^data:image\\/jpeg/.test(i.src)})()`, 'the photo picked');
  await js(`(()=>{const f=document.querySelector('form[data-form="cardnew"]'),s=(k,v)=>{f.querySelector('[name='+k+']').value=v};s('name','Screen Pro');s('phone','719 555 0123');s('email','screen@example.com');s('book',${JSON.stringify(BOOK)});s('ig','@screenpro');s('other','https://dashboard.dupr.com/x');s('bio','Ten years of coaching. Beginners welcome.');return 1})()`);
  ok(await js(fits), 'the card form fits a phone'); await shot('card-form-phone.png', true);
  await js(`document.querySelector('form[data-form="cardnew"]').dispatchEvent(new Event('submit',{cancelable:true}))`);
  await waitFor(`/^#c\\/[a-z0-9]{6}$/.test(location.hash)&&!!document.getElementById('qrprev')&&!!document.getElementById('cardpage')`, 'the new card’s page');
  const SID = await js(`location.hash.slice(3)`), SSHORT = ORIGIN + '/api/qr-go.php?c=' + SID;
  ok(await jsUntilish(`document.getElementById('shortlink').textContent===${JSON.stringify(SSHORT)}&&/card\\.php\\?c=${SID}/.test(document.getElementById('cardpage').textContent)&&!!document.getElementById('cardstats')&&!!document.getElementById('cardprev')&&!!document.getElementById('cardvcf')&&/Business card/.test(document.querySelector('main').textContent)`),
    'its page: the short link, the card page, Preview, the contact file, card opens and saves, Business card');
  const S1 = await m('qrone&id=' + SID); ok(S1.card.data.phone === '719 555 0123' && /^p-[a-f0-9]{16}$/.test(S1.card.photo) && S1.card.data.ig === 'https://www.instagram.com/screenpro', 'made from the page, with the photo');
  const readBack = (dataUrl) => { const p = pngjs.PNG.sync.read(Buffer.from(dataUrl.split(',')[1], 'base64')); const q = jsQR(new Uint8ClampedArray(p.data), p.width, p.height); return q ? q.data : null; };
  ok(readBack(await js(`document.getElementById('qrprev').toDataURL('image/png')`)) === SSHORT, 'its QR code (Peak style) reads back as the short link, which opens the card');
  await js(`document.querySelector('[data-preset="navy"]').click()`); await sleep(250);
  ok(readBack(await js(`document.getElementById('qrprev').toDataURL('image/png')`)) === SSHORT && !(await js(`document.getElementById('dlpng').disabled`)) && !(await js(`document.getElementById('dlsvg').disabled`)), 'Peak style, navy: still reads back; PNG and SVG downloads on');
  ok(await js(fits), 'the card’s code page fits a phone'); await shot('card-code-phone.png', true);
  await size(1440, 900, false); await sleep(300); ok(await js(fits), 'and a computer'); await shot('card-code-1440.png', true);
  await js(`document.getElementById('editbtn').click()`); await waitFor(`!!document.querySelector('form[data-form="cardedit"]')`, 'the edit form');
  ok(await js(`document.querySelector('form[data-form="cardedit"] [name=name]').value==='Screen Pro'&&!document.querySelector('.cph img').hidden&&/card=|qrcardimg/.test(document.querySelector('.cph img').src)`), 'Edit opens the card form with its details and photo');
  await js(`(()=>{const f=document.querySelector('form[data-form="cardedit"]');f.querySelector('[name=title]').value='Head Pro';f.dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`!document.querySelector('form[data-form="cardedit"]')`, 'saved'); await sleep(400);
  ok((await m('qrone&id=' + SID)).card.data.title === 'Head Pro', 'saved from the page');
  await shot('card-form-1440.png');
  /* the card page itself, as people see it */
  for (const [w, h, mob, nm] of [[390, 844, true, 'card-page-390.png'], [1440, 900, false, 'card-page-1440.png']]) {
    await size(w, h, mob); await send('Page.navigate', { url: ORIGIN + '/api/card.php?c=' + SID }); await waitFor(`!!document.getElementById('save')&&document.querySelector('img.ph')?.complete`, 'the card page');
    const v = await js(`(()=>{const s=document.getElementById('save').getBoundingClientRect(),p=document.querySelector('img.ph');return {fits:${fits},save:s.width>=200&&s.height>=52&&s.top<innerHeight,ph:p.naturalWidth>100,acts:document.querySelectorAll('.act').length,soc:document.querySelectorAll('.soc').length,logo:document.querySelector('.hd img').naturalWidth>100}})()`);
    ok(v.fits && v.save && v.ph && v.acts === 3 && v.soc === 2 && v.logo, `the card page at ${w}px: fits, the photo and Peak logo load, Save contact big and above the fold, Call / Email / Book a lesson, Instagram and DUPR` + (v.fits && v.save ? '' : ' ' + JSON.stringify(v)));
    await shot(nm, true);
  }
  await size(390, 844, true); await send('Page.navigate', { url: ORIGIN + '/api/card.php?c=' + D.id }); await sleep(400);
  ok(await js(`/isn’t active/.test(document.body.textContent)`), 'a draft’s card page: “This code isn’t active”');
  await send('Page.navigate', { url: ORIGIN + '/api/desk.php?action=qrcardprev&id=' + D.id }); await sleep(500);
  ok(await js(`/Preview: this card is paused/.test(document.body.textContent)&&/Draft Pro/.test(document.querySelector('h1').textContent)`), 'its Preview from the maker (signed in)'); await shot('card-preview-draft-390.png', true);
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  async function jsUntilish(ex, ms = 8000) { for (let i = 0; i < ms; i += 150) { if (await js(ex)) return true; await sleep(150); } return false; }
} catch (e) { failN++; console.log('  FAIL threw: ' + e.stack); }
finally {
  try { ws && ws.close(); } catch {} try { chrome && chrome.kill(); } catch {} try { server && server.kill(); } catch {}
  await sleep(300); try { rmSync(T, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); } catch {}
}
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
