// Peak Pickleball: QRCG's codes into Peak's own QR maker (5 Dec 2026, Matthew: "build out a replica of this QR code generator so they can just
// keep that in house"). Reads what qr-pull.mjs already stored (store/qr/codes/current.json.gz and store/qr/daily/*.json.gz; nothing is
// fetched from QRCG here, and QRCG is never written to) and sends it to the Peak desk on the server: php desk.php qrimport (desk-qr.php
// qrImport). There each code is a "Printed with QRCG" record with its qrco.de link, destination, title, folder, created date and QRCG's own
// daily counts. Re-running updates those records and their history: no duplicates, and our own codes are never touched.
// A vCard (vcard_plus) or other non-link code goes with its title and folder only: no destination, no contact details (the pull never reads them).
// Usage: node qr-import.mjs [--dry-run] [--out <file>]     --dry-run: the server counts and rolls back; --out: write the payload, send nothing
// The nightly pull runs it after qr-pull.mjs (nightly-pull.sh). Prints counts only.
import { writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readGz, readStore, STORE } from './pull-lib.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DRY = process.argv.includes('--dry-run'), OUT = arg('--out');
const cur = join(STORE, 'qr', 'codes', 'current.json.gz');
if (!existsSync(cur)) { console.error('qr-import: no QR codes stored yet (run qr-pull.mjs first)'); process.exit(1); }
const codes = readGz(cur).map((c) => ({ id: String(c.id), title: c.title || '', folder: c.folder || '', type: c.type || '', url: c.type === 'url' ? c.url || '' : '',
  short: c.short || '', created: c.created || '', status: c.status || '', total: c.total || 0, unique: c.unique || 0, fetched: c.fetched || '' }));
const ids = new Set(codes.map((c) => c.id));
const daily = readStore('qr/daily').filter((r) => ids.has(String(r.id))).map((r) => ({ id: String(r.id), date: r.date, total: r.total || 0, unique: r.unique || 0 }));
const payload = JSON.stringify({ codes, daily });
if (OUT) { writeFileSync(OUT, payload); console.log(`qr-import: wrote ${codes.length} codes, ${daily.length} days to ${OUT} (nothing sent)`); process.exit(0); }

// the server: the same sg.sh the deploys use (laptop or cloud machine)
const laptop = '/c/Users/SURGEI~1/.ssh/sg.sh', vm = join(homedir(), 'jarvis', 'bin', 'sg.sh');
const SG = process.env.JARVIS_SG ? process.env.JARVIS_SG.split(' ') : ['bash', existsSync(laptop) ? laptop : vm, 'trav'];
const cmd = 'cd $HOME/www/traverseplatforms.com/public_html/peak-desk-28d38d/api && php desk.php qrimport' + (DRY ? ' --dry-run' : '');
let res;
try { res = JSON.parse(execFileSync(SG[0], [...SG.slice(1), cmd], { input: payload, encoding: 'utf8', maxBuffer: 1 << 20, timeout: 120000 })); }
catch (e) { console.error('qr-import: the server did not take it: ' + String(e.stderr || e.message).split('\n')[0].slice(0, 200)); process.exit(1); }
console.log(`qr-import${DRY ? ' (dry run, nothing kept)' : ''}: ${res.codes} codes (${res.new} new, ${res.updated} updated, ${res.byhand} to rebuild by hand, ${res.skipped} skipped), ${res.days} daily rows`);
