// The portfolio page, traverseplatforms.com/work/ (17 Dec 2026, Matthew: "open up traverse platforms. Add any more portfolio stuff that we have built out").
//
//   node traverse/marketing-site/work-page/build-work.cjs
//     src/index.html (+ src/fonts.css, the site's own @font-face rules) -> dist/work/index.html (minified copy, the visit-counting tag added)
//     src/img/* the page uses -> dist/work/img/       .htaccess -> dist/work/.htaccess
//   Pictures: work-page/shots.mjs (hiring desk, marketing calendar) and matthew/peak-pickleball-sponsorship/tests/portfolio-shots.mjs
//   (sponsor desk), all on made-up data; make-og.cjs for the share picture. Upload dist/work/ (README in services-page/ has the steps; same here).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HERE = __dirname, REPO = path.resolve(HERE, '..', '..', '..');
const FOLDER = 'work';
const SRC = path.join(HERE, 'src'), TMP = path.join(HERE, 'dist', '.stage'), OUT = path.join(HERE, 'dist', FOLDER);
const SV_TAG = '<script src="/sv/v.js" defer></script>';   /* our own cookie-free visit counting, as on every public page (build-site.cjs) */

let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const fonts = fs.readFileSync(path.join(SRC, 'fonts.css'), 'utf8').trim();
if (!html.includes('/*FONTS*/')) throw new Error('src/index.html lost the /*FONTS*/ marker');
html = html.replace('/*FONTS*/', () => fonts);
if (html.split('</head>').length !== 2) throw new Error('expected one </head>');
html = html.replace('</head>', SV_TAG + '</head>');

/* guards. Clients by TYPE only (Matthew 17 Dec 2026); surgeftw.com is the one named site (OK'd for the site only, no clients).
   No staff names, no internal product names, never where data comes from, no Google Fonts. */
if (/<meta name="robots"[^>]*noindex/i.test(html)) throw new Error('the page has a noindex meta: it is public');
const visible = html.replace(/<!--[\s\S]*?-->/g, '').replace(/surgeftw\.com|img\/surge-(desktop|phone)\.webp/g, '');
const BANNED = [/\b(peak|sixfold|365\s?aeration|aeration\s?365|surge)\b/i, /\b(brandon|scott|cai|jen|jenn|brad|cammie|tyler|nneka|claire|bria)\b/i,
  /j\.?a\.?r\.?v\.?i\.?s|\bwaypost\b/i, /\b(noaa|lidar|laser scan|county|public record|aerial|fema|permit|police|crime|courtreserve|patch retention)\b/i,
  /\b(proprietary|guarantee|#1|best in)\b/i, /fonts\.(googleapis|gstatic)/];
for (const w of BANNED) { const m = visible.match(w); if (m) throw new Error('the page shows a word it must not: "' + m[0] + '"'); }
if (!/\(303\) 596-9515/.test(html)) throw new Error('the Traverse phone number is missing');
for (const m of visible.matchAll(/(?:src|content)="((?:img|\/shots|https:\/\/traverseplatforms\.com\/work\/img)\/[^"]+)"/g)) {
  const s = m[1].replace('https://traverseplatforms.com/work/', '');
  if (s.startsWith('/shots/')) { if (!fs.existsSync(path.join(HERE, '..', 'site-src', s.slice(1)))) throw new Error('missing ' + s); }
  else if (!fs.existsSync(path.join(SRC, s))) throw new Error('missing ' + s);
}

fs.rmSync(path.join(HERE, 'dist'), { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.writeFileSync(path.join(TMP, 'index.html'), html);
execFileSync('node', [path.join(REPO, 'shared', 'tools', 'minify-public.cjs'), TMP, OUT, 'index.html'], { stdio: 'inherit' });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
for (const f of fs.readdirSync(path.join(SRC, 'img'))) if (/\.(webp|png)$/.test(f) && html.includes('img/' + f)) fs.copyFileSync(path.join(SRC, 'img', f), path.join(OUT, 'img', f));
fs.writeFileSync(path.join(OUT, '.htaccess'), ['# Portfolio page: public since 17 Dec 2026. Indexable; the site root .htaccess carries the headers.', 'Options -Indexes', ''].join('\n'));
const out = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
if (/<!--/.test(out)) throw new Error('a comment survived the minify step');
if (!out.includes(SV_TAG)) throw new Error('the visit-counting tag did not survive');
console.log('built ' + path.relative(REPO, OUT) + ' (' + out.length + ' bytes, ' + fs.readdirSync(path.join(OUT, 'img')).length + ' pictures)');
