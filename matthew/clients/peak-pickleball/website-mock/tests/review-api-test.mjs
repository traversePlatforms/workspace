// Peak website mock: review mode API and gate checks (15 Dec 2026). Run: node tests/review-api-test.mjs   (from website-mock/; needs php)
// Starts php's test server on the real gate.php + review-api.php with a throwaway private folder (test codes made here, never the real ones),
// then checks: sign-in per person, review mode on/off and the injected tags, the API's create/edit/reply/status/delete/done rules,
// CSRF (token, Origin, Sec-Fetch-Site, JSON only), limits, the Markdown export, and Matthew's own sign-in (a stand-in ownAnchor).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pmr-'));
const P = path.join(tmp, 'private'); fs.mkdirSync(path.join(P, 'data'), { recursive: true });
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const MCODE = crypto.randomBytes(9).toString('hex'), CCODE = crypto.randomBytes(9).toString('hex');
const CONF = `<?php return ['code_hash' => '${sha('pm|' + MCODE)}', 'review' => ['cammie' => '${sha('pmr|' + CCODE)}']];`;
fs.writeFileSync(path.join(P, 'config.php'), CONF);
// 16 Dec: the Peak home's handoff key (made up here, as the desk makes its own on the server)
const HKEY = crypto.randomBytes(32).toString('hex'), HKF = path.join(tmp, 'handoff.key'); fs.writeFileSync(HKF, HKEY);
fs.symlinkSync(dir, path.join(P, 'site'));
fs.symlinkSync(path.join(dir, 'server', 'review-api.php'), path.join(P, 'review-api.php'));
const own = path.join(tmp, 'owner.php');
fs.writeFileSync(own, "<?php function ownAnchor(string $a): ?string { return ($_COOKIE['stubown'] ?? '') === 'yes' && !isset($_COOKIE['own_out_' . $a]) ? 'jarvis' : null; }\nfunction ownSignedOut(string $a, string $w = ''): void {}\nfunction ownClearOut(string $a): void {}\n");
const router = path.join(tmp, 'router.php');
fs.writeFileSync(router, `<?php $_SERVER['SCRIPT_NAME'] = '/peak-site-mock-3384b5/index.php'; require ${JSON.stringify(path.join(dir, 'server', 'gate.php'))};`);
const PORT = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, router], { env: { ...process.env, PM_PRIVATE: P, OWNER_SIGNIN: own, PM_HANDOFF_KEY: HKF }, stdio: ['ignore', 'ignore', 'pipe'] });
let srvErr = ''; srv.stderr.on('data', (d) => { srvErr += d; });
const B = `http://127.0.0.1:${PORT}/peak-site-mock-3384b5/`;

let bad = 0, good = 0;
const ok = (c, m) => { if (c) good++; else { bad++; console.log('FAIL', m); } };
async function req(url, { cookie = '', method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(url.startsWith('http') ? url : B + url, { method, redirect: 'manual', headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers }, body });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (e) { /* html */ }
  const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, text, json, headers: r.headers, set };
}
const cookieOf = (set, name) => { for (const s of set) { const m = s.match(new RegExp('^' + name + '=([^;]*)')); if (m) return m[1]; } return null; };
async function signIn(code) {
  const r = await req('', { method: 'POST', body: new URLSearchParams({ code }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  return { r, cookie: 'pm_s=' + cookieOf(r.set, 'pm_s') };
}
const tokenOf = (html) => (html.match(/data-token="([0-9a-f]{64})"/) || [])[1];
const post = (cookie, token, body, headers = {}) => req('?review-api=1', { method: 'POST', cookie, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', 'X-Review-Token': token, ...headers } });

try {
  for (let i = 0; i < 50; i++) { try { await fetch(B); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }

  // signed out
  let r = await req('');
  ok(r.status === 200 && r.text.includes('Private preview'), 'signed out: sign-in form');
  r = await req('?review-api=1'); ok(r.status === 401, 'signed out: API 401');
  r = await req('?review-export=md'); ok(r.status === 401, 'signed out: export 401');
  r = await req('', { method: 'POST', body: new URLSearchParams({ code: 'nope' }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  ok(r.status === 401, 'wrong code 401');

  // Matthew: clean by default, ?review=1 on, ?review=0 leaves the pill
  const M = await signIn(MCODE); ok(M.r.status === 303 && M.cookie.length > 60, 'Matthew signs in');
  r = await req('index.html', { cookie: M.cookie });
  ok(r.status === 200 && !r.text.includes('review.js') && r.headers.get('cache-control') === 'no-store', 'Matthew: clean page by default');
  r = await req('memberships.html?review=1', { cookie: M.cookie });
  ok(r.status === 303 && r.headers.get('location') === '/peak-site-mock-3384b5/memberships.html' && cookieOf(r.set, 'pm_rv') === '1', '?review=1 sets the cookie and drops the param');
  r = await req('coming-soon.html?p=faq&review=1', { cookie: M.cookie });
  ok(r.headers.get('location') === '/peak-site-mock-3384b5/coming-soon.html?p=faq', '?review=1 keeps other params');
  r = await req('index.html', { cookie: M.cookie + '; pm_rv=1' });
  const mTok = tokenOf(r.text);
  ok(r.text.includes('review/review.css?v=') && r.text.includes('data-mode="on"') && r.text.includes('data-who="matthew"') && r.text.includes('data-role="owner"') && mTok, 'Matthew review on: tags injected');
  ok(r.text.indexOf('review.css') < r.text.indexOf('</head>') && r.text.indexOf('review.js') < r.text.indexOf('</body>'), 'tags in head and before </body>');
  ok(Number(r.headers.get('content-length')) === Buffer.byteLength(r.text), 'content-length matches the injected page');
  ok(r.text.includes('<meta name="robots" content="noindex, nofollow, noarchive">') && r.headers.get('x-robots-tag') === 'noindex, nofollow, noarchive', 'noindex kept');
  r = await req('index.html', { cookie: M.cookie + '; pm_rv=0' }); ok(r.text.includes('data-mode="pill"'), 'Matthew review off after use: pill only');
  r = await req('css/site.css', { cookie: M.cookie + '; pm_rv=1' }); ok(!r.text.includes('review.js') && r.headers.get('content-type').startsWith('text/css'), 'CSS untouched');
  r = await req('review/review.js', { cookie: M.cookie }); ok(r.status === 200 && r.headers.get('content-type').startsWith('text/javascript'), 'review.js served signed in');
  r = await req('review/review.js'); ok(!r.text.includes('pmr'), 'review.js not served signed out');
  r = await req('img/favicon.png', { cookie: M.cookie, headers: { Range: 'bytes=0-9' } }); ok(r.status === 206, 'byte ranges still work');

  // Cammie: always on, ?review=0 does nothing
  const Cm = await signIn(CCODE); ok(Cm.r.status === 303, 'Cammie signs in');
  r = await req('index.html', { cookie: Cm.cookie }); const cTok = tokenOf(r.text);
  ok(r.text.includes('data-mode="on"') && r.text.includes('data-who="cammie"') && r.text.includes('data-role="reviewer"') && cTok && cTok !== mTok, 'Cammie: review always on');
  r = await req('index.html?review=0', { cookie: Cm.cookie }); ok(r.status === 200 && r.text.includes('data-mode="on"'), "Cammie can't turn it off");

  // API reads
  r = await req('?review-api=1', { cookie: Cm.cookie });
  ok(r.status === 200 && r.json.me.id === 'cammie' && r.json.marks.length === 0 && r.json.pages.length >= 13 && r.json.pages[0].page === 'index.html', 'GET list');
  ok(r.json.pages.find((p) => p.page === 'memberships.html').title.length > 3, 'page titles');
  const rev0 = r.json.rev;
  r = await req('?review-api=1&since=' + rev0, { cookie: Cm.cookie }); ok(r.json.same === true, 'since=rev: same');

  // CSRF and limits
  const hl = { op: 'create', page: 'index.html', mark: { type: 'highlight', color: 'green', author: 'matthew', note: '<img src=x onerror=alert(1)> make this bolder', quote: { exact: 'Learn. Play.', prefix: '', suffix: ' CONNECT' }, path: 'body > main' } };
  r = await post(Cm.cookie, '', hl); ok(r.status === 403, 'no token 403');
  r = await post(Cm.cookie, mTok, hl); ok(r.status === 403, "another session's token 403");
  r = await post(Cm.cookie, cTok, hl, { Origin: 'https://evil.example' }); ok(r.status === 403, 'foreign Origin 403');
  r = await post(Cm.cookie, cTok, hl, { 'Sec-Fetch-Site': 'cross-site' }); ok(r.status === 403, 'cross-site fetch 403');
  r = await req('?review-api=1', { method: 'POST', cookie: Cm.cookie, body: 'op=create', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Review-Token': cTok } });
  ok(r.status === 415, 'form post 415');
  r = await post(Cm.cookie, cTok, { ...hl, mark: { ...hl.mark, note: 'x'.repeat(70000) } }); ok(r.status === 413, 'body too big 413');
  r = await post(Cm.cookie, cTok, { ...hl, page: '../config.php' }); ok(r.status === 400, 'bad page 400');
  r = await post(Cm.cookie, cTok, { ...hl, mark: { ...hl.mark, type: 'script' } }); ok(r.status === 400, 'bad type 400');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'replace', quote: { exact: 'abc' } } }); ok(r.status === 400, 'replace needs new wording');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'pin', path: 'body', note: '' } }); ok(r.status === 400, 'pin needs a note');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'highlight', quote: { exact: '' } } }); ok(r.status === 400, 'highlight needs text');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'palette', scope: 'site', colors: [{ hex: 'red' }] } }); ok(r.status === 400, 'palette needs a real hex');

  // create
  r = await post(Cm.cookie, cTok, hl); const A = r.json && r.json.mark;
  ok(r.status === 200 && A.author === 'cammie' && A.n === 1 && A.status === 'open' && A.color === 'green' && A.note.startsWith('<img'), 'create highlight (author from session, text kept as plain text)');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'coming-soon.html?p=faq', mark: { type: 'strike', note: 'line1\nline2\u0007', quote: { exact: 'Coming soon', prefix: 'x'.repeat(200) } } });
  ok(r.status === 200 && r.json.mark.note === 'line1\nline2' && r.json.mark.quote.prefix.length === 64, 'strike on coming-soon?p=, control chars stripped, prefix capped');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'pin', path: '#main', snippet: 'main: hi', fx: 3, fy: -1, note: 'Bigger photo here' } });
  const PIN = r.json.mark; ok(PIN.n === 2 && PIN.fx === 1 && PIN.fy === 0, 'pin, numbered per page, fx/fy clamped');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'element', action: 'remove', path: 'body > section:nth-of-type(3)' } }); ok(r.status === 200 && r.json.mark.action === 'remove', 'element remove');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'palette', scope: 'site', name: 'Warm', colors: [{ role: '--cyan', name: 'Accent', hex: '#ff8800', was: '#23C5E2' }, { role: 'evil', hex: '#000000' }] } });
  ok(r.status === 200 && r.json.mark.colors[0].hex === '#FF8800' && r.json.mark.colors[1].role === '' && !('path' in r.json.mark), 'site palette');
  r = await post(Cm.cookie, cTok, { op: 'create', page: 'index.html', mark: { type: 'palette', scope: 'element', prop: 'text', hex: '#112233', path: 'body > a' } }); ok(r.status === 200 && r.json.mark.prop === 'text', 'element colour');
  r = await post(M.cookie, (await req('index.html', { cookie: M.cookie + '; pm_rv=1' })).text.match(/data-token="([0-9a-f]{64})"/)[1], { op: 'create', page: 'index.html', mark: { type: 'note', note: 'Matthew page note' } });
  const MN = r.json.mark; ok(r.status === 200 && MN.author === 'matthew', 'Matthew page note');

  // permissions
  r = await post(M.cookie, mTok, { op: 'update', id: A.id, mark: { note: 'hijack' } }); ok(r.status === 403, "Matthew can't edit Cammie's mark");
  r = await post(Cm.cookie, cTok, { op: 'update', id: A.id, mark: { note: 'make this bolder please', color: 'pink', type: 'pin', quote: { exact: 'changed' } } });
  ok(r.status === 200 && r.json.mark.note === 'make this bolder please' && r.json.mark.color === 'pink' && r.json.mark.type === 'highlight' && r.json.mark.quote.exact === 'Learn. Play.', 'Cammie edits her own (type and anchor fixed)');
  r = await post(M.cookie, mTok, { op: 'status', id: A.id, status: 'done' }); ok(r.status === 200 && r.json.mark.status === 'done', 'Matthew resolves anything');
  r = await post(M.cookie, mTok, { op: 'status', id: A.id, status: 'bogus' }); ok(r.status === 400, 'bad status 400');
  r = await post(Cm.cookie, cTok, { op: 'status', id: MN.id, status: 'wont' }); ok(r.status === 403, "Cammie can't resolve Matthew's mark");
  r = await post(Cm.cookie, cTok, { op: 'status', id: A.id, status: 'open' }); ok(r.status === 200, 'Cammie reopens her own');
  r = await post(M.cookie, mTok, { op: 'reply', id: A.id, text: 'Done, bolder now?' }); ok(r.status === 200 && r.json.mark.replies[0].author === 'matthew', 'Matthew replies');
  const R1 = r.json.mark.replies[0];
  r = await post(Cm.cookie, cTok, { op: 'reply', id: A.id, text: 'Yes thanks' }); ok(r.json.mark.replies.length === 2 && r.json.mark.replies[1].author === 'cammie', 'Cammie replies');
  r = await post(Cm.cookie, cTok, { op: 'reply', id: A.id, text: '   ' }); ok(r.status === 400, 'empty reply 400');
  r = await post(Cm.cookie, cTok, { op: 'unreply', id: A.id, reply: R1.id }); ok(r.status === 403, "can't delete someone else's reply");
  r = await post(M.cookie, mTok, { op: 'unreply', id: A.id, reply: R1.id }); ok(r.status === 200 && r.json.mark.replies.length === 1, 'delete own reply');
  r = await post(M.cookie, mTok, { op: 'delete', id: PIN.id }); ok(r.status === 403, "Matthew can't delete Cammie's mark");
  r = await post(Cm.cookie, cTok, { op: 'delete', id: PIN.id }); ok(r.status === 200, 'Cammie deletes her own');
  r = await post(Cm.cookie, cTok, { op: 'delete', id: PIN.id }); ok(r.status === 404, 'deleted mark 404');
  r = await post(Cm.cookie, cTok, { op: 'done', page: 'index.html', done: true }); ok(r.status === 200 && r.json.done['index.html'].cammie > 0, 'page done');
  r = await post(Cm.cookie, cTok, { op: 'done', page: 'coming-soon.html?p=faq', done: true }); ok(r.json.done['coming-soon.html'].cammie > 0, 'done on coming-soon counts for the file');
  r = await post(Cm.cookie, cTok, { op: 'done', page: 'coming-soon.html', done: false }); ok(!r.json.done['coming-soon.html'], 'undo done');
  r = await post(Cm.cookie, cTok, { op: 'frobnicate' }); ok(r.status === 400, 'unknown op 400');

  // export
  r = await req('?review-export=md', { cookie: Cm.cookie }); ok(r.status === 403, 'Cammie cannot export');
  r = await req('?review-export=md', { cookie: M.cookie });
  ok(r.status === 200 && r.headers.get('content-type').startsWith('text/markdown') && r.text.includes('## Home') && r.text.includes('Reply from Cammie') && r.text.includes('(was #23C5E2)') && r.text.includes('coming-soon.html?p=faq'), 'Matthew exports Markdown');
  ok(r.text.indexOf('## Home') < r.text.indexOf('coming-soon.html?p=faq`)'), 'export in page order');

  // Matthew's own sign-in (stand-in anchor) counts as Matthew
  r = await req('index.html', { cookie: 'stubown=yes; pm_rv=1' }); const oTok = tokenOf(r.text);
  ok(r.status === 200 && r.text.includes('data-who="matthew"') && oTok, 'own sign-in = Matthew');
  r = await post('stubown=yes', oTok, { op: 'status', id: A.id, status: 'done' }); ok(r.status === 200, 'own sign-in token works');

  // 16 Dec: the Peak home's Website review handoff (Cammie only, signed, one use, short-lived), the desk's format (desk-qr.php homeSiteReview)
  {
    const b64 = (x) => Buffer.from(x).toString('base64url');
    const now = () => Math.floor(Date.now() / 1000);
    const mk = (o = {}, key = HKEY, label = 'peak-handoff|') => { const t = now(); const p = b64(JSON.stringify({ v: 1, app: 'sitereview', name: 'Cammie', level: 'review', scope: 'peak', iat: t, exp: t + 60, n: crypto.randomBytes(16).toString('hex'), ...o }));
      return p + '.' + crypto.createHmac('sha256', key).update(label + p).digest('base64url'); };
    const strip = (tok, k) => { const [p] = tok.split('.'); const o = JSON.parse(Buffer.from(p, 'base64url')); delete o[k]; const q = b64(JSON.stringify(o)); return q + '.' + crypto.createHmac('sha256', HKEY).update('peak-handoff|' + q).digest('base64url'); };
    const ho = (h, headers = {}, cookie = '') => req('?review-handoff=1', { method: 'POST', cookie, body: new URLSearchParams({ h }), headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers } });
    const att = path.join(P, 'data', 'attempts.json'), reset = () => fs.rmSync(att, { force: true });
    reset();
    const good = mk(); r = await ho(good, { Origin: 'http://127.0.0.1:' + PORT, 'Sec-Fetch-Site': 'same-origin' });
    const hc = 'pm_s=' + cookieOf(r.set, 'pm_s');
    ok(r.status === 303 && r.headers.get('location') === '/peak-site-mock-3384b5/' && hc.length > 60, 'handoff: a good one signs Cammie in (303 to the mock)');
    ok(r.set.some((c) => /^pm_s=/.test(c) && /Path=\/peak-site-mock-3384b5\//i.test(c) && /HttpOnly/i.test(c) && /Secure/i.test(c) && /SameSite=Lax/i.test(c)), 'handoff: the session cookie is the mock’s own (path, HttpOnly, Secure, Lax)');
    const SJ = JSON.parse(fs.readFileSync(path.join(P, 'data', 'sessions.json'), 'utf8')), HS = SJ[sha(hc.slice(5))];
    ok(HS && HS.w === 'cammie' && HS.h === 1 && HS.e > now() + 3600 * 11 && HS.e <= now() + 3600 * 12 + 5, 'handoff: a Cammie session for 12 hours');
    r = await req('index.html', { cookie: hc }); const hTok = tokenOf(r.text);
    ok(r.status === 200 && r.text.includes('data-mode="on"') && r.text.includes('data-who="cammie"') && r.text.includes('data-role="reviewer"') && hTok, 'handoff: Cammie lands in review mode as herself');
    r = await req('index.html?review=0', { cookie: hc }); ok(r.status === 200 && r.text.includes('data-mode="on"'), 'handoff: she can’t turn review off either');
    r = await post(hc, hTok, { op: 'create', page: 'faq.html', mark: { type: 'note', note: 'handoff test' } }); const HM = r.json && r.json.mark;
    ok(r.status === 200 && HM && HM.author === 'cammie', 'handoff: her marks are hers (author cammie)');
    r = await req('?review-export=md', { cookie: hc }); ok(r.status === 403, 'handoff: still no export for her');
    r = await post(hc, hTok, { op: 'delete', id: HM.id }); ok(r.status === 200, 'handoff: she deletes her own test mark');
    r = await ho(good); ok(r.status === 403 && !cookieOf(r.set, 'pm_s'), 'handoff: used once only (the same one again: 403, no session)');
    ok((fs.statSync(path.join(P, 'data', 'handoff-used.json')).mode & 0o777) === 0o600, 'handoff: the used list is 0600');
    reset();
    const bad = [
      ['another app (posts)', mk({ app: 'posts' })], ['another app (emails)', mk({ app: 'emails' })], ['another level (view)', mk({ level: 'view' })],
      ['a viewer role beside it', mk({ role: 'viewer' })], ['another scope', mk({ scope: 'surge' })], ['version 2', mk({ v: 2 })],
      ['Matthew', mk({ name: 'Matthew Sharpe' })], ['Tyler', mk({ name: 'Tyler' })], ['lower-case cammie', mk({ name: 'cammie' })], ['no name', strip(mk(), 'name')],
    ];
    for (const [what, h] of bad) { r = await ho(h); ok(r.status === 403 && !cookieOf(r.set, 'pm_s'), 'handoff refused: ' + what); }
    reset();
    const bad2 = [
      ['expired', mk({ iat: now() - 90, exp: now() - 5 })], ['too long a life', mk({ exp: now() + 600 })], ['issued in the future', mk({ iat: now() + 60 })],
      ['signed with another key', mk({}, crypto.randomBytes(32).toString('hex'))], ['signed under another label (docs)', mk({}, HKEY, 'docs-handoff|')],
      ['a bad n', mk({ n: 'xyz' })], ['tampered payload', (() => { const t = mk(); const [p, s2] = t.split('.'); const o = JSON.parse(Buffer.from(p, 'base64url')); o.name = 'Tyler'; return b64(JSON.stringify(o)) + '.' + s2; })()],
      ['garbage', 'not-a-handoff'], ['empty', ''],
    ];
    for (const [what, h] of bad2) { r = await ho(h); ok(r.status === 403 && !cookieOf(r.set, 'pm_s'), 'handoff refused: ' + what); }
    reset();
    const cross = mk();
    r = await ho(cross, { Origin: 'https://evil.example' }); ok(r.status === 403, 'handoff refused: from another site (Origin)');
    r = await ho(cross, { 'Sec-Fetch-Site': 'cross-site' }); ok(r.status === 403, 'handoff refused: cross-site (Sec-Fetch-Site)');
    r = await ho(cross); ok(r.status === 303, 'a refused cross-site try does not use the handoff up');
    r = await req('?review-handoff=1&h=' + encodeURIComponent(mk())); ok(r.status === 200 && r.text.includes('Private preview') && !cookieOf(r.set, 'pm_s'), 'handoff: a GET is just the sign-in form');
    fs.writeFileSync(path.join(P, 'config.php'), `<?php return ['code_hash' => '${sha('pm|' + MCODE)}', 'review' => []];`);
    r = await ho(mk()); ok(r.status === 403, 'handoff refused once her review code is taken out of config.php');
    fs.writeFileSync(path.join(P, 'config.php'), CONF);
    for (let i = 0; i < 10; i++) await ho('x.y');
    r = await ho(mk()); ok(r.status === 403, 'handoff: 10 bad tries from one IP block even a good one (15 minutes)');
    reset();
    r = await ho(mk(), {}, M.cookie); const swap = 'pm_s=' + cookieOf(r.set, 'pm_s');
    ok(r.status === 303 && swap !== M.cookie && (await req('?review-api=1', { cookie: M.cookie })).status === 401 && (await req('index.html', { cookie: swap })).text.includes('data-who="cammie"'), 'handoff in a browser signed in as someone else: that session ends, hers starts');
    for (const c of [hc, swap]) await req('', { method: 'POST', cookie: c, body: new URLSearchParams({ out: '1' }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    r = await req('?review-api=1', { cookie: hc }); ok(r.status === 401, 'handoff session ends at sign-out');
  }

  // store file
  const st = fs.statSync(path.join(P, 'data', 'review.json')); ok((st.mode & 0o777) === 0o600, 'review.json is 0600');

  // sign out ends Cammie's session
  r = await req('', { method: 'POST', cookie: Cm.cookie, body: new URLSearchParams({ out: '1' }), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  r = await req('?review-api=1', { cookie: Cm.cookie }); ok(r.status === 401, 'signed out: session gone');
} catch (e) { bad++; console.log('FAIL (threw)', e); }
finally {
  srv.kill();
  if (/Fatal|Warning|Deprecated|Notice/.test(srvErr)) { bad++; console.log('FAIL php said:\n' + srvErr.split('\n').filter((l) => /Fatal|Warning|Deprecated|Notice/.test(l)).join('\n')); }
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(bad ? `${bad} failed, ${good} passed` : `review API: all ${good} checks pass`);
process.exit(bad ? 1 : 0);
