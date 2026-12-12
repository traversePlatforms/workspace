#!/usr/bin/env node
// Scheduled jobs on the Connections page (12 Dec 2026, Matthew: "we also need to have it listed what type of scans we need, and what type of
// pulls we do like backups. It needs to have dates frequency of pulls and how often it pulls").
//   node assistant/connections/jobs.mjs            print the rows (name, last run, next run, result) to check by eye
//   node assistant/connections/jobs.mjs --html     rewrite the jobs part of connections.html (between the jobs markers), for the PDF
//   node assistant/connections/jobs.mjs --push     send the same part to the server (home-private/connections-jobs.html, 0600), where
//                                                  connections/index.php puts it in place of the PDF's copy: the live page's last/next runs
// Run every 30 minutes by connections-jobs.timer (assistant/connections/systemd/) with --push. Reads only: systemd's own record of each timer,
// the VM's crontab runs in syslog, ~/backup/backup.log, the Drive backup log, and on the server the time each job's own log or state file
// last changed (one SSH call; never a file's contents except a few counts and ok flags). Never starts, stops or changes a job. Never a key.
// The list itself is below (JOBS). A job that is added, moved or switched off: change its row here, then --html, the PDF and deploy.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

process.env.TZ = 'America/Denver';
const HERE = path.dirname(fileURLToPath(import.meta.url)), HOME = os.homedir();
const LAD = process.env.LOCALAPPDATA || path.join(HOME, 'jarvis/localappdata'), PB = path.join(LAD, 'ProjectBackup');
const SG = ['bash', path.join(HOME, 'jarvis/bin/sg.sh'), 'trav'];
const M = 60, H = 3600, D = 86400;

/* where: vm-timer (a systemd user timer here), vm-sys (a system timer here), vm-cron (this machine's crontab), srv (the server's two SiteGround
   cron jobs, every 5 minutes and hourly, which start the rest; Site Tools holds that list, not visible from here), laptop, deploy.
   probe: how the last run is read. every: seconds between runs (for next run and "late"); late: how old the last run may get. */
const JOBS = [
  // ---- Backups
  { g: 'b', id: 'srv-azure', name: 'Server backup to Azure', co: 'Traverse server (every app on it, Peak desk, J.A.R.V.I.S.)',
    what: 'traverseplatforms.com private and data folders → Azure storage, encrypted (age). Daily copies kept 30 days, the 1st of each month kept 13 months. Bank data left out on purpose.',
    how: 'Every night 2:15 am', where: 'vm-cron', daily: '02:15', late: 30 * H, probe: { t: 'backuplog', kind: 'server' } },
  { g: 'b', id: 'ws-azure', name: 'Workspace backup to Azure', co: 'All (the cloud computer)',
    what: 'Git history, untracked work, codes files, memory → Azure storage, encrypted (age). Sunday a full copy, other nights only what changed.',
    how: 'Every night 2:45 am', where: 'vm-cron', daily: '02:45', late: 30 * H, probe: { t: 'backuplog', kind: 'workspace' } },
  { g: 'b', id: 'github', name: 'GitHub copy', co: 'All (Surge notes stripped)',
    what: 'The repo history → private GitHub repo traversePlatforms/workspace, through github-sync.sh.',
    how: 'Every night 6 pm (inside the Drive backup)', where: 'vm-timer', unit: 'traverse-drive-backup', late: 26 * H, probe: { t: 'gdrive', re: /GitHub sync (ok|FAILED)/ } },
  { g: 'b', id: 'drive-archive', name: 'Locked archive to Google Drive', co: 'All',
    what: 'Git bundle, memory, door working data, Surge clients and notes → one locked 7-Zip archive in the Traverse Drive. Newest 2 kept.',
    how: 'Every 7 days, at the 6 pm run', where: 'vm-timer', unit: 'traverse-drive-backup', late: 8 * D, probe: { t: 'gdrive', re: /core-\S+\.7z .*in Drive|archive .*FAILED/, every: 7 * D, byDate: true } },
  { g: 'b', id: 'drive-media', name: 'Media copy to Google Drive', co: 'Surge, Traverse',
    what: 'Videos, photos and _archive → Traverse Drive media folder. Adds and updates only, never deletes.',
    how: 'Every 7 days, at the 6 pm run', where: 'vm-timer', unit: 'traverse-drive-backup', late: 8 * D, probe: { t: 'gdrive', re: /media copy (ok|FAILED)/, every: 7 * D } },
  { g: 'b', id: 'srv-nightly', name: 'App data copy on the server', co: 'Sixfold, Traverse editions',
    what: 'Each app\'s logs and settings → a dated file in its own backups folder on the same server. Newest 30 kept. (Also inside the Azure copy.)',
    how: 'Every day about 5 pm', where: 'srv', daily: '17:00', late: 26 * H, probe: { t: 'srv', k: 'srvbackup' } },
  { g: 'b', id: 'job-photos', name: 'Crew job photos to the Sixfold Drive', co: 'Sixfold',
    what: 'Job photos from the server → the Sixfold shared Drive, by address. Adds only.',
    how: 'Once a day, at the first overnight check after midnight', where: 'vm-timer', late: 26 * H, probe: { t: 'jobphotos' } },
  { g: 'b', id: 'main-sync', name: 'History sync', co: 'All',
    what: 'This workspace ↔ the one git history on the cloud computer (what the laptop and the J.A.R.V.I.S. watcher pull from).',
    how: 'Every 2 minutes', where: 'vm-timer', unit: 'jarvis-main-sync', every: 2 * M, late: 15 * M },
  // ---- Pulls
  { g: 'p', id: 'peak-nightly', name: 'Peak nightly pull', co: 'Peak',
    what: 'CourtReserve, Patch, Facebook/Instagram and ads, Google Business Profile, Google reviews (drafts replies, posts nothing), QR codes → Peak numbers, reports and desk. Read only.',
    how: 'Every night 2:30 am', where: 'vm-timer', unit: 'peak-nightly-pull', late: 26 * H, probe: { t: 'peakpull' } },
  { g: 'p', id: 'outbox-poll', name: 'Emails automations poll', co: 'Peak, Sixfold, Traverse',
    what: 'CourtReserve (read only) and the Sixfold and Traverse apps → the Emails app\'s automations. Nothing sends.',
    how: 'Every 10 minutes', where: 'vm-timer', unit: 'outbox-auto-poll', late: 40 * M },
  { g: 'p', id: 'outbox-roster', name: 'Peak daily roster', co: 'Peak',
    what: 'CourtReserve member roster (read only) → Emails audiences (birthdays, win-back, newsletter). Nothing sends.',
    how: 'Every night 3:10 am', where: 'vm-timer', unit: 'outbox-auto-roster', late: 26 * H },
  { g: 'p', id: 'jv-mail', name: 'Inbox sweep, your four mailboxes', co: 'J.A.R.V.I.S. (personal, Traverse, Surge, Sixfold contact@)',
    what: 'Gmail inboxes → sorted, drafts waiting for you. Also pushes due reminders. Never sends.',
    how: 'Every 10 minutes', where: 'srv', every: 10 * M, late: 40 * M, probe: { t: 'srv', k: 'cronlog' } },
  { g: 'p', id: 'jv-money', name: 'Bank pull (SimpleFIN)', co: 'Personal',
    what: 'Chime, read only → J.A.R.V.I.S. money. Never moves money.',
    how: 'Every 6 hours (from the 10-minute check)', where: 'srv', every: 6 * H, late: 13 * H, probe: { t: 'srv', k: 'money' } },
  { g: 'p', id: 'jv-brief', name: 'Morning brief: weather and news', co: 'J.A.R.V.I.S.',
    what: 'Weather and news sources → your morning brief.', how: 'Once a morning from 5:25 am', where: 'srv', daily: '05:25', late: 26 * H, probe: { t: 'srv', k: 'brief' } },
  { g: 'p', id: 'peak-inbox', name: 'Peak Partnerships mailbox', co: 'Peak',
    what: 'Outlook inbox → the Peak desk Inbox and reply alerts; hourly also replies, bounces and STOPs before that hour\'s sends.',
    how: 'Every 5 minutes; hourly for the sender', where: 'srv', every: 5 * M, late: 30 * M, probe: { t: 'srv', k: 'peakmail' } },
  { g: 'p', id: 'peak-lookups', name: 'Peak desk company look-ups', co: 'Peak',
    what: 'Public company pages → the sponsor desk cards, 15 companies a run, each once a day.',
    how: 'Every hour', where: 'srv', every: H, late: 3 * H, probe: { t: 'srv', k: 'peakscan' } },
  { g: 'p', id: 'peak-contract', name: 'Peak sponsor agreements watch', co: 'Peak',
    what: 'Signed and countersigned agreements on the desk → an alert to you.', how: 'Every 10 minutes', where: 'vm-timer', unit: 'peak-contract-watch', late: 40 * M },
  { g: 'p', id: 'peak-drive', name: 'Peak Design studio Drive copy', co: 'Peak',
    what: 'Peak\'s shared Drive pictures (read only) → the Peak server.', how: 'Every hour at :25', where: 'vm-timer', unit: 'peak-design-drive', late: 3 * H },
  { g: 'p', id: 'peak-ref', name: 'Peak Design studio reference posts', co: 'Peak',
    what: 'Peak\'s own Facebook/Instagram posts and website (read only) → style summary on the Peak server.', how: 'Mondays 4:20 am', where: 'vm-timer', unit: 'peak-design-reference', late: 8 * D },
  { g: 'p', id: 'peak-finders', name: 'Peak desk lead finders', co: 'Peak',
    what: 'Sponsor pages and local news → Claire\'s Suggested queue.', how: 'Every day 6:15 am', where: 'vm-timer', unit: 'peak-finders', late: 26 * H },
  { g: 'p', id: 'peak-radio', name: 'Peak radio pilot', co: 'Peak',
    what: 'Four local stations, one drive-time window → text → local advertisers to Claire\'s Suggested queue.', how: 'Weekdays 6 am and 3 pm windows', where: 'vm-timer', unit: 'peak-radio', late: 4 * D },
  { g: 'p', id: 'fb-leads', name: 'Facebook lead forms', co: 'Sixfold',
    what: 'Meta lead forms → the Sixfold Pipeline (each lead once).', how: 'Every 5 minutes', where: 'srv', every: 5 * M, late: 30 * M, probe: { t: 'srv', k: 'meta' } },
  { g: 'p', id: 'square', name: 'Square nightly check', co: 'Sixfold',
    what: 'Square payments (read only) → matched to jobs in the app.', how: 'Every night after 2 am', where: 'srv', daily: '02:00', late: 26 * H, probe: { t: 'srv', k: 'square' } },
  { g: 'p', id: 'weather', name: 'Storm and fire warnings', co: 'Sixfold, Traverse editions',
    what: 'National Weather Service warnings and wildfire incidents (Colorado) → phone alerts for crews who turned them on.', how: 'Every 5 minutes', where: 'srv', every: 5 * M, late: 30 * M, probe: { t: 'srv', k: 'weather' } },
  { g: 'p', id: 'fuel', name: 'Fuel prices', co: 'Sixfold',
    what: 'EIA weekly gas and diesel averages → job costing. Asked hourly, new figure once a week.', how: 'Weekly figure (checked every hour)', where: 'srv', late: 9 * D, probe: { t: 'srv', k: 'fuel' } },
  { g: 'p', id: 'bounces', name: 'Prospect bounce scan', co: 'Traverse',
    what: 'Bounce notices in the Traverse mailbox → marked on the Prospect Desk.', how: 'Every hour', where: 'srv', every: H, late: 3 * H, probe: { t: 'srv', k: 'bounce' } },
  { g: 'p', id: 'visitors', name: 'Website visitor logs', co: 'Traverse',
    what: 'SiteGround\'s daily access log → the visitor count (bots and our own visits left out).', how: 'Once a day about 10:40 pm (SiteGround writes it)', where: 'srv', daily: '22:40', late: 26 * H, probe: { t: 'srv', k: 'visitors' } },
  { g: 'p', id: 'analytics', name: 'Site counting', co: 'Traverse, 365 Aeration, Surge',
    what: 'Our own cookie-free counter on each page view → the Site stats page. Read into the overnight check every 30 minutes.', how: 'On each page view', where: 'srv', late: 3 * D, probe: { t: 'srv', k: 'analytics' } },
  { g: 'p', id: 'docs', name: 'Documents index', co: 'All + Personal',
    what: 'The repo\'s documents → each company\'s Documents page (changed files only).', how: 'Every hour at :40', where: 'vm-timer', unit: 'docs-index', late: 3 * H },
  { g: 'p', id: 'post-req', name: 'Post calendar requests', co: 'Sixfold',
    what: 'Jen\'s change requests on the post calendar → done or answered.', how: 'Every 10 minutes', where: 'vm-timer', unit: 'traverse-post-requests', late: 40 * M },
  { g: 'p', id: 'posts-runner', name: 'Posts runner', co: 'Sixfold, Surge, Peak, Traverse',
    what: 'Posts you approved → Facebook/Instagram at their time. Nothing unapproved goes.', how: 'Every 5 minutes', where: 'srv', every: 5 * M, late: 30 * M, probe: { t: 'srv', k: 'posts' } },
  { g: 'p', id: 'hiring', name: 'Hiring desk tick', co: 'Traverse (hiring desk)',
    what: 'Hold dates that came, scheduled messages (real and demo) on the hiring desk.', how: 'Every 5 minutes', where: 'vm-timer', unit: 'hiring-tick', late: 30 * M },
  { g: 'p', id: 'refresh-weekly', name: 'Door data weekly refresh', co: 'Traverse',
    what: 'Public parcel and permit sources → the door data for every edition.', how: 'Mondays 4:40 am', where: 'vm-timer', unit: 'traverse-refresh-weekly', late: 8 * D },
  { g: 'p', id: 'refresh-permits', name: 'Permit refresh', co: 'Traverse',
    what: 'City and county permit data → the door data.', how: 'The 1st of each month, 4:10 am', where: 'vm-timer', unit: 'traverse-refresh-permits', late: 32 * D },
  { g: 'p', id: 'refresh-new-homes', name: 'New homes refresh', co: 'Traverse',
    what: 'New construction → the door data, then the quarterly rebuild.', how: 'The 15th of Feb, May, Aug and Nov, 2 am', where: 'vm-timer', unit: 'traverse-refresh-new-homes', late: 95 * D },
  { g: 'p', id: 'weekly-report', name: 'Weekly business numbers', co: 'All',
    what: 'Runs the Peak pull again, then the week\'s figures → a report in changelog/.', how: 'Sundays 8:30 pm', where: 'vm-timer', unit: 'traverse-weekly-report', late: 8 * D },
  { g: 'p', id: 'peak-weekly', name: 'Peak weekly report', co: 'Peak',
    what: 'This week against Week 0 → a PDF to J.A.R.V.I.S.', how: 'Sundays 9:15 pm', where: 'vm-timer', unit: 'peak-weekly-report', late: 8 * D },
  // ---- Scans and checks
  { g: 'c', id: 'overnight', name: 'Overnight check', co: 'All',
    what: 'Backups ran and are under 30 hours old, every timer\'s last result, live app page and API, PHP fatal errors, server and VM disk, Peak email, site counts, Sixfold profit. Problems go to J.A.R.V.I.S.',
    how: 'Every 30 minutes (:05 and :35)', where: 'vm-timer', unit: 'traverse-overnight-check', late: 75 * M, probe: { t: 'overnight' } },
  { g: 'c', id: 'trial-sweep', name: 'Unfinished sign-ups sweep', co: 'Traverse',
    what: 'Free-trial sign-ups left unfinished → pushed on or cancelled.', how: 'Every day 4 am', where: 'srv', daily: '04:00', late: 26 * H, probe: { t: 'srv', k: 'trial' } },
  { g: 'c', id: 'ses-watch', name: 'Amazon email approval watch', co: 'Traverse',
    what: 'Asks AWS whether the email sending request is decided; tells you once, then stops.', how: 'Every hour at :07', where: 'vm-cron', every: H, hourlyAt: 7, late: 3 * H, probe: { t: 'syslog', re: 'ses-approval-watch.sh' } },
  { g: 'c', id: 'watcher', name: 'J.A.R.V.I.S. cloud watcher', co: 'All',
    what: 'Help tickets, your chat and desk jobs → answered on the cloud computer.', how: 'Always on', where: 'vm-timer', probe: { t: 'service', unit: 'jarvis-cloud' } },
  { g: 'c', id: 'os-updates', name: 'Cloud computer security updates', co: 'The cloud computer',
    what: 'Ubuntu security updates, installed by the system.', how: 'Every day (about 6-7 am)', where: 'vm-sys', unit: 'apt-daily-upgrade', late: 3 * D },
  { g: 'c', id: 'md5', name: 'Deploy checks', co: 'All',
    what: 'Every deploy script backs up the live file, uploads, then compares each file\'s md5 with the copy here; an app deploy must end "all checks passed".',
    how: 'At each deploy (not on a clock)', where: 'deploy' },
  { g: 'c', id: 'this-page', name: 'This list\'s job times', co: 'All',
    what: 'Reads each job\'s own record (above) → the last and next runs on this page. Reads only.', how: 'Every 30 minutes (:12 and :42)', where: 'vm-timer', unit: 'connections-jobs', late: 75 * M },
  // ---- The laptop's own (Windows tasks; their record is on the laptop)
  { g: 'l', id: 'lap-srv', name: 'Server backup pull to the laptop', co: 'Traverse',
    what: 'The same server folders → C:\\Users\\…\\TraverseBackups (30 kept).', how: 'Every night 2:45 am, when the laptop is on', where: 'laptop' },
  { g: 'l', id: 'lap-sync', name: 'Laptop catch-up', co: 'All',
    what: 'The one history and the memory → the laptop (pulls only, never commits).', how: 'Every 2 minutes, when the laptop is on', where: 'laptop' },
  { g: 'l', id: 'lap-watch', name: 'Laptop helper', co: 'J.A.R.V.I.S.',
    what: '"Hey Jarvis" wake word, pay stub folder watch, jobs the cloud computer queues for the laptop.', how: 'Every 2 minutes, when the laptop is on', where: 'laptop' },
  { g: 'l', id: 'lap-wifi', name: 'Wi-Fi queue', co: 'Traverse',
    what: 'Big uploads and downloads held until the laptop is on a home network, not the phone hotspot.', how: 'When on a home network', where: 'laptop' },
];
/* Which company each job is for (12 Dec 2026, Matthew: "For the connections portion of my homepage can we group those by company, and if its
   a system that handles multiple companies call it like universal"): the Connections page groups its rows by this (data-co on each row).
   universal = serves more than one company (the cloud computer, backups, J.A.R.V.I.S. across inboxes, Posts, site counting). A job not listed
   here goes under Universal. */
const GRP = {
  'job-photos': 'sixfold', 'fb-leads': 'sixfold', square: 'sixfold', fuel: 'sixfold', 'post-req': 'sixfold',
  'peak-nightly': 'peak', 'outbox-roster': 'peak', 'peak-inbox': 'peak', 'peak-lookups': 'peak', 'peak-contract': 'peak', 'peak-drive': 'peak',
  'peak-ref': 'peak', 'peak-finders': 'peak', 'peak-radio': 'peak', 'peak-weekly': 'peak',
  bounces: 'traverse', visitors: 'traverse', hiring: 'traverse', 'refresh-weekly': 'traverse', 'refresh-permits': 'traverse', 'refresh-new-homes': 'traverse',
  'trial-sweep': 'traverse', 'ses-watch': 'traverse', 'lap-srv': 'traverse', 'lap-wifi': 'traverse',
  'jv-money': 'personal', 'jv-brief': 'personal',
};

// ---------- reading
const sh = (cmd, args, input) => { const r = spawnSync(cmd, args, { encoding: 'utf8', input: input ?? '', timeout: 90000 }); return r.status === 0 ? r.stdout : ''; };
const sdate = (s) => { if (!s || s === 'n/a') return 0; const t = Date.parse(s.replace(/^\w{3} /, '').replace(/ (MST|MDT|UTC)$/, '')); return isNaN(t) ? 0 : t / 1000; };
function unitInfo(unit, system) {
  const u = system ? [] : ['--user'];
  const sv = sh('systemctl', [...u, 'show', unit + '.service', '-p', 'Result', '-p', 'ExecMainExitTimestamp', '-p', 'ExecMainStartTimestamp', '-p', 'ActiveState', '-p', 'ActiveEnterTimestamp']);
  const tm = sh('systemctl', [...u, 'show', unit + '.timer', '-p', 'NextElapseUSecRealtime', '-p', 'LastTriggerUSec', '-p', 'ActiveState']);
  const v = (s, k) => (s.match(new RegExp('^' + k + '=(.*)$', 'm')) || [])[1] || '';
  return { result: v(sv, 'Result'), last: sdate(v(sv, 'ExecMainExitTimestamp')) || sdate(v(tm, 'LastTriggerUSec')), start: sdate(v(sv, 'ExecMainStartTimestamp')),
    state: v(sv, 'ActiveState'), since: sdate(v(sv, 'ActiveEnterTimestamp')), next: sdate(v(tm, 'NextElapseUSecRealtime')), timer: v(tm, 'ActiveState') };
}
const readLines = (f) => { try { return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean); } catch { return []; } };
const gdlines = readLines(path.join(PB, 'gdrive.log'));
const bklines = readLines(path.join(HOME, 'backup/backup.log'));
const stamp = (s) => { const t = Date.parse(s.replace(' ', 'T')); return isNaN(t) ? 0 : t / 1000; };   // local "YYYY-MM-DD HH:MM:SS"

/* the server: when each job's own file last changed, and a few ok flags. Names and numbers only. */
const SRV_FILES = {
  cronlog: 'f assistant-private/data/cron.log', brief: 'f assistant-private/data/jarvis/brief.json', peakmail: 'f peak-mail-data/run.log',
  peakscan: 'f peak-desk-data/scan.log', meta: 'f sixfold-private/meta-leads.json', square: 'f sixfold-data/rounds/square-check.json',
  weather: 'f traverse-shared/weather/nws-co.json', fuel: 'f traverse-shared/fuel/eia.json', bounce: 'f traverse-prospects-data/bounce-scan.log',
  visitors: 'd logs', analytics: 'd site-analytics/data', srvbackup: 'f sixfold-data/backups/backups.log', posts: 'f post-calendar-data/state.json',
  trial: 'f sixfold-data/digest/setup-trial-sweep.log',
};
function serverProbe() {
  const lines = Object.entries(SRV_FILES).map(([k, v]) => { const [t, p] = v.split(' ');
    return t === 'f' ? `echo "${k} $(stat -c %Y ${p} 2>/dev/null || echo 0)"` : `echo "${k} $(find ${p} -type f -printf '%T@\\n' 2>/dev/null | sort -n | tail -1 | cut -d. -f1)"`; });
  // flags: the 10-minute check's last line (ok, and how many mailboxes answered with an error), the bank pull's ok and time, the app backups' last line
  lines.push(`python3 -c "
import json
try:
  d=json.loads(open('assistant-private/data/cron.log').read().strip().split(chr(10))[-1]); a=d.get('accounts') or {}
  print('cronok', 1 if d.get('ok') else 0, len(a), sum(1 for v in a.values() if isinstance(v,dict) and v.get('error')))
except Exception: print('cronok x 0 0')
try:
  s=json.load(open('assistant-private/data/finance/sync.json')); print('money', 1 if s.get('ok') else 0, int(s.get('okAt') or 0), int(s.get('lastTry') or 0))
except Exception: print('money x 0 0')
try:
  b=json.loads(open('sixfold-data/backups/backups.log').read().strip().split(chr(10))[-1]); print('bkline', int(b.get('at') or 0), 1 if b.get('file') else 0)
except Exception: print('bkline 0 0')
"`);
  const out = sh(SG[0], [...SG.slice(1), 'cd ~/www/traverseplatforms.com && ' + lines.join('; ')]);
  const r = {}; for (const l of out.split('\n')) { const p = l.trim().split(/\s+/); if (p[0]) r[p[0]] = p.slice(1); }
  return { reached: out !== '', r };
}

// ---------- each row's last run, next run and result
const now = Math.floor(Date.now() / 1000);
function nextFrom(j) {
  const d = new Date();
  if (j.hourlyAt != null) { const t = new Date(d); t.setMinutes(j.hourlyAt, 0, 0); if (t.getTime() / 1000 <= now) t.setHours(t.getHours() + 1); return t.getTime() / 1000; }
  if (j.every && j.every < D) return Math.ceil((now + 1) / j.every) * j.every;
  if (j.daily) { const [h, m] = j.daily.split(':').map(Number); const t = new Date(d); t.setHours(h, m, 0, 0); if (t.getTime() / 1000 <= now) t.setDate(t.getDate() + 1); return t.getTime() / 1000; }
  return 0;
}
function judge(j, S) {
  const o = { last: 0, next: 0, res: '', note: '' };
  const age = (t) => now - t;
  if (j.where === 'laptop') return { ...o, res: 'laptop', note: 'Runs on the laptop: its last run can\'t be seen from here.' };
  if (j.where === 'deploy') return { ...o, res: 'deploy', note: 'Each deploy prints its own md5 result.' };
  const p = j.probe || {};
  if (p.t === 'service') { const u = unitInfo(p.unit); o.res = u.state === 'active' ? 'ok' : 'failed'; o.note = u.state === 'active' ? 'Running since ' + fmt(u.since) + '.' : 'Not running (' + (u.state || '?') + ').'; return o; }
  if (j.unit) { const u = unitInfo(j.unit, j.where === 'vm-sys'); o.last = u.last; o.next = u.next;
    if (u.timer && u.timer !== 'active') { o.res = 'off'; o.note = 'Timer is ' + u.timer + '.'; return o; }
    if (u.state === 'activating') { o.res = 'running'; o.last = u.start; o.note = 'Running now (started ' + fmt(u.start) + ').'; }
    else if (!o.last) o.res = 'notyet';
    else if (u.result && u.result !== 'success') { o.res = 'failed'; o.note = 'Last run ended: ' + u.result + '.'; }
    else o.res = 'ok';
  }
  if (p.t === 'backuplog') {
    const l = bklines.filter(x => p.kind === 'workspace' ? x.includes(' workspace: ') : !x.includes(' workspace: ')).pop() || '';
    o.last = Date.parse(l.slice(0, 16).replace(' ', 'T') + ':00Z') / 1000 || 0; o.next = nextFrom(j);
    o.res = !o.last ? 'notyet' : /( ok |workspace: ok)/.test(l) ? 'ok' : 'failed';
    const m = l.match(/ok (\d+) files.*?, (\d+M),.*\((\d+) copies/); const w = l.match(/ok (full|inc): (\d+) files, ([\d.]+G)/);
    o.note = m ? `${Number(m[1]).toLocaleString('en-US')} files, ${m[2]}B; ${m[3]} copies in Azure.` : w ? `${w[1] === 'full' ? 'Full copy' : 'Changes only'}: ${Number(w[2]).toLocaleString('en-US')} files, ${w[3]}B.` : o.res === 'failed' ? l.replace(/^\S+ \S+ /, '').slice(0, 140) : '';
  }
  if (p.t === 'gdrive') {
    const l = gdlines.filter(x => p.re.test(x)).pop() || ''; o.last = stamp(l.slice(0, 19)); o.res = !l ? 'notyet' : /FAILED/.test(l) ? 'failed' : 'ok';
    /* the archive is due when its file's date is 7 days old (by date); the media copy when its own mark is 7 x 24 hours old: either at a 6 pm run */
    if (p.every && o.last) { const due = new Date((o.last + p.every) * 1000); const exact = due.getTime(); due.setHours(18, 0, 0, 0); if (!p.byDate && due.getTime() < exact) due.setDate(due.getDate() + 1); o.next = due.getTime() / 1000; }
    const c = l.match(/(core-\S+\.7z) (\d+) MB/); if (c) o.note = `${c[1]}, ${(Number(c[2]) / 1024).toFixed(1)} GB, tested.`;
  }
  if (p.t === 'jobphotos') { const t = (readLines(path.join(PB, 'job-photos-last.txt'))[0] || '').trim(); o.last = t ? Date.parse(t + 'T00:05:00') / 1000 : 0;
    o.next = (() => { const x = new Date(); x.setDate(x.getDate() + 1); x.setHours(0, 5, 0, 0); return x.getTime() / 1000; })();
    o.res = o.last ? 'ok' : 'notyet'; o.note = t ? 'Last day copied: ' + t + ' (date only).' : ''; o.dateOnly = true; }
  if (p.t === 'peakpull') { const l = readLines(path.join(HERE, '../../matthew/clients/peak-pickleball/data/pulls/pull.log')).pop() || '';
    if (l) { const bad = (l.match(/(\w+)=fail/g) || []).map(x => x.split('=')[0]); if (!/ OK /.test(l) || bad.length) { o.res = /^\S+ OK /.test(l) ? 'part' : 'failed'; o.note = bad.length ? 'Failed part(s): ' + bad.join(', ') + '.' : 'Last line: ' + l.split(' ')[1]; } else o.note = 'Every source ok.'; } }
  if (p.t === 'overnight') { const t = readLines(path.join(PB, 'overnight-latest.txt')); const n = t.filter(x => x.includes('PROBLEM'));
    o.note = n.length ? 'Last report: ' + n.map(x => x.replace(/^\s*PROBLEM\s*/, '').replace(/^disk has/, 'the cloud computer\'s disk has')).join('; ') + '.' : 'Last report: no problems.'; if (n.length && o.res === 'ok') o.res = 'flag'; }
  if (p.t === 'syslog') { let s = ''; try { s = execFileSync('grep', ['-h', p.re, '/var/log/syslog'], { encoding: 'utf8' }); } catch {}
    const l = s.trim().split('\n').pop() || ''; o.last = Date.parse(l.split(' ')[0]) / 1000 || 0; o.next = nextFrom(j);
    o.res = o.last ? 'ok' : 'unknown'; o.note = 'Writes no log of its own: the run time is from the system log; its result can\'t be seen.'; o.soft = true; }
  if (p.t === 'srv') {
    if (!S.reached) return { ...o, res: 'unknown', note: 'The server did not answer this time.' };
    const r = S.r; o.last = Number((r[p.k] || [])[0]) || 0; o.next = nextFrom(j); o.res = o.last ? 'ok' : 'unknown';
    if (p.k === 'cronlog' && r.cronok) { const [ok, n, err] = r.cronok; if (ok === '0') o.res = 'failed'; else if (Number(err) > 0) { o.res = 'part'; o.note = `${err} of ${n} mailboxes answered with an error.`; } else o.note = `${n} mailboxes read.`; }
    if (p.k === 'money' && r.money) { const [ok, okAt, tryAt] = r.money.map(Number); o.last = Math.max(okAt, tryAt) || 0; o.res = ok ? 'ok' : 'failed'; if (!ok && okAt) o.note = 'Last good pull ' + fmt(okAt) + '.'; o.next = o.last ? o.last + (ok ? 6 * H : H) : 0; }
    if (p.k === 'srvbackup' && r.bkline) { const [at, f] = r.bkline.map(Number); if (at) o.last = at; if (!f) o.res = 'failed'; }
  }
  if (!o.next && j.unit && j.every && o.last) o.next = o.last + j.every;   /* a timer counted from its last run (OnUnitActiveSec) has no clock time to show */
  if (o.last && j.late && age(o.last) > j.late && ['ok', 'part', 'flag'].includes(o.res)) { o.res = 'late'; o.note = (o.note ? o.note + ' ' : '') + 'Older than expected.'; }
  return o;
}

// ---------- words
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hm = (d) => { let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return `${h}:${m} ${ap}`; };
const dkey = (d) => d.toLocaleDateString('en-CA');
let ABS = false;   /* the PDF's copy: real dates, as "today" means nothing on paper */
function fmt(t, dateOnly) {
  if (!t) return ''; const d = new Date(t * 1000), td = new Date(), y = new Date(Date.now() - D * 1000), tm = new Date(Date.now() + D * 1000);
  const day = ABS ? `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}` : dkey(d) === dkey(td) ? 'today' : dkey(d) === dkey(y) ? 'yesterday' : dkey(d) === dkey(tm) ? 'tomorrow' : `${DAY[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== td.getFullYear() ? ' ' + d.getFullYear() : ''}`;
  return dateOnly ? day : `${day} ${hm(d)}`;
}
const RES = { ok: 'Working', part: 'Part failed', failed: 'Failed', late: 'Late', flag: 'Working; flagged a problem', running: 'Running now', notyet: 'Not run yet',
  off: 'Off', unknown: 'Can\'t tell', laptop: 'Laptop', deploy: 'At each deploy' };
const WHERE = { 'vm-timer': 'Cloud computer', 'vm-sys': 'Cloud computer (system)', 'vm-cron': 'Cloud computer', srv: 'Traverse server', laptop: 'Laptop', deploy: 'Cloud computer' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const GROUPS = [
  ['b', 'Backups', 'Copies of the work and the data, where they go and when.'],
  ['p', 'Pulls', 'Data read in from other services and mailboxes on a clock. Read only unless it says otherwise.'],
  ['c', 'Scans and checks', 'Jobs that look for problems or watch for a change.'],
  ['l', 'On the laptop', 'Windows tasks. They run only while the laptop is on, and their record stays on the laptop.'],
];
const GAPS = [
  ['Backups never test-restored since 22 Nov', 'The Azure server backup was opened and checked once, on 22 Nov (4,690 of 4,690 files). The workspace backup has never been opened back. The key that opens both is only on the laptop, so a restore test has to run there. Nothing runs one on a schedule.'],
  ['No check that the server\'s own clock jobs ran', 'Everything marked "Traverse server" rides on two SiteGround cron jobs (every 5 minutes and hourly). Their list is in Site Tools and can\'t be read from here. If one stopped, nothing would alert: this page would show those rows as Late, but the overnight check does not look at them.'],
  ['Bank data in no backup', 'J.A.R.V.I.S. money (accounts, transactions, pay stubs, the SimpleFIN link) is left out of every backup on purpose. Write-offs and receipts are in. If the server were lost, the bank link would be set up again and history pulled fresh.'],
  ['Only traverseplatforms.com is backed up from the server side', 'The Sixfold, 365 Aeration and Surge sites (SiteGround) are not in the Azure backup. Their site files are in the repo; their own server data (form logs, the site counting on 365 Aeration and Surge) is in no backup we run.'],
  ['Laptop jobs can\'t be seen from here', 'The laptop\'s server backup pull, catch-up and Wi-Fi queue keep their record on the laptop. The cloud computer has no way to tell if they stopped.'],
  ['No scheduled security scan', 'Nothing looks on a clock for failed sign-ins, changed files on the server, or keys in files about to be committed (the GitHub copy strips Surge\'s notes, but a key scan before it is by hand).'],
  ['Amazon email watch writes no log', 'It runs hourly, but its result goes nowhere; only the system log shows that it started.'],
];

function render(S, asOf, live) {
  ABS = !live;
  const rows = JOBS.map(j => ({ j, o: judge(j, S) }));
  const counts = rows.reduce((a, { o }) => (a[o.res] = (a[o.res] || 0) + 1, a), {});
  const bad = rows.filter(({ o }) => ['failed', 'late', 'part', 'flag', 'off'].includes(o.res));
  let h = '<!-- jobs:start -->\n<h2 id="jobs">Scheduled jobs: backups, pulls and checks</h2>\n';
  h += `<div class="tv-callout"><div class="tv-label">${live ? 'Live' : 'As of'} ${esc(fmt(asOf))}</div>Every job that backs up, pulls or checks on a clock, with how often it runs, when it last ran, when it runs next and how the last run ended. All times are Colorado time. For jobs on the Traverse server, the last run is when that job's own log or state file last changed. ${live ? 'Refreshed every 30 minutes from the cloud computer.' : 'In this PDF they are as of the time above; the page in the Traverse home refreshes them every 30 minutes.'} ${bad.length ? 'Needs a look: ' + bad.map(({ j, o }) => esc(j.name) + ' (' + esc(RES[o.res].toLowerCase()) + ')').join(', ') + '.' : 'Nothing failed or late.'}</div>\n`;
  for (const [g, title, sub] of GROUPS) {
    h += `<h3>${esc(title)}</h3><p class="jobs-sub">${esc(sub)}</p>\n<table class="jobs">\n`;
    for (const { j, o } of rows.filter(r => r.j.g === g)) {
      const lastS = o.last ? fmt(o.last, o.dateOnly) : (o.res === 'laptop' || o.res === 'deploy' ? '' : 'none yet');
      const st = o.res === 'ok' ? 'ok' : ['failed', 'late', 'part', 'off'].includes(o.res) ? 'bad' : 'other';
      h += `<tr data-job="${j.id}" data-co="${GRP[j.id] || 'universal'}"${st === 'bad' || o.res === 'flag' ? ' data-bad="1"' : ''}><td>${esc(j.name)}<span class="jobs-co">${esc(j.co)}</span></td>`
        + `<td>${esc(j.what)}<span class="jobs-how"><b>${esc(j.how)}</b> · ${esc(WHERE[j.where])}</span></td>`
        + `<td><span class="jobs-st jobs-${st}">${esc(RES[o.res])}</span>${lastS ? `<span class="jobs-t">Last: ${esc(lastS)}</span>` : ''}${o.next ? `<span class="jobs-t">Next: ${esc(fmt(o.next))}</span>` : ''}${o.note ? `<span class="jobs-n">${esc(o.note)}</span>` : ''}</td></tr>\n`;
    }
    h += '</table>\n';
  }
  h += '<h2 id="gaps">Scans we still need</h2>\n<table class="gaps">\n' + GAPS.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('\n') + '\n</table>\n<!-- jobs:end -->';
  return { h, rows, counts };
}

// ---------- main
const args = process.argv.slice(2);
const S = serverProbe();
const asOf = now;
if (args.includes('--html')) {
  const f = path.join(HERE, 'connections.html'); const src = fs.readFileSync(f, 'utf8'); const { h } = render(S, asOf, false);
  const a = src.indexOf('<!-- jobs:start -->'), b = src.indexOf('<!-- jobs:end -->');
  if (a < 0 || b < a) { console.error('connections.html has no jobs markers'); process.exit(1); }
  fs.writeFileSync(f, src.slice(0, a) + h + src.slice(b + '<!-- jobs:end -->'.length)); console.log('connections.html: jobs part rewritten');
}
if (args.includes('--push')) {
  if (!S.reached) { console.error('jobs: the server did not answer; nothing sent'); process.exit(1); }
  const { h, counts } = render(S, asOf, true);
  const r = spawnSync(SG[0], [...SG.slice(1), 'cd ~/www/traverseplatforms.com && mkdir -p home-private && chmod 700 home-private && cat > home-private/connections-jobs.html.new && chmod 600 home-private/connections-jobs.html.new && mv home-private/connections-jobs.html.new home-private/connections-jobs.html && md5sum < home-private/connections-jobs.html | cut -c1-32'], { encoding: 'utf8', input: h, timeout: 90000 });
  const want = execFileSync('md5sum', { input: h, encoding: 'utf8' }).slice(0, 32);
  if (r.status !== 0 || r.stdout.trim() !== want) { console.error('jobs: send FAILED'); process.exit(1); }
  console.log('jobs: sent, md5 match; ' + Object.entries(counts).map(([k, v]) => `${RES[k]} ${v}`).join(', '));
}
if (!args.includes('--html') && !args.includes('--push')) {
  const { rows } = render(S, asOf, true);
  for (const { j, o } of rows) console.log([j.id.padEnd(18), (RES[o.res] || o.res).padEnd(14), ('last ' + fmt(o.last, o.dateOnly)).padEnd(28), ('next ' + fmt(o.next)).padEnd(28), o.note].join(' '));
  if (!S.reached) console.log('(the server did not answer)');
}
