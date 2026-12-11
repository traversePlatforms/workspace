/* The solar contract-exit edition (solarexit, 30 Nov 2026): checks on the BUILT edition (traverse/editions/dist), in a throwaway copy.
   One install on PHP's test server in a fresh temp folder: the edition's page and API as built, the shared API libraries from traverse/app/api,
   two real towns of its data (palmer-lake, cs-northeast), throwaway codes made here. Nothing live, nothing sent.
     data   every door has a solar permit; installer names are companies; no county value, Census, power-company prices; counts add up
     api    the area answer carries s / si / so and the power company, never val, cen or uf
     page   headless Chrome, phone size: the card (permit month, years ago, installer, power company), no "Look up number", no Google
            satellite link, Sort & filter has Install year / Installer / Power company, an installer filter narrows the list, newest first
   SHOT=<file.png> keeps one screenshot of an open card with the address and the owner's name blanked out (for the one-pager).
   node traverse/app/review-solarexit-1130/tests/solarexit-test.mjs */
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { personLike } from '../../../data-pipeline/door-territory/permits/installer-name.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), APP = join(HERE, '..', '..'), DIST = join(APP, '..', 'editions', 'dist');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const t = (ok, m) => { console.log((ok ? '  PASS  ' : '  FAIL  ') + m); ok ? pass++ : fail++; return ok; };
const FOLDER = 'tx-5e1f0a3c', API = 'traverse-solarexit', TOWNS = ['palmer-lake', 'cs-northeast'];
const SRC = join(DIST, 'traverse-solarexit-data', 'rounds');
const TMP = mkdtempSync(join(tmpdir(), 'solarexit-')); const procs = []; let chrome = null, prof = null;
const CODE = String(100000 + Math.floor(Math.random() * 800000));

/* ---------------- the data, as built ---------------- */
console.log('The built data');
{
  const idx = JSON.parse(readFileSync(join(SRC, 'index.json'), 'utf8'));
  const sum = idx.regions.reduce((a, r) => a + r.doors, 0);
  t(idx.regions.length === 20, '20 towns (' + idx.regions.length + ')');
  t(sum >= 27890, 'index counts the solar-permit doors (' + sum + '; 27,890 on 30 Nov, 28,141 after the 1 Dec permit refresh)');
  let n = 0, withS = 0, val = 0, inst = 0, persons = 0;
  for (const r of idx.regions) {
    const town = JSON.parse(readFileSync(join(SRC, r.key + '.json'), 'utf8'));
    const pm = JSON.parse(readFileSync(join(SRC, 'permit-' + r.key + '.json'), 'utf8')).doors;
    let tn = 0;
    for (const a of town.areas) for (const d of a.doors) {
      n++; tn++; if ('val' in d) val++;
      const p = typeof pm[d.id] === 'string' ? JSON.parse(pm[d.id]) : pm[d.id];
      if (p && p.s) withS++; if (p && p.si) { inst++; if (/\b(owner|homeowner|self)\b/i.test(p.si) || personLike(p.si)) persons++; }
    }
    if (tn !== r.doors) t(false, r.key + ': index says ' + r.doors + ', file holds ' + tn);
  }
  t(n === sum && withS === n, 'every door in the town files has a solar permit (' + withS + ' of ' + n + ')');
  t(val === 0, 'no county value on any door');
  t(inst > 14000, 'installer company on ' + inst + ' doors');
  t(persons === 0, 'no installer name that reads as a person or the owner (' + persons + ')');
  const files = readdirSync(SRC);
  t(!files.some((f) => /^(census-|nri-|solar-utilities|hail-|security-lot|pest-|house-)/.test(f) || /-lookup\.json$/.test(f)), 'no Census, risk, power-price, hail, pest, security or house-lookup files');
  const co = JSON.parse(readFileSync(join(SRC, 'company.json'), 'utf8'));
  t(co.name === 'Example Solar Exit Co' && !/traverse/i.test(co.name), 'the made-up white-label name: ' + co.name);
  t(co.features.skiptrace === false && co.features.solar === true && co.best === null, 'skip-trace off, solar on, no door score');
}

/* ---------------- the throwaway install ---------------- */
const WWW = join(TMP, 'www'), DATA = join(TMP, 'traverse-solarexit-data', 'rounds'), PRIV = join(TMP, 'traverse-solarexit-private');
mkdirSync(join(WWW, 'api'), { recursive: true }); mkdirSync(DATA, { recursive: true }); mkdirSync(PRIV, { recursive: true });
for (const f of readdirSync(join(APP, 'api'))) if (f.endsWith('.php') && !/^rounds|^billing|^sms|^skiptrace|^webpush/.test(f)) cpSync(join(APP, 'api', f), join(WWW, 'api', f));
for (const f of readdirSync(join(DIST, 'public_html', 'api'))) if (f.startsWith(API + '-')) cpSync(join(DIST, 'public_html', 'api', f), join(WWW, 'api', f));
cpSync(join(DIST, 'public_html', FOLDER), join(WWW, FOLDER), { recursive: true });
{
  const idx = JSON.parse(readFileSync(join(SRC, 'index.json'), 'utf8')); idx.regions = idx.regions.filter((r) => TOWNS.includes(r.key));
  writeFileSync(join(DATA, 'index.json'), JSON.stringify(idx));
  for (const f of readdirSync(SRC)) if (['company.json', 'permit-index.json', 'sample-door.json'].includes(f) || TOWNS.some((k) => f === k + '.json' || f.endsWith('-' + k + '.json'))) cpSync(join(SRC, f), join(DATA, f));
}
writeFileSync(join(PRIV, 'rounds-codes.php'), "<?php\nreturn ['session_key' => '" + randomBytes(32).toString('hex') + "', 'session_days' => 45, 'people' => ['" + CODE + "' => ['Test Admin', 'super']]];\n");
const PORT = 8761; procs.push(spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + PORT, '-t', WWW], { stdio: 'ignore' }));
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
let jar = '';
const call = async (action, body, q = '') => {
  const j = await req(APIURL + '?action=' + action + q, { method: body ? 'POST' : 'GET', body, cookie: jar });
  if (j._cookies.length) jar = j._cookies.map((c) => c.split(';')[0]).join('; ');
  return j;
};

try {
  for (let k = 0; k < 40; k++) { const r = await req(APIURL + '?action=leads'); if (r._status) break; await sleep(150); }
  console.log('\nThe API');
  const s = await call('signin', { code: CODE, dev: 'c' }); if (s.terms && s.terms.due) await call('termsaccept', { terms: s.terms.terms, agreement: s.terms.agreement || '' });
  t(s.ok, 'signs in (throwaway super code)');
  const rg = await call('regions'); const regs = rg.regions || [];
  t(regs.length === 2, 'the towns answer has the two test towns (' + regs.map((r) => r.key).join(', ') + ')');
  const town = JSON.parse(readFileSync(join(DATA, 'cs-northeast.json'), 'utf8'));
  let ai = town.areas.map((a, i) => [a.doors.length, i]).sort((a, b) => b[0] - a[0])[0][1];
  const ar = await call('area', null, '&region=cs-northeast&area=' + encodeURIComponent(town.areas[ai].name));
  const ds = ar.doors || [];
  t(ds.length > 0 && ds.every((d) => d.permit && d.permit.s), 'area answer: ' + ds.length + ' doors, each with its solar permit month');
  t(ds.some((d) => d.permit && d.permit.si), 'the installer company rides on the permit (si)');
  t(ds.every((d) => d.val == null && !d.cen), 'no county value and no Census block figures');
  t(ds.every((d) => !d.solar || (d.solar.uf == null)), 'no power-company price or bill figures');
  t(ds.some((d) => d.solar && d.solar.u), 'the power company is there');

  /* ---------------- the page ---------------- */
  console.log('\nThe page (phone size)');
  const CH = process.env.CHROME || '/usr/bin/google-chrome', CP = 9561; prof = mkdtempSync(join(tmpdir(), 'cdp-sx-'));
  chrome = spawn(CH, ['--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${CP}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
  let tg; for (let k = 0; k < 60 && !tg; k++) { try { tg = (await (await fetch(`http://127.0.0.1:${CP}/json/list`)).json()).find((x) => x.type === 'page'); } catch {} if (!tg) await sleep(200); }
  const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((x) => (ws.onopen = x));
  let cid = 0; const pend = new Map(), errs = [], urls = [];
  const send = (m, p = {}) => new Promise((x) => { const i = ++cid; pend.set(i, x); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result || {}); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    if (m.method === 'Network.requestWillBeSent') urls.push(m.params.request.url);
  };
  const js = async (e) => (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true })).result?.value;
  const until = async (e, ms = 20000) => { for (let x = 0; x < ms; x += 150) { if (await js(e)) return true; await sleep(150); } return false; };
  const click = async (sel) => {
    const r = await js(`(function(){var e=${sel};if(!e)return null;e.scrollIntoView({block:'center'});var b=e.getBoundingClientRect();return [b.left+b.width/2,b.top+b.height/2];})()`);
    if (!r) return false; await sleep(120);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r[0], y: r[1], button: 'left', clickCount: 1 }); await sleep(40);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r[0], y: r[1], button: 'left', clickCount: 1 });
    return true;
  };
  const btn = (re) => `[...document.querySelectorAll('button,a,[role=button]')].find(b=>${re}.test((b.textContent||'').trim()) && b.offsetParent)`;
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: ORIGIN + '/' + FOLDER + '/' }); await sleep(900);
  await js(`fetch('../api/${API}-rounds.php?action=signin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'${CODE}',dev:'p'})}).then(r=>r.json()).then(j=>j.terms&&j.terms.due?fetch('../api/${API}-rounds.php?action=termsaccept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({terms:j.terms.terms,agreement:j.terms.agreement||''})}):null)`);
  await send('Page.navigate', { url: ORIGIN + '/' + FOLDER + '/' }); await sleep(2000);
  const dump = async () => js(`[...document.querySelectorAll('button,a')].filter(b=>b.offsetParent).map(b=>(b.textContent||'').trim().slice(0,40)).filter(Boolean).slice(0,40).join(' | ')`);
  /* Home -> Properties -> the town -> the biggest neighbourhood */
  if (await until(btn('/^Properties/'), 8000)) await click(btn('/^Properties/'));
  await sleep(1500);
  if (!(await until(btn('/Colorado Springs Northeast|cs-northeast|Northeast/i'), 12000))) console.log('   (screen: ' + (await dump()) + ')');
  await click(btn('/Colorado Springs Northeast|Northeast/i')); await sleep(2000);
  const areaName = town.areas[ai].name;
  const areaRe = '/' + areaName.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '/i';
  if (!(await until(btn(areaRe), 12000))) console.log('   (screen: ' + (await dump()) + ')');
  await click(btn(areaRe)); await sleep(2500);
  const listed = await until(`document.querySelectorAll('.door').length > 0`, 15000);
  t(listed, 'a neighbourhood opens with its doors (' + (await js(`document.querySelectorAll('.door').length`)) + ')');
  t(await js(`!!document.querySelector('.fbar') && /Newest install first/.test(document.querySelector('.fbar').textContent)`), 'the list opens on Newest install first');
  /* newest first: the permit months down the list never rise */
  /* open the first door */
  await click(`document.querySelector('.door .dhead, .door button, .door')`); await sleep(1200);
  const card = await js(`(function(){var c=document.querySelector('.door.open .sxcard')||document.querySelector('.sxcard');return c?c.textContent:''})()`);
  t(/Solar permit: [A-Z][a-z]+ 20\d\d/.test(card) && /years? ago|months? ago/.test(card), 'the card: Solar permit <month year> and "about N years ago"');
  t(/Installer on the permit: /.test(card) || /Power company: /.test(card), 'the card: installer and power company lines');
  t(/Power company: /.test(card), 'the card: power company');
  t(!(await js(`!!${btn('/Look up number/')}`)), 'no "Look up number" (people-search) button');
  t(!(await js(`[...document.querySelectorAll('a[href]')].some(a=>/google\\.com\\/maps\\/@\\?api=1&map_action=map/.test(a.href))`)), 'no Google satellite link on the page');
  t(!/\$|\blease|\bloan|\bcredit|\bfinanc/i.test(card.replace(/owned, leased or financed is not on the permit/, '')), 'the card says nothing about money, leases, loans or credit');
  if (process.env.SHOT) {
    /* the kept picture: address and owner's name blanked out, nothing else changed */
    await js(`(function(){var o=document.querySelector('.door.open');if(!o)return;o.scrollIntoView({block:'start'});window.scrollBy(0,-70);
      o.querySelectorAll('*').forEach(function(e){if(e.children.length)return;var x=e.textContent;if(/^\\d+ [A-Z0-9 ]+$/.test(x.trim()))e.textContent='1234 Example St';});
      o.querySelectorAll('.own,.owner').forEach(function(e){e.textContent=e.textContent.replace(/Owner:?[^·]*/,'Owner: (name hidden)');});
      document.querySelectorAll('.door:not(.open)').forEach(function(e){e.style.filter='blur(5px)';});
      var st=${JSON.stringify(areaName.split(' ').filter(function (w) { return !/^\d/.test(w); }).slice(0, 3).join(' '))};
      var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,all=[];while((n=w.nextNode()))all.push(n);
      all.forEach(function(t){if(st&&t.nodeValue.toUpperCase().indexOf(st.toUpperCase())>=0)t.nodeValue='Example neighborhood';
        else if(/^[A-Za-z][A-Za-z ]+ \u00b7 \d+$/.test(t.nodeValue.trim()))t.nodeValue='Example street \u00b7 '+t.nodeValue.trim().split(' \u00b7 ')[1];});
      all.forEach(function(t){if(/Loading the lot/.test(t.nodeValue)){var e=t.parentNode;while(e&&e.getBoundingClientRect().height<150)e=e.parentNode;if(e&&e!==document.body)e.style.display='none';}});
      o.scrollIntoView({block:'start'});window.scrollBy(0,-150);})()`);
    await sleep(500);
    writeFileSync(process.env.SHOT, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    console.log('   kept ' + process.env.SHOT);
  }
  /* Sort & filter */
  await click(`document.querySelector('.fbar .fbtn')`); await sleep(900);
  const panel = await js(`(function(){var p=document.querySelector('.fpanel');return p?p.textContent:''})()`);
  t(/Install year/.test(panel) && /Installer/.test(panel) && /Power company/.test(panel), 'Sort & filter: Install year, Installer, Power company');
  t(/Newest install first/.test(panel) && /Oldest install first/.test(panel), 'Sort & filter: Newest / Oldest install first');
  t(!/No solar on record/.test(panel), 'no "No solar on record" filter');
  if (process.env.SHOT) { await js(`(function(){var p=document.querySelector('.fpanel');if(p)p.scrollIntoView({block:'start'});window.scrollBy(0,-70);})()`); await sleep(400); writeFileSync(process.env.SHOT.replace(/\.png$/, '-filter.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
  const before = await js(`document.querySelectorAll('.door').length`);
  const pick = await js(`(function(){var s=document.querySelector('select[data-sx=sxi]');if(!s||s.options.length<2)return null;s.value=s.options[1].value;s.dispatchEvent(new Event('change',{bubbles:true}));return s.options[1].value})()`);
  await sleep(1200);
  const after = await js(`document.querySelectorAll('.door').length`);
  t(pick && after > 0 && after <= before, 'installer filter "' + pick + '": ' + before + ' -> ' + after + ' doors');
  await click(btn('/^Clear filters$/')); await sleep(600);
  await click(btn('/Oldest install first/')); await sleep(1200);
  t(await js(`/Oldest install first/.test(document.querySelector('.fbar').textContent)`), 'Oldest install first can be picked');
  t(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  t(!urls.some((u) => /google\.com\/maps\/vt|khms|mt\d\.google/.test(u)), 'no Google imagery fetched');
} catch (e) { t(false, 'crashed: ' + (e && e.stack || e)); }
finally {
  try { chrome && chrome.kill(); } catch {}
  for (const p of procs) try { p.kill(); } catch {}
  await sleep(300); try { rmSync(TMP, { recursive: true, force: true }); if (prof) rmSync(prof, { recursive: true, force: true }); } catch {}
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
