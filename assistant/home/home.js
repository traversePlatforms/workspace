/* The Traverse home and the client homes (8 Dec 2026, Matthew: "have a Traverse home page similar to what I have with Peak. It will have all
   my clients on there that lead to those client homepages"). Each page sets window.HOME = { sections: [...] } and loads this file.
   A section is { title, kind: 'clients' | 'tiles', items: [...] }. An item:
     name, line, href            what it says and where it goes (same site: opens in this window, so inside the hub it stays in the hub's frame)
     ic                          an icon below (tiles) or logo: a picture for a client card (with bg / acc colours)
     ext: true                   another site: a new window (only for sites that refuse to be shown inside the hub); on a card, "Open ↗"
     pc: 'sixfold'               the post calendar opens on that client: it remembers the last client in localStorage "postcal.client"
                                 (same site), so this sets it just before the calendar opens; the calendar itself is unchanged
     soon: true                  a dashed Coming soon tile, not a link
   kind: 'stats' (12 Dec 2026): a website's numbers from Site stats; an item is { site: 'traverse' | 'sixfold365', name, line, href }
   Documents (9 Dec 2026, Matthew: "another section that is PDF/Documents"): a tile on each company page and a Personal one here, to
   /docs-6c1f4e/?c=<company> (Matthew only, its own sign-in: assistant/docs)
   The look is the field app's own setting (localStorage "sixfold.theme": light, dark, absent = auto), the one the hub and the other
   Traverse pages share; the button cycles Auto, Light, Dark. */
(function () {
  'use strict';
  var H = window.HOME || { sections: [] };
  var $ = function (id) { return document.getElementById(id); };
  var el = function (t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  var S = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  var IC = {
    app: S('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18h3"/>'),
    prospects: S('<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5l-4.8-4.8"/><path d="M8.5 11h5M11 8.5v5"/>'),
    outbox: S('<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5.5l1.5 2.5h4l1.5-2.5H21"/>'),
    posts: S('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h7"/>'),
    stats: S('<path d="M5 20v-6M10 20V8M15 20v-9M20 20V4"/><path d="M3 21h18"/>'),
    site: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>'),
    docs: S('<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/>'),
    fulfill: S('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8.5l1.5 1.5L12 7.5M8 14.5l1.5 1.5 2.5-2.5M14 9h2.5M14 15h2.5"/>'),
    hire: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 11h6M19 8v6"/>'),
    link: S('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6"/>'),
    ext: S('<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>')
  };
  function go(it) {
    return function () { if (it.pc) { try { localStorage.setItem('postcal.client', it.pc); } catch (e) {} } };
  }
  function client(it) {
    var a = el('a', 'client'); a.href = it.href; a.setAttribute('role', 'listitem'); if (it.ext) { a.target = '_blank'; a.rel = 'noopener'; a.title = 'Opens a new window'; }
    a.style.setProperty('--cbg', it.bg); a.style.setProperty('--cacc', it.acc);
    var lg = el('span', 'lg'), im = el('img'); im.src = it.logo; im.alt = ''; if (it.logoH) im.style.height = it.logoH + 'px'; if (it.invert) im.style.filter = 'invert(1)'; lg.appendChild(im); a.appendChild(lg);
    a.appendChild(el('b', null, it.name));
    if (it.nums) { var nm = el('small', 'cnum'); nm.hidden = true; a.appendChild(nm); cardNums(it, nm); }   /* 12 Dec 2026: one line of numbers */
    var s = el('span', null, it.line), i = el('i', null, it.ext ? 'Open ↗' : 'Open ›'); i.setAttribute('aria-hidden', 'true'); s.appendChild(i); a.appendChild(s);
    return a;
  }
  /* A bubble that holds other bubbles (14 Dec 2026, Matthew: "Instead of the traverse app having all the editions in the home there needs to be
     a bubble that says Field sales app. And then within that bubble can be all the editions"): an item with sub: [...] is a button; a tap
     opens its own tiles under the row (a tap again closes it). */
  function groupTile(it, sec) {
    var a = el('button', 'tile grp'); a.type = 'button'; a.setAttribute('role', 'listitem'); a.setAttribute('aria-expanded', 'false'); if (it.k) a.setAttribute('data-app', it.k);
    hue(a, hueOf(it)); var ic = el('span', 'ic'); ic.innerHTML = IC[it.ic] || ''; a.appendChild(ic);
    a.appendChild(el('b', 'nm', it.name)); a.appendChild(el('span', 'd', it.line || (it.sub.length + ' editions'))); a.appendChild(el('i', 'grpm', 'Open ›'));
    var box = el('div', 'subtiles'); box.hidden = true; box.setAttribute('data-group', it.k || '');
    box.appendChild(el('h3', 'subh', it.name));
    var g = el('div', 'tiles'); g.setAttribute('role', 'list'); it.sub.forEach(function (x) { g.appendChild(tile(x)); }); box.appendChild(g);
    a.addEventListener('click', function () { var open = box.hidden; box.hidden = !open; a.setAttribute('aria-expanded', open ? 'true' : 'false'); a.classList.toggle('on', open); if (open) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    sec._subs = (sec._subs || []).concat([box]);
    return a;
  }
  /* 16 Dec 2026: the colour each home tile takes (shared/app-icons/icons.cjs HUE, the same map as Peak's Base Camp): it.hue, else its app
     icon's, else by what it is; the editions inside Field sales app and anything not listed keep the neutral look */
  var HUE_K = { hire: 'hiring', docs: 'docs', app: 'app', fieldapp: 'app', site: 'website', connections: 'link' };
  function hueOf(it) { return it.hue || it.app || HUE_K[it.k] || ''; }
  function hue(e, k) { return !!(k && window.AppIcons && window.AppIcons.paint && window.AppIcons.paint(e, k)); }
  function tile(it) {
    var a = el(it.soon ? 'div' : 'a', 'tile' + (it.soon ? ' soon' : '')); a.setAttribute('role', 'listitem');
    if (!it.soon) { a.href = it.href; if (it.ext) { a.target = '_blank'; a.rel = 'noopener'; } a.addEventListener('click', go(it)); }
    if (it.k) a.setAttribute('data-app', it.k);
    /* 16 Dec 2026 (Matthew: "Go ahead with the icons you made for them. Have each one branded in the company colors"): a tile with app: '<kind>'
       shows that app's icon (shared/app-icons, app-icons.js) in this home's company colours (HOME.co); the rest keep their line icons */
    /* 16 Dec, later (Matthew: "add some more colors to the homepages"): each app's own colour (hueOf, hue; AppIcons.paint), its glyph in it */
    var hued = hue(a, hueOf(it));
    var kit = hued ? (it.app && window.AppIcons.glyphVar(it.app)) : it.app && window.AppIcons && window.AppIcons.tile(it.app, H.co || 'traverse', 46);
    var ic = el('span', kit && !hued ? 'ic kit' : 'ic'); ic.innerHTML = kit || IC[it.ic] || ''; a.appendChild(ic);
    a.appendChild(el('b', 'nm', it.name));
    var d = el('span', 'd', it.soon ? 'Coming soon' : it.line); if (it.ext && !it.soon) { var x = el('em', null, 'Opens a new window ↗'); d.appendChild(x); } a.appendChild(d);
    return a;
  }
  /* 12 Dec 2026 (Matthew: "No ability to go back on traverse-site stats or prospects or any of the traverse home page buttons"): this tab
     remembers which home it is on, so the Home button on the page a tile opens (shared/tools/home-btn.mjs) comes back here, also inside
     J.A.R.V.I.S.'s panel. Only the address of this home; nothing else. */
  try { var hp = location.pathname.replace(/index\.html$/, ''); if (/^\/home-bb5624\/(?:(traverse|sixfold|surge)\/)?$/.test(hp)) sessionStorage.setItem('tv.home', hp); } catch (e) {}
  /* Site stats on the home (12 Dec 2026, Matthew: "can we get site stats on every homepage we have webssites and analytics from"): a section
     { title, kind: 'stats', items: [{ site, name, line, href }] } shows that website's numbers from our own cookie-free counting (Site stats,
     /stats-54b859/, ?a=summary). The numbers come only to a browser signed in to Site stats (its own sign-in, or Matthew's one sign-in); this
     page holds none of them. Anyone else sees "Open Site stats to see the numbers". The card opens Site stats on that site. */
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function statsCard(it) {
    var a = el('a', 'sv'); a.href = it.href; a.setAttribute('role', 'listitem');
    var hued = hue(a, 'stats');   /* 16 Dec: Site stats' own colour, its app icon */
    var hd = el('div', 'svh'), ic = el('span', 'ic'); ic.innerHTML = hued ? window.AppIcons.glyphVar('stats') : IC.stats; hd.appendChild(ic);
    var tx = el('div'); tx.appendChild(el('b', 'nm', it.name)); tx.appendChild(el('span', 'd', it.line)); hd.appendChild(tx);
    var op = el('i', null, 'Open ›'); op.setAttribute('aria-hidden', 'true'); hd.appendChild(op); a.appendChild(hd);
    var body = el('div', 'svb', 'Loading the numbers…'); body.setAttribute('aria-live', 'polite'); a.appendChild(body);
    var say = function (t) { body.className = 'svb msg'; body.textContent = t; };
    if (!window.fetch) { say('Open Site stats to see the numbers.'); return a; }
    fetch('/stats-54b859/?a=summary&s=' + encodeURIComponent(it.site), { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      return r.json().then(function (j) { return [r.status, j]; }, function () { return [r.status, null]; });
    }).then(function (x) {
      var j = x[1];
      if (x[0] === 401) { say('Open Site stats to see the numbers (its own sign-in).'); return; }
      if (!j || !j.ok) { say('Could not load the numbers just now. Open Site stats to try again.'); return; }
      /* a site whose counting has only just started (surgeftw.com, 12 Dec 2026) says so, rather than a row of zeros */
      if (j.month && !j.month.views && !j.month.visitors) { say('No visits counted yet. The numbers start with the first visit.'); return; }
      body.className = 'svb'; body.textContent = '';
      var figs = el('div', 'svf');
      [[j.today.visitors, 'Visitors today'], [j.week.visitors, 'Visitors, last 7 days'], [j.week.views, 'Page views, last 7 days'], [j.week.conv, 'Converted, last 7 days']].forEach(function (f) {
        var d = el('div'); d.appendChild(el('b', null, fmt(f[0]))); d.appendChild(el('span', null, f[1])); figs.appendChild(d);
      });
      body.appendChild(figs);
      /* the last 7 days, one bar a day (visitors); the numbers above say the same in words */
      var days = j.days || [], mx = 1; days.forEach(function (d) { if (d[1] > mx) mx = d[1]; });
      var ch = el('div', 'svc'); ch.setAttribute('aria-hidden', 'true');
      days.forEach(function (d) { var c = el('span'); c.title = d[0] + ': ' + d[1] + ' visitors'; var bar = el('i'); bar.style.height = Math.max(d[1] ? 8 : 2, Math.round(d[1] / mx * 100)) + '%'; c.appendChild(bar);
        c.appendChild(el('small', null, new Date(d[0] + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'narrow' }))); ch.appendChild(c); });
      body.appendChild(ch);
    }, function () { say('Could not load the numbers just now. Open Site stats to try again.'); });
    return a;
  }
  /* The to-do card (12 Dec 2026, Matthew: "add some stats like we do for peak, that has like to do I need to do for each company etc."):
     a section { title, kind: 'todo' } on the main home. A short list per company of what waits on Matthew, each line a number and what to
     do, tapping through to where he does it. Nothing is kept on this page: the counts come to a browser signed in as Matthew, from
       Peak       the Peak app's own home answer (api/desk.php ?action=me, his Peak sign-in in this browser, the same counts as his Peak
                  home: today's 5-star batch, contracts for him to sign, review replies to approve, follow-ups due, Inbox emails nobody has
                  taken) and My leads (?action=myleads: emails to answer)
       the rest   api/todo.php beside this page (his one sign-in): Posts drafts waiting for his OK (Peak, Surge, Traverse; Sixfold's
                  newsletter only: this count leaves Sixfold's social posts out), the Prospect Desk's follow-ups due and warm replies
     A count that can't be had is left out, never shown as 0. Tours are left out on purpose (Matthew doesn't handle Peak tours). */
  var TD_CO = [['peak', 'Peak Pickleball'], ['sixfold', 'Sixfold'], ['traverse', 'Traverse'], ['surge', 'Surge']];
  /* 12 Dec 2026 (Matthew: "have a bubble in there that links to my full to-do list make it a widget that displays numbers on it as well as
     being click able to link into my main to-do list"): open items in the register (TASKS.md, counted by register-counts.mjs on the VM every
     30 min; counts only), per lane; the whole widget opens The Working Register. */
  var REG_URL = 'https://claude.ai/artifact/4FqL6tzjLiZmxTt57eRs97';
  var REG_LANES = [['peak', 'Peak'], ['traverse', 'Traverse'], ['cross', 'Across'], ['personal', 'Personal'], ['sixfold', 'Sixfold'], ['surge', 'Surge']];
  /* 12 Dec 2026 (Matthew: "go ahead with the compact to do strip"): the card is a strip, about a quarter of its old height. The register is
     one line ("88 open · 34 Peak · 25 Traverse ... ›", the whole line opens it); each company is one line of tappable counts ("Peak  435
     reviews · 4 leads · 7 follow-ups"), each going where its old row went; a sub-note (e.g. "7 at 1–3 stars") is the count's tooltip and,
     when short, a small grey suffix. Zero counts are hidden; a company with nothing waiting says "all clear" in grey. On a phone a line may wrap. */
  var TD_SHORT = { 'Post today’s 5-star review replies': '5-star replies', 'Contracts for you to sign': 'to sign', 'Review replies to approve': 'reviews',
    'Sponsor follow-ups due': 'follow-ups', 'Inbox emails nobody has taken': 'inbox', 'My leads emails to answer': 'leads', 'Posts waiting for your OK': 'posts',
    'Newsletter issues waiting for your OK': 'newsletters', 'Prospect follow-ups due': 'follow-ups', 'Warm prospect replies to answer': 'warm replies' };
  var TD_NAME = { peak: 'Peak', sixfold: 'Sixfold', traverse: 'Traverse', surge: 'Surge' };
  function regWidget(R) {
    var a = el('a', 'reg'); a.href = REG_URL; a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('aria-label', 'Full to-do list: ' + R.open + ' open. Opens the Working Register'); a.title = 'Full to-do list: opens the Working Register';
    var b = el('b', null, fmt(R.open)); a.appendChild(b); a.appendChild(el('span', null, '\u00a0open'));
    REG_LANES.forEach(function (x) { var n = (R.lanes || {})[x[0]]; if (typeof n !== 'number' || !n) return; a.appendChild(el('span', 'regc', '\u00a0· ' + fmt(n) + ' ' + x[1])); });
    var i = el('i', null, '›'); i.setAttribute('aria-hidden', 'true'); a.appendChild(i);
    return a;
  }
  function todoCard() {
    var box = el('div', 'td'); box.setAttribute('aria-live', 'polite');
    var L = { peak: [], sixfold: [], traverse: [], surge: [] }, left = 3, out = false, peakOff = false, REG = null;
    var add = function (co, o, x, text, href, sub) { if (!x || typeof x.n !== 'number') return; L[co].push({ o: o, n: x.n, t: text, h: href, s: sub || '' }); };
    function draw() {
      box.textContent = '';
      if (out && left === 0 && !TD_CO.some(function (c) { return L[c[0]].length; })) {
        box.appendChild(el('p', 'tdm', 'Your to-do list shows here once you are signed in to J.A.R.V.I.S. or the Peak app in this browser.')); return;
      }
      if (REG) box.appendChild(regWidget(REG));
      TD_CO.forEach(function (c) {
        var rows = L[c[0]].slice().sort(function (a, b) { return a.o - b.o; }), hot = rows.filter(function (r) { return r.n > 0; });
        var line = el('div', 'tdl'); line.setAttribute('data-co', c[0]); line.appendChild(el('b', 'tdn', TD_NAME[c[0]]));
        var w = el('span', 'tdw');
        if (!hot.length) w.appendChild(el('span', 'tdm', left > 0 && !rows.length ? 'Loading…' : c[0] === 'peak' && peakOff && !rows.length ? 'open the Peak app once in this browser' : 'all clear'));
        hot.forEach(function (r, k) {
          if (k) w.appendChild(el('span', 'tdsep', ' · '));
          var a = el('a', 'tdi'); a.href = r.h; a.title = r.t + (r.s ? ' (' + r.s + ')' : '');
          a.appendChild(el('b', null, fmt(r.n))); var lb = TD_SHORT[r.t] || r.t; if (r.n === 1 && TD_SHORT[r.t]) lb = lb.replace(/ies$/, 'y').replace(/s$/, ''); a.appendChild(document.createTextNode(' ' + lb));
          if (r.s && r.s.length <= 16) a.appendChild(el('small', null, ' ' + r.s));   /* a longer note stays in the tooltip only */
          w.appendChild(a);
        });
        line.appendChild(w); box.appendChild(line);
      });
    }
    var get = function (u) { return fetch(u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.status === 401 ? { signin: true } : r.json(); }); };
    var done = function () { left--; draw(); };
    draw();
    if (!window.fetch) { out = true; left = 0; draw(); return box; }
    get('api/todo.php').then(function (j) {
      if (!j || j.signin || !j.ok) { out = true; return; }
      var P = j.posts || {}, X = j.prospects || {}; if (j.register && typeof j.register.open === 'number') REG = j.register;
      add('peak', 7, P.peak, 'Posts waiting for your OK', '/posts-9f88b1/');
      add('sixfold', 1, P.sixfold_nl, 'Newsletter issues waiting for your OK', '/posts-ab8c57/', 'Counts Sixfold’s newsletter issues only, not its social posts');
      if (X.due) add('traverse', 1, X.due, 'Prospect follow-ups due', '/prospects-47bfe6/#due', X.due.late ? fmt(X.due.late) + ' late' : '');
      add('traverse', 2, X.warm, 'Warm prospect replies to answer', '/prospects-47bfe6/');
      add('traverse', 3, P.traverse, 'Posts waiting for your OK', '/posts-b7bd0e/');
      add('surge', 1, P.surge, 'Posts waiting for your OK', '/posts-5b27dc/');
    }).catch(function () {}).then(done);
    var PK = '/peak-desk-28d38d/';
    get(PK + 'api/desk.php?action=me').then(function (j) {
      if (!j || j.signin || !j.ok || j.name !== 'Matthew Sharpe') { peakOff = true; return; }   /* only his own Peak sign-in */
      var S = j.summary || {}, T = {}; (j.tiles || []).forEach(function (t) { T[t.k] = t.n; });
      if (S.five) add('peak', 1, S.five, 'Post today’s 5-star review replies', PK + 'reviews/#five', typeof S.five.waiting === 'number' ? fmt(S.five.waiting) + ' five-star waiting in all' : '');
      add('peak', 2, S.tosign, 'Contracts for you to sign', '/peak-numbers-7a33b1/');
      var rv = T.reviews; if (rv && typeof rv.waiting === 'number') add('peak', 3, { n: rv.waiting }, 'Review replies to approve', PK + 'reviews/', rv.low ? fmt(rv.low) + ' at 1–3 stars' : '');
      var dk = T.desk; if (dk && typeof dk.due === 'number') add('peak', 5, { n: dk.due }, 'Sponsor follow-ups due', PK, dk.late ? fmt(dk.late) + ' late' : '');
      if (dk && typeof dk.inbox === 'number') add('peak', 6, { n: dk.inbox }, 'Inbox emails nobody has taken', PK + '#inbox');
    }).catch(function () { peakOff = true; }).then(done);
    get(PK + 'api/desk.php?action=myleads&f=open').then(function (j) {
      if (j && j.ok && j.counts && typeof j.counts.open === 'number') add('peak', 4, { n: j.counts.open }, 'My leads emails to answer', PK + '#myleads');
    }).catch(function () {}).then(done);
    return box;
  }
  /* The numbers bubbles (12 Dec 2026, Matthew: "Same with the peak numbers bubble we have, can we make a number bubble for all of the business,
     and include all the number we pull from data just like we do with peak"). A section { title, kind: 'numbers', co: 'sixfold' | 'traverse' |
     'surge' } on that company's home: every number we already pull or hold, grouped by where it comes from, each group with its as-of time and
     a link to the place it is from. Nothing is kept on this page and nothing is estimated here; a number that can't be had is left out.
       api/numbers.php   Matthew's one sign-in only: Posts (each company), the Prospect Desk, Traverse's client list, the paused-site note
       the Sixfold app   the viewer's own Sixfold 365 sign-in in this browser, the same answers its Stats and Square pages get (so Jen, or
                         anyone else, sees only what the app already lets them see): last week, this week, close rate, the app's six-week
                         projection, plans, doors, the website and QR codes, the Meta ads' typed-in spend, Square money in
     The company cards on the main home ({ nums: 'peak' | ... }) carry one short line of the same numbers (Peak: paying members, from the Peak
     app's own home answer, his Peak sign-in only). */
  var MEMO = {};
  function getJ(u) {
    if (!MEMO[u]) MEMO[u] = !window.fetch ? Promise.resolve({ s: 0, j: null }) : fetch(u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      return r.json().then(function (j) { return { s: r.status, j: j }; }, function () { return { s: r.status, j: null }; });
    }, function () { return { s: 0, j: null }; });
    return MEMO[u];
  }
  var NUM_API = '/home-bb5624/api/numbers.php', SIX_API = '/api/rounds.php', SIX_APP = '/summit-de59ae83/', PEAK_ME = '/peak-desk-28d38d/api/desk.php?action=me';
  function money(n) { n = Number(n || 0); return '$' + (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })); }
  function shortDay(ymd) { var d = new Date(ymd + 'T12:00:00'); return isNaN(d) ? ymd : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
  function asOfText(a) {
    if (!a) return ''; if (a === 'live') return 'Live';
    var m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(a); if (!m) return 'As of ' + a;
    var d = new Date(m[1] + 'T12:00:00'), s = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (m[2]) { var h = +m[2], ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; s += ', ' + h + ':' + m[3] + ' ' + ap; }
    return 'As of ' + s;
  }
  var sum = function (a, f) { return (a || []).reduce(function (t, x) { return t + (f ? f(x) : x); }, 0); };
  /* the Sixfold app's own figures, under the viewer's own sign-in: { groups } or { signin } or { none } */
  function sixAppGroups() {
    return getJ(SIX_API + '?action=statspage').then(function (x) {
      if (x.s === 401) return { signin: true };
      var j = x.j; if (!j || !j.ok) return { none: true };
      var G = [], L = j.last || {}, W = j['this'] || {}, P = j.proj || {}, lw = shortDay(L.from) + ' – ' + shortDay(L.to);
      var f = [];
      f.push({ n: (L.jobs || []).length, l: 'Jobs last week' }, { v: money(sum(L.jobs, function (r) { return r.price || 0; })), l: 'Work last week (job prices)' });
      f.push({ n: sum(Object.keys(L.leads || {}).map(function (k) { return L.leads[k]; })), l: 'New leads last week' }, { n: L.quotes, l: 'Of those, quoted so far' }, { n: L.booked, l: 'Jobs booked last week' });
      f.push({ n: (W.jobs || []).length, l: 'Jobs this week' }, { v: money(sum(W.jobs, function (r) { return r.price || 0; })), l: 'Work this week (job prices)' });
      if (typeof P.close === 'number') f.push({ v: Math.round(P.close * 100) + '%', l: 'Close rate (quotes 1–8 weeks old: ' + (P.won || 0) + ' of ' + (P.quoted || 0) + ')' });
      if (P.weeks && P.weeks.length) f.push({ v: money(sum(P.weeks, function (w) { return w.total || 0; })), l: 'The app’s six-week projection (booked + quotes × close rate + plans)' });
      if (j.plans) f.push({ n: (j.plans.list || []).length, l: 'Customers on a plan' }, { v: money(j.plans.mrr), l: 'A month from plans' });
      if (j.doors && j.doors.last) f.push({ n: j.doors.last.doors, l: 'Doors knocked last week' }, { n: j.doors.last.talked, l: 'Talked to at the door, last week' });
      G.push({ src: 'Sixfold 365 app, Stats page', href: SIX_APP, asOf: 'live', sub: 'Last week = ' + lw, figs: f });
      var ads = (j.ads || []).filter(function (a) { return a.spend || a.leads || a.jobs; });
      if (ads.length) {
        var af = [], aso = ''; ads.forEach(function (a) {
          if (a.asof > aso) aso = a.asof;
          af.push({ v: money(a.spend), l: a.label + ': spend in all' }, { n: a.leads, l: a.label + ': leads in the app' }, { n: a.jobs, l: a.label + ': jobs' });
          if (a.perJob != null) af.push({ v: money(a.perJob), l: a.label + ': spend per job' });
        });
        G.push({ src: 'Meta ads', href: SIX_APP, asOf: aso, figs: af, note: 'Spend is typed in by hand from Ads Manager (as of the date above); leads and jobs are counted by each lead’s own source in the app.' });
      }
      var wf = []; if (j.web) wf.push({ n: j.web.n, l: '365aeration.com quote forms (leads)' });
      if (j.qr && j.qr.answer !== false) wf.push({ n: sum(j.qr.pieces, function (p) { return p.scans || 0; }), l: 'Printed QR code scans in all' }, { n: sum(j.qr.pieces, function (p) { return p.leads || 0; }), l: 'Leads from QR codes' }, { n: sum(j.qr.pieces, function (p) { return p.jobs || 0; }), l: 'Jobs from QR codes' });
      if (wf.length) G.push({ src: 'Website and QR codes (the app)', href: SIX_APP, asOf: 'live', figs: wf });
      return getJ(SIX_API + '?action=squarepage').then(function (q) {
        var s = q.j; if (s && s.ok && s.connected && s.answer && s.totals) G.push({ src: 'Square (payments, read only)', href: SIX_APP, asOf: 'live', figs: [{ v: money(s.totals.today), l: 'Money in today' }, { v: money(s.totals.week), l: 'Money in, last 7 days' }, { v: money(s.totals.all), l: 'Money in, last 14 days' }], note: 'Completed payments less refunds.' });
        return { groups: G, stats: j };
      });
    });
  }
  function numbersCard(s) {
    var box = el('div', 'nbi'); box.setAttribute('aria-live', 'polite');   /* inside the numbers bubble (13 Dec 2026) */
    var msg = el('p', 'nbm', 'Loading the numbers…'); box.appendChild(msg);
    var group = function (g) {
      var d = el('div', 'nbg'), h = el('div', 'nbh');
      var t = g.href ? el('a', 'nbs', g.src) : el('b', 'nbs', g.src); if (g.href) { t.href = g.href; t.title = 'Open ' + g.src; }
      h.appendChild(t); var a = asOfText(g.asOf); if (a) h.appendChild(el('span', 'nba', a)); d.appendChild(h);
      if (g.sub) d.appendChild(el('p', 'nbn', g.sub));
      var fg = el('div', 'nbf'); (g.figs || []).forEach(function (f) {
        if (f.v == null && typeof f.n !== 'number') return;   /* a number we don't have is left out, never 0 */
        var c = el('div'); c.appendChild(el('b', null, f.v != null ? f.v : fmt(f.n))); c.appendChild(el('span', null, f.l)); fg.appendChild(c);
      });
      d.appendChild(fg); if (g.note) d.appendChild(el('p', 'nbn', g.note));
      return d;
    };
    var parts = [getJ(NUM_API)]; if (s.co === 'sixfold') parts.push(sixAppGroups());
    Promise.all(parts).then(function (r) {
      var N = r[0], six = r[1], G = [], notes = [];
      if (six && six.groups) G = G.concat(six.groups);
      if (N.j && N.j.ok) { G = G.concat((N.j.co || {})[s.co] || []); var st = (N.j.site || {})[s.co]; if (st && st.note) notes.push(st.note); }
      box.textContent = '';
      if (s.co === 'sixfold' && six && six.signin) notes.push('The Sixfold 365 app’s numbers (jobs, leads, ads, Square) show here once you are signed in to the app in this browser.');
      if (N.s === 401 && !G.length) notes.push('Sign in to J.A.R.V.I.S. (or the Peak app) in this browser to see the numbers we hold for ' + (s.name || 'this company') + '.');
      if (s.left) notes.push(s.left);
      G.forEach(function (g) { box.appendChild(group(g)); });
      notes.forEach(function (t) { box.appendChild(el('p', 'nbm', t)); });
      if (!G.length && !notes.length) box.appendChild(el('p', 'nbm', 'No numbers to show yet.'));
    });
    return box;
  }
  /* one short line of numbers on a company card on the main home */
  function cardNums(it, slot) {
    var put = function (t, title) { if (!t) return; slot.textContent = t; slot.title = title || ''; slot.hidden = false; };
    if (it.nums === 'peak') getJ(PEAK_ME).then(function (x) {
      var j = x.j; if (!j || !j.ok || j.name !== 'Matthew Sharpe') return; var T = null; (j.tiles || []).forEach(function (t) { if (t.k === 'numbers') T = t.n; });
      if (!T || T.now == null) return; var d = T.before != null ? T.now - T.before : null;
      put(fmt(T.now) + ' paying members' + (d != null ? ' (' + (d > 0 ? '+' : '') + fmt(d) + ' on last week)' : ''), 'Peak numbers, ' + asOfText(T.asOf).toLowerCase());
    });
    if (it.nums === 'sixfold') getJ(SIX_API + '?action=statspage').then(function (x) {
      var j = x.j; if (!j || !j.ok || !j.last) return;
      put('Last week: ' + fmt((j.last.jobs || []).length) + ' jobs · ' + money(sum(j.last.jobs, function (r) { return r.price || 0; })), 'The Sixfold 365 app’s Stats page, live');
    });
    if (it.nums === 'traverse' || it.nums === 'surge') getJ(NUM_API).then(function (x) {
      var j = x.j; if (!j || !j.ok) return; var G = (j.co || {})[it.nums] || [], F = {};
      G.forEach(function (g) { (g.figs || []).forEach(function (f) { F[g.src + '|' + f.l] = f.n; }); });
      if (it.nums === 'traverse') { var e = F['Prospect Desk|Emails sent in all'], c = F['Traverse client list (website sign-ups and Stripe checkout)|Clients signed up through the website'];
        put([e != null ? fmt(e) + ' prospect emails sent' : '', c != null ? fmt(c) + ' website sign-ups' : ''].filter(Boolean).join(' · '), 'Prospect Desk and the client list'); }
      else { var dr = F['Marketing Calendar (Surge)|Drafts waiting for an OK'], pb = F['Marketing Calendar (Surge)|Published in all'];
        put([dr != null ? fmt(dr) + ' post drafts' : '', pb != null ? fmt(pb) + ' published' : ''].filter(Boolean).join(' · '), 'Surge’s Marketing Calendar'); }
    });
  }
  var main = $('main');
  H.sections.forEach(function (s) {
    var sec = el('section'); sec.setAttribute('aria-label', s.title);
    sec.appendChild(el('h2', null, s.title));
    if (s.kind === 'todo') {
      /* 12 Dec 2026 (Matthew: "Make the to do list in my main screen collapseable"): the heading opens and closes it; remembered on this device */
      var h2 = sec.querySelector('h2'), bt = el('button', 'tdtog'); bt.type = 'button'; bt.setAttribute('aria-controls', 'todo-body');
      bt.appendChild(el('span', null, s.title)); var hs = el('em', 'tdhs'); bt.appendChild(hs); var ch = el('i', null, '⌄'); ch.setAttribute('aria-hidden', 'true'); bt.appendChild(ch);
      h2.textContent = ''; h2.appendChild(bt);
      var body = todoCard(); body.id = 'todo-body';
      var openNow = function () { var v = null; try { v = localStorage.getItem('home.todo.open'); } catch (e) {} return v !== '0'; };
      var set = function (o) { hs.textContent = o ? 'Hide' : 'Show'; bt.setAttribute('aria-expanded', o ? 'true' : 'false'); body.hidden = !o; sec.classList.toggle('shut', !o); try { localStorage.setItem('home.todo.open', o ? '1' : '0'); } catch (e) {} };
      set(openNow()); bt.addEventListener('click', function () { set(body.hidden); });
      sec.appendChild(body); main.appendChild(sec); return;
    }
    if (s.kind === 'numbers') {
      /* 13 Dec 2026 (Matthew: "the numbers sections in each home page needs to be stored in a bubble"): one bubble, closed to start, with the
         title and one short line of numbers; a tap opens the full numbers inside it. Remembered per company on this device. */
      sec.setAttribute('data-co', s.co); sec.removeChild(sec.querySelector('h2'));
      var nw = el('div', 'nb nbx'), nh = el('h2', 'nbhd'), nt = el('button', 'nbtog'); nt.type = 'button';
      var nl = el('span', 'nbtl'); nl.appendChild(el('b', null, s.title)); var ns = el('small', 'nbsum'); ns.hidden = true; nl.appendChild(ns); nt.appendChild(nl);
      var nhs = el('em', 'tdhs'); nt.appendChild(nhs); var nch = el('i', null, '⌄'); nch.setAttribute('aria-hidden', 'true'); nt.appendChild(nch);
      nh.appendChild(nt); nw.appendChild(nh);
      var nb = numbersCard(s); nb.id = 'nb-body-' + s.co; nt.setAttribute('aria-controls', nb.id); nw.appendChild(nb);
      var nkey = 'home.nums.open.' + s.co, nOpen = function () { var v = null; try { v = localStorage.getItem(nkey); } catch (e) {} return v === '1'; };
      var nset = function (o, save) { nhs.textContent = o ? 'Hide' : 'Show'; nt.setAttribute('aria-expanded', o ? 'true' : 'false'); nb.hidden = !o; nw.classList.toggle('shut', !o); if (save) try { localStorage.setItem(nkey, o ? '1' : '0'); } catch (e) {} };
      nset(nOpen(), false); nt.addEventListener('click', function () { nset(nb.hidden, true); });
      cardNums({ nums: s.co }, ns);
      sec.appendChild(nw); main.appendChild(sec); return;
    }
    /* small: true (12 Dec 2026, Matthew: "make those widget a little bit smaller still keep the graphic and url just maybe small so that all 4
       can fit on the line"): four to a row on a computer, two by two on a phone */
    var g = el('div', s.kind === 'clients' ? 'clients' + (s.small ? ' sm' : '') : s.kind === 'stats' ? 'svs' : 'tiles' + (s.items.length === 5 ? ' five' : '')); g.setAttribute('role', 'list');
    s.items.forEach(function (it) { g.appendChild(s.kind === 'clients' ? client(it) : s.kind === 'stats' ? statsCard(it) : it.sub ? groupTile(it, sec) : tile(it)); });
    sec.appendChild(g); (sec._subs || []).forEach(function (x) { sec.appendChild(x); }); main.appendChild(sec);
  });
  var d = $('today'); if (d) d.textContent = new Date().toLocaleDateString('en-US', { timeZone: 'America/Denver', weekday: 'long', month: 'long', day: 'numeric' });
  var LOOKS = { auto: ['Look: Auto (follows this device)', '<path d="M12 3a9 9 0 1 0 0 18z" fill="currentColor"/><circle cx="12" cy="12" r="9"/>'],
    light: ['Look: Light', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'],
    dark: ['Look: Dark', '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'] };
  function now() { var t = null; try { t = localStorage.getItem('sixfold.theme'); } catch (e) {} return t === 'light' || t === 'dark' ? t : 'auto'; }
  var lk = $('look');
  /* Sign-in (12 Dec 2026, Matthew: "being able to sign into the homepage should make it so no codes are needed"): a key button beside the
     look button opens /home-bb5624/signin/ (Face ID / fingerprint: set up, sign in, sign out everywhere). Filled when this browser is signed
     in with a passkey (api/passkey.php?a=state; the page holds nothing else) */
  if (lk && lk.parentNode) {
    var kb = el('a', 'ib'); kb.href = '/home-bb5624/signin/'; kb.title = 'Sign-in: Face ID / fingerprint'; kb.setAttribute('aria-label', kb.title);
    kb.style.display = 'inline-grid'; kb.style.placeItems = 'center'; kb.style.color = '#fff'; kb.style.textDecoration = 'none';
    kb.innerHTML = S('<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2"/>');
    lk.parentNode.insertBefore(kb, lk);
    fetch('/home-bb5624/api/passkey.php?a=state', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.passkey) { kb.title = 'Signed in with Face ID / fingerprint'; kb.setAttribute('aria-label', kb.title); kb.style.background = '#ffffff26'; }
    }).catch(function () {});
  }
  function paint() { if (!lk) return; var t = now(); lk.innerHTML = S(LOOKS[t][1]); lk.title = LOOKS[t][0] + '. Click to change'; lk.setAttribute('aria-label', lk.title); }
  if (lk) lk.addEventListener('click', function () {
    var n = { auto: 'light', light: 'dark', dark: 'auto' }[now()];
    try { if (n === 'auto') localStorage.removeItem('sixfold.theme'); else localStorage.setItem('sixfold.theme', n); } catch (e) {}
    if (window.__lookApply) window.__lookApply(); paint();
  });
  window.addEventListener('storage', function (e) { if (!e.key || e.key === 'sixfold.theme') paint(); });
  paint();
  /* J.A.R.V.I.S. (2026-12-09, Matthew: "Every application should have access to jarvis"): these pages have no sign-in and hold nothing, so the
     blue button here opens Matthew's own J.A.R.V.I.S. app (its own sign-in), the same one as the hub's J.A.R.V.I.S. tab */
  var jv = el('a', 'jvgo'); jv.href = '/a-e018bb82/jarvis/'; jv.title = 'J.A.R.V.I.S.'; jv.setAttribute('aria-label', 'Open J.A.R.V.I.S.');
  jv.innerHTML = S('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>');
  var st = el('style', null, '.jvgo{position:fixed;right:18px;bottom:18px;z-index:900;width:56px;height:56px;border-radius:50%;background:#1F5FAD;color:#fff;display:grid;place-items:center;box-shadow:0 6px 18px rgba(0,0,0,.3)}'
    + '.jvgo svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .jvgo{background:#7DB4EE;color:#0A1626}}:root[data-theme="dark"] .jvgo{background:#7DB4EE;color:#0A1626}');
  document.head.appendChild(st); document.body.appendChild(jv);
})();
