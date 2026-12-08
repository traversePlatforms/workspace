// Markdown -> a Traverse-branded PDF (23 Nov 2026, Matthew: "if something is created in a .md file that i need to read or that im requesting to use
// go ahead and just automatically put it in a PDF"; 8 Dec 2026: "any pdf that we make get traverse branding in some way or another").
// Builds the Traverse PDF kit's page (navy band, mark, flag bar; shared/brand/traverse-pdf/) from the markdown and prints it with
// shared/tools/traverse-pdf.mjs. Uses marked from ~/jarvis/tools/md2pdf (outside the repo).
//   node shared/tools/md2pdf.mjs <file.md> [out.pdf] [--title "Title"] [--kicker "Small label"] [--for "For whom"]
//   --plain : the client's own look, ONLY for Surge copy and Sixfold / 365 customer pieces. Even then Traverse is in it (Matthew, 8 Dec:
//             "it should still have traverse in there"): a small "Documentation by [mark] Traverse" credit, as on the Surge × Peak packets.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, basename, resolve } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
const { marked } = await import(join(homedir(), 'jarvis/tools/md2pdf/node_modules/marked/lib/marked.esm.js'));
const a = process.argv.slice(2);
const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a.splice(i, 2)[1] : ''; };
const flag = (k) => { const i = a.indexOf(k); if (i >= 0) a.splice(i, 1); return i >= 0; };
const title = opt('--title'), kicker = opt('--kicker'), forWhom = opt('--for'), plain = flag('--plain');
const src = resolve(a[0]); const out = resolve(a[1] || src.replace(/\.md$/, '') + '.pdf');
let md = readFileSync(src, 'utf8');
const h1 = (md.match(/^# (.+)$/m) || [])[1] || title || basename(src, '.md');
md = md.replace(/^# .+\n/m, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const date = new Date().toLocaleDateString('en-US', { timeZone: 'America/Denver', month: 'long', day: 'numeric', year: 'numeric' });
const here = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'md2pdf-')); const hf = join(tmp, 'doc.html');

if (plain) {
  const fonts = join(here, '../../traverse/app/tools/eod-assets');
  writeFileSync(hf, `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(h1)}</title><style>
@font-face{font-family:DMS;src:url(file://${fonts}/DMSans-Regular.ttf)}@font-face{font-family:DMS;font-weight:700;src:url(file://${fonts}/DMSans-Bold.ttf)}
@font-face{font-family:OUT;font-weight:800;src:url(file://${fonts}/Outfit-ExtraBold.ttf)}
@page{size:Letter;margin:0.6in}body{font:10.5pt/1.5 DMS,sans-serif;color:#15202b;margin:0}
header{background:#0f3b5f;color:#fff;padding:16px 20px;border-radius:6px;margin-bottom:14px}header h1{font:800 20pt/1.15 OUT,sans-serif;margin:0}
header p{margin:4px 0 0;font-size:9.5pt;opacity:.85}h2{font:800 13.5pt OUT,sans-serif;color:#0f3b5f;margin:18px 0 6px;break-after:avoid}
h3{font-size:11.5pt;margin:12px 0 4px;break-after:avoid}table{border-collapse:collapse;width:100%;font-size:9pt;margin:6px 0}th{background:#e8f0f7;text-align:left}
th,td{border:1px solid #c9d6e2;padding:4px 6px;vertical-align:top}tr{break-inside:avoid}code{background:#f0f3f6;padding:1px 4px;border-radius:3px;font-size:9pt}
pre{background:#f0f3f6;padding:8px;border-radius:4px;white-space:pre-wrap}a{color:#0f3b5f;word-break:break-all}li{margin:2px 0}blockquote{border-left:3px solid #0f3b5f;margin:8px 0;padding:4px 12px;background:#f5f8fb}
.tvcredit{margin-top:22px;padding-top:8px;border-top:1px solid #e3e8ee;text-align:center;font-size:8pt;color:#6b7785;break-inside:avoid}
.tvcredit svg{height:10px;width:auto;vertical-align:-1px;margin:0 3px 0 4px}.tvcredit b{color:#13294b}
</style></head><body><header><h1>${esc(h1)}</h1><p>${date}</p></header>${marked.parse(md)}
<div class="tvcredit">Documentation by${readFileSync(join(here, '../brand/traverse-pdf/traverse-mark-color.svg'), 'utf8').trim()}<b>Traverse</b></div></body></html>`);
  execFileSync('google-chrome', ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--print-to-pdf=' + out, 'file://' + hf], { stdio: 'ignore' });
  rmSync(tmp, { recursive: true, force: true }); console.log(out);
} else {
  /* the kit styles h2, h3, tables, lists; blockquotes become its callout; checkboxes and code get a little of their own */
  const body = marked.parse(md).replace(/<blockquote>/g, '<div class="tv-callout">').replace(/<\/blockquote>/g, '</div>');
  writeFileSync(hf, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(h1)}</title><style>
code{background:#eef1f5;padding:1px 4px;border-radius:3px;font-size:.9em}pre{background:#eef1f5;padding:8px;border-radius:4px;white-space:pre-wrap}
a{word-break:break-word}li input[type=checkbox]{margin:0 6px 0 0;vertical-align:-1px}ul:has(input[type=checkbox]){list-style:none;padding-left:4px}
h2,h3{break-after:avoid}tr{break-inside:avoid}
</style></head><body>
<header class="tv-top">
  <div><div class="tv-brand"><tv-mark></tv-mark><span class="tv-wm">Traverse</span></div>
    ${kicker ? `<div class="tv-kicker">${esc(kicker)}</div>` : ''}<h1>${esc(h1)}</h1></div>
  <div class="tv-meta">${forWhom ? `<b>${esc(forWhom)}</b>` : ''}${date}</div>
</header><div class="tv-bar"></div>
${body}
<div class="tv-foot"><span>Traverse</span><span>${date}</span></div>
</body></html>`);
  const r = execFileSync('node', [join(here, 'traverse-pdf.mjs'), hf, out], { encoding: 'utf8' });
  rmSync(tmp, { recursive: true, force: true }); process.stdout.write(r);
}
