/* Peak website mock: "Find your best plan" (Memberships, 11 Dec 2026). No libraries.
   Prices and rules are the plan cards' own (peakpickleball.us, 23 Nov 2026; Tyler's answers and the 2026 membership guide, 14 Dec 2026).
   In the full build these numbers come from the same "Peak facts" sheet as the cards, so the two can't disagree. */
(function () {
  var form = document.getElementById('finder'); if (!form) return;
  var WEEKS = 52 / 12;      // weeks in an average month
  var DROPIN = 12;          // Drop-In court fee, $/hour (also used for children on plans without the Family Plan)
  var FAMILY_RATE = 7;      // Family Plan court fee for under-18s: $7 (CourtReserve plan text and charges, 14 Dec 2026)
  var PLANS = [
    { id: 'dropin', name: 'Peak Drop-In', dues: 0, fee: 12, mil: false, family: false },
    { id: 'play', name: 'Peak Play', dues: 39, fee: 7, mil: true, family: true },
    { id: 'flex', name: 'Peak Flex', dues: 99, fee: 0, peakFee: 12, mil: false, family: false },  // $12/h outside Mon-Sat 12-5pm and Sunday (2026 membership guide); no discount (Tyler, 14 Dec 2026)
    { id: 'unl', name: 'Peak Unlimited', dues: 159, fee: 0, mil: true, family: true },
    { id: 'plat', name: 'Peak Platinum', dues: 199, fee: 0, mil: true, family: true, note: 'adds 14-day booking, 2 guest passes a month, parking and free in-house leagues' },
    { id: 'student', name: 'Peak Student', dues: 9, fee: 7, mil: false, family: false, studentOnly: true }
  ];
  var $ = function (id) { return document.getElementById(id); };
  var hours = $('pf-hours'), out = $('pf-hours-out'), list = $('pf-list'), best = $('pf-best'), join = $('pf-join');
  var money = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var num = function (el, lo, hi) { var v = parseFloat(el.value); if (isNaN(v)) v = 0; return Math.min(hi, Math.max(lo, v)); };

  function run() {
    var h = num(hours, 0, 20), offpeak = $('pf-offpeak').checked, mil = $('pf-mil').checked, student = $('pf-student').checked;
    var kids = Math.round(num($('pf-kids'), 0, 6)), kidh = num($('pf-kidh'), 0, 20);
    out.textContent = (h % 1 ? h.toFixed(1) : h) + ' h';
    var mh = h * WEEKS, kmh = kids * kidh * WEEKS;
    var rows = PLANS.filter(function (p) { return !p.studentOnly || student; }).map(function (p) {
      var r = { p: p, total: null, why: '' };
      var dues = p.dues * (mil && p.mil ? 0.95 : 1);
      var fee = p.peakFee && !offpeak ? p.peakFee : p.fee;
      var mine = mh * fee;
      var kidCost = kmh * (p.family ? FAMILY_RATE : DROPIN);
      r.total = dues + mine + kidCost;
      var bits = [];
      if (p.dues) bits.push(money(dues) + ' dues' + (mil && p.mil ? ' (5% off)' : ''));
      if (fee) bits.push(money(mine) + ' court fees (' + Math.round(mh * 10) / 10 + ' h x $' + fee + (p.peakFee ? ', outside its free hours' : '') + ')');
      else if (p.dues) bits.push('no court fees');
      if (kids) bits.push(money(kidCost) + (p.family ? ' Family Plan court fees for ' : ' Drop-In fees for ') + kids + (kids > 1 ? ' children' : ' child'));
      if (p.note) bits.push(p.note);
      r.why = bits.join(' + ').replace(' + adds', '; adds');
      return r;
    });
    var priced = rows.filter(function (r) { return r.total !== null; });
    var max = Math.max.apply(null, priced.map(function (r) { return r.total; }).concat([1]));
    var win = priced.reduce(function (a, r) { return !a || r.total < a.total - 0.005 ? r : a; }, null);
    list.innerHTML = '';
    rows.forEach(function (r) {
      var li = document.createElement('li');
      if (r === win) li.className = 'win'; else if (r.total === null) li.className = 'na';
      var w = r.total === null ? 0 : Math.max(2, r.total / max * 100);
      li.innerHTML = '<span class="nm"></span><span class="bar" aria-hidden="true"><i style="width:' + w + '%"></i></span><span class="amt"></span><span class="why"></span>';
      li.querySelector('.nm').textContent = r.p.name.replace('Peak ', '');
      li.querySelector('.amt').textContent = r.total === null ? 'not counted' : money(r.total) + '/mo';
      li.querySelector('.why').textContent = r.why;
      list.appendChild(li);
    });
    var drop = rows[0];
    var save = win && drop.total !== null && win !== drop ? drop.total - win.total : 0;
    best.innerHTML = '<b></b><span></span>';
    best.querySelector('b').textContent = win ? win.p.name + ': about ' + money(win.total) + ' a month' : '';
    best.querySelector('span').textContent = h === 0 && !kids ? 'Move the slider to the hours you play.' :
      (save >= 1 ? 'That\'s ' + money(save) + ' a month less than paying Drop-In for the same play.' : 'At this much play, paying as you go is cheapest.');
    join.textContent = '';
    join.appendChild(document.createTextNode(win && win.p.id !== 'dropin' ? 'Join ' + win.p.name + ' ' : 'Set up Drop-In '));
    var ar = document.createElement('span'); ar.className = 'arrow'; ar.setAttribute('aria-hidden', 'true'); join.appendChild(ar);
  }
  form.addEventListener('input', run);
  form.addEventListener('change', run);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  run();
})();
