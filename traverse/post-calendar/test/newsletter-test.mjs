#!/usr/bin/env node
/* Newsletters on the post calendar (2026-12-12, Matthew: "All newletters should be into the post calendars that way we can approve it
 * similiarly to a post"). End to end on one throwaway copy of the server's layout: the post calendar (page, api/cal.php, post-calendar-tools/
 * with lib.php, runner.php, newsletter.php, nl-bridge.php) AND the Sixfold field app's real api/rounds.php with its own sixfold-data and a
 * DRY-RUN 365 mailbox (every "send" is written to sixfold-private/a365-dryrun.log; nothing leaves this computer).
 * Covers: making, preview (drawn by the field app), Matthew-only approval, the fingerprint (words, subject, date), the runner's handover, the
 * sender's re-check of Posts before every run (changed words, back to draft, another approval, an unreadable state), once only, an approval
 * made the old way never sending, a company with no sender, and the page in headless Chrome (phone size).
 *   node traverse/post-calendar/test/newsletter-test.mjs [screenshot-folder] */
import { spawn, execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, rmSync, readdirSync, existsSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const HERE = dirname(fileURLToPath(import.meta.url)); const ROOT = resolve(HERE, '..'); const REPO = resolve(ROOT, '..', '..'); const SHOTS = process.argv[2] || '';
let pass = 0, failN = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else { failN++; fails.push(m); console.log('  FAIL ' + m); } return !!c; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- the layout ---- */
const T = mkdtempSync(join(tmpdir(), 'nltest-')); const SITE = join(T, 'site'); const PUB = 'posts-test';
const mk = (rel, s) => { const f = join(SITE, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
const rd = (rel) => { try { return readFileSync(join(SITE, rel), 'utf8'); } catch { return ''; } };
const lines = (rel) => rd(rel).split('\n').filter(Boolean).map((l) => JSON.parse(l));
mkdirSync(join(SITE, 'public_html', PUB, 'media'), { recursive: true });
for (const f of ['index.html', 'manifest.json', 'sw.js', 'icon-192.png', 'apple-touch-icon.png']) cpSync(join(ROOT, 'app', f), join(SITE, 'public_html', PUB, f));
cpSync(join(ROOT, 'app', 'api'), join(SITE, 'public_html', PUB, 'api'), { recursive: true });
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(REPO, 'shared', 'jv-chat', 'jv-chat.js'), join(SITE, 'public_html', PUB, 'jv-chat.js')); cpSync(join(REPO, 'shared', 'jv-chat', 'jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
mkdirSync(join(SITE, 'post-calendar-data', 'private'), { recursive: true });
/* the field app, as on the server: public_html/api/rounds.php, sixfold-data/rounds, sixfold-private */
mkdirSync(join(SITE, 'public_html', 'api'), { recursive: true });
for (const f of readdirSync(join(REPO, 'traverse', 'app', 'api'))) if (f.endsWith('.php')) cpSync(join(REPO, 'traverse', 'app', 'api', f), join(SITE, 'public_html', 'api', f));
const API = join(SITE, 'public_html', 'api', 'rounds.php'), BRIDGE = join(SITE, 'post-calendar-tools', 'nl-bridge.php');
const NOW = Math.floor(Date.now() / 1000), DAY = 86400;
mk('sixfold-private/rounds-codes.php', "<?php\nreturn ['session_key' => '" + randomBytes(32).toString('hex') + "', 'session_days' => 45, 'people' => ['583921' => ['Pat Admin', 'admin']]];\n");
mk('sixfold-private/a365-mail.json', JSON.stringify({ user: 'tests@example.com', pass: 'not-a-password', from: 'hello@example.com', reply_to: 'office@example.com', dryrun: true }));   /* DRY RUN */
mk('sixfold-data/rounds/company.json', JSON.stringify({ name: 'Sixfold 365', short: 'Sixfold', phone: '(555) 010-0100', email: 'office@example.com', features: { walkdesk: true, crew: true }, best: null,
  a365: { name: 'Sixfold 365', phone: '(555) 010-0199', web: '365aeration.com', base: [39.6537, -104.9919], radius: 45 } }));
mk('sixfold-data/rounds/index.json', '{"regions":[]}');
const NAMES = ['Alex Alpha', 'Bea Bravo', 'Cal Charlie', 'Dee Delta', 'Eve Echo'];
mk('sixfold-data/leads/leads.log', NAMES.map((n, i) => JSON.stringify({ id: 'w2026121200000' + i + 'abc00' + i, name: n, phone: '555010010' + i, email: n.split(' ')[0].toLowerCase() + i + '@example.com', src: 'a365web', town: 'Testville', at: NOW - 40 * DAY, by: 'test' })).join('\n') + '\n');
/* the November issue that went (history) and one approved the old way that must never send now */
mk('sixfold-data/rounds/newsletter.json', JSON.stringify({ address: '333 Test Ave, Englewood, CO 80110', issues: [
  { id: 'nsentnov01', subject: 'November lawn notes', pre: 'p', body: '# Nov\n\nHello.', by: 'test', at: NOW - 40 * DAY, approved: { for: NOW - 41 * DAY, by: 'Matthew Sharpe', at: NOW - 42 * DAY }, sent: { start: NOW - 41 * DAY, queue: ['x@example.com'], n: 1, ok: 1, bad: 0, done: true, end: NOW - 41 * DAY } },
  { id: 'noldway001', subject: 'Approved the old way', pre: '', body: '# Old\n\nShould never go.', by: 'test', at: NOW - DAY, approved: { for: NOW - 3600, by: 'Matthew Sharpe', at: NOW - DAY }, sent: null }] }));
const dry = () => lines('sixfold-private/a365-dryrun.log');
const nlMails = (subj) => dry().filter((m) => m.subject === subj);

/* ---- the calendar's server: its clock a day behind (PC_NOW), so a newsletter due an hour ago in real time can still be approved for "later" ---- */
const port = 22000 + Math.floor(Math.random() * 2000), ORIGIN = 'http://127.0.0.1:' + port;
const env = { ...process.env, PC_SITE: SITE, PC_PUBLIC: PUB, PC_ORIGIN: ORIGIN, PC_GRAPH: 'http://127.0.0.1:9/', TRAV_MAIL_MOCK: join(T, 'mail.jsonl'), NL_FAST: '1', PC_NOW: String(NOW - DAY) };
const php = spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const runPhp = (args, extra = {}) => new Promise((r) => execFile('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...args], { env: { ...env, ...extra } }, (e, so, se) => r({ code: e ? e.code : 0, out: so, err: se })));
const runner = (now) => runPhp([], { PC_NOW: String(now) });
const bridge = (op, input, extra = {}) => { const r = spawnSync('php', [BRIDGE, API, op], { input: JSON.stringify(input), env: { ...process.env, NL_FAST: '1', ...extra }, encoding: 'utf8' }); try { return JSON.parse(r.stdout); } catch { return { ok: false, raw: r.stdout + r.stderr }; } };
const sweep = () => { const r = spawnSync('php', ['-r', 'final class SixfoldOut extends Exception { public array $body; public function __construct(array $b) { parent::__construct("o"); $this->body = $b; } } define("SIXFOLD_CLI", true); $_REQUEST = $_GET = ["action" => "nlsweep"]; $_SERVER["REQUEST_METHOD"] = "GET"; ob_start(); try { require $argv[1]; } catch (SixfoldOut $e) { ob_end_clean(); echo json_encode($e->body); }', API], { env: { ...process.env, NL_FAST: '1' }, encoding: 'utf8' }); try { return JSON.parse(r.stdout); } catch { return { raw: r.stdout + r.stderr }; } };
for (let i = 0; i < 60; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
const code = async (n, role, extra = []) => (await runPhp(['addaccount', n, role, ...extra, '--code-only'])).out.trim();
const MATT = await code('Matthew Sharpe', 'admin'), CHECK = await code('Claude Check', 'admin'), EDITOR = await code('Claude drafts', 'editor'), JEN = await code('Jen Test', 'client', ['--clients', 'sixfold']);
function client() {
  let cookie = '';
  const call = async (action, body, query = '') => {
    const o = { method: body ? 'POST' : 'GET', headers: { Cookie: cookie } };
    if (body) { o.body = JSON.stringify(body); o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; }
    const r = await fetch(ORIGIN + '/' + PUB + '/api/cal.php?action=' + action + query, o);
    const sc = r.headers.get('set-cookie'); if (sc && /postcal=/.test(sc)) cookie = sc.split(';')[0];
    const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch { j = { ok: false, error: 'not JSON', raw: txt.slice(0, 800) }; console.log('  (raw answer to ' + action + '): ' + txt.slice(0, 800)); }
    j._status = r.status; return j;
  };
  return { call, ck: () => cookie };
}
const M = client(), C = client(), E = client(), J = client();
await M.call('signin', { code: MATT }); await C.call('signin', { code: CHECK }); await E.call('signin', { code: EDITOR }); await J.call('signin', { code: JEN });
const state = () => JSON.parse(readFileSync(join(SITE, 'post-calendar-data', 'state.json'), 'utf8'));
const setState = (fn) => { const f = join(SITE, 'post-calendar-data', 'state.json'); const S = JSON.parse(readFileSync(f, 'utf8')); fn(S); writeFileSync(f, JSON.stringify(S)); };
const wall = (ts) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const BODY = '# December lawn notes\n\nA short hello for everyone who got in touch.\n\n## Winter watering\n\nWater once a month when it is above 40 F.\n\n## ! Spring list\n\nReply to get on the list.';

console.log('the sender, straight through the bridge');
let b = bridge('info', {});
ok(b.ok && b.recipients === 5 && b.mail === true && /333 Test Ave/.test(b.address) && b.from === 'hello@example.com' && !JSON.stringify(b).includes('not-a-password'), 'info: 5 people, the mailbox, the postal address; never the password');
b = bridge('preview', { subject: 'Hi there', pre: 'The grey line', body: BODY });
ok(b.ok && b.subject === 'Hi there' && /December lawn notes/i.test(b.html) && /action=nlunsub/.test(b.html) && /333 Test Ave/.test(b.html) && /Winter watering/.test(b.html) && /The grey line/.test(b.html), 'preview: the field app\'s own email, with the unsubscribe link and the postal address in the footer');
ok(dry().length === 0, 'a preview sends nothing');
b = bridge('handoff', { post: 'p0123456789', fp: 'a'.repeat(64), at: NOW - 60, by: 'Matthew Sharpe', subject: 'Sneaky', body: 'x' });
ok(!b.ok && /Posts does not stand behind it/.test(b.error) && nlMails('Sneaky').length === 0, 'a handover Posts knows nothing about is refused, nothing sent');
ok(bridge('handoff', { post: 'x', fp: 'a' }).ok === false && bridge('nope', {}).ok === false, 'bad input and unknown ops refused');
let sw = sweep();
ok(nlMails('Approved the old way').length === 0 && /not approved in Posts/.test(JSON.parse(rd('sixfold-data/rounds/newsletter.json')).issues.find((x) => x.id === 'noldway001').held?.why || ''), 'an issue approved the old way (field app screen) never sends now; held with the reason');

console.log('making, the fingerprint, who approves');
let r = await E.call('create', { client: 'sixfold', type: 'newsletter', unscheduled: true, subject: 'December lawn notes from Sixfold 365', pre: 'Winter watering', body: BODY });
const N1 = r.id; let p = state().posts[N1];
ok(!!N1 && p.type === 'newsletter' && JSON.stringify(p.targets) === '["email"]' && p.at === null && p.status === 'draft' && p.nl.subject === 'December lawn notes from Sixfold 365' && p.nl.list === 'everyone', 'the editor makes a newsletter draft: email only, unscheduled, list everyone');
let d = await M.call('data', null, '&client=sixfold'); let v = d.posts.find((x) => x.id === N1);
ok(v.problems.some((x) => /date and time/.test(x)), 'no date: it cannot be approved yet');
ok(d.clients.find((c) => c.id === 'sixfold').nl.connected === true && d.clients.find((c) => c.id === 'surge').nl.connected === false, 'Sixfold 365 has a sender; Surge has none');
const AT = Math.floor((NOW - 3600) / 60) * 60; const W = wall(AT);   /* on the minute, as a date and time from the page are */
r = await J.call('edit', { id: N1, date: W.date, time: W.time }); ok(r.ok && r.post.at === AT, 'Jen (Sixfold\'s approver) may set the date and change the words');
r = await M.call('edit', { id: N1, type: 'single' }); ok(r._status === 400 && /stays a newsletter/.test(r.error), 'a newsletter stays a newsletter');
r = await M.call('upload', { id: N1 }); ok(r._status === 409 || r._status === 400, 'no pictures on a newsletter');
let pv = await M.call('nlpreview', null, '&id=' + N1);
ok(pv.ok && pv.recipients === 5 && /action=nlunsub/.test(pv.html) && /333 Test Ave/.test(pv.html), 'Posts preview: the email from the field app, 5 people');
ok(pv.fingerprint === (await M.call('data', null, '&client=sixfold')).posts.find((x) => x.id === N1).fingerprint, 'the preview carries the fingerprint of the saved version');
const fp1 = pv.fingerprint;
r = await J.call('approve', { id: N1, fingerprint: fp1, seen: fp1 }); ok(r._status === 403 && /Matthew/.test(r.error), 'Jen cannot approve a newsletter');
r = await C.call('approve', { id: N1, fingerprint: fp1, seen: fp1 }); ok(r._status === 403, 'Claude Check (an admin, not Matthew) cannot approve a newsletter');
r = await E.call('approve', { id: N1, fingerprint: fp1, seen: fp1 }); ok(r._status === 403, 'the editor cannot approve');
r = await M.call('approve', { id: N1, fingerprint: fp1 }); ok(r._status === 409 && /preview/.test(r.error), 'Matthew cannot approve without having opened the preview (seen)');
r = await M.call('approve', { id: N1, fingerprint: fp1, seen: fp1 }); ok(r.ok && r.post.status === 'approved' && r.post.approval.by === 'Matthew Sharpe', 'Matthew approves it');
r = await J.call('edit', { id: N1, body: BODY + '\n\nOne more line.' }); ok(r.ok && r.post.status === 'draft' && !r.post.approval, 'a change to the words drops the approval');
r = await M.call('edit', { id: N1, body: BODY }); pv = await M.call('nlpreview', null, '&id=' + N1); await M.call('approve', { id: N1, fingerprint: pv.fingerprint, seen: pv.fingerprint });
r = await M.call('edit', { id: N1, subject: 'December lawn notes from Sixfold 365!' }); ok(r.post.status === 'draft', 'a change to the subject drops it');
r = await M.call('edit', { id: N1, subject: 'December lawn notes from Sixfold 365' }); pv = await M.call('nlpreview', null, '&id=' + N1); await M.call('approve', { id: N1, fingerprint: pv.fingerprint, seen: pv.fingerprint });
r = await M.call('edit', { id: N1, pre: 'Another grey line' }); ok(r.post.status === 'draft', 'a change to the preheader drops it');
r = await M.call('edit', { id: N1, pre: 'Winter watering' }); pv = await M.call('nlpreview', null, '&id=' + N1); await M.call('approve', { id: N1, fingerprint: pv.fingerprint, seen: pv.fingerprint });
const W2 = wall(AT + 60); r = await M.call('edit', { id: N1, date: W2.date, time: W2.time }); ok(r.post.status === 'draft', 'a change to the date or time drops it');
r = await M.call('edit', { id: N1, date: W.date, time: W.time }); pv = await M.call('nlpreview', null, '&id=' + N1);
r = await M.call('approve', { id: N1, fingerprint: pv.fingerprint, seen: 'f'.repeat(64) }); ok(r._status === 409, 'approving with an older preview than the saved version is refused');
r = await M.call('approve', { id: N1, fingerprint: pv.fingerprint, seen: pv.fingerprint }); ok(r.ok && r.post.status === 'approved', 'approved again on the version shown');
r = await M.call('edit', { id: N1, note: 'only a note' }); ok(r.post.status === 'approved', 'a note alone keeps the approval (never sent)');

console.log('no sender: Surge');
r = await M.call('create', { client: 'surge', type: 'newsletter', subject: 'Surge news', body: '# Hi\n\nWords.', date: W.date, time: W.time }); const SG = r.id;
d = await M.call('data', null, '&client=surge'); v = d.posts.find((x) => x.id === SG);
ok(v.problems.some((x) => /No newsletter sender connected/.test(x)), 'Surge: "No newsletter sender connected" and it cannot be approved');
r = await M.call('approve', { id: SG, fingerprint: v.fingerprint, seen: v.fingerprint }); ok(r._status === 409 && /No newsletter sender connected/.test(r.error), '... the approve tap is refused');
pv = await M.call('nlpreview', null, '&id=' + SG); ok(pv.ok === false && /No newsletter sender connected/.test(pv.error || ''), '... and there is no preview');

console.log('the runner hands it over at its time; the field app sends');
await runner(AT - 600); ok(state().posts[N1].status === 'approved' && nlMails('December lawn notes from Sixfold 365').length === 0, 'before its time: nothing');
await runner(AT + 30); p = state().posts[N1];
const sent1 = nlMails('December lawn notes from Sixfold 365');
ok(sent1.length === 5 && new Set(sent1.map((m) => m.to)).size === 5, 'at its time: the field app sent it to the 5 people, once each (dry run)');
ok(sent1.every((m) => /action=nlunsub/.test(m.html) && /333 Test Ave/.test(m.html) && (m.headers || []).some((h) => /^List-Unsubscribe:/.test(h))), 'each with the unsubscribe link, the List-Unsubscribe header and the postal address');
ok(['publishing', 'published'].includes(p.status) && p.nlSend && p.nlSend.issue === 'n' + N1.slice(1) && /Handed to the newsletter sender \(5 people\)/.test(JSON.stringify(p.log)), 'Posts: handed to issue n<post> (5 people), in its log');
const issue = JSON.parse(rd('sixfold-data/rounds/newsletter.json')).issues.find((x) => x.id === 'n' + N1.slice(1));
ok(issue && issue.approved.via === 'posts' && issue.approved.post === N1 && issue.approved.fp === p.approval.hash && issue.approved.by === 'Matthew Sharpe', 'the issue records Posts, the post, the approval fingerprint and Matthew');
ok(lines('sixfold-data/rounds/newsletter-sent-n' + N1.slice(1) + '.log').length === 5, 'the once-only log has the 5');
await runner(AT + 330); p = state().posts[N1];
ok(p.status === 'published' && p.done.email.ok === 5 && p.done.email.bad === 0 && /Sent: 5 emailed/.test(JSON.stringify(p.log)), 'the runner reads the sender\'s progress: Published, 5 emailed');
await runner(AT + 630); sweep();
ok(nlMails('December lawn notes from Sixfold 365').length === 5, 'never sent twice (runner and sender runs after)');
b = bridge('handoff', { post: N1, fp: p.approval.hash, at: AT, by: 'x', subject: 'December lawn notes from Sixfold 365', pre: 'Winter watering', body: BODY });
ok(!b.ok && nlMails('December lawn notes from Sixfold 365').length === 5, 'a handover again after it went changes nothing');

console.log('the sender re-checks Posts before every run');
r = await M.call('create', { client: 'sixfold', type: 'newsletter', subject: 'Second issue', pre: '', body: '# Two\n\nSecond.', date: W.date, time: W.time }); const N2 = r.id;
pv = await M.call('nlpreview', null, '&id=' + N2); await M.call('approve', { id: N2, fingerprint: pv.fingerprint, seen: pv.fingerprint });
/* claim it the way the runner does, then hand over with no time to send (budget 0), so the rest happens in the sender's own runs */
setState((S) => { S.posts[N2].status = 'publishing'; S.posts[N2].claimed = AT; });
p = state().posts[N2];
b = bridge('handoff', { post: N2, fp: p.approval.hash, at: AT, by: 'Matthew Sharpe', subject: 'Second issue', pre: '', body: '# Two\n\nSecond.', budget: 0 });
ok(b.ok && nlMails('Second issue').length === 0, 'handed over, nothing sent yet');
setState((S) => { S.posts[N2].nl.body = '# Two\n\nChanged behind its back.'; });
sw = sweep(); let iss2 = () => JSON.parse(rd('sixfold-data/rounds/newsletter.json')).issues.find((x) => x.id === 'n' + N2.slice(1));
ok(nlMails('Second issue').length === 0 && /words changed/.test(iss2().held?.why || ''), 'words changed in Posts: the sender holds it');
setState((S) => { S.posts[N2].nl.body = '# Two\n\nSecond.'; S.posts[N2].status = 'draft'; });
sweep(); ok(nlMails('Second issue').length === 0 && /draft in Posts/.test(iss2().held?.why || ''), 'back to draft in Posts: held');
setState((S) => { S.posts[N2].status = 'publishing'; S.posts[N2].approval.hash = 'b'.repeat(64); });
sweep(); ok(nlMails('Second issue').length === 0 && /approval/.test(iss2().held?.why || ''), 'a different approval: held');
setState((S) => { S.posts[N2].approval.hash = p.approval.hash; S.posts[N2].at = AT + 5; });
sweep(); ok(nlMails('Second issue').length === 0 && /time changed/.test(iss2().held?.why || ''), 'a different time: held');
setState((S) => { S.posts[N2].at = AT; });
const sf = join(SITE, 'post-calendar-data', 'state.json'); renameSync(sf, sf + '.away');
sweep(); ok(nlMails('Second issue').length === 0 && /could not be read/.test(iss2().held?.why || ''), 'Posts unreadable: held, nothing sent');
renameSync(sf + '.away', sf);
sweep(); ok(nlMails('Second issue').length === 5 && iss2().sent.done === true, 'all in order again: sent to the 5');
b = bridge('status', { post: N2 }); ok(b.ok && b.sent.done && b.sent.ok === 5 && b.sent.of === 5, 'status: done, 5 of 5');

console.log('only Matthew\'s approval sends (12 Dec, access review)');
r = await M.call('create', { client: 'sixfold', type: 'newsletter', subject: 'Not his issue', pre: '', body: '# X\n\nNot his.', date: W.date, time: W.time }); const N5 = r.id;
pv = await M.call('nlpreview', null, '&id=' + N5); await M.call('approve', { id: N5, fingerprint: pv.fingerprint, seen: pv.fingerprint });
setState((S) => { S.posts[N5].approval.by = 'Jen McPherson'; });
await runner(AT + 45); p = state().posts[N5];
ok(p.status === 'failed' && /not approved by Matthew/.test(p.error || '') && nlMails('Not his issue').length === 0, 'the runner: an approval that is not Matthew\'s is refused, nothing handed over or sent');
r = await M.call('create', { client: 'sixfold', type: 'newsletter', subject: 'Swapped approver', pre: '', body: '# Y\n\nSwap.', date: W.date, time: W.time }); const N6 = r.id;
pv = await M.call('nlpreview', null, '&id=' + N6); await M.call('approve', { id: N6, fingerprint: pv.fingerprint, seen: pv.fingerprint });
setState((S) => { S.posts[N6].status = 'publishing'; S.posts[N6].claimed = AT; S.posts[N6].approval.by = 'Claude Check'; });
p = state().posts[N6];
b = bridge('handoff', { post: N6, fp: p.approval.hash, at: AT, by: 'Matthew Sharpe', subject: 'Swapped approver', pre: '', body: '# Y\n\nSwap.' });
ok(!b.ok && /not Matthew/.test(b.error || '') && nlMails('Swapped approver').length === 0, 'the Sixfold sender: Posts\' approval by someone else is refused at the handover, whatever "by" says');
setState((S) => { for (const k of [N5, N6]) { S.posts[k].status = 'removed'; S.posts[k].approval = null; } });   /* out of the way of the page checks below */

console.log('a failure is never silent');
r = await M.call('create', { client: 'sixfold', type: 'newsletter', subject: 'Third issue', pre: '', body: '# Three\n\nThird.', date: W.date, time: W.time }); const N3 = r.id;
pv = await M.call('nlpreview', null, '&id=' + N3); await M.call('approve', { id: N3, fingerprint: pv.fingerprint, seen: pv.fingerprint });
const mbox = join(SITE, 'sixfold-private', 'a365-mail.json'); renameSync(mbox, mbox + '.away');
await runner(AT + 60); p = state().posts[N3];
ok(p.status === 'failed' && /mailbox/.test(p.error) && nlMails('Third issue').length === 0, 'no mailbox at its time: failed with the reason, nothing sent');
ok(existsSync(join(T, 'mail.jsonl')) && readFileSync(join(T, 'mail.jsonl'), 'utf8').includes('Newsletter: Third issue'), 'Matthew is emailed about it, with the subject');
renameSync(mbox + '.away', mbox);
r = await M.call('todraft', { id: N3 }); ok(r.ok && r.post.status === 'draft', 'Back to draft');
r = await M.call('create', { client: 'sixfold', type: 'newsletter', subject: 'Late issue', body: '# L\n\nLate.', date: wall(NOW - 8 * 3600).date, time: wall(NOW - 8 * 3600).time }); const N4 = r.id;
pv = await M.call('nlpreview', null, '&id=' + N4); await M.call('approve', { id: N4, fingerprint: pv.fingerprint, seen: pv.fingerprint });
await runner(NOW); ok(state().posts[N4].status === 'failed' && /Missed/.test(state().posts[N4].error) && nlMails('Late issue').length === 0, 'over 6 hours late: missed, not sent');

console.log('the loader (pc.mjs import)');
const man = join(T, 'nl-manifest.json'); writeFileSync(man, JSON.stringify([{ brand: 'sixfold', type: 'newsletter', subject: 'Loaded issue', pre: 'pre', body: '# Loaded\n\nWords.', date: '2027-01-01', time: '09:00', note: 'from a manifest' }]));
const ef = join(T, 'editor-code.txt'); writeFileSync(ef, EDITOR + '\n');
const li = spawnSync('node', [join(ROOT, 'tools', 'pc.mjs'), 'import', man], { env: { ...process.env, PC_BASE: ORIGIN + '/' + PUB + '/api/cal.php', PC_CODE_FILE: ef, PC_LOADED: join(T, 'loaded.jsonl') }, encoding: 'utf8' });
const lp = Object.values(state().posts).find((x) => x.nl && x.nl.subject === 'Loaded issue');
ok(/newsletter loaded as draft/.test(li.stdout) && lp && lp.status === 'draft' && lp.type === 'newsletter' && wall(lp.at).date === '2027-01-01' && wall(lp.at).time === '09:00', 'pc.mjs import loads a newsletter as a draft on its date' + (lp ? '' : ' (' + li.stdout + li.stderr + ')'));

/* ---- the page (headless Chrome, phone size) ---- */
console.log('the page');
const CH = process.env.CHROME || '/usr/bin/google-chrome';
if (!existsSync(CH)) console.log('  (no Chrome here: page checks skipped)');
else {
  const prof = mkdtempSync(join(tmpdir(), 'nltest-chrome-')); const dport = 9300 + Math.floor(Math.random() * 300);
  const chrome = spawn(CH, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + dport, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  let tg; for (let i = 0; i < 40 && !tg; i++) { await sleep(250); try { tg = (await (await fetch('http://127.0.0.1:' + dport + '/json')).json()).find((x) => x.type === 'page'); } catch {} }
  const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((res) => (ws.onopen = res));
  let mid = 0; const pend = new Map(); const errors = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const send = (m, prm = {}) => new Promise((res) => { const i = ++mid; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: prm })); });
  const js = async (e) => { const x = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (x.exceptionDetails) errors.push(x.exceptionDetails.exception?.description || x.exceptionDetails.text); return x.result?.value; };
  const shot = async (name) => { if (!SHOTS) return; const x = await send('Page.captureScreenshot', { format: 'png' }); mkdirSync(SHOTS, { recursive: true }); writeFileSync(join(SHOTS, name + '.png'), Buffer.from(x.data, 'base64')); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  /* a fresh draft for the page, dated ahead of the page's clock */
  r = await E.call('create', { client: 'sixfold', type: 'newsletter', subject: 'January lawn notes', pre: 'Plan the spring', body: BODY, date: '2027-01-01', time: '09:00' }); const NP = r.id;
  const signIn = async (cd) => { await send('Network.clearBrowserCookies'); await send('Page.navigate', { url: ORIGIN + '/' + PUB + '/?client=sixfold' }); await sleep(1200); await js(`document.getElementById('code').value=${JSON.stringify(cd)};document.getElementById('sf').requestSubmit()`); await sleep(1400); };
  await signIn(MATT);
  await js(`(function(){var b=[].find.call(document.querySelectorAll('button[data-c]'),function(x){return x.getAttribute('data-c')==='sixfold'});if(b)b.click()})()`); await sleep(900);
  ok(await js(`!!document.getElementById('newnl')`), 'the client screen has "+ New newsletter"');
  ok(await js(`[].some.call(document.querySelectorAll('.card'),function(c){return /January lawn notes/.test(c.textContent)&&/Newsletter/.test(c.textContent)})`), 'the newsletter shows on the calendar on its day, marked Newsletter');
  await shot('nl-01-calendar');
  await js(`[].find.call(document.querySelectorAll('.card'),function(c){return /January lawn notes/.test(c.textContent)}).click()`); await sleep(2500);
  ok(await js(`/Newsletter/.test(document.querySelector('.sheethead').textContent) && document.getElementById('nsub').value==='January lawn notes'`), 'it opens to the newsletter: subject, preheader, words, date');
  ok(await js(`!!document.querySelector('#nlpv iframe') && /action=nlunsub/.test(document.querySelector('#nlpv iframe').srcdoc) && /333 Test Ave/.test(document.querySelector('#nlpv iframe').srcdoc)`), 'the preview: the email as it arrives, footer with the unsubscribe link and the address');
  ok(await js(`/Goes to 5 people/.test(document.getElementById('nlpv').textContent) && /hello@example.com/.test(document.getElementById('nlpv').textContent)`), 'the preview says who it goes to now and from which mailbox');
  ok(await js(`document.getElementById('approve') && !document.getElementById('approve').disabled && /Approve for/.test(document.getElementById('approve').textContent)`), 'Matthew: Approve is there once the preview is shown');
  await shot('nl-02-sheet');
  await js(`window.scrollTo(0,0);document.getElementById('sheet').scrollTop=document.getElementById('nlpv').offsetTop-60`); await sleep(400); await shot('nl-03-preview');
  await js(`var t=document.getElementById('nsub');t.value='January lawn notes, changed';t.dispatchEvent(new Event('input'))`); await sleep(300);
  ok(await js(`document.getElementById('approve').disabled && !document.getElementById('nlstale').hidden`), 'an unsaved change: Approve waits, the preview says save first');
  await js(`document.getElementById('save').click()`); await sleep(2500);
  ok(state().posts[NP].nl.subject === 'January lawn notes, changed' && await js(`/January lawn notes, changed/.test(document.querySelector('#nlpv .nlinbox').textContent)`), 'saved: the preview shows the new subject');
  await js(`document.getElementById('approve').click()`); await sleep(1500);
  ok(state().posts[NP].status === 'approved' && state().posts[NP].approval.by === 'Matthew Sharpe', 'Matthew approves from the page');
  await shot('nl-04-approved');
  await signIn(JEN);
  await js(`[].find.call(document.querySelectorAll('.card'),function(c){return /January lawn notes/.test(c.textContent)}).click()`); await sleep(2000);
  ok(await js(`!document.getElementById('approve')`), 'Jen: no Approve on a newsletter');
  await js(`document.getElementById('unapprove').click()`); await sleep(1200);
  ok(state().posts[NP].status === 'draft' && await js(`/approved from Matthew/.test(document.getElementById('sheet').textContent)`), 'Jen may unapprove; then "approved from Matthew\'s own sign-in"');
  ok(!errors.length, 'no script errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  ws.close(); chrome.kill(); try { rmSync(prof, { recursive: true, force: true }); } catch {}
}

php.kill();
try { rmSync(T, { recursive: true, force: true }); } catch {}
console.log(`\n${pass} passed, ${failN} failed`);
if (failN) { console.log(fails.map((f) => ' - ' + f).join('\n')); process.exitCode = 1; }
