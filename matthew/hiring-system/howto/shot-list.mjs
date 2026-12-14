/* The pictures in the Hiring desk how-to: [name, fn] pairs for shots.mjs */
export default ({ c, view }) => {
  const S = []; const def = (n, f) => S.push([n, f]);
  const main = `[...document.querySelectorAll('main > *, #main > *, #view > *')].filter(e=>e.getClientRects().length)`;
  def('h-dash.png', async () => { await c.size(1280, 900); await view('dash');
    await c.shot('h-dash.png', { area: `[document.querySelector('header, .top, nav'), ...[...document.querySelectorAll('h3, h4, .sec')].filter(e=>/1st interview/.test(e.textContent)&&e.getClientRects().length).slice(0,1)]`, pad: 4, marks: [
      { el: `document.querySelector('nav')`, n: 1, pad: 2 }, { el: `$q('button',/Add applicant/)`, n: 2, pad: 2 }] }); });
  /* 14 Dec 2026: Process is the Call Hub's "New to process" tile */
  def('h-process.png', async () => { await view('hub'); await c.tap(`document.querySelector('#ntile .stat')`, 1300);
    await c.shot('h-process.png', { pad: 4, marks: [{ el: `document.querySelector('#ntile .stat')`, n: 1, pad: 2 }, { el: `document.querySelector('#psearch')`, n: 2, pad: 2 }] }); });
  def('h-hub.png', async () => { await view('hub');
    await c.shot('h-hub.png', { pad: 4, marks: [
      { el: `$q('button, .tile, div',/^\\s*New \\/ Open/)`, n: 1, pad: 2 },
      { el: `[...document.querySelectorAll('button')].filter(b=>/^(No answer|Left message 1|Left message 2|Left message 3|Wrong number|Not interested)$/.test(b.textContent.trim())&&b.getClientRects().length)`, n: 2, pad: 2 },
      { el: `$q('button',/^Booked/)`, n: 3, pad: 2 }] }); });
  def('h-calendar.png', async () => { await view('calendar');
    await c.shot('h-calendar.png', { area: main, pad: 4, marks: [
      { el: `[...document.querySelectorAll('button')].filter(b=>/^(Confirmed|Showed|No-show|Reschedule|Cancel)$/.test(b.textContent.trim())&&b.getClientRects().length).slice(0,5)`, n: 1, pad: 2 }] }); });
  def('h-resumes.png', async () => { await view('resumes'); await c.tap(`$q('button',/Upload a batch/)`, 800).catch(() => 0);
    await c.shot('h-resumes.png', { area: main, pad: 6 }); });
  def('h-reports.png', async () => { await view('reports'); await c.shot('h-reports.png', { area: main, pad: 6 }); });
  def('h-phone.png', async () => { await c.size(390, 844, true); await view('hub'); await c.shot('h-phone.png', { maxW: 780 }); await c.size(1280, 900); });
  return S;
};
