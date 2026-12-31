// The consulting numbers snapshot (31 Dec 2026): what it reads from a page, Facebook's preview and Lighthouse's report, on made-up inputs
// (no network). The server side and the page are tested in assistant/home/tests/home-test.mjs.
//   node traverse/consulting/presence/tests/presence-test.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { pageFacts, facebookFacts, lighthouseFacts } from '../snapshot.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const v = (F, k) => { const f = (F || []).find((x) => x.k === k); return f ? (f.n != null ? f.n : f.v) : undefined; };

const C = JSON.parse(fs.readFileSync(path.join(HERE, '../clients.json'), 'utf8'));
ok(Object.keys(C).filter((k) => !k.startsWith('_')).every((k) => /^[a-z0-9]{2,30}$/.test(k) && C[k].name), 'clients.json: keys are page-safe and named');
{ /* 31 Dec 2026: the consulting page's config: plan states and shared ticks are kept by these ids, so they must be unique and page-safe */
  const A = C.activenutrition, items = A.plan.phases.flatMap((p) => p.items), ids = items.map((i) => i.id).concat(A.shared.items.map((i) => i.id));
  ok(new Set(ids).size === ids.length && ids.every((i) => /^[a-z0-9_]{2,40}$/.test(i)), 'clients.json: plan and shared ids unique and page-safe');
  ok(items.length === 19 && items.every((i) => i.l && i.why && i.how && typeof i.dfy === 'boolean'), 'clients.json: 19 recommendations, each with why, how and a done-for-you flag');
  ok(A.shared.items.length === 8 && !A.access && !/password|login to|manager on/i.test(JSON.stringify(A.shared)), 'clients.json: what she shares is information, no account access (consulting only)');
  ok(A.docs.every((d) => fs.existsSync(path.join(HERE, '../../../..', d.path))), 'clients.json: every document it links exists');
}
ok(C.activenutrition.manual.every((f) => /^[a-z0-9_]{2,40}$/.test(f.k) && f.l && f.src && f.why), 'clients.json: every manual field has a label, a source and why it is typed in');

const page = `<html><head><title>Shop &#8211; Teas &amp; Shakes</title><meta name="description" content="Protein shakes in town">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123"></script><script>fbq('init','1')</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","telephone":"+1-719-645-8079","address":{"@type":"PostalAddress","streetAddress":"3609 Austin Bluffs Pkwy"},"openingHours":"Mo-Fr 07:00-16:00","sameAs":["a","b"]}</script></head>
<body><p>Call (719) 645-8079</p><p>3609 Austin Bluffs Pkwy</p><p>Monday – Friday 7am – 4pm</p></body></html>`;
let F = pageFacts(page, { phone: '645-8079', address: 'Austin Bluffs' });
ok(v(F, 'title') === 'Shop – Teas & Shakes', 'page: the title, entities decoded');
ok(v(F, 'desc') === 'Yes' && v(F, 'tags') === 'Google Analytics, Meta pixel', 'page: description and the tags found');
ok(v(F, 'ld') === 'Yes' && v(F, 'ld_street') === 'Yes' && v(F, 'ld_hours') === 'Yes' && v(F, 'ld_phone') === 'Yes' && v(F, 'ld_links') === 2, 'page: structured data and its fields');
ok(v(F, 'phone') === 'Yes' && v(F, 'addr') === 'Yes' && v(F, 'hours') === 'Yes', 'page: phone, address, hours on the page');
F = pageFacts('<html><head><title>X</title><meta name="description" content=""></head><body>Call 645-8079 <script>var t="Monday 7am"</script></body></html>', { phone: '645-8079', address: 'Austin Bluffs' });
ok(v(F, 'desc') === 'No' && v(F, 'tags') === 'None found' && v(F, 'ld') === 'No' && v(F, 'ld_street') === undefined, 'page: an empty description is No; no structured data = its fields left out');
ok(v(F, 'addr') === 'No' && v(F, 'hours') === 'No', 'page: hours inside a script do not count');

const fb = '<meta property="og:description" content="Active Nutrition Protein Bar, Colorado Springs. 1,675 followers &#xb7; 2 talking about this &#xb7; 463 were here. Protein Smoothie Bar!" />';
F = facebookFacts(fb);
ok(v(F, 'followers') === 1675 && v(F, 'talking') === 2 && v(F, 'werehere') === 463 && v(F, 'likes') === undefined, 'facebook: followers, talking about, were here');
ok(facebookFacts('<meta property="og:description" content="1.6K followers">') === null, 'facebook: a rounded "1.6K" is not used (never estimated)');
ok(facebookFacts('<html>Log in</html>') === null, 'facebook: no preview = nothing (the run marks it not read)');

F = lighthouseFacts({ categories: { performance: { score: 0.85 }, seo: { score: 0.92 }, accessibility: { score: null } }, audits: { 'largest-contentful-paint': { numericValue: 3912 }, 'total-byte-weight': { numericValue: 1380609 } } });
ok(v(F, 'lh_performance') === 85 && v(F, 'lh_seo') === 92 && v(F, 'lh_accessibility') === undefined, 'lighthouse: scores out of 100; a missing score left out');
ok(v(F, 'lcp') === 3.9 && v(F, 'weight') === 1348 && v(F, 'fcp') === undefined, 'lighthouse: seconds and KB');
ok(lighthouseFacts(null) === null, 'lighthouse: no report = nothing');

console.log(`presence-test: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
