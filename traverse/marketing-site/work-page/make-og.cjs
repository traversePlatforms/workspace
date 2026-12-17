// The /work/ share picture (17 Dec 2026): navy card + the hiring desk sample picture -> src/img/og-work.png.  node traverse/marketing-site/work-page/make-og.cjs
const sharp = require(require('path').join(__dirname, '../../../node_modules/sharp'));
const W = require('path').join(__dirname, 'src/img') + '/';
(async () => {
  const shot = await sharp(W + 'hiring-desk-desktop.webp').resize({ width: 640 }).png().toBuffer();
  const m = await sharp(shot).metadata();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#13294b"/>
  <g transform="translate(64 70)"><rect width="56" height="56" rx="12" fill="#ffffff" fill-opacity=".1"/><g transform="translate(7 7) scale(0.66)"><polyline points="9,47 24,31 37,40 53,17" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="47" r="5.2" fill="#13294b" stroke="#fff" stroke-width="3.6"/><circle cx="24" cy="31" r="5.2" fill="#13294b" stroke="#fff" stroke-width="3.6"/><circle cx="37" cy="40" r="5.2" fill="#13294b" stroke="#fff" stroke-width="3.6"/><circle cx="53" cy="17" r="8" fill="#d6400c"/></g>
  <text x="74" y="38" font-family="Liberation Sans, Arial" font-size="28" font-weight="700" fill="#fff">Traverse <tspan font-weight="400">Platforms</tspan></text></g>
  <text x="64" y="230" font-family="Liberation Mono, monospace" font-size="20" letter-spacing="2" fill="#ffb08f">OUR WORK</text>
  <text font-family="Liberation Sans, Arial" font-size="54" font-weight="700" fill="#fff"><tspan x="64" y="300">Business apps</tspan><tspan x="64" y="364">and websites</tspan><tspan x="64" y="428">we have built</tspan></text>
  <text x="64" y="520" font-family="Liberation Sans, Arial" font-size="22" fill="#c9d6ea">Hiring · Sponsor sales · Contracts</text>
  <text x="64" y="552" font-family="Liberation Sans, Arial" font-size="22" fill="#c9d6ea">Marketing · Emails · Websites</text>
  <rect x="${1200-640-36}" y="${(630-m.height)/2-6}" width="652" height="${m.height+12}" rx="12" fill="#ffffff" fill-opacity=".12"/></svg>`;
  await sharp(Buffer.from(svg)).composite([{ input: shot, left: 1200 - 640 - 30, top: Math.round((630 - m.height) / 2) }]).png({ compressionLevel: 9, palette: true }).toFile(W + 'og-work.png');
  console.log('ok');
})();
