// Peak Pickleball: who leaves and why, for the Cancellations section of Peak numbers (9 Dec 2026, Matthew: "Add those metrics to our peak
// numbers app"). Pure functions over the anonymous rows cr-leavers-import.py keeps (month, plan, days on the plan, reason group). Method and
// the first reading: ../cancellation-reasons-2026-12-09.md. AGGREGATES ONLY: no member is named or identifiable here.
//
// A leaver = a paid recurring plan cancelled for a reason that is not staff housekeeping, an admin or automatic cancel, or a plan switch.
// Reasons are staff free text grouped by keyword: every reason count is approximate (a few percent either way).
import { addDays } from './pull-lib.mjs';

export const REASONS = [   // [key, label, in 'pausing'?]
  ['travel', 'Away for a stretch (travel, out of town)', 'pause'], ['injury', 'Injury, surgery or health', 'pause'], ['busy', 'Busy: work, time, family', 'pause'],
  ['moved', 'Moved away', ''], ['price', 'Price', ''], ['billing', 'Billing or payment problem', ''], ['charged', 'Charged after asking to cancel', ''],
  ['noreason', 'No reason on file', ''], ['notusing', 'Not using it enough, or dropped to Drop In', ''], ['elsewhere', 'Plays elsewhere, or dislikes something', ''], ['other', 'Other or unclear', ''],
];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monLabel = (ym) => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
const addMonths = (ym, n) => { const d = new Date(ym + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
export const MONTHS = 15;

export function buildLeavers(snap, today) {
  if (!snap || !Array.isArray(snap.rows) || !snap.rows.length) return null;
  const R = snap.rows, thisMonth = (snap.lastCancel || today).slice(0, 7) > today.slice(0, 7) ? snap.lastCancel.slice(0, 7) : today.slice(0, 7);
  const first = R.map((r) => r.m).sort()[0];
  // The first months of the report are thin (7 rows in 2024, a handful before Oct 2025): the months shown start at Oct 2025
  const from = [addMonths(thisMonth, -(MONTHS - 1)), '2025-10'].sort().pop();
  const months = []; for (let m = from; m <= thisMonth; m = addMonths(m, 1)) {
    const xs = R.filter((r) => r.m === m), g = {}; for (const [k] of REASONS) g[k] = xs.filter((r) => r.g === k).length;
    months.push({ m, label: monLabel(m), n: xs.length, groups: g, partial: m >= (snap.lastCancel || '').slice(0, 7) && (snap.lastCancel || '') < addDays(m + '-01', 27) });
  }
  const inWin = R.filter((r) => r.m >= from);
  const reasons = REASONS.map(([k, label, kind]) => ({ key: k, label, kind, n: inWin.filter((r) => r.g === k).length }));
  for (const x of reasons) x.share = pct(x.n, inWin.length);
  const pause = reasons.filter((x) => x.kind === 'pause'), pausing = { n: pause.reduce((s, x) => s + x.n, 0), parts: pause.map((x) => ({ key: x.key, n: x.n })) }; pausing.share = pct(pausing.n, inWin.length);
  const timed = (xs) => xs.filter((r) => r.d != null);
  const early = (xs) => { const t = timed(xs), c = (n) => t.filter((r) => r.d <= n).length; return { n: t.length, within30: c(30), within60: c(60), within90: c(90), median: median(t.map((r) => r.d)) }; };
  const starter = inWin.filter((r) => /starter/i.test(r.p));
  const plans = {}; for (const r of inWin) (plans[r.p] ||= []).push(r);
  const planRows = Object.entries(plans).map(([p, xs]) => ({ label: p, n: xs.length, share: pct(xs.length, inWin.length), median: median(timed(xs).map((r) => r.d)) })).sort((a, b) => b.n - a.n);
  const big = planRows.filter((x) => x.share >= 2), small = planRows.filter((x) => x.share < 2);
  if (small.length) big.push({ label: 'Other plans (' + small.length + ')', n: small.reduce((s, x) => s + x.n, 0), share: pct(small.reduce((s, x) => s + x.n, 0), inWin.length), median: null });
  return { v: 1, exported: snap.exported || '', lastCancel: snap.lastCancel || '', from, total: inWin.length, months, reasons, pausing, early: early(inWin), earlyStarter: { ...early(starter), plan: 'Peak Starter' }, plans: big,
    leftOut: { cancelledRows: snap.cancelledRows, staffHousekeeping: snap.skipped.house, adminOrAuto: snap.skipped.admin, planSwitches: snap.skipped.switch, noReasonTyped: snap.skipped.blank, notPaidPlans: snap.skipped.notpaid, before: R.length - inWin.length } };
}

/** what Peak pays for music (SESAC): cost lines for the Costs card, from music-licence-2026-12-09.md (the agreement, p2 to p6) */
export const COSTS = [{
  key: 'music', label: 'Music licence (SESAC)', amount: 434, period: 'the 2026 calendar year', next: { due: '2027-01-01', atLeast: 455.7, note: 'the rate rises each 1 Jan by the CPI or 5%, whichever is more, so $434 x 1.05' },
  renewalNotice: '2027-08-02', source: 'SESAC agreement signed by Tyler (attached to his email of 9 Dec 2026), pages 2 to 6',
  note: 'The term runs to 31 Aug 2027, then renews for 12 months unless notice is given at least 30 days before (about 2 Aug 2027). The first, part-year invoice is not in the agreement. This is a licence for SESAC’s music only; whether Peak also needs another one is not settled.',
}];
