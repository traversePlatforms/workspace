// Outbox automations: the whole test, on a throwaway copy of the server's layout (29 Nov 2026). NOTHING SENDS: there is no sender in the
// build, the fake adapter is only switched on inside engine-test.php, and nothing here calls CourtReserve, Patch, AWS, Microsoft or Google.
//   node assistant/outbox/auto/tests/auto-test.mjs        (CHROME= the browser; OA_SHOTS=<folder> saves screenshots)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { mapToFacts, mapRoster, visitFacts, PATCH_KEYS, paidType, unpaidDues, rosterMembers } from '../connectors/courtreserve.mjs';
/* 2026-12-09: these cases are the old one-page Outbox with every company; one Emails app per company is tested in company-apps-test.mjs */
process.env.OUTBOX_INSTANCE = 'all';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..', '..', '..', '..');
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'oauto-')), PUB = path.join(R, 'public_html'), AUTO = path.join(PUB, 'outbox-092b0f', 'auto'), DATA = path.join(R, 'outbox-auto-data');
const PORT = 19100 + Math.floor(Math.random() * 500), BASE = 'http://127.0.0.1:' + PORT + '/outbox-092b0f/auto/';
let pass = 0, failN = 0; const ok = (c, w) => { if (c) pass++; else { failN++; console.log('FAIL:', w); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---- assemble, set up */
const as = spawnSync('node', [path.join(REPO, 'assistant', 'outbox', 'tools', 'assemble.mjs'), PUB]); ok(as.status === 0, 'assemble: ' + as.stderr);
ok(fs.existsSync(path.join(AUTO, 'api.php')) && fs.existsSync(path.join(AUTO, 'seed', 'peak.json.php')) && fs.existsSync(path.join(AUTO, 'app.js')), 'the automations folder goes up inside Outbox');
ok(!fs.readdirSync(AUTO, { recursive: true }).some(f => f.endsWith('.json')), 'no plain .json goes up (the host serves plain files itself): seeds and the library go as .json.php');
ok(spawnSync('php', [path.join(PUB, 'outbox-092b0f', 'cli.php'), 'setcode'], { input: 'OUTBOXTEST12' }).status === 0, 'Outbox sign-in code set');
const init = spawnSync('php', [path.join(AUTO, 'cli.php'), 'init']); ok(init.status === 0 && /demo set up/.test(init.stdout) && /peak set up/.test(init.stdout), 'init sets up the Demo club and Peak: ' + init.stdout);
ok((fs.statSync(DATA).mode & 0o777) === 0o700, 'the data folder is 0700');
const peakWs = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'workspace.json'), 'utf8'));
ok(peakWs.on === false && peakWs.connector.type === 'courtreserve' && peakWs.connector.schedule === 'off' && peakWs.sending.on === false, 'Peak: switched off, CourtReserve not scheduled, sending off');
ok(peakWs.brand.colors.button === '#23C5E2' && peakWs.brand.colors.buttonText === '#1F3D67' && peakWs.address.startsWith('1730 Briargate'), 'Peak: Cammie\'s colours (navy on cyan) and the postal address');
ok(fs.existsSync(path.join(DATA, 'ws', 'peak', 'assets', 'peak-logo-fit-black.png')), 'Peak: the brand kit\'s own logo file');
const pA = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations;
ok(pA.length === 39 && pA.every(a => a.state === 'Draft') && pA.every(a => a.steps.every(s => s.ch === 'sms' ? /^\[TEXT: waits for texting to be set up/.test(s.versions[0].blocks[0].v) : /DRAFT PLACEHOLDER/.test(JSON.stringify(s.versions[0])))), 'Peak (the Patch rebuild, 1 Dec; Matthew\'s decisions, the Patch export and the full replica, 2 Dec; Cammie\'s four journeys, 5 Dec): 39 automations, all Draft at set-up, emails marked DRAFT PLACEHOLDER, texts marked as waiting for texting');
{ const ids = pA.map(a => a.id), g = id => pA.find(a => a.id === id);
  ok(['birthday', 'google-review', 'welcome-starter', 'welcome-play', 'welcome-unlimited', 'welcome-senior-play', 'welcome-senior-unlimited', 'welcome-platinum', 'new-free-account', 'free-class-reminder', 'free-class-follow-up', 'win-back', 'welcome-flex', 'welcome-student', 'payment-failed'].every(x => ids.includes(x)), 'Peak: birthday, review, the eight plan welcomes (Flex and Student new), new account, free-class pair, the payment email, win-back');
  /* 2 Dec 2026, Matthew's decisions */
  const svc = pA.filter(a => a.purpose === 'service').map(a => a.id).sort().join();
  ok(svc === 'free-class-reminder,patch-02-not-connected,patch-08-qr-code,patch-09-test,patch-11-new-paid-welcome,patch-16-instructor-reminders,payment-failed,ppu-101-reminder,ppu-102-reminder,welcome-flex,welcome-platinum,welcome-play,welcome-senior-play,welcome-senior-unlimited,welcome-starter,welcome-student,welcome-unlimited' && pA.filter(a => a.purpose === 'promotional').length === 22, 'service: the class reminders (Intro, PPU 101/102), the plan welcomes and the payment email; everything else promotional (needs consent)');
  const fx = JSON.stringify(g('welcome-flex').steps[0].versions[0].blocks), sd = JSON.stringify(g('welcome-student').steps[0].versions[0].blocks);
  ok(g('welcome-flex').trigger.plan === 'flex' && /\$99\/month/.test(fx) && /15 days’ notice/.test(fx) && /No hourly court fees/i.test(fx) && g('welcome-flex').state === 'Draft', 'Flex welcome: $99 a month, no hourly court fees, 15 days\' notice (CourtReserve\'s plan text)');
  ok(g('welcome-student').trigger.plan === 'student' && /\$9\/month/.test(sd) && /\$6 per hour/.test(sd) && !/days’ notice/.test(sd), 'Student welcome: $9 a month, $6 an hour, no notice period invented');
  ok(g('payment-failed').trigger.type === 'payment_failed' && g('payment-failed').steps.length === 1 && /\(719\) 377-4725/.test(JSON.stringify(g('payment-failed').steps[0].versions[0].blocks)) && /CourtReserve/.test(JSON.stringify(g('payment-failed').steps[0].versions[0].blocks)), 'payment email: one short email, update the card in CourtReserve or at the front desk, Peak\'s phone');
  ok(g('birthday').audience.hasPlan === true && /non-member corporate/.test(g('birthday').audience.planNot) && /partner non-member/.test(g('birthday').audience.planNot) && /non-member family/.test(g('birthday').audience.planNot) && g('birthday-open-play').audience.planHas === 'non-member' && g('birthday-open-play').trigger.spread === true && g('birthday-open-play').once === 'year' && g('birthday-open-play').purpose === 'promotional'
    && /50% OFF Open Play for you \+ a friend/.test(g('birthday-open-play').steps[0].versions[0].subject) && PATCH_KEYS['67b8ce49eabe5bd40a375f5d|67cb6d583973b2eebd2160c1'] === 'birthday-open-play', 'birthday in Patch\'s two branches, split exactly as its filters (on the plan name): the gear email for any plan but the Non-Member ones, the Open Play + a friend email for a "Non-Member" plan (both need consent)');
  const bo = JSON.stringify(g('birthday-open-play').steps[0].versions[0].blocks), bm = JSON.stringify(g('birthday').steps[0].versions[0].blocks);
  ok(/you and a friend 50% OFF Open Play/.test(bo) && /front counter to redeem/.test(bo) && /valid for 1 month/.test(bo) && /50% OFF any full price Peak clothing item/.test(bm) && /Hotel Polaris/.test(bo) && /Hotel Polaris/.test(bm), 'birthday: Patch\'s real words in both branches (Open Play + a friend at the front counter, 1 month; 50% off gear), each ending with the Hotel Polaris block');
  ok(g('birthday').trigger.spread === true && ['welcome-starter', 'welcome-flex', 'welcome-student'].every(k => g(k).trigger.changes === true), 'birthdays still spread over the month; welcomes still on plan changes too');
  ok(g('birthday').trigger.spread === true && g('birthday').steps[0].when.hour === 11 && g('birthday').once === 'year' && /50% OFF/.test(g('birthday').steps[0].versions[0].subject), 'birthday: spread over the month (Matthew\'s choice), 11 am as Patch, once a year, Patch\'s subject');
  const two = w => w.hour === -1 && w.days === 0 && w.hours === 2;
  ok(g('google-review').trigger.nth === 3 && g('google-review').once === 'ever' && two(g('google-review').steps[0].when) && /google\.com\/maps/.test(JSON.stringify(g('google-review').steps[0].versions[0].blocks)) && g('google-review').steps[0].versions[0].pre === 'Leave us a review! ⭐⭐⭐⭐⭐', 'review: the 3rd check-in, 2 hours later, once ever, Peak\'s Google review page (as Patch)');
  ok(['welcome-starter', 'welcome-play', 'welcome-unlimited', 'welcome-platinum', 'welcome-senior-play', 'welcome-senior-unlimited', 'welcome-flex', 'welcome-student', 'new-free-account'].every(k => two(g(k).steps[0].when)), 'every plan welcome and "You\'re in!": 2 hours after the plan starts (as Patch)');
  ok(g('new-free-account').trigger.type === 'plan_start' && g('new-free-account').trigger.plan === 'drop in' && g('new-free-account').trigger.unpaid === true && g('new-free-account').trigger.newAccount === true && /\$12 per person per hour/.test(JSON.stringify(g('new-free-account').steps[0].versions[0].blocks)) && /Patch said "\$10 per person per hour"/.test(g('new-free-account').notes), '"You\'re in!" = Patch\'s Drop In welcome (a new account whose Drop In plan started that day), CourtReserve\'s $12, the conflict in its notes');
  const su = JSON.stringify(g('welcome-senior-unlimited').steps[0].versions[0].blocks), sp = JSON.stringify(g('welcome-senior-play').steps[0].versions[0].blocks), un = JSON.stringify(g('welcome-unlimited').steps[0].versions[0].blocks);
  ok(/\$129\/month/.test(su) && /8:00 AM – 2:00 PM/.test(su) && /\$12\/hour/.test(su) && /\$6\/hour rate during Senior Open Play/.test(sp) && /\$159\/month/.test(un) && /Guest Pass Policy/.test(un) && /Patch said "Just \$149\/month"/.test(g('welcome-unlimited').notes) && /confirm with Peak/i.test(g('welcome-senior-unlimited').notes), 'welcomes: Patch\'s words, CourtReserve\'s figure only where its plan text disagrees, each conflict in the notes');
  const st = JSON.stringify(g('welcome-starter').steps[0].versions[0].blocks), pl = JSON.stringify(g('welcome-play').steps[0].versions[0].blocks);
  ok(/\$7 per hour/.test(st) && !/\$6 per hour/.test(st) && /\$7 per hour/.test(pl) && /15 days’ notice/.test(pl) && !/30 days’ notice/.test(pl) && /Starter Community on Facebook/.test(pl) && /facebook\.com\/groups\/824012599966242/.test(pl), 'welcomes: $7 an hour, Play\'s 15 days\' notice (CourtReserve); Play keeps Patch\'s Starter Community link');
  ok(g('welcome-play').trigger.planNot === 'senior|family' && g('welcome-platinum').trigger.planNot === 'free|family' && g('welcome-starter').steps.length === 1, 'one welcome per plan, Senior, FREE and Family plans kept apart; one email each, as Patch had');
  ok(g('free-class-reminder').steps[0].when.rel === 'before' && g('free-class-reminder').steps[0].when.hour === 17 && g('free-class-follow-up').steps.length === 1 && g('free-class-follow-up').trigger.fromCheckin === true && two(g('free-class-follow-up').steps[0].when) && g('free-class-follow-up').exit.includes('paid_plan') && /\$7\/hour/.test(JSON.stringify(g('free-class-follow-up').steps[0].versions[0].blocks)), 'free class: 5 pm the day before; "Unlock your Starter" 2 hours after the check-in, stopping if they join, $7 an hour');
  ok(['ppu-101-reminder', 'ppu-102-reminder'].every(k => g(k).trigger.type === 'class_booked' && g(k).steps[0].when.hour === 17 && g(k).steps[0].when.rel === 'before' && g(k).purpose === 'service')
    && ['ppu-101-follow-up', 'ppu-102-follow-up'].every(k => g(k).trigger.type === 'class_attended' && g(k).trigger.fromCheckin && two(g(k).steps[0].when) && g(k).purpose === 'promotional')
    && ['ppu-101-reminder', 'ppu-101-follow-up', 'ppu-102-reminder', 'ppu-102-follow-up'].every(k => /never sent by Patch/.test(g(k).notes) && g(k).state === 'Draft')
    && g('ppu-101-follow-up').steps[0].versions[0].subject === 'Great work in 101 — here’s what’s next!', 'the PPU 101/102 journey Patch wrote but never wired: reminders at 5 pm the day before (service), follow-ups 2 hours after check-in (promotional), marked new');
  ok(g('win-back').trigger.type === 'dues_lapsed' && g('win-back').steps.map(x => x.when.days).join() === '36,46,60', 'win-back: 36, 46 and 60 days after the last dues');
  ok(!/drop in nudge|monthly nudge/i.test(JSON.stringify(pA.map(a => a.name))), 'not rebuilt: the monthly Drop In nudge');
  /* 2 Dec 2026, the full replica (Matthew: "should really just be a replica of Patch Retention and their flow chart and processes") */
  const pws = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'workspace.json'), 'utf8'));
  ok(pws.patchList.length === 16 && pws.patchList.map(x => x.no).join() === Array.from({ length: 16 }, (_, i) => String(i + 1).padStart(2, '0')).join() && pws.patchList[6].name === 'Non-Member Reengagement' && pws.patchList[4].name === 'Non-Member Pushing Convert to Member', 'Patch\'s list: the 16, in Patch\'s order and names');
  ok(pws.patchList.every(x => pA.some(a => a.origin && a.origin.src === 'patch' && a.origin.no === x.no)) && ['welcome-flex', 'welcome-student', 'payment-failed', 'ppu-101-reminder', 'ppu-101-follow-up', 'ppu-102-reminder', 'ppu-102-follow-up', 'win-back'].every(k => g(k).origin.src === 'ours') && pA.every(a => a.origin), 'every one of Patch\'s 16 has its automation(s); Flex, Student, the payment email, the PPU 101/102 four and our win-back are "Added by us"');
  { const f = g('patch-05-convert-to-member'); ok(f.trigger.type === 'monthly' && f.trigger.all === true && f.audience.planHas === '^non-member$' && f.steps.length === 2 && f.steps[0].ch === 'sms' && /farther your money goes!\n\nSign up for one of our memberships to save on court time and join our amazing community\./.test(f.steps[0].versions[0].blocks[1].v) && !/REST OF TEXT/.test(JSON.stringify(f)) && f.steps[1].versions[0].subject === 'Join Peak and Save on Pickleball Court Time' && /Ready to Elevate your Pickleball Game\?/.test(JSON.stringify(f.steps[1].versions[0].blocks)) && /Patch's 2025 copy; Peak to confirm/.test(JSON.stringify(f.steps[1].versions[0].blocks)) && /notifications@peakmail\.peakpickleball\.us/.test(f.notes) && f.state === 'Draft' && /notifications@peakmail/.test(JSON.stringify(pws.senderNotes)), '05 from Patch\'s screens: monthly, plan exactly "Non-Member", a text (ending still to copy) and an email at the same time; Patch\'s From recorded; Off'); }
  const r7 = g('patch-07-reengagement');
  ok(r7.trigger.type === 'inactive' && r7.steps.map(x => x.when.days + (x.ch === 'sms' ? 't' : 'e')).join() === '35e,39t,60e,64t,90e,94t' && r7.steps.every(x => x.when.hour === 10) && /10% OFF/.test(JSON.stringify(r7.steps[0].versions[0].blocks)) && /20% off/.test(JSON.stringify(r7.steps[5].versions[0].blocks)) && /Peak to confirm before use/.test(JSON.stringify(r7.steps[0].versions[0].blocks)) && /Peak to confirm before use/.test(r7.notes), '07: 35/60/90 days since the last visit at 10 am, email then a text 4 days later, 10/15/20% off, "Patch\'s offer; Peak to confirm"');
  const r10 = g('patch-10-at-risk-lost'); ok(r10.steps.length === 8 && r10.steps.filter(x => x.ch === 'sms').length === 4 && /RFM/.test(r10.notes) && /How ours differs/.test(r10.notes) && r10.audience.planHas === 'non-member', '10: At-Risk and Lost, a text and an email each time; the notes say how our recency rule differs from Patch\'s RFM segments');
  ok(g('patch-11-new-paid-welcome').state === 'Draft' && /Superseded by 04/.test(g('patch-11-new-paid-welcome').notes) && g('patch-11-new-paid-welcome').steps.filter(x => x.unwired).length === 2, '11: built, Off, superseded by 04; Patch\'s duplicate copy kept, not connected');
  const r12 = g('patch-12-expired-winback'); ok(r12.trigger.type === 'plan_ended' && r12.steps.map(x => x.when.days).join() === '7,7,17,17,31,31' && /FREE/.test(JSON.stringify(r12.steps[4].versions[0].blocks)) && r12.exit.includes('paid_plan'), '12: 7, 17 and 31 days after the plan ends, a text and an email each time; a free court on renewal at 31');
  ok(/"56 Days".*really 30/.test(g('patch-13-member-recapture').steps[0].label) && /-30D/.test(g('patch-13-member-recapture').notes) && g('patch-13-member-recapture').steps.map(x => x.when.days).join() === '30,30,37,37,65,65,69,69', '13: 30 and 65 days since the last check-in; the "56 Days" branch noted as really 30');
  ok(['patch-14-intro', 'patch-15-101-people', 'patch-08-qr-code', 'patch-09-test'].every(k => g(k).steps.every(x => x.ch === 'sms')) && g('patch-14-intro').steps[0].when.minutes === 20 && g('patch-09-test').steps[0].when.minutes === 45 && g('patch-08-qr-code').trigger.type === 'sms_in' && g('patch-08-qr-code').trigger.keyword === 'PEAK' && g('patch-16-instructor-reminders').steps.length === 0, '08, 09, 14, 15: text-only placeholders (20 and 45 minutes as Patch); 08 starts from an inbound "PEAK"; 16 empty');
  ok(['patch-01-not-connected', 'patch-02-not-connected', 'patch-03-not-connected'].every(k => g(k).steps.length && g(k).steps.every(x => x.unwired) && g(k).trigger.type === 'none') && g('patch-01-not-connected').steps.every(x => x.ch === 'sms') && g('patch-02-not-connected').steps.length === 4, 'Patch\'s unconnected blocks (birthday and review texts, the four PPU emails) kept, not connected');
  ok(!JSON.stringify(pA).includes('{{') && /\[LINK: JOIN NOW/.test(JSON.stringify(g('patch-06-new-non-members').steps)) && !/contact\.first_name|account\.display_name/.test(JSON.stringify(pA)), 'merge tokens mapped; Patch smartlinks are [LINK: …] placeholders'); }
ok(!fs.existsSync(path.join(DATA, 'ws', 'peak', 'people.json')), 'Peak: no member data kept');
for (const id of ['traverse', 'aeration365']) {
  const w = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', id, 'workspace.json'), 'utf8')), a = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', id, 'automations.json'), 'utf8')).automations;
  ok(w.on === false && w.connector.type === 'none' && w.sending.on === false && w.address === '333 W Hampden Ave, Suite 300, Englewood, CO 80110' && !fs.existsSync(path.join(DATA, 'ws', id, 'people.json')), id + ': off, no connector, sending off, 333 W Hampden address (29 Nov), no people');
  ok(a.length === 3 && a.every(x => x.state === 'Draft' && x.steps.every(st => /DRAFT PLACEHOLDER/.test(JSON.stringify(st.versions[0])))), id + ': three Draft automations, words marked DRAFT PLACEHOLDER');
  ok(fs.existsSync(path.join(DATA, 'ws', id, 'assets', w.brand.logo)), id + ': its own logo file');
}
ok(!fs.existsSync(path.join(DATA, 'ws', 'surge')), 'no Surge workspace');
{ const w = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'aeration365', 'workspace.json'), 'utf8'));
  ok(w.publicName === '365 Aeration & Seeding' && w.sending.fromName === '365 Aeration & Seeding' && /does not replace or touch/i.test(w.note), 'Sixfold 365: customers see 365 Aeration & Seeding; the note says the app\'s own emails are untouched'); }
{ const w = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'traverse', 'workspace.json'), 'utf8')); ok(w.brand.colors.heading === '#13294B' && w.brand.colors.button === '#D6400C' && /connector: later/.test(w.note), 'Traverse: navy and orange; "Traverse app connector: later"'); }
const ing = spawnSync('php', [path.join(AUTO, 'cli.php'), 'ingest', 'peak', 'courtreserve'], { input: '{"people":[]}' }); ok(ing.status === 3 && /off/.test(ing.stderr), 'ingest refuses a workspace that is off');
ok(spawnSync('php', [path.join(AUTO, 'cli.php'), 'seed', 'peak']).stdout.toString().includes('exists already'), 'seeding again leaves a workspace as it is');

/* ---- the app connectors (29 Nov, read only), on made-up copies of the Sixfold app's and Traverse's files, a fixed clock (17 Nov 2026, 3 pm MT) */
{
  const NOW = String(Math.floor(Date.UTC(2026, 10, 17, 22) / 1000)), at = (d, h, m = 0) => Math.floor(Date.UTC(2026, 10, d, h + 7, m) / 1000);
  const mk = (rel, s) => { const f = path.join(R, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
  const jl = rows => rows.map(r => JSON.stringify(r)).join('\n') + '\n';
  mk('sixfold-data/leads/leads.log', jl([
    { id: 'L1', src: 'a365web', name: 'Ann Example', email: 'ann@example.com', at: at(1, 9) }, { id: 'L2', src: 'door', name: 'Bob Example', email: 'bob@example.com', at: at(1, 9) },
    { id: 'L3', src: 'a365web', name: 'Cat Example', email: 'cat@example.com', at: at(1, 9) }, { id: 'L4', src: 'meta', name: 'Test Person', email: 'tp@example.com', at: at(1, 9) },
    { id: 'L5', src: 'a365web', name: 'Eve Example', email: 'eve@example.com', at: at(1, 9) }, { id: 'L6', src: 'a365web', name: 'Gone Example', email: 'gone@example.com', at: at(1, 9) }]));
  mk('sixfold-data/leads/leadst.log', jl([{ id: 'L1', contact: { email: 'ann.new@example.com' }, by: 'Jen', at: at(2, 9) }, { id: 'L6', undone: 1, at: at(2, 9) }]));
  mk('sixfold-data/rounds/jobs.log', jl([
    { id: 'J1', lead: 'L1', crew: 'Brad', date: '2026-11-15', price: 200, pay: { s: 'paid' }, by: 'Jen', at: at(10, 9) }, { id: 'J1', done: { o: 'done', at: at(15, 11) }, by: 'Brad', at: at(15, 11) },
    { id: 'J2', lead: 'L2', crew: 'Brad', date: '2026-11-15', price: 200, by: 'Jen', at: at(10, 9) }, { id: 'J2', done: { o: 'done', at: at(15, 12) }, by: 'Brad', at: at(15, 12) },
    { id: 'J3', lead: 'L3', crew: 'Brad', date: '2026-11-17', price: 200, by: 'Jen', at: at(10, 9) }, { id: 'J3', done: { o: 'done', at: at(17, 10) }, by: 'Brad', at: at(17, 10) },
    { id: 'J5', lead: 'L5', crew: 'Brad', date: '2026-11-15', price: 200, by: 'Jen', at: at(10, 9) }, { id: 'J5', done: { o: 'done', at: at(15, 13) }, funo: true, by: 'Jen', at: at(15, 13) },
    { id: 'J6', lead: 'L5', crew: 'Brad', date: '2026-11-20', price: 200, by: 'Jen', at: at(10, 9) }]));
  mk('sixfold-data/customers/customers.log', jl([{ id: 'C1', f: { name: 'Dee Example', email: 'dee@example.com' }, by: 'Jen', at: at(3, 9) }, { id: 'C2', f: { name: 'Ann Example', email: 'ann.new@example.com' }, by: 'Jen', at: at(3, 9) }]));
  mk('sixfold-data/rounds/newsletter-unsub.json', JSON.stringify({ 'cat@example.com': { at: at(5, 9) } }));
  mk('sixfold-data/rounds/followup.json', JSON.stringify({ on: true, at: at(1, 0), from: at(1, 0), past: true }));
  mk('sixfold-data/rounds/a365-mail.log', jl([{ at: at(17, 11), lead: 'L1', job: 'J1', what: 'followup', ok: true, stage: 'sent' }, { at: at(15, 11, 5), lead: 'L1', job: 'J1', what: 'aftercare', ok: true, stage: 'sent' }, { at: at(17, 11), lead: 'L9', job: 'J9', what: 'followup', ok: true, stage: 'sent' }]));
  mk('sixfold-data/rounds/newsletter-sent-n1.log', jl([{ id: 'x', ok: true, stage: 'sent', at: at(1, 9) }, { id: 'y', ok: true, stage: 'sent', at: at(1, 9, 1) }]));
  mk('traverse-shared/clients/registry.json', JSON.stringify({ c1a2b3c4d: { admin: 'Ray Roofer', email: 'ray@example.com', company: 'Ray Roofing', plan: 'crew', status: 'live', created: at(17, 9) } }));
  mk('traverse-c1a2b3c4d-data/rounds/billing.json', JSON.stringify({ status: 'trialing', trial_end: at(23, 10) }));
  mk('traverse-c1a2b3c4d-data/rounds/leads.log', '{"secret":"their own customer, never read"}\n');
  mk('traverse-shared/clients/clients.log', jl([{ what: 'mail', subject: 'Finish setting up your Traverse', ok: true, stage: 'sent', at: at(16, 10, 5) }, { what: 'mail', subject: 'Traverse: new sign-up', ok: true, at: at(16, 10, 5) }]));
  const md5 = d => spawnSync('bash', ['-c', 'cd "' + R + '" && find sixfold-data traverse-shared traverse-c1a2b3c4d-data -type f -exec md5sum {} + | sort']).stdout.toString();
  const before = md5();
  const cli = (...x) => spawnSync('php', [path.join(AUTO, 'cli.php'), ...x], { env: { ...process.env, HOME: R, OUTBOX_NOW: NOW } });
  ok(cli('connect', 'aeration365', 'sixfold-app').status === 0 && cli('connect', 'traverse', 'traverse-app').status === 0, 'connect: Sixfold 365 and Traverse to their app connectors');
  const pw = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'aeration365', 'workspace.json'), 'utf8'));
  ok(pw.on === true && pw.sending.on === false && pw.connector.type === 'sixfold-app', 'connected: the shadow runs, sending stays off');
  ok(JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'aeration365', 'automations.json'), 'utf8')).automations.every(a => a.state === 'Shadow'), 'connected: every automation in Shadow');
  const poll = cli('poll'); ok(poll.status === 0 && /aeration365: ok/.test(poll.stdout) && /traverse: ok/.test(poll.stdout), 'poll: ' + poll.stdout.toString().replace(/\n/g, ' | '));
  ok(md5() === before, 'the poll changed nothing in the app\'s or Traverse\'s files (read only)');
  const sf = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'aeration365', 'people.json'), 'utf8'));
  const sp = id => sf.people.find(p => p.id === id);
  ok(sp('sx-L1').email === 'ann.new@example.com' && sp('sx-L1').first_name === 'Ann' && !sp('sx-L6') && sp('sx-L3').unsubscribed && sp('sx-L4').tags.includes('test'), 'Sixfold facts: changed contact, undone lead dropped, newsletter unsubscribe, test names');
  ok(sp('sxc-C1') && !sf.people.some(p => p.id.startsWith('sxc-') && p.email === 'ann.new@example.com'), 'a customer with no lead is in once; one with the same address as a lead is not twice');
  ok(sp('sx-L5').jobs.length === 1 && sp('sx-L5').jobs[0].no.some(n => n.k === 'followup' && /Don't send/.test(n.why)), 'only Done jobs; the app\'s Don\'t send comes along');
  ok(sp('sx-L2').jobs[0].no.some(n => /not a 365 job/.test(n.why)), 'a job that is not a 365 job: no aftercare, no follow-up');
  ok(!JSON.stringify(sf).includes('Example"') && !JSON.stringify(sf).includes('phone'), 'only first names are kept');
  const sh = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'aeration365', 'shadow', '2026-11-17.json'), 'utf8'));
  const row = (a, p) => sh.rows.find(r => r.a === a && r.p === p);
  ok(row('two-day-follow-up', 'sx-L1')?.ok && sh.compare['two-day-follow-up'].both === 1 && sh.compare['two-day-follow-up'].onlyTheirs === 1, 'follow-up: would send to Ann, and the app sent hers too (matched by person); one only the app sent');
  ok(row('two-day-follow-up', 'sx-L5') && /Don't send/.test(row('two-day-follow-up', 'sx-L5').why), 'follow-up: the job with Don\'t send is left out, saying so');
  ok(row('two-day-follow-up', 'sx-L2') && /not a 365 job/.test(row('two-day-follow-up', 'sx-L2').why), 'follow-up: the non-365 job is left out, saying so');
  ok(row('aftercare', 'sx-L3') && /unsubscribed|suppression/.test(row('aftercare', 'sx-L3').why), 'aftercare: an unsubscribed customer is left out');
  const sh1 = cli('tick'); const n1 = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'aeration365', 'people.json'), 'utf8')).counts;
  ok(n1.some(c => c.key === 'newsletter' && c.day === '2026-11-01' && c.n === 2), 'the app\'s newsletter sends come along as counts by day');
  const tf = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'traverse', 'people.json'), 'utf8'));
  ok(tf.people.length === 1 && tf.people[0].email === 'ray@example.com' && tf.people[0].first_name === 'Ray' && tf.people[0].plan.paid === false, 'Traverse facts: the client company\'s admin, on a trial');
  ok(!JSON.stringify(tf).includes('their own customer'), 'Traverse: never a client\'s own data');
  ok(tf.counts.length === 1 && tf.counts[0].n === 1, 'Traverse: its sign-up emails to buyers, as counts (notes to Matthew left out)');
  const ts = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'traverse', 'shadow', '2026-11-17.json'), 'utf8'));
  ok(ts.rows.some(r => r.a === 'trial-onboarding' && r.p === 'tc-c1a2b3c4d'), 'Traverse: the trial onboarding works out its next email for the new client');
  /* Peak: an incremental connector, merged */
  ok(cli('connect', 'peak', 'courtreserve', 'every 10 minutes (the cloud computer)').status === 0, 'connect: Peak to CourtReserve');
  const ing = (o) => spawnSync('php', [path.join(AUTO, 'cli.php'), 'ingest', 'peak', 'courtreserve'], { input: JSON.stringify(o), env: { ...process.env, HOME: R, OUTBOX_NOW: NOW } });
  ok(ing({ people: [{ id: 'cr-1', email: 'pat@example.com', first_name: 'Pat', email_ok: true, checkins: ['2026-11-15T17:00:00', '2026-11-16T17:00:00'], checkins_before: 0 }], compare: [], suppress: [{ p: 'cr-9', why: 'bounced in Patch' }] }).status === 0, 'Peak: facts in');
  ok(ing({ people: [{ id: 'cr-1', email: '', first_name: '', email_ok: false, checkins: ['2026-11-17T09:00:00'] }] }).status === 0, 'Peak: a known person sent again without their details');
  const pf = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8')).people;
  ok(pf.length === 1 && pf[0].email === 'pat@example.com' && pf[0].email_ok === true && pf[0].checkins.length === 3, 'the merge keeps their email and consent and adds the new check-in');
  ok(JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'suppress.json'), 'utf8')).ids['cr-9'], 'Patch\'s bounces go on Peak\'s suppression list');
  /* 1 Dec 2026, the Patch rebuild: the daily roster, the do-not-contact import, the rebuild of a live workspace, the backfill (made-up data) */
  const roster = [
    { id: 'cr-101', email: 'ana@example.com', first_name: 'Ana', email_ok: true, plan: { name: 'Peak Drop In', paid: false }, last_visit: '2026-11-10T18:00:00', birth_month: 11,
      visits: 12, first_visit: '2026-09-01T10:00:00', second_visit: '2026-09-03T10:00:00', milestones: { 10: '2026-10-20T10:00:00' }, visit_log: ['2026-10-20T10:00:00', '2026-11-10T18:00:00'], ns_log: ['2026-10-20T10:00:00'], fees: [['2026-11-10', 24]], ppu: true },
    { id: 'cr-102', email: 'bo@example.com', first_name: 'Bo', email_ok: true, plan: { name: 'Peak Play', paid: true, start: '2026-01-01T10:00:00' }, last_visit: '2026-11-16T09:00:00' },
    { id: 'cr-103', email: 'cal@example.com', first_name: 'Cal', email_ok: true, plan: { name: 'Peak Drop In', paid: false }, last_dues: '2026-10-12T12:00:00', last_visit: '2026-08-01T10:00:00' },
    { id: 'cr-104', email: 'shared@example.com', first_name: 'Dee', email_ok: true, plan: { name: 'Peak Drop In', paid: false } },
    { id: 'cr-105', email: 'Shared@example.com', first_name: 'Eli', email_ok: true, plan: { name: 'Peak Drop In', paid: false } },
    { id: 'cr-106', email: 'fin@example.com', first_name: 'Fin', email_ok: true, tags: ['staff'], plan: { name: 'Employee', paid: false } }];
  ok(ing({ roster: true, people: roster, suppress: [{ p: 'cr-108', why: 'unsubscribed in CourtReserve' }] }).status === 0, 'Peak: the daily roster in');
  let pj = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8'));
  ok(pj.people.length === 7 && pj.people.find(x => x.id === 'cr-101').roster === true && pj.people.find(x => x.id === 'cr-1').checkins.length === 3 && pj.rosterAt > 0 && pj.people.find(x => x.id === 'cr-103').last_dues, 'the roster joins the poll\'s people (their check-ins kept), with the last visit and the last dues');
  ok(JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'suppress.json'), 'utf8')).ids['cr-108'], 'CourtReserve\'s own unsubscribes go on Peak\'s list from the roster');
  ok(ing({ roster: true, people: roster.filter(x => x.id !== 'cr-106') }).status === 0 && JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8')).people.find(x => x.id === 'cr-106').email_ok === false, 'someone the next roster leaves out loses their marketing consent here at once');
  ok(ing({ roster: true, people: roster }).status === 0, 'and the roster again');
  /* 5 Dec 2026 (Cammie's journeys): the roster's visit facts are kept whole, and replaced whole (no check-in in 75 days is an answer, not a gap) */
  { const a101 = () => JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8')).people.find(x => x.id === 'cr-101');
    let v = a101(); ok(v.visits === 12 && v.first_visit === '2026-09-01T10:00:00' && v.milestones['10'] === '2026-10-20T10:00:00' && v.visit_log.length === 2 && v.ns_log.length === 1 && v.fees[0][1] === 24 && v.ppu === true, 'the roster\'s visit facts are kept (visits, first and second, milestones, 75-day log, fees, free-class)');
    ok(!('visits' in JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8')).people.find(x => x.id === 'cr-102')), 'a person the roster sent no visit facts for keeps none (the poll never invents them)');
    ok(ing({ roster: true, people: roster.map(x => x.id === 'cr-101' ? { ...x, visits: 12, visit_log: [], ns_log: [], fees: [], ppu: false } : x) }).status === 0 && (v = a101()) && v.visit_log.length === 0 && v.fees.length === 0 && v.ppu === false, 'a later roster with an empty log replaces the old one');
    ok(ing({ roster: true, people: roster }).status === 0 && a101().visit_log.length === 2, 'and back'); }
  /* 2 Dec 2026: the poll brings a member whose paid plan is Suspended (not opted in to marketing email: the payment email is a service email) */
  ok(ing({ people: [{ id: 'cr-110', email: 'gil@example.com', first_name: 'Gil', email_ok: false, plan: { name: 'Peak Play', paid: false, start: '2026-03-01T10:00:00', status: 'Suspended', paid_type: true, due: '2026-11-06T00:00:00', unpaid: '2026-11-05T01:00:00' }, last_dues: '2026-10-12T12:00:00' }] }).status === 0
    && JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8')).people.find(x => x.id === 'cr-110').plan.status === 'Suspended', 'Peak: a suspended paid plan comes in with its status and missed payment date');
  /* 2 Dec 2026 (matched to Patch's export): a new Drop In account, an Intro class checked in to in the evening, PPU 101 checked in to, PPU 102 tomorrow (twice, from two polls); an older account moving to Drop In */
  const ppuB = { cat: 'Peak Pickleball University / Classes', name: 'Peak Pickleball University • 102 (Serves & Returns)', start: '2026-11-18T18:00:00', end: '2026-11-18T19:00:00', attended: null };
  ok(ing({ people: [{ id: 'cr-120', email: 'nia@example.com', first_name: 'Nia', email_ok: true, created: '2026-11-17T09:29:00', plan: { name: 'Peak Drop In', paid: false, start: '2026-11-17T09:30:00' }, bookings: [
      { cat: 'Learn to Play Pickleball', name: 'FREE • Learn to Play Pickleball (Peak Pickleball University)', start: '2026-11-16T19:00:00', end: '2026-11-16T20:00:00', attended: true, checkin: '2026-11-16T19:10:00' },
      { cat: 'Peak Pickleball University / Classes', name: 'Peak Pickleball University • 101 (Dinking/Dropping/Resetting)', start: '2026-11-17T10:00:00', end: '2026-11-17T11:00:00', attended: true, checkin: '2026-11-17T09:50:00' }, ppuB] },
    { id: 'cr-121', email: 'oz@example.com', first_name: 'Oz', email_ok: true, created: '2026-01-01T10:00:00', plan: { name: 'Peak Drop In', paid: false, start: '2026-11-17T08:00:00' } }] }).status === 0
    && ing({ people: [{ id: 'cr-120', email: 'nia@example.com', first_name: 'Nia', email_ok: true, bookings: [{ ...ppuB, name: '' }] }] }).status === 0
    && JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'people.json'), 'utf8')).people.find(x => x.id === 'cr-120').bookings.filter(b => b.start === '2026-11-18T18:00:00').length === 1, 'Peak: a class booking that comes in again is merged into one (its name kept)');
  const sup = (kind, csv) => spawnSync('php', [path.join(AUTO, 'cli.php'), 'supimport', 'peak', kind, 'Patch export 1 Dec 2026'], { input: csv, env: { ...process.env, HOME: R, OUTBOX_NOW: NOW } });
  const se = sup('email', 'email,reason,first_seen,last_seen,patch_contact_id\nbo@example.com,unsubscribed,2025-05-01,2025-05-02,p1\ngone@example.com,bounced,2025-06-01,2025-06-01,p2\n');
  ok(se.status === 0 && /2 read, 2 added/.test(se.stdout) && !/bo@|gone@/.test(se.stdout + se.stderr), 'supimport (email): counts only on the screen: ' + se.stdout.toString().trim());
  const ss = sup('sms', 'phone,reason,first_seen,last_seen,patch_contact_id\n+17195550123,replied STOP,2025-03-01,2025-03-01,p3\n');
  ok(ss.status === 0 && /1 added/.test(ss.stdout), 'supimport (sms): the do-not-text list kept for later');
  const sj = fs.readFileSync(path.join(DATA, 'ws', 'peak', 'suppress.json'), 'utf8'); ok(!/bo@example|5550123/.test(sj) && (fs.statSync(path.join(DATA, 'ws', 'peak', 'suppress.json')).mode & 0o777) === 0o600, 'the list holds fingerprints only, in a 0600 file');
  ok(!fs.readdirSync(path.join(DATA, 'ws', 'peak')).some(f => /csv|tmp/i.test(f)), 'no copy of the CSV is left anywhere in the data folder');
  /* rebuild a live workspace: an old automation the seed no longer has goes (a copy kept), an Approved one is left alone */
  const af = path.join(DATA, 'ws', 'peak', 'automations.json'), aj = JSON.parse(fs.readFileSync(af, 'utf8'));
  aj.automations.push({ ...aj.automations[0], id: 'new-member-welcome', name: 'Old welcome', state: 'Shadow' }); aj.automations.find(a => a.id === 'win-back').state = 'Approved'; fs.writeFileSync(af, JSON.stringify(aj));
  const rb = cli('rebuild', 'peak', 'peak'); const rj = JSON.parse(fs.readFileSync(af, 'utf8')).automations;
  ok(rb.status === 0 && /removed: new-member-welcome/.test(rb.stdout) && /kept: win-back \(Approved\)/.test(rb.stdout) && /rebuilt: .*birthday/.test(rb.stdout), 'rebuild: ' + rb.stdout.toString().trim().replace(/\n/g, ' | '));
  ok(rj.length === 39 && rj.filter(a => a.id !== 'win-back' && !a.id.startsWith('patch-')).every(a => a.state === 'Shadow') && rj.filter(a => a.id.startsWith('patch-')).length === 15 && rj.filter(a => a.id.startsWith('patch-')).every(a => a.state === 'Draft') && fs.readdirSync(path.join(DATA, 'ws', 'peak', 'removed')).some(f => f.startsWith('new-member-welcome-')), 'rebuild: 39 (Cammie\'s four added); the ones Peak was sending (01-04) and ours in Shadow, Patch\'s Off ones stay Off (Draft) though the workspace is on; a copy of what went is kept');
  ok(JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'workspace.json'), 'utf8')).checklist.length === 2 && JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'workspace.json'), 'utf8')).sending.on === false, 'rebuild: the checklist comes from the seed; sending stays off');
  { const x = JSON.parse(fs.readFileSync(af, 'utf8')); x.automations.find(a => a.id === 'win-back').state = 'Shadow'; fs.writeFileSync(af, JSON.stringify(x)); }
  { /* 5 Dec 2026: Peak's cap is 2 a week (the seed); this scenario crowds one made-up person with five triggers on one day, to test timings, so the cap is lifted here (the cap has its own tests in peak4-test.php) */
    const wp = path.join(DATA, 'ws', 'peak', 'workspace.json'), wx = JSON.parse(fs.readFileSync(wp, 'utf8')); ok(wx.rules.capN === 2 && wx.rules.capDays === 7 && wx.rules.serviceExempt === true, 'Peak: the seed sets the cap at 2 emails per person in 7 days, service emails exempt'); wx.rules.capN = 6; fs.writeFileSync(wp, JSON.stringify(wx)); }
  const bf = cli('backfill', 'peak', '3'); ok(bf.status === 0 && bf.stdout.toString().trim().split('\n').length === 3 && /2026-11-17: \d+ would send/.test(bf.stdout), 'backfill: the last 3 days recomputed: ' + bf.stdout.toString().trim().replace(/\n/g, ' | '));
  const sh17 = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'shadow', '2026-11-17.json'), 'utf8'));
  ok(sh17.rows.some(r => r.a === 'win-back' && r.p === 'cr-103' && r.ok && r.step === 'Day 36'), 'Peak\'s shadow: the win-back for someone whose last dues were 36 days ago');
  ok(sh17.rows.some(r => r.a === 'google-review' && r.p === 'cr-1' && r.ok && new Date(r.due * 1000).toISOString().slice(11, 16) === '18:00'), 'Peak\'s shadow: the review ask 2 hours after the 3rd check-in (9 am -> 11 am)');
  const r17 = (a, p) => sh17.rows.find(r => r.a === a && r.p === p), hm = r => r && new Date(r.due * 1000).toLocaleTimeString('en-GB', { timeZone: 'America/Denver', hour: '2-digit', minute: '2-digit' });
  ok(r17('new-free-account', 'cr-120')?.ok && hm(r17('new-free-account', 'cr-120')) === '11:30' && !sh17.rows.some(r => r.a === 'new-free-account' && r.p === 'cr-121'), '"You\'re in!": 2 hours after a new account\'s Drop In plan starts; not for an older account moving to Drop In');
  ok(r17('ppu-101-follow-up', 'cr-120')?.ok && hm(r17('ppu-101-follow-up', 'cr-120')) === '11:50' && r17('ppu-102-reminder', 'cr-120')?.ok && hm(r17('ppu-102-reminder', 'cr-120')) === '17:00' && r17('ppu-102-reminder', 'cr-120').svc, 'PPU: the 101 follow-up 2 hours after check-in; the 102 reminder at 5 pm the day before (a service email)');
  ok(r17('free-class-follow-up', 'cr-120')?.ok && hm(r17('free-class-follow-up', 'cr-120')) === '07:00', '"Unlock your Starter" 2 hours after an evening check-in lands in quiet hours, so it waits for 7 am');
  ok(sh17.rows.filter(r => r.a === 'ppu-102-reminder' && r.p === 'cr-120').length === 1, 'a class that came in from two polls is reminded once');
  { const pp = path.join(DATA, 'ws', 'peak', 'people.json'), x = JSON.parse(fs.readFileSync(pp, 'utf8')); x.people = x.people.filter(q => !['cr-120', 'cr-121'].includes(q.id)); fs.writeFileSync(pp, JSON.stringify(x)); }   /* out again: the newsletter counts below are on the roster */
  ok(sh17.rows.some(r => r.a === 'payment-failed' && r.p === 'cr-110' && r.ok && r.svc) && sh17.rows.some(r => r.a === 'win-back' && r.p === 'cr-110' && !r.ok), 'Peak\'s shadow: "your payment didn\'t go through" 11 days after the missed payment (no marketing consent needed), and no win-back for them');
  const dl = cli('daily', 'peak', '3'); ok(dl.status === 0 && /win-back\s+would 1/.test(dl.stdout), 'daily: per automation, per day, counts only');
  ok(!/@/.test(bf.stdout + dl.stdout + rb.stdout), 'no address printed by any of these commands');
  const ps = cli('pollstatus').stdout.toString(); ok(/aeration365 0 \d+/.test(ps) && /traverse 0 \d+/.test(ps), 'pollstatus for the alerts: ' + ps.trim().replace(/\n/g, ' | '));
  for (const id of ['aeration365', 'traverse', 'peak']) ok(JSON.parse(fs.readFileSync(path.join(DATA, 'ws', id, 'workspace.json'), 'utf8')).sending.on === false, id + ': sending still off');
  fs.renameSync(path.join(R, 'sixfold-data', 'rounds', 'jobs.log'), path.join(R, 'sixfold-data', 'rounds', 'jobs.log.x'));
  const pf2 = cli('poll'); const st = JSON.parse(fs.readFileSync(path.join(DATA, 'poll-state.json'), 'utf8'));
  ok(/aeration365: FAIL/.test(pf2.stdout) && st.aeration365.fails === 1 && st.aeration365.ok > 0, 'a failed poll is counted and logged; the last good one is kept');
  fs.renameSync(path.join(R, 'sixfold-data', 'rounds', 'jobs.log.x'), path.join(R, 'sixfold-data', 'rounds', 'jobs.log'));
  cli('poll');
}

/* ---- the engine, the email and the sender (PHP) */
const eng = spawnSync('php', [path.join(HERE, 'engine-test.php'), path.join(AUTO, 'lib.php')], { env: { ...process.env, HOME: R, OA_DATA: path.join(R, 'engine-data'), OUTBOX_NOW: String(Math.floor(Date.UTC(2026, 10, 17, 22) / 1000)) } });
const el = eng.stdout.toString().split('\n'); for (const l of el) { if (l.startsWith('ok ')) pass++; if (l.startsWith('FAIL ')) { failN++; console.log('FAIL (engine):', l.slice(5)); } }
ok(eng.status === 0, 'engine-test.php: ' + el.filter(Boolean).pop() + ' ' + eng.stderr);
/* Cammie's four journeys in Peak's workspace (5 Dec 2026): entry, exit, the shared cap and its order, cooldown, the week apart from a birthday or win-back */
{
  const d4 = path.join(R, 'peak4-data'); fs.mkdirSync(d4, { mode: 0o700 });
  const p4 = spawnSync('php', [path.join(HERE, 'peak4-test.php'), path.join(AUTO, 'lib.php')], { env: { ...process.env, HOME: R, OA_DATA: d4, OUTBOX_NOW: String(Math.floor(Date.UTC(2026, 10, 17, 22) / 1000)) } });
  const pl = p4.stdout.toString().split('\n'); for (const l of pl) { if (l.startsWith('ok ')) pass++; if (l.startsWith('FAIL ')) { failN++; console.log('FAIL (peak4):', l.slice(5)); } }
  ok(p4.status === 0, 'peak4-test.php: ' + pl.filter(Boolean).pop() + ' ' + p4.stderr);
}

/* ---- full design emails (7 Dec 2026): every light email byte-identical to before; the blocks, the sanitizer, merge fields, links, footer, plain text, the draft loader;
   opens and clicks (7 Dec 2026, PK-45, tracking-test.php; light-golden.php also proves tracking only adds the image and wraps the links) */
for (const [f, extra] of [['light-golden.php', []], ['design-test.php', [path.join(HERE, 'fixtures', 'birthday-05.html'), path.join(HERE, 'fixtures', 'birthday-05.txt')]], ['tracking-test.php', []]]) {
  const d = path.join(R, f.replace('.php', '') + '-data'); fs.mkdirSync(d, { mode: 0o700 });
  const x = spawnSync('php', [path.join(HERE, f), path.join(AUTO, 'lib.php'), ...extra], { env: { ...process.env, HOME: R, OA_DATA: d, OUTBOX_NOW: String(Math.floor(Date.UTC(2026, 10, 17, 22) / 1000)) } });
  const xl = x.stdout.toString().split('\n'); for (const l of xl) { if (l.startsWith('ok ')) pass++; if (l.startsWith('FAIL ')) { failN++; console.log('FAIL (' + f + '):', l.slice(5)); } }
  ok(x.status === 0, f + ': ' + xl.filter(Boolean).pop() + ' ' + x.stderr);
}

/* ---- nothing in the build can reach the network: no curl, sockets, mail() or http reads */
for (const f of fs.readdirSync(path.join(REPO, 'assistant', 'outbox', 'auto', 'public')).filter(f => f.endsWith('.php'))) {
  const s = fs.readFileSync(path.join(REPO, 'assistant', 'outbox', 'auto', 'public', f), 'utf8');
  /* 3 Dec 2026: the one exception is ses-events.php's oaSnsGet, a GET to Amazon's SNS only (signing certificate, subscribe link) */
  /* 16 Dec 2026: and send.php's oaSesSend, a POST to Amazon SES only (the URL oaSesRequest builds: https://email.<region>.amazonaws.com) */
  let t = f === 'ses-events.php' ? s.replace(/function oaSnsGet\([^]*?\n\}/, m => /oaSnsHostOk\(\$url\)/.test(m) ? '' : m) : s;
  if (f === 'send.php') t = t.replace(/function oaSesSend\([^]*?\n\}/, m => /oaSesRequest\(/.test(m) && /CURLPROTO_HTTPS/.test(m) && !/CURLOPT_URL => (?!\$q\['url'\])/.test(m) ? '' : m);
  ok(!/curl_|fsockopen|stream_socket_client|\bmail\s*\(|file_get_contents\(\s*['"]https?:|stream_context_create/.test(t), f + ': no network call anywhere' + (f === 'ses-events.php' ? ' (but the SNS-only reader)' : f === 'send.php' ? ' (but the SES-only sender)' : ''));
}
const cr = fs.readFileSync(path.join(REPO, 'assistant', 'outbox', 'auto', 'connectors', 'courtreserve.mjs'), 'utf8');
ok(!/method:\s*['"](POST|PUT|PATCH|DELETE)/i.test(cr) && /getJson/.test(cr), 'the CourtReserve connector only uses the GET helper');

/* ---- the CourtReserve connector, made-up rows */
{
  const now = new Date('2026-11-17T22:00:00Z');
  const f = mapToFacts({ now, prevPaid: new Set([3]), before: new Map([[2, 4]]), byPatch: new Map([['pc1', 1], ['pc2', 2]]),
    members: [
      { OrganizationMemberId: 1, FirstName: 'Alex', LastName: 'Sample', Email: 'alex@example.com', Phone: '555', MembershipTypeName: 'Peak Starter ', MembershipStatus: 'Active', MembershipStartDate: '2026-11-16T15:00:00', CreatedDate: '2026-01-01T00:00:00', MarketingConsent: { EmailOptedIn: true }, UnsubscribeFromMarketingEmails: false, DateOfBirth: '1990-04-02T00:00:00' },
      { OrganizationMemberId: 2, FirstName: 'Jo', Email: 'jo@example.com', MembershipTypeName: 'Peak Drop In ', MembershipStatus: 'Active', MarketingConsent: { EmailOptedIn: false }, UnsubscribeFromMarketingEmails: true },
      { OrganizationMemberId: 3, FirstName: 'Em', Email: 'em@example.com', MembershipTypeName: 'Employee', MembershipStatus: 'Active' },
      { OrganizationMemberId: 4, FirstName: 'Sp', Email: 'sp@example.com', MembershipTypeName: 'Court Sponsor - Standard', MembershipStatus: 'Active' }],
    checkins: [{ OrganizationMemberId: 2, CheckinDateTime: '2026-11-17T09:00:00', CheckInStatusName: 'Checked-In', ReservationStartDateTime: '2026-11-16T18:00:00' }, { OrganizationMemberId: 2, CheckinDateTime: '2026-11-17T10:00:00', CheckInStatusName: 'No-Show' }],
    regs: [{ OrganizationMemberId: 2, EventCategoryName: 'Learn to Play Pickleball', StartTime: '2026-11-16T18:00:00', EndTime: '2026-11-16T19:30:00' }, { OrganizationMemberId: 1, EventCategoryName: 'Open Play', StartTime: '2026-11-18T18:00:00', EndTime: '2026-11-18T20:00:00' }],
    patch: [{ cid: 'pc1', seq: '67b8ce434ba7903ffa47803a', blk: '67b8ce434ba7903ffa47804b', at: '2026-11-17T15:00:00Z', stats: {} }, { cid: 'pc2', seq: 'x', blk: 'y', ch: 'EMAIL', at: '2026-11-17T15:00:00Z', stats: { bounced: true } }, { cid: 'pc1', seq: 'x', blk: 'y', ch: 'SMS', at: '2026-11-17T15:00:00Z', stats: { dropped: true } }, { cid: 'nobody', seq: 'x', blk: 'y', stats: { unsubscribed: true } }] });
  const p = id => f.people.find(x => x.id === 'cr-' + id);
  ok(p(1).email === 'alex@example.com' && p(1).first_name === 'Alex' && p(1).plan.paid && p(1).email_ok && p(1).birth_month === 4, 'CourtReserve -> facts: email, first name, paid plan, consent, birth month');
  ok(!JSON.stringify(f).includes('Sample') && !JSON.stringify(f).includes('555') && !JSON.stringify(f).includes('1990'), 'no last name, phone or birth date in the facts');
  ok(!p(2).plan.paid && p(2).unsubscribed && p(2).checkins.length === 1 && p(2).checkins_before === 4 && p(2).bookings.length === 1 && p(2).bookings[0].attended === true, 'Drop In is free; unsubscribed carried; no-shows dropped; the class attended (matched to its check-in)');
  ok(p(3).tags.includes('staff') && !p(3).plan.paid && p(4).tags.includes('sponsor') && !p(4).plan.paid && p(3).prev_paid === true, 'staff and sponsors tagged, never counted as paid members');
  ok(p(1).bookings.length === 0, 'only the class category becomes a booking');
  ok(f.compare.length === 1 && f.compare[0].key === 'review' && f.compare[0].p === 'cr-1', 'Patch sends become comparison rows, by PatchContactId');
  ok(f.suppress.length === 1 && f.suppress[0].p === 'cr-2' && /bounced/.test(f.suppress[0].why), 'Patch bounces become suppression rows (unmatched contacts are skipped)');
  ok(new Set(Object.values(PATCH_KEYS).filter(k => k.startsWith('welcome-'))).size === 6, 'the six Patch plan welcomes each map to their own plan\'s welcome');
  const fr = mapToFacts({ members: [{ OrganizationMemberId: 9, Email: 'x@example.com', MembershipTypeName: 'FREE Platinum Membership', MembershipStatus: 'Active' }] }); ok(fr.people[0].plan.paid === false, 'a FREE (comped) plan is not a paying member');
  /* 2 Dec 2026: a paid plan suspended for a payment that didn't go through (made-up rows) */
  const fs2 = mapToFacts({ unpaid: unpaidDues([{ OrganizationMemberId: 21, TransactionType: 'Membership Fee', Category: 'Membership Dues', UnpaidAmount: 39, TransactionDate: '2026-11-21T01:00:00' }, { OrganizationMemberId: 22, TransactionType: 'Membership Fee', Category: 'Membership Dues', UnpaidAmount: 0, TransactionDate: '2026-11-21T01:00:00' }, { OrganizationMemberId: 21, TransactionType: 'Payment', Category: 'Membership Dues', UnpaidAmount: 5, TransactionDate: '2026-11-01T01:00:00' }]),
    members: [{ OrganizationMemberId: 21, Email: 'su@example.com', MembershipTypeName: 'Peak Play', MembershipStatus: 'Suspended', MembershipNextPaymentDate: '2026-11-22T00:00:00' }, { OrganizationMemberId: 22, Email: 'dr@example.com', MembershipTypeName: 'Peak Drop In', MembershipStatus: 'Suspended' }] });
  ok(fs2.people[0].plan.paid === false && fs2.people[0].plan.paid_type === true && fs2.people[0].plan.status === 'Suspended' && fs2.people[0].plan.due === '2026-11-22T00:00:00' && fs2.people[0].plan.unpaid === '2026-11-21T01:00:00', 'a Suspended paid plan: not paying now, but a paid plan type, with its missed payment date and the unpaid dues charge');
  ok(fs2.people[1].plan.paid_type === false && fs2.people[1].plan.unpaid === null && paidType('Peak Flex ') && paidType('Peak Student Membership 2026') && !paidType('FREE Unlimited Membership') && !paidType('Employee'), 'Drop In is never a failed payment; Flex and Student are paid plans');
  /* the daily roster, made-up rows */
  const ro = mapRoster({ day: '2026-11-17', lastVisit: new Map([[11, '2026-11-10T18:00:00']]), lastDues: new Map([[11, '2026-10-01T09:00:00']]), members: [
    { OrganizationMemberId: 11, FirstName: 'Ana', LastName: 'Madeup', Email: 'ana@example.com', Phone: '555-0199', DateOfBirth: '1980-06-15T00:00:00', MembershipTypeName: 'Peak Drop In', MembershipStatus: 'Active', MarketingConsent: { EmailOptedIn: true } },
    { OrganizationMemberId: 12, FirstName: 'Ben', Email: 'ben@example.com', MarketingConsent: { EmailOptedIn: false } },
    { OrganizationMemberId: 13, FirstName: 'Cy', Email: 'cy@example.com', MarketingConsent: { EmailOptedIn: true }, UnsubscribeFromMarketingEmails: true },
    { OrganizationMemberId: 14, FirstName: 'Di', Email: '', MarketingConsent: { EmailOptedIn: true } }] });
  ok(ro.roster === true && ro.people.length === 1 && ro.people[0].id === 'cr-11' && ro.people[0].birth_month === 6 && ro.people[0].last_visit === '2026-11-10T18:00:00' && ro.people[0].last_dues === '2026-10-01T09:00:00', 'roster: only people opted in with an email; birth month, last visit, last dues');
  ok(ro.suppress.length === 1 && ro.suppress[0].p === 'cr-13' && /CourtReserve/.test(ro.suppress[0].why), 'roster: CourtReserve\'s own unsubscribes go on the suppression list');
  ok(!/Madeup|555-0199|1980|ben@|cy@/.test(JSON.stringify(ro)), 'roster: no last name, phone, birth date, or anyone not opted in');
  { /* 5 Dec 2026, Cammie's journeys: visit facts from made-up check-ins (the same rows the numbers page counts, de-duplicated; completed = Checked-In or Late Arrival) */
    const ck = (id, t, st = 'Checked-In', x = {}) => ({ OrganizationMemberId: id, CheckinDateTime: t, CheckInStatusName: st, IsGuest: 'No', ...x }), ci = [];
    for (let i = 0; i < 12; i++) ci.push(ck(7, '2026-08-' + String(i + 1).padStart(2, '0') + 'T10:00:00'));
    ci.push(ck(7, '2026-08-01T10:00:00'), ck(7, '2026-11-15T10:00:00', 'No-Show'), ck(7, '2026-11-16T10:00:00', 'Checked-In', { IsGuest: 'Yes' }), ck(7, '2026-11-14T10:00:00'), ck(8, '2026-06-01T09:00:00'));
    const tx = [{ OrganizationMemberId: 7, TransactionType: 'Fee', Category: '4 Players', TransactionDate: '2026-11-10T09:00:00', Total: 24, UnpaidAmount: 0 }, { OrganizationMemberId: 7, TransactionType: 'Fee', Category: 'Open Play - Open Play - All Levels', TransactionDate: '2026-11-10T09:00:00', Total: 15, UnpaidAmount: 0 },
      { OrganizationMemberId: 7, TransactionType: 'Fee', Category: '4 Players - Guest Fee', TransactionDate: '2026-11-10T09:00:00', Total: 8, UnpaidAmount: 0 }, { OrganizationMemberId: 7, TransactionType: 'Fee', Category: '2 Players', TransactionDate: '2026-11-12T09:00:00', Total: 12, UnpaidAmount: 12 },
      { OrganizationMemberId: 7, TransactionType: 'Fee', Category: '2 Players', TransactionDate: '2026-05-12T09:00:00', Total: 12, UnpaidAmount: 0 }];
    const vf = visitFacts({ checkins: ci, tx, regs: [{ OrganizationMemberId: 8, EventCategoryName: 'Learn to Play Pickleball' }, { OrganizationMemberId: 9, EventCategoryName: 'Open Play' }], today: '2026-11-17' });
    const a = vf.get(7);
    ok(a.visits === 13 && a.first_visit === '2026-08-01T10:00:00' && a.second_visit === '2026-08-02T10:00:00' && a.milestones['10'] === '2026-08-10T10:00:00' && !a.milestones['25'] && a.last_visit === '2026-11-14T10:00:00', 'visit facts: de-duplicated completed visits, guests and no-shows not counted; first, second and the 10th');
    ok(a.visit_log.join() === '2026-11-14T10:00:00,2026-11-15T10:00:00' && a.ns_log.join() === '2026-11-15T10:00:00', 'visit facts: the 75-day log keeps the numbers page\'s rows (a no-show too, a guest never) and marks the no-show');
    ok(a.fees.length === 1 && a.fees[0][0] === '2026-11-10' && a.fees[0][1] === 24, 'visit facts: court-booking fees actually paid, in the window; open play, guest fees, unpaid and old fees left out');
    ok(vf.get(8).ppu === true && !vf.has(9) && vf.get(8).visits === 1, 'visit facts: a Learn to Play sign-up marks the free-class journey');
    const rv = mapRoster({ day: '2026-11-17', visits: vf, members: [{ OrganizationMemberId: 7, FirstName: 'Gus', LastName: 'Madeup', Email: 'gus@example.com', MarketingConsent: { EmailOptedIn: true } }, { OrganizationMemberId: 10, FirstName: 'Hal', Email: 'hal@example.com', MarketingConsent: { EmailOptedIn: true } }] });
    ok(rv.people[0].visits === 13 && rv.people[0].last_visit === '2026-11-14T10:00:00' && rv.people[1].visits === 0 && !/Madeup|gus@|hal@/.test(JSON.stringify(rv.people.map(x => ({ ...x, email: '', first_name: '' })))), 'roster: carries the visit facts; someone with no visit gets none, and nothing names them');
  }
  { const rt = mapRoster({ day: '2026-12-02', members: [
      { OrganizationMemberId: 21, Email: 'x1@example.com', MarketingConsent: { EmailOptedIn: true }, UnsubscribeFromMarketingTextAlerts: true },
      { OrganizationMemberId: 22, Email: 'x2@example.com', MarketingConsent: { EmailOptedIn: false }, UnsubscribeFromOrganizationTextAlerts: true },
      { OrganizationMemberId: 23, Email: '', UnsubscribeFromMarketingEmails: true, UnsubscribeFromMarketingTextAlerts: true, UnsubscribeFromOrganizationTextAlerts: true },
      { OrganizationMemberId: 24, Email: 'x4@example.com', MarketingConsent: { EmailOptedIn: true } }] });
    ok(rt.suppressSms.map(x => x.p + ':' + x.scope).join() === 'cr-21:promotional,cr-22:all,cr-23:all' && rt.people.some(x => x.id === 'cr-21') && !rt.suppress.some(x => x.p === 'cr-21'),
      'roster (2 Dec fix): both CourtReserve text opt-outs go on the do-not-text list (marketing texts: promotional; organization texts: all), for every member read, and never on the email list');
    const mf = mapToFacts({ members: [{ OrganizationMemberId: 31, Email: 'y@example.com', UnsubscribeFromMarketingTextAlerts: true }] });
    ok(mf.suppressSms.length === 1 && mf.suppressSms[0].scope === 'promotional', 'the 10-minute poll carries the text opt-outs too'); }
  { /* 4 Dec 2026: the roster's read of every member stops on an empty or cut-short answer (made-up pages, no network) */
    const rowsOf = d => d?.Members || [], pages = pp => async (_p, q) => pp[q.pageNumber - 1], thrown = async f => { try { await f(); return ''; } catch (e) { return e.message; } };
    const good = await rosterMembers(pages([{ ok: true, status: 200, data: { TotalPages: 2, Members: [{ OrganizationMemberId: 1 }] } }, { ok: true, status: 200, data: { TotalPages: 2, Members: [{ OrganizationMemberId: 2 }] } }]), rowsOf);
    ok(good.length === 2, 'roster read: every page of members is read');
    ok(/no members/.test(await thrown(() => rosterMembers(pages([{ ok: true, status: 200, data: { TotalPages: 1, Members: [] } }]), rowsOf))), 'roster read: an empty answer is refused (it would take consent off everyone)');
    ok(/page 1: nothing readable/.test(await thrown(() => rosterMembers(pages([{ ok: true, status: 200, data: null }]), rowsOf))), 'roster read: a 200 with nothing readable in it is refused');
    ok(/page 2: 500/.test(await thrown(() => rosterMembers(pages([{ ok: true, status: 200, data: { TotalPages: 2, Members: [{ OrganizationMemberId: 1 }] } }, { ok: false, status: 500, data: null }]), rowsOf))), 'roster read: a failed page stops it (no half roster)');
  }
  const rr = spawnSync('node', [path.join(REPO, 'assistant', 'outbox', 'auto', 'connectors', 'courtreserve.mjs'), '--roster'], { env: { ...process.env, HOME: R } });
  ok(rr.status !== 0 && rr.stdout.toString() === '', 'the connector\'s --roster refuses without --i-mean-it');
  const ref = spawnSync('node', [path.join(REPO, 'assistant', 'outbox', 'auto', 'connectors', 'courtreserve.mjs'), '--facts'], { env: { ...process.env, HOME: R } });
  ok(ref.status !== 0 && ref.stdout.toString() === '', 'the connector\'s --facts refuses without --i-mean-it (and reads nothing)');
}

/* ---- the server */
const srv = spawn('php', ['-d', 'post_max_size=64M', '-S', '127.0.0.1:' + PORT, '-t', PUB], { stdio: 'ignore', env: { ...process.env, HOME: R, OA_FAKE_SENDER: '' } });
let jar = '', ujar = '';
const call = async (action, body, get = {}, cookie = jar, extra = {}) => {
  const r = await fetch(BASE + 'api.php?' + new URLSearchParams({ action, ...get }), body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-OB': '1', Cookie: cookie, ...extra }, body: JSON.stringify(body) } : { headers: { Cookie: cookie } });
  return { status: r.status, j: await r.json().catch(() => ({})) };
};
try {
  for (let i = 0; i < 40; i++) { try { await fetch(BASE); break; } catch { await sleep(150); } }
  ok((await call('state', null, { w: 'demo' }, '')).status === 401, 'not signed in: 401');
  ok((await fetch(BASE + 'seed/peak.json.php')).status === 404 && (await fetch(BASE + 'library.json.php')).status === 404, 'the seeds and the library answer 404 on the web');
  const si = await fetch('http://127.0.0.1:' + PORT + '/outbox-092b0f/api.php?action=signin', { method: 'POST', headers: { 'X-OB': '1' }, body: JSON.stringify({ code: 'OUTBOXTEST12' }) });
  jar = (si.headers.get('set-cookie') || '').split(';')[0]; ok(jar.startsWith('outbox='), 'Matthew signs in through Outbox');
  let s = (await call('state', null, { w: 'demo' })).j;
  ok(s.ok && s.me.super && s.workspaces.map(w => w.id).join() === 'aeration365,demo,peak,traverse' && s.automations.length === 7, 'Matthew sees the four workspaces (never Surge); the Demo club has 7 automations');
  ok(s.facts.people > 50 && s.facts.source === 'demo', 'the Demo club has its made-up people');
  ok(!JSON.stringify(s).includes('"secret"') && !JSON.stringify(s.ws).includes(peakWs.secret), 'the unsubscribe secret never reaches the page');
  ok(s.automations.every(a => a.week && typeof a.week.people === 'number'), 'each automation carries "would match N this week"');
  ok(s.sending.on === false && s.sending.inBuild === true && s.sending.missing.length > 0, 'sending: off for the workspace, and says what is missing');
  const P = (await call('state', null, { w: 'peak' })).j;
  ok(P.ok && P.ws.on === true && P.ws.sending.on === false && P.me.can.approve === false && P.automations.every(a => a.blockers.length), 'Peak: shadow on, sending off; Matthew cannot approve there (only the client\'s approver); every automation still blocked (DRAFT words)');
  ok((await call('state', null, { w: 'nope' })).status === 404, 'an unknown workspace: 404');
  for (const [id, addr] of [['traverse', 'Traverse Platforms'], ['aeration365', '365 Aeration & Seeding']]) {
    const W2 = (await call('state', null, { w: id })).j; const a0 = W2.automations[0], v0 = a0.steps[0].versions[0];
    ok(W2.ws.on === true && W2.ws.sending.on === false && W2.automations.every(a => a.blockers.some(b => /DRAFT|placeholder/i.test(b)) && !a.blockers.some(b => /postal address/.test(b))), id + ': approval blocked by the DRAFT words (address on file since 29 Nov)');
    const pv2 = (await call('preview', { w: id, a: a0.id, s: 0, subject: v0.subject, pre: v0.pre, blocks: v0.blocks })).j;
    ok(pv2.ok && pv2.text.includes(addr) && !/sixfold/i.test(id === 'aeration365' ? pv2.html + pv2.text + pv2.subject + JSON.stringify(pv2.headers) : '') && pv2.headers['List-Unsubscribe-Post'], id + ': the preview carries the name customers see' + (id === 'aeration365' ? ', never "Sixfold"' : ''));
    { const sh = (await call('shadow', null, { w: id })).j; ok(sh.ok && !sh.none && sh.on === true, id + ': the shadow runs (sending off)'); }
  }
  ok((await call('save', { w: 'demo' }, {}, jar, { 'X-OB': '' })).status === 400, 'a POST without X-OB is refused');

  /* full design through the API (7 Dec 2026) */
  {
    const peakStates = () => JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.map(a => a.id + '=' + a.state).join();
    const before = peakStates();
    const D0 = (await call('state', null, { w: 'demo' })).j, cr = D0.automations.find(a => a.id === 'class-reminder'), v0 = cr.steps[0].versions.at(-1);
    let r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: v0.subject, pre: v0.pre, blocks: v0.blocks, note: '' });
    const vL = (await call('state', null, { w: 'demo' })).j.automations.find(a => a.id === 'class-reminder').steps[0].versions.at(-1);
    r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: v0.subject, pre: v0.pre, blocks: v0.blocks, note: '' });
    ok(r.j.ok && r.j.same && !('design' in vL) && !('logo' in vL) && !('text' in vL), 'a light email saved: no design fields in the version, and saving it again is "no changes"');
    const fullB = [{ t: 'hero', src: 'demo-logo.png', alt: 'The club', link: '' }, { t: 'band', c: 'heading', h: 'Hi {first_name}', v: 'Words' }, { t: 'html', html: '<p onclick="x()">Custom {first_name}</p><script>alert(1)</script><iframe src="https://evil.example"></iframe><a href="javascript:alert(1)">bad</a>' }];
    r = await call('preview', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S {first_name}', pre: '', blocks: fullB, design: 'full', logo: true, text: '' });
    ok(r.j.ok && /Custom \w+/.test(r.j.html) && !/<script|<iframe|onclick|javascript:/i.test(r.j.html) && r.j.html.includes('Unsubscribe</a>') && /Unsubscribe: http/.test(r.j.text) && r.j.headers['List-Unsubscribe-Post'], 'the preview builds a full-design email: sanitized custom HTML, merge fields, the footer, the headers');
    r = await call('preview', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S', pre: '', blocks: fullB });
    ok(r.j.ok && !r.j.html.includes('Custom') && !r.j.html.includes('The club'), 'a light email ignores full-design blocks (they are dropped)');
    r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S {first_name}', pre: '', blocks: fullB, design: 'full', logo: false, text: '', note: 'full' });
    const D1 = (await call('state', null, { w: 'demo' })).j, v1 = D1.automations.find(a => a.id === 'class-reminder').steps[0].versions.at(-1);
    ok(r.j.ok && r.j.v === vL.v + 1 && v1.design === 'full' && v1.logo === false && v1.blocks[2].html === '<p>Custom {first_name}</p><a>bad</a>', 'saving a full design keeps design + logo and stores the custom HTML sanitized: ' + JSON.stringify(v1.blocks[2]));
    r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S {first_name}', pre: '', blocks: fullB, design: 'full', logo: false, text: '', note: '' }); ok(r.j.same, 'the same full design again: no new version');
    r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S {first_name}', pre: '', blocks: fullB, design: 'full', logo: true, text: '', note: '' }); ok(r.j.ok && !r.j.same, 'turning the logo row on is a change (a new version)');
    r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S', pre: '', blocks: [{ t: 'html', html: '<p>' + 'x'.repeat(102500) + '</p>' }], design: 'full' }); ok(r.status === 400 && /KB/.test(r.j.error), 'custom HTML over 100 KB is refused: ' + r.j.error);
    r = await call('save', { w: 'demo', a: 'class-reminder', s: 0, subject: 'S', pre: '', blocks: [{ t: 'bigbutton', label: 'Go', link: 'javascript:alert(1)' }], design: 'full' }); ok(r.status === 400, 'a javascript: button link is refused');
    r = await call('restore', { w: 'demo', a: 'class-reminder', s: 0, v: v0.v }); const v2 = (await call('state', null, { w: 'demo' })).j.automations.find(a => a.id === 'class-reminder').steps[0].versions.at(-1);
    ok(r.j.ok && !('design' in v2) && JSON.stringify(v2.blocks) === JSON.stringify(v0.blocks), 'putting back the light version: light again, no design fields');
    r = await call('restore', { w: 'demo', a: 'class-reminder', s: 0, v: v1.v }); const v3 = (await call('state', null, { w: 'demo' })).j.automations.find(a => a.id === 'class-reminder').steps[0].versions.at(-1);
    ok(r.j.ok && v3.design === 'full' && v3.logo === false, 'putting back a full-design version brings its design back');
    await call('restore', { w: 'demo', a: 'class-reminder', s: 0, v: v0.v });
    const ld = spawnSync('php', [path.join(AUTO, 'cli.php'), 'design', 'peak', 'birthday', '1', path.join(HERE, 'fixtures', 'birthday-05.html'), path.join(HERE, 'fixtures', 'birthday-05.txt'), 'draft 05 (test)'], { env: { ...process.env, HOME: R } });
    ok(ld.status === 0 && /full design/.test(ld.stdout) && /state Shadow/.test(ld.stdout), 'cli design loads the birthday draft into Peak\'s birthday email, still Shadow: ' + ld.stdout + ld.stderr);
    ok(peakStates() === before, 'no Peak automation changed state');
    const bb = (await call('state', null, { w: 'peak' })).j.automations.find(a => a.id === 'birthday');
    ok(bb.state === 'Shadow' && bb.blockers.some(b => /blanks to fill in/.test(b)) && !bb.waitBlockers.some(b => /blank/.test(b)) && bb.sendBlockers.length > 0, 'the birthday: Shadow, approval blocked by its blanks (not Send for approval), and it cannot send');
  }

  /* newsletters (1 Dec 2026): audience counts, preview, approval; nothing sends (Peak's made-up roster from above) */
  let r, bn = await call('bnew', { w: 'peak' }); ok(bn.j.ok && /^n[0-9a-f]+$/.test(bn.j.id), 'a new newsletter, as a Draft'); const BID = bn.j.id;
  const reach = async aud => (await call('baud', { w: 'peak', b: BID, audience: aud, dry: 1 })).j.reach;
  let rc = await reach({ who: 'consent' });
  ok(rc.count === 4 && rc.matched === 8 && rc.out['not opted in to marketing email'] === 1 && rc.out['on the do-not-contact list'] === 1 && rc.out['same address as another account (one email each)'] === 1 && rc.out['staff, test or other left-out account'] === 1, 'everyone opted in: 4 would get it; the imported address, the shared family address, staff and (2 Dec) the suspended member with no marketing consent left out, each counted (newsletters are promotional): ' + JSON.stringify([rc.count, rc.matched, rc.out]));
  rc = await reach({ who: 'plan', plan: 'Drop In' }); ok(rc.count === 3 && rc.matched === 4, 'Drop In accounts: 3 (one address shared by two accounts gets one email)');
  rc = await reach({ who: 'paid' }); ok(rc.count === 0 && rc.matched === 1, 'active paying members: the only one is on the do-not-contact list');
  rc = await reach({ who: 'consent', visit: 'never' }); ok(rc.count === 1, 'never checked in: 1');
  rc = await reach({ who: 'consent', visit: 'within', days: 3650 }); ok(rc.count === 3, 'came in within N days: 3');
  ok(!JSON.stringify(rc).includes('@'), 'the count carries no address');
  ok((await call('baud', { w: 'peak', b: BID, audience: { who: 'plan', plan: '' } })).status === 400, 'a plan audience needs a plan name');
  ok((await call('baud', { w: 'peak', b: BID, audience: { who: 'plan', plan: 'Drop In' }, name: 'The Peak Update, 15 Dec' })).j.reach.count === 3, 'the audience saved');
  r = await call('bstate', { w: 'peak', b: BID, to: 'Awaiting approval' }); ok(r.status === 409 && /blank/.test(r.j.error), 'a newsletter: send for approval is blocked while [bracket] blanks remain (unchanged for newsletters)');
  r = await call('bpreview', { w: 'peak', b: BID, subject: 'The Peak Update', pre: 'News from the courts', blocks: [{ t: 'text', v: 'Hi {first_name},\n\nCourts are open all week.' }] });
  ok(r.j.ok && /Hi Alex/.test(r.j.text) && /1730 Briargate/.test(r.j.text) && r.j.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click', 'the preview: the brand layout, the address, one-click unsubscribe');
  r = await call('bsave', { w: 'peak', b: BID, subject: 'The Peak Update', pre: 'News from the courts', blocks: [{ t: 'text', v: 'Hi {first_name},\n\nCourts are open all week.' }] }); ok(r.j.ok && r.j.v === 2, 'the words saved as version 2');
  r = await call('bstate', { w: 'peak', b: BID, to: 'Awaiting approval' }); ok(r.j.ok, 'sent for approval');
  r = await call('bstate', { w: 'peak', b: BID, to: 'Approved' }); ok(r.status === 403, 'Matthew cannot approve Peak\'s newsletter (only Peak\'s approver)');
  { const d = (await call('daily', null, { w: 'peak', n: 7 })).j; ok(d.ok && d.days.length === 7 && d.checklist.length === 2 && d.sup.emails && Object.keys(d.sup.emails).length >= 1 && d.sup.phones && !JSON.stringify(d).includes('@example'), 'the status page: 7 days, the checklist, the do-not-contact list by reason, no address'); }

  /* preview, save, versions */
  const wel = s.automations.find(a => a.id === 'welcome'), v1 = wel.steps[0].versions[0];
  r = await call('preview', { w: 'demo', a: 'welcome', s: 0, subject: v1.subject, pre: v1.pre, blocks: v1.blocks, sample: 's2' });
  ok(r.j.ok && r.j.subject === 'Welcome, there!' && /Unsubscribe/.test(r.j.html) && r.j.headers['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click' && /100 Example Street/.test(r.j.text), 'preview: the real email, fallback name, footer, one-click headers, plain text');
  r = await call('preview', { w: 'demo', a: 'welcome', s: 0, subject: 'x', blocks: [{ t: 'button', label: 'Bad', link: 'javascript:alert(1)' }] }); ok(r.status === 400, 'a javascript: link is refused');
  /* ---- opens and clicks (7 Dec 2026, PK-45): the preview says what would be counted and records nothing; o.php and r.php over HTTP; the numbers */
  {
    const TB = [{ t: 'text', v: 'Hi {first_name}' }, { t: 'button', label: 'Classes', link: 'https://example.com/classes' }, { t: 'button', label: 'Pay', link: 'https://buy.stripe.com/x' }, { t: 'button', label: 'Call', link: 'tel:+17195550100' }];
    r = await call('preview', { w: 'demo', a: 'welcome', s: 0, subject: 'x', blocks: TB });
    ok(r.j.ok && r.j.track && r.j.track.pixel === true && JSON.stringify(r.j.track.links) === '["https://example.com/classes"]' && r.j.track.skipped.map(x => x.why).sort().join() === 'payment,phone number,unsubscribe', 'preview: says the open image and 1 link would be counted, the pay, phone and unsubscribe links never');
    ok(!/o\.php|r\.php/.test(r.j.html + r.j.text) && r.j.html.includes('href="https://example.com/classes"'), 'preview: the email itself is as built (no image, no wrapped link)');
    r = await call('bpreview', { w: 'peak', b: BID, subject: 'x', pre: '', blocks: TB }); ok(r.j.ok && r.j.track && r.j.track.links.length === 1, 'the newsletter preview says the same');
    ok(!fs.existsSync(path.join(DATA, 'ws', 'demo', 'track')) && !fs.existsSync(path.join(DATA, 'ws', 'peak', 'track')), 'the previews record nothing');
    /* made-up sends in the Demo club (two days ago, so clicks are not taken for scanners), straight into the server's data folder */
    const two = String(Math.floor(Date.now() / 1000) - 2 * 86400);
    const gen = spawnSync('php', ['-r', `require $argv[1]; $W = oaWs('demo'); $A = oaAutos('demo'); $o = [];
      foreach ($A as $a) foreach ($a['steps'] as $st) { if (($st['ch'] ?? 'email') === 'sms') continue; $v = oaStepCur($st);
        $v['blocks'][] = ['t' => 'button', 'label' => 'See the schedule', 'link' => 'https://example.com/schedule']; $v['blocks'][] = ['t' => 'button', 'label' => 'Pay', 'link' => 'https://buy.stripe.com/demo'];
        for ($i = 0; $i < 12; $i++) { $m = oaMessage($W, $a, $st, $v, ['id' => 'tp' . $i, 'email' => 'tp' . $i . '@example.com', 'first_name' => 'T'], []); $x = oaTrackSend($W, $m, $m['meta']); $o[] = ['id' => $x['trackId'], 'html' => $x['html'], 'a' => $a['id'], 'i' => $i]; } }
      $ua = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15'; putenv('OUTBOX_NOW=' . ((int) $argv[2] + 3600));
      foreach ($o as $k => $x) { $row = oaTrackFind('demo', $x['id']);
        if ($x['i'] % 3 !== 2) oaTrackOpen('demo', $x['id'], oaTrackSig($W, 'o|' . $x['id']), $ua);
        if ($x['i'] % 4 === 0 && $row['links']) oaTrackClick('demo', $x['id'] . '.0', oaTrackSig($W, 'c|' . $x['id'] . '|0|' . hash('sha256', $row['links'][0])), $ua);
        if ($x['i'] % 5 === 1 && count($row['links']) > 1) oaTrackClick('demo', $x['id'] . '.1', oaTrackSig($W, 'c|' . $x['id'] . '|1|' . hash('sha256', $row['links'][1])), $ua); }
      echo json_encode(['n' => count($o), 'first' => $o[0]]);`, path.join(AUTO, 'lib.php'), two], { env: { ...process.env, HOME: R, OUTBOX_NOW: two } });
    const G = JSON.parse(gen.stdout.toString() || '{}'); ok(G.n > 20, 'made-up tracked sends for the Demo club: ' + G.n + ' ' + gen.stderr);
    const loc = u => BASE + u.replace(/^https:\/\/traverseplatforms\.com\/outbox-092b0f\/auto\//, '').replace(/&amp;/g, '&');
    const links = [...G.first.html.matchAll(/href="(https:\/\/traverseplatforms\.com\/outbox-092b0f\/auto\/r\.php[^"]+)"/g)].map(m => loc(m[1]));
    const pix = loc(G.first.html.match(/src="(https:\/\/traverseplatforms\.com\/outbox-092b0f\/auto\/o\.php[^"]+)"/)[1]);
    ok(links.length >= 1 && /href="https:\/\/buy\.stripe\.com\/demo"/.test(G.first.html) && /href="https:\/\/traverseplatforms\.com\/outbox-092b0f\/auto\/u\.php/.test(G.first.html), 'the sent copy: links wrapped, the pay and unsubscribe links not');
    const UA = { 'User-Agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15' };
    let h = await fetch(links[0], { redirect: 'manual', headers: UA });
    ok(h.status === 302 && h.headers.get('location') === 'https://example.com/app' || (h.status === 302 && /^https:\/\/example\.com\//.test(h.headers.get('location'))), 'r.php: a good link forwards (302) to the email\'s own address: ' + h.status + ' ' + h.headers.get('location'));
    h = await fetch(links[0].replace(/&s=[^&]+/, '&s=AAAAAAAAAAAAAAAAAAAAAA'), { redirect: 'manual', headers: UA }); const bt = await h.text();
    ok(h.status === 404 && !h.headers.get('location') && /This link is not complete/.test(bt) && !/https?:\/\/(?!example)/.test(bt.replace(/<[^>]+>/g, '')), 'r.php: a bad signature lands on a plain page, no redirect');
    for (const bad of ['?w=demo&c=zz&s=x', '?w=demo', '?w=../x&c=' + '0'.repeat(20) + '.0&s=x', '?c=' + '0'.repeat(20) + '.0&s=x&w=demo&to=https://evil.example/']) { h = await fetch(BASE + 'r.php' + bad, { redirect: 'manual' }); ok(h.status === 404 && !h.headers.get('location'), 'r.php ' + bad + ': 404, never a redirect'); }
    h = await fetch(links[0].replace(/c=([0-9a-f]{20})\.0/, 'c=$1.7'), { redirect: 'manual', headers: UA }); ok(h.status === 404 && !h.headers.get('location'), 'r.php: an edited link number: 404, no redirect');
    h = await fetch(pix, { headers: UA }); let buf = Buffer.from(await h.arrayBuffer());
    ok(h.status === 200 && h.headers.get('content-type') === 'image/gif' && buf.length === 42 && /no-store/.test(h.headers.get('cache-control')), 'o.php: a 1x1 GIF, never cached');
    h = await fetch(pix.replace(/&s=[^&]+/, '&s=x'), { headers: UA }); buf = Buffer.from(await h.arrayBuffer()); ok(h.status === 200 && buf.length === 42, 'o.php with a bad signature: the same image (reveals nothing)');
    const ev = fs.readFileSync(path.join(DATA, 'ws', 'demo', 'track', 'events.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(e => e.id === G.first.id);
    ok(ev.filter(e => e.t === 'open').length === 2 && ev.filter(e => e.t === 'click').length === 2, 'over HTTP: the good open and the good click were counted, the bad ones not (' + ev.map(e => e.t).join(',') + ')');
    ok(!/@|Mozilla|127\.0\.0\.1/.test(fs.readFileSync(path.join(DATA, 'ws', 'demo', 'track', 'events.jsonl'), 'utf8') + fs.readFileSync(path.join(DATA, 'ws', 'demo', 'track', 'sends.jsonl'), 'utf8')), 'the tracking files hold no address, browser string or IP');
    r = await call('tracking', null, { w: 'demo', days: 30 }); const T = r.j.stats;
    ok(r.j.ok && T.total.sent === G.n && T.total.opened > 0 && T.total.clicked > 0 && T.total.opened <= T.total.sent && Object.keys(T.auto).every(k => r.j.names[k]), 'the tracking answer: sent ' + T.total.sent + ', opened ' + T.total.opened + ', clicked ' + T.total.clicked + ', every automation named');
    const anyE = Object.values(T.auto)[0].emails[0]; ok(anyE.links.length >= 1 && 'clicks' in anyE.links[0] && 'people' in anyE.links[0] && !anyE.links.some(l => /stripe|u\.php/.test(l.url)), 'by email and link; pay and unsubscribe links are never in the list');
    ok((await call('tracking', null, { w: 'peak', days: 30 })).j.stats.total.sent === 0, 'Peak: nothing sent, nothing counted');
  }
  r = await call('save', { w: 'demo', a: 'welcome', s: 0, subject: 'Welcome aboard, {first_name}!', pre: v1.pre, blocks: v1.blocks });
  ok(r.j.ok && r.j.v === 2 && r.j.state === 'Shadow', 'saving the words of an Approved automation: version 2, and it goes back to Shadow');
  r = await call('save', { w: 'demo', a: 'welcome', s: 0, subject: 'Welcome aboard, {first_name}!', pre: v1.pre, blocks: v1.blocks }); ok(r.j.same, 'saving the same words again changes nothing');
  r = await call('restore', { w: 'demo', a: 'welcome', s: 0, v: 1 }); ok(r.j.ok && r.j.v === 3, 'Put this back: version 1 comes back as version 3');
  s = (await call('state', null, { w: 'demo' })).j; ok(s.automations.find(a => a.id === 'welcome').steps[0].versions[2].subject === v1.subject && /put back/.test(s.automations.find(a => a.id === 'welcome').hist.slice(-1)[0].what), 'the versions and the history');

  /* rules */
  const rem = s.automations.find(a => a.id === 'class-reminder');
  const rules = { name: rem.name, kind: 'opted-in', trigger: { type: 'class_booked', category: 'Intro class' }, audience: rem.audience, exit: rem.exit, once: 'anchor', dailyMax: 0, steps: rem.steps.map(x => ({ when: x.when, service: x.service })) };
  r = await call('rules', { w: 'demo', a: 'class-reminder', rules, dry: 1 }); ok(r.j.ok && typeof r.j.week.people === 'number' && r.j.week.people >= 1, 'Check the count: would match ' + r.j.week?.people + ' this week, not saved');
  r = await call('rules', { w: 'demo', a: 'class-reminder', rules: { ...rules, trigger: { type: 'class_booked', category: 'No such class' } }, dry: 1 }); ok(r.j.week.people === 0, 'a category nobody books matches nobody');
  r = await call('rules', { w: 'demo', a: 'class-reminder', rules: { ...rules, once: 'sometimes' } }); ok(r.status === 400, 'a bad once-rule is refused');
  r = await call('rules', { w: 'demo', a: 'class-reminder', rules: { ...rules, kind: 'cold' } }); ok(r.j.ok, 'an automation can be marked cold outreach');
  r = await call('rules', { w: 'demo', a: 'class-reminder', rules }); ok(r.j.ok, 'and back to opted-in');

  /* states */
  r = await call('state-to', { w: 'demo', a: 'birthday', to: 'Shadow' }); ok(r.j.ok, 'Draft -> Shadow');
  r = await call('state-to', { w: 'demo', a: 'birthday', to: 'Awaiting approval' }); ok(r.j.ok, 'Shadow -> Awaiting approval with [bracket] blanks still in it (14 Dec 2026: blanks only stop Approve)');
  r = await call('state-to', { w: 'demo', a: 'birthday', to: 'Approved' }); ok(r.status === 409 && /fill in the \d+ blanks? first/.test(r.j.error), 'and Approve is refused while they remain: ' + r.j.error);
  ok((await call('state-to', { w: 'demo', a: 'birthday', to: 'Draft' })).j.ok && (await call('state-to', { w: 'demo', a: 'birthday', to: 'Shadow' })).j.ok, 'back to Shadow for what follows');
  r = await call('state-to', { w: 'demo', a: 'review', to: 'Awaiting approval' }); ok(r.j.ok, 'Shadow -> Awaiting approval');
  r = await call('state-to', { w: 'demo', a: 'review', to: 'Shadow' }); ok(r.status === 400, 'asking for changes needs a comment');
  r = await call('state-to', { w: 'demo', a: 'review', to: 'Shadow', note: 'Shorter, please.' }); ok(r.j.ok, 'ask for changes, with a comment');
  await call('state-to', { w: 'demo', a: 'review', to: 'Awaiting approval' });
  r = await call('state-to', { w: 'demo', a: 'review', to: 'Approved' }); ok(r.j.ok, 'the owner approves where the workspace allows it (Demo club)');
  r = await call('state-to', { w: 'demo', a: 'review', to: 'Live' }); ok(r.status === 409 && /Nothing sends/.test(r.j.error) && r.j.why.length > 0, 'Live is refused: automations do not send in this build');
  ok(P.automations.find(a => a.id === 'google-review').state === 'Shadow', 'Peak: the automations run in Shadow since the connection');
  r = await call('state-to', { w: 'peak', a: 'google-review', to: 'Awaiting approval' }); ok(r.status === 409 && /DRAFT|bracket/.test(r.j.error), 'Peak: the DRAFT placeholder words block approval');
  r = await call('pause', { w: 'demo', a: 'review', paused: true }); ok(r.j.paused === true, 'pause');
  r = await call('comment', { w: 'demo', a: 'review', text: 'Looks good.' }); ok(r.j.ok, 'comment');
  r = await call('create', { w: 'demo', template: 'win-back', name: 'Second win-back' }); ok(r.j.ok && r.j.id === 'second-win-back', 'a new automation from a template');
  r = await call('remove', { w: 'demo', a: 'second-win-back' }); ok(r.j.ok && fs.readdirSync(path.join(DATA, 'ws', 'demo', 'removed')).length === 1, 'removing a Draft keeps a copy');
  r = await call('remove', { w: 'demo', a: 'review' }); ok(r.status === 409, 'only a Draft can be removed');

  /* settings and sending */
  r = await call('settings', { w: 'demo', settings: { brand: { colors: { button: '#23C5E2', buttonText: '#FFFFFF' } } } }); ok(r.status === 400 && /contrast/.test(r.j.error), 'white on cyan fails the contrast check and is refused');
  r = await call('settings', { w: 'demo', settings: { sending: { coldAdapter: 'ses' } } }); ok(r.status === 400 && /never use Amazon SES/.test(r.j.error), 'SES as the cold-outreach sender is refused');
  r = await call('settings', { w: 'demo', settings: { sending: { adapter: 'ses', fromEmail: 'hello@mail.demo.example', domain: 'mail.demo.example' } } }); ok(r.j.ok, 'SES chosen for opted-in email, with a domain');
  s = (await call('state', null, { w: 'demo' })).j; ok(s.sending.dns.length === 3 && s.sending.missing.some(x => /aws-ses\.json/.test(x)) && s.sending.sesKey === false, 'the DNS checklist, and "no AWS key file"');
  r = await call('sendswitch', { w: 'demo', on: true }); ok(r.status === 409 && /AWS key/.test(r.j.error), 'sending cannot be switched on without the key file');
  r = await call('settings', { w: 'demo', settings: { address: '' } }); s = (await call('state', null, { w: 'demo' })).j;
  ok(s.automations.find(a => a.id === 'new-account').blockers.some(x => /postal address/.test(x)), 'no postal address: approval blocked'); await call('settings', { w: 'demo', settings: { address: '100 Example Street, Springfield, CO 80000 (made up)' } });
  r = await call('suppress', { w: 'demo', emails: 'One@Example.com, two@example.com; not-an-address', why: 'unsubscribed in the old system' });
  ok(r.j.added === 2 && !fs.readFileSync(path.join(DATA, 'ws', 'demo', 'suppress.json'), 'utf8').toLowerCase().includes('one@example.com'), 'addresses pasted onto the list are kept as fingerprints');
  r = await call('wson', { w: 'demo', on: true }); ok(r.j.ok && r.j.on === true, 'the owner can switch a workspace on and off');

  /* the shadow readout */
  r = await call('shadow', null, { w: 'demo' }); ok(r.j.ok && Array.isArray(r.j.rows) && r.j.rows.every(x => !/@example\.com$/.test(x.email) || x.email.includes('•••')), 'the readout: rows with masked addresses only');
  ok(Object.keys(r.j.compare).length > 0, 'the readout compares with the old system\'s sends');
  r = await call('shadow', null, { w: 'peak' }); ok(r.j.ok && r.j.on === true && !JSON.stringify(r.j).includes('pat@example.com'), 'Peak: the shadow runs, and the readout holds no full address');

  /* unsubscribe page and brand images */
  const pv = (await call('preview', { w: 'demo', a: 'welcome', s: 0, subject: 'x', blocks: [] })).j;
  const uurl = pv.headers['List-Unsubscribe'].match(/<(https:[^>]+)>/)[1].replace('https://traverseplatforms.com', 'http://127.0.0.1:' + PORT);
  let u = await fetch(uurl); ok(u.status === 200 && /<form method="post">/.test(await u.text()), 'unsubscribe: GET shows a button and changes nothing');
  const before = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'demo', 'suppress.json'), 'utf8'));
  u = await fetch(uurl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  const after = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'demo', 'suppress.json'), 'utf8'));
  ok(u.status === 200 && Object.keys(after.ids).length === Object.keys(before.ids).length + 1, 'unsubscribe: a one-click POST puts them on the list at once');
  ok((await fetch(uurl.replace(/.{3}$/, 'zzz'))).status === 404, 'a changed unsubscribe link is refused');
  { /* 4 Dec 2026: an account already on the list for another reason still gets its address put on when it unsubscribes by the link */
    const sf = path.join(DATA, 'ws', 'demo', 'suppress.json'), wsj = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'demo', 'workspace.json'), 'utf8')), s2 = wsj.samples[1];
    const pv2 = (await call('preview', { w: 'demo', a: 'welcome', s: 0, subject: 'x', blocks: [], sample: s2.id })).j;
    const u2 = pv2.headers['List-Unsubscribe'].match(/<(https:[^>]+)>/)[1].replace('https://traverseplatforms.com', 'http://127.0.0.1:' + PORT);
    const b2 = JSON.parse(fs.readFileSync(sf, 'utf8')); b2.ids[s2.id] = { why: 'bounced in the old system', src: 'test', at: 1 }; fs.writeFileSync(sf, JSON.stringify(b2));
    const one = () => fetch(u2, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
    const r2 = await one(), a2 = JSON.parse(fs.readFileSync(sf, 'utf8'));
    ok(u2 !== uurl && r2.status === 200 && Object.keys(a2.emails).length === Object.keys(b2.emails).length + 1 && a2.ids[s2.id].why === 'bounced in the old system', 'unsubscribe: the address goes on too when the account was already on the list (its first reason kept)');
    await one(); const a3 = JSON.parse(fs.readFileSync(sf, 'utf8'));
    ok(Object.keys(a3.emails).length === Object.keys(a2.emails).length && Object.keys(a3.ids).length === Object.keys(a2.ids).length, 'unsubscribe: pressing it again adds nothing');
  }
  { /* 4 Dec 2026: Amazon's address for bounces and complaints, from outside: a bad certificate address is turned away before anything is
       fetched or kept (nothing here reaches Amazon: every one is refused first) */
    const se = BASE + 'ses-events.php', post = (b) => fetch(se, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: typeof b === 'string' ? b : JSON.stringify(b) });
    ok((await fetch(se)).status === 405, 'ses-events: a GET is refused');
    ok((await post('not json')).status === 403 && (await post({ Type: 'Notification', TopicArn: 'arn:aws:sns:us-east-2:999999999999:someone-else', Message: '{}', MessageId: 'x', Timestamp: 'x', Signature: 'eA==', SigningCertURL: 'https://sns.us-east-2.amazonaws.com/x.pem' })).status === 403, 'ses-events: junk and another topic\'s message are refused');
    const ours = { Type: 'Notification', TopicArn: 'arn:aws:sns:us-east-2:154648810708:traverse-ses-events', Message: JSON.stringify({ eventType: 'Complaint', complaint: { complainedRecipients: [{ emailAddress: 'victim@example.com' }] }, mail: { tags: { ws: ['demo'] } } }), MessageId: 'x', Timestamp: 'x', Signature: 'eA==' };
    const sup0 = fs.readFileSync(path.join(DATA, 'ws', 'demo', 'suppress.json'), 'utf8');
    for (const cu of ['https://evil.example.com/x.pem', 'https://sns.us-east-2.amazonaws.com@evil.example.com/x.pem', 'https://sns.us-east-2.amazonaws.com/x.pem?n=1', 'http://sns.us-east-2.amazonaws.com/x.pem', 'file:///etc/passwd', ''])
      ok((await post({ ...ours, SigningCertURL: cu })).status === 403, 'ses-events: our topic\'s name with a certificate from ' + (cu || 'nowhere') + ' is refused');
    ok((await post('x'.repeat(300000))).status === 403, 'ses-events: an oversized body is refused');
    ok(fs.readFileSync(path.join(DATA, 'ws', 'demo', 'suppress.json'), 'utf8') === sup0 && !fs.existsSync(path.join(DATA, 'sns-certs')) && !fs.existsSync(path.join(DATA, 'ses-events.jsonl')), 'ses-events: none of that suppressed anyone, fetched a certificate or wrote a line');
  }
  const lg = await fetch(BASE + 'a.php?w=peak&f=peak-logo-fit-black.png'); ok(lg.status === 200 && lg.headers.get('content-type') === 'image/png', 'brand images: the workspace\'s logo');
  ok((await fetch(BASE + 'a.php?w=peak&f=..%2Fworkspace.json')).status === 404 && (await fetch(BASE + 'a.php?w=peak&f=workspace.json')).status === 404, 'brand images: nothing but image files');

  /* the user and role model: a client user signs in with their own code and sees only their workspace */
  const add = (id, name) => spawnSync('php', [path.join(AUTO, 'cli.php'), 'adduser', id, name], { input: 'CLIENTCODE' + id.toUpperCase() + '9999' });
  const a1 = add('ed', 'Eddie Editor'); ok(a1.status === 0 && !a1.stdout.toString().includes('CLIENTCODE'), 'adduser keeps the code hashed and never prints it');
  add('ap', 'Ada Approver'); add('vw', 'Val Viewer');
  for (const [id, role] of [['ed', 'editor'], ['ap', 'approver'], ['vw', 'viewer']]) spawnSync('php', [path.join(AUTO, 'cli.php'), 'role', id, 'peak', role]);
  ok(!fs.readFileSync(path.join(DATA, 'users.json'), 'utf8').includes('CLIENTCODE'), 'users.json holds hashes only');
  const login = async id => { const x = await fetch(BASE + 'api.php?action=signin', { method: 'POST', headers: { 'X-OB': '1' }, body: JSON.stringify({ code: 'CLIENTCODE' + id.toUpperCase() + '9999' }) }); return (x.headers.get('set-cookie') || '').split(';')[0]; };
  const ed = await login('ed'), ap = await login('ap'), vw = await login('vw');
  ok(ed.startsWith('oauto=') && ap && vw, 'client users sign in with their own codes');
  ok((await fetch(BASE + 'api.php?action=signin', { method: 'POST', headers: { 'X-OB': '1' }, body: '{"code":"WRONGWRONGWRONG"}' })).status === 401, 'a wrong code: 401');
  { /* 5 Dec 2026 (Matthew: "saying outbox code doesnt work for me"): Matthew's Outbox code typed in Automations' own box signs him into Outbox */
    const mx = await fetch(BASE + 'api.php?action=signin', { method: 'POST', headers: { 'X-OB': '1' }, body: JSON.stringify({ code: 'OUTBOXTEST12' }) });
    const mj = (mx.headers.get('set-cookie') || '').split(';')[0];
    const ms = mj.startsWith('outbox=') ? (await call('state', null, { w: 'demo' }, mj)).j : null;
    ok(mx.status === 200 && mj.startsWith('outbox=') && ms && ms.ok && ms.me.super, 'Matthew\u2019s Outbox code works in the Automations box too (an Outbox sign-in)');
  }
  { /* 4 Dec 2026: the wrong-tries file drops places not seen for 15 minutes, and keeps the one just counted */
    const tf = path.join(DATA, 'tries.json'), T0 = JSON.parse(fs.readFileSync(tf, 'utf8')), mineIp = Object.keys(T0)[0];
    fs.writeFileSync(tf, JSON.stringify({ ...T0, '203.0.113.9': [Math.floor(Date.now() / 1000) - 5000], '203.0.113.10': [] }));
    await fetch(BASE + 'api.php?action=signin', { method: 'POST', headers: { 'X-OB': '1' }, body: '{"code":"WRONGWRONGWRONG"}' });
    const T1 = JSON.parse(fs.readFileSync(tf, 'utf8'));
    ok(Object.keys(T1).join() === mineIp && T1[mineIp].length === T0[mineIp].length + 1, 'wrong tries: old places are dropped from the file, the fresh ones kept and counted');
  }
  let m = (await call('me', null, {}, ed)).j; ok(m.workspaces.length === 1 && m.workspaces[0].id === 'peak' && m.workspaces[0].role === 'editor', 'the editor sees only Peak');
  ok((await call('state', null, { w: 'demo' }, ed)).status === 404, 'and not the Demo club');
  ok((await call('state-to', { w: 'peak', a: 'google-review', to: 'Approved' }, {}, ed)).status === 409, 'an editor cannot approve');
  ok((await call('settings', { w: 'peak', settings: { name: 'x' } }, {}, ed)).status === 403, 'an editor cannot change Settings');
  ok((await call('sendswitch', { w: 'peak', on: true }, {}, ed)).status === 403, 'nobody but Matthew can touch the sending switch');
  ok((await call('save', { w: 'peak', a: 'google-review', s: 0, subject: 'x', blocks: [] }, {}, vw)).status === 403, 'a viewer cannot edit');
  const pst = (await call('state', null, { w: 'peak' }, ap)).j; ok(pst.ok && pst.me.can.approve === true && pst.me.can.edit === false && pst.sending.canSwitch === false, 'the approver can approve, cannot edit, cannot switch sending');
  ok((await call('bnew', { w: 'peak' }, {}, vw)).status === 403, 'a viewer cannot start a newsletter');
  r = await call('bstate', { w: 'peak', b: BID, to: 'Approved' }, {}, ap); ok(r.j.ok && r.j.state === 'Approved', 'Peak\'s approver approves the newsletter');
  r = await call('bsend', { w: 'peak', b: BID }, {}, ap); ok(r.status === 409 && /Nothing was sent/.test(r.j.error) && /stays approved/.test(r.j.error), 'Send is refused: nothing was sent, and it stays approved');
  { const bj = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'blasts.json'), 'utf8')).blasts.find(b => b.id === BID);
    ok(bj.state === 'Approved' && bj.approved.by === 'Ada Approver' && bj.approved.count === 3 && bj.sends.length === 1 && /refused/.test(bj.sends[0].result) && bj.hist.some(h => /refused/.test(h.what)), 'the history keeps the approval (who, version, count) and the refused send'); }
  r = await call('baud', { w: 'peak', b: BID, audience: { who: 'consent' } }); ok(r.j.ok && r.j.state === 'Draft', 'changing the audience of an approved newsletter sends it back to Draft');
  spawnSync('php', [path.join(AUTO, 'cli.php'), 'role', 'ap', 'peak', 'owner']);
  ok((await call('sendswitch', { w: 'peak', on: false }, {}, ap)).status === 403, 'even a client owner cannot touch the sending switch');
  /* view only (5 Dec 2026 night, Matthew: "remove the coming soon, let them have view and read only access to the post and emails"): a viewer
     reads everything in its workspace and changes nothing, not even a comment; the Peak home screen's handoff makes such a viewer on Peak */
  {
    const crypto = await import('node:crypto');
    const files = () => ['automations.json', 'workspace.json', 'blasts.json', 'suppress.json', 'log.jsonl'].map(f => { try { return fs.readFileSync(path.join(DATA, 'ws', 'peak', f), 'utf8') } catch { return '' } }).join('|');
    const WRITES = [['comment', { a: 'google-review', text: 'x' }], ['bcomment', { b: BID, text: 'x' }], ['save', { a: 'google-review', s: 0, subject: 'x', blocks: [] }], ['restore', { a: 'google-review', s: 0, v: 1 }],
      ['rules', { a: 'google-review', rules: {} }], ['state-to', { a: 'google-review', to: 'Awaiting approval' }], ['state-to', { a: 'google-review', to: 'Approved' }], ['pause', { a: 'google-review', paused: true }],
      ['create', { template: 'x' }], ['remove', { a: 'google-review' }], ['settings', { settings: { name: 'x' } }], ['wson', { on: false }], ['sendswitch', { on: true }], ['suppress', { emails: 'a@b.co' }],
      ['csv', { csv: 'email\na@b.co' }], ['bnew', {}], ['bcopy', { b: BID }], ['bsave', { b: BID, subject: 'x', blocks: [] }], ['brestore', { b: BID, v: 1 }], ['baud', { b: BID, audience: { who: 'consent' } }],
      ['bstate', { b: BID, to: 'Awaiting approval' }], ['bsend', { b: BID }], ['bremove', { b: BID }], ['tick', {}], ['nosuchaction', {}]];
    const allRefused = async (ck) => { const no = []; for (const [a, b] of WRITES) { const x = await call(a, { w: 'peak', ...b }, {}, ck); if (x.status !== 403) no.push(a + ' ' + x.status); } return no; };
    const f0 = files();
    let no = await allRefused(vw);
    ok(!no.length && files() === f0, 'a viewer: every change is 403 (comment, words, rules, approve, pause, settings, switches, the suppression list, newsletters, Send, tick) and nothing on disk changed' + (no.length ? ' NOT: ' + no.join(', ') : ''));
    const vs = (await call('state', null, { w: 'peak' }, vw)).j;
    ok(vs.ok && vs.me.role === 'viewer' && Object.values(vs.me.can).every(x => x === false) && vs.automations.length === 39 && (await call('preview', { w: 'peak', a: 'google-review', s: 0, subject: 'x', blocks: [] }, {}, vw)).j.ok, 'a viewer reads the workspace (35 automations) and can preview, and every "can" is false, comment included');
    /* the handoff */
    fs.mkdirSync(path.join(R, 'peak-handoff'), { recursive: true }); const KEY = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(path.join(R, 'peak-handoff', 'handoff.key'), KEY, { mode: 0o600 });
    const b64 = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), now = () => Math.floor(Date.now() / 1000);
    const tok = (over = {}, key = KEY) => { const p = b64(JSON.stringify({ v: 1, app: 'emails', name: 'Tyler Test', role: 'viewer', scope: 'peak', iat: now(), exp: now() + 60, n: crypto.randomBytes(16).toString('hex'), ...over })); return p + '.' + b64(crypto.createHmac('sha256', key).update('peak-handoff|' + p).digest()); };
    const hand = async (h, method = 'POST') => { const r = await fetch(BASE + 'api.php?action=handoff', method === 'POST' ? { method, body: new URLSearchParams({ h }), redirect: 'manual' } : { redirect: 'manual' });
      const sc = r.headers.get('set-cookie') || ''; return { status: r.status, loc: r.headers.get('location') || '', cookie: sc.startsWith('oauto=') ? sc.split(';')[0] : '', text: await r.text() }; };
    const sesN = () => Object.keys(JSON.parse(fs.readFileSync(path.join(DATA, 'sessions.json'), 'utf8'))).length, s0 = sesN(), bad = [];
    for (const [what, h] of [['tampered', tok().slice(0, -2) + 'AA'], ['another key', tok({}, 'f'.repeat(64))], ['expired', tok({ iat: now() - 120, exp: now() - 1 })], ['too long', tok({ exp: now() + 3600 })], ['role owner', tok({ role: 'owner' })],
      ['role editor', tok({ role: 'editor' })], ['scope demo', tok({ scope: 'demo' })], ['app posts', tok({ app: 'posts' })], ['no name', tok({ name: '' })], ['empty', ''], ['junk', 'abc.def']]) {
      const x = await hand(h); if (x.status !== 403 || x.cookie) bad.push(what + ' ' + x.status);
    }
    ok(!bad.length && sesN() === s0, 'a bad handoff opens nothing (403, no sign-in): tampered, another key, expired, too long, role owner/editor, scope demo, app posts, no name, empty, junk' + (bad.length ? ' NOT: ' + bad.join(', ') : ''));
    ok((await hand('', 'GET')).status === 405, 'a handoff only comes as a form POST (GET: 405)');
    const H1 = tok(), g1 = await hand(H1);
    ok(g1.status === 303 && g1.loc === '/outbox-092b0f/?w=peak#/automations' && g1.cookie.startsWith('oauto='), 'a good handoff: signed in, straight to Peak\'s automations on the one Emails page (303)');
    const g2 = await hand(H1); ok(g2.status === 403 && !g2.cookie && /already used/.test(g2.text), 'the same handoff again: refused (used once)');
    const hc = g1.cookie, hm = (await call('me', null, {}, hc)).j;
    ok(hm.ok && hm.me.name === 'Tyler Test' && !hm.me.super && hm.workspaces.length === 1 && hm.workspaces[0].id === 'peak' && hm.workspaces[0].role === 'viewer', 'the handoff session: Tyler Test, viewer on Peak, no other workspace');
    ok((await call('state', null, { w: 'demo' }, hc)).status === 404 && (await call('state', null, { w: 'traverse' }, hc)).status === 404, 'other workspaces: 404');
    const hs = (await call('state', null, { w: 'peak' }, hc)).j; ok(hs.ok && hs.me.role === 'viewer' && Object.values(hs.me.can).every(x => x === false), 'Peak: reads it, every "can" false');
    ok((await call('daily', null, { w: 'peak' }, hc)).j.ok && (await call('log', null, { w: 'peak' }, hc)).j.ok, 'Status and the activity log read fine');
    const f1 = files(); no = await allRefused(hc);
    ok(!no.length && files() === f1, 'the handoff viewer: every change is 403, nothing on disk changed' + (no.length ? ' NOT: ' + no.join(', ') : ''));
    ok(!fs.readFileSync(path.join(DATA, 'users.json'), 'utf8').includes('Tyler Test'), 'no user record is made for it (the session carries the viewer role)');
    /* 9 Dec 2026 (Matthew: Nneka and Cammie "full" in Member emails, the rest view; nobody but Matthew sees another company): the handoff's
       level. view = viewer (as above), full = editor on Peak and nothing else; any other level, or a role that doesn't match it, opens nothing */
    { const lv = (level, over = {}) => { const o = { level, ...over }; if (level !== 'view' && !('role' in over)) o.role = undefined; return tok(o); };
      const bad2 = []; for (const [what, h] of [['level owner', lv('owner')], ['level draft (Posts only)', lv('draft')], ['level approve', lv('approve')], ['level full + role viewer', lv('full', { role: 'viewer' })], ['level full + role owner', lv('full', { role: 'owner' })], ['level view + role editor', lv('view', { role: 'editor' })], ['level full, scope demo', lv('full', { scope: 'demo' })]]) {
        const x = await hand(h); if (x.status !== 403 || x.cookie) bad2.push(what + ' ' + x.status); }
      ok(!bad2.length, 'a handoff level the app doesn\'t know, or a role beside it that doesn\'t match, opens nothing (403): owner, draft, approve, full+viewer, full+owner, view+editor, full on demo' + (bad2.length ? ' NOT: ' + bad2.join(', ') : ''));
      const gv = await hand(lv('view', { name: 'View Level' })), vc = gv.cookie, vm = (await call('me', null, {}, vc)).j;
      ok(gv.status === 303 && vm.workspaces.length === 1 && vm.workspaces[0].role === 'viewer', 'level view: viewer on Peak, as before');
      const gf = await hand(lv('full', { name: 'Nneka Test' })), fc = gf.cookie, fm = (await call('me', null, {}, fc)).j;
      ok(gf.status === 303 && fm.ok && fm.me.name === 'Nneka Test' && !fm.me.super && fm.workspaces.length === 1 && fm.workspaces[0].id === 'peak' && fm.workspaces[0].role === 'editor', 'level full: editor on Peak, no other workspace');
      ok((await call('state', null, { w: 'demo' }, fc)).status === 404 && (await call('state', null, { w: 'traverse' }, fc)).status === 404, 'level full: every other workspace is still 404');
      const fs1 = (await call('state', null, { w: 'peak' }, fc)).j;
      ok(fs1.ok && fs1.me.role === 'editor' && fs1.me.can.edit === true && fs1.me.can.approve === false && fs1.me.can.settings === false && fs1.me.can.sendswitch === false, 'level full on Peak: can edit, never approve, settings or the send switch');
      const cr = await call('create', { w: 'peak', template: 'win-back', name: 'Expo league welcome (test)' }, {}, fc);
      ok(cr.j.ok && !!cr.j.id, 'level full: adds an automation on Peak (Nneka: automations for expos and leagues)');
      const fz = files(); const refused = []; for (const [a, b] of [['settings', { settings: { name: 'x' } }], ['sendswitch', { on: true }], ['wson', { on: false }], ['state-to', { a: cr.j.id, to: 'Approved' }], ['tick', {}]]) { const x = await call(a, { w: 'peak', ...b }, {}, fc); if (x.status !== 403 && !(a === 'state-to' && x.status === 409)) refused.push(a + ' ' + x.status); }
      ok(!refused.length && files() === fz, 'level full: the Peak settings, the switches, approving and the daily run stay refused' + (refused.length ? ' NOT: ' + refused.join(', ') : ''));
      ok((await call('remove', { w: 'peak', a: cr.j.id }, {}, fc)).j.ok, 'and it can take its own draft away again');
      ok(!fs.readFileSync(path.join(DATA, 'users.json'), 'utf8').includes('Nneka Test'), 'no user record for a full handoff either'); }
    /* 17 Dec 2026 (Cammie asked J.A.R.V.I.S. for the slogan logo at the bottom of every email; Matthew: "yes go ahead and swap it in. Allow
       her the abulity to change the brand kit please"): Cammie (full) edits the brand kit and adds logo files; nobody else below owner does;
       the tagline image goes under every email; the dark tagline band comes out of each email as a new version. */
    { const cc = (await hand(tok({ level: 'full', role: undefined, name: 'Cammie' }))).cookie, nc = (await hand(tok({ level: 'full', role: undefined, name: 'Nneka Test' }))).cookie;
      const cs = (await call('state', null, { w: 'peak' }, cc)).j, ns = (await call('state', null, { w: 'peak' }, nc)).j;
      ok(cs.me.can.brand === true && cs.me.can.settings === false && cs.me.can.sendswitch === false && ns.me.can.brand === false && (await call('state', null, { w: 'peak' })).j.me.can.brand === true, 'brand kit: Cammie and Matthew may change it; Nneka Test (also full) may not; Cammie still has no Settings or send switch');
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
      const up = async (ck, body, name) => { const r = await fetch(BASE + 'api.php?' + new URLSearchParams({ action: 'brandasset', w: 'peak', name }), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-OB': '1', Cookie: ck }, body }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
      const wsF = path.join(DATA, 'ws', 'peak', 'workspace.json'), auF = path.join(DATA, 'ws', 'peak', 'automations.json'), keepWs = fs.readFileSync(wsF, 'utf8'), keepAu = fs.readFileSync(auF, 'utf8');   /* put back at the end: later checks use Peak as it was */
      const assetsDir = path.join(DATA, 'ws', 'peak', 'assets'), before = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).length : 0;
      ok((await up(nc, png, 'x.png')).status === 403 && (await up(hc, png, 'x.png')).status === 403 && (await up('', png, 'x.png')).status === 401, 'adding a logo file: Nneka Test and Tyler (view) 403, signed out 401');
      ok((await up(cc, Buffer.from('<?php echo 1;'), 'evil.php')).status === 415 && (fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).length : 0) === before, 'not a picture: 415, nothing kept');
      let u = await up(cc, png, 'Peak Slogan Black.png'); const u2 = await up(cc, png, 'Peak Slogan Black.png');
      ok(u.j.ok && u.j.file === 'peak-slogan-black.png' && u2.j.file === 'peak-slogan-black-2.png' && fs.existsSync(path.join(assetsDir, 'peak-slogan-black.png')), 'Cammie adds the logo file: a clean name, never over another (' + u.j.file + ', ' + u2.j.file + ')');
      ok((await call('brandkit', { w: 'peak', brand: { taglineImg: 'nope.png' } }, {}, cc)).status === 400 && (await call('brandkit', { w: 'peak', brand: { taglineImg: 'peak-slogan-black.png' } }, {}, nc)).status === 403, 'brand kit: a file that is not there 400; Nneka Test 403');
      const fz = files(); ok((await call('settings', { w: 'peak', settings: { brand: { taglineImg: 'peak-slogan-black.png' } } }, {}, cc)).status === 403 && files() === fz, 'Cammie still cannot use the owner\'s Settings save');
      const bk = await call('brandkit', { w: 'peak', brand: { taglineImg: 'peak-slogan-black.png', tagline: 'Learn. Play. CONNECT. Belong.' } }, {}, cc), W1 = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'workspace.json'), 'utf8'));
      ok(bk.j.ok && W1.brand.taglineImg === 'peak-slogan-black.png' && W1.brand.tagline === 'Learn. Play. CONNECT. Belong.' && fs.readFileSync(path.join(DATA, 'ws', 'peak', 'log.jsonl'), 'utf8').includes('"by":"Cammie","what":"brand kit saved'), 'Cammie saves the brand kit (logged under her name)');
      ok((await call('brandkit', { w: 'peak', brand: { colors: { button: '#FFFFFF', buttonText: '#FFFFFF' } } }, {}, cc)).status === 400, 'the contrast check still holds for her');
      /* 17 Dec 2026 (Matthew: "give nneka and tyler the ability to change brand kit as well"): Nneka (full = editor) and Tyler (view only) by
         their exact names; Tyler's view-only sign-in may save the brand kit and add a logo file, and still nothing else */
      { const nk = (await hand(tok({ level: 'full', role: undefined, name: 'Nneka' }))).cookie, ty = (await hand(tok({ level: 'view', name: 'Tyler' }))).cookie;
        const ts = (await call('state', null, { w: 'peak' }, ty)).j, nks = (await call('state', null, { w: 'peak' }, nk)).j;
        ok(ts.me.role === 'viewer' && ts.me.can.brand === true && ts.me.can.edit === false && ts.me.can.comment === false && nks.me.role === 'editor' && nks.me.can.brand === true && nks.me.can.settings === false, 'Nneka (editor) and Tyler (view only) may change the brand kit; Tyler still cannot edit or comment');
        ok((await call('brandkit', { w: 'peak', brand: { signoff: '— The Peak Team (Tyler)' } }, {}, ty)).j.ok && JSON.parse(fs.readFileSync(wsF, 'utf8')).brand.signoff === '— The Peak Team (Tyler)' && (await call('brandkit', { w: 'peak', brand: { signoff: '— The Peak Pickleball Team' } }, {}, nk)).j.ok, 'Tyler saves the brand kit; so does Nneka');
        const ty3 = await up(ty, png, 'tyler logo.png'); ok(ty3.j.ok && ty3.j.file === 'tyler-logo.png', 'Tyler adds a logo file'); fs.rmSync(path.join(assetsDir, 'tyler-logo.png'), { force: true });
        const fz2 = files(), no2 = []; for (const [a, b] of [['settings', { settings: { name: 'x' } }], ['comment', { a: 'payment-failed', s: 0, text: 'hi' }], ['create', { template: 'win-back' }], ['sendswitch', { on: true }]]) { const x = await call(a, { w: 'peak', ...b }, {}, ty); if (x.status !== 403) no2.push(a + ' ' + x.status); }
        ok(!no2.length && files() === fz2, 'Tyler: every other change still 403 (view only)' + (no2.length ? ' NOT: ' + no2.join(', ') : '')); }
      const cmpr = (await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 })).j;
      ok(cmpr.ok && /<img src="[^"]*a\.php\?w=peak&amp;f=peak-slogan-black\.png" alt="Learn\. Play\. CONNECT\. Belong\." width="260"/.test(cmpr.new.html) && !/font:600 13px[^>]*>Learn\. Play/.test(cmpr.new.html), 'the email: the tagline image under it, centred, the words as its alt; no tagline text line');
      ok(/<img src="https?:\/\/[^"]*a\.php\?w=peak&amp;f=peak-slogan-black\.png"/.test(cmpr.new.html), 'the side by side: the tagline image has its full address, so the preview frame shows it (31 Dec: it showed broken)');
      /* the band in an email's own HTML: tagline-image takes it out as a new version (an Approved automation back to waiting) */
      const af = path.join(DATA, 'ws', 'peak', 'automations.json'), AJ = JSON.parse(fs.readFileSync(af, 'utf8')), ba = AJ.automations.find(a => a.id === 'birthday'), st0 = ba.steps[0], cur = st0.versions[st0.versions.length - 1];
      const band = '<tr><td style="background:#231F20;padding:22px 20px;border-radius:0 0 12px 12px;font:800 16px/1.4 Inter;color:#FFFFFF">Learn. Play. CONNECT. <span style="color:#23C5E2">Belong.</span></td></tr>\n';
      st0.versions.push({ ...cur, v: cur.v + 1, design: 'full', blocks: [{ t: 'html', html: '<table><tr><td>Happy birthday</td></tr>' + band + '</table>' }] }); ba.state = 'Approved'; fs.writeFileSync(af, JSON.stringify(AJ));
      const dry = spawnSync('php', [path.join(AUTO, 'cli.php'), 'tagline-image', 'peak', 'peak-slogan-black.png', '--dry']);
      ok(dry.status === 0 && /DRY: .* band taken out of 1 emails/.test(dry.stdout) && fs.readFileSync(af, 'utf8') === JSON.stringify(AJ), '--dry: counts, changes nothing');
      const run = spawnSync('php', [path.join(AUTO, 'cli.php'), 'tagline-image', 'peak', 'peak-slogan-black.png', '--by', 'Matthew Sharpe']), A2 = JSON.parse(fs.readFileSync(af, 'utf8')).automations.find(a => a.id === 'birthday'), n2 = A2.steps[0].versions.slice(-1)[0];
      ok(run.status === 0 && n2.v === cur.v + 2 && !/CONNECT/.test(n2.blocks[0].html) && /Happy birthday/.test(n2.blocks[0].html) && A2.steps[0].versions.length === st0.versions.length + 1 && A2.state === 'Awaiting approval' && /tagline band taken out/.test(A2.hist.slice(-1)[0].what), 'tagline-image: the band out as a new version (the one before kept), Approved back to waiting');
      ok(/band taken out of 0 emails/.test(spawnSync('php', [path.join(AUTO, 'cli.php'), 'tagline-image', 'peak', 'peak-slogan-black.png']).stdout), 'a second run finds nothing to change');
      fs.writeFileSync(wsF, keepWs); fs.writeFileSync(auF, keepAu); for (const f of ['peak-slogan-black.png', 'peak-slogan-black-2.png']) fs.rmSync(path.join(assetsDir, f), { force: true }); }
    /* 10 Dec 2026 (peak-email-approve; Matthew: "In the approval sectin for the patch retention show the name of the email. And when it gets
       clicked have a side by side comparison with the old version against the new version. allow Cammie to approve or decline and then allow
       her to make notes and changes to the email"; and: everything for Cammie or Tyler stays hidden until he reviews it). The comparison is
       Matthew's; Cammie (full handoff = editor on Peak) gets it, and approve, only while Matthew's own login has switched it on. */
    { const gc = await hand(tok({ level: 'full', role: undefined, name: 'Cammie' })), cc = gc.cookie, rtf = path.join(DATA, 'ws', 'peak', 'review-team.json');
      ok(gc.status === 303 && !fs.existsSync(rtf), 'Cammie signs in from the Peak home screen (full = editor); no switch file: OFF');
      let cs = (await call('state', null, { w: 'peak' }, cc)).j;
      ok(cs.ok && cs.me.role === 'editor' && cs.me.can.approve === false && cs.review.ok === false && !('on' in cs.review) && !('team' in cs.review), 'switch off: Cammie has no comparison and cannot approve, and is not told about the switch');
      ok((await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc)).status === 403, 'switch off: the comparison answers 403 to Cammie');
      ok((await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, '')).status === 401, 'signed out: 401');
      ok((await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, hc)).status === 403, 'Tyler (view only): 403');
      const ms = (await call('state', null, { w: 'peak' })).j;
      ok(ms.review.ok === true && ms.review.on === false && ms.review.team.join() === 'Cammie,Tyler' && ms.review.mayFlip === true, 'Matthew: the comparison, and the switch (off, Cammie and Tyler, his own login may flip it)');
      ok((await call('reviewteam', { w: 'peak', on: true }, {}, cc)).status === 403 && !fs.existsSync(rtf), 'Cammie cannot switch it on');
      ok((await call('reviewteam', { w: 'peak', on: 'yes' })).status === 400 && (await call('reviewteam', { w: 'demo', on: true })).status === 404, 'only true or false, and only where a team is named');
      /* a second code on the same app (Claude Check's, 9 Dec) is not Matthew's own login; a session from before the second code was his */
      { const ch = path.join(R, 'outbox-data', 'code.hash'), h0 = fs.readFileSync(ch, 'utf8');
        const h2 = spawnSync('php', ['-r', 'echo password_hash("CLAUDECHECK12", PASSWORD_DEFAULT);']).stdout.toString(); fs.writeFileSync(ch, h0.trim() + '\n' + h2 + '\n');
        const sc = await fetch('http://127.0.0.1:' + PORT + '/outbox-092b0f/api.php?action=signin', { method: 'POST', headers: { 'X-OB': '1' }, body: JSON.stringify({ code: 'CLAUDECHECK12' }) }), cj = (sc.headers.get('set-cookie') || '').split(';')[0];
        const ccs = (await call('state', null, { w: 'peak' }, cj)).j;
        ok(cj.startsWith('outbox=') && ccs.me.super && ccs.review.mayFlip === false && (await call('reviewteam', { w: 'peak', on: true }, {}, cj)).status === 403 && !fs.existsSync(rtf), 'the second code (Claude Check) signs in, sees the comparison, but cannot flip the switch');
        const sf = path.join(R, 'outbox-data', 'sessions.json'), S = JSON.parse(fs.readFileSync(sf, 'utf8')), hk = k => crypto.createHash('sha256').update(k).digest('hex');
        S[hk('oldsession1')] = { at: Math.floor(Date.UTC(2026, 10, 20) / 1000), last: now() }; S[hk('newsession1')] = { at: Math.floor(Date.UTC(2026, 11, 9, 12) / 1000), last: now() }; fs.writeFileSync(sf, JSON.stringify(S));
        ok((await call('state', null, { w: 'peak' }, 'outbox=oldsession1')).j.review.mayFlip === true && (await call('state', null, { w: 'peak' }, 'outbox=newsession1')).j.review.mayFlip === false, 'a session without a code line: Matthew\'s if it began before the second code (9 Dec), else not');
        fs.writeFileSync(ch, h0); }
      /* an email ready for approval: Matthew gives payment-failed clean words (v2) and sends it for approval */
      const pf = ms.automations.find(a => a.id === 'payment-failed'), v1 = pf.steps[0].versions[0];
      let r = await call('save', { w: 'peak', a: 'payment-failed', s: 0, subject: 'Your Peak payment didn’t go through', pre: 'A quick fix at the front desk or online.', blocks: [{ t: 'text', h: true, v: 'Your payment didn’t go through' }, { t: 'text', v: 'Hi {first_name},\n\nPlease update your card in CourtReserve, or call (719) 377-4725.' }] });
      ok(r.j.ok && r.j.v === v1.v + 1, 'Matthew saves clean words for the payment email (v' + r.j.v + ')');
      await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Shadow' }); r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Awaiting approval' }); ok(r.j.ok, 'and sends it for approval');
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 });
      ok(r.j.ok && r.j.name === 'Your payment didn\'t go through: ' + pf.steps[0].label && r.j.old.v === v1.v && r.j.new.v === v1.v + 1 && r.j.approvedV === null && r.j.versions.length === 2, 'the comparison: the email\'s name (automation: email), old = the first version, new = the current one');
      ok(/DRAFT PLACEHOLDER/.test(r.j.old.html) && /CourtReserve/.test(r.j.new.html) && r.j.new.subject === 'Your Peak payment didn’t go through' && r.j.new.pre === 'A quick fix at the front desk or online.' && /Unsubscribe|unsubscribe/.test(r.j.new.html), 'both built as Outbox would send them (footer included), with subject and preview text');
      ok(!/o\.php|r\.php\?/.test(r.j.old.html + r.j.new.html) && !fs.existsSync(path.join(DATA, 'ws', 'peak', 'track', 'sends.jsonl')), 'nothing tracked or recorded by the comparison');
      const r2 = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0, o: v1.v + 1, n: v1.v }); ok(r2.j.old.v === v1.v + 1 && r2.j.new.v === v1.v, 'either side can show any version');
      ok((await call('compare', null, { w: 'peak', a: 'patch-01-not-connected', s: 0 })).status === 409 && (await call('compare', null, { w: 'peak', a: 'payment-failed', s: 9 })).status === 404, 'a text, or an email that is not there: refused');
      ok((await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved', s: 0 }, {}, cc)).status === 403, 'switch off: Cammie cannot approve');
      /* Matthew switches it on (his own login) */
      r = await call('reviewteam', { w: 'peak', on: true }); const rt = JSON.parse(fs.readFileSync(rtf, 'utf8'));
      ok(r.j.ok && rt.on === true && rt.by === 'Matthew Sharpe' && (fs.statSync(rtf).mode & 0o777) === 0o600, 'Matthew switches it on: review-team.json {on, by, at}, 0600');
      cs = (await call('state', null, { w: 'peak' }, cc)).j;
      ok(cs.review.ok === true && cs.me.can.approve === true && cs.me.can.edit === true && cs.me.can.settings === false && cs.me.can.sendswitch === false && !('team' in cs.review), 'on: Cammie has the comparison, approve and edit; never settings or the send switch');
      const nc = (await hand(tok({ level: 'full', role: undefined, name: 'Nneka Test' }))).cookie, nn = (await call('state', null, { w: 'peak' }, nc)).j; ok(nn.review.ok === false && nn.me.can.approve === false, 'on: someone else with full (Nneka Test) still has neither');
      ok((await call('compare', null, { w: 'demo', a: 'welcome', s: 0 }, cc)).status === 404, 'on: Peak only (any other workspace is 404)');
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc); ok(r.j.ok && r.j.can.approve && r.j.can.edit && r.j.can.comment && r.j.blockers.length === 0, 'Cammie opens the comparison');
      r = await call('comment', { w: 'peak', a: 'payment-failed', s: 0, text: 'Looks good. Can we add the front desk hours?' }, {}, cc);
      let pa = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'payment-failed');
      ok(r.j.ok && pa.thread.slice(-1)[0].by === 'Cammie' && pa.thread.slice(-1)[0].s === 0 && pa.thread.slice(-1)[0].step === pf.steps[0].label, 'Cammie leaves a note on that email (kept with the email\'s name)');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Shadow', s: 0 }, {}, cc); ok(r.status === 400, 'Decline needs a note');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Shadow', s: 0, note: 'Add the front desk hours, please.' }, {}, cc);
      pa = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'payment-failed');
      ok(r.j.ok && pa.state === 'Shadow' && pa.thread.slice(-1)[0].text === 'Add the front desk hours, please.' && pa.thread.slice(-1)[0].step === pf.steps[0].label && /asked for changes/.test(pa.hist.slice(-1)[0].what) && pa.hist.slice(-1)[0].by === 'Cammie', 'Cammie declines with a note: back to Shadow, the note on the thread');
      r = await call('save', { w: 'peak', a: 'payment-failed', s: 0, subject: 'Your Peak payment didn’t go through', pre: 'A quick fix at the front desk or online.', blocks: [{ t: 'text', h: true, v: 'Your payment didn’t go through' }, { t: 'text', v: 'Hi {first_name},\n\nPlease update your card in CourtReserve, or call (719) 377-4725. The front desk is open 6 am to 10 pm.' }] }, {}, cc);
      ok(r.j.ok && r.j.v === v1.v + 2, 'Cammie changes the email: a new version (v' + r.j.v + ')');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Awaiting approval' }, {}, cc); ok(r.j.ok, 'and sends it for approval');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved', s: 0 }, {}, cc);
      pa = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'payment-failed');
      const pw = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'workspace.json'), 'utf8'));
      ok(r.j.ok && pa.state === 'Approved' && pa.approved.by === 'Cammie' && pa.approved.versions[0].v === v1.v + 2, 'Cammie approves it (version ' + (v1.v + 2) + ' recorded)');
      ok(pw.sending.on === false && pa.state !== 'Live' &&  (await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Live' }, {}, cc)).status === 409, 'approving turns nothing on: sending stays off, Live is refused, the build sends nothing');
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc); ok(r.j.approvedV === v1.v + 2 && r.j.old.v === v1.v + 2 && r.j.new.v === v1.v + 2 && r.j.versions.find(x => x.v === v1.v + 2).tag === 'last approved', 'after approval, old defaults to the approved version');
      await call('save', { w: 'peak', a: 'payment-failed', s: 0, subject: 'Your Peak payment didn’t go through (2)', pre: 'x', blocks: [{ t: 'text', v: 'Hi {first_name}, please update your card.' }] });
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc); pa = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'payment-failed');
      ok(pa.state === 'Shadow' && r.j.old.v === v1.v + 2 && r.j.new.v === v1.v + 3, 'a change after approval: back to Shadow, compared with the approved version');
      ok((await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Awaiting approval' }, {}, cc)).j.ok && (await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved' })).status === 403, 'Matthew cannot approve on Peak while "Owner may approve" is off (the workspace\'s own rule, unchanged)');
      /* the blanks (14 Dec 2026, Matthew: "Give cammie the option to fill in the blanks right then an there ... send the 15 with her ability
         to add in the blanks"): [bracket] blanks may go for approval; they stop Approve until they are filled in on the side by side, which
         makes a new version and keeps it waiting */
      await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Shadow', note: 'test' }, {}, cc);
      const BH = '<p>Hi {first_name}, our desk is open [FILL: the hours].</p>\n<p>[FILL: a line about parking, or leave it out]</p>\n<p><a href="https://example.com/[LINK: booking page]">Book a court</a></p>\n<img src="https://example.com/[IMAGE: courts at night, 1200 x 640]" alt="Courts at night" width="536">';
      r = await call('save', { w: 'peak', a: 'payment-failed', s: 0, subject: 'Your payment, [FILL: first word]', pre: 'Open [FILL: the hours]', design: 'full', logo: true, blocks: [{ t: 'html', html: BH }], text: 'Hi {first_name}, our desk is open [FILL: the hours].\n[FILL: a line about parking, or leave it out]\nBook a court: https://example.com/[LINK: booking page]' }, {}, cc);
      ok(r.j.ok, 'Cammie saves a full-design email with blanks in it');
      const pfa = () => JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'payment-failed'), pcur = () => pfa().steps[0].versions.at(-1);
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc);
      const BK = Object.fromEntries((r.j.blanks || []).map(b => [b.key, b]));
      ok(r.j.blanks.length === 5 && BK['[FILL: the hours]'].kind === 'words' && !BK['[FILL: the hours]'].line && BK['[FILL: a line about parking, or leave it out]'].line === true && BK['[LINK: booking page]'].kind === 'link' && BK['[IMAGE: courts at night, 1200 x 640]'].kind === 'photo' && BK['[FILL: first word]'].kind === 'words', 'the side by side lists each blank once (subject, preview, HTML and plain text), with its kind: words, a line that can be left out, a link, a photo: ' + JSON.stringify(r.j.blanks));
      ok(r.j.mine.some(b => /5 blanks to fill in/.test(b)) && r.j.waitBlockers.length === 0 && r.j.blankSteps[0] === 5, 'blanks block Approve, not Send for approval');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Awaiting approval' }, {}, cc); ok(r.j.ok && pfa().state === 'Awaiting approval', 'Send for approval with blanks still in it: allowed');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved' }, {}, cc); ok(r.status === 409 && /fill in the 5 blanks/.test(r.j.error) && pfa().state === 'Awaiting approval', 'Approve is refused by the server while blanks remain ("fill in the 5 blanks first")');
      const nv0 = pfa().steps[0].versions.length;
      for (const [who, ck] of [['Tyler (view-only handoff)', hc], ['Val Viewer', vw]]) ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: the hours]': 'x' } }, {}, ck)).status === 403, who + ' cannot fill in blanks (403)');
      ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[LINK: booking page]': 'javascript:alert(1)' } }, {}, cc)).status === 400, 'a link blank takes only a web address');
      ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[IMAGE: courts at night, 1200 x 640]': 'http://example.com/a.jpg' } }, {}, cc)).status === 400, 'a photo blank takes only an https address');
      ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: the hours]': 'see [here]' } }, {}, cc)).status === 400, 'no [ or ] in what is typed');
      ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: the hours]': 'x' }, v: 1 }, {}, cc)).status === 409, 'a stale page (another version since) is refused');
      ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: the hours]': '  ' } }, {}, cc)).status === 400 && pfa().steps[0].versions.length === nv0, 'nothing typed: nothing saved; and none of the refusals saved anything');
      r = await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: the hours]': '6 am <b>& "late"</b>' } }, {}, cc);
      let fv = pcur(), fh = fv.blocks[0].html;
      ok(r.j.ok && r.j.state === 'Awaiting approval' && pfa().state === 'Awaiting approval' && fv.v === r.j.v && fv.fill === true && fv.by === 'Cammie' && /still waiting for approval/.test(pfa().hist.at(-1).what) && r.j.blanksLeft === 4, 'filling a blank: a new version by Cammie, and it STAYS waiting for approval (4 blanks left)');
      ok(fh.includes('open 6 am &lt;b&gt;&amp; &quot;late&quot;&lt;/b&gt;.') && !fh.includes('<b>&') && fv.text.includes('open 6 am <b>& "late"</b>.') && fv.pre === 'Open 6 am <b>& "late"</b>' && !/\[FILL: the hours\]/.test(JSON.stringify(fv)), 'the text is escaped into the HTML, kept as typed in the plain text and the preview line, everywhere it appeared');
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc); ok(r.j.new.html.includes('6 am &lt;b&gt;&amp;') && !r.j.new.html.includes('6 am <b>'), 'and the email as sent shows it as words, not markup');
      ok((await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved' }, {}, cc)).status === 409, 'Approve: still refused with blanks left');
      r = await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: first word]': 'quickly', '[LINK: booking page]': 'https://example.com/book?a=1&b=2', '[IMAGE: courts at night, 1200 x 640]': 'https://example.com/night.jpg' }, leave: ['[FILL: a line about parking, or leave it out]'] }, {}, cc);
      fv = pcur(); fh = fv.blocks[0].html;
      ok(r.j.ok && r.j.blanksLeft === 0 && r.j.left === 1 && pfa().state === 'Awaiting approval' && fh.includes('href="https://example.com/book?a=1&amp;b=2"') && fh.includes('src="https://example.com/night.jpg"') && !fh.includes('parking') && !fv.text.includes('parking') && fv.text.includes('Book a court: https://example.com/book?a=1&b=2') && fv.subject === 'Your payment, quickly', 'the rest: the link and photo replace the whole address, the parking line is left out (HTML and plain text), still waiting, no blanks left');
      r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc); ok(r.j.blanks.length === 0 && r.j.blockers.length === 0, 'the side by side: no blanks, nothing blocks Approve');
      r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved', s: 0 }, {}, cc); ok(r.j.ok && pfa().state === 'Approved' && pfa().approved.versions[0].v === fv.v, 'after the last blank, Cammie can approve (the filled version is what is approved)');
      ok((await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[FILL: the hours]': 'x' } }, {}, cc)).status === 400, 'no blanks left: nothing to fill');
      { /* photo upload for photo blanks (14 Dec 2026, Matthew: "Do what you think is best"): Cammie uploads her own photo; it is redrawn as a
           JPEG of at most 1200 px, upright, with no EXIF, kept under a random name and served to anyone (email clients load images anonymously) */
        const T = path.join(R, 'photo-fixtures'); fs.mkdirSync(T, { recursive: true });
        const phpx = code => spawnSync('php', ['-r', code], { encoding: 'utf8' }).stdout;
        /* 1600 x 900, red left half, blue right half; then an EXIF block saying "turn it 90 degrees clockwise" and a camera make */
        phpx(`$i=imagecreatetruecolor(1600,900);imagefilledrectangle($i,0,0,799,899,imagecolorallocate($i,255,0,0));imagefilledrectangle($i,800,0,1599,899,imagecolorallocate($i,0,0,255));imagejpeg($i,'${T}/base.jpg',90);`);
        const base = fs.readFileSync(path.join(T, 'base.jpg'));
        const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 2, 0x01, 0x0f, 0, 2, 0, 0, 0, 4, 0x54, 0x73, 0x74, 0, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
        const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 2 + 6 + tiff.length]), Buffer.from('Exif\0\0', 'binary'), tiff]);
        const exifJpg = Buffer.concat([base.subarray(0, 2), app1, base.subarray(2)]);
        ok(phpx(`$e=@exif_read_data('data://image/jpeg;base64,${exifJpg.toString('base64')}');echo $e['Orientation']??'none';`) === '6', 'fixture: a phone-style JPEG with EXIF orientation 6 and a camera make');
        const up = (bytes, cookie = cc, w = 'peak', extra = {}) => fetch(BASE + 'api.php?' + new URLSearchParams({ action: 'upload', w }), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-OB': '1', Cookie: cookie, ...extra }, body: bytes }).then(async x => ({ status: x.status, j: await x.json().catch(() => ({})) }));
        /* a waiting email with a photo blank: payment-failed (approved above) gets one, goes back for approval */
        r = await call('save', { w: 'peak', a: 'payment-failed', s: 0, subject: 'Your payment', pre: '', design: 'full', logo: true, blocks: [{ t: 'html', html: '<p>Hi {first_name}.</p>\n<img src="https://example.com/[IMAGE: the front desk, 1200 x 640]" alt="The front desk" width="536">' }], text: 'Hi {first_name}.' }, {}, cc);
        ok(r.j.ok && (await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Awaiting approval' }, {}, cc)).j.ok && pfa().state === 'Awaiting approval', 'payment-failed: a photo blank, waiting for approval');
        const logN = () => fs.readFileSync(path.join(DATA, 'ws', 'peak', 'log.jsonl'), 'utf8').split('\n').filter(l => /photo uploaded/.test(l)).length, log0 = logN();
        r = await up(exifJpg);
        const P = r.j.url || '', pm = P.match(/^https:\/\/traverseplatforms\.com\/outbox-092b0f\/auto\/a\.php\?w=peak&p=([a-f0-9]{32}\.jpg)$/);
        ok(r.status === 200 && r.j.ok && !!pm && r.j.thumb === 'a.php?w=peak&p=' + (pm && pm[1]), 'Cammie (editor) uploads a photo: its public https address on the app, a random 32-hex name: ' + P);
        ok(r.j.w === 675 && r.j.h === 1200, 'resized to 1200 px on the long side and turned upright from its EXIF (1600 x 900 sideways -> 675 x 1200): ' + r.j.w + 'x' + r.j.h);
        const pf = pm ? path.join(DATA, 'ws', 'peak', 'photos', pm[1]) : '';
        ok(pm && fs.existsSync(pf) && (fs.statSync(pf).mode & 0o777) === 0o600 && !fs.readdirSync(path.join(DATA, 'ws', 'peak', 'assets')).some(f => f === pm[1]), 'kept in the workspace\'s photos folder (0600, beside public_html), not among the brand files');
        const g = await fetch(BASE + r.j.thumb), gb = Buffer.from(await g.arrayBuffer());
        ok(g.status === 200 && g.headers.get('content-type') === 'image/jpeg' && /public/.test(g.headers.get('cache-control') || '') && g.headers.get('x-content-type-options') === 'nosniff' && gb[0] === 0xff && gb[1] === 0xd8, 'served to anyone, no sign-in (as an email client fetches it): 200, image/jpeg, nosniff, cacheable');
        ok(!gb.includes(Buffer.from('Exif')) && !gb.includes(Buffer.from('Tst\0')), 'no EXIF left in what is served (the camera make is gone)');
        fs.writeFileSync(path.join(T, 'out.jpg'), gb);
        ok(phpx(`$i=imagecreatefromjpeg('${T}/out.jpg');$c=fn($x,$y)=>imagecolorsforindex($i,imagecolorat($i,$x,$y));$t=$c(337,100);$b=$c(337,1100);echo ($t['red']>200&&$t['blue']<60&&$b['blue']>200&&$b['red']<60)?'upright':'wrong';`) === 'upright', 'turned the right way: the red left half is now on top (90 degrees clockwise)');
        ok((await fetch(BASE + 'a.php?w=demo&p=' + (pm && pm[1]))).status === 404 && (await fetch(BASE + 'a.php?w=peak&p=' + '0'.repeat(32) + '.jpg')).status === 404 && (await fetch(BASE + 'a.php?w=peak&p=..%2Fworkspace.json')).status === 404 && (await fetch(BASE + 'a.php?w=peak&p=' + (pm && pm[1].toUpperCase()))).status === 404, 'only the exact name in its own workspace: another workspace, a made-up name, a path or a changed name is a plain 404');
        ok(logN() === log0 + 1 && /"by":"Cammie"/.test(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'log.jsonl'), 'utf8').split('\n').filter(l => /photo uploaded/.test(l)).at(-1)), 'the upload is in the workspace log, by Cammie');
        /* who may: an editor; never a viewer, a view-only handoff, nobody signed in, or a request without X-OB */
        for (const [who, ck, code] of [['Val Viewer', vw, 403], ['Tyler (view-only handoff)', hc, 403], ['nobody signed in', '', 401]]) ok((await up(exifJpg, ck)).status === code, who + ': cannot upload (' + code + ')');
        ok((await fetch(BASE + 'api.php?action=upload&w=peak', { method: 'POST', headers: { Cookie: cc }, body: exifJpg })).status === 400, 'no X-OB header: refused');
        ok((await up(exifJpg, cc, 'demo')).status === 404, 'Cammie\'s session is Peak alone: another workspace is 404');
        ok((await up(exifJpg, ed)).j.ok, 'a workspace editor with a code (Eddie) can upload too');
        /* what: the content decides, not the name or type */
        r = await up(Buffer.from('<?php echo "hi"; ?>\nnot a photo at all')); ok(r.status === 415 && /JPG, PNG or WebP/.test(r.j.error), 'not an image: refused (415) ' + r.j.error);
        r = await up(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('JFIF but then rubbish '.repeat(20))])); ok(r.status === 415, 'a fake JPEG (the right first bytes, then nothing readable): refused');
        r = await up(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(200)])); ok(r.status === 415 && /HEIC/.test(r.j.error) && /JPG or PNG/.test(r.j.error), 'an iPhone HEIC: refused with what to do instead');
        r = await up(Buffer.alloc(0)); ok(r.status === 400, 'an empty upload: refused');
        r = await up(Buffer.alloc(10 * 1024 * 1024 + 1, 0x41)); ok(r.status === 413 && /10 MB/.test(r.j.error), 'over 10 MB: refused (413)');
        phpx(`$i=imagecreatetruecolor(300,200);imagesavealpha($i,true);imagefill($i,0,0,imagecolorallocatealpha($i,0,0,0,127));imagepng($i,'${T}/a.png');$w=imagecreatetruecolor(800,600);imagewebp($w,'${T}/a.webp');`);
        r = await up(fs.readFileSync(path.join(T, 'a.png'))); ok(r.j.ok && r.j.w === 300 && r.j.h === 200 && /\.jpg$/.test(r.j.url), 'a small see-through PNG: never made bigger, kept as a JPEG (on white)');
        r = await up(fs.readFileSync(path.join(T, 'a.webp'))); ok(r.j.ok && r.j.w === 800, 'a WebP is taken too');
        const photos = () => fs.readdirSync(path.join(DATA, 'ws', 'peak', 'photos')).filter(f => f.endsWith('.jpg')).length, nPh = photos();
        ok(nPh === 4, 'nothing refused left a file (4 photos kept): ' + nPh);
        /* how often: 30 tries an hour a person */
        const tf = path.join(DATA, 'photo-tries.json'), keep = fs.readFileSync(tf, 'utf8'), tj = JSON.parse(keep), now = Math.floor(Date.now() / 1000);
        const ck = createHash('sha256').update('peak|peak-home:Cammie').digest('hex'); ok(Array.isArray(tj[ck]) && tj[ck].length >= 3 && !keep.includes('Cammie'), 'tries are kept per person, under a hash (no name in the file)');
        tj[ck] = Array(30).fill(now); fs.writeFileSync(tf, JSON.stringify(tj));
        r = await up(exifJpg); ok(r.status === 429 && photos() === nPh, 'the 31st try in an hour: refused (429), nothing kept');
        fs.writeFileSync(tf, keep);
        /* the uploaded photo fills the blank; it stays waiting; approve works as before */
        r = await call('fill', { w: 'peak', a: 'payment-failed', s: 0, fills: { '[IMAGE: the front desk, 1200 x 640]': P } }, {}, cc);
        ok(r.j.ok && r.j.blanksLeft === 0 && pfa().state === 'Awaiting approval' && pcur().blocks[0].html.includes('src="' + P.replace(/&/g, '&amp;') + '"'), 'Save the blanks with the uploaded address: the photo is in the new version, still waiting for approval');
        r = await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc);
        ok(r.j.blanks.length === 0 && r.j.photoBase === 'https://traverseplatforms.com/outbox-092b0f/auto/' && r.j.new.html.includes(P.replace(/&/g, '&amp;')), 'the email as sent carries the public address (the page knows its own photos\' base for thumbnails)');
        r = await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Approved', s: 0 }, {}, cc); ok(r.j.ok && pfa().state === 'Approved', 'and Cammie can approve it (nothing sends: sending stays off)');
      }
      /* for the page check below: payment-failed back in Shadow with something other than a blank blocking it (an unknown merge field) */
      ok((await call('state-to', { w: 'peak', a: 'payment-failed', to: 'Shadow' })).j.ok && (await call('save', { w: 'peak', a: 'payment-failed', s: 0, subject: 'Payment', pre: '', blocks: [{ t: 'text', v: 'Hi {nickname}, please update your card.' }] })).j.ok, 'payment-failed back to Shadow, blocked by an unknown merge field');
      /* for the page check below: a waiting email with blanks to fill in on the side by side */
      await call('save', { w: 'peak', a: 'google-review', s: 0, subject: 'Thanks for playing at Peak', pre: 'A quick favour', design: 'full', logo: true, blocks: [{ t: 'html', html: '<p>Hi {first_name}, thanks for coming in.</p>\n<p>Show this email at the [FILL: front counter or pro shop] for a free water.</p>\n<p>[FILL: one line on what is new at Peak, or leave it out]</p>\n<img src="https://example.com/[IMAGE: busy courts, 1200 x 640]" alt="Busy courts" width="536">' }], text: 'Hi {first_name}, thanks for coming in.\nShow this email at the [FILL: front counter or pro shop] for a free water.\n[FILL: one line on what is new at Peak, or leave it out]' });
      if (pfa && JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'google-review').state === 'Draft') await call('state-to', { w: 'peak', a: 'google-review', to: 'Shadow' });
      ok((await call('state-to', { w: 'peak', a: 'google-review', to: 'Awaiting approval' })).j.ok, 'Matthew sends the review email for approval with its 3 blanks (for the page check)');
      /* switched off again: back to nothing */
      r = await call('reviewteam', { w: 'peak', on: false }); cs = (await call('state', null, { w: 'peak' }, cc)).j;
      ok(r.j.ok && cs.review.ok === false && cs.me.can.approve === false && (await call('compare', null, { w: 'peak', a: 'payment-failed', s: 0 }, cc)).status === 403, 'switched off again: Cammie has neither the comparison nor approve');
      fs.writeFileSync(rtf, '{not json'); ok((await call('state', null, { w: 'peak' }, cc)).j.review.ok === false, 'an unreadable switch file is OFF');
      fs.rmSync(rtf); }
    { const sf = path.join(DATA, 'sessions.json'), S = JSON.parse(fs.readFileSync(sf, 'utf8')); for (const k of Object.keys(S)) if (S[k].handoff) S[k].at = now() - 13 * 3600; fs.writeFileSync(sf, JSON.stringify(S));
      ok((await call('state', null, { w: 'peak' }, hc)).status === 401, 'a handoff session ends 12 hours after the tap'); }
    fs.rmSync(path.join(R, 'peak-handoff', 'handoff.key')); ok((await hand(tok())).status === 403, 'no key on the server: no handoff works');
  }
  ok((await call('signout', {}, {}, vw)).j.ok && (await call('state', null, { w: 'peak' }, vw)).status === 401, 'sign out ends the session');

  /* the page in headless Chrome */
  const CHROME = process.env.CHROME || 'google-chrome', SHOTS = process.env.OA_SHOTS || '';
  const CP = 9800 + Math.floor(Math.random() * 150), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'oachrome-'));
  const ch = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + CP, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
  try {
    let tabs = null; for (let i = 0; i < 60 && !tabs; i++) { await sleep(250); try { tabs = await (await fetch('http://127.0.0.1:' + CP + '/json/list')).json(); } catch {} }
    ok(!!tabs, 'headless Chrome started');
    const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(x => ws.onopen = x);
    let n = 0; const wait = {}, errs = [], reqs = [];
    ws.onmessage = e => { const d = JSON.parse(e.data); if (d.id && wait[d.id]) { wait[d.id](d); delete wait[d.id]; }
      if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.text + ' ' + (d.params.exceptionDetails.exception?.description || ''));
      if (d.method === 'Network.requestWillBeSent') reqs.push(d.params.request.url); };
    const cdp = (method, params = {}) => new Promise(x => { const k = ++n; wait[k] = x; ws.send(JSON.stringify({ id: k, method, params })); });
    const ev = async e => (await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
    const until = async (e, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (await ev(e)) return true; await sleep(100); } return false; };
    const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const x = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(x.result.data, 'base64')); };
    await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
    await cdp('Network.setBlockedURLs', { urls: ['https://traverseplatforms.com/*'] });   /* 14 Dec 2026: an uploaded photo's public address is the live server's; never fetched from a test */
    await cdp('Network.setCookie', { name: 'outbox', value: jar.split('=')[1], domain: '127.0.0.1', path: '/outbox-092b0f/' });
    const size = (w, h, mobile) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!mobile });
    await size(1440, 950);
    await cdp('Page.navigate', { url: BASE + '?w=demo#/automations' });
    ok(await until('document.querySelectorAll(".lt tbody tr").length>=7'), 'the Automations list draws');
    ok(await ev('!document.querySelector("#pkhome").offsetParent'), 'another workspace (demo): no Peak Home button');
    ok(/nothing sends/i.test(await ev('document.querySelector(".mockbar").textContent')), 'the bar says nothing sends');
    /* 12 Dec 2026: Automations are tabs of the one Emails page; the old auto/ address forwards there with its ?w= and #/route */
    ok(await ev('location.pathname') === '/outbox-092b0f/' && await ev('location.search') === '?w=demo' && await ev('location.hash') === '#/automations', 'the old Automations address forwards to the one Emails page (?w= and #/automations kept)');
    ok(await ev('!!document.querySelector("#nav a[data-r=sending]") && document.querySelector("#nav a[aria-current=page]").dataset.r === "automations"'), 'the Sending tab sits beside them; Automations is the open tab');
    ok(await ev('document.documentElement.scrollWidth<=1440'), 'no sideways scroll at 1440 px');
    await shot('desktop-list');
    await ev('location.hash="#/automations/class-reminder"'); ok(await until('/would match/i.test(document.querySelector("#dr").textContent)'), 'the drawer: "would match N people this week"');
    ok(/WHEN/.test(await ev('document.querySelector("#dr .how").textContent')), 'the drawer: How it works');
    await shot('desktop-drawer');
    await ev('document.querySelector("[data-dt=rules]").click()'); ok(await until('!!document.querySelector("#rchk")'), 'the Rules tab');
    await ev('document.querySelector("#rchk").click()'); ok(await until('/not saved/.test(document.querySelector("#rwk").textContent)'), 'Check the count works from the page');
    await shot('desktop-drawer-rules');
    await ev('document.querySelector("[data-dt=flow]").click()'); ok(await until('!!document.querySelector(".flow")'), 'the Flow tab');
    await ev('location.hash="#/edit/class-reminder/0"'); ok(await until('!!document.querySelector("#pv iframe") && document.querySelector("#pv iframe").srcdoc.includes("Unsubscribe")', 8000), 'the editor shows the server-built email in a sandboxed frame');
    ok(await ev('document.querySelector("#pv iframe").getAttribute("sandbox")') === 'allow-same-origin', 'the preview frame runs no scripts');
    await ev('(()=>{const t=document.querySelector("#e-subject");t.value="Changed {first_name}";t.dispatchEvent(new Event("input"))})()');
    ok(await until('document.querySelector("#pv .su") && /Changed Alex/.test(document.querySelector("#pv .su").textContent)'), 'typing updates the preview');
    ok(await until('/When it is really sent/.test((document.querySelector("#pv .trk")||{}).textContent||"") && /never counted: 1 unsubscribe link/.test(document.querySelector("#pv .trk").textContent)'), 'the editor says what would be counted when sent, and that the preview records nothing');
    await ev('document.querySelector("[data-k=hdr]").click()'); ok(await until('/List-Unsubscribe-Post/.test(document.querySelector("#pv").textContent)'), 'the Headers view shows List-Unsubscribe-Post');
    await shot('desktop-editor');
    await ev('document.querySelector("#save").click()'); ok(await until('/Saved as version/.test(document.querySelector("#toast").textContent)'), 'Save from the editor');
    await ev('location.hash="#/approvals"'); ok(await until('/Approvals/.test(document.querySelector("#view h1").textContent)'), 'Approvals draws'); await shot('desktop-approvals');
    await ev('location.hash="#/results"'); ok(await until('!!document.querySelector("#rbody table")', 8000), 'Results: the shadow readout');
    ok(await until('!!document.querySelector("#rtrk .trkt") && /Opens and clicks/.test(document.querySelector("#rtrk").textContent) && /Open rate/.test(document.querySelector("#rtrk").textContent) && document.querySelector("#rtrk").textContent.includes("example.com/schedule") && !/stripe/.test(document.querySelector("#rtrk").textContent)', 8000), 'Results: opens and clicks by automation, email and link (no pay link listed)');
    await shot('desktop-results');
    await ev('location.hash="#/automations/welcome/stats"'); ok(await until('!!document.querySelector("#dtrk .sbx") && /Opened/.test(document.querySelector("#dtrk").textContent)', 8000), 'the drawer\'s Stats tab: sent, opened, clicked (30 days)'); await shot('desktop-drawer-stats');
    await ev('location.hash="#/results"'); await until('!!document.querySelector("#rtrk .trkt")', 8000);
    ok(!(await ev('document.querySelector("#rbody").textContent')).match(/[a-z]+\.[a-z]+\d+@example\.com/), 'Results shows no full address');
    await ev('location.hash="#/settings"'); ok(await until('/Cold outreach can never go through Amazon SES/.test(document.querySelector("#view").textContent)'), 'Settings: the cold-outreach rule is said plainly'); await shot('desktop-settings');
    ok(await ev('!!document.querySelector("#x-on") && document.querySelector("#x-on").disabled'), 'Settings: the sending switch is there for Matthew, and disabled while not ready');
    await ev('(()=>{const s=document.querySelector("#wsel");s.value="peak";s.dispatchEvent(new Event("change"))})()'); ok(await until('document.querySelectorAll(".lt tbody tr:not(.grp)").length===39 && document.querySelectorAll(".lt tbody tr.grp").length===18 && /Shadow only: nothing sends/.test(document.body.textContent)', 10000), 'switching to Peak: 39 automations under Patch\'s 16, "Cammie-blueprint additions" and "Added by us", "Shadow only: nothing sends"');
    ok(await until('(()=>{const a=document.querySelector("#pkhome");if(!a||!a.offsetParent)return false;const r=a.getBoundingClientRect(),h=document.querySelector("header");return h.firstElementChild===a&&a.classList.contains("pk-home")&&a.textContent.trim()==="Home"&&!!a.querySelector("svg")&&a.getAttribute("href")==="https://traverseplatforms.com/peak-desk-28d38d/home/"&&r.height>=44&&r.left-h.getBoundingClientRect().left<=30&&getComputedStyle(a).backgroundColor==="rgb(31, 61, 103)"})()'), 'the Peak workspace: the shared Peak Home button (house, Home, 44px) first at the top left of the header (11 Dec)');
    ok(await ev('(()=>{const g=[...document.querySelectorAll(".lt tbody tr.grp")].map(x=>x.textContent);return /^01 Birthday Email/.test(g[0])&&/^16 Instructor Reminders/.test(g[15])&&/^Cammie-blueprint additions/.test(g[16])&&/^Added by us \\(not in Patch\\)/.test(g[17])})()'), 'Peak\'s list reads like Patch\'s screen: 01 to 16, then Cammie-blueprint additions, then Added by us');
    await ev('(()=>{const s=document.querySelector("#fgrp");s.value="plain";s.dispatchEvent(new Event("change"))})()'); ok(await until('document.querySelectorAll(".lt tbody tr.grp").length===0 && document.querySelectorAll(".lt tbody tr").length===39'), 'One list: no Patch headers');
    await ev('(()=>{const s=document.querySelector("#fgrp");s.value="patch";s.dispatchEvent(new Event("change"))})()');
    await ev('location.hash="#/automations/patch-07-reengagement"'); ok(await until('/waits for texting to be set up/.test(document.querySelector("#dr").textContent) && /Non-Member Reengagement/.test(document.querySelector("#dr").textContent) && /Email and text/.test(document.querySelector("#dr").textContent)', 8000), 'a Patch automation\'s drawer: its texts wait for texting to be set up'); await shot('desktop-peak-07');
    await ev('location.hash="#/automations/patch-02-not-connected"'); ok(await until('/not connected in Patch/.test(document.querySelector("#dr").textContent)', 8000), 'Patch\'s unconnected blocks show as "not connected in Patch"');
    await ev('location.hash="#/automations"');
    await shot('desktop-peak');
    await ev('location.hash="#/edit/welcome-play/0"'); ok(await until('!!document.querySelector("#pv iframe") && document.querySelector("#pv iframe").srcdoc.includes("1730 Briargate")', 8000), 'Peak\'s email: its own footer address');
    ok(await ev('document.querySelector("#pv iframe").srcdoc.includes("#23C5E2") && document.querySelector("#pv iframe").srcdoc.includes("#1F3D67")'), 'Peak\'s email: navy text on cyan buttons');
    await shot('desktop-peak-editor');
    await ev('location.hash="#/blasts"'); ok(await until('/Nothing sends in this build/.test(document.querySelector("#view").textContent) && document.querySelectorAll(".lt tbody tr").length>=1'), 'Newsletters: the list, and "Nothing sends in this build"'); await shot('desktop-newsletters');
    await ev('location.hash="#/blasts/' + BID + '"'); ok(await until('!!document.querySelector("#breach") && /Sending is switched off in this build/.test(document.querySelector("#view").textContent)'), 'a newsletter: who gets it, the count, and "Sending is switched off"');
    await ev('document.querySelector("#bchk").click()'); ok(await until('/not saved/.test(document.querySelector("#breach").textContent)'), 'Check the count works from the page'); await shot('desktop-newsletter');
    await ev('location.hash="#/bedit/' + BID + '"'); ok(await until('!!document.querySelector("#pv iframe") && document.querySelector("#pv iframe").srcdoc.includes("1730 Briargate")', 8000), 'the newsletter opens in the block editor with the real preview'); await shot('desktop-newsletter-editor');
    await ev('location.hash="#/status"'); ok(await until('!!document.querySelector("table.stat") && /Nothing has been sent/.test(document.querySelector("#view").textContent)', 8000), 'Status: the shadow day by day, "Nothing has been sent"');
    ok(await ev('/Still needed/.test(document.querySelector("#view").textContent) && /Never emailed/.test(document.querySelector("#view").textContent)'), 'Status: the do-not-contact list and what is still needed'); await shot('desktop-status');
    /* 10 Dec 2026 (peak-email-approve): Approvals by email name, and old and new side by side */
    await ev('location.hash="#/approvals"'); ok(await until('[...document.querySelectorAll(".emrow b")].some(b => /^Your payment didn.t go through: /.test(b.textContent))'), 'Approvals lists each email by name (automation: email)');
    ok(await ev('/Only you see this view/.test(document.querySelector("#view").textContent) && /Cammie/.test(document.querySelector("#view").textContent)'), 'Approvals tells Matthew Cammie does not see it yet'); await shot('desktop-approvals-by-email');
    await ev('[...document.querySelectorAll(".emrow")].find(a => a.getAttribute("href").endsWith("/payment-failed/0")).click()');
    ok(await until('location.hash==="#/approvals/payment-failed/0" && document.querySelectorAll(".cmpg iframe").length===2 && [...document.querySelectorAll(".cmpg iframe")].every(f => /1730 Briargate/.test(f.srcdoc))', 10000), 'clicking it opens old and new side by side, both built as sent');
    ok(await ev('getComputedStyle(document.querySelector(".cmpp.old")).display!=="none" && getComputedStyle(document.querySelector(".cmpp.new")).display!=="none" && document.querySelector(".cmpp.old").getBoundingClientRect().top===document.querySelector(".cmpp.new").getBoundingClientRect().top'), 'desktop: both side by side');
    ok(await ev('/Subject/.test(document.querySelector(".cmpp.old .ih").textContent) && /Preview text/.test(document.querySelector(".cmpp.new .ih").textContent) && document.querySelectorAll("[data-pick]").length===2'), 'subject and preview text above each, a version picker on each side');
    ok(await ev('!!document.querySelector(".cmpf .blockmsg li.minebl") && !document.querySelector("#cmpok") && !!document.querySelector("a[href=\'#/edit/payment-failed/0/cmp\']") && !!document.querySelector("#cmpnote")'), 'its blockers (this email\'s marked), Edit and Notes; no Approve while it is not waiting');
    ok(await ev('document.documentElement.scrollWidth<=1440'), 'no sideways scroll'); await sleep(500); await shot('desktop-compare');
    await ev('document.querySelector("[data-cv=phone]").click()'); ok(await until('[...document.querySelectorAll(".cmpg .inbox")].every(x => x.classList.contains("phone"))'), 'Phone width for both');
    await ev('(()=>{const s=document.querySelector("[data-pick=old]");s.value=s.options[s.options.length-2].value;s.dispatchEvent(new Event("change"))})()'); ok(await until('/v\\d+/.test(document.querySelector(".cmptabs [data-ct=old]").textContent) && document.querySelector(".cmptabs [data-ct=old]").textContent!=="Old · v1"', 8000), 'picking another old version redraws');
    await ev('document.querySelector("[data-cv=desktop]").click()');
    await size(390, 844, true); await sleep(300); ok(await ev('getComputedStyle(document.querySelector(".cmptabs")).display!=="none" && getComputedStyle(document.querySelector(".cmpp.new")).display!=="none" && getComputedStyle(document.querySelector(".cmpp.old")).display==="none"'), 'phone: Old / New tabs, one at a time');
    await ev('document.querySelector("[data-ct=old]").click()'); ok(await ev('getComputedStyle(document.querySelector(".cmpp.old")).display!=="none" && getComputedStyle(document.querySelector(".cmpp.new")).display==="none"'), 'phone: the Old tab'); await shot('phone-compare');
    await size(1440, 950); await ev('location.hash="#/edit/payment-failed/0/cmp"'); ok(await until('/Back to the side-by-side/.test(document.querySelector("#view").textContent) && !!document.querySelector("#pv iframe")', 8000), 'Edit opens the editor with a way back to the comparison');
    await ev('location.hash="#/settings"'); ok(await until('/Approvals for Cammie/.test(document.querySelector("#view").textContent) && document.querySelector("#s-rt").getAttribute("aria-checked")==="false"'), 'Settings: Matthew\'s switch for Cammie, Off');
    /* the blanks on the side by side (14 Dec 2026): Matthew's view, then Cammie's (a code sign-in named Cammie, editor on Peak, switch on) */
    await size(1440, 950); await ev('location.hash="#/approvals/google-review/0"');
    ok(await until('!!document.querySelector("#blanks") && document.querySelectorAll("#blanks [data-bk]").length===3', 10000), 'Matthew: the review email\'s 3 blanks, each a field, on the side by side');
    ok(await ev('/This email has 3 blanks to fill in/.test(document.querySelector("#blanks").textContent) && document.querySelector("#blanks input[type=url]") && document.querySelectorAll("#blanks [data-bl]").length===1 && !/placeholder/i.test(document.querySelector(".cmpf").innerText)'), 'one photo (a web address), one line that can be left out; the word "placeholder" never shown');
    ok(await until('(()=>{try{return document.querySelector(".cmpp.new iframe").contentDocument.querySelectorAll("mark.oabk").length>=2}catch(e){return false}})()', 6000), 'the blanks are marked in place in the new version');
    spawnSync('php', [path.join(AUTO, 'cli.php'), 'adduser', 'cm', 'Cammie'], { input: 'CLIENTCODECM9999' }); spawnSync('php', [path.join(AUTO, 'cli.php'), 'role', 'cm', 'peak', 'editor']);
    const rtf2 = path.join(DATA, 'ws', 'peak', 'review-team.json'); fs.writeFileSync(rtf2, JSON.stringify({ on: true, by: 'test', at: Math.floor(Date.now() / 1000) }));
    const cmj = await login('cm'); ok(cmj.startsWith('oauto='), 'Cammie (test) signs in with a code');
    await cdp('Network.deleteCookies', { name: 'outbox', domain: '127.0.0.1' }); await cdp('Network.setCookie', { name: 'oauto', value: cmj.split('=')[1], domain: '127.0.0.1', path: '/outbox-092b0f/' });
    await cdp('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/outbox-092b0f/?w=peak#/approvals/google-review/0' });
    ok(await until('!!document.querySelector("#blanks") && /Fill in the 3 blanks below to approve\./.test(document.querySelector("#blanks").textContent) && document.querySelector("#cmpok") && document.querySelector("#cmpok").disabled', 12000), 'Cammie: "Fill in the 3 blanks below to approve.", Approve greyed out');
    await sleep(700); await shot('blanks-desktop');
    await size(390, 844, true); await sleep(500); ok(await ev('document.documentElement.scrollWidth<=400 && document.querySelector("#bk0").getBoundingClientRect().width>250'), 'phone: the blanks fit, full-width fields, no sideways scroll');
    await ev('document.querySelector("#blanks").scrollIntoView()'); await sleep(300); await shot('blanks-phone'); await size(1440, 950); await sleep(300);
    /* Upload a photo (14 Dec 2026): the photo blank has the button; a pasted address that isn't a photo says so; an uploaded one fills the box and shows */
    const pj = '(()=>{const f=[...document.querySelectorAll("#blanks .bk")];return f.find(x=>x.querySelector(".bkk").textContent.includes("busy courts"))})()';
    ok(await ev('(()=>{const b=' + pj + ';return !!b.querySelector("[data-up]") && /Upload a photo/.test(b.querySelector("[data-up]").textContent) && b.querySelector("input[type=file]").accept==="image/*"})()'), 'the photo blank: an "Upload a photo" button (the phone\'s camera roll or camera, a file on a computer)');
    ok(await ev('document.querySelectorAll("#blanks [data-up]").length===1'), 'only the photo blank has it (words and links don\'t)');
    await ev('(()=>{const i=' + pj + '.querySelector("input[type=url]");i.value="https://example.com/not-a-photo.jpg";i.dispatchEvent(new Event("input"))})()');
    ok(await until(pj + '.querySelector(".bkth img, .bkth .bkerr")!==null', 8000), 'a pasted address gets a thumbnail (or, when it shows no photo, says so)');
    const fx = path.join(R, 'photo-fixtures', 'page.jpg'); spawnSync('php', ['-r', `$i=imagecreatetruecolor(1400,800);for($x=0;$x<1400;$x+=100)imagefilledrectangle($i,$x,0,$x+99,799,imagecolorallocate($i,30+$x/8,160,200-$x/10));imagejpeg($i,'${fx}',88);`]);
    { const doc = await cdp('DOM.getDocument', { depth: -1, pierce: true }), q = await cdp('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '#blanks input[type=file][data-upf]' });
      await cdp('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [fx] }); }
    ok(await until('(()=>{const b=' + pj + ',i=b.querySelector(".bkth img");return /\\/auto\\/a\\.php\\?w=peak&p=[a-f0-9]{32}\\.jpg$/.test(b.querySelector("input[type=url]").value) && i && i.complete && i.naturalWidth===1200})()', 10000), 'Upload a photo: the box fills with the photo\'s public address and its thumbnail shows (resized to 1200 px)');
    ok(/Save the blanks to use it/.test(await ev('document.querySelector("#toast").textContent')), 'and it says to save the blanks');
    await ev(pj + '.scrollIntoView({block:"center"})'); await sleep(400); await shot('blanks-photo-desktop');
    await size(390, 844, true); await sleep(500);
    ok(await ev('(()=>{const b=' + pj + ',u=b.querySelector("[data-up]").getBoundingClientRect(),t=b.querySelector(".bkth img").getBoundingClientRect();return document.documentElement.scrollWidth<=400 && u.width>250 && u.height>=40 && t.width>100 && t.right<=390})()'), 'phone (390 px): the button is full width and easy to tap, the thumbnail fits, no sideways scroll: ' + await ev('(()=>{const b=' + pj + ',u=b.querySelector("[data-up]").getBoundingClientRect(),t=b.querySelector(".bkth img")?.getBoundingClientRect();return JSON.stringify([document.documentElement.scrollWidth,u.width,u.height,t&&t.width,t&&t.right])})()'));
    await ev(pj + '.scrollIntoView({block:"center"})'); await sleep(300); await shot('blanks-photo-phone'); await size(1440, 950); await sleep(300);
    await ev('(()=>{const f=[...document.querySelectorAll("#blanks .bk")];const by=t=>f.find(x=>x.querySelector(".bkk").textContent.includes(t));by("front counter").querySelector("input").value="front desk & pro shop";by("what is new").querySelector("[data-bl]").click();document.querySelector("#bksave").click()})()');
    ok(await until('/No blanks left: you can approve it now/.test(document.querySelector("#toast").textContent)', 8000), 'Save the blanks: "No blanks left: you can approve it now."');
    ok(await until('!document.querySelector("#blanks") && document.querySelector("#cmpok") && !document.querySelector("#cmpok").disabled', 8000), 'the page redraws: no blanks, Approve available, still waiting');
    const gr = JSON.parse(fs.readFileSync(path.join(DATA, 'ws', 'peak', 'automations.json'), 'utf8')).automations.find(a => a.id === 'google-review');
    ok(gr.steps[0].versions.at(-1).blocks[0].html.includes('/outbox-092b0f/auto/a.php?w=peak&amp;p='), 'on disk: the uploaded photo\'s address is in the saved version');
    ok(gr.state === 'Awaiting approval' && gr.steps[0].versions.at(-1).by === 'Cammie' && gr.steps[0].versions.at(-1).blocks[0].html.includes('front desk &amp; pro shop'), 'on disk: Cammie\'s new version, still Awaiting approval (not approved: nobody pressed Approve)');
    await sleep(600); await shot('blanks-filled-desktop');
    fs.rmSync(rtf2); await cdp('Network.deleteCookies', { name: 'oauto', domain: '127.0.0.1' }); await cdp('Network.setCookie', { name: 'outbox', value: jar.split('=')[1], domain: '127.0.0.1', path: '/outbox-092b0f/' });
    await cdp('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/outbox-092b0f/?w=peak#/automations' }); await until('document.querySelectorAll(".lt tbody tr").length>5', 10000);
    await size(390, 844, true); await ev('location.hash="#/automations"'); await sleep(600); ok(await ev('document.documentElement.scrollWidth<=400'), 'phone: no sideways scroll'); await shot('phone-list');
    ok(errs.length === 0, 'no script errors: ' + errs.slice(0, 3).join(' | '));
    ok(!reqs.some(u => !u.startsWith('http://127.0.0.1:' + PORT) && !u.startsWith('data:') && !u.startsWith('about:') && !u.startsWith('https://example.com/') && !u.startsWith('https://traverseplatforms.com/outbox-092b0f/auto/a.php?w=peak&p=')),   /* the uploaded photo in the email preview: blocked above, never fetched */   /* example.com: the photos this test itself filled into blanks (14 Dec 2026) */ 'the page asks nothing of any other server: ' + reqs.filter(u => !u.startsWith('http://127.0.0.1')).slice(0, 3).join(' '));
    /* full design in the editor (7 Dec 2026): the birthday draft (its placeholder images point at peakpickleball.us, so this comes after the check above) */
    await size(1440, 2600); await ev('location.hash="#/automations"'); await sleep(300); await ev('location.hash="#/edit/birthday/0"');
    ok(await until('!!document.querySelector("#pv iframe") && document.querySelector("#pv iframe").srcdoc.includes("Happy birthday from all of us at Peak") && document.querySelector("#pv iframe").srcdoc.includes("1730 Briargate")', 10000), 'the Peak birthday opens in the editor as a full design, with Outbox\'s footer');
    ok(await ev('document.querySelector("[data-dz=full]").getAttribute("aria-pressed")==="true" && /may land in Promotions/.test(document.querySelector("#dznote").textContent) && !!document.querySelector("#ptx textarea") && document.querySelectorAll("#blocks .blk.full").length===1'), 'Full design is chosen; the Promotions note; the plain-text box; one Custom HTML block');
    ok(await until('/Promotions/.test(document.querySelector("#pv .tabi").textContent)'), 'the preview\'s inbox line says likely Promotions');
    await sleep(800); await shot('birthday-full-desktop');
    await ev('document.querySelector("[data-v=phone]").click()'); ok(await until('document.querySelector("#pv").classList.contains("phone") && !!document.querySelector("#pv iframe")'), 'the phone-width preview');
    await sleep(800); ok(await ev('(()=>{const d=document.querySelector("#pv iframe").contentDocument;return d.documentElement.clientWidth<=380})()'), 'the phone preview is phone width (under 380 px), so the columns stack'); await shot('birthday-full-phone');
    await ev('document.querySelector("[data-v=desktop]").click()');
    await ev('document.querySelector("[data-k=text]").click()'); ok(await until('/Hi Alex, thanks for being part of Peak|Hi \\w+, thanks/.test(document.querySelector("#pv pre").textContent) && /Unsubscribe: http/.test(document.querySelector("#pv pre").textContent)'), 'the plain-text version, with the footer');
    await ev('document.querySelector("[data-k=html]").click()');
    await ev('location.hash="#/edit/welcome-play/0"'); ok(await until('!!document.querySelector("#pv iframe") && document.querySelector("[data-dz=light]").getAttribute("aria-pressed")==="true"', 8000), 'a plan welcome (a service email) opens in Light');
    await ev('window.confirm=()=>false; document.querySelector("[data-dz=full]").click()'); await sleep(300);
    ok(await ev('document.querySelector("[data-dz=light]").getAttribute("aria-pressed")==="true" && !document.querySelector("[data-add=hero]")'), 'a service email asks before going to full design (answered no: it stays Light)');
    await ev('window.confirm=()=>true; document.querySelector("[data-dz=full]").click()'); ok(await until('!!document.querySelector("[data-add=hero]") && /service email: Light is recommended/.test(document.querySelector("#dznote").textContent)'), 'answered yes: the full-design blocks appear, with the service-email note');
    for (const t of ['hero', 'band', 'offer', 'cols', 'plans', 'bigbutton', 'html']) await ev('document.querySelector("[data-add=' + t + ']").click()');
    ok(await until('document.querySelectorAll("#blocks .blk.full").length===7 && document.querySelector("#pv iframe").srcdoc.includes("class=\\"col\\"")', 8000), 'every new block adds and previews');
    await sleep(600); await shot('editor-all-blocks');
    /* 14 Dec 2026: the editor's image addresses (hero, the two columns) have Upload too; an upload fills the address and the preview uses it */
    ok(await ev('document.querySelectorAll("#blocks .srcup [data-upe]").length===3'), 'the editor: an Upload button beside each image address (the hero and both columns)');
    { const doc = await cdp('DOM.getDocument', { depth: -1, pierce: true }), q = await cdp('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '#blocks .srcup [data-upef]' });
      await cdp('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [path.join(R, 'photo-fixtures', 'page.jpg')] }); }
    ok(await until('/\\/auto\\/a\\.php\\?w=[a-z0-9-]+&p=[a-f0-9]{32}\\.jpg$/.test(document.querySelector("#blocks .srcup input[data-k=src]").value) && /a\\.php\\?w=[a-z0-9-]+&amp;p=[a-f0-9]{32}\\.jpg/.test(document.querySelector("#pv iframe").srcdoc)', 10000), 'Upload in the editor: the hero\'s address is the uploaded photo, and the preview shows it');
    ok(errs.length === 0, 'no script errors in the full-design editor: ' + errs.slice(0, 3).join(' | '));
    await size(1440, 950);
    ws.close();
  } finally { ch.kill(); }
} finally { srv.kill(); }
console.log(`auto-test: ${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
