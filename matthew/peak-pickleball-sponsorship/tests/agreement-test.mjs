/* My agreements tests (17 Dec 2026): Matthew's own services agreement with Peak (api/desk-agreement.php, api/agreement-sign.php, agreement/).
   A fresh copy of desk-data-local in Temp and its own agreements folder, its own PHP test server on a free port, a stand-in for Microsoft on
   127.0.0.1 (records what it is given; nothing reaches Microsoft) and a stand-in for J.A.R.V.I.S.'s jvdesk.php (writes what it is given to a file).
   Nobody is emailed. Covers: privacy (signed out, staff, Scott's own desk sign-in, an apps account, Claude Check, See someone's home both ways,
   J.A.R.V.I.S.), the order (Matthew never before Scott; nobody twice), the words' fingerprint (a page on other words, words changed on disk),
   typed and drawn signatures, the expired and replaced links, the PDF (both signatures, the signing record), Send copy to Scott (only on go).
     node tests/agreement-test.mjs */
import { spawn, execFileSync, execFile } from 'node:child_process';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdtempSync, cpSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/');
const MD = join(ROOT, 'contracts/matthew-peak-services/peak-services-agreement-2026-12-17.md');
const LD = mkdtempSync(join(tmpdir(), 'agrdesk-')).replace(/\\/g, '/'), AGD = mkdtempSync(join(tmpdir(), 'agrdata-')).replace(/\\/g, '/'), MAILD = mkdtempSync(join(tmpdir(), 'agrmail-')).replace(/\\/g, '/');
for (const f of ['seed.json', 'expo-seed.json', 'peak-records.json', 'accounts.json', 'scans.json']) if (existsSync(join(ROOT, 'desk-data-local', f))) copyFileSync(join(ROOT, 'desk-data-local', f), join(LD, f));
mkdirSync(join(LD, 'deals'), { recursive: true, mode: 0o700 });
const WEB = join(LD, 'web'); mkdirSync(WEB); cpSync(join(ROOT, 'app/api'), join(WEB, 'api'), { recursive: true });
for (const d of ['home', 'agreement', 'fonts']) cpSync(join(ROOT, 'app', d), join(WEB, d), { recursive: true });
copyFileSync(join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv-lib.php'), join(WEB, 'api', 'jv-lib.php'));
let pass = 0, failN = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { failN++; console.log('  FAIL ' + m); } };
/* the Microsoft stand-in (sendMail only) */
writeFileSync(join(MAILD, 'app.json'), JSON.stringify({ client_id: '11111111-2222-3333-4444-555555555555', tenant: '66666666-7777-8888-9999-000000000000', secret: 'mock-secret-not-real' }));
const GM = { sent: [], boxes: [] };
const gmock = http.createServer((req, res) => { let bd = ''; req.on('data', (d) => (bd += d)); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), j = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.method === 'POST' && /\/oauth2\/v2.0\/token$/.test(u.pathname)) return j(200, { access_token: 'AT-2', refresh_token: 'RT-2', expires_in: 3600 });
  const bm = u.pathname.match(/^\/graph\/v1.0\/(me|users\/([^/]+))(\/.*)$/), box = bm ? (bm[2] ? decodeURIComponent(bm[2]).toLowerCase() : 'me') : '', rest = bm ? bm[3] : '';
  if (req.method === 'POST' && rest === '/sendMail') { GM.sent.push(JSON.parse(bd || '{}')); GM.boxes.push(box); res.writeHead(202); return res.end(); }
  j(404, { error: { code: 'NotFound' } }); }); });
await new Promise((r) => gmock.listen(0, '127.0.0.1', r));
const PORT = 9300 + Math.floor(Math.random() * 500), ORIGIN = `http://127.0.0.1:${PORT}`, API = ORIGIN + '/api/desk.php', SIGN = ORIGIN + '/api/agreement-sign.php';
const env = { ...process.env, DESK_DATA: LD, AG_DATA: AGD, AG_SIGN_BASE: SIGN, DESK_CAL_DEFAULT: 'off', DESK_CAL_TTL: '0', DESK_JV_TOOL: join(LD, 'jvfake.php'),
  DESK_PEAK_MAIL_LIB: join(ROOT, 'mail/public/lib.php'), PEAK_MAIL_DATA: MAILD, PEAK_MAIL_MOCK: 'http://127.0.0.1:' + gmock.address().port, DESK_MAIL_FILE: join(LD, 'mail-out.jsonl'),
  DESK_LOOKUP_NOKICK: '1', DESK_AUTOCLOSE_NOKICK: '1', PEAK_HANDOFF_KEY: join(LD, 'peak-handoff', 'handoff.key') };
writeFileSync(join(LD, 'jvfake.php'), '<?php $t = stream_get_contents(STDIN); file_put_contents(getenv("DESK_DATA") . "/jv-out.jsonl", json_encode(["argv" => array_slice($argv, 1), "text" => $t]) . "\\n", FILE_APPEND); exit(0);');
execFileSync('php', ['-r', 'require getenv("LIB"); pmW("ms.json", ["email" => "matthewsharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "tok" => pmSeal(["r" => "RT-1", "a" => "AT-1", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } });
const php = (args, input) => execFileSync('php', [join(WEB, 'api/desk.php'), ...args], { encoding: 'utf8', env, input });
const phpTry = (args, input) => { try { return { code: 0, out: php(args, input) }; } catch (e) { return { code: e.status, out: String(e.stdout || '') }; } };
const addAccount = (name, role) => php(['addaccount', name, role]).match(/(\d{6})/)[1];
function client(extra = {}) { let ck = ''; return async (action, body, q = '') => {
  const r = await fetch(`${API}?action=${action}${q}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json', 'X-Desk': '1' } : {}), ...(ck ? { Cookie: ck } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0];
  const ct = r.headers.get('content-type') || ''; if (/pdf/.test(ct)) { const b = Buffer.from(await r.arrayBuffer()); return { _status: r.status, _pdf: b }; }
  const j = await r.json().catch(() => ({})); j._status = r.status; return j; }; }
/* a signature PNG: a white box with dark strokes (what a canvas gives, as far as the server checks) */
const sigPng = (lines = 6) => 'data:image/png;base64,' + execFileSync('php', ['-r', '$i=imagecreatetruecolor(500,150);imagefill($i,0,0,imagecolorallocate($i,255,255,255));imagesetthickness($i,6);$k=imagecolorallocate($i,17,17,17);for($n=0;$n<(int)$argv[1];$n++)imageline($i,20+$n*60,120,60+$n*60,30,$k);ob_start();imagepng($i);echo base64_encode(ob_get_clean());', String(lines)], { encoding: 'utf8' });
const blankPng = () => 'data:image/png;base64,' + execFileSync('php', ['-r', '$i=imagecreatetruecolor(500,150);imagefill($i,0,0,imagecolorallocate($i,255,255,255));ob_start();imagepng($i);echo base64_encode(ob_get_clean());'], { encoding: 'utf8' });
const page = async (tok, form, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1') => {
  const r = await fetch(`${SIGN}?t=${tok}`, { method: form ? 'POST' : 'GET', headers: { 'User-Agent': ua, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form).toString() : undefined });
  return { status: r.status, html: await r.text() }; };
const ftOf = (html) => (html.match(/name="ft" value="([a-f0-9]+)"/) || [])[1] || '';
const agJ = () => JSON.parse(readFileSync(join(AGD, 'agreements.json'), 'utf8'));
const jv = () => existsSync(join(LD, 'jv-out.jsonl')) ? readFileSync(join(LD, 'jv-out.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
/* the PDF's words: every Flate stream inflated, the text runs read out */
const pdfText = (b) => { const s = b.toString('latin1'); let out = ''; const re = /stream\n([\s\S]*?)\nendstream/g; let m;
  while ((m = re.exec(s))) { try { const t = zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'); out += (t.match(/\((?:[^()\\]|\\.)*\)\s*Tj/g) || []).map((x) => x.replace(/\)\s*Tj$/, '').slice(1).replace(/\\(.)/g, '$1')).join(' ') + '\n'; } catch {} }
  return out; };

let server;
process.on('exit', () => { try { gmock.close(); server && server.kill(); } catch {} for (const d of [LD, AGD, MAILD]) try { rmSync(d, { recursive: true, force: true }); } catch {} });
try {
  php(['check']);
  const MM = addAccount('Matthew Sharpe', 'admin'), SELL = addAccount('Test Seller', 'seller'), CHECK = addAccount('Claude Check', 'admin'), SCOTTD = addAccount('Scott Wilson', 'admin'),
    BRAN = addAccount('Brandon Long', 'admin'), TYL = addAccount('Tyler', 'apps'), CAI = addAccount('Cai', 'research');
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', WEB], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(API + '?action=me'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

  console.log('Making the agreement (the server only)');
  const text = readFileSync(MD, 'utf8'), th = crypto.createHash('sha256').update(text.replace(/\r\n?/g, '\n')).digest('hex');
  let r = JSON.parse(php(['agrnew', 'peak-services-agreement-2026-12-17.md'], text));
  ok(r.ok && r.th === th && /\?t=[a-f0-9]{64}$/.test(r.link), 'agrnew: the words in, their SHA-256 kept, a 64-character link made');
  const tok1 = r.link.split('t=')[1];
  let x = phpTry(['agrnew'], text); ok(x.code !== 0 && /already out/.test(x.out), 'a second one is refused while one is out');
  r = JSON.parse(php(['agrnew', 'peak-services-agreement-2026-12-17.md', '--replace'], text)); const tok = r.link.split('t=')[1], id = r.id;
  ok(r.ok && tok !== tok1, '--replace: a new link');
  let p = await page(tok1); ok(p.status === 200 && /no longer works/.test(p.html) && !/name="ft"/.test(p.html), 'the replaced link no longer signs');
  ok(!existsSync(join(LD, 'contracts.json')) || !readFileSync(join(LD, 'contracts.json'), 'utf8').includes(tok), 'kept outside the desk’s contracts');
  ok(!readdirSync(LD).some((f) => /agreement/.test(f)) && existsSync(join(AGD, 'agreements.json')), 'kept in its own folder, not in the desk’s data');
  ok(GM.sent.length === 0 && !existsSync(join(LD, 'mail-out.jsonl')), 'nothing emailed when the agreement is made');

  console.log('Privacy');
  const mm = client(); await mm('signin', { code: MM });
  const out = client(); ok((await out('agr'))._status === 401, 'signed out: 401');
  const who = [['a seller', SELL], ['Claude Check', CHECK], ['Scott’s own desk sign-in', SCOTTD], ['Brandon', BRAN], ['Tyler (apps)', TYL], ['Cai (research)', CAI]];
  for (const [n, code] of who) {
    const c = client(); await c('signin', { code }); const me = await c('me');
    ok(!(me.tiles || []).some((t) => t.k === 'agreements') && !/agreement/i.test(JSON.stringify(me.tiles || [])), 'no My agreements tile for ' + n);
    const a = [await c('agr'), await c('agrpdf', null, '&id=' + id), await c('agrsign', { id, th, typed: 'X Y', agree: 1, sig: sigPng() }), await c('agrsend', { id, go: true })];
    ok(a.every((y) => y._status === 403) && !a.some((y) => JSON.stringify(y).includes(tok)), 'the API answers ' + n + ' 403 (read, PDF, sign, send)');
  }
  for (const as of ['Test Seller', 'Tyler', 'Matthew Sharpe']) {
    const va = client({ 'X-View-As': as }); await va('signin', { code: MM }); const me = await va('me');
    ok(!(me.tiles || []).some((t) => t.k === 'agreements') && (await va('agr'))._status >= 403 && (await va('agrsign', { id, th }))._status >= 403, 'Matthew seeing ' + as + '’s home: no tile, the API refuses');
  }
  { const vs = client({ 'X-View-As': 'Matthew Sharpe' }); await vs('signin', { code: SELL }); ok(!((await vs('me')).tiles || []).some((t) => t.k === 'agreements') && (await vs('agr'))._status === 403, 'a seller sending X-View-As: Matthew Sharpe gets 403'); }
  for (const act of ['agr', 'agrsign', 'agrsend']) { const z = await new Promise((res) => { const pr = execFile('php', [join(WEB, 'api/desk.php'), 'as', 'Matthew Sharpe', act], { env }, (e, so) => res({ code: e ? e.code : 0, out: so })); pr.stdin.end(JSON.stringify({ id, go: true })); });
    ok(z.code !== 0 && !z.out.includes(tok), 'never through J.A.R.V.I.S. (php desk.php as Matthew ' + act + ')'); }
  const MT = ((await mm('me')).tiles || []).find((t) => t.k === 'agreements');
  ok(MT && MT.href === '../agreement/' && MT.n.state === 'open' && MT.n.who === 'Scott Wilson', 'Matthew’s own home: My agreements, waiting on Scott');
  let A = await mm('agr'); ok(A.ok && A.state === 'open' && A.link === SIGN + '?t=' + tok && A.th === th && /services agreement/.test(A.html) && A.parties.peak.email === 'scottwilson@peakpickleball.us', 'Matthew’s page: the link to forward, the words, the fingerprint');

  console.log('The order');
  r = await mm('agrsign', { id, th, typed: 'Matthew Sharpe', title: 'd/b/a Traverse Platforms', agree: 1, sig: sigPng() });
  ok(r._status === 409 && /Scott has not signed/.test(r.error), 'Matthew cannot countersign before Scott');
  ok((await mm('agrsend', { id, go: true }))._status === 409 && GM.sent.length === 0, 'nothing to send before both signed');
  ok((await fetch(`${SIGN}?t=${tok}&pdf=1`)).status === 404, 'no PDF on Scott’s link yet');
  ok((await page('0'.repeat(64))).status === 404 && (await page('abc')).status === 404, 'a wrong token: 404');

  console.log('Scott’s page');
  p = await page(tok);
  ok(p.status === 200 && p.html.includes('Peak Pickleball services agreement') && p.html.includes('1.3 Traverse is an independent contractor') && p.html.includes('<b>$300 per week</b>') && /value="Scott Wilson"/.test(p.html) && /value="Owner"/.test(p.html), 'the whole agreement, his name and title filled in');
  ok(/Type it for me/.test(p.html) && /Draw it/.test(p.html) && /I agree to sign electronically/.test(p.html) && /data-sigtable/.test(p.html), 'Type it for me or Draw it, and the electronic-signature tick');
  ok(!/peak-desk|desk\.php|My agreements|My commissions/i.test(p.html.replace(/data:[^"]+/g, '')), 'nothing of the desk on it (no desk address, no link back to Matthew’s page)');
  const ft = ftOf(p.html), base = { ft, th, typed: 'Scott Wilson', title: 'Owner', agree: '1', sigm: 'drawn', sig: sigPng() };
  p = await page(tok, { ...base, th: 'f'.repeat(64) }); ok(/changed while you had it open/.test(p.html) && !agJ().a[id].scott, 'a page on other words is refused (fingerprint mismatch)');
  { const keep = readFileSync(join(AGD, 'agreements.json'), 'utf8'); const J = JSON.parse(keep); J.a[id].text += ' '; writeFileSync(join(AGD, 'agreements.json'), JSON.stringify(J));
    p = await page(tok, base); ok(/changed while you had it open/.test(p.html) && !agJ().a[id].scott, 'words changed on the server since: refused'); writeFileSync(join(AGD, 'agreements.json'), keep); }
  p = await page(tok, { ...base, agree: '' }); ok(/I agree to sign electronically/.test(p.html) && /class="err"/.test(p.html) && !agJ().a[id].scott, 'no tick: not signed');
  p = await page(tok, { ...base, sig: blankPng(), sigm: 'typed', sigtext: 'Scott Wilson' }); ok(/came through blank/.test(p.html) && !agJ().a[id].scott, 'typed: a blank signature is refused');
  p = await page(tok, { ...base, sigm: 'typed', sigtext: 'Someone Else' }); ok(/must be the name you typed/.test(p.html) && !agJ().a[id].scott, 'typed: the signature must be the name typed');
  p = await page(tok, { ...base, typed: 'S', sigm: 'typed', sigtext: 'S' }); ok(/full name/.test(p.html) && !agJ().a[id].scott, 'typed: one letter is not a name');
  p = await page(tok, { ...base, typed: '12', sigm: 'typed', sigtext: '12' }); ok(/full name/.test(p.html) && !agJ().a[id].scott, 'typed: no letters is not a name');
  { const keep = readFileSync(join(AGD, 'agreements.json'), 'utf8'); const J = JSON.parse(keep); J.a[id].exp = 1000; writeFileSync(join(AGD, 'agreements.json'), JSON.stringify(J));
    p = await page(tok); const p2 = await page(tok, base); ok(/expired/.test(p.html) && !/name="ft"/.test(p.html) && /expired/.test(p2.html) && !agJ().a[id].scott, 'an expired link shows that and does not sign');
    ok((await mm('agr')).state === 'expired', 'Matthew’s page says it expired'); writeFileSync(join(AGD, 'agreements.json'), keep); }
  const jv0 = jv().length;
  p = await page(tok, { ...base, sigm: 'typed', sigtext: 'Scott Wilson' });
  const S = agJ().a[id].scott;
  ok(/Signed\./.test(p.html) && S && S.method === 'typed' && S.typed === 'Scott Wilson' && S.title === 'Owner' && S.th === th && S.ip === '127.0.0.1' && S.device === 'iPhone, Safari' && /iPhone/.test(S.ua) && S.at > 0, 'Scott signs (typed): the time, IP, device, browser, method and fingerprint kept');
  ok(existsSync(join(AGD, S.sig)), 'his signature saved beside it');
  ok(jv().length === jv0 + 1 && /Scott Wilson signed your Peak services agreement/.test(jv()[jv0].text), 'Matthew hears it from J.A.R.V.I.S. (his own thread)');
  ok(GM.sent.length === 0 && !existsSync(join(LD, 'mail-out.jsonl')), 'no email to anyone');
  p = await page(tok, base); ok(/Signed\. Thank you!/.test(p.html) && agJ().a[id].scott.at === S.at && !/name="ft"/.test(p.html), 'Scott cannot sign twice: the link is read only');
  ok(/data-sig="scott"><img class="sig"/.test(p.html) && /Not signed yet/.test(p.html), 'his copy shows his signature in Section 7, Matthew’s not yet');

  console.log('Matthew countersigns');
  ok(((await mm('me')).tiles || []).find((t) => t.k === 'agreements').n.state === 'countersign', 'his tile: yours to countersign');
  A = await mm('agr'); ok(A.state === 'countersign' && A.scott.method === 'typed' && /^data:image\/png/.test(A.scott.sig) && /Typed/.test(A.scott.how), 'his page shows Scott’s signature and how he signed');
  r = await mm('agrsign', { id, th: '0'.repeat(64), typed: 'Matthew Sharpe', title: 'd/b/a Traverse Platforms', agree: 1, sig: sigPng() }); ok(r._status === 409 && /changed/.test(r.error), 'a wrong fingerprint is refused');
  r = await mm('agrsign', { id, th, typed: 'Matthew Sharpe', title: 'd/b/a Traverse Platforms', agree: 0, sig: sigPng() }); ok(r._status === 400 && !agJ().a[id].matthew, 'no tick: not signed');
  r = await mm('agrsign', { id, th, typed: 'Matthew Sharpe', title: 'd/b/a Traverse Platforms', agree: 1, sigm: 'drawn', sig: sigPng(3) });
  ok(r.ok && r.state === 'final' && r.matthew.method === 'drawn' && r.pdf, 'Matthew countersigns (drawn): final');
  r = await mm('agrsign', { id, th, typed: 'Matthew Sharpe', title: 'd/b/a Traverse Platforms', agree: 1, sig: sigPng() }); ok(r._status === 409, 'not twice');
  const pdf = await mm('agrpdf', null, '&id=' + id); const T = pdf._pdf ? pdfText(pdf._pdf) : '';
  ok(pdf._status === 200 && pdf._pdf.slice(0, 5).toString() === '%PDF-', 'the signed PDF downloads from his page');
  ok(/Peak Pickleball services agreement/.test(T) && /independent contractor/.test(T) && T.includes(th) && /Date signed:/.test(T) && /\/Subtype \/Image/.test(pdf._pdf.toString('latin1')) && (pdf._pdf.toString('latin1').match(/\/Subtype \/Image/g) || []).length === 2, 'the PDF: the words, the fingerprint, the dates, both signatures');
  ok(/SIGNING RECORD/.test(T) && /IP address:/.test(T) && /127\.0\.0\.1/.test(T) && /iPhone, Safari/.test(T) && /Typed: the signer typed/.test(T) && /Drawn: the signer drew/.test(T) && /Signature \(typed\)/.test(T) && /Signature \(drawn\)/.test(T), 'the signing record page: who, when, IP, device, typed or drawn');
  const sp = await fetch(`${SIGN}?t=${tok}&pdf=1`); const sb = Buffer.from(await sp.arrayBuffer());
  ok(sp.status === 200 && sb.equals(pdf._pdf), 'Scott downloads the same PDF from his link');
  p = await page(tok); ok(/Signed by both/.test(p.html) && /pdf=1/.test(p.html) && /data-sig="matthew"><img/.test(p.html), 'Scott’s link: signed by both, the PDF');
  ok(GM.sent.length === 0, 'still nothing emailed');

  console.log('Send copy to Scott (only when Matthew presses it)');
  r = await mm('agrsend', { id }); ok(r._status === 400 && GM.sent.length === 0, 'without his press: nothing');
  r = await mm('agrsend', { id, go: true });
  const msg = GM.sent[0] && GM.sent[0].message;
  ok(r.ok && r.copy && GM.sent.length === 1 && GM.boxes[0] === 'me' && msg.toRecipients[0].emailAddress.address === 'scottwilson@peakpickleball.us' && msg.body.content.includes(SIGN + '?t=' + tok), 'his press: one email to Scott from his own Peak mailbox (not Peak Partnerships), with the link');

  console.log('Matthew’s page');
  const html = readFileSync(join(ROOT, 'app/agreement/index.html'), 'utf8'), js = html.match(/<script>\n\(function[\s\S]*?<\/script>/)[0].replace(/<\/?script>/g, '');
  try { new Function(js); ok(true, 'the page’s script parses'); } catch (e) { ok(false, 'the page’s script parses: ' + e.message); }
  ok(/action=agr'/.test(html) && /agrsign/.test(html) && /Type it for me/.test(html) && /great-vibes\.woff2/.test(html) && !/https?:\/\/fonts\./.test(html), 'type or draw there too, its font self-hosted');
} catch (e) { failN++; console.log('  FAIL (threw) ' + (e && e.stack || e)); }
console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
