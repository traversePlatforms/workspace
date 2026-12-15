/* The brand guide interview (2026-12-11; Matthew approved the design 11 Dec): the first time the named person opens Posts (Cammie, on Peak's
 * calendar), J.A.R.V.I.S. greets her and asks about 22 questions, one at a time: tap-to-pick chips plus "Type my own" on every one, two upload
 * questions, and a rows question for series and events. Back, Maybe later, a progress bar; it saves as she goes and picks up where she left off.
 * Her answers become Peak's brand guide; Finish asks J.A.R.V.I.S. to build her calendar as drafts. A "Brand guide" item in the menu reopens it.
 * HIDDEN until Matthew switches it on (server: onboarding.json); his own sign-in gets "Brand guide" to read her answers and a full preview of
 * his own (kept apart, never built). Server side: post-calendar-tools/onboard.php and onboard-api.php. Peak navy #1F3D67, cyan #23C5E2. */
(function () {
  'use strict';
  var O = { api: null, st: null, pv: false, step: 0, ans: {}, ups: [], qs: [], saving: null, el: null, busy: 0, g: {}, cur: null, shown: null, B: null, typed: 0, fresh: [] };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function q(path) { return path + (O.pv ? (path.indexOf('?') < 0 ? '?' : '&') + 'preview=1' : ''); }
  /* ---- the J.A.R.V.I.S. globe (11 Dec, Matthew: "add jarvis globe in there and allow it to have animations as she is filling out questions and
     its processing data ... just mainly for fun"). A trimmed copy of JvGlobe (assistant/jarvis/index.html): the same wireframe globe, ticked
     bezel, progress ring, dashed ring, orbits, links and scan, in Peak cyan on a navy disc. Decorative only: aria-hidden, no taps, no sound.
     Its moves: idle (slow turn, breathing glow), kick (an answer: quick spin + glow), swirl (an upload taken in), think (the build), burst
     (drafts ready). Reduced motion: drawn once and still, redrawn only when the ring's value changes; no kicks, swirls or bursts. One rAF per
     globe, paused when the page is hidden, the globe is off screen or out of the page. Canvas + transform/opacity only. ---- */
  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  var Globe = (function () {
    var TAU = Math.PI * 2, D = 3.2, INTRO = 1.4, CYAN = [35, 197, 226], WHITE = [255, 255, 255];
    var STATE = { idle: { spin: 0.22, ring: 1.0, glow: 0.8, arc: 0, scan: 6.5, link: 3.0 }, think: { spin: 0.95, ring: 5.0, glow: 0.98, arc: 1, scan: 1.7, link: 0.55 } };
    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
    function ease(u) { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); }
    function back(u) { u = clamp(u, 0, 1); var c = 1.6; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }
    function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
    function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
    return function (S) {
      var PAD = Math.round(S * 0.2), W = S + PAD * 2, C = W / 2, small = S < 120;
      var root = document.createElement('div'), cv = document.createElement('canvas');
      root.className = 'obgl'; root.setAttribute('aria-hidden', 'true'); root.style.width = root.style.height = S + 'px';
      cv.style.left = cv.style.top = -PAD + 'px'; cv.style.width = cv.style.height = W + 'px'; root.appendChild(cv);
      var ctx = cv.getContext('2d'), dpr = 1;
      function sizeCanvas() { dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(W * dpr); cv.height = Math.round(W * dpr); }
      sizeCanvas();
      var R = S * 0.44, RO = S * 0.475, RM = S * 0.355, RA = S * 0.305, G = S * (small ? 0.27 : 0.245), GS = G * Math.sqrt(1 - 1 / (D * D));
      var col = CYAN, hi = mix(CYAN, WHITE, 0.72);
      var state = 'idle', P = Object.assign({}, STATE.idle), progress = null, progShown = 0;
      var t = 0, last = 0, lastDraw = 0, raf = 0, alive = true, onScreen = true, introAge = reducedMotion() ? 99 : 0;
      var ang = 0.6, spinV = 0, ringA = 0, orbT = 0, scanAge = 99, scanSince = 2, linkSince = 0, links = [], flash = 0, shock = [], sparks = [], swirls = [];
      var fps = (small || (window.matchMedia && matchMedia('(pointer: coarse)').matches)) ? 30 : 60;
      var dots = [], nodes = [];
      (function () { var n = small ? 70 : 140, gold = Math.PI * (3 - Math.sqrt(5));
        for (var i = 0; i < n; i++) { var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = gold * i; dots.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
        for (var k = 0; k < 9; k++) { var la = (Math.sin(k * 12.9898) * 43758.5453 % 1) * 1.9 - 0.95, lo = k * 0.71 * TAU % TAU; nodes.push([Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]); }
      })();
      var orbits = [{ r: 1.32, inc: 1.18, node: 0.4, sp: 0.55, n: small ? 5 : 10, head: true }, { r: 1.55, inc: -0.95, node: -0.7, sp: -0.32, n: small ? 4 : 9 }, { r: 1.78, inc: 1.45, node: 1.9, sp: 0.2, n: small ? 3 : 8 }];

      /* the loop */
      function wake() { if (alive && !raf && !document.hidden && onScreen && root.isConnected) { last = 0; raf = requestAnimationFrame(frame); } }
      function sleep() { if (raf) cancelAnimationFrame(raf); raf = 0; }
      function vis() { if (document.hidden) sleep(); else wake(); }
      document.addEventListener('visibilitychange', vis);
      var io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(function (en) { onScreen = en[en.length - 1].isIntersecting; if (onScreen) wake(); else sleep(); }) : null;
      if (io) io.observe(root);
      function frame(now) {
        raf = 0; if (!alive || !root.isConnected) return;
        if (reducedMotion()) { introAge = 99; progShown = progress == null ? 0 : progress; draw(); return; }   /* still: one frame, no loop */
        if (last && now - lastDraw < 1000 / fps - 2) { raf = requestAnimationFrame(frame); return; }
        var dt = last ? Math.min((now - last) / 1000, 0.1) : 0; last = now; lastDraw = now;
        step(dt); draw(); raf = requestAnimationFrame(frame);
      }
      function step(dt) {
        var k = 1 - Math.exp(-dt * 3.2), Tg = STATE[state], key, i;
        t += dt; introAge += dt;
        for (key in Tg) P[key] += (Tg[key] - P[key]) * k;
        spinV *= Math.exp(-dt * 2.4);
        ang += (P.spin + spinV) * dt; ringA += 0.105 * (P.ring + spinV * 4) * dt; orbT += (0.7 + 0.3 * P.ring + spinV * 1.5) * dt;
        flash = Math.max(0, flash - dt / 0.9);
        scanAge += dt; scanSince += dt;
        if (P.scan > 0.3 && scanSince > Tg.scan && introAge > INTRO) { scanAge = 0; scanSince = 0; }
        linkSince += dt;
        if (linkSince > Tg.link && introAge > INTRO * 0.8) { linkSince = 0; var a = (Math.random() * nodes.length) | 0, b = (a + 1 + ((Math.random() * (nodes.length - 1)) | 0)) % nodes.length; links.push({ a: nodes[a], b: nodes[b], age: 0 }); }
        for (i = links.length - 1; i >= 0; i--) { links[i].age += dt; if (links[i].age > 2.2) links.splice(i, 1); }
        for (i = shock.length - 1; i >= 0; i--) { shock[i].age += dt; if (shock[i].age > shock[i].life) shock.splice(i, 1); }
        for (i = sparks.length - 1; i >= 0; i--) { sparks[i].age += dt; if (sparks[i].age > sparks[i].life) sparks.splice(i, 1); }
        for (i = swirls.length - 1; i >= 0; i--) { swirls[i].age += dt; if (swirls[i].age > 1.1) swirls.splice(i, 1); }
        progShown += ((progress == null ? 0 : progress) - progShown) * (1 - Math.exp(-dt * 5));
      }
      function proj(x, y, z, sc, tilt) {
        var ca = Math.cos(ang), sa = Math.sin(ang), x1 = x * ca + z * sa, z1 = -x * sa + z * ca;
        var ct = Math.cos(tilt), st = Math.sin(tilt), y2 = y * ct - z1 * st, z2 = y * st + z1 * ct, f = D / (D - z2);
        return [C + x1 * f * sc, C - y2 * f * sc, z2];
      }
      function arc(c, r, a0, a1) { if (a1 - a0 < 0.0005 || r <= 0) return; c.beginPath(); c.arc(C, C, r, a0, a1); c.stroke(); }
      function draw() {
        var c = ctx, rm = reducedMotion(), u = rm ? 99 : introAge / INTRO;
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, W);
        var breathe = rm ? 1 : 0.9 + 0.1 * Math.sin(t * 1.25);
        var I = P.glow * breathe + flash * 0.9;
        var gu = ease((u - 0.22) / 0.55), gscale = u >= 1 ? 1 + 0.05 * flash : 0.55 + 0.45 * back((u - 0.22) / 0.6), g = G * gscale, gs = GS * gscale;
        c.globalCompositeOperation = 'lighter';
        /* 1. glow */
        var gr = c.createRadialGradient(C, C, 0, C, C, G * 2.1);
        gr.addColorStop(0, rgba(hi, 0.42 * I * gu)); gr.addColorStop(0.22, rgba(col, 0.26 * I * gu)); gr.addColorStop(0.55, rgba(col, 0.08 * I * gu)); gr.addColorStop(1, rgba(col, 0));
        c.fillStyle = gr; c.fillRect(0, 0, W, W);
        /* 2. bezel ticks, outer ring, progress */
        var u1 = ease(u / 0.42), u2 = ease((u - 0.08) / 0.45), u3 = ease((u - 0.16) / 0.45);
        c.lineCap = 'butt'; ticks(c, R, ringA, u1);
        c.lineWidth = 1; c.strokeStyle = rgba(col, 0.22 * (0.8 + 0.2 * I)); arc(c, RO, -Math.PI / 2, -Math.PI / 2 + TAU * u2);
        if (progress != null) {
          var pa = -Math.PI / 2, pe = pa + TAU * clamp(progShown, 0, 1) * u2;
          c.lineCap = 'round';
          c.strokeStyle = rgba(col, 0.2); c.lineWidth = small ? 4 : 6; arc(c, RO, pa, pe);
          c.strokeStyle = rgba(hi, 0.95); c.lineWidth = small ? 1.8 : 2.2; arc(c, RO, pa, pe);
          var hx = C + Math.cos(pe) * RO, hy = C + Math.sin(pe) * RO;
          c.fillStyle = rgba(WHITE, 0.95); c.beginPath(); c.arc(hx, hy, small ? 1.8 : 2.8, 0, TAU); c.fill();
          c.fillStyle = rgba(col, 0.35); c.beginPath(); c.arc(hx, hy, small ? 3.6 : 7, 0, TAU); c.fill();
        } else {
          c.lineCap = 'round'; var b0 = ringA * 0.55;
          c.strokeStyle = rgba(hi, 0.85 * u2); c.lineWidth = 2; arc(c, RO, b0, b0 + 0.95 * u2);
          c.strokeStyle = rgba(col, 0.5 * u2); c.lineWidth = 2; arc(c, RO, b0 + Math.PI, b0 + Math.PI + 0.22 * u2);
        }
        /* mid dashed ring, counter-rotating */
        c.lineCap = 'butt'; c.lineWidth = 1; c.strokeStyle = rgba(col, 0.3 * u3);
        c.setLineDash([RM * 0.55, RM * 0.17]); c.lineDashOffset = ringA * RM * 0.9; arc(c, RM, 0, TAU * u3); c.setLineDash([]);
        /* think arc (the build) */
        if (P.arc > 0.01) {
          c.lineCap = 'round'; var ta = ringA * 2.4;
          c.strokeStyle = rgba(col, 0.22 * P.arc); c.lineWidth = 6; arc(c, RA, ta, ta + 1.25);
          c.strokeStyle = rgba(hi, 0.95 * P.arc); c.lineWidth = 2.2; arc(c, RA, ta, ta + 1.25);
          c.strokeStyle = rgba(hi, 0.55 * P.arc); c.lineWidth = 1.4; arc(c, RA, -ta * 0.8 + 2, -ta * 0.8 + 2.45);
        }
        /* 3. swirls: an upload taken in (particles spiral to the core, a ring closes on the globe) */
        for (var w = 0; w < swirls.length; w++) {
          var sw = swirls[w], sp = clamp(sw.age / 0.95, 0, 1), rr = S * 0.62 + (G * 0.15 - S * 0.62) * ease(sp), fade = 1 - sp;
          for (var j = 0; j < 12; j++) { var aa = sw.a + j / 12 * TAU + sp * 4.2, px = C + Math.cos(aa) * rr, py = C + Math.sin(aa) * rr;
            c.fillStyle = rgba(j % 3 ? hi : WHITE, 0.9 * fade); c.beginPath(); c.arc(px, py, small ? 1.3 : 2.1, 0, TAU); c.fill(); }
          c.lineWidth = small ? 1.2 : 1.8; c.strokeStyle = rgba(hi, 0.7 * fade); arc(c, S * 0.6 + (G - S * 0.6) * ease(sp), 0, TAU);
        }
        /* 4. orbits behind, the globe, orbits in front */
        orbitPass(c, false, u);
        if (gu > 0.001) globe(c, g, gs, gu, u, I);
        orbitPass(c, true, u);
        /* 5. core */
        var cr = c.createRadialGradient(C, C, 0, C, C, G * 0.34), ci = clamp((0.75 + flash) * gu * breathe, 0, 1.6);
        cr.addColorStop(0, rgba(WHITE, 0.95 * ci)); cr.addColorStop(0.25, rgba(hi, 0.7 * ci)); cr.addColorStop(1, rgba(col, 0));
        c.fillStyle = cr; c.beginPath(); c.arc(C, C, G * 0.34, 0, TAU); c.fill();
        c.fillStyle = rgba(WHITE, gu); c.beginPath(); c.arc(C, C, Math.max(1.2, S * 0.02), 0, TAU); c.fill();
        if (u < 1.2 && u > 0.55) { var fl = 1 - Math.abs((u - 0.72) / 0.17); if (fl > 0) { c.strokeStyle = rgba(hi, 0.6 * fl); c.lineWidth = 1.5; arc(c, G * (1 + (u - 0.55) * 1.2), 0, TAU); } }
        /* 6. shock rings and sparks (the finish burst) */
        for (var s2 = 0; s2 < shock.length; s2++) {
          var sh = shock[s2]; if (sh.age < 0) continue; var spp = ease(sh.age / sh.life), sr = sh.from + (sh.to - sh.from) * spp;
          c.lineWidth = sh.w * 3.5; c.strokeStyle = rgba(sh.c, 0.16 * (1 - spp)); arc(c, sr, 0, TAU);
          c.lineWidth = sh.w; c.strokeStyle = rgba(sh.c, 0.9 * (1 - spp)); arc(c, sr, 0, TAU);
        }
        c.lineCap = 'round';
        for (var k = 0; k < sparks.length; k++) {
          var q = sparks[k], pk = ease(q.age / q.life), r0 = G * 1.05 + q.v * pk, r1 = Math.max(G, r0 - q.len * (1 - pk));
          c.strokeStyle = rgba(q.c, 0.95 * (1 - pk)); c.lineWidth = q.wd;
          c.beginPath(); c.moveTo(C + Math.cos(q.a) * r1, C + Math.sin(q.a) * r1); c.lineTo(C + Math.cos(q.a) * r0, C + Math.sin(q.a) * r0); c.stroke();
        }
        c.globalCompositeOperation = 'source-over';
      }
      function ticks(c, r, rot, u1) {
        var n = small ? 48 : 96, lim = Math.floor(n * u1), sm = S * 0.022, lg = S * 0.042;
        if (!lim) return;
        c.beginPath(); var cb = new Path2D();
        for (var i = 0; i < lim; i++) {
          var m = i % (n / 4); if (m < 3) continue;
          var a = rot + i / n * TAU, big = i % 6 === 0, l = big ? lg : sm, ca = Math.cos(a), sa = Math.sin(a);
          (big ? cb : c).moveTo(C + ca * (r - l), C + sa * (r - l)); (big ? cb : c).lineTo(C + ca * r, C + sa * r);
        }
        c.lineWidth = 1; c.strokeStyle = rgba(col, 0.42); c.stroke();
        c.lineWidth = 1.4; c.strokeStyle = rgba(hi, 0.7); c.stroke(cb);
        c.lineWidth = 2; c.strokeStyle = rgba(hi, 0.9 * u1); c.lineCap = 'butt';
        for (var k = 0; k < 4; k++) { var a0 = rot + k * TAU / 4 + 0.2 / n * TAU; c.beginPath(); c.arc(C, C, r + 3, a0, a0 + 1.6 / n * TAU); c.stroke(); }
      }
      function globe(c, g, gs, gu, u, I) {
        var tilt = 0.36, front = new Path2D(), rim = new Path2D(), backP = new Path2D(), eq = new Path2D();
        function line(fn, steps, frac, path0) {
          var prev = null, lim = Math.ceil(steps * frac);
          for (var i = 0; i <= lim; i++) {
            var v = fn(Math.min(i / steps, frac)), p = proj(v[0], v[1], v[2], gs, tilt);
            if (prev) { var z = (p[2] + prev[2]) / 2, path = path0 && z > 0.31 ? path0 : z > 0.62 ? front : z > 0.31 ? rim : backP; path.moveTo(prev[0], prev[1]); path.lineTo(p[0], p[1]); }
            prev = p;
          }
        }
        [-66, -44, -22, 0, 22, 44, 66].forEach(function (d, k) {
          var la = d * Math.PI / 180, cl = Math.cos(la), sl = Math.sin(la), fr = ease((u - 0.3 - k * 0.025) / 0.4);
          if (fr > 0) line(function (s) { var lo = s * TAU; return [cl * Math.sin(lo), sl, cl * Math.cos(lo)]; }, small ? 40 : 64, fr, d === 0 ? eq : null);
        });
        for (var m = 0; m < 12; m++) {
          var lo = m / 12 * TAU, fr = ease((u - 0.22 - m * 0.03) / 0.35);
          if (fr > 0) line(function (s) { var la = -Math.PI / 2 + s * Math.PI; return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]; }, small ? 20 : 32, fr, null);
        }
        var fz = c.createRadialGradient(C, C - g * 0.12, g * 0.15, C, C, g);
        fz.addColorStop(0, rgba(col, 0)); fz.addColorStop(0.62, rgba(col, 0.035 * gu)); fz.addColorStop(0.9, rgba(col, 0.13 * gu)); fz.addColorStop(1, rgba(hi, 0.22 * gu));
        c.fillStyle = fz; c.beginPath(); c.arc(C, C, g, 0, TAU); c.fill();
        c.lineCap = 'round';
        c.lineWidth = 1; c.strokeStyle = rgba(col, 0.12 * gu); c.stroke(backP);
        c.lineWidth = 1; c.strokeStyle = rgba(col, 0.34 * gu); c.stroke(rim);
        c.lineWidth = 3.2; c.strokeStyle = rgba(col, 0.09 * gu * I); c.stroke(front);
        c.lineWidth = 1; c.strokeStyle = rgba(col, 0.7 * gu); c.stroke(front);
        c.lineWidth = 3.4; c.strokeStyle = rgba(col, 0.14 * gu * I); c.stroke(eq);
        c.lineWidth = 1.3; c.strokeStyle = rgba(hi, 0.85 * gu); c.stroke(eq);
        c.lineWidth = 4; c.strokeStyle = rgba(col, 0.1 * gu * I); arc(c, g, 0, TAU);
        c.lineWidth = 1.2; c.strokeStyle = rgba(col, 0.8 * gu); arc(c, g, 0, TAU);
        var du = ease((u - 0.6) / 0.4);
        if (du > 0) {
          c.fillStyle = rgba(hi, 0.75 * du * gu);
          for (var i = 0; i < dots.length; i++) { var p = proj(dots[i][0], dots[i][1], dots[i][2], gs, tilt); if (p[2] > 0.45) { var sz = p[2] > 0.8 ? 1.5 : 1.1; c.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz); } }
        }
        for (var l = 0; l < links.length; l++) {
          var L = links[l], head = ease(L.age / 0.9), fade = L.age < 1.3 ? 1 : 1 - (L.age - 1.3) / 0.9, pts = [], k2;
          var dotp = L.a[0] * L.b[0] + L.a[1] * L.b[1] + L.a[2] * L.b[2], om = Math.acos(clamp(dotp, -1, 1)), so = Math.sin(om) || 1;
          for (k2 = 0; k2 <= 24; k2++) {
            var s = k2 / 24 * head, w1 = Math.sin((1 - s) * om) / so, w2 = Math.sin(s * om) / so, lift = 1 + 0.22 * Math.sin(Math.PI * k2 / 24) * om / 2;
            pts.push(proj((L.a[0] * w1 + L.b[0] * w2) * lift, (L.a[1] * w1 + L.b[1] * w2) * lift, (L.a[2] * w1 + L.b[2] * w2) * lift, gs, tilt));
          }
          c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (k2 = 1; k2 < pts.length; k2++) c.lineTo(pts[k2][0], pts[k2][1]);
          var zf = pts[pts.length >> 1][2] > 0 ? 1 : 0.35;
          c.lineWidth = 3; c.strokeStyle = rgba(col, 0.15 * fade * zf); c.stroke();
          c.lineWidth = 1.2; c.strokeStyle = rgba(hi, 0.9 * fade * zf); c.stroke();
          var e = pts[pts.length - 1], e0 = pts[0];
          c.fillStyle = rgba(WHITE, fade * zf); c.fillRect(e[0] - 1.5, e[1] - 1.5, 3, 3); c.fillRect(e0[0] - 1, e0[1] - 1, 2, 2);
        }
        if (scanAge < 1.25) {
          var sp = scanAge / 1.25, y = C - g * 1.1 + g * 2.2 * ease(sp), bh = g * 0.32, a = Math.sin(Math.PI * sp);
          c.save(); c.beginPath(); c.arc(C, C, g - 0.5, 0, TAU); c.clip();
          var lg = c.createLinearGradient(0, y - bh, 0, y + bh * 0.15);
          lg.addColorStop(0, rgba(col, 0)); lg.addColorStop(0.85, rgba(col, 0.22 * a)); lg.addColorStop(1, rgba(hi, 0.7 * a));
          c.fillStyle = lg; c.fillRect(C - g, y - bh, g * 2, bh * 1.15);
          c.restore();
          var half = Math.sqrt(Math.max(0, g * g - (y - C) * (y - C)));
          c.strokeStyle = rgba(hi, 0.65 * a); c.lineWidth = 1; c.beginPath(); c.moveTo(C - half - 6, y); c.lineTo(C + half + 6, y); c.stroke();
        }
      }
      function orbitPass(c, inFront, u) {
        var pu = ease((u - 0.55) / 0.45); if (pu <= 0) return;
        for (var o = 0; o < orbits.length; o++) {
          var ob = orbits[o], ci = Math.cos(ob.inc), si = Math.sin(ob.inc), cn = Math.cos(ob.node), sn = Math.sin(ob.node), base = orbT * ob.sp;
          for (var i = 0; i < ob.n; i++) {
            var trail = ob.head && i === 0 ? 7 : 1;
            for (var tr = 0; tr < trail; tr++) {
              var a = base + i / ob.n * TAU - tr * 0.045 * Math.sign(ob.sp), x = Math.cos(a) * ob.r, z = Math.sin(a) * ob.r;
              var y = z * si, z1 = z * ci, x2 = x * cn - z1 * sn, z2 = x * sn + z1 * cn;
              var f = D / (D - z2 * 0.55), px = C + x2 * f * GS, py = C - y * f * GS * 0.98, front = z2 > 0;
              if (front !== inFront) continue;
              var behind = !front && (px - C) * (px - C) + (py - C) * (py - C) < G * G;
              var al = (front ? 0.9 : 0.45) * (behind ? 0.25 : 1) * pu * (1 - tr / trail);
              var sz = (ob.head && i === 0 ? 2.6 : 1.5) * (front ? 1.15 : 0.85) * (1 - tr / trail * 0.5) * (small ? 0.8 : 1);
              c.fillStyle = rgba(ob.head && i === 0 ? WHITE : hi, al);
              c.beginPath(); c.arc(px, py, sz, 0, TAU); c.fill();
            }
          }
        }
      }
      function pulse(cls) {   /* the disc's own quick scale (CSS, transform only) */
        if (reducedMotion()) return;
        root.classList.remove('k', 'b'); void root.offsetWidth; root.classList.add(cls);
      }
      var api = {
        el: root,
        attach: function () { onScreen = true; if (reducedMotion()) { introAge = 99; progShown = progress == null ? 0 : progress; draw(); } wake(); },
        setState: function (s) { if (!STATE[s] || s === state) return; state = s; root.setAttribute('data-state', s); if (s === 'think') scanSince = 99; wake(); },
        setProgress: function (p) { var v = p == null ? null : clamp(+p || 0, 0, 1); if (v === progress) return; progress = v; if (reducedMotion()) progShown = v == null ? 0 : v; wake(); },
        kick: function (v) { if (reducedMotion()) return; v = v == null ? 1 : v; spinV = Math.max(spinV, 3.4 * v); flash = Math.max(flash, 0.6 * v); if (v >= 0.6) pulse('k'); wake(); },
        swirl: function () { if (reducedMotion()) return; swirls.push({ age: 0, a: Math.random() * TAU }); spinV = Math.max(spinV, 2.4); flash = Math.max(flash, 0.45); pulse('k'); wake(); },
        burst: function () {
          root.setAttribute('data-done', '1');
          if (reducedMotion()) { wake(); return; }
          flash = 1; spinV = 5;
          shock.push({ age: 0, life: 1.1, c: WHITE, from: G * 1.1, to: S * 0.66, w: small ? 1.6 : 2.6 }, { age: -0.18, life: 1.25, c: CYAN, from: G * 1.1, to: S * 0.72, w: small ? 1.4 : 2.2 }, { age: -0.42, life: 1.35, c: hi, from: G, to: S * 0.62, w: small ? 1 : 1.6 });
          for (var i = 0; i < 40; i++) sparks.push({ age: -Math.random() * 0.15, life: 0.9 + Math.random() * 0.6, a: i / 40 * TAU + Math.random() * 0.12, v: S * (0.28 + Math.random() * 0.3), len: S * (0.05 + Math.random() * 0.06), wd: small ? 1.2 : 1.6 + Math.random(), c: i % 3 ? CYAN : WHITE });
          pulse('b'); wake();
        },
        info: function () { return { state: state, progress: progress, running: !!raf, swirls: swirls.length, sparks: sparks.length, shock: shock.length }; },
        destroy: function () { if (!alive) return; alive = false; sleep(); document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); if (root.parentNode) root.parentNode.removeChild(root); }
      };
      root.setAttribute('data-state', state);
      step(0); draw();
      return api;
    };
  })();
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
      + '.obj{display:flex;gap:10px;align-items:flex-start;margin:0 0 14px}.obav{flex:none;position:relative;margin-top:2px}'
      /* the globe (11 Dec): a navy disc, its canvas spilling a soft glow past the edge; k = an answer, b = the finish burst (transform only) */
      + '.obgl{position:relative;border-radius:50%;background:radial-gradient(circle at 50% 42%,#2c5994 0,#1F3D67 52%,#12284a 100%);box-shadow:0 6px 18px rgba(15,36,64,.28),inset 0 0 0 1px rgba(35,197,226,.35);will-change:transform}'
      + '.obgl canvas{position:absolute;pointer-events:none}.obgl.k{animation:obgk .5s cubic-bezier(.2,.8,.3,1)}.obgl.b{animation:obgb 1s cubic-bezier(.2,.8,.3,1)}'
      + '@keyframes obgk{0%{transform:scale(1)}30%{transform:scale(1.08)}100%{transform:scale(1)}}@keyframes obgb{0%{transform:scale(1)}22%{transform:scale(1.14)}55%{transform:scale(.97)}100%{transform:scale(1)}}'
      + '.obhero{display:flex;flex-direction:column;align-items:center;margin:14px 0 18px}.obhero .obst{margin-top:26px;min-height:58px;text-align:center}'
      + '.obst p{margin:0;font-weight:800;color:#1F3D67;font-size:17px}.obst p.sw{animation:obsw .45s ease-out}.obst small{display:block;margin-top:4px;color:#4a5d75;font-size:13.5px}'
      + '.obst .pv{display:inline-block;background:#23C5E2;color:#0f2440;font-weight:800;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;border-radius:999px;padding:3px 10px;margin-bottom:8px}'
      + '@keyframes obsw{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}'
      + '.obinf{animation:obinf .34s cubic-bezier(.2,.8,.3,1)}.obinb{animation:obinb .34s cubic-bezier(.2,.8,.3,1)}'
      + '@keyframes obinf{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}@keyframes obinb{from{opacity:0;transform:translateX(-28px)}to{opacity:1;transform:none}}@keyframes obfade{from{opacity:0}to{opacity:1}}'
      + '.obchips button{transition:transform .12s}.obchips button:active{transform:scale(.96)}.obchips button.pop{animation:obpop .32s cubic-bezier(.2,.8,.3,1)}@keyframes obpop{0%{transform:scale(.92)}55%{transform:scale(1.05)}100%{transform:scale(1)}}'
      + '.obup.new{animation:obupin .4s cubic-bezier(.2,.8,.3,1)}@keyframes obupin{from{opacity:0;transform:scale(.8)}to{opacity:1;transform:none}}'
      + '@media (prefers-reduced-motion:reduce){.obgl.k,.obgl.b,.obchips button.pop,.obup.new{animation:none}.obchips button{transition:none}.obchips button:active{transform:none}.obinf,.obinb,.obst p.sw{animation:obfade .2s ease-out}.obbar i{transition:none}}'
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
      + '@media (min-width:900px){.obq h2{font-size:23px}.obw{padding-top:28px}}'
      /* 14 Dec 2026 (Matthew: "Make sure that everything weve done built and run works well on phone and tablet"): a row's Remove is 40px tall to tap */
      + '@media (pointer:coarse){.obrow h4 button{min-height:40px;padding:0 4px 0 12px;margin:-8px 0}}';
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
      + '<div class="obw' + slide() + '" id="obw">' + body + '<div class="oberr" id="oberr"></div></div>' + (foot ? '<div class="obfoot"><div class="r">' + foot + '</div></div>' : '');
    O.el.innerHTML = h; O.el.scrollTop = 0; placeGlobes(pct);
  }
  /* 11 Dec: a gentle slide between questions (forward from the right, Back from the left); a redraw of the same screen (a chip tap) stays put */
  function slide() { var was = O.shown; O.shown = O.step; if (was === O.step) return ''; return O.step < (was == null ? -9 : was) && O.step > 0 ? ' obinb' : ' obinf'; }
  /* the globes: one big (greeting, the build), one small (beside each question); made once, moved into each new screen, so they keep turning */
  function globeOf(k) {
    if (!O.g[k]) { var ph = window.innerWidth < 600; O.g[k] = Globe(k === 'big' ? (ph ? 148 : 200) : (ph ? 60 : 76)); }
    return O.g[k];
  }
  function placeGlobes(pct) {
    O.cur = null;
    Array.prototype.forEach.call(O.el.querySelectorAll('[data-globe]'), function (ph) {
      var g = globeOf(ph.getAttribute('data-globe')); ph.appendChild(g.el); g.attach(); O.cur = g;
      if (O.step > 0 && O.step <= O.qs.length + 1) { g.setState('idle'); g.setProgress(pct / 100); } else if (O.step <= 0) { g.setState('idle'); g.setProgress(null); }
    });
  }
  function kick(v) { if (O.cur) O.cur.kick(v); }
  var AV = '<div class="obav" data-globe="small"></div>';
  function chips(list, sel, attrs) { return '<div class="obchips" role="group">' + list.map(function (c) { return '<button type="button" ' + attrs + ' data-v="' + esc(c) + '" aria-pressed="' + (sel.indexOf(c) >= 0) + '">' + esc(c) + '</button>'; }).join('') + '</div>'; }
  function own(qid, key, val, ph, big) {
    var open = (val || '').trim() !== '';
    return '<details class="obown"' + (open ? ' open' : '') + '><summary>&#9998; Type my own</summary><textarea' + (big ? ' class="big"' : '') + ' data-own="' + qid + '|' + key + '" placeholder="' + esc(ph || 'Type it your way') + '">' + esc(val) + '</textarea></details>';
  }
  function greet() {
    O.step = 0;
    var g = String(O.st.greeting || '').split('\n').map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
    shell('<div class="obhero"><div data-globe="big"></div></div><div class="obj"><div class="obq obgreet" id="obgreet">' + g + '</div></div>',
      '<button type="button" class="oblater" data-ob="close">Maybe later</button><button type="button" class="obgo" data-ob="start">Let\'s start</button>', 'Welcome');
  }
  function show(i) {
    O.step = i; var Q = O.qs[i - 1]; if (!Q) return review();
    var h = '<div class="obsec">' + esc(Q.sec) + '</div><div class="obj">' + AV + '<div class="obq"><h2 id="obh">' + esc(Q.q) + '</h2>' + (Q.hint ? '<p>' + esc(Q.hint) + '</p>' : '') + '</div></div>';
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
        + '<div class="obups">' + mine.map(function (u) { return '<div class="obup" data-id="' + esc(u.id) + '" style="' + (u.type === 'image' ? 'background-image:url(\'' + esc(fileUrl(u.id, true)) + '\')' : '') + '">' + (u.type === 'video' ? '&#9654; Video' : '') + '<button type="button" data-del="' + esc(u.id) + '" aria-label="Remove">&times;</button>' + (u.name ? '<em>' + esc(u.name) + '</em>' : '') + '</div>'; }).join('') + '</div>';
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
    var h = '<div class="obj">' + AV + '<div class="obq"><h2>Here\'s what I heard</h2><p>Tap Change on anything. When it looks right, I\'ll ' + (O.st.done && !O.pv ? 'save your brand guide.' : 'build your calendar as drafts.') + '</p></div></div><div class="obsum" id="obreview">';
    O.qs.forEach(function (Q, i) { var t = say(Q); h += '<div class="obans"><button type="button" data-goto="' + (i + 1) + '">Change</button><b>' + esc(Q.q) + '</b><span>' + (t ? esc(t) : '<i style="color:#8293a8">No answer</i>') + '</span></div>'; });
    shell(h + '</div>', '<button type="button" class="obback" data-ob="back">Back</button><button type="button" class="obgo" data-ob="finish">' + (O.st.done && !O.pv ? 'Save my brand guide' : 'Build my calendar') + '</button>', 'Review');
  }
  function doneScreen(r) {
    O.step = O.qs.length + 2; var p = r.plan || { counts: {}, items: [] }, c = p.counts || {};
    var first = (O.st.greeting || '').match(/^Hi ([^,]+)/); first = first ? first[1] : '';
    var lead = O.pv ? 'Preview finished. In the live version this is where I would start building. Nothing was built and nobody else saw it.'
      : r.first ? 'Thank you' + (first ? ', ' + first : '') + '. I\'m building your calendar now. It takes a little while; I\'ll write in your J.A.R.V.I.S. chat when the drafts are in.'
      : 'Saved. I\'ll follow your updated brand guide in every post from here on.';
    var building = !!(O.pv || (r.first && r.ticket));
    var h = (building ? '<div class="obhero"><div data-globe="big"></div><div class="obst">' + (O.pv ? '<span class="pv">Preview: nothing is being built</span>' : '') + '<p id="obstat" role="status" aria-live="polite">' + esc(LINES[0]) + '</p><small id="obstat2"></small></div></div>' : '')
      + '<div class="obj">' + (building ? '' : AV) + '<div class="obq" id="obdone"><h2>' + (O.pv ? 'That\'s the whole flow' : r.first ? 'All set' : 'Brand guide saved') + '</h2><p>' + esc(lead) + '</p></div></div>';
    if (r.first || O.pv) h += '<div class="obsum"><h3>Your first build</h3><div class="g"><div><span class="n">' + (c.regular || 0) + '</span><small>regular posts, next 4 weeks</small></div><div><span class="n">' + (c.series || 0) + '</span><small>series posts</small></div><div><span class="n">' + (c.event || 0) + '</span><small>event posts</small></div></div>'
      + '<p class="obnote">' + esc(p.perWeek + ' a week on ' + (p.days || []).join(', ') + (p.last ? ', planned through ' + p.last : '') + '. Everything arrives as a draft: nothing goes out until you approve it, and you can change or delete anything.') + '</p>'
      + ((p.notes || []).length ? '<p class="obnote">' + esc(p.notes.join('. ')) + '.</p>' : '') + '</div>';
    shell(h, '<button type="button" class="obgo" data-ob="close">Open my calendar</button>', 'Done');
    if (building) buildWatch(r); else if (O.cur) O.cur.setProgress(1);
  }
  /* ---- the build screen (11 Dec): the big globe spins up while J.A.R.V.I.S. works. Tied to the real build: the conversation's status
     (jvlist: new, working, answered, matthew) and the drafts it has made so far (posts from "onboard:" slots, out of the plan's slots).
     "Ready" and the burst only when the conversation is really answered. Matthew's preview plays a short simulation, marked as one, and
     never asks the server for anything (a preview never builds). ---- */
  var LINES = ['Learning your style\u2026', 'Reading your photos\u2026', 'Planning your posts\u2026', 'Building your calendar\u2026'];
  function buildWatch(r) {
    var g = O.cur, total = ((r.plan || {}).items || []).length, B = O.B = { i: 0, made: 0, total: total, over: false, cid: null, t0: Date.now() };
    function live() { return O.B === B && !B.over && O.el && !O.el.hidden && O.step === O.qs.length + 2; }
    function line(txt, sub) {
      var p = $('obstat'), s2 = $('obstat2'); if (!p) return;
      if (p.textContent !== txt) { p.textContent = txt; p.classList.remove('sw'); void p.offsetWidth; p.classList.add('sw'); }
      if (s2 && s2.textContent !== (sub || '')) s2.textContent = sub || '';
    }
    function counted() { return B.total ? B.made + ' of ' + B.total + ' drafts made' : ''; }
    function finish(ok, extra) {
      B.over = true; clearInterval(B.lt); clearTimeout(B.pt);
      if (!g) return;
      g.setState('idle'); if (ok) { g.setProgress(1); g.burst(); }
      line(ok ? (O.pv ? 'Preview finished' : 'Your drafts are ready') : 'J.A.R.V.I.S. passed a question to Matthew', extra);
    }
    g.setState('think'); g.setProgress(null); g.kick(1);
    /* the lines: one every 2.8 s through the first three, then "Building your calendar" once drafts appear (or the preview gets there) */
    B.lt = setInterval(function () {
      if (!live()) { clearInterval(B.lt); return; }
      if (B.i < 2) { B.i++; line(LINES[B.i]); g.kick(0.5); }
    }, O.pv ? 2200 : 2800);
    function made(n) {
      if (n <= B.made) return; B.made = n;
      if (B.i < 3) B.i = 3;
      line(LINES[3], counted()); if (B.total) g.setProgress(Math.min(1, n / B.total)); g.kick(0.6);
    }
    if (O.pv) {   /* the preview's simulation: nothing on the server is asked or changed */
      var k = 0, stepN = Math.max(1, Math.ceil(total / 10));
      B.pt = setTimeout(function tick() {
        if (!live()) return;
        if (!total || k >= total) { finish(true, 'In the live version her drafts would be ready here. Nothing was built.'); return; }
        k = Math.min(total, k + stepN); made(k); B.pt = setTimeout(tick, 520);
      }, 6800);
      return;
    }
    function poll() {
      if (!live()) return;
      if (Date.now() - B.t0 > 45 * 60000) { line(LINES[Math.min(B.i, 3)], 'Still working. I\'ll write in your J.A.R.V.I.S. chat when the drafts are in.'); return; }
      var pr = B.cid ? Promise.resolve(B.cid) : O.api('data').then(function (j) { var cs = j.clients || [], c = cs.filter(function (x) { return x.name === O.st.company; })[0] || (cs.length === 1 ? cs[0] : null); return (B.cid = c ? c.id : ''); });
      pr.then(function (cid) {
        return Promise.all([O.api('jvlist'), cid ? O.api('data', null, '&client=' + encodeURIComponent(cid)) : null]);
      }).then(function (res) {
        if (!live()) return;
        var tk = ((res[0] || {}).tickets || []).filter(function (x) { return x.id === r.ticket; })[0];
        if (res[1]) { var n = (res[1].posts || []).filter(function (p) { return /^onboard:/.test(p.src || ''); }).length; if (B.base == null) B.base = n; made(n - B.base); }   /* only the drafts made since Finish */
        if (tk && (tk.status === 'answered' || tk.status === 'closed')) { finish(true, B.made ? B.made + ' draft' + (B.made === 1 ? ' is' : 's are') + ' in your calendar. Nothing goes out until you approve it.' : 'Open your calendar to see them.'); return; }
        if (tk && tk.status === 'matthew') { finish(false, B.made ? B.made + ' draft' + (B.made === 1 ? ' is' : 's are') + ' in your calendar so far.' : ''); return; }
        B.pt = setTimeout(poll, O.pollMs || 6000);
      }).catch(function () { if (live()) B.pt = setTimeout(poll, 15000); });
    }
    B.pt = setTimeout(poll, 1500);
  }
  /* the "Brand guide" screen from the menu: her answers (Change any), or for Matthew: Cammie's answers read only + Preview */
  function guideScreen() {
    O.step = -1;
    var who = O.st.mine ? 'Your brand guide' : (O.pv ? 'Your preview' : 'Brand guide' + (O.st.for && O.st.for.length ? ': ' + O.st.for.join(', ') : ''));
    var h = '<div class="obj">' + AV + '<div class="obq"><h2>' + esc(who) + '</h2><p>' + (O.st.mine ? 'Change any answer; I\'ll follow it in every post from here on.' : O.st.admin && !O.pv ? (O.st.on ? 'The interview is switched ON for ' + esc((O.st.for || []).join(', ')) + '. ' : 'The interview is switched OFF: nobody sees it. ') + (O.st.done ? 'Finished.' : O.st.started ? 'Started, not finished.' : 'Not started yet.') : '') + '</p></div></div>';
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
    /* 15 Dec (Cammie: "select multiple, hit Open, nothing happens"): something shows the moment files are picked, every file that does not go in
       is listed beside the box with the reason (it used to be one red line at the foot of the page, each overwriting the last), and each one is
       reported to the server log so Matthew can see why. */
    var lim = O.st.limits || {}, list = Array.prototype.slice.call(files), prog = $('obprog-' + kind), i = 0, bad = [], good = 0;
    if (prog) { prog.className = 'obnote'; prog.textContent = 'Getting ' + list.length + ' file' + (list.length === 1 ? '' : 's') + ' ready\u2026'; }
    function miss(f, why) {
      bad.push((f.name || 'A file') + ': ' + why);
      try { var r = new FormData(); r.append('kind', kind); r.append('name', f.name || ''); r.append('size', String(f.size || 0)); r.append('type', f.type || ''); r.append('why', why); if (O.pv) r.append('preview', '1');
        var y = new XMLHttpRequest(); y.open('POST', 'api/cal.php?action=obupmiss'); y.setRequestHeader('X-PC', '1'); y.withCredentials = true; y.send(r); } catch (e) {}
    }
    function one() {
      if (i >= list.length) {
        show(O.step);
        O.fresh.forEach(function (id) { var t = [].filter.call(O.el.querySelectorAll('.obup[data-id]'), function (x) { return x.getAttribute('data-id') === id; })[0]; if (t) t.classList.add('new'); }); O.fresh = [];
        var p2 = $('obprog-' + kind);
        if (p2 && bad.length) { p2.className = 'obnote oberr'; p2.innerHTML = esc((good ? good + ' uploaded. ' : '') + bad.length + ' did not go in:') + '<br>' + bad.map(esc).join('<br>'); }
        else if (p2 && good) p2.textContent = good + ' uploaded.';
        return;
      }
      var f = list[i++], vid = /^video\//.test(f.type) || /\.(mov|mp4|m4v)$/i.test(f.name);
      /* 15 Dec: iPhone HEIC photos go up too; the server turns them into JPEGs */
      if (lim.video && f.size > (vid ? lim.video : lim.image)) { miss(f, 'too big (' + Math.round(f.size / 1048576) + ' MB; up to ' + Math.round((vid ? lim.video : lim.image) / 1048576) + ' MB). ' + (vid ? 'Trim it or send a shorter clip.' : 'Save it smaller.')); return one(); }
      if (prog) prog.textContent = 'Uploading ' + i + ' of ' + list.length + '\u2026';
      var fd = new FormData(); fd.append('kind', kind); fd.append('file', f, f.name); if (O.pv) fd.append('preview', '1');
      var x = new XMLHttpRequest(); x.open('POST', 'api/cal.php?action=obupload'); x.setRequestHeader('X-PC', '1'); x.withCredentials = true;
      x.upload.onprogress = function (e) { if (prog && e.lengthComputable) prog.textContent = 'Uploading ' + i + ' of ' + list.length + ': ' + Math.round(100 * e.loaded / e.total) + '%'; };
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText); } catch (e) {} if (j.ok) { good++; O.ups.push(j.upload); O.fresh.push(j.upload.id); if (O.cur) O.cur.swirl(); } else bad.push((f.name || 'A file') + ': ' + (j.error || (x.status === 413 ? 'too big to send from here.' : 'did not upload (' + x.status + ').'))); one(); };
      /* 15 Dec (Cammie: "1 did not go in. Check connection", her connection fine): a dropped request is tried once more by itself, and if it
         drops again it is logged on the server like every other refusal, so the reason is never a guess */
      x.onerror = function () { if (!f._pcRetry) { f._pcRetry = 1; i--; if (prog) prog.textContent = 'Trying ' + (f.name || 'that file') + ' again\u2026'; setTimeout(one, 1500); return; }
        miss(f, 'the upload was cut off before it finished. Try it again in a moment.'); one(); };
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
  /* 11 Dec: an answer tapped: the chip pops (if it is now picked) and the globe gives a quick spin */
  function picked(attr, key, v) {
    var hit = [].filter.call(O.el.querySelectorAll('[' + attr + ']'), function (x) { return x.getAttribute(attr) === key && x.getAttribute('data-v') === v && x.getAttribute('aria-pressed') === 'true'; })[0];
    if (hit && !reducedMotion()) hit.classList.add('pop');
    kick(hit ? 0.85 : 0.4);
  }
  function onClick(e) {
    var b = e.target.closest('button,[data-goto]'); if (!b || !O.el.contains(b)) return;
    var a = b.getAttribute('data-ob'), Q = O.qs[O.step - 1];
    if (b.hasAttribute('data-chip')) {
      var k = b.getAttribute('data-chip').split('|'), p = part(k[0], k[1]), v = b.getAttribute('data-v'), max = +k[2], i = p.picks.indexOf(v);
      if (i >= 0) p.picks.splice(i, 1); else { if (max === 1) p.picks = [v]; else if (p.picks.length < max) p.picks.push(v); else { toastErr('Pick up to ' + max + '. Untap one first.'); return; } }
      readOwn(); show(O.step); picked('data-chip', b.getAttribute('data-chip'), v); return;
    }
    if (b.hasAttribute('data-per')) {
      var pl = b.getAttribute('data-per'), pp = part(Q.id, 'a'), x = pp.per[pl], vv = b.getAttribute('data-v');
      x.picks = x.picks[0] === vv ? [] : [vv]; readOwn(); show(O.step); picked('data-per', pl, vv); return;
    }
    if (b.hasAttribute('data-rf')) {
      readOwn(); var f = b.getAttribute('data-rf').split('|'), rr = part(Q.id, 'rows')[f[0]][+f[1]], val = b.getAttribute('data-v');
      if (f[2] === 'kind') { rr.kind = rr.kind === val ? '' : val; if (!rr.name || Q.parts[0].events.indexOf(rr.name) >= 0) rr.name = rr.kind; }
      else rr[f[2]] = rr[f[2]] === val ? '' : val;
      show(O.step); picked('data-rf', b.getAttribute('data-rf'), val); return;
    }
    if (b.hasAttribute('data-rowadd')) { readOwn(); var w = b.getAttribute('data-rowadd'), pr = part(Q.id, 'rows'); pr[w] = pr[w] || []; if (pr[w].length >= 20) return; pr[w].push(w === 'series' ? { name: '', often: 'Every week', day: '', start: '', end: '' } : { kind: '', name: '', date: '', ahead: '2' }); show(O.step); kick(0.6); return; }
    if (b.hasAttribute('data-rowdel')) { readOwn(); var d = b.getAttribute('data-rowdel').split('|'); part(Q.id, 'rows')[d[0]].splice(+d[1], 1); show(O.step); return; }
    if (b.hasAttribute('data-del')) { var id = b.getAttribute('data-del'); O.api('obdel', { id: id, preview: O.pv }).then(function () { O.ups = O.ups.filter(function (u) { return u.id !== id; }); show(O.step); }).catch(function (er) { toastErr(er.message); }); return; }
    if (b.hasAttribute('data-goto')) { if (O.step > 0) readOwn(); show(+b.getAttribute('data-goto')); return; }
    if (a === 'close') { if (O.step > 0 && O.step <= O.qs.length) readOwn(); var later = O.step >= 0 && O.step <= O.qs.length && !O.st.done; (later ? save({ later: true }) : Promise.resolve()).then(close); return; }
    if (a === 'start' || a === 'resume') { var s0 = O.st.step || 1; if (a === 'start') save(); if (s0 > O.qs.length) review(); else show(Math.max(1, s0)); kick(1); return; }
    if (a === 'review') { review(); return; }
    if (a === 'preview') { openPreview(); return; }
    if (a === 'next') { readOwn(); var nx = O.step + 1; O.step = nx; save(); show(nx); kick(1); return; }
    if (a === 'back') { if (O.step > 0 && O.step <= O.qs.length) readOwn(); var pv = O.step - 1; O.step = Math.max(0, pv); save(); if (pv <= 0) greet(); else show(pv); return; }
    if (a === 'finish') {
      if (O.busy) return; O.busy = 1; b.disabled = true; b.textContent = 'Saving...';
      save().then(function () { return O.api('obfinish', { preview: O.pv }); }).then(function (r) { O.busy = 0; O.st.done = 1; doneScreen(r); })
        .catch(function (er) { O.busy = 0; b.disabled = false; b.textContent = 'Try again'; toastErr(er.message); });
    }
  }
  function onInput(e) { var t = e.target; if (!t.matches || !t.matches('textarea,input[type=text]')) return; var n = Date.now(); if (n - O.typed > 700) { O.typed = n; kick(0.35); } }
  function onChange(e) { var t = e.target; if (t.matches && t.matches('input[type=file][data-up]') && t.files && t.files.length) { readOwn(); upload(t.getAttribute('data-up'), t.files); t.value = ''; } }
  function open() {
    css(); if (!O.el) { O.el = document.createElement('div'); O.el.className = 'ob'; O.el.id = 'ob'; O.el.setAttribute('role', 'dialog'); O.el.setAttribute('aria-modal', 'true'); O.el.addEventListener('click', onClick); O.el.addEventListener('change', onChange); O.el.addEventListener('input', onInput); document.body.appendChild(O.el); }
    O.el.hidden = false; document.body.style.overflow = 'hidden'; O.shown = null;
  }
  function close() { O.B = null; if (O.el) O.el.hidden = true; document.body.style.overflow = ''; if (O.onClose) O.onClose(); }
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
    reset: function () { O.B = null; Object.keys(O.g).forEach(function (k) { O.g[k].destroy(); }); O.g = {}; O.cur = null; if (O.el) { O.el.remove(); O.el = null; } document.body.style.overflow = ''; O.st = null; O.ans = {}; O.ups = []; O.pv = false; }
  };
})();
