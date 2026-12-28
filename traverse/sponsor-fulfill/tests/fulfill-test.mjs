// Sponsor fulfillment tests (28 Dec 2026): node traverse/sponsor-fulfill/tests/fulfill-test.mjs
// Runs the app on php's test server against stand-in desk data (never the real desk), with Matthew's one sign-in stood in by a J.A.R.V.I.S.
// pass (shared/owner-signin/owner.php, OWNER_JV_DATA). Emails are caught in a file; J.A.R.V.I.S. flags in another. Nothing leaves the machine.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, symlinkSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUB = join(HERE, '..', 'public');
const OWNER = join(HERE, '..', '..', '..', 'shared', 'owner-signin', 'owner.php');
const T = mkdtempSync(join(tmpdir(), 'fulfill-test-'));
const DATA = join(T, 'data'), PEAK = join(T, 'peak'), JV = join(T, 'jv'), ROOT = join(T, 'root');
for (const d of [DATA, join(PEAK, 'deals'), JV, ROOT]) mkdirSync(d, { recursive: true });
symlinkSync(PUB, join(ROOT, 'fulfill-7ac602'));
const MAIL = join(T, 'mail.txt'), TELL = join(T, 'tell.txt');
const DAY = 86400, NOW = Math.floor(Date.parse('2026-12-28T12:00:00-07:00') / 1000);

// stand-in desk: signed + paid (Tier 3 price), paid but unsigned, removed, test deal, unsigned without money
const deals = { deals: [
  { did: 'd1', id: 'aaaa000001', company: 'Signed Sponsor Co', at: NOW - 30 * DAY, signed: { at: NOW - 20 * DAY, name: 'Pat Signer' }, versions: [{ v: 1, months: 24, start: '2026-12-01', totals: { perMonth: 160000 } }], pays: [{ amount: 160000, how: 'card', day: '2026-12-05', at: NOW - 23 * DAY }], pay: { cust: '77' } },
  { did: 'd2', id: 'bbbb000002', company: 'Paid Unsigned LLC', at: NOW - 30 * DAY, versions: [{ v: 1, months: 3, totals: { perMonth: 100000 } }], pays: [{ amount: 125000, how: 'qbinv', day: '2026-12-01', at: NOW - 27 * DAY }] },
  { did: 'd3', id: 'cccc000003', company: 'Removed One', off: 1, at: NOW, signed: { at: NOW }, versions: [{ v: 1 }] },
  { did: 'd4', id: 'dddd000004', company: 'matt test', at: NOW, signed: { at: NOW }, versions: [{ v: 1 }] },
  { did: 'd5', id: 'eeee000005', company: 'Proposal Only', at: NOW, versions: [{ v: 1, totals: { perMonth: 65000 } }] },
] };
writeFileSync(join(PEAK, 'deals', 'deals.json'), JSON.stringify(deals));
writeFileSync(join(PEAK, 'deals', 'commissions-cache.json'), JSON.stringify({ at: NOW - 3600, tx: [
  { type: 'Payment', id: '1', day: '2026-12-05', cust: '77', name: 'Signed Sponsor Co', amount: 160000 },
  { type: 'Payment', id: '2', day: '2026-12-20', cust: '77', name: 'Signed Sponsor Co', amount: 160000 },
  { type: 'SalesReceipt', id: '3', day: '2026-12-02', cust: '88', name: 'Paid Unsigned', amount: 125000 },
] }));
const deskHash = () => createHash('md5').update(readFileSync(join(PEAK, 'deals', 'deals.json'))).update(readFileSync(join(PEAK, 'deals', 'commissions-cache.json'))).digest('hex');
const deskBefore = deskHash();
const TOKEN = 'ab'.repeat(32);
writeFileSync(join(JV, 'owner-pass.json'), JSON.stringify({ [createHash('sha256').update(TOKEN).digest('hex')]: { at: NOW } }));

const PORT = 18000 + Math.floor(Math.random() * 1500);
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, FULFILL_DATA: DATA, FULFILL_PEAK_DATA: PEAK, FULFILL_OWNER: OWNER, OWNER_JV_DATA: JV, OWNER_PEAK_DESK_DATA: join(T, 'nopeak'),
  FULFILL_MAIL_FILE: MAIL, FULFILL_TELL_FILE: TELL, FULFILL_BASE: BASE, FULFILL_NOW: String(NOW) };
const srv = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env, stdio: ['ignore', 'ignore', 'pipe'] });
let errs = ''; srv.stderr.on('data', (d) => { const s = String(d); if (/PHP (Fatal|Warning|Parse|Deprecated|Notice)/.test(s)) errs += s; });

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log('FAIL ' + name); } };
const CK = `jvown=${TOKEN}`;
const A = `${BASE}/fulfill-7ac602/api.php`;
const get = (a, q = '', h = {}) => fetch(`${A}?a=${a}${q}`, { headers: { Cookie: CK, ...h } }).then(async (r) => ({ s: r.status, j: await r.json() }));
const post = (a, b, h = { 'X-Fulfill': '1' }) => fetch(`${A}?a=${a}`, { method: 'POST', headers: { Cookie: CK, 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ co: 'peak', ...b }) }).then(async (r) => ({ s: r.status, j: await r.json() }));
const lines = (f) => existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean) : [];

async function main() {
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/fulfill-7ac602/index.html'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

  // the page and the gate
  const page = await fetch(BASE + '/fulfill-7ac602/index.html'); ok(page.status === 200 && (await page.text()).includes('app.js'), 'page loads');
  let r = await fetch(`${A}?a=boot`).then(async (x) => ({ s: x.status, j: await x.json() }));
  ok(r.s === 401 && r.j.signin && r.j.url.startsWith('/home-bb5624/signin/'), 'no sign-in: 401 with the sign-in link');
  r = await fetch(`${A}?a=boot`, { headers: { Cookie: 'jvown=' + 'cd'.repeat(32) } }).then(async (x) => ({ s: x.status }));
  ok(r.s === 401, 'a wrong pass is refused');
  r = await get('boot', '', { 'X-View-As': 'Tyler' }); ok(r.s === 401, 'never through someone else\'s eyes');
  r = await get('boot');
  ok(r.s === 200 && r.j.ok && r.j.companies.length === 1 && r.j.companies[0].co === 'peak', 'boot: Peak only');
  ok(r.j.companies[0].sponsors === 2, 'two real sponsors (removed, test and proposal-only left out)');
  ok(r.j.send === false, 'emails start OFF');

  // the list
  r = await get('list', '&co=peak');
  const L = Object.fromEntries(r.j.sponsors.map((s) => [s.company, s]));
  ok(L['Signed Sponsor Co'] && L['Paid Unsigned LLC'] && !L['Removed One'] && !L['matt test'], 'list has the right sponsors');
  ok(L['Signed Sponsor Co'].tier === 3 && L['Signed Sponsor Co'].tierHow === 'price', 'tier guessed from $1,600/month = Tier 3');
  ok(L['Paid Unsigned LLC'].tier === 2, '$1,000/month = Tier 2 (nearest list price)');
  ok(L['Paid Unsigned LLC'].status.warn.some((w) => w.k === 'unsigned'), 'paid but unsigned warns');
  ok(!L['Signed Sponsor Co'].status.warn.some((w) => w.k === 'unsigned'), 'signed sponsor has no unsigned warning');
  ok(L['Signed Sponsor Co'].status.money.total === 320000 && L['Signed Sponsor Co'].status.money.from === 'quickbooks', 'money from the QuickBooks copy by the desk customer');
  ok(L['Paid Unsigned LLC'].status.money.total === 125000, 'money matched by name when the desk has no customer');
  ok(L['Signed Sponsor Co'].status.renew === '2028-12-08', 'renewal 24 months after signing');
  ok(r.j.sponsors.some((s) => s.status.warn.some((w) => w.k === 'term')), 'a deal term that is not 24 months is pointed out');

  // the sponsor page
  const SID = 'aaaa000001';
  r = await get('sponsor', '&co=peak&id=' + SID); let S = r.j.sponsor;
  ok(r.j.ok && S.items.length > 5, 'sponsor checklist built from the package');
  ok(S.items.some((i) => i.key === 'sign' && i.kind === 'manual' && i.due === '2026-12-22'), 'court sign due 14 days after signing');
  ok(S.items.some((i) => i.key === 'exclusivity'), 'Tier 3 has category exclusivity');
  ok(S.items.some((i) => i.key === 'website' && i.group === 'auto') && S.items.some((i) => i.key === 'qr'), 'extras are automated items');
  ok(S.items.filter((i) => i.group === 'waiting').every((i) => i.who.email === ''), 'no assignee is invented');
  ok((await get('sponsor', '&co=peak&id=nope')).s === 404, 'unknown sponsor 404');

  // writes need the header
  r = await post('item.add', { id: SID, name: 'x' }, {}); ok(r.s === 403, 'a POST without X-Fulfill is refused');

  // add, rename, remove
  r = await post('item.add', { id: SID, name: 'Banner at the expo', kind: 'manual', role: 'expo', due: '2027-01-15' }); ok(r.j.ok, 'add an item');
  S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; let it = S.items.find((i) => i.name === 'Banner at the expo');
  ok(it && it.due === '2027-01-15' && it.role === 'expo', 'added item kept its date and role');
  r = await post('item.edit', { id: SID, iid: it.iid, name: 'Banner at the spring expo' }); ok(r.j.ok, 'rename');
  r = await post('item.edit', { id: SID, iid: it.iid, email: 'not-an-email' }); ok(!r.j.ok, 'bad email refused');
  r = await post('item.remove', { id: SID, iid: it.iid }); ok(r.j.ok, 'remove');
  S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; ok(!S.items.some((i) => i.name.startsWith('Banner')), 'removed item gone');

  // hand off: nobody picked, then a dry run
  const sign = S.items.find((i) => i.key === 'sign');
  r = await post('item.handoff', { id: SID, iid: sign.iid }); ok(!r.j.ok && /No one is picked/.test(r.j.error), 'hand off refused with nobody picked');
  r = await post('settings.save', { roles: { sign: { name: 'Sam Sign', email: 'sam@example.test' } } }); ok(r.j.ok && r.j.settings.roles.sign.email === 'sam@example.test', 'pick a person in settings');
  r = await post('settings.save', { roles: { sign: { name: 'Sam Sign', email: 'bad' } } }); ok(!r.j.ok, 'bad settings email refused');
  r = await post('item.handoff', { id: SID, iid: sign.iid }); ok(r.j.ok && r.j.dry === true, 'hand off while emails are off = dry run');
  ok(lines(MAIL).length === 0, 'dry run: no email sent');
  const dry = lines(join(DATA, 'dry-run.log')).map((l) => JSON.parse(l));
  ok(dry.length === 1 && dry[0].to === 'sam@example.test' && /done\.php\?t=/.test(dry[0].body), 'dry run logged with the Mark done link');
  S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; it = S.items.find((i) => i.iid === sign.iid);
  ok(it.status === 'sent' && it.task.dry && it.who.name === 'Sam Sign' && it.task.n === undefined, 'item is waiting on Sam, task number not shown');

  // the Mark done page
  const link = dry[0].body.match(/(http\S+done\.php\?t=\S+)/)[1];
  let d = await fetch(link); let dt = await d.text(); ok(d.status === 200 && dt.includes('Signed Sponsor Co') && dt.includes('Mark done'), 'Mark done page shows the task, no sign-in');
  d = await fetch(link.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))); ok(d.status === 404, 'a changed link is refused');
  const fd = new FormData(); fd.set('t', new URL(link).searchParams.get('t')); fd.set('note', 'Sign hung on court 3');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
  fd.set('photo', new Blob([png], { type: 'image/png' }), 'proof.png');
  d = await fetch(BASE + '/fulfill-7ac602/done.php', { method: 'POST', body: fd }); dt = await d.text(); ok(d.status === 200 && dt.includes('Marked done'), 'Mark done with a note and a photo');
  S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; it = S.items.find((i) => i.iid === sign.iid);
  ok(it.group === 'done' && it.proof.note === 'Sign hung on court 3' && it.proof.by === 'Sam Sign' && /^[a-f0-9]{24}\.jpg$/.test(it.proof.photo), 'proof kept: note, who, photo');
  const ph = await fetch(`${A}?a=photo&f=${it.proof.photo}`, { headers: { Cookie: CK } }); ok(ph.status === 200 && ph.headers.get('content-type') === 'image/jpeg', 'proof photo shown to Matthew');
  ok((await fetch(`${A}?a=photo&f=${it.proof.photo}`)).status === 401, 'proof photo hidden from others');
  d = await fetch(link); dt = await d.text(); ok(dt.includes('Marked done on'), 'the link again says already done');

  // done by Matthew and reopen
  const mem = S.items.find((i) => i.key === 'memberships');
  r = await post('item.done', { id: SID, iid: mem.iid, note: 'Set up in CourtReserve' }); ok(r.j.ok, 'Matthew marks done');
  r = await post('item.reopen', { id: SID, iid: mem.iid }); S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor;
  ok(S.items.find((i) => i.iid === mem.iid).group === 'waiting', 'reopen puts it back');

  // drafts
  r = await post('draft.approve', { id: SID, which: 'social' }); ok(!r.j.ok && /brackets/.test(r.j.error), 'a draft with [brackets] is not approved');
  r = await post('draft.save', { id: SID, which: 'social', text: 'Thank you to Signed Sponsor Co for sponsoring Peak Pickleball!' }); ok(r.j.ok, 'draft saved');
  r = await post('draft.approve', { id: SID, which: 'social' }); S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor;
  ok(r.j.ok && S.drafts.social.status === 'approved' && S.drafts.social.by === 'Matthew Sharpe', 'draft approved by Matthew (nothing published)');

  // QR
  r = await post('qr', { id: SID, dest: 'javascript:alert(1)' }); ok(!r.j.ok, 'QR link must be http(s)');
  r = await post('qr', { id: SID, dest: 'https://example.test/sponsor' }); ok(r.j.ok, 'QR link saved');
  const qurl = `${BASE}/fulfill-7ac602/q.php?c=${S.qr.code}`;
  let q = await fetch(qurl, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (iPhone)' } }); ok(q.status === 302 && q.headers.get('location') === 'https://example.test/sponsor', 'QR redirects');
  await fetch(qurl, { redirect: 'manual', headers: { 'User-Agent': 'facebookexternalhit/1.1' } });
  await fetch(qurl, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (Android)' } });
  S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; ok(S.qr.total === 2 && S.qr.last30 === 2, 'scans counted, bots skipped');
  q = await fetch(`${BASE}/fulfill-7ac602/q.php?c=zzzzzzz`, { redirect: 'manual' }); ok(q.status === 404, 'unknown code 404');

  // tier change and rebuild
  r = await post('tier', { id: SID, tier: 1, rebuild: true }); S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor;
  ok(S.tier === 1 && S.tierHow === 'set' && !S.items.some((i) => i.key === 'exclusivity') && S.items.some((i) => i.iid === sign.iid && i.group === 'done'), 'tier change rebuilds, done item kept');
  r = await post('term', { id: SID, term: 12 }); S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; ok(S.status.renew === '2027-12-08', 'term changes the renewal');

  // extras setting
  r = await post('settings.save', { extras: { google: [3, 4] } }); ok(r.j.ok && JSON.stringify(r.j.settings.extras.google) === '[3,4]', 'extras per tier saved');
  await post('rebuild', { id: SID }); S = (await get('sponsor', '&co=peak&id=' + SID)).j.sponsor; ok(!S.items.some((i) => i.key === 'google'), 'Tier 1 loses the Google post after the change');

  // emails ON, reminders and the late flag (hourly run)
  r = await post('mail.test', {}); ok(r.j.ok && lines(MAIL).length === 1 && JSON.parse(lines(MAIL)[0]).to === 'matthewsharpe@peakpickleball.us', 'test email goes only to Matthew');
  r = await post('settings.save', { send: true, roles: { memberships: { name: 'Mo Members', email: 'mo@example.test' } } }); ok(r.j.settings.send === true, 'emails switched on');
  const m2 = S.items.find((i) => i.key === 'memberships');
  await post('item.edit', { id: SID, iid: m2.iid, due: '2026-12-22' });
  r = await post('item.handoff', { id: SID, iid: m2.iid }); ok(r.j.ok && r.j.dry === false && lines(MAIL).length === 2, 'hand off with emails on sends');
  ok(JSON.parse(lines(MAIL)[1]).to === 'mo@example.test' && /Mark done/.test(JSON.parse(lines(MAIL)[1]).body), 'the task email');
  const runOut = execFileSync('php', [join(PUB, 'run.php')], { env }).toString();
  ok(/reminders 1, flagged 1/.test(runOut), 'hourly run: one reminder, one flag (6 days late)');
  ok(lines(MAIL).length === 3 && /^Reminder:/.test(JSON.parse(lines(MAIL)[2]).subject), 'reminder emailed');
  ok(lines(TELL).length === 1 && /6 days late/.test(lines(TELL)[0]) && /Mo Members/.test(lines(TELL)[0]), 'Matthew told through J.A.R.V.I.S.');
  const run2 = execFileSync('php', [join(PUB, 'run.php')], { env }).toString();
  ok(/reminders 0, flagged 0/.test(run2) && lines(TELL).length === 1, 'never twice');
  const lg = (await get('log', '&co=peak')).j; ok(lg.ok && lg.dry.length >= 1 && lg.sent.length >= 3, 'logs readable');
  await post('settings.save', { send: false });

  // run.php and lib.php are not web pages
  ok((await fetch(BASE + '/fulfill-7ac602/run.php')).status === 404, 'run.php not on the web');
  ok((await fetch(BASE + '/fulfill-7ac602/lib.php')).status === 404, 'lib.php not on the web');

  ok(deskHash() === deskBefore, 'the desk data was never written');
  ok(errs === '', 'no PHP warnings' + (errs ? ': ' + errs.slice(0, 400) : ''));
}
main().catch((e) => { fail++; console.log('FAIL (threw) ' + e.stack); }).finally(() => {
  srv.kill(); rmSync(T, { recursive: true, force: true });
  console.log(`fulfill-test: ${pass}/${pass + fail} passed`);
  process.exit(fail ? 1 : 0);
});
