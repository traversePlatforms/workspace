// The solar contract-exit edition (`solarexit`, 2026-11-30): a white-label proof of concept. Matthew, 30 Nov 2026, with Brandon:
// "build out a proof of concept with all the info we have now". Houses that ALREADY have solar (the reverse of TraverseSolar), shown
// under a neutral demo brand ("Example Solar Exit Co"); the real client's name and logo go in only when they sign.
//
// Everything that makes it different lives here and is applied by build-editions.cjs to this edition ONLY, as counted swaps on the
// built copy, so traverse/app (Sixfold's install and the source of every edition) is unchanged and the other five editions build
// byte for byte as before.
//
//   doors     only doors with a solar permit (permit key s), in every permit town; empty neighbourhoods dropped; index counts redone
//   card      Solar permit month and "about N years ago", the installer company named on that permit (si, company names only,
//             permits/installer-name.mjs), panels removed (so), the existing laser-scan estimate (kW, sun-facing roof) where measured,
//             the power company; the base card's owner and parcel facts as they are
//   filters   install year (bands), installer, power company; town = the town picker, as everywhere; orders Newest / Oldest install
//   facts only: no county value (val stripped), no Census block figures (income, home value), no power-company prices or bills
//             (solar-utilities.json left out), nothing about leases, loans, contracts, credit or money. No people-search ("Look up
//             number" opens TruePeopleSearch / FastPeopleSearch: taken out), no Google imagery (the Google satellite links taken out).
'use strict';
const fs = require('fs');
const path = require('path');
/* the call list (2026-12-11, Matthew: the call center works the scored solar homes inside the app, every call logged on the house): its
   page code, styles and API live in ./solarexit/ as plain files (lintable), put in below on this edition's build only */
const CALLS_DIR = path.join(__dirname, 'solarexit');
const CALLS_JS = fs.readFileSync(path.join(CALLS_DIR, 'calls-page.js'), 'utf8');
const CALLS_CSS = fs.readFileSync(path.join(CALLS_DIR, 'calls.css'), 'utf8');
const CALLS_PHP = (() => { const t = fs.readFileSync(path.join(CALLS_DIR, 'calls-api.php'), 'utf8'); const a = t.indexOf('/* SOLAREXIT-CALLS-BEGIN'); if (a < 0) throw new Error('calls-api.php: no BEGIN mark'); return t.slice(a); })();

/* the towns whose permit source records solar (permit-index.json kinds), filled in by build-editions from the data */
const BANDS = [['2016-2019', '2016 to 2019', 2016, 2019], ['2020-2021', '2020 to 2021', 2020, 2021], ['2022-2023', '2022 to 2023', 2022, 2023], ['2024-', '2024 on', 2024, 9999]];

/* ------------------------------------------------------------------ the page */
const SX_JS = `
  /* ---- solar contract-exit edition (solarexit, 2026-11-30; editions/solarexit.cjs, applied only to this edition) ---- */
  var SX_BANDS = ${JSON.stringify(BANDS)};
  function sxYr(d) { var s = d && d.permit && d.permit.s; return s ? +String(s).slice(0, 4) : 0; }
  function sxBandOk(d, k) { var b = SX_BANDS.filter(function (x) { return x[0] === k; })[0], y = sxYr(d); return !b || (y >= b[2] && y <= b[3]); }
  function sxInst(d) { return (d && d.permit && d.permit.si) || ''; }
  function sxPow(d) { return (d && d.solar && d.solar.u) || ''; }
  function sxAgo(ym) {
    var n = new Date(), m = (n.getFullYear() - +String(ym).slice(0, 4)) * 12 + (n.getMonth() + 1 - +String(ym).slice(5, 7));
    if (m < 12) return m <= 1 ? 'about a month ago' : 'about ' + m + ' months ago';
    var y = Math.round(m / 12); return 'about ' + y + (y === 1 ? ' year ago' : ' years ago');
  }
  /* the card: what the permit says, then the laser-scan estimate and the power company. Facts from public records, nothing guessed */
  function sxBlock(d) {
    var p = d.permit || {}, s = d.solar || {}, P = S.areaPerm, b = q('div', 'hailx solarx sxcard'); b.appendChild(ico('sun', 2.2));
    var t = q('span');
    t.appendChild(q('small', null, 'Solar on record' + (P && P.src ? ' · ' + P.src : '')));
    var l1 = q('span', 'hl'); l1.appendChild(q('b', null, 'Solar permit: ' + monthName(p.s))); l1.appendChild(document.createTextNode(' · ' + sxAgo(p.s))); t.appendChild(l1);
    if (p.si) { var l2 = q('span', 'hl fkeep'); l2.appendChild(document.createTextNode('Installer on the permit: ')); l2.appendChild(q('b', null, p.si)); t.appendChild(l2); }
    if (p.so) { var l3 = q('span', 'hl fkeep'); l3.appendChild(q('b', null, 'Panels removed')); l3.appendChild(document.createTextNode(': a later permit, ' + monthName(p.so))); t.appendChild(l3); }
    if (s.u) { var l4 = q('span', 'hl fkeep'); l4.appendChild(document.createTextNode('Power company: ')); l4.appendChild(q('b', null, s.u)); t.appendChild(l4); }
    var a = s.a || {}, sunny = (a.S || 0) + (a.SE || 0) + (a.SW || 0), side = (a.E || 0) + (a.W || 0);
    if (s.kw) t.appendChild(q('span', 'hl', 'Laser-scan estimate: about ' + s.kw.toLocaleString(LOCALE) + ' kW of panels fit this roof' + (s.pn ? ' (' + s.pn + ' panels)' : '')));
    if (s.a) t.appendChild(q('span', 'hl', (sunny + side).toLocaleString(LOCALE) + ' sq ft of roof faces the sun (' + sunny.toLocaleString(LOCALE) + ' south, ' + side.toLocaleString(LOCALE) + ' east or west)' + (s.yr ? ', scan ' + s.yr : '')));
    if (s.kw || s.a) t.appendChild(q('small', 'sub', 'An estimate of what fits the roof, from the laser scan; not the size of the system on it, which the permit record here does not give.'));
    if (P && P.through) t.appendChild(q('small', 'sub', 'Permits ' + String(P.since || '').slice(0, 4) + ' to ' + monthName(String(P.through).slice(0, 7)) + '. Whether the panels are owned, leased or financed is not on the permit.'));
    b.appendChild(t);
    return b;
  }
  /* Sort & filter: install year, installer, power company (one choice each); the list's own town picker is the town */
  FILT.push(
    ['sxy', 'sun', 'Install year', function () { return true; }, function (d) { return sxBandOk(d, S.filt.sxy); }, 'a solar permit in those years'],
    ['sxi', 'users', 'Installer', function () { return true; }, function (d) { return sxInst(d) === S.filt.sxi; }, 'that installer'],
    ['sxu', 'home', 'Power company', function () { return true; }, function (d) { return sxPow(d) === S.filt.sxu; }, 'that power company']);
  ORDER.unshift(['sxnew', 'Newest install first', 'sun'], ['sxold', 'Oldest install first', 'sun']);
  function sxSort(list, old) { list.sort(function (a, b) { var x = (a.permit && a.permit.s) || '', y = (b.permit && b.permit.s) || ''; return old ? (x < y ? -1 : x > y ? 1 : 0) : (x < y ? 1 : x > y ? -1 : 0); }); }
  function sxCounts(list, f) { var n = {}; list.forEach(function (d) { var k = f(d); if (k) n[k] = (n[k] || 0) + 1; }); return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || (a < b ? -1 : 1); }).map(function (k) { return [k, n[k]]; }); }
  function sxPanel(box) {
    var list = (S.doors || []).filter(function (d) { return toKnock(d); }), redo = function () { filtSave(); S.openDoor = null; renderDoors(); };
    var others = function (skip) { return list.filter(function (d) { return filtOn().every(function (x) { return x[0] === skip || x[4](d); }); }); };
    box.appendChild(q('h3', 'fph', 'Install year'));
    var yc = q('div', 'chips matchb sxyr'), yl = others('sxy');
    [['', 'Any year']].concat(SX_BANDS).forEach(function (bd) {
      var on = (S.filt.sxy || '') === bd[0], n = bd[0] ? yl.filter(function (d) { return sxBandOk(d, bd[0]); }).length : yl.length;
      var b = q('button', null); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('data-sxy', bd[0] || 'any');
      b.appendChild(document.createTextNode(bd[1] + ' · ' + n.toLocaleString(LOCALE)));
      b.addEventListener('click', function () { if (bd[0]) S.filt.sxy = bd[0]; else delete S.filt.sxy; redo(); });
      yc.appendChild(b);
    });
    box.appendChild(yc);
    var pick = function (key, label, f, none) {
      var w = q('label', 'sxpick'); w.appendChild(q('h3', 'fph', label));
      var sel = q('select'); sel.setAttribute('data-sx', key);
      var o0 = q('option', null, 'Any'); o0.value = ''; sel.appendChild(o0);
      sxCounts(others(key), f).forEach(function (r) { var o = q('option', null, r[0] + ' (' + r[1] + ')'); o.value = r[0]; sel.appendChild(o); });
      if (S.filt[key] && !Array.prototype.some.call(sel.options, function (o) { return o.value === S.filt[key]; })) { var ox = q('option', null, S.filt[key] + ' (0)'); ox.value = S.filt[key]; sel.appendChild(ox); }
      sel.value = S.filt[key] || '';
      sel.addEventListener('change', function () { if (sel.value) S.filt[key] = sel.value; else delete S.filt[key]; redo(); });
      w.appendChild(sel);
      var nn = list.filter(function (d) { return !f(d); }).length; if (nn) w.appendChild(q('small', 'sub2', nn.toLocaleString(LOCALE) + ' here ' + none));
      box.appendChild(w);
    };
    pick('sxi', 'Installer', sxInst, 'have no installer company on the permit (not every town records it)');
    pick('sxu', 'Power company', sxPow, 'have no power company on file');
  }
  /* the Plan (whole town): the same facts as columns and the install-year bands as filters (its own keys: psy, psi, psu) */
  function sxCols(c) {
    c.push(['sxs', 'Solar permit', function (d) { return d.permit && d.permit.s ? monthName(d.permit.s) : ''; }, function (d) { return (d.permit && d.permit.s) || ''; }, false]);
    c.push(['sxi', 'Installer', sxInst, sxInst, false]);
    c.push(['sxu', 'Power company', sxPow, sxPow, false]);
  }
  SX_BANDS.forEach(function (bd) { PLAN_MORE.push(['psy' + bd[2], 'Installed ' + bd[1], function () { return true; }, { psy: bd[0] }]); });
`;
/* CSS for the picker rows */
const SX_CSS = `
  .sxpick{display:block;margin:6px 0 2px}
  .sxpick select{width:100%;max-width:420px;min-height:44px;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink)}
  .sxcard b{font-weight:700}
`;

function pageSwaps(html, rep) {
  /* 1. the card: the solar-permit block on every door (all have one), in place of TraverseSolar's estimate block */
  html = rep(html, "    if (d.solar && feat('solar') && cardOn('solar')) wrap.appendChild(fold(solarBlock(d), d.id + ':solar'));",
    "    if (d.permit && d.permit.s) wrap.appendChild(fold(sxBlock(d), d.id + ':solar'));", 1, 'sx card');
  /* 2. no people-search: the "Look up number" button and box (TruePeopleSearch / FastPeopleSearch) are out */
  html = rep(html, "    else if (!d.phone && !capOpen(d)) wrap.appendChild(lookupButton(d));", '', 1, 'sx no lookup button');
  html = rep(html, '  function lookupBox(d, picked) {', '  function lookupBox(d, picked) { return document.createDocumentFragment();', 1, 'sx no lookup box');
  /* 3. no Google imagery: the satellite links point nowhere and the aerial sheet's "Google Maps" link is hidden (the photo itself is
        the public NAIP aerial, as in every edition) */
  html = rep(html, "  function googleSat(lat, lon, zoom) {\n", "  function googleSat(lat, lon, zoom) { return '#';\n", 1, 'sx no google sat');
  html = rep(html, "    g.appendChild(ico('globe', 2.2)); g.appendChild(document.createTextNode('Google Maps'));", "    g.hidden = true;", 1, 'sx no google link');
  /* 4. "No solar on record" makes no sense here: every door has solar */
  html = rep(html, "['nosolar', 'sun', 'No solar on record', function () { return feat('solar'); }", "['nosolar', 'sun', 'No solar on record', function () { return false; }", 1, 'sx nosolar');
  html = rep(html, "['nosol', 'No solar on record', function () { return feat('solar'); }", "['nosol', 'No solar on record', function () { return false; }", 1, 'sx nosol');
  /* 5. the edition's code, after ORDER and FILT exist; PLAN_MORE comes later in the page, so its entries go in at the plan */
  const planBit = SX_JS.slice(SX_JS.indexOf('  SX_BANDS.forEach(function (bd) { PLAN_MORE'));
  html = rep(html, "  var ORDER = [['street', 'Street order', 'list'], ['best', 'Best first', 'chart'], ['near', 'Nearest', 'near'], ['bestnear', 'Best near me', 'near'], ['route', 'Route', 'route']];\n",
    "  var ORDER = [['street', 'Street order', 'list'], ['best', 'Best first', 'chart'], ['near', 'Nearest', 'near'], ['bestnear', 'Best near me', 'near'], ['route', 'Route', 'route']];\n" + SX_JS.replace(planBit, '') + CALLS_JS, 1, 'sx code');
  html = rep(html, "    ['nosol', 'No solar on record', function () { return false; }, { nosol: true }]   /* 2026-10-29: no solar permit (or panels removed) */\n  ];\n",
    "    ['nosol', 'No solar on record', function () { return false; }, { nosol: true }]   /* 2026-10-29: no solar permit (or panels removed) */\n  ];\n" + planBit, 1, 'sx plan filters');
  /* 6. orders: Newest / Oldest install first, and the list opens on Newest */
  html = rep(html, "  function orderOk(v) { return v === 'street' ||", "  function orderOk(v) { return v === 'sxnew' || v === 'sxold' || v === 'street' ||", 1, 'sx orderOk');
  html = rep(html, "var dv0 = bestTrade() ? 'best' : 'street', dv = dv0;", "var dv0 = 'sxnew', dv = dv0;", 1, 'sx default order');
  html = rep(html, "    /* best first (2026-10-07): most points from this trade's facts first, street order breaking ties */\n",
    "    if (S.dview === 'sxnew' || S.dview === 'sxold') sxSort(todo, S.dview === 'sxold');\n    /* best first (2026-10-07): most points from this trade's facts first, street order breaking ties */\n", 1, 'sx sort');
  /* 7. the panel: its own rows above "Show only" (whose chips leave the sx keys out) */
  html = rep(html, "var fs0 = FILT.filter(function (x) { return x[3]() && !/^occ|^hk/.test(x[0]); });", "var fs0 = FILT.filter(function (x) { return x[3]() && !/^occ|^hk|^sx/.test(x[0]); });", 1, 'sx panel chips');
  html = rep(html, "    if (fs0.length) {\n      box.appendChild(q('h3', 'fph', 'Show only'));", "    if (S.region !== SAMPLE_KEY) sxPanel(box);\n    if (fs0.length) {\n      box.appendChild(q('h3', 'fph', 'Show only'));", 1, 'sx panel');
  /* 8. the Plan: columns and the install-year filter */
  html = rep(html, "    if (t === 'roof') {\n      if (cardOn('hail'))", "    sxCols(c);\n    if (t === 'roof') {\n      if (cardOn('hail'))", 1, 'sx plan cols');
  html = rep(html, "      if (F.kwh && !(d.solar && d.solar.kwh >= F.kwh)) return false;\n",
    "      if (F.kwh && !(d.solar && d.solar.kwh >= F.kwh)) return false;\n      if (F.psy && !sxBandOk(d, F.psy)) return false;\n", 1, 'sx plan filter');
  /* 9. the call list (2026-12-11): a tile on the home (phone and computer), its block on the door card (the home's calls) */
  html = rep(html, "    box.appendChild(hero);\n    var sc0 = startCard();", "    box.appendChild(hero);\n    if (sxcOn()) box.appendChild(sxcTile());\n    var sc0 = startCard();", 1, 'sx calls tile');
  html = rep(html, "    page.appendChild(hero);\n    var sc1 = startCard();", "    page.appendChild(hero);\n    if (sxcOn()) page.appendChild(sxcTile());\n    var sc1 = startCard();", 1, 'sx calls desk tile');
  html = rep(html, "    if (d.note && S.editNote !== d.id) wrap.appendChild(noteBlock(d));\n", "    var sxcb = sxcDoorBlock(d); if (sxcb) wrap.appendChild(sxcb);\n    if (d.note && S.editNote !== d.id) wrap.appendChild(noteBlock(d));\n", 1, 'sx calls door');
  /* 10. its styles, after the page's own */
  html = rep(html, '\n</head>', '\n<style id="sx-styles">' + SX_CSS + CALLS_CSS + '</style>\n</head>', 1, 'sx css');
  return html;
}

/* -------------------------------------------------------------------- the API */
function apiSwaps(r, rep) {
  /* the installer company (si) rides with the solar permit keys; every other edition's API keeps s and so only */
  r = rep(r, "const PERMIT_KEY = ['roof' => ['r', 'm'], 'solar' => ['s', 'so'],", "const PERMIT_KEY = ['roof' => ['r', 'm'], 'solar' => ['s', 'so', 'si'],", 1, 'sx api permit key');
  /* the call list's two actions (2026-12-11), after the sign-in, the roles' gates and the view-as rules have run */
  r = rep(r, "if ($action === 'mark') {\n", CALLS_PHP + "\nif ($action === 'mark') {\n", 1, 'sx api calls');
  return r;
}

/* --------------------------------------------------------------------- the data */
/* a town door file: only doors with a solar permit, the county value out, empty neighbourhoods gone; returns null when none is left */
function townPack(buf, solarIds) {
  const j = JSON.parse(buf.toString('utf8'));
  let doors = 0; const occ = { here: 0, away: 0, unk: 0 };
  j.areas = (j.areas || []).map((a) => {
    const ds = (a.doors || []).filter((d) => solarIds.has(d.id)).map((d) => { const o = Object.assign({}, d); delete o.val; return o; });
    if (!ds.length) return null;
    doors += ds.length; for (const d of ds) { const k = d.occ === 'a' || d.occ === 'away' ? 'away' : d.occ === 'u' || d.occ === 'unk' ? 'unk' : 'here'; occ[k]++; }
    return Object.assign({}, a, { doors: ds });
  }).filter(Boolean);
  if (!doors) return null;
  return { buf: Buffer.from(JSON.stringify(j)), doors, areas: j.areas.length, occ };
}
/* the side files this edition keeps: the roof and the house, solar estimates (the laser scan), permits, last sale; never Census (income,
   home value), never the power companies' prices (solar-utilities.json), never hail/wind/lawn/fire/pest/security.
   The town Security-Widefield is a town, not the Security edition's data. No *-lookup.json (every address in a town, for House lookup):
   this edition's list is the solar-permit houses only. */
const keep = (f) => !/^(climate\.json$|nri-|census-|hail-|hailrep-|wind-|com-|lawnmask-|pest-|house-|security-(?!widefield\b)|cwpp\.json$|hoa-communities\.json$|roof-damage-defaults\.json$|solar-utilities\.json$|docs$)/.test(f) && !/-lookup\.json$/.test(f);

module.exports = { pageSwaps, apiSwaps, townPack, keep, BANDS };
