#!/usr/bin/env node
/* A Peak designed card for the brand guide build (2026-12-11), made like the Christmas card (matthew/clients/peak-pickleball/christmas-card-2026-12/):
 * HTML drawn by headless Chrome at 1080 x 1350, Peak's own fonts (Golos Text, Inter), navy #1F3D67 and cyan #23C5E2, Peak's logo.
 * 14 Dec 2026: Peak's tagline is Learn. Play. CONNECT. Belong. (Matthew); Peak's own Slogan logo file shows it in all capitals, so the card
 * now carries the Fit logo with the tagline set in type under it, CONNECT in cyan. Words only, or
 * words over a REAL photo (hers or Peak's Drive photo) in the top band. No AI picture anywhere: the only image a card holds is the photo given.
 *   node card.mjs <spec.json> <out.jpg>
 * spec: {"headline": "...", "kicker": "...", "body": "...", "footer": "...", "photo": "<a .jpg in the same folder as spec.json>", "theme": "navy"|"cyan"|"light"}
 * Refuses (exit 3, "REFUSED: ...") when the words don't fit their box, so a card never goes out with words cut off. */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const refuse = (m) => { console.log('REFUSED: ' + m); process.exit(3); };
const [specF, outF] = process.argv.slice(2);
if (!specF || !outF) { console.log('usage: node card.mjs <spec.json> <out.jpg>'); process.exit(2); }
let S; try { S = JSON.parse(readFileSync(specF, 'utf8')); } catch { refuse('the spec is not JSON'); }
const txt = (k, max) => { const v = String(S[k] ?? '').trim(); if (v.length > max) refuse(k + ' is over ' + max + ' characters'); if (/[<>]/.test(v)) refuse('no markup in ' + k); return v; };
const headline = txt('headline', 70), kicker = txt('kicker', 40), body = txt('body', 220), footer = txt('footer', 60);
if (!headline) refuse('a card needs a headline');
const theme = ['navy', 'cyan', 'light'].includes(S.theme) ? S.theme : 'navy';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
const W = mkdtempSync(join(tmpdir(), 'peakcard-'));
for (const f of ['logo-fit-white.png', 'golos-text-latin.woff2', 'inter-latin.woff2']) copyFileSync(join(HERE, f), join(W, f));
let photo = '';
if (S.photo) {
  const p = resolve(dirname(resolve(specF)), String(S.photo));
  if (dirname(p) !== dirname(resolve(specF)) || !/\.(jpe?g|png)$/i.test(p) || !existsSync(p)) refuse('photo: a .jpg or .png in the spec\'s own folder');
  copyFileSync(p, join(W, 'photo' + (/png$/i.test(p) ? '.png' : '.jpg'))); photo = 'photo' + (/png$/i.test(p) ? '.png' : '.jpg');
}
const C = { navy: { bg: '#1F3D67', bg2: '#16304f', ink: '#ffffff', kick: '#23C5E2', soft: '#d7e3f2', bar: '#23C5E2' },
            cyan: { bg: '#23C5E2', bg2: '#19a9c4', ink: '#0f2440', kick: '#1F3D67', soft: '#10304f', bar: '#1F3D67' },
            light: { bg: '#f4f8fc', bg2: '#e4eef8', ink: '#1F3D67', kick: '#1593ad', soft: '#2c4a70', bar: '#23C5E2' } }[theme];
const hsize = photo ? (headline.length > 40 ? 74 : 88) : (headline.length > 40 ? 92 : 112);
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Golos;src:url(golos-text-latin.woff2) format("woff2");font-weight:400 900}
@font-face{font-family:Inter;src:url(inter-latin.woff2) format("woff2");font-weight:400 700}
html,body{margin:0;padding:0}body{width:1080px;height:1350px;overflow:hidden}
.card{position:relative;width:1080px;height:1350px;background:linear-gradient(160deg,${C.bg} 0%,${C.bg} 55%,${C.bg2} 100%);color:${C.ink};font-family:Inter,Arial,sans-serif;overflow:hidden}
.ring{position:absolute;border-radius:50%;border:3px solid ${C.bar};opacity:.16}
.ph{position:absolute;left:0;top:0;width:1080px;height:700px;background:#000 url(${photo || 'none'}) center/cover no-repeat}
.ph:after{content:"";position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(180deg,transparent,${C.bg})}
.words{position:absolute;left:90px;right:90px;top:${photo ? 640 : 250}px;bottom:${photo ? 220 : 260}px;display:flex;flex-direction:column;justify-content:${photo ? 'flex-start' : 'center'};gap:26px}
.kick{font:700 34px/1.1 Inter,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:${C.kick}}
.head{font:800 ${hsize}px/1.02 Golos,Arial,sans-serif;letter-spacing:-.01em}
.bar{width:120px;height:8px;border-radius:4px;background:${C.bar}}
.body{font:500 40px/1.35 Inter,Arial,sans-serif;color:${C.soft}}
.foot{position:absolute;left:90px;right:90px;bottom:100px;display:flex;align-items:center;justify-content:space-between;gap:30px}
.foot span{font:700 32px/1.2 Inter,Arial,sans-serif;color:${C.ink}}
.brand{display:flex;flex-direction:column;align-items:flex-end;gap:12px;flex:none}.brand img{width:340px;height:auto;display:block}
.tag{font:600 24px/1 Golos,Arial,sans-serif;letter-spacing:.08em;color:#ffffff;white-space:nowrap}.tag b{font-weight:700;color:#23C5E2}
.logochip{background:#1F3D67;border-radius:18px;padding:18px 24px}.logochip img{width:300px}.logochip .tag{font-size:21px}
</style></head><body><div class="card" id="card">
<div class="ring" style="width:900px;height:900px;right:-420px;top:-380px"></div><div class="ring" style="width:620px;height:620px;left:-360px;bottom:-260px"></div>
${photo ? '<div class="ph"></div>' : ''}
<div class="words" id="words">${kicker ? `<div class="kick">${esc(kicker)}</div>` : ''}<div class="head" id="head">${esc(headline)}</div><div class="bar"></div>${body ? `<div class="body">${esc(body)}</div>` : ''}</div>
<div class="foot"><span>${esc(footer)}</span><div class="brand${theme === 'navy' ? '' : ' logochip'}"><img src="logo-fit-white.png"><div class="tag">Learn. Play. <b>CONNECT.</b> Belong.</div></div></div>
</div><script>document.fonts.ready.then(function(){var w=document.getElementById('words'),bad=w.scrollHeight>w.clientHeight+2||w.scrollWidth>w.clientWidth+2;
[].forEach.call(w.children,function(c){if(c.scrollWidth>c.clientWidth+2)bad=true});document.body.setAttribute('data-fit',bad?'no':'yes')});</script></body></html>`;
writeFileSync(join(W, 'card.html'), html);
const flags = ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--user-data-dir=' + join(W, 'prof'), '--window-size=1080,1350', '--virtual-time-budget=4000', '--allow-file-access-from-files'];
const dom = spawnSync(CHROME, [...flags, '--dump-dom', 'file://' + join(W, 'card.html')], { encoding: 'utf8', timeout: 60000 });
if (!/data-fit="yes"/.test(dom.stdout || '')) { rmSync(W, { recursive: true, force: true }); refuse('the words do not fit the card: shorten the headline or the body'); }
spawnSync(CHROME, [...flags, '--screenshot=' + join(W, 'card.png'), 'file://' + join(W, 'card.html')], { timeout: 60000 });
if (!existsSync(join(W, 'card.png'))) { rmSync(W, { recursive: true, force: true }); refuse('Chrome did not draw the card'); }
let sharp = null; try { sharp = (await import('sharp')).default; } catch {}
if (sharp) await sharp(join(W, 'card.png')).jpeg({ quality: 92 }).toFile(outF); else copyFileSync(join(W, 'card.png'), outF.replace(/\.jpe?g$/i, '.png'));
rmSync(W, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, card: basename(sharp ? outF : outF.replace(/\.jpe?g$/i, '.png')), theme, photo: !!photo }));
