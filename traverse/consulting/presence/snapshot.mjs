// Consulting clients' public online presence, one snapshot per run (31 Dec 2026, Matthew: "with the consulting make sure theres a section for
// the analytics and metrics of their online presence similar to what we have for peak but obviously just from what we can since i know we
// arent connected to their back end").
//
// Only public pages, read once each per run, never a client login, never people-search. A source that can't be read is written as an error
// for that run (the page shows it as not read), never as 0. Clients are set in clients.json beside this file (a second client = a second key).
//   website     the home page (reachable, time, size, title, description, analytics tags, structured data, phone/address/hours on the page),
//               http -> https, each extra page in the config (size), the sitemap
//   lighthouse  Lighthouse's mobile test of the home page, run on this machine's Chrome (Google's PageSpeed API has no free quota left
//               without a key: 429 on 31 Dec 2026). Scores move a few points run to run.
//   facebook    followers / talking about / were here, from the page's public preview (og:description)
// Google, Instagram and Yelp refuse automated reads: those are the config's manual fields, typed in by Matthew on the page.
//
// Each run appends one line to <data>/<client>.jsonl (default ~/jarvis/state/consulting-presence, PRESENCE_DATA to change), then sends that
// file and clients.json to the server's private consulting-presence-data/ (beside public_html, 0700): live copy backed up to
// ~/upload-backups/ first, md5 compared after. The page: /home-bb5624/consulting/?c=<client> (api/presence.php, Matthew's sign-in only).
//   node traverse/consulting/presence/snapshot.mjs [--client <k>] [--no-upload] [--no-lighthouse] [--dry] [--config-only]
// Runs weekly on the cloud machine: ops/presence-snapshot.timer (traverse/ops/runs-on-vm.txt).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UA = 'Mozilla/5.0 (compatible; TraverseCheck/1.0)';   // honest, plain; a browser-pretending agent gets Facebook's 400
const yes = (b) => (b ? 'Yes' : 'No');
const fig = (k, l, x) => (typeof x === 'number' ? { k, l, n: x } : { k, l, v: x });
const kb = (n) => Math.round(n / 1024);
const decode = (s) => String(s).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;|&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const intOf = (s) => (s == null ? null : parseInt(String(s).replace(/,/g, ''), 10));

/** what the home page's HTML shows (no fetching here, so the tests can feed it a page) */
export function pageFacts(html, conf = {}) {
  const h = String(html || ''), F = [];
  const title = (h.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1];
  F.push(fig('title', 'Page title', title ? decode(title).trim() : 'None'));
  const md = h.match(/<meta[^>]+name=["']description["'][^>]*>/i), mdc = md && (md[0].match(/content=["']([^"']*)["']/i) || [])[1];
  F.push(fig('desc', 'Search description (meta description)', yes(mdc && mdc.trim())));
  const tags = [];
  if (/googletagmanager\.com\/gtag\/js|gtag\(\s*['"]config['"]\s*,\s*['"]G-/i.test(h)) tags.push('Google Analytics');
  if (/googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/.test(h)) tags.push('Google Tag Manager');
  if (/fbq\(\s*['"]init|connect\.facebook\.net\/[^"']*fbevents\.js/i.test(h)) tags.push('Meta pixel');
  if (/clarity\.ms\/tag/i.test(h)) tags.push('Microsoft Clarity');
  F.push(fig('tags', 'Analytics or ad tags on the page', tags.length ? tags.join(', ') : 'None found'));
  const ld = []; for (const m of h.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { const j = JSON.parse(m[1]); (Array.isArray(j) ? j : (j['@graph'] || [j])).forEach((x) => ld.push(x)); } catch { /* bad JSON: not counted */ } }
  const biz = ld.find((x) => x && /LocalBusiness|Restaurant|Store|FoodEstablishment|CafeOrCoffeeShop/.test(String(x['@type'] || '')));
  F.push(fig('ld', 'Business details for search engines (structured data)', yes(biz)));
  if (biz) {
    const a = biz.address || {};
    F.push(fig('ld_street', 'Structured data has the street address', yes(a.streetAddress)));
    F.push(fig('ld_hours', 'Structured data has opening hours', yes(biz.openingHours || biz.openingHoursSpecification)));
    F.push(fig('ld_phone', 'Structured data has the phone', yes(biz.telephone)));
    F.push(fig('ld_links', 'Profiles linked in structured data (sameAs)', Array.isArray(biz.sameAs) ? biz.sameAs.length : biz.sameAs ? 1 : 0));
  }
  const text = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  if (conf.phone) F.push(fig('phone', 'Phone on the home page', yes(text.includes(conf.phone))));
  if (conf.address) F.push(fig('addr', 'Street address on the home page', yes(text.toLowerCase().includes(String(conf.address).toLowerCase()))));
  F.push(fig('hours', 'Opening hours on the home page', yes(/\b(mon|monday|tue|sat|sun)[a-z]*\b[^<]{0,40}\b\d{1,2}(:\d{2})?\s*(am|pm|a\.m\.|p\.m\.)/i.test(text))));
  return F;
}

/** Facebook's public preview line: "1,675 followers · 2 talking about this · 463 were here". Exact numbers only (a "1.6K" is not used). */
export function facebookFacts(html) {
  const m = String(html || '').match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i) || String(html || '').match(/<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:description["']/i);
  if (!m) return null;
  const d = decode(m[1]), F = [];
  const g = (re) => { const x = d.match(re); return x ? intOf(x[1]) : null; };
  const fo = g(/([\d,]+)\s+followers?\b/i), ta = g(/([\d,]+)\s+talking about this/i), wh = g(/([\d,]+)\s+were here/i), li = g(/([\d,]+)\s+likes?\b/i);
  if (fo != null) F.push(fig('followers', 'Followers', fo));
  if (li != null) F.push(fig('likes', 'Likes', li));
  if (ta != null) F.push(fig('talking', 'Talking about this', ta));
  if (wh != null) F.push(fig('werehere', 'Were here (check-ins)', wh));
  return F.length ? F : null;
}

/** Lighthouse's JSON report to figures */
export function lighthouseFacts(r) {
  const c = r && r.categories, a = (r && r.audits) || {};
  if (!c) return null;
  const sc = (k) => (c[k] && typeof c[k].score === 'number' ? Math.round(c[k].score * 100) : null), F = [];
  for (const [k, l] of [['performance', 'Speed score (of 100)'], ['seo', 'Search engine basics score (of 100)'], ['accessibility', 'Accessibility score (of 100)'], ['best-practices', 'Best practices score (of 100)']]) { const s = sc(k); if (s != null) F.push(fig('lh_' + k, l, s)); }
  const nv = (k) => (a[k] && typeof a[k].numericValue === 'number' ? a[k].numericValue : null);
  if (nv('largest-contentful-paint') != null) F.push(fig('lcp', 'Main content shows after (seconds)', Math.round(nv('largest-contentful-paint') / 100) / 10));
  if (nv('first-contentful-paint') != null) F.push(fig('fcp', 'First thing shows after (seconds)', Math.round(nv('first-contentful-paint') / 100) / 10));
  if (nv('total-byte-weight') != null) F.push(fig('weight', 'Home page download, all files (KB)', kb(nv('total-byte-weight'))));
  return F.length ? F : null;
}

async function get(url, opt = {}) {
  const t0 = Date.now();
  const r = await fetch(url, { redirect: opt.redirect || 'follow', headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(30000) });
  const body = opt.redirect === 'manual' ? '' : await r.text();
  return { s: r.status, body, ms: Date.now() - t0, loc: r.headers.get('location') || '', bytes: Buffer.byteLength(body) };
}
const stamp = () => { const d = new Date(); const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d); const v = (t) => p.find((x) => x.type === t).value; return `${v('year')}-${v('month')}-${v('day')} ${v('hour')}:${v('minute')}`; };
const host = (u) => { try { return new URL(u).host; } catch { return u; } };

async function website(c) {
  const s = c.site, g = { k: 'website', src: 'Website (' + host(s.home) + ')', href: s.home, asOf: stamp(), figs: [] };
  try {
    const r = await get(s.home);
    g.figs.push(fig('up', 'Home page answers', yes(r.s >= 200 && r.s < 400)));
    if (r.s >= 400) { g.error = 'The home page answered ' + r.s; return g; }
    g.figs.push(fig('ms', 'Home page answer time (seconds)', Math.round(r.ms / 10) / 100), fig('html_kb', 'Home page HTML size (KB)', kb(r.bytes)));
    g.figs.push(...pageFacts(r.body, s));
  } catch (e) { g.error = 'The home page could not be read (' + (e.cause?.code || e.name) + ')'; return g; }
  try { const h = await get(s.home.replace(/^https:/, 'http:'), { redirect: 'manual' }); g.figs.push(fig('https', 'Plain http:// sends visitors to https://', yes(h.s >= 300 && h.s < 400 && /^https:/i.test(h.loc)))); } catch { /* left out */ }
  for (const p of s.pages || []) { try { const r = await get(p.url); if (r.s < 400) g.figs.push(fig(p.k + '_kb', p.l + ' HTML size (KB)', kb(r.bytes)), fig(p.k + '_desc', p.l + ' has a search description', pageFacts(r.body).find((f) => f.k === 'desc').v)); } catch { /* left out */ } }
  if (s.sitemap) { try { const r = await get(s.sitemap); g.figs.push(fig('sitemap', 'Sitemap for search engines', yes(r.s === 200 && /<(urlset|sitemapindex)/.test(r.body)))); } catch { /* left out */ } }
  return g;
}
function lighthouse(c) {
  const g = { k: 'lighthouse', src: 'Mobile page test (Lighthouse, run on Jarvis)', href: 'https://pagespeed.web.dev/analysis?url=' + encodeURIComponent(c.site.home), asOf: stamp(), figs: [],
    note: 'Lighthouse’s phone test of the home page, from the cloud computer. Scores move a few points from run to run; watch the trend, not one run.' };
  const bin = path.join(HERE, 'node_modules/.bin/lighthouse');
  if (!fs.existsSync(bin)) { g.error = 'Lighthouse is not installed on this machine (npm install in traverse/consulting/presence)'; return g; }
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lh-')), 'r.json');
  const chrome = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((f) => fs.existsSync(f));
  const r = spawnSync(bin, [c.site.home, '--only-categories=performance,seo,accessibility,best-practices', '--output=json', '--output-path=' + out, '--chrome-flags=--headless=new --no-sandbox', '--quiet'],
    { env: { ...process.env, CHROME_PATH: chrome || '' }, timeout: 240000, stdio: 'ignore' });
  let rep = null; try { rep = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { /* none */ }
  fs.rmSync(path.dirname(out), { recursive: true, force: true });
  const F = lighthouseFacts(rep);
  if (!F) g.error = 'The page test did not finish' + (r.status != null ? ' (exit ' + r.status + ')' : ''); else { g.figs = F; g.note += ' Lighthouse ' + rep.lighthouseVersion + '.'; }
  return g;
}
async function facebook(c) {
  const g = { k: 'facebook', src: 'Facebook page (public preview)', href: c.facebook, asOf: stamp(), figs: [] };
  try { const r = await get(c.facebook); const F = r.s === 200 ? facebookFacts(r.body) : null; if (F) g.figs = F; else g.error = r.s === 200 ? 'Facebook gave no public numbers this time' : 'Facebook answered ' + r.s; }
  catch (e) { g.error = 'Facebook could not be read (' + (e.cause?.code || e.name) + ')'; }
  return g;
}
export async function snapshot(k, c, opt = {}) {
  const run = { at: new Date().toISOString(), asOf: stamp(), client: k, groups: [] };
  if (c.site) run.groups.push(await website(c));
  if (c.site && !opt.noLighthouse) run.groups.push(lighthouse(c));
  if (c.facebook) run.groups.push(await facebook(c));
  return run;
}

/* send one file to the server's private folder: skipped when the live copy is the same; else backup, .new, move, md5 compared */
function upload(local, name) {
  const SG = (process.env.PRESENCE_SG || 'bash ' + os.homedir() + '/jarvis/bin/sg.sh trav').split(' ');
  if (!/^[a-z0-9._-]+$/.test(name)) throw new Error('bad name ' + name);
  const md5 = crypto.createHash('md5').update(fs.readFileSync(local)).digest('hex'), st = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
  const cmd = `cd ~/www/traverseplatforms.com && mkdir -p consulting-presence-data && chmod 700 consulting-presence-data && cd consulting-presence-data && `
    + `if [ -f ${name} ] && [ "$(md5sum < ${name} | cut -c1-32)" = ${md5} ]; then cat > /dev/null; echo same; else mkdir -p ~/upload-backups && { [ ! -f ${name} ] || cp -p ${name} ~/upload-backups/consulting-presence-data_${name}.before-${st}; } `
    + `&& cat > ${name}.new && chmod 600 ${name}.new && mv ${name}.new ${name} && md5sum < ${name} | cut -c1-32; fi`;
  const r = spawnSync(SG[0], [...SG.slice(1), cmd], { input: fs.readFileSync(local), encoding: 'utf8', timeout: 120000 });
  const said = String(r.stdout || '').trim();
  if (said === 'same') return name + ': live is the same';
  if (said === md5) return name + ': sent, md5 match';
  throw new Error(name + ': upload FAILED (' + (said || String(r.stderr || '').trim().slice(0, 200)) + ')');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), has = (f) => A.includes(f), only = A.includes('--client') ? A[A.indexOf('--client') + 1] : '';
  const C = JSON.parse(fs.readFileSync(path.join(HERE, 'clients.json'), 'utf8'));
  const DATA = process.env.PRESENCE_DATA || path.join(os.homedir(), 'jarvis/state/consulting-presence');
  let bad = 0;
  if (has('--config-only')) {   // 31 Dec 2026: the page's card, plan and access list changed: send clients.json alone, no new reading
    try { console.log(upload(path.join(HERE, 'clients.json'), 'clients.json')); } catch (e) { console.log(e.message); bad++; }
    process.exit(bad ? 1 : 0);
  }
  for (const [k, c] of Object.entries(C)) {
    if (k.startsWith('_') || (only && k !== only)) continue;
    if (!/^[a-z0-9]{2,30}$/.test(k)) { console.log(k + ': bad key, skipped'); bad++; continue; }
    const run = await snapshot(k, c, { noLighthouse: has('--no-lighthouse') });
    for (const g of run.groups) console.log(`${k} ${g.k}: ${g.error ? 'NOT READ (' + g.error + ')' : g.figs.length + ' figures'}`);
    if (has('--dry')) { console.log(JSON.stringify(run, null, 1)); continue; }
    fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
    const f = path.join(DATA, k + '.jsonl'); fs.appendFileSync(f, JSON.stringify(run) + '\n', { mode: 0o600 });
    if (!has('--no-upload')) { try { console.log(upload(path.join(HERE, 'clients.json'), 'clients.json')); console.log(upload(f, k + '.jsonl')); } catch (e) { console.log(e.message); bad++; } }
  }
  process.exit(bad ? 1 : 0);
}
