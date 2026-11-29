<?php
declare(strict_types=1);
/* Outbox automations: connectors (29 Nov 2026). A connector turns a client's own system into FACTS, the one shape the rules engine reads
 * (people.json). Adding a source = writing something that produces facts and hands them to oaIngest (php cli.php ingest <ws> < facts.json).
 *   demo           made-up people, generated here, relative to today (the Demo club workspace)
 *   csv            a list uploaded in Settings (email, first name, consent, plan, dates): for a client with no system to connect
 *   courtreserve   read-only CourtReserve (connectors/courtreserve.mjs runs where the key is and pipes facts to ingest). Not scheduled.
 * Later: Square, the Traverse and Sixfold apps. Every connector is READ-ONLY toward the client's system.
 * Facts keep only what the rules need: id, email, first name, consent and the trigger facts. Never addresses, phones, birth dates (month only). */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const OA_CONNECTORS = [
    'none' => ['name' => 'No connector yet', 'where' => 'nowhere: no people are read in', 'readOnly' => true],
    'demo' => ['name' => 'Demo (made-up people)', 'where' => 'here, regenerated each day', 'readOnly' => true],
    'csv' => ['name' => 'A list (CSV upload)', 'where' => 'uploaded in Settings', 'readOnly' => true],
    'courtreserve' => ['name' => 'CourtReserve (read only)', 'where' => 'the cloud computer reads CourtReserve and sends the facts here', 'readOnly' => true],
];

/** the connector interface: whatever a connector sends, only these fields are kept */
function oaFactsClean(array $raw, string $source): array {
    $s = fn($v, int $n = 120) => mb_substr(trim((string) $v), 0, $n);
    $t = fn($v) => $v === null || $v === '' ? null : (is_int($v) ? $v : $s($v, 32));
    $P = [];
    foreach ((array) ($raw['people'] ?? []) as $p) {
        if (!is_array($p) || $s($p['id'] ?? '') === '') continue;
        $pl = is_array($p['plan'] ?? null) ? ['name' => $s($p['plan']['name'] ?? '', 60), 'paid' => !empty($p['plan']['paid']), 'start' => $t($p['plan']['start'] ?? null)] : null;
        $P[] = ['id' => $s($p['id'], 40), 'email' => $s($p['email'] ?? '', 160), 'first_name' => $s($p['first_name'] ?? '', 40), 'email_ok' => !empty($p['email_ok']), 'unsubscribed' => !empty($p['unsubscribed']),
            'tags' => array_values(array_map(fn($x) => strtolower($s($x, 24)), array_slice((array) ($p['tags'] ?? []), 0, 8))), 'plan' => $pl, 'prev_paid' => !empty($p['prev_paid']),
            'plan_ended' => $t($p['plan_ended'] ?? null), 'created' => $t($p['created'] ?? null),
            'checkins' => array_values(array_map($t, array_slice((array) ($p['checkins'] ?? []), -60))), 'checkins_before' => max(0, (int) ($p['checkins_before'] ?? 0)),
            'bookings' => array_values(array_map(fn($b) => ['cat' => $s($b['cat'] ?? '', 60), 'start' => $t($b['start'] ?? null), 'end' => $t($b['end'] ?? null), 'attended' => isset($b['attended']) ? (bool) $b['attended'] : null], array_slice(array_filter((array) ($p['bookings'] ?? []), 'is_array'), -20))),
            'jobs' => array_values(array_map(fn($j) => ['done' => $t($j['done'] ?? null), 'kind' => $s($j['kind'] ?? '', 40)], array_slice(array_filter((array) ($p['jobs'] ?? []), 'is_array'), -20))),
            'birth_month' => ($m = (int) ($p['birth_month'] ?? 0)) >= 1 && $m <= 12 ? $m : null];
    }
    $C = []; foreach ((array) ($raw['compare'] ?? []) as $c) if (is_array($c) && $s($c['p'] ?? '') !== '' && $s($c['key'] ?? '') !== '') $C[] = ['p' => $s($c['p'], 40), 'key' => $s($c['key'], 40), 'at' => $t($c['at'] ?? null)];
    $X = []; foreach ((array) ($raw['suppress'] ?? []) as $x) if (is_array($x) && $s($x['p'] ?? '') !== '') $X[] = ['p' => $s($x['p'], 40), 'why' => $s($x['why'] ?? 'unsubscribed', 60)];
    return ['source' => $source, 'at' => obNow(), 'day' => $s($raw['day'] ?? '', 10), 'people' => $P, 'compare' => $C, 'suppress' => $X, 'counts' => ['people' => count($P), 'compare' => count($C), 'suppress' => count($X)]];
}
/** keep a connector's facts for a workspace. Anyone the source says has unsubscribed, bounced or complained goes on the suppression list
 *  first (and stays there: a later "yes" in the source never takes them off). */
function oaIngest(array $W, array $raw, string $source): array {
    $F = oaFactsClean($raw, $source); $ws = (string) $W['id'];
    $ids = []; foreach ($F['people'] as $p) if ($p['unsubscribed']) $ids[] = $p['id'];
    $n = oaSupAdd($ws, $ids, [], 'unsubscribed in ' . $source, $source);
    $byWhy = []; foreach ($F['suppress'] as $x) $byWhy[$x['why']][] = $x['p'];
    foreach ($byWhy as $why => $list) $n += oaSupAdd($ws, $list, [], $why, $source);
    unset($F['suppress']); oaW('ws/' . $ws . '/people.json', $F);
    oaLog($ws, ['by' => $source, 'what' => 'facts in: ' . count($F['people']) . ' people, ' . count($F['compare']) . ' comparison sends, ' . $n . ' new on the suppression list']);
    return ['people' => count($F['people']), 'compare' => count($F['compare']), 'suppressedNew' => $n];
}

/* ---- csv: email,first_name,consent,plan,paid,plan_start,created,birth_month,tags (header row; any order; missing columns are fine) */
function oaCsvFacts(string $csv): array {
    $rows = array_map('str_getcsv', preg_split('/\r\n|\n|\r/', trim($csv)) ?: []); if (count($rows) < 2) return ['people' => []];
    $h = array_map(fn($x) => strtolower(trim((string) $x)), array_shift($rows)); $P = [];
    foreach ($rows as $i => $r) {
        $x = []; foreach ($h as $j => $k) $x[$k] = trim((string) ($r[$j] ?? '')); if (($x['email'] ?? '') === '') continue;
        $yes = fn($v) => in_array(strtolower((string) $v), ['1', 'y', 'yes', 'true', 'opted in', 'opted-in'], true);
        $P[] = ['id' => 'csv-' . substr(oaEmailHash($x['email']), 0, 16), 'email' => $x['email'], 'first_name' => $x['first_name'] ?? '', 'email_ok' => $yes($x['consent'] ?? ''),
            'plan' => ($x['plan'] ?? '') !== '' ? ['name' => $x['plan'], 'paid' => $yes($x['paid'] ?? ''), 'start' => $x['plan_start'] ?? null] : null, 'created' => $x['created'] ?? null,
            'birth_month' => (int) ($x['birth_month'] ?? 0), 'tags' => array_filter(array_map('trim', explode(';', $x['tags'] ?? '')))];
    }
    return ['people' => $P];
}

/* ---- demo: made-up people around today, so every screen has something to show. The same day gives the same people. */
const OA_DEMO_FIRST = ['Alex', 'Jordan', 'Riley', 'Casey', 'Sam', 'Taylor', 'Morgan', 'Jamie', 'Drew', 'Avery', 'Quinn', 'Rowan', 'Skyler', 'Reese', 'Parker', 'Hayden', 'Emerson', 'Finley', 'Harper', 'Logan'];
const OA_DEMO_LAST = ['Sample', 'Example', 'Testcase', 'Demo', 'Placeholder', 'Madeup', 'Fakename', 'Specimen'];
function oaDemoFacts(array $W, string $today): array {
    mt_srand(crc32('oa-demo|' . $today)); $P = []; $C = [];
    $at = fn(string $day, int $h, int $m = 0) => $day . 'T' . sprintf('%02d:%02d:00', $h, $m);
    for ($i = 0; $i < 72; $i++) {
        $f = OA_DEMO_FIRST[$i % count(OA_DEMO_FIRST)]; $l = OA_DEMO_LAST[intdiv($i, count(OA_DEMO_FIRST)) % count(OA_DEMO_LAST)];
        $p = ['id' => 'demo-' . ($i + 1), 'email' => strtolower($f . '.' . $l . ($i + 1)) . '@example.com', 'first_name' => $i % 17 === 5 ? '' : $f, 'email_ok' => $i % 9 !== 4, 'unsubscribed' => $i % 23 === 7,
            'tags' => $i % 31 === 3 ? ['staff'] : ($i === 40 ? ['test'] : []), 'plan' => null, 'created' => $at(oaAddDays($today, -400 + $i), 10), 'checkins' => [], 'checkins_before' => mt_rand(0, 3), 'bookings' => [], 'birth_month' => mt_rand(1, 12)];
        if ($i % 29 === 11) $p['email'] = '';
        $k = $i % 6; $d = -mt_rand(0, 6);
        if ($k === 0) { $p['plan'] = ['name' => ['Starter', 'Play', 'Unlimited'][$i % 3], 'paid' => true, 'start' => $at(oaAddDays($today, $d), 15, 20)]; $p['prev_paid'] = $i % 12 === 6; }
        elseif ($k === 1) $p['created'] = $at(oaAddDays($today, $d), 18, 5);
        elseif ($k === 2) { $cd = oaAddDays($today, mt_rand(-2, 2)); $p['bookings'][] = ['cat' => 'Intro class', 'start' => $at($cd, 18), 'end' => $at($cd, 19, 30), 'attended' => $cd < $today ? $i % 4 !== 2 : null]; if ($i % 10 === 2 && $cd < $today) $p['plan'] = ['name' => 'Starter', 'paid' => true, 'start' => $at($today, 9)]; }
        elseif ($k === 3) { $p['checkins_before'] = 3; for ($j = 0; $j < mt_rand(1, 6); $j++) $p['checkins'][] = $at(oaAddDays($today, $d + $j - 3), 17, 10); }
        elseif ($k === 4) { $p['birth_month'] = (int) substr($today, 5, 2); }
        else { $p['plan_ended'] = $at(oaAddDays($today, -mt_rand(10, 50)), 0); }
        $P[] = $p;
        if (in_array($k, [0, 1, 3], true) && $i % 4 !== 1) $C[] = ['p' => $p['id'], 'key' => ['welcome', 'new-account', 0, 'review'][$k], 'at' => $at(oaAddDays($today, $d + 1), 8, 30)];
    }
    $C[] = ['p' => 'demo-70', 'key' => 'review', 'at' => $at($today, 8, 30)];   /* the old system sent one we would not */
    return ['day' => $today, 'people' => $P, 'compare' => $C, 'suppress' => [['p' => 'demo-15', 'why' => 'bounced in the old system']]];
}
function oaDemoRefresh(array $W): void { $F = (array) oaJ('ws/' . $W['id'] . '/people.json', []); $t = oaDay($W); if (($F['day'] ?? '') !== $t) oaIngest($W, oaDemoFacts($W, $t), 'demo'); }
