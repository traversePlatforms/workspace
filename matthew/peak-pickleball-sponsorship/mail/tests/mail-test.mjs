// Peak email: end-to-end test with a stand-in for Microsoft. NOTHING here reaches Microsoft or sends an email: every login and Graph call
// goes to a local mock (PEAK_MAIL_MOCK), the data folders are throwaway copies, and the desk data is the repo's own seed files.
//   node matthew/peak-pickleball-sponsorship/mail/tests/mail-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
if (!process.env.TZ) process.env.TZ = 'America/Denver';   /* 30 Nov: the cloud computer runs in UTC; after 5 pm Colorado time "today" here was tomorrow (two follow-up checks failed every evening) */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(HERE, '..', 'public');
const DESKSRC = path.resolve(HERE, '..', '..', 'data');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'peakmail-'));
const DATA = path.join(TMP, 'mail-data'), DESK = path.join(TMP, 'desk-data');
fs.mkdirSync(DATA); fs.mkdirSync(DESK);
const PORT = 8791, MPORT = 8792;
const T = (y, mo, d, h, mi = 5) => Math.floor(Date.UTC(y, mo - 1, d, h + 7, mi) / 1000);   // Colorado time in November = UTC-7
const NOW1 = T(2026, 11, 17, 10);   // a Tuesday, 10:05 am

let pass = 0, failN = 0;
const ok = (c, what) => { if (c) { pass++; } else { failN++; console.log('FAIL:', what); } };

/* ---- the desk's data: the repo seeds, plus a few desk events to test the replay ---- */
const seed = JSON.parse(fs.readFileSync(path.join(DESKSRC, 'desk-seed.json'), 'utf8'));
fs.writeFileSync(path.join(DESK, 'seed.json'), JSON.stringify(seed));
fs.copyFileSync(path.join(DESKSRC, 'expo-seed.json'), path.join(DESK, 'expo-seed.json'));
const withMail = seed.leads.filter(l => l.list !== 'renew' && (l.contacts || []).some(c => c.email));
const movedLead = withMail[1];   // Brandon moved this one on: it must be left out
/* the skip rules (2026-11-18): claimed but not contacted; a person's call 3 days ago (stage left at To contact); a call 20 days ago */
const ownedLead = withMail[2], touchedLead = withMail[3], oldTouchLead = withMail[4];
fs.writeFileSync(path.join(DESK, 'events.log'), [
  { t: 'status', id: movedLead.id, status: 'tour', by: 'Brandon', at: NOW1 - 86400 },
  { t: 'owner', id: ownedLead.id, owner: 'Nneka', by: 'Nneka', at: NOW1 - 3600, v: 2 },
  { t: 'touch', id: touchedLead.id, k: 'tk00000001', touch: { m: 'call', out: 'noanswer', note: '', when: NOW1 - 3 * 86400 }, by: 'Lance', at: NOW1 - 3 * 86400, v: 2 },
  { t: 'touch', id: oldTouchLead.id, k: 'tk00000002', touch: { m: 'call', out: 'noanswer', note: '', when: NOW1 - 20 * 86400 }, by: 'Lance', at: NOW1 - 20 * 86400, v: 2 },
].map(r => JSON.stringify(r)).join('\n') + '\n');
fs.writeFileSync(path.join(DESK, 'peak-records.json'), JSON.stringify({ leads: [] }));
fs.writeFileSync(path.join(DESK, 'scans.json'), JSON.stringify({}));

/* ---- the mail data folder: fake app keys and a sign-in code ---- */
const CODE = 'TESTCODE12';
fs.writeFileSync(path.join(DATA, 'app.json'), JSON.stringify({ client_id: '11111111-2222-3333-4444-555555555555', tenant: '66666666-7777-8888-9999-000000000000', secret: 'mock-secret-not-real' }));
const hash = spawnSync('php', ['-r', 'echo password_hash(trim(stream_get_contents(STDIN)), PASSWORD_DEFAULT);'], { input: CODE }).stdout.toString();
fs.writeFileSync(path.join(DATA, 'code.hash'), hash);

/* a MIME email as Graph would take it, in the same shape as the JSON one (Graph keeps a MIME send in Sent Items too) */
function fromMime(raw) {
  const head = raw.split('\r\n\r\n')[0], hd = k => (head.match(new RegExp('^' + k + ': (.*)$', 'mi')) || [])[1] || '';
  const dec = s => s.replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, x) => Buffer.from(x, 'base64').toString('utf8'));
  const bnd = (hd('Content-Type').match(/boundary="([^"]+)"/) || [])[1];
  const parts = {}; for (const p of raw.split('--' + bnd).slice(1, -1)) { const [ph, ...rest] = p.replace(/^\r\n/, '').split('\r\n\r\n'); const ty = (ph.match(/Content-Type: ([^;\r\n]+)/i) || [])[1]; parts[ty] = Buffer.from(rest.join('').replace(/\s+/g, ''), 'base64').toString('utf8'); }
  const to = hd('To'), addr = (to.match(/<([^>]+)>/) || [null, to])[1];
  return { mime: true, saveToSentItems: true, multipart: /multipart\/alternative/.test(hd('Content-Type')), html: parts['text/html'] || '', fromHead: hd('From'), inReplyTo: hd('In-Reply-To'),
    message: { subject: dec(hd('Subject')), body: { contentType: 'Text', content: (parts['text/plain'] || '').replace(/\r\n/g, '\n') }, toRecipients: [{ emailAddress: { address: addr } }] } };
}
/* the Peak desk as its own code reads it (the throwaway copy): both worlds and their tours */
const STORE = path.resolve(HERE, '..', '..', 'app', 'api', 'desk-store.php');
const NOTIFY = path.join(TMP, 'notify.jsonl');
fs.writeFileSync(path.join(TMP, 'desk-read.php'), "<?php define('DATA_DIR', getenv('PEAK_DESK_DATA')); require getenv('PEAK_DESK_STORE'); echo json_encode(['sponsor' => recs('sponsor'), 'expo' => recs('expo'), 'tours' => array_merge(toursOf('sponsor'), toursOf('expo'))]);");
const desk = () => JSON.parse(spawnSync('php', [path.join(TMP, 'desk-read.php')], { env: { ...process.env, PEAK_DESK_DATA: DESK, PEAK_DESK_STORE: STORE } }).stdout.toString());
const auto = R => (R.touches || []).filter(t => t.by === 'Peak email');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* ---- the stand-in for Microsoft ---- */
const M = { sent: [], calls: [], inbox: [], meInbox: [], bodies: {}, unique: {}, atts: {}, patched: [], drafts: {}, replies: [], gone: [], sendAs: false, noAccess: false, sendFail: null, refreshFail: null, tokenN: 0 };
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); M.calls.push(req.method + ' ' + u.pathname);
    const j = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.method === 'POST' && /\/login\/[0-9a-f-]+\/oauth2\/v2.0\/token$/.test(u.pathname)) {
      const f = new URLSearchParams(b);
      if (f.get('client_secret') !== 'mock-secret-not-real') return j(401, { error: 'invalid_client' });
      if (f.get('grant_type') === 'authorization_code') {
        if (f.get('code') === 'needs-admin') return j(400, { error: 'invalid_grant', error_description: 'AADSTS65001: The user or administrator has not consented to use the application.' });
        if (!f.get('code_verifier')) return j(400, { error: 'invalid_request' });
        M.tokenN++; return j(200, { access_token: 'AT-' + M.tokenN, refresh_token: 'RT-SECRET-' + M.tokenN, expires_in: 3600, scope: 'Mail.ReadWrite Mail.Send User.Read profile openid email' });
      }
      if (f.get('grant_type') === 'refresh_token') {
        if (M.refreshFail) return j(400, { error: M.refreshFail });
        M.tokenN++; return j(200, { access_token: 'AT-' + M.tokenN, refresh_token: 'RT-SECRET-' + M.tokenN, expires_in: 3600 });
      }
    }
    if (!/^Bearer AT-\d+$/.test(req.headers.authorization || '')) return j(401, { error: { code: 'InvalidAuthenticationToken' } });
    if (req.method === 'GET' && u.pathname === '/graph/v1.0/me') return j(200, { displayName: 'Matthew Sharpe', mail: 'M.Sharpe@PeakPickleball.us', userPrincipalName: 'm.sharpe@peakpickleball.us' });
    /* the mailbox a call is for: /me (Matthew's own) or /users/partnerships@peakpickleball.us (Peak Partnerships, 2026-11-19) */
    const bm = u.pathname.match(/^\/graph\/v1.0\/(me|users\/([^/]+))(\/.*)$/), box = bm ? (bm[2] ? decodeURIComponent(bm[2]).toLowerCase() : 'me') : '', rest = bm ? bm[3] : '';
    if (box && box !== 'me' && box !== 'partnerships@peakpickleball.us') return j(404, { error: { code: 'ErrorInvalidUser', message: 'no such mailbox' } });
    if (req.method === 'POST' && rest === '/sendMail') {
      /* JSON (plain text only) or MIME (base64, Content-Type text/plain: the plain text plus the HTML part with the open image) */
      const mime = /^text\/plain/.test(req.headers['content-type'] || '');
      if (box !== 'me' && M.sendAs) { M.denied = (M.denied || 0) + 1; return j(403, { error: { code: 'ErrorSendAsDenied', message: 'The user account which was used to submit this request does not have the right to send mail on behalf of the specified sending account.' } }); }
      if (mime) (M.raw ||= []).push(Buffer.from(b, 'base64').toString('utf8'));   /* the whole MIME, as sent (tour confirmations) */
      const m = mime ? fromMime(Buffer.from(b, 'base64').toString('utf8')) : JSON.parse(b);
      if (M.sendFail) { const f = M.sendFail; if (f.once) M.sendFail = null; return j(f.code, { error: { code: f.err, message: f.msg || f.err } }); }
      m.box = box; M.sent.push(m); res.writeHead(202); return res.end();
    }
    if (req.method === 'GET' && /^\/mailFolders\/(inbox|junkemail)\/messages$/.test(rest)) {
      if (box !== 'me' && M.noAccess) return j(403, { error: { code: 'ErrorAccessDenied', message: 'Access is denied.' } });
      const f = rest.includes('inbox') ? (box === 'me' ? M.meInbox : M.inbox) : []; return j(200, { value: f });
    }
    /* 17 Dec 2026: Peak Partnerships' folder sorter (Indeed): list/make the Inbox's child folders and move a message */
    if (box !== 'me' && rest === '/mailFolders/inbox/childFolders') { if (req.method === 'GET') return j(200, { value: M.sFolders ||= [] }); if (req.method === 'POST') { const n = JSON.parse(b).displayName, f = { id: 'SF-' + n, displayName: n }; (M.sFolders ||= []).push(f); return j(201, f); } }
    if (box !== 'me' && req.method === 'POST' && /^\/messages\/[^/]+\/move$/.test(rest)) { const id = decodeURIComponent(rest.split('/')[2]); (M.sMoves ||= []).push([id, JSON.parse(b).destinationId]); M.inbox = M.inbox.filter(x => x.id !== id); return j(201, { id: 'new-' + id }); }
    if (req.method === 'GET' && rest === '/mailFolders/inbox') return M.noAccess && box !== 'me' ? j(403, { error: { code: 'ErrorAccessDenied', message: 'Access is denied.' } }) : j(200, { id: 'inbox-id' });
    /* the follow-up (2026-11-30) looks for each first email in Sent Items by when it went (M.sentItems); the From probe asks for one */
    if (req.method === 'GET' && rest === '/mailFolders/sentitems/messages' && /sentDateTime ge/.test(u.searchParams.get('$filter') || '')) { (M.sentLooks ||= []).push(u.searchParams.get('$filter')); return M.sentItemsFail ? j(M.sentItemsFail, { error: { code: 'ErrorServerBusy' } }) : j(200, { value: box === 'me' ? (M.meSent || []) : (M.sentItems || []) }); }
    if (req.method === 'GET' && rest === '/mailFolders/sentitems/messages') return j(200, { value: box === 'me' ? [] : [{ from: { emailAddress: { name: 'Peak Partnerships', address: 'partnerships@peakpickleball.us' } } }] });
    if (req.method === 'GET' && /^\/messages\/[^/]+\/attachments$/.test(rest)) { const id = decodeURIComponent(rest.split('/')[2]); return j(200, { value: M.atts[id] || [] }); }
    if (req.method === 'GET' && /^\/messages\/[^/]+$/.test(rest)) {
      const id = decodeURIComponent(rest.split('/').pop()); return j(200, { body: { contentType: 'text', content: M.bodies[id] || '' }, ...(M.unique[id] ? { uniqueBody: { contentType: 'text', content: M.unique[id] } } : {}) });
    }
    /* marking a message read (Peak Partnerships only), and Microsoft's own reply: createReply, the draft's words, send */
    if (req.method === 'PATCH' && /^\/messages\/[^/]+$/.test(rest)) {
      const id = decodeURIComponent(rest.split('/').pop()), p = JSON.parse(b || '{}');
      if (M.drafts[id]) { Object.assign(M.drafts[id], p); return j(200, { id }); }
      M.patched.push([box, id, p]); return j(200, { id });
    }
    if (req.method === 'POST' && /^\/messages\/[^/]+\/createReply$/.test(rest)) {
      const id = decodeURIComponent(rest.split('/')[2]); if (M.gone.includes(id)) return j(404, { error: { code: 'ErrorItemNotFound', message: 'The specified object was not found in the store.' } });
      const did = 'draft' + (Object.keys(M.drafts).length + 1); M.drafts[did] = { of: id, box, create: JSON.parse(b || '{}'), body: { contentType: 'html', content: '<html><head></head><body><div id="divRplyFwdMsg"><b>From:</b> them</div><div>Their words, quoted</div></body></html>' } };
      return j(201, { id: did, subject: 'RE: theirs', body: M.drafts[did].body });
    }
    if (req.method === 'POST' && /^\/messages\/[^/]+\/send$/.test(rest)) { const id = decodeURIComponent(rest.split('/')[2]); if (!M.drafts[id]) return j(404, { error: { code: 'ErrorItemNotFound' } }); M.drafts[id].sent = true; M.replies.push(M.drafts[id]); res.writeHead(202); return res.end(); }
    j(404, { error: { code: 'NotFound' } });
  });
});
await new Promise(r => mock.listen(MPORT, '127.0.0.1', r));

const ENV = { ...process.env, PEAK_MAIL_DATA: DATA, PEAK_DESK_DATA: DESK, PEAK_DESK_STORE: STORE, PEAK_MAIL_NOTIFY: NOTIFY, PEAK_MAIL_MOCK: 'http://127.0.0.1:' + MPORT, PEAK_MAIL_MX: 'skip', PEAK_MAIL_GAP: '0', PEAK_MAIL_HOST: '127.0.0.1:' + PORT,
  /* b.php's own page throughout (2026-11-19: with the desk's booking code beside the desk's record code, {book} goes to the desk's page; 13c tests that) */
  PEAK_MAIL_BOOK_LEGACY: '1' };
delete ENV.PEAK_MAIL_DESKFAIL;
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { env: { ...ENV, PEAK_MAIL_NOW: String(NOW1) }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 900));

let COOKIE = '';
function req(method, p, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body));
    const h = { Cookie: COOKIE, ...headers }; if (data !== null && typeof body !== 'string') { h['Content-Type'] = 'application/json'; h['X-PM'] = '1'; }
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: h, agent: false }, res => {
      let s = ''; res.on('data', d => s += d); res.on('end', () => { let j = null; try { j = JSON.parse(s); } catch { } resolve({ status: res.statusCode, headers: res.headers, text: s, json: j }); });
    });
    r.on('error', reject); if (data !== null) r.write(data); r.end();
  });
}
const api = (a, body, q = '') => req(body === undefined ? 'GET' : 'POST', '/api.php?action=' + a + q, body);
/* async: the mock lives in this process, so a blocking spawn would leave it unable to answer */
const cron = (now, cmd = 'run', extra = {}) => new Promise(res => { const p = spawn('php', [path.join(PUB, 'cron.php'), cmd], { env: { ...ENV, PEAK_MAIL_NOW: String(now), ...extra } }); let o = ''; p.stdout.on('data', d => o += d); p.on('close', () => res(o)); });
const events = () => fs.readFileSync(path.join(DATA, 'events.log'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));

try {
  /* 1. sign-in */
  ok((await api('state')).status === 401, 'state needs sign-in');
  ok((await api('signin', { code: 'WRONGCODE1' })).status === 401, 'wrong code refused');
  const si = await api('signin', { code: CODE.toLowerCase() });
  ok(si.status === 200, 'right code (any case) signs in');
  COOKIE = (si.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ');
  ok((await req('POST', '/api.php?action=pause', JSON.stringify({ list: 'expo' }), { 'Content-Type': 'application/json' })).status === 400, 'a POST without X-PM is refused');
  const pg = await req('GET', '/');
  ok(pg.status === 200 && pg.text.includes('Peak outreach email') && /no-store/.test(pg.headers['cache-control']), 'admin page served, no-store');

  /* 2. lists */
  let s = (await api('state')).json;
  ok(s.lists.sponsors.status === 'paused' && s.lists.expo.status === 'paused', 'both lists start PAUSED');
  ok(s.lists.sponsors.draft && s.lists.expo.draft, 'templates start as DRAFT placeholders');
  const imp = (await api('import', {})).json;
  console.log('import (repo seed):', JSON.stringify(imp.diff));
  ok(imp.diff.sponsors.queued > 20 && imp.diff.expo.queued > 20, 'both lists have people');
  const L = JSON.parse(fs.readFileSync(path.join(DATA, 'lists.json'), 'utf8'));
  const all = [...L.lists.sponsors, ...L.lists.expo].filter(p => !p.hold);
  ok(new Set(all.map(p => p.to)).size === all.length, 'one person per address across both lists');
  ok(!L.lists.sponsors.some(p => p.org === movedLead.id && !p.hold) && L.left.sponsors.some(x => x.name === movedLead.name && /tour booked/i.test(x.why) && x.code === 'stage'), 'a lead Brandon moved on is left out');
  ok(!L.lists.sponsors.some(p => p.org === ownedLead.id) && L.left.sponsors.some(x => x.name === ownedLead.name && x.code === 'owned' && /Nneka/.test(x.why)), 'a company Nneka claimed (still To contact) is skipped: owned');
  ok(!L.lists.sponsors.some(p => p.org === touchedLead.id) && L.left.sponsors.some(x => x.name === touchedLead.name && x.code === 'touched' && /Lance/.test(x.why)), 'a company Lance called 3 days ago is skipped: touched in 14 days');
  ok(L.lists.sponsors.some(p => p.org === oldTouchLead.id && !p.hold), 'a call 20 days ago does not keep a company off');
  s = (await api('state')).json;
  const sk = Object.fromEntries(s.lists.sponsors.skips);
  ok(sk['owned by someone'] === 1 && sk['touched by a person in the last 14 days'] === 1 && imp.diff.sponsors.skips.owned === 1, 'the page shows the skip counts ("owned by someone", 1)');
  let off = (await api('settings', { s: { deskSkip: false } })).json;
  ok(off.lists.sponsors.skips.every(x => !/owned|touched/.test(x[0])) && JSON.parse(fs.readFileSync(path.join(DATA, 'lists.json'), 'utf8')).lists.sponsors.some(p => p.org === ownedLead.id && !p.hold), 'the setting off: owned and touched companies come back (re-imported)');
  off = (await api('settings', { s: { deskSkip: true } })).json;
  ok(off.settings.deskSkip === true && !JSON.parse(fs.readFileSync(path.join(DATA, 'lists.json'), 'utf8')).lists.sponsors.some(p => p.org === ownedLead.id && !p.hold), 'and on again (the default)');
  const orgs = {}; L.lists.sponsors.filter(p => !p.hold).forEach(p => orgs[p.org] = (orgs[p.org] || 0) + 1);
  ok(Object.values(orgs).every(n => n === 1), 'one person per organisation by default');
  ok(L.lists.sponsors.some(p => p.flags.includes('generic')) || L.lists.expo.some(p => p.flags.includes('generic')), 'generic addresses flagged');
  ok(!all.some(p => /@peakpickleball\.us$/.test(p.to)), 'no Peak addresses');

  /* 3. Start is blocked while things are missing */
  let st = await api('start', { list: 'sponsors' });
  ok(st.status === 409 && /DRAFT/.test(st.json.error) && /not connected/.test(st.json.error), 'Start blocked: draft + not connected');

  /* 4. Microsoft connect: the state, the cookie, PKCE, the callback */
  const cn = await api('connect', {});
  const au = new URL(cn.json.url);
  ok(au.pathname === '/login/66666666-7777-8888-9999-000000000000/oauth2/v2.0/authorize', 'sign-in goes to Peak\'s tenant');
  ok(au.searchParams.get('scope') === 'offline_access User.Read Mail.ReadWrite Mail.Send Mail.Send.Shared Mail.ReadWrite.Shared Calendars.ReadBasic' && au.searchParams.get('code_challenge_method') === 'S256', 'scopes (the shared-mailbox ones asked for by name since 2026-11-19, Calendars.ReadBasic for Scott\'s free/busy since 2026-12-02) + PKCE');
  ok(au.searchParams.get('redirect_uri') === 'http://127.0.0.1:' + PORT + '/oauth.php', 'redirect is oauth.php');
  const msCookie = (cn.headers['set-cookie'] || []).find(c => c.startsWith('peakmail_ms=')).split(';')[0];
  const stt = au.searchParams.get('state');
  let cb = await req('GET', '/oauth.php?code=abcdefghij&state=' + encodeURIComponent(stt), undefined, { Cookie: COOKIE });
  ok(cb.status === 302 && /ms=browser/.test(cb.headers.location), 'callback without the browser cookie refused');
  cb = await req('GET', '/oauth.php?code=abcdefghij&state=' + encodeURIComponent(stt), undefined, { Cookie: COOKIE + '; ' + msCookie });
  ok(/ms=expired/.test(cb.headers.location), 'a state is used once only');
  // admin approval, as Microsoft says it at the token step
  let c2 = await api('connect', {}); let ck2 = (c2.headers['set-cookie'] || []).find(c => c.startsWith('peakmail_ms=')).split(';')[0];
  cb = await req('GET', '/oauth.php?code=needs-admin&state=' + encodeURIComponent(new URL(c2.json.url).searchParams.get('state')), undefined, { Cookie: COOKIE + '; ' + ck2 });
  ok(/ms=admin/.test(cb.headers.location), 'AADSTS65001 -> admin approval message');
  s = (await api('state')).json; ok(s.oauth.kind === 'admin' && /Grant admin consent/.test(s.adminHelp), 'page shows what the admin must do');
  // admin approval, as Microsoft's redirect error
  c2 = await api('connect', {}); ck2 = (c2.headers['set-cookie'] || []).find(c => c.startsWith('peakmail_ms=')).split(';')[0];
  cb = await req('GET', '/oauth.php?error=access_denied&error_description=' + encodeURIComponent('AADSTS90094: Admin approval required') + '&state=' + encodeURIComponent(new URL(c2.json.url).searchParams.get('state')), undefined, { Cookie: COOKIE + '; ' + ck2 });
  ok(/ms=admin/.test(cb.headers.location), 'AADSTS90094 redirect -> admin approval message');
  // the real thing
  c2 = await api('connect', {}); ck2 = (c2.headers['set-cookie'] || []).find(c => c.startsWith('peakmail_ms=')).split(';')[0];
  cb = await req('GET', '/oauth.php?code=abcdefghij&state=' + encodeURIComponent(new URL(c2.json.url).searchParams.get('state')), undefined, { Cookie: COOKIE + '; ' + ck2 });
  ok(/ms=connected/.test(cb.headers.location), 'connected');
  s = (await api('state')).json;
  ok(s.conn.connected && s.conn.email === 'm.sharpe@peakpickleball.us', 'page shows the mailbox from /me');
  const msj = fs.readFileSync(path.join(DATA, 'ms.json'), 'utf8');
  ok(!/RT-SECRET|AT-\d/.test(msj), 'tokens are sealed, not plain, in ms.json');
  ok(!JSON.stringify(s).includes('mock-secret') && !JSON.stringify(s).includes('RT-SECRET'), 'the page never gets a secret or token');

  /* 5. still blocked by the draft; a real template; preview */
  st = await api('start', { list: 'sponsors' }); ok(st.status === 409 && /DRAFT/.test(st.json.error) && !/not connected/.test(st.json.error), 'still blocked by the DRAFT');
  ok((await api('template', { list: 'sponsors', subject: 'Hi {name}', body: 'x' })).status === 400, 'unknown merge field refused');
  await api('template', { list: 'sponsors', subject: 'Test subject for {company}', body: 'Hi {first},\n\nTest body for {company} in {town}.\n\nhttps://peakpickleball.us/sponsors\n\nOr pick a time: {book}' });
  await api('template', { list: 'expo', subject: 'Expo test for {company}', body: 'Hi {first},\n\nExpo test.\n\nhttps://peakpickleball.us/' });
  const pv = (await api('preview', undefined, '&list=sponsors')).json;
  ok(pv.messages.length === 3, 'preview shows 3');
  const m0 = pv.messages[0];
  ok(/\/r\.php\?r=[0-9a-f]{10}&l=[0-9a-f]{8}&s=[0-9a-f]{12}/.test(m0.body) && !m0.body.includes('peakpickleball.us/sponsors'), 'web address replaced by a tracked link');
  ok(m0.body.includes('1730 Briargate Blvd') && /If you'd rather not hear from us again, just reply STOP\.$/.test(m0.body) && !/u\.php/.test(m0.body), 'footer: address + reply STOP, no unsubscribe link');
  ok(!/\{(first|company|town)\}/.test(m0.subject + m0.body), 'merge fields filled');
  ok(!/<img|<html/i.test(m0.body), 'plain text, no pixel');

  ok(/\/b\.php\?r=[0-9a-f]{10}&s=[0-9a-f]{12}/.test(m0.body) && !/r\.php[^\s]*b\.php/.test(m0.body), '{book} is their own book-a-time link (not sent through r.php)');
  ok(m0.html && /<img src="http:\/\/127\.0\.0\.1:8791\/o\.php\?r=[0-9a-f]{10}&amp;s=[0-9a-f]{12}" width="1" height="1"/.test(m0.html) && m0.html.includes('1730 Briargate Blvd'), 'opens on (the default): an HTML twin with the same words and a 1x1 image');
  st = await api('start', { list: 'sponsors' }); ok(st.status === 409 && /\{book\}/.test(st.json.error), 'Start blocked: {book} in the email while booking is off');
  ok((await api('settings', { s: { book: { week: 'Tue 10:00-12:00\nWdd 9' } } })).status === 400, 'a weekly pattern that does not read right is refused');
  s = (await api('settings', { s: { book: { on: true, kind: 'tour', mins: 30, week: 'Wed 10:00-12:00\nThu 10:00-12:00, 13:00-15:00' } } })).json;
  ok(s.settings.book.on && s.book.open > 0 && s.book.week === 'Wed 10:00-12:00\nThu 10:00-12:00, 13:00-15:00', 'booking on, with the weekly hours (' + s.book.open + ' open times)');

  /* 6. Start, then the hourly runs */
  st = await api('start', { list: 'sponsors' }); ok(st.status === 200 && st.json.lists.sponsors.status === 'running', 'sponsors started');
  let out = await cron(T(2026, 11, 17, 8)); ok(/outside the sending window/.test(out) && M.sent.length === 0, '8 am: outside the window');
  /* 29 Nov review: a log that cannot be written (a full disk) stops the run before the first email, or the same people would get it again every hour */
  fs.chmodSync(path.join(DATA, 'events.log'), 0o444); out = await cron(NOW1); fs.chmodSync(path.join(DATA, 'events.log'), 0o644);
  ok(M.sent.length === 0 && /the log cannot be written/.test(out) && !events().some(e => e.t === 'sent' || e.t === 'try'), 'the log cannot be written: nothing is sent, and the run says why');
  out = await cron(NOW1); ok(M.sent.length === 10, 'first day: ramp holds it to 10 (got ' + M.sent.length + ')');
  const g = M.sent[0];
  ok(M.sent.every(x => x.box === 'partnerships@peakpickleball.us') && g.fromHead === '"Peak Partnerships" <partnerships@peakpickleball.us>', 'every email goes out as Peak Partnerships (/users/partnerships@.../sendMail, From: "Peak Partnerships"): ' + g.fromHead);
  ok(g.mime && g.multipart && g.saveToSentItems === true && g.message.toRecipients.length === 1 && /Test body for/.test(g.message.body.content) && /Test body for/.test(g.html) && /o\.php\?r=/.test(g.html) && !/o\.php/.test(g.message.body.content), 'sendMail: one person, multipart (the plain text as before, plus HTML with the open image), saved to Sent Items');
  /* the desk after the first run: each company emailed has exactly one Emailed touch by "Peak email", and moved To contact -> Emailed */
  let D = desk(); const ev0 = events(), sent0 = ev0.filter(e => e.t === 'sent');
  ok(sent0.length === 10 && sent0.every(e => /^pm-[0-9a-f]{12}$/.test(e.sid) && e.dref === e.sid && e.w === 'sponsor' && e.org), 'each send logged with its own send id and the desk company');
  ok(sent0.every(e => { const R = D.sponsor[e.org]; return R && R.stage === 'emailed' && auto(R).length === 1 && auto(R)[0].ref === e.sid && auto(R)[0].m === 'email' && auto(R)[0].out === 'sent' && R.owner === ''; }), 'a send logs exactly one Emailed touch on the desk and moves the stage; nobody becomes owner');
  ok(ev0.filter(e => e.t === 'desk' && e.ok).length === 10, 'ten desk updates, all ok');
  /* the same send told to the desk again (as a retry would): the desk keeps it once */
  fs.writeFileSync(path.join(TMP, 'push.php'), "<?php require getenv('PUB') . '/lib.php'; echo json_encode(pmDeskPush(json_decode(stream_get_contents(STDIN), true)));");
  const again = JSON.parse(spawnSync('php', [path.join(TMP, 'push.php')], { input: JSON.stringify(sent0[0]), env: { ...ENV, PUB } }).stdout.toString() || '{}');
  ok(again.ok && /already/.test(again.why) && auto(desk().sponsor[sent0[0].org]).length === 1, 'a repeated ref is not doubled');
  ok(!M.sent.some(x => /\[DRAFT/.test(x.message.subject)), 'no draft went out');
  ok(M.sent.every(x => L.lists.sponsors.some(p => p.to === x.message.toRecipients[0].emailAddress.address)), 'only sponsors went (expo is paused)');
  out = await cron(NOW1 + 600); ok(/already went/.test(out) && M.sent.length === 10, 'same hour again: nothing more');
  const before = M.tokenN;
  /* day two with the desk down: the emails still go, once each; the desk is told on the next run */
  out = await cron(T(2026, 11, 18, 10), 'run', { PEAK_MAIL_DESKFAIL: '1' }); ok(M.sent.length === 22, 'day two: 12 an hour (total ' + M.sent.length + ')');
  ok(M.tokenN > before, 'expired access token renewed from the refresh token');
  ok(!fs.readFileSync(path.join(DATA, 'ms.json'), 'utf8').includes('RT-SECRET'), 'renewed token still sealed');
  const day2 = events().filter(e => e.t === 'sent').slice(10);
  D = desk();
  ok(day2.length === 12 && day2.every(e => D.sponsor[e.org].stage === 'new' && !auto(D.sponsor[e.org]).length) && /12 desk updates wait for the next run/.test(out), 'desk down: all 12 sent anyway, none on the desk yet, and the run says so: ' + out.trim().slice(-90));
  ok(events().filter(e => e.t === 'desk' && !e.ok).length === 1, 'after the first desk failure the run stops trying (one failed try logged, no time lost)');
  out = await cron(T(2026, 11, 18, 10, 30));
  D = desk();
  ok(/desk: 12 caught up/.test(out) && M.sent.length === 22, 'the next run catches the desk up and sends nothing more this hour: ' + out.trim());
  ok(day2.every(e => auto(D.sponsor[e.org]).length === 1 && D.sponsor[e.org].stage === 'emailed'), 'a desk failure did not break or repeat a send: each of the 12 has exactly one Emailed touch');

  /* 7. a click, a scanner, an unsubscribe */
  /* a day-two email: the test server's clock is day one, so the click is not "within a minute of sending" (a scanner) */
  const body0 = M.sent[12].message.body.content, to0 = M.sent[12].message.toRecipients[0].emailAddress.address;
  const link = body0.match(/http:\/\/127\.0\.0\.1:8791(\/r\.php\?[^\s]+)/)[1];
  let rr = await req('GET', link, undefined, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' });
  ok(rr.status === 302 && rr.headers.location === 'https://peakpickleball.us/sponsors', 'tracked link forwards to the real page');
  await req('GET', link, undefined, { 'User-Agent': 'Microsoft SafeLinks scanner' });
  rr = await req('GET', link.replace(/s=[0-9a-f]+/, 's=000000000000'), undefined, {});
  ok(rr.headers.location === 'https://peakpickleball.us/', 'a forged link goes to the homepage, not anywhere');
  const ev1 = events(); ok(ev1.filter(e => e.t === 'click' && e.to === to0).length === 1 && ev1.filter(e => e.t === 'scan').length === 1, 'click counted once, scanner kept apart');
  const to1 = M.sent[1].message.toRecipients[0].emailAddress.address;
  /* the link is no longer in the email (20 Nov: reply STOP instead); u.php still works for any sent before, so make one the same way */
  const un = spawnSync('php', ['-r', 'require getenv("LIB"); $p = null; foreach ((pmJ("lists.json", ["lists" => []])["lists"] ?? []) as $ps) foreach ($ps as $x) if ($x["to"] === getenv("TO1")) $p = $x; $u = pmUnsubUrl($p["rid"]); echo substr($u, strpos($u, "/u.php"));'], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), TO1: to1 } }).stdout.toString();
  rr = await req('GET', un); ok(rr.status === 200 && /Unsubscribe<\/button>/.test(rr.text) && !events().some(e => e.t === 'unsub'), 'opening the link only shows the button');
  rr = await req('POST', un, ''); ok(/You are unsubscribed/.test(rr.text) && events().some(e => e.t === 'unsub' && e.to === to1), 'the button unsubscribes');
  const orgOf = to => events().find(e => e.t === 'sent' && e.to === to).org;
  D = desk(); let R1 = D.sponsor[orgOf(to1)];
  ok(R1.stage === 'notnow' && /not to be emailed/i.test(R1.notnow.why) && auto(R1).some(t => t.out === 'replied' && /unsubscribe link/.test(t.note)), 'an unsubscribe reaches the desk as a STOP: Not now, with the reason');

  /* 7b. opens: the 1x1 image in the HTML part */
  const px = M.sent[12].html.match(/http:\/\/127\.0\.0\.1:8791(\/o\.php\?[^"]+)"/)[1].replace(/&amp;/g, '&');
  rr = await req('GET', px); ok(rr.status === 200 && /image\/gif/.test(rr.headers['content-type']) && /no-store/.test(rr.headers['cache-control']), 'the open image answers as a GIF, never cached');
  await req('GET', px, undefined, { 'User-Agent': 'Mozilla/5.0 (via ggpht.com GoogleImageProxy)' });
  rr = await req('GET', px.replace(/s=[0-9a-f]+/, 's=000000000000'));
  ok(rr.status === 200 && events().filter(e => e.t === 'open').length === 2 && events().filter(e => e.t === 'open' && e.to === to0).length === 2, 'two opens counted for that person; a forged image link counts nothing but still answers');
  let pp = (await api('people', undefined, '&list=sponsors')).json.people.find(p => p.to === to0);
  ok(pp.opens === 2 && pp.open1 > 0 && pp.openLast >= pp.open1 && pp.clicks === 1, 'the per-person table: opens (first, last) and clicks');

  /* 7c. the book-a-time page */
  const to5 = M.sent[5].message.toRecipients[0].emailAddress.address, to6 = M.sent[6].message.toRecipients[0].emailAddress.address;
  const bk = x => M.sent[x].message.body.content.match(/http:\/\/127\.0\.0\.1:8791(\/b\.php\?[^\s]+)/)[1];
  rr = await req('GET', bk(5)); const slot = (rr.text.match(/name="slot" value="([^"]+)"/) || [])[1];
  ok(rr.status === 200 && slot === '2026-11-18 10:30' && /Tour of Peak/.test(rr.text) && events().some(e => e.t === 'bookview' && e.to === to5), 'the page shows the open times (24 hours notice: the first is Wed 10:30) and counts the view: ' + slot);
  const form = s => 'slot=' + encodeURIComponent(s) + '&name=Pat+Tester&note=' + encodeURIComponent('Bring the sponsor sheet');
  const FH = { 'Content-Type': 'application/x-www-form-urlencoded' };
  rr = await req('POST', bk(5), form(slot), FH);
  ok(/You are booked/.test(rr.text) && /1730 Briargate/.test(rr.text), 'booking a time: confirmed, with Peak\'s address');
  const bev = events().find(e => e.t === 'booked' && e.to === to5);
  D = desk(); const tour = D.tours.find(t => t.lead === orgOf(to5));
  ok(bev && bev.date === '2026-11-18' && bev.time === '10:30' && tour && tour.date === '2026-11-18' && tour.time === '10:30' && tour.by === 'Peak email' && /Pat Tester/.test(tour.who) && /sponsor sheet/.test(tour.note), 'the booking is on the Peak desk as a tour, with the contact and their note');
  ok(D.sponsor[orgOf(to5)].stage === 'meeting', 'and the company moved to Meeting / tour booked');
  const nt = fs.existsSync(NOTIFY) ? fs.readFileSync(NOTIFY, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
  ok(nt.length === 1 && nt[0].to === 'matthewsharpe@peakpickleball.us' && /booked a tour of peak/.test(nt[0].subject) && nt[0].body.includes(to5) && /Peak desk/.test(nt[0].body), 'Matthew gets a short heads-up from the server, addressed to his Peak Outlook (not the Traverse Gmail)');
  rr = await req('POST', bk(6), form(slot), FH); ok(/That time just went/.test(rr.text) && !events().some(e => e.t === 'booked' && e.to === to6), 'the same time for someone else: refused, nothing booked');
  rr = await req('GET', bk(5)); ok(/You are booked/.test(rr.text), 'opening the link again shows their booking');
  rr = await req('GET', bk(6)); ok(!rr.text.includes('value="' + slot + '"'), 'a taken time is not offered again');

  /* 8. replies, STOP, bounce notices, auto-replies; the mailbox is only read */
  const to2 = M.sent[2].message.toRecipients[0].emailAddress.address, to3 = M.sent[3].message.toRecipients[0].emailAddress.address, to4 = M.sent[4].message.toRecipients[0].emailAddress.address;
  const q = L.lists.sponsors.filter(p => !p.hold && !M.sent.some(x => x.message.toRecipients[0].emailAddress.address === p.to));
  const unsentReplier = q[0].to;
  const iso = t => new Date(t * 1000).toISOString();
  M.inbox = [
    { id: 'm1', from: { emailAddress: { address: to2.toUpperCase() } }, subject: 'RE: Test subject', bodyPreview: 'Sounds interesting, call me Thursday.', receivedDateTime: iso(T(2026, 11, 18, 11)) },
    { id: 'm2', from: { emailAddress: { address: to3 } }, subject: 'Re: Test subject', bodyPreview: 'STOP', receivedDateTime: iso(T(2026, 11, 18, 11)) },
    { id: 'm3', from: { emailAddress: { address: 'postmaster@peakpickleball.us' } }, subject: 'Undeliverable: Test subject', bodyPreview: 'Delivery has failed to these recipients or groups:', receivedDateTime: iso(T(2026, 11, 18, 11)) },
    { id: 'm4', from: { emailAddress: { address: to0 } }, subject: 'Automatic reply: Test subject', bodyPreview: 'I am out of the office until Monday.', receivedDateTime: iso(T(2026, 11, 18, 11)) },
    { id: 'm5', from: { emailAddress: { address: unsentReplier } }, subject: 'Sponsorship question', bodyPreview: 'We saw Peak and wondered ...', receivedDateTime: iso(T(2026, 11, 18, 11)) },
    { id: 'm6', from: { emailAddress: { address: 'someone@else.com' } }, subject: 'Lunch?', bodyPreview: 'unrelated', receivedDateTime: iso(T(2026, 11, 18, 11)) },
  ];
  M.bodies.m3 = 'Your message to ' + to4 + ' couldn\'t be delivered. ' + to4 + ' wasn\'t found at the domain.';
  const deskBefore = fs.readFileSync(path.join(DESK, 'events.log'), 'utf8').split('\n').length;
  out = await cron(T(2026, 11, 19, 10));
  const ev = events();
  ok(ev.some(e => e.t === 'reply' && e.to === to2 && !e.stop), 'reply found (address case ignored)');
  ok(ev.some(e => e.t === 'reply' && e.to === to3 && e.stop), 'STOP reply found');
  ok(ev.some(e => e.t === 'bounce' && e.to === to4), 'bounce notice read and matched');
  ok(ev.some(e => e.t === 'auto' && e.to === to0) && !ev.some(e => e.t === 'reply' && e.to === to0), 'auto-reply is not a reply');
  ok(ev.some(e => e.t === 'reply' && e.to === unsentReplier && e.before), 'someone who wrote before being emailed is marked');
  ok(!M.sent.some(x => x.message.toRecipients[0].emailAddress.address === unsentReplier), '... and never emailed');
  ok(!ev.some(e => e.to === 'someone@else.com'), 'unrelated mail ignored');
  ok(!M.calls.some(c => /^(DELETE|PUT)/.test(c) || /\/move|\/copy/.test(c)) && M.patched.every(p => p[0] === 'partnerships@peakpickleball.us' && JSON.stringify(p[2]) === '{"isRead":true}')
    && ['m1', 'm2', 'm3', 'm4', 'm5'].every(id => M.patched.some(p => p[1] === id)) && !M.patched.some(p => p[1] === 'm6'), 'nothing moved or deleted; in Peak Partnerships only the handled ones are marked read (m6, unrelated, left alone)');
  D = desk();
  const R2 = D.sponsor[orgOf(to2)], R3 = D.sponsor[orgOf(to3)], R4 = D.sponsor[orgOf(to4)];
  ok(auto(R2).some(t => t.out === 'replied' && t.mail && /Sounds interesting/.test(t.mail.text) && t.mail.mb === 'partnerships@peakpickleball.us') && !R2.next && R2.stage === 'emailed', 'a reply to a list email shows on the desk as a Replied touch; since 24 Nov it is one of Matthew’s My leads, so no follow-up goes on the shared Today (the desk’s own tests check he is told)');   /* 29 Nov: this check still expected the follow-up and had failed since the My leads change */
  ok(R3.stage === 'notnow' && auto(R3).some(t => t.out === 'replied' && /not to be emailed/.test(t.note)), 'a STOP reply: the desk marks it Not now (nobody owned it)');
  ok(auto(R4).some(t => t.out === 'bounced' && t.note.includes(to4)) && R4.stage === 'emailed', 'a bounce: a Bounced touch on the desk, the stage stays');
  const unsentOrg = L.lists.sponsors.find(p => p.to === unsentReplier).org;
  ok(auto(D.sponsor[unsentOrg]).some(t => t.out === 'replied') && D.sponsor[unsentOrg].next.date === today(), 'someone who wrote in before being emailed: on the desk too, with a follow-up today');
  ok(!fs.readFileSync(path.join(DESK, 'events.log'), 'utf8').split('\n').some(l => /"t":"note"/.test(l) && /Peak email/.test(l)), 'no more loose notes written into the desk log: everything goes through the desk’s own code');
  ok(M.sent.length === 34, 'day three: 12 more (total ' + M.sent.length + ')');
  const sentTo = M.sent.map(x => x.message.toRecipients[0].emailAddress.address);
  ok(new Set(sentTo).size === sentTo.length, 'nobody emailed twice');
  out = await cron(T(2026, 11, 19, 10, 30)); // inbox again: the same messages are not counted twice
  ok(events().filter(e => e.t === 'reply' && e.to === to2).length === 1, 'a reply is counted once');

  /* 9. stats */
  out = await cron(T(2026, 11, 19, 10, 40), 'stats');
  ok(/Peak email: Microsoft connected \(m\.sharpe@peakpickleball\.us, sending as partnerships@peakpickleball\.us\); sponsors RUNNING 34 sent\/\d+ waiting, 3 replied, 1 bounced, 1 unsub, 1 opened, 1 clicked, 1 booked/.test(out), 'stats line: ' + out.trim());
  s = (await api('state')).json;
  ok(s.lists.sponsors.sent === 34 && s.lists.sponsors.replied === 3 && s.lists.sponsors.bounced === 1 && s.lists.sponsors.unsubscribed === 1 && s.lists.sponsors.clicked === 1 && s.lists.sponsors.auto === 1, 'page counts');
  const rt = s.lists.sponsors.rates;
  ok(s.lists.sponsors.opened === 1 && s.lists.sponsors.opens === 2 && s.lists.sponsors.booked === 1 && rt.open === 2.9 && rt.click === 2.9 && rt.reply === 8.8 && rt.bounce === 2.9 && rt.booked === 2.9, 'rates per list: opened, clicked, replied, bounced, booked (of 34 sent) ' + JSON.stringify(rt));
  ok(s.deskPending === 0 && s.lists.sponsors.deskPending === 0, 'nothing waiting for the desk');
  ok(s.suppressedCount === 3, 'suppression: unsubscribed + STOP + bounced');

  /* 10. pause; a template edit pauses; an import that adds people pauses */
  await api('pause', { list: 'sponsors' }); let n0 = M.sent.length;
  await cron(T(2026, 11, 20, 10)); ok(M.sent.length === n0, 'paused: nothing sent');
  await api('start', { list: 'sponsors' });
  await api('template', { list: 'sponsors', subject: 'Test subject 2 for {company}', body: 'Hi {first}, https://peakpickleball.us/' });
  s = (await api('state')).json; ok(s.lists.sponsors.status === 'paused' && /email changed/.test(s.lists.sponsors.pausedWhy), 'editing the email pauses the list');
  await api('start', { list: 'sponsors' });
  const noMail = seed.leads.find(l => l.list !== 'renew' && !(l.contacts || []).length);
  fs.appendFileSync(path.join(DESK, 'events.log'), JSON.stringify({ t: 'contact', id: noMail.id, contact: { name: 'Pat Example', pos: 'Owner', email: 'pat@newcontact-test.com', phone: '' }, by: 'Brandon', at: NOW1 }) + '\n');
  const im2 = (await api('import', {})).json; ok(im2.diff.sponsors.added === 1 && im2.lists.sponsors.status === 'paused', 'new people from the desk pause a running list');
  await api('start', { list: 'sponsors' });

  /* 11. Brandon moves a queued lead on after the import: skipped at send time */
  const nextUp = JSON.parse(fs.readFileSync(path.join(DATA, 'lists.json'), 'utf8')).lists.sponsors.filter(p => !p.hold && !sentTo.includes(p.to) && p.to !== unsentReplier)[0];
  const nextUp2 = JSON.parse(fs.readFileSync(path.join(DATA, 'lists.json'), 'utf8')).lists.sponsors.filter(p => !p.hold && !sentTo.includes(p.to) && p.to !== unsentReplier && p.org !== nextUp.org)[0];
  fs.appendFileSync(path.join(DESK, 'events.log'), JSON.stringify({ t: 'status', id: nextUp.org, status: 'contacted', by: 'Brandon', at: NOW1 }) + '\n'
    + JSON.stringify({ t: 'owner', id: nextUp2.org, owner: 'Cai Silva', by: 'Cai Silva', at: NOW1, v: 2 }) + '\n');
  n0 = M.sent.length; await cron(T(2026, 11, 20, 11));
  ok(M.sent.length > n0 && !M.sent.slice(n0).some(x => x.message.toRecipients[0].emailAddress.address === nextUp.to), 'a lead moved on the desk after import is not emailed');
  ok(!M.sent.slice(n0).some(x => x.message.toRecipients[0].emailAddress.address === nextUp2.to), 'a company Cai claimed after the import is not emailed (owned)');

  /* 12. Microsoft trouble (the sponsors list has run out by now: the expo list carries these) */
  await api('template', { list: 'expo', subject: 'Expo test for {company}', body: 'Hi {first}, https://peakpickleball.us/' });
  ok((await api('start', { list: 'expo' })).status === 200, 'expo started');
  M.sendFail = { code: 429, err: 'ApplicationThrottled', once: true }; n0 = M.sent.length;
  out = await cron(T(2026, 11, 20, 12)); ok(/trying next hour/.test(out) && M.sent.length === n0, '429: stops, nothing lost');
  M.sendFail = { code: 400, err: 'ErrorInvalidRecipients', msg: 'invalid recipient', once: true };
  out = await cron(T(2026, 11, 20, 13)); ok(events().some(e => e.t === 'fail' && e.final), 'a refused address is marked and skipped');
  M.sendFail = { code: 403, err: 'ErrorMessageSubmissionBlocked', msg: 'blocked', once: true };
  out = await cron(T(2026, 11, 20, 14)); s = (await api('state')).json;
  ok(s.lists.sponsors.status === 'paused' && s.lists.expo.status === 'paused' && /refused to send/.test(s.lists.expo.pausedWhy), 'mailbox blocked: both lists paused');
  ok((await api('start', { list: 'expo' })).status === 200, 'expo started again after the block');
  out = await cron(T(2026, 11, 21, 10)); ok(/outside the sending window/.test(out), 'Saturday: outside the window');
  out = await cron(T(2026, 11, 26, 10)); ok(/outside the sending window/.test(out), 'Thanksgiving: day off');
  M.refreshFail = 'invalid_grant'; n0 = M.sent.length;
  out = await cron(T(2026, 11, 30, 10)); s = (await api('state')).json;
  ok(M.sent.length === n0 && s.conn.status === 'reconnect' && !s.conn.connected, 'refresh refused: needs reconnect, nothing sent');
  ok((await api('start', { list: 'expo' })).status === 409, 'Start blocked while it needs reconnect');

  /* 13b. tour confirmations from the Peak desk (2026-11-19): one per ref, the invite inside, failures kept for Outbox */
  M.refreshFail = null; M.sendFail = null;
  const php = (code, extra = {}) => new Promise(res => { const p = spawn('php', ['-r', 'require getenv("LIB"); ' + code], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), ...extra } }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', () => res(o)); });
  await php('pmW("ms.json", ["email" => "m.sharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "tok" => pmSeal(["r" => "RT-SECRET-9", "a" => "AT-9", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";');
  const tmsg = { ref: 'tc-abc123-0-r', to: 'Pat@Example.com', name: 'Pat Example', subject: 'Confirmed: your visit to Peak Pickleball', text: 'Hi Pat,\n\nWhen: Monday', html: '<p>Hi Pat</p>', ics: 'BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nEND:VCALENDAR\r\n',
    method: 'REQUEST', w: 'sponsor', org: 'x1', company: 'Acme', tid: 'abc123', seq: 0, by: 'Cai' };
  const tsend = (m) => php('echo json_encode(pmTourSend(json_decode(getenv("M"), true)));', { M: JSON.stringify(m) }).then(o => { try { return JSON.parse(o); } catch { return { raw: o }; } });
  n0 = M.sent.length;
  let tr = await tsend(tmsg); const raw = (M.raw || []).slice(-1)[0] || '';
  ok(tr.ok && !tr.dup && M.sent.length === n0 + 1, 'tour confirmation: sent once ' + JSON.stringify(tr));
  ok(/^To: Pat Example <pat@example.com>\r\n/m.test(raw) && /Content-Type: multipart\/mixed/.test(raw) && /Content-Type: multipart\/alternative/.test(raw) && /Content-Type: text\/calendar; charset=UTF-8; method=REQUEST/.test(raw) && /filename="invite.ics"/.test(raw) && !/o\.php|r\.php/.test(raw), 'tour confirmation MIME: text, HTML and text/calendar (method=REQUEST), plus invite.ics; no open image or tracked links');
  tr = await tsend(tmsg); ok(tr.ok && tr.dup && M.sent.length === n0 + 1, 'the same ref again: not sent twice');
  M.sendFail = { code: 503, err: 'ServiceUnavailable' };
  tr = await tsend({ ...tmsg, ref: 'tc-abc123-1-r', seq: 1 }); ok(!tr.ok && tr.kind === 'server' && /Microsoft did not answer/.test(tr.why) && M.sent.length === n0 + 1, 'Microsoft down: not sent, said plainly');
  let ts = JSON.parse(await php('echo json_encode(pmTourStats());')); ok(ts.sent.length === 1 && ts.open.length === 1 && ts.open[0].company === 'Acme', 'stats for Outbox: 1 sent, 1 not sent');
  M.sendFail = null; tr = await tsend({ ...tmsg, ref: 'tc-abc123-1-r', seq: 1 }); ts = JSON.parse(await php('echo json_encode(pmTourStats());'));
  ok(tr.ok && ts.sent.length === 2 && ts.open.length === 0, 'retried: sent, nothing left open');
  tr = await tsend({ ...tmsg, ref: 'tc-zzz-0-r', to: 'not-an-email' }); ok(!tr.ok && tr.kind === 'address' && M.sent.length === n0 + 2, 'a bad address is refused before Microsoft');
  tr = await tsend({ ...tmsg, ref: 'test-abc', test: 1, to: 'matthew@example.com' }); ts = JSON.parse(await php('echo json_encode(pmTourStats());'));
  ok(tr.ok && ts.tests === 1 && ts.sent.length === 2, 'a test from the desk\u2019s Settings is counted apart');
  ok((await php('echo json_encode([pmIsCalReply(["subject" => "Accepted: Confirmed: your visit"]), pmIsCalReply(["subject" => "Tentative: x"]), pmIsCalReply(["subject" => "Re: Confirmed: your visit"])]);')).trim() === '[true,true,false]', 'a calendar\u2019s Accepted/Tentative answer is not read as a reply; a real reply is');
  s = (await api('state')).json;
  ok(s.activity.some(a => /^Tour confirmation sent to pat@example.com \(Acme\), from the Peak desk by Cai$/.test(a.what)) && s.activity.some(a => /^Tour confirmation NOT sent to pat@example.com/.test(a.what)), 'the page\u2019s activity lists them');

  /* 13c. desk emails from the Peak desk (2026-11-19): once per ref, Reply-To the seller, never to the do-not-email list; {book} to the desk's page */
  const dsend = (m) => php('echo json_encode(pmDeskSend(json_decode(getenv("M"), true)));', { M: JSON.stringify(m) }).then(o => { try { return JSON.parse(o); } catch { return { raw: o }; } });
  const dmsg = { ref: 'dm00000000aa', to: 'Robin@Example.com', name: 'Robin Field', subject: 'Following up', text: 'Hi Robin,\n\nThanks,\nCai Silva\nPeak Pickleball', html: '<p>Hi Robin</p>', replyTo: 'cai@example.com', replyName: 'Cai Silva', w: 'sponsor', org: 'x1', company: 'Acme', by: 'Cai Silva' };
  n0 = M.sent.length; let dr = await dsend(dmsg); const draw = (M.raw || []).slice(-1)[0] || '';
  ok(dr.ok && !dr.dup && M.sent.length === n0 + 1, 'desk email: sent once ' + JSON.stringify(dr));
  ok(/^To: Robin Field <robin@example.com>\r\n/m.test(draw) && /^Reply-To: Cai Silva <cai@example.com>\r\n/m.test(draw) && /Content-Type: multipart\/alternative/.test(draw) && !/text\/calendar|o\.php|r\.php/.test(draw) && M.sent[M.sent.length - 1].message.subject === 'Following up', 'to the person, Reply-To the seller, text and HTML, no invite and no tracked links');
  dr = await dsend(dmsg); ok(dr.ok && dr.dup && M.sent.length === n0 + 1, 'the same ref again: not sent twice');
  dr = await dsend({ ...dmsg, ref: 'dm00000000ab', replyTo: '' }); ok(dr.ok && !/^Reply-To:/m.test((M.raw || []).slice(-1)[0]), 'no Reply-To when the seller set none (replies come to Matthew)');
  const unTo = events().find(e => e.t === 'unsub').to; n0 = M.sent.length;
  dr = await dsend({ ...dmsg, ref: 'dm00000000ac', to: unTo }); ok(!dr.ok && dr.kind === 'blocked' && /do-not-email list \(unsubscribed\)/.test(dr.why) && M.sent.length === n0, 'never to someone on the do-not-email list (they unsubscribed)');
  M.sendFail = { code: 503, err: 'ServiceUnavailable' }; dr = await dsend({ ...dmsg, ref: 'dm00000000ad' }); M.sendFail = null;
  ok(!dr.ok && dr.kind === 'server' && /Microsoft did not answer/.test(dr.why), 'Microsoft down: not sent, said plainly');
  const dst = JSON.parse(await php('echo json_encode(pmDeskMailStats());'));
  ok(dst.sent.length === 2 && dst.open.length === 1 && dst.open[0].company === 'Acme' && /Microsoft did not answer|ServiceUnavailable/.test(dst.open[0].why), 'stats for Outbox: 2 sent, 1 not sent (the do-not-email one never reached Microsoft) ' + JSON.stringify(dst.open.map(x => x.why)));
  s = (await api('state')).json;
  ok(s.activity.some(a => /^Desk email sent to robin@example.com \(Acme\), from the Peak desk by Cai Silva$/.test(a.what)) && s.activity.some(a => /^Desk email NOT sent to robin@example.com/.test(a.what)), 'the page\u2019s activity lists them');
  const bu = (await php('echo pmBookDesk(["kind" => "org", "org" => "abc", "to" => "pat@example.com", "person" => "Pat", "company" => "Acme", "list" => "sponsors", "rid" => "0123456789"]);', { PEAK_MAIL_BOOK_LEGACY: '', DESK_BOOK_BASE: 'https://example.test/peak-book/' })).trim();
  ok(/^https:\/\/example\.test\/peak-book\/\?o=[A-Za-z0-9_-]+\.[0-9a-f]{16}$/.test(bu), 'with the desk\u2019s booking code beside it, {book} goes to the desk\u2019s own page: ' + bu.slice(0, 70));
  {
    const P2 = PORT + 3, s2 = spawn('php', ['-S', '127.0.0.1:' + P2, '-t', PUB], { env: { ...ENV, PEAK_MAIL_BOOK_LEGACY: '', DESK_BOOK_BASE: 'https://example.test/peak-book/', PEAK_MAIL_NOW: String(NOW1) }, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 700));
    const path7 = bk(7), to7 = M.sent[7].message.toRecipients[0].emailAddress.address;
    const r7 = await new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port: P2, path: path7, method: 'GET', agent: false }, x => { x.resume(); x.on('end', () => res(x)); }); q.on('error', rej); q.end(); });
    s2.kill();
    ok(r7.statusCode === 302 && /^https:\/\/example\.test\/peak-book\/\?o=/.test(r7.headers.location || '') && events().some(e => e.t === 'bookview' && e.to === to7 && e.desk === 1), 'b.php sends them on to the desk\u2019s page (the view still counted here)');
  }

  /* 15. Peak Partnerships (2026-11-19): every email goes out as the shared mailbox; a Send As refusal is said plainly and never falls back;
     the connected mailbox only when the setting says so; replies (their own words, attachments by name), auto-replies and the ones in
     Matthew's own mailbox; Reply in the same thread */
  s = (await api('state')).json;
  ok(s.settings.sendFrom === 'partnerships@peakpickleball.us' && s.from.shared && s.from.email === 'partnerships@peakpickleball.us' && s.from.name === 'Peak Partnerships' && !s.from.warn, 'Send from: Peak Partnerships by default, its name as Microsoft has it (read from its Sent Items)');
  ok((await api('settings', { s: { sendFrom: 'info@peakpickleball.us' } })).status === 400, 'Send from takes only Peak Partnerships or the connected mailbox (never another shared mailbox)');
  M.sendAs = true; n0 = M.sent.length; const meSends = () => M.calls.filter(c => c === 'POST /graph/v1.0/me/sendMail').length, me0 = meSends();
  dr = await dsend({ ...dmsg, ref: 'dm00000000ba' });
  ok(!dr.ok && dr.kind === 'sendas' && /^Microsoft hasn't finished giving Send As yet, or it was removed: 403 ErrorSendAsDenied/.test(dr.why) && M.sent.length === n0 && meSends() === me0, 'Send As refused: said plainly, and nothing sent from Matthew’s own mailbox instead: ' + dr.why.slice(0, 90));
  tr = await tsend({ ...tmsg, ref: 'tc-sendas-0-r' }); ok(!tr.ok && tr.kind === 'sendas' && /Send As/.test(tr.why) && meSends() === me0, 'a tour confirmation the same');
  s = (await api('state')).json;
  ok(/^Microsoft hasn't finished giving Send As yet, or it was removed: 403/.test(s.from.warn) && /Nothing goes out from Matthew's own mailbox instead/.test(s.from.warn) && s.activity.some(a => /Send As/.test(a.what)), 'the page says so in plain words (and in its activity)');
  out = await cron(T(2026, 11, 24, 10), 'stats'); ok(/ATTENTION: Microsoft hasn't finished giving Send As/.test(out), 'the overnight check line says so too');
  M.sendAs = false; dr = await dsend({ ...dmsg, ref: 'dm00000000ba' }); s = (await api('state')).json;
  ok(dr.ok && M.sent[M.sent.length - 1].box === 'partnerships@peakpickleball.us' && !s.from.warn && s.from.sendas.ok, 'Send As back: the same email goes (its retry), and the warning clears');
  s = (await api('settings', { s: { sendFrom: 'me' } })).json; ok(!s.from.shared && s.from.email === 'm.sharpe@peakpickleball.us' && s.settings.sendFrom === 'me', 'the fallback setting: the connected mailbox');
  dr = await dsend({ ...dmsg, ref: 'dm00000000bb' }); let last = M.sent[M.sent.length - 1];
  ok(dr.ok && last.box === 'me' && last.fromHead === '' && meSends() === me0 + 1, 'then it sends from the connected mailbox (no From line: Microsoft fills it in)');
  s = (await api('settings', { s: { sendFrom: 'partnerships@peakpickleball.us' } })).json; ok(s.from.shared && s.settings.sendFrom === 'partnerships@peakpickleball.us', 'and back to Peak Partnerships');
  M.noAccess = true; s = (await api('fromcheck', {})).json;
  ok(/does not let the connected mailbox open partnerships@peakpickleball.us/.test(s.from.warn) && s.lists.expo.blocks.some(b => /open partnerships@/.test(b)), 'Check now: a shared mailbox that will not open is said plainly, and Start is held');
  M.noAccess = false; s = (await api('fromcheck', {})).json; ok(!s.from.warn && s.from.access.ok, 'and clears when it opens again');

  /* their replies on the desk card: a desk email to two people at a real company, then Kim replies and Lee's out of office answers */
  const DR = Object.values(desk().sponsor).find(R => !R.off && R.list !== 'renew' && R.stage === 'new' && !(R.touches || []).length);
  for (const [ref, to] of [['dm00000000ca', 'kim@replytest.com'], ['dm00000000cb', 'lee@replytest.com']]) await dsend({ ...dmsg, ref, to, name: '', replyTo: '', org: DR.id, company: DR.name });
  M.inbox = [
    { id: 'k1', from: { emailAddress: { address: 'kim@replytest.com', name: 'Kim Reyes' } }, subject: 'RE: Following up', bodyPreview: 'Yes, Thursday works.', hasAttachments: true, internetMessageId: '<k1@replytest.com>', receivedDateTime: new Date().toISOString() },
    { id: 'k2', from: { emailAddress: { address: 'lee@replytest.com', name: 'Lee Park' } }, subject: 'Automatic reply: Following up', bodyPreview: 'I am out until Monday.', internetMessageId: '<k2@replytest.com>', receivedDateTime: new Date().toISOString() },
    { id: 'k3', from: { emailAddress: { address: 'stranger@nowhere.com' } }, subject: 'Hello', bodyPreview: 'who is this', receivedDateTime: new Date().toISOString() },
  ];
  M.unique.k1 = 'Yes, Thursday works.\r\n\r\nKim\r\n\r\nOn Wed, Nov 19, 2026 at 3:00 PM Peak Partnerships <partnerships@peakpickleball.us>\r\nwrote:\r\n> Hi Kim,\r\n> Following up';
  M.atts.k1 = [{ name: 'image001.png', isInline: true }, { name: 'Sponsor terms.pdf', isInline: false }];
  M.patched = [];
  out = await cron(T(2026, 11, 24, 10, 30));
  const KR = desk().sponsor[DR.id], kt = (KR.touches || []).find(t => t.mail && t.mail.from === 'kim@replytest.com'), lt = (KR.touches || []).find(t => t.mail && t.mail.from === 'lee@replytest.com');
  ok(kt && kt.out === 'replied' && kt.mail.text === 'Yes, Thursday works.\n\nKim' && kt.mail.name === 'Kim Reyes' && kt.mail.subject === 'RE: Following up' && JSON.stringify(kt.mail.files) === '["Sponsor terms.pdf"]' && kt.mail.mid === 'k1' && kt.mail.imid === '<k1@replytest.com>', 'a reply to a desk email: on the card with who, the subject, their own words (the quoted history cut off) and the attachment by name (not the inline image)');
  ok(KR.next && KR.next.date === today() && /answer them/.test(KR.next.what), '... and a follow-up today, so it is on Today');
  ok(lt && lt.out === 'auto' && lt.mail.auto === 1 && /out until Monday/.test(lt.mail.text) && !events().some(e => e.t === 'reply' && e.to === 'lee@replytest.com') && events().some(e => e.t === 'auto' && e.to === 'lee@replytest.com' && e.org === DR.id), 'an out-of-office: on the card as an auto-reply, not counted as a reply');
  ok(M.patched.some(p => p[1] === 'k1') && M.patched.some(p => p[1] === 'k2') && !M.patched.some(p => p[1] === 'k3') && /1 other email in Peak Partnerships not matched to the desk/.test(out), 'handled ones marked read in Peak Partnerships; a stranger’s left unread and counted: ' + out.trim().slice(-80));
  /* the desk's Inbox (2026-11-20): every email in Peak Partnerships' Inbox goes there, matched or not; an auto-reply under Other */
  const inb = () => JSON.parse(spawnSync('php', ['-r', 'define("DATA_DIR", getenv("PEAK_DESK_DATA")); require getenv("PEAK_DESK_STORE"); echo json_encode(inAll());'], { env: { ...process.env, PEAK_DESK_DATA: DESK, PEAK_DESK_STORE: STORE } }).stdout.toString() || '[]');
  { const IB = inb(), i1 = IB.find(x => x.mid === 'k1'), i2 = IB.find(x => x.mid === 'k2'), i3 = IB.find(x => x.mid === 'k3');
    ok(i1 && i1.cat === 'mail' && i1.card && i1.card.id === DR.id && i1.text === 'Yes, Thursday works.\n\nKim' && i1.att.length === 1 && i1.att[0].n === 'Sponsor terms.pdf' && i1.mb === 'partnerships@peakpickleball.us' && i1.imid === '<k1@replytest.com>', 'the desk’s Inbox: Kim’s reply, on her card, her own words, the file (not the inline image)');
    ok(i2 && i2.cat === 'other' && i2.why === 'auto-reply' && i2.auto && i3 && i3.cat === 'mail' && !i3.card && i3.text === 'who is this', 'the out-of-office under Other; the stranger’s email to answer, on no card');
    ok(/on the desk's Inbox/.test(out) && !M.patched.some(p => p[1] === 'k3'), 'the stranger’s stays unread in Outlook until a seller opens it on the desk');
    const ot = JSON.parse(spawnSync('php', ['-r', 'require getenv("LIB"); echo json_encode([pmInboxOther(["from" => ["emailAddress" => ["address" => "noreply@microsoft.com"]], "subject" => "Your bill"]), pmInboxOther(["from" => ["emailAddress" => ["address" => "alerts@courtreserve.com"]], "subject" => "Court"]), pmInboxOther(["from" => ["emailAddress" => ["address" => "MicrosoftExchange329e71ec88ae4615bbc36ab6ce41109e@peakpickleball.us"]], "subject" => "Undeliverable: Hi"]), pmInboxOther(["from" => ["emailAddress" => ["address" => "sam@outlook.com"]], "subject" => "Sponsoring"]), pmInboxOther(["from" => ["emailAddress" => ["address" => "kim@x.com"]], "subject" => "RE: hi"], true)]);'], { env: { ...ENV, LIB: path.join(PUB, 'lib.php') } }).stdout.toString());
    ok(JSON.stringify(ot) === JSON.stringify(['Microsoft or system notice', 'CourtReserve', 'bounce', '', 'STOP (handled by itself)']), 'Other: Microsoft notices, CourtReserve, bounces and STOP; a person on outlook.com is mail to answer ' + JSON.stringify(ot)); }
  /* the 5-minute read (2026-11-20, cron.php inbox): Peak Partnerships' Inbox only, under one lock, so two reads never overlap */
  {
    const t5 = T(2026, 11, 24, 10, 40);
    M.inbox = [{ id: 'q1', from: { emailAddress: { address: 'quinn@quick.com', name: 'Quinn' } }, subject: 'Quick one', bodyPreview: 'Are you open Sunday?', internetMessageId: '<q1@quick.com>', receivedDateTime: new Date().toISOString() }];
    const holder = spawn('php', ['-r', '$f = fopen(getenv("L"), "c"); flock($f, LOCK_EX); echo "held\n"; sleep(5);'], { env: { ...ENV, L: path.join(DATA, 'scan.lock') } });
    await new Promise(r => holder.stdout.once('data', r));
    let q = await cron(t5, 'inbox');
    ok(/another read is going/.test(q) && !inb().some(x => x.mid === 'q1'), 'the 5-minute read while another read holds the lock: it skips (never two at once)');
    await new Promise(r => holder.on('close', r));
    const c0 = M.calls.length; q = await cron(t5 + 300, 'inbox'); const qc = M.calls.slice(c0);
    ok(inb().some(x => x.mid === 'q1' && x.cat === 'mail' && x.text === 'Are you open Sunday?') && /inbox: read mail/.test(q) && qc.some(c => /^GET \/graph\/v1\.0\/users\/partnerships(%40|@)peakpickleball\.us\/mailFolders\/inbox\/messages$/.test(c)) && !qc.some(c => /junkemail|\/me\/messages/.test(c)), 'then it reads Peak Partnerships’ Inbox only for the desk (no Junk, no message of Matthew’s own opened; his Inbox is only listed by the 16 Dec folder sorter) and the new email is on the desk’s Inbox: ' + q.trim().slice(0, 90));
    const c1 = M.calls.length; q = await cron(t5 + 600, 'inbox');
    ok(/inbox: nothing new/.test(q) && M.calls.slice(c1).filter(c => /mailFolders/.test(c)).length === 4, 'nothing new: four cheap looks (Peak Partnerships’ Inbox, Matthew\u2019s Sent Items, his Inbox for the 16 Dec folder sorter, and Partnerships’ Inbox again for the 17 Dec Indeed sorter), no line in run.log');
    /* 7 Dec (Matthew: "in my sent mail it shows i responded 11 on sat ... yes build it"): a reply from his own Outlook marks the email answered */
    const stOf = (mid) => { const o = JSON.parse(spawnSync('php', ['-r', 'define("DATA_DIR", getenv("PEAK_DESK_DATA")); require getenv("PEAK_DESK_STORE"); $A = inAll(); $S = inStates($A); foreach ($A as $R) if (($R["mid"] ?? "") === getenv("MID")) echo json_encode(["b" => $S[$R["iid"]]["b"] ?? "", "by" => $R["answered"]["by"] ?? ""]);'], { env: { ...process.env, PEAK_DESK_DATA: DESK, PEAK_DESK_STORE: STORE, MID: mid } }).stdout.toString() || '{}'); return o; };
    const b0 = stOf('q1');
    M.meSent = [{ id: 'ms1', sentDateTime: new Date(Date.now() - 86400000).toISOString(), toRecipients: [{ emailAddress: { address: 'Quinn@Quick.com' } }] }];
    q = await cron(t5 + 900, 'inbox'); const b1 = stOf('q1');
    ok(b0.b === 'open' && b1.b === 'open', 'an Outlook email to them from BEFORE their email does not count as an answer');
    M.meSent.push({ id: 'ms2', sentDateTime: new Date(Date.now() + 60000).toISOString(), ccRecipients: [{ emailAddress: { address: 'quinn@quick.com' } }] });
    q = await cron(t5 + 1200, 'inbox'); const b2 = stOf('q1');
    ok(b2.b === 'wait' && b2.by === 'Matthew Sharpe' && /marked 1 answered from your Outlook/.test(q), 'his Outlook reply after it (cc counts too): To answer becomes Waiting on them, answered by Matthew (' + JSON.stringify(b2) + ' ' + q.trim().slice(-60) + ')');
    q = await cron(t5 + 1500, 'inbox'); ok(/inbox: nothing new/.test(q), 'the next look: nothing to say');
    M.meSent = [];
    ok(!/RT-SECRET|AT-\d/.test(fs.readFileSync(path.join(DESK, 'inbox.log'), 'utf8')), 'no token in the desk’s Inbox log');
    /* 17 Dec 2026 (Matthew: "I gave Cai permission to use that email for Indeed so u can just folder those"): after the desk's read, Indeed's
       emails in Peak Partnerships' Inbox go to "Indeed (Cai)"; nothing the desk matched, no bounce, nothing deleted or marked read */
    {
      const at = (id, from, subject) => ({ id, from: { emailAddress: { address: from, name: 'x' } }, subject, bodyPreview: 'hi', internetMessageId: '<' + id + '@x>', receivedDateTime: new Date().toISOString() });
      M.sMoves = []; M.sFolders = []; M.meInbox = []; const p0 = M.patched.length;
      M.inbox = [at('ind1', 'no-reply@indeed.com', 'Interview request sent to Valeria Mena for Appointment Setter'), at('ind2', 'alerts@indeedemail.com', 'New applicant'),
                 at('ind3', 'postmaster@indeed.com', 'Undeliverable: x'), at('ind4', 'quinn@quick.com', 'Re: Quick one'), at('ind5', 'someone@else.com', 'Hello')];
      const c2 = M.calls.length; q = await cron(t5 + 1800, 'inbox'); const ic = M.calls.slice(c2);
      ok(M.sMoves.length === 2 && M.sMoves.every(([id, dest]) => ['ind1', 'ind2'].includes(id) && dest === 'SF-Indeed (Cai)') && M.sFolders.map(f => f.displayName).join() === 'Indeed (Cai)' && /inbox \(Partnerships\): sorted: 2 moved \(Indeed \(Cai\) 2\)/.test(fs.readFileSync(path.join(DATA, 'run.log'), 'utf8')), 'Indeed emails moved to "Indeed (Cai)" (folder made once), counts in run.log: ' + JSON.stringify(M.sMoves));
      ok(inb().some(x => x.mid === 'ind1') && !ic.some(c => /^(DELETE|PUT)/.test(c)) && M.patched.length === p0 && !ic.some(c => /\/me\/messages\/[^/]+\/move/.test(c)), 'the desk still read them first (on its Inbox), nothing deleted, read state untouched, Matthew\u2019s own mailbox unmoved');
      ok(!M.sMoves.some(([id]) => ['ind3', 'ind4', 'ind5'].includes(id)), 'a bounce, a desk-matched person and a stranger stay where they are');
      fs.writeFileSync(path.join(DATA, 'inbox-sort.off'), ''); M.sMoves = []; M.inbox = [at('ind6', 'no-reply@indeed.com', 'Another')]; q = await cron(t5 + 2100, 'inbox');
      ok(M.sMoves.length === 0, 'inbox-sort.off stops the Partnerships sort too'); fs.unlinkSync(path.join(DATA, 'inbox-sort.off'));
      M.inbox = []; M.sMoves = []; M.sFolders = [];
    }
    M.inbox = [];
  }
  /* the one-time fill (2026-11-20, cron.php inbox-backfill): what was already in Peak Partnerships' Inbox before the desk's Inbox began */
  {
    const tb = T(2026, 11, 24, 10, 55);
    M.inbox = [
      { id: 'b1', from: { emailAddress: { address: 'una@fill.com', name: 'Una' } }, subject: 'Still waiting', bodyPreview: 'Did anyone see this?', internetMessageId: '<b1@fill.com>', receivedDateTime: new Date(Date.now() - 5 * 86400e3).toISOString(), isRead: false },
      { id: 'b2', from: { emailAddress: { address: 'reed@fill.com' } }, subject: 'Seen', bodyPreview: 'Matthew read this one', internetMessageId: '<b2@fill.com>', receivedDateTime: new Date(Date.now() - 6 * 86400e3).toISOString(), isRead: true },
      { id: 'b3', from: { emailAddress: { address: 'no-reply@microsoft.com' } }, subject: 'Notice', bodyPreview: 'x', internetMessageId: '<b3@microsoft.com>', receivedDateTime: new Date(Date.now() - 7 * 86400e3).toISOString(), isRead: false },
      { id: 'q1', from: { emailAddress: { address: 'quinn@quick.com', name: 'Quinn' } }, subject: 'Quick one', bodyPreview: 'Are you open Sunday?', internetMessageId: '<q1@quick.com>', receivedDateTime: new Date().toISOString(), isRead: false }];
    const pc = M.patched.length; let q = await cron(tb, 'inbox-backfill');
    const IB = inb(), f1 = IB.find(x => x.mid === 'b1'), f2 = IB.find(x => x.mid === 'b2'), f3 = IB.find(x => x.mid === 'b3');
    ok(/"read":4,"added":3,"already":1,"open":1,"done":1,"other":1/.test(q) && f1 && f1.cat === 'mail' && !f1.done && f1.text === 'Did anyone see this?' && f2 && f2.done && f2.done.by === 'Outlook' && f3 && f3.cat === 'other' && M.patched.length === pc, 'the one-time fill: the unread one to answer, the one read in Outlook under Done, the notice under Other, the one already there left alone; nothing in the mailbox changed: ' + q.trim());
    q = await cron(tb + 60, 'inbox-backfill'); ok(/"added":0,"already":4/.test(q), 'run again: nothing twice');
    M.inbox = [];
  }
  /* Reply from the card: Microsoft's own reply on Kim's message, our words above hers */
  dr = await dsend({ ...dmsg, ref: 'dm00000000cc', to: 'kim@replytest.com', name: 'Kim Reyes', subject: 'RE: Following up', html: '<!DOCTYPE html><html><head></head><body><div>Great, see you Thursday.</div></body></html>', replyTo: '', org: DR.id, company: DR.name, reply: { k: kt.k, mid: 'k1', mb: 'partnerships@peakpickleball.us', imid: '<k1@replytest.com>' } });
  const rp = M.replies[M.replies.length - 1] || {};
  ok(dr.ok && rp.of === 'k1' && rp.box === 'partnerships@peakpickleball.us' && rp.create.message.toRecipients[0].emailAddress.address === 'kim@replytest.com' && rp.subject === 'RE: Following up'
    && /<body><div>Great, see you Thursday\.<\/div><br><div id="divRplyFwdMsg">/.test(rp.body.content) && events().some(e => e.t === 'deskmail' && e.ref === 'dm00000000cc' && e.re === 'reply' && e.ok), 'Reply: Microsoft’s own reply on her message in Peak Partnerships (same thread), our words above hers, sent');
  M.gone = ['k9']; n0 = M.sent.length;
  dr = await dsend({ ...dmsg, ref: 'dm00000000cd', to: 'kim@replytest.com', subject: 'RE: Following up', replyTo: '', org: DR.id, reply: { mid: 'k9', mb: 'partnerships@peakpickleball.us', imid: '<k9@replytest.com>' } }); last = M.sent[M.sent.length - 1];
  ok(dr.ok && M.sent.length === n0 + 1 && last.inReplyTo === '<k9@replytest.com>' && last.box === 'partnerships@peakpickleball.us' && events().some(e => e.ref === 'dm00000000cd' && e.re === 'thread'), 'her message gone from the mailbox: a new email in the same thread (In-Reply-To) instead');
  /* Matthew's own mailbox: read only for people emailed from it before (a row with no From); his other mail stays his */
  await php('pmLog(["t" => "deskmail", "ref" => "dm00000000ee", "to" => "old@before.com", "w" => "sponsor", "org" => getenv("ORG"), "company" => "X", "by" => "Cai", "subject" => "Old", "ok" => true, "at" => time() - 86400]); echo "ok";', { ORG: DR.id });
  M.inbox = []; M.patched = [];
  M.meInbox = [{ id: 'o1', from: { emailAddress: { address: 'old@before.com' } }, subject: 'RE: Old', bodyPreview: 'Matthew, yes please.', internetMessageId: '<o1@before.com>', receivedDateTime: new Date().toISOString() },
    { id: 'o2', from: { emailAddress: { address: 'kim@replytest.com' } }, subject: 'Personal note', bodyPreview: 'to Matthew only', internetMessageId: '<o2@replytest.com>', receivedDateTime: new Date().toISOString() }];
  out = await cron(T(2026, 11, 24, 11));
  const ot = (desk().sponsor[DR.id].touches || []).find(t => t.mail && t.mail.from === 'old@before.com');
  ok(ot && ot.mail.mb === 'm.sharpe@peakpickleball.us' && /yes please/.test(ot.mail.text) && !events().some(e => e.t === 'reply' && e.mail && e.mail.mid === 'o2') && !M.patched.length, 'Matthew’s own mailbox: a reply to an email sent from it before is read; mail from others stays his; nothing there is marked');
  /* 16 Dec 2026 (Matthew: "any company that responds to my email ... becomes one of my leads"; the raceway in his own mailbox): someone else
     at a company he emailed from his mailbox is matched by the domain; an automatic answer is told by its words; both carry mine */
  { const DR2 = Object.values(desk().sponsor).find(R => !R.off && R.list !== 'renew' && R.stage === 'new' && !(R.touches || []).length && R.id !== DR.id);
    await php('pmLog(["t" => "deskmail", "ref" => "dm00000000f1", "to" => "boss@domtest.com", "from" => "m.sharpe@peakpickleball.us", "w" => "sponsor", "org" => getenv("ORG"), "company" => "Dom", "by" => "Matthew Sharpe", "subject" => "Partnering", "ok" => true, "at" => time() - 3600]); echo "ok";', { ORG: DR2.id });
    M.meInbox = [{ id: 'd1', from: { emailAddress: { address: 'coo@domtest.com', name: 'The COO' } }, subject: 'Domtest and Peak', bodyPreview: 'ZZCOO let us talk next week', internetMessageId: '<d1@domtest.com>', receivedDateTime: new Date().toISOString() },
      { id: 'd2', from: { emailAddress: { address: 'boss@domtest.com' } }, subject: 'RE: Partnering', bodyPreview: 'Thank you for contacting Domtest. We have received your email and will respond in 1-3 business days.', internetMessageId: '<d2@domtest.com>', receivedDateTime: new Date().toISOString() },
      { id: 'd3', from: { emailAddress: { address: 'pal@gmail.com' } }, subject: 'Hi', bodyPreview: 'unrelated', internetMessageId: '<d3@gmail.com>', receivedDateTime: new Date().toISOString() }];
    M.unique.d2 = 'Thank you for contacting Domtest. We have received your email and will respond in 1-3 business days.';
    out = await cron(T(2026, 11, 24, 12));
    const TT = desk().sponsor[DR2.id].touches || [], tc = TT.find(t => t.mail && t.mail.from === 'coo@domtest.com'), tb = TT.find(t => t.mail && t.mail.from === 'boss@domtest.com');
    ok(tc && tc.out === 'replied' && tc.mail.mine === 1 && tc.mail.his === 1 && /ZZCOO/.test(tc.mail.text), 'his own mailbox: a colleague on the domain he emailed (new subject, no thread) goes on that card as a reply to him');
    ok(tb && tb.out === 'auto' && tb.mail.his === 1 && events().some(e => e.t === 'auto' && e.to === 'boss@domtest.com') && !events().some(e => e.t === 'reply' && e.to === 'boss@domtest.com'), '“We have received your email” under a Re: subject is an automatic reply (by its words), his too');
    ok(!TT.some(t => t.mail && t.mail.from === 'pal@gmail.com') && !events().some(e => e.mail && e.mail.mid === 'd3'), 'a gmail.com stranger stays his own mail, untouched');
    const AU = JSON.parse(await php('echo json_encode([pmIsAuto(["subject" => "Re: Partnering"], "This mailbox is no longer monitored."), pmIsAuto(["subject" => "Re: Partnering"], "Thank you for reaching out, but we are not interested at this time."), pmInboxOther(["from" => ["emailAddress" => ["address" => "info@x.com"]], "subject" => "THANK YOU FOR YOUR EMAIL - Philips Healthcare"], false, "This is a confirmation that we have received your inquiry.")]);'));
    ok(JSON.stringify(AU) === JSON.stringify([true, false, 'auto-reply']), 'pmIsAuto / pmInboxOther read the words too ' + JSON.stringify(AU));
    M.meInbox = []; }
  const rt2 = JSON.parse(await php(String.raw`echo json_encode([pmReplyText("Thanks!\n\n-----Original Message-----\nFrom: x"), pmReplyText("Sure\r\n\r\n________________________________\r\nFrom: Peak\r\nSent: Wed"), pmReplyText("ok then\nFrom: Peak Partnerships <p@x.com>\nSent: Wednesday\nTo: k"), pmReplyText("> quoted line\nmine"), mb_strlen(pmReplyText(str_repeat("a", 5000)))]);`));
  ok(rt2[0] === 'Thanks!' && rt2[1] === 'Sure' && rt2[2] === 'ok then' && rt2[3] === 'mine' && rt2[4] < 3100, 'their own words: Original Message, Outlook’s line and From/Sent block, ">" lines cut; long ones capped ' + JSON.stringify(rt2.slice(0, 4)));
  const deskLog = fs.readFileSync(path.join(DESK, 'events.log'), 'utf8');
  ok(!/RT-SECRET|AT-\d/.test(deskLog), 'no token in the desk’s log');

  /* 16. Peak's own link address (X-16, 2026-11-20): one setting (peak-desk-data/peak-links.json) moves every address in a Peak email to
     https://links.peakpickleball.us; without it nothing changes; a bad value is ignored; Microsoft's redirect never moves; the handlers
     answer the new addresses' paths; `cron.php links-on` refuses while the check fails */
  {
    const LF = path.join(DESK, 'peak-links.json');
    const someone = '$S = pmState(); $p = null; foreach ((pmJ("lists.json", ["lists" => []])["lists"] ?? []) as $ps) foreach ($ps as $x) if (!$p && !empty($S["people"][$x["to"]]["sent"])) $p = $x;';
    const links = async (extra = {}) => JSON.parse(await php(someone + ' echo json_encode(["to" => $p["to"], "rid" => $p["rid"], "r" => pmTrack("https://peakpickleball.us/sponsorship", $p["rid"], true), "o" => pmOpenUrl($p["rid"]), "b" => pmBookUrl($p["rid"]), "u" => pmUnsubUrl($p["rid"]), "html" => pmHtml("Hi\n\nThe Peak Partnerships Team", pmOpenUrl($p["rid"]), "The Peak Partnerships Team"), "redir" => pmRedirect(), "base" => pmLinkBase()]);', extra));
    const noMock = { PEAK_MAIL_MOCK: '' };
    if (fs.existsSync(LF)) fs.rmSync(LF);
    let L = await links();
    ok(L.base === 'http://127.0.0.1:' + PORT && L.r.startsWith(L.base + '/r.php?'), 'no setting: the addresses are this folder, as before');
    L = await links(noMock);
    ok(L.base === 'https://traverseplatforms.com/peak-mail-31dc56' && L.r.startsWith('https://traverseplatforms.com/peak-mail-31dc56/r.php?r=') && L.o.startsWith('https://traverseplatforms.com/peak-mail-31dc56/o.php?') && /src="https:\/\/traverseplatforms\.com\/peak-mail-31dc56\/peak-logo\.png"/.test(L.html), 'no setting, live: traverseplatforms.com exactly as before');
    for (const bad of ['http://links.peakpickleball.us', 'https://links.example.com', 'https://links.peakpickleball.us/x', 'https://peakpickleball.us.evil.com', 'https://-x.peakpickleball.us']) {
      fs.writeFileSync(LF, JSON.stringify({ base: bad })); L = await links(noMock);
      ok(L.base === 'https://traverseplatforms.com/peak-mail-31dc56', 'a setting that is not https on a peakpickleball.us name is ignored: ' + bad);
    }
    fs.writeFileSync(LF, JSON.stringify({ base: 'https://links.peakpickleball.us', by: 'test' }));
    L = await links(noMock);
    const PB = 'https://links.peakpickleball.us/';
    ok(L.r.startsWith(PB + 'r.php?r=' + L.rid + '&l=') && L.o.startsWith(PB + 'o.php?r=' + L.rid + '&s=') && L.b.startsWith(PB + 'book.php?r=' + L.rid + '&s=') && L.u.startsWith(PB + 'u.php?r=' + L.rid + '&s='), 'on: clicks, opens, book a time (/book.php: SiteGround refuses /b.php at the top of a site) and the old unsubscribe are all on links.peakpickleball.us');
    ok(new RegExp('src="' + PB.replace(/\./g, '\\.') + 'peak-logo\\.png"').test(L.html) && L.html.includes('src="' + PB + 'o.php?r=') && !/traverseplatforms/i.test(L.html), 'on: the logo and the open image too; no traverseplatforms.com in the HTML');
    ok(L.redir === 'https://traverseplatforms.com/peak-mail-31dc56/oauth.php', 'Microsoft’s redirect never moves (it is registered in Entra)');
    /* a whole email as it renders: words, the {book} link, the HTML part */
    const em = JSON.parse(await php('echo json_encode(pmRender(["to" => "pat@example.com", "person" => "Pat Example", "first" => "Pat", "company" => "Acme", "town" => "Colorado Springs", "rid" => "0123456789", "org" => "x", "list" => "sponsors"], ["subject" => "Hi {first}", "body" => "See https://peakpickleball.us/sponsorship and book here: {book}"], ["signature" => "The Peak Partnerships Team\nPeak Pickleball", "address" => "1730 Briargate Blvd, Colorado Springs, CO 80920", "opens" => true], false));', noMock));
    ok(em.links === 1 && em.body.includes(PB + 'r.php?r=0123456789') && em.body.includes(PB + 'book.php?r=0123456789') && em.html.includes(PB + 'o.php?r=0123456789') && em.html.includes(PB + 'peak-logo.png') && !/traverseplatforms/i.test(em.body + em.html), 'a whole email on the Peak address: not one traverseplatforms.com in the words or the HTML');
    /* 2026-11-20 (Matthew: show peakpickleball.us, keep the tracking): the HTML shows the landing address, the link is still r.php */
    ok(/<a href="[^"]*\/r\.php\?r=0123456789[^"]*">peakpickleball\.us\/sponsorship<\/a>/.test(em.html) && /<a href="[^"]*\/book\.php\?r=0123456789[^"]*">Book a time<\/a>/.test(em.html) && !/>https?:\/\/[^<]*r\.php/.test(em.html), 'HTML link text: the landing address and "Book a time", never the long tracked address');
    ok(em.body.includes(PB + 'r.php?r=0123456789'), 'the plain-text part keeps the tracked address');
    /* the handlers answer those paths (the site's .htaccess sends the Peak name's /r.php etc. to this folder) */
    const get = (p, h = {}) => req('GET', p, undefined, h);
    const pathOf = u => u.slice(PB.length - 1);
    const n0 = events().length;
    let g = await get(pathOf(L.r), { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120' });
    ok(g.status === 302 && g.headers.location === 'https://peakpickleball.us/sponsorship' && events().slice(n0).some(e => (e.t === 'click' || e.t === 'scan') && e.to === L.to), 'r.php at the Peak path: the click is counted and they land on the page the email showed');
    g = await get(pathOf(L.o));
    ok(g.status === 200 && /image\/gif/.test(g.headers['content-type']) && events().slice(n0).some(e => e.t === 'open' && e.to === L.to), 'o.php at the Peak path: the open is counted');
    g = await get(pathOf(L.b).replace('/book.php?', '/b.php?')); ok(g.status === 200 && /Peak Pickleball/.test(g.text) && !/traverseplatforms/i.test(g.text) && !/action="b.php/.test(g.text), 'b.php (the Peak name’s /book.php) answers, nothing of Traverse on it, and its form posts back to the address it was opened at');
    g = await get(pathOf(L.u)); ok(g.status === 200 && /Stop these emails|You are unsubscribed/.test(g.text) && !/traverseplatforms/i.test(g.text), 'u.php at the Peak path answers (opening it changes nothing)');
    g = await get('/peak-logo.png'); ok(g.status === 200 && /image\/png/.test(g.headers['content-type']), 'the logo is served from this folder');
    /* with the desk's booking code beside it, {book} goes to the desk's page on the Peak address too */
    const bu2 = (await php('echo pmBookDesk(["kind" => "org", "org" => "abc", "to" => "pat@example.com", "person" => "Pat", "company" => "Acme", "list" => "sponsors", "rid" => "0123456789"]);', { ...noMock, PEAK_MAIL_BOOK_LEGACY: '', DESK_BOOK_BASE: 'https://example.test/peak-book/' })).trim();
    ok(/^https:\/\/links\.peakpickleball\.us\/book\/\?o=[A-Za-z0-9_-]+\.[0-9a-f]{16}$/.test(bu2), 'on: b.php forwards to the desk’s booking page at links.peakpickleball.us/book/: ' + bu2.slice(0, 60));
    /* the switch: links-on refuses while the check fails (a name with no DNS) and changes nothing; with the check passed it writes the one file; links-off removes it */
    fs.rmSync(LF);
    let o = await cron(NOW1, 'links-on', { PEAK_LINKS_HOST: 'x16-no-such-name.peakpickleball.us' });
    ok(!fs.existsSync(LF) && /FAIL\s+DNS: x16-no-such-name\.peakpickleball\.us does not resolve yet/.test(o), 'links-on with no DNS: refused, nothing written ' + o.split('\n')[0]);
    o = await cron(NOW1, 'links', { PEAK_LINKS_HOST: 'x16-no-such-name.peakpickleball.us' });
    ok(/does not resolve yet/.test(o) && /now: off, emails carry http:\/\/127\.0\.0\.1/.test(o) && /Not ready: nothing changed/.test(o) && !fs.existsSync(LF), 'links (the check) says what is missing and changes nothing');
    o = await cron(NOW1, 'links-on', { PEAK_LINKS_CHECK_PASS: '1' });
    ok(/^ON: every new Peak email and booking link now uses https:\/\/links\.peakpickleball\.us\./m.test(o) && JSON.parse(fs.readFileSync(LF, 'utf8')).base === 'https://links.peakpickleball.us', 'links-on once the check passes: the setting is written');
    ok(/links: on, https:\/\/links\.peakpickleball\.us/.test(await cron(NOW1, 'check')), 'cron.php check shows it');
    o = await cron(NOW1, 'links-off');
    ok(/^off: back to http:\/\/127\.0\.0\.1/m.test(o) && !fs.existsSync(LF) && fs.readFileSync(path.join(DESK, 'peak-links.log'), 'utf8').trim().split('\n').map(l => JSON.parse(l).t).join() === 'on,off', 'links-off: back to the old addresses, both switches logged');
    L = await links(noMock); ok(L.base === 'https://traverseplatforms.com/peak-mail-31dc56', 'and the emails are back on traverseplatforms.com');
  }

  /* 16b. 30 Nov (review item 3): an email's links keep working after the person leaves lists.json (a reply moves the company on). The
     person is found from the log's own 'sent' row; opens and clicks still count; the booking and unsubscribe pages still open; nothing
     about them is queued again. */
  {
    const LJ = path.join(DATA, 'lists.json'), keep = fs.readFileSync(LJ, 'utf8');
    const P0 = JSON.parse(await php('$S = pmState(); $p = null; foreach ((pmJ("lists.json", ["lists" => []])["lists"] ?? []) as $k => $ps) foreach ($ps as $x) if (!$p && !empty($S["people"][$x["to"]]["sent"])) $p = $x + ["list" => $k]; echo json_encode($p);'));
    const lj = JSON.parse(keep); for (const k of Object.keys(lj.lists)) lj.lists[k] = lj.lists[k].filter(p => p.to !== P0.to); fs.writeFileSync(LJ, JSON.stringify(lj));
    const U = JSON.parse(await php('$r = getenv("RID"); echo json_encode(["p" => pmByRid($r), "r" => pmTrack("https://peakpickleball.us/sponsorship", $r, true), "o" => pmOpenUrl($r), "b" => pmBookUrl($r), "u" => pmUnsubUrl($r), "bad" => pmByRid("0000000000"), "blocked" => pmBlocked(pmState(), getenv("TO"))]);', { RID: P0.rid, TO: P0.to }));
    ok(U.p.to === P0.to && U.p.past === true && U.p.list === P0.list && U.p.org === P0.org && U.p.company !== '' && Array.isArray(U.bad) && U.bad.length === 0, 'a person no longer on the lists is found by their link id from the sent row (past, same list, org and company); an unknown id is still nobody');
    ok(/already emailed|suppressed/.test(U.blocked), 'and they stay blocked from the lists (' + U.blocked + ')');
    const rel = u => u.replace(/^https?:\/\/[^/]+(\/peak-mail-31dc56)?/, '');
    const n1 = events().length;
    let g = await req('GET', rel(U.r), undefined, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/120' });
    ok(g.status === 302 && g.headers.location === 'https://peakpickleball.us/sponsorship' && events().slice(n1).some(e => (e.t === 'click' || e.t === 'scan') && e.to === P0.to), 'after leaving the list: a click on their email still counts and lands');
    g = await req('GET', rel(U.o));
    ok(g.status === 200 && events().slice(n1).some(e => e.t === 'open' && e.to === P0.to), 'after leaving the list: an open still counts');
    g = await req('GET', rel(U.b));
    ok((g.status === 302 || (g.status === 200 && !/That link did not work/.test(g.text))) && events().slice(n1).some(e => e.t === 'bookview' && e.to === P0.to), 'after leaving the list: their {book} link still opens the booking page (it said "That link did not work")');
    g = await req('GET', rel(U.u));
    ok(g.status === 200 && !/That link did not work/.test(g.text) && /Stop these emails|You are unsubscribed/.test(g.text), 'after leaving the list: the unsubscribe page still works for them');
    const sentNow = events().filter(e => e.t === 'sent' && e.to === P0.to).length;
    ok(sentNow === 1, 'and nobody was emailed by any of it (one sent row for them, as before)');
    fs.writeFileSync(LJ, keep);
  }

  /* 13. the address guard */
  ok((await api('settings', { s: { address: '[ADDRESS]' } })).status === 400, 'a placeholder address is refused');
  ok((await api('settings', { s: { rate: 31 } })).status === 400 && (await api('settings', { s: { rate: 20 } })).json.settings.rate === 20, 'rate capped at 30');

  /* 13b. the 29 Nov review: each on its own throwaway data folder, nothing sent */
  {
    const D2 = path.join(TMP, 'review-data'); fs.mkdirSync(D2, { recursive: true });
    const run = (code, now, rows) => { fs.writeFileSync(path.join(D2, 'events.log'), rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')); return spawnSync('php', ['-r', 'require getenv("LIB"); ' + code], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), PEAK_MAIL_DATA: D2, PEAK_MAIL_NOW: String(now) } }).stdout.toString(); };
    const H = T(2026, 11, 24, 9, 0), six = [10, 310, 610, 910, 1210, 1510].map((d, i) => ({ t: 'sent', l: 'sponsors', to: 'p' + i + '@example.com', at: H + d }));
    const base = [{ t: 'settings', s: { rate: 6, ramp: false }, at: H - 86400 }, { t: 'sent', l: 'sponsors', to: 'first@example.com', at: H - 86400 }];
    const bud = now => run('echo pmHourBudget(pmState());', now, [...base, ...six]);
    ok(bud(H + 1600) === '0' && bud(H + 3540) === '0' && bud(H + 3615) === '6' && bud(H + 3600 + 1800) === '6', 'the hour is the clock hour: 6 sent from 9:00 to 9:25 leave 0 until 10:00 and the full 6 at 10:00 (it used to be 0 again at 10:00, so lists went at half the rate)');
    ok(run('echo pmHourBudget(pmState());', H + 3615, [...base, ...six, { t: 'sent', l: 'sponsors', to: 'q@example.com', at: H + 3605 }]) === '5', 'a send already in this hour still counts against it');
    const sup = run('$S = pmState(); echo json_encode([$S["suppressed"]["a@example.com"] ?? "", $S["suppressed"]["b@example.com"] ?? "", $S["suppressed"]["c@example.com"] ?? "", pmBlocked($S, "A@example.com")]);', H,
      [{ t: 'sent', l: 'sponsors', to: 'a@example.com', at: H - 9000 }, { t: 'unsub', to: 'a@example.com', at: H - 8000 }, { t: 'suppress', to: 'a@example.com', why: 'x', at: H - 7000 }, { t: 'unsuppress', to: 'a@example.com', at: H - 6000 },
       { t: 'suppress', to: 'b@example.com', why: 'asked', at: H - 5000 }, { t: 'suppress', to: 'c@example.com', at: H - 5000 }, { t: 'unsuppress', to: 'c@example.com', at: H - 4000 }]);
    ok(sup === JSON.stringify(['unsubscribed', 'added by hand: asked', '', 'suppressed: unsubscribed']), 'adding an unsubscribed address by hand and taking it off again leaves the unsubscribe in place; a hand entry on its own still comes off (' + sup + ')');
    /* 30 Nov (review item 4): a table of real-world phrasings both ways (mail/tests/stop-phrasings.json): STOP, unsubscribe, remove me,
       no more emails ... are STOP; "Stop by anytime", "Remove the Tuesday slot", "Not interested in sponsoring but ..." are not */
    const ST = JSON.parse(fs.readFileSync(path.join(HERE, 'stop-phrasings.json'), 'utf8')), words = [...ST.yes, ...ST.no];
    const got = spawnSync('php', ['-r', 'require getenv("LIB"); $o = ""; foreach (json_decode(getenv("W"), true) as $w) $o .= pmIsStop($w) ? "1" : "0"; echo $o;'], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), PEAK_MAIL_DATA: D2, W: JSON.stringify(words) } }).stdout.toString();
    ok(words.length >= 60 && got.length === words.length, 'the STOP table ran (' + words.length + ' phrasings)');
    const wrong = words.filter((w, i) => (got[i] === '1') !== (i < ST.yes.length));
    ok(!wrong.length, 'STOP is read right on every phrasing of the table, ' + ST.yes.length + ' STOP and ' + ST.no.length + ' ordinary replies (wrong: ' + JSON.stringify(wrong) + ')');
    for (const w of ['Stop by anytime', 'Remove the Tuesday slot']) ok(got[words.indexOf(w)] === '0', '"' + w + '" is an ordinary reply, not STOP');
    for (const w of ['STOP', 'Please stop', 'Remove me', 'No more emails please', 'unsubscribe']) ok(got[words.indexOf(w)] === '1', '"' + w + '" is still STOP');
    const toH = run('foreach ([["Doe, Jane <x@y.example>", "a@b.example"], ["Zoë Ray", "z@b.example"], ["", "n@b.example"]] as [$n, $t]) foreach (explode("\r\n", pmMime(["to" => $t, "name" => $n, "subject" => "s", "body" => "b", "html" => "<p>b</p>", "fromHead" => "x <f@g.example>"])) as $l) if (str_starts_with($l, "To: ")) echo $l, "|";', H, []);
    ok(toH === 'To: "Doe, Jane x@y.example" <a@b.example>|To: =?UTF-8?B?' + Buffer.from('Zoë Ray').toString('base64') + '?= <z@b.example>|To: n@b.example|', 'the name in To: is quoted, so a comma or an address typed into a name is not a second mailbox (' + toH + ')');
    /* the log cannot be written: pmLog says so */
    fs.writeFileSync(path.join(D2, 'events.log'), ''); fs.chmodSync(path.join(D2, 'events.log'), 0o444);
    const lg = spawnSync('php', ['-r', 'require getenv("LIB"); echo pmLog(["t" => "try"]) ? "written" : "refused";'], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), PEAK_MAIL_DATA: D2 } }).stdout.toString();
    fs.chmodSync(path.join(D2, 'events.log'), 0o644);
    ok(lg === 'refused' && run('echo pmLog(["t" => "try"]) ? "written" : "refused";', H, []) === 'written', 'pmLog says when a row did not reach the log');
  }
  /* 13c. 29 Nov 2026 (Matthew: "No emails should go to anyone who has unsubscribed"): one rule at every way out, and it fails closed */
  {
    const D3 = path.join(TMP, 'noemail-data'); fs.mkdirSync(D3, { recursive: true }); for (const f of ['app.json', 'token.json']) if (fs.existsSync(path.join(DATA, f))) fs.copyFileSync(path.join(DATA, f), path.join(D3, f));
    const H = T(2026, 11, 24, 10, 0), rows = [{ t: 'unsub', to: 'un@example.com', at: H - 500 }, { t: 'reply', to: 'stop@example.com', stop: true, at: H - 400 }, { t: 'bounce', to: 'bn@example.com', at: H - 300 }, { t: 'suppress', to: 'hand@example.com', why: 'asked', at: H - 200 }];
    fs.writeFileSync(path.join(D3, 'events.log'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    const run3 = code => spawnSync('php', ['-r', 'require getenv("LIB"); ' + code], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), PEAK_MAIL_DATA: D3, PEAK_MAIL_NOW: String(H) } }).stdout.toString();
    const n0 = M.sent.length, ICS = 'BEGIN:VCALENDAR\\r\\nEND:VCALENDAR';
    const why = JSON.parse(run3('echo json_encode(array_map("pmNoEmail", ["UN@example.com", "stop@example.com", "bn@example.com", "hand@example.com", "fine@example.com"]));'));
    ok(/^This person unsubscribed: no email sent/.test(why[0]) && /replied STOP\): no email sent/.test(why[1]) && /^Email to this address bounced: no email sent/.test(why[2]) && /put on the do-not-email list: no email sent/.test(why[3]) && why[4] === '', 'the do-not-email rule: unsubscribed, STOP, bounced and added by hand are all refused, in words for the seller; anyone else may be emailed');
    const tour = JSON.parse(run3('$o = []; foreach (["un@example.com", "stop@example.com", "bn@example.com"] as $i => $t) foreach (["REQUEST", "CANCEL"] as $me) $o[] = pmTourSend(["ref" => "tour-na" . $i . strtolower($me), "to" => $t, "subject" => "Your visit", "text" => "x", "html" => "<p>x</p>", "ics" => "' + ICS + '", "method" => $me, "by" => "Test"]); echo json_encode($o);'));
    ok(tour.length === 6 && tour.every(x => !x.ok && x.kind === 'donotemail' && /no email sent/.test(x.why)) && M.sent.length === n0, 'tour confirmations and cancellations: never to an unsubscribed, STOP or bounced address');
    const desk = JSON.parse(run3('echo json_encode([pmDeskSend(["ref" => "dm00000000b1", "to" => "stop@example.com", "subject" => "Hi", "text" => "x", "html" => "<p>x</p>"]), pmDeskSend(["ref" => "dm00000000b2", "to" => "bn@example.com", "subject" => "Hi", "text" => "x", "html" => "<p>x</p>", "reply" => ["mid" => "AAMk1", "mb" => "partnerships@peakpickleball.us", "imid" => "<a@b>"]]), pmSendOne(["to" => "un@example.com", "subject" => "s", "body" => "b"]), pmSendOne(["to" => "hand@example.com", "mime" => "To: hand@example.com\r\n\r\nx"])]);'));
    ok(desk.length === 4 && desk.every(x => !x.ok && /no email sent/.test(x.why)) && M.sent.length === n0, 'desk emails, replies and the send function itself (the last gate) refuse the same addresses');
    const ref = fs.readFileSync(path.join(D3, 'events.log'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => r.t === 'refused');
    ok(ref.filter(r => r.path === 'tour').length === 6 && ref.filter(r => r.path === 'desk').length === 2 && ref.every(r => /no email sent/.test(r.why)), 'each refusal is written in the log with its reason (' + ref.length + ' rows)');
    fs.chmodSync(path.join(D3, 'events.log'), 0o000);
    const shut = JSON.parse(run3('echo json_encode([pmNoEmail("fine@example.com"), pmTourSend(["ref" => "tour-shut1", "to" => "fine@example.com", "subject" => "Your visit", "text" => "x", "html" => "<p>x</p>", "ics" => "' + ICS + '"]), pmDeskSend(["ref" => "dm00000000c1", "to" => "fine@example.com", "subject" => "Hi", "text" => "x", "html" => "<p>x</p>"]), pmSendOne(["to" => "fine@example.com", "subject" => "s", "body" => "b"])]);'));
    fs.chmodSync(path.join(D3, 'events.log'), 0o644);
    ok(/could not be read: no email sent/.test(shut[0]) && shut.slice(1).every(x => !x.ok && /could not be read/.test(x.why)) && M.sent.length === n0, 'the do-not-email list cannot be read: every way out refuses (it fails closed)');
  }
  /* 17. the sponsor follow-up (2026-11-30, Matthew: "approve all four, load 1 for tuesday"): a third list worked out from the log, each email a
     reply in the thread of the first one, PAUSED until Start, never before its day, everyone checked again just before their email */
  {
    const D4 = path.join(TMP, 'followup-data'), DK4 = path.join(TMP, 'followup-desk'); fs.mkdirSync(D4); fs.mkdirSync(DK4);
    for (const f of ['seed.json', 'expo-seed.json', 'peak-records.json', 'scans.json']) fs.copyFileSync(path.join(DESK, f), path.join(DK4, f));
    fs.copyFileSync(path.join(DATA, 'app.json'), path.join(D4, 'app.json'));
    const MON = T(2026, 11, 30, 10), TUE = T(2026, 12, 1, 9), NB = T(2026, 12, 1, 9, 0);
    const fenv = (now, more = {}) => ({ PEAK_MAIL_DATA: D4, PEAK_DESK_DATA: DK4, PEAK_MAIL_NOW: String(now), ...more });
    const fphp = (code, now = MON, more = {}) => php(code, fenv(now, more));
    const fcron = (now, cmd = 'run', input = null) => new Promise(res => { const p = spawn('php', [path.join(PUB, 'cron.php'), ...cmd.split(' ')], { env: { ...ENV, ...fenv(now) } }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', () => res(o)); if (input !== null) { p.stdin.write(input); } p.stdin.end(); });
    const fev = () => fs.readFileSync(path.join(D4, 'events.log'), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
    await fphp('pmW("ms.json", ["email" => "m.sharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "tok" => pmSeal(["r" => "RT-SECRET-9", "a" => "AT-9", "x" => pmNow() + 86400 * 30]), "at" => pmNow(), "refreshed" => pmNow()]); echo "ok";');
    M.sendAs = false; M.noAccess = false; M.sendFail = null; M.inbox = []; M.meInbox = [];
    /* 15 companies from the seed, each with its first email on 23-24 Nov (one on 25 Nov, outside the days the follow-up covers) */
    const co = seed.leads.filter(l => l.list !== 'renew').slice(0, 15), who = 'abcdefghijklmno'.split('');
    const addr = c => 'fu-' + c + '@co-' + c + '.example', FIRST = 'Partnering with Peak Pickleball';
    const rows = [], items = [];
    who.forEach((c, i) => {
      const at = c === 'k' ? T(2026, 11, 25, 10) : T(2026, 11, 23 + (i % 2), 9 + (i % 6));
      rows.push({ t: 'sent', l: 'sponsors', to: addr(c), from: 'partnerships@peakpickleball.us', subject: FIRST, by: 'Matthew Sharpe', sid: 'pm-fu' + c, html: true, at, w: 'sponsor', org: co[i].id, dref: 'pm-fu' + c, rid: '', person: 'Pat ' + c.toUpperCase(), company: co[i].name, role: '' });
      if (c !== 'n') items.push({ id: 'SENT-' + c, internetMessageId: '<first-' + c + '@peak.example>', subject: FIRST, sentDateTime: new Date((at + 20) * 1000).toISOString(), toRecipients: [{ emailAddress: { address: addr(c) } }] });
    });
    /* someone else's first email at almost the same time, to show the match is by address and subject */
    items.push({ id: 'SENT-other', internetMessageId: '<other@peak.example>', subject: 'Hosting your next event at Peak Pickleball', sentDateTime: items[0].sentDateTime, toRecipients: [{ emailAddress: { address: addr('a') } }] });
    M.sentItems = items; M.gone.push('SENT-m');   /* m's first email was deleted from Sent Items: the follow-up goes with In-Reply-To */
    const H0 = T(2026, 11, 25, 12);
    rows.push({ t: 'open', to: addr('b'), l: 'sponsors', at: H0 }, { t: 'click', to: addr('c'), l: 'sponsors', at: H0 },
      { t: 'reply', to: addr('d'), l: 'sponsors', w: 'sponsor', org: co[3].id, dref: 'reply:d', at: H0 }, { t: 'auto', to: addr('e'), l: 'sponsors', w: 'sponsor', org: co[4].id, dref: 'auto:e', at: H0 },
      { t: 'unsub', to: addr('f'), l: 'sponsors', w: 'sponsor', org: co[5].id, dref: 'unsub:f', at: H0 }, { t: 'bounce', to: addr('g'), l: 'sponsors', at: H0 },
      { t: 'reply', to: addr('h'), l: 'sponsors', stop: true, w: 'sponsor', org: co[7].id, dref: 'reply:h', at: H0 },
      { t: 'reply', to: 'boss@co-o.example', l: '', w: 'sponsor', org: co[14].id, dref: 'reply:o', at: H0 }, { t: 'suppress', to: addr('l'), why: 'asked', at: H0 });
    fs.writeFileSync(path.join(D4, 'events.log'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    /* the desk: Brandon owns i, Lance called j 3 days ago; a held second contact at a, never emailed (email #2 territory) */
    fs.writeFileSync(path.join(DK4, 'events.log'), [
      { t: 'owner', id: co[8].id, owner: 'Brandon Long', by: 'Brandon Long', at: MON - 86400, v: 2 },
      { t: 'touch', id: co[9].id, k: 'tk00000fu1', touch: { m: 'call', out: 'noanswer', note: '', when: MON - 3 * 86400 }, by: 'Lance', at: MON - 3 * 86400, v: 2 },
    ].map(r => JSON.stringify(r)).join('\n') + '\n');
    const rid = JSON.parse(await fphp('echo json_encode(array_map("pmRid", json_decode(getenv("A"), true)));', MON, { A: JSON.stringify(who.map(addr).concat(['held2@co-a.example'])) }));
    fs.writeFileSync(path.join(D4, 'lists.json'), JSON.stringify({ at: H0, lists: { sponsors: who.map((c, i) => ({ rid: rid[i], to: addr(c), first: 'Pat', person: 'Pat ' + c.toUpperCase(), role: '', company: co[i].name, town: '', org: co[i].id, kind: 'lead', flags: [], hold: '', src: 'desk research' }))
      .concat([{ rid: rid[15], to: 'held2@co-a.example', first: 'Held', person: 'Held Two', role: '', company: co[0].name, town: '', org: co[0].id, kind: 'lead', flags: [], hold: 'another contact at this organisation is queued', src: 'desk research' }]), expo: [] }, left: { sponsors: [], expo: [] } }));

    /* not loaded: Start is refused; the list is PAUSED */
    let b = JSON.parse(await fphp('$S = pmState(); echo json_encode(["st" => $S["lists"]["followup"]["status"], "b" => pmStartBlocks($S, "followup"), "draft" => pmIsDraft($S["templates"]["followup"])]);'));
    ok(b.st === 'paused' && b.draft && b.b.some(x => /not loaded/.test(x)) && b.b.some(x => /DRAFT/.test(x)), 'the follow-up starts PAUSED, a DRAFT, and Start is refused until it is loaded');
    /* load it: the approved words, the days of the first email, not before Tue 1 Dec 9 am */
    const BODY = 'Hi {first},\n\nFollowing up on my note last week. A quick look at the exposure a sponsor gets at Peak.\n\nWould you be open to a 20-minute walk-through of the building? Just reply with a day that works, or take a look at the space first: https://www.peakpickleball.us/\n\nThanks,';
    let out17 = await fcron(MON, 'followup load', JSON.stringify({ subject: 'Re: ' + FIRST, body: BODY, of: 'sponsors', since: '2026-11-23', until: '2026-11-24', notBefore: '2026-12-01 09:00', by: 'Matthew Sharpe (via Claude)' }));
    ok(/loaded \(PAUSED/.test(out17) && /14 first emails, 3 to follow up, 11 left out/.test(out17), 'loaded: 14 first emails on 23-24 Nov (the 25 Nov one is not covered), and the count (' + out17.split('\n')[2] + ')');
    for (const [c, w] of [['b', 'opened the first email'], ['c', 'clicked a link'], ['d', 'replied'], ['e', 'auto-reply'], ['f', 'unsubscribed'], ['g', 'bounced'], ['h', 'replied STOP'], ['i', 'owned by Brandon Long'], ['j', 'touched by Lance'], ['l', 'do-not-email'], ['o', 'someone else at the company replied']])
      ok(new RegExp('skip  ' + co[who.indexOf(c)].name.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*' + w).test(out17), 'left out: ' + w);
    ok(!out17.split('\n').some(l => /^  (SEND|skip)  /.test(l) && l.includes(co[10].name.slice(0, 20))), 'the 25 Nov first email is not followed up');
    b = JSON.parse(await fphp('$S = pmState(); echo json_encode(["st" => $S["lists"]["followup"]["status"], "b" => pmStartBlocks($S, "followup"), "q" => array_column(pmQueue($S, "followup"), "to"), "nb" => pmFollowConf($S["settings"])["notBefore"], "stats" => pmStats($S)["followup"], "sp" => pmStats($S)["sponsors"]["sent"]]);'));
    ok(b.st === 'paused' && b.b.length === 0, 'loaded: still PAUSED, and nothing blocks Start');
    ok(b.q.length === 3 && [addr('a'), addr('m'), addr('n')].every(x => b.q.includes(x)), 'the queue: a, m and n (' + b.q.join(' ') + ')');
    ok(b.nb === NB && b.stats.queued === b.q.length && b.stats.sent === 0 && b.stats.held === 11 && b.stats.notBefore === NB, 'stats: queued, left out (11) and not before Tue 1 Dec 9:00');
    ok(!b.q.includes('held2@co-a.example'), 'a held second contact (email #2) is never on the follow-up');
    /* the preview: the approved words, {first} filled, the signature, address and STOP line as on the first email, links tracked */
    const pv = JSON.parse(await fphp('$S = pmState(); $o = []; foreach (pmQueue($S, "followup") as $p) $o[] = pmRender($p, $S["templates"]["followup"], $S["settings"], false); echo json_encode($o);'));
    ok(pv.length === b.q.length && pv.every(m => m.subject === 'Re: ' + FIRST && /^Hi Pat,\n\nFollowing up on my note last week/.test(m.body) && /\/r\.php\?r=[0-9a-f]{10}&l=/.test(m.body) && /reply STOP\.$/.test(m.body) && /Briargate/.test(m.body) && /o\.php\?r=/.test(m.html)), 'the per-person preview: Re: subject, first name, tracked link, address, STOP line, open image');
    const n0 = M.sent.length, r0 = M.replies.length;
    /* Start today (Monday): it waits for Tuesday 9 am, nothing goes */
    await fphp('pmLog(["t" => "start", "l" => "followup", "by" => "Matthew Sharpe"]); echo "ok";');
    out17 = await fcron(MON);
    ok(/followup waits until Tue Dec 1, 9:00 am/.test(out17) && M.sent.length === n0 && M.replies.length === r0 && !fev().some(r => r.t === 'sent' && r.l === 'followup'), 'started on Monday: nothing is sent, the run says it waits until Tue Dec 1, 9:00 am');
    out17 = await fcron(T(2026, 12, 1, 8, 30));
    ok(M.replies.length === r0 && !fev().some(r => r.t === 'try' && r.l === 'followup'), 'Tuesday 8:30 am: still nothing');
    /* the sponsors and expo lists are not running here: only the follow-up sends */
    /* just before Tuesday 9 am: a opens the first email after all, so a drops off at send time */
    const T9 = TUE;
    fs.appendFileSync(path.join(D4, 'events.log'), JSON.stringify({ t: 'open', to: addr('a'), l: 'sponsors', at: T9 - 60 }) + '\n');
    out17 = await fcron(T9);
    const fs1 = fev().filter(r => r.t === 'sent' && r.l === 'followup');
    ok(fs1.length === 1 && fs1[0].to === addr('m') && fs1[0].re === 'thread' && /1 follow-ups/.test(out17), 'Tuesday 9 am: one follow-up (m); a opened at 8:59 and was left out (' + out17.trim().split('\n').pop() + ')');
    const mt = M.sent.slice(n0).find(x => x.message.toRecipients[0].emailAddress.address === addr('m'));
    ok(mt && mt.inReplyTo === '<first-m@peak.example>' && mt.message.subject === 'Re: ' + FIRST && /reply STOP/.test(mt.message.body.content) && /partnerships@peakpickleball\.us/.test(mt.fromHead), 'm\'s first email was gone from Sent Items: a new email with In-Reply-To <first-m@...>, as Peak Partnerships');
    const nf = fev().filter(r => r.t === 'fail' && r.l === 'followup');
    ok(nf.length === 1 && nf[0].to === addr('n') && nf[0].final && /Sent Items/.test(nf[0].why) && !M.sent.slice(n0).some(x => x.message.toRecipients[0].emailAddress.address === addr('n')), 'n\'s first email is not in Sent Items at all: not sent (never outside the thread), and never tried again');
    /* a second Tuesday: the createReply path, one that never opened */
    const P2 = addr('a').replace('fu-a', 'fu-p');
    fs.appendFileSync(path.join(D4, 'events.log'), JSON.stringify({ t: 'sent', l: 'sponsors', to: P2, from: 'partnerships@peakpickleball.us', subject: FIRST, at: T(2026, 11, 24, 15, 10), w: 'sponsor', org: co[10].id, dref: 'pm-fup', person: 'Pat P', company: co[10].name }) + '\n');
    M.sentItems.push({ id: 'SENT-p', internetMessageId: '<first-p@peak.example>', subject: FIRST, sentDateTime: new Date((T(2026, 11, 24, 15, 10) + 15) * 1000).toISOString(), toRecipients: [{ emailAddress: { address: P2 } }] });
    out17 = await fcron(T(2026, 12, 1, 10));
    const rp = M.replies.slice(r0).find(d => d.of === 'SENT-p');
    ok(rp && rp.subject === 'Re: ' + FIRST && rp.toRecipients.length === 1 && rp.toRecipients[0].emailAddress.address === P2 && rp.box === 'partnerships@peakpickleball.us', 'a reply to their first email in Peak Partnerships\' Sent Items (createReply), To them alone, Re: subject');
    ok(rp && /Following up on my note last week/.test(rp.body.content) && rp.body.content.indexOf('Following up') < rp.body.content.indexOf('Their words, quoted') && /r\.php\?r=/.test(rp.body.content) && /o\.php\?r=/.test(rp.body.content) && /reply STOP/.test(rp.body.content), 'its words above the first email, links tracked, the open image and the STOP line in it');
    const pr = fev().filter(r => r.t === 'sent' && r.l === 'followup' && r.to === P2);
    ok(pr.length === 1 && pr[0].re === 'reply' && pr[0].org === co[10].id, 'logged once as a follow-up (a reply in their thread)');
    const dk = JSON.parse(spawnSync('php', [path.join(TMP, 'desk-read.php')], { env: { ...process.env, PEAK_DESK_DATA: DK4, PEAK_DESK_STORE: STORE } }).stdout.toString()).sponsor[co[10].id]; ok((dk.touches || []).some(t => t.ref === pr[0].dref && /Re: Partnering/.test(t.note) && t.auto), 'the desk card shows the follow-up (an automatic email, not a person\'s touch)');
    b = JSON.parse(await fphp('$S = pmState(); echo json_encode(["st" => pmStats($S)["followup"], "sp" => pmStats($S)["sponsors"]["sent"], "p" => $S["people"][getenv("P2")]]);', T(2026, 12, 1, 10), { P2 }));
    ok(b.st.sent === 2 && b.st.queued === 0 && b.p.sent === T(2026, 11, 24, 15, 10) && b.p.list === 'sponsors' && b.p.fsent > 0, 'the follow-up has its own send time: the person still counts on the sponsors list (' + JSON.stringify([b.st.sent, b.st.queued]) + ')');
    /* 16 Dec 2026 (Matthew: "no one should have access to my own personal automations"): a send as Matthew (the Hot leads list) goes on the
       desk card as "Emailed by Matthew", no subject, no list name; any other list keeps its subject */
    { const rows = [{ t: 'sent', l: 'hot', to: addr('a'), subject: 'PRIVATE-HOT-SUBJECT', at: T(2026, 12, 1, 9), w: 'sponsor', org: co[10].id, dref: 'pm-hot-priv' },
        { t: 'sent', l: 'sponsors', to: addr('a'), subject: 'Open sponsor subject', at: T(2026, 12, 1, 9), w: 'sponsor', org: co[10].id, dref: 'pm-sp-open' }];
      const px = JSON.parse(await fphp('$o = []; foreach (json_decode(getenv("ROWS"), true) as $r) $o[] = pmDeskPush($r); echo json_encode($o);', T(2026, 12, 1, 10), { ROWS: JSON.stringify(rows) }));
      const tc = JSON.parse(spawnSync('php', [path.join(TMP, 'desk-read.php')], { env: { ...process.env, PEAK_DESK_DATA: DK4, PEAK_DESK_STORE: STORE } }).stdout.toString()).sponsor[co[10].id].touches || [];
      const th = tc.find(t => t.ref === 'pm-hot-priv'), ts = tc.find(t => t.ref === 'pm-sp-open');
      ok(px.every(x => x.ok) && th && ts && !JSON.stringify(th).includes('PRIVATE-HOT-SUBJECT') && !/hot/i.test(th.note) && /^Sent to /.test(th.note) && /Matthew/.test(JSON.stringify(th)), 'his own (Hot leads) send: on the desk card as emailed by Matthew, no subject or list name (' + (th && th.note) + ')');
      ok(ts && /Open sponsor subject/.test(ts.note), 'any other list keeps its subject on the card'); }
    /* nobody twice: another run sends nothing */
    const rl = M.replies.length, sl = M.sent.length; out17 = await fcron(T(2026, 12, 1, 11));
    ok(M.replies.length === rl && M.sent.length === sl && /followup done|nothing to send/.test(out17), 'the next hour sends nothing: everyone has had theirs');
    /* a re-import never touches the follow-up */
    const ri = await fphp('$r = pmImportSave("test"); echo json_encode(["keys" => array_keys($r), "lists" => array_keys(pmJ("lists.json", [])["lists"] ?? [])]);', T(2026, 12, 1, 11));
    ok(/"keys":\["sponsors","expo","hot"\]/.test(ri) && !/followup/.test(JSON.parse(ri).lists.join()), 'a re-import from the desk leaves the follow-up out of lists.json (' + ri + ')');
    /* the bounce pause counts the follow-up's own sends; a Sent Items that cannot be read stops the run without sending */
    b = JSON.parse(await fphp('echo json_encode(pmFollowOrig(pmState(), getenv("P2"), pmFrom()));', T(2026, 12, 1, 11), { P2 }));
    ok(b.ok && b.mid === 'SENT-p' && b.imid === '<first-p@peak.example>', 'the first email is found by address, subject and time (not the expo email to the same address a minute apart)');
    M.sentItemsFail = 503; b = JSON.parse(await fphp('echo json_encode(pmFollowOrig(pmState(), getenv("P2"), pmFrom()));', T(2026, 12, 1, 11), { P2 })); M.sentItemsFail = 0;
    ok(!b.ok && b.kind === 'server', 'Sent Items not answering: Microsoft trouble, the run stops and tries next hour');
  }
  /* 18. the hot leads (7 Dec, Matthew: "start emailing this hot leads with the best version of the sponsor emails"): the desk's Local advertisers
     cards (list ads) go on their own list, best rank first, never on the sponsors list; a person's touch or an owner keeps one off it */
  {
    const D5 = path.join(TMP, 'hot-data'), DK5 = path.join(TMP, 'hot-desk'); fs.mkdirSync(D5); fs.mkdirSync(DK5);
    for (const f of ['expo-seed.json', 'peak-records.json', 'scans.json']) if (fs.existsSync(path.join(DESK, f))) fs.copyFileSync(path.join(DESK, f), path.join(DK5, f));
    const s5 = JSON.parse(fs.readFileSync(path.join(DESK, 'seed.json'), 'utf8')); const dom = String(withMail[0].contacts.find(c => c.email).email).split('@')[1];
    const mk = (id, name, who) => ({ id, list: 'ads', name, kind: 'Auto dealer', contacts: [{ name: who, pos: 'Owner', email: who.toLowerCase().replace(/ /g, '.') + '@' + dom, pick: true, conf: 95 }] });
    s5.leads.push(mk('hotA', 'Hot A Motors', 'Ann Able'), mk('hotB', 'Hot B Roofing', 'Ben Baker'), mk('hotC', 'Hot C Dental', 'Cy Cole'));
    fs.writeFileSync(path.join(DK5, 'seed.json'), JSON.stringify(s5)); fs.writeFileSync(path.join(DK5, 'hot-rank.json'), JSON.stringify({ hotB: 1, hotA: 2 }));
    const h = JSON.parse(await php('$S = pmState(); $r = pmImport($S["settings"]); echo json_encode(["err" => $r["error"], "hot" => array_column($r["lists"]["hot"], "org"), "sp" => array_column($r["lists"]["sponsors"], "org"), "lists" => array_keys(PM_LISTS), "draft" => pmIsDraft($S["templates"]["hot"]), "paused" => $S["lists"]["hot"]["status"]]);', { PEAK_MAIL_DATA: D5, PEAK_DESK_DATA: DK5 }));
    ok(h.err === '' && h.hot.join() === 'hotB,hotA,hotC', 'hot leads: their own list, ranked first by rank, unranked last (' + h.hot.join() + ')');
    ok(!h.sp.some(x => /^hot/.test(x)) && h.sp.length > 0, 'the sponsors list no longer takes the Local advertisers cards');
    ok(h.lists.includes('hot') && h.draft && h.paused === 'paused', 'the hot list starts PAUSED with the DRAFT placeholder: nothing goes until its email is saved and Start is pressed');
    /* 7 Dec (Matthew: "make sure that we are contacting what we believe to be the best person we can"): the owner over the info@ inbox, a
       careers@/service@ inbox never, the pick list first, and a company on hold left off */
    const s6 = JSON.parse(fs.readFileSync(path.join(DK5, 'seed.json'), 'utf8'));
    const A6 = s6.leads.find(l => l.id === 'hotA'); A6.contacts = [{ name: '', pos: 'General email', email: 'info@' + dom, pick: false, conf: 95 }, { name: 'Ann Able', pos: 'Owner', email: 'ann.able@' + dom, pick: false, conf: 80 }];
    s6.leads.find(l => l.id === 'hotB').contacts = [{ name: '', pos: 'General email', email: 'careers@' + dom, pick: true, conf: 95 }, { name: 'Shop', pos: 'Dispatch', email: 'bbdispatch@' + dom, pick: false, conf: 95 }];
    s6.leads.push(mk('hotD', 'Hot D Cafe', 'Dee Dunn'), mk('hotE', 'Hot E Bank', 'Eve Ennis'));
    s6.leads.find(l => l.id === 'hotD').contacts.push({ name: 'Dan Dunn', pos: 'Line cook', email: 'dan.dunn@' + dom, conf: 95 });
    fs.writeFileSync(path.join(DK5, 'seed.json'), JSON.stringify(s6));
    fs.writeFileSync(path.join(D5, 'picks.json'), JSON.stringify({ hotD: 'Dan.Dunn@' + dom, hotE: 'hold: a national chain, no local contact' }));
    const h2 = JSON.parse(await php('$S = pmState(); $r = pmImport($S["settings"]); $q = array_values(array_filter($r["lists"]["hot"], fn($p) => $p["hold"] === "")); echo json_encode(["q" => array_map(fn($p) => $p["org"] . "=" . explode("@", $p["to"])[0], $q), "left" => $r["left"]["hot"], "held" => array_map(fn($p) => $p["to"] . " | " . $p["hold"], array_values(array_filter($r["lists"]["hot"], fn($p) => $p["hold"] !== "")))]);', { PEAK_MAIL_DATA: D5, PEAK_DESK_DATA: DK5 }));
    ok(h2.q.includes('hotA=ann.able'), 'the owner goes ahead of the info@ inbox (' + h2.q.join() + ')');
    ok(!h2.q.some(x => x.startsWith('hotB=')) && h2.held.some(x => /^careers@.*customer-service or jobs inbox/.test(x)) && h2.held.some(x => /^bbdispatch@/.test(x)) && h2.left.some(l => l.name === 'Hot B Roofing' && l.code === 'noaddress'), 'careers@ and a dispatch inbox are never emailed: the company waits for a real person');
    ok(h2.q.includes('hotD=dan.dunn') && !h2.q.includes('hotD=dee.dunn'), 'the pick list puts its person first, whatever the role says');
    ok(!h2.q.some(x => x.startsWith('hotE=')) && h2.left.some(l => l.name === 'Hot E Bank' && l.code === 'picked' && /national chain/.test(l.why)), 'a company held on the pick list is left off, with the reason');
    /* a company whose first email already went is never sent a second one to a better person, unless the pick list names them */
    fs.appendFileSync(path.join(D5, 'events.log'), JSON.stringify({ t: 'sent', l: 'hot', to: 'info@' + dom, org: 'hotA', at: 1 }) + '\n' + JSON.stringify({ t: 'sent', l: 'hot', to: 'dee.dunn@' + dom, org: 'hotD', at: 1 }) + '\n');
    const h3 = JSON.parse(await php('$S = pmState(); $r = pmImport($S["settings"]); echo json_encode(array_map(fn($p) => $p["org"] . "=" . explode("@", $p["to"])[0] . "|" . $p["hold"], $r["lists"]["hot"]));', { PEAK_MAIL_DATA: D5, PEAK_DESK_DATA: DK5 }));
    ok(h3.some(x => /^hotA=ann\.able\|this company already had its email \(to info@/.test(x)), 'already emailed at info@: the owner found later is held, not sent a second first email (' + h3.filter(x => x.startsWith('hotA')).join() + ')');
    ok(h3.some(x => x === 'hotD=dan.dunn|'), 'unless the pick list names them');
  }
  /* 14. nothing secret anywhere it could be seen */
  const logs = ['events.log', 'run.log'].map(f => fs.readFileSync(path.join(DATA, f), 'utf8')).join('');
  ok(!/RT-SECRET|AT-\d|mock-secret|TESTCODE12/.test(logs), 'no token, secret or code in the logs');
  ok((await req('GET', '/lib.php')).status === 404, 'lib.php answers 404');
  ok(!/Peak email/.test((await req('GET', '/cron.php')).text), 'cron.php does nothing on the web');
} catch (e) { failN++; console.log('ERROR', e); }
finally {
  srv.kill(); mock.close();
  console.log(`\n${pass} passed, ${failN} failed  (throwaway data: ${TMP})`);
  if (!failN) fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(failN ? 1 : 0);
}
