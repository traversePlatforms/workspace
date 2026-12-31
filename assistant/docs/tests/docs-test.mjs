#!/usr/bin/env node
/* Tests for Documents (assistant/docs): builds the index into a temporary folder (nothing uploaded), runs the gate on PHP's own server, and
   checks who gets in, what is served and what is never listed.   node assistant/docs/tests/docs-test.mjs */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), DOCS = join(HERE, '..'), REPO = join(DOCS, '..', '..');
const T = mkdtempSync(join(tmpdir(), 'docs-test-')), SITE = join(T, 'site'), P = join(SITE, 'docs-private'), G = join(SITE, 'public_html', 'docs-6c1f4e');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
mkdirSync(P, { recursive: true }); mkdirSync(G, { recursive: true }); mkdirSync(join(SITE, 'peak-handoff'), { recursive: true });
execFileSync('node', [join(DOCS, 'docs-index.mjs'), '--out', P], { stdio: 'ignore' });
const CODE = 'test-' + randomBytes(9).toString('hex');
writeFileSync(join(P, 'config.php'), `<?php return ['code_hash' => '${createHash('sha256').update('docs|' + CODE).digest('hex')}'];\n`);
const KEY = randomBytes(32).toString('hex'); writeFileSync(join(SITE, 'peak-handoff', 'handoff.key'), KEY);
copyFileSync(join(DOCS, 'gate', 'index.php'), join(G, 'index.php'));
writeFileSync(join(T, 'router.php'), `<?php $u = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); if (!str_starts_with($u, '/docs-6c1f4e/')) { http_response_code(404); return true; }
$_SERVER['SCRIPT_NAME'] = '/docs-6c1f4e/index.php'; $_SERVER['SCRIPT_FILENAME'] = '${G}/index.php'; chdir('${G}'); require '${G}/index.php';`);
const PORT = 18000 + Math.floor(Math.random() * 2000);
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, join(T, 'router.php')], { env: { ...process.env, DOCS_SITE: SITE, DOCS_PRIVATE: P }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));
const B = `http://127.0.0.1:${PORT}/docs-6c1f4e/`;
async function req(path, { cookie = '', form = null } = {}) {
  const o = { redirect: 'manual', headers: {} }; if (cookie) o.headers.Cookie = cookie;
  if (form) { o.method = 'POST'; o.body = new URLSearchParams(form).toString(); o.headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const r = await fetch(B + path, o); const buf = Buffer.from(await r.arrayBuffer());
  const sc = r.headers.get('set-cookie') || ''; const m = sc.match(/dc_s=([0-9a-f]{64})/);
  return { s: r.status, h: r.headers, body: buf.toString('utf8'), buf, cookie: m ? 'dc_s=' + m[1] : '', loc: r.headers.get('location') || '' };
}
const b64 = (s) => Buffer.from(s).toString('base64url');
function handoff(p, label = 'docs-handoff|', key = KEY) { const x = b64(JSON.stringify(p)); return x + '.' + createHmac('sha256', key).update(label + x).digest('base64url'); }
const now = () => Math.floor(Date.now() / 1000), nonce = () => randomBytes(16).toString('hex');
try {
  const IX = JSON.parse(readFileSync(join(P, 'index.json'), 'utf8'));
  /* ---- what is listed ---- */
  const paths = IX.items.flatMap((i) => i.files.map((f) => f.p)).concat(IX.assets);
  const banned = [/^surge\/brand\/notes\//, /^personal\/pay\//, /(^|\/)finance\//i, /(^|\/)data\//, /(^|\/)(codes?|keys?|secrets?)\//i, /commercial\/out\//, /\.env/, /(^|\/)README\.md$/i, /(^|\/)tests?\//, /desk-data-local/];
  ok(paths.length > 300 && !paths.some((p) => banned.some((re) => re.test(p))), 'nothing restricted, finance, pay, data, codes, private lists, READMEs or tests is listed (' + paths.length + ' files)');
  const walk = (d, acc = []) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p, acc); else acc.push(p.slice(join(P, 'files').length + 1)); } return acc; };
  const onDisk = walk(join(P, 'files'));
  ok(!onDisk.some((p) => banned.some((re) => re.test(p.replace(/\.md\.html$/, '.md')))), 'and none of them is in the private copy either');
  ok(IX.companies.map((c) => c.k).join() === 'peak,traverse,activenutrition,sixfold,surge,personal', 'six sections: Peak, Traverse, Active Nutrition, Sixfold, Surge, Personal');
  for (const c of ['peak', 'traverse', 'activenutrition', 'sixfold', 'surge', 'personal']) ok(IX.items.some((i) => i.c === c), c + ' has documents');
  ok(IX.items.every((i) => i.title && i.folder && /^(|\d{4}-\d{2}(-\d{2})?)$/.test(i.date) && ['', 'Draft', 'Sent', 'Current', 'Superseded'].includes(i.status) && i.files.length), 'every item has a title, a folder, a date and a known status (or none)');
  ok(IX.items.filter((i) => i.folder === 'Superseded').every((i) => i.status === 'Superseded') && IX.items.filter((i) => i.files.some((f) => /\/_superseded\//.test(f.p))).every((i) => i.folder === 'Superseded'), 'anything in a _superseded folder is in Superseded, marked so');
  { let sorted = true; const by = {}; for (const i of IX.items) (by[i.c + '|' + i.folder] ||= []).push(i.date); for (const L of Object.values(by)) for (let k = 1; k < L.length; k++) if (L[k] > L[k - 1]) sorted = false; ok(sorted, 'newest first in each folder'); }
  ok(IX.items.some((i) => i.c === 'peak' && /desk-how-to-2026-12-09\.pdf$/.test(i.path)) && IX.items.some((i) => i.c === 'peak' && /training-packet\//.test(i.path)), 'Peak: the desk how-to and the training packets made for Peak');
  ok(!IX.items.some((i) => i.c === 'surge' && /clients\/peak-pickleball\//.test(i.path)), 'Surge: Peak\'s training packets sit under Peak, not Surge');
  /* ---- signed out ---- */
  const pdfItem = IX.items.find((i) => i.files[0].t === 'pdf'), mdItem = IX.items.find((i) => i.files.some((f) => f.t === 'md')), docxItem = IX.items.find((i) => i.files.some((f) => f.t === 'docx'));
  const enc = (p) => 'f/' + p.split('/').map(encodeURIComponent).join('/');
  const r0 = await req('?c=peak'); ok(r0.s === 200 && /Enter your Documents code/.test(r0.body) && !r0.body.includes(pdfItem.title), 'signed out: the sign-in form only, no titles');
  const r1 = await req(enc(pdfItem.files[0].p)); ok(r1.s === 200 && !r1.h.get('content-type').includes('pdf') && /Enter your Documents code/.test(r1.body), 'signed out: a file address gives the sign-in form, not the file');
  ok(r0.h.get('cache-control') === 'no-store' && /noindex/.test(r0.h.get('x-robots-tag')), 'no-store, noindex');
  /* ---- the code ---- */
  const bad = await req('', { form: { code: 'wrong-code' } }); ok(bad.s === 401 && !bad.cookie, 'a wrong code: 401, no session');
  const good = await req('', { form: { code: CODE, c: 'sixfold' } }); ok(good.s === 303 && good.cookie && /\?c=sixfold$/.test(good.loc), 'the right code: a session, back to the company asked for');
  const ck = good.cookie;
  const pk = await req('?c=peak', { cookie: ck }); ok(pk.s === 200 && pk.body.includes('Peak Pickleball documents') && pk.body.includes('How to use the Peak Sponsor Desk') && /<details data-folder><summary>Agreements &amp; contracts/.test(pk.body) && !pk.body.includes('<details open'), 'Peak documents: by folder, titles listed, every folder closed at first (12 Dec)');
  ok(/<details data-folder><summary>Superseded/.test(pk.body), 'Superseded folder closed, at the bottom');
  /* 11 Dec: opened on Peak, the way back is the shared Peak Home button (shared/tools/peak-home-btn.mjs), first in the header; other companies keep their own link */
  ok(/<header><div class="w"><a class="pk-home" href="\/peak-desk-28d38d\/home\/" aria-label="Back to the Peak home screen"><svg[^>]*>[\s\S]*?<\/svg><span>Home<\/span><\/a>/.test(pk.body) && pk.body.includes('a.pk-home[href]{'), 'Peak documents: the Peak Home button at the top left');
  { const sx = await req('?c=sixfold', { cookie: ck }); ok(!sx.body.includes('<a class="pk-home"') && /<header><div class="w"><a class="tv-home" href="\/home-bb5624\/sixfold\/" data-co="sixfold" aria-label="Back to the home screen"><svg[^>]*>[\s\S]*?<\/svg><span>Home<\/span><\/a>/.test(sx.body) && sx.body.includes('a.tv-home[href]{') && !sx.body.includes('<details open'), 'Sixfold documents: no Peak button, the Home button back to the Sixfold home (12 Dec), folders closed'); }
  ok(/script-src 'nonce-/.test(pk.h.get('content-security-policy')), 'the page runs only its own script');
  const hub = await req('', { cookie: ck }); ok(hub.s === 200 && ['Peak Pickleball', 'Traverse', 'Sixfold', 'Surge', 'Personal'].every((n) => hub.body.includes(n)), 'the hub lists all five');
  ok(hub.body.includes('href="/a-e018bb82/jarvis/"') && hub.body.includes('aria-label="Open J.A.R.V.I.S."'), 'J.A.R.V.I.S.: the blue button opens his own J.A.R.V.I.S. app (9 Dec, "Every application should have access to jarvis")');
  /* ---- files ---- */
  const fp = await req(enc(pdfItem.files[0].p), { cookie: ck }); ok(fp.s === 200 && fp.h.get('content-type') === 'application/pdf' && /^inline/.test(fp.h.get('content-disposition')) && fp.buf.slice(0, 4).toString() === '%PDF', 'a PDF opens in the browser');
  const dx = docxItem.files.find((f) => f.t === 'docx'); const fd = await req(enc(dx.p), { cookie: ck }); ok(fd.s === 200 && /^attachment/.test(fd.h.get('content-disposition')) && fd.buf.slice(0, 2).toString() === 'PK', 'a Word file downloads');
  const mf = mdItem.files.find((f) => f.t === 'md'); const fm = await req(enc(mf.p), { cookie: ck }); ok(fm.s === 200 && /text\/html/.test(fm.h.get('content-type')) && /<main>/.test(fm.body) && /connect-src 'none'/.test(fm.h.get('content-security-policy')), 'a Markdown document shows as a page (rendered), sending nothing anywhere');
  for (const p of ['f/README.md', 'f/assistant/docs/gate/index.php', 'f/../config.php', 'f/..%2Fconfig.php', 'f/' + encodeURIComponent('../index.json'), 'f/surge/brand/notes/RESTRICTED.md', 'f/' + mf.p + '.html']) { const r = await req(p, { cookie: ck }); ok(r.s === 404, 'not listed: 404 (' + p + ')'); }
  /* ---- the Peak home's handoff ---- */
  const H = (p, l, k) => req('', { form: { h: handoff(p, l, k) } });
  const P0 = () => ({ v: 1, app: 'docs', name: 'Matthew Sharpe', iat: now(), exp: now() + 60, n: nonce() });
  const p1 = P0(); const h1 = await req('', { form: { h: handoff(p1) } }); ok(h1.s === 303 && h1.cookie && /\?c=peak$/.test(h1.loc), 'a fresh handoff for Matthew: a session, to Peak\'s documents');
  ok((await req('?c=peak', { cookie: h1.cookie })).body.includes('Peak Pickleball documents'), 'and it works');
  const again = await req('', { form: { h: handoff(p1) } }); ok(again.s === 401 && !again.cookie, 'used once only');
  ok((await H({ ...P0(), name: 'Brandon Long' })).s === 401, 'anyone but Matthew: refused');
  ok((await H({ ...P0(), name: 'Tyler Test', app: 'emails', level: 'view', role: 'viewer', scope: 'peak' }, 'peak-handoff|')).s === 401, 'an Emails or Posts handoff (the other label): refused');
  ok((await H({ ...P0(), app: 'emails' })).s === 401, 'another app: refused');
  ok((await H({ ...P0(), iat: now() - 120, exp: now() - 60 })).s === 401, 'expired: refused');
  ok((await H({ ...P0(), exp: now() + 3600 })).s === 401, 'longer than 60 seconds: refused');
  ok((await H(P0(), 'docs-handoff|', randomBytes(32).toString('hex'))).s === 401, 'signed with another key: refused');
  /* ---- 12 Dec 2026: every app's guide is a How-to guide; and How to use sits in the header (top right), no scrolling, at 1366 and 390 ---- */
  ok(IX.items.filter((i) => i.files.some((f) => /(^|\/)howto\/[^/]+\.pdf$/.test(f.p))).every((i) => i.folder === 'How-to guides'), 'every howto/ guide is filed under How-to guides (' + IX.items.filter((i) => i.files.some((f) => /(^|\/)howto\/[^/]+\.pdf$/.test(f.p)) && i.folder !== 'How-to guides').map((i) => i.path).join(', ') + ')');
  ok(IX.items.some((i) => i.folder === 'How-to guides' && /post-calendar\/howto\/posts-how-to/.test(i.path || i.files[0].p)), 'the Posts guide is under How-to guides');
  { copyFileSync(join(DOCS, 'howto', readdirSync(join(DOCS, 'howto')).find((f) => f.endsWith('.pdf'))), join(P, 'how-to-use.pdf'));
    const { chrome } = await import(join(REPO, 'shared/howto/kit.mjs')), { checkVisible } = await import(join(REPO, 'shared/howto/visible.mjs'));
    const c = await chrome({ out: join(T, 'shots') });
    try { await c.setCookie({ name: 'dc_s', value: ck.replace('dc_s=', ''), domain: '127.0.0.1', path: '/' }); await c.go(B, 'document.readyState==="complete"', 500);
      const bad = await checkVisible(c, { name: 'Documents', sel: 'a.howto-top', pdf: 'how-to-use.pdf' }); ok(bad === 0, 'Documents: How to use in the header, 1366 and 390 wide');
      const hp = await req('how-to-use.pdf', { cookie: ck }); ok(hp.s === 200 && /pdf/.test(hp.h.get('content-type')) && !/pdf/.test((await req('how-to-use.pdf')).h.get('content-type') || ''), 'Documents: the guide is served to the session only'); }
    finally { await c.close(); } }
  /* ---- sign out ---- */
  const out = await req('', { cookie: ck, form: { out: '1' } }); ok(out.s === 303, 'sign out');
  ok(/Enter your Documents code/.test((await req('?c=peak', { cookie: ck })).body), 'the old session no longer opens anything');
} finally { srv.kill(); rmSync(T, { recursive: true, force: true }); }
console.log(`docs-test: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
