// The Traverse home's two server pages (12 Dec 2026): api/todo.php (the to-do card's counts) and connections/ (the Connections list), on
// PHP's own server over a made-up site: Matthew's one sign-in (a stand-in J.A.R.V.I.S. pass), posts, prospects and the private list.
//   node assistant/home/tests/home-test.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'home-test-')), PUB = path.join(T, 'public_html', 'home-bb5624');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const w = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
for (const f of ['api/todo.php', 'api/numbers.php', 'api/presence.php', 'connections/index.php']) w(path.join(PUB, f), fs.readFileSync(path.join(REPO, 'assistant/home', f)));
w(path.join(T, 'owner-signin/owner.php'), fs.readFileSync(path.join(REPO, 'shared/owner-signin/owner.php')));
const tok = crypto.randomBytes(32).toString('hex');
w(path.join(T, 'jv/owner-pass.json'), JSON.stringify({ [crypto.createHash('sha256').update(tok).digest('hex')]: { at: Math.floor(Date.now() / 1000) } }));
const post = (client, status, type, req) => ({ client, status, type, requests: req ? [{ answered: false }] : [] });
w(path.join(T, 'post-calendar-data/state.json'), JSON.stringify({ posts: { a: post('sixfold', 'draft', 'single'), b: post('sixfold', 'draft', 'newsletter'), c: post('sixfold', 'published', 'newsletter'),
  d: { ...post('sixfold', 'published', 'single'), at: Math.floor(Date.now() / 1000) - 86400 }, e: { ...post('sixfold', 'published', 'photoset'), at: Math.floor(Date.now() / 1000) - 60 * 86400 }, f: post('sixfold', 'approved', 'single') } }));
w(path.join(T, 'post-calendar-surge-data/state.json'), JSON.stringify({ posts: { a: post('surge', 'draft', 'single'), b: post('surge', 'draft', 'single', true), c: post('surge', 'draft', 'photoset') } }));
fs.mkdirSync(path.join(T, 'post-calendar-traverse-data'), { recursive: true });   // a new calendar: no state yet = 0
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
const ev = [{ t: 'next', id: 'a', next: { date: day(-2), what: '' } }, { t: 'next', id: 'b', next: { date: day(0), what: '' } }, { t: 'next', id: 'c', next: { date: day(3), what: '' } },
  { t: 'next', id: 'd', next: { date: day(-1), what: '' } }, { t: 'status', id: 'd', status: 'no' }, { t: 'warm', id: 'e' }, { t: 'warm', id: 'f' }, { t: 'status', id: 'f', status: 'talking' }, { t: 'sent', id: 'g' },
  { t: 'sent', id: 'g', at: Math.floor(Date.now() / 1000) - 86400 }, { t: 'sent', id: 'h', at: 1 }, { t: 'bounce', id: 'h' }, { t: 'lead', id: 'n1' }, { t: 'status', id: 'h', status: 'customer' }];
w(path.join(T, 'traverse-prospects-data/seed.json'), JSON.stringify({ built: '2026-10-27', leads: Array.from({ length: 10 }, (x, i) => ({ id: 'l' + i })) }));
w(path.join(T, 'traverse-prospects-data/queue.json'), JSON.stringify([{ id: 'q1' }, { id: 'q2' }]));
w(path.join(T, 'traverse-shared/clients/registry.json'), JSON.stringify({ clients: [] }));
w(path.join(T, 'traverse-prospects-data/events.log'), ev.map(e => JSON.stringify(e)).join('\n') + '\n');
w(path.join(T, 'home-private/connections.html'), fs.readFileSync(path.join(REPO, 'assistant/connections/connections.html')));
w(path.join(T, 'home-private/connections.pdf'), '%PDF-1.4 test');
w(path.join(T, 'home-private/register.json'), JSON.stringify({ open: 7, done: 3, lanes: { peak: 4, traverse: 3 }, changed: '2026-12-11T18:20:51-07:00' }));
const port = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn('php', ['-S', '127.0.0.1:' + port, '-t', path.join(T, 'public_html')], { env: { ...process.env, HOME_SITE: T, OWNER_JV_DATA: path.join(T, 'jv'), OWNER_PEAK_DESK_DATA: path.join(T, 'nopeak') }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 700));
const get = async (u, signed) => { const r = await fetch('http://127.0.0.1:' + port + '/home-bb5624/' + u, { headers: signed ? { Cookie: 'jvown=' + tok } : {} }); return { s: r.status, t: r.headers.get('content-type') || '', b: await r.text() }; };
try {
  let r = await get('api/todo.php'); ok(r.s === 401 && !r.b.includes('posts'), 'todo: signed out = 401, no counts');
  r = await get('api/todo.php', true); const j = JSON.parse(r.b);
  ok(r.s === 200 && j.ok, 'todo: Matthew signed in');
  ok(j.posts.sixfold_nl.n === 1, 'Sixfold: newsletters only (1 draft newsletter; its social drafts are Jen\'s)');
  ok(j.posts.surge.n === 2, 'Surge: drafts waiting, less one with an open change request');
  ok(j.posts.traverse.n === 0, 'Traverse: a calendar with no posts yet counts 0');
  ok(j.posts.peak === null, 'Peak: no data folder = null (left out, never 0)');
  ok(j.prospects.due.n === 2 && j.prospects.due.late === 1, 'prospects: due today and late, not future or knocked off');
  ok(j.register && j.register.open === 7 && j.register.lanes.peak === 4, 'register: the Full to-do list counts come through');
  ok(j.prospects.warm.n === 1, 'prospects: warm reply counted until the company moves on');
  // 12 Dec: the numbers bubbles' server part (api/numbers.php): Matthew only, counts from the files, each group with its source and as-of time
  r = await get('api/numbers.php'); ok(r.s === 401 && !r.b.includes('figs'), 'numbers: signed out = 401, no numbers');
  r = await get('api/numbers.php', true); const NJ = JSON.parse(r.b); const fig = (co, src, l) => { const g = (NJ.co[co] || []).find(g => g.src.startsWith(src)); const f = g && g.figs.find(f => f.l === l); return f ? f.n : undefined; };
  ok(NJ.ok && NJ.co.traverse.every(g => g.src && g.asOf) && NJ.co.sixfold.every(g => g.src && g.asOf), 'numbers: every group has a source and an as-of time');
  ok(fig('traverse', 'Prospect Desk', 'Companies on the desk') === 11 && fig('traverse', 'Prospect Desk', 'Emails sent in all') === 3 && fig('traverse', 'Prospect Desk', 'Companies emailed') === 2, 'numbers: prospects on the desk (seed + added), emails sent, companies emailed');
  ok(fig('traverse', 'Prospect Desk', 'Emails sent, last 7 days') === 1 && fig('traverse', 'Prospect Desk', 'Waiting in the send queue') === 2 && fig('traverse', 'Prospect Desk', 'Companies whose email bounced') === 1 && fig('traverse', 'Prospect Desk', 'Marked customer') === 1, 'numbers: last 7 days, queue, bounced, customers');
  ok(fig('traverse', 'Traverse client list', 'Clients signed up through the website') === 0 && fig('traverse', 'Marketing Calendar (Traverse)', 'Drafts waiting for an OK') === 0 && NJ.site.traverse.paused, 'numbers: Traverse clients 0 (a real 0 from the list), its Posts, the paused site');
  ok(fig('sixfold', 'Marketing Calendar (Sixfold', 'Drafts waiting for an OK') === 1 && fig('sixfold', 'Marketing Calendar (Sixfold', 'Published, last 30 days') === 1 && fig('sixfold', 'Marketing Calendar (Sixfold', 'Published in all') === 2 && fig('sixfold', 'Marketing Calendar (Sixfold', 'Approved, waiting for their time') === 1, 'numbers: Sixfold social posts (drafts, approved, 30 days, all)');
  ok(fig('sixfold', 'Newsletter', 'Issues waiting for your OK') === 1 && fig('sixfold', 'Newsletter', 'Issues sent in all') === 1, 'numbers: Sixfold newsletters apart');
  ok(fig('surge', 'Marketing Calendar (Surge)', 'Drafts waiting for an OK') === 3 && !r.b.includes('@'), 'numbers: Surge posts; no email address anywhere');
  r = await get('connections/'); ok(r.s === 200 && !r.b.includes('<table') && r.b.includes('yours only'), 'connections: signed out sees no list');
  r = await get('connections/?pdf=1'); ok(!r.t.includes('pdf'), 'connections: signed out gets no PDF');
  r = await get('connections/', true); const r0 = r; ok(r.b.includes('<table') && r.b.includes('Stripe') && r.b.includes('Updated 12 Dec 2026') && !r.b.includes('tv-foot'), 'connections: the list, its date, without the PDF\'s header and footer');
  ok(r.b.includes('class="tv-home"') && r.b.includes('?pdf=1'), 'connections: Home button and the PDF link');
  r = await get('connections/?pdf=1', true); ok(r.t === 'application/pdf' && r.b.startsWith('%PDF'), 'connections: the PDF for Matthew');
  // 12 Dec: the scheduled jobs part: the PDF's copy, replaced by the live copy when it is there and under a day old
  ok(r0.b.includes('Scheduled jobs') && r0.b.includes('data-job="srv-azure"') && r0.b.includes('Scans we still need') && r0.b.includes('As of'), 'jobs: the PDF copy is on the page');
  // 12 Dec: grouped by company: Universal first, then Peak, Sixfold, Traverse, Surge, Personal; each a fold with its counts and problems
  const grp = [...r0.b.matchAll(/<details class="cg" data-co="([a-z]+)"/g)].map(m => m[1]);
  ok(grp.join(',') === 'universal,peak,sixfold,traverse,surge,personal', 'groups: in order (' + grp.join(',') + ')');
  const blk = co => (r0.b.split('<details class="cg" data-co="' + co + '"')[1] || '').split('</details>')[0];
  ok(/Stripe/.test(blk('traverse')) && /Square/.test(blk('sixfold')) && /CourtReserve/.test(blk('peak')) && /LinkedIn/.test(blk('surge')) && /SimpleFIN/.test(blk('personal')) && /Azure/.test(blk('universal')), 'groups: each connection under its company, shared systems under Universal');
  ok(/data-job="square"/.test(blk('sixfold')) && /data-job="peak-nightly"/.test(blk('peak')) && /data-job="srv-azure"/.test(blk('universal')) && /data-job="jv-money"/.test(blk('personal')), 'groups: each job under its company');
  ok(/<b>Universal<\/b><span class="cg-n">\d+ connections · \d+ jobs<\/span><em class="cg-bad">1 job needs a look/.test(r0.b) && /data-co="peak"><summary>.*?No problems/.test(r0.b), 'groups: counts and problems on the group line (' + (r0.b.match(/<b>Universal<\/b>.*?<\/em>/) || [''])[0].replace(/<[^>]+>/g, ' ') + ')');
  ok((r0.b.match(/<tr\b/g) || []).length === (fs.readFileSync(path.join(REPO, 'assistant/connections/connections.html'), 'utf8').match(/<tr\b/g) || []).length, 'groups: every row of the list is on the page');
  const lf = path.join(T, 'home-private/connections-jobs.html');
  w(lf, '<!-- jobs:start -->\n<h2 id="jobs">Scheduled jobs</h2>\n<div class="tv-callout"><div class="tv-label">Live today 9:41 am</div>Needs a look.</div>\n<h3>Pulls</h3><p class="jobs-sub">x</p>\n<table class="jobs">\n<tr data-job="square" data-co="sixfold" data-bad="1"><td>LIVE-COPY-X</td><td>y</td><td><span class="jobs-st jobs-bad">Late</span></td></tr>\n</table>\n<!-- jobs:end -->\n');
  r = await get('connections/', true); ok(r.b.includes('LIVE-COPY-X') && !r.b.includes('data-job="srv-azure"') && r.b.includes('Stripe'), 'jobs: the live copy goes in its place');
  ok(/data-co="sixfold" data-bad="1"><summary>.*?1 job needs a look/.test(r.b) && /Live today 9:41 am/.test(r.b), 'groups: a late job in the live copy flags its company');
  r = await get('connections/'); ok(!r.b.includes('LIVE-COPY-X'), 'jobs: signed out sees no live copy');
  const old = Date.now() / 1000 - 2 * 86400; fs.utimesSync(lf, old, old);
  r = await get('connections/', true); ok(!r.b.includes('LIVE-COPY-X') && r.b.includes('data-job="srv-azure"'), 'jobs: a live copy over a day old is not used');
  w(lf, '<script>x</script>'); r = await get('connections/', true); ok(!r.b.includes('<script>x') && r.b.includes('data-job="srv-azure"'), 'jobs: a file without the markers is not used');
  /* 31 Dec 2026: a consulting client's online numbers (api/presence.php): Matthew only; the weekly runs as sent; manual numbers typed in,
     checked (known field, number in range, a real past date, same origin), one per field and day (the later wins) */
  const PD = path.join(T, 'consulting-presence-data');
  w(path.join(PD, 'clients.json'), fs.readFileSync(path.join(REPO, 'traverse/consulting/presence/clients.json')));
  const run = (at, fo, perf, err) => ({ at, asOf: at.slice(0, 10) + ' 06:20', client: 'activenutrition', groups: [
    { k: 'website', src: 'Website (activenutritioncos.com)', href: 'https://activenutritioncos.com/', asOf: at.slice(0, 10) + ' 06:20', figs: [{ k: 'up', l: 'Home page answers', v: 'Yes' }, { k: 'desc', l: 'Search description (meta description)', v: 'No' }] },
    { k: 'lighthouse', src: 'Mobile page test (Lighthouse, run on Jarvis)', href: '', asOf: '', figs: perf == null ? [] : [{ k: 'lh_performance', l: 'Speed score (of 100)', n: perf }], ...(err ? { error: err } : {}) },
    { k: 'facebook', src: 'Facebook page (public preview)', href: 'https://www.facebook.com/Active107', asOf: '', figs: [{ k: 'followers', l: 'Followers', n: fo }] }] });
  w(path.join(PD, 'activenutrition.jsonl'), [run('2026-12-31T16:11:00Z', 1675, 85), run('2027-01-04T13:20:00Z', 1690, null, 'The page test did not finish')].map(x => JSON.stringify(x)).join('\n') + '\n');
  const pres = async (q, signed, body, hdr = {}) => { const r = await fetch('http://127.0.0.1:' + port + '/home-bb5624/api/presence.php' + q, { method: body ? 'POST' : 'GET', headers: { ...(signed ? { Cookie: 'jvown=' + tok } : {}), ...(body ? { 'Content-Type': 'application/json', 'X-Presence': '1' } : {}), ...hdr }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => null) }; };
  let P = await pres('?c=activenutrition'); ok(P.s === 401 && !P.j.runs, 'presence: signed out = 401, no numbers');
  P = await pres('?c=activenutrition', false, { k: 'google_reviews', n: 5, date: '2026-12-30' }); ok(P.s === 401 && !fs.existsSync(path.join(PD, 'activenutrition-manual.jsonl')), 'presence: signed out cannot type a number in');
  P = await pres('?c=nosuch', true); ok(P.s === 404, 'presence: an unknown client = 404');
  P = await pres('?c=../x', true); ok(P.s === 404, 'presence: a bad client name = 404');
  P = await pres('?c=activenutrition', true);
  ok(P.s === 200 && P.j.ok && P.j.client.name === 'Active Nutrition' && P.j.runs.length === 2 && P.j.runs[1].groups[1].error, 'presence: both runs come through, a source not read keeps its error (never 0)');
  ok(P.j.manual.fields.map(f => f.k).join(',') === 'google_rating,google_reviews,ig_followers,ig_posts,yelp_rating,yelp_reviews' && P.j.manual.fields.every(f => f.why && f.src) && P.j.manual.entries.length === 0, 'presence: the manual fields, each with its source and why; none typed yet');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_rating', n: '4.74', date: '2026-12-30' }); ok(P.s === 200 && P.j.manual.entries.length === 1 && P.j.manual.entries[0].n === 4.7, 'presence: a rating typed in, kept to 1 decimal');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_rating', n: '4.8', date: '2026-12-30' }); ok(P.j.manual.entries.length === 1 && P.j.manual.entries[0].n === 4.8, 'presence: the same field and day again replaces it');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_reviews', n: 109, date: '2026-12-29' }); ok(P.j.manual.entries.length === 2 && P.j.manual.entries[0].date === '2026-12-29', 'presence: entries come oldest first');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_rating', n: 6, date: '2026-12-30' }); ok(P.s === 400, 'presence: a rating over 5 is refused');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_reviews', n: 'lots', date: '2026-12-30' }); ok(P.s === 400, 'presence: not a number is refused');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'tiktok', n: 3, date: '2026-12-30' }); ok(P.s === 400, 'presence: an unknown field is refused');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_reviews', n: 3, date: '2099-01-01' }); ok(P.s === 400, 'presence: a future date is refused');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_reviews', n: 3, date: '2026-02-31' }); ok(P.s === 400, 'presence: a date that does not exist is refused');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_reviews', n: 3, date: '2026-12-30' }, { Origin: 'https://evil.example' }); ok(P.s === 403, 'presence: another site cannot post');
  P = await pres('?c=activenutrition&a=manual', true, { k: 'google_reviews', n: 3, date: '2026-12-30' }, { 'X-Presence': '' }); ok(P.s === 400, 'presence: a post without the page\'s header is refused');
  ok((fs.statSync(path.join(PD, 'activenutrition-manual.jsonl')).mode & 0o777) === 0o600, 'presence: the typed-in file is private (600)');
  /* 31 Dec 2026 (rebuilt page): plan states, what she has shared, meeting notes; all in <client>-state.json (600), Matthew only */
  const SF = path.join(PD, 'activenutrition-state.json');
  P = await pres('?c=activenutrition', true);
  ok(P.j.client.plan.length === 3 && P.j.client.plan.map(p => p.items.length).join() === '9,5,5' && P.j.client.shared.length === 8 && P.j.client.card.owner && P.j.client.docs.length === 3, 'presence: the config comes through (3 phases 9/5/5, 8 shared items, card, 3 docs)');
  ok(!JSON.stringify(P.j.client).match(/"access"/), 'presence: no account-access list (consulting only)');
  P = await pres('?c=activenutrition&a=state', false, { id: 'p1_1', s: 'done' }); ok(P.s === 401 && !fs.existsSync(SF), 'presence: signed out cannot change the plan');
  P = await pres('?c=activenutrition&a=state', true, { id: 'p1_1', s: 'shared' }); ok(P.s === 200 && P.j.state.plan.p1_1.s === 'shared' && /^\d{4}-\d{2}-\d{2}$/.test(P.j.state.plan.p1_1.date), 'presence: a recommendation shared with her, with the day');
  P = await pres('?c=activenutrition&a=state', true, { id: 'p1_1', s: 'done' }); ok(P.j.state.plan.p1_1.s === 'done', 'presence: then done');
  P = await pres('?c=activenutrition&a=state', true, { id: 'p1_1', s: 'suggested' }); ok(!P.j.state.plan.p1_1, 'presence: back to suggested clears it');
  P = await pres('?c=activenutrition&a=state', true, { id: 'p1_1', s: 'finished' }); ok(P.s === 400, 'presence: an unknown state is refused');
  P = await pres('?c=activenutrition&a=state', true, { id: 'p9_9', s: 'done' }); ok(P.s === 400, 'presence: an unknown recommendation is refused');
  P = await pres('?c=activenutrition&a=state', true, { id: 'p1_2', s: 'done' }, { Origin: 'https://evil.example' }); ok(P.s === 403, 'presence: another site cannot change the plan');
  P = await pres('?c=activenutrition&a=tick', true, { list: 'shared', id: 's_name', on: true }); ok(P.s === 200 && P.j.state.shared.s_name.date, 'presence: a shared item ticked, with the day');
  P = await pres('?c=activenutrition&a=tick', true, { list: 'shared', id: 's_name', on: false }); ok(!P.j.state.shared.s_name, 'presence: and unticked');
  P = await pres('?c=activenutrition&a=tick', true, { list: 'plan', id: 'p1_1', on: true }); ok(P.s === 400, 'presence: tick is only for the shared list');
  P = await pres('?c=activenutrition&a=note', true, { date: '2026-12-31', text: 'Met at noon.', next: 'Send the plan.' }); const n1 = P.j.state.notes[0];
  ok(P.s === 200 && n1 && /^n[a-f0-9]{10}$/.test(n1.id) && n1.text === 'Met at noon.' && n1.next === 'Send the plan.', 'presence: a meeting note added');
  P = await pres('?c=activenutrition&a=note', true, { date: '2027-01-07', text: 'Second.', next: '' }); ok(P.j.state.notes.length === 2 && P.j.state.notes[0].text === 'Second.', 'presence: notes newest first');
  P = await pres('?c=activenutrition&a=note', true, { id: n1.id, date: '2026-12-31', text: 'Met at noon, edited.', next: '' }); ok(P.j.state.notes.find(n => n.id === n1.id).text === 'Met at noon, edited.' && P.j.state.notes.find(n => n.id === n1.id).edited, 'presence: a note edited');
  P = await pres('?c=activenutrition&a=note', true, { date: '2026-12-31', text: 'x'.repeat(6001), next: '' }); ok(P.s === 400, 'presence: a note too long is refused');
  P = await pres('?c=activenutrition&a=note', true, { date: '2026-12-31', text: '  ', next: '' }); ok(P.s === 400, 'presence: an empty note is refused');
  P = await pres('?c=activenutrition&a=note', true, { id: 'n0000000000', date: '2026-12-31', text: 'a', next: '' }); ok(P.s === 404, 'presence: editing a note that is not there = 404');
  P = await pres('?c=activenutrition&a=note', true, { id: '../x', date: '2026-12-31', text: 'a', next: '' }); ok(P.s === 400, 'presence: a bad note id is refused');
  P = await pres('?c=activenutrition&a=notedel', true, { id: n1.id }); ok(P.j.state.notes.length === 1 && P.j.state.notes[0].text === 'Second.', 'presence: a note deleted');
  P = await pres('?c=activenutrition&a=notedel', true, { id: P.j.state.notes[0].id }); ok(P.j.state.notes.length === 0, 'presence: the last note deleted');
  ok((fs.statSync(SF).mode & 0o777) === 0o600, 'presence: the state file is private (600)');
  P = await pres('?c=activenutrition&a=nosuch', true, {}); ok(P.s === 400, 'presence: an unknown action is refused');
  /* 12 Dec 2026 (Matthew: "go ahead with the compact to do strip"): the To do card in a real browser: one line per company, zeros hidden,
     "all clear", every count a link to its old place, the register on one line, Show/Hide remembered; screenshots at 1366 and 390 wide
     (HOME_SHOTS=<folder>). Needs PUPPETEER_CORE (a puppeteer-core folder); without it these checks are skipped and say so. */
  const PC = [process.env.PUPPETEER_CORE, '/tmp/claude-1000/s/112285916551/scratchpad/node_modules/puppeteer-core'].find(p => p && fs.existsSync(path.join(p, 'lib/esm/puppeteer/puppeteer-core.js')));
  if (!PC) console.log('home-test: PUPPETEER_CORE not set: the To do strip checks were skipped');
  else {
    for (const f of ['index.html', 'home.js', 'home.css', 'app-icons.js', 'icon.svg', 'traverse-mark-reverse.svg', 'traverse-mark-color.svg', 'pk.js', 'sixfold/index.html', 'traverse/index.html', 'surge/index.html', 'sixfold/sixfold-mark.svg', 'surge/surge-wordmark-white.svg', 'traverse/365-badge.png', 'consulting/index.html']) w(path.join(PUB, f), fs.readFileSync(path.join(REPO, 'assistant/home', f)));
    /* a stand-in for the Peak app's answer (his Peak sign-in): 435 five-star waiting, 2 to sign, reviews 9 (7 low), 0 follow-ups, 1 inbox, 4 leads */
    w(path.join(T, 'public_html/peak-desk-28d38d/api/desk.php'), `<?php header('Content-Type: application/json'); if (($_GET['action'] ?? '') === 'myleads') { echo '{"ok":true,"counts":{"open":4}}'; exit; }
echo json_encode(['ok' => true, 'name' => 'Matthew Sharpe', 'summary' => ['five' => ['n' => 12, 'waiting' => 435], 'tosign' => ['n' => 2]], 'tiles' => [['k' => 'reviews', 'n' => ['waiting' => 9, 'low' => 7]], ['k' => 'desk', 'n' => ['due' => 0, 'late' => 0, 'inbox' => 1]], ['k' => 'numbers', 'n' => ['label' => 'paying members', 'now' => 312, 'before' => 308, 'asOf' => '2026-12-11']]]]);`);
    /* a stand-in for the Sixfold 365 app (its own sign-in: cookie sfr): the Stats page and Square page answers; no cookie = 401 */
    w(path.join(T, 'public_html/api/rounds.php'), `<?php header('Content-Type: application/json'); if (empty($_COOKIE['sfr'])) { http_response_code(401); echo '{"ok":false}'; exit; }
if (($_GET['action'] ?? '') === 'squarepage') { echo '{"ok":true,"connected":true,"answer":true,"totals":{"today":0,"week":1250.5,"all":2071}}'; exit; }
echo json_encode(['ok' => true, 'today' => '2026-12-12', 'last' => ['from' => '2026-11-30', 'to' => '2026-12-06', 'jobs' => [['price' => 400], ['price' => 349]], 'leads' => ['meta' => 3, 'messenger' => 2], 'quotes' => 4, 'booked' => 2],
  'this' => ['jobs' => [['price' => 500]], 'holds' => []], 'proj' => ['close' => 0.47, 'quoted' => 17, 'won' => 8, 'weeks' => [['total' => 1000], ['total' => 500]]], 'plans' => ['list' => [], 'mrr' => 0],
  'doors' => ['last' => ['doors' => 120, 'talked' => 30]], 'ads' => [['label' => 'Instant Form', 'src' => 'meta', 'spend' => 2663.46, 'leads' => 145, 'jobs' => 11, 'perJob' => 242.13, 'asof' => '2026-11-19']],
  'web' => ['n' => 9], 'qr' => ['answer' => true, 'pieces' => [['scans' => 5, 'leads' => 1, 'jobs' => 0]]]]);`);
    const puppeteer = (await import(pathToFileURL(path.join(PC, 'lib/esm/puppeteer/puppeteer-core.js')).href)).default;
    const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--disable-gpu'] });
    try {
      const pg = await br.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
      await pg.setCookie({ name: 'jvown', value: tok, domain: '127.0.0.1', path: '/' });
      await pg.setViewport({ width: 1366, height: 900 });
      await pg.goto('http://127.0.0.1:' + port + '/home-bb5624/', { waitUntil: 'networkidle0' });
      await pg.waitForFunction(() => !document.querySelector('#todo-body') || !/Loading/.test(document.querySelector('#todo-body').textContent), { timeout: 5000 }).catch(() => {});
      const S = await pg.evaluate(() => {
        const b = document.getElementById('todo-body'); const line = co => b.querySelector('.tdl[data-co=' + co + ']');
        const links = co => [...line(co).querySelectorAll('a.tdi')].map(a => ({ t: a.textContent.trim(), h: a.getAttribute('href'), title: a.title }));
        const reg = b.querySelector('a.reg');
        return { lines: b.querySelectorAll('.tdl').length, peak: links('peak'), sixfold: links('sixfold'), traverse: links('traverse'), surge: links('surge'),
          sixText: line('sixfold').textContent, travText: line('traverse').textContent, reg: reg && reg.textContent.replace(/\s+/g, ' ').trim(), regH: reg && reg.getAttribute('href'),
          regLines: reg ? Math.round(reg.getBoundingClientRect().height / parseFloat(getComputedStyle(reg).lineHeight || '20')) : 0, h: b.getBoundingClientRect().height,
          peakTop: line('peak').getBoundingClientRect().height };
      });
      ok(S.lines === 4, 'strip: one line per company (' + S.lines + ')');
      ok(S.peak.map(x => x.t).join('|') === '12 5-star replies|2 to sign|9 reviews 7 at 1–3 stars|4 leads|1 inbox', 'strip: Peak counts in order, zeros hidden, sub-notes small (' + S.peak.map(x => x.t).join('|') + ')');
      ok(S.peak.find(x => /reviews/.test(x.t)).h === '/peak-desk-28d38d/reviews/' && S.peak.find(x => /leads/.test(x.t)).h === '/peak-desk-28d38d/#myleads' && /Review replies to approve \(7 at 1–3 stars\)/.test(S.peak.find(x => /reviews/.test(x.t)).title), 'strip: each count links where its row did, the full words as its tooltip');
      ok(S.sixfold.length === 1 && S.sixfold[0].t === '1 newsletter' && /issues only/.test(S.sixfold[0].title) && S.sixfold[0].h === '/posts-ab8c57/', 'strip: Sixfold newsletter count ' + JSON.stringify(S.sixfold));
      ok(S.traverse.map(x => x.t).join('|') === '2 follow-ups 1 late|1 warm reply' && !/posts/.test(S.travText), 'strip: Traverse follow-ups and warm replies; its 0 posts hidden ' + JSON.stringify(S.traverse));
      ok(S.surge.length === 1 && S.surge[0].t === '2 posts', 'strip: Surge posts');
      ok(/^7 open · 4 Peak · 3 Traverse ?›$/.test(S.reg) && /claude\.ai\/artifact/.test(S.regH), 'register: one line, linking to the register (' + S.reg + ')');
      ok(S.h < 260, 'strip: compact on a 1366 screen (' + Math.round(S.h) + 'px)');
      if (process.env.HOME_SHOTS) { fs.mkdirSync(process.env.HOME_SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'todo-strip-1366.png') }); }
      /* a company with nothing: "all clear" */
      w(path.join(T, 'post-calendar-surge-data/state.json'), JSON.stringify({ posts: {} }));
      await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      ok(await pg.evaluate(() => { const l = document.querySelector('.tdl[data-co=surge]'); return !l.querySelector('a') && /all clear/.test(l.textContent); }), 'strip: a company with nothing waiting says all clear');
      /* Show / Hide remembered */
      await pg.click('.tdtog'); ok(await pg.evaluate(() => document.getElementById('todo-body').hidden && localStorage.getItem('home.todo.open') === '0'), 'strip: Hide folds it and is remembered');
      await pg.reload({ waitUntil: 'networkidle0' }); ok(await pg.evaluate(() => document.getElementById('todo-body').hidden), 'strip: still folded after a reload');
      await pg.click('.tdtog'); ok(await pg.evaluate(() => !document.getElementById('todo-body').hidden), 'strip: Show opens it again');
      await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      const sw = await pg.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 391, 'strip: a phone does not scroll sideways (' + sw + ')');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'todo-strip-390.png') });
      ok(await pg.evaluate(() => !!document.querySelector('a.ib[href="/home-bb5624/signin/"]')), 'the Sign-in key button is on the home');
      /* 12 Dec 2026: numbers on the company cards, the numbers bubbles on the Traverse, Sixfold and Surge homes, and the smaller website cards */
      const base = 'http://127.0.0.1:' + port + '/home-bb5624/';
      w(path.join(T, 'post-calendar-surge-data/state.json'), JSON.stringify({ posts: { a: post('surge', 'draft', 'single'), b: post('surge', 'draft', 'single', true), c: post('surge', 'draft', 'photoset') } }));
      await pg.setViewport({ width: 1366, height: 900 });
      await pg.goto(base, { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      let C = await pg.evaluate(() => [...document.querySelectorAll('.clients .client')].map(a => { const n = a.querySelector('.cnum'); return n && !n.hidden ? n.textContent : ''; }));
      ok(C[0] === '3 prospect emails sent · 0 website sign-ups' && C[1] === '312 paying members (+4 on last week)' && C[2] === '' && C[3] === '3 post drafts · 0 published', 'cards: numbers lines; Sixfold blank without its app sign-in ' + JSON.stringify(C));
      await pg.setCookie({ name: 'sfr', value: 'x', domain: '127.0.0.1', path: '/' });
      await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300));
      C = await pg.evaluate(() => document.querySelectorAll('.clients .client')[2].querySelector('.cnum').textContent);
      ok(C === 'Last week: 2 jobs · $749', 'cards: Sixfold line from its app (' + C + ')');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'main-cards-1366.png'), fullPage: true });
      const nums = async (co) => { await pg.goto(base + co + '/', { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400));
        return pg.evaluate(() => { const b = document.querySelector('section[data-co] .nb'); return { groups: [...b.querySelectorAll('.nbg')].map(g => ({ src: g.querySelector('.nbs').textContent, href: g.querySelector('.nbs').getAttribute('href'), asof: (g.querySelector('.nba') || {}).textContent || '', figs: [...g.querySelectorAll('.nbf div')].map(d => d.querySelector('b').textContent + '=' + d.querySelector('span').textContent) })), notes: [...b.querySelectorAll('.nbm')].map(p => p.textContent) }; }); };
      let N = await nums('sixfold');
      const g0 = N.groups.find(g => g.src === 'Sixfold 365 app, Stats page');
      ok(g0 && g0.asof === 'Live' && g0.figs.includes('2=Jobs last week') && g0.figs.includes('$749=Work last week (job prices)') && g0.figs.includes('5=New leads last week') && g0.figs.some(f => f.startsWith('47%=Close rate')) && g0.figs.includes('$1,500=The app’s six-week projection (booked + quotes × close rate + plans)'), 'Sixfold numbers: the app\'s Stats page ' + JSON.stringify(g0 && g0.figs));
      const ga = N.groups.find(g => g.src === 'Meta ads');
      ok(ga && ga.asof === 'As of Nov 19' && ga.figs.includes('$2,663=Instant Form: spend in all') && ga.figs.includes('11=Instant Form: jobs'), 'Sixfold numbers: Meta ads with the typed-in date ' + JSON.stringify(ga));
      ok(N.groups.some(g => g.src.startsWith('Square') && g.figs.includes('$1,251=Money in, last 7 days')) && N.groups.some(g => g.src.startsWith('Marketing Calendar (Sixfold') && g.href === '/posts-ab8c57/' && /^As of /.test(g.asof)) && N.groups.some(g => g.src.startsWith('Newsletter')), 'Sixfold numbers: Square, Posts and newsletter, each with a source link and as-of');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'sixfold-numbers-1366.png'), fullPage: true });
      N = await nums('surge'); ok(N.groups.length === 1 && N.groups[0].figs.includes('3=Drafts waiting for an OK') && N.notes.some(t => /LinkedIn and Facebook/.test(t)), 'Surge numbers: Posts, and what is not pulled said ' + JSON.stringify(N));
      N = await nums('traverse');
      ok(N.groups.map(g => g.src.split(' (')[0]).join('|') === 'Prospect Desk|Traverse client list|Marketing Calendar' && N.notes.some(t => /paused/.test(t)), 'Traverse numbers: prospects, clients, posts, the paused site ' + JSON.stringify(N.groups.map(g => g.src)));
      /* 13 Dec 2026 (Matthew: "the numbers sections in each home page needs to be stored in a bubble"): closed to start, title + one line, a tap opens it, remembered */
      await pg.goto(base + 'sixfold/', { waitUntil: 'networkidle0' }); await pg.evaluate(() => localStorage.removeItem('home.nums.open.sixfold')); await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400));
      const NB = () => pg.evaluate(() => { const w = document.querySelector('section[data-co] .nbx'), b = w.querySelector('.nbi'), t = w.querySelector('.nbtog'); return { shut: w.classList.contains('shut'), hidden: b.hidden, h: Math.round(w.getBoundingClientRect().height), title: t.querySelector('.nbtl b').textContent, sum: t.querySelector('.nbsum').textContent, exp: t.getAttribute('aria-expanded'), h2s: document.querySelectorAll('section[data-co] h2').length }; });
      let nb = await NB();
      ok(nb.shut && nb.hidden && nb.exp === 'false' && nb.h < 90 && nb.title === 'Benchmark' && nb.sum === 'Last week: 2 jobs · $749' && nb.h2s === 1, 'numbers bubble: closed to start, title + one line ' + JSON.stringify(nb));
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'sixfold-numbers-shut-1366.png'), fullPage: true });
      await pg.click('section[data-co] .nbtog'); nb = await NB();
      ok(!nb.shut && !nb.hidden && nb.exp === 'true' && nb.h > 300, 'numbers bubble: a tap opens the full numbers ' + JSON.stringify(nb));
      await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 300)); nb = await NB();
      ok(!nb.shut, 'numbers bubble: stays open on this device after a reload');
      await pg.click('section[data-co] .nbtog'); await pg.goto(base + 'surge/', { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400)); nb = await NB();
      ok(nb.shut && nb.sum === '3 post drafts · 0 published', 'numbers bubble: Surge closed, its own line ' + JSON.stringify(nb));
      await pg.goto(base + 'traverse/', { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400));
      const WB = async () => pg.evaluate(() => { const s = [...document.querySelectorAll('section')].find(x => x.getAttribute('aria-label') === 'Websites'); return [...s.querySelectorAll('.client')].map(a => { const r = a.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), img: !!a.querySelector('.lg img'), url: a.textContent }; }); });
      let wb = await WB();
      ok(wb.length === 4 && new Set(wb.map(x => x.top)).size === 1 && wb.every(x => x.img && x.h < 170), 'websites: all 4 on one line at 1366, picture kept, smaller ' + JSON.stringify(wb.map(x => [x.top, x.w, x.h])));
      ok(/traverseplatforms\.com/.test(wb[0].url) && /365aeration\.com/.test(wb[1].url), 'websites: the address stays on each');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'traverse-home-1366.png'), fullPage: true });
      await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400));
      wb = await WB(); ok(new Set(wb.map(x => x.top)).size === 2 && new Set(wb.map(x => x.left)).size === 2, 'websites: two by two on a phone ' + JSON.stringify(wb.map(x => [x.top, x.left])));
      ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 391, 'Traverse home: no sideways scroll on a phone');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'traverse-home-390.png'), fullPage: true });
      await pg.goto(base + 'sixfold/', { waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400));
      ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 391, 'Sixfold home: no sideways scroll on a phone');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'sixfold-numbers-390.png'), fullPage: true });
      /* someone without Matthew's sign-in (e.g. Jen with her own Sixfold app sign-in): only the app's own answers, nothing from api/numbers.php */
      await pg.deleteCookie({ name: 'jvown', domain: '127.0.0.1', path: '/' }); await pg.reload({ waitUntil: 'networkidle0' }); await new Promise(r => setTimeout(r, 400));
      N = await pg.evaluate(() => [...document.querySelectorAll('.nbg .nbs')].map(a => a.textContent));
      ok(N.length && N.every(t => !/^Marketing Calendar|^Newsletter/.test(t)), 'Sixfold numbers: without Matthew\'s sign-in only the app\'s own numbers ' + JSON.stringify(N));
      /* 13 Dec 2026 (Matthew: "Remove the how to use document from my main home page"): no How to use on any home, bar or tile, at 1366 and 390 */
      for (const [vp, tag] of [[{ width: 1366, height: 900 }, 1366], [{ width: 390, height: 844, isMobile: true, hasTouch: true }, 390]]) for (const pgn of ['', 'sixfold/', 'surge/', 'traverse/']) {
        await pg.setViewport(vp); await pg.goto(base + pgn, { waitUntil: 'domcontentloaded' }); await new Promise(r => setTimeout(r, 900));
        const H = await pg.evaluate(() => ({ id: !!document.getElementById('howto'), link: [...document.querySelectorAll('a')].some(a => /howto/i.test(a.getAttribute('href') || '') || /how to use/i.test(a.textContent + ' ' + (a.getAttribute('aria-label') || ''))) }));
        ok(!H.id && !H.link, 'no How to use on /' + pgn + ' at ' + tag + ' ' + JSON.stringify(H));
      }
      /* 31 Dec 2026 (rebuilt): the consulting page: six score tiles (first against latest, sparkline, a missing typed-in number has its own
         Add), website health, the plan's states, what she has shared, notes, documents, the report; light and dark, 1366 and 390 wide
         (HOME_SHOTS) */
      await pg.setCookie({ name: 'jvown', value: tok, domain: '127.0.0.1', path: '/' });   /* signed back in (the checks above signed out) */
      const CU = 'http://127.0.0.1:' + port + '/home-bb5624/consulting/?c=activenutrition';
      for (const theme of ['light', 'dark']) for (const [vp, tag] of [[{ width: 1366, height: 900 }, 'computer-1366'], [{ width: 390, height: 844, isMobile: true, hasTouch: true }, 'phone-390']]) {
        await pg.setViewport(vp); await pg.goto(CU, { waitUntil: 'domcontentloaded' }); await pg.evaluate(t => localStorage.setItem('traverse.theme', t), theme);
        await pg.goto(CU, { waitUntil: 'networkidle0' }); await pg.waitForSelector('.cx-tile', { timeout: 5000 }).catch(() => {});
        const Q = await pg.evaluate(() => { const T = k => document.querySelector('.cx-tile[data-k=' + k + ']'); return { h1: document.getElementById('ttl').textContent, tiles: document.querySelectorAll('.cx-tile').length,
          fb: T('fb')?.innerText || '', fbSpark: !!T('fb')?.querySelector('svg.cx-sp'), fbUp: !!T('fb')?.querySelector('.cx-d.up'), speed: T('speed')?.innerText || '', igAdd: !!T('ig')?.querySelector('form.cx-add'),
          checks: document.querySelectorAll('#health .cx-checks li').length, fixes: document.querySelectorAll('#health .cx-fix b').length, sel: document.querySelectorAll('#plan select.cx-st').length,
          dfy: [...document.querySelectorAll('#plan .cx-tag')].filter(t => /priced separately/.test(t.textContent)).length, shared: document.querySelectorAll('#shared input[type=checkbox]').length,
          docs: [...document.querySelectorAll('#docs a.cx-doc')].map(a => a.getAttribute('href')), access: /access/i.test(document.querySelector('#main').innerText.replace(/Accessibility/g, '')),
          wide: document.documentElement.scrollWidth <= innerWidth + 1, dark: document.documentElement.getAttribute('data-theme') }; });
        ok(Q.h1 === 'Active Nutrition' && Q.tiles === 6, 'consulting ' + theme + ' ' + tag + ': title and six score tiles');
        ok(/1,690/.test(Q.fb) && /\+15/.test(Q.fb) && Q.fbSpark && Q.fbUp, 'consulting ' + theme + ' ' + tag + ': Facebook latest, +15 in the good colour, a sparkline');
        ok(/85/.test(Q.speed) && /Not read on/.test(Q.speed), 'consulting ' + theme + ' ' + tag + ': speed keeps the last reading and says the last run failed');
        ok(Q.igAdd, 'consulting ' + theme + ' ' + tag + ': Instagram not typed in yet has its own Add');
        ok(Q.checks === 2 && Q.fixes === 1, 'consulting ' + theme + ' ' + tag + ': website checks with a fix for each red ' + Q.checks + '/' + Q.fixes);
        ok(Q.sel === 19 && Q.dfy >= 10 && Q.shared === 8, 'consulting ' + theme + ' ' + tag + ': 19 recommendations with a state, done-for-you tags, 8 shared items');
        ok(Q.docs.length === 3 && Q.docs.every(h => h.startsWith('/docs-6c1f4e/f/traverse/clients/active-nutrition/')), 'consulting ' + theme + ' ' + tag + ': the three documents');
        ok(!Q.access && Q.wide && Q.dark === (theme === 'dark' ? 'dark' : 'light'), 'consulting ' + theme + ' ' + tag + ': no access list, nothing wider than the screen, the theme');
        if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'consulting-' + theme + '-' + tag + '.png'), fullPage: true });
      }
      await pg.evaluate(() => localStorage.setItem('traverse.theme', 'light'));
      await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); await pg.goto(CU, { waitUntil: 'networkidle0' });
      await pg.type('.cx-tile[data-k=ig] input[type=number]', '812'); await pg.click('.cx-tile[data-k=ig] button');
      await pg.waitForFunction(() => /812/.test(document.querySelector('.cx-tile[data-k=ig]').textContent), { timeout: 4000 }).catch(() => {});
      ok(await pg.evaluate(() => /812/.test(document.querySelector('.cx-tile[data-k=ig]').textContent) && /First reading/.test(document.querySelector('.cx-tile[data-k=ig]').textContent)), 'consulting: a number typed in a tile shows straight away');
      await pg.select('#plan li[data-id=p1_3] select', 'doing'); await pg.waitForFunction(() => /She’s doing it/.test(document.querySelector('#plan li[data-id=p1_3] .cx-when')?.textContent || ''), { timeout: 4000 }).catch(() => {});
      await pg.select('#plan li[data-id=p1_9] select', 'done'); await pg.waitForFunction(() => document.querySelector('#plan li[data-id=p1_9] select')?.value === 'done' && document.querySelector('#plan li[data-id=p1_9] .cx-when'), { timeout: 4000 }).catch(() => {});
      ok(await pg.evaluate(() => /1 of 9 done/.test(document.querySelector('#plan .cx-pgt').textContent) && /1 she’s doing/.test(document.querySelector('#plan .cx-pgt').textContent)), 'consulting: plan states saved and counted');
      await pg.click('#shared input[type=checkbox]'); await pg.waitForFunction(() => /Have it/.test(document.querySelector('#shared .w').textContent), { timeout: 4000 }).catch(() => {});
      ok(await pg.evaluate(() => /Have it/.test(document.querySelector('#shared .w').textContent)), 'consulting: a shared item ticked');
      await pg.type('#notes textarea', 'INTERNAL-NOTE-X talked about the name'); await pg.click('#notes .cx-nf button[type=submit]');
      await pg.waitForFunction(() => /INTERNAL-NOTE-X/.test(document.querySelector('#notes .cx-nl')?.textContent || ''), { timeout: 4000 }).catch(() => {});
      ok(await pg.evaluate(() => /INTERNAL-NOTE-X/.test(document.querySelector('#notes .cx-nl')?.textContent || '')), 'consulting: a meeting note added on the page');
      if (process.env.HOME_SHOTS) await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'consulting-used-phone-390.png'), fullPage: true });
      await pg.click('#rbtn'); await new Promise(r => setTimeout(r, 300));
      const RP = await pg.evaluate(() => ({ shown: getComputedStyle(document.getElementById('rp')).display !== 'none', main: getComputedStyle(document.getElementById('main')).display, t: document.querySelector('.rp')?.textContent || '' }));
      ok(RP.shown && RP.main === 'none' && /Where you started/.test(RP.t) && /1,675/.test(RP.t) && /1,690/.test(RP.t) && /She’s doing it/.test(RP.t) && /Done/.test(RP.t), 'consulting report: scores first and now, the plan with states');
      ok(!/INTERNAL-NOTE-X|Have it|Still need|priced separately|Typed in|refuse/.test(RP.t), 'consulting report: no notes, no shared list, no pricing tags, no source caveats');
      if (process.env.HOME_SHOTS) { await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'consulting-report-phone-390.png'), fullPage: true }); await pg.setViewport({ width: 1366, height: 900 }); await pg.goto(CU, { waitUntil: 'networkidle0' }); await pg.click('#rbtn'); await new Promise(r => setTimeout(r, 300)); await pg.screenshot({ path: path.join(process.env.HOME_SHOTS, 'consulting-report-1366.png'), fullPage: true }); await pg.emulateMediaType('print'); await pg.pdf({ path: path.join(process.env.HOME_SHOTS, 'consulting-report-print.pdf'), format: 'letter', printBackground: true }); await pg.emulateMediaType('screen'); }
      await pg.goto(base + 'traverse/', { waitUntil: 'networkidle0' });
      const TL = await pg.evaluate(() => [...document.querySelectorAll('a')].filter(a => /consulting|activenutrition/.test(a.getAttribute('href') || '')).map(a => a.getAttribute('href')));
      ok(TL.length === 1 && TL[0] === '/home-bb5624/consulting/?c=activenutrition', 'Traverse tools: Consulting has one Active Nutrition tile, to the consulting page ' + JSON.stringify(TL));
      ok(!errs.length, 'no page errors ' + errs.join(' '));
    } finally { await br.close(); }
  }
} finally { srv.kill(); fs.rmSync(T, { recursive: true, force: true }); }
console.log(`home-test: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
