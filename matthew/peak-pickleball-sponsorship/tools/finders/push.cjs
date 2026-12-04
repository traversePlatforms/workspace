/* Peak desk lead finders: hand finds to the desk's review queue (2026-12-04).
   Pipes a JSON list to `php desk.php adseen-auto` on the Traverse server through sg.sh. Since 4 Dec that hook files each find under
   Suggested (Claire's review queue), never straight onto a card: a business she rejected earlier, or one already waiting, is skipped there.
   FINDERS_SG overrides the server command (tests: a local php). Returns the hook's counts. */
'use strict';
const { spawnSync } = require('child_process'), path = require('path');
const REMOTE = "cd ~/www/traverseplatforms.com/public_html/peak-desk-28d38d/api && TZ=America/Denver php desk.php adseen-auto";

function push(finds, { dry = false } = {}) {
    const rows = finds.map(f => ({ name: f.name, site: f.site || '', type: f.type, link: f.link || '', note: f.note || '', src: f.src || '', why: f.why || '', kind: f.kind || '', date: f.date, finder: f.finder || '' }));
    const out = { sent: rows.length, queued: 0, already: 0, rejected: 0, onDesk: 0, errors: 0 };
    for (let a = 0; a < rows.length; a += 200) {
        const cmd = process.env.FINDERS_SG ? ['bash', ['-c', process.env.FINDERS_SG + (dry ? ' --dry-run' : '')]]
            : ['bash', [path.join(process.env.HOME, 'jarvis/bin/sg.sh'), 'trav', REMOTE + (dry ? ' --dry-run' : '')]];
        const r = spawnSync(cmd[0], cmd[1], { input: JSON.stringify(rows.slice(a, a + 200)), encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024 });
        let j = null; try { j = JSON.parse(r.stdout); } catch { }
        if (!j || !j.ok) { out.errors += Math.min(200, rows.length - a); out.error = String(r.stderr || r.stdout || '').slice(0, 300); continue; }
        for (const x of j.rows || []) {
            if (!x.ok) out.errors++; else if (x.queued) out.queued++; else if (x.why === 'rejected') out.rejected++; else if (x.why === 'on desk') out.onDesk++; else out.already++;
        }
    }
    return out;
}
module.exports = { push };
