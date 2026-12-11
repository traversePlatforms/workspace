#!/usr/bin/env node
/* The Peak Design studio's renderer, on the cloud computer (build 2026-12-10.10). Matthew, 10 Dec: "Make the design studio have the same
   ability to create content as the post calendar ... images that cammie can use to things like flyers print etc".

   J.A.R.V.I.S. writes each design as HTML and CSS; the Peak server (SiteGround) has no Chrome, so exports are drawn here, by the same
   headless Chrome that drew the Peak Posts Christmas cards. The studio page shows the same HTML live in a sandboxed frame; this makes the
   files: PNG for social sizes, a print-ready PDF (vector type, fonts embedded, 0.125 in bleed, TrimBox and BleedBox set) and a 300 dpi PNG
   for print sizes, and small PNGs for the library's thumbnails.

   The queue: the desk (api/desk-design.php dsrender) writes peak-desk-data/design/render/q/<job>.json. This keeps one SSH session open to
   the server that waits for a job (up to 4 minutes, then reconnects), moves it to work/, fetches the job's files (only our fonts, Brand Kit
   logos, studio uploads and Peak Drive copies: checked against a fixed list of folders), draws it and sends back out/<job>.<png|pdf> (or
   out/<job>.err). It writes render/hb every few seconds so the page can say whether the renderer is there.
   Chrome runs with JavaScript off and no network (a dead proxy, and every request outside the job's own folder refused), so a design can
   only ever show what the studio put in it.

     node tools/design-render.mjs serve                 the loop (systemd user unit peak-design-render.service)
     node tools/design-render.mjs file <job.json> <out>  draw one job here (proofs and tests); <out> gets <job>.<ext>
   Env: DS_RENDER_SG   how to reach the server (default: bash ~/jarvis/bin/sg.sh trav); the tests use "bash -c" with a sandbox HOME
        DS_RENDER_CHROME  the Chrome to run (default google-chrome) */
import { spawn, execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { crc32 } from 'node:zlib';

const SG = (process.env.DS_RENDER_SG || `bash ${process.env.HOME}/jarvis/bin/sg.sh trav`).split(' ');
const SITE = 'www/traverseplatforms.com', RQ = `${SITE}/peak-desk-data/design/render`;
const ASSET_SRC = /^www\/traverseplatforms\.com\/(peak-desk-data\/design\/uploads\/[a-f0-9]{24}\.jpg|peak-design-drive\/files\/[a-f0-9]{16}\.(jpg|png)|public_html\/peak-desk-28d38d\/(design\/kit\/[a-z-]+\.png|fonts\/[a-z-]+\.woff2))$/;
const ASSET_DST = /^a\/[a-z0-9-]{1,40}\.(jpg|png|woff2)$/;
const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** run one command on the server; input (string or Buffer) on stdin; resolves {code, out (Buffer), err} */
const live = new Set();   /* the SSH sessions open now: closed on SIGTERM, so no wait loop is left behind to take a job */
function remote(cmd, input, timeoutMs = 120000) {
  return new Promise((res) => {
    const ch = spawn(SG[0], [...SG.slice(1), cmd], { stdio: ['pipe', 'pipe', 'pipe'] }); const o = [], e = []; live.add(ch); ch.on('close', () => live.delete(ch));
    const t = setTimeout(() => ch.kill('SIGKILL'), timeoutMs);
    ch.stdout.on('data', (d) => o.push(d)); ch.stderr.on('data', (d) => e.push(d));
    ch.on('close', (code) => { clearTimeout(t); res({ code, out: Buffer.concat(o), err: Buffer.concat(e).toString() }); });
    ch.stdin.on('error', () => {}); if (input != null) ch.stdin.end(input); else ch.stdin.end();
  });
}

/* ---- Chrome, over the DevTools protocol (one browser, a fresh tab per job) ---- */
let browser = null;
async function chrome() {
  if (browser && browser.alive) return browser;
  const dir = mkdtempSync(join(tmpdir(), 'dsr-chrome-'));
  const ch = spawn(process.env.DS_RENDER_CHROME || 'google-chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--mute-audio', '--font-render-hinting=none', '--allow-file-access-from-files',
    '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('Chrome did not start')), 20000);
    ch.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]); } }); ch.on('exit', () => rej(new Error('Chrome exited'))); });
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const b = { alive: true, ws, ch, dir, k: 0, pend: new Map(), on: new Map() };
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && b.pend.has(m.id)) { const p = b.pend.get(m.id); b.pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method) { const f = b.on.get((m.sessionId || '') + ' ' + m.method); if (f) f(m.params); } };
  const dead = () => { b.alive = false; for (const p of b.pend.values()) p.rej(new Error('Chrome went away')); b.pend.clear(); };
  ws.onclose = dead; ch.on('exit', dead);
  b.send = (method, params = {}, sessionId) => new Promise((res, rej) => { const id = ++b.k; b.pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  browser = b; return b;
}
function closeChrome() { if (!browser) return; try { browser.ws.close(); } catch {} try { browser.ch.kill('SIGKILL'); } catch {} try { rmSync(browser.dir, { recursive: true, force: true }); } catch {} browser = null; }

/* ---- the files: PNG resolution and the PDF's trim and bleed boxes ---- */
function pngDpi(png, dpi) {
  if (png.readUInt32BE(12) !== 0x49484452) return png;   /* not IHDR first: leave it */
  const ppm = Math.round(dpi / 0.0254), data = Buffer.alloc(9); data.writeUInt32BE(ppm, 0); data.writeUInt32BE(ppm, 4); data[8] = 1;
  const type = Buffer.from('pHYs'), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(9); crc.writeUInt32BE(crc32(Buffer.concat([type, data])) >>> 0);
  const at = 8 + 8 + 13 + 4; return Buffer.concat([png.subarray(0, at), len, type, data, crc, png.subarray(at)]);
}
/** an incremental update that adds /TrimBox (the trim) and /BleedBox (the whole page) to the PDF's one page */
function pdfBoxes(pdf, bleedPt) {
  const s = pdf.toString('latin1');
  /* each object on its own (from "N 0 obj" to its own "endobj"), so a stream's bytes never run into the next object; the page is the
     one dictionary, not a stream, with /Type /Page */
  let m = null;
  for (const o of s.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*/g)) {
    const at = o.index + o[0].length, end = s.indexOf('endobj', at); if (end < 0) break;
    const body = s.slice(at, end).trim();
    if (body.startsWith('<<') && body.endsWith('>>') && !/stream[\r\n]/.test(body) && /\/Type\s*\/Page(?![a-zA-Z])/.test(body)) { m = [null, o[1], body.slice(2, -2)]; break; }
  }
  const mb = m && m[2].match(/\/MediaBox\s*\[\s*([\d.\s-]+)\]/);
  const sx = s.lastIndexOf('startxref'), prev = sx >= 0 ? parseInt(s.slice(sx + 9).trim(), 10) : NaN;
  const tr = s.slice(s.lastIndexOf('trailer')), size = tr.match(/\/Size\s+(\d+)/), root = tr.match(/\/Root\s+(\d+ \d+ R)/);
  if (!m || !mb || !(prev > 0) || !size || !root || s.lastIndexOf('trailer') < 0) throw new Error('PDF layout not understood (no page, MediaBox or trailer)');
  const [x0, y0, x1, y1] = mb[1].trim().split(/\s+/).map(Number), b = bleedPt, f = (v) => (Math.round(v * 1000) / 1000).toString();
  const dict = m[2].replace(/\/(TrimBox|BleedBox)\s*\[[^\]]*\]/g, '') + ` /BleedBox [${f(x0)} ${f(y0)} ${f(x1)} ${f(y1)}] /TrimBox [${f(x0 + b)} ${f(y0 + b)} ${f(x1 - b)} ${f(y1 - b)}]`;
  const off = pdf.length + 1, obj = `\n${m[1]} 0 obj\n<<${dict}>>\nendobj\n`, xo = off + Buffer.byteLength(obj, 'latin1') - 1;
  const xref = `xref\n0 1\n0000000000 65535 f \n${m[1]} 1\n${String(off).padStart(10, '0')} 00000 n \ntrailer\n<< /Size ${size[1]} /Root ${root[1]} /Prev ${prev} >>\nstartxref\n${xo}\n%%EOF\n`;
  return Buffer.concat([pdf, Buffer.from(obj + xref, 'latin1')]);
}

/** draw one job (its folder already holds index.html and a/); returns {buf, ext} */
async function draw(job, dir) {
  const b = await chrome(), W = job.W | 0, H = job.H | 0;
  if (!(W >= 100 && H >= 100 && W <= 6000 && H <= 6000)) throw new Error('bad size');
  const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => b.send(m, p, sessionId);
  const root = 'file://' + dir + '/';
  try {
    b.on.set(sessionId + ' Fetch.requestPaused', (p) => { const ok = p.request.url.startsWith(root); S(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId: p.requestId } : { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {}); });
    await S('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await S('Emulation.setScriptExecutionDisabled', { value: true });
    const scale = job.fmt === 'thumb' ? Math.min(1, 640 / Math.max(W, H)) : job.fmt === 'png' ? Number(job.scale) || 1 : 1;
    if (!(scale > 0 && scale <= 4)) throw new Error('bad scale');
    await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: scale, mobile: false });
    await S('Page.enable');
    const loaded = new Promise((r) => b.on.set(sessionId + ' Page.loadEventFired', r));
    await S('Page.navigate', { url: root + 'index.html' });
    await Promise.race([loaded, sleep(20000)]);
    try { await S('Runtime.evaluate', { expression: 'document.fonts.ready.then(()=>document.fonts.size)', awaitPromise: true, timeout: 8000 }); } catch {}
    await sleep(250);
    if (job.fmt === 'pdf') {
      const r = await S('Page.printToPDF', { printBackground: true, paperWidth: W / 96, paperHeight: H / 96, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, preferCSSPageSize: true, pageRanges: '1', transferMode: 'ReturnAsBase64' });
      let pdf = Buffer.from(r.data, 'base64'); if (job.bleed > 0) pdf = pdfBoxes(pdf, (job.bleed / 96) * 72); return { buf: pdf, ext: 'pdf' };
    }
    const r = await S('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    let png = Buffer.from(r.data, 'base64'); if (job.fmt === 'png' && job.dpi) png = pngDpi(png, job.dpi); return { buf: png, ext: 'png' };
  } finally {
    for (const k of [...b.on.keys()]) if (k.startsWith(sessionId + ' ')) b.on.delete(k);
    await b.send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

/** a job's folder: its page and the files it names, fetched from the server in one go (only from the allowed folders) */
async function prepare(job) {
  if (!/^[a-f0-9]{16}$/.test(job.job || '') || !['png', 'pdf', 'thumb'].includes(job.fmt) || typeof job.doc !== 'string' || job.doc.length > 400000) throw new Error('bad job');
  if (/<script|<iframe|<object|<embed|\son[a-z]+\s*=|javascript:/i.test(job.doc)) throw new Error('the page has something the studio never sends');
  const dir = mkdtempSync(join(tmpdir(), 'dsr-job-')); mkdirSync(join(dir, 'a'));
  const pairs = Object.entries(job.assets || {});
  if (pairs.length > 40 || pairs.some(([d, s]) => !ASSET_DST.test(d) || !ASSET_SRC.test(s))) { rmSync(dir, { recursive: true, force: true }); throw new Error('a file outside the studio’s folders'); }
  if (pairs.length) {
    const r = await remote('cd ~ && tar -cf - -T -', pairs.map(([, s]) => s).join('\n') + '\n', 120000);
    if (r.code !== 0) { rmSync(dir, { recursive: true, force: true }); throw new Error('could not fetch the files: ' + r.err.slice(0, 200)); }
    const x = join(dir, 'x'); mkdirSync(x);
    await new Promise((res, rej) => { const t = execFile('tar', ['-xf', '-', '-C', x], (e) => (e ? rej(e) : res())); t.stdin.end(r.out); });
    for (const [d, s] of pairs) { const f = join(x, s); if (!existsSync(f)) throw new Error('missing ' + s.split('/').pop()); writeFileSync(join(dir, d), readFileSync(f)); }
    rmSync(x, { recursive: true, force: true });
  }
  writeFileSync(join(dir, 'index.html'), job.doc);
  return dir;
}

async function renderJob(job) { const dir = await prepare(job); try { return await draw(job, dir); } finally { rmSync(dir, { recursive: true, force: true }); } }

/* One renderer runs at a time and draws one job at a time, so a job still in work/ when it starts waiting was left by a renderer that
   stopped (or a wait loop whose SSH session closed after it took the job): it goes back in the queue once; a second time it fails. */
const WAIT = `D=~/${RQ}; mkdir -p $D/q $D/work $D/out; chmod 700 $D $D/q $D/work $D/out 2>/dev/null
for f in $D/work/*.json; do [ -e "$f" ] || break; b=$(basename "$f" .json)
  if [ -e "$D/work/$b.retry" ]; then echo "The renderer stopped while drawing this one. Try again." > "$D/out/$b.err"; rm -f "$f" "$D/work/$b.retry"
  else touch "$D/work/$b.retry"; mv "$f" "$D/q/$b.json"; fi; done
for i in $(seq 1 240); do
  [ $((i % 4)) = 1 ] && date +%s > $D/hb
  for f in $D/q/*.json; do [ -e "$f" ] || break; b=$(basename "$f"); if mv "$f" "$D/work/$b" 2>/dev/null; then echo "JOB $b"; cat "$D/work/$b"; exit 0; fi; done
  sleep 1
done
echo IDLE`;

async function serve() {
  log('peak design renderer: waiting for jobs');
  const stop = () => { for (const ch of live) ch.kill('SIGTERM'); closeChrome(); process.exit(0); }; process.on('SIGTERM', stop); process.on('SIGINT', stop);
  for (;;) {
    const r = await remote(WAIT, null, 300000), out = r.out.toString();
    if (r.code !== 0) { log('server not reached', r.code, r.err.slice(0, 160)); await sleep(10000); continue; }
    if (!out.startsWith('JOB ')) continue;
    const nl = out.indexOf('\n'), name = out.slice(4, nl).trim(), id = name.replace(/\.json$/, '');
    if (!/^[a-f0-9]{16}\.json$/.test(name)) { log('odd job name'); continue; }
    let job = null, res = null, err = '';
    const t0 = Date.now();
    try { job = JSON.parse(out.slice(nl + 1)); if (job.job !== id) throw new Error('job id mismatch'); res = await renderJob(job); }
    catch (e) { err = String(e && e.message || e).slice(0, 300); if (/Chrome/.test(err)) closeChrome(); }
    const up = res
      ? await remote(`cd ~/${RQ} && cat > out/${id}.${res.ext}.part && chmod 600 out/${id}.${res.ext}.part && mv out/${id}.${res.ext}.part out/${id}.${res.ext} && rm -f work/${id}.json work/${id}.retry`, res.buf)
      : await remote(`cd ~/${RQ} && cat > out/${id}.err && chmod 600 out/${id}.err && rm -f work/${id}.json work/${id}.retry`, err);
    log(id, job && job.fmt, job && `${job.W}x${job.H}`, res ? `${res.ext} ${res.buf.length} bytes` : 'FAILED ' + err, `${Date.now() - t0} ms`, up.code === 0 ? 'sent' : 'NOT SENT ' + up.err.slice(0, 120));
  }
}

const [mode, a1, a2] = process.argv.slice(2);
if (mode === 'serve') serve();
else if (mode === 'file' && a1 && a2) {
  const job = JSON.parse(readFileSync(a1, 'utf8'));
  renderJob(job).then((r) => { mkdirSync(a2, { recursive: true }); const f = join(a2, `${job.job}.${r.ext}`); writeFileSync(f, r.buf); console.log(f); closeChrome(); process.exit(0); })
    .catch((e) => { console.error('render failed:', e.message); closeChrome(); process.exit(1); });
} else { console.error('node design-render.mjs serve | file <job.json> <outdir>'); process.exit(2); }
