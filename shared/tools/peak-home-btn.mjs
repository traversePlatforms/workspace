// The Peak Home button (11 Dec 2026, Matthew: "Make sure each tab in the homepage has a button to bring them back to the home page and make
// sure its in the same spot across the board"). ONE look, ONE label, ONE spot: the first thing at the top left of the page's header bar, on
// every page a Peak home tile opens (the desk and its views, QR codes, Peak numbers, Review replies, Tours, Design studio, Peak contracts at a
// glance, Documents opened on Peak, Emails (Outbox automations) on the Peak workspace, Posts opened from Peak). Not in the website mock.
//
// This file is the source. Each page carries a copy of the CSS between the markers  /* peak-home-btn */ ... /* /peak-home-btn */  (a copy,
// not a linked file: Documents' CSP refuses outside styles and the pages live in four code trees) and the link
//   <a class="pk-home" href="<the Peak home>" aria-label="Back to the Peak home screen">INNER</a>
// where INNER is exactly the house icon and the word below. It is only a link: it opens nothing the person could not already open.
//
//   node shared/tools/peak-home-btn.mjs            check every page (exit 1 on a difference)
//   node shared/tools/peak-home-btn.mjs --write    copy the CSS below into every page's markers, then check
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LABEL = 'Back to the Peak home screen';
export const INNER = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span>';
/* fixed colours (Peak navy, cyan edge), so it looks the same on every header in light and dark; 44 px tall; the selector is strong enough to
   beat each page's own header link rules. No single quotes, dollar signs or backticks in here: Documents echoes it from a PHP string. */
export const CSS = [
  '/* peak-home-btn */',
  'a.pk-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#1F3D67;color:#fff;border:1.5px solid #23C5E2;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}',
  'a.pk-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}',
  'a.pk-home[href] span{display:inline;color:inherit;font:inherit}',
  'a.pk-home[href]:hover{background:#2a5286;color:#fff;text-decoration:none}',
  'a.pk-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #23C5E2}',
  'a.pk-home[hidden]{display:none!important}',
  '/* /peak-home-btn */',
].join('\n');

/* every page, and the Peak home its button must go to (as written in the source) */
const P = 'matthew/peak-pickleball-sponsorship/';
export const PAGES = [
  { file: P + 'app/index.html', href: 'home/' },              // the desk and every view in it (Sponsors, Expo leads, Hiring, proposals ...)
  { file: P + 'app/qr/index.html', href: '../home/' },
  { file: P + 'app/numbers/index.html', href: '../home/' },
  { file: P + 'app/reviews/index.html', href: '../home/' },
  { file: P + 'app/tours/index.html', href: '../home/' },
  { file: P + 'app/design/index.html', href: '../home/' },
  { file: P + 'peak-numbers/index.php', href: '<?= PN_DESK ?>home/', count: 2 },   // the sign-in gate and the page
  { file: 'assistant/docs/gate/index.php', href: '/peak-desk-28d38d/home/' },
  { file: 'assistant/outbox/public/index.php', href: 'https://traverseplatforms.com/peak-desk-28d38d/home/' },   // Emails: one page, Sending + Automations (12 Dec)
  { file: 'traverse/post-calendar/app/index.html', href: 'https://traverseplatforms.com/peak-desk-28d38d/home/' },
];
const RX = /\/\* peak-home-btn \*\/[\s\S]*?\/\* \/peak-home-btn \*\//g;

/** the problems with one page's source text ([] = fine) */
export function checkText(text, page) {
  const bad = [], css = text.match(RX) || [];
  if (css.length !== 1) bad.push('CSS markers found ' + css.length + ' times (want 1)');
  else if (css[0] !== CSS) bad.push('CSS differs from shared/tools/peak-home-btn.mjs');
  const links = [...text.matchAll(/<a class="pk-home"((?:\s[\w-]+(?:="[^"]*")?)*)>([\s\S]*?)<\/a>/g)];
  if (links.length !== (page.count || 1)) bad.push('Home links found ' + links.length + ' (want ' + (page.count || 1) + ')');
  for (const m of links) {
    const href = /\shref="([^"]*)"/.exec(m[1]);
    if (!href || href[1] !== page.href) bad.push('href ' + (href ? href[1] : 'missing') + ' (want ' + page.href + ')');
    if (!m[1].includes(' aria-label="' + LABEL + '"')) bad.push('aria-label missing');
    if (m[2] !== INNER) bad.push('icon or label differs');
  }
  return bad;
}
export function checkAll() {
  const out = [];
  for (const p of PAGES) { const bad = checkText(fs.readFileSync(path.join(REPO, p.file), 'utf8'), p); out.push({ file: p.file, bad }); }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--write')) for (const p of PAGES) {
    const f = path.join(REPO, p.file), t = fs.readFileSync(f, 'utf8'), n = t.replace(RX, () => CSS);
    if (n !== t) { fs.writeFileSync(f, n); console.log('  wrote CSS: ' + p.file); }
  }
  let fail = 0;
  for (const r of checkAll()) { console.log((r.bad.length ? 'FAIL ' : 'ok   ') + r.file + (r.bad.length ? ': ' + r.bad.join('; ') : '')); if (r.bad.length) fail++; }
  process.exit(fail ? 1 : 0);
}
