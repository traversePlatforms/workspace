/* Peak desk lead finders (2026-12-04): shared bits for sponsor-watch.cjs and news-read.cjs.
   Polite fetching (one generic User-Agent, robots.txt obeyed for User-agent: *, a pause between requests to the same site), a small
   HTML reader (links with their logo alt text or words, loose logo alts), the block list, and the state folder.
   Business names only: nothing here looks up or keeps a person. */
'use strict';
const fs = require('fs'), path = require('path');

const UA = 'Mozilla/5.0 (compatible; LocalSponsorWatch/1.0)';   /* generic, no name or contact (Matthew's rule for outside services) */
const STATE = process.env.FINDERS_STATE || path.join(process.env.HOME, 'jarvis/state/peak-finders');
const HERE = __dirname;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function readJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } }
function writeJson(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); }
function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date()); }   /* YYYY-MM-DD, Colorado */

/* ---- robots.txt: the groups for User-agent: * (and our own name), longest match wins, Allow beats Disallow on a tie ---- */
const robotsCache = new Map(), lastHit = new Map();
function parseRobots(txt) {
    const groups = []; let cur = null, lastWasUA = false;
    for (let l of String(txt).split(/\r?\n/)) {
        l = l.replace(/#.*/, '').trim(); const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (k === 'user-agent') { if (!lastWasUA) { cur = { ua: [], rules: [] }; groups.push(cur); } cur.ua.push(v.toLowerCase()); lastWasUA = true; continue; }
        lastWasUA = false; if (!cur) continue;
        if (k === 'disallow' || k === 'allow') cur.rules.push({ allow: k === 'allow', p: v });
        if (k === 'crawl-delay') cur.delay = Number(v) || 0;
    }
    const mine = groups.filter(g => g.ua.some(u => u === 'localsponsorwatch')); const star = groups.filter(g => g.ua.includes('*'));
    const use = mine.length ? mine : star; return { rules: use.flatMap(g => g.rules), delay: Math.max(0, ...use.map(g => g.delay || 0)) };
}
function ruleMatch(p, target) {
    if (p === '') return -1; let re = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'); if (re.endsWith('\\$')) re = re.slice(0, -2) + '$';
    return new RegExp('^' + re).test(target) ? p.length : -1;
}
function robotsAllows(r, url) {
    const u = new URL(url), t = u.pathname + u.search; let best = -1, allow = true;
    for (const x of r.rules) { const n = ruleMatch(x.p, t); if (n > best || (n === best && n >= 0 && x.allow)) { if (n >= 0) { best = n; allow = x.allow; } } }
    return allow;
}
async function robotsFor(origin) {
    if (robotsCache.has(origin)) return robotsCache.get(origin);
    let r = { rules: [], delay: 0, status: 0 };
    try {
        const res = await fetch(origin + '/robots.txt', { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
        r.status = res.status;
        if (res.ok) r = { ...parseRobots(await res.text()), status: res.status };
        else if (res.status === 401 || res.status === 403) r = { rules: [{ allow: false, p: '/' }], delay: 0, status: res.status };   /* a locked robots.txt: treat the site as closed */
    } catch (e) { r.status = 0; }
    robotsCache.set(origin, r); return r;
}

/* one polite GET: robots first, at least 3 s (or the site's Crawl-delay) between requests to one host. {ok, status, text, url, why} */
async function politeGet(url, { gapMs = 3000, accept = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5' } = {}) {
    const u = new URL(url); const r = await robotsFor(u.origin);
    if (!robotsAllows(r, url)) return { ok: false, status: 0, text: '', url, why: 'robots.txt disallows it' };
    const wait = Math.max(gapMs, (r.delay || 0) * 1000) - (Date.now() - (lastHit.get(u.host) || 0)); if (wait > 0) await sleep(wait);
    lastHit.set(u.host, Date.now());
    try {
        const res = await fetch(url, { headers: { 'user-agent': UA, accept }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
        const text = (await res.text()).slice(0, 3000000);
        if (!res.ok) return { ok: false, status: res.status, text: '', url: res.url, why: 'HTTP ' + res.status };
        if (/cf-chl|challenge-platform|Just a moment\.\.\./i.test(text.slice(0, 20000)) && text.length < 40000) return { ok: false, status: res.status, text: '', url: res.url, why: 'bot check page' };
        return { ok: true, status: res.status, text, url: res.url };
    } catch (e) { return { ok: false, status: 0, text: '', url, why: String(e.cause?.code || e.name || e.message) }; }
}

/* ---- HTML reading ---- */
function decode(s) {
    return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
        .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&ndash;|&mdash;/g, '-');
}
const stripTags = s => decode(String(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function hostOf(u) { try { return new URL(u).hostname.toLowerCase().replace(/^www\d?\./, ''); } catch { return ''; } }
function baseDomain(h) { const p = String(h).split('.'); const two = p.length > 2 && /^[a-z]{2}$/.test(p[p.length - 1]) && /^(co|com|org|net|k12)$/.test(p[p.length - 2]); return p.slice(two ? -3 : -2).join('.'); }

/* the part of a page to read: after the first `after` marker (case-insensitive) and before the next `before` marker */
function scope(html, after, before) {
    let s = html;
    if (after) { const i = s.toLowerCase().indexOf(after.toLowerCase()); if (i < 0) return ''; s = s.slice(i + after.length); }
    if (before) { const j = s.toLowerCase().indexOf(before.toLowerCase()); if (j >= 0) s = s.slice(0, j); }
    return s;
}
/* links out of the site, each with the logo alt / title or the words inside it; plus logo alts that are not inside a link */
function readLogos(html, pageUrl) {
    const own = baseDomain(hostOf(pageUrl)); const out = [];
    const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ');
    const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi; let m; const inLinks = [];
    while ((m = re.exec(body))) {
        const hm = m[1].match(/href\s*=\s*["']([^"']+)["']/i); if (!hm) continue;
        let href; try { href = new URL(decode(hm[1]), pageUrl).href; } catch { continue; }
        if (!/^https?:/i.test(href)) continue; const h = hostOf(href); if (!h || baseDomain(h) === own) continue;
        const alt = (m[2].match(/\balt\s*=\s*["']([^"']*)["']/i) || [])[1] || (m[1].match(/\b(?:title|aria-label)\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
        const words = stripTags(m[2]).slice(0, 100);
        inLinks.push(m.index, m.index + m[0].length);
        out.push({ host: h, href, label: decode(alt).trim() || words, img: /<img\b/i.test(m[2]) });
    }
    const ire = /<img\b[^>]*\balt\s*=\s*["']([^"']{3,90})["'][^>]*>/gi;
    while ((m = ire.exec(body))) {
        let inside = false; for (let i = 0; i < inLinks.length; i += 2) if (m.index >= inLinks[i] && m.index < inLinks[i + 1]) { inside = true; break; }
        if (!inside) out.push({ host: '', href: '', label: decode(m[1]).trim(), img: true });
    }
    return out;
}

/* ---- what is not a local business ---- */
const blocklist = () => readJson(path.join(HERE, 'blocklist.json'), { hosts: [], names: [] });
const NOISE_HOST = /(^|\.)(facebook|fb|instagram|twitter|x|youtube|youtu|linkedin|tiktok|pinterest|vimeo|google|goo|g|apple|microsoft|bing|yelp|tripadvisor|wix|wixsite|squarespace|wordpress|wp|godaddy|weebly|shopify|mailchimp|list-manage|constantcontact|conta|eventbrite|runsignup|givepulse|qgiv|paypal|venmo|stripe|square|amazon|amazonaws|cloudflare|cloudfront|bit|tinyurl|ow|lnkd|gstatic|googleapis|typekit|fontawesome|bootstrapcdn|jquery|jsdelivr|unpkg|gmpg|w3|schema|addtoany|sharethis|spotify|soundcloud|issuu|flickr|whatsapp|t|me|zoom|candid|guidestar|charitynavigator|bbb|coloradogives|gofundme|givebutter|bloomerang|neoncrm|blackbaud|donorbox|classy|givelively|freewill|cookiedatabase|wpconsent|cleantalk|elementor|recaptcha|hubspot|hs-sites|calendly|ticketmaster|etix|universe|simpletix|ticketleap|eventim|axs|opta|sidearmsports|learfield|uslsoccer|milb|mlb|ncaa|themw|teamsnap|leagueapps|sportsengine|chamberorganizer|chambermaster|growthzone|chamberofcommerce|chambernation|cdn-website|parastorage|wixstatic|optimole|designrangers|neonpig|neonpigcreative|norwood|windstarstudios|webflow|hsforms|typeform|jotform|surveymonkey|formstack|docu|freememberssupport|urldefense|transcend|telemetry|htlbid|wuildit|giswebtechguru|zoomprospector)\.[a-z.]+$/i;
/* government and schools: .gov, .edu, .mil, and the US locality names under a state (state.co.us, ci.<town>.co.us, k12.co.us ...).
   A business's own name.us is a business (4 Dec review: every .us site was dropped, Peak's own kind of address). */
const GOVEDU = /\.(gov|edu|mil)$|\.[a-z]{2}\.us$/i;
const NAME_NOISE = /^(logo|image|picture|photo|icon|banner|img|sponsor|sponsors|partner|partners|our sponsors|our partners|thank you|click here|learn more|read more|home|menu|search|close|facebook|instagram|twitter|youtube|linkedin|tiktok|email|phone|website|visit website|view|more|next|previous|prev|play|pause|\d+|untitled.*|screenshot.*|white.*background.*|empty.*image.*|.*\.(png|jpe?g|gif|svg|webp))$/i;

function cleanName(s) {
    let n = String(s || '').replace(/\s+/g, ' ').trim();
    n = n.replace(/\b(logo|logos|sponsor logo|partner logo|official logo)\b/gi, '').replace(/[-_|:]+\s*$/, '').replace(/^\s*[-_|:]+/, '').replace(/\s+/g, ' ').trim();
    if (/^[a-z0-9-]+(_[a-z0-9-]+)+$/i.test(n)) n = n.replace(/[_-]+/g, ' ');   /* file-like alts: Big_R_Stores */
    return n;
}
function nameFromHost(h) { const b = baseDomain(h).replace(/\.[a-z.]+$/, ''); return b.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()); }

/* is this (name, host) worth suggesting? false for chains, the organisation itself, government, schools, platforms */
function keepFind(name, host, orgName, orgHost, bl) {
    const n = name.toLowerCase(), h = (host || '').toLowerCase();
    if (!n || n.length < 3 || n.length > 90 || NAME_NOISE.test(n)) return false;
    if (/^(https?:|www\.)/.test(n) || /[{}$<>]/.test(n)) return false;
    if (h && (NOISE_HOST.test(h) || GOVEDU.test(h))) return false;
    if (h && orgHost && baseDomain(h) === baseDomain(orgHost)) return false;
    const on = String(orgName || '').toLowerCase(); if (on && (n === on || n.includes(on) || on.includes(n))) return false;
    if (h && bl.hosts.some(x => baseDomain(h) === x || h.endsWith('.' + x))) return false;
    if (bl.names.some(x => new RegExp('(^|[^a-z])' + x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '([^a-z]|$)').test(n))) return false;
    if (/\b(city of|county|school district|district \d+|public schools|university|college|academy athletics|state of colorado|department of|u\.s\.|united states|usopc|usa [a-z]+|us [a-z]+ (federation|association))\b/i.test(name)) return false;
    return true;
}
function normKey(name, host) {
    const n = String(name).toLowerCase().replace(/&/g, ' and ').replace(/\b(the|inc|llc|co|corp|company|ltd)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
    return host ? 'h:' + baseDomain(host) : 'n:' + n;
}

/* ---- Claude (the J.A.R.V.I.S. pattern: the claude CLI on this machine, his plan, no key in this code) ---- */
function askClaude(prompt, { model = 'haiku', timeoutMs = 240000 } = {}) {
    const { spawnSync } = require('child_process');
    const CL = process.env.FINDERS_CLAUDE || path.join(process.env.HOME, '.local/bin/claude');
    if (process.env.FINDERS_NO_AI === '1' || !fs.existsSync(CL)) return null;
    const r = spawnSync(CL, ['-p', '--model', model, '--tools', '', '--strict-mcp-config', '--setting-sources', 'project', '--output-format', 'text'],
        { input: prompt, encoding: 'utf8', timeout: timeoutMs, cwd: '/tmp', maxBuffer: 8 * 1024 * 1024 });
    if (r.status !== 0) { process.stderr.write('claude: exit ' + r.status + ' ' + String(r.stderr || '').slice(0, 300) + '\n'); return null; }
    return String(r.stdout || '');
}
function jsonFrom(text) {
    if (!text) return null; const a = text.indexOf('['), b = text.lastIndexOf(']');
    if (a < 0 || b <= a) return null; try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; }
}

/* a link host that is a platform, not the business's own website (ordering, booking, link pages): no website guess from it */
const PLATFORM_SITE = /(^|\.)(toasttab|squareup|square\.site|clover|order|linktr|linktree|business\.site|godaddysites|wixsite|mystrikingly|carrd|weebly|ueniweb|yelp|facebook|instagram)\.[a-z.]+$|^order\./i;

module.exports = { PLATFORM_SITE, UA, STATE, HERE, sleep, readJson, writeJson, today, politeGet, robotsFor, robotsAllows, parseRobots, decode, stripTags, hostOf, baseDomain, scope, readLogos, blocklist, keepFind, cleanName, nameFromHost, normKey, askClaude, jsonFrom, NOISE_HOST };
