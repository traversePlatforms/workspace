// Peak weekly report: "Talking points for this week's Peak meetings" (29 Nov 2026). Matthew: "Add the fact that no one has replied to any
// of the reviews since April to my end of week recap so I can bring it up during my meetings with Peak next week, include the numbers ...
// I am not in charge of the replies but I am in charge of bringing it to their attention as an issue. Also bring up how much money we are
// losing by having Patch Retention off ... And make sure there's the ad performance in there as well."
//
// Computed fresh every run from the nightly read-only store (data/pulls/store). No names, emails or review text: reviews are stored as
// id, date, stars and replied yes/no; Patch sends are counted by automation; CourtReserve people are anonymous member ids.
// Research standard (CLAUDE.md): every number traces to the store, is dated, and estimates say so and show the method.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readStore, addDays, STORE, denverDate } from './pull-lib.mjs';

const d10 = (s) => String(s || '').slice(0, 10);
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const r1 = (x) => Math.round(x * 10) / 10;
const weeksIn = (a, b) => ((Date.parse(b) - Date.parse(a)) / 864e5 + 1) / 7;

// Peak's own Patch automations (the set built Sep 2025 to Mar 2026), named by their subject lines. The 2025 set stopped in Jul 2025.
const AUTOS = [
  { key: 'review', label: 'Review ask ("Thank you for visiting today!")', re: /^Thank you for visiting/i },
  { key: 'welcome', label: 'New-member welcomes (one per plan)', re: /^Welcome to Peak|Senior Unlimited unlocked/i },
  { key: 'freeFollow', label: 'Free-class follow-up ("Unlock your Starter")', re: /Congrats on completing Intro/i },
  { key: 'freeRemind', label: 'Free-class reminder (the day before)', re: /Free Intro to Pickleball Class is tomorrow/i },
  { key: 'account', label: 'New free-account welcome', re: /^You.re in! Drop in/i },
  { key: 'birthday', label: 'Birthday offer (50% off gear)', re: /Celebrate your birthday/i },
];

export function talkingPoints({ esc, shortDay, longDay, week, ad }) {
  const known = week.to; // the report's Sunday
  const day = (s) => longDay(s, { day: 'numeric', month: 'short', year: 'numeric' });

  // ---- 1. Google review replies ---------------------------------------------------------------------------------------------------
  const rv = readStore('gbp/reviews').filter((r) => r.date <= known);
  const APR = '2026-04-01';
  const since = rv.filter((r) => r.date >= APR), sinceRep = since.filter((r) => r.replied).length;
  const low = rv.filter((r) => r.stars <= 3), lowRep = low.filter((r) => r.replied).length;
  const lowOpen = low.filter((r) => !r.replied).map((r) => r.date).sort();
  const avg = rv.length ? (rv.reduce((s, r) => s + (r.stars || 0), 0) / rv.length).toFixed(2) : '-';
  const lastRep = rv.filter((r) => r.replied).map((r) => r.date).sort().pop();
  const fetched = rv.map((r) => r.fetched).filter(Boolean).sort().pop();
  const lowOpenTxt = lowOpen.map((d) => esc(longDay(d, { day: 'numeric', month: 'short', year: 'numeric' }))).join(', ');

  // ---- 2. Patch automations ---------------------------------------------------------------------------------------------------
  const bn = (() => { try { return JSON.parse(fs.readFileSync(path.join(STORE, 'patch', 'block-names.json'), 'utf8')); } catch { return {}; } })();
  const den = new Map(); const denDay = (iso) => { const k = String(iso).slice(0, 13); let v = den.get(k); if (!v) { v = denverDate(new Date(k + ':00:00Z')); den.set(k, v); } return v; };
  const auto = readStore('patch/messages').filter((m) => m.ev === 'message.out' && m.cls === 'AUTOMATION' && m.ch === 'EMAIL');
  const A = AUTOS.map((a) => ({ ...a, days: [] }));
  for (const m of auto) { const subj = m.subj || bn[m.seq + '|' + m.blk]?.subject || ''; const a = A.find((x) => x.re.test(subj)); if (a) { const d = denDay(m.at); if (d <= known) a.days.push(d); } }
  for (const a of A) {
    a.days.sort(); a.first = a.days[0]; a.last = a.days[a.days.length - 1];
    // what it normally sent: the 8 weeks up to and including its last send day
    const from = a.last ? addDays(a.last, -55) : null;
    a.perWeek = a.last ? r1(a.days.filter((d) => d >= from).length / 8) : 0;
    a.thisWeek = a.days.filter((d) => d >= week.from && d <= week.to).length;
    a.off = a.last && a.last < week.from;
  }
  const offs = A.filter((a) => a.off && a.last >= addDays(known, -365));
  const notSent = Math.round(offs.reduce((s, a) => s + a.perWeek, 0));
  const autoThisWeek = A.reduce((s, a) => s + a.thisWeek, 0);
  const get = (k) => A.find((a) => a.key === k);

  // CourtReserve: dues payers and free-class first-timers (same rules as impact.mjs: Membership Fee rows, sponsorship rows left out,
  // refunds skipped, prepaid annuals count as a first payment; plan history from the AMOUNT paid, never the plan name)
  const sales = readStore('courtreserve/sales'), regs = readStore('courtreserve/eventreg-active');
  const sponsor = (r) => /sponsor/i.test([r.ItemName, r.RevenueCategoryName, r.MembershipName].join(' '));
  const isRefund = (r) => /refund/i.test(r.TransactionType || '');
  const firstPaid = new Map(), firstAmt = new Map();
  for (const r of sales) {
    const fee = r.FeeCategoryName === 'Membership Fee' && !sponsor(r) && !isRefund(r) && r.Amount > 0;
    const ann = /prepaid annual/i.test(r.ItemName || '') && !isRefund(r) && r.Amount > 0;
    if (!(fee || ann) || !r.OrgMemberId) continue;
    const d = d10(r.PaidDate), id = r.OrgMemberId;
    if (!firstPaid.has(id) || d < firstPaid.get(id)) { firstPaid.set(id, d); firstAmt.set(id, { d, amt: 0, ann: false }); }
    const f = firstAmt.get(id); if (f.d === d) { f.amt += r.Amount; if (ann) f.ann = true; }
  }
  // new paying members since the welcomes' last send (they got no welcome)
  const wl = get('welcome');
  const newSince = wl.last ? [...firstPaid.values()].filter((d) => d > wl.last && d <= known).length : null;
  const nWeeksSince = wl.last ? weeksIn(addDays(wl.last, 1), known) : 0;
  // average first month of dues for a new monthly member, last 90 days (annuals left out)
  const recent = [...firstAmt.values()].filter((f) => !f.ann && f.d > addDays(known, -90) && f.d <= known && f.amt > 0 && f.amt < 400);
  const avgDues = recent.length ? recent.reduce((s, f) => s + f.amt, 0) / recent.length : null;
  const newPerWeek = r1([...firstPaid.values()].filter((d) => d > addDays(known, -91) && d <= known).length / 13);

  // free class: first-timers (first-ever Learn to Play class) who were not already paying, joined (first dues) within 7 days
  const firstFree = new Map();
  for (const r of regs) if (/learn to play/i.test(r.EventCategoryName || '') && r.OrganizationMemberId && !r.IsGuest) { const d = d10(r.StartTime); if (!firstFree.has(r.OrganizationMemberId) || d < firstFree.get(r.OrganizationMemberId)) firstFree.set(r.OrganizationMemberId, d); }
  const free7 = (a, b) => { let e = 0, j = 0; for (const [id, d] of firstFree) { if (d < a || d > b || addDays(d, 7) >= known) continue; const fp = firstPaid.get(id); if (fp && fp < d) continue; e++; if (fp && (Date.parse(fp) - Date.parse(d)) / 864e5 <= 7) j++; } return { e, j, rate: pct(j, e) }; };
  const ff = get('freeFollow');
  const fOn = ff.first ? free7(ff.first, ff.last) : null, fOff = ff.last ? free7(addDays(ff.last, 1), known) : null;

  // reviews a week: while the review ask ran, and since it stopped (all reviews, Google's date)
  const ra = get('review');
  const revRate = (a, b) => (b >= a ? r1(rv.filter((r) => r.date >= a && r.date <= b).length / weeksIn(a, b)) : null);
  const raOn = ra.first ? revRate(addDays(ra.last, -181), ra.last) : null; // the 26 weeks before it stopped
  const raOff = ra.last ? revRate(addDays(ra.last, 1), known) : null;
  const raOffWeeks = ra.last ? Math.round(weeksIn(addDays(ra.last, 1), known)) : 0;
  const raLY = ra.last ? revRate(addDays(addDays(ra.last, 1), -364), addDays(known, -364)) : null;

  // Outbox shadow (Matthew's own tool, not sending): what its copies of these automations WOULD have sent, counts only
  let shadow = null;
  try {
    const php = `$n=0;$d=0;foreach(glob(getenv("HOME")."/www/traverseplatforms.com/outbox-auto-data/ws/peak/shadow/*.json") as $f){$j=json_decode(file_get_contents($f),true);if(($j["day"]??"")<"${week.from}"||($j["day"]??"")>"${week.to}")continue;$d++;foreach($j["rows"]??[] as $r)if(!empty($r["ok"]))$n++;}echo $d," ",$n;`;
    const out = execFileSync('bash', [path.join(process.env.HOME, 'jarvis', 'bin', 'sg.sh'), 'trav', `php -r '${php}'`], { timeout: 45000 }).toString().trim().split(/\s+/).map(Number);
    if (out.length === 2 && out[0] > 0) shadow = { days: out[0], would: out[1] };
  } catch { shadow = null; }

  // ---- dollars: an ESTIMATE, with its assumptions --------------------------------------------------------------------------------
  const PATCH_FEE = 499; // Tyler, 11 Nov 2026 (data/tyler-2026-11-11/README.md)
  const lo = avgDues ? Math.round(avgDues * 1 * 4.33) : null, hi = avgDues ? Math.round(avgDues * 2 * 4.33) : null;

  const offRows = offs.map((a) => `<li>${esc(a.label)}: last sent ${esc(day(a.last))}; it sent about ${a.perWeek} a week before that.</li>`).join('');
  const row = (k, sub, v) => `<div class="row"><div class="k">${k}${sub ? `<i>${sub}</i>` : ''}</div><div class="v">${v}</div></div>`;

  const r1html = row('Raise with Peak: nobody is replying to Google reviews', 'Google listing, read ' + esc(fetched ? shortDay(fetched) : known),
    `<b>${since.length} Google reviews since 1 Apr 2026, ${sinceRep} with an owner reply.</b> The newest review with a reply was left on ${esc(lastRep ? day(lastRep) : '-')}.<br>
    Reviews of 3 stars or lower, all time: ${low.length} (${since.filter((r) => r.stars <= 3).length} since 1 Apr); ${lowRep} replied, <b>${lowOpen.length} still without a reply</b> (left ${lowOpenTxt}).<br>
    All time: ${rv.length} reviews, ${avg}★ average, ${rv.filter((r) => r.replied).length} replied.
    <em>Replies are Peak's job; the ask is who owns them and a reply to the unanswered low ones first.</em>`);

  const r2html = row('Raise with Peak: the Patch automations are off', 'Patch send history + CourtReserve, to ' + esc(shortDay(known)),
    `<b>About ${notSent} automated emails a week are not going out</b> (${autoThisWeek} automation emails sent this week). Off now:<ul class="tp">${offRows}</ul>
    What the data shows, not proof that the email caused it:
    <ul class="tp">
    <li><b>Welcomes:</b> ${newSince ?? '-'} new paying members since ${esc(wl.last ? day(addDays(wl.last, 1)) : '-')} got no welcome. Whether they keep paying can be read once 30 days have passed for each.</li>
    <li><b>Review ask:</b> ${raOn ?? '-'} new Google reviews a week in the 26 weeks before it stopped; ${raOff ?? '-'} a week in the ${raOffWeeks} weeks since (the same weeks last year: ${raLY ?? '-'} a week).</li>
    <li><b>Free-class follow-up:</b> first-timers who joined within 7 days: ${fOn ? `${fOn.rate}% (${fOn.j} of ${fOn.e})` : '-'} while it ran, ${fOff ? `${fOff.rate}% (${fOff.j} of ${fOff.e})` : '-'} since it stopped. ${fOn && fOff && fOff.rate != null && fOn.rate != null && fOff.rate <= fOn.rate - 3 ? `${r1(fOn.rate - fOff.rate)} points lower since it stopped (season and prices changed too).` : 'No measurable drop, so no dollar loss is claimed for it.'}</li>
    ${shadow ? `<li><b>Outbox shadow copy</b> (not sending): ${shadow.would} would-be sends on ${shadow.days} day${shadow.days > 1 ? 's' : ''} this week.</li>` : ''}
    </ul>
    <b>Money, an estimate:</b> Peak pays Patch $${PATCH_FEE} a month (Tyler, 11 Nov) while its automations send nothing. Lost dues: Peak's data doesn't show a figure yet.
    ${avgDues ? `If the welcomes and free-class follow-up keep just 1 to 2 more of the ~${newPerWeek} new members a week paying, that's about <b>$${lo} to $${hi} of monthly dues for each month they stay off</b>.` : ''}
    <em>Method: 1 to 2 members a week is an assumption, not a measured rate; $${avgDues ? avgDues.toFixed(2) : '-'} = the average first month of dues for a new monthly member in the last 90 days (CourtReserve, ${recent.length} members); × 4.33 weeks.
    Cammie said on 23 Nov that she turned them off on purpose to redesign them. The ask: switch the core ones (welcomes, free-class follow-up, review ask) back on as they are while the redesign happens.</em>`);

  const r3html = ad ? row('Ad performance this week', 'Golden Ring 2027 ad, Meta',
    `$${ad.wkSpend.toFixed(2)} spent, ${ad.wkImpr.toLocaleString()} times shown, ${ad.wkClicks} link clicks (${ad.wkClicks ? '$' + (ad.wkSpend / ad.wkClicks).toFixed(2) : '-'} a click), ${ad.wkLand} registration page loads.
    Registrations on pickleballtournaments.com: ${ad.regsWk != null ? (ad.regsWk >= 0 ? '+' : '') + ad.regsWk : '-'} this week (${ad.players ?? '-'} in total). <em>Can't be tied to the ad: the site doesn't say where sign-ups came from. Detail further down.</em>`) : '';

  return `<div class="sec tps"><h2>Talking points for this week's Peak meetings</h2><div class="card">${r1html}${r2html}${r3html}</div></div>`;
}
