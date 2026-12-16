/* Peak website mock: review mode (15 Dec 2026). Matthew: "make a website editor in a sense that I can give cammie my mock website and she can
   make edits on the pages them self whether its highlighting things and making notations or crossing out stuff that doesnt belong, requesting
   changes and color palletts whatever pretty much the works".

   Added to each page by gate.php only when review mode is on (data-* on this script tag: mode, base, who, name, role, token). Vanilla JS, no
   build step, nothing from outside. The tools (toolbar, panel, forms) live in a shadow root so the site's CSS can't touch them; marks drawn in
   the page use review.css. Every bit of text from the store goes in with textContent, never as HTML.

   Marks: highlight / strike (cross out) / replace (suggest wording) are anchored by a text quote (exact + 32 characters either side, whitespace
   collapsed) with a CSS path to narrow it; pin and element marks by a CSS path (pins also keep where in the element they sit); palette marks
   are a site palette (the site's --custom properties) or one element's colour. A mark that can't be found any more stays in the panel. */
(() => {
  'use strict';
  const S = document.currentScript;
  if (!S || window.__pmr) return; window.__pmr = 1;
  const C = S.dataset; const BASE = C.base || '/'; const API = BASE + '?review-api=1';
  const OWNER = C.role === 'owner';

  /* ---------- tiny helpers ---------- */
  const h = (tag, a = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(a)) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'html') e.innerHTML = v; /* static markup from this file only */ else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
    return e;
  };
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const when = (u) => fmt.format(new Date(u * 1000));
  const TYPE = { highlight: 'Highlight', strike: 'Cross out', replace: 'New wording', pin: 'Pinned note', element: 'Request', palette: 'Colours', note: 'Page note' };
  const ACTION = { remove: 'Remove this', image: 'Change this image', move: 'Move this', other: 'Change this' };
  const STATUS = { open: 'Open', done: 'Done', wont: "Won't do" };
  const HL = { yellow: '#FFDD33', green: '#66DD88', pink: '#FF80BF', blue: '#23C5E2' };
  const ROLES = [['--cyan', 'Accent', 'Peak Cyan'], ['--navy', 'Primary', 'Peak Navy'], ['--black', 'Text', 'Peak Black'], ['--dgray', 'Dark grey', 'Peak Dark Gray'],
    ['--mgray', 'Mid grey', 'Peak Medium Gray'], ['--lgray', 'Light grey', 'Peak Light Gray'], ['--tint', 'Light tint', 'Cyan tint'], ['--white', 'Background', 'White']];

  function pageKey() {
    let rel = decodeURIComponent(location.pathname).slice(BASE.length) || 'index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    if (rel === 'coming-soon.html') { const p = new URLSearchParams(location.search).get('p'); if (p && /^[a-z0-9-]{1,40}$/.test(p)) rel += '?p=' + p; }
    return rel;
  }
  const PAGE = pageKey(); const PAGE_FILE = PAGE.replace(/\?.*$/, '');

  async function api(body) {
    const r = await fetch(API, {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Review-Token': C.token }, body: JSON.stringify(body),
    });
    let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ }
    if (!r.ok) throw new Error(j.error || 'Could not reach the server (' + r.status + '). Try again.');
    return j;
  }

  /* ---------- the "Review" pill (Matthew, review mode off) ---------- */
  if (C.mode === 'pill') {
    const host = h('div', { id: 'pmr-host', class: 'pmr-x' }); const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>a{position:fixed;left:12px;bottom:84px;z-index:2147483000;font:700 13px/1 Arial,Helvetica,sans-serif;color:#7ee4f5;background:#0b1a2e;'
      + 'border:1px solid #23C5E2;border-radius:999px;padding:10px 14px;text-decoration:none;opacity:.8;box-shadow:0 4px 14px rgba(0,0,0,.3)}a:hover,a:focus{opacity:1}'
      + 'a:focus-visible{outline:3px solid #23C5E2;outline-offset:2px}</style>';
    const u = new URL(location.href); u.searchParams.set('review', '1');
    sr.append(h('a', { href: u.pathname + u.search, text: 'Review', 'aria-label': 'Turn review mode on' }));
    document.body.append(host); return;
  }

  /* ---------- state ---------- */
  let store = { marks: [], done: {}, pages: [], people: [], rev: -1 };
  const anchored = new Map();   // id -> { els: [elements in page], ok: bool, hidden: bool }
  let mode = null;              // null | 'highlight' | 'strike' | 'replace' | 'pin' | 'element' | 'pick-colour'
  let lastRange = null, lastRangeAt = 0;
  let previewVars = null;       // { '--cyan': '#...' } applied to :root
  const previewEls = new Map(); // element -> [prop, old inline value]
  let panelTab = 'page'; let fStatus = 'open'; let fWho = 'all';
  let openItem = null;          // mark id whose reply box is open

  /* ---------- the tool layer ---------- */
  document.body.classList.add('pmr-on');
  const layer = h('div', { id: 'pmr-layer', class: 'pmr-x', 'aria-hidden': 'false' });
  const hover = h('div', { class: 'pmr-hover', hidden: true }, h('span'));
  layer.append(hover);
  const host = h('div', { id: 'pmr-host', class: 'pmr-x' });
  const sr = host.attachShadow({ mode: 'open' });
  document.body.append(layer, host);

  const ICON = {
    highlight: '<path d="M4 20h16M7 15l7-11 4 3-7 11H7z"/>', strike: '<path d="M4 12h16M7 7c0-2 2-3 5-3s4 1 5 2M17 17c0 2-2 3-5 3s-4-1-5-2"/>',
    replace: '<path d="M4 7h9M4 12h6M14 16l3 3 4-8M4 17h6"/>', pin: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    element: '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/><path d="M9 12h6"/>',
    palette: '<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1.3"/><circle cx="14" cy="9" r="1.3"/><circle cx="15" cy="14" r="1.3"/>',
    note: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 11h6M9 15h6"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    done: '<path d="M5 12l5 5 9-10"/>', next: '<path d="M5 12h13M13 6l6 6-6 6"/>', hide: '<path d="M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6z"/><path d="M4 4l16 16"/>',
    min: '<path d="M6 12h12"/>',
  };
  const ico = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[k] + '</svg>';

  sr.innerHTML = `<style>
:host{all:initial}
*{box-sizing:border-box}
.ui{font:15px/1.4 Arial,Helvetica,sans-serif;color:#e8f1f8;-webkit-text-size-adjust:100%}
button,select,input,textarea{font:inherit;color:inherit}
button{cursor:pointer}
:focus-visible{outline:3px solid #23C5E2;outline-offset:2px}
svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.bar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483001;display:flex;gap:2px;align-items:stretch;background:#0b1a2e;
 border:1px solid #2a4a72;border-radius:16px;padding:6px;box-shadow:0 10px 30px rgba(0,0,0,.4);max-width:calc(100vw - 16px)}
.bar .tools{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
.bar .tools::-webkit-scrollbar{display:none}
.bar button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:64px;min-height:52px;padding:4px 7px;border:0;
 border-radius:11px;background:transparent;color:#cfe3f2;font-size:11.5px;font-weight:700;white-space:nowrap}
.bar button:hover{background:#16304f;color:#fff}
.bar button[aria-pressed="true"]{background:#23C5E2;color:#0b1a2e}
.bar .sep{width:1px;background:#2a4a72;margin:6px 3px;flex:none}
.bar .count{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;background:#23C5E2;color:#0b1a2e;font-size:11px;line-height:16px;margin-left:2px}
.bar .who{display:flex;flex-direction:column;justify-content:center;padding:0 10px 0 6px;color:#7ee4f5;font-size:11px;font-weight:700;line-height:1.2;flex:none}
.bar .who b{color:#fff;font-size:13px}
.bar.min .tools,.bar.min .sep,.bar.min .who{display:none}
.hint{position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:2147483001;display:flex;align-items:center;gap:12px;background:#23C5E2;color:#0b1a2e;
 font-weight:700;border-radius:12px;padding:10px 10px 10px 16px;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:calc(100vw - 16px)}
.hint button{border:0;border-radius:9px;background:#0b1a2e;color:#fff;padding:0 14px;min-height:40px;font-weight:700}
.hint[hidden],.sheet[hidden],.drawer[hidden],[hidden]{display:none!important}
.sheet{position:fixed;right:16px;bottom:92px;z-index:2147483003;width:min(420px,calc(100vw - 16px));max-height:calc(100vh - 120px);overflow:auto;background:#0f2238;
 border:1px solid #2a4a72;border-radius:16px;padding:16px;box-shadow:0 16px 40px rgba(0,0,0,.45)}
.sheet h2,.drawer h2{margin:0 0 10px;font-size:17px;color:#fff}
.quote{margin:0 0 12px;padding:8px 10px;border-left:3px solid #23C5E2;background:#0b1a2e;border-radius:4px;color:#e8f1f8;max-height:120px;overflow:auto;white-space:pre-wrap}
.quote.st{text-decoration:line-through;text-decoration-color:#ff6b6b}
label{display:block;font-weight:700;font-size:13px;color:#a9c4da;margin:10px 0 4px}
textarea,input[type=text],select{width:100%;border:1px solid #35587f;background:#0b1a2e;border-radius:10px;padding:10px;color:#fff;min-height:44px}
textarea{min-height:84px;resize:vertical}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
.btn{border:1px solid #35587f;background:#16304f;color:#fff;border-radius:10px;min-height:44px;padding:0 14px;font-weight:700}
.btn.pri{background:#23C5E2;border-color:#23C5E2;color:#0b1a2e}
.btn.sm{min-height:36px;padding:0 10px;font-size:13px}
.btn.danger{background:transparent;border-color:#7a3a46;color:#ffb3bf}
.btn:hover{filter:brightness(1.15)}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{display:flex;align-items:center;gap:6px;border:2px solid #35587f;background:#0b1a2e;border-radius:999px;min-height:40px;padding:0 12px;font-weight:700;font-size:13px}
.chip[aria-pressed="true"],.chip[aria-checked="true"]{border-color:#23C5E2;background:#16304f}
.chip i{width:16px;height:16px;border-radius:4px;display:inline-block}
.err{color:#ffb3bf;font-weight:700;margin:8px 0 0}
.ui.dopen .sheet{right:436px}
.ui.dopen .bar,.ui.dopen .hint{left:calc(50% - 210px)}
.drawer{position:fixed;top:0;right:0;bottom:0;z-index:2147483002;width:min(420px,100vw);background:#0f2238;border-left:1px solid #2a4a72;
 box-shadow:-12px 0 40px rgba(0,0,0,.4);display:flex;flex-direction:column}
.dhead{padding:14px 14px 0;border-bottom:1px solid #2a4a72}
.dhead .top{display:flex;align-items:center;gap:8px}
.dhead .top h2{flex:1;margin:0}
.tabs{display:flex;gap:2px;margin-top:10px;overflow-x:auto}
.tabs button{border:0;background:transparent;color:#a9c4da;font-weight:700;padding:10px 10px;min-height:44px;border-bottom:3px solid transparent;white-space:nowrap}
.tabs button[aria-selected="true"]{color:#fff;border-bottom-color:#23C5E2}
.filters{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid #2a4a72}
.filters select{min-height:40px;padding:6px 8px}
.dbody{flex:1;overflow:auto;padding:12px 14px 120px}
.item{background:#0b1a2e;border:1px solid #23405f;border-radius:12px;padding:12px;margin:0 0 10px}
.item.on{border-color:#23C5E2}
.item .ih{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
.num{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:13px;background:#23C5E2;color:#0b1a2e;font-weight:700;font-size:13px;padding:0 6px}
.kind{font-weight:700;color:#fff}
.st{font-size:12px;font-weight:700;border-radius:999px;padding:2px 9px;background:#16304f;color:#7ee4f5}
.st.done{background:#173d2a;color:#8fe3b0}.st.wont{background:#3a2430;color:#ffb3bf}
.pg{font-size:12px;color:#a9c4da}
.item p{margin:6px 0;white-space:pre-wrap;word-wrap:break-word}
.item .q{color:#e8f1f8;border-left:3px solid #35587f;padding-left:8px}
.item .q.x{text-decoration:line-through;text-decoration-color:#ff6b6b}
.item .new{color:#8fe3b0}
.meta{font-size:12px;color:#8aa6bf}
.warn{color:#ffd479;font-size:13px;font-weight:700}
.sw{display:inline-flex;gap:4px;flex-wrap:wrap;margin:4px 0}
.sw span{display:inline-flex;align-items:center;gap:5px;font-size:12px;background:#16304f;border-radius:6px;padding:3px 7px}
.sw i{width:14px;height:14px;border-radius:3px;border:1px solid #fff4;display:inline-block}
.replies{margin-top:8px;border-top:1px solid #23405f;padding-top:6px}
.reply{margin:6px 0;padding:6px 8px;border-radius:8px;background:#122a45}
.reply.me{background:#16304f}
.acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.acts select{width:auto;min-height:36px;padding:4px 8px;font-size:13px}
.empty{color:#a9c4da;padding:20px 4px;text-align:center}
.pages a{display:flex;align-items:center;gap:10px;text-decoration:none;color:#fff;background:#0b1a2e;border:1px solid #23405f;border-radius:12px;padding:12px;margin:0 0 8px;min-height:52px}
.pages a.cur{border-color:#23C5E2}
.pages a span.t{flex:1;font-weight:700}
.pages small{display:block;color:#a9c4da;font-weight:400;font-size:12px}
.tick{font-size:12px;font-weight:700;border-radius:999px;padding:3px 8px;background:#16304f;color:#a9c4da;white-space:nowrap}
.tick.y{background:#173d2a;color:#8fe3b0}
.prow{display:flex;gap:8px;align-items:flex-end;margin:0 0 10px}
.prow input[type=color]{width:48px;height:44px;padding:2px;border:1px solid #35587f;border-radius:8px;background:#0b1a2e;flex:none}
.pcol{flex:1;min-width:0}.pin2{display:flex;gap:6px}
.pin2 input[type=text]{min-height:44px;padding:6px 8px;min-width:0}
.pin2 input[type=text]+input[type=text]{width:96px;flex:none}
.prow .lab{font-size:12px;color:#a9c4da;margin:0 0 3px}
.switch{display:flex;align-items:center;gap:10px;font-weight:700;margin:12px 0}
.switch button{width:52px;height:30px;border-radius:15px;border:1px solid #35587f;background:#16304f;position:relative;flex:none}
.switch button::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:11px;background:#a9c4da;transition:left .15s}
.switch button[aria-checked="true"]{background:#23C5E2}
.switch button[aria-checked="true"]::after{left:25px;background:#0b1a2e}
.toast{position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483003;background:#0b1a2e;color:#fff;border:1px solid #23C5E2;border-radius:12px;
 padding:12px 16px;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.4);max-width:calc(100vw - 24px)}
.toast button{margin-left:10px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
hr{border:0;border-top:1px solid #23405f;margin:14px 0}
@media (max-width:700px){
 .bar{left:0;right:0;bottom:0;transform:none;border-radius:14px 14px 0 0;max-width:none;padding:5px 4px calc(5px + env(safe-area-inset-bottom))}
 .bar .who{display:none}
 .bar{overflow-x:auto;scrollbar-width:none;justify-content:flex-start}
 .bar::-webkit-scrollbar{display:none}
 .bar .tools{overflow:visible;flex:none}
 .bar button{min-width:60px;min-height:50px;font-size:11px}
 .bar.min{left:auto;right:10px;bottom:84px;border-radius:14px}
 .hint,.ui.dopen .hint{left:8px;transform:none;bottom:76px;width:calc(100vw - 16px)}
 .ui.dopen .bar{left:0}
 .sheet,.ui.dopen .sheet{left:0;right:0;bottom:0;width:100vw;max-height:85vh;border-radius:16px 16px 0 0;padding-bottom:calc(16px + env(safe-area-inset-bottom))}
 .drawer{top:auto;height:86vh;border-radius:16px 16px 0 0;border-left:0;border-top:1px solid #2a4a72}
}
</style>
<div class="ui">
 <div class="bar" role="toolbar" aria-label="Review tools">
  <div class="who" aria-hidden="true">Review mode<b></b></div>
  <div class="tools">
   <button type="button" data-t="highlight" aria-pressed="false" title="Select text, then highlight it">${ico('highlight')}Highlight</button>
   <button type="button" data-t="strike" aria-pressed="false" title="Select text that should go">${ico('strike')}Cross out</button>
   <button type="button" data-t="replace" aria-pressed="false" title="Select text and type new wording">${ico('replace')}New wording</button>
   <button type="button" data-t="pin" aria-pressed="false" title="Tap anywhere to pin a note there">${ico('pin')}Pin a note</button>
   <button type="button" data-t="element" aria-pressed="false" title="Pick a section, image or button">${ico('element')}Pick a part</button>
   <button type="button" data-t="palette" title="Suggest colours">${ico('palette')}Colours</button>
   <button type="button" data-t="note" title="A note about the whole page">${ico('note')}Page note</button>
  </div>
  <span class="sep"></span>
  <div class="tools">
   <button type="button" data-t="panel" aria-expanded="false" title="All marks">${ico('list')}<span>Marks <span class="count">0</span></span></button>
   <button type="button" data-t="done" aria-pressed="false" title="Mark this page as done">${ico('done')}<span class="dl">Page done</span></button>
   <button type="button" data-t="next" title="Go to the next page">${ico('next')}Next page</button>
   ${OWNER ? `<button type="button" data-t="hide" title="Hide review mode and see the clean page">${ico('hide')}Hide review</button>` : ''}
   <button type="button" data-t="min" aria-expanded="true" title="Make the toolbar small">${ico('min')}<span class="ml">Smaller</span></button>
  </div>
 </div>
 <div class="hint" hidden role="status"><span class="ht"></span><button type="button" class="hc">Cancel</button></div>
 <div class="sheet" hidden role="dialog" aria-modal="false" aria-labelledby="pmr-sh"></div>
 <aside class="drawer" hidden aria-label="Review marks"></aside>
 <div class="live sr" aria-live="polite"></div>
</div>`;
  const $ = (s) => sr.querySelector(s);
  const ui = $('.ui'); const bar = $('.bar'); const hint = $('.hint'); const sheet = $('.sheet'); const drawer = $('.drawer'); const live = $('.live');
  $('.who b').textContent = C.name || '';
  bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // keep the page's text selection

  let toastT = 0;
  function toast(msg, act) {
    sr.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = h('div', { class: 'toast ui', role: 'status' }, msg, act ? h('button', { type: 'button', class: 'btn sm pri', text: act[0], onclick: () => { t.remove(); act[1](); } }) : null);
    sr.append(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), act ? 8000 : 3500);
    live.textContent = msg;
  }

  /* ---------- the page's text, indexed (whitespace collapsed) ---------- */
  const skipText = (n) => { const p = n.parentElement; return !p || !!p.closest('script,style,noscript,template,textarea,select,.pmr-x,#pmr-host,#pmr-layer'); };
  function buildIndex() {
    const nodes = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (skipText(n) ? 2 : 1) });
    let n; while ((n = w.nextNode())) nodes.push(n);
    const parts = []; const mn = []; const mo = []; let sp = true;
    nodes.forEach((node, i) => {
      const d = node.data;
      for (let k = 0; k < d.length; k++) {
        const c = d.charCodeAt(k); const ws = c === 32 || c === 10 || c === 9 || c === 13 || c === 12 || c === 160;
        if (ws) { if (sp) continue; parts.push(' '); sp = true; } else { parts.push(d[k]); sp = false; }
        mn.push(i); mo.push(k);
      }
    });
    return { nodes, text: parts.join(''), mn, mo };
  }
  function rangePos(ix, r) {
    const inter = new Set(); ix.nodes.forEach((n, i) => { try { if (r.intersectsNode(n)) inter.add(i); } catch (e) { /* detached */ } });
    let s = -1, e = -1;
    for (let p = 0; p < ix.text.length; p++) {
      const ni = ix.mn[p]; if (!inter.has(ni)) continue;
      const n = ix.nodes[ni], o = ix.mo[p];
      if (n === r.startContainer && o < r.startOffset) continue;
      if (n === r.endContainer && o >= r.endOffset) continue;
      if (s < 0) s = p; e = p + 1;
    }
    if (s < 0) return null;
    while (s < e && ix.text[s] === ' ') s++; while (e > s && ix.text[e - 1] === ' ') e--;
    return s < e ? [s, e] : null;
  }
  function findQuote(ix, q, path) {
    const ex = norm(q.exact); if (!ex) return null;
    const cands = []; let i = ix.text.indexOf(ex);
    while (i >= 0 && cands.length < 300) { cands.push(i); i = ix.text.indexOf(ex, i + 1); }
    if (!cands.length) return null;
    let scope = null; try { scope = path ? document.querySelector(path) : null; } catch (e) { scope = null; }
    const pre = norm(q.prefix), suf = norm(q.suffix);
    let best = null, bs = -1;
    for (const c of cands) {
      let sc = 0;
      const before = ix.text.slice(Math.max(0, c - pre.length - 1), c).trim();
      for (let k = 1; k <= Math.min(before.length, pre.length); k++) { if (before[before.length - k] === pre[pre.length - k]) sc++; else break; }
      const after = ix.text.slice(c + ex.length, c + ex.length + suf.length + 1).trim();
      for (let k = 0; k < Math.min(after.length, suf.length); k++) { if (after[k] === suf[k]) sc++; else break; }
      if (scope && scope.contains(ix.nodes[ix.mn[c]])) sc += 40;
      if (sc > bs) { bs = sc; best = c; }
    }
    return [best, best + ex.length];
  }
  /** wrap index positions [s, e) in marks made by mk(); returns the wrappers */
  function wrap(ix, s, e, mk) {
    const per = new Map();
    for (let p = s; p < e; p++) { const ni = ix.mn[p], o = ix.mo[p]; const v = per.get(ni); if (!v) per.set(ni, [o, o + 1]); else v[1] = o + 1; }
    const out = [];
    [...per.entries()].reverse().forEach(([ni, [a, b]]) => {
      let node = ix.nodes[ni];
      if (!node.data.slice(a, b).trim() || node.parentElement.closest('svg,option')) return;
      if (b < node.length) node.splitText(b);
      if (a > 0) node = node.splitText(a);
      const el = mk(); node.parentNode.insertBefore(el, node); el.append(node); out.unshift(el);
    });
    return out;
  }
  function cssPath(el) {
    if (!(el instanceof Element)) return '';
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
      if (el.id && /^[A-Za-z][\w-]*$/.test(el.id) && document.querySelectorAll('#' + el.id).length === 1) { parts.unshift('#' + el.id); break; }
      let sel = el.tagName.toLowerCase();
      if (el.classList.contains('pmr-m')) { el = el.parentElement; continue; }
      const sib = el.parentElement ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName) : [];
      if (sib.length > 1) sel += ':nth-of-type(' + (sib.indexOf(el) + 1) + ')';
      parts.unshift(sel); el = el.parentElement;
    }
    if (!parts.length || !parts[0].startsWith('#')) parts.unshift('body');
    return parts.join(' > ');
  }
  const q1 = (path) => { try { return path ? document.querySelector(path) : null; } catch (e) { return null; } };
  function snippetOf(el) {
    if (!el) return '';
    const t = el.tagName.toLowerCase();
    if (t === 'img') return 'image: ' + (el.getAttribute('alt') || (el.getAttribute('src') || '').split('/').pop());
    const img = !norm(el.textContent) && el.querySelector('img');
    if (img) return 'image: ' + (img.getAttribute('alt') || (img.getAttribute('src') || '').split('/').pop());
    return clip(t + ': ' + norm(el.textContent), 150);
  }
  /** find an element again: its path, checked against the snippet; else the first element of that tag whose text matches the snippet */
  function findEl(m) {
    let el = q1(m.path);
    if (el && m.snippet && snippetOf(el) !== m.snippet) {
      const tag = (m.snippet.match(/^(\w+):/) || [])[1];
      const alt = tag && tag !== 'image' ? [...document.querySelectorAll(tag)].find((x) => !x.closest('.pmr-x') && snippetOf(x) === m.snippet) : null;
      if (alt) el = alt;
    }
    if (!el && m.snippet) {
      const tag = (m.snippet.match(/^(\w+):/) || [])[1];
      if (tag && tag !== 'image') el = [...document.querySelectorAll(tag)].find((x) => !x.closest('.pmr-x') && snippetOf(x) === m.snippet) || null;
    }
    return el;
  }

  /* ---------- drawing marks ---------- */
  const pageMarks = () => store.marks.filter((m) => m.page === PAGE);
  function clearDrawn() {
    document.querySelectorAll('ins.pmr-ins, span.pmr-badge').forEach((e) => e.remove());
    const parents = new Set();
    document.querySelectorAll('mark.pmr-m').forEach((m) => { parents.add(m.parentNode); m.replaceWith(...m.childNodes); });
    parents.forEach((p) => p && p.normalize());
    layer.querySelectorAll('.pmr-pin, .pmr-box').forEach((e) => e.remove());
    anchored.clear();
  }
  function draw() {
    clearDrawn();
    const ms = pageMarks().sort((a, b) => a.n - b.n);
    for (const m of ms) {
      const closed = m.status !== 'open' ? ' pmr-closed' : '';
      if (m.type === 'highlight' || m.type === 'strike' || m.type === 'replace') {
        const ix = buildIndex(); const pos = m.quote && findQuote(ix, m.quote, m.path);
        if (!pos) { anchored.set(m.id, { els: [], ok: false }); continue; }
        const cls = 'pmr-m ' + (m.type === 'highlight' ? 'pmr-hl pmr-c-' + (m.color || 'yellow') : 'pmr-st') + closed;
        const els = wrap(ix, pos[0], pos[1], () => h('mark', { class: cls, 'data-pmr': m.id, title: '#' + m.n + ' ' + TYPE[m.type] + (m.note ? ': ' + m.note : '') }));
        if (!els.length) { anchored.set(m.id, { els: [], ok: false }); continue; }
        const last = els[els.length - 1];
        const extra = [];
        if (m.type === 'replace') { const ins = h('ins', { class: 'pmr-x pmr-ins' + closed, 'data-pmr': m.id, text: m.replacement }); last.after(ins); extra.push(ins); }
        const badge = h('span', { class: 'pmr-x pmr-badge', 'data-pmr': m.id, role: 'button', tabindex: '0', 'aria-label': 'Mark ' + m.n + ', ' + TYPE[m.type] + '. Open it in the list', text: String(m.n) });
        (extra[0] || last).after(badge);
        anchored.set(m.id, { els: [...els, ...extra, badge], ok: true });
      } else if (m.type === 'pin' || m.type === 'element' || (m.type === 'palette' && m.scope === 'element')) {
        const el = findEl(m);
        if (!el) { anchored.set(m.id, { els: [], ok: false }); continue; }
        let node;
        if (m.type === 'pin') node = h('button', { type: 'button', class: 'pmr-pin' + closed, 'data-pmr': m.id, 'aria-label': 'Note ' + m.n + ': ' + clip(m.note || '', 80), text: String(m.n) });
        else {
          const lab = h('button', { type: 'button', 'data-pmr': m.id, 'aria-label': 'Mark ' + m.n + ': ' + (m.type === 'element' ? ACTION[m.action] : 'colour') }, '#' + m.n + ' ' + (m.type === 'element' ? ACTION[m.action] : 'Make it this colour'));
          if (m.type === 'palette') { const sw = h('i'); sw.style.background = m.hex; lab.append(sw); }
          node = h('div', { class: 'pmr-box' + closed, 'data-pmr': m.id }, lab);
        }
        layer.append(node);
        anchored.set(m.id, { els: [node], ok: true, target: el, m });
      }
    }
    place(); renderPanel(); updateBar();
  }
  function place() {
    const sx = window.scrollX, sy = window.scrollY;
    anchored.forEach((a) => {
      if (!a.target) return; const r = a.target.getBoundingClientRect(); const node = a.els[0];
      const vis = r.width > 0 && r.height > 0 && a.target.isConnected; a.hidden = !vis; node.hidden = !vis;
      if (!vis) return;
      if (a.m.type === 'pin') { node.style.left = (r.left + sx + a.m.fx * r.width) + 'px'; node.style.top = (r.top + sy + a.m.fy * r.height) + 'px'; }
      else Object.assign(node.style, { left: (r.left + sx - 3) + 'px', top: (r.top + sy - 3) + 'px', width: (r.width + 6) + 'px', height: (r.height + 6) + 'px' });
    });
  }
  window.addEventListener('resize', place); window.addEventListener('load', place);
  if (window.ResizeObserver) new ResizeObserver(() => place()).observe(document.body);
  setInterval(place, 1500);

  function flash(id) {
    const a = anchored.get(id); if (!a || !a.ok || a.hidden) { toast(a && a.hidden ? 'That part is hidden at this screen width.' : "Couldn't find it on the page."); return; }
    const first = a.target || a.els[0];
    first.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    a.els.forEach((e) => { e.classList.remove('pmr-flash'); void e.offsetWidth; e.classList.add('pmr-flash'); });
    setTimeout(() => a.els.forEach((e) => e.classList.remove('pmr-flash')), 1800);
  }
  // clicking a mark on the page opens it in the list
  document.addEventListener('click', (e) => {
    if (mode) return;
    const t = e.target.closest && e.target.closest('[data-pmr]'); if (!t || t.closest('#pmr-host')) return;
    if (t.tagName === 'MARK' && !window.getSelection().isCollapsed) return;
    e.preventDefault(); e.stopPropagation(); openPanel('page', t.getAttribute('data-pmr'));
  }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target.closest && e.target.closest('span.pmr-badge'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPanel('page', t.getAttribute('data-pmr')); }
  });

  /* ---------- data ---------- */
  async function load(quiet) {
    try {
      const r = await fetch(API + (quiet ? '&since=' + store.rev : ''), { credentials: 'same-origin' });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not load the marks.');
      if (j.same) return;
      store = j; draw();
    } catch (err) { if (!quiet) toast(err.message); }
  }
  async function send(body, okMsg) {
    try { await api(body); await load(); if (okMsg) toast(okMsg); return true; } catch (err) { toast(err.message); return false; }
  }
  // new replies from the other person: checked every 30 s, but never while a form is open or a reply is half written
  const busy = () => !sheet.hidden || !!mode || [...drawer.querySelectorAll('textarea, input[type=text]')].some((t) => t.value.trim() && t.id !== 'pmr-pname');
  setInterval(() => { if (document.visibilityState === 'visible' && !busy()) load(true); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !busy()) load(true); });

  /* ---------- toolbar ---------- */
  function updateBar() {
    const open = pageMarks().filter((m) => m.status === 'open').length;
    $('.count').textContent = String(open);
    const done = !!(store.done[PAGE_FILE] && store.done[PAGE_FILE][C.who]);
    const b = $('[data-t="done"]'); b.setAttribute('aria-pressed', String(done)); $('.dl').textContent = done ? 'Done (undo)' : 'Page done';
    sr.querySelectorAll('[data-t]').forEach((x) => { if (x.hasAttribute('aria-pressed') && x.dataset.t !== 'done') x.setAttribute('aria-pressed', String(mode === x.dataset.t)); });
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return; const t = b.dataset.t;
    if (['highlight', 'strike', 'replace'].includes(t)) return textTool(t);
    if (t === 'pin' || t === 'element') return startPick(t);
    if (t === 'palette') return openPanel('colours');
    if (t === 'note') return composer({ type: 'note' });
    if (t === 'panel') return drawer.hidden ? openPanel(panelTab === 'colours' ? 'page' : panelTab) : closePanel();
    if (t === 'done') { const d = !(store.done[PAGE_FILE] && store.done[PAGE_FILE][C.who]); return send({ op: 'done', page: PAGE, done: d }).then((ok) => { if (ok && d) toast('Page marked done.', nextPage() ? ['Next page', goNext] : null); }); }
    if (t === 'next') return goNext();
    if (t === 'hide') { const u = new URL(location.href); u.searchParams.set('review', '0'); location.href = u.pathname + u.search; return; }
    if (t === 'min') { const m = bar.classList.toggle('min'); b.setAttribute('aria-expanded', String(!m)); $('.ml').textContent = m ? 'Review tools' : 'Smaller'; }
  });
  function nextPage() {
    const ps = store.pages.map((p) => p.page); const i = ps.indexOf(PAGE_FILE);
    return ps.length ? ps[(i + 1) % ps.length] : null;
  }
  function goNext() { const n = nextPage(); if (n) location.href = BASE + n; }

  /* ---------- modes ---------- */
  function setMode(m, text) {
    mode = m; hint.hidden = !m; $('.ht').textContent = text || '';
    document.documentElement.classList.toggle('pmr-picking', m === 'pin' || m === 'element' || m === 'pick-colour');
    if (!m) hover.hidden = true;
    updateBar();
  }
  $('.hc').addEventListener('click', () => { setMode(null); if (pickDone) { const f = pickDone; pickDone = null; f(null); } });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (mode) { setMode(null); if (pickDone) { const f = pickDone; pickDone = null; f(null); } } else if (!sheet.hidden) closeSheet(); else if (!drawer.hidden) closePanel();
  });

  // text tools: use the selection if there is one, else wait for one
  const inPage = (n) => n && document.body.contains(n) && !(n.nodeType === 1 ? n : n.parentElement).closest('.pmr-x,#pmr-host');
  document.addEventListener('selectionchange', () => {
    const s = window.getSelection(); if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0); if (!inPage(r.startContainer) || !inPage(r.endContainer)) return;
    lastRange = r.cloneRange(); lastRangeAt = Date.now();
    if (mode && ['highlight', 'strike', 'replace'].includes(mode)) { clearTimeout(selT); selT = setTimeout(selReady, matchMedia('(pointer: coarse)').matches ? 900 : 450); }
  });
  let selT = 0; let pointerDown = false;
  document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  document.addEventListener('pointerup', () => { pointerDown = false; if (mode && ['highlight', 'strike', 'replace'].includes(mode)) { clearTimeout(selT); selT = setTimeout(selReady, 60); } }, true);
  function selReady() {
    if (pointerDown || !mode || !['highlight', 'strike', 'replace'].includes(mode)) return;
    const s = window.getSelection(); if (!s.rangeCount || s.isCollapsed) return;
    const t = mode; setMode(null); textComposer(t, s.getRangeAt(0).cloneRange());
  }
  function textTool(t) {
    const s = window.getSelection();
    const live = s.rangeCount && !s.isCollapsed && inPage(s.getRangeAt(0).startContainer) ? s.getRangeAt(0).cloneRange() : null;
    const r = live || (lastRange && Date.now() - lastRangeAt < 30000 && !lastRange.collapsed ? lastRange : null);
    if (r && norm(r.toString())) return textComposer(t, r);
    if (mode === t) return setMode(null);
    setMode(t, { highlight: 'Select the text to highlight.', strike: 'Select the text that should go.', replace: 'Select the text to reword.' }[t]);
  }
  function captureText(r) {
    const ix = buildIndex(); const pos = rangePos(ix, r); if (!pos) return null;
    const [s, e] = pos; const n = ix.nodes[ix.mn[s]];
    let anc = r.commonAncestorContainer; if (anc.nodeType !== 1) anc = anc.parentElement;
    if (anc.closest('mark.pmr-m')) anc = anc.closest('mark.pmr-m').parentElement;
    return { quote: { exact: ix.text.slice(s, e), prefix: ix.text.slice(Math.max(0, s - 32), s), suffix: ix.text.slice(e, e + 32) }, path: cssPath(anc || n.parentElement) };
  }
  function textComposer(t, r) {
    const cap = captureText(r); if (!cap) { toast('Select some words on the page first.'); return; }
    window.getSelection().removeAllRanges(); lastRange = null;
    composer({ type: t, quote: cap.quote, path: cap.path });
  }

  // pick tools: pin / element / an element to colour
  let pickDone = null; let pickEl = null;
  function startPick(t, done) {
    if (mode === t) return setMode(null);
    pickDone = done || null;
    setMode(t, { pin: 'Tap the spot to pin a note to.', element: 'Tap a section, image or button. Esc to stop.', 'pick-colour': 'Tap the part to colour.' }[t]);
  }
  const pageEl = (e) => { const t = e.target; return t instanceof Element && !t.closest('#pmr-host,#pmr-layer,.pmr-x') ? t : null; };
  function showHover(el, label) {
    if (!el) { hover.hidden = true; return; }
    const r = el.getBoundingClientRect(); hover.hidden = false;
    Object.assign(hover.style, { left: (r.left + scrollX - 2) + 'px', top: (r.top + scrollY - 2) + 'px', width: (r.width + 4) + 'px', height: (r.height + 4) + 'px' });
    hover.firstChild.textContent = label || el.tagName.toLowerCase();
  }
  document.addEventListener('mousemove', (e) => {
    if (mode !== 'element' && mode !== 'pick-colour') return; const el = pageEl(e); if (el) showHover(pickable(el), describe(pickable(el)));
  }, true);
  const pickable = (el) => (el.tagName === 'MARK' && el.classList.contains('pmr-m') ? el.parentElement : el);
  function describe(el) {
    const t = el.tagName.toLowerCase();
    return ({ section: 'Section', img: 'Image', picture: 'Image', video: 'Video', a: el.classList.contains('btn') ? 'Button' : 'Link', button: 'Button', h1: 'Heading', h2: 'Heading',
      h3: 'Heading', h4: 'Heading', p: 'Paragraph', ul: 'List', li: 'List item', header: 'Header', footer: 'Footer', nav: 'Menu', form: 'Form', table: 'Table' })[t] || 'Box (' + t + ')';
  }
  ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup'].forEach((ev) => document.addEventListener(ev, (e) => {
    if ((mode === 'pin' || mode === 'element' || mode === 'pick-colour') && pageEl(e)) { if (ev !== 'touchstart') e.preventDefault(); }
  }, { capture: true, passive: false }));
  document.addEventListener('click', (e) => {
    if (mode !== 'pin' && mode !== 'element' && mode !== 'pick-colour') return;
    const el0 = pageEl(e); if (!el0) return;
    e.preventDefault(); e.stopPropagation();
    const el = pickable(el0); const m = mode; setMode(null);
    if (m === 'pin') {
      const r = el.getBoundingClientRect();
      composer({ type: 'pin', path: cssPath(el), snippet: snippetOf(el), fx: r.width ? (e.clientX - r.left) / r.width : 0.5, fy: r.height ? (e.clientY - r.top) / r.height : 0.5 });
    } else if (m === 'element') { pickEl = el; elementComposer(el); } else if (pickDone) { const f = pickDone; pickDone = null; f(el); }
  }, true);
  // keyboard: in a pick mode, Enter picks the focused part of the page
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(mode === 'pin' || mode === 'element' || mode === 'pick-colour')) return;
    const el = document.activeElement; if (!el || el === document.body || el.closest('.pmr-x')) return;
    e.preventDefault(); const m = mode; setMode(null);
    if (m === 'pin') composer({ type: 'pin', path: cssPath(el), snippet: snippetOf(el), fx: 0.5, fy: 0.5 });
    else if (m === 'element') { pickEl = el; elementComposer(el); } else if (pickDone) { const f = pickDone; pickDone = null; f(el); }
  });

  /* ---------- forms (the sheet) ---------- */
  let sheetBack = null;
  function closeSheet() {
    sheet.hidden = true; sheet.replaceChildren(); hover.hidden = true;
    if (sheetBack) { const f = sheetBack; sheetBack = null; f(); }
  }
  function openSheet(title, body, onClose) {
    if (!sheet.hidden) closeSheet();
    sheet.replaceChildren(h('h2', { id: 'pmr-sh', text: title }), ...body); sheet.hidden = false; sheetBack = onClose || null;
    const f = sheet.querySelector('textarea') || sheet.querySelector('input[type=text], button.chip, select'); if (f) f.focus();
  }
  function chipGroup(label, opts, cur, onPick) {
    const g = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': label });
    opts.forEach(([v, text, sw]) => {
      const b = h('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(v === cur), 'data-v': v }, sw ? (() => { const i = h('i'); i.style.background = sw; return i; })() : null, text);
      b.addEventListener('click', () => { g.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-checked', String(x === b))); onPick(v); });
      g.append(b);
    });
    return g;
  }
  /** the form for a new mark (m without id) or for editing one of mine (m with id) */
  function composer(m) {
    const edit = !!m.id; const d = Object.assign({}, m); const err = h('p', { class: 'err', role: 'alert' });
    const body = [];
    if (d.quote) body.push(h('div', { class: 'quote' + (d.type !== 'highlight' ? ' st' : ''), text: clip(d.quote.exact, 400) }));
    if (d.type === 'pin' || d.type === 'element') body.push(h('p', { class: 'quote', text: d.snippet || 'this part of the page' }));
    if (d.type === 'highlight') { d.color = d.color || 'yellow'; body.push(h('label', { text: 'Colour' }), chipGroup('Highlight colour', Object.entries(HL).map(([k, v]) => [k, k[0].toUpperCase() + k.slice(1), v]), d.color, (v) => { d.color = v; })); }
    let rep = null;
    if (d.type === 'replace') { rep = h('textarea', { id: 'pmr-rep', 'aria-label': 'New wording' }); rep.value = d.replacement || d.quote.exact; body.push(h('label', { for: 'pmr-rep', text: 'Replace with' }), rep); }
    if (d.type === 'element') {
      d.action = d.action || 'other';
      body.push(h('label', { text: 'What should happen?' }), chipGroup('Request', [['remove', 'Remove this'], ['image', 'Change this image'], ['move', 'Move this'], ['other', 'Something else']], d.action, (v) => { d.action = v; }));
    }
    const note = h('textarea', { id: 'pmr-note', 'aria-label': 'Note' }); note.value = d.note || '';
    body.push(h('label', { for: 'pmr-note', text: d.type === 'note' ? 'Your note about this page' : d.type === 'pin' ? 'Your note' : d.type === 'element' ? 'Details (where to move it, what instead, why)' : 'Note (optional)' }), note, err);
    const save = h('button', { type: 'button', class: 'btn pri', text: edit ? 'Save changes' : 'Save' });
    save.addEventListener('click', async () => {
      d.note = note.value; if (rep) d.replacement = rep.value;
      save.disabled = true;
      const mark = { type: d.type, note: d.note, color: d.color, replacement: d.replacement, action: d.action, quote: d.quote, path: d.path, snippet: d.snippet, fx: d.fx, fy: d.fy };
      try {
        await api(edit ? { op: 'update', id: d.id, mark } : { op: 'create', page: PAGE, mark });
        closeSheet(); await load(); toast(edit ? 'Saved.' : 'Saved. Matthew will see it.');
      } catch (e2) { err.textContent = e2.message; save.disabled = false; }
    });
    const extra = [];
    if (d.type === 'element' && !edit) extra.push(h('button', { type: 'button', class: 'btn', text: 'Pick the bigger part', onclick: () => {
      const p = pickEl && pickEl.parentElement; if (!p || p === document.body || p === document.documentElement) return;
      pickEl = p; d.path = cssPath(p); d.snippet = snippetOf(p); sheet.querySelector('p.quote').textContent = d.snippet; showHover(p, describe(p));
    } }));
    body.push(h('div', { class: 'row' }, save, ...extra, h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: closeSheet })));
    openSheet((edit ? 'Edit: ' : '') + { highlight: 'Highlight', strike: 'Cross out (remove this)', replace: 'Suggest new wording', pin: 'Pin a note', element: 'Request a change', note: 'Note about this page' }[d.type], body);
  }
  function elementComposer(el) {
    pickEl = el; showHover(el, describe(el));
    composer({ type: 'element', path: cssPath(el), snippet: snippetOf(el) });
  }

  /* ---------- colours ---------- */
  const rootStyle = getComputedStyle(document.documentElement);
  const siteColours = ROLES.map(([v]) => (rootStyle.getPropertyValue(v).trim() || '#000000').toUpperCase());
  let palDraft = ROLES.map(([v, , nm], i) => ({ role: v, name: nm, hex: siteColours[i], was: siteColours[i] }));
  let palName = '';
  function applyVars(vars) {
    const st = document.documentElement.style;
    ROLES.forEach(([v]) => st.removeProperty(v));
    previewVars = vars; if (vars) Object.entries(vars).forEach(([k, v]) => st.setProperty(k, v));
    sr.querySelectorAll('[data-prev]').forEach((b) => b.setAttribute('aria-checked', String(!!vars && b.dataset.prev === (vars.__id || 'draft'))));
  }
  const varsOf = (cs, id) => { const o = { __id: id }; cs.forEach((c) => { if (c.role) o[c.role] = c.hex; }); return o; };
  function previewEl(el, prop, hex) {
    if (!el) return; const p = { background: 'background-color', text: 'color', border: 'border-color' }[prop];
    if (!previewEls.has(el)) previewEls.set(el, [el.getAttribute('style')]);
    el.style.setProperty(p, hex, 'important'); if (prop === 'background') el.style.setProperty('background-image', 'none', 'important');
    if (prop === 'border') { el.style.setProperty('border-style', 'solid', 'important'); if (!parseFloat(getComputedStyle(el).borderWidth)) el.style.setProperty('border-width', '2px', 'important'); }
  }
  function unpreviewEls() { previewEls.forEach(([old], el) => { if (old == null) el.removeAttribute('style'); else el.setAttribute('style', old); }); previewEls.clear(); }
  function colourPart(existing) {
    startPick('pick-colour', (el) => {
      if (!el) return;
      showHover(el, describe(el));
      const d = { prop: 'background', hex: palDraft[0].hex };
      const swatches = h('div', { class: 'chips' });
      const ci = h('input', { type: 'color', 'aria-label': 'Colour', value: d.hex.toLowerCase() });
      const hx = h('input', { type: 'text', 'aria-label': 'Hex code', value: d.hex, maxlength: '7', style: 'width:110px' });
      const upd = (v) => { if (!/^#[0-9a-f]{6}$/i.test(v)) return; d.hex = v.toUpperCase(); ci.value = v.toLowerCase(); hx.value = d.hex; unpreviewEls(); previewEl(el, d.prop, d.hex); };
      [...palDraft, ...Object.entries(HL).map(([k, v]) => ({ name: k, hex: v }))].forEach((c) => {
        const b = h('button', { type: 'button', class: 'chip', title: c.name + ' ' + c.hex, 'aria-label': (c.name || 'Colour') + ' ' + c.hex }); const i = h('i'); i.style.background = c.hex; b.append(i);
        b.addEventListener('click', () => upd(c.hex)); swatches.append(b);
      });
      ci.addEventListener('input', () => upd(ci.value)); hx.addEventListener('input', () => upd(hx.value.trim()));
      const note = h('textarea', { id: 'pmr-cnote', 'aria-label': 'Note' }); const err = h('p', { class: 'err', role: 'alert' });
      const save = h('button', { type: 'button', class: 'btn pri', text: 'Save as a suggestion' });
      save.addEventListener('click', async () => {
        save.disabled = true;
        try { await api({ op: 'create', page: PAGE, mark: { type: 'palette', scope: 'element', prop: d.prop, hex: d.hex, note: note.value, path: cssPath(el), snippet: snippetOf(el) } }); closeSheet(); await load(); toast('Colour suggestion saved.'); } catch (e2) { err.textContent = e2.message; save.disabled = false; }
      });
      openSheet('Make this ' + describe(el).toLowerCase() + ' a new colour', [
        h('p', { class: 'quote', text: snippetOf(el) }),
        h('label', { text: 'Colour what?' }), chipGroup('Colour what', [['background', 'Background'], ['text', 'Text'], ['border', 'Edge']], d.prop, (v) => { d.prop = v; unpreviewEls(); previewEl(el, d.prop, d.hex); }),
        h('label', { text: 'Colour (it shows on the page now, as a preview)' }), swatches, h('div', { class: 'row' }, ci, hx),
        h('label', { for: 'pmr-cnote', text: 'Note (optional)' }), note, err,
        h('div', { class: 'row' }, save, h('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: closeSheet })),
      ], () => { unpreviewEls(); });
      previewEl(el, d.prop, d.hex);
    });
    if (!drawer.hidden && matchMedia('(max-width:700px)').matches) closePanel();
  }

  /* ---------- the panel ---------- */
  let panelFocus = null;
  function openPanel(tab, focusId) {
    panelTab = tab; panelFocus = focusId || null; if (focusId) { openItem = focusId; const m = store.marks.find((x) => x.id === focusId); if (m && fStatus !== 'all' && m.status !== fStatus) fStatus = 'all'; }
    drawer.hidden = false; ui.classList.add('dopen'); $('[data-t="panel"]').setAttribute('aria-expanded', 'true'); renderPanel();
    if (focusId) { const it = drawer.querySelector('[data-id="' + focusId + '"]'); if (it) { it.scrollIntoView({ block: 'nearest' }); it.focus({ preventScroll: true }); } flash(focusId); }
    else { const t = drawer.querySelector('[aria-selected="true"]'); if (t) t.focus(); }
  }
 function closePanel() { drawer.hidden = true; ui.classList.remove('dopen'); $('[data-t="panel"]').setAttribute('aria-expanded', 'false'); $('[data-t="panel"]').focus(); }
  const nameOf = (w) => (store.people.find((p) => p.id === w) || { name: w }).name;
  function renderPanel() {
    if (drawer.hidden) return;
    const keepScroll = drawer.querySelector('.dbody') ? drawer.querySelector('.dbody').scrollTop : 0;
    const tabs = [['page', 'This page'], ['all', 'All pages'], ['pages', 'Pages'], ['colours', 'Colours']];
    const tabEls = tabs.map(([k, t]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(panelTab === k), onclick: () => { panelTab = k; panelFocus = null; renderPanel(); } }, t));
    const head = h('div', { class: 'dhead' },
      h('div', { class: 'top' }, h('h2', { text: 'Review' }),
        OWNER ? h('a', { class: 'btn sm', href: BASE + '?review-export=md', text: 'Export', title: 'Download every mark as Markdown', style: 'display:inline-flex;align-items:center;text-decoration:none' }) : null,
        h('button', { type: 'button', class: 'btn sm', text: 'Close', 'aria-label': 'Close the panel', onclick: closePanel })),
      h('div', { class: 'tabs', role: 'tablist' }, tabEls));
    const parts = [head];
    if (panelTab === 'page' || panelTab === 'all') {
      const sSel = h('select', { 'aria-label': 'Show status' }, ...[['open', 'Open'], ['done', 'Done'], ['wont', "Won't do"], ['all', 'Every status']].map(([v, t]) => h('option', { value: v, text: t, selected: v === fStatus })));
      const wSel = h('select', { 'aria-label': 'Show marks by' }, h('option', { value: 'all', text: 'Everyone' }), ...store.people.map((p) => h('option', { value: p.id, text: p.name, selected: p.id === fWho })));
      if (fWho === 'all') wSel.value = 'all';
      sSel.addEventListener('change', () => { fStatus = sSel.value; renderPanel(); }); wSel.addEventListener('change', () => { fWho = wSel.value; renderPanel(); });
      parts.push(h('div', { class: 'filters' }, sSel, wSel));
      let ms = panelTab === 'page' ? pageMarks() : store.marks.slice();
      ms = ms.filter((m) => (fStatus === 'all' || m.status === fStatus) && (fWho === 'all' || m.author === fWho));
      const order = store.pages.map((p) => p.page);
      ms.sort((a, b) => (panelTab === 'all' ? (order.indexOf(a.page.replace(/\?.*$/, '')) - order.indexOf(b.page.replace(/\?.*$/, ''))) || a.page.localeCompare(b.page) : 0) || a.n - b.n);
      const body = h('div', { class: 'dbody' });
      if (!ms.length) body.append(h('p', { class: 'empty', text: panelTab === 'page' ? 'No marks here yet with these filters. Pick a tool below to start.' : 'No marks with these filters.' }));
      ms.forEach((m) => body.append(itemEl(m, panelTab === 'all')));
      parts.push(body);
    } else if (panelTab === 'pages') parts.push(pagesEl());
    else parts.push(coloursEl());
    drawer.replaceChildren(...parts);
    const b = drawer.querySelector('.dbody'); if (b && !panelFocus) b.scrollTop = keepScroll;
  }
  function itemEl(m, showPage) {
    const a = anchored.get(m.id); const here = m.page === PAGE; const mine = m.author === C.who;
    const it = h('article', { class: 'item' + (openItem === m.id ? ' on' : ''), 'data-id': m.id, tabindex: '-1', 'aria-label': 'Mark ' + m.n });
    const st = h('span', { class: 'st ' + m.status, text: STATUS[m.status] || m.status });
    it.append(h('div', { class: 'ih' }, h('span', { class: 'num', text: String(m.n) }), h('span', { class: 'kind', text: m.type === 'element' ? ACTION[m.action] : m.type === 'palette' ? (m.scope === 'site' ? 'Colour palette' : 'Colour change') : TYPE[m.type] }), st,
      showPage ? h('span', { class: 'pg', text: (store.pages.find((p) => p.page === m.page.replace(/\?.*$/, '')) || { title: m.page }).title + (m.page.includes('?') ? ' (' + m.page.split('=')[1] + ')' : '') }) : null));
    if (m.quote) it.append(h('p', { class: 'q' + (m.type === 'strike' || m.type === 'replace' ? ' x' : ''), text: clip(m.quote.exact, 300) }));
    if (m.type === 'replace') it.append(h('p', { class: 'new', text: '→ ' + m.replacement }));
    if (m.type === 'pin' || m.type === 'element' || (m.type === 'palette' && m.scope === 'element')) it.append(h('p', { class: 'meta', text: 'On: ' + (m.snippet || m.path) }));
    if (m.type === 'palette') {
      const sw = h('div', { class: 'sw' });
      if (m.scope === 'element') { const i = h('i'); i.style.background = m.hex; sw.append(h('span', {}, i, ({ background: 'Background ', text: 'Text ', border: 'Edge ' })[m.prop] + m.hex)); }
      else {
        if (m.name) it.append(h('p', { class: 'kind', text: m.name }));
        m.colors.forEach((c) => { const i = h('i'); i.style.background = c.hex; sw.append(h('span', { title: c.was && c.was !== c.hex ? 'was ' + c.was : '' }, i, (c.name || (ROLES.find((r) => r[0] === c.role) || [, 'Colour'])[1]) + ' ' + c.hex + (c.was && c.was !== c.hex ? ' (was ' + c.was + ')' : ''))); });
      }
      it.append(sw);
    }
    if (m.note) it.append(h('p', { text: m.note }));
    it.append(h('p', { class: 'meta', text: nameOf(m.author) + ' · ' + when(m.created) + (m.edited ? ' · edited ' + when(m.edited) : '') }));
    if (here && a && !a.ok && m.type !== 'note' && !(m.type === 'palette' && m.scope === 'site')) it.append(h('p', { class: 'warn', text: m.quote ? "Couldn't find this text on the page any more." : "Couldn't find this part of the page any more." }));
    if (here && a && a.ok && a.hidden) it.append(h('p', { class: 'warn', text: 'This part is hidden at this screen width.' }));
    const acts = h('div', { class: 'acts' });
    if (here && a && a.ok) acts.append(h('button', { type: 'button', class: 'btn sm', text: 'Show on page', onclick: () => { if (matchMedia('(max-width:700px)').matches) closePanel(); flash(m.id); } }));
    if (!here) acts.append(h('button', { type: 'button', class: 'btn sm', text: 'Open page', onclick: () => { sessionStorage.setItem('pmr-goto', m.id); location.href = BASE + m.page; } }));
    if (m.type === 'palette') {
      const on = previewVars && previewVars.__id === m.id;
      const pv = h('button', { type: 'button', class: 'btn sm', 'aria-pressed': String(!!on || (m.scope === 'element' && [...previewEls.keys()].length > 0 && previewEls.__id === m.id)), text: 'Preview' });
      pv.addEventListener('click', () => {
        if (m.scope === 'site') { applyVars(previewVars && previewVars.__id === m.id ? null : varsOf(m.colors, m.id)); renderPanel(); if (previewVars) toast('Previewing "' + (m.name || 'palette') + '". Press Preview again to stop.'); }
        else if (here) { const el = a && a.target; if (previewEls.__id === m.id) { unpreviewEls(); previewEls.__id = null; } else { unpreviewEls(); previewEl(el, m.prop, m.hex); previewEls.__id = m.id; flash(m.id); } renderPanel(); }
      });
      if (m.scope === 'site' || here) acts.append(pv);
    }
    acts.append(h('button', { type: 'button', class: 'btn sm', text: 'Reply' + (m.replies.length ? ' (' + m.replies.length + ')' : ''), 'aria-expanded': String(openItem === m.id), onclick: () => { openItem = openItem === m.id ? null : m.id; renderPanel(); const ta = drawer.querySelector('[data-id="' + m.id + '"] textarea'); if (ta) ta.focus(); } }));
    if (mine && m.type !== 'palette') acts.append(h('button', { type: 'button', class: 'btn sm', text: 'Edit', onclick: () => composer(Object.assign({}, m)) }));
    if (mine) acts.append(h('button', { type: 'button', class: 'btn sm danger', text: 'Delete', onclick: () => { if (confirm('Delete mark ' + m.n + '?')) send({ op: 'delete', id: m.id }, 'Deleted.'); } }));
    if (OWNER || mine) {
      const sel = h('select', { 'aria-label': 'Status of mark ' + m.n }, ...Object.entries(STATUS).map(([v, t]) => h('option', { value: v, text: t, selected: v === m.status })));
      sel.addEventListener('change', () => send({ op: 'status', id: m.id, status: sel.value }, 'Marked ' + STATUS[sel.value].toLowerCase() + '.'));
      acts.append(sel);
    }
    it.append(acts);
    if (m.replies.length || openItem === m.id) {
      const rs = h('div', { class: 'replies' });
      m.replies.forEach((r) => rs.append(h('div', { class: 'reply' + (r.author === C.who ? ' me' : '') },
        h('div', { class: 'meta', text: nameOf(r.author) + ' · ' + when(r.at) }), h('p', { text: r.text }),
        r.author === C.who ? h('button', { type: 'button', class: 'btn sm danger', text: 'Delete reply', onclick: () => { if (confirm('Delete this reply?')) send({ op: 'unreply', id: m.id, reply: r.id }); } }) : null)));
      if (openItem === m.id) {
        const ta = h('textarea', { 'aria-label': 'Reply to mark ' + m.n, placeholder: 'Write a reply' });
        const go = h('button', { type: 'button', class: 'btn sm pri', text: 'Send reply' });
        go.addEventListener('click', async () => { if (!ta.value.trim()) return; go.disabled = true; if (await send({ op: 'reply', id: m.id, text: ta.value }, 'Reply sent.')) openItem = m.id; else go.disabled = false; });
        rs.append(ta, h('div', { class: 'row' }, go));
      }
      it.append(rs);
    }
    return it;
  }
  function pagesEl() {
    const body = h('div', { class: 'dbody pages' });
    const doneN = store.pages.filter((p) => store.done[p.page] && store.done[p.page][C.who]).length;
    body.append(h('p', { class: 'meta', text: 'You have finished ' + doneN + ' of ' + store.pages.length + ' pages. Tap a page to go there.' }));
    store.pages.forEach((p) => {
      const open = store.marks.filter((m) => m.page.replace(/\?.*$/, '') === p.page && m.status === 'open').length;
      const ticks = store.people.map((u) => { const d = store.done[p.page] && store.done[p.page][u.id]; return h('span', { class: 'tick' + (d ? ' y' : ''), text: u.name + (d ? ': done' : ': not yet') }); });
      body.append(h('a', { href: BASE + p.page, class: p.page === PAGE_FILE ? 'cur' : '', 'aria-current': p.page === PAGE_FILE ? 'page' : null },
        h('span', { class: 't' }, p.title, h('small', { text: open + ' open mark' + (open === 1 ? '' : 's') })), h('span', { style: 'display:flex;flex-direction:column;gap:4px;align-items:flex-end' }, ticks)));
    });
    return body;
  }
  function coloursEl() {
    const body = h('div', { class: 'dbody' });
    const grid = h('div');
    const on = !!previewVars && previewVars.__id === 'draft';
    const live2 = () => { if (previewVars && previewVars.__id === 'draft') applyVars(varsOf(palDraft, 'draft')); };
    palDraft.forEach((c, i) => {
      const role = ROLES.find((r) => r[0] === c.role);
      const ci = h('input', { type: 'color', value: c.hex.toLowerCase(), 'aria-label': (role ? role[1] : 'Colour') + ' colour' });
      const nm = h('input', { type: 'text', value: c.name, 'aria-label': (role ? role[1] : 'Colour') + ' name', maxlength: '40' });
      const hx = h('input', { type: 'text', value: c.hex, 'aria-label': (role ? role[1] : 'Colour') + ' hex code', maxlength: '7' });
      ci.addEventListener('input', () => { c.hex = ci.value.toUpperCase(); hx.value = c.hex; live2(); });
      hx.addEventListener('input', () => { const v = hx.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) { c.hex = v.toUpperCase(); ci.value = v.toLowerCase(); live2(); } });
      nm.addEventListener('input', () => { c.name = nm.value; });
      const rm = role ? null : h('button', { type: 'button', class: 'btn sm danger', text: 'Remove', 'aria-label': 'Remove this colour', onclick: () => { palDraft.splice(i, 1); renderPanel(); } });
      grid.append(h('div', { class: 'prow' }, ci, h('div', { class: 'pcol' },
        h('div', { class: 'lab', text: role ? role[1] + ' (' + role[0] + ')' + (c.was && c.was !== c.hex ? ', was ' + c.was : '') : 'Extra colour' }), h('div', { class: 'pin2' }, nm, hx, rm))));
    });
    const sw = h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), 'data-prev': 'draft', 'aria-label': 'Preview these colours on the site' });
    sw.addEventListener('click', () => { applyVars(previewVars && previewVars.__id === 'draft' ? null : varsOf(palDraft, 'draft')); });
    const pn = h('input', { type: 'text', id: 'pmr-pname', value: palName, maxlength: '80', placeholder: 'e.g. Warmer accents' }); pn.addEventListener('input', () => { palName = pn.value; });
    const note = h('textarea', { id: 'pmr-pnote', 'aria-label': 'Note about this palette' }); const err = h('p', { class: 'err', role: 'alert' });
    const save = h('button', { type: 'button', class: 'btn pri', text: 'Save palette as a suggestion' });
    save.addEventListener('click', async () => {
      save.disabled = true;
      try { await api({ op: 'create', page: PAGE, mark: { type: 'palette', scope: 'site', name: palName, colors: palDraft, note: note.value } }); palName = ''; await load(); toast('Palette saved.'); } catch (e2) { err.textContent = e2.message; save.disabled = false; }
    });
    body.append(
      h('p', { class: 'meta', text: "The site's colours. Change any of them, turn on Preview to see the whole site in them, then save it as a suggestion." }),
      h('div', { class: 'switch' }, sw, h('span', { text: 'Preview on the site' })),
      grid,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn sm', text: 'Add a colour', onclick: () => { palDraft.push({ role: '', name: '', hex: '#23C5E2', was: '' }); renderPanel(); } }),
        h('button', { type: 'button', class: 'btn sm', text: "Back to Peak's colours", onclick: () => { palDraft = ROLES.map(([v, , nm], i) => ({ role: v, name: nm, hex: siteColours[i], was: siteColours[i] })); live2(); renderPanel(); } })),
      h('label', { for: 'pmr-pname', text: 'Palette name (optional)' }), pn,
      h('label', { for: 'pmr-pnote', text: 'Note (optional)' }), note, err, h('div', { class: 'row' }, save),
      h('hr'),
      h('h2', { text: 'Colour one part' }),
      h('p', { class: 'meta', text: 'Pick a button, heading or section and try a colour on it ("make this button this colour").' }),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn pri', text: 'Pick a part of the page', onclick: () => colourPart() })),
      h('hr'),
      h('h2', { text: 'Saved colour suggestions' }));
    const saved = store.marks.filter((m) => m.type === 'palette' && (m.scope === 'site' || m.page === PAGE));
    if (!saved.length) body.append(h('p', { class: 'empty', text: 'None yet.' }));
    saved.forEach((m) => body.append(itemEl(m, m.page !== PAGE)));
    return body;
  }

  /* ---------- start ---------- */
  load().then(() => {
    const go = sessionStorage.getItem('pmr-goto');
    if (go) { sessionStorage.removeItem('pmr-goto'); if (store.marks.some((m) => m.id === go && m.page === PAGE)) setTimeout(() => openPanel('page', go), 300); }
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
})();
