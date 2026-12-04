#!/usr/bin/env node
/* Peak desk: the sponsor-page watcher (2026-12-04, Brandon via Matthew: reach local businesses that already market locally).
   Once a day: reads each public sponsor / partner / member page in sources.json (robots.txt obeyed, one generic User-Agent, a pause
   between requests), picks out the businesses on it (logo links and their alt text, link targets, named logos), drops the organisation
   itself, government, schools, platforms and the national brands in blocklist.json, and remembers what each page listed. Only businesses
   a page did not list on the last run are new. The new ones get one short Claude pass (haiku, the claude CLI on this machine, no key here)
   that writes the business's proper name and drops chains and non-businesses the lists missed. The result is a JSON list of finds:
     {name, site, type: "sponsor", link, note, src, why, date}
   written to <state>/finds-sponsor-<day>.json and, with --push, handed to the desk's review queue (push.cjs: php desk.php adseen-auto),
   where Claire keeps or rejects each one. Nothing reaches a seller unreviewed. Business names and websites only: never a person.
     node sponsor-watch.cjs [--push] [--only <id>] [--no-ai] [--dry]   (--dry: read and report, remember nothing) */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs');

const argv = process.argv.slice(2), has = f => argv.includes(f), val = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const DRY = has('--dry'), ONLY = val('--only');
if (has('--no-ai')) process.env.FINDERS_NO_AI = '1';

const GENERIC = /^(visit|call|website|visit website|register|register here|download|click here\.?|see results|shop|learn more|more info|view|apply now|official merchandise|travel packages|button|sponsor|partner|link|home|site|read more|view sponsor deck|partnership opportunities)$/i;

async function main() {
    const conf = L.readJson(path.join(L.HERE, 'sources.json'), null); if (!conf) throw new Error('sources.json missing');
    const bl = L.blocklist(); const day = L.today();
    const seenF = path.join(L.STATE, 'sponsor-seen.json'); const seen = L.readJson(seenF, {});
    const report = { day, pages: 0, pagesOk: 0, failed: [], found: 0, newOnPages: 0, finds: [] };
    const cand = new Map();   /* normKey -> {name, host, href, srcs: [{id, org, url}]} for businesses new on some page */
    for (const s of conf.sponsorPages) {
        if (ONLY && s.id !== ONLY) continue; report.pages++;
        const r = await L.politeGet(s.url);
        if (!r.ok) { report.failed.push({ id: s.id, why: r.why }); continue; }
        const part = L.scope(r.text, s.after, s.before);
        if (!part) { report.failed.push({ id: s.id, why: 'the sponsor block was not found (page changed?)' }); continue; }
        const items = L.readLogos(part, r.url).filter(x => x.host ? !/^\d[\d-]+$/.test(x.host) : !!s.alts);
        const here = new Map();
        for (const x of items) {
            let name = L.cleanName(x.label); if (!name || GENERIC.test(name) || name.length > 70) name = x.host ? L.nameFromHost(x.host) : '';
            if (!L.keepFind(name, x.host, s.org, L.hostOf(s.url), bl)) continue;
            if (s.hostsOnly && !x.host) continue;
            const k = L.normKey(name, x.host); if (!here.has(k)) here.set(k, { name, host: x.host, href: x.href });
        }
        const before = new Set((seen[s.id] && seen[s.id].keys) || []);
        /* a page that listed businesses before and now shows none has changed (or did not load fully): keep what is remembered, so its
           whole list is not taken for new the day it comes back */
        if (!here.size && before.size) { report.failed.push({ id: s.id, why: 'no businesses read where ' + before.size + ' were listed before (page changed?)' }); continue; }
        report.pagesOk++; report.found += here.size;
        for (const [k, x] of here) {
            if (before.has(k)) continue; report.newOnPages++;
            const c = cand.get(k) || { ...x, srcs: [] }; c.srcs.push({ id: s.id, org: s.org, url: s.url }); cand.set(k, c);
        }
        if (!DRY) seen[s.id] = { at: day, keys: [...here.keys()].slice(0, 800) };
    }
    /* the haiku pass: proper names, and only independent or regional businesses */
    const list = [...cand.values()];
    const verdict = cleanUp(list);
    for (let i = 0; i < list.length; i++) {
        const c = list[i], v = verdict[i]; if (!v.keep) continue;
        const site = c.host && !L.PLATFORM_SITE.test(c.host) ? 'https://' + c.host.replace(/^www\./, '') : '';
        const where = c.srcs.map(x => x.org).join('; ');
        report.finds.push({ name: v.name, site, type: 'sponsor', link: c.srcs[0].url, note: ('Sponsor page: ' + where).slice(0, 290),
            src: 'Sponsor page: ' + where, why: v.why || 'Listed as a sponsor or partner', date: day, kind: v.kind || '', finder: 'sponsor' });
    }
    report.remember = () => { if (!DRY) L.writeJson(seenF, seen); };   /* called by the run below once the finds are handed over */
    return report;
}

/* [{keep, name, why, kind}] for each candidate; without Claude: the name as read, kept unless the block list says otherwise */
function cleanUp(list) {
    const out = list.map(c => ({ keep: true, name: c.name, why: '' }));
    for (let a = 0; a < list.length; a += 80) {
        const chunk = list.slice(a, a + 80);
        const rows = chunk.map((c, i) => ({ i, read_as: c.name, website: c.host || '', listed_by: c.srcs.map(s => s.org).join('; ') }));
        const prompt = `These names were read off the sponsor, partner and member pages of organisations around Colorado Springs, Colorado (logo alt text or link targets, so some are squashed domain names like "Perkinsmotors").
For each row decide whether it is a business that a local pickleball venue could pitch a local sponsorship to: an independent or regional business, or a locally owned franchise/dealer/agent (for example a local car dealer, law firm, bank or credit union based in Colorado, restaurant group, builder, clinic, brewery).
keep=false for: national or international brands and chains (Pepsi, Toyota, Xfinity, USAA, T-Mobile, Southwest Airlines, Red Bull, O'Reilly, national hotel brands), government, the military, schools, colleges and universities, school districts, nonprofits and foundations, charities, sports leagues, governing bodies and teams, tourism bureaus, media outlets and radio/TV stations, event names, ticketing or software platforms, and anything that is not a business name.
Write "name" as the business's proper name (for example "Perkins Motors", "Orthopedic Centers of Colorado"). "kind" = 1-3 words (car dealer, law firm, bank, restaurant, builder, medical, brewery...). Never include any person's name unless it is part of the business name.
Answer with JSON only: [{"i":0,"keep":true,"name":"...","kind":"..."}, ...] covering every row.
Rows:
${JSON.stringify(rows)}`;
        const ans = L.jsonFrom(L.askClaude(prompt));
        if (!Array.isArray(ans)) continue;   /* no answer: keep what was read (Claire still reviews every one) */
        for (const v of ans) {
            const i = Number(v && v.i); if (!(i >= 0 && i < chunk.length)) continue;
            const nm = String(v.name || '').trim().slice(0, 90);
            out[a + i] = { keep: v.keep !== false && nm.length >= 2, name: nm || chunk[i].name, kind: String(v.kind || '').slice(0, 40), why: '' };
        }
    }
    return out;
}

if (require.main === module) {
    main().then(async rep => {
        const f = path.join(L.STATE, 'finds-sponsor-' + rep.day + '.json');
        if (!DRY) L.writeJson(f, rep.finds);
        let pushed = null;
        if (has('--push') && !DRY && rep.finds.length) pushed = require('./push.cjs').push(rep.finds);
        /* what the pages listed is remembered only once the finds reached the desk: after a failed hand-over (the server not reachable)
           they are new again tomorrow, and the desk skips the ones that did arrive (already waiting) */
        const lost = !!(pushed && pushed.error); if (!lost) rep.remember();
        console.log(JSON.stringify({ finder: 'sponsor', day: rep.day, pages: rep.pages, pagesOk: rep.pagesOk, failed: rep.failed, businessesOnPages: rep.found, newOnPages: rep.newOnPages, suggested: rep.finds.length, pushed, notRemembered: lost || undefined, file: DRY ? null : f }));
    }).catch(e => { console.error('sponsor-watch: ' + (e.stack || e)); process.exit(1); });
}
module.exports = { main };
