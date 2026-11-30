/* Write-offs, inside J.A.R.V.I.S. (30 Nov 2026; Matthew: "can u make the write offs open up in jarvis instead of externally").
   A port of the Spend Ledger artifact (claude.ai/artifact/HkpfBRs3xfzaHUcYkymiw2, which cannot be framed here): the same fields, the same
   behaviour and the same math, line for line, with its data now on his server (assistant-private/data/finance/writeoffs/, lib/writeoffs.php).
   This file sits with the private code and reaches the page only through his sign-in (api.php?action=jvwojs), never as a public file.
   Two parts:
     WO.core(D, today)  the arithmetic only (paid in a year, deductible, my deductions, flags, mileage, the tax projection, the CSVs); no page.
                        The tests load it in Node and check it against the artifact's own numbers.
     WO.open(ctx)       the Write-offs sheet: My deductions, All expenses, Mileage log, Receipts, Tax projection, Year-end summary.
   A guide to plan with, not tax advice. Nothing here sends, posts or moves money. */
(function (root) {
  'use strict';
  var ENT = [['sixfold', 'Sixfold'], ['a365', '365 Aeration'], ['surge', 'Surge'], ['traverse', 'Traverse'], ['unsorted', 'Not sorted yet']];   /* Stringline tabled 2026-10-18 (Matthew): solo ventures spin off Traverse */
  var ENT_NAME = {}; ENT.forEach(function (e) { ENT_NAME[e[0]] = e[1]; });
  var KIND = { monthly: 'Monthly', yearly: 'Yearly', once: 'One-time' };
  var REIMB = { none: 'No', owed: 'Yes: a company owes me this back', repaid: 'Yes: a company paid me back' };
  var REIMB_PILL = { owed: 'Owed back to you', repaid: 'Paid back' };
  var STATUS = { active: 'Active', planned: 'Planned', cancelled: 'Cancelled' };
  var CAT = [['software', 'Software and subscriptions'], ['hosting', 'Hosting and domains'], ['office', 'Office and communication (phone, internet)'], ['equipment', 'Equipment (computers etc.)'], ['vehicle', 'Vehicle (use mileage instead)'], ['advertising', 'Advertising'], ['labor', 'Contract labor'], ['supplies', 'Supplies'], ['other', 'Other']];
  var CAT_NAME = { '': 'Not set' }; CAT.forEach(function (c) { CAT_NAME[c[0]] = c[1]; });
  var WORK = [['surge', 'Surge'], ['peak', 'Peak'], ['sixfold', 'Sixfold'], ['traverse', 'Traverse']];
  var WORK_NAME = {}; WORK.forEach(function (w) { WORK_NAME[w[0]] = w[1]; });
  /* IRS business standard mileage rates, cents a mile; irs.gov/tax-professionals/standard-mileage-rates, read 29 Nov 2026 */
  var RATES = [{ from: '2025-01-01', to: '2025-12-31', c: 70 }, { from: '2026-01-01', to: '2026-06-30', c: 72.5 }, { from: '2026-07-01', to: '2026-12-31', c: 76 }];
  var BIG = 1000;   /* equipment bought at or over this gets the "confirm with a preparer" note */
  var BIG_NOTE = 'Big purchase: confirm with a preparer whether to deduct all now (de minimis/Section 179) or spread it.';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /* ---- tax projection (29 Nov 2026) ----
     Every figure below is from a primary source, listed in the sheet's footer (read 29 Nov 2026). */
  var TAX = { '2026': {
    std: 16100,                                                     /* Rev. Proc. 2025-32 s.3.14, single */
    br: [[12400, .10], [50400, .12], [105700, .22], [201775, .24], [256225, .32], [640600, .35], [Infinity, .37]],   /* Rev. Proc. 2025-32 s.3.01 Table 3 */
    ssBase: 184500,                                                 /* SSA contribution and benefit base 2026 */
    qbiThr: 201750, qbiTop: 276750, qbiMinQ: 1000, qbiMin: 400,    /* Rev. Proc. 2025-32 s.3.26, s.2.12 */
    eitc: { ei: 8680, max: 664, ph: 10860, end: 19540, inv: 12200 },/* Rev. Proc. 2025-32 s.3.06, no qualifying child, not MFJ */
    co: .044, coEitc: .25                                           /* CO DR 0104EP (2026); tax.colorado.gov/CTC-EITC */
  } };
  var EST_MIN = 1000, SAFE_AGI = 150000;                            /* Pub 505 (2026) ch.2; Topic 306; CO DR 0104EP */
  /* The artifact had his 2026 pay prefilled here; this file holds no amounts of his (it is the page's code, kept with the private code and served
     only to his sign-in, api.php?action=jvwojs). His saved income lives in taxyear.json on the server; a year with none starts empty. */
  var PREFILL = {};

  var money = function (n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var localToday = function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var fmtDate = function (s) { if (!s) return ''; var d = new Date(s + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
  var miles1 = function (n) { return (Math.round(n * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 }); };
  var rnd = function (n) { return Math.round(n * 100) / 100; };
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : 0; };
  var q = function (s) { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

  /* ================================================================ the arithmetic (the artifact's, unchanged) */
  function core(D, todayFn) {
    var today = todayFn || localToday;
    function ymd(y, m, d) { var last = new Date(y, m, 0).getDate(); return y + '-' + pad(m) + '-' + pad(Math.min(d, last)); }
    function untilFor(Y, projected) { var end = Y + '-12-31', t = today(); return projected || t > end ? end : t; }
    /* charges paid in year Y up to `until`: { n, amt, est } (est = worked out from the dates on file, not entered) */
    function paidIn(r, Y, until) {
      var o = (r.tax || {})[String(Y)] || {}, amt = typeof r.amount === 'number' ? r.amount : 0;
      if (typeof o.total === 'number') return { n: typeof o.n === 'number' ? o.n : null, amt: o.total, est: false };
      if (typeof o.n === 'number') return { n: o.n, amt: amt * o.n, est: false };
      if (r.status === 'planned') return { n: 0, amt: 0, est: false };
      if (r.status === 'cancelled') return { n: 0, amt: 0, est: amt > 0 };
      var start = r.date || (r.createdAt || '').slice(0, 10), anchor = r.next || r.date || start, n = 0;
      if (r.kind === 'once') { n = r.date && r.date.slice(0, 4) === String(Y) && r.date <= until ? 1 : 0; return { n: n, amt: amt * n, est: !r.date }; }
      if (!anchor) return { n: 0, amt: 0, est: true };
      var am = +anchor.slice(5, 7), ad = +anchor.slice(8, 10);
      if (r.kind === 'monthly') { for (var m = 1; m <= 12; m++) { var p = ymd(Y, m, ad); if (p >= start && p <= until) n++; } }
      else if (r.kind === 'yearly') {
        var qq = ymd(Y, am, ad);
        if (r.date) { if (qq >= r.date && qq <= until) n = 1; }
        else if (r.next && +r.next.slice(0, 4) - 1 === Y && qq <= until) n = 1;
      }
      return { n: n, amt: amt * n, est: !r.date };
    }
    function pctOf(r) { return typeof r.bizPct === 'number' ? r.bizPct : 100; }
    function reimbOf(r, Y) { var o = (r.tax || {})[String(Y)] || {}; return typeof o.reimb === 'number' ? o.reimb : null; }
    /* deductible = paid × business % less what someone else reimbursed for it (never below 0) */
    function dedOf(r, Y, projected) { var p = paidIn(r, Y, untilFor(Y, projected)); p.gross = Math.round(p.amt * pctOf(r)) / 100; p.reimb = reimbOf(r, Y) || 0; p.ded = Math.max(0, Math.round((p.gross - p.reimb) * 100) / 100); return p; }
    function isBig(r) { return r.category === 'equipment' && r.kind === 'once' && typeof r.amount === 'number' && r.amount >= BIG; }
    function rcFor(type, id) { return D.rcs.filter(function (x) { return x.link && x.link.type === type && x.link.id === id; }); }
    function flagsOf(r, Y) {
      var d = dedOf(r, Y), f = [];
      if (r.whoPaidCheck) f.push('Check who paid');
      if (d.ded > 0 && !r.receipt && !rcFor('expense', r.id).length) f.push('Missing receipt');
      if (d.est && r.status !== 'planned' && pctOf(r) > 0 && typeof r.amount === 'number' && r.amount > 0) f.push('Count estimated');
      if (d.ded > 0 && !r.category) f.push('No category');
      if (r.reimbBy && r.status !== 'planned' && reimbOf(r, Y) === null) f.push('Reimbursed amount to fill in');
      return f;
    }
    /* my deductions (30 Nov 2026): his own write-offs = business % above 0, not paid by another company, not owed or paid back by one, not just planned */
    function companyPaid(r) { var p = (r.paidBy || '').trim(); if (!p || /\b(me|my|mine|personal|matthew)\b/i.test(p)) return false; return /sixfold|365|aeration|surge|peak/i.test(p); }
    function isMine(r, Y) {
      if (pctOf(r) <= 0 || companyPaid(r) || r.reimb === 'owed' || r.reimb === 'repaid' || r.status === 'planned') return false;
      if (dedOf(r, Y).ded > 0) return true;
      return r.status === 'active' && !(typeof r.amount === 'number' && r.amount > 0) && (r.date || (r.createdAt || '').slice(0, 10)).slice(0, 4) <= String(Y);
    }
    function rcState(r) { return rcFor('expense', r.id).length ? 'attached' : r.receipt ? 'noted' : 'missing'; }
    function needsRc(r, Y) { return isMine(r, Y) && dedOf(r, Y).ded > 0 && rcState(r) === 'missing'; }
    function rateFor(date) { for (var i = 0; i < RATES.length; i++) if (date >= RATES[i].from && date <= RATES[i].to) return RATES[i].c; return null; }
    function tripMiles(t) { return (Number(t.miles) || 0) * (t.roundTrip ? 2 : 1); }
    function tripDed(t) { var c = rateFor(t.date || ''); return c == null ? null : Math.round(tripMiles(t) * c) / 100; }
    function tripsIn(Y) { return D.trips.filter(function (t) { return (t.date || '').slice(0, 4) === String(Y); }); }
    function monthlyOf(r) { if (r.status !== 'active' || typeof r.amount !== 'number') return 0; return r.kind === 'monthly' ? r.amount : r.kind === 'yearly' ? r.amount / 12 : 0; }
    function catTotals(Y) {
      var out = {};
      D.rows.forEach(function (r) {
        var a = dedOf(r, Y), b = dedOf(r, Y, true); if (!a.ded && !b.ded) return;
        var k = r.category || ''; out[k] = out[k] || { n: 0, now: 0, proj: 0 }; out[k].n++; out[k].now += a.ded; out[k].proj += b.ded;
      });
      return out;
    }
    function yearDoc(Y) { return D.years[String(Y)] || {}; }
    function reimbList(Y) {
      var out = [];
      D.rows.forEach(function (r) { if (r.reimbBy && r.status !== 'planned') out.push({ what: r.item, by: r.reimbBy, amt: reimbOf(r, Y), note: r.reimbNote || '' }); });
      var yd = yearDoc(Y); out.push({ what: 'Truck (vehicle reimbursement)', by: yd.truckBy || 'Surge', amt: typeof yd.truckReimb === 'number' ? yd.truckReimb : null, note: yd.truckNote || 'Exempt reimbursement on the Surge paystub' });
      return out;
    }
    /* the My deductions box's figures (drawMineSum) */
    function mine(Y, ent) {
      var all = D.rows.filter(function (r) { return isMine(r, Y) && (!ent || ent === 'all' || r.entity === ent); });
      var tot = all.reduce(function (a, r) { return a + dedOf(r, Y).ded; }, 0), miss = all.filter(function (r) { return needsRc(r, Y); }), mt = tripsIn(Y), mded = mt.reduce(function (a, t) { return a + (tripDed(t) || 0); }, 0);
      var noAmt = all.filter(function (r) { return !(typeof r.amount === 'number' && r.amount > 0) && !dedOf(r, Y).ded; }).length;
      var missAmt = miss.reduce(function (a, r) { return a + dedOf(r, Y).ded; }, 0);
      return { all: all, tot: tot, miss: miss, missAmt: missAmt, trips: mt, mded: mded, noAmt: noAmt };
    }
    function figs(Y) { return TAX[String(Y)] || TAX['2026']; }
    function bracketTax(ti, T) {
      var tax = 0, lo = 0, parts = [];
      for (var i = 0; i < T.br.length && ti > lo; i++) { var hi = T.br[i][0], amt = Math.min(ti, hi) - lo; tax += amt * T.br[i][1]; parts.push(Math.round(T.br[i][1] * 100) + '% on ' + money(amt)); lo = hi; }
      return { tax: rnd(tax), parts: parts };
    }
    /* the projection: o = { wages, ssWages, other, gross, exp, mile, fedPaid, coPaid } */
    function project(o, T) {
      var c = {}; c.gross = num(o.gross); c.exp = num(o.exp); c.mile = num(o.mile);
      c.np = rnd(c.gross - c.exp - c.mile);
      c.nese = c.np > 0 ? rnd(c.np * .9235) : 0;
      c.seOn = c.nese >= 400;
      c.ssRoom = Math.max(0, T.ssBase - num(o.ssWages));
      c.seSS = c.seOn ? rnd(.124 * Math.min(c.nese, c.ssRoom)) : 0;
      c.seMed = c.seOn ? rnd(.029 * c.nese) : 0;
      c.se = rnd(c.seSS + c.seMed); c.half = rnd(c.se / 2);
      c.agi = rnd(num(o.wages) + c.np + num(o.other) - c.half);
      c.tbq = Math.max(0, rnd(c.agi - T.std));
      c.qbi = Math.max(0, rnd(c.np - c.half));
      c.qbiRaw = c.qbi > 0 ? Math.max(rnd(.2 * c.qbi), c.qbi >= T.qbiMinQ ? T.qbiMin : 0) : 0;
      c.qbiCap = rnd(.2 * c.tbq);
      c.qbiDed = Math.min(c.qbiRaw, c.qbiCap);
      c.ti = Math.max(0, rnd(c.tbq - c.qbiDed));
      var b = bracketTax(c.ti, T); c.fit = b.tax; c.parts = b.parts;
      c.fedTotal = rnd(c.fit + c.se);
      c.fedPaid = num(o.fedPaid); c.fedDue = rnd(c.fedTotal - c.fedPaid);
      c.coTi = c.ti; c.coTax = rnd(c.coTi * T.co);
      c.coPaid = num(o.coPaid); c.coDue = rnd(c.coTax - c.coPaid);
      /* EITC, no qualifying child: phase in and out at 7.65% (IRC 32(b)(1)) */
      var E = T.eitc; c.earned = Math.max(0, rnd(num(o.wages) + c.np - c.half));
      c.eitc = Math.max(0, rnd(Math.min(.0765 * c.earned, E.max) - .0765 * Math.max(0, Math.max(c.agi, c.earned) - E.ph)));
      c.coEitc = rnd(c.eitc * T.coEitc);
      return c;
    }
    function incOf(Y) { var d = yearDoc(Y).income; return d ? JSON.parse(JSON.stringify(d)) : JSON.parse(JSON.stringify(PREFILL[String(Y)] || { w2: {}, payers: [], next: {} })); }
    function bizFor(Y) {
      var ct = catTotals(Y), exp = 0; Object.keys(ct).forEach(function (k) { if (k !== 'vehicle') exp += ct[k].proj; });
      var mt = tripsIn(Y), mile = mt.reduce(function (a, t) { return a + (tripDed(t) || 0); }, 0);
      return { exp: rnd(exp), mile: rnd(mile), trips: mt.length };
    }
    function inputsFor(inc, Y) {
      var w = inc.w2 || {}, b = bizFor(Y), gross = 0, paid = 0, left = 0, rem = 0;
      (inc.payers || []).forEach(function (p) { var e = num(p.expected), s = num(p.paid); gross += Math.max(e, s); paid += s; left += Math.max(0, Math.round(num(p.left))); rem += Math.max(0, e - s); });
      return { wages: num(w.wages), ssWages: num(w.wages), other: num(inc.other), gross: rnd(gross), paid: rnd(paid), left: left, rem: rnd(rem), exp: b.exp, mile: b.mile, trips: b.trips,
        fedPaid: rnd(num(w.fedWh) + num(inc.fedEst)), coPaid: rnd(num(w.coWh) + num(inc.coEst)) };
    }
    /* the Tax projection's headline: what he would owe or get back, from the saved income (or the prefill) */
    function projection(Y, inc) { var T = figs(Y), I = inputsFor(inc || incOf(Y), Y); return { I: I, c: project(I, T), T: T }; }
    /* ---- CSV ---- */
    var rcText = function (r) { var n = rcFor('expense', r.id).length; return [n ? n + (n === 1 ? ' receipt' : ' receipts') + ' stored in J.A.R.V.I.S.' : '', r.receipt || ''].filter(Boolean).join('; '); };
    function csv(Y) {
      var head = ['Item', 'Vendor', 'Company', 'Billed', 'Amount', 'Paid or started', 'Next renewal', 'Paid by', 'Back to you', 'Status', 'Notes', 'Schedule C category', 'Business %', 'Receipt', 'Deductible ' + Y];
      var lines = [head.join(',')].concat(D.rows.map(function (r) { return [r.item, r.vendor, ENT_NAME[r.entity] || r.entity, KIND[r.kind] || '', typeof r.amount === 'number' ? r.amount.toFixed(2) : '', r.date, r.next, r.paidBy, REIMB[r.reimb] || '', STATUS[r.status] || '', r.notes, CAT_NAME[r.category || ''], pctOf(r), rcText(r), dedOf(r, Y).ded.toFixed(2)].map(q).join(','); }));
      return lines.join('\n') + '\n';
    }
    function taxCsv(Y) {
      var L = [];
      L.push(q('Tax year ' + Y + ' write-off guide. A guide for whoever files your taxes, not tax advice. Made ' + today() + '.'));
      L.push('');
      L.push(['EXPENSES', 'Vendor', 'Company', 'Schedule C category', 'Billed', 'Amount per charge', 'Charges paid in ' + Y, 'Paid in ' + Y, 'Count', 'Business %', 'Reimbursed by', 'Reimbursed in ' + Y, 'Deductible ' + Y, 'Receipt', 'Paid by', 'Status', 'Flags', 'Tax note', 'Notes'].map(q).join(','));
      D.rows.slice().sort(function (a, b) { return (a.category || 'zz').localeCompare(b.category || 'zz') || (a.item || '').localeCompare(b.item || ''); }).forEach(function (r) {
        var d = dedOf(r, Y); var fl = flagsOf(r, Y); if (isBig(r)) fl.push(BIG_NOTE);
        L.push([r.item, r.vendor, ENT_NAME[r.entity] || r.entity, CAT_NAME[r.category || ''], KIND[r.kind] || '', typeof r.amount === 'number' ? r.amount.toFixed(2) : '', d.n == null ? '' : d.n, d.amt.toFixed(2), d.est ? 'worked out from dates' : 'entered', pctOf(r), r.reimbBy, reimbOf(r, Y) === null ? (r.reimbBy ? 'to fill in' : '') : reimbOf(r, Y).toFixed(2), d.ded.toFixed(2), rcText(r), r.paidBy, STATUS[r.status] || '', fl.join('; '), r.taxNote, r.notes].map(q).join(','));
      });
      L.push('');
      L.push(['MILEAGE', 'From / to, or purpose', 'Work', 'Miles one way', 'Round trip', 'Miles', 'Rate (cents)', 'Deduction'].map(q).join(','));
      var mt = tripsIn(Y).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      mt.forEach(function (t) { var c = rateFor(t.date); var d = tripDed(t); L.push([t.date, t.where, WORK_NAME[t.work] || t.work, t.miles, t.roundTrip ? 'yes' : 'no', tripMiles(t), c == null ? '' : c, d == null ? '' : d.toFixed(2)].map(q).join(',')); });
      L.push('');
      L.push(['TOTALS BY CATEGORY', 'Items', 'Paid in ' + Y + ' (after business %)'].map(q).join(','));
      var ct = catTotals(Y), sum = 0;
      CAT.concat([['', 'Not set']]).forEach(function (c) { var v = ct[c[0]]; if (!v) return; L.push([c[1] + (c[0] === 'vehicle' ? ' (not added; mileage used instead)' : ''), v.n, v.now.toFixed(2)].map(q).join(',')); if (c[0] !== 'vehicle') sum += v.now; });
      var md = mt.reduce(function (a, t) { return a + (tripDed(t) || 0); }, 0), mm = mt.reduce(function (a, t) { return a + tripMiles(t); }, 0);
      L.push([q('Business mileage (' + miles1(mm).replace(/,/g, '') + ' mi)'), mt.length, md.toFixed(2)].join(','));
      L.push(['Total', '', (sum + md).toFixed(2)].join(','));
      L.push('');
      L.push(['REIMBURSEMENTS (not income, not deductible)', 'From', 'Received in ' + Y, 'Note'].map(q).join(','));
      reimbList(Y).forEach(function (x) { L.push([x.what, x.by, x.amt === null ? 'to fill in' : x.amt.toFixed(2), x.note].map(q).join(',')); });
      L.push(q('Mileage rates: IRS business standard mileage rate, 2026: 72.5 cents (1 Jan-30 Jun, IR-2025-128), 76 cents (1 Jul-31 Dec, IR-2026-29); 2025: 70 cents (IR-2024-312). irs.gov/tax-professionals/standard-mileage-rates, read 29 Nov 2026.'));
      return L.join('\n') + '\n';
    }
    return { today: today, ymd: ymd, untilFor: untilFor, paidIn: paidIn, pctOf: pctOf, reimbOf: reimbOf, dedOf: dedOf, isBig: isBig, rcFor: rcFor, flagsOf: flagsOf, companyPaid: companyPaid,
      isMine: isMine, rcState: rcState, needsRc: needsRc, rateFor: rateFor, tripMiles: tripMiles, tripDed: tripDed, tripsIn: tripsIn, monthlyOf: monthlyOf, catTotals: catTotals,
      yearDoc: yearDoc, reimbList: reimbList, mine: mine, figs: figs, bracketTax: bracketTax, project: project, incOf: incOf, bizFor: bizFor, inputsFor: inputsFor, projection: projection,
      csv: csv, taxCsv: taxCsv, rcText: rcText };
  }

  /* ================================================================ the sheet */
  var CSS = [
    '.sheetbg.wobg .sheet{width:min(1180px,100%)}.sheetbg.wobg .shb>.wo{flex:none}',
    '.wo{--paper:#04111b;--sheetc:#071826;--soft:var(--mut);--rule:#3ee8ff1c;--rule2:#3ee8ff40;--accent:var(--c);--accent-ink:#022231;--warnbg:#ffb64814;--good:var(--okc);--goodbg:#4ade8018;',
    ' --e-sixfold:#4ade80;--e-a365:#fb923c;--e-surge:#f472b6;--e-traverse:#60a5fa;--e-unsorted:#94a3b8;--e-peak:#fbbf24;display:grid;gap:18px;font-size:13.5px;line-height:1.5;color:var(--ink)}',
    '.wo *{box-sizing:border-box;min-width:0}',
    '.wo [hidden]{display:none!important}.wo{overflow-wrap:break-word}.wo td{overflow-wrap:normal;word-break:normal}',
    '.wo h2{font:500 10px "JetBrains Mono",monospace;letter-spacing:.16em;text-transform:uppercase;color:var(--c);margin:0 0 8px}',
    '.wo h3{font:600 17px/1.2 Rajdhani,sans-serif;margin:0}',
    '.wo .wview{display:grid;gap:18px}.wo section{display:grid;gap:0}',
    '.wo .money{font-family:"JetBrains Mono",monospace;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.wo .tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.wo .wbtn{border:1px solid #3ee8ff55;color:var(--c);background:transparent;border-radius:6px;padding:8px 14px;font:600 12px Inter,sans-serif;letter-spacing:.02em;min-height:38px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none}',
    '.wo .wbtn.primary{background:var(--c);color:#022231;border-color:var(--c);box-shadow:0 0 14px #3ee8ff55}',
    '.wo .wbtn.danger{color:var(--bad);border-color:#ff6b6b88}.wo .wbtn:disabled{opacity:.5;cursor:default}',
    '.wo .tabbar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--rule2)}',
    '.wo .wtabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;flex-wrap:nowrap;max-width:100%}.wo .wtabs::-webkit-scrollbar{display:none}',
    '.wo .wtab{flex:none;border:0;background:none;padding:10px 12px;cursor:pointer;font:600 13px/1.2 Inter,sans-serif;color:var(--mut);border-bottom:2px solid transparent;margin-bottom:-1px;min-height:44px;white-space:nowrap}',
    '.wo .wtab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--c)}',
    '.wo .yearpick{white-space:nowrap;display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--mut);padding-bottom:6px}',
    '.wo select,.wo input,.wo textarea{font:inherit;color:var(--ink);color-scheme:dark}',
    '.wo .yearpick select,.wo .filters select,.wo .filters input[type=search]{border:1px solid var(--rule2);background:var(--paper);border-radius:8px;padding:6px 10px;font-size:14px}',
    '.wo .totals{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}',
    '.wo .tot{background:#3ee8ff08;border:1px solid var(--rule);border-top:3px solid var(--tc,var(--c));border-radius:8px;padding:10px 12px;display:grid;gap:5px}',
    '.wo .tot b{font:600 14px/1.2 Inter,sans-serif}',
    '.wo .tot .line{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--mut)}.wo .tot .line span:last-child{color:var(--ink)}',
    '.wo .tot .owed span:last-child{color:var(--warn);font-weight:600}',
    '.wo .tot.big b{font-size:12px;color:var(--mut);font-weight:500}.wo .tot.big .fig{font:600 26px/1.1 Rajdhani,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.02em}',
    '.wo .tot.big.owe .fig{color:var(--warn)}.wo .tot.big.ref .fig{color:var(--okc)}',
    '.wo .due{display:flex;flex-wrap:wrap;gap:8px}.wo .duechip{background:var(--warnbg);color:var(--warn);border:1px solid #ffb64844;border-radius:999px;padding:4px 11px;font-size:12.5px}',
    '.wo .muted{color:var(--mut)}',
    '.wo .filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.wo .wchip{border:1px solid #3ee8ff40;background:transparent;border-radius:999px;padding:5px 12px;cursor:pointer;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;color:#a9e9f7}',
    '.wo .wchip[aria-pressed="true"]{background:var(--ink);color:#022231;border-color:var(--ink)}',
    '.wo .wchip.mine{border-color:var(--c);color:var(--c);font-weight:600}.wo .wchip.mine[aria-pressed="true"]{background:var(--c);color:#022231}',
    '.wo .fsep{width:1px;align-self:stretch;background:var(--rule2);margin:2px 4px}',
    '.wo .wdot{width:9px;height:9px;border-radius:50%;background:var(--tc);flex:none;margin:0}',
    '.wo .book{border:1px solid var(--rule);border-radius:8px;overflow:hidden;background:#02080e}',
    '.wo .scroll{overflow-x:auto}',
    '.wo table{width:100%;border-collapse:collapse}',
    '.wo .book.wide table{min-width:1060px}.wo .book.mid table{min-width:620px}',
    '.wo th{text-align:left;font:500 10px "JetBrains Mono",monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);padding:10px 10px;border-bottom:1px solid var(--rule2);white-space:nowrap}',
    '.wo td{padding:9px 10px;border-bottom:1px solid var(--rule);vertical-align:top}',
    '.wo tr.row{cursor:pointer}.wo tr.row:hover td{background:#3ee8ff0a}.wo tr.off td{color:var(--mut)}',
    '.wo tr.wsum td{font-weight:600;border-top:1px solid var(--rule2);border-bottom:0}',
    '.wo td.num,.wo th.num{text-align:right}',
    '.wo .item b{display:block;font-weight:600}.wo .item small,.wo td small{color:var(--mut);display:block;font-size:12px}',
    '.wo .flags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}',
    '.wo .ent{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-size:12.5px}',
    '.wo .pill{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:600;white-space:normal}',
    '.wo .p-owed,.wo .p-flag{background:var(--warnbg);color:var(--warn);border:1px solid #ffb64844}',
    '.wo .p-repaid,.wo .p-rc{background:var(--goodbg);color:var(--okc);border:1px solid #4ade8044}',
    '.wo .p-planned{border:1px dashed var(--rule2);color:var(--mut)}.wo .p-cancelled,.wo .p-info{border:1px solid var(--rule2);color:var(--mut)}',
    '.wo .blank{color:var(--warn);font-style:italic}',
    '.wo .emptybox{padding:24px 18px;display:grid;gap:10px;justify-items:start;max-width:64ch}',
    '.wo .form{background:#3ee8ff06;border:1px solid var(--rule2);border-radius:10px;padding:16px;display:grid;gap:14px}',
    '.wo .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}',
    '.wo label{display:grid;gap:4px;font-size:12px;color:var(--mut)}',
    '.wo label input,.wo label select,.wo label textarea{border:1px solid #3ee8ff40;background:var(--paper);border-radius:8px;padding:8px 10px;width:100%;font-size:16px;outline:none;min-height:40px}',
    '.wo label input:focus,.wo label select:focus,.wo label textarea:focus{border-color:var(--c)}',
    '.wo label.wide{grid-column:1/-1}',
    '.wo label.check{display:flex;align-items:center;gap:8px;color:var(--ink);font-size:13.5px;min-height:40px;align-self:end}.wo label.check input{width:20px;height:20px;margin:0;min-height:0}',
    '.wo .taxbox{border-top:1px dashed var(--rule2);padding-top:14px;display:grid;gap:12px}',
    '.wo .preview{font-size:13.5px;margin:0}.wo .preview b{font-family:"JetBrains Mono",monospace}',
    '.wo .formbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.wo .formbar .grow{flex:1}',
    '.wo .wnote{font-size:12px;color:var(--mut);margin:0}',
    '.wo .wmsg{padding:9px 12px;border-radius:6px;background:var(--warnbg);color:var(--warn);border:1px solid #ffb64844;font-size:13px}',
    '.wo .guide{padding:11px 14px;border-radius:8px;border:1px solid var(--rule2);background:#3ee8ff06;font-size:13.5px;color:#cfeef7}',
    '.wo .guide b{color:var(--ink)}.wo .guide p{margin:8px 0}',
    '.wo .confirm{display:inline-flex;gap:8px;align-items:center;font-size:12.5px;flex-wrap:wrap}',
    '.wo .checklist{margin:0;padding-left:20px;display:grid;gap:6px}',
    '.wo .wfoot{color:var(--mut);font-size:12px;border-top:1px solid var(--rule);padding-top:12px;display:grid;gap:6px}',
    '.wo a{color:var(--c)}',
    '.wo .calc td small{display:block;color:var(--mut);font-size:12px;margin-top:2px;max-width:78ch}',
    '.wo .calc tr.whd td{font:500 10px "JetBrains Mono",monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--c);background:#3ee8ff08;padding-top:12px}',
    '.wo .calc tr.res td{font-weight:700;border-top:1px solid var(--rule2)}',
    '.wo .payer{display:grid;grid-template-columns:minmax(0,2fr) repeat(3,minmax(0,1fr)) auto;gap:8px;align-items:end;padding:10px 0;border-bottom:1px dashed var(--rule)}',
    '.wo .payer .wide2{grid-column:1/-2}',
    '.wo .setbox{display:grid;gap:10px;background:#3ee8ff06;border:1px solid var(--rule);border-radius:8px;padding:14px 16px}',
    '.wo .setbox .big1{font:600 20px/1.3 Rajdhani,sans-serif;letter-spacing:.01em}.wo .setbox .big1 .money{font-size:20px}',
    '.wo .qgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
    '.wo .wq{border:1px solid var(--rule);border-radius:8px;padding:10px 12px;display:grid;gap:4px;background:#02080e}.wo .wq b{font:600 13px/1.2 Inter,sans-serif}.wo .wq .money{font-size:15px}',
    '.wo .src{margin:0;padding-left:18px;display:grid;gap:4px}',
    '.wo .rbox{border-top:1px dashed var(--rule2);padding-top:14px;display:grid;gap:10px}.wo .rbox.obox{border-top:0;padding-top:0;gap:8px}',
    '.wo .rlist{display:flex;flex-wrap:wrap;gap:10px}',
    '.wo .rc{width:148px;background:#02080e;border:1px solid var(--rule2);border-radius:8px;overflow:hidden;display:grid;font-size:12px;align-content:start}',
    '.wo .rc .th{height:104px;display:grid;place-items:center;background:#3ee8ff10;color:var(--mut);font:600 18px/1 Rajdhani,sans-serif;overflow:hidden}',
    '.wo .rc .th img{width:100%;height:100%;object-fit:cover;display:block}',
    '.wo .rc .wmeta{padding:6px 8px;display:grid;gap:4px;overflow-wrap:anywhere}.wo .rc .wmeta a{font-weight:600}',
    '.wo .rc .wacts{display:flex;flex-wrap:wrap;gap:4px;margin:0}',
    '.wo .rc .wacts button{border:1px solid var(--rule2);background:transparent;color:var(--c);border-radius:6px;padding:4px 8px;font-size:12px;cursor:pointer;min-height:32px}',
    '.wo .rc select{width:100%;font-size:13px;border:1px solid var(--rule2);border-radius:6px;background:var(--paper);padding:4px}',
    '.wo .upl{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.wo .upl input[type=file]{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}',
    '.wo .ocell{display:grid;gap:8px;align-content:start}',
    '.wo .mineSum{margin-top:10px}',
    '@media (max-width:760px){',
    ' .wo .payer{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.wo .payer .wide2{grid-column:1/-1}.wo .rc{width:calc(50% - 5px)}',
    ' .wo .wtabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:100%}.wo .wtab{padding:8px 4px;font-size:12.5px;white-space:normal;text-align:center;min-height:44px}.wo .tabbar{gap:4px}.wo .book.mid table{min-width:0;font-size:12.5px}.wo .book.mid td,.wo .book.mid th{padding:8px 6px}',
    /* the book as cards on a phone: one card an expense, the deductible on the right */
    ' .wo .book.wide table{min-width:0}.wo .book.wide thead{display:none}',
    ' .wo .book.wide tr.row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:10px 12px;border-bottom:1px solid var(--rule)}',
    ' .wo .book.wide tr.row td{display:block;border:0;padding:0;font-size:12.5px}',
    ' .wo .book.wide tr.row td.item{grid-column:1/-1;font-size:13.5px}',
    ' .wo .book.wide tr.row td[data-l]:not(.num)::before{content:attr(data-l) ": ";color:var(--mut)}',
    ' .wo .book.wide tr.row td.ded{grid-column:2;grid-row:2/span 4;text-align:right;align-self:start}',
    ' .wo .book.wide tr.row td.ded .money{font:600 17px Rajdhani,sans-serif}',
    ' .wo .book.wide tr.row td.amt{text-align:left}.wo .book.wide tr.row td.amt::before{content:"Amount: ";color:var(--mut)}',
    ' .wo .book.wide tr.row td:empty{display:none}',
    '}'
  ].join('\n');

  function open(ctx) {
    var el = ctx.el, apost = ctx.apost, aget = ctx.aget, API = ctx.API;
    if (!document.getElementById('wo-css')) { var st = document.createElement('style'); st.id = 'wo-css'; st.textContent = CSS; document.head.appendChild(st); }
    var sh = ctx.sheet('Write-offs', 'Deductions, receipts, mileage · not tax advice');
    var bg = sh.body.closest('.sheetbg'); if (bg) bg.classList.add('wobg');
    sh.body.id = 'wosheet';
    var D = { rows: [], trips: [], years: {}, rcs: [] }, C = core(D);
    var $ = function (id) { return document.getElementById('wo-' + id); };
    var today = C.today, taxYear = new Date().getFullYear(), view = ctx.view || 'mine', loaded = false;
    var filt = { ent: 'all', q: '', show: 'mine' }, editing = null, mEditing = null, usage = null;
    var nid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
    var okId = function (id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id); };
    var fileUrl = function (x, dl) { return API + '?action=jvwofile&id=' + encodeURIComponent(x.id) + (dl ? '&dl=1' : ''); };
    var pctOf = C.pctOf, dedOf = C.dedOf, reimbOf = C.reimbOf, flagsOf = C.flagsOf, isBig = C.isBig, isMine = C.isMine, needsRc = C.needsRc, rcState = C.rcState, rcFor = C.rcFor,
      rateFor = C.rateFor, tripMiles = C.tripMiles, tripDed = C.tripDed, tripsIn = C.tripsIn, monthlyOf = C.monthlyOf, catTotals = C.catTotals, yearDoc = C.yearDoc, reimbList = C.reimbList;

    /* ---- the frame: status line, tabs, the tax year, the six views, the footer ---- */
    var W = el('div', 'wo'); sh.body.appendChild(W);
    var status = function (t) { var s = $('status'); if (!s) return; s.textContent = t || ''; s.hidden = !t; };
    var mk = function (tag, id, cls, text) { var n = el(tag, cls || null, text == null ? null : text); if (id) n.id = 'wo-' + id; return n; };
    var head = mk('div', null, 'tools'); var addB = mk('button', 'addBtn', 'wbtn primary', 'Add an expense'); addB.type = 'button'; var csvB = mk('button', 'csvBtn', 'wbtn', 'Download CSV'); csvB.type = 'button';
    head.appendChild(addB); head.appendChild(csvB);
    var stat = mk('div', 'status', 'wmsg'); stat.hidden = true; stat.setAttribute('role', 'status');
    var VIEWS = [['mine', 'My deductions'], ['all', 'All expenses'], ['mileage', 'Mileage log'], ['receipts', 'Receipts'], ['tax', 'Tax projection'], ['summary', 'Year-end summary']];
    var tb = mk('div', null, 'tabbar'), tabs = mk('div', null, 'wtabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Write-offs views');
    VIEWS.forEach(function (v) { var b = mk('button', 'tab-' + v[0], 'wtab', v[1]); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('data-v', v[0]); b.addEventListener('click', function () { showView(v[0]); }); tabs.appendChild(b); });
    var yp = el('label', 'yearpick'); yp.appendChild(document.createTextNode('Tax year ')); var ys = mk('select', 'yearSel'); ys.setAttribute('aria-label', 'Tax year'); yp.appendChild(ys);
    tb.appendChild(tabs); tb.appendChild(yp);
    W.appendChild(tb); W.appendChild(head); W.appendChild(stat);
    var loading = el('div', 'muted', 'Reading your write-offs…'); W.appendChild(loading);
    var V = {}; VIEWS.forEach(function (v) { V[v[0]] = mk('div', 'v-' + v[0], 'wview'); V[v[0]].hidden = true; W.appendChild(V[v[0]]); });
    var html = function (node, parts) { parts.forEach(function (p) { node.appendChild(p); }); return node; };
    var guide = function (b, rest) { var g = el('div', 'guide'); if (b) g.appendChild(el('b', null, b)); if (rest) g.appendChild(document.createTextNode(' ' + rest)); return g; };
    var sec = function (title, id) { var s = el('section'); if (title) s.appendChild(mk('h2', id || null, null, title)); return s; };

    /* the book (My deductions and All expenses share it; the filter decides) */
    var bookSec = sec('The book', 'bookH');
    var filters = mk('div', 'filters', 'filters'); bookSec.appendChild(filters);
    var mineSum = mk('div', 'mineSum', 'setbox mineSum'); mineSum.hidden = true; bookSec.appendChild(mineSum);
    var book = el('div', 'book wide'); book.style.marginTop = '10px'; var scr = el('div', 'scroll'), tbl = el('table'), th = el('thead'), thr = el('tr');
    [['Item'], ['Company'], ['Billed'], ['Amount', 'num'], ['Paid / renews'], ['Paid by'], ['Owed back', null, 'rbTh'], ['Category'], ['Deductible', 'num', 'dedTh']].forEach(function (c) { var x = el('th', c[1] || null, c[0]); if (c[2]) x.id = 'wo-' + c[2]; thr.appendChild(x); });
    th.appendChild(thr); tbl.appendChild(th); var rowsB = mk('tbody', 'rows'); tbl.appendChild(rowsB); scr.appendChild(tbl); book.appendChild(scr);
    var empty = mk('div', 'empty', 'emptybox'); empty.hidden = true;
    empty.appendChild(el('h3', null, 'Nothing in the ledger yet'));
    empty.appendChild(el('p', 'muted', 'Add each thing you pay for: domains, hosting, email seats, phone lines, ads, printing. Tag it to the company it belongs to, and mark anything you paid personally that the company owes you.'));
    var eAdd = mk('button', 'emptyAdd', 'wbtn primary', 'Add the first expense'); eAdd.type = 'button'; empty.appendChild(eAdd);
    book.appendChild(empty); bookSec.appendChild(book);
    bookSec.appendChild(el('p', 'wnote', 'Deductible = what was actually paid in the tax year × business use %. Yearly bills count in the year they are paid, monthly ones once for each month paid. Counts marked "count estimated" were worked out from the dates on file: open the item and enter the real number of charges or the total paid.'));
    var formSlot = mk('section', 'formSlot'); formSlot.hidden = true;
    var totSec = sec('By company', 'totH'); totSec.appendChild(mk('div', 'totals', 'totals'));
    var dueSec = sec('Renewing in the next 30 days', 'dueH'); dueSec.appendChild(mk('div', 'due', 'due'));
    V.all.appendChild(totSec); V.all.appendChild(dueSec); V.mine.appendChild(formSlot); V.mine.appendChild(bookSec);   /* in the page from the start; showView moves the form and the book */

    /* mileage */
    html(V.mileage, [guide('Commuting from home to a regular workplace doesn\'t count.', 'Log each work trip on the day: where you went and why, and the miles.')]);
    var mSec = sec('Log a trip', 'mFormH'), mForm = mk('form', 'mForm', 'form'); mForm.noValidate = true;
    var mg = el('div', 'grid');
    var lab = function (text, node, cls) { var l = el('label', cls || null); l.appendChild(typeof text === 'string' ? document.createTextNode(text) : text); l.appendChild(node); return l; };
    var inp = function (id, type, ph, attrs) { var i = mk('input', id); i.type = type; if (ph) i.placeholder = ph; Object.keys(attrs || {}).forEach(function (k) { i.setAttribute(k, attrs[k]); }); return i; };
    mg.appendChild(lab('Date', inp('mDate', 'date')));
    mg.appendChild(lab('From / to, or purpose', inp('mWhere', 'text', 'e.g. Englewood office to Peak Pickleball, member tour'), 'wide'));
    mg.appendChild(lab('Miles (one way)', inp('mMiles', 'number', '0.0', { step: '0.1', min: '0', inputmode: 'decimal' })));
    var mWork = mk('select', 'mWork'); WORK.forEach(function (w) { var o = el('option', null, w[1]); o.value = w[0]; mWork.appendChild(o); }); mg.appendChild(lab('Which work', mWork));
    var rtl = el('label', 'check'); rtl.appendChild(inp('mRT', 'checkbox')); rtl.appendChild(document.createTextNode(' Round trip (doubles the miles)')); mg.appendChild(rtl);
    mForm.appendChild(mg);
    var mbar = el('div', 'formbar'); var mSave = mk('button', 'mSave', 'wbtn primary', 'Add trip'); mSave.type = 'submit'; var mCancel = mk('button', 'mCancel', 'wbtn', 'Cancel edit'); mCancel.type = 'button'; mCancel.hidden = true;
    html(mbar, [mSave, mCancel, el('span', 'grow'), mk('span', 'mDelSlot')]); mForm.appendChild(mbar); mForm.appendChild(mk('div', 'mRcSlot'));
    mSec.appendChild(mForm); V.mileage.appendChild(mSec);
    var oSec = el('section'); oSec.style.cssText = 'display:grid;gap:10px'; oSec.appendChild(mk('h2', 'oH', null, 'Proof for mileage')); oSec.lastChild.style.margin = '0';
    var og = el('div', 'guide');
    var p1 = el('p'); p1.style.marginTop = '0'; p1.appendChild(el('b', null, 'Trips at the standard mileage rate don\'t need receipts.')); p1.appendChild(document.createTextNode(' The proof is a log made at or near the time of each trip (a weekly log counts) with the date, where you went, the business purpose and the miles, plus the car\'s total miles for the year: its odometer at the start and end of the year (IRS Publication 463 (2025), chapter 5: "Timely kept records" and Table 5-1). The log on this tab is that record.'));
    var p2 = el('p'); p2.style.marginBottom = '0'; p2.appendChild(el('b', null, 'Charging is not a separate write-off.')); p2.appendChild(document.createTextNode(' With the standard mileage rate you can\'t also deduct actual car costs such as gasoline, oil, repairs, insurance or depreciation (Pub 463, chapter 4). Charging is the Tesla\'s fuel, so the rate covers it. Business parking and tolls are still deducted on top: keep those receipts and attach them to the trip.'));
    og.appendChild(p1); og.appendChild(p2); oSec.appendChild(og);
    var oForm = mk('form', 'oForm', 'form'); oForm.noValidate = true; var oG = el('div', 'grid');
    var tY = function () { var s = el('span', 'tY'); s.textContent = taxYear; return s; };
    var ocell = function (which, id, pic) { var c = el('div', 'ocell'); var l = el('label'); var sp = el('span'); sp.appendChild(document.createTextNode(which === 'start' ? 'Odometer at the start of ' : 'Odometer at the end of ')); sp.appendChild(tY()); sp.appendChild(document.createTextNode(which === 'start' ? ' (1 Jan, or the first business day)' : ' (31 Dec)')); l.appendChild(sp); l.appendChild(inp(id, 'number', 'miles', { min: '0', step: '1', inputmode: 'numeric' })); c.appendChild(l); c.appendChild(mk('div', pic)); return c; };
    oG.appendChild(ocell('start', 'oStart', 'oPicStart')); oG.appendChild(ocell('end', 'oEnd', 'oPicEnd')); oForm.appendChild(oG);
    oForm.appendChild(el('p', 'wnote', 'Enter each reading from the Tesla\'s odometer on the day, and take a photo of the screen beside it: the photo is kept here with the date it was taken.'));
    oForm.appendChild(mk('p', 'oPct', 'preview'));
    var obar = el('div', 'formbar'); var oSave = mk('button', 'oSave', 'wbtn', 'Save odometer readings'); oSave.type = 'submit'; obar.appendChild(oSave); obar.appendChild(mk('span', 'oMsg', 'wnote')); oForm.appendChild(obar);
    oSec.appendChild(oForm); V.mileage.appendChild(oSec);
    V.mileage.appendChild(guide('Your truck is partly reimbursed by Surge', '(shown on the paystub as an exempt, non-taxable reimbursement). So business miles may only be deductible beyond what that reimbursement covers: a preparer should confirm. The deduction below is before any reimbursement.'));
    var tForm = mk('form', 'tForm', 'form'); tForm.noValidate = true; var tG = el('div', 'grid');
    var tl = el('label'); var tsp = el('span'); tsp.appendChild(document.createTextNode('Truck reimbursement received in ')); tsp.appendChild(tY()); tsp.appendChild(document.createTextNode(' ($)')); tl.appendChild(tsp); tl.appendChild(inp('tAmt', 'number', 'e.g. weekly amount × weeks paid', { min: '0', step: '0.01', inputmode: 'decimal' })); tG.appendChild(tl);
    tG.appendChild(lab('From', inp('tBy', 'text', 'Surge'))); tG.appendChild(lab('Note', inp('tNote', 'text', 'e.g. so much a week, exempt reimbursement on the Surge paystub'), 'wide'));
    tForm.appendChild(tG); var tbar = el('div', 'formbar'); var tSave = mk('button', 'tSave', 'wbtn', 'Save truck reimbursement'); tSave.type = 'submit'; tbar.appendChild(tSave); tbar.appendChild(mk('span', 'tMsg', 'wnote')); tForm.appendChild(tbar);
    V.mileage.appendChild(tForm);
    var tableBox = function (cols, bodyId, cls) { var b = el('div', 'book ' + (cls || 'mid')), s = el('div', 'scroll'), t = el('table'), h = el('thead'), r = el('tr'); cols.forEach(function (c) { var x = el('th', c[1] || null, c[0]); if (c[2]) x.id = 'wo-' + c[2]; r.appendChild(x); }); h.appendChild(r); t.appendChild(h); t.appendChild(mk('tbody', bodyId)); s.appendChild(t); b.appendChild(s); return b; };
    var mt1 = sec('Totals', 'mTotH'); mt1.appendChild(mk('div', 'mTotals', 'totals')); V.mileage.appendChild(mt1);
    var mt2 = sec('By month', 'mMonH'); mt2.appendChild(tableBox([['Month'], ['Trips', 'num'], ['Miles', 'num'], ['Rate', 'num'], ['Deduction', 'num']], 'mMonths')); V.mileage.appendChild(mt2);
    var mt3 = sec('The log', 'mLogH'); mt3.appendChild(tableBox([['Date'], ['From / to, or purpose'], ['Work'], ['Miles', 'num'], ['Deduction', 'num']], 'mRows')); V.mileage.appendChild(mt3);

    /* year-end summary */
    V.summary.appendChild(guide('A guide for whoever files your taxes, not tax advice.', 'These are the figures on file, sorted by Schedule C category. Whoever files decides what is deductible and how.'));
    var s1 = sec('At a glance', 'sTotH'); s1.appendChild(mk('div', 'sTotals', 'totals')); V.summary.appendChild(s1);
    var s2 = sec('By Schedule C category', 'sCatH'); s2.appendChild(tableBox([['Category'], ['Items', 'num'], ['Paid so far', 'num'], ['By 31 Dec', 'num', 'sProjTh']], 'sCats')); V.summary.appendChild(s2);
    var s3 = sec('Reimbursements: not income, not deductible', 'sRbH'); s3.appendChild(tableBox([['What'], ['From'], ['Received', 'num']], 'sReimb'));
    var s3n = el('p', 'wnote', 'Listed so whoever files sees them. Expense reimbursements are already taken off that expense\'s deductible figure. The truck reimbursement is not taken off the mileage figure: a preparer decides how it applies.'); s3n.style.marginTop = '8px'; s3.appendChild(s3n); V.summary.appendChild(s3);
    var s4 = sec('Check before filing', 'sChkH'); s4.appendChild(mk('div', 'sChecks')); V.summary.appendChild(s4);
    var stools = el('div', 'tools'); var tcB = mk('button', 'taxCsvBtn', 'wbtn primary', 'Download CSV for a preparer'); tcB.type = 'button'; var tcC = mk('button', 'taxCopyBtn', 'wbtn', 'Copy CSV'); tcC.type = 'button'; stools.appendChild(tcB); stools.appendChild(tcC); V.summary.appendChild(stools);
    V.summary.appendChild(el('p', 'wnote', '"By 31 Dec" adds the bills still due before year end. The CSV has every expense with its category, charges paid, business %, deductible amount and receipt; then the mileage log; then the category totals.'));

    /* tax projection */
    V.tax.appendChild(guide('A guide to plan with, not tax advice. Check with whoever files your taxes.', 'It assumes you file single, take the standard deduction and have no dependents. It uses what you have earned so far plus what you expect by 31 December, and the business expenses and mileage in this tracker.'));
    var xym = mk('div', 'xYearMsg', 'wmsg'); xym.hidden = true; V.tax.appendChild(xym);
    var x1 = sec('What you would owe or get back', 'xTopH'); x1.appendChild(mk('div', 'xTop', 'totals')); V.tax.appendChild(x1);
    var x2 = sec('What to set aside', 'xSetH'); x2.appendChild(mk('div', 'xSet', 'setbox')); V.tax.appendChild(x2);
    var x3 = el('section'); var x3h = mk('h2', 'xFormH'); x3h.appendChild(document.createTextNode('Income for ')); x3h.appendChild(tY()); x3.appendChild(x3h); var xForm = mk('form', 'xForm', 'form'); xForm.noValidate = true; x3.appendChild(xForm); V.tax.appendChild(x3);
    var x4 = sec('How it is worked out', 'xCalcH'); var cb = el('div', 'book'), ct = el('table', 'calc'), cth = el('thead'), ctr = el('tr'); ctr.appendChild(el('th', null, 'Line, with its rule and source')); ctr.appendChild(el('th', 'num', 'Amount')); cth.appendChild(ctr); ct.appendChild(cth); ct.appendChild(mk('tbody', 'xCalc')); cb.appendChild(ct); x4.appendChild(cb);
    var x4n = el('p', 'wnote', 'Below $100,000 of taxable income the IRS tax table works in $50 bands, so the return can differ from this by a few dollars. Social Security, Medicare and Colorado FAMLI (PFML) taken from your pay are not income tax and are not credited against it.'); x4n.style.marginTop = '8px'; x4.appendChild(x4n); V.tax.appendChild(x4);
    var x5 = sec('May qualify: check (not counted above)', 'xCredH'); x5.appendChild(mk('div', 'xCred', 'guide')); V.tax.appendChild(x5);
    var x6 = sec('Quarterly estimated tax', 'xQH'); x6.appendChild(mk('div', 'xQ', 'setbox')); V.tax.appendChild(x6);
    var x7 = sec('Do I need receipts?', 'xRcH'); var x7g = el('div', 'guide');
    [['Yes, keep them.', ' The IRS says the papers behind an expense should show who was paid, how much, when, and proof you paid; plus what was bought, so it is clear it was for the business. A bank or card statement proves payment but usually not what you bought, so keep the receipt or invoice too (IRS, "What kind of records should I keep").', 'marginTop'],
      ['Mileage needs a log, not receipts:', ' the date, where, why and the miles, written at or near the time (a weekly log counts). The Mileage log tab is that log (IRS Publication 463, chapter 5, 2025 edition).'],
      ['How long:', ' generally 3 years from filing; 6 years if income was left off by more than 25%; 7 years for a bad-debt or worthless-securities loss (IRS, "How long should I keep records"). Keep receipts for big purchases like the laptop as long as you are deducting or depreciating them.'],
      [null, 'Use the Receipts tab to keep a photo or PDF of each one here, so a lost paper receipt is not a lost deduction.', 'marginBottom']].forEach(function (x) { var p = el('p'); if (x[2]) p.style[x[2]] = '0'; if (x[0]) p.appendChild(el('b', null, x[0])); p.appendChild(document.createTextNode(x[1])); x7g.appendChild(p); });
    x7.appendChild(x7g); V.tax.appendChild(x7);

    /* receipts */
    V.receipts.appendChild(guide('Keep every receipt here until tax time.', 'Take a photo or pick a PDF; it is stored on your J.A.R.V.I.S. server, private to you (and in the nightly encrypted backup). Receipts not matched to an expense or trip wait in the inbox below: match each one when you can.'));
    var r1 = sec('Add a receipt', 'rUpH'); r1.appendChild(mk('div', 'rUpl', 'upl')); var r1n = el('p', 'wnote'); r1n.style.marginTop = '8px'; r1n.appendChild(document.createTextNode('Photos, PDFs, PNG, JPEG, WebP or GIF, up to 20 MB each. Large photos are shrunk before storing. ')); r1n.appendChild(mk('span', 'rUsage')); r1.appendChild(r1n); V.receipts.appendChild(r1);
    var r2 = sec('Receipts inbox (not matched yet)', 'rInH'); r2.appendChild(mk('div', 'rInbox', 'rlist')); V.receipts.appendChild(r2);
    var r3 = sec('Matched receipts', 'rAllH'); r3.appendChild(mk('div', 'rMatched', 'rlist')); V.receipts.appendChild(r3);

    /* the footer: sources, as the artifact had them, and the old ledger */
    var foot = el('div', 'wfoot');
    var fl = function (parts) { var d = el('div'); parts.forEach(function (p) { if (typeof p === 'string') d.appendChild(document.createTextNode(p)); else { var a = el('a', null, p[0]); a.href = p[1]; a.target = '_blank'; a.rel = 'noopener'; d.appendChild(a); } }); return d; };
    foot.appendChild(fl(['Mileage rates: IRS standard mileage rate for business use. 2026: 72.5 cents a mile for 1 Jan to 30 Jun (IR-2025-128) and 76 cents a mile for 1 Jul to 31 Dec (IR-2026-29; the IRS raised it mid-year). 2025: 70 cents a mile (IR-2024-312). Each trip uses the rate for its date. Source: ', ['irs.gov/tax-professionals/standard-mileage-rates', 'https://www.irs.gov/tax-professionals/standard-mileage-rates'], ', read 29 Nov 2026.']));
    var fb = el('div'); fb.appendChild(el('b', null, 'Sources for the Tax projection')); fb.appendChild(document.createTextNode(' (all read 29 Nov 2026):')); foot.appendChild(fb);
    var ol = el('ol', 'src');
    var li2 = function (parts) { var l = fl(parts); var x = el('li'); while (l.firstChild) x.appendChild(l.firstChild); ol.appendChild(x); };
    li2(['2026 standard deduction (single, $16,100), 2026 tax brackets for single filers, 2026 earned income credit amounts (no qualifying child: $8,680 earned income amount, $664 maximum, phase-out $10,860 to $19,540, $12,200 investment income limit), 2026 QBI threshold ($201,750, phase-in to $276,750), and the new $400 minimum QBI deduction for $1,000 or more of QBI: IRS Rev. Proc. 2025-32, sections 3.01 Table 3, 3.06, 3.14, 3.26 and 2.12. ', ['irs.gov/pub/irs-drop/rp-25-32.pdf', 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf']]);
    li2(['Self-employment tax: 12.4% Social Security plus 2.9% Medicare on 92.35% of net earnings; owed at $400 or more; half deductible: IRS Topic 554. ', ['irs.gov/taxtopics/tc554', 'https://www.irs.gov/taxtopics/tc554'], '. The QBI deduction is 20% of QBI, limited to 20% of taxable income before it (IRC section 199A(a)); QBI is reduced by the deductible half of SE tax (Treas. Reg. 1.199A-3(b)(1)(vi)). The no-child EITC phases in and out at 7.65% (IRC section 32(b)(1)).']);
    li2(['2026 Social Security wage base, $184,500: Social Security Administration. ', ['ssa.gov/oact/cola/cbb.html', 'https://www.ssa.gov/oact/cola/cbb.html']]);
    li2(['Estimated tax: owe $1,000 or more after withholding; safe harbor is the smaller of 90% of this year\'s tax or 100% of last year\'s (110% if last year\'s AGI was over $150,000); no estimates needed if last year\'s tax was zero; due 15 Apr, 15 Jun, 15 Sep and 15 Jan, moved to the next business day on a weekend or holiday: IRS Publication 505 (2026), chapter 2, and IRS Topic 306. ', ['irs.gov/publications/p505', 'https://www.irs.gov/publications/p505'], ' · ', ['irs.gov/taxtopics/tc306', 'https://www.irs.gov/taxtopics/tc306']]);
    li2(['Colorado: tax starts from federal taxable income, with state additions and subtractions (QBI added back only above $500,000 AGI single; the standard deduction limited only above $300,000 AGI; the new federal overtime deduction added back from 2026): Colorado Individual Income Tax Guide (January 2026). ', ['tax.colorado.gov/individual-income-tax-guide', 'https://tax.colorado.gov/individual-income-tax-guide'], '. 2026 rate 4.4%, estimated tax when you expect to owe more than $1,000, required payment the smallest of 70% of this year\'s tax or 100% of last year\'s (110% if last year\'s AGI was over $150,000), due 15 Apr, 15 Jun, 15 Sep and 15 Jan: Colorado DOR form DR 0104EP (2026, dated 06/10/25). ', ['tax.colorado.gov/DR0104EP', 'https://tax.colorado.gov/DR0104EP'], '. The 2026 rate could still be cut by the TABOR rule in C.R.S. 39-22-627; none had been announced on these pages.']);
    li2(['Colorado earned income credit: 25% of the federal credit for tax year 2026 (it was 50% for 2024 and 2025): Colorado DOR. ', ['tax.colorado.gov/CTC-EITC', 'https://tax.colorado.gov/CTC-EITC']]);
    li2(['Receipts and record keeping: IRS "What kind of records should I keep" and "How long should I keep records"; IRS Publication 463 (2025), chapters 4 and 5 (IRS page last reviewed 30 Apr 2026; read again 30 Nov 2026 for the mileage proof box). ', ['irs.gov/publications/p463', 'https://www.irs.gov/publications/p463'], ' · ', ['irs.gov, what records', 'https://www.irs.gov/businesses/small-businesses-self-employed/what-kind-of-records-should-i-keep'], ' · ', ['irs.gov, how long', 'https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records']]);
    li2(['2027 figures: not published yet when this was written. The 2027 plan uses the 2026 figures above and says so.']);
    foot.appendChild(ol);
    foot.appendChild(el('div', null, 'A guide to plan with, not tax advice; check with whoever files your taxes.'));
    var old = el('div'); var oa = mk('a', 'oldLedger', null, 'Open the old Spend Ledger'); oa.href = ctx.oldUrl; oa.target = '_blank'; oa.rel = 'noopener'; old.appendChild(oa); old.appendChild(document.createTextNode(' (claude.ai, read only since the move on 30 Nov 2026; everything in it is here).')); foot.appendChild(old);
    W.appendChild(foot);

    /* ---- the store: one read, then a fresh read after every change ---- */
    function load() {
      return aget('jvwo').then(function (j) {
        if (!document.body.contains(W)) return;   /* closed (or replaced by another sheet) while it was reading */
        if (j._status === 401) { sh.force(); if (ctx.signin) ctx.signin(); return; }
        if (!j.ok) { loading.textContent = ''; status(j.error || 'Write-offs could not be read. Try again in a minute.'); return; }
        D.rows = j.expenses || []; D.trips = j.mileage || []; D.years = j.taxyear || {}; D.rcs = j.receipts || []; usage = j.usage || null;
        loading.remove(); loaded = true; drawYears(); drawAll(); showView(view);
      }, function () { loading.textContent = ''; status('No connection. Write-offs could not be read.'); });
    }
    var write = function (action, body, fail) {
      return apost(action, body).then(function (r) { if (!r || !r.ok) { status((r && r.error) || fail || 'That did not save. Check your connection and try again.'); throw r || {}; } return load().then(function () { return r; }); },
        function (e) { if (e && e.ok === false) throw e; status('No connection. ' + (fail || 'That did not save.')); throw e || {}; });
    };
    var setDoc = function (col, id, data) { return write('jvwoset', { col: col, id: id || '', data: data }); };
    var delDoc = function (col, id) { return write('jvwodel', { col: col, id: id }, 'That did not delete. Check your connection and try again.'); };

    /* ---- totals ---- */
    var money2 = money;
    function drawTotals() {
      var box = $('totals'); box.textContent = '';
      var yr = String(new Date().getFullYear());
      var shown = ENT.filter(function (e) { return e[0] !== 'unsorted' || D.rows.some(function (r) { return r.entity === 'unsorted'; }); });
      shown.forEach(function (e) {
        var mine = D.rows.filter(function (r) { return r.entity === e[0]; });
        var run = mine.reduce(function (a, r) { return a + monthlyOf(r); }, 0);
        var once = mine.filter(function (r) { return r.kind === 'once' && r.status === 'active' && (r.date || '').slice(0, 4) === yr; }).reduce(function (a, r) { return a + (r.amount || 0); }, 0);
        var owed = mine.filter(function (r) { return r.reimb === 'owed'; }).reduce(function (a, r) { return a + (r.amount || 0); }, 0);
        var ded = mine.reduce(function (a, r) { return a + dedOf(r, taxYear).ded; }, 0);
        var blanks = mine.filter(function (r) { return r.status !== 'cancelled' && typeof r.amount !== 'number'; }).length;
        var t = el('div', 'tot'); t.style.setProperty('--tc', 'var(--e-' + e[0] + ')');
        t.appendChild(el('b', null, e[1]));
        var line = function (k, v, cls) { var l = el('div', 'line' + (cls ? ' ' + cls : '')); l.appendChild(el('span', null, k)); l.appendChild(el('span', 'money', v)); t.appendChild(l); };
        line('Recurring a month', money2(run));
        line('One-time in ' + yr, money2(once));
        line('Owed back to you', money2(owed), owed > 0 ? 'owed' : '');
        line('Your deductible ' + taxYear, money2(ded));
        if (blanks) t.appendChild(el('div', 'line', blanks + (blanks === 1 ? ' amount' : ' amounts') + ' to fill in'));
        box.appendChild(t);
      });
    }
    function drawDue() {
      var box = $('due'); box.textContent = '';
      var t0 = today(), d30 = new Date(); d30.setDate(d30.getDate() + 30);
      var lim = d30.toISOString().slice(0, 10);
      var due = D.rows.filter(function (r) { return r.status === 'active' && r.next && r.next >= t0 && r.next <= lim; }).sort(function (a, b) { return a.next < b.next ? -1 : 1; });
      if (!due.length) { box.appendChild(el('span', 'muted', 'Nothing due.')); return; }
      due.forEach(function (r) { box.appendChild(el('span', 'duechip', fmtDate(r.next) + ' · ' + r.item + (typeof r.amount === 'number' ? ' · ' + money(r.amount) : ''))); });
    }

    /* ---- filters and the book ---- */
    function drawFilters() {
      var box = $('filters'); box.textContent = '';
      var chip = function (key, label, color) {
        var b = el('button', 'wchip'); b.type = 'button'; b.setAttribute('aria-pressed', String(filt.ent === key));
        if (color) { var d = el('span', 'wdot'); d.style.setProperty('--tc', color); b.appendChild(d); }
        b.appendChild(document.createTextNode(label));
        b.addEventListener('click', function () { filt.ent = key; drawFilters(); drawBook(); });
        box.appendChild(b);
      };
      if (view === 'mine') {
        var b = el('button', 'wchip mine', 'Needs a receipt'); b.type = 'button'; b.id = 'wo-q-needrc'; b.setAttribute('aria-pressed', String(filt.show === 'needrc'));
        b.addEventListener('click', function () { filt.show = filt.show === 'needrc' ? 'mine' : 'needrc'; drawFilters(); drawBook(); });
        box.appendChild(b); box.appendChild(el('span', 'fsep'));
      }
      chip('all', 'All companies');
      ENT.forEach(function (e) { chip(e[0], e[1], 'var(--e-' + e[0] + ')'); });
      if (view === 'all') {
        var sel = el('select'); sel.id = 'wo-showSel'; sel.setAttribute('aria-label', 'Which items');
        [['live', 'Active and planned'], ['all', 'Everything'], ['mine', 'My deductions'], ['needrc', 'My deductions with no receipt'], ['owed', 'Paid for a company, owed back to me'], ['blank', 'Missing an amount'], ['flagged', 'Anything flagged for taxes']].forEach(function (o) { var op = el('option', null, o[1]); op.value = o[0]; if (filt.show === o[0]) op.selected = true; sel.appendChild(op); });
        sel.addEventListener('change', function () { filt.show = sel.value; drawFilters(); drawBook(); $('showSel').focus(); });
        box.appendChild(sel);
      }
      var qi = el('input'); qi.type = 'search'; qi.id = 'wo-q'; qi.placeholder = 'Search item or vendor'; qi.value = filt.q; qi.setAttribute('aria-label', 'Search');
      qi.addEventListener('input', function () { filt.q = qi.value.trim().toLowerCase(); drawBook(); });
      box.appendChild(qi);
    }
    function drawBook() {
      var tb2 = $('rows'); tb2.textContent = '';
      $('dedTh').textContent = 'Deductible ' + taxYear;
      $('empty').hidden = D.rows.length > 0;
      var mineMode = filt.show === 'mine' || filt.show === 'needrc';
      $('rbTh').textContent = mineMode ? 'Receipt' : 'Owed back';
      var list = D.rows.filter(function (r) {
        if (filt.ent !== 'all' && r.entity !== filt.ent) return false;
        if (filt.show === 'live' && r.status === 'cancelled') return false;
        if (filt.show === 'owed' && r.reimb !== 'owed') return false;
        if (filt.show === 'blank' && typeof r.amount === 'number') return false;
        if (filt.show === 'mine' && !isMine(r, taxYear)) return false;
        if (filt.show === 'needrc' && !needsRc(r, taxYear)) return false;
        if (filt.show === 'flagged' && !flagsOf(r, taxYear).length && !isBig(r)) return false;
        if (filt.q && ((r.item || '') + ' ' + (r.vendor || '') + ' ' + (r.notes || '')).toLowerCase().indexOf(filt.q) < 0) return false;
        return true;
      }).sort(mineMode ? function (a, b) { var ra = needsRc(a, taxYear) ? 0 : 1, rb = needsRc(b, taxYear) ? 0 : 1; return ra - rb || dedOf(b, taxYear).ded - dedOf(a, taxYear).ded || (a.item || '').localeCompare(b.item || ''); } : function (a, b) { return (a.entity + (a.item || '')).localeCompare(b.entity + (b.item || '')); });
      drawMineSum(mineMode);
      var none = filt.show === 'owed' ? 'Nothing is marked as owed back to you. This list is for things you paid for a company (say, on your own card) that the company still has to pay you back: open the expense and set "Back to you?". For your own write-offs, use My deductions.' : filt.show === 'needrc' ? 'Every deduction for ' + taxYear + ' has a receipt attached or noted.' : filt.show === 'mine' ? 'No deductions of yours on file for ' + taxYear + (filt.ent !== 'all' ? ' under ' + (ENT_NAME[filt.ent] || filt.ent) : '') + '.' : 'Nothing matches those filters.';
      if (D.rows.length && !list.length) { var tr0 = el('tr'); var td0 = el('td', 'muted', none); td0.colSpan = 9; tr0.appendChild(td0); tb2.appendChild(tr0); }
      list.forEach(function (r) {
        var tr = el('tr', 'row' + (r.status === 'cancelled' ? ' off' : '')); tr.tabIndex = 0; tr.setAttribute('data-id', r.id);
        var it = el('td', 'item'); it.appendChild(el('b', null, r.item || 'Untitled'));
        var subt = [r.vendor, r.notes].filter(Boolean).join(' · '); if (subt) it.appendChild(el('small', null, subt));
        if (r.taxNote) it.appendChild(el('small', null, 'Tax note: ' + r.taxNote));
        if (r.reimbBy) { var ra = reimbOf(r, taxYear); it.appendChild(el('small', null, 'Reimbursed by ' + r.reimbBy + ': ' + (ra === null ? 'amount for ' + taxYear + ' to fill in' : money(ra) + ' in ' + taxYear) + (r.reimbNote ? ' (' + r.reimbNote + ')' : ''))); }
        var fls = el('div', 'flags');
        if (r.status !== 'active') fls.appendChild(el('span', 'pill p-' + r.status, STATUS[r.status]));
        flagsOf(r, taxYear).forEach(function (f) { fls.appendChild(el('span', 'pill p-flag', f)); });
        var nrc = rcFor('expense', r.id).length; if (nrc) fls.appendChild(el('span', 'pill p-rc', nrc === 1 ? 'Receipt attached' : nrc + ' receipts attached'));
        if (isBig(r)) fls.appendChild(el('span', 'pill p-info', BIG_NOTE));
        if (fls.childNodes.length) it.appendChild(fls);
        tr.appendChild(it);
        var en = el('td'); en.setAttribute('data-l', 'Company'); var es = el('span', 'ent'); var d = el('span', 'wdot'); d.style.setProperty('--tc', 'var(--e-' + r.entity + ')'); es.appendChild(d); es.appendChild(document.createTextNode(ENT_NAME[r.entity] || r.entity)); en.appendChild(es); tr.appendChild(en);
        var kd = el('td', null, KIND[r.kind] || ''); kd.setAttribute('data-l', 'Billed'); tr.appendChild(kd);
        var am = el('td', 'num amt'); if (typeof r.amount === 'number') am.appendChild(el('span', 'money', money(r.amount))); else am.appendChild(el('span', 'blank', 'fill in')); tr.appendChild(am);
        var dt = el('td'); dt.setAttribute('data-l', 'Paid / renews'); var parts = [];
        if (r.date) parts.push((r.kind === 'once' ? 'Paid ' : 'Since ') + fmtDate(r.date));
        if (r.next) parts.push('Renews ' + fmtDate(r.next));
        dt.textContent = parts.join(' · '); tr.appendChild(dt);
        var pb = el('td', null, r.paidBy || ''); pb.setAttribute('data-l', 'Paid by'); tr.appendChild(pb);
        var rb = el('td'); rb.setAttribute('data-l', mineMode ? 'Receipt' : 'Owed back');
        if (mineMode) { var rs = rcState(r); if (rs === 'attached') rb.appendChild(el('span', 'pill p-rc', 'Attached')); else if (rs === 'noted') { rb.appendChild(el('span', 'pill p-info', 'Noted, not attached')); rb.appendChild(el('small', 'muted', ' ' + r.receipt)); } else rb.appendChild(el('span', 'pill p-flag', dedOf(r, taxYear).ded > 0 ? 'Missing' : 'None yet ($0)')); }
        else if (r.reimb === 'owed' || r.reimb === 'repaid') rb.appendChild(el('span', 'pill p-' + r.reimb, REIMB_PILL[r.reimb])); else rb.textContent = '—';
        tr.appendChild(rb);
        var cg = el('td', r.category ? null : 'muted', CAT_NAME[r.category || ''] || r.category); cg.setAttribute('data-l', 'Category'); tr.appendChild(cg);
        var dd = dedOf(r, taxYear), dc = el('td', 'num ded');
        dc.appendChild(el('span', 'money', money(dd.ded)));
        var how = []; if (dd.n != null && r.kind !== 'once') how.push(dd.n + (dd.n === 1 ? ' charge' : ' charges')); if (pctOf(r) !== 100) how.push(pctOf(r) + '% business'); if (dd.reimb) how.push('less ' + money(dd.reimb) + ' reimbursed');
        if (how.length) dc.appendChild(el('small', 'muted', ' ' + how.join(', ')));
        tr.appendChild(dc);
        var openIt = function () { openForm(r); };
        tr.addEventListener('click', openIt); tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') openIt(); });
        tb2.appendChild(tr);
      });
    }
    function drawMineSum(on) {
      var box = $('mineSum'); box.textContent = ''; box.hidden = !on; if (!on) return;
      var Y = taxYear, m = C.mine(Y, filt.ent), all = m.all, miss = m.miss, mt = m.trips;
      var h = el('div', 'big1'); h.appendChild(document.createTextNode('Your deductions for ' + Y + (filt.ent !== 'all' ? ', ' + (ENT_NAME[filt.ent] || filt.ent) : '') + ': ')); var tv = el('span', 'money', money(m.tot)); tv.id = 'wo-mineTot'; h.appendChild(tv); box.appendChild(h);
      box.appendChild(el('div', null, all.length + (all.length === 1 ? ' expense' : ' expenses') + ' · ' + (miss.length ? miss.length + ' with no receipt (' + money(m.missAmt) + ' of the total): listed first' : 'every one with a receipt attached or noted') + (m.noAmt ? ' · ' + m.noAmt + ' at $0 so far (enter the amount once charged)' : '') + '.'));
      box.appendChild(el('p', 'wnote', 'Mileage is on top of this: ' + money(m.mded) + ' from ' + mt.length + (mt.length === 1 ? ' trip' : ' trips') + ' on the Mileage log tab. Left out here: items another company paid, 0% business ones, ones a company owes or paid you back, and planned ones. "Deductible" is paid in ' + Y + ' × business %, less any reimbursement.'));
    }

    /* ---- mileage ---- */
    function drawMileage() {
      var list = tripsIn(taxYear).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
      var tm = 0, td = 0, noRate = 0, byWork = {};
      list.forEach(function (t) { var m = tripMiles(t), d = tripDed(t); tm += m; if (d == null) noRate++; else td += d; byWork[t.work] = (byWork[t.work] || 0) + m; });
      var tb2 = $('mTotals'); tb2.textContent = '';
      var card = function (label, fig, lines) { var c = el('div', 'tot big'); c.appendChild(el('b', null, label)); c.appendChild(el('div', 'fig', fig)); (lines || []).forEach(function (l) { c.appendChild(el('div', 'line', l)); }); tb2.appendChild(c); };
      card('Miles in ' + taxYear, miles1(tm), [list.length + (list.length === 1 ? ' trip' : ' trips')]);
      card('Mileage deduction ' + taxYear, money(td), noRate ? [noRate + ' trip' + (noRate === 1 ? '' : 's') + ' with no IRS rate on file for that date'] : []);
      var wc = el('div', 'tot'); wc.style.setProperty('--tc', 'var(--rule2)'); wc.appendChild(el('b', null, 'Miles by work'));
      WORK.forEach(function (w) { var l = el('div', 'line'); l.appendChild(el('span', null, w[1])); l.appendChild(el('span', 'money', miles1(byWork[w[0]] || 0))); wc.appendChild(l); });
      tb2.appendChild(wc);
      var mb = $('mMonths'); mb.textContent = '';
      for (var m = 1; m <= 12; m++) {
        var mine = list.filter(function (t) { return +t.date.slice(5, 7) === m; });
        if (!mine.length) continue;
        var mm = mine.reduce(function (a, t) { return a + tripMiles(t); }, 0), md = mine.reduce(function (a, t) { return a + (tripDed(t) || 0); }, 0), c = rateFor(taxYear + '-' + pad(m) + '-15');
        var tr = el('tr'); tr.appendChild(el('td', null, MONTHS[m - 1]));
        [String(mine.length), miles1(mm), c == null ? 'not set' : c + '¢', money(md)].forEach(function (v) { var x = el('td', 'num'); x.appendChild(el('span', 'money', v)); tr.appendChild(x); });
        mb.appendChild(tr);
      }
      if (!mb.childNodes.length) { var e0 = el('tr'); var c0 = el('td', 'muted', 'No trips logged for ' + taxYear + '.'); c0.colSpan = 5; e0.appendChild(c0); mb.appendChild(e0); }
      else { var st2 = el('tr', 'wsum'); st2.appendChild(el('td', null, 'Year')); [String(list.length), miles1(tm), '', money(td)].forEach(function (v) { var x = el('td', 'num'); x.appendChild(el('span', 'money', v)); st2.appendChild(x); }); mb.appendChild(st2); }
      var rb = $('mRows'); rb.textContent = '';
      if (!list.length) { var e1 = el('tr'); var c1 = el('td', 'muted', 'Nothing logged yet. Use the form above after each work drive.'); c1.colSpan = 5; e1.appendChild(c1); rb.appendChild(e1); }
      list.forEach(function (t) {
        var tr = el('tr', 'row'); tr.tabIndex = 0; tr.setAttribute('data-id', t.id);
        tr.appendChild(el('td', null, fmtDate(t.date)));
        tr.appendChild(el('td', null, t.where || ''));
        var w = el('td'); var es = el('span', 'ent'); var d = el('span', 'wdot'); d.style.setProperty('--tc', 'var(--e-' + t.work + ')'); es.appendChild(d); es.appendChild(document.createTextNode(WORK_NAME[t.work] || t.work || '')); w.appendChild(es); tr.appendChild(w);
        var mi = el('td', 'num'); mi.appendChild(el('span', 'money', miles1(tripMiles(t)))); if (t.roundTrip) mi.appendChild(el('small', 'muted', ' round trip')); tr.appendChild(mi);
        var trc = rcFor('trip', t.id).length; if (trc) tr.cells[1].appendChild(el('small', 'muted', ' · ' + (trc === 1 ? '1 receipt' : trc + ' receipts')));
        var dd = tripDed(t), dc = el('td', 'num'); dc.appendChild(el('span', dd == null ? 'blank' : 'money', dd == null ? 'no rate' : money(dd))); tr.appendChild(dc);
        var openIt = function () { loadTrip(t); };
        tr.addEventListener('click', openIt); tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') openIt(); });
        rb.appendChild(tr);
      });
    }
    var inForm = function (id) { return document.activeElement && document.activeElement.closest && document.activeElement.closest('#wo-' + id); };
    function drawTruck() {
      var yd = yearDoc(taxYear); Array.prototype.forEach.call(W.querySelectorAll('.tY'), function (n) { n.textContent = taxYear; });
      if (inForm('tForm')) return;
      $('tAmt').value = typeof yd.truckReimb === 'number' ? yd.truckReimb : ''; $('tBy').value = yd.truckBy || ''; $('tNote').value = yd.truckNote || '';
    }
    /* 30 Nov (Matthew): a photo of the Tesla's odometer beside each reading, through the receipt store (link type 'odo').
       A box is rebuilt only when its year changes, so an open camera or file picker is never thrown away by a redraw. */
    function odoPics() {
      [['start', 'oPicStart'], ['end', 'oPicEnd']].forEach(function (w) {
        var slot = $(w[1]), lid = w[0] + '-' + taxYear, box = slot.firstChild;
        if (box && box.getAttribute('data-lid') === lid) { fillBox(box); return; }
        slot.textContent = ''; box = el('div', 'rbox obox'); box.setAttribute('data-lt', 'odo'); box.setAttribute('data-lid', lid);
        box.appendChild(el('div', 'rlist'));
        box.appendChild(uplButtons({ type: 'odo', id: lid }, ['Take a photo', 'Choose a file']));
        slot.appendChild(box); fillBox(box);
      });
    }
    function drawOdo() {
      odoPics();
      var yd = yearDoc(taxYear);
      if (!inForm('oForm')) { $('oStart').value = typeof yd.odoStart === 'number' ? yd.odoStart : ''; $('oEnd').value = typeof yd.odoEnd === 'number' ? yd.odoEnd : ''; }
      var a = typeof yd.odoStart === 'number' ? yd.odoStart : null, b = typeof yd.odoEnd === 'number' ? yd.odoEnd : null, p = $('oPct'); p.textContent = '';
      var biz = tripsIn(taxYear).reduce(function (s, t) { return s + tripMiles(t); }, 0);
      if (a === null || b === null) { p.textContent = a === null ? 'Business miles logged in ' + taxYear + ': ' + miles1(biz) + '. Enter both readings to see them as a share of all the miles driven.' : 'Business miles logged in ' + taxYear + ': ' + miles1(biz) + '. Add the reading on 31 Dec to see them as a share of all the miles driven.'; return; }
      if (b <= a) { p.textContent = 'The end reading has to be higher than the start reading.'; return; }
      var tot = b - a; p.appendChild(document.createTextNode('Business miles: ' + miles1(biz) + ' of ' + miles1(tot) + ' driven in ' + taxYear + ' = ')); p.appendChild(el('b', null, (Math.round(biz / tot * 1000) / 10) + '%'));
      if (biz > tot) p.appendChild(document.createTextNode('. That is more than the car drove: check the readings and the log.'));
    }
    function resetTrip() { mEditing = null; $('mForm').reset(); $('mDate').value = today(); $('mWork').value = 'traverse'; $('mSave').textContent = 'Add trip'; $('mCancel').hidden = true; $('mDelSlot').textContent = ''; $('mRcSlot').textContent = ''; }
    function loadTrip(t) {
      mEditing = t; $('mDate').value = t.date || ''; $('mWhere').value = t.where || ''; $('mMiles').value = t.miles != null ? t.miles : ''; $('mWork').value = t.work || 'traverse'; $('mRT').checked = !!t.roundTrip;
      $('mSave').textContent = 'Save trip'; $('mCancel').hidden = false;
      var slot = $('mDelSlot'); slot.textContent = '';
      var del = mk('button', 'mDel', 'wbtn danger', 'Delete trip'); del.type = 'button';
      del.addEventListener('click', function () {
        del.hidden = true; var c = el('span', 'confirm'); c.appendChild(document.createTextNode('Delete this trip?'));
        var yes = mk('button', 'mDelYes', 'wbtn danger', 'Yes, delete'); yes.type = 'button'; var no = el('button', 'wbtn', 'Keep it'); no.type = 'button';
        no.addEventListener('click', function () { c.remove(); del.hidden = false; });
        yes.addEventListener('click', function () { yes.disabled = true; delDoc('mileage', t.id).then(function () { resetTrip(); status(''); }, function () { yes.disabled = false; }); });
        c.appendChild(yes); c.appendChild(no); slot.appendChild(c);
      });
      slot.appendChild(del);
      var rs = $('mRcSlot'); rs.textContent = ''; rs.appendChild(rcBox('trip', function () { return t.id; }, 'The log itself is the record for miles. Attach parking, toll or other trip receipts here.'));
      $('mForm').scrollIntoView({ block: 'start' }); $('mWhere').focus({ preventScroll: true });
    }

    /* ---- year-end summary ---- */
    function drawSummary() {
      var Y = taxYear, ctt = catTotals(Y), isCur = C.untilFor(Y) < Y + '-12-31';
      $('sProjTh').hidden = !isCur;
      var mt = tripsIn(Y), mMiles = mt.reduce(function (a, t) { return a + tripMiles(t); }, 0), mDed = mt.reduce(function (a, t) { return a + (tripDed(t) || 0); }, 0);
      var tb2 = $('sCats'); tb2.textContent = ''; var sumNow = 0, sumProj = 0, items = 0;
      CAT.concat([['', 'Not set']]).forEach(function (c) {
        var v = ctt[c[0]]; if (!v) return;
        var tr = el('tr'); var name = el('td', null, c[1]);
        if (c[0] === 'vehicle') name.appendChild(el('small', 'muted', ' (listed, not added: the mileage log is used instead)'));
        if (c[0] === '') name.appendChild(el('small', 'muted', ' (give these a category)'));
        tr.appendChild(name);
        var cells = [String(v.n), money(v.now)]; if (isCur) cells.push(money(v.proj));
        cells.forEach(function (x) { var d = el('td', 'num'); d.appendChild(el('span', 'money', x)); tr.appendChild(d); });
        tb2.appendChild(tr);
        if (c[0] !== 'vehicle') { sumNow += v.now; sumProj += v.proj; items += v.n; }
      });
      var mr = el('tr'); mr.appendChild(el('td', null, 'Business mileage: ' + mt.length + ' trips, ' + miles1(mMiles) + ' mi at the IRS rate'));
      var mc = [String(mt.length), money(mDed)]; if (isCur) mc.push(money(mDed));
      mc.forEach(function (x) { var d = el('td', 'num'); d.appendChild(el('span', 'money', x)); mr.appendChild(d); }); tb2.appendChild(mr);
      var sr = el('tr', 'wsum'); sr.appendChild(el('td', null, 'Total for ' + Y));
      var sc = [String(items), money(sumNow + mDed)]; if (isCur) sc.push(money(sumProj + mDed));
      sc.forEach(function (x) { var d = el('td', 'num'); d.appendChild(el('span', 'money', x)); sr.appendChild(d); }); tb2.appendChild(sr);
      var tt = $('sTotals'); tt.textContent = '';
      var card = function (label, fig, sub) { var c = el('div', 'tot big'); c.appendChild(el('b', null, label)); c.appendChild(el('div', 'fig', fig)); if (sub) c.appendChild(el('div', 'line', sub)); tt.appendChild(c); };
      card('Expenses, ' + Y, money(sumNow), isCur ? money(sumProj) + ' with bills due by 31 Dec' : 'paid in ' + Y);
      card('Mileage, ' + Y, money(mDed), miles1(mMiles) + ' miles');
      card('Total on file, ' + Y, money(sumNow + mDed), isCur ? 'so far this year' : '');
      var rbb = $('sReimb'); rbb.textContent = '';
      reimbList(Y).forEach(function (x) { var tr = el('tr'); var w0 = el('td', 'item', x.what); if (x.note) w0.appendChild(el('small', null, x.note)); tr.appendChild(w0); tr.appendChild(el('td', null, x.by)); var c = el('td', 'num'); c.appendChild(el('span', x.amt === null ? 'blank' : 'money', x.amt === null ? 'to fill in' : money(x.amt))); tr.appendChild(c); rbb.appendChild(tr); });
      var tr0 = yearDoc(Y).truckReimb;
      if (typeof tr0 === 'number' && mDed > 0) { var nr0 = el('tr'); nr0.appendChild(el('td', 'muted', 'If the preparer nets the truck reimbursement against mileage, mileage beyond it')); var nc = [String(''), money(Math.max(0, mDed - tr0))]; if (isCur) nc.push(money(Math.max(0, mDed - tr0))); nc.forEach(function (x) { var d = el('td', 'num'); d.appendChild(el('span', 'money', x)); nr0.appendChild(d); }); tb2.insertBefore(nr0, sr); }
      var box = $('sChecks'); box.textContent = '';
      var checks = [];
      D.rows.forEach(function (r) { var f = flagsOf(r, Y); if (isBig(r) && dedOf(r, Y).ded > 0) f.push(BIG_NOTE); if (f.length) checks.push([r.item, f.join(' · ')]); });
      var nr = mt.filter(function (t) { return tripDed(t) == null; }).length; if (nr) checks.push(['Mileage log', nr + ' trips have no IRS rate on file for their dates']);
      if (mt.length && (typeof yearDoc(Y).odoStart !== 'number' || typeof yearDoc(Y).odoEnd !== 'number')) checks.push(['Mileage log', 'enter the odometer at the start and end of ' + Y + ' (Proof for mileage, on the Mileage log tab)']);
      if (typeof yearDoc(Y).truckReimb !== 'number') checks.push(['Truck reimbursement', 'enter what Surge paid in ' + Y + ' on the Mileage log tab']);
      if (!checks.length) { box.appendChild(el('p', 'muted', 'Nothing flagged for ' + Y + '.')); return; }
      var ul = el('ul', 'checklist'); checks.forEach(function (c) { var li = el('li'); li.appendChild(el('b', null, c[0] + ': ')); li.appendChild(document.createTextNode(c[1])); ul.appendChild(li); }); box.appendChild(ul);
    }

    /* ---- tax projection ---- */
    var incDraft = null, incDirty = false, incYear = null;
    function bizDay(y, m, d) {   /* the next business day for a due date: weekends, New Year's Day and Martin Luther King Jr. Day (3rd Monday of January) */
      var dt = new Date(y, m - 1, d, 12);
      var hol = function (x) { if (x.getMonth() !== 0) return false; if (x.getDate() === 1) return true; return x.getDay() === 1 && x.getDate() >= 15 && x.getDate() <= 21; };
      while (dt.getDay() === 0 || dt.getDay() === 6 || hol(dt)) dt.setDate(dt.getDate() + 1);
      return dt;
    }
    var dLong = function (dt) { return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); };
    function drawTax() {
      var Y = taxYear;
      if (incYear !== Y || (!incDirty && !inForm('xForm'))) { incDraft = C.incOf(Y); incYear = Y; incDirty = false; drawTaxForm(); }
      drawTaxResults();
    }
    function drawTaxResults() {
      var Y = taxYear, T = C.figs(Y), inc = incDraft, I = C.inputsFor(inc, Y), c = C.project(I, T);
      var ym = $('xYearMsg'); ym.hidden = !!TAX[String(Y)]; ym.textContent = TAX[String(Y)] ? '' : 'Tax figures for ' + Y + ' are not on file. This uses the 2026 figures, so treat it as rough.';
      var top = $('xTop'); top.textContent = '';
      var card = function (label, v, sub, kind, id) { var k = el('div', 'tot big' + (kind ? ' ' + kind : '')); k.style.setProperty('--tc', kind === 'owe' ? 'var(--warn)' : kind === 'ref' ? 'var(--okc)' : 'var(--c)'); k.appendChild(el('b', null, label)); var f0 = el('div', 'fig', v); if (id) f0.id = 'wo-' + id; k.appendChild(f0); if (sub) k.appendChild(el('div', 'line', sub)); top.appendChild(k); };
      var od = function (x) { return x > 0 ? ['Owe ' + money(x), 'owe'] : x < 0 ? ['Refund ' + money(-x), 'ref'] : ['Even', '']; };
      var f = od(c.fedDue), s = od(c.coDue);
      card('Federal, ' + Y, f[0], 'tax ' + money(c.fedTotal) + ' less ' + money(c.fedPaid) + ' paid in', f[1], 'xFed');
      card('Colorado, ' + Y, s[0], 'tax ' + money(c.coTax) + ' less ' + money(c.coPaid) + ' paid in', s[1], 'xCo');
      card('All tax for ' + Y, money(c.fedTotal + c.coTax), 'income tax ' + money(c.fit) + ', SE tax ' + money(c.se) + ', Colorado ' + money(c.coTax));
      var owe = Math.max(0, c.fedDue) + Math.max(0, c.coDue);
      card(I.left > 0 ? 'Set aside each paycheck' : 'Set aside now', I.left > 0 ? money(owe / I.left) : money(owe), I.left > 0 ? I.left + ' paychecks left in ' + Y : 'no paychecks left on file');
      /* marginal rate on the next $100 of 1099 pay */
      var I2 = Object.assign({}, I, { gross: I.gross + 100 }), c2 = C.project(I2, T), mr = Math.round((c2.fedTotal + c2.coTax - c.fedTotal - c.coTax));
      var sb = $('xSet'); sb.textContent = '';
      var p1x = el('p', 'big1'); p1x.style.margin = '0';
      if (owe > 0) {
        p1x.appendChild(document.createTextNode('Have ')); p1x.appendChild(el('span', 'money', money(owe))); p1x.appendChild(document.createTextNode(' put aside by the time you file (15 Apr ' + (Y + 1) + ')'));
        if (I.left > 0) { p1x.appendChild(document.createTextNode(': about ')); p1x.appendChild(el('span', 'money', money(owe / I.left))); p1x.appendChild(document.createTextNode(' from each of your ' + I.left + ' paychecks left this year.')); }
        else p1x.appendChild(document.createTextNode('.'));
      } else p1x.textContent = 'On these numbers your withholding covers ' + Y + ': nothing extra to set aside.';
      sb.appendChild(p1x);
      var ul = el('ul', 'checklist');
      var li = function (t) { ul.appendChild(el('li', null, t)); };
      if (owe > 0 && I.rem > 0) li('That is about ' + Math.round(owe / I.rem * 100) + '% of the ' + money(I.rem) + ' you still expect in ' + Y + ', because most of the tax is on pay you have already had.');
      li('From here on, every extra $100 of 1099 pay adds about $' + mr + ' of tax (federal income tax, self-employment tax and Colorado), so put aside about ' + mr + '% of each 1099 payment.');
      var mult = num(inc.priorAgi) > SAFE_AGI ? 1.1 : 1, hasPF = typeof inc.priorFed === 'number', hasPC = typeof inc.priorCo === 'number';
      var q4 = dLong(bizDay(Y + 1, 1, 15));
      if (c.fedDue < EST_MIN) li('Federal: under $1,000 owed after withholding, so no underpayment penalty (IRS Topic 306).');
      else if (hasPF && inc.priorFed === 0) li('Federal: your ' + (Y - 1) + ' tax was zero, so no ' + Y + ' estimated tax was required and no penalty applies (Pub 505), as long as you were a US citizen or resident all of ' + (Y - 1) + '.');
      else if (hasPF) {
        var req = Math.min(.9 * c.fedTotal, mult * inc.priorFed);
        if (c.fedPaid >= req) li('Federal: what was withheld (' + money(c.fedPaid) + ') covers the safe harbor (' + money(req) + '), so no penalty: pay the ' + money(c.fedDue) + ' balance when you file.');
        else li('Federal: to reach the safe harbor (' + money(req) + ': the smaller of 90% of ' + Y + ' tax or ' + (mult > 1 ? '110' : '100') + '% of ' + (Y - 1) + ' tax), pay about ' + money(req - c.fedPaid) + ' as a fourth-quarter estimate by ' + q4 + '. A small penalty can still apply to earlier quarters; Form 2210\'s annualized method can lower it when most 1099 pay came late in the year.');
      } else li('Federal: owing $1,000 or more can bring an underpayment penalty. Enter your ' + (Y - 1) + ' total tax (Form 1040, line 24) in the form to check the safe harbor. Paying the expected balance as a fourth-quarter estimate by ' + q4 + ' limits any penalty.');
      if (c.coDue <= EST_MIN) li('Colorado: ' + (c.coDue > 0 ? money(c.coDue) : 'nothing') + ' owed after withholding, not more than $1,000, so no Colorado estimated payment is needed (DR 0104EP).');
      else if (hasPC) { var rq = Math.min(.7 * c.coTax, (num(inc.priorAgi) > SAFE_AGI ? 1.1 : 1) * inc.priorCo); li(c.coPaid >= rq ? 'Colorado: withholding covers the required payment (' + money(rq) + '), so no penalty.' : 'Colorado: pay about ' + money(rq - c.coPaid) + ' by ' + q4 + ' (Form DR 0104EP or Revenue Online) to reach the required payment of ' + money(rq) + '.'); }
      else li('Colorado: more than $1,000 owed after withholding. Enter your ' + (Y - 1) + ' Colorado net tax in the form, or pay the balance by ' + q4 + ' with Form DR 0104EP or Revenue Online.');
      sb.appendChild(ul);
      sb.appendChild(el('p', 'wnote', 'Keep the set-aside money in a separate savings account so it is there in April.'));
      var tb2 = $('xCalc'); tb2.textContent = '';
      var hd = function (t) { var tr = el('tr', 'whd'); var td = el('td', null, t); td.colSpan = 2; tr.appendChild(td); tb2.appendChild(tr); };
      var ln = function (label, amt, rule, cls) { var tr = el('tr', cls || ''); var a = el('td', null, label); if (rule) a.appendChild(el('small', null, rule)); tr.appendChild(a); var b = el('td', 'num'); b.appendChild(el('span', 'money', amt)); tr.appendChild(b); tb2.appendChild(tr); };
      hd('Income');
      ln('W-2 wages', money(I.wages), 'From your last Surge W-2 pay stub (gross year to date). Your W-2 box 1 can be lower if anything was taken out before tax.');
      ln('1099 pay expected for ' + Y, money(I.gross), money(I.paid) + ' paid so far plus what you expect by 31 Dec (form below). 1099 pay has no tax taken out.');
      if (I.other) ln('Other income', money(I.other), inc.otherNote || 'From the form below.');
      hd('Business (Schedule C)');
      ln('Business expenses', '−' + money(I.exp), 'The deductible total in this tracker for ' + Y + ', including bills due by 31 Dec (Year-end summary tab). Vehicle costs are left out: mileage is used instead.');
      ln('Mileage', '−' + money(I.mile), I.trips + (I.trips === 1 ? ' trip' : ' trips') + ' in the Mileage log at the IRS rate. Not reduced by the truck reimbursement: a preparer decides that.');
      ln('Net profit', money(c.np), '1099 pay less expenses and mileage. Every 1099 job and Traverse go on Schedule C; a loss in one offsets profit in another.', 'res');
      hd('Self-employment tax (Schedule SE)');
      ln('Net earnings from self-employment', money(c.nese), '92.35% of net profit (IRS Topic 554).');
      ln('Social Security part, 12.4%', money(c.seSS), 'On net earnings up to the 2026 wage base of $184,500 less your W-2 wages (' + money(c.ssRoom) + ' room left) (SSA; Topic 554).');
      ln('Medicare part, 2.9%', money(c.seMed), 'On all net earnings (Topic 554).' + (I.wages + c.nese > 200000 ? ' The extra 0.9% Medicare tax applies above $200,000 single: not counted here.' : ' The extra 0.9% Medicare tax starts at $200,000 single: not reached.'));
      ln('Self-employment tax', money(c.se), c.seOn ? 'Owed because net earnings are $400 or more (Topic 554).' : 'None: net earnings are under $400 (Topic 554).', 'res');
      hd('Federal income tax');
      ln('Half of SE tax, deducted', '−' + money(c.half), 'Half of self-employment tax comes off income (Topic 554; Schedule 1).');
      ln('Adjusted gross income (AGI)', money(c.agi), 'Wages + net profit + other income − half of SE tax.');
      ln('Standard deduction, single', '−' + money(T.std), '2026 amount (Rev. Proc. 2025-32, s.3.14). Itemizing only helps if your itemized total is higher.');
      ln('Taxable income before QBI', money(c.tbq), 'AGI less the standard deduction, not below zero.');
      ln('Qualified business income (QBI) deduction', '−' + money(c.qbiDed), 'QBI is net profit less half of SE tax: ' + money(c.qbi) + '. 20% of it is ' + money(rnd(.2 * c.qbi)) + (c.qbi >= T.qbiMinQ ? ' (with the new $400 minimum for $1,000 or more of QBI)' : '') + ', limited to 20% of taxable income before QBI (' + money(c.qbiCap) + ') (IRC 199A; Rev. Proc. 2025-32 s.2.12). Under the $201,750 threshold, so no wage or service-business limits (s.3.26).');
      ln('Taxable income', money(c.ti), 'Taxable income before QBI less the QBI deduction.', 'res');
      ln('Federal income tax', money(c.fit), (c.parts.length ? c.parts.join('; ') + '. ' : '') + '2026 single brackets: 10% to $12,400, 12% to $50,400, 22% to $105,700, 24% to $201,775, 32% to $256,225, 35% to $640,600, 37% above (Rev. Proc. 2025-32, Table 3).');
      ln('Plus self-employment tax', money(c.se), '');
      ln('Total federal tax', money(c.fedTotal), 'Before any credits (see "May qualify" below).', 'res');
      ln('Less federal tax withheld and estimates paid', '−' + money(c.fedPaid), 'W-2 federal withholding ' + money(num((inc.w2 || {}).fedWh)) + (num(inc.fedEst) ? ' + estimates ' + money(num(inc.fedEst)) : '') + '.');
      ln(c.fedDue > 0 ? 'Federal: you would owe' : 'Federal: refund', money(Math.abs(c.fedDue) + 0), '', 'res');
      hd('Colorado');
      ln('Colorado taxable income', money(c.coTi), 'Colorado starts from federal taxable income, then adds and subtracts state items. None apply at these amounts: the QBI add-back starts above $500,000 AGI and the standard-deduction limit above $300,000 (Colorado Income Tax Guide).');
      ln('Colorado tax, 4.4% flat', money(c.coTax), '2026 rate on Form DR 0104EP. It could still be cut for 2026 under Colorado\'s TABOR rule (C.R.S. 39-22-627); none announced.');
      ln('Less Colorado tax withheld and estimates paid', '−' + money(c.coPaid), 'W-2 Colorado withholding ' + money(num((inc.w2 || {}).coWh)) + (num(inc.coEst) ? ' + estimates ' + money(num(inc.coEst)) : '') + '. Colorado FAMLI (PFML) is not income tax.');
      ln(c.coDue > 0 ? 'Colorado: you would owe' : 'Colorado: refund', money(Math.abs(c.coDue) + 0), 'Any TABOR sales-tax refund on the Colorado return is not counted.', 'res');
      var cr = $('xCred'); cr.textContent = '';
      var E = T.eitc;
      var pA = el('p'); pA.style.marginTop = '0'; pA.appendChild(el('b', null, 'Earned income credit, no qualifying child (2026). '));
      pA.appendChild(document.createTextNode('Up to $' + E.max + '. It grows with earned income up to $' + E.ei.toLocaleString('en-US') + ', then shrinks once AGI (or earned income, if higher) passes $' + E.ph.toLocaleString('en-US') + ' and is gone at $' + E.end.toLocaleString('en-US') + ' (Rev. Proc. 2025-32 s.3.06). On these numbers, earned income ' + money(c.earned) + ' and AGI ' + money(c.agi) + ': ' + (c.eitc > 0 ? 'about ' + money(c.eitc) + ' federal, and Colorado adds 25% of it, about ' + money(c.coEitc) + '.' : 'nothing, because income is past $' + E.end.toLocaleString('en-US') + '. If the year ends lower, check again.')));
      cr.appendChild(pA);
      cr.appendChild(el('p', null, 'To claim it you generally must be 25 to 64 at the end of the year, not be claimed as someone else\'s dependent, have a valid Social Security number, live in the US more than half the year, and have investment income of $' + E.inv.toLocaleString('en-US') + ' or less (IRC 32(c), (i); Rev. Proc. 2025-32). Both credits are refundable.'));
      var pO = el('p'); pO.style.marginBottom = '0'; pO.appendChild(el('b', null, 'Overtime. ')); pO.appendChild(document.createTextNode('If any of your 2026 W-2 pay was overtime, the new federal overtime deduction (Schedule 1-A) may lower federal tax; Colorado adds it back from 2026 (Colorado Income Tax Guide). Ask whoever files.')); cr.appendChild(pO);
      var N = inc.next || {}, nY = Y + 1, nExp = typeof N.exp === 'number' ? N.exp : rnd(I.exp + I.mile);
      var In = { wages: 0, ssWages: 0, other: 0, gross: num(N.income), exp: nExp, mile: 0, fedPaid: num(N.fedWh), coPaid: num(N.coWh) }, cn = C.project(In, T);
      var qb = $('xQ'); qb.textContent = '';
      var multN = c.agi > SAFE_AGI ? 1.1 : 1;
      var fReq = Math.min(.9 * cn.fedTotal, multN * c.fedTotal), fNeed = cn.fedTotal - num(N.fedWh) >= EST_MIN;
      var cReq = Math.min(.7 * cn.coTax, multN * c.coTax), cNeed = cn.coTax - num(N.coWh) > EST_MIN;
      var fQ = fNeed ? Math.max(0, fReq - num(N.fedWh)) / 4 : 0, fFull = Math.max(0, cn.fedTotal - num(N.fedWh)) / 4;
      var cQ = cNeed ? Math.max(0, cReq - num(N.coWh)) / 4 : 0, cFull = Math.max(0, cn.coTax - num(N.coWh)) / 4;
      var q0 = el('p', 'big1'); q0.style.margin = '0';
      q0.textContent = nY + ': pay about ' + money(fQ) + ' federal and ' + money(cQ) + ' Colorado each quarter (the minimum to avoid a penalty), or ' + money(fFull) + ' and ' + money(cFull) + ' to owe about nothing at filing.';
      qb.appendChild(q0);
      var qg = el('div', 'qgrid');
      [[4, 15, 1], [6, 15, 2], [9, 15, 3], [1, 15, 4]].forEach(function (d) {
        var dt = bizDay(d[2] === 4 ? nY + 1 : nY, d[0], d[1]), k = el('div', 'wq');
        k.appendChild(el('b', null, 'Q' + d[2] + ': ' + dLong(dt)));
        if (dt.getDate() !== d[1]) k.appendChild(el('small', 'muted', d[1] + ' ' + MONTHS[d[0] - 1].slice(0, 3) + ' is a weekend or holiday'));
        var a = el('div'); a.appendChild(el('span', 'money', money(fQ))); a.appendChild(document.createTextNode(' federal')); k.appendChild(a);
        var b = el('div'); b.appendChild(el('span', 'money', money(cQ))); b.appendChild(document.createTextNode(' Colorado')); k.appendChild(b);
        qg.appendChild(k);
      });
      qb.appendChild(qg);
      var qu = el('ul', 'checklist');
      var qli = function (t) { qu.appendChild(el('li', null, t)); };
      qli('Based on ' + money(In.gross) + ' of 1099 pay and ' + money(nExp) + ' of expenses and mileage in ' + nY + ' (change them in the form), using the 2026 figures because ' + nY + '\'s are not out yet. Projected ' + nY + ' tax: ' + money(cn.fedTotal) + ' federal (' + money(cn.se) + ' of it SE tax), ' + money(cn.coTax) + ' Colorado.');
      qli('Federal minimum: the smaller of 90% of ' + nY + ' tax (' + money(.9 * cn.fedTotal) + ') or ' + (multN > 1 ? '110' : '100') + '% of ' + Y + ' tax (' + money(multN * c.fedTotal) + (c.agi > SAFE_AGI ? ', 110% because ' + Y + ' AGI is over $150,000' : '') + '), less withholding, split in four (Pub 505). ' + (fNeed ? '' : 'Expected to owe under $1,000, so not required.') + ' Once your ' + Y + ' return is filed, use its real total tax (line 24) in place of this projection.');
      qli('Colorado minimum: the smaller of 70% of ' + nY + ' Colorado tax (' + money(.7 * cn.coTax) + ') or ' + (multN > 1 ? '110' : '100') + '% of ' + Y + ' Colorado tax (' + money(multN * c.coTax) + '), split in four (DR 0104EP). ' + (cNeed ? '' : 'Expected to owe $1,000 or less, so not required.'));
      qli('Paying only the minimum avoids the penalty, but the rest of the tax is still due in April ' + (nY + 1) + '. Pay federal at irs.gov/payments and Colorado through Revenue Online (Colorado.gov/RevenueOnline).');
      qb.appendChild(qu);
    }
    function field(label, node, wide) { var l = el('label', wide ? 'wide' : null); l.appendChild(document.createTextNode(label)); l.appendChild(node); return l; }
    function selectOf(id, map, val) { var s = el('select'); s.id = 'wo-' + id; Object.keys(map).forEach(function (k) { var o = el('option', null, map[k]); o.value = k; if (k === val) o.selected = true; s.appendChild(o); }); return s; }
    function inputOf(id, type, val, ph) { var i = el('input'); i.id = 'wo-' + id; i.type = type; if (val != null) i.value = val; if (ph) i.placeholder = ph; return i; }
    function numOrNull(id) { var a = $(id).value.trim(); if (a === '') return null; var n = Number(a); return isFinite(n) && n >= 0 ? n : NaN; }
    function drawTaxForm() {
      var fm = $('xForm'), inc = incDraft, Y = taxYear; fm.textContent = '';
      var nIn = function (id, label, v, ph, step) { var i = inputOf(id, 'number', typeof v === 'number' ? v : '', ph || ''); i.min = '0'; i.step = step || '0.01'; i.inputMode = 'decimal'; return field(label, i); };
      var w = inc.w2 || {};
      fm.appendChild(el('h2', null, 'W-2 job'));
      var g = el('div', 'grid');
      g.appendChild(field('Employer', inputOf('xEmp', 'text', w.employer, 'e.g. Surge (W-2)'), true));
      g.appendChild(nIn('xWages', 'Gross wages for ' + Y + ' ($)', w.wages));
      g.appendChild(nIn('xFedWh', 'Federal tax withheld ($)', w.fedWh));
      g.appendChild(nIn('xCoWh', 'Colorado tax withheld ($)', w.coWh));
      g.appendChild(nIn('xSS', 'Social Security withheld ($, not income tax)', w.ss));
      g.appendChild(nIn('xMed', 'Medicare withheld ($, not income tax)', w.med));
      g.appendChild(nIn('xPfml', 'Colorado FAMLI / PFML ($, not income tax)', w.pfml));
      fm.appendChild(g);
      fm.appendChild(el('h2', null, '1099 payers'));
      var pl = el('div');
      (inc.payers || []).forEach(function (p, i) {
        var row = el('div', 'payer');
        row.appendChild(field('Who pays', inputOf('xPn' + i, 'text', p.name, 'e.g. Peak Pickleball')));
        row.appendChild(nIn('xPp' + i, 'Paid so far ($)', p.paid));
        row.appendChild(nIn('xPe' + i, 'Total by 31 Dec ($)', p.expected));
        row.appendChild(nIn('xPl' + i, 'Paychecks left', p.left, '0', '1'));
        var rm = el('button', 'wbtn', 'Remove'); rm.type = 'button'; rm.addEventListener('click', function () { incDraft = readTaxForm(); incDraft.payers.splice(i, 1); incDirty = true; drawTaxForm(); drawTaxResults(); });
        row.appendChild(rm);
        var nl = field('Note', inputOf('xPno' + i, 'text', p.note, 'e.g. $300 a week, paid every two weeks')); nl.className = 'wide2'; row.appendChild(nl);
        pl.appendChild(row);
      });
      fm.appendChild(pl);
      var addP = el('button', 'wbtn', 'Add a 1099 payer'); addP.type = 'button'; addP.addEventListener('click', function () { incDraft = readTaxForm(); incDraft.payers.push({ name: '', paid: 0, expected: 0, left: 0, note: '' }); incDirty = true; drawTaxForm(); drawTaxResults(); });
      var ab = el('div', 'tools'); ab.appendChild(addP); fm.appendChild(ab);
      fm.appendChild(el('h2', null, 'Other income and payments'));
      var g2 = el('div', 'grid');
      g2.appendChild(nIn('xOther', 'Other income ($, e.g. bank interest)', inc.other));
      g2.appendChild(field('What it is', inputOf('xOtherNote', 'text', inc.otherNote, 'e.g. savings interest')));
      g2.appendChild(nIn('xFedEst', 'Federal estimated tax already paid for ' + Y + ' ($)', inc.fedEst));
      g2.appendChild(nIn('xCoEst', 'Colorado estimated tax already paid for ' + Y + ' ($)', inc.coEst));
      g2.appendChild(nIn('xPriorFed', (Y - 1) + ' total federal tax (Form 1040 line 24; 0 if none)', inc.priorFed, 'for the safe harbor'));
      g2.appendChild(nIn('xPriorAgi', (Y - 1) + ' AGI (Form 1040 line 11)', inc.priorAgi, 'over $150,000 = 110% rule'));
      g2.appendChild(nIn('xPriorCo', (Y - 1) + ' Colorado net tax', inc.priorCo, 'for the Colorado rule'));
      fm.appendChild(g2);
      var N = inc.next || {};
      fm.appendChild(el('h2', null, 'Plan for ' + (Y + 1)));
      var g3 = el('div', 'grid');
      g3.appendChild(nIn('xNInc', '1099 pay expected in ' + (Y + 1) + ' ($)', N.income));
      g3.appendChild(nIn('xNExp', 'Expenses and mileage in ' + (Y + 1) + ' ($, blank = same as ' + Y + ')', N.exp));
      g3.appendChild(nIn('xNFed', 'Federal withholding expected in ' + (Y + 1) + ' ($)', N.fedWh));
      g3.appendChild(nIn('xNCo', 'Colorado withholding expected in ' + (Y + 1) + ' ($)', N.coWh));
      g3.appendChild(field('Note', inputOf('xNNote', 'text', N.note, 'e.g. each payer and how much a week'), true));
      fm.appendChild(g3);
      var bar = el('div', 'formbar');
      var sv = mk('button', 'xSave', 'wbtn primary', 'Save income'); sv.type = 'submit'; bar.appendChild(sv);
      var msg = el('span', 'wnote'); msg.id = 'wo-xMsg'; msg.textContent = yearDoc(Y).income ? '' : (PREFILL[String(Y)] ? 'Prefilled from your pay stub and pay notes; not saved yet. Check each figure, then save.' : 'Nothing saved for ' + Y + ' yet: enter the figures, then save.'); bar.appendChild(msg);
      fm.appendChild(bar);
    }
    function readTaxForm() {
      var v = function (id) { var n = $(id); if (!n) return null; var a = n.value.trim(); if (a === '') return null; var x = Number(a); return isFinite(x) && x >= 0 ? rnd(x) : null; };
      var t = function (id) { var n = $(id); return n ? n.value.trim() : ''; };
      var inc = { w2: { employer: t('xEmp'), wages: v('xWages'), fedWh: v('xFedWh'), coWh: v('xCoWh'), ss: v('xSS'), med: v('xMed'), pfml: v('xPfml') }, payers: [],
        other: v('xOther'), otherNote: t('xOtherNote'), fedEst: v('xFedEst'), coEst: v('xCoEst'), priorFed: v('xPriorFed'), priorAgi: v('xPriorAgi'), priorCo: v('xPriorCo'),
        next: { income: v('xNInc'), exp: v('xNExp'), fedWh: v('xNFed'), coWh: v('xNCo'), note: t('xNNote') } };
      for (var i = 0; $('xPn' + i); i++) inc.payers.push({ name: t('xPn' + i), paid: v('xPp' + i), expected: v('xPe' + i), left: v('xPl' + i), note: t('xPno' + i) });
      return inc;
    }
    var yearBody = function (Y, extra) { var b = Object.assign({}, yearDoc(Y), extra); delete b.id; return b; };
    xForm.addEventListener('input', function () { incDraft = readTaxForm(); incDirty = true; $('xMsg').textContent = 'Changed: not saved yet.'; drawTaxResults(); });
    xForm.addEventListener('submit', function (e) {
      e.preventDefault();
      incDraft = readTaxForm(); var Y = String(taxYear), b = $('xSave'); if (b) b.disabled = true;
      setDoc('taxyear', Y, yearBody(Y, { income: incDraft, updatedAt: new Date().toISOString() }))
        .then(function () { if (b) b.disabled = false; incDirty = false; status(''); $('xMsg').textContent = 'Saved.'; }, function () { if (b) b.disabled = false; });
    });

    /* ---- receipts: files on his server, one receipts document per file ---- */
    function rcTarget(x) {
      if (!x.link) return null;
      if (x.link.type === 'expense') return D.rows.filter(function (r) { return r.id === x.link.id; })[0] ? 'expense' : null;
      if (x.link.type === 'trip') return D.trips.filter(function (t) { return t.id === x.link.id; })[0] ? 'trip' : null;
      if (x.link.type === 'odo') return /^(start|end)-\d{4}$/.test(x.link.id || '') ? 'odo' : null;   /* 30 Nov: odometer photos, start-YYYY / end-YYYY */
      return null;
    }
    function rcLabel(x) {
      if (!x.link) return '';
      if (x.link.type === 'expense') { var r = D.rows.filter(function (qq) { return qq.id === x.link.id; })[0]; return r ? 'Expense: ' + (r.item || 'Untitled') : ''; }
      if (x.link.type === 'odo') { var o = /^(start|end)-(\d{4})$/.exec(x.link.id || ''); return o ? 'Odometer, ' + o[1] + ' of ' + o[2] : ''; }
      var t = D.trips.filter(function (qq) { return qq.id === x.link.id; })[0]; return t ? 'Trip ' + fmtDate(t.date) + ': ' + (t.where || '') : '';
    }
    var ACCEPT = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'];
    function prepFile(file) {
      var t = file.type || '', name = file.name || 'receipt';
      if (!t && /\.pdf$/i.test(name)) t = 'application/pdf';
      if (t === 'application/pdf' || t === 'image/gif' || (ACCEPT.indexOf(t) >= 0 && file.size <= 2500000)) return Promise.resolve({ blob: file, type: t, name: name });
      if (!/^image\//.test(t) && !/\.(heic|heif)$/i.test(name)) return Promise.reject({ code: 'unsupported_type' });
      if (!window.createImageBitmap) return ACCEPT.indexOf(t) >= 0 ? Promise.resolve({ blob: file, type: t, name: name }) : Promise.reject({ code: 'unsupported_type' });
      return createImageBitmap(file).then(function (bm) {
        var k = Math.min(1, 2000 / Math.max(bm.width, bm.height)), cv = document.createElement('canvas');
        cv.width = Math.round(bm.width * k); cv.height = Math.round(bm.height * k); cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height);
        return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res({ blob: b, type: 'image/jpeg', name: name.replace(/\.[^.]+$/, '') + '.jpg' }) : rej({ code: 'unsupported_type' }); }, 'image/jpeg', .82); });
      }, function () { return ACCEPT.indexOf(t) >= 0 ? { blob: file, type: t, name: name } : Promise.reject({ code: 'unsupported_type' }); });
    }
    var b64 = function (blob) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result).split(',')[1] || ''); }; fr.onerror = function () { rej({}); }; fr.readAsDataURL(blob); }); };
    var upErr = function (e) { var c = e && e.code; return (e && e.error) || (c === 'unsupported_type' ? 'That file type cannot be stored. Use a photo (JPEG or PNG) or a PDF.' : c === 'too_large' ? 'That file is over 20 MB. Take a smaller photo or compress the PDF.' : 'That receipt did not upload. Check your connection and try again.'); };
    function uploadFiles(files, link) {
      var list = Array.prototype.slice.call(files || []), done = 0, i = 0;
      var next = function () {
        if (i >= list.length) { if (done) status(''); return done ? load() : Promise.resolve(); }
        var f = list[i++]; status('Uploading ' + (f.name || 'receipt') + '…');
        return prepFile(f).then(function (p) {
          if (p.blob.size > 20 * 1024 * 1024) throw { code: 'too_large' };
          return b64(p.blob).then(function (data) { return apost('jvwoup', { data: data, name: p.name, type: p.type, link: link || null, year: taxYear }); });
        }).then(function (r) { if (!r || !r.ok) throw r || {}; done++; return next(); }, function (e) { throw e; }).catch(function (e) { status(upErr(e)); return done ? load() : null; });
      };
      return next();
    }
    function uplButtons(link, labels) {
      var wrap = el('span', 'upl');
      var mkU = function (label, capture, multi) {
        var fi = el('input'); fi.type = 'file'; fi.accept = capture ? 'image/*' : 'image/*,application/pdf'; if (capture) fi.setAttribute('capture', 'environment'); if (multi) fi.multiple = true; fi.tabIndex = -1; fi.setAttribute('aria-hidden', 'true');
        var b = el('button', 'wbtn' + (capture ? ' primary' : ''), label); b.type = 'button';
        b.addEventListener('click', function () { fi.click(); });
        fi.addEventListener('change', function () { var fl2 = fi.files; b.disabled = true; uploadFiles(fl2, typeof link === 'function' ? link() : link).then(function () { b.disabled = false; fi.value = ''; }); });
        wrap.appendChild(b); wrap.appendChild(fi);
      };
      mkU(labels[0], true, false); mkU(labels[1], false, !link);
      return wrap;
    }
    function rcCard(x, inbox) {
      var c = el('div', 'rc'), th2 = el('div', 'th'), good = okId(x.id);
      c.setAttribute('data-rid', x.id);
      if (good && /^image\//.test(x.type || '')) { var im = el('img'); im.alt = 'Receipt ' + (x.name || ''); im.loading = 'lazy'; im.src = fileUrl(x); im.addEventListener('error', function () { th2.textContent = 'Missing'; }); th2.appendChild(im); }
      else th2.textContent = /pdf/.test(x.type || '') ? 'PDF' : 'File';
      c.appendChild(th2);
      var m = el('div', 'wmeta');
      m.appendChild(el('b', null, x.name || 'Receipt'));
      m.appendChild(el('span', 'muted', fmtDate((x.uploadedAt || '').slice(0, 10)) + (x.size ? ' · ' + Math.max(1, Math.round(x.size / 1024)) + ' KB' : '')));
      if (!inbox && rcLabel(x)) m.appendChild(el('span', null, rcLabel(x)));
      if (good) { var a = el('a', null, 'Open'); a.href = fileUrl(x); a.target = '_blank'; a.rel = 'noopener'; m.appendChild(a); }
      if (inbox) {
        var s = el('select'); s.setAttribute('aria-label', 'Match this receipt');
        var o0 = el('option', null, 'Match to…'); o0.value = ''; s.appendChild(o0);
        var ge = el('optgroup'); ge.label = 'Expenses';
        D.rows.filter(function (r) { return r.status !== 'cancelled'; }).sort(function (p, qq) { return (p.item || '').localeCompare(qq.item || ''); }).forEach(function (r) { var o = el('option', null, r.item || 'Untitled'); o.value = 'expense:' + r.id; ge.appendChild(o); });
        s.appendChild(ge);
        var gt = el('optgroup'); gt.label = 'Trips';
        D.trips.slice().sort(function (p, qq) { return p.date < qq.date ? 1 : -1; }).forEach(function (t) { var o = el('option', null, fmtDate(t.date) + ': ' + (t.where || '')); o.value = 'trip:' + t.id; gt.appendChild(o); });
        s.appendChild(gt);
        var go = el('optgroup'); go.label = 'Odometer ' + taxYear; [['start', 'Start of the year'], ['end', 'End of the year']].forEach(function (w) { var o = el('option', null, 'Odometer: ' + w[1].toLowerCase() + ' ' + taxYear); o.value = 'odo:' + w[0] + '-' + taxYear; go.appendChild(o); });
        s.appendChild(go);
        s.addEventListener('change', function () { if (!s.value) return; var k = s.value.indexOf(':'); setLink(x, { type: s.value.slice(0, k), id: s.value.slice(k + 1) }); });
        m.appendChild(s);
      }
      var acts = el('div', 'wacts');
      if (!inbox) { var un = el('button', null, 'Unmatch'); un.type = 'button'; un.addEventListener('click', function () { setLink(x, null); }); acts.appendChild(un); }
      var del = el('button', null, 'Delete'); del.type = 'button';
      del.addEventListener('click', function () {
        acts.textContent = ''; acts.appendChild(el('span', null, 'Delete for good?'));
        var y = el('button', null, 'Yes'); y.type = 'button'; var n = el('button', null, 'Keep'); n.type = 'button';
        n.addEventListener('click', function () { refreshReceipts(); });
        y.addEventListener('click', function () { y.disabled = true; delDoc('receipts', x.id).then(function () { status(''); }, function () { y.disabled = false; }); });
        acts.appendChild(y); acts.appendChild(n);
      });
      acts.appendChild(del); m.appendChild(acts);
      c.appendChild(m);
      return c;
    }
    function setLink(x, link) { write('jvwolink', { id: x.id, link: link }).catch(function () {}); }
    function rcBox(type, getId, note) {
      var box = el('div', 'rbox'); box.setAttribute('data-lt', type); box.setAttribute('data-lid', getId());
      box.appendChild(el('h2', null, 'Receipts'));
      box.appendChild(el('div', 'rlist'));
      box.appendChild(uplButtons(function () { return { type: type, id: getId() }; }, ['Attach receipt: take a photo', 'Attach receipt: choose a file']));
      if (note) box.appendChild(el('p', 'wnote', note));
      fillBox(box);
      return box;
    }
    function fillBox(box) {
      var l = box.querySelector('.rlist'), mine = rcFor(box.getAttribute('data-lt'), box.getAttribute('data-lid')); l.textContent = '';
      if (!mine.length) l.appendChild(el('span', 'muted', box.getAttribute('data-lt') === 'odo' ? 'No photo yet.' : 'No receipt attached yet.'));
      mine.forEach(function (x) { l.appendChild(rcCard(x, false)); });
    }
    function drawReceipts() {
      var up = $('rUpl'); if (!up.firstChild) up.appendChild(uplButtons(null, ['Take a photo', 'Choose files']));
      if (usage) $('rUsage').textContent = 'Storage used: ' + (usage.bytes / 1048576).toFixed(1) + ' of ' + Math.round(usage.maxBytes / 1048576) + ' MB, ' + usage.files + ' files.';
      var ib = $('rInbox'), mb = $('rMatched'); ib.textContent = ''; mb.textContent = '';
      var srt = D.rcs.slice().sort(function (a, b) { return (b.uploadedAt || '').localeCompare(a.uploadedAt || ''); });
      var inb = srt.filter(function (x) { return !rcTarget(x); }), mat = srt.filter(function (x) { return !!rcTarget(x); });
      if (!inb.length) ib.appendChild(el('span', 'muted', 'Inbox is empty.'));
      inb.forEach(function (x) { ib.appendChild(rcCard(x, true)); });
      if (!mat.length) mb.appendChild(el('span', 'muted', 'No matched receipts yet. Attach them from an expense or a trip, or match them from the inbox.'));
      mat.forEach(function (x) { mb.appendChild(rcCard(x, false)); });
    }
    function refreshReceipts() { drawReceipts(); Array.prototype.forEach.call(W.querySelectorAll('.rbox[data-lt]'), fillBox); }

    function drawAll() { if (!loaded || !document.body.contains(W)) return; drawTotals(); drawDue(); drawFilters(); drawBook(); drawMileage(); drawTruck(); drawOdo(); drawSummary(); drawTax(); refreshReceipts(); }

    /* ---- views and the tax year ---- */
    function showView(v) {
      if (!V[v]) v = 'mine';
      var was = view; view = v;
      if (v === 'mine' && filt.show !== 'mine' && filt.show !== 'needrc') filt.show = 'mine';
      if (v === 'all' && (was === 'mine' || !was) && (filt.show === 'mine' || filt.show === 'needrc')) filt.show = 'live';
      if (v === 'mine' || v === 'all') { V[v].insertBefore(formSlot, V[v].firstChild); if (v === 'all') { V.all.insertBefore(dueSec, formSlot); V.all.insertBefore(totSec, dueSec); } V[v].appendChild(bookSec); }
      VIEWS.forEach(function (k) { V[k[0]].hidden = k[0] !== v || !loaded; $('tab-' + k[0]).setAttribute('aria-selected', String(k[0] === v)); });
      addB.hidden = v !== 'mine' && v !== 'all'; csvB.hidden = v !== 'mine' && v !== 'all';
      if (loaded && (v === 'mine' || v === 'all')) { drawFilters(); drawBook(); }
    }
    function drawYears() {
      var yrs = {}, cy = new Date().getFullYear(); yrs[cy - 1] = 1; yrs[cy] = 1; yrs[cy + 1] = 1;
      D.rows.forEach(function (r) { if (r.date) yrs[r.date.slice(0, 4)] = 1; Object.keys(r.tax || {}).forEach(function (k) { yrs[k] = 1; }); });
      D.trips.forEach(function (t) { if (t.date) yrs[t.date.slice(0, 4)] = 1; });
      ys.textContent = '';
      Object.keys(yrs).filter(function (k) { return /^\d{4}$/.test(k); }).sort().reverse().forEach(function (y) { var o = el('option', null, y); o.value = y; if (+y === taxYear) o.selected = true; ys.appendChild(o); });
    }
    ys.addEventListener('change', function () { taxYear = +ys.value; closeForm(); drawAll(); });

    /* ---- the expense form ---- */
    function openForm(r) {
      editing = r || null; var eid = r ? r.id : nid('e'); var v = r || { entity: filt.ent !== 'all' ? filt.ent : 'sixfold', kind: 'monthly', status: 'active', reimb: 'none' };
      var Y = String(taxYear), ov = (v.tax || {})[Y] || {};
      var slot = formSlot; slot.textContent = ''; slot.hidden = false;
      var f = el('form', 'form'); f.noValidate = true; f.id = 'wo-eForm';
      f.appendChild(el('h2', null, r ? 'Edit expense' : 'Add an expense'));
      var g = el('div', 'grid');
      var entMap = {}; ENT.forEach(function (e) { entMap[e[0]] = e[1]; });
      g.appendChild(field('What it is', inputOf('fItem', 'text', v.item, 'e.g. 365aeration.com domain'), true));
      g.appendChild(field('Vendor', inputOf('fVendor', 'text', v.vendor, 'e.g. Squarespace')));
      g.appendChild(field('Company', selectOf('fEnt', entMap, v.entity)));
      g.appendChild(field('Billed', selectOf('fKind', KIND, v.kind)));
      var amt = inputOf('fAmt', 'number', typeof v.amount === 'number' ? v.amount : '', '0.00'); amt.step = '0.01'; amt.min = '0'; amt.inputMode = 'decimal';
      g.appendChild(field('Amount per charge ($)', amt));
      g.appendChild(field('Paid or started on', inputOf('fDate', 'date', v.date)));
      g.appendChild(field('Next renewal', inputOf('fNext', 'date', v.next)));
      g.appendChild(field('Paid by', inputOf('fPaid', 'text', v.paidBy, 'e.g. Me (personal card), Sixfold card')));
      g.appendChild(field('Back to you? (you paid it for a company)', selectOf('fReimb', REIMB, v.reimb || 'none')));
      g.appendChild(field('Status', selectOf('fStatus', STATUS, v.status || 'active')));
      var nt = el('textarea'); nt.id = 'wo-fNotes'; nt.rows = 2; nt.value = v.notes || ''; nt.placeholder = 'Order number, which card (last 4 only), anything worth remembering';
      g.appendChild(field('Notes', nt, true));
      f.appendChild(g);
      var tx = el('div', 'taxbox'); tx.appendChild(el('h2', null, 'For taxes (' + Y + ')'));
      var tg = el('div', 'grid');
      var catMap = { '': 'Not set' }; CAT.forEach(function (c) { catMap[c[0]] = c[1]; });
      tg.appendChild(field('Schedule C category', selectOf('fCat', catMap, v.category || '')));
      var pc = inputOf('fPct', 'number', pctOf(v), '100'); pc.min = '0'; pc.max = '100'; pc.step = '1'; pc.inputMode = 'numeric';
      tg.appendChild(field('Business use %', pc));
      var cn = inputOf('fN', 'number', typeof ov.n === 'number' ? ov.n : '', ''); cn.min = '0'; cn.step = '1'; cn.inputMode = 'numeric';
      tg.appendChild(field('Charges paid in ' + Y + ' (blank = worked out)', cn));
      var ctI = inputOf('fTot', 'number', typeof ov.total === 'number' ? ov.total : '', ''); ctI.min = '0'; ctI.step = '0.01'; ctI.inputMode = 'decimal';
      tg.appendChild(field('Or total actually paid in ' + Y + ' ($)', ctI));
      tg.appendChild(field('Receipt: a link, or where it is', inputOf('fRcpt', 'text', v.receipt, 'e.g. Gmail “Porkbun order”, Drive > Receipts > 2026'), true));
      tg.appendChild(field('Tax note', inputOf('fTaxNote', 'text', v.taxNote, 'e.g. paid by the company'), true));
      tg.appendChild(field('Reimbursed by', inputOf('fRbBy', 'text', v.reimbBy, 'e.g. Surge (blank if nobody)')));
      var ra = inputOf('fRbAmt', 'number', typeof ov.reimb === 'number' ? ov.reimb : '', '0.00'); ra.min = '0'; ra.step = '0.01'; ra.inputMode = 'decimal';
      tg.appendChild(field('Reimbursed in ' + Y + ' ($)', ra));
      tg.appendChild(field('Reimbursement note', inputOf('fRbNote', 'text', v.reimbNote, 'e.g. so much a week on the Surge paystub')));
      var wl = el('label', 'check'); var wc = inputOf('fWho', 'checkbox'); wc.checked = !!v.whoPaidCheck; wl.appendChild(wc); wl.appendChild(document.createTextNode('Check who paid this'));
      tg.appendChild(wl);
      tx.appendChild(tg);
      var pv = el('p', 'preview'); pv.id = 'wo-fPreview'; tx.appendChild(pv);
      var bigP = el('p', 'wnote'); tx.appendChild(bigP);
      f.appendChild(tx);
      var draft = function () {
        var b = { kind: $('fKind').value, amount: numOrNull('fAmt'), date: $('fDate').value || '', next: $('fNext').value || '', status: $('fStatus').value, createdAt: v.createdAt || new Date().toISOString(), category: $('fCat').value, bizPct: numOrNull('fPct'), tax: {} };
        var n = numOrNull('fN'), t = numOrNull('fTot'), rb = numOrNull('fRbAmt'); b.tax[Y] = {}; if (typeof n === 'number' && n === n) b.tax[Y].n = n; if (typeof t === 'number' && t === t) b.tax[Y].total = t; if (typeof rb === 'number' && rb === rb) b.tax[Y].reimb = rb;
        if (b.bizPct === null || b.bizPct !== b.bizPct) b.bizPct = 100;
        return b;
      };
      var refresh = function () {
        var b = draft(); if (b.amount !== b.amount) b.amount = null;
        var auto = C.paidIn(Object.assign({}, b, { tax: {} }), taxYear, C.untilFor(taxYear));
        cn.placeholder = 'worked out: ' + auto.n; ctI.placeholder = 'worked out: ' + money(auto.amt);
        var d = dedOf(b, taxYear);
        pv.textContent = ''; pv.appendChild(document.createTextNode('Deductible in ' + Y + ': ')); pv.appendChild(el('b', null, money(d.ded)));
        pv.appendChild(document.createTextNode(' (' + money(d.amt) + ' paid × ' + Math.min(100, b.bizPct) + '% business' + (d.reimb ? ', less ' + money(d.reimb) + ' reimbursed' : '') + (d.est ? ', count worked out from the dates' : '') + ')'));
        bigP.textContent = isBig(b) ? BIG_NOTE : '';
      };
      tx.appendChild(rcBox('expense', function () { return eid; }, r ? 'A receipt attached here marks the expense "Receipt attached". The text field above can still say where a paper copy is.' : 'Receipts attached before you save are kept with this expense once it is added (or wait in the Receipts inbox if you cancel).'));
      f.addEventListener('input', function (e) { if (!e.target.closest('.rbox')) refresh(); }); f.addEventListener('change', function (e) { if (!e.target.closest('.rbox')) refresh(); });
      f.appendChild(el('p', 'wnote', 'Never type a full card number here. The last four digits are enough to recognise a card.'));
      var bar = el('div', 'formbar');
      var save = mk('button', 'fSave', 'wbtn primary', r ? 'Save changes' : 'Add to the ledger'); save.type = 'submit';
      var cancel = mk('button', 'fCancel', 'wbtn', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', closeForm);
      bar.appendChild(save); bar.appendChild(cancel); bar.appendChild(el('span', 'grow'));
      if (r) {
        var del = mk('button', 'fDel', 'wbtn danger', 'Delete'); del.type = 'button';
        del.addEventListener('click', function () {
          del.hidden = true; var c = el('span', 'confirm'); c.appendChild(document.createTextNode('Delete this expense for good?'));
          var yes = mk('button', 'fDelYes', 'wbtn danger', 'Yes, delete'); yes.type = 'button';
          var no = el('button', 'wbtn', 'Keep it'); no.type = 'button';
          no.addEventListener('click', function () { c.remove(); del.hidden = false; });
          yes.addEventListener('click', function () { yes.disabled = true; delDoc('expenses', r.id).then(function () { closeForm(); status(''); }, function () { yes.disabled = false; }); });
          c.appendChild(yes); c.appendChild(no); bar.appendChild(c);
        });
        bar.appendChild(del);
      }
      f.appendChild(bar);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var item = $('fItem').value.trim(); if (!item) { status('Say what the expense is.'); $('fItem').focus(); return; }
        var amount = numOrNull('fAmt');
        if (amount !== null && amount !== amount) { status('The amount has to be a number, like 12.99.'); $('fAmt').focus(); return; }
        var pct = numOrNull('fPct'); if (pct !== null && (pct !== pct || pct > 100)) { status('Business use is a percent from 0 to 100.'); $('fPct').focus(); return; }
        var cnt = numOrNull('fN'), tot = numOrNull('fTot'), rbA = numOrNull('fRbAmt');
        if ((cnt !== null && cnt !== cnt) || (tot !== null && tot !== tot) || (rbA !== null && rbA !== rbA)) { status('Charges, total paid and reimbursed have to be numbers.'); return; }
        var tax = Object.assign({}, v.tax || {}); var ty = {};
        if (cnt !== null) ty.n = Math.round(cnt); if (tot !== null) ty.total = Math.round(tot * 100) / 100; if (rbA !== null) ty.reimb = Math.round(rbA * 100) / 100;
        if (Object.keys(ty).length) tax[Y] = ty; else delete tax[Y];
        var body = { item: item, vendor: $('fVendor').value.trim(), entity: $('fEnt').value, kind: $('fKind').value, amount: amount === null ? null : Math.round(amount * 100) / 100,
          date: $('fDate').value || '', next: $('fNext').value || '', paidBy: $('fPaid').value.trim(), reimb: $('fReimb').value, status: $('fStatus').value, notes: $('fNotes').value.trim(),
          category: $('fCat').value, bizPct: pct === null ? 100 : Math.round(pct), receipt: $('fRcpt').value.trim(), taxNote: $('fTaxNote').value.trim(), whoPaidCheck: $('fWho').checked, reimbBy: $('fRbBy').value.trim(), reimbNote: $('fRbNote').value.trim(), tax: tax,
          updatedAt: new Date().toISOString(), createdAt: (r && r.createdAt) || new Date().toISOString() };
        save.disabled = true;
        setDoc('expenses', eid, body).then(function () { status(''); closeForm(); }, function () { save.disabled = false; });
      });
      slot.appendChild(f);
      refresh();
      slot.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      $('fItem').focus({ preventScroll: true });
    }
    function closeForm() { formSlot.hidden = true; formSlot.textContent = ''; editing = null; }

    /* ---- downloads ---- */
    var save = function (name, text) {
      try { var u = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }
      catch (e) { status('The download did not start. Use Copy CSV instead.'); }
    };
    csvB.addEventListener('click', function () { if (!D.rows.length) { status('Nothing to download yet.'); return; } save('spend-ledger-' + today() + '.csv', C.csv(taxYear)); });
    tcB.addEventListener('click', function () { save('write-offs-' + taxYear + '-' + today() + '.csv', C.taxCsv(taxYear)); });
    tcC.addEventListener('click', function () {
      try { navigator.clipboard.writeText(C.taxCsv(taxYear)).then(function () { tcC.textContent = 'Copied'; setTimeout(function () { tcC.textContent = 'Copy CSV'; }, 1800); }, function () { status('Copy was blocked here. Use Download instead.'); }); } catch (e) { status('Copy was blocked here. Use Download instead.'); }
    });

    /* ---- the mileage, odometer and truck forms ---- */
    $('mDate').value = today(); $('mWork').value = 'traverse';
    mCancel.addEventListener('click', resetTrip);
    oForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var rd = function (id) { var a = $(id).value.trim(); return a === '' ? null : Number(a); }, s = rd('oStart'), n = rd('oEnd');
      if ((s !== null && (!isFinite(s) || s < 0)) || (n !== null && (!isFinite(n) || n < 0))) { status('Odometer readings are whole miles, like 48210.'); return; }
      if (s !== null && n !== null && n <= s) { status('The end-of-year reading has to be higher than the start.'); $('oEnd').focus(); return; }
      oSave.disabled = true; var Y = String(taxYear);
      setDoc('taxyear', Y, yearBody(Y, { odoStart: s === null ? null : Math.round(s), odoEnd: n === null ? null : Math.round(n), updatedAt: new Date().toISOString() }))
        .then(function () { oSave.disabled = false; status(''); $('oMsg').textContent = 'Saved.'; setTimeout(function () { var m = $('oMsg'); if (m) m.textContent = ''; }, 1800); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); drawOdo(); }, function () { oSave.disabled = false; });
    });
    tForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = $('tAmt').value.trim(), n = a === '' ? null : Number(a);
      if (n !== null && (!isFinite(n) || n < 0)) { status('The truck reimbursement has to be a number, like 2532.'); $('tAmt').focus(); return; }
      tSave.disabled = true; var Y = String(taxYear);
      setDoc('taxyear', Y, yearBody(Y, { truckReimb: n === null ? null : Math.round(n * 100) / 100, truckBy: $('tBy').value.trim(), truckNote: $('tNote').value.trim(), updatedAt: new Date().toISOString() }))
        .then(function () { tSave.disabled = false; status(''); $('tMsg').textContent = 'Saved.'; setTimeout(function () { var m = $('tMsg'); if (m) m.textContent = ''; }, 1800); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); drawTruck(); }, function () { tSave.disabled = false; });
    });
    mForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var date = $('mDate').value, where = $('mWhere').value.trim(), mi = Number($('mMiles').value);
      if (!date) { status('Give the trip a date.'); $('mDate').focus(); return; }
      if (!where) { status('Say where you went or why.'); $('mWhere').focus(); return; }
      if (!isFinite(mi) || mi <= 0 || $('mMiles').value.trim() === '') { status('Miles has to be a number above 0, like 12.4.'); $('mMiles').focus(); return; }
      var body = { date: date, where: where, miles: Math.round(mi * 10) / 10, work: $('mWork').value, roundTrip: $('mRT').checked, updatedAt: new Date().toISOString(), createdAt: (mEditing && mEditing.createdAt) || new Date().toISOString() };
      mSave.disabled = true;
      setDoc('mileage', mEditing ? mEditing.id : nid('t'), body).then(function () { mSave.disabled = false; status(''); resetTrip(); }, function () { mSave.disabled = false; });
    });
    addB.addEventListener('click', function () { openForm(null); });
    eAdd.addEventListener('click', function () { openForm(null); });

    showView(view); load();
    return { sheet: sh, reload: load, show: showView, data: D, core: C };
  }

  var WO = { core: core, open: open, TAX: TAX, PREFILL: PREFILL, RATES: RATES, money: money };
  if (typeof module === 'object' && module.exports) module.exports = WO; else root.WO = WO;
})(typeof window !== 'undefined' ? window : this);
