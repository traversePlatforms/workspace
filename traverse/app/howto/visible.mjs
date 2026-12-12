/* 12 Dec 2026 (Matthew: "make sure the pdfs are all in visible and easy to access spots"): the How to use button is in the top bar, without
   opening a menu, on a computer (1366) and a phone (390), for every sign-in, and it opens the right guide.
     node traverse/app/howto/shots.mjs six|ty --visible */
export default async function ({ signIn, js, shot, sleep, KIND, API }) {
  let bad = 0, n = 0;
  const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
  const WHO = KIND === 'six' ? [['Matthew Sharpe', 'office'], ['Alex Rivera', 'field'], ['Jordan Office', 'office'], ['Sam Owner', 'office']] : [['Matthew Sharpe', 'field'], ['Alex Rivera', 'field'], ['Jordan Office', 'field'], ['Sam Owner', 'field']];
  const probe = `(()=>{const a=document.querySelector('a.howtobar');if(!a)return null;const r=a.getBoundingClientRect();const cs=getComputedStyle(a);let hid=false;for(let e=a;e;e=e.parentElement){const s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden'||e.hidden)hid=true}
    return {href:a.getAttribute('href'),w:r.width,h:r.height,x:r.x,y:r.y,vw:innerWidth,vh:innerHeight,hid,label:a.getAttribute('aria-label'),inMenu:!!a.closest('[role=menu],.menu,.sheet,dialog')}})()`;
  for (const [name, kind] of WHO) for (const [w, h, mob, tag] of [[1366, 800, false, 'desk'], [390, 844, true, 'phone']]) {
    await signIn(name, w, h, mob); await sleep(1500);
    const r = await js(probe), t = `${name} ${tag}: `;
    ok(r && !r.hid, t + 'the How to use button is not on screen');
    if (!r) continue;
    ok(r.x >= 0 && r.x + r.w <= r.vw && r.y >= 0 && r.y < r.vh, t + 'the button is inside the screen');
    ok(r.h >= 40 && r.w >= 40, t + 'at least 40 px (' + Math.round(r.w) + 'x' + Math.round(r.h) + ')');
    ok(!r.inMenu && r.label, t + 'in the bar, with a label');
    if (!mob) ok(await js(`document.querySelector('a.howtobar span').getClientRects().length>0`), t + 'the words show on a computer');
    ok(r.href.indexOf('action=howto&k=' + kind) > 0, t + 'opens the ' + kind + ' guide (' + r.href + ')');
    const st = await js(`fetch(document.querySelector('a.howtobar').href,{credentials:'same-origin'}).then(x=>x.status+' '+x.headers.get('content-type'))`, true);
    ok(/^200 application\/pdf/.test(String(st)), t + 'the guide comes back as a PDF (' + st + ')');
    if (name === 'Alex Rivera' || name === 'Jordan Office') await shot(`vis-${tag}-${name.split(' ')[0].toLowerCase()}.png`, { scroll: false });
  }
  console.log(n + ' checks, ' + bad + ' failed');
  return bad;
}
