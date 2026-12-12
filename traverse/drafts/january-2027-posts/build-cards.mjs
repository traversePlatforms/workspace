/* January 2027 Traverse posts (12 Dec 2026): the post pictures, 1080 x 1350 (Facebook and Instagram portrait).
   Same look as the Traverse Facebook kit (traverse/brand/facebook/build-facebook-images.mjs): navy grid, white tile with the colour mark,
   Familjen Grotesk / Atkinson Hyperlegible / JetBrains Mono. Each card: the name, a kicker, one line, and a real app screen on made-up
   data (src/, from crop-shots.py) or, for the services, a short list. No prices, no dates, no seasons and no web address on any picture
   (the site is paused until the January relaunch; prices may change with it).
   Fonts load from Google Fonts at render time, so it needs a connection.
     python3 crop-shots.py <pc-ui-test shots>  then  node traverse/drafts/january-2027-posts/build-cards.mjs  ->  out/ */
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, 'out'), SRC = join(HERE, 'src');
mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const NAVY = '#13294B', FLAG = '#D6400C', FLAG_DK = '#FF7A45';
const fonts = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Familjen+Grotesk:wght@600;700&family=JetBrains+Mono:wght@500&display=swap">`;
const colorMark = (px) => `<svg width="${px}" height="${px}" viewBox="0 0 64 64"><polyline points="9,47 24,31 37,40 53,17" fill="none" stroke="${NAVY}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="47" r="5.2" fill="#fff" stroke="${NAVY}" stroke-width="3.6"/><circle cx="24" cy="31" r="5.2" fill="#fff" stroke="${NAVY}" stroke-width="3.6"/><circle cx="37" cy="40" r="5.2" fill="#fff" stroke="${NAVY}" stroke-width="3.6"/><circle cx="53" cy="17" r="8" fill="${FLAG}"/></svg>`;
const tile = (px) => `<div style="width:${px}px;height:${px}px;border-radius:${Math.round(px * 0.22)}px;background:#fff;display:grid;place-items:center;flex:none">${colorMark(Math.round(px * 0.74))}</div>`;
const grid = `background-color:${NAVY};background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);background-size:60px 60px;background-position:-1px -1px`;
const img = (f) => 'data:image/png;base64,' + readFileSync(join(SRC, f)).toString('base64');

const css = `*{box-sizing:border-box;margin:0;padding:0}html,body{width:1080px;height:1350px;overflow:hidden}
body{${grid};padding:78px 84px 0;position:relative;font-family:'Atkinson Hyperlegible',sans-serif;color:#fff}
.lock{display:flex;align-items:center;gap:18px}.word{font-family:'Familjen Grotesk',sans-serif;font-weight:700;font-size:36px;letter-spacing:-.01em}
.kick{margin-top:50px;font-family:'JetBrains Mono',monospace;font-size:25px;letter-spacing:.16em;color:${FLAG_DK};text-transform:uppercase}
h1{margin-top:16px;font-family:'Familjen Grotesk',sans-serif;font-weight:700;font-size:68px;line-height:1.04;letter-spacing:-.02em;max-width:900px}
.stage{position:absolute;left:84px;right:84px;bottom:0;top:var(--top,470px)}
.shot{border-radius:26px 26px 0 0;overflow:hidden;border:2px solid rgba(255,255,255,.16);border-bottom:none;box-shadow:0 30px 80px rgba(0,0,0,.45);background:#0d131c}
.shot img{display:block;width:100%;height:auto}
.desk .shot{position:absolute;inset:0}
.phone .shot{position:absolute;top:0;bottom:0;left:50%;width:var(--pw,600px);transform:translateX(-50%)}
.two .shot{position:absolute;top:0;bottom:0;width:440px}.two .a{left:0}.two .b{right:0;top:70px}
.dp .shot.d{position:absolute;inset:0 150px 0 0}.dp .shot.p{position:absolute;right:0;top:120px;bottom:0;width:330px;border-width:3px;border-color:rgba(255,255,255,.3)}
.wide .shot{position:absolute;left:0;right:0;top:40px;border-radius:26px;border-bottom:2px solid rgba(255,255,255,.16)}
.wide .shot img{height:auto}
.list{margin-top:64px;display:flex;flex-direction:column;gap:30px}
.li{display:flex;align-items:center;gap:26px;font-weight:700;font-size:40px}
.dot{width:40px;height:40px;border-radius:50%;border:6px solid #fff;flex:none}.li:last-child .dot{background:${FLAG};border-color:${FLAG}}
.foot{position:absolute;left:84px;right:84px;bottom:76px;font-family:'JetBrains Mono',monospace;font-size:24px;letter-spacing:.14em;color:#9fb0c6;text-transform:uppercase}`;

const head = (kick, line, top) => `<div class="lock">${tile(66)}<span class="word">Traverse Platforms</span></div><div class="kick">${kick}</div><h1>${line}</h1>`;
const page = (body, vars = '') => `<!doctype html><html><head><meta charset="utf-8">${fonts}<style>${css}</style></head><body style="${vars}">${body}</body></html>`;
const desk = (k, l, f, top) => page(head(k, l) + `<div class="stage desk"><div class="shot"><img src="${img(f)}"></div></div>`, top ? `--top:${top}px` : '');
const phone = (k, l, f, pw, top) => page(head(k, l) + `<div class="stage phone"><div class="shot"><img src="${img(f)}"></div></div>`, `--pw:${pw || 600}px;` + (top ? `--top:${top}px` : ''));
const two = (k, l, a, b, top) => page(head(k, l) + `<div class="stage two"><div class="shot a"><img src="${img(a)}"></div><div class="shot b"><img src="${img(b)}"></div></div>`, top ? `--top:${top}px` : '');
const dp = (k, l, d, p, top) => page(head(k, l) + `<div class="stage dp"><div class="shot d"><img src="${img(d)}"></div><div class="shot p"><img src="${img(p)}"></div></div>`, top ? `--top:${top}px` : '');
const wide = (k, l, f, top) => page(head(k, l) + `<div class="stage wide"><div class="shot"><img src="${img(f)}"></div></div>`, top ? `--top:${top}px` : '');
const list = (k, l, items, foot) => page(head(k, l) + `<div class="list">${items.map((t) => `<div class="li"><span class="dot"></span>${t}</div>`).join('')}</div>` + (foot ? `<div class="foot">${foot}</div>` : ''));

const CARDS = [
  /* 12 Dec rework (Matthew: rotate across everything he offers): 01 is now the list of what Traverse builds; the old map card is kept as 01-traverse-intro-map.png */
  ['01-traverse-intro-map.png', desk('Territory sales platform', 'Stop guessing.<br>Work the real territory.', 'desk-map-card.png')],
  ['01-traverse-intro.png', list('What we build', 'The sales side of a small business.', ['The field sales app, by trade', 'Websites and landing pages', 'Email that lands in inboxes', 'CRMs and hiring desks', 'Lead lists and outreach'])],
  ['02-roofing-best-doors.png', phone('TraverseRoofing', 'Best doors first.<br>Each one says why.', 'phone-roof-list.png', 640)],
  ['03-lawn-size.png', phone('Lawn &amp; Landscape', 'The lawn’s size,<br>before you knock.', 'phone-lawn.png', 600)],
  ['04-websites.png', list('Websites', 'Your main site, written and set up for you.', ['Home, services and contact', 'Your domain connected', 'Google linked', 'Basic SEO'])],
  ['05-quote-at-the-door.png', phone('At the door', 'Quote from the house’s own size, at your prices.', 'phone-quote.png', 600)],
  ['06-sign-and-deposit.png', two('At the door', 'They sign on their phone.<br>The deposit goes on the job.', 'phone-sign.png', 'phone-deposit.png')],
  ['07-google-profile.png', list('Google Business Profile', 'Your Google profile, set up right.', ['Services and service area', 'Hours and photos', 'A review link for your customers'])],
  ['08-plan-to-phone.png', dp('Plan', 'Tick a street.<br>It’s on your rep’s phone.', 'desk-plan.png', 'phone-assigned.png')],
  ['09-aftercare-email.png', desk('Customer emails', 'Job marked done.<br>The thank-you goes out.', 'desk-customer-emails.png')],
  ['10-post-calendar.png', phone('Post calendar', 'Nothing posts until<br>you tap Approve.', 'phone-posts-approve.png', 760)],
  ['11-hiring-desk.png', wide('Hiring desk', 'Every applicant, from the first call to the first day.', 'desk-hiring.png')],
  ['12-end-of-day.png', wide('End of day', 'A picture of the day,<br>by email, every night.', 'desk-eod.png')],
  ['13-one-pipeline.png', desk('The office', 'Every lead<br>in one pipeline.', 'desk-pipeline.png')],
  ['14-relaunch.png', list('New site', 'The new Traverse site is up.', ['The field sales app, by trade', 'Websites, email and Google setup', 'CRMs and hiring desks', 'Lead lists and outreach'])],
  ['15-landing-page.png', list('Landing page', 'One page for one offer.', ['Built for phones first', 'Made from the words you send', 'One offer or campaign'])],
  ['16-email-setup.png', list('Email setup', 'Email that lands in inboxes.', ['SPF', 'DKIM', 'DMARC', 'A test send and a pass report'])],
  ['17-crm.png', wide('CRM building', 'A CRM built around how you sell.', 'crm-board.png')],
  ['18-lead-lists.png', list('Lead generation', 'The businesses you sell to, and a way to reach them.', ['Picked by trade and town', 'A checked email for each', 'Outreach sent from your own address', 'Replies and bookings logged'])],
];
const only = process.argv[2];
const TMP = join(HERE, '.render'); mkdirSync(TMP, { recursive: true });
for (const [name, html] of CARDS) {
  if (only && !name.startsWith(only)) continue;
  const f = join(TMP, name.replace('.png', '.html')); writeFileSync(f, html);
  execFileSync(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1080,1350',
    '--virtual-time-budget=8000', '--screenshot=' + join(OUT, name), pathToFileURL(f).href], { stdio: 'ignore' });
  console.log(name);
}
rmSync(TMP, { recursive: true, force: true });
