#!/usr/bin/env node
/* The pictures in the desk how-to (desk-how-to-2026-12-09.md), taken from the desk itself (9 Dec 2026, Matthew: "With my peak desk how to can
   we update it with pictures from the app as we are going through steps to detail parts that need a little more explaining").

     node tools/howto-shots.mjs            take every picture into desk-how-to-shots/ (then rebuild the guide's .html and .pdf)
     node tools/howto-shots.mjs --serve    seed, sign in and keep the desk and Chrome running (to look around); Ctrl+C stops it

   The guide goes to sellers, so NOTHING real is on screen: this never reads desk-data-local. It makes its own data in a temp folder with
   invented companies, people, @example.com emails and 555 phone numbers, invented sellers (Jordan Ellis, Sam Ortiz) and Matthew as the
   admin, its own throwaway sign-in codes (never printed), and a stand-in for Microsoft on 127.0.0.1 so nothing is emailed. It runs the
   page and api from app/ on PHP's own server (DESK_DATA = the temp folder), as tests/desk-test.mjs does, and drives headless Chrome over
   the DevTools protocol. Each picture gets an orange box (and a number) over what the guide's words point at. The temp folder is deleted
   at the end. Needs php, google-chrome and sharp (the repo's node_modules). */
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdtempSync, cpSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (!process.env.TZ) process.env.TZ = 'America/Denver';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, '..', '..');
const sharp = createRequire(join(REPO, 'package.json'))('sharp');
const OUT = join(ROOT, 'howto', 'shots');
const SERVE = process.argv.includes('--serve');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayAt = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
/* a working day n working days from today (tours and follow-ups land on weekdays) */
const workDay = (n) => { const d = new Date(); let k = 0; while (k < n) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) k++; } return iso(d); };
const ago = (days, h = 10) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, 15, 0, 0); return Math.floor(d / 1000); };
const hid = (s) => crypto.createHash('sha1').update('howto|' + s).digest('hex').slice(0, 10);

/* ---------------- the invented data ---------------- */
const ADMIN = 'Matthew Sharpe', S1 = 'Jordan Ellis', S2 = 'Sam Ortiz';
/* [name, kind, contact name, role, miles] — every one made up; emails @example.com, phones 719-555-01xx */
const CO = [
  ['Kestrel Creek Dental', 'Dentist', 'Dana Whitfield', 'Practice manager', 2.1],
  ['Bluestem Auto Care', 'Auto repair', 'Marco Ruiz', 'Owner', 3.4],
  ['Pinyon Pass Physical Therapy', 'Physical therapy', 'Alicia Brandt', 'Clinic director', 1.2],
  ['Copper Hollow Coffee Co.', 'Coffee shop', 'Theo Langley', 'Owner', 0.8],
  ['Granite Arch Insurance Group', 'Insurance agency', 'Renee Okafor', 'Agency principal', 4.6],
  ['Tall Aspen Orthodontics', 'Orthodontist', 'Priya Natarajan', 'Office manager', 5.3],
  ['Mesa Lantern Realty', 'Real estate', 'Cole Harrington', 'Broker', 2.9],
  ['Juniper Step Pediatrics', 'Pediatrics', 'Hannah Vega', 'Practice administrator', 6.1],
  ['Foothill Forge Fitness', 'Gym', 'Derek Amsel', 'General manager', 1.7],
  ['Silver Sage Senior Living', 'Senior living', 'Margaret Coyle', 'Community relations', 7.4],
  ['Red Quarry Roofing', 'Roofing', 'Luis Ortega', 'Owner', 8.2],
  ['Windgate Credit Union', 'Credit union', 'Tamsin Reed', 'Marketing lead', 3.9],
  ['Lark & Ladder Home Services', 'Home services', 'Ben Castellano', 'Owner', 9.6],
  ['Ponderosa Paddle Supply', 'Sporting goods', 'Kira Lindqvist', 'Store manager', 2.4],
  ['Cobalt Ridge Chiropractic', 'Chiropractor', 'Dr. Evan Mott', 'Owner', 4.1],
  ['High Plains Veterinary Clinic', 'Veterinary', 'Grace Albright', 'Hospital manager', 11.3],
  ['Thornbury Family Law', 'Law firm', 'Nolan Pryce', 'Partner', 5.8],
  ['Saddleback Solar Co.', 'Solar installer', 'Ivy Marchetti', 'Sales manager', 12.7],
  ['Wildrye Bakery & Cafe', 'Bakery', 'Rosa Delgado', 'Owner', 1.5],
  ['Fernway Eye Care', 'Optometrist', 'Dr. Lena Hart', 'Owner', 3.2],
  ['Bristlecone Wealth Partners', 'Financial advisor', 'Owen Calloway', 'Advisor', 6.9],
  ['Harrow Lane Landscaping', 'Landscaping', 'Victor Sandoval', 'Owner', 10.4],
];
const slug = (n) => n.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '').slice(0, 18);
const LEADS = CO.map(([name, kind, who, pos, miles], i) => {
  const first = who.replace(/^Dr\. /, '').split(' ')[0].toLowerCase(), dom = slug(name) + '.example.com';
  const ph = '719-555-01' + String(10 + i).padStart(2, '0');
  return { id: hid(name), list: 'new', name, kind, score: 6 - (i % 4), rank: i + 1, why: kind + ' in the area; a local name that sponsors local events (made-up example).',
    route: 'Ask for ' + who + ', ' + pos.toLowerCase() + '.', phone: ph, site: 'https://' + dom, addr: (100 + i * 37) + ' Example Ave, Colorado Springs', miles,
    contacts: [{ name: who, pos, email: first + '@' + dom, phone: ph, pick: true }] };
});
const L = Object.fromEntries(LEADS.map((l) => [l.name.split(' ')[0].toLowerCase(), l]));   /* L.kestrel, L.bluestem, ... */
const PACKAGES = [{ k: 'court', name: 'Court sponsor', price: 12000, per: 'year', note: 'Peak’s published price' }, { k: 'title', name: 'Title sponsor', price: 24000, per: 'year', note: 'Peak’s published price' }];
const XORGS = [
  ['Front Range Home & Garden Show', 'Home shows', 'Spring home and garden show, one weekend', 'Celia Moran', 'Show director'],
  ['Pikes Region Wedding Fair', 'Bridal & family expos', 'Wedding fair, twice a year', 'Joel Abernathy', 'Organiser'],
  ['Colorado Craft Makers Market', 'Craft fairs', 'Holiday makers market, two days', 'Wren Paxton', 'Market manager'],
  ['Summit Health & Wellness Expo', 'Health expos', 'One-day wellness expo', 'Imani Brooks', 'Event lead'],
  ['Rocky Rail Model Train Show', 'Hobby shows', 'Model train show, one weekend', 'Gus Feldman', 'Club president'],
  ['Southern Colorado Job Fair', 'Job fairs', 'Quarterly hiring fair', 'Paula Grant', 'Coordinator'],
  ['High Country Pet Expo', 'Pet expos', 'Pet expo with adoption day', 'Rhea Collins', 'Founder'],
  ['Peakview Car Club Swap Meet', 'Car shows', 'Spring swap meet', 'Hal Benning', 'Secretary'],
].map(([name, cat, events, who, pos], i) => ({ id: 'x' + hid('x' + name).slice(1), pri: (i % 3) + 1, cat, name, events, venue: 'A local event centre', size: 'Not published', last: '2026', why: 'Made-up example for the guide.', site: 'https://' + slug(name) + '.example.com', route: '', srcs: [], checked: dayAt(-20), town: 'Colorado Springs',
  contacts: [{ name: who, pos, email: who.split(' ')[0].toLowerCase() + '@' + slug(name) + '.example.com', phone: '719-555-02' + String(10 + i).padStart(2, '0'), pick: true }] }));

/* ---------------- the temp desk ---------------- */
const LD = mkdtempSync(join(tmpdir(), 'howto-desk-'));
const cleanup = []; let php, chrome, gmock, closing = false;
const stop = () => { if (closing) return; closing = true; try { chrome && chrome.kill(); } catch {} try { php && php.kill(); } catch {} try { gmock && gmock.close(); } catch {} for (const d of [LD, ...cleanup]) { try { rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} } };
process.on('exit', stop); process.on('SIGINT', () => { stop(); process.exit(0); }); process.on('SIGTERM', () => { stop(); process.exit(0); });

writeFileSync(join(LD, 'seed.json'), JSON.stringify({ built: dayAt(-30), leads: LEADS, offer: [], better: [], packages: PACKAGES }));
writeFileSync(join(LD, 'peak-records.json'), JSON.stringify({ updated: dayAt(-30), source: 'made up', leads: [] }));
writeFileSync(join(LD, 'expo-seed.json'), JSON.stringify({ built: dayAt(-30), from: 'made up', orgs: XORGS, questions: [], venues: [], venueNote: '' }));
writeFileSync(join(LD, 'ads-team.json'), JSON.stringify({ on: true, by: 'howto', at: 1 }));
writeFileSync(join(LD, 'prop-makers.json'), JSON.stringify({ [S1.toLowerCase()]: true, [S2.toLowerCase()]: true }));
const WEB = join(LD, 'web'); mkdirSync(WEB); cpSync(join(ROOT, 'app/api'), join(WEB, 'api'), { recursive: true });
copyFileSync(join(ROOT, 'app/index.html'), join(WEB, 'index.html'));
for (const f of ['manifest.json', 'sw.js', 'icon-192.png', 'peak-logo.png']) copyFileSync(join(ROOT, 'app', f), join(WEB, f));
for (const d of ['home', 'qr', 'numbers', 'fonts', 'reviews', 'design', 'tours', 'contracts']) if (existsSync(join(ROOT, 'app', d))) cpSync(join(ROOT, 'app', d), join(WEB, d), { recursive: true });
copyFileSync(join(REPO, 'shared/jv-chat/jv-lib.php'), join(WEB, 'api/jv-lib.php')); copyFileSync(join(REPO, 'shared/jv-chat/jv-chat.js'), join(WEB, 'jv-chat.js'));

/* a stand-in for Microsoft: takes any send and keeps nothing */
gmock = http.createServer((req, res) => { let bd = ''; req.on('data', (d) => (bd += d)); req.on('end', () => {
  const j = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (/\/oauth2\/v2.0\/token$/.test(req.url)) return j(200, { access_token: 'AT-2', refresh_token: 'RT-2', expires_in: 3600 });
  if (/\/sendMail$/.test(req.url) || /\/send$/.test(req.url)) { res.writeHead(202); return res.end(); }
  if (/createReply/.test(req.url)) return j(201, { id: 'draft1', body: { contentType: 'html', content: '<html><body></body></html>' } });
  if (req.method === 'PATCH') return j(200, {});
  if (/calendar\/getSchedule/.test(req.url)) return j(200, { value: [] });
  if (/mailFolders\/inbox$/.test(req.url)) return j(200, { id: 'inbox' });
  j(200, { value: [] }); }); });
await new Promise((r) => gmock.listen(0, '127.0.0.1', r));
const MAILD = mkdtempSync(join(tmpdir(), 'howto-mail-')); cleanup.push(MAILD);
writeFileSync(join(MAILD, 'app.json'), JSON.stringify({ client_id: '11111111-2222-3333-4444-555555555555', tenant: '66666666-7777-8888-9999-000000000000', secret: 'stand-in' }));
const PORT = 8400 + Math.floor(Math.random() * 300), ORIGIN = `http://127.0.0.1:${PORT}`, API = ORIGIN + '/api/desk.php';
const env = { ...process.env, DESK_DATA: LD, DESK_CAL_DEFAULT: 'off', DESK_CAL_TTL: '0', PEAK_HANDOFF_KEY: join(LD, 'peak-handoff', 'handoff.key'),
  DESK_PEAK_MAIL_LIB: join(ROOT, 'mail/public/lib.php'), PEAK_MAIL_DATA: MAILD, PEAK_MAIL_MOCK: 'http://127.0.0.1:' + gmock.address().port,
  DESK_BOOK_BASE: ORIGIN + '/api/book.php', DESK_SIGN_BASE: ORIGIN + '/api/sign.php', DESK_AUTOPAY_BASE: ORIGIN + '/api/autopay.php', DESK_QR_BASE: 'https://qr.example.com/c/',
  DESK_UID_SINCE: '0', DESK_LOOKUP_NOKICK: '1', DESK_AUTOCLOSE_NOKICK: '1', DESK_PUSH_ALLOW_HTTP: '1', DESK_FAKE_WEB: join(LD, 'fakeweb.json'), DESK_JV_TOOL: join(LD, 'jvfake.php'), DESK_RV_TOOL: join(LD, 'rvfake.php'), PEAK_REVIEWS_DATA: join(LD, 'rvdata') };
/* Review replies: a stand-in for the server tool that answers list with three invented reviews (nothing reaches Google) */
mkdirSync(env.PEAK_REVIEWS_DATA, { recursive: true });
writeFileSync(env.DESK_RV_TOOL, '<?php $a = $argv[1] ?? ""; if ($a !== "list") { echo json_encode(["ok" => false, "error" => "stand-in"]), "\\n"; exit; } $d = fn($n) => date("Y-m-d", time() - $n * 86400); echo json_encode(["ok" => true, "items" => [["hid" => "a1b2c3d4e5f60718", "stars" => 2, "first" => "Jamie", "text" => "Courts were great but the front desk line was long on Saturday morning.", "draft" => "Thank you, Jamie. Saturday mornings are busy and we are adding a second person at the desk. We hope to see you back soon.", "draftBy" => "claude", "state" => "waiting", "date" => $d(1)], ["hid" => "b1b2c3d4e5f60718", "stars" => 5, "first" => "Robin", "text" => "Love the open play nights!", "draft" => "Thanks, Robin! See you at open play.", "draftBy" => "claude", "state" => "waiting", "date" => $d(2)], ["hid" => "c1b2c3d4e5f60718", "stars" => 4, "first" => "", "text" => "", "draft" => "Thank you for the stars!", "draftBy" => "claude", "state" => "waiting", "date" => $d(3)]], "log" => [], "counts" => ["waiting" => 3, "low" => 1, "perm" => false], "sync" => ["at" => time() - 3600]]), "\\n";');
writeFileSync(join(env.PEAK_REVIEWS_DATA, 'counts.json'), JSON.stringify({ waiting: 3, low: 1, perm: false }));
writeFileSync(env.DESK_FAKE_WEB, JSON.stringify({ pass: [], pages: {}, json: {} }));
writeFileSync(env.DESK_JV_TOOL, '<?php exit(0);');
execFileSync('php', ['-r', 'require getenv("LIB"); pmW("ms.json", ["email" => "partnerships@example.com", "name" => "Peak Partnerships", "status" => "ok", "tok" => pmSeal(["r" => "RT-1", "a" => "AT-1", "x" => time() + 3600]), "at" => time(), "refreshed" => time()]);'], { env: { ...env, LIB: env.DESK_PEAK_MAIL_LIB } });
const deskPhp = (args) => execFileSync('php', [join(WEB, 'api/desk.php'), ...args], { encoding: 'utf8', env });
/* the sign-in codes: made here, kept in memory only, never printed */
const CODE = {}; for (const [n, r] of [[ADMIN, 'admin'], [S1, 'seller'], [S2, 'seller']]) CODE[n] = deskPhp(['addaccount', n, r]).match(/(\d{6})/)[1];
const inject = (code, extra = {}) => execFileSync('php', ['-r', 'require getenv("STORE"); ' + code], { encoding: 'utf8', env: { ...env, STORE: join(WEB, 'api/desk-store.php'), ...extra } });

php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', WEB], { env, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { await fetch(ORIGIN + '/index.html'); break; } catch { await sleep(150); } }

function client() { let ck = ''; const f = async (action, body) => { const r = await fetch(`${API}?action=${action}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json', 'X-Desk': '1' } : {}), ...(ck ? { Cookie: ck } : {}) }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) ck = sc.split(';')[0]; const j = await r.json().catch(() => ({})); j._status = r.status; return j; }; return f; }
const must = (r, what) => { if (!r || r.error || (r._status && r._status >= 400)) throw new Error(what + ': ' + JSON.stringify(r).slice(0, 300)); return r; };
const A = client(), J = client(), S = client();
must(await A('signin', { code: CODE[ADMIN] }), 'admin sign-in'); must(await J('signin', { code: CODE[S1] }), 'seller sign-in'); must(await S('signin', { code: CODE[S2] }), 'seller 2 sign-in');

/* ---------------- the story on the desk ---------------- */
const sp = (id, x = {}) => ({ world: 'sponsor', id, ...x });
const touch = async (c, id, m, out, daysAgo, note = '', fu) => must(await c('touch', sp(id, { m, out, note, when: ago(daysAgo), ...(fu !== undefined ? { fu } : {}) })), 'touch');
must(await A('dealset', { terms: 'Peak Pickleball sponsorship terms (sample for the guide).\n1. Sponsor pays as scheduled.\n2. Peak shows the sponsor as agreed.' }), 'terms');
must(await A('tourmailset', { on: true }), 'tour confirmations on');
must(await A('cttplsave', { text: 'SPONSORSHIP AGREEMENT (sample for the guide)\n\nBetween Peak Pickleball and {sponsor.legal_name}.\n1. The sponsor pays as scheduled.\n2. Peak shows the sponsor as agreed.', src: 'paste' }), 'agreement');
/* Jordan's own work */
await touch(J, L.kestrel.id, 'call', 'noanswer', 6, '', '');
await touch(J, L.kestrel.id, 'call', 'noanswer', 3, 'Front desk said Dana is in on Thursdays.', '');
must(await J('next', sp(L.kestrel.id, { date: dayAt(0), what: 'Call Dana (in on Thursdays)' })), 'next');
await touch(J, L.bluestem.id, 'call', 'talked', 2, 'Marco likes the court sign idea; wants a price for 12 months.', '');
must(await J('next', sp(L.bluestem.id, { date: dayAt(-1), what: 'Send Marco the 12-month price' })), 'next');
await touch(J, L.pinyon.id, 'email', 'sent', 5, 'Sent the sponsor sheet.', '');
must(await J('next', sp(L.pinyon.id, { date: dayAt(0), what: 'Follow up on the sponsor sheet' })), 'next');
await touch(J, L.copper.id, 'voicemail', 'left', 1, 'Left a voicemail for Theo.');
await touch(J, L.granite.id, 'call', 'talked', 4, 'Renee wants to see the courts first.', '');
await touch(J, L.tall.id, 'text', 'sent', 2, 'Texted Priya the tour times.', '');
await touch(J, L.mesa.id, 'call', 'talked', 9, 'Cole is in; wants a court sign.', '');
await touch(J, L.juniper.id, 'call', 'talked', 8, 'Hannah asked for a proposal.', '');
await touch(J, L.foothill.id, 'call', 'talked', 12, 'Derek wants the title package.', '');
await touch(J, L.silver.id, 'call', 'noanswer', 10, '', ''); await touch(J, L.silver.id, 'call', 'noanswer', 7, '', ''); await touch(J, L.silver.id, 'call', 'noanswer', 4, '', '');
await touch(J, L.red.id, 'call', 'talked', 6, 'Luis says the budget is set in February.', '');
must(await J('stage', sp(L.red.id, { stage: 'notnow', back: dayAt(60), why: 'Budget is set in February' })), 'not now');
await touch(J, L.windgate.id, 'call', 'talked', 14, 'Tamsin said they are not doing sponsorships this year.', '');
must(await J('stage', sp(L.windgate.id, { stage: 'lost', why: 'No budget this year' })), 'lost');
/* Sam's */
await touch(S, L.lark.id, 'call', 'talked', 3, 'Ben is interested in a court sign.', '');
await touch(S, L.ponderosa.id, 'email', 'sent', 2, 'Sent the sponsor sheet.', '');
/* notes and the card to show (Bluestem) */
must(await J('note', sp(L.bluestem.id, { note: 'Marco coaches a youth league on weekends: mention the junior clinics.' })), 'note');
/* tours: Granite and Tall Aspen coming up (Jordan), Lark (Sam); Mesa toured already (past, put in the log as the desk would have) */
must(await J('tour', sp(L.granite.id, { lead: L.granite.id, date: workDay(1), time: '10:00', who: 'Renee Okafor', email: 'renee@' + slug(L.granite.name) + '.example.com', mins: 30, mail: true })), 'tour');
must(await J('tour', sp(L.tall.id, { lead: L.tall.id, date: workDay(2), time: '14:30', who: 'Priya Natarajan', email: 'priya@' + slug(L.tall.name) + '.example.com', mins: 30, mail: true })), 'tour');
must(await S('tour', sp(L.lark.id, { lead: L.lark.id, date: workDay(3), time: '11:00', who: 'Ben Castellano', email: 'ben@' + slug(L.lark.name) + '.example.com', mins: 45, mail: true })), 'tour');
inject('sync("sponsor"); commit("sponsor", [["t" => W("sponsor")["T"]["tour"], "tid" => "a1b2c3d4e5", "id" => getenv("ID"), "lead" => getenv("ID"), "date" => getenv("D"), "time" => "15:00", "who" => "Cole Harrington", "note" => "", "email" => "", "mins" => 30, "mail" => false, "by" => getenv("BY"), "at" => time() - 5 * 86400], rowStage("sponsor", getenv("ID"), "tour", getenv("BY"), time() - 5 * 86400)]);', { ID: L.mesa.id, D: dayAt(-2), BY: S1 });
must(await J('stage', sp(L.cobalt.id, { stage: 'tour' })), 'tour no date');
await touch(J, L.harrow.id, 'call', 'talked', 1, 'Victor wants a tour after the holidays; no day yet.', '');
must(await J('stage', sp(L.harrow.id, { stage: 'tour' })), 'tour no date');
/* Foothill: Jordan gave the tour two weeks ago, Matthew made the proposal (the Proposals page credits Jordan) */
inject('sync("sponsor"); $T = W("sponsor")["T"]; commit("sponsor", [["t" => $T["tour"], "tid" => "f1e2d3c4b5", "id" => getenv("ID"), "lead" => getenv("ID"), "date" => getenv("D"), "time" => "11:00", "who" => "Derek Amsel", "note" => "", "email" => "", "mins" => 30, "mail" => false, "by" => getenv("BY"), "at" => time() - 16 * 86400], ["t" => $T["tourout"], "tid" => "f1e2d3c4b5", "out" => "toured", "by" => getenv("BY"), "at" => time() - 12 * 86400]]);', { ID: L.foothill.id, D: dayAt(-12), BY: S1 });
/* proposals in each step (made by Jordan; Matthew made Foothill's) */
const mk = async (c, id, pk, months, plan, extra = {}) => must(await c('dealsave', { id, pk, ad: [], months, plan, start: workDay(10), ...extra }), 'dealsave').did;
const court = [{ k: 'court', qty: 1, price: 12000 }], title = [{ k: 'title', qty: 1, price: 24000 }];
const dJun = await mk(J, L.juniper.id, court, 12, 'monthly');                 /* Deposit link to send */
const dMesa = await mk(J, L.mesa.id, court, 12, 'monthly');                   /* Waiting on deposit */
const dPin = await mk(J, L.pinyon.id, court, 12, 'quarterly');                /* Welcome letter to send */
const dBlue = await mk(J, L.bluestem.id, court, 12, 'monthly');               /* Agreement to send */
const dFoot = await mk(A, L.foothill.id, title, 12, 'monthly');               /* Waiting on their signature */
const dCob = await mk(J, L.cobalt.id, court, 24, 'monthly');                  /* Invoice the rest */
const DL = JSON.parse(readFileSync(join(LD, 'deals/deals.json'), 'utf8'));
const first = (did) => { const v = DL.deals[did].versions.at(-1); return v.depositAmt || Math.round(v.totals.first / 2) || 500; };
/* Mesa: a deposit invoice out, not paid (as QuickBooks would leave it) */
DL.deals[dMesa].dpay = { inv: '1042', doc: '1042', amount: first(dMesa), at: ago(1), by: S1 }; [[dJun, 2], [dMesa, 3], [dPin, 6], [dBlue, 1], [dFoot, 9], [dCob, 13]].forEach(([d, n]) => { DL.deals[d].at = ago(n); DL.deals[d].versions.forEach((v) => { v.at = ago(n); }); });
writeFileSync(join(LD, 'deals/deals.json'), JSON.stringify(DL));
for (const d of [dPin, dBlue, dFoot, dCob]) must(await A('dealpaid', { did: d, amount: first(d) / 100, how: 'check', day: dayAt(-1) }), 'deposit');
for (const d of [dBlue, dFoot, dCob]) must(await A('ctdealpost', { did: d, what: 'welcome', outside: true }), 'welcome');
{ const P = join(LD, 'deals/contracts.json'), C = existsSync(P) ? JSON.parse(readFileSync(P, 'utf8')) : {}; C.c = C.c || [];
  const now = Math.floor(Date.now() / 1000);
  C.c.push({ cid: 'c' + hid('foot').slice(0, 9), did: dFoot, v: 1, id: L.foothill.id, company: L.foothill.name, tv: 1, by: ADMIN, at: now - 86400, exp: now + 29 * 86400, to: 'derek@' + slug(L.foothill.name) + '.example.com', fields: {}, state: 'sent', views: [], terms: '' });
  writeFileSync(P, JSON.stringify(C)); }
{ const sig = await sharp({ create: { width: 600, height: 160, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } }).composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="160"><path d="M30 110 C 90 20, 130 140, 190 80 S 290 40, 330 100 S 450 60, 560 90" stroke="#13294b" stroke-width="5" fill="none"/></svg>') }]).png().toBuffer();
  must(await J('dealsign', { did: dCob, v: 1, name: 'Evan Mott', title: 'Owner', email: 'evan@' + slug(L.cobalt.name) + '.example.com', agree: true, sig: 'data:image/png;base64,' + sig.toString('base64') }), 'sign'); }
/* the Inbox: three invented emails */
const MB = 'partnerships@peakpickleball.us';
const inbox = (m) => inject('echo deskInboxIn(json_decode(getenv("M"), true));', { M: JSON.stringify({ mb: MB, ...m }) });
inbox({ from: 'priya@' + slug(L.tall.name) + '.example.com', name: 'Priya Natarajan', subject: 'RE: A tour of Peak Pickleball', text: 'Hi,\n\nThanks for the text. Could we move the tour to 3 pm? Our last patient is at 2.\n\nPriya', at: ago(0, 9), mid: 'AAMkHowto1', imid: '<howto1@example.com>', w: 'sponsor', id: L.tall.id });
inbox({ from: 'theo@' + slug(L.copper.name) + '.example.com', name: 'Theo Langley', subject: 'Sponsoring a court', text: 'Got your voicemail. What does a court sign cost for a small shop like ours? Is there a 6-month option?\n\nTheo', at: ago(0, 8), mid: 'AAMkHowto2', imid: '<howto2@example.com>', w: 'sponsor', id: L.copper.id });
inbox({ from: 'events@harborview.example.com', name: 'Harborview Events', subject: 'Question about renting the courts', text: 'Hello, do you rent the whole floor for a company party in March? About 60 people.\n\nThanks', at: ago(1, 15), mid: 'AAMkHowto3', imid: '<howto3@example.com>' });
/* To contact: where some were seen advertising (Hot and Warm) */
for (const [k, type, d] of [['ponderosa', 'sponsor', -3], ['fernway', 'meta', -2], ['fernway', 'gazette', -20], ['wildrye', 'sponsor', -12], ['saddleback', 'google', -30], ['thornbury', 'meta', -40]])
  must(await A('adseen', { id: L[k].id, type, date: dayAt(d), note: 'Seen ' + (type === 'sponsor' ? 'on a youth league banner' : 'in an ad') + ' (example)' }), 'adseen');
/* Expo: a few worked */
const ex = (id, x = {}) => ({ world: 'expo', id, ...x });
must(await J('touch', ex(XORGS[0].id, { m: 'call', out: 'talked', note: 'Celia wants dates for April.', fu: '' })), 'expo touch');
must(await J('next', ex(XORGS[0].id, { date: workDay(2), what: 'Send Celia the April dates' })), 'expo next');
must(await J('touch', ex(XORGS[1].id, { m: 'email', out: 'sent', note: 'Sent the floor plan.', fu: '' })), 'expo touch');
must(await J('touch', ex(XORGS[2].id, { m: 'call', out: 'talked', note: 'Wren wants the whole floor for two days.', fu: '' })), 'expo touch');
must(await J('touch', ex(XORGS[5].id, { m: 'call', out: 'talked', note: 'Paula: no budget for a new venue this year.', fu: '' })), 'expo touch');
must(await J('stage', ex(XORGS[5].id, { stage: 'notnow', back: dayAt(90), why: 'Venue set for this year' })), 'expo not now');
must(await J('stage', ex(XORGS[2].id, { stage: 'quote', quote: { amount: 4800, what: 'Two-day market, whole floor' } })), 'expo quote');
/* 13 Dec 2026, the new close: Scott's full agreement and the approved short form loaded as the server would (sample text from contracts/),
   Close flow New, and one proposal on it (Granite Arch, made by Jordan) with Section 1 gone over, so the In person bubbles show a step done */
deskPhp(['cfload', 'full', join(ROOT, 'contracts', 'sponsorship-agreement-FULL-TEMPLATE-scott-2026-12-11.txt'), '--go', 'This needs to replace the final agreement that we currently use']);
deskPhp(['cfload', 'sf', join(ROOT, 'contracts', 'sponsorship-short-form-2026-12-13.txt'), '--go', 'the short form wording is approved']);
must(await A('ctset', { flow: 'new' }), 'close flow new');
const dGran = must(await J('dealsave', { id: L.granite.id, simple: { type: 'Insurance agency', amount: 850, tier: 2, perks: 'A table at the spring open house', notes: 'Logo files due within 30 days of signing.' }, excl: { on: false, cat: '' }, months: 24, plan: 'monthly', start: workDay(10) }), 'new-close proposal').did;
must(await J('cfstep', { did: dGran, what: 'over', do: 'tick', n: 1 }), 'section 1 gone over');
console.log('desk seeded at ' + ORIGIN + ' (temp data, invented)');

/* ---------------- Chrome ---------------- */
const CPORT = 9600 + Math.floor(Math.random() * 300), CDIR = mkdtempSync(join(tmpdir(), 'howto-cdp-')); cleanup.push(CDIR);
chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${CPORT}`, `--user-data-dir=${CDIR}`, 'about:blank'], { stdio: 'ignore' });
let tg; for (let i = 0; i < 60 && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${CPORT}/json/list`)).json()).find((y) => y.type === 'page'); } catch {} if (!tg) await sleep(200); }
const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let k = 0; const pend = new Map(), errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); if (m.id && pend.has(m.id)) { const q = pend.get(m.id); pend.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); } };
const send = (m, p = {}) => new Promise((res, rej) => { const i = ++k; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const js = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n' + e.slice(0, 200)); return r.result?.value; };
const waitFor = async (e, l, ms = 15000) => { for (let i = 0; i < ms; i += 150) { if (await js(e).catch(() => false)) return true; await sleep(150); } throw new Error('timeout: ' + l); };
const size = async (w, h, mob = false) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : +(process.env.HOWTO_DSF || 1.5), mobile: false }); await send('Emulation.setTouchEmulationEnabled', { enabled: mob }); await sleep(300); };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
await size(1280, 860);
const signIn = async (who) => {
  await send('Network.enable').catch(() => {}); await send('Network.clearBrowserCookies').catch(() => {});
  await send('Page.navigate', { url: ORIGIN + '/' }); await waitFor(`!!document.querySelector('.signin input')||!!document.querySelector('.shead')`, 'page');
  await js(`(()=>{localStorage.setItem('peakdesk.theme','light');localStorage.setItem('peakdesk.pushask','no');return 1})()`);
  if (await js(`!!document.querySelector('.shead')`)) { await js(`fetch('/api/desk.php?action=signout',{method:'POST',headers:{'X-Desk':'1','Content-Type':'application/json'},body:'{}'})`); await send('Page.reload'); await waitFor(`!!document.querySelector('.signin input')`, 'sign-in'); }
  await send('Page.reload'); await waitFor(`!!document.querySelector('.signin input')`, 'sign-in');
  await js(`(()=>{const i=document.querySelector('.signin input');i.value=${JSON.stringify(CODE[who])};document.querySelector('.signin').dispatchEvent(new Event('submit',{cancelable:true}));return 1})()`);
  await waitFor(`!!document.querySelector('.shead')`, 'signed in'); await sleep(800);
  await js(`(()=>{const n=document.querySelector('.wnew [data-act="note-seen"]');if(n)n.click();return 1})()`);
};

if (SERVE) {
  await signIn(S1);
  writeFileSync(join(tmpdir(), 'howto-serve.json'), JSON.stringify({ origin: ORIGIN, cdp: CPORT }));
  console.log('serving; Chrome DevTools on ' + CPORT + ' (signed in as ' + S1 + '); Ctrl+C stops');
  await new Promise(() => {});
}

/* ---------------- the pictures ---------------- */
/* page helpers: $q(sel, re) finds the first element matching sel whose text matches re; the marks are orange boxes with a number, drawn in
   the page over the elements (absolute, document coordinates), taken off before the next picture */
const HELP = `(()=>{window.$q=(s,re)=>[...document.querySelectorAll(s)].find(e=>!re||re.test(e.textContent))||null;
window.$mark=(L)=>{document.querySelectorAll('.howto-mk').forEach(e=>e.remove());const sx=0,sy=0,box=document.createElement('div');box.className='howto-mk';box.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:2147483645';document.body.appendChild(box);let miss=[];L.forEach((m,i)=>{const els=[].concat(m.el).filter(Boolean);if(!els.length){miss.push(m.n||i);return}
 let x1=1e9,y1=1e9,x2=-1e9,y2=-1e9;els.forEach(e=>{const r=e.children.length||!e.textContent.trim()||/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(e.tagName)?e.getBoundingClientRect():(()=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect()})();x1=Math.min(x1,r.left);y1=Math.min(y1,r.top);x2=Math.max(x2,r.right);y2=Math.max(y2,r.bottom)});
 const p=m.pad==null?4:m.pad,b=document.createElement('div');b.className='howto-mk';b.style.cssText='position:absolute;box-sizing:border-box;z-index:2147483646;pointer-events:none;border:3px solid #d6400c;border-radius:9px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:'+(x1+sx-p-3)+'px;top:'+(y1+sy-p-3)+'px;width:'+(x2-x1+2*p+6)+'px;height:'+(y2-y1+2*p+6)+'px';box.appendChild(b);
 if(m.n!=null){const c=document.createElement('div');c.className='howto-mk';c.textContent=m.n;const side=m.side||'tl';const cx=side.includes('r')?x2+sx+p-2:x1+sx-p-12,cy=side.includes('b')?y2+sy+p-12:y1+sy-p-14;
  c.style.cssText='position:absolute;z-index:2147483647;pointer-events:none;width:26px;height:26px;border-radius:50%;background:#d6400c;color:#fff;font:800 15px/26px Inter,Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;left:'+Math.min(sx+innerWidth-30,Math.max(sx+3,cx-2))+'px;top:'+Math.max(sy+3,cy)+'px';box.appendChild(c)}});return miss};
window.$rect=(L)=>{const els=[].concat(L).filter(Boolean);let x1=1e9,y1=1e9,x2=-1e9,y2=-1e9;els.forEach(e=>{const r=e.getBoundingClientRect();x1=Math.min(x1,r.left);y1=Math.min(y1,r.top);x2=Math.max(x2,r.right);y2=Math.max(y2,r.bottom)});return {x:x1+scrollX,y:y1+scrollY,w:x2-x1,h:y2-y1}};return 1})()`;
const help = () => js(HELP);
const tap = async (expr, wait = 700) => { const ok = await js(`(()=>{const e=${expr};if(!e)return false;e.scrollIntoView&&0;e.click();return true})()`); if (!ok) throw new Error('nothing to tap: ' + expr); await sleep(wait); };
const goHash = async (h) => { await js(`location.hash=${JSON.stringify(h)}`); await send('Page.reload'); await waitFor(`!!document.querySelector('#bar')&&!!document.querySelector('main').children.length`, 'reload ' + h); await sleep(900); await help(); };
const tab = (t) => tap(`document.querySelector('.tabs [data-tab="${t}"]')`, 900);
const openFold = async (scope, re) => { const st = await js(`(()=>{const h=[...document.querySelectorAll('${scope} .fold .fhead')].find(h=>${re}.test(h.textContent));if(!h)return 'none';if(h.closest('.fold').classList.contains('shut')){h.click();return 'opened'}return 'open'})()`); if (st === 'none') throw new Error('no fold ' + re); await sleep(500); };
/* marks: [{ el: '<js expr giving an element or array>', n }]; area: a js expr giving the element(s) to crop to; pad: px around */
const SHOTS = []; const made = [];
const shot = async (name, { marks = [], area, pad = 12, maxW = 1400 }) => {
  await help(); await js(`(()=>{const f=document.querySelector('#jvfab');if(f)f.style.visibility=${JSON.stringify(/^1[01]-/.test(name) ? '' : 'hidden')};return 1})()`); await sleep(300);
  await js('scrollTo(0,0)'); await sleep(150);
  const miss = await js(`$mark([${marks.map((m) => `{el:${m.el},n:${m.n == null ? 'null' : JSON.stringify(m.n)},pad:${m.pad == null ? 'null' : m.pad},side:${JSON.stringify(m.side || 'tl')}}`).join(',')}])`);
  if (miss.length) throw new Error(name + ': marks not found ' + miss.join(','));
  await js('scrollTo(0,0)'); let r = area ? await js(`$rect(${area})`) : null;
  /* the whole area must be inside the viewport (a capture beyond it lays fixed bars out again): grow the viewport when it is not */
  if (r && r.y + r.h + pad > await js('innerHeight')) { const m = await js('[innerWidth,devicePixelRatio,navigator.maxTouchPoints>0]'); await send('Emulation.setDeviceMetricsOverride', { width: m[0], height: Math.ceil(r.y + r.h + pad + 20), deviceScaleFactor: m[1], mobile: false }); await sleep(500); await help();
    await js(`$mark([${marks.map((m) => `{el:${m.el},n:${m.n == null ? 'null' : JSON.stringify(m.n)},pad:${m.pad == null ? 'null' : m.pad},side:${JSON.stringify(m.side || 'tl')}}`).join(',')}])`); r = await js(`$rect(${area})`); }
  const [vw, vh, dpr] = await js('[document.documentElement.clientWidth, innerHeight, devicePixelRatio]');
  if (!r) r = { x: 0, y: 0, w: vw, h: vh };
  const x0 = Math.max(0, r.x - pad), y0 = Math.max(0, r.y - pad), x1 = Math.min(vw, r.x + r.w + pad), y1 = Math.min(vh, r.y + r.h + pad);
  const png = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  const full = await sharp(png).metadata();
  const ext = { left: Math.round(x0 * dpr), top: Math.round(y0 * dpr), width: Math.min(full.width - Math.round(x0 * dpr), Math.round((x1 - x0) * dpr)), height: Math.min(full.height - Math.round(y0 * dpr), Math.round((y1 - y0) * dpr)) };
  let img = sharp(await sharp(png).extract(ext).toBuffer());
  await js(`document.querySelectorAll('.howto-mk').forEach(e=>e.remove())`);
  if (ext.width > maxW) img = img.resize({ width: maxW });
  const out = join(OUT, name); await img.png({ palette: true, quality: 90, compressionLevel: 9, effort: 8 }).toFile(out); made.push(name); console.log('  ' + name);
};
const def = (name, fn) => SHOTS.push([name, fn]);
const card = async (id, w = 'sponsor') => { await goHash('#card/' + w + '/' + id); await waitFor(`!!document.querySelector('.detail')&&document.querySelector('.detail').dataset.id===${JSON.stringify(id)}`, 'card ' + id); await sleep(400); await help(); };
const DESK = () => size(1280, 1500);   /* 1.5x pixels: sharp enough to print */

/* ---- section 2: the top bar, Your profile ---- */
def('02-top-bar.png', async () => {
  await DESK(); await goHash('#sponsor/today');
  await shot('02-top-bar.png', { area: `document.querySelector('#bar')`, pad: 24, marks: [
    { el: `document.querySelector('.world')`, n: 1, side: 'bl' }, { el: `document.querySelector('.tabs')`, n: 2, side: 'bl' },
    { el: `[document.querySelector('#propbtn'),$q('#bar button',/^Proposals$/)]`, n: 3, side: 'bl' }, { el: `document.querySelector('#whobtn')`, n: 4, side: 'bl' }] });
});
def('02-profile.png', async () => {
  await tap(`document.querySelector('#whobtn')`, 900);
  await shot('02-profile.png', { area: `[...document.querySelector('main').children]`, marks: [
    { el: `$q('main button',/My calendar/)`, n: 1, pad: 2 }, { el: `$q('main button',/My booking link/)`, n: 2, pad: 2 }, { el: `$q('main button',/^\\s*Look/)`, n: 3, pad: 2 }, { el: `$q('main button',/Training/)`, n: 4, pad: 2 }] });
});
/* ---- section 3: Home, To contact ---- */
def('03-home.png', async () => {
  await goHash('#sponsor/today');
  await shot('03-home.png', { area: `[document.querySelector('main h1, main h2'), document.querySelector('.kpis')]`, marks: [
    { el: `document.querySelector('.kpis').previousElementSibling`, n: 1, pad: 2 }, { el: `$q('.kpi',/FOLLOW-UPS DUE/i)`, n: 2, pad: 1 }, { el: `[...document.querySelectorAll('.kpi')].find(k=>/to contact/i.test(k.textContent)&&!/hot/i.test(k.textContent))`, n: 3, pad: 1 }, { el: `$q('.kpi',/THIS (MONTH|WEEK)/i)`, n: 4, pad: 1 }] });
});
def('03-to-contact.png', async () => {
  await tap(`document.querySelector('[data-blk="fresh"] .fhead')`, 900);
  await shot('03-to-contact.png', { area: `document.querySelector('[data-blk="fresh"]')`, marks: [
    { el: `document.querySelector('[data-blk="fresh"] .fhead')`, n: 1, pad: 0 },
    { el: `[...document.querySelectorAll('[data-blk="fresh"] button')].filter(b=>/^(All|Hot|Warm)\\s*\\d/.test(b.textContent.trim()))`, n: 2 },
    { el: `[document.querySelector('[data-blk="fresh"] input[type=search], [data-blk="fresh"] input')]`, n: 3 },
    { el: `[...document.querySelectorAll('[data-blk="fresh"] *')].filter(e=>/^Distance$/i.test(e.textContent.trim())&&!e.children.length).pop()`, n: 4, pad: 3 }, { el: `$q('[data-blk="fresh"] .tcrow, [data-blk="fresh"] [data-id]',/Wildrye/)`, n: 5, pad: 1 }] });
});
/* ---- section 4: Leads ---- */
def('04-leads.png', async () => {
  await goHash('#sponsor/leads'); await tap(`$q('.stile',/Proposal sent/)`, 900);
  await shot('04-leads.png', { area: `[...document.querySelector('main').querySelectorAll('h1,h2,.stile,.addbtn')].concat([...document.querySelectorAll('main [data-id]')].slice(-1))`, marks: [
    { el: `[...document.querySelectorAll('.stile')]`, n: 1, pad: 3 }, { el: `$q('.addbtn',/Add a company/)`, n: 2, pad: 2 }, { el: `$q('main [data-id]',/Bluestem/)`, n: 3, pad: 1 }] });
});
/* ---- section 5: a card ---- */
def('05-card-log.png', async () => {
  await card(L.bluestem.id);
  await shot('05-card-log.png', { area: `[document.querySelector('.detail h2, .detail h1, .detail .dhead')||document.querySelector('.detail'), document.querySelector('.detail .touchp')]`, marks: [
    { el: `document.querySelector('.detail .touchp').previousElementSibling&&[...document.querySelectorAll('.detail a, .detail button')].filter(b=>/^(Call|Text|Email)/.test(b.textContent.trim())).slice(0,3)`, n: 1 },
    { el: `document.querySelector('.detail .touchp textarea, .detail .touchp input')`, n: 2 },
    { el: `[...document.querySelectorAll('.detail .touchp button')].filter(b=>/^(None|Tomorrow|In 3 days|Next week|Pick a day)$/.test(b.textContent.trim()))`, n: 3 },
    { el: `[...document.querySelectorAll('.detail .touchp button')].filter(b=>/^(No answer|Left voicemail|Talked|Emailed|Texted|More…|More\\.\\.\\.)$/.test(b.textContent.trim()))`, n: 4 }] });
});
def('05-card-tries.png', async () => {
  await card(L.silver.id);
  await shot('05-card-tries.png', { area: `document.querySelector('.detail .touchp')`, marks: [
    { el: `[$q('.detail button',/last text or email/i),$q('.detail button',/Not now \\(60/i)]`, n: 1 }, { el: `$q('.detail .touchp *',/Try 3 of 3|3 tries|tries in a row/i)`, n: null, pad: 2 }] });
});
def('05-card-followup.png', async () => {
  await card(L.bluestem.id); await openFold('.detail', /Next follow-up/i); await openFold('.detail', /^\s*Tour/i);
  await shot('05-card-followup.png', { area: `[...document.querySelectorAll('.detail .sec.fold')].filter(s=>/Next follow-up|^\\s*Tour/i.test(s.querySelector('.fhead').textContent))`, marks: [
    { el: `$q('.detail button',/Save follow-up/)`, n: 1 }, { el: `$q('.detail button',/Book a tour/)`, n: 2 }] });
});
/* ---- section 6: tours ---- */
def('06-tour-form.png', async () => {
  await card(L.copper.id); await openFold('.detail', /^\s*Tour/i);
  await js(`(()=>{const f=document.querySelector('.detail .tourf');if(f&&f.hidden)$q('.detail button',/^\\s*Book a tour/).click();return 1})()`); await sleep(500);
  await js(`(()=>{const f=document.querySelector('.detail .tourf');const set=(i,v)=>{i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))};set(f.querySelector('input[type=date]'),${JSON.stringify(workDay(2))});set(f.querySelector('input[type=time]'),'15:00');return 1})()`); await sleep(500);
  await shot('06-tour-form.png', { area: `document.querySelector('.detail .tourf').closest('.fold')`, marks: [
    { el: `[...document.querySelectorAll('.detail .tourf input[type=date], .detail .tourf input[type=time], .detail .tourf select')].slice(0,3)`, n: 1 },
    { el: `[...document.querySelectorAll('.detail .tourf select, .detail .tourf input')].filter(e=>e.type!=='date'&&e.type!=='time'&&e.type!=='checkbox'&&e.getBoundingClientRect().width>0).slice(1)`, n: 2 },
    { el: `$q('.detail .tourf label',/confirmation email/i)`, n: 3, pad: 3 }, { el: `$q('.detail .tourf button',/^\\s*Book the tour/)`, n: 4, pad: 3 }, { el: `$q('.detail .tourf button',/no date yet/i)`, n: 5, pad: 3 }] });
});
def('06-tours.png', async () => {
  await goHash('#sponsor/tours'); await openFold('main', /How did it go/);
  await shot('06-tours.png', { area: `[document.querySelector('main h1, main h2'), $q('main .fold',/How did it go/)]`, marks: [
    { el: `$q('main button',/Book a tour/)`, n: 1, pad: 2 }, { el: `$q('main .trow, main [data-tid]',/Granite/)||[...document.querySelectorAll('main *')].find(e=>/Granite|Mesa Lantern/.test(e.textContent)&&e.children.length<4&&e.getBoundingClientRect().height>0&&e.getBoundingClientRect().height<60)`, n: 2, pad: 2 },
    { el: `[...document.querySelectorAll('main button')].filter(b=>/They came|Did not show|Book again/.test(b.textContent))`, n: 3 }] });
});
/* 13 Dec 2026: a tapped tour opens the side panel: Make a proposal at the top, who is coming, the tiers, Mark toured */
def('06-tour-panel.png', async () => {
  await goHash('#sponsor/tours');
  await js(`(()=>{const i=document.querySelector('[data-wk="pick"]');if(i){i.value=${JSON.stringify(workDay(1))};i.dispatchEvent(new Event('change'))}return 1})()`); await sleep(700);
  await tap(`[...document.querySelectorAll('.trow[data-tid]')].find(e=>/Granite/.test(e.textContent)).querySelector('.trh')`, 1200); await waitFor(`!!document.querySelector('.tpanel')`, 'tour panel');
  await js(`(()=>{const p=document.querySelector('.tpanel');p.style.bottom='auto';p.style.maxHeight='none';p.style.overflow='visible';return 1})()`); await sleep(300);
  await shot('06-tour-panel.png', { area: `document.querySelector('.tpanel')`, pad: 6, marks: [
    { el: `document.querySelector('.tpanel [data-act="tpmaketop"]')`, n: 1, pad: 2 },
    { el: `[...document.querySelectorAll('.tpanel .tpsec')].find(s=>/coming/i.test(s.textContent))`, n: 2, pad: 2 },
    { el: `[...document.querySelectorAll('.tpanel .tpsec')].find(s=>/Tier 1/.test(s.textContent))`, n: 3, pad: 2 },
    { el: `[...document.querySelectorAll('.tpanel button')].filter(b=>/^(Add to my calendar|Move|Cancel the tour)$/.test(b.textContent.trim()))`, n: 4, pad: 2 }] });
});
/* ---- section 7: the Inbox ---- */
def('07-inbox.png', async () => {
  await goHash('#sponsor/inbox');
  await tap(`[...document.querySelectorAll('main *')].filter(e=>/Theo Langley/.test(e.textContent)&&e.children.length<6).pop()`, 1200);
  await shot('07-inbox.png', { area: `[...document.querySelector('main').children]`, marks: [
    { el: `$q('main button',/Compose/)`, n: 1, pad: 2 }, { el: `[...document.querySelectorAll('main button[title], main button[aria-label]')].find(b=>/Claim/i.test(b.title+b.getAttribute('aria-label')))`, n: 2, pad: 2 },
    { el: `[...document.querySelectorAll('main button')].filter(b=>/^(Reply)$/.test(b.textContent.trim())&&b.getBoundingClientRect().width>60).pop()`, n: 3, pad: 2 }, { el: `$q('main button',/Mark as answered/)`, n: 4, pad: 2 }] });
});
/* ---- section 8: proposals ---- */
def('08-new-proposal.png', async () => {
  await goHash('#sponsor/today'); await tap(`document.querySelector('#propbtn')`, 900);
  await shot('08-who.png', { area: `document.querySelector('.sheet')`, pad: 2, marks: [{ el: `document.querySelector('.sheet input')`, n: 1 }, { el: `$q('.sheet button',/New company/)`, n: 2 }] });
  await tap(`$q('.sheet button',/Tall Aspen/)`, 1000); await waitFor(`!!document.querySelector('.sheet.dsimp')`, 'the simplified form');
  await tap(`document.querySelector('.dsimp .dtier[data-tier="3"]')`, 400);
  await js(`(()=>{const s=document.querySelector('.dsimp'),set=(f,v)=>{const i=s.querySelector('[data-f="'+f+'"]');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))};set('type','Orthodontist');set('amount','1500');set('excat','Orthodontics');set('perks','Logo on the spring league shirts');set('notes','Banner goes up within 30 days of signing.');return 1})()`); await sleep(500);
  await shot('08-new-proposal.png', { area: `document.querySelector('.sheet')`, pad: 2, marks: [
    { el: `[...document.querySelectorAll('.dsimp .dtier')]`, n: 1 }, { el: `[document.querySelector('.dsimp [data-f="type"]'),document.querySelector('.dsimp [data-f="amount"]'),document.querySelector('.dsimp .dchips [data-term="24"]')]`, n: 2 },
    { el: `[...document.querySelectorAll('.dsimp [data-excl], .dsimp [data-f="excat"]')]`, n: 3 }, { el: `[document.querySelector('.dsimp [data-f="perks"]'),document.querySelector('.dsimp [data-f="notes"]')]`, n: 4 },
    { el: `[$q('.sheet button',/Save for later/),$q('.sheet button',/Next: deposit, explain, sign/)]`, n: 5 }] });
  await tap(`document.querySelector('.sheet .close')`, 400).catch(() => {});
});
def('08-in-person.png', async () => {
  await card(L.granite.id); await tap(`document.querySelector('.detail .dlt')`, 900); await waitFor(`!!document.querySelector('.detail .ipbox')`, 'in person');
  await shot('08-in-person.png', { area: `document.querySelector('.detail .ipbox')`, pad: 8, marks: [
    { el: `document.querySelector('.detail .ipb[data-ip="dep"]')`, n: 1, pad: 1 }, { el: `document.querySelector('.detail .ipb[data-ip="over"]')`, n: 2, pad: 1 },
    { el: `document.querySelector('.detail .ipb[data-ip="sf"]')`, n: 3, pad: 1 }, { el: `document.querySelector('.detail .ipb[data-ip="sf"] [data-act="ipskip"]')`, n: 4, pad: 2, side: 'tr' }] });
});
def('08-go-over.png', async () => {
  await card(L.granite.id); await tap(`document.querySelector('.detail .dlt')`, 900); await tap(`document.querySelector('.detail [data-act="ipover"]')`, 1500);
  await waitFor(`document.querySelectorAll('.cfover .cftick').length===3`, 'go over');
  await js(`(()=>{const t=document.querySelector('.cfover [data-tick="2"]').closest('.cftick');t.scrollIntoView({block:'center'});return 1})()`); await sleep(300);
  await shot('08-go-over.png', { maxW: 1400, area: `document.querySelector('.cfover [data-tick="2"]').closest('.cftick')`, pad: 150, marks: [
    { el: `document.querySelector('.cfover [data-tick="2"]').closest('.cftick')`, n: 1, pad: 2 }] });
  await tap(`document.querySelector('.cfover [data-act="overback"]')`, 800).catch(() => {});
});
def('08-make-proposal.png', async () => {
  must(await A('ctset', { flow: 'classic' }), 'classic for the builder picture');
  await goHash('#sponsor/today'); await tap(`document.querySelector('#propbtn')`, 900);
  await tap(`$q('.sheet button',/Copper Hollow/)`, 1000);
  await tap(`$q('.sheet button',/Court sponsor/)`, 500); await tap(`$q('.sheet button',/Starter pack/)`, 800);
  await shot('08-make-proposal.png', { area: `document.querySelector('.sheet')`, pad: 2, marks: [
    { el: `[$q('.sheet button',/Court sponsor/),$q('.sheet button',/Title sponsor/)]`, n: 1 }, { el: `[$q('.sheet button',/^\\s*2×/),$q('.sheet button',/Change price/)]`, n: 2, pad: 2 },
    { el: `$q('.sheet h2, .sheet h3, .sheet .bh',/^\\s*Extras/)`, n: 3, pad: 2 }, { el: `[$q('.sheet button',/^\\s*12 months/),$q('.sheet button',/Quarterly/)]`, n: 4 },
    { el: `[$q('.sheet button',/Save for later/),$q('.sheet button',/Show the sponsor/)]`, n: 5 }] });
  await tap(`document.querySelector('.sheet .close')`, 400).catch(() => {});
  must(await A('ctset', { flow: 'new' }), 'back to the new close');
});
def('08-close-steps.png', async () => {
  await card(L.pinyon.id); await tap(`document.querySelector('.detail .dlt')`, 900);
  await shot('08-close-steps.png', { area: `document.querySelector('.detail .dline').lastElementChild`, pad: 1, marks: [
    { el: `[...document.querySelectorAll('.detail .dline [class*=cstep], .detail .dline li')].filter(e=>/Take the deposit/.test(e.textContent)).pop()`, n: 1, pad: 1 },
    { el: `[...document.querySelectorAll('.detail .dline [class*=cstep], .detail .dline li')].filter(e=>/Send the welcome/.test(e.textContent)).pop()`, n: 2, pad: 1 },
    { el: `[...document.querySelectorAll('.detail .dline [class*=cstep], .detail .dline li')].filter(e=>/agreement to sign/.test(e.textContent)).pop()`, n: 3, pad: 1 },
    { el: `[...document.querySelectorAll('.detail .dline [class*=cstep], .detail .dline li')].filter(e=>/Invoice the rest/.test(e.textContent)).pop()`, n: 4, pad: 1 }] });
});
def('08-proposals.png', async () => {
  await goHash('#sponsor/proposals');
  await shot('08-proposals.png', { area: `[...document.querySelector('main').children]`, marks: [
    { el: `document.querySelector('main h3.pstep')`, n: 1, pad: 3 }, { el: `$q('main .tag',/In person/)`, n: 2, pad: 3 }, { el: `[...document.querySelectorAll('main *')].filter(e=>!e.children.length&&/^[A-Z][a-z]{2} \\d+ · Jordan$/.test(e.textContent.trim())&&/Foothill/.test(e.parentElement.parentElement.textContent)).pop()`, n: 3, pad: 3 }] });
});
/* ---- section 9: Expo ---- */
def('09-expo.png', async () => {
  await goHash('#expo/leads'); await tap(`$q('.stile',/Contacted/)`, 900);
  await shot('09-expo.png', { area: `[document.querySelector('#bar'), ...document.querySelector('main').children]`, pad: 0, marks: [
    { el: `document.querySelector('.world')`, n: 1, side: 'bl' }, { el: `[...document.querySelectorAll('.stile')]`, n: 2, pad: 3 }] });
});
/* ---- section 10: the chat ---- */
def('10-chat.png', async () => {
  await goHash('#sponsor/today'); await size(1280, 860);
  await tap(`document.querySelector('#jvfab')`, 1200);
  await shot('10-chat.png', { area: `document.querySelector('.jvchat')`, marks: [
    { el: `[...document.querySelectorAll('.jvchat button')].filter(b=>/photo|camera|voice|mic|record/i.test((b.title||'')+(b.getAttribute('aria-label')||'')))`, n: 1, pad: 2 },
    { el: `document.querySelector('.jvchat textarea, .jvchat input[type=text]')`, n: 2, pad: 2 }] });
  await tap(`document.querySelector('#jvfab')`, 400).catch(() => {});
  await DESK();
});
/* ---- section 11: a phone ---- */
def('11-phone.png', async () => {
  await size(390, 844, true); await goHash('#sponsor/today');
  await shot('11-phone.png', { maxW: 780, marks: [
    { el: `document.querySelector('#propbtn')`, n: 1, pad: 2, side: 'bl' }, { el: `document.querySelector('#whobtn')`, n: 2, pad: 2, side: 'bl' },
    { el: `document.querySelector('.tabs')`, n: 3, pad: 0, side: 'tl' }, { el: `document.querySelector('#jvfab')`, n: 4, pad: 2 }] });
  await DESK();
});

/* ---- the admin guide (12 Dec 2026; 13 Dec: More and Peak numbers only), signed in as the admin ---- */
const page = async (path) => { await send('Page.navigate', { url: ORIGIN + path }); await sleep(2500); await help(); };
/* 13 Dec 2026: the home, review, QR and design pictures moved to their own guides (q*, r*, d* below); the admin guide keeps More and Peak numbers */
def('a4-numbers.png', async () => { await signIn(ADMIN); await DESK(); await page('/numbers/'); await shot('a4-numbers.png', { area: `[$q('h1',/Peak numbers/), ...[...document.querySelectorAll('.card, section')].filter(e=>/Sponsors/.test(e.textContent)&&e.getClientRects().length).slice(-1)]`, pad: 14 }); });
def('a6-more.png', async () => { await page('/'); await goHash('#sponsor/more'); await shot('a6-more.png', {}); });

/* ---- 13 Dec 2026: one guide per Peak app (Matthew: QR codes, Review replies and the Design studio each get their own), as the admin ---- */
const QRS = [['Front desk sign', 'Signs', 'https://peakpickleball.example.com/memberships'], ['Court 4 banner', 'Signs', 'https://peakpickleball.example.com/open-play'],
  ['Spring league flyer', 'Flyers', 'https://peakpickleball.example.com/leagues'], ['Lobby table tent', 'Flyers', 'https://peakpickleball.example.com/lessons']];
let asAdmin = false; const admin = async () => { if (asAdmin) return; asAdmin = true; await signIn(ADMIN); await DESK(); for (const [title, folder, url] of QRS) must(await A('qrnew', { title, folder, url }), 'qr ' + title); };
def('q1-list.png', async () => {
  await admin(); await page('/qr/'); await shot('q1-list.png', { area: `[document.querySelector('.top'), ...document.querySelector('#main').children]`, pad: 0, marks: [
    { el: `$q('button',/New code/)`, n: 1, pad: 2 }, { el: `[...document.querySelectorAll('#main input, #main select')].slice(0,3)`, n: 2, pad: 2 },
    { el: `[...document.querySelectorAll('#main button')].filter(b=>/^(All|Ours|Printed with QRCG|Needs our version|Paused|Removed)$/.test(b.textContent.trim()))`, n: 3, pad: 2 },
    { el: `[...document.querySelectorAll('#main *')].filter(e=>/^ *0 *total/.test(e.textContent)&&e.getClientRects().length).sort((x,y)=>x.textContent.length-y.textContent.length)[0]?.parentElement`, n: 4, pad: 2, side: 'tr' }] });
});
def('q2-new.png', async () => {
  await admin(); await page('/qr/'); await tap(`$q('button',/New code/)`, 1000);
  await js(`(()=>{const I=[...document.querySelectorAll('input')].filter(i=>i.getClientRects().length&&i.closest('[role=dialog],dialog,.modal,.sheet,.dlg')),set=(i,v)=>{i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))};if(I.length>=3){set(I[0],'Summer camp poster');set(I[1],'Flyers');set(I[2],'https://peakpickleball.example.com/camps')}return I.length})()`); await sleep(400);
  await shot('q2-new.png', { area: `[...document.querySelectorAll('body *')].filter(e=>/^New QR code/.test(e.textContent.trim())&&e.getClientRects().length&&e.getBoundingClientRect().width<700).sort((a,b)=>b.getBoundingClientRect().height-a.getBoundingClientRect().height)[0]`, pad: 10, marks: [
    { el: `$q('button',/Make the code/)`, n: 4, pad: 2 }] });
});
def('q3-one.png', async () => {
  await admin(); await page('/qr/'); await tap(`[...document.querySelectorAll('#main *')].filter(e=>/^Front desk sign$/.test(e.textContent.trim())&&e.getClientRects().length).pop()`, 1500);
  await shot('q3-one.png', { maxW: 1400, area: `[...document.querySelector('#main').children]`, pad: 8, marks: [
    { el: `[...document.querySelectorAll('#main button')].filter(b=>/^(Copy link|Edit|Pause|Remove)$/.test(b.textContent.trim()))`, n: 1, pad: 2 },
    { el: `$q('#main h2, #main h3',/^Scans$/)?.parentElement`, n: 2, pad: 2 },
    { el: `[...document.querySelectorAll('#main button')].filter(b=>/^Peak style/.test(b.textContent.trim()))`, n: 3, pad: 2 },
    { el: `[...document.querySelectorAll('#main button')].filter(b=>/^Download (PNG|SVG)$/.test(b.textContent.trim()))`, n: 4, pad: 2 }] });
});
def('q4-edit.png', async () => {
  await admin(); await page('/qr/'); await tap(`[...document.querySelectorAll('#main *')].filter(e=>/^Front desk sign$/.test(e.textContent.trim())&&e.getClientRects().length).pop()`, 1500);
  await tap(`[...document.querySelectorAll('#main button')].find(b=>b.textContent.trim()==='Edit')`, 900);
  await shot('q4-edit.png', { maxW: 1400, area: `[...document.querySelectorAll('body *')].filter(e=>/^Edit this code/.test(e.textContent.trim())&&e.getClientRects().length&&e.getBoundingClientRect().width<700).sort((a,b)=>b.getBoundingClientRect().height-a.getBoundingClientRect().height)[0]`, pad: 10, marks: [
    { el: `[...document.querySelectorAll('input')].filter(i=>i.getClientRects().length&&/^https?:/.test(i.value)).pop()`, n: 1, pad: 2 }, { el: `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save')`, n: 2, pad: 2 }] });
});
def('r1-list.png', async () => {
  await admin(); await page('/reviews/');
  await shot('r1-list.png', { area: `[document.querySelector('main h1, main h2'), [...document.querySelectorAll('main *')].filter(e=>/Jamie/.test(e.textContent)&&/Approve & post/.test(e.textContent)&&!/Robin/.test(e.textContent)).sort((x,y)=>x.textContent.length-y.textContent.length).pop()]`, pad: 10, marks: [
    { el: `[...document.querySelectorAll('main button')].filter(b=>/^(One at a time|5-star batch)/.test(b.textContent.trim()))`, n: 1, pad: 2 },
    { el: `document.querySelector('main textarea')`, n: 2, pad: 2 }, { el: `document.querySelector('main input[type=text], main input:not([type])')`, n: 3, pad: 2 },
    { el: `$q('main button',/Approve & post/)`, n: 4, pad: 2, side: 'bl' }, { el: `[$q('main button',/^Redraft$/),$q('main button',/^Skip$/)]`, n: 5, pad: 2, side: 'bl' }] });
});
def('r2-batch.png', async () => {
  await admin(); await page('/reviews/'); await tap(`[...document.querySelectorAll('main button')].find(b=>/^5-star batch/.test(b.textContent.trim()))`, 1200);
  await shot('r2-batch.png', { area: `[...document.querySelector('main').children].filter(e=>!/Posted replies/.test(e.textContent)||/Robin/.test(e.textContent))`, pad: 10, marks: [
    { el: `[...document.querySelectorAll('main button')].filter(b=>/^(Untick all|Tick all)$/.test(b.textContent.trim()))`, n: 1, pad: 2 },
    { el: `document.querySelector('main input[type=checkbox]')`, n: 2, pad: 3 }, { el: `$q('button',/Post [0-9]+ ticked/)`, n: 3, pad: 2 }] });
});
def('d1-create.png', async () => {
  await admin(); await page('/design/'); await tap(`[...document.querySelectorAll('#tpls button, #tpls > *')][0]`, 900).catch(() => {});
  await js(`(()=>{const set=(id,v)=>{const i=document.getElementById(id);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))};set('w-kicker','This Friday');set('w-head','Open play night');set('w-sub','7 to 10 pm, all levels welcome');return 1})()`); await sleep(800);
  await shot('d1-create.png', { maxW: 1400, marks: [
    { el: `document.querySelector('.chat, .jv, #chat')||$q('h3, b, strong',/^J\.A\.R\.V\.I\.S\.$/)?.closest('div')`, n: 1, pad: 2 },
    { el: `document.querySelector('#tpls').closest('.card')`, n: 2, pad: 1, side: 'tr' }, { el: `$q('.insp .card h3',/^Words/).closest('.card')`, n: 3, pad: 1, side: 'tr' },
    { el: `document.querySelector('#pcard')`, n: 4, pad: 1, side: 'tr' }, { el: `$q('.insp .card h3',/^Brand kit/).closest('.card')`, n: 5, pad: 1, side: 'tr' }] });
});
def('d2-export.png', async () => {
  await admin(); await page('/design/');
  await shot('d2-export.png', { area: `$q('.insp .card h3',/^Save and export/).closest('.card')`, pad: 10, marks: [
    { el: `[document.querySelector('#xfmt'), document.querySelector('#xfmt').parentElement.querySelector('button')]`, n: 1, pad: 2 }, { el: `document.querySelector('#save')`, n: 2, pad: 2 },
    { el: `document.querySelector('#toposts')`, n: 3, pad: 2 }] });
});
def('d3-library.png', async () => { await admin(); await page('/design/'); await tap(`[...document.querySelectorAll('button, a')].find(b=>b.textContent.trim()==='Library')`, 1500); await shot('d3-library.png', { maxW: 1400, area: `[...document.querySelectorAll('body *')].filter(e=>/Your designs/.test(e.textContent)&&/New folder/.test(e.textContent)&&e.getClientRects().length).sort((a,b)=>a.textContent.length-b.textContent.length)[0]`, pad: 10 }); });

/* ---------------- run ---------------- */
mkdirSync(OUT, { recursive: true });
await signIn(S1); await DESK();
let failed = 0;
for (const [name, fn] of SHOTS) {
  if (ONLY.length && !ONLY.some((o) => name.includes(o))) continue;
  try { if (!name.startsWith('11') && !/^[aqrd]\d/.test(name)) await DESK(); await fn(); } catch (e) { failed++; console.log('  FAILED ' + name + ': ' + e.message.split('\n')[0]); try { writeFileSync(join(tmpdir(), 'howto-fail-' + name), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); } catch {} }
}
if (errors.length) console.log('page errors: ' + errors.slice(0, 5).join(' | '));
console.log(made.length + ' pictures in howto/shots/' + (failed ? ', ' + failed + ' failed' : ''));
try { chrome.kill(); } catch {} await sleep(800); stop(); process.exit(failed ? 1 : 0);
