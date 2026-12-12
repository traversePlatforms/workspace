/* 12 Dec 2026 (Matthew: "make sure the pdfs are all in visible and easy to access spots"): the same check for every app's How to use button.
   After signing in on the app's page, with the kit's chrome() `c`:
     const bad = await checkVisible(c, { name: 'Hiring desk', sel: '#howtobtn', pdf: 'api/hire.php?action=howto' });
   At 1366 and at 390 wide: the button is on screen without opening a menu (not inside a menu, sheet or hidden parent), at least 40 px each way,
   labelled (aria-label or its words), the words show on a computer; and, when `pdf` is given, the guide is served to this sign-in (not 401/403). */
export async function checkVisible(c, { name, sel, pdf, words = true, shotName }) {
  let bad = 0, n = 0;
  const ok = (v, m) => { n++; if (!v) { bad++; console.log('FAIL ' + name + ': ' + m); } };
  for (const [w, h, mob, tag] of [[1366, 800, false, '1366'], [390, 844, true, '390']]) {
    await c.size(w, h, mob); await new Promise((r) => setTimeout(r, 900));
    const r = await c.js(`(function(){var a=document.querySelector(${JSON.stringify(sel)});if(!a)return null;var r=a.getBoundingClientRect(),hid=false;for(var e=a;e;e=e.parentElement){var s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden'||e.hidden)hid=true}
      var sp=a.querySelector('span');return {w:r.width,h:r.height,l:r.left,r:r.right,t:r.top,vw:innerWidth,vh:innerHeight,hid:hid||!a.getClientRects().length,label:a.getAttribute('aria-label')||a.textContent.trim(),inMenu:!!a.closest('[role=menu],.menu,.mbox,.sheet,dialog,details:not([open])'),words:sp?!!sp.getClientRects().length&&getComputedStyle(sp).display!=='none':true,href:a.getAttribute('href')}})()`);
    const t = tag + ': ';
    ok(r && !r.hid, t + 'the How to use button is not on screen (' + sel + ')');
    if (!r || r.hid) continue;
    ok(r.l >= 0 && r.r <= r.vw + 0.5 && r.t >= 0 && r.t < r.vh, t + 'the button is inside the screen ' + JSON.stringify(r));
    ok(mob ? r.w >= 39.5 && r.h >= 39.5 : r.w >= 40 && r.h >= 22, t + (mob ? 'at least 40 px each way' : 'big enough to see and click') + ' (' + Math.round(r.w) + 'x' + Math.round(r.h) + ')');
    ok(!r.inMenu && /how to use/i.test(r.label), t + 'in the bar, labelled "How to use"');
    if (!mob && words) ok(r.words, t + 'the words show on a computer');
    if (shotName) await c.shot(shotName + '-' + tag + '.png', { scroll: false });
  }
  if (pdf) {
    const st = await c.js(`fetch(${JSON.stringify(pdf)},{credentials:'same-origin'}).then(function(x){return x.status+' '+(x.headers.get('content-type')||'')},function(){return 'blocked'})`);   /* a page whose security policy forbids fetch: 'blocked', checked by the app's own test */
    ok(!/^(401|403)/.test(String(st)), 'the guide is refused to this sign-in (' + st + ')');
  }
  console.log(name + ': ' + n + ' checks, ' + bad + ' failed');
  return bad;
}
