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
/* 4 Dec 2026 (code review): Peak's Sponsorship Terms rules (3 Dec) were added to the built and live .htaccess but not to htaccess.txt, so the
   next rebuild and upload would have taken the Terms page and its short link (printed on signed agreements) off the air. They are in
   htaccess.txt now; refuse a template without them. */
if (!/RewriteRule \^sponsorship-terms-/.test(htaccess) || !/RewriteRule \^t\//.test(htaccess)) throw new Error("site-src/htaccess.txt lost Peak's Sponsorship Terms rules (links.peakpickleball.us)");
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
/* 29 Nov 2026 (code review): the three typefaces come from this site, not from Google. Every page waited on a stylesheet from
   fonts.googleapis.com and then on font files from a second Google server before its words settled; on a computer the Subscription
   agreement moved after first paint (layout shift 0.36) when the faces arrived. The same files (site-src/fonts/, Google's own latin and
   latin-ext woff2, SIL Open Font License) are served from /fonts/, declared in the page, and the two faces every page opens with are
   asked for early. Each page keeps exactly the families and weights its Google link named, so nothing looks different. */
const FONT_FILES = { 'Atkinson Hyperlegible': (w) => 'atkinson-' + w, 'Familjen Grotesk': () => 'familjen-var', 'JetBrains Mono': () => 'jetbrains-var' };
const RANGES = { 'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' };
const GOOGLE_FONTS = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\s*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\s*<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?([^"]+)">/;
function ownFonts(rel, html) {
  const m = GOOGLE_FONTS.exec(html);
  if (!m) throw new Error(rel + ': expected the Google Fonts links to replace with our own font files');
  const q = m[1].replace(/&amp;/g, '&'); if (!/(^|&)display=swap($|&)/.test(q)) throw new Error(rel + ': the font link is not display=swap');
  const faces = [], files = new Set();
  for (const part of q.split('&')) {
    const fm = /^family=([^:]+):wght@([\d;]+)$/.exec(part); if (!fm) { if (part !== 'display=swap') throw new Error(rel + ': a font request this build does not know: ' + part); continue; }
    const fam = fm[1].replace(/\+/g, ' '); if (!FONT_FILES[fam]) throw new Error(rel + ': no font files for ' + fam);
    for (const w of fm[2].split(';')) for (const sub of ['latin-ext', 'latin']) {
      const file = FONT_FILES[fam](w) + '-' + sub + '.woff2'; files.add(file);
      if (!fs.existsSync(path.join(SRC, 'fonts', file))) throw new Error('site-src/fonts/' + file + ' is missing');
      faces.push("@font-face{font-family:'" + fam + "';font-style:normal;font-weight:" + w + ';font-display:swap;src:url(/fonts/' + file + ") format('woff2');unicode-range:" + RANGES[sub] + '}');
    }
  }
  const early = ['atkinson-400-latin.woff2', 'familjen-var-latin.woff2'].filter((f) => files.has(f)).map((f) => '<link rel="preload" href="/fonts/' + f + '" as="font" type="font/woff2" crossorigin>').join('');
  const out = html.replace(GOOGLE_FONTS, () => early + '\n<style>' + faces.join('\n') + '</style>');
  if (/fonts\.(googleapis|gstatic)\.com/.test(out)) throw new Error(rel + ': a Google Fonts address is still on the page');
  return out;
}
/* 29 Nov 2026: a link to /demo/ or a legal page showed a blank card when shared (LinkedIn, Messages): only the homepage and the trades page
   carried the share tags. A public page without them gets the homepage's set, made from its OWN title, description and canonical address
   (no new words) and the same picture. Checkout and Find my app are not for sharing and stay without. */
function shareTags(rel, html) {
  if (/property="og:image"/.test(html)) return html;
  const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1], desc = (/<meta name="description" content="([^"]*)">/.exec(html) || [])[1], url = (/<link rel="canonical" href="([^"]*)">/.exec(html) || [])[1];
  if (!title || !desc || !url) throw new Error(rel + ': needs a title, a description and a canonical link for its share tags');
  const tags = '<meta property="og:type" content="website">\n<meta property="og:site_name" content="Traverse Platforms">\n<meta property="og:title" content="' + title.replace(/"/g, '&quot;') + '">\n<meta property="og:description" content="' + desc + '">\n<meta property="og:url" content="' + url + '">\n'
    + '<meta property="og:image" content="https://traverseplatforms.com/og.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">\n';
  return html.replace(/<link rel="canonical" href="[^"]*">\n?/, (x) => x + (x.endsWith('\n') ? '' : '\n') + tags);
}
const PUBLIC_PAGES = ['index.html', 'editions/index.html', 'demo/index.html', 'terms/index.html', 'terms-of-use/index.html', 'privacy/index.html', 'cancellation/index.html'];
fs.cpSync(path.join(SRC, 'fonts'), path.join(OUT, 'fonts'), { recursive: true });
for (const rel of [...PUBLIC_PAGES, 'start/index.html', 'start/welcome/index.html', 'find/index.html']) {
  const p = path.join(OUT, rel); let t = ownFonts(rel, fs.readFileSync(p, 'utf8'));
  if (PUBLIC_PAGES.includes(rel)) t = shareTags(rel, t);
  fs.writeFileSync(p, t);
}
/* bsdtar (Windows' own tar) writes forward-slash zips; Compress-Archive's backslash paths do not extract on the host */
// 23 Nov: laptop or VM (bsdtar writes the same forward-slash zip)
execFileSync(process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'bsdtar', ['-a', '-c', '-f', path.join(here, 'site', 'extract-in-traverseplatforms-public_html.zip'), 'index.html', 'editions', '.htaccess', 'sv', 'fonts', ...ICONS, ...EXTRA], { cwd: OUT });
console.log('wrote site/public_html and site/extract-in-traverseplatforms-public_html.zip');
