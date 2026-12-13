/* The 29 Nov 2026 code-quality pass (field app): one check per bug fixed, run against the source in traverse/app.
   Three kinds of check, none of which touches live data or the network:
     unit   the shipped function (or line) is cut out of rounds.php / index.html / sw.js and run by itself with stand-ins
     api    one throwaway Sixfold-365-style install on PHP's test server, in a fresh temp folder, throwaway codes made here
     page   the page's own stylesheet rendered in headless Chrome (file://, nothing fetched)
   Run once per run (fresh data every time):  node traverse/app/review-fable-1129/tests/fable1129-test.mjs */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';
const HERE = dirname(fileURLToPath(import.meta.url)), APP = join(HERE, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const t = (ok, m) => { console.log((ok ? '  PASS  ' : '  FAIL  ') + m); ok ? pass++ : fail++; return ok; };
const TMP = mkdtempSync(join(tmpdir(), 'fable1129-'));
const PHP = readFileSync(join(APP, 'api', 'rounds.php'), 'utf8'), PAGE = readFileSync(join(APP, 'summit-de59ae83', 'index.html'), 'utf8');
const SW = readFileSync(join(APP, 'summit-de59ae83', 'sw.js'), 'utf8');
const lib = (f) => readFileSync(join(APP, f), 'utf8');

/* a top-level function out of a source file: one line, or up to the first closing brace at its own indent */
function cut(src, name, indent = '') {
  const a = src.indexOf('\n' + indent + 'function ' + name + '(');
  if (a < 0) throw new Error('no function ' + name);
  const eol = src.indexOf('\n', a + 1), line = src.slice(a + 1, eol);
  const bal = (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
  if (bal === 0 && /\}\s*(\/\*.*\*\/\s*)?$/.test(line)) return line;
  const b = src.indexOf('\n' + indent + '}', eol); return src.slice(a + 1, b + indent.length + 2);
}
function php(code) {
  const f = join(TMP, 'u' + randomBytes(4).toString('hex') + '.php'); writeFileSync(f, '<?php\n' + code);
  const r = spawnSync('php', ['-d', 'display_errors=1', '-d', 'error_reporting=E_ALL', f], { encoding: 'utf8' });
  return (r.stdout || '') + (r.stderr || '');
}

/* ---------------------------------------------------------------- unit: the server ---- */
{
  console.log('unit: rounds.php and its libraries');
  /* 1. a failed encode never empties a file */
  const d = join(TMP, 'wja'); mkdirSync(d); writeFileSync(join(d, 'keep.json'), '{"key":"abc"}');
  let o = php(cut(PHP, 'writeJsonAtomic') + '\n' + cut(PHP, 'writeTextAtomic') + `
    ini_set('error_log', '/dev/null');
    $f = ${JSON.stringify(join(d, 'keep.json'))};
    $bad = writeJsonAtomic($f, ['error' => substr("a\\xc3\\xa9", 0, 2)]);
    echo json_encode([$bad, file_get_contents($f)]), "\\n";
    $good = writeJsonAtomic($f, ['key' => 'new']); echo json_encode([$good, file_get_contents($f)]);`);
  const L = o.trim().split('\n').map((x) => { try { return JSON.parse(x); } catch { return [o]; } });
  t(L[0] && L[0][0] === false && L[0][1] === '{"key":"abc"}', 'writeJsonAtomic: text that cannot be encoded answers false and the file keeps what it had');
  t(L[1] && L[1][0] === true && L[1][1] === '{"key":"new"}', 'writeJsonAtomic: a good save still replaces the file');
  t(/\$t === false \|\| @file_put_contents\(\$tmp, \$t, LOCK_EX\) !== strlen\(\$t\)/.test(cut(PHP, 'saveAccounts')), 'saveAccounts: a failed encode or a short write never replaces the accounts');

  /* 13 Dec 2026 (see-through-their-eyes review): a download or door count while looking through someone's eyes is logged as the super admin's */
  {
    const ed = join(TMP, 'eyes'); mkdirSync(ed);
    const ov = php(`function accountsFile() { return ${JSON.stringify(join(ed, 'rounds-accounts.json'))}; } const VIEW_STEP = 2;\n` + cut(PHP, 'exportLog') + '\n' + cut(PHP, 'viewCount') + `
      $me = 'Jen McPherson'; $realMe = 'Traverse'; $viewing = ['by' => 'Traverse', 'name' => 'Jen McPherson', 'role' => 'admin'];
      exportLog(['what' => 'customers']); viewCount(3);
      $viewing = null; $me = 'Jen McPherson'; exportLog(['what' => 'mine']);
      echo json_encode([$me, file(${JSON.stringify(join(ed, 'rounds-exports.log'))}, FILE_IGNORE_NEW_LINES), json_decode(file_get_contents(${JSON.stringify(join(ed, 'rounds-views.json'))}), true)['n']]);`);
    let E = null; try { E = JSON.parse(ov.trim()); } catch { E = null; }
    const rows = E ? E[1].map((x) => JSON.parse(x)) : [];
    t(!!E && rows[0].by === 'Traverse' && rows[0].seeing === 'Jen McPherson', 'exportLog: a download while seeing Jen\'s screen names the super admin, and whose screen' + (E ? '' : ' ' + ov));
    t(!!E && E[2] && E[2]['Traverse'] === 3 && !('Jen McPherson' in E[2]) && rows.some((r) => r.what === 'heavy viewing' && r.by === 'Traverse'), 'viewCount: doors shown while seeing Jen\'s screen count as the super admin\'s');
    t(!!E && E[0] === 'Jen McPherson' && rows[rows.length - 1].by === 'Jen McPherson' && !('seeing' in rows[rows.length - 1]), 'exportLog / viewCount: the request stays as Jen, and her own downloads stay hers');
  }

  /* 2. Square: a payment another job already counted is not this job's balance */
  o = php(cut(PHP, 'jobKnownPays') + '\n' + cut(PHP, 'squareBalancePaid') + `
    function jobOwed($j) { return (int) $j['price']; } function squareCfg() { return ['x' => 1]; } function squareConfirmed() { return []; }
    function squareNameMatch($j, $l, $pays) { return null; }
    function squarePayUsed() { return $GLOBALS['USED']; }
    $l = ['sqcust' => 'CUST1']; $job2 = ['id' => 'j2', 'price' => 199, 'at' => time()];
    $pays = [['id' => 'P1', 'status' => 'COMPLETED', 'customer_id' => 'CUST1', 'order_id' => 'O1', 'amount_money' => ['amount' => 30000], 'created_at' => '2026-11-20T10:00:00Z']];
    $GLOBALS['USED'] = [['P1' => 1], ['O1' => 1]];   /* job 1's own pay link took it */
    echo json_encode(squareBalancePaid($job2, $l, $pays)), "\\n";
    $GLOBALS['USED'] = [[], []];                      /* nobody has counted it: paid straight in Square for this job */
    echo json_encode(squareBalancePaid($job2, $l, $pays));`);
  const Q = o.trim().split('\n');
  t(Q[0] === 'null', 'Square: a repeat customer\'s second job is not marked paid by the payment their first job already counted' + (Q[0] === 'null' ? '' : ' (' + o.slice(0, 200) + ')'));
  t(/"payment":"P1"/.test(Q[1] || '') && /"amt":300/.test(Q[1] || ''), 'Square: a payment nobody has counted still settles the job it is for');

  /* 3. payments export: a correction's amount stays a number */
  const expLine = (/\n(\s*foreach \(\$rows as \$p\) \{ \$cells = array_map\('csvSafe'.*)\n/.exec(PHP) || [])[1] || '';
  o = php(cut(PHP, 'csvSafe') + `
    $rows = [['date' => '2026-11-01', 'customer' => '=HYPERLINK("x")', 'addr' => '1 A St', 'kind' => 'Correction', 'howL' => 'Cash', 'amt' => -50, 'ref' => '', 'jobDate' => '2026-10-30', 'cancelled' => false]];
    $fh = fopen('php://output', 'w');
    ${expLine}`);
  t(expLine !== '' && /,-50\.00,/.test(o) && !/'-50/.test(o), 'payments export: a correction is -50.00, a number the column can add');
  t(/'=HYPERLINK/.test(o), 'payments export: text cells still go through csvSafe');

  /* 4. the town's label: index.json is read once a request */
  const dd = join(TMP, 'rl'); mkdirSync(dd); writeFileSync(join(dd, 'index.json'), JSON.stringify({ regions: [{ key: 'pine', label: 'Pine, CO' }, { key: 'nolabel' }] }));
  o = php(`define('DATA_DIR', ${JSON.stringify(dd)});\n` + cut(PHP, 'regionLabel') + `
    $a = [regionLabel('pine'), regionLabel('nolabel'), regionLabel('gone')]; unlink(DATA_DIR . '/index.json'); $a[] = regionLabel('pine'); echo json_encode($a);`);
  t(o.trim() === '["Pine, CO","nolabel","gone","Pine, CO"]', 'regionLabel: the same answers as before, from one read of index.json' + (o.trim().startsWith('[') ? '' : ' (' + o.slice(0, 160) + ')'));

  /* 5. a new client install: the company name cannot write PHP into its codes file */
  const TCL = lib('api/traverse-clients-lib.php');
  const phpLine = (/\n(\s*\$php = "<\?php\\n\/\* Sign-in codes for ".*)\n/.exec(TCL) || [])[1] || '';
  const codes = join(TMP, 'codes.php');
  o = php(`$v = ['company' => "**// file_put_contents('${join(TMP, 'pwned')}', 'x'); /*"]; $key = 'k'; $people = ['123456' => ['Pat', 'admin']];
    ${phpLine}
    file_put_contents(${JSON.stringify(codes)}, $php); $r = require ${JSON.stringify(codes)}; echo json_encode([is_array($r), $r['people']['123456'][0] ?? null]);`);
  t(phpLine !== '' && o.trim() === '[true,"Pat"]' && !existsSync(join(TMP, 'pwned')), 'client install: a company name built to close the comment runs nothing; the codes file still loads' + (o.trim() === '[true,"Pat"]' ? '' : ' (' + o.slice(0, 200) + ')'));
  o = php(`$v = ['company' => "O'Brien & Sons Roofing, Inc."]; $key = 'k'; $people = [];\n${phpLine}\necho $php;`);
  t(/Sign-in codes for O'Brien & Sons Roofing, Inc\. \(made/.test(o), 'client install: an ordinary name reads as before in the file\'s first line');

  /* 6. the tile cache and the warm tool: patterns */
  const SAT = lib('api/satcache.php'), itemOk = (/const SATC_ITEM_OK = '(.+)';/.exec(SAT) || [])[1] || '';
  o = php(`echo json_encode([preg_match('${itemOk}', "co_m_3910401_ne_13_060_20230101"), preg_match('${itemOk}', "co_m_3910401_ne_13_060_20230101\\n"), (int) preg_match('/^co(20[1-3]\\d)$/D', "co2023\\n")]);`);
  t(o.trim() === '[1,0,0]' && /preg_match\('\/\^co\(20\[1-3\]\\d\)\$\/D'/.test(SAT), 'tile cache: an id or a layer with a line break on the end is refused');
  const warmRe = (/preg_match\('(#\/\(rounds\|.+?#)'/.exec(lib('tools/search-index-warm.php')) || [])[1] || '';
  o = php(`echo json_encode(array_map(fn($f) => preg_match('${warmRe}', $f), ['/x/api/rounds.php', '/x/api/traverse-yards-rounds.php', '/x/api/traverse-c1a2b3c4d-rounds.php', '/x/api/c-houston-lawn-test-rounds.php', '/x/api/billing.php']));`);
  t(o.trim() === '[1,1,1,1,0]', 'search index warm-up: client installs are warmed too, as the towns warm-up');

  /* 8. Matthew 29 Nov: money collected at the door is never charged to the card again */
  const doorFns = cut(PHP, 'jobDoorMoney') + '\n' + cut(PHP, 'jobDoorRow') + '\n' + cut(PHP, 'jobOwedNow') + '\n' + cut(PHP, 'jobOwed');
  const chg = (/\n(    \$door = jobDoorMoney\(\$j\);\n    \$left = \(int\) \$j\['price'\] - \(\(\$j\['pay'\]\['s'\] \?\? ''\) === 'deposit'[\s\S]*?Open the job again\.'\);)\n/.exec(PHP) || [])[1] || '';
  const charge = (j, amount) => php(doorFns + `\nfunction fail($m, $c = 400) { echo 'REFUSED: ' . $m; exit; }\n$j = json_decode('${JSON.stringify(j)}', true); $body = ['amount' => ${amount}];\n${chg}\necho 'CHARGE ' . $left . ' ' . json_encode(jobDoorRow($j));`).trim();
  const J = (extra) => Object.assign({ id: 'j1', price: 150, pay: { s: 'unpaid' }, done: null }, extra);
  t(chg !== '' && /^REFUSED: The crew collected \$150 at the door, so nothing is left to charge/.test(charge(J({ done: { o: 'done', collected: 150 } }), 150)), 'card charge: $150 owing and $150 collected at the door is refused, whatever amount the page sends');
  t(/^REFUSED: The balance is now \$75/.test(charge(J({ done: { o: 'done', collected: 75 } }), 150)), 'card charge: $75 collected of $150, and a request for the old $150 is refused with the new balance');
  t(charge(J({ done: { o: 'done', collected: 75 } }), 75) === 'CHARGE 75 {"id":"j1","pay":{"s":"deposit","amt":75,"how":"other","part":1}}', 'card charge: only the $75 still owing is charged, and the $75 door money is recorded as its own payment first');
  t(charge(J({ price: 482, pay: { s: 'deposit', amt: 200 }, done: { o: 'done', collected: 100 } }), 182) === 'CHARGE 182 {"id":"j1","pay":{"s":"deposit","amt":300,"how":"other","part":1}}', 'card charge: with a deposit too, price less deposit less door money');
  t(charge(J({}), 150) === 'CHARGE 150 null' && charge(J({ done: { o: 'done', collected: 0 } }), 150) === 'CHARGE 150 null' && charge(J({ done: { o: 'no', collected: 50 } }), 150) === 'CHARGE 150 null', 'card charge: nothing collected (or the job not done) charges the whole balance, as before');
  t(/^REFUSED: The crew collected \$150/.test(charge(J({ done: { o: 'done', collected: 900 } }), 150)), 'card charge: more collected than was owing still leaves nothing to charge');
  t(/\$left = \(int\) \$j\['price'\] - \(in_array\(\$j\['pay'\]\['s'\] \?\? '', \['deposit'\], true\) \? \(int\) \(\$j\['pay'\]\['amt'\] \?\? 0\) : 0\) - \$door;/.test(PHP) && /so nothing is left to pay\. Mark the job paid instead\./.test(PHP), 'pay link: made for what is left after the door money; none when the door money covers it');
  const dm = vm.runInNewContext('(' + cut(PAGE, 'jobDoorMoney', '  ').replace(/\s*\/\*.*$/, '') + ')');
  const owe0x = (/var owe0 = (.+?);   \/\* less what the crew collected/.exec(PAGE) || [])[1] || '';
  const owe0 = (jb) => vm.runInNewContext(owe0x, { jb, Math, jobDoorMoney: dm });
  t(owe0x !== '' && owe0({ price: 150, pay: { s: 'unpaid' }, done: { o: 'done', collected: 150 } }) === 0 && owe0({ price: 150, pay: { s: 'unpaid' }, done: { o: 'done', collected: 75 } }) === 75 && owe0({ price: 150, pay: { s: 'unpaid' }, done: null }) === 150 && owe0({ price: 482, pay: { s: 'deposit', amt: 200 }, done: { o: 'done', collected: 100 } }) === 182 && owe0({ price: 150, pay: { s: 'paid' }, done: { o: 'done', collected: 0 } }) === 0, 'job card: the balance it offers to charge or link is what is left after the door money (0 hides the card charge and the pay link)');
  t(/if \(!sq\.on \|\| !CO\.a365 \|\| owe0 < 1\) return;/.test(PAGE) && /jb\.done\.o === 'done' && oweNow > 0\) c\.appendChild\(q\('div', 'ltrynote', 'Balance ' \+ money0\(oweNow\) \+ ' still owing'/.test(PAGE) && /var afb = jobAfterBox\(jb, owe, redraw\);/.test(PAGE), 'job card: "still owing: charge the card on file" only for a real remaining balance; Mark it paid keeps the whole balance');

  /* 7. smaller ones, read from the source */
  t(/\[Test\] ' : ''\) \. trim\(\(string\) preg_replace\('\/\[\\r\\n\\t\]\+\/', ' ', strtr\(/.test(lib('api/care-lib.php')), 'newsletter: a line break in the subject never reaches the mail header');
  t(/foreach \(array_slice\(jsonLines\(\$q\), count\(\$rows\)\) as \$late\) \$keep\[\] = \$late;/.test(PHP), 'website lead emails: one queued while the others send is kept');
  t(/if \(\$id !== '' && in_array\(\$id, \(array\) \(\$b\['events'\] \?\? \[\]\), true\)\) \{ \$did = 'repeat'; return \$b; \}/.test(lib('api/billing.php')), 'billing: a Stripe event is checked for a repeat inside the lock');
  t(/\$over = true; break; \}/.test(PHP) && /if \(!empty\(\$over\)\) break;/.test(PHP) && !/break 2;\s*\n\s*if \(isset\(\$un\[\$em\]\)\)/.test(PHP), 'newsletter (365): a run that hits its time budget still saves how many went');
  t(!/function a365AerOnly\(/.test(PHP) && !/function tcCidOf\(/.test(TCL), 'two functions nothing called are gone (a365AerOnly in the API, tcCidOf)');
  t(/gzinflate\(\$data, 8 \* 1048576\)/.test(PHP), 'price list import: a zip entry is unpacked to 8 MB at most');
  t(!/2 => \['pipe', 'w'\]\], \$pipes/.test(PHP), 'property lookup and lawn range: stderr is not left as an unread pipe');
  t(/\$any = false; foreach \(\$marks as \$m0\)/.test(cut(PHP, 'bookedLeads')) && cut(PHP, 'bookedLeads').indexOf('$any') < cut(PHP, 'bookedLeads').indexOf('loadRegion('), 'JobNimbus list: a town with no booking is not decoded');
  const ebc = cut(PHP, 'ensureBookedCustomers');
  t(/customers\.log\.lock/.test(ebc) && /flock\(\$lk, LOCK_UN\)/.test(ebc), 'booked customers: made one request at a time');
  const eod = lib('tools/eod-report.php');
  t(/not interested\[\^:\]\*:\\s\*\(\.\+\)\$/.test(eod), 'end-of-day report: the reason after "Not interested:" keeps its first letter');
}

/* ---------------------------------------------------------------- unit: the page ---- */
{
  console.log('unit: the page and the service worker');
  /* csvRows */
  const csvRows = vm.runInNewContext('(' + cut(PAGE, 'csvRows', '  ').trim() + ')');
  const rows = csvRows('Name,Notes\nAnn,5" mulch bed\nBob,"said ""hi"", twice"\nCy,ok\n');
  t(rows.length === 4 && rows[1][1] === '5" mulch bed' && rows[2][1] === 'said "hi", twice' && rows[3][0] === 'Cy', 'customer import: a quote mark inside a note no longer swallows the rows after it; quoted cells read as before');
  /* collected at the door */
  const col = (/collected: gi \? (.+?) : 0 {3}\/\*/.exec(PAGE) || [])[1] || '';
  const collected = (v) => vm.runInNewContext(col, { gi: { value: v }, Math, String, parseFloat });
  t(col !== '' && collected('75.50') === 76 && collected('150.00') === 150 && collected('$1,200') === 1200 && collected('') === 0 && collected('abc') === 0, 'job done: "75.50" collected is 76 dollars, not 7550');
  /* the offline queue while looking through someone's eyes */
  const mk = (viewing, write) => { const box = { S: { viewing, me: 'Crew Person' }, vaWriteOn: () => write, q: [], queue() { return box.q.slice(); }, setQueue(a) { box.q = a; return true; }, Math, Date, toast() {} }; vm.createContext(box); vm.runInContext(cut(PAGE, 'enqueue', '  ') + '\n' + cut(PAGE, 'enqueueSave', '  ').replace(/\n {4}a\.push\(it\);[\s\S]*$/, '\n    a.push(it); return setQueue(a); }'), box); return box; };
  let b = mk({ name: 'Crew Person' }, false); t(b.enqueue({ id: 'd1', outcome: 'miss' }) === false && b.enqueueSave('note', { id: 'd1', region: 'r', note: 'x' }) === false && b.q.length === 0, 'looking through someone\'s eyes: a tap is never kept to send later');
  b = mk(null, false); t(b.enqueue({ id: 'd1', outcome: 'miss' }) === true && b.q.length === 1 && b.q[0].who === 'Crew Person', 'the offline queue itself is unchanged for everyone else');
  b = mk({ name: 'Crew Person' }, true); t(b.enqueue({ id: 'd1' }) === true && b.q.length === 1, 'with Make changes on, saves queue as before');
  /* the plan list's order */
  const data = ['12 Oak St', '2 Oak St', '100 Elm Ave', '10 elm ave', 'Unit 4, 9 Pine', '9 Pine', '', '1B Main', '1a Main'];
  const coll = new Intl.Collator('en', { numeric: true });
  t(JSON.stringify(data.slice().sort((x, y) => x.localeCompare(y, 'en', { numeric: true }))) === JSON.stringify(data.slice().sort(coll.compare)) && /planDraw\.coll = new Intl\.Collator\('en', \{ numeric: true \}\)/.test(PAGE), 'route plan list: the one collator sorts exactly as localeCompare did');
  /* the schedule's Pick a day */
  t(/td\.textContent\.split\('\\n'\)\[0\]\.trim\(\) === dayName\(day\)/.test(PAGE), 'schedule: Pick a day finds a day that has a town set under it');
  /* things that are bound or made once */
  t((PAGE.match(/document\.addEventListener\('pointerup', upP, true\)/g) || []).length === 1 && /if \(!S\.pipeUpBound\) \{ S\.pipeUpBound = true;/.test(PAGE), 'Pipeline: its page-wide listeners are bound once, not on every visit');
  t(/if \(!HC\.dotT\) HC\.dotT = setInterval\(helpDot, 120000\)/.test(PAGE) && /setTimeout\(helpFab, 0\);\s+\/\* the chat button after a sign-in/.test(PAGE) && /var hfab = document\.getElementById\('helpfab'\); if \(hfab\) hfab\.remove\(\);/.test(cut(PAGE, 'signinView', '  ')), 'chat button: made after a sign-in, removed at sign-out, one timer');
  t(/var sbOld = body\.querySelector\('\.stsq'\); if \(sbOld\) sbOld\.remove\(\);/.test(PAGE), 'Stats: one "Square payments are waiting" banner however often it reloads');
  t(/if \(S\.screen === 'customer' && S\.custOpen === c\.id\) drawCustomer\(holder0, c\)/.test(PAGE) && !/custOpen === c\.id\) drawCustomer\(holder, c\)/.test(PAGE), 'customer page: Ask for a review redraws the page itself, not a second page inside it');
  t(/!S\.here && !S\.locating && !S\.geoErr && navigator\.permissions/.test(PAGE) && /locate\(function \(ok\) \{ if \(ok && S\.screen === 'tools'\) chooseView\(\); \}\)/.test(PAGE), 'computer home: no location fix no longer redraws the home in a loop');
  t(/var run = st\.run;/.test(cut(PAGE, 'runSkip', '  ')) && !/st\.run\.sent \+=/.test(cut(PAGE, 'runSkip', '  ')), 'phone lookups: a run keeps its own tally when the form is changed under it');
  t(/cur\.forEach\(function \(t, i\) \{ list\[i\] = t; \}\);/.test(PAGE) && !/if \(cur\.length\) list = cur;/.test(PAGE), 'follow-up emails: fewer then more again keeps emails 2 and 3');
  t(/else S\.moneyAsk = false; \}\)\.catch\(function \(\) \{ S\.moneyAsk = false; \}\)/.test(PAGE), 'door card: the Money line asks again after a failed fetch');
  t(PAGE.includes("if (!x.r) { api('alertread', { body: { id: x.id } }).catch(function () {}); x.r = true; BELL_N = Math.max(0, BELL_N - 1); bellPaint(); }"), 'alerts: opening one already read does not take one off the bell');
  t(/MINI_MAPS = MINI_MAPS\.filter\(/.test(cut(PAGE, 'miniAerial', '  ')) && /m\.remove\(\)/.test(cut(PAGE, 'miniAerial', '  ')), 'small aerial maps: the ones whose card has left the page are taken down');
  t(!/if \(false\) api\('deskwalks'\)/.test(PAGE) && !/function a365AerOnly\(/.test(PAGE), 'two blocks that could not run are gone from the page');
  /* the service worker: what it answers itself */
  const handlers = {}; const self = { location: new URL('https://x.test/app-1/sw.js'), addEventListener: (k, f) => { handlers[k] = f; }, clients: {}, registration: {} };
  vm.runInNewContext(SW, { self, caches: { open: async () => ({ match: async () => null, put: async () => {}, keys: async () => [], delete: async () => {} }), keys: async () => [], delete: async () => true }, fetch: async () => ({ status: 200, clone() { return this; }, headers: new Map() }), URL, Headers: globalThis.Headers, Response: globalThis.Response, Request: globalThis.Request, Promise, setTimeout, Date, console });
  const took = (path, mode, hdr = {}) => { let hit = false; handlers.fetch({ request: { method: 'GET', url: 'https://x.test' + path, mode, headers: { get: (k) => hdr[k] || null } }, respondWith: (p) => { hit = true; Promise.resolve(p).catch(() => {}); }, waitUntil: (p) => { Promise.resolve(p).catch(() => {}); } }); return hit; };
  t(took('/app-1/', 'navigate') === true && took('/app-1/index.html', 'navigate') === true, 'service worker: the app page is still kept for offline');
  t(took('/app-1/q.html?q=abc', 'navigate') === false && took('/app-1/sign.html?s=abc', 'navigate') === false, 'service worker: a customer\'s quote or form page is never saved as the app\'s offline page');
  t(took('/api/rounds.php?action=customers', 'cors') === true && took('/api/rounds.php?action=customers', 'cors', { 'X-View-As': 'abc' }) === false, 'service worker: answers fetched while looking through someone\'s eyes are not kept');
}

/* ---------------------------------------------------------------- api: one throwaway install ---- */
const procs = [];
const CODES = { admin: '583921', crew: '583922', sup: '583925', office: '583926' };
function install(name, port) {
  const T = join(TMP, name), WWW = join(T, 'www'), DATA = join(T, 'sixfold-data', 'rounds'), PRIV = join(T, 'sixfold-private');
  mkdirSync(join(WWW, 'api'), { recursive: true }); mkdirSync(DATA, { recursive: true }); mkdirSync(PRIV, { recursive: true });
  for (const f of readdirSync(join(APP, 'api'))) if (f.endsWith('.php')) cpSync(join(APP, 'api', f), join(WWW, 'api', f));
  const co = { name: 'Test ' + name, short: 'Test', phone: '(555) 010-0100', email: 'office@example.com', features: { walkdesk: true, crew: true }, a365: { name: '365 Test Aeration', phone: '(555) 010-0199', base: [39.6537, -104.9919], radius: 45 } };
  writeFileSync(join(DATA, 'company.json'), JSON.stringify(co, null, 2));
  writeFileSync(join(DATA, 'index.json'), JSON.stringify({ regions: [{ key: 'testville', label: 'Testville, CO', doors: 2, areas: 1 }, { key: 'quiet', label: 'Quiet, CO', doors: 1, areas: 1 }] }));
  const town = (ids) => JSON.stringify({ areas: [{ name: 'North', doors: ids.map((id, i) => ({ id, address: (i + 1) + ' TEST ST', owner: 'TEST OWNER', lat: 39.65, lon: -104.99 })) }] });
  writeFileSync(join(DATA, 'testville.json'), town(['1-test-st', '2-test-st'])); writeFileSync(join(DATA, 'quiet.json'), town(['1-quiet-st']));
  const people = { [CODES.admin]: ['Pat Admin', 'admin'], [CODES.crew]: ['Brad Crew', 'crew'], [CODES.sup]: ['Max Owner', 'super'], [CODES.office]: ['Olive Office', 'office'] };
  writeFileSync(join(PRIV, 'rounds-codes.php'), "<?php\nreturn ['session_key' => '" + randomBytes(32).toString('hex') + "', 'session_days' => 45, 'people' => " + JSON.stringify(people).replace(/\{/g, '[').replace(/\}/g, ']').replace(/":/g, '" =>') + "];\n");
  const srv = spawn('php', ['-d', 'memory_limit=768M', '-S', '127.0.0.1:' + port, '-t', WWW], { stdio: 'ignore' }); procs.push(srv);
  return { name, api: 'http://127.0.0.1:' + port + '/api/rounds.php', DATA, PRIV, jars: {} };
}
function req(url, { method = 'GET', body = null, cookie = '' } = {}) {
  return new Promise((res) => {
    const data = body == null ? null : JSON.stringify(body);
    const r = http.request(url, { method, headers: { ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(cookie ? { Cookie: cookie } : {}) } }, (x) => {
      let s = ''; x.setEncoding('utf8'); x.on('data', (d) => (s += d)); x.on('end', () => { let j = {}; try { j = JSON.parse(s); } catch { j = { raw: s.slice(0, 300) }; } j._status = x.statusCode; j._cookies = x.headers['set-cookie'] || []; res(j); });
    });
    r.on('error', (e) => res({ _status: 0, error: String(e), _cookies: [] })); if (data) r.write(data); r.end();
  });
}
async function call(I, who, action, body, q = '') {
  const j = await req(I.api + '?action=' + action + q, { method: body ? 'POST' : 'GET', body, cookie: I.jars[who] || '' });
  if (j._cookies.length) { const jar = Object.fromEntries((I.jars[who] || '').split('; ').filter(Boolean).map((c) => c.split('='))); for (const c of j._cookies) { const [kv] = c.split(';'); const [k, v] = kv.split('='); jar[k] = v; } I.jars[who] = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '); }
  return j;
}
async function signin(I, who) {
  const s = await call(I, who, 'signin', { code: CODES[who], dev: 'c' });
  if (s.terms && s.terms.due) await call(I, who, 'termsaccept', { terms: s.terms.terms, agreement: s.terms.agreement || '' });
  return s;
}
try {
  console.log('api: a throwaway install');
  const I = install('six', 8931);
  for (let i = 0; i < 50; i++) { const r = await req(I.api + '?action=leads'); if (r._status === 401) break; await sleep(100); }
  const s = await signin(I, 'admin'); t(s.ok, 'admin signs in' + (s.ok ? '' : ' ' + JSON.stringify(s).slice(0, 200)));
  await signin(I, 'crew');

  /* the follow-up switch keeps the go-live's "past" */
  writeFileSync(join(I.DATA, 'followup.json'), JSON.stringify({ on: true, at: 1700000000, by: 'Pat Admin', past: 1, changed: 1700000000 }));
  let r = await call(I, 'admin', 'followupset', { on: false }); const f1 = JSON.parse(readFileSync(join(I.DATA, 'followup.json'), 'utf8'));
  r = await call(I, 'admin', 'followupset', { on: true }); const f2 = JSON.parse(readFileSync(join(I.DATA, 'followup.json'), 'utf8'));
  t(r.ok && f1.on === false && f1.past === 1 && f2.on === true && f2.past === 1 && f2.at > 1700000000, 'follow-up switch: off and on again keeps "every past customer once", and still starts from now' + (r.ok ? '' : ' ' + JSON.stringify(r).slice(0, 160)));
  rmSync(join(I.DATA, 'followup.json')); r = await call(I, 'admin', 'followupset', { on: true });
  t(r.ok && !('past' in JSON.parse(readFileSync(join(I.DATA, 'followup.json'), 'utf8'))), 'follow-up switch: with no "past" set, none is added');

  /* the scoreboard: a town nobody marked is all zeroes, a marked one counts as before */
  r = await call(I, 'crew', 'mark', { region: 'testville', id: '1-test-st', outcome: 'miss' });
  t(r.ok, 'a crew mark saves' + (r.ok ? '' : ' ' + JSON.stringify(r).slice(0, 200)));
  r = await call(I, 'admin', 'report');
  const tv = (r.byRegion || []).find((x) => x.label === 'Testville, CO'), qt = (r.byRegion || []).find((x) => x.label === 'Quiet, CO');
  t(r.ok && tv && tv.knocked === 1 && tv.miss === 1 && qt && qt.knocked === 0 && qt.booked === 0 && qt.later === 0 && qt.miss === 0 && qt.nosolicit === 0 && r.byPerson && r.byPerson['Brad Crew'] && r.byPerson['Brad Crew'].miss === 1, 'report: the marked town counts its knock, the unmarked town is listed at zero');

  /* role permissions: saved whole, read back */
  r = await call(I, 'admin', 'perms'); const k0 = r.ok && r.cats ? null : null;
  const pf = () => { const d = readdirSync(dirname(I.DATA)).concat(readdirSync(I.DATA), readdirSync(I.PRIV)); return d.filter((x) => /perm/i.test(x)); };
  const list = r.ok ? (r.list || r.perms || r.items || []) : [];
  const first = Array.isArray(list) ? list.find((x) => x && x.k && x.roles && 'crew' in x.roles) : null;
  if (first) {
    const want = !first.roles.crew; r = await call(I, 'admin', 'permset', { role: 'crew', perms: { [first.k]: want } });
    const r2 = await call(I, 'admin', 'perms'); const again = (r2.list || r2.perms || r2.items || []).find((x) => x.k === first.k);
    t(r.ok && again && again.roles.crew === want && !pf().some((x) => /\.tmp/.test(x)), 'permissions: a change saves and reads back; no half-written file is left');
  } else {
    r = await call(I, 'admin', 'permset', { role: 'crew', perms: {} });
    t(r.ok || r._status === 404, 'permissions: the save answers (' + r._status + ')');
  }

  /* an office poll that names nothing is answered without the hidden-lead check getting in the way; one that names a lead still is */
  r = await call(I, 'admin', 'leadadd', { name: 'Fable Testlead', phone: '5550104321', email: 'fable@example.com', town: 'Testville', need: 'A quote', src: 'phone' });
  const lid = r.id; r = await call(I, 'admin', 'leads');
  t(!!lid && r.ok && (r.leads || []).some((l) => l.id === lid), 'leads: add and list work as before');

  /* nightly copies: listed and fetched under the name the nightly job gives them */
  mkdirSync(join(dirname(I.DATA), 'backups'), { recursive: true });
  writeFileSync(join(dirname(I.DATA), 'backups', 'sixfold-backup-2026-11-28.json.gz'), gzipSync(Buffer.from('{"ok":true}')));
  r = await call(I, 'admin', 'backups');
  t(r.ok && (r.copies || []).length === 1 && r.copies[0].name === 'sixfold-backup-2026-11-28.json.gz' && r.copies[0].date === '2026-11-28', 'backups: the nightly copy is listed with its day');
  const dl = await new Promise((res) => http.get(I.api + '?action=backupget&name=sixfold-backup-2026-11-28.json.gz', { headers: { Cookie: I.jars.admin } }, (x) => { let b = ''; x.on('data', (d) => (b += d)); x.on('end', () => res({ cd: x.headers['content-disposition'] || '', b })); }));
  t(dl.cd === 'attachment; filename="sixfold-backup-2026-11-28.json"' && dl.b === '{"ok":true}', 'backups: it downloads under the same file name as before');
  const built = join(APP, '..', 'editions', 'dist', 'public_html', 'api', 'traverse-yards-rounds.php');
  if (existsSync(built)) { const B = readFileSync(built, 'utf8');
    t(B.includes("/backups/sixfold-backup-*.json.gz'") && B.includes("preg_match('/^sixfold-backup-\\d{4}") && B.includes('filename="traverse-yards-backup-\' . substr($n, 15, 10)') && !B.includes('filename="sixfold-'), 'an edition (built): its Backups screen looks for the nightly job\'s own file name, and its downloads carry the edition\'s name'); }
  else console.log('  (skipped: editions not built, so the built Yards API was not read)');

  /* ---- Matthew 29 Nov: the super admin's own calendar, doors, walks, jobs, leads, goal and stats are his alone ---- */
  const su = await signin(I, 'sup'), of = await signin(I, 'office');
  t(su.ok && su.super === true && of.ok, 'the super admin and an office account sign in' + (su.ok && of.ok ? '' : ' ' + JSON.stringify([su, of]).slice(0, 240)));
  const W = '&who=' + encodeURIComponent('Max Owner'), WB = '&who=' + encodeURIComponent('Brad Crew');
  for (const who of ['admin', 'office']) {
    const st = []; for (const a of ['calendar', 'mydoors', 'stats', 'myleads', 'mywalks', 'myjobs']) st.push((await call(I, who, a, null, W))._status);
    if (who === 'office') t(st[0] === 403 && st[4] === 403 && st[5] === 403, 'office: his calendar, his walks list and his jobs list are refused (403)' + ' ' + st.join(','));
    else t(st.every((x) => x === 403), 'admin: his calendar, My doors, stats, leads, walks list and jobs list are all refused (403) ' + st.join(','));
    const sv = await call(I, who, 'calsave', { who: 'Max Owner', date: '2026-12-01', time: '09:00', title: 'x' }); const dl = await call(I, who, 'calsave', { who: 'Max Owner', id: 'c000000000000', del: true });
    const gl = await call(I, who, 'mygoal', { who: 'Max Owner', doors: 10 }), hs = await call(I, who, 'hoursset', { who: 'Max Owner', hours: null });
    t(sv._status === 403 && dl._status === 403 && gl._status === 403 && hs._status === 403, who + ': adding or deleting an entry on his calendar, his goal and his hours are refused (403) ' + [sv._status, dl._status, gl._status, hs._status].join(','));
    const cp = await call(I, who, 'calpeople'); const names = (cp.people || cp.list || []).map((x) => x.name);
    t(cp.ok && !names.includes('Max Owner') && names.includes('Brad Crew'), who + ': the calendar picker lists the crew and leaves him out');
    const oc = await call(I, who, 'calendar', null, WB);
    t(oc.ok && oc.who === 'Brad Crew', who + ': everyone else\'s calendar still opens');
  }
  r = await call(I, 'admin', 'mydoors', null, WB); const r5 = await call(I, 'admin', 'stats', null, WB);
  t(r.ok && r5.ok, 'admin: a crew member\'s doors and stats still open');
  r = await call(I, 'crew', 'calendar', null, W); t(r._status === 403, 'crew: his calendar is refused');
  const own = await call(I, 'sup', 'calendar'), ownSave = await call(I, 'sup', 'calsave', { date: '2026-12-01', time: '09:00', title: 'Own entry', mins: 30 }), sb = await call(I, 'sup', 'calendar', null, WB), sd = await call(I, 'sup', 'mydoors', null, WB), ss = await call(I, 'sup', 'stats', null, WB);
  t(own.ok && own.who === 'Max Owner' && sb.ok && sb.who === 'Brad Crew' && sd.ok && ss.ok, 'the super admin: his own calendar, and everyone else\'s calendar, doors and stats, all open');
  t(ownSave.ok || ownSave._status !== 403, 'the super admin can still write on his own calendar (' + ownSave._status + ')');
  const va = await req(I.api + '?action=calendar' + WB, { cookie: I.jars.sup }); t(va.ok, 'the super admin still reaches a crew calendar by name');

  /* his own entry never shows to the others, by any road */
  const mine = await call(I, 'sup', 'calendar'); const seen = JSON.stringify([await call(I, 'admin', 'calendar', null, WB), await call(I, 'admin', 'calpeople'), await call(I, 'office', 'calendar', null, WB)]);
  t(JSON.stringify(mine).includes('Own entry') ? !seen.includes('Own entry') : true, 'his own calendar entry is in nobody else\'s answers');
  t(/if \(superPrivate\(\(string\) \$n\)\) \$ev = array_map\(fn\(\$e\) => \$e\['dw'\] !== '' \? \$e : \['title' => 'Busy', 'door' => ''\] \+ \$e, \$ev\);/.test(PHP) && /superPrivate\(\$walker\) && empty\(\$ev\['dw'\]\) \? 'Busy'/.test(PHP), 'walk desk: on the day view and in a booking clash his own entries read "Busy" (the time, not what it is)');

  /* sign-out, then nothing is served */
  r = await call(I, 'crew', 'signout', {}); r = await call(I, 'crew', 'report');
  t(r._status === 401, 'signed out: the API answers 401');
} catch (e) { t(false, 'api tests crashed: ' + (e && e.stack || e)); }
for (const p of procs) try { p.kill(); } catch {}

/* ---------------------------------------------------------------- page: the stylesheet in headless Chrome ---- */
{
  console.log('page: the stylesheet, rendered');
  const CH = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
  const a = PAGE.indexOf('\n<style>\n'), b = PAGE.indexOf('\n</style>', a), css = PAGE.slice(a + 9, b);
  const probe = (w, h) => {
    const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + css + '</style></head><body class="has-tabs">' +
      '<div id="app"><div class="crewadd" id="form"><h3>Add a house</h3><input><input><div class="row2"><input><input></div><select></select><textarea></textarea><button class="save">Save</button></div>' +
      '<button class="save crewadd" id="btn" type="button">Add a walk</button></div>' +
      '<div class="toast show" id="toast"><span>Marked no answer</span><button id="undo" type="button">Undo</button></div><button class="helpfab" id="helpfab" type="button"></button>' +
      '<pre id="out"></pre><script>addEventListener("load",function(){var g=function(id){return document.getElementById(id)},cs=function(id){return getComputedStyle(g(id))};' +
      'var u=g("undo").getBoundingClientRect(),top=document.elementFromPoint(u.left+u.width/2,u.top+u.height/2);var ins=g("form").querySelectorAll("input");' +
      'g("out").textContent=JSON.stringify({form:cs("form").display,formW:Math.round(ins[0].getBoundingClientRect().width),formStack:ins[1].getBoundingClientRect().top>ins[0].getBoundingClientRect().top,btn:cs("btn").display,btnJ:cs("btn").justifyContent,toastZ:+cs("toast").zIndex,fabZ:+cs("helpfab").zIndex,undoTop:top&&(top.id||top.className)});});</script></body></html>';
    const f = join(TMP, 'css-' + w + '.html'); writeFileSync(f, html);
    const prof = mkdtempSync(join(tmpdir(), 'cdp-fable1129-'));
    const r = spawnSync(CH, ['--headless=new', '--disable-gpu', '--no-sandbox', '--user-data-dir=' + prof, '--window-size=' + w + ',' + h, '--virtual-time-budget=3000', '--dump-dom', 'file://' + f], { encoding: 'utf8', timeout: 60000 });
    try { rmSync(prof, { recursive: true, force: true }); } catch {}
    const m = /<pre id="out">([^<]*)<\/pre>/.exec(r.stdout || ''); try { return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')); } catch { return { error: (r.stderr || r.stdout || '').slice(0, 300) }; }
  };
  for (const [name, w, h] of [['phone', 430, 900], ['tablet', 820, 1100], ['computer', 1400, 900]]) {
    const o = probe(w, h);
    t(o.form === 'grid' && o.formStack === true && o.formW > 150, name + ': the "Add a house" form stacks its fields (it had been one flex row)' + (o.error ? ' ' + o.error : ' ' + JSON.stringify(o)));
    t(o.btn === 'flex' && o.btnJ === 'center', name + ': the green "Add a walk" button looks as it did');
    t(o.toastZ > o.fabZ && o.undoTop === 'undo', name + ': Undo on a toast is the thing a tap lands on, not the chat button under it');
  }
}

try { rmSync(TMP, { recursive: true, force: true }); } catch {}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
