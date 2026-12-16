// Writes every app's icon files from icons.cjs (16 Dec 2026, the rename: Base Camp, Dispatch, Waypoint, Benchmark, Logbook; each company's
// colours). File names stay the ones each app already used (bookmarks and installed home-screen apps keep working).
//   node shared/app-icons/make.cjs            write them all
//   node shared/app-icons/make.cjs --check    exit 1 if any file differs from what it would write (nothing written)
// A target: [folder, kind, company, { only: [...] files, prefix }]. Browser copies (app-icons.js) go to BROWSER.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const I = require('./icons.cjs');
const R = path.resolve(__dirname, '..', '..');
const SUB = { only: ['icon.svg', 'apple-touch-icon.png'] };   // a page that is not an installable app: favicon + Apple icon only
const T = [
  // Base Camp: the Traverse home (main page = Traverse colours) and the company homes
  ['assistant/home', 'basecamp', 'traverse'],
  ['assistant/home/traverse', 'basecamp', 'traverse', SUB],
  ['assistant/home/sixfold', 'basecamp', 'sixfold', SUB],
  ['assistant/home/surge', 'basecamp', 'surge', SUB],
  // Dispatch: one Emails app per company (assemble.mjs copies the company's set into its folder)
  ['assistant/outbox/public/icons/peak', 'dispatch', 'peak', SUB],
  ['assistant/outbox/public/icons/sixfold', 'dispatch', 'sixfold', SUB],
  ['assistant/outbox/public/icons/traverse', 'dispatch', 'traverse', SUB],
  ['assistant/outbox/public/icons/surge', 'dispatch', 'surge', SUB],
  // Posts (name not decided yet; icon only): one per company
  ['traverse/post-calendar/app/icons/sixfold', 'posts', 'sixfold'],
  ['traverse/post-calendar/app/icons/surge', 'posts', 'surge'],
  ['traverse/post-calendar/app/icons/peak', 'posts', 'peak'],
  ['traverse/post-calendar/app/icons/traverse', 'posts', 'traverse'],
  ['traverse/post-calendar/app', 'posts', 'traverse'],   // the source folder's own copy (tests, local use); deploy.sh sends each company's set
  // Traverse's own tools
  ['traverse/prospect-desk/app', 'prospect', 'traverse'],
  // Peak (Peak navy/cyan): the desk = Waypoint (app root: the desk's own icons), Base Camp = the Peak home, and each Peak app
  ['matthew/peak-pickleball-sponsorship/app', 'waypoint', 'peak'],
  ['matthew/peak-pickleball-sponsorship/app/home', 'basecamp', 'peak'],
  ['matthew/peak-pickleball-sponsorship/app/numbers', 'benchmark', 'peak', SUB],
  ['matthew/peak-pickleball-sponsorship/app/qr', 'qr', 'peak', SUB],
  ['matthew/peak-pickleball-sponsorship/app/reviews', 'reviews', 'peak', SUB],
  ['matthew/peak-pickleball-sponsorship/app/tours', 'tours', 'peak', SUB],
  ['matthew/peak-pickleball-sponsorship/app/design', 'design', 'peak', SUB],
  ['matthew/peak-pickleball-sponsorship/app/contracts', 'contracts', 'peak', SUB],   // used by the Contracts page (peak-numbers/index.php)
];
const BROWSER = ['assistant/home/app-icons.js', 'matthew/peak-pickleball-sponsorship/app/app-icons.js'];
const check = process.argv.includes('--check');
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'appicons-')); let bad = 0, n = 0;
  for (const [dir, kind, co, o] of T) {
    const out = check ? path.join(tmp, dir) : path.join(R, dir);
    await I.write(out, kind, co, o);
    if (check) for (const f of fs.readdirSync(out).filter(x => fs.statSync(path.join(out, x)).isFile())) { n++; const a = path.join(R, dir, f); if (!fs.existsSync(a) || !fs.readFileSync(a).equals(fs.readFileSync(path.join(out, f)))) { bad++; console.log('differs: ' + dir + '/' + f); } }
  }
  const js = I.browserJs();
  for (const f of BROWSER) { n++; const a = path.join(R, f); if (check) { if (!fs.existsSync(a) || fs.readFileSync(a, 'utf8') !== js) { bad++; console.log('differs: ' + f); } } else fs.writeFileSync(a, js); }
  fs.rmSync(tmp, { recursive: true, force: true });
  // 16 Dec 2026, the homes' app colours (icons.cjs HUE): each glyph passes 4.5:1 on its square, in both looks
  for (const [k, h] of Object.entries(I.HUES)) for (const t of ['d', 'l']) { n++; const c = I.contrast(h[t].bg, h[t].ink); if (c < 4.5) { bad++; console.log('contrast: ' + k + ' (' + t + ') ' + c.toFixed(2) + ':1'); } }
  if (check) { console.log(bad ? bad + ' of ' + n + ' differ' : 'all ' + n + ' icon files match'); process.exit(bad ? 1 : 0); }
  console.log('icons written');
})();
