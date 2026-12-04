/* Surge: week of Mon 7 Dec 2026, three posts, Mon / Wed / Fri 9:00 am MT (DRAFTS ONLY: nothing posted or scheduled).
   Three 1080 x 1350 images in layout B, the Surge look since 27 Oct (copied from ../november-2026/build-november.mjs):
     1 Mon 7 Dec  short story (5 Steps, step 2: WWW + KISS)   photo: website trainer-whiteboard.jpg (trainer at a blank board)
     2 Wed 9 Dec  ask directly (Flynn & Lake 2008; Bohns & Roghanizad 2021)   brand text card, no photo
     3 Fri 11 Dec what the job is (field sales, plainly)       photo: website morning-block.jpg (paired practice, standing)
   Photos are the live website's own (surge/website/build/assets/img), already swept for client gear by the 29 Sep review.
   Linux / the cloud computer: Chrome at /usr/bin/google-chrome (CHROME env to override).
     node build-week.mjs [--only 2]                                                                                         */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, 'posts'), TMP = join(HERE, '.render');
for (const d of [OUT, TMP]) mkdirSync(d, { recursive: true });
const IMG = resolve(HERE, '../../website/build/assets/img');
const KIT = pathToFileURL(resolve(HERE, '../visual-set-2026-09-14')).href;
const CHROME = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const CALL = { left: 'Talk to us', right: '(720) 719-5495' }, APPLY = { left: 'Apply online', right: 'surgeftw.com/careers' };
const SITE = { left: 'Outsourced sales & marketing', right: 'surgeftw.com' };

const POSTS = [
  { n: 1, date: 'Mon 7 Dec', slug: 'short-story', photo: 'trainer-whiteboard.jpg', pos: '50% 40%', foot: CALL, accent: 'come first.',
    kicker: 'What we teach', head: 'Who, what and why come first.',
    sub: 'Step two of how we teach a conversation: who we are, what we are doing, why. Short and simple.' },
  { n: 2, date: 'Wed 9 Dec', slug: 'ask-directly', kind: 'quote', foot: SITE, accent: 'than they get.',
    kicker: 'The research', head: 'People expect more no\u2019s than they get.',
    quote: 'People underestimated by as much as 50%', quoteAccent: 'the likelihood that others would agree.', qsrc: 'Flynn & Lake, Journal of Personality and Social Psychology, 2008 (abstract)', qsize: 72,
    sub: 'Asked directly, people agreed far more often than the askers predicted. In person did best.' },
  { n: 3, date: 'Fri 11 Dec', slug: 'what-the-job-is', photo: 'morning-block.jpg', pos: '30% 60%', foot: APPLY, accent: 'field sales.',
    kicker: 'Now hiring', head: 'The job, plainly: field sales.',
    sub: 'Doors, phones and events. Trained before you start, coached once you do.' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fileName = (p) => `surge-dec07-${p.n}-${p.slug}.png`;
function twoTone(text, accent) {
  const h = esc(text), a = accent ? esc(accent) : '', cut = a && h.endsWith(a) ? h.length - a.length : h.length;
  return h.slice(0, cut) + (cut < h.length ? '<em>' + h.slice(cut) + '</em>' : '');
}
function pageB(p) {
  const media = p.kind === 'quote'
    ? `<div class="pic quote"><span class="qm">\u201c</span><p>${esc(p.quote)}<br><em>${esc(p.quoteAccent)}</em></p><span class="qsrc">${esc(p.qsrc)}</span></div>`
    : `<div class="pic" style="background:url('${pathToFileURL(join(IMG, p.photo)).href}') ${p.pos}/cover"></div>`;
  return `<!doctype html><html><head><meta charset="utf-8">
  <link rel="stylesheet" href="${KIT}/_fonts.css"><link rel="stylesheet" href="${KIT}/_logo.css"><style>
  * { box-sizing: border-box; margin: 0; } html, body { width: 1080px; height: 1350px; overflow: hidden; background: #0a0a0a; color: #f5f5f5; }
  .top { position: absolute; top: 0; left: 64px; right: 64px; height: 150px; display: flex; align-items: center; justify-content: space-between; }
  .top .wordmark { width: 210px; height: 58px; background: #fff; }
  .tag { font: 700 24px Archivo, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #4abe4a; border: 2.5px solid #4abe4a; border-radius: 999px; padding: 12px 24px; }
  .pic { position: absolute; top: 150px; left: 64px; right: 64px; height: 690px; }
  .pic.quote { background: #121613; border: 2px solid #1f2621; padding: 70px 72px; display: flex; flex-direction: column; justify-content: center; }
  .pic.quote .qm { position: absolute; top: 28px; left: 56px; font: 400 260px/1 Anton, sans-serif; color: #4abe4a; opacity: .9; }
  .pic.quote p { font: 400 ${p.qsize || 86}px/1.04 Anton, 'Bahnschrift Condensed', sans-serif; text-transform: uppercase; color: #f5f5f5; margin-top: 70px; }
  .pic.quote p em { font-style: normal; color: #4abe4a; }
  .pic.quote .qsrc { position: absolute; bottom: 40px; left: 72px; right: 72px; font: 700 20px Archivo, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #8d968f; }
  .rule { position: absolute; top: 840px; left: 64px; width: 220px; height: 10px; background: #4abe4a; }
  .panel { position: absolute; top: 884px; left: 64px; right: 64px; bottom: 52px; display: flex; flex-direction: column; }
  h1 { font: 400 ${p.head.length > 34 ? 80 : 90}px/1.02 Anton, 'Bahnschrift Condensed', sans-serif; text-transform: uppercase; letter-spacing: .005em; margin-bottom: 20px; }
  h1 em { font-style: normal; color: #4abe4a; }
  .sub { font: 500 31px/1.38 Archivo, sans-serif; color: #cfd3d0; max-width: 930px; }
  .foot { margin-top: auto; display: flex; justify-content: space-between; align-items: baseline; border-top: 2px solid #2b2f2c; padding-top: 18px; font: 600 28px Archivo, sans-serif; color: #cfd3d0; }
  .foot b { font: 400 42px Anton, sans-serif; color: #4abe4a; letter-spacing: .02em; }
</style></head><body>
  <div class="top"><i class="wordmark"></i><span class="tag">${esc(p.kicker)}</span></div>
  ${media}<div class="rule"></div>
  <div class="panel"><h1>${twoTone(p.head, p.accent)}</h1><div class="sub">${esc(p.sub)}</div>
    <div class="foot"><span>${esc(p.foot.left)}</span><b>${esc(p.foot.right)}</b></div></div>
</body></html>`;
}
function shoot(html, png, w = 1080, hgt = 1350) {
  const file = join(TMP, png.split(/[\\/]/).pop().replace(/\.png$/, '.html'));
  writeFileSync(file, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${w},${hgt}`,
    `--screenshot=${png}`, '--virtual-time-budget=5000', pathToFileURL(file).href], { stdio: 'ignore' });
}
const only = (() => { const i = process.argv.indexOf('--only'); return i > 0 ? +process.argv[i + 1] : 0; })();
for (const p of POSTS) {
  if (only && p.n !== only) continue;
  const png = join(OUT, fileName(p)); shoot(pageB(p), png); console.log(`post ${p.n} (${p.date}): ${png}`);
}
