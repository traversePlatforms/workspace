// Peak Pickleball: the measures the Sunday report (peak-weekly.mjs) and the Peak numbers app (numbers-export.mjs) both count, so the two
// never disagree (5 Dec 2026). The club measures are impact.mjs's (week mode and series mode); these are the ones computed from the store
// beside it: the Google listing, the QR codes and the Golden Ring 2027 ad. READ ONLY: the local store the nightly pull keeps, no network.
import fs from 'node:fs';
import path from 'node:path';
import { STORE, readGz } from './pull-lib.mjs';

export const inR = (d, a, b) => d >= a && d <= b;
export const avgStars = (xs) => (xs.length ? Math.round(100 * xs.reduce((s, r) => s + (r.stars || 0), 0) / xs.length) / 100 : null);

// The club sections of the report, in its order: [title, impact.mjs measure keys, the source they come from]
export const clubSections = () => [
  ['Members and dues', ['payingDues', 'listActive', 'listSuspended', 'newMembers', 'lapsed', 'duesCollected', 'ret30', 'ret60', 'ret90', 'starterUpgrade90', 'winBack90'], 'courtreserve'],
  ['New players and the free class', ['freeFirstTimers', 'freeAttendance', 'freeJoined7d', 'newAccounts', 'regulars', 'regJoin30', 'regJoin60'], 'courtreserve'],
  ['Courts and play', ['checkins', 'players', 'util', 'util3to5', 'util5to8', 'openPlayFill', 'openPlayFull', 'eventRegs', 'eventCancels', 'cancelRate', 'waitlist'], 'courtreserve'],
  ['Billing', ['duesLate', 'duesLateMedianDays', 'duesUnpaid', 'duesSuspended', 'duesRecovered', 'birthdayIndex', 'birthdayGearIndex'], 'courtreserve'],
  ['Facebook, Instagram and ads', ['fbFollowers', 'fbFollowChange', 'fbPosts', 'fbReach', 'fbEngagement', 'igFollowers', 'igFollowChange', 'igPosts', 'igReach', 'igEngaged', 'adSpend', 'adLinkClicks', 'adLeads', 'adCpc', 'adCpl'], 'meta'],
  ['Member emails (Patch)', ['patchSent', 'patchBlasts', 'patchAutomations', 'openRate', 'clickRate', 'unsubRate'], 'patch'],
];

// Google Business Profile, per day (store/gbp/daily): [key, label, value of one day]
export const GBP_DAILY = [
  ['gViews', 'Profile views (Search and Maps)', (r) => r.views || 0],
  ['gSearch', 'Views from Google Search', (r) => (r.views_mobile_search || 0) + (r.views_desktop_search || 0)],
  ['gMaps', 'Views from Google Maps', (r) => (r.views_mobile_maps || 0) + (r.views_desktop_maps || 0)],
  ['gCalls', 'Calls from the profile', (r) => r.calls || 0],
  ['gWeb', 'Website clicks from the profile', (r) => r.website_clicks || 0],
  ['gDir', 'Direction requests', (r) => r.directions || 0],
];
// Google reviews (store/gbp/reviews: id, date, stars, replied; no names, no text): [key, label, value of the reviews left in a window, unit]
export const GBP_REVIEWS = [
  ['rNew', 'New Google reviews', (xs) => xs.length],
  ['rStars', 'Average stars of new reviews', avgStars, 's'],
  ['rReplied', 'New reviews Peak replied to', (xs) => xs.filter((r) => r.replied).length],
];

// Google reviews Peak has not replied to, all time (5 Dec 2026, Matthew: the home card's "reviews to reply to" is the whole backlog, not this
// week's). gbp-pull.mjs reads every review each night, so a row's `fetched` is the last night Google listed it; the count reads the reviews of
// the last full read (90% or more of the store; a review Google no longer lists drops out). Before a full read it reads every stored review,
// as of the oldest read among them. A level on that day: it drops as Peak replies, after the next nightly pull.
export function unrepliedNow(rv) {
  if (!rv.length) return null;
  const last = rv.map((r) => r.fetched || '').sort().pop(), fresh = rv.filter((r) => r.fetched === last);
  const full = fresh.length >= 0.9 * rv.length, xs = full ? fresh : rv;
  return { n: xs.filter((r) => !r.replied).length, of: xs.length, asOf: full ? last : rv.map((r) => r.fetched || '').sort()[0], full };
}

// QR codes (QRCG by Bitly, store/qr): [key, label, value of the daily rows in a window (and the window), better]
export const qSum = (xs, k = 'total') => xs.reduce((a, r) => a + (r[k] || 0), 0);
export function qrMeasures(qc) {
  const qById = Object.fromEntries(qc.map((c) => [c.id, c]));
  return [
    ['qScans', 'QR code scans', (xs) => qSum(xs)],
    ['qUnique', 'Unique QR scans', (xs) => qSum(xs, 'unique')],
    ['qCodes', 'Codes scanned at least once', (xs) => new Set(xs.map((r) => r.id)).size],
    ['qSponsor', 'Scans of sponsor codes', (xs) => qSum(xs.filter((r) => (qById[r.id] || {}).folder === 'Sponsors'))],
    ['qNew', 'New codes made', (xs, w) => qc.filter((c) => inR(c.created, w.from, w.to)).length, ''],
  ];
}

// Golden Ring 2027 Meta ad (store/goldenring/daily.json from golden-ring-ad.mjs): day rows of spend, impressions, link clicks, landing
// views and the public registered-player count (4 at launch, 25 Nov 2026)
export const GR_BASE_PLAYERS = 4;
export function readGoldenRing() { try { return JSON.parse(fs.readFileSync(path.join(STORE, 'goldenring', 'daily.json'), 'utf8')); } catch (e) { return null; } }
export function grWindow(G, from, to) {   // one window's sums; registrations = players at its end less players before it began (4 before launch)
  const n = (v) => Number(v || 0), sum = (xs, k) => xs.reduce((a, r) => a + n(r[k]), 0);
  const wk = G.filter((r) => r.date >= from && r.date <= to), upTo = G.filter((r) => r.date <= to);
  const pl = upTo.filter((r) => r.players != null), last = pl[pl.length - 1], before = [...pl].reverse().find((r) => r.date < from);
  return { spend: sum(wk, 'spend'), impressions: sum(wk, 'impressions'), linkClicks: sum(wk, 'linkClicks'), landingViews: sum(wk, 'landingViews'),
    players: last ? last.players : null, regs: last ? last.players - (before ? before.players : GR_BASE_PLAYERS) : null };
}

// Cancelled bookings (5 Dec 2026, Matthew: "add the court reserve data we just pulled into the numbers that are on the peak app numbers").
// From CourtReserve's Cancellations Report, exported by hand and kept as a dated snapshot by cr-cancels-import.py (store/courtreserve-export/
// cancellations.json.gz; per row only: c = cancelled at, s = booking start, both Colorado local "YYYY-MM-DDTHH:MM"; m = 1 a member booking,
// 0 one of Peak's own sessions; low = 1 cancelled for low turnout; reg = 1 people were registered). The API can't give this: no reason and,
// for events, no cancel time (see cr-cancels-import.py). Counted by the week the cancel was made. A cancel made after the booking's start
// is left out of the "within 24 hours" counts (schedule tidying, not a late cancel).
export function readCancels() { try { return readGz(path.join(STORE, 'courtreserve-export', 'cancellations.json.gz')); } catch (e) { return null; } }
export const leadHours = (r) => (Date.parse(r.s + ':00Z') - Date.parse(r.c + ':00Z')) / 36e5;
/** one window's counts: [from, to] Colorado days, the cancels made in it */
export function cancelWindow(rows, from, to) {
  const X = rows.filter((r) => inR(r.c.slice(0, 10), from, to)), M = X.filter((r) => r.m), P = X.filter((r) => !r.m);
  const in24 = (r) => { const h = leadHours(r); return h >= 0 && h < 24; }, after = (r) => leadHours(r) < 0;
  return { member: M.length, member24: M.filter(in24).length, memberAfter: M.filter(after).length,
    peak: P.length, peakLow: P.filter((r) => r.low).length, peak24reg: P.filter((r) => r.reg && in24(r)).length, peakAfterReg: P.filter((r) => r.reg && after(r)).length };
}
// [key, label, better, value of a window's counts]
export const CANCEL_MEASURES = [
  ['cxMember', 'Member bookings cancelled', 'down', (x) => x.member],
  ['cxMember24', 'Member bookings cancelled within 24 hours of start', 'down', (x) => x.member24],
  ['cxPeakLow', 'Peak sessions cancelled for low turnout', 'down', (x) => x.peakLow],
  ['cxPeak24', 'Peak sessions cancelled within 24 hours with people registered', 'down', (x) => x.peak24reg],
];
