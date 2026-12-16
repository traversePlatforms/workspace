// SUPERSEDED 16 Dec 2026: the home's icons are now the Base Camp icon from shared/app-icons/make.cjs (do not run this; it would put the old mark back).
// The Traverse home's app icons (8 Dec 2026): the Traverse route mark, white line and flag-orange end, on navy.
//   node assistant/home/make-icons.cjs      writes icon-192.png, icon-512.png, icon-maskable-512.png and apple-touch-icon.png beside it
'use strict';
const path = require('path');
const sharp = require(path.join(__dirname, '..', '..', 'node_modules', 'sharp'));
const MARK = '<polyline points="9,47 24,31 37,40 53,17" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
  '<circle cx="9" cy="47" r="5.2" fill="#13294B" stroke="#FFFFFF" stroke-width="3.6"/><circle cx="24" cy="31" r="5.2" fill="#13294B" stroke="#FFFFFF" stroke-width="3.6"/>' +
  '<circle cx="37" cy="40" r="5.2" fill="#13294B" stroke="#FFFFFF" stroke-width="3.6"/><circle cx="53" cy="17" r="8" fill="#D6400C"/>';
// rounded: a rounded navy tile with the mark at 72%; full: the whole square navy (maskable and Apple, which round it themselves) with the mark at 58%
const svg = (round, scale) => {
  const s = 64 * scale, o = (64 - s) / 2;
  return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="' + (round ? 14 : 0) + '" fill="#13294b"/>' +
    '<rect x="0" y="60" width="64" height="4" fill="#d6400c" opacity="' + (round ? 0 : 1) + '"/>' +
    '<g transform="translate(' + o + ' ' + o + ') scale(' + scale + ')">' + MARK + '</g></svg>');
};
const out = [['icon-192.png', 192, true, 0.74], ['icon-512.png', 512, true, 0.74], ['icon-maskable-512.png', 512, false, 0.58], ['apple-touch-icon.png', 180, false, 0.68]];
(async () => { for (const [f, px, r, sc] of out) await sharp(svg(r, sc), { density: 600 }).resize(px, px).png().toFile(path.join(__dirname, f)); console.log('icons written'); })();
