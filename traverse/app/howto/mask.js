/* Real street addresses never show in the how-to pictures (12 Dec 2026): every street name on screen that is not one of seed.mjs's made-up
   ones becomes an invented name, and a house number in front of it an invented number. Runs in the page (shots.mjs injects it before every
   picture) and keeps running on changes, so a re-render cannot bring a real address back. Same name in, same invented name out. */
(() => {
  if (window.__mask) return window.__mask();
  const S0 = ['LN','RD','DR','WAY','PATH','CIR','CT','ST','AVE','PL','LOOP','TRL','BLVD','PKWY','TER','HTS','PT','GRV','CV','XING','HL','RDG'];
  const SUF = S0.concat(S0.map((x) => x[0] + x.slice(1).toLowerCase())).join('|');
  const KEEP = /^(EXAMPLE|SAMPLE|DEMO|TESTCASE|MOCKUP|REHEARSAL|PRETEND|DUMMY|PLACEHOLDER|TRIAL|MAKEBELIEVE|ROLEPLAY|TESTERSON|FICTION|INVENTED|NOTREAL|FAUX)$/i;
  const FAKE = ['SAMPLE RIDGE', 'PRETEND PINE', 'DEMO HOLLOW', 'MOCKUP MEADOW', 'EXAMPLE ASPEN', 'PLACEHOLDER PEAK', 'TESTCASE CREEK', 'REHEARSAL ROCK',
    'DUMMY DIVIDE', 'TRIAL TIMBER', 'ROLEPLAY RANCH', 'MAKEBELIEVE MESA', 'FICTION FIELD', 'INVENTED VISTA', 'NOTREAL KNOLL', 'FAUX FOREST',
    'SAMPLE SPRUCE', 'PRETEND PRAIRIE', 'DEMO DUNES', 'EXAMPLE ELK', 'MOCKUP MAPLE', 'TESTCASE TRAIL', 'DUMMY DEER', 'TRIAL TOPAZ'];
  const map = new Map();
  const h = (s) => { let x = 7; for (const ch of s) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };
  /* from the name itself, so a street keeps its invented name from one picture to the next */
  const fake = (name) => { const k = name.toUpperCase(); if (!map.has(k)) map.set(k, FAKE[h(k) % FAKE.length]); return map.get(k); };
  const caseLike = (src, out) => src === src.toUpperCase() ? out : out.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const RE = new RegExp('(\\b\\d{1,6}\\s+)?\\b((?:[A-Z][A-Za-z\'.]*\\s+){1,3}?)(' + SUF + ')\\b', 'g');
  const fix = (t) => t.replace(RE, (m, num, words, suf) => {
    const w = words.trim(); const first = w.split(/\s+/)[0];
    if (KEEP.test(first) || !/[A-Za-z]{2}/.test(w) || /^(the|a|an|on|in|at|of|and|or|to|by|this|that|any|every|your|our|their)$/i.test(w.split(/\s+/).pop())) return m;
    const nn = num ? String(1000 + (h(w + num) % 8000)) + ' ' : '';
    return nn + caseLike(w, fake(w)) + ' ' + suf;
  });
  const run = () => {
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let x;
    while ((x = tw.nextNode())) { const v = x.nodeValue; if (v && /\d|[A-Z]/.test(v)) { const f = fix(v); if (f !== v) x.nodeValue = f; } }
    for (const i of document.querySelectorAll('input, textarea')) { if (i.value) { const f = fix(i.value); if (f !== i.value) i.value = f; } if (i.placeholder) { const f = fix(i.placeholder); if (f !== i.placeholder) i.placeholder = f; } }
    return 1;
  };
  let busy = false;
  new MutationObserver(() => { if (busy) return; busy = true; try { run(); } finally { busy = false; } }).observe(document.body, { subtree: true, childList: true, characterData: true });
  window.__mask = run; return run();
})()
