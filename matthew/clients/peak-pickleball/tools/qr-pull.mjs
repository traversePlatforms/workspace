// Peak Pickleball: QR code pull (5 Dec 2026, Matthew: "we can add it to our weekly analytics"). READ ONLY: GET only, never creates or
// changes a code. Peak's QR codes live in QRCG by Bitly (qr-code-generator.com); Cammie gave Matthew the API key on 5 Dec 2026; it is kept
// in ~/.ssh/peak-qr-key.txt and never printed. API: https://api.qrcg.com/v3-preview (docs dev.qrcg.com), header "Authorization: Key <key>".
// Kept: each code's title, folder, type, where it points, short link, created date, status and lifetime scans (store/qr/codes/current), and
// scans per code per day (store/qr/daily/YYYY-MM.json.gz, days with scans only). A vCard's contact details are never read or kept.
// The first run backfills every code from the day it was made; later runs re-read the last 10 finished days. Today is never stored (it is
// not over). An end date after today makes the API answer nothing, so the last day asked for is yesterday.
// Usage: node qr-pull.mjs [--backfill]
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';   /* only to draw QRCG's SVG previews as PNG */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readStore, writeGz, writeJson, writeAtomic, getJson, sleep, STORE, PULLS, denverDate, addDays } from './pull-lib.mjs';

const API = 'https://api.qrcg.com/v3-preview/';
let KEY;
try { KEY = readFileSync(join(homedir(), '.ssh', 'peak-qr-key.txt'), 'utf8').trim(); } catch { console.error('qr: no key file'); process.exit(1); }
const H = { Authorization: 'Key ' + KEY };
const get = async (p) => { const r = await getJson(API + p, H, { pace: 250 }); if (r.status !== 200 || !r.json) throw new Error(`qr: ${p.split('?')[0]} answered ${r.status}`); return r.json; };

const today = denverDate(), to = addDays(today, -1);
const previews = new Map();
// a code's look as QRCG keeps it (5 Dec, Matthew: "Are we able to get the QR images like it has on QRCG"): colours, dot and corner shapes,
// the logo's id and the frame. Never contact details (a vCard's are not in it).
function custOf(c) {
  if (!c || typeof c !== 'object') return null;
  const col = (v) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : '');
  const cn = (k) => ({ shape: String(c.corners?.[k]?.shape || ''), inner: col(c.corners?.[k]?.innerColor), outer: col(c.corners?.[k]?.outerColor) });
  return { pattern: { shape: String(c.pattern?.shape || ''), color: col(c.pattern?.color) }, background: col(c.background?.color),
    corners: { topLeft: cn('topLeft'), topRight: cn('topRight'), bottomLeft: cn('bottomLeft') },
    logo: c.logo?.id ? String(c.logo.id) : '', frame: c.frame?.text ? { text: String(c.frame.text).slice(0, 40), color: col(c.frame.color), name: String(c.frame.name || '') } : null };
}
// QRCG's own picture of each code (its 500 x 500 preview; a vCard or a business page has none, a signed CDN link that lasts about an hour, so fetched now). Fetched again only
// when the code's look changes or the file is missing. A plain GET to the CDN, without the key. store/qr/images/<id>.png + index.json
// ({id: {look, file, fetched, bytes}}). One that fails is logged and tried again the next night; it never fails the pull.
async function images(codes) {
  const dir = join(STORE, 'qr', 'images'); mkdirSync(dir, { recursive: true });
  const ixf = join(dir, 'index.json'); let ix = {}; try { ix = JSON.parse(readFileSync(ixf, 'utf8')); } catch {}
  let got = 0, kept = 0, failed = 0;
  for (const c of codes) {
    const look = createHash('sha1').update(JSON.stringify(c.cust || null) + '|' + c.short).digest('hex').slice(0, 16), f = join(dir, c.id + '.png');
    if (ix[c.id]?.look === look && existsSync(f)) { kept++; continue; }
    const u = previews.get(c.id) || '';
    if (!/^https:\/\/cdn\.qr-code-generator\.com\//.test(u)) { failed++; continue; }
    try {
      await sleep(150);
      const r = await fetch(u, { method: 'GET' }); let b = Buffer.from(await r.arrayBuffer());
      /* the older codes' previews come as SVG (self-contained, no outside links): drawn here as a 500 x 500 PNG like the rest */
      if (r.status === 200 && /^\s*(<\?xml|<svg)/.test(b.subarray(0, 200).toString('utf8'))) b = await sharp(b, { density: 300 }).resize(500, 500, { fit: 'contain', background: '#ffffff' }).png().toBuffer();
      if (r.status !== 200 || b.length < 100 || b.length > 400000 || b.readUInt32BE(0) !== 0x89504e47) throw new Error('answered ' + r.status + ', not a PNG');
      writeAtomic(f, b); ix[c.id] = { look, file: c.id + '.png', fetched: today, bytes: b.length }; got++;
    } catch (e) { failed++; console.error(`qr image ${c.id}: ${String(e.message || e).slice(0, 80)}`); }
  }
  writeJson(ixf, ix);
  return `new ${got} kept ${kept} failed ${failed}`;
}

const first = readStore('qr/daily').length === 0 || process.argv.includes('--backfill');

try {
  // every code (the list carries lifetime scans; the detail carries title, folder and where it points)
  const list = []; let cur = '';
  for (;;) { const q = await get('qrcodes?perPage=50' + (cur ? '&cursor=' + encodeURIComponent(cur) : '')); list.push(...q.data); if (!q.pagination?.hasMore) break; cur = q.pagination.nextCursor; }
  const codes = [];
  for (const x of list) {
    const d = await get('qrcodes/' + encodeURIComponent(x.id));
    codes.push({ id: String(x.id), title: d.title || '', folder: d.folder?.name || '', type: d.type, url: d.type === 'url' ? d.url || '' : '', short: d.shortUrl || '',
      created: String(d.createdAt || '').slice(0, 10), status: d.status, total: x.scans?.total || 0, unique: x.scans?.unique || 0, fetched: today,
      cust: custOf(d.customizations) });
    previews.set(String(x.id), d.previewUrl || '');
  }
  writeGz(join(STORE, 'qr', 'codes', 'current.json.gz'), codes);
  const img = await images(codes);

  // scans per code per day
  const old = readStore('qr/daily'), m = new Map(old.map((r) => [r.date + '|' + r.id, r]));
  let calls = 0;
  for (const c of codes) {
    const from = first ? (c.created && c.created < to ? c.created : addDays(to, -1)) : addDays(to, -9);
    if (from > to) continue;
    const s = await get(`qrcodes/${encodeURIComponent(c.id)}/scans/totals?startDate=${from}&endDate=${to}&interval=day`); calls++;
    for (const r of s.scans || []) { const date = String(r.time).slice(0, 10); const k = date + '|' + c.id;
      if (r.total) m.set(k, { date, id: c.id, total: r.total, unique: r.unique || 0, fetched: today }); else m.delete(k); }
  }
  const by = {};
  for (const r of m.values()) (by[r.date.slice(0, 7)] ||= []).push(r);
  for (const [mo, xs] of Object.entries(by)) writeGz(join(STORE, 'qr', 'daily', mo + '.json.gz'), xs.sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id)));

  const last7 = [...m.values()].filter((r) => r.date > addDays(to, -7) && r.date <= to).reduce((a, r) => a + r.total, 0);
  writeJson(join(PULLS, today, 'qr', 'snapshot.json'), { day: today, first, codes: codes.length, lifetime_scans: codes.reduce((a, c) => a + c.total, 0), last_7_days: last7, never_scanned: codes.filter((c) => !c.total).length });
  console.log(`qr ok codes ${codes.length} day_rows ${m.size} calls ${calls} last7 ${last7}${first ? ' (backfill)' : ''} images ${img}`);
} catch (e) { console.error(String(e.message || e).slice(0, 200)); process.exit(1); }
