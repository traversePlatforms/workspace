// Peak website mock: static page checks (11 Dec 2026). Run: node tests/check-pages.mjs   (from website-mock/)
// Every page: noindex robots meta, one <title>, one meta description, canonical (not on coming-soon), og: tags, valid JSON-LD with the
// SportsActivityLocation, utility bar, no leftover <!--MAIN-->, every internal link and #anchor resolves. Events/FAQ: their extra schema.
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const pages = fs.readdirSync(dir).filter((f) => f.endsWith('.html'));
const ids = {}; for (const p of pages) ids[p] = new Set([...fs.readFileSync(path.join(dir, p), 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
let bad = 0; const fail = (p, m) => { bad++; console.log('FAIL', p, m); };
for (const p of pages) {
  const h = fs.readFileSync(path.join(dir, p), 'utf8');
  if (!h.includes('<meta name="robots" content="noindex, nofollow, noarchive">')) fail(p, 'robots noindex meta missing');
  if ((h.match(/<title>/g) || []).length !== 1) fail(p, 'title count');
  if ((h.match(/<meta name="description"/g) || []).length !== 1) fail(p, 'description count');
  if (p !== 'coming-soon.html' && !/<link rel="canonical" href="https:\/\/www\.peakpickleball\.us\/[^"]*">/.test(h)) fail(p, 'canonical');
  for (const og of ['og:title', 'og:description', 'og:image', 'og:type']) if (!h.includes(`property="${og}"`)) fail(p, og);
  if (!h.includes('class="utility"')) fail(p, 'utility bar');
  if (h.includes('<!--MAIN-->')) fail(p, 'empty main');
  const lds = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { fail(p, 'JSON-LD does not parse'); return null; } });
  const flat = lds.flat().filter(Boolean);
  if (!flat.some((j) => j['@type'] === 'SportsActivityLocation' && j.address && j.telephone && j.openingHoursSpecification && j.sameAs)) fail(p, 'SportsActivityLocation');
  if (p === 'events.html' && flat.filter((j) => /Event$/.test(j['@type'])).length < 2) fail(p, 'Event schema');
  if (p === 'faq.html') { const f = flat.find((j) => j['@type'] === 'FAQPage'); if (!f || !f.mainEntity.length) fail(p, 'FAQPage schema'); else if (f.mainEntity.some((q) => (q.name + q.acceptedAnswer.text).includes('['))) fail(p, 'FAQPage schema holds a [placeholder]'); }
  for (const m of h.matchAll(/href="([^"]+)"/g)) {
    const u = m[1]; if (/^(https?:|mailto:|tel:)/.test(u)) continue;
    const [file, hash] = u.split('#'); const target = file ? file.split('?')[0] : p;
    if (/^(css|img|fonts|js|video)\//.test(target)) { if (!fs.existsSync(path.join(dir, target))) fail(p, 'missing ' + u); continue; }
    if (!pages.includes(target)) { fail(p, 'broken link ' + u); continue; }
    if (hash && !ids[target].has(hash)) fail(p, 'missing anchor ' + u);
  }
  for (const m of h.matchAll(/src="([^"]+)"/g)) { const s = m[1].split('?')[0]; if (!/^https?:/.test(s) && !fs.existsSync(path.join(dir, s))) fail(p, 'missing src ' + s); }
}
console.log(bad ? `${bad} problem(s)` : `all ${pages.length} pages pass`);
process.exit(bad ? 1 : 0);
