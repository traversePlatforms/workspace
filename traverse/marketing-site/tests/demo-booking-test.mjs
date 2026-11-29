// Book a demo, end to end, on a throwaway copy (29 Nov 2026 review). Nothing is sent: the copy has no mail password.
//   node traverse/marketing-site/tests/demo-booking-test.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawn } from 'child_process'; import { fileURLToPath } from 'url';
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site-src', 'demo');
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-test-')); const PUB = path.join(R, 'site', 'public_html');
fs.mkdirSync(path.join(PUB, 'demo'), { recursive: true });
for (const f of ['_lib.php', 'api.php', 'manage.php', 'index.html']) fs.copyFileSync(path.join(SRC, f), path.join(PUB, 'demo', f));
const port = 8500 + Math.floor(Math.random() * 400), U = `http://127.0.0.1:${port}/demo/api.php`;
const php = spawn('php', ['-S', '127.0.0.1:' + port, '-t', PUB], { stdio: 'ignore' });
let pass = 0, fail = 0; const t = (ok, name) => { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name); };
const bookings = () => JSON.parse(fs.readFileSync(path.join(R, 'site', 'traverse-site-private', 'bookings.json'), 'utf8'));
const post = (action, body) => fetch(U + '?action=' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const form = (id, k) => fetch(U + '?action=cancel', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ id, k }) });
try {
  for (let i = 0; i < 40; i++) { try { await fetch(U + '?action=slots&days=1'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  let r = await fetch(U + '?action=slots&days=10'), j = await r.json();
  const day = j.days.find((d) => d.times.length); t(r.status === 200 && !!day, 'the calendar answers with open times');
  r = await fetch(U + '?action=slots&from=2026-13-45&days=2'); t(r.status === 200, 'a made-up day answers (no 500)');
  const who = { date: day.date, time: day.times[0], name: 'Test Person\r\nBcc: x@example.com', company: 'Acme\r\nX-Evil: 1', email: 't@example.com', phone: '303 555 0100', trade: 'roofing', team: '3', towns: 'x', meet: 'video', notes: 'one\ntwo', hp: '', t: 9000 };
  r = await post('book', who); j = await r.json(); t(r.status === 200 && j.ok, 'a booking is taken');
  let b = bookings().at(-1);
  t(!/[\r\n]/.test(b.name + b.company) && b.notes === 'one\ntwo', 'line breaks leave the one-line fields, the notes keep theirs');
  r = await post('book', { ...who, name: 'Second' }); t(r.status === 409, 'the same time cannot be booked twice');
  const link = `${U}?action=cancel&id=${b.id}&k=${b.key}`;
  r = await fetch(link); let h = await r.text();
  t(r.status === 200 && h.includes('<h1>Cancel your Traverse demo?</h1>') && h.includes('Yes, cancel it') && h.includes('Keep my demo') && h.includes(' at ') && /noindex/.test(h), 'the email link opens the asking page: heading, the day and time, both choices, noindex');
  t(/<form method="post"/.test(h) && h.includes(`value="${b.id}"`) && h.includes(`value="${b.key}"`), 'the button is a POST carrying the booking and its key');
  for (let i = 0; i < 3; i++) await fetch(link);
  await fetch(link, { method: 'HEAD' });
  t(bookings().at(-1).status === 'booked', 'a mail scanner opening the link (GET, HEAD, several times) cancels nothing');
  r = await fetch(`${U}?action=cancel&id=${b.id}&k=${'0'.repeat(32)}`); t(r.status === 404, 'a wrong key shows nothing about the booking (404)');
  r = await form(b.id, '0'.repeat(32)); t(r.status === 404 && bookings().at(-1).status === 'booked', 'the button with a wrong key cancels nothing');
  r = await form('', ''); t(r.status === 404, 'an empty POST cancels nothing');
  r = await form(b.id, b.key); h = await r.text(); b = bookings().at(-1);
  t(r.status === 200 && h.includes('Your demo is cancelled') && b.status === 'cancelled' && b.cancelled_by === 'visitor', 'the button cancels');
  const at = b.cancelled_at; r = await form(b.id, b.key); h = await r.text();
  t(r.status === 200 && h.includes('Your demo is cancelled') && bookings().at(-1).cancelled_at === at, 'pressing it again says the same and changes nothing');
  r = await fetch(link); h = await r.text(); t(h.includes('Your demo is cancelled') && !h.includes('Yes, cancel it'), 'the link of a cancelled demo says so, with no button');
  r = await fetch(U + '?action=slots&from=' + day.date + '&days=1'); j = await r.json(); t(j.days[0].times.includes(day.times[0]), 'the time is open again');
} finally { php.kill(); fs.rmSync(R, { recursive: true, force: true }); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
