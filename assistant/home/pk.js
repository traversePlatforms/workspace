/* "Sign in with Face ID / fingerprint" on any of Matthew's app sign-in screens on this site (12 Dec 2026, Matthew: "I want to minimize sign in
   efforts across the board"). Served at /home-bb5624/pk.js. The passkeys and the check live with the Traverse home (api/passkey.php,
   owner-signin/passkey.php beside public_html); a sign-in here sets the same cookie the home's Sign-in page sets, so every one of his apps
   opens. The button shows only on a browser that has set up or used one of his passkeys (localStorage tv.pk, set by the home's Sign-in page
   and here), so the staff who share these sign-in screens never see it; codes keep working as before.
     <div id="tvpk"></div><script src="/home-bb5624/pk.js" data-mount="tvpk"></script>     mounts a button; on success the page reloads
     TVPasskey.mount(elementOrId, onDone, { always })                                        the same from a script (onDone: default reload;
                                                                                             always: show it on any browser, for an app only he uses)
     TVPasskey.signIn() -> Promise                                                           the sign-in alone (rejects with { msg }) */
(function () {
  'use strict';
  if (window.TVPasskey) return;
  var API = '/home-bb5624/api/passkey.php';
  var can = !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.get);
  function b2u(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function u2b(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), a = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) a[i] = r.charCodeAt(i); return a.buffer; }
  function post(a, body) {
    return fetch(API + '?a=' + a, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-PK': '1' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'No answer (' + r.status + ').' }; }); });
  }
  function signIn() {
    if (!can) return Promise.reject({ msg: 'This browser cannot use Face ID / fingerprint sign-in.' });
    return post('authopts').then(function (j) {
      if (!j.ok) throw { msg: j.error || 'Not available.' };
      var o = j.options; o.challenge = u2b(o.challenge); o.allowCredentials = (o.allowCredentials || []).map(function (c) { return { type: c.type, id: u2b(c.id) }; });
      return navigator.credentials.get({ publicKey: o });
    }).then(function (c) {
      var r = c.response;
      return post('authdone', { id: c.id, clientDataJSON: b2u(r.clientDataJSON), authenticatorData: b2u(r.authenticatorData), signature: b2u(r.signature) });
    }).then(function (j) { if (!j.ok) throw { msg: j.error || 'That did not work.' }; try { localStorage.setItem('tv.pk', '1'); } catch (e) {} return j; }, function (e) {
      if (e && e.msg) throw e;
      throw { msg: e && e.name === 'NotAllowedError' ? 'Cancelled or timed out. Try again.' : 'That did not work' + (e && e.name ? ' (' + e.name + ')' : '') + '.' };
    });
  }
  function mount(box, onDone, opt) {
    if (typeof box === 'string') box = document.getElementById(box);
    if (!box || !can || box.getAttribute('data-tvpk')) return;
    var mine = null; try { mine = localStorage.getItem('tv.pk'); } catch (e) {} if (mine !== '1' && !(opt && opt.always)) return;   /* always: an app that is his alone (J.A.R.V.I.S.) */
    box.setAttribute('data-tvpk', '1');
    fetch(API + '?a=state', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (s) {
      if (!s || !s.ok || !s.any) return;
      var b = document.createElement('button'), m = document.createElement('div');
      b.type = 'button'; b.className = 'tvpk-btn'; b.textContent = 'Sign in with Face ID / fingerprint';
      b.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;margin:12px 0 0;padding:0 16px;border-radius:12px;border:1.5px solid currentColor;background:transparent;color:inherit;font:700 15px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer';
      m.setAttribute('role', 'status'); m.style.cssText = 'margin-top:8px;font-size:13px;min-height:1em;text-align:center';
      b.addEventListener('click', function () {
        b.disabled = true; m.textContent = '';
        signIn().then(function () { m.textContent = 'Signed in.'; if (typeof onDone === 'function') onDone(); else location.reload(); },
          function (e) { b.disabled = false; m.textContent = (e && e.msg) || 'That did not work.'; });
      });
      box.appendChild(b); box.appendChild(m);
    }).catch(function () {});
  }
  window.TVPasskey = { signIn: signIn, mount: mount, can: can };
  var me = document.currentScript; var id = me && me.getAttribute('data-mount');
  if (id) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(id); }); else mount(id); }
})();
