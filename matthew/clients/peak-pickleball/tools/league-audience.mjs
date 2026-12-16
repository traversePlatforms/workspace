// Peak Pickleball: the "Likely league players" audience (16 Dec 2026, Matthew: "yes build the league players audience and show me the count").
// For Honcho Pickleball's Spring '27 league promo emails (Cammie, 4 Jan to 1 Feb 2027). Reads ONLY what the nightly pull already keeps
// (data/pulls/store/courtreserve: event registrations, event check-ins, kiosk attendance, court reservations). No network, no names, no
// emails: it prints CourtReserve member ids per tier ("cr-<id>", the Outbox people ids) and the counts. The server applies the newsletter's
// own rules (marketing consent, never suppressed, one email per address) when the audience is used: cli.php audience-set reads this JSON.
//
//   node league-audience.mjs [--day=YYYY-MM-DD]          the JSON to stdout (ids and counts only)
//   node league-audience.mjs --counts                      the counts only
//
// The tiers (each person in the first that fits; the audience for tier X is everyone in X and above):
//   A  league player: a registration (not cancelled, not a guest) for a league event in the last 12 months, or a check-in typed
//      "League Play" in that time. A league event: category League Play, League or Guided League, or "league" in the event's name
//      (Peak Premier, Challenger, the ladder leagues, Ascent, HONCHO League, mixed-partner leagues...). Registrations for league events
//      dated up to two months ahead count too (people already signed up for the next season).
//   B  competitive and active: active in the last 90 days AND, in the last 12 months, any of: a Tournament registration; a DUPR PLAY or
//      DUPR ELITE registration; an event whose name sets a minimum rating of 3.0 or more ("3.0 to 4.35", "DUPR 3.0-3.49"); or 12 or more
//      open-play-type registrations or check-ins in the last 90 days (about once a week: Open, Social, Guided Open, Senior, Women's,
//      Veteran's, Early Play).
//   C  active in the last 90 days at all: a check-in, kiosk attendance, an event registration dated in that window (up to today), or a court
//      reservation as a player.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { STORE, denverDate, addDays } from './pull-lib.mjs';

export const LEAGUE_CAT = /^(league play|league|guided league)$/i;
export const LEAGUE_NAME = /league/i;
export const OPEN_CAT = /^(open play|social play|guided open play|senior play|women's play|veteran's play|early play)$/i;
export const DUPR_CAT = /^dupr (play|elite)$/i;
export const TOURN_CAT = /^tournament$/i;
export const FREQ_OPEN = 12;
/** the lowest rating an event's name sets, or null: "3.0 to 4.35", "3.00 to 4.00", "DUPR 2.5-2.99"; "N/R to 3.20" sets none */
export function minRating(name) {
  const m = /(\d\.\d{1,2})\s*(?:to|-|–)\s*\d\.\d{1,2}/i.exec(String(name || ''));
  return m ? parseFloat(m[1]) : null;
}
const t = (s) => String(s || '').trim();

/** rows -> tiers. Pure (tested with made-up rows). regs: eventreg-active rows; checkins; attendance; reservations (PlayerIds) */
export function tiers({ regs = [], checkins = [], attendance = [], reservations = [] }, day) {
  const y1 = addDays(day, -365), d90 = addDays(day, -90), ahead = addDays(day, 62);
  const S = new Map(); const get = (id) => { const k = 'cr-' + id; if (!S.has(k)) S.set(k, { league: 0, tourn: 0, dupr: 0, rated: 0, open90: 0, last: '' }); return S.get(k); };
  const seen = (s, d) => { if (d > s.last && d <= day) s.last = d; };
  for (const r of regs) {
    if (!r.OrganizationMemberId || r.IsGuest || r.CancelledOnUtc || r.IsEventCancelled) continue;
    const d = t(r.StartTime).slice(0, 10); if (d < y1 || d > ahead) continue;
    const cat = t(r.EventCategoryName), name = t(r.EventName), s = get(r.OrganizationMemberId);
    if (LEAGUE_CAT.test(cat) || LEAGUE_NAME.test(name)) s.league++;
    if (d > day) continue;   /* ahead: only the league signal */
    if (TOURN_CAT.test(cat) || t(r.TournamentName)) s.tourn++;
    if (DUPR_CAT.test(cat)) s.dupr++;
    const mr = minRating(name); if (mr !== null && mr >= 3.0) s.rated++;
    if (d >= d90) { seen(s, d); if (OPEN_CAT.test(cat)) s.open90++; }
  }
  for (const c of checkins) {
    if (!c.OrganizationMemberId || c.IsGuest === true || /^yes$/i.test(t(c.IsGuest))) continue;
    const d = t(c.CheckinDateTime).slice(0, 10); if (d < y1 || d > day) continue; const s = get(c.OrganizationMemberId);
    if (/league/i.test(t(c.Type))) s.league++;
    if (d >= d90) seen(s, d);   /* open-play check-ins are already counted from the registrations */
  }
  for (const a of attendance) { if (!a.OrganizationMemberId) continue; const d = t(a.DateTime).slice(0, 10); if (d >= d90 && d <= day) seen(get(a.OrganizationMemberId), d); }
  for (const r of reservations) { if (r.CancelledOn) continue; const d = t(r.StartTime).slice(0, 10); if (d < d90 || d > day) continue; for (const id of [].concat(r.PlayerIds || [])) if (id) seen(get(id), d); }
  const out = { A: [], B: [], C: [] }, why = { tourn: 0, dupr: 0, rated: 0, open: 0 };
  for (const [id, s] of S) {
    const active = s.last >= d90;
    if (s.league > 0) out.A.push(id);
    else if (active && (s.tourn || s.dupr || s.rated || s.open90 >= FREQ_OPEN)) { out.B.push(id); if (s.tourn) why.tourn++; if (s.dupr) why.dupr++; if (s.rated) why.rated++; if (s.open90 >= FREQ_OPEN) why.open++; }
    else if (active) out.C.push(id);
  }
  for (const k of Object.keys(out)) out[k].sort();
  return { tiers: out, bWhy: why, window: { year: y1, d90, day, ahead } };
}

function readSeries(name, fromMonth, toMonth) {
  const dir = join(STORE, 'courtreserve', name); if (!existsSync(dir)) return [];
  const rows = [];
  for (const f of readdirSync(dir).sort()) { const m = f.slice(0, 7); if (m < fromMonth || m > toMonth) continue; rows.push(...JSON.parse(gunzipSync(readFileSync(join(dir, f))))); }
  return rows;
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const day = (process.argv.find((a) => a.startsWith('--day=')) || '').slice(6) || denverDate();
  const fm = addDays(day, -366).slice(0, 7), tm = addDays(day, 62).slice(0, 7);
  const src = { regs: readSeries('eventreg-active', fm, tm), checkins: readSeries('checkins', fm, tm), attendance: readSeries('attendance', fm, tm), reservations: readSeries('reservations-active', fm, tm) };
  const r = tiers(src, day);
  const counts = { A: r.tiers.A.length, B: r.tiers.B.length, C: r.tiers.C.length };
  const doc = { audience: 'league', name: 'Likely league players', day, at: Math.floor(Date.now() / 1000), window: r.window, counts, bWhy: r.bWhy,
    rows: { regs: src.regs.length, checkins: src.checkins.length, attendance: src.attendance.length, reservations: src.reservations.length },
    defs: {
      A: 'League players: registered for a league event (League Play, League, Guided League, or "league" in the name) or checked in to League Play in the last 12 months, or already registered for one in the next two months.',
      B: 'Competitive and active: came in within the last 90 days, and in the last 12 months played a Tournament, DUPR Play or DUPR Elite, or an event rated 3.0 and up; or played ' + FREQ_OPEN + '+ open-play-type sessions in the last 90 days.',
      C: 'Everyone else who came in within the last 90 days (check-in, kiosk, event, or court booking).',
    },
    tiers: r.tiers };
  if (process.argv.includes('--counts')) { const { tiers: _t, ...rest } = doc; console.log(JSON.stringify(rest, null, 1)); }
  else process.stdout.write(JSON.stringify(doc));
}
