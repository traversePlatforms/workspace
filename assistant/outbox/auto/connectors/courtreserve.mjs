// Outbox automations: the CourtReserve connector (29 Nov 2026). READ-ONLY by construction: it uses only the GET helper of the Peak pulls
// (matthew/clients/peak-pickleball/tools/pull-lib.mjs: 1.1 s between calls, Retry-After on 429), so the nightly pull and this connector pace
// the same way. The key is read from ~/.ssh/peak-courtreserve.json and never printed.
//
// It turns CourtReserve into Outbox FACTS (the connector interface: see public/connectors.php oaFactsClean) and prints them to stdout, to be
// piped into the server:  node courtreserve.mjs --facts --i-mean-it | bash ~/jarvis/bin/sg.sh trav 'php .../auto/cli.php ingest <ws> courtreserve'
//
//   node courtreserve.mjs --check        one read-only call per source, COUNTS ONLY, nothing kept (the 29 Nov connection check)
//   node courtreserve.mjs --facts ...    builds facts (needs --i-mean-it): the 10-minute poll (people with something recent)
//   node courtreserve.mjs --roster ...   everyone opted in to marketing email, once a day (needs --i-mean-it); streamed to the server only
// mapToFacts() is a pure function, tested with made-up rows in ../tests/auto-test.mjs.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PULL_LIB = join(HERE, '..', '..', '..', '..', 'matthew', 'clients', 'peak-pickleball', 'tools', 'pull-lib.mjs');

// which Patch automation blocks are which Outbox comparison key (Peak's Patch account, from the 23 Nov audit). The six plan welcomes have a key
// each since 1 Dec (one Outbox automation per plan, as Patch had): Starter, Play, Unlimited and Platinum by their subjects (block-names.json);
// Senior Play and Senior Unlimited by who got them (the plan of the members each block went to, counted on 1 Dec).
export const PATCH_KEYS = {
  '68c055d70c4f10f544e609af|68c9a4f5e796acb069c77049': 'welcome-starter', '68c055d70c4f10f544e609af|68c9a37f0463b5783d0ce62f': 'welcome-play', '68c055d70c4f10f544e609af|68c9af7b81346294f9661f59': 'welcome-unlimited',
  '68c055d70c4f10f544e609af|68c9b0c02d5b15378419b089': 'welcome-platinum', '68c055d70c4f10f544e609af|68c9b1b7e796acb069c7f3ff': 'welcome-senior-play', '68c055d70c4f10f544e609af|68c9b2d72d5b15378419c429': 'welcome-senior-unlimited',
  '68c055d70c4f10f544e609af|68c0574c9c997f12b4240edb': 'new-account',
  '68cdaf7f7c0eb2feb9e2352e|68d1f4ea61261e48594ed136': 'class', '68cdaf7f7c0eb2feb9e2352e|68d1fc3cf0ce36c3c563b4b4': 'class-followup',
  '67b8ce434ba7903ffa47803a|67b8ce434ba7903ffa47804b': 'review', '67b8ce49eabe5bd40a375f5d|67b8ce49eabe5bd40a375f69': 'birthday',
  '67b8ce49eabe5bd40a375f5d|67cb6d583973b2eebd2160c1': 'birthday-open-play',   // the Birthday Email's "Non-Member" branch (2 Dec 2026, Matthew's Patch screenshot)
};
// paid plans, staff and sponsors, by CourtReserve membership type name (Peak's names, 23 Nov)
export const PEAK_RULES = {
  paid: /starter|play|unlimited|platinum|senior|flex|student|annual/i,
  notPaid: /drop in|\bfree\b|non-member|wellhub/i,   // FREE Unlimited and FREE Platinum (comped) are not paying members (1 Dec)
  staff: /employee/i,
  sponsor: /sponsor|medallion|corporate/i,
  classCategory: /learn to play|pickleball university/i,   // the free Intro class and, since 2 Dec 2026, PPU 101/102 (Patch's class journey)
};
// a paid plan TYPE (whatever its status): a Suspended one is still a paid plan whose payment did not go through (2 Dec 2026)
export const paidType = (type, rules = PEAK_RULES) => rules.paid.test(type) && !rules.notPaid.test(type) && !rules.staff.test(type) && !rules.sponsor.test(type);
/** the earliest unpaid membership dues charge per member, from the nightly pull's transactions (ids and dates only): CourtReserve bills a
 *  day before the due date and suspends 10 days past due (XDaysPastDueToSuspendAccount = 10 on every Peak plan, 2 Dec 2026) */
export function unpaidDues(rows, since = '') {
  const M = new Map();
  for (const r of rows) if (r.OrganizationMemberId && r.TransactionType === 'Membership Fee' && r.Category === 'Membership Dues' && +r.UnpaidAmount > 0 && String(r.TransactionDate) >= since)
    if (!M.has(r.OrganizationMemberId) || String(r.TransactionDate) < M.get(r.OrganizationMemberId)) M.set(r.OrganizationMemberId, String(r.TransactionDate));
  return M;
}
const pick = (o, ...k) => { for (const x of k) if (o && o[x] != null && o[x] !== '') return o[x]; return null; };

/**
 * CourtReserve rows -> Outbox facts. Nothing here calls the network.
 *   members:  member/get rows (with FirstName, Email, MarketingConsent, UnsubscribeFromMarketingEmails, MembershipTypeName, ...)
 *   checkins: attendancereport/checkin rows;  regs: eventregistrationreport/listactive rows
 *   prevPaid: Set of member ids that were on a paid plan before (so a change between paid plans is not a "new member")
 *   before:   Map member id -> check-ins before the window (for "the 5th check-in")
 *   patch:    Patch messages {cid, seq, blk, at, stats} from the nightly pull (comparison + unsubscribes/bounces), with byPatch = Map PatchContactId -> member id
 */
/* 2 Dec 2026: CourtReserve's two text opt-outs. "Organization text alerts" off = no texts at all (service ones too); "marketing text alerts"
   off = no promotional texts. They go on the workspace's do-not-text list (never the email list). null when neither is set. */
export function textNo(m) {
  if (m.UnsubscribeFromOrganizationTextAlerts) return { p: 'cr-' + m.OrganizationMemberId, scope: 'all', why: 'unsubscribed from all texts in CourtReserve' };
  if (m.UnsubscribeFromMarketingTextAlerts) return { p: 'cr-' + m.OrganizationMemberId, scope: 'promotional', why: 'unsubscribed from marketing texts in CourtReserve' };
  return null;
}
export function mapToFacts({ members = [], checkins = [], regs = [], prevPaid = new Set(), before = new Map(), patch = [], byPatch = new Map(), unpaid = new Map(), now = new Date(), rules = PEAK_RULES, day = '' }) {
  const ci = new Map(); const ciAt = new Map();
  for (const r of checkins) {
    const id = r.OrganizationMemberId; if (!id || r.CheckInStatusName !== 'Checked-In') continue;
    (ci.get(id) || ci.set(id, []).get(id)).push(r.CheckinDateTime);
    ciAt.set(id + '|' + r.ReservationStartDateTime, r.CheckinDateTime || true);
  }
  const bk = new Map();
  for (const r of regs) {
    const id = r.OrganizationMemberId; if (!id || r.IsGuest === true || r.CancelledOnUtc || !rules.classCategory.test(r.EventCategoryName || '')) continue;
    const ended = Date.parse(r.EndTime) < now.getTime();
    const cit = ciAt.get(id + '|' + r.StartTime);   // the check-in time too (Patch sent its class follow-ups 2 hours after check-in)
    (bk.get(id) || bk.set(id, []).get(id)).push({ cat: r.EventCategoryName, name: String(r.EventName || '').trim(), start: r.StartTime, end: r.EndTime, attended: cit ? true : ended ? false : null, checkin: typeof cit === 'string' ? cit : null });
  }
  const people = members.map((m) => {
    const id = m.OrganizationMemberId, type = String(m.MembershipTypeName || '');
    const pt = paidType(type, rules), paid = pt && m.MembershipStatus === 'Active';
    const tags = []; if (rules.staff.test(type)) tags.push('staff'); if (rules.sponsor.test(type)) tags.push('sponsor');
    const dob = pick(m, 'DateOfBirth'); const bm = dob ? +String(dob).slice(5, 7) : null;
    return { id: 'cr-' + id, email: String(pick(m, 'Email', 'EmailAddress') || ''), first_name: String(pick(m, 'FirstName') || ''), email_ok: !!m.MarketingConsent?.EmailOptedIn,
      unsubscribed: !!m.UnsubscribeFromMarketingEmails, tags, plan: type ? { name: type.trim(), paid, start: m.MembershipStartDate || null,
        /* 2 Dec 2026, failed payments: the status (Active, Suspended), whether the plan TYPE is a paid one, the next payment date (it stays on
           the missed one while suspended) and the earliest unpaid dues charge, if any */
        status: String(m.MembershipStatus || ''), paid_type: pt, due: m.MembershipNextPaymentDate || null, unpaid: unpaid.get(id) || null } : null, prev_paid: prevPaid.has(id),
      plan_ended: !paid && m.MembershipEndDate ? m.MembershipEndDate : null, created: m.CreatedDate || null, checkins: (ci.get(id) || []).sort(), checkins_before: before.get(id) || 0,
      bookings: bk.get(id) || [], birth_month: bm >= 1 && bm <= 12 ? bm : null };
  });
  const compare = [], suppress = [], seen = new Set();
  for (const p of patch) {
    const mid = byPatch.get(p.cid); if (!mid) continue;
    const key = PATCH_KEYS[p.seq + '|' + p.blk]; if (key) compare.push({ p: 'cr-' + mid, key, at: p.at });
    // any "no" wins: an unsubscribe or complaint on any channel; a bounce or drop only on an email (a text that bounced says nothing about the address)
    const s = p.stats || {}, em = p.ch !== 'SMS'; const why = s.complained ? 'complained in Patch' : s.unsubscribed ? 'unsubscribed in Patch' + (em ? '' : ' (texts)') : em && s.bounced ? 'bounced in Patch' : em && s.dropped ? 'dropped by Patch' : '';
    if (why && !seen.has(mid)) { seen.add(mid); suppress.push({ p: 'cr-' + mid, why }); }
  }
  const suppressSms = members.filter((m) => m.OrganizationMemberId).map(textNo).filter(Boolean);
  return { day, people, compare, suppress, suppressSms };
}

/**
 * Visit facts for the daily roster (5 Dec 2026, Cammie's blueprint journeys). Pure: rows in, one object per member id out. Counts
 * are on the DE-DUPLICATED check-in series (readStore already merges the month files' repeated rows), guests left out, the same rows the
 * numbers page's "Non-member regulars" count (it keeps every non-guest row, whatever its status). A COMPLETED visit is a row whose status
 * is Checked-In or Late Arrival (a No-Show is not a visit). Dates only and counts: nothing here names anyone.
 *   visits / first_visit / second_visit / last_visit: completed visits, over the full history
 *   milestones: when the 10th, 25th, 50th and 100th completed visit happened (only those reached)
 *   visit_log: every non-guest check-in row of the last LOG_DAYS days (numbers-page rows); ns_log: the ones that were not completed
 *   fees: [day, dollars paid] for court-booking fees in the last LOG_DAYS days (what a drop-in player actually paid)
 *   ppu: true when the person ever signed up for a Learn to Play or Pickleball University class
 */
export const LOG_DAYS = 75;
export const MILESTONES = [10, 25, 50, 100];
export const ATTENDED = new Set(['Checked-In', 'Late Arrival']);
// court bookings only ("4 Players", "2 Players", "Full Court Solo Play Only"): the hourly court fee a drop-in player pays. Open-play sessions, leagues,
// lessons, guest fees and the point of sale are left out, because a plan's "no hourly court fees" does not clearly cover them.
export const COURT_FEE = /^\s*(\d+ players?|full court solo play)/i;
export const NOT_COURT_FEE = /guest fee|league|tournament|lesson|clinic|point of sale|dues|member hold|peak event|training|fundraiser|golf|fitness|round robin/i;
export function visitFacts({ checkins = [], tx = [], regs = [], today = '', rules = PEAK_RULES }) {
  const cut = (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - LOG_DAYS); return d.toISOString().slice(0, 10); })();
  const by = new Map(); const get = (id) => by.get(id) || by.set(id, { att: [], all: [], fees: [], ppu: false }).get(id);
  for (const r of checkins) {
    const id = r.OrganizationMemberId, t = String(r.CheckinDateTime || r.ReservationStartDateTime || '');
    if (!id || !t || r.IsGuest === 'Yes' || r.IsGuest === true) continue;
    const m = get(id); m.all.push([t, ATTENDED.has(r.CheckInStatusName)]);
    if (ATTENDED.has(r.CheckInStatusName) && r.CheckinDateTime) m.att.push(String(r.CheckinDateTime));
    if (/learn to play/i.test(String(r.Type || ''))) m.ppu = true;
  }
  for (const r of regs) if (r.OrganizationMemberId && !r.IsGuest && !r.CancelledOnUtc && rules.classCategory.test(r.EventCategoryName || '')) get(r.OrganizationMemberId).ppu = true;
  for (const r of tx) {
    if (!r.OrganizationMemberId || r.TransactionType !== 'Fee') continue;
    const c = String(r.Category || ''), d = String(r.TransactionDate || '').slice(0, 10); if (d < cut || !COURT_FEE.test(c) || NOT_COURT_FEE.test(c)) continue;
    const paid = (+r.Total || 0) - (+r.UnpaidAmount || 0); if (paid > 0) get(r.OrganizationMemberId).fees.push([d, Math.round(paid * 100) / 100]);
  }
  const out = new Map();
  for (const [id, m] of by) {
    const att = [...new Set(m.att)].sort(), all = [...new Map(m.all.map(([t, a]) => [t, a])).entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1));
    const ms = {}; for (const n of MILESTONES) if (att.length >= n) ms[n] = att[n - 1];
    const recent = all.filter(([t]) => t.slice(0, 10) >= cut);
    out.set(id, { visits: att.length, first_visit: att[0] || null, second_visit: att[1] || null, last_visit: att[att.length - 1] || null, milestones: ms,
      visit_log: recent.map(([t]) => t), ns_log: recent.filter(([, a]) => !a).map(([t]) => t), fees: recent.length ? m.fees.sort() : [], ppu: m.ppu });
  }
  return out;
}

/**
 * The daily ROSTER (1 Dec 2026, the Patch rebuild): the birthday, the lapsed-member win-back and the newsletter composer need everyone, not
 * only people with something recent. Only members with an email who are opted in to marketing email and not unsubscribed go in (first name,
 * email, consent, plan, account date, birth MONTH, and two dates from the nightly pull: the last check-in and the last membership dues
 * payment). Everyone CourtReserve marks as unsubscribed from marketing email goes on the suppression list by id. Nothing here calls the network.
 *   members: member/get rows;  lastVisit / lastDues: Map member id -> ISO time (from the nightly pull's store, ids and times only)
 */
export function mapRoster({ members = [], lastVisit = new Map(), lastDues = new Map(), unpaid = new Map(), visits = new Map(), rules = PEAK_RULES, day = '' }) {
  const base = mapToFacts({ members, unpaid, rules, day });
  const people = [], suppress = [], suppressSms = [];
  members.forEach((m, i) => {
    const id = m.OrganizationMemberId; if (!id) return;
    const tn = textNo(m); if (tn) suppressSms.push(tn);   // every member read, whatever their email consent (2 Dec 2026)
    if (m.UnsubscribeFromMarketingEmails) { suppress.push({ p: 'cr-' + id, why: 'unsubscribed in CourtReserve' }); return; }
    const p = base.people[i]; if (!p.email || !p.email_ok) return;
    const { checkins, bookings, checkins_before, ...keep } = p;
    const v = visits.get(id);   /* 5 Dec 2026: the visit facts of Cammie's journeys; nobody with no visit gets any (their absence means "never came") */
    people.push({ ...keep, last_visit: v?.last_visit || lastVisit.get(id) || null, last_dues: lastDues.get(id) || null, ...(v ? { visits: v.visits, first_visit: v.first_visit, second_visit: v.second_visit, milestones: v.milestones, visit_log: v.visit_log, ns_log: v.ns_log, fees: v.fees, ppu: v.ppu } : { visits: 0, ppu: false }) });
  });
  return { day, roster: true, people, compare: [], suppress, suppressSms };
}

/**
 * Every member, page by page, for the daily roster. $cr is the read-only GET helper. Throws when a page fails, comes back with nothing
 * readable, or the whole read is empty (4 Dec 2026): an empty or cut-short answer is never the real roster, and sent on it would take
 * marketing consent off everyone the last roster had.
 */
export async function rosterMembers(cr, rows) {
  const members = [];
  for (let p = 1, n = 1; p <= n && p <= 400; p++) {
    const r = await cr('/api/v1/member/get', { pageSize: 100, pageNumber: p, includeMarketingConsent: true });
    if (!r.ok || r.data == null) throw new Error('member/get page ' + p + ': ' + (r.ok ? 'nothing readable' : r.status));
    n = r.data.TotalPages || 1; members.push(...rows(r.data));
  }
  if (!members.length) throw new Error('CourtReserve gave no members');
  return members;
}

// ---------------------------------------------------------------- the command line
const main = async () => {
  const args = process.argv.slice(2);
  const { cred, getJson, denverDate, addDays } = await import(PULL_LIB);
  const c = cred('peak-courtreserve.json'); const H = { Authorization: 'Basic ' + Buffer.from(c.username + ':' + c.password).toString('base64') };
  const cr = async (path, params) => { const r = await getJson('https://api.courtreserve.com' + path + '?' + new URLSearchParams(params), H); return { status: r.status, data: r.json?.Data ?? null, ok: r.status === 200 && r.json?.IsSuccessStatusCode !== false }; };
  const rows = (d) => (Array.isArray(d) ? d : d?.DetailedRows || d?.Members || []);
  const today = denverDate();
  if (args.includes('--check')) {
    // counts only: nothing is written, no row is printed
    const out = [];
    const m = await cr('/api/v1/member/get', { pageSize: 1, pageNumber: 1, createdOrUpdatedFrom: addDays(today, -1) + 'T00:00:00', includeMarketingConsent: true });
    out.push(['members created or updated since yesterday', m.status, m.ok ? (m.data?.TotalPages ?? rows(m.data).length) : '-']);
    const ch = await cr('/api/v1/attendancereport/checkin', { checkInStartDate: today, checkInEndDate: today, includeCourtBooking: true, includeEvents: true });
    const chr = rows(ch.data); out.push(['check-ins today', ch.status, ch.ok ? chr.length : '-']); out.push(['  of them checked in (not no-show)', '', ch.ok ? chr.filter((r) => r.CheckInStatusName === 'Checked-In').length : '-']);
    const tx = await cr('/api/v1/transactions/list', { transactionStartDate: today, transactionEndDate: today });
    out.push(['transactions today', tx.status, tx.ok ? rows(tx.data).length : '-']);
    const er = await cr('/api/v1/eventregistrationreport/listactive', { eventDateFrom: today, eventDateTo: addDays(today, 2) });
    const err = rows(er.data); out.push(['event sign-ups today + 2 days', er.status, er.ok ? err.length : '-']); out.push(['  of them Learn to Play or PPU', '', er.ok ? err.filter((r) => PEAK_RULES.classCategory.test(r.EventCategoryName || '')).length : '-']);
    console.log('CourtReserve read-only check, ' + today + ' (GET only, counts only, nothing kept):');
    for (const [k, s, n] of out) console.log('  ' + k.padEnd(46) + String(s).padEnd(5) + n);
    process.exit(out.every((x) => x[1] === '' || x[1] === 200) ? 0 : 1);
  }
  if (args.includes('--facts')) {
    if (!args.includes('--i-mean-it')) { console.error('refused: add --i-mean-it (Matthew gave the go for the read-only Peak connection on 29 Nov 2026).'); process.exit(3); }
    const { readStore, readGz, PULLS } = await import(PULL_LIB);
    const fs = await import('node:fs');
    const since = (args.find((a) => a.startsWith('--since=')) || '').slice(8) || addDays(today, -2) + 'T00:00:00';
    const changed = []; for (let p = 1, n = 1; p <= n && p <= 50; p++) { const r = await cr('/api/v1/member/get', { pageSize: 100, pageNumber: p, createdOrUpdatedFrom: since, includeMarketingConsent: true }); if (!r.ok) { console.error('member/get', r.status); process.exit(1); } n = r.data?.TotalPages || 1; changed.push(...rows(r.data)); }
    const ch = await cr('/api/v1/attendancereport/checkin', { checkInStartDate: addDays(today, -1), checkInEndDate: today, includeCourtBooking: true, includeEvents: true }); if (!ch.ok) { console.error('checkin', ch.status); process.exit(1); }
    const er = await cr('/api/v1/eventregistrationreport/listactive', { eventDateFrom: addDays(today, -1), eventDateTo: addDays(today, 2) }); if (!er.ok) { console.error('eventreg', er.status); process.exit(1); }
    // people worth keeping: something recent happened to them (or they unsubscribed); everyone else is dropped before anything is sent on
    const t0 = Date.parse(addDays(today, -35) + 'T00:00:00'), t3 = Date.parse(addDays(today, -3) + 'T00:00:00');
    const active = new Set(); for (const r of rows(ch.data)) if (r.OrganizationMemberId && r.CheckInStatusName === 'Checked-In') active.add(r.OrganizationMemberId);
    for (const r of rows(er.data)) if (r.OrganizationMemberId && PEAK_RULES.classCategory.test(r.EventCategoryName || '')) active.add(r.OrganizationMemberId);
    // 2 Dec 2026: and anyone whose paid plan is Suspended (a payment that didn't go through: a service email, consent or not)
    const keep = (m) => active.has(m.OrganizationMemberId) || m.UnsubscribeFromMarketingEmails || m.UnsubscribeFromMarketingTextAlerts || m.UnsubscribeFromOrganizationTextAlerts || Date.parse(m.CreatedDate || 0) >= t3 || Date.parse(m.MembershipStartDate || 0) >= t0
      || (m.MembershipStatus === 'Suspended' && paidType(String(m.MembershipTypeName || '')));
    const members = changed.filter(keep); const have = new Set(members.map((m) => m.OrganizationMemberId));
    // a person looked up in the last day is sent without a fresh lookup (the server keeps their email); only ids and times are kept here
    const cacheF = (process.env.HOME || '') + '/.local/state/outbox-poll/cr-looked-up.json'; let cache = {}; try { cache = JSON.parse(fs.readFileSync(cacheF, 'utf8')); } catch {}
    const now = Date.now(); for (const k of Object.keys(cache)) if (now - cache[k] > 864e5) delete cache[k];
    let looked = 0;
    for (const id of active) {
      if (have.has(id)) continue;
      if (cache[id]) { members.push({ OrganizationMemberId: id, _known: true }); continue; }
      if (looked >= 60) continue; looked++;
      const r = await cr('/api/v1/member/get', { organizationMemberId: id, includeMarketingConsent: true }); if (r.ok) { members.push(...rows(r.data)); cache[id] = now; }
    }
    fs.mkdirSync(dirname(cacheF), { recursive: true, mode: 0o700 }); fs.writeFileSync(cacheF, JSON.stringify(cache), { mode: 0o600 });
    // from the nightly pull on this machine (ids only): who was on a paid plan yesterday, check-ins before the window, Patch's sends and its unsubscribes/bounces
    const snaps = fs.readdirSync(PULLS).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && fs.existsSync(join(PULLS, d, 'courtreserve', 'members.noname.json.gz'))).sort();
    const snap = snaps.length ? readGz(join(PULLS, snaps[snaps.length - 1], 'courtreserve', 'members.noname.json.gz')) : [];
    const prevPaid = new Set(snap.filter((m) => paidType(m.MembershipTypeName || '') && m.MembershipStatus === 'Active').map((m) => m.OrganizationMemberId));
    const byPatch = new Map(snap.filter((m) => m.PatchContactId).map((m) => [m.PatchContactId, m.OrganizationMemberId]));
    const before = new Map(); const w0 = addDays(today, -1);
    for (const r of readStore('courtreserve/checkins')) if (r.OrganizationMemberId && r.CheckInStatusName === 'Checked-In' && String(r.CheckinDateTime) < w0 && active.has(r.OrganizationMemberId)) before.set(r.OrganizationMemberId, (before.get(r.OrganizationMemberId) || 0) + 1);
    const p35 = new Date(t0).toISOString();
    const patch = readStore('patch/messages').filter((m) => m.ev === 'message.out' && (m.at >= p35 || (m.stats && (m.stats.unsubscribed || m.stats.bounced || m.stats.complained || m.stats.dropped))));
    const unpaid = unpaidDues(readStore('courtreserve/transactions'), addDays(today, -60));
    const f = mapToFacts({ members, checkins: rows(ch.data), regs: rows(er.data), prevPaid, before, patch, byPatch, unpaid, day: today });
    for (const p of f.people) { const m = members.find((x) => 'cr-' + x.OrganizationMemberId === p.id); if (m && m._known) { p.email = ''; p.first_name = ''; p.plan = null; p.created = null; p.tags = []; } }
    f.compare = f.compare.filter((c) => c.at >= p35);
    process.stdout.write(JSON.stringify(f));
    console.error('facts: ' + f.people.length + ' people, ' + f.compare.length + ' Patch sends, ' + f.suppress.length + ' Patch no\'s; ' + looked + ' look-ups');
    return;
  }
  if (args.includes('--roster')) {
    // everyone opted in to marketing email, once a day (poll.sh runs it after the nightly pull): ~165 GET calls at the pull's pacing (~3 min).
    // Streams to stdout for the server's ingest; nothing with a name or an address is written on this machine.
    if (!args.includes('--i-mean-it')) { console.error('refused: add --i-mean-it (the Patch rebuild, Matthew 1 Dec 2026: Peak is cancelling Patch).'); process.exit(3); }
    const { readStore } = await import(PULL_LIB);
    let members; try { members = await rosterMembers(cr, rows); } catch (e) { console.error('roster: ' + e.message + '; nothing is sent on'); process.exit(1); }
    const lastVisit = new Map(), lastDues = new Map(), up = (M, id, t) => { if (id && t && (!M.has(id) || String(t) > M.get(id))) M.set(id, String(t)); };
    const ciRows = readStore('courtreserve/checkins'), tx = readStore('courtreserve/transactions');
    for (const r of ciRows) if (r.CheckInStatusName === 'Checked-In') up(lastVisit, r.OrganizationMemberId, r.CheckinDateTime);
    const visits = visitFacts({ checkins: ciRows, tx, regs: readStore('courtreserve/eventreg-active'), today });
    for (const r of tx) if (r.TransactionType === 'Payment' && r.Category === 'Membership Dues' && +r.Total !== 0   /* payments are negative totals */) up(lastDues, r.OrganizationMemberId, r.TransactionDate);
    const f = mapRoster({ members, lastVisit, lastDues, visits, unpaid: unpaidDues(tx, addDays(today, -60)), day: today });
    process.stdout.write(JSON.stringify(f));
    console.error('roster: ' + members.length + ' members read, ' + f.people.length + ' opted in with an email, ' + f.suppress.length + ' unsubscribed, ' + f.suppressSms.length + ' text opt-outs');
    return;
  }
  console.error('usage: node courtreserve.mjs --check | --facts --i-mean-it [--since=YYYY-MM-DDTHH:MM:SS] | --roster --i-mean-it'); process.exit(2);
};
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
