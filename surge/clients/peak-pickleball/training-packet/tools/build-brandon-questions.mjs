// Fillable questions for Brandon that complete the Peak training packets (Matthew 9 Dec 2026: "make it a pdf with answer lines and make
// it editable so i can fill it in or he can fill it in"). Real AcroForm fields, built with pdf-lib (Chrome printing flattens inputs).
//   node build-brandon-questions.mjs <out.pdf>      (pdf-lib 1.17.1 must be resolvable: NODE_PATH=<dir>/node_modules)
import { PDFDocument, StandardFonts, rgb, PDFName, PDFBool } from 'pdf-lib';
import { writeFileSync } from 'node:fs';

const OUT = process.argv[2] || 'brandon-questions-2026-12-09.pdf';
const NAVY = rgb(0.067, 0.149, 0.267), FLAG = rgb(0.91, 0.36, 0.18), INK = rgb(0.12, 0.16, 0.2), MUTE = rgb(0.38, 0.42, 0.47), LINE = rgb(0.8, 0.84, 0.88);

/* lines: answer box height in text lines; goals: one short field per measure */
const SECTIONS = [
  ['Both packets', 'The answer fills both the call center and the tour packet.', [
    { q: 'Does Peak promise one sponsor per industry? Both pitches lean on it.', lines: 2 },
    { q: 'Which terms do we offer: 6, 12 or 24 months? Is there a discount for paying up front?', lines: 2 },
    { q: 'Which upcoming events and dates can callers and hosts mention?', lines: 3 },
    { q: 'Who gives the tours, and which days and times are open?', lines: 3 },
    { q: 'Which current sponsors is Peak OK naming?', lines: 2 },
  ]],
  ['Call center packet', 'For the people booking tours by phone.', [
    { q: 'Daily dial goal, and how many dials it takes to book one tour.', lines: 2 },
    { q: 'The law of averages ratios: dials to decision-makers, and decision-makers to tours.', lines: 2 },
    { q: "Which number should voicemails leave for callbacks? Peak's main line, (719) 377-4725, or another?", lines: 1 },
    { q: 'Can callers text owners as a follow-up touch?', lines: 1 },
    { q: 'What can callers offer to land a tour? Shorter tours, after-hours times, a one-page overview, playing a game after the tour?', lines: 3 },
    { q: 'Goals for callers:', goals: ['Tours booked a week', 'Show rate (booked tours that happen)', 'Follow-ups done on their due day', 'New companies taken from To contact a week', 'Inbox emails answered within'] },
    { q: "Peak's member count, if Peak is OK sharing it.", lines: 1 },
  ]],
  ['Tour & closing packet', 'For whoever gives the tour and closes at the table.', [
    { q: 'What exactly is in each package?', lines: 5 },
    { q: 'Who can give a discount, and how much?', lines: 2 },
    { q: 'Which staff memberships or team events come with each package?', lines: 3 },
    { q: "From your ROI playbook: which activations does Peak actually offer, and at what price? (The playbook's $1,000 / $2,000 / $3,000 a month are examples; the desk prices by the year.)", lines: 4 },
    { q: 'Goals for tour hosts:', goals: ['Tours a week', 'Show rate', 'Tours that get a proposal', 'Proposals signed', 'Agreements sent the same day', 'Rehash take rate', 'Sponsors signed a month, and their yearly total', 'Days from tour to signed'] },
  ]],
];

const doc = await PDFDocument.create(); doc.setTitle('Questions for Brandon: finishing the Peak training packets'); doc.setAuthor('Matthew Sharpe');
const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), form = doc.getForm();
const W = 612, H = 792, M = 50, CW = W - 2 * M, BOTTOM = 56;
let page, y, pn = 0, qn = 0;

const wrap = (text, f, size, width) => { const out = []; let cur = ''; for (const w of text.split(' ')) { const t = cur ? cur + ' ' + w : w; if (f.widthOfTextAtSize(t, size) > width && cur) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); return out; };
const footer = () => { page.drawText('Questions for Brandon · Peak training packets · ' + pn, { x: M, y: 30, size: 8, font, color: MUTE }); };
const newPage = (first) => {
  if (page) footer(); page = doc.addPage([W, H]); pn++;
  if (first) {
    page.drawRectangle({ x: 0, y: H - 118, width: W, height: 118, color: NAVY }); page.drawRectangle({ x: 0, y: H - 122, width: W, height: 4, color: FLAG });
    page.drawText('PEAK PICKLEBALL TRAINING PACKETS', { x: M, y: H - 46, size: 9, font: bold, color: FLAG });
    page.drawText('Questions for Brandon', { x: M, y: H - 76, size: 24, font: bold, color: rgb(1, 1, 1) });
    page.drawText('Your answers finish the call center packet and the tour & closing packet.', { x: M, y: H - 98, size: 10.5, font, color: rgb(0.85, 0.89, 0.93) });
    y = H - 146;
    for (const l of wrap('Type in the boxes. Save the file to your computer or phone first, then open it in a PDF app (Adobe Acrobat Reader, Preview, Edge or Chrome) to fill it in; a preview inside an email may not keep what you type. Leave anything you are unsure of blank.', font, 9.5, CW)) { page.drawText(l, { x: M, y, size: 9.5, font, color: MUTE }); y -= 13; }
    y -= 4; page.drawText('Name:', { x: M, y: y - 14, size: 10, font: bold, color: INK }); field('who', M + 40, y - 20, 200, 20, false);
    page.drawText('Date:', { x: M + 270, y: y - 14, size: 10, font: bold, color: INK }); field('date', M + 305, y - 20, 120, 20, false); y -= 40;
  } else y = H - M;
};
const field = (name, x, yy, w, h, multi) => {
  const f = form.createTextField(name); if (multi) f.enableMultiline();
  f.addToPage(page, { x, y: yy, width: w, height: h, font, borderColor: LINE, borderWidth: 1, backgroundColor: rgb(0.975, 0.98, 0.99), textColor: INK });
  f.setFontSize(multi ? 10 : 10.5);
};
const need = (h) => { if (y - h < BOTTOM) newPage(false); };

newPage(true);
for (const [title, sub, qs] of SECTIONS) {
  need(60 + 60);
  page.drawRectangle({ x: M, y: y - 30, width: CW, height: 30, color: NAVY }); page.drawRectangle({ x: M, y: y - 30, width: 5, height: 30, color: FLAG });
  page.drawText(title, { x: M + 14, y: y - 15, size: 12.5, font: bold, color: rgb(1, 1, 1) }); page.drawText(sub, { x: M + 14, y: y - 26, size: 8, font, color: rgb(0.82, 0.86, 0.9) });
  y -= 44;
  for (const it of qs) {
    qn++; const ql = wrap(it.q, bold, 10.5, CW - 22);
    if (it.goals) {
      need(ql.length * 14 + 8 + 26);
      ql.forEach((l, i) => page.drawText((i ? '' : qn + '.  ') + l, { x: i ? M + 20 : M, y: y - 11 - i * 14, size: 10.5, font: bold, color: INK })); y -= ql.length * 14 + 8;
      it.goals.forEach((g, gi) => { need(26); page.drawText(g, { x: M + 20, y: y - 14, size: 10, font, color: INK }); field(`q${qn}_goal${gi + 1}`, M + 300, y - 19, CW - 300, 20, false); y -= 26; });
      y -= 10; continue;
    }
    const bh = 8 + it.lines * 14; need(ql.length * 14 + 6 + bh + 14);
    ql.forEach((l, i) => page.drawText((i ? '' : qn + '.  ') + l, { x: i ? M + 20 : M, y: y - 11 - i * 14, size: 10.5, font: bold, color: INK })); y -= ql.length * 14 + 6;
    field(`q${qn}`, M + 20, y - bh, CW - 20, bh, it.lines > 1); y -= bh + 16;
  }
  y -= 6;
}
need(40); page.drawText('Anything else the packets should say:', { x: M, y: y - 11, size: 10.5, font: bold, color: INK }); y -= 17;
const rest = Math.max(60, Math.min(140, y - BOTTOM)); need(rest); field('other', M, y - rest, CW, rest, true); y -= rest;
footer();
if (y < BOTTOM - 1) throw new Error('ran off the page');
doc.catalog.getOrCreateAcroForm().dict.set(PDFName.of('NeedAppearances'), PDFBool.True);
form.updateFieldAppearances(font);
writeFileSync(OUT, await doc.save({ updateFieldAppearances: false }));
console.log(OUT, pn, 'pages,', form.getFields().length, 'fields,', qn, 'questions');
