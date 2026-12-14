// The brand redraft (14 Dec 2026, auto/public/brand.php + assistant-private/email-brand.php): when Peak's brand guide exists, every email
// gets one new version redrafted to it, checked before it is kept. A throwaway copy of the server's layout, an invented brand guide and a
// FAKE model (a PHP script standing in for email-brand.php; email-brand.php itself runs against a local mock of the API). Never the real
// API, never the live interview. NOTHING SENDS.
//   node assistant/outbox/auto/tests/brand-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.env.OUTBOX_INSTANCE = 'all';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..', '..', '..', '..');
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'oabrand-')), PUB = path.join(R, 'public_html'), AUTO = path.join(PUB, 'outbox-092b0f', 'auto'), DATA = path.join(R, 'outbox-auto-data');
const BG = path.join(R, 'pc-brand'), TOOL = path.join(R, 'fake-email-brand.php'), CALLS = path.join(R, 'calls.log');
const PORT = 19700 + Math.floor(Math.random() * 200), BASE = 'http://127.0.0.1:' + PORT + '/outbox-092b0f/auto/';
let pass = 0, failN = 0; const ok = (c, w) => { if (c) pass++; else { failN++; console.log('FAIL:', w); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ENV = { ...process.env, HOME: R, OA_BRAND_DIR: BG, OA_BRAND_TOOL: TOOL, OUTBOX_INSTANCE: 'all' };
const cli = (...a) => spawnSync('php', [path.join(AUTO, 'cli.php'), ...a], { env: ENV, encoding: 'utf8' });
const autos = () => JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations;
const A = id => autos().find(a => a.id === id), cur = (id, k = 0) => { const v = A(id).steps[k].versions; return v[v.length - 1]; };
const runf = () => JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'brand-run.json'), 'utf8'));
const calls = () => fs.existsSync(CALLS) ? fs.readFileSync(CALLS, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];

/* ---- set up: assemble, init, three emails as full designs (as the 10 Dec redo loaded them) */
ok(spawnSync('node', [path.join(REPO, 'assistant', 'outbox', 'tools', 'assemble.mjs'), PUB]).status === 0, 'assemble');
ok(fs.existsSync(path.join(AUTO, 'brand.php')), 'brand.php goes up with the automations');
ok(spawnSync('php', [path.join(PUB, 'outbox-092b0f', 'cli.php'), 'setcode'], { input: 'OUTBOXTEST12', env: ENV }).status === 0, 'Outbox code set');
ok(cli('init').status === 0, 'init');
const card = (body, extra = '') => `<!DOCTYPE html><html><head><title>${extra}</title></head><body><div style="display:none;max-height:0">Preview words</div><table role="presentation" width="100%"><tr><td><table role="presentation" width="600" style="width:100%;max-width:600px"><tr><td>${body}</td></tr></table></td></tr></table><table><tr><td>old footer</td></tr></table></body></html>`;
const D = path.join(R, 'designs'); fs.mkdirSync(D);
fs.writeFileSync(path.join(D, 'bday.html'), card('<img src="https://peakpickleball.us/[IMAGE: birthday photo]" alt="A birthday at Peak" width="536"><p>Hi {first_name}, happy birthday from Peak.</p><p>Take 50% off any full price Peak clothing item this month.</p><p>Show this email at the [FILL: front counter or pro shop] to redeem it.</p><a href="https://peakpickleball.us/shop">Shop now</a>', 'Happy birthday, {first_name}'));
fs.writeFileSync(path.join(D, 'bday.txt'), 'Hi {first_name}, happy birthday from Peak.\nTake 50% off any full price Peak clothing item this month.\nShow this email at the [FILL: front counter or pro shop] to redeem it.\nShop now: https://peakpickleball.us/shop\n--\nold footer');
fs.writeFileSync(path.join(D, 'pay.html'), card('<p>Hi {first_name},</p><p>Your Peak payment did not go through. Update your card in CourtReserve or call (719) 377-4725.</p><a href="https://app.courtreserve.com/Online/Portal/Index/11811">Update my card</a>', 'Your payment did not go through'));
fs.writeFileSync(path.join(D, 'rev.html'), card('<p>Hi {first_name}, thanks for playing at Peak. Would you leave us a review?</p><a href="https://www.google.com/maps/place/peak-review">Leave a review</a>', 'A quick favour'));
for (const [id, f, t] of [['birthday', 'bday.html', 'bday.txt'], ['payment-failed', 'pay.html', ''], ['google-review', 'rev.html', '']]) {
  const r = cli('design', 'peak', id, '1', path.join(D, f), ...(t ? [path.join(D, t)] : [path.join(D, 'none.txt')]), 'full design test'); ok(r.status === 0, 'design loaded into ' + id + ': ' + (r.stderr || r.stdout).trim());
}
/* payment-failed was approved by Cammie, google-review waits for approval (as if): both must go back to waiting */
{ const F = path.join(DATA, 'ws', 'peak', 'automations.json'), J = JSON.parse(fs.readFileSync(F, 'utf8'));
  for (const a of J.automations) {
    if (a.id === 'payment-failed') { a.state = 'Approved'; a.approved = { at: 1765000000, by: 'Cammie', versions: a.steps.map(s => s.versions[s.versions.length - 1]) }; }
    if (a.id === 'google-review') { a.state = 'Awaiting approval'; a.sentForApproval = { at: 1765000000, by: 'Matthew Sharpe' }; }
  }
  fs.writeFileSync(F, JSON.stringify(J)); }
const v0 = { bday: cur('birthday').v, pay: cur('payment-failed').v, rev: cur('google-review').v };

/* the fake model: a stand-in for email-brand.php with the same stdin/stdout. Each email by its automation:
   birthday: a good redraft; payment: first a made-up number (refused), then good; review: drops its link every time (never kept);
   with R/touch present, it changes the birthday email itself while "thinking" (someone's edit wins) */
fs.writeFileSync(TOOL, `<?php
$in = json_decode(stream_get_contents(STDIN), true); $e = $in['email'];
file_put_contents(${JSON.stringify(CALLS)}, json_encode(['a' => $e['automation'], 'label' => $e['label'], 'problems' => $in['problems'] ?? [], 'guide' => strlen($in['guide']), 'kit' => $in['kit']['voice'] ?? '', 'html' => strlen($e['html'])]) . "\\n", FILE_APPEND);
$h = $e['html']; $t = $e['text']; $s = $e['subject'];
if (preg_match('/birthday/i', $e['automation'])) {
  if (is_file(${JSON.stringify(path.join(R, 'touch'))})) { $f = ${JSON.stringify(path.join(DATA, 'ws', 'peak', 'automations.json'))}; $J = json_decode(file_get_contents($f), true);
    foreach ($J['automations'] as &$a) if ($a['id'] === 'birthday') { $v = end($a['steps'][0]['versions']); $v['v']++; $v['by'] = 'Cammie'; $v['note'] = 'her own edit'; $a['steps'][0]['versions'][] = $v; } unset($a); file_put_contents($f, json_encode($J)); }
  echo json_encode(['ok' => true, 'subject' => 'Happy birthday, {first_name}! Fun on us', 'pre' => 'A little something from your Peak family', 'html' => str_replace('Hi {first_name}, happy birthday from Peak.', 'Hey {first_name}! Happy birthday from your Peak family 🎉', $h), 'text' => str_replace('Hi', 'Hey', $t), 'summary' => 'Warmer opening in your words', 'usd' => 0.05]);
} elseif (preg_match('/payment/i', $e['automation'])) {
  $add = empty($in['problems']) ? ' Pay within 7 days to keep your plan.' : ' Thanks for sorting it.';
  echo json_encode(['ok' => true, 'subject' => $s, 'pre' => 'A quick fix for your account', 'html' => str_replace('call (719) 377-4725.', 'call (719) 377-4725.' . $add, $h), 'text' => '', 'summary' => 'Friendlier, still clear', 'usd' => 0.04]);
} else {
  echo json_encode(['ok' => true, 'subject' => $s, 'pre' => '', 'html' => preg_replace('#<a [^>]*>.*?</a>#s', 'Find us on Google', $h), 'text' => '', 'summary' => 'x', 'usd' => 0.03]);
}
`);

/* ---- 1. no guide: nothing happens */
ok(/^brand: none/.test(cli('brand', 'peak', 'status').stdout), 'no guide yet: status says none');
{ const r = cli('brand', 'peak', 'run'); ok(r.status === 3 && /no finished brand guide/.test(r.stderr) && !calls().length && cur('birthday').v === v0.bday, 'no guide: the run refuses, no model call, nothing changed'); }
ok(cli('brand', 'demo', 'status').status === 2, 'only Peak has a brand guide (the demo workspace is refused)');

/* ---- 2. the guide arrives (as the Posts interview writes it at Finish) */
fs.mkdirSync(BG, { recursive: true });
fs.writeFileSync(path.join(BG, 'brand-guide.md'), '# Peak Pickleball brand guide\n\n- Fun, Welcoming, Community\n- Never say "Pickler".\n');
fs.writeFileSync(path.join(BG, 'brand-kit.json'), JSON.stringify({ sha: 'aaaaaaaaaaaaaaaa', at: 1765700000, by: 'Cammie Test', voice: 'Fun, Welcoming, Community' }));
ok(/^brand: pending/.test(cli('brand', 'peak', 'status').stdout) && /guide aaaaaaaaaaaaaaaa .* by Cammie Test; 0 of \d+ emails are on it/.test(cli('brand', 'peak', 'status').stdout), 'a new guide: status says pending (0 emails on it)');
{ const r = cli('brand', 'peak', 'run', '--by', 'test'); ok(r.status === 0 && /redrafted 2, not kept 1/.test(r.stdout), 'the run: 2 redrafted, 1 not kept: ' + r.stdout.trim()); }
const C1 = calls();
ok(C1.length === 5 && C1.every(c => c.guide > 20 && c.kit === 'Fun, Welcoming, Community' && c.html > 100), 'one call an email, a second only when an answer broke a rule (5 calls for 3 emails: review twice, payment twice), each with the guide and the kit');
ok(C1.filter(c => /payment/i.test(c.a)).length === 2 && C1.filter(c => /payment/i.test(c.a))[1].problems.some(p => /number that is not in the email: 7/.test(p)), 'payment: its made-up "7 days" was refused and the second try was told why');
{ const b = cur('birthday'), vs = A('birthday').steps[0].versions;
  ok(b.v === v0.bday + 1 && b.by === 'J.A.R.V.I.S. (brand guide)' && b.note === 'redrafted to your brand guide' && b.brand === 'aaaaaaaaaaaaaaaa' && b.from === v0.bday && b.design === 'full', 'birthday: a new version by J.A.R.V.I.S. (brand guide), "redrafted to your brand guide", the guide\'s sha, from the version before');
  ok(vs.length === v0.bday + 1 && vs[vs.length - 2].v === v0.bday && /Hi \{first_name\}, happy birthday from Peak\./.test(vs[vs.length - 2].blocks[0].html), 'the version before is kept as it was (Restore can put it back)');
  ok(/Hey \{first_name\}! Happy birthday from your Peak family/.test(b.blocks[0].html) && /https:\/\/peakpickleball\.us\/shop/.test(b.blocks[0].html) && /\[IMAGE: birthday photo\]/.test(b.blocks[0].html) && b.subject === 'Happy birthday, {first_name}! Fun on us', 'its words are new; the link, the picture placeholder and the merge field kept');
  const th = A('birthday').thread.slice(-1)[0]; ok(th && th.by === 'J.A.R.V.I.S. (brand guide)' && th.s === 0 && /Redrafted to your brand guide: Warmer opening in your words\./.test(th.text) && /version \d+\) is kept/.test(th.text), 'a note on that email\'s thread says what changed and that the old one is kept'); }
{ const p = A('payment-failed'), c = cur('payment-failed');
  ok(c.v === v0.pay + 1 && /Thanks for sorting it/.test(c.blocks[0].html) && !/7 days/.test(c.blocks[0].html), 'payment: the second, clean answer was kept');
  ok(['Awaiting approval', 'Shadow'].includes(p.state) && p.state !== 'Approved' && /redrafted "[^"]+" to the brand guide/.test(p.hist.slice(-1)[0].what) && /it was approved by Cammie|needs approving again/.test(p.hist.slice(-1)[0].what) && /You had approved this automation/.test(p.thread.slice(-1)[0].text), 'payment: Cammie\'s approval goes back to waiting (' + p.state + '), with a note');
  ok(p.approved && p.approved.by === 'Cammie' && p.approved.versions[0].v === v0.pay, 'what she approved stays on record (the side by side compares it with the redraft)'); }
{ const g = A('google-review'); ok(cur('google-review').v === v0.rev && g.state === 'Awaiting approval', 'review: its redraft dropped the link both times, so it was left exactly as it was (still waiting, untouched)');
  const R1 = runf(); ok(R1.failed['google-review:1'] && /link went missing/.test(R1.failed['google-review:1'].why) && R1.tries['google-review:1'] === 1 && !R1.ended, 'the run file names it and why; the run is not ended (one more try later)'); }
{ const R1 = runf(); ok(Object.values(R1.skipped).length > 0 && Object.values(R1.skipped).every(x => /not one full-design HTML email/.test(x.why)), 'emails that are not one full-design HTML (the light placeholders) are left as they are and listed'); }

/* ---- 3. the next run (the cloud computer's next look) tries the failed one once more, then the run ends; after that nothing is called */
{ const n0 = calls().length, r = cli('brand', 'peak', 'run'); ok(r.status === 0 && calls().length === n0 + 2 && calls().slice(-2).every(c => /google/i.test(c.a)), 'the next run tries only the one that failed (2 calls), not the ones done');
  ok(runf().ended > 0 && runf().tries['google-review:1'] === 2 && /^brand: done/.test(cli('brand', 'peak', 'status').stdout), 'after two failed tries it is left; the run has ended: status done'); }
{ const n0 = calls().length, r = cli('brand', 'peak', 'run'); ok(r.status === 0 && calls().length === n0 && cur('birthday').v === v0.bday + 1, 'once per guide: another run calls nothing and changes nothing'); }
ok(runf().notified === 0 && cli('brand', 'peak', 'notified').status === 0 && runf().notified > 0 && /Matthew told/.test(cli('brand', 'peak', 'status').stdout), 'notified: the cloud computer marks that it told Matthew');

/* ---- 4. one at a time */
{ const lk = spawn('php', ['-r', '$h = fopen(getenv("L"), "c"); flock($h, LOCK_EX); echo "locked\\n"; sleep(3);'], { env: { ...ENV, L: path.join(DATA, 'ws', 'peak', 'brand-run.lock') } });
  await new Promise(r => lk.stdout.once('data', r));
  const r = cli('brand', 'peak', 'run', '--force'); ok(r.status === 3 && /already running/.test(r.stderr) && /^brand: running/.test(cli('brand', 'peak', 'status').stdout), 'a second run while one holds the lock is refused; status says running'); lk.kill(); await sleep(200); }

/* ---- 5. she changes her answers and finishes again: a new guide, a new run */
fs.writeFileSync(path.join(BG, 'brand-kit.json'), JSON.stringify({ sha: 'bbbbbbbbbbbbbbbb', at: 1765800000, by: 'Cammie Test', voice: 'Bold' }));
ok(/^brand: pending/.test(cli('brand', 'peak', 'status').stdout), 'a changed guide (new sha): pending again');
fs.writeFileSync(path.join(R, 'touch'), '1');
{ const r = cli('brand', 'peak', 'run'); fs.rmSync(path.join(R, 'touch'));
  const b = cur('birthday'); ok(b.by === 'Cammie' && b.note === 'her own edit' && /changed while I worked/.test(runf().skipped['birthday:1'].why), 'an email changed while the model worked: her edit stands, the redraft is dropped and said');
  ok(cur('payment-failed').brand === 'bbbbbbbbbbbbbbbb' && runf().sha === 'bbbbbbbbbbbbbbbb', 'the others are redrafted to the new guide'); }

/* ---- 6. --force (Matthew's Rebuild): every email again, even ones already on this guide; --only one email */
{ const p0 = cur('payment-failed').v, n0 = calls().length, r = cli('brand', 'peak', 'run', '--force', '--only', 'payment-failed:1');
  ok(r.status === 0 && cur('payment-failed').v === p0 + 1 && calls().length - n0 <= 2 && calls().slice(n0).every(c => /payment/i.test(c.a)), '--force --only: just that email again, as a new version'); }

/* ---- 7. the page: Matthew sees it in Settings and may Rebuild; nobody else */
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', PUB], { stdio: 'ignore', env: ENV });
try {
  for (let i = 0; i < 40; i++) { try { await fetch(BASE); break; } catch { await sleep(150); } }
  const call = async (action, body, get = {}, cookie = '') => { const r = await fetch(BASE + 'api.php?' + new URLSearchParams({ action, ...get }), body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-OB': '1', Cookie: cookie }, body: JSON.stringify(body) } : { headers: { Cookie: cookie } }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
  const signin = async (code, url) => (((await fetch(url, { method: 'POST', headers: { 'X-OB': '1' }, body: JSON.stringify({ code }) })).headers.get('set-cookie')) || '').split(';')[0];
  const MJ = await signin('OUTBOXTEST12', 'http://127.0.0.1:' + PORT + '/outbox-092b0f/api.php?action=signin');
  const s = (await call('state', null, { w: 'peak' }, MJ)).j;
  ok(s.ok && s.brand && s.brand.guide.sha === 'bbbbbbbbbbbbbbbb' && s.brand.mayRun === true && s.brand.run && typeof s.brand.redrafted === 'number' && s.brand.emails > 3, 'Matthew: the brand guide panel\'s facts (guide, run, how many emails are on it) and his Rebuild');
  ok((await call('state', null, { w: 'demo' }, MJ)).j.brand === null, 'a workspace with no brand guide shows none');
  ok(/Rebuild from the brand guide/.test(fs.readFileSync(path.join(AUTO, 'app.js'), 'utf8')), 'Settings has the Rebuild button');
  /* a workspace user (an editor) never sees it and cannot start it */
  spawnSync('php', [path.join(AUTO, 'cli.php'), 'adduser', 'ed', 'Eddie Editor'], { input: 'CLIENTCODEED9999', env: ENV }); cli('role', 'ed', 'peak', 'editor');
  const EJ = await signin('CLIENTCODEED9999', BASE + 'api.php?action=signin');
  ok((await call('state', null, { w: 'peak' }, EJ)).j.brand === null && (await call('brandrun', { w: 'peak' }, {}, EJ)).status === 403, 'an editor: no brand panel, Rebuild refused (403)');
  /* the second code (Claude Check) is not Matthew's own login */
  { const ch = path.join(R, 'outbox-data', 'code.hash'), h0 = fs.readFileSync(ch, 'utf8'), h2 = spawnSync('php', ['-r', 'echo password_hash("CLAUDECHECK12", PASSWORD_DEFAULT);']).stdout.toString(); fs.writeFileSync(ch, h0.trim() + '\n' + h2 + '\n');
    const CJ = await signin('CLAUDECHECK12', 'http://127.0.0.1:' + PORT + '/outbox-092b0f/api.php?action=signin');
    ok((await call('state', null, { w: 'peak' }, CJ)).j.brand.mayRun === false && (await call('brandrun', { w: 'peak' }, {}, CJ)).status === 403, 'Claude Check\'s code sees the panel but cannot Rebuild (403)'); }
  ok((await call('brandrun', { w: 'demo' }, {}, MJ)).status === 404, 'Rebuild only where there is a brand guide');
  { const n0 = calls().length, r = await call('brandrun', { w: 'peak' }, {}, MJ); ok(r.status === 200 && r.j.ok, 'Matthew\'s Rebuild starts (200)');
    let done = false; for (let i = 0; i < 60 && !done; i++) { await sleep(250); try { const x = runf(); done = x.by === 'Matthew Sharpe' && x.force === true && Object.keys(x.done).length >= 2 && !/running/.test(cli('brand', 'peak', 'status').stdout.split('\n')[0]); } catch {} }
    ok(done && calls().length > n0 && cur('birthday').by === 'J.A.R.V.I.S. (brand guide)', 'it ran on the server by itself (every email again, by Matthew Sharpe) and finished its pass');
    ok(/Rebuild from the brand guide/.test(JSON.stringify(JSON.parse('[' + fs.readFileSync(path.join(DATA, 'ws', 'peak', 'log.jsonl'), 'utf8').trim().split('\n').join(',') + ']'))), 'the workspace log says Matthew started it'); }
  /* blanks and the redraft (14 Dec 2026): an email waiting for approval with blanks; one filled in on the side by side; her next guide's
     redraft keeps what she filled, keeps the blank still open as it is, and puts it back to waiting (blanks no longer send it to Shadow) */
  { let r = await call('state-to', { w: 'peak', a: 'birthday', to: 'Shadow' }, {}, MJ); if (!r.j.ok && A('birthday').state !== 'Shadow') ok(false, 'birthday to Shadow: ' + JSON.stringify(r.j));
    r = await call('state-to', { w: 'peak', a: 'birthday', to: 'Awaiting approval' }, {}, MJ); ok(r.j.ok && A('birthday').state === 'Awaiting approval', 'the birthday (2 blanks: the counter and its photo) goes for approval with its blanks');
    r = await call('fill', { w: 'peak', a: 'birthday', s: 0, fills: { '[FILL: front counter or pro shop]': 'front desk & pro shop' } }, {}, MJ);
    const f = cur('birthday'); ok(r.j.ok && f.fill === true && A('birthday').state === 'Awaiting approval' && f.blocks[0].html.includes('front desk &amp; pro shop') && f.text.includes('front desk & pro shop') && f.brand === 'bbbbbbbbbbbbbbbb', 'one blank filled: a new version, still waiting, still on the same guide (no redraft needed for it)');
    fs.writeFileSync(path.join(BG, 'brand-kit.json'), JSON.stringify({ sha: 'cccccccccccccccc', at: 1765900000, by: 'Cammie Test', voice: 'Fun' }));
    const rr = cli('brand', 'peak', 'run', '--only', 'birthday'); const b = cur('birthday'), ba = A('birthday');
    ok(rr.status === 0 && b.brand === 'cccccccccccccccc' && b.from === f.v && /Hey \{first_name\}!/.test(b.blocks[0].html), 'her next guide redrafts the filled version (' + (rr.stdout || rr.stderr).trim() + ')');
    ok(b.blocks[0].html.includes('front desk &amp; pro shop') && b.text.includes('front desk & pro shop'), 'the redraft keeps what she filled in');
    ok(b.blocks[0].html.includes('[IMAGE: birthday photo]') && (await call('compare', null, { w: 'peak', a: 'birthday', s: 0 }, MJ)).j.blanks.map(x => x.key).join() === '[IMAGE: birthday photo]', 'and keeps the blank still open, as a blank');
    ok(ba.state === 'Awaiting approval' && /back to waiting for approval/.test(ba.hist.at(-1).what), 'with a blank left it goes back to Awaiting approval, not Shadow: ' + ba.hist.at(-1).what); }
  fs.rmSync(path.join(BG, 'brand-guide.md')); ok((await call('brandrun', { w: 'peak' }, {}, MJ)).status === 409, 'no guide: Rebuild says so (409)');
} finally { srv.kill(); }

/* ---- 8. email-brand.php itself, against a local mock of the API (never the real one) */
{ const AD = fs.mkdtempSync(path.join(os.tmpdir(), 'ebrand-')), AP = path.join(REPO, 'assistant', 'server', 'private'); fs.mkdirSync(path.join(AD, 'private', 'lib'), { recursive: true }); fs.mkdirSync(path.join(AD, 'private', 'data'));
  for (const f of ['store.php', 'claude.php']) fs.copyFileSync(path.join(AP, 'lib', f), path.join(AD, 'private', 'lib', f)); fs.copyFileSync(path.join(AP, 'email-brand.php'), path.join(AD, 'private', 'email-brand.php'));
  fs.writeFileSync(path.join(AD, 'private', 'data', 'config.json'), JSON.stringify({ anthropicKey: 'sk-test-not-real' }));
  const seen = []; const am = http.createServer((q, s) => { let b = ''; q.on('data', d => (b += d)); q.on('end', () => { const j = JSON.parse(b); seen.push(j); const tx = JSON.stringify(j.messages);
    s.writeHead(200, { 'Content-Type': 'application/json' });
    if (/too-long-marker/.test(tx)) return s.end(JSON.stringify({ model: 'claude-sonnet-5-5', stopReason: 'max_tokens', content: [{ type: 'text', text: '{"subject":"' }], usage: { inputTokens: 900, outputTokens: 16000 } }));
    s.end(JSON.stringify({ model: 'claude-sonnet-5-5', stopReason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ subject: 'Hey {first_name}', pre: 'p', html: '<table role="presentation" width="600"><tr><td>Hey {first_name}</td></tr></table>', text: 'Hey {first_name}', summary: 'Warmer' }) }], usage: { inputTokens: 1000, outputTokens: 1500, cacheReadInputTokens: 2000 } })); }); });
  await new Promise(r => am.listen(0, '127.0.0.1', r));
  const run = (inp) => new Promise(res => { const ch = execFile('php', [path.join(AD, 'private', 'email-brand.php')], { encoding: 'utf8', env: { ...process.env, ANTHROPIC_MOCK: 'http://127.0.0.1:' + am.address().port } }, (e, out) => { try { res(JSON.parse(out)); } catch { res({ ok: false, err: String(out || e) }); } }); ch.stdin.end(JSON.stringify(inp)); });
  const email = { automation: 'Birthday', label: 'Email 1', subject: 'Happy birthday', pre: 'x', html: '<table role="presentation" width="600"><tr><td>Hi {first_name} guide-email-marker</td></tr></table>', text: 'Hi' };
  const E1 = await run({ guide: '# guide\n- guide-test-marker', kit: { voice: 'Fun', words: { never: 'Pickler' }, look: { colours: ['#FF6600'] } }, email }), q = seen[0] || { messages: [{}] }, sys = JSON.stringify(q.system || ''), ut = JSON.stringify(q.messages);
  ok(q.model === 'claude-sonnet-5-5' && q.outputConfig && q.outputConfig.format.type === 'json_schema' && ['subject', 'pre', 'html', 'text', 'summary'].every(k => JSON.stringify(q.outputConfig.format.schema).includes('"' + k + '"')) && q.fallbacks === 'default', 'email-brand.php: Sonnet 5.5, a fixed JSON answer (subject, pre, html, text, summary), refusal fallback on');
  ok(/guide-test-marker/.test(ut) && /guide-email-marker/.test(ut) && /Pickler/.test(ut) && /#FF6600/.test(ut) && /WHAT NEVER CHANGES/.test(sys) && /Never add a fact, number, price/.test(sys) && /Every link/.test(sys) && /Never describe, invent or ask for an AI-made picture/.test(sys) && /No footer/.test(sys), 'its instructions: the guide and the kit with the email; never change facts, links, merge fields or pictures, no AI pictures, no footer');
  ok(E1.ok && E1.subject === 'Hey {first_name}' && /Hey/.test(E1.html) && E1.summary === 'Warmer' && E1.model === 'claude-sonnet-5-5' && E1.usd > 0 && E1.in === 3000, 'its answer: the redraft, with the cost');
  const E2 = await run({ guide: '# g', email: { ...email, html: email.html + 'too-long-marker' } }); ok(E2.ok === false && /cut off/.test(E2.error) && E2.usd > 0, 'an answer cut off is an error (and its cost counted)');
  const E3 = await run({ guide: '', email }); ok(E3.ok === false && /No brand guide/.test(E3.error) && seen.length === 2, 'no guide: no call');
  const E4 = await run({ guide: '# g', problems: ['a link went missing: https://x.example/'], email }); ok(E4.ok && /YOUR FIRST ANSWER WAS NOT KEPT/.test(JSON.stringify(seen[2].messages)) && /a link went missing/.test(JSON.stringify(seen[2].messages)), 'a second try is told what the first broke');
  const US = JSON.parse(fs.readFileSync(path.join(AD, 'private', 'data', 'usage.json'), 'utf8')), um = Object.values(US)[0] || { by: {} };
  ok(um.by.emailbrandCalls === 3 && um.by.emailbrand > 0, 'usage counted in the month\'s API spend as "emailbrand"');
  am.close(); fs.rmSync(AD, { recursive: true, force: true }); }

fs.rmSync(R, { recursive: true, force: true });
console.log(`brand-test: ${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
