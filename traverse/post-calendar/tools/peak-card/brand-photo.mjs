#!/usr/bin/env node
/* Peak's light photo branding (16 Dec 2026, Matthew: "light branding on every photo"; option A of the two samples in
 * matthew/clients/peak-pickleball/social/photo-branding-2026-12-16/). The photo stays whole: a soft navy fade along the bottom with the
 * white Fit logo, the tagline Learn. Play. CONNECT. Belong. set in type (CONNECT in cyan) and a thin cyan line at the very bottom.
 * Drawn by headless Chrome at 1080 x 1350 design pixels, written at the size asked (default 1280 x 1600, the Posts photo size), JPEG.
 *   node brand-photo.mjs <in.jpg> <out.jpg> [width] [style]
 * 16 Dec (Matthew: "Make is so that the branding isnt always the same accrss the board"): five light styles, all with the same parts
 * (Fit logo, the tagline, a cyan accent) and all leaving the photo whole: bottom-left (the first), bottom-right, top-left, badge (a small navy
 * card, no fade) and centre. Pass a style, or a number (a post's place in the calendar) to rotate through them.
 * Never brand a photo in place on the server: upload the result under a NEW file name (media is cached for a year). */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const [inF, outF, wArg, sArg] = process.argv.slice(2);
const STYLES = ['bottom-left', 'bottom-right', 'top-left', 'badge', 'centre'];
const style = STYLES.includes(sArg) ? sArg : /^\d+$/.test(sArg || '') ? STYLES[Number(sArg) % STYLES.length] : 'bottom-left';
if (!inF || !outF || !existsSync(inF)) { console.log('usage: node brand-photo.mjs <in.jpg> <out.jpg> [width]'); process.exit(2); }
const width = Math.max(540, Math.min(2160, Number(wArg) || 1280));
const W = mkdtempSync(join(tmpdir(), 'peakbrand-'));
for (const f of ['logo-fit-white.png', 'golos-text-latin.woff2']) copyFileSync(join(HERE, f), join(W, f));
copyFileSync(resolve(inF), join(W, 'src.jpg'));
writeFileSync(join(W, 'a.html'), `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Golos;src:url(golos-text-latin.woff2) format("woff2");font-weight:400 900}
html,body{margin:0;width:1080px;height:1350px;overflow:hidden}
.c{position:relative;width:1080px;height:1350px;background:url(src.jpg) center/cover}
${{
 'bottom-left': `.g{left:0;right:0;bottom:0;height:300px;background:linear-gradient(to top,rgba(15,36,64,.88),rgba(15,36,64,.55) 45%,rgba(15,36,64,0))}
.bar{left:0;right:0;bottom:0;height:8px}.logo{left:56px;bottom:92px;width:300px}.tag{left:56px;bottom:46px}`,
 'bottom-right': `.g{left:0;right:0;bottom:0;height:300px;background:linear-gradient(to top,rgba(15,36,64,.88),rgba(15,36,64,.5) 45%,rgba(15,36,64,0))}
.bar{right:56px;bottom:40px;width:8px;height:84px}.logo{right:84px;bottom:92px;width:300px}.tag{right:84px;bottom:46px;text-align:right}`,
 'top-left': `.g{left:0;right:0;top:0;height:280px;background:linear-gradient(to bottom,rgba(15,36,64,.85),rgba(15,36,64,.5) 45%,rgba(15,36,64,0))}
.bar{left:0;right:0;top:0;height:8px}.logo{left:56px;top:60px;width:300px}.tag{left:56px;top:108px}`,
 'badge': `.g{display:none}.card{position:absolute;left:44px;bottom:44px;width:400px;height:118px;border-radius:18px;background:rgba(15,36,64,.86);box-shadow:0 6px 24px rgba(0,0,0,.35)}
.bar{left:44px;bottom:44px;width:400px;height:6px;border-radius:0 0 18px 18px}.logo{left:72px;bottom:104px;width:300px}.c .tag{left:72px;bottom:68px;font-size:21px}`,
 'centre': `.g{left:0;right:0;bottom:0;height:320px;background:linear-gradient(to top,rgba(15,36,64,.88),rgba(15,36,64,.5) 45%,rgba(15,36,64,0))}
.bar{left:490px;bottom:84px;width:100px;height:5px;border-radius:3px}.logo{left:390px;bottom:112px;width:300px}.tag{left:0;right:0;bottom:40px;text-align:center}`
}[style]}
.g,.bar,.logo,.tag,.card{position:absolute}.bar{background:#23C5E2}
.tag{font:600 26px Golos;color:#e9f0f8;letter-spacing:.06em}.tag b{color:#23C5E2;font-weight:700}
</style></head><body><div class="c"><div class="g"></div>${style === 'badge' ? '<div class="card"></div>' : ''}<img class="logo" src="logo-fit-white.png"><div class="tag">Learn. Play. <b>CONNECT.</b> Belong.</div><div class="bar"></div></div></body></html>`);
const png = join(W, 'o.png');
const r = spawnSync(CHROME, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=' + (width / 1080),
  '--window-size=1080,1350', '--screenshot=' + png, join(W, 'a.html')], { encoding: 'utf8', timeout: 120000 });
if (!existsSync(png)) { console.log('REFUSED: Chrome drew nothing (' + (r.stderr || '').slice(0, 200) + ')'); process.exit(3); }
const py = spawnSync('python3', ['-c', `from PIL import Image
im=Image.open(${JSON.stringify(png)}).convert('RGB'); s=(${width},${Math.round(width * 1.25)})
im=im if im.size==s else im.resize(s); im.save(${JSON.stringify(resolve(outF))},quality=90,optimize=True)`], { encoding: 'utf8' });
rmSync(W, { recursive: true, force: true });
if (py.status !== 0) { console.log('REFUSED: ' + (py.stderr || '').slice(0, 200)); process.exit(3); }
console.log('branded ' + outF + ' (' + style + ')');
