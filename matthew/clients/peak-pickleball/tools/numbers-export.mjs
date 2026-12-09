#!/usr/bin/env node
// Peak numbers (5 Dec 2026, Matthew: "yes build peak numbers first"): the figures the Sunday report counts, live in a page on the Peak app's
// home screen (app/numbers/, api/desk-numbers.php). This computes them from the nightly read-only store and sends a JSON summary to the
// desk on the server (php desk.php numbersimport), the same way qr-import.mjs sends the QR codes. Nothing is fetched from any source here.
//
// Every measure: the last 7 days, the 7 days before, the last 30 days and a weekly trend (12 rolling 7-day windows), each source ending on
// its own "as of" day (the last day its data is complete: CourtReserve, Patch, Meta and the QR codes the day before their last good nightly
// pull; Google about 3 days behind; the Golden Ring ad its last full day). A window the source doesn't cover is null ("-"), never 0; a
// source that has never been pulled is "not available"; one more than 2 days behind is marked stale with its date.
// AGGREGATES ONLY: no member, player, reviewer or sponsor names, emails, phones, review text, email subjects or QR code titles.
// The club measures are impact.mjs's (series mode: the same definitions as the Sunday report's week mode); Google, QR and the Golden Ring
// ad are weekly-measures.mjs's (shared with peak-weekly.mjs). Sponsors are counted live on the server from the desk itself.
//
//   node numbers-export.mjs                 compute and send (the nightly pull runs it last; it prints counts only)
//   node numbers-export.mjs --out <file>    compute and write the JSON there, send nothing
//   node numbers-export.mjs --dry-run       send; the server checks it and keeps nothing
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TOOLS, PULLS, STORE, readStore, readGz, addDays, denverDate } from './pull-lib.mjs';
import { buildAds, adWindows } from './ads-report.mjs';
import { buildLeavers, COSTS } from './leavers-report.mjs';
import { inR, GBP_DAILY, GBP_REVIEWS, qrMeasures, readGoldenRing, grWindow, clubSections, unrepliedNow, readCancels, cancelWindow, CANCEL_MEASURES } from './weekly-measures.mjs';

export const WEEKS = 12;
const LEVEL = new Set(['payingDues', 'listActive', 'listSuspended', 'regulars', 'fbFollowers', 'igFollowers']);
export const SOURCES = { courtreserve: 'CourtReserve', patch: 'Patch (member emails)', meta: 'Meta (Facebook, Instagram, ads)', gbp: 'Google Business Profile', qr: 'QRCG by Bitly (QR codes)', goldenring: 'Meta ad + pickleballtournaments.com', crexport: 'CourtReserve cancellations (export)', crleavers: 'CourtReserve membership report (export)' };
const EXPORT_OLD_DAYS = 14;   // the cancellations export is dropped in by hand: older than this, it is listed under Not in these numbers yet
const STALE_DAYS = 2;   // a source more than this many days behind its normal "as of" day is marked stale

/** windows: n rolling 7-day windows ending on `end`, oldest first */
export const weeksEnding = (end, n = WEEKS) => Array.from({ length: n }, (_, i) => ({ from: addDays(end, -7 * (n - 1 - i) - 6), to: addDays(end, -7 * (n - 1 - i)) }));
const min = (a, b) => (!a ? b : !b ? a : a < b ? a : b);

// ---- what the page shows beside a value (5 Dec 2026, Matthew: "yes fix the numbers page") ---------------------------------------------
// The club rows as the page lists them: the dues split into monthly and annual (the total kept, the home screen's summary reads it), Meta
// ad leads and cost per lead left out (Peak's ads have never run for leads: always 0 or blank), and the birthday gear index (a ratio of
// a few small sums, very noisy) replaced by the gear buyers and their dollars.
const HIDE = new Set(['adLeads', 'adCpl', 'birthdayGearIndex']);
export function pageKeys(keys) {
  const out = [];
  for (const k of keys) {
    if (k === 'duesCollected') out.push('duesFee', 'duesAnnual', 'duesCollected');
    else if (k === 'birthdayGearIndex') out.push('birthdayGearBuyers');
    else if (!HIDE.has(k)) out.push(k);
  }
  return out;
}
const LABEL = { duesCollected: 'All dues collected (monthly + annual)', grPerReg: 'Spend per new registration (a floor)' };
const NOTE = {
  listActive: 'Why it differs from Paying members: this list counts family members and Peak Unlimited members with no dues of their own; Paying members keeps a cancelled member until their 35-day cover runs out.',
  duesCollected: 'The two rows above together. A prepaid annual is the whole year in one week, so this jumps.',
  igFollowers: 'Instagram\'s own count, kept nightly from 23 Nov. Earlier weeks are blank: only an estimate exists for them.',
  igFollowChange: 'From 23 Nov, when the nightly count began.',
  birthdayIndex: 'Monthly: the last full month, the same figure every week of the month.',
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dd = (s) => MON[+s.slice(5, 7) - 1] + ' ' + +s.slice(8, 10);
export const range = (a, b) => (a === b ? dd(a) : a.slice(0, 7) === b.slice(0, 7) ? dd(a) + '–' + +b.slice(8, 10) : dd(a) + '–' + dd(b));
const monthName = (ym) => MON[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
const usd = (v) => '$' + Math.round(v || 0).toLocaleString('en-US');
export const FEW = 10;   // a group under this many people is shown grey: too few to read a rate from
const COHORT = { ret30: 'new members of', ret60: 'new members of', ret90: 'new members of', starterUpgrade90: 'Starter members of', winBack90: 'lapsed' };
const CHARGES = new Set(['duesLate', 'duesUnpaid', 'duesSuspended']);
/** row.note (one line under the label), row.sub / row.sub30 (a short line per window: the group it reads and "x of n"), row.soft / row.soft30
 *  (true = grey: a group under 10 people, or a figure not final yet), row.monthly */
function explain(row, series, okW) {
  const k = row.key, W = series.weeks, L = series.last30, dataDay = series.dataDay || '';
  if (NOTE[k]) row.note = NOTE[k];
  const per = (f) => { row.sub = W.map((w, i) => (okW(w) && row.w[i] != null || okW(w) && f(w).always ? f(w).s : null)); row.soft = W.map((w, i) => !!(okW(w) && f(w).soft)); if (row.last30 != null) { const x = f(L); row.sub30 = x.s; row.soft30 = !!x.soft; } };
  const G = (w) => (w.g || {})[k];
  if (COHORT[k]) per((w) => { const g = G(w); return g ? { s: `${COHORT[k]} ${range(g.from, g.to)}: ${g.n ? g.x + ' of ' + g.n : 'nobody'}`, soft: g.n < FEW, always: true } : { s: null }; });
  else if (k === 'regJoin30' || k === 'regJoin60') per((w) => { const g = G(w); return g ? { s: `regulars of ${dd(g.from)}: ${g.x} of ${g.n}`, soft: g.n < FEW, always: true } : { s: null }; });
  else if (CHARGES.has(k)) per((w) => { const g = G(w); return g ? { s: `${g.x} of ${g.n} charges due ${range(g.from, g.to)}`, soft: g.n < FEW } : { s: null }; });
  else if (k === 'duesRecovered') per((w) => { const g = G(w); return g ? { s: `of ${g.n} unpaid at 10 days, charges due ${range(g.from, g.to)}`, soft: g.n < FEW, always: true } : { s: null }; });
  else if (k === 'duesLateMedianDays') per((w) => { const g = G(w); return g ? { s: `${g.n} late charges due ${range(g.from, g.to)}`, soft: g.n < FEW, always: true } : { s: null }; });
  else if (k === 'freeJoined7d') per((w) => { const g = G(w) || {}, fin = dataDay > addDays(w.to, 7); return { s: `${g.x ?? 0} of ${g.n ?? 0} first-timers${fin ? '' : ', not final yet'}`, soft: !fin || (g.n || 0) < FEW, always: true }; });
  else if (k === 'lapsed') per((w) => { const fin = dataDay > addDays(w.to, 30); return { s: fin ? null : 'not final yet: a payment within 30 days takes people off', soft: !fin }; });
  else if (k === 'birthdayIndex') {
    row.monthly = true; row.last30 = null;
    row.sub = W.map((w) => { const b = (w.g || {}).birthday; return okW(w) && b && b.members ? `${monthName(b.month)}: ${b.members} members born that month spent ${usd(b.spend)} (their average month ${usd(b.avgMonth)})` : null; });
    row.soft = W.map((w) => { const b = (w.g || {}).birthday; return !!(b && b.members < FEW); });
  }
  if (k === 'igFollowers' || k === 'igFollowChange') {   // only Instagram's own nightly count, from 23 Nov: earlier values were walked back (estimates)
    const from = series.igCountFrom || '9999';
    row.w = row.w.map((v, i) => (W[i].to >= from && (k === 'igFollowers' || addDays(W[i].from, -1) >= from) ? v : null));
    if (k === 'igFollowChange' && L.from && addDays(L.from, -1) < from) row.last30 = null;
  }
  const few = (t, soft) => (t && soft && !/not final/.test(t) ? t + ' (under 10: too few to read)' : t);
  if (row.sub) { row.sub = row.sub.map((t, i) => few(t, row.soft && row.soft[i])); if (row.sub30) row.sub30 = few(row.sub30, row.soft30); }
  if (row.sub && row.sub.every((x) => x == null)) { delete row.sub; delete row.soft; }
}
/** birthday month, gear: members born in the month who bought pro-shop gear in it, and the dollars (replaces the gear index) */
function bdayGearRow(series, okW) {
  const W = series.weeks; if (!W.some((w) => w.g && w.g.birthday)) return null;
  const b = (w) => (w.g || {}).birthday || null;
  return { key: 'birthdayGearBuyers', label: 'Birthday-month members who bought gear', unit: 'n', better: 'up', kind: 'count', lagging: false, monthly: true,
    note: 'Monthly: the last full month. Peak’s birthday email offers 50% off gear.',
    w: W.map((w) => (okW(w) && b(w) && b(w).members ? b(w).gearBuyers : null)), last30: null,
    sub: W.map((w) => (okW(w) && b(w) && b(w).members ? `of ${b(w).members} members born in ${monthName(b(w).month)}; ${usd(b(w).gear)} of gear (their average month ${usd(b(w).gearAvgMonth)})` : null)),
    soft: W.map((w) => !!(b(w) && b(w).members < FEW)) };
}

/** the last day each source's nightly pull worked, from data/pulls/pull.log ("OK day=... courtreserve=ok ... gbp=fail(1)"; FAIL lines carry exit codes) */
export function lastPulls(logText) {
  const o = {};
  for (const l of String(logText || '').split('\n')) {
    const d = (l.match(/(?:^|\s)day=(\d{4}-\d\d-\d\d)/) || [])[1]; if (!d) continue;
    for (const [, k, v] of l.matchAll(/\b(courtreserve|patch|meta|gbp|qr)=(\S+)/g)) if ((v === 'ok' || v === '0') && (!o[k] || d > o[k])) o[k] = d;
  }
  return o;
}

/**
 * The summary. Everything it reads is passed in, so the tests can give it a store with sources missing.
 * @param {object} a  today (Colorado date), pulls (lastPulls), store(sub) -> rows, goldenRing (rows or null), series (impact.mjs --series-end
 *                    output, or null), seriesError (why it is missing), cancels (cr-cancels-import.py's snapshot, or null)
 */
export function buildNumbers({ today, pulls = {}, store, goldenRing, series, seriesError = '', cancels = null, adsConv = null, leavers = null }) {
  const yday = addDays(today, -1), sources = {}, sections = [], notAvailable = [], howCounted = [];
  const src = (k, asOf, lastPull, extra = {}) => {
    const s = { label: SOURCES[k], ok: !!asOf, asOf: asOf || '', lastPull: lastPull || '', stale: false, ...extra };
    if (asOf && asOf < addDays(extra.expect || yday, -STALE_DAYS)) s.stale = true;
    delete s.expect; sources[k] = s; return s;
  };
  const dayBefore = (d) => (d ? min(addDays(d, -1), yday) : '');

  // ---- the club: impact.mjs series mode, anchored on CourtReserve's day; Patch and Meta rows blank where their own data stops sooner
  const cr = src('courtreserve', series ? dayBefore(pulls.courtreserve || series.memberSnapshot || series.dataDay) : '', pulls.courtreserve);
  const pa = src('patch', series ? dayBefore(pulls.patch || series.dataDay) : '', pulls.patch);
  const me = src('meta', series ? dayBefore(pulls.meta || series.dataDay) : '', pulls.meta);
  if (series && series.end !== cr.asOf) cr.asOf = series.end;   // the windows impact counted end here
  const byKey = series ? Object.fromEntries(series.measures.map((m) => [m.key, m])) : {};
  for (const [title, keys, s] of clubSections()) {
    const S = sources[s];
    const sec = { id: title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''), title, source: s, asOf: S.asOf, weeks: series ? series.weeks.map(({ from, to }) => ({ from, to })) : [], last30: series ? { from: series.last30.from, to: series.last30.to } : null, rows: [] };
    if (series && S.ok) {
      const okW = (w) => w.to <= S.asOf;
      for (const k of pageKeys(keys)) {
        if (k === 'birthdayGearBuyers') { const r = bdayGearRow(series, okW); if (r) sec.rows.push(r); continue; }
        const m = byKey[k]; if (!m) continue;
        const row = { key: k, label: LABEL[k] || m.label, unit: m.unit, better: m.better || '', kind: LEVEL.has(k) ? 'level' : m.unit === '%' || m.unit === '$2' ? 'rate' : 'count', lagging: !!m.lagging,
          w: series.weeks.map((w) => (okW(w) ? w.v[k] ?? null : null)), last30: LEVEL.has(k) || !okW(series.last30) ? null : series.last30.v[k] ?? null };
        explain(row, series, okW);
        sec.rows.push(row);
      }
    } else sec.unavailable = series ? `${SOURCES[s]} has not been pulled yet` : `the club numbers could not be counted (${seriesError || 'no data'})`;
    sections.push(sec);
  }
  if (series) {
    for (const m of series.measures) if (m.note) howCounted.push({ label: m.label, note: m.note });
    for (const n of series.notAvailable || []) notAvailable.push({ label: n.label, why: n.why });
  }

  // ---- Cancelled bookings (5 Dec 2026, Matthew: "add the court reserve data we just pulled into the numbers that are on the peak app
  // numbers"): CourtReserve's Cancellations Report, an export dropped in data/ by hand (cr-cancels-import.py keeps it, no names). The API
  // has no cancel reason and no cancel time for Peak's sessions, so this is a dated snapshot, not the nightly pull. Same 12 weeks as the
  // club; by the week the cancel was made. The export holds only bookings that started by its own day, so a cancel made in the last weeks
  // for a later booking isn't in it: those weeks are grey (not final). Placed after Courts and play.
  {
    const C = cancels && Array.isArray(cancels.rows) && cancels.rows.length ? cancels : null;
    const xs = src('crexport', C ? C.asOf : '', C ? String(C.exported || '').slice(0, 10) : '');
    const end = cr.asOf || yday, W = weeksEnding(end), d30 = { from: addDays(end, -29), to: end };
    const sec = { id: 'cancelled-bookings', title: 'Cancelled bookings', source: 'crexport', asOf: xs.asOf, weeks: W, last30: d30, rows: [] };
    if (C) {
      xs.stale = false;   // a snapshot by design: its age is said in the note, and under Not in these numbers yet when old
      const startFrom = C.rows.map((r) => r.s).sort()[0].slice(0, 10), ex = C.asOf;
      const covered = (w) => w.from >= startFrom && w.to <= ex;
      const final = (w, k) => (k === 'cxMember24' || k === 'cxPeak24' ? w.to < ex : w.to <= addDays(ex, -30));
      const NF = `not final: bookings after ${dd(ex)} aren’t in this export`;
      const pc = (x, n) => (n ? ' (' + Math.round((100 * x) / n) + '%)' : '');
      const subOf = (k, x, fin) => {
        const after = k === 'cxMember24' ? x.memberAfter : k === 'cxPeak24' ? x.peakAfterReg : 0;
        let t = k === 'cxMember24' ? `${x.member24} of ${x.member} member cancels${pc(x.member24, x.member)}` : k === 'cxPeak24' ? `of ${x.peak} Peak sessions cancelled` : '';
        if (after) t += `; ${after} more after the start, left out`;
        if (!fin) t += (t ? '; ' : '') + NF;
        return t || null;
      };
      for (const [k, label, better, f] of CANCEL_MEASURES) {
        const at = (w) => (covered(w) ? cancelWindow(C.rows, w.from, w.to) : null);
        const row = { key: k, label, unit: 'n', better, kind: 'count', lagging: false, w: [], sub: [], soft: [] };
        for (const w of W) { const x = at(w); row.w.push(x ? f(x) : null); row.sub.push(x ? subOf(k, x, final(w, k)) : null); row.soft.push(!!x && !final(w, k)); }
        const x30 = at(d30); row.last30 = x30 ? f(x30) : null; if (x30) { row.sub30 = subOf(k, x30, final(d30, k)); row.soft30 = !final(d30, k); }
        if (row.sub.every((t) => t == null)) { delete row.sub; delete row.soft; }
        sec.rows.push(row);
      }
      const at = C.exported ? C.exported.slice(11, 16) : '', h = at ? +at.slice(0, 2) : 0;
      sec.note = `From CourtReserve’s Cancellations Report, exported ${dd(ex)}, ${ex.slice(0, 4)}${at ? ' at ' + ((h % 12) || 12) + ':' + at.slice(3) + (h < 12 ? ' am' : ' pm') : ''}. Not in the nightly pull (CourtReserve’s API has no cancel reason, and no cancel time for Peak’s sessions): it updates when a new export is dropped in data/.`;
    } else sec.unavailable = 'no CourtReserve Cancellations Report export yet (CourtReserve › Reports › Cancellations, saved in data/)';
    const ci = sections.findIndex((s) => s.id === 'courts-and-play');
    sections.splice(ci >= 0 ? ci + 1 : sections.length, 0, sec);
    howCounted.push({ label: 'Cancelled bookings', note: 'CourtReserve’s Cancellations Report, exported by hand into data/ (tools/cr-cancels-import.py takes the newest; times and yes/no marks only, no names). By the week the cancel was made, Colorado time. Member bookings = 4 Players, 2 Players, Full Court Solo, private lessons, member holds; the rest are Peak’s own sessions. Within 24 hours = under 24 hours before the start; cancels after the start (schedule tidying) are left out and counted beside. Low turnout = the reason says low numbers, no participation or not producing. The export holds only bookings started by its own day, so recent weeks are grey until a newer one. Not the same as Event cancellations (players cancelling their place).' });
  }

  // ---- Google listing (views, calls, clicks, directions: Google finishes them ~3 days late; reviews are current)
  const g = store('gbp/daily'), rv = store('gbp/reviews');
  const gFirst = g.map((r) => r.date).sort()[0] || '';
  const gLast = g.filter((r) => GBP_DAILY.some(([, , f]) => f(r) > 0)).map((r) => r.date).sort().pop() || '';
  const gPull = pulls.gbp || g.map((r) => r.fetched).filter(Boolean).sort().pop() || '';
  const gs = src('gbp', gLast ? min(addDays(gLast, -1), dayBefore(gPull) || yday) : '', gPull, { expect: addDays(yday, -3), starsAsOf: rv.length ? dayBefore(gPull || rv.map((r) => r.fetched).sort().pop()) : '' });
  {
    const W = gs.ok ? weeksEnding(gs.asOf) : [], d30 = gs.ok ? { from: addDays(gs.asOf, -29), to: gs.asOf } : null;
    const sum = (w, f) => (w.from < gFirst ? null : g.filter((r) => inR(r.date, w.from, w.to)).reduce((s, r) => s + f(r), 0));
    const sec = { id: 'google-listing', title: 'Google listing', source: 'gbp', asOf: gs.asOf, weeks: W, last30: d30, rows: [] };
    if (gs.ok) for (const [k, l, f] of GBP_DAILY) sec.rows.push({ key: k, label: l, unit: 'n', better: 'up', kind: 'count', w: W.map((w) => sum(w, f)), last30: sum(d30, f) });
    if (gs.starsAsOf) {
      const RW = weeksEnding(gs.starsAsOf), r30 = { from: addDays(gs.starsAsOf, -29), to: gs.starsAsOf }, rIn = (w) => rv.filter((r) => inR(r.date, w.from, w.to));
      for (const [k, l, f, u] of GBP_REVIEWS) sec.rows.push({ key: k, label: l, unit: u || 'n', better: 'up', kind: u === 's' ? 'rate' : 'count', asOf: gs.starsAsOf, weeks: RW, last30w: r30, w: RW.map((w) => f(rIn(w))), last30: f(rIn(r30)) });
      { const u = unrepliedNow(rv);   /* the whole backlog (5 Dec): the home card's "Google reviews waiting for a reply" reads this row */
        if (u) { const UW = weeksEnding(u.asOf); sec.rows.push({ key: 'rUnreplied', label: 'Google reviews not replied to (all time)', unit: 'n', better: 'down', kind: 'level', asOf: u.asOf, weeks: UW,
          w: UW.map((w, i) => (i === UW.length - 1 ? u.n : null)), last30: null, sub: UW.map((w, i) => (i === UW.length - 1 ? `of ${u.of} reviews Google lists` : null)), soft: UW.map(() => false),
          note: u.full ? 'Every Google review Peak hasn’t replied to, read again each night: it drops as Peak replies.' : 'Replies to older reviews as of ' + dd(u.asOf) + ': every review is read again from the next nightly pull.' }); } }
      sec.total = { count: rv.length, stars: rv.length ? Math.round(100 * rv.reduce((s, r) => s + (r.stars || 0), 0) / rv.length) / 100 : null, replied: rv.filter((r) => r.replied).length };
    }
    if (!sec.rows.length) sec.unavailable = 'Google Business Profile has not been pulled yet';
    sections.push(sec);
    howCounted.push({ label: 'Google listing', note: 'Google Business Profile API, read nightly (tools/gbp-pull.mjs). Views, calls, website clicks and directions run about 3 days behind: Google finishes its counts late, so their "as of" day is earlier. Reviews are stored as stars, dates and replied yes/no, no names and no words. Not replied to (all time) = every review Google lists that has no reply from Peak, read again each night (only that day: earlier weeks are blank).' });
  }

  // ---- QR codes (QRCG by Bitly, read nightly by qr-pull.mjs)
  const qc = store('qr/codes'), qd = store('qr/daily');
  const qPull = pulls.qr || [...qd, ...qc].map((r) => r.fetched).filter(Boolean).sort().pop() || '';
  const qs = src('qr', qc.length && qPull ? dayBefore(qPull) : '', qPull);
  {
    const qFirst = qd.map((r) => r.date).sort()[0] || '', W = qs.ok ? weeksEnding(qs.asOf) : [], d30 = qs.ok ? { from: addDays(qs.asOf, -29), to: qs.asOf } : null;
    const sec = { id: 'qr-codes', title: 'QR codes', source: 'qr', asOf: qs.asOf, weeks: W, last30: d30, rows: [] };
    if (qs.ok) {
      const val = (w, f) => (w.from < qFirst ? null : f(qd.filter((r) => inR(r.date, w.from, w.to)), w));
      for (const [k, l, f, b] of qrMeasures(qc)) sec.rows.push({ key: k, label: l, unit: 'n', better: b ?? 'up', kind: 'count', w: W.map((w) => val(w, f)), last30: val(d30, f) });
      sec.total = { codes: qc.length, scans: qc.reduce((a, c) => a + (c.total || 0), 0), neverScanned: qc.filter((c) => !c.total).length, since: qFirst };
    } else sec.unavailable = 'the QR codes have not been pulled yet';
    sections.push(sec);
    howCounted.push({ label: 'QR codes', note: 'QRCG by Bitly, read nightly (tools/qr-pull.mjs): scans per code per day as QRCG counts them. Unique = QRCG\'s unique scans. Sponsor codes = codes in QRCG\'s Sponsors folder. New codes = codes made in the window.' });
  }

  // ---- Golden Ring 2027 ad (Meta, from 25 Nov 2026)
  const G = goldenRing && goldenRing.length ? goldenRing : null;
  const grFirst = G ? G.map((r) => r.date).sort()[0] : '', grLast = G ? min(G.map((r) => r.date).sort().pop(), yday) : '';
  const grs = src('goldenring', grLast, G ? grLast : '');
  {
    const W = grs.ok ? weeksEnding(grs.asOf) : [], d30 = grs.ok ? { from: addDays(grs.asOf, -29), to: grs.asOf } : null;
    const sec = { id: 'golden-ring-ad', title: 'Golden Ring 2027 ad (Meta, from 25 Nov)', source: 'goldenring', asOf: grs.asOf, weeks: W, last30: d30, rows: [] };
    if (grs.ok) {
      const at = (w) => (w.to < grFirst ? null : grWindow(G, w.from, w.to)), r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
      const row = (key, label, unit, better, kind, f) => sec.rows.push({ key, label, unit, better, kind, w: W.map((w) => { const x = at(w); return x ? r2(f(x)) : null; }), last30: (() => { const x = at(d30); return x ? r2(f(x)) : null; })() });
      row('grSpend', 'Spend', '$2', '', 'count', (x) => x.spend);
      row('grShown', 'Times shown', 'n', 'up', 'count', (x) => x.impressions);
      row('grClicks', 'Link clicks', 'n', 'up', 'count', (x) => x.linkClicks);
      row('grCpc', 'Cost per link click', '$2', 'down', 'rate', (x) => (x.linkClicks ? x.spend / x.linkClicks : null));
      row('grLoads', 'Registration page loaded', 'n', 'up', 'count', (x) => x.landingViews);
      row('grRegs', 'New registrations (pickleballtournaments.com)', 'n', 'up', 'count', (x) => x.regs);
      row('grPerReg', 'Spend per new registration (a floor)', '$2', 'down', 'rate', (x) => (x.regs > 0 ? x.spend / x.regs : null));
      { const r = sec.rows[sec.rows.length - 1], n = (w) => { const x = at(w); return x && x.regs != null ? x.regs + ' new registration' + (x.regs === 1 ? '' : 's') + ' in the window' : null; };
        r.note = 'Every new player counts, ad or not, so the ad\u2019s own cost per registration is this or more.'; r.sub = W.map(n); r.sub30 = n(d30); }
      const last = grWindow(G, grs.asOf, grs.asOf); sec.total = { players: last.players, base: 4 };
    } else sec.unavailable = 'the Golden Ring ad tracker has no data yet';
    sections.push(sec);
    howCounted.push({ label: 'Golden Ring 2027 ad', note: 'Meta\'s campaign day rows and the public registered-player count on pickleballtournaments.com (4 at launch, 25 Nov), read nightly (tools/golden-ring-ad.mjs). The site can\'t say who came from the ad, so "spend per new registration" divides by every new player in the window, ad or not. Some came without the ad, so the ad\'s own cost per registration is this figure or more: a floor, not proof. The count of new registrations is shown beside it.' });
  }

  // ---- Ads (9 Dec 2026, Tyler: "a simple report showing what we spent and what converted into sales"): ads-report.mjs. Not a section of rows:
  // its own object, drawn by the page as the Ads card and the printable monthly page.
  const adRows = store('meta/ads-campaign-daily'), adCamps = store('meta/campaigns');
  const ads = adRows.length ? buildAds({ today, rows: adRows, camps: adCamps, goldenRing: G, conv: adsConv, crAsOf: cr.asOf, metaAsOf: me.ok ? me.asOf : '' }) : null;
  if (!ads) notAvailable.push({ label: 'Ads report', why: 'Meta\u2019s campaign figures have not been pulled yet' });
  howCounted.push({ label: 'Ads report: spend', note: 'Spend, times shown and link clicks: Meta, per campaign per day, read nightly (tools/ads-campaign-pull.mjs, Peak\u2019s two ad accounts), summed by Monday-to-Sunday week and calendar month. Cost per click = spend / link clicks. The budget is $500 a week from the week of 7 Dec (Tyler, 9 Dec); a month\u2019s is $500 \u00f7 7 a day from 7 Dec to the last full day. Recent days can still be restated by Meta.' });
  howCounted.push({ label: 'Ads report: what joined', note: 'From CourtReserve for the same days (tools/impact.mjs --ads-windows): free-class first-timers (first-ever Learn to Play class that already happened), new accounts, new paid members (first-ever dues payment, or a prepaid annual) and what their first payment is worth a month (an annual counts as a twelfth; a part month can be lower). Said Facebook or Instagram = new accounts that named them under "How did you hear about us?".' });
  howCounted.push({ label: 'Ads report: what it does not prove', note: 'These are people who joined in the same week, NOT people the ads brought: CourtReserve can\u2019t say who came from an ad ("How did you hear about us?" is blank on about 95% of accounts), so the Facebook or Instagram count is a floor. Golden Ring registrations are the public player count on pickleballtournaments.com (4 at launch, 25 Nov): every new player counts, ad or not.' });
  // ---- Cancellations and costs (9 Dec 2026, Matthew: "Add those metrics to our peak numbers app"): Tyler's CourtReserve membership report
  const cancellations = buildLeavers(leavers, today);
  {
    const xs = src('crleavers', cancellations ? cancellations.lastCancel : '', cancellations ? cancellations.exported : '');
    xs.stale = false;
    if (cancellations) {
      howCounted.push({ label: 'Cancellations: who counts', note: 'Tyler\u2019s CourtReserve membership report of 9 Dec 2026, read by tools/cr-leavers-import.py with no names kept. A leaver is a paid monthly or annual plan cancelled for a real reason. Left out: staff housekeeping (admin changed, pre-purchased, test, complimentary, expired), plain "canceled by admin", "Auto Cancel", plan switches (upgrades, family plans), and Drop In, free, employee, corporate and sponsor plans. By the month the cancellation was entered.' });
      howCounted.push({ label: 'Cancellations: reasons and time', note: 'Reasons are what staff typed, grouped by keyword in one pass: every reason count is approximate. Pausing = travel, injury and busy together. Days on the plan = plan start to the cancellation; a member who switched plans starts a new count. The report has no current members per plan, so these are volumes, not churn rates. A dated export: it updates when a newer one is dropped in data/. Method: cancellation-reasons-2026-12-09.md.' });
    }
    else notAvailable.push({ label: 'Cancellations (who leaves and why)', why: 'no CourtReserve membership report in data/ yet' });
    howCounted.push({ label: 'Costs', note: 'The music licence is from the SESAC agreement Tyler sent on 9 Dec (music-licence-2026-12-09.md): $434 for 2026, due again on or before 1 Jan 2027 at $455.70 or more, renewal notice by about 2 Aug 2027.' });
  }

  for (const [k, s] of Object.entries(sources)) {
    if (k === 'crleavers') continue;
    if (k === 'crexport') {
      if (!s.ok) notAvailable.push({ label: 'Cancelled bookings', why: 'no CourtReserve Cancellations Report export yet: export it from CourtReserve and drop it in data/' });
      else if (s.asOf < addDays(yday, -EXPORT_OLD_DAYS)) notAvailable.push({ label: 'Cancelled bookings', why: `the last CourtReserve export was ${s.asOf}, so those numbers stop there; a newer export dropped in data/ brings them up to date` });
      continue;
    }
    if (!s.ok) notAvailable.push({ label: s.label, why: k === 'courtreserve' && seriesError ? 'the club numbers could not be counted this time' : 'not pulled yet, so its numbers show as not available' });
    else if (s.stale) notAvailable.push({ label: s.label, why: `its last good nightly pull was ${s.lastPull || s.asOf}, so its numbers stop on ${s.asOf}` });
  }
  howCounted.unshift({ label: 'The windows', note: 'Last 7 days = the 7 days to each source\'s "as of" day; the change is against the 7 days before. The trend is 12 such weeks, oldest on the left. Members, followers and regulars are a count on the last day, not a sum. A dash means that source has no data for that window, never zero. Colorado time.' });
  howCounted.push({ label: 'Sponsors', note: 'Counted live from the Sponsors & Expo desk: calls (with voicemails), companies emailed (once each, however many emails), texts, and companies toured, sent a proposal and signed (once each; removed companies left out). Automatic emails are not counted.' });
  return { v: 1, made: new Date().toISOString(), today, tz: 'America/Denver', sources, sections, ads, cancellations, costs: COSTS, notAvailable, howCounted };
}

/** refuses anything that looks like a person's details: an email address, a phone number, or a field that would carry a name or words */
const BAD_KEY = /name|email|phone|address|title|subject|text|review|contact|person|who|by$/i;
const OK_KEYS = new Set(['label', 'title']);   // a measure's or a section's own label, written here
export function personalCheck(o, path = '') {
  const bad = [];
  const walk = (v, p, k) => {
    if (k && BAD_KEY.test(k) && !OK_KEYS.has(k)) bad.push(p + ': field ' + k);
    if (typeof v === 'string') { if (/@|\b\d{3}[\s.)-]*\d{3}[\s.-]?\d{4}\b/.test(v)) bad.push(p + ': looks like an email or phone'); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, p + '[' + i + ']'));
    else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) walk(x, p + '.' + kk, kk);
  };
  walk(o, path); return bad;
}

// ---- the command line ------------------------------------------------------------------------------------------------------------------
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const DRY = argv.includes('--dry-run'), OUT = opt('--out');
  const today = denverDate(), pulls = lastPulls((existsSync(join(PULLS, 'pull.log')) ? readFileSync(join(PULLS, 'pull.log'), 'utf8') : '') + '\n' + (process.env.PEAK_PULL_TONIGHT || ''))   /* the nightly pull's own results (its log line comes after) */;
  let series = null, seriesError = '';
  const crDay = pulls.courtreserve ? addDays(pulls.courtreserve, -1) : addDays(today, -1);
  try { series = JSON.parse(execFileSync('node', [join(TOOLS, 'impact.mjs'), `--series-end=${crDay < addDays(today, -1) ? crDay : addDays(today, -1)}`, `--series-weeks=${WEEKS}`], { maxBuffer: 64 << 20, timeout: 600000 }).toString()); }
  catch (e) { seriesError = String(e.stderr || e.message).split('\n')[0].slice(0, 160); }
  let adsConv = null;   // what the club did in each Monday-Sunday week and month (impact.mjs --ads-windows), for the Ads report
  try { const W = adWindows(today); adsConv = JSON.parse(execFileSync('node', [join(TOOLS, 'impact.mjs'), '--ads-windows=' + [...W.weeks, ...W.months].map((w) => w.from + '..' + w.to).join(',')], { maxBuffer: 16 << 20, timeout: 600000 }).toString()); } catch (e) { console.error('numbers-export: club figures for the Ads report: ' + String(e.stderr || e.message).split('\n')[0].slice(0, 160)); }
  let leavers = null; try { leavers = readGz(join(STORE, 'courtreserve-export', 'leavers.json.gz')); } catch (e) { /* no report dropped in yet */ }
  const N = buildNumbers({ today, pulls, store: (sub) => { if (sub === 'meta/campaigns') { try { return readGz(join(STORE, 'meta', 'campaigns.json.gz')); } catch (e) { return []; } } return readStore(sub); }, goldenRing: readGoldenRing(), series, seriesError, cancels: readCancels(), adsConv, leavers });
  const bad = personalCheck(N); if (bad.length) { console.error('numbers-export: refused, personal details found: ' + bad.slice(0, 3).join('; ')); process.exit(1); }
  const payload = JSON.stringify(N);
  const said = `${N.sections.length} sections, ${N.sections.reduce((a, s) => a + s.rows.length, 0)} measures; as of: ` + Object.entries(N.sources).map(([k, s]) => `${k} ${s.ok ? s.asOf + (s.stale ? ' (stale)' : '') : 'not available'}`).join(', ');
  if (OUT) { writeFileSync(OUT, payload); console.log(`numbers-export: wrote ${OUT} (nothing sent): ${said}`); process.exit(0); }
  const laptop = '/c/Users/SURGEI~1/.ssh/sg.sh', vm = join(homedir(), 'jarvis', 'bin', 'sg.sh');
  const SG = process.env.JARVIS_SG ? process.env.JARVIS_SG.split(' ') : ['bash', existsSync(laptop) ? laptop : vm, 'trav'];
  const cmd = 'cd $HOME/www/traverseplatforms.com/public_html/peak-desk-28d38d/api && php desk.php numbersimport' + (DRY ? ' --dry-run' : '');
  let res;
  try { res = JSON.parse(execFileSync(SG[0], [...SG.slice(1), cmd], { input: payload, encoding: 'utf8', maxBuffer: 1 << 20, timeout: 300000 })); }
  catch (e) { console.error('numbers-export: the server did not take it: ' + String(e.stderr || e.message).split('\n')[0].slice(0, 200)); process.exit(1); }
  console.log(`numbers-export${DRY ? ' (dry run, nothing kept)' : ''}: the server took ${res.sections} sections, ${res.rows} measures (${res.bytes} bytes): ${said}`);
}
