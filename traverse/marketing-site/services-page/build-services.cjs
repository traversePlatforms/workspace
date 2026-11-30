// The "Websites and growth services" page (30 Nov 2026, Matthew): PRIVATE at traverseplatforms.com/services-8ff344/ until he says
// "open it". Unguessable folder, noindex meta + X-Robots-Tag (the folder's .htaccess and the site's own rule for non-marketing paths),
// never in sitemap.xml, robots.txt or any nav. No sign-in code.
//
//   node traverse/marketing-site/services-page/build-services.cjs
//     src/index.html (+ src/fonts.css, the site's own latin @font-face rules) -> dist/services-8ff344/index.html (minified copy)
//     src/img/*.webp -> dist/services-8ff344/img/       .htaccess -> dist/services-8ff344/.htaccess
//   Upload dist/services-8ff344/ (see README.md). The app pictures come from the site's own /shots/ (already public on the homepage).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HERE = __dirname, REPO = path.resolve(HERE, '..', '..', '..');
const FOLDER = 'services-8ff344';
const SRC = path.join(HERE, 'src'), TMP = path.join(HERE, 'dist', '.stage'), OUT = path.join(HERE, 'dist', FOLDER);

let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const fonts = fs.readFileSync(path.join(SRC, 'fonts.css'), 'utf8').trim();
if (!html.includes('/*FONTS*/')) throw new Error('src/index.html lost the /*FONTS*/ marker');
html = html.replace('/*FONTS*/', () => fonts);

// guards: stays private, no personal data (Surge OK'd by Matthew 30 Nov: site only; Peak's sponsor desk OK'd 30 Nov, sample data only)
if (!/<meta name="robots" content="noindex, nofollow, noarchive">/.test(html)) throw new Error('the noindex meta is missing: the page is private');
const visible = html.replace(/<!--[\s\S]*?-->/g, '');
for (const w of [/\b(cammie|tyler|brandon|jen)\b/i, /fonts\.(googleapis|gstatic)/])
  if (w.test(visible)) throw new Error('the page shows a word it must not: ' + w);
for (const m of visible.matchAll(/src="([^"]+)"/g)) {
  const s = m[1];
  if (s.startsWith('/shots/')) { if (!fs.existsSync(path.join(HERE, '..', 'site-src', s.slice(1)))) throw new Error('missing ' + s); }
  else if (!fs.existsSync(path.join(SRC, s))) throw new Error('missing ' + s);
}

fs.rmSync(path.join(HERE, 'dist'), { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
fs.writeFileSync(path.join(TMP, 'index.html'), html);
execFileSync('node', [path.join(REPO, 'shared', 'tools', 'minify-public.cjs'), TMP, OUT, 'index.html'], { stdio: 'inherit' });
fs.rmSync(TMP, { recursive: true, force: true });
fs.cpSync(path.join(SRC, 'img'), path.join(OUT, 'img'), { recursive: true });
fs.writeFileSync(path.join(OUT, '.htaccess'), [
  '# Websites and growth services page: private until Matthew opens it (30 Nov 2026). Not indexed, not cached.',
  'Options -Indexes',
  '<IfModule mod_headers.c>',
  'Header always set X-Robots-Tag "noindex, nofollow, noarchive"',
  'Header set Cache-Control "private, no-cache"',
  '</IfModule>',
  '',
].join('\n'));
const out = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
if (/<!--/.test(out)) throw new Error('a comment survived the minify step');
console.log('built ' + path.relative(REPO, OUT) + ' (' + out.length + ' bytes)');
