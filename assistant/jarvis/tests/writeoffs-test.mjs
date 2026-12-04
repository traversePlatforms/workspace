// Write-offs inside J.A.R.V.I.S. (30 Nov 2026): the math (against the Spend Ledger artifact's own numbers), the move-in (jvwo.php import),
// the store (checks, locking, a failed write never empties a file), receipts (upload, the bytes checked, served only to his sign-in),
// sign-in (every action 401 signed out; no file reachable by URL), and the sheet itself in headless Chrome at 1440 and 390.
// Everything runs on a throwaway copy with MADE-UP data (fixtures/writeoffs-fixture.json); nothing reaches the live site.
//   node assistant/jarvis/tests/writeoffs-test.mjs      (SHOTS=<folder> for the screenshots; default assistant/jarvis/shots)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const require = createRequire(import.meta.url);
const CHROME = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome');
const SHOTS = process.env.SHOTS || path.join(REPO, 'assistant', 'jarvis', 'shots');
const PORT = +process.env.WT_PORT || 8823, CDP = +process.env.WT_CDP || 9253;
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'jvwo-'));
const PUB = path.join(R, 'public_html'), PRIV = path.join(R, 'assistant-private'), DATA = path.join(PRIV, 'data'), WOD = path.join(DATA, 'finance', 'writeoffs');
let pass = 0, failN = 0;
const ok = (c, what) => { if (c) pass++; else { failN++; console.log('FAIL:', what); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mk = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const PASSWORD = 'writeoffs-test-password-1';
const FIX = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'writeoffs-fixture.json'), 'utf8'));
const PNG = Buffer.from(FIX.receipts[0].file, 'base64');

/* ================================================================ 1. the math, in Node, against the artifact
   The figures below came from running the Spend Ledger artifact's own page (claude.ai/artifact/HkpfBRs3xfzaHUcYkymiw2, version 1796000009)
   on this same fixture on 30 Nov 2026: My deductions $1,482.00 (5 expenses, 2 with no receipt, $1,420.00 of it), mileage $54.31 from 2 trips,
   Year-end $1,598.00 so far / $1,626.00 by 31 Dec, Federal owe $875.53 (tax $1,175.53), Colorado refund $150.00, $218.88 a paycheck. */
const WO = require(path.join(REPO, 'assistant', 'server', 'private', 'writeoffs.js'));
const flat = a => a.map(x => Object.assign({ id: x.id }, x.data));
const years = {}; FIX.taxyear.forEach(x => { years[x.id] = x.data; });
const DD = { rows: flat(FIX.expenses), trips: flat(FIX.mileage), years, rcs: FIX.receipts.map(x => Object.assign({ id: x.id, type: 'image/png' }, x.data)) };
{
  const C = WO.core(DD, () => '2026-11-29'), m = C.mine(2026, 'all'), P = C.projection(2026);
  ok(WO.money(m.tot) === '$1,482.00' && m.all.length === 5 && m.miss.length === 2 && WO.money(m.missAmt) === '$1,420.00' && m.noAmt === 1, 'math: My deductions $1,482.00, 5 expenses, 2 with no receipt ($1,420.00), 1 at $0 (' + WO.money(m.tot) + ', ' + m.all.length + ', ' + m.miss.length + ')');
  ok(WO.money(m.mded) === '$54.31' && m.trips.length === 2, 'math: mileage $54.31 from 2 trips at 72.5c (Mar) and 76c (Aug); the 2025 trip is not in 2026');
  const byId = id => DD.rows.find(r => r.id === id);
  ok(C.dedOf(byId('e-test-phone'), 2026).n === 11 && C.dedOf(byId('e-test-phone'), 2026).ded === 220, 'math: a monthly bill counts each month paid so far (11 charges × $40 × 50% = $220)');
  ok(C.dedOf(byId('e-test-phone'), 2026, true).ded === 240, 'math: and by 31 Dec, 12 charges ($240)');
  ok(C.dedOf(byId('e-test-hosting'), 2026).ded === 50 && C.dedOf(byId('e-test-hosting'), 2026).est === false, 'math: an entered total paid wins over the amount ($50 of $300)');
  ok(C.dedOf(byId('e-test-laptop'), 2026).ded === 1200 && C.isBig(byId('e-test-laptop')), 'math: reimbursed $300 comes off ($1,500 -> $1,200) and a $1,000+ purchase gets the preparer note');
  ok(!C.isMine(byId('e-test-seat'), 2026) && !C.isMine(byId('e-test-owed'), 2026) && !C.isMine(byId('e-test-planned'), 2026) && !C.isMine(byId('e-test-old'), 2026), 'math: company-paid, owed back, planned and cancelled are not his deductions');
  ok(C.isMine(byId('e-test-zero'), 2026) && C.flagsOf(byId('e-test-zero'), 2026).includes('Check who paid'), 'math: a $0 active one of his is listed (amount to come), with its Check who paid flag');
  ok(C.rcState(byId('e-test-domain')) === 'attached' && C.rcState(byId('e-test-hosting')) === 'noted' && C.needsRc(byId('e-test-laptop'), 2026), 'math: receipt attached / noted / missing');
  const ct = C.catTotals(2026); let now = 0, proj = 0; Object.keys(ct).forEach(k => { if (k !== 'vehicle') { now += ct[k].now; proj += ct[k].proj; } });
  ok(WO.money(now) === '$1,598.00' && WO.money(proj) === '$1,626.00', 'math: Year-end summary $1,598.00 so far, $1,626.00 by 31 Dec (' + WO.money(now) + ' / ' + WO.money(proj) + ')');
  ok(P.c.fedDue === 875.53 && P.c.fedTotal === 1175.53 && P.c.coDue === -150 && P.I.exp === 1626 && P.I.mile === 54.31, 'math: Tax projection: federal owe $875.53 of $1,175.53, Colorado refund $150.00 (' + JSON.stringify([P.c.fedDue, P.c.fedTotal, P.c.coDue]) + ')');
  ok(WO.money((Math.max(0, P.c.fedDue) + Math.max(0, P.c.coDue)) / P.I.left) === '$218.88', 'math: set aside $218.88 from each of 4 paychecks');
  const T = WO.TAX['2026'];
  ok(T.std === 16100 && T.ssBase === 184500 && T.qbiThr === 201750 && T.qbiTop === 276750 && T.qbiMin === 400 && T.qbiMinQ === 1000 && T.co === 0.044 && T.coEitc === 0.25 && JSON.stringify(T.eitc) === JSON.stringify({ ei: 8680, max: 664, ph: 10860, end: 19540, inv: 12200 }) && JSON.stringify(T.br) === JSON.stringify([[12400, .1], [50400, .12], [105700, .22], [201775, .24], [256225, .32], [640600, .35], [null, .37]].map(x => [x[0] === null ? Infinity : x[0], x[1]])), 'math: the cited 2026 figures are the artifact\'s exactly (standard deduction, brackets, SS base, QBI, EITC, Colorado)');
  ok(JSON.stringify(WO.RATES) === JSON.stringify([{ from: '2025-01-01', to: '2025-12-31', c: 70 }, { from: '2026-01-01', to: '2026-06-30', c: 72.5 }, { from: '2026-07-01', to: '2026-12-31', c: 76 }]), 'math: IRS mileage rates 70c (2025), 72.5c Jan-Jun 2026, 76c Jul-Dec 2026');
  const tc = C.taxCsv(2026);
  ok(/^EXPENSES,/m.test(tc) && /^MILEAGE,/m.test(tc) && /^TOTALS BY CATEGORY,/m.test(tc) && /^Total,,1652\.31$/m.test(tc) && /1 receipt stored in J\.A\.R\.V\.I\.S\./.test(tc), 'math: the preparer CSV has expenses, mileage, category totals ($1,652.31) and the stored receipt');
  const src = fs.readFileSync(path.join(REPO, 'assistant', 'server', 'private', 'writeoffs.js'), 'utf8');
  ok(!/10250|645\.84|\$211|7450|5450|36400/.test(src) && /var PREFILL = \{\};/.test(src), 'no amounts of his in the sheet\'s code (the artifact\'s pay prefill is not carried over)');
}

/* ================================================================ the throwaway server */
fs.cpSync(path.join(REPO, 'assistant', 'server', 'public'), path.join(PUB, 'a-e018bb82'), { recursive: true });
fs.cpSync(path.join(REPO, 'assistant', 'jarvis'), path.join(PUB, 'a-e018bb82', 'jarvis'), { recursive: true, filter: s => !/[\\/](tests|tools|shots|waiting\.json)([\\/]|$)/.test(s) });
fs.cpSync(path.join(REPO, 'assistant', 'server', 'private'), PRIV, { recursive: true });
const hash = spawnSync('php', ['-r', 'echo password_hash(stream_get_contents(STDIN), PASSWORD_DEFAULT);'], { input: PASSWORD }).stdout.toString();
mk(path.join(DATA, 'config.json'), JSON.stringify({ passwordHash: hash, stub: true }));
mk(path.join(DATA, 'accounts.json'), '{}');
const ENVX = { ASSISTANT_PRIVATE: PRIV, JARVIS_MONEY_MOCK: '1' };
const jvwo = (args, input = '') => { const r = spawnSync('php', [path.join(PRIV, 'jvwo.php'), ...args], { input, env: { ...process.env, ...ENVX } }); let j = {}; try { j = JSON.parse(r.stdout.toString().trim().split('\n').pop()); } catch {} return { code: r.status, j, out: r.stdout.toString() }; };
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { stdio: 'ignore', env: { ...process.env, ...ENVX } });
await sleep(900);
const BASE = 'http://127.0.0.1:' + PORT, API = BASE + '/a-e018bb82/api.php';
const hget = async (u, cookie = '') => { const r = await fetch(u.startsWith('http') ? u : BASE + u, { headers: cookie ? { Cookie: cookie } : {} }); return [r.status, await r.text(), r.headers]; };
const hpost = async (action, body, cookie = '') => { const r = await fetch(API + '?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) }); let j = {}; try { j = await r.json(); } catch {} return [r.status, j]; };

let ws, ch;
try {
  /* ================================================================ 2. signed out: every action 401; nothing reachable by URL */
  for (const a of ['jvwo', 'jvwojs', 'jvwofile&id=r-test-1']) { const [s] = await hget('/a-e018bb82/api.php?action=' + a); ok(s === 401, 'signed out: ' + a + ' answers 401 (got ' + s + ')'); }
  for (const a of ['jvwoset', 'jvwodel', 'jvwolink', 'jvwoup']) { const [s] = await hpost(a, { col: 'expenses', id: 'x', data: { item: 'x' } }); ok(s === 401, 'signed out: POST ' + a + ' answers 401 (got ' + s + ')'); }
  ok(!fs.existsSync(path.join(PUB, 'a-e018bb82', 'jarvis', 'writeoffs.js')) && (await hget('/a-e018bb82/jarvis/writeoffs.js'))[0] === 404, 'the sheet\'s code is not a public file (404 at jarvis/writeoffs.js)');

  /* ================================================================ 3. moving in: jvwo.php import, counts, refused twice */
  const imp = jvwo(['import'], JSON.stringify(FIX));
  ok(imp.code === 0 && imp.j.ok && JSON.stringify(imp.j.counts) === JSON.stringify({ expenses: 9, mileage: 3, taxyear: 1, receipts: 1 }), 'import: 9 expenses, 3 trips, 1 tax year, 1 receipt (' + imp.out.trim() + ')');
  ok(!jvwo(['import'], JSON.stringify(FIX)).j.ok, 'import: a second import is refused (the store is not empty)');
  const rep = jvwo(['report']).j;
  ok(rep.expenses === 9 && rep.mileage === 3 && rep.taxyear === 1 && rep.receipts === 1 && rep.amountSum === 1955 && rep.miles === 83.3 && rep.filesOnDisk === 1, 'report: counts, $1,955 of amounts, 83.3 miles, 1 file on disk (' + JSON.stringify(rep) + ')');
  const mode = f => (fs.statSync(f).mode & 0o777).toString(8);
  ok(mode(WOD) === '700' && mode(path.join(WOD, 'receipts')) === '700' && ['expenses.json', 'mileage.json', 'taxyear.json', 'receipts.json'].every(f => mode(path.join(WOD, f)) === '600') && fs.readdirSync(path.join(WOD, 'receipts')).every(f => mode(path.join(WOD, 'receipts', f)) === '600'), 'store: folders 0700, every file 0600');
  ok(!path.relative(PUB, WOD).match(/^[^.]/) && (await hget('/assistant-private/data/finance/writeoffs/expenses.json'))[0] === 404 && (await hget('/a-e018bb82/../assistant-private/data/finance/writeoffs/receipts.json'))[0] === 404, 'store: outside public_html; no URL reaches the data or the receipt files');
  const exported = jvwo(['export']).j;
  ok(exported.ok && exported.receipts.length === 1 && !('file' in exported.receipts[0]), 'export: the receipts list never names the file on disk');
  { const Cx = WO.core({ rows: exported.expenses, trips: exported.mileage, years: exported.taxyear, rcs: exported.receipts }, () => '2026-11-29'), mx = Cx.mine(2026, 'all'), Px = Cx.projection(2026);
    ok(WO.money(mx.tot) === '$1,482.00' && WO.money(mx.mded) === '$54.31' && Px.c.fedDue === 875.53 && Px.c.coDue === -150, 'import: the moved data gives the artifact\'s totals (My deductions $1,482.00, federal owe $875.53, Colorado refund $150.00)'); }

  /* ================================================================ 4. sign in; the API */
  const si = await fetch(API + '?action=signin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) });
  const cookie = (si.headers.get('set-cookie') || '').split(';')[0];
  ok(si.status === 200 && /^asst=/.test(cookie), 'signed in for the API checks');
  { const [s, t] = await hget('/a-e018bb82/api.php?action=jvwo', cookie); const j = JSON.parse(t);
    ok(s === 200 && j.ok && j.expenses.length === 9 && j.mileage.length === 3 && j.taxyear['2026'] && j.receipts.length === 1 && j.usage.files === 1, 'jvwo: everything comes back signed in');
    const [s2, js2, h2] = await hget('/a-e018bb82/api.php?action=jvwojs', cookie);
    ok(s2 === 200 && /javascript/.test(h2.get('content-type')) && /no-store/.test(h2.get('cache-control')) && /WO\.open|open: open/.test(js2), 'jvwojs: the sheet\'s code, signed in, never cached'); }
  { const [s, j] = await hpost('jvwoset', { col: 'expenses', id: 'e-new-1', data: { item: 'API test', entity: 'traverse', kind: 'once', amount: 25.5, date: '2026-11-02', paidBy: 'Matthew', reimb: 'none', status: 'active', category: 'supplies', bizPct: 100 } }, cookie);
    ok(s === 200 && j.ok && j.doc.amount === 25.5, 'jvwoset: adds an expense');
    const bad = [[{ item: '' }, 'no item'], [{ item: 'x', amount: 'twelve' }, 'amount text'], [{ item: 'x', amount: -3 }, 'negative'], [{ item: 'x', bizPct: 140 }, 'pct over 100'], [{ item: 'x', entity: 'horizon' }, 'unknown company'], [{ item: 'x', date: '30/11/2026' }, 'bad date'], [{ item: 'x', date: '2026-02-30' }, 'a day that does not exist (30 Feb)'], [{ item: 'x', next: '2026-13-01' }, 'a month that does not exist'], [{ item: 'x', tax: { '2026': { total: 'a' } } }, 'tax text']];
    for (const [d, w] of bad) { const [, jb] = await hpost('jvwoset', { col: 'expenses', id: 'e-bad', data: d }, cookie); ok(!jb.ok, 'jvwoset refuses: ' + w); }
    ok(!(await hpost('jvwoset', { col: 'config', id: 'x', data: {} }, cookie))[1].ok && !(await hpost('jvwoset', { col: 'expenses', id: '../x', data: { item: 'x' } }, cookie))[1].ok && !(await hpost('jvwoset', { col: 'taxyear', id: '20x6', data: {} }, cookie))[1].ok, 'jvwoset refuses another file, a path in the id and a bad tax year');
    ok(!(await hpost('jvwoset', { col: 'taxyear', id: '2026', data: { odoStart: 500, odoEnd: 400 } }, cookie))[1].ok, 'jvwoset: an odometer end below the start is refused');
    ok(!(await hpost('jvwoset', { col: 'mileage', id: 't-bad', data: { date: '2026-11-01', where: 'x', miles: 0 } }, cookie))[1].ok, 'jvwoset: a trip of 0 miles is refused');
    const [, jd] = await hpost('jvwodel', { col: 'expenses', id: 'e-new-1' }, cookie); ok(jd.ok && !JSON.parse(fs.readFileSync(path.join(WOD, 'expenses.json'), 'utf8')).docs['e-new-1'], 'jvwodel: deletes it'); }
  /* a write that cannot happen never empties the file; an unreadable file is never written over */
  { const f = path.join(WOD, 'expenses.json'), before = fs.readFileSync(f, 'utf8');
    fs.chmodSync(WOD, 0o500);
    const [, j] = await hpost('jvwoset', { col: 'expenses', id: 'e-ro', data: { item: 'Read-only test' } }, cookie);
    fs.chmodSync(WOD, 0o700);
    ok(!j.ok && fs.readFileSync(f, 'utf8') === before && !fs.readdirSync(WOD).some(x => /\.tmp$/.test(x)), 'store: when the folder cannot be written, the save fails and expenses.json is untouched (' + (j.error || '') + ')');
    fs.writeFileSync(f, before.slice(0, 40));
    const [, j2] = await hpost('jvwoset', { col: 'expenses', id: 'e-ro', data: { item: 'Over a broken file' } }, cookie);
    ok(!j2.ok && fs.readFileSync(f, 'utf8') === before.slice(0, 40), 'store: a file that cannot be read is never written over (' + (j2.error || '') + ')');
    fs.writeFileSync(f, before); fs.chmodSync(f, 0o600); }
  /* receipts: upload, checked by their bytes, served only signed in */
  { const [s, j] = await hpost('jvwoup', { data: PNG.toString('base64'), name: 'parking.png', type: 'image/png', link: { type: 'trip', id: 't-test-1' }, year: 2026 }, cookie);
    ok(s === 200 && j.ok && /^r[0-9a-z]+$/.test(j.id) && j.doc.type === 'image/png' && j.doc.link.id === 't-test-1' && !('file' in j.doc), 'jvwoup: a photo goes up, matched to a trip');
    const files = fs.readdirSync(path.join(WOD, 'receipts')); ok(files.includes(j.id + '.png') && mode(path.join(WOD, 'receipts', j.id + '.png')) === '600', 'jvwoup: stored as <id>.png, 0600');
    const [fs1, body, h] = await hget('/a-e018bb82/api.php?action=jvwofile&id=' + j.id, cookie);
    ok(fs1 === 200 && h.get('content-type') === 'image/png' && /no-store/.test(h.get('cache-control')) && /nosniff/.test(h.get('x-content-type-options')) && /sandbox/.test(h.get('content-security-policy') || ''), 'jvwofile: served signed in, as image/png, not cached, sandboxed');
    ok((await hget('/a-e018bb82/api.php?action=jvwofile&id=' + j.id))[0] === 401, 'jvwofile: 401 signed out');
    ok((await hget('/a-e018bb82/api.php?action=jvwofile&id=../receipts', cookie))[0] === 404 && (await hget('/a-e018bb82/api.php?action=jvwofile&id=nope', cookie))[0] === 404, 'jvwofile: an unknown id or a path is 404');
    const [, jt] = await hpost('jvwoup', { data: Buffer.from('<script>alert(1)</script>').toString('base64'), name: 'x.png', type: 'image/png' }, cookie);
    ok(!jt.ok && jt.code === 'unsupported_type', 'jvwoup: a file that is not really an image or PDF is refused, whatever it is called');
    const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
    const [, jp] = await hpost('jvwoup', { data: pdf.toString('base64'), name: 'invoice.pdf', type: 'application/pdf', link: null }, cookie);
    ok(jp.ok && jp.doc.type === 'application/pdf' && jp.doc.link === null, 'jvwoup: a PDF goes up to the inbox (no match)');
    const [, jb] = await hpost('jvwoup', { data: Buffer.alloc(21 * 1024 * 1024, 1).toString('base64'), name: 'big.pdf' }, cookie);
    ok(!jb.ok && jb.code === 'too_large', 'jvwoup: over 20 MB is refused');
    const [, jl] = await hpost('jvwolink', { id: jp.id, link: { type: 'odo', id: 'start-2026' } }, cookie); ok(jl.ok, 'jvwolink: match a receipt to the odometer');
    ok(!(await hpost('jvwolink', { id: jp.id, link: { type: 'odo', id: 'middle-2026' } }, cookie))[1].ok && !(await hpost('jvwolink', { id: jp.id, link: { type: 'file', id: 'x' } }, cookie))[1].ok, 'jvwolink: refuses a link that is not an expense, trip or odometer reading');
    const [, jx] = await hpost('jvwodel', { col: 'receipts', id: jp.id }, cookie);
    ok(jx.ok && !fs.readdirSync(path.join(WOD, 'receipts')).includes(jp.id + '.pdf'), 'jvwodel: deleting a receipt removes its file too'); }
  /* the Money panel's Spend Ledger line is worked out from this store now */
  { const [, t] = await hget('/a-e018bb82/api.php?action=jvstatus', cookie); const j = JSON.parse(t), l = j.money && j.money.ledger;
    ok(l && l.items === 7 && l.perMonth === 74 && l.once === 1560 && l.planned === 20, 'Money panel: the ledger totals come from the server store (' + JSON.stringify(l) + ')');
    /* 4 Dec: "From the ledger, <day>" is Colorado's day whatever the server's clock is (live it is UTC: after 5 pm it said tomorrow). One of these
       two clocks is always on another day than Colorado. */
    const den = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date());
    const asOf = tz => spawnSync('php', ['-d', 'date.timezone=' + tz, '-r', 'require ' + JSON.stringify(PRIV.replace(/\\/g, '/') + '/lib/store.php') + '; require ' + JSON.stringify(PRIV.replace(/\\/g, '/') + '/lib/writeoffs.php') + '; echo woLedgerSummary()["asOf"];'], { env: { ...process.env, ...ENVX } }).stdout.toString().trim();
    const far = [asOf('Pacific/Kiritimati'), asOf('Pacific/Pago_Pago')];
    ok(far[0] === den && far[1] === den && l.asOf === den, 'Money panel: the ledger line carries Colorado\'s day on any server clock (' + far.join(', ') + ' vs ' + den + ')');
    const [, jt] = await hpost('jvwoset', { col: 'mileage', id: 't-bad', data: { date: '2026-02-30', where: 'x', miles: 3 } }, cookie); ok(!jt.ok, 'jvwoset: a trip on a day that does not exist is refused'); }

  /* ================================================================ 5. the sheet, in Chrome */
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'jvwochrome-'));
  ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=' + prof, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  let list = null; for (let i = 0; i < 40 && !list; i++) { await sleep(250); try { list = await (await fetch('http://127.0.0.1:' + CDP + '/json/list')).json(); } catch {} }
  const pg = list.find(t => t.type === 'page'); ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const wait = {}, errs = [], reqs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) { wait[d.id](d); delete wait[d.id]; }
    if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Network.requestWillBeSent') reqs.push(d.params.request.method + ' ' + d.params.request.url); };
  const cdp = (method, params = {}) => new Promise(r => { const n = ++id; wait[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async e => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
  const click = async sel => ev('(()=>{const e=document.querySelector(' + JSON.stringify(sel) + ');if(!e)return false;e.click();return true})()');
  const until = async (expr, ms = 7000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(expr)) return true; await sleep(120); } return false; };
  const shot = async name => { fs.mkdirSync(SHOTS, { recursive: true }); const lm = await cdp('Page.getLayoutMetrics'); const vp = lm.result.cssVisualViewport || lm.result.visualViewport; const r = await cdp('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: vp.clientWidth, height: vp.clientHeight, scale: 1 } }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  const desk = () => cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const phone = () => cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable'); await desk();
  const PAGE = BASE + '/a-e018bb82/jarvis/';
  await cdp('Page.navigate', { url: PAGE }); await sleep(1400);
  await ev('(()=>{const f=document.querySelector(".signin form");f.querySelector("input").value=' + JSON.stringify(PASSWORD) + ';f.dispatchEvent(new Event("submit",{cancelable:true}))})()');
  ok(await until('!!document.querySelector(".desk")', 9000), 'sheet: signed in to J.A.R.V.I.S.');
  await sleep(900);
  /* the Money panel's button opens it natively (no new tab, no claude.ai) */
  ok(await ev('(()=>{const b=document.querySelector("#p-money #writeoffs");return !!b && b.tagName==="BUTTON" && !b.getAttribute("href") && /Write-offs/.test(b.textContent)})()'), 'Money panel: Write-offs is a button here, not a link out');
  ok(await ev('!document.documentElement.innerHTML.match(/href="https:\\/\\/claude\\.ai\\/artifact/)'), 'nothing on the page links out to the old ledger until the sheet\'s footer');
  await click('#p-money #writeoffs');
  ok(await until('!!document.querySelector("#wosheet .wo") && !!document.getElementById("wo-mineTot")'), 'Money panel button: the Write-offs sheet opens inside J.A.R.V.I.S.');
  const C2 = WO.core(DD);   /* today's date, as the page uses */
  const mineNow = WO.money(C2.mine(new Date().getFullYear() === 2026 ? 2026 : new Date().getFullYear(), 'all').tot);
  ok(await ev('document.getElementById("wo-tab-mine").getAttribute("aria-selected")==="true"'), 'sheet: My deductions is the first tab');
  const mineShown = await ev('document.getElementById("wo-mineTot").textContent');
  ok(new Date().getFullYear() !== 2026 || mineShown === mineNow, 'sheet: My deductions total matches the math (' + mineShown + ' vs ' + mineNow + ')');
  ok(await ev('[...document.querySelectorAll("#wosheet .wtab")].map(t=>t.textContent).join("|")') === 'My deductions|All expenses|Mileage log|Receipts|Tax projection|Year-end summary', 'sheet: the six tabs, in order');
  ok(await ev('(()=>{const a=document.getElementById("wo-oldLedger");return !!a && a.href==="https://claude.ai/artifact/HkpfBRs3xfzaHUcYkymiw2" && a.target==="_blank" && a.closest(".wfoot")})()'), 'sheet: the old Spend Ledger only as a small footer link');
  ok(await ev('[...document.querySelectorAll("#wo-rows tr.row")].every(tr=>!/Company seat|Paid for a company|Planned server|Old tool/.test(tr.textContent))'), 'My deductions: no company-paid, owed-back, planned or cancelled items');
  await click('#wo-q-needrc'); await sleep(200);
  ok(await ev('[...document.querySelectorAll("#wo-rows tr.row b")].map(b=>b.textContent).sort().join("|")') === 'Test laptop|Test phone line', 'My deductions: Needs a receipt lists the two with none');
  await click('#wo-q-needrc'); await sleep(150);
  await shot('writeoffs-desk-mine');
  /* add an expense from the form */
  await click('#wo-addBtn'); await sleep(250);
  await ev('(()=>{const s=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}))};s("wo-fItem","Sheet test mouse");s("wo-fVendor","Shop");s("wo-fEnt","traverse");s("wo-fKind","once");s("wo-fAmt","30");s("wo-fDate","2026-11-03");s("wo-fPaid","Matthew");s("wo-fCat","supplies");s("wo-fPct","100")})()');
  ok(/\$30\.00/.test(await ev('document.getElementById("wo-fPreview").textContent')), 'form: the live preview shows the deductible ($30.00)');
  await click('#wo-fSave');
  ok(await until('!document.getElementById("wo-eForm") && [...document.querySelectorAll("#wo-rows tr.row b")].some(b=>b.textContent==="Sheet test mouse")'), 'form: Add to the ledger saves it and it shows in My deductions');
  ok(JSON.stringify(Object.values(JSON.parse(fs.readFileSync(path.join(WOD, 'expenses.json'), 'utf8')).docs).filter(d => d.item === 'Sheet test mouse').map(d => [d.amount, d.kind, d.category, d.bizPct])) === '[[30,"once","supplies",100]]', 'form: stored on the server with its fields');
  /* edit then delete it */
  await ev('[...document.querySelectorAll("#wo-rows tr.row")].find(tr=>/Sheet test mouse/.test(tr.textContent)).click()'); await sleep(250);
  await ev('(()=>{const e=document.getElementById("wo-fAmt");e.value="35";e.dispatchEvent(new Event("input",{bubbles:true}))})()'); await click('#wo-fSave');
  ok(await until('[...document.querySelectorAll("#wo-rows tr.row")].some(tr=>/Sheet test mouse/.test(tr.textContent) && /\\$35\\.00/.test(tr.textContent))'), 'form: editing saves the change');
  await ev('[...document.querySelectorAll("#wo-rows tr.row")].find(tr=>/Sheet test mouse/.test(tr.textContent)).click()'); await sleep(250);
  await click('#wo-fDel'); await click('#wo-fDelYes');
  ok(await until('![...document.querySelectorAll("#wo-rows tr.row")].some(tr=>/Sheet test mouse/.test(tr.textContent))'), 'form: Delete asks, then removes it');
  /* All expenses: totals by company, renewals, the filter */
  await click('#wo-tab-all'); await sleep(300);
  ok(await ev('document.querySelectorAll("#wo-totals .tot").length>=4 && document.querySelectorAll("#wo-rows tr.row").length===8 && !!document.getElementById("wo-showSel")'), 'All expenses: by-company totals and every active and planned item (8; the cancelled one is hidden)');
  await ev('(()=>{const s=document.getElementById("wo-showSel");s.value="all";s.dispatchEvent(new Event("change"))})()'); await sleep(150);
  ok(await ev('document.querySelectorAll("#wo-rows tr.row").length') === 9, 'All expenses: Everything shows all 9, cancelled too');
  await shot('writeoffs-desk-all');
  /* Mileage: log a trip, odometer, truck */
  await click('#wo-tab-mileage'); await sleep(200);
  const trips0 = await ev('document.querySelectorAll("#wo-mRows tr.row").length');
  await ev('(()=>{const s=(i,v)=>{document.getElementById(i).value=v};s("wo-mDate","2026-07-02");s("wo-mWhere","Office to a site visit");s("wo-mMiles","12.5");s("wo-mWork","sixfold");document.getElementById("wo-mRT").checked=true})()');
  await click('#wo-mSave');
  ok(await until('document.querySelectorAll("#wo-mRows tr.row").length===' + (trips0 + 1)), 'Mileage: Add trip logs it');
  ok(await ev('[...document.querySelectorAll("#wo-mRows tr.row")].some(tr=>/site visit/.test(tr.textContent) && /25/.test(tr.cells[3].textContent) && /\\$19\\.00/.test(tr.cells[4].textContent))'), 'Mileage: round trip doubles it (25 mi) at the July rate, 76c ($19.00)');
  ok(/12,000 driven/.test(await ev('document.getElementById("wo-oPct").textContent')), 'Mileage: the odometer readings give business miles as a share of 12,000 driven');
  ok(await ev('(()=>{const c=document.querySelector("#wo-oPicStart input[type=file][capture=environment]");return !!c && c.accept==="image/*"})()'), 'Mileage: Take a photo opens the phone camera (capture=environment) for the odometer');
  await shot('writeoffs-desk-mileage');
  /* Receipts: upload with the file input (as a phone pick would), inbox, match */
  await click('#wo-tab-receipts'); await sleep(200);
  await ev('(()=>{const inp=document.querySelectorAll("#wo-rUpl input[type=file]")[1];const bin=atob(' + JSON.stringify(PNG.toString('base64')) + ');const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([u],"lunch-receipt.png",{type:"image/png"}));inp.files=dt.files;inp.dispatchEvent(new Event("change"))})()');
  ok(await until('[...document.querySelectorAll("#wo-rInbox .rc")].some(c=>/lunch-receipt/.test(c.textContent))'), 'Receipts: Choose files uploads it to the inbox');
  ok(await ev('(()=>{const c=[...document.querySelectorAll("#wo-rInbox .rc")].find(c=>/lunch-receipt/.test(c.textContent));const im=c&&c.querySelector("img");return !!im && /action=jvwofile&id=r/.test(im.src)})()'), 'Receipts: its picture comes through the signed-in API');
  ok(await until('(()=>{const im=document.querySelector("#wo-rInbox .rc img");return !!im && im.complete && im.naturalWidth>0})()'), 'Receipts: and loads');
  await ev('(()=>{const c=[...document.querySelectorAll("#wo-rInbox .rc")].find(c=>/lunch-receipt/.test(c.textContent));const s=c.querySelector("select");s.value="expense:e-test-laptop";s.dispatchEvent(new Event("change"))})()');
  ok(await until('[...document.querySelectorAll("#wo-rMatched .rc")].some(c=>/lunch-receipt/.test(c.textContent) && /Expense: Test laptop/.test(c.textContent))'), 'Receipts: Match to… moves it to Matched receipts, under the expense');
  await shot('writeoffs-desk-receipts');
  await click('#wo-tab-mine'); await sleep(200);
  ok(await ev('[...document.querySelectorAll("#wo-rows tr.row")].some(tr=>/Test laptop/.test(tr.textContent) && /Attached/.test(tr.textContent))'), 'My deductions: the matched receipt marks the laptop Attached');
  /* Tax projection and year-end */
  await click('#wo-tab-tax'); await sleep(250);
  const fedShown = await ev('document.getElementById("wo-xFed").textContent'), coShown = await ev('document.getElementById("wo-xCo").textContent');
  { const [, t] = await hget('/a-e018bb82/api.php?action=jvwo', cookie); const j = JSON.parse(t); const Cn = WO.core({ rows: j.expenses, trips: j.mileage, years: j.taxyear, rcs: j.receipts }), Pn = Cn.projection(new Date().getFullYear());
    const od = x => x > 0 ? 'Owe ' + WO.money(x) : x < 0 ? 'Refund ' + WO.money(-x) : 'Even';
    ok(new Date().getFullYear() !== 2026 || (fedShown === od(Pn.c.fedDue) && coShown === od(Pn.c.coDue)), 'Tax projection: the sheet shows the same owe/refund as the math (' + fedShown + ', ' + coShown + ')'); }
  ok(await ev('/Rev\\. Proc\\. 2025-32/.test(document.getElementById("wo-xCalc").textContent) && /\\$184,500/.test(document.getElementById("wo-xCalc").textContent) && /4\\.4% flat/.test(document.getElementById("wo-xCalc").textContent)'), 'Tax projection: the worked lines with their sources');
  await ev('(()=>{const e=document.getElementById("wo-xOther");e.value="100";e.dispatchEvent(new Event("input",{bubbles:true}))})()'); await click('#wo-xSave');
  ok(await until('/Saved/.test(document.getElementById("wo-xMsg").textContent)'), 'Tax projection: Save income saves');
  { const y = JSON.parse(fs.readFileSync(path.join(WOD, 'taxyear.json'), 'utf8')).docs['2026']; ok(y.income.other === 100 && y.odoStart === 10000 && y.truckReimb === 500, 'Tax projection: the saved year keeps the odometer and truck figures beside the income'); }
  await shot('writeoffs-desk-tax');
  await click('#wo-tab-summary'); await sleep(200);
  ok(await ev('document.querySelectorAll("#wo-sTotals .tot").length===3 && /Total for/.test(document.getElementById("wo-sCats").textContent) && /Reimbursed amount|Big purchase|Check who paid/.test(document.getElementById("wo-sChecks").textContent)'), 'Year-end summary: at a glance, by category, and the checks before filing');
  await shot('writeoffs-desk-summary');
  /* the top bar icon opens it too */
  await click('#shclose'); await sleep(200);
  await click('.top .vw button[data-view=tax]');
  ok(await until('!!document.querySelector("#wosheet .wo")'), 'top bar: the receipt icon opens Write-offs here');
  await click('#shclose'); await sleep(200);
  /* ?writeoffs=1 (the hub's link) */
  await cdp('Page.navigate', { url: PAGE + '?writeoffs=1' });
  ok(await until('!!document.querySelector("#wosheet .wo")', 9000), 'hub link: ?writeoffs=1 opens the sheet on load');
  /* the phone: More, and the six tabs at 390 */
  await phone(); await cdp('Page.navigate', { url: PAGE }); await until('!!document.querySelector(".phone")', 9000); await sleep(900);
  const moreOk = await ev('(()=>{const t=[...document.querySelectorAll(".phone button")].find(b=>/^More$/.test(b.textContent.trim())||b.getAttribute("data-tab")==="more");if(t)t.click();return !!t})()'); await sleep(400);
  ok(moreOk && await ev('(()=>{const b=[...document.querySelectorAll(".vlist button")].find(b=>/Write-offs/.test(b.textContent));if(!b)return false;b.click();return true})()'), 'phone: More lists Write-offs');
  ok(await until('!!document.querySelector("#wosheet .wo") && !!document.getElementById("wo-mineTot")'), 'phone: it opens the sheet');
  for (const v of ['mine', 'all', 'mileage', 'receipts', 'tax', 'summary']) {
    await click('#wo-tab-' + v); await sleep(250);
    const w = await ev('(()=>{const b=document.querySelector("#wosheet");return Math.max(b.scrollWidth-b.clientWidth, document.documentElement.scrollWidth-390)})()');
    ok(w <= 1, 'phone 390: ' + v + ' fits the width (overflow ' + w + ')');
    await shot('writeoffs-phone-' + v);
  }
  await click('#wo-tab-mine'); await sleep(200);
  ok(await ev('(()=>{const tr=document.querySelector("#wo-rows tr.row");return !!tr && getComputedStyle(tr).display==="grid" && getComputedStyle(document.querySelector("#wosheet .book.wide thead")).display==="none"})()'), 'phone 390: the book shows as cards, not a wide table');
  ok(await ev('(()=>{const c=document.querySelector("#wo-rUpl input[type=file][capture=environment]");return !!c})()'), 'phone: Receipts has Take a photo (camera)');
  ok(errs.length === 0, 'no script errors (' + errs.join(' | ') + ')');
  ok(!reqs.some(r => /claude\.ai|anthropic|irs\.gov/.test(r)), 'the sheet calls nothing outside this site');
} finally { try { ws && ws.close(); } catch {} try { ch && ch.kill(); } catch {} srv.kill(); }
console.log('\n' + pass + ' passed, ' + failN + ' failed' + (fs.existsSync(SHOTS) ? '  (screenshots in ' + SHOTS + ')' : ''));
process.exit(failN ? 1 : 0);
