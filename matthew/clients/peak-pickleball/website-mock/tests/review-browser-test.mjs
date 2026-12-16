// Peak website mock: review mode in a real browser (15 Dec 2026).
// Run (from website-mock/): PUPPETEER_CORE=/path/to/node_modules/puppeteer-core node tests/review-browser-test.mjs
// Headless Chrome on php's test server (real gate.php + review-api.php, throwaway private folder and test codes). At 1440 and 390 wide, as
// Cammie: highlight, cross out, new wording, pin, pick a part, colour one part, palette preview + save, page note; as Matthew: reply and
// resolve; Cammie sees the reply and answers; page done -> next page; a mark whose text is gone shows as "couldn't find". Screenshots go
// to tests/2026-12-15-review-*.png (not committed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const PC = process.env.PUPPETEER_CORE; if (!PC) { console.log('Set PUPPETEER_CORE to a puppeteer-core folder.'); process.exit(2); }
const puppeteer = createRequire(import.meta.url)(PC);
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pmrb-'));
const P = path.join(tmp, 'private'); fs.mkdirSync(path.join(P, 'data'), { recursive: true });
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const MCODE = crypto.randomBytes(9).toString('hex'), CCODE = crypto.randomBytes(9).toString('hex');
fs.writeFileSync(path.join(P, 'config.php'), `<?php return ['code_hash' => '${sha('pm|' + MCODE)}', 'review' => ['cammie' => '${sha('pmr|' + CCODE)}']];`);
fs.symlinkSync(dir, path.join(P, 'site'));
fs.symlinkSync(path.join(dir, 'server', 'review-api.php'), path.join(P, 'review-api.php'));
const router = path.join(tmp, 'router.php');
fs.writeFileSync(router, `<?php $_SERVER['SCRIPT_NAME'] = '/peak-site-mock-3384b5/index.php'; require ${JSON.stringify(path.join(dir, 'server', 'gate.php'))};`);
const PORT = 19000 + Math.floor(Math.random() * 1000);
const srv = spawn('php', ['-S', '127.0.0.1:' + PORT, router], { env: { ...process.env, PM_PRIVATE: P, OWNER_SIGNIN: path.join(tmp, 'none.php') }, stdio: 'ignore' });
const ORIGIN = `http://127.0.0.1:${PORT}`; const B = ORIGIN + '/peak-site-mock-3384b5/';

let bad = 0, good = 0;
const ok = (c, m) => { if (c) good++; else { bad++; console.log('FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function signIn(code) {
  const r = await fetch(B, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ code }) });
  return r.headers.getSetCookie().map((s) => s.match(/^pm_s=([^;]*)/)).find(Boolean)[1];
}
const shot = (p, name) => p.screenshot({ path: path.join(dir, 'tests', `2026-12-15-review-${name}.png`) });
const S = (sel) => `#pmr-host >>> ${sel}`; // puppeteer's shadow-piercing selector
async function tool(p, t) { const b = await p.waitForSelector(S(`button[data-t="${t}"]`)); await b.click(); }
async function select(p, css, from, to) {
  await p.evaluate((css, from, to) => {
    const el = document.querySelector(css); el.scrollIntoView({ block: 'center' });
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, start = null, end = null, pos = 0;
    const full = el.textContent; const a = full.indexOf(from); const b = full.indexOf(to, a) + to.length;
    while ((n = w.nextNode())) {
      if (!start && pos + n.length > a) start = [n, a - pos];
      if (!end && pos + n.length >= b) { end = [n, b - pos]; break; }
      pos += n.length;
    }
    const r = document.createRange(); r.setStart(...start); r.setEnd(...end);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }, css, from, to);
  await sleep(150);
}
async function sheetSave(p, note) {
  if (note != null) { const t = await p.waitForSelector(S('.sheet #pmr-note')); await t.type(note); }
  const b = await p.waitForSelector(S('.sheet .btn.pri')); await b.click();
  await p.waitForFunction(() => document.querySelector('#pmr-host').shadowRoot.querySelector('.sheet').hidden, { timeout: 5000 });
  await sleep(250);
}
const count = (p, css) => p.evaluate((c) => document.querySelectorAll(c).length, css);

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--force-prefers-reduced-motion'] });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(B); break; } catch (e) { await sleep(100); } }
  const cCk = await signIn(CCODE); const mCk = await signIn(MCODE);

  for (const [W, Hh, tag, mobile] of [[1440, 900, 'desktop', false], [390, 844, 'phone', true]]) {
    // fresh store per width
    fs.rmSync(path.join(P, 'data', 'review.json'), { force: true });
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage(); const errs = [];
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('dialog', (d) => d.accept());
    await p.setViewport({ width: W, height: Hh, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    await p.setCookie({ name: 'pm_s', value: cCk, url: B });
    await p.goto(B + 'index.html', { waitUntil: 'networkidle0' });
    await p.waitForSelector(S('.bar'));
    ok(await p.$(S('button[data-t="hide"]')) === null, tag + ': Cammie has no Hide button');

    // 1 highlight (selection first, then the tool)
    await select(p, 'section.hero h1', 'Indoor pickleball', 'Springs');
    await tool(p, 'highlight');
    const pink = await p.waitForSelector(S('.sheet .chip[data-v="pink"]')); await pink.click();
    await sheetSave(p, 'Make the headline say Peak');
    ok(await count(p, 'mark.pmr-hl.pmr-c-pink') >= 1 && await count(p, 'span.pmr-badge') === 1, tag + ': highlight drawn');

    // 2 cross out (tool first, then select)
    await tool(p, 'strike');
    await select(p, 'section.hero p.lead', 'New to the game?', 'free,');
    await p.evaluate(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
    await p.waitForSelector(S('.sheet:not([hidden])'));
    await sheetSave(p, '');
    ok(await count(p, 'mark.pmr-st') >= 1, tag + ': cross out drawn');

    // 3 new wording
    await select(p, '.path-cyan p', 'Open Play, leagues', 'ladders');
    await tool(p, 'replace');
    const rep = await p.waitForSelector(S('.sheet #pmr-rep')); await rep.click({ clickCount: 3 }); await rep.type('Open Play and leagues');
    await sheetSave(p, '');
    ok(await p.evaluate(() => document.querySelector('ins.pmr-ins')?.textContent) === 'Open Play and leagues', tag + ': new wording shows beside the old');

    // 4 pin
    await tool(p, 'pin');
    await p.evaluate(() => { const i = [...document.querySelectorAll('.feat-event img')].find((x) => x.offsetParent); i.setAttribute('data-test', 'pin'); i.scrollIntoView({ block: 'center' }); }); await sleep(200);
    const box = await (await p.$('img[data-test="pin"]')).boundingBox();
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3); await p.waitForSelector(S('.sheet:not([hidden])'));
    await sheetSave(p, 'Use a photo from the Christmas Cup');
    ok(await count(p, '#pmr-layer .pmr-pin') === 1, tag + ': pin drawn');
    ok(p.url().endsWith('index.html'), tag + ': pin click did not follow a link');

    // 5 pick a part: remove
    await tool(p, 'element');
    await p.evaluate(() => document.querySelector('.path-line h3').scrollIntoView({ block: 'center' })); await sleep(200);
    const h3 = await (await p.$('.path-line h3')).boundingBox();
    await p.mouse.click(h3.x + 10, h3.y + 5); await p.waitForSelector(S('.sheet:not([hidden])'));
    const bigger = await p.waitForSelector(S('.sheet .row .btn:not(.pri)')); await bigger.click(); // the bigger part: the whole card
    const rm = await p.waitForSelector(S('.sheet .chip[data-v="remove"]')); await rm.click();
    await sheetSave(p, 'We do not need a third card');
    ok(await count(p, '#pmr-layer .pmr-box') === 1, tag + ': element request drawn');
    const st = await p.evaluate(() => fetch('?review-api=1').then((r) => r.json()));
    ok(st.marks.find((m) => m.type === 'element')?.snippet.startsWith('a: '), tag + ': "bigger part" picked the card link');

    // 6 page note
    await tool(p, 'note'); await sheetSave(p, 'Overall: lots of text above the fold.');

    // 7 colours: palette preview + save
    await tool(p, 'palette');
    await p.waitForSelector(S('.drawer:not([hidden])'));
    const hex = await p.waitForSelector(S('.drawer input[aria-label="Accent hex code"]'));
    await hex.click({ clickCount: 3 }); await hex.type('#FF6A00');
    const sw = await p.waitForSelector(S('.drawer button[role="switch"]')); await sw.click(); await sleep(200);
    ok(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cyan').trim().toUpperCase()) === '#FF6A00', tag + ': palette preview swaps --cyan');
    if (!mobile) await shot(p, tag + '-palette');
    const pn = await p.waitForSelector(S('.drawer #pmr-pname')); await pn.type('Orange accent test');
    const sv = await p.waitForSelector(S('.drawer .btn.pri')); await sv.click(); await sleep(500);
    ok((await p.evaluate(() => fetch('?review-api=1').then((r) => r.json()))).marks.some((m) => m.type === 'palette' && m.scope === 'site' && m.colors[0].hex === '#FF6A00' && m.colors[0].was === '#23C5E2'), tag + ': palette saved with before/after');
    await (await p.waitForSelector(S('.drawer button[role="switch"]'))).click(); await sleep(100);
    ok(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cyan').trim().toUpperCase()) === '#23C5E2', tag + ': preview off restores the colours');
    if (mobile) await shot(p, tag + '-palette');

    // 8 colour one part
    const pick = await p.waitForSelector(S('.drawer .dbody .row .btn.pri:not([disabled])'));
    const pickTxt = await pick.evaluate((b) => b.textContent);
    if (pickTxt !== 'Pick a part of the page') { const all = await p.$$(S('.drawer .dbody .btn.pri')); for (const b of all) if (await b.evaluate((x) => x.textContent) === 'Pick a part of the page') { await b.click(); break; } } else await pick.click();
    await sleep(200);
    await p.evaluate(() => document.querySelector('section.hero .btn-navy').scrollIntoView({ block: 'center' })); await sleep(200);
    const nb = await (await p.$('section.hero .btn-navy')).boundingBox();
    await p.mouse.click(nb.x + nb.width / 2, nb.y + nb.height / 2); await p.waitForSelector(S('.sheet:not([hidden])'));
    const hx2 = await p.waitForSelector(S('.sheet input[aria-label="Hex code"]')); await hx2.click({ clickCount: 3 }); await hx2.type('#2E7D32');
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('section.hero .btn-navy')).backgroundColor) === 'rgb(46, 125, 50)', tag + ': element colour previews live');
    await shot(p, tag + '-colour-part');
    const sv2 = await p.waitForSelector(S('.sheet .btn.pri')); await sv2.click(); await sleep(500);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('section.hero .btn-navy')).backgroundColor) !== 'rgb(46, 125, 50)', tag + ': preview ends after saving');
    ok(await count(p, '#pmr-layer .pmr-box') === 2, tag + ': colour request drawn');

    // 9 Matthew replies and resolves (his own browser), Cammie sees it and answers
    const ctxM = await browser.createBrowserContext(); const pm = await ctxM.newPage();
    pm.on('pageerror', (e) => errs.push('M: ' + e)); pm.on('dialog', (d) => d.accept());
    await pm.setViewport({ width: W, height: Hh, isMobile: mobile, hasTouch: mobile });
    await pm.setCookie({ name: 'pm_s', value: mCk, url: B });
    await pm.goto(B + 'index.html', { waitUntil: 'networkidle0' });
    ok(await pm.$('#pmr-host') === null, tag + ': Matthew sees the clean page by default');
    await pm.goto(B + 'index.html?review=1', { waitUntil: 'networkidle0' }); await pm.waitForSelector(S('.bar'));
    ok(pm.url() === B + 'index.html' && await pm.$(S('button[data-t="hide"]')) !== null, tag + ': ?review=1 turns it on for Matthew');
    await tool(pm, 'panel'); await pm.waitForSelector(S('.drawer .item'));
    const first = await pm.$(S('.drawer .item[aria-label="Mark 1"] .acts .btn'));
    const btns = await pm.$$(S('.drawer .item[aria-label="Mark 1"] .acts button'));
    for (const b of btns) if ((await b.evaluate((x) => x.textContent)).startsWith('Reply')) { await b.click(); break; }
    const ta = await pm.waitForSelector(S('.drawer .item[aria-label="Mark 1"] textarea')); await ta.type('Changed it to "Peak Pickleball, Colorado Springs". Better?');
    await (await pm.waitForSelector(S('.drawer .item[aria-label="Mark 1"] .replies .btn.pri'))).click(); await sleep(500);
    const sel = await pm.waitForSelector(S('.drawer .item[aria-label="Mark 2"] select')); await sel.select('done'); await sleep(500);
    ok((await pm.evaluate(() => fetch('?review-api=1').then((r) => r.json()))).marks.find((m) => m.n === 2).status === 'done', tag + ': Matthew resolves mark 2');
    await pm.evaluate(() => { const s = document.querySelector('#pmr-host').shadowRoot.querySelector('.drawer select'); s.value = 'all'; s.dispatchEvent(new Event('change')); });
    await sleep(200); await shot(pm, tag + '-matthew-panel');
    void first;
    // hide review -> clean page with the small Review button
    await pm.evaluate(() => document.querySelector('#pmr-host').shadowRoot.querySelector('.drawer .top .btn:last-child').click());
    await tool(pm, 'hide'); await pm.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}); await sleep(300);
    ok(await pm.$(S('a[aria-label="Turn review mode on"]')) !== null && await pm.$(S('.bar')) === null, tag + ': Hide review leaves only the Review button');
    await ctxM.close();

    await p.reload({ waitUntil: 'networkidle0' }); await p.waitForSelector(S('.bar')); await sleep(300);
    ok(await count(p, 'mark.pmr-st.pmr-closed') >= 1, tag + ': resolved mark shows faded');
    const badge = await p.$('span.pmr-badge'); await badge.evaluate((b) => b.scrollIntoView({ block: 'center' })); await badge.click();
    await p.waitForSelector(S('.drawer:not([hidden]) .item.on'));
    ok(await p.evaluate(() => document.querySelector('#pmr-host').shadowRoot.querySelector('.item.on .reply p').textContent.includes('Better?')), tag + ': Cammie sees the reply (opened by clicking the mark)');
    const ta2 = await p.waitForSelector(S('.drawer .item.on textarea')); await ta2.type('Yes, much better.');
    await (await p.waitForSelector(S('.drawer .item.on .replies .btn.pri'))).click(); await sleep(500);
    ok(await p.evaluate(() => document.querySelector('#pmr-host').shadowRoot.querySelectorAll('.item.on .reply').length) === 2, tag + ': Cammie answers');
    await shot(p, tag + '-panel');

    // 10 a mark whose text has gone, and one with odd whitespace
    await p.evaluate((tok) => Promise.all([
      fetch('?review-api=1', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Review-Token': tok }, body: JSON.stringify({ op: 'create', page: 'index.html', mark: { type: 'highlight', quote: { exact: 'This sentence was taken off the page' } } }) }),
      fetch('?review-api=1', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Review-Token': tok }, body: JSON.stringify({ op: 'create', page: 'index.html', mark: { type: 'highlight', color: 'blue', quote: { exact: '19   recreational\n courts', prefix: '', suffix: '' } } }) }),
    ]), await p.evaluate(() => document.querySelector('script[data-token]').dataset.token));
    await p.reload({ waitUntil: 'networkidle0' }); await p.waitForSelector(S('.bar')); await sleep(300);
    ok(await count(p, 'mark.pmr-c-blue') === 1, tag + ': whitespace differences still anchor');
    await tool(p, 'panel'); await sleep(200);
    ok(await p.evaluate(() => [...document.querySelector('#pmr-host').shadowRoot.querySelectorAll('.warn')].some((w) => w.textContent.includes("Couldn't find this text"))), tag + ': lost text listed as "couldn\'t find"');
    await p.evaluate(() => document.querySelector('#pmr-host').shadowRoot.querySelector('.drawer .top .btn:last-child').click());

    // full-page look at the marks
    await p.evaluate(() => window.scrollTo(0, 0)); await sleep(200);
    await shot(p, tag + '-marks');

    // 11 page done -> next page
    await tool(p, 'done'); await sleep(500);
    ok(await p.evaluate(() => document.querySelector('#pmr-host').shadowRoot.querySelector('[data-t="done"]').getAttribute('aria-pressed')) === 'true', tag + ': page marked done');
    const nxt = await p.waitForSelector(S('.toast .btn')); await shot(p, tag + '-done');
    await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), nxt.click()]);
    ok(p.url() === B + 'free-class.html', tag + ': Next page goes to Free class');
    await p.waitForSelector(S('.bar')); await tool(p, 'panel');
    const pagesTab = await p.waitForSelector(S('.drawer .tabs button:nth-child(3)')); await pagesTab.click(); await sleep(200);
    ok(await p.evaluate(() => document.querySelector('#pmr-host').shadowRoot.querySelector('.pages a .tick.y')?.textContent) === 'Cammie: done', tag + ': Pages list shows Home done');
    await shot(p, tag + '-pages');

    // no sideways overflow from the tools
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + ': no sideways overflow');
    ok(!errs.length, tag + ': no console errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }
} catch (e) { bad++; console.log('FAIL (threw)', e); }
finally { await browser.close(); srv.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} failed, ${good} passed` : `review browser: all ${good} checks pass`);
process.exit(bad ? 1 : 0);
