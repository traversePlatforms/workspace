#!/usr/bin/env node
/* Peak desk lead finders: a small test on stand-in pages (2026-12-04, code review #2). No real website is read and nothing reaches the
   desk: a web server on 127.0.0.1 plays a sponsor page and a news feed, the finders run from a throwaway copy with their own
   sources.json and state folder, Claude is off (--no-ai), and the hand-over (FINDERS_SG) is a shell line that fails or answers like the desk.
     node tests/finders-test.cjs */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { spawnSync } = require('child_process');
const SRC = process.env.FINDERS_SRC || path.join(__dirname, '..', 'tools', 'finders');   /* FINDERS_SRC: another copy of the finders to test */
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'finders-test-')); const CODE = path.join(T, 'code'), ST = path.join(T, 'state');
fs.mkdirSync(CODE); fs.mkdirSync(ST);
for (const f of ['lib.cjs', 'sponsor-watch.cjs', 'news-read.cjs', 'push.cjs', 'blocklist.json']) fs.copyFileSync(path.join(SRC, f), path.join(CODE, f));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };

const P = { sponsors: true, robots: 'User-agent: *\nDisallow: /private/\n' };
const page = () => '<html><body><h2>Our Sponsors</h2>' + (P.sponsors
    ? '<a href="https://www.perkinsmotors-example.com/"><img src="a.png" alt="Perkins Motors logo"></a><a href="https://bigbrew-example.com/"><img src="b.png" alt="Big Brew Taproom"></a><a href="https://facebook.com/x">Facebook</a>'
    : '<p>Loading...</p>') + '<footer>the end</footer></body></html>';
const feed = () => '<?xml version="1.0"?><rss><channel>' + ['Bakery opens second location in Monument', 'Council meets Tuesday'].map((t, i) =>
    '<item><title>' + t + '</title><link>http://127.0.0.1/story-' + i + '</link><description>A story.</description><pubDate>' + new Date().toUTCString() + '</pubDate></item>').join('') + '</channel></rss>';
const srv = http.createServer((req, res) => {
    if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(P.robots); }
    if (req.url === '/sponsors') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(page()); }
    if (req.url === '/feed') { res.writeHead(200, { 'content-type': 'application/rss+xml' }); return res.end(feed()); }
    res.writeHead(404); res.end('no');
});

/* run one finder (async spawn: the stand-in server is in this process); the last line it prints is its report */
function run(file, args, sg) {
    return new Promise(done => {
        const env = { ...process.env, FINDERS_STATE: ST, FINDERS_NO_AI: '1', TZ: 'America/Denver' }; if (sg) env.FINDERS_SG = sg; else delete env.FINDERS_SG;
        const ch = require('child_process').spawn(process.execPath, [path.join(CODE, file), '--no-ai', ...args], { env }); let o = '', e = '';
        ch.stdout.on('data', d => (o += d)); ch.stderr.on('data', d => (e += d));
        ch.on('close', code => { let j = null; try { j = JSON.parse(o.trim().split('\n').pop()); } catch { } done({ code, j, err: e }); });
    });
}
const seenKeys = () => { try { return (JSON.parse(fs.readFileSync(path.join(ST, 'sponsor-seen.json'), 'utf8')).t || {}).keys || []; } catch { return null; } };
/* a stand-in for the desk's answer: every row queued */
const DESK_OK = `node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(JSON.stringify({ok:true,rows:r.map((x,i)=>({i,ok:true,queued:true}))}))})' --`;
const DESK_DOWN = 'cat > /dev/null; echo "ssh: connect to host failed" >&2; exit 255; :';

(async () => {
    await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
    fs.writeFileSync(path.join(CODE, 'sources.json'), JSON.stringify({
        sponsorPages: [{ id: 't', org: 'Test Festival', url: base + '/sponsors', after: 'Our Sponsors', before: '<footer' }],
        feeds: [{ id: 'f', name: 'Test Gazette', url: base + '/feed', type: 'news' }] }));

    console.log('The sponsor-page watcher');
    let r = await run('sponsor-watch.cjs', ['--push'], DESK_DOWN);
    ok(r.j && r.j.suggested === 2 && r.j.pushed && r.j.pushed.errors === 2 && r.j.notRemembered === true, 'the desk not reachable: both finds counted as errors, and the run says nothing was remembered');
    ok(seenKeys() === null, 'so the page’s list is not remembered');
    r = await run('sponsor-watch.cjs', ['--push'], DESK_OK);
    ok(r.j && r.j.suggested === 2 && r.j.pushed && r.j.pushed.queued === 2 && !r.j.notRemembered, 'the next run finds both again and hands them over');
    ok((seenKeys() || []).length === 2, 'and now the list is remembered');
    r = await run('sponsor-watch.cjs', ['--push'], DESK_OK);
    ok(r.j && r.j.newOnPages === 0 && r.j.suggested === 0 && r.j.pushed === null, 'a third run: nothing new, nothing handed over');
    P.sponsors = false;
    r = await run('sponsor-watch.cjs', ['--push'], DESK_OK);
    ok(r.j && r.j.pagesOk === 0 && r.j.failed.length === 1 && /listed before/.test(r.j.failed[0].why) && (seenKeys() || []).length === 2, 'the page comes back with no businesses: reported as failed, the remembered list kept');
    P.sponsors = true;
    r = await run('sponsor-watch.cjs', ['--push'], DESK_OK);
    ok(r.j && r.j.pagesOk === 1 && r.j.newOnPages === 0 && r.j.suggested === 0, 'the page is back the next day: its old list is not taken for new');
    P.robots = 'User-agent: *\nDisallow: /sponsors\n';
    r = await run('sponsor-watch.cjs', ['--dry'], null);
    ok(r.j && r.j.pagesOk === 0 && r.j.failed.length === 1 && /robots/.test(r.j.failed[0].why), 'a page robots.txt disallows is not read');
    P.robots = 'User-agent: *\nDisallow: /private/\n';

    console.log('The news reader');
    const newsSeen = () => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(ST, 'news-seen.json'), 'utf8'))).length; } catch { return null; } };
    r = await run('news-read.cjs', ['--push'], DESK_OK);
    ok(r.j && r.j.feedsOk === 1 && r.j.itemsRead === 2 && r.j.passedSieve === 1 && r.j.aiFailed === 1 && r.j.suggested === 0, 'two stories read, one passes the sieve; with Claude off it is left for tomorrow');
    ok(newsSeen() === 1, 'only the story that did not pass is remembered');

    /* government and schools are left out; a business on its own .us address is not (4 Dec review) */
    { const L = require(path.join(CODE, 'lib.cjs')), bl = { hosts: [], names: [] };
      ok(L.keepFind('Front Range Bikes', 'frontrangebikes.us', 'Test 5K', 'test5k.org', bl) && L.keepFind('Pikes Peak Plumbing', 'www.pikespeakplumbing.us', 'Test 5K', 'test5k.org', bl), 'a business on a .us website is kept');
      ok(!L.keepFind('Colorado Parks', 'cpw.state.co.us', 'Test 5K', 'test5k.org', bl) && !L.keepFind('Academy Schools', 'asd20.k12.co.us', 'Test 5K', 'test5k.org', bl) && !L.keepFind('Town Office', 'ci.monument.co.us', 'Test 5K', 'test5k.org', bl) && !L.keepFind('Fort Carson MWR', 'carson.army.mil', 'Test 5K', 'test5k.org', bl) && !L.keepFind('Springs Utilities', 'csu.gov', 'Test 5K', 'test5k.org', bl), 'government, schools and the military still are not (state.co.us, k12.co.us, ci.<town>.co.us, .mil, .gov)'); }
    srv.close(); fs.rmSync(T, { recursive: true, force: true });
    console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
