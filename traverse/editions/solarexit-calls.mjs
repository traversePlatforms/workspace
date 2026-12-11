/* The solarexit call list's files (2026-12-11, Matthew: the call center works our scored solar homes inside the app, every call logged on the
   house). Makes the two files the edition's API reads (editions/solarexit/calls-api.php) and puts them on the server. Re-runnable: each run
   replaces a file whole; the calls logged in the app (calllist/calls.log) are never touched, so every call and every "Do not call" stays.
   Prints counts only, never a name, an address or a number.

     node traverse/editions/solarexit-calls.mjs homes [--csv <scored.csv>]
         the scored homes (default traverse/business/solarexit-poc/out/solar-homes-scored-5000.csv, its Door Id column), each checked against
         the BUILT edition's door files (editions/dist/traverse-solarexit-data/rounds: build-editions.cjs solarexit first) for its town and
         neighbourhood -> editions/dist/traverse-solarexit-private/calllist/homes.json
     node traverse/editions/solarexit-calls.mjs phones <results.csv>
         the phone lookup's results (Tracerfy, or any CSV): each row matched to a home by street address + ZIP (then address + city), every
         phone column taken, with its type and Do Not Call / litigator flags when the file has them -> calllist/phones.json beside homes.json.
         Rows that match no home are counted and left out. A number flagged Do Not Call is kept as a flag only: the app never shows it.
     node traverse/editions/solarexit-calls.mjs upload [homes|phones|both]
         puts the file(s) in traverse-solarexit-private/calllist/ on the server (a dated copy of what was there first), md5 checked, mode 600
   --dir <folder> writes and reads the two files there instead of editions/dist/traverse-solarexit-private/calllist (the tests). */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const ROUNDS = path.join(HERE, 'dist', 'traverse-solarexit-data', 'rounds');
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const DIR = opt('--dir') ? path.resolve(opt('--dir')) : path.join(HERE, 'dist', 'traverse-solarexit-private', 'calllist');
const cmd = argv[0];

/* ---- CSV ---- */
export function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() || []).map((h) => h.trim());
  return { head, rows: rows.filter((r) => r.some((x) => String(x).trim() !== '')) };
}

/* ---- addresses ---- */
const WORD = { STREET: 'ST', STR: 'ST', AVENUE: 'AVE', AV: 'AVE', DRIVE: 'DR', ROAD: 'RD', COURT: 'CT', CIRCLE: 'CIR', LANE: 'LN', PLACE: 'PL', BOULEVARD: 'BLVD',
  PARKWAY: 'PKWY', TRAIL: 'TRL', TERRACE: 'TER', POINT: 'PT', HEIGHTS: 'HTS', HIGHWAY: 'HWY', SQUARE: 'SQ', LOOP: 'LOOP', GROVE: 'GRV', CROSSING: 'XING', VIEW: 'VW',
  NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE', SOUTHWEST: 'SW', MOUNT: 'MT', SAINT: 'ST' };
export function normAddr(a) {
  let s = String(a || '').toUpperCase().replace(/[.,]/g, ' ');
  s = s.replace(/\s(#|APT|UNIT|STE|SUITE|BLDG|LOT)\b.*$/, '').replace(/#.*$/, '');
  return s.replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => WORD[w] || w).join(' ');
}
const zip5 = (z) => { const d = String(z || '').replace(/\D/g, ''); return d.length >= 5 ? d.slice(0, 5) : ''; };
const city = (c) => String(c || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
export function phone10(v) { let d = String(v || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '1') d = d.slice(1); return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : ''; }
const yes = (v) => /^(y|yes|true|1|x|dnc|on|listed|registered|do not call|on list|federal|state|litigator)$/i.test(String(v || '').trim());

/* ---- which columns are which, from the heading row (the lookup's layout is not known until it arrives) ---- */
const norm = (h) => String(h).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const numOf = (h) => (norm(h).match(/\d+/) || [''])[0];
export function columns(head) {
  const H = head.map(norm), idx = (re, not) => H.map((h, i) => (re.test(h) && !(not && not.test(h)) ? i : -1)).filter((i) => i >= 0);
  const notMail = /mail|email|owner mailing|billing/;
  const addrAll = idx(/\b(address|street|addr)\b|address1|street address/, /mail|email|city|state|zip|2$|line 2/);
  const addr = addrAll.find((i) => /property|input|site|situs/.test(H[i])) ?? addrAll[0];
  const zipAll = idx(/\b(zip|zipcode|postal|zip code)\b|^zip/, notMail); const zip = zipAll.find((i) => /property|input|site/.test(H[i])) ?? zipAll[0];
  const cityAll = idx(/\bcity\b/, notMail); const cty = cityAll.find((i) => /property|input|site/.test(H[i])) ?? cityAll[0];
  const phones = idx(/\b(phone|mobile|cell|wireless|landline|telephone|tel)\b|phone\d|mobile\d|landline\d|cell\d/, /type|dnc|do not call|status|carrier|score|confidence|date|email|litigator|valid|line|connected|count|source/);
  const typeCols = idx(/type|line type|kind/); const dncCols = idx(/dnc|do not call|litigator/);
  /* a phone column's type and flag columns: the same number in the heading ("Phone 2" and "Phone 2 Type"), else the one with no number */
  const sib = (list, i) => { const n = numOf(head[i]); return list.find((j) => numOf(head[j]) === n && j !== i) ?? (n ? undefined : list.find((j) => !numOf(head[j]))); };
  const rowDnc = dncCols.filter((j) => !numOf(head[j]) && !phones.some((i) => sib(dncCols, i) === j));
  return {
    addr, zip, city: cty,
    phones: phones.map((i) => ({ i, type: sib(typeCols, i), dnc: sib(dncCols, i), hint: /mobile|cell|wireless/.test(H[i]) ? 'mobile' : /landline/.test(H[i]) ? 'landline' : '' })),
    rowDnc
  };
}
function typeWord(v, hint) {
  const s = String(v || '').toLowerCase();
  if (/mobile|cell|wireless/.test(s)) return 'mobile';
  if (/land|fixed|residential|wired/.test(s)) return 'landline';
  if (/voip/.test(s)) return 'VoIP';
  return hint || (s ? s.slice(0, 20) : '');
}

/* ---- homes ---- */
function homes() {
  const csvPath = path.resolve(opt('--csv') || path.join(REPO, 'traverse/business/solarexit-poc/out/solar-homes-scored-5000.csv'));
  const { head, rows } = parseCSV(fs.readFileSync(csvPath, 'utf8'));
  const col = (n) => { const i = head.indexOf(n); if (i < 0) throw new Error('the scored list has no "' + n + '" column'); return i; };
  const C = Object.fromEntries(['Rank', 'Score', 'Why', 'First Name', 'Last Name', 'Property Address', 'City', 'Zip', 'Solar Permit Month', 'Last Sale Month', 'Installer', 'Town',
    'Owner Lives Here', 'Home Kind', 'Door Id'].map((n) => [n, col(n)]));
  if (!fs.existsSync(path.join(ROUNDS, 'index.json'))) throw new Error('no built edition data: run node traverse/editions/build-editions.cjs solarexit first');
  const idx = JSON.parse(fs.readFileSync(path.join(ROUNDS, 'index.json'), 'utf8'));
  const where = new Map(), label = {};
  for (const r of idx.regions) {
    label[r.key] = r.label;
    for (const a of JSON.parse(fs.readFileSync(path.join(ROUNDS, r.key + '.json'), 'utf8')).areas) for (const d of a.doors) where.set(d.id, [r.key, a.name]);
  }
  const out = [], missing = [], townDiff = []; const seen = new Set();
  for (const r of rows) {
    const id = r[C['Door Id']], w = where.get(id);
    if (!id || seen.has(id)) continue; seen.add(id);
    if (!w) { missing.push(r[C.Town]); continue; }
    if (w[0] !== r[C.Town]) townDiff.push(r[C.Town]);
    out.push({ id, r: w[0], a: w[1], tl: label[w[0]] || w[0], rank: +r[C.Rank], score: +r[C.Score], why: r[C.Why], fn: r[C['First Name']], ln: r[C['Last Name']],
      addr: r[C['Property Address']], city: r[C.City], zip: r[C.Zip], pm: r[C['Solar Permit Month']], sm: r[C['Last Sale Month']], inst: r[C.Installer],
      occ: r[C['Owner Lives Here']], kind: r[C['Home Kind']] });
  }
  out.sort((a, b) => a.rank - b.rank);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, 'homes.json'), JSON.stringify({ built: new Date().toISOString(), source: path.basename(csvPath), n: out.length, homes: out }));
  const towns = {}; for (const h of out) towns[h.tl] = (towns[h.tl] || 0) + 1;
  console.log('homes: ' + out.length + ' of ' + rows.length + ' rows on the call list (' + missing.length + ' with no door in the built edition' + (townDiff.length ? ', ' + townDiff.length + ' in another town than the list said' : '') + ')');
  console.log('  ' + Object.entries(towns).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
  console.log('  -> ' + path.relative(REPO, path.join(DIR, 'homes.json')));
  if (missing.length) process.exitCode = 2;
}

/* ---- phones ---- */
function phones() {
  const file = argv[1]; if (!file || file.startsWith('--')) throw new Error('usage: solarexit-calls.mjs phones <results.csv>');
  const H = JSON.parse(fs.readFileSync(path.join(DIR, 'homes.json'), 'utf8')).homes;
  const byAZ = new Map(), byAC = new Map();
  const add = (m, k, id) => { if (!k) return; const v = m.get(k); if (v === undefined) m.set(k, id); else if (v !== id) m.set(k, null); };   /* null: two homes, no match */
  for (const h of H) { const a = normAddr(h.addr); add(byAZ, zip5(h.zip) && a + '|' + zip5(h.zip), h.id); add(byAC, city(h.city) && a + '|' + city(h.city), h.id); }
  const { head, rows } = parseCSV(fs.readFileSync(path.resolve(file), 'utf8'));
  const C = columns(head);
  if (C.addr === undefined) throw new Error('no street address column found in the heading row: ' + head.length + ' columns');
  if (!C.phones.length) throw new Error('no phone column found in the heading row');
  console.log('phones: address column "' + head[C.addr] + '", ZIP ' + (C.zip !== undefined ? '"' + head[C.zip] + '"' : 'none') + ', city ' + (C.city !== undefined ? '"' + head[C.city] + '"' : 'none'));
  console.log('  phone columns: ' + C.phones.map((p) => '"' + head[p.i] + '"' + (p.type !== undefined ? ' type "' + head[p.type] + '"' : '') + (p.dnc !== undefined ? ' flag "' + head[p.dnc] + '"' : '')).join(', ') + (C.rowDnc.length ? '; whole-row flags ' + C.rowDnc.map((j) => '"' + head[j] + '"').join(', ') : ''));
  const got = {}; let matched = 0, unmatched = 0, ambiguous = 0, nums = 0, flagged = 0, noPhone = 0;
  for (const r of rows) {
    const a = normAddr(r[C.addr]);
    let id = C.zip !== undefined && zip5(r[C.zip]) ? byAZ.get(a + '|' + zip5(r[C.zip])) : undefined;
    if (id === undefined && C.city !== undefined) id = byAC.get(a + '|' + city(r[C.city]));
    if (id === null) { ambiguous++; continue; }
    if (!id) { unmatched++; continue; }
    matched++;
    const rowFlag = C.rowDnc.some((j) => yes(r[j]));
    const list = got[id] = got[id] || [];
    let any = false;
    for (const p of C.phones) {
      for (const part of String(r[p.i] || '').split(/[;|/]|,(?=\s*\(?\d)/)) {
        const n = phone10(part); if (!n) continue; any = true;
        const dnc = rowFlag || (p.dnc !== undefined && yes(r[p.dnc]));
        const ex = list.find((x) => x.n === n);
        if (ex) { if (dnc) ex.dnc = true; if (!ex.t) ex.t = typeWord(p.type !== undefined ? r[p.type] : '', p.hint); continue; }
        list.push({ n, t: typeWord(p.type !== undefined ? r[p.type] : '', p.hint), ...(dnc ? { dnc: true } : {}) });
      }
    }
    if (!any) noPhone++;
  }
  for (const [id, l] of Object.entries(got)) { if (!l.length) delete got[id]; else { nums += l.length; flagged += l.filter((x) => x.dnc).length; } }
  fs.writeFileSync(path.join(DIR, 'phones.json'), JSON.stringify({ built: new Date().toISOString(), source: path.basename(file), homes: got }));
  console.log('  ' + rows.length + ' rows: ' + matched + ' matched a home, ' + unmatched + ' matched none, ' + ambiguous + ' matched two homes (left out); ' + noPhone + ' matched rows had no number');
  console.log('  ' + Object.keys(got).length + ' homes with numbers, ' + nums + ' numbers, ' + flagged + ' flagged Do Not Call (kept as a flag, never shown) -> ' + path.relative(REPO, path.join(DIR, 'phones.json')));
}

/* ---- upload ---- */
function upload() {
  const which = argv[1] || 'both', files = which === 'both' ? ['homes.json', 'phones.json'] : [which + '.json'];
  for (const f of files) if (!fs.existsSync(path.join(DIR, f))) { if (which === 'both' && f === 'phones.json') { files.pop(); continue; } throw new Error('no ' + f + ' yet: make it first'); }
  const sg = process.env.JARVIS_SG || (fs.existsSync('/c/Users/SURGEI~1/.ssh/sg.sh') ? 'bash /c/Users/SURGEI~1/.ssh/sg.sh trav' : 'bash ' + path.join(process.env.HOME, 'jarvis/bin/sg.sh') + ' trav');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
  const tgz = execFileSync('tar', ['-C', DIR, '-czf', '-', ...files]);
  const remote = 'D=~/www/traverseplatforms.com/traverse-solarexit-private/calllist; mkdir -p "$D" && chmod 700 "$D" && cd "$D" && for f in ' + files.join(' ') +
    '; do [ -f "$f" ] && cp -p "$f" "$f.pre-' + stamp + '"; done; tar xzf - && chmod 600 ' + files.join(' ') + ' && md5sum ' + files.join(' ');
  const res = execFileSync('bash', ['-c', sg + " '" + remote.replace(/'/g, "'\\''") + "'"], { input: tgz }).toString();
  let bad = 0;
  for (const f of files) {
    const want = crypto.createHash('md5').update(fs.readFileSync(path.join(DIR, f))).digest('hex');
    const ok = res.split('\n').some((l) => l.startsWith(want + ' ') && l.trim().endsWith(f));
    console.log((ok ? '  placed ' : '  MD5 MISMATCH ') + f + (ok ? ' (md5 match; the one before kept as ' + f + '.pre-' + stamp + ' when there was one)' : ''));
    if (!ok) bad++;
  }
  if (bad) process.exit(1);
}

if (import.meta.url === 'file://' + process.argv[1]) {
  try {
    if (cmd === 'homes') homes(); else if (cmd === 'phones') phones(); else if (cmd === 'upload') upload();
    else { console.log('usage: node traverse/editions/solarexit-calls.mjs homes [--csv f] | phones <results.csv> | upload [homes|phones|both]   (--dir <folder>)'); process.exitCode = 1; }
  } catch (e) { console.error('solarexit-calls: ' + e.message); process.exit(1); }
}
