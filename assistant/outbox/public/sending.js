/* Emails, the Sending tab (12 Dec 2026). Matthew: "make look like and operate like peaks version of patch retention" and "I still dont really
   know the difference between outbox and automations ... merge the two". One Emails app per company, one page, one header, one sign-in:
     Sending      = every email that goes out by itself NOW: the Peak sender's list blasts, tour confirmations and desk emails, and the
                    Sixfold and Traverse apps' own emails (read only, except the words of Sixfold's four customer emails). This was Outbox.
     Automations  = the follow-up journeys (the Patch Retention replica): shadow only, nothing sends. The tabs after Sending (auto/app.js).
   This file is Outbox's old page (the 23 Nov list view: filters, search, sortable columns, a column chooser and a drawer), drawn in the
   Automations look and wired to the same api.php and peak/api.php, with the same checks. Nothing here can send anything that did not send
   before: the only switches are Peak's list Start/Pause (the Peak sender's own, same question first), the Microsoft redirect and Change the
   words, exactly as before. Every value from the server is escaped here. */
(function () {
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const when = t => t ? new Date(t * 1000).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : 'never';
const Q = new URLSearchParams(location.search);
const MERGED = !!document.documentElement.dataset.oa;   /* the automations tabs are on this page too (auto/app.js routes) */
const TOP = '';   /* Outbox's own api.php sits beside this page */
let TABS = [['peak', 'Peak'], ['sixfold', 'Sixfold'], ['traverse', 'Traverse'], ['texts', 'Texts']];
let V = null, tab = (TABS.some(t => t[0] === Q.get('tab')) ? Q.get('tab') : null) || (() => { try { return localStorage.getItem('outbox.tab') } catch (e) { return null } })() || 'peak';
let on = false, peakFrame = null, loading = null;
function toast(t) { const el = $('#toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3600) }
async function api(action, body) {
  const o = body === undefined ? {credentials: 'same-origin', cache: 'no-store'} : {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'X-OB': '1'}, body: JSON.stringify(body)};
  const r = await fetch(TOP + 'api.php?action=' + action, o); let j = {};
  try { j = await r.json() } catch (e) { j = {ok: false, error: r.status === 202 ? 'The server did not answer (status 202: the host sometimes turns away requests from this network). Try again from another connection.' : 'The server did not answer properly.'} }
  if (j.signin) { signedOut(); throw new Error('signin') }
  if (!j.ok) { const er = new Error(j.error || 'Something went wrong.'); er.errors = j.errors || null; throw er } return j;
}
function flash(t, cls) { const f = $('#flash'); if (f) f.innerHTML = t ? '<div class="' + (cls === 'ok' ? 'wk' : 'blockmsg') + '" role="status">' + t + '</div>' : ''; else if (t) toast(t.replace(/<[^>]+>/g, '')) }

/* ---------- the shell: shown, hidden, signed out */
function signedOut() {
  V = null; peakFrame = null; if (drId) drClose(true);
  if (MERGED) { const t = $('#nav a[data-r="sending"]'); if (t) t.hidden = true; if (on) location.hash = '#/automations'; return }
  signinForm();
}
function signinForm() {
  const nav = $('#nav'); if (nav) nav.classList.add('hide');
  $('#view').innerHTML = '<div class="signin"><h1>Dispatch</h1><p class="soft">Sign in with your code.</p><input id="code" type="password" autocomplete="current-password" aria-label="Code"><div class="err" id="serr"></div><button class="btn pri" id="go">Sign in</button></div>';
  const go = async () => { try { await api('signin', {code: $('#code').value}); location.reload() } catch (e) { $('#serr').textContent = e.message } };
  $('#go').onclick = go; $('#code').onkeydown = e => { if (e.key === 'Enter') go() }; $('#code').focus();
}
async function load() {
  try { V = await api('state'); if (V.company) { TABS = [[V.company, V.companyName]]; tab = V.company } if (on) draw(); jvMount(); return V }
  catch (e) { if (e.message !== 'signin') { if (on) $('#view').innerHTML = '<div class="blockmsg">' + esc(e.message) + '</div>'; } return null }
}
function show() {
  on = true; document.body.dataset.page = 'sending';
  if (!V) { $('#view').innerHTML = '<p class="soft">Loading…</p>'; (loading = loading || load().finally(() => { loading = null })) }
  else { draw(); load() }
}
function hide() { on = false; if (drId) drClose(true); edClose(); peakFrame = null }

/* J.A.R.V.I.S.: on a page without automations (Surge's) the chat is mounted here; with them, auto/app.js mounts it */
let jvOn = false;
function jvMount() {
  if (MERGED || jvOn || !window.JVChat) return; jvOn = true;
  JVChat.mount(JVChat.plain('api.php', {'X-OB': '1'}, {me: () => 'Matthew Sharpe', seenKey: 'outbox.jvSeen', app: () => document.title,
    dark: () => { const t = document.documentElement.dataset.theme; return t === 'dark' || (!t && !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches)) },
    greeting: 'J.A.R.V.I.S. at your service. Ask me about these emails, or tell me what you want changed.', ctx: () => ({screen: 'outbox' + (V && V.company ? '/' + V.company : '')})}));
}

/* ---------- numbers */
const sum = o => Object.values(o).reduce((a, b) => a + b, 0), split = o => V.company ? '' : 'Peak ' + o.peak + ' · Sixfold ' + o.sixfold + ' · Traverse ' + o.traverse;
const pc = x => x === null || x === undefined ? '-' : x + '%', yn = b => b ? '<span class="yes">yes</span>' : '<span class="no">no</span>';
const nf = x => x === null || x === undefined ? '<span class="dash" title="Not counted">–</span>' : String(x);
const rate = (a, b) => b ? Math.round(1000 * a / b) / 10 + '%' : '';
const rb = (a, b) => b ? '<i class="rb" aria-hidden="true"><u style="width:' + Math.max(a ? 4 : 0, Math.min(100, Math.round(100 * a / b))) + '%"></u></i>' : '';
const stCls = s => 'st st-' + ({Running: 'running', Paused: 'paused', Draft: 'draft', Scheduled: 'approved', Done: 'draft'}[s] || 'draft');
const pill = s => '<span class="' + stCls(s) + '">' + esc(s) + '</span>';
const tyPill = t => '<span class="pillk">' + esc(t) + '</span>';
const chPill = c => '<span class="pillk ch">' + esc(c) + '</span>';
function trackHtml(it) {
  const t = it.track, oo = !!t.opensOnly; if (!t.sentAll) return '<p class="hint">' + (oo ? 'Opens are' : 'Opens and clicks are') + ' counted from the next ' + esc(it.name.toLowerCase()) + ' sent. Nothing counted yet.</p>';
  let h = '<div class="nums sxn">' + [['sent, 7 days', t.sent7], ['sent, 30 days', t.sent30], ['opened, 30 days', t.opened30 + (t.sent30 ? ' (' + pc(t.openRate30) + ')' : '')]].concat(oo ? [] : [['clicked, 30 days', t.clicked30 + (t.sent30 ? ' (' + pc(t.clickRate30) + ')' : '')]]).map(x => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('') + '</div>';
  h += oo ? '<p class="hint">Opens only (no link in it is counted). Opens are rough: Apple Mail loads every image as the email arrives (high), Outlook often blocks images (low).</p>' : '<p class="hint">Opened may include Apple Mail\'s automatic opens (it loads every email as it arrives), so read opens as high. Clicks are the reliable number.</p>';
  if (t.links30.length) h += '<p class="hint">Links clicked, 30 days: ' + t.links30.map(l => esc(l.what) + ' ' + l.clicks).join(' · ') + '</p>';
  const vh = t.by || (it.id === 'newsletter' ? 'Issue' : 'Wording'), ck = x => oo ? '' : '<td>' + x + '</td>';
  h += '<details class="sxd"' + (t.byVersion.length > 1 ? ' open' : '') + '><summary>By ' + vh.toLowerCase() + ' (' + t.byVersion.length + ')</summary><table class="t"><tr><th>' + esc(vh) + '</th><th>Sent</th><th>Opened</th>' + (oo ? '' : '<th>Clicked</th>') + '</tr>'
    + t.byVersion.map(b => '<tr><td>' + esc(b.label) + (b.active ? '<span class="tag">in use</span>' : '') + '<br><span class="soft tiny">' + esc(when(b.first)) + (b.last !== b.first ? ' to ' + esc(when(b.last)) : '') + '</span></td><td>' + b.sent + '</td><td>' + b.opened + ' (' + pc(b.openRate) + ')</td>' + ck(b.clicked + ' (' + pc(b.clickRate) + ')') + '</tr>').join('') + '</table></details>';
  h += '<details class="sxd"><summary>Last ' + t.recent.length + ' sent</summary><table class="t"><tr><th>Sent</th><th>' + esc(vh) + '</th><th>Opened</th>' + (oo ? '' : '<th>Clicked</th>') + '</tr>'
    + t.recent.map(r => '<tr><td>' + esc(when(r.at)) + '</td><td>' + esc(r.v) + '</td><td>' + yn(r.opened) + '</td>' + ck(yn(r.clicked)) + '</tr>').join('') + '</table><p class="hint">' + esc(t.rowNote || 'No names here on purpose: each row is one email to one customer.') + '</p></details>';
  return h;
}

/* ---------- the list (the 23 Nov list view: one row per automatic email stream) */
const COLS = [
  {k: 'channels', l: 'Channels', v: r => r.channels.join(' '), h: r => r.channels.map(chPill).join(' ')},
  {k: 'enabled', l: 'Enabled', v: r => r.enabled === true ? 1 : r.enabled === false ? 0 : -1, h: r => '<div class="stc">' + sw(r) + '</div>'},
  {k: 'status', l: 'Status', v: r => r.status, h: r => '<span title="' + esc(r.statusWhy) + '">' + pill(r.status) + '</span>'},
  {k: 'type', l: 'Type', v: r => r.type, h: r => tyPill(r.type)},
  {k: 'last', l: 'Last run', v: r => r.last || 0, h: r => r.last ? esc(when(r.last)) : '<span class="dash">never</span>'},
  {k: 'next', l: 'Next run', v: r => r.next || 9e12, h: r => r.next ? esc(when(r.next)) : '<span class="soft wrap">' + esc(r.nextText || '–') + '</span>'},
  {k: 'sent', l: 'Sent', n: 1, v: r => r.n.d30.sent, h: r => nf(r.n.d30.sent) + (r.n.today ? '<small class="pc">' + r.n.today + ' today</small>' : '')},
  {k: 'delivered', l: 'Delivered', n: 1, v: r => r.n.d30.delivered ?? -1, h: r => nf(r.n.d30.delivered)},
  {k: 'opened', l: 'Opened', n: 1, v: r => r.n.d30.opened ?? -1, h: r => nf(r.n.d30.opened) + (r.n.d30.opened !== null && r.n.tracked30 ? '<small class="pc">' + rate(r.n.d30.opened, r.n.tracked30) + '</small>' + rb(r.n.d30.opened, r.n.tracked30) : '')},
  {k: 'clicked', l: 'Clicked', n: 1, v: r => r.n.d30.clicked ?? -1, h: r => nf(r.n.d30.clicked) + (r.n.d30.clicked !== null && r.n.tracked30 ? '<small class="pc">' + rate(r.n.d30.clicked, r.n.tracked30) + '</small>' + rb(r.n.d30.clicked, r.n.tracked30) : '')},
  {k: 'replies', l: 'Replies', n: 1, v: r => r.n.d30.replies ?? -1, h: r => nf(r.n.d30.replies)},
  {k: 'conv', l: 'Booked', n: 1, v: r => r.n.d30.conv ?? -1, h: r => nf(r.n.d30.conv), t: 'Conversions: bookings from the email'},
  {k: 'optouts', l: 'Opt-outs', n: 1, v: r => r.n.d30.optouts ?? -1, h: r => nf(r.n.d30.optouts), t: 'Unsubscribes and STOP replies'},
  {k: 'bounces', l: 'Bounces', n: 1, v: r => r.n.d30.bounces ?? -1, h: r => nf(r.n.d30.bounces)},
  {k: 'failed', l: 'Failed', n: 1, v: r => r.n.d30.failed ?? -1, h: r => r.n.d30.failed ? '<b class="badn">' + r.n.d30.failed + '</b>' : nf(r.n.d30.failed), t: 'Could not send'}];
const PHONE_HIDE = ['channels', 'type', 'last', 'next', 'delivered', 'replies', 'conv', 'optouts', 'bounces', 'failed'];
let hidden = (() => { try { const h = JSON.parse(localStorage.getItem('outbox.cols') || 'null'); if (Array.isArray(h)) return h } catch (e) {} return matchMedia('(max-width:700px)').matches ? PHONE_HIDE.slice() : [] })();
const F = {ch: '', st: '', ty: '', q: ''}; let SORT = {k: '', dir: 1}, drId = null, drTab = 'messages', colsOpen = false;
function sw(r) {
  const o = r.enabled === true, lbl = o ? 'On' : r.enabled === false ? 'Off' : '?';
  if (r.control && r.control.kind === 'peaklist') return '<button type="button" class="sw' + (o ? ' on' : '') + '" role="switch" aria-checked="' + o + '" data-peaksw="' + esc(r.control.list) + '" aria-label="' + esc((o ? 'Pause ' : 'Start ') + r.name) + '" title="' + esc(o ? 'Sending: press to pause' : 'Paused: press to start (the Peak sender checks first)') + '"><span></span></button>';
  return '<span class="sw ro' + (o ? ' on' : '') + '" role="img" aria-disabled="true" aria-label="' + esc(lbl + ', read only') + '" title="' + esc('Read only here (' + lbl + '). ' + r.switchText) + '"><span></span></span><span class="rol" aria-hidden="true">' + lbl.toLowerCase() + '</span>';
}
const rows = () => (V.streams && V.streams[tab]) || [];
function shown() {
  const q = F.q.trim().toLowerCase();
  let R = rows().filter(r => (!F.ch || r.channels.includes(F.ch)) && (!F.st || r.status === F.st) && (!F.ty || r.type === F.ty) && (!q || (r.name + ' ' + r.desc + ' ' + r.who).toLowerCase().includes(q)));
  if (SORT.k) { const c = COLS.find(x => x.k === SORT.k) || {v: r => r.name.toLowerCase()}; const g = SORT.k === 'name' ? (r => r.name.toLowerCase()) : c.v; R = R.slice().sort((a, b) => { const x = g(a), y = g(b); return (x < y ? -1 : x > y ? 1 : 0) * SORT.dir }) }
  return R;
}
function numsRow(R) {
  const s = V.summary, bad = s.attention.filter(a => a.level === 'bad').length;
  let t = 0, d7 = 0, d30 = 0, op = 0, opd = 0, cl = 0, cld = 0, rp = 0, bo = 0, rpOn = false, boOn = false;
  for (const r of R) { const a = r.n.d30; t += r.n.today; d7 += r.n.d7.sent; d30 += a.sent; if (a.opened !== null && r.n.tracked30) { op += a.opened; opd += r.n.tracked30 } if (a.clicked !== null && r.n.tracked30) { cl += a.clicked; cld += r.n.tracked30 } if (a.replies !== null) { rp += a.replies; rpOn = true } if (a.bounces !== null) { bo += a.bounces; boOn = true } }
  const cell = (l, b, sm, cls, id) => '<div' + (cls ? ' class="' + cls + '"' : '') + (id ? ' id="' + id + '"' : '') + '><span>' + l + '</span><b>' + b + '</b>' + (sm ? '<small>' + esc(sm) + '</small>' : '') + '</div>';
  return '<div class="nums sxnums" id="tiles">' + cell('Sent today', sum(s.sent), split(s.sent), '', 'ts') + cell('Waiting to send', sum(s.waiting), split(s.waiting) + (s.waitingPaused ? ' (+' + s.waitingPaused + ' on paused Peak lists)' : ''), '', 'tw')
    + cell('Failed today', sum(s.failed), split(s.failed), sum(s.failed) ? 'badc' : '', 'tf') + cell('Needs attention', bad, s.attention.length - bad + ' more to know', bad ? 'badc' : '', 'ta')
    + cell('Sent, 7 days', d7, '') + cell('Sent, 30 days', d30, '') + cell('Open rate', opd ? rate(op, opd) : '–', opd ? op + ' of ' + opd + ' counted' : 'not counted')
    + cell('Click rate', cld ? rate(cl, cld) : '–', cld ? cl + ' of ' + cld + ' counted' : 'not counted') + cell('Replies', rpOn ? rp : '–', rpOn ? '30 days' : 'not counted here') + cell('Bounces', boOn ? bo : '–', boOn ? '30 days' : 'not checked here', boOn && bo > 0 ? 'badc' : '') + '</div>';
}
function attHtml() {
  const A = V.summary.attention, F4 = matchMedia('(max-width:700px)').matches ? 2 : 4;
  const li = a => '<li class="' + esc(a.level) + '">' + esc(a.text) + '</li>';
  return '<ul class="att sxatt" id="att">' + (A.length ? A.slice(0, F4).map(li).join('') + (A.length > F4 ? '<li class="more"><details><summary>' + (A.length - F4) + ' more to know</summary><ul class="att">' + A.slice(F4).map(li).join('') + '</ul></details></li>' : '') : '<li class="info">Nothing needs you right now.</li>') + '</ul>';
}
const LEADS = {
  peak: () => 'Every Peak email here goes out as ' + esc((V.peak.from && V.peak.from.name) || 'Peak Partnerships') + ' &lt;' + esc((V.peak.from && V.peak.from.email) || 'partnerships@peakpickleball.us') + '&gt;' + (V.peak.lists || []).filter(L => L.from && L.from.email && V.peak.from && L.from.email !== V.peak.from.email).map(L => ', except the ' + esc(L.name) + ' list, which goes as ' + esc(L.from.name ? L.from.name + ' <' + L.from.email + '>' : L.from.email)).join('') + '; replies are read from there onto the Peak desk. The list blasts switch here or in the Peak controls below; tour confirmations and desk emails switch in the Peak desk.',
  sixfold: () => 'These come from the Sixfold app (Brandon\'s company, run by Jen); nothing here turns one on or off or changes who gets it. <b>One thing you can change here:</b> the words of the four customer emails (Change the words, in each one\'s drawer), which go to Jen\'s customers.',
  traverse: () => 'The Prospect Desk, the website, sign-ups and the client apps. <b>Read only</b> here.',
  surge: () => 'No email is sent automatically for Surge. When one is, it shows here.',
  texts: () => esc(V.texts.note)};
function opts(id, label, vals, cur) { return '<select id="' + id + '" aria-label="' + label + '"><option value="">' + label + ': all</option>' + vals.map(v => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + '</select>' }
function sortb(k, l) { const o = SORT.k === k; return '<button class="sb" data-sort="' + k + '" aria-sort="' + (o ? (SORT.dir === 1 ? 'ascending' : 'descending') : 'none') + '">' + esc(l) + '<i aria-hidden="true">' + (o ? (SORT.dir === 1 ? '▲' : '▼') : '↕') + '</i></button>' }
function draw() {
  if (!on || !V) return;
  document.title = 'Dispatch' + (V.companyName ? ' · ' + V.companyName : '');
  const all = rows(), R = shown(), vis = COLS.filter(c => !hidden.includes(c.k)), uniq = (f, base) => [...new Set(base.concat(all.map(f)))];
  if (!$('#sxmain')) { $('#view').innerHTML = '<div id="sxmain"></div><div id="secPeak"></div>'; peakFrame = null }
  let h = '<div class="sxhead"><div class="ph"><h1>Sending</h1><span class="soft">' + all.length + '</span><div class="r"><span class="soft" id="asof">as of ' + esc(when(V.now)) + '</span><button class="btn" id="sxreload">Reload</button></div></div>'
    + '<p class="intro">Every email that goes out by itself now' + (V.companyName ? ' for ' + esc(V.companyName) : '') + ', one row per stream, with what happened to it in the last 30 days. ' + (V.auto ? 'The follow-up journeys being built are under <a href="#/automations">Automations</a>: they run in shadow and send nothing yet.' : '') + '</p>'
    + '<div id="flash"></div><p class="wk sxlead">' + LEADS[tab]() + '</p>' + numsRow(all) + attHtml() + '</div>';
  if (!V.company) h += '<div class="seg sxsecs" role="tablist" id="tabs">' + TABS.map(t => '<button role="tab" data-tab="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>').join('') + '</div>';
  if (tab === 'peak' && V.peak.ready) { const C = V.peak.conn || {}; h += '<p class="hint sxpk">Microsoft: ' + (C.connected ? 'connected (' + esc(C.email) + ')' : C.status === 'reconnect' ? '<b class="badn">needs reconnecting</b>' : '<b class="badn">not connected</b>') + '. Window: ' + esc(V.peak.window) + ', ' + V.peak.rate + ' an hour. Last hourly run: ' + esc(V.peak.lastRun || 'none yet') + '. <a href="#sxpeak" id="gopc">Peak controls</a> · <a href="#ret" id="gort">Where Microsoft comes back to</a></p>' }
  if (tab !== 'peak' && V[tab] && V[tab].bounceScan) h += '<p class="hint">Bounce check, last run: ' + esc(V[tab].bounceScan) + '</p>';
  h += '<div id="secList"><div class="bar">' + '<input id="fq" class="q" type="search" placeholder="Search by name" aria-label="Search" value="' + esc(F.q) + '">' + opts('fch', 'Channel', ['Email', 'SMS'], F.ch) + opts('fst', 'Status', uniq(r => r.status, ['Running', 'Paused', 'Draft', 'Scheduled', 'Done']), F.st) + opts('fty', 'Type', uniq(r => r.type, ['Triggered', 'Recurring', 'One time']), F.ty)
    + '<div class="r colw"><button class="btn" id="colb" aria-expanded="' + colsOpen + '" aria-controls="colp">Columns</button><div id="colp" class="cols' + (colsOpen ? '' : ' hide') + '" role="group" aria-label="Show or hide columns"><h4>Columns</h4>'
    + COLS.map(c => '<label><input type="checkbox" data-col="' + c.k + '"' + (hidden.includes(c.k) ? '' : ' checked') + '> ' + esc(c.l) + '</label>').join('') + '<div class="ft"><button class="btn sm" id="colr">Reset</button></div></div></div></div>';
  h += '<div class="tw sxtw"><table class="lt sxlt"><thead><tr><th class="nm">' + sortb('name', 'Name') + '</th>' + vis.map(c => '<th' + (c.n ? ' class="num"' : '') + (c.t ? ' title="' + esc(c.t) + '"' : '') + '>' + sortb(c.k, c.l) + '</th>').join('') + '<th class="act"><span class="sr">View</span></th></tr></thead><tbody>';
  h += R.map(r => '<tr data-row="' + esc(r.id) + '"><td class="nm"><button data-view="' + esc(r.id) + '">' + esc(r.name) + '</button><small>' + esc(r.who) + '</small></td>' + vis.map(c => '<td data-c="' + c.k + '"' + (c.n ? ' class="num"' : '') + '>' + c.h(r) + '</td>').join('')
    + '<td class="act"><button class="eye" data-view="' + esc(r.id) + '" aria-label="View ' + esc(r.name) + '" title="View"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button></td></tr>').join('');
  if (!R.length) h += '<tr><td colspan="' + (vis.length + 2) + '" class="empty">' + (all.length ? 'Nothing matches these filters.' : tab === 'texts' ? 'No text messages are sent automatically yet.' : 'Nothing here yet.') + '</td></tr>';
  h += '</tbody></table></div><p class="listnote">' + R.length + ' of ' + all.length + ' shown. Numbers are the emails sent in the last 30 days and what happened to them (open and click rates are out of the ones counted). <span class="dash">–</span> means not counted for that email. Opens are rough: Apple Mail opens every image (high), Outlook often blocks them (low).</p></div>';
  $('#sxmain').innerHTML = h;
  if (tab === 'peak') { if (!peakFrame || !document.body.contains(peakFrame)) drawPeakFrame() } else { peakFrame = null; $('#secPeak').innerHTML = '' }
  wire();
  if (drId) { if (byId(drId)) drDraw(); else drClose(true) }
}
function wire() {
  $('#sxreload').onclick = () => { load(); if (peakFrame && tab === 'peak') try { peakFrame.contentWindow.location.reload() } catch (e) {} };
  $$('#tabs [data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; try { localStorage.setItem('outbox.tab', tab) } catch (e) {} peakFrame = null; draw() });
  $('#fch').onchange = e => { F.ch = e.target.value; draw() }; $('#fst').onchange = e => { F.st = e.target.value; draw() }; $('#fty').onchange = e => { F.ty = e.target.value; draw() };
  $('#fq').oninput = e => { F.q = e.target.value; const p = e.target.selectionStart; draw(); const n = $('#fq'); n.focus(); try { n.setSelectionRange(p, p) } catch (x) {} };
  $('#colb').onclick = e => { e.stopPropagation(); colsOpen = !colsOpen; $('#colp').classList.toggle('hide', !colsOpen); $('#colb').setAttribute('aria-expanded', String(colsOpen)) };
  $$('[data-col]').forEach(b => b.onchange = () => { const k = b.dataset.col; hidden = b.checked ? hidden.filter(x => x !== k) : hidden.concat(k); try { localStorage.setItem('outbox.cols', JSON.stringify(hidden)) } catch (e) {} colsOpen = true; draw() });
  $('#colr').onclick = () => { hidden = []; try { localStorage.removeItem('outbox.cols') } catch (e) {} draw() };
  $$('[data-sort]').forEach(b => b.onclick = () => { const k = b.dataset.sort; SORT = SORT.k === k ? (SORT.dir === 1 ? {k, dir: -1} : {k: '', dir: 1}) : {k, dir: 1}; draw() });
  $$('#view [data-view]').forEach(b => b.onclick = () => drOpen(b.dataset.view));
  $$('#view [data-peaksw]').forEach(b => b.onclick = () => peakSwitch(b.dataset.peaksw));
  if ($('#gopc')) $('#gopc').onclick = e => { e.preventDefault(); const f = $('#pf'); if (f) f.scrollIntoView({behavior: 'smooth'}) };
  if ($('#gort')) $('#gort').onclick = e => { e.preventDefault(); const f = $('#ret'); if (f) f.scrollIntoView({behavior: 'smooth'}) };
}
document.addEventListener('click', e => { if (!on || !colsOpen || e.target.closest('.colw')) return; colsOpen = false; const p = $('#colp'); if (p) { p.classList.add('hide'); $('#colb').setAttribute('aria-expanded', 'false') } });

/* ---------- Peak's list switch: the Peak sender's own Start and Pause, with its own checks (it refuses Start while the email is a DRAFT,
   the postal address is missing or Microsoft is not connected), the same question first as on its own page */
async function peakApi(action, body, get) {
  const o = body === undefined ? {credentials: 'same-origin'} : {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'X-PM': '1'}, body: JSON.stringify(body)};
  const r = await fetch('peak/api.php?action=' + action + (get || ''), o); let j = {}; try { j = await r.json() } catch (e) { j = {ok: false, error: 'The Peak sender did not answer properly.'} }
  if (j.signin) { signedOut(); throw new Error('signin') }
  if (!j.ok) throw new Error(j.error || 'Something went wrong.'); return j;
}
async function peakSwitch(k) {
  const L = (V.peak.lists || []).find(x => x.id === k); if (!L) return; const F0 = (L.from && L.from.email) ? L.from : (V.peak.from || {});   /* the list's own sender (12 Dec: Hot leads go from Matthew's own mailbox) */
  let msg = '', cls = 'ok';
  try {
    if (L.status === 'running') { await peakApi('pause', {list: k}); msg = esc(L.name) + ' paused. Nothing more goes out from this list until you press Start.' }
    else {
      if (!confirm('Start sending "' + L.name + '" as ' + (F0.email || 'Peak Partnerships') + '?\n\n' + L.queued + ' people, ' + V.peak.rate + ' an hour, ' + V.peak.window + '.' + (L.notBefore && L.notBefore * 1000 > Date.now() ? '\nIt waits until ' + new Date(L.notBefore * 1000).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) + ' before the first one.' : '') + '\n\nSubject: ' + ((L.template && L.template.subject) || ''))) return;
      await peakApi('start', {list: k}); msg = esc(L.name) + ' started. The next hourly run sends the first ones.' }
  } catch (e) { if (e.message === 'signin') return; msg = esc(e.message); cls = '' }
  await load(); flash(msg, cls); if (peakFrame) try { peakFrame.contentWindow.location.reload() } catch (e) {}
}

/* ---------- the drawer (the Automations drawer's look: #dr) */
const byId = id => rows().find(r => r.id === id) || Object.values(V.streams || {}).flat().find(r => r.id === id);
function drOpen(id) { drId = id; drTab = 'messages'; $('#drbg').classList.remove('hide'); $('#dr').classList.remove('hide'); document.body.classList.add('drawer'); drDraw(); setTimeout(() => { const x = $('#drx'); if (x) x.focus() }, 30) }
function drClose(quiet) {
  const id = drId; if (!id) return; drId = null; $('#dr').classList.add('hide'); $('#drbg').classList.add('hide'); $('#dr').innerHTML = ''; document.body.classList.remove('drawer');
  if (!quiet) { const b = document.querySelector('.eye[data-view="' + CSS.escape(id) + '"]'); if (b) b.focus() }
}
$('#drbg').addEventListener('click', () => { if (drId) drClose() });
function itemOf(r) { if (r.id.startsWith('sx-')) return V.sixfold.items.find(i => i.id === r.ref); if (r.id.startsWith('tv-')) return V.traverse.items.find(i => i.id === r.ref); return null }
function drDraw() {
  const r = byId(drId); if (!r) { drClose(true); return }
  let h = '<div class="dh"><div><h2 id="drt">' + esc(r.name) + '</h2><div class="dmeta">' + pill(r.status) + tyPill(r.type) + r.channels.map(chPill).join('') + '<span>' + (r.updated ? 'Updated ' + esc(when(r.updated)) : 'Last change not recorded') + '</span></div></div><button id="drx" class="btn sm x" aria-label="Close"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div><div class="dbody">';
  /* the controls that belong to it */
  if (r.control && r.control.kind === 'peaklist') { const L = V.peak.lists.find(x => x.id === r.ref) || {blocks: []};
    h += '<div class="dctl">' + sw(r) + '<div class="tx"><b>' + (r.enabled ? 'Sending' : 'Paused') + '</b><span>The Peak sender\'s own Start and Pause.</span></div></div>'
      + (L.status !== 'running' && L.blocks && L.blocks.length ? '<div class="blockmsg"><b>Start is blocked:</b><br>' + L.blocks.map(esc).join('<br>') + '</div>' : '')
      + '<div class="btnrow" style="margin-top:10px"><button class="btn" id="drprev" data-list="' + esc(r.ref) + '">' + (L.follow ? 'Preview each email (' + (L.queued || 0) + ')' : 'Preview the next 3') + '</button><button class="btn" id="drpc">Edit the email, settings, who is on it</button></div><div id="drpv"></div>' }
  else h += '<div class="dctl">' + sw(r) + '<div class="tx"><b>Read only here</b><span>' + esc(r.switchText) + '</span></div></div>';
  if (r.editable) h += '<div class="btnrow" style="margin-top:10px"><button class="btn pri" data-ed="' + esc(r.ref) + '">Change the words</button><span class="hint">The wording, a preview and the saved versions.</span></div>';
  if (r.id === 'peak-tours' && V.peak.tours) h += '<p class="hint" style="margin-top:8px"><a href="' + esc(V.peak.tours.desk) + '" target="_blank" rel="noopener">Open the Peak desk\'s Tours</a> (Retry for one not sent).</p>';
  h += '<dl class="facts"><dt>What</dt><dd>' + esc(r.desc) + '</dd><dt>Now</dt><dd>' + esc(r.statusWhy || r.status) + '</dd><dt>Last run</dt><dd>' + (r.last ? esc(when(r.last)) : 'never') + '</dd><dt>Next</dt><dd>' + (r.next ? esc(when(r.next)) + (r.nextText ? ' (' + esc(r.nextText) + ')' : '') : esc(r.nextText || 'not described yet')) + '</dd></dl>';
  h += '<h3>How it works</h3><ol class="how">' + r.how.map(s => '<li><span class="k k-' + esc(s[0].toLowerCase()) + '">' + esc(s[0]) + '</span><span>' + esc(s[1]) + '</span></li>').join('') + '</ol>';
  const T = [['messages', 'Messages'], ['flow', 'Flow'], ['stats', 'Stats']];
  h += '<div class="dtabs" role="tablist" aria-label="Details">' + T.map(t => '<button role="tab" id="dt-' + t[0] + '" data-dt="' + t[0] + '" aria-selected="' + (drTab === t[0]) + '" aria-controls="dp">' + t[1] + '</button>').join('') + '</div><div id="dp" role="tabpanel" aria-labelledby="dt-' + drTab + '">' + drPanel(r) + '</div></div>';
  $('#dr').innerHTML = h;
  $('#drx').onclick = () => drClose();
  $$('#dr [data-dt]').forEach(b => b.onclick = () => { drTab = b.dataset.dt; drDraw() });
  $$('#dr [data-peaksw]').forEach(b => b.onclick = () => peakSwitch(b.dataset.peaksw));
  $$('#dr [data-ed]').forEach(b => b.onclick = () => edOpen(b.dataset.ed));
  if ($('#drpc')) $('#drpc').onclick = () => { drClose(true); const f = $('#pf'); if (f) f.scrollIntoView({behavior: 'smooth'}) };
  if ($('#drprev')) $('#drprev').onclick = async () => { const el = $('#drpv'); if (el.innerHTML) { el.innerHTML = ''; return }
    try { const j = await peakApi('preview', undefined, '&list=' + encodeURIComponent($('#drprev').dataset.list)); el.innerHTML = (j.draft ? '<div class="blockmsg">This is still the DRAFT placeholder: it cannot be sent.</div>' : '') + (j.messages.length ? j.messages.map(m => '<p class="hint" style="margin-top:10px">To <b>' + esc(m.name ? m.name + ' <' + m.to + '>' : m.to) + '</b> at ' + esc(m.company) + '</p><pre class="pvt pv">' + esc(m.subject) + '\n\n' + esc(m.body) + '</pre>').join('') : '<p class="hint">Nobody is waiting on this list.</p>') } catch (e) { if (e.message !== 'signin') el.innerHTML = '<div class="blockmsg">' + esc(e.message) + '</div>' } };
  if (drTab === 'messages' && r.words) drWords(r);
}
function drPanel(r) {
  if (drTab === 'messages') return r.messages.map(m => '<div class="msg sxmsg"><h4>' + esc(m.label) + '</h4><dl class="facts"><dt>From</dt><dd>' + esc(m.from) + '</dd><dt>Subject</dt><dd data-subj>' + esc(m.subject) + '</dd></dl>'
    + (m.preview ? '<pre class="pvt pv">' + esc(m.preview) + '</pre>' : r.words ? '' : '<p class="hint">Text preview: not described yet.</p>') + (m.note ? '<p class="hint">' + esc(m.note) + '</p>' : '') + '</div>').join('') + (r.words ? '<div id="drw" class="hint">Loading the words in use…</div>' : '');
  if (drTab === 'flow') { const it = itemOf(r), t = it && it.track, pk = r.control && r.control.kind === 'peaklist';
    const tr = pk ? ['opens', 'clicks', 'replies', 'bookings', 'opt-outs', 'bounces'] : r.id === 'tv-desk' ? ['clicks', 'bounces', 'opt-outs'] : r.id === 'peak-tours' ? ['opens'] : t ? (t.opensOnly ? ['opens'] : ['opens', 'clicks']) : [];
    return '<div class="flow sxflow">' + r.how.map((s, i) => '<div class="fn"><span class="k k-' + esc(s[0].toLowerCase()) + '">' + (i + 1) + '. ' + esc(s[0]) + '</span><p>' + esc(s[1]) + '</p></div>').join('<div class="fa" aria-hidden="true"></div>')
      + '<div class="fa" aria-hidden="true"></div><div class="fn"><span class="k">COUNTED</span><p>Each send' + (tr.length ? ', and its ' + esc(tr.join(', ')) : '') + (r.n.d30.failed !== null ? '; failures are listed' : '') + '.</p></div></div>' }
  /* stats: 7 and 30 days, with small bars against the emails sent; then everything the old card showed */
  const B = (w, lab) => { const a = r.n[w], tk = w === 'd30' ? r.n.tracked30 : r.n.tracked7, mx = Math.max(1, a.sent);
    const L = [['Sent', a.sent, a.sent], ['Opened', a.opened, tk], ['Clicked', a.clicked, tk], ['Replies', a.replies, a.sent], ['Bounces', a.bounces, a.sent], ['Failed', a.failed, a.sent]];
    return '<div class="sbx"><h4>' + lab + '</h4>' + L.map(x => '<div class="br br-' + x[0].toLowerCase() + '"><span>' + x[0] + '</span><div class="bt"><i style="width:' + (x[1] === null || x[1] === undefined ? 0 : Math.min(100, Math.round(100 * x[1] / mx))) + '%"></i></div><b>' + nf(x[1]) + (x[1] && x[0] !== 'Sent' && x[2] ? ' <small>' + rate(x[1], x[2]) + '</small>' : '') + '</b></div>').join('') + '</div>' };
  let h = '<div class="sgrid sxsg">' + B('d7', 'Last 7 days') + B('d30', 'Last 30 days') + '</div>';
  const it = itemOf(r);
  if (it) { h += '<dl class="facts"><dt>Opens</dt><dd>' + esc(it.opens) + '</dd><dt>Clicks</dt><dd>' + esc(it.clicks) + '</dd></dl>'; if (it.note) h += '<p class="hint">' + esc(it.note) + '</p>'; if (it.skipped30) h += '<p class="hint">' + it.skipped30 + ' not sent in 30 days (no email on file or unsubscribed).</p>';
    if (it.fails.length) h += '<div class="blockmsg"><b>Failed: ' + it.failToday + ' today, ' + it.fail7 + ' in 7 days, ' + it.fail30 + ' in 30 days</b><br>' + it.fails.map(f => esc(when(f.at) + ': ' + f.why)).join('<br>') + '</div>';
    if (it.track) h += trackHtml(it); }
  else if (r.control && r.control.kind === 'peaklist') { const L = V.peak.lists.find(x => x.id === r.ref); if (L) { const R = L.rates || {};
    h += '<p class="hint">All time: <b>' + L.sent + '</b> sent, ' + L.queued + ' waiting. Of those sent: ' + R.open + '% opened, ' + R.click + '% clicked, ' + R.reply + '% replied, ' + R.booked + '% booked, ' + R.bounce + '% bounced. ' + L.people + ' people at ' + L.orgs + ' organisations on the list.' + (L.skips && L.skips.length ? ' Skipped on the desk: ' + L.skips.map(x => esc(x[0]) + ', ' + x[1]).join(' · ') + '.' : '') + '</p>' } }
  else if (r.id === 'peak-tours') { const TC = V.peak.tours; h += '<p class="hint">' + TC.today + ' today, ' + TC.d7 + ' in 7 days, ' + TC.d30 + ' in 30 days' + (TC.tests ? ' (plus ' + TC.tests + ' test' + (TC.tests === 1 ? '' : 's') + ')' : '') + '. ' + (TC.sentAll ? 'Opened (rough): ' + TC.opened30 + ' of ' + TC.sent30 + ' in 30 days' + (TC.sent30 ? ' (' + pc(TC.openRate30) + ')' : '') + '.' : 'Opens are counted from the next one sent' + (TC.pixel ? '' : ' once the desk\'s "Count opens with a 1x1 image" setting is on') + '.') + '</p>'
    + (TC.open.length ? '<div class="blockmsg"><b>Not sent: ' + TC.open.length + '</b><br>' + TC.open.map(x => esc((x.method === 'CANCEL' ? 'Cancellation, ' : '') + x.company + ' (' + x.to + '), ' + when(x.at) + ': ' + x.why)).join('<br>') + '</div>' : '') }
  else if (r.id === 'peak-deskmails') { const DM = V.peak.deskmails; h += '<p class="hint">' + DM.today + ' today, ' + DM.d7 + ' in 7 days, ' + DM.d30 + ' in 30 days.</p>' + (DM.open.length ? '<div class="blockmsg"><b>Not sent: ' + DM.open.length + '</b> (Retry is on the card)<br>' + DM.open.map(x => esc(x.company + ' (' + x.to + ', by ' + x.by + '), ' + when(x.at) + ': ' + x.why)).join('<br>') + '</div>' : '') }
  return h;
}
/* the words a Sixfold customer email uses now, from the app (text only; the designed preview is in Change the words) */
async function drWords(r) {
  const box = $('#drw'); if (!box) return; let W0;
  try { W0 = await api('sxwords') } catch (e) { if (e.message === 'signin') return; box.textContent = 'The words in use could not be loaded (' + e.message.replace(/\.$/, '') + '). The built-in subject is shown above; the text is not described here until the app answers.'; return }
  if (drId !== r.id || drTab !== 'messages') return;
  const K = W0.kinds && W0.kinds[r.words]; if (!K) { box.textContent = 'The words in use are not described yet.'; return }
  const lines = Object.entries(K.lines).map(([k, L]) => [L, (K.now && K.now[k] !== undefined) ? K.now[k] : L.def]);
  const sj = lines.find(x => x[0].where === 'subject'); const d = document.querySelector('#dp [data-subj]'); if (sj && d) d.textContent = sj[1];
  box.innerHTML = '<p class="hint"><b>' + (K.active && K.active !== 'v0' ? 'Version ' + esc(K.active.slice(1)) + ' is in use.' : 'The built-in words are in use.') + '</b> Fields in {curly brackets} are filled in for each customer.</p><pre class="pvt pv">' + lines.filter(x => x[0].where !== 'subject').map(x => esc(x[1])).join('\n\n') + '</pre>';
}
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !on) return; if (edK) { edClose(); return } if (drId) drClose() });

/* the Peak sender's own page, framed under the Peak list (every control it has, as before), and the Microsoft redirect switch */
function drawPeakFrame() {
  const R = V.peak.redirect || {};
  let h = '<section class="panel" id="sxpeak" style="margin-top:22px"><div class="hd"><h2>Peak controls</h2><span class="soft">the Peak sender\'s own page: lists, the email, preview, Start and Pause, settings, do-not-email, Connect Microsoft</span></div>';
  h += '<div class="bd"><iframe id="pf" class="sxpf" title="Peak email" src="peak/?embed=1' + (Q.get('ms') ? '&ms=' + encodeURIComponent(Q.get('ms')) : '') + '"></iframe></div></section>';
  h += '<section class="panel" id="ret" style="margin-top:16px"><div class="hd"><h2>Where Microsoft comes back to</h2></div><div class="bd"><p class="hint">After Connect Microsoft, Microsoft returns to <code>' + esc(R.now) + '</code>, which forwards here. To have it come straight back here, add <code>' + esc(R.new) + '</code> as a redirect URI in Entra (App registrations, Matthew outreach, Authentication), then switch below. The old one keeps working either way.</p>'
    + '<div class="btnrow" style="margin-top:10px"><button class="btn' + (R.choice === 'old' ? ' pri' : '') + '" data-ret="old">The old address (registered)</button><button class="btn' + (R.choice === 'outbox' ? ' pri' : '') + '" data-ret="outbox">Outbox directly (add it in Entra first)</button></div></div></section>';
  $('#secPeak').innerHTML = h;
  peakFrame = $('#pf'); const fit = () => { try { const d = peakFrame.contentDocument; if (d && d.documentElement) peakFrame.style.height = Math.max(600, (d.body ? d.body.scrollHeight : d.documentElement.scrollHeight) + 8) + 'px' } catch (e) {} };
  /* a change made in the Peak controls shows in the list too */
  peakFrame.addEventListener('load', () => { fit(); try { new ResizeObserver(fit).observe(peakFrame.contentDocument.body) } catch (e) { setInterval(fit, 1500) } });
  $$('[data-ret]').forEach(b => b.onclick = async () => { const to = b.dataset.ret; if (to === 'outbox' && !confirm('Only switch once ' + R.new + ' is added in Entra. If it is not, Microsoft will refuse the sign-in. Switch?')) return; try { await api('peakreturn', {to}); peakFrame = null; await load() } catch (e) { flash(esc(e.message)) } });
}
window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.outbox === 'signin') signedOut() });

/* ---------- the words of Sixfold's customer emails (2026-11-18): the lines, a preview with a made-up customer, Save, the versions and
   Put this back. The Sixfold app checks and keeps them; this only shows and sends them. */
let W = null, edK = null, edLines = {}, edSample = 'a';
const WHERE = {subject: 'Subject', email: 'In the email', button: 'Button', text: 'Plain-text copy only'};
async function edOpen(k) {
  try { W = await api('sxwords') } catch (e) { if (e.message !== 'signin') flash(esc(e.message)); return }
  const K = W.kinds && W.kinds[k]; if (!K) { flash('That email cannot be changed here.'); return }
  edK = k; edLines = Object.assign({}, K.now); edSample = Object.keys(K.samples)[0] || 'a';
  $('#ed').classList.remove('hide'); document.body.style.overflow = 'hidden'; edDraw(); edPreview();
}
function edClose() { const e = $('#ed'); if (!e) return; e.classList.add('hide'); e.innerHTML = ''; document.body.style.overflow = ''; edK = null }
function edDraw() {
  const K = W.kinds[edK], it = (V.sixfold.items.find(i => i.id === edK) || {}), t = it.track || {byVersion: []};
  let h = '<div class="box"><div class="ph"><h1>' + esc(K.name) + ': the words</h1><div class="r"><button class="btn" id="edx">Close</button></div></div>';
  h += '<div class="blockmsg"><b>Jen runs Sixfold: these words go to Jen\'s customers.</b> A save changes every ' + esc(K.name.toLowerCase()) + ' from the next one on: the automatic ones and the ones Jen sends from her app. Nothing is sent now. Each save is logged as "Matthew (Outbox)", and any earlier wording can be put back. Let Jen know when you change one.</div>';
  h += '<p class="hint" style="margin:10px 0">Fields in {curly brackets} are filled in for each customer: keep them as they are. Words in [square brackets] become the link. Lines marked "Plain-text copy only" are in the plain version a few mail apps show instead of the designed one. The boxes, buttons, the balance and the agreement itself stay as they are; only the words change.</p>';
  h += '<div class="edgrid"><div>';
  for (const [key, L] of Object.entries(K.lines)) {
    const v = edLines[key] ?? L.def;
    h += '<div class="ln" data-lnbox="' + key + '"><label class="l" for="ln-' + key + '">' + esc(L.label) + '<span class="w">' + esc(WHERE[L.where] || L.where) + '</span></label>'
      + '<textarea id="ln-' + key + '" data-ln="' + key + '" rows="' + Math.min(4, Math.max(1, Math.ceil(v.length / 55))) + '"' + (v !== K.now[key] ? ' class="chg"' : '') + '>' + esc(v) + '</textarea>'
      + (L.when ? '<div class="hint">' + esc(L.when) + '</div>' : '')
      + (L.fields.length ? '<div class="hint">Can use: ' + L.fields.map(f => '<code title="' + esc(W.fields[f] || '') + '">{' + f + '}</code>').join(' ') + (L.need.length ? ' · must keep ' + L.need.map(f => '<code>{' + f + '}</code>').join(' ') : '') + '</div>' : '')
      + (L.link ? '<div class="hint">Must keep one pair of [square brackets]: the words that become the link.</div>' : '')
      + '<div class="hint" data-defbox="' + key + '"' + (v === L.def ? ' style="display:none"' : '') + '>Built-in: ' + esc(L.def) + ' <button class="btn sm" data-def="' + key + '">Use the built-in words</button></div>'
      + '<div class="err" data-err="' + key + '"></div></div>';
  }
  h += '</div><div><div class="btnrow"><b>Preview</b>' + Object.entries(K.samples).map(([s, l]) => '<button class="btn sm' + (s === edSample ? ' pri' : '') + '" data-smp="' + s + '">' + esc(l) + '</button>').join('') + '<button class="btn sm" id="edpv">Update the preview</button></div>'
    + '<p class="hint" id="edsubj" style="margin-top:8px"></p><iframe class="edfr" id="edfr" sandbox="" title="Preview"></iframe><details class="sxd"><summary>Plain-text copy</summary><pre id="edtxt" class="pvt"></pre></details>'
    + '<p class="hint">A made-up customer, Alex Sample. A preview\'s links are the plain ones; a real email counts opens and clicks.</p>'
    + '<label class="l" for="ednote">What changed (optional, kept with the version)</label><input id="ednote" maxlength="200">'
    + '<div class="btnrow" style="margin-top:10px"><button class="btn pri" id="edsave">Save for Jen\'s customers</button><span class="hint" id="edmsg"></span></div></div></div>';
  const stat = v => (t.byVersion || []).find(b => b.v === v);
  const vs = [{v: 'v0', at: 0, by: '', note: 'The words this email has always had.'}].concat(K.versions.slice().reverse());
  h += '<h3 style="margin:18px 0 6px;font-size:14px">Versions: compare how each did</h3><table class="t"><tr><th>Version</th><th>Saved</th><th>Sent</th><th>Opened</th><th>Clicked</th><th></th></tr>'
    + vs.map(x => { const s = stat(x.v); return '<tr><td>' + (x.v === 'v0' ? 'Built-in words' : 'Version ' + esc(x.v.slice(1))) + (K.active === x.v ? '<span class="tag">in use</span>' : '') + (x.note ? '<br><span class="soft tiny">' + esc(x.note) + '</span>' : '') + '</td><td>' + (x.at ? esc(when(x.at)) + (x.by ? '<br><span class="soft tiny">' + esc(x.by) + '</span>' : '') : '-') + '</td><td>' + (s ? s.sent : 0) + '</td><td>' + (s ? s.opened + ' (' + pc(s.openRate) + ')' : '-') + '</td><td>' + (s ? s.clicked + ' (' + pc(s.clickRate) + ')' : '-') + '</td><td>' + (K.active === x.v ? '' : '<button class="btn sm" data-rv="' + esc(x.v) + '">Put this back</button>') + '</td></tr>' }).join('') + '</table>'
    + '<p class="hint">Opened may include Apple Mail\'s automatic opens. Clicks are the number to compare. Give a wording a few weeks of sends before judging it.</p>';
  const lg = (W.log || []).filter(r => r.kind === edK).slice(-10).reverse();
  if (lg.length) h += '<details class="sxd"><summary>Changes (' + lg.length + ')</summary><p class="hint">' + lg.map(r => esc(when(r.at) + ': ' + r.by + ' ' + r.what + ' ' + (r.v === 'v0' ? 'the built-in words' : 'version ' + String(r.v).slice(1)))).join('<br>') + '</p></details>';
  $('#ed').innerHTML = h + '</div>';
  $('#edx').onclick = edClose;
  $$('[data-ln]').forEach(a => a.oninput = () => { const k = a.dataset.ln; edLines[k] = a.value; a.classList.toggle('chg', a.value !== K.now[k]); const d = document.querySelector('[data-defbox="' + k + '"]'); if (d) d.style.display = a.value === K.lines[k].def ? 'none' : '' });
  $$('[data-def]').forEach(b => b.onclick = () => { const k = b.dataset.def, a = $('#ln-' + k); a.value = K.lines[k].def; a.oninput(); edPreview() });
  $$('[data-smp]').forEach(b => b.onclick = () => { edSample = b.dataset.smp; $$('[data-smp]').forEach(x => x.classList.toggle('pri', x === b)); edPreview() });
  $('#edpv').onclick = edPreview; $('#edsave').onclick = edSave;
  $$('[data-rv]').forEach(b => b.onclick = () => edRestore(b.dataset.rv));
}
function edErrs(errs) { $$('[data-err]').forEach(d => { d.textContent = (errs && errs[d.dataset.err]) || '' }) }
async function edPreview() {
  const k = edK;
  try { const r = await api('sxpreview', {kind: k, lines: edLines, sample: edSample}); if (k !== edK) return;
    edErrs(r.errors); $('#edsubj').innerHTML = '<b>Subject:</b> ' + esc(r.subject); $('#edfr').srcdoc = r.html; $('#edtxt').textContent = r.text;
    $('#edmsg').textContent = r.errors && Object.keys(r.errors).length ? 'Lines in red need fixing; the preview uses the words in use for those.' : '';
  } catch (e) { if (e.message !== 'signin') $('#edmsg').textContent = e.message }
}
async function edSave() {
  const K = W.kinds[edK];
  if (!confirm('Save these words for the ' + K.name.toLowerCase() + '?\n\nJen\'s customers get them from the next one sent. The save is logged, and you can put the old words back any time.')) return;
  try { const r = await api('sxsave', {kind: edK, lines: edLines, note: $('#ednote').value}); await edReload('Saved. Version ' + r.active.slice(1) + ' is in use from the next email.') }
  catch (e) { if (e.message === 'signin') return; edErrs(e.errors); $('#edmsg').textContent = e.message }
}
async function edRestore(v) {
  const K = W.kinds[edK];
  if (!confirm('Put back ' + (v === 'v0' ? 'the built-in words' : 'version ' + v.slice(1)) + ' for the ' + K.name.toLowerCase() + '?\n\nJen\'s customers get those words from the next one sent. This is logged.')) return;
  try { await api('sxrestore', {kind: edK, v}); await edReload((v === 'v0' ? 'The built-in words are' : 'Version ' + v.slice(1) + ' is') + ' in use again from the next email.') }
  catch (e) { if (e.message !== 'signin') $('#edmsg').textContent = e.message }
}
async function edReload(msg) {
  const k = edK; W = await api('sxwords'); try { V = await api('state'); draw() } catch (e) {}
  edK = k; edLines = Object.assign({}, W.kinds[k].now); edDraw(); await edPreview(); $('#edmsg').textContent = msg;
}

/* ---------- the page's way in: with the automations tabs, auto/app.js's router calls show() and hide(); without them (Surge), this is
   the whole page */
window.SV = {show, hide, signedOut, load, get ok() { return !!V }};
setInterval(() => { if (on && !document.hidden && V) load() }, 5 * 60 * 1000);
if (!MERGED) {
  const out = $('#sxout'); if (out) out.onclick = async () => { try { await api('signout', {}) } catch (e) {} location.reload() };
  if (document.documentElement.dataset.ob === '1') show(); else signinForm();
  /* Theme: Auto follows the device; Light and Dark stick (this browser only) */
  (function () { const root = document.documentElement, bs = $$('.thm button'), cur = () => root.dataset.theme || 'auto';
    const paint = () => bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.t === cur() ? 'true' : 'false'));
    bs.forEach(b => b.addEventListener('click', () => { const t = b.dataset.t; if (t === 'auto') { delete root.dataset.theme; try { localStorage.removeItem('om-theme') } catch (e) {} } else { root.dataset.theme = t; try { localStorage.setItem('om-theme', t) } catch (e) {} } paint() })); paint() })();
}
})();
