/* The Traverse guide's pictures (one guide for every edition but Sixfold): a setter on a phone (t-*) and an owner on a computer (d-*).
   Taken on Traverse Yards (Traverse Lawn & Landscape), the edition every other one is built from. Run through shots.mjs ty. */
export default function ({ def, signIn, js, tap, shot, sleep, PHONE, DESK }) {
  const F = 'Alex Rivera', O = 'Sam Owner';
  const tab = (re) => tap(`$qa('nav button, button',${re}).pop()`, 1800);
  const toStreet = async () => {
    await tab('/^Properties$/');
    if (await js(`!!document.querySelector('#view .door')`)) return; /* the app reopens the last street */
    if (await js(`!!$q('#view button',/Monument/) && !$q('#view button',/ESTRELLA LN/)`)) await tap(`$q('#view button',/Monument/)`, 1800);
    await tap(`$q('#view button',/ESTRELLA LN/)`, 2500);
  };
  const openCard = async () => { await toStreet(); await tap(`document.querySelector('#view .door')`, 2000); };

  def('t-home.png', async () => {
    await signIn(F, ...PHONE);
    await js(`(()=>{const b=$q('#view button',/^Not now$/);if(b)b.click();return 1})()`); await sleep(600);
    await shot('t-home.png', { marks: [
      { el: `$q('#view div',/Properties today/)`, n: 1, pad: 2 }, { el: `$q('#view button',/Find an address/)`, n: 2, pad: 2 },
      { el: `$q('#view button, #view div',/^In the field/)`, n: 3, pad: 2 }, { el: `$qa('nav button, .tabbar button',/^(Home|Properties|Calendar)$/)`, n: 4, pad: 0 }] });
  });
  def('t-town.png', async () => {
    await signIn(F, ...PHONE); await tab('/^Properties$/'); await tap(`$q('#view button',/Monument/)`, 1800);
    await shot('t-town.png', { marks: [{ el: `$q('#view button',/FOREST VIEW WAY/)`, n: 1, pad: 2 }] });
  });
  def('t-street.png', async () => {
    await signIn(F, ...PHONE); await toStreet();
    await shot('t-street.png', { marks: [{ el: `$q('#view button',/Sort & filter/)`, n: 1, pad: 2 }, { el: `document.querySelector('#view .door')`, n: 2, pad: 2 }] });
  });
  def('t-door.png', async () => {
    await signIn(F, ...PHONE); await openCard();
    await shot('t-door.png', { marks: [{ el: `$q('#view button',/Look up number/)`, n: 1, pad: 2 }] });
  });
  def('t-door-buttons.png', async () => {
    await signIn(F, ...PHONE); await openCard();
    await js(`(()=>{const b=$q('#view button',/^No answer$/);if(b)b.scrollIntoView({block:'center'});return 1})()`); await sleep(500);
    await shot('t-door-buttons.png', { scroll: false, marks: [{ el: `$q('#view button',/^Walk booked$/)`, n: 1, pad: 2 }, { el: `$q('#view button',/^Not now$/)`, n: 2, pad: 2 }, { el: `$q('#view button',/^No answer$/)`, n: 3, pad: 2 }] });
  });
  def('t-cal.png', async () => {
    await signIn(F, ...PHONE); await tab('/^Calendar$/');
    await shot('t-cal.png', { marks: [{ el: `$q('#view button',/My leads/)`, n: 1, pad: 2 }, { el: `$q('#view button',/Sync to Google/)`, n: 2, pad: 2 }, { el: `$q('#view button',/Add to this day/)`, n: 3, pad: 2 }] });
  });
  def('t-profile.png', async () => {
    await signIn(F, ...PHONE); await tap(`$q('button',/^AR$/)`, 1500);
    await shot('t-profile.png', { marks: [{ el: `$q('#view .howto a')`, n: 1, pad: 2 }] });
  });
  /* last of the phone set: it books a walk on the throwaway copy */
  def('t-walk.png', async () => {
    await signIn(F, ...PHONE); await openCard();
    await tap(`$q('#view button',/^Walk booked$/)`, 1500);
    await js(`(()=>{const h=$q('#view *',/^Book the walk$/);if(h)h.scrollIntoView({block:'start'});scrollBy(0,-110);return 1})()`); await sleep(500);
    await shot('t-walk.png', { scroll: false, hide: ['.toast', '#toast'], marks: [{ el: `[$q('#view button',/^Tomorrow$/), $q('#view select')]`, n: 1, pad: 2 }, { el: `$q('#view button',/^Save the walk$/)`, n: 2, pad: 2 },
      { el: `$qa('#view button',/^(Phone|Email|Photos|Note)$/)`, n: 3, pad: 2 }, { el: `$q('#view button',/Done with this property/)`, n: 4, pad: 2 }] });
  });

  def('d-home.png', async () => {
    await signIn(O, ...DESK);
    await js(`(()=>{const b=$q('button, a',/^Not now$/);if(b)b.click();return 1})()`); await sleep(600);
    await shot('d-home.png', { marks: [{ el: `$q('button',/^Home$/).parentElement`, n: 1, pad: 2, side: 'tr' }, { el: `$q('#view input')`, n: 2, pad: 2 }, { el: `$q('#view button',/Open the workspace/)`, n: 3, pad: 2 }] });
  });
  def('d-pipeline.png', async () => {
    await signIn(O, ...DESK); await tap(`$q('button',/^Pipeline$/)`, 1800); await tap(`$q('button',/^\\d*To call/)`, 1500);
    await shot('d-pipeline.png', { marks: [{ el: `$q('button',/Add a lead/)`, n: 1, pad: 2 }, { el: `$qa('button',/^\\d+(To call|Left voicemail|Emailed|Texted|Walk booked|Quote sent|On hold)/)`, n: 2, pad: 3 }] });
  });
  def('d-team.png', async () => {
    await signIn(O, ...DESK); await tap(`$q('button',/^Team$/)`, 1800);
    await shot('d-team.png', { marks: [{ el: `$q('button',/Add a person/)`, n: 1, pad: 2 }] });
  });
}
