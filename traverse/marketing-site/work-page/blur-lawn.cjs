// The lawn care company's homepage picture with its name, logo and phone number blurred (17 Dec 2026, Matthew: clients by type only).
//   node traverse/marketing-site/work-page/blur-lawn.cjs   work-page/raw/lawn-site-original.webp (not uploaded) -> work-page/src/img/lawn-site-desktop.webp
const path = require('path'), sharp = require(path.join(__dirname, '../../../node_modules/sharp'));
const SRC = path.join(__dirname, 'raw/lawn-site-original.webp'), OUT = path.join(__dirname, 'src/img/lawn-site-desktop.webp');
const BOXES = [{ left: 140, top: 4, width: 240, height: 54 }, { left: 855, top: 8, width: 200, height: 46 }, { left: 700, top: 85, width: 340, height: 360 }];
(async () => {
  const base = sharp(SRC), parts = [];
  for (const b of BOXES) parts.push({ input: await sharp(SRC).extract(b).blur(18).toBuffer(), left: b.left, top: b.top });
  await base.composite(parts).webp({ quality: 82 }).toFile(OUT); console.log('wrote ' + path.relative(process.cwd(), OUT));
})();
