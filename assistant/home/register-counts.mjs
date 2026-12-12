#!/usr/bin/env node
/* The "Full to-do list" widget on the main Traverse home (12 Dec 2026, Matthew: "have a bubble in there that links to my full to-do list
   make it a widget that displays numbers on it as well as being click able to link into my main to-do list").
   Counts Matthew's open items ("- [ ]" at the start of a line, not "- [ ] [Claude]", each ID once) in TASKS.md, the repo-root register, per lane (its ## sections), and sends
   only the counts (no titles, no words from the register) to home-private/register.json beside public_html, where api/todo.php reads it
   for Matthew's one sign-in. Runs on this VM every 30 minutes (systemd user timer home-register.timer) and sends only when the counts change.
     node assistant/home/register-counts.mjs [--print]      --print: show the JSON, send nothing */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '../..');
const LANES = [['Sixfold', 'sixfold'], ['Surge', 'surge'], ['Cross-cutting', 'cross'], ['Peak Pickleball', 'peak'], ['Traverse', 'traverse'], ['Personal', 'personal']];
const text = readFileSync(join(REPO, 'TASKS.md'), 'utf8');
const lanes = Object.fromEntries(LANES.map(([, k]) => [k, 0]));
let lane = null, done = 0; const seen = new Set();   /* 12 Dec: Matthew's items only ("[Claude]" lines are Claude's own work), each ID once */
for (const line of text.split('\n')) {
  const h = /^## (.+)$/.exec(line);
  if (h) { const m = LANES.find(([t]) => h[1].trim() === t); lane = m ? m[1] : null; continue; }
  if (!lane) continue;
  if (/^- \[ \]/.test(line)) {
    if (/^- \[ \] \[Claude\]/.test(line) || /^- \[ \] \*\*[A-Z]{1,3}-\d+\.\./.test(line)) continue;   /* Claude's, or a group heading like SX-38..47 */
    const id = (/^- \[ \] \*\*\s*([A-Z]{1,3}-\d+[a-z]?)/.exec(line) || [])[1];
    if (id) { if (seen.has(id)) continue; seen.add(id); }
    lanes[lane]++;
  }
  else if (/^- \[x\]/i.test(line)) done++;
}
let changed = '';
try { changed = execFileSync('git', ['-C', REPO, 'log', '-1', '--format=%cI', '--', 'TASKS.md'], { encoding: 'utf8' }).trim(); } catch (e) {}
const out = { open: Object.values(lanes).reduce((a, b) => a + b, 0), done, lanes, changed };
const body = JSON.stringify(out);
if (process.argv.includes('--print')) { console.log(body); process.exit(0); }
const last = join(homedir(), '.cache', 'home-register-last.json');
if (existsSync(last) && readFileSync(last, 'utf8') === body) process.exit(0);
const sg = join(homedir(), 'jarvis/bin/sg.sh');
execFileSync('bash', [sg, 'trav', 'cd $HOME/www/traverseplatforms.com && mkdir -p home-private && chmod 700 home-private && cat > home-private/register.json.new && chmod 600 home-private/register.json.new && mv home-private/register.json.new home-private/register.json'], { input: body });
writeFileSync(last, body);
console.log('sent', body);
