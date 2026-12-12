/* How-to PDFs for the field app (12 Dec 2026). node build.mjs [six|ty|all] [--no-shots]
   Takes the pictures on a throwaway local copy with made-up data (shots.mjs), then prints the guides with the shared kit.
   Upload: bash deploy-howto.sh (server folder traverse-shared/howto/, served by rounds.php ?action=howto). */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGuide } from '../../../shared/howto/kit.mjs';
const H = dirname(fileURLToPath(import.meta.url)), REPO = join(H, '../../..');
const which = process.argv[2] || 'all', shots = !process.argv.includes('--no-shots');
const SIX = { name: 'Sixfold 365', color: '#2F5D2C', accent: '#B84C15', kicker: '#F2C14E', logo: join(REPO, 'sixfold/brand/sixfold-mark-ridge.svg'), wordmark: 'Sixfold 365' };
const TV = { mark: 'traverse', name: 'Traverse', color: '#13294b', accent: '#d6400c' };
const jobs = {
  six: [
    { md: 'sixfold-365-field-how-to.md', title: 'How to use the Sixfold 365 app', kicker: 'Field guide', forWho: 'For the crew and the door team', brand: SIX },
    { md: 'sixfold-365-office-how-to.md', title: 'How to use the Sixfold 365 app in the office', kicker: 'Office guide', forWho: 'For the office', brand: SIX },
  ],
  ty: [{ md: 'traverse-app-how-to.md', title: 'How to use the Traverse app', kicker: 'How-to guide', forWho: 'For everyone on the team', brand: TV }],
};
for (const k of which === 'all' ? ['six', 'ty'] : [which]) {
  if (shots) { const r = spawnSync('node', [join(H, 'shots.mjs'), k], { stdio: 'inherit' }); if (r.status) process.exit(r.status); }
  for (const j of jobs[k]) {
    const out = join(H, j.md.replace(/\.md$/, '.pdf'));
    const pages = await buildGuide({ ...j, md: join(H, j.md), out });
    console.log(out, pages, 'pages');
  }
}
