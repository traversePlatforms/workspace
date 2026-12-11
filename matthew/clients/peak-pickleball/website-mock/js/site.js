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
  // No JS: it keeps "Open 7 days a week". Holiday hours are not known yet (Tyler), so this follows the normal week.
  var uh = document.getElementById("util-hours");
  if (uh && window.Intl) {
    try {
      var parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(new Date());
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; return ""; };
      var wd = get("weekday"), weekend = wd === "Sat" || wd === "Sun";
      var span = weekend ? uh.getAttribute("data-weekend") : uh.getAttribute("data-weekday");
      var toMin = function (t) { var m = /(\d+):(\d+)(am|pm)/.exec(t); if (!m) return null; var h = +m[1] % 12 + (m[3] === "pm" ? 12 : 0); return h * 60 + +m[2]; };
      var se = span.split("-"), a = toMin(se[0]), z = toMin(se[1]), now = (+get("hour") % 24) * 60 + +get("minute");
      var txt = uh.querySelector("span");
      txt.innerHTML = "Open today <b>" + span.replace("-", "&ndash;") + "</b>" + (a !== null && z !== null ? (now >= a && now < z ? " <span class=\"open-now\">Open now</span>" : " <span class=\"closed-now\">Closed now</span>") : "");
    } catch (e) {}
  }

  // 11 Dec 2026: dated events hide themselves the day after they end (data-ends="YYYY-MM-DD"), so Home and Events never show a past event.
  // If every one has passed, the list's wrapper gets .all-past and its "no events" note shows. The real site pulls these from CourtReserve.
  var today = new Date(); var ymd = today.getFullYear() + "-" + ("0" + (today.getMonth() + 1)).slice(-2) + "-" + ("0" + today.getDate()).slice(-2);
  Array.prototype.forEach.call(document.querySelectorAll("[data-events]"), function (wrap) {
    var items = wrap.querySelectorAll("[data-ends]"), left = 0;
    Array.prototype.forEach.call(items, function (it) { if (it.getAttribute("data-ends") < ymd) it.hidden = true; else left++; });
    if (items.length && !left) wrap.classList.add("all-past");
  });
})();
