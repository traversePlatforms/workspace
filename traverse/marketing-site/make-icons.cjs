// The site's icon files (29 Nov 2026, Matthew: "yes fix them"). Search Console logged /favicon.ico as a 404: every page carried the mark
// only as an inline data: icon, which Google Search can't use for the result favicon (it wants a crawlable file, a multiple of 48 px,
// linked from the homepage). Same mark as the homepage's tab icon (build-preview.cjs `icon`), read back from the built preview so the
// two can't drift; nothing redrawn. Run after build-preview.cjs and before build-site.cjs:
//   node traverse/marketing-site/make-icons.cjs
// Writes site-src/icons/: favicon.ico (16, 32, 48), favicon.svg, icon-48.png, icon-192.png, apple-touch-icon.png (180).
// build-site.cjs copies them to the top of public_html and points every page's head at them.
// apple-touch-icon is the same mark on a full square (iOS rounds the corners itself and fills transparent corners with black).
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require(path.join(__dirname, '..', '..', 'node_modules', 'sharp'));

const here = __dirname, OUT = path.join(here, 'site-src', 'icons');
const home = fs.readFileSync(path.join(here, 'preview', 'tp-5ea36a05', 'index.html'), 'utf8');
const m = /<link rel="icon" href="data:image\/svg\+xml,([^"]+)">/.exec(home);
if (!m) throw new Error('the preview homepage has no inline icon to read the mark from (run build-preview.cjs)');
const svg = decodeURIComponent(m[1]);
if (!svg.includes('#13294b') || !svg.includes('#d6400c')) throw new Error('the homepage icon is not the navy and orange mark');
const square = svg.replace(/<rect width="64" height="64" rx="14"/, '<rect width="64" height="64"');
if (square === svg) throw new Error('the mark\'s rounded square was not found');

const png = (s, px) => sharp(Buffer.from(s), { density: Math.ceil(72 * px / 64) * 4 }).resize(px, px).png({ compressionLevel: 9 }).toBuffer();
/* ICO with PNG entries (Vista and later, every browser, Google's crawler) */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let off = head.length;
  images.forEach(({ px, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(px >= 256 ? 0 : px, e); head.writeUInt8(px >= 256 ? 0 : px, e + 1);
    head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12); off += buf.length;
  });
  return Buffer.concat([head, ...images.map((x) => x.buf)]);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'favicon.svg'), svg + '\n');
  const sizes = [16, 32, 48];
  const bufs = await Promise.all(sizes.map((px) => png(svg, px)));
  fs.writeFileSync(path.join(OUT, 'favicon.ico'), ico(sizes.map((px, i) => ({ px, buf: bufs[i] }))));
  fs.writeFileSync(path.join(OUT, 'icon-48.png'), bufs[2]);
  fs.writeFileSync(path.join(OUT, 'icon-192.png'), await png(svg, 192));
  fs.writeFileSync(path.join(OUT, 'apple-touch-icon.png'), await png(square, 180));
  console.log('wrote site-src/icons/: ' + fs.readdirSync(OUT).join(', '));
})().catch((e) => { console.error(e); process.exit(1); });
