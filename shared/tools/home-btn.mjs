// The Home button for the Traverse homes (12 Dec 2026, Matthew: "No ability to go back on traverse-site stats or prospects or any of the
// traverse home page buttons"; "all these back and home buttons i am referring to come from me opening the homepages from jarvis").
// The same button as the Peak one (shared/tools/peak-home-btn.mjs): same size, house icon and word, first thing at the top left of the page's
// header bar, on every page a tile of the Traverse home (/home-bb5624/), Traverse's tools (traverse/), Sixfold's home (sixfold/) or Surge's
// home (surge/) opens. Its colours follow the home it goes back to (Traverse navy and orange; Sixfold pine and ember; Surge black and green:
// data-co). It is a plain same-window link, so inside J.A.R.V.I.S.'s panel (an iframe) it goes back to the home in that same panel.
//
// Who sees it:
//   - pages only Matthew signs in to (Site stats, Documents): always, going to the home of the site or company shown (set by the server)
//   - apps other people use too (Prospects, Emails, Posts, the Hiring desk, the Sixfold 365 app): only in a browser tab that opened a Traverse
//     home: each home (assistant/home/home.js) keeps its own address in sessionStorage "tv.home", and the JS below shows the button going back
//     to that home. Staff never open the homes, so they never see it.
//
// Each page carries a copy of the CSS between  /* tv-home-btn */ ... /* /tv-home-btn */  and the link
//   <a class="tv-home" ... aria-label="Back to the home screen">INNER</a>
// and, where the button is shown from the browser, the JS between  /* tv-home-js */ ... /* /tv-home-js */  (window.tvHomeShow(): shows
// #tvhome when this tab came from a home; returns true if it did).
//
//   node shared/tools/home-btn.mjs            check every page (exit 1 on a difference)
//   node shared/tools/home-btn.mjs --write    copy the CSS and JS below into every page's markers, then check
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LABEL = 'Back to the home screen';
export const INNER = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg><span>Home</span>';
/* the Peak button's own metrics; fixed colours per home. No single quotes, dollar signs or backticks: PHP strings and JS templates carry it. */
export const CSS = [
  '/* tv-home-btn */',
  'a.tv-home[href]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;flex:none;order:-1;margin:0;min-height:44px;min-width:44px;padding:0 15px 0 12px;border-radius:12px;background:#13294b;color:#fff;border:1.5px solid #d6400c;font:700 15px/1 Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:0;text-decoration:none;text-transform:none;white-space:nowrap;cursor:pointer;opacity:1;box-shadow:none;-webkit-tap-highlight-color:transparent}',
  'a.tv-home[href] svg{width:20px;height:20px;flex:none;display:block;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}',
  'a.tv-home[href] span{display:inline;color:inherit;font:inherit}',
  'a.tv-home[href]:hover{background:#1d3a66;color:#fff;text-decoration:none}',
  'a.tv-home[href][data-co=sixfold]{background:#0E1512;border-color:#E4703A}a.tv-home[href][data-co=sixfold]:hover{background:#1F2A25}',
  'a.tv-home[href][data-co=surge]{background:#0a0a0a;border-color:#4abe4a}a.tv-home[href][data-co=surge]:hover{background:#1f1f1f}',
  'a.tv-home[href]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #d6400c}',
  'a.tv-home[hidden]{display:none!important}',
  '/* /tv-home-btn */',
].join('\n');
/* shows #tvhome (hidden in the page) when this tab opened a Traverse home; the address must be one of the four homes */
export const JS = '/* tv-home-js */window.tvHomeShow=function(){var a=document.getElementById("tvhome");if(!a)return false;var h="";try{h=sessionStorage.getItem("tv.home")||""}catch(e){}'
  + 'var m=/^\\/home-bb5624\\/(?:(traverse|sixfold|surge)\\/)?$/.exec(h);if(!m){a.hidden=true;return false}a.href=h;a.setAttribute("data-co",m[1]||"traverse");a.hidden=false;return true};/* /tv-home-js */';

/* every page; js: carries the JS block; count: links in the source */
export const PAGES = [
  { file: 'shared/site-analytics/stats.php' },                          // Site stats: the server picks the home (Traverse site or Sixfold 365)
  { file: 'assistant/docs/gate/index.php' },                            // Documents: by company (Personal = the Traverse home); Peak keeps its own
  { file: 'traverse/prospect-desk/app/index.html', js: true },          // Prospects
  { file: 'assistant/outbox/public/index.php', js: true },              // Emails (Traverse, Sixfold, Surge apps; not Peak's Outbox)
  { file: 'assistant/outbox/auto/public/index.php', js: true },         // Emails > Automations (not on the Peak workspace)
  { file: 'traverse/post-calendar/app/index.html', js: true },          // Posts (not when the Peak button shows)
  { file: 'matthew/hiring-system/app/index.html', js: true },           // Surge's Hiring desk
  { file: 'traverse/app/summit-de59ae83/index.html', js: true },        // the Sixfold 365 app: in its top bar on every screen, Sixfold's page only
  { file: 'assistant/home/traverse/index.html', css: 'assistant/home/home.css' },   // the three company homes: back to the main Traverse home
  { file: 'assistant/home/sixfold/index.html', css: 'assistant/home/home.css' },
  { file: 'assistant/home/surge/index.html', css: 'assistant/home/home.css' },
  { file: 'assistant/home/connections/index.php', css: 'assistant/home/home.css' },   // Connections (12 Dec): back to the main Traverse home
];
export const CSS_FILES = ['assistant/home/home.css'];
const RX = /\/\* tv-home-btn \*\/[\s\S]*?\/\* \/tv-home-btn \*\//g;
const RXJ = /\/\* tv-home-js \*\/[\s\S]*?\/\* \/tv-home-js \*\//g;

/** the problems with one page's source text ([] = fine) */
export function checkText(text, page) {
  const bad = [], css = (page.css ? fs.readFileSync(path.join(REPO, page.css), 'utf8') : text).match(RX) || [], js = text.match(RXJ) || [];
  if (css.length !== 1) bad.push('CSS markers found ' + css.length + ' times (want 1)');
  else if (css[0] !== CSS) bad.push('CSS differs from shared/tools/home-btn.mjs');
  if (page.js) { if (js.length !== 1) bad.push('JS markers found ' + js.length + ' times (want 1)'); else if (js[0] !== JS) bad.push('JS differs from shared/tools/home-btn.mjs'); }
  const links = [...text.matchAll(/<a class="tv-home"((?:\s[\w-]+(?:="[^"]*")?)*)>([\s\S]*?)<\/a>/g)];
  if (links.length < 1) bad.push('no Home link');
  for (const m of links) {
    if (!m[1].includes(' aria-label="' + LABEL + '"')) bad.push('aria-label missing');
    if (m[2] !== INNER) bad.push('icon or label differs');
  }
  return bad;
}
export function checkAll() {
  return PAGES.map(p => ({ file: p.file, bad: checkText(fs.readFileSync(path.join(REPO, p.file), 'utf8'), p) }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--write')) for (const p of [...PAGES.filter(p => !p.css), ...CSS_FILES.map(file => ({ file }))]) {
    const f = path.join(REPO, p.file), t = fs.readFileSync(f, 'utf8'), n = t.replace(RX, () => CSS).replace(RXJ, () => JS);
    if (n !== t) { fs.writeFileSync(f, n); console.log('  wrote: ' + p.file); }
  }
  let fail = 0;
  for (const r of checkAll()) { console.log((r.bad.length ? 'FAIL ' : 'ok   ') + r.file + (r.bad.length ? ': ' + r.bad.join('; ') : '')); if (r.bad.length) fail++; }
  process.exit(fail ? 1 : 0);
}
