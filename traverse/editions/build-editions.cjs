// Builds the Traverse editions of the door app: TraverseRoofing and TraverseYards, each with a made-up client.
//
//   node traverse/editions/build-editions.cjs            both
//   node traverse/editions/build-editions.cjs yards      one (roofing, yards, solar, pest, security or solarexit)
//
// Matthew, 2026-10-06: rebrand the app as Traverse but leave Sixfold's app alone; then split Yards from Roofing,
// each standing alone with its own colours ("hail, wind etc. don't play as much of an impact" for yards). So this is
// NOT a hand copy: traverse/app stays the one source (and Sixfold's install), and this script makes each edition from
// it, so every fix to the app lands in all of them. Never edit dist/ by hand.
//
// Each edition is a separate install with its own data (his decision): its own sign-ins, marks, leads and customers;
// the towns and the per-door layers that edition uses are copied in, nothing of Sixfold's customers is. All of them
// live on sixfoldcolorado.com for now, so every place two installs on one domain would collide is renamed per edition:
// the session cookie, the phone's saved settings and offline queue (localStorage, IndexedDB), the offline copies
// (Cache Storage names, and a cleanup that only ever touches its own), the API files, and the data and private folders
// beside public_html. Roofing keeps the names it went live with on 2026-10-06.
//
// Output, dist/ (gitignored: door data and codes files), laid out like the server:
//   public_html/<folder>/              the app (page, offline worker, manifest, icons, .htaccess)
//   public_html/api/<api>-*.php        its API
//   <data>/rounds/                     its door data + company.json
//   <private>/rounds-codes.php         its sign-in codes (made once per edition, never overwritten)
//   upload/<edition>/                  the zips, named for where they go
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { minifyPage, buildStamp } = require('./minify-page.cjs');

/* winter and wind safety warnings for every edition (Matthew 2026-10-29), named as api.weather.gov/alerts/types lists them on that day
   (Extreme Cold Warning replaced Wind Chill Warning in 2024-25); rounds.php ALERT_WINTER is the same list */
const WINTER_ALERTS = ['Winter Storm Warning', 'Winter Storm Watch', 'Blizzard Warning', 'Winter Weather Advisory', 'Ice Storm Warning',
  'High Wind Warning', 'High Wind Watch', 'Wind Advisory', 'Extreme Cold Warning'];
const withWinter = (list) => list.concat(WINTER_ALERTS.filter((e) => !list.includes(e)));

const REPO = path.resolve(__dirname, '..', '..');
const SRC = path.join(REPO, 'traverse', 'app');
const APP = path.join(SRC, 'summit-de59ae83');
const DATA = path.join(SRC, 'data', 'rounds');
const OUT = path.join(__dirname, 'dist');
/* every Colorado town group (2026-10-26, Matthew: "Yes i want the editions updated with all the new info. towns. measurements, scans, house
   information etc."): each edition shows them all; the metro groups outside Colorado (metros/*.json, Texas tabled) never. What each
   edition carries per door is still its own keep() filter and card settings. */
function coloradoGroups() {
  const metroDir = path.join(__dirname, '..', 'data-pipeline', 'door-territory', 'metros');
  const metro = new Set(fs.readdirSync(metroDir).filter((x) => /^[a-z0-9-]+.json$/.test(x)).map((x) => { const m = JSON.parse(fs.readFileSync(path.join(metroDir, x), 'utf8')); return m.group || m.key; }));
  const g = []; for (const r of JSON.parse(fs.readFileSync(path.join(DATA, 'index.json'), 'utf8')).regions) if (r.group && !metro.has(r.group) && !r.metro && !g.includes(r.group)) g.push(r.group);
  return g;
}

/* ---------------------------------------------------------------- the editions */
const COMMON_BG = { '--ink': '#0f1b2d', '--soft': '#566476', '--card': '#ffffff' };
const EDITIONS = {
  roofing: {
    name: 'TraverseRoofing', short: 'Roofing', folder: 'tr-cb2e8587',
    api: 'traverse', data: 'traverse-data', priv: 'traverse-private', cookie: 'trv',
    store: 'traverse.', storeApp: 'traverse.app.', idb: 'traverse-rounds', cache: 'traverse-',
    blurb: 'Properties, phones and appointments for roofing crews.',
    icon: '#4e6680',                                   // the kit's roof edition fill
    // storm slate: the edition colour, deepened for the bar and sign-in
    c: { bar: '#22303f', deep: '#161f2a', key: '#2f4155', keyDown: '#3d546d', barSoft: '#c3cfdc', accent: '#4e6680', moss: '#6b7f99', mossInk: '#2b3a4d',
         bg: '#f3f5f8', line: '#dbe1e8', sunk: '#e7ecf1', card1: '#2f4155', appbar: '#2a394b', tile: '#3a4e66',
         dBg: '#0d131b', dCard: '#161e29', dLine: '#2a3646', dSunk: '#111821', dBar: '#18222e', dAccent: '#a9bbd1' },
    // storm data and roofs; no lawn, trees, fire, funding or water
    keep: (f) => !/^(climate\.json$|lawnmask-|solar-|pest-|house-|security-(?!widefield\b)|cwpp\.json$|hoa-communities\.json$)/.test(f),   /* house- (basement, walls): Pest's; moved- (last sale): every edition */
    permitKinds: ['roof', 'solar'],   /* the building permits this edition shows (2026-10-29, permitPack below) */
    money: false, extraRegions: 'roofing-commercial-towns.json',
    company: () => {
      const ex = JSON.parse(fs.readFileSync(path.join(REPO, 'traverse', 'app', 'company.example.json'), 'utf8'));
      delete ex._about; delete ex.colors;
      return Object.assign(ex, {
        email: '', site: 'traverseplatforms.com',
        // the weather this edition shows and pushes (Matthew 2026-10-06): storms with their hail size, wind and heat; no fire
        best: 'roof',   // best doors first: this trade's walking order (2026-10-07)
        alerts: withWinter(['Severe Thunderstorm Warning', 'Severe Thunderstorm Watch', 'Tornado Warning', 'High Wind Warning', 'High Wind Watch',
                 'Heat Advisory', 'Excessive Heat Warning', 'Extreme Heat Warning']),
        townGroups: coloradoGroups(),   /* was: ['north-douglas', 'cs-northeast', 'cs-southeast', 'security-widefield', 'fountain', 'thornton', 'centennial', 'erie', 'commerce-city', 'denver'] */   // the lawn towns and this edition's own best (2026-10-07, research/edition-towns-2026-10.md); 2026-10-10: the five Front Range hail towns measured (Denver after the packed side files and the lighter scorer)
        features: { quote: false, communities: false, firecheck: false, skiptrace: false, hail: true, roof: true, billing: true, billexempt: true },   // billexempt (2026-10-29): Traverse's own editions never go into setup mode or the past-due lock; client installs drop it (clients.cjs). billing on in Roofing first (Matthew 2026-10-13); Stripe LIVE since 2026-10-26
        card: { lawn: false, trees: false, fire: false, money: false, water: false, fc: false, hail: true, roof: true }
      });
    }
  },
  yards: {
    name: 'Traverse Lawn & Landscape', short: 'Lawn & Yard',   /* fits a phone's home-screen label (Matthew 2026-10-30: 'use lawn and yard') */ folder: 'ty-25604fff',   /* what customers read (Matthew 2026-10-30: Yards is "Lawn & Landscape"); the key, folder and files keep yards */
    api: 'traverse-yards', data: 'traverse-yards-data', priv: 'traverse-yards-private', cookie: 'tvy',
    store: 'tvyards.', storeApp: 'tvyards.app.', idb: 'tvyards-rounds', cache: 'tvyards-',
    blurb: 'Properties, phones and appointments for lawn and yard crews.',
    icon: '#2f7a3a',                                   // the kit's yards edition fill
    // field green
    c: { bar: '#1d4a26', deep: '#12321a', key: '#285c32', keyDown: '#33703f', barSoft: '#c7dcc9', accent: '#2f7a3a', moss: '#5f8f5a', mossInk: '#1d4a26',
         bg: '#f3f6f2', line: '#dbe3d9', sunk: '#e8eee6', card1: '#285c32', appbar: '#24552d', tile: '#2f6b39',
         dBg: '#0b130d', dCard: '#142019', dLine: '#26382b', dSunk: '#0f1a12', dBar: '#11301a', dAccent: '#9fd1a5' },
    // lawn, trees, fire, funding and water; none of the storm or roof layers
    keep: (f) => !/^(hail-|hailrep-|wind-|roof-|year-|material-|photo-|naip-|outline-|com-|solar-|pest-|house-|security-(?!widefield\b))/.test(f),   /* the town Security-Widefield is not the Security edition's data (2026-10-26) */
    permitKinds: ['pool', 'fence', 'deck', 'irr', 'land'],   /* yard work the departments record (2026-10-29): permit- files carry only these */
    money: true, extraRegions: null,
    company: () => ({
      name: 'Example Lawn & Land Co', short: 'Example Lawn', tagline: 'Lawn care and yard work',
      phone: '(555) 010-0000', email: '', site: 'traverseplatforms.com', appUrl: '',
      visit: 'yard walk', visitShort: 'Walk', logo: null,
      services: [['aeration', 'Aeration'], ['overseed', 'Overseeding'], ['mowing', 'Mowing plan'], ['cleanup', 'Yard cleanup'],
                 ['trees', 'Tree and shrub trimming'], ['fuel', 'Wildfire fuel reduction'], ['other', 'Other']],
      leadNeeds: ['Aeration', 'Lawn care plan', 'Yard cleanup', 'Trees or shrubs', 'Wildfire clearing', 'Question'],
      extraWork: [['thin', 'Thin or patchy lawn'], ['weeds', 'Weeds'], ['leaves', 'Leaves or debris'], ['shrubs', 'Overgrown shrubs'],
                  ['branches', 'Branches near the house'], ['fuel', 'Dry brush close to the house']],
      // storm and tornado warnings for the crew's safety, freeze and frost for the lawn, and fire weather + nearby wildfires for the fuel-reduction work (Matthew 2026-10-13: Yards still sells fire mitigation; reverses the 2026-10-06 'no fire alerts')
      best: 'yards',   // best doors first: this trade's walking order (2026-10-07)
      alerts: withWinter(['Severe Thunderstorm Warning', 'Tornado Warning', 'Freeze Watch', 'Freeze Warning', 'Hard Freeze Warning', 'Frost Advisory', 'Red Flag Warning', 'Fire Weather Watch', 'Fire Warning', 'Wildfires']),
      townGroups: coloradoGroups(),   /* was: ['north-douglas', 'thornton', 'erie', 'commerce-city', 'centennial', 'south-denver', 'englewood', 'walden', 'aurora'] */   // +Aurora 2026-10-12 (Matthew asked for it); +Walden 2026-10-12 (a Sixfold job's neighbourhood); +South Denver and Englewood 2026-10-12 (a Sixfold rep there);   // the lawn towns and this edition's own best (2026-10-07, research/edition-towns-2026-10.md); +4 towns with lawn and trees measured 2026-10-12 (research/markets/yards-markets-2026-10.md)
      features: { quote: false, communities: true, firecheck: true, skiptrace: false, hail: false, roof: false, billing: true, billexempt: true, measure: true },   // measure: the measure-only role (2026-11-21, Claire's hand lawn measures; set in the live company.json too, which the server owns). billing on in every edition (Matthew 2026-10-29: "Turn on billing for all them")
      card: { lawn: true, trees: true, fire: true, money: true, water: true, hail: false, roof: false },
      links: { googleReview: '' }
    })
  },
  solar: {
    name: 'TraverseSolar', short: 'Solar', folder: 'ts-016064fc',
    api: 'traverse-solar', data: 'traverse-solar-data', priv: 'traverse-solar-private', cookie: 'tvs',
    store: 'tvsolar.', storeApp: 'tvsolar.app.', idb: 'tvsolar-rounds', cache: 'tvsolar-',
    blurb: 'Properties, phones and appointments for solar sales teams.',
    icon: '#f2a900', iconInk: '#0f1b2d',              // the kit's solar edition: ink on amber
    // late sun: the edition amber, deepened to brown for the bar and sign-in
    c: { bar: '#3b2a07', deep: '#271c04', key: '#4d380c', keyDown: '#634810', barSoft: '#ecd9a8', accent: '#8f5e00', moss: '#b08a3a', mossInk: '#3b2a07',
         bg: '#f7f5ef', line: '#e6e0d1', sunk: '#efeadf', card1: '#4d380c', appbar: '#45320a', tile: '#5c4410',
         dBg: '#120e05', dCard: '#1d170b', dLine: '#3a2f18', dSunk: '#17120a', dBar: '#211906', dAccent: '#f2c14e' },
    // the roof and the sun; none of the storm, lawn, fire or commercial layers
    keep: (f) => !/^(climate\.json$|nri-|hail-|hailrep-|wind-|com-|lawnmask-|pest-|house-|security-(?!widefield\b)|cwpp\.json$|hoa-communities\.json$|roof-damage-defaults\.json$)/.test(f),
    permitKinds: ['roof', 'solar'],   /* existing panels and the last re-roof (2026-10-29) */
    hailMax: true,                    /* the roof's hail history as one line: hailmax-<town>.json, the largest stone per house, made from Roofing's hail-<town>.json */
    money: false, extraRegions: null,
    company: () => ({
      name: 'Example Solar Co', short: 'Example Solar', tagline: 'Solar and battery installs',
      phone: '(555) 010-0000', email: '', site: 'traverseplatforms.com', appUrl: '',
      visit: 'site survey', visitShort: 'Survey', logo: null,
      services: [['solar', 'Solar install'], ['battery', 'Battery backup'], ['ev', 'EV charger'], ['roof', 'Roof work before solar'], ['other', 'Other']],
      leadNeeds: ['Solar quote', 'Lower my bill', 'Battery backup', 'EV charger', 'Question'],
      extraWork: [['south', 'Roof faces south'], ['shade', 'Shade from trees'], ['oldroof', 'Roof looks near the end of its life'],
                  ['hassolar', 'Already has solar'], ['ev', 'Electric car in the driveway'], ['bill', 'Mentioned a high bill']],
      best: 'solar',   // best doors first: this trade's walking order (2026-10-07)
      alerts: withWinter(['Severe Thunderstorm Warning', 'Tornado Warning']),   // safety only (Matthew 2026-10-06); + winter and wind (2026-10-29)
      townGroups: coloradoGroups(),   /* was: ['north-douglas', 'arvada', 'centennial', 'thornton', 'cs-northeast', 'cs-southeast', 'security-widefield', 'fountain'] */   // the lawn towns and this edition's own best (2026-10-07, research/edition-towns-2026-10.md); 2026-10-10: the El Paso towns now measured for sun (Matthew: every relevant town in)
      features: { quote: false, communities: false, firecheck: false, skiptrace: false, hail: false, roof: true, solar: true, billing: true, billexempt: true },
      card: { lawn: false, trees: false, fire: false, money: false, water: false, fc: false, hail: false, roof: true, solar: true },
      links: { googleReview: '' }
    })
  },
  pest: {
    name: 'TraversePest', short: 'Pest', folder: 'tq-9cf8d9de',
    api: 'traverse-pest', data: 'traverse-pest-data', priv: 'traverse-pest-private', cookie: 'tvp',
    store: 'tvpest.', storeApp: 'tvpest.app.', idb: 'tvpest-rounds', cache: 'tvpest-',
    blurb: 'Properties, phones and appointments for pest control teams.',
    icon: '#7a3fa3',                                   // the kit's pest edition fill
    // dusk violet: the edition purple, deepened for the bar and sign-in
    c: { bar: '#3a1f52', deep: '#26133a', key: '#4c2a6b', keyDown: '#5f3786', barSoft: '#e2d3f0', accent: '#6a3594', moss: '#9a7ab8', mossInk: '#3a1f52',
         bg: '#f6f4f8', line: '#e2dce8', sunk: '#ede8f2', card1: '#4c2a6b', appbar: '#452664', tile: '#5f3786',
         dBg: '#100b15', dCard: '#1b1424', dLine: '#33283f', dSunk: '#150f1b', dBar: '#1e1229', dAccent: '#c9a6ea' },
    // the pest layers and trees near the house; none of the storm, roof, solar, lawn, fire or commercial layers
    keep: (f) => !/^(climate\.json$|nri-|hail-|hailrep-|wind-|roof-|year-|material-|photo-|naip-|outline-|com-|solar-|lawnmask-|security-(?!widefield\b)|cwpp\.json$|hoa-communities\.json$|roof-damage-defaults\.json$)/.test(f),
    permitKinds: ['new', 'add', 'pool', 'fence'],   /* new building, addition, pool, fence (2026-10-29) */
    money: false, extraRegions: null,
    company: () => ({
      name: 'Example Pest Co', short: 'Example Pest', tagline: 'Pest control for homes',
      phone: '(555) 010-0000', email: '', site: 'traverseplatforms.com', appUrl: '',
      visit: 'inspection', visitShort: 'Inspection', logo: null,
      services: [['quarterly', 'Quarterly pest plan'], ['onetime', 'One-time treatment'], ['mosquito', 'Mosquito service'], ['rodent', 'Rodent control'], ['termite', 'Termite inspection'], ['other', 'Other']],
      leadNeeds: ['Pest plan', 'Ants or spiders', 'Wasps', 'Mice or rodents', 'Mosquitoes', 'Question'],
      extraWork: [['wasps', 'Wasp nest seen'], ['ants', 'Ant trails'], ['spiders', 'Spiders or webs'], ['mice', 'Signs of mice'],
                  ['firewood', 'Firewood against the house'], ['water', 'Standing water'], ['otherco', 'Already has a pest company']],
      best: 'pest',   // best doors first: this trade's walking order (2026-10-07)
      alerts: withWinter(['Severe Thunderstorm Warning', 'Tornado Warning']),   // safety only (Matthew 2026-10-06); + winter and wind (2026-10-29)
      townGroups: coloradoGroups(),   /* was: ['north-douglas', 'windsor', 'erie', 'commerce-city'] */   // the lawn towns and this edition's own best (2026-10-07, research/edition-towns-2026-10.md)
      features: { quote: false, communities: false, firecheck: false, skiptrace: false, hail: false, roof: false, solar: false, pest: true, billing: true, billexempt: true },
      card: { lawn: false, trees: true, fire: false, money: false, water: false, fc: false, hail: false, roof: false, solar: false, pest: true },
      links: { googleReview: '' }
    })
  },
  security: {
    name: 'TraverseSecurity', short: 'Security', folder: 'tg-3b0b89e7',
    api: 'traverse-security', data: 'traverse-security-data', priv: 'traverse-security-private', cookie: 'tvg',
    store: 'tvsec.', storeApp: 'tvsec.app.', idb: 'tvsec-rounds', cache: 'tvsec-',
    blurb: 'Properties, phones and appointments for home security teams.',
    icon: '#1b6f7a',                                   // night teal (the brand kit has no security edition yet)
    c: { bar: '#123b44', deep: '#0b2a31', key: '#1a4d58', keyDown: '#22606d', barSoft: '#cfe6ea', accent: '#1b6f7a', moss: '#6a9ea6', mossInk: '#123b44',
         bg: '#f3f7f8', line: '#dbe6e8', sunk: '#e6eff1', card1: '#1a4d58', appbar: '#164550', tile: '#22606d',
         dBg: '#081315', dCard: '#101e21', dLine: '#233a3f', dSunk: '#0c181b', dBar: '#0d262b', dAccent: '#8fd0da' },
    // the security layers; none of the storm, roof, solar, pest, lawn, fire or commercial layers. security-lot-<town> (the lot facts,
    // 2026-10-29) rides on the security- prefix: kept here, and every other edition's security-(?!widefield) drops it
    keep: (f) => !/^(climate\.json$|nri-|hail-|hailrep-|wind-|roof-|year-|material-|photo-|naip-|outline-|com-|solar-|pest-|house-|lawnmask-|cwpp\.json$|hoa-communities\.json$|roof-damage-defaults\.json$)/.test(f),
    permitKinds: ['new', 'add', 'pool', 'fence'],   /* new building, addition, pool, fence (2026-10-29) */
    money: false, extraRegions: null,
    company: () => ({
      name: 'Example Security Co', short: 'Example Security', tagline: 'Home security and monitoring',
      phone: '(555) 010-0000', email: '', site: 'traverseplatforms.com', appUrl: '',
      visit: 'home consultation', visitShort: 'Consult', logo: null,
      services: [['monitoring', 'Monitored alarm'], ['cameras', 'Cameras'], ['doorbell', 'Video doorbell'], ['smart', 'Smart locks and lights'], ['other', 'Other']],
      leadNeeds: ['Alarm quote', 'Cameras', 'Video doorbell', 'Smart home', 'Question'],
      extraWork: [['nosystem', 'No visible system'], ['doorbell', 'Has a camera doorbell'], ['sign', 'Provider sign in the yard'],
                  ['otherco', 'Already has a provider'], ['dog', 'Dog at home'], ['newmove', 'Just moved in']],
      best: 'security',   // best doors first: this trade's walking order (2026-10-07)
      alerts: withWinter(['Severe Thunderstorm Warning', 'Tornado Warning']),   // safety only (Matthew 2026-10-06); + winter and wind (2026-10-29)
      townGroups: coloradoGroups(),   /* was: ['north-douglas', 'denver', 'cs-northeast', 'cs-southeast', 'cs-northwest', 'cs-southwest', 'boulder'] */   // the lawn towns and this edition's own best (2026-10-07, research/edition-towns-2026-10.md)
      features: { quote: false, communities: false, firecheck: false, skiptrace: false, hail: false, roof: false, solar: false, pest: false, security: true, billing: true, billexempt: true },
      card: { lawn: false, trees: false, fire: false, money: false, water: false, fc: false, hail: false, roof: false, solar: false, pest: false, security: true },
      links: { googleReview: '' }
    })
  }
};
/* the solar contract-exit proof of concept (2026-11-30, Matthew with Brandon: "build out a proof of concept with all the info we have now"):
   houses that already have solar, white-label under a made-up name until a client signs. What sets it apart is in ./solarexit.cjs, applied to
   this edition only (its page and API swaps, its door filter), so the other editions build as before. Admin-only (Matthew's super sign-in). */
const SX = require('./solarexit.cjs');
EDITIONS.solarexit = {
  name: 'Example Solar Exit Co', short: 'Solar Exit', folder: 'tx-5e1f0a3c',
  api: 'traverse-solarexit', data: 'traverse-solarexit-data', priv: 'traverse-solarexit-private', cookie: 'tvx',
  store: 'tvsx.', storeApp: 'tvsx.app.', idb: 'tvsx-rounds', cache: 'tvsx-',
  blurb: 'Homes with solar on record, for a solar review team.',
  icon: '#f2a900', iconInk: '#0f1b2d',
  c: EDITIONS.solar.c,
  keep: SX.keep,
  permitKinds: ['solar', 'installer'],   /* the solar permit (s, so) and the installer company on it (si) */
  solarOnly: true,                       /* doors with a solar permit only (SX.townPack) */
  keepName: true,                        /* the made-up company's name shows, not an edition name: white-label */
  noTemplate: true,                      /* no client template: a signed client gets its own build */
  pageSwaps: SX.pageSwaps, apiSwaps: SX.apiSwaps,
  money: false, extraRegions: null,
  company: () => ({
    name: 'Example Solar Exit Co', short: 'Solar Exit', tagline: 'Solar reviews for homeowners',
    phone: '(555) 010-0000', email: '', site: '', appUrl: '',
    visit: 'consultation', visitShort: 'Consult', logo: null,
    services: [['review', 'Solar review'], ['other', 'Other']],
    leadNeeds: ['Solar review', 'Question'],
    extraWork: [['panels', 'Panels seen on the roof'], ['nopanels', 'No panels seen'], ['talked', 'Talked to the owner'], ['newowner', 'New owner'], ['nosolicit', 'No soliciting sign']],
    best: null,   /* no door score: the TraverseSolar score marks houses WITH solar down, the opposite of this list */
    alerts: withWinter(['Severe Thunderstorm Warning', 'Tornado Warning']),   /* safety only, as TraverseSolar */
    townGroups: coloradoGroups(),
    features: { quote: false, communities: false, firecheck: false, skiptrace: false, hail: false, roof: true, solar: true, billing: true, billexempt: true },
    card: { lawn: false, trees: false, fire: false, money: false, water: false, fc: false, hail: false, roof: true, solar: true },
    links: { googleReview: '' }
  })
};
/* client installs (2026-10-08): one per signed company, from ./clients/<slug>.json (clients.cjs, new-client.cjs) */
const CLIENTS = require('./clients.cjs')(EDITIONS);

/* ---- building permits per trade (2026-10-29, data-pipeline/door-territory/permits/build-permits.mjs) ----
   One permit-<town>.json per town holds every kind the building department records; each edition keeps only the kinds it shows
   (E.permitKinds), so Yards never carries re-roofs and Roofing never carries fences. A door left with nothing is dropped, and a town
   whose source records none of the edition's kinds leaves the edition's permit-index.json (no "no permit since" line there). */
const PERMIT_KEY = { installer: ['si'], roof: ['r', 'm'], solar: ['s', 'so'], new: ['n'], add: ['a'], pool: ['pl'], fence: ['f'], deck: ['d'], irr: ['ir'], land: ['ld'] };
function permitPack(E, f, buf) {
  const kinds = E.permitKinds || [];
  if (!kinds.length) return null;
  const j = JSON.parse(buf.toString('utf8'));
  /* a file built before 2026-10-29 has no kinds: re-roof and solar only */
  const has = (k) => kinds.filter((x) => (k || ['roof', 'solar']).includes(x) || (x === 'installer' && (k || ['roof', 'solar']).includes('solar')));   /* installer (si, solarexit) rides with solar */
  if (f === 'permit-index.json') {
    const o = {};
    for (const [t, v] of Object.entries(j)) { const ks = has(v.kinds); if (ks.length) o[t] = Object.assign({}, v, { kinds: ks }); }
    return Buffer.from(JSON.stringify(o));
  }
  const ks = has(j.kinds); if (!ks.length) return null;
  const keys = new Set([].concat(...ks.map((k) => PERMIT_KEY[k] || [])));
  const doors = {};
  for (const [id, v0] of Object.entries(j.doors || {})) {
    const v = typeof v0 === 'string' ? JSON.parse(v0) : v0, o = {};
    for (const k of Object.keys(v)) if (keys.has(k)) o[k] = v[k];
    if (Object.keys(o).length) doors[id] = o;
  }
  return Buffer.from(JSON.stringify(Object.assign({}, j, { kinds: ks, doors, packed: undefined })));
}
/* the largest hail the radar estimated at each house, with its day: [day, inches] (hailmax-<town>.json, Solar's roof line) */
function hailMaxPack(f, p, regions) {
  const m = f.match(/^hail-(.+)\.json$/); if (!m || !regions.some((r) => r.key === m[1])) return null;
  const j = JSON.parse(fs.readFileSync(p, 'utf8')), doors = {};
  for (const [id, v0] of Object.entries(j.doors || {})) {
    const v = typeof v0 === 'string' ? JSON.parse(v0) : v0; let big = null;
    for (const x of Array.isArray(v) ? v : []) if (Array.isArray(x) && (!big || +x[1] > +big[1])) big = x;
    if (big) doors[id] = [String(big[0]).slice(0, 10), +big[1]];
  }
  return { name: 'hailmax-' + m[1] + '.json', buf: Buffer.from(JSON.stringify({ from: j.from || null, through: j.through || null, source: 'NOAA MRMS radar estimate (Roofing hail layer)', doors })) };
}

/* every swap is counted, so a change in the source fails the build instead of shipping half a rebrand */
function rep(s, from, to, want, what) {
  const n = s.split(from).length - 1;
  if (want !== undefined && n !== want) throw new Error((what || 'swap') + ': expected ' + want + ' of ' + JSON.stringify(from).slice(0, 80) + ', found ' + n);
  if (n === 0) throw new Error((what || 'swap') + ': not found ' + JSON.stringify(from).slice(0, 80));
  return s.split(from).join(to);
}
function write(rel, data) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}
const mark = (stroke, hole, end) => '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">'
  + '<polyline points="9,47 24,31 37,40 53,17" fill="none" stroke="' + stroke + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
  + [[9, 47], [24, 31], [37, 40]].map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="5.2" fill="' + hole + '" stroke="' + stroke + '" stroke-width="3.6"/>').join('')
  + '<circle cx="53" cy="17" r="8" fill="' + end + '"/></svg>';

/* ------------------------------------------------------------------ the page */
/* the face lift on the Traverse system (TR-29, 2026-10-22; mock-up claude.ai/artifact/Ak9Yhajc2ZKzUmyTtakU1D, Editions row): one navy bar and
   page for all five, the edition's own colour on the header strip and the icon tiles (E.icon), flag-orange action buttons */
const TRAV_FACE = { bar: '#13294b', deep: '#0c1c35', key: '#1e3a64', keyDown: '#284a7a', barSoft: '#c9d5e6', bg: '#f4f6f9', line: '#dce2ea', sunk: '#e9edf3',
  card1: '#1e3a64', appbar: '#183258', tile: '#244677', dBar: '#0f1f39', dBg: '#0b1220', dCard: '#131d2e', dLine: '#24324a', dSunk: '#0e1726' };
function page(E) {
  const c = Object.assign({}, E.c, TRAV_FACE);   /* the edition keeps its accent, moss and dark accent; the bar and page are the kit's */
  let html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');

  // the API and the phone's saved state
  html = rep(html, "'../api/rounds.php'", "'../api/" + E.api + "-rounds.php'", 1, 'api');
  html = html.replace(/'sixfold\.([a-zA-Z0-9.]+)'/g, "'" + E.store + "$1'").replace(/'doorapp\.([a-zA-Z0-9.]+)'/g, "'" + E.storeApp + "$1'");   // digits too (2026-10-19): 'sixfold.rounds.sat2' stopped the build
  html = rep(html, "indexedDB.open('sixfold-rounds'", "indexedDB.open('" + E.idb + "'", 1, 'indexeddb');
  html = rep(html, "'X-Sixfold-Offline'", "'X-Traverse-Offline'", 1, 'offline header');
  // the name sw.js keeps answers under: Cache Storage is shared by every install on the domain, so a sign-out here
  // must wipe this edition's copy, never Sixfold's 'rounds-api' (review 2026-10-06)
  html = rep(html, "var API_CACHE = 'rounds-api';", "var API_CACHE = '" + E.cache + "api';", 1, 'api cache name');
  if (/'(sixfold|doorapp)[.-]/.test(html)) throw new Error('a Sixfold storage key is left in the page');

  // the product's name (the client's name comes from company.json, as for every install)
  const ha = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');   /* Lawn & Landscape (2026-10-30) */
  html = rep(html, '<title>Sixfold Routes</title>', '<title>' + ha(E.name) + '</title>', 1, 'title');
  // the iPhone home-screen label (Safari reads this tag first); short, because the label is cut at about 12 letters
  html = rep(html, '<meta name="apple-mobile-web-app-title" content="Sixfold 365">', '<meta name="apple-mobile-web-app-title" content="' + ha(E.short) + '">', 1, 'home-screen label');
  html = rep(html, "document.title = c.short ? c.short + ' Routes' : 'Routes';   /* 2026-10-12 (Matthew): Sixfold Routes, not Door rounds */",
    "document.title = c.name || c.short || '" + E.name + "';", 1, 'doc title');   /* the company's name only (2026-10-30) */
  html = rep(html, "tile('button', 'door', 'Routes',", "tile('button', 'door', 'Properties',", 2, 'tile');   /* Properties, not Doors (2026-10-30, Matthew) */   /* 2 since 2026-10-29: the technician's own Routes tile (doors switched on) is renamed too */
  // sign-in: the client's mark and name stay on top; the product sits under them as a lockup
  html = rep(html, WHO_SRC, WHO_ED, 1, 'people');   /* Sixfold's people and suppliers out of the page (2026-10-30 audit) */
  html = rep(html, "inn.appendChild(q('div', 'sub', 'Routes'));", '', 1, 'signin sub');   /* the company's mark and name only (2026-10-30, Matthew: zero Traverse branding for clients; was the Traverse mark and the edition's name) */

  // colours hard-coded outside the tokens
  html = rep(html, '<meta name="theme-color" content="#2F5D2C">', '<meta name="theme-color" content="' + c.bar + '">', 1, 'theme-color');
  html = rep(html, 'linear-gradient(160deg,#2E3F37,#16201C);color:#EDE7DC', 'linear-gradient(160deg,' + c.card1 + ',' + c.bar + ');color:#ffffff', 1, 'addinfo');
  html = rep(html, "['#E4703A', '#F2A35E', '#8AA07A', '#EDE7DC', '#B84C15']", "['#d6400c', '#f2a900', '" + c.accent + "', '#ffffff', '" + c.bar + "']", 1, 'confetti');
  html = rep(html, "fillColor: '#E4703A'", "fillColor: '#d6400c'", undefined, 'map pin');   // every pin (2026-10-19: the lot preview has its own)
  html = rep(html, "color: '#16201C', weight: 3", "color: '#0f1b2d', weight: 3", 1, 'map ring');
  html = rep(html, '.legend i.c{background:transparent;border:2.5px solid #16201C', '.legend i.c{background:transparent;border:2.5px solid #0f1b2d', 1, 'legend');
  // Sixfold's dark greens, hard-coded in the bar, card and tile gradients
  html = rep(html, '#3A6B36', c.card1, 4, 'card gradients');
  html = rep(html, '#2A5427', c.appbar, 1, 'appbar gradient');
  html = rep(html, '#447A40', c.tile, 1, 'tile gradient');

  // the sign-in background: Sixfold's contour lines become a survey grid
  html = html.replace(/  :root\{--topo:url\("data:image\/svg\+xml,[^"]*"\)\}/, () => {
    let d = ''; for (let x = 0; x <= 560; x += 40) d += 'M' + x + ' 0V360'; for (let y = 0; y <= 360; y += 40) d += 'M0 ' + y + 'H560';
    const g = "<svg xmlns='http://www.w3.org/2000/svg' width='560' height='360'><path d='" + d + "' fill='none' stroke='%23ffffff' stroke-opacity='.06' stroke-width='1'/></svg>";
    return '  :root{--topo:url("data:image/svg+xml,' + g.replace(/</g, '%3C').replace(/>/g, '%3E') + '")}';
  });
  if (html.indexOf("stroke='%23EDE7DC'") >= 0) throw new Error('the contour background is still in');

  // the edition's tokens, after the app's own (same selectors, later wins); company.json colours still win over these
  /* dark contrast (2026-10-26, Matthew: "in door mode ... the outline of things need to be more apparent ... isnt blended together"):
     cards are lifted off the page (x1.18) and borders brightened, keeping each palette's hue, until a border is about 2:1 against a card
     (it was about 1.35:1). The palettes above stay as designed; this runs on every edition, the default one included. */
  const lum = (h) => h.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const lift = (h, f) => '#' + h.replace('#', '').match(/../g).map((x) => Math.min(255, Math.round(parseInt(x, 16) * f)).toString(16).padStart(2, '0')).join('');
  const dCardUp = lift(c.dCard, 1.18); let dLineUp = c.dLine;
  for (let f = 1.05; ratio(dLineUp, dCardUp) < 1.95 && f < 3; f += 0.05) dLineUp = lift(c.dLine, f);
  const dark = `--bg:${c.dBg}; --card:${dCardUp}; --ink:#e8edf5; --soft:#9aa8bc; --line:${dLineUp}; --sunk:${c.dSunk};
      --bar:${c.dBar}; --bar-soft:#c9d5e6; --act:#ff7a45; --on-act:#0b1220;
      --ember:${c.dEmber || '#ff7a45'}; --ember-ink:${c.dEmberInk || '#ff7a45'}; --on-ember:${c.dOnEmber || '#0b1220'}; --moss-ink:${c.dAccent};
      --go:#6fcf9b; --on-go:#06140c; --go-tint:#133324;
      --later:#e8b04f; --later-tint:#3a2c10; --miss:#a7b3c4; --miss-tint:#1c2638; --bad:#f0786a;
      --booked:#6fcf9b; --accent:${c.dAccent};
      --toast:#e8edf5; --toast-ink:#0f1b2d; --toast-link:#a8320a;
      --shadow:0 1px 2px rgba(0,0,0,.4), 0 10px 24px -12px rgba(0,0,0,.6);`;
  const tokens = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Familjen+Grotesk:wght@400;600;700&family=JetBrains+Mono:wght@500&display=swap">
<style id="traverse-tokens">
  /* ${E.name}: Traverse brand kit (claude.ai/artifact/QZ8aUZCLNXXeNc2Ns5KrkV), written by traverse/editions/build-editions.cjs */
  :root{
    --bg:${c.bg}; --card:${COMMON_BG['--card']}; --ink:${COMMON_BG['--ink']}; --soft:${COMMON_BG['--soft']}; --line:${c.line}; --sunk:${c.sunk};
    --bar:${c.bar}; --bar-ink:#ffffff; --bar-soft:${c.barSoft}; --bar-lift:rgba(255,255,255,.09); --bar-edge:rgba(255,255,255,.16);
    --ember:${c.ember || '#d6400c'}; --ember-ink:${c.emberInk || '#b83608'}; --on-ember:${c.onEmber || '#ffffff'}; --moss:${c.moss}; --moss-ink:${c.mossInk};
    --go:#1f7a4d; --on-go:#ffffff; --go-tint:#dcefe5;
    --later:#8a5a00; --later-tint:#f7ead0; --miss:#566476; --miss-tint:#e6eaf0; --bad:#b42318;
    --booked:#1f7a4d; --accent:${c.accent};
    --act:#d6400c; --on-act:#ffffff; --strip:${E.icon}; --mark-ink:#ffffff; --tile-bg:${E.icon}; --tile-ink:${E.iconInk || '#ffffff'};
    --toast:#0f1b2d; --toast-ink:#ffffff; --toast-link:#ff7a45;
    --shadow:0 1px 2px rgba(15,27,45,.06), 0 8px 22px -12px rgba(15,27,45,.24);
    --signin:${c.bar}; --signin-deep:${c.deep}; --signin-ink:#ffffff; --signin-soft:${c.barSoft}; --key:${c.key}; --key-down:${c.keyDown};
    --serif:"Familjen Grotesk","Atkinson Hyperlegible",system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
    --mono:"JetBrains Mono","Cascadia Mono",Consolas,ui-monospace,monospace;
  }
  @media (prefers-color-scheme: dark){
    :root:not([data-theme="light"]){
      ${dark}
    }
  }
  :root[data-theme="dark"]{
      ${dark}
  }
  .signin .tvlock{display:inline-flex;align-items:center;gap:8px;font-family:var(--serif);font-weight:600;font-size:15px;letter-spacing:-.005em;text-transform:none;color:var(--signin-soft)}
  .signin .tvlock svg{width:22px;height:22px}
</style>
</head>`;
  html = rep(html, '\n</head>', '\n' + tokens, 1, 'head');   // the page's own, on its line (2026-10-19: a printed receipt carries '</style></head><body>' in a string)
  html = rep(html, '<meta name="viewport"', '<meta name="robots" content="noindex, nofollow">\n<meta name="viewport"', 1, 'robots');
  if (E.pageSwaps) html = E.pageSwaps(html, rep);   /* an edition's own (solarexit, 2026-11-30) */
  // last, after every swap and check above has seen the source as written: comments, whitespace and local names out of the
  // copy that ships (2026-10-09, speed: 820 KB -> 570 KB, 226 KB -> 164 KB gzipped). The source keeps its record.
  const min = minifyPage(html);
  // a client must never find Sixfold in its page source (2026-10-12: a Spanish dictionary key slipped through)
  const left = min.match(/.{0,40}Sixfold.{0,20}/g);
  if (left) throw new Error("Sixfold is left in the page: " + left.join(" | "));
  const left365 = min.match(/.{0,40}365 Aeration.{0,20}/g);   /* nor 365's name (TR-29, 2026-10-22: an office header fell back to it) */
  if (left365) throw new Error("365 Aeration is left in the page: " + left365.join(" | "));
  const leftWho = min.match(PEOPLE_RE);   /* nor its people and suppliers (2026-10-30 audit: "Jen", "Brad's SiteOne receipt" in every edition's source) */
  if (leftWho) throw new Error("Sixfold's people are left in the page: " + leftWho.join(" | "));
  return min;
}
/* Sixfold 365's people and suppliers (the page's WHO table, 2026-10-30): the editions get plain words in its place. Those strings only draw on
   Sixfold's own screens (CO.a365), so the words never show; they keep the names out of the page a client can view the source of. ClickUp
   stays where it is named as a product a client might sync from (Sync from another system). */
const WHO_SRC = "var WHO = { jen: 'Jen', brad: 'Brad', brandon: 'Brandon', bryce: 'Bryce', siteone: 'SiteOne', clickup: 'ClickUp' };";
const WHO_ED = "var WHO = { jen: 'the office', brad: 'the crew', brandon: 'the owner', bryce: 'the supplier', siteone: 'the supplier', clickup: 'the old system' };";
const PEOPLE_RE = /.{0,40}\b(?:Jen|Brandon|Brad|Bryce|SiteOne|Nneka|Cai)\b.{0,20}/g;
const PEOPLE_WORD = /\b(?:Jen|Brandon|Brad|Bryce|SiteOne|Nneka|Cai)\b/;   /* the same names, for a plain test (no /g: its lastIndex would carry over) */

/* ---------------------------------------------------------- Spanish dictionary */
/* beside the page since 2026-10-27 (code review item 7b), so the page's own swaps and its Sixfold check no longer see it: entries
   naming Sixfold or 365 Aeration are left out here (the page used to drop "Sixfold Routes"), and the same check runs on the file */
function spanish() {
  const d = JSON.parse(fs.readFileSync(path.join(APP, 'es.json'), 'utf8')), out = {};
  for (const k of Object.keys(d)) if (!/Sixfold|365 Aeration/.test(k + d[k]) && !PEOPLE_WORD.test(k + d[k])) out[k] = d[k];   /* nor entries naming its people (2026-10-30) */
  const s = JSON.stringify(out);
  if (/Sixfold|365 Aeration/.test(s) || PEOPLE_WORD.test(s)) throw new Error('Sixfold is left in es.json');
  return s;
}

/* ------------------------------------------------------------- offline worker */
function worker(E) {
  let sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  sw = sw.replace(/const SHELL_V = 'rounds-shell-([^']+)';/, (m, v) => "const SHELL_V = '" + E.cache + 'shell-' + v + "';");
  sw = rep(sw, "const API = 'rounds-api';", "const API = '" + E.cache + "api';", 1, 'sw api cache');
  // every install shares one origin's Cache Storage: only ever clear our own (the prefixes don't overlap)
  sw = rep(sw, "const OURS = 'rounds-';", "const OURS = '" + E.cache + "';", 1, 'sw cleanup');
  sw = rep(sw, '\\/api\\/rounds\\.php', '\\/api\\/' + E.api.replace(/-/g, '\\-') + '-rounds\\.php', 1, 'sw keep');
  sw = rep(sw, '../api/rounds.php', '../api/' + E.api + '-rounds.php', 2, 'sw push');
  sw = sw.split('X-Sixfold-').join('X-Traverse-');
  if (sw.indexOf("'" + E.cache + 'shell-') < 0) throw new Error('sw shell name not swapped');
  return sw;
}

/* ------------------------------------------------------------------- the API */
function api(E, name) {
  let s = fs.readFileSync(path.join(SRC, 'api', name), 'utf8');
  s = s.split('sixfold-data').join(E.data).split('sixfold-private').join(E.priv)
    .split('filename="sixfold-').join('filename="' + E.api + '-')   /* the download's name only. The nightly copies are sixfold-backup-<day>.json.gz in every install's folder (tools/nightly-backup.php), so the list and the fetch keep that name (review 2026-11-29: renamed here, an edition's Backups screen found none of its 31 nightly copies) */
    .split('SIXFOLD_SKIPTRACE').join(E.api.toUpperCase().replace(/-/g, '_') + '_SKIPTRACE')
    .split('SIXFOLD_SMS').join(E.api.toUpperCase().replace(/-/g, '_') + '_SMS')
    .split('SIXFOLD_BILLING').join(E.api.toUpperCase().replace(/-/g, '_') + '_BILLING');
  return s;
}
/* the install's API files, named for it: rounds (the API itself) and the four it requires */
function apiFiles(E) {
  let r = api(E, 'rounds.php');
  r = rep(r, "const COOKIE     = 'sfr';", "const COOKIE     = '" + E.cookie + "';", 1, 'cookie');
  r = rep(r, "const APP_DIR = 'summit-de59ae83';", "const APP_DIR = '" + E.folder + "';", 1, 'app dir');   /* the quote and sign pages' address (2026-10-27, TR-33) */
  // the codes file's fallback beside the API (a local checkout) is named per install: public_html/api/rounds-codes.php is
  // Sixfold's changeover copy, and an edition whose private folder was missing would otherwise sign Sixfold's codes in
  // and share its session key (review 2026-10-06)
  r = rep(r, "__DIR__ . '/rounds-codes.php'", "__DIR__ . '/" + E.api + "-rounds-codes.php'", 1, 'codes fallback');
  r = rep(r, "require_once __DIR__ . '/skiptrace.php';", "require_once __DIR__ . '/" + E.api + "-skiptrace.php';", 1, 'require skiptrace');
  r = rep(r, "require_once __DIR__ . '/webpush.php';", "require_once __DIR__ . '/" + E.api + "-webpush.php';", 1, 'require webpush');
  r = rep(r, "require_once __DIR__ . '/sms.php';", "require_once __DIR__ . '/" + E.api + "-sms.php';", 1, 'require sms');
  r = rep(r, "require_once __DIR__ . '/billing.php';", "require_once __DIR__ . '/" + E.api + "-billing.php';", 1, 'require billing');
  if (E.apiSwaps) r = E.apiSwaps(r, rep);   /* an edition's own (solarexit, 2026-11-30) */
  for (const bad of ['sixfold-data', 'sixfold-private', "'sfr'"]) if (r.indexOf(bad) >= 0) throw new Error('API still names ' + bad);
  const st = api(E, 'skiptrace.php');
  if (st.indexOf('sixfold-private') >= 0) throw new Error('skiptrace still names sixfold-private');
  const sm = api(E, 'sms.php'); if (sm.indexOf('sixfold-private') >= 0) throw new Error('sms still names sixfold-private');
  const bl = api(E, 'billing.php'); if (bl.indexOf('sixfold-private') >= 0) throw new Error('billing still names sixfold-private');
  return { rounds: r, skiptrace: st, webpush: api(E, 'webpush.php'), sms: sm, billing: bl };
}

/* ---------------------------------------------------------- client templates (2026-10-29)
   Matthew: a company pays on the website and is using its own install within minutes, nothing manual. The server makes that install
   itself (public_html/api/traverse-clients-lib.php, tcProvision), from its edition: these templates are the edition's page, offline worker,
   quote and sign pages and API files, built by the same code as the edition but with placeholder names where a client install's own go.
   The server swaps each placeholder for the client's names (tcRender) and never has to take the edition's built copy apart:
     czzzzzzzz / CZZZZZZZZ   the client's id ('c' + 8 hex), in its API, data and private folder names, storage keys, caches, env vars
     cqqqq                   its session cookie        qq-qqqqqq   its page folder
   They go to traverse-shared/client-templates/<edition>/ with every deploy (traverse/ops/deploy-app.sh), which then remakes every client's
   copies from them (traverse-tools/clients.php regen), so a fix to the app reaches every client install the moment it reaches the edition.
   edition.json names the edition's own folders: the provisioning copies its icons and manifest and links its door data. */
const TPL = { cid: 'czzzzzzzz', cookie: 'cqqqq', folder: 'qq-qqqqqq' };
function clientTemplate(key) {
  const E = EDITIONS[key];
  const T = Object.assign({}, E, { name: 'Sign in', short: 'App', folder: TPL.folder,   /* a client's page names no edition: the company's name arrives with company.json (2026-10-30) */ api: 'traverse-' + TPL.cid, data: 'traverse-' + TPL.cid + '-data', priv: 'traverse-' + TPL.cid + '-private',
    cookie: TPL.cookie, store: 'tv' + TPL.cid + '.', storeApp: 'tv' + TPL.cid + '.app.', idb: 'tv' + TPL.cid + '-rounds', cache: 'tv' + TPL.cid + '-' });
  const dir = path.join('client-templates', key), pg = page(T);
  write(path.join(dir, 'index.html'), pg);
  write(path.join(dir, 'version.txt'), buildStamp(pg) + '\n');
  write(path.join(dir, 'sw.js'), worker(T));
  for (const p of ['q.html', 'sign.html']) write(path.join(dir, p), rep(fs.readFileSync(path.join(APP, p), 'utf8'), "'../api/rounds.php'", "'../api/" + T.api + "-rounds.php'", 1, p + ' api'));
  for (const [k, s] of Object.entries(apiFiles(T))) write(path.join(dir, 'api-' + k + '.php'), s);
  /* every placeholder must have landed, and nothing of the edition's own names may be left where a client's go */
  const all = fs.readdirSync(path.join(OUT, dir)).map((f) => fs.readFileSync(path.join(OUT, dir, f), 'utf8')).join('\n');
  for (const ph of [TPL.cid, TPL.cookie, TPL.folder, TPL.cid.toUpperCase()]) if (all.indexOf(ph) < 0) throw new Error(key + ' template: placeholder ' + ph + ' missing');
  if (all.indexOf("'../api/" + E.api + "-rounds.php'") >= 0 || all.indexOf("const COOKIE     = '" + E.cookie + "'") >= 0) throw new Error(key + ' template: the edition\'s own API or cookie is left in it');
  write(path.join(dir, 'edition.json'), JSON.stringify({ key, name: E.name, short: E.short, folder: E.folder, api: E.api, data: E.data, priv: E.priv,
    cookie: E.cookie, placeholders: TPL, built: new Date().toISOString() }, null, 2) + '\n');
}
const CODE_ONLY = process.env.TRAVERSE_CODE_ONLY === '1';   /* pages, APIs and client templates only: no door data, codes, icons or packs (tests, quick deploys) */
/* the zip maker: Windows' own bsdtar; elsewhere (the cloud J.A.R.V.I.S. machine, 2026-11-19) bsdtar from libarchive-tools. GNU tar cannot write zips. */
function zipTar() { return process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'bsdtar'; }

/* ------------------------------------------------------------------ one edition */
async function build(key) {
  const E = EDITIONS[key];
  const app = path.join('public_html', E.folder);
  const pg = page(E); write(path.join(app, 'index.html'), pg);
  write(path.join(app, 'version.txt'), buildStamp(pg) + '\n');   /* the build's stamp, goes up with the page (2026-10-22) */
  write(path.join(app, 'sw.js'), worker(E));
  write(path.join(app, 'es.json'), spanish());
  write(path.join(app, 'manifest.json'), JSON.stringify({
    name: E.name, short_name: E.short, description: E.blurb,
    start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
    background_color: E.c.deep, theme_color: E.c.bar,
    icons: [
      { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }, null, 2) + '\n');
  /* the customer's quote and agreement pages (2026-10-27, TR-33): the company's own q.html and sign.html beside its app, talking to its own API */
  for (const pg of ['q.html', 'sign.html']) write(path.join(app, pg), rep(fs.readFileSync(path.join(APP, pg), 'utf8'), "'../api/rounds.php'", "'../api/" + E.api + "-rounds.php'", 1, pg + ' api'));
  write(path.join(app, '.htaccess'), fs.readFileSync(path.join(APP, '.htaccess'), 'utf8')
    .replace('<IfModule mod_headers.c>', '<IfModule mod_headers.c>\nHeader set X-Robots-Tag "noindex, nofollow"'));

  for (const [k, s] of Object.entries(apiFiles(E))) write(path.join('public_html', 'api', E.api + '-' + k + '.php'), s);
  if (CODE_ONLY) { console.log(key + ': page and API only (TRAVERSE_CODE_ONLY)'); return; }

  // The data: towns and the per-door layers this edition uses. Never Sixfold's own business: its company file and
  // training lessons, or the docs folder (only its funding and water sheets, for Yards, with Sixfold's review link out).
  const rounds = path.join(OUT, E.data, 'rounds');
  fs.rmSync(rounds, { recursive: true, force: true });
  const money = JSON.parse(fs.readFileSync(path.join(DATA, 'docs', 'money.json'), 'utf8'));
  let copied = 0, bytes = 0;
  /* the towns this edition does not show (2026-10-07): a town in a group its company.json townGroups does not list. Its door file
     and its side files (hail-, roof-, outline- ... -<town>.json) stay out of the pack, and it leaves the edition's index. */
  const groupsShown = (E.company().townGroups || []);
  const allRegions = JSON.parse(fs.readFileSync(path.join(DATA, 'index.json'), 'utf8')).regions
    .concat(E.extraRegions ? JSON.parse(fs.readFileSync(path.join(__dirname, E.extraRegions), 'utf8')).regions : []);
  /* a market install (clients.cjs market, 2026-10-11) shows its market's towns and no others, grouped or not */
  const notHere = new Set(allRegions.filter((r) => E.marketGroup ? r.group !== E.marketGroup : (r.group && !groupsShown.includes(r.group))).map((r) => r.key));
  /* solarexit (2026-11-30): only the towns whose permit source records solar, and in them only the doors with a solar permit */
  const solarIds = {}, sxTown = {};
  if (E.solarOnly) {
    const pi = JSON.parse(fs.readFileSync(path.join(DATA, 'permit-index.json'), 'utf8'));
    for (const [t, v] of Object.entries(pi)) {
      if (!(v.kinds || ['roof', 'solar']).includes('solar') || !fs.existsSync(path.join(DATA, 'permit-' + t + '.json'))) continue;
      const pd = JSON.parse(fs.readFileSync(path.join(DATA, 'permit-' + t + '.json'), 'utf8')).doors || {};
      const ids = new Set(Object.entries(pd).filter(([, v0]) => (typeof v0 === 'string' ? JSON.parse(v0) : v0).s).map(([id]) => id));
      if (ids.size) solarIds[t] = ids;
    }
    for (const r of allRegions) if (!solarIds[r.key]) notHere.add(r.key);
  }
  /* metro groups come from the metro configs themselves, not the index: an index built before a metro existed let
     wind-storms-dfw.json into Roofing's pack (caught locally 2026-10-11, never uploaded) */
  const METROS = path.join(__dirname, '..', 'data-pipeline', 'door-territory', 'metros');
  const metroGroups = fs.readdirSync(METROS).filter((f) => /^[a-z0-9-]+\.json$/.test(f))
    .map((f) => JSON.parse(fs.readFileSync(path.join(METROS, f), 'utf8'))).filter((m) => m.key && Array.isArray(m.towns)).map((m) => m.group || m.key);
  const metroGroupsHidden = new Set(metroGroups.concat(allRegions.filter((r) => r.metro).map((r) => r.group)).filter((g) => !groupsShown.includes(g)));
  /* the town a data file belongs to: the file is the town itself, or <kind>-<town>.json. Matched against EVERY town, longest key
     first, so a town whose key ends another town's key (say "springs" against "com-springs") never claims the other's files
     (review 2026-10-07). Returns the town only when this edition does not show it. */
  const keysLongestFirst = allRegions.map((r) => r.key).sort((a, b) => b.length - a.length);
  const townOfFile = (f) => {
    const b = f.replace(/\.json$/, '');
    const k = keysLongestFirst.find((key) => b === key || b.endsWith('-' + key));
    return k && notHere.has(k) ? k : null;
  };
  for (const f of fs.readdirSync(DATA)) {
    const p = path.join(DATA, f);
    /* Solar's hail line (2026-10-29): hailmax-<town>.json made from Roofing's hail-<town>.json, which Solar does not carry itself */
    if (E.hailMax && !E.marketGroup && /^hail-/.test(f) && !townOfFile(f)) {
      const hm = hailMaxPack(f, p, allRegions);
      if (hm) { write(path.join(E.data, 'rounds', hm.name), hm.buf); copied++; bytes += hm.buf.length; }
    }
    if (!fs.statSync(p).isFile() || !f.endsWith('.json') || f === 'company.json' || f === 'training.json' || /^(regions-cache-|best-)/.test(f) || !E.keep(f)) continue;   /* the server's kept answers: each install makes its own (Fable 2026-10-09) */
    if (townOfFile(f)) continue;
    /* a market install: its towns' files, the index, the damage thresholds (national), and the market's own storm lists under the
       names the server reads (hail-storms-dfw.json -> hail-storms.json). Nothing statewide from Colorado: storms, HOAs, climate ... */
    let outName = f;
    if (E.marketGroup) {
      const b0 = f.replace(/.json$/, ''), k0 = keysLongestFirst.find((key) => b0 === key || b0.endsWith('-' + key));
      const ms = f.match(/^(hail-storms|hail-paths|wind-storms)-([a-z0-9-]+).json$/);
      if (ms && ms[2] === E.marketGroup) outName = ms[1] + '.json';
      else if (!(k0 && !notHere.has(k0)) && f !== 'index.json' && f !== 'roof-damage-defaults.json') continue;
    }
    /* a metro's own files (2026-10-11: hail-storms-dfw.json, wind-storms-dfw.json ...) only where the edition shows that metro */
    { const mg = f.match(/-([a-z0-9]+)\.json$/); if (mg && metroGroupsHidden.has(mg[1])) continue; }
    let buf = fs.readFileSync(p);
    /* solarexit: a town's door file keeps only its solar-permit doors (SX.townPack); its counts go into the index below */
    if (E.solarOnly && solarIds[f.replace(/\.json$/, '')]) {
      const tp = SX.townPack(buf, solarIds[f.replace(/\.json$/, '')]);
      if (!tp) continue;
      sxTown[f.replace(/\.json$/, '')] = tp; buf = tp.buf;
    }
    /* and its per-door side files keep only those doors (roof, solar, photo ... -<town>.json): a tenth of the size */
    { const sm = E.solarOnly && f.match(/^([a-z]+)-(.+)\.json$/);
      if (sm && solarIds[sm[2]]) { const j = JSON.parse(buf.toString('utf8')); if (j && j.doors && typeof j.doors === 'object' && !Array.isArray(j.doors)) { const keepIds = solarIds[sm[2]], o = {}; for (const id of Object.keys(j.doors)) if (keepIds.has(id)) o[id] = j.doors[id]; j.doors = o; buf = Buffer.from(JSON.stringify(j)); } } }
    if (f === 'index.json') {
      const idx = JSON.parse(buf.toString('utf8'));
      idx.regions = idx.regions.filter((r) => !notHere.has(r.key));
      if (E.extraRegions) idx.regions = idx.regions.concat(JSON.parse(fs.readFileSync(path.join(__dirname, E.extraRegions), 'utf8')).regions);
      // the API reads each town's county from docs/money.json; write it into the edition's own index too
      for (const reg of idx.regions) if (!reg.county && money.counties[reg.key]) reg.county = money.counties[reg.key];
      /* the towns added since money.json was written (2026-10-26, all Colorado towns): the county the assessor table checked for each town
         (data-pipeline/door-territory/assessor/town-county.json, five doors per town against the state parcel map); a town over two
         counties takes the first */
      const TC = JSON.parse(fs.readFileSync(path.join(REPO, 'traverse', 'data-pipeline', 'door-territory', 'assessor', 'town-county.json'), 'utf8'));
      for (const reg of idx.regions) if (!reg.county && Array.isArray(TC[reg.key]) && TC[reg.key][0]) reg.county = String(TC[reg.key][0]).toLowerCase().replace(/[^a-z]/g, '');
      if (E.solarOnly) for (const reg of idx.regions) {   /* the counts are the solar doors' (the town files are packed before or after this one: count here) */
        const tp = sxTown[reg.key] || SX.townPack(fs.readFileSync(path.join(DATA, reg.key + '.json')), solarIds[reg.key]);
        if (tp) { reg.doors = tp.doors; reg.areas = tp.areas; reg.occ = tp.occ; }
      }
      const missing = idx.regions.filter((reg) => !reg.county).map((reg) => reg.key);
      if (missing.length) throw new Error('towns with no county: ' + missing.join(' '));
      buf = Buffer.from(JSON.stringify(idx));
    }
    /* packed side files (2026-10-10, memory): each door's entry as JSON text, so the server holds 40,000 strings instead of
       hundreds of thousands of small arrays when it reads a big town's file whole (Roofing with Denver needed 256-384 MB to build its
       towns answer). loadSide() and the best-doors scorer unpack only the doors they keep. Hail stays as it is: the storm job rewrites
       it in place; census is read raw. */
    /* building permits per trade (2026-10-29): each edition's permit files carry only the kinds it shows */
    if (/^permit-/.test(f)) { buf = permitPack(E, f, buf); if (!buf) continue; }
    const PACK = /^(wind|roof|year|permit|solar|pest|material|naip|outline|photo|house)-(.+)\.json$/;
    const pm = f.match(PACK);
    if (pm && allRegions.some((r) => r.key === pm[2])) {
      const j = JSON.parse(buf.toString('utf8'));
      if (j && j.doors && typeof j.doors === 'object' && !Array.isArray(j.doors) && !j.packed) {
        for (const id of Object.keys(j.doors)) j.doors[id] = JSON.stringify(j.doors[id]);
        j.packed = 1;
        buf = Buffer.from(JSON.stringify(j));
      }
    }
    write(path.join(E.data, 'rounds', outName), buf);
    copied++; bytes += buf.length;
  }
  /* a market install's own lot lines (18 Nov 2026, Houston): the county outlines packed by metros/build-lot-files.mjs, for its own towns only,
     into <data>/rounds/lots/ (rounds.php ownLot). Colorado editions have no market and get nothing here. */
  if (E.marketGroup) {
    const LD = path.join(METROS, 'out', 'lots'), lx = path.join(LD, 'index.json');
    if (fs.existsSync(lx)) {
      const ix = JSON.parse(fs.readFileSync(lx, 'utf8')), towns = {};
      for (const r of allRegions) {
        const n = !notHere.has(r.key) && ix.towns && ix.towns[r.key]; if (!n) continue;
        towns[r.key] = n;
        for (let i = 0; i < n; i++) { const b = fs.readFileSync(path.join(LD, `${r.key}-${i}.json.gz`)); write(path.join(E.data, 'rounds', 'lots', `${r.key}-${i}.json.gz`), b); copied++; bytes += b.length; }
      }
      if (Object.keys(towns).length) write(path.join(E.data, 'rounds', 'lots', 'index.json'), JSON.stringify(Object.assign({}, ix, { towns })));
    }
  }
  if (E.money) {
    const m = JSON.parse(JSON.stringify(money));
    m.links = { googleReview: '' };
    m.footer = String(m.footer || '').replace(/\s*Sources and the fact-check log:[^"]*$/, '').trim();
    write(path.join(E.data, 'rounds', 'docs', 'money.json'), JSON.stringify(m, null, 1));
  }
  const co = E.company();
  co.features = Object.assign({}, co.features, { crew: true, company: true });
  /* features.costs (Your costs, 2026-10-29, Matthew: "testable by Matthew before clients see it") is deliberately NOT set here yet: the
     screen and the staff-only margin line show only to Traverse's own sign-in (super) until it is. Add costs: true here (or to one
     edition's features above) when it is ready for clients. */
  if (!E.client && !E.keepName) { co.name = E.name; co.short = E.name; }   /* the edition's own name, TraverseRoofing and so on, not the example company's (Matthew 2026-10-08); a client install keeps its own */   /* crew codes see the whole card; the Company screen (2026-10-08) */
  co.appUrl = (E.host || 'https://traverseplatforms.com') + '/' + E.folder + '/';   /* 2026-10-09: the apps moved from sixfoldcolorado.com to Traverse's own hosting */   /* a client install may live elsewhere (clients.cjs) */
  write(path.join(E.data, 'rounds', 'company.json'), JSON.stringify(co, null, 2) + '\n');

  // sign-in codes, made once per edition
  const codes = path.join(OUT, E.priv, 'rounds-codes.php');
  if (!fs.existsSync(codes)) {
    const pin = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    write(path.join(E.priv, 'rounds-codes.php'), `<?php
/* Sign-in codes for ${E.name} (made by build-editions.cjs ${new Date().toISOString().slice(0, 10)}).
   Upload to ${E.priv}/ BESIDE public_html, never inside it. Not in git. Add people from the app's
   Accounts screen; this file only needs the first admin. Shape: traverse/app/api/rounds-codes.example.php */
return [
    'session_key' => '${crypto.randomBytes(32).toString('hex')}',
    'session_days' => 45,
    'people' => [
        '${pin}' => ['Matthew Sharpe', 'super'],   // Traverse's own sign-in: a super admin (2026-10-11); the client's admins are added in the app
    ],
];
`);
    console.log(key + ': made ' + E.priv + '/rounds-codes.php (open it to read your admin code)');
  }

  // icons: the edition's fill from the brand kit, in the shared app-icon design (2026-10-21, Matthew: 'Improve the looks of the mobile app icon across the board')
  const sharp = require(path.join(REPO, 'node_modules', 'sharp'));
  await require('./app-icon.cjs').writeAppIcons(sharp, path.join(OUT, app), { fill: E.icon, ink: E.iconInk || '#ffffff' });

  // upload packs, one per destination (bsdtar writes forward-slash zips; Compress-Archive's backslash paths don't extract on the host)
  const up = path.join(OUT, 'upload', key);
  fs.rmSync(up, { recursive: true, force: true }); fs.mkdirSync(up, { recursive: true });
  const tar = zipTar();
  execFileSync(tar, ['-a', '-c', '-f', path.join(up, '1-extract-in-HOME-beside-public_html--' + E.data + '.zip'), '-C', OUT, E.data]);
  execFileSync(tar, ['-a', '-c', '-f', path.join(up, '4-extract-in-public_html--app-' + E.folder + '.zip'), '-C', path.join(OUT, 'public_html'), E.folder]);
  console.log(key + ': built ' + E.folder + ' - data files ' + copied + ', ' + (bytes / 1048576).toFixed(1) + ' MB; packs in ' + path.relative(REPO, up));
}

/* Sixfold mirrors Yards (Matthew 2026-10-12: "Yards and Sixfold should reflect each other ... the Colorado Yards app branded in their
   brand"): every Colorado town group Yards shows goes into Sixfold's own company.json (app/data/rounds), on every build. Sixfold's
   services, lists, tools and brand stay its own. Metro groups (outside Colorado) never go to Sixfold. */
function syncSixfoldTowns() {
  const metroDir = path.join(__dirname, '..', 'data-pipeline', 'door-territory', 'metros');
  const metro = fs.readdirSync(metroDir).filter((x) => /^[a-z0-9-]+.json$/.test(x)).map((x) => { const m = JSON.parse(fs.readFileSync(path.join(metroDir, x), 'utf8')); return m.group || m.key; });
  const want = (EDITIONS.yards.company().townGroups || []).filter((g) => !metro.includes(g));
  const cf = path.join(DATA, 'company.json'); const raw = fs.readFileSync(cf, 'utf8'); const co = JSON.parse(raw);
  if (JSON.stringify(co.townGroups || []) === JSON.stringify(want)) return;
  const line = '  "townGroups": ' + JSON.stringify(want).replace(/,/g, ', ') + ',';
  /* one line, swapped in place or put before "best", so the rest of the file keeps its layout */
  const lines = raw.split('\n'); const at = lines.findIndex((l) => l.startsWith('  "townGroups":'));
  if (at >= 0) lines[at] = line; else lines.splice(Math.max(1, lines.findIndex((l) => l.startsWith('  "best":'))), 0, line);
  const next = lines.join('\n');
  JSON.parse(next);   /* still valid JSON, or nothing is written */
  fs.writeFileSync(cf, next);
  console.log('Sixfold: town groups now ' + want.join(', ') + ' (as Yards)');
}
/* ------------------------------------------------------------ the practice copy (2026-11-02)
   Matthew: "do the practice copy ... so i can add other people to the practice copy because my goal is to make sure others can log in and test
   it and give their input". Sixfold 365 as it is (its look, a365, every screen), as a separate install beside it: its own page folder, API files,
   data and private folders, cookie and phone storage, so nothing of it touches Sixfold's. rounds.php's PRACTICE switch is true in its API only:
   nothing leaves the server (emails, texts, alerts, Square, Stripe, outside systems), and what would have is logged (practice-sends.log). It is NOT
   in EDITIONS: no client template, no push-alerts.sh line, and its API name (sixfold-practice-*) matches none of the scheduled jobs' globs
   (traverse*-rounds.php, traverse-c*-data), so no cron job ever runs for it. Out: dist/practice/, laid out like the server. Its towns are copied
   on the server from sixfold-data by traverse/ops/practice-towns.php (read-only there); the made-up customers by traverse/ops/practice-seed.mjs.
   Upload: bash traverse/ops/deploy-practice.sh. */
const PRACTICE_ED = { name: 'Sixfold 365 Practice', short: 'Practice', folder: 'practice-5dbe8f',
  api: 'sixfold-practice', data: 'sixfold-practice-data', priv: 'sixfold-practice-private', cookie: 'sfp',
  store: 'sfpractice.', storeApp: 'sfpractice.app.', idb: 'sfpractice-rounds', cache: 'sfpractice-' };
const PRACTICE_LIBS = ['mail-oauth-lib', 'care-lib', 'eod-lib', 'fb-leads-lib', 'jobber-lib', 'mailtrack-lib'];   /* its own copies, so the shared ones are never its */
const PRACTICE_STRIP = '<div style="position:sticky;top:0;z-index:99;padding:7px 12px;background:#7a3c00;color:#fff;font:700 13px/1.3 system-ui,sans-serif;text-align:center">Practice copy: nothing here is real and nothing is sent.</div>';
function practicePage(E) {
  let html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  html = rep(html, "'../api/rounds.php'", "'../api/" + E.api + "-rounds.php'", 1, 'practice api');
  html = html.replace(/'sixfold\.([a-zA-Z0-9.]+)'/g, "'" + E.store + "$1'").replace(/'doorapp\.([a-zA-Z0-9.]+)'/g, "'" + E.storeApp + "$1'");
  html = rep(html, "indexedDB.open('sixfold-rounds'", "indexedDB.open('" + E.idb + "'", 1, 'practice indexeddb');
  html = rep(html, "'X-Sixfold-Offline'", "'X-Traverse-Offline'", 1, 'practice offline header');   /* worker() names it so */
  html = rep(html, "var API_CACHE = 'rounds-api';", "var API_CACHE = '" + E.cache + "api';", 1, 'practice api cache');
  if (/'(sixfold|doorapp)[.-]/.test(html)) throw new Error('practice: a Sixfold storage key is left in the page');
  html = rep(html, '<title>Sixfold Routes</title>', '<title>Practice · Sixfold 365</title>', 1, 'practice title');
  html = rep(html, '<meta name="apple-mobile-web-app-title" content="Sixfold 365">', '<meta name="apple-mobile-web-app-title" content="Practice">', 1, 'practice home-screen label');
  html = rep(html, "document.title = c.short ? c.short + ' Routes' : 'Routes';", "document.title = 'Practice · ' + (c.short ? c.short + ' Routes' : 'Routes');", 1, 'practice doc title');
  html = rep(html, '<meta name="viewport"', '<meta name="robots" content="noindex, nofollow">\n<meta name="viewport"', 1, 'practice robots');
  return minifyPage(html);
}
function practiceApi(E) {
  const f = apiFiles(E);
  let r = rep(f.rounds, 'const PRACTICE = false;', 'const PRACTICE = true;', 1, 'practice switch');
  for (const lib of PRACTICE_LIBS) r = rep(r, "__DIR__ . '/" + lib + ".php'", "__DIR__ . '/" + E.api + '-' + lib + ".php'", 2, 'practice require ' + lib);
  /* the old website-lead mail (api/config.php + smtp.php beside Sixfold's API): never the practice copy's, and its flush is off there anyway */
  r = rep(r, "__DIR__ . '/config.php'", "__DIR__ . '/" + E.api + "-config.php'", 1, 'practice web-lead config');
  r = rep(r, "__DIR__ . '/smtp.php'", "__DIR__ . '/" + E.api + "-smtp.php'", 2, 'practice web-lead smtp');
  const out = { rounds: r, skiptrace: f.skiptrace, webpush: f.webpush, sms: f.sms, billing: f.billing };
  /* the libraries load each other (fb-leads-lib and jobber-lib load mail-oauth-lib): their own copies too, or a shared one is loaded beside the
     practice one and PHP stops on the second declaration (found live 2026-11-02, a local copy has no shared files beside it) */
  for (const lib of PRACTICE_LIBS) { let s = api(E, lib + '.php'); for (const o of PRACTICE_LIBS) s = s.split("__DIR__ . '/" + o + ".php'").join("__DIR__ . '/" + E.api + '-' + o + ".php'"); out[lib] = s; }
  for (const [k, s] of Object.entries(out)) for (const bad of ['sixfold-data', 'sixfold-private']) if (s.indexOf(bad) >= 0) throw new Error('practice ' + k + ' still names ' + bad);
  /* every file it loads beside itself is its own, but the client-install library (read-only use: tcGeocode, the clients list) */
  for (const [k, s] of Object.entries(out)) for (const m of s.matchAll(/__DIR__ \. '\/([a-z0-9-]+\.php)'/g)) if (!m[1].startsWith(E.api + '-') && m[1] !== 'traverse-clients-lib.php') throw new Error('practice ' + k + ' loads the shared ' + m[1]);
  if (r.indexOf('const PRACTICE = true;') < 0 || r.indexOf('const PRACTICE = false;') >= 0) throw new Error('practice switch not on');
  return out;
}
/* six-digit codes nobody would guess: no digit three times, no run of three (123, 987) */
function practiceCode(used) {
  for (;;) {
    const c = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    const counts = {}; for (const d of c) counts[d] = (counts[d] || 0) + 1;
    if (Object.values(counts).some((n) => n > 2) || used.has(c)) continue;
    let run = false; for (let i = 0; i + 2 < 6; i++) { const a = +c[i], b = +c[i + 1], d = +c[i + 2]; if ((b - a === 1 && d - b === 1) || (a - b === 1 && b - d === 1)) run = true; }
    if (run) continue;
    used.add(c); return c;
  }
}
/* who signs in to the practice copy at the start (2026-11-02): Matthew and Lance as admins, Practice Check for the live checks, and one of each
   other role so a tester can see that person's screens. More testers: Accounts in the app. */
const PRACTICE_PEOPLE = [['Matthew Sharpe', 'admin'], ['Lance', 'admin'], ['Practice Check', 'admin'], ['Office Tester', 'office'], ['Crew Tester', 'crew'], ['Quote Tester', 'quote']];
async function buildPractice() {
  const E = PRACTICE_ED, base = 'practice', app = path.join(base, 'public_html', E.folder);
  const pg = practicePage(E); write(path.join(app, 'index.html'), pg);
  write(path.join(app, 'version.txt'), buildStamp(pg) + '\n');
  write(path.join(app, 'sw.js'), worker(E));
  write(path.join(app, 'es.json'), fs.readFileSync(path.join(APP, 'es.json')));   /* Sixfold's own words, as Sixfold's page has them */
  const man = JSON.parse(fs.readFileSync(path.join(APP, 'manifest.json'), 'utf8'));
  write(path.join(app, 'manifest.json'), JSON.stringify(Object.assign(man, { name: E.name, short_name: E.short, description: 'The practice copy of Sixfold 365: nothing here is real and nothing is sent.' }), null, 2) + '\n');
  for (const f of fs.readdirSync(APP)) if (/\.png$/.test(f)) write(path.join(app, f), fs.readFileSync(path.join(APP, f)));
  for (const p of ['q.html', 'sign.html']) {
    let s = rep(fs.readFileSync(path.join(APP, p), 'utf8'), "'../api/rounds.php'", "'../api/" + E.api + "-rounds.php'", 1, 'practice ' + p + ' api');
    s = rep(s, '<body>', '<body>' + PRACTICE_STRIP, 1, 'practice ' + p + ' strip');
    write(path.join(app, p), s.replace('<head>', '<head>\n<meta name="robots" content="noindex, nofollow">'));
  }
  /* where a made-up Square pay link goes (rounds.php practiceSquare) */
  write(path.join(app, 'practice-pay.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Practice payment</title>'
    + '<style>body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f3efe6;color:#1b211e}main{max-width:460px;margin:12vh auto;padding:24px;background:#fff;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,.08)}h1{font-size:22px;margin:0 0 8px}b{color:#7a3c00}</style></head><body>' + PRACTICE_STRIP
    + '<main><h1>This is where the customer would pay</h1><p id="amt"></p><p>In the real app this link opens Square\'s payment page. In the practice copy <b>nothing was charged</b> and no card was asked for.</p><p>Close this tab to go back.</p></main>'
    + '<script>var a=+(new URLSearchParams(location.search).get("amt")||0);if(a)document.getElementById("amt").textContent="Amount: $"+(a/100).toFixed(2);</script></body></html>\n');
  write(path.join(app, '.htaccess'), fs.readFileSync(path.join(APP, '.htaccess'), 'utf8').replace('<IfModule mod_headers.c>', '<IfModule mod_headers.c>\nHeader set X-Robots-Tag "noindex, nofollow"'));
  for (const [k, s] of Object.entries(practiceApi(E))) write(path.join(base, 'public_html', 'api', E.api + '-' + k + '.php'), s);
  if (CODE_ONLY) { console.log('practice: page and API only (TRAVERSE_CODE_ONLY)'); return; }   /* 2026-11-19: no settings or sign-in codes made (the cloud machine has neither) */
  /* its settings: Sixfold's own (editions/practice-company.json, taken from live 2026-11-02 with a made-up phone and email), at its own address;
     emails2.json on, so the follow-up and deposit reminders run (and are logged) */
  const co = JSON.parse(fs.readFileSync(path.join(__dirname, 'practice-company.json'), 'utf8')); delete co._about;
  co.appUrl = 'https://traverseplatforms.com/' + E.folder + '/';
  write(path.join(base, E.data, 'rounds', 'company.json'), JSON.stringify(co, null, 2) + '\n');
  write(path.join(base, E.data, 'rounds', 'emails2.json'), JSON.stringify({ on: true, by: 'practice copy', at: Math.floor(Date.now() / 1000) }) + '\n');
  /* the sign-in codes, made once: the file for the server, and the same codes for Matthew in ~/.ssh/practice-codes.txt (never printed) */
  const codes = path.join(OUT, base, E.priv, 'rounds-codes.php');
  const codesTxt = path.join(process.env.USERPROFILE || process.env.HOME, '.ssh', 'practice-codes.txt');
  if (!fs.existsSync(codes) && fs.existsSync(codesTxt) && !process.env.PRACTICE_NEW_CODES) throw new Error('practice: ' + codesTxt + ' exists but ' + codes + ' does not; copy the codes file back (or set PRACTICE_NEW_CODES=1 to make new ones for everyone)');
  if (!fs.existsSync(codes)) {
    const used = new Set(), rows = PRACTICE_PEOPLE.map(([n, r]) => [n, r, practiceCode(used)]);
    write(path.join(base, E.priv, 'rounds-codes.php'), '<?php\n/* Sign-in codes for the practice copy of Sixfold 365 (made by build-editions.cjs ' + new Date().toISOString().slice(0, 10) + ').\n'
      + '   Lives in ' + E.priv + '/ BESIDE public_html, never inside it. Not in git. Add testers from the app\'s Accounts screen. */\nreturn [\n'
      + "    'session_key' => '" + crypto.randomBytes(32).toString('hex') + "',\n    'session_days' => 45,\n    'people' => [\n"
      + rows.map(([n, r, c]) => "        '" + c + "' => ['" + n + "', '" + r + "'],\n").join('') + '    ],\n];\n');
    const home = process.env.USERPROFILE || process.env.HOME;
    fs.mkdirSync(path.join(home, '.ssh'), { recursive: true });
    fs.writeFileSync(path.join(home, '.ssh', 'practice-codes.txt'), rows.map(([n, r, c]) => n + '\t' + r + '\t' + c).join('\n') + '\n');
    console.log('practice: made ' + E.priv + '/rounds-codes.php and ~/.ssh/practice-codes.txt (' + rows.length + ' sign-ins; open the file to read them)');
  }
  console.log('practice: built ' + E.folder + ' (page, API, settings) in ' + path.relative(REPO, path.join(OUT, base)));
}

(async () => {
  if (process.argv[2] === 'practice') { await buildPractice(); return; }
  if (!CODE_ONLY) syncSixfoldTowns();
  const only = process.argv[2];
  if (only && !EDITIONS[only]) throw new Error('no edition "' + only + '" (roofing, yards, solar, pest, security, practice, or c-<client> from editions/clients/)');
  fs.rmSync(path.join(OUT, 'upload', '1-extract-in-HOME-beside-public_html--traverse-data.zip'), { force: true });   // the single-edition packs of the first build
  fs.rmSync(path.join(OUT, 'upload', '4-extract-in-public_html--app-tr-cb2e8587.zip'), { force: true });
  for (const k of only ? [only] : Object.keys(EDITIONS)) { await build(k); if (!EDITIONS[k].client && !EDITIONS[k].noTemplate) clientTemplate(k); }   /* + the client templates (2026-10-29) */
  if (!only) await buildPractice();   /* the practice copy keeps step with every full build (2026-11-02) */
  tools();
})().catch((e) => { console.error(e); process.exit(1); });

/* ------------------------------------------------------------- scheduled jobs (2026-10-07)
   traverse-tools/, beside public_html like Sixfold's sixfold-tools/: the app's own command-line tools, unchanged, plus
   push-alerts.sh, which runs the phone alerts once per edition (one cron job for all five). Each edition pushes only the warnings
   its company.json "alerts" names, to its own phones; the key and phone list stay in its own private folder. */
function tools() {
  const dir = path.join(OUT, 'traverse-tools');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (const f of ['push-alerts.php', 'storm-update.php', 'crm-sync.php']) fs.copyFileSync(path.join(SRC, 'tools', f), path.join(dir, f));
  fs.copyFileSync(path.join(SRC, 'tools', 'fb-leads.php'), path.join(dir, 'fb-leads.php'));   /* Facebook lead ads every 5 minutes (2026-10-30) */
  fs.copyFileSync(path.join(SRC, 'tools', 'clients-cli.php'), path.join(dir, 'clients.php'));   /* client installs made on the server (2026-10-29): regen, relink, list */
  const apis = Object.keys(EDITIONS).map((k) => EDITIONS[k].api + '-rounds.php');
  const sh = [
    '#!/bin/sh',
    '# Traverse phone alerts: each edition\'s new warnings to the phones that turned alerts on, every 5 minutes.',
    '# SiteGround cron job (the same path style as Sixfold\'s push-alerts job, with traverse-tools in place of sixfold-tools):',
    '#   */5 * * * *   sh /home/<account>/www/<site>/traverse-tools/push-alerts.sh',
    '# Prints only when something was pushed. Add --dry-run to see what would go, to how many phones, without sending.',
    'D=$(cd "$(dirname "$0")" && pwd)',
    'PHP=${PHP:-php}',
    '# + every client install made on the server (2026-10-29): public_html/api/traverse-c<8 hex>-rounds.php',
    'CL=$(cd "$D/../public_html/api" && ls traverse-c[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]-rounds.php 2>/dev/null)',
    'for a in ' + apis.join(' ') + ' $CL; do',
    '  [ -f "$D/../public_html/api/$a" ] || continue',
    '  "$PHP" "$D/push-alerts.php" --api="$a" "$@"',
    '  case " $* " in *" --dry-run "*) ;; *) "$PHP" "$D/crm-sync.php" --api="$a" ;; esac   # booked doors to JobNimbus, where connected (2026-10-08); never in a dry run',
    '  case " $* " in *" --dry-run "*) ;; *) "$PHP" "$D/fb-leads.php" --api="$a" ;; esac   # Facebook lead ads into the Pipeline, where connected (2026-10-30); never in a dry run',
    '  case " $* " in *" --dry-run "*) ;; *) "$PHP" "$D/crm-sync.php" --api="$a" --pull ;; esac   # Sync from another system: sheets and CRMs in, where turned on (2026-10-30)',
    'done',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'push-alerts.sh'), sh);
  const up = path.join(OUT, 'upload', 'tools');
  fs.rmSync(up, { recursive: true, force: true }); fs.mkdirSync(up, { recursive: true });
  const tar = zipTar();
  execFileSync(tar, ['-a', '-c', '-f', path.join(up, '1-extract-in-HOME-beside-public_html--traverse-tools.zip'), '-C', OUT, 'traverse-tools']);
  console.log('tools: traverse-tools (push-alerts.sh for ' + apis.length + ' editions, storm-update.php); pack in ' + path.relative(REPO, up));
}
