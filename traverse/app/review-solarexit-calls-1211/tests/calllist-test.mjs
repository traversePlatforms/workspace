/* The solarexit call list (11 Dec 2026): checks on the BUILT edition (traverse/editions/dist), in a throwaway copy. Nothing live, nothing sent.
   One install on PHP's test server in a fresh temp folder: the edition's page and API as built, two towns of its door data (fountain, palmer-lake),
   the call list's homes.json as built by solarexit-calls.mjs homes, and a MADE-UP phone lookup file (555-01xx numbers) loaded with
   solarexit-calls.mjs phones. Throwaway codes made here. Prints no names, addresses or numbers.
     import   the made-up file: Tracerfy-like headings, a spelled-out street, a Do Not Call flag, a row for no home; re-runnable
     api      who may (admin, setter yes; technician no), logging each outcome, the rules (call back needs a day, Do not call hides the
              numbers for everyone and stays after a re-import), calls.log in the private folder, nothing under public_html
     page     headless Chrome as a setter, phone size then computer size: the Call list tile, score order, town / outcome / address filters,
              tap-to-call links, logging a call, the call on the door card
   node traverse/app/review-solarexit-calls-1211/tests/calllist-test.mjs */
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
const HERE = dirname(fileURLToPath(import.meta.url)), APP = join(HERE, '..', '..'), ED = join(APP, '..', 'editions'), DIST = join(ED, 'dist');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const t = (ok, m) => { console.log((ok ? '  PASS  ' : '  FAIL  ') + m); ok ? pass++ : fail++; return ok; };
const FOLDER = 'tx-5e1f0a3c', API = 'traverse-solarexit', TOWNS = ['palmer-lake', 'fountain'];
const SRC = join(DIST, 'traverse-solarexit-data', 'rounds');
const TMP = mkdtempSync(join(tmpdir(), 'sxcalls-')); const procs = []; let chrome = null, prof = null;
const CODE = String(100000 + Math.floor(Math.random() * 800000));
const WWW = join(TMP, 'www'), DATA = join(TMP, 'traverse-solarexit-data', 'rounds'), PRIV = join(TMP, 'traverse-solarexit-private'), CL = join(PRIV, 'calllist');
mkdirSync(join(WWW, 'api'), { recursive: true }); mkdirSync(DATA, { recursive: true }); mkdirSync(CL, { recursive: true });
for (const f of readdirSync(join(APP, 'api'))) if (f.endsWith('.php') && !/^rounds|^billing|^sms|^skiptrace|^webpush/.test(f)) cpSync(join(APP, 'api', f), join(WWW, 'api', f));
for (const f of readdirSync(join(DIST, 'public_html', 'api'))) if (f.startsWith(API + '-')) cpSync(join(DIST, 'public_html', 'api', f), join(WWW, 'api', f));
cpSync(join(DIST, 'public_html', FOLDER), join(WWW, FOLDER), { recursive: true });
{
  const idx = JSON.parse(readFileSync(join(SRC, 'index.json'), 'utf8')); idx.regions = idx.regions.filter((r) => TOWNS.includes(r.key));
  writeFileSync(join(DATA, 'index.json'), JSON.stringify(idx));
  for (const f of readdirSync(SRC)) if (['company.json', 'permit-index.json', 'sample-door.json'].includes(f) || TOWNS.some((k) => f === k + '.json' || f.endsWith('-' + k + '.json'))) cpSync(join(SRC, f), join(DATA, f));
}
writeFileSync(join(PRIV, 'rounds-codes.php'), "<?php\nreturn ['session_key' => '" + randomBytes(32).toString('hex') + "', 'session_days' => 45, 'people' => ['" + CODE + "' => ['Test Admin', 'super']]];\n");

/* ---------------- the import ---------------- */
console.log('The import');
const run = (args) => execFileSync('node', [join(ED, 'solarexit-calls.mjs'), ...args, '--dir', CL], { encoding: 'utf8' });
cpSync(join(DIST, 'traverse-solarexit-private', 'calllist', 'homes.json'), join(CL, 'homes.json'));
const HOMES = JSON.parse(readFileSync(join(CL, 'homes.json'), 'utf8')).homes;
t(HOMES.length === 5000 && HOMES.every((h, i) => !i || HOMES[i - 1].rank < h.rank), 'homes.json: 5,000 homes in rank order (' + HOMES.length + ')');
t(HOMES.every((h) => h.id && h.r && h.a && h.pm && h.why !== undefined), 'every home has its door id, town, neighbourhood and permit month');
const local = HOMES.filter((h) => TOWNS.includes(h.r)).slice(0, 30);
const num = (i, k) => '(719) 555-01' + String(i * 2 + k).padStart(2, '0');   /* made up: 555-01xx is reserved for fiction */
const spell = (a) => a.replace(/\bST$/, 'Street').replace(/\bDR$/, 'Drive').replace(/\bAVE$/, 'Avenue').toLowerCase();
const lines = ['First Name,Last Name,Address,City,State,Zip,Phone 1,Phone 1 Type,Phone 1 DNC,Phone 2,Phone 2 Type,Phone 2 DNC,Email 1'];
local.forEach((h, i) => lines.push(['A', 'B', i === 1 ? spell(h.addr) : h.addr, h.city, 'CO', h.zip, num(i, 0), 'Wireless', i === 2 ? 'No' : 'No', i === 3 ? '' : num(i, 1), 'Landline', i === 2 ? 'Yes' : 'No', ''].map((v) => /,/.test(v) ? '"' + v + '"' : v).join(',')));
lines.push('A,B,1 Nowhere Rd,Nowhere,CO,80000,(719) 555-0199,Wireless,No,,,,');
const PFILE = join(TMP, 'made-up-lookup.csv'); writeFileSync(PFILE, lines.join('\n') + '\n');
const imp = run(['phones', PFILE]);
const PH = JSON.parse(readFileSync(join(CL, 'phones.json'), 'utf8')).homes;
t(Object.keys(PH).length === 30, 'every made-up row for a home matched (' + Object.keys(PH).length + ' of 30), the spelled-out street too: ' + !!PH[local[1].id]);
t(/1 matched none/.test(imp), 'the row for no home is counted and left out');
t(PH[local[0].id].length === 2 && PH[local[0].id][0].t === 'mobile' && PH[local[0].id][1].t === 'landline', 'both numbers kept with their types');
t(PH[local[2].id].some((p) => p.dnc) && PH[local[3].id].length === 1, 'a Do Not Call flag kept on its number; an empty column skipped');
t(!/\d{3}\) ?555|555-01/.test(imp) && !local.some((h) => imp.includes(h.addr) || imp.includes(h.ln)), 'the importer prints no number, address or name');

/* ---------------- the API ---------------- */
const PORT = 8763; procs.push(spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + PORT, '-t', WWW], { stdio: 'ignore' }));
const ORIGIN = 'http://127.0.0.1:' + PORT, APIURL = ORIGIN + '/api/' + API + '-rounds.php';
function req(url, { method = 'GET', body = null, cookie = '' } = {}) {
  return new Promise((res) => {
    const data = body == null ? null : JSON.stringify(body);
    const r = http.request(url, { method, headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(cookie ? { Cookie: cookie } : {}) } }, (x) => {
      let s = ''; x.setEncoding('utf8'); x.on('data', (d) => (s += d)); x.on('end', () => { let j = {}; try { j = JSON.parse(s); } catch { j = { raw: s.slice(0, 300) }; } j._status = x.statusCode; j._cookies = x.headers['set-cookie'] || []; res(j); });
    });
    r.on('error', (e) => res({ _status: 0, error: String(e) })); if (data) r.write(data); r.end();
  });
}
const jars = {};
const call = async (who, action, body, q = '') => {
  const j = await req(APIURL + '?action=' + action + q, { method: body ? 'POST' : 'GET', body, cookie: jars[who] || '' });
  if (j._cookies.length) jars[who] = j._cookies.map((c) => c.split(';')[0]).join('; ');
  return j;
};
const signin = async (who, code) => { const s = await call(who, 'signin', { code, dev: 'c' }); if (s.terms && s.terms.due) await call(who, 'termsaccept', { terms: s.terms.terms, agreement: s.terms.agreement || '' }); return s; };
const day = (n) => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let setterCode = '';
try {
  for (let k = 0; k < 40; k++) { const r = await req(APIURL + '?action=leads'); if (r._status) break; await sleep(150); }
  console.log('\nThe API');
  t((await signin('admin', CODE)).ok, 'admin signs in');
  let L = await call('admin', 'calllist');
  t(L.ok && L.homes.length === 5000 && L.homes[0].rank === 1, 'calllist: 5,000 homes, rank 1 first');
  const h0 = L.homes.find((h) => h.id === local[0].id), h2 = L.homes.find((h) => h.id === local[2].id);
  t(h0 && h0.ph.length === 2 && h0.ph.every((p) => /^\d{10}$/.test(p.n)), 'a home carries its two numbers');
  t(h2 && h2.ph.some((p) => p.reg && p.n === '') && !JSON.stringify(L).includes('7195550105'), 'a number flagged Do Not Call goes out as a flag only, never the number');
  const ad = await call('admin', 'accountadd', { name: 'Test Caller', role: 'setter' });
  const tc = await call('admin', 'accountadd', { name: 'Test Tech', role: 'tech' });
  t(ad.ok && ad.code && tc.ok, 'admin makes a setter and a technician the usual way (Accounts: accountadd)');
  setterCode = ad.code;
  t((await signin('setter', ad.code)).ok, 'the setter signs in');
  t((await call('setter', 'calllist')).ok, 'the setter loads the call list');
  await signin('tech', tc.code);
  t((await call('tech', 'calllist'))._status === 403, 'a technician is refused the call list');
  const a = local[0].id, b = local[4].id, c = local[5].id;
  let r = await call('setter', 'calllog', { id: a, out: 'noanswer', n: h0.ph[0].n });
  t(r.ok && r.home.calls.length === 1 && r.home.calls[0].by === 'Test Caller' && r.home.calls[0].at > 0, 'No answer logged, by the setter, with the time');
  t((await call('setter', 'calllog', { id: a, out: 'callback' })).error === 'Pick the day to call back.', 'Call back needs a day');
  t((await call('setter', 'calllog', { id: a, out: 'callback', fu: '2020-01-01' }))._status === 400, 'a follow-up in the past is refused');
  r = await call('setter', 'calllog', { id: a, out: 'callback', fu: day(2), note: 'After 5 pm' });
  t(r.ok && r.home.calls[1].fu === day(2) && r.home.calls[1].note === 'After 5 pm', 'Call back on a date, with its note and day');
  t((await call('setter', 'calllog', { id: a, out: 'bogus' }))._status === 400, 'an outcome not on the list is refused');
  t((await call('setter', 'calllog', { id: 'no-such-door', out: 'noanswer' }))._status === 404, 'a home not on the list is refused');
  r = await call('setter', 'calllog', { id: a, out: 'wrong', n: h0.ph[1].n });
  t(r.ok && r.home.ph.find((p) => p.n === h0.ph[1].n).wrong === 'Test Caller', 'Wrong number marks that number for everyone');
  for (const o of ['voicemail', 'interested', 'notinterested', 'appt']) { r = await call('setter', 'calllog', { id: b, out: o }); if (!r.ok) break; }
  t(r.ok && r.home.calls.length === 4, 'Left voicemail, interested, not interested and appointment set all log');
  r = await call('setter', 'calllog', { id: c, out: 'dnc', note: 'Asked not to be called' });
  t(r.ok && r.home.dnc && r.home.ph.length === 0, 'Do not call: the numbers are gone from the answer');
  L = await call('admin', 'calllist');
  t(L.homes.find((h) => h.id === c).dnc && L.homes.find((h) => h.id === c).ph.length === 0, 'and gone for the admin too');
  t((await call('setter', 'calllog', { id: c, out: 'noanswer' }))._status === 409, 'no more calls logged on a Do not call home');
  run(['phones', PFILE]);
  L = await call('admin', 'calllist');
  t(L.homes.find((h) => h.id === c).ph.length === 0 && L.homes.find((h) => h.id === a).calls.length === 3, 'a re-import of the numbers keeps every call and the Do not call');
  t(existsSync(join(CL, 'calls.log')) && !readdirSync(WWW, { recursive: true }).some((f) => /calls\.log|homes\.json|phones\.json/.test(String(f))), 'calls.log is in the private folder; nothing of the list under public_html');
  await call('admin', 'accountsignout', { id: (await call('admin', 'accounts')).accounts.find((x) => x.name === 'Test Tech').id });

  /* ---------------- the page ---------------- */
  console.log('\nThe page (as the setter)');
  const CH = process.env.CHROME || '/usr/bin/google-chrome', CP = 9563; prof = mkdtempSync(join(tmpdir(), 'cdp-sxc-'));
  chrome = spawn(CH, ['--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${CP}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
  let tg; for (let k = 0; k < 60 && !tg; k++) { try { tg = (await (await fetch(`http://127.0.0.1:${CP}/json/list`)).json()).find((x) => x.type === 'page'); } catch {} if (!tg) await sleep(200); }
  const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((x) => (ws.onopen = x));
  let cid = 0; const pend = new Map(), errs = [];
  const send = (m, p = {}) => new Promise((x) => { const i = ++cid; pend.set(i, x); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result || {}); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
  };
  const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true })).result?.value;
  const until = async (e, ms = 20000) => { for (let x = 0; x < ms; x += 150) { if (await js(e)) return true; await sleep(150); } return false; };
  const click = async (sel) => {
    const p = await js(`(function(){var e=${sel};if(!e)return null;e.scrollIntoView({block:'center'});var b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];})()`);
    if (!p) return false; await sleep(120);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p[0], y: p[1], button: 'left', clickCount: 1 }); await sleep(40);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p[0], y: p[1], button: 'left', clickCount: 1 });
    return true;
  };
  const btn = (re) => `[...document.querySelectorAll('button,a,[role=button]')].find(b=>${re}.test((b.textContent||'').trim()) && b.offsetParent)`;
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: ORIGIN + '/' + FOLDER + '/' }); await sleep(900);
  await js(`fetch('../api/${API}-rounds.php?action=signin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'${setterCode}',dev:'p'})}).then(r=>r.json()).then(j=>j.terms&&j.terms.due?fetch('../api/${API}-rounds.php?action=termsaccept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({terms:j.terms.terms,agreement:j.terms.agreement||''})}):null)`);
  await send('Page.navigate', { url: ORIGIN + '/' + FOLDER + '/' }); await sleep(2000);
  t(await until(btn('/^Call list/'), 12000), 'the home has the Call list tile');
  await click(btn('/^Call list/'));
  t(await until(`document.querySelectorAll('.sxrows .sxch').length === 40`, 20000), 'the list opens, 40 homes at a time');
  const ranks = await js(`[...document.querySelectorAll('.sxrows .sxrank')].map(e=>+e.textContent.slice(1))`);
  t(ranks && ranks.every((x, i) => !i || ranks[i - 1] < x), 'in score order (rank ' + (ranks && ranks[0]) + ' first)');
  t(await js(`!!document.querySelector('.sxrows .sxch .sxwhy') && !!document.querySelector('.sxrows .sxch .sxown') && /Score \\d+/.test(document.querySelector('.sxrows .sxscore').textContent)`), 'each row: score, reasons, owner');
  await js(`(function(){var s=document.querySelector('select[data-sxc=town]');s.value='fountain';s.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(500);
  const nFountain = HOMES.filter((h) => h.r === 'fountain').length;
  t(await js(`/^${nFountain} homes|^${nFountain - 1} homes|^${nFountain - 2} homes/.test(document.querySelector('.sxinfo').textContent)`), 'town filter: Fountain (' + (await js(`document.querySelector('.sxinfo').textContent.split(' ')[0]`)) + ' of ' + nFountain + ', closed homes out)');
  t(await js(`[...document.querySelectorAll('.sxrows a.sxtel')].every(a=>/^tel:\\+1\\d{10}$/.test(a.getAttribute('href'))) && document.querySelectorAll('.sxrows a.sxtel').length > 0`), 'numbers are tap-to-call links');
  t(await js(`/Do Not Call registry/.test(document.querySelector('.sxrows').textContent)`), 'a registry number shows as a line, with no link');
  await js(`(function(){var s=document.querySelector('select[data-sxc=out]');s.value='dnc';s.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(400);
  t(await js(`document.querySelectorAll('.sxrows .sxch').length === 1 && !document.querySelector('.sxrows .sxch a.sxtel') && !document.querySelector('.sxrows .sxch .sxlog')`), 'outcome filter: the Do not call home, with no numbers and no Log a call');
  await js(`(function(){var s=document.querySelector('select[data-sxc=out]');s.value='due';s.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(400);
  t(await js(`document.querySelectorAll('.sxrows .sxch').length`) === 0, 'Follow-ups due: none yet (the call back is in two days)');
  await js(`(function(){var s=document.querySelector('select[data-sxc=out]');s.value='open';s.dispatchEvent(new Event('change',{bubbles:true}));})()`); await sleep(300);
  const target = local[6];
  await js(`(function(){var s=document.querySelector('.sxbar input[type=search]');s.value=${JSON.stringify(target.addr.split(' ').slice(0, 2).join(' '))};s.dispatchEvent(new Event('input',{bubbles:true}));})()`); await sleep(700);
  t(await js(`!!document.querySelector('.sxrows [data-sxc="${target.id}"]')`), 'address search finds the home');
  await click(`document.querySelector('[data-sxc="${target.id}"] .sxlog')`); await sleep(300);
  await click(`document.querySelector('[data-sxc="${target.id}"] .sxouts [data-out=voicemail]')`);
  await js(`(function(){var t=document.querySelector('[data-sxc="${target.id}"] .sxform textarea');t.value='Left a message';})()`);
  await click(`document.querySelector('[data-sxc="${target.id}"] .sxform .save')`);
  t(await until(`/Left voicemail/.test((document.querySelector('[data-sxc="${target.id}"] .sxst')||{}).textContent||'')`, 8000), 'a call logged from the list shows on its row');
  const sv = (await call('admin', 'calllist')).homes.find((h) => h.id === target.id);
  t(sv.calls.length === 1 && sv.calls[0].by === 'Test Caller' && sv.calls[0].note === 'Left a message', 'and is saved, by the setter, with the note');
  await click(`document.querySelector('[data-sxc="${target.id}"] .sxacts .lnk')`);
  t(await until(`!!document.querySelector('.door.open .sxdoor')`, 20000), 'Door card opens the house with its call-list block');
  t(await js(`/Calls/.test(document.querySelector('.door.open .sxdoor').textContent) && /Left voicemail/.test(document.querySelector('.door.open .sxdoor .sxhist').textContent) && /Test Caller/.test(document.querySelector('.door.open .sxdoor .sxhist').textContent)`), 'the door card lists the call: what, who, when');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: ORIGIN + '/' + FOLDER + '/' }); await sleep(2500);
  t(await until(btn('/^Call list/'), 12000), 'computer size: the home has the Call list tile');
  await click(btn('/^Call list/'));
  await until(`document.querySelectorAll('.sxrows .sxch').length > 0`, 20000);
  t(await js(`(function(){var r=[...document.querySelectorAll('.sxrows .sxch')];return r.length>1 && Math.abs(r[0].getBoundingClientRect().top-r[1].getBoundingClientRect().top)<2})()`), 'computer size: two homes a row');
  t(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { t(false, 'crashed: ' + (e && e.stack || e)); }
finally {
  try { chrome && chrome.kill(); } catch {}
  for (const p of procs) try { p.kill(); } catch {}
  await sleep(300); try { rmSync(TMP, { recursive: true, force: true }); if (prof) rmSync(prof, { recursive: true, force: true }); } catch {}
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
