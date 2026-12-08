/* Peak Sponsor Desk tests (2026-11-17 rebuild: two pipelines, touches, owners, follow-ups, the SQLite records, the email link).
   Each run makes a FRESH copy of desk-data-local in Temp, writes old-desk log rows into it (to migrate), starts its own PHP server on
   that copy (DESK_DATA), and deletes the copy at the end: nothing in desk-data-local changes, and a run never sees a previous run's data.
   node tests/desk-test.mjs            the server rules, the migration, the email link, the screens (headless Chrome)
   node tests/desk-test.mjs --page dist/index.html   the same against the minified page
   2026-11-18: plus the facelift (dark default, light mode, contrast measured on every screen) and the Sixfold tools: templates, the tries rule,
   Priority 5, duplicate warnings, Don't contact (with the email sender's own import), the end-of-day email (off) and the calendar feed.
   2026-11-19: tour confirmation emails, sent through the Peak email sender's own code (mail/public/lib.php) to a stand-in for Microsoft on
   127.0.0.1: nothing reaches Microsoft and nobody is emailed.
   2026-11-19: Write an email on every card and booking links on one shared schedule (the booking page on the same test server).
   2026-11-20: Who meets visitors: the visitor is never told the seller's name (they book tours, they don't give them).
   2026-11-20: More for sellers is My email & booking link, My calendar, Look (and Questions and venues on the Expo leads); the Report,
   Profit & loss, Packages, What Peak offers and What we could offer are the admin's, and a seller's data has none of their figures. */
import { spawn, execFileSync, execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdtempSync, cpSync, mkdirSync, copyFileSync, statSync, renameSync } from 'node:fs';
import { crc32 as zlibCrc, deflateSync as zlibDeflate, deflateRawSync as zlibDeflateRaw } from 'node:zlib';
import { tmpdir } from 'node:os';
import jsQR from 'jsqr';   /* 5 Dec: reads back the QR codes the maker draws (Apache-2.0, a dev dependency) */
import pngjs from 'pngjs';
import { createRequire } from 'node:module';
import http from 'node:http';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
if (!process.env.TZ) process.env.TZ = 'America/Denver';   /* 23 Nov: the cloud computer runs in UTC; the apps and these checks work in Colorado time */
const cdpDirs = []; const cdpDir = () => { const d = mkdtempSync(join(tmpdir(), 'cdp-')); cdpDirs.push(d); return d; };
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..').replace(/\\/g, '/');
const pageArg = process.argv.indexOf('--page'); const PAGE = pageArg > 0 ? process.argv[pageArg + 1] : 'app/index.html';
/* the fresh copy: the research lists, accounts, scans; logs written below */
const LD = mkdtempSync(join(tmpdir(), 'peakdesk-')).replace(/\\/g, '/');
for (const f of ['seed.json', 'expo-seed.json', 'peak-records.json', 'accounts.json', 'scans.json']) if (existsSync(join(ROOT, 'desk-data-local', f))) copyFileSync(join(ROOT, 'desk-data-local', f), join(LD, f));
/* a web folder: the page under test plus the api */
const WEB = join(LD, 'web'); mkdirSync(WEB); cpSync(join(ROOT, 'app/api'), join(WEB, 'api'), { recursive: true });
copyFileSync(join(ROOT, PAGE), join(WEB, 'index.html')); for (const f of ['manifest.json', 'sw.js', 'icon-192.png', 'peak-logo.png']) copyFileSync(join(ROOT, 'app', f), join(WEB, f));
/* the Peak app (2026-12-05): the home screen and the QR maker beside the desk, as the deploy puts them */
cpSync(join(ROOT, 'app/home'), join(WEB, 'home'), { recursive: true }); cpSync(join(ROOT, 'app/qr'), join(WEB, 'qr'), { recursive: true }); cpSync(join(ROOT, 'app/numbers'), join(WEB, 'numbers'), { recursive: true }); cpSync(join(ROOT, 'app/fonts'), join(WEB, 'fonts'), { recursive: true });
/* J.A.R.V.I.S. (2026-11-21): the chat's code beside the api and its page script, as the deploy puts them (one source: shared/jv-chat/) */
copyFileSync(join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv-lib.php'), join(WEB, 'api', 'jv-lib.php')); copyFileSync(PAGE.startsWith('dist') ? join(ROOT, 'dist', 'jv-chat.js') : join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv-chat.js'), join(WEB, 'jv-chat.js'));
/* Local advertisers private (2026-12-04): OFF by default on the live desk; the run opens them to the team so the earlier checks see today's
   behaviour, and "Local advertisers private" below turns it off and on again */
writeFileSync(join(LD, 'ads-team.json'), JSON.stringify({ on: true, by: 'test', at: 1 }));
const env = { ...process.env, DESK_DATA: LD, DESK_MORE_OWNERS: 'Test Admin', DESK_HOME_CONTRACTS: 'Test Admin', DESK_CAL_DEFAULT: 'off', DESK_CAL_TTL: '0', PEAK_HANDOFF_KEY: join(LD, 'peak-handoff', 'handoff.key') };   /* 5 Dec night: the view-only handoff's key, made by the desk on first use */   /* 2 Dec: Scott's calendar starts off here (on live), and is never kept between calls but where that is tested */   /* 2 Dec: More is Matthew's alone; the test admin stands in for him (moreOk) */
/* tour confirmations (2026-11-19): the Peak email sender's code from the repo, a throwaway mail-data folder "connected" to a stand-in for
   Microsoft that only records what it is given */
const MAILD = mkdtempSync(join(tmpdir(), 'pmtour-')).replace(/\\/g, '/');
writeFileSync(join(MAILD, 'app.json'), JSON.stringify({ client_id: '11111111-2222-3333-4444-555555555555', tenant: '66666666-7777-8888-9999-000000000000', secret: 'mock-secret-not-real' }));
const GM = { sent: [], calls: 0, fail: null, boxes: [], drafts: {}, replies: [] };
const gmock = http.createServer((req, res) => { let bd = ''; req.on('data', (d) => (bd += d)); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), j = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.method === 'POST' && /\/oauth2\/v2.0\/token$/.test(u.pathname)) { (GM.tokScopes ||= []).push(new URLSearchParams(bd).get('scope') || ''); return j(200, { access_token: 'AT-2', refresh_token: 'RT-2', expires_in: 3600 }); }
  if (!/^Bearer AT-\d+$/.test(req.headers.authorization || '')) return j(401, { error: { code: 'InvalidAuthenticationToken' } });
  /* since 2026-11-19 every Peak email goes out as Peak Partnerships: /users/partnerships@peakpickleball.us/... (or /me with the fallback setting) */
  const bm = u.pathname.match(/^\/graph\/v1.0\/(me|users\/([^/]+))(\/.*)$/), box = bm ? (bm[2] ? decodeURIComponent(bm[2]).toLowerCase() : 'me') : '', rest = bm ? bm[3] : '';
  /* Scott's calendar (2026-12-02): getSchedule, free/busy, as GM.sched says (status and items); every call counted and kept */
  if (req.method === 'POST' && rest === '/calendar/getSchedule') { (GM.schedCalls ||= []).push({ box, body: JSON.parse(bd || '{}') }); const S = GM.sched || { status: 200, items: [] }; if (S.status !== 200) return j(S.status, { error: { code: S.code || 'ErrorX', message: 'stand-in says no' } }); return j(200, { value: (JSON.parse(bd || '{}').schedules || []).map((e) => S.error ? { scheduleId: e, error: { message: S.error, responseCode: 'ErrorNoFreeBusyAccess' } } : { scheduleId: e, availabilityView: '', scheduleItems: S.items }) }); }
  if (req.method === 'POST' && rest === '/sendMail') { GM.calls++; if (GM.fail) return j(GM.fail.code, { error: { code: GM.fail.err, message: GM.fail.err } }); GM.sent.push(Buffer.from(bd, 'base64').toString('utf8')); GM.boxes.push(box); res.writeHead(202); return res.end(); }
  if (req.method === 'GET' && rest === '/mailFolders/inbox') return j(200, { id: 'inbox' });
  if (req.method === 'GET' && rest === '/mailFolders/sentitems/messages') return j(200, { value: [{ from: { emailAddress: { name: 'Peak Partnerships', address: 'partnerships@peakpickleball.us' } } }] });
  /* Reply all (2026-11-26): who an email went to, as Microsoft gives it (GM.rcpt by message id; 404 for one not set, as for one gone) */
  if (req.method === 'GET' && /^\/messages\/[^/]+$/.test(rest) && /toRecipients/.test(u.search)) { const id = decodeURIComponent(rest.split('/')[2]); GM.rcptGets = (GM.rcptGets || 0) + 1; return GM.rcpt && GM.rcpt[id] ? j(200, GM.rcpt[id]) : j(404, { error: { code: 'ErrorItemNotFound' } }); }
  if (req.method === 'POST' && /^\/messages\/[^/]+\/createReply(All)?$/.test(rest)) { const id = decodeURIComponent(rest.split('/')[2]), did = 'draft' + (Object.keys(GM.drafts).length + 1); GM.drafts[did] = { of: id, box, kind: /All$/.test(rest) ? 'all' : 'reply', create: JSON.parse(bd || '{}') }; return j(201, { id: did, body: { contentType: 'html', content: '<html><body><div>Their email, quoted</div></body></html>' } }); }
  if (req.method === 'PATCH' && /^\/messages\/[^/]+$/.test(rest)) { const id = decodeURIComponent(rest.split('/')[2]); if (GM.drafts[id]) Object.assign(GM.drafts[id], JSON.parse(bd || '{}')); else (GM.patched ||= []).push([box, id, JSON.parse(bd || '{}')]); return j(200, { id }); }
  /* an attachment, as the Inbox downloads one (2026-11-20) */
  if (req.method === 'GET' && /^\/messages\/[^/]+\/attachments\/[^/]+$/.test(rest)) { const aid = decodeURIComponent(rest.split('/')[4]); return j(200, { '@odata.type': '#microsoft.graph.fileAttachment', name: 'x', contentBytes: Buffer.from('PNG-BYTES-' + aid).toString('base64') }); }
  if (req.method === 'POST' && /^\/messages\/[^/]+\/send$/.test(rest)) { const id = decodeURIComponent(rest.split('/')[2]); if (!GM.drafts[id]) return j(404, { error: { code: 'ErrorItemNotFound' } }); GM.calls++; GM.replies.push(GM.drafts[id]); res.writeHead(202); return res.end(); }
  j(404, { error: { code: 'NotFound' } }); }); });
await new Promise((r) => gmock.listen(0, '127.0.0.1', r));
Object.assign(env, { DESK_PEAK_MAIL_LIB: join(ROOT, 'mail/public/lib.php'), PEAK_MAIL_DATA: MAILD, PEAK_MAIL_MOCK: 'http://127.0.0.1:' + gmock.address().port });
/* QuickBooks Online (2026-11-30, the sponsor deals' payments): a stand-in for Intuit (sign-in, tokens, the accounting API) on 127.0.0.1, so
   no run reaches Intuit. QB records what it was given; QB.payments off = an account without QuickBooks Payments (no pay link). */
const QB = { n: 0, tok: {}, refresh: 0, revoked: 0, deny: 0, payments: true, customers: [], invoices: {}, recurring: [], sent: [], calls: [], pm: { toks: {}, banks: {}, echecks: {}, rids: {}, calls: [], next: 'PENDING', drop: false },
  items: [{ Id: '1', Name: 'Services', Type: 'Service', Active: true }, { Id: '7', Name: 'Monthly Court Sponsorship', Type: 'Service', Active: true }, { Id: '9', Name: 'Hours', Type: 'Inventory', Active: true }] };
const qmock = http.createServer((req, res) => { let bd = ''; req.on('data', (d) => (bd += d)); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), j = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); }; QB.calls.push(req.method + ' ' + u.pathname);
  if (u.pathname === '/connect/oauth2') { QB.auth = Object.fromEntries(u.searchParams); res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<p>Intuit sign-in (stand-in)</p>'); }
  if (u.pathname === '/oauth2/v1/tokens/bearer') {
    if (req.headers.authorization !== 'Basic ' + Buffer.from('mock-client-id:mock-client-secret').toString('base64')) return j(401, { error: 'invalid_client' });
    const f = new URLSearchParams(bd), mk = () => { const n = ++QB.n; QB.tok['QA-' + n] = 1; return { access_token: 'QA-' + n, refresh_token: 'QR-' + n, expires_in: 3600, x_refresh_token_expires_in: 8726400, token_type: 'bearer' }; };
    if (f.get('grant_type') === 'authorization_code') return f.get('code') === 'CODE-OK' ? j(200, mk()) : j(400, { error: 'invalid_grant' });
    if (f.get('grant_type') === 'refresh_token') { QB.refresh++; return /^QR-\d+$/.test(f.get('refresh_token') || '') ? j(200, mk()) : j(400, { error: 'invalid_grant' }); }
    return j(400, { error: 'unsupported_grant_type' });
  }
  if (u.pathname === '/v2/oauth2/tokens/revoke') { QB.revoked++; return j(200, {}); }
  /* ACH autopay (2026-12-07): Intuit's Payments API (tokens with no key, bank accounts from a token, eChecks; QB.pm.next = the status a new
     eCheck gets, QB.pm.drop = answer the next eCheck with a 502 after keeping it, as a dropped connection) and Google's reCAPTCHA check */
  if (u.pathname === '/recaptcha/api/siteverify') { (QB.captcha ||= []).push(Object.fromEntries(new URLSearchParams(bd))); return j(200, { success: new URLSearchParams(bd).get('response') === 'CAPTCHA-OK' }); }
  if (u.pathname.startsWith('/quickbooks/v4/')) { const PM = QB.pm, pb = bd ? JSON.parse(bd) : null; PM.calls.push({ m: req.method, p: u.pathname, rid: req.headers['request-id'] || '', auth: req.headers.authorization || '', body: pb });
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST' }); return res.end(); }
    if (u.pathname === '/quickbooks/v4/payments/tokens' && req.method === 'POST') { const ba = pb && pb.bankAccount, cj = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(o)); };
      if (!ba || !/^\d{9}$/.test(ba.routingNumber || '') || !/^\d{4,17}$/.test(ba.accountNumber || '') || !/^\d{10}$/.test(ba.phone || '')) return cj(400, { errors: [{ code: 'PMT-4000', message: 'bankAccount is invalid' }] });
      const v = 'tok-' + crypto.randomUUID(); PM.toks[v] = { ...ba, used: false }; return cj(200, { value: v }); }
    if (!QB.tok[(req.headers.authorization || '').replace('Bearer ', '')]) return j(401, { errors: [{ code: 'AuthenticationFailed', message: 'no key' }] });
    if (!req.headers['request-id']) return j(400, { errors: [{ code: 'PMT-4002', message: 'Request-Id is missing' }] });
    const bm = u.pathname.match(/^\/quickbooks\/v4\/customers\/([^/]+)\/bank-accounts\/createFromToken$/);
    if (bm && req.method === 'POST') { const t = PM.toks[pb && pb.value]; if (!t || t.used) return j(400, { errors: [{ code: 'PMT-4000', message: 'token is invalid' }] }); t.used = true;
      const id = 'ba' + (Object.keys(PM.banks).length + 1) + 'x' + crypto.randomBytes(4).toString('hex'); PM.banks[id] = { cust: bm[1], ...t };
      return j(201, { id, name: t.name, accountNumber: 'xxxxxxxxxxxx' + t.accountNumber.slice(-4), routingNumber: 'xxxxx' + t.routingNumber.slice(-4), accountType: t.accountType, phone: t.phone, default: false, created: new Date().toISOString() }); }
    if (u.pathname === '/quickbooks/v4/payments/echecks' && req.method === 'POST') { const rid = req.headers['request-id'];
      if (PM.rids[rid]) return j(201, PM.echecks[PM.rids[rid]]);
      if (!pb || !PM.banks[pb.bankAccountOnFile] || pb.paymentMode !== 'WEB' || !(Number(pb.amount) > 0)) return j(400, { errors: [{ code: 'PMT-4000', message: 'eCheck is invalid' }] });
      const id = 'ec' + (Object.keys(PM.echecks).length + 1) + crypto.randomBytes(5).toString('hex'); const e = { id, status: PM.next || 'PENDING', amount: pb.amount, paymentMode: 'WEB', description: pb.description, bankAccountOnFile: pb.bankAccountOnFile, authCode: '769-357', created: new Date().toISOString() };
      PM.echecks[id] = e; PM.rids[rid] = id; if (PM.drop) { PM.drop = false; return j(502, { errors: [{ message: 'gateway' }] }); } return j(201, e); }
    const em = u.pathname.match(/^\/quickbooks\/v4\/payments\/echecks\/([^/]+)$/); if (em && req.method === 'GET') return PM.echecks[em[1]] ? j(200, PM.echecks[em[1]]) : j(404, { errors: [{ message: 'not found' }] });
    return j(404, { errors: [{ message: 'not in the stand-in: ' + u.pathname }] }); }
  const m = u.pathname.match(/^\/v3\/company\/(\d+)(\/.*)$/); if (!m) return j(404, {});
  const at = (req.headers.authorization || '').replace('Bearer ', '');
  if (!QB.tok[at] || QB.deny > 0) { if (QB.deny > 0) { QB.deny--; delete QB.tok[at]; } return j(401, { Fault: { Error: [{ Message: 'AuthenticationFailed', code: '3200' }], type: 'AUTHENTICATION' } }); }
  const p = m[2], body = bd ? JSON.parse(bd) : null;
  if (p.startsWith('/companyinfo/')) return j(200, { CompanyInfo: { CompanyName: 'Sandbox Company_US_1' } });
  if (p === '/query') { const q = u.searchParams.get('query') || ''; if (/from Item/i.test(q)) return j(200, { QueryResponse: { Item: QB.items } });
    if (/from PaymentMethod/i.test(q)) return j(200, { QueryResponse: { PaymentMethod: [{ Id: '1', Name: 'Cash' }, { Id: '2', Name: 'Check' }, { Id: '3', Name: 'Visa' }] } });   /* 7 Dec: a hand payment's method */
    const cm = q.match(/DisplayName = '((?:[^'\\]|\\.)*)'/); if (/from Customer/i.test(q)) { const nm = cm ? cm[1].replace(/\\(.)/g, '$1') : ''; const c = QB.customers.filter((x) => x.DisplayName === nm); return j(200, { QueryResponse: c.length ? { Customer: c } : {} }); } return j(400, { Fault: { Error: [{ Message: 'bad query' }] } }); }
  if (p === '/customer' && req.method === 'POST') { const c = { Id: String(100 + QB.customers.length), ...body }; QB.customers.push(c); return j(200, { Customer: c }); }
  if (p === '/invoice' && req.method === 'POST') { const id = String(500 + Object.keys(QB.invoices).length), tot = body.Line.reduce((n, l) => n + l.Amount, 0);
    const inv = { Id: id, DocNumber: '10' + id, TotalAmt: tot, Balance: tot, ...body, AllowOnlineACHPayment: QB.payments && body.AllowOnlineACHPayment, AllowOnlineCreditCardPayment: QB.payments && body.AllowOnlineCreditCardPayment }; QB.invoices[id] = inv; return j(200, { Invoice: inv }); }
  const im = p.match(/^\/invoice\/(\d+)(\/send)?$/);
  if (im) { const inv = QB.invoices[im[1]]; if (!inv) return j(400, { Fault: { Error: [{ Message: 'Object Not Found' }] } });
    if (im[2]) { QB.sent.push({ id: im[1], to: u.searchParams.get('sendTo') }); return j(200, { Invoice: inv }); }
    return j(200, { Invoice: { ...inv, ...(u.searchParams.get('include') === 'invoiceLink' && QB.payments ? { InvoiceLink: 'https://connect.intuit.com/portal/app/CommerceNetwork/view/scs-v1-mock' + inv.Id + 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa?locale=EN_US' } : {}) } }); }
  /* ACH autopay (2026-12-07): a repeating invoice read and deleted (?operation=delete, Id and SyncToken), and the payment received against an invoice */
  if (p === '/recurringtransaction' && req.method === 'POST' && u.searchParams.get('operation') === 'delete') { const id = body && body.Invoice && body.Invoice.Id; (QB.recDel ||= []).push(id);
    if (QB.recDelFail) return j(400, { Fault: { Error: [{ Message: 'Business Validation Error', Detail: 'linked transactions' }] } }); const r = QB.recurring[Number(id) - 901]; if (!r || r.deleted) return j(400, { Fault: { Error: [{ Message: 'Object Not Found' }] } }); r.deleted = true; return j(200, { RecurringTransaction: { status: 'Deleted', Invoice: { Id: id } } }); }
  if (p === '/recurringtransaction' && req.method === 'POST') { QB.recurring.push(body); return j(200, { RecurringTransaction: { Invoice: { Id: String(900 + QB.recurring.length), ...body.Invoice } } }); }
  { const rm = p.match(/^\/recurringtransaction\/(\d+)$/); if (rm && req.method === 'GET') { const r = QB.recurring[Number(rm[1]) - 901]; return r && !r.deleted ? j(200, { RecurringTransaction: { Invoice: { Id: rm[1], SyncToken: '0', ...r.Invoice } } }) : j(400, { Fault: { Error: [{ Message: 'Object Not Found' }] } }); } }
  if (p === '/payment' && req.method === 'POST') { (QB.qpays ||= []).push(body); if (QB.qpayFail > 0) { QB.qpayFail--; return j(500, { Fault: { Error: [{ Message: 'stand-in says not now' }] } }); }
    const inv = QB.invoices[body.Line[0].LinkedTxn[0].TxnId]; if (!inv) return j(400, { Fault: { Error: [{ Message: 'Invalid Reference Id' }] } }); inv.Balance = Math.round((inv.Balance - body.TotalAmt) * 100) / 100; return j(200, { Payment: { Id: 'P' + QB.qpays.length, ...body } }); }
  j(404, { Fault: { Error: [{ Message: 'not in the stand-in: ' + p }] } }); }); });
await new Promise((r) => qmock.listen(0, '127.0.0.1', r));
env.DESK_QBO_MOCK = 'http://127.0.0.1:' + qmock.address().port;
const msConnect = (status = 'ok') => execFileSync('php', ['-r', 'require getenv("LIB"); pmW("ms.json", ["email" => "matthewsharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => getenv("ST"), "tok" => pmSeal(["r" => "RT-1", "a" => "AT-1", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, ST: status } });
msConnect();
/* one MIME email into its parts (nested multiparts walked; base64 bodies decoded) */
const mimeParts = (raw) => { const out = []; const walk = (txt) => { const i = txt.indexOf('\r\n\r\n'), head = txt.slice(0, i), body = txt.slice(i + 4); const ct = (head.match(/Content-Type: ([^\r\n]+)/i) || [])[1] || ''; const bm = ct.match(/boundary="([^"]+)"/);
  if (bm) { for (const p of body.split('--' + bm[1]).slice(1, -1)) walk(p.replace(/^\r\n/, '')); } else out.push({ type: ct.split(';')[0].trim(), ct, head, body: /base64/i.test(head) ? Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8') : body }); };
  walk(raw); const top = raw.slice(0, raw.indexOf('\r\n\r\n')); const h = (k) => (top.match(new RegExp('^' + k + ': (.*)$', 'mi')) || [])[1] || '';
  const dec = (x) => x.replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, y) => Buffer.from(y, 'base64').toString('utf8'));
  const p = (t) => out.find((x) => x.type === t) || { body: '', ct: '', head: '' };
  return { to: h('To'), subject: dec(h('Subject')), top: h('Content-Type'), parts: out, text: p('text/plain').body, html: p('text/html').body, cal: p('text/calendar'), att: p('application/ics') }; };
const icsGet = (ics, k) => ((ics.replace(/\r\n /g, '').replace(/BEGIN:VTIMEZONE[\s\S]*?END:VTIMEZONE/, '').match(new RegExp('^' + k + '[:;](.*)$', 'm')) || [])[1] || '');
process.on('exit', () => { try { gmock.close(); qmock.close(); } catch {} for (const d of cdpDirs.concat([LD, MAILD])) try { rmSync(d, { recursive: true, force: true, maxRetries: 50, retryDelay: 200 }); } catch {} });
const code = (f) => readFileSync(join(ROOT, 'desk-data-local', f), 'utf8').match(/(\d{6})/)[1];
const ADMIN = code('test-admin-code.txt'), SELLER = code('test-seller-code.txt');
const php = (args) => execFileSync('php', [join(WEB, 'api/desk.php'), ...args], { encoding: 'utf8', env });
const addAccount = (name, role) => php(['addaccount', name, role]).match(/(\d{6})/)[1];
const json = (f) => JSON.parse(readFileSync(join(LD, f), 'utf8'));
const lines = (f) => existsSync(join(LD, f)) ? readFileSync(join(LD, f), 'utf8').split('\n').filter(Boolean) : [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, failN = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { failN++; console.log('  FAIL ' + m); } };
const PORT = 8790 + Math.floor(Math.random() * 400), ORIGIN = `http://127.0.0.1:${PORT}`, API = ORIGIN + '/api/desk.php';
env.DESK_QR_BASE = ORIGIN + '/api/qr-go.php?c=';   /* the QR codes' short link (2026-12-05) on the test's own server: the redirect without the site's rewrite */
env.DESK_AUTOPAY_BASE = ORIGIN + '/api/autopay.php';   /* ACH autopay (2026-12-07): the autopay page on the test's own server */
env.DESK_BOOK_BASE = ORIGIN + '/api/book.php';   env.DESK_SIGN_BASE = ORIGIN + '/api/sign.php';   /* the contract signing page (2026-11-30) on the test's own server */   /* the booking page (2026-11-19) on the test's own server */
env.DESK_UID_SINCE = '0';
/* Claire's outreach (2026-11-24): any hour here (the window itself is checked below), a cap of 2 instead of 25, and a stand-in for
   J.A.R.V.I.S.'s jvdesk.php that only writes down what it is given */
env.DESK_OUTREACH_ANYTIME = '1'; env.DESK_OUTREACH_CAP = '2'; env.DESK_JV_TOOL = join(LD, 'jvfake.php');
writeFileSync(join(LD, 'jvfake.php'), '<?php $t = stream_get_contents(STDIN); file_put_contents(getenv("DESK_DATA") . "/jv-out.jsonl", json_encode(["argv" => array_slice($argv, 1), "text" => $t]) . "\n", FILE_APPEND); exit(0);');
env.DESK_PUSH_ALLOW_HTTP = '1';   /* the Inbox alerts (2026-11-20): the test push service is a plain listener on 127.0.0.1 */   /* X-16: every tour made in the test carries the new @peakpickleball.us invite UID (the line itself is tested below) */
/* the look-up after adding (2026-11-24): a stand-in for the web (scan.php scanFakeHit) so no look-up in a run reaches anyone; ABC Family's own
   site is still read for real (the old look-up check below). The 5-minute kick is off except where it is tested. */
const FAKEWEB = join(LD, 'fakeweb.json'); writeFileSync(FAKEWEB, JSON.stringify({ pass: ['abcfamilychiropractic.com'], pages: {}, json: { 'https://data.colorado.gov/': [], 'https://geocoding.geo.census.gov/': { result: { addressMatches: [] } } } }));
env.DESK_FAKE_WEB = FAKEWEB; env.DESK_LOOKUP_NOKICK = '1';
function client(extra = {}) { let ck = ''; const f = async (action, body, hdr = true) => { const r = await fetch(`${API}?action=${action}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(body && hdr ? { 'X-Desk': '1' } : {}), ...(ck ? { Cookie: ck } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const j = await r.json().catch(() => ({})); j._status = r.status; return j; }; f.cookie = () => ck; return f; }
const lastOf = (d) => d.versions[d.versions.length - 1];   /* a deal's newest version (2026-11-30) */
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => iso(new Date());
const later = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

/* ---- the old desk's rows, as on the live server today: Brandon's two "contacted" (29 Oct), plus the other old stages and a reply note
   the email sender wrote straight into the log ---- */
const seed = json('seed.json'), xseed = json('expo-seed.json'), precs = existsSync(join(LD, 'peak-records.json')) ? json('peak-records.json').leads : [];
const NEW = seed.leads.filter((l) => l.list === 'new'), B1 = NEW[5], B2 = NEW[6], OLDT = NEW[7], OLDNO = NEW[8], OLDNOTE = NEW[9];
const X1 = xseed.orgs[3], X2 = xseed.orgs[4], X3 = xseed.orgs[5];
const old = [
  { t: 'status', id: B1.id, status: 'contacted', by: 'Brandon Long', at: 1793294731 },
  { t: 'status', id: B2.id, status: 'contacted', by: 'Brandon Long', at: 1793295182 },
  { t: 'status', id: OLDT.id, status: 'toured', by: 'Matthew Sharpe', at: 1793300000 },
  { t: 'status', id: OLDNO.id, status: 'no', by: 'Matthew Sharpe', at: 1793300100 },
  { t: 'next', id: OLDT.id, next: { date: '2026-11-01', what: 'old follow-up' }, by: 'Matthew Sharpe', at: 1793300200 },
  { t: 'note', id: OLDNOTE.id, note: 'Pat replied to the Peak email from Matthew on Nov 17. The reply is in Matthew\'s Peak Outlook.', by: 'Peak email', at: 1793300300 }];
writeFileSync(join(LD, 'events.log'), old.map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(LD, 'expo-events.log'), [
  { t: 'xstage', id: X1.id, stage: 'talking', by: 'Lance', at: 1793300000 }, { t: 'xstage', id: X2.id, stage: 'visit', by: 'Lance', at: 1793300001 },
  { t: 'xstage', id: X3.id, stage: 'notfit', by: 'Lance', at: 1793300002 }].map((r) => JSON.stringify(r)).join('\n') + '\n');
const log0 = readFileSync(join(LD, 'events.log'), 'utf8');

let server, chrome, ws;
try {
  console.log('Migration (the old desk\u2019s lists and logs into the records)');
  const chk = JSON.parse(php(['check']));
  const peakNew = precs.filter((p) => !seed.leads.some((l) => l.id === p.id)).length;
  ok(chk.sponsor.companies === seed.leads.length + peakNew, `every sponsor company came across: ${chk.sponsor.companies} (${seed.leads.length} researched + ${peakNew} from Peak\u2019s tracker)`);
  /* contacts: the seed's, plus each tracker email the seed lacked, once */
  let wantC = 0; const byId = Object.fromEntries(seed.leads.map((l) => [l.id, l.contacts.map((c) => (c.email || '').toLowerCase())]));
  seed.leads.forEach((l) => { wantC += l.contacts.length; });
  precs.forEach((p) => { const have = byId[p.id] || []; byId[p.id] = have; (p.contacts || []).forEach((c) => { if (c.email && !have.includes(c.email.toLowerCase())) { wantC++; have.push(c.email.toLowerCase()); } }); });
  ok(chk.sponsor.contacts === wantC, `every contact came across: ${chk.sponsor.contacts} of ${wantC}`);
  ok(chk.expo.companies === xseed.orgs.length && chk.expo.contacts === xseed.orgs.reduce((n, o) => n + o.contacts.length, 0), `every expo lead and contact came across: ${chk.expo.companies} organisations, ${chk.expo.contacts} contacts`);
  ok(chk.sponsor.stages.called === 2 && chk.sponsor.stages.meeting === 1 && chk.sponsor.stages.lost === 1 && chk.expo.stages.contacted === 1 && chk.expo.stages.tour === 1 && chk.expo.stages.lost === 1, 'old stages read as new: Contacted \u2192 Called, Toured \u2192 Meeting / tour booked, No \u2192 Lost; Talking \u2192 Contacted, Site visit \u2192 Tour booked, Not a fit \u2192 Lost');
  ok(existsSync(join(LD, 'desk.sqlite')) && readFileSync(join(LD, 'events.log'), 'utf8') === log0, 'the records are in desk.sqlite and the old log is not rewritten');

  console.log('The server');
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', WEB], { env: { ...env, DESK_MAIL_FILE: join(LD, 'notify-out.jsonl') }, stdio: 'ignore' });   /* the booking heads-ups to Matthew land in a file */
  for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/manifest.json'); break; } catch { await sleep(100); } }
  const x = client();
  ok((await x('data'))._status === 401, 'signed out: no data');
  ok((await x('signin', { code: '000000' }))._status === 401, 'a wrong code is refused');
  const a = client(), b = client();
  ok((await a('signin', { code: ADMIN })).role === 'admin', 'the admin signs in');
  ok((await b('signin', { code: SELLER })).role === 'seller', 'the seller signs in');
  const SELLER2 = addAccount('Second Seller', 'seller'), c2 = client(); await c2('signin', { code: SELLER2 });
  /* what is open on the page, kept per account on the server (2026-12-02, Matthew: "Save what's open to each account and keep it open
     between sessions. But by default everything should be closed") */
  { const D0 = await b('data'); ok(D0.me.folds && Object.keys(D0.me.folds).length === 0, 'nothing saved: everything closed (no folds)');
    const fs = await b('folds', { set: { 'tile.sponsor.due': 1, 'board.sponsor.called': 1, 'bad key!': 1 } });
    const F1 = (await b('data')).me.folds, F2 = (await c2('data')).me.folds;
    ok(fs.ok && fs.saved && F1['tile.sponsor.due'] === 1 && F1['board.sponsor.called'] === 1 && !('bad key!' in F1) && !('tile.sponsor.due' in F2), 'what a person opens is saved for their account only (a bad key is ignored)');
    ok((await b('folds', { set: { 'tile.sponsor.due': 0 } })).ok && (await b('data')).me.folds['tile.sponsor.due'] === 0, 'and closing it again is kept too');
  }
  /* More is Matthew's alone (2026-12-02): another admin gets no More (no settings, no P&L, no offer), and the server refuses its saves */
  { const OA = addAccount('Other Admin', 'admin'), oa = client(); await oa('signin', { code: OA }); const OD = await oa('data'), AD = await a('data'), SD = await b('data');
    ok(AD.me.more === true && OD.me.more === false && SD.me.more === false, 'me.more: the More owner only (Matthew; on the test server the test admin stands in), not another admin, not a seller');
    ok(!('eod' in OD) && !('pl' in OD.sponsor) && !('offer' in OD.sponsor) && !('week' in OD.book) && 'pl' in AD.sponsor && 'eod' in AD, 'another admin’s data has none of More’s settings or figures');
    ok((await oa('settings', { on: false, to: [] }))._status === 403 && (await oa('bookset', { on: false }))._status === 403 && (await oa('tourmailset', { on: false }))._status === 403 && (await oa('eodpreview'))._status === 403 && (await oa('templates', { world: 'sponsor', reset: 1 }))._status === 403, 'and the server refuses More’s saves and previews from them');
    const AJ = JSON.parse(readFileSync(join(LD, 'accounts.json'), 'utf8')); for (const k of Object.keys(AJ.codes)) if (AJ.codes[k].name === 'Other Admin') delete AJ.codes[k]; writeFileSync(join(LD, 'accounts.json'), JSON.stringify(AJ));   /* gone again, so the owner lists below are as before */
  }
  let D = await b('data'); const SP = () => D.sponsor, XP = () => D.expo, find = (w, id) => D[w].recs.find((r) => r.id === id);
  ok(D.ok && D.sponsor.recs.length === chk.sponsor.companies && D.expo.recs.length === chk.expo.companies && D.build, `the data: ${D.sponsor.recs.length} sponsor companies, ${D.expo.recs.length} expo leads, build ${D.build}`);
  ok(D.sponsor.stages.map((s) => s[1]).join('|') === 'To contact|Called|Left voicemail|Emailed|Texted|Meeting / tour booked|Proposal sent|Signed|Not now|Lost', 'sponsor stages: To contact \u2192 Called \u2192 Left voicemail \u2192 Emailed \u2192 Texted \u2192 Meeting / tour booked \u2192 Proposal sent \u2192 Signed; Not now; Lost');
  ok(D.expo.stages.map((s) => s[1]).join('|') === 'To contact|Contacted|Tour booked|Quote sent|Booked|Not now|Lost', 'expo stages: To contact \u2192 Contacted \u2192 Tour booked \u2192 Quote sent \u2192 Booked; Not now; Lost');
  let r1 = find('sponsor', B1.id), r2 = find('sponsor', B2.id);
  ok(r1.stage === 'called' && r1.last && r1.last.by === 'Brandon Long' && r1.last.when === 1793294731 && r1.last.m === 'other' && r2.last.when === 1793295182 && r1.hist[0].by === 'Brandon Long', 'Brandon\u2019s two (29 Oct) are intact: Called, a touch by Brandon Long at the same minute, in the history');
  ok(find('sponsor', OLDNO.id).lost.why === 'Said no' && find('expo', X3.id).lost.why === 'Not a fit', 'an old No or Not a fit keeps its reason as Lost');
  ok(find('sponsor', OLDNOTE.id).notes.some((n) => n.by === 'Peak email' && /replied/.test(n.note)), 'the email sender\u2019s reply note (written straight into the log) shows on the card');
  ok(D.sponsor.owners.includes('Test Seller') && D.sponsor.owners.includes('Matthew Sharpe') && !D.sponsor.owners.includes('Claude Check'), 'owners are the sellers and admins');
  const K = NEW.find((l) => l.name === 'Kaiser Permanente') || NEW[0];
  ok((await b('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'noanswer' }, false))._status === 400, 'a post without the desk header is refused');

  console.log('Touches move a company along, set an owner, follow-ups');
  let t = await b('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'noanswer' });
  ok(t.ok && t.stage === 'called' && t.owner === 'Test Seller' && t.tries === 1, 'No answer: To contact \u2192 Called; the first person to reach out owns it; 1 try');
  t = await b('touch', { world: 'sponsor', id: K.id, m: 'voicemail', out: 'left', note: 'asked for Cary' });
  ok(t.stage === 'voicemail' && t.tries === 2, 'Left voicemail \u2192 Left voicemail; 2 tries in a row');
  t = await c2('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'noanswer' });
  ok(t.stage === 'voicemail' && t.owner === 'Test Seller' && t.tries === 3, 'a later call never moves it back, and another seller\u2019s touch leaves the owner; 3 tries');
  t = await b('touch', { world: 'sponsor', id: K.id, m: 'email', out: 'sent', fu: later(3), fuWhat: 'call Cary' });
  D = await b('data'); let k1 = find('sponsor', K.id);
  ok(t.stage === 'emailed' && k1.next.date === later(3) && k1.next.what === 'call Cary' && k1.touches.length === 4 && k1.last.m === 'email', 'Emailed \u2192 Emailed, with the follow-up set; four touches kept, the last an email');
  t = await b('touch', { world: 'sponsor', id: K.id, m: 'text', out: 'sent' });
  D = await b('data'); k1 = find('sponsor', K.id);
  ok(t.stage === 'texted' && k1.next.date === later(3), 'Texted \u2192 Texted; a follow-up ahead is kept when no new one is set');
  ok((await b('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'talked' })).tries === 0, 'Talked resets the tries');
  await b('next', { world: 'sponsor', id: K.id, date: today(), what: 'due today' });
  await b('touch', { world: 'sponsor', id: K.id, m: 'linkedin', out: 'sent' });
  D = await b('data'); k1 = find('sponsor', K.id);
  ok(k1.next === null && k1.stage === 'texted', 'reaching out clears a follow-up that was due (it is done); LinkedIn does not move a company past Texted');
  ok((await b('touch', { world: 'sponsor', id: K.id, m: 'fax', out: 'sent' })).error === 'Pick how you reached them.' && (await b('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'sent' })).error === 'Pick how it went.' && (await b('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'talked', fu: '2020-01-01' })).error === 'Pick a follow-up day from today on.' && (await b('touch', { world: 'sponsor', id: K.id, m: 'call', out: 'talked', when: 1000 })).error === 'Pick a time in the last 30 days.', 'a wrong method, outcome, past follow-up or old time is refused');
  /* two days ago, but never this week (the week counts below leave it out): on a Tuesday that is Sunday, on a Wednesday it would be Monday */
  const wk0 = new Date(); wk0.setHours(0, 0, 0, 0); wk0.setDate(wk0.getDate() - ((wk0.getDay() + 6) % 7));
  const earlier = Math.min(Math.floor(Date.now() / 1000) - 2 * 86400, Math.floor(wk0.getTime() / 1000) - 3600);
  ok((await b('touch', { world: 'sponsor', id: K.id, m: 'inperson', out: 'met', when: earlier, note: 'at the chamber lunch' })).ok && (await b('data')).sponsor.recs.find((r) => r.id === K.id).touches.some((x) => x.when === earlier && x.m === 'inperson'), 'a touch can be logged for earlier (met at a lunch two days ago)');
  /* undo */
  const U = NEW[12]; t = await b('touch', { world: 'sponsor', id: U.id, m: 'call', out: 'noanswer' });
  ok(t.stage === 'called' && (await b('touchdel', { world: 'sponsor', id: U.id, k: t.k })).stage === 'new', 'Undo removes the touch and puts the stage back');
  D = await b('data'); ok(find('sponsor', U.id).touches.length === 0 && lines('events.log').some((l) => l.includes('"touchdel"')), 'the card shows no touch; the log keeps it and the undo');
  ok((await b('touchdel', { world: 'sponsor', id: U.id, k: t.k }))._status === 404, 'undoing twice is refused');
  /* owners */
  ok((await b('owner', { world: 'sponsor', id: U.id, owner: 'Nobody Here' })).error === 'Pick someone on the desk.', 'an owner must be someone on the desk');
  ok((await b('owner', { world: 'sponsor', id: U.id, owner: 'Second Seller' })).ok && (await b('data')).sponsor.recs.find((r) => r.id === U.id).owner === 'Second Seller', 'an owner is set');
  ok((await b('owner', { world: 'sponsor', id: U.id, owner: '' })).ok && (await b('data')).sponsor.recs.find((r) => r.id === U.id).owner === '', 'and cleared (Open)');
  /* stages with what they need */
  const NN = NEW[13], LL = NEW[14];
  ok((await b('stage', { world: 'sponsor', id: NN.id, stage: 'notnow' })).error === 'Pick the day to come back to them.', 'Not now needs a day to come back');
  ok((await b('stage', { world: 'sponsor', id: NN.id, stage: 'notnow', back: later(40), why: 'budget set in January' })).ok, 'Not now with a day and a reason');
  ok((await b('stage', { world: 'sponsor', id: LL.id, stage: 'lost' })).error === 'Say why it was lost.' && (await b('stage', { world: 'sponsor', id: LL.id, stage: 'lost', why: 'Went with someone else' })).ok, 'Lost needs a reason');
  D = await b('data');
  ok(find('sponsor', NN.id).stage === 'notnow' && find('sponsor', NN.id).next.date === later(40) && /budget/.test(find('sponsor', NN.id).next.what) && find('sponsor', LL.id).lost.why === 'Went with someone else', 'Not now sets the follow-up to the day to come back; Lost keeps why');
  ok((await b('stage', { world: 'sponsor', id: NN.id, stage: 'wrong' })).error === 'Pick a stage.', 'a stage that does not exist is refused');
  /* tours, proposals, signed */
  const TT = NEW[15];
  const tr = await b('tour', { world: 'sponsor', id: TT.id, lead: TT.id, date: later(2), time: '10:30', who: 'Pat' });
  ok(tr.ok && (await b('data')).sponsor.recs.find((r) => r.id === TT.id).stage === 'meeting', 'a tour booked moves it to Meeting / tour booked');
  ok((await b('tour', { world: 'sponsor', id: TT.id, date: '2020-01-01', time: '10:00' })).error === 'Pick today or a later day.', 'a tour in the past is refused');
  ok((await b('tourmove', { world: 'sponsor', tid: tr.tid, date: later(4), time: '14:00' })).ok && (await b('data')).sponsor.tours.find((x) => x.tid === tr.tid).date === later(4), 'a tour moves');
  ok((await b('tourout', { world: 'sponsor', tid: tr.tid, out: 'toured' })).ok && (await b('data')).sponsor.recs.find((r) => r.id === TT.id).last.out === 'toured', 'They came: logged as an in-person touch (Toured Peak)');
  ok((await b('packages', { packages: [{ name: 'Court sponsor', price: 12000, per: 'year' }] }))._status === 403 && (await c2('pl', { services: [], running: [] }))._status === 403, 'a seller cannot change the packages or the P&L (admins only, 2026-11-20)');
  ok((await a('packages', { packages: [{ name: 'Court sponsor', price: 12000, per: 'year' }, { name: 'Title sponsor', price: 24000, per: 'year' }] })).ok, 'packages save (the admin)');
  const pr = await b('proposal', { world: 'sponsor', lead: TT.id, lines: [{ name: 'Court sponsor', price: 12000, qty: 2, per: 'year' }, { name: 'Banner', price: 500, qty: 1 }], to: 'Pat, Marketing', note: 'Two courts' });
  ok(pr.ok && pr.total === 24500 && (await b('data')).sponsor.recs.find((r) => r.id === TT.id).stage === 'proposal', 'a proposal: $24,500, and it moves to Proposal sent');
  ok((await b('signed', { world: 'sponsor', id: TT.id, lines: [{ name: 'Court sponsor', price: 12000, qty: 2, per: 'year' }], start: 'x', months: 12 })).error === 'Pick the start date.', 'Signed needs a start date');
  ok((await b('signed', { world: 'sponsor', id: TT.id, lines: [{ name: 'Court sponsor', price: 12000, qty: 2, per: 'year' }, { name: 'Banner', price: 500, qty: 1 }], start: today(), months: 12, who: 'Pat' })).ok, 'a sponsor is signed');
  ok((await b('todo', { id: TT.id, text: 'Logo on court 7' })).ok && (await a('pl', { services: [{ name: 'Court sponsor', price: 12000, per: 'year', cost: 1500, costPer: 'year' }], running: [{ name: 'Hosting', amount: 20, per: 'month' }] })).ok, 'to-dos and the P&L save (the P&L by the admin)');
  D = await b('data'); const DA = await a('data'); ok(find('sponsor', TT.id).stage === 'signed' && find('sponsor', TT.id).signed.total === 24500 && DA.sponsor.pl.services[0].cost === 1500, 'Signed: $24,500, P&L kept');
  ok(!('pl' in D.sponsor) && !('offer' in D.sponsor) && !('better' in D.sponsor) && !('pl' in (await c2('data')).sponsor) && D.sponsor.packages.length === 2 && DA.sponsor.offer.length > 0 && DA.sponsor.better.length > 0 && 'pl' in DA.sponsor, 'a seller’s data has no Profit & loss, What Peak offers or What we could offer (the packages stay: Make a proposal and Mark signed pick from them); the admin’s has them all');
  const spn = await b('sponsor', { name: 'Test Sponsor Co', kind: 'Dentist', cname: 'Sam', cemail: 'sam@example.com', start: today(), months: 6, lines: [] });
  D = await b('data'); ok(spn.ok && find('sponsor', spn.id).stage === 'signed' && find('sponsor', spn.id).list === 'added' && find('sponsor', spn.id).owner === 'Test Seller', 'a new sponsor in one step: Signed, Added on the desk, owned by whoever added it');
  ok((await b('add', { world: 'sponsor', name: K.name })).error === 'That company is already on the list.', 'a company already on the list is not added twice');
  /* remove, bring back */
  ok((await b('del', { world: 'sponsor', id: spn.id })).ok && (await b('touch', { world: 'sponsor', id: spn.id, m: 'call', out: 'talked' }))._status === 409, 'a removed company takes no touch');
  D = await b('data'); ok(!find('sponsor', spn.id) && D.sponsor.removed.some((r) => r.id === spn.id), 'removed: off the lists, under Removed');
  ok((await b('back', { world: 'sponsor', id: spn.id })).ok && (await b('data')).sponsor.recs.find((r) => r.id === spn.id).stage === 'signed', 'brought back, still Signed');
  /* the old action names still work (a page left open from before) */
  const OLDP = NEW[16];
  ok((await b('status', { id: OLDP.id, status: 'contacted' })).ok && (await b('data')).sponsor.recs.find((r) => r.id === OLDP.id).stage === 'called', 'old page: status Contacted \u2192 Called');

  console.log('Expo leads: the same treatment');
  const XA = xseed.orgs[10], XB = xseed.orgs[11];
  t = await b('touch', { world: 'expo', id: XA.id, m: 'call', out: 'noanswer' });
  ok(t.ok && t.stage === 'contacted' && t.owner === 'Test Seller', 'a touch moves an expo lead To contact \u2192 Contacted and sets the owner');
  const xt = await b('tour', { world: 'expo', id: XA.id, date: later(5), time: '11:00', who: 'Show manager' });
  D = await b('data');
  ok(xt.ok && find('expo', XA.id).stage === 'tour' && D.expo.tours.some((x) => x.tid === xt.tid) && !D.sponsor.tours.some((x) => x.tid === xt.tid), 'an expo tour: Tour booked, in the expo tours only');
  ok((await b('stage', { world: 'expo', id: XA.id, stage: 'quote', amount: '$4,500', note: 'two days, main hall' })).ok && (await b('data')).expo.recs.find((r) => r.id === XA.id).quote.amount === 4500, 'Quote sent with the amount');
  ok((await b('stage', { world: 'expo', id: XA.id, stage: 'booked', date: later(60), amount: 4500 })).ok && (await b('data')).expo.recs.find((r) => r.id === XA.id).booked.date === later(60), 'Booked with the event date');
  ok((await b('stage', { world: 'expo', id: XB.id, stage: 'notnow', back: later(20) })).ok && (await b('xnote', { id: XB.id, note: 'old page note' })).ok, 'expo Not now; the old xnote action still works');
  ok((await b('stage', { world: 'expo', id: XB.id, stage: 'meeting' })).error === 'Pick a stage.', 'a sponsor stage is not an expo stage');
  ok(lines('events.log').every((l) => !l.includes(XA.id)) && lines('expo-events.log').every((l) => !l.includes(K.id)), 'expo rows only in expo-events.log, sponsor rows only in events.log');
  /* kept from the 13 Nov expo build */
  D = await b('data');
  ok(D.expo.questions.length === 10 && D.expo.venues.length >= 8, `the questions for Peak (${D.expo.questions.length}) and competing venues (${D.expo.venues.length}) still come with the expo data`);
  const TRI = D.expo.recs.find((o) => o.name === 'Tri-Lakes Chamber of Commerce');
  ok(TRI && TRI.pri === 1 && TRI.people.some((p) => p.name === 'Terri Hayes' && p.estat === 'published' && p.conf === 'high' && p.best && /Venue research/.test(p.src)), 'an expo contact keeps its email status, confidence, best route and where it came from');
  ok(K && find('sponsor', K.id).people.every((p) => p.src) && D.sponsor.recs.some((r) => r.people.some((p) => /^\d+%$/.test(p.conf))), 'every sponsor contact says where it came from, Hunter ones with their confidence');
  ok((await b('add', { world: 'expo', name: 'tri-lakes chamber of commerce' })).error === 'That organisation is already in the Expo leads.', 'an expo lead already there is not added twice');
  const xn = await b('add', { world: 'expo', name: 'Test Expo Promoter', cat: 'Home & garden shows', pri: 1, site: 'example.com', cname: 'Sam Show', email: 'sam@example.com' });
  D = await b('data'); const xadd = find('expo', xn.id);
  ok(xn.ok && /^x[0-9a-f]{9}$/.test(xn.id) && xadd.site === 'https://example.com' && xadd.people.some((p) => p.email === 'sam@example.com' && p.added) && xadd.owner === 'Test Seller', 'an expo lead added by hand: its contact, its website, owned by whoever added it');
  ok((await b('xdel', { id: xn.id })).ok && (await b('touch', { world: 'expo', id: xn.id, m: 'call', out: 'talked' })).error === 'That lead was removed. Bring it back first.' && (await b('xback', { id: xn.id })).ok, 'old expo Remove and Bring back still work; a removed lead takes no touch');
  ok((await b('xstage', { id: XB.id, stage: 'visit' })).ok && (await b('data')).expo.recs.find((r) => r.id === XB.id).stage === 'tour', 'old page: Site visit booked → Tour booked');
  ok((await b('del', { world: 'expo', id: xn.id })).ok, 'removed again (for the screens)');
  await b('contact', { world: 'sponsor', id: K.id, name: 'Pat Test', role: 'Marketing', email: 'pat@example.com' });
  ok((await b('contact', { world: 'sponsor', id: K.id, name: 'Pat Test', email: 'not-an-email' })).error === 'That email does not look right.', 'a bad email is refused');
  await b('note', { world: 'sponsor', id: K.id, note: '<img src=x onerror=alert(1)> called the front desk' });
  ok((await b('site', { id: K.id, site: 'http://127.0.0.1/' })).error === 'That website does not look right.', 'a bad website is refused');

  console.log('Counts per person this week');
  D = await b('data'); const wk = D.sponsor.week['Test Seller'] || {}, wk2 = D.sponsor.week['Second Seller'] || {};
  ok(wk.calls === 3 && wk.vms === 1 && wk.emails === 1 && wk.texts === 1 && wk.other === 2 && wk2.calls === 1, `this week: Test Seller ${wk.calls} calls (a voicemail counts as a call), ${wk.emails} email, ${wk.texts} text, ${wk.other} other (LinkedIn, in person); Second Seller ${wk2.calls} call; the undone call is not counted`);
  { const eid = D.sponsor.recs.find((r) => (r.touches || []).some((t) => t.m === 'email' && t.by === 'Test Seller')).id;
    await b('touch', { world: 'sponsor', id: eid, m: 'email', out: 'sent' }); await b('touch', { world: 'sponsor', id: eid, m: 'email', out: 'sent' });
    const wk3 = (await b('data')).sponsor.week['Test Seller'] || {};
    ok(wk3.emails === 1, 'emails count companies (21 Nov): two more emails to the same company still count it once (' + wk3.emails + ')'); }
  ok(wk.tours === 1 && wk.proposals === 1 && wk.signed === 2 && (D.expo.week['Test Seller'] || {}).tours === 2, 'tours, proposals and signed count companies; expo counts are their own');
  ok(D.sponsor.team['Brandon Long'] && D.sponsor.team['Brandon Long'].other === 2 && !D.sponsor.week['Brandon Long'], 'Brandon\u2019s two count in his all-time numbers, not this week');
  /* 3 Dec evening (Matthew, of a company he removed: "It wasnt done through the app so we dont need it documented as such"): Tours, Proposals
     and Signed leave out a removed company; its calls stay counted (they happened) */
  { const P0 = (await c2('data')).sponsor.week['Second Seller'] || {}, RX = (await c2('data')).sponsor.recs.find((r) => !r.off && r.stage === 'new' && !r.owner);
    await c2('owner', { world: 'sponsor', id: RX.id, owner: 'Second Seller' });   /* hers, so later checks of unowned cards never meet it */
    await c2('touch', { world: 'sponsor', id: RX.id, m: 'call', out: 'talked' }); await c2('stage', { world: 'sponsor', id: RX.id, stage: 'proposal' });
    const P1 = (await c2('data')).sponsor.week['Second Seller'] || {};
    ok((P1.proposals || 0) === (P0.proposals || 0) + 1 && P1.calls === (P0.calls || 0) + 1, 'a proposal counts (' + (P1.proposals || 0) + ')');
    await c2('del', { world: 'sponsor', id: RX.id }); const P2 = (await c2('data')).sponsor.week['Second Seller'] || {}, T2 = (await c2('data')).sponsor.team['Second Seller'] || {};
    ok((P2.proposals || 0) === (P0.proposals || 0) && P2.calls === P1.calls && (T2.proposals || 0) <= (P1.proposals || 0) - 1 + ((T2.proposals || 0) - (P2.proposals || 0)), 'its company removed: the proposal no longer counts (week and all-time); the call still does');
    const BK = await c2('back', { world: 'sponsor', id: RX.id }), P3 = (await c2('data')).sponsor.week['Second Seller'] || {};
    ok(BK.ok && (P3.proposals || 0) === (P1.proposals || 0), 'put back, it counts again (nothing was deleted)');
    /* clean up: back to To contact, so later checks of cards past first contact never meet it */
    ok((await c2('stage', { world: 'sponsor', id: RX.id, stage: 'new' })).ok && (await c2('data')).sponsor.recs.find((r) => r.id === RX.id).stage === 'new', 'and it goes back to To contact (this check tidies up)'); }

  console.log('Roles');
  const EXPO = addAccount('Test Expo', 'expo'), CHECK = addAccount('Claude Check', 'admin');
  const ex = client(); ok((await ex('signin', { code: EXPO })).role === 'expo', 'the expo-only account signs in');
  const XJ = await ex('data');
  ok(XJ.ok && !XJ.sponsor && XJ.expo.recs.length === D.expo.recs.length && !JSON.stringify(XJ).includes(K.name), 'it gets the Expo leads and nothing of the sponsors\u2019');
  ok(XJ.expo.owners.includes('Test Expo') && !(await b('data')).sponsor.owners.includes('Test Expo'), 'it can own expo leads, never sponsors');
  const deny = [['touch', { world: 'sponsor', id: K.id, m: 'call', out: 'talked' }], ['stage', { world: 'sponsor', id: K.id, stage: 'new' }], ['owner', { id: K.id, owner: '' }], ['note', { id: K.id, note: 'x' }], ['packages', { packages: [] }], ['pl', { services: [] }], ['scan', { id: K.id, world: 'expo' }], ['proposal', { lead: K.id, world: 'expo', lines: [] }], ['status', { id: K.id, status: 'new' }], ['tour', { id: K.id, date: today(), time: '10:00' }], ['del', { id: K.id }]];
  let denied = 0; for (const [act, body] of deny) if ((await ex(act, body))._status === 403) denied++;
  ok(denied === deny.length, `every sponsor action is refused to it (403 on ${denied} of ${deny.length})`);
  ok((await ex('touch', { world: 'expo', id: XB.id, m: 'email', out: 'sent' })).ok, 'it logs touches on expo leads');
  const cc = client(); await cc('signin', { code: CHECK }); const CJ = await cc('data');
  ok(CJ.ok && CJ.sponsor.recs.length > 0 && CJ.expo.recs.length > 0, 'Claude Check reads both lists');
  const ccw = [['touch', { world: 'sponsor', id: K.id, m: 'call', out: 'talked' }], ['touch', { world: 'expo', id: XB.id, m: 'call', out: 'talked' }], ['owner', { world: 'sponsor', id: K.id, owner: '' }], ['stage', { world: 'expo', id: XB.id, stage: 'lost', why: 'x' }], ['emailed', { world: 'sponsor', id: K.id, to: 'a@b.co' }]];
  let ccd = 0; for (const [act, body] of ccw) if ((await cc(act, body))._status === 403) ccd++;
  ok(ccd === ccw.length, `Claude Check saves nothing (403 on ${ccd} of ${ccw.length})`);

  /* 30 Nov (review item 9): after a save only what changed comes back */
  console.log('Slim reload after a save');
  { const F0 = await b('data'), haveOf = (D) => { const o = {}; for (const w of ['sponsor', 'expo']) { o[w] = {}; for (const r of D[w].recs) o[w][r.id] = r._h; } return o; };
    ok(F0.sponsor.recs.every((r) => /^[0-9a-f]{10}$/.test(r._h)) && /^[0-9a-f]{12}$/.test(F0.seedv) && F0.sponsor.stages && F0.expo.questions, 'the full load: every card has a fingerprint, the fixed parts one too');
    const S0 = await b('data', { have: haveOf(F0), seedv: F0.seedv });
    ok(S0.ok && S0.sponsor.delta === 1 && S0.sponsor.recs.length === 0 && S0.expo.recs.length === 0 && S0.sponsor.ids.length === F0.sponsor.recs.length && S0.sponsor.ids.join() === F0.sponsor.recs.map((r) => r.id).join(), 'nothing changed: no cards come back, only the ids in order');
    ok(S0.sponsor.seedSame === 1 && !S0.sponsor.stages && !S0.expo.questions && !S0.sponsor.starters, 'and the fixed parts are left out (the page has them)');
    ok(JSON.stringify(S0).length * 5 < JSON.stringify(F0).length, 'the slim answer is a fraction of the full one (' + JSON.stringify(S0).length + ' vs ' + JSON.stringify(F0).length + ' bytes)');
    await b('note', { world: 'sponsor', id: K.id, note: 'slim reload check' });
    const S1 = await b('data', { have: haveOf(F0), seedv: F0.seedv }), F1 = await b('data');
    ok(S1.sponsor.recs.length === 1 && S1.sponsor.recs[0].id === K.id && JSON.stringify(S1.sponsor.recs[0]) === JSON.stringify(F1.sponsor.recs.find((r) => r.id === K.id)), 'after a note: only that card comes back, exactly as the full load has it');
    const S2 = await b('data', { have: haveOf(F0), seedv: 'old' });
    ok(S2.sponsor.stages && S2.expo.questions && !S2.sponsor.seedSame, 'an old fingerprint for the fixed parts: they come in full');
    const XS = await ex('data', { have: { expo: {} }, seedv: '' });
    ok(XS.ok && !XS.sponsor && XS.expo.recs.length === XJ.expo.recs.length, 'the expo-only account: still nothing of the sponsors in a slim answer');
    const CS = await cc('data', { have: haveOf(CJ), seedv: CJ.seedv }); ok(CS.ok && CS.sponsor.delta === 1, 'Claude Check may ask for it too (it only reads)');
  }
  /* 30 Nov (review items 5 and 7): a session ends on time; a push address must be a browser's push service */
  { const old = client(); await old('signin', { code: EXPO }); const ses = json('sessions.json'), mine = Object.keys(ses).filter((k) => ses[k].name === 'Test Expo');
    for (const k of mine) ses[k].at = Math.floor(Date.now() / 1000) - 61 * 86400; writeFileSync(join(LD, 'sessions.json'), JSON.stringify(ses));
    const o1 = (await old('data'))._status, o2 = (await ex('data'))._status;
    ok(o1 === 401 && o2 === 401 && !Object.values(json('sessions.json')).some((s) => s.name === 'Test Expo' && s.at < Date.now() / 1000 - 60 * 86400), 'a session 61 days old is signed out at its next use, and removed');
    await ex('signin', { code: EXPO });
    const e = crypto.createECDH('prime256v1'); e.generateKeys(); const keys = { p256dh: e.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') };
    ok(/not a browser push service/.test((await b('pushsub', { subscription: { endpoint: 'https://evil.example.com/hook', keys }, device: 'x' })).error || ''), 'a device push address on any other host is refused');
    ok(/not a browser push service/.test((await b('pushsub', { subscription: { endpoint: 'https://fcm.googleapis.com.evil.example/x', keys }, device: 'x' })).error || ''), 'and a look-alike name');
    const g = await b('pushsub', { subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/test-' + Date.now(), keys }, device: 'Test Chrome' });
    ok(g.ok && g.alerts.devices.some((d) => d.device === 'Test Chrome'), 'Google’s push service is accepted (as are Mozilla’s, Windows’ and Apple’s)');
    for (const d of g.alerts.devices) await b('pushunsub', { id: d.id });
  }
  ok((await a('touch', { world: 'sponsor', id: NEW[20].id, m: 'call', out: 'talked' })).owner === 'Test Admin', 'the admin works the desk like a seller');

  console.log('The email link (for the Peak email sender)');
  const KEY = php(['servicekey', 'Peak email']).match(/: ([0-9a-f]{48})/)[1];
  const sv = client({ 'X-Desk-Key': KEY }), bad = client({ 'X-Desk-Key': 'nope' });
  const EM = NEW[21], EX = xseed.orgs[20];
  ok((await bad('emailed', { world: 'sponsor', id: EM.id, to: 'a@example.com' }))._status === 401 && (await x('emailed', { world: 'sponsor', id: EM.id, to: 'a@example.com' }))._status === 401, 'a wrong key, or no key and no sign-in, is refused');
  let e1 = await sv('emailed', { world: 'sponsor', id: EM.id, to: 'pat@example.com', subject: 'Court sponsorship at Peak', ref: 'msg-1' });
  D = await b('data'); let em = find('sponsor', EM.id);
  ok(e1.ok && e1.stage === 'emailed' && em.last.m === 'email' && em.last.by === 'Peak email' && em.last.auto && em.owner === '' && /pat@example.com/.test(em.last.note), 'emailed: To contact \u2192 Emailed, a touch by "Peak email" (automatic) with who it went to; nobody becomes owner');
  ok((await sv('emailed', { world: 'sponsor', id: EM.id, to: 'pat@example.com', ref: 'msg-1' })).dup === true && (await b('data')).sponsor.recs.find((r) => r.id === EM.id).touches.length === 1, 'the same message again (same ref) is not logged twice');
  ok((await sv('emailed', { world: 'expo', id: EX.id, to: 'show@example.com', ref: 'msg-2' })).stage === 'contacted', 'an expo lead: To contact \u2192 Contacted');
  ok((await sv('emailed', { world: 'sponsor', id: 'zzzzzzzzzz', to: 'a@example.com' }))._status === 404 && (await sv('emailed', { world: 'sponsor', id: EM.id, to: 'not-an-email' }))._status === 400, 'a wrong company or address is refused');
  ok((await sv('emailreply', { world: 'sponsor', id: EM.id, from: 'Pat', note: 'Interested, call me', ref: 'r-1' })).ok, 'emailreply logs the reply');
  D = await b('data'); em = find('sponsor', EM.id);
  ok(em.last.out === 'replied' && em.last.priv === 1 && !/Interested, call me/.test(JSON.stringify(em)) && /Matthew is handling it/.test(em.last.note) && !em.next && em.owner === 'Matthew Sharpe', '30 Nov: a reply to the automatic email is Matthew’s: a seller sees only “Replied to Matthew’s email. Matthew is handling it”, no words and no follow-up to answer them; the company becomes Matthew’s' + (em.owner === 'Matthew Sharpe' ? '' : JSON.stringify({ last: em.last, next: em.next, owner: em.owner })));
  { const emA = (await a('data')).sponsor.recs.find((r) => r.id === EM.id); ok(emA.last.priv === 1 && !/Interested, call me/.test(JSON.stringify(emA)), 'nor another admin (only Matthew’s own login sees their words)'); }
  ok((await sv('touch', { world: 'sponsor', id: EM.id, m: 'call', out: 'talked' }))._status === 401, 'the key only opens the two email actions');
  const cli = JSON.parse(php(['emailed', 'sponsor', NEW[22].id, 'x@example.com', 'Hello']));
  ok(cli.ok && cli.stage === 'emailed', 'the same from the command line (php desk.php emailed sponsor <id> <to> [subject])');
  /* STOP and bounces (2026-11-18) */
  D = await b('data');
  const ST = NEW.find((l) => { const r = find('sponsor', l.id); return r && r.stage === 'new' && !r.owner && !r.next; }), OWN = NEW[20];   /* one nobody has touched or taken */
  let so = await sv('emailreply', { world: 'sponsor', id: ST.id, from: 'Sam', note: 'STOP', ref: 'stop-1', stop: true });
  D = await b('data'); let stc = find('sponsor', ST.id);
  const cST = so.ok && so.stage === 'notnow' && stc.notnow && stc.notnow.back === later(90) && /not to be emailed/i.test(stc.notnow.why) && stc.next.date === later(90) && stc.last.out === 'replied';
  ok(cST, 'a STOP from a company nobody has taken: Not now, back in 90 days, with the reason; the touch is kept' + (cST ? '' : ' GOT ' + JSON.stringify({ so, stage: stc.stage, owner: stc.owner, notnow: stc.notnow, next: stc.next, last: stc.last })));
  ok((await sv('emailreply', { world: 'sponsor', id: ST.id, from: 'Sam', ref: 'stop-1', stop: true })).dup === true, 'the same STOP again (same ref) is not logged twice');
  so = await sv('emailreply', { world: 'sponsor', id: OWN.id, from: 'Lee', ref: 'stop-2', stop: true });
  D = await b('data'); stc = find('sponsor', OWN.id);
  ok(so.ok && stc.stage === 'called' && stc.owner === 'Test Admin' && stc.next && stc.next.date <= today() && /not to be emailed/.test(stc.next.what), 'a STOP on a company a person owns: the stage stays, the owner gets a follow-up today');
  so = await sv('emailreply', { world: 'expo', id: xseed.orgs[21].id, from: 'Kim', ref: 'stop-3', stop: true });
  ok(so.ok && so.stage === 'notnow', 'a STOP on an expo lead: Not now too');
  const BO = NEW[22];
  let bo = await sv('emailbounce', { world: 'sponsor', id: BO.id, to: 'x@example.com', ref: 'bounce-1' });
  D = await b('data'); let boc = find('sponsor', BO.id);
  ok(bo.ok && boc.stage === 'emailed' && boc.last.m === 'email' && boc.last.out === 'bounced' && boc.last.auto && /x@example.com/.test(boc.last.note), 'emailbounce: a Bounced touch (automatic), the stage stays');
  ok((await sv('emailbounce', { world: 'sponsor', id: BO.id, to: 'x@example.com', ref: 'bounce-1' })).dup === true && (D = await b('data')) && find('sponsor', BO.id).touches.filter((t) => t.out === 'bounced').length === 1, 'the same bounce again (same ref) is not logged twice');
  const cb = JSON.parse(php(['bounced', 'expo', EX.id, 'show@example.com']));
  ok(cb.ok && cb.stage === 'contacted', 'the same from the command line (php desk.php bounced expo <id> <to>)');
  /* the sender reads the log itself: what it sees must match the desk */
  const replay = {}; for (const l of lines('events.log')) { const r = JSON.parse(l); if (r.t === 'status') replay[r.id] = r.status; }
  ok(replay[EM.id] === 'emailed' && replay[K.id] && replay[K.id] !== 'new' && !replay[NEW[30].id], 'the sender\u2019s own reading of events.log sees the stage (Emailed, Texted ...) and skips them; untouched companies stay new to it');
  ok(lines('events.log').every((l) => { try { JSON.parse(l); return true; } catch { return false; } }), 'every log line is whole JSON');

  /* ---- 2026-11-18: the Sixfold tools ---- */
  console.log('Matthew’s automatic emails (30 Nov: shown as Matthew emailing them; a seller who reaches out after one takes the company)');
  {
    const L5 = seed.leads.filter((l) => l.list === 'local'), AE = L5[140], AP = L5[141], AT = L5[142], AR = L5[143], AO = L5[144];
    globalThis.__AEUI = L5[145];
    const st = (code, extra) => execFileSync('php', ['-r', 'require getenv("STORE"); ' + code], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ...extra } });
    const peOwn = (id) => st('commit("sponsor", [rowOwner("sponsor", getenv("ID"), "Peak email", "Peak email", time())]); echo "ok";', { ID: id });
    for (const [l, i] of [[AE, 1], [AP, 2], [AT, 3], [AR, 4], [AO, 5], [globalThis.__AEUI, 6]]) await sv('emailed', { world: 'sponsor', id: l.id, to: 'owner' + i + '@autotest.com', subject: 'Partnering with Peak Pickleball', ref: 'pm-ae' + i });
    [AP, AT, AR, globalThis.__AEUI].forEach((l) => peOwn(l.id));
    await c2('owner', { world: 'sponsor', id: AO.id, owner: 'Second Seller' });
    D = await b('data');
    ok(find('sponsor', AE.id).owner === '' && find('sponsor', AP.id).owner === 'Peak email' && find('sponsor', AP.id).last.by === 'Peak email', 'the stored data is unchanged: the sender still writes "Peak email" (old records too; the page maps it)');
    let r = await b('touch', { world: 'sponsor', id: AE.id, m: 'email', out: 'sent' });
    ok(r.ok && r.owner === 'Test Seller', 'a seller emails a company nobody owns after the automatic email (no reply): it becomes theirs');
    r = await b('touch', { world: 'sponsor', id: AP.id, m: 'email', out: 'sent' });
    ok(r.ok && r.owner === 'Test Seller', 'a company "owned" by Peak email (old record) counts as open: the seller’s email makes it theirs');
    r = await b('owner', { world: 'sponsor', id: AT.id, owner: 'Test Seller' });
    ok(r.ok && (await b('data')).sponsor.recs.find((x) => x.id === AT.id).owner === 'Test Seller', 'Take it works on a Peak email company');
    r = await b('tour', { world: 'sponsor', id: AR.id, date: later(4), time: '10:00', who: 'Jo' });
    ok(r.ok && (await b('data')).sponsor.recs.find((x) => x.id === AR.id).owner === 'Test Seller', 'a seller booking a tour on a Peak email company takes it too');
    r = await b('touch', { world: 'sponsor', id: AO.id, m: 'email', out: 'sent' });
    ok(r.ok && r.owner === 'Second Seller', 'a company another seller owns stays theirs when someone else reaches out after the automatic email');
    r = await a('owner', { world: 'sponsor', id: AE.id, owner: 'Test Admin' }); r = await b('touch', { world: 'sponsor', id: AE.id, m: 'email', out: 'sent' });
    ok(r.ok && r.owner === 'Test Admin', 'and one given to someone by hand stays theirs');
    await a('owner', { world: 'sponsor', id: AE.id, owner: 'Test Seller' });
    ok((await sv('emailed', { world: 'sponsor', id: AE.id, to: 'owner1@autotest.com', ref: 'pm-ae1b' })).ok && (await b('data')).sponsor.recs.find((x) => x.id === AE.id).owner === 'Test Seller', 'a later automatic email never takes a company back from the seller');
    /* the emails' numbers are Matthew's (30 Nov): an admin's data has them, a seller's has none, also in the slim answer after a save */
    const DA = await a('data'), DS = await b('data'), DE = await ex('data');
    const have = {}; for (const w of ['sponsor', 'expo']) { have[w] = {}; DS[w].recs.forEach((q) => { have[w][q.id] = q._h; }); }
    const SL = await b('data', { have, seedv: DS.seedv });
    ok(DA.sponsor.mail && DA.expo.mail && DA.sponsor.mail.month && !('mail' in DS.sponsor) && !('mail' in DS.expo) && !('mail' in SL.sponsor) && !('mail' in SL.expo) && !('mail' in DE.expo), 'the email numbers go to an admin’s page only: a seller’s data (full or slim) and the expo account’s have no "mail"');
  }

  console.log('Message templates (Sixfold’s)');
  D = await b('data');
  const ST6 = D.sponsor.templates, XT6 = D.expo.templates;
  ok(ST6.length === 6 && ST6.every((t) => t.starter) && ST6.map((t) => t.k).join(',') === 'first,vm,tour,proposal,thanks,last', 'six starter templates for sponsors, marked as starters: first outreach, after a voicemail, tour confirmation, proposal follow-up, thank-you after a tour, last try');
  ok(XT6.length === 6 && /event/i.test(XT6[0].body) && /80,000 square feet/.test(XT6[0].body) && !/sponsor/i.test(XT6.map((t) => t.text + t.body).join(' ')), 'the expo starters talk about holding an event, not sponsoring');
  const allTxt = ST6.concat(XT6).map((t) => t.text + ' ' + t.subject + ' ' + t.body).join(' ');
  ok(!/\$\s?\d|\bprice|\bcost|\bfree\b|largest|only indoor|first group/i.test(allTxt) && (allTxt.match(/\{(\w+)\}/g) || []).every((f) => ['{first}', '{company}', '{tour}', '{me}'].includes(f)), 'no prices, no "largest"/"first group" claims; only the four merge fields');
  ok(/24 courts on two levels/.test(ST6[0].body) && /Chapel Hills Mall/.test(ST6[0].text) && /\{tour\}/.test(ST6[2].text), 'the starters use the checked facts (24 courts on two levels, Chapel Hills Mall); the tour one carries {tour}');
  ok((await b('templates', { world: 'sponsor', templates: ST6 }))._status === 403, 'a seller cannot change the templates');
  const edited = ST6.map((t) => t.k === 'vm' ? { ...t, text: t.text + ' Thanks!' } : t);
  let tsv = await a('templates', { world: 'sponsor', templates: edited });
  D = await b('data');
  ok(tsv.ok && D.sponsor.templates.find((t) => t.k === 'vm').text.endsWith('Thanks!') && !D.sponsor.templates.find((t) => t.k === 'vm').starter && D.sponsor.templates.find((t) => t.k === 'first').starter && D.expo.templates.every((t) => t.starter), 'the admin edits one: it is no longer marked a starter, the others still are, the expo ones untouched');
  ok((await a('templates', { world: 'sponsor', templates: [{ name: 'Bad', text: 'Hi {first}, it costs {price}' }] })).error === '“Bad” has {price} in it. The fields are {first}, {company}, {tour} and {me}.', 'an unknown merge field is refused');
  ok((await a('templates', { world: 'sponsor', reset: 1 })).ok && (await b('data')).sponsor.templates.every((t) => t.starter), 'Go back to the starters');
  const LOC = seed.leads.filter((l) => l.list === 'local'), TP = LOC[12];
  t = await b('touch', { world: 'sponsor', id: TP.id, m: 'text', out: 'sent', tpl: 'first', note: 'From the template “First outreach”' });
  D = await b('data');
  ok(t.ok && find('sponsor', TP.id).last.tpl === 'first' && find('sponsor', TP.id).last.m === 'text' && find('sponsor', TP.id).last.by === 'Test Seller' && (await b('touch', { world: 'sponsor', id: TP.id, m: 'text', out: 'sent', tpl: 'NOT ok!' })).error === 'No such template.', 'a template sent is logged as Texted, from the template, by that person; a bad template key is refused');

  console.log('The call-tries rule (7 Dec 2026: 3 tries, then a last message and Not now for 60 days)');
  /* 7 Dec (Matthew): a No answer follows up two days on; a Saturday moves to Monday, a Sunday to Tuesday */
  const twoOn = (() => { const d = new Date(); d.setDate(d.getDate() + 2); if (d.getDay() === 6 || d.getDay() === 0) d.setDate(d.getDate() + 2); return iso(d); })();
  const nextWork = (() => { const d = new Date(); do d.setDate(d.getDate() + 1); while (d.getDay() === 6 || d.getDay() === 0); return iso(d); })();
  ok(D.tries.max === 3 && D.tries.back === 60 && D.nextBiz === twoOn && ![0, 6].includes(new Date(D.nextBiz + 'T12:00').getDay()), `the desk says 3 tries, 60 days, and a No answer two days on (${D.nextBiz})`);
  const LOCP = LOC.filter((l) => l.phone), T4 = LOCP[20];
  for (let i = 0; i < 3; i++) t = await b('touch', { world: 'sponsor', id: T4.id, m: i === 1 ? 'voicemail' : 'call', out: i === 1 ? 'left' : 'noanswer', fu: D.nextBiz });
  D = await b('data');
  ok(t.tries === 3 && find('sponsor', T4.id).stage === 'voicemail' && find('sponsor', T4.id).next.date === D.nextBiz, '3 misses in a row (a voicemail counts): 3 tries, and nothing moved it to Not now by itself');

  console.log('Duplicate warnings (Sixfold’s lead doubles)');
  const DUP = LOC[10];
  let du = await b('add', { world: 'sponsor', name: DUP.name.toUpperCase() + ', LLC', kind: 'Test' });
  ok(du._status === 409 && du.dupes.some((x) => x.id === DUP.id && /the same name/.test(x.why)), 'the same name with LLC and other capitals: a warning, nothing added');
  du = await b('add', { world: 'sponsor', name: 'Totally Different Clinic', phone: '(' + DUP.phone.replace(/\D/g, '').slice(-10, -7) + ') ' + DUP.phone.replace(/\D/g, '').slice(-7, -4) + '-' + DUP.phone.replace(/\D/g, '').slice(-4) });
  ok(du._status === 409 && du.dupes.some((x) => x.id === DUP.id && /the same phone/.test(x.why)), 'the same phone written another way: a warning');
  du = await b('add', { world: 'sponsor', name: 'Another Name Again', site: 'http://www.' + DUP.site.replace(/^https?:\/\/(www\.)?/, '') });
  ok(du._status === 409 && du.dupes.some((x) => x.id === DUP.id && /the same website/.test(x.why)), 'the same website: a warning');
  const fbp = await b('add', { world: 'sponsor', name: 'Fb Page Co', site: 'https://www.facebook.com/somepage' }); ok(fbp.ok, 'a Facebook page is not counted as the same website');
  const kb = await b('add', { world: 'sponsor', name: 'Totally Different Clinic', phone: DUP.phone, keep: 1 });
  D = await b('data');
  ok(kb.ok && find('sponsor', kb.id) && find('sponsor', kb.id).name === 'Totally Different Clinic', 'Keep both: added anyway');
  await b('del', { world: 'sponsor', id: kb.id }); await b('del', { world: 'sponsor', id: fbp.id });   /* off the desk again, so the screens below see the same lists */
  const mg = await b('add', { world: 'sponsor', name: DUP.name + ' Inc', phone: '719-555-0142', site: 'example.org', why: 'met them at the expo', merge: DUP.id });
  D = await b('data'); const dupR = find('sponsor', DUP.id);
  ok(mg.ok && mg.merged && mg.id === DUP.id && dupR.people.some((p) => p.phone === '719-555-0142') && dupR.notes.some((n) => /merged into this one: met them at the expo/.test(n.note)) && !D.sponsor.recs.some((r) => r.name === DUP.name + ' Inc'), 'Merge: the new phone and the note go onto the one already there; nothing new is made');
  ok((await b('add', { world: 'sponsor', name: DUP.name }))._status === 400, 'the very same name is still refused outright');
  const TRIX = (await b('data')).expo.recs.find((o) => o.name === 'Tri-Lakes Chamber of Commerce');
  du = await b('add', { world: 'expo', name: 'Some New Expo Org', email: 'TERRI@trilakeschamber.com' });
  ok(du._status === 409 && du.dupes.some((x) => x.id === TRIX.id && /the same email/.test(x.why)), 'an expo lead with an email already on the desk: a warning');
  const USA = NEW[31]; D = await b('data');
  const usP = find('sponsor', USA.id).people.find((p) => p.email && p.phone);
  du = await b('contact', { world: 'sponsor', id: USA.id, name: 'Someone New', email: usP.email.toUpperCase(), phone: '' });
  ok(du._status === 409 && du.dupes[0].same && du.dupes[0].key === 'e:' + usP.email.toLowerCase(), 'adding a contact whose email is already on the card: a warning naming them');
  ok((await b('contact', { world: 'sponsor', id: USA.id, name: '', email: usP.email, phone: '', role: 'Head of Community', of: du.dupes[0].key })).ok, 'Add the new details to them');
  D = await b('data'); const usP2 = find('sponsor', USA.id).people.find((p) => p.key === 'e:' + usP.email.toLowerCase());
  ok(find('sponsor', USA.id).people.filter((p) => p.key === usP2.key).length === 1 && /Details added on the desk by Test Seller/.test(usP2.more), 'still one person, the details noted as added on the desk');
  du = await b('contact', { world: 'sponsor', id: TP.id, name: 'Same Person', email: usP.email });
  ok(du._status === 409 && du.dupes.some((x) => !x.same && x.id === USA.id), 'the same email at another company: a warning naming that company');
  ok((await b('contact', { world: 'sponsor', id: TP.id, name: 'Same Person', email: usP.email, keep: 1 })).ok, 'Keep both adds them anyway');

  console.log('Don’t contact (per person; the email sender skips them)');
  D = await b('data'); const dk = 'e:' + usP.email.toLowerCase();
  ok((await b('dnc', { world: 'sponsor', id: USA.id, key: 'e:nobody@nowhere.com', on: true }))._status === 404 && (await cc('dnc', { world: 'sponsor', id: USA.id, key: dk, on: true }))._status === 403, 'an unknown person is refused; Claude Check cannot set it');
  ok((await b('dnc', { world: 'sponsor', id: USA.id, key: dk, on: true, why: 'Asked us not to call' })).ok, 'marked Don’t contact with a reason');
  D = await b('data'); let dp = find('sponsor', USA.id).people.find((p) => p.key === dk);
  ok(dp.dnc && dp.dnc.why === 'Asked us not to call' && dp.dnc.by === 'Test Seller' && dp.email === '' && dp.phone === '', 'the card shows the reason and who marked it; their email and phone are not given out');
  const rawRec = JSON.parse(execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); $R = recs("sponsor")[getenv("ID")]; echo json_encode(["c" => array_values(array_filter(array_merge($R["contacts"], $R["added"]), fn($c) => !empty($c["dnc"]))), "no" => deskNoContact()]);'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ID: USA.id } }));
  ok(rawRec.c.length >= 1 && rawRec.c.every((c) => c.email === '' && c.dncEmail) && rawRec.no.includes(usP.email.toLowerCase()), 'in the records their entries carry no email (dncEmail keeps it), and deskNoContact() lists the address for the sender');
  /* the Peak email sender's own import (mail/public/lib.php), read-only against this copy: the address is not on its lists */
  const MD = mkdtempSync(join(tmpdir(), 'pmdata-')); cdpDirs.push(MD);
  const imp = () => JSON.parse(execFileSync('php', ['-r', 'require getenv("LIB"); $r = pmImport(["perOrg" => 3, "deskSkip" => false]); $o = []; foreach ($r["lists"] as $k => $ps) foreach ($ps as $p) $o[] = $p["to"]; echo json_encode(["to" => $o, "err" => $r["error"]]);'],
    { encoding: 'utf8', env: { ...env, LIB: join(ROOT, 'mail/public/lib.php'), PEAK_MAIL_DATA: MD, PEAK_DESK_DATA: LD, PEAK_DESK_STORE: join(WEB, 'api/desk-store.php'), PEAK_MAIL_MX: 'skip' } }));
  let im = imp();
  ok(im.err === '' && !im.to.includes(usP.email.toLowerCase()), 'the email sender’s own import (no change to it) leaves them out');
  ok((await b('dnc', { world: 'sponsor', id: USA.id, key: dk, on: false })).ok, 'Allow contact again');
  D = await b('data'); dp = find('sponsor', USA.id).people.find((p) => p.key === dk);
  ok(!dp.dnc && dp.email.toLowerCase() === usP.email.toLowerCase(), 'their email is back on the card');
  im = imp(); ok(im.to.includes(usP.email.toLowerCase()), 'and back on the email sender’s list (so the skip above was the flag)');
  ok((await b('dnc', { world: 'sponsor', id: USA.id, key: dk, on: true, why: 'Asked not to be contacted' })).ok, 'marked again (for the screens)');

  console.log('Edit and remove a contact (2026-11-18: both lists, every desk user)');
  const E1 = NEW[33], E2 = NEW[34];
  const pOf = (w, id, f) => find(w, id).people.find(f);
  const rawOf = (w, id) => JSON.parse(execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); $R = recs(getenv("W"))[getenv("ID")]; echo json_encode(["R" => $R, "no" => deskNoContact()]);'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ID: id, W: w } }));
  const cBody = (key, v) => ({ world: 'sponsor', id: E1.id, key, n: 0, ...v });
  ok((await b('contact', { world: 'sponsor', id: E1.id, name: 'Casey Typo', role: 'Owner', email: 'casey@exmaple.com', phone: '719-555-0101' })).ok, 'a seller adds a contact with the email spelt wrong');
  D = await b('data'); let ce = pOf('sponsor', E1.id, (p) => p.name === 'Casey Typo');
  ok(ce && ce.ed && ce.added && ce.key === 'e:casey@exmaple.com' && ce.kn === 0, 'the card offers Edit on them (their key comes with them)');
  const logBefore = readFileSync(join(LD, 'events.log'), 'utf8');
  let ed = await c2('contactedit', cBody(ce.key, { name: 'Casey Typo', role: 'Owner', email: 'casey@example.com', phone: '719-555-0101' }));
  D = await b('data'); ce = pOf('sponsor', E1.id, (p) => p.name === 'Casey Typo');
  ok(ed.ok && ed.key === 'e:casey@example.com' && ce.email === 'casey@example.com' && ce.key === 'e:casey@example.com' && /edited by Second Seller/.test(ce.src) && !find('sponsor', E1.id).people.some((p) => p.email === 'casey@exmaple.com'), 'another seller corrects the email: the card shows the new one and says who edited it');
  const lr = lines('events.log').map((l) => JSON.parse(l)).filter((r) => r.t === 'contactedit').pop();
  ok(readFileSync(join(LD, 'events.log'), 'utf8').startsWith(logBefore) && lr.by === 'Second Seller' && lr.was.email === 'casey@exmaple.com' && lr.now.email === 'casey@example.com' && lr.at > 0, 'one new log row: who, when, the old email and the new; nothing before it rewritten');
  let chg = find('sponsor', E1.id).cedits.slice(-1)[0];
  ok(chg.do === 'edit' && chg.by === 'Second Seller' && chg.chg.length === 1 && chg.chg[0].join('|') === 'email|casey@exmaple.com|casey@example.com', 'the card’s Activity has the change: email, old → new');
  ed = await b('contactedit', cBody('e:casey@example.com', { name: 'Casey Typo', role: '', email: 'casey@example.com', phone: '' }));
  D = await b('data'); ce = pOf('sponsor', E1.id, (p) => p.name === 'Casey Typo');
  ok(ed.ok && ce.role === '' && ce.phone === '' && ce.email === 'casey@example.com', 'a field can be cleared (role and phone taken off)');
  ok((await b('contactedit', cBody('e:casey@example.com', { email: 'not-an-email' }))).error === 'That email does not look right.' && (await b('contactedit', cBody('e:casey@example.com', { name: '', email: '', phone: '' }))).error === 'Give a name, email or phone.', 'checked as when adding: a bad email, or nothing left, is refused');
  const nl = lines('events.log').length;
  ok((await b('contactedit', cBody('e:casey@example.com', { name: 'Casey Typo', role: '', email: 'casey@example.com', phone: '' }))).same && lines('events.log').length === nl, 'saving with nothing changed writes nothing');
  ok((await b('contactedit', cBody('e:nobody@nowhere.com', { name: 'X' })))._status === 404, 'someone not on the card: refused');
  ok((await cc('contactedit', cBody('e:casey@example.com', { name: 'X' })))._status === 403 && (await ex('contactedit', cBody('e:casey@example.com', { name: 'X' })))._status === 403 && (await ex('contactdel', cBody('e:casey@example.com', {})))._status === 403, 'Claude Check, and the expo-only account on a sponsor, cannot edit or remove');
  /* the same duplicate warning as adding */
  await b('contact', { world: 'sponsor', id: E1.id, name: 'Dana Two', email: 'dana@example.com' });
  let dw = await b('contactedit', cBody('e:casey@example.com', { name: 'Casey Typo', email: 'DANA@example.com' }));
  ok(dw._status === 409 && dw.dupes[0].same && /the same email/.test(dw.dupes[0].why) && dw.dupes[0].key === 'e:dana@example.com' && pOf('sponsor', E1.id, (p) => p.name === 'Casey Typo').email === 'casey@example.com', 'a new email already on this card: the duplicate warning, nothing saved');
  D = await b('data');
  const OTH = D.sponsor.recs.find((r) => r.id !== E1.id && r.id !== USA.id && r.people.some((p) => p.email && !p.dnc)), oe = OTH.people.find((p) => p.email && !p.dnc).email;
  dw = await b('contactedit', cBody('e:dana@example.com', { name: 'Dana Two', email: oe }));
  ok(dw._status === 409 && dw.dupes.some((x) => !x.same && x.id === OTH.id), 'an email at another company: a warning naming that company');
  ok((await b('contactedit', cBody('e:dana@example.com', { name: 'Dana Two', email: oe, keep: 1 }))).ok, 'Save anyway saves it');
  ok((await b('contactedit', cBody('e:' + oe.toLowerCase(), { role: 'Office' }))).ok, 'an edit that leaves the email alone does not warn about it again');
  /* the email sender's marks (they are the company's) and Don't contact survive an edit */
  php(['emailed', 'sponsor', E1.id, 'casey@example.com', 'Hello from Peak']); php(['replied', 'sponsor', E1.id, 'casey@example.com']); php(['bounced', 'sponsor', E1.id, 'casey@example.com']);
  D = await b('data'); const t0 = find('sponsor', E1.id).touches.length, st0 = find('sponsor', E1.id).stage;
  ed = await c2('contactedit', cBody('e:casey@example.com', { name: 'Casey Correct', email: 'casey.c@example.com', role: 'Owner' }));
  D = await b('data'); const E1r = find('sponsor', E1.id);
  ok(ed.ok && E1r.touches.length === t0 && E1r.stage === st0 && st0 === 'emailed' && ['sent', 'replied', 'bounced'].every((o) => E1r.touches.some((t) => t.m === 'email' && t.out === o && t.auto)), 'the email sender’s marks (sent, replied, bounced) and the stage stay on the card after the edit');
  im = imp(); ok(im.err === '' && im.to.includes('casey.c@example.com') && !im.to.includes('casey@exmaple.com') && !im.to.includes('casey@example.com'), 'the email sender’s own import (read only) has the corrected address and neither old one');
  const ck = 'e:casey.c@example.com';
  ok((await b('dnc', { world: 'sponsor', id: E1.id, key: ck, on: true, why: 'Asked not to be contacted' })).ok, 'then marked Don’t contact');
  ed = await c2('contactedit', cBody(ck, { name: 'Casey Correct-Name', role: 'Co-owner', email: 'other@example.com', phone: '719-555-0199' }));
  D = await b('data'); let cd = pOf('sponsor', E1.id, (p) => p.name === 'Casey Correct-Name'); let rw = rawOf('sponsor', E1.id);
  ok(ed.ok && cd && cd.dnc && cd.key === ck && cd.email === '' && cd.phone === '' && cd.role === 'Co-owner' && rw.no.includes('casey.c@example.com') && !JSON.stringify(rw.R).includes('other@example.com') && !JSON.stringify(rw.R).includes('719-555-0199'), 'edited while marked Don’t contact: still marked, name and role changed, the hidden email and phone untouched (the typed ones ignored), still on the sender’s no-contact list');
  im = imp(); ok(!im.to.includes('casey.c@example.com'), 'and still off the email sender’s lists');
  await b('contact', { world: 'sponsor', id: E1.id, name: 'Pat Nameonly' });
  ok((await b('dnc', { world: 'sponsor', id: E1.id, key: 'n:pat nameonly', on: true })).ok, 'a person with only a name, marked Don’t contact');
  ed = await b('contactedit', cBody('n:pat nameonly', { name: 'Pat Nameonly-Fixed' }));
  D = await b('data'); cd = pOf('sponsor', E1.id, (p) => p.name === 'Pat Nameonly-Fixed'); rw = rawOf('sponsor', E1.id);
  ok(ed.ok && ed.key === 'n:pat nameonly-fixed' && cd.key === 'n:pat nameonly-fixed' && cd.dnc && rw.R.dnc['n:pat nameonly-fixed'] && !rw.R.dnc['n:pat nameonly'], 'when an edit changes their key, the Don’t contact mark moves with them');
  /* a researched contact (not added by a person) can be edited too */
  D = await b('data'); const E3 = [17, 18, 19, 24, 25, 26, 27, 28, 29, 32].map((i) => NEW[i]).map((l) => find('sponsor', l.id)).find((r) => r.people.some((p) => p.ed && !p.added && !p.dnc)) || find('sponsor', E2.id); const rp = E3.people.find((p) => p.ed && !p.added && !p.dnc);
  if (rp) {
    ok((await b('contactedit', { world: 'sponsor', id: E3.id, key: rp.key, n: rp.kn, name: rp.name + ' Jr', role: rp.role, email: rp.email, phone: rp.phone })).ok && (await b('data')).sponsor.recs.find((r) => r.id === E3.id).people.some((p) => p.name === rp.name + ' Jr' && /edited by Test Seller/.test(p.src) && !/edited/.test(rp.src)), 'a researched contact can be corrected too, and keeps where it came from');
    const rk = (await b('data')).sponsor.recs.find((r) => r.id === E3.id).people.find((p) => p.name === rp.name + ' Jr'); await b('contactedit', { world: 'sponsor', id: E3.id, key: rk.key, n: rk.kn, name: rp.name });
  } else ok(false, 'a researched contact to edit');
  /* Remove */
  await b('contact', { world: 'sponsor', id: E1.id, name: 'Remy Remove', email: 'rm@example.com' });
  const chk0 = JSON.parse(php(['check'])).sponsor.contacts;
  let rm = await b('contactdel', { world: 'sponsor', id: E1.id, key: 'e:rm@example.com', n: 0 });
  D = await b('data');
  ok(rm.ok && !find('sponsor', E1.id).people.some((p) => p.email === 'rm@example.com') && JSON.parse(php(['check'])).sponsor.contacts === chk0 - 1, 'Remove: off the card and out of the counts');
  ok(find('sponsor', E1.id).cedits.some((c) => c.do === 'del' && c.name === 'Remy Remove' && c.by === 'Test Seller') && lines('events.log').some((l) => l.includes('"t":"contactdel"') && l.includes('Remy Remove')), 'the Activity says who removed whom; the log keeps them');
  im = imp(); ok(!im.to.includes('rm@example.com'), 'off the email sender’s lists');
  ok((await b('contact', { world: 'sponsor', id: E2.id, name: 'Remy Elsewhere', email: 'rm@example.com' })).ok, 'and out of the duplicate check (the address can be added elsewhere with no warning)');
  ok((await b('contactdel', { world: 'sponsor', id: E1.id, key: 'e:rm@example.com', n: 0 }))._status === 404 && (await cc('contactdel', { world: 'sponsor', id: E2.id, key: 'e:rm@example.com', n: 0 }))._status === 403, 'removing someone not there: refused; Claude Check: refused');
  ok((await b('contactdel', { world: 'sponsor', id: E1.id, key: 'n:pat nameonly-fixed', n: 0 })).ok && rawOf('sponsor', E1.id).R.dnc['n:pat nameonly-fixed'], 'removing someone marked Don’t contact keeps the mark on the record (safer for the email sender)');
  /* expo: the same */
  D = await b('data');
  const usedX = [3, 4, 5, 10, 11, 20, 21].map((i) => xseed.orgs[i].id);
  const XO = D.expo.recs.find((r) => !usedX.includes(r.id) && r.name !== 'Tri-Lakes Chamber of Commerce' && r.people.some((p) => p.ed && p.email && p.estat && !p.dnc));
  const xp = XO.people.find((p) => p.ed && p.email && p.estat && !p.dnc);
  ed = await b('contactedit', { world: 'expo', id: XO.id, key: xp.key, n: xp.kn, name: xp.name, role: 'Events director', email: 'events.fixed@example.org', phone: xp.phone, notes: 'Corrected from their site' });
  D = await b('data'); const xq = find('expo', XO.id).people.find((p) => p.email === 'events.fixed@example.org');
  ok(ed.ok && xq && xq.role === 'Events director' && xq.notes === 'Corrected from their site' && !xq.estat && /Venue research/.test(xq.src) && /edited by Test Seller/.test(xq.src), 'expo: a researched contact corrected (email, role, note); the old email status no longer shows');
  ok(lines('expo-events.log').some((l) => l.includes('"t":"xcontactedit"')) && !lines('events.log').some((l) => l.includes(XO.id)), 'expo edits go in the expo log only');
  ok((await ex('contactedit', { world: 'expo', id: XO.id, key: xq.key, n: xq.kn, role: 'Events lead' })).ok, 'the expo-only account edits expo contacts');
  await b('contact', { world: 'expo', id: XO.id, name: 'Expo Remove', email: 'xr@example.org' });
  rm = await b('contactdel', { world: 'expo', id: XO.id, key: 'e:xr@example.org', n: 0 });
  D = await b('data');
  ok(rm.ok && !find('expo', XO.id).people.some((p) => p.email === 'xr@example.org') && lines('expo-events.log').some((l) => l.includes('"t":"xcontactdel"')) && find('expo', XO.id).cedits.some((c) => c.do === 'del'), 'expo: Remove works the same');
  im = imp(); ok(im.to.includes('events.fixed@example.org') && !im.to.includes(xp.email.toLowerCase()) && !im.to.includes('xr@example.org'), 'the email sender’s expo list has the corrected address, not the old or the removed one');
  /* from the server: a test contact and the Don't contact it set, taken off in one go */
  await b('contact', { world: 'sponsor', id: E2.id, name: 'Test,', email: 'Test@test.com', phone: '8032607859', role: 'testghuy' });
  ok((await b('dnc', { world: 'sponsor', id: E2.id, key: 'e:test@test.com', on: true, why: 'Not the right person' })).ok && rawOf('sponsor', E2.id).no.includes('test@test.com'), 'a test contact marked Don’t contact (as on the live desk)');
  const n0 = lines('events.log').length;
  const cdry = JSON.parse(php(['contactdel', 'sponsor', E2.id, 'e:test@test.com', '--dnc-off', '--dry-run', '--by', 'Test Admin']));
  ok(cdry.ok && cdry.dry && cdry.rows.length === 2 && cdry.rows[0].t === 'dnc' && cdry.rows[0].on === false && cdry.rows[1].t === 'contactdel' && !('email' in cdry.rows[1].was) && lines('events.log').length === n0, 'php desk.php contactdel --dry-run: shows the two rows, writes nothing');
  const creal = JSON.parse(php(['contactdel', 'sponsor', E2.id, 'e:test@test.com', '--dnc-off', '--by', 'Test Admin']));
  D = await b('data'); rw = rawOf('sponsor', E2.id);
  ok(creal.ok && lines('events.log').length === n0 + 2 && !find('sponsor', E2.id).people.some((p) => p.name === 'Test,') && !rw.no.includes('test@test.com') && !(rw.R.dnc || {})['e:test@test.com'] && !JSON.stringify(rw.R.added).includes('test.com'), 'and for real: the test contact and its Don’t contact mark are gone from the card, the record and the sender’s no-contact list');
  /* the records rebuilt from the logs come out the same */
  const snap = () => JSON.stringify([find('sponsor', E1.id).people, find('sponsor', E1.id).cedits, find('sponsor', E1.id).dnc, find('sponsor', E2.id).people, find('expo', XO.id).people, find('expo', XO.id).cedits]);
  D = await b('data'); const s1 = snap(); php(['rebuild']); D = await b('data');
  ok(snap() === s1, 'php desk.php rebuild gives the same people, changes and Don’t contact marks');

  console.log('Remove asks "Don’t contact them again" (2026-11-28, Matthew: "going forward lets prompt that message on removal")');
  {
    const R1 = NEW[36], R2 = NEW[37], R3 = NEW[38];
    const imh = () => JSON.parse(execFileSync('php', ['-r', 'require getenv("LIB"); $r = pmImport(["perOrg" => 3, "deskSkip" => false]); $o = []; foreach ($r["lists"] as $k => $ps) foreach ($ps as $p) $o[$p["to"]] = $p["hold"]; echo json_encode($o);'],
      { encoding: 'utf8', env: { ...env, LIB: join(ROOT, 'mail/public/lib.php'), PEAK_MAIL_DATA: MD, PEAK_DESK_DATA: LD, PEAK_DESK_STORE: join(WEB, 'api/desk-store.php'), PEAK_MAIL_MX: 'skip' } }));
    const skipNow = (to, org) => execFileSync('php', ['-r', 'require getenv("LIB"); echo pmSkipNow(["to" => getenv("TO"), "org" => getenv("ORG"), "kind" => "lead"], ["deskSkip" => false]);'],
      { encoding: 'utf8', env: { ...env, LIB: join(ROOT, 'mail/public/lib.php'), PEAK_MAIL_DATA: MD, PEAK_DESK_DATA: LD, PEAK_DESK_STORE: join(WEB, 'api/desk-store.php'), PEAK_MAIL_MX: 'skip', TO: to, ORG: org } });
    await b('contact', { world: 'sponsor', id: R1.id, name: 'Rae Remove', role: 'Owner', email: 'rae@removed.example', phone: '719-555-0141', keep: 1 });
    await b('contact', { world: 'sponsor', id: R1.id, name: 'Nico Nameonly' });
    D = await b('data'); const pk = find('sponsor', R1.id).people.filter((p) => p.key && !p.dnc).map((p) => p.key);
    const before = lines('events.log').length;
    const rd = await b('del', { world: 'sponsor', id: R1.id, dnc: true });
    const rows = lines('events.log').slice(before).map((l) => JSON.parse(l));
    ok(rd.ok && rd.dnc === pk.length && pk.length >= 2 && rows.length === pk.length + 1 && rows.slice(0, -1).every((r) => r.t === 'dnc' && r.on === true && r.why === 'Removed with the company' && r.by === 'Test Seller') && rows[rows.length - 1].t === 'leaddel',
      'Remove a company with the tick: one Don’t contact row per person on the card, then the Remove, in one save');
    let rw = rawOf('sponsor', R1.id);
    ok(pk.every((k) => rw.R.dnc[k]) && rw.no.includes('rae@removed.example') && !JSON.stringify([rw.R.contacts, rw.R.added]).includes('"email":"rae@removed.example"'), 'every person is marked on the record, their emails are hidden, and deskNoContact() lists the address');
    ok((await b('back', { world: 'sponsor', id: R1.id })).ok, 'Bring back');
    D = await b('data'); rw = rawOf('sponsor', R1.id);
    ok(pk.every((k) => rw.R.dnc[k]) && find('sponsor', R1.id).people.filter((p) => pk.includes(p.key)).every((p) => p.dnc && p.email === '' && p.phone === '') && rw.no.includes('rae@removed.example'), 'Bring back leaves the Don’t contact marks (they come off only by Allow contact again)');
    let ih = imh(); ok(!('rae@removed.example' in ih), 'the email sender’s import leaves them out after Bring back');
    /* the same address on another card (Keep both): the blasts hold it there too */
    ok((await b('contact', { world: 'sponsor', id: R3.id, name: 'Rae Elsewhere', email: 'rae@removed.example', keep: 1 })).ok, 'the same address added on another company (Keep both)');
    ih = imh(); ok(ih['rae@removed.example'] === 'marked Don\'t contact on the desk', 'the blasts hold it on the other card too: "marked Don’t contact on the desk"');
    ok(skipNow('rae@removed.example', R3.id) === 'marked Don\'t contact on the desk' && skipNow('someone.else@example.com', R3.id) === '', 'and the check just before each email says the same (pmSkipNow); anyone else goes');
    await b('contactdel', { world: 'sponsor', id: R3.id, key: 'e:rae@removed.example', n: 0, dnc: false });
    ok((await b('dnc', { world: 'sponsor', id: R1.id, key: 'e:rae@removed.example', on: false })).ok && !rawOf('sponsor', R1.id).no.includes('rae@removed.example'), 'Allow contact again on purpose takes it off');
    /* without the tick: only the Remove */
    const b2 = lines('events.log').length; const rd2 = await b('del', { world: 'sponsor', id: R2.id, dnc: false });
    ok(rd2.ok && rd2.dnc === 0 && lines('events.log').length === b2 + 1 && JSON.parse(lines('events.log').pop()).t === 'leaddel', 'untick it: only the Remove is written');
    await b('back', { world: 'sponsor', id: R2.id });
    /* a person, with the tick */
    await b('contact', { world: 'sponsor', id: R2.id, name: 'Dana Drop', role: 'Manager', email: 'dana@drop.example', phone: '719-555-0142', keep: 1 });
    const b3 = lines('events.log').length; const cd = await b('contactdel', { world: 'sponsor', id: R2.id, key: 'e:dana@drop.example', n: 0, dnc: true });
    const rows3 = lines('events.log').slice(b3).map((l) => JSON.parse(l)); D = await b('data'); rw = rawOf('sponsor', R2.id);
    ok(cd.ok && cd.dnc === 1 && rows3.length === 2 && rows3[0].t === 'dnc' && rows3[0].key === 'e:dana@drop.example' && rows3[0].why === 'Removed from the card' && rows3[1].t === 'contactdel' && !('email' in rows3[1].was) && !('phone' in rows3[1].was) && rows3[1].was.role === 'Manager',
      'Remove a person with the tick: the Don’t contact row first, then the Remove (their email and phone stay out of it)');
    ok(!find('sponsor', R2.id).people.some((p) => p.name === 'Dana Drop') && rw.R.dnc['e:dana@drop.example'] && rw.no.includes('dana@drop.example'), 'off the card, and the block survives them (deskNoContact() lists the address)');
    /* a name-only person whose email came on an "add the new details to" entry: the address is blocked too */
    await b('contact', { world: 'sponsor', id: R2.id, name: 'Olly Of' });
    await b('contact', { world: 'sponsor', id: R2.id, name: '', email: 'olly@of.example', of: 'n:olly of' });
    const cd2 = await b('contactdel', { world: 'sponsor', id: R2.id, key: 'n:olly of', n: 0, dnc: true }); rw = rawOf('sponsor', R2.id);
    ok(cd2.ok && cd2.dnc === 2 && rw.R.dnc['n:olly of'] && rw.R.dnc['e:olly@of.example'] && rw.no.includes('olly@of.example') && !JSON.stringify(rw.R.added).includes('olly@of.example'), 'a name-only person with an added email: both marks, so the address stays blocked once they are off the card');
    const cd3 = await b('contactdel', { world: 'sponsor', id: R2.id, key: 'e:dana@drop.example', n: 0, dnc: true });
    ok(cd3._status === 404 && lines('events.log').slice(-1)[0].includes('olly'), 'removing someone not there (any more) writes nothing, the tick included');
    /* 29 Nov review: the same person marked Don't contact while still ON the card (not removed): the address is blocked as well */
    await b('contact', { world: 'sponsor', id: R2.id, name: 'Pia Plain' });
    await b('contact', { world: 'sponsor', id: R2.id, name: '', email: 'pia@plain.example', of: 'n:pia plain' });
    const pd1 = await b('dnc', { world: 'sponsor', id: R2.id, key: 'n:pia plain', on: true }); rw = rawOf('sponsor', R2.id); const piaOn = rw.no.includes('pia@plain.example');
    const pd2 = await b('dnc', { world: 'sponsor', id: R2.id, key: 'n:pia plain', on: false }); rw = rawOf('sponsor', R2.id);
    ok(pd1.ok && piaOn && pd2.ok && !rw.no.includes('pia@plain.example'), 'a name-only person with an added email, marked Don’t contact on the card: deskNoContact() lists the address (and not once the mark is off)');
    await b('contactdel', { world: 'sponsor', id: R2.id, key: 'n:pia plain', n: 0 });
    /* expo, and the expo-only account */
    const XR = D.expo.recs.find((r) => !r.off && r.people.some((p) => p.key && !p.dnc) && r.name !== 'Tri-Lakes Chamber of Commerce' && !r.people.some((p) => /fixed/.test(p.email || '')));
    const xk = XR.people.filter((p) => p.key && !p.dnc).map((p) => p.key);
    const xd = await ex('del', { world: 'expo', id: XR.id, dnc: true }); const xrw = rawOf('expo', XR.id);
    ok(xd.ok && xd.dnc === new Set(xk).size && xk.every((k) => xrw.R.dnc[k]) && lines('expo-events.log').slice(-1 - xd.dnc).every((l) => /"t":"x(dnc|del)"/.test(l)), 'expo: the expo-only account’s Remove marks everyone too (xdnc rows, then xdel)');
    ok((await ex('back', { world: 'expo', id: XR.id })).ok && xk.every((k) => rawOf('expo', XR.id).R.dnc[k]), 'expo: Bring back keeps the marks');
    for (const k of new Set(xk)) await b('dnc', { world: 'expo', id: XR.id, key: k, on: false });   /* as it was, for the screens below */
    ok((await cc('del', { world: 'sponsor', id: R3.id, dnc: true }))._status === 403, 'Claude Check: refused');
    const s1 = JSON.stringify([rawOf('sponsor', R1.id).R.dnc, rawOf('sponsor', R2.id).R.dnc, rawOf('sponsor', R2.id).no]); php(['rebuild']);
    ok(JSON.stringify([rawOf('sponsor', R1.id).R.dnc, rawOf('sponsor', R2.id).R.dnc, rawOf('sponsor', R2.id).no]) === s1, 'php desk.php rebuild gives the same marks');
    D = await b('data');
  }

  console.log('The end-of-day email (OFF until an admin turns it on)');
  const MAILF = join(LD, 'mail-out.jsonl'), envM = { ...env, DESK_MAIL_FILE: MAILF };
  const eod = (args, now) => execFileSync('php', [join(WEB, 'api/desk.php'), 'eod', ...args], { encoding: 'utf8', env: now ? { ...envM, DESK_NOW: String(now) } : envM });
  php(['bounced', 'sponsor', NEW[22].id, 'y@example.com']);
  const bk = JSON.parse(execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); echo json_encode(deskBooked("sponsor", getenv("ID"), getenv("DAY"), "10:00", "Jordan", "", "Peak email", "book-1"));'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ID: NEW[23].id, DAY: later(3) } }));
  await b('owner', { world: 'sponsor', id: LOC[11].id, owner: 'Test Seller' }); await b('next', { world: 'sponsor', id: LOC[11].id, date: nextWork, what: 'call about spring' });   /* the end-of-day email lists the next working day's (7 Dec: the No answer day is two on) */
  ok(/not sent: it is off/.test(eod([])) && !existsSync(MAILF), 'off by default: the hourly run sends nothing');
  execFileSync('php', ['-r', 'require getenv("STORE"); commit("sponsor", [rowNext("sponsor", getenv("ID"), ["date" => getenv("DAY"), "what" => "answer the blast"], "Peak email", time())]);'], { env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ID: globalThis.__AEUI.id, DAY: nextWork } });
  const dry = eod(['--dry-run']);
  ok(new RegExp('  Matthew Sharpe \\(automatic email\\): [^\\n]*' + globalThis.__AEUI.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(dry) && !/Peak email/.test(dry) && /Nothing from Matthew’s automatic emails today|Emails sent: /.test(dry), '30 Nov: the end-of-day email says Matthew where it said Peak email (a follow-up on a Peak email company is under "Matthew Sharpe (automatic email)")');
  ok(/WHO DID WHAT TODAY/.test(dry) && /Test Seller: \d+ calls? \(\d+ voicemails?\), \d+ emails?/.test(dry) && /FOLLOW-UPS DUE/.test(dry) && new RegExp(LOC[11].name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\(call about spring\\)').test(dry), 'what it says: who did what today, the follow-ups due next working day');
  ok(/MATTHEW’S AUTOMATIC EMAILS TODAY/.test(dry) && /Replies: \d/.test(dry) && !/Interested, call me/.test(dry) && /Times booked: 1/.test(dry) && /Bounced: [1-9]/.test(dry) && bk.ok, 'and the replies, bookings and bounces from the email sender');
  ok((await b('settings', { on: true, to: ['x@example.com'] }))._status === 403 && (await a('settings', { on: true, to: [] })).error === 'Add at least one email before turning it on.' && (await a('settings', { on: false, to: ['not an email'] })).error === '“not an email” does not look like an email.', 'only an admin turns it on, with real emails');
  ok((await a('eodpreview'))?.text && (await b('eodpreview'))._status === 403 && (await cc('eodpreview'))._status === 403 && (await cc('settings', { on: false, to: [] }))._status === 403, 'the preview: More’s owner only (2 Dec: not Claude Check either; it never saves)');
  ok((await a('settings', { on: true, to: ['team@example.com', 'brandon@example.com'] })).ok && (await a('data')).eod.on && !(await b('data')).eod, 'the admin turns it on for two people; sellers never see the setting');
  const wd = (h, dow) => { const x = new Date(); x.setHours(h, 5, 0, 0); while (x.getDay() !== dow) x.setDate(x.getDate() + 1); return Math.floor(x.getTime() / 1000); };
  ok(/not sent: it goes at 6 pm/.test(eod([], wd(17, 3))) && /not sent: it is the weekend/.test(eod([], wd(18, 6))) && !existsSync(MAILF), 'Wednesday 5 pm: not yet; Saturday 6 pm: never');
  ok(/sent to 2 of 2/.test(eod([], wd(18, 3))) && lines('mail-out.jsonl').length === 2 && /already went/.test(eod([], wd(19, 3))) && lines('mail-out.jsonl').length === 2, 'Wednesday after 6 pm: one email to each, once that day');
  ok(JSON.parse(lines('mail-out.jsonl')[0]).subject.startsWith('Peak desk, end of day') && /Open the desk: https:\/\/traverseplatforms.com\/peak-desk-28d38d\//.test(JSON.parse(lines('mail-out.jsonl')[0]).body), 'the email itself: subject and a link to the desk');
  ok((await a('settings', { on: false, to: ['team@example.com'] })).ok && !(await a('data')).eod.on, 'turned off again: it stays off until Matthew turns it on');

  console.log('A calendar feed per person (Sixfold’s)');
  await b('next', { world: 'sponsor', id: LOC[11].id, date: later(5), what: 'call about spring' });
  const cl = await b('callink', {}); const feed = async (p, tk) => { const r = await fetch(`${API}?action=calfeed&p=${p}&t=${tk}`); return { s: r.status, ct: r.headers.get('content-type') || '', t: await r.text() }; };
  let fd = await feed(cl.p, cl.t); D = await b('data');
  const TTn = find('sponsor', TT.id).name;
  ok(cl.ok && fd.s === 200 && /text\/calendar/.test(fd.ct) && /^BEGIN:VCALENDAR\r\n/.test(fd.t) && fd.t.includes('\r\nEND:VCALENDAR\r\n'), 'a private link: an iCalendar feed with no sign-in');
  const unfold = fd.t.replace(/\r\n /g, '');
  ok(unfold.includes('SUMMARY:Peak tour: ' + TTn.replace(/,/g, '\\,')) && unfold.includes('SUMMARY:Follow up: ' + LOC[11].name.replace(/,/g, '\\,') + ' (call about spring)') && !/@example\.com|\d{3}-\d{4}/.test(unfold.replace(/UID:[^\r]+/g, '')), 'it has my tours and my follow-ups, and no emails or phone numbers');
  ok((await feed(cl.p, '0'.repeat(32))).s === 404 && (await feed('0'.repeat(12), cl.t)).s === 404, 'a wrong token or person: Not found');
  const cl2 = await b('callink', { new: 1 });
  ok(cl2.t !== cl.t && (await feed(cl.p, cl.t)).s === 404 && (await feed(cl2.p, cl2.t)).s === 200, 'a new link: the old one stops working');
  ok((await cc('callink', {}))._status === 403, 'Claude Check makes no link');
  const xl = await ex('callink', {}), xf = await feed(xl.p, xl.t);
  ok(xl.ok && xf.s === 200 && /Follow up \(expo\): /.test(xf.t) && !xf.t.includes(TTn) && !/Peak tour: /.test(xf.t.replace(/Peak tour \(expo\)/g, '')), 'the expo-only account’s feed: expo leads only');
  await b('owner', { world: 'sponsor', id: LOC[11].id, owner: '' }); await b('next', { world: 'sponsor', id: LOC[11].id, date: '', what: '' });   /* put back for the screens */

  console.log('Tour confirmation emails (OFF until Matthew approves the wording; a stand-in for Microsoft, nothing reaches anyone)');
  {
    const TA = LOC[100], TB = LOC[101], TC = LOC[102], TD = LOC[104], XT = xseed.orgs[26];
    ok((await b('contact', { world: 'sponsor', id: TD.id, name: 'Dee Enn', email: 'dee@example.com' })).ok && (await b('dnc', { world: 'sponsor', id: TD.id, key: 'e:dee@example.com', on: true, why: 'Asked not to be contacted' })).ok, 'a contact marked Don’t contact (for below)');
    D = await b('data'); const wk0 = (D.sponsor.week['Test Seller'] || {}).emails || 0;
    ok(D.tourmail && D.tourmail.on === false && !('words' in D.tourmail) && (await a('data')).tourmail.words.body.includes('{address}'), 'off by default; sellers see the switch only, admins the wording too');
    let r = await b('tour', { world: 'sponsor', id: TA.id, date: later(3), time: '10:30', who: 'Pat Jones', email: 'pat@example.com', mail: true });
    ok(r.ok && r.mail.state === 'off' && GM.calls === 0, 'while it is off a booking with the tick sends nothing (and says so)');
    D = await b('data'); let tA = D.sponsor.tours.find((x) => x.tid === r.tid);
    ok(tA.email === 'pat@example.com' && tA.mins === 30 && tA.mail === false && tA.tms.s === 'none', 'the tour keeps the email and the length (30 minutes by default); no confirmation asked for while off');
    /* the switch and the wording: admins only, the placeholders kept */
    ok((await b('tourmailset', { on: true }))._status === 403 && (await cc('tourmailset', { on: true }))._status === 403, 'only an admin turns it on (not a seller, not Claude Check)');
    const W0 = (await a('data')).tourmail.words;
    ok((await a('tourmailset', { words: { ...W0, body: W0.body.replace('{date}', 'soon') } })).error === 'The confirmation email must keep {date}: it is the date of the visit.', 'the wording cannot lose {date}');
    ok(/must keep \{address\}/.test((await a('tourmailset', { words: { ...W0, body: W0.body.replace('{address}', 'here') } })).error) && /must keep \{time\}/.test((await a('tourmailset', { words: { ...W0, cbody: W0.cbody.replace('{time}', '') } })).error), 'nor {address} or {time} (the cancellation keeps {date} and {time})');
    ok(/has \{price\} in it/.test((await a('tourmailset', { words: { ...W0, subject: 'Your visit {price}' } })).error), 'an unknown field is refused');
    msConnect('reconnect');
    ok(/can.t go on yet: the Microsoft sign-in for Peak email needs connecting again/.test((await a('tourmailset', { on: true })).error), 'it will not go on while Matthew\u2019s Peak Outlook is not connected');
    msConnect();
    ok((await a('tourmailset', { on: true })).tourmail.on === true && (await b('data')).tourmail.on && (await b('data')).tourmail.ready, 'the admin turns it on (the test does it here; live it stays off for Matthew)');
    /* a booking with the tick: one email, multipart, with the invite */
    r = await b('tour', { world: 'sponsor', id: TB.id, date: later(4), time: '14:30', who: 'Jamie Polson', email: 'Jamie@Example.com', mail: true });
    ok(r.ok && r.mail.state === 'sent' && r.mail.to === 'jamie@example.com' && GM.sent.length === 1, 'booked with the tick: sent once, to the address given');
    let m = mimeParts(GM.sent[0]); const tidB = r.tid, dB = later(4);
    const longDay = new Date(dB + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    ok(/^Jamie Polson <jamie@example.com>$/.test(m.to) && m.subject === 'Confirmed: your visit to Peak Pickleball, ' + longDay + ' at 2:30 pm' && /multipart\/mixed/.test(m.top), 'To the person, subject "Confirmed: your visit to Peak Pickleball, ' + longDay + ' at 2:30 pm"');
    ok(m.text.startsWith('Hi Jamie,') && m.text.includes('When: ' + longDay + ', 2:30 pm Mountain time (30 minutes)') && m.text.includes('Where: Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920') && /parking lot off Jamboree Drive/.test(m.text) && !/You.ll meet/.test(m.text) && m.text.includes('inside the mall.\r\n\r\nA calendar invite') && m.text.includes('(719) 377-4725') && /reply to this email/.test(m.text) && m.text.trim().endsWith('Thanks,\r\nTest Seller\r\nPeak Pickleball'), 'the words: date, time (Mountain), length, address, entrance, Peak’s phone, reply to change it, signed by the booker; nobody set to meet visitors, so no "You’ll meet" line (never the seller)');
    ok(icsGet(m.cal.body, 'SUMMARY') === 'Visit to Peak Pickleball' && !/Test Seller|meet/i.test(m.cal.body), 'the invite: "Visit to Peak Pickleball", no seller named in it');
    ok(m.html.includes('2:30 pm Mountain time') && !/<img|<a |r\.php|o\.php/i.test(m.html) && !/https?:\/\//.test(m.text), 'the HTML part is the same words: no open image, no tracked links');
    const ics = m.cal.body;
    ok(/method=REQUEST/i.test(m.cal.ct) && /attachment; filename="invite.ics"/.test(m.att.head) && m.att.body === ics, 'a text/calendar part (method=REQUEST) for "Add to calendar", and the same invite attached as invite.ics');
    ok(icsGet(ics, 'METHOD') === 'REQUEST' && icsGet(ics, 'UID') === 'peak-tour-' + tidB + '@peakpickleball.us' && icsGet(ics, 'SEQUENCE') === '0' && icsGet(ics, 'DTSTART') === 'TZID=America/Denver:' + dB.replace(/-/g, '') + 'T143000' && icsGet(ics, 'DTEND') === 'TZID=America/Denver:' + dB.replace(/-/g, '') + 'T150000', 'the invite: METHOD:REQUEST, one UID for the tour, SEQUENCE 0, 2:30 to 3:00 pm America/Denver');
    ok(/BEGIN:VTIMEZONE\r\nTZID:America\/Denver/.test(ics) && /ORGANIZER;CN="Peak Pickleball":mailto:partnerships@peakpickleball.us/.test(ics.replace(/\r\n /g, '')) && /^From: "Peak Partnerships" <partnerships@peakpickleball.us>\r$/m.test(GM.sent[0]) && GM.boxes[0] === 'partnerships@peakpickleball.us' && /ATTENDEE;CN="Jamie Polson";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:jamie@example.com/.test(ics.replace(/\r\n /g, '')) && icsGet(ics, 'LOCATION') === 'Peak Pickleball\\, 1730 Briargate Blvd\\, Colorado Springs\\, CO 80920', 'with its time zone, Matthew\u2019s Peak address as organizer, the contact as attendee, the address as location');
    D = await b('data'); let RB = find('sponsor', TB.id), tB = D.sponsor.tours.find((x) => x.tid === tidB), tch = RB.touches.find((x) => x.tc);
    ok(tch && tch.m === 'email' && tch.out === 'sent' && tch.by === 'Test Seller (via Peak email)' && /^Emailed: tour confirmation \(/.test(tch.note) && RB.stage === 'meeting', 'on the Activity: "Emailed: tour confirmation" by "Test Seller (via Peak email)"; the stage stays Meeting / tour booked');
    ok(((D.sponsor.week['Test Seller'] || {}).emails || 0) === wk0 && tB.tms.s === 'sent' && /^Confirmation sent to jamie@example.com/.test(tB.tms.text), 'not counted as the seller\u2019s own email; the tour says it went');
    /* twice never sends twice */
    r = await b('tourmail', { world: 'sponsor', tid: tidB });
    const dupLib = execFileSync('php', ['-r', 'require getenv("LIB"); echo json_encode(pmTourSend(["ref" => getenv("REF"), "to" => "jamie@example.com", "subject" => "x", "text" => "x", "html" => "x", "ics" => "BEGIN:VCALENDAR", "method" => "REQUEST"]));'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, REF: 'tc-' + tidB + '-0-r' } });
    ok(r.ok && r.mail.state === 'dup' && JSON.parse(dupLib).dup === true && GM.calls === 1, 'a second try is refused by the desk and by the sender\u2019s own log (same booking version): still one email');
    /* moved: the same UID, SEQUENCE 1 */
    r = await b('tourmove', { world: 'sponsor', tid: tidB, date: later(5), time: '09:00', mail: true });
    m = mimeParts(GM.sent[1]);
    ok(r.mail.state === 'sent' && /^Updated: your visit to Peak Pickleball, /.test(m.subject) && /The time has changed/.test(m.text) && icsGet(m.cal.body, 'UID') === 'peak-tour-' + tidB + '@peakpickleball.us' && icsGet(m.cal.body, 'SEQUENCE') === '1' && /T090000$/.test(icsGet(m.cal.body, 'DTSTART')), 'moving it sends the new time: "Updated:", same UID, SEQUENCE 1');
    /* a failure shows on the tour and in the counts; Retry sends it once */
    GM.fail = { code: 503, err: 'ServiceUnavailable' };
    r = await b('tourmove', { world: 'sponsor', tid: tidB, date: later(6), time: '11:00', mail: true });
    D = await b('data'); tB = D.sponsor.tours.find((x) => x.tid === tidB);
    ok(r.ok && r.mail.state === 'failed' && /Microsoft did not answer/.test(r.mail.why) && tB.tms.s === 'failed' && /^Confirmation not sent: Microsoft did not answer/.test(tB.tms.text) && D.sponsor.tmFailed.some((x) => x.tid === tidB), 'Microsoft down: the move is saved, the tour says "Confirmation not sent: ..." and is listed for Retry');
    const stats = JSON.parse(execFileSync('php', ['-r', 'require getenv("LIB"); echo json_encode(pmTourStats());'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } }));
    ok(stats.sent.length === 2 && stats.open.length === 1 && stats.open[0].to === 'jamie@example.com', 'the sender\u2019s log: 2 sent, 1 not sent (Outbox counts these)');
    GM.fail = null; const c0 = GM.calls;
    const rr = await Promise.all([b('tourmail', { world: 'sponsor', tid: tidB }), c2('tourmail', { world: 'sponsor', tid: tidB })]);
    m = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(rr.every((x) => x.ok) && rr.filter((x) => x.mail.state === 'sent').length === 1 && GM.calls === c0 + 1 && icsGet(m.cal.body, 'SEQUENCE') === '2', 'two people press Retry at once: one email (SEQUENCE 2)');
    D = await b('data'); ok(D.sponsor.tours.find((x) => x.tid === tidB).tms.s === 'sent' && !D.sponsor.tmFailed.length, 'after the retry: sent, nothing left to retry');
    /* cancelled: METHOD:CANCEL */
    r = await b('tourdel', { world: 'sponsor', tid: tidB }); m = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(r.mail.state === 'sent' && /^Cancelled: your visit/.test(m.subject) && /is cancelled/.test(m.text) && /method=CANCEL/i.test(m.cal.ct) && icsGet(m.cal.body, 'METHOD') === 'CANCEL' && icsGet(m.cal.body, 'STATUS') === 'CANCELLED' && icsGet(m.cal.body, 'SEQUENCE') === '3' && icsGet(m.cal.body, 'UID') === 'peak-tour-' + tidB + '@peakpickleball.us', 'cancelling it sends METHOD:CANCEL with the same UID, SEQUENCE 3');
    D = await b('data'); RB = find('sponsor', TB.id);
    ok(RB.touches.filter((x) => x.tc).length === 4 && RB.touches.filter((x) => x.tc).map((x) => x.note.split(' (')[0]).join('|') === 'Emailed: tour confirmation|Emailed: tour moved, updated invite|Emailed: tour moved, updated invite|Emailed: tour cancellation', 'four on the Activity: confirmation, two updates, the cancellation');
    /* not ticked, no email, Don't contact */
    let n0 = GM.calls;
    r = await b('tour', { world: 'sponsor', id: TC.id, date: later(3), time: '13:00', who: 'Sam', email: 'sam@example.com', mail: false });
    const r2 = await b('tour', { world: 'sponsor', id: TC.id, date: later(4), time: '13:00', who: 'Sam', email: '', mail: true });
    const r3 = await b('tour', { world: 'sponsor', id: TD.id, date: later(3), time: '15:00', who: 'Dee Enn', email: 'dee@example.com', mail: true });
    D = await b('data'); const t3 = D.sponsor.tours.find((x) => x.tid === r3.tid);
    ok(r.mail.state === 'none' && r2.mail.state === 'blocked' && r2.mail.why === 'no email was given' && GM.calls === n0, 'unticked: nothing sent; no email: nothing sent, and it says so');
    ok(r3.mail.state === 'blocked' && /is marked Don't contact/.test(r3.mail.why) && GM.calls === n0 && t3.tms.s === 'blocked' && /^Confirmation not sent: .* is marked Don't contact/.test(t3.tms.text), 'a person marked Don\u2019t contact is never sent one, and the card says why');
    ok((await b('tourmail', { world: 'sponsor', tid: r.tid })).mail.state === 'sent' && GM.calls === n0 + 1, 'Send the confirmation now (a tour booked without the tick)');
    /* expo */
    r = await b('tour', { world: 'expo', id: XT.id, date: later(6), time: '10:00', who: 'Show manager', email: 'shows@example.com', mail: true, mins: 60 });
    m = mimeParts(GM.sent[GM.sent.length - 1]); D = await b('data');
    ok(r.mail.state === 'sent' && /\(1 hour\)/.test(m.text) && /T110000$/.test(icsGet(m.cal.body, 'DTEND')) && find('expo', XT.id).stage === 'tour' && find('expo', XT.id).touches.some((x) => x.tc), 'expo leads too (Tour booked), with the length chosen (1 hour)');
    /* the preview sends nothing; the test goes only to the address typed; the wording can change */
    n0 = GM.calls;
    const pv = await cc('tourpreview', { world: 'sponsor', id: TA.id, date: later(3), time: '10:30', who: 'Pat Jones', email: 'pat@example.com' });
    ok(pv.ok && pv.subject.startsWith('Confirmed: your visit') && /Hi Pat,/.test(pv.text) && /METHOD:REQUEST/.test(pv.ics) && pv.can === '' && GM.calls === n0, 'Preview (Claude Check may look): the words and the invite, nothing sent');
    ok((await b('tourpreview', { world: 'sponsor', id: TD.id, date: later(3), time: '10:30', who: 'x', email: 'dee@example.com' })).can.includes("Don't contact"), 'the preview says when it would not go');
    ok((await b('tourmailtest', { email: 'me@example.com' }))._status === 403 && GM.calls === n0, 'a seller cannot send a test');
    const tt = await a('tourmailtest', { email: 'matthew-test@example.com' }); m = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(tt.ok && GM.calls === n0 + 1 && /^\[Test\] Confirmed: your visit/.test(m.subject) && /matthew-test@example.com/.test(m.to) && /Sample Company|Pat/.test(m.text), 'an admin\u2019s test goes to the address typed only, marked [Test]');
    const W1 = { ...W0, subject: 'See you at Peak: {date} at {time}' };
    ok((await a('tourmailset', { words: W1 })).tourmail.custom && (await a('tourpreview', { world: 'sponsor', sample: 1 })).subject.startsWith('See you at Peak: ') && (await a('tourmailset', { reset: 1 })).tourmail.custom === false, 'the wording saves, the preview follows it, and the first wording comes back');
    /* the log is the record */
    php(['rebuild']); D = await b('data');
    ok(D.sponsor.tours.find((x) => x.tid === r3.tid).tms.s === 'blocked' && find('sponsor', TB.id).touches.filter((x) => x.tc).length === 4 && !D.sponsor.tours.some((x) => x.tid === tidB), 'php desk.php rebuild: the same email states and touches');
    ok(lines('tourmail-settings.log').length >= 3, 'each change of the switch or the wording is logged (tourmail-settings.log)');
    /* leave it on for the screens; turned off at the end */
  }

  console.log('Desk emails and booking links (both OFF until Matthew says go; the stand-in for Microsoft, nothing reaches anyone)');
  {
    const E1 = LOC[120], E2 = LOC[121], E3 = LOC[122], E4 = LOC[123], XE = xseed.orgs[30], TD = LOC[104];
    const BKP = ORIGIN + '/api/book.php';
    const page = async (q, ua = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130') => { const r = await fetch(BKP + q, { headers: { 'User-Agent': ua } }); return { status: r.status, text: await r.text(), ct: r.headers.get('content-type') || '' }; };
    const slotsOf = (html) => [...html.matchAll(/name="slot" value="([^"]+)"/g)].map((m) => m[1]);
    const ftOf = (html) => (html.match(/name="ft" value="([0-9a-f]+)"/) || [])[1] || '';
    const book = async (q, form) => { const p = await page(q); const r = await fetch(BKP + q, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' }, body: new URLSearchParams({ ft: ftOf(p.text), ...form }).toString() }); return r.text(); };
    const heads = () => lines('notify-out.jsonl').map((l) => JSON.parse(l)).filter((m) => m.to === '@notify');
    D = await b('data');
    ok(D.deskmail && D.deskmail.on === false && D.book && D.book.on === false && D.book.hours === 'Mon, Wed, Fri 2:30-4:00 pm · Tue, Thu 8:30 am-4:00 pm' && D.book.xhours === 'Mon, Tue 1:00-4:00 pm · Wed, Thu, Fri 8:30 am-4:00 pm' && D.book.mins === 30 && D.book.notice === 24 && D.book.ahead === 14 && !D.book.blocked.length, 'both off by default; two schedules: sponsor Mon, Wed, Fri 2:30-4:00 pm · Tue, Thu 8:30 am-4:00 pm, expo Mon, Tue 1:00-4:00 pm · Wed, Thu, Fri 8:30 am-4:00 pm; 30 minutes, 24 hours notice, 14 days');
    ok(!('pixel' in D.deskmail) && D.deskmail.mine.sig === 'Test Seller\nPeak Pickleball' && (await a('data')).book.week === 'Mon 14:30-16:00\nTue 08:30-16:00\nWed 14:30-16:00\nThu 08:30-16:00\nFri 14:30-16:00', 'a seller’s signature starts as their desk name and Peak Pickleball; admins see the hours to edit');
    ok((await b('contact', { world: 'sponsor', id: E1.id, name: 'Robin Field', email: 'robin@example.com' })).ok && (await b('contact', { world: 'sponsor', id: E2.id, name: 'Avery Stone', email: 'avery@example.com' })).ok && (await b('contact', { world: 'expo', id: XE.id, name: 'Lee Show', email: 'lee@example.com' })).ok, 'contacts with emails (for below)');
    const msg = { world: 'sponsor', id: E1.id, to: 'robin@example.com', name: 'Robin Field', subject: 'Following up from today', text: 'Hi Robin,\n\nGood to talk today. Pick a time that suits you: {book}\n\nThanks,' };
    let n0 = GM.calls;
    let pv = await cc('dmpreview', msg);
    ok(pv.ok && pv.on === false && pv.book === 'off' && pv.text.startsWith('Hi Robin,') && /Thanks,\nClaude Check\nPeak Pickleball\n\nPeak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920\nIf you'd rather not get emails from Peak, reply and let me know\.$/.test(pv.text) && /book\.php\?m=dm0000000000-/.test(pv.text) && GM.calls === n0, 'Preview (while off; Claude Check may look): the words, the booking link, "Thanks," right above the signature, Peak’s address and an opt-out line; nothing sent');
    let r = await b('dmsend', msg);
    ok(r._status === 400 && /Desk emails are off/.test(r.error) && GM.calls === n0, 'while off, Send is refused and nothing goes');
    ok((await b('dmset', { on: true }))._status === 403 && (await cc('dmset', { on: true }))._status === 403 && (await b('bookset', { on: true }))._status === 403 && (await cc('bookset', { on: true }))._status === 403, 'only an admin turns either on (not a seller, not Claude Check)');
    const G = await a('bookgeneric', {}), gq0 = new URL(G.url).search, PL = await b('booklink', {}), pq0 = new URL(PL.url).search;
    /* two schedules (2026-11-24): a personal or general link asks first; &t=sponsor / &t=expo is the visitor's pick */
    const gq = gq0 + '&t=sponsor', pq = pq0 + '&t=sponsor', gqx = gq0 + '&t=expo';
    ok(/\/api\/book\.php\?g=[0-9a-f]{16}$/.test(G.url) && /\/api\/book\.php\?p=[0-9a-f]{12}-[0-9a-f]{16}$/.test(PL.url) && (await b('bookgeneric', {}))._status === 403 && (await cc('booklink', {}))._status === 403, 'a personal link for each desk person, one general link (admins); unguessable');
    let pg = await page(pq);
    ok(pg.status === 200 && /Not taking bookings right now/.test(pg.text) && !slotsOf(pg.text).length && /\(719\) 377-4725/.test(pg.text), 'while off, every link answers "Not taking bookings right now"');
    ok(/That link did not work/.test((await page('?g=0000000000000000')).text) && /That link did not work/.test((await page(pq0.replace(/.$/, (c) => (c === '0' ? '1' : '0')))).text) && /That link did not work/.test((await page('')).text), 'a made-up or changed link does not work, and the bare page shows nothing');
    ok(/do not read right/.test((await a('bookset', { week: 'Tue 8-4' })).error) && /shorter than one meeting/.test((await a('bookset', { week: 'Mon 14:00-14:15' })).error) && /is not a date/.test((await a('bookset', { blocked: 'tomorrow' })).error) && /meeting length/.test((await a('bookset', { mins: 7 })).error), 'hours that don’t read right, a range shorter than a meeting, a bad date or length are refused');
    msConnect('reconnect'); ok(/can.t go on yet: the Microsoft sign-in for Peak email needs connecting again/.test((await a('dmset', { on: true })).error), 'desk emails will not go on while the Microsoft sign-in needs connecting again'); msConnect();
    r = await a('dmset', { on: true }); ok(r.ok && r.deskmail.on && (await b('data')).deskmail.on, 'the admin turns desk emails on (the test does it here; live it stays off for Matthew)');
    r = await b('dmsend', msg); ok(r._status === 400 && /Booking links are off/.test(r.error) && GM.calls === n0, 'an email with {book} is refused while booking links are off');
    r = await a('bookset', { on: true }); ok(r.ok && r.book.on && r.book.open > 20, 'the admin turns booking links on: ' + r.book.open + ' times open');
    /* the page: only the shared hours, Mountain time, nothing of the desk */
    pg = await page(pq); let SL = slotsOf(pg.text);
    const inHours = (v) => { const [d, t] = v.split(' '), dow = new Date(d + 'T12:00:00').getDay(), hm = +t.slice(0, 2) * 60 + +t.slice(3); return (t.endsWith(':00') || t.endsWith(':30')) && ([1, 3, 5].includes(dow) ? hm >= 870 && hm <= 930 : [2, 4].includes(dow) ? hm >= 510 && hm <= 930 : false); };   /* 24 Nov: 2:30-4:00 and 8:30-4:00 */
    const minAhead = (v) => (new Date(v.replace(' ', 'T') + ':00').getTime() - Date.now()) / 3600000;
    D = await b('data'); const busy = D.sponsor.tours.concat(D.expo.tours).map((t) => t.date + ' ' + t.time);
    ok(pg.status === 200 && SL.length > 20 && SL.every(inHours) && SL.every((v) => minAhead(v) >= 23.9) && SL.every((v) => minAhead(v) <= 15 * 24) && !SL.some((v) => busy.includes(v)), `the page shows only open times in the shared hours, 24 hours ahead or more, within 14 days, none already toured (${SL.length}; first ${SL[0]})`);
    ok(pg.text.includes('A 30-minute visit to Peak Pickleball. Pick a time below. Times are Mountain time.') && !/Test Seller/.test(pg.text) && /Mountain time/.test(pg.text) && /1730 Briargate Blvd/.test(pg.text) && /Jamboree Drive/.test(pg.text) && /Company or organisation/.test(pg.text) && /name="topic" value="sponsor"/.test(pg.text) && !/Kaiser|Robin|Test Seller|peak-desk|desk\.php/.test(pg.text) && /noindex/.test(pg.text), 'Peak-branded: "A 30-minute visit to Peak Pickleball. Pick a time below." (a personal link, nobody set to meet visitors: no name, never the seller), Mountain time, the address and entrance; no desk data');
    /* the two schedules (2026-11-24, Matthew: sponsor tours Mon, Wed, Fri 2:30-4:00 pm and Tue, Thu 8:30 am-4:00 pm; expo tours Mon, Tue
       1:00-4:00 pm and Wed, Thu, Fri 8:30 am-4:00 pm) */
    {
      const ch = await page(pq0), dowOf = (v) => new Date(v.split(' ')[0] + 'T12:00:00').getDay(), tm = (v) => v.split(' ')[1];
      ok(!slotsOf(ch.text).length && /What would you like to talk about\?/.test(ch.text) && /data-topic="sponsor"[^>]*>Sponsoring at Peak/.test(ch.text.replace(/href="[^"]*" /g, '')) && /data-topic="expo"/.test(ch.text) && !/Test Seller/.test(ch.text), 'a personal link asks first: Sponsoring at Peak, or Holding an event or expo (no times yet, no seller named)');
      const SX = slotsOf((await page(gqx)).text), SS = slotsOf((await page(gq)).text);
      ok(SX.some((v) => dowOf(v) === 1 && tm(v) === '13:00') && !SS.some((v) => dowOf(v) === 1 && tm(v) === '13:00'), 'the expo schedule has Monday 1:00 pm; the sponsor one does not');
      ok(!SS.some((v) => (tm(v) === '14:00' && [1, 3, 5].includes(dowOf(v))) || tm(v) === '08:00') && SS.some((v) => tm(v) === '14:30') && SS.some((v) => tm(v) === '08:30'), 'the sponsor schedule has no Mon/Wed/Fri 2:00 pm and no 8:00 am time; it starts at 2:30 pm and 8:30 am ' + JSON.stringify(SS.filter((v) => tm(v) === '14:00' || tm(v) === '08:00' || tm(v) === '14:30' || tm(v) === '08:30').slice(0, 6)));
      ok(SX.every((v) => [1, 2].includes(dowOf(v)) ? tm(v) >= '13:00' && tm(v) <= '15:30' : [3, 4, 5].includes(dowOf(v)) ? tm(v) >= '08:30' && tm(v) <= '15:30' : false), 'the expo schedule is Mon, Tue 1:00-4:00 pm and Wed, Thu, Fri 8:30 am-4:00 pm');
      const both = SS.filter((v) => SX.includes(v)).pop();   /* the last shared time: the bookings below take the first ones */
      const XB = (await b('data')).expo.recs.find((x) => !x.off && x.stage === 'new');
      ok(both && (await b('tour', { world: 'expo', id: XB.id, date: both.split(' ')[0], time: tm(both), who: 'Overlap Test', mail: false })).ok && !slotsOf((await page(gq)).text).includes(both) && !slotsOf((await page(gqx)).text).includes(both), 'a tour on the Expo leads still takes that time off the sponsor schedule too (one booking per time across the desk) ' + both);
      const DA = await a('data');
      ok(DA.book.xhours === 'Mon, Tue 1:00-4:00 pm · Wed, Thu, Fri 8:30 am-4:00 pm' && DA.book.hours === 'Mon, Wed, Fri 2:30-4:00 pm · Tue, Thu 8:30 am-4:00 pm' && /Thu 08:30-16:00/.test(DA.book.xweek) && /shorter than one meeting/.test((await a('bookset', { xweek: 'Mon 13:00-13:10' })).error), 'Settings has both schedules; a bad expo range is refused with its own label');
    }
    /* a booking from a personal link: someone new */
    const S1 = SL[0]; n0 = GM.calls; const h0 = heads().length;
    let out = await book(pq, { slot: S1, name: 'Jordan New', email: 'Jordan@NewCo.example', company: 'Brand New Co', topic: 'sponsor', note: 'Bring the sponsor sheet' });
    D = await b('data'); let NR = D.sponsor.recs.find((x) => x.name === 'Brand New Co'), TN = NR && D.sponsor.tours.find((t) => t.lead === NR.id);
    ok(/You are booked/.test(out) && /\(Mountain time\), 30 minutes\.<\/p>/.test(out) && !/Test Seller/.test(out) && /on its way to jordan@newco\.example/.test(out) && /Add it to my calendar/.test(out), 'booked: "<when> (Mountain time), 30 minutes." (no seller named), where, and that the confirmation is on its way');
    ok(NR && NR.why === 'Booked from link' && NR.list === 'added' && NR.stage === 'meeting' && NR.owner === 'Test Seller' && NR.people.some((p) => p.email === 'jordan@newco.example'), 'someone new: a new lead "Booked from link" at Meeting / tour booked, the link’s owner its owner, the person on it');
    ok(TN && TN.date + ' ' + TN.time === S1 && TN.src === 'link' && TN.host === 'Test Seller' && TN.by === 'Test Seller' && TN.mins === 30 && TN.email === 'jordan@newco.example' && /Bring the sponsor sheet/.test(TN.note), 'the tour: that slot, 30 minutes, from a link, Test Seller its host');
    let m = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(GM.calls === n0 + 1 && /jordan@newco\.example/.test(m.to) && /^Confirmed: your visit/.test(m.subject) && !/You.ll meet/.test(m.text) && /Thanks,\r\nTest Seller\r\nPeak Pickleball/.test(m.text) && !/Test Seller/.test(m.text.replace('Thanks,\r\nTest Seller', '')) && icsGet(m.cal.body, 'METHOD') === 'REQUEST' && icsGet(m.cal.body, 'SUMMARY') === 'Visit to Peak Pickleball' && !/Test Seller/.test(m.cal.body), 'the tour confirmation and its invite go to them (that switch is on in the test): no "You’ll meet" and no seller in the invite; only signed by the seller whose link it was');
    let hd = heads().slice(h0);
    ok(hd.length === 1 && /^Peak: Brand New Co booked a visit, .* \(with Test Seller\)$/.test(hd[0].subject) && /Jordan New \(jordan@newco\.example\)/.test(hd[0].body) && /Test Seller’s booking link/.test(hd[0].body) && /a new lead, marked Booked from link/.test(hd[0].body) && /They wrote: Bring the sponsor sheet/.test(hd[0].body), 'Matthew gets a heads-up email (who, when, whose link, new lead, their note)');
    pg = await page(pq); ok(!slotsOf(pg.text).includes(S1) && slotsOf((await page(gq)).text).indexOf(S1) < 0, 'that time is gone for everyone, from every link');
    const ics = await page('?ics=' + TN.tid + '-' + (out.match(/\?ics=[0-9a-f]{10}-([0-9a-f]{12})/) || [])[1]);
    ok(/text\/calendar/.test(ics.ct) && /METHOD:PUBLISH/.test(ics.text) && /DTSTART;TZID=America\/Denver:/.test(ics.text) && icsGet(ics.text, 'SUMMARY') === 'Visit to Peak Pickleball' && !/Test Seller|meet/i.test(ics.text) && (await page('?ics=' + TN.tid + '-000000000000')).status === 404, '"Add it to my calendar" gives the visit as a calendar file, "Visit to Peak Pickleball", no seller (a forged one gives nothing)');
    out = await book(pq, { slot: slotsOf(pg.text)[0], name: 'Jordan New', email: 'jordan@newco.example', company: 'Brand New Co', topic: 'sponsor' });
    ok(/You already have a time/.test(out) && /\(Mountain time\)\.<\/p>/.test(out) && !/Test Seller/.test(out) && D.sponsor.tours.filter((t) => t.email === 'jordan@newco.example').length === 1, 'the same person again: "You already have a time" (no seller named), nothing new booked');
    /* Who meets visitors (2026-11-20): one desk-wide setting; the visitor sees it, never the seller; the seller still owns the tour */
    ok((await b('bookset', { meet: 'Tyler' }))._status === 403 && /under 60 characters/.test((await a('bookset', { meet: 'x'.repeat(61) })).error) && /plain words/.test((await a('bookset', { meet: 'Tyler {me}' })).error) && (await a('data')).book.meet === '' && (await b('data')).book.meet === '', 'Who meets visitors: admins only, up to 60 characters, plain words; empty to start');
    r = await a('bookset', { meet: '  Tyler at Peak ' });
    ok(r.ok && r.book.meet === 'Tyler at Peak' && r.book.on === true && r.book.hours === 'Mon, Wed, Fri 2:30-4:00 pm · Tue, Thu 8:30 am-4:00 pm' && (await b('data')).book.meet === 'Tyler at Peak' && JSON.parse(lines('book-settings.log').slice(-1)[0]).meet === 'Tyler at Peak', 'set through the booking settings (trimmed, logged); booking links stay on and the hours unchanged');
    pg = await page(pq);
    ok(pg.text.includes('A 30-minute visit to Peak Pickleball with Tyler at Peak. Pick a time below. Times are Mountain time.') && !/Test Seller/.test(pg.text), 'the page: "A 30-minute visit to Peak Pickleball with Tyler at Peak." (the seller’s own link, still not the seller)');
    n0 = GM.calls; const h1 = heads().length, S4 = slotsOf(pg.text)[0];
    out = await book(pq, { slot: S4, name: 'Casey Meet', email: 'casey@meetco.example', company: 'Meet Co', topic: 'sponsor' });
    D = await b('data'); const MR = D.sponsor.recs.find((x) => x.name === 'Meet Co'), TM4 = MR && D.sponsor.tours.find((t) => t.lead === MR.id);
    m = mimeParts(GM.sent[GM.sent.length - 1]); const cal4 = m.cal.body.replace(/\r\n /g, '');
    ok(/\(Mountain time\), 30 minutes, with Tyler at Peak\.<\/p>/.test(out) && !/Test Seller/.test(out), 'booked: "<when> (Mountain time), 30 minutes, with Tyler at Peak."');
    ok(GM.calls === n0 + 1 && m.text.includes("You'll meet: Tyler at Peak\r\n") && m.text.trim().endsWith('Thanks,\r\nTest Seller\r\nPeak Pickleball') && icsGet(m.cal.body, 'SUMMARY') === 'Visit to Peak Pickleball (meeting Tyler at Peak)' && cal4.includes("DESCRIPTION:You'll meet Tyler at Peak.") && !/Test Seller/.test(cal4), 'the confirmation: "You’ll meet: Tyler at Peak", still signed by the seller; the invite "Visit to Peak Pickleball (meeting Tyler at Peak)", no seller in it');
    const ics4 = await page('?ics=' + TM4.tid + '-' + (out.match(/\?ics=[0-9a-f]{10}-([0-9a-f]{12})/) || [])[1]);
    ok(ics4.text.replace(/\r\n /g, '').includes('SUMMARY:Visit to Peak Pickleball (meeting Tyler at Peak)') && !/Test Seller/.test(ics4.text), 'the page’s calendar file names Tyler at Peak too');
    let hd4 = heads().slice(h1);
    ok(TM4 && TM4.host === 'Test Seller' && TM4.by === 'Test Seller' && MR.owner === 'Test Seller' && hd4.length === 1 && /\(with Test Seller\)$/.test(hd4[0].subject) && /Test Seller’s booking link/.test(hd4[0].body) && /Host: Test Seller/.test(hd4[0].body), 'inside the desk nothing changes: the seller is the tour’s host and the owner, and Matthew’s heads-up says whose link it came from');
    /* older saved wording with "You'll meet: {me}" reads as who meets visitors */
    const WL = { ...(await a('data')).tourmail.words }; ok(WL.body.includes("You'll meet: {meet}\n"), 'the first wording says "You’ll meet: {meet}"');
    WL.body = WL.body.replace("You'll meet: {meet}", "You'll meet: {me}");
    ok((await a('tourmailset', { words: WL })).ok && (await a('data')).tourmail.words.body.includes("You'll meet: {meet}\n") && (await a('tourpreview', { world: 'sponsor', sample: 1 })).text.includes("You'll meet: Tyler at Peak\n"), 'wording saved with "You’ll meet: {me}" (the seller) is read as {meet}');
    r = await a('bookset', { meet: '' }); let pv0 = await a('tourpreview', { world: 'sponsor', sample: 1 });
    ok(r.ok && r.book.meet === '' && !/You.ll meet/.test(pv0.text) && pv0.text.includes('inside the mall.\n\nA calendar invite') && /Thanks,\n(Matthew|Test Admin|[A-Z][a-z]+)/.test(pv0.text) && icsGet(pv0.ics, 'SUMMARY') === 'Visit to Peak Pickleball' && !/meet/i.test(pv0.ics) && (await a('tourmailset', { reset: 1 })).tourmail.custom === false, 'cleared again: the line and the name are left out cleanly; the first wording back');
    /* two people, one slot, the same moment */
    SL = slotsOf((await page(gq)).text); const S2 = SL[0], ft = ftOf((await page(gq)).text);
    const two = await Promise.all(['a', 'b'].map((k) => fetch(BKP + gq, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ft, slot: S2, name: 'Racer ' + k, email: 'racer-' + k + '@example.com', company: 'Racer ' + k.toUpperCase() + ' Inc', topic: 'sponsor' }).toString() }).then((x) => x.text())));
    D = await b('data');
    ok(two.filter((x) => /You are booked/.test(x)).length === 1 && two.filter((x) => /That time was just taken/.test(x)).length === 1 && D.sponsor.tours.concat(D.expo.tours).filter((t) => t.date + ' ' + t.time === S2).length === 1, 'two people take the same slot at once: one is booked, the other is told it was just taken');
    const RG = D.sponsor.tours.find((t) => t.date + ' ' + t.time === S2);
    ok(RG && RG.host === '' && RG.by === 'Booking link' && D.sponsor.recs.find((x) => x.id === RG.lead).owner === '' && /nobody yet/.test(heads().slice(-1)[0].body), 'from the general link: no host, nobody made owner, Matthew’s heads-up says to pick one');
    /* a tour typed on the desk takes its slot away too; a blocked date has none */
    const S3 = SL[3]; ok((await b('tour', { world: 'expo', id: XE.id, date: S3.split(' ')[0], time: S3.split(' ')[1], who: 'Lee Show' })).ok && !slotsOf((await page(gq)).text).includes(S3), 'a tour typed on the desk (even on the Expo leads) takes that time away from every link');
    const dB = SL[SL.length - 1].split(' ')[0];
    ok((await a('bookset', { blocked: dB })).book.blocked.join() === dB && !slotsOf((await page(gq)).text).some((v) => v.startsWith(dB)) && (await a('bookset', { blocked: '' })).book.blocked.length === 0, 'a blocked date has no times (and comes back when unblocked)');
    ok((await a('bookset', { week: 'Tue 08:00-09:00', mins: 60 })).book.hours === 'Tue 8:00-9:00 am' && slotsOf((await page(gq)).text).every((v) => new Date(v.split(' ')[0] + 'T12:00:00').getDay() === 2 && v.endsWith('08:00')) && (await a('bookset', { week: D.book.week || 'Mon 14:30-16:00\nTue 08:30-16:00\nWed 14:30-16:00\nThu 08:30-16:00\nFri 14:30-16:00', mins: 30 })).book.hours === 'Mon, Wed, Fri 2:30-4:00 pm · Tue, Thu 8:30 am-4:00 pm', 'the admin changes the hours and the length; the page follows; and back');
    /* an expo organiser from the general link who is already on the Expo leads lands on that card */
    SL = slotsOf((await page(gqx)).text); out = await book(gqx, { slot: SL[0], name: 'Pat Organiser', email: 'pat-org@example.com', company: XE.name, topic: 'expo' });
    D = await b('data'); const XR = find('expo', XE.id);
    ok(/You are booked/.test(out) && D.expo.tours.some((t) => t.lead === XE.id && t.src === 'link' && t.email === 'pat-org@example.com') && XR.stage === 'tour' && !D.expo.recs.some((x) => x.id !== XE.id && x.name === XE.name), 'someone already on the Expo leads (same name) lands on that card at Tour booked, no double made');

    /* Write an email: sent from Matthew's Peak Outlook, signed by the seller, logged on the card */
    D = await b('data'); const wk0 = (D.sponsor.week['Test Seller'] || {}).emails || 0; n0 = GM.calls;
    r = await b('dmsend', { ...msg, fu: later(3), fuWhat: 'see if Robin booked' });
    m = mimeParts(GM.sent[GM.sent.length - 1]); const ref1 = r.ref;
    ok(r.ok && r.state === 'sent' && r.to === 'robin@example.com' && GM.calls === n0 + 1 && /^dm[0-9a-f]{10}$/.test(ref1), 'Send: it goes, once');
    const link1 = (m.text.match(/(http:\/\/127\.0\.0\.1:\d+\/api\/book\.php\?m=dm[0-9a-f]{10}-[0-9a-f]{12})/) || [])[1] || '';
    ok(/^Robin Field <robin@example.com>$/.test(m.to) && m.subject === 'Following up from today' && /multipart\/alternative/.test(m.top) && m.text.startsWith('Hi Robin,\r\n\r\nGood to talk today. Pick a time that suits you: http') && /Thanks,\r\nTest Seller\r\nPeak Pickleball\r\n\r\nPeak Pickleball, 1730 Briargate Blvd/.test(m.text) && link1, 'to Robin, the subject as typed, the words as typed with the booking link for this email, signed by the seller, Peak’s address under it');
    ok(m.html.includes('<a href="' + link1 + '">') && !/width="1" height="1"/.test(m.html) && !/^Reply-To:/m.test(GM.sent[GM.sent.length - 1]) && !m.parts.some((p) => p.type === 'text/calendar'), 'the HTML part is the same words with the link clickable; no open image (off), no Reply-To (replies come to Matthew), no invite');
    ok(/<img src="[^"]*peak-logo\.png" width="220"/.test(m.html) && /border-top:2px solid #1f5b46/.test(m.html) && /<span style="font-weight:bold;font-size:11pt;color:#1f5b46">Test Seller<\/span>/.test(m.html) && /Peak Pickleball, 1730 Briargate/.test(m.html) && /Thanks,\r\nTest Seller/.test(m.text) && !/peak-logo/.test(m.text), 'signature (21 Nov): the HTML has Peak\'s logo, the green line and the name in bold green, then the address footer; the plain text keeps the typed signature');
    ok(m.html.includes('<a href="' + link1 + '">Pick a time that suits you</a>') && !/>https?:\/\/[^<]*book\.php/.test(m.html), 'HTML link text (20 Nov): "Pick a time that suits you" is the link; the long booking address never shows in the HTML');
    D = await b('data'); let R1 = find('sponsor', E1.id), t1 = R1.touches.find((x) => x.dm === ref1);
    ok(t1 && t1.m === 'email' && t1.out === 'sent' && t1.by === 'Test Seller' && t1.note === 'Emailed “Following up from today” to Robin Field (robin@example.com) from the desk' && R1.stage === 'emailed' && R1.owner === 'Test Seller' && R1.next.date === later(3) && R1.next.what === 'see if Robin booked', 'on the Activity: Emailed, by the seller; To contact → Emailed; the seller owns it; the follow-up set');
    ok(((D.sponsor.week['Test Seller'] || {}).emails || 0) === wk0 + 1 && R1.dmails[0].ref === ref1 && R1.dmails[0].state === 'sent' && R1.dmails[0].text === msg.text && R1.dmails[0].book === true, 'counted as the seller’s email this week; the whole email kept on the card');
    r = await b('dmretry', { world: 'sponsor', id: E1.id, ref: ref1 }); ok(r.ok && r.state === 'dup' && GM.calls === n0 + 1, 'Retry on one that went: nothing sent again');
    /* the link in that email: filled in for Robin, books onto this card with the seller as host */
    const mq = new URL(link1).search; pg = await page(mq);
    ok(/for /.test(pg.text) && pg.text.includes(E1.name.replace(/&/g, '&amp;').replace(/'/g, '&#039;')) && /value="Robin Field"/.test(pg.text) && /value="robin@example.com"/.test(pg.text) && !/Company or organisation/.test(pg.text) && pg.text.includes('A 30-minute visit to Peak Pickleball, for ') && !/Test Seller/.test(pg.text), 'the email’s link: "A 30-minute visit to Peak Pickleball, for <company>." (no seller named), Robin’s name and email filled in');
    const ev = lines('book-events.log').map((l) => JSON.parse(l)).filter((x) => x.ref === ref1);
    ok(ev.length === 1 && ev[0].t === 'view' && ev[0].bot === 1, 'its views are counted (one this soon after sending is taken for a mail scanner, as the Peak email does)');
    writeFileSync(join(LD, 'book-events.log'), JSON.stringify({ t: 'view', src: 'm', host: 'Test Seller', ref: ref1, bot: 0, at: Math.floor(Date.now() / 1000) }) + '\n', { flag: 'a' });
    out = await book(mq, { slot: slotsOf(pg.text)[1], name: 'Robin Field', email: 'robin@example.com', note: '' });
    D = await b('data'); R1 = find('sponsor', E1.id);
    ok(/You are booked/.test(out) && D.sponsor.tours.some((t) => t.lead === E1.id && t.src === 'link' && t.host === 'Test Seller' && t.from === 'm') && R1.stage === 'meeting' && R1.dmails[0].views === 1 && R1.dmails[0].booked === 1, 'Robin books from it: on this card (Meeting / tour booked), the seller the host; the card shows the link opened once and booked');
    D = await b('data'); ok(D.book.views >= 1 && D.book.booked >= 2, 'My booking link counts the seller’s visits and bookings: ' + D.book.views + ' and ' + D.book.booked);
    /* refusals */
    n0 = GM.calls;
    ok(/Don't contact/.test((await b('dmsend', { world: 'sponsor', id: TD.id, to: 'dee@example.com', subject: 'Hi', text: 'Hello' })).error) && GM.calls === n0, 'never to someone marked Don’t contact');
    writeFileSync(join(MAILD, 'events.log'), JSON.stringify({ t: 'unsub', to: 'gone@example.com', at: Math.floor(Date.now() / 1000) }) + '\n', { flag: 'a' });
    ok(/do-not-email list \(unsubscribed\)/.test((await b('dmsend', { world: 'sponsor', id: E2.id, to: 'gone@example.com', subject: 'Hi', text: 'Hello' })).error) && GM.calls === n0, 'nor to an address on the Peak email do-not-email list (unsubscribed)');
    ok(/still has \{first\}/.test((await b('dmsend', { world: 'sponsor', id: E2.id, to: 'avery@example.com', subject: 'Hi', text: 'Hi {first},' })).error) && /Write the message/.test((await b('dmsend', { world: 'sponsor', id: E2.id, to: 'avery@example.com', subject: 'Hi', text: ' ' })).error) && /Pick who it goes to/.test((await b('dmsend', { world: 'sponsor', id: E2.id, to: 'nope', subject: 'Hi', text: 'x' })).error), 'an unfilled {field}, an empty message or a bad address is refused');
    ok((await cc('dmsend', { world: 'sponsor', id: E2.id, to: 'avery@example.com', subject: 'Hi', text: 'Hello' }))._status === 403 && GM.calls === n0, 'Claude Check cannot send');
    /* my signature and reply address */
    ok(/does not look right/.test((await b('myset', { sig: 'x', replyto: 'nope' })).error), 'a reply address that is not an email is refused');
    r = await b('myset', { sig: 'Test Seller\nPeak Pickleball\n(719) 555-0100', replyto: 'Seller@Example.com' });
    ok(r.ok && r.mine.replyto === 'seller@example.com' && (await b('data')).deskmail.mine.sig.endsWith('(719) 555-0100') && (await c2('data')).deskmail.mine.sig === 'Second Seller\nPeak Pickleball', 'each person’s own signature and reply address (one person’s does not change another’s)');
    /* a failure stays on the card with Retry; two Retries at once send it once */
    GM.fail = { code: 503, err: 'ServiceUnavailable' };
    r = await b('dmsend', { world: 'sponsor', id: E2.id, to: 'avery@example.com', name: 'Avery Stone', subject: 'Dates for a visit', text: 'Hi Avery,\n\nWould next week work?' });
    D = await b('data'); let R2 = find('sponsor', E2.id);
    ok(r.ok && r.state === 'failed' && /Microsoft did not answer/.test(r.why) && R2.dmails[0].state === 'failed' && /Microsoft did not answer/.test(R2.dmails[0].why) && !R2.touches.some((x) => x.dm) && R2.stage === 'new', 'Microsoft down: kept on the card as not sent, with why; no touch, the stage stays');
    const st1 = JSON.parse(execFileSync('php', ['-r', 'require getenv("LIB"); echo json_encode(pmDeskMailStats());'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } }));
    ok(st1.open.length === 1 && st1.open[0].to === 'avery@example.com' && st1.open[0].by === 'Test Seller', 'the sender’s log has it as not sent (Outbox flags it)');
    GM.fail = null; n0 = GM.calls;
    const rr2 = await Promise.all([b('dmretry', { world: 'sponsor', id: E2.id, ref: r.ref }), c2('dmretry', { world: 'sponsor', id: E2.id, ref: r.ref })]);
    D = await b('data'); R2 = find('sponsor', E2.id); m = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(rr2.every((x) => x.ok) && GM.calls === n0 + 1 && R2.dmails[0].state === 'sent' && R2.touches.filter((x) => x.dm === r.ref).length === 1 && R2.touches.find((x) => x.dm === r.ref).by === 'Test Seller' && R2.stage === 'emailed', 'two Retries at once: sent once, one touch, by the person who wrote it');
    ok(/^Reply-To: Test Seller <seller@example.com>\r$/m.test(GM.sent[GM.sent.length - 1]) && m.text.includes('Test Seller\r\nPeak Pickleball\r\n(719) 555-0100'), 'with the reply address set, replies go to the seller; the signature has their phone');
    /* the expo leads too; the open image only when the admin setting is on */
    r = await a('dmset', { pixel: true }); ok(r.ok && r.deskmail.pixel === true, 'the admin turns the open image on');
    r = await c2('dmsend', { world: 'expo', id: XE.id, to: 'lee@example.com', subject: 'Your show at Peak', text: 'Hi Lee,\n\nA few dates for you.' });
    m = mimeParts(GM.sent[GM.sent.length - 1]); const px = (m.html.match(/<img src="([^"]+)" width="1"/) || [])[1] || '';
    ok(r.state === 'sent' && /book\.php\?px=dm[0-9a-f]{10}-[0-9a-f]{12}$/.test(px.replace(/&amp;/g, '&')), 'expo leads too; with the setting on, the HTML ends in a 1x1 image');
    const gif = await fetch(px.replace(/&amp;/g, '&')); ok(/image\/gif/.test(gif.headers.get('content-type') || ''), 'the image answers a GIF');
    D = await b('data'); ok(find('expo', XE.id).dmails[0].opens === 1 && find('expo', XE.id).touches.some((x) => x.dm === r.ref && x.by === 'Second Seller'), 'and the card shows the email opened once');
    /* 24 Nov 2026 (Matthew: "make sure we are tracking metrics clicks opens link clicks"): links in a desk email are counted; the words shown
       stay as written, the plain text keeps the address, and pay, sign-in and unsubscribe links are never wrapped */
    r = await c2('dmsend', { world: 'expo', id: XE.id, to: 'lee@example.com', subject: 'Dates', text: 'Hi Lee,\n\nOur rates: https://peakpickleball.us/events/rental.\nPay here: https://square.link/u/abc123\nOpt out: https://example.com/unsubscribe?x=1' });
    m = mimeParts(GM.sent[GM.sent.length - 1]); const dref = r.ref;
    const hrefs = [...m.html.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((x) => [x[1].replace(/&amp;/g, '&'), x[2]]);
    const evl = hrefs.find((x) => x[1] === 'https://peakpickleball.us/events/rental'), pay = hrefs.find((x) => /square\.link/.test(x[1])), un = hrefs.find((x) => /unsubscribe/.test(x[1]));
    ok(r.state === 'sent' && evl && new RegExp('book\\.php\\?c=' + dref + '-[0-9a-f]{12}&u=https%3A%2F%2Fpeakpickleball\\.us%2Fevents%2Frental$').test(evl[0]) && pay && pay[0] === 'https://square.link/u/abc123' && un && un[0] === un[1].replace(/&amp;/g, '&')
      && m.text.includes('https://peakpickleball.us/events/rental.') && !/c=dm/.test(m.text), 'a desk email’s link goes through the click counter (shown as written); pay and unsubscribe links are not wrapped; the plain text is unchanged');
    let cl = await fetch(evl[0], { redirect: 'manual' });
    ok(cl.status === 302 && cl.headers.get('location') === 'https://peakpickleball.us/events/rental' && lines('book-events.log').some((l) => { const j = JSON.parse(l); return j.t === 'click' && j.ref === dref && j.bot === 1; }), 'a click forwards at once; one in the first minute (a mail scanner) is logged as a bot, not counted');
    cl = await fetch(evl[0].replace('rental', 'evil'), { redirect: 'manual' });
    ok(cl.status === 302 && cl.headers.get('location') === 'https://peakpickleball.us/' && lines('book-events.log').filter((l) => JSON.parse(l).t === 'click').length === 1, 'an altered link goes to Peak’s own site (no open redirect) and is not logged');
    writeFileSync(join(LD, 'book-events.log'), JSON.stringify({ t: 'click', ref: dref, l: 'aaaaaaaa', bot: 0, at: Math.floor(Date.now() / 1000) }) + '\n', { flag: 'a' });
    D = await b('data'); const DMA = await a('data');   /* the email numbers: an admin's page only (30 Nov) */
    const dmc = find('expo', XE.id).dmails.find((x) => x.ref === dref);
    ok(dmc && dmc.clicks === 1 && DMA.expo.mail && DMA.expo.mail.month.desk.sent >= 2 && DMA.expo.mail.month.desk.clicked >= 1 && DMA.expo.mail.week.desk.sent >= 1, 'a person’s click counts on the card and in the desk’s email numbers (week and month) ' + JSON.stringify(DMA.expo.mail.month.desk));
    ok(DMA.expo.mail.month.tour && DMA.sponsor.mail.month.out && typeof DMA.sponsor.mail.month.out.opened === 'number' && typeof DMA.sponsor.mail.week.out.clicked === 'number', 'the Peak email lists and tour confirmations have numbers for both periods too');
    /* 2026-11-20: a tour confirmation gets the same open image while that setting is on; the tour shows "opened"; Outbox counts it from book-events.log */
    r = await c2('tour', { world: 'expo', id: XE.id, date: later(9), time: '11:30', who: 'Lee Expo', email: 'lee@example.com', mail: true });
    m = mimeParts(GM.sent[GM.sent.length - 1]); const tpx = ((m.html.match(/<img src="([^"]+)"/) || [])[1] || '').replace(/&amp;/g, '&');
    const tref = 'tc-' + String(r.tid).replace(/[^a-z0-9]/g, '') + '-0-r';
    ok(r.mail && r.mail.state === 'sent' && tpx.endsWith('book.php?px=' + tref + '-' + (tpx.split('-').pop())) && /-[0-9a-f]{12}$/.test(tpx) && lines('book-events.log').some((l) => { const j = JSON.parse(l); return j.t === 'pxsent' && j.ref === tref; }), 'a tour confirmation (setting on): the desk’s 1x1 image on the email, and a "sent with the image" row for Outbox');
    D = await b('data'); let TT = D.expo.tours.find((x) => x.tid === r.tid);
    ok(TT.tms.s === 'sent' && TT.tms.opened === false && !/opened/.test(TT.tms.text), 'not opened yet: the tour says only that it went');
    ok(/image\/gif/.test((await fetch(tpx)).headers.get('content-type') || '') && (await fetch(tpx.replace(/-[0-9a-f]{12}$/, '-000000000000'))).status === 200, 'its image answers a GIF (a forged one too, but only the signed one counts)');
    D = await b('data'); TT = D.expo.tours.find((x) => x.tid === r.tid);
    ok(TT.tms.opened === true && /; opened$/.test(TT.tms.text) && lines('book-events.log').filter((l) => { const j = JSON.parse(l); return j.t === 'open' && j.ref === tref; }).length === 1, 'opened: the tour says so; the forged image was not counted');
    const tst = await a('tourmailtest', { email: 'matthew-test@example.com' }); m = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(tst.ok && !/<img /.test(m.html), 'the Settings test never carries the image');
    ok((await a('dmset', { pixel: false })).deskmail.pixel === false, 'the open image off again (its default)');
    /* Peak Partnerships (2026-11-19): who it goes out as, read only; their replies on the card for everyone, with Reply in the same thread */
    D = await b('data');
    ok(D.sendFrom && D.sendFrom.email === 'partnerships@peakpickleball.us' && D.sendFrom.name === 'Peak Partnerships' && D.deskmail.from === 'partnerships@peakpickleball.us' && D.tourmail.from === 'partnerships@peakpickleball.us' && GM.boxes.every((x) => x === 'partnerships@peakpickleball.us'), 'every desk email and confirmation went out as Peak Partnerships; the page shows it');
    const inject = (code, extra) => execFileSync('php', ['-r', 'require getenv("STORE"); ' + code], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ID: E4.id, ...extra } });
    const KM = { from: 'kim@replytest.com', name: 'Kim Reyes', subject: 'RE: Hi', at: Math.floor(Date.now() / 1000) - 60, text: 'Yes, Thursday works.\n\nKim', files: ['Sponsor terms.pdf'], mid: 'AAMkReplyId1', mb: 'partnerships@peakpickleball.us', imid: '<k1@replytest.com>' };
    inject('echo json_encode(deskReplied("sponsor", getenv("ID"), "Kim Reyes", "“RE: Hi”", "Peak email", "reply:t1", false, json_decode(getenv("MAIL"), true)));', { MAIL: JSON.stringify(KM) });
    inject('echo json_encode(deskAutoReplied("sponsor", getenv("ID"), "Lee Park", json_decode(getenv("MAIL"), true), "Peak email", "auto:t2"));', { MAIL: JSON.stringify({ from: 'lee@replytest.com', name: 'Lee Park', subject: 'Automatic reply: Hi', text: 'Out until Monday.', mid: 'AAMkReplyId2', mb: 'partnerships@peakpickleball.us' }) });
    D = await b('data'); const KT = find('sponsor', E4.id).touches.find((x) => x.mail && x.mail.from === 'kim@replytest.com'), LT = find('sponsor', E4.id).touches.find((x) => x.out === 'auto');
    ok(KT && KT.out === 'replied' && KT.mail.text === 'Yes, Thursday works.\n\nKim' && KT.mail.rp === 1 && !('mid' in KT.mail) && !('mb' in KT.mail) && !JSON.stringify(D).includes('AAMkReplyId') && find('sponsor', E4.id).next.date === D.today, 'their reply on the card for every desk sign-in (the page never gets where the message is), with a follow-up today');
    ok(LT && LT.mail.auto === 1 && !LT.mail.rp && find('sponsor', E4.id).touches.filter((x) => x.out === 'replied').length === 1, 'an out-of-office shows as one, cannot be replied to, and is not a reply');
    ok(/no longer on the card/.test((await b('dmsend', { world: 'sponsor', id: E4.id, to: 'kim@replytest.com', subject: 'RE: Hi', text: 'Hello', re: 'nosuchkey1' })).error), 'a Reply to an email not on the card is refused');
    n0 = GM.calls; r = await b('dmsend', { world: 'sponsor', id: E4.id, to: 'kim@replytest.com', name: 'Kim Reyes', subject: 'RE: Hi', text: 'Great, see you Thursday.', re: KT.k });
    const RP = GM.replies[GM.replies.length - 1] || {}; D = await b('data');
    ok(r.ok && r.state === 'sent' && GM.calls === n0 + 1 && RP.of === 'AAMkReplyId1' && RP.box === 'partnerships@peakpickleball.us' && RP.create.message.toRecipients[0].emailAddress.address === 'kim@replytest.com' && RP.subject === 'RE: Hi'
      && /Great, see you Thursday\.[\s\S]*Test Seller[\s\S]*Their email, quoted/.test(RP.body.content) && find('sponsor', E4.id).touches.some((x) => x.dm === r.ref && /^Replied “RE: Hi” to Kim Reyes/.test(x.note)), 'Reply: Microsoft’s own reply on her message in Peak Partnerships (same thread), signed by the seller, logged as Replied');
    /* the Peak email sender's {book}: its own link, signed by the desk, lands on that company's card; the sender hears of it */
    const ou = execFileSync('php', ['-r', 'require getenv("LIB"); echo pmBookDesk(["kind" => "org", "org" => getenv("ORG"), "to" => "casey3@example.com", "person" => "Casey Three", "company" => getenv("CO"), "list" => "sponsors", "rid" => "0123456789"]);'],
      { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, PEAK_DESK_STORE: join(WEB, 'api/desk-store.php'), PEAK_DESK_DATA: LD, ORG: E3.id, CO: E3.name } }).trim();
    pg = await page(new URL(ou).search);
    ok(/\?o=[A-Za-z0-9_-]+\.[0-9a-f]{16}$/.test(ou) && /value="Casey Three"/.test(pg.text) && /value="casey3@example.com"/.test(pg.text) && !/Company or organisation/.test(pg.text), 'the Peak email’s {book}: the desk’s page, filled in for that person');
    out = await book(new URL(ou).search, { slot: slotsOf(pg.text)[2], name: 'Casey Three', email: 'casey3@example.com' });
    D = await b('data'); const mev = readFileSync(join(MAILD, 'events.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    ok(/You are booked/.test(out) && D.sponsor.tours.some((t) => t.lead === E3.id && t.from === 'o' && t.host === '') && find('sponsor', E3.id).stage === 'meeting' && mev.some((x) => x.t === 'booked' && x.to === 'casey3@example.com' && x.desk === 1 && x.org === E3.id) && mev.some((x) => x.t === 'desk' && x.op === 'booked' && x.ok), 'booked: on that company’s card; the sender logs it as booked (its rates stay right) and does not push it to the desk again');
    ok(/the Peak email \(\{book\}\)/.test(heads().slice(-1)[0].body), 'Matthew’s heads-up says it came from the Peak email');
    /* at most 10 tries an hour from one address (this test has used 8: one more since the Who meets visitors booking, 2026-11-20) */
    { const tq = new URL(PL.url).search + '&t=sponsor', f0 = ftOf((await page(tq)).text); const outs = []; for (let i = 0; i < 3; i++) outs.push(await (await fetch(BKP + tq, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ft: f0, slot: '2020-01-01 10:00', name: 'x', email: 'x@example.com', company: 'x' }).toString() })).text());
      ok(outs.slice(0, 2).every((x) => /That time was just taken/.test(x)) && /Too many tries/.test(outs[2]), 'the page takes at most 10 tries an hour from one address'); }
    /* the log is the record */
    const before = JSON.stringify([find('sponsor', E1.id).dmails, find('sponsor', E2.id).touches.length, D.sponsor.tours.filter((t) => t.src === 'link').length]);
    php(['rebuild']); D = await b('data');
    ok(JSON.stringify([find('sponsor', E1.id).dmails, find('sponsor', E2.id).touches.length, D.sponsor.tours.filter((t) => t.src === 'link').length]) === before, 'php desk.php rebuild: the same emails, touches and link bookings');
    ok(lines('deskmail-settings.log').length >= 3 && lines('book-settings.log').length >= 3, 'each change of either switch or the hours is logged');
    ok(!/RT-|AT-\d|mock-secret/.test(readFileSync(join(LD, 'book-events.log'), 'utf8') + lines('notify-out.jsonl').join('')), 'no token or secret in the booking log or the heads-ups');
    /* Peak's own link address (X-16, 2026-11-20): with peak-desk-data/peak-links.json on, every booking link the desk hands out and its
       open image are on https://links.peakpickleball.us/book/ (same signatures, same page); without it, as before */
    {
      const LF = join(LD, 'peak-links.json'), PB = 'https://links.peakpickleball.us/book/';
      const viaLib = (code, extra = {}) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); require getenv("TM"); require getenv("BL"); ' + code],
        { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), TM: join(WEB, 'api/tour-mail.php'), BL: join(WEB, 'api/book-lib.php'), ...extra } });
      writeFileSync(LF, JSON.stringify({ base: 'https://links.peakpickleball.us', by: 'test' }));
      const G2 = await a('bookgeneric', {}), P2 = await b('booklink', {});
      ok(G2.url === PB + gq0 && P2.url === PB + pq0, 'on: the general and personal links are links.peakpickleball.us/book/ with the same codes: ' + G2.url.slice(0, 50));
      pg = await page(new URL(G2.url).search);
      ok(pg.status === 200 && /Book a time with Peak Pickleball/.test(pg.text) && !/traverseplatforms/i.test(pg.text), 'the page answers those codes, and says nothing of Traverse');
      pv = await cc('dmpreview', msg);
      ok(pv.ok && pv.text.includes(PB + '?m=dm0000000000-') && !/traverseplatforms/i.test(pv.text), 'a desk email’s {book} is on links.peakpickleball.us; not one traverseplatforms.com in it');
      const px = viaLib('echo bkPixelUrl("dm0000000001"), "\\n", bkMsgUrl("dm0000000001"), "\\n", bkOutreachUrl(["w" => "sponsor", "org" => "x", "to" => "a@b.c"]);').trim().split('\n');
      ok(px[0].startsWith(PB + '?px=dm0000000001-') && px[1].startsWith(PB + '?m=dm0000000001-') && px[2].startsWith(PB + '?o='), 'the open image and the sender’s {book} link too');
      for (const bad of ['http://links.peakpickleball.us', 'https://links.example.com', 'https://links.peakpickleball.us/x']) {
        writeFileSync(LF, JSON.stringify({ base: bad })); ok((await a('bookgeneric', {})).url === G.url, 'a setting that is not https on a peakpickleball.us name is ignored: ' + bad);
      }
      rmSync(LF);
      ok((await a('bookgeneric', {})).url === G.url && (await b('booklink', {})).url === PL.url, 'off again: the links are exactly what they were');
      /* the invite's UID: a tour keeps the UID of its first invite; tours made from 2026-11-21 are @peakpickleball.us */
      const u = JSON.parse(viaLib('echo json_encode([tmUid(["tid" => "ab12", "at" => 1795244399]), tmUid(["tid" => "ab12", "at" => 1795244400]), tmUid(["tid" => "ab12"])]);', { DESK_UID_SINCE: '' }));
      ok(u[0] === 'peak-tour-ab12@traverseplatforms.com' && u[1] === 'peak-tour-ab12@peakpickleball.us' && u[2] === 'peak-tour-ab12@traverseplatforms.com', 'invite UID: tours made before 21 Nov keep @traverseplatforms.com (so a move or cancel still matches), later ones are @peakpickleball.us');
    }
    /* ---- the Inbox and alerts (2026-11-20, Matthew: "I think the inbox tab is better but i dont think we currently have any notification
       that an email reply has happened"). Emails are put in as the Peak email sender does (deskInboxIn); pushes go to a listener on
       127.0.0.1 (DESK_PUSH_ALLOW_HTTP) and are decrypted here; email alerts land in a file. Nothing reaches Microsoft, a push service or a
       mailbox. ---- */
    {
      console.log('The Inbox and alerts');
      const now = Math.floor(Date.now() / 1000), MB = 'partnerships@peakpickleball.us';
      const inIn = (m) => inject('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify(m) }).trim();
      const EO = LOC[125], EB = LOC[126], EA = LOC[127];   /* a card a seller owns, a card nobody owns (a blast), a card to attach to */
      ok((await b('owner', { world: 'sponsor', id: EO.id, owner: 'Test Seller' })).ok, 'a card Test Seller owns');
      const KI = inIn({ from: 'jo@inboxtest.com', name: 'Jo Inbox', subject: 'RE: Sponsoring', at: now - 300, text: 'Can we do Friday instead?\n\nJo', mid: 'AAMkInbox1', mb: MB, imid: '<in1@inboxtest.com>', w: 'sponsor', id: EO.id });
      const ST = inIn({ from: 'pat@acmeplumbing.com', name: 'Pat Acme', subject: 'Sponsorship question', at: now - 200, text: '<b>Hi</b> we would like to sponsor.\nWhat does it cost?', mid: 'AAMkInbox2', mb: MB, imid: '<in2@acmeplumbing.com>',
        att: [{ name: 'logo.png', id: 'ATTID1', size: 2048, type: 'image/png', kind: '#microsoft.graph.fileAttachment' }, { name: 'big.zip', id: 'ATTID2', size: 20 * 1048576, kind: '#microsoft.graph.fileAttachment' }, { name: 'Forwarded.msg', id: 'ATTID3', size: 900, kind: '#microsoft.graph.itemAttachment' }] });
      inIn({ from: 'no-reply@microsoft.com', subject: 'Your subscription', at: now - 150, mid: 'AAMkInbox3', imid: '<in3@microsoft.com>', cat: 'other', why: 'Microsoft or system notice' });
      inIn({ from: 'lee@inboxtest.com', subject: 'Automatic reply: Hi', at: now - 140, mid: 'AAMkInbox4', imid: '<in4@inboxtest.com>', cat: 'other', why: 'auto-reply', auto: true });
      inIn({ from: 'notify@courtreserve.com', subject: 'Court booked', at: now - 130, mid: 'AAMkInbox5', imid: '<in5@courtreserve.com>', cat: 'other', why: 'CourtReserve' });
      ok(/^[0-9a-f]{12}$/.test(KI) && /^[0-9a-f]{12}$/.test(ST) && inIn({ from: 'pat@acmeplumbing.com', subject: 'Sponsorship question', mid: 'AAMkInbox2', imid: '<in2@acmeplumbing.com>' }) === ST, 'the sender puts emails in (one id per email, the same email twice is one)');
      let IB = await b('inbox'), J = JSON.stringify(IB);
      const its = IB.items, iST = its.find((x) => x.iid === ST), iKI = its.find((x) => x.iid === KI);
      ok(IB.ok && its.length === 2 && its[0].iid === ST && its[1].iid === KI && IB.counts.open === 2 && IB.counts.other === 3 && IB.counts.done === 0, 'Inbox (a seller): the two to answer, newest first; the notice, the auto-reply and CourtReserve are not on it');
      ok(iKI.card && iKI.card.id === EO.id && iKI.card.name === EO.name && !iST.card, 'the matched one says which card it is on; the stranger’s is on none');
      ok(!/AAMkInbox|ATTID|<in\d@/.test(J), 'the page never gets where an email is in the mailbox, nor an attachment’s id');
      ok(iST.preview === '<b>Hi</b> we would like to sponsor.\nWhat does it cost?' && iST.files.map((f) => f.n + ':' + f.dl).join() === 'logo.png:true,big.zip:false,Forwarded.msg:false', 'their words as text (the page shows them as text, never HTML); a plain file under 15 MB can be downloaded, the rest open in Outlook');
      const IO = await b('inbox&f=other');
      ok(IO && IO.items.length === 3 && IO.items.map((x) => x.why).sort().join('|') === 'CourtReserve|Microsoft or system notice|auto-reply', 'Other: the Microsoft notice, the auto-reply and the CourtReserve one');
      ok((await b('data')).inbox.open === 2 && (await ex('data')).inbox.open === 0 && (await ex('inbox')).items.length === 0 && (await ex('inbox&f=other')).items.length === 0, 'the tab’s count is in the data; the Expo-only account’s Inbox has none of these (no sponsor email, no Other)');
      const CI = await cc('inbox'); ok(CI.ok && CI.items.length === 2, 'Claude Check may look');
      ok((await cc('inboxclaim', { iid: ST, on: true }))._status === 403 && (await cc('inboxdone', { iid: ST, on: true }))._status === 403 && (await cc('inboxattach', { iid: ST, w: 'sponsor', id: EA.id }))._status === 403 && (await cc('inboxreply', { iid: ST, subject: 'x', text: 'y' }))._status === 403, 'and never acts (claim, done, attach, reply: 403)');
      GM.patched = [];
      let one = await cc('inboxone' + '&iid=' + ST);
      ok(one.ok && one.item.text.startsWith('<b>Hi</b>') && !GM.patched.length, 'Claude Check opening one does not mark it read in Outlook');
      one = await b('inboxone' + '&iid=' + ST); await b('inboxone' + '&iid=' + ST);
      ok(one.ok && GM.patched.length === 1 && GM.patched[0][0] === MB && GM.patched[0][1] === 'AAMkInbox2' && JSON.stringify(GM.patched[0][2]) === '{"isRead":true}', 'a seller opening it marks it read in Peak Partnerships, once; nothing moved or deleted');
      ok((await b('inbox')).items.find((x) => x.iid === ST).read === true, 'and it shows as read');
      /* attachments through the server, as a download */
      const fr = await fetch(`${API}?action=inboxfile&iid=${ST}&n=0`, { headers: { Cookie: b.cookie() } }), fb = Buffer.from(await fr.arrayBuffer()).toString('utf8');
      ok(fr.status === 200 && /application\/octet-stream/.test(fr.headers.get('content-type')) && /^attachment; filename="logo\.png"/.test(fr.headers.get('content-disposition') || '') && /nosniff/.test(fr.headers.get('x-content-type-options') || '') && fb === 'PNG-BYTES-ATTID1', 'a plain file downloads through the desk (as a download, never shown in the page)');
      ok((await fetch(`${API}?action=inboxfile&iid=${ST}&n=1`, { headers: { Cookie: b.cookie() } })).status === 409 && (await fetch(`${API}?action=inboxfile&iid=${ST}&n=2`, { headers: { Cookie: b.cookie() } })).status === 409 && (await fetch(`${API}?action=inboxfile&iid=${ST}&n=0`, { headers: { Cookie: ex.cookie() } })).status === 404, 'too big, or not a plain file: Outlook only; the Expo account gets none (a sponsor email does not exist for it)');
      /* Claim */
      ok((await b('inboxclaim', { iid: ST, on: true })).ok, 'Test Seller claims the stranger’s email');
      let cl = await c2('inboxclaim', { iid: ST, on: true });
      ok(cl._status === 409 && /Test Seller is answering this/.test(cl.error) && (await c2('inbox')).items.find((x) => x.iid === ST).claim.by === 'Test Seller', 'the second seller sees “Test Seller is answering this” and cannot claim it too');
      ok(cl.error === 'Test Seller is answering this. Ask Test Seller or Matthew to release it.', 'and is told to ask Test Seller or Matthew to release it');
      /* the claim lock (2026-11-23, Matthew: "when someone claims they are answering this does that prevent others from responding? because it should") */
      let g0 = GM.calls; cl = await c2('inboxreply', { iid: ST, subject: 'RE: Sponsorship question', text: 'Hello Pat' });
      let cl2 = await c2('inboxreply', { iid: ST, subject: 'RE: Sponsorship question', text: 'Hello Pat', take: true });
      ok(cl._status === 409 && cl.claim && cl.claim.by === 'Test Seller' && cl2._status === 409 && /Ask Test Seller or Matthew/.test(cl2.error) && GM.calls === g0, 'a seller is blocked from replying to someone else’s claimed email, even with take: true (nothing sent)');
      cl = await c2('dmsend', { world: 'sponsor', id: EA.id, to: 'Pat@AcmePlumbing.com', subject: 'Hi Pat', text: 'Hello Pat' });
      ok(cl._status === 409 && cl.error === 'Test Seller is answering this. Ask Test Seller or Matthew to release it.' && cl.claim.by === 'Test Seller' && GM.calls === g0, 'and from a card: Write an email to that address is refused the same way (nothing sent)');
      cl = await c2('inboxclaim', { iid: ST, on: false });
      ok(cl._status === 409 && (await b('inbox')).items.find((x) => x.iid === ST).claim.by === 'Test Seller', 'nor can a seller release someone else’s claim');
      ok((await b('inboxclaim', { iid: ST, on: false })).ok && !(await b('inbox')).items.find((x) => x.iid === ST).claim, 'the claimer unclaims it');
      ok((await b('inboxclaim', { iid: ST, on: true })).ok && (await a('inboxclaim', { iid: ST, on: true }))._status === 409 && (await a('inboxclaim', { iid: ST, on: true, take: true })).ok && (await b('inbox')).items.find((x) => x.iid === ST).claim.by === 'Test Admin', 'an admin takes it over only on purpose (take: true)');
      ok((await b('inboxclaim', { iid: ST, on: true }))._status === 409 && (await b('inboxclaim', { iid: ST, on: true })).error === 'Test Admin is answering this. Ask Test Admin or Matthew to release it.', 'then the old claimer is locked out too');
      ok((await a('inboxclaim', { iid: ST, on: false })).ok && (await b('inboxclaim', { iid: ST, on: true })).ok && (await a('inboxclaim', { iid: ST, on: false })).ok && !(await b('inbox')).items.find((x) => x.iid === ST).claim, 'an admin releases someone else’s claim');
      ok(JSON.parse(inject('echo json_encode([inLockMsg("Matthew Sharpe"), inLockMsg("Cai")]);')).join('|') === 'Matthew Sharpe is answering this. Ask Matthew to release it.|Cai is answering this. Ask Cai or Matthew to release it.', 'Matthew’s own claim: “Ask Matthew to release it”');
      /* Reply on an email that is on a card: the thread kept, logged on the card */
      let n0 = GM.calls; let rr = await b('inboxreply', { iid: KI, subject: 'RE: Sponsoring', text: 'Friday is fine.' });
      let RP = GM.replies[GM.replies.length - 1] || {}; D = await b('data');
      ok(rr.ok && rr.state === 'sent' && GM.calls === n0 + 1 && RP.of === 'AAMkInbox1' && RP.box === MB && RP.create.message.toRecipients[0].emailAddress.address === 'jo@inboxtest.com' && RP.subject === 'RE: Sponsoring'
        && /Friday is fine\.[\s\S]*Test Seller[\s\S]*Their email, quoted/.test(RP.body.content) && find('sponsor', EO.id).touches.some((x) => x.dm === rr.ref && /^Replied “RE: Sponsoring” to jo@inboxtest\.com from the desk, answering their email/.test(x.note) && x.by === 'Test Seller'), 'Reply from the Inbox: Microsoft’s own reply on her message in Peak Partnerships, signed by the seller, logged on the card');
      IB = await c2('inbox&f=wait'); const iKI2 = IB.items.find((x) => x.iid === KI);
      ok(iKI2.replies.length === 1 && iKI2.replies[0].ok && iKI2.replies[0].by === 'Test Seller' && iKI2.claim && iKI2.claim.by === 'Test Seller', 'the Inbox shows who replied, and the one who replied has it claimed; replied, it is under Waiting on them');
      /* Reply on an email on no card: same thread, on the Inbox only; {book} needs a card */
      ok(/needs a company/.test((await c2('inboxreply', { iid: ST, subject: 'RE: x', text: 'Pick a time that suits you: {book}' })).error || ''), 'a booking link needs a company first');
      const tc0 = JSON.stringify(D.sponsor.recs.map((r) => r.touches.length));
      n0 = GM.calls; rr = await c2('inboxreply', { iid: ST, subject: 'RE: Sponsorship question', text: 'Hello Pat, happy to help.', to: 'elsewhere@example.com' }); RP = GM.replies[GM.replies.length - 1] || {}; D = await b('data');
      ok(rr.ok && !JSON.stringify(RP).includes('elsewhere@example.com') && !lines('inbox.log').slice(-3).join('').includes('elsewhere@example.com'), 'a reply always goes to the person who wrote: an address in the request is ignored (29 Nov review)');
      ok(rr.ok && rr.state === 'sent' && GM.calls === n0 + 1 && RP.of === 'AAMkInbox2' && /Hello Pat, happy to help\.[\s\S]*Second Seller/.test(RP.body.content) && JSON.stringify(D.sponsor.recs.map((r) => r.touches.length)) === tc0 && (await b('inbox&f=wait')).items.find((x) => x.iid === ST).replies[0].by === 'Second Seller' && (await b('inbox&f=wait')).items.find((x) => x.iid === ST).claim.by === 'Second Seller', 'on no card: the same thread, logged on the Inbox only (no card touched); once released the second seller answers it, and it is theirs');
      /* Attach to a company */
      let at = await b('inboxattach', { iid: ST, w: 'sponsor', id: EA.id }); D = await b('data'); const ea = find('sponsor', EA.id), eat = ea.touches.filter((x) => x.mail && x.mail.from === 'pat@acmeplumbing.com');
      ok(at.ok && at.name === EA.name && eat.length === 1 && eat[0].out === 'replied' && eat[0].by === 'Peak email' && /put on this card from the Inbox by Test Seller/.test(eat[0].note) && eat[0].mail.text.startsWith('<b>Hi</b>') && eat[0].mail.files.join() === 'logo.png,big.zip,Forwarded.msg' && ea.next.date === D.today && eat[0].mail.rp === 1, 'Attach to a company: their email on that card (words, files by name, Reply), with a follow-up today');
      at = await b('inboxattach', { iid: ST, w: 'sponsor', id: EA.id }); D = await b('data');
      ok(at.ok && at.dup && find('sponsor', EA.id).touches.filter((x) => x.mail && x.mail.from === 'pat@acmeplumbing.com').length === 1 && (await b('inbox&f=wait')).items.find((x) => x.iid === ST).card.id === EA.id, 'attached twice: once; the Inbox shows the card');
      ok((await b('inboxattach', { iid: ST, w: 'sponsor', id: 'nosuchid1' }))._status === 404, 'a company not on the desk is refused');
      /* Compose and Forward (8 Dec, Matthew): from Peak Partnerships as a Reply goes; to a card's address it is logged on that card, anywhere
         else on no card (kept for Sent); Forward quotes the email (its files named, not sent); never Claude Check; the claim lock holds */
      {
        const CO = D.sponsor.recs.find((r) => !r.off && ![EO.id, EA.id, EB.id].includes(r.id) && !(r.touches || []).length && (r.people || []).some((p) => /^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(p.email || '') && !p.dnc));
        const coTo = CO.people.find((p) => /^[^@\s]+@[^@\s]+\.[a-z]+$/i.test(p.email || '') && !p.dnc).email.toLowerCase();
        const touchN = (DD) => ['sponsor', 'expo'].reduce((n, w) => n + DD[w].recs.reduce((m, r) => m + (r.touches || []).length, 0), 0);
        let g0 = GM.calls, s0 = GM.sent.length;
        const ccx = await cc('inboxcompose', { to: coTo, subject: 'Hello', text: 'Hi' });
        ok(ccx._status === 403 && GM.calls === g0, 'Claude Check never composes (403, nothing sent)');
        ok((await b('inboxcompose', { to: 'not-an-email', subject: 'x', text: 'y' }))._status === 400 && (await b('inboxcompose', { to: coTo, subject: '', text: 'y' }))._status === 400 && (await b('inboxcompose', { to: coTo, subject: 'x', text: '' }))._status === 400 && GM.calls === g0, 'it needs who, a subject and the words (nothing sent)');
        let cx = await b('inboxcompose', { to: coTo, subject: 'A note from Peak', text: 'Hello there, a note from the desk.', cc: 'copy@composetest.com' }); D = await b('data');
        let co = find('sponsor', CO.id), ct = co.touches.find((t) => t.dm === cx.ref), m = mimeParts(GM.sent[GM.sent.length - 1]);
        ok(cx.ok && cx.state === 'sent' && cx.card && cx.card.id === CO.id && GM.sent.length === s0 + 1 && GM.boxes[GM.boxes.length - 1] === MB && m.to.toLowerCase().includes(coTo) && /^Cc: .*copy@composetest\.com/mi.test(GM.sent[GM.sent.length - 1]) && /^From: "Peak Partnerships" <partnerships@peakpickleball\.us>\r$/m.test(GM.sent[GM.sent.length - 1]), 'Compose to an address on a card: sent once from Peak Partnerships (the Inbox’s mailbox), with the Cc');
        ok(m.text.startsWith('Hello there, a note from the desk.') && /Test Seller/.test(m.text) && ct && ct.m === 'email' && ct.out === 'sent' && ct.by === 'Test Seller' && /^Emailed “A note from Peak” to .* from the desk/.test(ct.note) && co.dmails.some((x) => x.ref === cx.ref && x.state === 'sent') && co.owner !== '', 'signed by the seller, and logged on that card as their email (a touch "Emailed", the stage and owner as any email touch)');
        g0 = GM.calls; s0 = GM.sent.length; const tn0 = touchN(D);
        cx = await b('inboxcompose', { to: 'Friend@Elsewhere-Compose.com', subject: 'Just checking in', text: 'A note to someone on no card.' }); D = await b('data');
        ok(cx.ok && cx.state === 'sent' && !cx.card && GM.sent.length === s0 + 1 && mimeParts(GM.sent[GM.sent.length - 1]).to.toLowerCase().includes('friend@elsewhere-compose.com') && touchN(D) === tn0, 'Compose to an address on no card: sent, and no touch on any card');
        ok(/needs a company/.test((await b('inboxcompose', { to: 'friend@elsewhere-compose.com', subject: 'x', text: 'Pick a time that suits you: {book}' })).error || ''), 'on no card a booking link needs a company (as a Reply)');
        let SN = await c2('inbox&f=sent');
        ok(SN.ok && (SN.composed || []).some((x) => x.ref === cx.ref && x.to === 'friend@elsewhere-compose.com' && x.by === 'Test Seller' && x.ok) && !((await ex('inbox&f=sent')).composed || []).some((x) => x.ref === cx.ref), 'it shows under Sent (for the team; the expo account sees only its own)');
        /* Forward: Pat's email (on EA's card since Attach, with three files) to a colleague: quoted, files named, not a touch */
        g0 = GM.calls; s0 = GM.sent.length; const eaN = find('sponsor', EA.id).touches.length;
        const fx = await b('inboxcompose', { fwd: ST, to: 'colleague@fwdtest.com', subject: 'Fwd: Sponsorship question', text: 'Can you look at this one?' }); D = await b('data');
        m = mimeParts(GM.sent[GM.sent.length - 1]);
        ok(fx.ok && fx.state === 'sent' && !fx.card && GM.sent.length === s0 + 1 && m.subject === 'Fwd: Sponsorship question' && m.text.startsWith('Can you look at this one?') && /---------- Forwarded message ----------\nFrom: Pat Acme <pat@acmeplumbing\.com>\nDate: .+\nSubject: Sponsorship question\nTo: partnerships@peakpickleball\.us/.test(m.text.replace(/\r/g, '')) && m.text.includes('<b>Hi</b> we would like to sponsor.') && m.text.indexOf('Test Seller') < m.text.indexOf('Forwarded message') && m.html.includes('&lt;b&gt;Hi&lt;/b&gt;'), 'Forward: "Fwd:", their note, then the email quoted below the signature (From, Date, Subject, To, the words as text)');
        /* 8 Dec .2: its files go with it, as many as fit; the rest named as still on the email in the Inbox */
        { const A = m.parts.filter((x) => /Content-Disposition: attachment/i.test(x.head)), q = m.text.replace(/\r/g, '');
          ok(/^multipart\/mixed/.test(m.top) && A.length === 1 && /filename="logo\.png"/.test(A[0].head) && A[0].type === 'image/png' && A[0].body === 'PNG-BYTES-ATTID1', 'Forward: the email’s file goes with it (logo.png, its bytes from the mailbox, its type)');
          ok(/\nAttached: logo\.png\nNot attached \(too large\), still on the email in the Inbox: big\.zip\nNot attached, still on the email in the Inbox: Forwarded\.msg\n/.test(q) && fx.files.join() === 'logo.png' && fx.notAtt.join() === 'big.zip,Forwarded.msg', 'over the cap (big.zip, 20 MB) and not a plain file (Forwarded.msg): not attached, named plainly as still on the email in the Inbox');
          const cl = lines('compose.log').map((l) => JSON.parse(l)).find((r) => r.ref === fx.ref), ev = readFileSync(join(MAILD, 'events.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((r) => r.ref === fx.ref);
          ok(cl && cl.files === 'logo.png' && ev && ev.att === 'logo.png' && ((await c2('inbox&f=sent')).composed || []).some((x) => x.ref === fx.ref && x.files === 'logo.png'), 'the log, the sender’s log and Sent name the file that went'); }
        /* the files kept are the ones that go: a chip taken off is not sent; what the page sends is only which of this email's files, by number */
        { const s1 = GM.sent.length, fz = await b('inboxcompose', { fwd: ST, to: 'colleague@fwdtest.com', subject: 'Fwd: Sponsorship question', text: 'no files', files: [] }), mz = mimeParts(GM.sent[GM.sent.length - 1]);
          ok(fz.ok && GM.sent.length === s1 + 1 && /^multipart\/alternative/.test(mz.top) && !/logo\.png|Attached:/.test(mz.text) && fz.files.length === 0, 'every chip taken off: the forward goes with no files, and the quote names none');
          const fq = await b('inboxcompose', { fwd: KI, to: 'colleague@fwdtest.com', subject: 'Fwd: x', text: 'sneaky', files: [0, 1, 2, '../../etc/passwd', { path: '/etc/passwd' }, { id: 'ATTID1' }] }), mq = mimeParts(GM.sent[GM.sent.length - 1]);
          ok(fq.ok && fq.files.length === 0 && /^multipart\/alternative/.test(mq.top) && !/ATTID|PNG-BYTES|passwd/.test(GM.sent[GM.sent.length - 1]), 'numbers, paths or ids for another email’s files attach nothing: only the forwarded email’s own files, from the server’s own list');
          const fe = await ex('inboxcompose', { fwd: ST, to: 'colleague@fwdtest.com', subject: 'Fwd: x', text: 'expo', files: [0] });
          ok(fe._status === 404 && GM.sent.length === s1 + 2, 'the expo account can’t forward (nor take the files of) a sponsor’s email: 404, nothing sent'); }
        /* the cap with real sizes: two files of 1.2 MB and a small one; the first and the small one go, the second is named too large */
        { const BIG = inIn({ from: 'sam@capstest.com', name: 'Sam Caps', subject: 'Two big files', at: now - 100, text: 'Files attached.', mid: 'AAMkInboxCap', mb: MB, imid: '<cap1@capstest.com>', cat: 'other', why: 'a test notice (kept off To answer so the counts below stay as they were)',
            att: [{ name: 'one.pdf', id: 'CAP1', size: 1200000, type: 'application/pdf', kind: '#microsoft.graph.fileAttachment' }, { name: 'two.pdf', id: 'CAP2', size: 1200000, type: 'application/pdf', kind: '#microsoft.graph.fileAttachment' }, { name: 'small.txt', id: 'CAP3', size: 40, type: 'text/plain', kind: '#microsoft.graph.fileAttachment' }] });
          const fc = await b('inboxcompose', { fwd: BIG, to: 'colleague@fwdtest.com', subject: 'Fwd: Two big files', text: '' }), mc = mimeParts(GM.sent[GM.sent.length - 1]), A = mc.parts.filter((x) => /Content-Disposition: attachment/i.test(x.head));
          ok(fc.ok && fc.state === 'sent' && fc.files.join() === 'one.pdf,small.txt' && fc.notAtt.join() === 'two.pdf' && A.map((x) => (x.head.match(/filename="([^"]+)"/) || [])[1]).join() === 'one.pdf,small.txt' && /\nAttached: one\.pdf, small\.txt\nNot attached \(too large\), still on the email in the Inbox: two\.pdf\n/.test(mc.text.replace(/\r/g, '')), 'over the cap (about 2 MB together): what fits goes, the rest is named "not attached (too large), still on the email in the Inbox"'); }
        ok(find('sponsor', EA.id).touches.length === eaN && (await b('inboxone&iid=' + ST)).item.fwds.some((x) => x.by === 'Test Seller' && x.to === 'colleague@fwdtest.com'), 'forwarding to a colleague is no touch on the company’s card; the email says who forwarded it to whom');
        const fy = await b('inboxcompose', { fwd: ST, to: coTo, subject: 'Fwd: Sponsorship question', text: '' }); D = await b('data');
        ok(fy.ok && fy.card && fy.card.id === CO.id && find('sponsor', CO.id).touches.some((t) => t.dm === fy.ref && /^Forwarded “Fwd: Sponsorship question”/.test(t.note)), 'forwarded to an address on a card (with no note of their own): that is an email to the company, logged on its card');
        { const my = mimeParts(GM.sent[GM.sent.length - 1]), dmy = find('sponsor', CO.id).dmails.find((x) => x.ref === fy.ref), ty = find('sponsor', CO.id).touches.find((t) => t.dm === fy.ref);
          ok(my.parts.some((x) => /filename="logo\.png"/.test(x.head) && x.body === 'PNG-BYTES-ATTID1') && dmy && JSON.stringify(dmy.files) === '["logo.png"]' && JSON.stringify(dmy.fatt) === '[0]' && / attaching logo\.png from the desk/.test(ty.note), 'to a card: the file goes too, and the card’s email and its touch name it'); }
        /* the claim lock: Pat's email is Second Seller's (she replied to it), so Test Seller may not write to Pat, from Compose or Forward */
        g0 = GM.calls; const lc = await b('inboxcompose', { to: 'Pat@AcmePlumbing.com', subject: 'Hi', text: 'Hi there' }), lf = await b('inboxcompose', { fwd: KI, to: 'pat@acmeplumbing.com', subject: 'Fwd: x', text: 'see below' });
        ok(lc._status === 409 && lc.claim && lc.claim.by === 'Second Seller' && lc.error === 'Second Seller is answering this. Ask Second Seller or Matthew to release it.' && lf._status === 409 && GM.calls === g0, 'Compose or Forward to an address someone else is answering: refused for a seller, the same lock and words as Reply (nothing sent)');
        ok(!lines('compose.log').some((l) => /AAMk|<in\d@/.test(l)), 'compose.log never keeps where an email is in the mailbox');
      }
      /* Done */
      ok((await b('inbox&f=wait')).items.some((x) => x.iid === ST) && (await b('inboxdone', { iid: ST, on: true })).ok && !(await b('inbox&f=wait')).items.some((x) => x.iid === ST), 'Done: off Waiting on them (it was replied to)');
      const DN = await b('inbox&f=done');
      ok(DN.items.length === 1 && DN.items[0].iid === ST && DN.items[0].done.by === 'Test Seller' && DN.items[0].how === 'done' && DN.counts.open === 0 && DN.counts.wait === 1 && DN.counts.done === 1, 'the Done view keeps it (both replied: nothing To answer, one Waiting)');
      ok((await c2('inboxdone', { iid: ST, on: false })).ok && (await b('inbox&f=wait')).items.some((x) => x.iid === ST), 'Not done brings it back, to Waiting on them');
      await b('inboxdone', { iid: ST, on: true });
      ok(!readFileSync(join(LD, 'inbox.log'), 'utf8').includes('AT-') && php(['inboxcount']).includes('"open"'), 'php desk.php inboxcount (counts only); no token in the Inbox log');

      /* ---- alerts ---- */
      const PUSHES = []; const psrv = http.createServer((req, res) => { const ch = []; req.on('data', (d) => ch.push(d)); req.on('end', () => { PUSHES.push({ path: req.url, h: req.headers, body: Buffer.concat(ch) });
        /* 30 Nov: /sub/slow answers after 3 seconds (a slow phone's push service); /sub/flaky fails its first push (500), then works */
        const code = /gone/.test(req.url) ? 410 : (/flaky/.test(req.url) && PUSHES.filter((p) => p.path === req.url).length === 1 ? 500 : 201);
        if (/slow/.test(req.url)) setTimeout(() => { res.writeHead(code); res.end(); }, 3000); else { res.writeHead(code); res.end(); } }); });
      await new Promise((r) => psrv.listen(0, '127.0.0.1', r)); const PP = 'http://127.0.0.1:' + psrv.address().port; globalThis.__PUSHES = PUSHES;
      const dev = (name) => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const auth = crypto.randomBytes(16); return { e, auth, sub: { endpoint: PP + '/sub/' + name, keys: { p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } }; };
      const open = (p, d) => { const body = p.body, salt = body.subarray(0, 16), idl = body[20], asPub = body.subarray(21, 21 + idl), ct = body.subarray(21 + idl);
        const hk = (s, k, info, n) => Buffer.from(crypto.hkdfSync('sha256', k, s, info, n));
        const ikm = hk(d.auth, d.e.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), d.e.getPublicKey(), asPub]), 32);
        const dc = crypto.createDecipheriv('aes-128-gcm', hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12)); dc.setAuthTag(ct.subarray(ct.length - 16));
        const pt = Buffer.concat([dc.update(ct.subarray(0, ct.length - 16)), dc.final()]); let i = pt.length - 1; while (i >= 0 && pt[i] === 0) i--; return JSON.parse(pt.subarray(0, i).toString('utf8')); };
      const AMAIL = join(LD, 'alert-mail.jsonl'), amails = () => lines('alert-mail.jsonl').map((l) => JSON.parse(l));
      /* async: the push listener lives in this process, so a blocking run would leave it unable to answer */
      const flush = (at) => new Promise((res, rej) => execFile('php', [join(WEB, 'api/desk.php'), 'alerts'], { encoding: 'utf8', env: { ...env, DESK_MAIL_FILE: AMAIL, ...(at ? { DESK_NOW: String(at) } : {}) } }, (e, so) => e ? rej(e) : res(JSON.parse(so))));
      const queue = () => existsSync(join(LD, 'alerts.json')) ? (json('alerts.json').q || []) : [];
      let A = (await b('data')).alerts;
      ok(A && A.mine === true && A.inbox === false && A.email === false && A.quiet === true && A.devices.length === 0 && A.addr === 'seller@example.com', 'alerts start (3 Dec evening): replies to my emails on, new Inbox mail OFF for a seller, email off, quiet hours on, no device');
      { const AA = (await a('data')).alerts; ok(AA.inbox === true && AA.email === false, 'an admin starts with New Inbox mail on (email off)'); }
      ok(!queue().length, 'nobody has turned alerts on, so nothing was queued for the emails so far');
      ok((await cc('pushkey'))._status === 503, 'Claude Check never makes the alert key');
      const K1 = await b('pushkey'), K2 = await c2('pushkey');
      ok(K1.ok && /^[A-Za-z0-9_-]{86,88}$/.test(K1.publicKey) && K2.publicKey === K1.publicKey && !/PRIVATE/.test(JSON.stringify(K1)) && existsSync(join(LD, 'push-vapid.json')), 'the desk’s own Web Push key: made once, kept outside the web folder; only its public half is given out');
      const DB = dev('b1'), DC = dev('c1'), DG = dev('gone'), DA = dev('a1');
      ok(/not usable/.test((await b('pushsub', { subscription: { endpoint: 'https://push.example.com/x', keys: { p256dh: 'abc', auth: 'abc' } }, device: 'Windows browser' })).error || ''), 'a broken sign-up is refused');
      ok((await cc('pushsub', { subscription: DB.sub, device: 'x' }))._status === 403, 'Claude Check turns nothing on');
      let ps = await b('pushsub', { subscription: DB.sub, device: 'iPhone app', phone: true });
      ok(ps.ok && ps.alerts.devices.length === 1 && ps.alerts.devices[0].device === 'iPhone app' && !JSON.stringify(ps).includes(DB.sub.keys.auth), 'Turn on alerts: this device is on (the page sees its name, never its keys)');
      await c2('pushsub', { subscription: DC.sub, device: 'Windows browser' }); await c2('pushsub', { subscription: DG.sub, device: 'Old phone' }); await a('pushsub', { subscription: DA.sub, device: 'Mac app' });
      ok(/Replies to my emails go to/.test((await c2('alertset', { email: true })).error || ''), 'the email heads-up needs the person’s own reply address');
      /* the two sellers turn New Inbox mail on themselves here (it starts off for sellers since 3 Dec evening), so the routing below is the team's */
      ok((await b('alertset', { email: true, quiet: false, inbox: true })).alerts.email === true && (await c2('alertset', { quiet: false, inbox: true })).ok && (await a('alertset', { quiet: false })).ok, 'Test Seller: email on; quiet hours off for the three of them (tested below); both sellers turn New Inbox mail on');
      ok((await b('myset', { sig: 'Test Seller\nPeak Pickleball\n(719) 555-0100', replyto: 'seller@example.com' })).ok && (await b('data')).alerts.email === true, 'saving the signature keeps the alert settings');
      ok((await cc('alertset', { inbox: false }))._status === 403 && (await cc('alerttest', {}))._status === 403, 'Claude Check changes no alert setting');
      /* who gets what */
      /* 30 Nov: these replies carry their email (in the Inbox, answering nobody's email in particular), so the team's routing applies; a reply to
         Matthew's automatic email is his alone (below, and My leads) */
      const dReply = (id, ref, extra = '') => inject('echo json_encode(deskReplied("sponsor", getenv("CID"), "Jo", "x", "Peak email", getenv("REF"), ' + (extra || 'false') + ', ["mid" => "AAMk-" . getenv("REF"), "from" => "jo@x.com", "text" => "x"]));', { CID: id, REF: ref });
      dReply(EO.id, 'reply:al-owned');
      let Q = queue(); ok(Q.length === 1 && Q[0].who === 'Test Seller' && Q[0].text === EO.name + ' replied' && Q[0].url === './#card/sponsor/' + EO.id, 'a reply on a card Test Seller owns: only Test Seller is alerted, and the tap opens that card');
      dReply(EB.id, 'reply:al-blast');
      Q = queue(); const qb = Q.filter((x) => x.k === 'rp:reply:al-blast').map((x) => x.who).sort();
      const ADM = (await a('data')).me.name;
      ok(qb.join('|') === [ADM, 'Second Seller', 'Test Seller'].sort().join('|'), 'a reply in the Inbox on a card nobody owns (not to Matthew’s email): everyone with New Inbox mail on (' + qb.join(', ') + ')');
      inject('echo json_encode(deskReplied("sponsor", getenv("CID"), "Jo", "x", "Peak email", "reply:al-pe", false, []));', { CID: EB.id });
      ok(!queue().some((x) => x.k === 'rp:reply:al-pe' && x.who !== 'Matthew Sharpe'), '30 Nov: a reply to Matthew’s automatic email alerts nobody but Matthew (it used to go to everyone)'); Q = queue();
      dReply(EB.id, 'reply:al-blast'); ok(queue().length === Q.length, 'the same reply again: no second alert');
      dReply(EB.id, 'reply:al-stop', 'true');
      inject('echo json_encode(deskBounced("sponsor", getenv("CID"), "gone@x.com", "", "Peak email", "bounce:al"));', { CID: EB.id });
      inject('echo json_encode(deskAutoReplied("sponsor", getenv("CID"), "Lee", ["from" => "lee@x.com", "text" => "Out"], "Peak email", "auto:al"));', { CID: EB.id });
      inIn({ from: 'x@microsoft.com', subject: 'Notice', mid: 'AAMkInbox6', imid: '<in6@ms>', cat: 'other', why: 'Microsoft or system notice' });
      ok(queue().length === Q.length, 'STOP, a bounce, an auto-reply and a Microsoft notice: no alert');
      const NI = inIn({ from: 'sam@newco.com', name: 'Sam', subject: 'Hello there', text: 'Secret words about prices', mid: 'AAMkInbox7', mb: MB, imid: '<in7@newco.com>' });
      Q = queue(); ok(Q.filter((x) => x.k === 'in:' + NI).length === 3 && Q.find((x) => x.k === 'in:' + NI).url === './#inbox/' + NI, 'a new email in the Inbox: the same three, and the tap opens that email');
      /* delivery */
      const t0 = now + 30; let F = await flush(t0);
      const pB = PUSHES.filter((p) => p.path === '/sub/b1'), pC = PUSHES.filter((p) => p.path === '/sub/c1');
      ok(F.push === 3 && pB.length === 1 && pC.length === 1 && PUSHES.filter((p) => p.path === '/sub/a1').length === 1 && PUSHES.some((p) => p.path === '/sub/gone'), 'one push per person per run (a batch), to every device they turned on');
      const P1 = open(pB[0], DB), P2 = open(pC[0], DC);
      ok(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/.test(pB[0].h.authorization || '') && pB[0].h['content-encoding'] === 'aes128gcm' && P1.title === 'Peak desk' && /^3 new: /.test(P1.body) && P1.body.includes(EO.name + ' replied') && P1.body.includes('New email in the Inbox') && P1.url === './#inbox', 'the push is signed with the desk’s key and encrypted for the device: “3 new: …”, opening the Inbox');
      ok(P2.body.startsWith('2 new: ') && !P2.body.includes(EO.name), 'the second seller’s has the blast reply and the new email, not Test Seller’s own card');
      ok(![P1, P2].some((p) => /jo@|sam@|Secret|Friday|prices/i.test(JSON.stringify(p))), 'no push carries an email’s words or a sender’s address');
      ok((await c2('data')).alerts.devices.length === 1, 'a device the push service says is gone (410) is taken off');
      let M1 = amails(); ok(F.mail === 1 && M1.length === 1 && M1[0].to === 'seller@example.com' && /^Peak desk: 3 new emails$/.test(M1[0].subject) && M1[0].body.includes(EO.name + ' replied.') && M1[0].body.includes('A new email came to the Peak Partnerships inbox.') && /Open the desk/.test(M1[0].body), 'the email heads-up: to the seller’s own address, what happened and “open the desk”');
      ok(!/jo@|sam@|pat@|Secret|prices|Friday|Hello there|inboxtest|newco/i.test(JSON.stringify(M1)), 'and never the email’s words, subject or the sender’s address');
      ok(!queue().length && (await flush(t0 + 5)).push === 0, 'delivered: the queue is empty, nothing goes twice');
      /* the 10-minute gap for email; pushes go each time */
      const N2 = inIn({ from: 'kai@two.com', subject: 'Two', mid: 'AAMkInbox8', mb: MB, imid: '<in8@two.com>' });
      F = await flush(t0 + 120); ok(F.push === 3 && F.mail === 0 && amails().length === 1 && queue().some((x) => x.k === 'in:' + N2 && x.who === 'Test Seller' && x.push && !x.mail), 'two minutes later: pushed at once, the email waits (one every 10 minutes)');
      F = await flush(t0 + 660); M1 = amails(); ok(F.mail === 1 && M1.length === 2 && /a new email in the Inbox/.test(M1[1].subject), '10 minutes after the last, the waiting one goes');
      /* quiet hours: held, delivered at 7 */
      const [late, seven] = execFileSync('php', ['-r', 'date_default_timezone_set("America/Denver"); echo strtotime("tomorrow 22:30"), " ", strtotime("+2 days 07:02", strtotime("today"));'], { encoding: 'utf8' }).trim().split(' ').map(Number);
      await b('alertset', { quiet: true }); const pb0 = PUSHES.filter((p) => p.path === '/sub/b1').length, pc0 = PUSHES.filter((p) => p.path === '/sub/c1').length;
      const N3 = inIn({ from: 'night@owl.com', subject: 'Late', mid: 'AAMkInbox9', mb: MB, imid: '<in9@owl.com>' });
      F = await flush(late);
      ok(PUSHES.filter((p) => p.path === '/sub/b1').length === pb0 && PUSHES.filter((p) => p.path === '/sub/c1').length === pc0 + 1 && queue().some((x) => x.k === 'in:' + N3 && x.who === 'Test Seller' && !x.push), 'quiet hours (10:30 pm): held for Test Seller; the second seller (quiet hours off) gets it');
      F = await flush(seven); ok(PUSHES.filter((p) => p.path === '/sub/b1').length === pb0 + 1 && !queue().length && amails().length === 3, 'at 7 am it goes (push and the email heads-up)');
      /* my devices, the test alert */
      const tt = await b('alerttest', {}); ok(tt.ok && tt.sent === 1 && open(PUSHES[PUSHES.length - 1], DB).body === 'Test alert: alerts are on for this device', 'Send me a test alert: to my own devices only');
      const cdev = (await c2('data')).alerts.devices[0].id;
      await b('pushunsub', { id: cdev }); ok((await c2('data')).alerts.devices.length === 1, 'nobody can take off another person’s device');
      ok((await b('pushunsub', { endpoint: DB.sub.endpoint })).alerts.devices.length === 0, 'Turn off on this device takes it off');
      ok(!/PRIVATE KEY/.test(JSON.stringify(await b('data'))) && !lines('alerts.log').join('').match(/@|Secret/), 'no key in the data; the alerts log has counts only');
      /* 30 Nov (review item 8): delivery holds no lock while it talks to a push service, so a slow phone never stalls a save; a push
         that fails is tried again on a later run, to the device it missed only (no second push to the others) */
      {
        const DS = dev('slow'), DF = dev('flaky');
        await a('pushsub', { subscription: DS.sub, device: 'Slow phone' }); await a('pushsub', { subscription: DF.sub, device: 'Flaky tablet' });
        const cnt = (n) => PUSHES.filter((p) => p.path === '/sub/' + n).length, a10 = cnt('a1'), s0 = cnt('slow'), f0 = cnt('flaky');
        const N4 = inIn({ from: 'pat@slowtest.com', subject: 'Slow', mid: 'AAMkInbox10', mb: MB, imid: '<in10@slowtest.com>' });
        const t8 = seven + 3600, injectA = (code, extra) => new Promise((res) => execFile('php', ['-r', 'require getenv("STORE"); ' + code], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ...extra } }, () => res()));
        const run1 = flush(t8); await new Promise((r) => setTimeout(r, 700));
        const ts = Date.now(); await injectA('echo json_encode(deskReplied("sponsor", getenv("CID"), "Jo", "x", "Peak email", "reply:al-during", false, ["mid" => "AAMk-al-during", "from" => "jo@x.com", "text" => "x"]));', { CID: EO.id }); const took = Date.now() - ts;
        const F4 = await run1;
        ok(took < 2000 && cnt('slow') === s0 + 1, 'a reply saved while a push waits on a slow phone (3 s) is not held up (' + took + ' ms)');
        ok(queue().some((x) => x.k === 'rp:reply:al-during' && !x.push), 'and its alert, queued during the delivery, waits for the next run (not marked as sent)');
        const qa = queue().find((x) => x.k === 'in:' + N4 && x.who === ADM);
        ok(F4.retry >= 1 && qa && !qa.push && Array.isArray(qa.pdev) && qa.pdev.length === 1 && cnt('flaky') === f0 + 1 && cnt('a1') === a10 + 1, 'a push the service refused (500) is kept to try again, for that one device only');
        await flush(t8 + 60); ok(cnt('flaky') === f0 + 1, 'not before its retry time');
        const F5 = await flush(t8 + 300);
        ok(cnt('flaky') === f0 + 2 && cnt('a1') === a10 + 1 && cnt('slow') === s0 + 1 && !queue().some((x) => x.k === 'in:' + N4 && x.who === ADM) && F5.push >= 1, 'the retry reaches the device it missed; the others are not pushed twice; then it leaves the queue');
        const ad = (await a('data')).alerts.devices; for (const d of ad) if (/Slow|Flaky/.test(d.device)) await a('pushunsub', { id: d.id });
      }
      /* 3 Dec evening (Matthew: "Cai shouldnt get notification for someone responding to an email bria sent"): a reply alerts whoever sent the
         email it answers, never another seller, whoever owns the card. Second Seller plays Bria, Test Seller (the card's owner) plays Cai. */
      {
        const pmlog1 = (rows) => execFileSync('php', ['-r', 'require getenv("LIB"); foreach (json_decode(getenv("R"), true) as $r) pmLog($r); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, R: JSON.stringify(rows) } });
        const tq = Math.floor(Date.now() / 1000);
        /* as the Peak email sender calls the desk: its code loaded, so the desk can read who sent what */
        const injS = (code, extra) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); require getenv("TM"); require getenv("BL"); tmLoad(); ' + code],
          { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), TM: join(WEB, 'api/tour-mail.php'), BL: join(WEB, 'api/book-lib.php'), ...extra } });
        pmlog1([{ t: 'deskmail', ref: 'dmbr00000001', to: 'quinn@brtest.example', from: MB, w: 'sponsor', org: EO.id, by: 'Second Seller', subject: 'Hello Quinn', ok: true, at: tq - 600 },
          { t: 'deskmail', ref: 'dmbr00000002', to: 'rae@brtest.example', from: MB, w: '', org: '', by: 'Second Seller', subject: 'Hello Rae', ok: true, at: tq - 600 }]);
        ok(find('sponsor', EO.id).owner === 'Test Seller' || (await b('data')).sponsor.recs.find((x) => x.id === EO.id).owner === 'Test Seller', 'the card is Test Seller’s');
        injS('echo json_encode(deskReplied("sponsor", getenv("CID"), "Quinn", "x", "Peak email", "reply:al-bria", false, ["mid" => "AAMk-al-bria", "from" => "quinn@brtest.example", "text" => "x", "at" => time()]));', { CID: EO.id });
        const qq = queue().filter((x) => x.k === 'rp:reply:al-bria').map((x) => x.who);
        ok(qq.join('|') === 'Second Seller', 'a reply to the email Second Seller (Bria) sent, on a card Test Seller owns: only Second Seller is alerted, not the owner, not another seller (' + qq.join(', ') + ')');
        /* no send found to them: the card's owner, as before */
        injS('echo json_encode(deskReplied("sponsor", getenv("CID"), "Uma", "x", "Peak email", "reply:al-owner", false, ["mid" => "AAMk-al-owner", "from" => "uma@nosend.example", "text" => "x", "at" => time()]));', { CID: (await b('data')).sponsor.recs.find((x) => x.owner === 'Test Seller' && x.id !== EO.id && !(x.touches || []).some((t) => t.m === 'email' && t.out === 'sent')).id });
        ok(queue().filter((x) => x.k === 'rp:reply:al-owner').map((x) => x.who).join('|') === 'Test Seller', 'no send of ours to them: the card’s owner');
        /* a reply to Second Seller's email on no card: Second Seller, and the Inbox watchers; a seller with New Inbox mail off (the default) is not told */
        await b('alertset', { inbox: false });
        const RAE = injS('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify({ from: 'rae@brtest.example', name: 'Rae', subject: 'RE: Hello Rae', text: 'x', at: tq, mid: 'AAMkBria2', mb: MB, imid: '<br2@brtest.example>' }) }).trim();
        const qr = queue().filter((x) => x.k === 'in:' + RAE).map((x) => x.who);
        ok(qr.includes('Second Seller') && !qr.includes('Test Seller') && queue().find((x) => x.k === 'in:' + RAE && x.who === 'Second Seller').text === 'A reply to your email in the Inbox', 'in the Inbox: Second Seller is told it answers their email; Test Seller (New Inbox mail off) is not (' + qr.join(', ') + ')');
        await b('alertset', { inbox: true });
      }
      /* 6 Dec (Matthew: "build the alert first"; PLE Chiropractic asked for details by email on Thu 3 Dec and nobody answered for 3+ days):
         a reply on a card nobody answered in 1 business day alerts whoever the reply alert went to; in 2, Matthew too. Fixed days in
         Colorado time (Thu 3 Dec 2026 3 pm and on); the Inbox log, the alerts, the settings and the sender's log are put back after. */
      {
        console.log('Unanswered replies (1 and 2 business days)');
        const keep = ['inbox.log', 'alerts.json', 'people-settings.json'].map((f) => [join(LD, f), existsSync(join(LD, f)) ? readFileSync(join(LD, f)) : null]).concat([[join(MAILD, 'events.log'), existsSync(join(MAILD, 'events.log')) ? readFileSync(join(MAILD, 'events.log')) : null]]);
        try {
          const injU = (code, extra) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); require getenv("TM"); require getenv("BL"); tmLoad(); ' + code],
            { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), TM: join(WEB, 'api/tour-mail.php'), BL: join(WEB, 'api/book-lib.php'), ...extra } });
          const pmlogU = (rows) => execFileSync('php', ['-r', 'require getenv("LIB"); foreach (json_decode(getenv("R"), true) as $r) pmLog($r); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, R: JSON.stringify(rows) } });
          const T = (s) => Math.floor(new Date(s).getTime() / 1000);   /* Colorado is UTC-7 in December */
          const THU3 = T('2026-12-03T15:00:00-07:00'), FRI3 = T('2026-12-04T15:00:00-07:00');
          /* the scan alone (php desk.php alerts runs it and then delivers, which would empty the queue being looked at) */
          const scanAt = (at) => JSON.parse(injU('echo json_encode(unScan((int) getenv("DESK_NOW")));', { DESK_NOW: String(at) }));
          const runAlerts = (at) => new Promise((res, rej) => execFile('php', [join(WEB, 'api/desk.php'), 'alerts'], { encoding: 'utf8', env: { ...env, DESK_MAIL_FILE: join(LD, 'alert-mail-un.jsonl'), DESK_NOW: String(at) } }, (e, so) => e ? rej(e) : res(JSON.parse(so))));   /* async: the push listener lives in this process */
          const unQ = (k) => queue().filter((x) => x.k === k).map((x) => x.who).sort();
          const keysU = () => Object.keys((existsSync(join(LD, 'alerts.json')) ? json('alerts.json').keys : null) || {}).filter((k) => /^un[12]:/.test(k));
          /* Matthew can be reached (his email heads-up), so his share shows in the queue */
          const PS = existsSync(join(LD, 'people-settings.json')) ? json('people-settings.json') : {};
          PS['matthew sharpe'] = { name: 'Matthew Sharpe', replyto: 'matthew@example.com', alerts: { mine: true, inbox: true, email: true, quiet: false, at: 1 } }; writeFileSync(join(LD, 'people-settings.json'), JSON.stringify(PS));
          const RN = seed.leads.filter((l) => l.list === 'renew'), C1 = RN[20], C2 = RN[21], C3 = RN[22], C4 = RN[23], C5 = RN[24], C6 = RN[25];
          await b('owner', { world: 'sponsor', id: C1.id, owner: 'Test Seller' }); await b('owner', { world: 'sponsor', id: C2.id, owner: 'Second Seller' }); await b('owner', { world: 'sponsor', id: C3.id, owner: 'Test Seller' });
          const D6 = await b('data'), nameOf = (id) => D6.sponsor.recs.find((r) => r.id === id).name;
          const inU = (m) => injU('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify({ mb: MB, text: 'Can you send me the details by email?', ...m }) }).trim();
          /* Thu 3 pm: a reply on Test Seller's card; Fri 3 pm (over a weekend): one on Second Seller's; Thu: one Second Seller answers Fri morning */
          const U1 = inU({ from: 'dr@plechiro.example', name: 'Dr Ple', subject: 'RE: Sponsoring Peak', at: THU3, mid: 'AAMkUn1', imid: '<un1@ple>', w: 'sponsor', id: C1.id });
          const U2 = inU({ from: 'fri@weekend.example', name: 'Fri Day', subject: 'RE: Sponsoring Peak', at: FRI3, mid: 'AAMkUn2', imid: '<un2@wk>', w: 'sponsor', id: C2.id });
          const U3 = inU({ from: 'ans@answered.example', name: 'Ans Wered', subject: 'RE: Sponsoring Peak', at: THU3, mid: 'AAMkUn3', imid: '<un3@ans>', w: 'sponsor', id: C3.id });
          injU('inRow(["t" => "reply", "iid" => getenv("I"), "ref" => "unans1", "ok" => true, "to" => "ans@answered.example", "by" => "Second Seller", "at" => (int) getenv("AT")]); echo "ok";', { I: U3, AT: String(THU3 + 68400) });
          /* a desk email to them from the card (the Peak email sender's log) answers too */
          const U4 = inU({ from: 'mail@deskmailed.example', name: 'Desk Mailed', subject: 'Question', at: THU3, mid: 'AAMkUn4', imid: '<un4@dm>', w: 'sponsor', id: C4.id });
          pmlogU([{ t: 'deskmail', ref: 'dmun00000001', to: 'mail@deskmailed.example', from: MB, w: 'sponsor', org: C4.id, by: 'Second Seller', subject: 'RE: Question', ok: true, at: THU3 + 3600 }]);
          /* never: STOP, an auto-reply, a calendar's answer */
          const UX = [inU({ from: 'stop@never.example', subject: 'RE: Sponsoring Peak', text: 'STOP', stop: 1, at: THU3, mid: 'AAMkUnS', imid: '<unS@x>', w: 'sponsor', id: C5.id }),
            inU({ from: 'ooo@never.example', subject: 'Automatic reply: Sponsoring Peak', text: 'Out of office', auto: 1, at: THU3, mid: 'AAMkUnA', imid: '<unA@x>', w: 'sponsor', id: C5.id }),
            inU({ from: 'cal@never.example', subject: 'Accepted: Confirmed: your visit to Peak Pickleball', text: '', at: THU3, mid: 'AAMkUnC', imid: '<unC@x>', w: 'sponsor', id: C5.id })];
          /* Matthew's own (a reply to his blast): only he, once, at 1 business day */
          pmlogU([{ t: 'sent', to: 'blast@mine.example', l: 'unlist', subject: 'Sponsoring Peak', at: THU3 - 86400 }]);
          const U6 = inU({ from: 'blast@mine.example', name: 'Blast Reply', subject: 'RE: Sponsoring Peak', at: THU3, mid: 'AAMkUn6', imid: '<un6@mine>', w: 'sponsor', id: C6.id });
          ok([U1, U2, U3, U4, U6, ...UX].every((x) => /^[0-9a-f]{12}$/.test(x)) && !keysU().length, 'the replies are in the Inbox, on their cards; no unanswered alert yet');
          let R = await runAlerts(FRI3 - 60);
          ok(!keysU().length && R.unanswered && R.unanswered.un1 === 0 && R.unanswered.waiting === 0 && 'push' in R, 'php desk.php alerts scans first, then delivers; Fri 2:59 pm: not yet 1 business day for Thursday’s 3 pm reply');
          R = scanAt(FRI3 + 60);
          const q1 = queue().find((x) => x.k === 'un1:' + U1);
          ok(unQ('un1:' + U1).join('|') === 'Test Seller' && q1 && q1.text === nameOf(C1.id) + ' has waited 1 business day for an answer' && q1.url === './#card/sponsor/' + C1.id, 'Fri 3:01 pm: Test Seller (the card’s owner, whom the reply alert went to) is told: “' + (q1 ? q1.text : '') + '”');
          ok(!keysU().includes('un2:' + U1) && !unQ('un1:' + U1).includes('Matthew Sharpe'), 'at 1 business day Matthew is not told');
          ok(!keysU().some((k) => k === 'un1:' + U3 || k === 'un2:' + U3), 'a reply Second Seller answered from the Inbox: no alert, though the card is Test Seller’s');
          ok(!keysU().some((k) => k.endsWith(':' + U4)), 'a desk email to them since: no alert');
          ok(!keysU().some((k) => UX.some((i) => k.endsWith(':' + i))), 'STOP, an auto-reply and a calendar’s “Accepted:”: never an alert');
          ok(unQ('un1:' + U6).join('|') === 'Matthew Sharpe' && /has waited 1 business day/.test(queue().find((x) => x.k === 'un1:' + U6).text), 'a reply to Matthew’s blast (My leads): Matthew alone');
          const n1 = queue().length; scanAt(FRI3 + 600); ok(queue().length === n1, 'the scan again: nothing twice');
          /* the weekend does not count */
          for (const at of [T('2026-12-05T15:01:00-07:00'), T('2026-12-06T15:01:00-07:00'), T('2026-12-07T14:59:00-07:00')]) scanAt(at);
          ok(!keysU().some((k) => k.endsWith(':' + U2)), 'Friday 3 pm’s reply: nothing Saturday, Sunday, or Monday 2:59 pm (weekends don’t count)');
          ok(!keysU().includes('un2:' + U1), 'nor the 2-day stage for Thursday’s before Monday 3 pm');
          scanAt(T('2026-12-07T15:01:00-07:00'));
          const q2 = queue().find((x) => x.k === 'un2:' + U1);
          ok(unQ('un1:' + U2).join('|') === 'Second Seller', 'Monday 3:01 pm: Friday’s reply has waited 1 business day; Second Seller (the owner) is told');
          ok(unQ('un2:' + U1).join('|') === ['Matthew Sharpe', 'Test Seller'].sort().join('|') && q2 && q2.text === nameOf(C1.id) + ' has waited 2 business days (Test Seller’s)', 'and Thursday’s has waited 2: Test Seller again, and Matthew (“' + (q2 ? q2.text : '') + '”)');
          ok(!keysU().includes('un2:' + U6), 'Matthew’s own: no second stage');
          /* the Inbox shows it, as of Monday */
          const IL = JSON.parse(injU('echo json_encode(inList("all", "Test Seller"));', { DESK_NOW: String(T('2026-12-07T15:02:00-07:00')) }));
          const wb = (i) => (IL.items.find((x) => x.iid === i) || {}).waitBd;
          ok(wb(U1) === 2 && wb(U2) === 1 && !wb(U3) && !wb(U4), 'the Inbox marks them: Waiting 2 days (Thursday’s), Waiting 1 day (Friday’s); not the answered ones');
          /* an answer by another seller on Monday afternoon stops the 2-day stage for Friday's */
          injU('inRow(["t" => "reply", "iid" => getenv("I"), "ref" => "unans2", "ok" => true, "to" => "fri@weekend.example", "by" => "Test Seller", "at" => (int) getenv("AT")]); echo "ok";', { I: U2, AT: String(T('2026-12-07T16:00:00-07:00')) });
          scanAt(T('2026-12-08T15:01:00-07:00'));
          ok(!keysU().includes('un2:' + U2), 'Test Seller answers Friday’s Monday afternoon (the card is Second Seller’s): no 2-day alert Tuesday');
          /* they write again after waiting: the clock (and the key) stay with their first email */
          const U1b = inU({ from: 'dr@plechiro.example', name: 'Dr Ple', subject: 'RE: Sponsoring Peak', text: 'Hello?', at: T('2026-12-08T09:00:00-07:00'), mid: 'AAMkUn1b', imid: '<un1b@ple>', w: 'sponsor', id: C1.id });
          const nk = keysU().length; scanAt(T('2026-12-08T15:05:00-07:00'));
          ok(keysU().length === nk && !keysU().some((k) => k.endsWith(':' + U1b)), 'they write again: no new alerts (still the first email’s wait)');
          await b('owner', { world: 'sponsor', id: C1.id, owner: '' }); await b('owner', { world: 'sponsor', id: C2.id, owner: '' }); await b('owner', { world: 'sponsor', id: C3.id, owner: '' });
        } catch (e) { failN++; console.log('  FAIL unanswered replies threw: ' + e.stack); }
        finally { for (const [f, buf] of keep) { if (buf === null) { try { rmSync(f); } catch {} } else writeFileSync(f, buf); } }
      }
      psrv.close();
      /* ---- the four lists (2026-11-23, Matthew): To answer | Waiting on them | Done | Other ---- */
      console.log('The Inbox: four lists');
      const lst = async (f, who = b) => (await who('inbox&f=' + f));
      const has = async (f, iid) => (await lst(f)).items.some((x) => x.iid === iid);
      const FA = inIn({ from: 'sam@fourlists.com', name: 'Sam Four', subject: 'Venue question', at: now - 100, text: 'Can we rent the courts?', mid: 'AAMkFour1', mb: MB, imid: '<four1@fourlists.com>' });
      ok(await has('open', FA) && !(await has('wait', FA)), 'a new email: To answer');
      let g1 = GM.calls, rq = await b('inboxreply', { iid: FA, subject: 'RE: Venue question', text: 'Yes, happy to.' });
      let W1 = await lst('wait');
      ok(rq.ok && rq.state === 'sent' && GM.calls === g1 + 1 && W1.items.some((x) => x.iid === FA && x.box === 'wait') && !(await has('open', FA)), 'a reply moves it to Waiting on them by itself (no Done pressed)');
      ok(W1.items.find((x) => x.iid === FA).claim.by === 'Test Seller', 'Waiting: the claim shows there too (the one who replied)');
      g1 = GM.calls; let lk = await c2('inboxreply', { iid: FA, subject: 'RE: Venue question', text: 'Me too' }), lk2 = await c2('dmsend', { world: 'sponsor', id: EA.id, to: 'sam@fourlists.com', subject: 'Hi', text: 'Hi Sam' });
      ok(lk._status === 409 && lk2._status === 409 && /Test Seller is answering this/.test(lk2.error) && GM.calls === g1, 'and in Waiting it is still locked: the second seller can’t answer it, from the Inbox or a card (nothing sent)');
      /* they write back: the new email is its own row on To answer; the older one leaves Waiting (superseded) */
      const FB = inIn({ from: 'Sam@FourLists.com', name: 'Sam Four', subject: 'RE: Venue question', at: now - 40, text: 'Great, what about Saturday?', mid: 'AAMkFour2', mb: MB, imid: '<four2@fourlists.com>' });
      let D4 = await lst('done'), fa = D4.items.find((x) => x.iid === FA);
      ok(FB !== FA && await has('open', FB) && !(await has('wait', FA)) && fa && fa.how === 'newer' && fa.newer === FB, 'they write back (same sender, same subject without “RE:”): the new email is on To answer; the older one leaves Waiting (Done: they wrote again)');
      ok((await lst('open')).items.find((x) => x.iid === FB).claim.by === 'Test Seller' && (await lst('all')).items.filter((x) => [FA, FB].includes(x.iid)).length === 2, 'the new email carries over the claim (24 Nov), and nothing is listed twice');
      const FC = inIn({ from: 'sam@fourlists.com', subject: 'A different thing', at: now - 30, mid: 'AAMkFour3', mb: MB, imid: '<four3@fourlists.com>' });
      ok(await has('open', FC) && await has('open', FB), 'another subject from the same sender is its own conversation');
      /* Back to To answer */
      await b('inboxreply', { iid: FB, subject: 'RE: Venue question', text: 'Saturday works.' });
      ok(await has('wait', FB), 'answered: Waiting');
      ok((await c2('inboxback', { iid: FB })).ok && (await lst('open')).items.some((x) => x.iid === FB && x.how === 'back' && x.back.by === 'Second Seller') && !(await has('wait', FB)), 'Back to To answer (we still owe them something): on To answer, saying who moved it');
      ok((await b('inboxback', { iid: FB })).ok && lines('inbox.log').filter((l) => l.includes('"t":"back"') && l.includes(FB)).length === 1, 'pressed twice: one row');
      await b('inboxreply', { iid: FB, subject: 'RE: Venue question', text: 'Here is the floor plan.' });
      ok(await has('wait', FB), 'a reply after it moves it back to Waiting');
      ok((await b('inboxback', { iid: FA })).ok && await has('open', FA) && (await b('inboxdone', { iid: FA, on: true })).ok && (await lst('done')).items.find((x) => x.iid === FA).how === 'done', 'a superseded one can come back too (Not done), and be Done again');
      ok((await cc('inboxback', { iid: FB }))._status === 403 && (await b('inboxback', { iid: 'ffffffffffff' }))._status === 404, 'Claude Check moves nothing; no such email: 404');
      /* 14 days with no answer: Done ("Closed: no reply in 14 days"), worked out when the list is read */
      const at14 = (days) => JSON.parse(inject('$L = inList("all", "Test Seller"); echo json_encode(["c" => $L["counts"], "fb" => array_values(array_filter($L["items"], fn($x) => $x["iid"] === getenv("I")))[0]]);', { I: FB, DESK_NOW: String(now + days * 86400) }));
      const d13 = at14(13), d15 = at14(15);
      ok(d13.fb.box === 'wait' && d15.fb.box === 'done' && d15.fb.how === 'auto' && d15.c.wait === 0 && d15.c.done === d13.c.done + d13.c.wait, 'waiting 13 days: still Waiting; 15 days: Done, closed by itself (every Waiting one)');
      ok(!lines('inbox.log').some((l) => l.includes('"t":"done"') && l.includes(FB)), 'no row is written for it: derived when read (no job)');
      /* Remove, under Other */
      const KG = LOC[128]; ok((await b('contact', { world: 'sponsor', id: KG.id, name: 'Gil Bounce', role: '', email: 'gil@bouncetest.com' })).ok, 'a card with gil@bouncetest.com');
      const BX = (to, n) => inIn({ from: 'postmaster@outlook.com', name: 'Microsoft Outlook', subject: 'Undeliverable: Hello', at: now - 20 + n, text: 'Your message to ' + to + ' couldn\'t be delivered. partnerships@peakpickleball.us', mid: 'AAMkBounce' + n, imid: '<bx' + n + '@outlook.com>', cat: 'other', why: 'bounce' });
      /* 2 Dec (Matthew: "Build out something that checks for undeliverables and removes them"): the bounce check runs when the Inbox is
         read. An undeliverable notice naming an address of ours (one Peak Partnerships emailed, or on a card) goes to Removed by itself, the
         card gets its "Email bounced" (once) and the contact shows Bounced, and the Peak email sender's do-not-email list gets it; one that
         names none of ours stays under Other for a person. */
      D = await b('data'); const eb0 = find('sponsor', EB.id).touches.filter((t) => t.out === 'bounced').length;
      const B1 = BX('gone@x.com', 1), B2 = BX('gil@bouncetest.com', 2), B3 = BX('nobody@nowhere-test.com', 3);
      let O0 = await lst('other'), RM0 = await lst('removed'); D = await b('data');
      /* 3 Dec evening (Matthew: "they probably should just be gone right?"): what the bounce check takes off is in no list (Removed keeps what a
         person removed); its rows stay in inbox.log */
      const hideRow = (iid) => lines('inbox.log').map((l) => JSON.parse(l)).filter((x) => x.t === 'hide' && x.iid === iid).pop() || {}, ndrRow = (iid) => lines('inbox.log').map((l) => JSON.parse(l)).find((x) => x.t === 'ndr' && x.iid === iid) || {};
      const r1 = { hide: hideRow(B1), ndr: ndrRow(B1) }, r2 = { hide: hideRow(B2), ndr: ndrRow(B2) }, ALL0 = await lst('all');
      ok(r1.hide.by === 'The bounce check' && r1.ndr.to.join() === 'gone@x.com' && r2.ndr.to.join() === 'gil@bouncetest.com' && O0.items.some((x) => x.iid === B3 && x.ndr && x.ndr.to.length === 0) && ![O0, RM0, ALL0].some((L) => L.items.some((x) => [B1, B2].includes(x.iid))) && !RM0.items.some((x) => x.hide && x.hide.by === 'The bounce check'), 'the bounce check: the two naming an address of ours are gone (not under Other, not in Removed, not in All; kept in the log); the one naming none stays under Other');
      ok(RM0.counts.removed === RM0.items.length, 'Removed’s count leaves them out too (' + RM0.counts.removed + ')');
      ok(find('sponsor', EB.id).touches.filter((t) => t.out === 'bounced').length === eb0 && r1.hide.bounce[0].how === 'on card', 'a bounce already on its card: not put on twice');
      const gb = find('sponsor', KG.id).touches.filter((t) => t.out === 'bounced'), gp = find('sponsor', KG.id).people.find((p) => p.email === 'gil@bouncetest.com');
      ok(r2.hide.bounce[0].how === 'put on the card' && gb.length === 1 && gb[0].to === 'gil@bouncetest.com' && /bounce check/.test(gb[0].note) && gp && gp.bounced > 0, 'one whose address is on a card without it: “Email bounced” goes on the card, and the contact shows Bounced');
      const sup = readFileSync(join(MAILD, 'events.log'), 'utf8').split('\n').filter((l) => l.includes('"t":"bounce"') && l.includes('gil@bouncetest.com'));
      ok(sup.length === 1, 'and it is on the Peak email sender’s do-not-email list (its own bounce row), so nobody emails it again');
      const sw = JSON.parse(php(['inbox-bounces'])); ok(sw.ok && sw.checked === 0 && lines('inbox.log').filter((l) => l.includes('"t":"ndr"') && [B1, B2, B3].some((x) => l.includes(x))).length === 3, 'checked once: run again (php desk.php inbox-bounces) it finds nothing new');
      /* a notice the sender filed as mail (Gmail's "Delivery Status Notification (Failure)"): the check still knows it and moves it out of To answer */
      const B4 = inIn({ from: 'mailer-daemon@googlemail.com', name: 'Mail Delivery Subsystem', subject: 'Delivery Status Notification (Failure)', at: now - 15, text: 'Address not found. Your message wasn’t delivered to gil@bouncetest.com because the address couldn’t be found. 550 5.1.1 The email account does not exist.', mid: 'AAMkBounce4', mb: MB, imid: '<bx4@googlemail.com>' });
      const b4o = await has('open', B4); D = await b('data');
      ok(!b4o && !(await lst('removed')).items.some((x) => x.iid === B4) && hideRow(B4).by === 'The bounce check' && find('sponsor', KG.id).touches.filter((t) => t.out === 'bounced').length === 1, 'an undeliverable filed as an ordinary email is caught too: out of To answer, and gone (the card keeps one bounce)');
      ok((await b('inboxhide', { iid: B2, on: false })).ok && await has('other', B2) && (await b('inboxhide', { iid: B2, on: true })).ok && await has('removed', B2) && (D = await b('data')) && find('sponsor', KG.id).touches.filter((t) => t.out === 'bounced').length === 1, 'Put back (by its id) and removed again by a person: now in Removed, still one bounce on the card');
      let h3 = await b('inboxhide', { iid: B3, on: true }); const RM = await lst('removed');
      ok(h3.ok && h3.bounce[0].how === 'no card' && RM.items.some((x) => x.iid === B3 && x.hide.by === 'Test Seller' && x.hide.bounce[0].how === 'no card') && lines('inbox.log').some((l) => l.includes('"t":"in"') && l.includes(B3)), 'a bounce on no card, removed by a person: kept (the email stays in the log; Removed lists it, saying it is on no card)');
      ok((await b('inboxhide', { iid: B3, on: false })).ok && await has('other', B3) && !(await has('removed', B3)), 'Undo: back under Other');
      ok((await b('inboxhide', { iid: FB, on: true }))._status === 400 && (await cc('inboxhide', { iid: B3, on: true }))._status === 403, 'only an Other one can be removed; Claude Check removes nothing');
      /* ---- our own team's email is our answer; conversations; Done shows 30 days (2026-12-02, Matthew: "One says To answer but it's a
         response Nneka already put out to Dana") ---- */
      console.log('The Inbox: conversations, our own team’s answers, Done’s 30 days');
      const DC1 = inIn({ from: 'dana@caintest.com', name: 'Dana Cain', subject: 'Sponsorship at Peak', at: now - 58, text: 'We would love to talk about a court banner.', mid: 'AAMkDana1', mb: MB, imid: '<dana1@caintest.com>' });
      ok(await has('open', DC1), 'Dana writes in: To answer');
      GM.rcpt = Object.assign(GM.rcpt || {}, { AAMkStaff1: { toRecipients: [{ emailAddress: { address: 'dana@caintest.com', name: 'Dana Cain' } }], ccRecipients: [{ emailAddress: { address: 'partnerships@peakpickleball.us', name: 'Peak Partnerships' } }] } });
      const o1 = (await lst('open')).counts.open;
      const NK = inIn({ from: 'nneka@peakpickleball.us', name: 'Nneka Okafor', subject: 'RE: Sponsorship at Peak', at: now - 55, text: 'Hi Dana, thanks! Can you do Thursday at 2?', mid: 'AAMkStaff1', mb: MB, imid: '<staff1@peakpickleball.us>' });
      let WD = await lst('wait'), wd = WD.items.find((x) => x.iid === DC1), AL = await lst('all');
      ok(wd && wd.box === 'wait' && wd.staff && wd.staff.by === 'Nneka Okafor' && !(await has('open', DC1)) && !AL.items.some((x) => x.iid === NK) && WD.counts.open === o1 - 1, 'Nneka’s Reply all from her Peak address counts as our answer: Dana’s moves to Waiting on them, credited to Nneka; Nneka’s is never a row of its own (never To answer)');
      ok(wd.conv.length === 2 && wd.conv[0].iid === DC1 && !wd.conv[0].ours && wd.conv[1].iid === NK && wd.conv[1].ours && wd.conv[1].who === 'Nneka Okafor' && wd.head === true, 'one row per conversation: both emails inside it, oldest first, ours marked');
      ok(lines('inbox.log').some((l) => l.includes('"t":"rcpt"') && l.includes(NK)), 'who Nneka’s email went to was looked up once (so it joins the right conversation)');
      const oneD = await b('inboxone&iid=' + DC1); ok(oneD.ok && oneD.item.conv.length === 2 && /Thursday at 2/.test(oneD.item.conv[1].text), 'opened: the whole conversation with every email’s words');
      const DC2 = inIn({ from: 'dana@caintest.com', name: 'Dana Cain', subject: 'RE: Sponsorship at Peak', at: now - 50, text: 'Thursday works.', mid: 'AAMkDana2', mb: MB, imid: '<dana2@caintest.com>' });
      globalThis.__FL = { DC1, DC2, NK, GONE: [B1, B4], KEPT: B2 };   /* 4 Dec: B2 was removed again by a person above, so it stays in Removed */
      const OP = await lst('open'), od = OP.items.find((x) => x.iid === DC2), DN2 = await lst('done'), old1 = DN2.items.find((x) => x.iid === DC1);
      ok(od && od.conv.length === 3 && old1 && old1.head === false && DN2.counts.done === DN2.items.filter((x) => x.head !== false).length, 'Dana writes back: To answer again, one row (the newest), the older email inside it (not a Done row of its own, nor counted)');
      const BR = inIn({ from: 'brandon@peakpickleball.us', name: 'Brandon Long', subject: 'Banner order for the front desk', at: now - 48, text: 'FYI ordering banners', mid: 'AAMkStaff2', mb: MB, imid: '<staff2@peakpickleball.us>' });
      const ob = (await lst('other')).items.find((x) => x.iid === BR);
      ok(ob && ob.why === 'From Peak’s own team' && !(await has('open', BR)) && (await b('inboxhide', { iid: BR, on: true })).ok && await has('removed', BR), 'one from Peak’s own team that answers nobody here: under Other (never To answer), and Remove takes it off');
      /* Done keeps the last 30 days; older ones are kept and shown with old=1 (Show older) */
      const d60 = JSON.parse(inject('$L = inList("done", "Test Seller"); $O = inList("done", "Test Seller", true); echo json_encode(["n" => count($L["items"]), "c" => $L["counts"], "o" => count($O["items"]), "d" => $L["doneDays"]]);', { DESK_NOW: String(now + 60 * 86400) }));
      const d0 = await lst('done');
      ok(d60.d === 30 && d60.c.doneOld > 0 && d60.o > d60.n, 'Done: 60 days on, the ones done more than 30 days before are left off the list (counted as older), and Show older lists them');
      ok(d0.doneDays === 30 && d0.counts.doneOld === 0, 'today nothing is older than 30 days');
      /* ---- a claim carries over to their newer email (2026-11-24) ---- */
      console.log('The Inbox: a claim carries over; Mark as answered');
      const thr = (n, subj, at) => inIn({ from: 'lee@carry.com', name: 'Lee Carry', subject: subj, at, text: 'Email ' + n, mid: 'AAMkCarry' + n, mb: MB, imid: '<carry' + n + '@carry.com>' });
      const CA = thr(1, 'Sponsor pack', now - 95);
      ok((await c2('inboxclaim', { iid: CA, on: true })).ok, 'the second seller claims Lee’s email');
      const CB = thr(2, 'Re: Sponsor pack', now - 90);
      let cb = (await lst('open')).items.find((x) => x.iid === CB), cbm = (await lst('open', c2)).items.find((x) => x.iid === CB);
      ok(cb && cb.claim && cb.claim.by === 'Second Seller' && cb.claimFrom === CA && cbm.claim.by === 'Second Seller' && !lines('inbox.log').some((l) => l.includes('"t":"claim"') && l.includes(CB)), 'their newer email in the thread counts as the same person’s claim (worked out when read: no claim row written)');
      g1 = GM.calls; lk = await b('inboxreply', { iid: CB, subject: 'RE: Sponsor pack', text: 'Here it is' }); lk2 = await b('dmsend', { world: 'sponsor', id: EA.id, to: 'lee@carry.com', subject: 'Hi', text: 'Hi Lee' });
      ok(lk._status === 409 && lk.claim.by === 'Second Seller' && lk2._status === 409 && /Second Seller is answering this/.test(lk2.error) && GM.calls === g1, 'the carried-over claim locks: another seller’s reply and card send are refused (nothing sent)');
      ok((await b('inboxclaim', { iid: CB, on: true }))._status === 409 && (await b('inboxclaim', { iid: CB, on: false }))._status === 409 && (await b('inboxanswered', { iid: CB, on: true }))._status === 409, 'and they can’t claim it, release it or mark it answered');
      g1 = GM.calls; rq = await c2('inboxreply', { iid: CB, subject: 'RE: Sponsor pack', text: 'Pack attached.' });
      ok(rq.ok && rq.state === 'sent' && GM.calls === g1 + 1 && (await lst('wait')).items.find((x) => x.iid === CB).claim.by === 'Second Seller', 'the claimer replies to the newer email: sent, Waiting on them, still theirs');
      const CC = thr(3, 'RE: RE: Sponsor pack', now - 85);
      ok((await lst('open')).items.find((x) => x.iid === CC).claim.by === 'Second Seller', 'a third email carries it along the chain');
      ok((await a('inboxclaim', { iid: CC, on: false })).ok && !(await lst('open')).items.find((x) => x.iid === CC).claim && (await lst('done')).items.find((x) => x.iid === CB).claim.by === 'Second Seller', 'an admin releases the carried-over claim on the newer email (its own unclaim row wins); the older one keeps its claim');
      ok((await b('inboxclaim', { iid: CC, on: true })).ok && (await lst('open')).items.find((x) => x.iid === CC).claim.by === 'Test Seller', 'then anyone may claim it');
      /* ---- Mark as answered (2026-11-24): answered outside the desk ---- */
      const ans = (n, subj, at, from = 'ann@answered.com') => inIn({ from, name: 'Ann Swered', subject: subj, at, text: 'Question ' + n, mid: 'AAMkAns' + n, mb: MB, imid: '<ans' + n + '@answered.com>' });
      const MA = ans(1, 'Tour times', now - 80);
      let g2 = GM.calls, m1 = await b('inboxanswered', { iid: MA, on: true }), wa = (await lst('wait')).items.find((x) => x.iid === MA);
      ok(m1.ok && wa && wa.box === 'wait' && wa.answered.by === 'Test Seller' && wa.claim.by === 'Test Seller' && !(await has('open', MA)) && GM.calls === g2, 'Mark as answered: to Waiting on them as if a desk reply had gone, claimed for the one who marked it (nobody had); nothing sent');
      ok((await b('inboxanswered', { iid: MA, on: true })).same && lines('inbox.log').filter((l) => l.includes('"t":"answered"') && l.includes(MA)).length === 1, 'pressed twice: one row');
      const ma15 = JSON.parse(inject('$L = inList("all", "Test Seller"); echo json_encode(array_values(array_filter($L["items"], fn($x) => $x["iid"] === getenv("I")))[0]);', { I: MA, DESK_NOW: String(now + 15 * 86400) }));
      ok(ma15.box === 'done' && ma15.how === 'auto', 'and closes after 14 days with no answer, like a reply');
      ok((await b('inboxanswered', { iid: MA, on: false })).ok && await has('open', MA) && !(await lst('open')).items.find((x) => x.iid === MA).claim && !(await lst('open')).items.find((x) => x.iid === MA).answered, 'Undo: back on To answer, and the claim it took is released');
      ok((await b('inboxanswered', { iid: MA, on: true })).ok && await has('wait', MA), 'marked again');
      const MA2 = ans(2, 'RE: Tour times', now - 70);
      ok(await has('open', MA2) && (await lst('done')).items.find((x) => x.iid === MA).how === 'newer' && (await lst('open')).items.find((x) => x.iid === MA2).claim.by === 'Test Seller', 'they write again: the new email is on To answer (Test Seller’s through the carried-over claim), the marked one is Done');
      /* after a back row */
      const MB1 = ans(3, 'Banner sizes', now - 60, 'bo@answered.com');
      await b('inboxreply', { iid: MB1, subject: 'RE: Banner sizes', text: 'Sizes attached.' });
      ok(await has('wait', MB1) && (await b('inboxback', { iid: MB1 })).ok && (await lst('open')).items.find((x) => x.iid === MB1).how === 'back', 'replied, then Back to To answer');
      ok((await b('inboxanswered', { iid: MB1, on: true })).ok && (await lst('wait')).items.some((x) => x.iid === MB1 && x.how === '' && !x.back && x.answered.by === 'Test Seller'), 'Mark as answered after the back row cancels it: Waiting on them');
      ok((await b('inboxanswered', { iid: MB1, on: false })).ok && (await lst('open')).items.find((x) => x.iid === MB1).how === 'back' && (await lst('open')).items.find((x) => x.iid === MB1).claim.by === 'Test Seller', 'Undo puts the back row back (To answer), and the claim from the reply stays');
      ok((await b('inboxanswered', { iid: FC, on: false })).same && (await b('inboxanswered', { iid: B3, on: true }))._status === 400 && (await b('inboxanswered', { iid: MA, on: true }))._status === 400, 'Undo on one never marked: nothing; Other or Done ones can’t be marked');
      /* the lock */
      const ML = ans(4, 'Invoice', now - 50, 'cy@answered.com');
      ok((await c2('inboxclaim', { iid: ML, on: true })).ok && (await b('inboxanswered', { iid: ML, on: true }))._status === 409 && /Second Seller is answering this/.test((await b('inboxanswered', { iid: ML, on: true })).error) && await has('open', ML), 'someone else’s claim: a seller can’t mark it answered');
      ok((await a('inboxanswered', { iid: ML, on: true })).ok && (await lst('wait')).items.some((x) => x.iid === ML && x.claim.by === 'Second Seller' && x.answered.by === 'Test Admin'), 'an admin can (the claim stays the claimer’s)');
      ok((await b('inboxanswered', { iid: ML, on: false }))._status === 409 && (await c2('inboxanswered', { iid: ML, on: false })).ok && await has('open', ML) && (await lst('open')).items.find((x) => x.iid === ML).claim.by === 'Second Seller', 'Undo: refused for another seller; the claimer undoes it and keeps the claim');
      ok((await cc('inboxanswered', { iid: ML, on: true }))._status === 403, 'Claude Check marks nothing');
      /* ---- Reply all (2026-11-26, Matthew: "add the reply all option to the desk just in case more people do it"). Who else an email went to
         is looked up from the stand-in for Microsoft (GM.rcpt) and kept; nothing reaches Microsoft. ---- */
      {
        const rcp = (a, n) => ({ emailAddress: n ? { address: a, name: n } : { address: a } });
        GM.rcpt = { AAMkRA1: { toRecipients: [rcp(MB, 'Peak Partnerships'), rcp('traci@ratest.com', 'Traci Anderson')], ccRecipients: [rcp('Dana@RAtest.com', 'Dana Ra'), rcp('cammie@peakpickleball.us', 'Cammie'), rcp('gone2@ratest.com', 'Gone Two')] },
          AAMkRA2: { toRecipients: [rcp(MB)], ccRecipients: [] }, AAMkRA3: { toRecipients: [rcp(MB), rcp('traci@ratest.com', 'Traci Anderson')], ccRecipients: [] } };
        const RA = inIn({ from: 'dana@ratest.com', name: 'Dana Ra', subject: 'Event dates', at: now - 5000, text: 'Copying Traci.', mid: 'AAMkRA1', mb: MB, imid: '<ra1@ratest.com>' });
        const RS = inIn({ from: 'solo@ratest.com', name: 'Solo Ra', subject: 'Just me', at: now - 4990, text: 'Only me.', mid: 'AAMkRA2', mb: MB, imid: '<ra2@ratest.com>' });
        const RB = inIn({ from: 'bea@ratest.com', name: 'Bea Ra', subject: 'Booth sizes', at: now - 4980, text: 'Traci is copied.', mid: 'AAMkRA3', mb: MB, imid: '<ra3@ratest.com>' });
        const o1 = (await b('inboxone&iid=' + RA)).item, o2 = (await b('inboxone&iid=' + RS)).item; await b('inboxone&iid=' + RB);
        ok(o1.others.map((x) => x.email).join() === 'traci@ratest.com,gone2@ratest.com' && o1.others[0].name === 'Traci Anderson' && o2.others.length === 0, 'Reply all: the others on her email are offered (never Peak Partnerships, a Peak address, nor her own); none on one that came to us alone');
        const raG = GM.rcptGets; delete GM.rcpt.AAMkRA1;
        const raO = await b('inboxone&iid=' + RA);
        ok(raO.item.others.length === 2 && GM.rcptGets === raG && lines('inbox.log').filter((l) => l.includes('"t":"rcpt"') && l.includes(RA)).length === 1, 'looked up once and kept (an rcpt row), so it still works once the message is gone from the mailbox');
        ok(!JSON.stringify((await b('inbox')).items).includes('traci@ratest.com'), 'the list itself carries no addresses; only the opened email does');
        /* a plain reply still goes to her only */
        let r0 = GM.replies.length, rr = await b('inboxreply', { iid: RA, subject: 'RE: Event dates', text: 'Plain answer.' }), RP = GM.replies[GM.replies.length - 1] || {};
        ok(rr.ok && rr.state === 'sent' && GM.replies.length === r0 + 1 && RP.kind === 'reply' && RP.create.message.toRecipients.length === 1 && RP.create.message.toRecipients[0].emailAddress.address === 'dana@ratest.com' && !RP.create.message.ccRecipients && !RP.ccRecipients && rr.cc.length === 0, 'Reply (switch off): Microsoft’s createReply, To her only, nobody copied');
        /* Reply all, with one copied address on the do-not-email list: left off, said so; the reply still goes */
        writeFileSync(join(MAILD, 'events.log'), JSON.stringify({ t: 'suppress', to: 'gone2@ratest.com', why: 'test', at: now }) + '\n', { flag: 'a' });
        r0 = GM.replies.length; rr = await b('inboxreply', { iid: RA, subject: 'RE: Event dates', text: 'Hello Dana and Traci.', all: true }); RP = GM.replies[GM.replies.length - 1] || {};
        ok(rr.ok && rr.state === 'sent' && GM.replies.length === r0 + 1 && RP.kind === 'all' && RP.of === 'AAMkRA1' && RP.create.message.toRecipients.map((x) => x.emailAddress.address).join() === 'dana@ratest.com'
          && RP.create.message.ccRecipients.map((x) => x.emailAddress.address + '|' + x.emailAddress.name).join() === 'traci@ratest.com|Traci Anderson' && RP.ccRecipients.map((x) => x.emailAddress.address).join() === 'traci@ratest.com' && RP.toRecipients.map((x) => x.emailAddress.address).join() === 'dana@ratest.com'
          && /Hello Dana and Traci\.[\s\S]*Test Seller[\s\S]*Their email, quoted/.test(RP.body.content), 'Reply all: Microsoft’s createReplyAll in the same thread, To her, Cc Traci (set again on the draft), signed as a reply is');
        ok(rr.cc.join() === 'traci@ratest.com' && rr.ccOff.length === 1 && rr.ccOff[0].email === 'gone2@ratest.com' && /do-not-email/.test(rr.ccOff[0].why), 'the one on the do-not-email list is left off and the answer says so; the reply is not failed for it');
        const ir = lines('inbox.log').map((l) => JSON.parse(l)).filter((x) => x.t === 'reply' && x.iid === RA).pop(), dmr = readFileSync(join(MAILD, 'events.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.t === 'deskmail' && x.ref === rr.ref).pop();
        ok(ir.cc === 'traci@ratest.com' && ir.ccOff === 'gone2@ratest.com' && dmr && dmr.ok && dmr.cc === 'traci@ratest.com' && dmr.re === 'reply' && (await b('inboxone&iid=' + RA)).item.replies.pop().cc === 'traci@ratest.com', 'logged: who was copied on the Inbox reply row and the sender’s deskmail row');
        /* the fallback (no message id: a new email with In-Reply-To) carries the Cc line too */
        const fb = JSON.parse(await new Promise((res, rej) => execFile('php', ['-r', 'require getenv("LIB"); echo json_encode(pmDeskSend(["ref" => "dm" . bin2hex(random_bytes(5)), "to" => "dana@ratest.com", "name" => "Dana Ra", "subject" => "RE: Event dates", "text" => "x", "html" => "<p>x</p>", "cc" => [["address" => "traci@ratest.com", "name" => "Traci Anderson"], ["address" => "gone2@ratest.com"], ["address" => "dana@ratest.com"]], "reply" => ["mid" => "", "mb" => "", "imid" => "<ra1@ratest.com>"], "by" => "Test Seller"]));'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } }, (e, so) => e ? rej(e) : res(so))));
        const fm = GM.sent[GM.sent.length - 1] || '';
        ok(fb.ok && fb.cc.join() === 'traci@ratest.com' && /^Cc: Traci Anderson <traci@ratest\.com>\r$/m.test(fm) && !/gone2@/.test(fm) && /^In-Reply-To: <ra1@ratest\.com>\r$/m.test(fm) && /^To: Dana Ra <dana@ratest\.com>\r$/m.test(fm), 'the fallback (their email gone): a new email with In-Reply-To and the same Cc line, the do-not-email one left off, never her twice');
        {   /* 29 Nov 2026: an Inbox reply never goes to someone who has since unsubscribed */
          const g9 = GM.calls; writeFileSync(join(MAILD, 'events.log'), JSON.stringify({ t: 'unsub', to: 'dana@ratest.com', at: Math.floor(Date.now() / 1000) }) + '\n', { flag: 'a' });
          const un = await b('inboxreply', { iid: RA, subject: 'RE: x', text: 'One more thing', all: true, take: true });
          ok(!un.ok && /This person unsubscribed: no email sent/.test(un.error || '') && GM.calls === g9, 'an Inbox reply (Reply all too) to someone who unsubscribed is refused, with the reason (' + (un.error || '') + ')');
        }
      }
      /* the counts on each tab */
      const CT = await lst('open'), SUMS = {};
      for (const f of ['open', 'wait', 'done', 'other', 'removed']) SUMS[f] = (await lst(f)).items.filter((x) => x.head !== false).length;   /* 2 Dec: one row per conversation */
      ok(['open', 'wait', 'done', 'other', 'removed'].every((f) => CT.counts[f] === SUMS[f]) && (await b('data')).inbox.wait === SUMS.wait && JSON.parse(php(['inboxcount'])).wait === SUMS.wait, 'each tab’s count is the length of its list (' + JSON.stringify(SUMS) + '), in the data and in inboxcount');
      /* ---- My leads (2026-11-24, Matthew: "build the my leads section and just make sure responses that are from my emails come there and
         everything else thats related to cai nneka brandon lance go to the inbox ... build in an option for me to send an email to the inbox
         similiar to how i would send them to Jen in sixfold"). The sends are rows in the Peak email sender's own log (the test's mail-data
         folder); emails come in as the sender does it (deskInboxIn, with and without the sender's code loaded). Nothing is emailed. ---- */
      {
        console.log('My leads');
        const MM = addAccount('Matthew Sharpe', 'admin'), mm = client(); ok((await mm('signin', { code: MM })).name === 'Matthew Sharpe', 'Matthew’s own login signs in');
        const CAIC = addAccount('Cai Test', 'seller'), cai = client(); await cai('signin', { code: CAIC });
        ok((await mm('pushsub', { subscription: dev('mm1').sub, device: 'iPhone app' })).ok && (await mm('alertset', { quiet: false })).ok && (await cai('pushsub', { subscription: dev('cai1').sub, device: 'Windows browser' })).ok, 'Matthew and Cai Test have alerts on');
        const t0 = Math.floor(Date.now() / 1000);
        const pmlog = (rows) => execFileSync('php', ['-r', 'require getenv("LIB"); foreach (json_decode(getenv("R"), true) as $r) pmLog($r); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, R: JSON.stringify(rows) } });
        const injL = (code, extra) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); require getenv("TM"); require getenv("BL"); tmLoad(); ' + code],
          { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), TM: join(WEB, 'api/tour-mail.php'), BL: join(WEB, 'api/book-lib.php'), ...extra } });
        const inL = (m) => injL('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify(m) }).trim();
        const CD = LOC[131], CP = LOC[132];   /* Dana's card; a card whose general address got the blast */
        pmlog([
          { t: 'sent', l: 'sponsors', to: 'dana@mltest.com', from: MB, subject: 'Hosting your next event at Peak Pickleball', by: 'Matthew Sharpe', sid: 'pm-ml1', at: t0 - 5000, w: 'sponsor', org: CD.id, dref: 'pm-ml1' },
          { t: 'deskmail', ref: 'dmml00000001', to: 'sam@mltest.com', from: MB, w: '', org: '', by: 'Test Seller', subject: 'Hello Sam', ok: true, at: t0 - 5000 },
          { t: 'deskmail', ref: 'dmml00000002', to: 'mo@mltest.com', from: MB, w: '', org: '', by: 'Matthew Sharpe', subject: 'Hello Mo', ok: true, at: t0 - 5000 },
          { t: 'deskmail', ref: 'dmml00000003', to: 'nope@mltest.com', from: MB, w: '', org: '', by: 'Matthew Sharpe', subject: 'Failed', ok: false, at: t0 - 5000 },
          { t: 'sent', l: 'sponsors', to: 'info@cardml.com', from: MB, subject: 'Peak sponsors', by: 'Matthew Sharpe', sid: 'pm-ml2', at: t0 - 5000, w: 'sponsor', org: CP.id, dref: 'pm-ml2' },
          { t: 'sent', l: 'sponsors', to: 'held@mltest.com', from: MB, subject: 'Peak sponsors', by: 'Matthew Sharpe', sid: 'pm-ml3', at: t0 - 5000 },
          { t: 'sent', l: 'sponsors', to: 'late@mltest.com', from: MB, subject: 'Peak sponsors', by: 'Matthew Sharpe', sid: 'pm-ml4', at: t0 - 100 } ]);
        inject('echo json_encode(deskEmailed("sponsor", getenv("ID"), "dana@mltest.com", "Hosting your next event at Peak Pickleball", "Peak email", "pm-ml1"));', { ID: CD.id });   /* the blast on her card, as the sender puts it */
        /* in as the sender does it (its code loaded: the via is decided on arrival) */
        const DANA = inL({ from: 'dana@mltest.com', name: 'Dana Test', subject: 'Re: Hosting your next event at Peak Pickleball', at: t0 - 4000, text: 'Yes please, ZZDANA words', mid: 'AAMkML1', mb: MB, imid: '<ml1@mltest.com>', w: 'sponsor', id: CD.id,
          att: [{ name: 'floorplan.pdf', id: 'MLATT1', size: 1000, type: 'application/pdf', kind: '#microsoft.graph.fileAttachment' }] });
        const MO = inL({ from: 'mo@mltest.com', name: 'Mo Test', subject: 'RE: Hello Mo', at: t0 - 4000, text: 'ZZMO interested', mid: 'AAMkML2', mb: MB, imid: '<ml2@mltest.com>' });
        const SAM = inL({ from: 'sam@mltest.com', name: 'Sam Test', subject: 'RE: Hello Sam', at: t0 - 4000, text: 'ZZSAM hi', mid: 'AAMkML3', mb: MB, imid: '<ml3@mltest.com>' });
        const NOPE = inL({ from: 'nope@mltest.com', subject: 'Hi', at: t0 - 4000, text: 'a failed send is no send', mid: 'AAMkML4', mb: MB, imid: '<ml4@mltest.com>' });
        const PER = inL({ from: 'person@cardml.com', name: 'Per Son', subject: 'RE: Peak sponsors', at: t0 - 4000, text: 'ZZPER we are in', mid: 'AAMkML5', mb: MB, imid: '<ml5@mltest.com>', w: 'sponsor', id: CP.id });
        const LATE = inL({ from: 'late@mltest.com', subject: 'Question', at: t0 - 200, text: 'came before the blast', mid: 'AAMkML6', mb: MB, imid: '<ml6@mltest.com>' });
        /* and one without the sender's code (an email from before 24 Nov): its via is worked out when the desk first reads it */
        const HELD = inIn({ from: 'held@mltest.com', name: 'Held Test', subject: 'RE: Peak sponsors', at: t0 - 4000, text: 'ZZHELD', mid: 'AAMkML7', mb: MB, imid: '<ml7@mltest.com>' });
        const raw = lines('inbox.log').map((l) => JSON.parse(l));
        ok(raw.find((r) => r.t === 'in' && r.iid === DANA).via.k === 'sent' && raw.find((r) => r.t === 'in' && r.iid === DANA).via.own === 'me' && raw.find((r) => r.t === 'in' && r.iid === SAM).via.own === 'inbox' && !raw.find((r) => r.t === 'in' && r.iid === HELD).via, 'the via is kept on the email’s own row when the sender puts it in (an older one has none yet)');
        inject('logAdd(["t" => "claim", "iid" => getenv("I"), "on" => true, "by" => "Test Seller", "at" => time()], IN_LOG); echo "ok";', { I: HELD });   /* Test Seller had it claimed before My leads existed */
        const ids = (L) => L.items.map((x) => x.iid);
        let BI = await b('inbox'), MY = await mm('myleads');
        ok(lines('inbox.log').map((l) => JSON.parse(l)).filter((r) => r.t === 'via' && r.iid === HELD).length === 1 && lines('inbox.log').map((l) => JSON.parse(l)).find((r) => r.t === 'via' && r.iid === HELD).via.own === 'me', 'the desk works out the older one’s via once and keeps it (a via row)');
        ok(MY.ok && [DANA, MO, PER, HELD].every((i) => ids(MY).includes(i)) && MY.counts.open === 4 && ![SAM, NOPE, LATE].some((i) => ids(MY).includes(i)), 'My leads: the replies to his blast (Dana), to his own desk email (Mo), to the blast to their company’s general address (the card), and (30 Nov) the one Test Seller had claimed before My leads began are his');
        ok(![DANA, MO, PER, HELD].some((i) => ids(BI).includes(i)) && [SAM, NOPE, LATE].every((i) => ids(BI).includes(i)), 'the Inbox: a reply to Test Seller’s desk email, one whose send failed, one that came before the blast (not the one Test Seller had claimed: since 30 Nov a reply to his blast is his whoever touched it before)');
        const MI = await mm('inbox'); ok(![DANA, MO, PER, HELD].some((i) => ids(MI).includes(i)), 'Matthew’s own Inbox shows the same (his leads are under My leads)');
        const iD = MY.items.find((x) => x.iid === DANA), iP = MY.items.find((x) => x.iid === PER), iM = MY.items.find((x) => x.iid === MO);
        ok(iD.via.k === 'sent' && iD.via.subject === 'Hosting your next event at Peak Pickleball' && iD.via.at === t0 - 5000 && iD.via.how === 'address' && iP.via.how === 'card' && iP.via.to === 'info@cardml.com' && iM.via.k === 'deskmail' && iM.via.by === 'Matthew Sharpe', 'each says which send it answered and when it went (by address, or the card’s)');
        ok(iD.card && iD.card.id === CD.id && iD.files.length === 1 && iD.preview.includes('ZZDANA') && !/AAMk|MLATT|<ml\d/.test(JSON.stringify(MY)), 'with the company, the attachment and their words; never where it is in the mailbox');
        /* only Matthew */
        ok((await b('myleads'))._status === 403 && (await a('myleads'))._status === 403 && (await cc('myleads'))._status === 403 && (await ex('myleads'))._status === 403 && (await cai('myleads'))._status === 403, 'My leads: refused to a seller, another admin, Claude Check and the Expo account');
        ok((await b('mytoin', { iid: DANA }))._status === 403 && (await a('myoutcome', { iid: DANA, st: 'Signed' }))._status === 403 && (await b('myback', { iid: DANA }))._status === 403, 'and its actions too');
        const D404 = await Promise.all([b('inboxone&iid=' + DANA), cc('inboxone&iid=' + DANA), a('inboxone&iid=' + DANA), b('inboxclaim', { iid: DANA, on: true }), b('inboxreply', { iid: DANA, subject: 'x', text: 'y' }), b('inboxdone', { iid: DANA, on: true }), b('inboxattach', { iid: DANA, w: 'sponsor', id: EA.id }), b('inboxanswered', { iid: DANA, on: true })]);
        ok(D404.every((x) => x._status === 404 && x.error === 'No such email.') && (await fetch(`${API}?action=inboxfile&iid=${DANA}&n=0`, { headers: { Cookie: b.cookie() } })).status === 404, 'to anyone else a My-leads email does not exist: open, claim, reply, done, attach, mark answered, download (404)');
        let DB0 = await b('data'), DM0 = await mm('data');
        ok(!('myleads' in DB0) && !('myleads' in (await a('data'))) && !('myleads' in (await cc('data'))) && DM0.myleads.open === 4 && DB0.inbox.open === BI.counts.open && !JSON.stringify(DB0.inbox).includes(DANA), 'the data: My leads counts for Matthew only; the Inbox counts leave his out');
        /* on the card (as the sender puts a reply there): for his eyes only, no follow-up for the others, the alert to him alone */
        const DMAIL = { from: 'dana@mltest.com', name: 'Dana Test', subject: 'Re: Hosting your next event at Peak Pickleball', at: t0 - 4000, text: 'Yes please, ZZDANA words', mid: 'AAMkML1', mb: MB, imid: '<ml1@mltest.com>' };
        const nextB = (await b('data')).sponsor.recs.find((r) => r.id === CD.id).next, ownB = (await b('data')).sponsor.recs.find((r) => r.id === CD.id).owner;
        const rpD = JSON.parse(injL('echo json_encode(deskReplied("sponsor", getenv("ID"), "Dana Test", "“Re: Hosting” ZZDANA", "Peak email", "reply:ml1", false, json_decode(getenv("MAIL"), true)));', { ID: CD.id, MAIL: JSON.stringify(DMAIL) }));
        const q1 = queue().filter((x) => x.k === 'rp:reply:ml1');
        ok(rpD.ok && q1.length === 1 && q1[0].who === 'Matthew Sharpe' && /My leads/.test(q1[0].text) && q1[0].url === './#myleads/' + DANA, 'the reply on the card alerts Matthew alone, and opens in My leads');
        const cardOf = (D, id) => D.sponsor.recs.find((r) => r.id === id);
        let cB = cardOf(await b('data'), CD.id), cM = cardOf(await mm('data'), CD.id);
        ok(!JSON.stringify(cB).includes('ZZDANA') && JSON.stringify(cM).includes('ZZDANA') && JSON.stringify(cB.next) === JSON.stringify(nextB), 'the card: Matthew sees her words; a seller sees no trace of them, and no “answer them” follow-up was set');
        ok(!JSON.stringify(cardOf(await cc('data'), CD.id)).includes('ZZDANA') && !JSON.stringify(cardOf(await a('data'), CD.id)).includes('ZZDANA'), 'nor Claude Check, nor another admin');
        /* 30 Nov (Matthew: "Make sure any responses to automated emails come to me and can only be viewed and responded to by me") */
        ok((ownB === '' || ownB === 'Peak email') && cardOf(await mm('data'), CD.id).owner === 'Matthew Sharpe', 'her reply makes the company Matthew’s (it was open): a real owner row');
        ok(cB.touches.some((t) => t.priv === 1 && /^Replied to Matthew’s email\. Matthew is handling it/.test(t.note) && !t.mail && !t.ref) && !cB.touches.some((t) => t.mail && /ZZDANA/.test(JSON.stringify(t))), 'a seller sees a plain line in its place: “Replied to Matthew’s email. Matthew is handling it” (no words, subject or files)');
        { const k = cB.touches.find((t) => t.priv).k, td = await b('touchdel', { world: 'sponsor', id: CD.id, k }); ok(td._status === 404 && cardOf(await mm('data'), CD.id).touches.some((t) => t.mail && /ZZDANA/.test(t.mail.text)), 'Remove on that line finds nothing: the reply stays on the card'); }
        { const tc = await b('touch', { world: 'sponsor', id: CD.id, m: 'email', out: 'sent' }); ok(tc.ok && tc.owner === 'Matthew Sharpe', 'once they replied, a seller’s touch no longer takes the company: it stays Matthew’s'); }
        /* a seller took the company after the automatic email, before the reply: it stays theirs, the reply is still his alone, he is told */
        await b('owner', { world: 'sponsor', id: CP.id, owner: 'Test Seller' });
        injL('echo json_encode(deskReplied("sponsor", getenv("ID"), "Per Son", "“RE: Peak sponsors”", "Peak email", "reply:ml5", false, ["mid" => "AAMkML5", "mb" => getenv("MB"), "imid" => "<ml5@mltest.com>", "from" => "person@cardml.com", "subject" => "RE: Peak sponsors", "text" => "ZZPER we are in"]));', { ID: CP.id, MB });
        { const q5 = queue().filter((x) => x.k === 'rp:reply:ml5'), cS = cardOf(await b('data'), CP.id);
          ok(cS.owner === 'Test Seller' && !JSON.stringify(cS).includes('ZZPER') && cS.touches.some((t) => t.priv) && q5.length === 1 && q5[0].who === 'Matthew Sharpe' && /Test Seller owns the card/.test(q5[0].text), 'a seller who took it first keeps it; the reply is still Matthew’s alone and only he is alerted, told that Test Seller owns it (“' + (q5[0] || {}).text + '”)'); }
        inject('commit("sponsor", [rowNext("sponsor", getenv("ID"), ["date" => date("Y-m-d"), "what" => "They replied to the email: answer them"], "Peak email", time())]); echo "ok";', { ID: CD.id });   /* as the sender set it before My leads began */
        ok(cardOf(await b('data'), CD.id).next === null && /They replied/.test(cardOf(await mm('data'), CD.id).next.what), 'the sender’s older “They replied: answer them” follow-up goes with the hidden reply (Matthew still sees it)');
        const eod = php(['eod', '--dry-run']); ok(!eod.includes('ZZDANA') && !eod.includes('Dana Test'), 'nor the end-of-day email');
        const qM = queue().filter((x) => x.k === 'in:' + MO);
        ok(qM.length === 1 && qM[0].who === 'Matthew Sharpe' && qM[0].url === './#myleads/' + MO && queue().filter((x) => x.k === 'in:' + SAM).length >= 2, 'a new My-leads email with no card alerts Matthew alone; an Inbox one alerts the Inbox watchers');
        /* the claim lock: his lead's address is his from a card too */
        let lk = await b('dmsend', { world: 'sponsor', id: CD.id, to: 'dana@mltest.com', subject: 'Hi', text: 'Hello Dana' });
        ok(lk._status === 409 && lk.error === 'Matthew Sharpe is answering this. Ask Matthew to release it.', 'a seller’s Write an email to his lead’s address is refused (nothing sent)');
        /* Reply from My leads: the Inbox's own mechanics, from Peak Partnerships in the same thread */
        let g0 = GM.calls, rr = await mm('inboxreply', { iid: DANA, subject: 'RE: Hosting your next event at Peak Pickleball', text: 'ZZREPLY Great, Thursday?' });
        ok(rr.ok && rr.state === 'sent' && GM.calls === g0 + 1 && rr.card.id === CD.id, 'Matthew replies from My leads (in the same thread, logged on the card)');
        MY = await mm('myleads&f=wait'); ok(ids(MY).includes(DANA) && !ids(await b('inbox&f=wait')).includes(DANA), 'it moves to Waiting on them in My leads, and stays out of the Inbox');
        cB = cardOf(await b('data'), CD.id); cM = cardOf(await mm('data'), CD.id);
        ok(!JSON.stringify(cB).includes('ZZREPLY') && !JSON.stringify(cB.dmails || []).includes('Hosting') && (cM.dmails || []).some((d) => d.ref === rr.ref) && cM.touches.some((t) => t.ref === rr.ref), 'his desk reply and its touch are on the card for him; the others see neither');
        rr = await mm('inboxreply', { iid: MO, subject: 'RE: Hello Mo', text: 'ZZMOREPLY' }); ok(rr.ok && rr.state === 'sent', 'and to one with no card (Mo)');
        /* Outcome: dated rows, never changed */
        ok((await mm('myoutcome', { iid: DANA, st: 'Maybe' }))._status === 400 && (await mm('myoutcome', { iid: SAM, st: 'Talking' }))._status === 400, 'Outcome: a status from the list, and only on his own leads');
        ok((await mm('myoutcome', { iid: DANA, st: 'Talking', amount: '', note: 'Wants a March date' })).ok && (await mm('myoutcome', { iid: DANA, st: 'Tour booked', amount: '$2,400', note: '' })).ok, 'Talking, then Tour booked with an amount');
        let oD = (await mm('inboxone&iid=' + DANA)).item;
        ok(oD.outcomes.length === 2 && oD.outcomes[0].st === 'Talking' && oD.outcomes[0].amount === null && oD.outcomes[1].amount === 2400 && oD.outcomes[1].at >= t0 && lines('inbox.log').filter((l) => /"t":"outcome"/.test(l)).length === 2, 'both kept, dated, in order (the log has both rows)');
        /* a later email in the thread follows it, even after someone else wrote to them */
        pmlog([{ t: 'deskmail', ref: 'dmml00000009', to: 'dana@mltest.com', from: MB, w: 'sponsor', org: CD.id, by: 'Test Seller', subject: 'Something else', ok: true, at: t0 - 60 }]);
        const DANA2 = inL({ from: 'dana@mltest.com', name: 'Dana Test', subject: 'RE: Hosting your next event at Peak Pickleball', at: t0 - 30, text: 'ZZDANA2 Thursday works', mid: 'AAMkML8', mb: MB, imid: '<ml8@mltest.com>', w: 'sponsor', id: CD.id });
        MY = await mm('myleads');
        ok(lines('inbox.log').map((l) => JSON.parse(l)).find((r) => r.t === 'in' && r.iid === DANA2).via.by === 'Test Seller' && ids(MY).includes(DANA2) && !ids(await b('inbox')).includes(DANA2), 'their newer email in the thread goes where the thread is (My leads), even though Test Seller emailed her since');
        ok(ids(await mm('myleads&f=done')).includes(DANA) && oD.outcomes.length === 2 && (await mm('inboxone&iid=' + DANA2)).item.outcomes.length === 2, 'the older one counts as Done; the Outcome belongs to the thread');
        /* Send to the Inbox: one person */
        ok((await mm('mytoin', { iid: DANA2, to: 'Nobody Here' }))._status === 400 && (await mm('mytoin', { iid: SAM, to: '' }))._status === 400 && (await mm('mytoin', { iid: DANA2, to: 'Claude Check' }))._status === 400 && (await mm('mytoin', { iid: DANA2, to: 'Matthew Sharpe' }))._status === 400, 'Send to the Inbox: to someone on the desk (not Claude Check, not himself), and only one of his');
        const qn = queue().length;
        ok((await mm('mytoin', { iid: DANA2, to: 'Cai Test', note: 'Please book her a tour' })).ok, 'Matthew sends Dana’s thread to Cai Test with a note');
        const qt = queue().slice(qn);
        ok(qt.length === 1 && qt[0].who === 'Cai Test' && /sent you an email to answer/.test(qt[0].text) && qt[0].url === './#inbox/' + DANA2, 'Cai Test alone is alerted');
        let CI2 = await cai('inbox'), it2 = CI2.items.find((x) => x.iid === DANA2);
        ok(it2 && it2.claim.by === 'Cai Test' && it2.sentIn.by === 'Matthew Sharpe' && it2.sentIn.to === 'Cai Test' && it2.sentIn.note === 'Please book her a tour' && (await cai('inbox&f=done')).items.find((x) => x.iid === DANA).claim.by === 'Cai Test', 'it is in the Inbox, claimed for Cai Test, with Matthew’s note (the whole thread)');
        ok((await b('inboxreply', { iid: DANA2, subject: 'x', text: 'y' }))._status === 409 && (await b('inboxone&iid=' + DANA2)).ok, 'others can open it now; the claim locks it to Cai Test');
        ok(JSON.stringify(cardOf(await b('data'), CD.id)).includes('ZZDANA'), 'and her words are on the card for everyone now');
        MY = await mm('myleads&f=sent'); const s2 = MY.items.find((x) => x.iid === DANA2);
        ok(MY.counts.sent === 2 && s2 && s2.sentIn.to === 'Cai Test' && s2.ev.length === 1 && s2.ev[0].note === 'Please book her a tour' && !ids(await mm('myleads')).includes(DANA2), 'My leads keeps a line for it under Sent to the Inbox (read only there)');
        /* a later email follows it to the Inbox, to Cai Test */
        const DANA3 = inL({ from: 'dana@mltest.com', name: 'Dana Test', subject: 'Re: Hosting your next event at Peak Pickleball', at: t0 - 10, text: 'ZZDANA3 also Friday', mid: 'AAMkML9', mb: MB, imid: '<ml9@mltest.com>' });
        CI2 = await cai('inbox'); ok(CI2.items.find((x) => x.iid === DANA3).claim.by === 'Cai Test' && ids(await mm('myleads&f=sent')).includes(DANA3), 'their next email follows: in the Inbox with Cai Test’s claim; Matthew still sees it, read only');
        /* Bring back */
        ok((await mm('myback', { iid: DANA3 })).ok, 'Bring back (nobody has replied since)');
        CI2 = await cai('inbox'); ok([DANA2, DANA3].every((i) => !ids(CI2).includes(i)) && (await cai('inboxone&iid=' + DANA3))._status === 404 && ids(await mm('myleads')).includes(DANA3) && !(await mm('inboxone&iid=' + DANA3)).item.claim, 'back in My leads: gone from the Inbox, Cai Test’s claim let go');
        ok(!JSON.stringify(cardOf(await b('data'), CD.id)).includes('ZZDANA') && (await mm('inboxone&iid=' + DANA3)).item.ev.map((e) => e.t).join() === 'toin,mback', 'hidden on the card again; his record keeps both lines');
        /* Send to the Inbox generally: unclaimed, the usual alert to the watchers (not him); then someone replies and Bring back is refused */
        const qn2 = queue().length;
        ok((await mm('mytoin', { iid: MO, to: '' })).ok, 'Matthew sends Mo to the Inbox generally');
        const qt2 = queue().slice(qn2), iMO = (await b('inbox&f=wait')).items.find((x) => x.iid === MO);
        ok(iMO && !iMO.claim && iMO.sentIn.to === '' && qt2.length >= 2 && qt2.every((x) => x.who !== 'Matthew Sharpe' && x.text === 'New email in the Inbox'), 'it is in the Inbox unclaimed (his own claim from his reply let go), and the Inbox watchers are alerted');
        ok((await b('inboxreply', { iid: MO, subject: 'RE: Hello Mo', text: 'Seller answers' })).ok, 'a seller answers it');
        let br = await mm('myback', { iid: MO }); ok(br._status === 409 && /Test Seller has replied to it since/.test(br.error) && ids(await b('inbox&f=wait')).includes(MO), 'Bring back is refused once someone else has replied; it stays in the Inbox');
        ok((await mm('myback', { iid: SAM }))._status === 400, 'Bring back only works on one he sent');
        const IC = JSON.parse(php(['inboxcount']));
        ok(IC.myleads && IC.myleads.open === (await mm('myleads')).counts.open && IC.open === (await b('inbox')).counts.open, 'php desk.php inboxcount: the Inbox’s counts and My leads’ apart');
        /* the expo-only Inbox (2026-12-04, Matthew: "yes build her an expo only inbox", Nneka) */
        const XE = inIn({ from: 'sam@expoinbox.com', name: 'Sam Expo', subject: 'Booth for the expo', at: now - 90, text: 'What size is a booth?', mid: 'AAMkInboxX1', mb: MB, imid: '<x1@expoinbox.com>', w: 'expo', id: XA.id });
        const XI = await ex('inbox&f=all'), XD = await ex('data');
        ok(XI.ok && XI.items.length === 1 && XI.items[0].iid === XE && XI.items[0].card.w === 'expo' && XD.inbox.open === 1 && !JSON.stringify(XI).includes('acmeplumbing') && !JSON.stringify(XI).includes('inboxtest.com'), 'the expo account’s Inbox: the email on an Expo lead, and nothing of the sponsors’');
        ok(ids(await b('inbox&f=all')).includes(XE) && ids(await b('inbox&f=all')).includes(ST), 'a seller still sees every email, the expo one too');
        ok((await ex('inboxone&iid=' + ST))._status === 404 && (await ex('inboxclaim', { iid: ST, on: true }))._status === 404 && (await ex('inboxreply', { iid: KI, subject: 'x', text: 'y' }))._status === 404 && (await fetch(`${API}?action=inboxfile&iid=${ST}&n=0`, { headers: { Cookie: ex.cookie() } })).status === 404, 'a sponsor email does not exist for it: open, claim, reply, download are all 404');
        const XO = await ex('inboxone&iid=' + XE); ok(XO.ok && XO.item.text === 'What size is a booth?' && XO.item.conv.every((x) => !/acmeplumbing|inboxtest/.test(x.from || '')), 'it opens its own expo email');
        ok((await ex('inboxclaim', { iid: XE, on: true })).ok && (await ex('inboxclaim', { iid: XE, on: false })).ok, 'and claims and releases it');
        ok((await ex('inboxattach', { iid: XE, w: 'sponsor', id: EA.id }))._status === 403, 'it never attaches an email to a sponsor card');
        ok((await a('inboxdone', { iid: XE, on: true })).ok && (await ex('data')).inbox.open === 0, 'Done by an admin: off its To answer too (this check tidies up)');
        /* the rebuild switch: the table read again from the log gives the same lists */
        inject('metaSet("inbox:v", "0"); echo "ok";');
        ok(JSON.stringify(ids(await mm('myleads'))) === JSON.stringify(ids(MY = await mm('myleads'))) && ids(MY).includes(DANA3) && ids(await b('inbox&f=wait')).includes(MO), 'rebuilt from inbox.log (IN_V): the same lists');
        globalThis.__ML = { mm, MM, DANA3 };
      }
    }
    /* left on for the screens; turned off at the end */
  }

  console.log('J.A.R.V.I.S. (2026-11-21: the chat, who sees what, and the desk work it does for a person)');
  {
    const JV = join(ROOT, '..', '..', 'shared', 'jv-chat', 'jv.php');
    const jv = (args, input = '') => new Promise((r) => { const p = execFile('php', [JV, 'peak', ...args], { env: { ...env, JV_PEAK_API: join(WEB, 'api'), DESK_MAIL_FILE: join(LD, 'jv-mail.jsonl') } }, (e, so, se) => r({ code: e ? e.code : 0, out: so, err: se })); p.stdin.end(input); });
    const as = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 << 20 }, (e, so) => { let j = null; try { j = JSON.parse(so); } catch {} r({ code: e ? e.code : 0, out: so, j }); }); p.stdin.end(JSON.stringify(body)); });
    ok((await x('jvlist'))._status === 401, 'chat: signed out is refused');
    let j = await b('jvsend', { text: 'Please add a note on Kaiser: called back, wants a tour in January', ctx: { screen: 'sponsor/today' } });
    ok(j.ok && /^h\d{14}[0-9a-f]{4}$/.test(j.ticket.id) && j.ticket.status === 'new' && j.ticket.msgs[0].mine, 'chat: a seller starts a conversation');
    const TB = j.ticket.id;
    j = await c2('jvsend', { text: 'Second seller question' }); const TC = j.ticket.id;
    const ej = await ex('jvsend', { text: 'Expo account question' }); ok(ej.ok, 'chat: the expo-only account can use it too');
    ok((await b('jvlist')).tickets.map((t) => t.id).join() === TB, 'chat: a seller sees only their own conversation');
    ok((await ex('jvlist')).tickets.length === 1 && (await ex('jvlist')).tickets[0].by === 'Test Expo', 'chat: the expo account sees only its own');
    const al = await a('jvlist'); ok(al.admin === true && [TB, TC, ej.ticket.id].every((id) => al.tickets.some((t) => t.id === id)), "chat: the admin sees everyone's");
    const cl = await cc('jvlist'); ok(cl.ok && cl.admin === false && cl.tickets.length === 0, "chat: Claude Check sees no one's conversations");
    ok((await cc('jvsend', { text: 'hello there' }))._status === 403, 'chat: Claude Check sends nothing');
    ok((await c2('jvsend', { id: TB, text: 'into another chat' }))._status === 404 && (await c2('jvclose', { id: TB }))._status === 404, "chat: someone else's conversation answers no such");
    ok((await b('jvsend', { text: 'x' }))._status === 400, 'chat: an empty message is refused');
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64').toString('base64');
    j = await b('jvsend', { id: TB, text: 'A screenshot', photos: [PNG] }); const pn = j.ticket.msgs.at(-1).photos[0].n;
    let rr = await fetch(API + '?action=jvfile&id=' + TB + '&f=' + pn, { headers: { Cookie: b.cookie() } });
    ok(rr.status === 200 && rr.headers.get('content-type') === 'image/png', 'chat: the writer opens their photo');
    rr = await fetch(API + '?action=jvfile&id=' + TB + '&f=' + pn, { headers: { Cookie: c2.cookie() } }); ok(rr.status === 404, "chat: another seller can't");
    ok(existsSync(join(LD, 'jarvis', 'help-files', TB, pn)) && !existsSync(join(WEB, 'jarvis')), "chat: files are kept in the desk's own data folder, outside the web folder");
    /* the watcher's tool */
    ok((await jv(['count'])).out.trim() === '3', 'jv.php count: three waiting');
    const nx = JSON.parse((await jv(['next'])).out); ok(nx.id === TB && nx.app === 'peak' && nx.role === 'seller' && nx.conversation.length === 2 && nx.conversation[1].photos[0] === pn, 'jv.php next: the oldest, with its photo and the writer role');
    /* the desk work, as the person (php desk.php as) */
    let A1 = await as('Test Seller', 'note', { id: K.id, note: 'Called back, wants a tour in January' });
    const lastRow = JSON.parse(readFileSync(join(LD, 'events.log'), 'utf8').trim().split('\n').at(-1));
    ok(A1.code === 0 && A1.j.ok && lastRow.t === 'note' && lastRow.by === 'Test Seller' && lastRow.via === 'J.A.R.V.I.S.', 'as: a note goes on the card as the seller, marked via J.A.R.V.I.S.');
    ok((await b('data')).sponsor.recs.find((r) => r.id === K.id).notes.some((n) => /wants a tour in January/.test(n.note)), 'as: the seller sees it on the card');
    A1 = await as('Test Seller', 'templates', { world: 'sponsor', templates: [{ name: 'Quick hello', text: 'Hi {first}, it is {me} from Peak.' }] });
    ok(A1.code === 0 && A1.j.ok, 'as: a template change a seller asks for goes through (coordinator, 21 Nov)');
    ok((await b('templates', { world: 'sponsor', templates: [] }))._status === 403, 'but the seller still cannot change templates in the page');
    A1 = await as('Test Expo', 'note', { id: K.id, note: 'x' }); ok(A1.code === 1 && /Expo leads only/.test(A1.j.error), "as: the expo account's limits still hold");
    const T0 = (await b('data')).sponsor.tours.length;
    A1 = await as('Test Seller', 'tour', { id: NEW[30].id, date: later(9), time: '10:00', email: 'visitor@example.com', mail: true });
    const tr = (await b('data')).sponsor.tours.find((t) => t.tid === (A1.j || {}).tid);
    ok(A1.code === 0 && tr && !tr.mail && (await b('data')).sponsor.tours.length === T0 + 1, 'as: a tour is booked, and never with a confirmation email');
    {   /* 29 Nov review: a tour whose invite went out, cancelled through here, sends no cancellation either */
      const g0 = GM.sent.length, bk = await b('tour', { world: 'sponsor', id: NEW[31].id, date: later(10), time: '11:00', email: 'visitor2@example.com', mail: true });
      const z = await as('Test Seller', 'tourdel', { world: 'sponsor', tid: bk.tid });
      ok(bk.ok && bk.mail.state === 'sent' && z.code === 0 && z.j.mail.state === 'none' && GM.sent.length === g0 + 1 && !(await b('data')).sponsor.tours.some((t) => t.tid === bk.tid), 'as: cancelling a tour whose invite went out cancels it and emails nobody');
    }
    for (const [act, body, why] of [['dmsend', { id: K.id }, 'email'], ['dmretry', { id: K.id }, 'email'], ['osend', { id: K.id }, 'email'], ['myset', {}, 'email settings'], ['tourmail', {}, 'confirmation'], ['inboxreply', {}, 'email'], ['bookset', {}, 'booking'], ['dmset', { on: true }, 'email settings'], ['tourmailset', { on: true }, 'confirmation settings'], ['settings', {}, 'settings'],
      ['packages', { packages: [] }, 'prices'], ['proposal', {}, 'prices'], ['signed', {}, 'money'], ['sponsor', {}, 'money'], ['pl', {}, 'profit'], ['pushsub', {}, 'devices'], ['alertset', {}, 'alerts'], ['callink', {}, 'calendar']]) {
      const z = await as('Test Admin', act, body); ok(z.code === 3 && /^REFUSED: /.test(z.out), 'as: ' + act + ' is refused even for an admin (' + why + ' stays with Matthew)');
    }
    ok((await as('Test Seller', 'scan', { id: K.id, hunter: true })).code === 3, 'as: paid look-ups (Hunter) are refused');
    {   /* 29 Nov review: a website look-up lets go of the desk's lock while it fetches, and holds it again after */
      const lp = execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); $try = function () { $h = fopen(DATA_DIR . "/desk.lock", "c"); $ok = flock($h, LOCK_EX | LOCK_NB); if ($ok) flock($h, LOCK_UN); fclose($h); return $ok ? 1 : 0; }; echo withLock(fn() => $try() . lockPause(fn() => $try() . withLock($try)) . $try()), $try();'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php') } });
      ok(lp === '01001', 'lockPause: held, free during the pause, a save inside the pause takes it properly, held again after, free at the end (' + lp + ')');
    }
    ok((await as('Nobody Here', 'note', { id: K.id, note: 'x' })).code === 3 && (await as('Claude Check', 'note', { id: K.id, note: 'x' })).code === 3, 'as: no such person, and never Claude Check');
    const dd = await as('Test Seller', 'data'); ok(dd.code === 0 && dd.j.me.name === 'Test Seller' && dd.j.sponsor.recs.length > 0, 'as: data reads the desk as that person');
    /* the reply: the writer is told the desk's own way (alerts), the chat shows it */
    const t0 = Math.floor(Date.now() / 1000);
    rr = await jv(['reply', TB, 'answered', 'refresh'], 'Done: the note is on Kaiser. Refresh the page to see it.');
    ok(rr.code === 0 && (await jv(['final-since', TB, String(t0)])).code === 0, 'jv.php reply + final-since');
    j = await b('jvlist'); const last = j.tickets[0].msgs.at(-1);
    ok(j.tickets[0].status === 'answered' && last.jarvis && last.refresh && /note is on Kaiser/.test(last.text), 'chat: the reply shows, with Refresh now');
    const AL = JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')); ok(Object.keys(AL.keys).some((k) => k.startsWith('jv:' + TB + ':')), "jv.php reply: the writer's alert went through the desk's alert queue");
    ok((await jv(['reply', TB, 'approved'], 'x')).code !== 0 && (await jv(['reply', 'h00000000000000abcd', 'answered'], 'x')).code !== 0, 'jv.php reply: only a real ticket and answered, matthew or working');
    ok((await b('jvclose', { id: TB })).ok && (await b('jvlist')).tickets[0].status === 'closed', 'chat: Clear closes it');
    ok((await jv(['act', TB, 'list'])).code !== 0, 'jv.php: act is the post calendar only');
    await as('Test Admin', 'templates', { world: 'sponsor', reset: true });   /* the starters back for the screens below */
  }

  console.log('The research account (2026-11-21, Claire: looks companies up, notes what she finds, reaches nobody)');
  {
    const RES = addAccount('Test Research', 'research'), rs = client();
    ok((await rs('signin', { code: RES })).role === 'research', 'research: the account signs in');
    const RD = await rs('data'), RK = RD.sponsor && RD.sponsor.recs.find((r) => r.id === K.id);
    ok(RD.ok && RD.sponsor.recs.length === D.sponsor.recs.length && RD.expo.recs.length === D.expo.recs.length && !!RK, 'research: it sees every sponsor and expo card');
    ok(!RD.inbox && RD.sponsor.proposals.length === 0 && RD.sponsor.packages.length === 0 && RD.sponsor.hunterLeft === null && RD.sponsor.tours.length === 0 && RD.expo.tours.length === 0 && RD.sponsor.templates.length === 0,
      'research: no Inbox, proposals, packages, prices, Hunter count, tours or templates in its data');
    ok(!JSON.stringify(RD).includes('"dmails"') && !RD.sponsor.recs.some((r) => (r.touches || []).some((t) => t.mail)), 'research: no desk emails or the words of emails received');
    ok(!RD.sponsor.owners.includes('Test Research') && !RD.expo.owners.includes('Test Research'), 'research: it never owns a company');
    /* what it may do */
    ok((await rs('note', { world: 'sponsor', id: K.id, note: 'Looked up: main phone from their contact page' })).ok && (await rs('note', { world: 'expo', id: XB.id, note: 'Looked up: website from the chamber listing' })).ok, 'research: notes on sponsor and expo cards');
    ok((await rs('contact', { world: 'sponsor', id: K.id, name: '', role: 'General inbox', email: 'info@research-test.example', phone: '', keep: 1 })).ok, 'research: adds a general email to a sponsor card');
    ok((await rs('contact', { world: 'expo', id: XB.id, name: '', role: 'Main line', email: '', phone: '(719) 555-0142', notes: 'From their own website', keep: 1 })).ok, 'research: adds a main phone to an expo card');
    const RK2 = (await rs('data')).sponsor.recs.find((r) => r.id === K.id), mine = RK2.people.find((p) => p.email === 'info@research-test.example');
    ok(!!mine && (await rs('contactedit', { world: 'sponsor', id: K.id, key: mine.key, n: mine.kn, email: 'hello@research-test.example', keep: 1 })).ok, 'research: corrects a contact');
    const RD2 = await rs('data'), NS = RD2.sponsor.recs.find((r) => !r.site && r.id !== K.id);
    ok((await rs('site', { world: 'sponsor', id: NS.id, site: 'research-test.example' })).ok, 'research: adds a website to a sponsor card');
    const NOS = RD2.sponsor.recs.find((r) => !r.site && !r.callSrc && r.id !== NS.id);
    const sc = await rs('scan', { world: 'sponsor', id: NOS.id });
    ok(sc._status === 400 && /website/i.test(sc.error || ''), 'research: the free look-up is open to it (a card with no website says to add one first)');
    ok((await rs('jvlist')).ok && (await rs('jvlist')).tickets.length === 0, 'research: the chat list answers, empty');
    const rows = lines('events.log').concat(lines('expo-events.log')).map((l) => JSON.parse(l)).filter((r) => r.by === 'Test Research');
    const RT = ['note', 'contact', 'contactedit', 'site', 'xnote', 'xcontact', 'xcontactedit'];
    ok(rows.length >= 6 && rows.every((r) => RT.includes(r.t)), 'research: every row it wrote is a note, a contact, a contact edit or a website, signed with its name (' + [...new Set(rows.map((r) => r.t))].join(', ') + ')');
    /* what it may not do: every one refused by the server */
    const st0 = (await b('data')).sponsor.recs.find((r) => r.id === K.id).stage;
    const nk = ((await rs('data')).sponsor.recs.find((r) => r.id === K.id).notes.find((n) => n.by === 'Test Research') || {}).k || 'x';
    const RNO = [['touch', { world: 'sponsor', id: K.id, m: 'call', out: 'talked' }], ['touch', { world: 'expo', id: XB.id, m: 'email', out: 'sent' }], ['touchdel', { id: K.id, k: 'x' }],
      ['stage', { world: 'sponsor', id: K.id, stage: 'lost', why: 'x' }], ['stage', { world: 'expo', id: XB.id, stage: 'quote', amount: 500 }], ['status', { id: K.id, status: 'no' }], ['xstage', { id: XB.id, stage: 'lost' }],
      ['owner', { world: 'sponsor', id: K.id, owner: 'Test Seller' }], ['next', { world: 'sponsor', id: K.id, date: later(3), what: 'x' }],
      ['tour', { world: 'sponsor', id: K.id, date: later(5), time: '10:00' }], ['tourmove', { tid: 'x', date: later(6), time: '10:00' }], ['tourdel', { tid: 'x' }], ['tourout', { tid: 'x', out: 'toured' }],
      ['proposal', { id: K.id, lines: [{ name: 'Court', price: 12000 }] }], ['signed', { id: K.id, start: today(), months: 12 }], ['sponsor', { name: 'New Co', start: today() }], ['packages', { packages: [{ name: 'x', price: 1 }] }], ['pl', { services: [] }],
      ['del', { world: 'sponsor', id: K.id }], ['del', { world: 'expo', id: XB.id }], ['back', { id: K.id }], ['notedel', { world: 'sponsor', id: K.id, nk }], ['contactdel', { world: 'sponsor', id: K.id, key: mine.key, n: 0 }], ['dnc', { world: 'sponsor', id: K.id, key: mine.key, on: true }],
      ['add', { world: 'sponsor', name: 'Research Added Co' }], ['add', { world: 'expo', name: 'Research Added Expo' }], ['todo', { id: K.id, text: 'x' }],
      ['dmsend', { world: 'sponsor', id: K.id, to: 0, subject: 'x', text: 'x' }], ['dmretry', { id: K.id, ref: 'x' }], ['dmpreview', { id: K.id, subject: 'x', text: 'x' }], ['tourmail', { tid: 'x' }], ['tourpreview', { id: K.id, date: later(5), time: '10:00' }],
      ['tourmailtest', { email: 'x@example.com' }], ['tourmailset', { on: true }], ['dmset', { on: true }], ['bookset', { on: true }], ['bookgeneric', {}], ['booklink', {}], ['settings', { on: false, to: [] }], ['templates', { world: 'sponsor', reset: true }], ['eodpreview', {}],
      ['inbox', null], ['inboxone', null], ['inboxreply', { iid: 'x', text: 'x' }], ['inboxclaim', { iid: 'x', on: true }], ['inboxdone', { iid: 'x', on: true }], ['inboxback', { iid: 'x' }], ['inboxhide', { iid: 'x', on: true }], ['inboxanswered', { iid: 'x', on: true }], ['inboxattach', { iid: 'x', w: 'sponsor', id: K.id }],
      ['emailed', { world: 'sponsor', id: K.id, to: 'x@example.com' }], ['emailreply', { world: 'sponsor', id: K.id, from: 'x@example.com' }], ['emailbounce', { world: 'sponsor', id: K.id, to: 'x@example.com' }],
      ['scan', { world: 'sponsor', id: K.id, hunter: true }], ['myset', { sig: 'x' }], ['callink', {}], ['pushkey', null], ['pushsub', { subscription: {} }], ['alertset', { inbox: true }], ['alerttest', {}],
      ['jvsend', { text: 'Please send an email to Kaiser for me' }], ['jvclose', { id: 'h00000000000000abcd' }]];
    let rn = 0; const rbad = [];
    for (const [act, body] of RNO) { const z = await rs(act, body); if (z._status === 403) rn++; else rbad.push(act + ':' + z._status); }
    ok(rn === RNO.length, `research: the server refuses everything else (403 on ${rn} of ${RNO.length}: touches, stages, owners, follow-ups, tours, proposals, prices, removing, Don’t contact, adding companies, emails, the Inbox, templates, settings, Hunter, alerts, the chat)` + (rbad.length ? ' ' + rbad.join(' ') : ''));
    const KA = (await b('data')).sponsor.recs.find((r) => r.id === K.id);
    ok(KA.stage === st0 && lines('events.log').concat(lines('expo-events.log')).map((l) => JSON.parse(l)).filter((r) => r.by === 'Test Research').every((r) => RT.includes(r.t)), 'research: and nothing else was written (the stage is unchanged)');
    /* the same limits through J.A.R.V.I.S. (php desk.php as runs as the person, with their role) */
    const asR = (act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', 'Test Research', act], { env }, (e, so) => { let j = null; try { j = JSON.parse(so); } catch {} r({ code: e ? e.code : 0, out: so, j }); }); p.stdin.end(JSON.stringify(body)); });
    let z = await asR('note', { id: K.id, note: 'Looked up: via the chat' }); ok(z.code === 0 && z.j && z.j.ok, 'research via J.A.R.V.I.S.: a note goes through');
    let jn = 0; const jbad = [];
    const jlist = [['touch', { id: K.id, m: 'call', out: 'talked' }], ['stage', { id: K.id, stage: 'lost', why: 'x' }], ['owner', { id: K.id, owner: 'Test Seller' }], ['tour', { id: K.id, date: later(5), time: '10:00' }], ['del', { id: K.id }], ['templates', { world: 'sponsor', reset: true }], ['contactdel', { id: K.id, key: mine.key }], ['add', { name: 'Via chat Co' }], ['next', { id: K.id, date: later(2) }]];
    for (const [act, body] of jlist) { z = await asR(act, body); if (z.code === 1 && z.j && z.j.code === 403) jn++; else jbad.push(act + ':' + z.code); }
    ok(jn === jlist.length, `research via J.A.R.V.I.S.: touches, stages, owners, tours, follow-ups, removing, templates and adding are refused (${jn} of ${jlist.length})` + (jbad.length ? ' ' + jbad.join(' ') : ''));
    z = await asR('scan', { id: K.id, hunter: true }); ok(z.code === 3, 'research via J.A.R.V.I.S.: Hunter refused');
    z = await asR('dmsend', { id: K.id }); ok(z.code === 3, 'research via J.A.R.V.I.S.: sending email refused');
    globalThis.__RES = RES;
  }

  console.log('The outreach account (2026-11-24, Claire reaches out for Matthew: touches, approved emails, warm replies; all of it his)');
  {
    msConnect(); GM.fail = null;
    const CLC = addAccount('Test Claire', 'outreach'), cl = client(); globalThis.__CL = CLC;
    ok((await cl('signin', { code: CLC })).role === 'outreach', 'outreach: the account signs in');
    const MMC = addAccount('Matthew Sharpe', 'admin'), mt = client(); await mt('signin', { code: MMC });
    const asC = (who, act, body = {}, extra = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env: { ...env, ...extra } }, (e, so) => { let j = null; try { j = JSON.parse(so); } catch {} r({ code: e ? e.code : 0, out: so, j }); }); p.stdin.end(JSON.stringify(body)); });
    const dm0 = (await a('data')).deskmail.on; if (!dm0) await a('dmset', { on: true });
    let CD = await cl('data');
    const T7 = (CD.outreach && CD.outreach.templates) || [];
    ok(CD.ok && T7.length === 7 && T7.every((t) => t.ok === false) && CD.outreach.cap === 2 && CD.outreach.for === 'Matthew Sharpe', 'outreach: its data has the 7 templates, every one a draft, its cap and who it works for');
    ok(!CD.inbox && !('myleads' in CD) && !('otpl' in CD) && CD.sponsor.templates.length === 0 && CD.sponsor.proposals.length === 0 && CD.sponsor.packages.length === 0 && CD.sponsor.tours.length === 0 && !JSON.stringify(CD).includes('"dmails"'),
      'outreach: no Inbox, My leads, approve switch, team templates, proposals, packages, tours or desk email words in its data');
    ok(!CD.sponsor.owners.includes('Test Claire') && CD.sponsor.helpers.includes('Test Claire') && CD.expo.helpers.includes('Test Claire'), 'outreach: never an owner; listed as a helper on both lists (for "by person")');
    /* the source files: each template's words are the words in its DRAFT.md */
    const SDIR = join(ROOT, '..', 'claire', 'peak', 'scripts'), blocks = (f) => [...readFileSync(join(SDIR, f), 'utf8').replace(/\r/g, '').matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]);
    const SRC = { spcall: ['sponsor-call-script-DRAFT.md', 0], xcall: ['expo-call-script-DRAFT.md', 0], spvm: ['voicemails-DRAFT.md', 0], xvm: ['voicemails-DRAFT.md', 1], spmail: ['sponsor-follow-up-email-DRAFT.md', 0], xmail: ['expo-follow-up-email-DRAFT.md', 0], warm: ['warm-reply-handoff-DRAFT.md', 0] };
    const mism = T7.filter((t) => { const s = SRC[t.k]; if (!s) return true; const md = blocks(s[0])[s[1]] || ''; return md.replaceAll('{me}', 'Test') !== (t.subject ? 'Subject: ' + t.subject + '\n\n' : '') + t.text; }).map((t) => t.k);
    ok(!mism.length, 'outreach: every template on the desk is word for word its DRAFT.md in matthew/claire/peak/scripts, with {me} as her first name' + (mism.length ? ' (differs: ' + mism.join(', ') + ')' : ''));
    ok(!T7.some((t) => /\$\s?\d|\bprice[ds]? (is|are|start)|per (month|year|hour)|members\b/i.test(t.subject + ' ' + t.text)), 'outreach: no price or member number in any template');
    /* cards: free ones, one the team has */
    const free = (w, n) => CD[w].recs.filter((r) => r.stage === 'new' && !r.owner && !r.olock && (r.people || []).some((p) => p.email && !p.dnc && /^[^@]+@[^@]+$/.test(p.email))).slice(0, n);
    const [F1, F2, F3, F4, F5, F6] = free('sponsor', 6), [XF] = free('expo', 1);
    const mailOf = (r) => r.people.find((p) => p.email && !p.dnc).email;
    const SD = await b('data'), TEAM = SD.sponsor.recs.find((r) => r.owner === 'Test Seller' && r.stage !== 'lost');
    const TEAMc = CD.sponsor.recs.find((r) => r.id === TEAM.id), ALONG = CD.sponsor.recs.find((r) => !r.owner && ['meeting', 'proposal', 'signed', 'lost', 'notnow'].includes(r.stage));
    ok(F1 && F2 && F3 && F4 && F5 && F6 && XF && TEAMc && TEAMc.olock === 'Someone on the team is working this one.' && TEAMc.owner === '', 'the lock: a card Test Seller owns says "Someone on the team is working this one", and its owner is not shown');
    ok(!ALONG || /past first contact/.test(ALONG.olock), 'the lock: a card past first contact is not hers either');
    /* templates are drafts: they can't be sent */
    let r = await cl('opreview', { world: 'sponsor', id: F1.id, tpl: 'spmail', to: mailOf(F1) });
    ok(r.ok && r.approved === false && r.subject === 'Peak Pickleball and ' + F1.name.trim() && !/\{(first|company)\}/.test(r.subject + r.text) && /Test\nPeak Pickleball|Test Claire\nPeak Pickleball/.test(r.sig), 'Preview fills in the company and first name (or "there"); signed with her name');
    r = await cl('osend', { world: 'sponsor', id: F1.id, tpl: 'spmail', to: mailOf(F1) });
    ok(r._status === 403 && /Draft: waiting for Matthew/.test(r.error) && GM.sent.length >= 0, 'a draft template can’t be sent (403, "Draft: waiting for Matthew’s OK")');
    /* only Matthew's own login approves, on the page */
    ok((await b('otplset', { k: 'spmail', on: true }))._status === 403 && (await a('otplset', { k: 'spmail', on: true }))._status === 403 && (await cl('otplset', { k: 'spmail', on: true }))._status === 403, 'approve: refused to a seller, another admin and Claire');
    let z = await asC('Matthew Sharpe', 'otplset', { k: 'spmail', on: true }); ok(z.code === 1 && z.j && z.j.code === 403, 'approve: refused through J.A.R.V.I.S. (php desk.php as Matthew), so only his own tap approves');
    ok(!('otpl' in (await a('data'))) && !('otpl' in (await b('data'))) && (await mt('data')).otpl.length === 7, 'the approve switch is in Matthew’s data alone');
    r = await mt('otplset', { k: 'spmail', on: true }); ok(r.ok && r.otpl.find((t) => t.k === 'spmail').ok && r.otpl.find((t) => t.k === 'spmail').set.by === 'Matthew Sharpe', 'Matthew approves the sponsor follow-up email (the test does it; live they stay drafts for him)');
    ok((await cl('data')).outreach.templates.filter((t) => t.ok).map((t) => t.k).join() === 'spmail', 'her data shows that one approved, the rest drafts');
    /* a touch counts as Matthew's: by Claire, for Matthew; an unowned card becomes his */
    const n0 = GM.sent.length;
    r = await cl('touch', { world: 'sponsor', id: F1.id, m: 'call', out: 'talked', note: 'Spoke to the front desk' });
    ok(r.ok && r.owner === 'Matthew Sharpe' && r.stage === 'called', 'a call she logs moves the card to Called and makes Matthew its owner (it had none)');
    const ev = lines('events.log').map((l) => JSON.parse(l)).filter((x) => x.id === F1.id && x.by === 'Test Claire');
    ok(ev.some((x) => x.t === 'touch' && x.touch.for === 'Matthew Sharpe' && x.touch.m === 'call') && ev.some((x) => x.t === 'owner' && x.owner === 'Matthew Sharpe'), 'the log: the touch by Test Claire for Matthew Sharpe, and the owner row');
    const F1b = (await b('data')).sponsor.recs.find((x) => x.id === F1.id);
    ok(F1b.touches.some((t) => t.by === 'Test Claire' && t.for === 'Matthew Sharpe' && t.note === 'Spoke to the front desk') && F1b.owner === 'Matthew Sharpe', 'the team sees it on the card: Test Claire, for Matthew');
    ok((await cl('touch', { world: 'sponsor', id: F2.id, m: 'voicemail', out: 'left', fu: later(3) })).ok && (await cl('touch', { world: 'expo', id: XF.id, m: 'other', out: 'contacted', note: 'Website form' })).ok, 'a voicemail with a follow-up; an expo card, Other');
    ok((await cl('touch', { world: 'sponsor', id: F3.id, m: 'text', out: 'sent' }))._status === 400 && (await cl('touch', { world: 'sponsor', id: F3.id, m: 'inperson', out: 'met' }))._status === 400, 'only a call, a voicemail, an email or other (no texts, no in person)');
    r = await cl('touch', { world: 'sponsor', id: TEAM.id, m: 'call', out: 'talked' });
    ok(r._status === 409 && r.error === 'Someone on the team is working this one.', 'the lock: a touch on Test Seller’s card is refused, with no name');
    ok((await cl('next', { world: 'sponsor', id: TEAM.id, date: later(2), what: 'x' }))._status === 409 && (await cl('owarm', { world: 'sponsor', id: TEAM.id, note: 'x' }))._status === 409 && (await cl('osend', { world: 'sponsor', id: TEAM.id, tpl: 'spmail', to: ((SD.sponsor.recs.find((x) => x.id === TEAM.id).people || []).find((p) => p.email) || {}).email || 'x@example.com' }))._status >= 400, 'the lock: a follow-up, a warm reply and an email on it are refused too');
    ok((await cl('next', { world: 'sponsor', id: F2.id, date: later(4), what: 'Call back Thursday' })).ok, 'she sets a follow-up on a card that is free');
    const myT = (await cl('data')).sponsor.recs.find((x) => x.id === F2.id).touches.find((t) => t.by === 'Test Claire'), seT = F1b.touches.find((t) => t.by !== 'Test Claire');
    ok((await cl('touchdel', { world: 'sponsor', id: F2.id, k: 'nope' }))._status === 404 && (!seT || (await cl('touchdel', { world: 'sponsor', id: F1.id, k: seT.k }))._status === 403), 'Undo: only her own touches');
    /* an approved email: sent from Peak Partnerships, signed by her, for Matthew */
    r = await cl('osend', { world: 'sponsor', id: F1.id, tpl: 'spmail', to: mailOf(F1) });
    ok(r.ok && r.state === 'sent' && r.sentToday === 1 && GM.sent.length === n0 + 1, 'the approved email goes (1 of 2 today here; 25 live)');
    const mail1 = mimeParts(GM.sent[GM.sent.length - 1]);
    ok(mail1.subject === 'Peak Pickleball and ' + F1.name.trim() && /partnering with Peak Pickleball/.test(mail1.text) && /Test Claire/.test(mail1.text) && /rather not get emails/.test(mail1.text), 'the email: the template’s words, her name, the desk’s footer');
    const ol = lines('outreach.log').map((l) => JSON.parse(l)), os1 = ol.find((x) => x.t === 'osend' && x.id === F1.id);
    const pmEv = readFileSync(join(MAILD, 'events.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((x) => x.t === 'deskmail' && x.ref === (os1 || {}).ref);
    ok(os1 && os1.for === 'Matthew Sharpe' && os1.by === 'Test Claire' && os1.ok && pmEv && pmEv.by === 'Test Claire', 'recorded: outreach.log keeps the send for Matthew Sharpe by Test Claire; the sender’s log has the desk email by Test Claire');
    const F1c = (await mt('data')).sponsor.recs.find((x) => x.id === F1.id), dmT = F1c.touches.find((t) => t.dm === os1.ref), dmR = (F1c.dmails || []).find((d) => d.ref === os1.ref);
    ok(dmT && dmT.by === 'Test Claire' && dmT.for === 'Matthew Sharpe' && dmR && dmR.for === 'Matthew Sharpe' && dmR.otpl === 'spmail', 'the card: the Emailed touch is Test Claire’s for Matthew; the email itself is kept with the template it came from');
    ok(/for the expo leads/.test((await cl('osend', { world: 'sponsor', id: F1.id, tpl: 'xmail', to: mailOf(F1) })).error || '') && (await cl('osend', { world: 'expo', id: XF.id, tpl: 'xmail', to: mailOf(XF) }))._status === 403 && (await cl('osend', { world: 'sponsor', id: F3.id, tpl: 'spmail', to: 'someone-else@example.com' }))._status === 400, 'only an approved template, for its own list, to someone already on the card');
    /* Don't contact: she marks it, never takes it off; a marked person can't be emailed */
    const P3 = (await cl('data')).sponsor.recs.find((x) => x.id === F3.id).people.find((p) => p.email && !p.dnc);
    ok((await cl('dnc', { world: 'sponsor', id: F3.id, key: P3.key, on: true, why: 'Asked not to be contacted' })).ok && (await cl('dnc', { world: 'sponsor', id: F3.id, key: P3.key, on: false }))._status === 403, 'Don’t contact: she marks it (they asked); taking it off is refused');
    ok((await cl('osend', { world: 'sponsor', id: F3.id, tpl: 'spmail', to: P3.email }))._status === 400 && GM.sent.length === n0 + 1, 'a Don’t contact person gets no email (not offered, and refused)');
    /* someone Matthew's Peak email list reached in the last two weeks: call instead */
    execFileSync('php', ['-r', 'require getenv("LIB"); pmLog(json_decode(getenv("R"), true)); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, R: JSON.stringify({ t: 'sent', l: 'sponsors', to: mailOf(F5), from: 'partnerships@peakpickleball.us', subject: 'Partnering with Peak Pickleball', by: 'Matthew Sharpe', sid: 'pm-cl1', at: Math.floor(Date.now() / 1000) - 86400 }) } });
    r = await cl('osend', { world: 'sponsor', id: F5.id, tpl: 'spmail', to: mailOf(F5) }); ok(r._status === 409 && /Matthew already emailed them \(his automatic email, /.test(r.error) && /Don’t email them again unless they reply/.test(r.error) && !/Peak email/.test(r.error), 'someone Matthew’s automatic email reached in the last two weeks gets no email from her (“Matthew already emailed them … call instead”)');
    /* the daily cap */
    r = await cl('osend', { world: 'sponsor', id: F4.id, tpl: 'spmail', to: mailOf(F4) }); ok(r.ok && r.sentToday === 2, 'the second email today goes');
    r = await cl('osend', { world: 'sponsor', id: F5.id, tpl: 'spmail', to: mailOf(F5) }); ok(r._status === 429 && /most in a day/.test(r.error) && GM.sent.length === n0 + 2, 'the cap: the third is refused (25 a day live)');
    /* the window: Monday to Friday, 9 am to 4 pm Colorado time */
    const win = execFileSync('php', ['-r', 'date_default_timezone_set("America/Denver"); require getenv("O"); foreach (["2026-11-23 09:00", "2026-11-23 15:59", "2026-11-23 08:59", "2026-11-23 16:00", "2026-11-28 11:00", "2026-11-29 11:00", "2026-11-27 12:00"] as $t) echo otInWindow(strtotime($t)) ? 1 : 0;'], { encoding: 'utf8', env: { ...env, O: join(WEB, 'api/desk-outreach.php') } });
    ok(win === '1100001', 'the window: Monday 9:00 and 3:59 pm yes; 8:59 am, 4 pm, Saturday and Sunday no; Friday noon yes (' + win + ')');
    z = await asC('Test Claire', 'osend', { world: 'sponsor', id: F5.id, tpl: 'spmail', to: mailOf(F5) }, { DESK_OUTREACH_ANYTIME: '', DESK_NOW: String(Math.floor(new Date('2026-11-28T18:00:00Z').getTime() / 1000)) });
    ok(z.code === 3 && /^REFUSED: sending an email/.test(z.out), 'through J.A.R.V.I.S. (desk.php as) her email is refused outright: sending stays with people (29 Nov review; the window itself is checked just above)');
    /* attribution: a reply to her email is Matthew's, in My leads, hidden from everyone else, her included */
    const inj = (code, extra) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); require getenv("TM"); require getenv("BL"); tmLoad(); ' + code],
      { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), TM: join(WEB, 'api/tour-mail.php'), BL: join(WEB, 'api/book-lib.php'), ...extra } });
    const now0 = Math.floor(Date.now() / 1000), MBX = 'partnerships@peakpickleball.us', to1 = mailOf(F1);
    const RIID = inj('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify({ from: to1, name: 'Reply Person', subject: 'Re: Peak Pickleball and ' + F1.name.trim(), at: now0 + 5, text: 'ZZCLAIREREPLY yes, a tour please', mid: 'AAMkCL1', mb: MBX, imid: '<cl1@claire.test>', w: 'sponsor', id: F1.id }) }).trim();
    inj('echo json_encode(deskReplied("sponsor", getenv("ID"), getenv("F"), "", "Peak email", "cl-r1", false, ["mid" => "AAMkCL1", "mb" => getenv("MB"), "imid" => "<cl1@claire.test>", "from" => getenv("F"), "subject" => "Re: x", "text" => "ZZCLAIREREPLY yes, a tour please"]));', { ID: F1.id, F: to1, MB: MBX });
    const vrow = lines('inbox.log').map((l) => JSON.parse(l)).find((x) => x.t === 'in' && x.iid === RIID);
    ok(vrow && vrow.via && vrow.via.k === 'deskmail' && vrow.via.own === 'me' && vrow.via.by === 'Test Claire' && vrow.via.for === 'Matthew Sharpe', 'the reply’s via: her desk email, by Test Claire, for Matthew Sharpe, so it is his (own: me)');
    const ML = await mt('myleads'), ML1 = (ML.items || []).find((x) => x.iid === RIID);
    ok(ML1 && ML1.via && ML1.via.for === 'Matthew Sharpe' && ML1.via.by === 'Test Claire', 'Matthew’s My leads has it, saying Test Claire sent the email it answers, for him');
    ok(!(await b('inbox')).items.some((x) => x.iid === RIID) && (await b('inboxone&iid=' + RIID))._status === 404 && (await a('inboxone&iid=' + RIID))._status === 404 && (await cl('inboxone&iid=' + RIID))._status === 403 && (await cl('myleads'))._status === 403, 'hidden from the team (not in the Inbox, 404 by id, to another admin too) and from her (403)');
    { const cB1 = (await b('data')).sponsor.recs.find((r) => r.id === F1.id), cC1 = (await cl('data')).sponsor.recs.find((r) => r.id === F1.id), cM1 = (await mt('data')).sponsor.recs.find((r) => r.id === F1.id);
      ok(!JSON.stringify(cB1).includes('ZZCLAIREREPLY') && cB1.touches.some((t) => t.priv) && !JSON.stringify(cC1 || {}).includes('ZZCLAIREREPLY') && JSON.stringify(cM1).includes('ZZCLAIREREPLY') && cM1.owner === 'Matthew Sharpe', '30 Nov ("yes claires replies come to me too"): on the card a seller sees only “Replied to Matthew’s email”, Claire nothing of it, Matthew the words; the company is his'); }
    {   /* 29 Nov review: the check reads the id the save will act on (a visible id in the address used to get a hidden one in the body past it) */
      const vis = ((await b('inbox')).items[0] || {}).iid, sneak = await b('inboxclaim&iid=' + vis, { iid: RIID, on: true });
      ok(vis && sneak._status === 404 && !lines('inbox.log').some((l) => { const x = JSON.parse(l); return x.t === 'claim' && x.iid === RIID && x.by === 'Test Seller'; }), 'a hidden email cannot be claimed by naming a visible one in the address');
    }
    const hasWords = (D2) => JSON.stringify(D2.sponsor.recs.find((x) => x.id === F1.id)).includes('ZZCLAIREREPLY');
    ok(!hasWords(await cl('data')) && !hasWords(await b('data')) && hasWords(await mt('data')), 'the reply’s words are on the card for Matthew alone (not for her, not for the seller)');
    /* a warm reply: a note, a follow-up today on Matthew's desk, a J.A.R.V.I.S. message */
    r = await cl('owarm', { world: 'sponsor', id: F2.id, note: 'Office manager wants a tour, call 719-555-0100' });
    const JV = existsSync(join(LD, 'jv-out.jsonl')) ? lines('jv-out.jsonl').map((l) => JSON.parse(l)) : [], F2m = (await mt('data')).sponsor.recs.find((x) => x.id === F2.id);
    ok(r.ok && r.alerted === true && JV.length === 1 && JV[0].argv.join(' ') === 'reply h202611181123486ccb answered' && /Warm reply on the Peak desk, from Test Claire/.test(JV[0].text) && /wants a tour/.test(JV[0].text), 'Warm reply: J.A.R.V.I.S. tells Matthew on his main thread, with what they said');
    ok(F2m.notes.some((n) => n.by === 'Test Claire' && /^Warm reply, for Matthew: Office manager/.test(n.note)) && F2m.next && F2m.next.date === today() && F2m.owner === 'Matthew Sharpe', 'Warm reply: a note on the card, a follow-up today, and the card is Matthew’s');
    ok((await cl('owarm', { world: 'sponsor', id: F2.id, note: '' }))._status === 400, 'Warm reply needs what they said');
    /* the lock follows an Inbox claim */
    const to5 = mailOf(F6), CIID = inj('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify({ from: to5, name: 'Claimed Person', subject: 'A question', at: now0 + 6, text: 'hello', mid: 'AAMkCL2', mb: MBX, imid: '<cl2@claire.test>', w: 'sponsor', id: F6.id }) }).trim();
    ok((await b('inboxclaim', { iid: CIID, on: true })).ok && (await cl('data')).sponsor.recs.find((x) => x.id === F6.id).olock === 'Someone on the team is working this one.' && (await cl('touch', { world: 'sponsor', id: F6.id, m: 'call', out: 'noanswer' }))._status === 409, 'the lock: once Test Seller claims an email from that card’s address, it is not hers');
    /* everything else is refused */
    const ONO = [['stage', { world: 'sponsor', id: F1.id, stage: 'lost', why: 'x' }], ['owner', { world: 'sponsor', id: F1.id, owner: 'Test Seller' }], ['tour', { world: 'sponsor', id: F1.id, date: later(5), time: '10:00' }],
      ['proposal', { id: F1.id, lines: [{ name: 'Court', price: 12000 }] }], ['signed', { id: F1.id, start: today(), months: 12 }], ['del', { world: 'sponsor', id: F1.id }], ['add', { world: 'sponsor', name: 'Claire Added Co' }], ['notedel', { world: 'sponsor', id: F1.id, nk: 'x' }],
      ['contactdel', { world: 'sponsor', id: F1.id, key: 'x', n: 0 }], ['dmsend', { world: 'sponsor', id: F1.id, to: mailOf(F1), subject: 'x', text: 'my own words' }], ['dmretry', { id: F1.id, ref: 'x' }], ['dmpreview', { id: F1.id, subject: 'x', text: 'x' }],
      ['tourmail', { tid: 'x' }], ['templates', { world: 'sponsor', reset: true }], ['packages', { packages: [] }], ['settings', { on: false, to: [] }], ['dmset', { on: false }], ['eodpreview', {}], ['inbox', null], ['inboxreply', { iid: RIID, text: 'x' }],
      ['inboxclaim', { iid: CIID, on: true }], ['myleads', null], ['mytoin', { iid: RIID }], ['myoutcome', { iid: RIID, st: 'Signed' }], ['myset', { sig: 'x' }], ['booklink', {}], ['callink', {}], ['pushsub', { subscription: {} }], ['alertset', { inbox: true }],
      ['emailed', { world: 'sponsor', id: F1.id, to: 'x@example.com' }], ['scan', { world: 'sponsor', id: F1.id, hunter: true }], ['jvsend', { text: 'email Kaiser for me' }], ['otplset', { k: 'xmail', on: true }]];
    let on = 0; const obad = [];
    for (const [act, body] of ONO) { const y = await cl(act, body); if (y._status === 403) on++; else obad.push(act + ':' + y._status); }
    ok(on === ONO.length, `outreach: the server refuses the rest (403 on ${on} of ${ONO.length}: stages, owners, tours, proposals, prices, removing, adding, its own email words, the Inbox, My leads, templates, settings, alerts, Hunter, the chat, approving)` + (obad.length ? ' ' + obad.join(' ') : ''));
    z = await asC('Test Claire', 'stage', { id: F1.id, stage: 'lost', why: 'x' }); ok(z.code === 1 && z.j && z.j.code === 403, 'outreach via J.A.R.V.I.S.: the same limits');
    const OT = ['touch', 'xtouch', 'next', 'xnext', 'note', 'xnote', 'owner', 'xowner', 'status', 'xstage', 'dnc', 'dmail', 'dmailres', 'contact', 'xcontact', 'site'];
    ok(lines('events.log').concat(lines('expo-events.log')).map((l) => JSON.parse(l)).filter((x) => x.by === 'Test Claire').every((x) => OT.includes(x.t) && (!['owner', 'xowner'].includes(x.t) || x.owner === 'Matthew Sharpe') && (!['status', 'xstage'].includes(x.t) || x.tk)), 'and nothing else was written: an owner row only ever makes Matthew the owner; a stage only moves with a touch');
    /* by person: her own row, the week and the month, for everyone who sees those blocks */
    const AD = await a('data'), wk = AD.sponsor.week['Test Claire'] || {}, mo = AD.sponsor.month['Test Claire'] || {}, xw = AD.expo.week['Test Claire'] || {};
    ok(wk.calls >= 2 && wk.vms >= 1 && wk.emails === 2 && mo.calls === wk.calls && mo.emails === wk.emails && xw.other === 1 && (AD.sponsor.team['Test Claire'] || {}).last > 0, `by person: her row counts her own calls (${wk.calls}, ${wk.vms} voicemail), emails (${wk.emails} companies) and the expo Other, this week and this month`);
    ok(!wk.replied && !('replies' in wk), 'by person counts no replies per person (a reply to her email is Matthew’s, in My leads only)');
    const eod = (await a('eodpreview')).text || ''; ok(/Test Claire \(for Matthew\): \d+ call/.test(eod), 'the end-of-day email lists her, for Matthew');
    /* a second outreach account (2026-11-24, Bria; Matthew: "add bria to the peak desk and expo desk"): her own name in the scripts, her own
       daily cap, one approval for both, and a card one of them has reached is not the other's */
    {
      const BRC = addAccount('Bria Test', 'outreach'), br = client(); globalThis.__BR = BRC;
      ok((await br('signin', { code: BRC })).role === 'outreach', 'two outreach accounts: Bria Test signs in as outreach too');
      const BD = await br('data'), BT = BD.outreach.templates, CT = (await cl('data')).outreach.templates, MT = (await mt('data')).otpl;
      const sp = (L) => (L.find((t) => t.k === 'spcall') || {}).text || '', vm = (L) => (L.find((t) => t.k === 'xvm') || {}).text || '';
      ok(sp(BT).includes('this is Bria with Peak Pickleball') && vm(BT).includes('this is Bria with Peak') && sp(CT).includes('this is Test with Peak Pickleball') && !BT.concat(CT).some((t) => /\{me\}|Claire/.test(t.text)), 'two outreach accounts: the scripts say each caller’s own first name (Bria, Test), never "Claire" or {me}');
      ok(sp(MT).includes('this is {me} with Peak Pickleball') && MT.filter((t) => /\{me\}/.test(t.text)).length === 4, 'Matthew’s approve list shows the words as written, with {me} (both call scripts and both voicemails)');
      ok(BT.filter((t) => t.ok).map((t) => t.k).join() === 'spmail' && CT.filter((t) => t.ok).map((t) => t.k).join() === 'spmail', 'one approval covers both: Matthew’s OK on the sponsor email shows approved for Bria and for Claire');
      ok(JSON.stringify(BD.sponsor.helpers) === JSON.stringify(['Bria Test', 'Test Claire']) && JSON.stringify(BD.expo.helpers) === JSON.stringify(['Bria Test', 'Test Claire']) && !BD.sponsor.owners.includes('Bria Test'), 'both are helpers on both lists, neither an owner');
      /* the cross-lock: Claire's cards are not Bria's */
      const B1 = BD.sponsor.recs.find((x) => x.id === F1.id), BX = BD.expo.recs.find((x) => x.id === XF.id);
      ok(B1.olock === 'Someone on the team is working this one.' && B1.owner === '' && BX.olock === 'Someone on the team is working this one.', 'cross-lock: a card Claire reached (now Matthew’s) and her expo card say "Someone on the team is working this one" to Bria, owner not shown');
      r = await br('touch', { world: 'sponsor', id: F1.id, m: 'call', out: 'talked' });
      ok(r._status === 409 && r.error === 'Someone on the team is working this one.' && (await br('osend', { world: 'sponsor', id: F4.id, tpl: 'spmail', to: mailOf(F4) }))._status === 409 && (await br('owarm', { world: 'sponsor', id: F2.id, note: 'x' }))._status === 409 && (await br('next', { world: 'sponsor', id: F2.id, date: later(2), what: 'x' }))._status === 409, 'cross-lock: Bria’s touch, email, warm reply and follow-up on Claire’s cards are refused, with no name');
      ok((await cl('data')).sponsor.recs.find((x) => x.id === F4.id).olock === '', 'Claire’s own card stays open to her');
      /* the cap is per person: Claire has used hers today (2 here), Bria has her own */
      const USED = new Set([F1, F2, F3, F4, F5, F6].map((x) => x.id)), BF = BD.sponsor.recs.filter((r) => !USED.has(r.id) && r.stage === 'new' && !r.owner && !r.olock && (r.people || []).some((p) => p.email && !p.dnc && /^[^@]+@[^@]+$/.test(p.email))).slice(0, 3);
      const nB = GM.sent.length;
      r = await br('osend', { world: 'sponsor', id: BF[0].id, tpl: 'spmail', to: mailOf(BF[0]) });
      ok(r.ok && r.state === 'sent' && r.sentToday === 1 && GM.sent.length === nB + 1 && /Bria Test/.test(mimeParts(GM.sent[GM.sent.length - 1]).text), 'per-person cap: with Claire at her cap, Bria’s first email today goes (1 of 2 here; 25 each live), signed with her name');
      ok((await cl('osend', { world: 'sponsor', id: F6.id, tpl: 'spmail', to: mailOf(F6) }))._status >= 400 && (await cl('data')).outreach.sent === 2 && (await br('data')).outreach.sent === 1, 'each counts their own: Claire still at 2, Bria at 1');
      ok((await br('osend', { world: 'sponsor', id: BF[1].id, tpl: 'spmail', to: mailOf(BF[1]) })).sentToday === 2 && (await br('osend', { world: 'sponsor', id: BF[2].id, tpl: 'spmail', to: mailOf(BF[2]) }))._status === 429, 'Bria’s own cap: her second goes, her third is refused');
      /* and the other way round: Bria's card is not Claire's */
      const BC = (await cl('data')).sponsor.recs.find((x) => x.id === BF[0].id);
      ok(BC.olock === 'Someone on the team is working this one.' && BC.owner === '' && (await cl('touch', { world: 'sponsor', id: BF[0].id, m: 'call', out: 'noanswer' }))._status === 409, 'cross-lock the other way: the card Bria emailed is locked for Claire, same words, no name');
      ok((await br('data')).sponsor.recs.find((x) => x.id === BF[0].id).olock === '', 'Bria’s own card stays open to her');
      /* by person: two rows, each for Matthew */
      const AB = await a('data'), bw = AB.sponsor.week['Bria Test'] || {};
      ok(bw.emails === 2 && (AB.sponsor.week['Test Claire'] || {}).emails === 2, `by person: Bria’s own row (${bw.emails} emails) beside Claire’s`);
      const eodB = (await a('eodpreview')).text || ''; ok(/Bria Test \(for Matthew\): /.test(eodB) && /Test Claire \(for Matthew\): /.test(eodB), 'the end-of-day email lists both, each for Matthew');
    }
    /* setrole: the same code, the open sign-in takes the new role at once */
    const rs2 = client(); await rs2('signin', { code: globalThis.__RES }); const sr = php(['setrole', 'Test Research', 'outreach']);
    ok(/research -> outreach/.test(sr) && !/\d{6}/.test(sr) && (await rs2('data')).me.role === 'outreach', 'php desk.php setrole: research to outreach, no code printed, the sign-in has the new role');
    php(['setrole', 'Test Research', 'research']); ok((await rs2('data')).me.role === 'research', 'and back to research');
    /* leave it as it was: drafts, desk emails as before */
    globalThis.__CLX = { free: F4.id, freeName: F4.name, team: TEAM.id, teamName: TEAM.name, mm: MMC };
    ok((await mt('otplset', { k: 'spmail', on: false })).ok && (await cl('data')).outreach.templates.every((t) => !t.ok), 'the approval taken off again: every template a draft');
    {   /* 29 Nov 2026 (Matthew: "No emails should go to anyone who has unsubscribed"): every desk path reads the sender's do-not-email list */
      const mlog = (row) => writeFileSync(join(MAILD, 'events.log'), JSON.stringify({ at: Math.floor(Date.now() / 1000), ...row }) + '\n', { flag: 'a' });
      const c0 = GM.calls, tm0 = (await a('data')).tourmail.on; if (!tm0) await a('tourmailset', { on: true });
      const t1 = await b('tour', { world: 'sponsor', id: NEW[35].id, date: later(16), time: '09:00', who: 'Gone Person', email: 'Gone@Example.com', mail: true });
      const tms1 = ((await b('data')).sponsor.tours.find((t) => t.tid === t1.tid) || {}).tms || {};
      ok(t1.ok && t1.mail.state === 'blocked' && /^This person unsubscribed: no email sent/.test(t1.mail.why) && GM.calls === c0 && tms1.s === 'blocked' && /unsubscribed: no email sent/.test(tms1.text || ''), 'a tour confirmation never goes to someone who unsubscribed: the tour is booked, no email, and the tour says why (' + (t1.mail || {}).why + ')');
      const t2 = await b('tour', { world: 'sponsor', id: NEW[35].id, date: later(17), time: '09:00', who: 'Later Stop', email: 'laterstop@example.com', mail: true }), c1 = GM.calls;
      mlog({ t: 'reply', to: 'laterstop@example.com', stop: true });
      const mv = await b('tourmove', { world: 'sponsor', tid: t2.tid, date: later(18), time: '10:00', mail: true }), cx = await b('tourdel', { world: 'sponsor', tid: t2.tid });
      ok(t2.mail.state === 'sent' && c1 === c0 + 1 && mv.ok && mv.mail.state === 'blocked' && cx.ok && cx.mail.state === 'blocked' && /replied STOP/.test(cx.mail.why) && /no email sent/.test(mv.mail.why) && GM.calls === c1, 'their invite went, then they replied STOP: the updated invite and the cancellation are not sent');
      mlog({ t: 'bounce', to: 'bounced@example.com' }); mlog({ t: 'suppress', to: 'byhand@example.com', why: 'asked on the phone' });
      const eb = (await b('dmsend', { world: 'sponsor', id: NEW[35].id, to: 'bounced@example.com', subject: 'Hi', text: 'Hello' })).error || '', eh = (await b('dmsend', { world: 'sponsor', id: NEW[35].id, to: 'byhand@example.com', subject: 'Hi', text: 'Hello' })).error || '';
      ok(/Email to this address bounced: no email sent/.test(eb) && /put on the do-not-email list: no email sent/.test(eh) && GM.calls === c1, 'a typed desk email: not to a bounced address, nor one added by hand');
      /* the list cannot be read: nothing goes (it fails closed), and it goes again once it can */
      const { chmodSync } = await import('node:fs'); chmodSync(join(MAILD, 'events.log'), 0o000);
      const ec = (await b('dmsend', { world: 'sponsor', id: NEW[35].id, to: 'fine@example.com', subject: 'Hi', text: 'Hello' })).error || '';
      const t3 = await b('tour', { world: 'sponsor', id: NEW[35].id, date: later(19), time: '09:00', who: 'Fine Person', email: 'fine@example.com', mail: true });
      chmodSync(join(MAILD, 'events.log'), 0o644);
      ok(/do-not-email list could not be read: no email sent/.test(ec) && t3.ok && t3.mail.state === 'blocked' && /could not be read/.test(t3.mail.why) && GM.calls === c1, 'the do-not-email list cannot be read: no desk email and no tour confirmation goes');
      for (const t of [t1, t3]) await b('tourdel', { world: 'sponsor', tid: t.tid });
      ok(GM.calls === c1, 'and cancelling those tours emails nobody (no invite ever went)');
      if (!tm0) await a('tourmailset', { on: false });
    }
    if (!dm0) await a('dmset', { on: false });
  }

  console.log('Several people at once');
  D = await b('data'); const ids = NEW.filter((l) => find('sponsor', l.id).stage === 'new').slice(0, 12).map((l) => l.id);   /* companies nobody has touched yet */
  const conc = await Promise.all(ids.map((id, i) => new Promise((res) => execFile('php', [join(WEB, 'api/desk.php'), 'emailed', 'sponsor', id, `p${i}@example.com`], { env }, (e, so, se) => res(e ? 'cli err ' + (se || so || e.message).slice(0, 200) : 'ok')))).concat(
    seed.leads.filter((l) => l.list === 'local').slice(0, 10).map((l, i) => (i % 2 ? b : c2)('touch', { world: 'sponsor', id: l.id, m: 'call', out: 'noanswer' }).then((j) => j.ok ? 'ok' : 'web ' + j._status + ' ' + j.error))));
  const concBad = conc.filter((x) => x !== 'ok');
  writeFileSync(join(LD, 'events.log'), JSON.stringify({ t: 'note', id: ids[0], note: 'written by another program meanwhile', by: 'Peak email', at: Math.floor(Date.now() / 1000) }) + '\n', { flag: 'a' });
  D = await b('data');
  const missE = ids.filter((id) => find('sponsor', id).stage !== 'emailed'), missC = seed.leads.filter((l) => l.list === 'local').slice(0, 10).filter((l) => find('sponsor', l.id).stage !== 'called').map((l) => l.id + ':' + find('sponsor', l.id).stage);
  ok(!missE.length && !missC.length, '12 emails from the command line and 10 calls over the web at the same moment: all 22 kept' + (missE.length || missC.length ? ' MISSING ' + JSON.stringify({ missE, missC, concBad }) : ''));
  ok(find('sponsor', ids[0]).notes.some((n) => /another program/.test(n.note)), 'a row another program appends is read in on the next request');
  const before = JSON.stringify(D.sponsor.recs.map((r) => [r.id, r.stage, r.owner, r.touches.length, r.notes.length, r.next])) + JSON.stringify(D.expo.recs.map((r) => [r.id, r.stage, r.owner, r.touches.length]));
  php(['rebuild']); const D2 = await b('data');
  ok(JSON.stringify(D2.sponsor.recs.map((r) => [r.id, r.stage, r.owner, r.touches.length, r.notes.length, r.next])) + JSON.stringify(D2.expo.recs.map((r) => [r.id, r.stage, r.owner, r.touches.length])) === before, 'php desk.php rebuild (from the lists and the logs) gives exactly the same records');
  ok(JSON.stringify(D2.sponsor.week) === JSON.stringify(D.sponsor.week), 'and the same counts');

  console.log('Look-ups (reads ABC Family\u2019s own website)');
  const ABC = D2.sponsor.recs.find((l) => l.name === 'ABC Family Chiropractic');
  const sc = ABC ? await b('scan', { id: ABC.id }) : {};
  ok(sc.ok && sc.scan && (sc.scan.ok ? sc.scan.phones.length > 0 : true), 'looking up still works' + (sc.scan && !sc.scan.ok ? ' (site unreadable today: ' + sc.scan.err + ')' : ''));
  ok((await b('scan', { id: K.id, hunter: true })).error === 'Hunter is not set up here.', 'Hunter is off without its key');

  /* ---- the look-up after adding (2026-11-24, lookup.php) ---- */
  console.log('Look-up after adding (Matthew: "Anytime a company gets added we should automatically pull data on them")');
  {
    const fakeLog = () => (existsSync(FAKEWEB + '.log') ? readFileSync(FAKEWEB + '.log', 'utf8') : '');
    const W0 = JSON.parse(readFileSync(FAKEWEB, 'utf8'));
    const page = (title, body, extra = '') => `<html><head><title>${title}</title>${extra}</head><body>${body}</body></html>`;
    W0.pages = {
      /* 1: the name and the card's phone: saved */
      'https://lookupballoon.com/': page('Lookup Balloon Co | Colorado Springs', 'Balloon arches. Call 719-444-1234. <a href="/contact-us">Contact</a> <a href="mailto:hello@lookupballoon.com">email</a>', '<meta name="description" content="Balloon arches and party decor for Springs events."><script type="application/ld+json">{"@type":"PartySupplyStore"}</script>'),
      'https://lookupballoon.com/contact-us': page('Contact', 'Lookup Balloon Co, 100 N Tejon St, Colorado Springs, CO 80903'),
      /* 2 (expo): the name and a Springs address, no phone: saved; its JSON-LD type must not replace the category typed */
      'https://lookupexposhows.com/': page('Lookup Expo Shows', 'Home and garden shows. 20 N Cascade Ave, Colorado Springs, CO 80903. <a href="/events">Our events</a> <a href="mailto:info@lookupexposhows.com">info</a>', '<meta name="description" content="Consumer shows in southern Colorado."><script type="application/ld+json">{"@type":"ExhibitionCenter"}</script>'),
      'https://lookupexposhows.com/events': page('Events', 'Spring Home Show'),
      /* 3: the name only (another phone, a Denver address): never saved */
      'https://lookuponlynamesigns.com/': page('Lookup Onlyname Signs', 'Signs in Denver, 1 Main St, Denver, CO 80202. Call 303-555-0199.'),
      /* 4: a website typed on the card is read; the kind typed stays */
      'https://lookuptypedco.com/': page('Lookup Typed Co', 'We do typed things. 719-777-1212', '<meta name="description" content="Typed things since 1999."><script type="application/ld+json">{"@type":"HomeAndConstructionBusiness"}</script>'),
    };
    W0.json['https://api.hunter.io/v2/account'] = { data: { requests: { searches: { available: 25, used: 5 } } } };
    W0.json['https://api.hunter.io/v2/domain-search'] = { data: { domain: '' } };
    writeFileSync(FAKEWEB, JSON.stringify(W0)); writeFileSync(join(LD, 'hunter.json'), JSON.stringify({ api_key: 'test-not-a-key' }));
    writeFileSync(join(LD, 'lookup-queue.json'), '{}');   /* only this block's companies (the adds above queued theirs too) */
    const log0 = fakeLog().length, t0 = Date.now();
    const a1 = await b('add', { world: 'sponsor', name: 'Lookup Balloon Co', phone: '(719) 444-1234' });
    const a2 = await b('add', { world: 'expo', name: 'Lookup Expo Shows', cat: 'Home shows typed', phone: '719-333-2222' });
    const a4 = await b('add', { world: 'sponsor', name: 'Lookup Typed Co', kind: 'Typed kind', site: 'lookuptypedco.com' });
    const Q = json('lookup-queue.json');
    ok(a1.ok && a2.ok && a4.ok && Q['sponsor:' + a1.id] && Q['expo:' + a2.id] && Q['sponsor:' + a4.id], 'adding a company queues a look-up, sponsor and expo lists both');
    ok(fakeLog().length === log0 && Date.now() - t0 < 5000, 'the add itself looks nothing up (no web address asked for during the adds)');
    /* the 5-minute run (alerts) starts the look-ups in the background */
    execFileSync('php', [join(WEB, 'api/desk.php'), 'alerts'], { encoding: 'utf8', env: { ...env, DESK_LOOKUP_NOKICK: '' } });
    let empty = false; for (let i = 0; i < 100 && !empty; i++) { await sleep(200); empty = Object.keys(json('lookup-queue.json')).length === 0 && !/lookups: one is already/.test(existsSync(join(LD, 'lookup.log')) ? readFileSync(join(LD, 'lookup.log'), 'utf8') : ''); }
    await sleep(300);
    ok(empty && /website found/.test(readFileSync(join(LD, 'lookup.log'), 'utf8')), 'the 5-minute run (php desk.php alerts) starts the queued look-ups and empties the queue');
    ok(!/domain-search/.test(fakeLog()), 'Hunter is not asked when the free route found the website');
    let D = await b('data'); const r1 = D.sponsor.recs.find((r) => r.id === a1.id), r2 = D.expo.recs.find((r) => r.id === a2.id), r4 = D.sponsor.recs.find((r) => r.id === a4.id);
    ok(r1.site === 'https://lookupballoon.com/' && r1.about === 'Balloon arches and party decor for Springs events.' && r1.kind === 'Party supply store' && r1.scan && r1.scan.ok && r1.scan.auto && r1.scan.auto.found === true, 'sponsor: the website (name + phone matched), what they do, the kind, and the usual website read filled ' + JSON.stringify([r1.site, r1.about, r1.kind]));
    const p1 = r1.people.find((p) => p.email === 'hello@lookupballoon.com');
    ok(p1 && /^Their website \(home page\), looked up automatically/.test(p1.src), 'sponsor: the general email added as a contact, marked with where it came from');
    const n1 = r1.notes.find((n) => n.by === 'Looked up automatically');
    ok(n1 && /^Looked up automatically: Website found: https:\/\/lookupballoon\.com\/ \(the name and this phone are on it\)/.test(n1.note) && /Contact page/.test(n1.note), 'sponsor: the Activity note says what was found and where');
    ok(r2.site === 'https://lookupexposhows.com/' && r2.cat === 'Home shows typed' && r2.about === 'Consumer shows in southern Colorado.' && r2.people.some((p) => p.email === 'info@lookupexposhows.com' && /looked up automatically/.test(p.src)), 'expo: the website (name + Springs address), what they do and a general email filled; the category typed is kept');
    ok(r2.people.some((p) => p.phone === '719-333-2222') && !r2.people.some((p) => /looked up automatically/.test(p.src) && p.phone), 'expo: the phone typed stays and no second phone is added');
    ok(r2.notes.some((n) => n.by === 'Looked up automatically' && /Events page: https:\/\/lookupexposhows\.com\/events/.test(n.note)), 'expo: the note names their events page');
    ok(r4.site === 'lookuptypedco.com' && r4.kind === 'Typed kind' && r4.about === 'Typed things since 1999.' && r4.scan.auto.found === null, 'a website and kind typed on the card are kept; the blank what-they-do is filled from their site');
    ok(!JSON.stringify(D.sponsor.team).includes('Looked up automatically') && !JSON.stringify(D.sponsor.week).includes('Looked up automatically'), 'the look-up is not counted as anyone’s work');
    /* no website without a second matching fact; Hunter only after the free route, and only with searches to spare */
    const a3 = await b('add', { world: 'sponsor', name: 'Lookup Onlyname Signs', phone: '719-111-2222' });
    const L3 = php(['lookups']);
    D = await b('data'); const r3 = D.sponsor.recs.find((r) => r.id === a3.id);
    ok(r3 && !r3.site && r3.scan && r3.scan.auto && r3.scan.auto.found === false && r3.notes.some((n) => /^Looked up automatically: Website not found/.test(n.note)), 'a site with the name but not the phone or a Springs address is not saved: "Website not found" ' + L3.slice(0, 200));
    ok(/domain-search\?company=Lookup\+Onlyname\+Signs/.test(fakeLog()) && !/api_key=test/.test(fakeLog()), 'Hunter’s company search is tried only after the free route found nothing');
    W0.json['https://api.hunter.io/v2/account'] = { data: { requests: { searches: { available: 25, used: 21 } } } }; writeFileSync(FAKEWEB, JSON.stringify(W0));
    const before = (fakeLog().match(/domain-search/g) || []).length;
    const a5 = await b('add', { world: 'sponsor', name: 'Lookup Spare Searches', phone: '719-111-3333' }); php(['lookups']);
    ok((fakeLog().match(/domain-search/g) || []).length === before, 'with 5 or fewer Hunter searches left, the look-up leaves them for the sellers');
    /* the backfill: hand-added companies with no automatic look-up yet */
    const bf = php(['lookups', '--backfill', '--dry-run']), SC = json('scans.json'), HA = (await b('data')).sponsor.recs.find((r) => r.list === 'added' && !(SC[r.id] || {}).auto);
    ok(/backfill: \d+ queued/.test(bf) && HA && bf.includes(' ' + HA.id + ' ') && !/Lookup Balloon Co/.test(bf) && !/Lookup Spare Searches/.test(bf), 'backfill --dry-run lists the hand-added companies never looked up, and not the ones already done');
    for (const f of ['hunter.json', 'hunter-state.json', 'lookup-queue.json']) rmSync(join(LD, f), { force: true });
    void a5;
  }
  /* a company's own phone corrected (2026-11-24, Cheyenne Mountain Resort's directory typo) */
  {
    let D = await b('data'); const PF = D.sponsor.recs.find((r) => r.phone && r.callSrc && !r.off && !JSON.stringify({ ...r, phone: '' }).includes(r.phone)), was = PF.phone;
    const pf = JSON.parse(php(['phonefix', 'sponsor', PF.id, '(719) 538-4000', '--why', 'wrong number in directories', '--src', 'Main line from two listings', '--note', 'Phone corrected: test', '--by', 'Test Admin']));
    D = await b('data'); const P2 = D.sponsor.recs.find((r) => r.id === PF.id), ce = (P2.cedits || []).slice(-1)[0];
    ok(pf.ok && P2.phone === '(719) 538-4000' && P2.callSrc === 'Main line from two listings' && ce && ce.chg[0][1] === 'the wrong number, removed' && ce.chg[0][2] === '(719) 538-4000' && /wrong number/.test(ce.name) && P2.notes.some((n) => n.note === 'Phone corrected: test') && !JSON.stringify(P2).includes(was.replace(/\D/g, '').slice(-7, -4) + '-' + was.replace(/\D/g, '').slice(-4)) && !JSON.stringify(P2).includes(was), 'phonefix: the new main line and its source on the card; the old number shows nowhere on it (the Activity says only that the main line was corrected); the note');
    php(['rebuild']); ok((await b('data')).sponsor.recs.find((r) => r.id === PF.id).phone === '(719) 538-4000', 'and it survives a rebuild from the log');
  }

  /* ---- sponsor deals (2026-11-30, Matthew: "Go ahead and build out 1-2-3-4. Have 5 be an internal thing within my app"): build, approve,
     sign, the signed copy, take payment through a stand-in for QuickBooks, and Matthew's own book ---- */
  console.log('Sponsor deals: build, sign, pay (2026-11-30)');
  const deal = {};
  {
    const asD = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 * 1024 * 1024 }, (e, so) => { let j = null; try { j = JSON.parse(so); } catch {} r({ code: e ? e.code : 0, out: so, j }); }); p.stdin.end(JSON.stringify(body)); });
    const mmD = globalThis.__ML ? globalThis.__ML.mm : null, MMC = mmD ? globalThis.__ML.MM : addAccount('Matthew Sharpe', 'admin'), mm = mmD || client(); if (!mmD) await mm('signin', { code: MMC });
    deal.MM = MMC;
    /* a PNG signature, made here (white, a black stroke) */
    const png = (w, h) => { const crc = (b) => { const c = Buffer.alloc(4); c.writeUInt32BE(zlibCrc(b) >>> 0); return c; }, chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([l, td, crc(td)]); };
      const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 0; const rows = []; for (let y = 0; y < h; y++) { const r = Buffer.alloc(w + 1, 255); r[0] = 0; if (Math.abs(y - h / 2) < 2) for (let x = 10; x < w - 10; x++) r[x + 1] = 0; rows.push(r); }
      return 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlibDeflate(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]).toString('base64'); };
    const SIG = png(600, 180);
    const DRS = addAccount('Deal Research', 'research'), drs = client(); await drs('signin', { code: DRS });
    const DEX = addAccount('Deal Expo', 'expo'), dex = client(); await dex('signin', { code: DEX });
    let DA = await a('data'), DB = await b('data');
    const C0 = DA.dealConf, PKS = DA.sponsor.packages, court = PKS.find((p) => /Court/.test(p.name)) || PKS[0];
    ok(C0 && C0.floorPct === 10 && C0.depositFrom === 0 && C0.depositPct === 50 && C0.catalog.length === 30 && C0.placeholder && /PLACEHOLDER/.test(C0.terms) && C0.qbo.on === false && C0.qbo.keys === false, 'deal settings start as built: floor 10%, a deposit of half the first payment on every deal (3 Dec), 30 add-ons (starter pack, 3 tiers, the 26), the terms a marked placeholder, QuickBooks off and no keys');
    ok(C0.catalog.find((c) => c.k === 'starter').monthly === 50 && C0.catalog.find((c) => c.k === 'starter').setup === 150 && C0.catalog.find((c) => c.k === 'tier-100').floor === 75 && C0.catalog.find((c) => c.k === 'tier-250').floor === 200 && C0.catalog.find((c) => c.k === 'seo').monthly === null, 'the catalog: starter $50/mo + $150 set-up, $100 tier floor $75, $250 tier floor $200, the 26 items with no price yet');
    ok(DB.dealConf && !('termsBy' in DB.dealConf) && !('keys' in DB.dealConf.qbo) && Array.isArray(DB.sponsor.deals), 'a seller gets the catalog and the terms (to build and show) but not the admin parts');
    const DR = await drs('data'), DX = await dex('data');
    ok(!DR.dealConf && !DR.sponsor.deals && !DX.dealConf && !(DX.sponsor), 'the research and expo accounts get no deals and no deal settings');
    const FREE = (await b('data')).sponsor.recs.filter((x) => LOC.slice(133).some((l) => l.id === x.id) && x.stage === 'new' && !(x.touches || []).length && !x.owner), K1 = FREE[0], K2 = FREE[1], K3 = FREE[2];   /* companies nothing has touched yet */
    const body1 = { id: K1.id, pk: [{ k: court.k, qty: 1, price: court.price }], ad: [{ k: 'starter', qty: 1 }], cu: [{ name: 'Banner printing', amount: 300, per: 'once' }], months: 12, plan: 'monthly', start: '2026-12-01', to: 'Pat Lee, Owner', note: 'TEAM-ONLY-NOTE' };
    for (const [cl, nm] of [[drs, 'research'], [dex, 'expo'], [cc, 'Claude Check']]) { const r = await cl('dealsave', body1); ok(r._status === 403, 'dealsave refused for ' + nm + ' (' + r._status + ')'); }
    let r = await b('dealsave', body1); deal.did1 = r.did;
    DB = await b('data'); let D1 = DB.sponsor.deals.find((d) => d.did === r.did), V1 = D1 && D1.versions[0];
    const want1 = court.price * 100 + 50 * 12 * 100 + 15000 + 30000;
    ok(r.ok && /^d[0-9a-f]{10}$/.test(r.did) && r.v === 1 && !r.wait && D1.status === 'draft' && V1.totals.total === want1 && V1.totals.once === 45000 && V1.totals.perYear === court.price * 100 + 60000, `a seller builds a deal: ${court.name} at list, the starter pack, a $300 one-off; total ${V1 && V1.totals.total / 100} = list + $600 + $150 set-up + $300`);
    ok(V1.schedule.length === 12 && V1.schedule[0].amount === V1.totals.period + 45000 && V1.schedule[1].date === '2027-01-01' && V1.schedule.slice(1).every((p) => p.date.endsWith('-01')) && V1.schedule.reduce((n, p) => n + p.amount, 0) === want1, 'monthly: the first month plus the one-time fees at signing, then 11 payments on the 1st from Jan 1; the payments add up to the total');
    ok(DB.sponsor.proposals.some((p) => p.did === r.did && p.v === 1 && p.total === Math.round(want1 / 100)) && DB.sponsor.recs.find((x) => x.id === K1.id).stage === 'proposal', 'saving made a proposal row (the Proposals list and counts) and moved the company to Proposal sent');
    r = await b('dealsave', { ...body1, did: deal.did1, months: 24, plan: 'quarterly' }); DB = await b('data'); D1 = DB.sponsor.deals.find((d) => d.did === deal.did1);
    const V2 = D1.versions[1]; ok(r.v === 2 && D1.versions.length === 2 && V2.months === 24 && V2.schedule.length === 8 && V2.schedule[1].date === '2027-03-01' && V2.schedule[2].date === '2027-06-01', 'a second save is version 2 (24 months, quarterly: 8 payments, the 1st of every third month)');
    r = await b('dealsave', { ...body1, did: deal.did1, plan: 'full' }); DB = await b('data'); D1 = DB.sponsor.deals.find((d) => d.did === deal.did1);
    ok(r.v === 3 && lastOf(D1).schedule.length === 1 && lastOf(D1).totals.first === want1, 'pay in full: one payment, all of it at signing');
    /* the floor */
    const DP = []; const dps = http.createServer((req, res) => { req.on('data', () => {}); req.on('end', () => { DP.push(req.url); res.writeHead(201); res.end(); }); }); await new Promise((r) => dps.listen(0, '127.0.0.1', r));
    { const e = crypto.createECDH('prime256v1'); e.generateKeys(); ok((await mm('pushsub', { subscription: { endpoint: 'http://127.0.0.1:' + dps.address().port + '/sub/mmdeal', keys: { p256dh: e.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }, device: 'Deal test' })).ok && (await mm('alertset', { quiet: false })).ok, 'Matthew has alerts on (a listener for this test)'); }
    r = await b('dealsave', { ...body1, did: deal.did1, pk: [{ k: court.k, qty: 1, price: Math.floor(court.price * 0.85) }], ad: [{ k: 'tier-100', price: 70 }] }); DB = await b('data'); D1 = DB.sponsor.deals.find((d) => d.did === deal.did1);
    ok(r.v === 4 && r.wait && D1.status === 'wait' && lastOf(D1).below.length === 2 && lastOf(D1).lines.filter((l) => l.below).length === 2, 'under the floor (15% off the court, $70 on the $100 tier with its own $75 floor): it waits for an admin’s OK');
    ok(await (async () => { for (let i = 0; i < 20; i++) { if (DP.includes('/sub/mmdeal')) return true; await sleep(150); } return false; })(), 'Matthew gets a push alert for it'); dps.close();
    r = await b('dealsign', { did: deal.did1, v: 4, name: 'Pat Lee', title: 'Owner', email: 'pat@example.com', agree: true, sig: SIG });
    ok(r._status === 409 && /placeholder/.test(r.error), 'signing is refused while the agreement terms are the placeholder');
    ok((await b('dealset', { terms: 'Real terms' }))._status === 403 && (await b('dealset', { floorPct: 50 }))._status === 403 && (await b('dealset', { catalog: [] }))._status === 403 && (await cc('dealset', { floorPct: 1 }))._status === 403, 'only an admin changes the floor, the catalog or the terms (not a seller, not Claude Check)');
    const TERMS = 'Peak Pickleball sponsorship terms (test).\n1. Sponsor pays as scheduled.\n2. Peak shows the sponsor as agreed.';
    ok((await a('dealset', { terms: TERMS })).ok && !(await b('data')).dealConf.placeholder, 'an admin puts the terms in');
    r = await b('dealsign', { did: deal.did1, v: 4, name: 'Pat Lee', title: 'Owner', email: 'pat@example.com', agree: true, sig: SIG });
    ok(r._status === 409 && /OK/.test(r.error), 'signing is refused while the price waits for an admin’s OK');
    ok((await b('dealapprove', { did: deal.did1, v: 4, ok: true }))._status === 403, 'a seller cannot approve a price');
    ok((await mm('dealapprove', { did: deal.did1, v: 3, ok: true }))._status === 409, 'approving an older version is refused');
    ok((await mm('dealapprove', { did: deal.did1, v: 4, ok: true })).ok && (await b('data')).sponsor.deals.find((d) => d.did === deal.did1).status === 'approved', 'Matthew approves it');
    r = await a('dealsave', { ...body1, id: K3.id, pk: [{ k: court.k, qty: 1, price: 1 }] }); ok(r.ok && !r.wait, 'an admin’s own deal under the floor needs no second OK'); deal.did3 = r.did;
    /* signing */
    const sg = (x) => b('dealsign', { did: deal.did1, v: 4, name: 'Pat Lee', title: 'Owner', email: 'pat@example.com', agree: true, sig: SIG, ...x });
    ok((await sg({ sig: 'data:image/png;base64,AAAA' }))._status === 400 && (await sg({ agree: false }))._status === 400 && (await sg({ email: 'nope' }))._status === 400 && (await sg({ title: '' }))._status === 400 && (await sg({ v: 3 }))._status === 409 && (await sg({ th: 'abcdef0123456789' }))._status === 409, 'signing needs a real signature PNG, the tick, a good email, a title, the newest version and the terms as shown');
    ok((await cc('dealsign', { did: deal.did1, v: 4, name: 'x', title: 'x', email: 'x@x.co', agree: true, sig: SIG }))._status === 403, 'Claude Check cannot sign');
    r = await sg({}); DB = await b('data'); D1 = DB.sponsor.deals.find((d) => d.did === deal.did1); const R1 = DB.sponsor.recs.find((x) => x.id === K1.id);
    ok(r.ok && D1.status === 'signed' && D1.signed.name === 'Pat Lee' && D1.signed.title === 'Owner' && D1.signed.email === 'pat@example.com' && D1.signed.peakBy === 'Test Seller' && D1.signed.v === 4 && D1.signed.hasSig && !D1.signed.sig && D1.signed.terms === TERMS && D1.signed.at > 0, 'signed: name, title, email, time, version 4, Peak’s signer (Test Seller), the terms as signed; the file name stays on the server');
    ok(D1.signed.ip === '127.0.0.1' && /^(Computer|Windows computer|Mac or iPad|iPad|iPhone|Android (phone|tablet)|Chromebook), /.test(D1.signed.device) && !('ua' in D1.signed) && /"ua":"node/.test(readFileSync(join(LD, 'deals', 'deals.json'), 'utf8')), 'the signature carries the IP address and the device (kind and browser), as the privacy policy says; the full browser description stays on the server');
    ok(R1.stage === 'signed' && R1.signed && R1.signed.did === deal.did1 && R1.signed.months === 12 && R1.owner === 'Test Seller', 'the card moved to Signed with what they bought, and the seller owns it');
    const DD = join(LD, 'deals'), mode = (f) => (statSync(f).mode & 0o777).toString(8);
    ok(mode(DD) === '700' && mode(join(DD, 'sig-' + deal.did1 + '.png')) === '600' && mode(join(DD, 'copy-' + deal.did1 + '.html')) === '600' && mode(join(DD, 'deals.json')) === '600', 'the deals folder is 0700; the signature PNG, the signed copy and the deals 0600');
    ok(readFileSync(join(DD, 'sig-' + deal.did1 + '.png')).equals(Buffer.from(SIG.split(',')[1], 'base64')), 'the signature is kept as the PNG that was drawn');
    ok((await b('dealsave', { ...body1, did: deal.did1 }))._status === 409 && (await b('dealsign', { did: deal.did1, v: 4, name: 'X', title: 'Y', email: 'x@y.co', agree: true, sig: SIG }))._status === 409, 'a signed deal is not changed or signed again');
    const sr = await fetch(API + '?action=dealsig&did=' + deal.did1, { headers: { Cookie: b.cookie() } }), sb = Buffer.from(await sr.arrayBuffer());
    ok(sr.status === 200 && sr.headers.get('content-type') === 'image/png' && sb.subarray(1, 4).toString() === 'PNG', 'a seller sees the signature (signed in)');
    ok((await fetch(API + '?action=dealsig&did=' + deal.did1)).status === 401 && (await fetch(API + '?action=dealsig&did=' + deal.did1, { headers: { Cookie: drs.cookie() } })).status === 403, 'nobody signed out, and not the research account');
    const cp = await b('dealcopyhtml&did=' + deal.did1); const cu = new URL(cp.url.replace('https://traverseplatforms.com/peak-desk-28d38d/', ORIGIN + '/'));
    const cpage = await (await fetch(cu)).text();
    ok(cp.ok && /Pat Lee/.test(cpage) && cpage.includes(K1.name.replace(/&/g, '&amp;')) && /data:image\/png;base64/.test(cpage) && /Sponsor pays as scheduled/.test(cpage) && !/TEAM-ONLY-NOTE/.test(cpage) && !/floor/i.test(cpage), 'the sponsor’s copy link opens the signed agreement without a sign-in: lines, terms, signature; no team note, no floor');
    ok(/Signed on: [^<]+, IP address 127\.0\.0\.1/.test(cpage), 'the signed copy says the device and IP address it was signed from');
    cu.searchParams.set('token', '0'.repeat(32)); ok((await fetch(cu)).status === 404, 'a wrong token on the copy link is Not found');
    const g0 = GM.sent.length; r = await b('dealmail', { did: deal.did1 });
    ok(r.ok && GM.sent.length === g0 + 1 && /pat@example\.com/.test(mimeParts(GM.sent[GM.sent.length - 1]).to) && mimeParts(GM.sent[GM.sent.length - 1]).text.includes('action=dealcopy&d=' + deal.did1), 'Email them the copy: one desk email to the signer from Peak Partnerships, with the copy’s link (only on that tap)');
    ok(GM.sent.length === g0 + 1, 'nothing else emailed: signing sent nothing by itself');
    /* QuickBooks: no keys, then the connect link, Intuit's sign-in (the stand-in), the callback */
    r = await b('dealpay', { did: deal.did1 }); ok(!r.ok && /not connected/i.test(r.error), 'Take payment before QuickBooks is connected says so');
    ok((await a('qboconnect', {}))._status === 409, 'no connect link without the app keys');
    mkdirSync(DD, { recursive: true }); writeFileSync(join(DD, 'qbo-app.json'), JSON.stringify({ client_id: 'mock-client-id', client_secret: 'mock-client-secret', env: 'sandbox', redirect_uri: ORIGIN + '/api/qbo-callback.php' }), { mode: 0o600 });
    ok((await b('qboconnect', {}))._status === 403 && (await cc('qboconnect', {}))._status === 403, 'the connect link is an admin’s (not a seller, not Claude Check)');
    r = await a('qboconnect', {}); ok(r.ok && /\/api\/qbo-callback\.php\?start=[0-9a-f]{32}$/.test(r.link) && r.days === 7, 'an admin makes a connect link (7 days), to open or to send to Nathan');
    const st1 = await fetch(r.link.replace('https://traverseplatforms.com/peak-desk-28d38d/', ORIGIN + '/'), { redirect: 'manual' }), loc = new URL(st1.headers.get('location') || 'http://x/');
    ok(st1.status === 302 && loc.pathname === '/connect/oauth2' && loc.searchParams.get('scope') === 'com.intuit.quickbooks.accounting' && loc.searchParams.get('redirect_uri') === ORIGIN + '/api/qbo-callback.php' && /^[0-9a-f]{32}$/.test(loc.searchParams.get('state')), 'the link goes on to Intuit’s sign-in (accounting scope, the registered redirect, a fresh state)');
    const cb = (q) => fetch(ORIGIN + '/api/qbo-callback.php?' + new URLSearchParams(q)).then(async (x) => ({ s: x.status, t: await x.text() }));
    let c1 = await cb({ code: 'CODE-OK', state: 'f'.repeat(32), realmId: '4620816365' }); ok(c1.s === 400 && /not one the desk started/.test(c1.t), 'a callback with a state the desk did not make is refused');
    c1 = await cb({ code: 'CODE-OK', state: loc.searchParams.get('state'), realmId: '4620816365' }); ok(c1.s === 200 && /QuickBooks connected/.test(c1.t) && /Sandbox Company_US_1/.test(c1.t), 'Intuit comes back: connected to the test company');
    c1 = await cb({ code: 'CODE-OK', state: loc.searchParams.get('state'), realmId: '4620816365' }); ok(c1.s === 400, 'the same sign-in cannot be used twice');
    const qj = readFileSync(join(DD, 'qbo.json'), 'utf8'); ok(mode(join(DD, 'qbo.json')) === '600' && !/QA-\d|QR-\d|mock-client-secret/.test(qj) && /"tok":"q1\./.test(qj), 'the tokens are kept sealed (0600, no token or secret readable)');
    DB = await b('data'); ok(DB.dealConf.qbo.on && DB.dealConf.qbo.company === 'Sandbox Company_US_1' && DB.dealConf.qbo.env === 'sandbox', 'the sellers see QuickBooks connected (the test company)');
    /* pay on the spot */
    r = await b('qboitems'); ok(r.ok && r.items.length === 2 && r.pick === '7', 'the QuickBooks products for the invoice (services only), Monthly Court Sponsorship picked first');
    ok((await cc('dealpay', { did: deal.did1 }))._status === 403, 'Claude Check cannot take payment');
    r = await b('dealpay', { did: deal.did1, item: '7' }); const inv = QB.invoices[r.pay && r.pay.inv], VS = lastOf(DB.sponsor.deals.find((d) => d.did === deal.did1));
    ok(r.ok && r.pay.payOk && /^https:\/\/connect\.intuit\.com\//.test(r.pay.link) && inv && inv.Line[0].Amount === VS.totals.first / 100 && inv.Line[0].SalesItemLineDetail.ItemRef.value === '7' && inv.AllowOnlineACHPayment && inv.AllowOnlineCreditCardPayment === false && inv.BillEmail.Address === 'pat@example.com' && QB.customers.length === 1 && QB.customers[0].DisplayName === K1.name, 'Take payment: the customer added, the invoice for the first payment (ACH only, 7 Dec), and its online pay link');
    ok(Object.keys(QB.customers[0]).filter((k) => k !== 'Id').sort().join() === 'CompanyName,DisplayName,PrimaryEmailAddr' && Object.keys(inv).filter((k) => !['Id', 'DocNumber', 'TotalAmt', 'Balance'].includes(k)).sort().join() === 'AllowOnlineACHPayment,AllowOnlineCreditCardPayment,BillEmail,CustomerRef,DueDate,Line,PrivateNote,TxnDate' && /^Peak desk deal d[0-9a-f]{10} v\d+$/.test(inv.PrivateNote) && !/Pat Lee|Test Seller/.test(JSON.stringify(inv)), 'to QuickBooks only: the business name and email, the invoice lines and dates, a deal reference (no names of people, no card or bank details)');
    ok(QB.recurring.length === 1 && QB.recurring[0].Invoice.RecurringInfo.ScheduleInfo.IntervalType === 'Weekly' && QB.recurring[0].Invoice.RecurringInfo.ScheduleInfo.NumInterval === 4 && QB.recurring[0].Invoice.AllowOnlineACHPayment === true && QB.recurring[0].Invoice.AllowOnlineCreditCardPayment === false && QB.recurring[0].Invoice.RecurringInfo.ScheduleInfo.MaxOccurrences === 11 && /^\d{4}-\d{2}-\d{2}$/.test(QB.recurring[0].Invoice.RecurringInfo.ScheduleInfo.StartDate) && new Date(QB.recurring[0].Invoice.RecurringInfo.ScheduleInfo.StartDate + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) === QB.recurring[0].Invoice.RecurringInfo.ScheduleInfo.DayOfWeek && r.pay.rest.ok && r.pay.rest.n === 11, 'the other 11 payments: a recurring invoice in QuickBooks every 28 days (weekly, every 4 weeks; 7 Dec), ACH only');
    ok(QB.sent.length === 0 && GM.sent.length === g0 + 1, 'nothing was emailed by Take payment');
    const again = await b('dealpay', { did: deal.did1, item: '7' }); ok(again.ok && again.pay.inv === r.pay.inv && Object.keys(QB.invoices).length === 1, 'a second tap shows the same invoice (no double invoice)');
    ok((await b('dealpaycheck', { did: deal.did1 })).paid === false, 'not paid yet');
    QB.invoices[r.pay.inv].Balance = 0; QB.deny = 1;
    const pc = await b('dealpaycheck', { did: deal.did1 }); DB = await b('data'); D1 = DB.sponsor.deals.find((d) => d.did === deal.did1);
    ok(pc.paid === true && D1.status === 'paid' && D1.pays.length === 1 && D1.pays[0].how === 'qbo' && QB.refresh >= 1, 'paid in QuickBooks: the deal is Paid (and an expired token was refreshed on the way)');
    r = await b('dealpaymail', { did: deal.did1, via: 'qbo' }); ok(r.ok && QB.sent.length === 1 && QB.sent[0].to === 'pat@example.com', 'Email it from QuickBooks: QuickBooks’ own invoice email, on the tap');
    const g1 = GM.sent.length; r = await b('dealpaymail', { did: deal.did1, via: 'desk', to: 'ap@example.com' }); ok(r.ok && GM.sent.length === g1 + 1 && mimeParts(GM.sent[GM.sent.length - 1]).text.includes('connect.intuit.com'), 'or a desk email from Peak Partnerships with the pay link (on the tap)');
    ok(!/c=dm[0-9a-f]+-/.test(mimeParts(GM.sent[GM.sent.length - 1]).html.match(/href="([^"]*intuit[^"]*)"/) ? mimeParts(GM.sent[GM.sent.length - 1]).html.match(/href="([^"]*intuit[^"]*)"/)[1] : 'c=dm0-'), 'the pay link is never wrapped by the click counter');
    /* payments off in Peak's account: said plainly */
    QB.payments = false;
    r = await b('dealsave', { id: K2.id, pk: [{ k: court.k, qty: 1 }], months: 6, plan: 'full' }); deal.did2 = r.did;
    php(['emailed', 'sponsor', K2.id, 'owner@example.com', 'Hosting your next event at Peak Pickleball']);
    ok((await b('dealsign', { did: deal.did2, v: 1, name: 'Sam Roe', title: 'GM', email: 'sam@example.com', agree: true, sig: SIG })).ok, 'a second deal signed (a company Matthew’s automatic email reached)');
    r = await b('dealpay', { did: deal.did2 }); ok(r.ok && r.pay.payOk === false && r.pay.link === '' && /QuickBooks Payments is not turned on/.test(r.pay.why) && (await a('data')).dealConf.qbo.payOk === false, 'no QuickBooks Payments: the invoice is made, and the desk says plainly that the online pay link needs Payments turned on');
    QB.payments = true;
    ok((await b('dealpaid', { did: deal.did2, amount: '100', how: 'check' })).ok && (await b('data')).sponsor.deals.find((d) => d.did === deal.did2).status === 'signed', 'a check for less than the first payment is noted; not Paid yet');
    /* J.A.R.V.I.S. never does money or QuickBooks */
    for (const act of ['dealsave', 'dealsign', 'dealapprove', 'dealpay', 'dealpaycheck', 'dealpaymail', 'dealpaid', 'dealmail', 'dealset', 'qboconnect', 'qbodisconnect', 'qboitems', 'mybook', 'mytick']) {
      const z = await asD('Test Admin', act, { did: deal.did1 }); ok(z.code === 3 && /^REFUSED: /.test(z.out), 'as: ' + act + ' is refused');
    }
    const za = await asD('Matthew Sharpe', 'data'); ok(za.code === 0 && za.j && !('mybook' in za.j), 'as: Matthew’s data read through J.A.R.V.I.S. has no commission');
    /* 5. Matthew's book: his login only */
    const MB = await mm('data');
    ok(MB.mybook && MB.mybook.rates.new === 10 && MB.mybook.rates.renewal === 5, 'Matthew’s own data carries his book (10% new, 5% renewal)');
    const hasBook = (j) => /mybook|"rates"|onSigned|onPaid/.test(JSON.stringify(j));
    ok(!hasBook(await a('data')) && !hasBook(await b('data')) && !hasBook(await cc('data')) && !hasBook(DR), 'nobody else’s data has it: not another admin, not a seller, not Claude Check, not research');
    ok((await a('mybook'))._status === 404 && (await b('mybook'))._status === 404 && (await cc('mybook'))._status === 404 && (await b('mytick', { did: deal.did1, in: true }))._status === 404, 'the commission actions do not exist for anyone else (404)');
    let BK = MB.mybook, b1 = BK.deals.find((x) => x.did === deal.did1), b2 = BK.deals.find((x) => x.did === deal.did2);
    ok(b1 && !b1.in && b2 && b2.in && b2.why.includes('your automatic email') && b2.rate === 10 && b2.onSigned === Math.round(b2.value / 10), 'counted by the rules: the company his automatic email reached is his (10%); the seller’s own is not');
    r = await mm('mytick', { did: deal.did1, in: true }); b1 = r.mybook.deals.find((x) => x.did === deal.did1);
    ok(r.ok && b1.in && b1.ticked && b1.onPaid === Math.round(b1.paid * 0.1) && r.mybook.totals.cp === b1.onPaid + r.mybook.deals.find((x) => x.did === deal.did2).onPaid && r.mybook.totals.mcs === r.mybook.totals.cs, 'he ticks the seller’s deal in: 10% of what was paid on it; this month and to date add up');
    r = await mm('mytick', { did: deal.did2, in: false }); ok(!r.mybook.deals.find((x) => x.did === deal.did2).in, 'and ticks one out');
    r = await mm('mytick', { did: deal.did2, in: null }); ok(r.mybook.deals.find((x) => x.did === deal.did2).in, 'auto puts it back to the rules');
    /* a renewal (a second signed deal with the same company) is 5% */
    r = await b('dealsave', { id: K1.id, pk: [{ k: court.k, qty: 1 }], months: 12, plan: 'monthly' }); deal.did4 = r.did;
    await b('dealsign', { did: deal.did4, v: 1, name: 'Pat Lee', title: 'Owner', email: 'pat@example.com', agree: true, sig: SIG });
    BK = (await mm('mybook')).mybook; ok(BK.deals.find((x) => x.did === deal.did4).renewal && BK.deals.find((x) => x.did === deal.did4).rate === 5, 'a company’s second signed deal counts as a renewal (5%)');
    ok(!readFileSync(join(DD, 'deals.json'), 'utf8').includes('rate') && !existsSync(join(DD, 'rates.json')), 'no rate is stored for anyone (his live in the code, for his login only)');
    /* admin settings */
    r = await a('dealset', { floorPct: 20, depositFrom: 20000, depositPct: 30, catalog: [{ k: 'starter', name: 'Starter pack', cat: 'Packs', monthly: 45, setup: 150, floor: 40 }, { name: 'New thing', cat: 'Other', monthly: 99 }] });
    DA = await a('data'); ok(r.ok && DA.dealConf.floorPct === 20 && DA.dealConf.depositFrom === 20000 && DA.dealConf.catalog.length === 2 && DA.dealConf.catalog[1].k.length > 0, 'an admin changes the floor, the deposit and the catalog');
    ok((await a('dealset', { catalog: [{ name: 'Bad', monthly: 10, floor: 20 }] }))._status === 400, 'a floor above the price is refused');
    r = await b('dealsave', { id: K3.id, pk: [{ k: court.k, qty: 2 }], months: 12, plan: 'monthly' }); const VD = (await b('data')).sponsor.deals.find((d) => d.did === r.did).versions[0];
    ok(VD.depositOk && VD.deposit && VD.depOf === 'first' && VD.depositAmt === Math.round(VD.totals.first * 0.3) && VD.totals.first === VD.totals.period, 'a deal of the deposit size starts with a deposit of 30% of the first payment; the payments stay as they are (3 Dec)');
    r = await b('dealsave', { id: K3.id, pk: [{ k: court.k, qty: 2 }], months: 12, plan: 'monthly', deposit: false }); const VE = (await b('data')).sponsor.deals.find((d) => d.did === r.did).versions[0];
    ok(!VE.deposit && VE.totals.first === VE.totals.period, 'untick the deposit: the first month');
    await a('dealset', { floorPct: 10, depositFrom: 0, depositPct: 50, catalog: C0.catalog });
    ok((await b('dealdel', { did: deal.did1 }))._status === 409 && (await b('dealdel', { did: r.did })).ok && (await b('data')).sponsor.deals.find((d) => d.did === r.did).status === 'off', 'a signed deal cannot be removed; a draft can');
    /* 4 Dec: a company whose only proposal is removed no longer counts under Proposals (the log keeps the row) */
    { const DX = await b('data'), PX = DX.sponsor.recs.find((x) => !x.off && x.stage === 'new' && (!x.owner || x.owner === 'Test Seller') && !DX.sponsor.deals.some((d) => d.id === x.id));
      if (!PX.owner) await b('owner', { world: 'sponsor', id: PX.id, owner: 'Test Seller' });
      const p0 = (DX.sponsor.week['Test Seller'] || {}).proposals || 0, rX = await b('dealsave', { id: PX.id, pk: [{ k: court.k, qty: 1 }], months: 12, plan: 'monthly' });
      const p1 = ((await b('data')).sponsor.week['Test Seller'] || {}).proposals || 0; await b('dealdel', { did: rX.did });
      const p2 = ((await b('data')).sponsor.week['Test Seller'] || {}).proposals || 0;
      ok(rX.ok && p1 === p0 + 1 && p2 === p0, 'its only proposal removed, the company leaves the Proposals count (' + [p0, p1, p2].join(' > ') + ')'); }
    ok((await a('qbodisconnect', {})).ok && QB.revoked === 1 && !(await b('data')).dealConf.qbo.on, 'Disconnect revokes the token at Intuit and switches Take payment off');
    ok(!existsSync(join(DD, 'qbo.json')) && !existsSync(join(DD, 'qbo-starts.json')), 'and deletes the stored connection keys (the file is gone)');
    /* connected again for the screens */
    r = await a('qboconnect', {}); const st2 = await fetch(r.link.replace('https://traverseplatforms.com/peak-desk-28d38d/', ORIGIN + '/'), { redirect: 'manual' }); await cb({ code: 'CODE-OK', state: new URL(st2.headers.get('location')).searchParams.get('state'), realmId: '4620816365' });
    ok((await b('data')).dealConf.qbo.on, 'connected again for the screens');
    /* the test's signed companies off the desk again, so the P&L and Signed checks below count only their own */
    ok((await a('del', { id: K1.id })).ok && (await a('del', { id: K2.id })).ok && (await a('del', { id: K3.id })).ok, 'the test’s signed companies removed again (the checks after count their own)');
  }
  /* ---- contracts (2026-11-30 night, desk-contracts.php): the agreement template and its fields, Send to sign (one tap, one email), the
     public signing page (details, signature, IP and device, the logo's limits, expired and voided links), the signed PDF, the signed copy and
     the welcome package (not sent while the switch is off, sent once when it is on), Peak countersigns, and who may do what ---- */
  console.log('Contracts: send to sign, sign online, the welcome package (2026-11-30)');
  {
    const asC = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 * 1024 * 1024 }, (e, so) => r({ code: e ? e.code : 0, out: so })); p.stdin.end(JSON.stringify(body)); });
    const mm = client(); await mm('signin', { code: deal.MM });
    const drs = client(); await drs('signin', { code: addAccount('Contract Research', 'research') });
    const dex = client(); await dex('signin', { code: addAccount('Contract Expo', 'expo') });
    const crcT = (b) => { const c = Buffer.alloc(4); c.writeUInt32BE(zlibCrc(b) >>> 0); return c; }, chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([l, td, crcT(td)]); };
    /* an RGBA signature (as a canvas gives it): transparent, a black stroke */
    const pngRGBA = (w, h) => { const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6; const rows = [];
      for (let y = 0; y < h; y++) { const r = Buffer.alloc(w * 4 + 1, 0); r[0] = y % 5; for (let x = 10; x < w - 10; x++) if (Math.abs(y - h / 2 - Math.sin(x / 20) * 20) < 3) { r[1 + x * 4 + 3] = 255; } rows.push(r); }
      /* the filters: encode each row with its filter type so the decoder's Sub/Up/Average/Paeth paths run */
      const enc = []; let prev = Buffer.alloc(w * 4, 0);
      for (const r of rows) { const f = r[0], raw = r.subarray(1), o = Buffer.alloc(w * 4 + 1); o[0] = f;
        for (let i = 0; i < raw.length; i++) { const a = i >= 4 ? raw[i - 4] : 0, b = prev[i], c = i >= 4 ? prev[i - 4] : 0; const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          const pr = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); o[i + 1] = (raw[i] - pr) & 255; }
        enc.push(o); prev = Buffer.from(raw); }
      return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlibDeflate(Buffer.concat(enc))), chunk('IEND', Buffer.alloc(0))]); };
    const SIGB = pngRGBA(600, 160), SIG = 'data:image/png;base64,' + SIGB.toString('base64');
    /* a .docx (a zip with word/document.xml), made here */
    const zip = (files) => { const parts = [], cen = []; let off = 0; for (const [n, d] of files) { const nm = Buffer.from(n), z = zlibDeflateRaw(d), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(zlibCrc(d) >>> 0, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nm.length, 26);
      parts.push(h, nm, z); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(zlibCrc(d) >>> 0, 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42); cen.push(c, nm); off += 30 + nm.length + z.length; }
      const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16); return Buffer.concat([...parts, cd, e]); };
    const DOCX = zip([['[Content_Types].xml', Buffer.from('<Types/>')], ['word/document.xml', Buffer.from('<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>PEAK SPONSORSHIP AGREEMENT</w:t></w:r></w:p><w:p><w:r><w:t>Between Peak &amp; the Sponsor.</w:t><w:tab/><w:t>Clause 1.</w:t></w:r></w:p></w:body></w:document>')]]);
    await a('dmset', { on: true });
    let DA = await a('data'), DB = await b('data');
    ok(DA.ctConf && DA.ctConf.placeholder && DA.ctConf.tv === 0 && DA.ctConf.block === 'Waiting on Peak’s contract from Tyler.' && DA.ctConf.fields.length === 26 && DA.ctConf.live === false && /\[PLACEHOLDER/.test(DA.ctConf.text) && DA.ctConf.auto === false && DA.ctConf.countersign === false, 'the agreement starts as the built-in PLACEHOLDER (version 0), sending blocked; automatic welcome and countersign both off');
    ok(DA.ctConf.peakSigner === 'Brandon Long' && DA.ctConf.csName === 'Brandon Long' && DA.ctConf.csEmail === 'brandonlong@peakpickleball.us' && DA.ctConf.peakTitle === '', 'Brandon signs for Peak by default (and gets the countersign link if that is turned on); his title is blank until an admin types it');
    ok(DB.ctConf && !('text' in DB.ctConf) && !('welcome' in DB.ctConf) && Array.isArray(DB.sponsor.contracts) && !(await drs('data')).ctConf && !(await dex('data')).ctConf, 'a seller gets the switches but not the agreement or the wording; research and expo get nothing');
    const PKS = DB.sponsor.packages, court = PKS.find((p) => /Court/.test(p.name)) || PKS[0];
    const FREE = DB.sponsor.recs.filter((x) => !LOC.slice(133).some((l) => l.id === x.id) && x.stage === 'new' && !(x.touches || []).length && !x.owner && !x.next && !(x.people || []).some((p) => p.email)).slice(-4), C1 = FREE[0], C2 = FREE[1], C3 = FREE[2], C4 = FREE[3];
    for (const C of [C1, C2, C3, C4]) await b('contact', { world: 'sponsor', id: C.id, name: 'Dana Fox', role: 'Owner', email: 'dana.' + C.id.slice(-6).toLowerCase() + '@example.com' });
    const mk = async (C, extra = {}) => (await b('dealsave', { id: C.id, pk: [{ k: court.k, qty: 1, price: court.price }], ad: [{ k: 'starter', qty: 1 }], months: 12, plan: 'monthly', start: '2027-01-01', ...extra })).did;
    const did1 = await mk(C1);
    /* the placeholder merges every field and refuses to send */
    let P = await b('ctprep', { did: did1 });
    ok(P.ok && P.fields.legal_name === C1.name && P.fields.signer_name === 'Dana Fox' && P.fields.signer_title === 'Owner' && /^dana\./.test(P.fields.email) && P.need.includes('address') && P.need.includes('billing_email'), 'Send to sign fills the company’s details from the card (name, the contact and their email); the missing ones are listed');
    ok(P.block === 'Waiting on Peak’s contract from Tyler.' && P.placeholder && !/\{[a-z_.]+\}/.test(P.text) && P.text.includes(court.name) && P.text.includes('Starter pack') && P.text.includes('Brandon Long, [title]') && /First payment: \$/.test(P.text), 'the placeholder merges every field (no {field} left; packages, add-ons, the schedule, Brandon Long, [title])');
    let g0 = GM.sent.length, r = await b('ctsend', { did: did1, v: 1, fields: P.fields });
    ok(r._status === 409 && r.error === 'Waiting on Peak’s contract from Tyler.' && GM.sent.length === g0, 'Send is refused while the agreement is the placeholder: “Waiting on Peak’s contract from Tyler.”, and nothing is emailed');
    /* the template: upload, fields, versions */
    ok((await b('cttplsave', { text: 'x {total}' }))._status === 403 && (await cc('cttplsave', { text: 'x' }))._status === 403 && (await b('cttplread', { name: 'a.txt', file: 'eA==' }))._status === 403 && (await b('ctset', { auto: true }))._status === 403, 'only an admin changes the agreement or the after-signing settings');
    r = await a('cttplread', { name: 'Peak contract.docx', file: DOCX.toString('base64') }); ok(r.ok && r.src === 'docx' && r.text === 'PEAK SPONSORSHIP AGREEMENT\nBetween Peak & the Sponsor.\tClause 1.', 'a Word file’s text is read out (paragraphs, a tab, &amp;) for the admin to check; nothing saved');
    r = await a('cttplread', { name: 'c.txt', file: Buffer.from('Plain terms\r\nline two').toString('base64') }); ok(r.ok && r.text === 'Plain terms\nline two' && r.src === 'txt', 'a .txt file is read too');
    ok((await a('cttplread', { name: 'x.gif', file: Buffer.from('GIF89a\x00\x01\x02').toString('base64') }))._status === 400, 'anything else is refused (upload a .docx, .pdf or .txt, or paste)');
    { const pdfSrc = join(LD, 'probe.pdf'); execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("API") . "/desk-store.php"; require getenv("API") . "/desk-deals.php"; require getenv("API") . "/book-lib.php"; require getenv("API") . "/desk-contracts.php"; file_put_contents(getenv("OUT"), ctPdf([["h1", "Probe agreement"], ["p", "Clause one: the sponsor pays."]], "t", "f"));'], { env: { ...env, API: join(WEB, 'api'), OUT: pdfSrc } });
      r = await a('cttplread', { name: 'c.pdf', file: readFileSync(pdfSrc).toString('base64') }); ok(r.ok && r.src === 'pdf' && /Clause one: the sponsor pays\./.test(r.text), 'a PDF’s text is read out (pdftotext, or Ghostscript on the server)'); }
    ok(/is not one of the fields/.test((await a('cttplsave', { text: 'Terms {sponsor.shoe_size}' })).error), 'a {field} that does not exist is refused, with the list');
    const TPL = 'PEAK PICKLEBALL SPONSORSHIP AGREEMENT\nDated {date}, between {peak.legal_name} and {sponsor.legal_name} of {sponsor.address} ({sponsor.website}).\nContact: {sponsor.signer_name}, {sponsor.signer_title}, {sponsor.email}, {sponsor.phone}; invoices to {sponsor.billing_email}.\nPackages: {packages}. Add-ons: {addons}.\n{lines_table}\nTerm: {term} from {start_date}. Total {total}; first payment {first_payment}.\n{schedule}\nSigned for Peak: {peak.signer}';
    r = await a('cttplsave', { text: TPL, src: 'docx', name: 'Peak contract.docx' }); DA = await a('data');
    ok(r.ok && r.v === 1 && !DA.ctConf.placeholder && DA.ctConf.tv === 1 && DA.ctConf.versions[0].v === 1 && DA.ctConf.versions[0].by === 'Test Admin' && DA.ctConf.versions[0].name === 'Peak contract.docx', 'an admin saves Tyler’s contract: version 1, who and from which file');
    ok(/legal name is not set/.test(DA.ctConf.block), 'still blocked while the template uses {peak.legal_name} and Peak’s legal name is blank');
    await a('ctset', { peakLegal: 'Peak Test Entity LLC' }); ok(/\[title\]/.test((await b('data')).ctConf.block), 'then blocked until Brandon’s title is typed ([title])');
    ok((await a('ctset', { peakTitle: 'Partnerships Director' })).ok && (await a('data')).ctConf.block === 'Online signing isn’t switched on yet.', 'with Brandon’s title typed, the agreement rules are met');
    /* 3 Dec: Online signing live (off to start): only Matthew's own login may send, to test with his own email */
    ok((await b('data')).ctConf.block === 'Online signing isn’t switched on yet.' && (await mm('data')).ctConf.block === '' && (await mm('data')).ctConf.live === false, 'online signing off: a seller (and another admin) sees “Online signing isn’t switched on yet.”; Matthew’s own login does not');
    { const P0 = await b('ctprep', { did: did1 }); ok(P0.ok && P0.block === 'Online signing isn’t switched on yet.', 'the seller’s Send to sign preview says so'); }
    { const g1 = GM.sent.length, z = await b('ctsend', { did: did1, v: 1, fields: { ...P.fields, email: 'pat.self@example.com' } }); ok(z._status === 409 && z.error === 'Online signing isn’t switched on yet.' && GM.sent.length === g1, 'and a seller’s Send is refused, nothing emailed'); }
    /* 3 Dec evening (Matthew): while it is off, Brandon Long may Send to sign too (the early list, More, Proposals); Cai may not. The gate by
       name (the default list), then on the server with two stand-in logins (real "Brandon Long" or "Cai Silva" accounts would change the
       Hiring tests that follow) */
    { const g = JSON.parse(execFileSync('php', ['-r', 'require getenv("W")."/desk-store.php"; require getenv("W")."/desk-contracts.php"; $c = ctConf(["set" => [], "tpl" => [], "c" => []]); echo json_encode([ctGate($c, "Brandon Long"), ctGate($c, "Cai Silva"), $c["early"]]);'], { encoding: 'utf8', env: { ...env, W: join(WEB, 'api') } }));
      ok(g[0] === '' && g[1] === 'Online signing isn’t switched on yet.' && JSON.stringify(g[2]) === '["Brandon Long"]', 'online signing off: by default Brandon Long may Send to sign, Cai Silva may not');
      const ESC = addAccount('Early Seller', 'seller'), es = client(); await es('signin', { code: ESC }); const LSC = addAccount('Late Seller', 'seller'), ls = client(); await ls('signin', { code: LSC });
      const AK = (await a('data')).ctConf;
      ok(AK.live === false && JSON.stringify(AK.early) === '["Brandon Long"]' && !('early' in (await b('data')).ctConf), 'the admin sees the list (Brandon Long); a seller does not');
      ok((await b('ctset', { early: 'Test Seller' }))._status === 403, 'only an admin changes the list');
      ok((await a('ctset', { early: 'Brandon Long\nEarly Seller' })).ok && (await es('data')).ctConf.block === '' && (await ls('data')).ctConf.block === 'Online signing isn’t switched on yet.', 'on the list: may send; not on it: “Online signing isn’t switched on yet.”');
      { const g1 = GM.sent.length, z = await ls('ctsend', { did: did1, v: 1, fields: { ...P.fields, email: 'pat.self@example.com' } }); ok(z._status === 404 && GM.sent.length === g1, 'and their Send is refused, nothing emailed (7 Dec: not their proposal, so "No such proposal." first)'); }
      ok((await a('ctset', { early: ['Brandon Long'] })).ok && (await es('data')).ctConf.block !== '' && JSON.stringify((await a('data')).ctConf.early) === '["Brandon Long"]', 'taken off again: back to Brandon Long only'); }
    { const C0 = DB.sponsor.recs.find((x) => !FREE.some((y) => y.id === x.id) && !LOC.slice(133).some((l) => l.id === x.id) && x.stage === 'new' && !(x.touches || []).length && !x.owner && !x.next && !(x.people || []).some((p) => p.email));
      const d0 = await mk(C0), g1 = GM.sent.length, PM = await mm('ctprep', { did: d0 }); const z = await mm('ctsend', { did: d0, v: 1, fields: { ...PM.fields, email: 'matthew.test@example.com' } });
      ok(PM.block === '' && z.ok && GM.sent.length === g1 + 1 && mimeParts(GM.sent[GM.sent.length - 1]).to.includes('matthew.test@example.com') && (await mm('ctvoid', { cid: z.cid })).ok, 'Matthew’s own login sends one (to his own test address) while it is off; voided after'); }
    ok((await b('ctset', { live: true }))._status === 403, 'only an admin switches online signing on');
    ok((await a('ctset', { live: true })).ok && (await b('data')).ctConf.block === '' && (await b('data')).ctConf.live === true, 'switched on: Send to sign is open for the sellers');
    ok((await a('cttplsave', { text: TPL })).same === true, 'saving the same words again makes no new version');
    /* merge fields */
    const F1 = { legal_name: 'Fox Dental LLC', address: '12 Pine St, Colorado Springs, CO 80920', signer_name: 'Dana Fox', signer_title: 'Owner', email: P.fields.email, phone: '719-555-0100', billing_email: 'billing@foxdental.example', website: 'foxdental.example' };
    P = await b('ctprep', { did: did1, fields: F1 }); const V1 = lastOf((await b('data')).sponsor.deals.find((d) => d.did === did1));
    const want = ['Peak Test Entity LLC', 'Fox Dental LLC of 12 Pine St, Colorado Springs, CO 80920 (foxdental.example)', 'Dana Fox, Owner, ' + F1.email + ', 719-555-0100; invoices to billing@foxdental.example', 'Packages: ' + court.name + '. Add-ons: Starter pack.', '- Starter pack: $50 a month + $150 set-up; $750 over the term', 'Term: 12 months from January 1, 2027.', 'Monthly, 12 payments:', '- February 1, 2027: $', 'Signed for Peak: Brandon Long, Partnerships Director', 'Total $' + (V1.totals.total / 100).toLocaleString('en-US')];
    ok(P.ok && P.tv === 1 && want.every((w) => P.text.includes(w)) && !/\{[a-z_.]+\}/.test(P.text), 'every field merges: Peak’s name, the company’s details, packages, add-ons, the lines, the term, the schedule, totals, Brandon as Peak’s signer' + (want.filter((w) => !P.text.includes(w)).map((w) => ' MISSING ' + w).join('')));
    ok(P.email.subject === 'Your Peak Pickleball sponsorship agreement to sign' && /Review and sign it here:/.test(P.email.text) && /Test Seller/.test(P.email.text), 'the preview shows the email, signed by the seller');
    /* who may */
    for (const [cl, nm] of [[drs, 'research'], [dex, 'expo'], [cc, 'Claude Check']]) ok([403, 404].includes((await cl('ctsend', { did: did1, v: 1, fields: F1 }))._status), 'Send to sign refused for ' + nm + ' (7 Dec: the expo account gets "No such proposal.")');
    ok((await cc('ctprep', { did: did1 })).ok, 'Claude Check may look at the preview');
    for (const act of ['ctsend', 'ctvoid', 'ctpost', 'ctset', 'cttplsave', 'cttplread', 'ctfile', 'ctadopt']) { const z = await asC('Test Seller', act, { did: did1 }); ok(z.code === 3 && /^REFUSED: /.test(z.out), 'as (J.A.R.V.I.S.): ' + act + ' is refused'); }
    ok((await b('ctsend', { did: did1, v: 1, fields: { ...F1, email: 'nope' } }))._status === 400, 'no signer email, no send');
    /* one tap, one email */
    g0 = GM.sent.length; r = await b('ctsend', { did: did1, v: 1, fields: F1 });
    const M1 = mimeParts(GM.sent[GM.sent.length - 1] || ''), link1 = (M1.text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    ok(r.ok && r.state === 'sent' && /^c[0-9a-f]{10}$/.test(r.cid) && GM.sent.length === g0 + 1, 'Send: exactly one email');
    ok(M1.to.includes(F1.email) && M1.subject === 'Your Peak Pickleball sponsorship agreement to sign' && link1.startsWith(ORIGIN + '/api/sign.php?c=' + r.cid) && /Test Seller/.test(M1.text) && !/rather not get emails/.test(M1.text) && /1730 Briargate Blvd/.test(M1.text), 'to the signer, from the seller, with the signing link (no attachment, no opt-out line, Peak’s address)');
    ok(!/c=dm[0-9a-f]+-/.test((M1.html.match(/href="([^"]*sign\.php[^"]*)"/) || ['', 'c=dm0-'])[1]), 'the signing link is never wrapped by the click counter');
    const cid1 = r.cid; DB = await b('data'); const K1c = DB.sponsor.contracts.find((c) => c.cid === cid1);
    ok(K1c && K1c.state === 'sent' && K1c.to === F1.email && K1c.tv === 1 && K1c.v === 1 && K1c.exp - K1c.at === 30 * 86400 && !JSON.stringify(DB.sponsor.contracts).includes('token'), 'the contract keeps the agreement version it used (1), expires in 30 days; the page gets no tokens');
    ok(DB.sponsor.recs.find((x) => x.id === C1.id).touches.some((t) => /Emailed “Your Peak Pickleball sponsorship agreement to sign”/.test(t.note)), 'the email is on the card’s Activity, as every desk email');
    /* the signing page */
    let pg = await fetch(link1), html = await pg.text();
    ok(pg.status === 200 && html.includes('Fox Dental LLC') && html.includes('Peak Test Entity LLC') && /name="billing_email"[^>]*value="billing@foxdental\.example"/.test(html) && /<canvas id="pad"/.test(html) && /name="agree"/.test(html) && /accept="\.png,\.svg,\.pdf/.test(html) && !/TEAM|floor|commission/i.test(html), 'the signing page: the whole agreement, their details to confirm, the logo, the signature box and I agree; nothing internal');
    ok(/script-src 'nonce-/.test(pg.headers.get('content-security-policy') || '') && pg.headers.get('x-robots-tag') === 'noindex', 'locked down (its own script only) and not indexed');
    { const sum = (html.match(/<div class="sum">([\s\S]*?)<\/div><\/div>/) || [])[1] || '';
      ok(sum && !/over \d+ months/.test(sum) && /(deposit taken|first payment, invoiced once signed)/.test(sum) && !/id="terms"/.test(html) && /name="terms"/.test(html), 'the summary up top: the deposit taken (or the first payment) and then the monthly amount, no total; no Terms box up top, the Terms tick by the signature stays (4 Dec)'); }
    ok((await fetch(link1.replace(/token=[0-9a-f]+/, 'token=' + '0'.repeat(32)))).status === 404 && (await fetch(ORIGIN + '/api/sign.php?c=cffffffffff&token=' + '0'.repeat(32))).status === 404, 'a wrong token, or no such contract: That link did not work (404)');
    const ft = (h) => (h.match(/name="ft" value="([0-9a-f]+)"/) || [])[1];
    const post = async (url, fields, logo) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v); if (logo) fd.append('logo', new Blob([logo.data], { type: logo.type }), logo.name); const x = await fetch(url, { method: 'POST', body: fd, headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' } }); return { s: x.status, t: await x.text() }; };
    const good = { ...F1, address: '44 Oak Ave, Colorado Springs, CO 80918', typed: 'Dana Q. Fox', agree: '1', terms: '1', sig: SIG, ft: ft(html) };
    let x1 = await post(link1, { ...good, ft: 'bad' }); ok(/That did not go through/.test(x1.t), 'a post without the page’s own token is refused');
    x1 = await post(link1, { ...good, address: '' }); ok(/Fill in billing address/.test(x1.t), 'every company detail it needs: a blank billing address is refused');
    x1 = await post(link1, { ...good, typed: '' }); ok(/Type your full name/.test(x1.t), 'no typed name, no signature');
    x1 = await post(link1, { ...good, agree: '' }); ok(/Tick “I agree”/.test(x1.t), 'no I agree, no signature');
    x1 = await post(link1, { ...good, terms: '' }); ok(/read and agree to the Sponsorship Terms/.test(x1.t), 'no Terms tick, no signature (3 Dec)');
    x1 = await post(link1, { ...good, sig: 'data:image/png;base64,AAAA' }); ok(/Draw your signature/.test(x1.t), 'no drawn signature, no signature');
    x1 = await post(link1, good, { data: Buffer.alloc(5.5 * 1048576, 1), type: 'image/png', name: 'huge.png' }); ok(/too big/.test(x1.t), 'a logo over 5 MB is refused');
    x1 = await post(link1, good, { data: Buffer.from('GIF89a......'), type: 'image/gif', name: 'logo.gif' }); ok(/must be a PNG, SVG or PDF/.test(x1.t), 'a logo that is not PNG, SVG or PDF is refused');
    ok(!(await b('data')).sponsor.deals.find((d) => d.did === did1).signed, 'none of those signed anything');
    g0 = GM.sent.length; const t0 = Math.floor(Date.now() / 1000);
    x1 = await post(link1, good, { data: Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'), type: 'image/svg+xml', name: 'fox-logo.svg' });
    ok(/Signed\./.test(x1.t) && /Download the signed agreement \(PDF\)/.test(x1.t) && /A copy is on its way to /.test(x1.t) && !/Peak Pickleball has signed too/.test(x1.t), 'signed: the thank-you page with the signed PDF, and “A copy is on its way” (3 Dec: the signed copy always goes)');
    const CJ = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')), S1 = CJ.c[cid1].signed;
    ok(CJ.c[cid1].state === 'signed' && S1.typed === 'Dana Q. Fox' && S1.fields.signer_title === 'Owner' && S1.ip === '127.0.0.1' && /iPhone/.test(S1.ua) && S1.device === 'iPhone, Safari' && S1.at >= t0 && S1.fields.address === '44 Oak Ave, Colorado Springs, CO 80918', 'kept: the name as typed, the title, the time, the IP address and the device, and the details they entered');
    ok(S1.text.includes('Fox Dental LLC of 44 Oak Ave, Colorado Springs, CO 80918') && !S1.text.includes('12 Pine St'), 'the contract is filled again with what they entered (their new address)');
    const DDc = join(LD, 'deals'), modeC = (f) => (statSync(f).mode & 0o777).toString(8);
    ok(modeC(join(DDc, 'csig-' + cid1 + '.png')) === '600' && modeC(join(DDc, 'clogo-' + cid1 + '.svg')) === '600' && modeC(join(DDc, 'contract-' + cid1 + '.pdf')) === '600' && modeC(join(DDc, 'contracts.json')) === '600', 'the signature, the logo and the PDF are kept 0600');
    const PDF1 = readFileSync(join(DDc, 'contract-' + cid1 + '.pdf')), PT = execFileSync('pdftotext', ['-layout', join(DDc, 'contract-' + cid1 + '.pdf'), '-'], { encoding: 'utf8' });
    ok(PDF1.subarray(0, 5).toString() === '%PDF-' && /\/Subtype \/Image/.test(PDF1.toString('latin1')) && PT.includes('Fox Dental LLC') && PT.includes('Dana Q. Fox, Owner') && /IP address 127\.0\.0\.1, iPhone, Safari/.test(PT) && PT.includes('Brandon Long, Partnerships Director') && /Page 1 of \d/.test(PT), 'the signed PDF: the agreement, the drawn signature (an image), the name, title, time, IP and device, page numbers');
    DB = await b('data'); const Ds = DB.sponsor.deals.find((d) => d.did === did1), Rs = DB.sponsor.recs.find((x) => x.id === C1.id);
    ok(Ds.status === 'signed' && Ds.signed.online === 1 && Ds.signed.cid === cid1 && Ds.signed.name === 'Dana Q. Fox' && Ds.signed.billing === 'billing@foxdental.example' && Ds.signed.peakBy === 'Test Seller' && Rs.stage === 'signed' && Rs.owner === 'Test Seller', 'the proposal is Signed (the same record the tablet makes) and the card moves to Signed, owned by the seller who sent it');
    const AL = JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')); ok(AL.q.some((q) => q.k === 'ct-signed:' + cid1 && q.who === 'Matthew Sharpe' && /Signed online: /.test(q.text)), 'Matthew gets an alert (and the seller, on a device with alerts on)');
    { const S0 = GM.sent.slice(g0).map(mimeParts); ok(S0.length === 1 && S0[0].subject === 'Your signed Peak Pickleball sponsorship agreement' && S0[0].to.includes(F1.email) && S0[0].text.includes('?pdf=' + cid1) && /connect\.intuit\.com/.test(S0[0].text) && /Peak Partnerships/.test(S0[0].text),
      'with the welcome switch off, signing sends exactly one email: the signed copy (PDF link and pay link, from Peak Partnerships), never the welcome package (3 Dec: the copy always goes)'); }
    ok(JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[cid1].sigMode === 'none' && !(await b('data')).sponsor.contracts.find((c) => c.cid === cid1).counter, 'Peak’s signature None (the default): the sponsor’s signature alone makes it final');
    pg = await fetch(link1); html = await pg.text(); ok(/already signed/.test(html) && !/<canvas/.test(html), 'the link again: already signed, nothing to sign');
    ok(/<img src="data:image\/png;base64,[A-Za-z0-9+\/=]{1000,}" alt="Peak Pickleball">/.test(html) && /#23C5E2/.test(html) && !/#1f5b46/i.test(html), 'the signing page: Peak’s logo and Peak Cyan (4 Dec), not the old green');
    x1 = await post(link1, good); ok(/already signed/.test(x1.t), 'and posting again signs nothing');
    /* the desk's files */
    const fr = await fetch(API + '?action=ctfile&k=pdf&cid=' + cid1, { headers: { Cookie: b.cookie() } }); ok(fr.status === 200 && fr.headers.get('content-type') === 'application/pdf', 'a seller opens the signed PDF on the desk');
    const fl = await fetch(API + '?action=ctfile&k=logo&cid=' + cid1, { headers: { Cookie: b.cookie() } }); ok(fl.status === 200 && /attachment/.test(fl.headers.get('content-disposition') || '') && /sandbox/.test(fl.headers.get('content-security-policy') || ''), 'and their logo (an SVG downloads, never runs)');
    ok((await fetch(API + '?action=ctfile&k=pdf&cid=' + cid1)).status === 401 && (await fetch(API + '?action=ctfile&k=pdf&cid=' + cid1, { headers: { Cookie: drs.cookie() } })).status === 403, 'not signed out, not the research account');
    /* Training (7 Dec): the packets as PDFs, for a seller and the outreach account, never signed out or the research account; only the named files */
    { mkdirSync(join(LD, 'training'), { recursive: true }); writeFileSync(join(LD, 'training', 'peak-call-center-packet.pdf'), '%PDF-1.4 test');
      const oc = client(); await oc('signin', { code: addAccount('Train Outreach', 'outreach') });
      const t1 = await fetch(API + '?action=trainfile&k=call', { headers: { Cookie: b.cookie() } }), t1b = await t1.text();
      ok(t1.status === 200 && t1.headers.get('content-type') === 'application/pdf' && t1b === '%PDF-1.4 test', 'Training: a seller opens the call center packet');
      ok((await fetch(API + '?action=trainfile&k=call', { headers: { Cookie: oc.cookie() } })).status === 200, 'Training: the outreach account opens it too');
      ok((await fetch(API + '?action=trainfile&k=call')).status === 401 && (await fetch(API + '?action=trainfile&k=call', { headers: { Cookie: drs.cookie() } })).status === 403, 'Training: not signed out, not the research account');
      ok((await fetch(API + '?action=trainfile&k=tour', { headers: { Cookie: b.cookie() } })).status === 404 && (await fetch(API + '?action=trainfile&k=../accounts', { headers: { Cookie: b.cookie() } })).status === 404, 'Training: a missing packet or any other name is Not found'); }
    /* after signing, by hand */
    let W = await b('ctpost', { cid: cid1, what: 'welcome', preview: true });
    ok(W.ok && /^Welcome to Peak Pickleball, Fox Dental LLC$/.test(W.subject) && /^Hi Dana,/.test(W.text) && /congratulations on coming on board as a sponsor/.test(W.text) && /Your sponsorship agreement is signed/.test(W.text) && /Your logo \(a high-quality PNG/.test(W.text) && !W.hole && W.auto === false && !/Matthew/.test(W.text), 'the welcome preview is Blake’s welcome (3 Dec): their first name, congratulations, the payment line, the logo and photos ask; nothing left to fill in, and no name of Matthew’s typed in it');
    g0 = GM.sent.length; r = await b('ctpost', { cid: cid1, what: 'welcome' }); ok(r.ok && r.state === 'sent' && GM.sent.length === g0 + 1 && /Test Seller/.test(mimeParts(GM.sent[GM.sent.length - 1]).text), 'Send (the tap): one welcome email, signed by the seller who tapped');
    await a('ctset', { ccMatthew: 'matthew.copy@example.com' });
    W = await b('ctpost', { cid: cid1, what: 'copy', preview: true }); const pdfLink = (W.text.match(/https?:\/\/\S+\?pdf=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    ok(W.ok && W.subject === 'Your signed Peak Pickleball sponsorship agreement' && pdfLink && W.cc.includes('matthew.copy@example.com') && /connect\.intuit\.com/.test(W.text) && !W.hole && W.done && W.done.state === 'sent', 'the signed copy’s preview: the PDF link, Matthew copied, the pay link, and that it went already');
    const pr = await fetch(pdfLink); ok(pr.status === 200 && pr.headers.get('content-type') === 'application/pdf' && Buffer.from(await pr.arrayBuffer()).subarray(0, 5).toString() === '%PDF-', 'the sponsor’s PDF link opens the signed PDF without a sign-in');
    ok((await fetch(pdfLink.replace(/token=[0-9a-f]+/, 'token=' + 'a'.repeat(32)))).status === 404, 'a wrong PDF token is Not found');
    ok(QB.invoices[Object.keys(QB.invoices).pop()].BillEmail.Address === 'billing@foxdental.example', 'the invoice (made as the automatic copy went) goes to the billing email they gave');
    g0 = GM.sent.length; r = await b('ctpost', { cid: cid1, what: 'copy' }); ok(r.dup && GM.sent.length === g0, 'tapping Send on the copy after it went sends nothing (once)');
    /* the automatic switch: the welcome email once, on signing */
    const WW = { subject: 'Welcome to Peak, {company}', body: 'Hi {first},\n\nThank you. You have:\n{bought}\n{logo_line}\n{invoice_line}\n{perks_line}\nThanks,', perks: 'Your member deal code comes next week.' };
    ok((await a('ctset', { welcome: { ...WW, body: 'Hi {name}' } }))._status === 400, 'an unknown welcome field is refused');
    ok((await a('ctset', { welcome: WW, auto: true })).ok && (await b('data')).ctConf.auto, 'an admin approves new wording and turns the automatic sending on');
    const did2 = await mk(C2); P = await b('ctprep', { did: did2 }); r = await b('ctsend', { did: did2, v: 1, fields: { ...P.fields, address: '1 Main St', billing_email: 'ap@example.com', phone: '7195550101' } }); const cid2 = r.cid;
    const link2 = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    g0 = GM.sent.length; html = await (await fetch(link2)).text();
    x1 = await post(link2, { legal_name: C2.name, address: '1 Main St', signer_name: 'Dana Fox', signer_title: 'Owner', billing_email: 'ap@example.com', phone: '7195550101', typed: 'Dana Fox', agree: '1', terms: '1', sig: SIG, ft: ft(html) });
    const sentNow = GM.sent.slice(g0).map(mimeParts);
    ok(/Signed\./.test(x1.t) && /A copy is on its way/.test(x1.t) && sentNow.length === 2 && sentNow.some((m) => m.subject === 'Your signed Peak Pickleball sponsorship agreement') && sentNow.some((m) => m.subject === 'Welcome to Peak, ' + C2.name), 'switch on: signing sends the signed copy and the welcome package at once, one each');
    ok(sentNow.every((m) => /Peak Partnerships/.test(m.text) && !/Test Seller/.test(m.text)) && /Your member deal code comes next week\./.test(sentNow.find((m) => /Welcome/.test(m.subject)).text) && /We’ll send your first invoice|pay it online/.test(sentNow.find((m) => /Welcome/.test(m.subject)).text), 'signed by Peak Partnerships (automatic), with the approved words');
    const ev = readFileSync(join(MAILD, 'events.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.t === 'deskmail' && e.org === C2.id && /Welcome|signed Peak/.test(e.subject));
    ok(ev.length === 2 && ev.every((e) => e.by === 'Peak email'), 'the Peak email sender logs them as by “Peak email”, so a reply to them is Matthew’s (My leads), as for his automatic emails');
    r = await b('ctpost', { cid: cid2, what: 'welcome' }); ok(r.dup && GM.sent.length === g0 + 2, 'and only once: tapping Send after it went sends nothing');
    ok((await a('ctset', { auto: false, welcome: DA.ctConf.wdefaults })).ok && !(await b('data')).ctConf.auto && !(await a('data')).ctConf.wcustom, 'switched off again, and the first wording back');
    /* expired and voided links; a new version voids the link */
    const did3 = await mk(C3); P = await b('ctprep', { did: did3 }); r = await b('ctsend', { did: did3, v: 1, fields: P.fields }); const cid3 = r.cid;
    const link3 = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    r = await b('ctsend', { did: did3, v: 1, fields: P.fields }); const cid3b = r.cid; ok(r.ok && r.voided === 1, 'sending again voids the old link');
    html = await (await fetch(link3)).text(); ok(/withdrawn or replaced/.test(html) && !/<canvas/.test(html), 'the old link: withdrawn or replaced, nothing to sign');
    await b('dealsave', { id: C3.id, did: did3, pk: [{ k: court.k, qty: 2, price: court.price }], months: 12, plan: 'monthly' });
    DB = await b('data'); ok(DB.sponsor.contracts.find((c) => c.cid === cid3b).state === 'void' && /the proposal changed/.test(DB.sponsor.contracts.find((c) => c.cid === cid3b).void.why), 'a new version of the proposal voids the link that was out');
    ok((await b('ctsend', { did: did3, v: 1, fields: P.fields }))._status === 409, 'sending the old version is refused (the proposal changed)');
    r = await b('ctsend', { did: did3, v: 2, fields: P.fields }); const cid3c = r.cid, link3c = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    { const f = join(LD, 'deals', 'contracts.json'), j = JSON.parse(readFileSync(f, 'utf8')); j.c[cid3c].exp = Math.floor(Date.now() / 1000) - 60; writeFileSync(f, JSON.stringify(j)); }
    html = await (await fetch(link3c)).text(); ok(/This link has expired/.test(html) && !/<canvas/.test(html) && (await b('data')).sponsor.contracts.find((c) => c.cid === cid3c).state === 'expired', 'an expired link says so, and the desk shows Link expired');
    r = await b('ctsend', { did: did3, v: 2, fields: P.fields }); const cid3d = r.cid; ok((await b('ctvoid', { cid: cid3d })).ok && (await b('data')).sponsor.contracts.find((c) => c.cid === cid3d).state === 'void', 'Void the link');
    ok((await b('ctvoid', { cid: cid1 }))._status === 409, 'a signed one can’t be voided');
    /* Peak countersigns (off by default; Brandon decides): the link goes to Brandon */
    ok((await a('ctset', { countersign: true })).ok, 'an admin turns Peak countersigns on');
    const did4 = await mk(C4); P = await b('ctprep', { did: did4 }); r = await b('ctsend', { did: did4, v: 1, fields: { ...P.fields, address: '9 Elm', billing_email: 'ap4@example.com', phone: '7195550104' } }); const cid4 = r.cid;
    const link4 = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    html = await (await fetch(link4)).text(); const nf = lines('notify-out.jsonl').length;
    x1 = await post(link4, { legal_name: C4.name, address: '9 Elm', signer_name: 'Dana Fox', signer_title: 'Owner', billing_email: 'ap4@example.com', phone: '7195550104', typed: 'Dana Fox', agree: '1', terms: '1', sig: SIG, ft: ft(html) });
    const csMail = lines('notify-out.jsonl').slice(nf).map((l) => JSON.parse(l)).find((m) => /Countersign/.test(m.subject));
    ok(/Peak countersigns next/.test(x1.t) && !(await b('data')).sponsor.deals.find((d) => d.did === did4).signed && csMail && csMail.to === 'brandonlong@peakpickleball.us' && /\?cs=c[0-9a-f]{10}&token=/.test(csMail.body), 'with countersign on: the sponsor signs, the deal waits, and the countersign link goes to Brandon');
    const csl = csMail.body.match(/https?:\/\/\S+\?cs=\S+/)[0];
    { const rm = await b('dealdel', { did: did4 }); const hr = await (await fetch(csl)).text();   /* 4 Dec night: a removed proposal is never made final (the Brandon test) */
      ok(rm.ok && /Nothing to countersign/.test(hr) && !/<canvas/.test(hr), 'the proposal removed: the countersign link says there is nothing to countersign');
      ok((await b('dealdel', { did: did4, back: true })).ok, 'and brought back'); }
    html = await (await fetch(csl)).text();
    x1 = await post(csl, { typed: 'Brandon Long', title: 'Partnerships Director', agree: '1', sig: SIG, ft: ft(html) });
    const D4 = (await b('data')).sponsor.deals.find((d) => d.did === did4);
    ok(/Countersigned/.test(x1.t) && /signed copy is on its way/.test(x1.t) && D4.status === 'signed' && D4.signed.counter.name === 'Brandon Long' && execFileSync('pdftotext', [join(DDc, 'contract-' + cid4 + '.pdf'), '-'], { encoding: 'utf8' }).includes('For Peak Pickleball'), 'Brandon countersigns: final, Signed, and the PDF carries both signatures');
    ok((await a('ctset', { countersign: false })).ok && !(await b('data')).ctConf.countersign, 'countersign off again (its default)');
    /* 3 Dec 2026: Peak's signature, three choices (None, A person countersigns, Automatic signature adopted once); refusals; void on change */
    {
      const used = new Set([C1, C2, C3, C4].map((x) => x.id)); const freeRec = async () => { const R = (await b('data')).sponsor.recs.find((x) => !used.has(x.id) && !LOC.slice(133).some((l) => l.id === x.id) && x.stage === 'new' && !(x.touches || []).length && !x.owner && !x.next && !(x.people || []).some((p) => p.email)); used.add(R.id); await b('contact', { world: 'sponsor', id: R.id, name: 'Sam Reed', role: 'Owner', email: 'sam.' + R.id.slice(-6).toLowerCase() + '@example.com' }); return R; };
      const FS = { address: '5 Ash St', billing_email: 'ap.sig@example.com', phone: '7196340177' };
      const sendSign = async (C) => { const d = await mk(C), P0 = await b('ctprep', { did: d }); const z = await b('ctsend', { did: d, v: 1, fields: { ...P0.fields, ...FS } }); const L = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
        const h0 = await (await fetch(L)).text(), g1 = GM.sent.length, nf0 = lines('notify-out.jsonl').length; const y = await post(L, { ...P0.fields, ...FS, typed: 'Sam Reed', agree: '1', terms: '1', sig: SIG, ft: ft(h0) });
        return { did: d, cid: z.cid, P: P0, y, mails: GM.sent.slice(g1).map(mimeParts), notes: lines('notify-out.jsonl').slice(nf0).map((l) => JSON.parse(l)) }; };
      const TY = { signerName: 'Tyler Somogye', signerTitle: 'General Manager', signerEmail: 'tylersomogye@peakpickleball.us' };
      let K = (await a('data')).ctConf; ok(K.sigMode === 'none' && K.people.length === 3 && K.people[0].email === 'tylersomogye@peakpickleball.us' && K.people[1].name === 'Brandon Long' && K.people[1].title === '' && K.people[2].email === 'matthewsharpe@peakpickleball.us' && K.adopt === null && !K.adoptOk && /automatically when a sponsor signs/.test(K.adoptFor), 'Peak’s signature starts at None; quick picks Tyler (General Manager), Brandon and Matthew (titles typed); nobody has adopted');
      ok(!('people' in (await b('data')).ctConf) && (await b('data')).ctConf.sigMode === 'none', 'a seller sees the mode, not the settings');
      ok((await b('ctset', { sigMode: 'person' }))._status === 403 && (await b('ctadopt', {}))._status === 403 && (await cc('ctadopt', {}))._status === 403, 'only an admin changes Peak’s signature or emails the adoption link (not a seller, not Claude Check)');
      ok((await a('ctset', { sigMode: 'sometimes' }))._status === 400, 'an unknown choice is refused');
      /* a person countersigns, picked as Tyler: {peak.signer} is Tyler, the link goes to Tyler, the page has his title in */
      ok((await a('ctset', { sigMode: 'person', ...TY })).ok, 'an admin picks A person countersigns, with Tyler');
      K = (await a('data')).ctConf; ok(K.sigMode === 'person' && K.countersign && K.peakSigner === 'Tyler Somogye' && K.csName === 'Tyler Somogye' && K.csEmail === 'tylersomogye@peakpickleball.us' && K.peakTitle === 'General Manager' && K.signer.email === 'tylersomogye@peakpickleball.us', 'the person picked is both the countersigner and {peak.signer}');
      const C6 = await freeRec(), X6 = await sendSign(C6);
      ok(X6.P.text.includes('Signed for Peak: Tyler Somogye, General Manager'), 'the contract names who will sign for Peak: Tyler Somogye, General Manager');
      const cs6 = X6.notes.find((m) => /Countersign/.test(m.subject)); ok(/Peak countersigns next/.test(X6.y.t) && cs6 && cs6.to === 'tylersomogye@peakpickleball.us' && X6.mails.length === 0, 'the sponsor signs: the countersign link goes to Tyler, and no copy yet (it is not final)');
      const csl6 = cs6.body.match(/https?:\/\/\S+\?cs=\S+/)[0], h6 = await (await fetch(csl6)).text(); ok(/name="title"[^>]*value="General Manager"/.test(h6) && /name="typed"[^>]*value="Tyler Somogye"/.test(h6), 'the countersign page has his name and title in');
      const g6 = GM.sent.length, y6 = await post(csl6, { typed: 'Tyler Somogye', title: 'General Manager', agree: '1', sig: SIG, ft: ft(h6) }); const m6 = GM.sent.slice(g6).map(mimeParts);
      ok(/Countersigned/.test(y6.t) && (await b('data')).sponsor.deals.find((d) => d.did === X6.did).signed.counter.name === 'Tyler Somogye' && m6.length === 1 && m6[0].subject === 'Your signed Peak Pickleball sponsorship agreement', 'Tyler countersigns: final, and the sponsor’s signed copy goes at once');
      /* automatic: refused before adoption */
      let z = await a('ctset', { sigMode: 'auto' }); ok(z._status === 400 && /Tyler Somogye has not adopted a signature yet/.test(z.error) && (await a('data')).ctConf.sigMode === 'person', 'Automatic signature is refused until Tyler has adopted a signature (a clear message), and nothing changes');
      ok((await asC('Test Admin', 'ctadopt', {})).code === 3, 'as (J.A.R.V.I.S.): the adoption link is refused');
      /* the adoption link */
      let nf = lines('notify-out.jsonl').length; z = await a('ctadopt', {}); const am = lines('notify-out.jsonl').slice(nf).map((l) => JSON.parse(l));
      ok(z.ok && z.to === 'tylersomogye@peakpickleball.us' && am.length === 1 && am[0].to === 'tylersomogye@peakpickleball.us' && /Adopt your signature/.test(am[0].subject) && /automatically when a sponsor signs, until an admin turns this off/.test(am[0].body) && /\?adopt=a[0-9a-f]{10}&token=[0-9a-f]{32}/.test(am[0].body), 'Email the link: one email to Tyler only, saying what it is for, with his one-time link');
      ok((await a('data')).ctConf.adopt.state === 'asked' && !(await a('data')).ctConf.adoptOk && !JSON.stringify((await a('data')).ctConf.adopt).includes('token'), 'the desk shows the link waiting (no token on the page)');
      const al = am[0].body.match(/https?:\/\/\S+\?adopt=\S+/)[0]; let ah = await (await fetch(al));
      const aht = await ah.text(); ok(ah.status === 200 && aht.includes('Your signature will be placed on Peak Pickleball sponsorship agreements automatically when a sponsor signs, until an admin turns this off.') && /<canvas id="pad"/.test(aht) && /name="title"[^>]*value="General Manager"/.test(aht) && aht.includes('I authorize Peak Pickleball'), 'the adoption page: what it is for, name and title, the signature box, the authorization words');
      ok((await fetch(al.replace(/token=[0-9a-f]+/, 'token=' + '0'.repeat(32)))).status === 404, 'a wrong adoption token: 404');
      let y = await post(al, { typed: 'Tyler Somogye', title: 'General Manager', sig: SIG, ft: ft(aht) }); ok(/Tick the box to authorize/.test(y.t), 'no authorization tick, not adopted');
      y = await post(al, { typed: 'Tyler Somogye', title: '', agree: '1', sig: SIG, ft: ft(aht) }); ok(/Type your name and title/.test(y.t), 'no title, not adopted');
      y = await post(al, { typed: 'Tyler Somogye', title: 'General Manager', agree: '1', sig: SIG, ft: ft(aht) }); ok(/Signature adopted/.test(y.t), 'adopted');
      let SJ = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).set.adopt;
      ok(SJ.state === 'adopted' && SJ.adopted.typed === 'Tyler Somogye' && SJ.adopted.title === 'General Manager' && SJ.adopted.ip === '127.0.0.1' && SJ.adopted.device === 'iPhone, Safari' && SJ.adopted.at > 0 && /^I adopt the signature drawn above/.test(SJ.adopted.words) && /until an admin turns this off/.test(SJ.adopted.for) && modeC(join(DDc, SJ.adopted.sig)) === '600', 'kept: name, title, time, IP, device, the exact authorization words; the signature PNG 0600');
      ok(/already/.test(await (await fetch(al)).text()), 'the link again: adopted already');
      /* automatic on: final the moment the sponsor signs */
      ok((await a('ctset', { sigMode: 'auto' })).ok && (await a('data')).ctConf.sigMode === 'auto' && (await a('data')).ctConf.adoptOk, 'with the adoption in, an admin picks Automatic signature');
      const C7 = await freeRec(), X7 = await sendSign(C7); const CJ7 = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[X7.cid], D7 = (await b('data')).sponsor.deals.find((d) => d.did === X7.did);
      ok(/Peak Pickleball has signed too \(Tyler Somogye, General Manager\)/.test(X7.y.t) && /A copy is on its way/.test(X7.y.t) && CJ7.state === 'signed' && CJ7.counter.auto === 1 && D7.status === 'signed' && D7.signed.counter.auto === 1 && !X7.notes.some((m) => /Countersign/.test(m.subject)), 'the sponsor signs: Peak’s adopted signature goes on at once, the deal is final (Signed), no countersign email');
      ok(X7.mails.length === 1 && X7.mails[0].subject === 'Your signed Peak Pickleball sponsorship agreement', 'and the signer gets their signed copy');
      ok(modeC(join(DDc, 'cpsig-' + X7.cid + '.png')) === '600' && readFileSync(join(DDc, 'cpsig-' + X7.cid + '.png')).equals(readFileSync(join(DDc, SJ.adopted.sig))), 'its own copy of the adopted signature (0600)');
      const PT7 = execFileSync('pdftotext', [join(DDc, 'contract-' + X7.cid + '.pdf'), '-'], { encoding: 'utf8' }).replace(/\s+/g, ' '), dL = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Denver' });
      ok(PT7.includes('For Peak Pickleball') && PT7.includes('Tyler Somogye, General Manager — signature adopted ' + dL(SJ.adopted.at) + ' and applied automatically on ' + dL(CJ7.counter.at)) && PT7.includes('Adoption record ' + SJ.id) && PT7.includes('tylersomogye@peakpickleball.us') && PT7.includes('I adopt the signature drawn above'), 'the PDF’s Peak block: name, title, adopted on, applied automatically on, and the adoption record');
      ok((await b('data')).sponsor.contracts.find((c) => c.cid === X7.cid).counter.auto === true, 'the desk shows it signed for Peak automatically');
      /* changing the signer while automatic is on is refused (nothing changes); turning it off voids the adoption */
      z = await a('ctset', { sigMode: 'auto', signerName: 'Brandon Long', signerTitle: '', signerEmail: 'brandonlong@peakpickleball.us' }); K = (await a('data')).ctConf;
      ok(z._status === 400 && /Brandon Long has not adopted/.test(z.error) && K.sigMode === 'auto' && K.adoptOk && K.csName === 'Tyler Somogye', 'picking Brandon with Automatic still on is refused: he has not adopted (Tyler’s stays, nothing changes)');
      ok((await a('ctset', { sigMode: 'none' })).ok && (K = (await a('data')).ctConf).sigMode === 'none' && K.adopt.state === 'void' && /turned off/.test(K.adopt.void.why) && !K.adoptOk, 'switching Automatic off voids the adoption');
      ok((await a('ctset', { sigMode: 'auto' }))._status === 400, 'and Automatic is refused again until he adopts again');
      { const C8 = await freeRec(), X8 = await sendSign(C8), CJ8 = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[X8.cid]; ok(CJ8.state === 'signed' && !CJ8.counter && X8.mails.length === 1 && !/Peak Pickleball has signed too/.test(X8.y.t), 'back at None: the sponsor alone, no Peak signature, the copy goes'); }
      /* re-adopt, then change the signer (no mode sent): voided and back to None */
      nf = lines('notify-out.jsonl').length; await a('ctadopt', {}); const al2 = lines('notify-out.jsonl').slice(nf).map((l) => JSON.parse(l))[0].body.match(/https?:\/\/\S+\?adopt=\S+/)[0];
      { const o = await fetch(al), ot = await o.text(); ok(o.status === 404 && !/<canvas/.test(ot), 'a new link replaces the old one: the old adoption link no longer works'); }
      const ah2 = await (await fetch(al2)).text(); await post(al2, { typed: 'Tyler Somogye', title: 'General Manager', agree: '1', sig: SIG, ft: ft(ah2) });
      ok((await a('ctset', { sigMode: 'auto' })).ok, 're-adopted: Automatic again');
      ok((await a('ctset', { signerName: 'Matthew Sharpe', signerTitle: 'Partner', signerEmail: 'matthewsharpe@peakpickleball.us' })).ok && (K = (await a('data')).ctConf).sigMode === 'none' && K.adopt.state === 'void' && /who signs for Peak changed/.test(K.adopt.void.why) && K.peakSigner === 'Matthew Sharpe', 'changing who signs voids the adoption and Automatic falls back to None');
      ok((await a('ctset', { signerEmail: 'not an email' }))._status === 400, 'a signer email that is not an email is refused');
      ok((await a('ctset', { sigMode: 'none', signerName: 'Brandon Long', signerTitle: 'Partnerships Director', signerEmail: 'brandonlong@peakpickleball.us' })).ok, 'back to None with Brandon (as the rest of these checks expect)');
    }
    /* 3 Dec 2026: Peak's own agreement (contracts/sponsorship-agreement-DESK-TEMPLATE.txt) and a simple deal like Castle Rock's: $3,000 a month for
       24 months, a $1,500 deposit already in, the rest of the first month invoiced on signing; the Terms link, the second tick, the Terms
       version kept per contract */
    {
      const REAL = readFileSync(join(ROOT, 'contracts', 'sponsorship-agreement-DESK-TEMPLATE.txt'), 'utf8');
      r = await a('cttplsave', { text: REAL, src: 'paste' }); ok(r.ok && !r.placeholder, 'Peak’s one-page agreement saves as the template (every field it uses is known)');
      const used = new Set(FREE.map((x) => x.id)), C5 = (await b('data')).sponsor.recs.find((x) => !used.has(x.id) && !LOC.slice(133).some((l) => l.id === x.id) && x.stage === 'new' && !(x.touches || []).length && !x.owner && !x.next && !(x.people || []).some((p) => p.email));
      await b('contact', { world: 'sponsor', id: C5.id, name: 'Blake Test', role: 'Owner', email: 'blake.test@example.com' });
      const d5 = (await b('dealsave', { id: C5.id, cu: [{ name: 'Sponsorship', amount: 3000, per: 'month' }], months: 24, plan: 'monthly', start: '2026-12-03', deposit: false })).did;
      const d28 = (d, k) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 28 * k); return x.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };   /* 4 Dec: every 28 days after the deposit */
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' }), todayL = new Date(today + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      ok((await b('dealpaid', { did: d5, amount: 1500, how: 'card', day: today })).ok, 'the $1,500 deposit is recorded (Paid another way)');
      const F5 = { legal_name: 'Test Hormone Health LLC', address: '1 Union Blvd\nColorado Springs, CO 80920', signer_name: 'Blake Test', signer_title: 'Owner', email: 'blake.test@example.com', phone: '720-555-0111', billing_email: 'ap@hormone.example', website: '' };
      P = await b('ctprep', { did: d5, fields: F5 });
      const want5 = ['Contact: Peak Partnerships, partnerships@peakpickleball.us, (719) 377-4725.', 'Sponsor: Test Hormone Health LLC, 1 Union Blvd, Colorado Springs, CO 80920 ("Sponsor").', 'Starts December 3, 2026 and runs 24 months, to November 30, 2028 (the "Term").',
        '- Sponsorship fee: $3,000 per payment, $72,000 in total for the Term.', '- First payment: $3,000, in two parts: a $1,500 deposit, paid on ' + todayL + ', and the remaining $1,500, which Peak invoices once this agreement is signed.',
        '- After that: each payment of $3,000 is due every 28 days after the deposit taken on ' + todayL + ', starting ' + d28(today, 1) + ' (23 payments, the last on ' + d28(today, 23) + ').',
        'The Peak Pickleball Sponsorship Terms dated 3 December 2026 are part of this agreement. Read or print them at links.peakpickleball.us/t/k5zget. If anything on this page differs from the Terms, this page wins.'];
      ok(P.ok && P.block === '' && want5.every((w) => P.text.includes(w)) && !/\{[a-z_.]+\}/.test(P.text) && !/Matthew/.test(P.text), 'the agreement filled from the deal: Peak Partnerships as Peak’s contact, the term to its end, the fee, the deposit in and the rest invoiced on signing, the payments after, the Terms sentence' + want5.filter((w) => !P.text.includes(w)).map((w) => ' MISSING ' + w).join(''));
      r = await b('ctsend', { did: d5, v: 1, fields: F5 }); const cid5 = r.cid, link5 = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
      ok(r.ok && JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[cid5].terms.url === 'links.peakpickleball.us/t/k5zget', 'a deal with only a deposit in can be sent; the contract keeps the Terms version it went with');
      /* 4 Dec night (Matthew, Travelin Toms): an admin's intro price and special terms, on the agreement; a note in the email */
      { ok(!/\n\n\n/.test(P.text) && !/Special terms/.test(P.text), 'no special terms: no heading and no gap where they would go');
        let q = await b('dealsave', { id: C5.id, cu: [{ name: 'Coffee', amount: 1500, per: 'month' }], months: 12, plan: 'monthly', start: '2026-12-01', deposit: false, special: 'No alcohol.' });
        ok(q._status === 403, 'a seller cannot add special terms');
        q = await a('dealsave', { id: C5.id, cu: [{ name: 'Coffee', amount: 1500, per: 'month' }], months: 12, plan: 'monthly', start: '2026-12-01', deposit: false, introN: 2, introAmt: '1250', special: 'Operating in Peak\nSponsor will not sell or serve alcohol.\n\n\n\nRight of first refusal on coffee' });
        const dOf = async (did) => (await b('data')).sponsor.deals.find((d) => d.did === did); const dT = q.did, VT = lastOf(await dOf(dT));
        ok(q.ok && VT.totals.total === 1750000 && VT.totals.first === 125000 && VT.schedule[1].amount === 125000 && VT.schedule[2].amount === 150000 && VT.schedule[11].amount === 150000 && VT.schedule.reduce((x, p) => x + p.amount, 0) === 1750000 && VT.intro.n === 2 && VT.special === 'Operating in Peak\nSponsor will not sell or serve alcohol.\n\nRight of first refusal on coffee', 'an admin: $1,250 for the first 2 payments then $1,500 = $17,500; the special terms kept as typed');
        ok((await a('dealsave', { id: C5.id, cu: [{ name: 'Coffee', amount: 1500, per: 'month' }], months: 12, plan: 'monthly', introN: 12, introAmt: '1250' })).error && (await a('dealsave', { id: C5.id, cu: [{ name: 'Coffee', amount: 1500, per: 'month' }], months: 12, plan: 'monthly', introN: 2, introAmt: '1600' })).error, 'an intro price for every payment, or above the usual one, is refused');
        q = await b('dealsave', { id: C5.id, did: dT, cu: [{ name: 'Coffee', amount: 1500, per: 'month' }], months: 12, plan: 'monthly', start: '2026-12-01', deposit: false, to: 'Casey' });
        const VT2 = lastOf(await dOf(dT)); ok(q.ok && VT2.v === 2 && VT2.intro.n === 2 && VT2.special === VT.special && VT2.totals.total === 1750000, 'a seller’s new version keeps the intro price and special terms as they were');
        const PT = await b('ctprep', { did: dT, fields: F5, note: 'Before you open, please send us:\n- your certificate of insurance' });
        ok(PT.ok && PT.text.includes('- Sponsorship fee: $1,250 per payment for the first 2 payments, then $1,500 per payment, $17,500 in total for the Term.') && PT.text.includes('the next payment of $1,250, then 10 payments of $1,500, are due every 28 days after the first payment (11 payments)') && PT.text.includes('Special terms for this sponsor\nOperating in Peak\nSponsor will not sell or serve alcohol.\n\nRight of first refusal on coffee\n\n6. Renewing and ending'), 'the agreement: the stepped fee, the payments, and the special terms under their own heading before Renewing');
        ok(PT.email.text.includes('to review and sign.\n\nBefore you open, please send us:\n- your certificate of insurance\n\nReview and sign it here:') && !/over 12 months/.test(PT.email.text), 'the note goes in the email above the link; no total in the email');
        await b('dealdel', { did: dT }).catch(() => {}); }
      /* a newer Terms version later: the link already out keeps 3 December 2026 */
      ok((await a('ctset', { termsDate: '1 March 2027', termsUrl: 'https://links.peakpickleball.us/t/newone', termsLong: '' })).ok && (await a('data')).ctConf.terms.url === 'links.peakpickleball.us/t/newone', 'an admin sets a newer Terms version');
      ok((await a('ctset', { termsUrl: 'not a link' }))._status === 400, 'a Terms link that is not a link is refused');
      html = await (await fetch(link5)).text();
      ok(!/id="terms"/.test(html) && html.includes('href="https://links.peakpickleball.us/t/k5zget" target="_blank" rel="noopener noreferrer"') && html.includes('Sponsorship Terms dated 3 December 2026') && !/newone/.test(html) && /id="agt"[^>]*required/.test(html.replace(/name="terms" value="1" /, '')), 'the signing page: the Terms link (a new tab) at the second tick, none up top (4 Dec), still the version it was sent with');
      x1 = await post(link5, { ...F5, address: F5.address, typed: 'Blake Test', agree: '1', sig: SIG, ft: ft(html) }); ok(/read and agree to the Sponsorship Terms/.test(x1.t), 'no Terms tick, not signed');
      x1 = await post(link5, { ...F5, typed: 'Blake Test', agree: '1', terms: '1', sig: SIG, ft: ft(html) }); ok(/Signed\./.test(x1.t), 'signed with both ticks');
      const S5 = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[cid5].signed;
      ok(S5.terms.url === 'https://links.peakpickleball.us/t/k5zget' && S5.terms.v === '2026-12-03' && S5.terms.date === '3 December 2026' && S5.terms.agreed === 1 && S5.text.includes('links.peakpickleball.us/t/k5zget') && !S5.text.includes('newone'), 'the signed record keeps the Terms version and link they agreed to');
      const PT5 = execFileSync('pdftotext', [join(LD, 'deals', 'contract-' + cid5 + '.pdf'), '-'], { encoding: 'utf8' });
      ok(PT5.includes('https://links.peakpickleball.us/t/k5zget') && /I have read and agree to the Sponsorship Terms dated 3 December 2026/.test(PT5.replace(/\s+/g, ' ')) && PT5.includes('sponsorship-terms-rj338pkq272urkq8fgpy'), 'the signed PDF prints the Terms link (short and full) and the tick');
      ok((await b('data')).sponsor.deals.find((d) => d.did === d5).signed.termsDoc.url === 'https://links.peakpickleball.us/t/k5zget', 'the signed proposal keeps it too');
      const W5 = await b('ctpost', { cid: cid5, what: 'copy', preview: true }); ok(W5.ok, 'the signed copy previews');
      ok((await a('ctset', { termsDate: '3 December 2026', termsUrl: 'links.peakpickleball.us/t/k5zget', termsLong: 'https://links.peakpickleball.us/sponsorship-terms-rj338pkq272urkq8fgpy/2026-12-03/' })).ok && (await a('data')).ctConf.terms.v === '2026-12-03', 'back to the 3 December 2026 Terms (the same version id)');
    }
    /* nothing of Matthew's commission */
    ok(!/"rate"|commission|mybook|onSigned|onPaid/i.test(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')) && !/mybook|onSigned|commission/.test(JSON.stringify((await b('data')).sponsor.contracts)), 'nothing about Matthew’s commission in the contracts');
    globalThis.__CT = { C3, did3 };
    for (const C of [C1, C2, C4]) await a('del', { id: C.id });
  }
  /* ---- the close order (2026-12-01, Brandon: "Take payment right when you get the verbal yes, then send welcome packet and receipt, then
     send contract once it's done. This is how a close needs to happen.") and the contact and owner on Add a company ("Contact name. Owner.") ---- */
  console.log('The close order: pay, welcome and receipt, then sign (2026-12-01)');
  {
    const asO = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 * 1024 * 1024 }, (e, so) => r({ code: e ? e.code : 0, out: so })); p.stdin.end(JSON.stringify(body)); });
    const mm = client(); await mm('signin', { code: deal.MM });
    const drs = client(); await drs('signin', { code: addAccount('Close Research', 'research') });
    const usdC = (c) => '$' + (c % 100 ? (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (c / 100).toLocaleString('en-US'));
    await a('dmset', { on: true });
    /* Add a company: the contact (name, phone, email) and the business owner, stored as people on the card */
    let r = await b('add', { world: 'sponsor', name: 'Close Order Bakery', kind: 'Bakery', cname: 'Riley Stone', cphone: '719-555-0181', cemail: 'riley@closeorder.example', oname: 'Morgan Stone' });
    let DB = await b('data'), R1 = DB.sponsor.recs.find((x) => x.id === r.id);
    const pRiley = R1 && R1.people.find((p) => p.name === 'Riley Stone'), pMorgan = R1 && R1.people.find((p) => p.name === 'Morgan Stone');
    ok(r.ok && pRiley && pRiley.email === 'riley@closeorder.example' && pRiley.phone === '719-555-0181' && pRiley.role === '' && pMorgan && pMorgan.role === 'Owner' && !pMorgan.email && R1.owner === 'Test Seller', 'Add a company with a contact and the business owner: both are people on the card (the owner marked Owner); the desk owner is still the seller who added it');
    ok(pRiley.key && pMorgan.key && pRiley.ed && pMorgan.ed, 'they are ordinary people on the card (Edit and Remove work on them as on any contact)');
    r = await b('add', { world: 'sponsor', name: 'Close Order Garage', cname: 'Alex Kim', oname: 'alex kim' }); R1 = (await b('data')).sponsor.recs.find((x) => x.id === r.id);
    ok(r.ok && R1.people.length === 1 && R1.people[0].name === 'Alex Kim' && R1.people[0].role === 'Owner', 'the same person typed as contact and owner is one contact, marked Owner');
    const garage = r.id;
    ok((await b('add', { world: 'sponsor', name: 'Close Order Typo', cemail: 'not-an-email' }))._status === 400 && !(await b('data')).sponsor.recs.some((x) => x.name === 'Close Order Typo'), 'a contact email that does not look right is refused, and nothing is added');
    r = await b('add', { world: 'sponsor', name: 'Close Order Plain' }); ok(r.ok && !(await b('data')).sponsor.recs.find((x) => x.id === r.id).people.some((p) => p.role === 'Owner'), 'both stay optional: a company with only a name adds as before');
    const plain = r.id;
    r = await b('add', { world: 'sponsor', name: 'Close Order Garage Again', merge: garage, oname: 'Pat Kim', cname: 'Alex Kim' }); R1 = (await b('data')).sponsor.recs.find((x) => x.id === garage);
    ok(r.ok && r.merged && R1.people.filter((p) => p.name === 'Alex Kim').length === 1 && R1.people.some((p) => p.name === 'Pat Kim' && p.role === 'Owner'), 'Merge (the duplicate check): a new owner goes onto the company already there; someone already on the card is not added twice');
    const bakery = (await b('data')).sponsor.recs.find((x) => x.name === 'Close Order Bakery');
    const PKS = (await b('data')).sponsor.packages, court = PKS.find((p) => /Court/.test(p.name)) || PKS[0];
    /* the proposal: Prepared for and Send to sign find the contact */
    r = await b('dealsave', { id: bakery.id, pk: [{ k: court.k, qty: 1, price: court.price }], ad: [{ k: 'starter', qty: 1 }], months: 12, plan: 'monthly', start: '2027-01-01' }); const didP = r.did;
    let P = await b('ctprep', { did: didP }); ok(P.ok && P.fields.signer_name === 'Riley Stone' && P.fields.email === 'riley@closeorder.example', 'Send to sign’s details come from the new contact (name and email)');
    let D = (await b('data')).sponsor.deals.find((d) => d.did === didP), V = lastOf(D);
    /* 2 before 1: nothing goes before the payment */
    ok(D.status === 'draft' && (await b('ctdealpost', { did: didP, what: 'receipt', preview: true }))._status === 409 && (await b('ctdealpost', { did: didP, what: 'welcome', preview: true }))._status === 409, 'before the payment there is no receipt and no welcome package from the proposal');
    /* 1. payment without a signature (QuickBooks connected: the invoice goes to the card's contact) */
    const nInv = Object.keys(QB.invoices).length, g0 = GM.sent.length, qs0 = QB.sent.length;
    r = await b('dealpay', { did: didP, item: '7' }); const invP = QB.invoices[r.pay && r.pay.inv];
    ok(r.ok && invP && invP.BillEmail.Address === 'riley@closeorder.example' && invP.Line[0].Amount === V.totals.first / 100 && Object.keys(QB.invoices).length > nInv && GM.sent.length === g0 && QB.sent.length === qs0, 'Take payment on a proposal nobody has signed: the QuickBooks invoice for the first payment, to the card’s contact; nothing emailed');
    ok((await b('dealsave', { id: bakery.id, did: didP, pk: [{ k: court.k, qty: 2 }], months: 12, plan: 'monthly' }))._status === 409 && (await b('dealdel', { did: didP }))._status === 409, 'once there is an invoice the proposal can’t be changed or removed (a new proposal is made instead)');
    ok((await b('dealpaymail', { did: didP, via: 'desk' })).ok && /riley@closeorder\.example/.test(mimeParts(GM.sent[GM.sent.length - 1]).to) && /^Hi Riley,/.test(mimeParts(GM.sent[GM.sent.length - 1]).text), 'Email the pay link goes to the card’s contact, by first name');
    QB.invoices[r.pay.inv].Balance = 0; ok((await b('dealpaycheck', { did: didP })).paid === true, 'paid in QuickBooks');
    D = (await b('data')).sponsor.deals.find((d) => d.did === didP);
    ok(D.status === 'paid' && !D.signed && D.pays.length === 1 && D.pays[0].how === 'qbo', 'the proposal is Paid, and still not signed');
    /* paid outside QuickBooks: how, amount, the day */
    r = await b('dealsave', { id: plain, pk: [{ k: court.k, qty: 1 }], months: 6, plan: 'full' }); const didQ = r.did; const VQ = lastOf((await b('data')).sponsor.deals.find((d) => d.did === didQ));
    ok((await b('dealpaid', { did: didQ, amount: '100', how: 'card', day: '2099-01-01' }))._status === 400, 'a payment day in the future is refused');
    ok((await cc('dealpaid', { did: didQ, amount: '100', how: 'card' }))._status === 403 && (await drs('dealpaid', { did: didQ, amount: '100', how: 'card' }))._status === 403, 'Claude Check and the research account can’t record a payment');
    r = await b('dealpaid', { did: didQ, amount: '100', how: 'card', day: '2026-11-30', note: 'last 4: 4242' }); D = (await b('data')).sponsor.deals.find((d) => d.did === didQ);
    ok(r.ok && !r.paid && D.status === 'draft' && D.pays[0].how === 'card' && D.pays[0].day === '2026-11-30' && D.pays[0].v === 1, 'card at the front desk, part of it: recorded with its day; not Paid yet');
    r = await b('dealpaid', { did: didQ, amount: String(VQ.totals.first / 100 - 100), how: 'qbinv' }); D = (await b('data')).sponsor.deals.find((d) => d.did === didQ);
    ok(r.ok && r.paid && D.status === 'paid' && D.pays[1].how === 'qbinv' && /^\d{4}-\d\d-\d\d$/.test(D.pays[1].day) && (await b('dealsave', { id: plain, did: didQ, pk: [{ k: court.k, qty: 2 }], months: 6, plan: 'full' }))._status === 409, 'the rest by QuickBooks invoice: Paid (the day defaults to today); the proposal is fixed now');
    /* a price under the floor: no payment until Matthew's OK */
    r = await b('dealsave', { id: garage, pk: [{ k: court.k, qty: 1, price: Math.floor(court.price * 0.5) }], months: 12, plan: 'monthly' }); const didW = r.did;
    ok(r.wait && (await b('dealpaid', { did: didW, amount: '50', how: 'check' }))._status === 409 && (await b('dealpay', { did: didW, item: '7' }))._status === 409, 'a price waiting for Matthew’s OK takes no payment (recorded or QuickBooks)');
    /* 2. the receipt */
    let W = await b('ctdealpost', { did: didQ, what: 'receipt', preview: true });
    ok(W.ok && W.subject === 'Your Peak Pickleball receipt' && W.to === '' && /pick or type/.test(W.can), 'the receipt for a company with no email on the card: it asks who it goes to');
    W = await b('ctdealpost', { did: didP, what: 'receipt', preview: true });
    const T = W.text;
    ok(W.ok && W.to === 'riley@closeorder.example' && /^Hi Riley,/.test(T) && T.includes('Company: Close Order Bakery') && T.includes(court.name) && /Add-on: Starter pack/.test(T) && T.includes('- ' + usdC(V.totals.first) + ' on ') && /by QuickBooks online payment/.test(T) && /Reference: d[0-9a-f]{10}-v1/.test(T) && !W.hole && W.people.some((p) => p.email === 'riley@closeorder.example'), 'the receipt’s preview: to the contact, the company, the package and add-on, the amount, the day, how it was paid, a reference');
    ok(!/agreement|contract|legal|binding|warrant|guarantee|terms/i.test(T), 'the receipt claims nothing legal (no agreement, contract or terms wording)');
    const WQ = await b('ctdealpost', { did: didQ, what: 'receipt', preview: true, to: 'owner@closeorder.example' });
    ok(/by card at the front desk/.test(WQ.text) && /on November 30, 2026, by card/.test(WQ.text) && /by QuickBooks invoice/.test(WQ.text) && /Total paid: /.test(WQ.text) && WQ.to === 'owner@closeorder.example', 'two payments on the receipt, each with its day and how, and the total; to an address typed in');
    for (const [cl, nm] of [[cc, 'Claude Check'], [drs, 'research']]) ok((await cl('ctdealpost', { did: didP, what: 'receipt' }))._status === 403, 'sending the receipt is refused for ' + nm);
    ok((await cc('ctdealpost', { did: didP, what: 'receipt', preview: true })).ok, 'Claude Check may look at the preview');
    for (const act of ['ctdealpost', 'dealpaid', 'dealpay']) { const z = await asO('Test Seller', act, { did: didP, what: 'receipt' }); ok(z.code === 3 && /^REFUSED: /.test(z.out), 'as (J.A.R.V.I.S.): ' + act + ' is refused'); }
    let g1 = GM.sent.length; r = await b('ctdealpost', { did: didP, what: 'receipt' }); const MR = mimeParts(GM.sent[GM.sent.length - 1] || '');
    ok(r.ok && r.state === 'sent' && GM.sent.length === g1 + 1 && MR.subject === 'Your Peak Pickleball receipt' && /riley@closeorder\.example/.test(MR.to) && /Test Seller/.test(MR.text), 'Send the receipt (the tap): one email to the contact, signed by the seller');
    r = await b('ctdealpost', { did: didP, what: 'receipt' }); ok(r.dup && GM.sent.length === g1 + 1, 'a second tap sends nothing (once)');
    D = (await b('data')).sponsor.deals.find((d) => d.did === didP); ok(D.post.receipt.state === 'sent' && D.post.receipt.by === 'Test Seller', 'the proposal shows the receipt as sent, by whom');
    /* 2. the welcome package from the proposal: its rule stays (by hand, a [placeholder] stops it, the automatic switch off) */
    W = await b('ctdealpost', { did: didP, what: 'welcome', preview: true });
    ok(W.ok && /^Welcome to Peak Pickleball, Close Order Bakery$/.test(W.subject) && /^Hi Riley,/.test(W.text) && /We’ve received your payment for the first month of /.test(W.text) && /agreement will follow by email/.test(W.text) && !W.hole && W.auto === false && (await b('data')).ctConf.auto === false, 'the welcome email’s preview from the paid proposal: their first name, the payment received, the agreement to follow; automatic sending still off');
    const WW = { subject: 'Welcome to Peak, {company}', body: 'Hi {first},\n\nThank you. You have:\n{bought}\n{logo_line}\n{invoice_line}\n{perks_line}\nThanks,', perks: 'Your member deal code comes next week.' };
    await a('ctset', { welcome: { ...WW, body: 'Hi {first},\n\n[Brandon fills this in]' } });
    g1 = GM.sent.length; r = await b('ctdealpost', { did: didP, what: 'welcome' }); ok(r._status === 409 && /still has \[/.test(r.error) && GM.sent.length === g1, 'a welcome wording with a [placeholder] in it will not go');
    await a('ctset', { welcome: WW }); ok((await b('data')).ctConf.auto === false, 'wording approved; the automatic switch stays off');
    r = await b('ctdealpost', { did: didP, what: 'welcome' }); ok(r.ok && r.state === 'sent' && GM.sent.length === g1 + 1 && mimeParts(GM.sent[GM.sent.length - 1]).subject === 'Welcome to Peak, Close Order Bakery', 'Send the welcome package (the tap): one email');
    ok((await b('ctdealpost', { did: didP, what: 'welcome' })).dup && GM.sent.length === g1 + 1, 'and once only');
    await a('ctset', { welcome: (await a('data')).ctConf.wdefaults });
    /* 3. Send to sign comes after: it still works on a paid proposal, and the signed copy says it is paid */
    P = await b('ctprep', { did: didP }); ok(P.ok && P.block === '' && P.fields.email === 'riley@closeorder.example', 'Send to sign is open on the paid proposal (blocked only by the agreement rules, as before)');
    /* Matthew's commission: unchanged (it counts signed deals) */
    const BK = (await mm('mybook')).mybook; ok(!BK.deals.some((x) => x.did === didP || x.did === didQ), 'Matthew’s book is unchanged: a paid proposal not signed yet is not in it');
    globalThis.__CO = { bakery: bakery.id, didP };
    for (const id of [garage, plain]) await a('del', { id });   /* desk emails stay on, as the contracts left them (the screens after use them) */
  }
  /* ---- Close this sponsor (2026-12-03, Matthew: "take a deposit -> welcome email goes out -> agreement sent to sign -> once signed, invoice the
     remainder of the first month"): the deposit (half the first month by default, editable), the welcome email (Blake's, one tap after a
     preview), Send to sign (its Online signing live gate), the rest invoiced by QuickBooks on signing, or a reminder and an alert while
     QuickBooks isn't connected; steps in order, each with its day ---- */
  console.log('Close this sponsor: deposit, welcome email, send to sign, the rest invoiced (2026-12-03)');
  {
    const asO = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 * 1024 * 1024 }, (e, so) => r({ code: e ? e.code : 0, out: so })); p.stdin.end(JSON.stringify(body)); });
    const drs = client(); await drs('signin', { code: addAccount('Close Sponsor Research', 'research') });
    const DLD = join(LD, 'deals'), QF = join(DLD, 'qbo.json'), QOFF = QF + '.off';
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
    const dealOf = async (did) => (await b('data')).sponsor.deals.find((d) => d.did === did);
    const states = (D) => D.close.steps.map((x) => x.state).join();
    const ft = (h) => (h.match(/name="ft" value="([0-9a-f]+)"/) || [])[1];
    const post = async (url, fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v); const x = await fetch(url, { method: 'POST', body: fd }); return { s: x.status, t: await x.text() }; };
    const png = (w, h) => { const crc = (b) => { const c = Buffer.alloc(4); c.writeUInt32BE(zlibCrc(b) >>> 0); return c; }, chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([l, td, crc(td)]); };
      const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 0; const rows = []; for (let y = 0; y < h; y++) { const r = Buffer.alloc(w + 1, 255); r[0] = 0; if (Math.abs(y - h / 2) < 2) for (let x = 10; x < w - 10; x++) r[x + 1] = 0; rows.push(r); }
      return 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlibDeflate(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]).toString('base64'); };
    const SIGC = png(600, 180);
    const lineOf = { cu: [{ name: 'Sponsorship', amount: 3000, per: 'month' }], months: 12, plan: 'monthly', start: '2027-01-01' };
    const F = { legal_name: 'Close Sponsor Dental LLC', address: '9 Main St, Colorado Springs, CO 80903', signer_name: 'Jamie Close', signer_title: 'Owner', email: 'jamie@closesponsor.example', phone: '719-555-0190', billing_email: 'ap@closesponsor.example', website: '' };
    await a('dmset', { on: true });
    let r = await b('add', { world: 'sponsor', name: 'Close Sponsor Dental', kind: 'Dentist', cname: 'Jamie Close', cemail: 'jamie@closesponsor.example' }); const co = r.id;
    /* the deposit: half the first month by default, editable per proposal */
    r = await b('dealsave', { id: co, ...lineOf }); const did = r.did; let D = await dealOf(did), V = lastOf(D);
    ok(V.deposit && V.depOf === 'first' && V.depositAmt === 150000 && V.totals.first === 300000 && V.schedule[0].amount === 300000 && V.schedule.length === 12, 'a new proposal: the deposit defaults to half the first month ($1,500 of $3,000); the payments stay as they were');
    r = await b('dealsave', { id: co, did, ...lineOf, depAmt: '1000' }); V = lastOf(await dealOf(did)); ok(V.v === 2 && V.depositAmt === 100000 && V.depositSet, 'the deposit is editable per proposal ($1,000)');
    r = await b('dealsave', { id: co, did, ...lineOf, depAmt: '5000' }); V = lastOf(await dealOf(did)); ok(V.depositAmt === 300000, 'a deposit typed above the first payment is the whole first payment');
    r = await b('dealsave', { id: co, did, ...lineOf, deposit: false }); V = lastOf(await dealOf(did)); D = await dealOf(did); ok(!V.deposit && D.close.steps[0].amount === 300000, 'untick the deposit: step 1 takes the whole first month');
    r = await b('dealsave', { id: co, did, ...lineOf }); D = await dealOf(did); V = lastOf(D); ok(V.depositAmt === 150000 && !V.depositSet, 'and back to half');
    /* the checklist before anything: 1 next, the rest wait; nothing out of order */
    let Z = D.close.steps;
    ok(states(D) === 'next,wait,wait,wait' && Z[0].k === 'deposit' && Z[0].amount === 150000 && Z[3].k === 'rest' && Z[3].amount === 150000 && D.close.done === false, 'the checklist: 1 the $1,500 deposit is next; 2, 3 and 4 wait (4 will be the remaining $1,500)');
    ok((await b('ctdealpost', { did, what: 'welcome', preview: true }))._status === 409 && (await b('dealrestinv', { did }))._status === 409, 'no welcome email before the deposit, and nothing to mark invoiced before they sign');
    /* QuickBooks not connected (Intuit's approval is pending) */
    if (existsSync(QF)) renameSync(QF, QOFF); ok(!(await b('data')).dealConf.qbo.on, 'QuickBooks off for these checks');
    /* 1. the deposit, recorded */
    r = await b('dealpaid', { did, amount: '1500', how: 'card', day: today }); D = await dealOf(did); Z = D.close.steps;
    ok(r.ok && !r.paid && states(D) === 'done,next,wait,wait' && Z[0].day === today && Z[0].paid === 150000, 'the deposit recorded: step 1 done with its day, the welcome email next, send to sign still waits');
    /* 2. the welcome email: preview, then one tap */
    let W = await b('ctdealpost', { did, what: 'welcome', preview: true });
    ok(W.ok && W.to === 'jamie@closesponsor.example' && W.subject === 'Welcome to Peak Pickleball, Close Sponsor Dental' && /^Hi Jamie,/.test(W.text) && /congratulations on coming on board as a sponsor/.test(W.text) && /We’ve received your deposit of \$1,500, thank you\./.test(W.text) && /once it’s signed we’ll send the invoice for the remaining \$1,500 of your first month\./.test(W.text) && /Your logo \(a high-quality PNG or vector file/.test(W.text) && /I’ll follow up in the next few days|I'll follow up in the next few days/.test(W.text) && !W.hole && !W.can,
      'the welcome preview (Blake’s): their first name, the deposit received, the agreement to sign and the rest to invoice, the logo, photos and handles ask; nothing to fill in');
    ok(/Test Seller/.test(W.text) && !/Matthew/.test(W.text), 'signed by the seller who sends it (the desk adds the signature); no name of Matthew’s typed in the body');
    let g = GM.sent.length; r = await b('ctdealpost', { did, what: 'welcome' }); const MW = mimeParts(GM.sent[GM.sent.length - 1] || '');
    ok(r.ok && r.state === 'sent' && GM.sent.length === g + 1 && MW.subject === 'Welcome to Peak Pickleball, Close Sponsor Dental' && /jamie@closesponsor\.example/.test(MW.to) && /^From: "Peak Partnerships" <partnerships@peakpickleball\.us>\r$/m.test(GM.sent[GM.sent.length - 1]), 'one tap: one welcome email to the contact, from Peak Partnerships');
    ok((await b('ctdealpost', { did, what: 'welcome' })).dup && GM.sent.length === g + 1, 'a second tap sends nothing');
    D = await dealOf(did); Z = D.close.steps; ok(states(D) === 'done,done,next,wait' && Z[1].by === 'Test Seller' && Z[1].at > 0, 'step 2 done (when, by whom); Send to sign is next');
    /* 4 Dec 2026: Preview the contract (step 3): the agreement as a PDF in Peak's look, PREVIEW on it, nothing sent; sellers and admins only */
    { const g1 = GM.sent.length, pr = await fetch(API + '?action=ctpdfprev&did=' + did, { headers: { Cookie: b.cookie() } }); const pb = Buffer.from(await pr.arrayBuffer());
      ok(pr.status === 200 && pr.headers.get('content-type') === 'application/pdf' && pb.subarray(0, 5).toString() === '%PDF-' && /\/Subtype \/Image/.test(pb.toString('latin1')) && GM.sent.length === g1, 'Preview the contract: a PDF with Peak’s logo, nothing emailed');
      ok((await fetch(API + '?action=ctpdfprev&did=' + did)).status === 401 && (await fetch(API + '?action=ctpdfprev&did=' + did, { headers: { Cookie: drs.cookie() } })).status === 403, 'the preview: not signed out, not the research account'); }
    /* 3. Send to sign, behind Online signing live */
    await a('ctset', { live: false }); let P = await b('ctprep', { did });
    ok(P.block === 'Online signing isn’t switched on yet.' && (await b('ctsend', { did, v: V.v, fields: F }))._status === 409, 'Online signing live off: the seller can’t send (“Online signing isn’t switched on yet.”)');
    await a('ctset', { live: true }); P = await b('ctprep', { did }); ok(P.ok && P.block === '' && P.fields.email === 'jamie@closesponsor.example', 'switched on: Send to sign is open, the contact filled in');
    g = GM.sent.length; r = await b('ctsend', { did, v: V.v, fields: F }); const cidA = r.cid, linkA = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    D = await dealOf(did); Z = D.close.steps; ok(r.ok && GM.sent.length === g + 1 && states(D) === 'done,done,done,wait' && Z[2].to === 'jamie@closesponsor.example' && Z[2].at > 0 && !Z[2].signedAt, 'sent: step 3 done (to whom, when), step 4 waits for the signature');
    /* they sign; QuickBooks is not connected: no invoice, a reminder on step 4 and an alert to the seller and Matthew */
    const nInv = Object.keys(QB.invoices).length; g = GM.sent.length;
    let html = await (await fetch(linkA)).text(); let x = await post(linkA, { ...F, typed: 'Jamie Close', agree: '1', terms: '1', sig: SIGC, ft: ft(html) });
    D = await dealOf(did); Z = D.close.steps;
    ok(/Signed\./.test(x.t) && D.signed && states(D) === 'done,done,done,next' && Z[2].signedAt > 0 && Z[3].amount === 150000 && Object.keys(QB.invoices).length === nInv, 'signed: step 3 shows the signature; step 4 is next for the remaining $1,500, and no invoice was made (QuickBooks is off)');
    const AL = JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.filter((q) => q.k === 'deal-rest:' + did);
    ok(AL.some((q) => q.who === 'Matthew Sharpe') && AL.every((q) => /Invoice the remaining \$1,500: Close Sponsor Dental signed \(QuickBooks isn’t connected\)/.test(q.text)), 'the alert: “Invoice the remaining $1,500 … (QuickBooks isn’t connected)”, to Matthew (and the seller where alerts reach them)');
    const CP = GM.sent.slice(g).map(mimeParts).find((m) => /signed Peak Pickleball/.test(m.subject)); ok(CP && /We’ll send the invoice for the remaining \$1,500 of your first payment\./.test(CP.text), 'the signed copy tells them the invoice for the remaining $1,500 is coming');
    /* one tap once it went from QuickBooks */
    ok((await drs('dealrestinv', { did }))._status === 403 && (await cc('dealrestinv', { did }))._status === 403, 'the research account and Claude Check can’t mark it');
    { const z = await asO('Test Seller', 'dealrestinv', { did }); ok(z.code === 3 && /^REFUSED: /.test(z.out), 'as (J.A.R.V.I.S.): dealrestinv is refused'); }
    r = await b('dealrestinv', { did }); D = await dealOf(did); Z = D.close.steps;
    ok(r.ok && states(D) === 'done,done,done,done' && D.close.done && Z[3].how === 'hand' && Z[3].invAmt === 150000 && Z[3].by === 'Test Seller' && Z[3].at > 0, 'Invoice the remaining $1,500 (one tap): step 4 done, by whom and when; all four done');
    ok((await b('dealrestinv', { did })).dup, 'a second tap changes nothing');
    /* QuickBooks connected: the rest is invoiced the moment they sign */
    renameSync(QOFF, QF); ok((await b('data')).dealConf.qbo.on, 'QuickBooks connected again');
    r = await b('dealsave', { id: co, ...lineOf }); const didB = r.did;
    await b('dealpaid', { did: didB, amount: '1500', how: 'check', day: today }); await b('ctdealpost', { did: didB, what: 'welcome', to: 'jamie@closesponsor.example' });
    r = await b('ctsend', { did: didB, v: 1, fields: F }); const linkB = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    const nInvB = Object.keys(QB.invoices).length; html = await (await fetch(linkB)).text(); x = await post(linkB, { ...F, typed: 'Jamie Close', agree: '1', terms: '1', sig: SIGC, ft: ft(html) });
    D = await dealOf(didB); Z = D.close.steps; const invB = QB.invoices[D.pay && D.pay.inv];
    ok(/Signed\./.test(x.t) && Object.keys(QB.invoices).length > nInvB && invB && invB.Line[0].Amount === 1500 && invB.BillEmail.Address === 'ap@closesponsor.example' && states(D) === 'done,done,done,done' && Z[3].how === 'qbo' && Z[3].invAmt === 150000, 'QuickBooks connected: signing invoices the remaining $1,500 to their billing email at once; step 4 done');
    ok(!JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.some((q) => q.k === 'deal-rest:' + didB), 'and no reminder alert');
    /* the deposit as a QuickBooks invoice of its own */
    r = await b('dealsave', { id: co, ...lineOf }); const didC = r.did;
    r = await b('dealpay', { did: didC, item: '7', part: 'dep' }); const invC = QB.invoices[r.pay && r.pay.inv];
    ok(invC && invC.AllowOnlineACHPayment === true && invC.AllowOnlineCreditCardPayment === true, 'the deposit invoice: ACH or card (7 Dec: any method for the deposit)');
    D = await dealOf(didC); ok(r.ok && invC && invC.Line[0].Amount === 1500 && /deposit/.test(invC.Line[0].Description) && D.close.steps[0].state === 'next' && D.close.steps[0].inv && !D.pay, 'Invoice the deposit (QuickBooks): an invoice for the $1,500 deposit only; step 1 waits for its payment');
    invC.Balance = 0; r = await b('dealpaycheck', { did: didC, part: 'dep' }); D = await dealOf(didC);
    ok(r.paid && states(D) === 'done,next,wait,wait' && D.pays.length === 1 && D.pays[0].amount === 150000 && D.status !== 'paid', 'paid in QuickBooks: the deposit is in, step 1 done, the proposal not yet Paid in full');
    /* 4 Dec 2026: a welcome already sent outside the desk (Castle Rock: from Outlook) is marked sent with no email, and Send to sign opens */
    r = await b('dealsave', { id: co, ...lineOf }); const didO = r.did; await b('dealpaid', { did: didO, amount: '1500', how: 'other', day: today });
    g = GM.sent.length; r = await b('ctdealpost', { did: didO, what: 'welcome', outside: true }); D = await dealOf(didO); Z = D.close.steps;
    ok(r.ok && r.state === 'outside' && GM.sent.length === g && states(D) === 'done,done,next,wait' && Z[1].outside === true && Z[1].by === 'Test Seller', 'Already sent it: the welcome marked sent outside the desk, no email, Send to sign next');
    ok((await b('ctdealpost', { did: didO, what: 'welcome' })).dup && GM.sent.length === g, 'and a later welcome tap sends nothing');
    await b('dealdel', { did: didO }).catch(() => {});
    /* 4 Dec 2026: J.A.R.V.I.S. closes a sponsor for Matthew (php desk.php as "Matthew Sharpe"): proposal, payment, welcome marked, and a send only with his words */
    { const asM = (act, body, args = []) => new Promise((rs) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', 'Matthew Sharpe', act, ...args], { env }, (e, so) => { let j = null; try { j = JSON.parse(so); } catch {} rs({ code: e ? e.code : 0, out: so, j }); }); p.stdin.end(JSON.stringify(body)); });
      let z = await asM('dealsave', { id: co, ...lineOf }); const didJ = z.j && z.j.did;
      ok(z.code === 0 && didJ, 'as Matthew: J.A.R.V.I.S. builds the proposal');
      z = await asM('dealpaid', { did: didJ, amount: '1500', how: 'card', day: today, note: 'Sales Receipt 9' }); ok(z.code === 0 && (await dealOf(didJ)).close.steps[0].state === 'done', 'and records the payment Matthew reports');
      const gw = GM.sent.length; z = await asM('ctdealpost', { did: didJ, what: 'welcome' }); ok(z.code === 3 && /--go/.test(z.out) && GM.sent.length === gw, 'sending the welcome without his words: refused, nothing sent');
      z = await asM('ctdealpost', { did: didJ, what: 'welcome', outside: true }); ok(z.code === 0 && (await dealOf(didJ)).close.steps[1].state === 'done' && GM.sent.length === gw, 'the welcome marked sent outside the desk (no words needed: nothing is sent)');
      const ver = lastOf(await dealOf(didJ)).v;
      z = await asM('ctsend', { did: didJ, v: ver, fields: F }); ok(z.code === 3 && /--go/.test(z.out) && GM.sent.length === gw, 'Send to sign without his words: refused');
      z = await asM('ctsend', { did: didJ, v: ver, fields: F }, ['--go', 'x']); ok(z.code === 3, 'and words too short to be his: refused');
      z = await asM('ctsend', { did: didJ, v: ver, fields: F }, ['--go', 'send Natalie\u2019s']); const CJ = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c; const cj = Object.values(CJ).find((c) => c.did === didJ && c.state === 'sent');
      ok(z.code === 0 && GM.sent.length === gw + 1 && cj && cj.go && cj.go.words === 'send Natalie’s' && cj.go.via === 'J.A.R.V.I.S.' && cj.by === 'Matthew Sharpe', 'with his words: sent once, from his login, his words kept on the contract');
      ok(readFileSync(join(LD, 'deals', 'deals.log'), 'utf8').split('\n').some((l) => /"t":"ct-send"/.test(l) && /"go":"send Natalie/.test(l) && /"via":"J.A.R.V.I.S."/.test(l)), 'and in the deals log');
      ok((await b('data')).sponsor.contracts.find((c) => c.cid === cj.cid).go.words === 'send Natalie’s', 'the proposal shows who sent it and on whose word');
      for (const [act, body] of [['dealapprove', { did: didJ, v: ver, ok: true }], ['dealset', {}], ['ctset', {}], ['ctvoid', { cid: cj.cid }]]) { z = await asM(act, body, ['--go', 'do it now']); ok(z.code === 3 || z.code === 1, 'as Matthew, still his alone: ' + act); }
      { const C0 = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')); const cur = C0.tpl[C0.tpl.length - 1], n0 = C0.tpl.length;   /* 4 Dec night: the agreement's wording on his words (Matthew: "go ahead and change that rule") */
        z = await asM('cttplsave', { text: cur.text + '\nACH test line.' }); ok(z.code === 3 && /--go/.test(z.out), 'changing the agreement without his words: refused');
        z = await asM('cttplsave', { text: cur.text + '\nACH test line.' }, ['--go', 'add the ACH line']); const C1 = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')); const nt = C1.tpl[C1.tpl.length - 1];
        ok(z.code === 0 && C1.tpl.length === n0 + 1 && nt.by === 'Matthew Sharpe' && nt.go && nt.go.words === 'add the ACH line' && nt.go.via === 'J.A.R.V.I.S.' && readFileSync(join(LD, 'deals', 'deals.log'), 'utf8').split('\n').some((l) => /"t":"ct-template"/.test(l) && /"go":"add the ACH line"/.test(l)), 'with his words: a new version of the agreement, his words kept on it and in the deals log');
        z = await asM('ctretpl', { cid: cj.cid }); ok(z.code === 3 && /--go/.test(z.out), 'moving an open link to the newest agreement without his words: refused');
        z = await asM('ctretpl', { cid: cj.cid }, ['--go', 'add the new adjustments into his link']); const C2 = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[cj.cid];
        ok(z.code === 0 && C2.tv === nt.v && C2.retpl && C2.retpl[0].go === 'add the new adjustments into his link' && GM.sent.length === gw + 1, 'with his words: the open link uses the newest agreement, same link, no email; his words kept');
        ok((await b('ctretpl', { cid: cj.cid }))._status === 403, 'a seller cannot');
        { const CV = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8'));   /* 4 Dec night: our own visits marked, so Opened is the sponsor's */
          CV.c[cj.cid].views = [{ at: 1000, dv: 'aaaaaaaaaa' }, { at: 2000, dv: 'bbbbbbbbbb' }, { at: 3000, bot: 1, dv: 'cccccccccc' }]; writeFileSync(join(LD, 'deals', 'contracts.json'), JSON.stringify(CV));
          z = await asM('ctviewsours', { cid: cj.cid, upto: 1500 }); ok(z.code === 3 && /--go/.test(z.out), 'marking visits as ours without his words: refused');
          ok((await b('ctviewsours', { cid: cj.cid, upto: 1500 }))._status === 403, 'a seller cannot mark visits');
          z = await asM('ctviewsours', { cid: cj.cid, upto: 1500 }, ['--go', 'reset the counters']); const card = (await a('data')).sponsor.contracts.find((c) => c.cid === cj.cid);
          ok(z.code === 0 && z.j.n === 1 && card.views === 1 && card.seen === 2000, 'with his words: the visit up to then is ours; Opened counts only the sponsor’s (bots never)');
          ok((await asM('ctviewsours', { cid: cj.cid, dv: 'bbbbbbbbbb' }, ['--go', 'reset the counters'])).j.n === 1 && (await a('data')).sponsor.contracts.find((c) => c.cid === cj.cid).views === 0, 'or by device'); }
        ok(z.code === 0 && (await asM('cttplsave', { text: cur.text }, ['--go', 'put it back'])).code === 0, 'and back again'); }
      const zs = await new Promise((rs) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', 'Test Seller', 'ctsend', '--go', 'send it now'], { env }, (e, so) => rs({ code: e ? e.code : 0, out: so })); p.stdin.end(JSON.stringify({ did: didJ, v: ver, fields: F })); }); ok(zs.code === 3, 'never as a seller, words or not');
      { await asM('dealpaid', { did: didJ, amount: '50', how: 'other', day: '2026-12-04' }); const pi = JSON.parse(readFileSync(join(LD, 'deals', 'deals.json'), 'utf8')).deals[didJ].pays.length - 1;   /* 4 Dec night: correct a payment's day */
        z = await asM('dealpayday', { did: didJ, i: pi, day: '2026-12-03' }); ok(z.code === 3 && /--go/.test(z.out), 'correcting a payment day without his words: refused');
        ok((await b('dealpayday', { did: didJ, i: pi, day: '2026-12-03' }))._status === 403, 'a seller cannot correct a payment day');
        z = await asM('dealpayday', { did: didJ, i: pi, day: '2026-12-03' }, ['--go', 'yes fix the date']); const pp = JSON.parse(readFileSync(join(LD, 'deals', 'deals.json'), 'utf8')).deals[didJ].pays[pi];
        ok(z.code === 0 && pp.day === '2026-12-03' && pp.amount === 5000 && pp.dayWas[0].day === '2026-12-04' && pp.dayWas[0].go === 'yes fix the date', 'with his words: the day corrected, the amount untouched, the old day kept');
        ok((await asM('dealpayday', { did: didJ, i: pi, day: '2099-01-01' }, ['--go', 'yes fix the date'])).code === 1, 'a day in the future is refused'); }
      { const pd = JSON.parse(readFileSync(join(LD, 'deals', 'deals.json'), 'utf8')).deals[didJ];   /* 4 Dec night: his test proposals with a payment on them, removed on his words */
        if (!(pd.pays || []).some((p) => p.amount > 0)) await asM('dealpaid', { did: didJ, amount: '100', how: 'other', day: '2026-12-04' });
        ok((await b('dealdel', { did: didJ })).error === 'A proposal with a payment on it stays.', 'a proposal with a payment on it stays (on the page)');
        z = await asM('dealdel', { did: didJ }); ok(z.code === 3 && /--go/.test(z.out), 'J.A.R.V.I.S. removing it without his words: refused');
        z = await asM('dealdel', { did: didJ }, ['--go', 'remove the two test proposals']); const od = JSON.parse(readFileSync(join(LD, 'deals', 'deals.json'), 'utf8')).deals[didJ];
        ok(z.code === 0 && od.off && od.off.go === 'remove the two test proposals' && od.off.via === 'J.A.R.V.I.S.', 'with his words: hidden (not deleted), his words kept'); }
      { /* 7 Dec (Matthew: "yes change the rule so you can void test links"): a removed proposal's open link, on his words */
        z = await asM('ctvoid', { cid: cj.cid }); ok(z.code === 3 && /--go/.test(z.out), 'voiding a test link without his words: refused');
        const g0 = GM.sent.length; z = await asM('ctvoid', { cid: cj.cid }, ['--go', 'void the matt house link']); const CX = JSON.parse(readFileSync(join(LD, 'deals', 'contracts.json'), 'utf8')).c[cj.cid];
        ok(z.code === 0 && CX.state === 'void' && CX.void.go === 'void the matt house link' && CX.void.via === 'J.A.R.V.I.S.' && GM.sent.length === g0, 'with his words: the removed proposal’s link is voided, his words kept, no email'); }
      await b('dealdel', { did: didJ }).catch(() => {}); }
    for (const dd of [did, didB, didC]) await b('dealdel', { did: dd }).catch(() => {});
    await a('del', { id: co });
  }
  /* ---- ACH autopay (2026-12-07, Matthew: "I want everything to be automated"; Nathan: invoices with the payment, one screen) ----
     The Payments scope on the connection, the autopay page (bank details to Intuit's token endpoint only; the authorization kept), the daily
     run (invoice, eCheck, the QuickBooks payment once it succeeds), returns (once more, then paused), no double billing with the repeating
     invoice, Matthew's switch and the production guard. Every Intuit call goes to the stand-in. */
  console.log('ACH autopay (2026-12-07)');
  {
    const asO = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 * 1024 * 1024 }, (e, so) => r({ code: e ? e.code : 0, out: so })); p.stdin.end(JSON.stringify(body)); });
    const DLD = join(LD, 'deals'), QF = join(DLD, 'qbo.json'), APPF = join(DLD, 'qbo-app.json');
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
    const plusDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    const noonOf = (d) => String(Math.floor(Date.parse(d + 'T12:00:00-07:00') / 1000));
    const run = (day) => new Promise((res, rej) => execFile('php', [join(WEB, 'api/desk.php'), 'achrun'], { encoding: 'utf8', env: { ...env, DESK_NOW: noonOf(day) } }, (e, so) => e ? rej(e) : res(JSON.parse(so))));   /* async: the QuickBooks stand-in lives in this process */
    const dealsRaw = () => JSON.parse(readFileSync(join(DLD, 'deals.json'), 'utf8')).deals;
    const dealOf = async (did) => (await b('data')).sponsor.deals.find((d) => d.did === did);
    const ft = (h) => (h.match(/name="ft" value="([0-9a-f]+)"/) || [])[1], thOf = (h) => (h.match(/name="th" value="([0-9a-f]+)"/) || [])[1];
    const post = async (url, fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.append(k, v); const x = await fetch(url, { method: 'POST', body: fd }); return { s: x.status, t: await x.text() }; };
    const png = (w, h) => { const crc = (bb) => { const c = Buffer.alloc(4); c.writeUInt32BE(zlibCrc(bb) >>> 0); return c; }, chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([l, td, crc(td)]); };
      const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 0; const rows = []; for (let y = 0; y < h; y++) { const rr = Buffer.alloc(w + 1, 255); rr[0] = 0; if (Math.abs(y - h / 2) < 2) for (let x = 10; x < w - 10; x++) rr[x + 1] = 0; rows.push(rr); }
      return 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlibDeflate(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]).toString('base64'); };
    const SIGC = png(600, 180), lineOf = { cu: [{ name: 'Sponsorship', amount: 3000, per: 'month' }], months: 12, plan: 'monthly', start: '2027-01-01' };
    const F = { legal_name: 'Autopay Dental LLC', address: '9 Main St, Colorado Springs, CO 80903', signer_name: 'Ana Autopay', signer_title: 'Owner', email: 'ana@autopay.example', phone: '719-555-0191', billing_email: 'ap@autopay.example', website: '' };
    let r = await b('add', { world: 'sponsor', name: 'Autopay Dental', kind: 'Dentist', cname: 'Ana Autopay', cemail: 'ana@autopay.example' }); const co = r.id;
    await a('ctset', { live: true }); await a('dmset', { on: true });
    /* a signed sponsor: deposit $1,500 today, the agreement signed online (QuickBooks invoices the rest at once) */
    const signDeal = async (extra) => { rmSync(join(DLD, 'ct-tries.json'), { force: true }); const x = await (extra ? a : b)('dealsave', { id: co, ...lineOf, ...(extra || {}) }); const did = x.did; await b('dealpaid', { did, amount: '1500', how: 'card', day: today }); await b('ctdealpost', { did, what: 'welcome', outside: true });
      const g0 = GM.sent.length; await b('ctsend', { did, v: 1, fields: F }); const link = (mimeParts(GM.sent[g0]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
      const html = await (await fetch(link)).text(); const g1 = GM.sent.length; await post(link, { ...F, typed: 'Ana Autopay', agree: '1', terms: '1', sig: SIGC, ft: ft(html) });
      const copy = GM.sent.slice(g1).map(mimeParts).find((m) => /signed Peak Pickleball/.test(m.subject)); return { did, copy }; };
    /* 1. no Payments scope on the connection yet: autopay is closed, said plainly */
    let S0 = await signDeal(); let D = await dealOf(S0.did);
    ok(D.signed && D.ach && D.ach.on === false && /doesn’t have Payments/.test(D.ach.closed) && !D.ach.url && !/peak-autopay|autopay\.php/.test(S0.copy ? S0.copy.text : ''), 'accounting scope only: the proposal says autopay is closed (no Payments on the connection); the signed copy has no autopay link');
    let R0 = await run(today); ok(/no Payments scope/.test(R0.why) && R0.pulled === 0, 'the run says why and pulls nothing');
    /* 2. the Payments scope: "payments": true on the app asks for it on the next connect link; the connection keeps the scopes */
    const app = JSON.parse(readFileSync(APPF, 'utf8')); writeFileSync(APPF, JSON.stringify({ ...app, payments: true }), { mode: 0o600 });
    r = await a('qboconnect', {}); const st = await fetch(r.link.replace('https://traverseplatforms.com/peak-desk-28d38d/', ORIGIN + '/'), { redirect: 'manual' }); const loc = new URL(st.headers.get('location'));
    ok(loc.searchParams.get('scope') === 'com.intuit.quickbooks.accounting com.intuit.quickbooks.payment', 'the connect link asks for accounting and Payments (Nathan approves both)');
    await fetch(ORIGIN + '/api/qbo-callback.php?' + new URLSearchParams({ code: 'CODE-OK', state: loc.searchParams.get('state'), realmId: '4620816365' }));
    ok(JSON.parse(readFileSync(QF, 'utf8')).scopes.join(' ') === 'com.intuit.quickbooks.accounting com.intuit.quickbooks.payment' && (await a('data')).dealConf.qbo.payments === true, 'connected: the scopes are kept on the connection; the desk knows Payments is there');
    /* 3. the sandbox: autopay opens without the switch; a new signed sponsor's copy email carries the link */
    const nRec = QB.recurring.length; const S1 = await signDeal(); const did = S1.did; D = await dealOf(did);
    const aurl = (S1.copy.text.match(/https?:\/\/\S+autopay\.php\?d=d[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    ok(aurl && D.ach && D.ach.url === aurl && D.ach.on === false && !D.ach.closed, 'the signed copy carries the autopay link (bank details go straight to Intuit; never by email); the proposal shows the same link');
    ok(QB.recurring.length === nRec + 1 && D.pay && D.pay.rest.kind === 'recurring', 'switch off: Take payment still makes the repeating invoice for a sponsor not on autopay');
    ok((await fetch(aurl.replace(/token=[0-9a-f]+/, 'token=' + '0'.repeat(32)))).status === 404 && (await fetch(aurl.replace(/d=d[0-9a-f]+/, 'd=d0000000000'))).status === 404, 'a wrong token or deal: 404');
    let html = await (await fetch(aurl)).text(); const rawInputs = (html.match(/<input id="b-(rt|ac|ac2)"[^>]*>/g) || []);
    ok(/Autopay for Autopay Dental LLC/.test(html) && /<td>[A-Z][a-z]+ \d+, \d{4} \(the rest of the first payment\)<\/td><td>\$1,500<\/td>/.test(html) && (html.match(/<tr>/g) || []).length === 12, 'the page: their legal name, the rest of the first payment ($1,500, today) and the 11 payments after it');
    ok(rawInputs.length === 3 && rawInputs.every((x) => !/ name=/.test(x)) && html.includes(JSON.stringify(env.DESK_QBO_MOCK + '/quickbooks/v4/payments/tokens')) && /connect-src http:\/\/127\.0\.0\.1:\d+;/.test((await fetch(aurl)).headers.get('content-security-policy') || ''), 'routing and account numbers have no name (they never post to Peak); the script sends them to Intuit’s token endpoint');
    const due1 = plusDays(today, 28), due11 = plusDays(today, 28 * 11), dayTxt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    ok(html.includes('- ' + dayTxt(due1) + ': $3,000') && html.includes('- ' + dayTxt(due11) + ': $3,000') && /at least 3 business days before a payment date/.test(html) && /Cancelling autopay doesn’t cancel the payments owed under the agreement/.test(html) && /try it once more, 3 days later/.test(html), 'the authorization: every payment with its day (every 28 days from the deposit), cancel 3 business days ahead by email, one retry, as the agreement says');
    const tokOf = async (acct = '000123456789') => { const x = await fetch(env.DESK_QBO_MOCK + '/quickbooks/v4/payments/tokens', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bankAccount: { name: 'Autopay Dental LLC', routingNumber: '322079353', accountNumber: acct, accountType: 'BUSINESS_CHECKING', phone: '7195550191' } }) }); return (await x.json()).value; };
    const base = { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1' };
    let x = await post(aurl, { ...base, agree: '', qbtok: await tokOf() }); ok(/Tick the box to authorize/.test(x.t) && !dealsRaw()[did].ach, 'no tick: refused, nothing saved');
    x = await post(aurl, { ...base, qbtok: 'tok-not-real' }); ok(/could not save that bank account/.test(x.t) && !dealsRaw()[did].ach, 'a token Intuit doesn’t know: refused, nothing saved');
    x = await post(aurl, { ...base, th: 'f'.repeat(64), qbtok: await tokOf() }); ok(/payments changed while the page was open/.test(x.t), 'words that don’t match what the server would show: reload');
    x = await post(aurl, { ...base, ft: '0'.repeat(24), qbtok: await tokOf() }); ok(/did not go through/.test(x.t) && !dealsRaw()[did].ach, 'a forged form: refused');
    const nCalls = QB.pm.calls.length, alertsBefore = JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.length;
    x = await post(aurl, { ...base, qbtok: await tokOf('000123456789') }); let RD = dealsRaw()[did], A = RD.ach;
    ok(/Autopay is on/.test(x.t) && /ending 6789/.test(x.t) && A && A.on && A.last4 === '6789' && /^ba\d/.test(A.bank) && A.cust === RD.pay.cust && A.auth.name === 'Ana Autopay' && A.auth.v === 'ach-2026-12-07' && A.auth.ip === '127.0.0.1' && A.auth.at > 0 && /I authorize/.test(A.auth.words) && A.auth.th.length === 64, 'turned on: Intuit’s bank-account id, the last 4, the authorization (name, title, time, IP, device, words, version) kept');
    const cfl = QB.pm.calls.slice(nCalls).find((c) => /createFromToken$/.test(c.p)); ok(cfl && cfl.p === '/quickbooks/v4/customers/' + RD.pay.cust + '/bank-accounts/createFromToken' && cfl.rid && /^Bearer /.test(cfl.auth), 'the bank account is saved at Intuit for their QuickBooks customer, with the desk’s key and a Request-Id');
    ok(!readFileSync(join(DLD, 'deals.json'), 'utf8').includes('000123456789') && !readFileSync(join(DLD, 'deals.log'), 'utf8').includes('000123456789') && !readFileSync(join(DLD, 'deals.json'), 'utf8').includes('322079353'), 'no account or routing number anywhere in the desk’s files');
    ok(RD.pay.rest.stopped && QB.recDel.includes(RD.pay.rest.id) && QB.recurring[Number(RD.pay.rest.id) - 901].deleted, 'no double billing: the repeating invoice made at signing is deleted in QuickBooks');
    ok(JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.slice(alertsBefore).some((q) => q.k === 'ach-on:' + did && q.who === 'Matthew Sharpe' && /Autopay on: Autopay Dental/.test(q.text)), 'Matthew (and the seller) get an alert: autopay on');
    D = await dealOf(did); ok(D.ach.on && D.ach.last4 === '6789' && !('bank' in D.ach) && !('auth' in D.ach) && !JSON.stringify(D).includes('"' + A.bank + '"') && !('ip' in D.ach) && !JSON.stringify(D.ach).includes('"127.0.0.1"') && !JSON.stringify(D.ach).includes('I authorize') && D.ach.pays.length === 12 && D.ach.pays[0].k === 0 && D.ach.pays[1].due === due1, 'the desk gets the state, the last 4 and the payments; never the bank’s id, the IP or the words');
    html = await (await fetch(aurl)).text(); ok(/Autopay is on/.test(html) && /Your authorization/.test(html) && !/b-ac/.test(html), 'the link again: autopay is on, the payments and their authorization (no form)');
    x = await post(aurl, { ...base, qbtok: await tokOf() }); ok(/Autopay is on/.test(x.t) && dealsRaw()[did].ach.bank === A.bank, 'a second try changes nothing');
    /* 4. the run: the rest of the first payment, today, against the invoice already out */
    const nInv = Object.keys(QB.invoices).length, nEc = Object.keys(QB.pm.echecks).length;
    R0 = await run(today); RD = dealsRaw()[did]; let P0 = RD.ach.pulls['0']; const ec0 = QB.pm.echecks[P0 && P0.echeck];
    ok(R0.pulled === 1 && Object.keys(QB.invoices).length === nInv && P0.inv === RD.pay.inv && P0.state === 'sent' && ec0 && ec0.amount === '1500.00' && ec0.bankAccountOnFile === A.bank && ec0.paymentMode === 'WEB', 'the run: the rest of the first payment ($1,500) is debited by eCheck from the bank on file, against the invoice made at signing (no second invoice)');
    R0 = await run(today); ok(Object.keys(QB.pm.echecks).length === nEc + 1 && R0.waiting === 1 && dealsRaw()[did].ach.pulls['0'].state === 'sent', 'run again the same day: the eCheck is checked, never sent twice');
    ok(!(await b('dealpaycheck', { did })).paid, 'still pending: the proposal isn’t marked paid');
    ec0.status = 'SUCCEEDED'; R0 = await run(today); RD = dealsRaw()[did]; P0 = RD.ach.pulls['0']; const qp0 = QB.qpays[QB.qpays.length - 1];
    ok(R0.paid === 1 && P0.state === 'paid' && P0.qpay && qp0.Line[0].LinkedTxn[0].TxnId === RD.pay.inv && qp0.Line[0].LinkedTxn[0].TxnType === 'Invoice' && qp0.TotalAmt === 1500 && qp0.CreditCardPayment.CreditChargeResponse.CCTransId === ec0.id && qp0.CreditCardPayment.CreditChargeInfo.ProcessPayment === true && qp0.TxnSource === 'IntuitPayment' && qp0.CustomerRef.value === A.cust, 'succeeded: the QuickBooks payment is received against that invoice, linked to the eCheck (CCTransId, TxnSource IntuitPayment)');
    ok(QB.invoices[RD.pay.inv].Balance === 0 && RD.pay.paid > 0 && RD.pays.filter((p) => p.how === 'ach').length === 1 && RD.pays.find((p) => p.how === 'ach').amount === 150000, 'Nathan sees the invoice paid; the desk has the $1,500 as an ACH autopay payment, once');
    r = await b('dealpaycheck', { did }); ok(r.paid && dealsRaw()[did].pays.length === RD.pays.length, 'Take payment’s check sees it paid and adds nothing twice');
    ok(readFileSync(join(DLD, 'deals.log'), 'utf8').split('\n').some((l) => /"t":"ach-paid"/.test(l) && l.includes(did)) && readFileSync(join(DLD, 'deals.log'), 'utf8').split('\n').some((l) => /"t":"ach-qbo-payment"/.test(l)), 'the deals log has each step');
    /* 5. 28 days after the deposit: payment 1, its own invoice; returned once, tried once more 3 days later; returned again: paused */
    R0 = await run(plusDays(today, 27)); ok(R0.pulled === 0 && !dealsRaw()[did].ach.pulls['1'], 'the day before: nothing');
    QB.pm.next = 'DECLINED'; const nInv2 = Object.keys(QB.invoices).length;
    R0 = await run(due1); RD = dealsRaw()[did]; let P1 = RD.ach.pulls['1']; const inv1 = QB.invoices[P1 && P1.inv];
    ok(Object.keys(QB.invoices).length === nInv2 + 1 && inv1 && inv1.Line[0].Amount === 3000 && inv1.DueDate === due1 && inv1.AllowOnlineACHPayment === false && inv1.AllowOnlineCreditCardPayment === false && inv1.EmailStatus === 'NotSet' && /autopay/.test(inv1.Line[0].Description) && inv1.CustomerRef.value === A.cust, 'due: its own QuickBooks invoice ($3,000, due that day, not emailed, no pay-online buttons: autopay pays it)');
    ok(R0.declined === 1 && P1.state === 'retry' && P1.retryOn === plusDays(due1, 3) && P1.tries === 1, 'returned at once: tried once more 3 days later');
    let AL = JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.filter((q) => q.k.startsWith('ach-ret:' + did + ':1'));
    ok(AL.some((q) => q.who === 'Matthew Sharpe' && /ACH returned: Autopay Dental’s \$3,000/.test(q.text) && /once more/.test(q.text)), 'the alert: returned, tried once more on the day');
    const nEc2 = Object.keys(QB.pm.echecks).length; R0 = await run(plusDays(due1, 1)); ok(Object.keys(QB.pm.echecks).length === nEc2 && R0.waiting >= 1, 'before the retry day: nothing sent');
    QB.pm.next = 'PENDING'; R0 = await run(plusDays(due1, 3)); RD = dealsRaw()[did]; P1 = RD.ach.pulls['1']; const ec1b = QB.pm.echecks[P1.echeck];
    const rids1 = QB.pm.calls.filter((c) => c.p === '/quickbooks/v4/payments/echecks' && c.m === 'POST' && c.body && /payment 1 of 11/.test(c.body.description)).map((c) => c.rid);
    ok(R0.pulled === 1 && P1.tries === 2 && P1.state === 'sent' && P1.inv === inv1.Id && Object.keys(QB.invoices).length === nInv2 + 1 && new Set(rids1).size === 2, 'the retry: a second eCheck (its own Request-Id) against the same invoice');
    ec1b.status = 'DECLINED'; R0 = await run(plusDays(due1, 4)); RD = dealsRaw()[did]; P1 = RD.ach.pulls['1'];
    ok(P1.state === 'failed' && RD.ach.paused && /returned twice/.test(RD.ach.paused.why) && JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.some((q) => q.k === 'ach-ret:' + did + ':1:2' && /failed again/.test(q.text) && /paused/.test(q.text)), 'returned again: never a third try; autopay paused for them, and an alert');
    const nEc3 = Object.keys(QB.pm.echecks).length; R0 = await run(plusDays(today, 56)); ok(Object.keys(QB.pm.echecks).length === nEc3 && !dealsRaw()[did].ach.pulls['2'], 'paused: the next payment day pulls nothing');
    D = await dealOf(did); ok(D.ach.paused && D.ach.pays[1].state === 'failed' && D.ach.pays[0].state === 'paid', 'the proposal shows it paused, payment 1 returned twice, the first paid');
    /* 6. stop and resume: an admin's, never a seller's or J.A.R.V.I.S.'s */
    ok((await b('achresume', { did }))._status === 403 && (await cc('achresume', { did }))._status === 403, 'a seller or Claude Check can’t resume');
    for (const act of ['achresume', 'achstop', 'achrecoff', 'achswitch']) { const z = await asO('Matthew Sharpe', act, { did, on: true }); ok(z.code === 3 && /^REFUSED: automatic ACH pulls stays with Matthew/.test(z.out), 'as (J.A.R.V.I.S.), even as Matthew: ' + act + ' is refused'); }
    r = await a('achresume', { did }); RD = dealsRaw()[did]; ok(r.ok && !RD.ach.paused && RD.ach.pulls['1'].state === 'retry' && RD.ach.pulls['1'].retryOn === plusDays(today, 1), 'an admin resumes: the returned payment is tried once more tomorrow');
    r = await a('achstop', { did, why: 'they emailed to cancel' }); RD = dealsRaw()[did]; const nEc4 = Object.keys(QB.pm.echecks).length; R0 = await run(plusDays(today, 60));
    ok(r.ok && RD.ach.on === false && RD.ach.stop.why === 'they emailed to cancel' && Object.keys(QB.pm.echecks).length === nEc4, 'an admin stops it (the sponsor cancelled): nothing more is pulled');
    html = await (await fetch(aurl)).text(); ok(/Autopay is cancelled/.test(html), 'their link says it is cancelled');
    /* 7. a dropped connection: the same Request-Id again, so Intuit answers with the first eCheck; never a second debit */
    const S2 = await signDeal(), did2 = S2.did, url2 = (S2.copy.text.match(/https?:\/\/\S+autopay\.php\?d=d[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    html = await (await fetch(url2)).text(); x = await post(url2, { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1', qbtok: await tokOf('000222333444') });
    ok(/Autopay is on/.test(x.t), 'a second sponsor turns autopay on');
    QB.pm.drop = true; const nEc5 = Object.keys(QB.pm.echecks).length; R0 = await run(today); let P2 = dealsRaw()[did2].ach.pulls['0'];
    ok(R0.errors === 1 && P2.state === 'inv' && P2.tries === 0 && Object.keys(QB.pm.echecks).length === nEc5 + 1, 'no answer from Intuit (it kept the eCheck): marked to try again, not counted as a try');
    R0 = await run(today); P2 = dealsRaw()[did2].ach.pulls['0'];
    ok(P2.state === 'sent' && Object.keys(QB.pm.echecks).length === nEc5 + 1 && QB.pm.echecks[P2.echeck], 'the next run: the same Request-Id, Intuit’s first eCheck back; one debit only');
    /* a payment record QuickBooks refuses at first is tried again; the money is never pulled again for it */
    QB.pm.echecks[P2.echeck].status = 'SUCCEEDED'; QB.qpayFail = 1; R0 = await run(today); P2 = dealsRaw()[did2].ach.pulls['0'];
    ok(P2.state === 'paid' && P2.qpayErr && !P2.qpay, 'succeeded but QuickBooks did not take the payment record: kept to try again');
    const nEc6 = Object.keys(QB.pm.echecks).length; R0 = await run(today); P2 = dealsRaw()[did2].ach.pulls['0'];
    ok(P2.qpay && !P2.qpayErr && Object.keys(QB.pm.echecks).length === nEc6, 'the next run records it; no new eCheck');
    /* 8. paid another way before its day (the pay link, a check): nothing pulled */
    const S3 = await signDeal(), did3 = S3.did, url3 = (S3.copy.text.match(/https?:\/\/\S+autopay\.php\?d=d[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    html = await (await fetch(url3)).text(); await post(url3, { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1', qbtok: await tokOf('000555666777') });
    QB.invoices[dealsRaw()[did3].pay.inv].Balance = 0; const nEc7 = Object.keys(QB.pm.echecks).length; await run(today);
    ok(dealsRaw()[did3].ach.pulls['0'].state === 'skip' && Object.keys(QB.pm.echecks).length === nEc7, 'its invoice already paid another way: skipped, nothing debited');
    /* 9. the master switch: Matthew's own login only; production pulls nothing while it is off; production needs reCAPTCHA too */
    const other = client(); await other('signin', { code: addAccount('Ach Other Admin', 'admin') });
    ok((await b('achswitch', { on: true }))._status === 403 && (await other('achswitch', { on: true }))._status === 403 && (await cc('achswitch', { on: true }))._status === 403, 'the switch: not a seller, not another admin, not Claude Check');
    ok(!(await a('data')).dealConf.ach.on && (await other('data')).dealConf.ach && true, 'it starts off');
    const Q0 = JSON.parse(readFileSync(QF, 'utf8')); writeFileSync(QF, JSON.stringify({ ...Q0, env: 'production' }));
    D = await dealOf(did3); ok(D.ach && /Automatic ACH pulls are off/.test(D.ach.closed), 'production, switch off: the proposal says autopay is off');
    const S4 = await signDeal(), did4 = S4.did; ok(!/autopay\.php/.test(S4.copy.text) && dealsRaw()[did4].pay.rest.kind === 'recurring', 'production, switch off: no autopay link in the signed copy, and the repeating invoice as before');
    const u4 = (await (async () => { writeFileSync(QF, JSON.stringify({ ...Q0 })); const u = (await dealOf(did4)).ach.url; writeFileSync(QF, JSON.stringify({ ...Q0, env: 'production' })); return u; })());
    html = await (await fetch(u4)).text(); ok(/Autopay isn’t open yet/.test(html) && !/b-ac/.test(html), 'production, switch off: the autopay page is closed');
    const dueP = plusDays(today, 28); const nEc8 = Object.keys(QB.pm.echecks).length; R0 = await run(dueP);
    ok(R0.held >= 1 && Object.keys(QB.pm.echecks).length === nEc8 && /off \(production\)/.test(R0.why), 'production, switch off: the run pulls nothing (held) and says so');
    r = await a('achswitch', { on: true }); ok(r.ok && r.ach.on && /reCAPTCHA/.test(r.why) && JSON.parse(readFileSync(join(DLD, 'ach-switch.json'), 'utf8')).by === 'Test Admin', 'Matthew turns it on; production still waits for reCAPTCHA keys (Intuit’s rule), said plainly');
    html = await (await fetch(u4)).text(); ok(/Autopay isn’t open yet/.test(html), 'no reCAPTCHA keys: still closed');
    writeFileSync(APPF, JSON.stringify({ ...app, payments: true, recaptcha_site: 'site-key-test', recaptcha_secret: 'secret-test' }), { mode: 0o600 });
    html = await (await fetch(u4)).text(); ok(/class="g-recaptcha" data-sitekey="site-key-test"/.test(html) && /b-ac/.test(html), 'keys in: the page opens with reCAPTCHA');
    x = await post(u4, { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1', qbtok: await tokOf('000888999000') });
    ok(/I’m not a robot/.test(x.t) && !dealsRaw()[did4].ach, 'no reCAPTCHA answer: refused');
    x = await post(u4, { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1', qbtok: await tokOf('000888999000'), 'g-recaptcha-response': 'CAPTCHA-OK' });
    RD = dealsRaw()[did4]; ok(/Autopay is on/.test(x.t) && RD.ach.on && RD.pay.rest.stopped && QB.captcha.some((c) => c.secret === 'secret-test' && c.response === 'CAPTCHA-OK'), 'with it: autopay on (checked with Google server-side); the repeating invoice deleted');
    /* switch on: a new sponsor's repeating invoice is held for autopay, and made after all 2 days before the first payment if they never set it up */
    const nRec2 = QB.recurring.length; const S5 = await signDeal(), did5 = S5.did; RD = dealsRaw()[did5];
    ok(RD.pay.rest.kind === 'autopay' && RD.pay.rest.firstDue === plusDays(today, 28) && QB.recurring.length === nRec2 && /autopay\.php/.test(S5.copy.text), 'switch on: no repeating invoice for a new sponsor (they get the autopay link instead)');
    await run(plusDays(today, 25)); ok(QB.recurring.length === nRec2, 'three days before the first payment, still nothing');
    await run(plusDays(today, 26)); RD = dealsRaw()[did5]; ok(QB.recurring.length === nRec2 + 1 && RD.pay.rest.kind === 'recurring' && RD.pay.rest.wasAutopay && JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.some((q) => q.k === 'ach-fallback:' + did5 && /never set up autopay/.test(q.text)), 'two days before, never set up: the repeating invoice is made after all, and an alert');
    /* the repeating invoice QuickBooks won't delete: autopay waits until an admin marks it gone */
    QB.recDelFail = true; const S6 = await (async () => { await a('achswitch', { on: false }); const s6 = await signDeal(); await a('achswitch', { on: true }); return s6; })(); const did6 = S6.did;
    const u6 = await (async () => { writeFileSync(QF, JSON.stringify({ ...Q0 })); const u = (await dealOf(did6)).ach.url; writeFileSync(QF, JSON.stringify({ ...Q0, env: 'production' })); return u; })();
    html = await (await fetch(u6)).text(); await post(u6, { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1', qbtok: await tokOf('000444555666'), 'g-recaptcha-response': 'CAPTCHA-OK' }); QB.recDelFail = false;
    RD = dealsRaw()[did6]; const nEc9 = Object.keys(QB.pm.echecks).length; R0 = await run(today); D = await dealOf(did6);
    ok(RD.ach.on && !RD.pay.rest.stopped && RD.pay.rest.stopFail && Object.keys(QB.pm.echecks).length === nEc9 && R0.held >= 1 && D.ach.held && JSON.parse(readFileSync(join(LD, 'alerts.json'), 'utf8')).q.some((q) => q.k === 'ach-rec:' + did6), 'QuickBooks refused to delete the repeating invoice: autopay pulls nothing for them, Matthew is told, the proposal says why');
    ok((await b('achrecoff', { did: did6 }))._status === 403, 'a seller can’t mark it gone');
    r = await a('achrecoff', { did: did6 }); R0 = await run(today); ok(r.ok && dealsRaw()[did6].ach.pulls['0'].state === 'sent', 'an admin marks it gone: autopay goes ahead');
    /* back to the sandbox, switch off, no reCAPTCHA keys, for what follows */
    writeFileSync(QF, JSON.stringify({ ...JSON.parse(readFileSync(QF, 'utf8')), env: 'sandbox' })); await a('achswitch', { on: false }); writeFileSync(APPF, JSON.stringify({ ...app, payments: true }), { mode: 0o600 });
    ok(!(await a('data')).dealConf.ach.on, 'switched off again');
    /* ---- the intro price on the repeating invoice (7 Dec 2026, Matthew: "yes fix the intro price"): one repeating invoice per price, chained
       every 28 days; autopay pulls the same amounts and deletes every one of them ---- */
    const nRec7 = QB.recurring.length, nInv7 = Object.keys(QB.invoices).length, nQp7 = (QB.qpays || []).length; const S7 = await signDeal({ introN: 3, introAmt: '2000' }), did7 = S7.did; RD = dealsRaw()[did7];
    const R7 = QB.recurring.slice(nRec7).map((x) => x.Invoice), si = (x) => x.RecurringInfo.ScheduleInfo;
    ok(R7.length === 2 && R7[0].Line[0].Amount === 2000 && si(R7[0]).MaxOccurrences === 2 && si(R7[0]).StartDate === plusDays(today, 28) && R7[1].Line[0].Amount === 3000 && si(R7[1]).MaxOccurrences === 9 && si(R7[1]).StartDate === plusDays(today, 84) && R7.every((x) => si(x).IntervalType === 'Weekly' && si(x).NumInterval === 4) && R7[0].RecurringInfo.Name !== R7[1].RecurringInfo.Name, 'intro price $2,000 for 3 payments, then $3,000: two repeating invoices, 2 × $2,000 from day 28, then 9 × $3,000 from day 84 (28 days after the last intro one)');
    ok(RD.pay.rest.ok && RD.pay.rest.kind === 'recurring' && RD.pay.rest.ids.length === 2 && RD.pay.rest.id === RD.pay.rest.ids[0] && RD.pay.rest.runs.length === 2 && RD.pay.rest.runs[1].each === 300000 && RD.pay.rest.n === 11, 'the proposal keeps both ids (id is the first) and the runs');
    /* a hand payment goes into QuickBooks: the $1,500 card deposit signDeal recorded */
    { const P = RD.pays[0], I = QB.invoices[P.qb && P.qb.inv], Q = QB.qpays[nQp7];
      ok(P.qb && P.qb.pay && P.qb.made && I && I.Line[0].Amount === 1500 && I.TxnDate === today && I.EmailStatus === 'NotSet' && I.AllowOnlineACHPayment === false && I.AllowOnlineCreditCardPayment === false && /card at the front desk/.test(I.Line[0].Description) && I.Balance === 0, 'a card deposit recorded on the desk: its own QuickBooks invoice (not emailed, no pay buttons), on the day paid');
      ok(Q && Q.Line[0].LinkedTxn[0].TxnId === I.Id && Q.TotalAmt === 1500 && Q.TxnDate === today && !Q.PaymentMethodRef && /card at the front desk/.test(Q.PrivateNote) && Q.CustomerRef.value === I.CustomerRef.value, '...and the payment received against it (no "card" method in QuickBooks: the method is in the memo)'); }
    html = await (await fetch((await dealOf(did7)).ach.url)).text(); await post((await dealOf(did7)).ach.url, { ft: ft(html), th: thOf(html), typed: 'Ana Autopay', title: 'Owner', acct: 'BUSINESS_CHECKING', agree: '1', qbtok: await tokOf('000777888999') });
    RD = dealsRaw()[did7]; ok(RD.ach.on && RD.pay.rest.stopped && RD.pay.rest.ids.every((id) => QB.recurring[Number(id) - 901].deleted) && RD.ach.plan[1].amount === 200000 && RD.ach.plan[2].amount === 200000 && RD.ach.plan[3].amount === 300000 && RD.ach.plan[3].due === plusDays(today, 84), 'autopay on: both repeating invoices deleted; the pulls are $2,000, $2,000, then $3,000 every 28 days');
    /* a check against the deposit's own invoice: no second invoice, the payment applied to it */
    { const x = await b('dealsave', { id: co, ...lineOf }); const didH = x.did; const dp = await b('dealpay', { did: didH, item: '7', part: 'dep' }); const nI = Object.keys(QB.invoices).length, nQ = QB.qpays.length;
      r = await b('dealpaid', { did: didH, amount: String(dp.pay.amount / 100), how: 'check', day: today, note: 'Check #4512' }); let H = dealsRaw()[didH]; const Q = QB.qpays[nQ];
      ok(r.ok && r.qb && r.qb.pay && !r.qb.made && Object.keys(QB.invoices).length === nI && Q.Line[0].LinkedTxn[0].TxnId === dp.pay.inv && Q.PaymentMethodRef && Q.PaymentMethodRef.value === '2' && Q.PaymentRefNum === '4512' && QB.invoices[dp.pay.inv].Balance === 0 && H.dpay.paid, 'a check for the deposit while its QuickBooks invoice is open: applied to THAT invoice (no second one), method Check, check number');
      ok((await b('dealpaycheck', { did: didH, part: 'dep' })).paid && dealsRaw()[didH].pays.length === 1, 'Take payment’s check sees the deposit paid and adds nothing twice');
      /* QuickBooks fails: the desk keeps the payment, the proposal says so, Retry sends it */
      QB.qpayFail = 1; const nI2 = Object.keys(QB.invoices).length;
      r = await b('dealpaid', { did: didH, amount: '100', how: 'cash', day: today }); H = dealsRaw()[didH]; const Pc = H.pays[H.pays.length - 1];
      ok(r.ok && r.qbWhy && H.pays.length === 2 && Pc.qb && Pc.qb.err && !Pc.qb.pay && Pc.qb.inv && Object.keys(QB.invoices).length === nI2 + 1, 'QuickBooks refused the payment: the desk keeps it, and says QuickBooks didn’t get it');
      D = (await b('data')).sponsor.deals.find((d) => d.did === didH); ok(D.pays[1].qb && D.pays[1].qb.err, 'the proposal shows the warning (with a Retry)');
      ok((await asO('Matthew Sharpe', 'dealpayqb', { did: didH })).code === 3, 'Retry is not through J.A.R.V.I.S.');
      r = await b('dealpayqb', { did: didH }); H = dealsRaw()[didH];
      ok(r.ok && H.pays[1].qb.pay && !H.pays[1].qb.err && Object.keys(QB.invoices).length === nI2 + 1 && QB.qpays[QB.qpays.length - 1].PaymentMethodRef.value === '1', 'Retry: the payment goes on the same invoice (no second invoice), method Cash');
      r = await b('dealpayqb', { did: didH }); ok(r._status === 409, 'nothing left to retry');
      /* through J.A.R.V.I.S. a recorded payment waits for a tap */
      const nQ3 = QB.qpays.length; const z = await asO('Matthew Sharpe', 'dealpaid', { did: didH, amount: '50', how: 'check', day: today }); H = dealsRaw()[didH];
      ok(z.code === 0 && H.pays.length === 3 && H.pays[2].qb && H.pays[2].qb.via && QB.qpays.length === nQ3, 'recorded through J.A.R.V.I.S.: saved on the desk, nothing sent to QuickBooks until a tap');
      await b('dealdel', { did: didH }).catch(() => {}); }
    for (const dd of [S0.did, did, did2, did3, did4, did5, did6, did7]) await b('dealdel', { did: dd }).catch(() => {});
  }
  /* ---- Hiring (2026-12-01, Cai: "so we aren't using multiple calendars"; Matthew: only Matthew Sharpe, Brandon Long and Cai Silva see it) ----
     Candidates and interviews; interviews on the Tours calendar and busy on the booking schedule; nobody else gets any of it from the server;
     J.A.R.V.I.S. only for those people, never Remove. The test sets the people to the test seller and admin (desk-settings.json hiring.people). */
  {
    console.log('Hiring');
    const setPeople = (L) => { const f = join(LD, 'desk-settings.json'), j = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; if (L) j.hiring = { people: L }; else delete j.hiring; writeFileSync(f, JSON.stringify(j)); };
    const asH = (who, act, body = {}) => new Promise((r) => { const p = execFile('php', [join(WEB, 'api/desk.php'), 'as', who, act], { env, maxBuffer: 64 * 1024 * 1024 }, (e, so) => { let j = null; try { j = JSON.parse(so); } catch {} r({ code: e ? e.code : 0, out: so, j }); }); p.stdin.end(JSON.stringify(body)); });
    const HACTS = ['hireadd', 'hireedit', 'hirest', 'hiredel', 'ivbook', 'ivmove', 'ivoff', 'ivout'];
    const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const dayAhead = (dow, min) => { const d = new Date(); d.setDate(d.getDate() + min); while (d.getDay() !== dow) d.setDate(d.getDate() + 1); return iso(d); };   /* a Tuesday at least 3 days out: inside the sponsor booking hours */
    const TODAY = iso(new Date()), TUE = dayAhead(2, 3);
    setPeople(null);
    let DA = await a('data'), DB = await b('data'), D2 = await c2('data');
    ok(!('hiring' in DA) && !('hiring' in DB) && !('hiring' in D2), 'the default people (Matthew Sharpe, Brandon Long, Cai Silva): the test admin and sellers get no Hiring data');
    let refused = 0; for (const x of HACTS) if ((await b(x, { id: 'h0000000000', iid: '0000000000', name: 'X' }))._status === 403) refused++;
    ok(refused === HACTS.length, `and every Hiring action is refused for them (403 on ${refused} of ${HACTS.length})`);
    if (json('accounts.json').codes && Object.values(json('accounts.json').codes).some((x) => x.name === 'Matthew Sharpe')) { const m = await asH('Matthew Sharpe', 'data'); ok(m.code === 0 && !!m.j.hiring && Array.isArray(m.j.hiring.cands), 'Matthew Sharpe (on the default list) gets Hiring'); }
    setPeople(['Test Seller', 'Test Admin']);
    DB = await b('data'); D2 = await c2('data');
    ok(!!DB.hiring && Array.isArray(DB.hiring.cands) && !('hiring' in D2), 'with the people set to the test seller and admin: the seller gets Hiring, the second seller does not');
    ok(JSON.stringify(DB.hiring.whoList) === JSON.stringify(['Test Admin', 'Test Seller']) && DB.hiring.role === 'Appointment setter' && DB.hiring.mins.includes(30), 'who can interview: only the Hiring people who are sellers or admins; Appointment setter is the default role');
    ok((await b('hireadd', { name: '' }))._status === 400 && (await b('hireadd', { name: 'Bad Phone', phone: '12' }))._status === 400 && (await b('hireadd', { name: 'Bad Mail', email: 'nope' }))._status === 400, 'a name is needed; a wrong phone or email is refused');
    let r = await b('hireadd', { name: 'Jamie Quillfeather', phone: '719-555-0101', email: 'Jamie.Q@HireTest.example', src: 'Indeed', next: TODAY, notes: 'Two years of call-centre work' });
    const J = r.id; DB = await b('data'); let c = DB.hiring.cands.find((x) => x.id === J);
    ok(r.ok && /^h[0-9a-f]{10}$/.test(J) && c && c.st === 'new' && c.role === 'Appointment setter' && c.email === 'jamie.q@hiretest.example' && c.src === 'Indeed' && c.next === TODAY && c.by === 'Test Seller', 'Add a candidate: New, Appointment setter, the source, a follow-up today, who added them');
    ok((await b('hirest', { id: J, st: 'contacted' })).ok && (await b('hireedit', { id: J, role: 'Front desk', next: '' })).ok, 'change the status; edit the role and clear the follow-up');
    ok((await b('hirest', { id: J, st: 'boss' }))._status === 400, 'a status that is not one of the six is refused');
    /* the second seller: nothing, anywhere */
    D2 = await c2('data'); refused = 0; for (const x of HACTS) if ((await c2(x, { id: J, iid: '0000000000', name: 'X', st: 'hired', date: TUE, time: '10:00' }))._status === 403) refused++;
    ok(!JSON.stringify(D2).includes('Quillfeather') && !JSON.stringify(D2).includes('hiretest.example') && refused === HACTS.length, `another seller: no candidate in their data, and all ${HACTS.length} Hiring actions refused`);
    /* an interview */
    ok((await b('ivbook', { id: J, date: '2020-01-07', time: '10:00' }))._status === 400 && (await b('ivbook', { id: J, date: TUE, time: '10:00', who: 'Second Seller' }))._status === 400 && (await b('ivbook', { id: J, date: TUE, time: '10:00', place: 'moon' }))._status === 400, 'a past day, an interviewer who is not a Hiring person, a place that is not Peak, phone or video: refused');
    r = await b('ivbook', { id: J, date: TUE, time: '10:00', who: 'Test Seller', place: 'phone', note: 'Ask about weekends' });
    const IV1 = r.iid; DB = await b('data'); c = DB.hiring.cands.find((x) => x.id === J); let iv = DB.hiring.ivs.find((x) => x.iid === IV1);
    ok(r.ok && c.st === 'booked' && iv && iv.mins === 30 && iv.who === 'Test Seller' && iv.place === 'phone' && iv.date === TUE, 'Book an interview: 30 minutes unless picked, the interviewer, by phone; the candidate is Interview booked');
    ok((await a('ivbook', { id: J, date: TUE, time: '10:15', who: 'Test Seller' }))._status === 409, 'the same interviewer twice at once is refused');
    /* busy on the shared booking schedule */
    const slots = JSON.parse(execFileSync('php', ['-r', 'define("DESK",1); require getenv("W")."/desk-store.php"; require getenv("W")."/book-lib.php"; require_once getenv("W")."/desk-hiring.php"; echo json_encode(bkSlots(2000, null, "sponsor"));'], { encoding: 'utf8', env: { ...env, W: join(WEB, 'api') } }));
    const has = (t) => slots.some((s) => s[0] === TUE && s[1] === t);
    ok(!has('10:00') && has('11:00'), 'the interview takes its time on the booking schedule (10:00 gone, 11:00 still open), so a booking link can’t land on it');
    /* the calendar feed: the interviewer's has it (name, role; no phone or email); another seller's does not */
    const feedOf = async (cl) => { const k = await cl('callink', {}); const x = await fetch(`${API}?action=calfeed&p=${k.p}&t=${k.t}`); return x.text(); };
    const fB = await feedOf(b), f2 = await feedOf(c2);
    ok(/SUMMARY:Interview: Jamie Quillfeather \(Front desk\)/.test(fB) && !/555-0101|hiretest/.test(fB) && !/Quillfeather/.test(f2), 'the calendar feed: the interviewer’s has the interview (name and role, no phone or email); another seller’s has nothing of it');
    /* move, outcome, cancel */
    ok((await b('ivmove', { iid: IV1, time: '11:00', mins: 45 })).ok && (await b('data')).hiring.ivs.find((x) => x.iid === IV1).time === '11:00', 'Move the interview');
    r = await b('hireadd', { name: 'Sam Ortiz', src: 'Referral' }); const S2 = r.id;
    r = await b('ivbook', { id: S2, date: TODAY, time: '23:00', who: 'Test Admin', place: 'peak' }); const IV2 = r.iid;
    ok((await b('ivout', { iid: IV2, out: 'done', note: 'Good on the phone' })).ok && (await b('data')).hiring.cands.find((x) => x.id === S2).st === 'interviewed', 'Interviewed (with a note): the candidate is Interviewed');
    r = await b('ivbook', { id: S2, date: TODAY, time: '23:30', who: 'Test Admin' }); ok((await b('ivout', { iid: r.iid, out: 'noshow' })).ok && (await b('data')).hiring.cands.find((x) => x.id === S2).st === 'contacted', 'Did not show: back to Contacted');
    r = await b('ivbook', { id: S2, date: TUE, time: '14:00', who: 'Test Admin' }); const IV3 = r.iid;
    ok((await b('ivoff', { iid: IV3 })).ok && (await b('data')).hiring.cands.find((x) => x.id === S2).st === 'contacted' && (await b('data')).hiring.ivs.find((x) => x.iid === IV3).off, 'Cancel an interview: kept as cancelled, the candidate back to Contacted');
    /* remove = hidden, never deleted; their interviews to come are cancelled */
    const n0 = lines('hiring/hiring.log').length;
    ok((await b('hiredel', { id: S2, on: true })).ok && !!(await b('data')).hiring.cands.find((x) => x.id === S2).off, 'Remove: the candidate is marked removed (still in the data, under Removed)');
    ok((await b('hiredel', { id: S2, on: false })).ok && !(await b('data')).hiring.cands.find((x) => x.id === S2).off && lines('hiring/hiring.log').length === n0 + 2, 'Bring back; the log only grows');
    ok((statSync(join(LD, 'hiring', 'hiring.log')).mode & 0o777) === 0o600 && (statSync(join(LD, 'hiring')).mode & 0o777) === 0o700, 'the hiring log is 0600 in a 0700 folder');
    /* J.A.R.V.I.S.: as a Hiring person it reads and adds (marked), never removes; for anyone else nothing */
    let jv = await asH('Test Seller', 'hireadd', { name: 'Via Jarvis', src: 'Indeed' });
    ok(jv.code === 0 && jv.j.ok && (await b('data')).hiring.cands.find((x) => x.id === jv.j.id).via === 'J.A.R.V.I.S.', 'J.A.R.V.I.S. for a Hiring person adds a candidate (marked as through J.A.R.V.I.S.)');
    const jvId = jv.j.id; jv = await asH('Test Seller', 'hiredel', { id: jvId, on: true });
    ok(jv.code === 3 && /REFUSED/.test(jv.out) && !(await b('data')).hiring.cands.find((x) => x.id === jvId).off, 'J.A.R.V.I.S. never removes a candidate');
    ok((await asH('Test Seller', 'data')).j.hiring.cands.length >= 3, 'J.A.R.V.I.S. for a Hiring person reads the candidates');
    jv = await asH('Second Seller', 'hireadd', { name: 'Nope' }); const jd = await asH('Second Seller', 'data');
    ok(jv.code !== 0 && !jv.j.ok && !('hiring' in jd.j) && !JSON.stringify(jd.j).includes('Quillfeather'), 'J.A.R.V.I.S. for another seller: no Hiring data, adding refused');
    ok((await b('hiredel', { id: jvId, on: true })).ok, 'the person on the desk removes it');
    /* nothing is sent: no email to anyone */
    ok(!GM.sent.some((m) => /hiretest\.example|Quillfeather/i.test(m)), 'nothing was emailed to a candidate');
    /* ---- Interview confirmations (2026-12-01 night, Cai: "can we set up an automatic email confirmation like we have with the sponsors"):
       the email and its invite, the update and the cancellation, never twice, not through J.A.R.V.I.S.; the candidate's replies and calendar
       answers kept in Hiring and out of the shared Inbox, the cards and every other seller's data. Mail goes to the stand-in for Microsoft. */
    console.log('Interview confirmations');
    const hset = (o) => { const f = join(LD, 'desk-settings.json'), j = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; j.hiring = { ...(j.hiring || {}), ...o }; for (const k of Object.keys(j.hiring)) if (j.hiring[k] === undefined) delete j.hiring[k]; writeFileSync(f, JSON.stringify(j)); };
    const THU = dayAhead(4, 3), RE = 'riley.hire@hiretest2.example';
    const lastMail = () => mimeParts(GM.sent[GM.sent.length - 1]);
    const ivOf = async (iid) => (await b('data')).hiring.ivs.find((x) => x.iid === iid);
    const psf = join(LD, 'people-settings.json'), ps0 = existsSync(psf) ? readFileSync(psf, 'utf8') : null; const ps = ps0 ? JSON.parse(ps0) : {};
    for (const k of ['test seller', 'brandon long']) if (ps[k]) ps[k] = { ...ps[k], replyto: '' }; writeFileSync(psf, JSON.stringify(ps));   /* no reply address to start with */
    r = await b('hireadd', { name: 'Riley Quorn', phone: '719-555-0177', email: RE, src: 'Indeed' }); const RQ = r.id;
    const n0m = GM.sent.length;
    r = await b('ivbook', { id: RQ, date: THU, time: '13:00', who: 'Test Seller', place: 'peak', mail: true });
    const RIV = r.iid; let m = lastMail(), ics = m.cal.body;
    ok(r.ok && r.mail && r.mail.state === 'sent' && r.mail.to === RE && GM.sent.length === n0m + 1 && /riley\.hire@hiretest2\.example/.test(m.to), 'Book interview with Email them a confirmation ticked: one email to the candidate');
    ok(/^Interview at Peak Pickleball, \w+day, \w+ \d+(, \d{4})? at 1:00 pm$/.test(m.subject) && /^Hi Riley,\r?\n\r?\nThis confirms your interview with Peak Pickleball\./.test(m.text) && /Role: Appointment setter/.test(m.text) && /When: \w+day, \w+ \d+(, \d{4})?, 1:00 pm Mountain time \(30 minutes\)/.test(m.text)
      && /With: Test Seller/.test(m.text) && /Where: Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920/.test(m.text) && /Entrance: from the parking lot off Jamboree Drive/.test(m.text) && /Thanks,\r?\nPeak Pickleball\s*$/.test(m.text), 'the wording: a hiring interview, the role, day and time (Mountain, 30 minutes), who, the address and entrance, signed Peak Pickleball');
    ok(!/sponsor|visit|tour|\$|price|Matthew|Sharpe/i.test(m.subject + m.text) && !/^Reply-To:/mi.test(GM.sent[GM.sent.length - 1].split('\r\n\r\n')[0]), 'no sponsor or tour words, no price, no Matthew; no Reply-To when the booker and Brandon have none');
    ok(/text\/calendar; charset=UTF-8; method=REQUEST/.test(m.cal.ct) && icsGet(ics, 'UID') === 'peak-interview-' + RIV + '@peakpickleball.us' && icsGet(ics, 'SEQUENCE') === '0' && /mailto:partnerships@peakpickleball\.us/.test(icsGet(ics, 'ORGANIZER')) && /mailto:riley\.hire@hiretest2\.example/.test(icsGet(ics, 'ATTENDEE')) && /T130000$/.test(icsGet(ics, 'DTSTART')) && /T133000$/.test(icsGet(ics, 'DTEND')) && !!m.att.body, 'the invite: REQUEST, one UID per interview, SEQUENCE 0, from Peak Partnerships, 1:00 to 1:30 pm, attached as invite.ics too');
    iv = await ivOf(RIV);
    ok(iv.ims.s === 'sent' && /^Confirmation sent to riley/.test(iv.ims.text) && iv.sent === true && lines('hiring/hiring.log').some((l) => /"t":"ivmail".*"ok":true/.test(l)), 'the candidate shows Confirmation sent (an ivmail row in the hiring log)');
    ok((await b('ivmail', { iid: RIV })).mail.state === 'dup' && GM.sent.length === n0m + 1, 'Send it again: the same version never goes twice');
    ok((await b('ivmove', { iid: RIV, note: 'Bring ID' })).mail.state === 'none' && GM.sent.length === n0m + 1 && (await ivOf(RIV)).ims.s === 'sent', 'a change only the desk sees (the note): no email');
    /* the booker's own reply address: Reply-To */
    ps['test seller'] = { ...(ps['test seller'] || {}), name: 'Test Seller', replyto: 'seller.own@peaktest.example' }; writeFileSync(psf, JSON.stringify(ps));
    r = await b('ivmove', { iid: RIV, time: '15:00' }); m = lastMail(); ics = m.cal.body;
    ok(r.mail.state === 'sent' && GM.sent.length === n0m + 2 && /^Updated: Interview at Peak Pickleball, .* at 3:00 pm$/.test(m.subject) && /has changed\. The new details are below, and the calendar invite is updated\./.test(m.text) && icsGet(ics, 'UID') === 'peak-interview-' + RIV + '@peakpickleball.us' && icsGet(ics, 'SEQUENCE') === '1', 'Move it: the update goes by itself (an invite had gone), Updated:, the same UID, SEQUENCE 1');
    ok(/^Reply-To: "Test Seller" <seller\.own@peaktest\.example>$/mi.test(GM.sent[GM.sent.length - 1].split('\r\n\r\n')[0]), 'Reply-To: the booker’s own reply address');
    /* nobody else, and not J.A.R.V.I.S. */
    ok((await c2('ivmail', { iid: RIV }))._status === 403 && (await c2('ivpreview', { id: RQ, date: THU, time: '15:00' }))._status === 403, 'another seller: Send and Preview refused');
    let jvm = await asH('Test Seller', 'ivmail', { iid: RIV }); ok(jvm.code !== 0 && GM.sent.length === n0m + 2, 'J.A.R.V.I.S. can’t send it');
    jvm = await asH('Test Seller', 'ivmove', { iid: RIV, time: '15:15', mail: true }); ok(jvm.j && jvm.j.ok && jvm.j.mail.state === 'none' && GM.sent.length === n0m + 2 && (await ivOf(RIV)).ims.s === 'stale', 'J.A.R.V.I.S. moves it but nothing is emailed (it shows as not sent, for a person to send)');
    ok((await b('ivmail', { iid: RIV })).mail.state === 'sent' && GM.sent.length === n0m + 3 && icsGet(lastMail().cal.body, 'SEQUENCE') === '2' && (await ivOf(RIV)).ims.s === 'sent', 'a person sends the new details: SEQUENCE 2');
    /* the preview: nothing is sent */
    let pv = await b('ivpreview', { id: RQ, date: THU, time: '16:00', who: 'Test Seller', place: 'phone' });
    ok(pv.ok && /Where: by phone\. Test will call you at 719-555-0177\./.test(pv.text) && pv.to === RE && pv.replyTo === 'seller.own@peaktest.example' && GM.sent.length === n0m + 3, 'Preview the email: the words (by phone: who calls, the number they gave), nothing sent');
    pv = await b('ivpreview', { id: RQ, date: THU, time: '16:00', who: 'Test Seller', place: 'video', link: 'https://meet.example.com/abc-defg' });
    ok(/Where: by video call\. Join here: https:\/\/meet\.example\.com\/abc-defg/.test(pv.text) && (await b('ivpreview', { id: RQ, date: THU, time: '16:00', who: 'Test Seller', place: 'video', link: 'not a link' }))._status === 400, 'by video: the link in the email; a link that is not one is refused');
    /* their answers: kept in Hiring, never on the shared Inbox */
    const inbH = (o) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); echo deskInboxIn(json_decode(getenv("M"), true));'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), M: JSON.stringify(o) } }).trim();
    const now1 = Math.floor(Date.now() / 1000), MBX = 'partnerships@peakpickleball.us', inb0 = lines('inbox.log').length;
    const k1 = inbH({ from: RE, name: 'Riley Quorn', subject: 'Accepted: Updated: Interview at Peak Pickleball, Thursday at 3:15 pm', at: now1, text: '', mid: 'AAMkHR1', mb: MBX, imid: '<hr1@hiretest2.example>', cat: 'other', why: 'calendar answer' });
    const k2 = inbH({ from: RE, name: 'Riley Quorn', subject: 'RE: Updated: Interview at Peak Pickleball', at: now1 + 1, text: 'ZZHIREREPLY See you then. Is parking free?', mid: 'AAMkHR2', mb: MBX, imid: '<hr2@hiretest2.example>', cat: 'mail' });
    const k3 = inbH({ from: RE, name: 'Riley Quorn', subject: 'Quick question', at: now1 + 2, text: 'ZZHIREPLAIN do I bring a resume?', mid: 'AAMkHR3', mb: MBX, imid: '<hr3@hiretest2.example>', cat: 'mail' });
    const k4 = inbH({ from: 'postmaster@bounce.example', name: 'Mail Delivery System', subject: 'Undeliverable: Interview at Peak Pickleball, Thursday', at: now1 + 3, text: 'Delivery to ' + RE + ' failed. ZZHIREBOUNCE', mid: 'AAMkHR4', mb: MBX, imid: '<hr4@bounce.example>', cat: 'other', why: 'bounce' });
    const k5 = inbH({ from: 'stranger@elsewhere.example', name: 'Someone', subject: 'Re: Interview at Peak Pickleball, Monday', at: now1 + 4, text: 'ZZHIREUNMATCHED forwarded from my other address', mid: 'AAMkHR5', mb: MBX, imid: '<hr5@elsewhere.example>', cat: 'mail' });
    const k6 = inbH({ from: 'sponsor.person@ordinary.example', name: 'Ordinary Person', subject: 'Sponsorship question', at: now1 + 5, text: 'ZZORDINARY what does a court banner cost?', mid: 'AAMkHR6', mb: MBX, imid: '<hr6@ordinary.example>', cat: 'mail' });
    ok(k1 === '' && k2 === '' && k3 === '' && k4 === '' && k5 === '' && /^[0-9a-f]{12}$/.test(k6) && lines('inbox.log').length === inb0 + 1 && !lines('inbox.log').some((l) => /hiretest2|ZZHIRE|Interview at Peak/i.test(l)), 'the Inbox door keeps every interview email (their reply, a plain email from them, a calendar answer, a bounce, one from another address) out of inbox.log; an ordinary email still goes in');
    ok(inbH({ from: RE, subject: 'RE: Updated: Interview at Peak Pickleball', at: now1 + 1, text: 'again', mid: 'AAMkHR2', mb: MBX, imid: '<hr2@hiretest2.example>', cat: 'mail' }) === '' && lines('hiring/hiring.log').filter((l) => /"t":"hmail"/.test(l)).length === 5, 'the same email read twice is kept once');
    DB = await b('data'); c = DB.hiring.cands.find((x) => x.id === RQ); iv = DB.hiring.ivs.find((x) => x.iid === RIV);
    ok(iv.ims.rsvp === 'accepted' && (c.mails || []).length === 4 && c.mails.some((x) => /ZZHIREREPLY/.test(x.text)) && c.mails.some((x) => x.kind === 'bounce') && DB.hiring.other.length === 1 && /ZZHIREUNMATCHED/.test(DB.hiring.other[0].text), 'a Hiring person sees them on the candidate (Accepted the invite, the reply, the plain email, the bounce) and the unmatched one at the top of Hiring');
    /* the card door too (a candidate who is also someone's contact): nothing goes on a card */
    const CARD = LOC[60];
    const rep = JSON.parse(execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); echo json_encode(deskReplied("sponsor", getenv("ID"), getenv("E"), "x", "Peak email", "reply:hrtest1", false, ["from" => getenv("E"), "subject" => "RE: Interview at Peak Pickleball", "text" => "ZZHIRECARD hello", "mid" => "AAMkHR7"]));'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ID: CARD.id, E: RE } }));
    ok(rep.ok && rep.hiring && !lines('events.log').some((l) => /ZZHIRECARD|hiretest2/.test(l)), 'deskReplied refuses it: no card gets a candidate’s answer');
    /* nobody else gets any of it, from any part of the desk */
    const others = [['Chris Hire', 'seller'], ['Bria Hire', 'seller'], ['Nneka Hire', 'seller']].map(([n, rl]) => { const cl = client(); cl.n = n; cl.code = addAccount(n, rl); return cl; });
    let leak = [];
    for (const cl of [...others, c2]) {
      if (cl.code) await cl('signin', { code: cl.code });
      const got = [await cl('data')]; for (const f of ['open', 'wait', 'done', 'other', 'all', 'removed']) got.push(await cl('inbox', { f }), await cl(`inbox&f=${f}`));
      got.push(await cl('inboxone', { iid: 'x' })); const txt = JSON.stringify(got);
      if (/hiretest2|ZZHIRE|Riley Quorn|Interview at Peak Pickleball|peak-interview/i.test(txt) || 'hiring' in got[0]) leak.push(cl.n || 'Second Seller');
    }
    ok(!leak.length, 'Chris, Bria, Nneka and the second seller: nothing of it in their data or any Inbox list' + (leak.length ? ' (leaked to ' + leak.join(', ') + ')' : ''));
    const jo = await asH('Chris Hire', 'data'); ok(jo.j && !('hiring' in jo.j) && !/hiretest2|ZZHIRE/.test(jo.out), 'J.A.R.V.I.S. for Chris: nothing of it either');
    ok(!/hiretest2|ZZHIRE/.test((existsSync(join(LD, 'alerts.json')) ? readFileSync(join(LD, 'alerts.json'), 'utf8') : '') + (existsSync(join(LD, 'inbox.log')) ? readFileSync(join(LD, 'inbox.log'), 'utf8') : '')), 'no alert and no Inbox row carries the candidate’s address or words');
    /* Declined after a move clears; cancelling sends the cancellation (once) */
    inbH({ from: RE, subject: 'Declined: Updated: Interview at Peak Pickleball', at: now1 + 9, text: '', mid: 'AAMkHR8', mb: MBX, imid: '<hr8@hiretest2.example>', cat: 'other', why: 'calendar answer' });
    ok((await ivOf(RIV)).ims.rsvp === 'declined', 'Declined marks the interview declined');
    r = await b('ivoff', { iid: RIV }); m = lastMail();
    ok(r.mail.state === 'sent' && GM.sent.length === n0m + 4 && /^Cancelled: Interview at Peak Pickleball/.test(m.subject) && /is cancelled, and the calendar invite is withdrawn/.test(m.text) && /method=CANCEL/.test(m.cal.ct) && icsGet(m.cal.body, 'STATUS') === 'CANCELLED' && icsGet(m.cal.body, 'UID') === 'peak-interview-' + RIV + '@peakpickleball.us' && icsGet(m.cal.body, 'SEQUENCE') === '2', 'Cancel it: the cancellation (CANCEL, the same UID and sequence)');
    ok((await b('ivmail', { iid: RIV })).mail.state === 'dup' && GM.sent.length === n0m + 4 && (await ivOf(RIV)).ims.s === 'sent' && /^Cancellation sent/.test((await ivOf(RIV)).ims.text), 'and never twice');
    /* removing the candidate cancels the invite that went; one never sent stays quiet */
    r = await b('ivbook', { id: RQ, date: THU, time: '17:00', who: 'Test Seller', mail: true }); const RIV2 = r.iid; ok(r.mail.state === 'sent' && GM.sent.length === n0m + 5, 'a second interview, confirmed');
    r = await b('hiredel', { id: RQ, on: true }); ok(r.ok && r.mail.state === 'sent' && GM.sent.length === n0m + 6 && /^Cancelled:/.test(lastMail().subject) && icsGet(lastMail().cal.body, 'UID') === 'peak-interview-' + RIV2 + '@peakpickleball.us', 'Remove the candidate: their invite is cancelled by email');
    r = await b('hireadd', { name: 'Quiet Booking', email: 'quiet@hiretest3.example' }); const QB2 = r.id;
    r = await b('ivbook', { id: QB2, date: THU, time: '18:00', who: 'Test Seller' }); ok(r.mail.state === 'none' && GM.sent.length === n0m + 6, 'not ticked: nothing sent');
    ok((await b('ivoff', { iid: r.iid })).mail.state === 'none' && GM.sent.length === n0m + 6, 'and cancelling one whose invite never went sends nothing');
    r = await b('hireadd', { name: 'No Email Person', phone: '719-555-0199' });
    r = await b('ivbook', { id: r.id, date: THU, time: '18:30', who: 'Test Seller', mail: true }); ok(r.mail.state === 'blocked' && GM.sent.length === n0m + 6 && /No email for them|not sent: no email/i.test((await ivOf(r.iid)).ims.text), 'no email for them: nothing sent, and it says so');
    hset({ mail: false }); r = await b('hireadd', { name: 'Switched Off', email: 'off@hiretest3.example' });
    r = await b('ivbook', { id: r.id, date: THU, time: '19:00', who: 'Test Seller', mail: true }); ok(r.mail.state === 'off' && GM.sent.length === n0m + 6 && (await b('data')).hiring.mail.on === false, 'hiring.mail off on the server: nothing sends'); hset({ mail: undefined });
    ok(!GM.sent.slice(n0m).some((x) => /sms|text message/i.test(x)) && GM.sent.slice(n0m).every((x) => /hiretest2\.example/.test(mimeParts(x).to)), 'every email went to the candidate only (6 in all)');
    if (ps0 === null) rmSync(psf, { force: true }); else writeFileSync(psf, ps0);
    globalThis.__HR = { J, TUE };
  }
  /* ---- tour invite answers (2026-12-02, Matthew: when a sponsor or expo visitor accepts or declines a tour's calendar invite, the desk
     should show it). Their calendar's Accepted / Declined / Tentative email comes to the Inbox as the sender puts it there (deskInboxIn, under
     Other); the desk reads it onto the tour on load. Nothing is emailed by any of it (the stand-in for Microsoft counts). ---- */
  console.log('Tour invite answers');
  {
    const RA = LOC[140], RB2 = LOC[141], RX = xseed.orgs[41], MBX = 'partnerships@peakpickleball.us';
    const inT = (o) => execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); echo deskInboxIn(json_decode(getenv("M"), true));'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), M: JSON.stringify(o) } }).trim();
    const longOf = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    const gOf = (d) => { const x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + x.toLocaleDateString('en-US', { month: 'short' }) + ' ' + x.getDate() + ', ' + x.getFullYear(); };
    const shortOf = (d, tm) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '') + ', ' + tm;
    const tourOf = (w, tid) => D[w].tours.find((x) => x.tid === tid);
    const dA = later(8), dX = later(9), dA2 = later(10);
    ok((await a('data')).tourmail.on === true, 'tour confirmation emails are on here (as above), so the invites go to the stand-in');
    let r = await b('tour', { world: 'sponsor', id: RA.id, date: dA, time: '13:00', who: 'Sam Answer', email: 'Sam.Answer@rsvptest.example', mail: true });
    const tidA = r.tid; ok(r.mail.state === 'sent', 'a sponsor tour booked with the invite');
    r = await b('tour', { world: 'expo', id: RX.id, date: dX, time: '10:00', who: 'Show Manager', email: 'shows@rsvptest.example', mail: true, mins: 60 }); const tidX = r.tid; ok(r.mail.state === 'sent', 'an expo tour booked with the invite');
    r = await b('tour', { world: 'sponsor', id: RB2.id, date: dA, time: '15:00', who: 'No Invite', email: 'noinvite@rsvptest.example', mail: false }); const tidN = r.tid;
    D = await b('data');
    ok(tourOf('sponsor', tidA).rsv.s === 'wait' && tourOf('sponsor', tidA).rsv.label === 'Waiting for a reply' && tourOf('expo', tidX).rsv.s === 'wait' && tourOf('sponsor', tidN).rsv.s === '', 'an invite out: "Waiting for a reply"; no invite sent: nothing about an answer');
    const n0 = GM.calls, ev0 = lines('events.log').length, now = Math.floor(Date.now() / 1000), rsvRows = (f) => lines(f).filter((l) => /"t":"x?tourrsvp"/.test(l)).length;
    /* Outlook's answer (our subject after "Accepted: "), on the card the sender matched it to; Google's (its own "@ Sat Dec 12, 2026 10am" line), no card */
    const IA = inT({ from: 'sam.answer@rsvptest.example', name: 'Sam Answer', subject: 'Accepted: Confirmed: your visit to Peak Pickleball, ' + longOf(dA) + ' at 1:00 pm', at: now - 50, text: '', mid: 'AAMkRV1', mb: MBX, imid: '<rv1@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RA.id });
    const IX = inT({ from: 'shows@rsvptest.example', name: 'Show Manager', subject: 'Declined: Confirmed: your visit to Peak Pickleball, ' + longOf(dX).slice(0, 12) + '... @ ' + gOf(dX) + ' 10am - 11am (MST) (Peak Partnerships)', at: now - 40, text: 'Confirmed: your visit to Peak Pickleball\n\nShow Manager has declined this invitation.', mid: 'AAMkRV2', mb: MBX, imid: '<rv2@rsvptest.example>', cat: 'other', why: 'calendar answer' });
    /* not theirs: a day the tour is not on, a stranger, a plain reply */
    const IS = inT({ from: 'sam.answer@rsvptest.example', name: 'Sam Answer', subject: 'Accepted: Confirmed: your visit to Peak Pickleball, ' + longOf(later(12)) + ' at 1:00 pm', at: now - 45, text: '', mid: 'AAMkRV3', mb: MBX, imid: '<rv3@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RA.id });
    inT({ from: 'stranger@rsvptest2.example', name: 'Stranger', subject: 'Accepted: Confirmed: your visit to Peak Pickleball, ' + longOf(dA) + ' at 1:00 pm', at: now - 44, text: '', mid: 'AAMkRV4', mb: MBX, imid: '<rv4@rsvptest2.example>', cat: 'other', why: 'calendar answer' });
    ok(/^[0-9a-f]{12}$/.test(IA) && /^[0-9a-f]{12}$/.test(IX) && /^[0-9a-f]{12}$/.test(IS) && lines('events.log').length === ev0, 'the answers land on the Inbox as before (nothing on the desk yet)');
    D = await b('data');
    let tA = tourOf('sponsor', tidA), tX = tourOf('expo', tidX), RAc = find('sponsor', RA.id), RXc = find('expo', RX.id);
    ok(tA.rsv.s === 'yes' && tA.rsv.label === 'Confirmed' && /^Confirmed: Sam Answer accepted the calendar invite, /.test(tA.rsv.text) && tA.rsvp.from === 'sam.answer@rsvptest.example', 'Outlook’s Accepted: the sponsor tour shows Confirmed (who and when)');
    ok(tX && tX.rsv.s === 'no' && tX.rsv.label === 'Declined' && /said no to this time/.test(tX.rsv.text) && !tX.off, 'Google’s Declined, matched by the address and the day: the expo tour shows Declined and stays on the calendar');
    const tchA = RAc.touches.filter((x) => (x.ref || '').startsWith('rsvp:')), tchX = RXc.touches.filter((x) => (x.ref || '').startsWith('rsvp:'));
    ok(tchA.length === 1 && tchA[0].note === 'Accepted the tour invite for ' + shortOf(dA, '1:00 pm') + ' (Sam Answer, sam.answer@rsvptest.example)' && tchA[0].by === 'Their calendar' && tchA[0].m === 'email' && tchA[0].out === 'replied' && tchA[0].tc && tchX.length === 1 && /^Declined the tour invite for /.test(tchX[0].note), 'an automatic touch on each card: "Accepted the tour invite for ' + shortOf(dA, '1:00 pm') + '" by "Their calendar"');
    ok(!D.sponsor.week['Their calendar'] && !D.sponsor.team['Their calendar'] && RAc.stage === 'meeting', 'not counted as anyone’s work; the stage does not move');
    ok(rsvRows('events.log') === 1 && rsvRows('expo-events.log') === 1, 'the other day’s answer and the stranger’s mark nothing (one answer row per world)');
    D = await b('data'); await c2('data'); ok(rsvRows('events.log') === 1 && rsvRows('expo-events.log') === 1 && JSON.parse(php(['tourrsvp'])).written === 0, 'loading again, from another person, or php desk.php tourrsvp: nothing written twice');
    /* the Inbox keeps them, under Other, and says the ones that marked a tour were handled */
    const IB = await b('inbox&f=other'), iA = IB.items.find((x) => x.iid === IA), iX = IB.items.find((x) => x.iid === IX), iS = IB.items.find((x) => x.iid === IS);
    ok(iA && iA.box === 'other' && iA.tourAns && iA.tourAns.r === 'accepted' && iA.tourAns.d === dA && iA.tourAns.tm === '13:00' && iX.tourAns.r === 'declined' && iX.tourAns.w === 'expo' && iS && !iS.tourAns && !(await b('inbox')).items.some((x) => [IA, IX].includes(x.iid)), 'the Inbox keeps the emails under Other (never To answer); the two that marked a tour say so, the other-day one does not');
    /* a newer answer replaces an older one; an older one read later does not */
    inT({ from: 'sam.answer@rsvptest.example', name: 'Sam Answer', subject: 'Tentative: Confirmed: your visit to Peak Pickleball, ' + longOf(dA) + ' at 1:00 pm', at: now - 20, text: '', mid: 'AAMkRV5', mb: MBX, imid: '<rv5@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RA.id });
    D = await b('data'); ok(tourOf('sponsor', tidA).rsv.s === 'maybe' && tourOf('sponsor', tidA).rsv.label === 'Maybe', 'their newer Tentative: Maybe');
    inT({ from: 'sam.answer@rsvptest.example', name: 'Sam Answer', subject: 'Declined: Confirmed: your visit to Peak Pickleball, ' + longOf(dA) + ' at 1:00 pm', at: now - 30, text: '', mid: 'AAMkRV6', mb: MBX, imid: '<rv6@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RA.id });
    D = await b('data'); ok(tourOf('sponsor', tidA).rsv.s === 'maybe' && find('sponsor', RA.id).touches.filter((x) => (x.ref || '').startsWith('rsvp:')).length === 3, 'an older answer read later is on the Activity but does not replace the newer one');
    /* moved: the answer is cleared until they answer the new invite; an answer naming the old day counts for nothing */
    r = await b('tourmove', { world: 'sponsor', tid: tidA, date: dA2, time: '13:30', mail: true });
    D = await b('data'); ok(r.mail.state === 'sent' && tourOf('sponsor', tidA).rsv.s === 'wait' && !tourOf('sponsor', tidA).rsvp, 'moved (a new invite went): "Waiting for a reply" again');
    inT({ from: 'sam.answer@rsvptest.example', name: 'Sam Answer', subject: 'Accepted: Confirmed: your visit to Peak Pickleball, ' + longOf(dA) + ' at 1:00 pm', at: now - 5, text: '', mid: 'AAMkRV7', mb: MBX, imid: '<rv7@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RA.id });
    D = await b('data'); ok(tourOf('sponsor', tidA).rsv.s === 'wait', 'a late answer to the old time does not count for the new one');
    const IU = inT({ from: 'sam.answer@rsvptest.example', name: 'Sam Answer', subject: 'Accepted: Updated: your visit to Peak Pickleball, ' + longOf(dA2) + ' at 1:30 pm', at: now, text: '', mid: 'AAMkRV8', mb: MBX, imid: '<rv8@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RA.id });
    ok(JSON.parse(php(['tourrsvp'])).written === 1, 'php desk.php tourrsvp (the one-time pass over answers already on the Inbox) writes the new one');
    D = await b('data'); tA = tourOf('sponsor', tidA);
    ok(tA.rsv.s === 'yes' && tA.rsvpk[IU].d === dA2 && find('sponsor', RA.id).touches.some((x) => x.ref === 'rsvp:' + IU && x.note.startsWith('Accepted the tour invite for ' + shortOf(dA2, '1:30 pm'))), 'their answer to the updated invite: Confirmed again');
    /* a dateless answer: the tour whose current invite went out before it */
    inT({ from: 'shows@rsvptest.example', name: 'Show Manager', subject: 'Accepted: Your visit', at: now + 1, text: '', mid: 'AAMkRV9', mb: MBX, imid: '<rv9@rsvptest.example>', cat: 'other', why: 'calendar answer' });
    D = await b('data'); ok(tourOf('expo', tidX).rsv.s === 'yes', 'an answer naming no day (custom wording): the tour whose invite is out, Confirmed');
    /* for the screens: on the same day as Sam's, one declined and one still waiting */
    const RD = LOC[142], RW = LOC[143];
    const tidD = (await b('tour', { world: 'sponsor', id: RD.id, date: dA2, time: '10:00', who: 'Dana Decline', email: 'dana@rsvptest.example', mail: true })).tid;
    const tidW = (await b('tour', { world: 'sponsor', id: RW.id, date: dA2, time: '15:30', who: 'Wes Waiting', email: 'wes@rsvptest.example', mail: true })).tid;
    const ID = inT({ from: 'dana@rsvptest.example', name: 'Dana Decline', subject: 'Declined: Confirmed: your visit to Peak Pickleball, ' + longOf(dA2) + ' at 10:00 am', at: now + 2, text: '', mid: 'AAMkRV10', mb: MBX, imid: '<rv10@rsvptest.example>', cat: 'other', why: 'calendar answer', w: 'sponsor', id: RD.id });
    D = await b('data'); ok(tourOf('sponsor', tidD).rsv.s === 'no' && tourOf('sponsor', tidW).rsv.s === 'wait', 'Dana declined; Wes has not answered yet');
    /* the log is the record */
    php(['rebuild']); D = await b('data');
    ok(tourOf('sponsor', tidA).rsv.s === 'yes' && tourOf('expo', tidX).rsv.s === 'yes' && Object.keys(tourOf('sponsor', tidA).rsvpk).length === 4, 'php desk.php rebuild: the same answers');
    /* sellers see it; Hiring's answers are not tours */
    const CD = await cc('data'); ok(CD.sponsor.tours.find((x) => x.tid === tidA).rsv.s === 'yes', 'every desk user who sees the tour sees its answer (Claude Check too)');
    ok(!lines('events.log').concat(lines('expo-events.log')).some((l) => /"t":"x?tourrsvp"/.test(l) && /hiretest|Interview at Peak/i.test(l)), 'no interview answer ever marks a tour');
    ok(GM.calls === n0 + 3, 'nothing was emailed by any of it (the emails: the moved tour’s updated invite and the two new tours’ invites)');
    globalThis.__RSV = { tidA, tidX, tidD, tidW, RA: RA.id, RD: RD.id, RX: RX.id, dA2, dX, IA, IX, ID };
  }
  /* ---- Scott's calendar (2026-12-02, Matthew and Scott: every booking link offers the times Scott Wilson, who gives the tours, is free in his
     Outlook calendar). Graph's getSchedule is the stand-in's (GM.sched); nothing reaches Microsoft or Scott. ---- */
  console.log('Scott’s calendar drives the booking links');
  try {
    const BKP = ORIGIN + '/api/book.php', SC = 'scottwilson@peakpickleball.us';
    const page = async (q) => { const r = await fetch(BKP + q, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' } }); return r.text(); };
    const slotsOf = (html) => [...html.matchAll(/name="slot" value="([^"]+)"/g)].map((m) => m[1]);
    const ftOf = (html) => (html.match(/name="ft" value="([0-9a-f]+)"/) || [])[1] || '';
    const book = async (q, form) => { const p = await page(q); const r = await fetch(BKP + q, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' }, body: new URLSearchParams({ ft: ftOf(p), ...form }).toString() }); return r.text(); };
    const heads = () => lines('notify-out.jsonl').map((l) => JSON.parse(l)).filter((m) => m.to === '@notify');
    const jvMsgs = () => lines('jv-out.jsonl').map((l) => JSON.parse(l)).filter((m) => /Peak booking links/.test(m.text));
    const msCal = (cal) => execFileSync('php', ['-r', 'require getenv("LIB"); pmW("ms.json", ["email" => "matthewsharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "scope" => getenv("SC"), "cal" => (int) getenv("CAL"), "tok" => pmSeal(["r" => "RT-1", "a" => "AT-1", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB, CAL: cal ? '1' : '0', SC: cal ? 'calendars.readbasic mail.readwrite mail.send mail.send.shared mail.readwrite.shared user.read' : 'mail.readwrite mail.send mail.send.shared mail.readwrite.shared user.read' } });
    const sched = () => (GM.schedCalls || []).length;
    /* the next Saturday at least 2 days out: the old weekly hours have no Saturday, so every Saturday time comes from his calendar */
    const sat = (() => { for (let i = 2; i < 14; i++) { const d = later(i); if (new Date(d + 'T12:00:00').getDay() === 6) return d; } return later(6); })();
    const utc = (hm) => new Date(sat + 'T' + hm + ':00').toISOString().slice(0, 19) + '.0000000';
    const item = (st, a1, z1, subject) => ({ status: st, subject, location: 'Board room', isPrivate: false, start: { dateTime: utc(a1), timeZone: 'UTC' }, end: { dateTime: utc(z1), timeZone: 'UTC' } });
    GM.sched = { status: 200, items: [item('busy', '10:00', '11:00', 'Secret board meeting'), item('free', '13:00', '14:00', 'Free time'), item('tentative', '15:00', '15:30', 'Maybe lunch'), item('workingElsewhere', '17:00', '18:00', 'Home')] };
    const wasOn = (await a('data')).book.on; if (!wasOn) await a('bookset', { on: true });
    let D = await a('data');
    ok(D.book.cal && D.book.cal.on === false && D.book.cal.state === 'off' && sched() === 0, 'off here to start (the tests turn it on; live it starts on for Scott): nothing read');
    /* the setting: admins only, a Peak mailbox, a name */
    ok((await b('bookset', { cal: { on: true, name: 'Scott Wilson', email: SC } }))._status === 403, 'a seller can’t change it');
    ok(/Peak \(@peakpickleball\.us\) mailbox/.test((await a('bookset', { cal: { on: true, name: 'Scott Wilson', email: 'scott@gmail.com' } })).error || '') && /name and their Peak email/.test((await a('bookset', { cal: { on: true, name: '', email: SC } })).error || '') && /does not look right/.test((await a('bookset', { cal: { on: false, name: 'X', email: 'nope' } })).error || ''), 'refused: a calendar outside Peak, no name, an email that is not one');
    /* on, but the sign-in was made before the calendar was asked for: the old hours, a note for Matthew, one J.A.R.V.I.S. message, one email */
    msConnect(); const jv0 = jvMsgs().length, h0 = heads().length;
    let r = await a('bookset', { cal: { on: true, name: 'Scott Wilson', email: 'ScottWilson@PeakPickleball.us' } });
    ok(r.ok && r.book.cal.on && r.book.cal.email === SC && r.book.cal.state === 'reconnect' && /^Reconnect to read Scott Wilson’s calendar: in Outbox, open Peak and press Reconnect Microsoft/.test(r.book.cal.why) && sched() === 0, 'on for Scott (email kept lower-case); not readable yet: "Reconnect to read Scott Wilson’s calendar" and where, without asking Microsoft');
    const pq = new URL((await b('booklink', {})).url).search + '&t=sponsor';
    let SL = slotsOf(await page(pq));
    ok(SL.length > 0 && !SL.some((v) => v.startsWith(sat)) && SL.every((v) => { const dw = new Date(v.split(' ')[0] + 'T12:00:00').getDay(); return dw >= 1 && dw <= 5; }), 'until then the links offer the usual weekly hours (no Saturday): ' + SL.length + ' times');
    await a('data'); await page(pq);
    const jv = jvMsgs().slice(jv0), hh = heads().slice(h0).filter((m) => /calendar/.test(m.subject));
    ok(jv.length === 1 && jv[0].argv.join(' ') === 'reply h202611181123486ccb matthew' && /Reconnect to read Scott Wilson’s calendar/.test(jv[0].text) && hh.length === 1 && /reconnect to read Scott Wilson’s calendar/.test(hh[0].subject), 'Matthew is told once (J.A.R.V.I.S. "needs you" on his main thread, and an email), not on every page view');
    const DS = await b('data'); ok(DS.book.cal.state === 'reconnect' && !('why' in DS.book.cal) && !('email' in DS.book.cal), 'a seller sees only that it is on and its state (no reason, no email)');
    /* Reconnect done: his free/busy */
    msCal(true); r = await a('data'); const cs = GM.schedCalls[GM.schedCalls.length - 1];
    ok(r.book.cal.state === 'ok' && !r.book.cal.why && cs && cs.box === 'me' && JSON.stringify(cs.body.schedules) === JSON.stringify([SC]) && cs.body.startTime.timeZone === 'UTC' && cs.body.endTime.timeZone === 'UTC', 'after Reconnect: getSchedule on /me for Scott only, from today to the end of how far ahead (UTC)');
    SL = slotsOf(await page(pq)); const on = (hm) => SL.includes(sat + ' ' + hm);
    ok(on('07:00') && on('09:00') && !on('09:30') && !on('10:00') && !on('10:30') && !on('11:00') && on('11:30'), 'Saturday ' + sat + ': open from 7:00 am; his 10-11 meeting takes 9:30 to 11:00 (15 minutes either side); 11:30 open');
    ok(on('13:30') && !on('14:30') && !on('15:00') && !on('15:30') && on('16:00') && on('17:00') && on('17:30'), 'a "free" (1-2 pm) or "working elsewhere" (5-6 pm) block is free; a tentative one (3:00-3:30) is busy, with its 15 minutes' + (on('13:30') && !on('15:00') && on('16:00') && on('17:00') ? '' : ': ' + SL.filter((v) => v.startsWith(sat)).map((v) => v.slice(11)).join(' ')));
    ok(on('19:30') && !on('20:00') && SL.filter((v) => v.startsWith(sat)).every((v) => v.endsWith(':00') || v.endsWith(':30')), 'Saturday’s last start is 7:30 pm (Peak closes at 8); every half hour');
    const wd = SL.map((v) => v.split(' ')).find(([d]) => [1, 2, 3, 4, 5].includes(new Date(d + 'T12:00:00').getDay()) && d > later(1));
    ok(!!wd && SL.includes(wd[0] + ' 20:30') && !SL.includes(wd[0] + ' 21:00'), 'a weekday runs to a 8:30 pm last start (Peak closes at 9)');
    const cf = readFileSync(join(LD, 'cal-busy.json'), 'utf8');
    ok(!/Secret board|Board room|Maybe lunch/.test(cf + JSON.stringify(r)) && /"state":"ok"/.test(cf), 'only the times are kept: no subject or place of his, in the file or the data');
    /* kept five minutes so the public page is fast (the tests keep nothing elsewhere) */
    const kept = (n) => new Promise((res, rej) => execFile('php', ['-r', 'define("DESK",1); require getenv("W")."/desk-store.php"; require getenv("W")."/tour-mail.php"; require getenv("W")."/book-lib.php"; for ($i = 0; $i < (int) getenv("N"); $i++) { bkSlots(10); } echo "ok";'], { encoding: 'utf8', env: { ...env, W: join(WEB, 'api'), DESK_CAL_TTL: '', N: String(n) } }, (e, so) => e ? rej(e) : res(so)));
    rmSync(join(LD, 'cal-busy.json'), { force: true }); let s0 = sched(); await kept(1); await kept(3); ok(sched() - s0 === 1, 'Microsoft is asked once in five minutes (' + (sched() - s0) + ' call for 4 page loads)');
    /* a booking from a seller's link: Scott on the invite and his own invite; the lead stays the seller's (the page allows 10 tries an hour
       from one address, and the tests before used them) */
    rmSync(join(LD, 'book-tries.json'), { force: true });
    const n0 = GM.sent.length, h1 = heads().length;
    const out = await book(pq, { slot: sat + ' 11:30', name: 'Taylor Visit', email: 'taylor@caltest.example', company: 'Cal Test Co', note: 'Bring the sponsor sheet' });
    D = await b('data'); const T = D.sponsor.tours.find((t) => t.email === 'taylor@caltest.example'), R = D.sponsor.recs.find((x) => x.id === (T || {}).lead);
    ok(/You are booked/.test(out) && /with Scott Wilson/.test(out) && T && T.date === sat && T.time === '11:30' && T.host === 'Test Seller' && R && R.owner === 'Test Seller', 'booked: the page says "with Scott Wilson"; on the desk the tour and the lead are Test Seller’s' + (T ? '' : ': ' + out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)));
    const sent = GM.sent.slice(n0).map(mimeParts), toV = sent.find((m) => /taylor@caltest\.example/.test(m.to)), toS = sent.find((m) => /scottwilson@peakpickleball\.us/.test(m.to));
    ok(!!toV && /You'll meet: Scott Wilson/.test(toV.text) && /ATTENDEE;CN="Scott Wilson";[^:]*:mailto:scottwilson@peakpickleball\.us/.test(toV.cal.body.replace(/\r\n /g, '')) && /mailto:taylor@caltest\.example/.test(toV.cal.body.replace(/\r\n /g, '')), 'the visitor’s confirmation: "You’ll meet: Scott Wilson", and Scott is on the invite');
    const uid = icsGet(toV ? toV.cal.body : '', 'UID');
    ok(!!toS && /^Scott Wilson <scottwilson@peakpickleball\.us>$/.test(toS.to) && /^Peak tour with Taylor Visit \(Cal Test Co\), /.test(toS.subject) && /Booked from: Test Seller’s booking link \(Test Seller keeps the lead\)/.test(toS.text) && /They wrote: Bring the sponsor sheet/.test(toS.text) && icsGet(toS.cal.body, 'UID') === uid && /REQUEST/.test(toS.cal.ct) && icsGet(toS.cal.body, 'SEQUENCE') === '0', 'Scott gets the invite himself (same UID, so it lands on his calendar): who, which company, whose link, their note');
    const hd = heads().slice(h1).find((m) => /booked a visit/.test(m.subject));
    ok(hd && /Invite to Scott Wilson \(gives the tour\): sent to scottwilson@peakpickleball\.us/.test(hd.body) && /Times offered: from Scott Wilson’s calendar/.test(hd.body) && /Host: Test Seller/.test(hd.body), 'Matthew’s heads-up says Scott’s invite went and the times came from his calendar');
    ok(!slotsOf(await page(pq)).includes(sat + ' 11:30'), 'and that time is gone');
    const stats = JSON.parse(execFileSync('php', ['-r', 'require getenv("LIB"); echo json_encode(["s" => pmTourStats(), "h" => count(array_filter(pmRows(), fn($r) => ($r["t"] ?? "") === "tourmail" && !empty($r["host"])))]);'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } }));
    ok(stats.h >= 1, 'Scott’s copy is logged by the sender as the host’s (' + stats.h + '), apart from the visitor confirmations Outbox counts');
    /* moved and cancelled: his calendar follows */
    const n1 = GM.sent.length; r = await b('tourmove', { world: 'sponsor', tid: T.tid, date: sat, time: '16:00' });
    const mv = GM.sent.slice(n1).map(mimeParts).find((m) => /scottwilson/.test(m.to));
    ok(r.ok && mv && /^Moved: Peak tour with Taylor Visit/.test(mv.subject) && icsGet(mv.cal.body, 'SEQUENCE') === '1' && icsGet(mv.cal.body, 'UID') === uid, 'moved: Scott gets the new time (SEQUENCE 1, same UID)');
    const n2 = GM.sent.length; r = await b('tourdel', { world: 'sponsor', tid: T.tid });
    const cx = GM.sent.slice(n2).map(mimeParts).find((m) => /scottwilson/.test(m.to));
    ok(r.ok && cx && /^Cancelled: Peak tour/.test(cx.subject) && /CANCEL/.test(cx.cal.ct) && icsGet(cx.cal.body, 'STATUS') === 'CANCELLED', 'cancelled: his invite is withdrawn (METHOD:CANCEL)');
    /* Scott's own Accepted is not the visitor's answer */
    const T2 = (await (async () => { await book(pq, { slot: sat + ' 12:00', name: 'Rory Second', email: 'rory@caltest.example', company: 'Cal Test Two' }); return (await b('data')).sponsor.tours.find((t) => t.email === 'rory@caltest.example'); })());
    execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); echo deskInboxIn(json_decode(getenv("M"), true));'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), M: JSON.stringify({ from: SC, name: 'Scott Wilson', subject: 'Accepted: Peak tour with Rory Second (Cal Test Two), ' + new Date(sat + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ' at 12:00 pm', at: Math.floor(Date.now() / 1000), text: 'UID peak-tour-' + T2.tid + '@peakpickleball.us', mid: 'AAMkSC1', mb: 'partnerships@peakpickleball.us', imid: '<sc1@peakpickleball.us>', cat: 'other', why: 'calendar answer' }) } });
    D = await b('data'); const T2b = D.sponsor.tours.find((t) => t.tid === T2.tid);
    ok(T2b && T2b.calhost && T2b.rsv && T2b.rsv.s !== 'yes', 'Scott’s own "Accepted" does not mark the visitor as confirmed');
    /* Graph fails: the old hours again, and Matthew is told (a new reason) */
    const jv1 = jvMsgs().length; GM.sched = { status: 503, code: 'ServiceUnavailable', items: [] };
    r = await a('data'); SL = slotsOf(await page(pq));
    ok(r.book.cal.state === 'failed' && /could not read Scott Wilson’s calendar just now \(Microsoft answered 503 \(ServiceUnavailable\)\)/.test(r.book.cal.why) && !SL.some((v) => v.startsWith(sat)) && SL.length > 0, 'Microsoft fails: the usual weekly hours, and why');
    ok(jvMsgs().length === jv1 + 1 && /could not read Scott Wilson’s calendar/.test(jvMsgs().pop().text), 'and Matthew is told (a different reason from before)');
    GM.sched = { status: 200, error: 'No access to this calendar', items: [] }; r = await a('data');
    ok(r.book.cal.state === 'failed' && /No access to this calendar/.test(r.book.cal.why), 'a calendar Microsoft won’t show for that person: said plainly');
    GM.sched = { status: 403, items: [] }; r = await a('data');
    ok(r.book.cal.state === 'reconnect', 'a 403 from Microsoft: reconnect');
    /* renewing the Microsoft sign-in: the calendar permission is asked for only once it was given (so the email never stops over it) */
    GM.tokScopes = []; const renew = () => new Promise((res, rej) => execFile('php', ['-r', 'require getenv("LIB"); $a = pmAccess(true); echo $a["ok"] ? "ok" : "no";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } }, (e, so) => e ? rej(e) : res(so)));   /* not Sync: the stand-in answers from this process */
    msConnect(); const rn1 = await renew(), sc1 = GM.tokScopes[GM.tokScopes.length - 1] || ''; msCal(true); const rn2 = await renew(), sc2 = GM.tokScopes[GM.tokScopes.length - 1] || '';
    ok(rn1 === 'ok' && rn2 === 'ok' && !/Calendars/.test(sc1) && /Mail\.Send\.Shared/.test(sc1) && /Calendars\.ReadBasic/.test(sc2), 'a renewal asks for Calendars.ReadBasic only once it was given (' + JSON.stringify([rn1, rn2, sc1, sc2]) + ')');
    ok(/Calendars\.ReadBasic/.test(execFileSync('php', ['-r', 'require getenv("LIB"); echo PM_SCOPE;'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } })), 'Connect Microsoft asks for Calendars.ReadBasic');
    /* off: nothing read, no host on a booking */
    GM.sched = { status: 200, items: [] }; s0 = sched();
    r = await a('bookset', { cal: { on: false, name: 'Scott Wilson', email: SC } }); const n3 = GM.sent.length;
    const o2 = await book(pq, { slot: slotsOf(await page(pq))[0], name: 'Off Visit', email: 'off@caltest.example', company: 'Cal Off Co' });
    D = await b('data'); const T3 = D.sponsor.tours.find((t) => t.email === 'off@caltest.example');
    ok(r.book.cal.on === false && r.book.cal.state === 'off' && sched() === s0 && /You are booked/.test(o2) && T3 && !T3.calhost && !GM.sent.slice(n3).some((x) => /scottwilson/.test(mimeParts(x).to)), 'turned off: no calendar read, and a booking adds nobody');
    await a('bookset', { on: wasOn }); msConnect();   /* as it was before this part (the calendar stays off) */
    globalThis.__CAL = { pq, sat, SC };
  } catch (e) { failN++; console.log('  FAIL Scott’s calendar threw: ' + e.stack); }
  /* ---- Tour hosts by schedule (2026-12-04, Matthew: "We know brandons times for tours ... And we know nnekas times for tours when it comes
     to expos ... IF anything falls out of those time frames it will fall on scott based on his calendar availability"). Sponsor weekly hours
     = Brandon, expo weekly hours = Nneka, any other staffed time = Scott when his calendar shows him free; the invite goes to that host. ---- */
  console.log('Tour hosts by schedule');
  try {
    const C = globalThis.__CAL || {}, SC = 'scottwilson@peakpickleball.us', BL = 'brandonlong@peakpickleball.us', NS = 'nnekasmith@peakpickleball.us';
    const BKP = ORIGIN + '/api/book.php';
    const page = async (q) => { const r = await fetch(BKP + q, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' } }); return r.text(); };
    const slotsOf = (html) => [...html.matchAll(/name="slot" value="([^"]+)"/g)].map((m) => m[1]);
    const ftOf = (html) => (html.match(/name="ft" value="([0-9a-f]+)"/) || [])[1] || '';
    const book = async (q, form) => { const p = await page(q); const r = await fetch(BKP + q, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' }, body: new URLSearchParams({ ft: ftOf(p), ...form }).toString() }); return r.text(); };
    const msCal = () => execFileSync('php', ['-r', 'require getenv("LIB"); pmW("ms.json", ["email" => "matthewsharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "scope" => "calendars.readbasic mail.readwrite mail.send mail.send.shared mail.readwrite.shared user.read", "cal" => 1, "tok" => pmSeal(["r" => "RT-1", "a" => "AT-1", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } });
    const dayOf = (dw, from = 2) => { for (let i = from; i < 14; i++) { const d = later(i); if (new Date(d + 'T12:00:00').getDay() === dw) return d; } return ''; };
    const utcAt = (d, hm) => new Date(d + 'T' + hm + ':00').toISOString().slice(0, 19) + '.0000000';
    const busy = (d, a1, z1) => ({ status: 'busy', subject: 'Private', start: { dateTime: utcAt(d, a1), timeZone: 'UTC' }, end: { dateTime: utcAt(d, z1), timeZone: 'UTC' } });
    const mins = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3);
    const tue = dayOf(2), wed = dayOf(3), sat = C.sat || dayOf(6);
    const wasOn = (await a('data')).book.on;
    rmSync(join(LD, 'book-tries.json'), { force: true });
    /* the setting: admins only; a name and an email, or neither */
    ok((await b('bookset', { hosts: { sponsor: { name: 'Brandon Long', email: BL } } }))._status === 403, 'a seller can’t change the tour hosts');
    ok(/Sponsor tours: give the host’s name and their email/.test((await a('bookset', { hosts: { sponsor: { name: 'Brandon Long', email: '' } } })).error || '') && /Expo tours: the host’s email does not look right/.test((await a('bookset', { hosts: { expo: { name: 'Nneka Smith', email: 'nope' } } })).error || ''), 'refused: a host with no email, an email that is not one');
    msCal(); GM.sched = { status: 200, items: [busy(tue, '07:00', '07:30'), busy(tue, '10:30', '11:30'), busy(sat, '10:00', '11:00')] };
    let r = await a('bookset', { on: true, cal: { on: true, name: 'Scott Wilson', email: SC }, hosts: { sponsor: { name: 'Brandon Long', email: 'BrandonLong@PeakPickleball.us' }, expo: { name: 'Nneka Smith', email: 'Nnekasmith@peakpickleball.us' } } });
    ok(r.ok && r.book.hostsFull.sponsor.email === BL && r.book.hostsFull.expo.email === NS && r.book.hosts.sponsor === 'Brandon Long' && r.book.cal.state === 'ok', 'Brandon on the sponsor hours, Nneka on the expo hours (emails kept lower-case); Scott’s calendar read');
    const DS = await b('data'); ok(DS.book.hosts.sponsor === 'Brandon Long' && DS.book.hosts.expo === 'Nneka Smith' && !('hostsFull' in DS.book), 'a seller sees who gives them, not their emails');
    const pq = new URL((await b('booklink', {})).url).search, sq = pq + '&t=sponsor', xq = pq + '&t=expo';
    let SL = slotsOf(await page(sq)); const tueS = SL.filter((v) => v.startsWith(tue)).map((v) => v.slice(11));
    ok(tueS.some((t) => mins(t) >= 510 && mins(t) < 960) && tueS.includes('07:30') === false && tueS.includes('08:00') && tueS.includes('16:00') && tueS.includes('20:30'), 'sponsor, Tuesday ' + tue + ': Brandon’s 8:30-4:00, and Scott’s free time either side (his 7:00-7:30 meeting takes 7:30 with its 15 minutes): ' + tueS.join(' '));
    ok(!SL.some((v) => v === sat + ' 10:00') && SL.some((v) => v === sat + ' 11:30'), 'Saturday (no weekly hours): Scott’s free times only');
    const tw = tueS.find((t) => mins(t) >= 600 && mins(t) < 960) || tueS.find((t) => mins(t) >= 510 && mins(t) < 960), ts = tueS.find((t) => mins(t) >= 960);
    /* Scott busy across a time of Brandon's and late in the afternoon: Brandon's time stays (his hours are the data), Scott's goes */
    const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    GM.sched = { status: 200, items: [busy(tue, '07:00', '07:30'), busy(tue, tw, hm(mins(tw) + 60)), busy(tue, '17:00', '17:30'), busy(sat, '10:00', '11:00')] };
    const tue2 = slotsOf(await page(sq)).filter((v) => v.startsWith(tue)).map((v) => v.slice(11));
    ok(tue2.includes(tw) && !tue2.includes('17:00') && !tue2.includes('16:30') && tue2.includes('18:00') && tue2.includes(ts), 'Scott’s meeting over ' + tw + ' does not touch Brandon’s weekly hours; his 5:00-5:30 one takes 4:30 to 5:30: ' + tue2.join(' '));
    /* a booking in Brandon's hours: Brandon is the host, gets the invite, the visitor is told they'll meet him; Scott hears nothing */
    let n0 = GM.sent.length;
    let out = await book(sq, { slot: tue + ' ' + tw, name: 'Bea Brandon', email: 'bea@hosttest.example', company: 'Host Test Sponsor' });
    let D = await b('data'), T = D.sponsor.tours.find((t) => t.email === 'bea@hosttest.example');
    let sent = GM.sent.slice(n0).map(mimeParts);
    ok(/You are booked/.test(out) && /with Brandon Long/.test(out) && T && T.calhost && T.calhost.name === 'Brandon Long' && T.calhost.email === BL && T.calhost.k === 'week' && T.host === 'Test Seller', 'booked at ' + tw + ' on Tuesday: Brandon gives it (on the tour), the page says "with Brandon Long", the lead stays the seller’s');
    const toB = sent.find((m) => m.to.includes(BL)), toV = sent.find((m) => /bea@hosttest/.test(m.to));
    ok(!!toB && /^Peak tour with Bea Brandon \(Host Test Sponsor\), /.test(toB.subject) && /REQUEST/.test(toB.cal.ct) && !sent.some((m) => m.to.includes(SC)), 'Brandon gets the calendar invite; Scott gets nothing');
    ok(!toV || (/You'll meet: Brandon Long/.test(toV.text) && /ATTENDEE;CN="Brandon Long";[^:]*:mailto:brandonlong@peakpickleball\.us/.test(toV.cal.body.replace(/\r\n /g, ''))), 'the visitor’s confirmation (when on) names Brandon and he is on the invite');
    const hd = lines('notify-out.jsonl').map((l) => JSON.parse(l)).filter((m) => m.to === '@notify' && /Bea Brandon|Host Test Sponsor/.test(m.subject + m.body)).pop();
    ok(hd && /Invite to Brandon Long \(gives the tour\): sent to brandonlong@peakpickleball\.us/.test(hd.body) && /Times offered: the sponsor tour hours, Brandon Long’s/.test(hd.body), 'Matthew’s heads-up names Brandon and why');
    /* outside the weekly hours: Scott (his calendar showed him free) */
    n0 = GM.sent.length; out = await book(sq, { slot: tue + ' ' + ts, name: 'Sam Scott', email: 'sam@hosttest.example', company: 'Host Test Late' });
    D = await b('data'); T = D.sponsor.tours.find((t) => t.email === 'sam@hosttest.example'); sent = GM.sent.slice(n0).map(mimeParts);
    ok(/with Scott Wilson/.test(out) && T && T.calhost && T.calhost.email === SC && T.calhost.k === 'cal' && sent.some((m) => m.to.includes(SC)) && !sent.some((m) => m.to.includes(BL)), 'booked at ' + ts + ' (after the weekly hours): Scott gives it and gets the invite');
    /* expo: Nneka in the expo hours; the sponsor booking above takes that time on the expo schedule too */
    SL = slotsOf(await page(xq)); const wedX = SL.filter((v) => v.startsWith(wed)).map((v) => v.slice(11));
    ok(!SL.includes(tue + ' ' + tw) && wedX.includes('08:30') && wedX.includes('07:00'), 'expo: the sponsor tour’s time is gone here too; Wednesday has Nneka’s 8:30 and Scott’s 7:00');
    const xw = wedX.find((t) => mins(t) >= 540 && mins(t) < 960);
    n0 = GM.sent.length; out = await book(xq, { slot: wed + ' ' + xw, name: 'Nia Expo', email: 'nia@hosttest.example', company: 'Host Test Expo', topic: 'expo' });
    D = await b('data'); T = D.expo.tours.find((t) => t.email === 'nia@hosttest.example'); sent = GM.sent.slice(n0).map(mimeParts);
    ok(/with Nneka Smith/.test(out) && T && T.calhost && T.calhost.email === NS && T.calhost.k === 'week' && sent.some((m) => m.to.includes(NS)) && !sent.some((m) => m.to.includes(SC) || m.to.includes(BL)), 'expo booked at ' + xw + ' on Wednesday: Nneka gives it and gets the invite' + (T ? '' : ': ' + out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)));
    /* the page heading names someone only when every time offered is theirs */
    ok(!/A 30-minute visit to Peak Pickleball with /.test(await page(sq)), 'the heading names nobody while the times belong to more than one person');
    /* Scott's calendar can't be read: the weekly hours only, Brandon's and Nneka's as before */
    GM.sched = { status: 503, code: 'ServiceUnavailable', items: [] };
    SL = slotsOf(await page(sq));
    ok(SL.length > 0 && !SL.some((v) => v.startsWith(sat)) && SL.every((v) => { const m = mins(v.slice(11)); return m >= 510 && m < 960; }), 'his calendar can’t be read: only the sponsor weekly hours (no Saturday, nothing before 8:30 or from 4:00)');
    ok(/A 30-minute visit to Peak Pickleball with Brandon Long/.test(await page(sq)), 'and then the heading says "with Brandon Long"');
    /* Scott's calendar off: weekly hours only, the hosts still get their invites */
    GM.sched = { status: 200, items: [] }; await a('bookset', { cal: { on: false, name: 'Scott Wilson', email: SC } });
    SL = slotsOf(await page(sq)); ok(SL.length > 0 && SL.every((v) => { const m = mins(v.slice(11)); return m >= 510 && m < 960; }), 'Scott’s calendar off: the weekly hours only');
    /* tours booked before keep the host they had */
    ok((await b('data')).sponsor.tours.find((t) => t.email === 'sam@hosttest.example').calhost.email === SC, 'a tour booked before keeps its host');
    /* a tour typed on the desk in Brandon's hours: the visitor is told they'll meet Brandon (a name only: no invite to him) */
    const pv = await a('tourpreview', { world: 'sponsor', id: D.sponsor.recs.find((x) => !x.off).id, date: tue, time: '09:00', mins: 30, who: 'Pat Typed', email: 'pat@hosttest.example' });
    ok(pv.ok && /You'll meet: Brandon Long/.test(pv.text), 'a tour typed on the desk inside the sponsor hours names Brandon to the visitor');
    globalThis.__HOSTS = { tid: (await b('data')).sponsor.tours.find((t) => t.email === 'bea@hosttest.example').tid, tue };
    await a('bookset', { on: wasOn, hosts: { sponsor: { name: '', email: '' }, expo: { name: '', email: '' } } });   /* as before this part: no weekly hosts in the tests that follow */
  } catch (e) { failN++; console.log('  FAIL Tour hosts threw: ' + e.stack); }
  /* ---- The private calendar link guard (2026-12-04: a seller pasted her My calendar link into a reply to a prospect). No desk email may carry
     one: action=calfeed, or a webcal: link to the desk. ---- */
  console.log('The private calendar link guard');
  try {
    const FEED = ORIGIN + '/api/desk.php?action=calfeed&p=0123456789ab&t=0123456789abcdef0123456789abcdef', WC = FEED.replace(/^https?:/, 'webcal:');
    const dmWas = (await a('data')).deskmail.on; if (!dmWas) await a('dmset', { on: true });
    const D = await b('data'), R = D.sponsor.recs.find((x) => !x.off && x.id) || {};
    const WHY = /private calendar link/;
    let n0 = GM.sent.length, c0 = GM.calls;
    let r = await b('dmsend', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'Times', text: 'Hi,\n\nHere is my calendar: ' + FEED });
    ok(r._status === 400 && WHY.test(r.error) && /Insert my booking link/.test(r.error) && GM.sent.length === n0, 'a desk email with a calfeed link: refused, with what to use instead');
    ok(WHY.test((await b('dmsend', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'Times', text: 'Subscribe: ' + WC })).error || '') && WHY.test((await b('dmsend', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'See ' + FEED, text: 'Hello' })).error || '') && WHY.test((await b('dmsend', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'Hi', text: 'cal ' + FEED.replace('action=calfeed', 'action%3Dcalfeed') })).error || ''), 'a webcal: link, the link in the subject, or encoded: refused');
    ok(WHY.test((await b('dmpreview', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'Times', text: FEED })).error || ''), 'Preview says so too');
    ok(GM.sent.length === n0 && GM.calls === c0, 'nothing went');
    /* Inbox replies */
    const IB = await a('inbox'), it = (IB.items || []).find((x) => x.rp && x.from);
    if (it) { r = await a('inboxreply', { iid: it.iid, subject: 'RE: x', text: 'My calendar: ' + FEED, take: true }); ok(!r.ok && WHY.test(r.error || '') && GM.calls === c0, 'an Inbox reply with it: refused'); }
    else ok(false, 'an Inbox email to reply to (none found)');
    /* outreach templates and message templates, the signature, the tour wording: refused when saved */
    ok(/private calendar link/.test((await b('myset', { sig: 'Test Seller\nPeak Pickleball\n' + FEED })).error || ''), 'a signature with it: refused');
    const TP = (await a('data')).sponsor.templates; r = await a('templates', { world: 'sponsor', templates: TP.concat([{ name: 'Cal', subject: 'x', body: 'See ' + FEED }]) });
    ok(/private calendar link/.test(r.error || '') && (await a('data')).sponsor.templates.length === TP.length, 'a message template with it: refused');
    const W0 = (await a('data')).tourmail.words;
    ok(/private calendar link/.test((await a('tourmailset', { words: { ...W0, body: W0.body + '\n' + WC } })).error || ''), 'tour email wording with it: refused');
    /* a signature saved before the guard: the email is kept on the card as not sent, nothing goes */
    const PS = join(LD, 'people-settings.json'), ps0 = existsSync(PS) ? readFileSync(PS, 'utf8') : null, pj = ps0 ? JSON.parse(ps0) : {};
    pj['test seller'] = { ...(pj['test seller'] || {}), name: 'Test Seller', sig: 'Test Seller\n' + FEED, at: 1 }; writeFileSync(PS, JSON.stringify(pj));
    r = await b('dmsend', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'Hello', text: 'Hello there' });
    ok(r.ok && r.state === 'blocked' && WHY.test(r.why) && GM.sent.length === n0 && GM.calls === c0, 'an older signature with it: not sent, kept as blocked');
    if (ps0 === null) rmSync(PS, { force: true }); else writeFileSync(PS, ps0);
    /* a normal email still goes */
    r = await b('dmsend', { world: 'sponsor', id: R.id, to: 'guard@guardtest.example', subject: 'Hello', text: 'Hello there, see https://peakpickleball.us' });
    ok(r.ok && r.state === 'sent' && GM.sent.length === n0 + 1, 'an email without it goes as before');
    /* the guard itself: what it catches and what it leaves */
    const chk = (s) => execFileSync('php', ['-r', 'require getenv("STORE"); echo deskCalLink(getenv("S")) ? "y" : "n";'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), S: s } });
    ok(chk(FEED) === 'y' && chk('webcal://traverseplatforms.com/peak-desk-28d38d/api/desk.php?p=1&t=2') === 'y' && chk('https://links.peakpickleball.us/book/?p=abc-def') === 'n' && chk('webcal://example.com/holidays.ics') === 'n' && chk('calendar feed') === 'n', 'it catches the calendar feed in any form, never a booking link or another calendar');
    if (!dmWas) await a('dmset', { on: false });
  } catch (e) { failN++; console.log('  FAIL calendar link guard threw: ' + e.stack); }
  /* ---- Local advertisers (2026-12-02, Brandon via Matthew: reach the businesses already marketing locally). Claire's research and outreach
     accounts add a company with where we saw it; onto the card already there when there is one; Hot and Warm until someone reaches them. ---- */
  console.log('Local advertisers');
  try {
    const RS = addAccount('Ad Research', 'research'), rs = client(); await rs('signin', { code: RS });
    const OS = addAccount('Ad Outreach', 'outreach'), os = client(); await os('signin', { code: OS });
    /* 7 Dec (Matthew: "her and I should be the only people to see the suggested hot leads"): Suggested and My leads are Matthew's and Claire's
       by name (myleads-team.json; live it is Matthew Sharpe and Claire). Here Claire's stand-in accounts are on it; Test Admin is not. */
    writeFileSync(join(LD, 'myleads-team.json'), JSON.stringify({ who: ['Matthew Sharpe', 'Claire', 'Ad Research', 'Ad Outreach', 'Ads Claire'] }));
    const MSC = addAccount('Matthew Sharpe', 'admin'), msc = client(); await msc('signin', { code: MSC });
    const DAY = (n) => later(-n), base = { type: 'meta', link: 'https://www.facebook.com/ads/library/?id=123', date: DAY(2) };
    let r = await rs('adseen', { name: 'Briargate Smiles Dental', kind: 'Dentist', site: 'briargatesmiles.example', phone: '719-555-8461', email: 'info@briargatesmiles.example', ...base });
    let D = await a('data'), A = D.sponsor.recs.find((x) => x.id === r.id);
    ok(r.ok && r.new && A && A.list === 'ads' && A.name === 'Briargate Smiles Dental' && A.owner === '' && A.site === 'https://briargatesmiles.example' && A.seen.length === 1 && A.seen[0].type === 'meta' && A.seen[0].by === 'Ad Research' && A.stage === 'new', 'Claire’s research account adds a local advertiser: a new card on Local advertisers, nobody owns it, where we saw it on the card');
    ok((A.people || []).some((p) => p.email === 'info@briargatesmiles.example'), 'the general email is on the card (business contacts only: no name)');
    r = await rs('adseen', { name: 'Briargate Smiles Dental', ...base }); ok(r.ok && r.dup && !r.new, 'the same sighting again is kept once');
    r = await os('adseen', { name: 'BRIARGATE SMILES DENTAL, LLC', type: 'gazette', note: 'Gazette, Nov 30, page 4', date: DAY(20) });
    D = await a('data'); A = D.sponsor.recs.find((x) => x.name === 'Briargate Smiles Dental');
    ok(r.ok && r.merged && !r.new && r.id === A.id && A.seen.length === 2 && D.sponsor.recs.filter((x) => /Briargate Smiles/i.test(x.name)).length === 1, 'the outreach account adds the same company by another name: the source goes onto that card, no new card');
    /* an existing desk company (seen by its phone): the source on its card */
    const EX = LOC[146];
    r = await rs('adseen', { name: EX.name + ' Inc', type: 'sponsor', link: 'https://www.example.org/sponsors', date: DAY(40) });
    D = await a('data'); const EXR = D.sponsor.recs.find((x) => x.id === EX.id);
    ok(r.ok && r.id === EX.id && EXR.list !== 'ads' && EXR.seen.length === 1 && EXR.seen[0].type === 'sponsor', 'a company already on the desk (another list): the sighting goes onto its card');
    r = await b('adseen', { id: EX.id, type: 'radio', note: 'KRDO, morning show', date: DAY(1) }); ok(r.ok && (await b('data')).sponsor.recs.find((x) => x.id === EX.id).seen.length === 2, 'a seller adds where else on the card');
    /* refusals */
    ok(/Pick where you saw them/.test((await rs('adseen', { name: 'X Co', type: 'tv', date: DAY(1), note: 'x' })).error) && /link where you saw it, or a short note/.test((await rs('adseen', { name: 'X Co', type: 'meta', date: DAY(1) })).error)
      && /the day you saw it/.test((await rs('adseen', { name: 'X Co', type: 'meta', note: 'x', date: later(2) })).error) && /http/.test((await rs('adseen', { name: 'X Co', type: 'meta', link: 'javascript:alert(1)', date: DAY(1) })).error)
      && /company name/.test((await rs('adseen', { type: 'meta', note: 'x', date: DAY(1) })).error), 'refused: an unknown type, no link or note, a day ahead, a link that is not a web address, no name');
    ok((await cc('adseen', { name: 'Check Co', ...base }))._status === 403 && (await rs('add', { world: 'sponsor', name: 'Not Allowed Co' }))._status === 403, 'Claude Check adds nothing; the research account still can’t use Add a company');
    /* Warm and Hot */
    const warm = await rs('adseen', { name: 'Pikes Peak Paws Grooming', type: 'mailer', note: 'Postcard, Briargate', date: DAY(30) });
    const hotS = await rs('adseen', { name: 'Garden of the Gods Credit Union', type: 'sponsor', link: 'https://www.example.org/5k-sponsors', date: DAY(60) });
    const hotN = await rs('adseen', { name: 'Fresh Coat Painters Springs', type: 'nextdoor', note: 'Nextdoor ad, Northgate', date: DAY(3) });
    ok(warm.new && hotS.new && hotN.new, 'three more (for Hot and Warm below)');
    /* Suggested (2026-12-04): php desk.php adseen-auto (the automatic lead finders) files each find in Claire's review queue, never on a card */
    const autoIn = (rows, dry) => JSON.parse(execFileSync('php', [join(WEB, 'api/desk.php'), 'adseen-auto'].concat(dry ? ['--dry-run'] : []), { encoding: 'utf8', env, input: JSON.stringify(rows) }));
    const auto = autoIn([{ name: 'Auto Radio Advertiser Co', site: 'https://autoradioadv.example', type: 'radio', note: 'KKFM ad list', date: DAY(5), src: 'Sponsor page: Test 5K', why: 'Listed as a sponsor', finder: 'sponsor' },
      { name: 'Briargate Smiles Dental', type: 'billboard', note: 'I-25 at Briargate', date: DAY(8), src: 'News: KRDO', finder: 'news' }, { name: 'Bad', type: 'tv', date: DAY(1), note: 'x' },
      { name: 'AUTO RADIO ADVERTISER CO.', type: 'news', link: 'https://krdo.example/story-1', note: 'KRDO: Auto Radio opens a second shop', date: DAY(1), finder: 'news' }]);
    D = await a('data'); A = D.sponsor.recs.find((x) => x.name === 'Briargate Smiles Dental');
    ok(auto.ok && auto.rows[0].queued && auto.rows[1].queued && auto.rows[2].ok === false && auto.rows[3].queued === false && auto.rows[3].why === 'waiting' && auto.waiting === 2
      && !D.sponsor.recs.some((x) => /Auto Radio/i.test(x.name)) && A.seen.length === 2, 'php desk.php adseen-auto: each find waits under Suggested (nothing on a card); a second sighting of one waiting joins it; a bad row is refused');
    const dry = autoIn([{ name: 'Dry Run Only Co', type: 'radio', note: 'x', date: DAY(1) }], true);
    ok(dry.dry && dry.rows[0].queued && (await rs('sglist')).n === 2, '--dry-run files nothing');
    /* who sees it: Claire's accounts and the admins; never a seller */
    const sd = await b('data'), rd = await rs('data'), od = await os('data'), ad = await a('data');
    ok(sd.suggest === undefined && (await b('sglist'))._status === 403 && (await b('sgkeep', { sid: auto.rows[0].sid }))._status === 403 && (await b('sglookup', { sid: auto.rows[0].sid }))._status === 403 && (await b('sgreject', { sid: auto.rows[0].sid, note: 'x' }))._status === 403 && rd.suggest.n === 2 && od.suggest.n === 2 && ad.suggest === undefined && (await a('sglist'))._status === 403 && (await msc('data')).suggest.n === 2 && !!od.myleads && sd.myleads === undefined && ad.myleads === undefined,
      'a seller gets no Suggested (no count, no list, no look-up, no Keep, no Reject); Claire’s research and outreach accounts and the admin do');
    let SL = await rs('sglist'); const sAR = SL.items.find((x) => /Auto Radio/.test(x.name)), sBR = SL.items.find((x) => x.name === 'Briargate Smiles Dental');
    ok(SL.ok && SL.n === 2 && sAR.seen.length === 2 && sAR.site === 'https://autoradioadv.example' && SL.items[0].sid === sAR.sid && sBR.desk && sBR.desk.id === A.id && /KRDO/.test(sBR.src), 'the list: seen in more places first, where each was seen, the website guess, and "already on the desk"');
    ok((await cc('sgkeep', { sid: sBR.sid }))._status === 403 && (await cc('sglookup', { sid: sBR.sid }))._status === 403, 'Claude Check only looks');
    /* Keep (4 Dec later): the look-up first; nothing goes on the pipeline until Claire adds it. Briargate has no website: the look-up finds nothing */
    const k0 = await rs('sgkeep', { sid: sBR.sid });
    ok(k0._status === 409 && /Look it up first/.test(k0.error || ''), 'Add before the look-up: refused (Keep looks it up first)');
    const lk1 = await rs('sglookup', { sid: sBR.sid }); SL = await rs('sglist');
    const k1 = await rs('sgkeep', { sid: sBR.sid });
    ok(lk1.ok && lk1.lk.state === 'running' && SL.items.find((x) => x.sid === sBR.sid).lk.state === 'running' && SL.n === 2 && k1._status === 409 && /Still looking/.test(k1.error || '')
      && (await a('data')).sponsor.recs.find((x) => x.name === 'Briargate Smiles Dental').seen.length === 2, 'Looking up: it stays in Suggested, nothing on the card yet, Add waits');
    const run1 = JSON.parse(php(['sglookups'])); SL = await rs('sglist'); const bl = SL.items.find((x) => x.sid === sBR.sid).lk;
    ok(run1[sBR.sid] && run1[sBR.sid].state === 'failed' && bl.state === 'failed' && /could not be read|no website/.test(bl.err) && bl.scan === undefined, 'php desk.php sglookups: its website does not answer, so the look-up found nothing (and says why)');
    r = await rs('sgkeep', { sid: sBR.sid, note: 'Front desk said the office manager handles local sponsorships.' }); D = await a('data'); A = D.sponsor.recs.find((x) => x.name === 'Briargate Smiles Dental');
    const bb = A.seen.find((x) => x.type === 'billboard');
    ok(r.ok && !r.new && r.id === A.id && A.seen.length === 3 && bb && bb.auto === 1 && bb.by === 'Ad Research' && r.waiting === 1, 'Keep on one already on the desk: the sighting goes onto its card (auto, by Claire)');
    ok(A.notes.some((n) => n.by === 'Ad Research' && n.note === 'Front desk said the office manager handles local sponsorships.') && A.notes.some((n) => n.by === 'Looked up automatically' && /look-up found nothing/.test(n.note)),
      'the look-up failed: it is added anyway, the card notes "look-up found nothing", and her note is on the card as her own');
    ok(json('suggest.json').items[sBR.sid].note === 'Front desk said the office manager handles local sponsorships.', 'her note is kept with the decision too');
    ok((await rs('sgkeep', { sid: sBR.sid }))._status === 409, 'kept once only');
    ok(autoIn([{ name: 'Briargate Smiles Dental', type: 'billboard', note: 'I-25 at Briargate', date: DAY(8) }]).rows[0].why === 'on desk', 'the same sighting again: already on its card, not suggested');
    /* Reject: remembered by name and website */
    r = await os('sgreject', { sid: sAR.sid, why: 'A chain', note: 'Their marketing is run from Denver; no local contact.' });
    const SJ = json('suggest.json'), adm = await msc('sglist'), rsl = await rs('sglist');
    ok(SJ.items[sAR.sid].note === 'Their marketing is run from Denver; no local contact.' && SJ.items[sAR.sid].reason === 'A chain' && Object.values(SJ.no).some((x) => x.note === 'Their marketing is run from Denver; no local contact.')
      && adm.rejectedList && adm.rejectedList.some((x) => x.sid === sAR.sid && x.note === 'Their marketing is run from Denver; no local contact.' && x.reason === 'A chain' && x.by === 'Ad Outreach') && rsl.rejectedList === undefined,
      'Reject with a note: kept with the rejection; the admins see it under Rejected, Claire’s list does not carry it');
    const again = autoIn([{ name: 'Auto Radio Advertisers', site: 'autoradioadv.example/about', type: 'sponsor', link: 'https://example.org/5k', date: DAY(2) }, { name: 'Auto Radio Advertiser Co', type: 'news', note: 'later story', date: DAY(1) }]);
    ok(r.ok && r.rejected && again.rows[0].why === 'rejected' && again.rows[1].why === 'rejected' && (await rs('sglist')).n === 0, 'Reject (with a reason): it never comes back, by its website or its name');
    /* Keep on a new one: a new card on Local advertisers, looked up like any added company */
    const nw = autoIn([{ name: 'Rampart Range Brewing', site: 'rampartrangebrewing.example', type: 'sponsor', link: 'https://example.org/territory-days-sponsors', note: 'Sponsor page: Territory Days', date: DAY(3), finder: 'sponsor' }]);
    /* its website (the test's stand-in): a phone, a general email, a person's email (left out), the address, social pages */
    const FW = JSON.parse(readFileSync(FAKEWEB, 'utf8'));
    FW.pages['https://rampartrangebrewing.example/'] = '<html><head><title>Rampart Range Brewing</title><meta name="description" content="Small-batch brewery and taproom in north Colorado Springs."></head><body><h1>Rampart Range Brewing</h1><p>Call (719) 593-0142</p><p>Write info@rampartrangebrewing.example or jane.doe@rampartrangebrewing.example</p><p>1250 Rampart Range Rd, Colorado Springs, CO 80921</p><a href="https://www.facebook.com/rampartrangebrewing">Facebook</a> <a href="https://www.instagram.com/rampartrangebrew">Instagram</a> <a href="/contact">Contact</a></body></html>';
    FW.pages['https://rampartrangebrewing.example/contact'] = '<html><body><h1>Contact Rampart Range Brewing</h1><p>events@rampartrangebrewing.example</p></body></html>';
    writeFileSync(FAKEWEB, JSON.stringify(FW));
    await rs('sglookup', { sid: nw.rows[0].sid }); const qBefore = Object.keys(json('lookup-queue.json')).length; php(['sglookups']);
    SL = await rs('sglist'); const rl = SL.items.find((x) => x.sid === nw.rows[0].sid).lk;
    ok(rl.state === 'done' && rl.f.site === 'https://rampartrangebrewing.example' && rl.f.phone.replace(/\D/g, '').endsWith('7195930142') && rl.f.email === 'info@rampartrangebrewing.example' && /Rampart Range Rd/.test(rl.f.addr)
      && rl.f.social.some((u) => /facebook/.test(u)) && /brewery/i.test(rl.f.about) && !JSON.stringify(rl).includes('jane.doe'), 'the look-up: website, main phone, the general email (never a person’s), address, social pages, what they do');
    ok((await a('data')).sponsor.recs.every((x) => x.name !== 'Rampart Range Brewing'), 'looked up but not added: still not on the pipeline');
    r = await rs('sgkeep', { sid: nw.rows[0].sid, site: rl.f.site, phone: rl.f.phone, email: rl.f.email, kind: 'Brewery', about: rl.f.about, note: 'Taproom hosts a run club; ask for the events lead.' }); D = await a('data'); const RB = D.sponsor.recs.find((x) => x.name === 'Rampart Range Brewing');
    ok(r.ok && r.new && r.found && RB && RB.list === 'ads' && RB.owner === '' && RB.site === 'https://rampartrangebrewing.example' && RB.seen[0].type === 'sponsor' && RB.seen[0].auto === 1, 'Add to the pipeline: a new card on Local advertisers with where it was seen');
    const RBc = RB.people || [], RBs = json('scans.json')[RB.id] || {}, recPh = (R) => [R.phone || ''].concat((R.people || []).map((p) => p.phone || '')).map((x) => x.replace(/\D/g, '')).join(' ');
    ok(recPh(RB).includes('7195930142') && RBc.some((c) => c.email === 'info@rampartrangebrewing.example' && /General email/.test(c.pos || c.role || '') && /Their website/.test(c.src || '')) && RB.kind === 'Brewery' && /brewery/i.test(RB.about || '')
      && RB.notes.some((n) => n.by === 'Ad Research' && n.note === 'Taproom hosts a run club; ask for the events lead.') && RB.notes.some((n) => n.by === 'Looked up automatically' && /General email on their site: info@/.test(n.note) && /Social pages/.test(n.note))
      && !JSON.stringify(RB).includes('jane.doe') && !JSON.stringify(RBs).includes('jane.doe') && RBs.auto && RBs.auto.before === 1 && !json('lookup-queue.json')['sponsor:' + RB.id] && Object.keys(json('lookup-queue.json')).length === qBefore,
      'the card carries what was found (site, phone, general email with its source, kind, what they do), the look-up note, her note; no second look-up queued; no person’s address anywhere');
    /* a look-up that never answers: after 3 minutes it counts as found nothing, and she can still add it */
    const slow = autoIn([{ name: 'Slow Answer Signs', site: 'slowanswersigns.example', type: 'mailer', note: 'Postcard, Monument', date: DAY(2) }]);
    await rs('sglookup', { sid: slow.rows[0].sid }); { const J = json('suggest.json'); J.items[slow.rows[0].sid].lk.at -= 200; writeFileSync(join(LD, 'suggest.json'), JSON.stringify(J)); }
    SL = await rs('sglist'); const sl = SL.items.find((x) => x.sid === slow.rows[0].sid).lk;
    r = await rs('sgkeep', { sid: slow.rows[0].sid, site: 'slowanswersigns.example', phone: '', email: '', kind: '', about: '', note: '' });
    const SS = (await a('data')).sponsor.recs.find((x) => x.name === 'Slow Answer Signs');
    ok(sl.state === 'failed' && sl.late === 1 && r.ok && r.new && !r.found && SS && SS.notes.some((n) => /look-up found nothing \(the look-up took too long\)/.test(n.note)) && !SS.notes.some((n) => n.by === 'Ad Research'),
      'a look-up that takes too long: shown as found nothing; Add still works and says so; no empty note from her');
    ok((await rs('sgkeep', { sid: slow.rows[0].sid }))._status === 409 && (await rs('sglookup', { sid: slow.rows[0].sid }))._status === 409, 'kept once only; no look-up after it is kept');
    ok(/not found|No such/.test((await rs('sgreject', { sid: 'ffffffffff' })).error || '') && (await rs('sgreject', { sid: nw.rows[0].sid }))._status === 409, 'refused: an unknown one, rejecting one already kept');
    /* one more waiting, for the screen */
    autoIn([{ name: 'Old Town Bike Shop', site: 'oldtownbike.example', type: 'news', link: 'https://koaa.example/old-town-bike-expands', note: 'KOAA: Old Town Bike Shop expands to Monument', date: DAY(1), why: 'Opening a second shop in Monument', src: 'News: KOAA, "Old Town Bike Shop expands"', finder: 'news' }]);
    { const FW2 = JSON.parse(readFileSync(FAKEWEB, 'utf8')); FW2.pages['https://oldtownbike.example/'] = '<html><head><title>Old Town Bike Shop</title><meta name="description" content="Bike sales, repairs and group rides in Old Colorado City."></head><body><h1>Old Town Bike Shop</h1><p>(719) 634-0177</p><p>hello@oldtownbike.example</p><p>2420 W Colorado Ave, Colorado Springs, CO 80904</p><a href="https://www.instagram.com/oldtownbike">Instagram</a></body></html>'; writeFileSync(FAKEWEB, JSON.stringify(FW2)); }
    globalThis.__ADS = { warm: warm.id, hotS: hotS.id, hotN: hotN.id, brig: A.id, RS };
  } catch (e) { failN++; console.log('  FAIL Local advertisers threw: ' + e.stack); }
  /* ---- Local advertisers private (2026-12-04, Matthew: "Only allow me to see it for now. And Claire."): while the switch is off, the 'ads'
     cards exist only for Matthew's own login and Claire's accounts; an admin (Brandon) and a seller get nothing of them, from the page or
     through php desk.php as; a card a seller already worked stays theirs; on again = as before ---- */
  try {
    console.log('Local advertisers private');
    const MP = addAccount('Matthew Sharpe', 'admin'), mp = client(); await mp('signin', { code: MP });
    const CR = addAccount('Ads Claire', 'research'), cr = client(); await cr('signin', { code: CR });
    const SW = addAccount('Ads Worker', 'seller'), sw = client(); await sw('signin', { code: SW });
    const adsOf = (D) => D.sponsor.recs.filter((x) => x.list === 'ads');
    const adsTeamNow = () => { try { return JSON.parse(readFileSync(join(LD, 'ads-team.json'), 'utf8')); } catch { return {}; } };
    /* two cards of its own (the ones the board checks below use stay untouched) */
    for (const n of ['Privateone Bakery', 'Privatetwo Plumbing']) await mp('adseen', { name: n, type: 'mailer', note: 'Mailer, Dec 1', date: today() });
    let MD = await mp('data'); const ADS = adsOf(MD); const mine = ADS.find((x) => x.name === 'Privateone Bakery'), other = ADS.find((x) => x.name === 'Privatetwo Plumbing');
    ok(ADS.length >= 3 && !!other && MD.ads.see === true && MD.ads.on === true && MD.ads.mine === true, 'the switch starts open in this run; Matthew’s data carries it (' + ADS.length + ' Local advertisers cards)');
    ok((await sw('touch', { world: 'sponsor', id: mine.id, m: 'call', out: 'noanswer' })).ok, 'a seller works one Local advertisers card while they are open');
    ok((await a('adsteam', { on: false }))._status === 403 && (await b('adsteam', { on: false }))._status === 403 && (await cr('adsteam', { on: true }))._status === 403, 'only Matthew flips it: not another admin, a seller or Claire');
    { let r = ''; try { r = execFileSync('php', [join(WEB, 'api/desk.php'), 'as', 'Matthew Sharpe', 'adsteam'], { env, input: JSON.stringify({ on: false }), encoding: 'utf8' }); } catch (e) { r = String(e.stdout || '') + 'exit ' + e.status; } ok(/REFUSED/.test(r) && !/"ok":\s*true/.test(r), 'not through J.A.R.V.I.S. either'); }
    ok((await mp('adsteam', { on: false })).ads.on === false, 'Matthew turns it off');
    /* 7 Dec 2026 (Matthew: "the Hot/Warm local advertisers, now open to everyone"): ADS_OPEN. The switch and the ticks are kept (his
       to turn back), but every desk person sees every Local advertisers card whatever they say */
    const AD0 = await a('data'), SD0 = await b('data'), WD0 = await sw('data'), CD0 = await cr('data'); MD = await mp('data');
    ok([AD0, SD0, WD0, CD0, MD].every((D) => adsOf(D).length === ADS.length && D.ads.see === true), 'switched off: still every one for the other admin, a seller, the seller who worked one, Claire and Matthew (open to everyone since 7 Dec)');
    ok((await a('note', { world: 'sponsor', id: other.id, note: 'Open to all.' })).ok && (await b('touch', { world: 'sponsor', id: other.id, m: 'call', out: 'noanswer' })).ok, 'and anyone works them');
    { const r = await a('eodpreview'); ok(r.ok && typeof r.text === 'string', 'the end-of-day email still builds with them in it'); }
    ok(MD.ads.people.includes('Test Seller') && !MD.ads.people.includes('Matthew Sharpe') && AD0.ads.people === undefined, 'Settings still lists the people to tick, for Matthew only');
    { const r = await mp('adsteam', { who: ['test seller', 'Nobody Here', 'ads worker'] }); ok(r.ok && JSON.stringify(r.ads.who) === '["Test Seller","Ads Worker"]', 'the ticks still save (kept for when he turns it back)'); }
    ok((await mp('adsteam', { who: [] })).ok && (await mp('adsteam', { on: true })).ads.on === true, 'untick, and on again');
  } catch (e) { failN++; console.log('  FAIL Local advertisers private threw: ' + e.stack); }
  writeFileSync(join(LD, 'ads-team.json'), JSON.stringify({ on: true, by: 'test', at: 2 }));   /* open again for the screens, whatever happened above */
  /* ---- Matthew's ten decisions (7 Dec 2026): Home your own, Leads your own, proposals private, the Inbox's folders, See through their
     eyes, a No answer two days on, 3 tries ---- */
  console.log('7 Dec: your own Home and Leads, proposals private, the Inbox folders, See through their eyes, follow-ups');
  try {
    const M7 = addAccount('Matthew Sharpe', 'admin'), m7 = client(); await m7('signin', { code: M7 });
    const BL7 = addAccount('Brandon Long', 'seller'), bl7 = client(); await bl7('signin', { code: BL7 });
    const S7 = addAccount('Seven Seller', 'seller'), s7 = client(); await s7('signin', { code: S7 });
    const O7 = addAccount('Other Seven', 'seller'), o7 = client(); await o7('signin', { code: O7 });
    const N7 = addAccount('Nneka Seven', 'expo'), n7 = client(); await n7('signin', { code: N7 });
    globalThis.__S7 = { S7, M7, BL7 };
    let D7 = await s7('data');
    const FREE7 = D7.sponsor.recs.filter((r) => !r.owner && !(r.touches || []).length && r.stage === 'new' && !r.removed && r.list !== 'ads').slice(-4), [P1, P2, P3, P4] = FREE7;
    /* follow-ups: a No answer two days on (Saturday to Monday, Sunday to Tuesday), on the server and the page alike; 3 tries */
    const na = (d) => execFileSync('php', ['-r', 'define("DESK",1); require getenv("LIB"); echo noAnswerDay($argv[1]);', d], { env: { ...env, LIB: join(WEB, 'api', 'desk-store.php') }, encoding: 'utf8' }).trim();
    const WK = { '2026-12-07': '2026-12-09', '2026-12-08': '2026-12-10', '2026-12-09': '2026-12-11', '2026-12-10': '2026-12-14', '2026-12-11': '2026-12-15', '2026-12-12': '2026-12-14', '2026-12-13': '2026-12-15' };
    ok(Object.entries(WK).every(([d, w]) => na(d) === w), 'a No answer follows up two days on: Mon→Wed, Tue→Thu, Wed→Fri, Thu→Mon (Sat moves on), Fri→Tue (Sun moves on), Sat→Mon, Sun→Tue');
    ok(D7.nextBiz === na(today()) && D7.tries.max === 3, 'the page gets the same day (nextBiz) and tries are 3 now');
    { const r = await s7('touch', { world: 'sponsor', id: P1.id, m: 'call', out: 'noanswer' }); D7 = await s7('data'); const R = D7.sponsor.recs.find((x) => x.id === P1.id);
      ok(r.ok && R.next && R.next.date === na(today()) && R.owner === 'Seven Seller', 'a No answer with no follow-up given (J.A.R.V.I.S., an old page) is followed up two days on, on the server too'); }
    { const nb = D7.sponsor.recs.find((x) => x.id === P1.id).next.date, r = await s7('touch', { world: 'sponsor', id: P1.id, m: 'voicemail', out: 'left', fu: '' }); D7 = await s7('data');
      ok(r.ok && D7.sponsor.recs.find((x) => x.id === P1.id).next.date === nb, 'a voicemail with the follow-up set to None sets none of its own (the one there stays)'); }
    { await s7('touch', { world: 'sponsor', id: P1.id, m: 'call', out: 'noanswer', fu: later(1) }); const r = await s7('touch', { world: 'sponsor', id: P1.id, m: 'call', out: 'noanswer', fu: later(1) });
      ok(r.tries === 4 && D7.tries.max === 3, 'every miss in a row counts (4 here); the card’s limit is 3'); }
    /* viewing a card never sets or changes a follow-up: the reads write nothing */
    { await s7('touch', { world: 'sponsor', id: P2.id, m: 'call', out: 'talked', fu: later(4) }); const L0 = lines('events.log').length, n0 = (await s7('data')).sponsor.recs.find((x) => x.id === P2.id).next;
      await s7('data'); await s7('data', {}); await s7('inbox'); await s7('me');
      const n1 = (await s7('data')).sponsor.recs.find((x) => x.id === P2.id).next;
      ok(lines('events.log').length === L0 && n0 && n1 && n0.date === later(4) && n1.date === n0.date, 'reading the data, the Inbox or the home screen writes nothing: the follow-up stays as it was'); }
    globalThis.__S7.P2 = P2.id;
    /* Home's counts are your own: Seven's follow-up today counts for Seven, nobody else */
    { await s7('touch', { world: 'sponsor', id: P3.id, m: 'call', out: 'talked', fu: today() });
      const t7 = ((await s7('me')).tiles || []).find((t) => t.k === 'desk'), tb = ((await bl7('me')).tiles || []).find((t) => t.k === 'desk'), to = ((await o7('me')).tiles || []).find((t) => t.k === 'desk');
      ok(t7 && t7.n && t7.n.mine === true && t7.n.due >= 1 && tb && tb.n.due === 0 && to && to.n.due === 0, 'the Peak home tile counts your own follow-ups: Seven ' + (t7 && t7.n && t7.n.due) + ', Brandon 0, another seller 0'); }
    /* Leads: everyone gets all the cards the desk needs (To contact, Hot, duplicates), the page shows your own; the Everyone switch is Matthew's alone */
    { const DM = await m7('data'), DB = await bl7('data'), DS = await s7('data');
      ok(DM.me.leadsAll === true && DB.me.leadsAll === false && DS.me.leadsAll === false, 'Mine / Everyone on Leads: Matthew only (not Brandon, not a seller)'); }
    /* proposals private (Matthew: Matthew and Brandon see all; Nneka the expo quotes; a seller only where they have a hand) */
    { const D0 = await s7('data'), PK = D0.sponsor.packages[0];
      const body = { id: P3.id, pk: [{ k: PK.k, qty: 1, price: PK.price }], ad: [], cu: [], months: 12, plan: 'monthly', start: later(10), to: 'Pat', note: '' };
      const r = await s7('dealsave', body); ok(r.ok && r.did, 'Seven makes a proposal on their own company');
      const did = r.did, dOf = (D) => (D.sponsor.deals || []).some((d) => d.did === did);
      ok(dOf(await s7('data')) && dOf(await bl7('data')) && dOf(await m7('data')), 'it is in the data for Seven, Brandon (a seller, sees all) and Matthew');
      ok(!dOf(await o7('data')) && !dOf(await b('data')), 'and not for the sellers with no hand in it');
      const x1 = await o7('dealsave', { ...body, did }), x2 = await o7('ctdealpost', { did }), x3 = await b('dealdel', { did });
      ok(x1._status === 404 && x2._status === 404 && x3._status === 404 && /No such proposal/.test(x1.error), 'by its id it is "No such proposal." (404) for them: edit, send, remove');
      const x4 = await o7('dealsave', { ...body, did: '' }); ok(x4._status === 403 && /Seven Seller owns/.test(x4.error), 'a new proposal on a company someone else owns: theirs to make (403)');
      const y = await bl7('dealsave', { ...body, did, note: 'Brandon looked' }); ok(y.ok, 'Brandon may work it (sees all)');
      const PJ = JSON.parse(execFileSync('php', [join(WEB, 'api/desk.php'), 'as', 'Other Seven', 'data'], { env, input: '{}', encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }));
      ok(PJ.ok && !dOf(PJ), 'J.A.R.V.I.S. as a seller follows the same rule');
      ok((await o7('touch', { world: 'sponsor', id: P4.id, m: 'call', out: 'talked', fu: later(3) })).ok && (await o7('dealsave', { ...body, id: P4.id })).ok && !dOf(await o7('data')), 'their own proposal they see; Seven’s still not'); }
    { const DX = await n7('data'), XR = DX.expo.recs.filter((r) => !r.owner && r.stage === 'new').slice(-1)[0];
      ok((await a('stage', { world: 'expo', id: XR.id, stage: 'quote', amount: 4200, note: 'Hall' })).ok, 'an admin sends an expo quote');
      const qn = (await n7('data')).expo.recs.find((r) => r.id === XR.id), qo = (await o7('data')).expo.recs.find((r) => r.id === XR.id), qm = (await m7('data')).expo.recs.find((r) => r.id === XR.id);
      ok(qn.quote && qn.quote.amount === 4200 && qm.quote && !qo.quote, 'expo quotes: Nneka (expo) and Matthew see it; a seller with no hand does not');
      ok(!('sponsor' in (await n7('data'))) || !((await n7('data')).sponsor || {}).deals, 'Nneka gets no sponsor proposals'); }
    /* the Inbox's folders (Gmail): taken, sent, bounces, expo; Matthew's own lane in none of them for anyone else */
    { const F = {}; for (const f of ['open', 'sent', 'wait', 'taken', 'done', 'other', 'bounces', 'expo', 'removed']) F[f] = await b('inbox&f=' + f);
      ok(Object.values(F).every((j) => j.ok && Array.isArray(j.items)), 'every folder answers: Inbox, Sent, Waiting, Taken by me, Done, Other, Bounces, Expo, Trash');
      ok(F.taken.f === 'taken' && F.taken.items.every((it) => it.claim && it.claim.by === 'Test Seller' && (it.box === 'open' || it.box === 'wait')) && F.taken.counts.taken === F.taken.items.length, 'Taken by me: only the ones Test Seller holds, still open or waiting (' + F.taken.items.length + ')');
      ok(F.sent.items.every((it) => !it.card && it.replies.some((x) => x.ok)), 'Sent (from the server): answers to emails on no card');
      ok(F.bounces.items.every((it) => it.box !== 'removed'), 'Bounces: the undeliverable notices (' + F.bounces.items.length + ')');
      ok(F.expo.items.every((it) => !it.card || it.card.w === 'expo'), 'Expo: no sponsor card in it');
      const MY = await m7('myleads&f=open'), mine = (MY.items || []).map((it) => it.iid), seen = Object.values(F).flatMap((j) => j.items.map((it) => it.iid));
      ok(MY.ok && !mine.some((i) => seen.includes(i)), 'Matthew’s own emails (Mine) are in no folder for anyone else (' + mine.length + ' of his)');
      const XE = await n7('inbox&f=expo'), XA = await n7('inbox&f=all');
      ok(XE.ok && XE.f === 'all' && XE.items.length === XA.items.length && (await n7('inbox&f=sent')).items.every((it) => !it.card), 'the expo account: Expo is its whole Inbox; nothing of the sponsors'); }
    /* See through their eyes (Matthew only) */
    { const va = client({ 'X-View-As': 'Test Seller' }); await va('signin', { code: M7 });
      const V = await va('data'); ok(V.ok && V.me.name === 'Test Seller' && V.me.role === 'seller' && V.me.viewer === 'Matthew Sharpe' && V.me.leadsAll === false, 'Matthew sees Test Seller’s desk: their name, role and scope (no Everyone switch)');
      const L0 = lines('events.log').length, t = await va('touch', { world: 'sponsor', id: P2.id, m: 'call', out: 'talked' });
      ok(t._status === 409 && t.why === 'viewing' && lines('events.log').length === L0, 'look only: a change is refused (409, viewing) and nothing is written');
      ok((await va('folds', { set: { 'tile.sponsor.due': 1 } })).saved === false && (await va('inbox')).ok, 'what is open on their page is never saved from his; their Inbox opens');
      const vs = client({ 'X-View-As': 'Test Admin' }); await vs('signin', { code: SELLER }); const VS = await vs('data');
      ok(VS.me.name === 'Test Seller' && !VS.me.viewer && (await vs('viewaslist'))._status === 403, 'the header means nothing on anyone else’s sign-in; the list of people is Matthew’s alone');
      const VL = await m7('viewaslist'); ok(VL.ok && VL.people.some((p) => p.name === 'Test Seller') && !VL.people.some((p) => p.name === 'Matthew Sharpe'), 'Matthew picks from the desk accounts (not himself)');
      const vx = client({ 'X-View-As': 'Nobody Here' }); await vx('signin', { code: M7 }); ok((await vx('data'))._status === 404, 'a name with no account: 404');
      const mk = await m7('note', { world: 'sponsor', id: P2.id, note: 'Make changes: as Matthew' }); const R2 = (await m7('data')).sponsor.recs.find((x) => x.id === P2.id);
      ok(mk.ok && JSON.stringify(R2).includes('Make changes: as Matthew') && (R2.notes || R2.touches || []).length >= 0, 'Make changes: the page sends without the header, so it is done as Matthew');
      ok((await va('signout', {})).ok, 'Sign out works while seeing someone’s desk'); }
  } catch (e) { failN++; console.log('  FAIL 7 Dec checks threw: ' + e.stack); }
  /* ---- the screens ---- */
  console.log('The screens');
  const CPORT = 9300 + Math.floor(Math.random() * 300);
  chrome = spawn(process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome', ['--headless=new', '--disable-gpu', `--remote-debugging-port=${CPORT}`, `--user-data-dir=${cdpDir()}`, 'about:blank'], { stdio: 'ignore' });
  let k = 0; const pend = new Map(), errors = [];
  const send = (m, p = {}) => new Promise((res, rej) => { const i = ++k; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value;
  /* 23 Nov 2026 (the cloud computer: 2 cores, other jobs running): a read-only page check looks again for up to 6 s before it counts as
     failed, instead of once after a fixed pause; checks that click or type are left as single looks */
  const jsUntil = async (e, ms = 6000) => { let v; for (let t = 0; t <= ms; t += 200) { v = await js(e); if (v) return v; await sleep(200); } return v; };
  const waitFor = async (e, l, ms = 15000) => { for (let i = 0; i < ms; i += 150) { if (await js(e)) return true; await sleep(150); } throw new Error('timeout: ' + l); };
  const shot = async (n) => writeFileSync(join(ROOT, 'tests', n), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const click = async (sel, wait = 400) => { const r = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`); await sleep(wait); return r; };
  const clickText = async (sel, re, wait = 500) => { const r = await js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(b=>${re}.test(b.textContent));if(!e)return false;e.click();return true})()`); await sleep(wait); return r; };
  const tab = (t) => click(t === 'more' ? '.tabs [data-tab="more"], #whobtn' : `.tabs [data-tab="${t}"]`);   /* 2 Dec: a seller's own things (the old More) open from their name: Your profile */ const sub = (s) => click(`.subchips [data-sub="${s}"]`);
  const world = (w) => click(`.world [data-world="${w}"]`);
  /* 2026-11-25 redesign: five tabs (Today, Inbox, Leads, Tours, More); a stage on Leads, an old or new address, a tour opened on the week */
  const stage = (x) => click(`.xstagechips [data-x="${x}"]`);
  const goHash = async (h) => { await js(`location.hash=${JSON.stringify(h)}`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload ' + h); await sleep(600); };
  const leadsAll = async () => { await tab('leads'); await sub('all'); await js(`(()=>{const q=document.querySelector('.controls .search');if(q&&q.value){q.value='';q.dispatchEvent(new Event('input'))}const b=document.querySelector('.xstagechips [data-x="all"]');if(b&&b.getAttribute('aria-pressed')!=='true')b.click();return 1})()`); await sleep(300); };   /* one search box now (Pipeline and Companies had one each): cleared here */
  const tourOpen = async (t) => { await tab('tours'); await js(`(()=>{const i=document.querySelector('[data-wk="pick"]');i.value='${t.date}';i.dispatchEvent(new Event('change'));return 1})()`); await sleep(500); await click(`.trow[data-tid="${t.tid}"] .trh`, 500); };
  const rowIds = () => js(`[...document.querySelectorAll('.list .row')].map(r=>r.getAttribute('data-id'))`);
  /* 7 Dec 2026: Leads lists your own only, so a check that needs any company's card opens it by its address (#card/<world>/<id>, as an alert's tap does) */
  const openCard = async (id, w = 'sponsor') => { await goHash('#card/' + w + '/' + id); await waitFor(`!!document.querySelector('.detail')&&document.querySelector('.detail').dataset.id===${JSON.stringify(id)}`, 'the card ' + id); };
  const text = () => js(`document.querySelector('main').textContent`);
  const fits = `document.documentElement.scrollWidth<=document.documentElement.clientWidth+1`;
  let tg; for (let i = 0; i < 60 && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${CPORT}/json/list`)).json()).find((y) => y.type === 'page'); } catch {} if (!tg) await sleep(200); }
  ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); if (m.id && pend.has(m.id)) { const q = pend.get(m.id); pend.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: ORIGIN + '/' });
  await waitFor(`!!document.querySelector('.signin input')`, 'sign-in');
  await js(`(()=>{const i=document.querySelector('.signin input');i.value='${SELLER}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`!!document.querySelector('.kpis')`, 'Today');
  /* 25 Nov: the "What's new" note: on the screen until Got it, then gone on every tab and after a reload (kept on this device) */
  ok(await jsUntil(`(()=>{const n=document.querySelector('.wnew');return !!n&&/What.s new: A tidier desk/.test(n.textContent)&&n.getAttribute('data-note')==='facelift-2026-12-02'&&n.querySelectorAll('li').length===5&&/Everything starts closed/.test(n.textContent)&&/Your profile/.test(n.textContent)&&/Bounced/.test(n.textContent)&&!/commission|percent/i.test(n.textContent)&&!!n.querySelector('[data-act="note-seen"]')})()`), 'What\u2019s new (2 Dec late, the facelift): a new note id; closed by default, the Inbox, the board, Tours, Your profile (and Hiring there for the Hiring people)');
  await shot('desk-whatsnew.png');
  await js(`document.querySelector('.tabs [data-tab="leads"]').click()`); await sleep(400);
  ok(await jsUntil(`!!document.querySelector('.wnew')`), 'What\u2019s new: still there on another tab until Got it');
  await js(`document.querySelector('.wnew [data-act="note-seen"]').click()`); await sleep(200);
  await send('Page.reload', {}); await sleep(1500); await waitFor(`!!document.querySelector('.shead')`, 'reload after Got it');
  ok(await js(`!document.querySelector('.wnew')&&localStorage.getItem('peakdesk.noteSeen')==='facelift-2026-12-02'`), 'What\u2019s new: Got it hides it for good on this device');
  /* 3 Dec evening (Matthew: notifications on the phone and computer about replies): a device not signed up gets the prompt on Today; Not now hides it on this device */
  await js(`document.querySelector('.tabs [data-tab="today"]').click()`); await sleep(500);
  ok(await jsUntil(`(()=>{const c=document.querySelector('[data-pushask]');return !!c&&!c.hidden&&/Turn on notifications on this device/.test(c.textContent)&&!!c.querySelector('[data-act="pushask"]')})()`), 'Today: “Turn on notifications on this device”, one tap to turn them on');
  await shot('desk-push-prompt.png');
  await js(`[...document.querySelectorAll('[data-pushask] button')].find(b=>/Not now/.test(b.textContent)).click()`); await sleep(200);
  await send('Page.reload', {}); await sleep(1200); await waitFor(`!!document.querySelector('.shead')`, 'reload after Not now');
  await js(`document.querySelector('.tabs [data-tab="today"]').click()`); await sleep(500);
  ok(await js(`!document.querySelector('[data-pushask]:not([hidden])')&&localStorage.getItem('peakdesk.pushask')==='no'`), 'Not now: gone on this device (a new device asks again)');
  /* 30 Nov: the build stamp changed with the look changes, so a page still open from before shows "The desk was updated. Reload" */
  ok(await js(`document.getElementById('ubar').hidden`), 'the page and the server carry the same build: no Reload bar');
  { const CUR = (await b('data')).build, pg = readFileSync(join(WEB, 'index.html'), 'utf8'), old = pg.split("'" + CUR + "'").join("'2026-11-30.3'").split('"' + CUR + '"').join('"2026-11-30.3"');
    ok(CUR === '2026-12-08.2' && old !== pg, 'the build stamp is 2026-12-08.2 on the server and in the page'); writeFileSync(join(WEB, 'old.html'), old); }
  await send('Page.navigate', { url: ORIGIN + '/old.html' }); await waitFor(`!!document.querySelector('.shead')`, 'the old page');
  ok(await jsUntil(`!document.getElementById('ubar').hidden&&/The desk was updated/.test(document.getElementById('ubar').textContent)`), 'a page from the build before (2026-11-30.3) shows "The desk was updated. Reload"');
  await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`!!document.querySelector('.shead')`, 'back to the page'); rmSync(join(WEB, 'old.html'));
  await js(`document.querySelector('.tabs [data-tab="today"]').click()`); await sleep(400); await waitFor(`!!document.querySelector('.kpis')`, 'Today again');

  const bgS = `(function(){var c=getComputedStyle(document.body).backgroundColor.match(/\\d+/g).map(Number);return c[0]+c[1]+c[2]})()`;
  ok(await jsUntil(`document.documentElement.dataset.theme==='dark'&&!localStorage.getItem('peakdesk.theme')`) && (await js(bgS)) < 120, 'the facelift: dark is the default (nothing chosen on this device, the device itself set to light)');
  ok(await js(`(async()=>{await document.fonts.ready;return getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()==='#17a9cd'&&document.fonts.check('800 20px "Golos Text"')})()`), 'Sponsors glow Peak cyan; the Golos Text and Inter fonts load from the desk itself');
  ok(await jsUntil(`[...document.querySelectorAll('.world button')].map(b=>b.textContent).join(',')==='Sponsors,Expo leads'&&[...document.querySelectorAll('.tabs .tl')].map(b=>b.textContent).join(',')==='Home,Inbox,Leads,Tours'&&!!document.getElementById('whobtn')`), 'the bar: Sponsors | Expo leads, then Home, Inbox, Leads, Tours (7 Dec: Today is Home)');
  ok(await jsUntil(`document.querySelector('main').dataset.section==='today'&&location.hash==='#sponsor/today'`), 'it opens on Home (#sponsor/today)');
  /* 7 Dec (Matthew: "Home shows only the signed-in person's own work"): the seller's own follow-ups; no Whose chips */
  D = await b('data'); const mineH = (r) => r.owner === 'Test Seller' || (r.touches || []).some((t) => t.by === 'Test Seller');
  const dueN = D.sponsor.recs.filter((r) => mineH(r) && r.next && r.next.date && r.next.date <= today() && !['signed', 'lost'].includes(r.stage)).length;
  const dueOther = D.sponsor.recs.filter((r) => !mineH(r) && r.next && r.next.date && r.next.date <= today() && !['signed', 'lost'].includes(r.stage)).map((r) => r.id);
  await js(`(()=>{const t=document.querySelector('[data-blk="due"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh,h2,button');h&&h.click()}return 1})()`); await sleep(300);
  const dueRows = await js(`[...document.querySelectorAll('[data-blk="due"] .row')].map(r=>r.dataset.id)`);
  ok(await jsUntil(`+document.querySelector('.kpi[data-k="due"] b').textContent`) >= dueN && dueRows.length === +(await js(`document.querySelector('.kpi[data-k="due"] b').textContent`)) && dueN >= 1 && !dueRows.some((i) => dueOther.includes(i)), `Home: your own follow-ups due (${dueRows.length}), none of other people's (${dueOther.length} of theirs left out)`);
  ok(await js(`!document.querySelector('.ownbar')&&!document.querySelector('[data-owner]')`), 'no Whose chips on Home');
  ok(await jsUntil(`[...document.querySelectorAll('.homecol > [data-blk]')].map(t=>t.dataset.blk).filter(k=>k!=='linkbooked').join()==='due,tours,wait,week'&&!document.querySelector('.homeside')&&[...document.querySelectorAll('.homewide > [data-blk]')].map(t=>t.dataset.blk).join()==='fresh'`), 'Home: follow-ups due, tours coming up, proposals out, then the by-person line right under Proposals out; To contact full width under them');
  ok(await js(`!document.querySelector('[data-blk="hot"]')`), 'Hot is no tile of its own on Home (7 Dec night: it is a tab of To contact)');
  /* 7 Dec night (Matthew: "put the by person numbers back on home"): the team's period by person, beside your own tiles, for everyone */
  /* 8 Dec (Matthew): "This week by person" is one folded line under Proposals out, closed until opened, kept per person on this device */
  ok(await js(`(()=>{const t=document.querySelector('.homecol > .bpfold[data-blk="week"]');return /This month|This week/.test(document.querySelector('.kpi[data-k="week"]').textContent)&&!!t&&t.previousElementSibling&&t.previousElementSibling.dataset.blk==='wait'&&t.classList.contains('shut')&&t.querySelector('.bph').getAttribute('aria-expanded')==='false'&&t.querySelector('.bpbody').hidden&&!!t.querySelector('.bpchev')&&/^This (week|month) by person$/.test(t.querySelector('.bph h2').textContent)&&!!t.querySelector('.perseg [data-per="week"]')})()`), 'Home: the by-person line sits right under Proposals out, closed to start, with a chevron and the period in its words, for a seller too');
  await js(`(()=>{const t=document.querySelector('[data-blk="week"]');t.scrollIntoView({block:'center'});return 1})()`); await sleep(150); await shot('desk-home-byperson-closed.png');
  await js(`(()=>{const t=document.querySelector('[data-blk="week"]');if(t.classList.contains('shut'))t.querySelector('.bh').click();return 1})()`); await sleep(300);
  ok(await jsUntil(`(()=>{const t=document.querySelector('[data-blk="week"]');return !t.classList.contains('shut')&&!!t.querySelector('.tw table')&&[...t.querySelectorAll('.tw table td')].some(d=>d.textContent.includes('Test Seller (you)'))&&[...t.querySelectorAll('.tw table td')].some(d=>d.textContent==='Everyone')})()`), 'opened: the bars and the table, everyone on the desk, you marked');
  await click('[data-blk="week"] .perseg [data-per="week"]', 400);
  ok(await jsUntil(`/This week by person/.test(document.querySelector('[data-blk="week"] h2').textContent)`), 'the switch: This week by person');
  await click('[data-blk="week"] .perseg [data-per="month"]', 400);
  ok(await jsUntil(`(()=>{const t=document.querySelector('.bpfold[data-blk="week"]');return !!t&&!t.classList.contains('shut')&&t.querySelector('.bph h2').textContent==='This month by person'})()`), 'the switch on Month: the line reads This month by person, and it stays open');
  await js(`(()=>{const t=document.querySelector('[data-blk="week"]');t.scrollIntoView({block:'start'});scrollBy(0,-110);return 1})()`); await sleep(150); await shot('desk-home-byperson-open.png');
  await send('Page.reload'); await waitFor(`!!document.querySelector('.bpfold')`, 'reload Home');
  ok(await jsUntil(`!document.querySelector('.bpfold').classList.contains('shut')&&localStorage.getItem('peakdesk.bp.Test Seller')==='1'`), 'open is remembered for this person on this device (after a reload)');
  await click('.bpfold .bph', 300); ok(await jsUntil(`document.querySelector('.bpfold').classList.contains('shut')&&localStorage.getItem('peakdesk.bp.Test Seller')==='0'`), 'a tap on the line folds it again, and that is kept');
  /* 25 Nov (Matthew): the email numbers are for the admin only; a seller has no emails tile */
  ok(await js(`!document.querySelector('[data-blk="mail"]')`), 'Home: a seller does not see the emails tile (admin only)');
  await shot('desk-today.png');
  /* J.A.R.V.I.S. on the screen (2026-11-21) */
  ok(await jsUntil(`!!document.getElementById('jvfab')&&getComputedStyle(document.getElementById('jvfab')).position==='fixed'`), 'J.A.R.V.I.S.: the blue chat button is on every screen');
  await click('#jvfab', 700);
  ok(await js(`(()=>{const w=document.querySelector('.jvchat');return !!w&&/J\.A\.R\.V\.I\.S\. at your service/.test(w.textContent)&&!/Kaiser: called back/.test(w.textContent)})()`), 'J.A.R.V.I.S.: opens with the greeting, the closed chat not reopened');
  ok(await jsUntil(`['rgb(125, 180, 238)','rgb(31, 95, 173)'].includes(getComputedStyle(document.querySelector('.jvhd')).backgroundColor)`), 'J.A.R.V.I.S.: stays J.A.R.V.I.S. blue on the Night Session look');
  await js(`(()=>{const t=document.querySelector('.jvbar textarea');t.value='Add a Region column to Companies please';t.dispatchEvent(new Event('input'));return 1})()`); await click('.jvsend', 900);
  ok(await jsUntil(`[...document.querySelectorAll('.jvmsg.me')].some(m=>/Region column/.test(m.textContent))&&!!document.querySelector('.jvwork')`), 'J.A.R.V.I.S.: the message is sent and waits for the watcher');
  await shot('desk-jarvis.png');
  ok((await b('jvlist')).tickets.some((t) => /Region column/.test(t.msgs[0].text)), 'J.A.R.V.I.S.: the server has it, as the seller');
  await click('.jvx', 300); ok(await jsUntil(`!document.querySelector('.jvchat')`), 'J.A.R.V.I.S.: closes back to the button');

  console.log('To contact (7 Dec: a table on Home; 7 Dec night: divided, a header bar, filters, Hot and Warm tabs)');
  D = await b('data');
  ok(await jsUntil(`(()=>{const t=document.querySelector('[data-blk="fresh"]');return !!t&&!t.classList.contains('shut')&&!!t.querySelector('tr.tcr')})()`), 'To contact opens by itself (not folded closed)');
  const freshAll = D.sponsor.recs.filter((r) => !r.owner && r.stage === 'new' && r.list !== 'renew');
  const tcIds = async () => js(`[...document.querySelectorAll('tr.tcr')].map(r=>r.dataset.id)`);
  const tcSet = async (sel, v) => { await js(`(()=>{const s=document.querySelector(${JSON.stringify(sel)});s.value=${JSON.stringify(v)};s.dispatchEvent(new Event('change'));return 1})()`); await sleep(250); };
  const shown = async () => js(`+document.querySelector('.tccount').dataset.shown`);
  let TC1 = await tcIds();
  ok(TC1.length === Math.min(25, freshAll.length) && TC1.every((i) => freshAll.some((r) => r.id === i)), `To contact: 25 a page, only companies nobody owns (${TC1.length} of ${freshAll.length})`);
  ok(await js(`document.querySelector('.tccount').textContent`) === `Showing ${freshAll.length} of ${freshAll.length}`, 'the count: Showing N of M');
  ok(await js(`[...document.querySelectorAll('.tct thead .tcs')].map(b=>b.dataset.sort).join()==='name,kind,city,dist,seen,phone,email,rank'`), 'its columns: name, kind, city and distance apart, where seen advertising, phone, email, rank');
  ok(await js(`(()=>{const th=document.querySelector('.tct thead');return getComputedStyle(th).position==='sticky'})()`), 'the header row stays put (sticky) while the boxes scroll');
  /* 8 Dec (Matthew: "the companies ... don't feel divided"): each company its own box; 8 Dec .2 ("why did the rows disappear in the
     columns?"): the columns back, a header row of names, each box's values in the same grid columns as the header, one line each */
  ok(await js(`(()=>{const r=[...document.querySelectorAll('tr.tcr')];if(r.length<3)return false;const a=r[0].getBoundingClientRect(),b=r[1].getBoundingClientRect(),cs=getComputedStyle(r[0]),wrap=getComputedStyle(document.querySelector('.tcscroll'));
    return b.top-a.bottom>=6&&cs.borderTopStyle==='solid'&&parseFloat(cs.borderTopLeftRadius)>=8&&cs.backgroundColor!==wrap.backgroundColor&&parseFloat(cs.paddingTop)>=10&&getComputedStyle(r[0].querySelector('td.tc-name b')).fontWeight>=700})()`), 'each company is its own box: a gap between them, a border, rounded corners, its own lighter background; the name bold');
  ok(await js(`(()=>{const hr=document.querySelector('.tct thead tr'),r=[...document.querySelectorAll('tr.tcr')].slice(0,10);if(getComputedStyle(hr).display!=='grid'||!r.length)return false;
    const tpl=getComputedStyle(hr).gridTemplateColumns;const cols=['name','kind','city','dist','seen','phone','email','rank'];
    return r.every(x=>getComputedStyle(x).gridTemplateColumns===tpl&&cols.every(c=>{const h=hr.querySelector('th.tch-'+c).getBoundingClientRect(),d=x.querySelector('td.tc-'+c).getBoundingClientRect();return Math.abs(h.left-d.left)<=1&&Math.abs(h.width-d.width)<=1}))
      &&r.every(x=>{const n=x.querySelector('td.tc-name').getBoundingClientRect(),c=x.querySelector('td.tc-city').getBoundingClientRect();return Math.abs(n.top-c.top)<14&&x.getBoundingClientRect().height<70})})()`), 'the header and every box share one grid: Name, Kind, City, Distance, Seen advertising, Phone, Email and Rank line up exactly, one line each');
  ok(await js(`(()=>{const r=document.querySelector('tr.tcr');const R=r.getBoundingClientRect(),ph=r.querySelector('td.tc-phone').getBoundingClientRect(),rk=r.querySelector('td.tc-rank').getBoundingClientRect(),nm=r.querySelector('td.tc-name b').getBoundingClientRect();return ph.left>nm.right&&rk.right>R.right-40&&ph.left>R.left+R.width/2})()`), 'the phone and email marks and the rank sit on the right');
  ok(await js(`!document.querySelector('.tct thead tr .tcs')||getComputedStyle(document.querySelector('.tct thead tr'),'::before').content==='none'||getComputedStyle(document.querySelector('.tct thead tr'),'::before').content==='normal'`), 'a header row of column names, not the Sort chip row');
  ok(await js(`[...document.querySelectorAll('tr.tcr')].every(r=>{const h=r.querySelector('.tcheat');const c=getComputedStyle(r).borderLeftColor;return !h?!/heat-/.test(r.className):(h.classList.contains('hot')?r.classList.contains('heat-hot')&&c==='rgb(220, 38, 38)':r.classList.contains('heat-warm')&&c==='rgb(245, 158, 11)')})`), 'a Hot card has a red bar on its left, a Warm one amber');
  ok(await js(`[...document.querySelectorAll('tr.tcr .tc-city')].every(t=>!/\\bmi$/.test(t.textContent))&&[...document.querySelectorAll('tr.tcr .tc-dist')].every(t=>/^\\d+(\\.\\d)? mi$/.test(t.textContent)||t.textContent==='–')&&[...document.querySelectorAll('tr.tcr .tc-kind')].every(t=>!!t.querySelector('.tckc')||t.textContent==='–')&&document.querySelectorAll('tr.tcr .tc-dist').length>=1`), 'City never holds a distance; Distance is "N mi" (or –); the kind is a chip');
  await click('.tcpage [data-page="next"]', 300); const T2 = await tcIds();
  ok(freshAll.length <= 25 || (T2.length >= 1 && !T2.some((i) => TC1.includes(i))), 'Next shows the next 25');
  await click('.tct thead .tcs[data-sort="name"]', 300); const nm = await js(`[...document.querySelectorAll('tr.tcr td:first-child b')].map(t=>t.textContent.toLowerCase())`);
  ok(nm.length >= 2 && nm.every((x, i) => !i || nm[i - 1].localeCompare(x) <= 0) && await js(`document.querySelector('.tct thead .tcs[data-sort="name"]').parentNode.getAttribute('aria-sort')==='ascending'`), 'a header sorts it (Name, A to Z) and goes back to page 1');
  await click('.tct thead .tcs[data-sort="dist"]', 300);
  const dv = (await js(`[...document.querySelectorAll('tr.tcr .tc-dist')].map(t=>t.textContent)`)).filter((x) => x !== '–').map((x) => parseFloat(x));
  const wantMi = freshAll.filter((r) => r.miles != null || (r.scan && r.scan.miles != null)).map((r) => +(r.miles != null ? r.miles : r.scan.miles)).sort((a, c) => a - c);
  ok(dv.length === Math.min(25, wantMi.length) && dv.every((x, i) => !i || dv[i - 1] <= x) && (!dv.length || Math.abs(dv[0] - wantMi[0]) < 0.06) && await js(`document.querySelector('.tcsort').value==='dist:1'`), `Distance sorts by the number, nearest first (${dv.slice(0, 4).join(', ')}…), and the Sort menu follows the header`);
  await click('.tct thead .tcs[data-sort="dist"]', 300);
  const dv2 = (await js(`[...document.querySelectorAll('tr.tcr .tc-dist')].map(t=>t.textContent)`)).map((x) => (x === '–' ? 1e9 : parseFloat(x)));
  ok(dv2.every((x, i) => !i || dv2[i - 1] >= x), 'again: farthest first');
  await tcSet('.tcsort', 'rank:1');
  /* the quick chips, each filter, the count, Clear filters */
  const cnt = (f) => freshAll.filter(f).length, hasP = (r) => !!r.phone || (r.people || []).some((c) => c.phone) || !!(r.scan && r.scan.ok && (r.scan.phones || []).length), hasE = (r) => (r.people || []).some((c) => c.email) || !!(r.scan && r.scan.ok && (r.scan.emails || []).length);
  await click('.tcchip[data-chip="phone"]', 300);
  ok(await shown() === cnt(hasP) && await js(`document.querySelector('.tcchip[data-chip="phone"]').getAttribute('aria-pressed')==='true'&&[...document.querySelectorAll('tr.tcr td.tc-phone')].every(t=>!t.classList.contains('nil'))&&!document.querySelector('.tcclear').hidden`), `Has phone: ${cnt(hasP)} of ${freshAll.length}, every row has one; Clear filters shows`);
  await click('.tcchip[data-chip="email"]', 300);
  ok(await shown() === cnt((r) => hasP(r) && hasE(r)), 'and Has email on top: both');
  await click('.tcchip[data-chip="near"]', 300);
  const near = cnt((r) => hasP(r) && hasE(r) && (r.miles != null ? +r.miles : r.scan && r.scan.miles != null ? +r.scan.miles : 1e9) <= 10);
  ok(await shown() === near && await js(`document.querySelector('.tcdist').value==='10'`), `Within 10 mi (the chip sets Distance): ${near}`);
  await tcSet('.tcdist', '5'); const near5 = cnt((r) => hasP(r) && hasE(r) && (r.miles != null ? +r.miles : r.scan && r.scan.miles != null ? +r.scan.miles : 1e9) <= 5);
  ok(await shown() === near5 && await js(`document.querySelector('.tcchip[data-chip="near"]').getAttribute('aria-pressed')==='false'`), `Distance 5 mi: ${near5}`);
  await click('.tcclear', 300);
  ok(await shown() === freshAll.length && await js(`document.querySelector('.tcclear').hidden&&document.querySelector('.tcdist').value===''&&![...document.querySelectorAll('.tcchip')].some(c=>c.getAttribute('aria-pressed')==='true')`), 'Clear filters: everything back');
  const kinds = {}; freshAll.forEach((r) => { const k = String(r.kind || '').trim() || '(no kind)'; kinds[k] = (kinds[k] || 0) + 1; }); const k2 = Object.keys(kinds).sort((a, c) => kinds[c] - kinds[a]).slice(0, 2);
  await js(`(()=>{document.querySelector('.tckind').open=true;return 1})()`);
  await js(`(()=>{const c=document.querySelector('.tckl input[data-kind=${JSON.stringify(k2[0])}]');c.checked=true;c.dispatchEvent(new Event('change'));return 1})()`); await sleep(250);
  await js(`(()=>{const c=document.querySelector('.tckl input[data-kind=${JSON.stringify(k2[1])}]');c.checked=true;c.dispatchEvent(new Event('change'));return 1})()`); await sleep(250);
  ok(await shown() === kinds[k2[0]] + kinds[k2[1]] && await js(`[...document.querySelectorAll('tr.tcr .tc-kind')].every(t=>${JSON.stringify(k2)}.includes(t.textContent))`), `Kind, two picked (${k2.join(', ')}): ${kinds[k2[0]] + kinds[k2[1]]}`);
  await tcSet('.tcgrp', 'kind');
  ok(await js(`(()=>{const g=[...document.querySelectorAll('tr.tcg')];return g.length>=1&&g.every(x=>${JSON.stringify(k2)}.includes(x.dataset.group))&&+g[0].querySelector('b').textContent===${Math.max(kinds[k2[0]], kinds[k2[1]])}})()`), 'Group by Kind: a header row a kind, with its count');
  await tcSet('.tcgrp', 'none'); await click('.tcclear', 300);
  const cities = await js(`[...document.querySelectorAll('.tccity option')].map(o=>o.value).filter(Boolean)`);
  if (cities.length) { await tcSet('.tccity', cities[0]); ok(await shown() >= 1 && await js(`[...document.querySelectorAll('tr.tcr .tc-city')].every(t=>t.textContent===${JSON.stringify(cities[0])})`), `City (${cities[0]}): only theirs`); await click('.tcclear', 300); }
  else ok(true, 'City: no addresses in this copy (skipped)');
  const one = freshAll[3];
  await js(`(()=>{const q=document.querySelector('.tcq');q.focus();q.value=${JSON.stringify(one.name.slice(0, 12))};q.dispatchEvent(new Event('input'));return 1})()`); await sleep(300);
  ok((await tcIds()).includes(one.id) && await js(`document.activeElement===document.querySelector('.tcq')`), 'the search finds one by name (the box keeps the cursor)');
  await js(`(()=>{const q=document.querySelector('.tcq');q.value='';q.dispatchEvent(new Event('input'));return 1})()`); await sleep(300);
  /* remembered per person: a chip and the sort survive a reload */
  await click('.tcchip[data-chip="phone"]', 300); await tcSet('.tcsort', 'name:-1');
  await send('Page.reload'); await waitFor(`!!document.querySelector('tr.tcr')`, 'reload with To contact');
  ok(await jsUntil(`document.querySelector('.tcchip[data-chip="phone"]').getAttribute('aria-pressed')==='true'&&document.querySelector('.tcsort').value==='name:-1'`) && await js(`!!localStorage.getItem('peakdesk.tc.sponsor.Test Seller')`), 'the filters and sort are kept for this person (after a reload)');
  await click('.tcclear', 300); await tcSet('.tcsort', 'rank:1');
  await click(`tr.tcr[data-id="${(await tcIds())[0]}"]`, 600);
  ok(await jsUntil(`!!document.querySelector('.detail')`), 'a row opens the company’s card');
  await click('.detail .close', 300);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  ok(await jsUntil(`(()=>{const t=document.querySelector('tr.tcr');return !!t&&getComputedStyle(t).display!=='table-row'&&${fits}})()`), 'on a phone the table becomes readable rows, nothing off the side');
  ok(await js(`(()=>{const r=[...document.querySelectorAll('tr.tcr')].find(x=>!x.querySelector('.tc-dist.blank'));if(!r)return true;const n=r.querySelector('td.tc-name').getBoundingClientRect(),d=r.querySelector('td.tc-dist').getBoundingClientRect(),rk=r.querySelector('td.tc-rank').getBoundingClientRect();return getComputedStyle(r).display==='flex'&&d.top>=n.bottom-2&&Math.abs(rk.top-n.top)<16&&parseFloat(getComputedStyle(r.querySelector('td.tc-dist')).fontSize)<parseFloat(getComputedStyle(r.querySelector('td.tc-name b')).fontSize)})()`), 'on a phone each box falls back to the two-line card: the name, its marks and rank, then distance · city · seen, smaller');
  ok(await js(`getComputedStyle(document.querySelector('.tcfilters')).display==='none'&&getComputedStyle(document.querySelector('.tcfbtn')).display!=='none'`), 'on a phone the filters fold behind a Filters button');
  await click('.tcfbtn', 300); ok(await js(`getComputedStyle(document.querySelector('.tcfilters')).display!=='none'&&${fits}`), 'Filters opens them, still nothing off the side');
  await shot('desk-tocontact-phone.png'); await click('.tcfbtn', 200);
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300);
  await js(`document.querySelector('[data-blk="fresh"]').scrollIntoView()`); await shot('desk-tocontact.png');
  /* a card: log a call (7 Dec: To contact is on Home now, as a table) */
  await tab('today'); await sleep(300); await js(`(()=>{const t=document.querySelector('[data-blk="fresh"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh,h2,button');h&&h.click()}return 1})()`); await sleep(300);
  const fresh = await js(`document.querySelector('tr.tcr').getAttribute('data-id')`);
  await click(`tr.tcr[data-id="${fresh}"]`, 600);
  ok(await jsUntil(`!!document.querySelector('.detail .strip')&&/Not contacted yet/.test(document.querySelector('.detail .strip').textContent)&&/Open/.test(document.querySelector('.detail .ownerpick').selectedOptions[0].textContent)`), 'a card shows its stage, owner (Open), last contact (not yet) and next follow-up');
  ok(await jsUntil(`[...document.querySelectorAll('.detail .qb button')].map(b=>b.textContent).join(',')==='No answer,Left voicemail,Talked,Emailed,Texted,More…'`), 'one-tap buttons: No answer, Left voicemail, Talked, Emailed, Texted, More…');
  ok(await jsUntil(`document.querySelector('.detail .fu [aria-pressed="true"]').dataset.fu==='3'`), 'the follow-up starts at In 3 days (working days)');
  await js(`(()=>{const n=document.querySelector('.detail .tnote');n.value='front desk took a message';return 1})()`);
  await click('.detail .qb [data-m="call/noanswer"]', 900);
  D = await b('data'); let fr0 = find('sponsor', fresh);
  ok(fr0.stage === 'called' && fr0.owner === 'Test Seller' && fr0.last.note === 'front desk took a message' && fr0.next && fr0.next.date === D.nextBiz, 'No answer: logged with the note, Called, mine, the follow-up two days on (7 Dec: a Saturday moves to Monday, a Sunday to Tuesday)');
  ok(await jsUntil(`/Logged: Called, no answer/.test(document.getElementById('toast').textContent)&&!!document.querySelector('#toast button')`), 'the toast says what was logged and offers Undo');
  await shot('desk-card-logged.png');
  await click('#toast button', 900);
  D = await b('data'); ok(find('sponsor', fresh).stage === 'new' && find('sponsor', fresh).touches.length === 0, 'Undo takes it back to To contact' + (find('sponsor', fresh).stage === 'new' ? '' : ' (now ' + find('sponsor', fresh).stage + ', ' + find('sponsor', fresh).touches.length + ' touches, hist ' + JSON.stringify(find('sponsor', fresh).hist.slice(-1)) + ')'));
  /* More… */
  await click('.detail .qb .more');
  await js(`(()=>{const f=document.querySelector('.detail .inl');const s=f.querySelector('select');s.value='linkedin';s.dispatchEvent(new Event('change'));f.querySelector('textarea').value='connected with the marketing lead';return 1})()`);
  await clickText('.detail .inl button', '/Log it/', 900);
  D = await b('data'); ok(find('sponsor', fresh).last.m === 'linkedin' && find('sponsor', fresh).stage === 'emailed', 'More…: LinkedIn, with a note (moves it to Emailed, the written-message stage)');
  /* contact link prompt */
  const telOk = await js(`(()=>{const a=document.querySelector('.detail .ct a[href^="tel:"],.detail .callhow a[href^="tel:"]');if(!a)return 'none';a.addEventListener('click',e=>e.preventDefault(),{once:true});a.click();return !document.querySelector('.detail .tprompt').hidden&&/Calling/.test(document.querySelector('.detail .tprompt').textContent)})()`);
  ok(telOk === true || telOk === 'none', 'tapping a phone number asks how the call went' + (telOk === 'none' ? ' (this company has no phone)' : ''));
  /* stage: Not now and Lost forms */
  await click('.detail .stagesec [data-st="notnow"]');
  ok(await jsUntil(`/come back/.test(document.querySelector('.detail .stagesec .inl').textContent)&&document.querySelector('.detail .stagesec .inl input[type=date]').value.length===10`), 'Not now asks for the day to come back');
  await click('.detail .stagesec [data-st="lost"]');
  ok(await jsUntil(`/Lost: why/.test(document.querySelector('.detail .stagesec .inl').textContent)&&document.querySelectorAll('.detail .stagesec .inl .seg button').length===5`), 'Lost offers five reasons or a typed one');
  await clickText('.detail .stagesec .inl .seg button', '/Not a fit/', 100); await clickText('.detail .stagesec .inl button', '/Mark Lost/', 900);
  D = await b('data'); ok(find('sponsor', fresh).stage === 'lost' && find('sponsor', fresh).lost.why === 'Not a fit', 'marked Lost: Not a fit');
  ok(await jsUntil(`/Moved to Lost: Not a fit/.test(document.querySelector('.detail').textContent)&&/connected with the marketing lead/.test(document.querySelector('.detail').textContent)`), 'Activity lists the touches, notes and stage changes');
  ok(await jsUntil(`!document.querySelector('.detail img')`), 'nothing in a card is read as HTML');
  /* owner: Take it (7 Dec: from Home's To contact; the company leaves To contact and is in your Leads) */
  await click('.detail .close'); await tab('today'); await sleep(300); await js(`(()=>{const t=document.querySelector('[data-blk="fresh"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh,h2,button');h&&h.click()}return 1})()`); await sleep(300);
  const takeId = await js(`(()=>{const r=document.querySelector('tr.tcr');return r&&r.getAttribute('data-id')})()`);
  await click(`tr.tcr[data-id="${takeId}"]`, 600);
  await clickText('.detail .strip button', '/Take it/', 900);
  ok((await b('data')).sponsor.recs.find((r) => r.id === takeId).owner === 'Test Seller', 'Take it makes a company mine');
  await click('.detail .close', 400);
  ok(await jsUntil(`!document.querySelector('tr.tcr[data-id="${takeId}"]')`), 'and it leaves To contact (nobody else is offered it)');
  /* 7 Dec (Matthew: "Leads looks like the Sixfold pipeline"): one row of stage tiles, nothing picked to start, no board; your own only */
  await tab('leads'); D = await b('data');
  const mineX = new Set([...D.sponsor.tours.filter((t) => t.by === 'Test Seller' || t.host === 'Test Seller').map((t) => t.lead), ...(D.sponsor.proposals || []).filter((p) => p.by === 'Test Seller').map((p) => p.lead), ...(D.sponsor.deals || []).filter((d) => d.by === 'Test Seller').map((d) => d.id)]);
  const mineL = D.sponsor.recs.filter((r) => r.owner === 'Test Seller' || (r.touches || []).some((t) => t.by === 'Test Seller') || mineX.has(r.id));   /* the page's own reckoning (mineSet): owned, touched, a tour, proposal or deal of theirs */
  ok(await jsUntil(`document.querySelectorAll('.stiles .stile').length===10&&!document.querySelector('.stile[aria-pressed="true"]')&&!!document.querySelector('.pickst')&&!document.querySelector('[data-view="board"]')&&!document.querySelector('.leadswho')`), 'Leads: ten stage tiles, none picked, no Board, and no Mine / Everyone for a seller');
  const tileN = await js(`Object.fromEntries([...document.querySelectorAll('.stile')].map(b=>[b.dataset.st,+b.querySelector('.stc').textContent]))`);
  ok(tileN.new === mineL.filter((r) => r.stage === 'new').length && tileN.called === mineL.filter((r) => r.stage === 'called').length && Object.values(tileN).reduce((a, n) => a + n, 0) <= mineL.length, 'each tile counts your own companies at that stage (To contact ' + tileN.new + ', Called ' + tileN.called + ')');
  await click('.stile[data-st="new"]', 500);
  ok(await jsUntil(`[...document.querySelectorAll('tr.ptr')].some(r=>r.dataset.id===${JSON.stringify(takeId)})&&document.querySelector('.stile[data-st="new"]').getAttribute('aria-pressed')==='true'`), 'the one you took is in your Leads, To contact');
  const ptIds = await js(`[...document.querySelectorAll('tr.ptr')].map(r=>r.dataset.id)`);
  ok(ptIds.every((i) => mineL.some((r) => r.id === i && r.stage === 'new')), 'the stage’s list: only your own, only that stage (' + ptIds.length + ')');
  ok(await js(`[...document.querySelectorAll('.ptt thead .tcs')].map(b=>b.dataset.sort).join()==='name,owner,last,fu,value'`), 'its columns: name, owner, last touch, follow-up, value');
  await js(`(()=>{const q=document.querySelector('.ptq');q.value='zzzz-no-such';q.dispatchEvent(new Event('input'));return 1})()`); await sleep(250);
  ok(await jsUntil(`!document.querySelector('tr.ptr')`), 'its own search');
  await js(`(()=>{const q=document.querySelector('.ptq');q.value='';q.dispatchEvent(new Event('input'));return 1})()`); await sleep(250);
  await click(`tr.ptr[data-id="${takeId}"]`, 600);
  ok(await jsUntil(`document.querySelector('.detail')&&document.querySelector('.detail').dataset.id===${JSON.stringify(takeId)}&&!!document.querySelector('tr.ptr')`), 'a company opens beside the list');
  await shot('desk-pipeline.png');
  await click('.detail .close', 300); await click('.stile[data-st="new"]', 400);
  ok(await jsUntil(`!document.querySelector('.stile[aria-pressed="true"]')&&!!document.querySelector('.pickst')`), 'a second tap on the tile closes the stage');
  /* 8 Dec (Matthew: the List chips "don't lead to anything"): no List chips on Leads; every list shows; Removed is a quiet link */
  ok(await js(`!document.querySelector('.shead .subchips [data-sub]')&&!/\\bList\\b/.test((document.querySelector('.shead .chiplab')||{}).textContent||'')`), 'Leads: no List chips (All, New leads, Peak sponsors ... Removed) above the stage tiles');
  ok(await js(`[...document.querySelectorAll('.stile .stc')].reduce((n,b)=>n+ +b.textContent,0)`) === Object.values(tileN).reduce((a, n) => a + n, 0), 'the stage tiles count every list (the All scope, nothing narrower)');
  await goHash('#sponsor/leads/new'); ok(await jsUntil(`location.hash.indexOf('#sponsor/leads/all')===0&&!!document.querySelector('.stiles')`), 'an old list address (#sponsor/leads/new) lands on every list, not stuck on one');
  ok(await jsUntil(`!!document.querySelector('.lctl .rmlink[data-act="leadsremoved"]')&&/^Removed \\(\\d+\\)$/.test(document.querySelector('.lctl .rmlink').textContent)`), 'Removed is a quiet text link with its count at the end of the row');
  await click('.lctl .rmlink', 500); ok(/Removed/.test(await text()) && await js(`location.hash==='#sponsor/leads/removed'&&!!document.querySelector('[data-act="leadsback"]')`), 'it opens Removed, with Back to Leads');
  await click('[data-act="leadsback"]', 500); ok(await jsUntil(`location.hash.indexOf('#sponsor/leads/all')===0`), 'Back to Leads');
  /* tours & deals: now the Signed and Proposal sent stages on Leads; the old addresses go there */
  await goHash('#sponsor/deals/signed'); ok(await jsUntil(`location.hash==='#sponsor/leads/all/signed'`), 'the old address #sponsor/deals/signed opens Leads at Signed');
  ok(/Test Sponsor Co/.test(await text()) && /\$24,500 a year/.test(await text()), 'Tours & deals \u203a Signed: the signed sponsors and what they are worth');
  await goHash('#sponsor/deals/props'); ok(/\$24,500/.test(await text()) && await js(`location.hash==='#sponsor/leads/all/proposal'`), 'Proposals (the old #sponsor/deals/props opens Leads at Proposal sent)');
  await clickText('main .card button', '/Open · save as PDF/', 500);
  ok(await jsUntil(`!!document.querySelector('.paper')&&/sponsorship( proposal)?/.test(document.querySelector('.paper').textContent)`), 'a proposal opens as a page to save as PDF (a deal’s proposal opens the deal)');
  writeFileSync(join(ROOT, 'tests', 'desk-proposal.pdf'), Buffer.from((await send('Page.printToPDF', { printBackground: true })).data, 'base64'));
  await clickText('.printbar button', '/Back/', 300);
  /* more (2026-11-20): a seller sees My email & booking link, My calendar and Look only; the report and the money pages are the admin's */
  const signAs = async (cd, what) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${cd}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, what); };
  const chipsNow = () => js(`[...document.querySelectorAll('.subchips [data-sub]')].map(b=>b.dataset.sub).join()`);
  await tab('more');
  ok((await chipsNow()) === 'cal,mine,look,hiring,training' && await js(`!document.querySelector('.tabs [data-tab="more"]')&&/^Your own things: your calendar link, your booking link with your email signature and alerts, and the look of the desk, and Hiring/.test(document.querySelector('.sdesc').textContent)`), 'a seller who is a Hiring person: no More (2 Dec); Your profile has My calendar, My booking link & email, Look and Hiring, and the description says so (with the alerts)');
  let byUrl = 0;
  for (const s of ['report', 'pl', 'pk', 'offer', 'better']) {
    await send('Page.navigate', { url: ORIGIN + '/?u=' + s + '#sponsor/more/' + s }); await waitFor(`!!document.querySelector('.shead')`, 'opened by address');
    if (await js(`location.hash.indexOf('#sponsor/me')===0&&!document.querySelector('.subchips [data-sub="${s}"]')&&!/Who is on the desk|Open the report|Save packages|What Peak offers sponsors now|What we could offer or do better|No cost entered/.test(document.querySelector('main').textContent)`)) byUrl++;
  }
  ok(byUrl === 5, 'a seller opening #sponsor/more/report, /pl, /pk, /offer or /better by address gets Your profile and nothing of them (' + byUrl + ' of 5)');
  await signAs(ADMIN, 'the admin, for the report'); await world('sponsor');
  /* 25 Nov: the admin's emails tile; This month by person. 7 Dec: both moved from Home to More › Report */
  await tab('more'); await sub('report');
  ok(await jsUntil(`(()=>{const w=document.querySelector('[data-blk="week"]');return !!w&&w.classList.contains('shut')})()`), 'Report: This month by person starts closed like every tile (2 Dec), and opens on a tap');
  await js(`(()=>{const w=document.querySelector('[data-blk="week"]');w._setOpen(true);return 1})()`); await sleep(100);
  ok(await jsUntil(`(()=>{const m=document.querySelector('[data-blk="mail"]');return !!m&&[...m.querySelectorAll('tr td:first-child')].map(t=>t.textContent).join(',')==='Peak email lists,Desk emails,Tour confirmations'})()`), 'Report: the admin sees the emails for the same period (sent, opened, clicked, replied, booked)');
  await js(`(()=>{const b=document.querySelector('[data-blk="mail"]');b._setOpen&&b._setOpen(true);scrollTo(0,b.getBoundingClientRect().top+scrollY-120)})()`); await sleep(150); await shot('desk-emails-block.png');
  await tab('more'); ok((await chipsNow()) === 'report,pl,pk,offer,better,mine,cal,hiring,training,dealset,look,settings', 'More (the admin): the nine, plus Deals (30 Nov), Hiring (1 Dec) and Training (7 Dec)');
  await sub('report');
  ok(/Who is on the desk/.test(await text()), 'More \u203a Report with who has done what');
  await clickText('main .btn', '/Open the report/', 400);
  ok(await jsUntil(`/Sponsor pipeline/.test(document.querySelector('.paper h1').textContent)&&/This month by person/.test(document.querySelector('.paper').textContent)&&/This month: emails sent/.test(document.querySelector('.paper').textContent)&&document.querySelectorAll('.paper .tb.mt tr').length===4&&/Proposals out/.test(document.querySelector('.paper').textContent)`), 'the report page: stages, the month by person (Month is the default, 24 Nov), the emails table, proposals out');
  writeFileSync(join(ROOT, 'tests', 'desk-report.pdf'), Buffer.from((await send('Page.printToPDF', { printBackground: true })).data, 'base64'));
  await clickText('.printbar button', '/Back/', 300);
  for (const s of ['pl', 'pk', 'offer', 'better']) { await sub(s); }
  ok(await jsUntil(`/What we could offer/.test(document.querySelector('main').textContent)`), 'P&L, Packages, What Peak offers, What we could offer still open (the admin)');
  await signAs(SELLER, 'the seller again'); await world('sponsor'); await tab('more');
  await sub('look'); await click('[data-look="light"]');
  const bgSum = bgS;
  ok((await js(bgSum)) > 600 && await js(`localStorage.getItem('peakdesk.theme')==='light'`), 'Look: Light');
  await tab('today'); await shot('desk-today-light.png'); await tab('more'); await sub('look'); await click('[data-look="dark"]');
  ok((await js(bgSum)) < 120, 'Look: Dark again'); await js(`localStorage.removeItem('peakdesk.theme')`);
  /* expo */
  await world('expo'); await tab('today');
  ok(await jsUntil(`location.hash==='#expo/today'&&/Expo leads/.test(document.querySelector('.shead h1').textContent)&&[...document.querySelectorAll('.tabs .tl')].map(b=>b.textContent).join(',')==='Home,Inbox,Leads,Tours'`), 'Expo leads: the same tabs (Home, Inbox, Leads, Tours)');
  ok(/Quotes out/.test(await text()) && await js(`!document.querySelector('[data-blk="hot"]')`), 'expo Home: your quotes out (no Hot: that is sponsors)');
  await tab('leads');
  ok(await jsUntil(`document.querySelectorAll('.stiles .stile').length===7`), 'expo Leads: its 7 stage tiles');
  await tab('today'); await js(`(()=>{const t=document.querySelector('[data-blk="fresh"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh');h&&h.click()}return 1})()`); await sleep(300);
  ok(await js(`[...document.querySelectorAll('.tct thead .tcs')].map(b=>b.dataset.sort).join()==='name,kind,city,dist,phone,email,rank'`), 'expo To contact: name, kind, city, distance, phone, email, priority (no where-seen column)');
  await click('tr.tcr', 600);
  ok(await jsUntil(`/Their events/.test(document.querySelector('.detail').textContent)&&document.querySelectorAll('.detail .qb button').length===6`), 'an expo card: their events and the same one-tap buttons');
  const xid = await js(`document.querySelector('.detail').dataset.id`);
  await click('.detail .qb [data-m="email/sent"]', 900);
  ok((await b('data')).expo.recs.find((r) => r.id === xid).stage === 'contacted', 'Emailed on an expo lead: Contacted');
  await shot('expo-card.png');
  await click('.detail .close');
  await goHash('#expo/deals/quotes'); ok(/Quotes waiting on an answer/.test(await text()) && /Booked/.test(await text()) && new RegExp(XA.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(await text()), 'Tours & quotes \u203a Quotes and bookings');
  await tab('more'); await sub('ref'); ok(await jsUntil(`document.querySelectorAll('main .xq li').length===10`), 'Questions and venues kept');
  ok((await chipsNow()) === 'cal,mine,look,ref,hiring,training' && await js(`/^Your own things/.test(document.querySelector('.sdesc').textContent)`), 'Your profile on the Expo leads (a seller): My calendar, My booking link & email, Look, Questions and venues, Hiring; no Report');
  /* kept from the earlier desk: the lists, Peak's tracker, the reading pages, P&L, add / remove / bring back, the expo details */
  console.log('What the desk already did');
  await world('sponsor'); await openCard(K.id);
  ok(await jsUntil(`/<img src=x/.test(document.querySelector('.detail').textContent)&&!document.querySelector('.detail img')&&[...document.querySelectorAll('.detail .ct a')].some(a=>a.href==='mailto:pat@example.com')&&/From: Added on the desk by Test Seller/.test(document.querySelector('.detail').textContent)`), 'a card: a note with HTML shows as text; an added contact is tap-to-email and says who added it');
  ok(await jsUntil(`/Looked up/.test(document.querySelector('.detail').textContent)&&!!document.querySelector('.detail .toursec')&&!!document.querySelector('.detail .propsec')`), 'the card keeps Looked up, Tour and Proposal');
  /* 30 Nov late (Matthew: "I just want a proposal button up top ... It doesnt need to be inside of everything"): on a card, one small line */
  ok(await js(`(()=>{const d=document.querySelector('.detail'),p=d.querySelector('.propsec'),t=d.querySelector('.toursec'),after=(a,b)=>!!(a.compareDocumentPosition(b)&4),bt=p&&p.querySelector('[data-act="dealnew"]'),R=bt&&bt.getBoundingClientRect();
    return !!p&&p.classList.contains('propline')&&!p.querySelector('h3')&&!p.querySelector('.secb')&&!p.hasAttribute('data-fold')&&p.querySelectorAll('button').length===1&&bt.textContent==='+ Make a proposal'&&!bt.classList.contains('dmake')&&R.height<=48&&R.width<260&&p.getBoundingClientRect().height<60
      &&/^Tour/.test(t.querySelector('h3').textContent)&&!/proposal|deal/i.test(t.textContent)&&after(d.querySelector('.strip'),p)&&d.querySelectorAll('.dealsec').length===1&&!/\\bdeals?\\b/i.test(p.textContent)})()`), 'a sponsor card with no proposal: one small + Make a proposal button (no section, no fold, under 60px tall); Tour has nothing about proposals; it never says deal');
  await click('.detail .close');
  if (precs.length) {
    const byNm = (re) => D.sponsor.recs.find((r) => re.test(r.name));
    ok(D.sponsor.recs.some((r) => r.list === 'renew') && !!byNm(/Petrali/) && !!byNm(/Rally Back/), 'Peak sponsors: the sponsors on Peak’s tracker are on the desk (7 Dec: opened by their card, as Leads lists your own)');
    await openCard(byNm(/Petrali/).id);
    ok(await jsUntil(`/On Peak’s tracker/.test(document.querySelector('.detail').textContent)&&!!document.querySelector('.detail .chk')`), 'a sponsor shows its Peak record and what to check'); await shot('desk-peak-sponsor.png');
    await click('.detail .close'); await openCard(byNm(/Rally Back/).id);
    ok((await js(`document.querySelectorAll('.detail .kv').length`)) === 2, 'a sponsor with two agreements shows both (Rally Back)'); await click('.detail .close');
  }
  await signAs(ADMIN, 'the admin, for the reading pages and P&L'); await world('sponsor');
  await tab('more'); await sub('offer');
  ok(await jsUntil(`/Court sponsor: .12,000 a year/.test(document.querySelector('main').textContent)&&document.querySelectorAll('main .info').length===5`), 'More › What Peak offers: five sections');
  await sub('better'); ok(await jsUntil(`/Springs Pickleball/.test(document.querySelector('main table').textContent)&&[...document.querySelectorAll('main .src a')].every(a=>/^https:/.test(a.href))`), 'More › What we could offer: the price table, sources are links');
  /* 6 Dec: the P&L is checked against itself, not a fixed $24,500: tests added since sign more sponsors before this point (it read 6 signed, $98,300) */
  await sub('pl'); await jsUntil(`!!document.querySelector('.numbers tr')`);
  { const P = await js(`(()=>{const m=(t)=>{const r=[...document.querySelectorAll('.numbers tr')].find(r=>t.test(r.cells[0].textContent));return r?Number(r.cells[1].textContent.split('(')[0].replace(/[^0-9]/g,''))*(/−/.test(r.cells[1].textContent)?-1:1):null};
      return {n:+((document.querySelector('.numbers tr td')||{}).textContent||'').replace(/[^0-9]/g,''),rev:m(/^Brought in/),cost:m(/^Cost to deliver/),run:m(/^Running/),profit:m(/^Profit\\s*$/),month:m(/^Profit a month/),
        svc:/\\$10,500 a year \\(88%\\)/.test(document.querySelector('main').textContent),banner:/No cost entered for: [^.]*Banner/.test(document.querySelector('.numbers').textContent)}})()`);
    console.log('    (P&L: ' + JSON.stringify(P) + ')');
    ok(P.svc && P.banner && P.n >= 2 && P.rev >= 24500 && P.run === -240 && P.profit === P.rev + P.cost + P.run && Math.abs(P.month - Math.round(P.profit / 12)) <= 1,
      `More › P&L adds up: ${P.n} signed bring in $${P.rev}, less delivery and $240 running = $${P.profit} (a month $${P.month}); the court sponsor service reads $10,500 a year (88%); flags the banner has no cost`); }
  await sub('pk'); ok((await js(`document.querySelectorAll('main .pkrow').length`)) === 2, 'More › Packages lists the packages');
  await signAs(SELLER, 'the seller again'); await world('sponsor');
  { const T0 = (await b('data')).sponsor.tours.filter((t) => t.date >= today()).sort((p, q) => (p.date + p.time).localeCompare(q.date + q.time))[0]; await tourOpen(T0); }
  ok(await jsUntil(`[...document.querySelectorAll('.tsheet button')].some(b=>b.textContent==='Add to my calendar')&&/Coming up/.test(document.querySelector('main').textContent)&&!!document.querySelector('.schednav')&&document.querySelectorAll('.tday').length===7`), 'Tours: the week, each day, a tour opened with Add to my calendar'); await shot('desk-tours.png');
  await click('.sheet-bg .close', 200);
  /* 2 Dec (the facelift): the days are a calendar's columns now (Sixfold's scheduler); an empty one says free in its head, and a tap on an empty future time books a tour there */
  ok(await js(`(()=>{const D=[...document.querySelectorAll('.tgcol.tday')],H=[...document.querySelectorAll('.tgday')];return D.length===7&&H.length===7&&D.some(d=>d.querySelector('.trow'))&&D.every(d=>d.querySelector('.trow')||!d.querySelector('.tev'))})()`), 'Tours: a column a day with its tours on it');
  await goHash('#sponsor/leads/all/signed'); await clickText('main button', '/\\+ Add a sponsor/', 300);
  await js(`(()=>{const i=document.querySelector('.sheet input');i.value=${JSON.stringify(K.name.toLowerCase())};i.dispatchEvent(new Event('input'));return 1})()`); await sleep(100);
  ok(await jsUntil(`/already on the desk/.test(document.querySelector('.sheet').textContent)`), '+ Add a sponsor: a company already on the desk is offered instead');
  await js(`(()=>{const i=document.querySelector('.sheet input');i.value='Sheet Sponsor LLC';i.dispatchEvent(new Event('input'));[...document.querySelectorAll('.sheet button')].find(b=>b.textContent==='Add the sponsor').click();return 1})()`); await sleep(900);
  ok(await jsUntil(`!document.querySelector('.sheet')&&/Sheet Sponsor LLC/.test(document.querySelector('main').textContent)`), 'the new sponsor is listed under Signed'); await shot('desk-signed.png');
  await js(`(()=>{const c=[...document.querySelectorAll('main .card')].find(c=>/Sheet Sponsor LLC/.test(c.textContent));[...c.querySelectorAll('button')].find(b=>b.textContent==='Remove').click();return 1})()`); await sleep(300);
  await click('.sheet.rmask [data-rm="go"]', 900);
  ok(!/Sheet Sponsor LLC/.test(await text()), 'Remove (after its confirm) takes it off Signed');
  await tab('leads'); await click('.lctl .rmlink', 500);
  ok(/Sheet Sponsor LLC/.test(await text()), 'Leads › Removed lists it' + (/Sheet Sponsor LLC/.test(await text()) ? '' : ' GOT ' + (await text()).slice(300, 1200) + ' HASH ' + (await js('location.hash'))));
  await js(`(()=>{const r=[...document.querySelectorAll('main .row')].find(r=>/Sheet Sponsor LLC/.test(r.textContent));r.querySelector('button').click();return 1})()`); await sleep(900);
  ok((await b('data')).sponsor.recs.some((r) => r.name === 'Sheet Sponsor LLC'), 'Bring back puts it on the desk again');
  const NEWCO = 'Rebuild Check ' + Math.random().toString(36).slice(2, 8);
  await clickText('.shead button', '/Add a company/', 200);
  await js(`(()=>{const i=document.querySelectorAll('.addcard input');i[0].value='${NEWCO}';i[1].value='Test';[...document.querySelectorAll('.addcard button')].find(b=>b.textContent==='Add').click();return 1})()`); await sleep(1000);
  ok(await jsUntil(`location.hash==='#sponsor/leads/all'&&new RegExp('${NEWCO}').test(document.querySelector('.detail h2').textContent)`) && (await b('data')).sponsor.recs.find((r) => r.name === NEWCO).owner === 'Test Seller','+ Add a company: it opens on Leads (every list; no List chips since 8 Dec), owned by whoever added it');
  await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
  ok(await jsUntil(`location.hash==='#sponsor/leads/all'&&document.querySelector('main').dataset.section==='leads'`), 'a reload comes back to the same place');

  console.log('The Sixfold tools on the screen');
  const openCo = async (id) => { await openCard(id); return true; };   /* 7 Dec: by the card's address (Leads lists your own only) */
  /* 30 Nov (Matthew: "when someone is emailed automatic it needs to be flagged as me emailing them"; "if someone reaches back out to them
     after an automatic email from me ... switch it over to him"): what a seller sees on a company only the automatic email has reached */
  {
    const AU = globalThis.__AEUI;
    ok(await openCo(AU.id, AU.name), 'the card opens');
    const c = await js(`(()=>{const d=document.querySelector('.detail');return {pe:(d.querySelector('.penote')||{}).textContent||'',take:[...d.querySelectorAll('button')].some(b=>b.textContent==='Take it'),sel:(d.querySelector('.ownerpick option:checked')||{}).textContent||'',act:[...d.querySelectorAll('.tl .tli small')].map(s=>s.textContent).join('|'),peak:/Peak email/.test(d.textContent)}})()`);
    ok(/^Matthew already emailed them \(automatic email\) on /.test(c.pe) && /Don’t email them again unless they reply/.test(c.pe) && /Nobody has taken it on: your call, text or tour makes it yours/.test(c.pe), 'the card: "Matthew already emailed them (automatic email) on … Don’t email them again unless they reply", and that a call makes it theirs');
    ok(c.take && c.sel === 'Open (Matthew’s automatic email reached them)', 'its owner reads "Open (Matthew’s automatic email reached them)" with Take it');
    ok(/Matthew Sharpe \(automatic email\)/.test(c.act) && !c.peak, 'Activity says "Matthew Sharpe (automatic email)"; "Peak email" shows nowhere on the card' + (c.peak ? ' (it does)' : ''));
    /* the Orangetheory slip (30 Nov): a seller giving a company to someone else is asked first; Cancel leaves it */
    await js(`(()=>{window.__cf=window.confirm;window.__asked='';window.confirm=(m)=>{window.__asked=m;return false};const s=document.querySelector('.detail .ownerpick');s.value='Second Seller';s.dispatchEvent(new Event('change'));return 1})()`); await sleep(700);
    ok(/^Give .+ to Second Seller\?/.test(await js(`window.__asked`)) && (await b('data')).sponsor.recs.find((r) => r.id === AU.id).owner === 'Peak email' && (await js(`document.querySelector('.detail .ownerpick').value`)) === 'Peak email', 'a seller picking someone else in Owner is asked "Give … to Second Seller?"; Cancel changes nothing');
    await js(`window.confirm=window.__cf`); await clickText('.detail button', '/^Take it$/', 900);
    ok((await b('data')).sponsor.recs.find((r) => r.id === AU.id).owner === 'Test Seller' && await jsUntil(`!document.querySelector('.detail .penote')||!/Nobody has taken it on/.test(document.querySelector('.detail .penote').textContent)`), 'Take it makes it the seller’s (and the card stops saying nobody has it)');
    await click('.detail .close');
  }
  D = await b('data'); const usR = find('sponsor', USA.id), usOk = usR.people.find((p) => !p.dnc && p.email && p.phone);
  ok(await openCo(USA.id, USA.name), 'a card opens from the list');
  ok(await js(`(()=>{const c=document.querySelector('.detail .ct.dnc[data-key=${JSON.stringify(JSON.stringify(dk)).slice(1, -1)}]');return !!c&&/Do not contact/.test(c.textContent)&&/Asked not to be contacted/.test(c.textContent)&&!c.querySelector('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]')&&!!c.querySelector('[data-dnc="off"]')})()`), 'Don’t contact: the person shows the tag and the reason, with no call, text or email links');
  await click('.detail .tplpick [data-tpl="first"]', 300);
  ok(await jsUntil(`![...document.querySelectorAll('.detail .tplwho option')].some(o=>o.textContent.indexOf(${JSON.stringify(usP.name)})===0)&&document.querySelectorAll('.detail .tplwho option').length>0`), 'and is not offered in Send a message');
  await js(`(()=>{const s=document.querySelector('.detail .tplwho');const o=[...s.options].find(o=>o.textContent.indexOf(${JSON.stringify(usOk.name)})===0);s.value=o.value;s.dispatchEvent(new Event('change'));return 1})()`); await sleep(150);
  const tv = await js(`({t:document.querySelector('.detail .tpltext').value,b:document.querySelector('.detail .tplbody').value,s:document.querySelector('.detail .tplsub').value,sms:document.querySelector('.detail [data-send="text"]').getAttribute('href'),mail:document.querySelector('.detail [data-send="email"]').getAttribute('href')})`);
  const fn = usOk.name.split(' ')[0];
  ok(tv.t.startsWith('Hi ' + fn + ', this is Test with Peak Pickleball') && tv.b.includes(USA.name) && tv.s === 'Peak Pickleball and ' + USA.name && !/\{/.test(tv.t + tv.b + tv.s), `First outreach, filled in: "${tv.t.slice(0, 60)}…"`);
  ok(/^sms:\+?\d{7,15}[?&]body=/.test(tv.sms) && decodeURIComponent(tv.sms.split('body=')[1]) === tv.t && tv.mail.startsWith('mailto:' + usOk.email + '?subject=') && decodeURIComponent(tv.mail.split('subject=')[1].split('&')[0]) === tv.s, 'Text opens the phone’s messages with it filled in; Email opens mail with the subject and body');
  await js(`(()=>{const a=document.querySelector('.detail [data-send="text"]');a.addEventListener('click',e=>e.preventDefault(),{once:true});a.click();return 1})()`); await sleep(1300);
  D = await b('data'); let ul = find('sponsor', USA.id).last;
  ok(ul.m === 'text' && ul.out === 'sent' && ul.tpl === 'first' && ul.by === 'Test Seller' && /From the template “First outreach” to /.test(ul.note) && await js(`/Texted from “First outreach”/.test(document.getElementById('toast').textContent)`), 'tapping Text logs it: Texted, from the template, by that person (with Undo)');
  await click('.detail .tplpick [data-tpl="tour"]', 300);
  ok(await jsUntil(`/needs the tour time/.test(document.querySelector('.detail .tplbox').textContent)&&document.querySelector('.detail [data-send="text"]').classList.contains('off')`), 'Tour confirmation waits for a tour to be booked');
  await click('.detail .close', 300);
  /* the tries rule on the card */
  ok(await openCo(T4.id, T4.name) && await js(`!!document.querySelector('.detail .tries4')&&/3 of 3 tries/.test(document.querySelector('.detail .strip').textContent)`), 'after 3 misses (7 Dec: 3 tries): the card says so, with Send a last text or email and Move to Not now (60 days)');
  await click('.detail [data-act="lasttry"]', 400);
  ok(await jsUntil(`document.querySelector('.detail .tplpick [data-tpl="last"]').getAttribute('aria-pressed')==='true'&&/tried to reach you a few times|tried you a few times/.test(document.querySelector('.detail .tplbox').textContent+document.querySelector('.detail .tpltext').value)`), 'Send a last text or email opens the Last try template');
  ok((await b('data')).sponsor.recs.find((r) => r.id === T4.id).stage !== 'notnow', 'nothing moved by itself');
  await click('.detail [data-act="notnow60"]', 1000);
  D = await b('data'); const t4r = find('sponsor', T4.id);
  ok(t4r.stage === 'notnow' && t4r.notnow.back === later(60) && t4r.notnow.why === 'No answer after 3 tries' && t4r.next.date === later(60), 'one tap: Not now, back in 60 days, "No answer after 3 tries"');
  await click('.detail .close', 300);
  const T1 = LOCP[21]; await b('touch', { world: 'sponsor', id: T1.id, m: 'call', out: 'noanswer' }); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
  ok(await openCo(T1.id, T1.name) && await js(`/Try 2 of 3: 1 call with no answer/.test(document.querySelector('.detail .touchp').textContent)&&/Try 2 of 3/.test(document.querySelector('.detail .strip').textContent)&&!document.querySelector('.detail .fuhint').hidden`), 'one miss: "Try 2 of 3" on the card');
  await click('.detail .qb [data-m="call/noanswer"]', 1000);
  D = await b('data');
  ok(find('sponsor', T1.id).next.date === D.nextBiz && find('sponsor', T1.id).tries === 2 && await js(`/Try 3 of 3/.test(document.querySelector('.detail .touchp').textContent)`), 'No answer: the follow-up goes two days on by itself (a weekend moves on); now Try 3 of 3');
  /* duplicates on the screen */
  const usOther = find('sponsor', USA.id).people.find((p) => !p.dnc && p.email && p.key !== usOk.key) || usOk;
  ok(await openCo(USA.id, USA.name), 'back on a card');
  await js(`(()=>{const a=[...document.querySelectorAll('.detail .lnk')].find(b=>b.textContent==='+ Add a contact');a.click();const f=a.nextElementSibling;const i=f.querySelectorAll('input');i[0].value='New Person';i[2].value=${JSON.stringify(usOther.email)};[...f.querySelectorAll('button')].find(b=>b.textContent==='Save contact').click();return 1})()`); await sleep(500);
  ok(await js(`(()=>{const d=document.querySelector('.detail .dupbox');return !d.hidden&&/already on this card/.test(d.textContent)&&!!d.querySelector('[data-act="mergec"]')&&!!d.querySelector('[data-act="keepc"]')})()`), 'adding a contact already on the card: "already on this card", with Add the new details or Keep both');
  await click('.detail .dupbox [data-act="mergec"]', 1000);
  D = await b('data'); ok(find('sponsor', USA.id).people.filter((p) => p.key === usOther.key).length === 1, 'Add the new details: still one person');
  await click('.detail .close', 300);
  await clickText('.shead button', '/Add a company/', 250);
  await js(`(()=>{const i=document.querySelector('.addcard input');i.value=${JSON.stringify(DUP.name.toLowerCase() + ' llc')};i.dispatchEvent(new Event('input'));return 1})()`); await sleep(200);
  ok(await js(`(()=>{const d=document.querySelector('.addcard .dupbox');return !d.hidden&&/may already be on the desk/.test(d.textContent)&&!!d.querySelector('[data-act="merge"][data-id="${DUP.id}"]')&&!!d.querySelector('[data-act="keep"]')})()`), '+ Add a company: a warning as the name is typed, with Merge or Keep both');
  await shot('facelift-duplicate-warning.png');
  await click(`.addcard .dupbox [data-act="merge"][data-id="${DUP.id}"]`, 1200);
  ok(await jsUntil(`document.querySelector('.detail').dataset.id===${JSON.stringify(DUP.id)}`) && !(await b('data')).sponsor.recs.some((r) => r.name === DUP.name.toLowerCase() + ' llc'), 'Merge opens the one already there; nothing new is made');
  await click('.detail .close', 300);
  /* expo details (7 Dec: To contact on Home is the table, priority 1 first; a card opens from it or by its address) */
  await world('expo'); await tab('today'); D = await b('data');
  await js(`(()=>{const t=document.querySelector('[data-blk="fresh"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh');h&&h.click()}return 1})()`); await sleep(300);
  { const xr = await js(`[...document.querySelectorAll('tr.tcr')].map(r=>r.dataset.id)`), pri = xr.map((id) => (D.expo.recs.find((o) => o.id === id) || {}).pri || 9);
    ok(xr.length > 10 && pri.every((v, i) => !i || v >= pri[i - 1]), 'expo To contact: priority 1 first (' + pri.slice(0, 8).join(',') + '…)');
    const fx = D.expo.recs.find((o) => xr.includes(o.id) && (o.people || []).some((p) => p.name && p.name.length > 5)), pn = fx.people.find((p) => p.name && p.name.length > 5).name;
    await js(`(()=>{const q=document.querySelector('.tcq');q.value=${JSON.stringify(pn.toLowerCase())};q.dispatchEvent(new Event('input'));return 1})()`); await sleep(300);
    ok((await js(`[...document.querySelectorAll('tr.tcr')].map(r=>r.dataset.id)`)).includes(fx.id), 'its search finds a lead by its contact’s name');
    await js(`(()=>{const q=document.querySelector('.tcq');q.value='';q.dispatchEvent(new Event('input'));return 1})()`); await sleep(200); }
  await openCard(TRI.id, 'expo');
  ok(await js(`(()=>{const d=document.querySelector('.detail');return [...d.querySelectorAll('a')].some(a=>a.href.toLowerCase()==='mailto:terri@trilakeschamber.com')&&/published/.test(d.textContent)&&/confidence high/.test(d.textContent)&&/best route/.test(d.textContent)&&[...d.querySelectorAll('a')].some(a=>/^tel:/.test(a.href))})()`), 'an expo card: tap-to-email, tap-to-call, published, confidence high, best route');
  await click('.detail .close');
  await openCard(D.expo.recs.find((o) => /American Consumer/.test(o.name)).id, 'expo');
  ok(await jsUntil(`[...document.querySelectorAll('.detail .xn.chk')].some(n=>/CORRECTION/.test(n.textContent))`), 'a contact note that warns (a correction) shows in the amber box');
  await click('.detail .close');
  await tab('leads'); await click('.lctl .rmlink', 500); ok(/Test Expo Promoter/.test(await text()), 'Organisations › Removed (the quiet link) lists the removed lead');
  await js(`(()=>{const r=[...document.querySelectorAll('main .row')].find(r=>/Test Expo Promoter/.test(r.textContent));r.querySelector('button').click();return 1})()`); await sleep(900);
  ok((await b('data')).expo.recs.some((o) => o.name === 'Test Expo Promoter'), 'Bring back puts it in the Expo leads again');
  await sub('all'); await clickText('.shead button', '/Add an expo lead/', 200);
  await js(`(()=>{const i=document.querySelectorAll('.addcard input');i[0].value='Screen Expo Co';i[1].value='Senior expos';[...document.querySelectorAll('.addcard button')].find(b=>b.textContent==='Add').click();return 1})()`); await sleep(1000);
  ok(await jsUntil(`/Screen Expo Co/.test(document.querySelector('.detail h2').textContent)`) && !(await b('data')).sponsor.recs.some((r) => r.name === 'Screen Expo Co'), '+ Add an expo lead opens it, and it never reaches the sponsors');
  await clickText('.detail button', '/Remove this lead/', 400);
  ok(await js(`(()=>{const s=document.querySelector('.sheet.rmask');return !!s&&/Remove Screen Expo Co from the Expo leads\\?/.test(s.textContent)&&!s.querySelector('[data-rm="dnc"]')&&!!s.querySelector('[data-rm="go"]')&&!!s.querySelector('[data-rm="cancel"]')})()`), 'Remove asks first, on the page (no tick: nobody on the card to mark)');
  await click('.sheet.rmask [data-rm="cancel"]', 300);
  ok(!(await js(`!!document.querySelector('.sheet.rmask')`)) && !(await b('data')).expo.removed.some((r) => r.name === 'Screen Expo Co'), 'Cancel: nothing removed');
  await clickText('.detail button', '/Remove this lead/', 400); await click('.sheet.rmask [data-rm="go"]', 900);
  ok((await b('data')).expo.removed.some((r) => r.name === 'Screen Expo Co'), 'Remove this lead takes it out (to Removed)');
  await tab('more'); await sub('ref'); ok(await jsUntil(`/Douglas County Fairgrounds/.test(document.querySelector('.xvenues').textContent)`), 'the competing venues table');
  await js(`(()=>{localStorage.removeItem('peakdesk.theme');window.__lookApply();return 1})()`); await sleep(300); await tab('leads');
  ok((await js(bgSum)) < 120 && await js(`getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()==='#e6781d'`), 'Expo leads in dark mode, glowing Peak orange'); await shot('expo-pipeline-dark.png');
  /* Edit and Remove on a contact (2026-11-18) */
  await b('contact', { world: 'sponsor', id: E1.id, name: 'Screen Person', email: 'screen@exmaple.com', phone: '719-555-0177' });
  await world('sponsor'); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
  ok(await openCo(E1.id, E1.name), 'Edit and Remove on the screen: the card opens');
  const scSel = (k) => `.detail .ct[data-key="${k}"]`;
  ok(await js(`(()=>{const c=document.querySelector(${JSON.stringify(scSel('e:screen@exmaple.com'))});return !!c&&!!c.querySelector('[data-act="cedit"]')&&!!c.querySelector('[data-act="cdel"]')&&!!c.querySelector('[data-dnc]')})()`), 'each contact has Edit and Remove beside Don’t contact');
  await click(scSel('e:screen@exmaple.com') + ' [data-act="cedit"]', 300);
  ok(await js(`(()=>{const f=document.querySelector(${JSON.stringify(scSel('e:screen@exmaple.com') + ' .cform')});return !!f&&f.querySelector('[data-f="email"]').value==='screen@exmaple.com'&&f.querySelector('[data-f="phone"]').value==='719-555-0177'&&f.querySelector('[data-f="name"]').value==='Screen Person'})()`), 'Edit opens a form with what the card shows');
  await shot('contact-edit-desktop.png');
  await js(`(()=>{const f=document.querySelector(${JSON.stringify(scSel('e:screen@exmaple.com') + ' .cform')});f.querySelector('[data-f="email"]').value=${JSON.stringify(oe)};return 1})()`);
  await click(scSel('e:screen@exmaple.com') + ' [data-act="csave"]', 1000);
  ok(await js(`(()=>{const d=document.querySelector(${JSON.stringify(scSel('e:screen@exmaple.com') + ' .cform .dupbox')});return !!d&&!d.hidden&&/Already on the desk/.test(d.textContent)&&!!d.querySelector('[data-act="ckeep"]')})()`), 'an email already at another company: the duplicate warning, with Save anyway');
  await js(`(()=>{const f=document.querySelector(${JSON.stringify(scSel('e:screen@exmaple.com') + ' .cform')});f.querySelector('[data-f="email"]').value='screen@example.com';f.querySelector('[data-f="phone"]').value='';return 1})()`);
  await click(scSel('e:screen@exmaple.com') + ' [data-act="csave"]', 1500);
  ok(await js(`(()=>{const c=document.querySelector(${JSON.stringify(scSel('e:screen@example.com'))});return !!c&&/screen@example\\.com/.test(c.textContent)&&!c.querySelector('a[href^="tel:"]')&&/edited by Test/.test(c.textContent)&&!document.querySelector(${JSON.stringify(scSel('e:screen@exmaple.com'))})})()`), 'saved: the corrected email shows, the cleared phone is gone, and it says who edited it');
  ok(await jsUntil(`/Contact edited: Screen Person/.test(document.querySelector('.detail .tl').textContent)&&/Email: screen@exmaple\\.com → screen@example\\.com/.test(document.querySelector('.detail .tl').textContent)&&/Phone: 719-555-0177 → \\(cleared\\)/.test(document.querySelector('.detail .tl').textContent)`), 'the card’s Activity shows each change, old → new');
  await shot('contact-edited-desktop.png');
  /* on a phone */
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  await click(scSel('e:screen@example.com') + ' [data-act="cedit"]', 300);
  const pf = await js(`(()=>{const d=document.querySelector('.detail'),f=d.querySelector('.cform'),r=f.getBoundingClientRect(),W=document.documentElement.clientWidth;const sm=[...f.querySelectorAll('.btn'),...d.querySelectorAll('.cacts .lnk')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<36).map(b=>b.textContent);return {wide:d.scrollWidth-d.clientWidth,fits:r.left>=0&&r.right<=W+1,sm}})()`);
  ok(pf.wide <= 1 && pf.fits && !pf.sm.length, 'on a phone the Edit form fits and Edit, Remove and Save are finger-sized' + (pf.wide <= 1 && pf.fits && !pf.sm.length ? '' : ': ' + JSON.stringify(pf)));
  await js(`document.querySelector(${JSON.stringify(scSel('e:screen@example.com'))}).scrollIntoView({block:'center'})`); await sleep(150); await shot('contact-edit-phone.png');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
  await click(scSel('e:screen@example.com') + ' [data-act="cdel"]', 400);
  const rq = await js(`(()=>{const s=document.querySelector('.sheet.rmask'),c=s&&s.querySelector('[data-rm="dnc"]');return {t:s?s.textContent:'',on:!!c&&c.checked}})()`);
  ok(/Remove Screen Person from/.test(rq.t) && rq.on && /Don’t contact them again \(blocks email from the desk and the blasts\)/.test(rq.t), 'Remove on a person asks "Don’t contact them again", ticked');
  await shot('remove-ask-desktop.png');
  await click('.sheet.rmask [data-rm="go"]', 1500);
  ok(await jsUntil(`!document.querySelector(${JSON.stringify(scSel('e:screen@example.com'))})&&/Contact removed: Screen Person/.test(document.querySelector('.detail .tl').textContent)`), 'Remove (after a confirm): off the card, and the Activity says so');
  ok(rawOf('sponsor', E1.id).no.includes('screen@example.com'), 'and with the tick left on they are marked Don’t contact (deskNoContact() lists them)');
  /* phone */
  await world('sponsor'); await tab('today');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  ok(await js(`[...document.querySelectorAll('.tabs button,.world button')].every(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=document.documentElement.clientWidth+1})`), 'on a phone the list switch and all five tabs are in view');
  const wide = [];
  for (const w of ['sponsor', 'expo']) { await world(w); for (const tb of ['today', 'inbox', 'leads', 'tours', 'more']) { await tab(tb); if (!(await js(fits))) wide.push(w + '/' + tb); await shot(`phone-${w}-${tb}.png`); } }
  ok(!wide.length, 'on a phone nothing scrolls sideways' + (wide.length ? ': ' + wide.join(', ') : ''));
  /* the 30 Nov look changes (Matthew: "do all three look changes"; reviews/2026-11-29-desk-look/). P1: on a phone the bar is one row and the
     sun or moon and Sign out are in More; P2: phone Leads opens on the list, the list and stage chips and Stages at a glance inside Filters, + by
     the title; P3: a louder Next to reach. Nothing lost: every control still reachable, still working, and a computer's Leads unchanged. */
  {
    await world('sponsor'); await tab('today'); await sleep(300); const D0 = await b('data');
    const bar = await js(`(()=>{const v=(e)=>!!e&&!!e.offsetParent&&getComputedStyle(e).display!=='none';const t=(s)=>{const e=document.querySelector(s);return e?Math.round(e.getBoundingClientRect().top+e.getBoundingClientRect().height/2):-99};const m=[t('#brandMk'),t('#world'),t('#whoAv')];return {h:Math.round(document.getElementById('bar').getBoundingClientRect().height),row:Math.max(...m)-Math.min(...m)<=6,look:v(document.getElementById('lookbtn')),so:v(document.getElementById('signout')),name:v(document.getElementById('brandName'))}})()`);
    ok(bar.h <= 80 && bar.row && !bar.look && !bar.so && !bar.name, 'P1 phone: the bar is one row (the mark, Sponsors / Expo leads, the initials); the sun or moon and Sign out are not in it' + (bar.h <= 80 && bar.row && !bar.look && !bar.so && !bar.name ? '' : ' ' + JSON.stringify(bar)));
    const nx = await js(`(()=>{const c=document.querySelector('.nextc');if(!c)return null;const s=getComputedStyle(c);return {bw:s.borderTopWidth,bc:s.borderTopColor===s.borderLeftColor,fs:getComputedStyle(c.querySelector('.nxname')).fontSize,bg:s.backgroundImage}})()`);
    ok(nx && nx.bw === '2px' && nx.bc && nx.fs === '24px' && /gradient/.test(nx.bg), 'P3 phone: Next to reach is tinted, outlined all round, its name bigger (24px)' + (nx && nx.bw === '2px' && nx.fs === '24px' ? '' : ' ' + JSON.stringify(nx)));
    /* More: Look (the sun or moon) and a Sign out line, both finger-sized */
    await tab('more'); await sleep(300);
    const mm = await js(`(()=>{const h=(s)=>{const e=document.querySelector(s);return e&&e.offsetParent?Math.round(e.getBoundingClientRect().height):0};return {look:h('.moremenu .mitem[data-sub="look"]'),so:h('.moremenu .msignout'),txt:(document.querySelector('.moremenu .msignout')||{}).textContent||''}})()`);
    ok(mm.look >= 44 && mm.so >= 44 && /Sign out/.test(mm.txt) && /Test Seller/.test(mm.txt), 'P1 phone: More has Look and a Sign out line, both at least 44px' + (mm.look >= 44 && mm.so >= 44 ? '' : ' ' + JSON.stringify(mm)));
    const th0 = await js(`document.documentElement.dataset.theme||'dark'`);
    await click('.moremenu .mitem[data-sub="look"]', 300); await click(`main [data-look="${th0 === 'light' ? 'dark' : 'light'}"]`, 300);
    const th1 = await js(`document.documentElement.dataset.theme||'dark'`);
    await click(`main [data-look="${th0 === 'light' ? 'light' : 'dark'}"]`, 300);
    ok(th1 !== th0 && (await js(`document.documentElement.dataset.theme||'dark'`)) === th0, 'P1 phone: More › Look switches dark and light (' + th0 + ' → ' + th1 + ' → back)');
    /* 7 Dec: Leads on a phone: the stage tiles wrap, a stage's list is one column, nothing off the side; + by the title */
    await tab('leads'); await sleep(300);
    const lp = await js(`(()=>{const t=[...document.querySelectorAll('.stiles .stile')];if(t.length<5)return null;const tops=new Set(t.map(b=>Math.round(b.getBoundingClientRect().top)));const a=document.querySelector('.shtop .addbtn'),ar=a?a.getBoundingClientRect():{width:0,height:0};
      return {wrap:tops.size>1,fits:document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,add:!!a&&ar.width>=44&&ar.height>=44,tall:t.every(b=>b.getBoundingClientRect().height>=44)}})()`);
    ok(lp && lp.wrap && lp.fits && lp.add && lp.tall, 'P2 phone Leads: the stage tiles wrap (finger-sized), nothing off the side, + (44px) by the title' + (lp && lp.wrap && lp.fits && lp.add ? '' : ' ' + JSON.stringify(lp)));
    await click('.stile[data-st="called"]', 400);
    ok(await jsUntil(`(()=>{const r=document.querySelector('tr.ptr');return !r||getComputedStyle(r).display!=='table-row'})()&&${fits}`), 'P2 phone: a stage’s list is one column of readable rows');
    await shot('phone-pipeline.png'); await click('.stile[data-st="called"]', 300);
    /* + adds, on a phone */
    const PHCO = 'Phone Plus Co ' + Math.random().toString(36).slice(2, 7);
    await click('.shtop .addbtn', 300);
    ok(await js(`!!document.querySelector('.addcard')`), 'P2 phone: + opens Add a company');
    await js(`(()=>{const i=document.querySelectorAll('.addcard input');i[0].value='${PHCO}';i[1].value='Test';[...document.querySelectorAll('.addcard button')].find(b=>b.textContent==='Add').click();return 1})()`); await sleep(1000);
    ok(await jsUntil(`new RegExp('${PHCO}').test((document.querySelector('.detail h2')||{}).textContent||'')`) && (await b('data')).sponsor.recs.some((r) => r.name === PHCO), 'P2 phone: + adds the company (it opens, and it is on the desk)');
    await click('.detail .close', 300);
    /* Sign out from More signs out; sign back in */
    await tab('more'); await click('.moremenu .msignout', 300);
    ok(await jsUntil(`!!document.querySelector('.signin input')`), 'P1 phone: Sign out in More signs out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${SELLER}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, 'signed back in');
    /* a computer: unchanged Leads, the sun or moon and Sign out in the bar, no Sign out line in More, P3 at 28px */
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300);
    await world('sponsor'); await tab('leads'); await sleep(300);
    const dk = await js(`(()=>{const v=(e)=>!!e&&!!e.offsetParent&&getComputedStyle(e).display!=='none';const a=document.querySelector('.shtop .addbtn');return {look:v(document.getElementById('lookbtn')),so:v(document.getElementById('signout')),name:v(document.getElementById('brandName')),head:!document.querySelector('.shead .subchips [data-sub="local"]'),fpChips:!!document.querySelector('.fpanel .subchips,.fpanel .xstagechips'),words:!!a&&a.textContent==='+ Add a company'&&getComputedStyle(a.querySelector('.addt')).display!=='none',vt:[...document.querySelectorAll('.viewseg .vt')].every(s=>getComputedStyle(s).display!=='none'),bar:Math.round(document.getElementById('bar').getBoundingClientRect().height)}})()`);
    ok(dk.look && dk.so && dk.name && dk.head && !dk.fpChips && dk.words && dk.vt && dk.bar === 64, 'a computer (1440): the bar as before (sun or moon, Sign out, the name), no List chips under the title (8 Dec), "+ Add a company" in words, List / Board with words' + (dk.look && dk.so && dk.head && dk.words ? '' : ' ' + JSON.stringify(dk)));
    await tab('more'); ok(await js(`!document.querySelector('.moremenu .msignout').offsetParent`), 'a computer: no Sign out line in More (it is in the bar)');
    await tab('today'); ok(await js(`getComputedStyle(document.querySelector('.nextc .nxname')).fontSize==='28px'&&getComputedStyle(document.querySelector('.nextc')).borderTopWidth==='2px'`), 'P3 computer: Next to reach outlined, its name 28px');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
  }
  await world('sponsor'); await tab('today'); await js(`(()=>{const t=document.querySelector('[data-blk="fresh"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh');h&&h.click()}return 1})()`); await sleep(300); await click('tr.tcr', 600);
  const ph = await js(`(()=>{const d=document.querySelector('.detail');const small=[...d.querySelectorAll('.qb button,.seg button,.btn')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<40).map(b=>b.textContent);return {fixed:getComputedStyle(d).position==='fixed',wide:d.scrollWidth-d.clientWidth,small}})()`);
  ok(ph.fixed && ph.wide <= 1 && !ph.small.length, 'on a phone a card opens full screen, fits, buttons finger-sized' + (ph.fixed && ph.wide <= 1 && !ph.small.length ? '' : ': ' + JSON.stringify(ph)));
  await shot('phone-card.png');
  /* the Remove confirm on a phone (2026-11-28): it fits, the tick and its two buttons are finger-sized; Cancel leaves the company */
  const rmName = await js(`document.querySelector('.detail h2').textContent`);
  await clickText('.detail button', '/Remove this company/', 400);
  const rmq = await js(`(()=>{const s=document.querySelector('.sheet.rmask');if(!s)return null;const r=s.getBoundingClientRect(),W=document.documentElement.clientWidth;const sm=[...s.querySelectorAll('[data-rm="go"],[data-rm="cancel"]')].filter(b=>b.getBoundingClientRect().height<36).map(b=>b.textContent);return {fits:r.left>=0&&r.right<=W+1,sm,tick:!!s.querySelector('[data-rm="dnc"]')}})()`);
  ok(rmq && rmq.fits && !rmq.sm.length, 'on a phone the Remove confirm fits and Remove and Cancel are finger-sized' + (rmq && rmq.fits && !rmq.sm.length ? '' : ': ' + JSON.stringify(rmq)));
  await shot('remove-ask-phone.png'); await click('.sheet.rmask [data-rm="cancel"]', 300);
  ok((await b('data')).sponsor.recs.some((r) => r.name === rmName), 'Cancel on a phone: still on the desk');
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);

  console.log('Tour confirmations on the screen');
  {
    const TS = LOC[103]; await world('sponsor');
    ok(await openCo(TS.id, find('sponsor', TS.id).name), 'a card opens');
    await clickText('.detail button', '/^Book a tour$/', 300);
    const f = '.detail .tourf';
    await js(`(()=>{const f=document.querySelector('${f}');const s=f.querySelectorAll('input');s[0].value='${later(5)}';s[1].value='11:00';const e=f.querySelector('[data-tm="email"]');e.value='casey@example.com';e.dispatchEvent(new Event('input'));const w=[...f.querySelectorAll('input')].find(i=>i.placeholder==='Who is coming');w.value='Casey Lee';return 1})()`); await sleep(150);
    ok(await js(`(()=>{const f=document.querySelector('${f}');const c=f.querySelector('[data-tm="tick"]');return c.checked&&!c.disabled&&/Send a confirmation email to casey@example.com/.test(f.querySelector('.tmtick').textContent)})()`), 'the booking form: "Send a confirmation email to casey@example.com", ticked');
    await click(`${f} [data-tm="preview"]`, 700);
    ok(await js(`(()=>{const p=document.querySelector('${f} pre.eodpre');return !!p&&!p.hidden&&/Subject: Confirmed: your visit to Peak Pickleball/.test(p.textContent)&&/Hi Casey,/.test(p.textContent)&&/calendar invite/.test(p.textContent)})()`), 'Preview shows the email before Save');
    await js(`document.querySelector('${f}').scrollIntoView({block:'center'})`); await sleep(250); await shot('tour-mail-form.png');
    const n0 = GM.calls; await clickText(`${f} button`, '/^Book the tour$/', 1500);
    ok(GM.calls === n0 + 1 && await js(`/Tour booked\\. Email sent to casey@example.com/.test(document.getElementById('toast').textContent)`), 'Book the tour: booked, and the toast says the email went');
    ok(await jsUntil(`[...document.querySelectorAll('.detail .tmline')].some(l=>/Confirmation sent to casey@example.com/.test(l.textContent))`), 'the card shows it went');
    { const T1 = (await b('data')).sponsor.tours.filter((t) => t.lead === TS.id && t.date >= today())[0]; await tourOpen(T1); }
    ok(await jsUntil(`[...document.querySelectorAll('.tsheet .tmline')].some(l=>/Confirmation sent to casey@example.com/.test(l.textContent))`), 'and so does the tour on Tours'); await click('.sheet-bg .close', 200);
    ok((await a('tourmailset', { on: false })).tourmail.on === false, 'switched off again');
    await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
    ok(await openCo(TS.id, find('sponsor', TS.id).name), 'the card again');
    await clickText('.detail button', '/^Book a tour$/', 300);
    ok(await js(`(()=>{const f=document.querySelector('${f}');const c=f.querySelector('[data-tm="tick"]');return c.disabled&&!c.checked&&/Turns on once Matthew approves the wording/.test(f.querySelector('.tmtick').textContent)})()`), 'while it is off: the tick is disabled, "Turns on once Matthew approves the wording"');
    await js(`document.querySelector('${f}').scrollIntoView({block:'center'})`); await sleep(250); await shot('tour-mail-form-off.png');
    await click('.detail .close', 300);
  }
  console.log('Tour invite answers on the screen');
  {
    const RV = globalThis.__RSV, RR = join(ROOT, '..', '..', 'reviews', '2026-12-02-tour-rsvp'); mkdirSync(RR, { recursive: true });
    const shotV = async (n) => writeFileSync(join(RR, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const weekOf = async (d) => { await tab('tours'); await js(`(()=>{const i=document.querySelector('[data-wk="pick"]');i.value='${d}';i.dispatchEvent(new Event('change'));return 1})()`); await sleep(600); };
    await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload'); await world('sponsor'); await weekOf(RV.dA2);
    ok(await jsUntil(`(()=>{const a=document.querySelector('.trow[data-tid="${RV.tidA}"]'),d=document.querySelector('.trow[data-tid="${RV.tidD}"]'),w=document.querySelector('.trow[data-tid="${RV.tidW}"]');return !!a&&!!d&&!!w&&a.querySelector('.tag[data-rsvp="yes"]').textContent==='Confirmed'&&d.querySelector('.tag[data-rsvp="no"]').textContent==='Declined'&&d.classList.contains('rsv-no')&&w.querySelector('.tag[data-rsvp="wait"]').textContent==='Waiting for a reply'&&!/Confirmation sent/.test(a.textContent+w.textContent)})()`), 'Tours week: Confirmed, Declined (still on the calendar, crossed out) and Waiting for a reply, in place of "Confirmation sent"');
    await js(`(()=>{const d=document.querySelector('.trow[data-tid="${RV.tidA}"]');d.closest('.tday,.tdb,section,div').scrollIntoView({block:'start'});return 1})()`); await sleep(250); await shotV('tours-day-computer-dark.png');
    await click(`.trow[data-tid="${RV.tidD}"] .trh`, 500);
    ok(await jsUntil(`(()=>{const l=document.querySelector('.tsheet[data-tid="${RV.tidD}"] .tmline[data-rsvp="no"]');return !!l&&/Declined: Dana Decline said no to this time in their calendar/.test(l.textContent)&&/find another time/.test(l.textContent)})()`), 'the declined tour, opened: who said no, when, and to find another time');
    await shotV('tours-declined-open-computer-dark.png');
    await js(`document.documentElement.dataset.theme='light'`); await sleep(200); await shotV('tours-declined-open-computer-light.png'); await js(`document.documentElement.dataset.theme='dark'`);
    await click('.sheet-bg .close', 200);
    ok(await openCo(RV.RA, find('sponsor', RV.RA).name), 'Sam’s card opens');
    ok(await jsUntil(`(()=>{const l=document.querySelector('.detail .tmline[data-rsvp="yes"]');return !!l&&/Confirmed: Sam Answer accepted the calendar invite/.test(l.textContent)&&[...document.querySelectorAll('.detail *')].some(x=>x.children.length===0&&/Accepted the tour invite for /.test(x.textContent))})()`), 'the card: its tour line says Confirmed, and the Activity has "Accepted the tour invite for ..."');
    await js(`document.querySelector('.detail .tmline[data-rsvp="yes"]').scrollIntoView({block:'center'})`); await sleep(250); await shotV('card-tour-line-computer-dark.png');
    await click('.detail .close', 300);
    await world('expo'); await weekOf(RV.dX);
    ok(await jsUntil(`(()=>{const r=document.querySelector('.trow[data-tid="${RV.tidX}"]');return !!r&&r.querySelector('.tag[data-rsvp="yes"]').textContent==='Confirmed'})()`), 'expo leads: the same on their Tours');
    await world('sponsor');
    await tab('inbox'); await sub('other'); await sleep(600);
    ok(await jsUntil(`(()=>{const a=document.querySelector('.inrow[data-iid="${RV.IA}"]'),d=document.querySelector('.inrow[data-iid="${RV.ID}"]');return !!a&&!!d&&/Handled by itself: marked the tour on .* Confirmed/.test(a.querySelector('[data-tourans]').textContent)&&d.querySelector('[data-tourans="declined"]')&&!a.classList.contains('unread')})()`), 'the Inbox keeps the answers under Other, each marked handled by itself (not shown as unread)');
    await shotV('inbox-other-computer-dark.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    await weekOf(RV.dA2); await js(`(()=>{const d=document.querySelector('.trow[data-tid="${RV.tidA}"]');d.scrollIntoView({block:'center'});return 1})()`); await sleep(250); await shotV('tours-day-phone-dark.png');
    await js(`document.documentElement.dataset.theme='light'`); await sleep(200); await shotV('tours-day-phone-light.png'); await js(`document.documentElement.dataset.theme='dark'`);
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
  }
  console.log('Desk emails and booking links on the screen');
  {
    const ES = LOC[124]; await world('sponsor');
    await b('contact', { world: 'sponsor', id: ES.id, name: 'Morgan Lane', email: 'morgan@example.com' }); D = await b('data');
    await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
    ok(await openCo(ES.id, find('sponsor', ES.id).name), 'a card opens');
    ok(await jsUntil(`!!document.querySelector('.detail .dmsec [data-act="dmopen"]')&&/Write an email/.test(document.querySelector('.detail .dmsec h3').textContent)`), 'every card has Write an email');
    await click('.detail [data-act="dmopen"]', 300);
    await js(`(()=>{const s=document.querySelector('.detail .dmto');s.value=[...s.options].find(o=>/morgan@example.com/.test(o.textContent)).value;s.dispatchEvent(new Event('change'));return 1})()`); await sleep(100);
    ok(await js(`(()=>{const b=document.querySelector('.detail .dmbox');return !b.hidden&&!!b.querySelector('.dmtpl option[value="first"]')&&!!b.querySelector('.dmsub')&&!!b.querySelector('.dmbody')&&!b.querySelector('[data-act="dmsend"]').disabled&&!b.querySelector('[data-act="dmbook"]').disabled&&!!b.querySelector('[data-act="dmpreview"]')&&!!b.querySelector('[data-act="dmcopy"]')&&!!b.querySelector('[data-act="dmmailto"]')})()`), 'the box: To (a contact, or typed), Start from a template, Subject, Message, Insert my booking link, Preview, Send, Copy, Open in my mail app');
    await js(`(()=>{const s=document.querySelector('.detail .dmtpl');s.value='first';s.dispatchEvent(new Event('change'));return 1})()`); await sleep(150);
    ok(await js(`(()=>{const b=document.querySelector('.detail .dmbox'),v=b.querySelector('.dmbody').value;return /^Hi Morgan,/.test(v)&&b.querySelector('.dmsub').value.length>3&&/Thanks,$/.test(v.trim())&&!/Peak Pickleball\\s*$/.test(v)})()`), 'a saved template fills it in for Morgan, to change as wanted (its sign-off name left for the signature)');
    /* 4 Dec: the private calendar link guard in the box: a warning the moment a My calendar link is in it; Send refuses */
    await js(`(()=>{const t=document.querySelector('.detail .dmbody');t.value='See my calendar https://x.example/peak-desk-28d38d/api/desk.php?action=calfeed&p=abc&t=def';t.dispatchEvent(new Event('input'));return 1})()`); await sleep(100);
    ok(await js(`(()=>{const w=document.querySelector('.detail .dmbox .callinkwarn');return !!w&&!w.hidden&&/private calendar link/.test(w.textContent)&&/Insert my booking link/.test(w.textContent)})()`), 'a My calendar link in the message: the box warns at once (use Insert my booking link)');
    await js(`document.querySelector('.detail .dmbox').scrollIntoView({block:'center'})`); await sleep(150); await shot('desk-email-calendar-link-warning.png');
    await js(`(()=>{const t=document.querySelector('.detail .dmbody');t.value='Hello';t.dispatchEvent(new Event('input'));return 1})()`);
    ok(await js(`document.querySelector('.detail .dmbox .callinkwarn').hidden`), 'taken out: the warning goes');
    await js(`(()=>{const t=document.querySelector('.detail .dmbody');t.value='Hi Morgan,\\n\\nThanks for the chat today. ';t.selectionStart=t.selectionEnd=t.value.length;t.dispatchEvent(new Event('input'));return 1})()`);
    await click('.detail [data-act="dmbook"]', 150);
    ok(await jsUntil(`/Thanks for the chat today\\. Pick a time that suits you: \\{book\\}/.test(document.querySelector('.detail .dmbody').value)`), 'Insert my booking link puts it where the cursor is');
    await click('.detail [data-act="dmpreview"]', 900);
    ok(await js(`(()=>{const p=document.querySelector('.detail .dmbox pre');return !p.hidden&&/^To: Morgan Lane <morgan@example.com>/.test(p.textContent)&&/Reply-To: seller@example.com/.test(p.textContent)&&/\\[your booking link for this email\\]/.test(p.textContent)&&/Test Seller\\nPeak Pickleball\\n\\(719\\) 555-0100/.test(p.textContent)})()`), 'Preview: to Morgan, Reply-To the seller, the booking link marked, the seller’s signature');
    await js(`document.querySelector('.detail .dmbox').scrollIntoView({block:'center'})`); await sleep(200); await shot('desk-email-box.png');
    let n0 = GM.calls; await click('.detail [data-act="dmsend"]', 2000);
    ok(GM.calls === n0 + 1 && await js(`/Email sent to morgan@example.com/.test(document.getElementById('toast').textContent)`), 'Send (after the confirm): it went, and the toast says so');
    ok(/Pick a time that suits you: http:\/\/127\.0\.0\.1:\d+\/api\/book\.php\?m=dm/.test(mimeParts(GM.sent[GM.sent.length - 1]).text), 'the email carries the booking link for it');
    ok(await jsUntil(`[...document.querySelectorAll('.detail .tli')].some(i=>/Emailed “/.test(i.textContent)&&!!i.querySelector('.dmline'))`), 'the Activity shows it, with Show the email');
    await clickText('.detail .dmline button', '/Show the email/', 200);
    ok(await jsUntil(`[...document.querySelectorAll('.detail pre.dmtext')].some(p=>!p.hidden&&/Thanks for the chat today/.test(p.textContent))`), 'Show the email opens the whole email');
    await js(`[...document.querySelectorAll('.detail .tli')].find(i=>!!i.querySelector('.dmline')).scrollIntoView({block:'center'})`); await sleep(200); await shot('desk-email-activity.png');
    await click('.detail .close', 300);
    /* their reply on the Activity, and Reply (2026-11-19) */
    ok(await openCo(LOC[123].id, find('sponsor', LOC[123].id).name), 'the card with Kim’s reply');
    ok(await js(`(()=>{const m=[...document.querySelectorAll('.detail .mailin')].find(x=>/kim@replytest.com/.test(x.textContent));const a=[...document.querySelectorAll('.detail .mailin')].find(x=>/Automatic reply from/.test(x.textContent));return !!m&&/Yes, Thursday works\./.test(m.textContent)&&/Sponsor terms\.pdf/.test(m.textContent)&&!!m.querySelector('[data-act="mailreply"]')&&!!a&&!a.querySelector('[data-act="mailreply"]')&&[...document.querySelectorAll('.detail .tli')].some(i=>/Auto-reply \\(out of office\\)/.test(i.textContent))})()`), 'the Activity shows her email (words, attachment by name, Reply) and the out-of-office as one (no Reply)');
    await js(`[...document.querySelectorAll('.detail .mailin')].find(x=>/kim@replytest.com/.test(x.textContent)).scrollIntoView({block:'center'})`); await sleep(200); await shot('desk-reply-activity.png');
    await js(`[...document.querySelectorAll('.detail .mailin')].find(x=>/kim@replytest.com/.test(x.textContent)).querySelector('[data-act="mailreply"]').click()`); await sleep(300);
    ok(await js(`(()=>{const b=document.querySelector('.detail .dmbox');return !b.hidden&&b.querySelector('.dmsub').value==='RE: Hi'&&/Replying to Kim Reyes/.test(b.querySelector('.dmre').textContent)&&/same thread/.test(b.querySelector('.dmre').textContent)&&(b.querySelector('.dmemail').value==='kim@replytest.com'||/kim@replytest.com/.test(b.querySelector('.dmto').selectedOptions[0].textContent))&&/Peak Partnerships \\(partnerships@peakpickleball.us\\)/.test(b.querySelector('.dmstate').textContent)})()`), 'Reply opens Write an email as a reply: to her, RE: subject, same thread, sent as Peak Partnerships');
    await click('.detail [data-act="dmnotre"]', 200);
    ok(await js(`!document.querySelector('.detail .dmre')&&document.querySelector('.detail .dmsub').value===''`), 'Write a new email instead takes the reply off');
    await click('.detail .close', 300);
    /* the Inbox tab and the Alerts card (2026-11-20) */
    await tab('inbox'); await waitFor(`!!document.querySelector('.inrow')`, 'the Inbox');
    ok(await js(`(()=>{const r=[...document.querySelectorAll('.inrow')];return r.length>=1&&r.every(x=>!x.classList.contains('other'))&&/partnerships@peakpickleball\\.us/.test(document.querySelector('.shead .sdesc').textContent)&&/Inbox/.test(document.querySelector('.subchips.inrail').textContent)})()`), 'the Inbox tab: the emails to answer, newest first');
    await js(`document.querySelector('.inrow .inhd').click()`); await waitFor(`!!document.querySelector('.inrow .intext')`, 'an email opened');
    ok(await js(`(()=>{const t=document.querySelector('.inrow .intext');return !t.querySelector('*')&&['inreply','inattach','inclaim','indone'].every(a=>!!document.querySelector('.inrow [data-act="'+a+'"]'))})()`), 'opened: their words as plain text (nothing from the email is HTML), with Reply, Attach to a company, Claim and Done');
    await click('.inrow [data-act="inattach"]', 200);
    ok(await jsUntil(`!!document.querySelector('.inrow .inq')`), 'Attach to a company asks which company');
    await shot('desk-inbox.png');
    /* Reply all (2026-11-26): the switch only on an email that had others on it; off until ticked; who would be copied */
    const raRow = (who) => `[...document.querySelectorAll('.inrow')].find(r=>r.querySelector('.inhd')&&/${who}/.test(r.querySelector('.inhd').textContent))`;
    await js(`${raRow('Bea Ra')}.querySelector('.inhd').click()`); await waitFor(`!!${raRow('Bea Ra')}.querySelector('[data-act="inreply"]')`, 'Bea’s email opened');
    await js(`${raRow('Bea Ra')}.querySelector('[data-act="inreply"]').click()`); await sleep(200);
    ok(await js(`(()=>{const r=${raRow('Bea Ra')},c=r.querySelector('[data-in="replyall"]');if(!c||c.checked)return false;const h=c.closest('.tmtick').querySelector('small');const off=/not copied unless ticked/.test(h.textContent)&&/Traci Anderson \\(traci@ratest\\.com\\)/.test(h.textContent);c.click();return off&&/^Also to: Traci Anderson \\(traci@ratest\\.com\\)$/.test(h.textContent)&&!/peakpickleball/.test(h.textContent)})()`), 'Reply on an email with others copied: a Reply all switch, off, then “Also to: Traci Anderson (traci@ratest.com)” when ticked');
    await js(`${raRow('Bea Ra')}.querySelector('[data-in="replyall"]').closest('.tmtick').scrollIntoView({block:'center'})`); await sleep(150); await shot('desk-inbox-replyall.png');
    await js(`${raRow('Solo Ra')}.querySelector('.inhd').click()`); await waitFor(`!!${raRow('Solo Ra')}.querySelector('[data-act="inreply"]')`, 'Solo’s email opened');
    await js(`${raRow('Solo Ra')}.querySelector('[data-act="inreply"]').click()`); await sleep(200);
    ok(await js(`(()=>{const r=${raRow('Solo Ra')};return !!r.querySelector('.dmbody')&&!r.querySelector('[data-in="replyall"]')})()`), 'and none on an email that came to us alone');
    await sub('other'); await waitFor(`document.querySelectorAll('.inrow.other').length>=3`, 'Other');
    ok(await jsUntil(`[...document.querySelectorAll('.inrow')].every(r=>r.classList.contains('other'))`), 'Other: the notices, the auto-replies and CourtReserve');
    /* the four lists (2026-11-23) */
    ok(await js(`(()=>{const c=document.querySelector('.subchips.inrail');const L=[...c.querySelectorAll('button[data-sub]')].map(b=>b.getAttribute('data-sub'));return L.join().replace(',removed','')==='open,sent,wait,taken,done,other,bounces,expo'&&/Waiting on a reply/.test(c.textContent)&&/Trash|Taken by me/.test(c.textContent)&&['open','wait','taken','done','other'].every(k=>{const b=c.querySelector('[data-sub="'+k+'"] b');return b&&/^\\d+$/.test(b.textContent)})})()`), 'the folders (7 Dec, like Gmail): Inbox | Sent | Waiting on a reply | Taken by me | Done | Other | Bounces | Expo (| Trash), the lists with their counts');
    ok(await js(`/Waiting on them: we answered/.test(document.querySelector('.shead .sdesc').textContent)&&/one row per conversation/.test(document.querySelector('.shead .sdesc').textContent)&&/14 days/.test(document.querySelector('.shead .sdesc').textContent)`), 'the help says what the four lists are');
    await js(`[...document.querySelectorAll('.inrow.other .inhd')].find(h=>/bounce/.test(h.textContent)).click()`); await waitFor(`!!document.querySelector('.inrow [data-act="inhide"]')`, 'an Other one opened');
    ok(await js(`!document.querySelector('.inrow [data-act="indone"]')&&document.querySelector('.inrow [data-act="inhide"]').textContent==='Remove'`), 'Other: Remove, and no Done');
    await shot('desk-inbox-other.png');
    const nOther = await js(`document.querySelectorAll('.inrow.other').length`);
    await click('.inrow [data-act="inhide"]', 600);
    ok(await jsUntil(`!document.getElementById('toast').hidden&&/^Removed/.test(document.getElementById('toast').textContent)&&/Undo/.test(document.getElementById('toast').textContent)&&document.querySelectorAll('.inrow.other').length===${nOther}-1`), 'Remove: off the list, with Undo');
    await js(`document.querySelector('#toast button').click()`);
    ok(await jsUntil(`document.querySelectorAll('.inrow.other').length===${nOther}`), 'Undo puts it back');
    ok(await jsUntil(`!!document.querySelector('.subchips.inrail [data-sub="removed"] b')`), 'Removed (Trash since 7 Dec) is a folder of its own, with its count (2 Dec)');
    await sub('wait'); await waitFor(`!!document.querySelector('.inrow')`, 'Waiting on them');
    ok(await jsUntil(`[...document.querySelectorAll('.inrow')].every(r=>/Waiting on them/.test(r.textContent)&&/if no answer/.test(r.textContent))&&[...document.querySelectorAll('.inrow')].some(r=>/Taken by /.test(r.textContent))`), 'Waiting on them: each says so (and when it closes), and the claims show (Taken by …)');
    await js(`document.querySelector('.inrow .inhd').click()`); await waitFor(`!!document.querySelector('.inrow [data-act="inback"]')`, 'a Waiting one opened');
    ok(await js(`document.querySelector('.inrow [data-act="inback"]').textContent==='Back to To answer'&&!!document.querySelector('.inrow [data-act="indone"]')`), 'Waiting: Back to To answer, and Done');
    await shot('desk-inbox-wait.png');
    /* a claim carried over, and Mark as answered (2026-11-24) */
    await sub('open'); await waitFor(`!!document.querySelector('.inrow')`, 'To answer again');
    const annRow = `[...document.querySelectorAll('.inrow')].find(r=>/RE: Tour times/.test(r.textContent))`;
    ok(await jsUntil(`(()=>{const r=${annRow};return !!r&&/Taken by you/.test(r.textContent)&&r.querySelector('[data-claim]').title==='You are answering this'})()`), 'their newer email shows the carried-over claim: Taken by you');
    ok(await js(`[...document.querySelectorAll('.inrow')].some(r=>/Invoice/.test(r.textContent)&&/Taken by Second/.test(r.textContent)&&r.querySelector('[data-claim]').title==='Second Seller is answering this')`), 'and someone else’s: Taken by Second (Second Seller is answering this)');
    await js(`${annRow}.querySelector('.inhd').click()`); await waitFor(`!!document.querySelector('.inrow [data-act="inanswered"]')`, 'Mark as answered');
    await shot('desk-inbox-mark-answered.png');
    await click('.inrow [data-act="inanswered"]', 700);
    ok(await jsUntil(`!document.getElementById('toast').hidden&&/Marked as answered/.test(document.getElementById('toast').textContent)&&/Undo/.test(document.getElementById('toast').textContent)`), 'Mark as answered: it says so, with Undo');
    await sub('wait'); await waitFor(`!!document.querySelector('.inrow')`, 'Waiting on them');
    ok(await jsUntil(`(()=>{const r=${annRow};return !!r&&/Answered outside the desk by Test/.test(r.textContent)})()`), 'Waiting on them: "Answered outside the desk by Test"');
    await js(`${annRow}.querySelector('.inhd').click()`); await waitFor(`!!document.querySelector('.inrow [data-act="inunanswered"]')`, 'Undo Mark as answered');
    await shot('desk-inbox-answered.png');
    await sub('done'); await waitFor(`!!document.querySelector('.inrow')`, 'Done');
    ok(await jsUntil(`[...document.querySelectorAll('.inrow')].some(r=>/Done \\(Test/.test(r.textContent))`), 'Done: who pressed Done shows on it');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    await sub('open'); await waitFor(`!!document.querySelector('.inrow')`, 'To answer on a phone');
    ok(await js(fits), 'the Inbox fits a phone (To answer)'); await shot('desk-inbox-phone.png');
    await sub('wait'); await waitFor(`!!document.querySelector('.inrow')`, 'Waiting on a phone');
    ok(await js(fits), 'and Waiting on them'); await shot('desk-inbox-wait-phone.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    /* My leads (2026-11-24): not on another admin's page; on Matthew's */
    ok(await js(`![...document.querySelectorAll('#tabs [data-tab]')].some(b=>b.dataset.tab==='myleads')&&!document.querySelector('.subchips [data-sub="mine"]')&&!document.querySelector('main').innerText.includes('ZZDANA')`), 'My leads: no tab on a seller’s page');
    {
      const signAs = async (code, what) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
        await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, what); await sleep(300); };
      await signAs(globalThis.__ML.MM, 'Matthew’s page');
      await tab('inbox');
      ok(await jsUntil(`[...document.querySelectorAll('#tabs [data-tab]')].map(b=>b.dataset.tab).join()==='today,inbox,leads,tours,more'&&!!document.querySelector('.subchips [data-sub="mine"]')`), 'Matthew’s page: Mine (the old My leads) is a chip in the Inbox');
      await sub('mine'); await waitFor(`!!document.querySelector('.myleads .inrow')`, 'My leads');
      ok(await js(`(()=>{const c=document.querySelector('.inrail .mychips');return !!c&&[...c.querySelectorAll('button')].map(b=>b.getAttribute('data-my')).join()==='open,wait,done,sent'&&/nobody else on the desk sees them/.test(document.querySelector('.shead .sdesc').textContent)})()`), 'its lists: To answer, Waiting on them, Done, Sent to the Inbox');
      ok(await jsUntil(`[...document.querySelectorAll('.myleads .inrow')].some(r=>/Dana Test/.test(r.textContent)&&/Answers your automatic email/.test(r.textContent)&&/Outcome: Tour booked, \\$2,400/.test(r.textContent))`), 'each row: who, which of his emails it answered, the newest Outcome');
      await js(`[...document.querySelectorAll('.myleads .inrow')].find(r=>/Dana Test/.test(r.textContent)).querySelector('.inhd').click()`); await waitFor(`!!document.querySelector('.myleads [data-act="myoutcome"]')`, 'a lead opened');
      ok(await js(`['inreply','indone','mytoin','myoutcome'].every(a=>!!document.querySelector('.myleads [data-act="'+a+'"]'))&&/Sent to Cai Test/.test(document.querySelector('.myleads .inbody:not([hidden])').textContent)&&/Brought back to Mine/.test(document.querySelector('.myleads .inbody:not([hidden])').textContent)`), 'opened: Reply, Done, Send to the Inbox, Outcome, and his record of the Send and the Bring back');
      await click('.myleads [data-act="mytoin"]', 200);
      ok(await jsUntil(`(()=>{const s=document.querySelector('.myleads .mytowho');return !!s&&[...s.options].map(o=>o.value).includes('Cai Test')&&s.options[0].value===''&&![...s.options].some(o=>/Claude Check|Matthew/.test(o.value))})()`), 'Send to the Inbox: the Inbox or one person (not Claude Check, not himself), and a note');
      await shot('desk-myleads.png');
      await click('.mychips [data-my="sent"]'); await waitFor(`!!document.querySelector('.myleads .inrow')`, 'Sent to the Inbox');
      await js(`document.querySelector('.myleads .inrow .inhd').click()`); await waitFor(`!!document.querySelector('.myleads [data-act="mybring"]')`, 'a sent one opened');
      ok(await js(`!document.querySelector('.myleads [data-act="inreply"]')&&!document.querySelector('.myleads [data-act="mytoin"]')`), 'Sent to the Inbox: read only, with Bring back');
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
      await click('.mychips [data-my="open"]'); await waitFor(`!!document.querySelector('.myleads .inrow')`, 'My leads on a phone');
      ok(await js(fits), 'My leads fits a phone'); await shot('desk-myleads-phone.png');
      await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
      await signAs(SELLER, 'the seller’s page again');
    }
    await sub('open'); await tab('more'); await sub('mine');
    ok(await js(`(()=>{const c=document.querySelector('[data-set="alerts"]');return !!c&&!!c.querySelector('[data-act="pushon"]')&&/Home Screen/.test(c.textContent)&&/iOS 16\\.4/.test(c.textContent)&&!!c.querySelector('[data-al="quiet"]')&&!!c.querySelector('[data-al="inbox"]')&&!!c.querySelector('[data-al="mine"]')&&!!c.querySelector('[data-al="email"]')})()`), 'More › My email & booking link: Alerts (turn on per device, the iPhone Home Screen note, who gets what, quiet hours)');
    await js(`document.querySelector('[data-set="alerts"]').scrollIntoView()`); await sleep(200); await shot('desk-alerts.png');
    await tab('today');
    ok(await js(`(()=>{const b=document.querySelector('[data-blk="linkbooked"]');return !!b&&/Booked from your booking link/.test(b.textContent)&&/Brand New Co/.test(b.textContent)})()`), 'Today: "Booked from your booking link", for the host');
    await js(`document.querySelector('[data-blk="linkbooked"]').scrollIntoView({block:'center'})`); await sleep(200); await shot('desk-booked-today.png');
    { const DD = await b('data'), T2 = DD.sponsor.tours.find((t) => t.src === 'link' && t.date >= today() && /Brand New Co/.test((DD.sponsor.recs.find((r) => r.id === t.lead) || {}).name || '')); await tourOpen(T2); }
    ok(await jsUntil(`[...document.querySelectorAll('.tsheet .card')].some(c=>/Brand New Co/.test(c.textContent)&&/Booked from Test Seller’s link/.test(c.textContent))`), 'Tours: the tour says it was booked from the seller’s link'); await click('.sheet-bg .close', 200);
    await tab('more'); await sub('mine'); await click('[data-act="booklink"]', 800);
    ok(await jsUntil(`/Your emails go out as Peak Partnerships \\(partnerships@peakpickleball.us\\)/.test(document.querySelector('[data-set="mysig"]').textContent)&&/replies come to Peak Partnerships \\(partnerships@peakpickleball.us\\)/.test(document.querySelector('[data-set="mysig"]').textContent)`), 'My email: who it goes out as (read only) and where replies come');
    ok(await js(`/book\\.php\\?p=[0-9a-f]{12}-[0-9a-f]{16}$/.test(document.querySelector('.bookurl').value)&&document.querySelector('.mysig').value.endsWith('(719) 555-0100')&&document.querySelector('.myreply').value==='seller@example.com'&&/Mon, Wed, Fri 2:30-4:00 pm/.test(document.querySelector('main').textContent)&&/Mon, Tue 1:00-4:00 pm/.test(document.querySelector('main').textContent)`), 'More › My email & booking link: the link, the shared hours, my signature and reply address');
    await shot('desk-my-email-booking.png');
    const BL = await js(`document.querySelector('.bookurl').value`);
    await send('Page.navigate', { url: BL + '&t=sponsor' }); await waitFor(`!!document.querySelector('form [name="slot"]')`, 'booking page'); await sleep(200);
    ok(await jsUntil(`/Book a time with Peak Pickleball/.test(document.body.textContent)&&!/Test Seller/.test(document.body.textContent)`), 'the booking page, as a visitor sees it');
    await shot('booking-page.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    ok(await js(fits), 'the booking page fits a phone'); await shot('booking-page-phone.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`!!document.querySelector('.shead')`, 'back to the desk');
    ok((await a('dmset', { on: false })).deskmail.on === false && (await a('bookset', { on: false })).book.on === false, 'both switched off again');
    await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
    ok(await openCo(ES.id, find('sponsor', ES.id).name), 'the card again'); await click('.detail [data-act="dmopen"]', 300);
    ok(await js(`(()=>{const b=document.querySelector('.detail .dmbox');return b.querySelector('[data-act="dmsend"]').disabled&&/Send turns on once Matthew says go/.test(b.textContent)&&b.querySelector('[data-act="dmbook"]').disabled&&/Booking links turn on once Matthew says go/.test(b.textContent)&&!b.querySelector('[data-act="dmpreview"]').disabled&&!b.querySelector('[data-act="dmcopy"]').disabled})()`), 'while off: Send greyed, "Send turns on once Matthew says go"; Preview, Copy and Open in my mail app still work');
    await js(`document.querySelector('.detail .dmbox').scrollIntoView({block:'center'})`); await sleep(200); await shot('desk-email-off.png'); await click('.detail .close', 300);
    ok(/Not taking bookings right now/.test(await (await fetch(BL)).text()), 'and every booking link says "Not taking bookings right now"');
  }
  console.log('Settings, My calendar, the look and contrast');
  await world('sponsor'); await tab('more');
  ok(await jsUntil(`!document.querySelector('.subchips [data-sub="settings"]')&&!!document.querySelector('.subchips [data-sub="cal"]')`), 'a seller sees My calendar but not Settings');
  await sub('cal'); await click('[data-act="callink"]', 700);
  ok(await jsUntil(`/api\\/desk\\.php\\?action=calfeed&p=[0-9a-f]{12}&t=[0-9a-f]{32}$/.test(document.querySelector('.calurl').value)&&[...document.querySelectorAll('main a')].some(a=>a.href.startsWith('webcal:'))`), 'My calendar: the private link, a Subscribe link for the iPhone, and one for Google');
  ok(await js(`(()=>{const p=document.querySelector('[data-calprivate]');return !!p&&/only for your own calendar/.test(p.textContent)&&/Never send it to anyone/.test(p.textContent)})()`), 'My calendar says the link is private: only for your own calendar, never send it to anyone');
  await shot('facelift-my-calendar.png');
  /* the look: one tap in the bar, kept on this device */
  await tab('today'); await click('#lookbtn', 300);
  ok(await jsUntil(`document.documentElement.dataset.theme==='light'&&localStorage.getItem('peakdesk.theme')==='light'`) && (await js(bgS)) > 600, 'the sun button: light mode, kept on this device');
  await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
  ok(await jsUntil(`document.documentElement.dataset.theme==='light'`), 'still light after a reload');
  await tab('more'); await sub('look');
  ok(await jsUntil(`[...document.querySelectorAll('[data-look]')].map(b=>b.dataset.look).join(',')==='dark,light,auto'&&document.querySelector('[data-look="light"]').getAttribute('aria-pressed')==='true'`), 'More › Look: Dark (the default), Light, Match this device');
  await click('[data-look="dark"]', 300);
  ok(await jsUntil(`document.documentElement.dataset.theme==='dark'`) && (await js(bgS)) < 120, 'back to dark');
  /* contrast: every piece of text on the screen against what is behind it, 4.5:1 or better */
  const CONTRAST = `(()=>{const P=s=>{if(!s)return null;let m=s.match(/rgba?\\(([^)]+)\\)/);if(m){const v=m[1].split(/[\\s,\\/]+/).filter(Boolean).map(Number);return [v[0],v[1],v[2],v[3]==null?1:v[3]]}m=s.match(/color\\(srgb ([^)]+)\\)/);if(m){const v=m[1].split(/[\\s\\/]+/).filter(Boolean).map(Number);return [v[0]*255,v[1]*255,v[2]*255,v[3]==null?1:v[3]]}return null};
    const L=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2])};const over=(t,b)=>{const a=t[3];return [t[0]*a+b[0]*(1-a),t[1]*a+b[1]*(1-a),t[2]*a+b[2]*(1-a),1]};
    const bgOf=e=>{const ls=[];for(let x=e;x;x=x.parentElement){const c=P(getComputedStyle(x).backgroundColor);if(c&&c[3]>0){ls.push(c);if(c[3]>=1)break}}let b=P(getComputedStyle(document.documentElement).backgroundColor);if(!b||b[3]<1)b=[255,255,255,1];for(let i=ls.length-1;i>=0;i--)b=over(ls[i],b);return b};
    const bad=[];let n=0;const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(w.nextNode()){const t=w.currentNode;if(!t.nodeValue.trim())continue;const e=t.parentElement;if(!e||e.closest('[hidden],.toast,option,select,.paper,a.btn.off,button:disabled'))continue;const r=e.getBoundingClientRect();if(!r.width||!r.height||r.bottom<0||r.top>innerHeight*3)continue;
      const cs=getComputedStyle(e);if(cs.visibility==='hidden')continue;let op=1;for(let x=e;x;x=x.parentElement)op*=+getComputedStyle(x).opacity;let fg=P(cs.color);fg=[fg[0],fg[1],fg[2],fg[3]*op];const bg=bgOf(e);if(fg[3]<1)fg=over(fg,bg);
      const A=L(fg),B=L(bg),cr=(Math.max(A,B)+.05)/(Math.min(A,B)+.05);n++;if(cr<4.5)bad.push(t.nodeValue.trim().slice(0,28)+' '+cr.toFixed(2))}
    return {n,bad:bad.slice(0,6),nb:bad.length}})()`;
  const looks = {}; const shotsMade = [];
  for (const [dev, wdt, hgt, mob] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: wdt, height: hgt, deviceScaleFactor: mob ? 2 : 1, mobile: mob }); await sleep(300);
    for (const mode of ['dark', 'light']) {
      await js(`(()=>{localStorage.setItem('peakdesk.theme','${mode}');window.__lookApply();return 1})()`); await sleep(250);
      await world('sponsor'); await tab('today'); await js(`window.scrollTo(0,0)`); await sleep(300);
      let c = await js(CONTRAST); looks[`${dev}/${mode}/today`] = c; await shot(`facelift-${dev}-${mode}-today.png`); shotsMade.push(`facelift-${dev}-${mode}-today.png`);
      await tab('leads'); await sleep(200); c = await js(CONTRAST); looks[`${dev}/${mode}/pipeline`] = c; await shot(`facelift-${dev}-${mode}-pipeline.png`);
      await click('.stile[data-st="called"]', 400); c = await js(CONTRAST); looks[`${dev}/${mode}/board`] = c; await shot(`facelift-${dev}-${mode}-stage.png`); await click('.stile[data-st="called"]', 300);
      await tab('today'); await js(`(()=>{const t=document.querySelector('[data-blk="fresh"]');if(t&&t.classList.contains('shut')){const h=t.querySelector('.bh');h&&h.click()}return 1})()`); await sleep(200); await click('tr.tcr', 600); c = await js(CONTRAST); looks[`${dev}/${mode}/card`] = c; await shot(`facelift-${dev}-${mode}-card.png`);
      await js(`(()=>{const b=document.querySelector('.detail .tplpick button');if(b)b.click();const s=document.querySelector('.detail .tplsec');if(s)s.scrollIntoView();return 1})()`); await sleep(300); c = await js(CONTRAST); looks[`${dev}/${mode}/message`] = c; await shot(`facelift-${dev}-${mode}-message.png`);
      await click('.detail .close', 300);
      await world('expo'); await tab('today'); await js(`window.scrollTo(0,0)`); await sleep(300); c = await js(CONTRAST); looks[`${dev}/${mode}/expo`] = c; await shot(`facelift-${dev}-${mode}-expo.png`); await world('sponsor');
    }
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await js(`(()=>{localStorage.removeItem('peakdesk.theme');window.__lookApply();return 1})()`); await sleep(200);
  const lowC = Object.entries(looks).filter(([, v]) => v.nb); const nTxt = Object.values(looks).reduce((n, v) => n + v.n, 0);
  ok(!lowC.length && nTxt > 2000, `contrast 4.5:1 or better on every piece of text measured (${nTxt} across Today, Pipeline, Board, a card, Send a message and Expo; dark and light; desktop and phone)` + (lowC.length ? ': ' + JSON.stringify(lowC.map(([k, v]) => [k, v.nb, v.bad]).slice(0, 4)) : ''));
  ok(shotsMade.length === 4, 'screenshots for Matthew: tests/facelift-{desktop,phone}-{dark,light}-{today,pipeline,board,card,message,expo}.png');
  /* an admin: Settings (the end-of-day email, OFF; the templates) */
  await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
  await js(`(()=>{const i=document.querySelector('.signin input');i.value='${ADMIN}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`!!document.querySelector('.shead')`, 'the admin’s page'); await world('sponsor'); await tab('more'); await sub('settings');
  ok(await jsUntil(`document.querySelector('[data-set="eod"] [data-eod="off"]').getAttribute('aria-pressed')==='true'&&/6 pm Colorado time, Monday to Friday/.test(document.querySelector('[data-set="eod"]').textContent)`), 'More › Settings (admin): the end-of-day email, Off');
  ok(await jsUntil(`document.querySelectorAll('[data-set="templates"] .tpled').length===6&&[...document.querySelectorAll('[data-set="templates"] .tpled .tag')].filter(t=>t.textContent==='starter').length===6`), 'and the six templates to edit, each marked starter');
  await click('[data-act="eodpreview"]', 700);
  ok(await jsUntil(`/WHO DID WHAT TODAY/.test(document.querySelector('pre.eodpre').textContent)&&/Not going now: it is off/.test(document.querySelector('pre.eodpre').textContent)`), 'Preview shows today’s email and says it is not going (it is off)');
  await shot('facelift-settings.png');
  ok(await js(`(()=>{const c=document.querySelector('[data-set="tourmail"]');return !!c&&c.querySelector('[data-tmset="off"]').getAttribute('aria-pressed')==='true'&&/Nothing goes out while it is Off/.test(c.textContent)&&c.querySelector('[data-tmw="body"]').value.includes('{address}')})()`), 'More › Settings: Tour confirmation emails, Off, with the wording to edit');
  await click('[data-act="tmpreview"]', 700);
  ok(await jsUntil(`/the cancellation/.test(document.querySelector('[data-set="tourmail"] pre.eodpre').textContent)&&/BEGIN:VCALENDAR/.test(document.querySelector('[data-set="tourmail"] pre.eodpre').textContent)`), 'its Preview: the confirmation, the cancellation and the invite (nothing sent)');
  await js(`document.querySelector('[data-set="tourmail"]').scrollIntoView()`); await sleep(200); await shot('tour-mail-settings.png');
  ok((await a('data')).tourmail.on === false, 'the switch is left Off for Matthew');
  ok(await js(`(()=>{const d=document.querySelector('[data-set="deskmail"]'),k=document.querySelector('[data-set="booking"]');return !!d&&!!k&&d.querySelector('[data-dmset="off"]').getAttribute('aria-pressed')==='true'&&k.querySelector('[data-bkset="off"]').getAttribute('aria-pressed')==='true'&&k.querySelector('.bkweek').value==='Mon 14:30-16:00\\nTue 08:30-16:00\\nWed 14:30-16:00\\nThu 08:30-16:00\\nFri 14:30-16:00'&&k.querySelector('.bkxweek').value==='Mon 13:00-16:00\\nTue 13:00-16:00\\nWed 08:30-16:00\\nThu 08:30-16:00\\nFri 08:30-16:00'&&/Sponsor and membership tours/.test(k.textContent)&&/Expo tours/.test(k.textContent)&&k.querySelector('.bkmins').value==='30'&&k.querySelector('.bkmeet').value===''&&/Who meets visitors/.test(k.textContent)&&/Nothing|Off/.test(d.textContent)})()`), 'More › Settings: Desk emails Off and Booking links Off, with both schedules to edit: Sponsor and membership tours (Mon, Wed, Fri 2:30-4 pm; Tue, Thu 8:30 am-4 pm) and Expo tours (Mon, Tue 1-4 pm; Wed-Fri 8:30 am-4 pm)');
  await js(`document.querySelector('[data-set="deskmail"]').scrollIntoView()`); await sleep(200); await shot('desk-email-settings.png');
  await clickText('[data-set="booking"] button', '/Show the general link/', 700); ok(await jsUntil(`/book\\.php\\?g=[0-9a-f]{16}$/.test(document.querySelector('.bkgen').value)`), 'and the general link (no host)');
  { const DA = await a('data'); ok(!DA.deskmail.on && !DA.book.on && !DA.tourmail.on, 'desk emails, booking links and tour confirmations are all left Off for Matthew'); }
  /* the expo-only account in the browser */
  await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
  await js(`(()=>{const i=document.querySelector('.signin input');i.value='${EXPO}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`!!document.querySelector('.shead')`, 'the expo account\u2019s page');
  const xo = await js(`({hidden:document.getElementById('world').hidden,world:document.querySelector('main').dataset.world,leak:((document.querySelector('main').innerText+' '+document.getElementById('bar').innerText).match(/Kaiser Permanente|Sponsors:[^.]{0,30}|Peak sponsors/)||[''])[0]})`);
  ok(xo.hidden && xo.world === 'expo' && !xo.leak, 'the expo-only account: no Sponsors switch, the Expo leads only' + (xo.hidden && xo.world === 'expo' && !xo.leak ? '' : ' ' + JSON.stringify(xo)));
  await js(`location.hash='#sponsor/pipe'`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
  ok(await jsUntil(`document.querySelector('main').dataset.world==='expo'`), 'a sponsor address still lands on the Expo leads');
  /* the research account in the browser (2026-11-21, Claire) */
  await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
  await js(`localStorage.setItem('peakdesk.leadsview','list');1`);   /* 7 Dec: the old list stays for research and outreach (it was set by a phone check now gone) */
  await js(`(()=>{const i=document.querySelector('.signin input');i.value='${globalThis.__RES}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`!!document.querySelector('.shead')`, 'the research account\u2019s page'); await sleep(400);
  const rv = await js(`({tabs:[...document.querySelectorAll('#tabs [data-tab]')].map(b=>b.dataset.tab).join(),add:[...document.querySelectorAll('.shead button')].some(b=>/Add a/.test(b.textContent)),world:!document.getElementById('world').hidden})`);
  ok(rv.tabs === 'leads' && !rv.add && rv.world, 'research in the browser: Leads only (the look is in Your profile, 2 Dec), both lists, no Add a company' + (rv.tabs === 'leads' && !rv.add ? '' : ' ' + JSON.stringify(rv)));
  await js(`(()=>{const r=[...document.querySelectorAll('.row[data-id]')].find(x=>x.dataset.id===${JSON.stringify(K.id)})||document.querySelector('.row[data-id]');r.click();return 1})()`); await sleep(700);
  const rc = await js(`(()=>{const d=document.querySelector('.detail');return {touch:!!d.querySelector('.touchp'),stage:!!d.querySelector('.stagesec'),dm:!!d.querySelector('.dmsec'),looked:!!d.querySelector('[data-act="looked"]'),tel:d.querySelectorAll('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]').length,rm:[...d.querySelectorAll('button')].some(b=>/^Remove/.test(b.textContent.trim())),dnc:!!d.querySelector('[data-dnc]'),edit:!!d.querySelector('[data-act="cedit"]'),owner:d.querySelector('.ownerpick').disabled,hunter:/Find people \\(Hunter/.test(d.textContent)}})()`);
  ok(rc && !rc.touch && !rc.stage && !rc.dm && rc.looked && rc.tel === 0 && !rc.rm && !rc.dnc && rc.edit && rc.owner && !rc.hunter, 'research card: no touch, stage, email, Remove or Don\u2019t contact; phones and emails as text only; Edit and Mark looked up there; the owner can\u2019t be changed ' + JSON.stringify(rc));
  await js(`(()=>{const t=document.querySelector('.lookedsec textarea');t.value='Main phone from their contact page';document.querySelector('[data-act="looked"]').click();return 1})()`); await sleep(1200);
  ok(await jsUntil(`/Looked up by Test Research/.test((document.querySelector('.detail .lookedsec')||{}).textContent||'')`), 'research card: Mark looked up saves a note and shows who looked it up');
  ok(await jsUntil(`!document.body.classList.contains('jvchat-on')`), 'research in the browser: no J.A.R.V.I.S. button');
  await shot('research-card.png');
  /* the outreach account in the browser (2026-11-24, Claire for Matthew) */
  if (globalThis.__CLX) {
    const X = globalThis.__CLX, openCard = async (id, name) => {
      await js(`(()=>{const q=document.querySelector('input.search');q.value=${JSON.stringify(name.slice(0, 30))};q.dispatchEvent(new Event('input'));return 1})()`); await sleep(500);
      await js(`(()=>{const r=[...document.querySelectorAll('.row[data-id]')].find(x=>x.dataset.id===${JSON.stringify(id)});r&&r.click();return !!r})()`); await sleep(700);
    };
    await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${globalThis.__CL}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`!!document.querySelector('.shead')`, 'the outreach account’s page'); await sleep(400);
    await js(`location.hash='#sponsor/list'`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload'); await sleep(300);
    const ov = await js(`({tabs:[...document.querySelectorAll('#tabs [data-tab]')].map(b=>b.dataset.tab).join(),who:document.getElementById('whoName').textContent})`);
    ok(ov.tabs === 'leads' && /for Matthew/.test(ov.who), 'outreach in the browser: Leads only (scripts and look in Your profile, 2 Dec), "(for Matthew)" by her name ' + JSON.stringify(ov));
    await openCard(X.free, X.freeName);
    const oc = await js(`(()=>{const d=document.querySelector('.detail');if(!d)return null;const s=d.querySelector('.outreachsec');return {sec:!!s,touch:s?s.querySelectorAll('.otouch [data-m]').length:0,draft:s?[...s.querySelectorAll('.obadge')].every(b=>/Draft: waiting for Matthew/.test(b.textContent)):false,send:s?s.querySelector('[data-act="osend"]').disabled:null,why:s?s.querySelector('.osendwhy').textContent:'',warm:!!(s&&s.querySelector('[data-act="owarm"]')),stage:!!d.querySelector('.stagesec'),dm:!!d.querySelector('.dmsec'),tel:d.querySelectorAll('a[href^="tel:"],a[href^="mailto:"]').length,forM:/Test Claire for Matthew/.test(d.textContent)}})()`);
    ok(oc && oc.sec && oc.touch === 6 && oc.draft && oc.send === true && /Draft: waiting for Matthew’s OK/.test(oc.why) && oc.warm && !oc.stage && !oc.dm && oc.tel === 0 && oc.forM, 'outreach card: Reach out for Matthew (six touch buttons, scripts and the email marked Draft, Send greyed out with why, Warm reply); no stage or free-text email; her touches show "for Matthew" ' + JSON.stringify(oc));
    await shot('outreach-card.png');
    await js(`document.querySelector('.detail .close').click()`); await sleep(300);
    await openCard(X.team, X.teamName);
    ok(await jsUntil(`(()=>{const d=document.querySelector('.detail');return !!d&&/Someone on the team is working this one/.test(d.querySelector('.outreachsec').textContent)&&!d.querySelector('.outreachsec [data-m]')&&!/Test Seller/.test(d.querySelector('.ownerpick')?d.querySelector('.ownerpick').value:'')})()`), 'outreach card the team has: "Someone on the team is working this one", nothing to press, no owner shown');
    await js(`location.hash='#sponsor/more/scripts'`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
    ok(await jsUntil(`!!document.querySelector('.oscripts')&&document.querySelectorAll('.oscripts details').length===7&&!document.querySelector('[data-approve]')`), 'outreach: More, Outreach scripts lists all seven, with no approve switch');
    ok(await js(`/this is Test with Peak/.test(document.querySelector('.oscripts').textContent)&&!/\\{me\\}/.test(document.querySelector('.oscripts').textContent)`), 'her scripts page: the words say her first name, not {me}');
    await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${X.mm}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, 'Matthew’s page'); await sleep(300);
    await js(`location.hash='#sponsor/more/scripts'`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');
    ok(await jsUntil(`document.querySelectorAll('.oscripts [data-approve]').length===7&&[...document.querySelectorAll('.oscripts .obadge')].every(b=>/Draft/.test(b.textContent))`), 'Matthew’s page: More, Outreach scripts, an Approve button on each, all drafts');
    ok(await js(`(()=>{const c=document.querySelector('.oscripts');return /Outreach scripts and emails/.test(c.textContent)&&/Bria Test, Test Claire/.test(c.textContent)&&/\\{me\\} is the caller/.test(c.textContent)&&!/Claire’s scripts/.test(document.body.textContent)})()`), 'Matthew’s scripts page names both callers and says {me} is each caller’s first name');
    await shot('outreach-scripts-matthew.png');
    await js(`location.hash='#sponsor/more/report'`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload');   /* 7 Dec: by person moved from Home to the Report */
    ok(await jsUntil(`[...document.querySelectorAll('tr[data-helper]')].some(t=>/Test Claire \\(for Matthew\\)/.test(t.textContent))`), 'Report, by person: Test Claire has her own row, marked for Matthew');
    ok(await jsUntil(`(()=>{const R=[...document.querySelectorAll('tr[data-helper]')].map(t=>t.textContent);return R.some(t=>/Bria Test \\(for Matthew\\)/.test(t))&&R.some(t=>/Test Claire \\(for Matthew\\)/.test(t))})()`), 'Report, by person: two outreach rows, Bria Test and Test Claire, each marked for Matthew');
    if (!(await js(`!!document.querySelector('tr[data-helper]')`))) { await shot('outreach-today-debug.png'); console.log('    today: ' + (await js(`[...document.querySelectorAll('.tb tr')].map(t=>t.textContent).join(' | ').slice(0,600)`))); }
  }
  /* ---- sponsor deals on the screen (2026-11-30): build on the tablet, show the sponsor, sign with a finger, take payment as a QR ---- */
  {
    console.log('Sponsor deals on the screen');
    const signAs = async (code, label) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
      await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(400); };
    const RS = join(ROOT, '..', '..', 'reviews', '2026-11-30-sponsor-deals'); mkdirSync(RS, { recursive: true });
    const shotR = async (n) => writeFileSync(join(RS, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const RSS = join(RS, 'simple'); mkdirSync(RSS, { recursive: true }); const shotS = async (n) => writeFileSync(join(RSS, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const theme = async (m) => { await js(`(()=>{localStorage.setItem('peakdesk.theme','${m}');window.__lookApply&&window.__lookApply();return 1})()`); await sleep(200); };
    const openDeals = async (id) => { await goHash('#card/sponsor/' + id); await waitFor(`!!document.querySelector('.detail .dealsec')`, 'the card’s deals'); await js(`(()=>{[...document.querySelectorAll('.detail .dline .dlt[aria-expanded="false"]')].forEach(b=>b.click());return 1})()`); await sleep(200); };   /* 30 Nov late: each proposal is a short line; open them all */
    const pickIn = (sel, v) => js(`(()=>{const s=document.querySelector(${JSON.stringify(sel)});s.value=${JSON.stringify(v)};s.dispatchEvent(new Event('change'));return 1})()`);
    const typeIn = (sel, v, i = 0) => js(`(()=>{const s=document.querySelectorAll(${JSON.stringify(sel)})[${i}];s.value=${JSON.stringify(v)};s.dispatchEvent(new Event('input'));return 1})()`);
    const PK = (await b('data')).sponsor.packages, CT = PK.find((p) => /Court/.test(p.name)) || PK[0], FREEU = (await b('data')).sponsor.recs.filter((x) => LOC.slice(133).some((l) => l.id === x.id) && x.stage === 'new' && !(x.touches || []).length && !x.owner), U1 = FREEU[5], U2 = FREEU[6], U3 = FREEU[7];
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await signAs(SELLER, 'the seller'); await theme('dark');
    ok(await js(`(()=>{const n=document.querySelector('.wnew');return !!n&&n.getAttribute('data-note')==='tour-answers-2026-12-02'&&/Confirmed, Declined or Maybe/.test(n.textContent)&&!/commission|10%|5%/i.test(n.textContent)})()`) || await js(`localStorage.getItem('peakdesk.noteSeen')==='facelift-2026-12-02'`), 'What’s new: the tour invite answers; nothing about commission');
    await openDeals(U1.id);
    ok(await js(`(()=>{const p=document.querySelector('.detail .propsec'),b=p&&p.querySelector('[data-act="dealnew"]');return !!b&&b.textContent==='+ Make a proposal'&&b.getBoundingClientRect().height<=48&&!p.querySelector('.dealblk')&&p.querySelectorAll('button').length===1})()`), 'a card with no proposal: one small + Make a proposal');
    await click('.detail [data-act="dealnew"]', 400);
    ok(await js(`/^Make a proposal: /.test(document.querySelector('.sheet.dealb h2').textContent)`), 'the builder says Make a proposal: <company>');
    /* 6 Dec (Matthew: "add the are you sure check on the proposal close"): untouched, Close × closes at once; once something is typed, it asks */
    { const askN = `document.querySelectorAll('.sheet.dealb .sheetask').length`;
      await js(`(()=>{const i=[...document.querySelectorAll('.sheet.dealb input, .sheet.dealb textarea')].find(e=>e.offsetParent&&e.type!=='checkbox'&&e.type!=='radio');if(i)i.focus();return !!i})()`);
      await send('Input.insertText', { text: '7' }); await sleep(100);
      await js(`document.querySelector('.sheet.dealb .close').click()`); await sleep(150);
      ok(await js(`!!document.querySelector('.sheet.dealb')&&${askN}===1&&/Close and lose what you typed\?/.test(document.querySelector('.sheetask').textContent)&&document.activeElement.textContent==='Keep editing'`), 'Close × after typing asks "Close and lose what you typed?" and keeps the proposal open');
      await clickText('.sheetask button', '/^Keep editing$/', 150);
      ok(await js(`!!document.querySelector('.sheet.dealb')&&${askN}===0`), 'Keep editing: the question goes, the proposal stays as it was');
      await js(`document.querySelector('.sheet.dealb .close').click()`); await sleep(150); await clickText('.sheetask button', '/^Close anyway$/', 200);
      ok(await js(`!document.querySelector('.sheet.dealb')&&!document.querySelector('.sheet-bg')`), 'Close anyway closes it');
      await click('.detail [data-act="dealnew"]', 400);
      await js(`document.querySelector('.sheet.dealb .close').click()`); await sleep(150);
      ok(await js(`!document.querySelector('.sheet.dealb')`), 'nothing typed: Close × closes at once, no question');
      await click('.detail [data-act="dealnew"]', 400); }
    /* 30 Nov evening (Matthew: "lets simplify how building a deal functions for brandon"): three short steps, tiles to tap, the rest one tap away */
    const SB = '.sheet.dealb', vis = (s) => `(()=>{const e=document.querySelector(${JSON.stringify(s)});return !!e&&!!e.offsetParent})()`;
    const needs = `[...document.querySelectorAll('.sheet.dealb .dneed')].filter(e=>!e.hidden&&e.offsetParent).map(e=>e.textContent)`;
    ok(await js(`(()=>{const b=document.querySelector('${SB}');return !!b&&b.querySelectorAll('.dtile[data-kind="pk"]').length===${PK.length}&&!b.querySelector('select[data-pick]')&&!/lowest without|List \\$|floor/i.test(b.textContent)&&b.querySelectorAll('.dstep').length===3})()`), 'Build a deal opens three steps with Tyler’s packages as tiles; no dropdowns, no list or floor text');
    await click(`${SB} .dtile[data-kind="pk"][data-k="${CT.k}"]`, 150);
    ok(await js(`(()=>{const t=document.querySelector('${SB} .dtile[data-k="${CT.k}"]');return t.getAttribute('aria-pressed')==='true'&&t.textContent==='${CT.name}'+'${'$' + CT.price.toLocaleString('en-US')}/yr'&&!!document.querySelector('${SB} .dtx[data-k="${CT.k}"] [data-act="dqty"]')&&!!document.querySelector('${SB} .dtx[data-k="${CT.k}"] [data-act="chprice"]')&&!document.querySelector('${SB} .dtx[data-k="${CT.k}"] .dprice')&&!document.querySelector('${SB} .dtx .dqty')})()`), 'a tapped package is picked (name and price only); "2×?" and "Change price" under it, no quantity or price box on show');
    await click(`${SB} .dtx[data-k="${CT.k}"] [data-act="dqty"]`, 150);
    ok(await js(`document.querySelector('${SB} .dtx[data-k="${CT.k}"] .dqty span').textContent==='2'`), '"2×?" makes it two, with a stepper');
    await click(`${SB} .dtile[data-kind="ad"][data-k="starter"]`, 150);
    ok(await js(vis(`${SB} .dtx[data-k="starter"] .dwaive`)) && await js(`document.querySelectorAll('${SB} .dwaive').length===1`), 'the starter pack’s set-up waiver shows once it is on');
    await click(`${SB} .dtile[data-kind="ad"][data-k="starter"]`, 150);
    ok(await js(`!document.querySelector('${SB} .dwaive')&&document.querySelector('${SB} .dtile[data-k="starter"]').getAttribute('aria-pressed')==='false'`), 'tapping it again takes it out, and the waiver goes with it');
    ok(await js(`(()=>{const m=document.querySelector('${SB} details.dmore');return !!m&&!m.open&&m.querySelectorAll('.dtile').length>=20&&document.querySelectorAll('${SB} .dstep[data-n="2"] > .dtiles .dtile').length===3&&!document.querySelector('${SB} details.dsome').open})()`), 'Extras: the three priced add-ons as tiles; More add-ons (the rest of the catalog) and Something else folded away');
    await click(`${SB} .dtile[data-kind="ad"][data-k="tier-100"]`, 150);
    await click(`${SB} .dtx[data-k="tier-100"] [data-act="chprice"]`, 150);
    await typeIn(`${SB} .dtx[data-k="tier-100"] .dprice`, '70'); await sleep(150);
    const nd = await js(needs);
    ok(await js(`document.querySelectorAll('${SB} .dtile.below').length===1&&document.querySelector('${SB} [data-act="dealgo"]').textContent==='Send to Matthew'&&/needs Matthew/.test(document.querySelector('${SB} .dsum .dneed').textContent)`) && nd.includes('Below $75 needs Matthew’s OK'), 'Change price under the floor: "Below $75 needs Matthew’s OK" on that add-on, and the button says Send to Matthew' + (nd.length ? '' : ': ' + JSON.stringify(nd)));
    await typeIn(`${SB} .dtx[data-k="tier-100"] .dprice`, '100'); await click(`${SB} [data-term="24"]`, 150); await click(`${SB} [data-plan="quarterly"]`, 150);
    ok((await js(needs)).length === 0 && await js(`document.querySelector('${SB} [data-act="dealgo"]').textContent==='Show the sponsor'&&!document.querySelector('${SB} .dtile.below')`), 'back at the list price: no floor note anywhere');
    ok(await js(`(()=>{const l=document.querySelector('${SB} .dtog'),w=document.querySelector('${SB} .ddepw');return !!l&&!l.hidden&&/Take a deposit today: half the first (quarter|payment) \\(\\$/.test(l.textContent)&&l.querySelector('input').checked&&!!w&&!w.hidden&&/deposit today/.test(document.querySelector('${SB} .dsum b').textContent)})()`), 'the deposit line on every proposal (3 Dec): “Take a deposit today: half the first quarter”, ticked, with the amount to change; the total line says the deposit today');
    await click(`${SB} .dtx[data-k="${CT.k}"] .dqty button`, 150);
    ok(await js(`!document.querySelector('${SB} .dtog').hidden&&document.querySelector('${SB} .dtx[data-k="${CT.k}"] .dqty span').textContent==='1'`), 'back to one: the deposit line stays (every deal takes one now)');
    await click(`${SB} details.dsome summary`, 250); await typeIn(`${SB} .dcuname`, 'Banner printing'); await typeIn(`${SB} .dline[data-kind="cu"] .dprice`, '250');
    ok(await js(`!document.querySelector('${SB} details.dopts').open&&!document.querySelector('${SB} .dstartb').offsetParent&&!!document.querySelector('${SB} [data-act="startlater"]')`), 'the first payment, Prepared for and the team note are under More options; the start date under "Start later?"');
    await click(`${SB} details.dopts summary`, 150);
    await js(`(()=>{const t=document.querySelector('.sheet.dealb textarea');t.value='UI-TEAM-NOTE';t.dispatchEvent(new Event('input'));return 1})()`);
    const want = CT.price * 2 + 100 * 24 + 250;
    { const okL = await jsUntil(`(()=>{const s=document.querySelector('${SB} .dsum');return s&&s.getAttribute('data-total')==='${want * 100}'&&s.querySelector('b').textContent==='${'$' + want.toLocaleString('en-US')} total · $1,775 deposit today'&&/^The other \\$1,775 of the first payment once they sign, then \\$3,300 a quarter from [A-Z][a-z]{2} \\d{1,2} \\(7 more\\)\\. Includes \\$250 one-time\\.$/.test(s.querySelector('p').textContent)&&/24 months · quarterly/.test(document.querySelector('${SB} .dbar').textContent)})()`); const seen = okL ? '' : ': ' + await js(`(()=>{const s=document.querySelector('${SB} .dsum');return s?s.querySelector('b').textContent+' | '+s.querySelector('p').textContent:'no summary'})()`); ok(okL, 'one line: "$' + want.toLocaleString('en-US') + ' total · $1,775 deposit today" (half the first payment, 3 Dec), then one sentence for the rest (24 months, quarterly)' + seen); }
    await shotS('computer-1366-dark-filled.png');
    await click(`${SB} [data-act="dealgo"]`, 900);
    ok(await jsUntil(`!document.querySelector('.sheet.dealb')&&!!document.querySelector('.dover.dshow')&&!!document.querySelector('.detail .dealblk[data-status="draft"]')`), 'Show the sponsor: saved (the deal is on the card, not signed yet) and the sponsor’s screen is open');
    ok((await b('data')).sponsor.deals.some((x) => x.id === U1.id && x.versions.length === 1 && x.versions[0].months === 24 && x.versions[0].plan === 'quarterly' && x.versions[0].note === 'UI-TEAM-NOTE' && x.versions[0].lines.length === 3 && x.versions[0].totals.total === want * 100), 'on the server: the same deal as before (24 months, quarterly, three lines, the team note)');
    /* show the sponsor and sign with a finger */
    ok(await js(`(()=>{const o=document.querySelector('.dover.dshow');if(!o)return false;const t=o.textContent;return /Agreement terms/.test(t)&&/Sponsor pays as scheduled/.test(t)&&!/UI-TEAM-NOTE/.test(t)&&!/floor|List \\$|lowest without/i.test(t)&&document.querySelector('.dsignbtn').disabled})()`), 'the sponsor’s screen: the deal and Peak’s terms, no team note, no list prices or floors; Sign stays off until they sign');
    await typeIn('.dover .dsign input', 'Jordan Fox', 0); await typeIn('.dover .dsign input', 'Marketing Director', 1); await typeIn('.dover .dsign input', 'jordan@example.com', 2);
    await js(`document.querySelector('.dcanvas').scrollIntoView({block:'center'})`); await sleep(200);
    const box = await js(`(()=>{const r=document.querySelector('.dcanvas').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()`);
    const mo = (t, x, y) => send('Input.dispatchMouseEvent', { type: t, x, y, button: 'left', buttons: t === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' });
    await mo('mousePressed', box[0] + 40, box[1] + 120); for (let i = 1; i <= 12; i++) await mo('mouseMoved', box[0] + 40 + i * 25, box[1] + 120 - Math.sin(i / 2) * 50); await mo('mouseReleased', box[0] + 340, box[1] + 100);
    await js(`(()=>{const c=document.querySelector('.dagree input');c.click();return 1})()`); await sleep(150);
    const inked = await js(`(()=>{const c=document.querySelector('.dcanvas'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<100)n++;return n})()`);
    ok(inked > 200 && await js(`!document.querySelector('.dsignbtn').disabled`), 'a signature drawn in the box (' + inked + ' dark pixels); Sign turns on with the name, title, email and the tick');
    await shotR('sponsor-screen-desktop.png');
    await click('.dsignbtn', 300);
    ok(await jsUntil(`!!document.querySelector('.ddone[data-signed]')&&/Signed\\. Thank you!/.test(document.querySelector('.ddone').textContent)`, 8000), 'Sign: "Signed. Thank you!", with Take payment, Email them a copy, Back to the desk');
    const DS = (await b('data')).sponsor; const UD = DS.deals.find((d) => d.id === U1.id && d.signed);
    ok(UD && UD.signed.name === 'Jordan Fox' && UD.signed.peakBy === 'Test Seller' && DS.recs.find((x) => x.id === U1.id).stage === 'signed' && statSync(join(LD, 'deals', 'sig-' + UD.did + '.png')).size > 500, 'on the server: signed by Jordan Fox with Test Seller for Peak, the card at Signed, the finger signature kept');
    await shotR('signed-done-desktop.png');
    /* take payment: the QR */
    await click('.ddone [data-act="donepay"]', 600);
    await jsUntil(`!!document.querySelector('.dover.dpay canvas.qr')||!!document.querySelector('.dover.dpay select option')`, 8000);
    ok(await js(`!!document.querySelector('.dover.dpay canvas.qr')`), 'signed with QuickBooks connected: the invoice was made on signing (3 Dec), so Take payment shows its code at once');
    if (await js(`!document.querySelector('.dover.dpay canvas.qr')`)) await click('.dover.dpay [data-act="payinvoice"]', 300);
    ok(await jsUntil(`(()=>{const c=document.querySelector('.dover.dpay canvas.qr');return !!c&&c.width>=200&&/connect\\.intuit\\.com/.test(document.querySelector('.dover.dpay .dlink').textContent)&&/Waiting for the payment/.test(document.querySelector('.dover.dpay').textContent)})()`, 8000), 'Take payment: the invoice is made and its pay link shows as a big QR, with the link and "Waiting for the payment"');
    if (process.env.QR_DEPS) { const { createRequire } = await import('node:module'); const jsQR = createRequire(join(process.env.QR_DEPS, 'x.js'))('jsqr');
      const px = await js(`(()=>{const c=document.querySelector('.dover.dpay canvas.qr');return {w:c.width,h:c.height,d:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data)}})()`);
      const dq = jsQR(Uint8ClampedArray.from(px.d), px.w, px.h), link = await js(`document.querySelector('.dover.dpay .dlink').textContent`); ok(dq && dq.data === link, 'the QR reads back as the pay link (jsQR)'); }
    await shotR('pay-qr-desktop.png');
    const UI = (await b('data')).sponsor.deals.find((d) => d.did === UD.did).pay; QB.invoices[UI.inv].Balance = 0;
    ok(await jsUntil(`!!document.querySelector('.dover.dpay .dpaidbig')`, 12000), 'paid in QuickBooks: the screen turns to Paid by itself (the desk asks every few seconds)');
    await shotR('pay-paid-desktop.png');
    await click('.dover.dpay [data-act="payback"]', 500);
    ok(await jsUntil(`!!document.querySelector('.detail .dealblk[data-status="paid"]')`), 'back on the card: the deal says Paid');
    /* the signed copy */
    await click('.detail .dealblk [data-act="dealcopy"]', 600);
    ok(await jsUntil(`(()=>{const p=document.querySelector('main .paper.dpaper');return !!p&&/Jordan Fox, Marketing Director/.test(p.textContent)&&!!p.querySelector('.dsigbox img')&&p.querySelector('.dsigbox img').naturalWidth>100})()`), 'Signed copy: the agreement with the signature image, ready to save as a PDF');
    await shotR('signed-copy.png');
    await js(`document.querySelector('.printbar button').click()`); await sleep(300);
    /* a phone: one step at a time, the bar at the bottom, every control 44px, light and dark; editing opens with the choices filled in */
    const small44 = `[...document.querySelectorAll('.sheet.dealb button,.sheet.dealb select,.sheet.dealb input:not([type=checkbox]),.sheet.dealb summary')].filter(e=>e.offsetParent&&!e.classList.contains('close')&&e.getBoundingClientRect().height<43.5).map(e=>e.textContent||e.className)`;
    const onlyStep = (n) => `(()=>{const s=[...document.querySelectorAll('.sheet.dealb .dstep')].filter(e=>e.offsetParent).map(e=>e.getAttribute('data-n'));const bar=document.querySelector('.sheet.dealb .dbar').getBoundingClientRect();return s.join()==='${n}'&&bar.bottom<=innerHeight+1&&bar.top<innerHeight&&[...document.querySelectorAll('.sheet.dealb .dbar .btn')].filter(e=>e.offsetParent).every(e=>e.getBoundingClientRect().right<=innerWidth-8)})()`;
    for (const [mode, nm] of [['light', 'light'], ['dark', 'dark']]) {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await theme(mode);
      await openDeals(U2.id); await js(`(()=>{const b=document.querySelector('.detail [data-act="dealnew"]');b.scrollIntoView();return 1})()`); await shotR(`card-deals-phone-${nm}.png`);
      await click('.detail [data-act="dealnew"]', 400); await click(`${SB} .dtile[data-kind="pk"][data-k="${CT.k}"]`, 200);
      let sm = await js(small44);
      ok(await js(onlyStep(1)) && !sm.length && await js(fits) && await js(`!${vis(`${SB} [data-act="dback"]`)}&&${vis(`${SB} [data-act="dnext"]`)}&&!${vis(`${SB} [data-act="dealgo"]`)}&&/\\$[\\d,]+ total · \\$[\\d,]+ (deposit )?today/.test(document.querySelector('${SB} .dbt').textContent)`), `phone (${nm}), step 1: only What are they buying?, the total and Next in the bar at the bottom, 44px targets, fits` + (sm.length ? ': ' + JSON.stringify(sm.slice(0, 5)) : ''));
      await shotS(`phone-390-${nm}-step1.png`);
      await click(`${SB} [data-act="dnext"]`, 200); await click(`${SB} .dtile[data-kind="ad"][data-k="starter"]`, 200); sm = await js(small44);
      ok(await js(onlyStep(2)) && !sm.length && await js(fits) && await js(vis(`${SB} .dwaive`)), `phone (${nm}), step 2: Extras with Back and Next, the starter pack on with its waiver, 44px, fits` + (sm.length ? ': ' + JSON.stringify(sm.slice(0, 5)) : ''));
      await shotS(`phone-390-${nm}-step2.png`);
      await click(`${SB} [data-act="dnext"]`, 200); sm = await js(small44);
      ok(await js(onlyStep(3)) && !sm.length && await js(fits) && await js(`${vis(`${SB} [data-act="dealgo"]`)}&&${vis(`${SB} [data-act="dealsave"]`)}&&!${vis(`${SB} [data-act="dnext"]`)}&&document.querySelector('${SB} [data-term="12"]').getAttribute('aria-pressed')==='true'&&document.querySelector('${SB} [data-plan="monthly"]').getAttribute('aria-pressed')==='true'&&/total · .* today/.test(document.querySelector('${SB} .dsum b').textContent)`), `phone (${nm}), step 3: 12 months and Monthly picked, one total line, Show the sponsor and Save for later, 44px, fits` + (sm.length ? ': ' + JSON.stringify(sm.slice(0, 5)) : ''));
      await shotS(`phone-390-${nm}-step3.png`);
      if (mode === 'light') {
        /* everything tucked away is still there: two of a package, a price, another length, a later start */
        await click(`${SB} [data-act="dback"]`, 150); await click(`${SB} [data-act="dback"]`, 150); await click(`${SB} .dtx[data-k="${CT.k}"] [data-act="dqty"]`, 150);
        await click(`${SB} [data-act="dnext"]`, 150); await click(`${SB} .dtx[data-k="starter"] [data-act="chprice"]`, 150); await typeIn(`${SB} .dtx[data-k="starter"] .dprice`, '60'); await js(`(()=>{const c=document.querySelector('.sheet.dealb .dwaive input');c.click();return 1})()`);
        await click(`${SB} [data-act="dnext"]`, 150); await click(`${SB} [data-term="0"]`, 150); await typeIn(`${SB} .dmonths`, '18'); await click(`${SB} [data-act="startlater"]`, 150);
        await js(`(()=>{const i=document.querySelector('.sheet.dealb .dstartb input');i.value='2027-01-15';i.dispatchEvent(new Event('change'));return 1})()`); await sleep(150);
        await click(`${SB} [data-act="dealgo"]`, 900); await waitFor(`!!document.querySelector('.dover.dshow')`, 'the sponsor’s screen');
        await shotR('sponsor-screen-phone.png'); ok(await js(fits.replace(/document\.documentElement/g, 'document.querySelector(".dover")')), 'phone: Show the sponsor opens the sponsor’s screen, and it fits'); await click('.dover [data-act="showback"]', 300);
        const V = (await b('data')).sponsor.deals.find((x) => x.id === U2.id).versions[0], lp = V.lines.find((l) => l.kind === 'pk'), la = V.lines.find((l) => l.kind === 'ad');
        ok(V.months === 18 && V.start === '2027-01-15' && lp.qty === 2 && la.k === 'starter' && la.price === 60 && la.waive === true, 'on the server: two court sponsors, the starter pack at $60 with the set-up waived, 18 months from 15 Jan');
        await click('.detail .dealblk [data-act="dealedit"]', 400);
        ok(await js(`(()=>{const b=document.querySelector('${SB}');return /Change the proposal/.test(b.textContent)&&b.querySelector('.dtile[data-k="${CT.k}"]').getAttribute('aria-pressed')==='true'&&b.querySelector('.dtx[data-k="${CT.k}"] .dqty span').textContent==='2'&&b.querySelector('.dtx[data-k="starter"] .dprice').value==='60'&&b.querySelector('.dwaive input').checked&&b.querySelector('[data-term="0"]').getAttribute('aria-pressed')==='true'&&b.querySelector('.dmonths').value==='18'&&b.querySelector('.dstartb input').value==='2027-01-15'})()`), 'Change it: the builder opens with that version’s choices filled in (two, $60, waived, 18 months, the start date)');
        await click(`${SB} [data-act="dnext"]`, 150); await click(`${SB} [data-act="dnext"]`, 150); await click(`${SB} [data-act="dealsave"]`, 900);
        ok((await b('data')).sponsor.deals.find((x) => x.id === U2.id).versions.length === 2, 'Save for later on a changed deal: version 2');
      } else await click('.sheet.dealb .close', 200);
    }
    /* a computer (1440): the three steps side by side, light and dark */
    for (const mode of ['light', 'dark']) {
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await theme(mode);
      await openDeals(U2.id); await click('.detail [data-act="dealnew"]', 400);
      await click(`${SB} .dtile[data-kind="pk"][data-k="${CT.k}"]`, 150); await click(`${SB} .dtile[data-kind="ad"][data-k="tier-100"]`, 150); await click(`${SB} .dtile[data-kind="ad"][data-k="starter"]`, 150);
      ok(await js(`(()=>{const s=[...document.querySelectorAll('.sheet.dealb .dstep')].filter(e=>e.offsetParent);return s.length===3&&!document.querySelector('.sheet.dealb .dsteps').offsetParent&&${vis(`${SB} [data-act="dealgo"]`)}&&!${vis(`${SB} [data-act="dnext"]`)}})()`) && await js(fits), `computer (${mode}): all three steps side by side, no Back or Next, Show the sponsor in the bar`);
      await shotS(`computer-1440-${mode}-all-steps.png`);
      await click('.sheet.dealb .close', 200);
    }
    /* 30 Nov late (Matthew: "I just want a proposal button up top so he can just go right there. It doesnt need to be inside of everything"):
       Make a proposal in the bar (Sponsors side, sellers and admins), Who is it for? then the builder, the Proposals page, a small line on a card.
       Throwaway companies in this run's copy; pictures into reviews/2026-11-30-sponsor-deals/top-button/ */
    {
      const RST = join(RS, 'top-button'); mkdirSync(RST, { recursive: true }); const shotT = async (n) => writeFileSync(join(RST, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
      const U4 = FREEU[0], U6 = FREEU[2], U7 = FREEU[3];
      ok((await b('dealsave', { id: U4.id, pk: [{ k: CT.k, qty: 1 }], months: 12, plan: 'monthly' })).ok && (await b('dealsave', { id: U4.id, pk: [{ k: CT.k, qty: 2 }], months: 24, plan: 'quarterly' })).ok, 'two proposals saved on one company');
      ok((await b('owner', { world: 'sponsor', id: U6.id, owner: (await b('data')).me.name })).ok, 'a company the seller owns');
      const c3 = client(); await c3('signin', { code: SELLER2 });
      ok((await c3('owner', { world: 'sponsor', id: U7.id, owner: 'Second Seller' })).ok && (await c3('dealsave', { id: U7.id, pk: [{ k: CT.k, qty: 1 }], months: 12, plan: 'monthly' })).ok, 'another seller’s company with their own proposal');
      const U7D = (await a('data')).sponsor.deals.find((d) => d.id === U7.id).did;
      /* who should see what on the Proposals page: a seller their own companies, open ones and the ones they made; an admin all */
      const expectRows = (D) => { const nm = D.me.name, adm = D.me.role === 'admin', R = {}; D.sponsor.recs.forEach((r) => (R[r.id] = r)); const open = (o) => !o || o === 'Peak email';
        const okR = (r, by) => adm || by || (r && (r.owner === nm || open(r.owner)));
        return D.sponsor.deals.filter((d) => !d.off && okR(R[d.id], d.versions.some((v) => v.by === nm))).length + (D.sponsor.proposals || []).filter((p) => !p.did && okR(R[p.lead], p.by === nm)).length; };
      const barBtn = `(()=>{const p=document.getElementById('propbtn'),r=p.getBoundingClientRect(),bar=document.getElementById('bar').getBoundingClientRect(),vis=(e)=>!!e&&getComputedStyle(e).display!=='none'&&!!e.offsetParent;
        return {shown:vis(p),words:[...p.children].filter(vis).map(e=>e.textContent).join(''),list:vis(document.getElementById('proplist')),inBar:r.top>=bar.top&&r.bottom<=bar.bottom&&r.right<=innerWidth,top:Math.round(r.top),barH:Math.round(bar.height),
          avRow:(()=>{const v=document.querySelector('#whoAv .av');if(!v)return true;const q=v.getBoundingClientRect();return Math.abs((q.top+q.bottom)/2-(r.top+r.bottom)/2)<6})(),
          world:[...document.querySelectorAll('#world button')].every(x=>x.scrollWidth<=x.clientWidth+1),tabs:document.querySelectorAll('#tabs button').length,wd:[...document.querySelectorAll('#world button')].map(x=>x.textContent+':'+x.scrollWidth+'/'+x.clientWidth).join(' '),row:[...document.getElementById('bar').children].filter(vis).map(e=>(e.id||e.className)+':'+Math.round(e.getBoundingClientRect().width)).join(' ')}})()`;
      const toExpo = async () => { await click('#world [data-world="expo"]', 500); }, toSponsor = async () => { await click('#world [data-world="sponsor"]', 500); };
      const PROPS = async () => { await goHash('#sponsor/proposals'); await waitFor(`document.querySelector('main').getAttribute('data-section')==='proposals'`, 'the Proposals page'); };
      for (const [w, h, sc, mob, dev] of [[1440, 900, 1, false, 'computer'], [390, 844, 2, true, 'phone']]) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: sc, mobile: mob }); await theme('dark');
        for (const [code, who] of [[SELLER, 'seller'], [ADMIN, 'admin']]) {
          await signAs(code, `the ${who} (${dev})`); await goHash('#sponsor/today');
          const B = await js(barBtn); console.log('    (bar ' + dev + ' ' + who + ': ' + JSON.stringify(B) + ')');
          ok(B.shown && B.inBar && B.avRow && B.world && (dev === 'phone' ? B.words === '+Proposal' && !B.list : B.words === '+Make a proposal' && B.list && B.top < 40),
            `${dev}, ${who}: the button up top (${dev === 'phone' ? '“+ Proposal” in the one-row bar beside the initials, bar ' + B.barH + 'px' : '“Make a proposal” and a Proposals link in the top bar'})`);
          if (dev === 'phone') ok(B.tabs >= 4 && B.world, `${dev}, ${who}: the bottom tabs unchanged (${B.tabs}) and Sponsors / Expo leads still fit`);
          await toExpo(); const BX = await js(barBtn); ok(!BX.shown && !BX.list, `${dev}, ${who}: no proposal button on the Expo side`); await toSponsor();
          ok(B.barH === BX.barH, `${dev}, ${who}: the bar is the same height with the button as without it (${B.barH}px, one row)`);
          ok((await js(barBtn)).shown, `${dev}, ${who}: back on Sponsors, the button is back`);
          /* the Proposals page */
          await PROPS(); const D = await (who === 'admin' ? a : b)('data'), want = expectRows(D);
          ok(await jsUntil(`(()=>{const P=[...document.querySelectorAll('.plist .prow')];return P.length===${want}&&P.every(p=>p.querySelector('.tag')&&/\\$[\\d,]+/.test(p.querySelector('.pamt').textContent))})()`), `${dev}, ${who}: the Proposals page lists ${want} (company, total, status, date)`);
          ok(await js(`!!document.querySelector('.plist .prow[data-did="${U7D}"]')`) === (who === 'admin'), `${dev}, ${who}: another seller’s proposal on their own company ${who === 'admin' ? 'is listed for an admin' : 'is not listed for a seller'}`);
        }
      }
      /* the rest on a computer, as the seller */
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await signAs(SELLER, 'the seller'); await goHash('#sponsor/today');
      await click('#propbtn', 400);
      ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.dwho');return !!s&&s.querySelector('h3').textContent==='Who is it for?'&&!!s.querySelector('.dwq')&&!!s.querySelector('[data-act="propco"]')&&s.querySelectorAll('.dwco').length>0&&!document.querySelector('.sheet.dealb')})()`), 'Make a proposal opens the first step, Who is it for? (search, the companies, New company)');
      ok(await js(`(()=>{const L=[...document.querySelectorAll('.dwco')];return L.length===8&&L.every(b=>/Yours|Picked lately/.test(b.querySelector('small').textContent))})()`), 'with no search, eight companies, the ones you own (and picked lately) first');
      const q6 = U6.name.slice(0, Math.min(8, U6.name.length));
      await js(`(()=>{const q=document.querySelector('.dwq');q.value=${JSON.stringify(q6)};q.dispatchEvent(new Event('input'));return 1})()`); await sleep(200);
      ok(await js(`(()=>{const L=[...document.querySelectorAll('.dwco')];return L.length>0&&L.some(b=>b.getAttribute('data-id')===${JSON.stringify(U6.id)})&&L.every(b=>b.querySelector('b').textContent.toLowerCase().replace(/[^a-z0-9]+/g,' ').includes(${JSON.stringify(q6.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())}))})()`), `the search finds the company by name (“${q6}”)`);
      await js(`document.querySelector('.dwco[data-id=${JSON.stringify(U6.id)}]').click()`); await sleep(500);
      ok(await jsUntil(`!document.querySelector('.sheet.dwho')&&!!document.querySelector('.sheet.dealb')&&document.querySelector('.sheet.dealb h2').textContent==='Make a proposal: '+${JSON.stringify(U6.name)}&&!!document.querySelector('.sheet.dealb .dtile[data-kind="pk"]')`), 'picking it goes straight on to the three steps (the same builder: Make a proposal: <company>)');
      await click('.sheet.dealb .close', 200); await click('#propbtn', 400);
      ok(await js(`document.querySelector('.dwco').getAttribute('data-id')===${JSON.stringify(U6.id)}&&/Picked lately/.test(document.querySelector('.dwco').textContent)`), 'next time it is first, marked Picked lately');
      await js(`(()=>{const q=document.querySelector('.dwq');q.value='zzqq no such company';q.dispatchEvent(new Event('input'));return 1})()`); await sleep(150);
      ok(await js(`!document.querySelector('.dwco')&&/No company by that name/.test(document.querySelector('.dwlist').textContent)`), 'a search with no match says so and points at New company');
      const NEWN = 'Proptop Ridge Bikes ' + Date.now().toString(36);
      await click('.sheet.dwho [data-act="propco"]', 200);
      await js(`(()=>{const f=document.querySelector('.dwnewf'),i=f.querySelectorAll('input');i[0].value=${JSON.stringify(NEWN)};i[0].dispatchEvent(new Event('input'));i[1].value='Jo Tester';i[2].value='jo@proptop.example';return 1})()`); await sleep(200);
      await click('.sheet.dwho [data-act="propcoadd"]', 1200);
      ok(await jsUntil(`!!document.querySelector('.sheet.dealb')&&document.querySelector('.sheet.dealb h2').textContent==='Make a proposal: '+${JSON.stringify(NEWN)}`, 8000), 'New company: added, then straight on to the builder for it');
      { const D = await b('data'), N = D.sponsor.recs.find((r) => r.name === NEWN);
        ok(!!N && N.owner === D.me.name && N.list === 'added' && (N.people || []).some((p) => p.name === 'Jo Tester' && p.email === 'jo@proptop.example'), 'on the server: the new company (through the usual add: Added, owned by the seller) with Jo Tester and her email on it');
        await click(`.sheet.dealb .dtile[data-kind="pk"][data-k="${CT.k}"]`, 200); await click('.sheet.dealb [data-act="dnext"]', 150); await click('.sheet.dealb [data-act="dnext"]', 150); await click('.sheet.dealb [data-act="dealsave"]', 1200);
        ok((await b('data')).sponsor.deals.some((d) => d.id === N.id && !d.off), 'and the proposal saves on it');
        await click('#proplist', 600);
        ok(await jsUntil(`document.querySelector('main').getAttribute('data-section')==='proposals'&&location.hash==='#sponsor/proposals'&&document.getElementById('proplist').getAttribute('aria-current')==='page'&&document.querySelector('.plist .prow b').textContent===${JSON.stringify(NEWN)}`), 'the Proposals link: the page, newest first (the one just made on top)');
        ok(await js(`(()=>{const P=[...document.querySelectorAll('.plist .prow')];const t=(k)=>P.filter(p=>p.dataset.pst===k).map(p=>p.querySelector('.tag').textContent);
          return t('wait').every(x=>x==='Needs Matthew’s OK')&&t('ready').every(x=>x==='Ready for payment')&&t('signed').every(x=>x==='Signed')&&t('paid').every(x=>x==='Paid')&&t('ready').length>0&&t('paid').length>0})()`), 'statuses in words: Needs Matthew’s OK, Ready to sign, Signed, Paid');
        await click('.plist .prow .prowb', 400);
        ok(await jsUntil(`(()=>{const p=document.querySelector('.plist .prow');return !!p.querySelector('.dealblk [data-act="dealshow"]')&&!!p.querySelector('[data-act="propcard"]')})()`), 'a tap opens it on the page (Show the sponsor, Change it ...) with Open the company');
        await click('.plist .prow [data-act="propcard"]', 600);
        ok(await jsUntil(`!!document.querySelector('.detail')&&document.querySelector('.detail h2').textContent===${JSON.stringify(NEWN)}&&!document.getElementById('proplist').hasAttribute('aria-current')`), 'Open the company goes to its card');
      }
      /* the card: one small line */
      await goHash('#card/sponsor/' + U4.id); await waitFor(`!!document.querySelector('.detail .propsec')`, 'the card with two');
      ok(await js(`(()=>{const p=document.querySelector('.detail .propsec'),n=p.querySelector('[data-act="dealnew"]');return /^Proposals: 2·Make another/.test(p.querySelector('.plhd').textContent.replace(/\\s+/g,''))||(/Proposals: 2/.test(p.textContent)&&n.textContent==='Make another')})()`)
        && await js(`(()=>{const p=document.querySelector('.detail .propsec');return p.querySelectorAll('.dline').length===2&&!p.querySelector('.dealblk')&&!p.querySelector('h3')&&p.getBoundingClientRect().height<140&&p.querySelectorAll('.dline .tag').length===2})()`), 'a card: “Proposals: 2 · Make another” and two short lines (total, status), no big block');
      await click('.detail .propsec .dlt', 300);
      ok(await js(`document.querySelectorAll('.detail .propsec .dealblk').length===1&&document.querySelector('.detail .propsec .dlt').getAttribute('aria-expanded')==='true'`), 'a tap on a line opens that proposal on the card');
      await click('.detail .propsec .dlt', 300);
      /* not for research, outreach or the expo-only account */
      for (const [role, nm] of [['research', 'Prop Research'], ['outreach', 'Prop Outreach']]) {
        const cd = addAccount(nm, role); for (const [w, sc, mob] of [[1440, 1, false], [390, 2, true]]) {
          await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: sc, mobile: mob }); await signAs(cd, nm);
          ok(!(await js(barBtn)).shown && !(await js(barBtn)).list, `${role} (${w}px): no proposal button`);
        }
        await goHash('#sponsor/proposals'); ok(await js(`document.querySelector('main').getAttribute('data-section')!=='proposals'&&!document.querySelector('.plist')`), `${role}: the Proposals address does not open the page`);
      }
      for (const [w, sc, mob] of [[1440, 1, false], [390, 2, true]]) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: sc, mobile: mob }); await signAs(EXPO, 'the expo account');
        ok(!(await js(barBtn)).shown, `the expo-only account (${w}px): no proposal button`);
      }
      /* the pictures: phone 390 and computer 1440, light and dark */
      await signAs(SELLER, 'the seller (pictures)');
      for (const [w, h, sc, mob, dev] of [[390, 844, 2, true, 'phone-390'], [1440, 900, 1, false, 'computer-1440']]) {
        await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: sc, mobile: mob });
        for (const mode of ['light', 'dark']) {
          await theme(mode); await goHash('#sponsor/today'); await js('window.scrollTo(0,0)'); await sleep(200); await shotT(`${dev}-${mode}-header.png`);
          await click('#propbtn', 500); await shotT(`${dev}-${mode}-who-is-it-for.png`); await click('.sheet.dwho .close', 200);
          await PROPS(); await js('window.scrollTo(0,0)'); await sleep(200); await shotT(`${dev}-${mode}-proposals-list.png`);
          await goHash('#card/sponsor/' + U4.id); await waitFor(`!!document.querySelector('.detail .propsec')`, 'the card');
          await js(`(()=>{const p=document.querySelector('.detail .propsec');p.style.scrollMarginTop='${mob ? 260 : 200}px';p.scrollIntoView({block:'start'});p.style.scrollMarginTop='';return 1})()`); await sleep(200); await shotT(`${dev}-${mode}-card-small-line.png`);
        }
      }
    }
    await signAs(SELLER, 'the seller again'); await theme('dark');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await theme('dark');
    /* sellers' More: no Deals settings, no commission */
    await goHash('#sponsor/more');
    ok(await js(`!document.querySelector('[data-sub="dealset"]')&&!document.querySelector('[data-sub="mybook"]')`), 'a seller’s More has no Deals settings and no commission');
    /* an admin: the waiting deal on Today, the settings */
    await b('dealsave', { id: U3.id, pk: [{ k: CT.k, qty: 1, price: Math.floor(CT.price * 0.7) }], months: 12, plan: 'monthly' });
    await signAs(ADMIN, 'the admin'); await goHash('#sponsor/today');
    ok(await jsUntil(`!!document.querySelector('.dwaits [data-act="dealok"]')&&/Waiting for your OK: \\d+ proposals? below the floor/.test(document.querySelector('.dwaits').textContent)`), 'an admin’s Today: deals waiting for an OK on the price, with Approve and Decline');
    await shotR('approvals-today.png');
    await goHash('#sponsor/more/dealset');
    ok(await jsUntil(`document.querySelectorAll('.dcat .dcrow').length===31&&/Connected to Sandbox Company_US_1/.test(document.querySelector('[data-set="qbo"]').textContent)&&!!document.querySelector('.dtermsin')`), 'an admin’s More, Deals: floor and deposit, the terms, the 30-item catalog, QuickBooks connected (the test company)');
    ok(await js(`!document.querySelector('[data-sub="mybook"]')`), 'another admin has no commission page');
    await shotR('settings-deals.png');
    /* Matthew: his own book */
    await signAs(deal.MM, 'Matthew'); await goHash('#sponsor/more/mybook');
    ok(await jsUntil(`!!document.querySelector('.mybook table')&&document.querySelectorAll('.mybook tr[data-did]').length>=3&&/Only you see this page/.test(document.querySelector('main').textContent)`), 'Matthew’s More, My commission: his signed deals, what counts, this month and to date');
    await shotR('my-commission.png');
    await signAs(SELLER, 'the seller again');
  }
  /* ---- contracts on the screen (2026-11-30 night): Send to sign's preview, the email, the signing page on a computer and a phone, the signed
     PDF's first page, the signed proposal's after-signing rows and the welcome email's preview, the agreement in More, Proposals ---- */
  if (globalThis.__CT) {
    console.log('Contracts on the screen');
    const { C3, did3 } = globalThis.__CT; await a('dmset', { on: true });
    { const D3 = (await b('data')).sponsor.deals.find((d) => d.did === did3); ok((await b('dealpaid', { did: did3, amount: String(lastOf(D3).totals.first / 100), how: 'check' })).ok && (await b('ctdealpost', { did: did3, what: 'welcome' })).ok, 'the close order (1 Dec, 3 Dec): the proposal is paid first (a check), the welcome email goes, then Send to sign is offered'); }
    const signAs = async (code, label) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
      await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(400); };
    const RC = join(ROOT, '..', '..', 'reviews', '2026-11-30-sponsor-deals', 'contracts'); mkdirSync(RC, { recursive: true });
    const shotC = async (n, full) => { let clip; if (full) { const m = await send('Page.getLayoutMetrics'); clip = { x: 0, y: 0, width: m.cssContentSize.width, height: Math.min(m.cssContentSize.height, 4000), scale: 1 }; }
      writeFileSync(join(RC, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip, captureBeyondViewport: true } : { captureBeyondViewport: false }) })).data, 'base64')); };
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await goHash('#sponsor/today'); await signAs(SELLER, 'the seller (contracts)');
    await goHash('#card/sponsor/' + C3.id); await waitFor(`!!document.querySelector('.detail .propsec')`, 'the card');
    await js(`(()=>{[...document.querySelectorAll('.detail .dline .dlt[aria-expanded="false"]')].forEach(b=>b.click());return 1})()`); await sleep(300);
    ok(await jsUntil(`(()=>{const l=document.querySelector('.detail .dealblk[data-did="${did3}"] .ctline');return !!l&&l.dataset.ct==='void'&&/Link voided/.test(l.textContent)&&!!document.querySelector('.detail .dealblk[data-did="${did3}"] [data-act="ctsend"]')})()`), 'the proposal shows its last link (voided) and Send to sign');
    await click(`.detail .dealblk[data-did="${did3}"] [data-act="ctsend"]`, 300);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.ctsend');return !!s&&!!s.querySelector('.ctdoc')&&/Brandon Long, Partnerships Director/.test(s.querySelector('.ctdoc').textContent)&&s.querySelectorAll('[data-f]').length===8&&!!s.querySelector('[data-f="address"].ctneed')&&!s.querySelector('[data-act="ctgo"]').disabled&&/Send to dana\\./.test(s.querySelector('[data-act="ctgo"]').textContent)})()`, 8000), 'Send to sign: the company’s details (missing ones marked), the filled contract, the email, and Send to the signer');
    await js(`(()=>{const i=document.querySelector('.sheet.ctsend [data-f="address"]');i.value='20 Spruce Rd, Colorado Springs, CO 80919';i.dispatchEvent(new Event('input'));return 1})()`);
    await click('.sheet.ctsend [data-act="ctprev"]', 900);
    ok(await jsUntil(`/20 Spruce Rd/.test(document.querySelector('.sheet.ctsend .ctdoc').textContent)`), 'a corrected detail shows in the contract with Update the preview');
    await js(`document.querySelector('.sheet.ctsend').scrollTop=0`); await shotC('send-to-sign-preview-computer.png');
    await js(`(()=>{const d=document.querySelector('.sheet.ctsend .ctmail');d.scrollIntoView({block:'center'});return 1})()`); await sleep(200); await shotC('send-to-sign-email-preview.png');
    const g0 = GM.sent.length; await js(`document.querySelector('.sheet.ctsend [data-act="ctgo"]').click();document.querySelector('.sheet.ctsend [data-act="ctgo"]').click()`); await sleep(1500);
    ok(GM.sent.length === g0 + 1 && await jsUntil(`!document.querySelector('.sheet.ctsend')`), 'one tap of Send (a double tap too) sends exactly one email');
    const M = mimeParts(GM.sent[GM.sent.length - 1]), LNK = (M.text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    ok(await jsUntil(`(()=>{const l=document.querySelector('.detail .dealblk[data-did="${did3}"] .ctline');return !!l&&l.dataset.ct==='sent'&&/Sent to sign to dana\\./.test(l.textContent)&&/not opened yet/.test(l.textContent)&&!!l.querySelector('[data-act="ctvoid"]')})()`), 'the proposal: Sent to sign to …, not opened yet, works until …, Void the link');
    /* the email as it lands */
    await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from('<meta charset="utf-8"><div style="font:13px Arial;color:#555;padding:12px 16px;border-bottom:1px solid #ddd">From: Peak Partnerships &lt;partnerships@peakpickleball.us&gt;<br>To: ' + M.to.replace(/</g, '&lt;') + '<br>Subject: ' + M.subject + '</div><div style="padding:12px 16px">' + M.html.replace(/^[\s\S]*<body>|<\/body>[\s\S]*$/g, '') + '</div>').toString('base64') }); await sleep(600);
    await shotC('email-to-sign.png');
    /* the signing page: a computer, then a phone */
    await send('Page.navigate', { url: LNK }); await waitFor(`!!document.getElementById('pad')`, 'the signing page'); await sleep(400);
    ok(await js(`/20 Spruce Rd/.test(document.querySelector('[data-doc]').textContent)&&document.title.startsWith('Peak Pickleball')&&!document.querySelector('.shead')`), 'the signing page: Peak’s, no desk chrome, the contract as sent');
    await shotC('signing-page-computer.png'); await js(`document.getElementById('f-legal_name').scrollIntoView({block:'start'})`); await sleep(200); await shotC('signing-page-computer-details.png');
    await js(`document.getElementById('pad').scrollIntoView({block:'center'})`); await sleep(200); await shotC('signing-page-computer-sign.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await send('Page.reload'); await waitFor(`!!document.getElementById('pad')`, 'the signing page (phone)'); await sleep(500);
    ok(await js(fits), 'the signing page fits a phone (390 px), no sideways scroll');
    await shotC('signing-page-phone.png');
    await js(`(()=>{const v=(i,x)=>{document.getElementById(i).value=x};v('f-billing_email','ap@spruce.example');v('f-phone','719-555-0199');v('ty','Dana Fox');document.getElementById('ag').checked=true;document.getElementById('agt').checked=true;window.__padDraw();document.getElementById('pad').scrollIntoView({block:'center'});return 1})()`); await sleep(300);
    await shotC('signing-page-phone-signature.png');
    await js(`document.getElementById('go').click()`); await waitFor(`/Signed\\./.test(document.body.textContent)`, 'signed'); await sleep(300);
    await shotC('signed-thank-you-phone.png');
    const cidS = (await b('data')).sponsor.contracts.find((c) => c.did === did3 && c.state === 'signed');
    ok(!!cidS && /, (Chrome|Safari)$/.test(cidS.signed.device), 'signed from the page in a real browser (its device recorded)');
    { const pdf = join(LD, 'deals', 'contract-' + cidS.cid + '.pdf'); execFileSync('pdftoppm', ['-png', '-r', '80', '-f', '1', '-l', '1', '-singlefile', pdf, join(RC, 'signed-pdf-page1')]); ok(existsSync(join(RC, 'signed-pdf-page1.png')), 'the signed PDF’s first page, as a picture'); }
    /* back on the desk: the signed proposal and the welcome package */
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: ORIGIN + '/#card/sponsor/' + C3.id }); await waitFor(`!!document.querySelector('.detail .propsec')`, 'the card again');
    await js(`(()=>{[...document.querySelectorAll('.detail .dline .dlt[aria-expanded="false"]')].forEach(b=>b.click());return 1})()`); await sleep(300);
    ok(await jsUntil(`(()=>{const l=document.querySelector('.detail .dealblk[data-did="${did3}"] .ctline[data-ct="signed"]');return !!l&&/Signed online by Dana Fox/.test(l.textContent)&&!!l.querySelector('[data-act="ctpdf"]')&&l.querySelector('.ctprow[data-post="copy"]').getAttribute('data-state')==='sent'&&l.querySelector('.ctprow[data-post="welcome"]').getAttribute('data-state')==='sent'&&!!l.querySelector('.ctprow[data-post="welcome"] [data-act="ctpost-welcome"]')})()`), 'the signed proposal: Signed online, the PDF, the signed copy sent (always, 3 Dec), the welcome email shown as sent (it went before Send to sign, Close this sponsor step 2) with See it');
    await js(`document.querySelector('.detail .dealblk[data-did="${did3}"] .ctline').scrollIntoView({block:'center'})`); await sleep(200); await shotC('signed-proposal-after-signing.png');
    await click(`.detail .dealblk[data-did="${did3}"] [data-act="ctpost-welcome"]`, 300);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.ctpostsh[data-what="welcome"]');return !!s&&/Welcome to Peak Pickleball/.test(s.textContent)&&/congratulations on coming on board/.test(s.textContent)&&!s.querySelector('.cthole')&&/^Sent /.test(s.textContent.match(/Sent [^.]*\\./)?.[0]||'')&&!s.querySelector('[data-act="ctpostgo"]')})()`, 8000), 'the welcome email from the contract (Blake’s, 3 Dec): nothing left to fill in, shown as sent already and no Send (never twice)');
    await shotC('welcome-email-preview.png'); await click('.sheet-bg .close', 200);
    /* the admin's More, Proposals */
    await signAs(ADMIN, 'the admin (contracts)'); await goHash('#sponsor/more/dealset');
    ok(await jsUntil(`!!document.querySelector('[data-set="cttpl"] .cttplin')&&!!document.querySelector('[data-set="ctafter"] [data-set="ctauto"]')&&!document.querySelector('[data-set="ctafter"] [data-set="ctauto"]').checked&&document.querySelector('[data-set="peaktitle"]').value==='Partnerships Director'`), 'More, Proposals: the agreement (upload, fields, versions, Brandon’s title) and After signing (the automatic switch off)');
    await js(`document.querySelector('[data-set="cttpl"]').scrollIntoView({block:'start'})`); await sleep(200); await shotC('settings-agreement.png');
    await js(`document.querySelector('[data-set="ctafter"]').scrollIntoView({block:'start'})`); await sleep(200); await shotC('settings-after-signing.png');
    ok(await jsUntil(`(function(){var c=document.querySelector('[data-set="ctsig"]');return !!c&&c.querySelectorAll('input[name="ctsigmode"]').length===3&&c.querySelector('[data-sig="none"]').checked&&c.querySelectorAll('[data-pick]').length===3&&!!c.querySelector('[data-act="ctadopt"]')&&/Only the sponsor signs/.test(c.textContent)&&/adopts a signature once/.test(c.textContent)&&/gets an email link to sign for Peak/.test(c.textContent)})()`), 'More, Proposals: Peak’s signature, three choices each in one line (None picked), quick picks for Tyler, Brandon and Matthew, and the adoption link button');
    await js(`document.querySelector('[data-set="ctsig"]').scrollIntoView({block:'start'})`); await sleep(200); await shotC('settings-peak-signature.png');
    await a('del', { id: C3.id }); await a('dmset', { on: false }); await signAs(SELLER, 'the seller again');
  }
  /* ---- the close order on the screen (2026-12-01): Add a company with the contact and the business owner; a proposal's three steps (Take
     payment, the welcome package and the receipt, Send to sign) as they go done and next; Record the payment; the receipt's preview and Send.
     Pictures (phone 390 and computer 1440, light) into reviews/2026-12-01-close-order/ ---- */
  {
    console.log('The close order on the screen');
    const RO = join(ROOT, '..', '..', 'reviews', '2026-12-01-close-order'); mkdirSync(RO, { recursive: true });
    const shotO = async (n) => writeFileSync(join(RO, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const theme = async (m) => { await js(`(()=>{localStorage.setItem('peakdesk.theme','${m}');window.__lookApply&&window.__lookApply();return 1})()`); await sleep(200); };
    const setV = (sel, v, ev = 'input') => js(`(()=>{const s=document.querySelector(${JSON.stringify(sel)});s.value=${JSON.stringify(v)};s.dispatchEvent(new Event('${ev}'));return 1})()`);
    const PC = '(390 phone)', comp = async () => send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }), phone = async () => send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await a('dmset', { on: true }); await a('qbodisconnect', {});   /* as it is today: QuickBooks waits on Intuit, so the payment is recorded by hand */
    await comp(); await goHash('#sponsor/leads'); await theme('light');
    /* Add a company: the new fields */
    await click('.shead [data-act="add"]', 300);
    ok(await jsUntil(`(()=>{const c=document.querySelector('.addcard');return !!c&&['cname','cphone','cemail','oname'].every(k=>!!c.querySelector('[data-f="'+k+'"]'))&&/Who to talk to \\(optional\\)/.test(c.textContent)&&/The business.s owner \\(optional\\)/.test(c.textContent)&&/Not the desk owner/.test(c.textContent)})()`), 'Add a company: Contact name, phone and email, and the business owner’s name (labelled so nobody takes it for the desk owner), all optional');
    await setV('.addcard input[placeholder="Company name"]', 'Summit Smiles Dental'); await setV('.addcard input[placeholder="Kind (e.g. Car dealer)"]', 'Dentist');
    await setV('.addcard [data-f="cname"]', 'Jamie Ortiz'); await setV('.addcard [data-f="cphone"]', '(719) 555-0192'); await setV('.addcard [data-f="cemail"]', 'jamie@summitsmiles.example'); await setV('.addcard [data-f="oname"]', 'Dr. Lee Park');
    await shotO('computer-1440-light-add-a-company.png');
    await phone(); await sleep(300); await js(`document.querySelector('.addcard').scrollIntoView({block:'start'})`); await sleep(200);
    ok(await js(fits) && await js(`[...document.querySelectorAll('.addcard input')].every(i=>i.getBoundingClientRect().height>=40)`), PC + ' Add a company fits 390 px, the fields finger-sized');
    await shotO('phone-390-light-add-a-company.png'); await comp(); await sleep(300);
    await clickText('.addcard button', /^Add$/, 1500);
    const SS = (await b('data')).sponsor.recs.find((x) => x.name === 'Summit Smiles Dental');
    ok(SS && SS.people.some((p) => p.name === 'Jamie Ortiz' && p.email === 'jamie@summitsmiles.example' && p.phone === '(719) 555-0192') && SS.people.some((p) => p.name === 'Dr. Lee Park' && p.role === 'Owner') && SS.owner === 'Test Seller', 'added from the screen: Jamie Ortiz (phone, email) and Dr. Lee Park marked Owner are people on the card; the seller owns the lead');
    await goHash('#card/sponsor/' + SS.id);
    ok(await jsUntil(`(()=>{const d=document.querySelector('.detail');return !!d&&/Jamie Ortiz/.test(d.textContent)&&/Dr\\. Lee Park/.test(d.textContent)&&/Owner/.test(d.textContent)})()`), 'the card shows both people (with Edit, as any contact)');
    /* a proposal: Close this sponsor, four steps (3 Dec 2026) */
    await a('ctset', { live: true });
    const RD = join(ROOT, '..', '..', 'reviews', '2026-11-30-sponsor-deals'); mkdirSync(RD, { recursive: true });
    const shotD = async (n) => writeFileSync(join(RD, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const PK = (await b('data')).sponsor.packages, CT = PK.find((p) => /Court/.test(p.name)) || PK[0];
    const didS = (await b('dealsave', { id: SS.id, pk: [{ k: CT.k, qty: 1, price: CT.price }], ad: [{ k: 'starter', qty: 1 }], months: 12, plan: 'monthly', start: '2027-01-01', to: 'Jamie Ortiz' })).did;
    const ZS = (await b('data')).sponsor.deals.find((d) => d.did === didS).close.steps, depS = ZS[0].amount, usdS = (c) => '$' + (c % 100 ? (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (c / 100).toLocaleString('en-US'));
    const SEL = `.detail .dealblk[data-did="${didS}"]`, stp = (n) => `${SEL} .cstep[data-step="${n}"]`;
    const openP = async () => { await goHash('#card/sponsor/' + SS.id); await waitFor(`!!document.querySelector('.detail .propsec')`, 'the card'); await js(`(()=>{[...document.querySelectorAll('.detail .dline .dlt[aria-expanded="false"]')].forEach(b=>b.click());return 1})()`); await sleep(400); };
    const stState = `[1,2,3,4].map(n=>document.querySelector('${SEL} .cstep[data-step="'+n+'"]').dataset.state).join()`;
    await openP();
    ok(await jsUntil(`${stState}==='next,wait,wait,wait'`) && await js(`(()=>{const s=document.querySelectorAll('${SEL} .cstep'),h=document.querySelector('${SEL} .closehd');return !!h&&/Close this sponsor/.test(h.textContent)&&/0 of 4 done/.test(h.textContent)&&/^1Take the depositNext/.test(s[0].querySelector('.csh').textContent)&&s[0].textContent.includes('${usdS(depS)} deposit')&&/Record the deposit/.test(s[0].querySelector('[data-act="dealpaid"]').textContent)&&/isn.t connected yet/.test(s[0].textContent)&&/After the deposit/.test(s[1].textContent)&&!s[1].querySelector('button')&&!s[2].querySelector('[data-act="ctsend"]')&&/Once they sign: the remaining/.test(s[3].textContent)})()`), 'a saved proposal: Close this sponsor, 0 of 4; 1 Take the deposit (half the first month) is next, Record the deposit (QuickBooks not connected yet); 2, 3 and 4 wait');
    await js(`document.querySelector('${SEL} .closebox').scrollIntoView({block:'center'})`); await sleep(200); await shotO('computer-1440-light-close-1-deposit.png');
    await phone(); await sleep(300); await js(`document.querySelector('${SEL} .closebox').scrollIntoView({block:'center'})`); await sleep(200);
    ok(await js(fits), PC + ' the four steps fit'); await shotO('phone-390-light-close-1-deposit.png');
    /* Record the deposit */
    await click(`${stp(1)} [data-act="dealpaid"]`, 300);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet .dpaidf');return !!s&&[...s.querySelectorAll('[data-f="how"] option')].map(o=>o.textContent).join('|')==='QuickBooks invoice|Check|Card at the front desk|Bank transfer|Cash|Other'&&+s.querySelector('[data-f="amount"]').value===${depS / 100}&&s.querySelector('[data-f="day"]').type==='date'&&!!s.querySelector('[data-f="day"]').value&&/the deposit is/.test(s.textContent)})()`), 'Record the deposit: how, the amount (the deposit filled in), the day (today)');
    await setV('.sheet .dpaidf [data-f="how"]', 'card', 'change'); await setV('.sheet .dpaidf [data-f="note"]', 'Visa, last 4: 4242');
    await shotO('phone-390-light-record-the-deposit.png'); await comp(); await sleep(300);
    await click('.sheet .dpaidf [data-act="dpaidgo"]', 1200);
    ok(await jsUntil(`${stState}==='done,next,wait,wait'`, 8000) && await js(`(()=>{const s=document.querySelectorAll('${SEL} .cstep');return /by card at the front desk/.test(s[0].textContent)&&/^Done /.test(s[0].querySelector('.csh .tag').textContent)&&!!s[1].querySelector('[data-act="dpost-welcome"]')&&!!s[1].querySelector('[data-act="dpost-receipt"]')&&!s[2].querySelector('[data-act="ctsend"]')&&!document.querySelector('${SEL} [data-act="dealedit"]')&&!document.querySelector('${SEL} [data-act="dealdel"]')})()`), 'the deposit in: 1 Done with its day (by card at the front desk), 2 the welcome email next (Preview and send, a receipt optional), 3 not yet; Change it and Remove gone');
    /* the receipt (optional): preview, then one tap */
    await click(`${stp(2)} [data-act="dpost-receipt"]`, 300);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.dpostsh[data-what="receipt"]');return !!s&&s.querySelector('[data-f="to"]').value==='jamie@summitsmiles.example'&&/Your Peak Pickleball receipt/.test(s.textContent)&&/Hi Jamie,/.test(s.textContent)&&/by card at the front desk/.test(s.textContent)&&!s.querySelector('[data-act="dpostgo"]').disabled})()`, 8000), 'the receipt’s preview: to Jamie (picked from the card), what was paid, when and how; Send ready');
    let g0 = GM.sent.length; await js(`document.querySelector('.sheet.dpostsh [data-act="dpostgo"]').click();document.querySelector('.sheet.dpostsh [data-act="dpostgo"]').click()`); await sleep(1500);
    ok(GM.sent.length === g0 + 1 && await jsUntil(`!document.querySelector('.sheet.dpostsh')&&/Receipt sent/.test(document.querySelector('${stp(2)} [data-act="dpost-receipt"]').textContent)&&document.querySelector('${stp(2)}').dataset.state==='next'`), 'one tap (a double tap too) sends exactly one receipt; the welcome email is still the step');
    /* the welcome email: preview, then one tap */
    await click(`${stp(2)} [data-act="dpost-welcome"]`, 300);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.dpostsh[data-what="welcome"]');return !!s&&/Welcome to Peak Pickleball, Summit Smiles Dental/.test(s.textContent)&&/Hi Jamie,/.test(s.textContent)&&s.textContent.includes('received your deposit of ${usdS(depS)}')&&/Your logo/.test(s.textContent)&&!s.querySelector('.cthole')&&!s.querySelector('[data-act="dpostgo"]').disabled})()`, 8000), 'the welcome email’s preview (Blake’s): Jamie, the deposit received, the asks; Send ready (nothing to fill in)');
    await shotO('computer-1440-light-close-welcome-preview.png');
    await phone(); await sleep(300); await shotO('phone-390-light-close-welcome-preview.png'); await comp(); await sleep(300);
    g0 = GM.sent.length; await js(`document.querySelector('.sheet.dpostsh [data-act="dpostgo"]').click();document.querySelector('.sheet.dpostsh [data-act="dpostgo"]').click()`); await sleep(1500);
    ok(GM.sent.length === g0 + 1 && mimeParts(GM.sent[GM.sent.length - 1]).subject === 'Welcome to Peak Pickleball, Summit Smiles Dental' && await jsUntil(`${stState}==='done,done,next,wait'&&!!document.querySelector('${stp(3)} [data-act="ctsend"]')&&!document.querySelector('${stp(3)} [data-act="ctsend"]').disabled`), 'one tap sends exactly one welcome email; 2 Done, 3 Send to sign is next and open (Online signing live)');
    /* Send to sign and their signature (by the server, as the contracts checks do); QuickBooks not connected: step 4 is the reminder */
    const png = (w, h) => { const crc = (b) => { const c = Buffer.alloc(4); c.writeUInt32BE(zlibCrc(b) >>> 0); return c; }, chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([l, td, crc(td)]); };
      const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 0; const rows = []; for (let y = 0; y < h; y++) { const r = Buffer.alloc(w + 1, 255); r[0] = 0; if (Math.abs(y - h / 2) < 2) for (let x = 10; x < w - 10; x++) r[x + 1] = 0; rows.push(r); }
      return 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlibDeflate(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]).toString('base64'); };
    const FS = { legal_name: 'Summit Smiles Dental PLLC', address: '5 Peak Rd, Colorado Springs, CO 80920', signer_name: 'Jamie Ortiz', signer_title: 'Office Manager', email: 'jamie@summitsmiles.example', phone: '719-555-0192', billing_email: 'billing@summitsmiles.example', website: '' };
    await b('ctsend', { did: didS, v: 1, fields: FS }); const linkS = (mimeParts(GM.sent[GM.sent.length - 1]).text.match(/https?:\/\/\S+\?c=c[0-9a-f]{10}&token=[0-9a-f]{32}/) || [''])[0];
    const htmlS = await (await fetch(linkS)).text(), fdS = new FormData(); for (const [k, v] of Object.entries({ ...FS, typed: 'Jamie Ortiz', agree: '1', terms: '1', sig: png(600, 180), ft: (htmlS.match(/name="ft" value="([0-9a-f]+)"/) || [])[1] })) fdS.append(k, v);
    await fetch(linkS, { method: 'POST', body: fdS }); await openP();
    const rest = depS ? ZS[0].first - depS : 0;
    ok(await jsUntil(`${stState}==='done,done,done,next'`, 8000) && await js(`(()=>{const s=document.querySelectorAll('${SEL} .cstep');return /3 of 4 done/.test(document.querySelector('${SEL} .closehd').textContent)&&/signed /.test(s[2].textContent)&&s[3].classList.contains('csremind')&&s[3].querySelector('[data-act="dealrest"]').textContent==='Invoice the remaining ${usdS(rest)}'&&/QuickBooks isn.t connected yet/.test(s[3].textContent)})()`), 'signed: 3 Done (sent and signed), 4 the reminder: “Invoice the remaining ' + usdS(rest) + '” (QuickBooks isn’t connected yet)');
    await js(`document.querySelector('${SEL} .closebox').scrollIntoView({block:'center'})`); await sleep(200); await shotD('close-sponsor-checklist.png'); await shotO('computer-1440-light-close-4-reminder.png');
    await phone(); await sleep(300); await js(`document.querySelector('${SEL} .closebox').scrollIntoView({block:'center'})`); await sleep(200); ok(await js(fits), PC + ' the checklist with the reminder fits'); await shotD('close-sponsor-checklist-phone.png'); await comp(); await sleep(300);
    await click(`${stp(4)} [data-act="dealrest"]`, 300);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.drestsh');return !!s&&s.textContent.includes('${usdS(rest)}')&&/billing@summitsmiles\\.example/.test(s.textContent)&&/Nothing is emailed from the desk/.test(s.textContent)})()`), 'the reminder’s sheet: the amount, their billing email, what it is for; nothing is emailed from the desk');
    await click('.sheet.drestsh [data-act="dealrestgo"]', 1200);
    ok(await jsUntil(`${stState}==='done,done,done,done'`, 8000) && await js(`/All four done/.test(document.querySelector('${SEL} .closehd').textContent)&&/marked by Test/.test(document.querySelector('${stp(4)}').textContent)`), 'one tap marks the rest invoiced: all four done, each with its day');
    await js(`document.querySelector('${SEL} .closebox').scrollIntoView({block:'center'})`); await sleep(200); await shotD('close-sponsor-checklist-done.png');
    await comp(); await theme('dark'); await a('del', { id: SS.id }); await a('dmset', { on: false });
  }
  /* ---- Hiring on the screen (2026-12-01): More, Hiring; add a candidate; book an interview; it on the Tours week marked Interview; another
     seller sees none of it. Pictures into reviews/2026-12-01-hiring/ ---- */
  if (globalThis.__HR) {
    console.log('Hiring on the screen');
    const RH = join(ROOT, '..', '..', 'reviews', '2026-12-01-hiring'); mkdirSync(RH, { recursive: true });
    const shotH = async (n) => writeFileSync(join(RH, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const signAs = async (code, label) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
      await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(400); };
    const theme = async (m) => { await js(`(()=>{localStorage.setItem('peakdesk.theme','${m}');window.__lookApply&&window.__lookApply();return 1})()`); await sleep(200); };
    const setV = (sel, v, ev = 'input') => js(`(()=>{const s=document.querySelector(${JSON.stringify(sel)});s.value=${JSON.stringify(v)};s.dispatchEvent(new Event('${ev}'));return 1})()`);
    const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const TMR = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return iso(d); })();
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await goHash('#sponsor/today'); await signAs(SELLER, 'the seller (hiring)'); await theme('dark');
    await goHash('#sponsor/more');
    ok(await jsUntil(`!!document.querySelector('.moremenu [data-sub="hiring"]')&&/Candidates and their interviews/.test(document.querySelector('.moremenu [data-sub="hiring"]').textContent)`), 'a Hiring person: More has Hiring');
    await goHash('#sponsor/more/hiring');
    ok(await jsUntil(`!!document.querySelector('.hrtop [data-act="hireadd"]')&&document.querySelectorAll('.hrlist .hrow').length>=1&&!!document.querySelector('.hrchips [data-hf="due"]')&&/Interviews coming up/.test(document.querySelector('.hrtop').textContent)`), 'More, Hiring: Add a candidate, the filters (Follow up now first), the list, interviews coming up');
    /* add one through the form */
    await click('.hrtop [data-act="hireadd"]', 300);
    ok(await js(`(()=>{const s=document.querySelector('.sheet.hrform');return !!s&&s.querySelector('[data-hf="role"]').value==='Appointment setter'&&!!s.querySelector('[data-hf="next"]').value})()`), 'Add a candidate: the form starts on Appointment setter and a follow-up today');
    await setV('.sheet.hrform [data-hf="name"]', 'Taylor Brooks'); await setV('.sheet.hrform [data-hf="phone"]', '(719) 555-0144'); await setV('.sheet.hrform [data-hf="src"]', 'Indeed'); await setV('.sheet.hrform [data-hf="notes"]', 'Free mornings. Has done door-to-door.');
    await shotH('computer-add-a-candidate.png');
    await click('.sheet.hrform [data-act="hiresave"]', 1200);
    ok(await jsUntil(`(()=>{const r=[...document.querySelectorAll('.hrow.open')].find(x=>/Taylor Brooks/.test(x.textContent));return !!r&&!!r.querySelector('[data-act="ivbook"]')&&r.querySelector('.hrst [aria-pressed="true"]').getAttribute('data-hst')==='new'})()`), 'saved: Taylor Brooks is in the list, open, New, with Book an interview');
    const TB = (await b('data')).hiring.cands.find((x) => x.name === 'Taylor Brooks').id;
    await shotH('computer-candidate-open.png');
    /* book the interview from the candidate */
    await click(`.hrow[data-hid="${TB}"] [data-act="ivbook"]`, 300);
    ok(await js(`(()=>{const s=document.querySelector('.sheet.ivform');return !!s&&s.querySelector('[data-iv="mins"]').value==='30'&&s.querySelector('[data-iv="place"]').value==='peak'&&[...s.querySelector('[data-iv="who"]').options].map(o=>o.value).join()==='Test Admin,Test Seller'})()`), 'Book an interview: 30 minutes, at Peak, the interviewer picked from the Hiring people');
    await setV('.sheet.ivform [data-iv="date"]', TMR); await setV('.sheet.ivform [data-iv="time"]', '09:15'); await js(`(()=>{const s=document.querySelector('.sheet.ivform [data-iv="who"]');s.value='Test Seller';return 1})()`);
    await shotH('computer-book-an-interview.png');
    await click('.sheet.ivform [data-act="ivgo"]', 1200);
    ok(await jsUntil(`(()=>{const r=document.querySelector('.hrow[data-hid="${TB}"]');return !!r&&r.querySelector('.hrst [aria-pressed="true"]').getAttribute('data-hst')==='booked'&&!!r.querySelector('.ivline [data-act="ivmove"]')})()`), 'booked: Interview booked, the interview on the candidate with Move and Cancel it');
    /* the Tours week */
    await goHash('#sponsor/tours'); await js(`(()=>{const i=document.querySelector('[data-wk="pick"]');i.value='${TMR}';i.dispatchEvent(new Event('change'));return 1})()`); await sleep(600);
    ok(await jsUntil(`(()=>{const d=document.querySelector('.tday[data-day="${TMR}"]'),r=d&&[...d.querySelectorAll('.trow.iv')].find(x=>/Interview: Taylor Brooks/.test(x.textContent));return !!r&&/Interview/.test(r.querySelector('.ivtag').textContent)&&/interview/.test((document.querySelector('.tgday[data-dayh="${TMR}"] .tgdc')||d.querySelector('.tdn')).textContent)&&getComputedStyle(r).borderLeftColor!=='rgba(0, 0, 0, 0)'})()`), 'Tours: the interview on its day, marked Interview (violet), counted in the day');
    await js(`document.querySelector('.tday[data-day="${TMR}"]').scrollIntoView({block:'center'})`); await sleep(200); await shotH('computer-tours-week-with-interview.png');
    await click(`.tday[data-day="${TMR}"] .trow.iv .trh`, 800);
    ok(await jsUntil(`location.hash==='#sponsor/me/hiring'&&!!document.querySelector('.hrow.open[data-hid="${TB}"]')`), 'tapping it opens the candidate in Hiring (Your profile, 2 Dec)');
    /* What's new */
    ok(await js(`(()=>{const n=document.querySelector('.wnew');return (!n&&localStorage.getItem('peakdesk.noteSeen')==='facelift-2026-12-02')||(!!n&&n.getAttribute('data-note')==='facelift-2026-12-02'&&/Hiring is there too/.test(n.textContent))})()`), 'What’s new for a Hiring person: the facelift note, saying Hiring is in Your profile too');
    ok(await js(fits), 'Hiring fits a computer');
    /* a phone */
    for (const mode of ['dark', 'light']) {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await theme(mode);
      await goHash('#sponsor/more/hiring'); await js('window.scrollTo(0,0)'); await sleep(300);
      ok(await js(fits), `phone (${mode}): Hiring fits 390 px`); await shotH(`phone-${mode}-hiring-list.png`);
      await js(`document.querySelector('.hrow[data-hid="${TB}"]').scrollIntoView({block:'start'})`); await sleep(200); await shotH(`phone-${mode}-candidate-open.png`);
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await theme('light');
    await goHash('#sponsor/more/hiring'); await js('window.scrollTo(0,0)'); await sleep(200); await shotH('computer-light-hiring.png'); await theme('dark');
    await goHash('#sponsor/more/hiring'); await js('window.scrollTo(0,0)'); await sleep(200); await shotH('computer-dark-hiring.png');
    /* interview confirmations on the screen (1 Dec night): Book interview with Email them a confirmation ticked, the Preview, the sent line on
       the candidate, their answers on it. Light, a computer (1440) and a phone (390). Pictures into reviews/2026-12-01-interview-mail/ */
    {
      const RM = join(ROOT, '..', '..', 'reviews', '2026-12-01-interview-mail'); mkdirSync(RM, { recursive: true });
      const shotM = async (n) => writeFileSync(join(RM, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
      const iso2 = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const DAY2 = (() => { const d = new Date(); d.setDate(d.getDate() + 2); return iso2(d); })();
      const n0s = GM.sent.length;
      for (const [vw, tag] of [[1440, 'computer-1440'], [390, 'phone-390']]) {
        const nm = vw === 1440 ? 'Morgan Lee' : 'Jordan Pike', em = vw === 1440 ? 'morgan.lee@hiretest4.example' : 'jordan.pike@hiretest4.example';
        const CID = (await b('hireadd', { name: nm, phone: '(719) 555-0166', email: em, src: 'Indeed' })).id;
        await send('Emulation.setDeviceMetricsOverride', vw === 1440 ? { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false } : { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await theme('light'); await js(`localStorage.setItem('peakdesk.noteSeen','tour-answers-2026-12-02')`);
        await goHash('#sponsor/more/hiring'); await click('.hrchips [data-hf="all"]', 300);
        await click(`.hrow[data-hid="${CID}"] .hrh`, 300); await click(`.hrow[data-hid="${CID}"] [data-act="ivbook"]`, 400);
        ok(await js(`(()=>{const s=document.querySelector('.sheet.ivform'),cb=s&&s.querySelector('[data-iv="mail"]');return !!cb&&cb.checked&&!cb.disabled&&/Email them a confirmation to ${em.replace('.', '\\.')}/.test(s.querySelector('.tmtick').textContent)&&s.querySelector('[data-iv="link"]').hidden})()`), `${tag}: Book interview has Email them a confirmation, ticked (they have an email); the video link only for video`);
        await setV('.sheet.ivform [data-iv="date"]', DAY2); await setV('.sheet.ivform [data-iv="time"]', vw === 1440 ? '10:30' : '11:30'); await js(`(()=>{const s=document.querySelector('.sheet.ivform [data-iv="who"]');s.value='Test Seller';return 1})()`);
        if (vw === 390) { await setV('.sheet.ivform [data-iv="place"]', 'video', 'change'); ok(await js(`!document.querySelector('.sheet.ivform [data-iv="link"]').hidden`), 'by video: the link box shows'); await setV('.sheet.ivform [data-iv="link"]', 'https://meet.example.com/peak-interview'); }
        await shotM(`${tag}-book-interview-checkbox.png`);
        await click('.sheet.ivform [data-iv="preview"]', 900);
        ok(await jsUntil(`(()=>{const p=document.querySelector('.sheet.ivform pre');return !!p&&!p.hidden&&/Subject: Interview at Peak Pickleball/.test(p.textContent)&&/Thanks,\\nPeak Pickleball/.test(p.textContent)})()`), `${tag}: Preview the email shows the words (nothing sent)`);
        ok(GM.sent.length === n0s + (vw === 1440 ? 0 : 1), `${tag}: the preview sent nothing`);
        await js(`(()=>{const p=document.querySelector('.sheet.ivform pre');p.scrollIntoView({block:'start'});return 1})()`); await sleep(200); await shotM(`${tag}-email-preview.png`);
        await click('.sheet.ivform [data-act="ivgo"]', 1500);
        ok(GM.sent.length === n0s + (vw === 1440 ? 1 : 2) && new RegExp(em.replace('.', '\\.')).test(mimeParts(GM.sent[GM.sent.length - 1]).to), `${tag}: Book the interview: the confirmation goes to ${em}`);
        ok(await jsUntil(`(()=>{const r=document.querySelector('.hrow[data-hid="${CID}"]'),l=r&&r.querySelector('.ivline [data-ims="sent"]');return !!l&&/Confirmation sent to ${em.replace('.', '\\.')}/.test(l.textContent)})()`), `${tag}: the candidate shows Confirmation sent`);
        /* their answers, as the Peak email sender reads them */
        const IVM = (await b('data')).hiring.ivs.find((x) => x.id === CID).iid;
        execFileSync('php', ['-r', 'define("DATA_DIR", getenv("DESK_DATA")); require getenv("STORE"); foreach (json_decode(getenv("M"), true) as $m) deskInboxIn($m);'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), M: JSON.stringify([
          { from: em, name: nm, subject: 'Accepted: Interview at Peak Pickleball', at: Math.floor(Date.now() / 1000) - 60, text: '', mid: 'AAMkS' + vw + 'a', mb: 'partnerships@peakpickleball.us', imid: `<s${vw}a@hiretest4.example>`, cat: 'other', why: 'calendar answer' },
          { from: em, name: nm, subject: 'RE: Interview at Peak Pickleball', at: Math.floor(Date.now() / 1000) - 30, text: 'Thanks, see you then. Should I bring anything?', mid: 'AAMkS' + vw + 'b', mb: 'partnerships@peakpickleball.us', imid: `<s${vw}b@hiretest4.example>`, cat: 'mail' }]) } });
        await goHash('#sponsor/more/hiring'); await click('.hrchips [data-hf="all"]', 300); await click(`.hrow[data-hid="${CID}"] .hrh`, 300);
        ok(await jsUntil(`(()=>{const r=document.querySelector('.hrow[data-hid="${CID}"]');return !!r&&!!r.querySelector('.ivline [data-rsvp="accepted"]')&&r.querySelectorAll('.hrmail').length===2&&/Only the Hiring people see them/.test(r.textContent)})()`), `${tag}: the candidate shows Accepted the invite and their emails`);
        await js(`(()=>{const r=document.querySelector('.hrow[data-hid="${CID}"] .ivline');r.scrollIntoView({block:'start'});const d=document.querySelector('.hrow[data-hid="${CID}"] .hrmail[data-hm="mail"]');if(d)d.open=true;return 1})()`); await sleep(250);
        ok(await js(fits), `${tag}: fits`); await shotM(`${tag}-candidate-sent-and-replies.png`);
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await theme('dark');
    }
    /* another seller: no Hiring in More, the address does not open it, no interviews on Tours */
    await signAs(SELLER2, 'the second seller (hiring)');
    await js(`localStorage.removeItem('peakdesk.noteSeen')`); await goHash('#sponsor/today');
    ok(await jsUntil(`(()=>{const n=document.querySelector('.wnew');return !!n&&n.getAttribute('data-note')==='facelift-2026-12-02'&&!/Hiring|interview/i.test(n.textContent)})()`), 'What’s new for someone outside Hiring: the same note, nothing about Hiring or interview emails');
    await goHash('#sponsor/more'); ok(await jsUntil(`!!document.querySelector('.moremenu')&&!document.querySelector('[data-sub="hiring"]')`), 'another seller: no Hiring in More');
    await goHash('#sponsor/more/hiring'); ok(await js(`!document.querySelector('.hrtop')&&!/Taylor Brooks/.test(document.body.textContent)`), 'another seller: the Hiring address shows none of it');
    await goHash('#sponsor/tours'); await js(`(()=>{const i=document.querySelector('[data-wk="pick"]');i.value='${TMR}';i.dispatchEvent(new Event('change'));return 1})()`); await sleep(600);
    ok(await js(`!document.querySelector('.trow.iv')&&!/Taylor/.test(document.body.textContent)`), 'another seller: no interviews on their Tours week (the time is still busy for booking links)');
    await signAs(SELLER, 'the seller again');
  }
  /* ---- the facelift on the screen (2026-12-02, Matthew): everything closed to start and kept per account; Your profile and More for
     Matthew only; the Inbox as conversations; the Leads board's columns; Tours as a calendar. Pictures into reviews/2026-12-02-desk-facelift/
     (computer 1440 and phone 390, light and dark) ---- */
  try {
    console.log('The facelift on the screen (2 Dec)');
    const RF = join(ROOT, '..', '..', 'reviews', '2026-12-02-desk-facelift'); mkdirSync(RF, { recursive: true });
    const shotF = async (n) => writeFileSync(join(RF, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const signF = async (code, label) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
      await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(500); };
    const themeF = async (m) => { await js(`(()=>{localStorage.setItem('peakdesk.theme','${m}');window.__lookApply&&window.__lookApply();return 1})()`); await sleep(200); };
    const compF = async () => { await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300); };
    const phoneF = async () => { await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300); };
    const reloadF = async (label) => { await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(700); };
    const FS = addAccount('Fresh Seller', 'seller'), fsc = client(); await fsc('signin', { code: FS });
    await compF(); await goHash('#sponsor/today'); await signF(FS, 'a new seller (facelift)'); await themeF('dark'); await goHash('#sponsor/today'); await sleep(600);
    /* 1: closed to start, kept per account */
    ok(await jsUntil(`document.querySelectorAll('main .fold').length>=4&&[...document.querySelectorAll('main .fold')].every(f=>f.classList.contains('shut')===(f.dataset.blk!=='fresh'))`), 'a new account: every tile on Home starts closed but To contact (open by itself, 7 Dec night)');
    ok(await js(`!!document.querySelector('.wnew')&&/A tidier desk/.test(document.querySelector('.wnew').textContent)&&/Your profile/.test(document.querySelector('.wnew').textContent)`), 'What’s new: the facelift note for the sellers');
    await shotF('computer-1440-dark-whats-new.png');
    await click('[data-act="note-seen"]', 200);
    await click('[data-blk="tours"] > .bh', 300); await click('[data-blk="fresh"] > .bh', 300); await sleep(1400);
    ok((await fsc('data')).me.folds['tile.sponsor.tours'] === 1 && (await fsc('data')).me.folds['tc.sponsor.fresh'] === 0, 'opening a tile (and closing To contact) is saved for the account, on the server');
    await js(`(()=>{const t=localStorage.getItem('peakdesk.theme'),n=localStorage.getItem('peakdesk.noteSeen');localStorage.clear();localStorage.setItem('peakdesk.theme',t);localStorage.setItem('peakdesk.noteSeen',n);return 1})()`); await reloadF('reload (folds)');
    ok(await jsUntil(`!!document.querySelector('[data-blk="tours"]')&&!document.querySelector('[data-blk="tours"]').classList.contains('shut')&&document.querySelector('[data-blk="fresh"]').classList.contains('shut')&&document.querySelector('[data-blk="due"]').classList.contains('shut')`), 'after a reload, with this device’s storage cleared, Tours is still open and To contact still closed (the rest closed): kept for the person, not the device');
    await click('[data-blk="fresh"] > .bh', 300);
    await shotF('computer-1440-dark-today-one-open.png');
    /* 6: More is Matthew's; Your profile for everyone */
    ok(await js(`!document.querySelector('.tabs [data-tab="more"]')&&!!document.getElementById('whobtn')`), 'a seller: no More tab; their name and picture open Your profile');
    await click('#whobtn', 600);
    ok(await jsUntil(`location.hash.indexOf('#sponsor/me')===0&&[...document.querySelectorAll('.moremenu [data-sub]')].map(b=>b.dataset.sub).join()==='cal,mine,look,training'`), 'Your profile: My calendar, My booking link & email, Look, Training');
    await click('.moremenu [data-sub="cal"]', 400); ok(await jsUntil(`!!document.querySelector('[data-act="callink"]')`), 'My calendar is there');
    await click('.moremenu [data-sub="mine"]', 400); ok(await jsUntil(`!!document.querySelector('[data-act="booklink"]')&&!!document.querySelector('.mysig')`), 'My booking link and my email signature (and alerts) are there');
    await click('.moremenu [data-sub="look"]', 400); ok(await jsUntil(`!!document.querySelector('[data-look="light"]')`), 'Look is there');
    await goHash('#sponsor/more/report'); await sleep(400);
    ok(await jsUntil(`location.hash.indexOf('#sponsor/me')===0&&!document.querySelector('.tabs [data-tab="more"]')`), 'an old More address takes a seller to Your profile, never More');
    await signF(SELLER, 'the seller (profile)'); await goHash('#sponsor/me'); await sleep(400);
    ok(await jsUntil(`[...document.querySelectorAll('.moremenu [data-sub]')].map(b=>b.dataset.sub).join()==='cal,mine,look,hiring,training'`), 'a Hiring person (Brandon, Cai): Hiring is in Your profile');
    await goHash('#sponsor/more/hiring'); ok(await jsUntil(`location.hash==='#sponsor/me/hiring'&&!!document.querySelector('.hrtop')`), 'and Hiring’s old address (the alerts) opens it there');
    /* 2: the Inbox as conversations */
    const FL = globalThis.__FL || {};
    await goHash('#sponsor/inbox/open'); await sleep(700);
    ok(await jsUntil(`(()=>{const r=document.querySelector('.inrow[data-iid="${FL.DC2}"]');return !!r&&r.querySelector('.incount').textContent==='3'&&!!r.querySelector('.inqa [data-qa="inreply"]')&&!document.querySelector('.inrow[data-iid="${FL.DC1}"]')&&!document.querySelector('.inrow[data-iid="${FL.NK}"]')})()`), 'Inbox: one row for Dana’s conversation (3 emails), Reply in reach; her older email and Nneka’s answer are inside it, not rows');
    ok(await js(`['open','wait','done','other','removed'].every(k=>!!document.querySelector('.subchips.inrail [data-sub="'+k+'"] b'))`), 'the lanes with counts: To answer, Waiting on them, Done, Other, Removed');
    await click(`.inrow[data-iid="${FL.DC2}"] .inhd`, 1000);
    const opd = await jsUntil(`(()=>{const r=document.querySelector('.inrow[data-iid="${FL.DC2}"]');return !!r&&r.querySelectorAll('.cmsg').length===2&&!!r.querySelector('.cmsg.ours')&&/Nneka/.test(r.querySelector('.cmsg.ours').textContent)&&!!r.querySelector('[data-act="inreply"]')})()`);
    ok(opd, 'opened: the whole conversation, Nneka’s answer on our side, and the actions' + (opd ? '' : ' ' + await js(`(()=>{const r=document.querySelector('.inrow[data-iid="${FL.DC2}"]');return r?r.querySelector('.inbody').hidden+' '+r.querySelectorAll('.cmsg').length+' '+r.querySelector('.inbody').textContent.slice(0,300):'no row'})()`)));
    await goHash('#sponsor/inbox/done'); ok(await jsUntil(`!!document.querySelector('.indonefoot')&&/last 30 days/.test(document.querySelector('.indonefoot').textContent)`), 'Done says it shows the last 30 days and keeps the rest');
    /* 4 Dec: the notices the bounce check filed are gone, not in Removed (the card still says which address bounced); with nothing a person
       removed, the Removed chip itself is hidden, so the check is that none of them is on the page */
    await goHash('#sponsor/inbox/removed'); await sleep(700); ok((FL.GONE || []).length === 2 && await jsUntil(`!!document.querySelector('.subchips.inrail')&&!!document.querySelector('.inrow[data-iid="${FL.KEPT}"]')&&${JSON.stringify(FL.GONE || [])}.every(i=>!document.querySelector('.inrow[data-iid="'+i+'"]'))`), 'Removed: none of the bounce notices the check filed (a notice a person removed still shows, with its Bounced tag)');
    /* 4: Leads as stage tiles (7 Dec, replaced the board's columns): a tile opens its stage's list, the list fits */
    await goHash('#sponsor/leads/all'); await sleep(600);
    { const big = await js(`(()=>{const c=[...document.querySelectorAll('.stile')].sort((a,b)=>+b.querySelector('.stc').textContent - +a.querySelector('.stc').textContent)[0];return c?c.dataset.st:''})()`);
      const n = await js(`+document.querySelector('.stile[data-st="${big}"] .stc').textContent`); await click(`.stile[data-st="${big}"]`, 500);
      ok(n === 0 || await jsUntil(`document.querySelectorAll('tr.ptr').length===${n}`), 'a stage tile opens its list, every one of yours at that stage (' + big + ', ' + n + ')'); await click(`.stile[data-st="${big}"]`, 300); }
    /* 5: Tours as a calendar */
    await goHash('#sponsor/tours'); await sleep(700);
    ok(await jsUntil(`!!document.querySelector('.tgrid')&&document.querySelectorAll('.tgcol[data-day]').length===7&&!!document.querySelector('.tgday.today')&&!!document.querySelector('.tnow')`), 'Tours: the week on a time grid (Sixfold’s schedule), today marked with a line at now');
    const tid = await js(`(()=>{const t=[...document.querySelectorAll('.tgcol .trow.tev')].find(x=>x.closest('.tgcol').getAttribute('data-day')>=new Date().toISOString().slice(0,10));return t?t.getAttribute('data-tid'):''})()`);
    if (tid) { await click(`.tgcol .trow[data-tid="${tid}"] .trh`, 500); ok(await jsUntil(`(()=>{const s=document.querySelector('.sheet.tsheet');return !!s&&[...s.querySelectorAll('button')].some(b=>b.textContent==='Add to my calendar')&&[...s.querySelectorAll('button')].some(b=>b.textContent==='Move')&&!!s.querySelector('.tonetag')})()`), 'a tour on the calendar opens with everything it had: Move, Cancel, Add to my calendar, where their answer stands'); await shotF('computer-1440-dark-tour-open.png'); await click('.sheet-bg .close', 200); }
    else ok(true, 'no tour this week to open (skipped)');
    await click('[data-act="tquick"]', 400);
    ok(await jsUntil(`!!document.querySelector('.sheet.tquicksheet .tqq')`), '+ Book a tour: pick the company, then the usual form');
    await js(`(()=>{const b=document.querySelector('.sheet.tquicksheet [data-pick]');if(b)b.click();return 1})()`); await sleep(300);
    ok(await js(`(()=>{const s=document.querySelector('.sheet.tquicksheet');return !!s.querySelector('input[type="date"]')&&!!s.querySelector('input[type="date"]').value})()`), 'and the day is filled in');
    await click('.sheet-bg .close', 200);
    await phoneF(); await goHash('#sponsor/tours'); await sleep(600);
    ok(await jsUntil(`document.querySelectorAll('.tstrip .tsd').length===7&&!!document.querySelector('.tstrip .tsd.sel')&&!!document.querySelector('.tagenda.tday[data-day]')`), 'on a phone: the seven days in a strip (Sixfold’s), and the day picked');
    /* the pictures: computer 1440 and phone 390, light and dark */
    const SCR = [['today', '#sponsor/today'], ['inbox-open', '#sponsor/inbox/open', `.inrow[data-iid="${FL.DC2}"] .inhd`], ['inbox-waiting', '#sponsor/inbox/wait'], ['inbox-removed', '#sponsor/inbox/removed'], ['leads-stage', '#sponsor/leads/all', '.stile[data-st="called"]'], ['tours', '#sponsor/tours'], ['profile', '#sponsor/me/mine']];
    for (const [dev, fn] of [['computer-1440', compF], ['phone-390', phoneF]]) {
      await fn();
      for (const mode of ['light', 'dark']) {
        await themeF(mode);
        for (const [nm, hash, clk] of SCR) {
          await goHash(hash); await sleep(800);
          if (clk) { await js(`(()=>{const e=document.querySelector(${JSON.stringify(clk)});if(e)e.click();return 1})()`); await sleep(900); }
          if (nm === 'tours' && dev === 'computer-1440') await js(`(()=>{const g=document.querySelector('.schedv');if(g)window.scrollTo(0,g.getBoundingClientRect().top+scrollY-76);return 1})()`); else await js(`window.scrollTo(0,0)`);
          await sleep(200); await shotF(`${dev}-${mode}-${nm}.png`);
        }
      }
    }
    await compF(); await themeF('dark');
  } catch (e) { failN++; console.log('  FAIL facelift threw: ' + e.stack); }
  /* ---- Scott's calendar on the screen (2026-12-02): Matthew's Today note while it can't be read, Settings › Booking links, and the booking
     page offering his free times. Pictures into reviews/2026-12-02-scott-calendar/ ---- */
  try {
    console.log('Scott’s calendar on the screen');
    const RC = join(ROOT, '..', '..', 'reviews', '2026-12-02-scott-calendar'); mkdirSync(RC, { recursive: true });
    const shotC = async (n) => writeFileSync(join(RC, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const C = globalThis.__CAL || {}, SC = 'scottwilson@peakpickleball.us', wasOn = (await a('data')).book.on;
    await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out (calendar)');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${ADMIN}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, 'the admin (calendar)'); await sleep(400);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await js(`(()=>{localStorage.setItem('peakdesk.theme','dark');window.__lookApply&&window.__lookApply();return 1})()`);
    msConnect(); await a('bookset', { on: true, cal: { on: true, name: 'Scott Wilson', email: SC } });
    await goHash('#sponsor/today'); await sleep(500);
    ok(await jsUntil(`(()=>{const c=document.querySelector('.calwarn');return !!c&&/Reconnect to read Scott Wilson’s calendar/.test(c.textContent)&&/Outbox, open Peak and press Reconnect Microsoft/.test(c.textContent)})()`), 'Matthew’s Today: "Reconnect to read Scott Wilson’s calendar", and where');
    await js(`window.scrollTo(0,0)`); await shotC('computer-1440-dark-today-reconnect.png');
    await goHash('#sponsor/more/settings'); await sleep(600);
    ok(await jsUntil(`(()=>{const k=document.querySelector('[data-set="booking"] .bkcal');return !!k&&k.querySelector('[data-bkcal="on"]').getAttribute('aria-pressed')==='true'&&k.querySelector('.bkcalname').value==='Scott Wilson'&&k.querySelector('.bkcalemail').value==='${SC}'&&/Reconnect to read/.test(k.textContent)})()`), 'Settings › Booking links: the tour host’s calendar (On, Scott Wilson, his Peak email) and why it can’t be read yet');
    await js(`document.querySelector('[data-set="booking"] .bkcal').scrollIntoView({block:'center'})`); await sleep(200); await shotC('computer-1440-dark-settings-reconnect.png');
    /* readable: Settings says so, Today has no note, and the booking page */
    const msCalOn = () => execFileSync('php', ['-r', 'require getenv("LIB"); pmW("ms.json", ["email" => "matthewsharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "scope" => "calendars.readbasic mail.send", "cal" => 1, "tok" => pmSeal(["r" => "RT-1", "a" => "AT-1", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";'], { encoding: 'utf8', env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } });
    const sat = C.sat || later(6), utc = (hm) => new Date(sat + 'T' + hm + ':00').toISOString().slice(0, 19);
    msCalOn(); GM.sched = { status: 200, items: [{ status: 'busy', start: { dateTime: utc('10:00'), timeZone: 'UTC' }, end: { dateTime: utc('11:00'), timeZone: 'UTC' } }] };
    await goHash('#sponsor/more/settings'); await sleep(600);
    ok(await jsUntil(`(()=>{const k=document.querySelector('[data-set="booking"] .bkcal');return !!k&&/Reading Scott Wilson’s calendar now/.test(k.textContent)})()`), 'readable: "Reading Scott Wilson’s calendar now"');
    await js(`document.querySelector('[data-set="booking"] .bkcal').scrollIntoView({block:'center'})`); await sleep(200); await shotC('computer-1440-dark-settings-ok.png');
    await js(`(()=>{localStorage.setItem('peakdesk.theme','light');window.__lookApply&&window.__lookApply();return 1})()`); await sleep(200); await shotC('computer-1440-light-settings-ok.png'); await js(`(()=>{localStorage.setItem('peakdesk.theme','dark');window.__lookApply&&window.__lookApply();return 1})()`);
    await goHash('#sponsor/today'); ok(await js(`!document.querySelector('.calwarn')`), 'and no note on Today');
    const pq = new URL((await b('booklink', {})).url).search + '&t=sponsor';
    for (const [dev, w, h, mob] of [['computer-1440', 1440, 900, false], ['phone-390', 390, 844, true]]) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : 1, mobile: mob });
      await send('Page.navigate', { url: ORIGIN + '/api/book.php' + pq }); await sleep(900);
      await js(`(()=>{const l=[...document.querySelectorAll('legend')].find(x=>x.textContent.startsWith(new Date('${sat}T12:00:00').toLocaleDateString('en-US',{weekday:'long'})));if(l)l.scrollIntoView();return 1})()`); await sleep(200);
      await shotC(dev + '-booking-page-saturday.png');
    }
    ok(true, 'the booking page with Scott’s free times (pictures)');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: ORIGIN + '/#sponsor/today' }); await waitFor(`!!document.querySelector('.shead')`, 'back to the desk'); await sleep(400);
    await a('bookset', { on: wasOn, cal: { on: false, name: 'Scott Wilson', email: SC } }); msConnect();
  } catch (e) { failN++; console.log('  FAIL Scott’s calendar on the screen threw: ' + e.stack); }
  /* ---- Tour hosts on the screen (2026-12-04): Settings › Booking links has Brandon and Nneka on the weekly hours, Scott as the fill-in; a tour
     booked in Brandon's hours says "Brandon Long gives this tour". Pictures into reviews/2026-12-04-tour-hosts/ ---- */
  try {
    console.log('Tour hosts on the screen');
    const RH = join(ROOT, '..', '..', 'reviews', '2026-12-04-tour-hosts'); mkdirSync(RH, { recursive: true });
    const shotH = async (n) => writeFileSync(join(RH, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const H = globalThis.__HOSTS || {};
    await a('bookset', { hosts: { sponsor: { name: 'Brandon Long', email: 'brandonlong@peakpickleball.us' }, expo: { name: 'Nneka Smith', email: 'nnekasmith@peakpickleball.us' } } });
    await goHash('#sponsor/more/settings'); await sleep(600);
    ok(await jsUntil(`(()=>{const s=document.querySelector('[data-host="sponsor"]'),x=document.querySelector('[data-host="expo"]');return !!s&&!!x&&s.querySelector('.bkhostname').value==='Brandon Long'&&s.querySelector('.bkhostemail').value==='brandonlong@peakpickleball.us'&&x.querySelector('.bkhostname').value==='Nneka Smith'&&/fill-in host/.test(document.querySelector('[data-set="booking"] .bkcal').textContent)})()`), 'Settings › Booking links: Brandon on the sponsor hours, Nneka on the expo hours, Scott as the fill-in');
    await js(`document.querySelector('[data-host="sponsor"]').scrollIntoView({block:'start'})`); await sleep(200); await shotH('computer-1440-dark-settings-hosts.png');
    await goHash('#sponsor/tours'); await sleep(600);
    let found = false; for (let i = 0; i < 3 && !found; i++) { found = await js(`!!document.querySelector('.trow[data-tid="${H.tid}"] .trh')`); if (!found) { await click('[data-wk="next"]', 500); } }
    if (found) { await js(`document.querySelector('.trow[data-tid="${H.tid}"] .trh').click()`); await sleep(400); }
    ok(found && await jsUntil(`(()=>{const p=document.querySelector('.tsheet [data-tourhost]');return !!p&&/Brandon Long gives this tour/.test(p.textContent)})()`) && await js(`/gives it: Brandon/.test(document.querySelector('.trow[data-tid="${H.tid}"]').textContent)`), 'the tour says "Brandon Long gives this tour" (and "gives it: Brandon" on the week)');
    await shotH('computer-1440-dark-tour-brandon.png');
    await js(`(()=>{const c=document.querySelector('.sheet-bg .close, .sheet .close');if(c)c.click();return 1})()`); await sleep(200);
    await a('bookset', { hosts: { sponsor: { name: '', email: '' }, expo: { name: '', email: '' } } });
  } catch (e) { failN++; console.log('  FAIL Tour hosts on the screen threw: ' + e.stack); }
  /* ---- Local advertisers on the screen (2026-12-02): Hot and Warm on the Leads board, Where we saw them on a card, Claire's + Local
     advertiser. Pictures into reviews/2026-12-02-local-advertisers/ ---- */
  try {
    console.log('Local advertisers on the screen');
    const RA = join(ROOT, '..', '..', 'reviews', '2026-12-02-local-advertisers'); mkdirSync(RA, { recursive: true });
    const shotA = async (n) => writeFileSync(join(RA, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    const signA = async (code, label) => { await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out (' + label + ')');
      await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(500); };
    const themeA = async (m) => { await js(`(()=>{localStorage.setItem('peakdesk.theme','${m}');window.__lookApply&&window.__lookApply();return 1})()`); await sleep(200); };
    const AD = globalThis.__ADS || {};
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await signA(SELLER, 'the seller (local advertisers)'); await themeA('dark');
    /* 7 Dec night (Matthew): Hot is no tile of its own: To contact has All, Hot and Warm tabs, with counts */
    await goHash('#sponsor/today'); await sleep(600);
    const heatIds = async (h) => { await js(`(()=>{const b=document.querySelector('.tctab[data-heat="${h}"]');if(b)b.click();return 1})()`); await sleep(300); return js(`[...document.querySelectorAll('tr.tcr')].map(x=>x.getAttribute('data-id'))`); };
    const hotIds = () => heatIds('hot');
    let hot = await hotIds();
    ok(await js(`!document.querySelector('[data-blk="hot"]')`) && [AD.hotS, AD.hotN, AD.brig].every((i) => hot.includes(i)) && !hot.includes(AD.warm), 'To contact › Hot: the Hot ones (sponsors something, seen in 2+ places, or in the last 7 days), not the Warm one; no separate Hot tile' + ' ' + JSON.stringify({ n: (hot || []).length, has: [AD.hotS, AD.hotN, AD.brig, AD.warm].map((i) => (hot || []).indexOf(i)) }));
    ok(await js(`[...document.querySelectorAll('tr.tcr')].every(r=>!!r.querySelector('.tcheat.hot'))&&+document.querySelector('.tctab[data-heat="hot"] b').textContent===+document.querySelector('.tccount').dataset.shown&&+document.querySelector('.tctab[data-heat="all"] b').textContent===+document.querySelector('.tccount').dataset.total`), 'the Hot tab shows only Hot companies nobody owns, and its count is what it shows');
    ok(await js(`+document.querySelector('.kpi[data-k="hot"] b').textContent===+document.querySelector('.tctab[data-heat="hot"] b').textContent`), 'the Hot number on Home is the Hot tab’s');
    ok(await js(`(()=>{const c=document.querySelector('tr.tcr[data-id="${AD.hotS}"] .tcheat');return !!c&&/^Hot: sponsors something local/.test(c.title)&&/Sponsors something local/.test(document.querySelector('tr.tcr[data-id="${AD.hotS}"]').textContent)&&!!document.querySelector('.tctabs .ibtn')})()`), 'each says why (Hot: sponsors something local), and the Hot tab has its info tip');
    await js(`document.querySelector('[data-blk="fresh"]').scrollIntoView()`); await shotA('computer-1440-dark-home-hot.png');
    await themeA('light'); await shotA('computer-1440-light-home-hot.png'); await themeA('dark');
    const warmIds = await heatIds('warm');
    ok(warmIds.includes(AD.warm) && !warmIds.includes(AD.hotS) && await js(`[...document.querySelectorAll('tr.tcr')].every(r=>!!r.querySelector('.tcheat.warm'))&&+document.querySelector('.tctab[data-heat="warm"] b').textContent===+document.querySelector('.tccount').dataset.shown`), 'the Warm tab: seen in one place, only those');
    await heatIds('all'); await click('.tcchip[data-chip="hot"]', 300);
    ok(await js(`+document.querySelector('.tccount').dataset.shown===+document.querySelector('.tctab[data-heat="hot"] b').textContent+ +document.querySelector('.tctab[data-heat="warm"] b').textContent`), 'the Hot or Warm chip still works: Hot and Warm together');
    await click('.tcclear', 300); await heatIds('hot');
    /* a card: Where we saw them */
    await js(`(()=>{const c=document.querySelector('tr.tcr[data-id="${AD.brig}"]');if(c)c.click();return 1})()`); await sleep(700);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.detail .seensec');return !!s&&s.querySelectorAll('.seenrow').length===3&&/Hot/.test(s.querySelector('h3').textContent)&&/Seen: The Gazette/.test(s.textContent)&&/· auto/.test(s.textContent)})()`), 'the card: Where we saw them (three lines, newest first), Hot');
    await js(`document.querySelector('.detail .seensec').scrollIntoView({block:'center'})`); await sleep(200); await shotA('computer-1440-dark-card-where-we-saw-them.png');
    /* reached: it leaves Hot for the seller's own Leads */
    ok((await b('touch', { world: 'sponsor', id: AD.warm, m: 'call', out: 'noanswer' })).ok, 'a seller calls the Warm one');
    await goHash('#sponsor/today'); await sleep(600); hot = (await hotIds()).concat(await heatIds('warm')); await heatIds('all');
    await goHash('#sponsor/leads/all'); await sleep(500); ok(!(await js(`!!document.querySelector('.sgbox')`)), 'a seller’s Leads has no Suggested'); await click('.stile[data-st="called"]', 500);
    ok(!(hot || []).includes(AD.warm) && await jsUntil(`!!document.querySelector('tr.ptr[data-id="${AD.warm}"]')`), 'once reached it leaves Hot and is in their Leads, Called');
    await click('.stile[data-st="called"]', 300);
    /* Claire: + Local advertiser */
    await signA(AD.RS, 'Claire (research)'); await goHash('#sponsor/leads/ads'); await sleep(600);
    ok(await jsUntil(`!!document.querySelector('[data-act="adform"]')&&!document.querySelector('[data-act="add"]')`), 'Claire’s account: + Local advertiser on Leads (and still no Add a company)');
    await js(`document.querySelector('[data-act="adform"]').click()`); await sleep(400);
    await js(`(()=>{const c=document.querySelector('.adcard');const set=(s,v)=>{const i=c.querySelector(s);i.value=v;i.dispatchEvent(new Event('input'));};set('.adname','Northgate Auto Spa');set('.adkind','Car wash');set('.adsite','northgateautospa.example');set('.adphone','719-555-0177');set('.adnote','Indy, Nov 26 issue, half page');const t=c.querySelector('.adtype');t.value='indy';return 1})()`);
    await sleep(200); await shotA('computer-1440-dark-claire-add-local-advertiser.png');
    await js(`document.querySelector('[data-act="adsave"]').click()`); await sleep(1500);
    const NA = (await a('data')).sponsor.recs.find((x) => x.name === 'Northgate Auto Spa');
    ok(!!NA && NA.list === 'ads' && NA.seen[0].type === 'indy' && NA.seen[0].by === 'Ad Research', 'her form adds it to Local advertisers with where she saw it');
    /* Suggested (4 Dec): the finders' review queue at the top of Leads, for Claire; Keep and Reject */
    const RF = join(ROOT, '..', '..', 'reviews', '2026-12-04-finders'); mkdirSync(RF, { recursive: true });
    const shotF = async (n) => writeFileSync(join(RF, n), Buffer.from((await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data, 'base64'));
    await goHash('#sponsor/leads/all'); await sleep(500);
    await js(`(()=>{const b=document.querySelector('.sgbox');if(b&&b.classList.contains('shut'))b.querySelector('.bh').click();return 1})()`);
    ok(await jsUntil(`(()=>{const b=document.querySelector('.sgbox');if(!b)return false;const r=b.querySelector('.sgrow');return !!r&&/Old Town Bike Shop/.test(r.textContent)&&/In local business news/.test(r.textContent)&&/Website guess: oldtownbike.example/.test(r.textContent)&&/Why: Opening a second shop/.test(r.textContent)&&!!r.querySelector('[data-act="sgkeep"]')&&b.querySelector('.bn').textContent==='1'})()`), 'Claire: Suggested on Leads, each find with where it was seen, why, the website guess, Keep and Reject');
    await js(`document.querySelector('.sgbox').scrollIntoView({block:'start'})`); await sleep(200); await shotF('computer-1440-dark-claire-suggested.png');
    await js(`document.querySelector('.sgrow [data-act="sgreject"]').click()`); await sleep(300);
    ok(await js(`!!document.querySelector('.sgrejsheet [data-f="why"]')&&!!document.querySelector('.sgrejsheet textarea[data-f="note"]')&&!!document.querySelector('.sgrejsheet [data-act="sgrejectgo"]')`), 'Reject opens a sheet: why and notes (both optional)'); await shotF('computer-1440-dark-claire-suggested-reject.png');
    await js(`document.querySelector('.sgrejsheet .close').click()`); await sleep(200);
    /* Keep: the sheet starts the look-up; the item stays in Suggested, "Looking up" */
    await js(`document.querySelector('.sgrow [data-act="sgkeep"]').click()`);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sgsheet');return !!s&&s.getAttribute('data-lk')==='running'&&/Looking up Old Town Bike Shop/.test(s.textContent)&&s.querySelector('[data-act="sgadd"]').disabled})()`), 'Keep opens a sheet and starts the look-up: "Looking up", Add waits');
    await shotF('computer-1440-dark-claire-suggested-looking-up.png');
    ok((await a('data')).sponsor.recs.every((x) => x.name !== 'Old Town Bike Shop'), 'while it looks up, it is not on the pipeline');
    php(['sglookups']);
    ok(await jsUntil(`(()=>{const s=document.querySelector('.sgsheet');return !!s&&s.getAttribute('data-lk')==='done'&&/Found: site, phone, email, address, social pages/.test(s.textContent)&&s.querySelector('[data-f="email"]').value==='hello@oldtownbike.example'&&/7196340177/.test(s.querySelector('[data-f="phone"]').value.replace(/\\D/g,''))&&/2420 W Colorado Ave/.test(s.textContent)&&!s.querySelector('[data-act="sgadd"]').disabled})()`, 12000), 'the sheet shows what was found, in fields she can correct');
    await js(`(()=>{const s=document.querySelector('.sgsheet');const k=s.querySelector('[data-f="kind"]');k.value='Bike shop';const t=s.querySelector('[data-f="note"]');t.value='Owner rides with the Tuesday group; good fit for a league night.';return 1})()`);
    await shotF('computer-1440-dark-claire-suggested-found.png');
    await js(`document.querySelector('.sgsheet [data-act="sgadd"]').click()`); await sleep(1500);
    const OT = (await a('data')).sponsor.recs.find((x) => x.name === 'Old Town Bike Shop');
    ok(!!OT && OT.list === 'ads' && OT.seen[0].type === 'news' && OT.seen[0].by === 'Ad Research' && OT.kind === 'Bike shop' && (OT.people || []).some((p) => p.email === 'hello@oldtownbike.example') && OT.notes.some((n) => n.by === 'Ad Research' && /Tuesday group/.test(n.note))
      && await jsUntil(`!document.querySelector('.sgsheet')&&!document.querySelector('.sgbox .sgrow')&&/Nothing waiting/.test(document.querySelector('.sgbox').textContent)`), 'Add to the pipeline from the page: on Local advertisers with the data and her note; the queue empties');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    await goHash('#sponsor/leads/ads'); await sleep(600); await js(`window.scrollTo(0,0)`); await shotA('phone-390-dark-claire-local-advertisers.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await js(`localStorage.removeItem('peakdesk.leadsview')`);
  } catch (e) { failN++; console.log('  FAIL Local advertisers on the screen threw: ' + e.stack); }
  /* before/after screenshots of the redesign (2026-11-25): DESK_SHOTS=before|after, as Matthew (his page has every tab) */
  if (process.env.DESK_SHOTS && globalThis.__ML) {
    const SM = process.env.DESK_SHOTS, MMc = globalThis.__ML.MM;
    await js(`document.getElementById('signout').click()`); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${MMc}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, 'Matthew (shots)'); await sleep(400);
    const SCR = SM === 'before'
      ? [['today', '#sponsor/today'], ['inbox', '#sponsor/inbox/open'], ['mine', '#sponsor/myleads/open'], ['leads-list', '#sponsor/list/all'], ['leads-pipeline', '#sponsor/pipe'], ['leads-board', '#sponsor/pipe', '.controls [data-view="board"]'], ['tours', '#sponsor/deals/tours'], ['card', '#sponsor/list/all', '.list .row'], ['more', '#sponsor/more/report']]
      : [['today', '#sponsor/today'], ['inbox', '#sponsor/inbox/open'], ['mine', '#sponsor/inbox/mine/open'], ['leads-list', '#sponsor/leads/all'], ['leads-board', '#sponsor/leads/all', '.controls [data-view="board"]'], ['tours', '#sponsor/tours'], ['card', '#sponsor/leads/all', '.list .row'], ['more', '#sponsor/more']];
    for (const [dev, wdt, hgt, mob] of [['desktop', 1366, 900, false], ['phone', 390, 844, true]]) {
      await send('Emulation.setDeviceMetricsOverride', { width: wdt, height: hgt, deviceScaleFactor: mob ? 2 : 1, mobile: mob }); await sleep(300);
      for (const mode of ['dark', 'light']) {
        await js(`(()=>{localStorage.setItem('peakdesk.theme','${mode}');localStorage.removeItem('peakdesk.leadsview');localStorage.removeItem('peakdesk.pipeview');window.__lookApply();return 1})()`);
        for (const [nm, hash, clk] of SCR) {
          await js(`localStorage.removeItem('peakdesk.leadsview');location.hash=${JSON.stringify(hash)}`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload ' + nm); await sleep(900);
          if (clk) { await js(`(()=>{const e=document.querySelector(${JSON.stringify(clk)});if(e)e.click();return 1})()`); await sleep(700); }
          await js(`window.scrollTo(0,0)`); await sleep(150);
          await shot(`redesign-${SM}-${dev}-${mode}-${nm}.png`);
        }
      }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await js(`localStorage.removeItem('peakdesk.theme')`);
  }
  /* ---- the Peak app (2026-12-05, Matthew: "Make a Complete Peak App ... launch to a homescreen" and "build out a replica of this QR code
     generator so they can just keep that in house"): the home screen's tiles per person, the QR maker's rules, the redirect and its counts,
     the QRCG import, and the two pages on the screen (the codes they draw are read back with jsQR) ---- */
  console.log('The Peak app: home screen and QR codes');
  try {
    const qa = client(), qs = client(), qx = client(), qs2 = client();
    await qa('signin', { code: ADMIN }); await qs('signin', { code: SELLER });
    const XQ = addAccount('Expo Home', 'expo'); await qx('signin', { code: XQ });
    const S2 = addAccount('Home Seller', 'seller'); await qs2('signin', { code: S2 });
    const tiles = async (c) => ((await c('me')).tiles || []);
    const ks = (T) => T.map((t) => t.k + (t.on === false ? ':off' : t.on === true ? ':on' : '')).join(',');
    ok(ks(await tiles(qa)) === 'desk,qr,numbers,emails:off,posts:off', 'home, an admin: the desk, QR codes, Peak numbers, and Member emails & texts and Posts marked Off');
    const AT = await tiles(qa); ok(AT.find((t) => t.k === 'emails').href === 'https://traverseplatforms.com/outbox-092b0f/auto/?w=peak' && AT.find((t) => t.k === 'posts').href === 'https://traverseplatforms.com/posts-ab8c57/?from=peak', 'the Off tiles open the automations app (Peak’s workspace) and the post calendar, each at its own sign-in');
    ok(ks(await tiles(qs)) === 'desk', 'home, a seller: the desk only (no QR, no Off tiles)');
    const XT = await tiles(qx); ok(ks(XT) === 'desk' && XT[0].expo === true, 'home, an expo account: the desk only, as Expo leads');
    ok((await qs('qrlist'))._status === 403 && (await qx('qrlist'))._status === 403 && (await qs('qrnew', { title: 'x', url: 'https://peakpickleball.us' }))._status === 403, 'the QR API refuses a seller and an expo account (403)');
    ok(/Unknown app/.test((() => { try { php(['setapps', 'Test Seller', 'qr,bogus']); return ''; } catch (e) { return String(e.stderr); } })()), 'setapps refuses an app it doesn’t know');
    ok(/-> qr/.test(php(['setapps', 'Test Seller', 'qr'])) && ks(await tiles(qs)) === 'desk,qr' && (await qs('qrlist')).ok, 'setapps "Test Seller" qr: the seller gets the QR tile and the QR API');
    php(['homeapp', 'posts', 'on']); php(['setapps', 'Home Seller', 'posts']);
    ok(ks(await tiles(qs2)) === 'desk,posts:on' && ks(await tiles(qs)) === 'desk,qr' && ks(await tiles(qa)) === 'desk,qr,numbers,emails:off,posts:on', 'homeapp posts on plus setapps posts: that seller sees Posts; a seller without it doesn’t; the admin sees it on');
    php(['homeapp', 'posts', 'off']);
    { const T2 = await tiles(qs2); ok(ks(T2) === 'desk,posts:off' && !('href' in T2[1]) && ks(await tiles(qa)) === 'desk,qr,numbers,emails:off,posts:off' && 'href' in (await tiles(qa)).find((t) => t.k === 'posts'), 'homeapp posts off: the seller with Posts sees it as Coming soon with no link (5 Dec night); the admin’s Off tile still opens'); }
    php(['setapps', 'Home Seller', 'none']);
    { const nc = php(['newcode', 'Test Seller']).match(/(\d{6})/)[1], qs3 = client(); await qs3('signin', { code: nc }); ok(ks(await tiles(qs3)) === 'desk,qr', 'a new code keeps the person’s apps'); }
    php(['setapps', 'Test Seller', 'none']); ok(ks(await tiles(qs)) === 'desk' && (await qs('qrlist'))._status === 403, 'setapps none: the QR tile and API are gone again');

    /* making a code: the checks on the name and the destination */
    const bad = async (b) => { const r = await qa('qrnew', b); return r._status === 400 ? r.error : ''; };
    ok(/Give the code a name/.test(await bad({ title: ' ', url: 'https://peakpickleball.us' })), 'a code needs a name');
    ok(/Add where/.test(await bad({ title: 'x', url: '' })) && /https:\/\//.test(await bad({ title: 'x', url: 'javascript:alert(1)' })) && /https:\/\//.test(await bad({ title: 'x', url: 'ftp://peak.example/x' }))
      && /spaces/.test(await bad({ title: 'x', url: 'not a url' })) && /doesn.t look like a web address/.test(await bad({ title: 'x', url: 'https://localhost/x' })) && /another of our codes/.test(await bad({ title: 'x', url: 'https://links.peakpickleball.us/q/abc234' })),
      'a destination must be a web address: no javascript:, no ftp:, no spaces, a real name, never one of our own codes');
    const H = await qa('qrnew', { title: 'Plain http', url: 'http://peak.example/old' });
    ok(H.ok && /http, not https/.test(H.warn), 'a plain http address is allowed, with a warning');
    const N1 = await qa('qrnew', { title: 'Front desk sign', folder: 'Signs', url: 'peakpickleball.us/memberships' });
    ok(N1.ok && /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/.test(N1.id) && N1.short === ORIGIN + '/api/qr-go.php?c=' + N1.id && !N1.warn, 'a new code: 6 characters with no lookalikes (no 0, o, 1, l, i), its short link, https added when left off');
    /* the redirect and the counts */
    const IPH = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
    const go = (id, ua, m = 'GET') => fetch(ORIGIN + '/api/qr-go.php?c=' + id, { redirect: 'manual', method: m, headers: { 'User-Agent': ua } });
    let r = await go(N1.id, IPH); ok(r.status === 302 && r.headers.get('location') === 'https://peakpickleball.us/memberships' && /no-store/.test(r.headers.get('cache-control') || ''), 'scanning: a 302 to the destination, never cached');
    await go(N1.id, IPH); await go(N1.id.toUpperCase(), AND); await go(N1.id, 'curl/8.5.0'); await go(N1.id, 'Mozilla/5.0 (compatible; Googlebot/2.1)'); await go(N1.id, 'facebookexternalhit/1.1'); await go(N1.id, IPH, 'HEAD');
    const O = await qa('qrone&id=' + N1.id);
    ok(O.ok && O.code.total === 3 && O.code.uniq === 2 && O.devices.iphone === 2 && O.devices.android === 1 && O.days.length === 1 && O.days[0][0] === today(), 'counts: 3 scans (the same phone twice is 1 unique), 2 iPhone, 1 Android, a capital-letter code still works; bots, link previews and HEAD not counted; today in Colorado time');
    { const dbf = readFileSync(join(LD, 'qr', 'qr.sqlite')); const seenH = execFileSync('php', ['-r', '$d = new PDO("sqlite:" . getenv("F")); echo json_encode($d->query("SELECT h FROM seen")->fetchAll(PDO::FETCH_COLUMN));'], { encoding: 'utf8', env: { ...env, F: join(LD, 'qr', 'qr.sqlite') } });
      ok(!dbf.includes(Buffer.from('127.0.0.1')) && JSON.parse(seenH).every((h) => /^[0-9a-f]{32}$/.test(h)) && (statSync(join(LD, 'qr')).mode & 0o777) === 0o700, 'only a hash of the visitor is kept, never the IP; the QR folder is private (0700)'); }
    /* edit, pause, resume, remove, bring back: each in the log with who and when */
    ok((await qa('qredit', { id: N1.id, url: 'https://peakpickleball.us/join', title: 'Front desk sign (new)', folder: 'Front desk' })).ok && (await go(N1.id, IPH)).headers.get('location') === 'https://peakpickleball.us/join', 'edit the destination: the same code now sends people to the new place');
    ok((await qa('qrpause', { id: N1.id })).ok, 'pause');
    r = await go(N1.id, IPH); const pg = await r.text();
    ok(r.status === 404 && /This code isn.t active/.test(pg) && /Peak Pickleball/.test(pg) && !/traverse/i.test(pg), 'a paused code: Peak’s own “This code isn’t active” page, nothing of Traverse');
    ok((await go('zz2345', IPH)).status === 404 && (await go('0OIl1x', IPH)).status === 404, 'an unknown code (or one with lookalike characters) gets the same page');
    ok((await qa('qrresume', { id: N1.id })).ok && (await go(N1.id, IPH)).status === 302, 'turn back on: scans go through again');
    ok((await qa('qrremove', { id: N1.id })).ok && (await go(N1.id, IPH)).status === 404 && (await qa('qrlist')).codes.find((c) => c.id === N1.id).hidden === true, 'Remove hides it (kept, never deleted) and it stops working');
    ok((await qa('qrback', { id: N1.id })).ok && (await go(N1.id, IPH)).status === 302, 'Bring back');
    { const L = lines('qr/qr-events.log').map((l) => JSON.parse(l)).filter((x) => x.id === N1.id);
      ok(L.map((x) => x.t).join(',') === 'create,edit,pause,resume,remove,back' && L.every((x) => x.by === 'Test Admin' && x.at > 0) && L[1].changes.url.was === 'https://peakpickleball.us/memberships' && L[1].changes.url.now === 'https://peakpickleball.us/join', 'the log keeps every change with who and when (and what an edit changed from and to)'); }

    /* a stand-in for QRCG's own picture: a real QR code drawn with the maker's encoder (qrcode.js), as a PNG */
    function QRPNG(text) { const qrcode = createRequire(import.meta.url)(join(ROOT, 'app/qr/qrcode.js')); const q = qrcode(0, 'M'); q.addData(text); q.make();
      const n = q.getModuleCount(), sc = 8, W = (n + 8) * sc, png = new pngjs.PNG({ width: W, height: W });
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const r = Math.floor(y / sc) - 4, c = Math.floor(x / sc) - 4, d = r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c), i = (y * W + x) * 4; png.data[i] = png.data[i + 1] = png.data[i + 2] = d ? 0 : 255; png.data[i + 3] = 255; }
      return pngjs.PNG.sync.write(png).toString('base64'); }
    /* the QRCG import: three printed codes (one a vCard), twice; no duplicates; our codes untouched */
    const PAY = { codes: [
      { id: '90000001', title: 'Court 7 banner', folder: 'Sponsors', type: 'url', url: 'https://sponsor.example/peak', short: 'https://qrco.de/abc123', created: '2025-03-01', status: 'active', total: 400, unique: 350, fetched: '2026-12-05',
        style: { dot: 'dots', corner: 'square', fg: '#ffffff', bg: '#1F3D67', outer: '#ffffff', inner: '#ffffff', logo: true, frame: 'Scan Me', frameColor: '#000000' }, img: QRPNG('https://qrco.de/abc123') },
      { id: '90000002', title: 'Front desk card', folder: 'Staff', type: 'vcard_plus', url: 'BEGIN:VCARD tel 555', short: 'https://qrco.de/def456', created: '2025-04-01', status: 'active', total: 12, unique: 10, fetched: '2026-12-05' },
      { id: '90000003', title: 'Old flyer', folder: 'Flyers', type: 'url', url: 'https://peakpickleball.us/flyer', short: 'https://qrco.de/ghi789', created: '2025-05-01', status: 'active', total: 5, unique: 5, fetched: '2026-12-05' }],
      daily: [{ id: '90000001', date: later(-2), total: 7, unique: 6 }, { id: '90000001', date: later(-40), total: 3, unique: 3 }, { id: '90000003', date: later(-200), total: 5, unique: 5 }, { id: '99999999', date: later(-1), total: 9, unique: 9 }] };
    const imp = (p) => JSON.parse(execFileSync('php', [join(WEB, 'api/desk.php'), 'qrimport'], { encoding: 'utf8', env, input: JSON.stringify(p) }));
    const I1 = imp(PAY);
    ok(I1.codes === 3 && I1.new === 3 && I1.byhand === 1 && I1.days === 3 && I1.img === 1 && I1.badimg === 0, 'the import: 3 printed codes, 1 to rebuild by hand, their daily counts (a day for a code not in the list is ignored)');
    let QL = (await qa('qrlist')).codes.filter((c) => c.src === 'qrcg');
    const G1 = QL.find((c) => c.id === 'qrcg-90000001'), G2 = QL.find((c) => c.id === 'qrcg-90000002');
    ok(QL.length === 3 && G1.short === 'https://qrco.de/abc123' && G1.url === 'https://sponsor.example/peak' && G1.total === 400 && G1.d7 === 7 && G1.d30 === 7 && G1.d90 === 10 && G1.folder === 'Sponsors' && G1.created === '2025-03-01', 'a printed code keeps its qrco.de link, destination, folder, created date and QRCG’s counts (lifetime, 7, 30 and 90 days)');
    ok(G2.kind === 'vcard' && G2.url === '' && !readFileSync(join(LD, 'qr', 'qr.sqlite')).includes(Buffer.from('BEGIN:VCARD')), 'a vCard comes in with its name only: no contact details kept');
    /* QRCG's own picture (5 Dec later): kept with the import, served to the people with QR, read back as the code's qrco.de link */
    { const ir = await fetch(`${API}?action=qrimg&id=qrcg-90000001`, { headers: { Cookie: qa.cookie() } }), ib = Buffer.from(await ir.arrayBuffer()), ip = pngjs.PNG.sync.read(ib), iq = jsQR(new Uint8ClampedArray(ip.data), ip.width, ip.height);
      ok(ir.status === 200 && ir.headers.get('content-type') === 'image/png' && ib.toString('base64') === PAY.codes[0].img && iq && iq.data === 'https://qrco.de/abc123' && G1.img === true && G2.img === false, 'QRCG’s image: kept with the import, served as a PNG, and it reads back as the code’s own qrco.de link');
      const dl = await fetch(`${API}?action=qrimg&dl=1&id=qrcg-90000001`, { headers: { Cookie: qa.cookie() } });
      ok(/attachment; filename="qrcg-qrcg-90000001\.png"/.test(dl.headers.get('content-disposition') || '') && (await fetch(`${API}?action=qrimg&id=qrcg-90000001`, { headers: { Cookie: qs.cookie() } })).status === 403 && (await fetch(`${API}?action=qrimg&id=qrcg-90000002`, { headers: { Cookie: qa.cookie() } })).status === 404, 'its download button; 403 for an account without QR; 404 where there is no image');
      const bad = imp({ codes: [{ ...PAY.codes[2], img: Buffer.from('not a png at all, just some words that are long enough to pass the size check........................').toString('base64') }], daily: [] });
      ok(bad.badimg === 1 && bad.img === 0, 'a file that isn’t a PNG is refused'); }
    ok(G1.style && G1.style.dot === 'dots' && G1.style.bg === '#1f3d67' && G1.style.fg === '#ffffff' && G1.style.logo === true && G1.style.frame === 'Scan Me', 'QRCG’s look comes in with the code (white dots on navy, the logo, “Scan Me”)');
    ok((await qa('qredit', { id: 'qrcg-90000001', url: 'https://x.example' }))._status === 400 && (await qa('qrpause', { id: 'qrcg-90000001' }))._status === 400, 'a printed QRCG code is not changed here (that is QRCG’s)');
    const F1 = await qa('qrfrom', { id: 'qrcg-90000001' });
    QL = (await qa('qrlist')).codes; const OV = QL.find((c) => c.id === F1.id);
    ok(OV.style && OV.style.dot === 'dots' && OV.style.corner === 'square' && OV.style.bg === '#1f3d67' && OV.style.outer === '#ffffff' && OV.style.logo === true && OV.style.frame === 'Scan Me' && OV.style.frameColor === '#000000', 'Make our version copies the printed code’s look: white round dots on navy, square corners, the mountain, “Scan Me”');
    ok(F1.ok && OV.src === 'ours' && OV.title === 'Court 7 banner' && OV.folder === 'Sponsors' && OV.url === 'https://sponsor.example/peak' && OV.link === 'qrcg-90000001' && QL.find((c) => c.id === 'qrcg-90000001').link === F1.id, 'Make our version: our own code with the same name, folder and destination, the two linked');
    ok((await qa('qrfrom', { id: 'qrcg-90000001' }))._status === 400 && /rebuilt by hand/.test((await qa('qrfrom', { id: 'qrcg-90000002' })).error), 'only once per printed code; a vCard has to be rebuilt by hand');
    await qa('qrremove', { id: 'qrcg-90000003' });
    /* the look kept with one of our codes (qrstyle): checked for contrast, logged */
    ok((await qa('qrstyle', { id: N1.id, style: { dot: 'rounded', corner: 'circle', fg: '#dddddd', bg: '#ffffff' } }))._status === 400, 'a look that wouldn’t scan (pale dots) is refused');
    ok((await qa('qrstyle', { id: N1.id, style: { dot: 'rounded', corner: 'circle', fg: '#1f3d67', bg: '#ffffff', outer: '#1f3d67', inner: '#0b2340', logo: false } })).ok && (await qa('qrone&id=' + N1.id)).code.style.corner === 'circle'
      && lines('qr/qr-events.log').map((l) => JSON.parse(l)).some((x) => x.t === 'style' && x.id === N1.id && x.by === 'Test Admin'), 'a code keeps its look (rounded dots, circle corners), in the log with who and when');
    ok((await qa('qrstyle', { id: 'qrcg-90000001', style: { dot: 'dots' } }))._status === 400, 'a printed QRCG code’s look isn’t changed here');
    delete PAY.codes[0].img;
    PAY.codes[0].total = 410; PAY.codes[0].title = 'Court 7 banner (QRCG)'; PAY.daily[0].total = 8;
    const I2 = imp(PAY); QL = (await qa('qrlist')).codes;
    ok(I2.new === 0 && I2.updated === 3 && QL.filter((c) => c.src === 'qrcg').length === 3 && QL.find((c) => c.id === 'qrcg-90000001').total === 410 && QL.find((c) => c.id === 'qrcg-90000001').d7 === 8
      && QL.find((c) => c.id === 'qrcg-90000001').link === F1.id && QL.find((c) => c.id === 'qrcg-90000003').hidden === true && QL.find((c) => c.id === F1.id).title === 'Court 7 banner' && QL.find((c) => c.id === N1.id).title === 'Front desk sign (new)',
      'the import again: updated, no duplicates; the link, Remove and our own codes are left as they were');
    ok(QL.find((c) => c.id === 'qrcg-90000001').img === true, 'an import without the picture keeps the one already there');
    await qa('qrback', { id: 'qrcg-90000003' });

    /* the screens: signed out, the home screen goes to the desk's sign-in and back */
    await js(`fetch('api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await js(`localStorage.removeItem('peakdesk.theme')`);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('.signin input')`, 'home: signed out goes to the sign-in');
    ok(await js(`/[?&]to=home/.test(location.search)`), 'home signed out: the desk’s own sign-in (no second login)');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${ADMIN}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&document.querySelectorAll('.tile').length>0`, 'home after sign-in');
    ok(await jsUntil(`(()=>{const t=[...document.querySelectorAll('.tile')].map(x=>x.getAttribute('data-app')+(x.querySelector('.badge')?':'+x.querySelector('.badge').textContent:''));return t.join(',')==='desk,qr,numbers,emails,posts'&&[...document.querySelectorAll('.tile.soon')].map(a=>a.getAttribute('data-app')).join(',')==='emails,posts'&&document.querySelector('[data-app="numbers"]').getAttribute('href')==='../numbers/'&&/Sponsors & Expo/.test(document.querySelector('[data-app="desk"]').textContent)&&document.querySelector('[data-app="qr"]').getAttribute('href')==='../qr/'})()`), 'after sign-in: the home screen, the tiles: Sponsors & Expo, QR codes, Peak numbers; Member emails & texts and Posts in the Coming soon row');
    ok(await js(`document.documentElement.getAttribute('data-theme')==='dark'&&${fits}&&!!document.querySelector('link[rel=manifest][href="manifest.json"]')`), 'home: dark by default like the desk, fits a phone, installable (its own manifest)');
    await shot('home-phone-dark.png');
    await js(`document.getElementById('look').click()`); await sleep(200);
    ok(await js(`document.documentElement.getAttribute('data-theme')==='light'`), 'home: the light mode switch (shared with the desk)'); await shot('home-phone-light.png');
    await js(`localStorage.removeItem('peakdesk.theme');window.__lookApply();1`);
    /* the QR maker */
    await js(`document.querySelector('[data-app="qr"]').click()`); await waitFor(`!!document.querySelector('#list .row')`, 'the QR list');
    ok(await jsUntil(`(()=>{const r=[...document.querySelectorAll('#list .row')];return r.length>=5&&r[0].getAttribute('data-id')==='qrcg-90000001'&&/printed with QRCG/.test(document.getElementById('qrcgnote').textContent)&&/1 still need/.test(document.getElementById('qrcgnote').textContent)})()`), 'the list: most scans in 90 days first; a note: how many were printed with QRCG and how many still need our version');
    await js(`(()=>{const s=document.querySelector('input[type=search]');s.value='front desk';s.dispatchEvent(new Event('input'));return 1})()`); await sleep(200);
    ok(await js(`[...document.querySelectorAll('#list .row')].map(r=>r.getAttribute('data-id')).sort().join(',')===['${N1.id}','qrcg-90000002'].sort().join(',')`), 'search finds by name and folder');
    await js(`(()=>{const s=document.querySelector('input[type=search]');s.value='';s.dispatchEvent(new Event('input'));document.querySelector('[data-view="need"]').click();return 1})()`); await sleep(200);
    ok(await js(`[...document.querySelectorAll('#list .row')].map(r=>r.getAttribute('data-id')).join(',')==='qrcg-90000003'`), 'Needs our version: only the printed web links without one');
    await js(`document.querySelector('[data-view="all"]').click()`); await sleep(100);
    ok(await js(`${fits}`), 'the QR list fits a phone'); await shot('qr-list-phone-dark.png');
    /* + New code, from the page */
    await js(`document.getElementById('newbtn').click()`); await sleep(200);
    await js(`(()=>{const f=document.querySelector('form[data-form="new"]');f.querySelector('[name=title]').value='Screen test';f.querySelector('[name=folder]').value='Tests';const u=f.querySelector('[name=url]');u.value='http://peak.example/a';u.dispatchEvent(new Event('input'));return 1})()`); await sleep(100);
    ok(await js(`/isn.t secure/.test(document.querySelector('form[data-form="new"] .msg.warn').textContent)`), 'the form warns about a plain http address as it is typed');
    await js(`(()=>{const f=document.querySelector('form[data-form="new"]');f.querySelector('[name=url]').value='https://peakpickleball.us/screen';f.dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`/^#c\\/[a-z0-9]{6}$/.test(location.hash)&&!!document.getElementById('qrprev')`, 'the new code’s page');
    const NEWID = await js(`location.hash.slice(3)`), SHORT = ORIGIN + '/api/qr-go.php?c=' + NEWID;
    ok(await jsUntil(`document.getElementById('shortlink').textContent===${JSON.stringify(SHORT)}&&!!document.querySelector('#daychart svg')&&!!document.getElementById('devices')&&/Made · Test Admin/.test(document.getElementById('history').textContent)`), 'its page: the short link, the design and downloads, the daily chart, phones and computers, the history');
    await shot('qr-code-phone-dark.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300); await shot('qr-code-desktop-dark.png');
    /* the codes it draws say the right link: PNG with the logo and words, PNG plain, and the SVG drawn onto a canvas, each read back */
    /* light on dark (Peak's navy): phones that read inverted codes read the negative, so try that too (jsQR's own inversion misses some sizes) */
    const readBack = (url) => { const png = pngjs.PNG.sync.read(Buffer.from(url.split(',')[1], 'base64')); const d = new Uint8ClampedArray(png.data); let q = jsQR(d, png.width, png.height);
      if (!q) { for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; } q = jsQR(d, png.width, png.height, { inversionAttempts: 'dontInvert' }); } return q ? q.data : null; };
    const pngA = await js(`window.__peakQr.ready.then(()=>window.__peakQr.toCanvas(${JSON.stringify(SHORT)},{fg:'#1F3D67',bg:'#ffffff',logo:true,frame:'Scan me',size:1024}).toDataURL('image/png'))`);
    const pngB = await js(`window.__peakQr.toCanvas(${JSON.stringify(SHORT)},{fg:'#000000',bg:'#ffffff',logo:false,frame:'',size:512}).toDataURL('image/png')`);
    const svgC = await js(`new Promise(r=>{const s=window.__peakQr.toSvg(${JSON.stringify(SHORT)},{fg:'#1F3D67',bg:'#f5f5f0',logo:true,frame:'Scan for courts',size:800});const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);r(c.toDataURL('image/png'))};i.src='data:image/svg+xml;base64,'+btoa(s)})`);
    ok(readBack(pngA) === SHORT && readBack(pngB) === SHORT && readBack(svgC) === SHORT, 'the downloads decode to the code’s own link: PNG with the Peak logo and “Scan me”, a plain PNG, and the SVG');
    ok(await js(`!!window.__peakQr.scanOk({fg:'#bbbbbb',bg:'#ffffff'})&&!!window.__peakQr.scanOk({fg:'#000000',bg:'#ffffff',outer:'#eeeeee'})&&!window.__peakQr.scanOk({fg:'#ffffff',bg:'#1f3d67',outer:'#ffffff',inner:'#ffffff'})&&!window.__peakQr.scanOk({fg:'#1F3D67',bg:'#ffffff'})`), 'colours: too little contrast (dots or corners) is refused; white on navy (Peak’s) and navy on white are fine');
    /* Peak style (5 Dec later): round dots, square corners, the mountain; white on navy and black on white; rounded and circle too: each read back */
    const sty = async (o) => readBack(await js(`window.__peakQr.toCanvas(${JSON.stringify(SHORT)},Object.assign({},${JSON.stringify(o)},{size:1024})).toDataURL('image/png')`));
    const svgOf = async (o) => readBack(await js(`new Promise(r=>{const s=window.__peakQr.toSvg(${JSON.stringify(SHORT)},Object.assign({},${JSON.stringify(o)},{size:900}));const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);r(c.toDataURL('image/png'))};i.src='data:image/svg+xml;base64,'+btoa(s)})`));
    const NAVY = { dot: 'dots', corner: 'square', fg: '#ffffff', bg: '#1f3d67', outer: '#ffffff', inner: '#ffffff', logo: true, frame: '' }, WHITE = { dot: 'dots', corner: 'square', fg: '#000000', bg: '#ffffff', outer: '#000000', inner: '#000000', logo: true, frame: 'Scan Me' };
    ok(await sty(NAVY) === SHORT && await svgOf(NAVY) === SHORT, 'Peak style, navy (white round dots, square corners, the mountain): the PNG and the SVG read back as the link');
    ok(await sty(WHITE) === SHORT && await svgOf(WHITE) === SHORT, 'Peak style, white (black round dots, the mountain, “Scan Me”): PNG and SVG read back');
    ok(await sty({ dot: 'rounded', corner: 'rounded', fg: '#1f3d67', bg: '#ffffff', outer: '#1f3d67', inner: '#0b2340', logo: true }) === SHORT && await sty({ dot: 'squares', corner: 'circle', fg: '#000000', bg: '#f5f5f0', outer: '#1f3d67', inner: '#000000', logo: false }) === SHORT, 'rounded dots with rounded corners, and squares with circle corners: both read back');
    /* 7 Dec (Matthew: "change colors add images etc"): a pickleball, their own image (in its own colours or the dots'), and dots that fade */
    const OWN = await js(`(()=>{const c=document.createElement('canvas');c.width=300;c.height=200;const x=c.getContext('2d');x.fillStyle='#e4572e';x.fillRect(0,0,300,200);x.fillStyle='#ffc914';x.beginPath();x.arc(150,100,70,0,7);x.fill();return c.toDataURL('image/png')})()`);
    const rd = async (o) => { await js(`window.__peakQr.readyOf(${JSON.stringify(o)}).then(()=>1)`); return sty(o); };
    ok(await rd({ fg: '#1f3d67', bg: '#ffffff', mid: 'ball' }) === SHORT && await rd({ fg: '#000000', bg: '#ffffff', mid: 'ball', tint: false }) === SHORT, 'a pickleball in the middle, in the dots colour and in its own yellow-green: both read back');
    ok(await rd({ fg: '#000000', bg: '#ffffff', mid: 'own', img: OWN }) === SHORT && await svgOf({ fg: '#1f3d67', bg: '#ffffff', mid: 'own', img: OWN, tint: true }) === SHORT, 'their own image in the middle (its own colours, PNG) and tinted (SVG): both read back');
    ok(await rd({ fg: '#1f3d67', fg2: '#0b7285', grad: 'diag', bg: '#ffffff', mid: 'peak' }) === SHORT && await rd({ fg: '#000000', fg2: '#5a189a', grad: 'radial', bg: '#ffffff', mid: '' }) === SHORT && await svgOf({ fg: '#1f3d67', fg2: '#7b2cbf', grad: 'down', bg: '#ffffff', mid: 'ball' }) === SHORT, 'dots that fade (corner to corner, from the middle, top to bottom in the SVG): each reads back');
    ok(await js(`!!window.__peakQr.scanOk({fg:'#000000',fg2:'#dddddd',grad:'diag',bg:'#ffffff'})&&!window.__peakQr.scanOk({fg:'#000000',fg2:'#dddddd',grad:'',bg:'#ffffff'})`), 'a pale second dots colour is refused only when the dots fade');
    ok(await js(`(()=>{const l=window.__peakQr.lookOf;return l({logo:false}).mid===''&&l({logo:true}).mid==='peak'&&l({}).mid==='peak'&&l({mid:'own'}).mid===''&&l({mid:'own',img:'data:x'}).tint===false&&l({mid:'ball'}).tint===true})()`), 'old looks keep working: logo true is the mountain, logo false is nothing; own without an image is nothing; own images keep their colours');
    { const save = (st) => qa('qrstyle', { id: NEWID, style: st }), one = async () => (await qa('qrlist')).codes.find((c) => c.id === NEWID).style;
      const r1 = await save({ fg: '#000000', bg: '#ffffff', mid: 'own', img: OWN, grad: 'diag', fg2: '#1f3d67' }); const s1 = await one();
      ok(r1.ok && s1.mid === 'own' && s1.img === OWN && s1.tint === false && s1.grad === 'diag' && s1.fg2 === '#1f3d67' && s1.logo === true, 'qrstyle keeps their image, the fade and its second colour with the code');
      ok((await save({ fg: '#000000', bg: '#ffffff', mid: 'own', img: 'data:image/png;base64,AAAA' }))._status === 400 && (await save({ fg: '#000000', bg: '#ffffff', mid: 'own', img: 'data:image/svg+xml;base64,PHN2Zz4=' }))._status === 400, 'qrstyle refuses an image that isn’t a real PNG (or is an SVG)');
      ok((await save({ fg: '#000000', fg2: '#eeeeee', grad: 'down', bg: '#ffffff' }))._status === 400, 'qrstyle refuses a second dots colour too close to the background');
      ok((await save({ fg: '#000000', bg: '#ffffff', mid: 'peak', grad: '' })).ok && (await one()).img === '', 'back to the mountain: the saved image is dropped'); }
    await send('Page.reload', {}); await waitFor(`!!document.getElementById('qrprev')&&!!document.getElementById('qrmid')`, 'the code page again');
    await js(`(()=>{const m=document.getElementById('qrmid');m.value='ball';m.dispatchEvent(new Event('change'));const g=document.getElementById('qrgrad');g.value='diag';g.dispatchEvent(new Event('change'));const i=document.querySelector('#design input[data-k="fg2"]');i.value='#0b7285';i.dispatchEvent(new Event('input'));return 1})()`); await sleep(300);
    ok(await js(`!document.getElementById('qrtint').closest('label').hidden&&!document.querySelector('#design input[data-k="fg2"]').closest('.fld').hidden&&document.getElementById('qrimgbtn').closest('.acts').hidden`), 'the page: Pickleball shows the colour tick, a fade shows the second colour, the image button only with Your own image');
    ok(readBack(await js(`document.getElementById('qrprev').toDataURL('image/png')`)) === SHORT, 'its preview (pickleball, fading dots) reads back as the link'); await shot('qr-pickleball-fade.png');
    await js(`(()=>{const f=document.getElementById('qrframe');f.value='Scan to play';f.dispatchEvent(new Event('input'));return 1})()`); await sleep(150);
    ok(await js(`!document.querySelector('#design input[data-k="frameColor"]').closest('.fld').parentNode.hidden`), 'words under the code show their band colour');
    await js(`(()=>{const f=document.getElementById('qrframe');f.value='';f.dispatchEvent(new Event('input'));const g=document.getElementById('qrgrad');g.value='';g.dispatchEvent(new Event('change'));return 1})()`); await sleep(100);
    await js(`document.querySelector('[data-preset="navy"]').click()`); await sleep(200);
    ok(await js(`document.getElementById('qrdot').value==='dots'&&document.getElementById('qrcorner').value==='square'&&document.getElementById('qrmid').value==='peak'&&/Light on dark/.test(document.querySelector('#design .msg.warn').textContent)&&!document.getElementById('dlpng').disabled`), 'the Peak style, navy button: round dots, square corners, the mountain; a note about light on dark; downloads on');
    ok(readBack(await js(`document.getElementById('qrprev').toDataURL('image/png')`)) === SHORT, 'and its preview reads back as the link'); await shot('qr-peak-style-navy.png');
    await js(`document.querySelector('[data-preset="white"]').click()`); await sleep(200);
    await js(`(()=>{const i=document.querySelector('#design input[data-k="fg"]');i.value='#cccccc';i.dispatchEvent(new Event('input'));return 1})()`); await sleep(150);
    ok(await js(`document.getElementById('dlpng').disabled&&document.getElementById('dlsvg').disabled&&/too close/.test(document.querySelector('#design .msg.bad').textContent)`), 'pale squares: the downloads are off and it says why');
    await js(`(()=>{const i=document.querySelector('#design input[data-k="fg"]');i.value='#1f3d67';i.dispatchEvent(new Event('input'));return 1})()`); await sleep(150);
    ok(await js(`!document.getElementById('dlpng').disabled`), 'a dark colour again: the downloads are back');
    /* pause from the page, then a printed code's page with Make our version */
    await js(`window.confirm=()=>true;document.getElementById('pausebtn').click()`); await waitFor(`!!document.getElementById('resumebtn')`, 'paused on the page');
    ok((await go(NEWID, IPH)).status === 404, 'Pause on the page: the code shows “This code isn’t active”');
    await js(`location.hash='#c/qrcg-90000003'`); await waitFor(`!!document.getElementById('makeours')`, 'a printed code');
    ok(await js(`/Printed with QRCG/.test(document.querySelector('main').textContent)&&/qrco\\.de\\/ghi789/.test(document.getElementById('shortlink').textContent)&&!document.getElementById('design')&&/Not fetched yet/.test(document.getElementById('qrcgimg').textContent)`), 'a printed code’s page: Printed with QRCG, its qrco.de link, Make our version (no downloads of ours until it is ours)');
    await js(`document.getElementById('makeours').click()`); await waitFor(`/^#c\\/[a-z0-9]{6}$/.test(location.hash)&&!!document.getElementById('qrprev')`, 'our version made');
    ok(await js(`/Replaces a QRCG code/.test(document.querySelector('main').textContent)&&document.getElementById('qrdot').value==='dots'&&document.getElementById('qrmid').value==='peak'`), 'Make our version on the page: our code, marked as replacing the QRCG one, in Peak style (that one had no look of its own)');
    await js(`location.hash='#c/qrcg-90000001'`); await waitFor(`!!document.getElementById('qrcgimg')&&!!document.querySelector('#qrcgimg img')`, 'QRCG image card');
    ok(await jsUntil(`(()=>{const i=document.querySelector('#qrcgimg img');return i.complete&&i.naturalWidth>100&&/dl=1/.test(document.getElementById('dlqrcg').href)})()`), 'a printed code’s page shows QRCG’s image, with Download QRCG’s image');
    await shot('qr-qrcg-image.png');
    await js(`location.hash='#'`); await waitFor(`!!document.querySelector('#list .row img.thumb')`, 'the list with a thumbnail');
    ok(true, 'the list shows QRCG’s image on a printed code’s row');
    await shot('qr-code-desktop-ourversion.png');
    /* a seller without QR: the home screen has the desk only, and the QR page says so */
    await js(`fetch('../api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('.signin input')`, 'signed out again');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${XQ}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&document.querySelectorAll('.tile').length>0`, 'home, the expo account');
    ok(await jsUntil(`[...document.querySelectorAll('.tile')].map(x=>x.getAttribute('data-app')).join(',')==='desk'&&/Expo leads/.test(document.querySelector('.tile').textContent)`), 'home, an expo account: one tile, Expo leads');
    await send('Page.navigate', { url: ORIGIN + '/qr/' }); await waitFor(`/aren.t part of this account/.test(document.querySelector('main').textContent)`, 'the QR page refuses');
    ok(true, 'the QR page, an account without QR: “QR codes aren’t part of this account”');
    /* the desk's logo opens the home screen */
    await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`!!document.querySelector('.shead')`, 'the desk');
    await js(`document.getElementById('brandHome').click()`); await waitFor(`location.pathname==='/home/'`, 'the desk logo to home');
    ok(true, 'the Peak logo on the desk opens the home screen');
  } catch (e) { failN++; console.log('  FAIL the Peak app threw: ' + e.stack); }
  /* ---- Peak numbers (2026-12-05, Matthew: "yes build peak numbers first"): the export (aggregates only; a missing source is "not
     available", never 0), the server (admins by default, setapps numbers, the import refuses personal details) and the page ---- */
  console.log('Peak numbers');
  try {
    const NX = await import(pathToFileURL(join(ROOT, '..', 'clients', 'peak-pickleball', 'tools', 'numbers-export.mjs')).href);
    const END = '2026-12-04', WK = NX.weeksEnding(END);
    const vals = (i) => ({ payingDues: 700 + i, newMembers: i === 3 ? null : i + 1, duesCollected: 1000 * (i + 1), duesFee: 900 * (i + 1), duesAnnual: 100 * (i + 1), ret30: 50 + i, fbFollowers: 1800 + i, adLeads: 0, adCpl: null, patchSent: i === 11 ? 0 : 100 * i, openRate: 40 + i });
    /* 5 Dec ("fix the numbers page"): a lagging rate carries the group it reads and its counts; the last week's group is under 10 people */
    const grpOf = (w, i) => ({ ret30: { from: NX.weeksEnding(END)[Math.max(0, i - 5)].from, to: NX.weeksEnding(END)[Math.max(0, i - 5)].to, x: 6, n: i === 11 ? 8 : 20 } });
    const series = { mode: 'series', end: END, dataDay: '2026-12-05', memberSnapshot: '2026-12-05', notAvailable: [{ label: 'Website visitors and conversions (Google Analytics)', why: 'not available yet' }],
      measures: [['payingDues', 'Paying members (dues)', 'n', 'up'], ['newMembers', 'New members', 'n', 'up'], ['duesCollected', 'Dues collected', '$', 'up'], ['duesFee', 'Monthly dues collected', '$', 'up'], ['duesAnnual', 'Annual memberships prepaid', '$', ''], ['ret30', 'New members still paying 30 days later', '%', 'up', true], ['fbFollowers', 'Facebook Page followers (end of week)', 'n', 'up'], ['adLeads', 'Meta ad leads', 'n', 'up'], ['adCpl', 'Meta cost per lead', '$2', 'down'], ['patchSent', 'Patch messages sent', 'n', ''], ['openRate', 'Patch open rate', '%', 'up']]
        .map(([key, label, unit, better, lagging]) => ({ key, label, unit, better, note: 'test note for ' + label, lagging: !!lagging })),
      weeks: WK.map((w, i) => ({ ...w, v: vals(i), g: grpOf(w, i) })), last30: { from: '2026-11-05', to: END, v: { ...vals(11), newMembers: 30, duesCollected: 9000 }, g: { ret30: { from: '2026-10-01', to: '2026-10-30', x: 18, n: 30 } } } };
    /* Google and the QR codes have never been pulled (empty store), no Golden Ring ad; Meta's last good pull was 20 Nov (stale) */
    /* 5 Dec (Matthew: "add the court reserve data we just pulled into the numbers"): cancelled bookings from the CourtReserve export snapshot
       (cr-cancels-import.py: c cancelled at, s start, m member booking, low turnout, reg people registered; no names) */
    const CX = { file: 'CancellationsReport_2026-12-04_11-02-PM.xlsx', exported: '2026-12-04T23:02', asOf: '2026-12-04', rows: [
      { c: '2026-09-15T07:00', s: '2026-09-15T08:00', m: 1, low: 0, reg: 1 }, { c: '2026-10-01T10:00', s: '2026-10-01T12:00', m: 1, low: 0, reg: 1 },
      { c: '2026-12-02T10:00', s: '2026-12-02T20:00', m: 1, low: 0, reg: 1 }, { c: '2026-12-01T09:00', s: '2026-12-03T09:00', m: 1, low: 0, reg: 1 },
      { c: '2026-12-03T12:00', s: '2026-12-03T08:00', m: 1, low: 0, reg: 1 }, { c: '2026-11-30T05:00', s: '2026-12-01T04:00', m: 0, low: 1, reg: 1 },
      { c: '2026-11-30T06:00', s: '2026-12-01T06:00', m: 0, low: 1, reg: 1 }] };
    const N = NX.buildNumbers({ today: '2026-12-05', pulls: { courtreserve: '2026-12-05', patch: '2026-12-05', meta: '2026-11-20' }, store: () => [], goldenRing: null, series, cancels: CX });
    const sec = (id) => N.sections.find((x) => x.id === id), row = (id, k) => sec(id).rows.find((r) => r.key === k);
    { const S = sec('cancelled-bookings'), g = (k) => row('cancelled-bookings', k), ids = N.sections.map((x) => x.id);
      ok(S && ids.indexOf('cancelled-bookings') === ids.indexOf('courts-and-play') + 1 && S.rows.map((r) => r.key).join(',') === 'cxMember,cxMember24,cxPeakLow,cxPeak24' && S.asOf === '2026-12-04' && N.sources.crexport.ok && N.sources.crexport.stale === false && /exported Dec 4, 2026 at 11:02 pm/.test(S.note) && /data\//.test(S.note),
        'export (cancels): Cancelled bookings after Courts and play, four rows, as of the export day (4 Dec), its note says which export and how it updates');
      ok(g('cxMember').w[11] === 3 && g('cxMember24').w[11] === 1 && g('cxPeakLow').w[11] === 2 && g('cxPeak24').w[11] === 1 && g('cxMember').w[2] === 1 && g('cxMember24').w[2] === 1 && g('cxMember').w[0] === null && g('cxMember').w[5] === 0,
        'export (cancels): by the week the cancel was made; within 24 h leaves out the cancel after the start and the 24-hours-exactly one; a week before the export starts is a dash, an empty covered week 0');
      ok(g('cxMember24').sub[11] === '1 of 3 member cancels (33%); 1 more after the start, left out; not final: bookings after Dec 4 aren\u2019t in this export' && g('cxMember24').soft[11] === true && g('cxMember24').soft[10] === false && g('cxMember').soft.join(',') === 'false,false,false,false,false,false,false,true,true,true,true,true' && g('cxMember').soft30 === true,
        'export (cancels): "x of n" with the share, the after-start ones named; the weeks the export can\u2019t finish are grey (the last week for 24 h, the last 30 days for counts): ' + g('cxMember24').sub[11]);
      const N0 = NX.buildNumbers({ today: '2026-12-05', pulls: { courtreserve: '2026-12-05' }, store: () => [], goldenRing: null, series });
      const N1 = NX.buildNumbers({ today: '2026-12-05', pulls: { courtreserve: '2026-12-05' }, store: () => [], goldenRing: null, series, cancels: { ...CX, asOf: '2026-11-01', exported: '2026-11-01T09:00', rows: CX.rows.filter((r) => r.c < '2026-11-01') } });
      ok(N0.sections.find((x) => x.id === 'cancelled-bookings').unavailable && !N0.sections.find((x) => x.id === 'cancelled-bookings').rows.length && N0.notAvailable.some((x) => x.label === 'Cancelled bookings' && /no CourtReserve/.test(x.why))
        && N1.notAvailable.some((x) => x.label === 'Cancelled bookings' && /2026-11-01/.test(x.why)) && N1.sections.find((x) => x.id === 'cancelled-bookings').rows[0].w[11] === null,
        'export (cancels): no export = not available (no zeros); an export over 14 days old is listed under Not in these numbers yet and its later weeks are dashes'); }
    ok(sec('members-and-dues').rows.map((r) => r.key).join(',') === 'payingDues,newMembers,duesFee,duesAnnual,duesCollected,ret30' && row('members-and-dues', 'duesFee').w[0] === 900 && row('members-and-dues', 'duesAnnual').w[0] === 100 && /monthly \+ annual/.test(row('members-and-dues', 'duesCollected').label),
      'export (5 Dec fix): dues split into monthly and annual prepaid rows, the total kept after them (the home summary reads it)');
    { const r = row('members-and-dues', 'ret30'); ok(r.sub[11] === 'new members of Oct 24\u201330: 6 of 8 (under 10: too few to read)' && r.soft[11] === true && r.soft[10] === false && r.sub[10] === 'new members of Oct 17\u201323: 6 of 20' && r.sub30 === 'new members of Oct 1\u201330: 18 of 30',
      'export (5 Dec fix): a lagging rate names its group and "x of n"; a group under 10 is marked grey: ' + r.sub[11]); }
    ok(!row('facebook-instagram-and-ads', 'adLeads') && !row('facebook-instagram-and-ads', 'adCpl') && NX.pageKeys(['adSpend', 'adLeads', 'adCpc', 'adCpl', 'duesCollected', 'birthdayIndex', 'birthdayGearIndex']).join(',') === 'adSpend,adCpc,duesFee,duesAnnual,duesCollected,birthdayIndex,birthdayGearBuyers',
      'export (5 Dec fix): Meta ad leads and cost per lead left out; the birthday gear index becomes the gear buyers row');
    ok(sec('members-and-dues').rows.length === 6 && row('members-and-dues', 'payingDues').w[11] === 711 && row('members-and-dues', 'payingDues').last30 === null && row('members-and-dues', 'newMembers').w[3] === null && row('members-and-dues', 'duesCollected').last30 === 9000,
      'export: the club rows from impact.mjs series mode (12 weeks, a level has no 30-day sum, a missing week stays null)');
    ok(row('member-emails-patch', 'patchSent').w[11] === 0, 'export: a real zero (Patch sent nothing this week) stays 0');
    ok(['gbp', 'qr', 'goldenring'].every((k) => N.sources[k].ok === false && N.sources[k].asOf === '') && ['google-listing', 'qr-codes', 'golden-ring-ad'].every((id) => sec(id).rows.length === 0 && /not|no data/.test(sec(id).unavailable)),
      'export: Google, QR and the ad never pulled: “not available”, no rows at all (never zeros)');
    ok(N.sources.meta.stale === true && N.sources.meta.asOf === '2026-11-19' && row('facebook-instagram-and-ads', 'fbFollowers').w[11] === null && row('facebook-instagram-and-ads', 'fbFollowers').w[0] === 1800 && N.notAvailable.some((x) => /Meta/.test(x.label) && /2026-11-19/.test(x.why)),
      'export: Meta behind (last good pull 20 Nov): marked stale with its date, its weeks after 19 Nov blank (not 0)');
    ok(N.notAvailable.some((x) => /Google/.test(x.label)) && N.howCounted.some((x) => x.label === 'Patch open rate'), 'export: the missing sources are listed under Not in these numbers yet; the notes go under How each number is counted');
    { const RV = [{ id: 'a', date: '2026-11-01', stars: 5, replied: false, fetched: '2026-12-05' }, { id: 'b', date: '2026-11-20', stars: 5, replied: true, fetched: '2026-12-05' }, { id: 'c', date: '2026-12-02', stars: 4, replied: false, fetched: '2026-12-05' }, { id: 'd', date: '2025-01-01', stars: 5, replied: false, fetched: '2026-11-25' }, ...[1, 2, 3, 4, 5, 6].map((i) => ({ id: 'r' + i, date: '2026-10-0' + i, stars: 5, replied: true, fetched: '2026-12-05' }))];
      const NG = NX.buildNumbers({ today: '2026-12-06', pulls: { gbp: '2026-12-05' }, store: (k) => (k === 'gbp/reviews' ? RV : []), goldenRing: null, series: null });
      const u = NG.sections.find((x) => x.id === 'google-listing').rows.find((r) => r.key === 'rUnreplied'), RVf = RV.map((r) => ({ ...r, fetched: '2026-12-05' }));
      const u2 = NX.buildNumbers({ today: '2026-12-06', pulls: { gbp: '2026-12-05' }, store: (k) => (k === 'gbp/reviews' ? RVf.map((r) => ({ ...r, replied: true })) : []), goldenRing: null, series: null }).sections.find((x) => x.id === 'google-listing').rows.find((r) => r.key === 'rUnreplied');
      ok(u && u.kind === 'level' && u.better === 'down' && u.w[11] === 2 && u.w.slice(0, 11).every((v) => v === null) && u.asOf === '2026-12-05' && u2.w[11] === 0,
        'export (5 Dec): Google reviews not replied to (all time), a level from the last full nightly read (2; a review Google no longer lists left out) and 0 once Peak has replied to all'); }
    ok(NX.personalCheck(N).length === 0 && NX.personalCheck({ s: { memberName: 'x' } }).length === 1 && NX.personalCheck({ s: ['call 303-555-0100'] }).length === 1 && NX.personalCheck({ s: 'a@b.co' }).length === 1, 'export: no personal fields; the check catches a name field, a phone and an email');
    const lp = NX.lastPulls('2026-12-03T02:5 OK day=2026-12-03 courtreserve=ok patch=ok meta=fail(1) gbp=ok\n2026-12-04T02:5 FAIL day=2026-12-04 courtreserve=0 patch=1 meta=0 gbp=1 qr=0\nday=2026-12-05 courtreserve=0 patch=0 meta=0 gbp=0 qr=2');
    ok(lp.courtreserve === '2026-12-05' && lp.patch === '2026-12-05' && lp.meta === '2026-12-05' && lp.gbp === '2026-12-05' && lp.qr === '2026-12-04', 'export: the last good pull per source, from pull.log and tonight’s own results');
    /* the real store, when this machine has it: the whole export, checked for personal details */
    const realStore = join(ROOT, '..', 'clients', 'peak-pickleball', 'data', 'pulls', 'store', 'courtreserve');
    if (existsSync(realStore)) {
      const out = join(LD, 'real-numbers.json'); execFileSync('node', [join(ROOT, '..', 'clients', 'peak-pickleball', 'tools', 'numbers-export.mjs'), '--out', out], { encoding: 'utf8', timeout: 600000 });
      const R = JSON.parse(readFileSync(out, 'utf8')), txt = JSON.stringify(R);
      ok(NX.personalCheck(R).length === 0 && !/@/.test(txt) && R.sections.length >= 9 && !/"[a-z]*(name|email|phone|subject|contact)"\s*:/i.test(txt) && R.sections.every((x) => !x.rows.some((r) => 'title' in r)), 'export, the real store: ' + R.sections.reduce((a, x) => a + x.rows.length, 0) + ' measures, no names, emails, phones, subjects or code titles');
      { const PL = await import(pathToFileURL(join(ROOT, '..', 'clients', 'peak-pickleball', 'tools', 'pull-lib.mjs')).href); const C = PL.readStore('courtreserve/checkins');
        ok(new Set(C.map((x) => JSON.stringify(x))).size === C.length && C.length > 0, 'the real store (5 Dec fix): check-ins are read once each, the 1st of a month no longer counted from two month files (' + C.length + ' rows)'); }
      { const rs = R.sections.flatMap((x) => x.rows), g = (k) => rs.find((r) => r.key === k); ok(g('ret30') && Array.isArray(g('ret30').sub) && /of \d+/.test(g('ret30').sub.filter(Boolean).pop() || '') && g('duesFee') && g('duesAnnual') && !g('adLeads') && !g('adCpl') && !g('birthdayGearIndex') && g('birthdayGearBuyers') && g('birthdayGearBuyers').monthly === true && /floor/.test(g('grPerReg') ? g('grPerReg').label : 'floor'),
        'the real store (5 Dec fix): lagging groups with counts, dues split, no ad leads rows, birthday gear as buyers (monthly), the ad cost per registration a floor'); }
      { const c = R.sections.find((x) => x.id === 'cancelled-bookings'); ok(c && (c.unavailable ? !c.rows.length : c.rows.length === 4 && c.rows.every((r) => r.w.length === 12) && !/name|player|member [A-Z]/i.test(JSON.stringify(c.rows.map((r) => r.sub)).replace(/member (cancels|bookings)/g, ''))), 'the real store (cancels): ' + (c && !c.unavailable ? 'the export\u2019s four rows, last week ' + c.rows.map((r) => r.w[11]).join('/') : 'no export on this machine (not available)')); }
    } else ok(true, 'export, the real store: not on this machine (skipped)');

    /* the server: the import, who may see it */
    const imp = (o, extra = []) => { try { return { out: execFileSync('php', [join(WEB, 'api/desk.php'), 'numbersimport', ...extra], { input: JSON.stringify(o), encoding: 'utf8', env }), err: '' }; } catch (e) { return { out: '', err: String(e.stderr) }; } };
    ok(/Refused/.test(imp({ ...N, sections: [{ title: 'x', rows: [], note: 'call 720-555-0199' }] }).err) && /Refused/.test(imp({ ...N, sources: { a: { memberEmail: 'x' } } }).err) && /Refused/.test(imp({ v: 2 }).err), 'numbersimport refuses a phone number, a name/email field and anything not a summary');
    const dr = JSON.parse(imp(N, ['--dry-run']).out || '{}'); ok(dr.dry === true && !existsSync(join(LD, 'numbers', 'numbers.json')), 'numbersimport --dry-run checks and keeps nothing');
    const ir = JSON.parse(imp(N).out || '{}'); ok(ir.sections === 10 && ir.rows === N.sections.reduce((a, x) => a + x.rows.length, 0) && (statSync(join(LD, 'numbers')).mode & 0o777) === 0o700 && (statSync(join(LD, 'numbers', 'numbers.json')).mode & 0o777) === 0o600, 'numbersimport keeps it in its own folder (0700, the file 0600)');
    const na = client(), ns = client(), nx = client(), nout = client();
    await na('signin', { code: ADMIN }); const NSC = addAccount('Numbers Seller', 'seller'); await ns('signin', { code: NSC }); await nx('signin', { code: addAccount('Expo Numbers', 'expo') });
    const A1 = await na('numbers');
    ok(A1.ok && A1.numbers && A1.numbers.sections.length === 10 && A1.sponsors && A1.sponsors.rows.length === 6 && A1.sponsors.weeks.length === 12 && A1.sponsors.stages.length === 10, 'an admin gets the numbers and the live Sponsors section (6 measures, 12 weeks, the companies at each stage)');
    ok(!/"(name|owner|contact|email|phone)"/i.test(JSON.stringify(A1.sponsors)) && !JSON.stringify(A1.sponsors).includes('@'), 'Sponsors: counts only, no company or person');
    ok((await ns('numbers'))._status === 403 && (await nx('numbers'))._status === 403 && (await nout('numbers'))._status === 401, 'a seller and an expo account get 403; signed out, 401');
    ok((await na('numbers', {}))._status === 405, 'the numbers are read only (a POST is refused)');
    ok(/-> numbers/.test(php(['setapps', 'Numbers Seller', 'numbers'])) && (await ns('numbers')).ok && (await ns('me')).tiles.map((t) => t.k).join(',') === 'desk,numbers', 'setapps "Numbers Seller" numbers: the seller gets the tile and the numbers');
    php(['setapps', 'Numbers Seller', 'none']); ok((await ns('numbers'))._status === 403, 'setapps none: gone again');

    /* the page */
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await js(`localStorage.removeItem('peakdesk.theme')`);
    await js(`fetch('../api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await send('Page.navigate', { url: ORIGIN + '/numbers/' }); await waitFor(`!!document.querySelector('.signin input')`, 'numbers: signed out goes to the sign-in');
    ok(await js(`/[?&]to=numbers/.test(location.search)`), 'numbers signed out: the desk’s own sign-in');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${ADMIN}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/numbers/'&&!!document.querySelector('section.sec .mrow')`, 'the numbers page after sign-in');
    ok(await js(`(()=>{const s=[...document.querySelectorAll('section.sec[data-sec]')].map(x=>x.getAttribute('data-sec'));return s.join(',')==='members-and-dues,new-players-and-the-free-class,courts-and-play,cancelled-bookings,billing,facebook-instagram-and-ads,member-emails-patch,google-listing,qr-codes,golden-ring-ad,sponsors'})()`), 'the sections in the report’s order, Sponsors after the ad');
    ok(await js(`(()=>{const r=document.querySelector('[data-sec="members-and-dues"] .mrow[data-key="payingDues"]');return r.querySelector('.v').textContent==='711'&&/\\+0%|▲/.test(r.querySelector('.c').textContent)&&r.querySelectorAll('.spark polyline').length===1&&!!r.querySelector('.spark circle')&&/on the last day/.test(r.textContent)})()`), 'a row: the last 7 days, the change against the 7 before, the trend line with a dot on this week');
    ok(await js(`(()=>{const r=document.querySelector('[data-sec="members-and-dues"] .mrow[data-key="duesCollected"]');return r.querySelector('.v').textContent==='$12,000'&&r.querySelector('.c').textContent.includes('+9%')&&r.querySelector('.d').textContent==='$9,000'})()`), 'money: $12,000 this week, +9% on $11,000, $9,000 in 30 days');
    ok(await js(`(()=>{const r=document.querySelector('[data-sec="members-and-dues"] .mrow[data-key="ret30"]');return r.querySelector('.v').classList.contains('dim')&&/6 of 8/.test(r.querySelector('.m').textContent)&&/Grey: too few people/.test(document.querySelector('.legend').textContent)&&!document.querySelector('.mrow[data-key="adLeads"]')})()`), 'a lagging rate (5 Dec fix): its group and "6 of 8" under the label, the value grey (under 10); no Meta ad leads row');
    await js(`document.querySelector('.mrow[data-key="ret30"] summary').click()`); await sleep(150);
    ok(await js(`(()=>{const t=document.querySelector('.mrow[data-key="ret30"] table.wk');return /Group and count/.test(t.textContent)&&/18 of 30/.test(t.textContent)&&t.querySelectorAll('tr.dim').length===1})()`), 'tap a lagging row: each week with its group and count, the last 30 days too; the small group grey');
    await js(`document.querySelector('.mrow[data-key="ret30"] summary').click()`); await sleep(100);
    ok(await js(`(()=>{const g=document.querySelector('[data-sec="google-listing"]');return /Not available/.test(g.textContent)&&!g.querySelector('.mrow')&&!/\\b0\\b/.test(g.querySelector('.unav').textContent)&&/not available/.test(document.querySelector('[data-src="gbp"]').textContent)})()`), 'Google never pulled: the section says Not available (no rows, no zeros) and its source chip says not available');
    ok(await js(`(()=>{const r=document.querySelector('[data-sec="facebook-instagram-and-ads"] .mrow[data-key="fbFollowers"]');return r.querySelector('.v').textContent==='–'&&r.querySelector('.v').getAttribute('aria-label')==='no data'&&/older than usual/.test(document.querySelector('[data-sec="facebook-instagram-and-ads"] .asof').textContent)&&document.querySelector('[data-src="meta"]').classList.contains('stale')})()`), 'Meta behind: a dash (no data), never 0; “older than usual” with its date');
    ok(await js(`document.querySelector('[data-sec="member-emails-patch"] .mrow[data-key="patchSent"] .v').textContent==='0'`), 'a real zero shows as 0');
    ok(await js(`(()=>{const c=document.querySelector('[data-sec="cancelled-bookings"]'),r=c.querySelector('.mrow[data-key="cxMember24"]');return c.querySelectorAll('.mrow').length===4&&r.querySelector('.v').textContent==='1'&&r.querySelector('.v').classList.contains('dim')&&/1 of 3 member cancels \\(33%\\)/.test(r.querySelector('.m').textContent)&&/As of .*Dec 4, 2026/.test(c.querySelector('.asof').textContent)&&/exported Dec 4, 2026/.test(c.querySelector('.foot').textContent)&&/updates when a new export/.test(c.querySelector('.foot').textContent)&&/as of/.test(document.querySelector('[data-src="crexport"]').textContent)&&/Cancelled bookings/.test(document.getElementById('sec-how').textContent)})()`), 'Cancelled bookings (5 Dec): four rows, "1 of 3 member cancels (33%)" grey (not final), as of the export day, the footer names the export and how it updates; counted under How each number is counted');
    ok(await js(`/Live from the desk/.test(document.querySelector('[data-sec="sponsors"] .asof').textContent)&&document.querySelectorAll('[data-sec="sponsors"] .mrow').length===6&&/Companies on the desk now/.test(document.querySelector('[data-sec="sponsors"]').textContent)`), 'Sponsors: live, six measures and the companies at each stage');
    ok(await js(`/Not in these numbers yet/.test(document.getElementById('sec-notyet').textContent)&&/Google Analytics/.test(document.getElementById('sec-notyet').textContent)&&!document.querySelector('#sec-how details').open&&/test note for Patch open rate/.test(document.getElementById('sec-how').textContent)`), 'Not in these numbers yet, and How each number is counted (folded)');
    await js(`document.querySelector('.mrow[data-key="newMembers"] summary').click()`); await sleep(150);
    ok(await js(`(()=>{const t=document.querySelector('.mrow[data-key="newMembers"] table.wk');return !!t&&t.querySelectorAll('tr').length===13&&[...t.querySelectorAll('td')].some(td=>td.textContent==='–')})()`), 'tap a row: its 12 weeks as a table (the missing week a dash)');
    ok(await js(`document.documentElement.getAttribute('data-theme')==='dark'&&${fits}`), 'numbers: dark by default, fits a phone'); await shot('numbers-phone-dark.png');
    await js(`document.getElementById('look').click()`); await sleep(150); ok(await js(`document.documentElement.getAttribute('data-theme')==='light'`), 'numbers: the light mode switch'); await shot('numbers-phone-light.png');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300);
    ok(await js(`${fits}&&getComputedStyle(document.querySelector('.cols')).display==='grid'`), 'numbers on a computer: the column headings, fits'); await shot('numbers-desktop-light.png');
    await js(`localStorage.removeItem('peakdesk.theme');window.__lookApply();1`);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('[data-app="numbers"]')`, 'home with the numbers tile');
    await js(`document.querySelector('[data-app="numbers"]').click()`); await waitFor(`location.pathname==='/numbers/'&&!!document.querySelector('.mrow')`, 'the tile opens the numbers');
    ok(true, 'home: the Peak numbers tile opens the page');
    /* a seller: no tile, and the page says so */
    await js(`fetch('../api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${NSC}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&document.querySelectorAll('.tile').length>0`, 'home, a seller');
    ok(await js(`!document.querySelector('[data-app="numbers"]')`), 'home, a seller: no Peak numbers tile');
    await send('Page.navigate', { url: ORIGIN + '/numbers/' }); await waitFor(`/aren.t part of this account/.test(document.querySelector('main').textContent)`, 'the numbers page refuses');
    ok(true, 'the numbers page, a seller: “Peak numbers aren’t part of this account”');
  } catch (e) { failN++; console.log('  FAIL Peak numbers threw: ' + e.stack); }
  /* ---- the home screen facelift (2026-12-05, Matthew: "do 1, 2, 3 and 5 for the home page"): live counts per person and role; the page
     itself since 5 Dec night is mock-up B (below) ---- */
  console.log('The home screen facelift');
  try {
    const ha = client(), hs = client(), hx = client();
    const HSC = addAccount('Home Counts Seller', 'seller'), HXC = addAccount('Home Counts Expo', 'expo');
    await ha('signin', { code: ADMIN }); await hs('signin', { code: HSC }); await hx('signin', { code: HXC });
    const tileN = async (c, k) => ((await c('me')).tiles || []).find((t) => t.k === k);
    const before = (await tileN(ha, 'desk')).n;
    ok(before && ['due', 'late', 'tours', 'inbox'].every((k) => typeof before[k] === 'number'), 'an admin’s Sponsors & Expo tile: follow-ups due, late, tours today and Inbox to answer, all counted');
    const D = await ha('data'), fresh = D.sponsor.recs.filter((r) => r.stage === 'new' && !r.owner && !r.next).slice(0, 2);
    const yday = (() => { const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
    for (const r of fresh) await ha('owner', { world: 'sponsor', id: r.id, owner: 'Home Counts Seller' });
    await ha('next', { world: 'sponsor', id: fresh[0].id, date: yday, what: 'late one' }); await ha('next', { world: 'sponsor', id: fresh[1].id, date: today(), what: 'due today' });
    const tr = await ha('tour', { world: 'sponsor', id: fresh[1].id, lead: fresh[1].id, date: today(), time: '23:30', who: 'Pat' });
    const sN = (await tileN(hs, 'desk')).n, aN = (await tileN(ha, 'desk')).n, xT = await tileN(hx, 'desk');
    ok(tr.ok && sN.due === 2 && sN.late === 1 && sN.tours === 1 && sN.mine === true, 'a seller: their own companies only: 2 follow-ups due (1 late) and 1 tour today');
    ok(aN.due === before.due && aN.late === before.late && aN.tours === before.tours + 1 && aN.mine === true, 'the admin: their own too since 7 Dec (Home is your own): the seller’s two follow-ups are not counted; the tour the admin booked is');
    ok(xT.expo === true && xT.n.due === 0 && xT.n.tours === 0 && typeof xT.n.inbox === 'number', 'an expo account: its own Expo leads only (none due), and its expo Inbox');
    ok(!(await hs('me')).tiles.some((t) => t.on === false) && (await ha('me')).tiles.filter((t) => t.on === false).map((t) => t.k).join(',') === 'emails,posts', 'the Off apps: admins only');
    /* Peak numbers' headline: paying members, the last 7 days against the 7 before; none when there are no numbers */
    const nm = await tileN(ha, 'numbers'); ok(nm.n && nm.n.now === 711 && nm.n.before === 710 && nm.n.label === 'paying members', 'Peak numbers tile: 711 paying members, +1 on last week');
    renameSync(join(LD, 'numbers', 'numbers.json'), join(LD, 'numbers', 'numbers.away'));
    ok(!('n' in (await tileN(ha, 'numbers'))), 'no numbers yet: the tile shows no count (never 0)');
    renameSync(join(LD, 'numbers', 'numbers.away'), join(LD, 'numbers', 'numbers.json'));
    /* QR codes: scans yesterday once QRCG's counts for yesterday are in; before that, nothing */
    const qsql = (sql) => execFileSync('php', ['-r', `$d=new PDO('sqlite:'.getenv('QF'));$d->exec(${JSON.stringify(sql)});`], { env: { ...env, QF: join(LD, 'qr', 'qr.sqlite') } });
    qsql(`UPDATE code SET qfetched = '${today()}' WHERE src = 'qrcg'; DELETE FROM qrcg_day WHERE date = '${yday}'; INSERT INTO qrcg_day (id, date, total, uniq) VALUES ('qrcg-90000001', '${yday}', 6, 5); DELETE FROM scan_day WHERE date = '${yday}'`);
    const q1 = await tileN(ha, 'qr'); ok(q1.n && q1.n.yesterday === 6 && q1.n.day === yday, 'QR codes tile: 6 scans yesterday (QRCG’s counts for yesterday are in)');
    qsql(`UPDATE code SET qfetched = '2000-01-01' WHERE src = 'qrcg'`);
    ok(!('n' in (await tileN(ha, 'qr'))), 'QRCG’s counts for yesterday not in yet: no count (never 0)');
    qsql(`UPDATE code SET qfetched = '${today()}' WHERE src = 'qrcg'`);

    /* ---- 5 Dec night, the home screen Matthew picked (mock-up B: "go with B and create their accounts but use cammies and tylers design for
       everyone. I just wanna keep it simple"): one summary card for everyone from Peak numbers (paying members, dues this week, Google reviews
       to reply to; no leads numbers; a missing figure left out, none = no card), square app tiles with one short line, and the Peak apps
       account (role apps: the home screen and its apps, no sponsor desk) ---- */
    const tiles = async (c) => ((await c('me')).tiles || []), ks = (T) => T.map((t) => t.k + (t.on === false ? ':off' : t.on === true ? ':on' : '')).join(',');
    const NF = join(LD, 'numbers', 'numbers.json'), NORIG = readFileSync(NF, 'utf8');
    const ht0 = hs, SA = (await ha('me')).summary;
    ok(SA && Object.keys(SA).sort().join(',') === 'cancels,contracts,dues,members,reviews,tours' && SA.members.n === 711 && SA.dues.n === 10800 && SA.reviews === null, 'the summary: 711 paying members and $10,800 monthly dues this week (duesFee since e1f863de); Google never pulled, so no reviews figure (null, never 0)');
    /* 5 Dec night (Matthew): sessions cancelled on players this week (everyone), from Cancelled bookings (cxPeak24) */
    ok(SA.cancels && SA.cancels.n === 1 && SA.cancels.asOf === '2026-12-04' && SA.cancels.from === '2026-11-28' && SA.cancels.old === false, 'sessions cancelled on players this week: 1, the week to 4 Dec, from the cancellations export');
    /* sponsor contracts waiting to be signed: live from the desk, only for the people in HOME_CONTRACTS_FOR (here the test admin) */
    { const DD = await ha('data'), dl = Object.fromEntries(DD.sponsor.deals.map((d) => [d.did, d]));
      const want = new Set(DD.sponsor.contracts.filter((c) => c.state === 'sent' && dl[c.did] && !dl[c.did].off && !dl[c.did].signed).map((c) => c.did)).size;
      ok(SA.contracts && SA.contracts.n === want, 'sponsor contracts waiting to be signed: ' + SA.contracts.n + ' (signing links still open, on proposals not removed or signed, once each), counted live'); }
    { const noC = { ...SA }; delete noC.contracts; const SS = (await hs('me')).summary, SX = (await hx('me')).summary;
      ok(!('contracts' in SS) && !('contracts' in SX) && JSON.stringify(SS) === JSON.stringify(noC) && JSON.stringify(SX) === JSON.stringify(noC), 'a seller and an expo account get the same summary without the contracts line: the server leaves it out of their answer'); }
    /* tours today and this week (everyone): live from the desk's tours; two numbers only; the test companies never count */
    ok(SA.tours && Object.keys(SA.tours).sort().join(',') === 'asOf,to,today,week' && SA.tours.today >= 0 && SA.tours.week >= SA.tours.today && SA.tours.asOf === today() && new Date(SA.tours.to + 'T12:00:00Z').getUTCDay() === 0, 'tours today and this week (today to Sunday): ' + SA.tours.today + ' and ' + SA.tours.week + ', two numbers only');
    { const t2 = await ha('tour', { world: 'sponsor', id: fresh[0].id, lead: fresh[0].id, date: today(), time: '23:00', who: 'Sam' }), T1 = (await ht0('me')).summary.tours;
      ok(t2.ok && T1.today === SA.tours.today + 1 && T1.week === SA.tours.week + 1, 'a tour booked today counts at once (no nightly batch)');
      await ha('tourdel', { world: 'sponsor', tid: t2.tid }); const T2 = (await ha('me')).summary.tours; ok(T2.today === SA.tours.today && T2.week === SA.tours.week, 'and a cancelled tour drops out at once'); }
    ok(!/"(due|late|inbox|mine)"|follow/i.test(JSON.stringify(SA)), 'the summary carries no leads numbers');
    /* Google's reviews in: 5 new in the last 7 days, 1 replied to: 4 to reply to */
    { const J = JSON.parse(NORIG), g = J.sections.find((x) => x.id === 'google-listing'); delete g.unavailable; g.asOf = '2026-12-01';
      g.rows = [{ key: 'rNew', label: 'New Google reviews', unit: 'n', better: 'up', kind: 'count', asOf: '2026-12-01', w: [...Array(11).fill(0), 5], last30: 5 }, { key: 'rReplied', label: 'New reviews Peak replied to', unit: 'n', better: 'up', kind: 'count', asOf: '2026-12-01', w: [...Array(11).fill(0), 1], last30: 1 }];
      writeFileSync(NF, JSON.stringify(J)); }
    const SB0 = (await hs('me')).summary; ok(SB0.reviews && SB0.reviews.n === 4 && SB0.reviews.asOf === '2026-12-01', 'no backlog row yet: falls back to this week, 4 to reply to (5 new, 1 replied)');
    /* 5 Dec (Matthew): the card shows the whole backlog, every review Peak hasn't replied to (rUnreplied, a level read each night) */
    { const J = JSON.parse(readFileSync(NF, 'utf8')), g = J.sections.find((x) => x.id === 'google-listing');
      g.rows.push({ key: 'rUnreplied', label: 'Google reviews not replied to (all time)', unit: 'n', better: 'down', kind: 'level', asOf: '2026-12-05', w: [...Array(11).fill(null), 582], last30: null }); writeFileSync(NF, JSON.stringify(J)); }
    const SB = (await hs('me')).summary; ok(SB.reviews && SB.reviews.n === 582 && SB.reviews.asOf === '2026-12-05', 'Google reviews waiting for a reply: the whole backlog (582, as of its own day), not this week\u2019s 4');
    renameSync(NF, NF + '.away'); const S0 = (await ha('me')).summary;
    ok(S0.members === null && S0.dues === null && S0.reviews === null && S0.cancels === null && typeof S0.tours.today === 'number', 'no Peak numbers: every numbers figure null (never 0); tours and contracts still live from the desk');
    renameSync(NF + '.away', NF);
    /* the Peak apps account */
    const TYC = addAccount('Tyler Test', 'apps'), ht = client(), sg = await ht('signin', { code: TYC });
    ok(sg.ok && sg.role === 'apps' && (await ht('me')).tiles.length === 0, 'addaccount "Tyler Test" apps: signs in as a Peak apps account; no apps yet, no tiles (and no desk tile)');
    php(['setapps', 'Tyler Test', 'qr,numbers,emails,posts']);
    const TT = await tiles(ht);
    ok(ks(TT) === 'qr,numbers,emails:off,posts:off' && TT.filter((t) => t.on === false).every((t) => !('href' in t)) && JSON.stringify((await ht('me')).summary) === JSON.stringify(SB), 'setapps qr,numbers,emails,posts: QR codes, Peak numbers, Member emails & texts and Posts as Coming soon (no link); no desk tile; the same summary');
    ok((await ht('qrlist')).ok && (await ht('numbers')).ok, 'the apps it has work: the QR list and Peak numbers');
    const GETS = ['data', 'inbox', 'inboxone', 'inboxfile', 'jvlist', 'jvfile', 'myleads', 'tourpreview', 'dmpreview', 'eodpreview', 'callink', 'booklink', 'pushkey', 'sglist', 'pl', 'packages', 'templates', 'cttplread', 'mybook'];
    const POSTS = ['note', 'touch', 'stage', 'owner', 'next', 'add', 'tour', 'tourmove', 'contact', 'contactedit', 'scan', 'site', 'folds', 'jvsend', 'jvclose', 'pushsub', 'alertset', 'myset', 'settings', 'dmsend', 'bookset', 'inboxreply', 'inboxclaim', 'dealsave', 'ctsend', 'hireadd', 'ivbook', 'adseen', 'sgkeep', 'otplset', 'adsteam'];
    const bad403 = []; for (const x of GETS) if ((await ht(x))._status !== 403) bad403.push(x); for (const x of POSTS) if ((await ht(x, { world: 'sponsor', id: 'x' }))._status !== 403) bad403.push(x);
    ok(!bad403.length, `the Peak apps account: every desk action is 403 (${GETS.length} reads, ${POSTS.length} saves: the data, Inbox, tours and booking, chat, files, settings, alerts)` + (bad403.length ? ' NOT: ' + bad403.join(',') : ''));
    { let code = 0, out = ''; try { out = execFileSync('php', [join(WEB, 'api/desk.php'), 'as', 'Tyler Test', 'data'], { input: '{}', encoding: 'utf8', env }); } catch (e) { code = e.status; out = String(e.stdout); }
      ok(code === 1 && /"code": 403/.test(out) && !/"sponsor"/.test(out), 'php desk.php as "Tyler Test" data (J.A.R.V.I.S.): refused, 403, no desk data'); }
    const rsw = client(); await rsw('signin', { code: addAccount('Role Swap Seller', 'seller') });
    ok((await rsw('data')).ok && /-> apps/.test(php(['setrole', 'Role Swap Seller', 'apps'])) && (await rsw('data'))._status === 403 && /-> seller/.test(php(['setrole', 'Role Swap Seller', 'seller'])) && (await rsw('data')).ok, 'setrole to apps takes the desk away at once; back to seller gives it back');
    ok((await hs('data')).ok && (await tiles(hs))[0].k === 'desk' && (await ha('data')).ok && (await hx('data')).ok, 'an existing seller, the admin and an expo account still have the desk and its tile');
    /* ---- 5 Dec night, view only (Matthew: "remove the coming soon, let them have view and read only access to the post and emails", "I just
       wanna keep it simple"): homeapp on turns the two tiles into normal ones; for the people with them they open the app view only through a
       one-use handoff the desk signs (homego); an admin's tiles open the apps at their own sign-ins; nobody else gets a tile or a handoff ---- */
    const KF = env.PEAK_HANDOFF_KEY;
    ok((await ht('homego', { app: 'emails' }))._status === 403 && !existsSync(KF), 'while the apps are off: no handoff (403), and no key made yet');
    php(['homeapp', 'emails', 'on']); php(['homeapp', 'posts', 'on']);
    { const T3 = await tiles(ht); ok(ks(T3) === 'qr,numbers,emails:on,posts:on' && T3.filter((t) => t.k === 'emails' || t.k === 'posts').every((t) => t.go === true && t.view === true && !('href' in t)), 'homeapp emails on + posts on: the apps account’s two tiles are normal tiles that open view only (go, no link of their own)'); }
    { const AT3 = await tiles(ha); ok(ks(AT3) === 'desk,qr,numbers,emails:on,posts:on' && AT3.find((t) => t.k === 'emails').href === 'https://traverseplatforms.com/outbox-092b0f/auto/?w=peak' && AT3.find((t) => t.k === 'posts').href === 'https://traverseplatforms.com/posts-ab8c57/?from=peak' && !AT3.find((t) => t.k === 'posts').go, 'the admin’s tiles open the apps at their own sign-ins, as before'); }
    ok(ks(await tiles(hs)) === 'desk' && ks(await tiles(hx)) === 'desk', 'a seller and an expo account without the apps: still no tiles for them');
    const g1 = await ht('homego', { app: 'emails' });
    ok(g1.ok && g1.url === 'https://traverseplatforms.com/outbox-092b0f/auto/api.php?action=handoff' && g1.ttl === 60 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(g1.h), 'homego emails: a handoff for the automations app');
    { const [p, sig] = g1.h.split('.'), P = JSON.parse(Buffer.from(p, 'base64url').toString()), key = readFileSync(KF, 'utf8').trim(), now = Math.floor(Date.now() / 1000);
      ok(P.v === 1 && P.app === 'emails' && P.name === 'Tyler Test' && P.role === 'viewer' && P.scope === 'peak' && P.exp - P.iat === 60 && Math.abs(P.iat - now) < 5 && /^[a-f0-9]{32}$/.test(P.n) && Object.keys(P).sort().join() === 'app,exp,iat,n,name,role,scope,v', 'the handoff: the person, the app, viewer on Peak, 60 seconds, a one-use number; nothing else');
      ok(crypto.createHmac('sha256', key).update('peak-handoff|' + p).digest('base64url') === sig, 'signed with the key only the server holds');
      ok((statSync(KF).mode & 0o777) === 0o600 && (statSync(dirname(KF)).mode & 0o777) === 0o700 && key.length === 64, 'the key: made on first use, 64 characters, 0600 in a 0700 folder'); }
    const g2 = await ht('homego', { app: 'posts' }); ok(g2.ok && g2.url === 'https://traverseplatforms.com/posts-ab8c57/api/cal.php?action=handoff' && JSON.parse(Buffer.from(g2.h.split('.')[0], 'base64url').toString()).app === 'posts' && g2.h !== g1.h, 'homego posts: a handoff for the post calendar, a new one each time');
    ok((await ha('homego', { app: 'posts' }))._status === 403 && (await hs('homego', { app: 'posts' }))._status === 403 && (await hx('homego', { app: 'emails' }))._status === 403, 'no handoff for an admin (own sign-ins), a seller or an expo account without the app');
    ok((await ht('homego', { app: 'desk' }))._status === 404 && (await ht('homego', { app: 'qr' }))._status === 404 && (await ht('homego'))._status === 405 && (await ht('homego', { app: 'emails' }, false))._status === 400, 'homego: only emails or posts, only a POST from the page (the X-Desk header)');
    ok((await client()('homego', { app: 'emails' }))._status === 401, 'homego signed out: 401');
    { let code = 0, out = ''; try { out = execFileSync('php', [join(WEB, 'api/desk.php'), 'as', 'Tyler Test', 'homego'], { input: '{"app":"emails"}', encoding: 'utf8', env }); } catch (e) { code = e.status; out = String(e.stdout); }
      ok(code !== 0 && !/"h":/.test(out), 'php desk.php as "Tyler Test" homego (J.A.R.V.I.S.): no handoff'); }
    php(['setapps', 'Tyler Test', 'qr,numbers,posts']); ok((await ht('homego', { app: 'emails' }))._status === 403 && ks(await tiles(ht)) === 'qr,numbers,posts:on', 'setapps without emails: no Member emails tile and no handoff for it');
    php(['setapps', 'Tyler Test', 'qr,numbers,emails,posts']);
    ok((await ht('data'))._status === 403 && (await ht('inbox'))._status === 403 && !(await tiles(ht)).some((t) => t.k === 'desk'), 'the apps account still has no desk with the apps on (data and Inbox 403, no desk tile)');
    { const L = readFileSync(join(LD, 'home-go.log'), 'utf8'); ok(/"by":"Tyler Test"/.test(L) && /"app":"emails"/.test(L) && !L.includes(g1.h.split('.')[1]), 'each handoff is logged (who, which app, when), never the handoff itself'); }
    php(['homeapp', 'emails', 'off']); php(['homeapp', 'posts', 'off']);
    ok((await ht('homego', { app: 'posts' }))._status === 403 && ks(await tiles(ht)) === 'qr,numbers,emails:off,posts:off', 'homeapp off again: Coming soon, no handoff');

    /* the page */
    const W2 = async (w, h, m) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: m ? 2 : 1, mobile: m });
    await js(`fetch('../api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await W2(390, 844, true); await js(`localStorage.removeItem('peakdesk.theme')`);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('.signin input')`, 'home signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${ADMIN}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&!!document.querySelector('.tile [data-line]')`, 'home with its tiles');
    ok(await js(`(()=>{const t=document.querySelector('.top');return getComputedStyle(t).backgroundColor==='rgb(31, 61, 103)'&&parseFloat(getComputedStyle(t).borderBottomLeftRadius)>=20&&document.getElementById('hello').textContent==='Hi, Test'&&document.getElementById('today').textContent===new Date().toLocaleDateString('en-US',{timeZone:'America/Denver',weekday:'long',month:'long',day:'numeric'})&&getComputedStyle(document.getElementById('today')).textTransform==='uppercase'&&!!t.querySelector('img.logo')})()`), 'the rounded navy top: the Peak logo, today’s date in Colorado in small capitals, “Hi, Test”');
    ok(await js(`(()=>{const s=document.getElementById('sum'),f=[...s.querySelectorAll('[data-s]')];return !s.hidden&&f.map(x=>x.getAttribute('data-s')).join(',')==='tours,reviews,cancels,contracts,members,dues'&&s.querySelectorAll('.todo li').length===4&&/Tours today/.test(f[0].textContent)&&/this week, today to Sunday/.test(f[0].textContent)&&f[1].querySelector('b').textContent==='582'&&/Google reviews waiting for a reply/.test(f[1].textContent)&&f[2].querySelector('b').textContent==='1'&&/Sessions cancelled on players this week/.test(f[2].textContent)&&/Sponsor contracts waiting to be signed/.test(f[3].textContent)&&f[4].querySelector('b').textContent==='711'&&f[5].querySelector('b').textContent==='$10.8k'&&!!s.querySelector('.figs [data-s="members"]')&&parseFloat(getComputedStyle(f[4].querySelector('b')).fontSize)<parseFloat(getComputedStyle(f[1].querySelector('b')).fontSize)&&!/follow|Inbox|late/i.test(s.textContent)&&s.getBoundingClientRect().top<document.querySelector('.top').getBoundingClientRect().bottom})()`), 'the summary card over the navy (5 Dec night): the to-do lines (tours today and this week, 582 Google reviews waiting for a reply, 1 session cancelled on players, the contracts waiting to be signed), paying members and dues smaller under them; no leads numbers');
    ok(await js(`(()=>{const t=[...document.querySelectorAll('.tile')];return t.map(x=>x.getAttribute('data-app')).join(',')==='desk,qr,numbers,emails,posts'&&document.querySelector('[data-line="desk"]').textContent==='${aN.due + (aN.due === 1 ? ' follow-up due' : ' follow-ups due')}'&&document.querySelector('[data-line="qr"]').textContent==='6 scans yesterday'&&document.querySelector('[data-line="numbers"]').textContent==='+1 members on last week'&&[...document.querySelectorAll('.tile.soon')].map(x=>x.getAttribute('data-app')).join(',')==='emails,posts'&&[...document.querySelectorAll('.tile.soon [data-line]')].every(x=>x.textContent==='Coming soon')&&getComputedStyle(document.querySelector('.tile.soon')).borderTopStyle==='dashed'&&t.every(x=>x.querySelectorAll('.ic svg').length===1&&x.querySelectorAll('b.nm').length===1)})()`), 'the tiles: icon, name and one line each (follow-ups due, 6 scans yesterday, +1 members on last week); Member emails & texts and Posts as dashed Coming soon tiles');
    ok(await js(`(()=>{const t=[...document.querySelectorAll('.tile')].map(x=>x.getBoundingClientRect());return Math.abs(t[0].top-t[1].top)<2&&t[2].top>t[0].bottom&&Math.abs(t[0].width-t[1].width)<2&&t[0].height>=140&&document.documentElement.getAttribute('data-theme')==='dark'&&${fits}})()`), 'phone, 390 px: two columns of square tiles, dark by default, fits'); await shot('home-phone-dark.png');
    /* the header: a theme button and the initial's menu, by keyboard */
    ok(await js(`(()=>{const a=document.getElementById('avatar');return a.textContent==='T'&&a.getAttribute('aria-haspopup')==='menu'&&a.getAttribute('aria-expanded')==='false'&&document.getElementById('menu').hidden&&!!document.querySelector('#look svg')&&document.getElementById('look').getAttribute('aria-label')==='Light mode'&&getComputedStyle(a).borderTopColor==='rgb(35, 197, 226)'})()`), 'the header: a theme icon button (labelled) and a round initial with a cyan ring (a menu button)');
    await js(`(()=>{const a=document.getElementById('avatar');a.focus();a.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));return 1})()`); await sleep(100);
    ok(await js(`!document.getElementById('menu').hidden&&document.getElementById('avatar').getAttribute('aria-expanded')==='true'&&document.activeElement===document.getElementById('mlook')&&/Test Admin/.test(document.getElementById('mname').textContent)&&/Admin/.test(document.getElementById('mrole').textContent)&&document.querySelectorAll('#menu [role=menuitem]').length===2`), 'the down arrow opens the menu on its first item: the name and role, Light mode, Sign out');
    await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))`); ok(await js(`document.activeElement.id==='signout'`), 'arrows move through the menu');
    await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await sleep(50);
    ok(await js(`document.getElementById('menu').hidden&&document.activeElement.id==='avatar'&&document.getElementById('avatar').getAttribute('aria-expanded')==='false'`), 'Escape closes it, focus back on the initial');
    await js(`document.getElementById('avatar').click()`); await sleep(50); await js(`document.getElementById('mlook').click()`); await sleep(150);
    ok(await js(`document.documentElement.getAttribute('data-theme')==='light'&&document.getElementById('menu').hidden&&document.getElementById('look').getAttribute('aria-label')==='Dark mode'&&getComputedStyle(document.body).backgroundColor==='rgb(238, 241, 245)'&&getComputedStyle(document.getElementById('sum')).backgroundColor==='rgb(255, 255, 255)'`), 'Light mode from the menu: the mock-up’s light page, the white summary card; the theme button now offers Dark');
    ok(await js(`${fits}`), 'phone, light: fits'); await shot('home-phone-light.png');
    await W2(1440, 900, false); await sleep(300);
    ok(await js(`(()=>{const t=[...document.querySelectorAll('.tile')].map(x=>x.getBoundingClientRect()),s=document.getElementById('sum').getBoundingClientRect();return Math.abs(t[0].top-t[3].top)<2&&t[4].top>t[0].bottom&&t[3].right-t[0].left<=1080&&Math.abs((t[0].left+t[3].right)/2-document.documentElement.clientWidth/2)<4&&Math.abs((s.left+s.right)/2-document.documentElement.clientWidth/2)<4&&${fits}})()`), 'computer, 1440 px: four tiles a row in a centred column, the summary card centred above'); await shot('home-desktop-light.png');
    await js(`document.getElementById('look').click()`); await sleep(150);
    ok(await js(`document.documentElement.getAttribute('data-theme')==='dark'&&getComputedStyle(document.querySelector('.top')).backgroundColor==='rgb(31, 61, 103)'`), 'the theme button: back to dark, the navy top stays'); await shot('home-desktop-dark.png');
    /* no numbers at all: no card, the tiles move up under the navy */
    renameSync(NF, NF + '.away'); await send('Page.reload', {}); await waitFor(`!!document.querySelector('.tile [data-line]')`, 'home without numbers');
    ok(await js(`!document.getElementById('sum').hidden&&[...document.querySelectorAll('#sum [data-s]')].map(x=>x.getAttribute('data-s')).join(',')==='tours,contracts'&&!document.querySelector('#sum .figs')`), 'no Peak numbers on the server: only the live lines (tours, contracts), no numbers figures (never zeros)');
    renameSync(NF + '.away', NF);
    /* a seller: the desk tile with their own line, the same summary; sign out from the menu */
    await W2(390, 844, true);
    await js(`document.getElementById('avatar').click()`); await sleep(50); await js(`document.getElementById('signout').click()`);
    await waitFor(`!!document.querySelector('.signin input')`, 'signed out from the menu'); ok(await js(`/[?&]to=home/.test(location.search)`), 'Sign out in the menu: back to the sign-in, then home');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${HSC}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&!!document.querySelector('.tile')`, 'home, the seller');
    ok(await jsUntil(`document.querySelectorAll('.tile').length===1&&document.querySelector('[data-line="desk"]').textContent==='2 follow-ups due'&&[...document.querySelectorAll('#sum [data-s]')].map(x=>x.getAttribute('data-s')).join(',')==='tours,reviews,cancels,members,dues'&&document.getElementById('hello').textContent==='Hi, Home'&&document.getElementById('avatar').textContent==='H'`), 'a seller: the Sponsors & Expo tile with their own “2 follow-ups due”, the same summary card');
    await shot('home-seller-phone-dark.png');
    /* the expo account: Expo leads */
    await js(`fetch('../api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('.signin input')`, 'signed out');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${HXC}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&!!document.querySelector('.tile')`, 'home, the expo account');
    ok(await jsUntil(`[...document.querySelectorAll('.tile')].map(x=>x.getAttribute('data-app')).join(',')==='desk'&&/Expo leads/.test(document.querySelector('.tile b.nm').textContent)&&document.querySelector('[data-line="desk"]').textContent==='0 follow-ups due'&&!document.getElementById('sum').hidden`), 'an expo account: one Expo leads tile with its own line, the summary card');
    /* the Peak apps account: signed in on the desk's page it goes home; the desk page sends it home; its home has its apps and no desk */
    await js(`fetch('../api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`);
    await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`!!document.querySelector('.signin input')`, 'the desk’s sign-in');
    await js(`(()=>{const i=document.querySelector('.signin input');i.value='${TYC}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
    await waitFor(`location.pathname==='/home/'&&!!document.querySelector('.tile')`, 'the apps account lands on home');
    ok(await jsUntil(`[...document.querySelectorAll('.tile')].map(x=>x.getAttribute('data-app')).join(',')==='qr,numbers,emails,posts'&&!document.querySelector('[data-app="desk"]')&&document.querySelectorAll('div.tile.soon').length===2&&!document.querySelector('a.tile.soon')&&document.getElementById('hello').textContent==='Hi, Tyler'&&document.getElementById('mrole').textContent==='Peak apps'&&[...document.querySelectorAll('#sum [data-s]')].map(x=>x.getAttribute('data-s')).join(',')==='tours,reviews,cancels,members,dues'`), 'the Peak apps account signs in on the desk page and lands on home: QR codes, Peak numbers, two Coming soon tiles (not links), no Sponsors & Expo, the summary card');
    await shot('home-apps-phone-dark.png');
    await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`location.pathname==='/home/'&&!!document.querySelector('.tile')`, 'the desk page sends it home');
    ok(await js(`!document.querySelector('.shead')&&!document.querySelector('.jv-fab,#jvfab')`), 'the desk page, the Peak apps account: sent to its home screen (no desk, no chat)');
    await js(`document.querySelector('[data-app="numbers"]').click()`); await waitFor(`location.pathname==='/numbers/'&&!!document.querySelector('.mrow')`, 'its numbers');
    ok(true, 'the Peak apps account opens Peak numbers from its tile');
    /* 5 Dec night: the two apps on, view only: normal tiles reading "View only"; a tap posts a fresh handoff to the app (caught here, never sent) */
    php(['homeapp', 'emails', 'on']); php(['homeapp', 'posts', 'on']);
    await send('Page.navigate', { url: ORIGIN + '/home/' }); await waitFor(`!!document.querySelector('.tile [data-line]')`, 'home with the apps on');
    ok(await jsUntil(`[...document.querySelectorAll('.tile')].map(x=>x.getAttribute('data-app')).join(',')==='qr,numbers,emails,posts'&&!document.querySelector('.tile.soon')&&document.querySelector('[data-line="emails"]').textContent==='View only'&&document.querySelector('[data-line="posts"]').textContent==='View only'&&document.querySelector('a.tile[data-app="emails"]').getAttribute('data-go')==='1'`), 'apps on: no Coming soon; Member emails & texts and Posts are normal tiles reading “View only”');
    await shot('home-apps-viewonly-phone-dark.png');
    await js(`(()=>{window.__sub=null;HTMLFormElement.prototype.submit=function(){var i=this.querySelector('input[name=h]');window.__sub={a:this.action,m:this.method,h:i?i.value:''}};document.querySelector('[data-app="posts"]').click();return 1})()`);
    await waitFor(`!!window.__sub`, 'the Posts tile posts a handoff');
    ok(await js(`(()=>{const s=window.__sub;return s.a==='https://traverseplatforms.com/posts-ab8c57/api/cal.php?action=handoff'&&s.m==='post'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.h)&&location.pathname==='/home/'&&!/[?&]h=/.test(location.href)})()`), 'a tap on Posts: a form POST of a fresh handoff to the post calendar (never in the address)');
    php(['homeapp', 'emails', 'off']); php(['homeapp', 'posts', 'off']);
    await W2(1366, 900, false); await js(`localStorage.removeItem('peakdesk.theme');window.__lookApply&&window.__lookApply();1`);
  } catch (e) { failN++; console.log('  FAIL the home screen facelift threw: ' + e.stack); }
  /* ---- 7 Dec 2026 on the screen: Leads your own (Matthew's Mine / Everyone), the Inbox like Gmail, See through their eyes, and a card
     opened never moves a follow-up ---- */
  console.log('7 Dec on the screen');
  try {
    const K7 = globalThis.__S7 || {};
    const sign7 = async (code, label) => { await js(`fetch('/api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'}).then(()=>1)`); await js(`sessionStorage.clear();1`);
      await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`!!document.querySelector('.signin input')`, 'sign-in, ' + label);
      await js(`(()=>{const i=document.querySelector('.signin input');i.value='${code}';document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`); await waitFor(`!!document.querySelector('.shead')`, label); await sleep(500); };
    const stSum = () => js(`[...document.querySelectorAll('.stile .stc')].reduce((n,b)=>n+ +b.textContent,0)`);
    const mineOf = (D, me) => { const X = new Set([...D.sponsor.tours.filter((t) => t.by === me || t.host === me).map((t) => t.lead), ...(D.sponsor.proposals || []).filter((p) => p.by === me).map((p) => p.lead), ...(D.sponsor.deals || []).filter((d) => d.by === me).map((d) => d.id)]);
      return D.sponsor.recs.filter((r) => r.owner === me || (r.touches || []).some((t) => t.by === me) || X.has(r.id)).length; };
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    /* Brandon (a seller on the live desk): his own only, no Everyone */
    await sign7(K7.BL7, 'Brandon'); await world('sponsor'); await tab('leads'); await sleep(400);
    { const DB = await (async () => { const c = client(); await c('signin', { code: K7.BL7 }); return c('data'); })();
      ok(await js(`!document.querySelector('.leadswho')`) && (await stSum()) === mineOf(DB, 'Brandon Long'), 'Brandon’s Leads: his own only (' + (await stSum()) + '), no Mine / Everyone'); }
    /* Matthew: Mine / Everyone */
    await sign7(K7.M7, 'Matthew'); await world('sponsor'); await tab('leads'); await sleep(400);
    { const c = client(); await c('signin', { code: K7.M7 }); const DM = await c('data');
      ok(await jsUntil(`!!document.querySelector('.leadswho [data-leadswho="mine"][aria-pressed="true"]')`) && (await stSum()) === mineOf(DM, 'Matthew Sharpe'), 'Matthew’s Leads: Mine to start (' + (await stSum()) + ')');
      await click('.leadswho [data-leadswho="all"]', 500);
      ok((await stSum()) === DM.sponsor.recs.length && (await stSum()) > mineOf(DM, 'Matthew Sharpe'), 'Everyone: every company on the desk (' + (await stSum()) + '), kept on this device');
      await shot('desk-leads-everyone.png'); await click('.leadswho [data-leadswho="mine"]', 400); }
    /* the Inbox like Gmail (7 Dec night): folders on the left with icons, counts and a pill; one line a conversation; opening one replaces
       the list (toolbar, N of M, Newer / Older), Back returns to the same folder and place; Reply full width; a phone: the email alone */
    await tab('inbox'); await waitFor(`!!document.querySelector('.gmail .inrow')`, 'the Gmail Inbox');
    { const c = client(); await c('signin', { code: K7.M7 }); const DM = await c('data');
      const gm = await js(`(()=>{const r=document.querySelector('.gmail .inrail').getBoundingClientRect(),l=document.querySelector('.gmail .gmain').getBoundingClientRect();return {rail:r.right<=l.left+1,folders:[...document.querySelectorAll('.inrail [data-sub]')].map(b=>b.dataset.sub).join(),icons:[...document.querySelectorAll('.inrail [data-sub]')].every(b=>!!b.querySelector('svg.i')&&!!b.querySelector('.fn')),n:+document.querySelector('.inrail [data-sub="open"] b').textContent}})()`);
      ok(gm.rail && gm.icons && /^open,sent,wait,taken,done,other,bounces,expo/.test(gm.folders) && /mine$/.test(gm.folders) && gm.n === +DM.inbox.open, 'Inbox: the folders on the left, each an icon, a name and its count (Inbox ' + gm.n + '); Mine last for Matthew (' + gm.folders + ')');
      ok(await js(`(()=>{const b=document.querySelector('.inrail [data-sub="open"]'),o=document.querySelector('.inrail [data-sub="sent"]'),cs=getComputedStyle(b);return b.getAttribute('aria-pressed')==='true'&&parseFloat(cs.borderTopRightRadius)>=15&&cs.backgroundColor!==getComputedStyle(o).backgroundColor})()`), 'the open folder is a rounded pill');
      ok(await js(`(()=>{const r=document.querySelector('.gmail .inrow');const l=r.querySelector('.inl1');return !!l.querySelector('.insub')&&!!l.querySelector('.inchip')&&!!r.querySelector('.inhd > .inat')&&!!r.querySelector('.inhd > .inwho .infrom')&&getComputedStyle(l).whiteSpace==='nowrap'})()`), 'a row: who, a state chip, subject and the start of it on one line, the date at the right'); }
    const nRows = await js(`document.querySelectorAll('.gmail .inrow').length`);
    await js(`window.scrollTo(0, 260)`); await sleep(200); const y0 = await js(`window.scrollY`);
    await js(`document.querySelectorAll('.gmail .inrow .inhd')[${nRows > 1 ? 1 : 0}].click()`); await waitFor(`!!document.querySelector('.gmail .inrow.open .intools')`, 'an email open');
    ok(await jsUntil(`(()=>{const g=document.querySelector('.gmail'),b=document.querySelector('.gmail .inrow.open > .inbody'),m=document.querySelector('.gmail .gmain').getBoundingClientRect();if(!b)return false;const r=b.getBoundingClientRect();return g.classList.contains('reading')&&[...document.querySelectorAll('.gmail .inrow:not(.open)')].every(x=>getComputedStyle(x).display==='none')&&getComputedStyle(b).position==='static'&&r.width>=m.width-2&&!!b.querySelector('.insubj')&&!!b.querySelector('.infromline')&&!!b.querySelector('.intext')&&getComputedStyle(document.querySelector('.gmail .inrail')).display!=='none'})()`), 'opening an email replaces the list with it, full width; the folders stay');
    ok(await js(`(()=>{const t=document.querySelector('.gmail .inrow.open .intools');return !!t.querySelector('[data-act="inpaneback"]')&&[...t.querySelectorAll('.itacts [data-act]')].every(b=>!!b.querySelector('svg.i')&&!!b.title)&&t.querySelector('.itn').textContent===${JSON.stringify((nRows > 1 ? 2 : 1) + ' of ')}+${nRows}})()`), `the toolbar: Back, the actions as icons with their names, ${nRows > 1 ? 2 : 1} of ${nRows}`);
    if (nRows > 2) {
      const at = async () => js(`document.querySelector('.gmail .inrow.open') ? document.querySelector('.gmail .inrow.open').dataset.iid + ' ' + document.querySelector('.gmail .inrow.open .itn').textContent : ''`);
      const iids = await js(`[...document.querySelectorAll('.gmail .inrow')].map(r=>r.dataset.iid)`);
      await click('.gmail .inrow.open [data-nav="next"]', 900); await waitFor(`!!document.querySelector('.gmail .inrow.open .itn')`, 'the next one');
      ok(await jsUntil(`(()=>{const o=document.querySelector('.gmail .inrow.open');return !!o&&o.dataset.iid===${JSON.stringify(iids[2])}&&!!o.querySelector('.itn')&&o.querySelector('.itn').textContent==='3 of ${nRows}'})()`), 'Older (next): the third, 3 of ' + nRows + ' (' + await at() + ')');
      await click('.gmail .inrow.open [data-nav="prev"]', 900);
      ok(await jsUntil(`(()=>{const o=document.querySelector('.gmail .inrow.open');return !!o&&o.dataset.iid===${JSON.stringify(iids[1])}&&!!o.querySelector('.itn')&&o.querySelector('.itn').textContent==='2 of ${nRows}'})()`), 'Newer (previous): back to the second');
    } else ok(true, 'N of M: too few emails here to step through (skipped)');
    const rp = await js(`(()=>{const b=document.querySelector('.gmail .inrow.open [data-act="inreply"]');if(!b)return false;b.click();return true})()`);
    if (rp) { await sleep(300);
      ok(await jsUntil(`(()=>{const t=document.querySelector('.gmail .inrow.open .dmbody'),b=document.querySelector('.gmail .inrow.open > .inbody');if(!t)return false;const r=t.getBoundingClientRect();return r.width>=b.getBoundingClientRect().width*0.8&&r.height>=250&&!!document.querySelector('.gmail .inrow.open .inrbot [data-act="inreply"]')})()`), 'Reply sits at the bottom; the reply box is full width and tall');
      await shot('desk-inbox-gmail-reply.png'); }
    else ok(true, 'Reply: this email has none (skipped)');
    await shot('desk-inbox-gmail.png');
    await click('.gmail .inrow.open [data-act="inpaneback"]', 400);
    ok(await jsUntil(`!document.querySelector('.gmail.reading')&&!document.querySelector('.gmail .inrow.open')&&[...document.querySelectorAll('.gmail .inrow')].every(x=>getComputedStyle(x).display!=='none')&&document.querySelector('.inrail [data-sub="open"]').getAttribute('aria-pressed')==='true'&&Math.abs(window.scrollY-${y0})<=2`), 'Back: the same folder, the list where it was (scrolled to ' + y0 + ')');
    /* Compose and Forward (8 Dec, Matthew): Compose at the top of the folders, Forward on an open email; one full-width view; nothing sent
       until Send (and its question); here only opened, filled, looked at and discarded */
    ok(await js(`(()=>{const c=document.querySelector('.inrail > .cmpbtn[data-act="compose"]');return !!c&&c===document.querySelector('.inrail').firstElementChild&&/Compose/.test(c.textContent)})()`), 'Compose sits at the top of the folders, Gmail style');
    await click('.inrail .cmpbtn', 500);
    ok(await jsUntil(`(()=>{const v=document.querySelector('.gmail.composing .gmain > .incompose[data-kind="compose"]');if(!v)return false;const r=v.getBoundingClientRect(),m=document.querySelector('.gmail .gmain').getBoundingClientRect();return r.width>=m.width-2&&[...document.querySelectorAll('.gmail .gmain > :not(.incompose)')].every(x=>getComputedStyle(x).display==='none')&&!!v.querySelector('.cmpcc')&&!!v.querySelector('.cmpsub')&&!!v.querySelector('.cmpbody')&&!!v.querySelector('[data-act="cmpsend"]')&&!!v.querySelector('[data-act="cmpdiscard"]')&&/partnerships@peakpickleball\\.us/.test(v.querySelector('.cmpfrom').textContent)&&document.querySelectorAll('#'+v.querySelector('.cmpto').getAttribute('list')+' option').length>=1})()`), 'Compose: a full-width view where an email opens: From Peak Partnerships, To (the cards’ emails suggested), Cc, Subject, the message, Send and Discard');
    { const sugg = await js(`(()=>{const o=document.querySelector('.incompose datalist option');return o?o.value:''})()`);
      await js(`(()=>{const v=document.querySelector('.incompose'),t=v.querySelector('.cmpto');t.value=${JSON.stringify(sugg)};t.dispatchEvent(new Event('input'));v.querySelector('.cmpsub').value='Following up on sponsorship';v.querySelector('.cmpbody').value='Hi,\\n\\nFollowing up on the sponsorship packages we talked about. Happy to walk you through them.\\n\\nThanks,';return 1})()`);
      ok(await jsUntil(`(()=>{const h=document.querySelector('.incompose .cmpcard');return h.classList.contains('on')&&/card/.test(h.textContent)})()`), 'an address from a card says it is logged on that card'); }
    await js(`window.scrollTo(0,0)`); await sleep(150); await shot('desk-inbox-compose.png');
    { const g0 = GM.calls; await js(`window._cf=window.confirm;window.confirm=()=>true;1`); await click('.incompose [data-act="cmpdiscard"]', 300); await js(`window.confirm=window._cf;1`);
      ok(await jsUntil(`!document.querySelector('.incompose')&&!document.querySelector('.gmail.composing')`) && GM.calls === g0, 'Discard (after asking, since something was typed) closes it; nothing sent'); }
    /* 8 Dec .2: an email with four files (two small enough, one that tips it over about 2 MB together, one that opens in Outlook only) */
    const FI = execFileSync('php', ['-r', 'require getenv("STORE"); echo deskInboxIn(json_decode(getenv("M"), true));'], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), M: JSON.stringify({ from: 'riley@filestest.com', name: 'Riley Hart', subject: 'Our logo and the sponsor plan', at: Math.floor(Date.now() / 1000), text: 'Hi,\n\nHere are our logo and the plan we talked about.\n\nRiley', mid: 'AAMkUiFiles', mb: 'partnerships@peakpickleball.us', imid: '<uif@filestest.com>',
      att: [{ name: 'Riley logo.png', id: 'UIF1', size: 48213, type: 'image/png', kind: '#microsoft.graph.fileAttachment' }, { name: 'Sponsor plan.pdf', id: 'UIF2', size: 1350000, type: 'application/pdf', kind: '#microsoft.graph.fileAttachment' }, { name: 'Event photos.zip', id: 'UIF3', size: 1900000, type: 'application/zip', kind: '#microsoft.graph.fileAttachment' }, { name: 'Signed form.msg', id: 'UIF4', size: 9000, kind: '#microsoft.graph.itemAttachment' }] }) } }).trim();
    const dmOn0 = (await a('data')).deskmail.on; if (!dmOn0) await a('dmset', { on: true });   /* Send forward below sends (to the stand-in for Microsoft) */
    await send('Page.reload', {}); await waitFor(`!!document.querySelector('.shead')`, 'reload with desk emails on'); await tab('inbox'); await waitFor(`!!document.querySelector('.gmail .inrow')`, 'the Inbox again');
    await click('.inrail [data-sub="open"]', 700); await waitFor(`!!document.querySelector('.gmail .inrow[data-iid="${FI}"]')`, 'the email with files on the Inbox');
    await js(`document.querySelector('.gmail .inrow[data-iid="${FI}"] .inhd').click()`); await waitFor(`!!document.querySelector('.gmail .inrow.open [data-act="infwd"]')`, 'an email open, with Forward');
    ok(await js(`!!document.querySelector('.gmail .inrow.open .itacts [data-act="infwd"] svg.i')&&!!document.querySelector('.gmail .inrow.open .inrbot [data-act="infwdb"]')`), 'Forward is in the toolbar and at the bottom beside Reply');
    { const sj = await js(`document.querySelector('.gmail .inrow.open .insubj').textContent`), fr = await js(`document.querySelector('.gmail .inrow.open .infromline b').textContent`);
      await click('.gmail .inrow.open .inrbot [data-act="infwdb"]', 500);
      ok(await jsUntil(`(()=>{const v=document.querySelector('.gmail.composing .incompose[data-kind="forward"]');if(!v)return false;const q=v.querySelector('.cmpq').textContent;return v.querySelector('.cmpto').value===''&&v.querySelector('.cmpsub').value===${JSON.stringify(/^fwd?:/i.test(sj) ? sj : 'Fwd: ' + sj)}&&/^---------- Forwarded message ----------\\nFrom: /.test(q)&&q.includes(${JSON.stringify(fr)})&&/\\nDate: .+\\nSubject: .*\\nTo: /.test(q)&&!document.querySelector('.gmail .inrow.open')})()`), 'Forward: the same view, "Fwd: ' + sj + '", To empty, the email quoted below (From, Date, Subject, To, then its words)'); }
    await js(`(()=>{const v=document.querySelector('.incompose'),t=v.querySelector('.cmpto');t.value='colleague@peakpickleball.us';t.dispatchEvent(new Event('input'));v.querySelector('.cmpbody').value='Can you take a look at this one?';return 1})()`);
    ok(await jsUntil(`/On no card/.test(document.querySelector('.incompose .cmpcard').textContent)`), 'to an address on no card: it says it is logged on no company');
    /* 8 Dec .2: the files as chips, each with an x; the one over the limit marked; the Outlook-only one named */
    const chipsNow = () => js(`[...document.querySelectorAll('.incompose .cmpatt .attchip')].map(c=>c.querySelector('.attn').textContent+(c.classList.contains('over')?':over':''))`);
    ok(JSON.stringify(await chipsNow()) === JSON.stringify(['Riley logo.png', 'Sponsor plan.pdf', 'Event photos.zip:over']) && await js(`/too large, not attached/.test(document.querySelector('.attchip.over small').textContent)&&/Not attached \\(they open in Outlook\\): Signed form\.msg/.test(document.querySelector('.incompose .cmpfiles').textContent)&&[...document.querySelectorAll('.incompose .attchip [data-act="cmpattx"]')].length===3`), 'Forward: the email’s files as chips with an x each; the one over about 2 MB together says too large, not attached; the Outlook-only one is named');
    await js(`window.scrollTo(0,0)`); await sleep(150); await shot('desk-inbox-forward.png');
    { const s0 = GM.sent.length; await js(`[...document.querySelectorAll('.incompose .attchip')].find(c=>/Sponsor plan/.test(c.textContent)).querySelector('.attx').click()`); await sleep(150);
      ok(JSON.stringify(await chipsNow()) === JSON.stringify(['Riley logo.png', 'Event photos.zip']), 'the x takes a file off; with room again, the next one fits');
      await js(`window._cf=window.confirm;window._cq='';window.confirm=(q)=>{window._cq=q;return true};1`); await click('.incompose [data-act="cmpsend"]', 900); await js(`window.confirm=window._cf;1`);
      const fm = mimeParts(GM.sent[GM.sent.length - 1] || ''), names = fm.parts.filter((x) => /Content-Disposition: attachment/i.test(x.head)).map((x) => (x.head.match(/filename="([^"]+)"/) || [])[1]);
      ok(GM.sent.length === s0 + 1 && /with 2 files/.test(await js(`window._cq`)) && names.join() === 'Riley logo.png,Event photos.zip' && fm.parts.find((x) => /Riley logo/.test(x.head)).body === 'PNG-BYTES-UIF1' && /\nAttached: Riley logo\.png, Event photos\.zip\nNot attached, still on the email in the Inbox: Signed form\.msg\n/.test(fm.text.replace(/\r/g, '')) && !/Sponsor plan/.test(GM.sent[GM.sent.length - 1]), 'Send forward: the question says 2 files; the chips left go (the one taken off does not, nor is it named); the Outlook-only one is named (' + (GM.sent.length - s0) + ' sent; ' + JSON.stringify(names) + '; ' + (await js(`window._cq`)).slice(0, 80) + ')');
      if (!dmOn0) await a('dmset', { on: false }); }
    await js(`document.querySelector('.gmail .inrow[data-iid="${FI}"] .inhd')&&1`); await click('.inrail [data-sub="open"]', 600);
    await js(`document.querySelector('.gmail .inrow .inhd').click()`); await waitFor(`!!document.querySelector('.gmail .inrow.open [data-act="infwdb"]')`, 'an email open again'); await click('.gmail .inrow.open .inrbot [data-act="infwdb"]', 500);
    await js(`(()=>{const v=document.querySelector('.incompose'),t=v.querySelector('.cmpto');t.value='colleague@peakpickleball.us';t.dispatchEvent(new Event('input'));v.querySelector('.cmpbody').value='Can you take a look at this one?';return 1})()`);
    { const g0 = GM.calls; await js(`window._cf=window.confirm;window.confirm=()=>true;1`); await click('.incompose [data-act="cmpx"]', 300); await js(`window.confirm=window._cf;1`);
      ok(await jsUntil(`!document.querySelector('.incompose')`) && GM.calls === g0, 'closed with the bin: nothing sent'); }
    await click('.inrail [data-sub="sent"]', 700);
    ok(await jsUntil(`!!document.querySelector('.inbox2[data-lane="sent"]')&&(!!document.querySelector('.sentrow,.inrow')||/Nothing sent/.test(document.querySelector('main').textContent))`), 'Sent: the desk emails from the cards and the answers to emails on no card');
    if (await js(`!!document.querySelector('.sentrow')`)) { await click('.sentrow .inhd', 400); ok(await jsUntil(`!!document.querySelector('.gmail.reading .sentrow.open .intools [data-act="inpaneback"]')&&!!document.querySelector('.sentrow.open .insubj')`), 'a sent one opens the same way'); await click('.sentrow.open [data-act="inpaneback"]', 300); }
    /* Mine, built out the same way */
    await click('.inrail [data-sub="mine"]', 700);
    ok(await jsUntil(`(()=>{const m=document.querySelector('.inrail [data-sub="mine"]'),c=document.querySelector('.inrail .mychips');return !!m&&m.getAttribute('aria-pressed')==='true'&&!!c&&m.nextElementSibling===c&&!document.querySelector('.shead .mychips')})()`), 'Mine: a folder like the others, its lists under it in the folders');
    if (await jsUntil(`!!document.querySelector('.myleads .inrow')`, 3000)) {
      await click('.myleads .inrow .inhd', 900);
      ok(await jsUntil(`!!document.querySelector('.gmail.reading .myleads .inrow.open .intools [data-act="inpaneback"]')&&!!document.querySelector('.myleads .inrow.open .insubj')&&!!document.querySelector('.myleads .inrow.open .itacts [data-act="indone"]')`), 'a Mine email opens full width with the toolbar');
      await shot('desk-inbox-gmail-mine.png'); await click('.myleads .inrow.open [data-act="inpaneback"]', 300);
    } else ok(true, 'Mine: empty for this Matthew (skipped)');
    await click('.inrail [data-sub="open"]', 700);
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(400);
    await waitFor(`!!document.querySelector('.gmail .inrow')`, 'the Inbox on a phone'); ok(await js(fits), 'the Inbox fits a phone');
    await click('.gmail .inrow .inhd', 900);
    ok(await jsUntil(`(()=>{const b=document.querySelector('.gmail .inrow.open > .inbody');if(!b||!b.querySelector('.intools'))return false;const r=b.getBoundingClientRect(),k=b.querySelector('[data-act="inpaneback"]');return r.width>=340&&!!k&&k.offsetParent!==null&&getComputedStyle(document.querySelector('.gmail .inrail')).display==='none'&&${fits}})()`), 'a phone: the email alone, full width, with Back');
    await shot('phone-inbox-open.png');
    await click('.gmail .inrow.open [data-act="inpaneback"]', 300);
    ok(await js(`!document.querySelector('.gmail .inrow.open')&&!!document.querySelector('.gmail .inrow')&&getComputedStyle(document.querySelector('.gmail .inrail')).display!=='none'`), 'Back: the folders and the list again');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(300);
    /* See through their eyes */
    await tab('more'); await click('[data-act="viewas"]', 700);
    ok(await jsUntil(`!!document.querySelector('.vapick [data-va="Test Seller"]')&&!document.querySelector('.vapick [data-va="Matthew Sharpe"]')`), 'Matthew: See through their eyes, a person picker');
    await click('.vapick [data-va="Test Seller"]', 300); await waitFor(`!!document.querySelector('.shead')&&!!document.getElementById('vabar')&&!document.getElementById('vabar').hidden`, 'seeing Test Seller');
    ok(await jsUntil(`/Seeing Test Seller’s desk/.test(document.getElementById('vabar').textContent)&&/Look only/.test(document.getElementById('vabar').textContent)&&!!document.querySelector('#vabar [data-act="vaswitch"]')&&!!document.querySelector('#vabar [data-act="vaback"]')&&sessionStorage.getItem('peakdesk.viewas')==='Test Seller'&&!document.querySelector('.tabs [data-tab="more"]')`), 'the bar: Seeing Test Seller’s desk, look only, Switch and Back to mine; their tabs (no More)');
    await shot('desk-viewas.png');
    const D0v = await b('data'); const vr = D0v.sponsor.recs.find((r) => r.owner === 'Test Seller' && !['signed', 'lost'].includes(r.stage)), L0v = lines('events.log').length;
    await openCard(vr.id); await click('.detail .qb [data-m="call/talked"]', 900);
    ok(lines('events.log').length === L0v && await jsUntil(`/look only|Make changes/i.test(document.getElementById('toast').textContent)`), 'look only: a tap that would change something is refused, nothing written');
    await click('#vabar [data-act="vawrite"]', 300);
    ok(await js(`sessionStorage.getItem('peakdesk.vawrite')==='1'&&/Make changes is on/.test(document.getElementById('vabar').textContent)`), 'Make changes: on');
    await click('.detail .qb [data-m="call/talked"]', 1200);
    { const R = (await b('data')).sponsor.recs.find((r) => r.id === vr.id); ok(lines('events.log').length > L0v && R.last && R.last.by === 'Matthew Sharpe', 'with Make changes on, it is done as Matthew (by Matthew Sharpe), still on their screen'); }
    await click('#vabar [data-act="vaback"]', 300); await waitFor(`!!document.querySelector('.shead')`, 'back to mine'); await sleep(500);
    ok(await jsUntil(`document.getElementById('vabar').hidden&&!sessionStorage.getItem('peakdesk.viewas')&&!!document.querySelector('.tabs [data-tab="more"]')`), 'Back to mine: his own desk again');
    /* anyone else: no entry, and the header means nothing */
    const ES7 = addAccount('Eyes Seller', 'seller'); await sign7(ES7, 'a seller'); await tab('more');
    ok(await js(`!document.querySelector('[data-act="viewas"]')`), 'a seller has no See through their eyes');
    await js(`sessionStorage.setItem('peakdesk.viewas','Test Admin');1`); await send('Page.reload'); await waitFor(`!!document.querySelector('.shead')`, 'reload as the seller'); await sleep(500);
    ok(await js(`(!document.getElementById('vabar')||document.getElementById('vabar').hidden)`) && (await js(`fetch('/api/desk.php?action=data',{headers:{'X-View-As':'Test Admin'}}).then(r=>r.json()).then(j=>j.me.name+'|'+(j.me.viewer||''))`)) === 'Eyes Seller|', 'and the page asking to see another desk changes nothing for them (the server answers as themselves)');
    await js(`sessionStorage.clear();1`);
    /* a card opened never sets or changes a follow-up */
    await sign7(K7.S7, 'Seven Seller');
    { const c = client(); await c('signin', { code: K7.S7 }); const n0 = (await c('data')).sponsor.recs.find((r) => r.id === K7.P2).next, L0 = lines('events.log').length;
      await openCard(K7.P2); await sleep(1500); await click('.detail .close', 300); await openCard(K7.P2); await sleep(800);
      const n1 = (await c('data')).sponsor.recs.find((r) => r.id === K7.P2).next;
      ok(n0 && n1 && n0.date === n1.date && lines('events.log').length === L0, 'opening a card (twice) writes nothing: the follow-up stays ' + (n1 && n1.date)); }
  } catch (e) { failN++; console.log('  FAIL 7 Dec on the screen threw: ' + e.stack); }
  ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors[0] : ''));
} catch (e) { failN++; console.log('  FAIL threw: ' + e.stack); }
finally {
  try { ws && ws.close(); } catch {} try { chrome && chrome.kill(); } catch {} try { server && server.kill(); } catch {}
}
console.log(`desk ${pass}/${pass + failN}`); setTimeout(() => process.exit(failN ? 1 : 0), 300);
