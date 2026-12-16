// Builds what goes up to public_html for Outbox, from the two sources (2026-11-17):
//   <out>/outbox-092b0f/        assistant/outbox/public/* (peak-site.php becomes peak/site.php)
//   <out>/outbox-092b0f/peak/   matthew/peak-pickleball-sponsorship/mail/public/* (the Peak sender) + site.php
//   <out>/outbox-092b0f/auto/   assistant/outbox/auto/public/** (Outbox automations, 29 Nov 2026), every file and folder
//   <out>/emails-946ea2/ (Sixfold), emails-e0c051/ (Traverse), emails-edef7a/ (Surge): the same Outbox code, one folder per company (9 Dec 2026)
//   <out>/peak-mail-31dc56/     assistant/outbox/old-address/* (the forward and the pointers Microsoft and the cron still use)
//   node assistant/outbox/tools/assemble.mjs <out folder>
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OB = path.resolve(HERE, '..');
const PEAK = path.resolve(OB, '..', '..', 'matthew', 'peak-pickleball-sponsorship', 'mail', 'public');
const out = process.argv[2];
if (!out) { console.error('usage: node assemble.mjs <out folder>'); process.exit(2); }
/* 2026-12-09: one Emails app per company. The same Outbox code goes into each company's folder (public/lib.php OB_INSTANCES says which
   company a folder is); the Peak sender only into Peak's (outbox-092b0f, the original address), Outbox automations into every company that
   has them (not Surge). */
const APPS = { 'outbox-092b0f': { peak: true, auto: true, co: 'peak' }, 'emails-946ea2': { auto: true, co: 'sixfold' }, 'emails-e0c051': { auto: true, co: 'traverse' }, 'emails-edef7a': { co: 'surge' } };
const A = path.join(out, 'outbox-092b0f'), P = path.join(A, 'peak'), O = path.join(out, 'peak-mail-31dc56');
for (const d of [...Object.keys(APPS).map(k => path.join(out, k)), O]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
fs.mkdirSync(P, { recursive: true });
const php = d => fs.readdirSync(d).filter(f => f.endsWith('.php'));
for (const [k, how] of Object.entries(APPS)) {
  const D = path.join(out, k);
  for (const f of php(path.join(OB, 'public'))) if (f !== 'peak-site.php') fs.copyFileSync(path.join(OB, 'public', f), path.join(D, f));
  /* J.A.R.V.I.S. (2026-12-09): the chat's code beside Outbox's (shared/jv-chat: jv-lib.php as it is, jv-chat.js minified like every public page) */
  fs.copyFileSync(path.join(OB, '..', '..', 'shared', 'jv-chat', 'jv-lib.php'), path.join(D, 'jv-lib.php'));
  execFileSync(process.execPath, [path.join(OB, '..', '..', 'shared', 'tools', 'minify-public.cjs'), path.join(OB, '..', '..', 'shared', 'jv-chat'), D, 'jv-chat.js'], { stdio: 'ignore' });
  /* the one Emails page (12 Dec 2026): the Sending tab's code and the Automations stylesheet, beside index.php in every company's folder (Surge's too) */
  fs.copyFileSync(path.join(OB, 'public', 'sending.js'), path.join(D, 'sending.js'));
  fs.copyFileSync(path.join(OB, 'auto', 'public', 'app.css'), path.join(D, 'app.css'));
  /* Dispatch's icon (16 Dec 2026) in this company's colours: icon.svg (favicon + header mark), apple-touch-icon.png, icon-192/512 (shared/app-icons/make.cjs) */
  for (const f of fs.readdirSync(path.join(OB, 'public', 'icons', how.co))) fs.copyFileSync(path.join(OB, 'public', 'icons', how.co, f), path.join(D, f));
  if (!how.auto) continue;
  /* Outbox automations: the whole folder, as it is (php, js, css, json, the seeds and their brand files) */
  fs.cpSync(path.join(OB, 'auto', 'public'), path.join(D, 'auto'), { recursive: true });
  const ht = path.join(D, 'auto', '.htaccess'); if (fs.existsSync(ht)) fs.writeFileSync(ht, fs.readFileSync(ht, 'utf8').replaceAll('/outbox-092b0f/auto/', '/' + k + '/auto/'));
  /* the host's front server hands out plain files itself (NGINX direct delivery, so .htaccess does not stop it): every .json goes up as
     .json.php with a first line that answers 404, and lib.php reads it past that line (oaJsonFile) */
  for (const f of fs.readdirSync(path.join(D, 'auto'), { recursive: true }).filter(f => f.endsWith('.json'))) {
    const src = path.join(D, 'auto', f); fs.writeFileSync(src + '.php', '<?php http_response_code(404); exit; ?>\n' + fs.readFileSync(src, 'utf8')); fs.rmSync(src);
  }
}
fs.copyFileSync(path.join(OB, 'public', 'peak-site.php'), path.join(P, 'site.php'));
for (const f of php(PEAK)) { if (f === 'site.php') throw new Error('the Peak source must not carry a site.php'); fs.copyFileSync(path.join(PEAK, f), path.join(P, f)); }
/* the logo every Peak email's signature shows is served from this folder too (29 Nov: it was left out, so a fresh upload had no logo) */
for (const f of fs.readdirSync(PEAK).filter(f => f.endsWith('.png'))) fs.copyFileSync(path.join(PEAK, f), path.join(P, f));
for (const f of php(path.join(OB, 'old-address'))) fs.copyFileSync(path.join(OB, 'old-address', f), path.join(O, f));
const list = d => fs.readdirSync(d, { recursive: true }).filter(f => fs.statSync(path.join(d, f)).isFile()).sort();
for (const k of Object.keys(APPS)) console.log(k + ':', list(path.join(out, k)).join(' '));
console.log('peak-mail-31dc56:', list(O).join(' '));
