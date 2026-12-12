/* The pictures in the Prospect Desk how-to guides: [name, fn] pairs for shots.mjs */
export default ({ c, tab, signIn, sleep }) => {
  const S = []; const def = (n, f) => S.push([n, f]);
  const openCo = async (re) => { await tab(/^Companies/); await c.tap(`[...document.querySelectorAll('main .row, main [data-id], main tr')].find(e=>${re}.test(e.textContent)&&e.getClientRects().length)`, 1200); };
  const detail = `document.querySelector('.detail')||document.querySelector('.card.open')||document.querySelector('main')`;
  /* ---- everyone (Claire's outreach account) ---- */
  def('p-home.png', async () => { await signIn('outreach'); await c.size(1280, 900); await tab(/^Home/);
    await c.shot('p-home.png', { area: `[document.querySelector('main h1, main h2'), document.querySelector('.nxk')&&document.querySelector('.nxk').closest('.card, section, div.next, div')].concat([...document.querySelectorAll('main .kpi, main .tile, main .stile')].slice(-1))`, marks: [
      { el: `$q('main button, main a',/^\\s*Call/)`, n: 1, pad: 2 }, { el: `[...document.querySelectorAll('main .kpi, main .tile, main .stile')].filter(e=>e.getClientRects().length)`, n: 2, pad: 2 }] }); });
  def('p-card.png', async () => { await openCo(/Clearwater Lawn/);
    await c.shot('p-card.png', { area: detail, pad: 6, marks: [
      { el: `[...document.querySelectorAll('.detail a, .detail button')].filter(b=>/^(Call|Email|Website)/.test(b.textContent.trim())&&b.getClientRects().length).slice(0,3)`, n: 1, pad: 2 },
      { el: `$q('.detail button',/^Log it$/)`, n: 2, pad: 2 }] }); });
  def('p-log.png', async () => { await openCo(/Clearwater Lawn/);
    await c.shot('p-log.png', { area: `[...document.querySelectorAll('.detail *')].filter(e=>/^Log a call or message$/i.test(e.textContent.trim())&&e.getClientRects().length).map(h=>h.parentElement)`, pad: 6 }); });
  def('p-companies.png', async () => { await tab(/^Companies/); await c.size(1280, 900);
    await c.shot('p-companies.png', { area: `[document.querySelector('main h1, main h2'), ...[...document.querySelectorAll('main .row, main [data-id]')].filter(e=>e.getClientRects().length).slice(0,4)]`, pad: 10 }); });
  def('p-web.png', async () => { await tab(/^Website leads/); await c.size(1280, 900);
    await c.shot('p-web.png', { area: `[...document.querySelector('main').children].filter(e=>e.getClientRects().length)`, pad: 8, marks: [
      { el: `$q('main button',/Add a website lead/)`, n: 1, pad: 2 }, { el: `[...document.querySelectorAll('main tr, main .row')].find(e=>/Willow Creek/.test(e.textContent)&&e.getClientRects().length)`, n: 2, pad: 1 }] }); });
  def('p-web-add.png', async () => { await tab(/^Website leads/); await c.tap(`$q('main button',/Add a website lead/)`, 900);
    await c.shot('p-web-add.png', { area: `document.querySelector('.addcard')`, pad: 8 }); });
  def('p-web-card.png', async () => { await tab(/^Website leads/); await c.tap(`[...document.querySelectorAll('main tr, main .row')].find(e=>/Willow Creek/.test(e.textContent)&&e.getClientRects().length)`, 1200);
    await c.shot('p-web-card.png', { area: detail, pad: 6 }); });
  def('p-phone.png', async () => { await c.size(390, 844, true); await tab(/^Home/); await c.shot('p-phone.png', { maxW: 780 }); await c.size(1280, 900); });
  /* ---- Matthew's own (admin) ---- */
  def('m-leads.png', async () => { await signIn('admin'); await c.size(1280, 900); await tab(/^Leads/); await c.tap(`$q('main button',/^Everyone$/)`, 900).catch(() => 0);
    await c.shot('m-leads.png', { area: `[...document.querySelector('main').children].filter(e=>e.getClientRects().length)`, pad: 8 }); });
  def('m-email.png', async () => { await tab(/^Email/); await c.shot('m-email.png', { area: `[...document.querySelector('main').children].filter(e=>e.getClientRects().length).slice(0,3)`, pad: 8 }); });
  def('m-settings.png', async () => { await tab(/^Settings/); await c.shot('m-settings.png', { area: `[...document.querySelector('main').children].filter(e=>e.getClientRects().length).slice(0,4)`, pad: 8 }); });
  return S;
};
