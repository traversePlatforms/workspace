// Peak contracts at a glance (/peak-numbers-7a33b1/, 11 Dec 2026): who gets in, what it shows, and that it never writes.
// A throwaway copy of the site's layout (owner-signin/, peak-desk-data/, public_html/peak-numbers-7a33b1/) served by php -S, with stand-in
// sessions, accounts, proposals and agreements. No real code, cookie or data.
//   node matthew/peak-pickleball-sponsorship/tests/peak-numbers-test.mjs     (PN_PORT= to move the port; PN_KEEP=1 keeps the server for shots)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const PORT = +process.env.PN_PORT || 8874;
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'pnum-'));
const APP = 'peak-numbers-7a33b1';
let pass = 0, failN = 0;
const ok = (c, what) => { if (c) pass++; else { failN++; console.log('FAIL:', what); } };
const mk = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hex = n => crypto.randomBytes(n).toString('hex');
const now = Math.floor(Date.now() / 1000), day = 86400;

/* the site's layout */
fs.mkdirSync(path.join(R, 'owner-signin'), { recursive: true });
fs.copyFileSync(path.join(REPO, 'shared/owner-signin/owner.php'), path.join(R, 'owner-signin/owner.php'));
for (const f of ['index.php', 'extra.php']) mk(path.join(R, 'public_html', APP, f), fs.readFileSync(path.join(REPO, 'matthew/peak-pickleball-sponsorship/peak-numbers', f)));
for (const f of ['fonts/golos-text.woff2', 'fonts/inter.woff2', 'peak-logo.png', 'icon-192.png']) mk(path.join(R, 'public_html/peak-desk-28d38d', f), fs.readFileSync(path.join(REPO, 'matthew/peak-pickleball-sponsorship/app', f)));   /* the desk's look, for the shots */

/* the Peak desk's sign-ins: Matthew, Tyler, and people who must not get in */
const P = {}, ses = {}, acc = {};
const person = (k, name, role, at = now - 60, account = true) => { P[k] = hex(24); ses[sha(P[k])] = { name, role, at }; if (account) acc[sha('c' + k)] = { name, role, apps: [] }; };
person('matthew', 'Matthew Sharpe', 'admin');
person('tyler', 'Tyler', 'apps');
person('cammie', 'Cammie', 'apps');
person('brandon', 'Brandon Long', 'seller');
person('scott', 'Scott Wilson', 'seller');
person('claude', 'Claude Check', 'admin');
person('bria', 'Bria', 'seller');   /* 11 Dec: the page, never a PDF */
person('claire', 'Claire', 'seller');
person('oldtyler', 'Tyler', 'apps', now - 61 * day, false);   /* past the desk's 60 days for staff */
P.fakeTyler = hex(24); ses[sha(P.fakeTyler)] = { name: 'Tyler', role: 'admin', at: now };   /* a session whose role is not the account's */
const DESK = path.join(R, 'peak-desk-data');
mk(path.join(DESK, 'sessions.json'), JSON.stringify(ses));
mk(path.join(DESK, 'accounts.json'), JSON.stringify({ codes: acc }));
/* J.A.R.V.I.S.'s pass (Matthew's other anchor) */
const JV = hex(32); mk(path.join(R, 'assistant-private/data/owner-pass.json'), JSON.stringify({ [sha(JV)]: { at: now } }));

/* proposals and agreements, shaped as the desk keeps them */
const ver = (v, total, months, first, extra = {}) => ({ v, at: now - 9 * day, months, plan: 'monthly', start: '2026-12-01', totals: { total, first, period: first, n: months }, schedule: [{ amount: first }, { amount: first }], depOf: 'first', deposit: true, depositAmt: first / 2, ...extra });
const deals = {
  dLIVE: { did: 'dLIVE', company: 'Live Co', at: now - 9 * day, versions: [ver(1, 600000, 6, 100000)], pays: [{ amount: 100000, how: 'card', at: now - 7 * day }], pay: { paid: now - 7 * day, cust: 'cus_SECRETCARD' }, signed: undefined },
  dAUTO: { did: 'dAUTO', company: 'Auto Co', at: now - 9 * day, versions: [ver(1, 300000, 3, 100000)], pays: [{ amount: 100000, how: 'card', at: now - 7 * day }], pay: { paid: now - 7 * day }, ach: { on: true, last4: '9999', pulls: [] } },
  dCS: { did: 'dCS', company: 'Countersign Co', at: now - 8 * day, versions: [ver(1, 1200000, 12, 100000)], pays: [{ amount: 50000, how: 'qbo', at: now - 6 * day }] },
  dOUT: { did: 'dOUT', company: 'Out Co', at: now - 5 * day, versions: [ver(1, 300000, 6, 50000)] },
  dEXP: { did: 'dEXP', company: 'Expired Co', at: now - 50 * day, versions: [ver(1, 150000, 3, 50000)] },
  dHOLD: { did: 'dHOLD', company: 'Hold Co', at: now - 6 * day, versions: [ver(1, 480000, 12, 40000)] },   /* 16 Dec: its agreement on hold (voided link) */
  dDRAFT: { did: 'dDRAFT', company: 'Draft Co', at: now - 2 * day, versions: [ver(1, 240000, 12, 20000)] },
  dOFF: { did: 'dOFF', company: 'Removed Co', at: now - 3 * day, off: { by: 'Matthew Sharpe', at: now }, versions: [ver(1, 999900, 12, 1000)] },
  dTEST: { did: 'dTEST', company: 'matt test', at: now - 3 * day, versions: [ver(1, 888800, 12, 1000)] },
  /* 11 Dec, late: an agreement of its own with a monthly series (Zenith and Sky Vending through the desk): signed both sides, the $2,400 in by
     ACH (on pays AND as a pull: counted once), the start date set, the monthly authorization not given yet */
  dZEN: { did: 'dZEN', company: 'Zenith Fixture Vending', at: now - 5 * day, versions: [{ v: 1, at: now - 5 * day, months: 12, plan: 'full', start: '', totals: { total: 240000, first: 240000, period: 0, n: 1 }, schedule: [{ amount: 240000 }], deposit: false }],
    custom: { kind: 'vendor', title: 'Machine Placement Agreement', party: 'Vendor', fee: 'Launch Period fee', feeRef: 'Section 5', text: 'THE AGREEMENT', monthly: { amount: 100000, n: 9, day: 7, from: 4, fee: 'Monthly Placement Fee', feeRef: 'Section 6' } },
    signed: { v: 1, name: 'Akira Fix', at: now - 4 * day }, pays: [{ amount: 240000, how: 'ach', inv: 'INV9', at: now - 2 * day }], pay: { inv: 'INV9', paid: now - 2 * day },
    ach: { on: true, series: false, last4: '4321', plan: [{ k: 0, due: '2026-12-01', amount: 240000 }], pulls: { 0: { state: 'paid', amount: 240000, inv: 'INV9', paidAt: now - 2 * day } } },
    opStart: { day: '2027-01-15', by: 'Tyler', at: now - day, dates: ['2027-05-07', '2027-06-07', '2027-07-07', '2027-08-07', '2027-09-07', '2027-10-07', '2027-11-07', '2027-12-07', '2028-01-07'] } },
};
const ct = (cid, did, company, state, at, extra = {}) => ({ cid, did, v: 1, company, state, at, exp: at + 30 * day, to: 'secret-signer@example.com', fields: { signer_name: 'Pat Signer', signer_title: 'Owner', email: 'secret-signer@example.com' }, views: [], ...extra });
const cts = {
  c1: ct('c00000000a1', 'dLIVE', 'Live Co', 'signed', now - 8 * day, { signed: { typed: 'Lee Live', at: now - 8 * day, fields: { legal_name: 'Live Co LLC', signer_title: 'CEO' } }, counter: { name: 'Tyler Somogye', at: now - 7 * day }, csWho: { name: 'Tyler Somogye', email: 'secret-tyler@example.com' }, token: 'TOKEN-SHOULD-NOT-SHOW', pdf: 'contract-c1.pdf' }),
  c1a: ct('c00000000b2', 'dAUTO', 'Auto Co', 'signed', now - 8 * day, { signed: { typed: 'Ana Auto', at: now - 8 * day, fields: { legal_name: 'Auto Co', signer_title: 'Owner' } }, counter: { name: 'Tyler Somogye', at: now - 2 * day }, pdf: 'contract-c00000000b2.pdf' }),
  /* 12 Dec: final with a PDF on file but removed (deal off) or a test: never in Completed contracts */
  cOFF: ct('c00000000c3', 'dOFF', 'Removed Co', 'signed', now - 3 * day, { signed: { typed: 'Rae Removed', at: now - 3 * day, fields: { legal_name: 'Removed Co', signer_title: 'Owner' } }, counter: { name: 'Tyler Somogye', at: now - day }, pdf: 'contract-c00000000c3.pdf' }),
  cTS: ct('c00000000d4', 'dTEST', 'matt test', 'signed', now - 2 * day, { signed: { typed: 'Matt Test', at: now - 2 * day, fields: { legal_name: 'matt test', signer_title: 'Owner' } }, counter: { name: 'Tyler Somogye', at: now - 2 * day }, pdf: 'contract-c00000000d4.pdf' }),
  c2: ct('c2', 'dCS', 'Countersign Co', 'countersign', now - 6 * day, { signed: { typed: 'Cass Sign', at: now - 4 * day, fields: { legal_name: 'Countersign Co', signer_title: 'Owner' } }, csWho: { name: 'Tyler Somogye', email: 'tylersomogye@peakpickleball.us' } }),
  c3old: ct('c3old', 'dOUT', 'Out Co', 'void', now - 5 * day, { void: { why: 'sent again' } }),
  c3: ct('c3', 'dOUT', 'Out Co', 'sent', now - 3 * day, { views: [{ at: now - 2 * day }, { at: now - day, ours: 'Matthew Sharpe' }] }),
  c6: ct('c6', 'dHOLD', 'Hold Co', 'void', now - 4 * day, { void: { why: 'put on hold' }, hold: { by: 'Matthew Sharpe', at: now - day, why: 'paused by the owners' } }),
  c4: ct('c4', 'dEXP', 'Expired Co', 'sent', now - 45 * day),
  c5: ct('c5', 'dTEST', 'matt test', 'sent', now - day),
  cZ: ct('c00000000z1', 'dZEN', 'Zenith Fixture Vending', 'signed', now - 4 * day, { signed: { typed: 'Akira Fix', at: now - 4 * day, fields: { legal_name: 'Zenith Fixture Vending LLC', signer_title: 'Owner' } }, counter: { name: 'Tyler Somogye', at: now - 3 * day } }),
};
mk(path.join(DESK, 'deals/deals.json'), JSON.stringify({ deals }));
mk(path.join(DESK, 'deals/contracts.json'), JSON.stringify({ tpl: [], set: {}, c: cts }));
mk(path.join(DESK, 'deals/contract-c1.pdf'), '%PDF-1.4 stand-in');   /* Live Co's signed PDF on file (11 Dec: View PDF) */
for (const f of ['c00000000b2', 'c00000000c3', 'c00000000d4']) mk(path.join(DESK, 'deals/contract-' + f + '.pdf'), '%PDF-1.4 stand-in');   /* 12 Dec: Completed contracts */
const md5dir = d => fs.readdirSync(d, { recursive: true }).filter(f => fs.statSync(path.join(d, f)).isFile()).sort().map(f => f + ':' + crypto.createHash('md5').update(fs.readFileSync(path.join(d, f))).digest('hex')).join('\n');
const before = md5dir(DESK) + md5dir(path.join(R, 'assistant-private'));

const srv = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', path.join(R, 'public_html')], { stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));
const URL0 = `http://127.0.0.1:${PORT}/${APP}/`;
const get = async (cookie, opt = {}) => { const r = await fetch(opt.url || URL0, { method: opt.method || 'GET', headers: cookie ? { Cookie: cookie } : {}, redirect: 'manual', body: opt.body }); return { s: r.status, b: await r.text(), h: r.headers }; };
for (let i = 0; i < 50; i++) { try { await fetch(URL0); break; } catch { await wait(100); } }

try {
  /* who gets in */
  const M = await get('peakdesk=' + P.matthew);
  ok(M.s === 200 && M.b.includes('Every contract and where it stands'), 'Matthew (Peak app sign-in): in');
  const MJ = await get('jvown=' + JV);
  ok(MJ.s === 200 && MJ.b.includes('Countersign Co'), 'Matthew (J.A.R.V.I.S. sign-in): in');
  const T = await get('peakdesk=' + P.tyler);
  ok(T.s === 200 && T.b.includes('Countersign Co') && T.b.includes('Hi Tyler'), 'Tyler (his own Peak app sign-in): in');
  const noData = r => !/Countersign Co|Live Co|Out Co|Zenith/.test(r.b);
  for (const k of ['cammie', 'claude', 'claire']) { const r = await get('peakdesk=' + P[k]); ok(r.s === 403 && noData(r) && r.b.includes('Sign in to the Peak app first'), `${k}: 403, no data`); }
  /* 11 Dec (Matthew: "Give brandon Contracts at a glance. Give bria contracts at a glance. Give scott contracts at a glance"): they get in */
  const BR = await get('peakdesk=' + P.brandon), SC = await get('peakdesk=' + P.scott), BRIA = await get('peakdesk=' + P.bria);
  ok(BR.s === 200 && BR.b.includes('Hi Brandon') && BR.b.includes('Countersign Co'), 'Brandon Long (his own Peak app sign-in): in');
  ok(SC.s === 200 && SC.b.includes('Hi Scott') && SC.b.includes('Countersign Co'), 'Scott Wilson (his own Peak app sign-in): in');
  ok(BRIA.s === 200 && BRIA.b.includes('Hi Bria') && BRIA.b.includes('Countersign Co') && BRIA.b.includes('Live Co'), 'Bria (her own Peak app sign-in): in, every contract and where it stands');
  /* the PDFs: Matthew, Tyler, Brandon and Scott; never Bria (no link, no sign button, no To sign) */
  const pdfL = (r) => /data-act="pdf" href="\/peak-desk-28d38d\/api\/desk\.php\?action=ccpdf&amp;cid=c00000000a1"/.test(r.b);
  ok(pdfL(M) && pdfL(T) && pdfL(BR) && pdfL(SC), 'View PDF on the signed one (Live Co) for Matthew, Tyler, Brandon and Scott, a link to the desk’s ccpdf by contract id');
  ok(!/ccpdf|View PDF|data-act="pdf"/.test(BRIA.b) && !/data-act="sign" data-cid/.test(BRIA.b) && !/<h2[^>]*>To sign/.test(BRIA.b), 'Bria: no PDF link, no sign button, no To sign');
  { const rest = M.b.replace(/<details class="card folder"[\s\S]*?<\/details>/, '').replace(/<details class="card ct[^>]*>(?:(?!<\/details>)[\s\S])*?(?:Live Co|Auto Co)[\s\S]*?<\/details>/g, '');
    ok(/data-act="pdf"[^>]*cid=c00000000b2/.test(M.b.replace(/&amp;/g, '&')) && !/action=ccpdf[^"]*cid=c[0-9a-f]{10}"[^>]*>View PDF/.test(rest), 'View PDF only on a signed agreement with a PDF on file'); }
  { /* 12 Dec 2026 (Matthew: "lets have a folder section in contract that have complete contracts ... that have the company name and when you
       click it it opens the pdf up"): one folder, closed to start; only the final ones with their PDF, newest first; never Bria */
    const fold = (r) => (/<details class="card folder" id="completed">[\s\S]*?<\/details>/.exec(r.b) || [''])[0];
    const F = fold(M), rowsF = F.match(/<li><a data-act="cpdf"[^>]*>[\s\S]*?<\/a><\/li>/g) || [];
    const d = t => new Date(t * 1000).toLocaleDateString('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric', year: 'numeric' });
    ok(F !== '' && !/<details class="card folder"[^>]*\sopen/.test(M.b) && /Completed contracts <span class="n">2<\/span>/.test(F), 'Completed contracts: one folder, closed to start, 2 in it');
    ok(rowsF.length === 2 && rowsF[0].includes('<span>Auto Co</span>') && rowsF[1].includes('<span>Live Co</span>') && rowsF[0].includes('Signed ' + d(now - 2 * day)) && rowsF[1].includes('Signed ' + d(now - 7 * day)), 'the company and the day it became final, newest first (Auto Co, then Live Co)');
    ok(rowsF[0].includes('href="/peak-desk-28d38d/api/desk.php?action=ccpdf&amp;cid=c00000000b2" target="_blank" rel="noopener"') && rowsF[1].includes('cid=c00000000a1"'), 'a row opens that contract’s signed PDF (the desk’s ccpdf, by contract id) in a new tab');
    ok(!/Countersign Co|Out Co|Expired Co|Draft Co|Removed Co|matt test|Zenith/.test(F), 'never one waiting on Peak, out to sign, ran out, a draft, removed, a test, or final without a PDF on file');
    ok([T, BR, SC].every((r) => fold(r) === F) && fold(BRIA) === '' && !/id="completed"|data-act="cpdf"/.test(BRIA.b), 'the same folder for Tyler, Brandon and Scott; none at all for Bria'); }
  /* To sign: Tyler's own (the countersigner by email), Matthew sees all with whose; the button only for the countersigner while the switch is On */
  const h2At = (t, name) => { const m = new RegExp('<h2( id="[a-z]+")?>' + name).exec(t); return m ? m.index : -1; };
  const sec0 = (r, name) => { const i = h2At(r.b, name); const j = r.b.indexOf('<h2', i + 4); return i < 0 ? '' : r.b.slice(i, j < 0 ? undefined : j); };
  ok(sec0(T, 'To sign').includes('Countersign Co') && sec0(T, 'To sign').includes('Waiting on your signature') && !/data-act="sign" data-cid/.test(T.b) && sec0(T, 'To sign').includes('countersign email'), 'Tyler’s To sign: Countersign Co waits on him; switch Off: no Open & sign, sign from the email');
  ok(sec0(M, 'To sign').includes('Countersign Co') && sec0(M, 'To sign').includes('Waiting on Tyler Somogye’s signature') && !/data-act="sign" data-cid/.test(M.b), 'Matthew’s To sign: every one waiting, with whose signature; no button on one that is not his');
  ok(sec0(BR, 'To sign').includes('Nothing waiting on your signature') && sec0(SC, 'To sign').includes('Nothing waiting on your signature'), 'Brandon and Scott: nothing of Tyler’s to sign');
  for (const k of ['oldtyler', 'fakeTyler']) { const r = await get('peakdesk=' + P[k]); ok((r.s === 401 || r.s === 403) && noData(r), `${k} (stale or forged role): refused, no data`); }
  const N = await get('');
  ok(N.s === 401 && noData(N) && N.b.includes('Sign in to the Peak app first') && N.b.includes('/peak-desk-28d38d/home/'), 'nobody signed in: 401, the sign-in page with a link, no data');
  const B = await get('peakdesk=' + 'f'.repeat(48) + '; jvown=' + '0'.repeat(64));
  ok(B.s === 401 && noData(B), 'made-up cookies: 401, no data');
  const OUT = await get('peakdesk=' + P.matthew + '; own_out_' + APP + '=1');
  ok(OUT.s !== 200 || !OUT.b.includes('Hi Matthew'), 'a signed-out mark for this page stops Matthew’s one sign-in');

  /* no write paths */
  for (const m of ['POST', 'PUT', 'DELETE', 'PATCH']) { const r = await get('peakdesk=' + P.matthew, { method: m, body: m === 'DELETE' ? undefined : '{}' }); ok(r.s === 405 && noData(r), `${m} as Matthew: 405, nothing done`); }
  const X = await get('peakdesk=' + P.matthew, { url: `http://127.0.0.1:${PORT}/${APP}/extra.php` });
  ok(X.s === 404 && X.b.trim() === '', 'extra.php opened on its own: 404, empty');
  const src = fs.readFileSync(path.join(REPO, 'matthew/peak-pickleball-sponsorship/peak-numbers/index.php'), 'utf8');
  ok(!/file_put_contents|fwrite|fopen|unlink|rename\(|setcookie|mail\(|curl_|<form|method="post"/i.test(src) && src.split('fetch(').length === 4 && src.includes("fetch('<?= PN_DESK ?>api/desk.php?action=ccopen'") && src.includes("fetch('<?= PN_DESK ?>api/desk.php?action=ccstart'") && /href="<\?= PN_DESK \?>api\/desk\.php\?action=howto&k=admin"[\s\S]*fetch\(u,\{credentials:"same-origin"\}\)/.test(src), 'the page has no write, cookie, mail or form code; its three fetches are the desk’s ccopen (Open & sign), ccstart (the start date, 11 Dec late) and the How to use guide check (a GET, 12 Dec)');
  ok(md5dir(DESK) + md5dir(path.join(R, 'assistant-private')) === before, 'every desk file unchanged after all the visits');

  /* what it shows */
  const b = M.b;
  const leak = b.replace(/@(font-face|media)/g, '').match(/.{0,40}(@|TOKEN-SHOULD-NOT-SHOW|cus_|contract-c1\.pdf|secret).{0,40}/); if (leak) console.log('leak:', leak[0]);
  ok(!/@|TOKEN-SHOULD-NOT-SHOW|cus_|contract-c1\.pdf|secret/.test(b.replace(/@(font-face|media)/g, '')), 'no emails, tokens, card ids or file names on the page');
  ok(!b.includes('Removed Co') && !b.includes('matt test'), 'removed and test proposals left out');
  const sec = name => sec0(M, name);
  /* 12 Dec: grouped by stage: Needs Peak, Signed by both sides (still finishing), Out for signature, Live (nothing waiting) */
  const needs = sec('Needs Peak'), signedG = sec('Signed by both sides'), them = sec('Out for signature'), live = sec('Live');
  ok(needs.includes('Countersign Co') && needs.includes('Tyler Somogye signs for Peak'), 'they signed: in Needs Peak, waiting on Tyler’s signature');
  ok(needs.includes('Expired Co') && needs.includes('Signing link ran out'), 'a run-out link: in Needs Peak');
  ok(needs.includes('Draft Co') && needs.includes('Proposal drafted, not sent'), 'a drafted proposal: in Needs Peak');
  ok(!b.includes('Waiting on Brandon') && !b.includes('kept by hand'), 'the hand-kept Zenith v7 entry is gone (the desk tracks it now)');
  { const zc = b.slice(b.lastIndexOf('<details', b.indexOf('Zenith Fixture Vending')), b.indexOf('</details>', b.indexOf('Zenith Fixture Vending')));
    ok(!needs.includes('Zenith Fixture') && signedG.includes('Zenith Fixture') && !them.includes('Zenith Fixture') && zc.includes('Machine Placement Agreement, 12 months from the Operational Start Date') && zc.includes('$11,400 ($2,400 up front, then $1,000 a month for months 4 to 12)') && !/Sponsorship|Paid in full/.test(zc), 'an agreement of its own: its title and its money ($2,400, then $1,000 a month for months 4 to 12), not "Sponsorship" or "Paid in full"');
    ok(zc.includes('<b>Waiting on</b>Zenith Fixture Vending (monthly authorization)') && zc.includes('Live, monthly ACH not authorized yet') && zc.includes('to authorize the monthly $1,000 payments') && zc.includes('Operational Start Date:</b> Jan 15, 2027 (set by Tyler)') && zc.includes('May 7, 2027, Jun 7, 2027') && zc.includes('Jan 7, 2028'), 'the start date and its nine dates; waiting on the vendor’s monthly authorization');
    const setB = (r) => /data-act="opstart" data-did="dZEN"/.test(r.b);
    ok(setB(M) && setB(T) && setB(BR) && !setB(SC) && !setB(BRIA), 'Set/Change the start date: Matthew, Tyler and Brandon; not Scott or Bria'); }
  ok(them.includes('Out Co') && them.includes('Out for signature') && them.includes('Pat Signer') && them.includes('Deposit ($250) not in yet'), 'sent: waiting on the sponsor, deposit not in');
  ok(/last opened/.test(them) && !them.includes('not opened yet'), 'opened by the sponsor (our own visits not counted)');
  ok(signedG.includes('Live Co LLC') && live.includes('Auto Co') && !live.includes('Live Co LLC') && !needs.includes('Live Co'), 'signed both sides and paid, bank not connected: with the signed ones; paid and on autopay: Live');
  { const card = n => { const at = b.indexOf(n, b.indexOf('id="foldall"')); return b.slice(b.lastIndexOf('<details', at), b.indexOf('</details>', at)); };
    ok(card('Live Co LLC').includes('Waiting on ACH autopay') && card('Live Co LLC').includes('connects their bank'), 'signed and paying monthly, bank not connected: Waiting on ACH autopay');
    ok(card('Auto Co').includes('Monthly payments run on autopay') && !card('Auto Co').includes('Waiting on ACH autopay'), 'autopay connected: no autopay flag');
    ok(!card('Countersign Co').includes('Waiting on ACH autopay'), 'not countersigned yet: no autopay flag'); }
  ok(needs.indexOf('Countersign Co') < needs.indexOf('Expired Co') && needs.indexOf('Expired Co') < needs.indexOf('Draft Co'), 'Needs Peak: the furthest along first (they signed, then a sent link that ran out, then a draft)');
  { /* 12 Dec (Matthew: "make all the contracts collapsible ... show the lines ... drafted, sent, signed etc ... include deposit taken"): every
       contract folded, its summary the company, stage and the stage line with dates; Deposit taken only where a payment is recorded */
    const cards = b.match(/<details class="card ct[^"]*" id="ct-[^"]+">[\s\S]*?<\/details>/g) || [];
    ok(cards.length === 8 && !/<details class="card ct[^>]*\sopen/.test(b) && !/<article class="card(?! sign)/.test(b), 'every contract is a folded card (8), none open to start; the To sign cards stay as they are');
    const sum = n => { const c = cards.find(x => x.includes(n)) || ''; return (/<summary>([\s\S]*?)<\/summary>/.exec(c) || [])[1] || ''; };
    const d = t => new Date(t * 1000).toLocaleDateString('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric' });
    ok(sum('Countersign Co').includes('data-step="Signed">Signed <time>' + d(now - 4 * day) + '</time>') && /class="todo" data-step="Countersigned">Countersigned<\/li>/.test(sum('Countersign Co')) && sum('Countersign Co').includes('Deposit taken <time>' + d(now - 6 * day)), 'folded: the stage line with dates (signed), what is still to come faded, Deposit taken where a payment is in');
    ok(!sum('Out Co').includes('Deposit taken') && sum('Out Co').includes('data-step="Sent">Sent <time>' + d(now - 3 * day)) && sum('Draft Co').includes('class="todo" data-step="Sent"'), 'no payment: no Deposit taken; sent and drafted lines');
    ok(sum('Live Co').includes('data-step="Countersigned">Countersigned <time>' + d(now - 7 * day)) && sum('Live Co').includes('They') === false, 'countersigned date on a signed one');
    ok(/<h2 id="needs">[\s\S]*<h2 id="signed">[\s\S]*<h2 id="out">[\s\S]*<h2 id="live">/.test(b) && b.includes('id="foldall"'), 'the groups in order (Needs Peak, Signed by both sides, Out for signature, Live) and Open all'); }
  ok(b.includes('$20,400</b><span>Signed value') && b.includes('$4,900</b><span>Money in') && /<b>5<\/b><span>Open contracts, \$16,500 out to sign/.test(b), 'totals: signed value, money in (an ACH pull counted once), open, out to sign');
  ok(/class="tot hot"><b>3<\/b><span>Waiting on Peak/.test(b), 'waiting on Peak: 3');
  { /* 16 Dec 2026 (Matthew: "Mark toms contract on hold anywhere the contract is"): On hold, a group of its own after Live, counted in no total */
    const hs = (/<h2 id="hold">[\s\S]*$/.exec(b) || [''])[0], hc = (/<details class="card ct hold" id="ct-dHOLD">[\s\S]*?<\/details>/.exec(b) || [''])[0];
    ok(/<h2 id="live">[\s\S]*<h2 id="hold">On hold <span class="n">1<\/span>/.test(b) && hs.includes('id="ct-dHOLD"') && !/<h2 id="hold">/.test(b.split('<h2 id="live">')[0]), 'On hold: its own group after Live, Hold Co in it and nowhere else');
    ok(hc.includes('<span class="stage hold">On hold</span>') && hc.includes('paused by the owners') && hc.includes('Nobody (on hold)') && /stage line|class="sline"/.test(hc) && b.includes('.stage.hold{'), 'the On hold bubble, the reason, waiting on nobody');
    ok(!/Proposal drafted, not sent[\s\S]{0,40}Hold Co|Hold Co[\s\S]{0,400}Proposal drafted/.test(b.split('<h2 id="hold">')[0]), 'not shown as a drafted proposal needing Peak'); }
  /* switch On (contracts-team.json): Tyler gets Open & sign on his; Matthew still none on Tyler's; Bria still nothing */
  mk(path.join(DESK, 'contracts-team.json'), JSON.stringify({ on: true, by: 'Matthew Sharpe', at: now }));
  { const T2 = await get('peakdesk=' + P.tyler), M2 = await get('peakdesk=' + P.matthew), B2 = await get('peakdesk=' + P.bria);
    ok(/data-act="sign" data-cid="c2"/.test(T2.b) && !/data-act="sign" data-cid/.test(M2.b) && !/data-act="sign" data-cid|ccpdf/.test(B2.b), 'switch On: Open & sign for Tyler on his own; none for Matthew on Tyler’s; Bria still no button and no PDF'); }
  { /* 11 Dec (Matthew: "make sure each tab in the homepage has a button to bring them back to the home page ... in the same spot"): the shared Home button first in the header, for everyone and on the sign-in page */
    const hb = (r) => { const h = /<header class="top">([\s\S]*?)<\/header>/.exec(r.b); return !!h && /^<a class="pk-home" href="\/peak-desk-28d38d\/home\/" aria-label="Back to the Peak home screen"><svg[^>]*>[\s\S]*?<\/svg><span>Home<\/span><\/a>/.test(h[1]) && r.b.includes('a.pk-home[href]{'); };
    ok([M, T, BR, SC, BRIA, N].every(hb), 'the Home button (house, Home, to /peak-desk-28d38d/home/) first in the header for Matthew, Tyler, Brandon, Scott, Bria and on the sign-in page');
    ok(M.b.includes('>Open the desk</a></header>') && !/>Peak app<\/a>/.test(T.b + BR.b + SC.b + BRIA.b), 'Matthew keeps Open the desk on the right; the others’ second way home (Peak app) is gone'); }
  ok(M.h.get('cache-control')?.includes('no-store') && /noindex/.test(M.h.get('x-robots-tag') || ''), 'not cached, not indexed');
  { /* 13 Dec 2026 (Matthew: "build in an options so that I can click on apps in their homepage so i can see what they see inside the apps"):
       See someone's home opens this page as ?as=<name>, on Matthew's own sign-in only; their page, every button off, the bar on top */
    const as = (ck, n) => get(ck, { url: URL0 + '?as=' + encodeURIComponent(n) });
    const VT = await as('peakdesk=' + P.matthew, 'Tyler'), VB = await as('peakdesk=' + P.matthew, 'bria'), VC = await as('peakdesk=' + P.matthew, 'Cammie');
    const bar = (r, n) => r.b.includes('Viewing ' + n + '’s Contracts — look only') && r.b.includes('id="vaexit"') && r.b.includes('href="/peak-desk-28d38d/home/">Back to ' + n.split(' ')[0] + '’s home</a>');
    ok(VT.s === 200 && VT.b.includes('Hi Tyler') && bar(VT, 'Tyler') && sec0(VT, 'To sign').includes('Waiting on your signature'), 'Matthew as Tyler: Tyler’s page (his To sign), the look-only bar with Back to Tyler’s home and Exit');
    ok(/data-act="sign" disabled title="Look only[^"]*" data-cid="c2"/.test(VT.b) && /data-act="opstart" disabled title="Look only[^"]*" data-did="dZEN"/.test(VT.b), 'Matthew as Tyler: Open & sign and the start date are there, as Tyler sees them, but off');
    ok((VT.b.match(/\{"X-View-As":"Tyler"\}/g) || []).length === 2, 'Matthew as Tyler: both scripts send X-View-As, so the desk refuses them too');
    ok(VB.s === 200 && VB.b.includes('Hi Bria') && bar(VB, 'Bria') && !/ccpdf|data-act="pdf"|data-act="sign" (disabled|data-cid)|id="completed"/.test(VB.b), 'Matthew as Bria (any case): Bria’s page, no PDFs, no sign, no folder');
    ok(VC.s === 404 && VC.b.includes('does not have Contracts') && noData(VC), 'Matthew as Cammie (no Contracts on her home): 404, no data');
    const TA = await as('peakdesk=' + P.tyler, 'Brandon Long'), BA = await as('peakdesk=' + P.bria, 'Tyler'), NA = await as('', 'Tyler');
    ok(TA.s === 200 && TA.b.includes('Hi Tyler') && !TA.b.includes('id="vabar"') && !/disabled title="Look only/.test(TA.b), 'Tyler with ?as=Brandon Long: still Tyler, no bar');
    ok(BA.s === 200 && BA.b.includes('Hi Bria') && !BA.b.includes('id="vabar"') && !/ccpdf/.test(BA.b), 'Bria with ?as=Tyler: still Bria, never the PDFs');
    ok(NA.s === 401 && noData(NA), 'nobody signed in with ?as=Tyler: 401, no data');
    const BACK = await get('peakdesk=' + P.matthew);
    ok(BACK.b.includes('Hi Matthew') && !BACK.b.includes('id="vabar"') && BACK.b.includes('Waiting on Tyler Somogye’s signature'), 'without ?as Matthew is himself again'); }
  if (process.env.PN_KEEP) {   /* for the screenshots: the page as Tyler and the sign-in page, saved as plain files on the test server */
    mk(path.join(R, 'public_html/shot-tyler.html'), T.b); mk(path.join(R, 'public_html/shot-signin.html'), N.b);
    console.log('PN_KEEP: serving', `http://127.0.0.1:${PORT}/shot-tyler.html`, 'and', `http://127.0.0.1:${PORT}/shot-signin.html`); await new Promise(() => {});
  }
} finally {
  if (!process.env.PN_KEEP) { srv.kill(); fs.rmSync(R, { recursive: true, force: true }); }
}
console.log(`peak-numbers: ${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
