#!/usr/bin/env node
// Website scorer for the Traverse Prospect Desk (Matthew, 30 Nov 2026: "run the website scoring on the prospect list").
// READ-ONLY toward the companies: fetches each public homepage (and /robots.txt) once. Sends nothing, queues nothing, changes no status.
//
//   node traverse/prospect-desk/tools/site-score.mjs prepare   # filter leads-raw.json -> targets (skips unsubscribed / No / Not now / bounced-only)
//   node traverse/prospect-desk/tools/site-score.mjs run       # fetch + score, resumable (progress saved every 100)
//   node traverse/prospect-desk/tools/site-score.mjs report    # CSV + summary.md
//   node traverse/prospect-desk/tools/site-score.mjs publish   # sitescore.json -> the desk's data folder on the server (chips + filters)
//        publish --local  writes it here only (no upload)
// Monthly: export leads-raw.json, then prepare, run (after moving progress.json aside so every site is fetched again), report, publish.
//
// leads-raw.json is the desk's current state (seed.json replayed with events.log) exported on the server; everything lives in the
// gitignored folder traverse/research/prospects/site-score/.
import fs from 'node:fs'; import path from 'node:path'; import https from 'node:https'; import http from 'node:http'; import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process'; import crypto from 'node:crypto';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(HERE, '../../research/prospects/site-score');
const RAW = path.join(DIR, 'leads-raw.json'), TARGETS = path.join(DIR, 'targets.json'), PROG = path.join(DIR, 'progress.json');
const CSV = path.join(DIR, 'site-scores.csv'), SUMMARY = path.join(DIR, 'summary.md'), PUB = path.join(DIR, 'sitescore.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const PAR = 3, TIMEOUT = 10000, MAXBYTES = 3 * 1024 * 1024;
const NOT_REAL = /(facebook\.com|fb\.com|instagram\.com|nextdoor\.com|yelp\.com|angi\.com|angieslist\.com|homeadvisor\.com|thumbtack\.com|linkedin\.com|twitter\.com|x\.com|youtube\.com|tiktok\.com|bbb\.org|yellowpages\.com|mapquest\.com|manta\.com|google\.[a-z.]+|business\.site|g\.page|goo\.gl|maps\.app|linktr\.ee|sites\.google\.com|porch\.com|houzz\.com|buildzoom\.com|networx\.com|expertise\.com|alignable\.com|chamberofcommerce\.com|sos\.state\.co\.us)$/i;
const PARKED = /(this domain (is|may be) for sale|domain (is )?for sale|buy this domain|parked (free|domain)|domain parking|sedoparking|hugedomains|dan\.com\/|afternic|this site can.t be reached|account suspended|coming soon.{0,40}godaddy|related searches|under construction|website (is )?expired|default web site page|apache2? (ubuntu )?default page|index of \/)/i;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const jread = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

function normUrl(s) { s = String(s || '').trim(); if (!s) return ''; if (!/^https?:\/\//i.test(s)) s = 'http://' + s; try { return new URL(s).href; } catch { return ''; } }

// one GET, own redirect loop, gzip/deflate/br, byte cap, overall timeout; reports TLS errors instead of hiding them
function get(url, { redirects = 6, insecure = false } = {}) {
  return new Promise(resolve => {
    const t0 = Date.now(); const chain = []; let done = false;
    const finish = o => { if (!done) { done = true; resolve({ ms: Date.now() - t0, ...o }); } };
    const timer = setTimeout(() => finish({ error: 'timeout' }), TIMEOUT + 2000);
    const step = (u, left) => {
      let U; try { U = new URL(u); } catch { return finish({ error: 'bad url' }); }
      const lib = U.protocol === 'https:' ? https : http;
      const req = lib.request(U, { method: 'GET', timeout: TIMEOUT, rejectUnauthorized: !insecure, headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', 'Accept-Encoding': 'gzip, deflate, br' } }, res => {
        const sc = res.statusCode;
        if ([301, 302, 303, 307, 308].includes(sc) && res.headers.location && left > 0) { res.resume(); let n; try { n = new URL(res.headers.location, U).href; } catch { return finish({ error: 'bad redirect' }); } chain.push(n); return step(n, left - 1); }
        let enc = (res.headers['content-encoding'] || '').toLowerCase(); let s = res;
        if (enc === 'gzip') s = res.pipe(zlib.createGunzip()); else if (enc === 'deflate') s = res.pipe(zlib.createInflate()); else if (enc === 'br') s = res.pipe(zlib.createBrotliDecompress());
        s.on('error', () => finish({ status: sc, url: u, chain, body: '', bytes: 0, error: 'decode' }));
        const parts = []; let n = 0, raw = 0;
        res.on('data', c => { raw += c.length; });
        s.on('data', c => { n += c.length; if (n <= MAXBYTES) parts.push(c); else { req.destroy(); } });
        s.on('end', () => finish({ status: sc, url: u, chain, body: Buffer.concat(parts).toString('utf8'), bytes: Math.max(n, raw), ctype: res.headers['content-type'] || '' }));
        s.on('close', () => finish({ status: sc, url: u, chain, body: Buffer.concat(parts).toString('utf8'), bytes: n, ctype: res.headers['content-type'] || '' }));
      });
      req.on('timeout', () => { req.destroy(); finish({ error: 'timeout' }); });
      req.on('error', e => finish({ error: e.code || e.message, tls: /CERT|SELF_SIGNED|ALTNAME|EXPIRED|SSL|TLS|WRONG_VERSION/i.test(String(e.code) + e.message) }));
      req.end();
    };
    step(url, redirects);
  }).then(r => r);
}

function robotsBlocksRoot(txt) {
  let star = false, inAgents = false;
  for (const raw of String(txt || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim(); const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!inAgents) star = false; inAgents = true; if (v === '*') star = true; }
    else { inAgents = false; if (k === 'disallow' && star && v === '/') return true; }
  }
  return false;
}

const stripTags = s => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');

function analyse(html, finalUrl, ms, bytes) {
  const S = {}, E = {}; const low = html.toLowerCase();
  // HTTPS
  S.noHttps = /^https:/i.test(finalUrl) ? 0 : 1; E.noHttps = S.noHttps ? 'ends on http://' : '';
  // mobile viewport
  S.noViewport = /<meta[^>]+name=["']?viewport/i.test(html) ? 0 : 1; E.noViewport = S.noViewport ? 'no viewport meta' : '';
  // copyright year (max year near a copyright mark); JS-built sites that print no year count as "no year"
  const text = stripTags(html); let maxY = 0;
  for (const m of text.matchAll(/(?:©|&copy;|copyright)[^0-9]{0,40}((?:19|20)\d\d)(?:\s*[-–—]\s*((?:19|20)\d\d))?/gi)) maxY = Math.max(maxY, +(m[2] || m[1]));
  if (!maxY) for (const m of html.matchAll(/(?:©|&copy;|&#169;|copyright)[^0-9]{0,40}((?:19|20)\d\d)(?:\s*[-–—]\s*((?:19|20)\d\d))?/gi)) maxY = Math.max(maxY, +(m[2] || m[1]));
  S.oldYear = (!maxY || maxY <= 2022) ? 1 : 0; E.oldYear = !maxY ? 'no copyright year' : (maxY <= 2022 ? '© ' + maxY : '');
  // heavy / slow
  S.heavy = (bytes > 1.5 * 1024 * 1024 || ms > 4000) ? 1 : 0; E.heavy = S.heavy ? (bytes > 1.5 * 1024 * 1024 ? 'HTML ' + (bytes / 1048576).toFixed(1) + ' MB' : 'slow ' + (ms / 1000).toFixed(1) + ' s') : '';
  // dated builder (conservative)
  const dated = [];
  if (/\.swf\b|<embed[^>]+flash|application\/x-shockwave-flash/i.test(html)) dated.push('Flash');
  if (/<meta[^>]+generator[^>]+(frontpage|dreamweaver|microsoft word|iweb|nvu|sitebuilder|homestead|yola|webs\.com|webstarts|web\.com|network solutions)/i.test(html)) dated.push('old authoring tool');
  if (/(img\d?\.wsimg\.com\/blobby|wsb-canvas|<meta[^>]+generator[^>]+godaddy website builder)/i.test(html) && !/wsimg\.com\/\S*v2|ux-v2/i.test(html)) dated.push('GoDaddy builder');
  if (/\bweebly\.com\/|editmysite\.com/i.test(html) && /weebly/i.test(html)) dated.push('Weebly');
  if ((html.match(/<table\b/gi) || []).length >= 6 && (html.match(/<div\b/gi) || []).length < 8) dated.push('tables layout');
  const jq = html.match(/jquery[-.\/]?(?:min\.)?(?:v)?(1\.[0-7]\.\d)|jquery-(1\.[0-7](?:\.\d+)?)/i); if (jq) dated.push('jQuery ' + (jq[1] || jq[2]));
  if (/<font\b[^>]*>|<center>|<marquee\b/i.test(html) && (html.match(/<font\b/gi) || []).length >= 3) dated.push('font/center tags');
  S.datedBuilder = dated.length ? 1 : 0; E.datedBuilder = dated.join(', ');
  // contact / quote call-to-action
  const hasTel = /href=["']\s*tel:/i.test(html), hasForm = /<form\b/i.test(html), hasMail = /href=["']\s*mailto:/i.test(html);
  S.noCta = (hasTel || hasForm) ? 0 : 1; E.noCta = S.noCta ? (hasMail ? 'no tel: link or form (mailto only)' : 'no tel: link or form') : '';
  // title / description
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, ' ').trim() || '';
  const desc = /<meta[^>]+name=["']description["'][^>]*content=["'][^"']{10,}/i.test(html) || /<meta[^>]+content=["'][^"']{10,}["'][^>]*name=["']description["']/i.test(html);
  S.noMeta = (!title || !desc) ? 1 : 0; E.noMeta = S.noMeta ? [!title ? 'no title' : '', !desc ? 'no description' : ''].filter(Boolean).join(' + ') : '';
  const parked = PARKED.test(text.slice(0, 6000)) || (text.trim().length < 80 && !/<img|<iframe|<video/i.test(html) && !/<script/i.test(html));
  return { S, E, title, maxY, parked, thin: text.trim().length };
}

const W = { noHttps: 20, noViewport: 25, oldYear: 15, heavy: 10, datedBuilder: 10, noCta: 10, noMeta: 10 };
const LABEL = { noHttps: 'No HTTPS', noViewport: 'not mobile-friendly', oldYear: null, heavy: null, datedBuilder: null, noCta: 'no call/quote button', noMeta: null };

async function scoreOne(t) {
  const out = { id: t.id, name: t.name, trade: t.trade, city: t.city, website: t.site, category: '', score: '', reason: '', evidence: {} };
  const url = normUrl(t.site);
  if (!url) { return { ...out, category: 'no website', score: 100, reason: 'No website listed' }; }
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (NOT_REAL.test(host) || /\/\/(www\.)?facebook\.com|google\.com\/(maps|search)/i.test(url)) return { ...out, category: 'no real website', score: 100, reason: 'No real website (' + host + ' only)' };
  // robots.txt for "/"
  const origin = new URL(url).origin;
  const rb = await get(origin + '/robots.txt', { redirects: 3, insecure: true });
  if (rb.status === 200 && /text|plain/i.test(rb.ctype || 'text') && !/<html/i.test((rb.body || '').slice(0, 300)) && robotsBlocksRoot(rb.body)) return { ...out, category: 'skipped', reason: 'robots.txt disallows /' };
  await sleep(300);
  let r = await get(url); let certBad = false;
  if (r.tls) { certBad = true; r = await get(url, { insecure: true }); }
  if (r.error && /^https:/i.test(url) && !r.tls) { /* maybe https is simply not served; the desk's own http address may work */ }
  if (r.error || !r.status || r.status >= 400 || !r.body) {
    const why = r.error ? r.error : (r.status ? 'HTTP ' + r.status : 'empty page');
    if (certBad && r.body) { /* handled below */ } else return { ...out, category: 'site down', score: 95, reason: 'Site down (' + why + ')', evidence: { error: why, ms: r.ms } };
  }
  const a = analyse(r.body, r.url || url, r.ms, r.bytes);
  if (certBad) { a.S.noHttps = 1; a.E.noHttps = 'broken/untrusted certificate'; }
  if (a.parked) return { ...out, category: 'parked', score: 95, reason: 'Parked, for-sale or empty page', evidence: { finalUrl: r.url, thin: a.thin } };
  let score = 0; const bits = [];
  for (const k of Object.keys(W)) if (a.S[k]) { score += W[k]; bits.push(LABEL[k] || a.E[k]); }
  const reason = bits.length ? bits.join(' · ') : 'Looks current';
  return { ...out, category: 'scored', score, reason, evidence: { finalUrl: r.url, ms: r.ms, bytes: r.bytes, signals: a.S, notes: a.E, title: a.title.slice(0, 120), certBad } };
}

function prepare() {
  const raw = jread(RAW, null); if (!raw) throw new Error('no leads-raw.json in ' + DIR);
  const t = raw.filter(l => !l.unsub && !['no', 'notnow'].includes(l.status) && !(l.bounced && !l.hasphone) && !/do not contact/i.test(JSON.stringify(l)))
    .filter(l => l.site).map(l => ({ id: l.id, name: l.name, trade: l.trade, city: l.city, site: l.site }));
  fs.writeFileSync(TARGETS, JSON.stringify(t)); console.log('targets', t.length, 'of', raw.length, 'leads;', raw.filter(l => l.site).length, 'have a website');
}

async function run() {
  const targets = jread(TARGETS, null); if (!targets) throw new Error('run prepare first');
  const prog = jread(PROG, {}); const todo = targets.filter(t => !prog[t.id]); const cache = new Map();
  console.log('to do', todo.length, 'already', Object.keys(prog).length); const t0 = Date.now(); let n = 0, i = 0;
  const lastHit = new Map();
  async function worker() {
    while (i < todo.length) {
      const t = todo[i++]; const k = normUrl(t.site);
      let res;
      if (cache.has(k)) res = { ...(await cache.get(k)), id: t.id, name: t.name, trade: t.trade, city: t.city };
      else { const p = scoreOne(t).catch(e => ({ id: t.id, name: t.name, trade: t.trade, city: t.city, website: t.site, category: 'error', score: '', reason: 'scorer error: ' + e.message })); cache.set(k, p); res = await p; }
      prog[t.id] = { ...res, at: Date.now() }; n++;
      if (n % 100 === 0) { fs.writeFileSync(PROG, JSON.stringify(prog)); console.log(n, 'done,', Math.round((Date.now() - t0) / 1000), 's'); }
    }
  }
  await Promise.all(Array.from({ length: PAR }, worker));
  fs.writeFileSync(PROG, JSON.stringify(prog)); console.log('finished', n, 'in', Math.round((Date.now() - t0) / 1000), 's');
}

const csvq = v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function report() {
  const prog = Object.values(jread(PROG, {})); const rows = prog.slice().sort((a, b) => (b.score === '' ? -1 : b.score) - (a.score === '' ? -1 : a.score));
  const cols = ['id', 'name', 'trade', 'city', 'website', 'category', 'score', 'reason', 'finalUrl', 'signals'];
  fs.writeFileSync(CSV, [cols.join(',')].concat(rows.map(r => cols.map(c => csvq(c === 'finalUrl' ? r.evidence?.finalUrl : c === 'signals' ? JSON.stringify(r.evidence?.signals || '') : r[c])).join(','))).join('\n') + '\n');
  const cat = {}; for (const r of rows) cat[r.category] = (cat[r.category] || 0) + 1;
  const sc = rows.filter(r => r.category === 'scored'); const bands = { '0-20': 0, '21-40': 0, '41-60': 0, '61-80': 0, '81-100': 0 };
  for (const r of sc) bands[r.score <= 20 ? '0-20' : r.score <= 40 ? '21-40' : r.score <= 60 ? '41-60' : r.score <= 80 ? '61-80' : '81-100']++;
  const byTrade = {}; for (const r of rows) { const b = byTrade[r.trade] ||= { n: 0, sc: 0, sum: 0, high: 0, dead: 0, nosite: 0 }; b.n++; if (r.category === 'scored') { b.sc++; b.sum += r.score; if (r.score >= 60) b.high++; } else if (['site down', 'parked'].includes(r.category)) b.dead++; else if (['no real website', 'no website'].includes(r.category)) b.nosite++; }
  const top = sc.filter(r => r.score >= 0).slice(0, 50);
  const L = ['# Website scores', '', 'Categories: ' + Object.entries(cat).map(([k, v]) => k + ' ' + v).join(', '), '', 'Scored (live real sites) distribution: ' + Object.entries(bands).map(([k, v]) => k + ': ' + v).join(', '), '', '## By trade', '', '| trade | companies | scored | avg score | score 60+ | down/parked | no real site |', '|---|---|---|---|---|---|---|'];
  for (const [k, b] of Object.entries(byTrade)) L.push(`| ${k} | ${b.n} | ${b.sc} | ${b.sc ? Math.round(b.sum / b.sc) : '-'} | ${b.high} | ${b.dead} | ${b.nosite} |`);
  L.push('', '## Top 50 live sites by score', '', '| # | company | trade | town | score | reason |', '|---|---|---|---|---|---|');
  top.forEach((r, i) => L.push(`| ${i + 1} | ${r.name} | ${r.trade} | ${r.city} | ${r.score} | ${r.reason} |`));
  fs.writeFileSync(SUMMARY, L.join('\n') + '\n'); console.log(L.join('\n'));
}

// The desk's copy (2026-11-29, Matthew: "add the site score filter to the prospect desk"): one small entry per scored company, keyed by
// id: s score (null when not scored), c scored|down|parked|social|none|skip, r the reason, d the day it was checked (Mountain), u the
// website's host, so the desk drops a score once the company's website is changed. Uploaded beside seed.json (outside public_html), so a
// new seed keeps it. Display only on the desk: no status, queue or email reads it.
const CAT = { 'scored': 'scored', 'site down': 'down', 'parked': 'parked', 'no real website': 'social', 'no website': 'none', 'skipped': 'skip' };
const denverDay = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const hostOf = u => { u = normUrl(u); try { return u ? new URL(u).hostname.toLowerCase().replace(/^www\./, '') : ''; } catch { return ''; } };
function publish(local) {
  const prog = jread(PROG, null); if (!prog) throw new Error('no progress.json: run first');
  const fallback = fs.statSync(PROG).mtimeMs; const S = {}; const n = {};
  for (const r of Object.values(prog)) {
    const c = CAT[r.category]; if (!c) continue;   /* scorer errors are left off */
    S[r.id] = { s: c === 'scored' && r.score !== '' ? +r.score : null, c, r: String(r.reason || '').slice(0, 200), d: denverDay(r.at || fallback), u: hostOf(r.website) };
    n[c] = (n[c] || 0) + 1;
  }
  const out = { v: 1, made: new Date().toISOString(), checked: denverDay(fallback), n, s: S };
  fs.writeFileSync(PUB, JSON.stringify(out)); console.log('sitescore.json:', Object.keys(S).length, 'companies', JSON.stringify(n), (fs.statSync(PUB).size / 1024).toFixed(0) + ' KB');
  if (local) return;
  const def = fs.existsSync('/c/Users/SURGEI~1/.ssh/sg.sh') ? 'bash /c/Users/SURGEI~1/.ssh/sg.sh trav' : 'bash ' + path.join(process.env.HOME, 'jarvis/bin/sg.sh') + ' trav';
  const sg = (process.env.JARVIS_SG || def).split(' ');
  const W = '~/www/traverseplatforms.com/traverse-prospects-data';
  const remote = `W=${W}; [ -f $W/sitescore.json ] && cp $W/sitescore.json $W/sitescore.before-$(date +%Y%m%d-%H%M).json; base64 -d > $W/sitescore.new && php -r '$j=json_decode(file_get_contents($argv[1]),true); exit(is_array($j["s"] ?? null) && count($j["s"]) > 100 ? 0 : 1);' $W/sitescore.new && mv $W/sitescore.new $W/sitescore.json && chmod 600 $W/sitescore.json && echo "on the server: $(md5sum < $W/sitescore.json | cut -c1-32)"`;
  const res = spawnSync(sg[0], [...sg.slice(1), remote], { input: fs.readFileSync(PUB).toString('base64'), encoding: 'utf8' });
  process.stdout.write(res.stdout || ''); process.stderr.write(res.stderr || '');
  const here = crypto.createHash('md5').update(fs.readFileSync(PUB)).digest('hex');
  console.log('here:          ' + here + (String(res.stdout).includes(here) ? '  (match)' : '  (NO MATCH)'));
  if (res.status !== 0 || !String(res.stdout).includes(here)) process.exit(1);
}

const cmd = process.argv[2];
if (cmd === 'prepare') prepare(); else if (cmd === 'run') await run(); else if (cmd === 'report') report(); else if (cmd === 'publish') publish(process.argv.includes('--local')); else console.log('usage: site-score.mjs prepare|run|report|publish [--local]');
