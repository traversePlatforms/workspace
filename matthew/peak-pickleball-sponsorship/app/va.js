/* See someone's home, inside their apps (13 Dec 2026, Matthew: "build in an options so that I can click on apps in their homepage so i can
   see what they see inside the apps incase i need to remove or add stuff").
   The Peak home keeps the person Matthew is looking through in this tab (sessionStorage peakhome.viewas). On a Peak app page (QR codes, Peak
   numbers, Review replies, Tours, the Design studio) this script, loaded before the page's own, adds X-View-As to every call to the desk
   (api/desk.php), so the desk answers as them: their tabs, their scope. The desk honours the header on Matthew's own sign-in only and refuses
   every change while it is there (409, look only), so nothing here can act as them. A cyan bar on top says whose it is, with Back to their
   home and Exit (back to Matthew's own view). Nothing is stored but the one sessionStorage key the home already keeps. */
(function () {
  'use strict';
  var KEY = 'peakhome.viewas', va = '';
  try { va = sessionStorage.getItem(KEY) || ''; } catch (e) {}
  if (!va || !window.fetch) return;
  window.__peakViewAs = va;
  var f0 = window.fetch;
  var desk = function (u) { try { var x = new URL(String(u && u.url ? u.url : u), location.href); return x.origin === location.origin && /\/api\/desk\.php$/.test(x.pathname); } catch (e) { return false; } };
  window.fetch = function (u, o) {
    if (!desk(u)) return f0.apply(this, arguments);
    o = o ? Object.assign({}, o) : {};
    var h = {}; if (o.headers) { if (typeof Headers !== 'undefined' && o.headers instanceof Headers) o.headers.forEach(function (v, k) { h[k] = v; }); else Object.keys(o.headers).forEach(function (k) { h[k] = o.headers[k]; }); }
    h['X-View-As'] = va; o.headers = h;
    return f0.call(this, u, o);
  };
  var APP = { qr: 'QR codes', numbers: 'Peak numbers', reviews: 'Review replies', tours: 'Tours', design: 'Design studio' };
  var seg = (location.pathname.match(/\/([a-z]+)\/(?:index\.html)?$/) || [])[1] || '';
  var first = va.split(' ')[0];
  function bar() {
    if (document.getElementById('pkvabar')) return;
    var b = document.createElement('div'); b.id = 'pkvabar'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:sticky;top:0;z-index:1000;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 12px 8px 16px;background:#23C5E2;color:#1F3D67;font:700 14px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif';
    var s = document.createElement('span'); s.style.cssText = 'flex:1;min-width:0'; s.textContent = 'Viewing ' + va + '’s ' + (APP[seg] || 'app') + ' — look only'; b.appendChild(s);
    var bs = 'flex:none;min-height:36px;padding:0 14px;border-radius:999px;border:0;background:#1F3D67;color:#fff;font:700 14px system-ui,-apple-system,"Segoe UI",sans-serif;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer';
    var a = document.createElement('a'); a.href = '../home/'; a.textContent = 'Back to ' + first + '’s home'; a.style.cssText = bs; b.appendChild(a);
    var x = document.createElement('button'); x.type = 'button'; x.id = 'pkvaexit'; x.textContent = 'Exit'; x.style.cssText = bs;
    x.addEventListener('click', function () { try { sessionStorage.removeItem(KEY); sessionStorage.removeItem('peakhome.vaapp'); } catch (e) {} location.reload(); });
    b.appendChild(x); document.body.insertBefore(b, document.body.firstChild);
    document.title = first + '’s ' + (APP[seg] || document.title) + ' (look only)';
  }
  if (document.body) bar(); else document.addEventListener('DOMContentLoaded', bar);
})();
