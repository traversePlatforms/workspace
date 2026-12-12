// The Zenith and Sky Vending placement agreement v8 as the Peak desk's "agreement of its own" (11 Dec 2026, Matthew: "send this out in our
// desk system ... by pass the depost, by pass the welcome email and immediately send them the contract").
// Reads zenith-and-sky-placement-agreement-v8.html (final, approved: not a word changes) and writes zenith-and-sky-placement-agreement-v8-desk.json,
// the body for: php desk.php dealcustom <did> --go "<Matthew's words>" < zenith-and-sky-placement-agreement-v8-desk.json
// Every word of the HTML is kept in order, except the signature block's blank lines and their labels (PRINT NAME, TITLE, SIGNATURE, DATE, and
// the vendor's pre-typed "PRINT NAME: Akash Mainali" / "TITLE: Owner-Operator"): the desk's signing page takes the names, titles, dates and
// signatures, and the signed PDF prints them for both parties. The script checks that and stops if any other word differs.
// Run from the repo root: node matthew/clients/peak-pickleball/make-zenith-desk-agreement.cjs
const fs = require('fs'), path = require('path');
const IN = path.join(__dirname, 'zenith-and-sky-placement-agreement-v8.html'), OUT = path.join(__dirname, 'zenith-and-sky-placement-agreement-v8-desk.json');
const html = fs.readFileSync(IN, 'utf8');
const ent = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const flat = (s) => ent(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
const [before, rest] = body.split('<table>'); const table = rest.slice(0, rest.indexOf('</table>'));
const out = [];
for (const m of before.matchAll(/<(h1|h2|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) out.push(flat(m[2]));
/* the two parties' details, line by line, up to the signature lines */
for (const td of table.matchAll(/<td>([\s\S]*?)<\/td>/g)) {
  const head = td[1].split('<div class="line">')[0];
  for (const ln of head.split(/<br\s*\/?>/)) { const t = flat(ln); if (t) out.push(t); }
}
const text = out.join('\n\n');
/* the check: the words of the whole HTML body, less the signature lines' labels, are the text's words, in order */
const words = (s) => s.split(/\s+/).filter(Boolean);
const want = words(flat(body.replace(/<span class="lab">[\s\S]*?<\/span>/g, ' ').replace(/<(br|\/p|\/h1|\/h2|\/td|\/div)\b[^>]*>/g, ' $&')));
const got = words(text);
if (want.join(' ') !== got.join(' ')) {
  let i = 0; while (i < want.length && want[i] === got[i]) i++;
  console.error('MISMATCH at word ' + i + ': want "' + want.slice(i, i + 8).join(' ') + '" got "' + got.slice(i, i + 8).join(' ') + '"'); process.exit(1);
}
const dropped = [...table.matchAll(/<span class="lab">([\s\S]*?)<\/span>/g)].map((m) => flat(m[1]));
const payload = {
  kind: 'vendor', title: 'Machine Placement Agreement', party: 'Vendor', fee: 'Launch Period fee', feeRef: 'Section 5',
  src: 'matthew/clients/peak-pickleball/zenith-and-sky-placement-agreement-v8.html',
  cs: { name: 'Tyler Somogye', title: 'General Manager', email: 'tylersomogye@peakpickleball.us' },
  text,
};
fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n');
console.log('OK: ' + got.length + ' words, every one as in v8; left to the signing page: ' + dropped.join(' | ') + '\nwrote ' + path.relative(process.cwd(), OUT));
