/* Sponsor fulfillment (28 Dec 2026): company bubbles, then the sponsor list, then one sponsor's checklist split into Automated, Waiting on
   someone and Done. Everything comes from api.php (Matthew's sign-in only). Hash routes: #/ , #/peak , #/peak/<sponsor id> , #/peak/settings */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var usd = function (c) { c = Number(c || 0); var neg = c < 0; c = Math.abs(c); var s = '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }); return neg ? '-' + s : s; };
  var day = function (d) { if (!d) return ''; var t = new Date(d + 'T12:00:00'); return t.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }); };
  var when = function (ts) { return ts ? new Date(ts * 1000).toLocaleString('en-US', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; };
  var main = $('main'), SEND = false;

  function toast(msg, err) { var t = $('toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, err ? 6000 : 3000); }
  function api(a, q, body) {
    var url = 'api.php?a=' + encodeURIComponent(a) + (q || '');
    var o = { credentials: 'same-origin', cache: 'no-store', headers: {} };
    if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.headers['X-Fulfill'] = '1'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (r) { return r.json().catch(function () { return { ok: false, error: 'The server did not answer properly (' + r.status + ').' }; }); }).then(function (j) {
      if (j && j.signin) { signin(j); throw new Error('signin'); }
      return j;
    });
  }
  function act(a, body, then) {
    return api(a, '', body).then(function (j) {
      if (!j.ok) { toast(j.error || 'That did not work.', true); return j; }
      if (then) then(j); return j;
    }).catch(function (e) { if (e.message !== 'signin') toast('Could not reach the server.', true); });
  }
  function signin(j) {
    $('crumbs').innerHTML = '';
    main.innerHTML = '<div class="card"><h2>Sign in first</h2><p>This is your own tool. Sign in on your Traverse home with Face ID (or be signed in to your Peak app or J.A.R.V.I.S.), then come back.</p>'
      + '<p><a class="btn" href="' + esc(j.url) + '">Sign in</a></p></div>';
  }
  function sendChip(on) {
    SEND = !!on; var c = $('sendchip'); c.hidden = false;
    c.textContent = on ? 'Emails ON' : 'Emails off: dry run'; c.title = on ? 'Hand-off emails are sent' : 'Hand-off emails go to the dry-run log, nobody gets them';
  }
  function crumbs(list) { $('crumbs').innerHTML = list.map(function (c) { return c[1] ? '<a href="' + c[1] + '">' + esc(c[0]) + '</a>' : esc(c[0]); }).join(' &rsaquo; '); }

  /* ---- the companies ---- */
  function home() {
    crumbs([['Companies']]);
    api('boot').then(function (j) {
      if (!j.ok) { main.innerHTML = '<p>' + esc(j.error) + '</p>'; return; }
      sendChip(j.send);
      main.innerHTML = '<h2>Companies</h2><div class="bubbles">' + j.companies.map(function (c) {
        return '<a class="bubble" style="background:' + esc(c.bg) + '" href="#/' + esc(c.co) + '"><img src="' + esc(c.logo) + '" alt=""><b>' + esc(c.name) + '</b><span>' + c.sponsors + ' sponsor' + (c.sponsors === 1 ? '' : 's') + '</span></a>';
      }).join('') + '<div class="bubble soon"><b>More later</b><span>Other companies as they come</span></div></div>';
    }).catch(function () {});
  }

  /* ---- a company's sponsors ---- */
  function warnsHtml(w) { return w && w.length ? '<div class="warns">' + w.map(function (x) { return '<div class="' + esc(x.k) + '">' + esc(x.t) + '</div>'; }).join('') + '</div>' : ''; }
  function company(co) {
    api('list', '&co=' + encodeURIComponent(co)).then(function (j) {
      if (!j.ok) { main.innerHTML = '<p>' + esc(j.error) + '</p>'; return; }
      sendChip(j.send); crumbs([['Companies', '#/'], [j.name]]);
      var h = '<div class="row"><h2 class="grow">' + esc(j.name) + ' sponsors</h2><a class="btn" href="#/' + esc(co) + '/settings">Settings</a></div>'
        + '<p class="mut small">Read from the Peak desk (signed, or money in; test and removed deals left out). Payments from the desk’s QuickBooks copy, read only.</p>';
      if (!j.sponsors.length) h += '<div class="card mut">No sponsors on the desk yet.</div>';
      j.sponsors.forEach(function (s) {
        var st = s.status, n = s.counts;
        h += '<a class="card" href="#/' + esc(co) + '/' + esc(s.id) + '"><div class="row"><b class="grow">' + esc(s.company) + '</b><span class="chip">' + (s.tierHow === 'custom' ? 'Custom package' : 'Tier ' + s.tier + (s.tierHow === 'set' ? '' : ' (guess)')) + '</span>'
          + (st.signed ? '<span class="chip on">Signed ' + esc(day(st.signed)) + '</span>' : '<span class="chip bad">Not signed</span>') + '<span class="chip">Paid ' + usd(st.money.total) + '</span></div>'
          + '<div class="counts"><span class="chip">Automated ' + n.auto + '</span><span class="chip warn">Waiting ' + n.waiting + '</span><span class="chip on">Done ' + n.done + '</span>' + (n.late ? '<span class="chip bad">' + n.late + ' late</span>' : '') + (st.renew ? '<span class="chip">Renews ' + esc(day(st.renew)) + '</span>' : '') + '</div>'
          + warnsHtml(st.warn.filter(function (w) { return w.k !== 'term'; })) + '</a>';
      });
      main.innerHTML = h;
    }).catch(function () {});
  }

  /* ---- one sponsor ---- */
  var CUR = null;
  function sponsor(co, id) {
    api('sponsor', '&co=' + encodeURIComponent(co) + '&id=' + encodeURIComponent(id)).then(function (j) {
      if (!j.ok) { main.innerHTML = '<p>' + esc(j.error) + '</p>'; return; }
      sendChip(j.send); CUR = { co: co, id: id, s: j.sponsor };
      crumbs([['Companies', '#/'], ['Peak Pickleball', '#/' + co], [j.sponsor.company]]);
      drawSponsor();
    }).catch(function () {});
  }
  function itemHtml(it) {
    var who = it.who.name || it.who.email ? esc(it.who.name || it.who.email) + (it.who.email && it.who.name ? ' <span class="mut">(' + esc(it.who.email) + ')</span>' : '') : '<span class="late">No one picked yet</span>';
    var meta = [];
    if (it.kind === 'manual') {
      if (it.group === 'waiting') meta.push('With ' + who + (it.roleName ? ' · ' + esc(it.roleName) : ''));
      if (it.due) meta.push((it.late ? '<span class="late">Late: due ' : 'Due ') + esc(day(it.due)) + (it.late ? '</span>' : ''));
      if (it.task && it.task.sent) meta.push((it.task.dry ? 'Dry run: logged, not emailed ' : 'Emailed ') + esc(when(it.task.sent)) + (it.task.reminded ? ' · reminded ' + esc(when(it.task.reminded)) : '') + (it.task.flagged ? ' · flagged to you' : ''));
      else if (it.group === 'waiting') meta.push('Not handed off yet');
    } else if (it.group !== 'done') meta.push(esc(it.autoNote));
    if (it.note) meta.push('<span class="inote">' + esc(it.note) + '</span>');
    var proof = '';
    if (it.proof) proof = '<div class="proof">Done ' + esc(when(it.proof.at)) + (it.proof.by ? ' by ' + esc(it.proof.by) : '') + ' (' + esc(it.proof.how || '') + ')' + (it.proof.note ? ': ' + esc(it.proof.note) : '')
      + (it.proof.photo ? '<a href="api.php?a=photo&f=' + encodeURIComponent(it.proof.photo) + '" target="_blank"><img src="api.php?a=photo&f=' + encodeURIComponent(it.proof.photo) + '" alt="Proof photo"></a>' : '') + '</div>';
    var b = [];
    if (it.group === 'waiting' && it.kind === 'manual') {
      b.push('<button class="pri" data-do="handoff" data-iid="' + esc(it.iid) + '"' + (it.who.email ? '' : ' disabled title="Pick a person in Settings or on the item"') + '>' + (it.task && it.task.sent ? 'Send again' : 'Hand off') + '</button>');
      if (it.task && it.task.sent) b.push('<button data-do="remind" data-iid="' + esc(it.iid) + '">Remind</button>');
    }
    if (it.group !== 'done') b.push('<button data-do="done" data-iid="' + esc(it.iid) + '">Mark done</button>');
    else b.push('<button data-do="reopen" data-iid="' + esc(it.iid) + '">Reopen</button>');
    b.push('<button data-do="edit" data-iid="' + esc(it.iid) + '">Edit</button>');
    return '<div class="item" id="it-' + esc(it.iid) + '"><div class="grow"><div class="nm">' + esc(it.name) + '</div><div class="meta">' + meta.join(' · ') + '</div>' + proof + '</div><div class="row">' + b.join('') + '</div></div>';
  }
  function drawSponsor() {
    var s = CUR.s, st = s.status, co = CUR.co;
    var tiers = Object.keys(s.tiers).map(function (n) { return '<option value="' + n + '"' + (Number(n) === s.tier ? ' selected' : '') + '>Tier ' + n + ' ($' + s.tiers[n].price + ' / month list)</option>'; }).join('');
    var g = { auto: [], waiting: [], done: [] }; s.items.forEach(function (it) { g[it.group].push(it); });
    var pays = st.money.lines.length ? '<table><tr><th>Day</th><th>Amount</th><th>From</th></tr>' + st.money.lines.map(function (p) { return '<tr><td>' + esc(day(p.day)) + '</td><td>' + usd(p.amount) + '</td><td>' + esc(p.src) + '</td></tr>'; }).join('') + '</table>' : '<p class="mut">No payments found.</p>';
    var h = '<div class="row"><h2 class="grow">' + esc(s.company) + '</h2><label class="small mut">Package <select id="tier">' + tiers + '</select></label></div>'
      + (s.tierHow !== 'set' && s.tierHow !== 'custom' ? '<p class="small mut">Tier ' + s.tier + ' is a ' + (s.tierHow === 'price' ? 'guess from the monthly price on the desk' : 'guess (no monthly price on the desk)') + '. Pick the right one above.</p>' : '')
      + warnsHtml(st.warn)
      + '<div class="grid">'
      + '<div class="card stat"><b>' + (st.signed ? esc(day(st.signed)) : 'Not signed') + '</b><span>Signed' + (st.signer ? ' by ' + esc(st.signer) : '') + '</span></div>'
      + '<div class="card stat"><b>' + usd(st.money.total) + '</b><span>Paid so far (' + (st.money.from === 'quickbooks' ? 'QuickBooks copy' : st.money.from === 'desk' ? 'desk records' : 'none found') + ')</span></div>'
      + '<div class="card stat"><b>' + (st.perMonth ? usd(st.perMonth) : 'Not on the desk') + '</b><span>Per month on the deal' + (st.dealMonths ? ', ' + st.dealMonths + ' months' : '') + '</span></div>'
      + '<div class="card stat"><b>' + (st.renew ? esc(day(st.renew)) : 'When signed') + '</b><span>Renewal (<input id="term" type="number" min="1" max="120" value="' + st.term + '" style="width:58px"> months from signing)</span></div>'
      + '</div>'
      + '<h3>Automated (' + g.auto.length + ')</h3><div class="card">' + (g.auto.map(itemHtml).join('') || '<p class="mut">None.</p>') + '</div>'
      + '<h3>Waiting on someone (' + g.waiting.length + ')</h3><div class="card">' + (g.waiting.map(itemHtml).join('') || '<p class="mut">Nothing waiting.</p>') + '</div>'
      + '<h3>Done (' + g.done.length + ')</h3><div class="card">' + (g.done.map(itemHtml).join('') || '<p class="mut">Nothing done yet.</p>') + '</div>'
      + '<div class="row"><button id="additem">Add an item</button><button id="rebuild" title="Adds back anything from the package that is missing; done and handed-off items stay">Rebuild from the package</button></div><div id="addbox"></div>'
      + '<h3>Trackable QR code</h3><div class="card qr"><canvas id="qrc" width="600" height="600"></canvas><div class="grow"><p><b>' + esc(s.qr.url) + '</b></p>'
      + '<p class="small">Opens: ' + (s.qr.uses ? esc(s.qr.uses) : '<span class="late">no site yet (shows a holding page)</span>') + '</p>'
      + '<p class="small">Scans: ' + s.qr.total + ' in all, ' + s.qr.last30 + ' in the last 30 days</p>'
      + '<p class="row"><input id="qrdest" class="grow" placeholder="' + esc(s.site || 'https://their-site.com') + '" value="' + esc(s.qr.dest) + '"><button id="qrsave">Save link</button><button id="qrpng">Download PNG</button></p>'
      + '<p class="small mut">Empty link: the website on the desk card is used.</p></div></div>'
      + '<h3>Drafts (wait for your Approve; nothing is published)</h3>'
      + ['website', 'social'].map(function (k) {
          var d = s.drafts[k];
          return '<div class="card"><div class="row"><b class="grow">' + (k === 'website' ? 'Website sponsor-page listing' : 'Social shout-out') + '</b>' + (d.status === 'approved' ? '<span class="chip on">Approved ' + esc(when(d.at)) + '</span>' : '<span class="chip warn">Draft</span>') + '</div>'
            + '<textarea id="dr-' + k + '">' + esc(d.text) + '</textarea><div class="row"><button data-dr="save" data-k="' + k + '">Save</button><button class="pri" data-dr="approve" data-k="' + k + '"' + (d.status === 'approved' ? ' disabled' : '') + '>Approve</button><button data-dr="reset" data-k="' + k + '">Start over</button>'
            + (d.status === 'approved' ? '<span class="small mut">Approved, not published: publishing is not built, and nothing goes out from here.</span>' : '<span class="small mut">Fill in the [brackets] before approving.</span>') + '</div></div>';
        }).join('')
      + '<h3>Payments</h3><div class="card">' + pays + '</div>';
    main.innerHTML = h;
    drawQr(s.qr.url);
    wireSponsor();
  }
  function drawQr(text) {
    var c = $('qrc'); if (!c || typeof qrcode !== 'function') return;
    var q = qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), m = 4, sz = c.width / (n + m * 2), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#1F3D67';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(Math.floor((k + m) * sz), Math.floor((r + m) * sz), Math.ceil(sz), Math.ceil(sz));
  }
  function reload() { sponsor(CUR.co, CUR.id); }
  function body(x) { x.co = CUR.co; x.id = CUR.id; return x; }
  function wireSponsor() {
    $('tier').onchange = function () {
      var t = Number(this.value), rb = confirm('Rebuild the checklist from Tier ' + t + '?\n\nOK: items of the new package are added (done and handed-off items stay; others are replaced).\nCancel: only the tier changes.');
      act('tier', body({ tier: t, rebuild: rb }), function () { toast('Tier ' + t + ' set.'); reload(); });
    };
    $('term').onchange = function () { act('term', body({ term: Number(this.value) }), function () { toast('Term saved.'); reload(); }); };
    $('rebuild').onclick = function () { if (confirm('Add back anything from the package that is missing? Items not done and not handed off are replaced.')) act('rebuild', body({}), function () { toast('Rebuilt.'); reload(); }); };
    $('additem').onclick = function () { editBox($('addbox'), null); };
    $('qrsave').onclick = function () { act('qr', body({ dest: $('qrdest').value.trim() }), function () { toast('Link saved.'); reload(); }); };
    $('qrpng').onclick = function () { var a = document.createElement('a'); a.href = $('qrc').toDataURL('image/png'); a.download = 'qr-' + CUR.s.company.replace(/[^A-Za-z0-9]+/g, '-') + '.png'; a.click(); };
    main.querySelectorAll('[data-dr]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-k'), w = b.getAttribute('data-dr');
        if (w === 'reset' && !confirm('Start this draft over?')) return;
        var go = function () { act('draft.' + w, body({ which: k }), function () { toast(w === 'approve' ? 'Approved. Nothing was published.' : 'Saved.'); reload(); }); };
        if (w === 'approve') act('draft.save', body({ which: k, text: $('dr-' + k).value }), go); else if (w === 'save') act('draft.save', body({ which: k, text: $('dr-' + k).value }), function () { toast('Saved.'); reload(); }); else go();
      };
    });
    main.querySelectorAll('[data-do]').forEach(function (b) {
      b.onclick = function () {
        var w = b.getAttribute('data-do'), iid = b.getAttribute('data-iid'), it = CUR.s.items.filter(function (i) { return i.iid === iid; })[0];
        if (w === 'handoff' || w === 'remind') {
          var who = w === 'remind' ? (it.task.name || it.task.to) : (it.who.name || it.who.email);
          if (!confirm((w === 'remind' ? 'Send a reminder to ' : 'Hand this off to ') + who + '?\n\n' + (SEND ? 'An email goes to ' + (w === 'remind' ? it.task.to : it.who.email) + '.' : 'Emails are OFF: it is written to the dry-run log, nobody gets it.'))) return;
          act('item.' + w, body({ iid: iid }), function (j) { toast(j.dry ? 'Logged (dry run). Nobody was emailed.' : 'Emailed.'); reload(); });
        } else if (w === 'done') {
          var note = prompt('Mark done. Proof note (optional):', ''); if (note === null) return;
          act('item.done', body({ iid: iid, note: note }), function () { toast('Done.'); reload(); });
        } else if (w === 'reopen') act('item.reopen', body({ iid: iid }), function () { reload(); });
        else if (w === 'edit') { var box = document.createElement('div'); var row = $('it-' + iid); if (row.querySelector('.edit')) { row.querySelector('.edit').remove(); return; } row.appendChild(box); editBox(box, it); }
      };
    });
  }
  function editBox(box, it) {
    var roles = CUR.s.roleNames, ro = '<option value="">(none)</option>' + Object.keys(roles).map(function (k) { return '<option value="' + k + '"' + (it && it.role === k ? ' selected' : '') + '>' + esc(roles[k]) + '</option>'; }).join('');
    box.innerHTML = '<div class="edit"><label>Name<input id="e-name" style="width:100%" value="' + esc(it ? it.name : '') + '"></label>'
      + '<div class="row"><label>Kind <select id="e-kind"' + (it && (it.status === 'done' || it.status === 'sent') ? ' disabled' : '') + '><option value="manual">Manual (handed off)</option><option value="auto"' + (it && it.kind === 'auto' ? ' selected' : '') + '>Automated</option></select></label>'
      + '<label>Due <input id="e-due" type="date" value="' + esc(it ? it.due : '') + '"></label><label>Role <select id="e-role">' + ro + '</select></label></div>'
      + '<div class="row"><label>Person (this item only) <input id="e-who" value="' + esc(it ? it.ownWho : '') + '" placeholder="from Settings"></label><label>Their email <input id="e-email" type="email" value="' + esc(it ? it.ownEmail : '') + '" placeholder="from Settings"></label></div>'
      + '<label>Note in the email<input id="e-note" style="width:100%" value="' + esc(it ? it.note : '') + '"></label>'
      + '<div class="row" style="margin-top:8px"><button class="pri" id="e-save">' + (it ? 'Save' : 'Add') + '</button>' + (it ? '<button id="e-del">Remove item</button>' : '') + '<button id="e-x">Close</button></div></div>';
    var q = function (s) { return box.querySelector(s); };
    q('#e-x').onclick = function () { box.innerHTML = ''; };
    if (it) q('#e-del').onclick = function () { if (confirm('Remove "' + it.name + '" from this sponsor?')) act('item.remove', body({ iid: it.iid }), function () { toast('Removed.'); reload(); }); };
    q('#e-save').onclick = function () {
      var x = { name: q('#e-name').value, due: q('#e-due').value, role: q('#e-role').value, who: q('#e-who').value, email: q('#e-email').value, note: q('#e-note').value };
      if (!q('#e-kind').disabled) x.kind = q('#e-kind').value;
      if (it) { x.iid = it.iid; act('item.edit', body(x), function () { toast('Saved.'); reload(); }); }
      else act('item.add', body(x), function () { toast('Added.'); reload(); });
    };
  }

  /* ---- settings ---- */
  var SET = null;
  function settings(co) {
    crumbs([['Companies', '#/'], ['Peak Pickleball', '#/' + co], ['Settings']]);
    api('settings', '&co=' + encodeURIComponent(co)).then(function (j) { if (!j.ok) { main.innerHTML = '<p>' + esc(j.error) + '</p>'; return; } SET = j.settings; sendChip(SET.send); drawSettings(co); }).catch(function () {});
  }
  function drawSettings(co) {
    var S = SET, tiers = Object.keys(S.tiers);
    var h = '<h2>Settings</h2>'
      + '<div class="card"><h3 style="margin-top:0">Hand-off emails</h3><p>' + (S.send ? '<span class="chip on">ON</span> Hand-offs and reminders are emailed to the people below, from Peak Partnerships.' : '<span class="chip warn">OFF</span> Nobody is emailed. Every hand-off and reminder is written to the dry-run log below instead.') + '</p>'
      + '<div class="row"><button class="' + (S.send ? '' : 'acc') + '" id="sendtog">' + (S.send ? 'Turn emails off' : 'Turn emails on') + '</button><button id="mailtest">Send a test to me (' + esc(S.matthew) + ')</button><button id="showlog">Dry-run log</button></div><div id="logbox"></div></div>'
      + '<div class="card"><h3 style="margin-top:0">Who gets each kind of task</h3><p class="small mut">Leave empty until you pick someone. An item can also name its own person.</p><table><tr><th>Task</th><th>Name</th><th>Email</th></tr>'
      + Object.keys(S.roleNames).map(function (k) { var r = S.roles[k] || {}; return '<tr><td>' + esc(S.roleNames[k]) + '</td><td><input data-rn="' + k + '" value="' + esc(r.name) + '" placeholder="Not picked"></td><td><input type="email" data-re="' + k + '" value="' + esc(r.email) + '" placeholder="name@peakpickleball.us"></td></tr>'; }).join('')
      + '</table></div>'
      + '<div class="card"><h3 style="margin-top:0">Automated extras: which tiers get them</h3><table><tr><th>Extra</th>' + tiers.map(function (n) { return '<th>Tier ' + n + '</th>'; }).join('') + '</tr>'
      + Object.keys(S.extraNames).map(function (k) { return '<tr><td>' + esc(S.extraNames[k]) + '</td>' + tiers.map(function (n) { return '<td><input type="checkbox" data-ex="' + k + '" data-t="' + n + '"' + ((S.extras[k] || []).indexOf(Number(n)) >= 0 ? ' checked' : '') + '></td>'; }).join('') + '</tr>'; }).join('')
      + '</table><p class="small mut">Changes apply to new checklists and to Rebuild from the package.</p></div>'
      + '<div class="card"><h3 style="margin-top:0">Packages</h3><div class="tabs" id="ttabs">' + tiers.map(function (n, i) { return '<button data-tt="' + n + '"' + (i ? '' : ' class="on"') + '>Tier ' + n + '</button>'; }).join('') + '</div><div id="tpane"></div></div>'
      + '<div class="row"><button class="pri" id="savesets">Save settings</button></div>';
    main.innerHTML = h;
    var cur = tiers[0];
    var pane = function () {
      var t = S.tiers[cur], ro = function (sel) { return '<option value="">(none)</option>' + Object.keys(S.roleNames).map(function (k) { return '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + esc(S.roleNames[k]) + '</option>'; }).join(''); };
      $('tpane').innerHTML = '<p class="small mut">List price $' + t.price + ' / month. Extras above are added on top.</p><table><tr><th>Item</th><th>Kind</th><th>Role</th><th>Due (days after signing)</th><th></th></tr>'
        + t.items.map(function (it, i) { return '<tr><td><input data-pi="' + i + '" data-f="name" value="' + esc(it.name) + '" style="width:100%"></td><td><select data-pi="' + i + '" data-f="kind"><option value="manual">Manual</option><option value="auto"' + (it.kind === 'auto' ? ' selected' : '') + '>Automated</option></select></td><td><select data-pi="' + i + '" data-f="role">' + ro(it.role) + '</select></td><td><input type="number" min="0" max="365" data-pi="' + i + '" data-f="due" value="' + it.due + '" style="width:70px"></td><td><button data-prm="' + i + '">Remove</button></td></tr>'; }).join('')
        + '</table><button id="padd">Add an item</button>';
      $('tpane').querySelectorAll('[data-pi]').forEach(function (e) { e.onchange = function () { var it = S.tiers[cur].items[Number(e.getAttribute('data-pi'))], f = e.getAttribute('data-f'); it[f] = f === 'due' ? Number(e.value) : e.value; }; });
      $('tpane').querySelectorAll('[data-prm]').forEach(function (b) { b.onclick = function () { S.tiers[cur].items.splice(Number(b.getAttribute('data-prm')), 1); pane(); }; });
      $('padd').onclick = function () { S.tiers[cur].items.push({ key: 'custom', name: 'New item', kind: 'manual', role: '', due: 14 }); pane(); };
    };
    pane();
    $('ttabs').querySelectorAll('[data-tt]').forEach(function (b) { b.onclick = function () { cur = b.getAttribute('data-tt'); $('ttabs').querySelectorAll('button').forEach(function (x) { x.className = x === b ? 'on' : ''; }); pane(); }; });
    $('sendtog').onclick = function () {
      if (!S.send && !confirm('Turn hand-off emails ON?\n\nFrom now on, Hand off and the reminders email the people you picked, from Peak Partnerships.')) return;
      act('settings.save', { co: co, send: !S.send }, function (j) { SET = j.settings; sendChip(SET.send); drawSettings(co); toast(SET.send ? 'Emails are ON.' : 'Emails are off.'); });
    };
    $('mailtest').onclick = function () { act('mail.test', { co: co }, function (j) { toast('Test sent to ' + j.to + '.'); }); };
    $('showlog').onclick = function () {
      api('log', '&co=' + co).then(function (j) {
        var row = function (l) { return '<tr><td>' + esc(l.when) + '</td><td>' + esc(l.kind) + '</td><td>' + esc(l.to || '') + '</td><td>' + esc(l.subject || l.text || '') + (l.body ? '<details><summary class="small">Email</summary><pre style="white-space:pre-wrap">' + esc(l.body) + '</pre></details>' : '') + (l.ok === false ? ' <span class="late">' + esc(l.why) + '</span>' : '') + '</td></tr>'; };
        $('logbox').innerHTML = '<h3>Dry run (not sent)</h3>' + (j.dry.length ? '<table>' + j.dry.map(row).join('') + '</table>' : '<p class="mut">Empty.</p>') + '<h3>Sent</h3>' + (j.sent.length ? '<table>' + j.sent.map(row).join('') + '</table>' : '<p class="mut">Nothing sent.</p>');
      }).catch(function () {});
    };
    $('savesets').onclick = function () {
      var roles = {}; Object.keys(S.roleNames).forEach(function (k) { roles[k] = { name: main.querySelector('[data-rn="' + k + '"]').value, email: main.querySelector('[data-re="' + k + '"]').value }; });
      var extras = {}; Object.keys(S.extraNames).forEach(function (k) { extras[k] = []; main.querySelectorAll('[data-ex="' + k + '"]').forEach(function (c) { if (c.checked) extras[k].push(Number(c.getAttribute('data-t'))); }); });
      var tiersOut = {}; tiers.forEach(function (n) { tiersOut[n] = { items: S.tiers[n].items }; });
      act('settings.save', { co: co, roles: roles, extras: extras, tiers: tiersOut }, function (j) { SET = j.settings; drawSettings(co); toast('Settings saved.'); });
    };
  }

  function route() {
    var p = (location.hash || '#/').replace(/^#\/?/, '').split('/').filter(Boolean);
    window.scrollTo(0, 0);
    if (!p.length) return home();
    if (p.length === 1) return company(p[0]);
    if (p[1] === 'settings') return settings(p[0]);
    return sponsor(p[0], p[1]);
  }
  window.addEventListener('hashchange', route);
  route();
})();
