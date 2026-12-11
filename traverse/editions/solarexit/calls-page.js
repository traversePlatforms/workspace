  /* ---- the call list (solarexit only, 2026-12-11; editions/solarexit/calls-page.js, applied by solarexit.cjs to this edition only) ----
     Matthew: the call center works our scored solar homes inside the app, every call logged on the house. The homes in score order,
     filtered by town and by what happened last, searched by address; each with its score, the reasons in plain words, the owner, the
     numbers as Call links. A call is logged with what happened, a note and a follow-up day; who and when come from the sign-in.
     "Do not call" hides that home's numbers from everyone for good. The same block sits on the door card, with the home's calls. */
  var SXC_ORDER = ['noanswer', 'voicemail', 'interested', 'notinterested', 'callback', 'appt', 'wrong', 'dnc'];
  var SXC_PAGE = 40;
  function sxcOn() { return !!S.me && (S.role === 'admin' || S.role === 'manager' || (S.role === 'crew' && S.sub !== 'tech')); }
  function sxcName(k) { return (S.sxc && S.sxc.outcomes && S.sxc.outcomes[k]) || k; }
  function sxcToday() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function sxcTitle(s) { return String(s || '').toLowerCase().replace(/(^|[\s'-])([a-z])/g, function (m, p, c) { return p + c.toUpperCase(); }); }
  function sxcLast(h) { return h.calls && h.calls.length ? h.calls[h.calls.length - 1] : null; }
  /* the last follow-up day still ahead of a home: the newest call that set one, unless a later call closed the home */
  function sxcFu(h) { var l = sxcLast(h); return l && l.fu && !h.dnc && l.out !== 'appt' && l.out !== 'notinterested' ? l.fu : ''; }
  function sxcLoad(force) {
    if (S.sxcAsk && !force) return S.sxcAsk;
    S.sxcAsk = api('calllist').then(function (j) {
      if (!j || !j.ok) { S.sxcAsk = null; return j; }
      S.sxc = { homes: j.homes || [], byId: {}, outcomes: j.outcomes || {}, phonesBuilt: j.phonesBuilt || '', phonesHomes: j.phonesHomes || 0, built: j.built || '' };
      S.sxc.homes.forEach(function (h) { S.sxc.byId[h.id] = h; });
      return j;
    }).catch(function () { S.sxcAsk = null; return { ok: false, error: 'The call list needs signal.' }; });
    return S.sxcAsk;
  }
  function sxcPut(h) {
    if (!S.sxc || !h) return;
    var i = -1; S.sxc.homes.some(function (x, k) { if (x.id === h.id) { i = k; return true; } return false; });
    if (i >= 0) S.sxc.homes[i] = h; S.sxc.byId[h.id] = h;
  }
  function sxcTile() {
    var w = q('div', 'tgrid sxctiles');
    w.appendChild(tile('button', 'phone', 'Call list', 'The scored solar homes, best first: who to call, why, and every call logged on the house.', null, function () { callListView(); }));
    return w;
  }
  function sxcOpenDoor(h) {
    var go = function () { S.region = h.r; S.area = null; S.flash = h.id; S.openDoor = h.id; S.returnTo = callListView; openArea(h.a); };
    if (S.regions && S.regions.length) go();
    else api('regions').then(function (j) { if (j.ok) S.regions = j.regions; go(); }).catch(go);
  }
  /* the facts and numbers of one home; opt.door: on the door card (no "Door card" button, the calls listed) */
  function sxcHome(h, opt, redraw) {
    opt = opt || {};
    var box = q('div', 'sxch' + (h.dnc ? ' sxdnc' : '')); box.setAttribute('data-sxc', h.id);
    var hd = q('div', 'sxhd');
    hd.appendChild(q('span', 'sxrank', '#' + h.rank));
    hd.appendChild(q('span', 'sxscore', 'Score ' + h.score));
    var l = sxcLast(h);
    if (h.dnc) hd.appendChild(q('span', 'sxst dnc', 'Do not call'));
    else if (l) hd.appendChild(q('span', 'sxst o-' + l.out, sxcName(l.out)));
    else hd.appendChild(q('span', 'sxst new', 'Not called yet'));
    box.appendChild(hd);
    if (!opt.door) box.appendChild(q('div', 'sxaddr', streetCase(h.addr) + ', ' + sxcTitle(h.city || h.tl) + (h.zip ? ' ' + h.zip : '')));
    var own = [h.fn, h.ln].filter(Boolean).join(' ');
    if (own) { var ow = q('div', 'sxown'); ow.appendChild(document.createTextNode('Owner: ')); ow.appendChild(q('b', null, sxcTitle(own))); if (h.occ === 'no') ow.appendChild(document.createTextNode(' (lives elsewhere)')); box.appendChild(ow); }
    if (h.why) box.appendChild(q('div', 'sxwhy', h.why.charAt(0).toUpperCase() + h.why.slice(1)));
    var f = ['Solar permit ' + monthName(h.pm)]; if (h.sm) f.push('last sale ' + monthName(h.sm)); if (h.inst) f.push(h.inst); if (!opt.door && h.tl) f.push(h.tl);
    box.appendChild(q('div', 'sxfacts', f.join(' · ')));
    var ph = q('div', 'sxph');
    if (h.dnc) ph.appendChild(q('span', 'sxnone', 'Do not call: the numbers are hidden for everyone.'));
    else if (!h.ph || !h.ph.length) ph.appendChild(q('span', 'sxnone', S.sxc && S.sxc.phonesBuilt ? 'No number found for this home.' : 'No numbers yet: the phone lookup has not been loaded.'));
    else h.ph.forEach(function (p) {
      if (p.reg) { ph.appendChild(q('span', 'sxreg', 'A number on the Do Not Call registry (not shown)')); return; }
      if (p.wrong) { var w = q('span', 'sxwrong'); w.appendChild(q('s', null, fmtPhone(p.n))); w.appendChild(document.createTextNode(' wrong number' + (typeof p.wrong === 'string' ? ' · ' + p.wrong : ''))); ph.appendChild(w); return; }
      var a = q('a', 'sxtel'); a.href = 'tel:+1' + p.n; a.appendChild(ico('phone', 2.2)); a.appendChild(document.createTextNode(fmtPhone(p.n)));
      if (p.t) a.appendChild(q('small', null, ' ' + p.t));
      ph.appendChild(a);
    });
    box.appendChild(ph);
    if (l && !opt.door) {
      var ll = q('div', 'sxlast', 'Last call: ' + sxcName(l.out) + ' · ' + l.by + ' · ' + fmtDay(l.at) + (sxcFu(h) ? ' · follow up ' + fmtDate(sxcFu(h)) : '') + (h.calls.length > 1 ? ' · ' + h.calls.length + ' calls' : ''));
      box.appendChild(ll);
      if (l.note) box.appendChild(q('div', 'sxnote', l.note));
    }
    if (opt.door && h.calls && h.calls.length) {
      var hl = q('div', 'sxhist'); hl.appendChild(q('small', null, 'Calls'));
      h.calls.slice().reverse().forEach(function (c) {
        var it = q('div', 'sxcall');
        it.appendChild(q('b', null, sxcName(c.out)));
        it.appendChild(document.createTextNode(' · ' + c.by + ' · ' + fmtDay(c.at) + ' ' + new Date(c.at * 1000).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }) + (c.n ? ' · ' + fmtPhone(c.n) : '') + (c.fu ? ' · follow up ' + fmtDate(c.fu) : '')));
        if (c.note) it.appendChild(q('div', 'sxnote', c.note));
        hl.appendChild(it);
      });
      box.appendChild(hl);
    } else if (opt.door) box.appendChild(q('div', 'sxlast', 'No calls logged yet.'));
    var acts = q('div', 'sxacts');
    if (!h.dnc) {
      var lg = q('button', 'sxlog', 'Log a call'); lg.type = 'button';
      lg.addEventListener('click', function () { if (box.querySelector('.sxform')) return; acts.hidden = true; box.appendChild(sxcForm(h, function (h2) { if (h2) sxcPut(h2); redraw(h2); }, function () { acts.hidden = false; })); });
      acts.appendChild(lg);
    }
    if (!opt.door && h.r && h.a) { var dc = q('button', 'lnk', 'Door card'); dc.type = 'button'; dc.addEventListener('click', function () { sxcOpenDoor(h); }); acts.appendChild(dc); }
    if (!opt.door && h.calls && h.calls.length > 1) {
      var hb = q('button', 'lnk', 'All ' + h.calls.length + ' calls'); hb.type = 'button';
      hb.addEventListener('click', function () { var o = box.querySelector('.sxhist'); if (o) { o.remove(); return; } var t = sxcHome(h, { door: true }, redraw).querySelector('.sxhist'); if (t) box.insertBefore(t, acts); });
      acts.appendChild(hb);
    }
    box.appendChild(acts);
    return box;
  }
  /* logging a call: what happened, which number, a note, a follow-up day */
  function sxcForm(h, done, cancel) {
    var f = q('div', 'sxform'), pick = '';
    f.appendChild(q('div', 'sxq', 'What happened?'));
    var grid = q('div', 'sxouts');
    SXC_ORDER.forEach(function (k) {
      var b = q('button', 'o-' + k, sxcName(k)); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('data-out', k);
      b.addEventListener('click', function () { pick = k; [].forEach.call(grid.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); fuw.classList.toggle('need', k === 'callback'); err.textContent = ''; });
      grid.appendChild(b);
    });
    f.appendChild(grid);
    var nums = (h.ph || []).filter(function (p) { return p.n && !p.wrong; }), sel = null;
    if (nums.length > 1) {
      var nl = q('label', 'sxfl'); nl.appendChild(q('span', null, 'Number called'));
      sel = q('select'); var o0 = q('option', null, 'Not sure'); o0.value = ''; sel.appendChild(o0);
      nums.forEach(function (p) { var o = q('option', null, fmtPhone(p.n) + (p.t ? ' (' + p.t + ')' : '')); o.value = p.n; sel.appendChild(o); });
      nl.appendChild(sel); f.appendChild(nl);
    }
    var fuw = q('label', 'sxfl sxfu'); fuw.appendChild(q('span', null, 'Follow up on (needed for Call back)'));
    var fu = q('input'); fu.type = 'date'; fu.min = sxcToday(); fuw.appendChild(fu); f.appendChild(fuw);
    var tl = q('label', 'sxfl'); tl.appendChild(q('span', null, 'Note'));
    var ta = q('textarea'); ta.maxLength = 500; ta.rows = 3; ta.placeholder = 'What they said, a good time to call, who answered'; tl.appendChild(ta); f.appendChild(tl);
    var err = q('div', 'err'); f.appendChild(err);
    var row = q('div', 'row');
    var sv = q('button', 'save', 'Save the call'); sv.type = 'button';
    sv.addEventListener('click', function () {
      if (!pick) { err.textContent = 'Pick what happened.'; return; }
      if (pick === 'callback' && !fu.value) { err.textContent = 'Pick the day to call back.'; return; }
      if (pick === 'dnc' && !window.confirm('Do not call: this home’s numbers will be hidden from everyone, for good. Save?')) return;
      sv.disabled = true; err.textContent = '';
      api('calllog', { body: { id: h.id, out: pick, n: sel ? sel.value : (nums.length === 1 ? nums[0].n : ''), note: ta.value, fu: fu.value } }).then(function (j) {
        sv.disabled = false;
        if (j._status === 401) return signinView('Signed out. Enter your code again.');
        if (!j.ok) { err.textContent = j.error || 'Could not save that.'; return; }
        toast('Call logged', sxcName(pick) + ' · ' + streetCase(h.addr), null);
        done(j.home);
      }).catch(function () { sv.disabled = false; err.textContent = 'No signal: the call was not saved. Try again.'; });
    });
    var cx = q('button', null, 'Cancel'); cx.type = 'button';
    cx.addEventListener('click', function () { f.remove(); if (cancel) cancel(); });
    row.appendChild(sv); row.appendChild(cx); f.appendChild(row);
    return f;
  }
  /* the door card: this home's call-list block and its calls (loads the list once a session) */
  function sxcDoorBlock(d) {
    if (!sxcOn() || S.region === SAMPLE_KEY) return null;
    if (!S.sxc) { if (!S.sxcAsk) sxcLoad().then(function (j) { if (j && j.ok && S.screen === 'doors') renderDoors(); }); return null; }
    var h = S.sxc.byId[d.id]; if (!h) return null;
    var b = q('div', 'hailx sxcard sxdoor'); b.appendChild(ico('phone', 2.2));
    var t = q('span'); t.appendChild(q('small', null, 'Call list'));
    t.appendChild(sxcHome(h, { door: true }, function () { if (S.screen === 'doors') renderDoors(); }));
    b.appendChild(t);
    return b;
  }
  /* the screen */
  function sxcMatch(h, F, today) {
    if (F.town && h.r !== F.town) return false;
    if (F.q) { var v = F.q.toUpperCase().replace(/\s+/g, ' '); if ((h.addr + ' ' + h.city + ' ' + h.zip).toUpperCase().indexOf(v) < 0) return false; }
    var l = sxcLast(h), o = F.out || 'open';
    if (o === 'all') return true;
    if (o === 'open') return !h.dnc && !(l && (l.out === 'appt' || l.out === 'notinterested'));
    if (o === 'new') return !l && !h.dnc;
    if (o === 'due') { var fu = sxcFu(h); return !!fu && fu <= today; }
    if (o === 'dnc') return h.dnc;
    return !!l && l.out === o && !h.dnc;
  }
  function callListView() {
    hideToast(); S.signin = null; S.screen = 'calllist'; foot.hidden = true; setDock(null);
    setBar('back', { title: 'Call list', sub: 'Solar homes, best first', back: chooseView, backLabel: 'Home' });
    view.textContent = '';
    var box = q('div', 'sxclist'); view.appendChild(box);
    box.appendChild(q('div', 'skel'));
    var F = S.sxcF = S.sxcF || { town: '', out: 'open', q: '' };
    sxcLoad(true).then(function (j) {
      if (S.screen !== 'calllist') return;
      box.textContent = '';
      if (j && j._status === 401) return signinView('Signed out. Enter your code again.');
      if (!j || !j.ok) { box.appendChild(q('div', 'msg bad', (j && j.error) || 'Could not load the call list.')); return; }
      if (!S.sxc.homes.length) { box.appendChild(q('div', 'msg', 'The call list is empty: no homes have been loaded yet.')); return; }
      var today = j.today || sxcToday();
      var bar = q('div', 'sxbar');
      var towns = {}; S.sxc.homes.forEach(function (h) { if (!towns[h.r]) towns[h.r] = [h.tl || h.r, 0]; towns[h.r][1]++; });
      var tsel = q('select'); tsel.setAttribute('aria-label', 'Town'); tsel.setAttribute('data-sxc', 'town');
      var t0 = q('option', null, 'Every town (' + S.sxc.homes.length.toLocaleString(LOCALE) + ')'); t0.value = ''; tsel.appendChild(t0);
      Object.keys(towns).sort(function (a, b) { return towns[a][0] < towns[b][0] ? -1 : 1; }).forEach(function (k) { var o = q('option', null, towns[k][0] + ' (' + towns[k][1] + ')'); o.value = k; tsel.appendChild(o); });
      tsel.value = F.town;
      var osel = q('select'); osel.setAttribute('aria-label', 'Outcome'); osel.setAttribute('data-sxc', 'out');
      [['open', 'To call (not closed)'], ['new', 'Not called yet'], ['due', 'Follow-ups due']].concat(SXC_ORDER.map(function (k) { return [k, sxcName(k)]; })).concat([['all', 'Every home']]).forEach(function (x) { var o = q('option', null, x[1]); o.value = x[0]; osel.appendChild(o); });
      osel.value = F.out;
      var si = q('input'); si.type = 'search'; si.placeholder = 'Search an address'; si.setAttribute('aria-label', 'Search an address'); si.value = F.q; si.autocomplete = 'off';
      [['Town', tsel], ['Outcome', osel], ['Address', si]].forEach(function (x) { var w = q('label', 'sxfl'); w.appendChild(q('span', null, x[0])); w.appendChild(x[1]); bar.appendChild(w); });
      box.appendChild(bar);
      var info = q('div', 'sxinfo'); box.appendChild(info);
      var list = q('div', 'sxrows'); box.appendChild(list);
      var more = q('button', 'sxmore'); more.type = 'button'; box.appendChild(more);
      var shown = SXC_PAGE, hits = [];
      var paint = function (keep) {
        if (!keep) { shown = SXC_PAGE; hits = S.sxc.homes.filter(function (h) { return sxcMatch(h, F, today); }); }
        list.textContent = '';
        var due = S.sxc.homes.filter(function (h) { var fu = sxcFu(h); return fu && fu <= today; }).length;
        info.textContent = hits.length.toLocaleString(LOCALE) + (hits.length === 1 ? ' home' : ' homes') + ' · score order' + (due ? ' · ' + due + ' follow-up' + (due === 1 ? '' : 's') + ' due' : '') +
          (S.sxc.phonesBuilt ? ' · numbers for ' + S.sxc.phonesHomes.toLocaleString(LOCALE) + ' homes' : ' · numbers not loaded yet');
        var redrawRow = function (h2) { if (!h2) return; var el = list.querySelector('[data-sxc="' + h2.id + '"]'); if (el) el.parentNode.replaceChild(sxcHome(h2, {}, redrawRow), el); };
        hits.slice(0, shown).forEach(function (h) { list.appendChild(sxcHome(h, {}, redrawRow)); });
        if (!hits.length) list.appendChild(q('div', 'msg', 'No homes match. Change the town, the outcome or the address.'));
        more.hidden = hits.length <= shown; more.textContent = 'Show ' + Math.min(SXC_PAGE, hits.length - shown) + ' more';
      };
      more.addEventListener('click', function () { shown += SXC_PAGE; paint(true); });
      tsel.addEventListener('change', function () { F.town = tsel.value; paint(); });
      osel.addEventListener('change', function () { F.out = osel.value; paint(); });
      var tm = null; si.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { F.q = si.value.trim(); paint(); }, 200); });
      paint();
    });
    window.scrollTo(0, 0);
  }
