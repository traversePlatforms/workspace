/* Sixfold 365's pictures: the field guide (f-*, a crew account on a phone) and the office guide (o-*, an office account on a computer).
   Run through shots.mjs six. */
export default function ({ def, signIn, js, tap, shot, size, sleep, PHONE, DESK }) {
  const F = 'Alex Rivera', O = 'Jordan Office';
  const V = `document.querySelector('#view')`;
  const tab = (re) => tap(`$qa('.tabbar button, nav button, button',${re}).pop()`, 1800);
  const toStreet = async () => { await tab('/^Routes/'); await tap(`$q('#view button',/Monument/)`, 1800); await tap(`$q('#view button',/STEINBECK LN/)`, 2500); };

  /* ---- field ---- */
  def('f-home.png', async () => {
    await signIn(F, ...PHONE);
    await shot('f-home.png', { marks: [
      { el: `$q('#view .hello, #view [class*=hero], #view [class*=greet]')||$q('#view div',/Doors today/)`, n: 1, pad: 2 },
      { el: `$q('#view button',/Find an address/)`, n: 2, pad: 2 }, { el: `$q('#view button',/Your jobs/)`, n: 3, pad: 2 },
      { el: `$q('#view button',/In the field/)`, n: 4, pad: 2 }, { el: `$qa('.tabbar button, nav button',/^(Home|Routes|Quote|Calendar)$/).map(b=>b)`, n: 5, pad: 0 }] });
  });
  def('f-town.png', async () => {
    await signIn(F, ...PHONE); await tab('/^Routes/'); await tap(`$q('#view button',/Monument/)`, 1800);
    await shot('f-town.png', { marks: [{ el: `$q('#view button',/ESTRELLA LN|STEINBECK LN/)`, n: 1, pad: 2 }] });
  });
  def('f-door.png', async () => {
    await signIn(F, ...PHONE); await toStreet();
    await js(`(()=>{const d=[...document.querySelectorAll('#view .door')].find(e=>e.getClientRects().length);if(d)d.scrollIntoView({block:'start'});scrollBy(0,-70);return 1})()`); await sleep(500);
    await shot('f-door.png', { scroll: false, marks: [{ el: `$q('#view button',/Walk booked/)`, n: 1, pad: 2 }, { el: `$q('#view button',/Quote sent/)`, n: 2, pad: 2 }] });
  });
  def('f-door-more.png', async () => {
    await signIn(F, ...PHONE); await toStreet();
    await js(`(()=>{const b=$q('#view button',/^No answer$/);if(b)b.scrollIntoView({block:'center'});return 1})()`); await sleep(500);
    await shot('f-door-more.png', { scroll: false, marks: [{ el: `[$q('#view button',/^Not now$/),$q('#view button',/^No answer$/)]`, n: 1, pad: 2 }, { el: `$q('#view button',/See the lot/)`, n: 2, pad: 2 }] });
  });
  def('f-say.png', async () => {
    await signIn(F, ...PHONE); await toStreet();
    await shot('f-say.png', { area: `[$q('#view button',/What to say at the door/), $q('#view button',/Sort & filter/)]`, marks: [{ el: `$q('#view button',/What to say at the door/)`, n: 1, pad: 2 }, { el: `$q('#view button',/Sort & filter/)`, n: 2, pad: 2 }] });
  });
  def('f-quote.png', async () => {
    await signIn(F, ...PHONE); await tab('/^Quote$/');
    await js(`(()=>{const i=document.querySelector('#view input');i.value='15170 Steinbeck';i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(2500);
    await tap(`$q('#view button',/STEINBECK/)`, 3000);
    await shot('f-quote.png', { area: V, hide: ['#tabnav'], marks: [{ el: `$q('#view input[inputmode], #view input[type=number]')||$q('#view label',/Lawn size/)`, n: 1, pad: 2 }, { el: `$q('#view div',/^\\$\\d+/)||$q('#view *',/Aerate, seed & feed/)`, n: 2, pad: 2 }, { el: `$q('#view button',/Send to office/)`, n: 3, pad: 2 }] });
  });
  def('f-jobs.png', async () => {
    await signIn(F, ...PHONE); await tap(`$q('#view button',/Your jobs/)`, 2000);
    await shot('f-jobs.png', { marks: [{ el: `$q('#view button',/Pat Practice/)`, n: 1, pad: 2 }] });
  });
  def('f-job.png', async () => {
    await signIn(F, ...PHONE); await tap(`$q('#view button',/Your jobs/)`, 2000); await tap(`$q('#view button',/Pat Practice/)`, 2000);
    await js('scrollTo(0,0)'); await sleep(300);
    await shot('f-job.png', { scroll: false, marks: [{ el: `[$q('#view a, #view button',/^\\s*Call/),$q('#view a, #view button',/^\\s*Text/),$q('#view a, #view button',/Directions/)]`, n: 1, pad: 2 }, { el: `$q('#view tr, #view div',/^Collect/)||$q('#view *',/no card on file/)`, n: 2, pad: 2 }] });
  });
  def('f-done.png', async () => {
    await signIn(F, ...PHONE); await tap(`$q('#view button',/Your jobs/)`, 2000); await tap(`$q('#view button',/Pat Practice/)`, 2000);
    await tap(`$q('#view button',/^Done$/)`, 1200);
    await js(`(()=>{const h=$q('#view *',/^How did it go\\?$/i);if(h)h.scrollIntoView({block:'start'});scrollBy(0,-90);return 1})()`); await sleep(500);
    await shot('f-done.png', { scroll: false, marks: [{ el: `$q('#view button',/^Done$/)`, n: 1, pad: 2 }, { el: `$q('#view input[placeholder*=Collected]')`, n: 2, pad: 2 }, { el: `$q('#view button',/Save: job done/)`, n: 3, pad: 2 }] });
  });
  def('f-cal.png', async () => {
    await signIn(F, ...PHONE); await tab('/^Calendar$/');
    await shot('f-cal.png', { marks: [{ el: `$q('#view button',/^12/)||$q('#view td',/Pat/)`, n: 1, pad: 1 }, { el: `$q('#view button',/Sync to Google/)`, n: 2, pad: 2 }] });
  });
  def('f-profile.png', async () => {
    await signIn(F, ...PHONE); await tap(`$q('header button, #hdr button, button',/^AR$/)`, 1500);
    await shot('f-profile.png', { area: `[$q('#view .hrcard'), $q('#view .howto')]`, marks: [{ el: `$q('#view .howto')`, n: 1, pad: 2 }, { el: `$q('#view button',/Set my hours/)`, n: 2, pad: 2 }] });
  });

  /* ---- office ---- */
  def('o-home.png', async () => {
    await signIn(O, ...DESK);
    await shot('o-home.png', { marks: [{ el: `$q('#view *',/^Who to contact$/i)`, n: 1, pad: 3 }, { el: `$q('#view *',/^Forms out, not signed yet$/i)`, n: 2, pad: 3 }, { el: `$q('#view *',/^Quick$/i)`, n: 3, pad: 3 }, { el: `$q('button',/^Pipeline$/).parentElement`, n: 4, pad: 2, side: 'tr' }] });
  });
  def('o-pipeline.png', async () => {
    await signIn(O, ...DESK); await tab('/^Pipeline$/'); await tap(`$q('button',/^\\d*To call/)`, 1500);
    await shot('o-pipeline.png', { area: `[$q('button',/Add a lead/), $q('main *, #view *, body *',/^Casey Pretend/)]`, marks: [{ el: `$q('button',/Add a lead/)`, n: 1, pad: 2 }, { el: `$qa('button',/^\\d*(To call|Left voicemail|Recall|Emailed|Texted|Quoted|Form sent|On hold|Signed|No sale)/)`, n: 2, pad: 3 }, { el: `$q('main *, #view *, body *',/^Robin Roleplay/)`, n: 3, pad: 4 }] });
  });
  def('o-lead.png', async () => {
    await signIn(O, ...DESK); await tab('/^Pipeline$/'); await tap(`$q('button',/^\\d*To call/)`, 1500);
    const card = `($q('button',/They said yes/)||document.body).closest('[class*=detail], [class*=lead], .card, section')`;
    await shot('o-lead.png', { area: card, marks: [{ el: `[$q('a, button',/^\\s*Call \\(/),$q('a, button',/^\\s*Text$/),$q('a, button',/^\\s*Email$/)]`, n: 1, pad: 2 },
      { el: `$q('button',/They said yes/)`, n: 2, pad: 2 }, { el: `$qa('button',/^(No answer|Left voicemail|Talked to them|Texted them|Messaged on Facebook|Emailed them)$/)`, n: 3, pad: 3 }, { el: `$q('button',/Move to Recall/)`, n: 4, pad: 2 }] });
  });
  def('o-yes.png', async () => {
    await signIn(O, ...DESK); await tab('/^Pipeline$/'); await tap(`$q('button',/^\\d*To call/)`, 1500); await tap(`$q('button',/They said yes/)`, 2000);
    await shot('o-yes.png', { area: V, maxW: 1100, marks: [{ el: `$q('select')`, n: 1, pad: 2 }, { el: `$qa('button',/open$|Closed$/)`, n: 2, pad: 2 }, { el: `$qa('button',/^(9:30-10:00|10-12|12-2|3:00)$/)`, n: 3, pad: 2 },
      { el: `$qa('button',/^(Card \\(Square\\)|Cash|Zelle|Venmo|Check|Other|No deposit)$/)`, n: 4, pad: 2 }, { el: `$q('button',/Send the form/)`, n: 5, pad: 2 }] });
  });
  def('o-add.png', async () => {
    await signIn(O, ...DESK); await tab('/^Pipeline$/'); await tap(`$q('button',/Add a lead/)`, 1500);
    await shot('o-add.png', { area: `[$q('button',/Close the form/), $q('button',/Save lead/)]`, maxW: 1100 });
  });
  def('o-jobs.png', async () => {
    await signIn(O, ...DESK); await tab('/^Jobs$/');
    await shot('o-jobs.png', { marks: [{ el: `[$q('#view button',/Week before/),$q('#view button',/Week after/)]`, n: 1, pad: 2 }, { el: `$q('#view button',/Block out days/)`, n: 2, pad: 2 }, { el: `$q('#view table, #view .jtable, #view [class*=grid]')`, n: 3, pad: 0 }] });
  });
  def('o-customers.png', async () => {
    await signIn(O, ...DESK); await tab('/^Customers$/');
    await shot('o-customers.png', { marks: [{ el: `$q('#view button',/Add a customer/)`, n: 1, pad: 2 }, { el: `$qa('#view button',/^(Upcoming jobs|Balance due|Recurring|One-off)$/)`, n: 2, pad: 2 }] });
  });
  def('o-quote.png', async () => {
    await signIn(O, ...DESK); await tab('/^Quote builder$/');
    await shot('o-quote.png', { marks: [{ el: `$q('#view input[placeholder*=House]')`, n: 1, pad: 2 }, { el: `$q('#view a, #view button',/Quote by lawn size/)`, n: 2, pad: 2 }] });
  });
  def('o-cal.png', async () => {
    await signIn(O, ...DESK); await tab('/^Calendar$/');
    await shot('o-cal.png', { marks: [{ el: `$q('#view button',/My leads/)`, n: 1, pad: 2 }] });
  });
  def('o-stats.png', async () => {
    await signIn(O, ...DESK); await tab('/^Stats$/'); await sleep(5000);
    await shot('o-stats.png', {});
  });
  def('o-chat.png', async () => {
    await signIn(O, ...DESK); await tap(`document.querySelector('#helpfab')`, 1500);
    await shot('o-chat.png', { area: `document.querySelector('.hchat')`, pad: 16, marks: [{ el: `document.querySelector('.hchat textarea, .hchat input[type=text]')`, n: 1, pad: 2 }, { el: `[...document.querySelectorAll('.hchat button')].filter(b=>/photo|camera|voice|mic|record/i.test((b.title||'')+(b.getAttribute('aria-label')||'')))`, n: 2, pad: 2 }] });
  });
  def('o-phone.png', async () => {
    await signIn(O, ...PHONE);
    await shot('o-phone.png', {});
  });
}
