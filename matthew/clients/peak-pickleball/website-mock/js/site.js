/* Peak website mock: phone menu, mock forms, and the "coming in the full build" page title. No libraries. */
(function () {
  var body = document.body;
  var btn = document.querySelector('.menu-btn');
  if (btn) {
    btn.addEventListener('click', function () {
      var open = body.classList.toggle('menu-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && body.classList.contains('menu-open')) { body.classList.remove('menu-open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
    });
  }

  // Mock forms: nothing is sent. In the full build each form is a Ninja Form that saves the entry,
  // emails the inbox named in data-inbox and confirms to the sender.
  Array.prototype.forEach.call(document.querySelectorAll('form[data-mock]'), function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      f.classList.add('sent');
      var d = f.querySelector('.form-done');
      if (d) { d.setAttribute('tabindex', '-1'); d.focus(); }
    });
  });

  // coming-soon.html?p=Name shows which page was clicked
  var slot = document.getElementById('soon-name');
  if (slot) {
    var m = /[?&]p=([^&]+)/.exec(location.search);
    if (m) {
      var name = decodeURIComponent(m[1].replace(/\+/g, ' ')).replace(/[<>]/g, '').slice(0, 60);
      slot.textContent = name;
      document.title = name + ' | Peak Pickleball (draft mock)';
    }
  }

  // 11 Dec 2026: utility bar shows today's hours (Colorado time) from the hours in the footer, plus open or closed right now.
  // No JS: it keeps "Open 7 days a week".
  // 14 Dec 2026 (Tyler): Mon-Sat 7am-9pm, Sunday 7am-8pm (data-sunday). Holidays: 24 Dec open until 1pm, 25 Dec closed, 1 Jan regular hours.
  // 31 Dec is not answered yet, so it follows the normal week.
  var HOLIDAYS = { "12-24": "7:00am-1:00pm", "12-25": "closed" };
  var uh = document.getElementById("util-hours");
  if (uh && window.Intl) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", weekday: "short", month: "2-digit", day: "2-digit", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date());
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ""; };
      var wd = get("weekday"), hol = HOLIDAYS[get("month") + "-" + get("day")];
      var span = hol || (wd === "Sun" ? uh.getAttribute("data-sunday") : uh.getAttribute("data-weekday"));
      var txt = uh.querySelector("span");
      var toMin = function (t) { var m = /(\d+):(\d+)(am|pm)/.exec(t); if (!m) return null; var h = +m[1] % 12 + (m[3] === "pm" ? 12 : 0); return h * 60 + +m[2]; };
      var se = span.split("-"), a = toMin(se[0]), z = toMin(se[1]), now = (+get("hour") % 24) * 60 + +get("minute");
      if (span === "closed") txt.innerHTML = "<b>Closed today</b> for Christmas";
      else txt.innerHTML = (hol ? "Holiday hours today " : "Open today ") + "<b>" + span.replace("-", "&ndash;") + "</b>" + (a !== null && z !== null ? (now >= a && now < z ? " <span class=\"open-now\">Open now</span>" : " <span class=\"closed-now\">Closed now</span>") : "");
    } catch (e) {}
  }

  // 11 Dec 2026: dated events hide themselves the day after they end (data-ends="YYYY-MM-DD"), so Home and Events never show a past event.
  // If every one has passed, the list's wrapper gets .all-past and its "no events" note shows. The real site pulls these from CourtReserve.
  var today = new Date(); var ymd = today.getFullYear() + "-" + ("0" + (today.getMonth() + 1)).slice(-2) + "-" + ("0" + today.getDate()).slice(-2);
  Array.prototype.forEach.call(document.querySelectorAll("[data-events]"), function (wrap) {
    var items = wrap.querySelectorAll("[data-ends]"), left = 0;
    // 13 Dec 2026: data-limit="6" shows only the next N that haven't passed (the free-class dates list).
    var limit = parseInt(wrap.getAttribute("data-limit"), 10) || 0;
    Array.prototype.forEach.call(items, function (it) { if (it.getAttribute("data-ends") < ymd || (limit && left >= limit)) it.hidden = true; else left++; });
    if (items.length && !left) wrap.classList.add("all-past");
  });
})();

/* 11 Dec 2026: motion. Reveal on scroll, hero stat count-up, header shadow once scrolled. Skipped entirely under reduced motion. */
(function () {
  var root = document.documentElement;
  if (!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var header = document.querySelector(".site-header");
  if (header) {
    var onScroll = function () { header.classList.toggle("scrolled", window.scrollY > 8); };
    window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
  }
  if (!("IntersectionObserver" in window)) return;
  root.classList.add("anim");

  // Things that rise in: section headings, and every card-like block (staggered within its row).
  var groups = "main .section .sec-head, main .section-tight .sec-head, main .section h2, main .split > *, main .facts";
  var items = ".card, .path, .program, .feat-event, .plan, .tier, .faq details";
  var seen = [];
  Array.prototype.forEach.call(document.querySelectorAll(groups + "," + items), function (el) {
    if (el.closest(".hero") || el.closest(".rv")) return;
    el.classList.add("rv"); seen.push(el);
  });
  // Stagger: siblings that share a parent come in 90 ms apart.
  seen.forEach(function (el) {
    if (!el.matches(items)) return;
    var sibs = Array.prototype.filter.call(el.parentElement.children, function (c) { return c.classList.contains("rv"); });
    var i = sibs.indexOf(el); if (i > 0) el.style.setProperty("--d", Math.min(i, 6) * 0.09 + "s");
  });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  seen.forEach(function (el) {
    // Anything already on screen at load shows at once rather than waiting.
    var r = el.getBoundingClientRect(); if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("in"); else io.observe(el);
  });

  // Hero stats count up from zero (whole numbers count, 4.9 counts in tenths).
  Array.prototype.forEach.call(document.querySelectorAll(".hero-stats dt"), function (dt) {
    var node = dt.firstChild; if (!node || node.nodeType !== 3) return;
    var target = parseFloat(node.nodeValue); if (isNaN(target)) return;
    var dec = (node.nodeValue.split(".")[1] || "").length, start = null, dur = 1100, delay = 450;
    node.nodeValue = (0).toFixed(dec);
    setTimeout(function () {
      var t0 = Date.now(), tick = setInterval(function () {
        var p = Math.min(1, (Date.now() - t0) / dur), v = target * (1 - Math.pow(1 - p, 3));
        node.nodeValue = v.toFixed(dec);
        if (p >= 1) { clearInterval(tick); node.nodeValue = target.toFixed(dec); }
      }, 30);
    }, delay);
  });
})();

/* 11 Dec 2026: memberships filter. Without script the bar stays hidden and every plan shows. */
(function () {
  var bar = document.querySelector(".plan-filter"); if (!bar) return;
  var plans = document.querySelectorAll(".plans .plan[data-group]"), note = document.querySelector(".plan-count");
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  bar.hidden = false;
  bar.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-show]"); if (!b) return;
    var show = b.getAttribute("data-show"), n = 0;
    Array.prototype.forEach.call(bar.querySelectorAll("button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    Array.prototype.forEach.call(plans, function (p, i) {
      var on = show === "all" || p.getAttribute("data-group") === show;
      p.hidden = !on; p.classList.remove("pop-in", "rv"); p.style.removeProperty("--d");
      if (on) { n++; if (!still) { void p.offsetWidth; p.style.animationDelay = (n - 1) * 0.06 + "s"; p.classList.add("pop-in"); } }
    });
    if (note) { note.hidden = show === "all"; note.textContent = n + (n === 1 ? " plan" : " plans") + " shown. Choose All plans to see every one."; }
  });
})();

/* 14 Dec 2026 (Tyler): Monthly / Annual price toggle on Memberships. Without script the toggle stays hidden and monthly prices show.
   Annual is offered on Unlimited and Platinum only (2026 membership guide); other cards say "Billed monthly only". */
(function () {
  var bar = document.querySelector(".bill-toggle"), cards = document.getElementById("plan-cards"), note = document.getElementById("bill-note");
  if (!bar || !cards) return;
  bar.hidden = false;
  bar.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-bill]"); if (!b) return;
    var mode = b.getAttribute("data-bill");
    Array.prototype.forEach.call(bar.querySelectorAll("button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
    cards.setAttribute("data-billing", mode);
    if (note) note.textContent = mode === "annual" ? "Showing yearly prices: pay a year up front and save 5% on Unlimited or Platinum dues." : "Showing monthly prices.";
  });
})();
