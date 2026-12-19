/* Outbox automations (29 Nov 2026): the screens of the approved mock (v2, 24 Nov), wired to api.php. Matthew's own retention product:
   one workspace per client, each with its own brand kit, automations, rules, suppression list and people. NOTHING SENDS: automations run in
   shadow (who they would email), Live is not reachable, and the sending switch is Matthew's alone and refuses until a sender is ready.
   Routes: #/automations[/<id>[/flow|/rules|/stats]], #/edit/<id>/<step>[/cmp], #/approvals[/<id>/<step>] (the side-by-side, 10 Dec 2026), #/results[/<day>], #/settings,
   #/blasts[/<id>], #/bedit/<id> (newsletters, 1 Dec 2026: approved stays approved, nothing sends), #/status (the shadow, day by day) */
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nf = n => n === null || n === undefined ? '<span class="dash">–</span>' : Number(n).toLocaleString('en-US');
const paras = t => String(t || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
const I = {
  eye: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  up: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  down: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg>',
  x: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  grip: '<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.3"/><circle cx="8" cy="2" r="1.3"/><circle cx="2" cy="7" r="1.3"/><circle cx="8" cy="7" r="1.3"/><circle cx="2" cy="12" r="1.3"/><circle cx="8" cy="12" r="1.3"/></svg>',
  lock: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  ok: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  warn: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/></svg>',
  phone: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  desk: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'};

let V = null, WS = '', ME = null;
/* 12 Dec 2026: this code runs inside the one Emails page (../index.php, data-oa="auto/"), beside the Sending tab (../sending.js); its API
   and files stay here in auto/ */
const OA = document.documentElement.dataset.oa || '';
const HAS_SENDING = () => !!window.SV && document.documentElement.dataset.ob === '1';
async function api(action, body, get) {
  const q = new URLSearchParams(Object.assign({action}, get || {}));
  const H = window.OA_VA ? {'X-View-As': window.OA_VA} : {};   /* 13 Dec 2026: See through their eyes (index.php), look only; the server decides */
  const r = await fetch(OA + 'api.php?' + q, body ? {method: 'POST', headers: Object.assign({'Content-Type': 'application/json', 'X-OB': '1'}, H), body: JSON.stringify(body)} : {cache: 'no-store', headers: H});
  const j = await r.json().catch(() => ({ok: false, error: 'The server did not answer.'}));
  if (r.status === 401 && j.signin) { signin(); throw new Error('signin') }
  if (!j.ok) { const e = new Error(j.error || 'That did not work.'); e.j = j; throw e }
  return j;
}
const post = (action, body) => api(action, Object.assign({w: WS}, body));
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3200) }
const fail = e => { if (e.message !== 'signin') toast(e.message) };
const when = ts => ts ? new Date(ts * 1000).toLocaleString('en-US', {timeZone: V ? V.ws.tz : undefined, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : '–';
const fmtH = h => h < 0 ? 'right away' : (h % 12 || 12) + ':00 ' + (h < 12 ? 'am' : 'pm');
const byId = id => V.automations.find(a => a.id === id);
const can = k => !!(V && V.me.can[k]);
const cur = s => s.versions[s.versions.length - 1] || {v: 0, subject: '', pre: '', blocks: []};

/* ---------- sign-in (workspace users; Matthew comes in through Outbox) */
function signin() {
  $('#nav').classList.add('hide'); $('#wsel').closest('.ws').classList.add('hide'); mock('');
  /* one sign-in box for the whole Emails page (12 Dec 2026): a workspace user's code, or Matthew's own code (which signs him in to Sending too) */
  $('#view').innerHTML = '<div class="signin"><h1>' + (OA ? 'Dispatch' : 'Outbox automations') + '</h1><p class="soft">Sign in with your code.</p><input id="code" type="password" autocomplete="current-password" aria-label="Code"><div class="err" id="serr"></div><button class="btn pri" id="go">Sign in</button></div>';
  const go = async () => { try { await api('signin', {code: $('#code').value}); location.reload() } catch (e) { $('#serr').textContent = e.message } };
  $('#go').onclick = go; $('#code').onkeydown = e => { if (e.key === 'Enter') go() }; $('#code').focus();
}
/* the bar above the header says which kind of email the open tab is about */
function mock(r) {
  const b = $('#mockbar') || $('.mockbar'); if (!b) return;
  if (r === 'sending') { const co = document.documentElement.dataset.co;
    b.innerHTML = co === 'traverse' ? '<b>Sending: read only here.</b> These are the emails Traverse\'s own tools send by themselves. The Automations tabs are shadow only: nothing sends there.'
      : co === 'sixfold' ? '<b>Sending:</b> the Sixfold app\'s own emails to Jen\'s customers (read only here, except Change the words). The Automations tabs are shadow only: nothing sends there.'
      : '<b>Sending: these really go out.</b> Peak\'s list blasts, tour confirmations and desk emails. The Automations tabs are shadow only: nothing sends there.'; b.className = 'mockbar live'; return }
  b.className = 'mockbar'; b.innerHTML = r === '' ? '' : '<b>Shadow only: nothing sends.</b> Automations work out who they would email. Sending is switched off in this build and for every workspace.';
}

/* ---------- J.A.R.V.I.S. (2026-12-09, Matthew: "Every application should have access to jarvis"): the blue chat button for every sign-in.
   A view-only sign-in asks (any change goes to Matthew); an editor gets help within an editor's own buttons; the server decides (api.php jv*). */
let jvOn = false;
function jvMount() {
  if (jvOn || !window.JVChat || !ME || window.OA_VA) return; jvOn = true;   /* 13 Dec: no chat while looking through someone's eyes */
  const view = !ME.me.super && ME.workspaces.every(w => w.role === 'viewer');
  JVChat.mount(JVChat.plain(OA + 'api.php', {'X-OB': '1'}, {me: () => ME.me.super ? 'Matthew Sharpe' : ME.me.name, seenKey: 'oa.jvSeen', app: () => document.title,   /* "Dispatch · <company>" (was Emails until 16 Dec), the page's own name */
    dark: () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (!t && !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches)) },
    greeting: view ? 'J.A.R.V.I.S. at your service. Ask me anything about these automations and newsletters. This sign-in is view only, so any change you want I pass to Matthew.'
      : 'J.A.R.V.I.S. at your service. Ask me about these automations and newsletters, or what you want changed. Approving, sending and the on/off switches stay with Matthew.',
    ctx: () => ({screen: 'automations/' + (WS || '') + (location.hash || '')}),
    /* 14 Dec 2026 (Matthew: staff go to J.A.R.V.I.S. first): quick buttons it can answer for anyone here (its look shows each automation's
       state and blanks), and the sign-in brief from their own workspaces (api.php jvbrief) */
    chips: ['What’s waiting for approval?', 'What blanks still need filling?', 'How do the automations work?'], brief: 'jvbrief'}));
}

/* ---------- loading */
async function load(keepView) {
  try {
    if (!ME) { ME = await api('me'); if (!ME.workspaces.length) { if (HAS_SENDING()) { V = null; return route() } $('#view').innerHTML = '<p>No workspace is shared with you yet.</p>'; return } }
    if (!WS) { const h = new URLSearchParams(location.search).get('w'); let s = ''; try { s = localStorage.getItem('oa.ws') || '' } catch (e) {} WS = [h, s].find(x => x && ME.workspaces.some(w => w.id === x)) || ME.workspaces[0].id }
    V = await api('state', null, {w: WS});
    $('#wsel').innerHTML = V.workspaces.map(w => '<option value="' + esc(w.id) + '"' + (w.id === WS ? ' selected' : '') + '>' + esc(w.name) + (w.on ? '' : ' (off)') + '</option>').join('');
    $('#who').innerHTML = '<span>' + esc(V.me.name) + '<small>' + esc(V.me.super ? 'Owner (all workspaces)' : V.me.role === 'viewer' ? 'View only' : V.me.role) + '</small></span><b aria-hidden="true">' + esc(V.me.name.split(/\s+/).map(x => x[0]).join('').slice(0, 2)) + '</b>';
    /* 5 Dec 2026: on the Peak workspace there is a way back to the Peak home screen (a view-only Peak sign-in has no Outbox to go back to) */
    { const pk = WS === 'peak', vw = V.me.role === 'viewer' && !V.me.super; $('#pkhome').hidden = !pk; if (pk) $('#tvhome').hidden = true; else if (window.tvHomeShow) window.tvHomeShow(); const ob = $('#obback'); if (ob) ob.hidden = pk && vw; const lg = document.querySelector('header a.logo'); if (lg) lg.setAttribute('href', pk && vw ? 'https://traverseplatforms.com/peak-desk-28d38d/home/' : OA ? './' : '../') }
    jvMount();
    if (!keepView) route(); else { badge(); if (drId) drDraw() }
  } catch (e) { fail(e); if (!V && window.OA_VA && e.message !== 'signin') $('#view').innerHTML = '<p>' + esc(e.message) + '</p>'; if (!V && HAS_SENDING() && e.message !== 'signin') route() }   /* the Sending tab works even when the automations cannot load */
}
$('#wsel').onchange = e => { WS = e.target.value; try { localStorage.setItem('oa.ws', WS) } catch (x) {} location.hash = '#/automations'; load() };

/* ---------- statuses */
const ST = ['Draft', 'Shadow', 'Awaiting approval', 'Approved', 'Live'];
const sCls = s => 'st st-' + ({Draft: 'draft', Shadow: 'shadow', 'Awaiting approval': 'waiting', Approved: 'approved', Live: 'running', Paused: 'paused'}[s] || 'draft');
const pill = s => '<span class="' + sCls(s) + '">' + esc(s) + '</span>';
const statusOf = a => a.paused && a.state !== 'Draft' ? 'Paused' : a.state;
const kindPill = a => '<span class="pillk' + (a.kind === 'cold' ? ' cold' : '') + '">' + (a.kind === 'cold' ? 'Cold outreach' : 'Opted-in') + '</span>';
function badge() { if (!V) return; const n = V.automations.filter(a => a.state === 'Awaiting approval').length + (V.blasts || []).filter(b => b.state === 'Awaiting approval').length; $('#nbA').textContent = n || '' }

/* ---------- routing */
let drId = null, drTab = 'messages';
function route() {
  if (!V && !HAS_SENDING()) return;
  $('#nav').classList.remove('hide');
  /* 12 Dec 2026: the Sending tab (../sending.js) is the first tab of the same page; it opens first for whoever has it (Outbox's sign-in) */
  const h = (location.hash || (HAS_SENDING() ? '#/sending' : '#/automations')).slice(2).split('/'), r = h[0] === 'sending' && !HAS_SENDING() ? 'automations' : (h[0] || 'automations');
  $('#wsel').closest('.ws').classList.toggle('hide', r === 'sending');
  if (!V && r !== 'sending') return route.go('#/sending');
  mock(r); document.body.dataset.page = r;
  $$('#nav a').forEach(a => a.removeAttribute('aria-current'));
  const c = $('#nav a[data-r="' + (r === 'edit' ? 'automations' : r === 'bedit' ? 'blasts' : r) + '"]'); if (c) c.setAttribute('aria-current', 'page');
  badge();
  if (r === 'sending') { drClose(true); return window.SV.show() }
  if (window.SV) window.SV.hide();
  if (r === 'edit') return drawEditor(h[1], +h[2] || 0);
  if (r === 'bedit') return drawEditor(h[1], 0, true);
  drClose(true); window.scrollTo(0, 0);
  if (r === 'approvals') return h[1] && V.review && V.review.ok ? drawCompare(h[1], +h[2] || 0) : drawApprovals();
  if (r === 'results') return drawResults(h[1]);
  if (r === 'settings') return drawSettings();
  if (r === 'blasts') return h[1] ? drawBlast(h[1]) : drawBlasts();
  if (r === 'status') return drawStatus();
  drawList(); if (h[1]) drOpen(h[1], h[2]);
}
route.go = h => { history.replaceState(null, '', h); route() };
window.addEventListener('hashchange', route);

/* ---------- 1. the Automations list */
const F = {st: '', q: '', grp: 'patch'};
/* 2 Dec 2026 (Peak's Patch replica, Matthew: "should really just be a replica of Patch Retention"): a workspace with a patchList shows Patch's
   own list first, in Patch's order and names, each with its parts; then "Added by us (not in Patch)". */
const fromPatch = a => !!(a.origin && a.origin.src === 'patch' && (V.ws.patchList || []).some(g => g.no === a.origin.no));
function groups(A) {
  const PL = V.ws.patchList || []; if (!PL.length || F.grp === 'plain') return [{rows: A}];
  const out = PL.map(g => ({g, rows: A.filter(a => fromPatch(a) && a.origin.no === g.no)}));
  const cam = A.filter(a => !fromPatch(a) && a.origin && a.origin.src === 'cammie'); if (cam.length) out.push({cammie: true, rows: cam});   /* 5 Dec 2026: Cammie's blueprint additions */
  const ours = A.filter(a => !fromPatch(a) && !(a.origin && a.origin.src === 'cammie')); if (ours.length) out.push({ours: true, rows: ours});
  return out;
}
const grpHead = (x, cols) => x.g ? '<tr class="grp"><td colspan="' + cols + '"><b>' + esc(x.g.no + ' ' + x.g.name) + '</b> <span class="gsub">' + esc(x.g.patch) + '. Here: ' + esc(x.g.here) + '.</span></td></tr>'
  : x.cammie ? '<tr class="grp"><td colspan="' + cols + '"><b>Cammie-blueprint additions</b> <span class="gsub">From Cammie\'s Master Email &amp; SMS Automation Blueprint (4 Dec 2026): new journeys, not in Patch. Shadow only, email only, marketing consent. Words are drafts for Cammie to replace or approve.</span></td></tr>'
  : x.ours ? '<tr class="grp"><td colspan="' + cols + '"><b>Added by us (not in Patch)</b> <span class="gsub">Our own additions: kept, not part of Patch\'s list.</span></td></tr>' : '';
const partOf = a => a.origin && a.origin.part ? a.origin.part + ' · ' : '';
const chans = a => { const w = a.steps.filter(s => !s.unwired), e = w.some(s => s.ch !== 'sms'), t = w.some(s => s.ch === 'sms'); return e && t ? 'Email and text (texts wait for texting to be set up)' : t ? 'Text (waits for texting to be set up)' : e ? 'Email' : 'None (no step is connected)' };
const wkTexts = w => w && w.texts ? ', and ' + nf(w.texts) + ' text' + (w.texts > 1 ? 's' : '') + ' to ' + nf(w.textPeople) + ' (texts wait for texting to be set up: never sent)' : '';
function sw(a) {
  const live = a.state !== 'Draft', on = live && !a.paused;
  return '<button class="sw' + (on ? ' on' : '') + (live && can('pause') ? '' : ' ro') + '" role="switch" aria-checked="' + on + '" data-sw="' + esc(a.id) + '" aria-label="Running or paused: ' + esc(a.name) + '" title="'
    + (live ? (on ? 'Running in shadow. Click to pause.' : 'Paused. Click to run the shadow again.') : 'A Draft does not run. Start the shadow run first.') + '"><span></span></button>';
}
function numsRow() {
  const A = V.automations, t = k => A.reduce((s, a) => s + (k(a) || 0), 0);
  return '<div class="nums desk"><div><span>Would match this week</span><b>' + nf(t(a => a.week.people)) + '</b><small>people</small></div>'
    + '<div><span>Would send today</span><b>' + nf(t(a => a.today.would)) + '</b></div><div><span>Shadow sends, 30 days</span><b>' + nf(t(a => a.d30)) + '</b></div>'
    + '<div><span>Sent</span><b>' + nf(0) + '</b><small>nothing sends yet</small></div><div><span>People from ' + esc(V.ws.connector.type) + '</span><b>' + nf(V.facts.people) + '</b><small>' + (V.facts.at ? when(V.facts.at) : 'none yet') + '</small></div>'
    + '<div><span>Never emailed</span><b>' + nf(V.suppressed.ids + V.suppressed.emails) + '</b><small>suppression list</small></div></div>';
}
/* Peak's newsletters from Posts (16 Dec 2026, Matthew: "can we add the newsletter to the automation section so we can view the metrics?"):
   each issue's counts from api.php newsletters (never an address). Read again at most every 30 s, or on Refresh. */
let PNL = null;
async function drawPnl(fresh) {
  const box = () => $('#pnl .bd');
  if (fresh || !PNL || PNL.ws !== WS || Date.now() - PNL.t > 30000) { try { const r = await api('newsletters', null, {w: WS}); PNL = {ws: WS, t: Date.now(), r} } catch (e) { if (box()) box().innerHTML = '<p class="soft">' + esc(e.message) + '</p>'; return } }
  const b = box(); if (!b) return; const I2 = PNL.r.issues || [];
  if (!I2.length) { b.innerHTML = '<p class="soft">No newsletter has gone out from the Marketing Calendar yet.</p>'; return }
  const pct = (a, n) => n ? ' <small class="soft">' + (100 * a / n).toFixed(1) + '%</small>' : '';
  const kv = (k, v) => '<div><span>' + k + '</span><b>' + v + '</b></div>';
  b.innerHTML = I2.map(x => {
    const done = x.ok + x.bad, tr = x.tracking;
    const state = x.done ? 'Finished ' + esc(when(x.end)) : x.held ? 'Held: ' + esc(x.held.why) : 'Sending: ' + nf(done) + ' of ' + nf(x.n) + (x.lastAt ? ' (last one ' + esc(when(x.lastAt)) + ')' : '');
    const soft = Object.entries(x.soft || {}).map(([k, v]) => nf(v) + ' ' + esc(k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())).join(', ');
    return '<article class="pnli"><h3>' + esc(x.subject || '(no subject)') + '</h3><p class="meta soft tiny">Approved by <b>' + esc(x.by) + '</b>, ' + esc(when(x.approvedAt)) + ' · ' + esc(x.list) + ' · started ' + esc(when(x.start)) + '</p>'
      + '<p class="tiny">' + state + '</p>' + (x.done ? '' : '<div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="' + x.n + '" aria-valuenow="' + done + '"><i style="width:' + (x.n ? Math.min(100, 100 * done / x.n) : 0).toFixed(1) + '%"></i></div>')
      + '<div class="nums pnums">' + kv('Sent', nf(x.ok) + ' <small class="soft">of ' + nf(x.n) + '</small>') + kv('Failed', nf(x.bad)) + kv('Bounced', nf(x.counts.bounces) + pct(x.counts.bounces, x.ok)) + kv('Complaints', nf(x.counts.complaints)) + kv('Unsubscribed', nf(x.counts.unsubs) + pct(x.counts.unsubs, x.ok))
      + (tr ? kv('Opened', nf(tr.opened) + pct(tr.opened, tr.sent)) + kv('Clicked', nf(tr.clicked) + pct(tr.clicked, tr.sent)) : kv('Opens and clicks', '<small>Not tracked for this issue</small>')) + '</div>'
      + (Object.keys(x.badWhy || {}).length ? '<p class="soft tiny">Not sent: ' + Object.entries(x.badWhy).map(([k, v]) => nf(v) + ' ' + esc(k)).join(', ') + '</p>' : '')
      + '<p class="soft tiny">Amazon SES feed since it started: ' + nf(x.sesHard) + ' hard bounce or complaint notice' + (x.sesHard === 1 ? '' : 's') + (soft ? '; soft bounces (not suppressed): ' + soft : '; no soft bounces') + '. Amazon sends us bounces and complaints only, not deliveries.</p>'
      + (tr && tr.links.length ? '<details><summary class="tiny">Clicks by link (' + nf(tr.clicks) + ' clicks' + (tr.scans ? ', ' + nf(tr.scans) + ' mail-scanner hits not counted' : '') + ')</summary><ul class="tiny">' + tr.links.map(l => '<li>' + nf(l.clicks) + ' clicks, ' + nf(l.people) + ' people · ' + esc(l.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 90)) + '</li>').join('') + '</ul></details>' : '')
      + (tr ? '<p class="soft tiny">Opens run high on Apple Mail and low where images are blocked; clicks are the number to trust. Unsubscribe, sign-in and pay links are never counted.</p>' : '') + '</article>';
  }).join('<hr>') + '<div class="btnrow"><button class="btn sm" id="pnlref">Refresh</button><span class="soft tiny">Counts only; addresses are never shown.</span></div>';
  $('#pnlref').onclick = () => drawPnl(true);
}
function drawList() {
  const A = V.automations;
  const R = A.filter(a => (!F.st || statusOf(a) === F.st) && (!F.q || (a.name + ' ' + a.desc).toLowerCase().includes(F.q.toLowerCase())));
  const off = (V.ws.note ? '<p class="wk">' + esc(V.ws.note) + '</p>' : '') + (!V.ws.on ? '<p class="wk">This workspace is <b>off</b>: nothing runs for it, not even the shadow. ' + (can('settings') ? 'Switch it on in <a href="#/settings">Settings</a> when the client is ready.' : '') + '</p>' : '');
  let h = '<div class="lhead"><div class="ph"><h1>Automations</h1><span class="soft">' + A.length + '</span><div class="r">' + (can('edit') ? '<button class="btn" id="newa">New automation</button>' : '') + '</div></div>'
    + '<p class="intro">' + esc(V.ws.name) + '\'s automatic emails, started by what happens in ' + esc((V.connector || {}).name || V.ws.connector.type) + '. Each one runs in shadow first, then waits for approval. Nothing sends in this build.</p>' + off + numsRow() + '</div>';
  h += '<div class="bar"><input id="fq" class="q" type="search" placeholder="Search name or trigger" aria-label="Search" value="' + esc(F.q) + '">'
    + '<select id="fst" aria-label="Status"><option value="">Status: all</option>' + ['Draft', 'Shadow', 'Awaiting approval', 'Approved', 'Paused'].map(x => '<option' + (x === F.st ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>'
    + ((V.ws.patchList || []).length ? '<select id="fgrp" aria-label="Order"><option value="patch"' + (F.grp !== 'plain' ? ' selected' : '') + '>Patch\'s list, then ours</option><option value="plain"' + (F.grp === 'plain' ? ' selected' : '') + '>One list</option></select>' : '') + '</div>';
  h += '<div class="tw lst"><table class="lt"><thead><tr><th class="nm">Name</th><th>Status</th><th>Kind</th><th class="num" title="Today and the next 6 days, on the facts held now">This week</th><th class="num">Today</th><th class="num" title="Shadow: who it would have emailed, last 30 days">Shadow, 30 days</th><th class="num">Sent</th><th class="act"><span class="sr">View</span></th></tr></thead><tbody>';
  const row = a => '<tr><td class="nm"><button data-open="' + esc(a.id) + '">' + esc(a.name) + '</button><small>' + esc(partOf(a) + (a.desc || V.triggers[a.trigger.type])) + '</small></td><td><div class="stc">' + sw(a) + pill(statusOf(a)) + '</div></td><td>' + kindPill(a) + '</td>'
    + '<td class="num">' + nf(a.week.people) + '</td><td class="num">' + nf(a.today.would) + '</td><td class="num">' + nf(a.d30) + '</td><td class="num">' + nf(null) + '</td>'
    + '<td class="act"><button class="eye" data-open="' + esc(a.id) + '" aria-label="View ' + esc(a.name) + '">' + I.eye + '</button></td></tr>';
  const G = groups(R).filter(x => x.rows.length);
  h += G.map(x => grpHead(x, 8) + x.rows.map(row).join('')).join('') || '<tr><td colspan="8" class="empty">Nothing matches.</td></tr>';
  const card = a => '<li class="pcard"><div class="t"><div><button class="n" data-open="' + esc(a.id) + '">' + esc(a.name) + '</button><small>' + esc(a.desc) + '</small></div>' + sw(a) + '</div><div class="m">' + pill(statusOf(a))
    + '<div class="k"><span>This week <b>' + nf(a.week.people) + '</b></span><span>Today <b>' + nf(a.today.would) + '</b></span></div></div></li>';
  h += '</tbody></table></div><ul class="pcards">' + G.map(x => (x.g ? '<li class="pgrp"><b>' + esc(x.g.no + ' ' + x.g.name) + '</b><small>' + esc(x.g.patch) + '. Here: ' + esc(x.g.here) + '.</small></li>' : x.cammie ? '<li class="pgrp"><b>Cammie-blueprint additions</b></li>' : x.ours ? '<li class="pgrp"><b>Added by us (not in Patch)</b></li>' : '') + x.rows.map(card).join('')).join('') + '</ul>'
    + '<p class="listnote">This week: people the rules would match from today to ' + esc(V.today === (A[0] || {week: {}}).week.from ? (A[0] || {week: {}}).week.to : '') + ', on the facts held now. Today and Shadow: who it would have emailed. Sent stays at – because nothing sends.</p>'
    + (can('edit') ? '<div id="newp" class="panel hide" style="margin-top:16px"><div class="hd"><h2>New automation from a template</h2></div><div class="bd"><div class="btnrow">' + V.library.map(t => '<button class="btn" data-tpl="' + esc(t.key) + '">' + esc(t.name) + '</button>').join('') + '</div><p class="hint">It starts as a Draft with the template\'s words. Words in [brackets] are yours to fill.</p></div></div>' : '');
  if (WS === 'peak') h += '<section class="panel" id="pnl" style="margin-top:16px"><div class="hd"><h2>Newsletters</h2><span class="r soft tiny">From the Marketing Calendar</span></div><div class="bd"><p class="soft tiny">Loading…</p></div></section>';
  $('#view').innerHTML = h;
  if (WS === 'peak') drawPnl(false);
  $('#fst').onchange = e => { F.st = e.target.value; drawList() };
  if ($('#fgrp')) $('#fgrp').onchange = e => { F.grp = e.target.value; drawList() };
  $('#fq').oninput = e => { F.q = e.target.value; const p = e.target.selectionStart; drawList(); const q = $('#fq'); q.focus(); q.setSelectionRange(p, p) };
  $$('[data-open]').forEach(b => b.onclick = () => { location.hash = '#/automations/' + b.dataset.open });
  $$('#view [data-sw]').forEach(b => b.onclick = () => flip(b.dataset.sw));
  if ($('#newa')) $('#newa').onclick = () => $('#newp').classList.toggle('hide');
  $$('[data-tpl]').forEach(b => b.onclick = async () => { try { const r = await post('create', {template: b.dataset.tpl}); await load(true); location.hash = '#/automations/' + r.id; toast('Created as a Draft.') } catch (e) { fail(e) } });
}
async function flip(id) {
  const a = byId(id); if (a.state === 'Draft') { toast('A Draft does not run. Start the shadow run in its drawer first.'); return }
  if (!can('pause')) { toast('Your role cannot pause it.'); return }
  try { await post('pause', {a: id, paused: !a.paused}); toast(a.paused ? 'Running in shadow again. Nothing sends.' : 'Paused.'); await load(true); if (!drId) drawList() } catch (e) { fail(e) }
}

/* ---------- 2. the drawer */
function drOpen(id, tab) { if (!byId(id)) return; drTab = tab || (drId === id ? drTab : 'messages'); drId = id; $('#dr').classList.remove('hide'); $('#drbg').classList.remove('hide'); drDraw(); setTimeout(() => { const x = $('#drx'); if (x) x.focus() }, 0) }
function drClose(quiet) { if (!drId) return; drId = null; $('#dr').classList.add('hide'); $('#drbg').classList.add('hide'); if (!quiet && location.hash.split('/').length > 2) history.replaceState(null, '', '#/automations'); if (!quiet) drawList() }
$('#drbg').onclick = () => drClose(); document.addEventListener('keydown', e => { if (e.key === 'Escape' && drId) drClose() });
const hrsText = h => h + ' hour' + (h > 1 ? 's' : '');
const whenText = w => w.hour < 0 ? (w.hours || w.minutes ? [w.days ? w.days + ' day' + (w.days > 1 ? 's' : '') : '', w.hours ? hrsText(w.hours) : '', w.minutes ? w.minutes + ' minute' + (w.minutes > 1 ? 's' : '') : ''].filter(Boolean).join(' and ') + ' after (quiet hours respected)' : w.days ? w.days + ' day' + (w.days > 1 ? 's' : '') + ' after, at the same time' : 'Right away') : w.rel === 'before' ? (w.days === 1 ? 'The day before' : w.days + ' days before') + ', ' + fmtH(w.hour) : w.days === 0 ? 'The same day, ' + fmtH(w.hour) : w.days === 1 ? 'Next morning, ' + fmtH(w.hour) : 'Day ' + w.days + ', ' + fmtH(w.hour);
const onceText = o => o === 'ever' ? 'Once per person, ever' : o === 'year' ? 'Once a year per person' : /^days:/.test(o) ? 'At most once every ' + o.slice(5) + ' days' : 'Once per trigger';
/* 2 Dec 2026: who an automation goes to, from what it is for (service: everyone involved; promotional: people who said yes to marketing email) */
const goesTo = a => {
  const t = a.trigger.type, who = {class_booked: 'everyone who booked', class_attended: 'everyone who came to the class', plan_start: 'everyone who starts the plan', payment_failed: 'everyone whose payment didn\'t go through', job_done: 'every customer whose job is finished', account_created: 'everyone who opens an account', checkin: 'everyone who checks in'}[t] || 'everyone it applies to';
  return a.kind === 'cold' ? 'the cold outreach list (no opt-in needed; unsubscribes still win)' : a.purpose === 'service' ? who : a.audience.consent ? 'people who said yes to marketing email' : who + ' (this one does not ask for marketing consent)';
};
const stepWhen = s => s.unwired ? 'Not connected in Patch: never runs' : whenText(s.when);
const smsBody = s => { const v = cur(s); return (v.blocks || []).filter(b => b.t === 'text' && !/^\[TEXT:/.test(b.v || '')).map(b => b.v).join('\n\n') };
const purposeText = a => a.purpose === 'service' ? 'Service email: about something they booked or their own membership. No marketing consent needed; anyone unsubscribed, bounced or complained is still left out.' : 'Promotional email: needs marketing consent.';
function howRows(a) {
  const t = a.trigger, T = V.triggers[t.type] + (t.category ? ' (' + t.category + ')' : '') + (t.name ? ', class name matching "' + t.name + '"' : '') + (t.fromCheckin ? ', counted from check-in' : '') + (t.type === 'checkin' ? ': check-in number ' + t.nth : '') + (t.type === 'monthly' ? ': day ' + (t.day || 1) : '')
    + (t.type === 'plan_start' ? (t.plan ? ': plans matching "' + t.plan + '"' : '') + (t.planNot ? ', not "' + t.planNot + '"' : '') + (t.changes ? ' (a change between paid plans counts too)' : ' (not a change between paid plans)') + (t.unpaid ? ', free plans too' : '') + (t.newAccount ? ', only for an account opened that day' : '') : '')
    + (t.type === 'birthday' ? (t.spread ? ': spread over the month, a few people a day' : ': everyone on the 1st') : '');
  const au = a.audience, who = (au.plans === 'paid' ? 'People on a paid plan' : au.plans === 'free' ? 'People with no paid plan' : 'Everyone') + (au.hasPlan ? ' with a plan on file' : '') + (au.planHas ? ', plan name matching "' + au.planHas + '"' : '') + (au.planNot ? ', plan name not "' + au.planNot + '"' : '') + (a.kind === 'cold' ? ', cold outreach (no opt-in needed; unsubscribes still win)' : a.purpose === 'service' ? ' (a service email: consent not needed)' : au.consent ? ', opted in to marketing email' : '') + (au.excludeTags.length ? '. Not: ' + au.excludeTags.join(', ') : '') + '. Never anyone unsubscribed or on the suppression list.';
  const W = a.steps.filter(s => !s.unwired);
  return [['WHEN', T + (t.keyword ? ': "' + t.keyword + '"' : '') + '.'], ['WHO', who], ['THEN', W.length ? W.map(s => s.label + (s.ch === 'sms' ? ' [text]' : '') + ' (' + whenText(s.when) + ')').join(', then ') + '. ' + onceText(a.once) + '.' : 'Nothing: no step is connected.'], ['EXIT', a.exit.length ? a.exit.map(x => V.exits[x]).join(', or ') + '.' : 'After the last email.']];
}
function drDraw() {
  const a = byId(drId); if (!a) return; const s = statusOf(a);
  let h = '<div class="dh"><div><h2 id="drt">' + esc(a.name) + '</h2><div class="dmeta">' + pill(s) + kindPill(a) + '<span>Updated ' + esc(when(a.updated)) + '</span></div></div><button id="drx" class="btn sm x" aria-label="Close">' + I.x + '</button></div><div class="dbody">';
  h += '<div class="dctl">' + sw(a) + '<div class="tx"><b>' + esc(s) + '</b><span>' + ({Draft: 'Not running. Start the shadow run to see who it would email.', Shadow: 'Working out who it would email each day. Nothing sends.', 'Awaiting approval': 'Waiting for the approver. Still running in shadow.', Approved: 'Approved. Live needs a sender, and this build has none.', Paused: 'Paused: the shadow run skips it.'}[s] || '') + '</span></div></div>';
  h += '<div class="wk">This rule would match <b>' + nf(a.week.people) + '</b> ' + (a.week.people === 1 ? 'person' : 'people') + ' this week (' + nf(a.week.sends) + ' emails' + wkTexts(a.week) + ')' + (Object.keys(a.week.out).length ? '. Left out: ' + Object.entries(a.week.out).slice(0, 4).map(([k, n]) => n + ' ' + esc(k)).join('; ') : '') + '.</div>';
  h += '<dl class="facts"><dt>Trigger</dt><dd>' + esc(V.triggers[a.trigger.type]) + '</dd><dt>Goes to</dt><dd><b>Goes to: ' + esc(goesTo(a)) + '</b></dd><dt>Email type</dt><dd>' + esc(purposeText(a)) + '</dd><dt>Kind</dt><dd>' + (a.kind === 'cold' ? 'Cold outreach: only ever through a mailbox, never Amazon SES.' : 'Opted-in members or customers.') + '</dd><dt>Sender</dt><dd>' + esc(((V.sending.adapters.find(x => x.id === a.adapter)) || {}).name || a.adapter) + '</dd><dt>Channel</dt><dd>' + esc(chans(a)) + '</dd>' + (a.priority < 90 && a.purpose !== 'service' ? '<dt>When the cap is reached</dt><dd>Priority ' + a.priority + ' (a lower number goes first)' + (a.waitDays ? '; waits up to ' + a.waitDays + ' days, then is skipped' : '; is skipped') + (a.apart && a.apart.length ? '; not in the same week as ' + a.apart.join(', ') : '') + '.</dd>' : '') + (a.origin ? '<dt>From</dt><dd>' + (fromPatch(a) ? (g => 'Patch: <b>' + esc(g.no + ' ' + g.name) + '</b>' + (a.origin.part ? ' (' + esc(a.origin.part) + ')' : '') + '. ' + esc(g.patch) + '. Here: ' + esc(g.here) + '.')((V.ws.patchList || []).find(g => g.no === a.origin.no)) : (a.origin.src === 'cammie' ? '<b>Cammie-blueprint addition</b> (not in Patch)' : '<b>Added by us (not in Patch)</b>') + (a.origin.why ? ': ' + esc(a.origin.why) : '') + '.') + '</dd>' : '') + (a.notes ? '<dt>Notes</dt><dd class="notes">' + esc(a.notes) + '</dd>' : '') + '</dl>';
  h += '<h3>How it works</h3><ol class="how">' + howRows(a).map(x => '<li><span class="k k-' + x[0].toLowerCase() + '">' + x[0] + '</span><span>' + esc(x[1]) + '</span></li>').join('') + '</ol>';
  h += '<div class="btnrow" style="margin:10px 0 4px">' + stateButtons(a) + '</div>' + (a.blockers.length && ['Shadow', 'Awaiting approval'].includes(a.state) ? '<p class="blockmsg">Before approval: ' + esc(a.blockers.join(' ')) + '</p>' : '');
  h += '<div class="dtabs" role="tablist">' + [['messages', 'Messages'], ['flow', 'Flow'], ['rules', 'Rules'], ['stats', 'Stats']].map(t => '<button role="tab" data-dt="' + t[0] + '" aria-selected="' + (drTab === t[0]) + '">' + t[1] + '</button>').join('') + '</div><div role="tabpanel" id="drp">' + drPanel(a) + '</div></div>';
  $('#dr').innerHTML = h;
  $('#drx').onclick = () => drClose();
  $$('[data-dt]').forEach(b => b.onclick = () => { drTab = b.dataset.dt; drDraw() });
  $$('#dr [data-sw]').forEach(b => b.onclick = () => flip(b.dataset.sw));
  wireState(a, () => drDraw());
  if (drTab === 'rules') wireRules(a);
}
function stateButtons(a) {
  const b = (to, lab, pri, need) => can(need) ? '<button class="btn' + (pri ? ' pri' : '') + '" data-to="' + to + '">' + lab + '</button>' : '';
  return ({Draft: b('Shadow', 'Start the shadow run', 1, 'edit'), Shadow: b('Awaiting approval', 'Send for approval', 1, 'edit') + b('Draft', 'Back to Draft', 0, 'edit'),
    'Awaiting approval': b('Approved', 'Approve', 1, 'approve') + '<a class="btn" href="#/approvals">Review and comment</a>', Approved: '<button class="btn" disabled title="Live needs a sender, and this build has none">Go live</button>' + b('Shadow', 'Back to Shadow', 0, 'edit')}[a.state] || '');
}
function wireState(a, redraw) {
  $$('[data-to]').forEach(x => x.onclick = async () => {
    try { await post('state-to', {a: a.id, to: x.dataset.to}); await load(true); toast({Shadow: 'Shadow run on. It works out who it would email; nothing sends.', 'Awaiting approval': 'Sent for approval. (No email goes to the approver in this build.)', Approved: 'Approved.', Draft: 'Back to Draft.'}[x.dataset.to]); redraw() }
    catch (e) { fail(e) }
  });
}
function drPanel(a) {
  if (drTab === 'messages') return (a.steps.length ? '' : '<p class="soft">No steps' + (a.notes ? ': ' + esc(a.notes) : '.') + '</p>') + a.steps.map((s, i) => { const v = cur(s), un = s.unwired ? ' <span class="pillk unw">not connected in Patch</span>' : '';
    if (s.ch === 'sms') return '<div class="msg sms"><h4>' + (i + 1) + '. ' + esc(s.label) + ' <span class="pillk">text</span>' + un + '</h4><p>' + esc(stepWhen(s)) + ' · <b>waits for texting to be set up: never sent</b></p><p class="smsb">' + esc(smsBody(s)) + '</p></div>';
    return '<div class="msg' + (s.unwired ? ' unw' : '') + '"><h4>' + (i + 1) + '. ' + esc(s.label) + (s.service || a.purpose === 'service' ? ' <span class="pillk">service email</span>' : '') + un + '</h4><p>' + esc(stepWhen(s)) + ' · version ' + v.v + '</p><p>' + esc(v.subject) + '</p>'
    + '<a class="btn sm' + (i === 0 ? ' pri' : '') + '" href="#/edit/' + esc(a.id) + '/' + i + '">' + (can('edit') ? 'Edit' : 'Open') + '</a></div>' }).join('');
  if (drTab === 'flow') {
    const fnb = (k, t, p) => '<div class="fn fn-' + k.toLowerCase() + '"><div class="fx"><span class="k k-' + k.toLowerCase() + '">' + k + '</span></div><p>' + t + '</p>' + (p ? '<p class="s">' + p + '</p>' : '') + '</div>', ar = '<div class="fa" aria-hidden="true"></div>';
    const H = howRows(a); let h = '<div class="flow">' + fnb('WHEN', esc(H[0][1]), esc(H[1][1]));
    a.steps.forEach((s, i) => { if (s.unwired) return; h += ar + '<div class="fn fn-wait"><div class="fx"><span class="k">WAIT</span><span class="tiny">' + esc(whenText(s.when)) + '</span></div></div>' + ar + (s.ch === 'sms' ? fnb('THEN', '<b>' + esc(s.label) + ' (text):</b> ' + esc(smsBody(s).slice(0, 140)), 'Waits for texting to be set up: never sent.') : fnb('THEN', '<b>' + esc(s.label) + ':</b> ' + esc(cur(s).subject), '<a class="tiny" href="#/edit/' + esc(a.id) + '/' + i + '">Open</a>')) });
    const U = a.steps.filter(s => s.unwired);
    return h + ar + fnb('EXIT', esc(H[3][1])) + (U.length ? '<h4 style="margin:14px 0 6px">Not connected in Patch (never run)</h4><ul class="hist">' + U.map(s => '<li><span><b>' + esc(s.label) + '</b>' + (s.ch === 'sms' ? ' (text): ' + esc(smsBody(s).slice(0, 160)) : ': ' + esc(cur(s).subject)) + '</span></li>').join('') + '</ul>' : '') + '<p class="note">Quiet hours (' + fmtH(V.ws.rules.quietFrom) + ' to ' + fmtH(V.ws.rules.quietTo) + ') move anything due inside them to ' + fmtH(V.ws.rules.quietTo) + '.</p></div>';
  }
  if (drTab === 'rules') return rulesForm(a);
  setTimeout(() => fillDrTrack(a), 0);
  return '<div class="sgrid"><div class="sbx"><h4>Shadow, today</h4><dl><dt>Would send</dt><dd>' + nf(a.today.would) + '</dd><dt>Left out</dt><dd>' + nf(a.today.out) + '</dd></dl></div><div class="sbx"><h4>Shadow, 30 days</h4><dl><dt>Would have sent</dt><dd>' + nf(a.d30) + '</dd></dl></div></div><div id="dtrk" style="margin-top:12px"></div>'
    + '<p class="note">Opens and clicks count only emails really sent (the shadow records nothing; sign-in, pay and unsubscribe links are never counted). <a href="#/results">Results</a> has them by email and link, and lists who it would have emailed each day' + (a.compareKey ? ', next to what the old system sent' : '') + '.</p>';
}
function rulesForm(a) {
  const ed = can('edit') ? '' : ' disabled', t = a.trigger, au = a.audience;
  const opt = (v, list) => list.map(([k, l]) => '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
  const once = /^days:/.test(a.once) ? 'days' : a.once;
  let h = '<div class="rulesf"><label for="r-name">Name</label><input id="r-name" value="' + esc(a.name) + '"' + ed + '>'
    + '<label for="r-kind">Kind</label><select id="r-kind"' + ed + '>' + opt(a.kind, [['opted-in', 'Opted-in members or customers'], ['cold', 'Cold outreach (mailbox only, never SES)']]) + '</select>'
    + '<label for="r-purpose">Email type</label><select id="r-purpose"' + ed + '>' + opt(a.purpose, [['promotional', 'Promotional: needs marketing consent'], ['service', 'Service: about something they booked or their own membership (goes to everyone involved)']]) + '</select>'
    + '<label for="r-trig">Trigger</label><select id="r-trig"' + ed + '>' + opt(t.type, Object.entries(V.triggers)) + '</select>'
    + '<label for="r-cat">Class category</label><input id="r-cat" value="' + esc(t.category || '') + '" placeholder="Words in the category name"' + ed + '>'
    + '<label for="r-cname">Class name has</label><input id="r-cname" value="' + esc(t.name || '') + '" placeholder="Classes only: words or a pattern, e.g. \\b101\\b (empty = any)"' + ed + '>'
    + '<label>Attended classes</label><label class="inl"><input type="checkbox" id="r-fromci"' + (t.fromCheckin ? ' checked' : '') + ed + ' style="width:auto;height:auto"> Count from the check-in, not the end of the class</label>'
    + '<label for="r-nth">Check-in number</label><input id="r-nth" type="number" min="1" max="100" value="' + esc(t.nth || 1) + '"' + ed + '>'
    + '<label for="r-day">Day of the month</label><input id="r-day" type="number" min="1" max="28" value="' + esc(t.day || 1) + '"' + ed + '>'
    + '<label for="r-plan">Plan name has</label><input id="r-plan" value="' + esc(t.plan || '') + '" placeholder="Paid plans only: words or a pattern (empty = any)"' + ed + '>'
    + '<label for="r-plannot">But not</label><input id="r-plannot" value="' + esc(t.planNot || '') + '" placeholder="e.g. senior"' + ed + '>'
    + '<label>Plan changes</label><label class="inl"><input type="checkbox" id="r-changes"' + (t.changes ? ' checked' : '') + ed + ' style="width:auto;height:auto"> A change between paid plans counts as a start too</label>'
    + '<label>Free plans</label><label class="inl"><input type="checkbox" id="r-unpaid"' + (t.unpaid ? ' checked' : '') + ed + ' style="width:auto;height:auto"> A free plan (e.g. Drop In) counts as a start too</label>'
    + '<label>New accounts</label><label class="inl"><input type="checkbox" id="r-newacct"' + (t.newAccount ? ' checked' : '') + ed + ' style="width:auto;height:auto"> Only when the account was opened the day the plan started</label>'
    + '<label>Birthdays</label><label class="inl"><input type="checkbox" id="r-spread"' + (t.spread ? ' checked' : '') + ed + ' style="width:auto;height:auto"> Spread over the birth month (a few a day), not all on the 1st</label>'
    + '<label for="r-plans">Who</label><select id="r-plans"' + ed + '>' + opt(au.plans, [['any', 'Everyone'], ['free', 'No paid plan'], ['paid', 'On a paid plan']]) + '</select>'
    + '<label for="r-aplan">Their plan name has</label><input id="r-aplan" value="' + esc(au.planHas || '') + '" placeholder="Words or a pattern (empty = any)"' + ed + '>'
    + '<label for="r-aplannot">Their plan name is not</label><input id="r-aplannot" value="' + esc(au.planNot || '') + '" placeholder="e.g. ^non-member$"' + ed + '>'
    + '<label>Plan on file</label><label class="inl"><input type="checkbox" id="r-hasplan"' + (au.hasPlan ? ' checked' : '') + ed + ' style="width:auto;height:auto"> Only people with a plan on file</label>'
    + '<label for="r-tags">Leave out tags</label><input id="r-tags" value="' + esc(au.excludeTags.join(', ')) + '"' + ed + '>'
    + '<label>Consent</label><label class="inl"><input type="checkbox" id="r-consent"' + (au.consent ? ' checked' : '') + ed + ' style="width:auto;height:auto"> Only people opted in to marketing email (promotional emails)</label>'
    + '<label>Exit when</label><div class="inl">' + Object.entries(V.exits).map(([k, l]) => '<label class="inl"><input type="checkbox" data-exit="' + k + '"' + (a.exit.includes(k) ? ' checked' : '') + ed + ' style="width:auto;height:auto"> ' + esc(l) + '</label>').join(' ') + '</div>'
    + '<label for="r-once">How often</label><div class="inl"><select id="r-once"' + ed + '>' + opt(once, [['anchor', 'Once per trigger'], ['ever', 'Once per person, ever'], ['year', 'Once a year'], ['days', 'At most once every…']]) + '</select><input id="r-days" type="number" min="1" max="999" value="' + esc(/^days:/.test(a.once) ? a.once.slice(5) : 90) + '"' + ed + ' style="width:80px"> days</div>'
    + '<label for="r-max">Daily cap</label><div class="inl"><input id="r-max" type="number" min="0" value="' + esc(a.dailyMax) + '"' + ed + ' style="width:100px"> emails a day (0 = no cap)</div></div>';
  h += '<h3 style="font-size:13px;margin:16px 0 6px">Timing</h3>' + a.steps.map((s, i) => '<div class="rulesf" style="margin-bottom:6px"><label>' + esc(s.label) + '</label><div class="inl"><select data-rel="' + i + '"' + ed + '>' + opt(s.when.rel, [['after', 'after the trigger'], ['before', 'before the trigger']]) + '</select>'
    + '<input type="number" min="0" max="400" data-days="' + i + '" value="' + s.when.days + '"' + ed + ' style="width:70px"> days, at <select data-hour="' + i + '"' + ed + '>' + [-1, ...Array(24).keys()].map(x => '<option value="' + x + '"' + (x === s.when.hour ? ' selected' : '') + '>' + fmtH(x) + '</option>').join('') + '</select>'
    + ' + <input type="number" min="0" max="72" data-hrs="' + i + '" value="' + (s.when.hours || 0) + '"' + ed + ' style="width:60px" title="Hours after (with right away)"> hours'
    + '<label class="inl"><input type="checkbox" data-svc="' + i + '"' + (s.service ? ' checked' : '') + ed + ' style="width:auto;height:auto"> service email</label></div></div>').join('');
  h += '<div class="wk" id="rwk">Would match <b>' + nf(a.week.people) + '</b> this week, with the rules as saved.</div>';
  if (can('edit')) h += '<div class="btnrow"><button class="btn" id="rchk">Check the count</button><button class="btn pri" id="rsave">Save the rules</button></div>' + (['Awaiting approval', 'Approved'].includes(a.state) ? '<p class="hint">Saving changes the rules, so it goes back to Shadow and needs approving again.</p>' : '');
  return h;
}
function readRules(a) {
  const v = id => $(id).value, once = v('#r-once') === 'days' ? 'days:' + Math.max(1, +v('#r-days') || 90) : v('#r-once');
  return {name: v('#r-name'), kind: v('#r-kind'), purpose: v('#r-purpose'), trigger: {type: v('#r-trig'), category: v('#r-cat'), nth: +v('#r-nth') || 1, day: +v('#r-day') || 1, plan: v('#r-plan'), planNot: v('#r-plannot'), changes: $('#r-changes').checked, spread: $('#r-spread').checked, name: v('#r-cname'), fromCheckin: $('#r-fromci').checked, unpaid: $('#r-unpaid').checked, newAccount: $('#r-newacct').checked, keyword: a.trigger.keyword || '', all: !!a.trigger.all}, audience: {plans: v('#r-plans'), excludeTags: v('#r-tags').split(',').map(x => x.trim()).filter(Boolean), consent: $('#r-consent').checked, planHas: v('#r-aplan'), planNot: v('#r-aplannot'), hasPlan: $('#r-hasplan').checked},
    exit: $$('[data-exit]').filter(x => x.checked).map(x => x.dataset.exit), once, dailyMax: +v('#r-max') || 0,
    steps: a.steps.map((s, i) => ({when: {rel: $('[data-rel="' + i + '"]').value, days: +$('[data-days="' + i + '"]').value || 0, hour: +$('[data-hour="' + i + '"]').value, hours: +$('[data-hrs="' + i + '"]').value || 0, minutes: s.when.minutes || 0}, service: $('[data-svc="' + i + '"]').checked}))};
}
function wireRules(a) {
  if (!can('edit')) return;
  const wk = w => 'Would match <b>' + nf(w.people) + '</b> ' + (w.people === 1 ? 'person' : 'people') + ' this week (' + nf(w.sends) + ' emails)' + (Object.keys(w.out).length ? '. Left out: ' + Object.entries(w.out).slice(0, 4).map(([k, n]) => n + ' ' + esc(k)).join('; ') : '') + '.';
  $('#rchk').onclick = async () => { try { const r = await post('rules', {a: a.id, rules: readRules(a), dry: 1}); $('#rwk').innerHTML = wk(r.week) + ' <span class="soft">(not saved)</span>' } catch (e) { fail(e) } };
  $('#rsave').onclick = async () => { try { const r = await post('rules', {a: a.id, rules: readRules(a)}); await load(true); toast('Rules saved.' + (r.state === 'Shadow' && a.state !== 'Shadow' ? ' It needs approving again.' : '')) } catch (e) { fail(e) } };
}

/* ---------- 3. the block editor */
const SAMPLES = () => V.ws.samples.length ? V.ws.samples : [{id: 'sample', label: 'A made-up person', first_name: 'Alex', email: 'alex.sample@example.com'}];
let who = null, view = 'desktop', lastField = null, dragI = null, E = null;
document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('[data-mfok]')) lastField = e.target });
/* ---- full design (7 Dec 2026): the extra blocks, their forms, and the words they carry */
const FULLB = [['hero', 'Hero image'], ['band', 'Colour band'], ['offer', 'Offer tile'], ['cols', 'Two columns'], ['plans', 'Plan cards'], ['bigbutton', 'Big button'], ['html', 'Custom HTML']];
const isFullB = t => FULLB.some(x => x[0] === t);
const SWATCH = [['heading', 'Heading colour'], ['button', 'Button colour'], ['accent', 'Accent colour'], ['bg', 'Page background'], ['white', 'White']];
const newFull = t => t === 'hero' ? {t, src: V.assets[0] || '', alt: '', link: ''} : t === 'band' ? {t, c: 'heading', kicker: '', h: 'Headline', v: 'A line or two about it.', align: 'center'}
  : t === 'offer' ? {t, c: 'button', big: '50% off', h: 'What the offer is', small: 'The small print'} : t === 'cols' ? {t, items: [0, 1].map(() => ({src: '', alt: '', h: 'Heading', v: 'A line about it.', label: 'Find out more', link: '[link]'}))}
  : t === 'plans' ? {t, items: [{name: 'Plan', price: '$0', per: 'a month', v: 'What it includes', label: 'Join', link: '[link]'}]} : t === 'bigbutton' ? {t, c: 'button', label: 'Button', link: '[link]'} : {t: 'html', html: ''};
/** every word a block carries (the [bracket] and link checks) */
const bWords = b => { const o = []; const walk = (x, k) => { if (typeof x === 'string') { if (!['t', 'src', 'c', 'align'].includes(k)) o.push(x) } else if (x && typeof x === 'object') Object.entries(x).forEach(([kk, v]) => walk(v, kk)) }; walk(b, ''); return o };
const bLinks = b => b.t === 'button' || b.t === 'bigbutton' ? (b.label ? 1 : 0) : b.t === 'text' ? (b.v.match(/https?:\/\/\S+/g) || []).length : b.t === 'hero' ? (b.link ? 1 : 0) : b.t === 'cols' || b.t === 'plans' ? b.items.filter(x => x.link).length : b.t === 'html' ? (b.html.match(/<a\s[^>]*href=/gi) || []).length : 0;
const bImgs = b => b.t === 'image' || b.t === 'hero' ? 1 : b.t === 'cols' ? b.items.filter(x => x.src).length : b.t === 'html' ? (b.html.match(/<img\b/gi) || []).length : 0;
function fullForm(b, i, ro) {
  const inp = (k, ph, v, mf) => '<input data-b="' + i + '" data-k="' + k + '"' + (mf ? ' data-mfok' : '') + ' value="' + esc(v ?? '') + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '"' + ro + '>';
  const ta = (k, ph, v, rows) => '<textarea data-b="' + i + '" data-k="' + k + '" data-mfok rows="' + (rows || 2) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '"' + ro + '>' + esc(v ?? '') + '</textarea>';
  const col = (k, v) => '<div class="sm">Colour <select data-b="' + i + '" data-k="' + k + '"' + ro + '>' + SWATCH.map(([x, l]) => '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + esc(l) + (V.ws.brand.colors[x] ? ' (' + esc(V.ws.brand.colors[x]) + ')' : '') + '</option>').join('') + '</select><span class="sw" style="background:' + esc(x2hex(v)) + '"></span></div>';
  const src = (k, v) => (ro ? '' : '<span class="srcup">') + '<input list="oa-assets" data-b="' + i + '" data-k="' + k + '" value="' + esc(v || '') + '" placeholder="Image: a brand file or https://…" aria-label="Image file or https address"' + ro + '>'
    + (ro ? '' : '<button type="button" class="btn sm" data-upe title="Upload your own photo">Upload</button><input type="file" accept="image/*" class="hide" data-upef></span>');   /* 14 Dec 2026: upload a photo */
  if (b.t === 'hero') return src('src', b.src) + '<div class="row2" style="margin-top:6px">' + inp('alt', 'Alt text (required)', b.alt, 1) + inp('link', 'Link (optional) https://…', b.link) + '</div>' + '<div class="sm"><span>Full width, edge to edge. Alt text is required.</span></div>';
  if (b.t === 'band') return inp('kicker', 'Small line above (optional)', b.kicker, 1) + '<div style="margin-top:6px">' + inp('h', 'Heading', b.h, 1) + '</div><div style="margin-top:6px">' + ta('v', 'Text', b.v, 2) + '</div>' + col('c', b.c) + '<div class="sm">Align <select data-b="' + i + '" data-k="align"' + ro + '><option value="center">Centre</option><option value="left"' + (b.align === 'left' ? ' selected' : '') + '>Left</option></select></div>';
  if (b.t === 'offer') return inp('big', 'Big number or headline (50% off)', b.big, 1) + '<div style="margin-top:6px">' + inp('h', 'What it is', b.h, 1) + '</div><div style="margin-top:6px">' + ta('small', 'Small print', b.small, 2) + '</div>' + col('c', b.c);
  if (b.t === 'bigbutton') return '<div class="row2">' + inp('label', 'Label', b.label, 1) + inp('link', 'https://…', b.link) + '</div>' + col('c', b.c);
  if (b.t === 'cols') return b.items.map((it, j) => '<div class="sub"><b>' + (j ? 'Right' : 'Left') + ' side</b> ' + src('items.' + j + '.src', it.src) + '<div class="row2">' + inp('items.' + j + '.alt', 'Alt text', it.alt, 1) + inp('items.' + j + '.h', 'Heading', it.h, 1) + '</div>' + ta('items.' + j + '.v', 'Text', it.v, 2) + '<div class="row2">' + inp('items.' + j + '.label', 'Link label', it.label, 1) + inp('items.' + j + '.link', 'https://…', it.link) + '</div></div>').join('') + '<div class="sm"><span>The two sides stack on phones.</span></div>';
  if (b.t === 'plans') return b.items.map((it, j) => '<div class="sub"><b>Plan ' + (j + 1) + '</b>' + (b.items.length > 1 && !ro ? ' <button class="btn sm" data-plrm="' + i + '.' + j + '">Remove</button>' : '') + '<div class="row3">' + inp('items.' + j + '.name', 'Name', it.name, 1) + inp('items.' + j + '.price', 'Price', it.price, 1) + inp('items.' + j + '.per', 'a month', it.per, 1) + '</div>' + ta('items.' + j + '.v', 'What it includes (one per line)', it.v, 3) + '<div class="row2">' + inp('items.' + j + '.label', 'Button label', it.label, 1) + inp('items.' + j + '.link', 'https://…', it.link) + '</div></div>').join('') + (b.items.length < 3 && !ro ? '<button class="btn sm" data-pladd="' + i + '">+ Plan</button>' : '') + '<div class="sm"><span>Up to three, side by side; they stack on phones.</span></div>';
  if (b.t === 'html') return '<textarea class="code" data-b="' + i + '" data-k="html" rows="10" spellcheck="false" placeholder="Paste a finished design: tables and inline styles, 600 px wide" aria-label="Custom HTML"' + ro + '>' + esc(b.html) + '</textarea><div class="sm wrap"><span>' + Math.round(new Blob([b.html]).size / 1024) + ' KB of 100. Cleaned when saved: scripts, styles blocks, iframes, forms, on* attributes and javascript: links are taken out. Leave out the design\'s own footer: the address and unsubscribe footer is always added. Use class="col" on cells that should stack on phones.</span></div>';
  return '';
}
const x2hex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : c === 'white' ? '#ffffff' : (V.ws.brand.colors[c] || '#cccccc');
function checks(s) {
  const full = s.design === 'full', imgs = s.blocks.reduce((t, b) => t + bImgs(b), 0);
  const words = s.blocks.filter(b => b.t === 'text' || (full && isFullB(b.t))).map(b => b.t === 'html' ? b.html.replace(/<[^>]*>/g, ' ') : bWords(b).filter(x => !/^https?:/.test(x)).join(' ')).join(' ').split(/\s+/).filter(Boolean).length;
  const links = s.blocks.reduce((t, b) => t + bLinks(b), 0);
  const L = [...s.subject.trim()].length, all = [s.subject, s.pre].concat(s.blocks.flatMap(b => isFullB(b.t) ? bWords(b) : [b.v, b.label, b.link, b.alt]), full ? [s.text] : []).filter(Boolean).join(' '), br = all.match(/\[[^\]]+\]/g) || [];
  const C = [];
  C.push(!imgs ? {ok: 1, t: 'Images and text', w: 'Text only, ' + words + ' words. Reads like a note from a person.'} : words / imgs >= 60 ? {ok: 1, t: 'Images and text', w: imgs + ' image(s), ' + words + ' words: a healthy balance.'} : {ok: 0, t: 'Images and text', w: 'Mostly picture: add text or drop an image.'});
  if (full) C.push({ok: 0, t: 'Full design', w: 'Photos, colour and several links: Gmail will likely file it under Promotions. Fine for offers and news; keep service emails Light.'});
  if (full) { const noAlt = s.blocks.filter(b => (b.t === 'hero' && b.src && !b.alt.trim()) || (b.t === 'cols' && b.items.some(x => x.src && !x.alt.trim()))).length; C.push(noAlt ? {ok: 0, block: 1, t: 'Alt text', w: noAlt + ' image block(s) without alt text.'} : {ok: 1, t: 'Alt text', w: 'Every hero and column image has it.'}) }
  C.push(full ? {ok: 1, t: 'Links', w: links + ' link' + (links === 1 ? '' : 's') + '.'} : links <= 2 ? {ok: 1, t: 'Links', w: links + ' link' + (links === 1 ? '' : 's') + '. One or two is best.'} : {ok: 0, t: 'Links', w: links + ' links. More links look like a promotion.'});
  C.push({ok: 1, t: 'Unsubscribe', w: 'A link in the locked footer, plus the one-click List-Unsubscribe headers.'});
  C.push(!V.ws.address ? {ok: 0, block: 1, t: 'Postal address', w: 'The workspace has none (Settings).'} : {ok: 1, t: 'Postal address', w: 'In the footer: ' + V.ws.address});
  C.push(!L ? {ok: 0, block: 1, t: 'Subject length', w: 'No subject yet.'} : L <= 50 ? {ok: 1, t: 'Subject length', w: L + ' characters.'} : {ok: 0, t: 'Subject length', w: L + ' characters. Phones show about 40 to 50.'});
  C.push(!br.length ? {ok: 1, t: '[Brackets] to fill', w: 'None left.'} : {ok: 0, block: 1, t: '[Brackets] to fill', w: br.length + ' still to fill: ' + br.slice(0, 2).join(', ') + (br.length > 2 ? ' and more' : '') + '.'});
  return {C, promo: full || imgs >= 2 || links >= 3};
}
/* 19 Dec 2026 (Cammie: "The slogan isn't showing up at the bottom"): a preview's height was measured once, at load; an image that
   lands later (the tagline image under the card) could sit below the cut. Measure again as each image loads, and once more a moment later. */
function fitFrame(f, pad) { const d = f.contentDocument; if (!d) return; const fit = () => { try { f.style.height = (d.documentElement.scrollHeight + pad) + 'px' } catch (e) {} }; fit(); d.querySelectorAll('img').forEach(i => { if (!i.complete) i.addEventListener('load', fit) }); setTimeout(fit, 700) }
function lines(v) { const L = ['Subject: ' + v.subject, 'Preview text: ' + (v.pre || '')]; if (v.design === 'full') L.push('Design: full' + (v.logo === false ? ', no logo row' : '') + (v.text ? '; plain text: ' + v.text.replace(/\s+/g, ' ') : '')); v.blocks.forEach(b => { if (isFullB(b.t)) { L.push(b.t + ': ' + (b.t === 'html' ? b.html.length + ' characters of HTML (' + b.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) + ')' : bWords(b).join(' | '))); return } if (b.t === 'text') paras(b.v).forEach(p => L.push((b.h ? 'Heading: ' : 'Text: ') + p.replace(/\n/g, ' '))); else if (b.t === 'button') L.push('Button: ' + b.label + ' (' + b.link + ')'); else if (b.t === 'image') L.push('Image: ' + (b.alt || b.src)); else L.push(b.t) }); return L }
/* a newsletter opens in the same editor, as a one-email "automation" (isB): its own API actions, its own approval steps */
const blastById = id => (V.blasts || []).find(b => b.id === id);
const blastAsAuto = id => { const b = blastById(id); return b && {id: b.id, name: b.name, state: b.state, paused: false, blast: true, b, approved: b.approved, steps: [{label: 'The email', when: null, service: false, versions: b.versions}]} };
/* opens and clicks (7 Dec 2026, PK-45): the preview says what would be counted once the email really goes, and marks those links (dashed).
   The preview itself records nothing; the email is the server's own, the marks are drawn here only. */
const markOn = () => localStorage.getItem('oa.mark') !== '0';
function trackLine(t) {
  if (!t) return '';
  const sk = {}; (t.skipped || []).forEach(x => { sk[x.why] = (sk[x.why] || 0) + 1 });
  return '<div class="trk"><label><input type="checkbox" id="tmark"' + (markOn() ? ' checked' : '') + '> Mark counted links</label><span><b>When it is really sent:</b> opens counted (an invisible image), '
    + (t.links.length ? t.links.length + ' link' + (t.links.length > 1 ? 's' : '') + ' counted' : 'no links to count') + (Object.keys(sk).length ? '; never counted: ' + Object.entries(sk).map(([k, n]) => n + ' ' + k + (k === 'unsubscribe' ? ' link' : '')).join(', ') : '')
    + '. This preview records nothing.</span></div>';
}
function markTracked(f, t) {
  if (!t || !f.contentDocument) return; const on = markOn(), L = new Set(t.links || []);
  f.contentDocument.querySelectorAll('a[href]').forEach(a => { const hit = L.has(a.getAttribute('href')); a.style.outline = on && hit ? '2px dashed #d97706' : ''; a.style.outlineOffset = on && hit ? '2px' : ''; if (hit) a.title = 'Counted when sent'; else if (on) a.title = 'Never counted' });
}
function wireMark(box, f, t) { const c = box.querySelector('#tmark'); if (c) c.onchange = () => { localStorage.setItem('oa.mark', c.checked ? '1' : '0'); markTracked(f, t) } }
const pct = (a, b) => b ? Math.round(a * 1000 / b) / 10 + '%' : '<span class="dash">–</span>';
function trackTable(r, only) {
  const T = r.stats, A = Object.entries(T.auto).filter(([id]) => !only || id === only).sort((p, q) => q[1].sent - p[1].sent);
  if (!A.length) return '<p class="soft">Nothing has been sent' + (T.days ? ' in the last ' + T.days + ' days' : '') + ', so there is nothing to count yet. Every email that goes out carries an invisible open image and counted links (never sign-in, pay or unsubscribe links). The shadow and the preview record nothing.</p>';
  let h = '<div class="tw"><table class="t trkt"><tr><th>' + (only ? 'Email' : 'Automation / email') + '</th><th class="num">Sent</th><th class="num">Opened</th><th class="num">Open rate</th><th class="num">Clicked</th><th class="num">Click rate</th><th class="num">Clicks</th></tr>';
  const row = (lab, x, cls) => '<tr class="' + cls + '"><td>' + lab + '</td><td class="num">' + nf(x.sent) + '</td><td class="num">' + nf(x.opened) + '</td><td class="num">' + pct(x.opened, x.sent) + '</td><td class="num">' + nf(x.clicked) + '</td><td class="num">' + pct(x.clicked, x.sent) + '</td><td class="num">' + nf(x.clicks) + '</td></tr>';
  A.forEach(([id, x]) => {
    if (!only) h += row('<b>' + esc(r.names[id] || id) + '</b>', x, 'ta');
    x.emails.forEach(e => {
      h += row((only ? '' : '<span class="ind"></span>') + esc(r.steps[id + '|' + e.s] || e.s) + ' <span class="soft tiny">v' + e.v + '</span>', e, 'te');
      if (e.links.length) h += '<tr class="tl"><td colspan="7"><ul class="lnk">' + e.links.map(l => '<li><span class="u" title="' + esc(l.url) + '">' + esc(l.url.replace(/^https?:\/\/(www\.)?/, '')) + '</span><span><b>' + nf(l.clicks) + '</b> click' + (l.clicks === 1 ? '' : 's') + ' · ' + nf(l.people) + ' ' + (l.people === 1 ? 'person' : 'people') + '</span></li>').join('') + '</ul></td></tr>';
    });
  });
  return h + '</table></div>';
}
function drawEditor(aid, si, isB) {
  const a = isB ? blastAsAuto(aid) : byId(aid), st = a && a.steps[si];
  if (!st) { $('#view').innerHTML = '<p>That email is not here. <a href="' + (isB ? '#/blasts' : '#/automations') + '">Back</a></p>'; return }
  const key = isB ? {b: a.id} : {a: a.id, s: si};
  drClose(true); lastField = null; who = who && SAMPLES().some(x => x.id === who.id) ? who : SAMPLES()[0];
  const v = cur(st); E = {a, si, st, s: {subject: v.subject, pre: v.pre, blocks: JSON.parse(JSON.stringify(v.blocks)), design: v.design === 'full' ? 'full' : 'light', logo: v.logo !== false, text: v.text || ''}, dirty: false, gen: ''};
  const svc = !!(st.service || a.purpose === 'service');
  const ro = can('edit') ? '' : ' disabled', s = E.s;
  const chips = '<div class="chips" aria-label="Insert a merge field">' + Object.keys(V.merge).map(k => '<button type="button" class="chip" data-mf="' + k + '"' + ro + '>{' + k + '}</button>').join('') + '</div>';
  const fromCmp = !isB && /\/cmp$/.test(location.hash) && V.review && V.review.ok;
  let h = '<p class="crumb">' + (isB ? '<a href="#/blasts">Newsletters</a> › <a href="#/blasts/' + esc(a.id) + '">' + esc(a.name) + '</a>' : fromCmp ? '<a href="#/approvals">Approvals</a> › <a href="#/approvals/' + esc(a.id) + '/' + si + '">' + esc(a.name + ': ' + st.label) + '</a> › Edit' : '<a href="#/automations">Automations</a> › <a href="#/automations/' + esc(a.id) + '">' + esc(a.name) + '</a>') + (fromCmp ? '' : ' › ' + esc(st.label)) + '</p>'
    + (fromCmp ? '<p class="wk cmpback">' + (can('edit') ? 'Saving makes a new version of this email' + (['Awaiting approval', 'Approved'].includes(a.state) ? ' and sends the automation back to Shadow: it needs approving again' : '') + '. ' : '') + '<a href="#/approvals/' + esc(a.id) + '/' + si + '">Back to the side-by-side</a></p>' : '')
    + '<div class="edtop"><h1>' + esc(isB ? a.name : st.label) + '</h1>' + pill(statusOf(a)) + '<span class="soft tiny">' + (isB ? nf(a.b.reach.count) + ' would get it' : esc(whenText(st.when))) + (st.service ? ' · service email' : '') + ' · version ' + v.v + '</span>'
    + '<div class="r"><label class="pa">Preview as <select id="pas">' + SAMPLES().map(p => '<option value="' + esc(p.id) + '"' + (p.id === who.id ? ' selected' : '') + '>' + esc(p.label || p.first_name) + '</option>').join('') + '</select></label>'
    + '<button class="btn" disabled title="Nothing sends in this build">Test send</button>' + (can('edit') ? '<button class="btn pri" id="save">Save</button>' : '') + '</div></div>'
    + '<div class="ed"><div class="c c1"><section class="panel"><div class="hd"><h2>Inbox line</h2></div><div class="bd">'
    + '<div class="fld"><label class="l" for="e-subject">Subject <span class="cnt" id="sl"></span></label><input id="e-subject" data-f="subject" data-mfok value="' + esc(s.subject) + '"' + ro + '>' + chips + '</div>'
    + '<div class="fld"><label class="l" for="e-pre">Preview text</label><input id="e-pre" data-f="pre" data-mfok value="' + esc(s.pre) + '"' + ro + '><div class="hint">The grey line after the subject in the inbox.</div></div></div></section>'
    + '<section class="panel"><div class="hd"><h2>Design</h2></div><div class="bd"><div class="seg" role="group" aria-label="Design"><button type="button" data-dz="light" aria-pressed="' + (s.design !== 'full') + '"' + ro + '>Light</button><button type="button" data-dz="full" aria-pressed="' + (s.design === 'full') + '"' + ro + '>Full design</button></div><div id="dznote"></div></div></section>'
    + '<section class="panel"><div class="hd"><h2>Blocks</h2></div><div class="bd"><div class="blocks" id="blocks"></div><div id="addb"></div><datalist id="oa-assets">' + V.assets.map(f => '<option value="' + esc(f) + '">').join('') + '</datalist></div></section>'
    + '<section class="panel" id="ptx"></section>'
    + '<section class="panel"><div class="hd"><h2>Merge fields</h2></div><div class="bd"><div class="mfl">' + Object.entries(V.merge).map(([k, l]) => '<div class="mfr"><span class="chip">{' + k + '}</span><span class="soft tiny">' + esc(l) + '. If empty: "' + esc(V.ws.fallbacks[k] || '') + '"</span></div>').join('') + '</div><p class="hint">Fallbacks are set once for the workspace, in Settings.</p></div></section>'
    + brandKit() + '<section class="panel"><div class="hd"><h2>Versions</h2></div><div class="bd"><ul class="vers">' + [...st.versions].reverse().map(x => '<li><span><b>v' + x.v + '</b> ' + esc(when(x.at)) + ' · ' + esc(x.by) + (x.note ? ' · ' + esc(x.note) : '') + '</span>' + (x.v !== v.v && can('edit') ? '<button class="btn sm" data-restore="' + x.v + '">Put this back</button>' : x.v === v.v ? '<span class="soft tiny">current</span>' : '') + '</li>').join('') + '</ul></div></section></div>'
    + '<div class="c c2"><div class="pvw"><section class="panel"><div class="pvbar"><div class="seg" role="group" aria-label="View"><button type="button" data-k="html" aria-pressed="true">Email</button><button type="button" data-k="text" aria-pressed="false">Plain text</button><button type="button" data-k="hdr" aria-pressed="false">Headers</button></div>'
    + '<div class="seg r" role="group" aria-label="Preview size"><button type="button" data-v="phone" aria-pressed="' + (view === 'phone') + '">' + I.phone + 'Phone</button><button type="button" data-v="desktop" aria-pressed="' + (view === 'desktop') + '">' + I.desk + 'Desktop</button></div></div>'
    + '<p class="segnote">The preview is the real email, built by the server from these blocks and the workspace\'s brand kit.</p><div class="inbox" id="pv"></div></section></div></div>'
    + '<div class="c c3"><section class="panel"><div class="hd"><h2>Inbox checks</h2><span class="r soft tiny">Update as you edit</span></div><div class="bd"><ul class="chks" id="chk"></ul></div></section><section class="panel" id="appr"></section></div></div>';
  $('#view').innerHTML = h;
  let pvKind = 'html', tmr = null, seq = 0;
  const pv = async () => {
    const K = checks(s);
    $('#chk').innerHTML = K.C.map(c => '<li class="' + (c.ok ? 'g' : 'a') + (c.block ? ' block' : '') + '"><span class="d">' + (c.ok ? I.ok : I.warn) + '</span><div><b>' + esc(c.t) + '</b><span>' + esc(c.w) + '</span></div></li>').join('');
    $('#sl').textContent = [...s.subject].length + ' characters'; appr();
    clearTimeout(tmr); tmr = setTimeout(async () => {
      const my = ++seq;
      try {
        const r = await post(isB ? 'bpreview' : 'preview', Object.assign({subject: s.subject, pre: s.pre, blocks: s.blocks, design: s.design, logo: s.logo, text: s.text, sample: who.id}, key)); if (my !== seq) return;
        if (!s.text) E.gen = r.text.split('\n\n--\n')[0];
        if (s.design === 'full') { const kb = Math.round(r.html.length / 1024); $('#chk').insertAdjacentHTML('beforeend', '<li class="' + (kb < 90 ? 'g' : 'a') + '"><span class="d">' + (kb < 90 ? I.ok : I.warn) + '</span><div><b>Size</b><span>' + kb + ' KB of HTML. Gmail cuts emails off at about 102 KB.</span></div></li>') }
        const box = $('#pv'); if (!box) return; box.className = 'inbox' + (view === 'phone' ? ' phone' : '');
        const top = '<div class="ih"><div class="tp"><span><b>' + esc(/not-set@invalid/.test(r.headers.From) ? r.headers.From.replace(/<not-set@invalid>/, '(no sending address yet)') : r.headers.From) + '</b></span><span class="tabi' + (K.promo ? ' pr">Likely: Promotions' : '">Likely: Primary inbox') + '</span></div><span class="su">' + esc(r.subject) + '</span>' + (r.pre ? '<span class="pre">' + esc(r.pre) + '</span>' : '') + '<div class="tiny soft">To: ' + esc(r.headers.To) + ' (made up)</div></div>';
        const tl = trackLine(r.track);
        if (pvKind === 'html') { box.innerHTML = top + '<iframe class="pvf" title="Email preview" sandbox="allow-same-origin"></iframe>' + tl; const f = box.querySelector('iframe'); f.srcdoc = r.html; f.onload = () => { try { markTracked(f, r.track); fitFrame(f, 10) } catch (e) {} }; wireMark(box, f, r.track) }
        else if (pvKind === 'text') box.innerHTML = top + '<pre class="txt">' + esc(r.text) + '</pre>' + tl;
        else box.innerHTML = top + '<pre class="txt">' + esc(Object.entries(r.headers).map(([k, x]) => k + ': ' + x).join('\n')) + '\n\n(' + r.bytes + ' bytes as MIME: plain text + HTML)</pre>';
      } catch (e) { fail(e) }
    }, 250);
  };
  const changed = () => { E.dirty = true; pv() };
  const drawBlocks = () => {
    const B = s.blocks, n = B.length;
    const head = (i, ty) => '<div class="bh">' + (can('edit') ? '<span class="grip" title="Drag to move" data-grip="' + i + '">' + I.grip + '</span>' : '') + '<span class="ty">' + ty + '</span>' + (can('edit') ? '<span class="r"><button class="ib2" data-mv="' + i + '" data-dir="-1" aria-label="Move up"' + (i ? '' : ' disabled') + '>' + I.up + '</button><button class="ib2" data-mv="' + i + '" data-dir="1" aria-label="Move down"' + (i < n - 1 ? '' : ' disabled') + '>' + I.down + '</button><button class="ib2 del" data-rm="' + i + '" aria-label="Remove block">' + I.x + '</button></span>' : '') + '</div>';
    $('#blocks').innerHTML = B.map((b, i) => {
      if (isFullB(b.t)) return '<div class="blk full" data-i="' + i + '">' + head(i, (FULLB.find(x => x[0] === b.t) || [, b.t])[1]) + '<div class="bb">' + fullForm(b, i, ro) + '</div></div>';
      if (b.t === 'text') return '<div class="blk" data-i="' + i + '">' + head(i, b.h ? 'Text · heading' : 'Text') + '<div class="bb"><textarea data-b="' + i + '" data-k="v" data-mfok rows="' + (b.h ? 1 : Math.min(10, Math.max(3, paras(b.v).length * 2))) + '" aria-label="Text"' + ro + '>' + esc(b.v) + '</textarea><div class="sm">Style <select data-b="' + i + '" data-k="h"' + ro + '><option value="">Paragraph</option><option value="1"' + (b.h ? ' selected' : '') + '>Heading</option></select><span>A blank line starts a new paragraph.</span></div></div></div>';
      if (b.t === 'image') return '<div class="blk" data-i="' + i + '">' + head(i, 'Image') + '<div class="bb"><div class="sm">File <select data-b="' + i + '" data-k="src"' + ro + '>' + ['<option value="">(choose)</option>'].concat(V.assets.map(f => '<option' + (f === b.src ? ' selected' : '') + '>' + esc(f) + '</option>')).join('') + '</select></div><div class="sm">Alt text <input data-b="' + i + '" data-k="alt" value="' + esc(b.alt || '') + '"' + ro + ' aria-label="Alt text"></div></div></div>';
      if (b.t === 'button') return '<div class="blk" data-i="' + i + '">' + head(i, 'Button') + '<div class="bb"><div class="row2"><input data-b="' + i + '" data-k="label" data-mfok value="' + esc(b.label) + '" placeholder="Label" aria-label="Button label"' + ro + '><input data-b="' + i + '" data-k="link" value="' + esc(b.link) + '" placeholder="https://…" aria-label="Button link"' + ro + '></div></div></div>';
      if (b.t === 'divider') return '<div class="blk dv" data-i="' + i + '">' + head(i, 'Divider') + '<div class="bb"><hr></div></div>';
      return '<div class="blk sp" data-i="' + i + '">' + head(i, 'Spacer') + '<div class="bb">Height <select data-b="' + i + '" data-k="size"' + ro + ' style="width:auto;height:28px">' + [16, 24, 40].map(z => '<option' + ((b.size || 24) === z ? ' selected' : '') + '>' + z + '</option>').join('') + '</select> px</div></div>';
    }).join('') || '<p class="soft tiny">No blocks. Add one below.</p>';
    $$('#blocks [data-b]').forEach(el => { const ev = el.tagName === 'SELECT' ? 'onchange' : 'oninput'; el[ev] = () => { const b = B[+el.dataset.b], k = el.dataset.k; if (k.includes('.')) { const p = k.split('.'); b[p[0]][+p[1]][p[2]] = el.value } else b[k] = k === 'h' && b.t === 'text' ? !!el.value : k === 'size' ? +el.value : el.value; if ((k === 'h' && b.t === 'text') || k === 'c') { const f = document.activeElement && document.activeElement.dataset; const fk = f && f.k, fb = f && f.b; drawBlocks(); if (fk) { const n = $('#blocks [data-b="' + fb + '"][data-k="' + fk + '"]'); if (n) n.focus() } } changed() } });
    $$('#blocks [data-upe]').forEach(x => { const box = x.parentNode, f = box.querySelector('[data-upef]'), inp = box.querySelector('[data-b]'); x.onclick = () => f.click();
      f.onchange = async () => { const file = f.files[0]; f.value = ''; if (!file) return; x.disabled = true; x.textContent = 'Uploading…';
        try { const j = await uploadPhoto(file); inp.value = j.url; inp.oninput(); toast('Photo uploaded.') } catch (e) { fail(e) } x.disabled = false; x.textContent = 'Upload' } });
    $$('#blocks [data-pladd]').forEach(x => x.onclick = () => { B[+x.dataset.pladd].items.push({name: 'Plan', price: '$0', per: 'a month', v: '', label: 'Join', link: '[link]'}); drawBlocks(); changed() });
    $$('#blocks [data-plrm]').forEach(x => x.onclick = () => { const [bi, j] = x.dataset.plrm.split('.').map(Number); B[bi].items.splice(j, 1); drawBlocks(); changed() });
    $$('#blocks [data-mv]').forEach(x => x.onclick = () => { const i = +x.dataset.mv, j = i + +x.dataset.dir; [B[i], B[j]] = [B[j], B[i]]; drawBlocks(); changed() });
    $$('#blocks [data-rm]').forEach(x => x.onclick = () => { B.splice(+x.dataset.rm, 1); drawBlocks(); changed() });
    $$('#blocks .grip').forEach(g => { const el = g.closest('.blk'); g.onmousedown = () => { el.draggable = true } });
    $$('#blocks .blk').forEach(el => {
      el.ondragstart = e => { dragI = +el.dataset.i; el.classList.add('drag'); e.dataTransfer.effectAllowed = 'move' };
      el.ondragend = () => { el.draggable = false; el.classList.remove('drag'); $$('#blocks .over').forEach(x => x.classList.remove('over')) };
      el.ondragover = e => { e.preventDefault(); el.classList.add('over') }; el.ondragleave = () => el.classList.remove('over');
      el.ondrop = e => { e.preventDefault(); const to = +el.dataset.i; if (dragI === null || dragI === to) return; const [m] = B.splice(dragI, 1); B.splice(to, 0, m); dragI = null; drawBlocks(); changed() };
    });
  };
  const appr = () => {
    const SS = isB ? STB : ST, i = SS.indexOf(a.state), K = checks(s);
    const step = '<div class="flowp" aria-label="Approval steps">' + SS.map((x, j) => (j ? '<b class="' + (j <= i ? 'done' : '') + '"></b>' : '') + '<span class="' + (j < i ? 'done' : j === i ? 'cur' : '') + '"' + (x === 'Live' || x === 'Sent' ? ' title="Needs a sender: not in this build"' : '') + '><i>' + (j < i ? '✓' : j + 1) + '</i>' + x + '</span>').join('') + '</div>';
    const ap = a.approved ? 'Last approved by ' + esc(a.approved.by) + ', ' + esc(when(a.approved.at)) + '.' : 'Not approved yet.';
    $('#appr').innerHTML = '<div class="hd"><h2>Approval</h2><span class="r"><a class="tiny" href="' + (isB ? '#/blasts/' + esc(a.id) : V.review && V.review.ok && st.ch !== 'sms' ? '#/approvals/' + esc(a.id) + '/' + si : '#/approvals') + '">' + (!isB && V.review && V.review.ok && st.ch !== 'sms' ? 'Old and new side by side' : 'History and comments') + '</a></span></div><div class="bd">' + step + '<p class="soft tiny" style="margin-bottom:12px">' + ap + (isB ? ' Sending is off in this build: an approved newsletter stays approved and nothing goes out.' : ' Live needs a sender, and this build has none.') + '</p><div class="btnrow">' + (isB ? bButtons(a.b) : stateButtons(a)) + '</div>'
      + (K.C.some(c => c.block && !c.ok) ? '<p class="blockmsg">Approve stays blocked until every blank in [brackets] is filled in (it can go for approval with blanks: they are filled in on the side by side) and the workspace has a postal address.</p>' : '') + '<p class="mailnote">' + I.lock + '<span>The approver gets no email in this build: Approvals shows what waits.</span></p></div>';
    if (isB) wireB(a.b, () => drawEditor(a.id, si, true)); else wireState(a, () => drawEditor(a.id, si));
  };
  drawBlocks(); pv();
  $$('[data-f]').forEach(el => el.oninput = () => { s[el.dataset.f] = el.value; changed() });
  const drawAdd = () => {
    const full = s.design === 'full';
    $('#addb').innerHTML = can('edit') ? '<div class="addb">Add: ' + [['text', 'Text'], ['image', 'Image'], ['button', 'Button'], ['divider', 'Divider'], ['spacer', 'Spacer']].concat(full ? FULLB : []).map(x => '<button class="btn" data-add="' + x[0] + '">+ ' + x[1] + '</button>').join('') + '</div>' : '';
    $$('[data-add]').forEach(b => b.onclick = () => { const t = b.dataset.add; s.blocks.push(isFullB(t) ? newFull(t) : t === 'text' ? {t: 'text', v: 'New paragraph.', h: false} : t === 'image' ? {t: 'image', src: V.assets[0] || '', alt: ''} : t === 'button' ? {t: 'button', label: 'Button', link: '[link]'} : t === 'divider' ? {t: 'divider'} : {t: 'spacer', size: 24}); drawBlocks(); changed() });
    $('#dznote').innerHTML = full
      ? '<p class="dzn promo">' + I.warn + '<span><b>Full design may land in Promotions.</b> Gmail and others file designed emails with photos and several links under Promotions. Use it for offers, news and birthdays.' + (svc ? ' <b>This is a service email: Light is recommended</b> so it reaches the main inbox.' : '') + '</span></p>'
        + '<label class="ck"><input type="checkbox" id="dzlogo"' + (s.logo ? ' checked' : '') + ro + '> Brand logo row at the top (turn off when the design has its own header)</label>'
      : '<p class="soft tiny">Light: the logo, short paragraphs and one button, built from the brand kit. Best for service emails; reads like a note and usually reaches the main inbox. ' + (svc ? 'This is a service email, so Light is the default.' : '') + '</p>';
    const lg = $('#dzlogo'); if (lg) lg.onchange = () => { s.logo = lg.checked; changed() };
    $('#ptx').innerHTML = full ? '<div class="hd"><h2>Plain-text version</h2><span class="r soft tiny">' + (s.text ? 'Your own words' : 'Made from the blocks') + '</span></div><div class="bd"><textarea id="e-text" data-f="text" data-mfok rows="8" placeholder="Empty: made from the blocks (see Plain text in the preview)"' + ro + '>' + esc(s.text) + '</textarea>'
      + '<div class="hint">Every email also goes as plain text. Leave it empty and Outbox writes it from the blocks, or edit it here. The footer (address, unsubscribe) is always added.</div>' + (can('edit') ? '<div class="btnrow" style="margin-top:8px"><button class="btn sm" id="ptfill">Start from the blocks</button>' + (s.text ? '<button class="btn sm" id="ptclr">Go back to automatic</button>' : '') + '</div>' : '') + '</div>' : '';
    const te = $('#e-text'); if (te) te.oninput = () => { s.text = te.value; changed() };
    const pf = $('#ptfill'); if (pf) pf.onclick = () => { s.text = E.gen || ''; drawAdd(); changed() };
    const pc = $('#ptclr'); if (pc) pc.onclick = () => { s.text = ''; drawAdd(); changed() };
  };
  $$('[data-dz]').forEach(b => b.onclick = () => {
    const to = b.dataset.dz; if (to === s.design) return;
    if (to === 'full' && svc && !confirm('This is a service email. Light is recommended so it reaches the main inbox; full design may land in Promotions. Use full design anyway?')) return;
    if (to === 'light') { const n = s.blocks.filter(x => isFullB(x.t)).length; if (n && !confirm(n + ' full-design block' + (n > 1 ? 's' : '') + ' (hero, band, offer, columns, plans, big button, custom HTML) will be taken out. Switch to Light?')) return; s.blocks = s.blocks.filter(x => !isFullB(x.t)); }
    s.design = to; $$('[data-dz]').forEach(x => x.setAttribute('aria-pressed', x.dataset.dz === to)); drawAdd(); drawBlocks(); changed() });
  drawAdd();
  $$('[data-mf]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => {
    const ae = document.activeElement, el = ae && ae.matches && ae.matches('[data-mfok]') ? ae : lastField && document.body.contains(lastField) ? lastField : $('#e-subject'), t = '{' + b.dataset.mf + '}', p = el.selectionStart ?? el.value.length;
    el.value = el.value.slice(0, p) + t + el.value.slice(el.selectionEnd ?? p); el.focus(); el.setSelectionRange(p + t.length, p + t.length); el.dispatchEvent(new Event('input')) } });
  $('#pas').onchange = e => { who = SAMPLES().find(p => p.id === e.target.value); pv() };
  $$('[data-k]').forEach(b => b.onclick = () => { pvKind = b.dataset.k; $$('[data-k]').forEach(x => x.setAttribute('aria-pressed', x === b)); pv() });
  $$('[data-v]').forEach(b => b.onclick = () => { view = b.dataset.v; $$('[data-v]').forEach(x => x.setAttribute('aria-pressed', x === b)); pv() });
  if ($('#save')) $('#save').onclick = async () => { try { const r = await post(isB ? 'bsave' : 'save', Object.assign({subject: s.subject, pre: s.pre, blocks: s.blocks, design: s.design, logo: s.logo, text: s.text}, key)); if (r.same) { toast('No changes to save.'); return } await load(true); toast('Saved as version ' + r.v + '.' + (r.state !== a.state && a.state !== 'Draft' && (r.state === 'Shadow' || isB) ? ' It needs approving again.' : '')); drawEditor(a.id, si, isB) } catch (e) { fail(e) } };
  $$('[data-restore]').forEach(b => b.onclick = async () => { try { const r = await post(isB ? 'brestore' : 'restore', Object.assign({v: +b.dataset.restore}, key)); await load(true); toast('Put back as version ' + r.v + '.'); drawEditor(a.id, si, isB) } catch (e) { fail(e) } });
}
function brandKit(inSettings) {
  const B = V.ws.brand, C = B.colors;
  return '<section class="panel' + (inSettings ? ' wide' : '') + '"><div class="hd"><h2>Brand kit</h2><span class="r"><span class="lock">' + I.lock + (inSettings ? (can('settings') || can('brand') ? 'Edit above' : 'Owner edits') : 'Locked') + '</span></span></div><div class="bd"><div class="bk">'
    + '<div class="rw"><span>Logo</span><span class="lg">' + (B.logo ? '<img src="' + OA + 'a.php?w=' + encodeURIComponent(WS) + '&f=' + encodeURIComponent(B.logo) + '" alt="' + esc(B.logoAlt) + '">' : '<span class="soft">No logo file: the name is used.</span>') + '</span></div>'
    + '<div class="rw"><span>Colours</span><span class="sw3">' + [['button', 'Button'], ['buttonText', 'Button text'], ['heading', 'Headings'], ['text', 'Text'], ['bg', 'Background']].map(([k, l]) => '<span title="' + l + '"><i style="background:' + esc(C[k]) + '"></i>' + esc(C[k]) + '</span>').join('') + '</span></div>'
    + (B.taglineImg ? '<div class="rw"><span>Tagline</span><span class="lg"><img src="' + OA + 'a.php?w=' + encodeURIComponent(WS) + '&f=' + encodeURIComponent(B.taglineImg) + '" alt="' + esc(B.tagline || '') + '"></span></div>' : '')
    + '<div class="rw fo"><span>Fonts</span><span>' + esc(B.fontHeading) + ' headings, ' + esc(B.fontBody) + ' body. Arial where an inbox blocks web fonts.</span></div>'
    + '<div class="rw"><span>Footer</span><span>' + esc(V.ws.name) + (V.ws.address ? ', ' + esc(V.ws.address) : ' <b>(no postal address yet)</b>') + '. Unsubscribe link. Sign-off: ' + esc(B.signoff || '(none)') + '</span></div>'
    + '<div class="bk ok">' + I.ok + 'Every email stays on-brand automatically</div></div></div></section>';
}

/* ---------- 4. Approvals */
function diffHTML(a, k) {
  const was = a.approved && a.approved.versions && a.approved.versions[k]; if (!was) return '<p class="soft tiny">Not approved before: nothing to compare yet.</p>';
  const now = lines(cur(a.steps[k])), old = lines(was), gone = old.filter(x => !now.includes(x)), add = now.filter(x => !old.includes(x));
  if (!gone.length && !add.length) return '<p class="soft tiny">No changes since it was approved (' + esc(when(a.approved.at)) + ').</p>';
  let h = '<div class="diff"><div class="dhd"><span>Approved ' + esc(when(a.approved.at)) + '</span><span>Now</span></div>';
  for (let i = 0; i < Math.max(gone.length, add.length); i++) h += '<div class="dr"><span class="o">' + esc(gone[i] || '') + '</span><span class="n">' + esc(add[i] || '') + '</span></div>';
  return h + '</div>';
}
function drawApprovals() {
  if (V.review && V.review.ok) return drawApprovals2();
  const W = V.automations.filter(a => a.state === 'Awaiting approval'), R = V.automations.filter(a => a.state === 'Approved');
  const item = a => '<article class="aitem"><div class="ah"><div><h3>' + esc(a.name) + ' ' + pill(a.state) + '</h3><p class="meta">Sent for approval by <b>' + esc((a.sentForApproval || {}).by || '') + '</b>, ' + esc(when((a.sentForApproval || {}).at)) + ' · ' + a.steps.length + ' email' + (a.steps.length > 1 ? 's' : '') + ' · would match ' + nf(a.week.people) + ' this week</p></div><a class="btn" href="#/automations/' + esc(a.id) + '">Open</a></div>'
    + '<div class="ab"><div>' + a.steps.map((s, k) => '<h4>' + esc(s.label) + ': ' + esc(cur(s).subject) + ' <a class="tiny" href="#/edit/' + esc(a.id) + '/' + k + '">Open in the editor</a></h4>' + diffHTML(a, k)).join('')
    + '<h4 style="margin-top:16px">History</h4><ul class="hist">' + [...a.hist].reverse().slice(0, 12).map(x => '<li class="' + (x.ap ? 'ap' : '') + '"><span><b>' + esc(x.by) + '</b> ' + esc(x.what) + ' · ' + esc(when(x.at)) + '</span></li>').join('') + '</ul></div>'
    + '<div><h4>Comments</h4><div class="thread">' + (a.thread.length ? a.thread.map(c => '<div class="cm"><span class="av">' + esc(c.by.split(/\s+/).map(x => x[0]).join('').slice(0, 2)) + '</span><div><div class="w"><b>' + esc(c.by) + '</b>' + esc(when(c.at)) + '</div><p>' + esc(c.text) + '</p></div></div>').join('') : '<p class="soft tiny">No comments yet.</p>') + '</div>'
    + (can('comment') ? '<div class="reply"><textarea id="rp-' + esc(a.id) + '" rows="2" placeholder="Add a comment, or say what to change" aria-label="Comment"></textarea><div><button class="btn sm" data-post="' + esc(a.id) + '">Comment</button></div></div>' : '') + '</div></div>'
    + '<div class="af">' + (a.blockers.length ? '<p class="blockmsg" style="flex-basis:100%;margin:0">Approve is blocked: ' + esc(a.blockers.join(' ')) + '</p>' : '')
    + (can('approve') ? '<button class="btn" data-chg="' + esc(a.id) + '">Ask for changes</button><button class="btn pri" data-ok="' + esc(a.id) + '"' + (a.blockers.length ? ' disabled' : '') + '>Approve</button>' : '<span class="soft tiny">Only the workspace\'s approver can approve.</span>') + '</div></article>';
  let h = '<div class="ph"><h1>Approvals</h1><span class="soft">' + W.length + ' waiting</span></div><p class="intro">Each automation goes Draft → Shadow → Awaiting approval → Approved → Live. ' + (V.ws.ownerMayApprove ? 'In this workspace the owner may approve.' : 'In this workspace only the approver approves.') + ' Any later change to the words or rules comes back here. Live needs a sender, and this build has none.</p>'
    + '<section><div class="aq">' + (W.length ? W.map(item).join('') : '<p class="soft">No automation is waiting.</p>') + '</div></section>'
    + ((V.blasts || []).some(b => b.state === 'Awaiting approval') ? '<section class="sec"><h2>Newsletters waiting</h2>' + V.blasts.filter(b => b.state === 'Awaiting approval').map(b => '<article class="aitem"><div class="ah"><div><h3>' + esc(b.name) + ' ' + pill(b.state) + '</h3><p class="meta">' + esc(cur(b).subject) + ' · ' + nf(b.reach.count) + ' would get it</p></div><a class="btn" href="#/blasts/' + esc(b.id) + '">Open</a></div></article>').join('') + '</section>' : '')
    + '<section class="sec"><h2>Approved</h2>' + (R.length ? R.map(a => '<article class="aitem"><div class="ah"><div><h3>' + esc(a.name) + ' ' + pill(a.state) + '</h3><p class="meta">Approved by <b>' + esc(a.approved.by) + '</b>, ' + esc(when(a.approved.at)) + '. Waiting for a sender.</p></div><a class="btn" href="#/automations/' + esc(a.id) + '">Open</a></div></article>').join('') : '<p class="soft">None.</p>') + '</section>';
  $('#view').innerHTML = h;
  const st = async (id, to, note) => { try { await post('state-to', {a: id, to, note}); await load(true); drawApprovals(); toast(to === 'Approved' ? 'Approved.' : 'Sent back with your comment.') } catch (e) { fail(e) } };
  $$('[data-ok]').forEach(b => b.onclick = () => st(b.dataset.ok, 'Approved'));
  $$('[data-chg]').forEach(b => b.onclick = () => { const t = $('#rp-' + CSS.escape(b.dataset.chg)); if (!t.value.trim()) { t.focus(); toast('Say what to change in a comment first.'); return } st(b.dataset.chg, 'Shadow', t.value.trim()) });
  $$('[data-post]').forEach(b => b.onclick = async () => { const t = $('#rp-' + CSS.escape(b.dataset.post)); if (!t.value.trim()) { t.focus(); return } try { await post('comment', {a: b.dataset.post, text: t.value.trim()}); await load(true); drawApprovals() } catch (e) { fail(e) } });
}

/* ---------- 5. Results: the shadow readout */
/* ---------- 4b. Approvals by email, and old and new side by side (10 Dec 2026, peak-email-approve; Matthew: "In the approval sectin for the
   patch retention show the name of the email. And when it gets clicked have a side by side comparison with the old version against the
   new version. allow Cammie to approve or decline and then allow her to make notes and changes to the email"). Matthew always; the
   client's team (Cammie on Peak) only while Matthew's switch in Settings is on (api.php reviewteam; off by default). Approving never
   turns sending on: nothing sends in this build. */
const apV = (a, k) => a.approved && a.approved.versions && a.approved.versions[k] ? a.approved.versions[k].v : null;
const emailName = (a, s) => a.name + ': ' + s.label;
/** the emails of an automation worth a look: every email of one waiting for approval; otherwise those whose words changed since the last approval (or, never approved, since the first version) */
function changedEmails(a, all) {
  return a.steps.map((s, k) => ({s, k})).filter(({s, k}) => s.ch !== 'sms' && !s.unwired && s.versions.length && (all || (apV(a, k) !== null ? apV(a, k) !== cur(s).v : s.versions.length > 1)));
}
function emRow(a, s, k) {
  const ap = apV(a, k), from = ap !== null ? ap : s.versions[0].v, now = cur(s).v, patch = a.origin && a.origin.src === 'patch';
  const what = from === now ? 'v' + now + (ap !== null ? ', as approved' : ', the only version') : (ap !== null ? 'approved v' + ap : patch ? 'Patch\'s words v' + from : 'first version v' + from) + ' → now v' + now;
  const nb = (a.blanks || {})[k] || 0;   /* 14 Dec 2026: blanks to fill in, on the side by side */
  return '<a class="emrow" href="#/approvals/' + esc(a.id) + '/' + k + '"><span class="emn"><b>' + esc(emailName(a, s)) + '</b><small>' + esc(cur(s).subject) + '</small></span><span class="emv">' + esc(what) + (nb ? '<span class="bkn">' + nb + ' blank' + (nb === 1 ? '' : 's') + ' to fill in</span>' : '') + '</span><span class="emgo">' + (nb ? 'Fill in ›' : 'Compare ›') + '</span></a>';
}
function drawApprovals2() {
  const W = V.automations.filter(a => a.state === 'Awaiting approval'), R = V.automations.filter(a => a.state === 'Approved');
  const C = V.automations.filter(a => a.state !== 'Awaiting approval' && a.state !== 'Draft').map(a => ({a, E: changedEmails(a)})).filter(x => x.E.length);
  const nW = W.reduce((n, a) => n + changedEmails(a, true).length, 0), nC = C.reduce((n, x) => n + x.E.length, 0);
  const card = (a, E, meta) => '<article class="aitem"><div class="ah"><div><h3>' + esc(a.name) + ' ' + pill(statusOf(a)) + '</h3><p class="meta">' + meta + '</p></div><a class="btn sm" href="#/automations/' + esc(a.id) + '">Open the automation</a></div>'
    + '<div class="emlist">' + E.map(({s, k}) => emRow(a, s, k)).join('') + '</div>' + (a.blockers.length && a.state === 'Awaiting approval' ? '<p class="blockmsg" style="margin:0 16px 12px">Approve is blocked: ' + esc(a.blockers.join(' ')) + '</p>' : '') + '</article>';
  let h = '<div class="ph"><h1>Approvals</h1><span class="soft">' + nW + ' email' + (nW === 1 ? '' : 's') + ' waiting</span></div>'
    + '<p class="intro">Each email by name. Open one to see the old words and the new side by side, exactly as Outbox would send them, then approve, decline with a note, or change it. ' + (can('approve') ? 'You can approve here.' : V.ws.ownerMayApprove ? 'Here the owner may approve.' : 'Here only the client\'s approver approves' + (V.me.super ? ' ("Owner may approve" is off in Settings)' : '') + '.') + ' <b>Approving never turns sending on: nothing sends in this build.</b></p>'
    + (V.review.team ? '<p class="wk">' + (V.review.on ? '<b>' + esc(V.review.team.join(', ')) + '</b> can see this and approve (your switch in <a href="#/settings">Settings</a> is on).' : 'Only you see this view. <b>' + esc(V.review.team.join(', ')) + '</b> still gets the old Approvals page and cannot approve until you switch it on in <a href="#/settings">Settings</a>.') + '</p>' : '')
    + '<section class="sec"><h2>Waiting for approval</h2>' + (W.length ? W.map(a => card(a, changedEmails(a, true), 'Sent for approval by <b>' + esc((a.sentForApproval || {}).by || '') + '</b>, ' + esc(when((a.sentForApproval || {}).at)) + ' · approving it approves its ' + changedEmails(a, true).length + ' email' + (changedEmails(a, true).length === 1 ? '' : 's') + ' together')).join('') : '<p class="soft">No automation is waiting for approval.</p>') + '</section>'
    + '<section class="sec"><h2>Changed since the last approval <span class="soft" style="font-weight:400;font-size:13px">' + nC + ' email' + (nC === 1 ? '' : 's') + '</span></h2><p class="soft tiny" style="margin-bottom:10px">Not sent for approval yet. Never approved: compared with ' + (V.ws.patchList ? 'Patch\'s words or ' : '') + 'the first version.</p>'
    + (C.length ? C.map(x => card(x.a, x.E, x.a.approved ? 'Approved by <b>' + esc(x.a.approved.by) + '</b>, ' + esc(when(x.a.approved.at)) + '; changed since' : 'Not approved yet')).join('') : '<p class="soft">Nothing changed.</p>') + '</section>'
    + ((V.blasts || []).some(b => b.state === 'Awaiting approval') ? '<section class="sec"><h2>Newsletters waiting</h2>' + V.blasts.filter(b => b.state === 'Awaiting approval').map(b => '<article class="aitem"><div class="ah"><div><h3>' + esc(b.name) + ' ' + pill(b.state) + '</h3><p class="meta">' + esc(cur(b).subject) + ' · ' + nf(b.reach.count) + ' would get it</p></div><a class="btn" href="#/blasts/' + esc(b.id) + '">Open</a></div></article>').join('') + '</section>' : '')
    + '<section class="sec"><h2>Approved</h2>' + (R.length ? R.map(a => '<article class="aitem"><div class="ah"><div><h3>' + esc(a.name) + ' ' + pill(a.state) + '</h3><p class="meta">Approved by <b>' + esc(a.approved.by) + '</b>, ' + esc(when(a.approved.at)) + '. Waiting for a sender.</p></div><a class="btn" href="#/automations/' + esc(a.id) + '">Open</a></div></article>').join('') : '<p class="soft">None.</p>') + '</section>';
  $('#view').innerHTML = h;
}
/* the brand redraft (14 Dec 2026, brand.php): Matthew only. When the brand guide interview in the Marketing Calendar is finished, every email gets a new version
   in its words; Rebuild does it again (his own login only). */
function brandGuidePanel() {
  const B = V.brand; if (!B) return '';
  const R = B.run, st = !B.guide ? 'No guide yet' : B.running ? 'Redrafting now' : B.pending ? 'Waiting to start' : 'Done';
  return '<section class="panel"><div class="hd"><h2>Brand guide</h2><span class="r"><b>' + esc(st) + '</b></span></div><div class="bd">'
    + '<p class="soft" style="font-size:13px;margin-bottom:8px">' + (B.guide ? 'From the brand interview in the Marketing Calendar, finished ' + esc(when(B.guide.at)) + (B.guide.by ? ' by ' + esc(B.guide.by) : '') + '. <b>' + nf(B.redrafted) + ' of ' + nf(B.emails) + '</b> emails are redrafted to it.' : 'When the brand interview in the Marketing Calendar is finished, every email here gets a new version in its voice and look, waiting in Approvals. Until then nothing changes.') + ' Links, merge fields, pictures, facts and the footer stay as they are. Nothing sends.</p>'
    + (R ? '<p class="soft tiny" style="margin-bottom:8px">Last run: ' + esc(when(R.started)) + ' by ' + esc(R.by) + (R.force ? ' (every email again)' : '') + ', ' + nf(R.done) + ' redrafted' + (R.failed.length ? ', ' + R.failed.length + ' not kept (left as they were)' : '') + (R.skipped.length ? ', ' + R.skipped.length + ' skipped' : '') + ', $' + Number(R.usd || 0).toFixed(2) + (R.ended ? '' : ', not finished') + '.</p>'
      + (R.failed.length ? '<ul class="gate">' + R.failed.slice(0, 12).map(f => '<li><span><b>' + esc(f.email) + '</b>: ' + esc(f.why) + '</span></li>').join('') + '</ul>' : '') : '')
    + (B.mayRun ? '<button class="btn" id="s-bg"' + (!B.guide || B.running ? ' disabled' : '') + '>Rebuild from the brand guide</button>' : '<p class="hint">Only your own login starts a rebuild.</p>') + '</div></section>';
}
const CMP = {o: 0, n: 0, view: window.matchMedia && matchMedia('(max-width:900px)').matches ? 'phone' : 'desktop', tab: 'new', key: ''};
async function drawCompare(aid, si) {
  const a = byId(aid), s = a && a.steps[si];
  if (!s || s.ch === 'sms') { $('#view').innerHTML = '<p>That email is not here. <a href="#/approvals">Back to Approvals</a></p>'; return }
  const key = aid + '/' + si, myHash = location.hash; if (CMP.key !== key) { CMP.key = key; CMP.o = 0; CMP.n = 0; CMP.tab = 'new' }
  $('#view').innerHTML = '<p class="crumb"><a href="#/approvals">Approvals</a> › ' + esc(emailName(a, s)) + '</p><p class="soft">Building both versions…</p>';
  let r; try { r = await api('compare', null, {w: WS, a: aid, s: si, o: CMP.o || '', n: CMP.n || ''}) } catch (e) { $('#view').innerHTML = '<p class="crumb"><a href="#/approvals">Approvals</a></p><p>' + esc(e.message) + '</p>'; return }
  if (location.hash !== myHash) return;
  CMP.o = r.old.v; CMP.n = r.new.v;
  const vopt = sel => r.versions.map(x => '<option value="' + x.v + '"' + (x.v === sel ? ' selected' : '') + '>v' + x.v + (x.tag ? ' · ' + esc(x.tag) : '') + ' · ' + esc(when(x.at)) + '</option>').join('');
  const others = a.steps.map((x, k) => ({x, k})).filter(({x, k}) => k !== si && x.ch !== 'sms' && !x.unwired);
  const waiting = a.state === 'Awaiting approval', mine = r.mine.length ? r.mine : [];
  const pane = (w, side) => '<section class="cmpp ' + side + (CMP.tab === side ? ' on' : '') + '" data-side="' + side + '"><div class="cmph"><span class="cmpl">' + (side === 'old' ? 'Old' : 'New') + '</span>'
    + '<label class="cmpv">Version <select data-pick="' + side + '" aria-label="' + (side === 'old' ? 'Old' : 'New') + ' version">' + vopt(w.v) + '</select></label></div>'
    + '<p class="cmpmeta">' + esc(when(w.at)) + ' · ' + esc(w.by) + ' · ' + (w.design === 'full' ? 'Full design' : 'Light') + (w.note ? ' · ' + esc(w.note) : '') + '</p>'
    + '<div class="inbox' + (CMP.view === 'phone' ? ' phone' : '') + '"><div class="ih"><span class="cfrom"><small class="soft">From</small> ' + esc(/not-set@invalid/.test(w.from) ? w.from.replace(/<not-set@invalid>/, '(no sending address yet)') : w.from) + '</span><span class="su"><small class="soft">Subject</small> ' + esc(w.subject) + '</span>' + '<span class="pre"><small class="soft">Preview text</small> ' + (w.pre ? esc(w.pre) : '<i>(none)</i>') + '</span></div>'
    + '<iframe class="pvf" title="' + (side === 'old' ? 'Old' : 'New') + ' version, v' + w.v + '" sandbox="allow-same-origin"></iframe></div></section>';
  const same = r.old.v === r.new.v;
  /* the blanks (14 Dec 2026, Matthew: "Give cammie the option to fill in the blanks right then an there"): each [bracket] of the current
     version as a field, the bracket text as its hint; one Save makes a new version and keeps it waiting for approval */
  const bl = r.blanks || [], bS = r.blankSteps || {}, nAll = Object.values(bS).reduce((x, y) => x + y, 0), nb = bl.length, pl = n => n + ' blank' + (n === 1 ? '' : 's');
  const otherBl = others.filter(({k}) => bS[k]);
  const bkInput = (b, j) => '<input id="bk' + j + '" data-bk="' + j + '" type="' + (b.kind === 'words' ? 'text' : 'url') + '" autocomplete="off" maxlength="500" placeholder="' + (b.kind === 'photo' ? 'Upload a photo, or paste its web address' : b.kind === 'link' ? 'The web address, https://…' : 'Type what goes here') + '">';
  /* 14 Dec 2026: a photo blank has Upload a photo (her phone's camera roll or camera; a file on a computer) and shows the photo it will use */
  const bkField = (b, j) => '<div class="bk"><label for="bk' + j + '" class="bkk">' + esc(b.key) + '</label>'
    + (r.can.edit ? (b.kind === 'photo' ? '<div class="bkup">' + bkInput(b, j) + '<button type="button" class="btn" data-up="' + j + '">Upload a photo</button><input type="file" accept="image/*" class="hide" data-upf="' + j + '"></div><div class="bkth" data-th="' + j + '" aria-live="polite"></div>' : bkInput(b, j))
      + (b.line ? '<label class="bkleave"><input type="checkbox" data-bl="' + j + '"> Leave this line out</label>' : '') : '') + '</div>';
  const blanksBox = nb ? '<div class="blanks" id="blanks"><p class="bkh"><b>' + (waiting && r.can.approve ? 'Fill in the ' + pl(nb) + ' below to approve.' : 'This email has ' + pl(nb) + ' to fill in before it can be approved.') + '</b></p>'
      + (r.can.edit ? '<p class="soft tiny">Type what goes in each one. A link needs its web address; a photo: upload your own, or paste its web address. Saving makes a new version of this email' + (waiting ? ' and it stays waiting for approval' : '') + (r.new.v !== r.currentV ? ' (from the current version, v' + r.currentV + ')' : '') + '.</p>' : '')
      + bl.map(bkField).join('') + (r.can.edit ? '<div class="btnrow"><button class="btn pri" id="bksave">Save the blanks</button></div>' : '') + '</div>' : '';
  const blanksElse = otherBl.length ? '<p class="soft tiny bko">' + (nb ? 'Its other emails have ' + pl(nAll - nb) + ' more: ' : 'Fill in the ' + pl(nAll) + ' in its other emails to approve: ') + otherBl.map(({x, k}) => '<a href="#/approvals/' + esc(a.id) + '/' + k + '">' + esc(x.label) + ' (' + bS[k] + ')</a>').join(', ') + '.</p>' : '';
  const other = r.waitBlockers || [];
  let h = '<p class="crumb"><a href="#/approvals">Approvals</a> › ' + esc(r.name) + '</p>'
    + '<div class="ph"><h1>' + esc(r.name) + '</h1>' + pill(statusOf(a)) + '<div class="r"><a class="btn" href="#/automations/' + esc(a.id) + '">The automation</a>' + (r.can.edit ? '<a class="btn pri" href="#/edit/' + esc(a.id) + '/' + si + '/cmp">Edit this email</a>' : '<a class="btn" href="#/edit/' + esc(a.id) + '/' + si + '">Open in the editor</a>') + '</div></div>'
    + '<div class="cmpbar"><span class="soft tiny">Old: ' + (r.approvedV !== null ? 'the last approved version' : r.a.src === 'patch' ? 'Patch\'s words (the first version)' : 'the first version') + ' unless you pick another. New: the current version. Shown as ' + esc(r.person || 'a sample person') + ' would get it; nothing is recorded.</span>'
    + '<div class="seg r" role="group" aria-label="Preview size"><button type="button" data-cv="phone" aria-pressed="' + (CMP.view === 'phone') + '">' + I.phone + 'Phone</button><button type="button" data-cv="desktop" aria-pressed="' + (CMP.view === 'desktop') + '">' + I.desk + 'Desktop</button></div></div>'
    + (same ? '<p class="wk">Both sides show version ' + r.old.v + (r.versions.length === 1 ? ': this email has only one version.' : '. Pick another version on one side.') + '</p>' : '')
    + '<div class="cmptabs seg" role="group" aria-label="Old or new"><button type="button" data-ct="old" aria-pressed="' + (CMP.tab === 'old') + '">Old · v' + r.old.v + '</button><button type="button" data-ct="new" aria-pressed="' + (CMP.tab === 'new') + '">New · v' + r.new.v + '</button></div>'
    + '<div class="cmpg">' + pane(r.old, 'old') + pane(r.new, 'new') + '</div>'
    + '<div class="cmpf"><section class="panel"><div class="hd"><h2>Decision</h2><span class="r">' + pill(statusOf(a)) + '</span></div><div class="bd">'
    + (other.length ? '<div class="blockmsg"><b>Approve is blocked</b> until these are fixed' + (a.steps.length > 1 ? ' (the whole automation; this email\'s own are marked)' : '') + ':<ul>' + other.map(b => '<li' + (mine.includes(b) ? ' class="minebl"' : '') + '>' + esc(b) + '</li>').join('') + '</ul></div>' : '')
    + blanksBox + blanksElse
    + (waiting ? (r.can.approve
        ? '<p class="soft tiny">Approving approves the automation "' + esc(a.name) + '"' + (others.length ? ' with all ' + (others.length + 1) + ' of its emails' : '') + '. It does not send anything: sending stays off.</p><div class="btnrow"><button class="btn pri" id="cmpok"' + (r.blockers.length ? ' disabled' : '') + '>Approve</button><button class="btn" id="cmpno">Decline</button></div>'
          + '<div class="hide" id="cmpdecl"><label class="l" for="cmpdn">What should change? (needed to decline)</label><textarea id="cmpdn" rows="3" placeholder="e.g. Use our winter hours, and drop the second paragraph."></textarea><div class="btnrow" style="margin-top:6px"><button class="btn pri" id="cmpdgo">Decline with this note</button><button class="btn" id="cmpdx">Cancel</button></div><p class="soft tiny">It goes back to Shadow with your note, for changes.</p></div>'
        : '<p class="soft tiny">Waiting for the workspace\'s approver. ' + (V.ws.ownerMayApprove ? '' : 'The owner can approve here only if "Owner may approve" is on in Settings.') + '</p>')
      : a.state === 'Approved' ? '<p class="soft tiny">Approved by ' + esc(a.approved.by) + ', ' + esc(when(a.approved.at)) + '. Live needs a sender, and this build has none.</p>'
      : '<p class="soft tiny">' + esc(a.state) + ': not sent for approval yet.' + (nAll && !other.length && a.state === 'Shadow' ? ' It can go for approval with its blanks: they are filled in here before approving.' : '') + '</p>' + (r.can.edit && a.state === 'Shadow' ? '<div class="btnrow"><button class="btn" id="cmpsend"' + (other.length ? ' disabled title="Fix what blocks it first"' : '') + '>Send for approval</button></div>' : ''))
    + '</div></section>'
    + '<section class="panel"><div class="hd"><h2>Notes</h2><span class="r soft tiny">On "' + esc(a.name) + '"</span></div><div class="bd"><div class="thread">' + (a.thread.length ? [...a.thread].reverse().map(c => '<div class="cm' + (c.s === si ? ' here' : '') + '"><span class="av">' + esc(c.by.split(/\s+/).map(x => x[0]).join('').slice(0, 2)) + '</span><div><div class="w"><b>' + esc(c.by) + '</b>' + esc(when(c.at)) + (c.step ? ' · on ' + esc(c.step) : '') + '</div><p>' + esc(c.text) + '</p></div></div>').join('') : '<p class="soft tiny">No notes yet.</p>') + '</div>'
    + (r.can.comment ? '<div class="reply"><textarea id="cmpnote" rows="2" placeholder="A note on this email" aria-label="Note"></textarea><div><button class="btn sm" id="cmpnb">Add note</button></div></div>' : '') + '</div></section>'
    + '<section class="panel"><div class="hd"><h2>This automation</h2></div><div class="bd">' + (others.length ? '<p class="soft tiny" style="margin-bottom:6px">Its other emails:</p><div class="emlist sm">' + others.map(({x, k}) => emRow(a, x, k)).join('') + '</div>' : '<p class="soft tiny">This is its only email.</p>')
    + '<h4 style="margin:12px 0 6px;font-size:12.5px">History</h4><ul class="hist">' + [...a.hist].reverse().slice(0, 8).map(x => '<li class="' + (x.ap ? 'ap' : '') + '"><span><b>' + esc(x.by) + '</b> ' + esc(x.what) + ' · ' + esc(when(x.at)) + '</span></li>').join('') + '</ul></div></section></div>';
  $('#view').innerHTML = h;
  for (const [side, w] of [['old', r.old], ['new', r.new]]) { const f = $('.cmpp.' + side + ' iframe'); f.srcdoc = w.html; f.onload = () => { try { if (side === 'new' && nb) markBlanks(f.contentDocument); fitFrame(f, 24) } catch (e) {} } }
  if ($('#bksave')) $('#bksave').onclick = async () => {
    const fills = {}, leave = []; bl.forEach((b, j) => { const v = $('#bk' + j).value.trim(), x = $('[data-bl="' + j + '"]'); if (x && x.checked) leave.push(b.key); else if (v) fills[b.key] = v });
    if (!Object.keys(fills).length && !leave.length) { const f = $('[data-bk]'); if (f) f.focus(); toast('Type in a blank first.'); return }
    try { const x = await post('fill', {a: a.id, s: si, v: r.currentV, fills, leave}); await load(true); CMP.n = 0;
      toast('Saved as version ' + x.v + '.' + (x.blanksLeft ? ' ' + pl(x.blanksLeft) + ' left in this automation.' : x.state === 'Awaiting approval' && r.can.approve ? ' No blanks left: you can approve it now.' : ' No blanks left.')); again() } catch (e) { fail(e) }
  };
  $$('[data-bl]').forEach(x => x.onchange = () => { const f = $('#bk' + x.dataset.bl); f.disabled = x.checked; if (x.checked) f.value = '' });
  /* the photo blanks: Upload a photo fills the box with the photo's own address; a pasted address shows its photo too */
  const thumb = j => { const u = $('#bk' + j).value.trim(), t = $('[data-th="' + j + '"]'); if (!t) return;
    if (!/^https:\/\/\S+$/i.test(u)) { t.innerHTML = u && /^http:/i.test(u) ? '<p class="bkerr">A photo needs an address starting https://.</p>' : ''; return }
    const src = r.photoBase && u.startsWith(r.photoBase) ? OA + u.slice(r.photoBase.length) : u;
    t.innerHTML = '<img alt="The photo for this blank" src="' + esc(src) + '">'; t.querySelector('img').onerror = () => { t.innerHTML = '<p class="bkerr">That address doesn\'t show a photo. Check it, or upload the photo instead.</p>' } };
  $$('[data-th]').forEach(t => { const j = t.dataset.th, f = $('#bk' + j); let tm; f.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => thumb(j), 400) }) });
  $$('[data-up]').forEach(x => { const j = x.dataset.up, f = $('[data-upf="' + j + '"]'); x.onclick = () => f.click();
    f.onchange = async () => { const file = f.files[0]; f.value = ''; if (!file) return; x.disabled = true; x.textContent = 'Uploading…'; $('[data-th="' + j + '"]').innerHTML = '<p class="soft tiny">Uploading the photo…</p>';
      try { const u = await uploadPhoto(file); $('#bk' + j).value = u.url; thumb(j); toast('Photo uploaded. Save the blanks to use it.') } catch (e) { $('[data-th="' + j + '"]').innerHTML = ''; fail(e) }
      x.disabled = false; x.textContent = 'Upload a photo' } });
  const again = () => drawCompare(aid, si);
  $$('[data-pick]').forEach(x => x.onchange = () => { CMP[x.dataset.pick === 'old' ? 'o' : 'n'] = +x.value; again() });
  $$('[data-cv]').forEach(b => b.onclick = () => { if (CMP.view === b.dataset.cv) return; CMP.view = b.dataset.cv; again() });   /* drawn again: each frame then sizes itself to its email at the new width */
  $$('[data-ct]').forEach(b => b.onclick = () => { CMP.tab = b.dataset.ct; $$('[data-ct]').forEach(x => x.setAttribute('aria-pressed', x === b)); $$('.cmpp').forEach(p => p.classList.toggle('on', p.dataset.side === CMP.tab)); const f = $('.cmpp.on iframe'); try { fitFrame(f, 10) } catch (e) {} });
  const go = async (to, note, msg) => { try { await post('state-to', {a: a.id, to, note, s: si}); await load(true); toast(msg); again() } catch (e) { fail(e) } };
  if ($('#cmpok')) $('#cmpok').onclick = () => { if (confirm('Approve "' + a.name + '"' + (others.length ? ' (all ' + (others.length + 1) + ' emails)' : '') + '?\n\nApproving does not send anything: sending stays off.')) go('Approved', '', 'Approved. Nothing sends: sending stays off.') };
  if ($('#cmpno')) $('#cmpno').onclick = () => { $('#cmpdecl').classList.remove('hide'); $('#cmpdn').focus() };
  if ($('#cmpdx')) $('#cmpdx').onclick = () => $('#cmpdecl').classList.add('hide');
  if ($('#cmpdgo')) $('#cmpdgo').onclick = () => { const t = $('#cmpdn').value.trim(); if (!t) { $('#cmpdn').focus(); toast('Say what should change first.'); return } go('Shadow', t, 'Declined: back to Shadow with your note.') };
  if ($('#cmpsend')) $('#cmpsend').onclick = () => go('Awaiting approval', '', 'Sent for approval. (No email goes to the approver in this build.)');
  if ($('#cmpnb')) $('#cmpnb').onclick = async () => { const t = $('#cmpnote').value.trim(); if (!t) { $('#cmpnote').focus(); return } try { await post('comment', {a: a.id, s: si, text: t}); await load(true); toast('Note added.'); again() } catch (e) { fail(e) } };
}
/** 14 Dec 2026: one photo up to the workspace (api.php upload), the photo itself as the body; returns {url, thumb}. An iPhone usually hands
 *  over a JPG; a HEIC file (or one over 10 MB) is redrawn here as a JPG first when the browser can read it (Safari can), else the reason. */
async function uploadPhoto(file) {
  const MAX = 10 * 1024 * 1024, heic = /\.hei[cf]$/i.test(file.name || '') || /hei[cf]/i.test(file.type || '');
  let body = file;
  if (heic || file.size > MAX) { body = await shrinkPhoto(file).catch(() => null);
    if (!body || body.size > MAX) throw new Error(heic ? 'That is an iPhone HEIC photo, which this can\'t read. Use a JPG or PNG.' : 'That photo is too big (10 MB at most).') }
  else if (file.type && !/^image\/(jpeg|png|webp)$/i.test(file.type)) throw new Error('That isn\'t a photo this can use. Use a JPG, PNG or WebP.');
  const H = window.OA_VA ? {'X-View-As': window.OA_VA} : {};
  const r = await fetch(OA + 'api.php?' + new URLSearchParams({action: 'upload', w: WS}), {method: 'POST', headers: Object.assign({'Content-Type': 'application/octet-stream', 'X-OB': '1'}, H), body});
  const j = await r.json().catch(() => ({ok: false, error: r.status === 413 ? 'That photo is too big (10 MB at most).' : 'The server did not answer.'}));
  if (r.status === 401 && j.signin) { signin(); throw new Error('signin') }
  if (!j.ok) throw new Error(j.error || 'That did not work.');
  return j;
}
async function shrinkPhoto(file) {
  const bm = await createImageBitmap(file, {imageOrientation: 'from-image'}), k = Math.min(1, 2400 / Math.max(bm.width, bm.height));
  const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
  return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
}
/** the side by side's new version: each [bracket] in its words marked, so the blanks are easy to find in place (images: their own fields) */
function markBlanks(d) {
  if (!d || !d.body) return; const st = d.createElement('style'); st.textContent = 'mark.oabk{background:#FFE58A;color:#1F2937;border-radius:3px;padding:0 2px}'; d.head && d.head.appendChild(st);
  const w = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT), hits = []; let n; while ((n = w.nextNode())) if (/\[[^\]]+\]/.test(n.nodeValue)) hits.push(n);
  for (const t of hits) { const fr = d.createDocumentFragment(); let last = 0; t.nodeValue.replace(/\[[^\]]+\]/g, (m, at) => { fr.appendChild(d.createTextNode(t.nodeValue.slice(last, at))); const k = d.createElement('mark'); k.className = 'oabk'; k.textContent = m; fr.appendChild(k); last = at + m.length; return m });
    fr.appendChild(d.createTextNode(t.nodeValue.slice(last))); t.parentNode.replaceChild(fr, t) }
}
async function drawResults(day) {
  day = day || V.today;
  const days = [...new Set([V.today].concat(V.days))].sort().reverse();
  let h = '<div class="ph"><h1>Results</h1><span class="soft">Shadow: who each automation would have emailed</span></div><p class="intro">Opens and clicks count only emails really sent. Below them, the shadow: each day lists who would have got each email (nothing in it is sent), and who was left out and why' + (V.facts.compare ? ', next to what the old system actually sent (matched by person)' : '') + '.</p>'
    + '<div class="bar"><label class="pa">Day <select id="rday">' + days.map(d => '<option' + (d === day ? ' selected' : '') + '>' + d + '</option>').join('') + '</select></label>' + (can('settings') && V.ws.on ? '<div class="r"><button class="btn" id="rrun">Run today again</button></div>' : '') + '</div><div id="rbody"><p class="soft">Loading…</p></div>';
  h = h.replace('<div class="bar">', '<section class="panel" id="rtrk" style="margin-bottom:16px"><div class="hd"><h2>Opens and clicks</h2><span class="r soft tiny">Emails really sent</span></div><div class="bd"><p class="soft">Loading…</p></div></section><div class="bar">');
  $('#view').innerHTML = h;
  drawTrack(+(localStorage.getItem('oa.tdays') || 30));
  $('#rday').onchange = e => { location.hash = '#/results/' + e.target.value };
  if ($('#rrun')) $('#rrun').onclick = async () => { try { const r = await post('tick', {}); toast(r.would + ' would send today. Nothing sent.'); await load(true); drawResults(day) } catch (e) { fail(e) } };
  let r; try { r = await api('shadow', null, {w: WS, day}) } catch (e) { fail(e); return }
  if (r.none) { $('#rbody').innerHTML = '<p class="soft">' + (r.on ? 'No shadow run for that day.' : 'The workspace is off, so no shadow run has happened.') + '</p>'; return }
  const A = V.automations, rows = r.rows;
  let b = '<p class="soft tiny">Worked out ' + esc(when(r.at)) + ' from ' + esc(r.source || 'the connector') + '\'s facts of ' + esc(when(r.factsAt)) + '.</p><section class="panel"><div class="hd"><h2>By automation</h2></div><div class="bd" style="padding-top:6px"><div class="tw"><table class="t"><tr><th>Automation</th><th class="num">Would send</th><th class="num">Left out</th><th>Why left out</th>' + ((V.facts.compare || V.facts.counts) ? '<th class="num">Both</th><th class="num">Only us</th><th class="num">Only the old system</th>' : '') + '</tr>';
  A.forEach(a => {
    const my = rows.filter(x => x.a === a.id), ok = my.filter(x => x.ok).length, why = {}; my.filter(x => !x.ok).forEach(x => { why[x.why] = (why[x.why] || 0) + 1 });
    const c = r.compare[a.id]; if (!my.length && !c) return;
    b += '<tr><td><a href="#/automations/' + esc(a.id) + '/stats">' + esc(a.name) + '</a></td><td class="num">' + nf(ok) + '</td><td class="num">' + nf(my.length - ok) + '</td><td class="why">' + esc(Object.entries(why).map(([k, n]) => n + ' ' + k).join('; ')) + '</td>'
      + ((V.facts.compare || V.facts.counts) ? (c && c.theirsCount != null ? '<td class="num">' + nf(null) + '</td><td class="num">' + nf(null) + '</td><td class="num" title="The old system\'s log has no addresses, so only its count can be compared">' + nf(c.theirsCount) + ' sent <small class="soft">(count only)</small></td>' : c ? '<td class="num">' + nf(c.both) + '</td><td class="num">' + nf(c.onlyOurs) + '</td><td class="num" title="' + esc(Object.entries(c.onlyTheirsWhy).map(([k, n]) => n + ' ' + k).join('; ')) + '">' + nf(c.onlyTheirs) + '</td>' : '<td></td><td></td><td></td>') : '') + '</tr>';
  });
  b += '</table></div>' + (rows.length ? '' : '<p class="soft">Nothing fell due that day.</p>') + '</div></section>';
  b += '<section class="panel" style="margin-top:16px"><div class="hd"><h2>Each person</h2><span class="r soft tiny">First name and a masked address only</span></div><div class="bd"><div class="tw"><table class="t rtab"><tr><th>Due</th><th>Automation</th><th>Email</th><th>Person</th><th>Result</th></tr>'
    + rows.map(x => '<tr><td>' + esc(when(x.due)) + '</td><td>' + esc((byId(x.a) || {name: x.a}).name) + '</td><td>' + esc(x.step) + (x.ch === 'sms' ? ' <span class="pillk">text</span>' : '') + '</td><td>' + esc(x.first || '(no first name)') + ' <span class="soft">' + esc(x.email) + '</span></td>' + (x.ok ? '<td class="ok">' + (x.ch === 'sms' ? 'Would text (waits for texting)' : 'Would send') + '</td>' : '<td class="why">' + esc(x.why) + '</td>') + '</tr>').join('') + '</table></div></div></section>';
  $('#rbody').innerHTML = b;
}

/* opens and clicks in Results (7 Dec 2026, PK-45) */
async function drawTrack(days) {
  let r; try { r = await api('tracking', null, {w: WS, days}) } catch (e) { fail(e); return }
  const box = $('#rtrk'); if (!box) return; const t = r.stats.total;
  box.innerHTML = '<div class="hd"><h2>Opens and clicks</h2><span class="soft tiny">Emails really sent</span><label class="r pa" style="white-space:nowrap">Sent in <select id="tdays">' + [[7, 'the last 7 days'], [30, 'the last 30 days'], [90, 'the last 90 days'], [0, 'all time']].map(([d, l]) => '<option value="' + d + '"' + (d === days ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div><div class="bd">'
    + (t.sent ? '<div class="nums" style="margin:6px 0 12px"><div><span>Sent</span><b>' + nf(t.sent) + '</b><small>' + (r.stats.failed ? nf(r.stats.failed) + ' the sender refused, not counted' : 'taken by the sender') + '</small></div><div><span>Opened</span><b>' + nf(t.opened) + '</b><small>' + pct(t.opened, t.sent) + ' · approximate</small></div><div><span>Clicked</span><b>' + nf(t.clicked) + '</b><small>' + pct(t.clicked, t.sent) + ' · ' + nf(t.clicks) + ' clicks</small></div><div><span>Mail scanners</span><b>' + nf(t.scans) + '</b><small>never counted as clicks</small></div></div>' : '')
    + trackTable(r) + '<p class="note">Opens are approximate: Apple Mail loads every image as the email arrives (opens run high) and Outlook often blocks images (low). Clicks are the number to trust. A click within a minute of sending, or by a known link scanner, counts as a scan. Sign-in, pay and unsubscribe links are never counted. Nothing about the reader is kept: no address, no IP.</p></div>';
  $('#tdays').onchange = e => { localStorage.setItem('oa.tdays', e.target.value); drawTrack(+e.target.value) };
}
async function fillDrTrack(a) {
  const el = $('#dtrk'); if (!el) return;
  try { const r = await api('tracking', null, {w: WS, days: 30}); const x = r.stats.auto[a.id]; const e = $('#dtrk'); if (!e) return;
    e.innerHTML = '<div class="sgrid"><div class="sbx"><h4>Sent, 30 days</h4><dl><dt>Sent</dt><dd>' + nf(x ? x.sent : 0) + '</dd><dt>Opened</dt><dd>' + (x ? nf(x.opened) + ' <small class="soft">' + pct(x.opened, x.sent) + '</small>' : nf(0)) + '</dd><dt>Clicked</dt><dd>' + (x ? nf(x.clicked) + ' <small class="soft">' + pct(x.clicked, x.sent) + '</small>' : nf(0)) + '</dd></dl></div></div>' + (x ? trackTable(r, a.id) : '') } catch (e) {}
}

/* ---------- 5b. Newsletters (1 Dec 2026): one-off emails in the brand layout, to an audience from the connector's facts. NOTHING SENDS. */
const STB = ['Draft', 'Awaiting approval', 'Approved', 'Sent'];
function bButtons(b) {
  const x = (to, lab, pri, need) => can(need) ? '<button class="btn' + (pri ? ' pri' : '') + '" data-bto="' + to + '">' + lab + '</button>' : '';
  return ({Draft: x('Awaiting approval', 'Send for approval', 1, 'edit'),
    'Awaiting approval': x('Approved', 'Approve', 1, 'approve') + (can('edit') ? x('Draft', 'Back to Draft', 0, 'edit') : x('Draft', 'Ask for changes', 0, 'approve')),
    Approved: (can('edit') || can('approve') ? '<button class="btn pri" id="bsend" title="Sending is off in this build">Send</button>' : '') + x('Draft', 'Back to Draft', 0, 'edit')}[b.state] || '');
}
function wireB(b, redraw) {
  $$('[data-bto]').forEach(x => x.onclick = async () => {
    const t = $('#bcm'), note = t ? t.value.trim() : '';
    if (x.dataset.bto === 'Draft' && b.state === 'Awaiting approval' && !can('edit') && !note) { if (t) t.focus(); toast('Say what to change in a comment first.'); return }
    try { await post('bstate', {b: b.id, to: x.dataset.bto, note}); await load(true); toast({Draft: 'Back to Draft.', 'Awaiting approval': 'Sent for approval. (No email goes to the approver in this build.)', Approved: 'Approved. It cannot send in this build: it stays approved.'}[x.dataset.bto]); redraw() } catch (e) { fail(e) }
  });
  const sb = $('#bsend'); if (sb) sb.onclick = async () => { try { await post('bsend', {b: b.id}) } catch (e) { if (e.message !== 'signin') { const m = $('#bsendmsg'); if (m) { m.textContent = e.message; m.classList.remove('hide') } toast(e.message); await load(true); } } };
}
const reachHTML = r => '<div class="nums" style="margin:6px 0 10px"><div><span>Would get it</span><b>' + nf(r.count) + '</b><small>after everyone left out</small></div><div><span>In the audience</span><b>' + nf(r.matched) + '</b><small>before the checks</small></div></div>'
  + (Object.keys(r.out).length ? '<ul class="hist">' + Object.entries(r.out).map(([k, n]) => '<li><span><b>' + nf(n) + '</b> left out: ' + esc(k) + '</span></li>').join('') + '</ul>' : '') + '<p class="hint">' + esc(r.text) + '</p>';
function drawBlasts() {
  const B = V.blasts || [];
  let h = '<div class="ph"><h1>Newsletters</h1><span class="soft">' + B.length + '</span><div class="r">' + (can('edit') ? '<button class="btn pri" id="bnew">New newsletter</button>' : '') + '</div></div>'
    + '<p class="intro">One-off emails and newsletters in ' + esc(V.ws.name) + '\'s brand layout. Pick who gets it from ' + esc((V.connector || {}).name || V.ws.connector.type) + '\'s facts, check the count, preview it, then send it for approval.</p>'
    + '<p class="wk"><b>Nothing sends in this build.</b> An approved newsletter stays approved; it goes out only once sending exists and Matthew switches it on.</p>';
  h += '<div class="tw lst"><table class="lt"><thead><tr><th class="nm">Name</th><th>Status</th><th>Audience</th><th class="num">Would get it</th><th>Updated</th><th class="act"><span class="sr">Open</span></th></tr></thead><tbody>'
    + (B.map(b => '<tr><td class="nm"><button data-bopen="' + esc(b.id) + '">' + esc(b.name) + '</button><small>' + esc(cur(b).subject) + '</small></td><td>' + pill(b.state) + '</td><td><small>' + esc(b.reach.text) + '</small></td><td class="num">' + nf(b.reach.count) + '</td><td>' + esc(when(b.updated)) + '</td>'
      + '<td class="act"><button class="eye" data-bopen="' + esc(b.id) + '" aria-label="Open ' + esc(b.name) + '">' + I.eye + '</button></td></tr>').join('') || '<tr><td colspan="6" class="empty">No newsletters yet.</td></tr>') + '</tbody></table></div>';
  $('#view').innerHTML = h;
  $$('[data-bopen]').forEach(x => x.onclick = () => { location.hash = '#/blasts/' + x.dataset.bopen });
  if ($('#bnew')) $('#bnew').onclick = async () => { try { const r = await post('bnew', {}); await load(true); location.hash = '#/blasts/' + r.id; toast('Started as a Draft.') } catch (e) { fail(e) } };
}
function drawBlast(id) {
  const b = blastById(id); if (!b) { $('#view').innerHTML = '<p>That newsletter is not here. <a href="#/blasts">Back to Newsletters</a></p>'; return }
  const ed = can('edit') ? '' : ' disabled', au = b.audience, v = cur(b), i = STB.indexOf(b.state);
  const opt = (val, o) => Object.entries(o).map(([k, l]) => '<option value="' + esc(k) + '"' + (k === val ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
  const step = '<div class="flowp" aria-label="Approval steps">' + STB.map((x, j) => (j ? '<b class="' + (j <= i ? 'done' : '') + '"></b>' : '') + '<span class="' + (j < i ? 'done' : j === i ? 'cur' : '') + '"' + (x === 'Sent' ? ' title="Sending is off in this build"' : '') + '><i>' + (j < i ? '✓' : j + 1) + '</i>' + x + '</span>').join('') + '</div>';
  let h = '<p class="crumb"><a href="#/blasts">Newsletters</a> › ' + esc(b.name) + '</p><div class="ph"><h1>' + esc(b.name) + '</h1>' + pill(b.state) + '<div class="r">' + (can('edit') ? '<button class="btn" id="bcopy">Copy</button>' + (b.state === 'Draft' ? '<button class="btn" id="brm">Remove</button>' : '') : '') + '</div></div>'
    + '<div class="sets"><section class="panel"><div class="hd"><h2>Who gets it</h2></div><div class="bd"><div class="rulesf">'
    + '<label for="b-name">Name</label><input id="b-name" value="' + esc(b.name) + '"' + ed + '>'
    + '<label for="b-who">Who</label><select id="b-who"' + ed + '>' + opt(au.who, V.audWho) + '</select>'
    + '<label for="b-plan">Plan name has</label><input id="b-plan" value="' + esc(au.plan) + '" placeholder="e.g. Drop In, Starter, Unlimited"' + ed + '>'
    + '<label for="b-vis">Last visit</label><div class="inl"><select id="b-vis"' + ed + '>' + opt(au.visit, V.audVisit) + '</select><input id="b-days" type="number" min="1" max="3650" value="' + esc(au.days) + '"' + ed + ' style="width:90px"> days</div>'
    + '<label for="b-tags">Leave out tags</label><input id="b-tags" value="' + esc(au.excludeTags.join(', ')) + '"' + ed + '></div>'
    + '<div id="breach">' + reachHTML(b.reach) + '</div>'
    + (can('edit') ? '<div class="btnrow"><button class="btn" id="bchk">Check the count</button><button class="btn pri" id="baud">Save</button></div>' + (b.state !== 'Draft' ? '<p class="hint">Changing who gets it sends it back to Draft: it needs approving again.</p>' : '') : '')
    + '<p class="hint">Counts are on the facts held now (' + esc(when(V.facts.at)) + (V.facts.rosterAt ? '; full list ' + esc(when(V.facts.rosterAt)) : '; the full list has not come in yet, so only people with something recent are counted') + ').</p></div></section>'
    + '<section class="panel"><div class="hd"><h2>The email</h2><span class="r soft tiny">version ' + v.v + '</span></div><div class="bd"><dl class="kvs"><dt>Subject</dt><dd>' + esc(v.subject) + '</dd><dt>Preview text</dt><dd>' + esc(v.pre || '–') + '</dd><dt>Layout</dt><dd>' + esc(V.ws.name) + '\'s brand kit, with the postal address and an unsubscribe link in the footer</dd></dl>'
    + '<div class="btnrow" style="margin-top:10px"><a class="btn pri" href="#/bedit/' + esc(b.id) + '">' + (can('edit') ? 'Edit and preview' : 'Preview') + '</a></div></div></section>'
    + '<section class="panel"><div class="hd"><h2>Approval</h2></div><div class="bd">' + step
    + '<p class="soft tiny" style="margin-bottom:10px">' + (b.approved ? 'Approved by ' + esc(b.approved.by) + ', ' + esc(when(b.approved.at)) + ' (version ' + b.approved.v + ', ' + nf(b.approved.count) + ' would have got it then).' : 'Not approved yet.') + ' ' + (V.ws.ownerMayApprove ? 'Here the owner may approve.' : 'Here only the client\'s approver approves.') + '</p>'
    + (b.blockers.length && b.state !== 'Approved' ? '<p class="blockmsg">Before approval: ' + esc(b.blockers.join(' ')) + '</p>' : '')
    + '<div class="btnrow">' + bButtons(b) + '</div>'
    + '<p class="wk" style="margin-top:10px">' + (b.state === 'Approved' ? '<b>Approved, and it stays approved.</b> ' : '') + 'Sending is switched off in this build, for every workspace: pressing Send sends nothing.</p><p class="blockmsg hide" id="bsendmsg"></p></div></section>'
    + '<section class="panel"><div class="hd"><h2>History</h2></div><div class="bd"><ul class="hist">' + [...b.hist].reverse().slice(0, 30).map(x => '<li class="' + (x.ap ? 'ap' : '') + '"><span><b>' + esc(x.by) + '</b> ' + esc(x.what) + ' · ' + esc(when(x.at)) + '</span></li>').join('') + '</ul>'
    + '<h4 style="margin-top:12px">Comments</h4><div class="thread">' + (b.thread.length ? b.thread.map(c => '<div class="cm"><span class="av">' + esc(c.by.split(/\s+/).map(x => x[0]).join('').slice(0, 2)) + '</span><div><div class="w"><b>' + esc(c.by) + '</b>' + esc(when(c.at)) + '</div><p>' + esc(c.text) + '</p></div></div>').join('') : '<p class="soft tiny">No comments yet.</p>') + '</div>'
    + (can('comment') ? '<div class="reply"><textarea id="bcm" rows="2" placeholder="Add a comment, or say what to change" aria-label="Comment"></textarea><div><button class="btn sm" id="bpost">Comment</button></div></div>' : '') + '</div></section></div>';
  $('#view').innerHTML = h;
  const aud = () => ({who: $('#b-who').value, plan: $('#b-plan').value, visit: $('#b-vis').value, days: +$('#b-days').value || 30, excludeTags: $('#b-tags').value.split(',').map(x => x.trim()).filter(Boolean)});
  if ($('#bchk')) $('#bchk').onclick = async () => { try { const r = await post('baud', {b: b.id, audience: aud(), dry: 1}); $('#breach').innerHTML = reachHTML(r.reach) + '<p class="soft tiny">(not saved)</p>' } catch (e) { fail(e) } };
  if ($('#baud')) $('#baud').onclick = async () => { try { const r = await post('baud', {b: b.id, audience: aud(), name: $('#b-name').value}); await load(true); drawBlast(b.id); toast(r.same ? 'No changes.' : 'Saved: ' + r.reach.count + ' would get it.' + (r.state === 'Draft' && b.state !== 'Draft' ? ' It needs approving again.' : '')) } catch (e) { fail(e) } };
  if ($('#bcopy')) $('#bcopy').onclick = async () => { try { const r = await post('bcopy', {b: b.id}); await load(true); location.hash = '#/blasts/' + r.id; toast('Copied as a new Draft.') } catch (e) { fail(e) } };
  if ($('#brm')) $('#brm').onclick = async () => { try { await post('bremove', {b: b.id}); await load(true); location.hash = '#/blasts'; toast('Removed (a copy is kept).') } catch (e) { fail(e) } };
  if ($('#bpost')) $('#bpost').onclick = async () => { const t = $('#bcm'); if (!t.value.trim()) { t.focus(); return } try { await post('bcomment', {b: b.id, text: t.value.trim()}); await load(true); drawBlast(b.id) } catch (e) { fail(e) } };
  wireB(b, () => drawBlast(b.id));
}

/* ---------- 5c. Status: what the shadow would have sent, day by day (1 Dec 2026, to show the client it works before anything is switched on) */
async function drawStatus() {
  $('#view').innerHTML = '<div class="ph"><h1>Status</h1><span class="soft">' + esc(V.ws.name) + '</span></div><p class="soft">Loading…</p>';
  let r; try { r = await api('daily', null, {w: WS, n: 14}) } catch (e) { fail(e); return }
  const A = V.automations, D = r.days, run = A.filter(a => a.state !== 'Draft' && !a.paused);
  const tot = (a, from) => D.slice(from).reduce((t, d) => t + ((((d.per || {})[a.id]) || {}).would || 0), 0);
  const sumAll = from => A.reduce((t, a) => t + tot(a, from), 0), supT = o => Object.values(o).reduce((t, n) => t + n, 0);
  let h = '<div class="ph"><h1>Status</h1><span class="soft">' + esc(V.ws.name) + ': the shadow, day by day</span></div>'
    + '<p class="intro">What each automation would have sent each day if sending were on. <b>Nothing has been sent.</b> ' + (V.ws.note ? esc(V.ws.note) : '') + '</p>'
    + '<div class="nums desk"><div><span>Running in shadow</span><b>' + nf(run.length) + '</b><small>of ' + nf(A.length) + ' automations</small></div><div><span>Would send today</span><b>' + nf(A.reduce((t, a) => t + a.today.would, 0)) + '</b></div>'
    + '<div><span>Would have sent, 7 days</span><b>' + nf(sumAll(-7)) + '</b></div><div><span>People held</span><b>' + nf(r.facts.people) + '</b><small>' + nf(r.facts.consent) + ' opted in to email</small></div>'
    + '<div><span>Never emailed</span><b>' + nf(supT(r.sup.ids) + supT(r.sup.emails)) + '</b><small>' + (supT(r.sup.phones) ? nf(supT(r.sup.phones)) + ' numbers never texted' : 'do-not-contact list') + '</small></div><div><span>Sent</span><b>' + nf(0) + '</b><small>sending is off</small></div></div>';
  h += '<section class="panel"><div class="hd"><h2>Would have sent, per day</h2><span class="r soft tiny">Last 14 days, Colorado time</span></div><div class="bd"><div class="tw"><table class="t stat"><tr><th>Automation</th>' + D.map(d => '<th class="num" title="' + esc(d.day) + '">' + esc(d.day.slice(5)) + (d.late ? '*' : '') + '</th>').join('') + '<th class="num">14 days</th></tr>'
    + groups(A).map(x => grpHead(x, D.length + 2) + x.rows.map(a => '<tr><td><a href="#/automations/' + esc(a.id) + '">' + esc(a.name) + '</a> ' + pill(statusOf(a)) + ' <small class="soft" title="' + esc('Goes to: ' + goesTo(a)) + '">' + (a.purpose === 'service' ? 'service' : 'promotional') + '</small></td>' + D.map(d => { const x = (d.per || {})[a.id]; return d.none ? '<td class="num soft">–</td>' : '<td class="num" title="' + (x ? esc(x.out + ' left out' + (x.theirs != null ? '; the old system sent ' + x.theirs : '')) : '') + '">' + nf(x ? x.would : 0) + (x && x.theirs ? '<small class="soft"> / ' + nf(x.theirs) + '</small>' : '') + (x && x.texts ? '<small class="soft" title="texts: wait for texting to be set up, never sent"> +' + nf(x.texts) + ' texts</small>' : '') + '</td>' }).join('') + '<td class="num"><b>' + nf(tot(a, 0)) + '</b></td></tr>').join('')).join('')
    + '<tr><td><b>All</b></td>' + D.map(d => '<td class="num"><b>' + (d.none ? '–' : nf(A.reduce((t, a) => t + (((d.per || {})[a.id] || {}).would || 0), 0))) + '</b></td>').join('') + '<td class="num"><b>' + nf(sumAll(0)) + '</b></td></tr></table></div>'
    + '<p class="hint">Each number is how many people the automation would have emailed that day; hover for how many were left out' + (V.facts.compare ? ' and what the old system sent (shown after a slash when it sent any)' : '') + '. – = no shadow run that day. * = worked out afterwards, on the facts held then.</p></div></section>';
  const supList = (t, o) => Object.keys(o).length ? '<h4>' + t + '</h4><ul class="hist">' + Object.entries(o).map(([k, n]) => '<li><span><b>' + nf(n) + '</b> ' + esc(k) + '</span></li>').join('') + '</ul>' : '';
  h += '<div class="sets" style="margin-top:16px"><section class="panel"><div class="hd"><h2>Never emailed (do-not-contact)</h2></div><div class="bd">' + supList('By account', r.sup.ids) + supList('By address (kept as a fingerprint)', r.sup.emails) + supList('Phone numbers (for texts later; kept as a fingerprint)', r.sup.phones) + supList('Never texted, by account (CourtReserve text opt-outs)', r.sup.smsIds || {}) + '<p class="hint">Any "no" wins, from any source, and nobody is ever taken off.</p></div></section>'
    + (r.checklist.length ? '<section class="panel"><div class="hd"><h2>Still needed</h2></div><div class="bd">' + r.checklist.map(g => '<h4>' + esc(g.group) + '</h4><ul class="gate">' + g.items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>').join('') + '</div></section>' : '') + '</div>';
  $('#view').innerHTML = h;
}

/* ---------- 6. Settings */
function drawSettings() {
  const W = V.ws, R = W.rules, S = V.sending, own = can('settings'), ro = own ? '' : ' disabled', bk = own || can('brand'), bro = bk ? '' : ' disabled';   /* bk: the brand kit (17 Dec 2026: Cammie too) */
  const hsel = (id, v) => '<select id="' + id + '"' + ro + '>' + [...Array(24).keys()].map(x => '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + fmtH(x) + '</option>').join('') + '</select>';
  const inp = (id, v, ph, extra) => '<input id="' + id + '" value="' + esc(v) + '" placeholder="' + esc(ph || '') + '"' + ro + (extra || '') + '>';
  const binp = (id, v, ph, extra) => '<input id="' + id + '" value="' + esc(v) + '" placeholder="' + esc(ph || '') + '"' + bro + (extra || '') + '>';
  const fileSel = (id, v, none) => '<select id="' + id + '"' + bro + '><option value="">' + none + '</option>' + V.assets.map(f => '<option' + (f === v ? ' selected' : '') + '>' + esc(f) + '</option>').join('') + '</select>';
  const C = W.brand.colors, ratio = (() => { const L = h => { const c = h.replace('#', '').match(/../g).map(x => { x = parseInt(x, 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }; const a = L(C.button), b = L(C.buttonText); return ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2) })();
  const adOpt = (v, cold) => S.adapters.filter(x => !cold || x.cold).map(x => '<option value="' + x.id + '"' + (x.id === v ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('');
  let h = '<div class="ph"><h1>Settings</h1><span class="soft">' + esc(W.name) + ' workspace</span></div><p class="intro">' + (own ? 'You own this workspace.' : bk ? 'You can change the brand kit. Everything else here only the workspace owner changes.' : 'Only the workspace owner changes these.') + '</p><div class="sets">'
    + '<section class="panel wide"><div class="hd"><h2>Workspace</h2><span class="r">' + (W.on ? '<span class="okdot"></span><b>On</b>: the shadow runs' : '<b>Off</b>: nothing runs') + '</span></div><div class="bd"><dl class="kvs">'
    + '<dt>Name</dt><dd>' + inp('s-name', W.name) + '</dd><dt>Name customers see</dt><dd>' + inp('s-pname', W.publicName, 'Leave empty to use the name above') + '</dd><dt>Postal address</dt><dd>' + inp('s-addr', W.address, 'Required: it goes in every email') + '</dd><dt>Phone</dt><dd>' + inp('s-phone', W.phone) + '</dd><dt>Time zone</dt><dd>' + inp('s-tz', W.tz) + '</dd>'
    + '<dt>Owner may approve</dt><dd><label class="inl"><input type="checkbox" id="s-oma"' + (W.ownerMayApprove ? ' checked' : '') + ro + ' style="width:auto;height:auto"> The owner can approve emails here (off = only the client\'s approver)</label></dd></dl>'
    + (own ? '<div class="btnrow" style="margin-top:10px"><button class="btn" id="s-on">' + (W.on ? 'Switch the workspace off' : 'Switch the workspace on (shadow only)') + '</button></div>' : '') + '</div></section>'
    + '<section class="panel wide" id="rules"><div class="hd"><h2>Sending rules</h2><span class="r soft tiny">Across every automation</span></div><div class="bd"><div class="rules">'
    + '<div><h3>Emails per person</h3><p class="d">So nobody hears from ' + esc(W.name) + ' too often.</p><div class="inl"><label class="inl"><input type="checkbox" id="s-capon"' + (R.capOn ? ' checked' : '') + ro + ' style="width:auto;height:auto"> At most</label> <input type="number" id="s-capn" min="1" max="50" value="' + R.capN + '"' + ro + ' style="width:70px"> emails in <input type="number" id="s-capd" min="1" max="60" value="' + R.capDays + '"' + ro + ' style="width:70px"> days</div>'
    + '<p class="d"><label class="inl"><input type="checkbox" id="s-svc"' + (R.serviceExempt ? ' checked' : '') + ro + ' style="width:auto;height:auto"> Service emails (class reminders) don\'t count toward the cap</label></p>'
    + '<p class="d">Marketing consent is set per automation (Rules, Email type): service emails go to everyone involved, promotional ones only to people who said yes. Unsubscribes, bounces and complaints always win.</p></div>'
    + '<div><h3>Quiet hours</h3><p class="d">Times are the workspace\'s own (' + esc(W.tz) + ').</p><div class="inl">No sends between ' + hsel('s-qf', R.quietFrom) + ' and ' + hsel('s-qt', R.quietTo) + '</div><p class="d">Anything due inside them waits until ' + fmtH(R.quietTo) + '.</p>'
    + '<h3 style="margin-top:14px">Merge-field fallbacks</h3>' + Object.keys(V.merge).map(k => '<div class="inl" style="margin:4px 0"><span class="chip">{' + k + '}</span> if empty: <input data-fbk="' + k + '" value="' + esc(W.fallbacks[k] || '') + '"' + ro + ' style="width:160px"></div>').join('') + '</div></div></div></section>'
    + '<section class="panel wide"><div class="hd"><h2>Brand kit</h2><span class="r soft tiny">Logo files: only the client\'s own</span></div><div class="bd"><dl class="kvs">'
    + '<dt>Logo</dt><dd>' + fileSel('s-logo', W.brand.logo, '(no logo: use the name)') + '</dd>'
    + '<dt>Tagline image</dt><dd>' + fileSel('s-tagimg', W.brand.taglineImg || '', '(none: the tagline as text)') + '<span class="soft tiny" style="display:block;margin-top:4px">Centred under every email, in place of the tagline text.</span>'
      + (W.brand.taglineImg ? '<img src="' + OA + 'a.php?w=' + encodeURIComponent(WS) + '&f=' + encodeURIComponent(W.brand.taglineImg) + '" alt="" style="display:block;max-width:260px;height:auto;margin-top:8px;background:' + esc(C.bg) + ';padding:8px;border-radius:6px">' : '') + '</dd>'
    + (bk ? '<dt>Add a logo file</dt><dd><input type="file" id="s-asset" accept="image/png,image/jpeg,image/webp" style="height:auto"><span class="soft tiny" style="display:block;margin-top:4px">PNG, JPEG or WebP, 5 MB at most. It then shows in the Logo and Tagline image lists. A PNG with a see-through background looks best.</span></dd>' : '')
    + [['button', 'Button'], ['buttonText', 'Button text'], ['heading', 'Headings'], ['text', 'Text'], ['bg', 'Background']].map(([k, l]) => '<dt>' + l + '</dt><dd><span class="inl"><input type="color" data-col="' + k + '" value="' + esc(C[k]) + '"' + bro + ' style="width:48px;padding:2px"> <code>' + esc(C[k]) + '</code></span></dd>').join('')
    + '<dt>Contrast</dt><dd>Button text on the button: <b>' + ratio + ':1</b> ' + (ratio >= 4.5 ? '(passes)' : '(fails: needs 4.5)') + '</dd>'
    + '<dt>Fonts</dt><dd><span class="inl">' + binp('s-fh', W.brand.fontHeading, '', ' style="width:150px"') + ' headings, ' + binp('s-fb', W.brand.fontBody, '', ' style="width:150px"') + ' body</span></dd>'
    + '<dt>Sign-off</dt><dd>' + binp('s-sign', W.brand.signoff) + '</dd><dt>Tagline</dt><dd>' + binp('s-tag', W.brand.tagline) + '</dd></dl>'
    + (own ? '<div class="btnrow" style="margin-top:12px"><button class="btn pri" id="s-save">Save workspace, rules and brand</button></div>' : bk ? '<div class="btnrow" style="margin-top:12px"><button class="btn pri" id="s-bk">Save the brand kit</button><span class="soft tiny">Changes the next emails; nothing sends.</span></div>' : '') + '</div></section>'
    + '<section class="panel wide"><div class="hd"><h2>Sending</h2><span class="r">' + (S.on ? '<b>On</b>' : '<b>Off</b>') + ' · ' + (S.inBuild ? 'this build can send' : 'this build sends nothing') + '</span></div><div class="bd">'
    + '<p class="soft" style="font-size:13px;margin-bottom:10px">Opted-in email can go through Amazon SES or a mailbox. <b>Cold outreach can never go through Amazon SES</b> (AWS bars unsolicited email, and it would risk the whole account): only a Microsoft 365 or Google Workspace mailbox.</p><dl class="kvs">'
    + '<dt>Opted-in sender</dt><dd><select id="x-ad"' + ro + '>' + adOpt(S.settings.adapter) + '</select></dd><dt>Cold-outreach sender</dt><dd><select id="x-cad"' + ro + '>' + adOpt(S.settings.coldAdapter, 1) + '</select></dd>'
    + ((V.ws.senderNotes || []).length ? '<dt>The old sender</dt><dd>' + V.ws.senderNotes.map(esc).join('<br>') + '</dd>' : '') + '<dt>From name</dt><dd>' + inp('x-fn', S.settings.fromName) + '</dd><dt>From address</dt><dd>' + inp('x-fe', S.settings.fromEmail, 'e.g. hello@mail.example.com') + '</dd><dt>Replies go to</dt><dd>' + inp('x-rt', S.settings.replyTo) + '</dd>'
    + '<dt>Sending domain</dt><dd>' + inp('x-dom', S.settings.domain, 'e.g. mail.example.com') + '</dd><dt>MAIL FROM</dt><dd>' + inp('x-mf', S.settings.mailFrom, 'e.g. bounce.mail.example.com') + '</dd><dt>SES region</dt><dd>' + inp('x-rg', S.settings.region) + '</dd><dt>Configuration set</dt><dd>' + inp('x-cs', S.settings.configurationSet) + '</dd>'
    + '<dt>Mailbox (opted-in)</dt><dd>' + inp('x-mb', S.settings.mailbox, 'for a Microsoft 365 or Google sender') + '</dd><dt>Mailbox (cold)</dt><dd>' + inp('x-cmb', S.settings.coldMailbox) + '</dd>'
    + '<dt>AWS key file</dt><dd>' + (S.sesKey ? 'present on the server' : 'none on the server') + ' <span class="soft tiny">(~/.ssh/aws-ses.json; never shown)</span></dd></dl>'
    + (S.dns.length ? '<h3 style="font-size:13px;margin:12px 0 4px">DNS for ' + esc(S.settings.domain) + '</h3><ul class="gate">' + S.dns.map(d => '<li><span><b>' + esc(d.name) + '</b>: ' + esc(d.what) + ' · ' + esc(d.state) + '</span></li>').join('') + '</ul>' : '')
    + '<h3 style="font-size:13px;margin:12px 0 4px">Before sending can go on</h3><ul class="gate">' + (S.inBuild ? '' : '<li>This build sends nothing: live sending is switched off in the code.</li>') + S.missing.map(x => '<li>' + esc(x) + '</li>').join('') + S.missingCold.map(x => '<li>Cold: ' + esc(x) + '</li>').join('') + '<li>Only Matthew can switch sending on, and each automation must be approved and Live.</li></ul>'
    + '<div class="btnrow" style="margin-top:10px">' + (own ? '<button class="btn" id="x-save">Save sending settings</button>' : '') + (S.canSwitch ? '<button class="btn" id="x-on"' + (!S.on && S.missing.length ? ' disabled title="Not ready: see the list"' : '') + '>' + (S.on ? 'Switch sending off' : 'Switch sending on') + '</button>' : '') + (S.onBy ? '<span class="soft tiny">Last switched by ' + esc(S.onBy) + ', ' + esc(when(S.onAt)) + '</span>' : '') + '</div></div></section>'
    + '<section class="panel"><div class="hd"><h2>Where the people come from</h2></div><div class="bd"><dl class="kvs"><dt>Connector</dt><dd>' + esc((V.connector || {}).name || W.connector.type) + '</dd><dt>Runs</dt><dd>' + esc(W.connector.schedule) + ' · ' + esc((V.connector || {}).where || '') + '</dd><dt>People held</dt><dd>' + nf(V.facts.people) + (V.facts.at ? ', ' + esc(when(V.facts.at)) : '') + '</dd><dt>Never</dt><dd>Changes anything in the client\'s system</dd></dl>'
    + (W.note ? '<p class="wk">' + esc(W.note) + '</p>' : '') + (W.connector.note ? '<p class="hint">' + esc(W.connector.note) + '</p>' : '') + (W.connector.type === 'csv' && can('edit') ? '<textarea id="csv" rows="4" placeholder="email,first_name,consent,plan,paid,plan_start,created,birth_month,tags"></textarea><button class="btn sm" id="csvb">Upload the list</button>' : '') + '</div></section>'
    + '<section class="panel"><div class="hd"><h2>Never emailed</h2></div><div class="bd"><p class="soft" style="font-size:13px;margin-bottom:8px">Any "no" wins: unsubscribed in the client\'s system, through an email\'s link, bounced or complained elsewhere.</p><dl class="kvs"><dt>By account</dt><dd><b>' + nf(V.suppressed.ids) + '</b></dd><dt>By address</dt><dd><b>' + nf(V.suppressed.emails) + '</b> (kept as a fingerprint, not the address)</dd>' + (V.suppressed.phones ? '<dt>Phone numbers</dt><dd><b>' + nf(V.suppressed.phones) + '</b> never texted (for a text sender later; fingerprints)</dd>' : '') + '</dl>'
    + (can('edit') ? '<textarea id="sup" rows="3" placeholder="Paste addresses to add, any separator" style="margin-top:8px"></textarea><div class="btnrow" style="margin-top:6px"><input id="supw" placeholder="Why (e.g. unsubscribed in the old system)"><button class="btn sm" id="supb">Add</button></div>' : '') + '</div></section>'
    + '<section class="panel"><div class="hd"><h2>People and roles</h2></div><div class="bd"><dl class="kvs"><dt>Matthew Sharpe</dt><dd>Owner of every workspace; the only one who can switch sending on</dd>'
    + V.users.map(u => '<dt>' + esc(u.name) + '</dt><dd>' + esc(u.role) + '</dd>').join('') + '</dl><p class="hint">Roles: owner (everything here), editor (words and rules), approver (approves and pauses), viewer (reads). People are added on the server, and their codes are never shown here.</p></div></section>'
    + (V.review && V.review.team ? '<section class="panel"><div class="hd"><h2>Approvals for ' + esc(V.review.team.join(', ')) + '</h2><span class="r"><b>' + (V.review.on ? 'On' : 'Off') + '</b></span></div><div class="bd">'
      + '<p class="soft" style="font-size:13px;margin-bottom:8px">Off (the default): only you see the side-by-side Approvals; ' + esc(V.review.team.join(', ')) + ' gets the old page and cannot approve. On: ' + esc(V.review.team.join(', ')) + ' gets the side-by-side view, Approve and Decline, notes and Edit, in ' + esc(V.ws.name) + ' only. Approving never turns sending on.</p>'
      + '<button class="sw' + (V.review.on ? ' on' : '') + (V.review.mayFlip ? '' : ' ro') + '" role="switch" aria-checked="' + V.review.on + '" id="s-rt" aria-label="Approvals for ' + esc(V.review.team.join(', ')) + '"' + (V.review.mayFlip ? '' : ' disabled') + '><span></span></button>'
      + (V.review.by ? ' <span class="soft tiny">Last switched by ' + esc(V.review.by) + ', ' + esc(when(V.review.at)) + '</span>' : '') + (V.review.mayFlip ? '' : '<p class="hint">Only your own login changes this: sign out of Outbox and in again with your own code.</p>') + '</div></section>' : '')
    + brandGuidePanel()
    + brandKit(1).replace('panel wide', 'panel') + '<section class="panel wide"><div class="hd"><h2>Activity</h2></div><div class="bd" id="logb"><p class="soft tiny">Loading…</p></div></section></div>';
  $('#view').innerHTML = h;
  const v = id => ($(id) || {}).value;
  if ($('#s-save')) $('#s-save').onclick = async () => {
    const colors = {}; $$('[data-col]').forEach(x => colors[x.dataset.col] = x.value); const fb = {}; $$('[data-fbk]').forEach(x => fb[x.dataset.fbk] = x.value);
    try { await post('settings', {settings: {name: v('#s-name'), publicName: v('#s-pname'), address: v('#s-addr'), phone: v('#s-phone'), tz: v('#s-tz'), ownerMayApprove: $('#s-oma').checked, fallbacks: fb,
      rules: {capOn: $('#s-capon').checked, capN: +v('#s-capn'), capDays: +v('#s-capd'), serviceExempt: $('#s-svc').checked, quietFrom: +v('#s-qf'), quietTo: +v('#s-qt')},
      brand: {logo: v('#s-logo'), taglineImg: v('#s-tagimg'), colors, fontHeading: v('#s-fh'), fontBody: v('#s-fb'), signoff: v('#s-sign'), tagline: v('#s-tag')}}}); await load(true); drawSettings(); toast('Saved.') } catch (e) { fail(e) } };
  if ($('#s-bk')) $('#s-bk').onclick = async () => {
    const colors = {}; $$('[data-col]').forEach(x => colors[x.dataset.col] = x.value);
    try { await post('brandkit', {brand: {logo: v('#s-logo'), taglineImg: v('#s-tagimg'), colors, fontHeading: v('#s-fh'), fontBody: v('#s-fb'), signoff: v('#s-sign'), tagline: v('#s-tag')}}); await load(true); drawSettings(); toast('Brand kit saved.') } catch (e) { fail(e) } };
  if ($('#s-asset')) $('#s-asset').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) return toast('That file is too big (5 MB at most).');
    if (f.type && !/^image\/(png|jpeg|webp)$/i.test(f.type)) return toast('Use a PNG, JPEG or WebP picture.');
    try { const H = window.OA_VA ? {'X-View-As': window.OA_VA} : {};
      const r = await fetch(OA + 'api.php?' + new URLSearchParams({action: 'brandasset', w: WS, name: f.name}), {method: 'POST', headers: Object.assign({'Content-Type': 'application/octet-stream', 'X-OB': '1'}, H), body: f});
      const j = await r.json().catch(() => ({ok: false, error: 'The server did not answer.'})); if (!j.ok) throw new Error(j.error || 'That did not work.');
      await load(true); drawSettings(); toast('Added ' + j.file + '. Pick it in Logo or Tagline image, then save.') } catch (e) { fail(e) } };
  if ($('#s-rt') && V.review.mayFlip) $('#s-rt').onclick = async () => { const on = !V.review.on; if (!confirm(on ? 'Switch on Approvals for ' + V.review.team.join(', ') + '? They get the side-by-side view, Approve and Decline, notes and Edit. Nothing sends either way.' : 'Switch it off? ' + V.review.team.join(', ') + ' goes back to the old Approvals page and cannot approve.')) return; try { await post('reviewteam', {on}); await load(true); drawSettings(); toast(on ? 'On for ' + V.review.team.join(', ') + '.' : 'Off.') } catch (e) { fail(e) } };
  if ($('#s-bg')) $('#s-bg').onclick = async () => { if (!confirm('Redraft every email again to the brand guide? Each one gets a new version (the one before is kept and can be put back), automations that were approved wait for approval again, and it costs a few cents an email. Nothing sends.')) return; try { await post('brandrun', {}); toast('Started. It takes a while: each email is one J.A.R.V.I.S. answer.'); setTimeout(async () => { await load(true); if (location.hash.startsWith('#/settings')) drawSettings() }, 4000) } catch (e) { fail(e) } };
  if ($('#s-on')) $('#s-on').onclick = async () => { try { await post('wson', {on: !W.on}); await load(true); drawSettings(); toast(W.on ? 'Switched off.' : 'Switched on: the shadow runs. Nothing sends.') } catch (e) { fail(e) } };
  if ($('#x-save')) $('#x-save').onclick = async () => { try { await post('settings', {settings: {sending: {adapter: v('#x-ad'), coldAdapter: v('#x-cad'), fromName: v('#x-fn'), fromEmail: v('#x-fe'), replyTo: v('#x-rt'), domain: v('#x-dom'), mailFrom: v('#x-mf'), region: v('#x-rg'), configurationSet: v('#x-cs'), mailbox: v('#x-mb'), coldMailbox: v('#x-cmb')}}}); await load(true); drawSettings(); toast('Saved. Nothing sends.') } catch (e) { fail(e) } };
  if ($('#x-on')) $('#x-on').onclick = async () => { try { await post('sendswitch', {on: !S.on}); await load(true); drawSettings(); toast(S.on ? 'Sending switched off.' : 'Sending switched on (this build still sends nothing).') } catch (e) { fail(e) } };
  if ($('#supb')) $('#supb').onclick = async () => { try { const r = await post('suppress', {emails: v('#sup'), why: v('#supw')}); await load(true); drawSettings(); toast(r.added + ' added (' + r.seen + ' addresses read).') } catch (e) { fail(e) } };
  if ($('#csvb')) $('#csvb').onclick = async () => { try { const r = await post('csv', {csv: v('#csv')}); await load(true); drawSettings(); toast(r.people + ' people kept.') } catch (e) { fail(e) } };
  api('log', null, {w: WS}).then(r => { $('#logb').innerHTML = r.log.length ? '<ul class="hist">' + r.log.slice(0, 25).map(x => '<li><span><b>' + esc(x.by) + '</b> ' + esc(x.what) + ' · ' + esc(when(x.at)) + '</span></li>').join('') + '</ul>' : '<p class="soft tiny">Nothing yet.</p>' }).catch(fail);
}

load();

// Theme: Auto follows the device; Light and Dark stick (this browser only).
(function(){var root=document.documentElement,bs=document.querySelectorAll(".thm button");
function cur(){return root.dataset.theme||"auto"}
function paint(){bs.forEach(function(b){var on=b.dataset.t===cur();b.setAttribute("aria-pressed",on?"true":"false")})}
var order=["auto","light","dark"];bs.forEach(function(b){b.addEventListener("click",function(){var t=b.dataset.t;var narrow=[].some.call(bs,function(x){return x!==b&&x.offsetParent===null});if(narrow&&t===cur())t=order[(order.indexOf(t)+1)%3];if(t==="auto"){delete root.dataset.theme}else{root.dataset.theme=t}try{localStorage.setItem("om-theme",t)}catch(e){}paint()})});paint()})();
