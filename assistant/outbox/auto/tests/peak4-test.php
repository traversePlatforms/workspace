<?php
declare(strict_types=1);
/* Outbox automations: Cammie's four blueprint journeys in Peak's workspace (5 Dec 2026), on a throwaway data folder with a fixed clock
   (OUTBOX_NOW = 17 Nov 2026). Run by auto-test.mjs: php peak4-test.php <path to the assembled auto/lib.php>. Prints "ok <what>" or "FAIL <what>".
   Made-up people only. Nothing sends. */
require $argv[1];
$P = 0; $F = 0;
function t(bool $c, string $w): void { global $P, $F; if ($c) { $P++; echo "ok $w\n"; } else { $F++; echo "FAIL $w\n"; } }
t(oaSeed('peak') === 'workspace peak set up: 39 automations', 'the Peak seed has 39 automations (35 + the four journeys)');
$W = oaWs('peak'); $W['on'] = true; oaWsSave($W); $W = oaWs('peak');
$today = oaDay($W); $d = fn(int $n) => oaAddDays($today, $n); $at = fn(int $n, string $hm = '09:00') => $d($n) . 'T' . $hm . ':00';
t($today === '2026-11-17' && (int) $W['rules']['capN'] === 2 && (int) $W['rules']['capDays'] === 7 && !empty($W['rules']['serviceExempt']), 'the cap is 2 emails per person in 7 days, service emails not counted');
t($W['sending']['on'] === false && empty($W['sending']['nlOn']), 'sending is off for Peak (automations and newsletters)');
$A = oaAutos('peak'); $by = []; foreach ($A as $a) $by[$a['id']] = $a;
foreach (['members-not-playing', 'regulars-to-members', 'first-visit-no-return', 'visit-milestones'] as $id) t(isset($by[$id]) && ($by[$id]['origin']['src'] ?? '') === 'cammie' && $by[$id]['purpose'] === 'promotional' && !empty($by[$id]['audience']['consent']) && $by[$id]['kind'] === 'opted-in', "$id: a Cammie-blueprint addition, marketing consent");
t(array_sum(array_map(fn($a) => count(array_filter($a['steps'], fn($s) => ($s['ch'] ?? 'email') !== 'email')), array_intersect_key($by, array_flip(['members-not-playing', 'regulars-to-members', 'first-visit-no-return', 'visit-milestones'])))) === 0, 'the four are email only');
t(count(oaBlockers($W, $by['members-not-playing'])) >= 3 && str_contains(implode(' ', oaBlockers($W, $by['visit-milestones'])), 'DRAFT'), 'every word is a DRAFT: approval stays blocked until Cammie replaces or approves it');
$run = fn(array $ids) => array_values(array_map(function ($id) use ($by) { $a = $by[$id]; $a['state'] = 'Shadow'; return $a; }, $ids));
$mem = ['name' => 'Peak Play', 'paid' => true, 'start' => $at(-100), 'status' => 'Active', 'paid_type' => true];
$p = fn(string $id, array $x = []) => $x + ['id' => $id, 'email' => $id . '@example.com', 'first_name' => ucfirst($id), 'email_ok' => true, 'unsubscribed' => false, 'tags' => [], 'plan' => null, 'prev_paid' => false, 'created' => $at(-300), 'checkins' => [], 'checkins_before' => 0, 'bookings' => [],
    'visits' => 0, 'first_visit' => null, 'second_visit' => null, 'milestones' => [], 'visit_log' => [], 'ns_log' => [], 'fees' => [], 'ppu' => false];
$row = fn(array $rows, string $a, string $pid, ?int $s = null) => (function () use ($rows, $a, $pid, $s) { foreach ($rows as $x) if ($x['a'] === $a && $x['p'] === $pid && ($s === null || $x['s'] === $s)) return $x; return null; })();
$ok = fn(?array $x) => $x !== null && $x['ok'];
$hm = fn(array $x) => (new DateTimeImmutable('@' . $x['due']))->setTimezone(oaTz(oaWs('peak')))->format('H:i');
/* the ledger row a sent email leaves: {a, s, p, anchor, day, svc, ch} */
$L = fn(string $a, int $s, string $pid, int $dayN, int $anchor = 0, bool $svc = false) => ['a' => $a, 's' => $s, 'p' => $pid, 'anchor' => $anchor, 'day' => $d($dayN), 'svc' => $svc, 'ch' => 'email'];
$ev = fn(array $people, array $ids, int $dayN = 0, array $ledger = []) => oaEval($W, $run($ids), ['people' => $people], $d($dayN), $ledger);

/* ================= journey 1: members not playing */
$J1 = ['members-not-playing'];
$F1 = [
    $p('m14', ['plan' => $mem, 'visits' => 9, 'last_visit' => $at(-14), 'visit_log' => [$at(-14)]]),                       // 14 days: step 1 today
    $p('m30', ['plan' => $mem, 'visits' => 9, 'last_visit' => $at(-30), 'visit_log' => [$at(-30)]]),                       // 30 days: step 2 today
    $p('m45', ['plan' => $mem, 'visits' => 9, 'last_visit' => $at(-45), 'visit_log' => [$at(-45)]]),                       // 45 days: step 3 today
    $p('mback', ['plan' => $mem, 'visits' => 9, 'last_visit' => $at(-3), 'visit_log' => [$at(-17), $at(-3)]]),             // was away 14 days, came back 3 days ago: exit
    $p('mpoll', ['plan' => $mem, 'visits' => 9, 'last_visit' => $at(-30), 'visit_log' => [$at(-30)], 'checkins' => [$at(-1, '18:00')]]),   // the poll saw a check-in yesterday: exit
    $p('msusp', ['plan' => ['status' => 'Suspended', 'paid' => false] + $mem, 'visits' => 9, 'last_visit' => $at(-14), 'visit_log' => [$at(-14)]]),   // suspended: not an active member
    $p('mnew', ['plan' => ['start' => $at(-5)] + $mem, 'visits' => 2, 'last_visit' => $at(-14), 'visit_log' => [$at(-14)]]),               // joined 5 days ago: welcome journey
    $p('mnoc', ['plan' => $mem, 'email_ok' => false, 'visits' => 9, 'last_visit' => $at(-14), 'visit_log' => [$at(-14)]]),
    $p('mnever', ['plan' => $mem]),                                                                                          // never checked in: nothing to count from
    $p('mdrop', ['plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => $at(-100), 'status' => 'Active', 'paid_type' => false], 'visits' => 9, 'last_visit' => $at(-14), 'visit_log' => [$at(-14)]]),
    $p('mstaff', ['plan' => $mem, 'tags' => ['staff'], 'visits' => 9, 'last_visit' => $at(-14), 'visit_log' => [$at(-14)]]),
];
$r = $ev($F1, $J1);
t($ok($x = $row($r, $J1[0], 'm14', 0)) && $hm($x) === '10:00', 'journey 1: an active member with no check-in for 14 days: the "we miss you" at 10 am');
t($ok($row($r, $J1[0], 'm30', 1)) && !$row($r, $J1[0], 'm30', 0) && $ok($row($r, $J1[0], 'm45', 2)), 'journey 1: 30 days re-engages, 45 days suggests programming (each on its own day)');
t(!$row($r, $J1[0], 'mback') && !$row($r, $J1[0], 'mpoll'), 'journey 1: exit as soon as they check in (the roster\'s or the poll\'s): no step is made for the absence that ended');
t(($x = $row($r, $J1[0], 'msusp')) && !$x['ok'] && str_contains($x['why'], 'not on a paid plan'), 'journey 1: a suspended plan is not an active member');
t(($x = $row($r, $J1[0], 'mnew')) && !$x['ok'] && str_contains($x['why'], 'welcome journey'), 'journey 1: a plan that started 5 days ago is left to the welcome journey');
t(($x = $row($r, $J1[0], 'mnoc')) && !$x['ok'] && str_contains($x['why'], 'opted in'), 'journey 1: marketing consent needed');
t(!$row($r, $J1[0], 'mnever') && ($x = $row($r, $J1[0], 'mdrop')) && !$x['ok'], 'journey 1: someone who never checked in has nothing to count from; a Drop In account is not a paid member');
t(($x = $row($r, $J1[0], 'mstaff')) && !$x['ok'] && str_contains($x['why'], 'staff'), 'journey 1: staff left out');
/* once per absence, re-entry only after a new check-in and a new absence */
$L1 = [$L($J1[0], 0, 'm14', 0, oaTs($W, $at(-14)) ?? 0)];
$r2 = $ev($F1, $J1, 1, $L1);
t(!$row($r2, $J1[0], 'm14', 0), 'journey 1: a step already sent for this absence is not made again, on its day or in the days it could wait');
$F1b = [$p('mre', ['plan' => $mem, 'visits' => 9, 'last_visit' => $at(-14), 'visit_log' => [$at(-80), $at(-60), $at(-14)]])];
$Lold = [$L($J1[0], 0, 'mre', -40, oaTs($W, $at(-80)) ?? 0), $L($J1[0], 1, 'mre', -20, oaTs($W, $at(-80)) ?? 0)];
t($ok($row($ev($F1b, $J1, 0, $Lold), $J1[0], 'mre', 0)), 'journey 1: after a check-in and a new absence it starts again (the old absence\'s emails do not count)');
/* waiting: held back by the cap for up to 5 days, then goes */
$Lc = [$L('google-review', 0, 'm14', -6), $L('google-review', 0, 'm14', -5)];
t(($x = $row($ev($F1, $J1, 0, $Lc), $J1[0], 'm14', 0)) && !$x['ok'] && str_contains($x['why'], 'cap (2 in 7 days), waits'), 'journey 1: over the cap it waits (and says so)');
t($ok($x = $row($ev($F1, $J1, 2, $Lc), $J1[0], 'm14', 0)) && $x['due'] === (oaQuiet($W, oaDue($W, $by[$J1[0]]['steps'][0], oaTs($W, $at(-14)) ?? 0) + 2 * OB_DAY)), 'journey 1: two days later the cap has room and the held-back email goes');
$Ls = [$L('google-review', 0, 'm14', 3), $L('google-review', 0, 'm14', 4)];
t(($x = $row($ev($F1, $J1, 5, $Ls), $J1[0], 'm14', 0)) && !$x['ok'] && str_contains($x['why'], 'skipped after waiting 5 days'), 'journey 1: after 5 days of waiting it is skipped');

/* ================= journey 2: regulars who are not members */
$J2 = ['regulars-to-members'];
$vis = fn(array $days) => array_map(fn($n) => $at($n), $days);
$F2 = [
    $p('r3', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2])]),                                    // 3 in 60 days
    $p('r2', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-10, -2])]),                                         // only 2
    $p('rold', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-70, -62, -2])]),                                 // the other two are older than 60 days
    $p('rns', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2]), 'ns_log' => $vis([-40])]),         // a no-show row counts, as on the numbers page
    $p('rmem', ['plan' => $mem, 'visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2])]),
    $p('rsus', ['plan' => ['status' => 'Suspended', 'paid' => false] + $mem, 'visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2])]),
    $p('remp', ['plan' => ['name' => 'Employee', 'paid' => false, 'start' => $at(-100), 'status' => 'Active', 'paid_type' => false], 'visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2])]),
    $p('rdrop', ['plan' => ['name' => 'Peak Drop In', 'paid' => false, 'start' => $at(-100), 'status' => 'Active', 'paid_type' => false], 'visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2])]),
    $p('rfee', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2]), 'fees' => [[$d(-40), 100.0], [$d(-10), 100.0], [$d(-2), 100.0]]]),   // $300 in 60 days: $150 a month
    $p('rfee2', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2]), 'fees' => [[$d(-10), 50.0], [$d(-2), 50.0]]]),                          // $100: $50 a month, under the plan
    $p('rolds', ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2]), 'fees' => [[$d(-80), 900.0]]]),                                       // fees outside 60 days do not count
];
$r = $ev($F2, $J2);
t($ok($x = $row($r, $J2[0], 'r3', 0)) && $hm($x) === '10:00' && $x['ctx']['visits_60'] === '3', 'journey 2: 3 check-ins in 60 days and no plan: the first email goes, with their own count');
t(!$row($r, $J2[0], 'r2') && !$row($r, $J2[0], 'rold'), 'journey 2: 2 check-ins, or 3 with two older than 60 days, are not regulars');
t($ok($row($r, $J2[0], 'rns', 0)), 'journey 2: counted as the numbers page counts (a no-show row is a row)');
t(($x = $row($r, $J2[0], 'rmem')) && !$x['ok'] && str_contains($x['why'], 'paid plan') && ($y = $row($r, $J2[0], 'rsus')) && !$y['ok'] && str_contains($y['why'], 'plan suspended') && ($z = $row($r, $J2[0], 'remp')) && !$z['ok'], 'journey 2: members, a suspended plan and staff/comp plans are not pitched');
t($ok($row($r, $J2[0], 'rdrop', 0)), 'journey 2: a Drop In account is a non-member');
$sl = fn(string $id) => $row($r, $J2[0], $id, 0)['ctx']['saving_line'] ?? '';
t(str_contains($sl('r3'), 'Drop In court time is $12 an hour') && str_contains($sl('r3'), 'Peak Play is $39 a month plus $7 an hour') && str_contains($sl('r3'), 'about 8 hours a month covers the $39') && str_contains($sl('r3'), 'Peak Flex is $99 a month with no hourly court fees'), 'journey 2: with no fee data, the saving line is the plan prices from the membership-type list');
t(str_contains($sl('rfee'), 'about $300 in court fees (about $150 a month)') && str_contains($sl('rfee'), 'about $51 a month less'), 'journey 2: their own court fees ($300 in 60 days) against Peak Flex ($99): $51 a month less');
t(str_contains($sl('rfee2'), 'about $100 in court fees (about $50 a month)') && !str_contains($sl('rfee2'), 'less'), 'journey 2: no saving is claimed when their fees are lower than the plan');
t(!str_contains($sl('rolds'), '900') && str_contains($sl('rolds'), 'Drop In court time'), 'journey 2: fees older than 60 days are not counted');
/* one follow-up 14 days later, only if the first went and they have not joined */
$a1 = oaTs($W, $d(-14) . 'T00:00:00') ?? 0; $Lf = [$L($J2[0], 0, 'r3', -14, $a1)];
$old5 = $vis([-50, -40, -30, -10, -2]);   /* a regular since 14 days ago (3 in the 60 days to then) and still one */
$F2f = [$p('r3', ['visits' => 9, 'last_visit' => $at(-2), 'visit_log' => $old5]), $p('rj', ['plan' => ['start' => $at(-5)] + $mem, 'visits' => 9, 'last_visit' => $at(-2), 'visit_log' => $old5]), $p('rno', ['visits' => 9, 'last_visit' => $at(-2), 'visit_log' => $old5])];
$Lf[] = $L($J2[0], 0, 'rj', -14, $a1);
$rf = $ev($F2f, $J2, 0, $Lf);
t($ok($x = $row($rf, $J2[0], 'r3', 1)) && $hm($x) === '10:00', 'journey 2: the follow-up goes 14 days after the first email');
t(!$row($rf, $J2[0], 'rno', 1) && !$row($rf, $J2[0], 'r3', 0), 'journey 2: no follow-up if the first never went, and no second first-email inside the cooldown');
t(($x = $row($rf, $J2[0], 'rj', 1)) && !$x['ok'], 'journey 2: exit when they buy a membership (no follow-up)');
$Lcd = [$L($J2[0], 0, 'r3', -30, 1), $L($J2[0], 1, 'r3', -16, 1)];
t(!array_filter($ev($F2f, $J2, 0, $Lcd), fn($x) => $x['p'] === 'r3' && $x['ok']), 'journey 2: cooldown 90 days: after the two emails nobody gets a third for 90 days');
$Lcd2 = [$L($J2[0], 0, 'r3', -91, 1), $L($J2[0], 1, 'r3', -77, 1)];
t($ok($row($ev($F2f, $J2, 0, $Lcd2), $J2[0], 'r3', 0)), 'journey 2: after 90 days they are eligible again');
$big = []; for ($i = 0; $i < 35; $i++) $big[] = $p('big' . $i, ['visits' => 5, 'last_visit' => $at(-2), 'visit_log' => $vis([-40, -10, -2])]);
t(count(array_filter($ev($big, $J2), fn($x) => $x['ok'])) === 30, 'journey 2: at most 30 a day, so the people who already qualify are eased in');

/* ================= journey 3: first visit, no return */
$J3 = ['first-visit-no-return'];
$F3 = [
    $p('f7', ['visits' => 1, 'first_visit' => $at(-7), 'last_visit' => $at(-7), 'visit_log' => $vis([-7])]),
    $p('f14', ['visits' => 1, 'first_visit' => $at(-14), 'last_visit' => $at(-14), 'visit_log' => $vis([-14])]),
    $p('f30', ['visits' => 1, 'first_visit' => $at(-30), 'last_visit' => $at(-30), 'visit_log' => []]),
    $p('fret', ['visits' => 2, 'first_visit' => $at(-7), 'second_visit' => $at(-3), 'last_visit' => $at(-3), 'visit_log' => $vis([-7, -3])]),            // came back
    $p('fpoll', ['visits' => 1, 'first_visit' => $at(-7), 'last_visit' => $at(-7), 'visit_log' => $vis([-7]), 'checkins' => [$at(-1, '18:00')]]),       // the poll saw them back
    $p('fppu', ['visits' => 1, 'first_visit' => $at(-7), 'last_visit' => $at(-7), 'visit_log' => $vis([-7]), 'ppu' => true]),
    $p('fmem', ['plan' => $mem, 'visits' => 1, 'first_visit' => $at(-7), 'last_visit' => $at(-7), 'visit_log' => $vis([-7])]),
    $p('fnoc', ['email_ok' => false, 'visits' => 1, 'first_visit' => $at(-7), 'last_visit' => $at(-7), 'visit_log' => $vis([-7])]),
];
$r = $ev($F3, $J3);
t($ok($row($r, $J3[0], 'f7', 0)) && $ok($row($r, $J3[0], 'f14', 1)) && $ok($row($r, $J3[0], 'f30', 2)), 'journey 3: 7, 14 and 30 days after a first visit with no return, one step each');
t(!$row($r, $J3[0], 'fret') && !$row($r, $J3[0], 'fpoll'), 'journey 3: exit on any new check-in, from the roster or the poll');
t(($x = $row($r, $J3[0], 'fppu')) && !$x['ok'] && str_contains($x['why'], 'PPU') && ($y = $row($r, $J3[0], 'fmem')) && !$y['ok'] && str_contains($y['why'], 'paid plan') && ($z = $row($r, $J3[0], 'fnoc')) && !$z['ok'], 'journey 3: left out: the free-class / PPU journey, members, no consent');
$Lfc = [$L('google-review', 0, 'f7', -2), $L('birthday', 0, 'f7', -1)];
t(($x = $row($ev($F3, $J3, 0, $Lfc), $J3[0], 'f7', 0)) && !$x['ok'] && str_contains($x['why'], 'same week (birthday)'), 'journey 3: a birthday email in the last 7 days: no second email that week (it waits)');
t(($x = $row($ev($F3, $J3, 0, [$L('win-back', 0, 'f7', -3)]), $J3[0], 'f7', 0)) && !$x['ok'] && str_contains($x['why'], 'same week (win-back)'), 'journey 3: nor in the week of a win-back');

/* ================= journey 4: visit milestones */
$J4 = ['visit-milestones'];
$ms = fn(array $m) => array_map(fn($n) => $n, $m);
$F4 = [
    $p('v10', ['visits' => 10, 'last_visit' => $at(-1, '17:00'), 'milestones' => [10 => $at(-1, '17:00')]]),                                  // the 10th yesterday evening: today 10 am
    $p('vold', ['visits' => 30, 'last_visit' => $at(-3), 'milestones' => [10 => $at(-200), 25 => $at(-40)]]),                              // long ago: nothing now
    $p('v25', ['visits' => 24, 'last_visit' => $at(-5), 'milestones' => [10 => $at(-200)], 'checkins' => [$at(-1, '12:00'), $at(0, '07:00')]]), // roster had 24; the poll saw the 25th yesterday
    $p('v100', ['visits' => 100, 'last_visit' => $at(-1, '09:00'), 'milestones' => [10 => $at(-300), 25 => $at(-200), 50 => $at(-100), 100 => $at(-1, '09:00')]]),
    $p('vnoc', ['email_ok' => false, 'visits' => 10, 'last_visit' => $at(-1, '17:00'), 'milestones' => [10 => $at(-1, '17:00')]]),
];
$r = $ev($F4, $J4);
t($ok($x = $row($r, $J4[0], 'v10', 0)) && $hm($x) === '10:00' && !$row($r, $J4[0], 'v10', 1), 'journey 4: the morning after the 10th visit: the 10-visit email only');
t(!$row($r, $J4[0], 'vold'), 'journey 4: milestones passed long ago are not sent');
t($ok($row($r, $J4[0], 'v25', 1)) && $ok($row($r, $J4[0], 'v100', 3)) && !$row($r, $J4[0], 'v100', 2), 'journey 4: the 25th seen by the poll counts (24 + 1); the 100th has its own email');
t(($x = $row($r, $J4[0], 'vnoc')) && !$x['ok'] && str_contains($x['why'], 'opted in'), 'journey 4: marketing consent needed');
$words = json_encode($by[$J4[0]]['steps']); t(!preg_match('/discount|% off|free |offer(?!ing)|coupon|reward/i', preg_replace('/\[DRAFT[^\]]*\]/', '', $words)), 'journey 4: recognition only: no offer, discount or reward in the words');
t(!$row($ev($F4, $J4, 1, [$L($J4[0], 0, 'v10', 0, oaTs($W, $at(-1, '17:00')) ?? 0)]), $J4[0], 'v10', 0), 'journey 4: once per person, ever');
t(($x = $row($ev($F4, $J4, 3, [$L($J4[0], 0, 'v10', 0, 5)]), $J4[0], 'v10', 0)) === null || !$x['ok'], 'journey 4: a milestone already sent is never sent again, however late');
/* held back by the cap or a birthday, it waits up to 7 days */
$Lm = [$L('birthday', 0, 'v10', -2)];
t(($x = $row($ev($F4, $J4, 0, $Lm), $J4[0], 'v10', 0)) && !$x['ok'] && str_contains($x['why'], 'same week (birthday)'), 'journey 4: a birthday email 2 days ago: it waits');
t($ok($row($ev($F4, $J4, 6, $Lm), $J4[0], 'v10', 0)), 'journey 4: 6 days later the week is clear and it goes');

/* ================= the shared cap and the order */
$both = [$p('x', ['visits' => 10, 'last_visit' => $at(-1, '17:00'), 'milestones' => [10 => $at(-1, '17:00')], 'visit_log' => $vis([-40, -10, -1])])];   // a regular who also made their 10th visit
$rb = $ev($both, ['regulars-to-members', 'visit-milestones'], 0, [$L('google-review', 0, 'x', -2)]);
t($ok($row($rb, 'visit-milestones', 'x', 0)) && ($x = $row($rb, 'regulars-to-members', 'x', 0)) && !$x['ok'] && str_contains($x['why'], 'over the cap (2 in 7 days)'), 'the cap: with room for one, the recognition (priority 30) goes and the membership pitch (80) yields');
$rb2 = $ev($both, ['regulars-to-members', 'visit-milestones']);
t(count(array_filter($rb2, fn($x) => $x['ok'])) === 2, 'the cap: two a week is allowed');
$Lsv = [$L('welcome-play', 0, 'x', -1, 0, true), $L('welcome-play', 0, 'x', -2, 0, true), $L('payment-failed', 0, 'x', -3, 0, true)];
t(count(array_filter($ev($both, ['regulars-to-members', 'visit-milestones'], 0, $Lsv), fn($x) => $x['ok'])) === 2, 'the cap: service emails are not counted');
$Lmk = [$L('google-review', 0, 'x', -1), $L('win-back', 0, 'x', -4)];
t(count(array_filter($ev($both, ['regulars-to-members', 'visit-milestones'], 0, $Lmk), fn($x) => $x['ok'])) === 0, 'the cap: two marketing emails in 7 days and no third, whatever the journey');
t($by['birthday']['priority'] < $by['visit-milestones']['priority'] && $by['visit-milestones']['priority'] < $by['first-visit-no-return']['priority'] && $by['first-visit-no-return']['priority'] < $by['members-not-playing']['priority'] && $by['members-not-playing']['priority'] < $by['win-back']['priority'] && $by['win-back']['priority'] < $by['regulars-to-members']['priority'], 'the order: birthday, milestones, first visit, not playing, win-back, regulars pitch');
t(in_array('visit-milestones', $by['birthday']['apart'], true) && in_array('regulars-to-members', $by['win-back']['apart'], true), 'birthday and win-back keep a week apart from the four');

/* ================= the week and shadow runs on the same rules */
oaW('ws/peak/people.json', ['people' => array_merge($F1, $F2, $F3, $F4), 'compare' => [], 'at' => obNow(), 'source' => 'test']);
$As = oaAutos('peak'); foreach ($As as $i => $a) if (in_array($a['id'], ['members-not-playing', 'regulars-to-members', 'first-visit-no-return', 'visit-milestones', 'birthday', 'win-back'], true)) $As[$i]['state'] = 'Shadow'; oaAutosSave('peak', $As);
$wk = oaWeekAll($W, oaAutos('peak'));
t($wk['members-not-playing']['sends'] >= 3 && $wk['regulars-to-members']['sends'] >= 1 && $wk['first-visit-no-return']['sends'] >= 3 && $wk['visit-milestones']['sends'] >= 3, 'the week view counts each journey (' . $wk['members-not-playing']['sends'] . ', ' . $wk['regulars-to-members']['sends'] . ', ' . $wk['first-visit-no-return']['sends'] . ', ' . $wk['visit-milestones']['sends'] . ')');
$sd = oaShadowDay($W, $today);
t(count(array_filter($sd['rows'], fn($x) => $x['ok'])) > 0 && !array_filter($sd['rows'], fn($x) => preg_match('/[^•]{2,}@/u', (string) $x['email'])), 'the shadow run counts and masks: no whole address in a row');
$per = []; foreach (oaLedger('peak') as $l) $per[$l['p']][] = $l;
t(max(array_map('count', $per)) <= 2, 'the shadow day gives nobody more than 2 marketing emails (the cap holds in the run itself)');
t(oaWs('peak')['sending']['on'] === false && empty(oaWs('peak')['sending']['nlOn']), 'sending is still off after the runs');
echo "peak4: $P passed, $F failed\n"; exit($F ? 1 : 0);
