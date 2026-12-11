// Peak Design studio: "what Peak's posts look like" (11 Dec 2026). Matthew: "use the memory bank we have of all the peak posts. Have it look at
// the website, have it look at the facebook and instagram posts so it can get an idea of what each image ideally should look like."
//
// READ ONLY everywhere: GET requests to graph.facebook.com (Peak's own Page and Instagram account, the same token and page-token route as
// matthew/clients/peak-pickleball/tools/meta-pull.mjs: ~/.ssh/traverse-meta-token.txt, never printed, logged or written), GET of the picture
// links those answers give, and GET of peakpickleball.us. Nothing is posted, changed or deleted on Facebook, Instagram or the website.
//
// It picks Peak's best-reached posts (from the Meta store data/pulls/store/meta/posts and ig-media, kept by meta-pull.mjs) plus the most
// recent, fetches each one's picture and full caption, makes a small copy of each (480 px JPEG, drawn again: no metadata), notes the
// website's headings, colours and fonts and a few of its pictures, and sends it all to the Peak server:
//   ~/www/traverseplatforms.com/peak-desk-data/design/reference/ (0700; files 0600): index.json, thumbs/<id>.jpg, site.md, site/*.jpg
// Then the server writes the style summary from them (php assistant-private/design-chat.php --style), unless --no-style.
// Prints counts only. Weekly on the VM (systemd --user peak-design-reference.timer); by hand when wanted:
//   node matthew/peak-pickleball-sponsorship/tools/design-reference.mjs [--dry-run] [--no-style] [--top N] [--recent N]
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const STORE = join(HERE, '..', '..', 'clients', 'peak-pickleball', 'data', 'pulls', 'store', 'meta');
const V = 'https://graph.facebook.com/v21.0/';
const PAGE_ID = '299821419887153';
const SITE_URL = 'https://peakpickleball.us/';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) || d : d; };
const DRY = process.argv.includes('--dry-run'), NOSTYLE = process.argv.includes('--no-style'), TOP = arg('--top', 45), RECENT = arg('--recent', 15);
const SG = (process.env.JARVIS_SG || `bash ${join(homedir(), 'jarvis', 'bin', 'sg.sh')} trav`).split(' ');
const PY = existsSync(join(homedir(), 'jarvis', 'venv-heif', 'bin', 'python')) ? join(homedir(), 'jarvis', 'venv-heif', 'bin', 'python') : 'python3';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, headers = {}, kind = 'json') {
  for (let i = 0; i < 4; i++) {
    await sleep(250);
    let r; try { r = await fetch(url, { method: 'GET', headers, redirect: 'follow' }); } catch { await sleep(2000 * (i + 1)); continue; }
    if (r.status === 429 || r.status >= 500) { await sleep(5000 * (i + 1)); continue; }
    if (kind === 'json') { const j = await r.json().catch(() => null); return { status: r.status, json: j }; }
    if (kind === 'text') return { status: r.status, text: await r.text() };
    return { status: r.status, buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' };
  }
  return { status: 0 };
}
const TOKEN = readFileSync(join(homedir(), '.ssh', 'traverse-meta-token.txt'), 'utf8').trim();
const g = async (path, q, tok) => { const u = new URL(V + path); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v); const r = await get(u.toString(), { Authorization: 'Bearer ' + tok }); return r.json && !r.json.error && r.status === 200 ? r.json : { error: r.json && r.json.error ? `${r.json.error.code} ${String(r.json.error.message).slice(0, 100)}` : 'http ' + r.status }; };

/* the store's rows (counts only), best first */
const rows = (series) => { const d = join(STORE, series); if (!existsSync(d)) return []; const o = []; for (const f of readdirSync(d).filter((x) => x.endsWith('.json.gz'))) { try { o.push(...JSON.parse(gunzipSync(readFileSync(join(d, f))).toString())); } catch {} } return o; };
const fb = rows('posts').map((r) => ({ platform: 'Facebook', gid: r.id, date: r.created || r.date, score: (r.reach || r.views || 0) + 10 * ((r.reactions || 0) + (r.comments || 0) + (r.shares || 0)), reach: r.reach || r.views || 0 }));
const ig = rows('ig-media').map((r) => ({ platform: 'Instagram', gid: r.id, date: r.created || r.date, score: (r.reach || 0) + 10 * ((r.likes || 0) + (r.comments || 0)), reach: r.reach || 0 }));
const uniq = new Map(); for (const r of [...fb, ...ig]) if (r.gid && !uniq.has(r.gid)) uniq.set(r.gid, r);
const all = [...uniq.values()];
const pick = new Map();
for (const r of [...all].sort((a, b) => b.score - a.score).slice(0, TOP)) pick.set(r.gid, r);
for (const r of [...all].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, RECENT)) pick.set(r.gid, r);
console.log(`design reference: ${all.length} posts in the store (${fb.length} Facebook, ${ig.length} Instagram); ${pick.size} picked`);

const acc = await g('me/accounts', { fields: 'id,access_token,instagram_business_account', limit: '50' }, TOKEN);
const pg = (acc.data || []).find((p) => p.id === PAGE_ID);
if (!pg) { console.log('design reference: FAILED, Peak’s Page is not reachable with the token (' + (acc.error || 'not in its accounts') + '); nothing changed'); process.exit(1); }
const PT = pg.access_token;
const T = mkdtempSync(join(tmpdir(), 'dsref-')); mkdirSync(join(T, 'raw')); mkdirSync(join(T, 'out', 'thumbs'), { recursive: true }); mkdirSync(join(T, 'out', 'site'), { recursive: true });
const items = []; let noPic = 0, errs = 0; const why = {};
try {
  for (const r of pick.values()) {
    const fbp = r.platform === 'Facebook';
    const j = await g(r.gid, { fields: fbp ? 'full_picture,message,created_time' : 'media_type,media_url,thumbnail_url,caption,timestamp' }, PT);
    if (j.error) { errs++; why[j.error] = (why[j.error] || 0) + 1; continue; }
    const url = fbp ? j.full_picture : (j.media_type === 'VIDEO' ? j.thumbnail_url : j.media_url);
    if (!url) { noPic++; continue; }
    const im = await get(url, {}, 'buf');
    if (im.status !== 200 || !/^image\//.test(im.type) || !im.buf || im.buf.length < 500) { noPic++; continue; }
    const id = (fbp ? 'fb-' : 'ig-') + String(r.gid).replace(/[^0-9_]/g, '').replace(/_/g, '-').slice(-30);
    writeFileSync(join(T, 'raw', id), im.buf);
    items.push({ id, platform: r.platform, date: r.date, reach: r.reach, score: r.score, kind: fbp ? 'post' : String(j.media_type || '').toLowerCase(), caption: Array.from(String((fbp ? j.message : j.caption) || '')).slice(0, 600).join('').toWellFormed() });   /* whole characters: a cut emoji breaks the JSON for PHP */
  }
  /* the website: headings, colours, fonts, and its larger pictures (GET only) */
  const site = await get(SITE_URL, { 'User-Agent': 'Mozilla/5.0 (compatible; design-reference)' }, 'text'); let siteImgs = 0;
  if (site.status === 200 && site.text) {
    const h = site.text, strip = (x) => x.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, '’').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
    const heads = [...h.matchAll(/<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => 'h' + m[1] + ': ' + strip(m[2])).filter((x) => x.length > 4).slice(0, 25);
    const cnt = (re) => { const c = {}; for (const m of h.matchAll(re)) { const k = m[1].toLowerCase(); c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} (${n})`).join(', '); };
    const title = strip((h.match(/<title>([\s\S]*?)<\/title>/i) || ['', ''])[1]);
    const md = [`# peakpickleball.us (read ${new Date().toISOString().slice(0, 10)})`, '', 'Title: ' + title, '', 'Headings:', ...heads.map((x) => '- ' + x), '', 'Colours used most: ' + cnt(/(#[0-9a-f]{6})\b/gi), '', 'Fonts named: ' + cnt(/font-family\s*:\s*["']?([A-Za-z][A-Za-z0-9 -]{2,40})/gi)].join('\n');
    writeFileSync(join(T, 'out', 'site.md'), md + '\n');
    const srcs = [...new Set([...h.matchAll(/<img[^>]+?(?:data-src|src)=["']([^"']+\.(?:jpe?g|png|webp))[^"']*["']/gi)].map((m) => new URL(m[1], SITE_URL).toString()))].filter((u) => !/logo|icon|favicon|-150x|-100x/i.test(u)).slice(0, 8);
    for (const u of srcs) { if (siteImgs >= 4) break; const im = await get(u, { 'User-Agent': 'Mozilla/5.0 (compatible; design-reference)' }, 'buf'); if (im.status === 200 && /^image\//.test(im.type) && im.buf.length > 20000) { writeFileSync(join(T, 'raw', 'site-' + (++siteImgs)), im.buf); } }
  }
  /* small copies, drawn again (no metadata) */
  const py = `import sys,os\nfrom PIL import Image\nraw,out=sys.argv[1],sys.argv[2]\nok=0\nfor f in sorted(os.listdir(raw)):\n  try:\n    im=Image.open(os.path.join(raw,f)); im.load(); im=im.convert('RGB'); im.thumbnail((480,480))\n    d=os.path.join(out,'site',f+'.jpg') if f.startswith('site-') else os.path.join(out,'thumbs',f+'.jpg')\n    im.save(d,'JPEG',quality=80); ok+=1\n  except Exception as e:\n    print('skip',f,file=sys.stderr)\nprint(ok)\n`;
  writeFileSync(join(T, 'thumb.py'), py);
  const made = execFileSync(PY, ['-I', join(T, 'thumb.py'), join(T, 'raw'), join(T, 'out')], { encoding: 'utf8' }).trim();
  const kept = items.filter((it) => existsSync(join(T, 'out', 'thumbs', it.id + '.jpg')));
  writeFileSync(join(T, 'out', 'index.json'), JSON.stringify({ at: Math.floor(Date.now() / 1000), source: 'Peak Facebook Page and Instagram (Graph API, read only), peakpickleball.us', items: kept }));
  console.log(`design reference: ${kept.length} post pictures (${noPic} without a picture, ${errs} not readable${errs ? ': ' + Object.entries(why).map(([k, n]) => k + ' x' + n).join('; ') : ''}); website: ${siteImgs} pictures; ${made} small copies made`);
  if (!kept.length) { console.log('design reference: FAILED, no post pictures came back; the server copy is left as it was'); process.exit(1); }
  if (DRY) { console.log('design reference: dry run, nothing sent (' + T + ')'); process.exit(0); }
  const tar = execFileSync('tar', ['czf', '-', '-C', join(T, 'out'), '.'], { maxBuffer: 512 * 1048576 });
  const dest = '$HOME/www/traverseplatforms.com/peak-desk-data/design/reference';
  execFileSync(SG[0], [...SG.slice(1), `rm -rf ${dest}.new && mkdir -p ${dest}.new && cd ${dest}.new && tar xzf - --no-same-permissions && cd .. && { [ -f reference/style.md ] && cp -p reference/style.md reference.new/ ; true; } && rm -rf reference.old && { [ -d reference ] && mv reference reference.old; true; } && mv reference.new reference && rm -rf reference.old && chmod 700 reference && find reference -type d -exec chmod 700 {} + && find reference -type f -exec chmod 600 {} +`], { input: tar, stdio: ['pipe', 'inherit', 'inherit'] });
  console.log('design reference: sent to the Peak server (peak-desk-data/design/reference/)');
  if (!NOSTYLE) { const out = execFileSync(SG[0], [...SG.slice(1), 'cd $HOME/www/traverseplatforms.com && php assistant-private/design-chat.php --style'], { encoding: 'utf8' }); const j = JSON.parse(out.trim().split('\n').pop() || '{}'); console.log('design reference: style summary ' + (j.ok ? `written (${j.words} words from ${j.posts} posts)` : 'NOT written: ' + j.error)); }
} finally { if (!DRY) rmSync(T, { recursive: true, force: true }); }
