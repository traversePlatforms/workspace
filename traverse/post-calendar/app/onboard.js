/* The brand guide interview (2026-12-11; Matthew approved the design 11 Dec): the first time the named person opens Posts (Cammie, on Peak's
 * calendar), J.A.R.V.I.S. greets her and asks about 21 questions, one at a time: tap-to-pick chips plus "Type my own" on every one, two upload
 * questions, and a rows question for series and events. Back, Maybe later, a progress bar; it saves as she goes and picks up where she left off.
 * Her answers become Peak's brand guide; Finish asks J.A.R.V.I.S. to build her calendar as drafts. A "Brand guide" item in the menu reopens it.
 * HIDDEN until Matthew switches it on (server: onboarding.json); his own sign-in gets "Brand guide" to read her answers and a full preview of
 * his own (kept apart, never built). Server side: post-calendar-tools/onboard.php and onboard-api.php. Peak navy #1F3D67, cyan #23C5E2. */
(function () {
  'use strict';
  var O = { api: null, st: null, pv: false, step: 0, ans: {}, ups: [], qs: [], saving: null, el: null, busy: 0 };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function q(path) { return path + (O.pv ? (path.indexOf('?') < 0 ? '?' : '&') + 'preview=1' : ''); }
  function css() {
    if ($('ob-css')) return;
    var s = document.createElement('style'); s.id = 'ob-css';
    s.textContent = '.ob{position:fixed;inset:0;z-index:45;background:#eef4fa;overflow:auto;-webkit-overflow-scrolling:touch;color:#13233a;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}'
      + '.ob *{box-sizing:border-box}.obtop{position:sticky;top:0;z-index:2;background:#1F3D67;color:#fff;padding:12px 16px calc(10px);padding-top:max(12px,env(safe-area-inset-top))}'
      + '.obtop .r{display:flex;align-items:center;gap:10px;max-width:680px;margin:0 auto}.obtop b{flex:1;font-size:16px}.obtop small{opacity:.85;font-size:13px}'
      + '.obtop button{border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff;border-radius:999px;padding:7px 12px;font-weight:700;font-size:14px;min-height:38px}'
      + '.obbar{max-width:680px;margin:10px auto 0;height:6px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden}.obbar i{display:block;height:100%;background:#23C5E2;border-radius:3px;transition:width .25s}'
      + '.obpv{background:#23C5E2;color:#0f2440;text-align:center;font-weight:700;font-size:13px;padding:5px 10px}'
      + '.obw{max-width:680px;margin:0 auto;padding:18px 16px 130px}.obsec{font-size:12.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#1593ad;margin:4px 0 6px}'
      + '.obj{display:flex;gap:10px;align-items:flex-start;margin:0 0 14px}.obav{flex:none;width:40px;height:40px;border-radius:50%;background:#1F3D67;color:#23C5E2;display:grid;place-items:center;font-weight:900;font-size:15px;box-shadow:0 0 0 3px #23C5E2 inset}'
      + '.obq{background:#fff;border-radius:4px 16px 16px 16px;padding:12px 14px;box-shadow:0 1px 3px rgba(15,36,64,.1);flex:1}.obq h2{font-size:20px;line-height:1.25;margin:0;color:#1F3D67;text-transform:none;letter-spacing:0}.obq p{margin:6px 0 0;color:#4a5d75;font-size:14.5px}'
      + '.obgreet p{margin:0 0 10px;font-size:16px;color:#13233a}.obgreet p:first-child{font-size:21px;font-weight:800;color:#1F3D67}'
      + '.obpart{background:#fff;border-radius:14px;padding:14px;margin:0 0 12px;box-shadow:0 1px 3px rgba(15,36,64,.08)}.obpart>label{display:block;font-weight:800;font-size:14.5px;margin:0 0 8px;color:#1F3D67}'
      + '.obchips{display:flex;flex-wrap:wrap;gap:8px}.obchips button{border:1.5px solid #c9d6e6;background:#f7fafd;color:#13233a;border-radius:999px;padding:9px 15px;font:600 15px/1.2 inherit;min-height:42px;cursor:pointer}'
      + '.obchips button[aria-pressed="true"]{background:#1F3D67;border-color:#1F3D67;color:#fff}.obchips button[aria-pressed="true"]:before{content:"\\2713  ";color:#23C5E2}'
      + '.obown{margin-top:10px}.obown summary,.obown .obl{font-weight:700;font-size:14px;color:#1593ad;cursor:pointer;list-style:none;padding:4px 0}.obown summary::-webkit-details-marker{display:none}'
      + '.ob textarea,.ob input[type=text],.ob input[type=date]{width:100%;border:1.5px solid #c9d6e6;border-radius:10px;background:#fff;padding:10px;font:inherit;color:inherit;margin-top:6px}.ob textarea{min-height:70px;resize:vertical}.ob textarea.big{min-height:150px}'
      + '.ob textarea:focus,.ob input:focus,.obchips button:focus-visible,.obfoot button:focus-visible{outline:2px solid #23C5E2;outline-offset:2px}'
      + '.obfoot{position:fixed;left:0;right:0;bottom:0;z-index:3;background:#fff;border-top:1px solid #d5e0ec;padding:10px 16px;padding-bottom:max(10px,env(safe-area-inset-bottom))}.obfoot .r{display:flex;gap:10px;max-width:680px;margin:0 auto;align-items:center}'
      + '.obfoot button{border:0;border-radius:12px;font:700 16px/1 inherit;min-height:48px;padding:0 18px;cursor:pointer}.obgo{flex:1;background:#1F3D67;color:#fff}.obgo:disabled{opacity:.5}.obback{background:#e3ebf4;color:#1F3D67}.oblater{background:none;color:#4a5d75;text-decoration:underline;padding:0 6px!important}'
      + '.obups{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin-top:10px}.obup{position:relative;aspect-ratio:1;border-radius:10px;overflow:hidden;background:#dfe8f2 center/cover no-repeat;display:grid;place-items:center;font-size:12px;font-weight:700;color:#1F3D67}'
      + '.obup button{position:absolute;top:4px;right:4px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(15,36,64,.8);color:#fff;font-weight:800}.obup em{position:absolute;left:0;right:0;bottom:0;background:rgba(15,36,64,.7);color:#fff;font-style:normal;padding:2px 4px;font-size:11px}'
      + '.obdrop{display:flex;flex-direction:column;align-items:center;gap:6px;border:2px dashed #23C5E2;border-radius:14px;padding:22px 12px;background:#f2fbfd;text-align:center;cursor:pointer;color:#1F3D67;font-weight:700}.obdrop small{display:block;margin-top:6px;font-weight:500;color:#4a5d75}'
      + '.obrow{border:1.5px solid #d5e0ec;border-radius:12px;padding:12px;margin:0 0 10px;background:#fbfdff}.obrow h4{margin:0 0 6px;display:flex;justify-content:space-between;align-items:center;color:#1F3D67;font-size:15px}.obrow h4 button{border:0;background:none;color:#b3261e;font-weight:700;font-size:14px;cursor:pointer}'
      + '.obrow .lab{font-size:13px;font-weight:700;color:#4a5d75;margin:10px 0 4px}.ob2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.obadd{border:1.5px dashed #1F3D67;background:#fff;color:#1F3D67;border-radius:12px;padding:12px;width:100%;font:700 15px inherit;cursor:pointer;min-height:46px}'
      + '.obsum{background:#fff;border-radius:14px;padding:14px 16px;margin:0 0 12px;box-shadow:0 1px 3px rgba(15,36,64,.08)}.obsum h3{margin:0 0 6px;font-size:15px;color:#1F3D67}.obsum .n{font-size:34px;font-weight:900;color:#1F3D67;line-height:1}.obsum .g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}.obsum .g div{background:#eef4fa;border-radius:10px;padding:10px 4px}.obsum .g small{display:block;font-size:12.5px;color:#4a5d75;margin-top:4px}'
      + '.obans{border-top:1px solid #e3ebf4;padding:10px 0}.obans:first-child{border-top:0}.obans b{display:block;font-size:14px;color:#1F3D67}.obans span{display:block;font-size:14.5px;white-space:pre-wrap}.obans button{float:right;border:0;background:#e3ebf4;color:#1F3D67;border-radius:8px;padding:5px 10px;font-weight:700;font-size:13px;margin-left:8px}'
      + '.obnote{font-size:13.5px;color:#4a5d75;margin:6px 0 0}.oberr{color:#b3261e;font-weight:700;font-size:14px;margin:8px 0 0}'
      + '@media (min-width:900px){.obq h2{font-size:23px}.obw{padding-top:28px}}';
    document.head.appendChild(s);
  }
  /* ---- answers ---- */
  function part(qid, key) { var a = O.ans[qid] = O.ans[qid] || {}; var p = a[key] = a[key] || {}; if (!p.picks) p.picks = []; if (p.own == null) p.own = ''; return p; }
  function filled(Q) {
    return Q.parts.some(function (P) {
      var a = (O.ans[Q.id] || {})[P.key] || {};
      if (P.kind === 'upload') return O.ups.some(function (u) { return u.kind === P.up; });
      if (P.kind === 'rows') return ((a.series || []).length + (a.events || []).length) > 0;
      if (P.kind === 'perplat') return Object.keys(a.per || {}).some(function (k) { var x = a.per[k]; return (x.picks || []).length || (x.own || '').trim(); }) || (a.own || '').trim();
      return (a.picks || []).length || (a.own || '').trim();
    });
  }
  function say(Q) {
    var out = [];
    Q.parts.forEach(function (P) {
      var a = (O.ans[Q.id] || {})[P.key] || {}, lab = P.label ? P.label + ': ' : '', t = '';
      if (P.kind === 'upload') { var n = O.ups.filter(function (u) { return u.kind === P.up; }).length; t = n ? n + ' file' + (n === 1 ? '' : 's') : ''; }
      else if (P.kind === 'rows') { t = (a.series || []).filter(function (r) { return r.name; }).map(function (r) { return r.name + ' (' + (r.often || 'every week') + (r.day ? ', ' + r.day : '') + (r.start ? ', ' + r.start : '') + (r.end ? ' to ' + r.end : '') + ')'; }).concat((a.events || []).filter(function (r) { return r.name; }).map(function (r) { return r.name + ' on ' + (r.date || '?') + ', ' + (r.ahead || '2') + ' weeks ahead'; })).join('\n'); }
      else if (P.kind === 'perplat') { t = Object.keys(a.per || {}).map(function (k) { var x = a.per[k]; var v = (x.picks || []).join(', ') + ((x.own || '').trim() ? ' ' + x.own.trim() : ''); return v.trim() ? k + ': ' + v.trim() : ''; }).filter(Boolean).join(', '); }
      else t = (a.picks || []).join(', ') + ((a.own || '').trim() ? ((a.picks || []).length ? '; ' : '') + a.own.trim() : '');
      if (t) out.push(lab + t);
    });
    return out.join('\n');
  }
  function save(extra) {
    if (O.st && !O.st.mine && !O.pv) return Promise.resolve();
    var b = Object.assign({ step: O.step, answers: O.ans, preview: O.pv }, extra || {});
    O.saving = O.api('obsave', b).catch(function (e) { toastErr(e.message); });
    return O.saving;
  }
  function toastErr(m) { var e = $('oberr'); if (e) e.textContent = m; }
  /* ---- drawing ---- */
  function shell(body, foot, title) {
    var n = O.qs.length, pct = O.step <= 0 ? 0 : Math.min(100, Math.round(100 * Math.min(O.step, n) / n));
    var h = '<div class="obtop"><div class="r"><b>' + esc(title || 'Your brand guide') + '<br><small>' + (O.step > 0 && O.step <= n ? 'Question ' + O.step + ' of ' + n : (O.step > n ? 'All done' : 'J.A.R.V.I.S.')) + '</small></b><button type="button" data-ob="close">' + (O.st && !O.st.mine && !O.pv ? 'Close' : 'Maybe later') + '</button></div>'
      + '<div class="obbar"><i style="width:' + pct + '%"></i></div></div>' + (O.pv ? '<div class="obpv">Preview: your own answers, kept apart. Nothing is built and Cammie sees none of it.</div>' : '')
      + '<div class="obw" id="obw">' + body + '<div class="oberr" id="oberr"></div></div>' + (foot ? '<div class="obfoot"><div class="r">' + foot + '</div></div>' : '');
    O.el.innerHTML = h; O.el.scrollTop = 0;
  }
  function chips(list, sel, attrs) { return '<div class="obchips" role="group">' + list.map(function (c) { return '<button type="button" ' + attrs + ' data-v="' + esc(c) + '" aria-pressed="' + (sel.indexOf(c) >= 0) + '">' + esc(c) + '</button>'; }).join('') + '</div>'; }
  function own(qid, key, val, ph, big) {
    var open = (val || '').trim() !== '';
    return '<details class="obown"' + (open ? ' open' : '') + '><summary>&#9998; Type my own</summary><textarea' + (big ? ' class="big"' : '') + ' data-own="' + qid + '|' + key + '" placeholder="' + esc(ph || 'Type it your way') + '">' + esc(val) + '</textarea></details>';
  }
  function greet() {
    O.step = 0;
    var g = String(O.st.greeting || '').split('\n').map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
    shell('<div class="obj"><div class="obav">J</div><div class="obq obgreet" id="obgreet">' + g + '</div></div>',
      '<button type="button" class="oblater" data-ob="close">Maybe later</button><button type="button" class="obgo" data-ob="start">Let\'s start</button>', 'Welcome');
  }
  function show(i) {
    O.step = i; var Q = O.qs[i - 1]; if (!Q) return review();
    var h = '<div class="obsec">' + esc(Q.sec) + '</div><div class="obj"><div class="obav">J</div><div class="obq"><h2 id="obh">' + esc(Q.q) + '</h2>' + (Q.hint ? '<p>' + esc(Q.hint) + '</p>' : '') + '</div></div>';
    Q.parts.forEach(function (P) { h += '<div class="obpart" data-part="' + P.key + '">' + (P.label ? '<label>' + esc(P.label) + '</label>' : '') + partHtml(Q, P) + '</div>'; });
    shell(h, '<button type="button" class="obback" data-ob="back">Back</button><button type="button" class="obgo" data-ob="next">' + (i === O.qs.length ? 'Review' : (filled(Q) ? 'Next' : 'Skip for now')) + '</button>');
  }
  function partHtml(Q, P) {
    var p = part(Q.id, P.key);
    if (P.kind === 'chips') return chips(P.chips, p.picks, 'data-chip="' + Q.id + '|' + P.key + '|' + (P.multi ? (P.max || 99) : 1) + '"') + own(Q.id, P.key, p.own, P.own, P.big);
    if (P.kind === 'text') return '<textarea data-own="' + Q.id + '|' + P.key + '" placeholder="' + esc(P.own || '') + '">' + esc(p.own) + '</textarea><p class="obnote">I\'ll pass this to Matthew. Nobody is added to the calendar from here.</p>';
    if (P.kind === 'perplat') {
      var plats = ((O.ans.q1 || {}).a || {}).picks || []; if (!plats.length) plats = ['Facebook', 'Instagram'];
      p.per = p.per || {};
      return plats.map(function (pl) { var x = p.per[pl] = p.per[pl] || { picks: [], own: '' };
        return '<div style="margin:0 0 12px"><div class="obnote" style="font-weight:800;color:#1F3D67;margin:0 0 6px">' + esc(pl) + '</div>' + chips(P.chips, x.picks || [], 'data-per="' + esc(pl) + '"') + '</div>'; }).join('') + own(Q.id, P.key, p.own, 'e.g. 3 on Instagram, 2 on Facebook, a reel on Fridays');
    }
    if (P.kind === 'upload') {
      var mine = O.ups.filter(function (u) { return u.kind === P.up; });
      return '<label class="obdrop" id="obdrop-' + P.up + '"><span>&#8679; ' + (P.up === 'good' ? 'Upload your best photos, videos and screenshots' : 'Upload what you don\'t like') + '</span><small>Photos or phone videos. Tap to pick several at once.</small>'
        + '<input type="file" multiple accept="image/*,video/mp4,video/quicktime,.mov,.mp4,.m4v" data-up="' + P.up + '" hidden></label><div class="obnote" id="obprog-' + P.up + '"></div>'
        + '<div class="obups">' + mine.map(function (u) { return '<div class="obup" style="' + (u.type === 'image' ? 'background-image:url(\'' + esc(fileUrl(u.id, true)) + '\')' : '') + '">' + (u.type === 'video' ? '&#9654; Video' : '') + '<button type="button" data-del="' + esc(u.id) + '" aria-label="Remove">&times;</button>' + (u.name ? '<em>' + esc(u.name) + '</em>' : '') + '</div>'; }).join('') + '</div>';
    }
    if (P.kind === 'rows') {
      p.series = p.series || []; p.events = p.events || [];
      var h = '<label>Recurring series</label>';
      p.series.forEach(function (r, i) {
        h += '<div class="obrow" data-row="series|' + i + '"><h4>Series ' + (i + 1) + '<button type="button" data-rowdel="series|' + i + '">Remove</button></h4>'
          + chips(P.series, r.name && P.series.indexOf(r.name) >= 0 ? [r.name] : [], 'data-rf="series|' + i + '|name"')
          + '<input type="text" data-rt="series|' + i + '|name" placeholder="Type my own series name" value="' + esc(P.series.indexOf(r.name) >= 0 ? '' : r.name || '') + '">'
          + '<div class="lab">How often</div>' + chips(P.often, r.often && P.often.indexOf(r.often) >= 0 ? [r.often] : [], 'data-rf="series|' + i + '|often"')
          + '<input type="text" data-rt="series|' + i + '|often" placeholder="Type my own (e.g. first Friday of the month)" value="' + esc(r.often && P.often.indexOf(r.often) < 0 ? r.often : '') + '">'
          + '<div class="lab">Which day</div>' + chips(P.days, r.day ? [r.day] : [], 'data-rf="series|' + i + '|day"')
          + '<div class="ob2"><div><div class="lab">Start date</div><input type="date" data-rt="series|' + i + '|start" value="' + esc(r.start || '') + '"></div><div><div class="lab">End date</div><input type="date" data-rt="series|' + i + '|end" value="' + esc(r.end || '') + '"></div></div></div>';
      });
      h += '<button type="button" class="obadd" data-rowadd="series">+ Add a series</button><label style="margin-top:18px">One-off events</label>';
      p.events.forEach(function (r, i) {
        h += '<div class="obrow" data-row="events|' + i + '"><h4>Event ' + (i + 1) + '<button type="button" data-rowdel="events|' + i + '">Remove</button></h4>'
          + chips(P.events, r.kind ? [r.kind] : [], 'data-rf="events|' + i + '|kind"')
          + '<input type="text" data-rt="events|' + i + '|name" placeholder="Event name (e.g. Golden Ring Nationals)" value="' + esc(r.name || '') + '">'
          + '<div class="ob2"><div><div class="lab">Date</div><input type="date" data-rt="events|' + i + '|date" value="' + esc(r.date || '') + '"></div><div><div class="lab">Start promoting (weeks ahead)</div>' + chips(P.ahead, r.ahead ? [String(r.ahead)] : [], 'data-rf="events|' + i + '|ahead"') + '</div></div></div>';
      });
      return h + '<button type="button" class="obadd" data-rowadd="events">+ Add an event</button>' + own(Q.id, P.key, p.own, 'Anything else about your series or events');
    }
    return '';
  }
  function review() {
    O.step = O.qs.length + 1;
    var h = '<div class="obj"><div class="obav">J</div><div class="obq"><h2>Here\'s what I heard</h2><p>Tap Change on anything. When it looks right, I\'ll ' + (O.st.done && !O.pv ? 'save your brand guide.' : 'build your calendar as drafts.') + '</p></div></div><div class="obsum" id="obreview">';
    O.qs.forEach(function (Q, i) { var t = say(Q); h += '<div class="obans"><button type="button" data-goto="' + (i + 1) + '">Change</button><b>' + esc(Q.q) + '</b><span>' + (t ? esc(t) : '<i style="color:#8293a8">No answer</i>') + '</span></div>'; });
    shell(h + '</div>', '<button type="button" class="obback" data-ob="back">Back</button><button type="button" class="obgo" data-ob="finish">' + (O.st.done && !O.pv ? 'Save my brand guide' : 'Build my calendar') + '</button>', 'Review');
  }
  function doneScreen(r) {
    O.step = O.qs.length + 2; var p = r.plan || { counts: {}, items: [] }, c = p.counts || {};
    var first = (O.st.greeting || '').match(/^Hi ([^,]+)/); first = first ? first[1] : '';
    var lead = O.pv ? 'Preview finished. In the live version this is where I would start building. Nothing was built and nobody else saw it.'
      : r.first ? 'Thank you' + (first ? ', ' + first : '') + '. I\'m building your calendar now. It takes a little while; I\'ll write in your J.A.R.V.I.S. chat when the drafts are in.'
      : 'Saved. I\'ll follow your updated brand guide in every post from here on.';
    var h = '<div class="obj"><div class="obav">J</div><div class="obq" id="obdone"><h2>' + (O.pv ? 'That\'s the whole flow' : r.first ? 'All set' : 'Brand guide saved') + '</h2><p>' + esc(lead) + '</p></div></div>';
    if (r.first || O.pv) h += '<div class="obsum"><h3>Your first build</h3><div class="g"><div><span class="n">' + (c.regular || 0) + '</span><small>regular posts, next 4 weeks</small></div><div><span class="n">' + (c.series || 0) + '</span><small>series posts</small></div><div><span class="n">' + (c.event || 0) + '</span><small>event posts</small></div></div>'
      + '<p class="obnote">' + esc(p.perWeek + ' a week on ' + (p.days || []).join(', ') + (p.last ? ', planned through ' + p.last : '') + '. Everything arrives as a draft: nothing goes out until you approve it, and you can change or delete anything.') + '</p>'
      + ((p.notes || []).length ? '<p class="obnote">' + esc(p.notes.join('. ')) + '.</p>' : '') + '</div>';
    shell(h, '<button type="button" class="obgo" data-ob="close">Open my calendar</button>', 'Done');
  }
  /* the "Brand guide" screen from the menu: her answers (Change any), or for Matthew: Cammie's answers read only + Preview */
  function guideScreen() {
    O.step = -1;
    var who = O.st.mine ? 'Your brand guide' : (O.pv ? 'Your preview' : 'Brand guide' + (O.st.for && O.st.for.length ? ': ' + O.st.for.join(', ') : ''));
    var h = '<div class="obj"><div class="obav">J</div><div class="obq"><h2>' + esc(who) + '</h2><p>' + (O.st.mine ? 'Change any answer; I\'ll follow it in every post from here on.' : O.st.admin && !O.pv ? (O.st.on ? 'The interview is switched ON for ' + esc((O.st.for || []).join(', ')) + '. ' : 'The interview is switched OFF: nobody sees it. ') + (O.st.done ? 'Finished.' : O.st.started ? 'Started, not finished.' : 'Not started yet.') : '') + '</p></div></div>';
    h += '<div class="obsum">';
    O.qs.forEach(function (Q, i) { var t = say(Q); h += '<div class="obans">' + (O.st.mine || O.pv ? '<button type="button" data-goto="' + (i + 1) + '">Change</button>' : '') + '<b>' + esc(Q.q) + '</b><span>' + (t ? esc(t) : '<i style="color:#8293a8">No answer</i>') + '</span></div>'; });
    h += '</div>';
    if (!O.st.mine && !O.pv) {
      var ups = O.ups.filter(function (u) { return u.type === 'image'; });
      if (ups.length) h += '<div class="obsum"><h3>Uploads</h3><div class="obups">' + ups.map(function (u) { return '<a class="obup" target="_blank" href="' + esc(fileUrl(u.id, false)) + '" style="background-image:url(\'' + esc(fileUrl(u.id, true)) + '\')"><em>' + esc(u.kind === 'good' ? 'Best' : 'Don\'t like') + '</em></a>'; }).join('') + '</div></div>';
    }
    var foot = O.st.mine || O.pv ? '<button type="button" class="obback" data-ob="close">Close</button><button type="button" class="obgo" data-ob="' + (O.st.done ? 'review' : 'resume') + '">' + (O.st.done ? 'Review and save' : 'Carry on') + '</button>'
      : '<button type="button" class="obback" data-ob="close">Close</button><button type="button" class="obgo" data-ob="preview">Preview the interview</button>';
    shell(h, foot, 'Brand guide');
  }
  function fileUrl(id, thumb) { return 'api/cal.php?action=obfile&id=' + encodeURIComponent(id) + (thumb ? '&thumb=1' : '') + (O.pv ? '&preview=1' : ''); }
  /* ---- uploads: one file at a time, with its progress ---- */
  function upload(kind, files) {
    var lim = O.st.limits || {}, list = Array.prototype.slice.call(files), prog = $('obprog-' + kind), i = 0;
    function one() {
      if (i >= list.length) { if (prog) prog.textContent = ''; show(O.step); return; }
      var f = list[i++], vid = /^video\//.test(f.type) || /\.(mov|mp4|m4v)$/i.test(f.name);
      if (f.size > (vid ? lim.video : lim.image)) { toastErr(f.name + ' is too big (' + Math.round(f.size / 1048576) + ' MB).'); return one(); }
      var fd = new FormData(); fd.append('kind', kind); fd.append('file', f, f.name); if (O.pv) fd.append('preview', '1');
      var x = new XMLHttpRequest(); x.open('POST', 'api/cal.php?action=obupload'); x.setRequestHeader('X-PC', '1'); x.withCredentials = true;
      x.upload.onprogress = function (e) { if (prog && e.lengthComputable) prog.textContent = 'Uploading ' + i + ' of ' + list.length + ': ' + Math.round(100 * e.loaded / e.total) + '%'; };
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} if (j.ok) O.ups.push(j.upload); else toastErr((f.name ? f.name + ': ' : '') + (j.error || 'did not upload')); one(); };
      x.onerror = function () { toastErr('The upload stopped. Check the connection and try again.'); one(); };
      x.send(fd);
    }
    one();
  }
  /* ---- taps ---- */
  function readOwn() { Array.prototype.forEach.call(O.el.querySelectorAll('[data-own]'), function (t) { var k = t.getAttribute('data-own').split('|'); part(k[0], k[1]).own = t.value; }); readRows(); }
  function readRows() {
    var rq = O.qs.filter(function (Q) { return Q.parts.some(function (P) { return P.kind === 'rows'; }); })[0]; if (!rq) return;
    var P = rq.parts[0], p = part(rq.id, 'rows');
    Array.prototype.forEach.call(O.el.querySelectorAll('[data-rt]'), function (t) {
      var k = t.getAttribute('data-rt').split('|'), r = (p[k[0]] || [])[+k[1]], v = t.value.trim(); if (!r) return;
      if (k[0] === 'series' && k[2] === 'name') { if (v) r.name = v; else if (P.series.indexOf(r.name) < 0) r.name = ''; }
      else if (k[2] === 'often') { if (v) r.often = v; else if (P.often.indexOf(r.often) < 0) r.often = ''; }
      else r[k[2]] = v;
    });
  }
  function onClick(e) {
    var b = e.target.closest('button,[data-goto]'); if (!b || !O.el.contains(b)) return;
    var a = b.getAttribute('data-ob'), Q = O.qs[O.step - 1];
    if (b.hasAttribute('data-chip')) {
      var k = b.getAttribute('data-chip').split('|'), p = part(k[0], k[1]), v = b.getAttribute('data-v'), max = +k[2], i = p.picks.indexOf(v);
      if (i >= 0) p.picks.splice(i, 1); else { if (max === 1) p.picks = [v]; else if (p.picks.length < max) p.picks.push(v); else { toastErr('Pick up to ' + max + '. Untap one first.'); return; } }
      readOwn(); show(O.step); return;
    }
    if (b.hasAttribute('data-per')) {
      var pl = b.getAttribute('data-per'), pp = part(Q.id, 'a'), x = pp.per[pl], vv = b.getAttribute('data-v');
      x.picks = x.picks[0] === vv ? [] : [vv]; readOwn(); show(O.step); return;
    }
    if (b.hasAttribute('data-rf')) {
      readOwn(); var f = b.getAttribute('data-rf').split('|'), rr = part(Q.id, 'rows')[f[0]][+f[1]], val = b.getAttribute('data-v');
      if (f[2] === 'kind') { rr.kind = rr.kind === val ? '' : val; if (!rr.name || Q.parts[0].events.indexOf(rr.name) >= 0) rr.name = rr.kind; }
      else rr[f[2]] = rr[f[2]] === val ? '' : val;
      show(O.step); return;
    }
    if (b.hasAttribute('data-rowadd')) { readOwn(); var w = b.getAttribute('data-rowadd'), pr = part(Q.id, 'rows'); pr[w] = pr[w] || []; if (pr[w].length >= 20) return; pr[w].push(w === 'series' ? { name: '', often: 'Every week', day: '', start: '', end: '' } : { kind: '', name: '', date: '', ahead: '2' }); show(O.step); return; }
    if (b.hasAttribute('data-rowdel')) { readOwn(); var d = b.getAttribute('data-rowdel').split('|'); part(Q.id, 'rows')[d[0]].splice(+d[1], 1); show(O.step); return; }
    if (b.hasAttribute('data-del')) { var id = b.getAttribute('data-del'); O.api('obdel', { id: id, preview: O.pv }).then(function () { O.ups = O.ups.filter(function (u) { return u.id !== id; }); show(O.step); }).catch(function (er) { toastErr(er.message); }); return; }
    if (b.hasAttribute('data-goto')) { if (O.step > 0) readOwn(); show(+b.getAttribute('data-goto')); return; }
    if (a === 'close') { if (O.step > 0 && O.step <= O.qs.length) readOwn(); var later = O.step >= 0 && O.step <= O.qs.length && !O.st.done; (later ? save({ later: true }) : Promise.resolve()).then(close); return; }
    if (a === 'start' || a === 'resume') { var s0 = O.st.step || 1; if (a === 'start') save(); if (s0 > O.qs.length) review(); else show(Math.max(1, s0)); return; }
    if (a === 'review') { review(); return; }
    if (a === 'preview') { openPreview(); return; }
    if (a === 'next') { readOwn(); var nx = O.step + 1; O.step = nx; save(); show(nx); return; }
    if (a === 'back') { if (O.step > 0 && O.step <= O.qs.length) readOwn(); var pv = O.step - 1; O.step = Math.max(0, pv); save(); if (pv <= 0) greet(); else show(pv); return; }
    if (a === 'finish') {
      if (O.busy) return; O.busy = 1; b.disabled = true; b.textContent = 'Saving...';
      save().then(function () { return O.api('obfinish', { preview: O.pv }); }).then(function (r) { O.busy = 0; O.st.done = 1; doneScreen(r); })
        .catch(function (er) { O.busy = 0; b.disabled = false; b.textContent = 'Try again'; toastErr(er.message); });
    }
  }
  function onChange(e) { var t = e.target; if (t.matches && t.matches('input[type=file][data-up]') && t.files && t.files.length) { readOwn(); upload(t.getAttribute('data-up'), t.files); t.value = ''; } }
  function open() {
    css(); if (!O.el) { O.el = document.createElement('div'); O.el.className = 'ob'; O.el.id = 'ob'; O.el.setAttribute('role', 'dialog'); O.el.setAttribute('aria-modal', 'true'); O.el.addEventListener('click', onClick); O.el.addEventListener('change', onChange); document.body.appendChild(O.el); }
    O.el.hidden = false; document.body.style.overflow = 'hidden';
  }
  function close() { if (O.el) O.el.hidden = true; document.body.style.overflow = ''; if (O.onClose) O.onClose(); }
  function take(st) { O.st = st; O.qs = st.questions || []; O.ans = st.answers && !Array.isArray(st.answers) ? st.answers : {}; O.ups = st.uploads || []; O.step = st.step || 0; }
  function openPreview() { O.pv = true; O.api('obstate', null, '&preview=1').then(function (st) { take(st); open(); if (st.done) guideScreen(); else greet(); }).catch(function (er) { toastErr(er.message); }); }
  window.PCOnboard = {
    /* after the calendar loads: ask the server; nothing is drawn unless the switch names this person (or it is Matthew) */
    check: function (api, onClose) {
      O.api = api; O.onClose = onClose;
      return api('obstate').then(function (st) { O.pv = false; take(st); if (st.auto) { open(); greet(); } return st; }).catch(function () { O.st = null; return null; });
    },
    menuOk: function () { return !!(O.st && (O.st.mine || O.st.admin)); },
    openGuide: function () { if (!O.st) return; O.pv = false; O.api('obstate').then(function (st) { take(st); open(); if (st.mine && !st.started && !st.done) greet(); else guideScreen(); }); },
    preview: openPreview,
    reset: function () { if (O.el) { O.el.remove(); O.el = null; } document.body.style.overflow = ''; O.st = null; O.ans = {}; O.ups = []; O.pv = false; }
  };
})();
