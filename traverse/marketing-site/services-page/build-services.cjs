// The "Websites and growth services" page (30 Nov 2026, Matthew): PUBLIC at traverseplatforms.com/services/ since 6 Dec 2026
// ("make it public"); it was private at /services-8ff344/ (now a 301 to /services/ in the root .htaccess). In sitemap.xml and the homepage nav.
//
//   node traverse/marketing-site/services-page/build-services.cjs
//     src/index.html (+ src/fonts.css, the site's own latin @font-face rules) -> dist/services/index.html (minified copy)
//     src/img/*.webp -> dist/services/img/       .htaccess -> dist/services/.htaccess
//   Upload dist/services/ (see README.md). The app pictures come from the site's own /shots/ (already public on the homepage).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HERE = __dirname, REPO = path.resolve(HERE, '..', '..', '..');
const FOLDER = 'services';
const SRC = path.join(HERE, 'src'), TMP = path.join(HERE, 'dist', '.stage'), OUT = path.join(HERE, 'dist', FOLDER);

let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const fonts = fs.readFileSync(path.join(SRC, 'fonts.css'), 'utf8').trim();
if (!html.includes('/*FONTS*/')) throw new Error('src/index.html lost the /*FONTS*/ marker');
html = html.replace('/*FONTS*/', () => fonts);
/* 17 Dec 2026: our own cookie-free visit counting, as on every other public page (build-site.cjs); the page had been missing it */
const SV_TAG = '<script src="/sv/v.js" defer></script>';
if (html.split('</head>').length !== 2) throw new Error('expected one </head>');
html = html.replace('</head>', SV_TAG + '</head>');

// guards: indexable (public since 6 Dec 2026), no personal data (Surge OK'd by Matthew 30 Nov: site only; Peak's sponsor desk OK'd 30 Nov, sample data only)
if (/<meta name="robots"[^>]*noindex/i.test(html)) throw new Error('the page still has a noindex meta: it is public since 6 Dec 2026');
const visible = html.replace(/<!--[\s\S]*?-->/g, '');
for (const w of [/\b(cammie|tyler|brandon|jen|scott|cai)\b/i, /\b(peak|sixfold|365\s?aeration)\b/i, /j\.?a\.?r\.?v\.?i\.?s|\bwaypost\b/i, /fonts\.(googleapis|gstatic)/])   /* clients by TYPE only (17 Dec 2026); surgeftw.com is the one named site */
  if (w.test(visible)) throw new Error('the page shows a word it must not: ' + w);
for (const m of visible.matchAll(/src="([^"]+)"/g)) {
  const s = m[1];
  if (s === '/sv/v.js') continue;
  if (s.startsWith('/shots/')) { if (!fs.existsSync(path.join(HERE, '..', 'site-src', s.slice(1)))) throw new Error('missing ' + s); }
  else if (!fs.existsSync(path.join(SRC, s))) throw new Error('missing ' + s);
}

fs.rmSync(path.join(HERE, 'dist'), { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.writeFileSync(path.join(TMP, 'index.html'), html);
execFileSync('node', [path.join(REPO, 'shared', 'tools', 'minify-public.cjs'), TMP, OUT, 'index.html'], { stdio: 'inherit' });
fs.rmSync(TMP, { recursive: true, force: true });
fs.cpSync(path.join(SRC, 'img'), path.join(OUT, 'img'), { recursive: true });
fs.writeFileSync(path.join(OUT, '.htaccess'), ['# Websites and growth services page: public since 6 Dec 2026. Indexable; the site root .htaccess carries the headers.', 'Options -Indexes', ''].join('\n'));
const out = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
if (/<!--/.test(out)) throw new Error('a comment survived the minify step');
console.log('built ' + path.relative(REPO, OUT) + ' (' + out.length + ' bytes)');
