// Peak Pickleball: the Ads report in Peak numbers (9 Dec 2026, Tyler, GM: "a simple report showing what we spent and what converted into sales
// so I can justify the expense at our monthly cash flow meetings"; $500 a week of Meta ads approved 9 Dec). Pure functions: what the nightly
// store holds goes in, a small aggregate comes out (numbers-export.mjs sends it with the rest of Peak numbers). READ ONLY, no network.
//
// Spend, impressions, link clicks: Meta, per campaign per day (ads-campaign-pull.mjs). What happened at the club in the same Monday-Sunday week
// or calendar month: CourtReserve (impact.mjs --ads-windows). NOTHING here says an ad caused a sale: CourtReserve cannot say who came from an
// ad ("How did you hear about us?" is blank on about 95% of accounts), so club figures are "joined in the same week", beside the spend, and the
// few people who did say Facebook or Instagram are counted apart as the floor. The Golden Ring tournament's registrations are the public
// player count on pickleballtournaments.com (golden-ring-ad.mjs): every new player counts, ad or not.
import { addDays } from './pull-lib.mjs';
import { grWindow } from './weekly-measures.mjs';

export const WEEKLY_BUDGET = 500, BUDGET_FROM = '2026-12-07';   // Tyler approved $500 a week on 9 Dec; the week of Monday 7 Dec is the first
export const AD_WEEKS = 12, AD_MONTHS = 6;
const GOLDEN_RING = '120252464355050751', GR_LAUNCH = '2026-11-25';
const r2 = (v) => Math.round(v * 100) / 100;
const dow = (d) => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;   // 0 = Monday
export const mondayOf = (d) => addDays(d, -dow(d));
const monthEnd = (ym) => { const d = new Date(ym + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
const addMonths = (ym, n) => { const d = new Date(ym + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

/** the windows the report covers: the last 12 Monday-Sunday weeks (this week last) and the last 6 calendar months (this month last) */
export function adWindows(today) {
  const mon = mondayOf(today), weeks = [], months = [];
  for (let i = AD_WEEKS - 1; i >= 0; i--) { const from = addDays(mon, -7 * i); weeks.push({ from, to: addDays(from, 6) }); }
  for (let i = AD_MONTHS - 1; i >= 0; i--) { const ym = addMonths(today.slice(0, 7), -i); months.push({ from: ym + '-01', to: monthEnd(ym) }); }
  return { weeks, months };
}

/** a campaign's name as the report prints it: no dates in brackets, no long page addresses, no "built" notes */
export function cleanLabel(n) {
  let s = String(n || '').replace(/^\[[^\]]*\]\s*/, '').replace(/\s*\((?:built|made)[^)]*\)/i, '').replace(/\s+-\s+Copy$/i, ' (copy)').trim();
  const u = s.match(/^Promoting\s+(https?:\/\/\S+)/i);
  if (u) { try { const x = new URL(u[1]); s = /courtreserve/i.test(x.hostname) ? 'Promoting a CourtReserve event page' : 'Promoting ' + x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname : ''); } catch { s = 'Promoting a web page'; } }
  return s.slice(0, 80);
}

/**
 * @param {object} a  today (Colorado date), rows (store meta/ads-campaign-daily), camps (store meta/campaigns.json.gz: status), goldenRing (rows or null),
 *   conv (impact.mjs --ads-windows output {windows:[{from,to,...}], dataDay} or null), crAsOf (CourtReserve's last complete day), metaAsOf (Meta's)
 */
export function buildAds({ today, rows = [], camps = [], goldenRing = null, conv = null, crAsOf = '', metaAsOf = '' }) {
  const yday = addDays(today, -1), asOf = metaAsOf || yday, W = adWindows(today);
  const first = rows.map((r) => r.date).sort()[0] || '';
  const status = new Map(camps.map((c) => [c.id, c.status]));
  const convOf = new Map(((conv && conv.windows) || []).map((w) => [w.from + '..' + w.to, w]));
  const labels = new Map(); for (const r of rows) labels.set(r.campaign, cleanLabel(r.campaignName));
  const total = (xs, k) => xs.reduce((s, r) => s + (r[k] || 0), 0);
  const win = (w, weekly) => {
    const xs = rows.filter((r) => r.date >= w.from && r.date <= w.to), known = !!first && w.to >= first;
    const partial = w.to > asOf;
    const by = new Map(); for (const r of xs) (by.get(r.campaign) || by.set(r.campaign, []).get(r.campaign)).push(r);
    const camp = [...by.entries()].map(([id, ys]) => { const sp = r2(total(ys, 'spend')), lc = total(ys, 'linkClicks'); return { id, label: labels.get(id), spend: sp, impressions: total(ys, 'impressions'), linkClicks: lc, landingViews: total(ys, 'landingViews'), cpc: lc ? r2(sp / lc) : null, live: status.get(id) === 'ACTIVE' }; })
      .filter((c) => c.spend > 0 || c.impressions > 0).sort((a, b) => b.spend - a.spend);
    const spend = r2(total(xs, 'spend')), clicks = total(xs, 'linkClicks');
    const o = { from: w.from, to: w.to, partial, known, spend: known ? spend : null, impressions: known ? total(xs, 'impressions') : null, linkClicks: known ? clicks : null, cpc: known && clicks ? r2(spend / clicks) : null, campaigns: camp };
    // the budget: $500 a week from the week of 7 Dec; a month's is a week's, a day at a time, for the days from 7 Dec to the day the data ends
    if (weekly) o.budget = w.from >= BUDGET_FROM ? WEEKLY_BUDGET : null;
    else { const a = w.from > BUDGET_FROM ? w.from : BUDGET_FROM, b = w.to < asOf ? w.to : asOf, d = (Date.parse(b) - Date.parse(a)) / 864e5 + 1; o.budget = d > 0 ? Math.round((WEEKLY_BUDGET / 7) * d) : null; o.budgetDays = d > 0 ? d : null; }
    const c = convOf.get(w.from + '..' + w.to), crDone = crAsOf && w.to <= crAsOf;
    o.club = c ? { final: !!crDone, freeFirstTimers: c.freeFirstTimers, newAccounts: c.newAccounts, newMembers: c.newMembers, newMonthlyDues: c.newMonthlyDues, annualNew: c.annualNew, saidSocial: c.saidSocial, answered: c.answered } : null;
    if (goldenRing && goldenRing.length && w.to >= GR_LAUNCH) { const g = grWindow(goldenRing, w.from, w.to); o.grRegs = g.regs; o.grPlayers = g.players; } else { o.grRegs = null; }
    o.grSpend = r2(total(xs.filter((r) => r.campaign === GOLDEN_RING), 'spend'));
    return o;
  };
  const weeks = W.weeks.map((w) => win(w, true)), months = W.months.map((w) => win(w, false));
  const all = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const campaigns = [...new Set(rows.map((r) => r.campaign))].map((id) => { const xs = all.filter((r) => r.campaign === id && (r.spend > 0 || r.impressions > 0)); return { id, label: labels.get(id), status: status.get(id) || null, firstDay: xs.length ? xs[0].date : null, lastDay: xs.length ? xs[xs.length - 1].date : null, spend: r2(total(xs, 'spend')) }; })
    .filter((c) => c.firstDay).sort((a, b) => b.firstDay.localeCompare(a.firstDay));
  return { v: 1, asOf, clubAsOf: crAsOf || '', firstDay: first, weeklyBudget: WEEKLY_BUDGET, budgetFrom: BUDGET_FROM, weeks, months, campaigns, goldenRingLaunch: GR_LAUNCH };
}
