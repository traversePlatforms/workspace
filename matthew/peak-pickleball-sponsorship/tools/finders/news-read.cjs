#!/usr/bin/env node
/* Peak desk: the news reader (2026-12-04, Brandon via Matthew: reach local businesses that already market locally).
   Once a day: reads the public RSS feeds in sources.json (headline, summary, link only; article pages are never opened, so nothing behind a
   paywall or a meter is read: Matthew, no paid e-editions). Items not read before pass a keyword sieve (openings, expansions, awards,
   sponsorships, anniversaries, events, new owners...); only those go to one short Claude pass (haiku, the claude CLI on this machine, no key
   here) that names the LOCAL businesses in each story and says why in a few words. Chains, government, schools and nonprofits are left out,
   and so is every person: business names only. The finds go to <state>/finds-news-<day>.json and, with --push, to the desk's review
   queue (push.cjs), where Claire keeps or rejects each one.
     node news-read.cjs [--push] [--no-ai] [--dry] [--days N]   (--days: how far back a first run reads, default 14) */
'use strict';
const path = require('path');
const L = require('./lib.cjs');

const argv = process.argv.slice(2), has = f => argv.includes(f), val = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const DRY = has('--dry'); const DAYS = Number(val('--days') || 14);
if (has('--no-ai')) process.env.FINDERS_NO_AI = '1';

const SIEVE = /\b(open(s|ed|ing)?|grand opening|reopen\w*|ribbon[- ]cutting|new location|second location|expan\w+|relocat\w+|moving to|award\w*|honou?r\w*|named (best|top)|best of|sponsor\w*|anniversary|celebrat\w+|launch\w*|debut\w*|acquir\w+|buys|bought|new owner\w*|small business\w*|local business\w*|family[- ]owned|locally owned|restaurant|brewery|brewing|distillery|coffee|bakery|cafe|shop|store|boutique|dealership|gym|fitness|clinic|salon|hotel|winery|taproom|market|franchise|hiring|jobs|groundbreaking|break(s)? ground|ribbon|donat\w+|fundrais\w+|festival|5k|tournament|pickleball)\b/i;
const NOT_NEWS = /\b(obituar\w*|homicide|murder|shooting|stabbing|arrest\w*|sentenced|charged with|crash|fatal|killed|missing|amber alert|police|sheriff|wildfire evacuat)\b/i;

function items(xml) {
    const out = []; const re = /<(item|entry)\b[\s\S]*?<\/\1>/gi; let m;
    while ((m = re.exec(xml))) {
        const x = m[0]; const tag = t => { const r = x.match(new RegExp('<' + t + '\\b[^>]*>([\\s\\S]*?)</' + t + '>', 'i')); return r ? L.stripTags(L.decode(r[1])) : ''; };
        let link = tag('link'); if (!link) { const h = x.match(/<link\b[^>]*href=["']([^"']+)["']/i); link = h ? L.decode(h[1]) : ''; }
        const when = Date.parse(tag('pubDate') || tag('published') || tag('updated') || tag('dc:date')) || 0;
        const cats = [...x.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)].map(c => L.stripTags(L.decode(c[1]))).join(', ');
        out.push({ title: tag('title').slice(0, 300), link: link.trim(), sum: (tag('description') || tag('summary')).slice(0, 700), when, cats: cats.slice(0, 200) });
    }
    return out;
}

async function main() {
    const conf = L.readJson(path.join(L.HERE, 'sources.json'), null); if (!conf) throw new Error('sources.json missing');
    const day = L.today(); const seenF = path.join(L.STATE, 'news-seen.json'); const seen = L.readJson(seenF, {});
    const rep = { day, feeds: 0, feedsOk: 0, failed: [], items: 0, newItems: 0, passed: 0, finds: [] };
    const fresh = []; const since = Date.now() - DAYS * 86400000;
    for (const f of conf.feeds) {
        rep.feeds++;
        const r = await L.politeGet(f.url, { accept: 'application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.5' });
        if (!r.ok) { rep.failed.push({ id: f.id, why: r.why }); continue; }
        const its = items(r.text); rep.feedsOk++; rep.items += its.length;
        for (const it of its) {
            if (!it.link || seen[it.link]) continue; if (it.when && it.when < since) continue;
            rep.newItems++;
            const text = it.title + ' ' + it.sum + ' ' + it.cats;
            if (!SIEVE.test(text) || NOT_NEWS.test(it.title)) { if (!DRY) seen[it.link] = day; continue; }   /* a passed item is marked once Claude has read it */
            fresh.push({ ...it, feed: f });
        }
    }
    /* one link once, even when two feeds carry it */
    const uniq = [...new Map(fresh.map(x => [x.link, x])).values()]; rep.passed = uniq.length;
    for (let a = 0; a < uniq.length; a += 40) {
        const chunk = uniq.slice(a, a + 40);
        const rows = chunk.map((x, i) => ({ i, outlet: x.feed.name, headline: x.title, summary: x.sum.slice(0, 500) }));
        const prompt = `These are new headlines and summaries from local news outlets around Colorado Springs, Colorado (El Paso, Teller and Pueblo counties, Monument, Castle Rock).
Pick out the LOCAL businesses named in each story that are opening, expanding, moving, celebrating, winning an award, sponsoring or hosting something, or otherwise in business news: independent or regional businesses, or a franchise location opened by a local owner (a national chain coming to town as a corporate store is left out). When a story is about a new place from the owner of an existing local business ("new venue by the Samich Shack owner"), name the existing business. A local pickleball venue will look at them as possible sponsors.
Leave out: national or international chains and brands, government bodies, the military, schools and colleges, nonprofits and charities, sports teams and leagues, media outlets, and any business only mentioned in passing (crime scenes, lawsuits, closures, layoffs, bankruptcies). Never name a person: business names only.
For each business: {"i": row number, "name": the business's name as written, "why": at most 8 plain words (for example "opening a second location in Monument"), "town": the town if the story says}.
Answer with JSON only, a list (empty if none): [{"i":0,"name":"...","why":"...","town":"..."}]
Rows:
${JSON.stringify(rows)}`;
        const ans = L.jsonFrom(L.askClaude(prompt));
        if (!Array.isArray(ans)) { rep.aiFailed = (rep.aiFailed || 0) + chunk.length; continue; }   /* tried again tomorrow */
        if (!DRY) for (const x of chunk) seen[x.link] = day;
        for (const v of ans) {
            const i = Number(v && v.i); if (!(i >= 0 && i < chunk.length)) continue;
            const x = chunk[i]; const name = String(v.name || '').trim().slice(0, 90); if (name.length < 2) continue;
            const why = String(v.why || '').trim().slice(0, 80) + (v.town ? ' (' + String(v.town).slice(0, 30) + ')' : '');
            rep.finds.push({ name, site: '', type: x.feed.type, link: x.link, note: (x.feed.name + ': ' + x.title).slice(0, 290),
                src: 'News: ' + x.feed.name + ', "' + x.title.slice(0, 160) + '"', why: why || 'In local business news', date: day, finder: 'news' });
        }
    }
    /* keep the memory small: links read in the last 60 days */
    rep.remember = () => { if (!DRY) { const cut = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10); for (const k of Object.keys(seen)) if (seen[k] < cut) delete seen[k]; L.writeJson(seenF, seen); } };   /* called by the run below once the finds are handed over */
    return rep;
}

if (require.main === module) {
    main().then(rep => {
        const f = path.join(L.STATE, 'finds-news-' + rep.day + '.json');
        if (!DRY) L.writeJson(f, rep.finds);
        let pushed = null;
        if (has('--push') && !DRY && rep.finds.length) pushed = require('./push.cjs').push(rep.finds);
        /* the links read are remembered only once the finds reached the desk: after a failed hand-over the stories are read again
           tomorrow, and the desk skips the finds that did arrive (already waiting) */
        const lost = !!(pushed && pushed.error); if (!lost) rep.remember();
        console.log(JSON.stringify({ finder: 'news', day: rep.day, feeds: rep.feeds, feedsOk: rep.feedsOk, failed: rep.failed, itemsRead: rep.items, newItems: rep.newItems, passedSieve: rep.passed, aiFailed: rep.aiFailed || 0, suggested: rep.finds.length, pushed, notRemembered: lost || undefined, file: DRY ? null : f }));
    }).catch(e => { console.error('news-read: ' + (e.stack || e)); process.exit(1); });
}
module.exports = { main, items };
