// Makes the clean Zenith & Sky v7 PDF signable: fillable fields over the blank lines (10 Dec 2026, Matthew: "Can you make it signable?").
// Input zenith-and-sky-placement-agreement-v7.pdf (printed from the .html by Chrome), output ...-v7-signable.pdf.
// Positions come from `pdftotext -bbox` (top-left origin); pdf-lib wants bottom-left, so y = 792 - top.
// Run from the repo root: node matthew/clients/peak-pickleball/make-zenith-signable.cjs
const fs = require('fs'), path = require('path');
const { PDFDocument, StandardFonts, PDFName, PDFBool } = require(path.join(__dirname, '../../../node_modules/pdf-lib'));

// 11 Dec 2026: version as an argument (default v7), e.g. node make-zenith-signable.cjs v8
const V = /^v\d+$/.test(process.argv[2] || '') ? process.argv[2] : 'v7';
const dir = __dirname, IN = path.join(dir, `zenith-and-sky-placement-agreement-${V}.pdf`), OUT = path.join(dir, `zenith-and-sky-placement-agreement-${V}-signable.pdf`);
const H = 792;

(async () => {
  const doc = await PDFDocument.load(fs.readFileSync(IN));
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const pages = doc.getPages();
  // [page, name, x, top, width, height, size, value]
  const F = [
    // page 1: "entered into as of the ___ day of ________, 20__"
    [0, 'agreement_day', 425, 75, 32, 14, 10],
    [0, 'agreement_month', 54, 91, 86, 14, 10],
    [0, 'agreement_year', 153, 91, 22, 14, 10],
    // page 4: start date and initials
    [3, 'operational_start_date', 171, 81, 132, 14, 10],
    [3, 'operational_start_year', 316, 81, 20, 14, 10],
    [3, 'vendor_initials', 418, 81, 48, 14, 10],
    [3, 'location_initials', 54, 97, 48, 14, 10],
    // Location (Peak) signature block: each line sits just above its label
    [3, 'location_print_name', 60, 233, 236, 16, 11],
    [3, 'location_title', 60, 267, 236, 16, 11],
    [3, 'location_signature', 60, 300, 236, 18, 13],
    [3, 'location_date', 60, 334, 236, 16, 11],
    // Vendor (Zenith & Sky) signature block
    [3, 'vendor_print_name', 312, 248, 238, 16, 11],
    [3, 'vendor_title', 312, 282, 238, 16, 11],
    [3, 'vendor_signature', 312, 315, 238, 18, 13],
    [3, 'vendor_date', 312, 350, 238, 16, 11],
  ];
  // Page 4 shifts when earlier text changes length: measure where "Initials:" sits now (it was at 81.99 when the positions above were taken).
  const bbox = require('child_process').execFileSync('pdftotext', ['-bbox', '-f', '4', '-l', '4', IN, '-'], { encoding: 'utf8' });
  const m = bbox.match(/yMin="([\d.]+)"[^>]*>Initials:</);
  if (!m) throw new Error('could not find "Initials:" on page 4');
  const shift4 = parseFloat(m[1]) - 81.99;
  for (const [p, name, x, top0, w, h, size, val] of F) {
    const top = p === 3 ? top0 + shift4 : top0;
    const y = H - top - h;
    if (y < 20) throw new Error(name + ' runs off the page');
    const f = form.createTextField(name);
    if (val) f.setText(val);
    f.addToPage(pages[p], { x, y, width: w, height: h, font: helv, borderWidth: 0, backgroundColor: undefined });
    f.setFontSize(size);
  }
  form.acroForm.dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
  form.updateFieldAppearances(helv);
  doc.setTitle('Machine Placement Agreement, Zenith and Sky Vending LLC and Peak Pickleball (' + V + ')');
  fs.writeFileSync(OUT, await doc.save({ updateFieldAppearances: false }));
  console.log('wrote', path.relative(process.cwd(), OUT), F.length, 'fields');
})();
