#!/usr/bin/env node
/* Post calendar from the laptop (2026-10-31): load drafts from a manifest, read open change requests, answer one with a new picture or
 * caption. Signs in with the EDITOR code (~/.ssh/post-calendar-editor-code.txt), which can add drafts and pictures but can never approve:
 * everything this loads arrives as an unapproved draft and waits for Matthew. Never prints a code.
 *
 *   node traverse/post-calendar/tools/pc.mjs import <manifest.json> [--dry-run] [--refresh]   (--refresh: posts already loaded get changed pictures, captions, album name and note from the manifest)
 *   node traverse/post-calendar/tools/pc.mjs requests [client]
 *   node traverse/post-calendar/tools/pc.mjs list [client]          (id, time, status, what still blocks Approve)
 *   node traverse/post-calendar/tools/pc.mjs answer <post-id> [--image a.png[,b.png]] [--replace N] [--fb fb.txt] [--ig ig.txt] [--album "Name"]
 *       designed card (19 Nov): [--card-bg photo.jpg|keep [--zoom 1..4] [--x 0..1] [--y 0..1] [--dim 0..0.9] [--card-out look.jpg]] or [--card-orig]
 *   node traverse/post-calendar/tools/pc.mjs card <post-id> <name.card.json> [--keep-orig]   (give a loaded card its recipe: picture, words, approval unchanged)
 *   node traverse/post-calendar/tools/pc.mjs photos <post-id> [--out dir]   (the open change request's photos, saved as request-photo-N.jpg)
 *   node traverse/post-calendar/tools/pc.mjs look <post-id> --card-bg photo.jpg [--zoom --x --y --dim] --card-out look.jpg   (draw only; nothing sent)
 *   30 Nov 2026 (Jen's "!" on the Thanksgiving card waited past Thanksgiving because card words could not be changed from here):
 *   node traverse/post-calendar/tools/pc.mjs card-words <post-id>                    (the words on a designed card, as JSON: what can change)
 *   node traverse/post-calendar/tools/pc.mjs look <post-id> --card-words words.json --card-out look.png   (the card drawn again with new words; nothing sent)
 *   node traverse/post-calendar/tools/pc.mjs answer <post-id> --card-words words.json [--fb ..] [--ig ..] [--note ..]   (the card rebuilt by its month's
 *       build script with the new words: same design; refused when the words don't fit, or the card on the calendar is not what the script draws)
 *   node traverse/post-calendar/tools/pc.mjs notice <post-id> --text "Waiting on Matthew: ..." [--waiting]   (a line the approver sees on the post; --text "" takes it off;
 *       --waiting: it goes by itself when the change request is answered or closed)
 *   node traverse/post-calendar/tools/pc.mjs due [client] [--hours 24]           (posts due within the hours that are not approved: still a draft or waiting on changes; JSON)
 *
 * A manifest is a JSON array; each item:
 *   { "brand": "sixfold" | "surge" | <client id>, "type": "single" | "photoset" (default single),
 *     "date": "YYYY-MM-DD", "time": "15:00" (Mountain; leave both out for "not scheduled yet"), "targets": ["fb", "ig"],
 *     "image": "<path>"  (single; a .mp4 here makes it a video post: Facebook video + Instagram Reel)   or   "images": ["<path>", ...] or [{ "path": "<path>", "caption": "..." }]  (photoset, 2-10),
 *     "fb_caption": "...", "ig_caption": "...", "album": "Facebook album name (photoset)", "note": "shown on the draft only", "sponsor": "optional sponsor label (31 Dec 2026)", "key": "optional id",
 *     "li_caption": "...", "li_comment": "first comment, the place for links" (LinkedIn, Surge only; "targets": ["li"]; a LinkedIn-only post may have no image),
 *     "card": "<name>.card.json" (a designed card's recipe, so Change photo works on the calendar; 19 Nov) }
 *   A newsletter (2026-12-12): { "brand": "sixfold", "type": "newsletter", "subject": "...", "pre": "the preheader", "body": "the newsletter's
 *     markup (# headline, ## section, ## ! call to action, - list, [text](https://link), **bold**, ![alt](https://image))", "date", "time", "note" }.
 *     A draft like any other; only Matthew's own sign-in approves it, and the company's own newsletter sender sends it at its time.
 * Relative image paths are read from the manifest's folder. An item already loaded (same key, or same client, time, pictures and caption)
 * is skipped, so a manifest can be imported again after it grows. Env for tests: PC_BASE (the api address), PC_CODE_FILE. */
import { readFileSync, existsSync, appendFileSync, mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, resolve, dirname, basename, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LOADED = process.env.PC_LOADED || join(dirname(fileURLToPath(import.meta.url)), '..', 'loaded.jsonl');   /* 16 Nov: every draft this tool loads */
/* 2026-12-09: one calendar per company. PC_APP=sixfold|surge|peak|traverse (or --app <company> anywhere on the line) picks it; Sixfold's when
   neither is given. The editor code is the same on all four. */
const APPS = { sixfold: 'posts-ab8c57', surge: 'posts-5b27dc', peak: 'posts-9f88b1', traverse: 'posts-b7bd0e' };
const ai = process.argv.indexOf('--app'); const APP = ai > 1 ? process.argv.splice(ai, 2)[1] : (process.env.PC_APP || 'sixfold');
if (!APPS[APP]) { console.error('no such company calendar: ' + APP + ' (sixfold, surge, peak, traverse)'); process.exit(2); }
const BASE = process.env.PC_BASE || 'https://traverseplatforms.com/' + APPS[APP] + '/api/cal.php';
const CODE_FILE = process.env.PC_CODE_FILE || join(homedir(), '.ssh', 'post-calendar-editor-code.txt');
const BRANDS = { sixfold: 'sixfold', 'sixfold365': 'sixfold', 'sixfold 365': 'sixfold', surge: 'surge' };
let cookie = '';

async function call(action, body, query = '') {
  const o = { method: body ? 'POST' : 'GET', headers: { Cookie: cookie } };
  if (body instanceof FormData) { o.body = body; o.headers['X-PC'] = '1'; }
  else if (body) { o.body = JSON.stringify(body); o.headers['Content-Type'] = 'application/json'; o.headers['X-PC'] = '1'; }
  const r = await fetch(BASE + '?action=' + action + query, o);
  const sc = r.headers.get('set-cookie'); if (sc && /postcal=/.test(sc)) cookie = sc.split(';')[0];
  let j; try { j = await r.json(); } catch { j = { ok: false, error: 'HTTP ' + r.status }; }
  if (!j.ok) throw new Error(action + ': ' + (j.error || 'failed'));
  return j;
}
async function signIn() {
  if (!existsSync(CODE_FILE)) throw new Error('No editor code file at ' + CODE_FILE);
  const code = readFileSync(CODE_FILE, 'utf8').replace(/\D/g, '');
  const j = await call('signin', { code });
  if (j.role !== 'editor') console.log('note: signed in as ' + j.role + ' (' + j.name + ')');
}
async function upload(id, path, extra = {}) {
  const buf = readFileSync(path); const png = /\.png$/i.test(path); const mp4 = /\.mp4$/i.test(path);   /* + an MP4 video for a one-post item (2026-11-05) */
  const fd = new FormData(); fd.append('id', id); for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null) fd.append(k, String(v));
  fd.append('file', new Blob([buf], { type: mp4 ? 'video/mp4' : png ? 'image/png' : 'image/jpeg' }), basename(path));
  return call('upload', fd);
}
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };

async function importManifest(file, dry, refresh = false) {
  const dir = dirname(resolve(file)); const items = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(items)) throw new Error('The manifest must be a JSON array.');
  const plan = items.map((m, n) => {
    const client = BRANDS[String(m.brand || m.client || '').toLowerCase()] || String(m.client || m.brand || '');
    const type = m.type === 'photoset' ? 'photoset' : m.type === 'newsletter' ? 'newsletter' : 'single';   /* + newsletter (2026-12-12): subject, pre, body; no pictures */
    const pics = (type === 'photoset' ? (m.images || []) : type === 'newsletter' ? [] : [m.image]).filter(Boolean).map((x) => (typeof x === 'string' ? { path: x } : x)).map((x) => ({ ...x, path: isAbsolute(x.path) ? x.path : join(dir, x.path) }));
    const missing = pics.filter((x) => !existsSync(x.path)).map((x) => x.path);
    const src = m.key ? 'key:' + m.key : 'manifest:' + createHash('sha1').update([client, m.date || '', m.time || '', type, pics.map((x) => basename(x.path)).join(','), m.fb_caption || m.ig_caption || m.li_caption || m.subject || ''].join('|')).digest('hex').slice(0, 16);
    const card = m.card ? (isAbsolute(m.card) ? m.card : join(dir, m.card)) : null; if (card && !existsSync(card)) missing.push(card);   /* 19 Nov: a designed card's recipe */
    return { n: n + 1, m, client, type, pics, missing, src, card };
  });
  let made = 0, skipped = 0, bad = 0, refreshed = 0;
  for (const it of plan) {
    const label = `#${it.n} ${it.client} ${it.m.date || 'unscheduled'} ${it.m.time || ''}`;
    if (!it.client) { console.log(label + ': no brand/client, skipped'); bad++; continue; }
    if (it.missing.length) { console.log(label + ': picture not found (' + it.missing.join(', ') + '), skipped'); bad++; continue; }
    if (it.type === 'single' && it.pics.length !== 1 && !(it.pics.length === 0 && JSON.stringify(it.m.targets || []) === '["li"]') && !(it.pics.length === 0 && it.m.sponsor)) {   /* a sponsor placeholder may come without its picture (31 Dec 2026) */ console.log(label + ': a single post needs one image, skipped'); bad++; continue; }
    if (it.type === 'newsletter') {   /* 2026-12-12: a newsletter, as a draft; only Matthew approves it on the calendar */
      if (!String(it.m.subject || '').trim() || !String(it.m.body || '').trim()) { console.log(label + ': a newsletter needs a subject and a body, skipped'); bad++; continue; }
      if (dry) { console.log(label + ': would load (newsletter, "' + it.m.subject + '")'); continue; }
      const nb = { client: it.client, type: 'newsletter', subject: it.m.subject, pre: it.m.pre || it.m.preheader || '', body: it.m.body, note: it.m.note || '', src: it.src };
      if (it.m.date && it.m.time) { nb.date = it.m.date; nb.time = it.m.time; } else nb.unscheduled = true;
      const jn = await call('create', nb);
      if (jn.dup && refresh) { await call('edit', { id: jn.dup, subject: nb.subject, pre: nb.pre, body: nb.body, note: nb.note }); console.log(label + ': refreshed on ' + jn.dup + ' (still a draft)'); refreshed++; continue; }
      if (jn.dup) { console.log(label + ': already loaded (' + jn.dup + '), skipped'); skipped++; continue; }
      console.log(label + ': newsletter loaded as draft ' + jn.id); made++; continue;
    }
    if (dry) { console.log(label + `: would load (${it.type}, ${it.pics.length} picture${it.pics.length === 1 ? '' : 's'}, ${(it.m.targets || []).join('+')})`); continue; }
    const body = { client: it.client, type: it.type, targets: it.m.targets || ['fb', 'ig'], fb: it.m.fb_caption || '', ig: it.m.ig_caption || '', li: it.m.li_caption || '', li_comment: it.m.li_comment || '', album: it.m.album || '', note: it.m.note || '', src: it.src, ...(it.m.sponsor ? { sponsor: it.m.sponsor } : {}) };   /* + sponsor label (31 Dec 2026) */
    if (it.m.date && it.m.time) { body.date = it.m.date; body.time = it.m.time; } else body.unscheduled = true;
    const j = await call('create', body);
    if (j.dup && refresh) {   /* already loaded: put up any picture whose bytes changed (same file name, new card) */
      const d = await call('data', null, '&client=' + encodeURIComponent(it.client)); const p = d.posts.find((q) => q.id === j.dup);
      if (!p) { console.log(label + ': already loaded (' + j.dup + ') but not readable, skipped'); skipped++; continue; }
      if (['publishing', 'published'].includes(p.status)) { console.log(label + ': already ' + p.status + ', pictures left as they went'); skipped++; continue; }
      let n = 0;
      for (let i = 0; i < it.pics.length; i++) {
        const buf = readFileSync(it.pics[i].path); const md5 = createHash('md5').update(buf).digest('hex');
        if (p.images[i] && (p.images[i].md5 ? p.images[i].md5 === md5 : p.images[i].bytes === buf.length)) continue;   /* pictures stored before md5 was kept: same size = same file */
        await upload(j.dup, it.pics[i].path, p.images[i] ? { replace: i } : (it.pics[i].caption ? { caption: it.pics[i].caption } : {})); n++;
      }
      /* the words too, when the manifest's differ (the note is never posted; captions and album name as the manifest has them) */
      const patch = {}; for (const [k, v] of [['fb', body.fb], ['ig', body.ig], ['li', body.li], ['li_comment', body.li_comment], ['album', body.album], ['note', body.note], ...(body.sponsor ? [['sponsor', body.sponsor]] : [])]) if ((p[k] || '') !== (v || '')) patch[k] = v;
      if (Object.keys(patch).length) { await call('edit', { id: j.dup, ...patch }); n++; }
      if (it.card) {   /* the recipe, when it is missing, its layer changed, or the card itself was just replaced */
        const lay = createHash('md5').update(readFileSync(readRecipe(it.card).overlay)).digest('hex'); const picsNew = n > (Object.keys(patch).length ? 1 : 0);
        if (!p.card || picsNew || (p.card.overlay && p.card.overlay.md5 !== lay)) { await setCard(j.dup, it.card, !!p.card && !picsNew); n++; }
      }
      if (n) { console.log(label + `: refreshed on ${j.dup}` + (Object.keys(patch).length ? ' (' + Object.keys(patch).join(', ') + ' updated)' : '') + ' (still a draft)'); refreshed++; } else { console.log(label + ': already loaded, unchanged'); skipped++; }
      continue;
    }
    if (j.dup) { console.log(label + ': already loaded (' + j.dup + '), skipped'); skipped++; continue; }
    for (const x of it.pics) await upload(j.id, x.path, { caption: x.caption || undefined, w: it.m.w, h: it.m.h, sec: it.m.sec });   /* w/h/sec: a video's size when the server can't read it */
    if (it.card) await setCard(j.id, it.card);   /* Change photo on the calendar (19 Nov) */
    console.log(label + ': loaded as draft ' + j.id); made++;
    /* 16 Nov: what was handed over, so jen-learn.mjs can compare it with what the approver changed and approved */
    appendFileSync(LOADED, JSON.stringify({ id: j.id, client: body.client || '', date: it.m.date || null, type: body.type, fb: body.fb || '', ig: body.ig || '', li: body.li || '', pics: it.pics.map((x) => basename(x.path)), note: body.note || '', loaded: new Date().toISOString() }) + '\n');
  }
  console.log(`done: ${made} loaded, ${refresh ? refreshed + ' refreshed, ' : ''}${skipped} already there, ${bad} skipped with a problem. Nothing is approved; Matthew approves each post on the calendar.`);
}

async function answer(id) {
  const body = { id, answer: true }; let any = false;
  if (arg('--fb')) { body.fb = readFileSync(arg('--fb'), 'utf8').trim(); any = true; }
  if (arg('--ig')) { body.ig = readFileSync(arg('--ig'), 'utf8').trim(); any = true; }
  if (arg('--album')) { body.album = arg('--album'); any = true; }
  if (arg('--li')) { body.li = readFileSync(arg('--li'), 'utf8').trim(); any = true; }   /* LinkedIn words and first comment (2026-11-18) */
  if (arg('--li-comment')) { body.li_comment = readFileSync(arg('--li-comment'), 'utf8').trim(); any = true; }
  if (arg('--note')) { body.note = arg('--note'); any = true; }   /* what changed, shown on the post (16 Nov) */
  if (arg('--keep')) {   /* 16 Nov: keep these pictures, in this order (1-based, as the post shows them now): removes and reorders */
    const d = await call('data', null, '&client=' + encodeURIComponent(arg('--client') || APP)); const p = d.posts.find((q) => q.id === id); if (!p) throw new Error('no such post: ' + id);
    const n = arg('--keep').split(',').map((x) => Number(x.trim())); if (!n.length || n.some((k) => !(k >= 1 && k <= p.images.length))) throw new Error('--keep takes picture numbers 1..' + p.images.length);
    body.images = n.map((k) => ({ file: p.images[k - 1].file })); any = true;
  }
  const imgs = (arg('--image') || '').split(',').filter(Boolean);
  if (arg('--card-words')) {   /* 30 Nov: the card drawn again by its build script with new words */
    if (imgs.length || arg('--keep') || arg('--card-bg') || process.argv.includes('--card-orig')) throw new Error('--card-words goes without --image, --keep, --card-bg and --card-orig.');
    const r = await rebuildCard(id, arg('--card-words'));
    try {
      const fd = new FormData(); fd.append('id', id); fd.append('recipe', JSON.stringify(r.recipe)); if (!any) fd.append('answer', 'true');
      fd.append('overlay', new Blob([r.layer], { type: 'image/png' }), 'card-layer.png'); fd.append('card', new Blob([r.card], { type: 'image/png' }), 'card.png');
      if (r.file) fd.append('file', new Blob([r.file], { type: 'image/jpeg' }), 'card.jpg');
      await call('cardwords', fd);
    } finally { rmSync(r.out, { recursive: true, force: true }); }
  }
  /* 19 Nov: a designed card with a new photo behind its words (--card-bg photo.jpg, or "keep" to move the one it has), or its original back */
  if (arg('--card-bg') && (imgs.length || arg('--keep'))) throw new Error('--card-bg goes without --image and --keep.');
  if (process.argv.includes('--card-orig')) {
    if (arg('--card-bg') || imgs.length || arg('--keep')) throw new Error('--card-orig goes without --card-bg, --image and --keep.');
    await call('cardorig', { id, answer: any ? undefined : true });
  }
  if (arg('--card-bg')) {
    const { jpg, photo, pos, keepBg } = await drawCardFor(id);
    const fd = new FormData(); fd.append('id', id); fd.append('replace', '0'); fd.append('cardpos', JSON.stringify(pos)); if (!any) fd.append('answer', 'true');
    fd.append('file', new Blob([jpg], { type: 'image/jpeg' }), 'card.jpg'); if (!keepBg) fd.append('cardbg', new Blob([photo], { type: 'image/jpeg' }), 'card-photo.jpg');
    await call('upload', fd);
  }
  if (imgs.length) {
    const rep = arg('--replace');
    for (let i = 0; i < imgs.length; i++) await upload(id, imgs[i], { replace: rep !== undefined ? Number(rep) + i : undefined, answer: !any && i === imgs.length - 1 ? 'true' : undefined });
  }
  if (any) await call('edit', body);
  if (!any && !imgs.length && !arg('--card-bg') && !arg('--card-words') && !process.argv.includes('--card-orig')) throw new Error('Give --image, --card-bg, --card-words, --card-orig, --fb, --ig, --li, --li-comment or --album.');
  console.log('answered: ' + id + ' is back to draft for the approver to look at');
}
/* ---- designed cards (2026-11-19): a card's recipe, and drawing a card with a new photo here the same way the page draws it ----
 * A recipe file (<card>.card.json, written by the month's build script beside the card): { tpl, title, src, w, h, box, base, tint, dim,
 * overlay: "<the see-through layer PNG>", card: "<the card PNG as loaded>" }; paths are relative to the recipe file. */
let SHARP = null;
function sharp() {
  if (!SHARP) { const req = createRequire(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'node_modules', 'x.js')); try { SHARP = req('sharp'); } catch { throw new Error('sharp is not installed in the repository (npm i sharp).'); } }
  return SHARP;
}
export function cardLayout(card, iw, ih, pos) {   /* the same sums as the page (index.html, cardLayout) */
  const [bx, by, bw, bh] = card.box || [0, 0, card.w, card.h]; const s = Math.max(bw / iw, bh / ih) * (pos.zoom || 1); const dw = iw * s, dh = ih * s;
  return { b: { x: bx, y: by, w: bw, h: bh }, dx: bx + (bw - dw) * pos.x, dy: by + (bh - dh) * pos.y, dw, dh };
}
/** the card drawn with a photo: the ground colour, the photo filling the box (cover, then zoom and position), the tint, the words layer on top */
export async function composeCard(card, layerBuf, photoBuf, pos) {
  const S = sharp(); const { data, info } = await S(photoBuf).rotate().toBuffer({ resolveWithObject: true });
  const L = cardLayout(card, info.width, info.height, pos); const { b } = L;
  const dw = Math.max(b.w, Math.round(L.dw)), dh = Math.max(b.h, Math.round(L.dh));
  const left = Math.min(dw - b.w, Math.max(0, Math.round(b.x - L.dx))), top = Math.min(dh - b.h, Math.max(0, Math.round(b.y - L.dy)));
  const crop = await S(data).resize(dw, dh, { fit: 'fill', kernel: 'lanczos3' }).extract({ left, top, width: b.w, height: b.h }).toBuffer();
  const hex = (card.base || '#000000').replace('#', ''); const t = card.tint || [0, 0, 0];
  const layers = [{ input: crop, left: b.x, top: b.y }];
  if (pos.dim > 0) layers.push({ input: { create: { width: b.w, height: b.h, channels: 4, background: { r: t[0], g: t[1], b: t[2], alpha: pos.dim } } }, left: b.x, top: b.y });
  layers.push({ input: layerBuf, left: 0, top: 0 });
  return S({ create: { width: card.w, height: card.h, channels: 3, background: { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) } } }).composite(layers).jpeg({ quality: 92 }).toBuffer();
}
/** a photo made ready to keep as a card's background: upright, at most 2160 px, a fresh JPEG without EXIF (so no location) */
async function bgJpeg(buf) { return sharp()(buf).rotate().resize(2160, 2160, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer(); }
function readRecipe(file) {
  const r = JSON.parse(readFileSync(file, 'utf8')); const dir = dirname(resolve(file));
  const p = (x) => (isAbsolute(x) ? x : join(dir, x));
  if (!r.overlay || !existsSync(p(r.overlay))) throw new Error('recipe ' + file + ': its layer PNG is missing');
  const recipe = { tpl: r.tpl, title: r.title || '', src: r.src || '', w: r.w, h: r.h, box: r.box, base: r.base, tint: r.tint, dim: r.dim };
  return { recipe, overlay: p(r.overlay), card: r.card ? p(r.card) : null };
}
/** give a post on the calendar its card recipe; refuses when the post's picture is not the card the recipe belongs to */
async function setCard(id, file, keep = false) {
  const { recipe, overlay, card } = readRecipe(file);
  const fd = new FormData(); fd.append('id', id); fd.append('recipe', JSON.stringify(recipe)); if (keep) fd.append('orig', 'keep');
  if (card && existsSync(card)) { const buf = readFileSync(card); fd.append('expect_md5', createHash('md5').update(buf).digest('hex')); fd.append('expect_bytes', String(buf.length)); }
  fd.append('overlay', new Blob([readFileSync(overlay)], { type: 'image/png' }), basename(overlay));
  return call('cardset', fd);
}
async function postById(id) {
  const d = await call('data', null, '&client=' + encodeURIComponent(arg('--client') || APP)); const p = d.posts.find((q) => q.id === id);
  if (!p) throw new Error('no such post: ' + id); return p;
}
const media = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('could not fetch ' + url + ' (HTTP ' + r.status + ')'); return Buffer.from(await r.arrayBuffer()); };
/** the open request's photos, saved to a folder (default: the current one) */
/** the card of post <id> drawn with --card-bg (a photo, or "keep") and --x --y --zoom --dim; --card-out saves a copy to look at */
async function drawCardFor(id) {
  const p = await postById(id); if (!p.card || !p.card.overlay) throw new Error(id + ' is not a designed card with a recipe; use --image instead.');
  const keepBg = arg('--card-bg') === 'keep'; if (keepBg && !p.card.bg) throw new Error('the card has no photo yet to move: give --card-bg <photo>');
  const photo = keepBg ? await media(p.card.bg.url) : await bgJpeg(readFileSync(arg('--card-bg')));
  const was = keepBg && p.card.pos ? p.card.pos : {};
  const num = (k, d, lo, hi) => Math.max(lo, Math.min(hi, arg(k) !== undefined && isFinite(+arg(k)) ? +arg(k) : d));   /* the server's limits */
  const pos = { x: num('--x', was.x ?? 0.5, 0, 1), y: num('--y', was.y ?? 0.5, 0, 1), zoom: num('--zoom', was.zoom ?? 1, 1, 4), dim: num('--dim', was.dim ?? p.card.dim ?? 0.5, 0, 0.9) };
  const jpg = await composeCard(p.card, await media(p.card.overlay.url), photo, pos);
  if (arg('--card-out')) writeFileSync(arg('--card-out'), jpg);
  return { jpg, photo, pos, keepBg };
}
/* ---- a designed card's words (2026-11-30). The recipe's src names the build script and the card ("sixfold/content/november-2026/
 * build-november.mjs 2026-11-26-thanksgiving"); the script's --rebuild mode (sixfold/content/card-rebuild.mjs) draws it again with new words.
 * Safe only when: the post's picture is still that card (or the card with a photo behind it), the script still draws the card the calendar
 * has (checked: the script's drawing with the card's current words against the calendar's copy), and the new words fit the design. */
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
function builderOf(card) {
  const m = /^(sixfold\/content\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\/build-[a-z0-9-]+\.mjs) ([a-z0-9-]+)$/.exec(String(card.src || ''));
  if (!m) throw new Error('this card\'s recipe does not name a build script that can draw it again');
  const file = join(REPO, m[1]);
  if (!existsSync(file) || !readFileSync(file, 'utf8').includes('rebuildMain')) throw new Error('the build script ' + m[1] + ' cannot draw a card again with new words');
  return { file, name: m[2] };
}
const runBuilder = (b, args) => spawnSync(process.execPath, [b.file, '--rebuild', b.name, ...args], { encoding: 'utf8', timeout: 300000 });
async function cardWordsShow(id) {
  const p = await postById(id); if (!p.card) throw new Error(id + ' is not a designed card.');
  const r = runBuilder(builderOf(p.card), ['--show']); if (r.status !== 0) throw new Error('cannot read the card\'s words: ' + (r.stderr || '').trim().slice(-300));
  const j = JSON.parse(r.stdout); if (p.card.words) j.words = p.card.words;   /* changed before: these are the words on it now */
  return { post: id, ...j, note: 'Change the values you need and keep the keys; rows keep their number. Plain text; html fields may hold <b>...</b>. Then: pc.mjs answer ' + id + ' --card-words <file>' };
}
/** how different two pictures look (mean of |a-b| over RGB at half size, and the share of pixels off by more than 40) */
async function picDiff(a, b) {
  const S = sharp(), r = async (x) => S(x).removeAlpha().resize(540, 675, { fit: 'fill' }).raw().toBuffer();
  const A = await r(a), B = await r(b); let sum = 0, big = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); sum += d; if (d > 40) big++; }
  return { mean: sum / A.length, big: big / A.length };
}
export async function rebuildCard(id, wordsFile) {
  const p = await postById(id); const c = p.card;
  if (!c || !c.overlay || !c.orig) throw new Error(id + ' is not a designed card with a recipe.');
  if (!['draft', 'approved', 'changes'].includes(p.status)) throw new Error('the post is ' + p.status + ', so it cannot change.');
  const im = p.images[0] || {}; const same = (x, y) => !!x && !!y && (x.md5 && y.md5 ? x.md5 === y.md5 : x.file === y.file);
  const withBg = !!c.bg;
  if (!(same(im, c.orig) || (withBg && c.made && im.md5 === c.made))) throw new Error('the post\'s picture is not its card any more (it was replaced), so the card\'s words are not changed automatically.');
  const b = builderOf(c); const out = mkdtempSync(join(tmpdir(), 'pc-card-'));
  try {
    const args = ['--out', out, '--words', resolve(wordsFile)];
    if (c.words) { writeFileSync(join(out, 'now.json'), JSON.stringify(c.words)); args.push('--from', join(out, 'now.json')); }
    const r = runBuilder(b, args);
    const res = existsSync(join(out, 'result.json')) ? JSON.parse(readFileSync(join(out, 'result.json'), 'utf8')) : { ok: false, why: (r.stderr || r.error || 'the build script failed').toString().trim().slice(-300) };
    if (!res.ok) throw new Error('the card was not drawn again: ' + res.why);
    const d = await picDiff(readFileSync(join(out, 'before.png')), await media(c.orig.url));
    if (d.mean > 3 || d.big > 0.015) throw new Error(`the card on the calendar is not the card its build script draws now (difference ${d.mean.toFixed(1)}/255, ${(d.big * 100).toFixed(1)}% of pixels), so it is not rebuilt automatically.`);
    const rc = JSON.parse(readFileSync(join(out, 'card.json'), 'utf8')); delete rc.overlay; delete rc.card;
    if (rc.tpl !== c.tpl || rc.src !== c.src) throw new Error('the build script draws a different design for this card.');
    const card = readFileSync(join(out, 'card.png')), layer = readFileSync(join(out, 'layer.png'));
    const pos = c.pos || { x: 0.5, y: 0.5, zoom: 1, dim: c.dim ?? 0.5 };
    const file = withBg ? await composeCard(c, layer, await media(c.bg.url), pos) : null;   /* her photo stays behind the new words */
    return { recipe: rc, card, layer, file, out, words: rc.words };
  } catch (e) { rmSync(out, { recursive: true, force: true }); throw e; }
}
async function lookWords(id) {
  const r = await rebuildCard(id, arg('--card-words'));
  try { const o = arg('--card-out'); const buf = r.file || r.card; writeFileSync(o, /\.jpe?g$/i.test(o) ? await sharp()(buf).jpeg({ quality: 92 }).toBuffer() : await sharp()(buf).png().toBuffer()); }
  finally { rmSync(r.out, { recursive: true, force: true }); }
}
/** posts due within `hours` that nobody has approved yet: still a draft, or waiting on a change request (the deadline guard, 30 Nov) */
async function due(client, hours) {
  const d = await call('data', null, '&client=' + encodeURIComponent(client)); const now = Date.now() / 1000;
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return d.posts.filter((p) => p.at && p.at > now && p.at - now <= hours * 3600 && (p.status === 'draft' || p.status === 'changes'))
    .map((p) => ({ post: p.id, client, at: p.at, when: fmt.format(new Date(p.at * 1000)), status: p.openRequest ? 'changes' : p.status, request: p.openRequest ? p.openRequest.text : null, notice: p.notice ? p.notice.text : null, line: (p.fb || p.ig || '').split('\n')[0].slice(0, 80) }));
}
async function photos(id) {
  const out = resolve(arg('--out') || '.'); mkdirSync(out, { recursive: true });
  const r = (await call('requests', null, '&client=' + encodeURIComponent(arg('--client') || APP))).requests.find((q) => q.post === id);
  if (!r) throw new Error('no open change request on ' + id);
  if (!r.photos || !r.photos.length) { console.log('the request has no photos'); return; }
  for (const [i, x] of r.photos.entries()) {
    const res = await fetch(BASE + '?action=reqphoto&post=' + encodeURIComponent(id) + '&f=' + encodeURIComponent(x.file), { headers: { Cookie: cookie } });
    if (!res.ok) throw new Error('photo ' + (i + 1) + ': HTTP ' + res.status);
    const f = join(out, `request-photo-${i + 1}${x.file.endsWith('.png') ? '.png' : '.jpg'}`); writeFileSync(f, Buffer.from(await res.arrayBuffer())); console.log(f);
  }
}
async function note(id) {   /* 16 Nov: a note on the post WITHOUT answering the request (e.g. why it could not be done) */
  if (!arg('--note')) throw new Error('Give --note "text".');
  await call('edit', { id, note: arg('--note') }); console.log('note set on ' + id + ' (request still open)');
}

const [cmd, a1] = process.argv.slice(2);
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) try {   /* run as a command (the card drawing above can also be imported) */
  await signIn();
  if (cmd === 'import' && a1) await importManifest(a1, process.argv.includes('--dry-run'), process.argv.includes('--refresh'));
  else if (cmd === 'requests') console.log(JSON.stringify((await call('requests', null, a1 ? '&client=' + encodeURIComponent(a1) : '')).requests, null, 2));
  else if (cmd === 'answer' && a1) await answer(a1);
  else if (cmd === 'note' && a1) await note(a1);
  else if (cmd === 'card' && a1 && process.argv[4]) { const j = await setCard(a1, process.argv[4], process.argv.includes('--keep-orig')); console.log('card recipe set on ' + a1 + ' (' + j.post.card.tpl + '); its picture, words and approval are unchanged'); }
  else if (cmd === 'photos' && a1) await photos(a1);
  else if (cmd === 'look' && a1 && arg('--card-bg') && arg('--card-out')) { await drawCardFor(a1); console.log('drawn (nothing sent): ' + arg('--card-out')); }
  else if (cmd === 'look' && a1 && arg('--card-words') && arg('--card-out')) { await lookWords(a1); console.log('drawn with the new words (nothing sent): ' + arg('--card-out')); }
  else if (cmd === 'card-words' && a1) console.log(JSON.stringify(await cardWordsShow(a1), null, 2));
  else if (cmd === 'notice' && a1 && arg('--text') !== undefined) { await call('notice', { id: a1, text: arg('--text'), kind: process.argv.includes('--waiting') ? 'waiting' : 'info' }); console.log(arg('--text') ? 'notice set on ' + a1 : 'notice taken off ' + a1); }
  else if (cmd === 'due') console.log(JSON.stringify(await due(a1 && !a1.startsWith('--') ? a1 : 'sixfold', Number(arg('--hours') || 24)), null, 2));
  else if (cmd === 'list') {   /* one client's posts: id, time (Mountain), status, what still blocks Approve */
    const d = await call('data', null, '&client=' + encodeURIComponent(a1 || APP));
    const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    for (const p of d.posts) console.log([p.id, p.at ? fmt.format(new Date(p.at * 1000)) : 'unscheduled', p.openRequest ? 'changes' : p.status, p.type, p.targets.join('+'), p.problems.join(' ') || 'ready'].join(' | '));
  }
  else { console.log('usage: pc.mjs import <manifest.json> [--dry-run] | requests [client] | answer <post-id> [--image f] [--replace N] [--keep 1,3,2] [--card-bg photo|keep [--zoom Z --x X --y Y --dim D --card-out f]] [--card-orig] [--fb f] [--ig f] [--note text] | note <post-id> --note text | card <post-id> <recipe.card.json> [--keep-orig] | photos <post-id> [--out dir] | look <post-id> --card-bg f --card-out f | look <post-id> --card-words w.json --card-out f | card-words <post-id> | notice <post-id> --text "..." [--waiting] | due [client] [--hours 24]'); process.exitCode = 1; }
} catch (e) { console.error(String(e.message || e)); process.exitCode = 1; }
finally { if (cookie) try { await call('signout', {}); } catch {} }   /* 29 Nov: each run signed in and left its session on the server for a year (about 144 a day from the request watcher) */
