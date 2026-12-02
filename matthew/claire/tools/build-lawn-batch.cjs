/* A printable lawn-measuring list for Claire (2026-12-02, second batch): the lots to redo or check first, then the new ones, numbered as
   in the Google Earth file. Columns to write in: total sq ft, what it includes, notes.
     node build-lawn-batch.cjs <lots.json> <out.html> <kml file name> <date words> */
const fs = require('fs');
const [, , LOTS, OUT, KML, DATE] = process.argv;
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const title = (s) => String(s).toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Ne|Nw|Se|Sw)\b/g, (m) => m.toUpperCase());
const KIND = { shade: 'Shaded suburban lot', wood: 'Wooded acreage', newer: 'Newer street', fair: 'Larger lot under trees' };
const TEACH = { shade: 'Shade and tree edges: the estimate tends to read these low.', wood: 'Big lot with trees: only the mowed lawn near the house, not field or meadow.',
  newer: 'Built after our 2023 photo: the app has no real size for it yet.', fair: 'Larger lot under trees: only the mowed lawn.' };
const L = JSON.parse(fs.readFileSync(LOTS, 'utf8'));
const row = (x, i) => `<tr${x.batch !== 'new' ? ' class="again"' : ''}><td class="n">${i + 1}</td><td><b>${esc(title(x.address))}</b><br><small>${esc(x.town)}, Colorado</small></td>
<td>${x.batch === 'redo' ? '<b class="tag r">Redo</b> ' : x.batch === 'check' ? '<b class="tag c">Check</b> ' : ''}${esc(KIND[x.kind])}<br><small>${esc(x.note || TEACH[x.kind])}</small></td>
<td>${x.acres ? x.acres.toFixed(2) + ' ac' : ''}</td><td class="blank"></td><td class="blank"></td><td class="w"></td></tr>`;
const again = L.filter((x) => x.batch !== 'new'), fresh = L.filter((x) => x.batch === 'new');
const head = '<thead><tr><th>#</th><th>House</th><th>Kind of lot</th><th>Lot</th><th>Total sq ft</th><th>Includes (grass only / under trees too / beds)</th><th>Notes: trees, beds, picture date, why skipped</th></tr></thead>';
fs.writeFileSync(OUT, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Lawns to measure: second batch</title><style>
@page { size: letter landscape; margin: 0.4in 0.45in; }
body { font: 9.6pt/1.3 "Segoe UI", Arial, sans-serif; color: #1b2430; margin: 0; }
h1 { font-size: 15pt; margin: 0 0 2px; color: #1d4a26; } h2 { font-size: 11.5pt; margin: 12px 0 4px; color: #1d4a26; } .sub { color: #566476; margin: 0 0 7px; }
.rule { background: #fff6e0; border: 1px solid #e6c46a; border-radius: 6px; padding: 6px 9px; margin: 0 0 8px; }
table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #c9d3c9; padding: 3px 5px; vertical-align: top; text-align: left; }
th { background: #eaf2ea; font-size: 8.8pt; } td.n { text-align: right; width: 18px; } td.w { width: 19%; } td.blank { width: 11%; }
tr { page-break-inside: avoid; } small { color: #566476; } .tag { font-size: 8pt; padding: 0 4px; border-radius: 3px; color: #fff; } .r { background: #b3261e; } .c { background: #b26a00; }
</style></head><body>
<h1>Lawns to measure: second batch</h1>
<p class="sub">For Claire, ${esc(DATE)}. Each one is in "${esc(KML)}" with the same number. All are in Colorado, within 45 miles of Englewood. Home addresses: keep this list private.</p>
<p class="rule"><b>The one rule: trace only the mowed lawn.</b> Leave out the house, driveway, patios, beds, gravel, and any open field, meadow or native grass. On big lots that is usually the patch of lawn around the house, not the whole lot. If the measure comes out close to the lot size, something extra got traced. Save again on the same house and the new measure replaces the old one.</p>
<h2>First: ${again.length} from the first batch to redo or check</h2>
<table>${head}<tbody>${again.map(row).join('\n')}</tbody></table>
<h2>Then: ${fresh.length} new lots</h2>
<table>${head}<tbody>${fresh.map((x, i) => row(x, i + again.length)).join('\n')}</tbody></table>
</body></html>
`);
console.log('wrote ' + OUT + ': ' + again.length + ' again, ' + fresh.length + ' new');
