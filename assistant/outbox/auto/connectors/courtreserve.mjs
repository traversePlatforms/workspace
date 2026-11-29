// Outbox automations: the CourtReserve connector (29 Nov 2026). READ-ONLY by construction: it uses only the GET helper of the Peak pulls
// (matthew/clients/peak-pickleball/tools/pull-lib.mjs: 1.1 s between calls, Retry-After on 429), so the nightly pull and this connector pace
// the same way. The key is read from ~/.ssh/peak-courtreserve.json and never printed.
//
// It turns CourtReserve into Outbox FACTS (the connector interface: see public/connectors.php oaFactsClean) and prints them to stdout, to be
// piped into the server:  node courtreserve.mjs --facts --i-mean-it | bash ~/jarvis/bin/sg.sh trav 'php .../auto/cli.php ingest <ws> courtreserve'
//
//   node courtreserve.mjs --check        one read-only call per source, COUNTS ONLY, nothing kept (the 29 Nov connection check)
//   node courtreserve.mjs --facts ...    builds facts (needs --i-mean-it: Peak is not switching from Patch yet, so this is NOT scheduled and
//                                        no Peak member's email or name is kept anywhere)
// mapToFacts() is a pure function, tested with made-up rows in ../tests/auto-test.mjs.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PULL_LIB = join(HERE, '..', '..', '..', '..', 'matthew', 'clients', 'peak-pickleball', 'tools', 'pull-lib.mjs');

// which Patch automation blocks are which Outbox comparison key (Peak's Patch account, from the 23 Nov audit)
export const PATCH_KEYS = {
  '68c055d70c4f10f544e609af|68c9a4f5e796acb069c77049': 'welcome', '68c055d70c4f10f544e609af|68c9a37f0463b5783d0ce62f': 'welcome', '68c055d70c4f10f544e609af|68c9af7b81346294f9661f59': 'welcome',
  '68c055d70c4f10f544e609af|68c9b0c02d5b15378419b089': 'welcome', '68c055d70c4f10f544e609af|68c9b1b7e796acb069c7f3ff': 'welcome', '68c055d70c4f10f544e609af|68c9b2d72d5b15378419c429': 'welcome',
  '68c055d70c4f10f544e609af|68c0574c9c997f12b4240edb': 'new-account',
  '68cdaf7f7c0eb2feb9e2352e|68d1f4ea61261e48594ed136': 'class', '68cdaf7f7c0eb2feb9e2352e|68d1fc3cf0ce36c3c563b4b4': 'class-followup',
  '67b8ce434ba7903ffa47803a|67b8ce434ba7903ffa47804b': 'review', '67b8ce49eabe5bd40a375f5d|67b8ce49eabe5bd40a375f69': 'birthday',
};
// paid plans, staff and sponsors, by CourtReserve membership type name (Peak's names, 23 Nov)
export const PEAK_RULES = {
  paid: /starter|play|unlimited|platinum|senior|flex|student|annual/i,
  notPaid: /drop in|free unlimited|non-member|wellhub/i,
  staff: /employee/i,
  sponsor: /sponsor|medallion|corporate/i,
  classCategory: /learn to play/i,
};
const pick = (o, ...k) => { for (const x of k) if (o && o[x] != null && o[x] !== '') return o[x]; return null; };

/**
 * CourtReserve rows -> Outbox facts. Nothing here calls the network.
 *   members:  member/get rows (with FirstName, Email, MarketingConsent, UnsubscribeFromMarketingEmails, MembershipTypeName, ...)
 *   checkins: attendancereport/checkin rows;  regs: eventregistrationreport/listactive rows
 *   prevPaid: Set of member ids that were on a paid plan before (so a change between paid plans is not a "new member")
 *   before:   Map member id -> check-ins before the window (for "the 5th check-in")
 *   patch:    Patch messages {cid, seq, blk, at, stats} from the nightly pull (comparison + unsubscribes/bounces), with byPatch = Map PatchContactId -> member id
 */
export function mapToFacts({ members = [], checkins = [], regs = [], prevPaid = new Set(), before = new Map(), patch = [], byPatch = new Map(), now = new Date(), rules = PEAK_RULES, day = '' }) {
  const ci = new Map(); const ciAt = new Map();
  for (const r of checkins) {
    const id = r.OrganizationMemberId; if (!id || r.CheckInStatusName !== 'Checked-In') continue;
    (ci.get(id) || ci.set(id, []).get(id)).push(r.CheckinDateTime);
    ciAt.set(id + '|' + r.ReservationStartDateTime, true);
  }
  const bk = new Map();
  for (const r of regs) {
    const id = r.OrganizationMemberId; if (!id || r.IsGuest === true || r.CancelledOnUtc || !rules.classCategory.test(r.EventCategoryName || '')) continue;
    const ended = Date.parse(r.EndTime) < now.getTime();
    (bk.get(id) || bk.set(id, []).get(id)).push({ cat: r.EventCategoryName, start: r.StartTime, end: r.EndTime, attended: ciAt.has(id + '|' + r.StartTime) ? true : ended ? false : null });
  }
  const people = members.map((m) => {
    const id = m.OrganizationMemberId, type = String(m.MembershipTypeName || '');
    const paid = rules.paid.test(type) && !rules.notPaid.test(type) && !rules.staff.test(type) && !rules.sponsor.test(type) && m.MembershipStatus === 'Active';
    const tags = []; if (rules.staff.test(type)) tags.push('staff'); if (rules.sponsor.test(type)) tags.push('sponsor');
    const dob = pick(m, 'DateOfBirth'); const bm = dob ? +String(dob).slice(5, 7) : null;
    return { id: 'cr-' + id, email: String(pick(m, 'Email', 'EmailAddress') || ''), first_name: String(pick(m, 'FirstName') || ''), email_ok: !!m.MarketingConsent?.EmailOptedIn,
      unsubscribed: !!m.UnsubscribeFromMarketingEmails, tags, plan: type ? { name: type.trim(), paid, start: m.MembershipStartDate || null } : null, prev_paid: prevPaid.has(id),
      plan_ended: !paid && m.MembershipEndDate ? m.MembershipEndDate : null, created: m.CreatedDate || null, checkins: (ci.get(id) || []).sort(), checkins_before: before.get(id) || 0,
      bookings: bk.get(id) || [], birth_month: bm >= 1 && bm <= 12 ? bm : null };
  });
  const compare = [], suppress = [], seen = new Set();
  for (const p of patch) {
    const mid = byPatch.get(p.cid); if (!mid) continue;
    const key = PATCH_KEYS[p.seq + '|' + p.blk]; if (key) compare.push({ p: 'cr-' + mid, key, at: p.at });
    const s = p.stats || {}; const why = s.complained ? 'complained in Patch' : s.unsubscribed ? 'unsubscribed in Patch' : s.bounced ? 'bounced in Patch' : s.dropped ? 'dropped by Patch' : '';
    if (why && !seen.has(mid)) { seen.add(mid); suppress.push({ p: 'cr-' + mid, why }); }
  }
  return { day, people, compare, suppress };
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
    const err = rows(er.data); out.push(['event sign-ups today + 2 days', er.status, er.ok ? err.length : '-']); out.push(['  of them Learn to Play', '', er.ok ? err.filter((r) => PEAK_RULES.classCategory.test(r.EventCategoryName || '')).length : '-']);
    console.log('CourtReserve read-only check, ' + today + ' (GET only, counts only, nothing kept):');
    for (const [k, s, n] of out) console.log('  ' + k.padEnd(46) + String(s).padEnd(5) + n);
    process.exit(out.every((x) => x[1] === '' || x[1] === 200) ? 0 : 1);
  }
  if (args.includes('--facts')) {
    if (!args.includes('--i-mean-it')) { console.error('refused: Peak is not switching from Patch yet, so its members are not read into Outbox. Add --i-mean-it once Matthew says go.'); process.exit(3); }
    const since = (args.find((a) => a.startsWith('--since=')) || '').slice(8) || addDays(today, -1) + 'T00:00:00';
    const changed = []; for (let p = 1, n = 1; p <= n && p <= 50; p++) { const r = await cr('/api/v1/member/get', { pageSize: 100, pageNumber: p, createdOrUpdatedFrom: since, includeMarketingConsent: true }); if (!r.ok) process.exit(1); n = r.data?.TotalPages || 1; changed.push(...rows(r.data)); }
    const ch = await cr('/api/v1/attendancereport/checkin', { checkInStartDate: addDays(today, -1), checkInEndDate: today, includeCourtBooking: true, includeEvents: true }); if (!ch.ok) process.exit(1);
    const er = await cr('/api/v1/eventregistrationreport/listactive', { eventDateFrom: addDays(today, -1), eventDateTo: addDays(today, 2) }); if (!er.ok) process.exit(1);
    const have = new Set(changed.map((m) => m.OrganizationMemberId)); const need = new Set();
    for (const r of rows(ch.data)) if (r.OrganizationMemberId && !have.has(r.OrganizationMemberId)) need.add(r.OrganizationMemberId);
    for (const r of rows(er.data)) if (r.OrganizationMemberId && !have.has(r.OrganizationMemberId) && PEAK_RULES.classCategory.test(r.EventCategoryName || '')) need.add(r.OrganizationMemberId);
    for (const id of [...need].slice(0, 300)) { const r = await cr('/api/v1/member/get', { organizationMemberId: id, includeMarketingConsent: true }); if (r.ok) changed.push(...rows(r.data)); }
    process.stdout.write(JSON.stringify(mapToFacts({ members: changed, checkins: rows(ch.data), regs: rows(er.data), day: today })));
    return;
  }
  console.error('usage: node courtreserve.mjs --check | --facts --i-mean-it [--since=YYYY-MM-DDTHH:MM:SS]'); process.exit(2);
};
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
