/* Put the installer company (si) on the doors of the permit files already in use, changing nothing else (2026-11-30, solarexit).
 * Why not just run build-permits.mjs: the town door lists have moved on since the permit files were built (12 Nov), so a full rebuild
 * re-matches doors and changes what Roofing and Solar show. This pass keeps every door, key and date as it is and only adds si where a
 * fresh build (TRAVERSE_PERMIT_NEW=<folder of freshly built permit-*.json>) gives the same door the same solar month and an installer.
 * The next monthly permit refresh runs build-permits.mjs as usual, which writes si itself.
 *   node build-permits.mjs (into a copy) ; TRAVERSE_PERMIT_NEW=<that folder> node merge-installers.mjs */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = process.env.TRAVERSE_MAIN ? join(process.env.TRAVERSE_MAIN, 'traverse', 'data-pipeline', 'door-territory', 'permits') : dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, '..', '..', '..', 'app', 'data', 'rounds');
const NEW = process.env.TRAVERSE_PERMIT_NEW; if (!NEW) throw new Error('set TRAVERSE_PERMIT_NEW');
let all = 0, got = 0;
for (const f of readdirSync(DATA).filter((x) => /^permit-.+\.json$/.test(x) && x !== 'permit-index.json')) {
  const old = JSON.parse(readFileSync(join(DATA, f), 'utf8')); let nw;
  try { nw = JSON.parse(readFileSync(join(NEW, f), 'utf8')); } catch { continue; }
  let n = 0, k = 0;
  for (const [id, v] of Object.entries(old.doors || {})) {
    if (!v.s) continue; n++; delete v.si;
    const w = (nw.doors || {})[id];
    if (w && w.s === v.s && w.si) { v.si = w.si; k++; }
  }
  if (n) { writeFileSync(join(DATA, f), JSON.stringify(old)); console.log(`  ${f}: ${k} of ${n} solar doors with an installer`); }
  all += n; got += k;
}
console.log(`${got} of ${all} solar doors with an installer company`);
