/* Rebuild one designed Sixfold 365 card with new words (30 Nov 2026, Matthew: card text changes handled automatically).
   Jen asked for "!" at the end of the Thanksgiving card's headline on 24 Nov; the request helper could only change captions, so the post
   sat in "changes" past Thanksgiving. Each month's build script (build-november.mjs, build-december.mjs, 365-social-2026-10/job-photo-
   posts/build-posts.mjs) now has a --rebuild mode that uses THIS file: the same template, fonts, badge and layout as the card that was
   loaded, only the words differ. Nothing here touches the calendar: pc.mjs (answer/look --card-words) runs the script and sends the result.

     node <build script> --rebuild <name> --show                              the card's words as JSON (what can change)
     node <build script> --rebuild <name> [--from now.json] [--words new.json] --out <dir>
        now.json: the words the card on the calendar has now (when it was rebuilt before); new.json: the words wanted.
        Writes <dir>/before.png (the card with now.json's words, to compare with the calendar's copy), card.png, layer.png (the see-through
        words layer for Change photo), card.json (its recipe, words included) and result.json { ok, why }. ok is false when the new words do
        not fit the card (a line runs past its box, the kicker wraps, text overlaps the badge), or a word is not allowed.
   Words are plain text; a few fields (marked html in --show) may hold <b>...</b> for the gold bold words. Same keys as --show, the same
   number of rows; nothing else changes (colours, fonts, badge, phone number, photo). */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CHROME = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
const arg = (argv, k) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : undefined; };
const MAX = { kicker: 40, head: 90, sub: 240, foot: 160, k: 60, d: 110 };

/** a <script> that measures the laid-out card and writes how far each rule is broken (in px, or extra lines) into
    <html data-fit="{...}">, read back with --dump-dom. spec: inside [[box, items]] (items must sit inside box), apart [[a, b]] (must not
    overlap), text [sel] (no word runs past its box), oneLine [sel] (must stay on one line). The new card is compared with the card as it
    is now: a rule may not be broken by more than it already is (some cards were designed a few px over their box). */
export function fitProbe(spec) {
  return `<script>(document.fonts ? document.fonts.ready : Promise.resolve()).then(function () {
  var S = ${JSON.stringify(spec)}, m = {}, q = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }, r = function (e) { return e.getBoundingClientRect(); };
  var put = function (k, v) { m[k] = Math.max(m[k] || 0, Math.round(Math.max(0, v))); };
  (S.inside || []).forEach(function (x) { var k = x[1] + ' runs outside ' + x[0]; put(k, 0); q(x[0]).forEach(function (b) { var B = r(b); q(x[1]).forEach(function (e) { var E = r(e); if (E.width) put(k, Math.max(B.top - E.top, E.bottom - B.bottom, B.left - E.left, E.right - B.right)); }); }); });
  (S.apart || []).forEach(function (x) { var k = x[0] + ' overlaps ' + x[1]; put(k, 0); q(x[0]).forEach(function (a) { q(x[1]).forEach(function (b) { var A = r(a), B = r(b); if (A.width && B.width) put(k, Math.min(A.right - B.left, B.right - A.left, A.bottom - B.top, B.bottom - A.top)); }); }); });
  (S.text || []).forEach(function (s) { var k = s + ': a word is too long for the line'; put(k, 0); q(s).forEach(function (e) { put(k, e.scrollWidth - e.clientWidth); }); });
  (S.oneLine || []).forEach(function (s) { var k = s + ' wraps onto a second line'; put(k, 0); q(s).forEach(function (e) { var g = document.createRange(); g.selectNodeContents(e); var tops = {}; Array.prototype.forEach.call(g.getClientRects(), function (c) { if (c.width > 1) tops[Math.round(c.top / 4)] = 1; }); put(k, Object.keys(tops).length - 1); }); });
  document.documentElement.setAttribute('data-fit', JSON.stringify(m));
});</script>`;
}
export function shot(htmlFile, png, w, h, clear = false) {
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', `--window-size=${w},${h}`, `--screenshot=${png}`, '--virtual-time-budget=4000', ...(clear ? ['--default-background-color=00000000'] : []), pathToFileURL(htmlFile).href], { stdio: 'ignore', timeout: 90000 });
  if (!existsSync(png)) throw new Error('Chrome made no picture of ' + htmlFile);
}
function measure(htmlFile, w, h) {
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', `--window-size=${w},${h}`, '--virtual-time-budget=4000', '--dump-dom', pathToFileURL(htmlFile).href], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 90000 }).toString('utf8');
  const m = /<html[^>]*\sdata-fit="([^"]*)"/.exec(dom); if (!m) throw new Error('the layout could not be measured');
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}
/** the rules the new card breaks by more than the card as it is now (2 px leeway) */
function worse(now, next) { return Object.keys(next).filter((k) => next[k] > (now[k] || 0) + (/wraps/.test(k) ? 0 : 2)).map((k) => k + (/wraps/.test(k) ? '' : ' (by ' + next[k] + ' px)')); }
const withProbe = (html, spec) => html.replace(/<\/body>/i, fitProbe(spec) + '</body>');

/** a words value made safe: plain text, or (html fields) plain text with <b>...</b>; & is written &amp; for the page */
export function cleanWord(v, key, html) {
  if (typeof v !== 'string') throw new Error(`"${key}" must be text`);
  const t = v.replace(/\s+/g, ' ').trim(); const lim = MAX[key] || 120;
  if (!t) throw new Error(`"${key}" is empty`);
  if (t.replace(/<\/?b>/g, '').length > lim) throw new Error(`"${key}" is longer than ${lim} characters`);
  if (/[<>]/.test(html ? t.replace(/<\/?b>/g, '') : t)) throw new Error(`"${key}" may not hold < or >` + (html ? ' (only <b>...</b>)' : ''));
  if ((t.match(/<b>/g) || []).length !== (t.match(/<\/b>/g) || []).length) throw new Error(`"${key}": every <b> needs its </b>`);
  return t;
}
/** words as the page needs them: & -> &amp; (html fields keep <b>) */
export const toHtml = (t) => t.replace(/&(?!amp;|lt;|gt;|quot;|#\d+;)/g, '&amp;');
export const fromHtml = (t) => String(t).replace(/&amp;/g, '&');

/** check new words against the card's current words: same keys, same number of rows, each value cleaned */
export function checkWords(cur, next, htmlKeys = []) {
  const out = {};
  for (const k of Object.keys(next)) if (!(k in cur)) throw new Error(`"${k}" is not on this card (it has: ${Object.keys(cur).join(', ')})`);
  for (const k of Object.keys(cur)) {
    const v = k in next ? next[k] : cur[k];
    if (Array.isArray(cur[k])) {
      if (!Array.isArray(v) || v.length !== cur[k].length) throw new Error(`"${k}" must keep its ${cur[k].length} ${k === 'note' ? 'lines' : 'rows'}`);
      out[k] = v.map((x, i) => (Array.isArray(cur[k][i]) ? (Array.isArray(x) && x.length === cur[k][i].length ? x.map((y, j) => cleanWord(y, j ? 'd' : 'k', false)) : (() => { throw new Error(`"${k}" row ${i + 1} must keep its ${cur[k][i].length} parts`); })()) : cleanWord(x, j0(k, i), false)));
    } else out[k] = cleanWord(v, k, htmlKeys.includes(k));
  }
  return out;
}
const j0 = (k, i) => (k === 'note' ? (i ? 'd' : 'k') : k);

/** the --rebuild mode of a build script. b: { name(p), find(name), words(p) -> {..}, html: [keys that may hold <b>], apply(p, words) -> p',
    prepare(p) (async, before drawing: e.g. a photo band), page(p) -> html, layerPage(p) -> html, recipe(p, words) -> recipe object, fitFor(p) -> spec (or fit: spec),
    w, h } */
export async function rebuildMain(b, argv = process.argv) {
  const name = arg(argv, '--rebuild'); const p = name && b.find(name);
  const fail = (why, out) => { if (out) { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'result.json'), JSON.stringify({ ok: false, why }) + '\n'); } console.error('cannot rebuild: ' + why); process.exit(2); };
  if (!p) fail('no card called ' + name + ' in this build script', arg(argv, '--out'));
  const base = b.words(p);
  if (argv.includes('--show')) { console.log(JSON.stringify({ card: name, html: b.html || [], words: base }, null, 2)); process.exit(0); }
  const out = arg(argv, '--out'); if (!out) fail('give --out <dir>');
  mkdirSync(out, { recursive: true });
  try {
    const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
    const now = arg(argv, '--from') ? checkWords(base, read(arg(argv, '--from')), b.html) : base;
    const next = arg(argv, '--words') ? checkWords(base, read(arg(argv, '--words')), b.html) : now;
    const pNow = b.apply(p, now), pNext = b.apply(p, next);
    if (b.prepare) { await b.prepare(pNow); await b.prepare(pNext); }
    const W = b.w || 1080, H = b.h || 1350;
    const f = (x) => join(out, x);
    writeFileSync(f('before.html'), b.page(pNow)); shot(f('before.html'), f('before.png'), W, H);
    writeFileSync(f('card.html'), b.page(pNext)); shot(f('card.html'), f('card.png'), W, H);
    writeFileSync(f('layer.html'), b.layerPage(pNext)); shot(f('layer.html'), f('layer.png'), W, H, true);
    const fitOf = (pp, layer) => { const n = layer ? 'fit-layer-' : 'fit-'; const h = f(n + (pp === pNow ? 'now' : 'new') + '.html'); writeFileSync(h, withProbe(layer ? b.layerPage(pp) : b.page(pp), b.fitFor ? b.fitFor(pp) : b.fit)); return measure(h, W, H); };
    const bad = [...new Set([...worse(fitOf(pNow, false), fitOf(pNext, false)), ...worse(fitOf(pNow, true), fitOf(pNext, true))])];
    writeFileSync(f('card.json'), JSON.stringify({ ...b.recipe(pNext, next), words: next, overlay: 'layer.png', card: 'card.png' }, null, 2) + '\n');
    const res = bad.length ? { ok: false, why: 'the new words do not fit the card: ' + bad.join('; ') } : { ok: true, words: next };
    writeFileSync(f('result.json'), JSON.stringify(res, null, 2) + '\n'); console.log(JSON.stringify(res)); process.exit(res.ok ? 0 : 2);
  } catch (e) { fail(String(e.message || e), out); }
}
