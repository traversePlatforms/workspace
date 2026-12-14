/* How-to guides with pictures (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures").
   One kit for every app's guide. Each app keeps its own sources in <app>/howto/: guide markdown, a shots script that seeds made-up data on
   a local copy and takes the pictures with this kit, and a build script. Nothing real is ever on screen.

     import { chrome, buildGuide } from '../../shared/howto/kit.mjs';

   chrome({ out })            headless Chrome over the DevTools protocol (no puppeteer): send, js, waitFor, size, shot, go, tap, close.
                              shot(name, { area, marks, pad, maxW }) crops to the area and draws orange boxes with numbers over marks.
   buildGuide({ md, out, title, kicker, forWho, brand })
                              markdown -> the company's look (band in its colour with its logo, steps, pictures with captions),
                              letter size, "Page N of M", the date, and a small "Documentation by Traverse" credit; prints with Chrome
                              and returns the page count. brand: { name, color, accent, logo (file), logoWhite (bool: whiten a dark logo),
                              mark ('traverse' uses the Traverse mark) }.
   Markdown extras: ![caption](shots/x.png) is a figure; a caption starting "Phone:" prints narrow; <div class="pair"> two figures side by
   side; > blockquote is a callout; a blockquote starting "Can't:" or "Only" is a warning box. */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, '../..'), KIT = join(REPO, 'shared/brand/traverse-pdf');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sharp = createRequire(join(REPO, 'package.json'))('sharp');
export const today = () => new Date().toLocaleDateString('en-GB', { timeZone: 'America/Denver', day: 'numeric', month: 'long', year: 'numeric' });

/* ---------------- Chrome ---------------- */
export async function chrome({ out = '.', dsf = 1.5 } = {}) {
  const port = 9300 + Math.floor(Math.random() * 600), dir = mkdtempSync(join(tmpdir(), 'howto-cdp-'));
  const proc = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
  let tg; for (let i = 0; i < 80 && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((y) => y.type === 'page'); } catch {} if (!tg) await sleep(200); }
  if (!tg) throw new Error('Chrome did not start');
  const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let k = 0; const pend = new Map(), errors = [];
  const send = (m, p = {}) => new Promise((res, rej) => { const i = ++k; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); if (m.id && pend.has(m.id)) { const q = pend.get(m.id); pend.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); } };
  const js = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n' + e.slice(0, 200)); return r.result?.value; };
  const waitFor = async (e, l, ms = 15000) => { for (let i = 0; i < ms; i += 150) { if (await js(e).catch(() => false)) return true; await sleep(150); } throw new Error('timeout: ' + l); };
  let cur = { w: 1280, h: 860, mob: false };
  const size = async (w, h, mob = false) => { cur = { w, h, mob }; await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : dsf, mobile: mob }); await send('Emulation.setTouchEmulationEnabled', mob ? { enabled: true, maxTouchPoints: 5 } : { enabled: false }); await sleep(300); };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
  await size(1280, 860);
  const go = async (url, ready = 'document.readyState==="complete"', wait = 800) => { await send('Page.navigate', { url }); await sleep(300); await waitFor(ready, 'load ' + url, 20000); await sleep(wait); await help(); };
  /* $q(sel, re): first element matching sel whose text matches re; $mark(list): orange boxes + numbers; $rect(els): their box */
  const HELP = `(()=>{window.$q=(s,re)=>[...document.querySelectorAll(s)].find(e=>(!re||re.test(e.textContent))&&e.getClientRects().length)||null;
window.$qa=(s,re)=>[...document.querySelectorAll(s)].filter(e=>(!re||re.test(e.textContent))&&e.getClientRects().length);
window.$mark=(L)=>{document.querySelectorAll('.howto-mk').forEach(e=>e.remove());const box=document.createElement('div');box.className='howto-mk';box.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:2147483645';document.body.appendChild(box);let miss=[];L.forEach((m,i)=>{const els=[].concat(m.el).filter(Boolean);if(!els.length){miss.push(m.n||i);return}
 let x1=1e9,y1=1e9,x2=-1e9,y2=-1e9;els.forEach(e=>{const r=e.getBoundingClientRect();x1=Math.min(x1,r.left);y1=Math.min(y1,r.top);x2=Math.max(x2,r.right);y2=Math.max(y2,r.bottom)});
 const p=m.pad==null?4:m.pad,b=document.createElement('div');b.className='howto-mk';b.style.cssText='position:absolute;box-sizing:border-box;pointer-events:none;border:3px solid #d6400c;border-radius:9px;box-shadow:0 0 0 2px rgba(255,255,255,.85);left:'+(x1-p-3)+'px;top:'+(y1-p-3)+'px;width:'+(x2-x1+2*p+6)+'px;height:'+(y2-y1+2*p+6)+'px';box.appendChild(b);
 if(m.n!=null){const c=document.createElement('div');c.className='howto-mk';c.textContent=m.n;const side=m.side||'tl';const cx=side.includes('r')?x2+p-2:x1-p-12,cy=side.includes('b')?y2+p-12:y1-p-14;
  c.style.cssText='position:absolute;pointer-events:none;width:26px;height:26px;border-radius:50%;background:#d6400c;color:#fff;font:800 15px/26px Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;left:'+Math.min(innerWidth-30,Math.max(3,cx-2))+'px;top:'+Math.max(3,cy)+'px';box.appendChild(c)}});return miss};
window.$rect=(L)=>{const els=[].concat(L).filter(Boolean);let x1=1e9,y1=1e9,x2=-1e9,y2=-1e9;els.forEach(e=>{const r=e.getBoundingClientRect();x1=Math.min(x1,r.left);y1=Math.min(y1,r.top);x2=Math.max(x2,r.right);y2=Math.max(y2,r.bottom)});return els.length?{x:x1,y:y1,w:x2-x1,h:y2-y1}:null};return 1})()`;
  const help = () => js(HELP).catch(() => 0);
  const tap = async (expr, wait = 700) => { await help(); const ok = await js(`(()=>{const e=${expr};if(!e)return false;e.click();return true})()`); if (!ok) throw new Error('nothing to tap: ' + expr); await sleep(wait); };
  const made = [];
  mkdirSync(out, { recursive: true });
  /* marks: [{ el: '<js giving an element or array>', n, pad, side }]; area: js giving the element(s) to crop to (default: the screen) */
  const shot = async (name, { marks = [], area, pad = 12, maxW = 1400, scroll = true, hide = [] } = {}) => {
    await help();
    if (hide.length) await js(`(()=>{${JSON.stringify(hide)}.forEach(s=>document.querySelectorAll(s).forEach(e=>{e.dataset.howtoHid=e.style.visibility;e.style.visibility='hidden'}));return 1})()`);
    if (area && scroll) { await js(`(()=>{const a=[].concat(${area}).filter(Boolean)[0];if(a)a.scrollIntoView({block:'start'});return 1})()`); await sleep(250); }
    const markJs = `$mark([${marks.map((m) => `{el:${m.el},n:${m.n == null ? 'null' : JSON.stringify(m.n)},pad:${m.pad == null ? 'null' : m.pad},side:${JSON.stringify(m.side || 'tl')}}`).join(',')}])`;
    const miss = await js(markJs);
    if (miss.length) throw new Error(name + ': marks not found ' + miss.join(','));
    let r = area ? await js(`$rect(${area})`) : null;
    if (area && !r) throw new Error(name + ': area not found');
    const vh0 = await js('innerHeight');
    if (r && r.y + r.h + pad > vh0) { /* grow the viewport so the whole area is on screen */
      await send('Emulation.setDeviceMetricsOverride', { width: cur.w, height: Math.ceil(r.y + r.h + pad + 20), deviceScaleFactor: cur.mob ? 2 : dsf, mobile: cur.mob }); await sleep(500); await help(); await js(markJs); r = await js(`$rect(${area})`); }
    const [vw, vh, dpr] = await js('[document.documentElement.clientWidth, innerHeight, devicePixelRatio]');
    if (!r) r = { x: 0, y: 0, w: vw, h: vh };
    const x0 = Math.max(0, r.x - pad), y0 = Math.max(0, r.y - pad), x1 = Math.min(vw, r.x + r.w + pad), y1 = Math.min(vh, r.y + r.h + pad);
    const png = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    const full = await sharp(png).metadata();
    const ext = { left: Math.round(x0 * dpr), top: Math.round(y0 * dpr), width: Math.min(full.width - Math.round(x0 * dpr), Math.round((x1 - x0) * dpr)), height: Math.min(full.height - Math.round(y0 * dpr), Math.round((y1 - y0) * dpr)) };
    let img = sharp(await sharp(png).extract(ext).toBuffer());
    await js(`(()=>{document.querySelectorAll('.howto-mk').forEach(e=>e.remove());document.querySelectorAll('[data-howto-hid]').forEach(e=>{e.style.visibility=e.dataset.howtoHid;delete e.dataset.howtoHid});return 1})()`).catch(() => 0);
    if (vh !== vh0 || cur.h !== vh) await size(cur.w, cur.h, cur.mob);
    if (ext.width > maxW) img = img.resize({ width: maxW });
    await img.png({ palette: true, quality: 90, compressionLevel: 9, effort: 8 }).toFile(join(out, name)); made.push(name); console.log('  ' + name);
  };
  const close = async () => { try { ws.close(); } catch {} try { proc.kill(); } catch {} await sleep(500); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} };
  return { send, js, waitFor, size, go, tap, shot, help, close, errors, made, setCookie: (c) => send('Network.setCookie', c), clearCookies: () => send('Network.clearBrowserCookies') };
}

/* run a list of [name, fn] shots, keep going past failures, report */
export async function runShots(list, only = []) {
  let failed = 0;
  for (const [name, fn] of list) {
    if (only.length && !only.some((o) => name.includes(o))) continue;
    try { await fn(); } catch (e) { failed++; console.log('  FAILED ' + name + ': ' + String(e.message).split('\n')[0]); }
  }
  return failed;
}

/* ---------------- the PDF ---------------- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const dataUri = (f) => `data:${{ '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[extname(f).toLowerCase()] || 'application/octet-stream'};base64,${readFileSync(f).toString('base64')}`;

/* Contents (14 Dec 2026, Matthew: "with the how to pdf can we make it so that theres a table of contents for each of them").
   Every ## section, with the page it starts on, each a link; tocDepth 3 adds ### headings and a paragraph that is only bold words
   ("**From a card**") under their section. The page numbers come from the printed PDF itself: print, read where each link lands
   (pdf-links.py, pypdf), print again with those numbers, until they agree. tocPage: true = the contents get page 1 to themselves,
   false = they sit under the title, 'auto' = their own page when the guide runs to 8 pages or more. The same entries become PDF bookmarks. */
const TOC_OWN_PAGE_AT = 8;
const stripTags = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
function addAnchors(body, depth) {
  const items = []; let n = 0, sec = null;
  body = body.replace(/<h([23])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>|<p><strong>([^<]+)<\/strong><\/p>/g, (m, lv, inner, bold) => {
    const id = 's-' + (++n);
    if (lv === '2') { sec = { id, html: stripTags(inner), kids: [] }; items.push(sec); return `<h2 id="${id}">${inner}</h2>`; }
    if (depth < 3 || !sec) { n--; return m; }
    if (lv === '3') { sec.kids.push({ id, html: stripTags(inner) }); return `<h3 id="${id}">${inner}</h3>`; }
    sec.kids.push({ id, html: stripTags(bold).replace(/[.:]$/, '') }); return `<p id="${id}"><strong>${bold}</strong></p>`;
  });
  return { body, items };
}
function tocHtml(items, pages, own) {
  const row = (it, cls) => `<li class="${cls}"><a href="#${it.id}"><span class="tx">${it.html}</span><span class="ld"></span><span class="pg">${pages[it.id] || '00'}</span></a></li>`;
  return `<nav class="toc${own ? ' own' : ''}"><div class="toc-t">Contents</div><ol>${items.map((s) => row(s, 'l2') + (s.kids.length ? `<li class="sub"><ol>${s.kids.map((k) => row(k, 'l3')).join('')}</ol></li>` : '')).join('')}</ol></nav>`;
}
const TOC_CSS = `.toc{background:var(--pale);border:1px solid #c9d7ea;border-radius:8px;padding:8px 14px 9px;margin:4px 0 14px;break-inside:avoid}
.toc-t{font:700 8pt 'Familjen Grotesk';letter-spacing:.16em;text-transform:uppercase;color:var(--flag);margin-bottom:3px}
.toc ol{list-style:none;margin:0;padding:0}.toc li{margin:0}
.toc a{display:flex;align-items:baseline;color:var(--ink);padding:1.5px 0}
.toc li.l2>a{font:700 10.4pt 'Familjen Grotesk';color:var(--navy)}
.toc li.l3>a{font-size:9.6pt;padding:0.5px 0 0.5px 18px;color:var(--ink)}
.toc .ld{flex:1 1 auto;border-bottom:1.2px dotted #9aa8ba;margin:0 6px;transform:translateY(-3px);min-width:16px}
.toc .pg{font-variant-numeric:tabular-nums;min-width:1.4em;text-align:right}
.toc.own{break-after:page;padding:12px 18px 14px;margin-top:10px}
.toc.own .toc-t{font-size:9pt;margin-bottom:6px}
.toc.own li.l2>a{font-size:11.6pt;padding:4px 0}
.toc.own li.l3>a{font-size:10pt;padding:1px 0 1px 20px}
.toc.own li.sub{margin-bottom:4px}`;

export async function buildGuide({ md, out, title, kicker = '', forWho = '', brand = {}, date = today(), toc = true, tocDepth = 2, tocPage = 'auto' }) {
  const { marked } = await import(join(homedir(), 'jarvis/tools/md2pdf/node_modules/marked/lib/marked.esm.js'));
  const base = dirname(resolve(md));
  let src = readFileSync(md, 'utf8');
  const h1 = title || (src.match(/^# (.+)$/m) || [])[1] || 'How to use';
  src = src.replace(/^# .+\n/m, '');
  const B = { color: '#13294b', accent: '#d6400c', name: 'Traverse', ...brand };
  let body = marked.parse(src);
  /* pictures -> figures (inlined); "Phone:" captions print narrow */
  body = body.replace(/<p>\s*(<img [^>]+>)\s*<\/p>/g, '$1').replace(/<img src="([^"]+)" alt="([^"]*)"\s*\/?>/g, (_, s, alt) => {
    const f = resolve(base, s); if (!existsSync(f)) throw new Error('missing picture ' + s);
    const phone = /^Phone:/i.test(alt);
    return `<figure class="${phone ? 'ph' : ''}"><img src="${dataUri(f)}" alt=""><figcaption>${alt}</figcaption></figure>`;
  });
  body = body.replace(/<blockquote>\s*<p>(Can(?:&#39;|')t:|Only )/g, '<blockquote class="warn"><p>$1');
  const A = toc ? addAnchors(body, tocDepth) : { body, items: [] };
  body = A.body;
  const css = readFileSync(join(KIT, 'traverse-pdf.css'), 'utf8').replace(/url\('fonts\/([^']+\.woff2)'\)/g, (_, f) => `url('data:font/woff2;base64,${readFileSync(join(KIT, 'fonts', f)).toString('base64')}')`)
    .replace('--navy:#13294b', '--navy:' + B.color).replace('--flag:#d6400c', '--flag:' + B.accent);
  const logo = B.mark === 'traverse' ? readFileSync(join(KIT, 'traverse-mark-reverse.svg'), 'utf8').trim().replace('<svg', '<svg class="mk"') + `<span class="tv-wm">${esc(B.name)}</span>`
    : B.logo ? `<img class="lg${B.logoWhite ? ' wh' : ''}" src="${dataUri(resolve(B.logo))}" alt="${esc(B.name)}">` + (B.wordmark ? `<span class="tv-wm">${esc(B.wordmark)}</span>` : '') : `<span class="tv-wm">${esc(B.name)}</span>`;
  const tvMark = readFileSync(join(KIT, 'traverse-mark-color.svg'), 'utf8').trim();
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(h1)}</title><style>${css}
@page{size:Letter;margin:0.5in 0 0.62in}@page:first{margin-top:0}
.tv-brand img.lg{height:34px;width:auto;max-width:3.2in;object-fit:contain}.tv-brand img.wh{filter:brightness(0) invert(1)}.tv-brand svg.mk{width:30px;height:30px}
.tv-kicker{color:${B.kicker || '#ffd2bf'}}
h2{break-after:avoid;margin-top:18px}h3{break-after:avoid}h2+p,h3+p{break-before:avoid}
ol{padding-left:22px;margin:4px 0 8px}ol>li{margin:3px 0}li>p{margin:2px 0}
figure{margin:8px 0 14px;break-inside:avoid;page-break-inside:avoid;text-align:left}
figure img{display:block;max-width:100%;max-height:6.6in;width:auto;height:auto;border:1px solid #d5dbe3;border-radius:6px}
figure.ph img{max-width:2.6in;max-height:5.6in}
figcaption{font-size:8.8pt;color:#4a5563;margin-top:4px}
.pair{display:flex;gap:16px;align-items:flex-start;break-inside:avoid}.pair figure{flex:1 1 0;min-width:0}.pair figure.ph{flex:0 0 2.6in}
blockquote{background:var(--pale);border:1px solid #c9d7ea;border-left:5px solid var(--flag);border-radius:8px;padding:6px 12px;margin:8px 0 12px;break-inside:avoid}
blockquote.warn{background:#fff4ee;border-color:#f3c7b3;border-left-color:#b3261e}
blockquote p{margin:3px 0}
code{background:#eef1f5;padding:1px 4px;border-radius:3px;font-size:.9em}
.credit{margin-top:20px;padding-top:8px;border-top:1px solid var(--line);font-size:8pt;color:var(--soft);display:flex;align-items:center;gap:5px;break-inside:avoid}.credit svg{height:11px;width:auto}
${A.items.length ? TOC_CSS : ''}
</style></head><body>
<header class="tv-top"><div><div class="tv-brand">${logo}</div>${kicker ? `<div class="tv-kicker">${esc(kicker)}</div>` : ''}<h1>${esc(h1)}</h1></div>
<div class="tv-meta">${forWho ? `<b>${esc(forWho)}</b>` : ''}${esc(date)}</div></header><div class="tv-bar"></div>
<!--TOC-->
${body}
<div class="credit">Documentation by ${tvMark}<b>Traverse</b></div>
</body></html>`;
  const htmlOut = out.replace(/\.pdf$/i, '.html');
  const foot = `<div style="width:100%;font:7.5pt Arial,sans-serif;color:#6b7785;padding:0 0.6in;display:flex;justify-content:space-between"><span>${esc(h1)} · ${esc(date)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
  /* print with page numbers in the footer */
  const print = async (page) => {
    writeFileSync(htmlOut, page);
    const c = await chrome();
    try {
      await c.go('file://' + resolve(htmlOut), 'document.readyState==="complete"&&document.fonts.status==="loaded"', 400);
      const r = await c.send('Page.printToPDF', { paperWidth: 8.5, paperHeight: 11, printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: foot, marginTop: 0.5, marginBottom: 0.62 });
      writeFileSync(out, Buffer.from(r.data, 'base64'));
    } finally { await c.close(); }
  };
  const linksOf = (extra = []) => { const r = spawnSync('python3', [join(HERE, 'pdf-links.py'), out, ...extra], { encoding: 'utf8' }); if (r.status) throw new Error('pdf-links.py: ' + r.stderr); return JSON.parse(r.stdout); };
  let pages;
  if (!A.items.length) { await print(html.replace('<!--TOC-->', '')); pages = linksOf().pages; }
  else {
    const all = A.items.flatMap((s) => [s, ...s.kids]);
    let own = tocPage === true, at = {}, done = false;
    for (let pass = 1; pass <= 6 && !done; pass++) {
      await print(html.replace('<!--TOC-->', tocHtml(A.items, at, own)));
      const L = linksOf(), got = {};
      for (const l of L.links) if (l.dest && l.target && all.some((x) => x.id === l.dest)) got[l.dest] = l.target;
      const miss = all.filter((x) => !got[x.id]);
      if (miss.length) throw new Error(out + ': contents links not found for ' + miss.map((x) => x.html).join(', '));
      if (tocPage === 'auto' && !own && L.pages >= TOC_OWN_PAGE_AT) { own = true; at = {}; continue; }
      done = all.every((x) => String(at[x.id]) === String(got[x.id]));
      at = got; pages = L.pages;
    }
    if (!done) throw new Error(out + ': contents page numbers did not settle');
    /* bookmarks: the same entries */
    const ol = join(mkdtempSync(join(tmpdir(), 'howto-ol-')), 'ol.json');
    writeFileSync(ol, JSON.stringify(A.items.map((s) => ({ title: s.html.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), page: at[s.id], kids: s.kids.map((k) => ({ title: k.html.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), page: at[k.id] })) }))));
    const L = linksOf(['--outline', ol]); rmSync(dirname(ol), { recursive: true, force: true });
    const bad = all.filter((x) => !L.links.some((l) => l.dest === x.id && l.target === at[x.id]));
    if (bad.length) throw new Error(out + ': after bookmarks, links lost for ' + bad.map((x) => x.html).join(', '));
    console.log(`  contents: ${A.items.length} sections${all.length > A.items.length ? ', ' + (all.length - A.items.length) + ' sub-entries' : ''}, ${own ? 'own page' : 'under the title'}; ` + A.items.map((s) => s.html.replace(/^(\d+)\..*/, '$1') + '→' + at[s.id]).join(' '));
  }
  console.log(`${out} (${pages} pages)`);
  return pages;
}
