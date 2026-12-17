// Peak email: Matthew's own Inbox sorted into folders by sender (inbox-sort.php). Own throwaway data folder and a stand-in for Microsoft:
// NOTHING here reaches Microsoft.   node matthew/peak-pickleball-sponsorship/mail/tests/inbox-sort-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(HERE, '..', 'public');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'peaksort-'));
const DATA = path.join(TMP, 'mail-data'), DESK = path.join(TMP, 'desk-data');
fs.mkdirSync(DATA); fs.mkdirSync(DESK);
const MPORT = +process.env.SORT_MPORT || 8795;
let pass = 0, failN = 0;
const ok = (c, what) => { if (c) pass++; else { failN++; console.log('FAIL:', what); } };
fs.writeFileSync(path.join(DATA, 'app.json'), JSON.stringify({ client_id: '11111111-2222-3333-4444-555555555555', tenant: '66666666-7777-8888-9999-000000000000', secret: 'mock-secret-not-real' }));

const NOW = Math.floor(Date.now() / 1000), iso = s => new Date(s * 1000).toISOString();
const msg = (id, from, subject = 'Hello', at = NOW - 600) => ({ id, from: { emailAddress: { address: from } }, subject, receivedDateTime: iso(at), internetMessageId: '<' + id + '@x>' });
const M = { sfolders: [], sinbox: [], smoves: [], screated: [], scalls: [], sfail: 0, folders: [{ id: 'F-Tyler', displayName: 'Tyler' }, { id: 'F-Cammie', displayName: 'Cammie' }], inbox: [], moves: [], created: [], calls: [], moveFail: 0 };
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); M.calls.push(req.method + ' ' + u.pathname);
    const j = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.method === 'POST' && /\/oauth2\/v2.0\/token$/.test(u.pathname)) return j(200, { access_token: 'AT-1', refresh_token: 'RT-1', expires_in: 3600 });
    const sh = u.pathname.match(/^\/graph\/v1\.0\/users\/partnerships(?:%40|@)peakpickleball\.us(\/.*)$/);
    if (sh) {   /* Peak Partnerships' shared mailbox (17 Dec 2026) */
      const q = sh[1]; M.scalls.push(req.method + ' ' + q);
      if (req.method === 'GET' && q === '/mailFolders/inbox/childFolders') return j(200, { value: M.sfolders });
      if (req.method === 'POST' && q === '/mailFolders/inbox/childFolders') { const n = JSON.parse(b).displayName; const f = { id: 'SF-' + n, displayName: n }; M.sfolders.push(f); M.screated.push(n); return j(201, f); }
      if (req.method === 'GET' && q === '/mailFolders/inbox/messages') { const since = Date.parse((u.searchParams.get('$filter') || '').replace('receivedDateTime ge ', '')) || 0; return j(200, { value: M.sinbox.filter(x => Date.parse(x.receivedDateTime) >= since) }); }
      const sm = q.match(/^\/messages\/([^/]+)\/move$/);
      if (req.method === 'POST' && sm) { if (M.sfail) return j(M.sfail, { error: { message: 'no' } }); M.smoves.push([decodeURIComponent(sm[1]), JSON.parse(b).destinationId]); M.sinbox = M.sinbox.filter(x => x.id !== decodeURIComponent(sm[1])); return j(201, { id: 'new-' + sm[1] }); }
      return j(404, { error: { message: 'unexpected shared ' + req.method + ' ' + q } });
    }
    if (!u.pathname.startsWith('/graph/v1.0/me/')) return j(404, { error: { message: 'not mine: ' + u.pathname } });
    const p = u.pathname.slice('/graph'.length);
    if (req.method === 'GET' && p === '/v1.0/me/mailFolders/inbox/childFolders') return j(200, { value: M.folders });
    if (req.method === 'POST' && p === '/v1.0/me/mailFolders/inbox/childFolders') { const n = JSON.parse(b).displayName; const f = { id: 'F-' + n, displayName: n }; M.folders.push(f); M.created.push(n); return j(201, f); }
    if (req.method === 'GET' && p === '/v1.0/me/mailFolders/inbox/messages') return j(200, { value: M.inbox });
    const mv = p.match(/^\/v1\.0\/me\/messages\/([^/]+)\/move$/);
    if (req.method === 'POST' && mv) { if (M.moveFail) return j(M.moveFail, { error: { message: 'no' } }); M.moves.push([decodeURIComponent(mv[1]), JSON.parse(b).destinationId]); return j(201, { id: 'new-' + mv[1] }); }
    return j(404, { error: { message: 'unexpected ' + req.method + ' ' + p } });
  });
}).listen(MPORT, '127.0.0.1');
const ENV = { ...process.env, PEAK_MAIL_DATA: DATA, PEAK_DESK_DATA: DESK, PEAK_MAIL_MOCK: 'http://127.0.0.1:' + MPORT, PEAK_MAIL_NOW: String(NOW) };
const php = code => new Promise(res => { const p = spawn('php', ['-r', 'require getenv("LIB"); require getenv("SORT"); ' + code], { env: { ...ENV, LIB: path.join(PUB, 'lib.php'), SORT: path.join(PUB, 'inbox-sort.php') } }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', () => res(o)); });
const sort = async (days = 3) => { const o = await php('echo json_encode(pmInboxSort(' + days + '));'); try { return JSON.parse(o); } catch { return { raw: o }; } };

await php('pmW("ms.json", ["email" => "m.sharpe@peakpickleball.us", "name" => "Matthew Sharpe", "status" => "ok", "tok" => pmSeal(["r" => "RT-9", "a" => "AT-9", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]); echo "ok";');
/* someone Matthew emailed from his own mailbox (on the hourly read's list): left until the read has seen it */
fs.writeFileSync(path.join(DATA, 'lists.json'), JSON.stringify({ lists: { sponsor: [{ to: 'coach2consulting@gmail.com', hold: '', person: 'Coach', company: 'C2', org: 'o1', kind: 'lead' }] } }));
await php('pmLog(["t" => "sent", "to" => "coach2consulting@gmail.com", "at" => time() - 86400, "l" => "x", "from" => "m.sharpe@peakpickleball.us"]); echo "ok";');

/* the map and folder lookup, pure */
let o = await php('$m = pmSortDefault(); echo json_encode(array_map(fn($a) => pmSortFolder($a, $m), ["TylerSomogye@PeakPickleball.us","cammiewilson@peakpickleball.us","nnekasmith@peakpickleball.us","scottwilson@peakpickleball.us","operations@peakpickleball.us","quickbooks@notification.intuit.com","coach2consulting@gmail.com","lance@peakpickleball.us","partnerships@peakpickleball.us","matthewsharpe@peakpickleball.us","MicrosoftExchange329e71ec88ae4615bbc36ab6ce41109e@peakpickleball.us","postmaster@peakpickleball.us","someone@else.com",""]));');
ok(o === '["Tyler","Cammie","Nneka","Scott","Bookkeeping","Bookkeeping","Bookkeeping","Peak team","","","","","",""]', 'sender to folder map: ' + o);

M.inbox = [
  msg('t1', 'tylersomogye@peakpickleball.us', 'RE: tour'), msg('c1', 'cammiewilson@peakpickleball.us'), msg('n1', 'nnekasmith@peakpickleball.us'),
  msg('b1', 'coach2consulting@gmail.com'),                                   /* on the hourly list, not yet seen: kept */
  msg('b2', 'quickbooks@notification.intuit.com', 'Invoice'), msg('p1', 'lance@peakpickleball.us'),
  msg('x1', 'partnerships@peakpickleball.us'), msg('x2', 'someone@else.com'),
  msg('x3', 'MicrosoftExchange329e71ec88ae4615bbc36ab6ce41109e@peakpickleball.us', 'Undeliverable: hi'),
  msg('x4', 'tylersomogye@peakpickleball.us', 'Automatic reply: out of office'), msg('x5', 'cammiewilson@peakpickleball.us', 'Accepted: Tour'),
  msg('x6', 'tylersomogye@peakpickleball.us', 'Undeliverable: x'),
];
/* kill switch first */
fs.writeFileSync(path.join(DATA, 'inbox-sort.off'), '');
let r = await sort(); ok(r.error === 'off' && r.moved === 0 && M.moves.length === 0 && M.calls.every(c => c.includes('token') || true) && !M.calls.some(c => /\/inbox\/messages/.test(c)), 'kill switch: nothing read, nothing moved ' + JSON.stringify(r));
fs.unlinkSync(path.join(DATA, 'inbox-sort.off'));

r = await sort();
const moved = Object.fromEntries(M.moves);
ok(r.moved === 5 && r.error === '', 'five moved: ' + JSON.stringify(r));
ok(moved.t1 === 'F-Tyler' && moved.c1 === 'F-Cammie' && moved.n1 === 'F-Nneka' && moved.b2 === 'F-Bookkeeping' && moved.p1 === 'F-Peak team', 'each to its own folder: ' + JSON.stringify(moved));
ok(M.created.sort().join() === 'Bookkeeping,Nneka,Peak team,Scott', 'missing folders made, existing ones reused: ' + M.created);
ok(!('b1' in moved) && r.kept === 1, 'a person on the hourly read list is kept until it has looked');
ok(['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].every(k => !(k in moved)), 'partnerships, Matthew, strangers, bounces, auto-replies and calendar answers never moved');
ok(M.calls.every(c => c.startsWith('POST /graph/login') || c.startsWith('POST /login') || c.includes('/v1.0/me/')), 'only Matthew\'s own mailbox is touched');
ok(!M.calls.some(c => /DELETE|PATCH|PUT/.test(c)), 'nothing deleted or changed');
ok(JSON.parse(fs.readFileSync(path.join(DATA, 'inbox-folders.json'), 'utf8')).Tyler === 'F-Tyler', 'folder ids saved by name in the data folder');
/* after the hourly read has seen b1 it goes */
M.moves = []; await php('$sc = pmJ("scan.json", ["seen" => []]); $sc["seen"]["m:b1"] = time(); pmW("scan.json", $sc); echo "ok";');
r = await sort(); ok(r.moved === 6 && M.moves.some(([i]) => i === 'b1'), 'once the hourly read has seen it, it is moved too');
/* the map is data */
M.moves = []; fs.writeFileSync(path.join(DATA, 'inbox-sort.json'), JSON.stringify({ folders: { Tyler: { from: ['x2@else.com'] } } }));
M.inbox = [msg('y1', 'tylersomogye@peakpickleball.us'), msg('y2', 'x2@else.com')];
r = await sort(); ok(r.moved === 1 && M.moves[0][0] === 'y2' && M.moves[0][1] === 'F-Tyler', 'the edited map is used');
/* a failed move is counted as an error, never thrown */
M.moveFail = 500; M.moves = []; M.inbox = [msg('y3', 'x2@else.com')]; r = await sort(); ok(r.moved === 0 && /500/.test(r.error), 'a failed move is reported');
/* ---- 17 Dec 2026: Peak Partnerships' shared Inbox, Indeed only ---- */
const ssort = async (days = 3) => { const o = await php('echo json_encode(pmInboxSortShared(' + days + '));'); try { return JSON.parse(o); } catch { return { raw: o }; } };
fs.unlinkSync(path.join(DATA, 'inbox-sort.json'));   /* no file of ours: the default shared map */
o = await php('$m = pmSortSharedMap(); echo json_encode(array_map(fn($a) => pmSortFolder($a, $m), ["no-reply@indeed.com","x@mail.indeed.com","a@indeedemail.com","a@notindeed.com","a@indeed.com.evil.io","postmaster@indeed.com"]));');
ok(o === '["Indeed (Cai)","","Indeed (Cai)","","",""]', 'shared map: indeed.com and indeedemail.com only: ' + o);
M.calls = []; M.moves = [];
/* a customer who emailed Peak on a list (desk-matched) from an indeed.com address, a desk company by domain, and ordinary Indeed mail */
fs.writeFileSync(path.join(DATA, 'lists.json'), JSON.stringify({ lists: { sponsor: [{ to: 'coach2consulting@gmail.com', hold: '', person: 'Coach', company: 'C2', org: 'o1', kind: 'lead' }, { to: 'hr@indeed.com', hold: '', person: 'Hr', company: 'Indeed Inc', org: 'o2', kind: 'lead' }] } }));
await php('pmLog(["t" => "sent", "to" => "hr@indeed.com", "at" => time() - 86400, "l" => "x", "from" => "partnerships@peakpickleball.us"]); echo "ok";');
M.sinbox = [
  msg('i1', 'no-reply@indeed.com', 'Interview request sent to Valeria Mena for Appointment Setter'), msg('i2', 'alert@indeedemail.com', 'New candidate'),
  msg('i3', 'no-reply@indeed.com', 'Old one', NOW - 5 * 86400), msg('i4', 'no-reply@indeed.com', 'Not seen yet'),
  msg('h1', 'hr@indeed.com', 'Re: partnership'),                                           /* the desk matched this sender to a company */
  msg('n1', 'postmaster@indeed.com', 'Undeliverable: x'), msg('a1', 'no-reply@indeed.com', 'Automatic reply: away'), msg('c1', 'no-reply@indeed.com', 'Accepted: Tour'),
  msg('o1', 'someone@else.com', 'Hi'), msg('o2', 'tylersomogye@peakpickleball.us', 'Hi'),
];
await php('$sc = pmJ("scan.json", ["seen" => []]); foreach (["i1","i2","h1"] as $k) $sc["seen"]["p:" . $k] = time(); pmW("scan.json", $sc); echo "ok";');
fs.writeFileSync(path.join(DATA, 'inbox-sort.off'), ''); r = await ssort(); ok(r.error === 'off' && M.scalls.length === 0, 'the same kill switch stops the shared pass'); fs.unlinkSync(path.join(DATA, 'inbox-sort.off'));
r = await ssort();
const sm = Object.fromEntries(M.smoves);
ok(r.moved === 2 && r.error === '' && sm.i1 === 'SF-Indeed (Cai)' && sm.i2 === 'SF-Indeed (Cai)', 'Indeed mail the desk has read goes to "Indeed (Cai)": ' + JSON.stringify(r));
ok(!('i4' in sm) && r.kept === 1, 'Indeed mail the desk has not looked at yet (under a day old, not seen) is kept for the next read');
ok(!('h1' in sm), 'a sender the desk matched to a company is never moved');
ok(['n1', 'a1', 'c1', 'o1', 'o2'].every(k => !(k in sm)), 'bounces, auto-replies, calendar answers, strangers and Peak staff never moved');
ok(M.screated.join() === 'Indeed (Cai)' && JSON.parse(fs.readFileSync(path.join(DATA, 'inbox-folders-shared.json'), 'utf8'))['Indeed (Cai)'] === 'SF-Indeed (Cai)', 'the folder is made once, its id kept under its own cache file (Matthew\'s cache untouched)');
ok(M.scalls.every(c => /^(GET|POST) \/(mailFolders|messages)/.test(c)) && !M.scalls.some(c => /PATCH|DELETE|PUT/.test(c)) && !M.calls.some(c => /\/v1\.0\/me\//.test(c)), 'only list, make-folder and move on Partnerships; nothing deleted, read state untouched, Matthew\'s own mailbox not touched');
M.smoves = []; r = await ssort(); ok(r.moved === 0 && M.screated.length === 1, 'run again: nothing left, no second folder (reused)');
M.smoves = []; r = await ssort(90); ok(r.moved === 1 && M.smoves[0][0] === 'i3', 'a longer look (90 days) also folders an older Indeed email');
M.sfail = 500; M.smoves = []; M.sinbox = [msg('i5', 'no-reply@indeed.com', 'again', NOW - 2 * 86400)]; r = await ssort(); ok(r.moved === 0 && /500/.test(r.error), 'a failed move is reported, never thrown'); M.sfail = 0;
/* the "shared" map is data; the "folders" map for Matthew's Inbox is unaffected by it */
fs.writeFileSync(path.join(DATA, 'inbox-sort.json'), JSON.stringify({ folders: { Tyler: { from: ['x2@else.com'] } }, shared: { 'Jobs': { from: ['jobs@board.example'] } } }));
M.smoves = []; M.sinbox = [msg('j1', 'jobs@board.example', 'x', NOW - 2 * 86400), msg('i6', 'no-reply@indeed.com', 'x', NOW - 2 * 86400)]; r = await ssort(); ok(r.moved === 1 && M.smoves[0][0] === 'j1' && M.smoves[0][1] === 'SF-Jobs', 'an edited "shared" map is used');
fs.writeFileSync(path.join(DATA, 'inbox-sort.json'), JSON.stringify({ folders: { Tyler: { from: ['x2@else.com'] } } }));
M.smoves = []; M.sinbox = [msg('i7', 'no-reply@indeed.com', 'x', NOW - 2 * 86400)]; r = await ssort(); ok(r.moved === 1 && M.smoves[0][0] === 'i7', 'a file with only "folders" still gets the default Indeed rule');
/* the run line carries counts only */
o = await php('echo pmInboxSortLine(["moved" => 3, "by" => ["Tyler" => 2, "Scott" => 1], "kept" => 0, "error" => ""]), "|", pmInboxSortLine(["moved" => 0, "by" => [], "error" => ""]), "|", pmInboxSortLine(["moved" => 0, "by" => [], "error" => "off"]), "|";');
ok(o === 'sorted: 3 moved (Tyler 2, Scott 1)|||', 'run line: counts only ' + o);
mock.close();
console.log(failN ? failN + ' FAILED, ' + pass + ' passed' : 'all ' + pass + ' passed');
process.exit(failN ? 1 : 0);
