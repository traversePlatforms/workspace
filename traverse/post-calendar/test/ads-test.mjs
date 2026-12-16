/* Ads from the post calendar, Peak only (2026-12-14, Matthew: "yes build it for peak, only i can start spending"). The four company
 * calendars as they go up (instances.php), on a throwaway site served by php -S, with a stand-in for Meta's Marketing API on 127.0.0.1
 * that records every call: NOTHING reaches Meta. Checks: an ad is made PAUSED (campaign and ad set; the ad itself too, until Matthew starts it; it waits for review inside
 * them); Start only on Matthew's own sign-in (refused for Cammie, a viewer, a drafter, the editor, Claude Check, a Peak home session, "see
 * through their eyes", the command line J.A.R.V.I.S. uses); the monthly cap; pause by Cammie; un-pause by Cammie refused; the numbers
 * read from insights; every other company sees nothing.   node traverse/post-calendar/test/ads-test.mjs */
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, createHash, randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
if (!process.env.TZ) process.env.TZ = 'America/Denver';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'); const REPO = join(ROOT, '..', '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function png(w, h) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.alloc(1 + w * 3, 90); row[0] = 0; const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/* ---- the Marketing API stand-in ---- */
const ACT = 'act_1188880533429803', TOKEN = 'ADS-TOKEN-SECRET';
let calls = [], seq = 100, failOn = {}, failIds = new Set(), failActive = new Set(); const obj = {};   /* id -> {kind, status, ...} */
const graph = http.createServer((req, res) => {
  const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); const path = u.pathname.replace(/^\/+/, '');
    const q = Object.fromEntries(req.method === 'POST' ? new URLSearchParams(Buffer.concat(parts).toString('utf8')) : u.searchParams);
    calls.push({ m: req.method, path, q });
    const send = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    const err = (m) => send({ error: { message: m + ' (token ' + q.access_token + ')', type: 'OAuthException' } });
    if (q.access_token !== TOKEN) return err('bad token');
    let m;
    if (path === 'search') return send({ data: q.type === 'adgeolocation' ? [{ key: '2421836', name: 'Boulder', region: 'Colorado', type: 'city' }] : [{ id: '6003107902433', name: 'Tennis', audience_size_upper_bound: 5000000 }] });
    if ((m = /^(act_\d+)\/(adimages|advideos|adcreatives|campaigns|adsets|ads)$/.exec(path)) && req.method === 'POST') {
      if (m[1] !== ACT) return err('wrong ad account');
      const kind = m[2]; if (failOn[kind]) return err(failOn[kind]);
      if (kind === 'adimages') return send({ images: { 'x.jpg': { hash: 'HASH' + ++seq } } });
      const id = String(++seq) + '0000'; obj[id] = { kind, status: q.status || null, q };
      if (kind === 'advideos') obj[id].video_status = 'processing';
      return send({ id });
    }
    if ((m = /^(\d+)\/insights$/.exec(path)) && q.breakdowns === 'publisher_platform') return send({ data: obj[m[1]] && obj[m[1]].spent ? [{ publisher_platform: 'facebook', spend: '11.10', impressions: '3700', clicks: '70', inline_link_clicks: '52', actions: [{ action_type: 'landing_page_view', value: '36' }] }, { publisher_platform: 'instagram', spend: '1.24', impressions: '300', clicks: '10', inline_link_clicks: '8' }, { publisher_platform: 'audience_network', spend: '0', impressions: '0' }] : [] });
    if ((m = /^(\d+)\/insights$/.exec(path))) return send({ data: obj[m[1]] && obj[m[1]].spent ? [{ spend: '12.34', impressions: '4000', reach: '2500', clicks: '80', ctr: '2.0', cpc: '0.154', inline_link_clicks: '60', cost_per_inline_link_click: '0.206', actions: [{ action_type: 'landing_page_view', value: '41' }] }] : [] });
    if ((m = /^(\d+)\/thumbnails$/.exec(path))) return send({ data: [{ uri: 'https://thumb.test/1.jpg', is_preferred: true }] });
    if ((m = /^(\d+)$/.exec(path)) && obj[m[1]]) {
      const o = obj[m[1]];
      if (req.method === 'POST') { if (failOn.update) return err(failOn.update); if (failIds.has(m[1]) || (failActive.has(m[1]) && q.status === 'ACTIVE')) return err('Refused for this test'); if (q.status) o.status = q.status; if (q.targeting) o.q.targeting = q.targeting; if (q.daily_budget) o.q.daily_budget = q.daily_budget; if (q.end_time) o.q.end_time = q.end_time; return send({ success: true }); }
      if (o.kind === 'adcreatives') return send({ id: m[1], object_story_spec: JSON.parse(o.q.object_story_spec) });
      if (o.kind === 'adsets' && /targeting/.test(q.fields || '')) return send({ id: m[1], name: o.q.name, status: o.status, effective_status: o.status, daily_budget: o.q.daily_budget, end_time: o.q.end_time, campaign_id: o.q.campaign_id, optimization_goal: o.q.optimization_goal, billing_event: o.q.billing_event, bid_strategy: o.q.bid_strategy, destination_type: o.q.destination_type, targeting: JSON.parse(o.q.targeting) });
      if (o.kind === 'advideos') return send({ status: { video_status: o.video_status }, picture: 'https://thumb.test/p.jpg' });
      const eff = o.kind === 'ads' ? (o.reject ? 'DISAPPROVED' : o.review ? 'PENDING_REVIEW' : o.status) : o.status;
      return send({ id: m[1], status: o.status, effective_status: eff, daily_budget: o.q.daily_budget, end_time: o.q.end_time, ...(o.reject ? { ad_review_feedback: { global: { 'Unrealistic outcomes': 'Ads must not promise results.' } } } : {}) });
    }
    return err('stand-in has no answer for ' + req.method + ' ' + path);
  });
});
await new Promise((r) => graph.listen(0, '127.0.0.1', r)); const GRAPH = 'http://127.0.0.1:' + graph.address().port + '/';

/* ---- the throwaway site: the four calendars ---- */
const INST = JSON.parse(spawnSync('php', ['-r', "define('PC',1); echo json_encode(require $argv[1]);", join(ROOT, 'server', 'instances.php')], { encoding: 'utf8' }).stdout);
ok(INST.peak.ads && INST.peak.ads.account === ACT && Object.keys(INST).filter((k) => INST[k].ads).join() === 'peak', 'ads are switched on for Peak only, on Peak\'s own ad account');
const T = mkdtempSync(join(tmpdir(), 'pcads-')); const SITE = join(T, 'site');
cpSync(join(ROOT, 'server'), join(SITE, 'post-calendar-tools'), { recursive: true });
cpSync(join(REPO, 'shared', 'jv-chat', 'jv-lib.php'), join(SITE, 'post-calendar-tools', 'jv-lib.php'));
mkdirSync(join(SITE, 'jv-tools')); cpSync(join(REPO, 'shared', 'jv-chat', 'jv.php'), join(SITE, 'jv-tools', 'jv.php'));
cpSync(join(REPO, 'shared', 'jv-chat', 'jv-history.php'), join(SITE, 'jv-tools', 'jv-history.php'));   /* 15 Dec: J.A.R.V.I.S. memory (below) */
const pch = (c) => createHash('sha256').update('postcal|' + c).digest('hex');
const now = Math.floor(Date.now() / 1000);
const CODES = { matthew: '11111111', cammie: '22222222', viewer: '33333333', drafter: '44444444', editor: '55555555', check: '66666666', other: '77777777' };
const PEAKPIC = randomBytes(12).toString('hex') + '.png';
for (const [co, v] of Object.entries(INST)) {
  const P = join(SITE, 'public_html', v.public); mkdirSync(join(P, 'media'), { recursive: true });
  cpSync(join(ROOT, 'app', 'api'), join(P, 'api'), { recursive: true }); cpSync(join(ROOT, 'app', 'index.html'), join(P, 'index.html'));
  const D = join(SITE, v.data); mkdirSync(join(D, 'private'), { recursive: true });
  const acc = { [pch(CODES.matthew)]: { name: 'Matthew Sharpe', role: 'admin', at: now }, [pch(CODES.editor)]: { name: 'Claude drafts', role: 'editor', at: now }, [pch(CODES.check)]: { name: 'Claude Check', role: 'admin', at: now } };
  if (co === 'peak') Object.assign(acc, { [pch(CODES.cammie)]: { name: 'Cammie Test', role: 'client', clients: ['peak'], at: now }, [pch(CODES.viewer)]: { name: 'Tyler Test', role: 'viewer', clients: ['peak'], at: now }, [pch(CODES.drafter)]: { name: 'Bria Test', role: 'drafter', clients: ['peak'], at: now }, [pch(CODES.other)]: { name: 'Someone Else', role: 'admin', at: now } });
  writeFileSync(join(D, 'accounts.json'), JSON.stringify({ codes: acc }));
  const client = { id: co, name: co, color: '#123456', page_id: co === 'peak' ? '299821419887153' : 'pg-' + co, page_name: co, ig_id: co === 'peak' ? '17841467525521988' : '', ig_user: '', conn: 'pipeline', slots: [], rules: '', archived: false, created: { by: 't', at: now } };
  const posts = co === 'peak' ? { p00000000aa: { id: 'p00000000aa', client: 'peak', type: 'single', status: 'draft', at: now + 7 * 86400, targets: ['fb', 'ig'], fb: 'Open play every Friday. https://peakpickleball.us/open-play', ig: '', note: '', images: [{ file: PEAKPIC, url: 'x', w: 1080, h: 1080, caption: '' }], album: '', src: '', log: [], requests: [], approval: null } } : {};
  writeFileSync(join(D, 'state.json'), JSON.stringify({ clients: { [co]: client }, posts }));
  writeFileSync(join(D, 'private', 'ads-token.json'), JSON.stringify({ token: TOKEN }));   /* even where ads are off: the switch, not the token, decides */
}
writeFileSync(join(SITE, 'public_html', INST.peak.public, 'media', PEAKPIC), png(1080, 1080));
/* the Peak desk's people (for "see through their eyes" and the handoff) */
const DESK = join(T, 'peak-desk-data'); mkdirSync(DESK);
writeFileSync(join(DESK, 'accounts.json'), JSON.stringify({ codes: { a: { name: 'Cammie Test', role: 'staff', apps: ['posts:full'] } } }));
writeFileSync(join(DESK, 'home-apps.json'), JSON.stringify({ apps: { posts: { on: true } } }));
mkdirSync(join(SITE, 'peak-handoff')); const KEY = randomBytes(40).toString('hex'); writeFileSync(join(SITE, 'peak-handoff', 'handoff.key'), KEY);
const handoff = (level) => { const p = Buffer.from(JSON.stringify({ v: 1, app: 'posts', name: 'Cammie Test', scope: 'peak', level, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60, n: randomBytes(16).toString('hex') })).toString('base64url'); return p + '.' + createHmac('sha256', KEY).update('peak-handoff|' + p).digest('base64url'); };

const port = 23000 + Math.floor(Math.random() * 2000); const ORIGIN = 'http://127.0.0.1:' + port;
const env = { ...process.env, PC_SITE: SITE, PC_ORIGIN: ORIGIN, PC_GRAPH: GRAPH, OWNER_SIGNIN: join(REPO, 'shared', 'owner-signin', 'owner.php'), OWNER_PEAK_DESK_DATA: DESK, OWNER_JV_DATA: join(T, 'nojv') };
delete env.PC_PUBLIC; delete env.PC_DATA; delete env.PC_INSTANCE; delete env.PC_COMPANY;
const php = spawn('php', ['-S', '127.0.0.1:' + port, '-t', join(SITE, 'public_html')], { env, stdio: 'ignore' });
const day = (n) => { const d = new Date(Date.now() + n * 86400e3); return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(d); };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/'); break; } catch { await sleep(100); } }
  const jar = {};
  const call = async (who, action, body, q = '', co = 'peak', hdr = {}) => {
    const o = { headers: { cookie: jar[who] ? 'postcal=' + jar[who] : '', ...hdr }, redirect: 'manual' };
    if (body instanceof FormData) { o.method = 'POST'; o.headers['X-PC'] = '1'; o.body = body; }
    else if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; o.body = JSON.stringify(body); }
    const r = await fetch(ORIGIN + '/' + INST[co].public + '/api/cal.php?action=' + action + q, o);
    const sc = r.headers.get('set-cookie'); if (sc && /postcal=([a-f0-9]+)/.test(sc)) jar[who] = /postcal=([a-f0-9]+)/.exec(sc)[1];
    const txt = await r.text(); let j = {}; try { j = JSON.parse(txt); } catch {} j._status = r.status; j._txt = txt; return j;
  };
  for (const w of ['matthew', 'cammie', 'viewer', 'drafter', 'editor', 'check', 'other']) ok((await call(w, 'signin', { code: CODES[w] })).ok, w + ' signs in to Peak\'s Posts');
  { const r = await fetch(ORIGIN + '/' + INST.peak.public + '/api/cal.php?action=handoff', { method: 'POST', body: new URLSearchParams({ h: handoff('full') }), redirect: 'manual' }); jar.home = (/postcal=([a-f0-9]+)/.exec(r.headers.get('set-cookie') || '') || [])[1]; ok(r.status === 303 && jar.home, 'Cammie from the Peak home screen (full) gets a session'); }

  /* ---- other companies: nothing ---- */
  for (const co of ['sixfold', 'surge', 'traverse']) {
    jar['m-' + co] = null; ok((await call('m-' + co, 'signin', { code: CODES.matthew }, '', co)).ok, co + ': Matthew signs in');
    const d = await call('m-' + co, 'data', undefined, '&client=' + co, co); ok(d.ok && d.clients[0].ads === false, co + ': the client says no ads');
    for (const a of ['ads', 'adgeo']) ok((await call('m-' + co, a, undefined, '&q=Boulder', co))._status === 404, co + ': ' + a + ' answers 404');
    for (const a of ['adsave', 'adstart', 'adcap', 'adpause']) ok((await call('m-' + co, a, { id: 'a1', cap: 5 }, '', co))._status === 404, co + ': ' + a + ' answers 404');
  }
  ok(!calls.length, 'nothing from the other calendars reached the Meta stand-in');
  const pd = await call('matthew', 'data', undefined, '&client=peak'); ok(pd.clients[0].ads === true, 'Peak\'s client says ads are on');

  /* ---- the list, the searches ---- */
  let L = await call('viewer', 'ads'); ok(L.ok && L.ads.length === 0 && L.cap === 0 && !L.capSet && !L.can.make && !L.can.start && !L.can.pause, 'a viewer sees the (empty) Ads list, no cap (Matthew 14 Dec: no cap for Peak), and can do nothing');
  L = await call('matthew', 'ads'); ok(L.can.make && L.can.start && L.can.pause && L.places.cos.name === 'Colorado Springs' && L.ctas.LEARN_MORE, 'Matthew can make, start and pause; the four preset places and the buttons are offered');
  L = await call('cammie', 'ads'); ok(L.can.make && !L.can.start && L.can.pause, 'Cammie can make and pause, not start');
  L = await call('home', 'ads'); ok(L.can.make && !L.can.start && L.can.pause, 'Cammie from the Peak home screen: same');
  ok((await call('editor', 'ads')).can.start === false && (await call('check', 'ads')).can.start === false && (await call('other', 'ads')).can.start === false, 'the editor, Claude Check and another admin can\'t start');
  const g = await call('cammie', 'adgeo', undefined, '&q=Boulder'); ok(g.ok && g.items[0].key === '2421836', 'city search through Meta\'s list');
  ok((await call('viewer', 'adgeo', undefined, '&q=Boulder'))._status === 403, 'a viewer can\'t search');

  /* ---- make an ad from the post (Cammie) ---- */
  const form = (x = {}) => ({ post: 'p00000000aa', text: 'Open play every Friday night.', headline: 'Friday open play', cta: 'SIGN_UP', link: 'https://peakpickleball.us/open-play', daily: 10, start: day(1), end: day(10), area: [{ preset: 'cos' }, { preset: 'den' }, { key: '2421836', name: 'Boulder', region: 'Colorado', radius: 12 }], ageMin: 25, ageMax: 65, interests: [{ id: '6003446666731', name: 'Pickleball' }], places: ['fb', 'ig'], goal: 'lpv', media: { file: PEAKPIC }, ...x });
  ok((await call('viewer', 'adsave', form({ send: true })))._status === 403, 'a viewer can\'t make an ad');
  ok((await call('check', 'adsave', form({ send: true })))._status === 403, 'Claude Check can\'t make an ad');
  ok(/link/i.test((await call('cammie', 'adsave', form({ link: 'http://x' }))).error || ''), 'a link without https is refused');
  ok(/between/.test((await call('cammie', 'adsave', form({ daily: 900 }))).error || ''), 'a $900 a day typo is refused');
  ok(/passed/.test((await call('cammie', 'adsave', form({ start: day(-2) }))).error || ''), 'a start date in the past is refused');
  ok(/10 to 50/.test((await call('cammie', 'adsave', form({ area: [{ key: '2421836', name: 'Boulder', radius: 80 }] }))).error || ''), 'a radius over 50 miles is refused');
  ok(!calls.some((c) => c.m === 'POST'), 'refused forms sent nothing to Meta');
  calls = [];
  const a1 = await call('cammie', 'adsave', form({ send: true })); const A1 = a1.ad;
  ok(a1.ok && A1.state === 'built' && A1.inMeta, 'Cammie\'s ad is made in Meta (' + (a1.error || A1.state) + ')');
  const posts = calls.filter((c) => c.m === 'POST');
  ok(posts.map((c) => c.path.split('/')[1]).join() === 'adimages,adcreatives,campaigns,adsets,ads', 'the steps in order: picture, creative, campaign, ad set, ad (' + posts.map((c) => c.path).join(' ') + ')');
  const camp = posts.find((c) => /campaigns$/.test(c.path)).q, aset = posts.find((c) => /adsets$/.test(c.path)).q, adq = posts.find((c) => /\/ads$/.test(c.path)).q, cr = posts.find((c) => /adcreatives$/.test(c.path)).q;
  ok(camp.status === 'PAUSED' && aset.status === 'PAUSED', 'campaign and ad set are made PAUSED');
  ok(adq.status === 'PAUSED' && JSON.parse(adq.creative).creative_id, 'the ad itself is PAUSED too (Matthew 14 Dec: fully paused until he presses Start)');
  ok(!posts.some((c) => /^\d+$/.test(c.path)), 'nothing was switched on');
  ok(aset.daily_budget === '1000' && aset.optimization_goal === 'LANDING_PAGE_VIEWS' && /23:59:00/.test(aset.end_time), 'ad set: $10 a day (1000 cents), landing page views, ends 23:59 on the end day');
  const tg = JSON.parse(aset.targeting);
  ok(tg.geo_locations.cities.length === 3 && tg.geo_locations.cities.every((c) => c.distance_unit === 'mile') && tg.geo_locations.cities.find((c) => c.key === '2423310').radius === 15 && !tg.geo_locations.regions && !tg.geo_locations.countries, 'area: the cities and miles only, no state or country');
  ok(tg.targeting_automation.advantage_audience === 0 && tg.age_min === 25 && tg.age_max === 65 && tg.flexible_spec[0].interests[0].name === 'Pickleball' && tg.publisher_platforms.join() === 'facebook,instagram', 'no Advantage audience; ages; Pickleball; Facebook and Instagram');
  const spec = JSON.parse(cr.object_story_spec);
  ok(spec.page_id === '299821419887153' && spec.instagram_user_id === '17841467525521988' && spec.link_data.call_to_action.type === 'SIGN_UP' && /utm_source=meta/.test(spec.link_data.link) && spec.link_data.name === 'Friday open play', 'creative: Peak\'s Page and Instagram, Sign up, the link with utm tags, the headline');
  { const cf = JSON.parse(cr.degrees_of_freedom_spec).creative_features_spec; ok(!('standard_enhancements' in cf) && Object.keys(cf).length >= 80 && Object.values(cf).every(x => x.enroll_status === 'OPT_OUT') && cf.text_optimizations && cf.video_filtering, 'Meta\'s AI changes are opted out one by one (no standard_enhancements, which Meta refuses)'); }
  ok(A1.label === 'Paused (never started)' && A1.most === 10000 && A1.days === 10, 'it shows as paused, never started; at most $100 (10 days x $10)');
  ok(!JSON.stringify(a1).includes(TOKEN) && !readFileSync(join(SITE, INST.peak.data, 'events.log'), 'utf8').includes(TOKEN), 'the token is never sent to the page or written to the history');
  ok((await call('cammie', 'adsave', { id: A1.id, ...form() }))._status === 409, 'an ad already in Meta keeps its words and picture');

  /* ---- Start: only Matthew's own sign-in ---- */
  const conf = { daily: A1.daily, days: A1.days, most: A1.most };
  calls = [];
  for (const w of ['cammie', 'home', 'drafter', 'editor', 'check', 'other', 'viewer']) { const r = await call(w, 'adstart', { id: A1.id, confirm: conf }); ok(r._status === 403, 'Start refused for ' + w + ' (' + r._status + ')'); }
  { const r = await call('matthew', 'adstart', { id: A1.id, confirm: conf }, '', 'peak', { 'X-View-As': 'Cammie Test' }); ok(r._status === 409 && r.why === 'viewing', 'Start refused while Matthew looks through Cammie\'s eyes'); }
  for (const w of ['cammie', 'home', 'drafter']) ok((await call(w, 'adbudget', { id: A1.id, daily: 50, end: day(10) }))._status === 403 && (await call(w, 'adcap', { cap: 5000 }))._status === 403, w + ': budget and cap changes refused');
  ok(!calls.some((c) => c.m === 'POST'), 'none of the refusals reached Meta');
  /* J.A.R.V.I.S. / the command line: lib.php's own start refuses, whatever the caller */
  { const code = "define('PC',1); require getenv('PC_SITE').'/post-calendar-tools/lib.php'; $A=pcAdsRead(); $ad=$A['ads'][0]; echo json_encode(['start'=>pcAdStart($ad,$A,'Matthew Sharpe','go'),'budget'=>pcAdBudget($ad,$A,9900,$ad['end'],'Matthew Sharpe','')]);";
    const r = spawnSync('php', ['-r', code], { env: { ...env, PC_INSTANCE: 'peak' }, encoding: 'utf8' }); let j = {}; try { j = JSON.parse(r.stdout); } catch {}
    ok(/command line/.test(j.start || '') && /Matthew/.test(j.budget || ''), 'the command line (J.A.R.V.I.S.\'s tools, the runner) can\'t start or raise an ad, even named as Matthew: ' + r.stdout.slice(0, 200) + r.stderr.slice(0, 200)); }
  { const jv = spawnSync('php', [join(SITE, 'jv-tools', 'jv.php'), 'posts', 'act', 'x', 'adstart', A1.id], { env: { ...env, JV_SITE: SITE, PC_INSTANCE: 'peak' }, encoding: 'utf8' }); ok(jv.status !== 0 && !calls.some((c) => c.m === 'POST'), 'jv.php has no ad command (exit ' + jv.status + ')'); }
  ok((await call('matthew', 'adstart', { id: A1.id, confirm: { ...conf, most: 5000 } }))._status === 409, 'Start with numbers that differ from the confirm shown is refused');
  calls = [];
  const s1 = await call('matthew', 'adstart', { id: A1.id, confirm: conf, said: 'go ahead and launch it' });
  ok(s1.ok && s1.ad.state === 'active', 'Start allowed for Matthew (' + (s1.error || '') + ')');
  const ups = calls.filter((c) => c.m === 'POST' && /^\d+$/.test(c.path));
  ok(ups.some((c) => c.q.status === 'ACTIVE' && obj[c.path].kind === 'adsets') && ups.some((c) => c.q.status === 'ACTIVE' && obj[c.path].kind === 'campaigns'), 'Start switches the ad set and the campaign on');
  ok(ups.some((c) => c.q.status === 'ACTIVE' && obj[c.path].kind === 'ads'), 'Start also switches the ad itself on (it was paused until now)');
  ok(s1.ad.log.some((l) => /Started: \$10 a day, 10 days .* at most \$100/.test(l.what) && l.by === 'Matthew Sharpe' && l.said === 'go ahead and launch it'), 'the log has who, the amounts and his words');

  /* ---- pause by Cammie, un-pause refused for her ---- */
  calls = [];
  ok((await call('drafter', 'adpause', { id: A1.id }))._status === 403, 'a drafter can\'t pause');
  const p1 = await call('cammie', 'adpause', { id: A1.id }); ok(p1.ok && p1.ad.state === 'paused' && p1.ad.log.some((l) => l.by === 'Cammie Test' && /Paused/.test(l.what)), 'Cammie can pause (logged)');
  ok(calls.filter((c) => c.m === 'POST').every((c) => c.q.status === 'PAUSED'), 'pausing only ever sends PAUSED');
  calls = [];
  ok((await call('cammie', 'adstart', { id: A1.id, confirm: conf }))._status === 403 && (await call('home', 'adstart', { id: A1.id, confirm: conf }))._status === 403, 'Cammie can\'t start it again');
  ok(!calls.some((c) => c.q.status === 'ACTIVE'), 'nothing was switched back on');

  /* ---- the cap ---- */
  ok((await call('matthew', 'adstart', { id: A1.id, confirm: conf })).ok, 'Matthew starts it again');
  ok((await call('matthew', 'adcap', { cap: 300 })).ok, 'a cap can still be set on the server (no longer in the page)');
  const a2 = await call('cammie', 'adsave', form({ daily: 25, start: day(1), end: day(20), headline: 'Second ad', send: true })); ok(a2.ok && a2.ad.state === 'built', 'a second ad is made, paused');
  calls = [];
  const s2 = await call('matthew', 'adstart', { id: a2.ad.id, confirm: { daily: a2.ad.daily, days: a2.ad.days, most: a2.ad.most } });
  ok(s2._status === 409 && /monthly cap/.test(s2.error), 'Start refused over the $300 monthly cap: ' + (s2.error || '').slice(0, 160));
  ok(!calls.some((c) => c.m === 'POST'), 'the cap refusal sent nothing to Meta');
  ok((await call('matthew', 'adbudget', { id: A1.id, daily: 400, end: day(10) }))._status === 409, 'raising the running ad past the cap is refused too');
  ok((await call('matthew', 'adcap', { cap: 2000, said: 'raise it for January' })).ok, 'Matthew raises the cap');
  L = await call('cammie', 'ads'); ok(L.cap === 200000 && L.capSet && L.capBy === 'Matthew Sharpe', 'the new cap shows, with who set it');
  ok((await call('matthew', 'adstart', { id: a2.ad.id, confirm: { daily: a2.ad.daily, days: a2.ad.days, most: a2.ad.most } })).ok, 'under the new cap it starts');
  const b1 = await call('matthew', 'adbudget', { id: A1.id, daily: 15, end: day(12), said: 'a bit more' }); ok(b1.ok && b1.ad.daily === 1500 && b1.ad.log.some((l) => /Budget changed/.test(l.what)), 'Matthew changes the budget (logged)');

  /* ---- results: status and numbers from Meta ---- */
  obj[A1.meta.campaign].spent = true; obj[A1.meta.ad].review = true;
  writeFileSync(join(SITE, INST.peak.data, 'ads.json'), readFileSync(join(SITE, INST.peak.data, 'ads.json'), 'utf8').replace(/"synced": \d+/g, '"synced": 0'));   /* as if two minutes went by */
  L = await call('cammie', 'ads', undefined, '&sync=1'); let v = L.ads.find((x) => x.id === A1.id);
  ok(v.results && v.results.spend === 12.34 && v.results.reach === 2500 && v.results.impressions === 4000 && v.results.linkClicks === 60 && v.results.lpv === 41 && v.results.ctr === 2 && v.results.cpc === 0.154 && v.results.at > 0, 'insights shown: spend, reach, impressions, link clicks, landing page views, CTR, cost per click, as-of time');
  ok(v.label === 'In review (starts when Meta approves)', 'a running ad still in review says so: ' + v.label);
  obj[a2.ad.meta.ad].reject = true; writeFileSync(join(SITE, INST.peak.data, 'ads.json'), readFileSync(join(SITE, INST.peak.data, 'ads.json'), 'utf8').replace(/"synced": \d+/g, '"synced": 0'));
  L = await call('cammie', 'ads', undefined, '&sync=1'); v = L.ads.find((x) => x.id === a2.ad.id);
  ok(v.label === 'Rejected by Meta' && /promise results/.test(v.review.why), 'a rejected ad shows Meta\'s reason: ' + (v.review && v.review.why));
  ok((await call('matthew', 'adpause', { id: a2.ad.id })).ok, 'Matthew pauses the rejected one');
  ok(/rejected/.test((await call('matthew', 'adstart', { id: a2.ad.id, confirm: { daily: v.daily, days: v.days, most: v.most } })).error || ''), 'a rejected ad can\'t be started');
  calls = []; L = await call('matthew', 'ads', undefined, '&sync=1'); ok(!calls.length, 'the page reads Meta at most every 2 minutes');
  /* the runner reads the numbers hourly, GET only */
  writeFileSync(join(SITE, INST.peak.data, 'ads.json'), readFileSync(join(SITE, INST.peak.data, 'ads.json'), 'utf8').replace(/"synced": \d+/g, '"synced": 0'));
  calls = []; await new Promise((r) => spawn('php', [join(SITE, 'post-calendar-tools', 'runner.php')], { env: { ...env, PC_INSTANCE: 'peak' }, stdio: 'ignore' }).on('exit', r));   /* not spawnSync: the stand-in answers from this process */
  ok(calls.length >= 4 && calls.every((c) => c.m === 'GET'), 'the runner\'s pass reads the numbers with GETs only (' + calls.length + ' calls)');
  const ro = spawnSync('php', [join(SITE, 'post-calendar-tools', 'runner.php'), 'ads'], { env: { ...env, PC_INSTANCE: 'peak' }, encoding: 'utf8' });
  ok(/monthly cap \$2,000 \(set by Matthew Sharpe\)/.test(ro.stdout) && /spent \$12.34/.test(ro.stdout) && !ro.stdout.includes(TOKEN), 'runner.php ads lists them (no token)');

  /* ---- the Facebook / Instagram split (16 Dec 2026, Matthew: "i want them split between facebook and instagram") ---- */
  {
    const mainSet = A1.meta.adset, mainTg = () => JSON.parse(obj[mainSet].q.targeting);
    calls = [];
    const pr = await new Promise((r) => { let out = ''; const c = spawn('php', [join(SITE, 'post-calendar-tools', 'runner.php'), 'adsplit', A1.id, 'prepare'], { env: { ...env, PC_INSTANCE: 'peak' } }); c.stdout.on('data', (d) => out += d); c.on('exit', (code) => r({ code, out })); });
    ok(pr.code === 0 && /ready \(paused\)/.test(pr.out) && !pr.out.includes(TOKEN), 'runner.php adsplit prepare makes the Instagram half: ' + pr.out.trim());
    const sp = calls.filter((c) => c.m === 'POST');
    ok(sp.map((c) => c.path.split('/')[1]).join() === 'adcreatives,adsets,ads', 'prepare: creative, ad set, ad (' + sp.map((c) => c.path).join(' ') + ')');
    ok(!sp.some((c) => /^\d+$/.test(c.path)), 'prepare changed nothing that exists (the live ad set is untouched)');
    const igs = sp.find((c) => /adsets$/.test(c.path)).q, iga = sp.find((c) => /\/ads$/.test(c.path)).q, igc = sp.find((c) => /adcreatives$/.test(c.path)).q, itg = JSON.parse(igs.targeting);
    ok(igs.status === 'PAUSED' && iga.status === 'PAUSED', 'the Instagram ad set and ad are made PAUSED');
    ok(igs.daily_budget === '750' && igs.campaign_id === A1.meta.campaign && igs.optimization_goal === 'LANDING_PAGE_VIEWS' && igs.end_time === obj[mainSet].q.end_time && / · Instagram$/.test(igs.name), 'Instagram ad set: half of $15 ($7.50), same campaign, goal and end');
    ok(itg.publisher_platforms.join() === 'instagram' && itg.instagram_positions.join() === 'stream,story,reels' && !itg.facebook_positions && itg.targeting_automation.advantage_audience === 0 && itg.age_min === 25 && itg.geo_locations.cities.length === 3 && itg.flexible_spec[0].interests[0].name === 'Pickleball', 'Instagram ad set: Instagram only (feed, stories, reels), the same people and places');
    const ispec = JSON.parse(igc.object_story_spec);
    ok(/utm_source=instagram/.test(ispec.link_data.link) && !/utm_source=meta/.test(ispec.link_data.link) && /utm_medium=paid/.test(ispec.link_data.link) && ispec.link_data.name === 'Friday open play' && ispec.instagram_user_id === '17841467525521988', 'Instagram creative: same words and picture, utm_source=instagram');
    ok(JSON.parse(iga.creative).creative_id && mainTg().publisher_platforms.join() === 'facebook,instagram' && obj[mainSet].q.daily_budget === '1500', 'the live ad set still shows both platforms at $15');
    L = await call('matthew', 'ads'); let v = L.ads.find((x) => x.id === A1.id);
    ok(v.split && v.split.state === 'ready' && v.split.fb === 750 && v.split.ig === 750 && v.split.igAdset && !('was' in v.split), 'the page shows the split ready: $7.50 + $7.50');
    /* only Matthew's own sign-in starts it */
    calls = []; const sc = { fb: 750, ig: 750 };
    for (const w of ['cammie', 'home', 'drafter', 'editor', 'check', 'other', 'viewer']) ok((await call(w, 'adsplit', { id: A1.id, confirm: sc, learning: true }))._status === 403, 'Start split refused for ' + w);
    { const r = await call('matthew', 'adsplit', { id: A1.id, confirm: sc, learning: true }, '', 'peak', { 'X-View-As': 'Cammie Test' }); ok(r._status === 409 && r.why === 'viewing', 'Start split refused while looking through Cammie\'s eyes'); }
    { const code = "define('PC',1); require getenv('PC_SITE').'/post-calendar-tools/lib.php'; $A=pcAdsRead(); foreach($A['ads'] as $ad) if($ad['id']===$argv[1]) echo pcAdSplitStart($ad,'Matthew Sharpe','go');";
      const r = spawnSync('php', ['-r', code, A1.id], { env: { ...env, PC_INSTANCE: 'peak' }, encoding: 'utf8' }); ok(/command line/.test(r.stdout), 'the command line can\'t start the split: ' + r.stdout.slice(0, 120)); }
    ok((await call('matthew', 'adsplit', { id: A1.id, confirm: sc }))._status === 409, 'Start split needs the learning-restart box ticked');
    ok((await call('matthew', 'adsplit', { id: A1.id, confirm: { fb: 500, ig: 500 }, learning: true }))._status === 409, 'Start split with amounts that differ from the confirm is refused');
    ok(!calls.some((c) => c.m === 'POST'), 'none of the refusals reached Meta');
    /* Meta refuses the Instagram half: everything put back */
    failActive.add(v.split.igAdset); calls = [];
    const rb = await call('matthew', 'adsplit', { id: A1.id, confirm: sc, learning: true });
    ok(rb._status === 409 && /Instagram half/.test(rb.error) && /put back/.test(rb.error), 'a refusal is shown and rolled back: ' + (rb.error || '').slice(0, 140));
    ok(mainTg().publisher_platforms.join() === 'facebook,instagram' && obj[mainSet].q.daily_budget === '1500' && obj[v.split.igAd].status === 'PAUSED', 'after the refusal: the ad set has both platforms and $15 again, the Instagram ad paused');
    failActive.clear(); failIds.add(mainSet); calls = [];
    const rb2 = await call('matthew', 'adsplit', { id: A1.id, confirm: sc, learning: true });
    ok(rb2._status === 409 && /Facebook half/.test(rb2.error) && obj[v.split.igAd].status === 'PAUSED' && obj[v.split.igAdset].status === 'PAUSED', 'Meta refusing the Facebook half: the Instagram half never starts');
    failIds.clear();
    L = await call('matthew', 'ads'); ok(L.ads.find((x) => x.id === A1.id).split.state === 'ready', 'still ready after the refusals');
    /* Start split */
    calls = [];
    const ss = await call('matthew', 'adsplit', { id: A1.id, confirm: sc, learning: true, said: 'split it' });
    ok(ss.ok && ss.ad.split.state === 'on' && ss.ad.split.started.by === 'Matthew Sharpe', 'Start split allowed for Matthew (' + (ss.error || '') + ')');
    const mt = mainTg();
    ok(mt.publisher_platforms.join() === 'facebook' && mt.facebook_positions.join() === 'feed,story,facebook_reels' && !mt.instagram_positions && obj[mainSet].q.daily_budget === '750' && mt.geo_locations.cities.length === 3 && mt.age_min === 25, 'the ad set is now Facebook only at $7.50, same people and places');
    ok(obj[v.split.igAd].status === 'ACTIVE' && obj[v.split.igAdset].status === 'ACTIVE', 'the Instagram ad and ad set are on');
    ok(ss.ad.log.some((l) => /Split started: Facebook only \$7.50 a day, Instagram only \$7.50 a day \(\$15 in all/.test(l.what) && l.said === 'split it'), 'the log has the split, the amounts and his words');
    ok((await call('matthew', 'adsplit', { id: A1.id, confirm: sc, learning: true }))._status === 409, 'it can\'t be split twice');
    /* pause stops both halves; start again starts both */
    ok((await call('cammie', 'adpause', { id: A1.id })).ok && obj[v.split.igAdset].status === 'PAUSED' && obj[A1.meta.campaign].status === 'PAUSED', 'Pause stops the campaign and the Instagram half');
    ok((await call('matthew', 'adstart', { id: A1.id, confirm: { daily: 1500, days: v.days, most: v.most } })).ok && obj[v.split.igAdset].status === 'ACTIVE' && obj[mainSet].q.daily_budget === '750', 'Start again starts both halves; Facebook keeps its half');
    /* budget: halves */
    const bb = await call('matthew', 'adbudget', { id: A1.id, daily: 20, end: day(12) }); ok(bb.ok && obj[mainSet].q.daily_budget === '1000' && obj[v.split.igAdset].q.daily_budget === '1000' && /23:59/.test(obj[v.split.igAdset].q.end_time), 'a new budget is halved: $10 Facebook, $10 Instagram, same end');
    ok(/at least \$2/.test((await call('matthew', 'adbudget', { id: A1.id, daily: 1.5, end: day(12) })).error || ''), 'under $1 a half is refused');
    /* side by side */
    writeFileSync(join(SITE, INST.peak.data, 'ads.json'), readFileSync(join(SITE, INST.peak.data, 'ads.json'), 'utf8').replace(/"synced": \d+/g, '"synced": 0'));
    L = await call('cammie', 'ads', undefined, '&sync=1'); v = L.ads.find((x) => x.id === A1.id);
    ok(v.byPlace && v.byPlace.facebook.impressions === 3700 && v.byPlace.instagram.impressions === 300 && v.byPlace.facebook.clicks === 70 && v.byPlace.instagram.spend === 1.24 && v.byPlace.facebook.lpv === 36 && !v.byPlace.audience_network && v.byPlace.at > 0, 'Facebook and Instagram numbers side by side (impressions, clicks, spend)');
    ok(v.split.igStatus === 'ACTIVE', 'the Instagram half\'s status is read back');
  }
  /* ---- a refusal halfway is tried again from that step; never made twice ---- */
  failOn.adsets = 'Invalid parameter'; calls = [];
  const a3 = await call('drafter', 'adsave', form({ headline: 'Third', send: true }));
  ok(a3.ok && a3.ad.state === 'failed' && /ad set/.test(a3.ad.error) && !a3.ad.error.includes(TOKEN), 'Meta refusing the ad set: the ad shows it, token scrubbed');
  delete failOn.adsets; calls = [];
  const a3b = await call('drafter', 'adsend', { id: a3.ad.id }); ok(a3b.ok && a3b.ad.state === 'built', 'Try again finishes it');
  ok(calls.filter((c) => c.m === 'POST').map((c) => c.path.split('/')[1]).join() === 'adsets,ads', 'only the missing steps were sent');
  failOn.adcreatives = '(#3) Application does not have the capability to make this API call.';
  const a4 = await call('cammie', 'adsave', form({ headline: 'Fourth', send: true })); ok(/development mode|Live/.test(a4.ad.error || ''), 'the development-mode refusal carries the plain fix');
  delete failOn.adcreatives;
  /* a new ad from an upload; video waits for Meta to process it */
  const fd = new FormData(); fd.append('file', new Blob([png(900, 900)], { type: 'image/png' }), 'court.png');
  const up = await call('cammie', 'adupload', fd); ok(up.ok && up.media.kind === 'image' && /\.png$/.test(up.media.file), 'a photo uploaded for a new ad');
  const a5 = await call('cammie', 'adsave', form({ post: '', media: up.media, headline: 'Fifth' })); ok(a5.ok && a5.ad.state === 'draft' && !a5.ad.post, 'a new ad from scratch saved as a draft (not sent)');
  ok((await call('cammie', 'adremove', { id: a5.ad.id })).ok && !(await call('cammie', 'ads')).ads.some((x) => x.id === a5.ad.id), 'a draft can be removed');
  ok((await call('cammie', 'adremove', { id: A1.id }))._status === 409, 'a running ad can\'t be taken off the list');
  ok((await call('viewer', 'adpause', { id: A1.id }))._status === 403, 'a viewer can\'t pause');
  /* history */
  const ev = readFileSync(join(SITE, INST.peak.data, 'events.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.t === 'ad');
  ok(ev.some((e) => /refused: adstart/.test(e.what) && e.by === 'Cammie Test') && ev.some((e) => /Monthly cap/.test(e.what) && e.said === 'raise it for January'), 'the history keeps refusals and the cap change with his words');

  /* ---- J.A.R.V.I.S. memory (15 Dec 2026, shared/jv-chat/jv-history.php): the writer's own earlier chats, this calendar only; and while
     Matthew looks through Cammie's eyes the chat is refused, so nothing is ever recorded as hers and his history stays his own ---- */
  {
    const send = async (who, text, co = 'peak', hdr = {}) => call(who, 'jvsend', { text }, '', co, hdr);
    const hist = (id) => spawnSync('php', [join(SITE, 'jv-tools', 'jv.php'), 'posts', 'history', id], { env: { ...env, JV_SITE: SITE }, encoding: 'utf8' });
    const c1 = await send('cammie', 'MEMO-C1 the spring open play post for Friday');
    const c2 = await send('home', 'MEMO-C2 from the Peak home: move the ladder post to Monday');
    const va = await send('matthew', 'MEMO-VA typed while looking through her eyes', 'peak', { 'X-View-As': 'Cammie Test' });
    ok(c1.ok && c2.ok && va._status === 409, 'memory: Cammie writes twice (her account and her Peak home tile); the chat is refused while Matthew looks through her eyes');
    const m1 = await send('matthew', 'MEMO-M1 Matthew in Peak\'s calendar');
    jar['m-sixfold'] = null; await call('m-sixfold', 'signin', { code: CODES.matthew }, '', 'sixfold');
    const m2 = await send('m-sixfold', 'MEMO-M2 Matthew in Sixfold\'s calendar', 'sixfold');
    const c3 = await send('cammie', 'MEMO-C3 which post did we talk about?');
    const hc = hist(c3.ticket.id), hm = hist((await send('matthew', 'MEMO-M3 and mine?')).ticket.id);
    ok(hc.status === 0 && /^## Your earlier conversations with Cammie Test/m.test(hc.stdout) && hc.stdout.includes('MEMO-C1') && hc.stdout.includes('MEMO-C2'), 'memory: Cammie\'s new chat gets both of her earlier ones (account and home tile are one person)');
    ok(hc.stdout.indexOf('MEMO-C2') < hc.stdout.indexOf('MEMO-C1'), 'memory: newest first');
    ok(!/MEMO-(VA|M1|M2|M3)/.test(hc.stdout) && !hc.stdout.includes('MEMO-C3'), 'memory: none of Matthew\'s, nothing typed while looking through her eyes, not the conversation itself');
    ok(hm.stdout.includes('MEMO-M1') && !hm.stdout.includes('MEMO-M2') && !/MEMO-C\d/.test(hm.stdout) && /with Matthew\n/.test(hm.stdout), 'memory: Matthew gets his own in this calendar only: not Sixfold\'s, not Cammie\'s');
    ok(m1.ok && m2.ok, 'memory: (Matthew\'s messages were recorded)');
  }
} finally { php.kill(); graph.close(); }
console.log(`\n${pass} passed, ${fail} failed  (throwaway site: ${T})`);
process.exit(fail ? 1 : 0);
