// The homepage for traverseplatforms.com (2026-10-09: Matthew bought the domain at Porkbun and a SiteGround GrowBig account).
// Made from the preview build, so run these first:
//   node traverse/marketing-site/build-preview.cjs
//   node traverse/marketing-site/build-editions-page.cjs
//   node traverse/marketing-site/build-site.cjs
// Output: site/public_html/{index.html, editions/index.html, .htaccess} and site/extract-in-traverseplatforms-public_html.zip,
// which goes into the NEW account's traverseplatforms.com/public_html (never Sixfold's).
// The apps live on this same account (moved from Sixfold's hosting 2026-10-09), but nothing here links to them (no public sign-in).
// Still noindex: the pricing is sample and the contact email is a placeholder; Matthew says when it opens to search.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const here = __dirname, PREV = path.join(here, 'preview', 'tp-5ea36a05'), OUT = path.join(here, 'site', 'public_html');
/* the apps live on this account (moved 2026-10-09), but the public pages never point at them: Matthew 2026-10-09, the sign-in
   pages are not for the public. The build refuses a page that names an app folder. */
const APP_FOLDERS = ['summit-de59ae83', 'tr-cb2e8587', 'ty-25604fff', 'ts-016064fc', 'tq-9cf8d9de', 'tg-3b0b89e7'];

/* WebP beside each PNG screenshot (overnight check 2026-11-07): the pictures were 1.6 MB of PNG, the biggest 554 KB, and on a tablet the
   homepage's first paint waited on them. Each <img src="shots/X.png"> becomes <picture> with a WebP source when site-src/shots/X.webp
   exists (made once with: ffmpeg -i X.png -c:v libwebp -quality 82 X.webp; 554 KB -> 149 KB); the PNG stays as the fallback. */
function webpPictures(html) {
  return html.replace(/<img\b([^>]*?)\bsrc="((?:\.\.\/)?shots\/([a-z0-9-]+))\.png"([^>]*)>/g, (m, pre, base, name, post) => {
    if (!fs.existsSync(path.join(here, 'site-src', 'shots', name + '.webp'))) return m;
    return '<picture><source type="image/webp" srcset="' + base + '.webp">' + m + '</picture>';
  });
}
const home = webpPictures(fs.readFileSync(path.join(PREV, 'index.html'), 'utf8'));
const eds = webpPictures(fs.readFileSync(path.join(PREV, 'editions', 'index.html'), 'utf8'));
for (const [name, page] of [['homepage', home], ['editions page', eds]]) {
  const hit = APP_FOLDERS.find((f) => page.includes(f));
  if (hit) throw new Error('the ' + name + ' names an app folder (' + hit + '); the public pages must not lead to a sign-in');
  if (/href="\/[^"]/.test(page)) throw new Error('the ' + name + ' links to a path on this domain');
}

/* the live .htaccess is kept in site-src/htaccess.txt (2026-10-26): the template that was here had fallen behind it (no password
   block from 15 Oct, no security rules from 25 Oct), so a rebuild would have taken both off the live site. Edit that file. */
const htaccess = fs.readFileSync(path.join(here, 'site-src', 'htaccess.txt'), 'utf8');
/* 8 Nov 2026: the site is OPEN since 30 Oct, so htaccess.txt is now the live open copy (no password; noindex only on non-marketing paths).
   Refuse a template that would lock it again or hide it from search. */
if (!/Strict-Transport-Security/.test(htaccess)) throw new Error('site-src/htaccess.txt lost the security rules');
if (/AuthUserFile/.test(htaccess)) throw new Error('site-src/htaccess.txt has a password block again: the site is open (30 Oct); a rebuild would lock it');
if (/^Header set X-Robots-Tag/m.test(htaccess)) throw new Error('site-src/htaccess.txt hides every page from search again');
fs.rmSync(path.join(here, 'site'), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'editions'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), home);
fs.writeFileSync(path.join(OUT, 'editions', 'index.html'), eds);
fs.writeFileSync(path.join(OUT, '.htaccess'), htaccess);
/* 2026-10-13: the booking page (demo/, PHP), the legal pages (build-legal.cjs) and the link-preview picture, from site-src/ */
const SRC = path.join(here, 'site-src'), EXTRA = ['demo', 'terms', 'terms-of-use', 'privacy', 'cancellation', 'og.png', 'shots', 'start', 'find'];   /* + start/ (checkout and welcome page, 2026-10-29), find/ (Find my app, 2026-10-30) */
for (const x of EXTRA) { if (!fs.existsSync(path.join(SRC, x))) throw new Error('site-src/' + x + ' is missing (run build-legal.cjs?)'); fs.cpSync(path.join(SRC, x), path.join(OUT, x), { recursive: true }); }
for (const d of EXTRA.filter((x) => !x.includes('.'))) for (const f of fs.readdirSync(path.join(OUT, d))) { const t = /\.(html|php)$/.test(f) ? fs.readFileSync(path.join(OUT, d, f), 'utf8') : ''; const hit = APP_FOLDERS.find((a) => t.includes(a)); if (hit) throw new Error(d + '/' + f + ' names an app folder (' + hit + ')'); }
/* 8 Nov 2026: the marketing pages were opened to search on 30 Oct (open-site.sh), but build-preview.cjs and build-legal.cjs still write
   a noindex meta, so every rebuild since quietly hid the homepage, demo, trades, terms and cancellation pages again. Strip it from the
   public pages here (checkout start/ and find/ stay noindex). */
const NOINDEX = /<meta name="robots" content="noindex, nofollow">\s*/g;
for (const rel of ['index.html', 'editions/index.html', 'demo/index.html', 'demo/index.php', 'terms/index.html', 'terms-of-use/index.html', 'privacy/index.html', 'cancellation/index.html']) {
  const p = path.join(OUT, rel); if (!fs.existsSync(p)) continue; const t = fs.readFileSync(p, 'utf8'); if (NOINDEX.test(t)) fs.writeFileSync(p, t.replace(NOINDEX, '')); NOINDEX.lastIndex = 0;
}
/* 20 Nov 2026 (Matthew: "Lets track traverse and sixfold analytics as well"): our own cookie-free visit counting on every public page,
   shared/site-analytics/v.js + c.php served from /sv/ (the collector's lib, config and data sit outside public_html in site-analytics/).
   Pages call window.sa('demo_booked' | 'checkout_start' | 'app_link_request') when a form finishes; see shared/site-analytics/lib.php. */
const SA = path.join(here, '..', '..', 'shared', 'site-analytics'), SV_TAG = '<script src="/sv/v.js" defer></script>';
fs.mkdirSync(path.join(OUT, 'sv'), { recursive: true });
for (const f of ['v.js', 'c.php']) fs.copyFileSync(path.join(SA, f), path.join(OUT, 'sv', f));
for (const rel of ['index.html', 'editions/index.html', 'demo/index.html', 'terms/index.html', 'terms-of-use/index.html', 'privacy/index.html', 'cancellation/index.html', 'start/index.html', 'start/welcome/index.html', 'find/index.html']) {
  const p = path.join(OUT, rel); const t = fs.readFileSync(p, 'utf8');
  if (t.includes(SV_TAG)) continue;
  if (t.split('</head>').length !== 2) throw new Error(rel + ': expected one </head> for the visit-counting script');
  fs.writeFileSync(p, t.replace('</head>', SV_TAG + '</head>'));
}
/* 29 Nov 2026 (Search Console: /favicon.ico 404; Matthew: "yes fix them"): the mark as real files at the top of the site (make-icons.cjs
   makes them from the homepage's own inline icon), and every page's head links the files instead of a data: icon, which Google Search
   can't use for the result favicon. */
const ICONS = ['favicon.ico', 'favicon.svg', 'icon-48.png', 'icon-192.png', 'apple-touch-icon.png'];
for (const f of ICONS) { const p = path.join(SRC, 'icons', f); if (!fs.existsSync(p)) throw new Error('site-src/icons/' + f + ' is missing (run make-icons.cjs)'); fs.copyFileSync(p, path.join(OUT, f)); }
const ICON_LINKS = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">';
for (const rel of ['index.html', 'editions/index.html', 'demo/index.html', 'terms/index.html', 'terms-of-use/index.html', 'privacy/index.html', 'cancellation/index.html', 'start/index.html', 'start/welcome/index.html', 'find/index.html']) {
  const p = path.join(OUT, rel); const t = fs.readFileSync(p, 'utf8');
  const n = (t.match(/<link rel="icon" href="data:image\/svg\+xml,[^"]*">/g) || []).length;
  if (n !== 1) throw new Error(rel + ': expected one inline icon link to replace, found ' + n);
  fs.writeFileSync(p, t.replace(/<link rel="icon" href="data:image\/svg\+xml,[^"]*">/, ICON_LINKS));
}
/* bsdtar (Windows' own tar) writes forward-slash zips; Compress-Archive's backslash paths do not extract on the host */
// 23 Nov: laptop or VM (bsdtar writes the same forward-slash zip)
execFileSync(process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'bsdtar', ['-a', '-c', '-f', path.join(here, 'site', 'extract-in-traverseplatforms-public_html.zip'), 'index.html', 'editions', '.htaccess', 'sv', ...ICONS, ...EXTRA], { cwd: OUT });
console.log('wrote site/public_html and site/extract-in-traverseplatforms-public_html.zip');
