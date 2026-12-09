#!/usr/bin/env node
/* Golf courses around Peak (9 Dec 2026). Nneka (expo account) asked Matthew for "all outdoor golf courses in the area" on the expo side;
 * Matthew: a tab of its own beside the Expo leads. This builds that list once; tools/load-golf.sh puts it on the desk.
 *
 *   node golf-courses.cjs [--out <file.json>] [--no-sites]
 *
 * 1. OpenStreetMap (Overpass API): every leisure=golf_course within radiusMi of Peak (golf-courses-notes.json: Chapel Hills Mall, 40 mi:
 *    the desk has no set radius for expo or sponsor prospecting, so the brief's 40). Miniature golf, driving ranges and indoor simulators
 *    are other OSM tags, so they never come in; a golf_course that is really a range, closed, or a second shape of the same course is left
 *    out or folded in by the notes file, each with its reason.
 * 2. Each course's OWN website (the notes may name it when OSM has none): the home page and one contact page, read politely (lib.cjs:
 *    robots.txt obeyed, one generic User-Agent, 3 s between requests to a site). Kept: the first phone, a general business email only
 *    (the desk's SG_ROLE_MAIL rule: info@, proshop@, events@ ...; anything that may be a person's is dropped), the street address, and
 *    whether the site itself says private / members only / open to the public. A site that refuses (403, bot check, robots) is noted, not
 *    worked around. Never Hunter, never a people search, never a person's name or email.
 * 3. Writes data/golf-courses-<date>.json (and a .csv to read): name, town, miles, address, phone, email, website, access (with what said
 *    so), a source line, the OSM id. Business facts only. OpenStreetMap data (c) OpenStreetMap contributors, ODbL 1.0. */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');

const ROOT = path.resolve(__dirname, '..', '..');
const NOTES = JSON.parse(fs.readFileSync(path.join(__dirname, 'golf-courses-notes.json'), 'utf8'));
const args = process.argv.slice(2);
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join(ROOT, 'data', `golf-courses-${L.today()}.json`);
const SITES = !args.includes('--no-sites');
const C = NOTES.centre, R_MI = NOTES.radiusMi;

const ROLE = /^(info|information|hello|contact|contactus|office|admin|sales|marketing|events?|golf|golfshop|proshop|pro\.shop|pro|shop|membership|members|tournaments?|outings?|groups?|reservations?|teetimes?|frontdesk|clubhouse|catering|banquets?|weddings?|general|mail|reception|booking|bookings|inquiry|inquiries|support|service|starter|golfoperations|operations|manager|gm)([._-][a-z0-9._-]+|\d+)?$/i;
const miles = (a, b) => { const r = (x) => x * Math.PI / 180, R = 3958.8; const d = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(d)); };
const fmtPhone = (s) => { const d = String(s).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : ''; };

async function overpass() {
  const q = `[out:json][timeout:90];nwr["leisure"="golf_course"](around:${Math.round(R_MI * 1609.344)},${C.lat},${C.lon});out center tags;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'user-agent': 'LocalSponsorWatch/1.0', accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error('Overpass answered HTTP ' + res.status);
  const j = await res.json(); return { at: j.osm3s?.timestamp_osm_base || '', els: j.elements || [] };
}

/* what a course's own pages say */
function readPage(html, base) {
  const out = { phones: [], emails: [], addr: '', access: '', accessWords: '', contact: '' };
  const text = L.stripTags(html);
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) { const p = fmtPhone(decodeURIComponent(m[1])); if (p) out.phones.push(p); }
  for (const m of text.matchAll(/(?:\+?1[\s.-]?)?\(?\b(719|303|720|970)\)?[\s.-]?(\d{3})[\s.-](\d{4})\b/g)) out.phones.push(fmtPhone(m[1] + m[2] + m[3]));
  const mails = new Set();
  for (const m of html.matchAll(/mailto:([^"'?\s>]+)/gi)) mails.add(decodeURIComponent(m[1]).trim().toLowerCase());
  for (const m of text.matchAll(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi)) mails.add(m[0].toLowerCase());
  out.emails = [...mails].filter((e) => ROLE.test(e.split('@')[0]) && !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !/sentry|wixpress|example\.|domain\.com/.test(e));
  const noPh = text.replace(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g, ' | ');   /* a phone's last digits are not a house number */
  const a = noPh.match(/\b\d{2,6}\s+[A-Z0-9][A-Za-z0-9.' ]{2,50}?(?:Road|Rd|Drive|Dr|Boulevard|Blvd|Avenue|Ave|Street|St|Way|Parkway|Pkwy|Place|Pl|Lane|Ln|Court|Ct|Circle|Cir|Trail|Highway|Hwy|Loop|Terrace)\.?,?\s+(?:[A-Z][a-z]+\.?\s?){1,3},?\s+(?:CO|Colorado)\.?,?\s+8\d{4}\b/);
  if (a) out.addr = a[0].replace(/\s+/g, ' ').trim();
  const w = text.match(/[^.]{0,60}\b(private (?:golf )?(?:club|country club|course)|private,? member[- ]owned|member[- ]owned|members[- ]only|membership is by invitation|by invitation only|invitation[- ]only|open to the public|public golf course|public course|championship public|daily[- ]fee|semi-private|municipal golf)\b[^.]{0,60}/i);
  if (w) { const k = w[1].toLowerCase(); out.access = /semi-private/.test(k) ? 'semi-private' : /municipal/.test(k) ? 'municipal' : /public|daily/.test(k) ? 'public' : 'private';
    if (/voted|named|rated|best|award|readers|winners/i.test(w[0])) { out.access = ''; out.accessWords = ''; }   /* an award line ("best ... in the public course category") is not the course saying what it is */ out.accessWords = w[0].trim().slice(0, 160); }
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    const t = L.stripTags(m[2]).toLowerCase(); if (!/contact|directions|location|about|find us/.test(t + ' ' + m[1].toLowerCase())) continue;
    try { const u = new URL(m[1], base); if (L.hostOf(u.href) === L.hostOf(base)) { out.contact = u.href; if (/contact/.test(t + m[1])) break; } } catch {}
  }
  return out;
}

async function readSite(site) {
  const r = { ok: false, why: '', pages: [], phones: [], emails: [], addr: '', access: '', accessWords: '' };
  const home = await L.politeGet(site); if (!home.ok) { r.why = home.why; return r; }
  r.ok = true; r.pages.push(home.url);
  const a = readPage(home.text, home.url); let b = null;
  if (a.contact && a.contact !== home.url) { const c = await L.politeGet(a.contact); if (c.ok) { r.pages.push(c.url); b = readPage(c.text, c.url); } }
  for (const x of [b, a].filter(Boolean)) { r.phones.push(...x.phones); r.emails.push(...x.emails); if (!r.addr) r.addr = x.addr; if (!r.access) { r.access = x.access; r.accessWords = x.accessWords; } }
  r.phones = [...new Set(r.phones.filter(Boolean))]; r.emails = [...new Set(r.emails)];
  return r;
}

(async () => {
  const { at, els } = await overpass();
  const byKey = {}; const left = [];
  for (const e of els) {
    const key = `${e.type}/${e.id}`, t = e.tags || {}, c = e.center || e, n = NOTES.notes[key] || {};
    const mi = miles([C.lat, C.lon], [c.lat, c.lon]);
    if (mi > R_MI) continue;
    if (t.indoor === 'yes' || /simulator|indoor/i.test(t.name || '')) { left.push({ key, name: t.name || '', why: 'indoor' }); continue; }
    if (n.exclude) { left.push({ key, name: t.name || '(no name)', why: n.exclude }); continue; }
    if (!t.name && !n.name) { left.push({ key, name: '(no name)', why: 'no name on OpenStreetMap and no note' }); continue; }
    byKey[key] = { key, name: n.name || t.name, lat: c.lat, lon: c.lon, miles: Math.round(mi * 10) / 10, site: n.site || t.website || t['contact:website'] || '',
      osmPhone: fmtPhone(t.phone || t['contact:phone'] || ''), addr: [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ') + (t['addr:city'] ? ', ' + t['addr:city'] + ', CO' : ''),
      access: n.access || '', accessSrc: n.accessSrc || '', operator: t.operator || '', osmAccess: t.access || '', merged: [], note: n };
  }
  for (const [key, n] of Object.entries(NOTES.notes)) if (n.merge && byKey[key]) { const to = byKey[n.merge]; if (to) { to.merged.push(byKey[key].name + ' (' + n.why + ')'); delete byKey[key]; } }
  const unknown = Object.keys(byKey).filter((k) => !(k in NOTES.notes));
  const list = Object.values(byKey);
  for (const x of NOTES.extra || []) list.push({ ...x, miles: Math.round(miles([C.lat, C.lon], [x.lat, x.lon]) * 10) / 10, osmPhone: '', merged: [], extra: true });
  list.sort((a, b) => a.miles - b.miles);
  for (const g of list) {
    if (g.extra) { g.phone = g.phone || ''; g.email = ''; g.srcLine = g.src; continue; }
    const S = SITES && g.site ? await readSite(g.site) : { ok: false, why: g.site ? 'not read (--no-sites)' : 'no website known' };
    g.siteRead = S.ok ? S.pages : [];
    if (g.note.noSiteContact && S.ok) { S.phones = []; S.emails = []; S.addr = ''; }   /* a page shared with another club: its contact details are not this course's */
    g.phone = (S.phones && S.phones[0]) || g.osmPhone || '';
    g.email = (S.emails && S.emails[0]) || '';
    if (S.addr) g.addr = S.addr;
    if (!g.access && S.access) { g.access = S.access; g.accessSrc = `its own website: "${S.accessWords}"`; }
    const bits = [`OpenStreetMap ${g.key} (leisure=golf_course, data as of ${at.slice(0, 10)}, (c) OpenStreetMap contributors, ODbL)`];
    if (S.ok) bits.push(`own website read ${L.today()}: ${S.pages.join(' + ')}` + (S.phones[0] ? ' (phone' + (S.emails[0] ? ', email' : '') + (S.addr ? ', address' : '') + ' from there)' : S.addr ? ' (address from there)' : ' (no phone or email found on it)'));
    else bits.push(g.site ? `own website ${g.site} not read: ${S.why}` : 'no website on OpenStreetMap');
    if (!S.phones?.[0] && g.osmPhone) bits.push('phone from OpenStreetMap');
    if (g.merged.length) bits.push('also covers: ' + g.merged.join('; '));
    if (g.note.note) bits.push(g.note.note);
    if (g.note.noSiteContact) bits.push(g.note.noSiteContact);
    g.srcLine = bits.join('; ');
  }
  const TOWNS = ['Colorado Springs', 'United States Air Force Academy', 'Fort Carson', 'Monument', 'Falcon', 'Peyton', 'Fountain', 'Woodland Park', 'Larkspur', 'Castle Rock', 'Castle Pines', 'Parker', 'Sedalia', 'Sedelia', 'Littleton', 'Elizabeth', 'Canon City', 'Cañon City'];
  const townOf = (a) => { const t = TOWNS.find((x) => new RegExp('\\b' + x + '\\b', 'i').test(a)); return t === 'Sedelia' ? 'Sedalia' : t || ''; };
  const courses = list.map((g) => ({ name: g.name, town: g.note?.town || townOf(g.addr || ''), miles: g.miles, addr: g.addr || '', phone: g.phone || '', email: g.email || '', site: g.site || '',
    access: g.access || '', accessSrc: g.accessSrc || '', operator: g.operator || '', src: g.srcLine, srcs: [...new Set([g.site, ...(g.siteRead || []), ...(g.srcs || [])].filter(Boolean))], osm: g.extra ? '' : g.key }));
  const out = { built: L.today(), centre: C, radiusMi: R_MI, osmAt: at, from: 'OpenStreetMap leisure=golf_course (Overpass API) within ' + R_MI + ' miles of Peak, then each course\'s own website; notes in tools/finders/golf-courses-notes.json',
    courses, left, unknown };
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  const csvq = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
  fs.writeFileSync(OUT.replace(/\.json$/, '.csv'), ['name,town,miles,access,access source,address,phone,email,website,source'].concat(courses.map((c) => [c.name, c.town, c.miles, c.access, c.accessSrc, c.addr, c.phone, c.email, c.site, c.src].map(csvq).join(','))).join('\n') + '\n');
  console.log(`${courses.length} courses within ${R_MI} mi (${left.length} left out${unknown.length ? ', ' + unknown.length + ' NEW on OSM with no note: ' + unknown.join(' ') : ''}) -> ${OUT}`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
