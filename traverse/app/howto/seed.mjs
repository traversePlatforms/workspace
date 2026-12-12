// Made-up people for the how-to pictures (12 Dec 2026), from traverse/ops/practice-seed.mjs: obviously made-up names, 555-01xx phones,
// @example.com emails, invented streets. Everything goes through the local copy's own API (serve.sh), so the rows have the shape the app writes.
//   import { seed } from './seed.mjs'; await seed(base, apiPath, codes, crewName)
const P = [
  ['Pat Practice', '(719) 555-0101', '1201 Example Ave', 'Monument', 'Lawn & turf care', 'phone'],
  ['Sam Sample', '(719) 555-0102', '88 Sample St', 'Monument', 'Lawn & turf care', 'meta'],
  ['Dana Demo', '(719) 555-0103', '4410 Demo Dr', 'Palmer Lake', 'Lawn & turf care', 'nextdoor'],
  ['Terry Testcase', '(719) 555-0104', '19 Testcase Ct', 'Monument', 'Lawn & turf care', 'referral'],
  ['Morgan Mockup', '(719) 555-0105', '702 Mockup Ln', 'Monument', 'Lawn & turf care', 'phone'],
  ['Riley Rehearsal', '(719) 555-0106', '3300 Rehearsal Rd', 'Palmer Lake', 'Lawn & turf care', 'meta'],
  ['Casey Pretend', '(719) 555-0107', '55 Pretend Pl', 'Monument', 'Fire mitigation', 'phone'],
  ['Jordan Dummy', '(719) 555-0108', '910 Dummy Way', 'Palmer Lake', 'Lawn & turf care', 'meta'],
  ['Alex Example', '(719) 555-0109', '1450 Example Ave', 'Monument', 'Landscaping', 'nextdoor'],
  ['Quinn Placeholder', '(719) 555-0110', '27 Placeholder Pkwy', 'Monument', 'More than one service', 'referral'],
  ['Taylor Trial', '(719) 555-0111', '600 Trial Trl', 'Monument', 'Lawn & turf care', 'phone'],
  ['Jamie Makebelieve', '(719) 555-0112', '8 Makebelieve Blvd', 'Palmer Lake', 'Question', 'meta'],
  ['Robin Roleplay', '(719) 555-0113', '1777 Roleplay Cir', 'Monument', 'Lawn & turf care', 'phone'],
  ['Chris Testerson', '(719) 555-0114', '245 Testerson St', 'Palmer Lake', 'Lawn & turf care', 'nextdoor']
];
const email = (n) => n.toLowerCase().replace(/[^a-z ]/g, '').trim().split(' ').join('.') + '@example.com';
const denver = (d) => new Date(d.toLocaleString('en-US', { timeZone: 'America/Denver' }));
const day = (ahead) => { const d = denver(new Date()); d.setDate(d.getDate() + ahead); while (d.getDay() === 0) d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

export function client(base, apiPath) {
  let cookie = '';
  const api = async (action, body, params) => {
    let url = base + apiPath + '?action=' + action; for (const [k, v] of Object.entries(params || {})) url += '&' + k + '=' + encodeURIComponent(v);
    const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: Object.assign({}, body ? { 'Content-Type': 'application/json' } : {}, cookie ? { Cookie: cookie } : {}), body: body ? JSON.stringify(body) : undefined });
    for (const c of r.headers.getSetCookie()) { const m = /^([^=;]+=[^;]*)/.exec(c); if (m) cookie = m[1]; }
    let j; try { j = await r.json(); } catch { j = { ok: false, error: 'not JSON (' + r.status + ')' }; } j._status = r.status; return j;
  };
  return { api, signin: async (code) => { const s = await api('signin', { code, dev: 'p' }); if (!s.ok) throw new Error('sign in: ' + s.error); if (s.terms && s.terms.due) await api('termsaccept', { terms: s.terms.terms, agreement: s.terms.agreement || '' }); const me = await api('me'); if (me.terms && (me.terms.dueTerms || me.terms.due)) await api('termsaccept', { terms: me.terms.terms, agreement: me.terms.agreement || '' }); return me; } };
}

export async function seed(base, apiPath, adminCode, crew, { jobs = true } = {}) {
  const { api, signin } = client(base, apiPath);
  await signin(adminCode);
  const must = (j, w) => { if (!j || !j.ok) console.log('  seed: ' + w + ': ' + (j && (j.error || j.why))); return j || {}; };
  const ids = {};
  for (const p of P) ids[p[0]] = must(await api('leadadd', { src: p[5], name: p[0], phone: p[1], email: email(p[0]), town: p[2] + ', ' + p[3], need: p[4], msg: 'Made-up customer for the how-to.' }), 'lead ' + p[0]).id;
  const st = async (n, s) => must(await api('leadstatus', { id: ids[n], status: s }), 'status ' + n);
  const quote = async (n, price, sq) => must(await api('leadquote', { id: ids[n], price, pkg: 'full', sq, seedLb: Math.round(sq / 1000 * 3), fertLb: Math.round(sq / 1000 * 4), note: 'Made-up quote' }), 'quote ' + n);
  const job = async (n, ahead, slot, price, pay) => must(await api('jobsave', { lead: ids[n], crew, date: day(ahead), slot, price, pkg: 'full', scope: 'all', pay, note: 'Made-up job for the how-to' }), 'job ' + n).id;
  if (jobs) {
    await quote('Pat Practice', 349, 4200); await job('Pat Practice', 0, 's2', 349, { s: 'unpaid' });
    await quote('Sam Sample', 399, 5600); await job('Sam Sample', 0, 's3', 399, { s: 'deposit', amt: 150, how: 'zelle' });
    await quote('Dana Demo', 299, 2600); await job('Dana Demo', 1, 's1', 299, { s: 'unpaid' });
    await quote('Terry Testcase', 349, 4000); await job('Terry Testcase', 3, 's2', 349, { s: 'unpaid' });
    await quote('Morgan Mockup', 449, 6900); await job('Morgan Mockup', 8, 's3', 449, { s: 'deposit', amt: 200, how: 'venmo' });
  }
  await quote('Riley Rehearsal', 379, 5000);
  await st('Casey Pretend', 'walk'); await st('Alex Example', 'contacted'); await st('Quinn Placeholder', 'hold'); await st('Taylor Trial', 'lost'); await st('Jamie Makebelieve', 'unreached');
  must(await api('leadtry', { id: ids['Chris Testerson'], steps: ['vm'], note: 'Left a voicemail about aeration (made up).' }), 'voicemail');
  must(await api('customersave', { name: 'Avery Imaginary', phone: '(719) 555-0116', email: 'avery.imaginary@example.com', address: '12 Imaginary Ave', town: 'Monument', service: 'aeration', plan: 'yearly', price: 299, status: 'active', notes: 'Made-up customer for the how-to.' }), 'customer');
  /* the field account gets the Quick quote, as Sixfold's sellers have them */
  const ac = await api('accounts'); const crewRow = ((ac && ac.accounts) || []).find((a) => a.name === crew);
  if (crewRow) for (const flag of ['fq']) await api('acctflag', { id: crewRow.id, flag, on: true });
  return ids;
}
