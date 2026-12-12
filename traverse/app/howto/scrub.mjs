// The door files carry real owners' names: on the throwaway copy every "owner" becomes a made-up one (serve.sh runs this).
import fs from 'node:fs';
import path from 'node:path';
const F = ['SAMPLE, ALEX & JORDAN', 'EXAMPLE, PAT', 'DEMO, CASEY & RILEY', 'PRACTICE, SAM', 'PLACEHOLDER, QUINN', 'TESTCASE, TERRY & LEE', 'MOCKUP, MORGAN', 'PRETEND, ROBIN'];
let n = 0;
const walk = (d) => { for (const f of fs.readdirSync(d)) { const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q); else if (f.endsWith('.json')) {
  const s = fs.readFileSync(q, 'utf8'); const t = s.replace(/"owner":"(?:[^"\\]|\\.)*"/g, () => '"owner":"' + F[n++ % F.length] + '"'); if (t !== s) fs.writeFileSync(q, t); } } };
walk(process.argv[2]); console.log('owners made up: ' + n);
