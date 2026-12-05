// Peak Pickleball: QRCG's codes into Peak's own QR maker (5 Dec 2026, Matthew: "build out a replica of this QR code generator so they can just
// keep that in house"). Reads what qr-pull.mjs already stored (store/qr/codes/current.json.gz and store/qr/daily/*.json.gz; nothing is
// fetched from QRCG here, and QRCG is never written to) and sends it to the Peak desk on the server: php desk.php qrimport (desk-qr.php
// qrImport). There each code is a "Printed with QRCG" record with its qrco.de link, destination, title, folder, created date and QRCG's own
// daily counts. Re-running updates those records and their history: no duplicates, and our own codes are never touched.
// A vCard (vcard_plus) or other non-link code goes with its title and folder only: no destination, no contact details (the pull never reads them).
// Usage: node qr-import.mjs [--dry-run] [--out <file>] [--resend-images]     --dry-run: the server counts and rolls back; --out: write the payload,
// send nothing; --resend-images: send every QRCG image again (normally only new or changed ones go). QRCG's looks and images: 5 Dec later.
// The nightly pull runs it after qr-pull.mjs (nightly-pull.sh). Prints counts only.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import jsQR from 'jsqr';
import sharp from 'sharp';
import pngjs from 'pngjs';
const { PNG } = pngjs;
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readGz, readStore, STORE } from './pull-lib.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DRY = process.argv.includes('--dry-run'), OUT = arg('--out');
const cur = join(STORE, 'qr', 'codes', 'current.json.gz');
if (!existsSync(cur)) { console.error('qr-import: no QR codes stored yet (run qr-pull.mjs first)'); process.exit(1); }
// QRCG's look in our terms (5 Dec later): round dots stay dots, QRCG's rounded patterns are our rounded, no pattern is plain squares; every corner
// shape Peak used (version17, version16, version1) is a square ring with a square centre in QRCG's pictures, so square; a logo is the Peak
// mountain; the frame's words and colour come along. Anything else falls back on Peak style (round dots, square corners, the mountain).
const styleOf = (k) => {
  if (!k) return null;
  const p = String(k.pattern?.shape || ''), tl = k.corners?.topLeft || {}, cs = String(tl.shape || '');
  return { dot: p === '' || /^square/.test(p) ? 'squares' : p === 'dots' ? 'dots' : /^round/.test(p) ? 'rounded' : 'dots',
    corner: /circle|dot/.test(cs) ? 'circle' : /round/.test(cs) ? 'rounded' : 'square',
    fg: k.pattern?.color || '#000000', bg: k.background || '#ffffff', outer: tl.outer || k.pattern?.color || '#000000', inner: tl.inner || k.pattern?.color || '#000000',
    logo: !!k.logo, frame: k.frame?.text ? String(k.frame.text).slice(0, 24) : '', frameColor: k.frame?.color || '' };
};
const codes = readGz(cur).map((c) => ({ id: String(c.id), title: c.title || '', folder: c.folder || '', type: c.type || '', url: c.type === 'url' ? c.url || '' : '',
  short: c.short || '', created: c.created || '', status: c.status || '', total: c.total || 0, unique: c.unique || 0, fetched: c.fetched || '', style: styleOf(c.cust) }));
// QRCG's own pictures (qr-pull.mjs keeps them in store/qr/images/): each one read back first (it must say the code's qrco.de link), and sent
// only when it is new or changed since the last import that the server took (sent.json); --resend-images sends them all again
const IMG = join(STORE, 'qr', 'images'), SENT = join(IMG, 'sent.json'); let sent = {}; try { sent = JSON.parse(readFileSync(SENT, 'utf8')); } catch {}
if (process.argv.includes('--resend-images')) sent = {};
const read1 = (buf) => { try { const p = PNG.sync.read(buf); const q = jsQR(new Uint8ClampedArray(p.data), p.width, p.height); return q ? q.data : null; } catch { return null; } };
/* jsQR misses some coloured ones (white dots on cyan or navy) until they are grey and stretched, or turned negative */
const readQr = async (buf) => read1(buf) || read1(await sharp(buf).flatten({ background: '#ffffff' }).greyscale().normalise().png().toBuffer())
  || read1(await sharp(buf).flatten({ background: '#ffffff' }).greyscale().negate().png().toBuffer());
let decodedOk = 0, decodedBad = 0, have = 0; const toSend = {};
for (const c of codes) {
  const f = join(IMG, c.id + '.png'); if (!existsSync(f)) continue; have++;
  const b = readFileSync(f), h = createHash('sha1').update(b).digest('hex').slice(0, 16), said = await readQr(b);
  if (said && c.short && said === c.short) decodedOk++; else { decodedBad++; console.error(`qr-import: QRCG's image for ${c.id} reads as ${said ? 'another link' : 'nothing'}`); }
  if (sent[c.id] !== h) { c.img = b.toString('base64'); toSend[c.id] = h; }
}
console.log(`qr-import: QRCG images ${have} of ${codes.length} (${decodedOk} read back as their own qrco.de link, ${decodedBad} didn't); ${Object.keys(toSend).length} to send`);
const ids = new Set(codes.map((c) => c.id));
const daily = readStore('qr/daily').filter((r) => ids.has(String(r.id))).map((r) => ({ id: String(r.id), date: r.date, total: r.total || 0, unique: r.unique || 0 }));
const payload = JSON.stringify({ codes, daily });
if (OUT) { writeFileSync(OUT, payload); console.log(`qr-import: wrote ${codes.length} codes, ${daily.length} days to ${OUT} (nothing sent)`); process.exit(0); }

// the server: the same sg.sh the deploys use (laptop or cloud machine)
const laptop = '/c/Users/SURGEI~1/.ssh/sg.sh', vm = join(homedir(), 'jarvis', 'bin', 'sg.sh');
const SG = process.env.JARVIS_SG ? process.env.JARVIS_SG.split(' ') : ['bash', existsSync(laptop) ? laptop : vm, 'trav'];
const cmd = 'cd $HOME/www/traverseplatforms.com/public_html/peak-desk-28d38d/api && php desk.php qrimport' + (DRY ? ' --dry-run' : '');
let res;
try { res = JSON.parse(execFileSync(SG[0], [...SG.slice(1), cmd], { input: payload, encoding: 'utf8', maxBuffer: 1 << 20, timeout: 300000 })); }
catch (e) { console.error('qr-import: the server did not take it: ' + String(e.stderr || e.message).split('\n')[0].slice(0, 200)); process.exit(1); }
if (!DRY && res.badimg === 0) writeFileSync(SENT, JSON.stringify(Object.assign(sent, toSend)));
console.log(`qr-import${DRY ? ' (dry run, nothing kept)' : ''}: ${res.codes} codes (${res.new} new, ${res.updated} updated, ${res.byhand} to rebuild by hand, ${res.skipped} skipped), ${res.days} daily rows, ${res.img} images kept${res.badimg ? ', ' + res.badimg + ' images refused' : ''}`);
