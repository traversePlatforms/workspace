/* Ads from the post calendar, Peak only (2026-12-14, Matthew: "Is it possible for the post calendar to also post ads?" ... "yes build it for
 * peak, only i can start spending"). The screens: the Ads list (with its filter, the monthly cap and what the running ads could spend),
 * one ad (status, Meta's review, the numbers, Start / Pause / budget, the log) and the form ("Run as an ad" from a post, or "New ad").
 * The server decides every right (api/cal.php, post-calendar-tools/ads.php); the page only hides what it would refuse. Nothing spends until
 * Matthew presses Start spending on his own sign-in and confirms the amounts. Uses the page's own classes (sheet, box, seg, pill...). */
(function () {
  'use strict';
  var X = null, L = null, ME = null, filter = 'all', pushed = false;
  var css = '.adsh{z-index:25}.adgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.adtile{background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:8px 10px}'
    + '.adtile b{display:block;font-size:19px}.adtile small{color:var(--soft);font-size:12.5px}.adcard{display:grid;grid-template-columns:64px minmax(0,1fr);gap:12px;align-items:center;width:100%;text-align:left;background:var(--card);border:1px solid var(--line);border-left:4px solid var(--client);border-radius:12px;padding:10px;margin:0 0 8px}'
    + '.adcard>span{min-width:0}.adcard b{display:block}.adcard .line{display:block;color:var(--soft);font-size:13.5px;overflow-wrap:anywhere}.adset a{word-break:break-all}.adsh .sheetbody{overflow-wrap:anywhere}.adcard:hover{background:var(--accent2)}'
    + '.adsplit{width:100%;border-collapse:collapse;font-size:14px}.adsplit th,.adsplit td{padding:5px 6px;border-bottom:1px solid var(--line);text-align:right}.adsplit th:first-child{text-align:left;font-weight:500;color:var(--soft)}.adsplit thead th{color:var(--ink);font-weight:600}'
    + '.s-active{background:var(--okbg);color:var(--ok)}.s-rejected,.s-failed2{background:var(--warnbg);color:var(--warn)}.s-review{background:var(--note);color:var(--noteink)}'
    + '.adtot{font-weight:800;font-size:17px;margin:8px 0 0}.adplaces{display:grid;gap:6px}.adplace{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;padding:6px 10px;background:var(--bg)}'
    + '.adplace label{display:flex;align-items:center;gap:8px;flex:1;min-width:150px;font-weight:650;min-height:40px}.adplace input[type=checkbox]{width:22px;height:22px}.adplace select{width:auto;min-width:96px}'
    + '.adhits{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 0}.adhits button{border:1px solid var(--line);background:var(--card);border-radius:8px;padding:6px 10px;min-height:40px}'
    + '.adconf{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}.adconf .box{max-width:460px;width:100%;margin:0;max-height:92vh;overflow:auto}'
    + '.adconf .big{font-size:22px;font-weight:800;margin:6px 0}.adpv{max-width:420px;margin:0 auto;background:#fff;color:#050505;border:1px solid #dadde1;border-radius:10px;overflow:hidden;font:14px/1.38 system-ui,sans-serif}'
    + '.adpv img,.adpv video{display:block;width:100%;max-height:420px;object-fit:cover;background:#000}.adpv .t{padding:10px 12px;white-space:pre-wrap;word-wrap:break-word}.adpv .f{display:flex;align-items:center;gap:10px;justify-content:space-between;background:#f0f2f5;padding:10px 12px}'
    + '.adpv .f b{display:block}.adpv .f small{color:#65676b}.adpv .f span{background:#e4e6eb;border-radius:6px;padding:8px 12px;font-weight:700;white-space:nowrap}.adset{margin:0;padding-left:18px;font-size:14px}.adset li{margin:3px 0}'
    + '.adsh .row2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.adsh .row2>div{min-width:0}.adsh input[type=date]{min-width:0;max-width:100%;display:block}'
    + '@media (max-width:520px){.adgrid{grid-template-columns:1fr 1fr}.adtile b{font-size:17px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function el() { var d = document.getElementById('adsheet'); if (!d) { d = document.createElement('div'); d.id = 'adsheet'; d.className = 'sheet adsh'; d.hidden = true; document.body.appendChild(d); } return d; }
  function esc(s) { return X.esc(s); }
  function money(c) { c = +c || 0; return '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dol(n) { return '$' + (+n || 0).toFixed(2); }
  function num(n) { return (+n || 0).toLocaleString('en-US'); }
  function dlabel(d) { if (!d) return ''; var t = new Date(d + 'T12:00:00Z'); return t.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }); }
  function days(a, b) { if (!a || !b) return 0; return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5) + 1; }
  function pillClass(a) { var s = a.review && a.review.state; return s === 'rejected' ? 's-rejected' : a.state === 'failed' ? 's-failed2' : s === 'review' ? 's-review' : a.state === 'active' ? 's-active' : a.state === 'draft' ? '' : 's-removed'; }
  function show(h) { var d = el(); d.innerHTML = h; d.hidden = false; d.scrollTop = 0; document.body.style.overflow = 'hidden'; if (!pushed) { pushed = true; try { history.pushState(Object.assign({}, history.state || {}, { pc: 1, client: X.client.id, sheet: 'ads' }), '', location.pathname + location.search); } catch (e) {} } }
  function close() { var d = el(); d.hidden = true; d.innerHTML = ''; document.body.style.overflow = ''; if (pushed) { pushed = false; try { history.back(); } catch (e) {} } }
  window.addEventListener('popstate', function (e) { if (pushed && !(e.state && e.state.sheet === 'ads')) { pushed = false; var d = el(); d.hidden = true; d.innerHTML = ''; document.body.style.overflow = ''; } });
  function head(title, back) { return '<div class="sheethead"><button class="btn small ghost" id="adback" aria-label="Back">&#8592; Back</button><b>' + esc(title) + '</b></div><div class="sheetbody">'; }
  function wireBack(fn) { var b = document.getElementById('adback'); if (b) b.onclick = fn; }
  function load(sync) { return X.api('ads', null, sync ? '&sync=1' : '').then(function (j) { L = j; return j; }); }

  /* ---- the list ---- */
  function list(sync) {
    show(head('Ads · ' + X.client.name) + '<p class="empty">Loading…</p></div>'); wireBack(close);
    load(sync !== false).then(drawList).catch(function (e) { X.toast(e.message); });
  }
  function drawList() {
    var c = L.can, h = head('Ads · ' + X.client.name);
    /* 14 Dec (Matthew: "We dont need to set a cap for peak. When we make the ad through the post calendar we will see the monthly weekly or daily budget"): no cap box; what the running ads could spend this month stays */
    h += '<div class="box"><h3>Spending this month</h3><p class="empty" style="margin:0">In ' + esc(L.month) + ' the running ads could spend up to <b>' + money(L.monthMost) + '</b>.' + (L.cap > 0 ? ' Monthly cap ' + money(L.cap) + '.' : '') + '</p>'
      + (c.start ? '' : '<p class="empty" style="margin:4px 0 0">Only Matthew can start an ad or raise a budget.</p>') + '</div>';
    if (!L.token) h += '<div class="bad">The ads connection isn\'t on the server yet, so nothing can be sent to Meta. Drafts can still be written.</div>';
    if (c.make) h += '<div class="acts" style="margin:0 0 10px"><button class="btn" id="adnew">+ New ad</button><button class="btn ghost" id="adref">Refresh numbers</button></div>';
    else h += '<div class="acts" style="margin:0 0 10px"><button class="btn ghost" id="adref">Refresh numbers</button></div>';
    var f = [['all', 'All'], ['active', 'Running'], ['paused', 'Paused'], ['draft', 'Drafts'], ['ended', 'Ended']];
    h += '<div class="seg" role="group" aria-label="Show">' + f.map(function (x) { return '<button data-f="' + x[0] + '" aria-pressed="' + (filter === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div><div style="height:10px"></div>';
    var shown = L.ads.filter(function (a) { return filter === 'all' || (filter === 'paused' ? (a.state === 'paused' || a.state === 'built') : filter === 'draft' ? ['draft', 'failed', 'building'].indexOf(a.state) >= 0 : a.state === filter); });
    h += shown.length ? shown.map(function (a) {
      var r = a.results || {}, im = a.media || {};
      return '<button class="adcard" data-ad="' + esc(a.id) + '"><span class="thumb" style="' + (im.kind === 'image' ? 'background-image:url(\'' + esc(im.url) + '\')' : '') + '">' + (im.kind === 'video' ? 'Video' : '') + '</span><span style="min-width:0"><b>' + esc(a.name) + '</b>'
        + '<span class="tags"><span class="pill ' + pillClass(a) + '">' + esc(a.label) + '</span></span><span class="line">' + money(a.daily) + ' a day · ' + esc(dlabel(a.start)) + ' to ' + esc(dlabel(a.end)) + ' · at most ' + money(a.most) + '</span>'
        + (a.results ? '<span class="line">Spent ' + dol(r.spend) + ' · reach ' + num(r.reach) + ' · ' + num(r.linkClicks) + ' link clicks</span>' : '') + '</span></button>';
    }).join('') : '<p class="empty">' + (L.ads.length ? 'None here.' : 'No ads yet. Open a post and tap Run as an ad, or + New ad.') + '</p>';
    h += '</div>'; show(h); wireBack(close);
    var d = el();
    d.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filter = b.getAttribute('data-f'); drawList(); }; });
    d.querySelectorAll('[data-ad]').forEach(function (b) { b.onclick = function () { one(b.getAttribute('data-ad')); }; });
    if (document.getElementById('adnew')) document.getElementById('adnew').onclick = function () { form(null, null); };
    document.getElementById('adref').onclick = function () { list(true); };
    if (document.getElementById('capgo')) document.getElementById('capgo').onclick = function () {
      var v = parseFloat(document.getElementById('capv').value); if (!(v >= 0)) { X.toast('Type the cap in dollars.'); return; }
      if (!confirm('Set the monthly cap for Peak ads to $' + v + '?')) return;
      X.api('adcap', { cap: v }).then(function () { X.toast('Cap set to $' + v + ' a month.'); list(false); }).catch(function (e) { X.toast(e.message); });
    };
  }

  /* ---- one ad ---- */
  function one(id) {
    var a = L.ads.filter(function (x) { return x.id === id; })[0]; if (!a) return list();
    var c = L.can, r = a.results, im = a.media || {}, h = head(a.name);
    h += '<div class="tags" style="margin:0 0 10px"><span class="pill ' + pillClass(a) + '" id="adstate">' + esc(a.label) + '</span></div>';
    if (a.review && a.review.state === 'rejected') h += '<div class="bad"><b>Meta rejected it:</b> ' + esc(a.review.why) + '</div>';
    if (a.review && a.review.state === 'issues') h += '<div class="bad"><b>Meta flagged an issue:</b> ' + esc(a.review.why) + '</div>';
    if (a.state === 'failed') h += '<div class="bad"><b>Not made in Meta yet.</b> ' + esc(a.error) + (c.make ? '<div class="acts"><button class="btn small" id="adretry">Try again</button></div>' : '') + '</div>';
    if (a.state === 'building') h += '<div class="req">Meta is still processing the video. It carries on by itself within a few minutes.' + (c.make ? '<div class="acts"><button class="btn small ghost" id="adretry">Check now</button></div>' : '') + '</div>';
    if (a.syncError) h += '<p class="empty">Last read from Meta failed: ' + esc(a.syncError) + '</p>';
    /* money and the one action */
    var canStart = c.start && (a.state === 'built' || a.state === 'paused') && !(a.review && a.review.state === 'rejected');
    h += '<div class="box"><h3>Spending</h3><p style="margin:0">' + money(a.daily) + ' a day · ' + a.days + ' days (' + esc(dlabel(a.start)) + ' to ' + esc(dlabel(a.end)) + ') · <b>at most ' + money(a.most) + '</b></p>';
    if (a.state === 'active') h += '<p class="good" style="margin:8px 0 0">Running since ' + esc(a.started ? X.when(a.started.at) : '') + (a.started ? ' (started by ' + esc(a.started.by) + ')' : '') + '.</p>';
    if (canStart) h += '<div class="acts"><button class="btn flag wide" id="adstart">' + (a.state === 'paused' ? 'Start spending again' : 'Start spending') + '</button></div>';
    else if (a.state === 'built' || a.state === 'paused') h += '<p class="empty" style="margin:8px 0 0">Paused: nothing spends. Only Matthew can start it.</p>';
    if (c.pause && a.state === 'active') h += '<div class="acts"><button class="btn warn wide" id="adpause">Pause (stops spending)</button></div>';
    if (c.start && a.inMeta && a.state !== 'ended') h += '<details style="margin:10px 0 0"><summary><b>Change the budget or end date</b></summary><div class="row2"><div><label class="f" for="bdaily">Daily budget ($)</label><input type="text" inputmode="decimal" id="bdaily" value="' + (a.daily / 100) + '"></div><div><label class="f" for="bend">End date</label><input type="date" id="bend" value="' + esc(a.end) + '"></div></div><div class="adtot" id="btot"></div><div class="acts"><button class="btn small" id="bgo">Save the budget</button></div></details>';
    else if (c.start && a.inMeta && a.state === 'ended') h += '<details style="margin:10px 0 0"><summary><b>Run it longer</b></summary><div class="row2"><div><label class="f" for="bdaily">Daily budget ($)</label><input type="text" inputmode="decimal" id="bdaily" value="' + (a.daily / 100) + '"></div><div><label class="f" for="bend">New end date</label><input type="date" id="bend" value="' + esc(a.end) + '"></div></div><div class="adtot" id="btot"></div><div class="acts"><button class="btn small" id="bgo">Save (stays paused)</button></div></details>';
    h += '</div>';
    /* Facebook and Instagram side by side; the split (16 Dec 2026, Matthew: "i want them split between facebook and instagram") */
    var bp = a.byPlace, sp = a.split;
    if (bp || sp) {
      h += '<div class="box" id="adsplitbox"><h3>Facebook and Instagram</h3>';
      if (bp && (bp.facebook || bp.instagram)) {
        var cell = function (p, k, f) { var x = bp[p]; return '<td>' + (x ? f(x[k]) : '0') + '</td>'; };
        h += '<table class="adsplit"><thead><tr><th></th><th>Facebook</th><th>Instagram</th></tr></thead><tbody>'
          + [['Impressions', 'impressions', num], ['Clicks', 'clicks', num], ['Link clicks', 'linkClicks', num], ['Spent', 'spend', dol]].map(function (t) { return '<tr><th>' + t[0] + '</th>' + cell('facebook', t[1], t[2]) + cell('instagram', t[1], t[2]) + '</tr>'; }).join('')
          + '</tbody></table><p class="empty" style="margin:6px 0 0">As of ' + esc(X.when(bp.at)) + ', from Meta, since the ad was made' + (sp && sp.state === 'on' && sp.started ? ' (split since ' + esc(X.when(sp.started.at)) + ')' : '') + '.</p>';
      } else h += '<p class="empty" style="margin:0">No numbers by platform yet.</p>';
      if (sp && sp.state === 'on') h += '<p class="good" style="margin:8px 0 0">Split: Facebook only ' + money(sp.fb) + ' a day, Instagram only ' + money(sp.ig) + ' a day (' + money(a.daily) + ' in all).</p>';
      else if (sp && sp.state === 'ready') {
        h += '<p style="margin:8px 0 0">The Instagram half is made in Meta, paused: ' + money(sp.ig) + ' a day on Instagram only (feed, stories, reels). Start split moves this ad to Facebook only at ' + money(sp.fb) + ' a day and starts the Instagram half: still ' + money(a.daily) + ' a day in all.</p>';
        if (c.start && a.state === 'active') h += '<p class="empty" style="margin:6px 0 0">Changing the placements restarts Meta\'s learning on this ad (a few days of less even results).</p><div class="acts"><button class="btn flag wide" id="adsplitgo">Start split</button></div>';
        else h += '<p class="empty" style="margin:6px 0 0">' + (c.start ? 'Start split works while the ad is running.' : 'Only Matthew can start the split.') + '</p>';
      } else if (sp && sp.state === 'failed') h += '<p class="empty" style="margin:8px 0 0">The Instagram half was not made: ' + esc(sp.error) + '</p>';
      h += '</div>';
    }
    /* the numbers */
    h += '<div class="box"><h3>Results</h3>' + (r ? '<div class="adgrid">' + [['Spent', dol(r.spend)], ['Reach', num(r.reach)], ['Impressions', num(r.impressions)], ['Link clicks', num(r.linkClicks)], ['Landing page views', num(r.lpv)], ['Clicks (all)', num(r.clicks)], ['CTR', (+r.ctr || 0).toFixed(2) + '%'], ['Cost per click', dol(r.cpc)], ['Cost per link click', dol(r.cplc)]].map(function (t) { return '<div class="adtile"><b>' + t[1] + '</b><small>' + t[0] + '</small></div>'; }).join('') + '</div><p class="empty">As of ' + esc(X.when(r.at)) + ', from Meta, since the ad was made.</p>'
      : '<p class="empty">' + (a.inMeta ? 'No numbers yet: Meta reports once the ad has run.' : 'Numbers come once the ad is in Meta and has run.') + '</p>') + '<div class="acts"><button class="btn small ghost" id="adsync">Refresh</button>' + (a.managerUrl ? '<a class="btn small ghost" href="' + esc(a.managerUrl) + '" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Open in Ads Manager</a>' : '') + '</div></div>';
    /* what it is */
    h += '<div class="box"><h3>The ad</h3><div class="adpv">' + (im.kind === 'video' ? '<video src="' + esc(im.url) + '" controls playsinline muted preload="metadata"></video>' : '<img src="' + esc(im.url) + '" alt="The ad\'s picture">')
      + '<div class="t">' + esc(a.text) + '</div><div class="f"><div><small>' + esc((a.link || '').replace(/^https:\/\/(www\.)?/, '').split('/')[0]) + '</small><b>' + esc(a.headline) + '</b></div><span>' + esc(a.ctaLabel) + '</span></div></div>'
      + '<ul class="adset" style="margin-top:10px"><li>Link: <a href="' + esc(a.finalLink) + '" target="_blank" rel="noopener">' + esc(a.finalLink) + '</a></li><li>Where: ' + esc((a.area || []).map(function (x) { return x.name + ' ' + x.radius + ' mi'; }).join(', ')) + '</li><li>Ages ' + a.ageMin + '-' + a.ageMax + (a.ageMax >= 65 ? '+' : '') + (a.interests && a.interests.length ? ' · interested in ' + esc(a.interests.map(function (x) { return x.name; }).join(', ')) : '') + '</li>'
      + '<li>' + esc((a.places || []).map(function (p) { return p === 'fb' ? 'Facebook' : 'Instagram'; }).join(' and ')) + ' · for ' + esc(a.goalLabel.toLowerCase()) + '</li><li>Made by ' + esc(a.made.by) + ', ' + esc(X.when(a.made.at)) + (a.post ? ' from a post' : '') + '</li></ul>'
      + (c.make && !a.madeAny ? '<div class="acts"><button class="btn small" id="adedit">Change</button><button class="btn small" id="adsend">Send to Meta (paused)</button></div>' : '')
      + (c.make && a.state !== 'active' ? '<div class="acts"><button class="btn small ghost" id="adrm">' + (a.madeAny ? 'Take off the list' : 'Delete the draft') + '</button></div>' : '') + '</div>';
    h += '<div class="box"><h3>Log</h3><ul class="log">' + (a.log || []).slice().reverse().map(function (l) { return '<li>' + esc(X.when(l.at)) + ', ' + esc(l.by) + ': ' + esc(l.what) + (l.said ? ' <i>"' + esc(l.said) + '"</i>' : '') + '</li>'; }).join('') + '</ul></div></div>';
    show(h); wireBack(function () { drawList(); });
    var $ = function (i) { return document.getElementById(i); };
    var done = function (j, msg) { if (msg) X.toast(msg); return load(false).then(function () { one(id); }); };
    var err = function (b) { return function (e) { X.toast(e.message); if (b) b.disabled = false; }; };
    if ($('adsync')) $('adsync').onclick = function () { this.disabled = true; load(true).then(function () { one(id); }).catch(err(this)); };
    if ($('adretry')) $('adretry').onclick = function () { var b = this; b.disabled = true; X.api('adsend', { id: id }).then(function (j) { return done(j, j.ad.state === 'built' ? 'Made in Meta, paused.' : ''); }).catch(err(b)); };
    if ($('adsend')) $('adsend').onclick = function () { var b = this; b.disabled = true; X.api('adsend', { id: id }).then(function (j) { return done(j, j.ad.state === 'built' ? 'Made in Meta, paused. Nothing spends until Matthew presses Start.' : 'Not made: ' + (j.ad.error || '')); }).catch(err(b)); };
    if ($('adedit')) $('adedit').onclick = function () { form(a, null); };
    if ($('adrm')) $('adrm').onclick = function () { if (!confirm(a.madeAny ? 'Take this ad off the list? It stays paused in Meta.' : 'Delete this draft?')) return; X.api('adremove', { id: id }).then(function () { X.toast('Done.'); list(false); }).catch(err()); };
    if ($('adpause')) $('adpause').onclick = function () { var b = this; if (!confirm('Pause "' + a.name + '"? It stops spending now. Only Matthew can start it again.')) return; b.disabled = true; X.api('adpause', { id: id }).then(function (j) { return done(j, 'Paused.'); }).catch(err(b)); };
    if ($('adstart')) $('adstart').onclick = function () { startConfirm(a); };
    if ($('adsplitgo')) $('adsplitgo').onclick = function () { splitConfirm(a); };
    if ($('bgo')) {
      var tot = function () { var dv = parseFloat($('bdaily').value) || 0, n = days(a.start, $('bend').value); $('btot').textContent = n > 0 ? '$' + dv + ' a day (about ' + money(Math.round(dv * 100) * 7) + ' a week, ' + money(Math.round(dv * 30.4) * 100) + ' a month) × ' + n + ' days = at most ' + money(Math.round(dv * 100) * n) : ''; };
      $('bdaily').oninput = tot; $('bend').oninput = tot; tot();
      $('bgo').onclick = function () { var b = this, dv = parseFloat($('bdaily').value); if (!confirm('Change "' + a.name + '" to $' + dv + ' a day until ' + dlabel($('bend').value) + '? ' + $('btot').textContent + '.')) return; b.disabled = true; X.api('adbudget', { id: id, daily: dv, end: $('bend').value }).then(function (j) { return done(j, 'Budget saved.'); }).catch(err(b)); };
    }
  }
  function splitConfirm(a) {
    var sp = a.split, d = document.createElement('div'); d.className = 'adconf'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'adsct');
    d.innerHTML = '<div class="box"><h3 id="adsct">Split "' + esc(a.name) + '" between Facebook and Instagram?</h3>'
      + '<ul class="adset"><li>This ad: Facebook only (feed, stories, reels), ' + money(sp.fb) + ' a day.</li><li>The Instagram half: Instagram only (feed, stories, reels), ' + money(sp.ig) + ' a day, starts now.</li><li>Still ' + money(a.daily) + ' a day in all, same end date (' + esc(dlabel(a.end)) + ').</li></ul>'
      + '<p class="bad" style="margin:8px 0">Changing the placements restarts Meta\'s learning on this ad: results can be uneven for a few days.</p>'
      + '<label style="display:flex;gap:8px;align-items:flex-start;margin:0 0 8px"><input type="checkbox" id="adsclearn"> <span>I understand the learning restarts.</span></label>'
      + '<label class="f" for="adscsaid">Your words <small>(optional, kept in the log)</small></label><input type="text" id="adscsaid" maxlength="300">'
      + '<div class="acts"><button class="btn flag" id="adscgo" disabled>Start split</button><button class="btn ghost" id="adscno">Cancel</button></div></div>';
    document.body.appendChild(d); document.getElementById('adscno').focus();
    var go = document.getElementById('adscgo');
    document.getElementById('adsclearn').onchange = function () { go.disabled = !this.checked; };
    document.getElementById('adscno').onclick = function () { d.remove(); };
    go.onclick = function () {
      var b = this; b.disabled = true;
      X.api('adsplit', { id: a.id, confirm: { fb: sp.fb, ig: sp.ig }, learning: document.getElementById('adsclearn').checked, said: document.getElementById('adscsaid').value })
        .then(function () { d.remove(); X.toast('Split: Facebook ' + money(sp.fb) + ' and Instagram ' + money(sp.ig) + ' a day.'); return load(false).then(function () { one(a.id); }); })
        .catch(function (e) { b.disabled = false; X.toast(e.message, true); });
    };
  }
  function startConfirm(a) {
    var others = L.monthMost, d = document.createElement('div'); d.className = 'adconf'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'adcft');
    d.innerHTML = '<div class="box"><h3 id="adcft">Start spending on "' + esc(a.name) + '"?</h3><p style="margin:0">' + money(a.daily) + ' a day × ' + a.days + ' days, ' + esc(dlabel(a.start)) + ' to ' + esc(dlabel(a.end)) + '.</p>'
      + '<p class="big">The most it can spend: ' + money(a.most) + '</p><p class="empty" style="margin:0 0 8px">' + money(a.daily) + ' a day is about ' + money(a.daily * 7) + ' a week and ' + money(Math.round(a.daily * 30.4 / 100) * 100) + ' a month. Meta can go a little over the daily budget on a busy day, not over the week\'s total. The running ads could already spend up to ' + money(others) + ' in ' + esc(L.month) + (L.cap > 0 ? ' (monthly cap ' + money(L.cap) + ')' : '') + '.'
      + (a.review && a.review.state === 'review' ? ' Meta is still reviewing it: it starts once approved.' : a.review && a.review.state === 'notyet' ? ' Meta reviews it once you start it (usually within a day); it runs once approved.' : '') + '</p>'
      + '<label class="f" for="adsaid">Your words <small>(optional, kept in the log)</small></label><input type="text" id="adsaid" maxlength="300">'
      + '<div class="acts"><button class="btn flag" id="adcfgo">Start spending</button><button class="btn ghost" id="adcfno">Cancel</button></div></div>';
    document.body.appendChild(d); document.getElementById('adcfno').focus();
    document.getElementById('adcfno').onclick = function () { d.remove(); };
    document.getElementById('adcfgo').onclick = function () {
      var b = this; b.disabled = true;
      X.api('adstart', { id: a.id, confirm: { daily: a.daily, days: a.days, most: a.most }, said: document.getElementById('adsaid').value }).then(function () { d.remove(); X.toast('Started. It spends up to ' + money(a.daily) + ' a day.'); return load(false).then(function () { one(a.id); }); })
        .catch(function (e) { b.disabled = false; X.toast(e.message, true); });
    };
  }

  /* ---- the form ---- */
  function firstUrl(t) { var m = /(https:\/\/[^\s<>"]+)/.exec(t || ''); return m ? m[1].replace(/[.,;:!?)]+$/, '') : ''; }
  function addDays(d, n) { var t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function form(a, post) {
    var today = L.today, F = a ? JSON.parse(JSON.stringify(a)) : { text: '', headline: '', cta: 'LEARN_MORE', link: '', daily: 1000, start: addDays(today, 1), end: addDays(today, 14), area: [{ preset: 'cos', radius: 15 }], ageMin: 18, ageMax: 65, interests: [], places: ['fb', 'ig'], goal: 'lpv', media: null, post: null };
    if (post) {
      var im = (post.images || [])[0]; F.post = post.id; F.text = post.fb || post.ig || ''; F.link = firstUrl(F.text); F.media = im ? { file: im.file, url: im.url, kind: im.kind === 'video' ? 'video' : 'image' } : null;
    }
    var presetOn = {}; (F.area || []).forEach(function (x) { if (x.preset) presetOn[x.preset] = x.radius; });
    var custom = (F.area || []).filter(function (x) { return !x.preset; });
    function draw() {
      var h = head(a ? 'Change the ad' : post ? 'Run as an ad' : 'New ad');
      h += '<div class="req" style="margin:0 0 12px"><b>Nothing spends until Matthew presses Start spending.</b> Saving makes the ad in Peak\'s ad account, paused, and Meta reviews it.</div>';
      h += '<div class="box"><h3>Photo or video</h3>' + (F.media ? '<div class="adpv" style="max-width:260px;margin:0">' + (F.media.kind === 'video' ? '<video src="' + esc(F.media.url) + '" controls playsinline muted preload="metadata"></video>' : '<img src="' + esc(F.media.url) + '" alt="The ad\'s picture">') + '</div>' : '<p class="empty">None yet.</p>')
        + '<div class="acts"><button class="btn small ghost" id="fmedia">' + (F.media ? 'Use a different photo or video' : 'Add a photo or video') + '</button></div><p class="empty">Real photos or video only, never AI pictures. Square or 4:5 works best.</p><input type="file" id="ffile" accept="image/jpeg,image/png,video/mp4,video/quicktime,.mp4,.mov" hidden></div>';
      h += '<div class="box"><h3>Words</h3><label class="f" for="ftext">Primary text <small>(above the picture)</small></label><textarea id="ftext">' + esc(F.text) + '</textarea>'
        + '<label class="f" for="fhead">Headline <small>(under the picture; short)</small></label><input type="text" id="fhead" maxlength="120" value="' + esc(F.headline) + '">'
        + '<div class="row2"><div><label class="f" for="fcta">Button</label><select id="fcta">' + Object.keys(L.ctas).map(function (k) { return '<option value="' + k + '"' + (F.cta === k ? ' selected' : '') + '>' + esc(L.ctas[k]) + '</option>'; }).join('') + '</select></div>'
        + '<div><label class="f" for="fgoal">Goal</label><select id="fgoal">' + Object.keys(L.goals).map(function (k) { return '<option value="' + k + '"' + (F.goal === k ? ' selected' : '') + '>' + esc(L.goals[k]) + '</option>'; }).join('') + '</select></div></div>'
        + '<label class="f" for="flink">Link <small>(where the button goes; https://)</small></label><input type="text" inputmode="url" id="flink" value="' + esc(F.link) + '" placeholder="https://peakpickleball.us/..."><p class="empty">Tracking tags (utm) are added so the club\'s site shows visits from the ad.</p></div>';
      h += '<div class="box"><h3>Money and dates</h3><div class="row2"><div><label class="f" for="fdaily">Daily budget ($)</label><input type="text" inputmode="decimal" id="fdaily" value="' + (F.daily / 100) + '"></div><div></div></div>'
        + '<div class="row2"><div><label class="f" for="fstart">Start</label><input type="date" id="fstart" value="' + esc(F.start) + '" min="' + esc(today) + '"></div><div><label class="f" for="fend">End</label><input type="date" id="fend" value="' + esc(F.end) + '" min="' + esc(today) + '"></div></div><div class="adtot" id="ftot"></div></div>';
      h += '<div class="box"><h3>Who sees it</h3><label class="f">Places</label><div class="adplaces">' + Object.keys(L.places).map(function (k) {
        var p = L.places[k], on = presetOn[k] != null, r = on ? presetOn[k] : p.radius;
        return '<div class="adplace"><label><input type="checkbox" data-pp="' + k + '"' + (on ? ' checked' : '') + '>' + esc(p.name) + '</label><select data-pr="' + k + '" aria-label="Miles around ' + esc(p.name) + '">' + [10, 12, 15, 20, 21, 25, 30].map(function (m) { return '<option' + (m === r ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select><span>mi</span></div>';
      }).join('') + custom.map(function (x, i) { return '<div class="adplace"><label>' + esc(x.name) + (x.region ? ', ' + esc(x.region) : '') + '</label><select data-cr="' + i + '" aria-label="Miles">' + [10, 12, 15, 20, 25, 30, 40, 50].map(function (m) { return '<option' + (m === x.radius ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select><span>mi</span><button class="btn small ghost" data-cx="' + i + '">Remove</button></div>'; }).join('') + '</div>'
        + '<label class="f" for="fcity">Another city <small>(type, then pick)</small></label><input type="text" id="fcity" autocomplete="off"><div class="adhits" id="fcityhits"></div>'
        + '<div class="row2"><div><label class="f" for="fa0">Age from</label><select id="fa0">' + ages(F.ageMin) + '</select></div><div><label class="f" for="fa1">to</label><select id="fa1">' + ages(F.ageMax, true) + '</select></div></div>'
        + '<label class="f">Interests <small>(optional)</small></label><div class="adhits" id="fints">' + uniq(L.interests.concat(F.interests)).map(function (x) { var on = F.interests.some(function (y) { return y.id === x.id; }); return '<button data-int="' + esc(x.id) + '" data-name="' + esc(x.name) + '" aria-pressed="' + on + '"' + (on ? ' style="background:var(--client);color:#fff"' : '') + '>' + esc(x.name) + '</button>'; }).join('') + '</div>'
        + '<input type="text" id="fint" autocomplete="off" placeholder="Search interests" style="margin-top:6px" aria-label="Search interests"><div class="adhits" id="finthits"></div>'
        + '<label class="f">Where it shows</label><div class="seg" role="group" aria-label="Where it shows"><button data-pl="fb" aria-pressed="' + (F.places.indexOf('fb') >= 0) + '">Facebook</button><button data-pl="ig" aria-pressed="' + (F.places.indexOf('ig') >= 0) + '">Instagram</button></div>'
        + '<p class="empty">Only the places above: no statewide or nationwide audience, and Meta\'s Advantage audience is off.</p></div>';
      h += '<div class="err" id="ferr"></div><div class="acts" style="margin-bottom:24px"><button class="btn flag" id="fsend">Save and send to Meta (paused)</button><button class="btn ghost" id="fdraft">Save as a draft</button></div></div>';
      show(h); wire();
    }
    function ages(v, top) { var o = ''; for (var i = 18; i <= 65; i++) o += '<option value="' + i + '"' + (i === v ? ' selected' : '') + '>' + i + (top && i === 65 ? '+' : '') + '</option>'; return o; }
    function uniq(a) { var s = {}; return a.filter(function (x) { if (s[x.id]) return false; s[x.id] = 1; return true; }); }
    function read() {
      var $ = function (i) { return document.getElementById(i); };
      F.text = $('ftext').value; F.headline = $('fhead').value; F.cta = $('fcta').value; F.goal = $('fgoal').value; F.link = $('flink').value.trim();
      F.daily = Math.round((parseFloat($('fdaily').value) || 0) * 100); F.start = $('fstart').value; F.end = $('fend').value; F.ageMin = +$('fa0').value; F.ageMax = +$('fa1').value;
      presetOn = {}; el().querySelectorAll('[data-pp]').forEach(function (c) { if (c.checked) presetOn[c.getAttribute('data-pp')] = +el().querySelector('[data-pr="' + c.getAttribute('data-pp') + '"]').value; });
      el().querySelectorAll('[data-cr]').forEach(function (s) { custom[+s.getAttribute('data-cr')].radius = +s.value; });
    }
    function total() { read(); var n = days(F.start, F.end), t = document.getElementById('ftot'); t.textContent = F.daily > 0 && n > 0 ? '$' + (F.daily / 100) + ' a day (about ' + money(F.daily * 7) + ' a week, ' + money(Math.round(F.daily * 30.4 / 100) * 100) + ' a month) × ' + n + ' days = at most ' + money(F.daily * n) : 'Type a daily budget and pick the dates.'; }
    var tmr = null;
    function search(input, box, action, pick) {
      input.oninput = function () { clearTimeout(tmr); var q = input.value.trim(); if (q.length < 2) { box.innerHTML = ''; return; }
        tmr = setTimeout(function () { X.api(action, null, '&q=' + encodeURIComponent(q)).then(function (j) { box.innerHTML = j.items.map(function (x, i) { return '<button data-hit="' + i + '">' + esc(x.name) + (x.region ? ', ' + esc(x.region) : '') + '</button>'; }).join('') || '<span class="empty">Nothing found.</span>';
          box.querySelectorAll('[data-hit]').forEach(function (b) { b.onclick = function () { read(); pick(j.items[+b.getAttribute('data-hit')]); draw(); }; }); }).catch(function (e) { box.textContent = e.message; }); }, 350); };
    }
    function wire() {
      var $ = function (i) { return document.getElementById(i); };
      wireBack(function () { if (a) one(a.id); else drawList(); });
      ['fdaily', 'fstart', 'fend'].forEach(function (i) { $(i).oninput = total; }); total();
      $('fmedia').onclick = function () { $('ffile').click(); };
      $('ffile').onchange = function () {
        var f = this.files[0]; if (!f) return; read(); var fd = new FormData(); fd.append('file', f, f.name); $('fmedia').disabled = true; $('fmedia').textContent = 'Uploading…';
        X.api('adupload', fd).then(function (j) { F.media = j.media; F.post = F.post || null; draw(); }).catch(function (e) { X.toast(e.message); draw(); });
      };
      el().querySelectorAll('[data-pl]').forEach(function (b) { b.onclick = function () { read(); var k = b.getAttribute('data-pl'), i = F.places.indexOf(k); if (i >= 0) F.places.splice(i, 1); else F.places.push(k); draw(); }; });
      el().querySelectorAll('[data-int]').forEach(function (b) { b.onclick = function () { read(); var id = b.getAttribute('data-int'); if (F.interests.some(function (x) { return x.id === id; })) F.interests = F.interests.filter(function (x) { return x.id !== id; }); else F.interests.push({ id: id, name: b.getAttribute('data-name') }); draw(); }; });
      el().querySelectorAll('[data-cx]').forEach(function (b) { b.onclick = function () { read(); custom.splice(+b.getAttribute('data-cx'), 1); draw(); }; });
      search($('fcity'), $('fcityhits'), 'adgeo', function (x) { if (!custom.some(function (y) { return y.key === x.key; })) custom.push({ key: x.key, name: x.name, region: x.region, radius: 15 }); });
      search($('fint'), $('finthits'), 'adinterest', function (x) { if (!F.interests.some(function (y) { return y.id === x.id; })) F.interests.push({ id: x.id, name: x.name }); });
      var go = function (send) { return function () {
        read(); var b = this; $('ferr').textContent = '';
        var body = { id: a ? a.id : '', post: F.post || '', text: F.text, headline: F.headline, cta: F.cta, link: F.link, daily: F.daily / 100, start: F.start, end: F.end, ageMin: F.ageMin, ageMax: F.ageMax, interests: F.interests, places: F.places, goal: F.goal, media: F.media ? { file: F.media.file } : null, send: send,
          area: Object.keys(presetOn).map(function (k) { return { preset: k, radius: presetOn[k] }; }).concat(custom.map(function (x) { return { key: x.key, name: x.name, region: x.region, radius: x.radius }; })) };
        b.disabled = true; b.textContent = send ? 'Sending to Meta…' : 'Saving…';
        X.api('adsave', body).then(function (j) { X.toast(j.ad.state === 'built' ? 'Made in Meta, paused. Nothing spends until Matthew presses Start.' : j.ad.state === 'failed' ? 'Saved, but Meta refused: see the ad.' : 'Saved as a draft.', j.ad.state === 'failed'); return load(false).then(function () { one(j.ad.id); }); })
          .catch(function (e) { $('ferr').textContent = e.message; b.disabled = false; b.textContent = send ? 'Save and send to Meta (paused)' : 'Save as a draft'; });
      }; };
      $('fsend').onclick = go(true); $('fdraft').onclick = go(false);
    }
    draw();
  }

  window.PCAds = {
    /* ctx: { api, esc, toast, when, client } from the page */
    openList: function (ctx) { X = ctx; list(true); },
    fromPost: function (ctx, post) { X = ctx; load(false).then(function () { show(''); form(null, post); }).catch(function (e) { X.toast(e.message); }); },
    newAd: function (ctx) { X = ctx; load(false).then(function () { form(null, null); }).catch(function (e) { X.toast(e.message); }); }
  };
})();
