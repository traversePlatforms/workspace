<?php
declare(strict_types=1);
/* Outbox automations: the rules engine, the email builder and the sender layer, on a throwaway data folder (OA_DATA) with a fixed clock
   (OUTBOX_NOW). Run by auto-test.mjs: php engine-test.php <path to the assembled auto/lib.php>. Prints "ok <what>" or "FAIL <what>". Nothing sends. */
require $argv[1];
$P = 0; $F = 0;
function t(bool $c, string $w): void { global $P, $F; if ($c) { $P++; echo "ok $w\n"; } else { $F++; echo "FAIL $w\n"; } }
@mkdir(oaData() . '/ws/club/assets', 0700, true);
$W = oaWsDefaults(['id' => 'club', 'name' => 'Test club', 'tz' => 'America/Denver', 'on' => true, 'address' => '1 Test Road, Testville', 'secret' => str_repeat('ab', 24),
    'sending' => ['fromEmail' => 'hello@mail.test.example', 'fromName' => 'Test club', 'domain' => 'mail.test.example']]);
oaWsSave($W);
$today = oaDay($W); $y = oaAddDays($today, -1); $tm = oaAddDays($today, 1);
t($today === '2026-11-17', 'the fixed clock is 17 Nov 2026 in Colorado (' . $today . ')');

/* ---- quiet hours */
t(date('Y-m-d H:i', oaQuiet($W, oaAt($W, $today, 21))) === $tm . ' 07:00', 'due at 9 pm waits until 7 am the next day');
t(date('Y-m-d H:i', oaQuiet($W, oaAt($W, $today, 5))) === $today . ' 07:00', 'due at 5 am waits until 7 am');
t(oaQuiet($W, oaAt($W, $today, 12)) === oaAt($W, $today, 12), 'due at noon goes at noon');

/* ---- facts and an automation per trigger */
$p = fn(string $id, array $x = []) => $x + ['id' => $id, 'email' => $id . '@example.com', 'first_name' => ucfirst($id), 'email_ok' => true, 'unsubscribed' => false, 'tags' => [], 'plan' => null, 'prev_paid' => false, 'created' => null, 'checkins' => [], 'checkins_before' => 0, 'bookings' => [], 'birth_month' => null];
$facts = ['people' => [
    $p('ann', ['plan' => ['name' => 'Starter', 'paid' => true, 'start' => $y . 'T15:00:00']]),                                   // new paid plan yesterday: welcome today 8 am
    $p('bob', ['plan' => ['name' => 'Play', 'paid' => true, 'start' => $y . 'T15:00:00'], 'prev_paid' => true]),                  // a change between paid plans: no welcome
    $p('cat', ['plan' => ['name' => 'Starter', 'paid' => true, 'start' => $y . 'T15:00:00'], 'email_ok' => false]),               // no consent
    $p('dan', ['plan' => ['name' => 'Starter', 'paid' => true, 'start' => $y . 'T15:00:00'], 'unsubscribed' => true]),            // unsubscribed at the source
    $p('eve', ['plan' => ['name' => 'Starter', 'paid' => true, 'start' => $y . 'T15:00:00'], 'tags' => ['staff']]),               // staff
    $p('fay', ['plan' => ['name' => 'Starter', 'paid' => true, 'start' => $y . 'T15:00:00'], 'email' => '']),                     // no email
    $p('gus', ['plan' => ['name' => 'Starter', 'paid' => true, 'start' => $y . 'T15:00:00']]),                                    // on the suppression list by address
    $p('hal', ['bookings' => [['cat' => 'Learn to Play', 'start' => $tm . 'T18:00:00', 'end' => $tm . 'T19:30:00', 'attended' => null]]]),   // class tomorrow: reminder today 4 pm
    $p('ivy', ['bookings' => [['cat' => 'Learn to Play', 'start' => $y . 'T18:00:00', 'end' => $y . 'T19:30:00', 'attended' => true]]]),    // attended yesterday: follow-up today 8 am
    $p('jon', ['bookings' => [['cat' => 'Learn to Play', 'start' => $y . 'T18:00:00', 'end' => $y . 'T19:30:00', 'attended' => true]], 'plan' => ['name' => 'Starter', 'paid' => true, 'start' => $today . 'T07:30:00']]),  // joined: exits
    $p('kim', ['bookings' => [['cat' => 'Open Play', 'start' => $tm . 'T18:00:00', 'end' => $tm . 'T20:00:00']]]),               // not the class category
    $p('lee', ['checkins' => [$y . 'T17:00:00'], 'checkins_before' => 4]),                                                       // 5th check-in yesterday: review today
    $p('max', ['checkins' => [$y . 'T17:00:00'], 'checkins_before' => 1]),                                                       // 2nd check-in: not yet
    $p('ned', ['created' => $y . 'T19:00:00']),                                                                                  // new account yesterday
    $p('ola', ['created' => $y . 'T19:00:00', 'bookings' => [['cat' => 'Learn to Play', 'start' => $today . 'T06:00:00', 'end' => $today . 'T07:00:00']]]),   // booked the class since: exits
    $p('pam', ['birth_month' => 11]),
]];
oaW('ws/club/people.json', $facts + ['at' => obNow(), 'source' => 'test']);
oaSupAdd('club', [], ['GUS@example.com'], 'bounced elsewhere', 'test');
$lib = []; foreach (oaLibrary() as $x) $lib[$x['key']] = $x;
$mk = fn(string $key, string $id, array $over = []) => array_replace(oaFromTemplate($lib[$key], 'test', $over), ['id' => $id, 'state' => 'Shadow']);
$A = [
    $mk('new-member-welcome', 'welcome'),
    $mk('class-reminder-followup', 'remind', ['trigger' => ['type' => 'class_booked', 'category' => 'learn to play']]),
    $mk('class-followup', 'follow', ['trigger' => ['type' => 'class_attended', 'category' => 'Learn to Play']]),
    $mk('review-request', 'review'),
    $mk('new-account-welcome', 'newacct'),
    $mk('birthday', 'bday', ['trigger' => ['type' => 'birthday']]),
];
t(count($lib) >= 6 && isset($lib['win-back'], $lib['birthday'], $lib['review-request']), 'the template library has the reusable starting points (' . count($lib) . ')');
$rows = oaEval($W, $A, $facts, $today, []);
$r = function (string $a, string $pid) use (&$rows) { foreach ($rows as $x) if ($x['a'] === $a && $x['p'] === $pid) return $x; return null; };
t(($x = $r('welcome', 'ann')) && $x['ok'] && date('H:i', $x['due']) === '08:00', 'a new paid plan: the welcome would go the next morning at 8');
t($r('welcome', 'bob') === null, 'a change between paid plans is not a new member');
t(($x = $r('welcome', 'cat')) && !$x['ok'] && str_contains($x['why'], 'opted in'), 'no marketing consent: left out, and says why');
t(($x = $r('welcome', 'dan')) && !$x['ok'] && str_contains($x['why'], 'unsubscribed'), 'unsubscribed at the source: left out');
t(($x = $r('welcome', 'eve')) && !$x['ok'] && str_contains($x['why'], 'staff'), 'a staff account: left out');
t(($x = $r('welcome', 'fay')) && !$x['ok'] && $x['why'] === 'no email address', 'no email: left out');
t(($x = $r('welcome', 'gus')) && !$x['ok'] && str_contains($x['why'], 'suppression'), 'on the suppression list by address (case does not matter): left out');
t(($x = $r('remind', 'hal')) && $x['ok'] && date('H:i', $x['due']) === '16:00' && $x['ctx']['class_time'] === '6:00 pm', 'class tomorrow: the reminder at 4 pm today, with the class time');
t($r('remind', 'kim') === null, 'a booking in another category does not trigger the class reminder');
t(($x = $r('follow', 'ivy')) && $x['ok'] && date('H:i', $x['due']) === '08:00', 'attended yesterday: the follow-up this morning');
t(($x = $r('follow', 'jon')) && !$x['ok'] && str_contains($x['why'], 'paid'), 'started a paid plan since the class: out of the free-class flow');
t(($x = $r('review', 'lee')) && $x['ok'], 'the 5th check-in triggers the review ask');
t($r('review', 'max') === null, 'the 2nd check-in does not');
t(($x = $r('newacct', 'ned')) && $x['ok'] && date('H:i', $x['due']) === '09:00', 'a new account: the welcome next morning at 9');
t(($x = $r('newacct', 'ola')) && !$x['ok'] && str_contains($x['why'], 'booked a class'), 'booked a class since: out of the new-account welcome');
t(($x = $r('bday', 'pam')) === null || $x['ok'], 'birthday rows only fall on the first of the month');
$rows1 = oaEval($W, $A, $facts, '2026-11-01', []); t((bool) array_filter($rows1, fn($x) => $x['a'] === 'bday' && $x['p'] === 'pam' && $x['ok']), 'a birthday month: the email on the 1st at 10');

/* ---- once-only rules and caps, through the ledger */
$L = [['a' => 'review', 's' => 0, 'p' => 'lee', 'anchor' => 1, 'day' => '2026-10-01', 'svc' => false]];
t(($x = oaEval($W, [$A[3]], $facts, $today, $L)[0] ?? null) && !$x['ok'] && str_contains($x['why'], 'once per person'), 'the review ask goes once per person, ever');
$W2 = $W; $W2['rules']['capN'] = 1;
$L2 = [['a' => 'other', 's' => 0, 'p' => 'ann', 'anchor' => 1, 'day' => $y, 'svc' => false]];
t(($x = oaEval($W2, [$A[0]], $facts, $today, $L2)) && !array_filter($x, fn($z) => $z['p'] === 'ann' && $z['ok']), 'the per-person cap holds an email back when they had one yesterday');
$L3 = [['a' => 'other', 's' => 0, 'p' => 'hal', 'anchor' => 1, 'day' => $y, 'svc' => false]];
t((bool) array_filter(oaEval($W2, [$A[1]], $facts, $today, $L3), fn($z) => $z['p'] === 'hal' && $z['ok']), 'a service email (the class reminder) does not count toward the cap');
$A5 = $A[0]; $A5['dailyMax'] = 1; $f2 = $facts; $f2['people'][] = $p('zed', ['plan' => ['name' => 'Play', 'paid' => true, 'start' => $y . 'T16:00:00']]);
$x = oaEval($W, [$A5], $f2, $today, []); t(count(array_filter($x, fn($z) => $z['ok'])) === 1 && (bool) array_filter($x, fn($z) => str_contains($z['why'], 'daily cap')), 'an automation\'s daily cap');
$f3 = ['people' => [$p('two', ['checkins' => [oaAddDays($today, -3) . 'T17:00:00', $y . 'T17:00:00'], 'checkins_before' => 0])]];
$cls = $A[3]; $cls['trigger'] = ['type' => 'checkin', 'nth' => 1]; $cls['once'] = 'anchor'; $cls['steps'][0]['when'] = ['rel' => 'after', 'days' => 3, 'hour' => 8];
$x = oaEval($W, [$cls], $f3, $today, []); t(count($x) === 1 && $x[0]['ok'], 'check-in number 1 anchors the first visit only (day 3 after it is today)');
$fl = $A[2]; $fl['steps'][1]['when'] = ['rel' => 'after', 'days' => 1, 'hour' => 10];
$f4 = ['people' => [$p('new', ['bookings' => [['cat' => 'Learn to Play', 'start' => oaAddDays($today, -1) . 'T08:00:00', 'end' => oaAddDays($today, -1) . 'T09:00:00', 'attended' => true], ['cat' => 'Learn to Play', 'start' => oaAddDays($today, -1) . 'T18:00:00', 'end' => oaAddDays($today, -1) . 'T19:00:00', 'attended' => true]]])]];
$x = oaEval($W, [$fl], $f4, $today, []); t((bool) array_filter($x, fn($z) => str_contains($z['why'], 'newer')), 'someone already in a newer run of the flow is left out of the older one');

/* ---- the shadow day, the comparison and "this week" */
$auto = oaAutosSave('club', $A);
$facts['compare'] = [['p' => 'ann', 'key' => 'welcome', 'at' => $today . 'T08:30:00'], ['p' => 'cat', 'key' => 'welcome', 'at' => $today . 'T08:30:00'], ['p' => 'zzz', 'key' => 'welcome', 'at' => $today . 'T08:30:00']];
oaW('ws/club/people.json', $facts + ['at' => obNow(), 'source' => 'test']);
$s = oaShadowDay($W, $today);
t(is_file(oaData() . '/ws/club/shadow/' . $today . '.json') && count(array_filter($s['rows'], fn($z) => $z['ok'])) >= 5, 'the shadow day is kept: who would have got what');
t(!str_contains(json_encode($s, JSON_UNESCAPED_UNICODE), 'ann@example.com') && str_contains(json_encode($s, JSON_UNESCAPED_UNICODE), 'a•••@example.com'), 'the shadow readout holds masked addresses only');
$c = $s['compare']['welcome']; t($c['both'] === 1 && $c['onlyTheirs'] === 2 && ($c['onlyTheirsWhy']['not opted in to marketing email'] ?? 0) === 1 && ($c['onlyTheirsWhy']['no trigger seen'] ?? 0) === 1, 'side by side with the old system: both, only theirs, and our reasons');
t(count(array_filter(oaLedger('club'), fn($l) => $l['day'] === $today)) === count(array_filter($s['rows'], fn($z) => $z['ok'])), 'the ledger holds today\'s would-sends');
oaShadowDay($W, $today); t(count(array_filter(oaLedger('club'), fn($l) => $l['day'] === $today)) === count(array_filter($s['rows'], fn($z) => $z['ok'])), 'running the same day again does not count anyone twice');
$wk = oaWeek($W, $A[1]); t($wk['people'] >= 1 && $wk['from'] === $today, '"would match N people this week" (' . $wk['people'] . ')');
$W3 = $W; $W3['on'] = false; oaWsSave($W3); t(oaTick('club') === [], 'a workspace that is off is never run'); oaWsSave($W);

/* ---- suppression from a connector: any no wins, and stays */
$n = oaIngest($W, ['people' => [$p('qq', ['unsubscribed' => true, 'phone' => '555-0100', 'address' => '9 Secret St'])], 'suppress' => [['p' => 'rr', 'why' => 'complained in Patch']]], 'test');
$S = oaSup('club'); t(isset($S['ids']['qq'], $S['ids']['rr']) && $S['ids']['rr']['why'] === 'complained in Patch' && $n['suppressedNew'] === 2, 'ingest puts source unsubscribes and the other system\'s complaints on the suppression list');
t(!str_contains((string) file_get_contents(oaData() . '/ws/club/people.json'), '9 Secret St') && !str_contains((string) file_get_contents(oaData() . '/ws/club/people.json'), '555-0100'), 'facts keep only the fields the rules need (no phone, no address)');
oaIngest($W, ['people' => [$p('qq', ['unsubscribed' => false])]], 'test'); t(isset(oaSup('club')['ids']['qq']), 'a later "yes" at the source never takes anyone off the list');
t(!str_contains((string) file_get_contents(oaData() . '/ws/club/suppress.json'), 'GUS@example.com') && !str_contains(strtolower((string) file_get_contents(oaData() . '/ws/club/suppress.json')), 'gus@example.com'), 'addresses on the list are kept as fingerprints, not addresses');
$csv = oaCsvFacts("email,first_name,consent,plan,paid,plan_start\nmia@example.com,Mia,yes,Play,yes,2026-11-16T10:00:00\n,NoEmail,yes,,,\n");
t(count($csv['people']) === 1 && $csv['people'][0]['email_ok'] && $csv['people'][0]['plan']['paid'], 'a CSV list becomes facts');
$d1 = oaDemoFacts($W, $today); $d2 = oaDemoFacts($W, $today);
t($d1 === $d2 && count($d1['people']) > 50 && !array_filter($d1['people'], fn($x) => $x['email'] !== '' && !str_ends_with($x['email'], '@example.com')), 'the demo people are made up (example.com) and the same for the same day');

/* ---- jobs, monthly, right away, the business name */
$fj = ['people' => [$p('job', ['jobs' => [['done' => $today . 'T10:15:00', 'kind' => 'aeration']]]), $p('old', ['jobs' => [['done' => oaAddDays($today, -2) . 'T11:00:00']]]), $p('nojob')]];
$after = oaFromTemplate($lib['job-aftercare'], 't'); $after['id'] = 'after'; $after['state'] = 'Shadow';
$fu = oaFromTemplate($lib['job-followup'], 't'); $fu['id'] = 'fu'; $fu['state'] = 'Shadow';
$x = oaEval($W, [$after, $fu], $fj, $today, []);
t(count($x) === 2 && (bool) array_filter($x, fn($z) => $z['a'] === 'after' && $z['p'] === 'job' && date('H:i', $z['due']) === '10:15') && (bool) array_filter($x, fn($z) => $z['a'] === 'fu' && $z['p'] === 'old' && date('H:i', $z['due']) === '10:00'), 'a finished job: aftercare right away, the follow-up two days later');
$nl = oaFromTemplate($lib['monthly-newsletter'], 't'); $nl['id'] = 'nl'; $nl['state'] = 'Shadow';
$x1 = oaEval($W, [$nl], $fj, '2026-12-01', []); t(count($x1) === 2 && !array_filter($x1, fn($z) => $z['p'] === 'nojob'), 'the monthly newsletter goes on the 1st to customers only (people with a job)');
t(oaEval($W, [$nl], $fj, $today, []) === [], 'and on no other day');
$Wp = $W; $Wp['publicName'] = 'Trading Name';
$mp = oaMessage($Wp, $A[0], $A[0]['steps'][0], ['v' => 1, 'subject' => 'From {company}', 'blocks' => []], ['id' => 'x', 'email' => 'x@example.com']);
t($mp['subject'] === 'From Trading Name' && str_contains($mp['html'], 'Trading Name') && !str_contains($mp['html'], 'Test club') && str_contains($mp['headers']['From'], 'Test club') === ($W['sending']['fromName'] === 'Test club'), '{company} and the footer use the name customers see');

/* ---- the email */
$v = ['v' => 3, 'subject' => 'Hi {first_name} <b>', 'pre' => 'Pre & text', 'blocks' => [['t' => 'text', 'h' => true, 'v' => 'Welcome'], ['t' => 'text', 'v' => "Hi {first_name},\n\nLine <script>x</script>"], ['t' => 'button', 'label' => 'Go', 'link' => 'https://example.com/go?a=1&b=2']]];
$m = oaMessage($W, $A[0], $A[0]['steps'][0], $v, ['id' => 'ann', 'email' => 'ann@example.com', 'first_name' => ''], []);
t($m['subject'] === 'Hi there <b>', 'merge fields with the workspace fallback ("there")');
t(!str_contains($m['html'], '<script>') && str_contains($m['html'], '&lt;script&gt;') && str_contains($m['html'], 'href="https://example.com/go?a=1&amp;b=2"'), 'the HTML escapes the words and keeps the link');
t(str_contains($m['html'], '1 Test Road, Testville') && str_contains($m['text'], '1 Test Road, Testville'), 'the postal address is in the HTML and the text');
t(preg_match('#^<https://traverseplatforms\.com/outbox-092b0f/auto/u\.php\?t=[^>]+>, <mailto:hello@mail\.test\.example\?subject=unsubscribe>$#', $m['headers']['List-Unsubscribe']) === 1, 'List-Unsubscribe: an https link and a mailto');
t($m['headers']['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click', 'List-Unsubscribe-Post: one click (RFC 8058)');
t(str_contains($m['text'], 'Unsubscribe: https://') && str_contains($m['text'], 'Go: https://example.com/go?a=1&b=2'), 'the plain-text copy has the button link and the unsubscribe link');
$mime = oaMime($m, 'BOUNDARY');
t(str_contains($mime, 'Content-Type: multipart/alternative; boundary="BOUNDARY"') && strpos($mime, 'text/plain') < strpos($mime, 'text/html') && str_contains($mime, "List-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n"), 'MIME: plain text first, then HTML, with the headers');
t(str_contains($mime, 'Subject: =?UTF-8?B?') || str_contains($mime, 'Subject: Hi there <b>'), 'the subject header is safe');
$tok = substr($m['unsubUrl'], strpos($m['unsubUrl'], 't=') + 2); $u = oaUnsubRead($tok);
t($u && $u[0] === 'club' && $u[1] === 'ann' && $u[2] === oaEmailHash('ann@example.com'), 'the unsubscribe token names the workspace and the person');
t(oaUnsubRead(substr($tok, 0, -2) . 'xx') === null, 'a changed token is refused');
t(oaContrast('#23C5E2', '#1F3D67') >= 4.5 && oaContrast('#23C5E2', '#FFFFFF') < 4.5, 'contrast: navy on cyan passes, white on cyan fails');
$bl = oaBlockers($W, oaFromTemplate($lib['birthday'], 'test')); t((bool) array_filter($bl, fn($x) => str_contains($x, 'blanks to fill in')), '[bracket] blanks block approval');
$W4 = $W; $W4['address'] = ''; t((bool) array_filter(oaBlockers($W4, $A[3]), fn($x) => str_contains($x, 'postal address')), 'no postal address blocks approval');

/* ---- the sender layer: disabled, every gate, and the fake adapter */
t(OA_SENDING_IN_BUILD === true, 'the code switch is on since 16 Dec 2026 (Posts newsletters; automations still cannot go Live)');
$live = array_replace($A[0], ['state' => 'Live']);
$b = oaSendBlockers($W, $live); t(!array_filter($b, fn($x) => str_contains($x, 'does not send')) && (bool) array_filter($b, fn($x) => str_contains($x, 'only Matthew')), 'the build switch is on; the workspace\'s own switch still stops it');
t((bool) array_filter(oaSendBlockers($W, $A[0]), fn($x) => str_contains($x, 'not Live')), 'an automation that is not Live does not send');
t((bool) array_filter($b, fn($x) => str_contains($x, 'only Matthew')), 'sending is off for the workspace until Matthew switches it on');
$Ws = $W; $Ws['sending']['adapter'] = 'ses'; t((bool) array_filter(oaAdapterBlockers($Ws, 'ses', 'opted-in'), fn($x) => str_contains($x, 'aws-ses.json')), 'SES refuses without the key file');
t(oaAdapterBlockers($Ws, 'ses', 'cold') === ['Cold outreach can never go through Amazon SES. Use a mailbox (Microsoft 365 or Google Workspace).'], 'cold outreach can never use SES');
t(oaSendDefaults(['coldAdapter' => 'ses'])['coldAdapter'] === 'none', 'a stored cold sender of SES is never honoured');
t((bool) array_filter(oaAdapterBlockers($W, 'graph', 'opted-in'), fn($x) => str_contains($x, 'connected')) && (bool) array_filter(oaAdapterBlockers($W, 'google', 'cold'), fn($x) => str_contains($x, 'connected')), 'the mailbox adapters refuse with no mailbox connected');
$person = ['id' => 'ann', 'email' => 'ann@example.com', 'first_name' => 'Ann'];
$d = oaDeliver($W, $live, $person, $m); t(!$d['ok'], 'deliver is refused in this build (' . $d['error'] . ')');
putenv('OA_FAKE_SENDER=' . oaData() . '/fake-sent.log');
$d = oaDeliver($W, $live, $person, $m); t(!$d['ok'] && str_contains($d['error'], 'only Matthew'), 'even the fake adapter needs the workspace\'s sending switch');
$Won = $W; $Won['sending']['on'] = true; $Won['sending']['adapter'] = 'ses';
$d = oaDeliver($Won, $live, $person, $m); t($d['ok'] && str_contains($d['adapter'], 'fake'), 'with every gate passed, the fake adapter takes it (nothing leaves the machine)');
$fl = json_decode(trim((string) file_get_contents(oaData() . '/fake-sent.log')), true);
t($fl['headers']['List-Unsubscribe-Post'] === 'List-Unsubscribe=One-Click' && $fl['to'] === 'ann@example.com', 'the fake adapter saw the one-click headers');
$d = oaDeliver($Won, $live, ['id' => 'gus', 'email' => 'gus@example.com'], $m); t(!$d['ok'] && str_contains($d['error'], 'suppressed'), 'deliver checks the suppression list again, last');
$cold = array_replace($live, ['kind' => 'cold']); $Wc = $Won; $Wc['sending']['coldAdapter'] = 'ses';
t(oaAdapterFor(oaWsDefaults($Wc), $cold) === 'none', 'a cold automation never gets SES as its sender');
putenv('OA_FAKE_SENDER=');
/* SigV4, against AWS's own published example (IAM ListUsers, 30 Aug 2015) */
$sig = oaSigV4('GET', 'https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08', ['Content-Type' => 'application/x-www-form-urlencoded; charset=utf-8', 'Host' => 'iam.amazonaws.com', 'X-Amz-Date' => '20150830T123600Z'], '', 'AKIDEXAMPLE', 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', 'us-east-1', 'iam', '20150830T123600Z');
t(str_ends_with($sig, 'Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7'), 'Signature Version 4 matches AWS\'s published example');
$req = oaSesRequest($Won, $mime, ['id' => 'AKIDEXAMPLE', 'secret' => 'not-a-real-secret', 'region' => ''], 'ann@example.com', 1764000000);
$body = json_decode($req['body'], true);
t($req['url'] === 'https://email.us-east-1.amazonaws.com/v2/email/outbound-emails' && base64_decode($body['Content']['Raw']['Data']) === $mime && preg_match('/^From: (.+)$/m', $mime, $fmm) && $body['FromEmailAddress'] === trim($fmm[1]) && str_ends_with($body['FromEmailAddress'], '<hello@mail.test.example>') && str_starts_with($body['FromEmailAddress'], '"') && str_starts_with($req['headers']['Authorization'], 'AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/'), 'the SES v2 request: raw MIME, the From, signed');
t(!str_contains(json_encode($req), 'not-a-real-secret'), 'the secret is never in the request');
$g = oaGraphRequest('box@example.com', $mime, 'TOKEN'); t(base64_decode($g['body']) === $mime && str_contains($g['url'], '/users/box%40example.com/sendMail'), 'the Graph request: MIME as base64');
$gm = oaGmailRequest($mime, 'TOKEN'); t(base64_decode(strtr(json_decode($gm['body'], true)['raw'], '-_', '+/')) === $mime, 'the Gmail request: MIME as base64url');
file_put_contents(oaData() . '/aws-ses.json', json_encode(['accessKeyId' => 'AKIDEXAMPLE', 'secretAccessKey' => 'not-a-real-secret'])); putenv('OA_SES_KEY=' . oaData() . '/aws-ses.json');
$Wk = $Won; $Wk['sending']['on'] = false; t(oaAdapterBlockers($Wk, 'ses', 'opted-in') === [] && oaSendView($Wk, ['super' => true])['sesKey'] === true && !str_contains(json_encode(oaSendView($Wk, ['super' => true])), 'not-a-real-secret'), 'with a key file SES is ready, and the page never sees the key');
t(!str_contains(json_encode(oaSendView($Wk, null)), 'AKIDEXAMPLE'), 'not even the key id');
putenv('OA_SES_KEY=');
/* ---- 29 Nov (Matthew: "No emails should go to anyone who has unsubscribed"): a list that cannot be read stops the send, and is never written over */
$sf = oaData() . '/ws/club/suppress.json'; $keep = (string) file_get_contents($sf); $fo = (string) getenv('OA_FAKE_SENDER'); $n0 = $fo !== '' && is_file($fo) ? count(file($fo)) : 0;
file_put_contents($sf, '{"ids": {"gus"');
$d = oaDeliver($Won, $live, ['id' => 'zed', 'email' => 'zed@example.com'], $m);
t(!$d['ok'] && in_array('The suppression list could not be read: nothing is sent.', $d['all'], true) && ($fo === '' || !is_file($fo) || count(file($fo)) === $n0), 'the suppression list cannot be read: deliver refuses (fails closed)');
t(oaSupAdd('club', ['zz9'], [], 'test', 'test') === 0 && file_get_contents($sf) === '{"ids": {"gus"', 'and nothing is written over the unreadable list');
file_put_contents($sf, $keep); t(oaSupOk('club') && oaSupOk('nobody-yet'), 'a good list, or none yet, reads fine');
/* ---- suppression saves take turns (29 Nov review): twelve at the same moment, each adding one of its own, and none is written over */
@mkdir(oaData() . '/ws/race', 0700, true); $procs = []; $go = (string) (microtime(true) + 1.2);   /* all start on the same instant (the old code kept 1 to 10 of 12) */
for ($i = 0; $i < 12; $i++) $procs[] = proc_open([PHP_BINARY, '-r', 'require $argv[1]; time_sleep_until((float) $argv[3]); oaSupAdd("race", ["m" . $argv[2]], ["r" . $argv[2] . "@example.com"], "test", "race");', '--', $argv[1], (string) $i, $go], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pp, null, getenv() + ['OA_DATA' => oaData()]);
foreach ($procs as $pr) proc_close($pr);
$rs = oaSup('race'); t(count($rs['ids']) === 12 && count($rs['emails']) === 12, 'twelve suppression saves at once: all twelve are kept (' . count($rs['ids']) . ' ids, ' . count($rs['emails']) . ' addresses)');
/* 4 Dec 2026: the same for people.json: the 10-minute poll and the daily roster come from two timers and both add to it */
$WR = oaWsDefaults(['id' => 'race2', 'name' => 'Race', 'on' => true, 'connector' => ['type' => 'courtreserve']]); oaWsSave($WR);
$procs = []; $go = (string) (microtime(true) + 1.2);
for ($i = 0; $i < 12; $i++) $procs[] = proc_open([PHP_BINARY, '-r', 'require $argv[1]; time_sleep_until((float) $argv[3]); $p = []; for ($k = 0; $k < 400; $k++) $p[] = ["id" => "r" . $argv[2] . "-" . $k, "email" => "r" . $argv[2] . "-" . $k . "@example.com", "first_name" => "Made Up", "email_ok" => true]; oaIngest(oaWs("race2"), ["people" => $p], "courtreserve", true);', '--', $argv[1], (string) $i, $go], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pp, null, getenv() + ['OA_DATA' => oaData()]);
foreach ($procs as $pr) proc_close($pr);
$rp = count((array) (oaJ('ws/race2/people.json', [])['people'] ?? [])); t($rp === 4800, 'twelve connector runs at once (400 people each): everyone is kept (' . $rp . ' of 4800)');
foreach (glob(oaData() . '/ws/race2/*') ?: [] as $f) @unlink($f); @rmdir(oaData() . '/ws/race2');   /* gone again: later checks count the workspaces */
/* 4 Dec 2026: the date helpers remember their answers; a remembered answer is the same as a fresh one, across zones and a clock change */
$WU = oaWsDefaults(['id' => 'x', 'tz' => 'UTC']); $same = true;
foreach ([$W, $WU] as $wz) foreach (['2026-03-07', '2026-03-08', '2026-11-01', '2026-11-17', '2026-12-31'] as $dd) foreach ([0, 2, 9, 23] as $hh) {
    $fresh = (new DateTimeImmutable($dd . ' ' . sprintf('%02d', $hh) . ':00:00', new DateTimeZone($wz['tz'])))->getTimestamp();
    for ($k = 0; $k < 2; $k++) $same = $same && oaAt($wz, $dd, $hh) === $fresh && oaDay($wz, $fresh) === (new DateTimeImmutable('@' . $fresh))->setTimezone(new DateTimeZone($wz['tz']))->format('Y-m-d')
        && oaAddDays($dd, 1) === (new DateTimeImmutable($dd . ' 12:00:00', new DateTimeZone('UTC')))->modify('+1 days')->format('Y-m-d') && oaQuiet($wz, $fresh) === oaQuietAt($wz, $fresh, (int) $wz['rules']['quietFrom'], (int) $wz['rules']['quietTo']);
}
t($same && oaDay($W, 1) !== oaDay($WU, 1) && oaAt($W, '2026-11-17', 9) !== oaAt($WU, '2026-11-17', 9), 'remembered dates: the same answers as fresh ones, asked twice, kept apart per time zone');
/* ---- 1 Dec 2026, the Patch rebuild: per-plan welcomes, the birthday spread, the lapsed-member win-back, the do-not-contact import,
   the request memo and oaWeekAll. Made-up people only. */
$pw = fn(string $id, string $plan, array $x = []) => $p($id, $x + ['plan' => ['name' => $plan, 'paid' => true, 'start' => $y . 'T15:00:00']]);
$fp = ['people' => [$pw('st1', 'Peak Starter'), $pw('pl1', 'Peak Play Family'), $pw('sp1', 'Peak Senior Play'), $pw('un1', 'Unlimited Annual'), $pw('su1', 'Peak Senior Unlimited'),
    $pw('up1', 'Peak Unlimited', ['prev_paid' => true])]];
$wl = fn(string $id, string $re, string $not = '', bool $ch = true) => array_replace($mk('new-member-welcome', $id, ['trigger' => ['type' => 'plan_start', 'plan' => $re, 'planNot' => $not, 'changes' => $ch]]), ['steps' => [array_slice($mk('new-member-welcome', 'x')['steps'], 0, 1)[0]]]);
$WA = [$wl('w-play', '\bplay\b', 'senior'), $wl('w-unl', 'unlimited', 'senior|free'), $wl('w-sp', 'senior play'), $wl('w-unl-new', 'unlimited', 'senior|free', false)];
$x = oaEval($W, $WA, $fp, $today, []); $who = fn(string $a) => array_values(array_map(fn($z) => $z['p'], array_filter($x, fn($z) => $z['a'] === $a)));
t($who('w-play') === ['pl1'], 'one welcome per plan: Play (and Play Family), never Senior Play');
t($who('w-sp') === ['sp1'], 'Senior Play gets its own welcome');
t(count(array_intersect($who('w-unl'), ['un1', 'up1'])) === 2 && !in_array('su1', $who('w-unl'), true), 'Unlimited and Unlimited Annual, not Senior Unlimited; with "changes", an upgrade counts too');
t($who('w-unl-new') === ['un1'], 'without "changes", a change between paid plans is still not a start');
t(oaPlanMatch(['plan' => 'platinum', 'planNot' => 'free'], 'FREE Platinum Membership') === false && oaPlanMatch(['plan' => 'platinum', 'planNot' => 'free'], 'Platinum Annual'), 'a plan pattern and its "but not"');

$bd = array_replace($mk('birthday', 'bd2', ['trigger' => ['type' => 'birthday', 'spread' => true], 'once' => 'year']), []);
$fb = ['people' => array_map(fn($i) => $p('b' . $i, ['birth_month' => 11]), range(1, 60))];
$days = []; for ($d = 1; $d <= 30; $d++) { $dd = sprintf('2026-11-%02d', $d); foreach (oaEval($W, [$bd], $fb, $dd, []) as $z) $days[$z['p']][] = $dd; }
t(count($days) === 60 && !array_filter($days, fn($v) => count($v) !== 1), 'birthday spread: everyone gets exactly one day in their birth month');
t(count(array_unique(array_merge(...array_values($days)))) >= 15 && !array_filter($days, fn($v) => (int) substr($v[0], 8) > 28), 'spread over the month (days 1 to 28), not all on the 1st');
$d1 = $days['b7'][0]; t(array_column(oaEval($W, [$bd], $fb, $d1, []), 'p') === array_column(oaEval($W, [$bd], $fb, $d1, []), 'p'), 'the same person always gets the same day');

$wb = array_replace($mk('win-back', 'wb', ['trigger' => ['type' => 'dues_lapsed'], 'exit' => ['paid_plan'], 'once' => 'anchor']), []);
$wb['steps'] = array_map(fn($n, $i) => ['id' => 's' . $i, 'label' => 'Day ' . $n, 'when' => ['rel' => 'after', 'days' => $n, 'hour' => 10], 'service' => false, 'design' => 'light', 'versions' => [['v' => 1, 'subject' => 'x', 'pre' => '', 'blocks' => []]]], [36, 46, 60], [1, 2, 3]);
$fw = ['people' => [$p('lap36', ['last_dues' => oaAddDays($today, -36) . 'T12:00:00', 'plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => null]]),
    $p('lap46', ['last_dues' => oaAddDays($today, -46) . 'T12:00:00']), $p('lap60', ['last_dues' => oaAddDays($today, -60) . 'T12:00:00']), $p('lap50', ['last_dues' => oaAddDays($today, -50) . 'T12:00:00']),
    $p('paidnow', ['last_dues' => oaAddDays($today, -36) . 'T12:00:00', 'plan' => ['name' => 'Peak Play', 'paid' => true, 'start' => '2025-01-01T00:00:00']])]];
$x = oaEval($W, [$wb], $fw, $today, []); $st = []; foreach ($x as $z) $st[$z['p']] = $z['step'];
t(($st['lap36'] ?? '') === 'Day 36' && ($st['lap46'] ?? '') === 'Day 46' && ($st['lap60'] ?? '') === 'Day 60' && !isset($st['lap50']) && !isset($st['paidnow']), 'win-back: 36, 46 and 60 days after the last dues payment, never someone on a paid plan now');
t((bool) array_filter($x, fn($z) => $z['p'] === 'lap36' && $z['ok'] && date('H:i', $z['due']) === '10:00'), 'win-back at 10 am');

/* 2 Dec 2026 (Matthew's decisions for Peak): a payment that didn't go through, and service emails without marketing consent (made-up people) */
$sus = fn(string $id, string $plan, string $status, ?string $due, array $x = []) => $p($id, $x + ['plan' => ['name' => $plan, 'paid' => $status === 'Active' && !preg_match('/drop in|free/i', $plan), 'start' => '2026-01-01T10:00:00',
    'status' => $status, 'paid_type' => !preg_match('/drop in|free/i', $plan), 'due' => $due, 'unpaid' => null], 'last_dues' => oaAddDays($today, -36) . 'T12:00:00']);
$pfA = array_replace($mk('win-back', 'pay', ['trigger' => ['type' => 'payment_failed'], 'audience' => ['plans' => 'any', 'excludeTags' => ['staff', 'test'], 'consent' => true], 'once' => 'anchor', 'purpose' => 'service']), []);
$pfA['steps'] = [['id' => 's1', 'label' => 'Payment', 'when' => ['rel' => 'after', 'days' => 11, 'hour' => 10], 'service' => true, 'design' => 'light', 'versions' => [['v' => 1, 'subject' => 'x', 'pre' => '', 'blocks' => []]]]];
$miss = oaAddDays($today, -11) . 'T09:00:00';
$fpf = ['people' => [$sus('susp', 'Peak Starter', 'Suspended', $miss), $sus('suspnoc', 'Peak Play', 'Suspended', $miss, ['email_ok' => false]), $sus('active', 'Peak Play', 'Active', $miss),
    $sus('dropsus', 'Peak Drop In', 'Suspended', $miss), $sus('freesus', 'FREE Unlimited Membership', 'Suspended', $miss), $sus('olds', 'Peak Unlimited', 'Suspended', '2026-01-05T00:00:00'),
    $sus('unpd', 'Peak Senior Play', 'Suspended', null, ['plan' => ['name' => 'Peak Senior Play', 'paid' => false, 'start' => null, 'status' => 'Suspended', 'paid_type' => true, 'due' => null, 'unpaid' => $miss]]),
    $sus('unsub', 'Peak Play', 'Suspended', $miss, ['unsubscribed' => true])]];
$x = oaEval($W, [$pfA], $fpf, $today, []); $okp = array_values(array_map(fn($z) => $z['p'], array_filter($x, fn($z) => $z['ok'])));
t(oaPayFailed($W, $fpf['people'][0]) !== null && oaPayFailed($W, $fpf['people'][2]) === null && oaPayFailed($W, $fpf['people'][3]) === null && oaPayFailed($W, $fpf['people'][4]) === null, 'a failed payment = a paid plan (not Drop In, not FREE) whose status is Suspended');
sort($okp); t($okp === ['susp', 'suspnoc', 'unpd'], 'payment email: 11 days after the missed payment, to everyone suspended on a paid plan, consent or not (a service email); an unpaid dues charge counts when there is no date; never the unsubscribed (' . implode(',', $okp) . ')');
t((bool) array_filter($x, fn($z) => $z['p'] === 'unsub' && !$z['ok'] && str_starts_with($z['why'], 'unsubscribed')) && !array_filter($x, fn($z) => $z['p'] === 'olds'), 'the unsubscribed are still left out; a suspension from January is not emailed now');
$wbx = oaEval($W, [$wb], $fpf, $today, []);
t(!array_filter($wbx, fn($z) => $z['ok'] && in_array($z['p'], ['susp', 'suspnoc', 'unpd', 'olds'], true)) && (bool) array_filter($wbx, fn($z) => $z['p'] === 'susp' && str_contains($z['why'], 'payment didn')), 'win-back: members whose payment didn\'t go through are left out (they get that email instead)');
t((bool) array_filter($wbx, fn($z) => $z['p'] === 'dropsus' && $z['ok']), 'win-back: a lapsed member on a free plan still gets it');
$cls = $mk('class-reminder-followup', 'cls', []); $cls['trigger']['category'] = 'Learn to Play'; $bk = ['cat' => 'Learn to Play', 'start' => $tm . 'T18:00:00', 'end' => $tm . 'T19:30:00', 'attended' => null];
$fcl = ['people' => [$p('yes', ['bookings' => [$bk]]), $p('nocon', ['email_ok' => false, 'bookings' => [$bk]]), $p('unsb', ['email_ok' => false, 'unsubscribed' => true, 'bookings' => [$bk]])]];
$clsP = array_replace($cls, ['purpose' => 'promotional']); $clsS = array_replace($cls, ['purpose' => 'service']); $clsS['audience']['consent'] = true; $clsP['audience']['consent'] = true;
$okc = fn(array $a) => array_values(array_map(fn($z) => $z['p'], array_filter(oaEval($W, [$a], $fcl, oaDay($W, oaDue($W, $a['steps'][0], oaTs($W, $bk['start']))), []), fn($z) => $z['ok'])));
t($okc($clsS) === ['nocon', 'yes'] || $okc($clsS) === ['yes', 'nocon'], 'a service email (the class reminder) goes to everyone who booked, consent or not; never the unsubscribed');
t($okc($clsP) === ['yes'], 'a promotional email still needs marketing consent');
t(oaAutoDefaults(['name' => 'x'])['purpose'] === 'promotional' && oaAutoDefaults(['purpose' => 'odd'])['purpose'] === 'promotional', 'anything not marked is promotional (the safe default)');

/* 2 Dec 2026: Patch's Birthday Email had two branches; ours are two automations on the same spread days: paid plan -> gear, no paid plan -> Open Play */
$bdM = array_replace($bd, ['id' => 'bdm', 'audience' => ['plans' => 'paid', 'excludeTags' => ['staff', 'test'], 'consent' => true]]);
$bdN = array_replace($bd, ['id' => 'bdn', 'audience' => ['plans' => 'free', 'excludeTags' => ['staff', 'test'], 'consent' => true]]);
$fbb = ['people' => [$p('mem', ['birth_month' => 11, 'plan' => ['name' => 'Peak Play', 'paid' => true, 'start' => '2026-01-01T10:00:00']]), $p('non', ['birth_month' => 11, 'plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => null]]), $p('none', ['birth_month' => 11])]];
$got = []; for ($d = 1; $d <= 28; $d++) foreach (oaEval($W, [$bdM, $bdN], $fbb, sprintf('2026-11-%02d', $d), []) as $z) if ($z['ok']) $got[] = $z['a'] . ':' . $z['p'];
sort($got); t($got === ['bdm:mem', 'bdn:non', 'bdn:none'], 'birthday branches: the member gets the gear email, non-members the Open Play one, each once (' . implode(',', $got) . ')');

/* the memo: with a facts version the results are the same, and oaWeekAll gives each automation the same numbers as oaWeek */
$fv = $facts + ['_v' => 'test-1']; t(oaEval($W, $A, $fv, $today, []) === oaEval($W, $A, $facts, $today, []), 'the per-request memo changes no result');
oaAutosSave('club', $A); $wa = oaWeekAll($W, $A, $fv); $same = true; foreach ($A as $a) { $one = oaWeek($W, $a, $facts); if ($one['people'] !== $wa[$a['id']]['people'] || $one['sends'] !== $wa[$a['id']]['sends']) $same = false; }
t($same, 'oaWeekAll: the same "would match this week" as oaWeek, for every automation');

/* the do-not-contact import (a made-up CSV, read from memory) */
$csv = "email,reason,first_seen,last_seen,patch_contact_id\nOne@Example.com,unsubscribed,2025-03-01,2025-03-02,c1\ntwo@example.com,bounced; dropped,2026-01-05,2026-02-01,c2\nnot-an-address,unsubscribed,2025-01-01,2025-01-01,c3\n";
$r1 = oaSupImport('imp', 'email', $csv, 'Patch export'); $r2 = oaSupImport('imp', 'email', $csv, 'Patch export');
$si = oaSup('imp'); $e1 = $si['emails'][oaEmailHash('one@example.com')] ?? null;
t($r1 === ['read' => 3, 'added' => 2, 'already' => 0, 'bad' => 1] && $r2['added'] === 0 && $r2['already'] === 2, 'email import: counts, one unreadable, and a second run adds nobody');
t($e1 && str_starts_with($e1['why'], 'unsubscribed') && $e1['seen'] === '2025-03-02' && $e1['src'] === 'Patch export', 'each with its reason, the date the old system last saw it, and where it came from');
$sms = "phone,reason,first_seen,last_seen,patch_contact_id\n+1 (719) 555-0100,replied STOP,2025-03-01,2025-03-01,c4\n7195550101,unsubscribed,2025-04-01,2025-04-02,c5\n12345,unsubscribed,2025-01-01,2025-01-01,c6\n";
$r3 = oaSupImport('imp', 'sms', $sms, 'Patch export'); $si = oaSup('imp');
t($r3['added'] === 2 && $r3['bad'] === 1 && isset($si['phones'][oaPhoneHash('7195550100')]) && oaPhoneHash('+17195550100') === oaPhoneHash('(719) 555-0100'), 'text import: numbers kept by their 10 digits, however written');
$raw = (string) file_get_contents(oaData() . '/ws/imp/suppress.json');
t(!str_contains(strtolower($raw), 'one@example.com') && !str_contains($raw, '555-0100') && !str_contains($raw, '7195550100'), 'only fingerprints are kept: no address, no number');
t(oaSupWhy(oaSup('imp'), ['id' => 'x', 'email' => 'ONE@example.com']) !== null, 'an imported address is never emailed (any case)');

$mg = oaMergePeople([$p('reg', ['checkins_before' => 4, 'seen' => obNow()])], [$p('reg', ['checkins_before' => 0, 'seen' => obNow()])]);
t((int) $mg[0]['checkins_before'] === 4, 'a source that does not count earlier visits (the roster) never makes a regular look like a first-timer');

/* 2 Dec 2026 (Patch's export): the birthday split on the plan NAME exactly as Patch's filters; "2 hours after"; class names and check-in times; a free plan start for a new account */
$NM = '^(non-member|non-member corporate|partner non-member|non-member family)$';
$bdP = array_replace($bd, ['id' => 'bdp', 'audience' => ['plans' => 'any', 'excludeTags' => ['staff', 'test'], 'consent' => true, 'hasPlan' => true, 'planNot' => $NM]]);
$bdQ = array_replace($bd, ['id' => 'bdq', 'audience' => ['plans' => 'any', 'excludeTags' => ['staff', 'test'], 'consent' => true, 'planHas' => 'non-member']]);
$pl = fn(string $n, bool $paid = false) => ['name' => $n, 'paid' => $paid, 'start' => '2026-01-01T10:00:00'];
$fbp = ['people' => [$p('play', ['birth_month' => 11, 'plan' => $pl('Peak Play', true)]), $p('drop', ['birth_month' => 11, 'plan' => $pl('Peak Drop In')]), $p('corp', ['birth_month' => 11, 'plan' => $pl('Non-Member Corporate')]),
    $p('fam', ['birth_month' => 11, 'plan' => $pl('Non-member Family')]), $p('noplan', ['birth_month' => 11])]];
$got = []; $whyN = []; for ($d = 1; $d <= 28; $d++) foreach (oaEval($W, [$bdP, $bdQ], $fbp, sprintf('2026-11-%02d', $d), []) as $z) { if ($z['ok']) $got[] = $z['a'] . ':' . $z['p']; else $whyN[$z['a'] . ':' . $z['p']] = $z['why']; }
sort($got); t($got === ['bdp:drop', 'bdp:play', 'bdq:corp', 'bdq:fam'], 'birthday split as Patch\'s filters: any plan but the Non-Member ones gets the gear email (Drop In too), a "Non-Member" plan the Open Play one, no plan neither (' . implode(',', $got) . ')');
t(($whyN['bdp:noplan'] ?? '') === 'no plan on file' && str_starts_with($whyN['bdp:corp'] ?? '', 'plan not in this branch'), 'and each left-out row says why');
$two = ['rel' => 'after', 'days' => 0, 'hour' => -1, 'hours' => 2];
t(oaDue($W, ['when' => $two], oaTs($W, '2026-11-17T09:00:00')) === oaTs($W, '2026-11-17T11:00:00'), '"2 hours after": the moment it happens plus 2 hours');
t(oaQuiet($W, oaDue($W, ['when' => $two], oaTs($W, '2026-11-17T19:30:00'))) === oaTs($W, '2026-11-18T07:00:00'), 'and when that lands in quiet hours, it waits for the next allowed time (7 am)');
$cls2 = array_replace($A[3], ['id' => 'p101', 'trigger' => ['type' => 'class_attended', 'category' => 'University', 'name' => '\\b101\\b', 'fromCheckin' => true], 'once' => 'anchor', 'audience' => ['plans' => 'any', 'excludeTags' => [], 'consent' => true]]);
$cls2['steps'] = [array_replace($cls2['steps'][0], ['when' => $two])];
$pk = $p('kim', ['bookings' => [['cat' => 'Peak Pickleball University / Classes', 'name' => 'Peak Pickleball University • 101 (Dinking)', 'start' => '2026-11-17T10:00:00', 'end' => '2026-11-17T11:00:00', 'attended' => true, 'checkin' => '2026-11-17T09:50:00'],
    ['cat' => 'Peak Pickleball University / Classes', 'name' => 'Peak Pickleball University • 102 (Serves)', 'start' => '2026-11-17T12:00:00', 'end' => '2026-11-17T13:00:00', 'attended' => true, 'checkin' => '2026-11-17T11:55:00']]]);
$an = oaAnchors($W, oaAutoDefaults($cls2), $pk); t(count($an) === 1 && $an[0]['at'] === oaTs($W, '2026-11-17T09:50:00'), 'a class trigger: only the class whose name matches (101, not 102), counted from the check-in');
$cls3 = $cls2; unset($cls3['trigger']['fromCheckin']); $an = oaAnchors($W, oaAutoDefaults($cls3), $pk); t($an && $an[0]['at'] === oaTs($W, '2026-11-17T11:00:00'), 'without "from the check-in", from the end of the class as before');
$di = array_replace($A[3], ['id' => 'di', 'trigger' => ['type' => 'plan_start', 'plan' => 'drop in', 'unpaid' => true, 'newAccount' => true]]);
t(count(oaAnchors($W, oaAutoDefaults($di), $p('new', ['created' => '2026-11-17T09:29:00', 'plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => '2026-11-17T09:30:00']]))) === 1
  && count(oaAnchors($W, oaAutoDefaults($di), $p('old', ['created' => '2026-01-01T09:29:00', 'plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => '2026-11-17T09:30:00']]))) === 0
  && count(oaAnchors($W, oaAutoDefaults(array_replace($di, ['trigger' => ['type' => 'plan_start', 'plan' => 'drop in']])), $p('new2', ['created' => '2026-11-17T09:29:00', 'plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => '2026-11-17T09:30:00']]))) === 0, 'a free plan start counts only when asked (unpaid), and "new account" only when the account opened that day');
$dup = ['people' => [$p('dup', ['bookings' => [['cat' => 'Learn to Play', 'start' => '2026-11-18T18:00:00', 'end' => '2026-11-18T19:00:00', 'attended' => null], ['cat' => 'Learn to Play', 'name' => 'Intro', 'start' => '2026-11-18T18:00:00', 'end' => '2026-11-18T19:00:00', 'attended' => null]]])]];
$rem = array_replace($A[3], ['id' => 'rem', 'trigger' => ['type' => 'class_booked', 'category' => 'Learn to Play'], 'once' => 'anchor', 'audience' => ['plans' => 'any', 'excludeTags' => [], 'consent' => true]]); $rem['steps'] = [array_replace($rem['steps'][0], ['when' => ['rel' => 'before', 'days' => 1, 'hour' => 17]])];
t(count(array_filter(oaEval($W, [$rem], $dup, '2026-11-17', []), fn($z) => $z['ok'])) === 1, 'the same class held twice is reminded once');
$mb = oaMergePeople([$p('m', ['seen' => obNow(), 'bookings' => [['cat' => 'C', 'start' => 'S', 'end' => 'E', 'attended' => null]]])], [$p('m', ['seen' => obNow(), 'bookings' => [['cat' => 'C', 'name' => 'PPU 101', 'start' => 'S', 'end' => 'E', 'attended' => true, 'checkin' => 'K']]])]);
t(count($mb[0]['bookings']) === 1 && $mb[0]['bookings'][0]['attended'] === true && $mb[0]['bookings'][0]['checkin'] === 'K' && $mb[0]['bookings'][0]['name'] === 'PPU 101', 'the merge keeps one booking per class, filled in by the later poll');
/* ---- 2 Dec 2026, Peak's Patch replica: days since the last visit, text steps (wait for texting, counted apart, never in the email cap),
        blocks not connected in Patch (never run), N minutes after, a Draft stays out of the shadow, and the blockers */
$rp = oaFromTemplate(['name' => 'Reengagement', 'purpose' => 'promotional', 'trigger' => ['type' => 'inactive'], 'audience' => ['plans' => 'any', 'excludeTags' => [], 'consent' => true, 'planHas' => '^non-member$'], 'steps' => [
    ['id' => 's1', 'label' => '35 days: email', 'when' => ['rel' => 'after', 'days' => 35, 'hour' => 10], 'subject' => 'Ready?', 'blocks' => [['t' => 'text', 'v' => 'Hi']]],
    ['id' => 's2', 'label' => '35 days + 4: text', 'ch' => 'sms', 'when' => ['rel' => 'after', 'days' => 39, 'hour' => 10], 'subject' => '', 'blocks' => [['t' => 'text', 'v' => 'We miss you']]],
    ['id' => 's3', 'label' => 'Not connected', 'unwired' => true, 'when' => ['rel' => 'after', 'days' => 35, 'hour' => 10], 'subject' => 'X', 'blocks' => [['t' => 'text', 'v' => 'X']]]]], 't');
$rp['id'] = 'reeng'; $rp['state'] = 'Shadow';
t($rp['steps'][1]['ch'] === 'sms' && $rp['steps'][2]['unwired'] === true && $rp['steps'][0]['ch'] === 'email', 'a template keeps text steps and blocks not connected in Patch');
$nm = fn(string $id, string $lv, array $x = []) => $p($id, $x + ['plan' => ['name' => 'Non-Member', 'paid' => false, 'start' => null], 'last_visit' => $lv]);
$RF = ['people' => [$nm('v35', oaAddDays($today, -35) . 'T15:00:00'), $nm('v39', oaAddDays($today, -39) . 'T15:00:00'), $nm('v39b', oaAddDays($today, -39) . 'T15:00:00', ['checkins' => [oaAddDays($today, -2) . 'T09:00:00']]),
    $nm('v39n', oaAddDays($today, -39) . 'T15:00:00', ['email' => '', 'email_ok' => false]), $p('d35', ['plan' => ['name' => 'Peak Drop In', 'paid' => false], 'last_visit' => oaAddDays($today, -35) . 'T15:00:00'])]];
$rr = oaEval($W, [$rp], $RF, $today, []); $ok = fn(string $pid, int $s) => (bool) array_filter($rr, fn($z) => $z['p'] === $pid && $z['s'] === $s && $z['ok']);
t($ok('v35', 0) && !array_filter($rr, fn($z) => $z['s'] === 2), 'days since the last visit: the 35-day email; a block not connected in Patch never runs');
t($ok('v39', 1) && (array_values(array_filter($rr, fn($z) => $z['p'] === 'v39'))[0]['ch'] ?? '') === 'sms' && (array_values(array_filter($rr, fn($z) => $z['p'] === 'v39'))[0]['email'] ?? 'x') === '', 'the text 4 days later is a text row (ch sms), with no address on it');
t(!array_filter($rr, fn($z) => $z['p'] === 'v39b'), 'a newer visit restarts the count: nothing falls due (Patch: a check-in or order takes them out)');
t($ok('v39n', 1), 'a text does not need an email address or email consent (phone and text consent are not in the facts yet)');
t((bool) array_filter($rr, fn($z) => $z['p'] === 'd35' && !$z['ok'] && str_contains($z['why'], 'plan not in this branch')), 'Patch\'s plan filter: "Non-Member" exactly, so Peak Drop In is left out (as in Patch)');
oaW('ws/club/people.json', $RF + ['at' => obNow(), 'source' => 'test']); oaAutosSave('club', [$rp]); oaW('ws/club/ledger.json', ['rows' => []]);
$sd = oaShadowDay($W, $today); $dl = oaDaily($W, 1); $per = $dl[0]['per']['reeng'] ?? [];
t(($per['would'] ?? -1) === 1 && ($per['texts'] ?? -1) === 2, 'the shadow counts texts apart from emails (1 email, 2 texts): ' . json_encode($per));
$L = oaLedger('club'); t(count(array_filter($L, fn($l) => ($l['ch'] ?? '') === 'sms')) === 2, 'texts go in the ledger marked as texts (for the once-rules), never as emails');
$cap = array_replace($rp, ['id' => 'cap']); $W2 = $W; $W2['rules']['capOn'] = true; $W2['rules']['capN'] = 1; $W2['rules']['capDays'] = 7;
$LL = [['a' => 'other', 's' => 0, 'p' => 'v39', 'anchor' => 1, 'day' => oaAddDays($today, -1), 'svc' => false, 'ch' => 'email'], ['a' => 'other', 's' => 0, 'p' => 'v35', 'anchor' => 1, 'day' => oaAddDays($today, -1), 'svc' => false, 'ch' => 'sms']];
$cr = oaEval($W2, [$cap], $RF, $today, $LL);
t((bool) array_filter($cr, fn($z) => $z['p'] === 'v39' && $z['s'] === 1 && $z['ok']) && (bool) array_filter($cr, fn($z) => $z['p'] === 'v35' && $z['s'] === 0 && $z['ok']), 'texts are never in the email cap, and an earlier text does not use up the email cap');
$wk = oaWeekAll($W, [$rp, array_replace($rp, ['id' => 'off', 'state' => 'Draft'])], $RF);
t($wk['reeng']['texts'] >= 2 && $wk['off']['texts'] >= 2 && $wk['reeng']['sends'] >= 1, 'this week counts texts apart, for a running one and for one that is Off (Draft)');
oaAutosSave('club', [array_replace($rp, ['state' => 'Draft'])]); $sd2 = oaShadowDay($W, $today); t(!$sd2['rows'], 'an Off (Draft) automation is not in the shadow');
$q = oaFromTemplate(['name' => 'Quick text', 'trigger' => ['type' => 'class_attended', 'category' => 'Learn to Play', 'fromCheckin' => true], 'steps' => [['id' => 's1', 'label' => 't', 'ch' => 'sms', 'when' => ['rel' => 'after', 'days' => 0, 'hour' => -1, 'minutes' => 45], 'subject' => '', 'blocks' => [['t' => 'text', 'v' => 'Ends in 15']]]]], 't');
t(oaDue($W, $q['steps'][0], oaAt($W, $today, 12)) === oaAt($W, $today, 12) + 45 * 60, 'N minutes after the trigger (Patch\'s "wait 45 minutes")');
$bq = oaBlockers($W, $q); t((bool) array_filter($bq, fn($x) => str_contains($x, 'waits for texting to be set up')), 'a text step blocks approval: it waits for texting to be set up');
$e5 = oaFromTemplate(['name' => 'Not exported', 'trigger' => ['type' => 'none'], 'steps' => []], 't');
t(!oaAnchors($W, $e5, $p('x', ['created' => $today . 'T09:00:00'])) && (bool) array_filter(oaBlockers($W, $e5), fn($x) => str_contains($x, 'Nothing to send')), 'no trigger and no steps (Patch\'s 05, 16): never starts, and approval says there is nothing to send');
t(!oaAnchors($W, oaFromTemplate(['name' => 'QR', 'trigger' => ['type' => 'sms_in', 'keyword' => 'PEAK'], 'steps' => []], 't'), $p('y')), 'an inbound-text trigger never starts (no text number or sender exists)');
/* ---- 2 Dec 2026 fix: CourtReserve's text opt-outs, the do-not-text list (marketing texts: promotional ones; organization texts: all) */
$r0 = oaIngest($W, ['people' => [], 'suppressSms' => [['p' => 'tp', 'scope' => 'promotional', 'why' => 'unsubscribed from marketing texts in CourtReserve'], ['p' => 'ta', 'scope' => 'all', 'why' => 'unsubscribed from all texts in CourtReserve']]], 'test', true);
$S0 = oaSup('club'); t($r0['noTextNew'] === 2 && $S0['smsIds']['tp']['scope'] === 'promotional' && $S0['smsIds']['ta']['scope'] === 'all' && !isset($S0['ids']['tp']) && !isset($S0['ids']['ta']), 'text opt-outs go on the do-not-text list, not the email list');
t(oaSupSmsAdd('club', [['p' => 'tp', 'scope' => 'all', 'why' => 'unsubscribed from all texts in CourtReserve']], 'test') === 1 && oaSup('club')['smsIds']['tp']['scope'] === 'all' && oaSupSmsAdd('club', [['p' => 'tp', 'scope' => 'promotional', 'why' => 'x']], 'test') === 0 && oaSup('club')['smsIds']['tp']['scope'] === 'all', 'a "no" only widens: promotional to all, never back');
oaSupSmsAdd('club', [['p' => 'tq', 'scope' => 'promotional', 'why' => 'unsubscribed from marketing texts in CourtReserve']], 'test');
$tx = fn(string $purpose) => oaFromTemplate(['name' => 'T', 'purpose' => $purpose, 'trigger' => ['type' => 'account_created'], 'audience' => ['plans' => 'any', 'excludeTags' => [], 'consent' => false], 'steps' => [['id' => 's1', 'label' => 't', 'ch' => 'sms', 'when' => ['rel' => 'after', 'days' => 0, 'hour' => -1, 'hours' => 1], 'subject' => '', 'blocks' => [['t' => 'text', 'v' => 'Hi']]]]], 't') + ['id' => 'tx-' . $purpose, 'state' => 'Shadow'];
$TF = ['people' => [$p('tq', ['created' => $today . 'T09:00:00']), $p('ta', ['created' => $today . 'T09:00:00']), $p('tf', ['created' => $today . 'T09:00:00'])]];
$okp = fn(array $rows, string $pid) => (bool) array_filter($rows, fn($z) => $z['p'] === $pid && $z['ok']);
$pr = oaEval($W, [$tx('promotional')], $TF, $today, []); $sv = oaEval($W, [$tx('service')], $TF, $today, []);
t(!$okp($pr, 'tq') && !$okp($pr, 'ta') && $okp($pr, 'tf'), 'a promotional text: left out for a marketing-text or an all-texts opt-out');
t($okp($sv, 'tq') && !$okp($sv, 'ta') && $okp($sv, 'tf'), 'a service text: still goes to a marketing-text opt-out, never to an all-texts opt-out');
$em = oaFromTemplate(['name' => 'E', 'purpose' => 'promotional', 'trigger' => ['type' => 'account_created'], 'audience' => ['plans' => 'any', 'excludeTags' => [], 'consent' => true], 'steps' => [['id' => 's1', 'label' => 'e', 'when' => ['rel' => 'after', 'days' => 0, 'hour' => -1, 'hours' => 1], 'subject' => 'Hi', 'blocks' => [['t' => 'text', 'v' => 'Hi']]]]], 't') + ['id' => 'em', 'state' => 'Shadow'];
t($okp(oaEval($W, [$em], $TF, $today, []), 'ta'), 'a text opt-out does not stop email');
/* ---- bounces and complaints from Amazon (3 Dec 2026): SNS signature, our topic only, hard bounce + complaint suppress, soft bounce only logged */
t($body['ConfigurationSetName'] === 'traverse-outbox' && $body['EmailTags'] === [['Name' => 'ws', 'Value' => 'club']], 'every SES email carries the events configuration set and its workspace tag');
$pk = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
$crt = openssl_csr_sign(openssl_csr_new(['commonName' => 'sns.us-east-2.amazonaws.com'], $pk), null, $pk, 1); openssl_x509_export($crt, $pem);
file_put_contents(oaData() . '/sns.pem', $pem); putenv('OA_SNS_CERT=' . oaData() . '/sns.pem');
$topic = 'arn:aws:sns:us-east-2:111122223333:test-events'; putenv('OA_SNS_TOPIC=' . $topic);
$sns = function (array $event, string $type = 'Notification', string $tp = '') use ($pk, $topic): array {
    $m = ['Type' => $type, 'MessageId' => 'm-' . mt_rand(), 'TopicArn' => $tp ?: $topic, 'Message' => json_encode($event), 'Timestamp' => '2026-12-03T20:00:00.000Z', 'SignatureVersion' => '2', 'SigningCertURL' => 'https://sns.us-east-2.amazonaws.com/SimpleNotificationService-x.pem'];
    if ($type !== 'Notification') $m += ['SubscribeURL' => 'https://sns.us-east-2.amazonaws.com/?Action=ConfirmSubscription&Token=t', 'Token' => 't'];
    $keys = $type === 'Notification' ? ['Message', 'MessageId', 'Timestamp', 'TopicArn', 'Type'] : ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'];
    $str = ''; foreach ($keys as $k) $str .= $k . "\n" . $m[$k] . "\n"; openssl_sign($str, $sig, $pk, OPENSSL_ALGO_SHA256); $m['Signature'] = base64_encode($sig); return $m;
};
$hard = ['eventType' => 'Bounce', 'bounce' => ['bounceType' => 'Permanent', 'bounceSubType' => 'General', 'bouncedRecipients' => [['emailAddress' => 'Gone@Example.com']]], 'mail' => ['source' => 'hello@mail.test.example', 'tags' => ['ws' => ['club']]]];
$m1 = $sns($hard);
t(oaSnsVerify($m1), 'a message signed for our topic is accepted');
$bad = $m1; $bad['Message'] = str_replace('Gone@', 'Other@', $bad['Message']); t(!oaSnsVerify($bad), 'a changed message is refused');
t(!oaSnsVerify($sns($hard, 'Notification', 'arn:aws:sns:us-east-2:999999999999:someone-else')), 'a message from another topic is refused');
$m2 = $m1; $m2['SigningCertURL'] = 'https://evil.example.com/x.pem'; putenv('OA_SNS_CERT='); t(!oaSnsVerify($m2), 'a certificate not on Amazon\'s SNS address is refused'); putenv('OA_SNS_CERT=' . oaData() . '/sns.pem');
t(oaSnsVerify($sns([], 'SubscriptionConfirmation')), 'the subscription confirmation is checked the same way');
/* 4 Dec 2026: the certificate's address is checked before anything is fetched or kept, and every signed field must be text */
foreach (['https://sns.us-east-2.amazonaws.com/SimpleNotificationService-0123456789abcdef.pem?x=1' => 'with a ?query (one certificate under endless addresses)', 'https://sns.us-east-2.amazonaws.com@evil.example.com/x.pem' => 'with Amazon\'s name before an @',
    'https://sns.us-east-2.amazonaws.com:8443/x.pem' => 'on an odd port', 'http://sns.us-east-2.amazonaws.com/x.pem' => 'over plain http', 'https://sns.us-east-2.amazonaws.com.evil.example.com/x.pem' => 'on a look-alike host',
    'https://sns.us-east-2.amazonaws.com/a/../x.pem' => 'with folders in the path', "https://sns.us-east-2.amazonaws.com/x.pem\n" => 'with a line break', 'https://sns.us-east-2.amazonaws.com/x.txt' => 'that is not a .pem'] as $u => $w) {
    $mx = $m1; $mx['SigningCertURL'] = $u; t(!oaSnsCertUrlOk($u) && !oaSnsVerify($mx), 'a certificate address ' . $w . ' is refused');
}
t(oaSnsCertUrlOk('https://sns.us-east-2.amazonaws.com/SimpleNotificationService-9c6465fa7f48f5cacd23014631ec1136.pem') && oaSnsHostOk('https://sns.us-east-2.amazonaws.com/?Action=ConfirmSubscription&TopicArn=x&Token=t'), 'Amazon\'s own certificate and subscribe addresses pass');
t(!oaSnsHostOk('https://user:pw@sns.us-east-2.amazonaws.com/?Action=ConfirmSubscription') && !oaSnsHostOk('https://sns.us-east-2.amazonaws.com.evil.example.com/?Action=ConfirmSubscription'), 'a subscribe link anywhere else is refused');
$mx = $m1; $mx['Message'] = ['x']; t(!oaSnsVerify($mx), 'a message whose signed field is not text is refused');
$mx = $m1; $mx['Signature'] = ['x']; t(!oaSnsVerify($mx), 'a signature that is not text is refused');
$r = oaSesEvent(json_decode($m1['Message'], true));
t($r['kind'] === 'bounce' && $r['added'] === 1 && $r['ws'] === ['club'] && oaSupWhy(oaSup('club'), ['id' => 'x', 'email' => 'gone@example.com']) !== null, 'a hard bounce puts the address on that workspace\'s suppression list (any case)');
t(oaSesEvent($hard)['added'] === 0, 'the same bounce again adds nothing');
$soft = $hard; $soft['bounce']['bounceType'] = 'Transient'; $soft['bounce']['bouncedRecipients'] = [['emailAddress' => 'full@example.com']];
t(oaSesEvent($soft)['added'] === 0 && oaSupWhy(oaSup('club'), ['id' => 'x', 'email' => 'full@example.com']) === null, 'a soft bounce (full mailbox) is only logged');
$cmp = ['notificationType' => 'Complaint', 'complaint' => ['complainedRecipients' => [['emailAddress' => 'angry@example.com']]], 'mail' => ['source' => 'Test club <hello@mail.test.example>']];
$rc = oaSesEvent($cmp);
t($rc['added'] === 1 && $rc['ws'] === ['club'] && str_contains((string) oaSupWhy(oaSup('club'), ['id' => 'x', 'email' => 'angry@example.com']), 'spam'), 'a complaint with no tag finds the workspace by its sending domain and suppresses the address');
t(oaSesEvent(['eventType' => 'Complaint', 'complaint' => ['complainedRecipients' => [['emailAddress' => 'z@example.com']]], 'mail' => ['source' => 'a@unknown.example']])['ws'] === [], 'an event from a domain no workspace sends from touches no list');
$lg = (string) file_get_contents(oaData() . '/ses-events.jsonl');
t(substr_count($lg, "\n") === 5 && !str_contains(strtolower($lg), '@example.com'), 'the event log keeps counts only, never an address');
t(!str_contains(strtolower((string) file_get_contents(oaData() . '/ws/club/suppress.json')), 'gone@example.com'), 'the list keeps a fingerprint, not the address');
putenv('OA_SNS_CERT='); putenv('OA_SNS_TOPIC=');
echo "engine: $P passed, $F failed\n"; exit($F ? 1 : 0);
