// The apps' icons (16 Dec 2026). Matthew: "Go ahead with the icons you made for them. Have each one branded in the company colors though
// so sixfold gets different colors surge gets different colors and so the peak". The drawings are the approved round-2 set (24x24, 2 px
// round stroke, one accent point each); the same drawing in each company's colours. White label: no family name, no shared mark.
//   const I = require('shared/app-icons/icons.cjs');
//   I.tile(kind, co, px)   whole SVG: a rounded square (radius 26%) with the glyph at 50%
//   I.glyph(kind, co)      the bare 24x24 glyph (inline in a header mark)
//   I.write(dir, kind, co) icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png in dir (sharp)
'use strict';
const path = require('path');
const PAL = {
  peak: { bg: '#1F3D67', line: '#ffffff', pt: '#23C5E2' },
  sixfold: { bg: '#2F7A4F', line: '#EDE7DC', pt: '#E4703A' },
  surge: { bg: '#0a0a0a', line: '#ffffff', pt: '#4abe4a' },
  traverse: { bg: '#13294b', line: '#ffffff', pt: '#d6400c' }
};
const NAMES = { basecamp: 'Base Camp', posts: 'Posts', dispatch: 'Dispatch', waypoint: 'Waypoint', prospect: 'Prospect Desk', qr: 'QR Maker',
  contracts: 'Contracts', benchmark: 'Benchmark', reviews: 'Reviews', tours: 'Tours', stats: 'Site stats', website: 'Website builder',
  design: 'Design studio', jarvis: 'J.A.R.V.I.S.', logbook: 'Logbook' };
// P = the accent colour, filled (dot) or stroked (an accent line)
const G = {
  basecamp: P => '<path d="M2 20L9 7l4 7 2-3 7 9z"/><circle cx="18" cy="5" r="2.4" fill="' + P + '" stroke="none"/>',
  posts: P => '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M7.5 14h4"/><path d="M7.5 17h6"/><circle cx="16.5" cy="15.5" r="2.2" fill="' + P + '" stroke="none"/>',
  dispatch: P => '<rect x="3" y="6" width="16" height="13" rx="2"/><path d="M3 8l8 6 8-6"/><circle cx="19.5" cy="5.5" r="2.6" fill="' + P + '" stroke="none"/>',
  waypoint: P => '<path d="M6 21V3"/><path d="M6 4h12l-3 4 3 4H6" stroke="' + P + '"/>',
  prospect: P => '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L21 21"/><circle cx="10" cy="10" r="2.2" fill="' + P + '" stroke="none"/>',
  qr: P => '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><circle cx="17.5" cy="17.5" r="3" fill="' + P + '" stroke="none"/>',
  contracts: P => '<path d="M6 3h9l4 4v14H6z"/><path d="M9 13.5l2.5 2.5L16 11" stroke="' + P + '"/>',
  benchmark: P => '<path d="M3 20h18"/><path d="M6 20v-6"/><path d="M11 20V8"/><path d="M16 20v-9"/><circle cx="19.5" cy="5" r="2.4" fill="' + P + '" stroke="none"/>',
  reviews: P => '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5l-5.3 2.9 1.2-6-4.5-4.1 6-.7z"/><circle cx="12" cy="11.5" r="2" fill="' + P + '" stroke="none"/>',
  tours: P => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="1.8" fill="' + P + '" stroke="none"/>',
  stats: P => '<path d="M3 12h4l3-7 4 14 3-7h4"/><circle cx="21" cy="12" r="2" fill="' + P + '" stroke="none"/>',
  website: P => '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M8 13h8"/><path d="M8 16h5"/><circle cx="6.2" cy="6.5" r="1.4" fill="' + P + '" stroke="none"/>',
  design: P => '<path d="M4 20V5l15 15z"/><path d="M8 16v-4l4 4z"/><circle cx="19" cy="5" r="2.2" fill="' + P + '" stroke="none"/>',
  jarvis: P => '<path d="M4 5h16v11H10l-6 4z"/><circle cx="12" cy="10.5" r="2.2" fill="' + P + '" stroke="none"/>',
  logbook: P => '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/><circle cx="12" cy="8" r="2" fill="' + P + '" stroke="none"/>'
};
/* Each app's own colour on the Base Camp homes (16 Dec 2026, Matthew, on the Peak home in dark mode: "I think we also need to add some more
   colors to the homepages. just the image just looks bland."). One fixed hue per app, the same on every company's home; only the home tiles
   use it (the favicons and header marks keep the company colours above). d = the dark look (a bright square, dark glyph), l = the light look
   (a deep square, white glyph); the glyph is white or near-black, whichever passes 4.5:1 on the square (ink() below, checked by make.cjs
   --check), and the accent point takes the other one. The same colour is the tile's 3 px top edge. Keys are apps, plus the home tiles that
   are not an app icon (hiring, docs, app, link, sitereview); a tile with no key keeps the old neutral look. Picked so that tiles side by side on
   a home differ clearly at 2, 3, 4 and 5 columns (Peak's 13 tiles in their order). A few share a hue but never a home: Prospect Desk and Design studio (amber), the field apps and
   Website review (teal), Site stats and Connections (sky). */
const HUE = {
  waypoint: { name: 'orange', d: '#fb923c', l: '#c2410c' },
  contracts: { name: 'green', d: '#4ade80', l: '#15803d' },
  tours: { name: 'violet', d: '#a78bfa', l: '#6d28d9' },
  qr: { name: 'cyan', d: '#22d3ee', l: '#0e7490' },
  benchmark: { name: 'fuchsia', d: '#e879f9', l: '#a21caf' },
  dispatch: { name: 'blue', d: '#60a5fa', l: '#1d4ed8' },
  posts: { name: 'pink', d: '#f472b6', l: '#be185d' },
  website: { name: 'lime', d: '#a3e635', l: '#4d7c0f' },
  sitereview: { name: 'teal', d: '#2dd4bf', l: '#0f766e' },
  hiring: { name: 'purple', d: '#c084fc', l: '#7e22ce' },
  docs: { name: 'slate', d: '#94a3b8', l: '#475569' },
  design: { name: 'amber', d: '#fbbf24', l: '#b45309' },
  reviews: { name: 'yellow', d: '#facc15', l: '#a16207' },
  prospect: { name: 'amber', d: '#fbbf24', l: '#b45309' },
  stats: { name: 'sky', d: '#38bdf8', l: '#0369a1' },
  app: { name: 'teal', d: '#2dd4bf', l: '#0f766e' },
  link: { name: 'sky', d: '#38bdf8', l: '#0369a1' },
  logbook: { name: 'stone', d: '#a8a29e', l: '#57534e' },
  jarvis: { name: 'indigo', d: '#818cf8', l: '#4338ca' },
  basecamp: { name: 'emerald', d: '#34d399', l: '#047857' },
  commissions: { name: 'rose', d: '#fb7185', l: '#be123c' }   // 17 Dec 2026: My commissions, Matthew's own Peak home tile
};
const INK_DARK = '#111418';
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** the glyph colour on a square of colour bg: white when it passes 4.5:1, else near-black */
const ink = bg => contrast(bg, '#ffffff') >= 4.5 ? '#ffffff' : INK_DARK;
/** an app's colours for the homes: { d: { bg, ink, dot }, l: { bg, ink, dot } }, or null (no colour of its own) */
function hue(key) {
  const h = HUE[key]; if (!h) return null;
  const one = bg => { const i = ink(bg); return { bg, ink: i, dot: i === '#ffffff' ? INK_DARK : '#ffffff' }; };
  return { name: h.name, d: one(h.d), l: one(h.l) };
}
const pal = co => PAL[co] || PAL.traverse;
const check = kind => { if (!G[kind]) throw new Error('no icon called ' + kind); };
/** the bare glyph, 24x24, in the company's line and accent colours (lineColour overrides the line, e.g. currentColor) */
function glyph(kind, co, lineColour) {
  check(kind); const p = pal(co);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + (lineColour || p.line) + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + G[kind](p.pt) + '</svg>';
}
/** the tile: rounded square (radius 26%), glyph 50% (full = square corners for maskable/Apple icons, glyph at `scale`) */
function tile(kind, co, px, o) {
  check(kind); o = o || {}; const p = pal(co), s = px || 64, r = o.full ? 0 : Math.round(s * 0.26), g = s * (o.scale || 0.5), off = (s - g) / 2;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '"><rect width="' + s + '" height="' + s + '" rx="' + r + '" fill="' + p.bg + '"/>' +
    '<g transform="translate(' + off + ' ' + off + ') scale(' + (g / 24) + ')" fill="none" stroke="' + p.line + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + G[kind](p.pt) + '</g></svg>';
}
/** writes the icon set into dir: icon.svg (favicon), icon-192.png, icon-512.png (rounded tile), icon-maskable-512.png, apple-touch-icon.png (full square) */
async function write(dir, kind, co, o) {
  o = o || {};
  const sharp = require(path.join(__dirname, '..', '..', 'node_modules', 'sharp'));
  const fs = require('fs'); fs.mkdirSync(dir, { recursive: true });
  const pre = o.prefix || '';
  fs.writeFileSync(path.join(dir, pre + 'icon.svg'), tile(kind, co, 64) + '\n');
  const out = [[pre + 'icon-192.png', 192, {}], [pre + 'icon-512.png', 512, {}], [pre + 'icon-maskable-512.png', 512, { full: true, scale: 0.42 }], [pre + 'apple-touch-icon.png', 180, { full: true, scale: 0.5 }]];
  const only = o.only ? new Set(o.only) : null;
  for (const [f, px, t] of out) {
    if (only && !only.has(f.slice(pre.length))) continue;
    await sharp(Buffer.from(tile(kind, co, px, t)), { density: 300 }).resize(px, px).png({ compressionLevel: 9 }).toFile(path.join(dir, f));
  }
}
/** the bare glyph for a coloured home tile: lines in currentColor, the accent point in var(--app-dot) (the tile sets both per look) */
function glyphVar(kind) {
  check(kind);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + G[kind]('{P}').split('fill="{P}"').join('style="fill:var(--app-dot)"').split('stroke="{P}"').join('style="stroke:var(--app-dot)"') + '</svg>';
}
const HUES = {}; for (const k of Object.keys(HUE)) HUES[k] = hue(k);
module.exports = { PAL, NAMES, KINDS: Object.keys(G), glyph, glyphVar, tile, write, pal, HUE, HUES, hue, ink, contrast };
/** the browser copy (app-icons.js): window.AppIcons.tile(kind, co, px) and .glyph(kind, co) give the same SVG as above; .glyphVar(kind) as
    glyphVar; .paint(el, key) puts the app's colours on a home tile as --hd/--hdi/--hdo (dark) and --hl/--hli/--hlo (light), data-hue=key */
module.exports.browserJs = function () {
  const g = {}; for (const k of Object.keys(G)) g[k] = G[k]('{P}');
  return '/* App icons (16 Dec 2026), made by shared/app-icons/make.cjs from icons.cjs: do not edit here. window.AppIcons.tile(kind, co, px), .glyph(kind, co) */\n'
    + '(function(){var PAL=' + JSON.stringify(PAL) + ',G=' + JSON.stringify(g) + ';'
    + 'function p(c){return PAL[c]||PAL.traverse}'
    + 'function glyph(k,c,l){var q=p(c);return G[k]?\'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="\'+(l||q.line)+\'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\'+G[k].split("{P}").join(q.pt)+"</svg>":""}'
    + 'function tile(k,c,s){var q=p(c);s=s||48;if(!G[k])return"";var r=Math.round(s*.26),g=s*.5,o=(s-g)/2;return \'<svg xmlns="http://www.w3.org/2000/svg" width="\'+s+\'" height="\'+s+\'" viewBox="0 0 \'+s+" "+s+\'" aria-hidden="true"><rect width="\'+s+\'" height="\'+s+\'" rx="\'+r+\'" fill="\'+q.bg+\'"/><g transform="translate(\'+o+" "+o+") scale("+(g/24)+\')" fill="none" stroke="\'+q.line+\'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">\'+G[k].split("{P}").join(q.pt)+"</g></svg>"}'
    + 'var HUE=' + JSON.stringify(HUES) + ';'
    + 'function glyphVar(k){return G[k]?\'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">\'+G[k].split(\'fill="{P}"\').join(\'style="fill:var(--app-dot)"\').split(\'stroke="{P}"\').join(\'style="stroke:var(--app-dot)"\')+"</svg>":""}'
    + 'function paint(e,k){var h=HUE[k];if(!e||!h)return false;var s=e.style;s.setProperty("--hd",h.d.bg);s.setProperty("--hdi",h.d.ink);s.setProperty("--hdo",h.d.dot);s.setProperty("--hl",h.l.bg);s.setProperty("--hli",h.l.ink);s.setProperty("--hlo",h.l.dot);e.setAttribute("data-hue",k);return true}'
    + 'window.AppIcons={pal:PAL,kinds:Object.keys(G),glyph:glyph,tile:tile,hues:HUE,glyphVar:glyphVar,paint:paint}})();\n';
};
