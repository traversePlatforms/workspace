#!/usr/bin/env node
/* Ads in Peak's Posts, the page in headless Chrome (2026-12-14, Matthew: "yes build it for peak, only i can start spending"; and the same day
 * "Make sure that everything weve done built and run works well on phone and tablet"). A throwaway Peak calendar (php -S) with a stand-in
 * for Meta's Marketing API on 127.0.0.1: NOTHING reaches Meta. At 390 (phone) and 820 (tablet) wide: the Ads list, one ad with its numbers,
 * the Start confirm (Matthew only), Pause for the club's approver and no Start for her, the form from a post; nothing runs off the side.
 *   node traverse/post-calendar/test/ads-ui-test.mjs [pictures-folder]    (the how-to takes its ads pictures from here: howto/shots) */
import http from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chrome, sleep, sharp } from '../../../shared/howto/kit.mjs';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..'), REPO = resolve(ROOT, '../..');
const OUT = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(join(tmpdir(), 'adsui-shots-'));
let pass = 0, failN = 0; const ok = (c, m) => { if (c) pass++; else { failN++; console.log('  FAIL ' + m); } };

/* ---- the Marketing API stand-in (the same answers as ads-test.mjs, shorter) ---- */
const TOKEN = 'UI-ADS-TOKEN'; let seq = 500; const obj = {}; let posts = 0;
const graph = http.createServer((req, res) => {
  const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); const path = u.pathname.replace(/^\/+/, '');
    const q = Object.fromEntries(req.method === 'POST' ? new URLSearchParams(Buffer.concat(parts).toString('utf8')) : u.searchParams);
    const send = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    if (q.access_token !== TOKEN) return send({ error: { message: 'bad token' } });
    let m;
    if (path === 'search') return send({ data: q.type === 'adgeolocation' ? [{ key: '2421836', name: 'Boulder', region: 'Colorado' }, { key: '2421837', name: 'Boulder Creek', region: 'California' }] : [{ id: '6003107902433', name: 'Tennis' }] });
    if ((m = /^act_\d+\/(adimages|adcreatives|campaigns|adsets|ads)$/.exec(path)) && req.method === 'POST') { posts++; if (m[1] === 'adimages') return send({ images: { x: { hash: 'H' + ++seq } } }); const id = String(++seq) + '00'; obj[id] = { kind: m[1], status: q.status, q }; return send({ id }); }
    if ((m = /^(\d+)\/insights$/.exec(path)) && q.breakdowns === 'publisher_platform') return send({ data: obj[m[1]] && obj[m[1]].spent ? [{ publisher_platform: 'facebook', spend: '45.90', impressions: '14410', clicks: '380', inline_link_clicks: '296' }, { publisher_platform: 'instagram', spend: '2.30', impressions: '820', clicks: '22', inline_link_clicks: '15' }] : [] });
    if ((m = /^(\d+)$/.exec(path)) && obj[m[1]] && req.method === 'GET' && obj[m[1]].kind === 'adcreatives') return send({ id: m[1], object_story_spec: JSON.parse(obj[m[1]].q.object_story_spec) });
    if ((m = /^(\d+)$/.exec(path)) && obj[m[1]] && req.method === 'GET' && obj[m[1]].kind === 'adsets' && /targeting/.test(q.fields || '')) { const o = obj[m[1]]; return send({ id: m[1], name: o.q.name, status: o.status, daily_budget: o.q.daily_budget, end_time: o.q.end_time, campaign_id: o.q.campaign_id, optimization_goal: o.q.optimization_goal, billing_event: o.q.billing_event, bid_strategy: o.q.bid_strategy, destination_type: o.q.destination_type, targeting: JSON.parse(o.q.targeting) }); }
    if ((m = /^(\d+)\/insights$/.exec(path))) return send({ data: obj[m[1]] && obj[m[1]].spent ? [{ spend: '48.20', impressions: '15230', reach: '9120', clicks: '402', ctr: '2.64', cpc: '0.12', inline_link_clicks: '311', cost_per_inline_link_click: '0.155', actions: [{ action_type: 'landing_page_view', value: '254' }] }] : [] });
    if ((m = /^(\d+)$/.exec(path)) && obj[m[1]]) { const o = obj[m[1]]; if (req.method === 'POST') { if (q.status) o.status = q.status; return send({ success: true }); } return send({ status: o.status, effective_status: o.status }); }
    return send({ error: { message: 'no answer for ' + path } });
  });
});
await new Promise((r) => graph.listen(0, '127.0.0.1', r)); const GRAPH = 'http://127.0.0.1:' + graph.address().port + '/';

/* ---- a throwaway Peak calendar ---- */
const T = mkdtempSync(join(tmpdir(), 'adsui-')), SITE = join(T, 'site'), PUB = 'posts-adsui';
mkdirSync(join(SITE, 'public_html', PUB, 'media'), { recursive: true });
for (const f of ['index.html', 'manifest.json', 'sw.js', 'onboard.js', 'ads.js', 'icon-192.png', 'apple-touch-icon.png']) cpSync(join(ROOT, 'app', f), join(SITE, 'public_html', PUB, f));
cpSync(join(ROOT, 'app', 'api'), join(SITE, 'public_html', PUB, 'api'), { recursive: true });
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(REPO, 'shared/jv-chat/jv-chat.js'), join(SITE, 'public_html', PUB, 'jv-chat.js')); cpSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
const D = join(SITE, 'post-calendar-data'); mkdirSync(join(D, 'private'), { recursive: true });
writeFileSync(join(D, 'private', 'ads-token.json'), JSON.stringify({ token: TOKEN }));
const NOW = Math.floor(Date.now() / 1000);
writeFileSync(join(D, 'state.json'), JSON.stringify({ clients: { peak: { id: 'peak', name: 'Peak Pickleball', color: '#1F3D67', page_id: '100000000000001', page_name: 'Peak Pickleball', ig_id: '17800000000000001', ig_user: 'peak', conn: 'own', slots: [], rules: '', archived: false, created: { by: 't', at: NOW } } }, posts: {} }));
const port = 25000 + Math.floor(Math.random() * 2000), ORIGIN = 'http://127.0.0.1:' + port, U = ORIGIN + '/' + PUB + '/';
const env = { ...process.env, PC_SITE: SITE, PC_PUBLIC: PUB, PC_COMPANY: 'peak', PC_DATA: D, PC_ORIGIN: ORIGIN, PC_GRAPH: GRAPH }; delete env.PC_INSTANCE;
const php = spawn('php', ['-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const runPhp = (args) => new Promise((r) => execFile('php', [join(SITE, 'post-calendar-tools', 'runner.php'), ...args], { env }, (e, so) => r(so)));
for (let i = 0; i < 60; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
const code = async (n, role, extra = []) => (await runPhp(['addaccount', n, role, ...extra, '--code-only'])).trim();
const CODE = { M: await code('Matthew Sharpe', 'admin'), A: await code('Casey Brooks', 'client', ['--clients', 'peak']), V: await code('Taylor Reed', 'viewer', ['--clients', 'peak']) };
const client = () => { let ck = ''; return async (a, b, q = '') => { const o = { method: b ? 'POST' : 'GET', headers: { Cookie: ck } }; if (b instanceof FormData) { o.body = b; o.headers['X-PC'] = '1'; } else if (b) { o.body = JSON.stringify(b); o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; }
  const r = await fetch(ORIGIN + '/' + PUB + '/api/cal.php?action=' + a + q, o); const sc = r.headers.get('set-cookie'); if (sc && /postcal=/.test(sc)) ck = sc.split(';')[0]; return r.json().catch(() => ({ ok: false })); }; };
const M = client(), A = client(); await M('signin', { code: CODE.M }); await A('signin', { code: CODE.A });
/* made-up pictures: drawn cards, no photos of anyone */
const card = (bg, a, b) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><rect width="1080" height="1080" fill="${bg}"/><text x="540" y="500" font-family="Arial" font-weight="700" font-size="100" fill="#fff" text-anchor="middle">${a}</text><text x="540" y="640" font-family="Arial" font-size="60" fill="#23C5E2" text-anchor="middle">${b}</text></svg>`)).png().toBuffer();
const day = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date(Date.now() + n * 864e5));
const pc = await A('create', { client: 'peak', targets: ['fb', 'ig'], fb: 'Friday night open play is back. All levels, paddles to borrow at the desk.\n\nSign up: https://example.com/open-play', ig: 'Friday open play is back.', date: day(3), time: '11:00' });
{ const fd = new FormData(); fd.append('id', pc.id); fd.append('file', new Blob([await card('#1F3D67', 'Open play', 'Friday nights')], { type: 'image/png' }), 'card.png'); await A('upload', fd); }
const up = async (who, bg, a, b) => { const fd = new FormData(); fd.append('file', new Blob([await card(bg, a, b)], { type: 'image/png' }), 'c.png'); return (await who('adupload', fd)).media; };
const base = { text: 'Learn to play in one evening. Coaches, paddles and balls provided.', cta: 'SIGN_UP', link: 'https://example.com/intro', area: [{ preset: 'cos', radius: 15 }, { preset: 'den', radius: 15 }, { preset: 'pue', radius: 10 }, { preset: 'cr', radius: 10 }], ageMin: 25, ageMax: 65, interests: [{ id: '6003446666731', name: 'Pickleball' }], places: ['fb', 'ig'], goal: 'lpv' };
const a1 = (await A('adsave', { ...base, headline: 'Intro to Pickleball', daily: 10, start: day(1), end: day(14), media: await up(A, '#1F3D67', 'Intro night', 'Tuesdays'), send: true })).ad;
const a2 = (await A('adsave', { ...base, headline: 'Winter league sign-up', cta: 'LEARN_MORE', daily: 8, start: day(1), end: day(20), media: await up(A, '#0f2a4a', 'Winter league', 'Sign up now'), send: true })).ad;
await A('adsave', { ...base, headline: 'Junior clinic', daily: 5, start: day(2), end: day(9), media: await up(A, '#23C5E2', 'Junior clinic', 'Saturdays') });
await M('adstart', { id: a2.id, confirm: { daily: a2.daily, days: a2.days, most: a2.most }, said: 'go' });
await runPhp(['adsplit', a2.id, 'prepare']);   /* the Instagram half, paused (16 Dec 2026) */
obj[a2.meta.campaign].spent = true; writeFileSync(join(D, 'ads.json'), (await import('node:fs')).readFileSync(join(D, 'ads.json'), 'utf8').replace(/"synced": \d+/g, '"synced": 0'));
await M('ads', null, '&sync=1');
console.log('seeded: 3 ads (one running), Meta calls ' + posts);

const c = await chrome({ out: OUT });
const signIn = async (who) => { await c.clearCookies(); await c.go(U, 'document.readyState==="complete"', 400); await c.js(`(()=>{try{localStorage.setItem('sixfold.theme','light')}catch(e){}return 1})()`);
  await c.js(`(()=>{document.getElementById('code').value=${JSON.stringify(CODE[who])};document.getElementById('sf').requestSubmit();return 1})()`); await c.waitFor(`!document.getElementById('app').hidden`, 'app', 15000); await c.go(U, 'document.readyState==="complete"', 600); await c.waitFor(`!document.getElementById('app').hidden&&!!document.getElementById('adsbtn')`, 'signed in', 15000).catch(async (e) => { console.log('page: ' + (await c.js('document.body.innerText.slice(0,600)')) + ' | errors: ' + c.errors.join(' | ')); throw e; }); await sleep(500); };
const pos = (sel) => c.js(`(()=>{const e=${sel};const s=document.getElementById('adsheet');if(e&&s){s.scrollTop+=e.getBoundingClientRect().top-80;}return 1})()`).then(() => sleep(300));   /* below the sticky header */
const fits = async (label) => { const [sw, iw] = await c.js('[document.documentElement.scrollWidth, innerWidth]'); const [aw, ac] = await c.js(`(()=>{const s=document.getElementById('adsheet');return s&&!s.hidden?[s.scrollWidth,s.clientWidth]:[0,0]})()`); ok(sw <= iw && aw <= ac, label + ': nothing runs off the side (' + sw + '/' + iw + ', sheet ' + aw + '/' + ac + ')'); };
const big = async (sel, label) => { const h = await c.js(`(()=>{const e=${sel};return e?e.getBoundingClientRect().height:0})()`); ok(h >= 40, label + ' is at least 40px to tap (' + Math.round(h) + ')'); };
try {
  for (const [w, h, tag] of [[390, 844, 'phone'], [820, 1180, 'tablet']]) {
    await c.size(w, h, true);
    /* Matthew */
    await signIn('M');
    await c.tap(`document.getElementById('adsbtn')`, 1500); await c.waitFor(`!!document.querySelector('#adsheet .adcard')`, 'ads list');
    ok(await c.js(`document.querySelectorAll('#adsheet .adcard').length`) === (tag === 'phone' ? 3 : 4), tag + ': the Ads list shows every ad (three, then the one the phone run made)');
    ok(!(await c.js(`!!document.getElementById('capgo')`)) && /Spending this month/.test(await c.js(`document.body.textContent`)), tag + ': no cap box (Matthew 14 Dec), Spending this month instead');
    await fits(tag + ' list'); await big(`document.querySelector('#adsheet .adcard')`, tag + ': an ad in the list');
    if (tag === 'phone') await c.shot('ads-list.png', { maxW: 780, scroll: false });
    else await c.shot('ads-list-tablet.png', { maxW: 1100, scroll: false });
    await c.tap(`$q('#adsheet [data-f]',/Running/)`, 400); ok(await c.js(`document.querySelectorAll('#adsheet .adcard').length`) === 1, tag + ': the Running filter shows the one running');
    await c.tap(`$q('#adsheet [data-f]',/All/)`, 400);
    /* the running ad's numbers */
    await c.tap(`$q('#adsheet .adcard',/Winter league/)`, 800);
    ok(await c.js(`/48\\.20/.test(document.getElementById('adsheet').textContent)&&/9,120/.test(document.getElementById('adsheet').textContent)&&/As of/.test(document.getElementById('adsheet').textContent)`), tag + ': the numbers from Meta show with their time');
    ok(await c.js(`!!document.getElementById('adpause')&&!document.getElementById('adstart')`), tag + ': a running ad has Pause, no Start');
    ok(await c.js(`(()=>{const b=document.getElementById('adsplitbox');return !!b&&/14,410/.test(b.textContent)&&/820/.test(b.textContent)&&/\\$45\\.90/.test(b.textContent)&&/\\$2\\.30/.test(b.textContent)&&!!document.getElementById('adsplitgo')&&/restarts Meta's learning/.test(b.textContent)})()`), tag + ': Facebook and Instagram side by side, Start split with the learning note');
    await c.tap(`document.getElementById('adsplitgo')`, 500);
    ok(await c.js(`(()=>{const d=document.querySelector('.adconf');return !!d&&/Facebook only/.test(d.textContent)&&/\\$4 a day/.test(d.textContent)&&document.getElementById('adscgo').disabled})()`), tag + ': the split confirm shows the halves; Start split waits for the learning box');
    await c.js(`(()=>{const x=document.getElementById('adsclearn');x.checked=true;x.dispatchEvent(new Event('change'));return 1})()`);
    ok(await c.js(`!document.getElementById('adscgo').disabled`), tag + ': ticking the box enables Start split');
    await fits(tag + ' split confirm');
    if (tag === 'phone') await c.shot('ads-split-confirm.png', { maxW: 780, area: `document.querySelector('.adconf .box')` });
    await c.tap(`document.getElementById('adscno')`, 400); ok(!(await c.js(`!!document.querySelector('.adconf')`)), tag + ': Cancel closes it; nothing changed');
    if (tag === 'phone') { await pos(`document.getElementById('adsplitbox')`); await c.shot('ads-split.png', { maxW: 780, scroll: false, area: `document.getElementById('adsplitbox')` }); }
    await fits(tag + ' running ad');
    if (tag === 'phone') { await pos(`$q('#adsheet .box',/Results/)`); await c.shot('ads-results.png', { maxW: 780, scroll: false, area: `$q('#adsheet .box',/Results/)` });
      await pos(`$q('#adsheet .box',/Spending/)`); await c.shot('ads-pause.png', { maxW: 780, scroll: false, area: `$q('#adsheet .box',/Spending/)`, marks: [{ el: `document.getElementById('adpause')`, n: 1, pad: 2 }] }); }
    await c.tap(`document.getElementById('adback')`, 600);
    /* the paused one: Start spending and its confirm */
    await c.tap(`$q('#adsheet .adcard',/Intro to Pickleball/)`, 800);
    ok(await c.js(`!!document.getElementById('adstart')`), tag + ': Matthew sees Start spending on a paused ad');
    await big(`document.getElementById('adstart')`, tag + ': Start spending');
    if (tag === 'phone') await pos(`document.querySelector('#adsheet .box')`).then(() => c.shot('ads-start.png', { maxW: 780, scroll: false, area: `[...document.querySelectorAll('#adsheet .box')].slice(0, 1)`, marks: [{ el: `document.getElementById('adstart')`, n: 1, pad: 2 }] }));
    await c.tap(`document.getElementById('adstart')`, 600);
    const conf = await c.js(`(()=>{const d=document.querySelector('.adconf');return d?d.textContent:''})()`);
    ok(/\$10 a day × 14 days/.test(conf) && /most it can spend: \$140/.test(conf) && /about \$70 a week and \$304 a month/.test(conf), tag + ': the confirm shows the daily amount, a week, a month, the days and the most it can spend: ' + conf.slice(0, 160));
    await fits(tag + ' confirm');
    if (tag === 'phone') await c.shot('ads-confirm.png', { maxW: 780, area: `document.querySelector('.adconf .box')`, marks: [{ el: `document.getElementById('adcfgo')`, n: 1, pad: 2 }] });
    await c.tap(`document.getElementById('adcfno')`, 400); ok(!(await c.js(`!!document.querySelector('.adconf')`)), tag + ': Cancel closes it and nothing starts');
    /* Casey (the club's approver): Pause yes, Start no */
    await signIn('A');
    await c.tap(`document.getElementById('adsbtn')`, 1500); await c.waitFor(`!!document.querySelector('#adsheet .adcard')`, 'ads list');
    ok(!(await c.js(`!!document.getElementById('capgo')`)), tag + ': the approver has no Set the cap');
    await c.tap(`$q('#adsheet .adcard',/Intro to Pickleball/)`, 800);
    ok(!(await c.js(`!!document.getElementById('adstart')`)) && await c.js(`/Only Matthew can start it/.test(document.getElementById('adsheet').textContent)`), tag + ': the approver has no Start spending, and is told why');
    if (tag === 'phone') await pos(`document.querySelector('#adsheet .box')`).then(() => c.shot('ads-approver.png', { maxW: 780, scroll: false, area: `[...document.querySelectorAll('#adsheet .box')].slice(0, 1)` }));
    await c.tap(`document.getElementById('adback')`, 500); await c.tap(`$q('#adsheet .adcard',/Winter league/)`, 800);
    ok(await c.js(`!!document.getElementById('adpause')`), tag + ': the approver can pause a running ad');
    ok(await c.js(`!document.getElementById('adsplitgo')&&/Only Matthew can start the split/.test(document.getElementById('adsheet').textContent)`), tag + ': the approver has no Start split');
    await c.tap(`document.getElementById('adback')`, 300); await c.tap(`document.getElementById('adback')`, 600);
    /* Run as an ad, from the post */
    await c.tap(`document.querySelector('[data-p]')`, 1200);
    ok(await c.js(`!!document.getElementById('runad')`), tag + ': a post has Run as an ad');
    if (tag === 'phone') await c.shot('ads-runad.png', { maxW: 780, area: `$q('#sheet .box',/Run as an ad/)`, marks: [{ el: `document.getElementById('runad')`, n: 1, pad: 2 }] });
    await c.tap(`document.getElementById('runad')`, 1500); await c.waitFor(`!!document.getElementById('ftext')`, 'the ad form');
    ok(await c.js(`/Friday night open play/.test(document.getElementById('ftext').value)&&document.getElementById('flink').value==='https://example.com/open-play'&&!!document.querySelector('#adsheet .adpv img')`), tag + ': the form starts from the post\'s words, link and picture');
    await c.js(`(()=>{document.getElementById('fhead').value='Friday open play';document.getElementById('fdaily').value='12';document.getElementById('fdaily').dispatchEvent(new Event('input'));return 1})()`); await sleep(200);
    ok(/\$12 a day \(about \$84 a week, \$365 a month\) × 14 days = at most \$168/.test(await c.js(`document.getElementById('ftot').textContent`)), tag + ': the form shows the most it can spend as you type');
    await c.js(`(()=>{const i=document.getElementById('fcity');i.value='Boulder';i.dispatchEvent(new Event('input'));return 1})()`); await c.waitFor(`!!document.querySelector('#fcityhits [data-hit]')`, 'city search');
    await c.tap(`document.querySelector('#fcityhits [data-hit]')`, 500);
    ok(/Boulder, Colorado/.test(await c.js(`document.querySelector('.adplaces').textContent`)), tag + ': a city from the search is added with its miles');
    await fits(tag + ' form'); await big(`document.querySelector('[data-pp]').closest('label')`, tag + ': a place tick');
    if (tag === 'phone') { await pos(`$q('#adsheet .box',/Money and dates/)`); await c.shot('ads-money.png', { maxW: 780, scroll: false, area: `$q('#adsheet .box',/Money and dates/)`, marks: [{ el: `document.getElementById('ftot')`, n: 1, pad: 2 }] });
      await pos(`$q('#adsheet .box',/Who sees it/)`); await c.shot('ads-form.png', { maxW: 780, scroll: false, area: `$q('#adsheet .box',/Who sees it/)`, marks: [{ el: `document.querySelector('.adplaces')`, n: 1, pad: 2 }, { el: `document.getElementById('fcity')`, n: 2, pad: 2 }] });
      await pos(`document.querySelector('#adsheet .req')`);
      await c.shot('ads-form-top.png', { maxW: 780, scroll: false, area: `[document.querySelector('#adsheet .req'), ...[...document.querySelectorAll('#adsheet .box')].slice(0, 2)]` }); }
    if (tag === 'tablet') await c.shot('ads-form-tablet.png', { maxW: 1100, scroll: false });
    const before = posts; await c.tap(`document.getElementById('fsend')`, 2500); await c.waitFor(`!!document.getElementById('adstate')`, 'the saved ad');
    ok(/Paused \(never started\)/.test(await c.js(`document.getElementById('adstate').textContent`)) && posts > before, tag + ': saved and made in Meta, paused');
    ok(!(await c.js(`!!document.getElementById('adstart')`)), tag + ': still no Start for the approver');
  }
  ok(!c.errors.length, 'no page errors: ' + c.errors.slice(0, 3).join(' | '));
} finally { await c.close(); php.kill(); graph.close(); rmSync(T, { recursive: true, force: true }); }
console.log(`\n${pass} passed, ${failN} failed  (pictures: ${OUT})`);
process.exit(failN ? 1 : 0);
