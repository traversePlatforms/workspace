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
    'sixfold-app' => ['name' => 'The Sixfold field app (read only)', 'where' => 'here, reading the app\'s own files on this server every 10 minutes', 'readOnly' => true],
    'traverse-app' => ['name' => 'Traverse sign-ups and billing (read only)', 'where' => 'here, reading Traverse\'s own files on this server every 10 minutes', 'readOnly' => true],
    'courtreserve' => ['name' => 'CourtReserve (read only)', 'where' => 'the cloud computer reads CourtReserve and sends the facts here', 'readOnly' => true],
];

/** 5 Dec 2026 (Cammie's blueprint journeys): the roster's visit facts, kept only when the source sent them (the poll does not). Counts and
 *  dates only: completed visits, the first, second and 10th/25th/50th/100th, the last 75 days of check-in rows, court fees paid, and whether
 *  they ever signed up for a free class. Nothing here names or locates anyone. */
const OA_VISIT_KEYS = ['visits', 'first_visit', 'second_visit', 'milestones', 'visit_log', 'ns_log', 'fees', 'ppu'];
function oaVisitFactsClean(array $p, callable $t): array {
    if (!array_key_exists('visits', $p)) return [];
    $ms = []; foreach ((array) ($p['milestones'] ?? []) as $n => $v) if (in_array((int) $n, [10, 25, 50, 100], true) && ($x = $t($v)) !== null) $ms[(int) $n] = $x;
    $fees = []; foreach (array_slice((array) ($p['fees'] ?? []), -200) as $f) if (is_array($f) && count($f) >= 2) $fees[] = [mb_substr((string) $f[0], 0, 10), round((float) $f[1], 2)];
    return ['visits' => max(0, (int) $p['visits']), 'first_visit' => $t($p['first_visit'] ?? null), 'second_visit' => $t($p['second_visit'] ?? null), 'milestones' => (object) $ms,
        'visit_log' => array_values(array_filter(array_map($t, array_slice((array) ($p['visit_log'] ?? []), -400)))), 'ns_log' => array_values(array_filter(array_map($t, array_slice((array) ($p['ns_log'] ?? []), -400)))),
        'fees' => $fees, 'ppu' => !empty($p['ppu'])];
}
/** the connector interface: whatever a connector sends, only these fields are kept */
function oaFactsClean(array $raw, string $source): array {
    $s = fn($v, int $n = 120) => mb_substr(trim((string) $v), 0, $n);
    $t = fn($v) => $v === null || $v === '' ? null : (is_int($v) ? $v : $s($v, 32));
    $P = [];
    foreach ((array) ($raw['people'] ?? []) as $p) {
        if (!is_array($p) || $s($p['id'] ?? '') === '') continue;
        $pl = is_array($p['plan'] ?? null) ? ['name' => $s($p['plan']['name'] ?? '', 60), 'paid' => !empty($p['plan']['paid']), 'start' => $t($p['plan']['start'] ?? null)] : null;
        /* 2 Dec 2026 (failed payments): the plan's status, whether its TYPE is a paid plan, the next payment date and the earliest unpaid dues charge */
        if ($pl && isset($p['plan']['status'])) $pl += ['status' => $s($p['plan']['status'], 20), 'paid_type' => !empty($p['plan']['paid_type']), 'due' => $t($p['plan']['due'] ?? null), 'unpaid' => $t($p['plan']['unpaid'] ?? null)];
        $P[] = ['id' => $s($p['id'], 40), 'email' => $s($p['email'] ?? '', 160), 'first_name' => $s($p['first_name'] ?? '', 40), 'email_ok' => !empty($p['email_ok']), 'unsubscribed' => !empty($p['unsubscribed']),
            'tags' => array_values(array_map(fn($x) => strtolower($s($x, 24)), array_slice((array) ($p['tags'] ?? []), 0, 8))), 'plan' => $pl, 'prev_paid' => !empty($p['prev_paid']),
            'plan_ended' => $t($p['plan_ended'] ?? null), 'created' => $t($p['created'] ?? null),
            'checkins' => array_values(array_map($t, array_slice((array) ($p['checkins'] ?? []), -60))), 'checkins_before' => max(0, (int) ($p['checkins_before'] ?? 0)),
            'bookings' => array_values(array_map(fn($b) => ['cat' => $s($b['cat'] ?? '', 60), 'name' => $s($b['name'] ?? '', 100), 'start' => $t($b['start'] ?? null), 'end' => $t($b['end'] ?? null), 'attended' => isset($b['attended']) ? (bool) $b['attended'] : null, 'checkin' => $t($b['checkin'] ?? null)], array_slice(array_filter((array) ($p['bookings'] ?? []), 'is_array'), -20))),
            'jobs' => array_values(array_map(fn($j) => ['done' => $t($j['done'] ?? null), 'kind' => $s($j['kind'] ?? '', 40), 'owed' => !empty($j['owed']),
                'no' => array_values(array_map(fn($n) => ['k' => $s($n['k'] ?? '', 40), 'why' => $s($n['why'] ?? '', 120)], array_slice(array_filter((array) ($j['no'] ?? []), 'is_array'), 0, 8)))], array_slice(array_filter((array) ($p['jobs'] ?? []), 'is_array'), -20))),
            'birth_month' => ($m = (int) ($p['birth_month'] ?? 0)) >= 1 && $m <= 12 ? $m : null,
            /* 1 Dec 2026 (the Patch rebuild): the last check-in and the last membership dues payment that the source knows of (dates only) */
            'last_visit' => $t($p['last_visit'] ?? null), 'last_dues' => $t($p['last_dues'] ?? null)]
            + oaVisitFactsClean($p, $t);
    }
    $C = []; foreach ((array) ($raw['compare'] ?? []) as $c) if (is_array($c) && $s($c['p'] ?? '') !== '' && $s($c['key'] ?? '') !== '') $C[] = ['p' => $s($c['p'], 40), 'key' => $s($c['key'], 40), 'at' => $t($c['at'] ?? null)];
    $X = []; foreach ((array) ($raw['suppress'] ?? []) as $x) if (is_array($x) && $s($x['p'] ?? '') !== '') $X[] = ['p' => $s($x['p'], 40), 'why' => $s($x['why'] ?? 'unsubscribed', 60)];
    $T = []; foreach ((array) ($raw['suppressSms'] ?? []) as $x) if (is_array($x) && $s($x['p'] ?? '') !== '') $T[] = ['p' => $s($x['p'], 40), 'scope' => ($x['scope'] ?? '') === 'all' ? 'all' : 'promotional', 'why' => $s($x['why'] ?? 'unsubscribed from texts', 60)];
    $N = []; foreach ((array) ($raw['counts'] ?? []) as $x) if (is_array($x) && $s($x['key'] ?? '') !== '') $N[] = ['key' => $s($x['key'], 40), 'day' => $s($x['day'] ?? '', 10), 'n' => max(0, (int) ($x['n'] ?? 0))];
    foreach ($P as $i => $x) $P[$i]['seen'] = obNow();
    return ['source' => $source, 'at' => obNow(), 'day' => $s($raw['day'] ?? '', 10), 'people' => $P, 'compare' => $C, 'suppress' => $X, 'suppressSms' => $T, 'counts' => $N, 'sizes' => ['people' => count($P), 'compare' => count($C), 'suppress' => count($X)]];
}
/** keep a connector's facts for a workspace. Anyone the source says has unsubscribed, bounced or complained goes on the suppression list
 *  first (and stays there: a later "yes" in the source never takes them off). */
function oaIngest(array $W, array $raw, string $source, bool $merge = false): array {
    /* one at a time per workspace (4 Dec 2026): the 10-minute poll and the daily roster come from two timers, and both read people.json, add
       to it and write it back; without the lock whichever wrote last threw the other's people away */
    $d = oaData() . '/ws/' . $W['id']; if (!is_dir($d)) @mkdir($d, 0700, true);
    $lk = @fopen($d . '/people.lock', 'c'); if ($lk) { @chmod($d . '/people.lock', 0600); flock($lk, LOCK_EX); }
    try { return oaIngestLocked($W, $raw, $source, $merge); } finally { if ($lk) { flock($lk, LOCK_UN); fclose($lk); } }
}
function oaIngestLocked(array $W, array $raw, string $source, bool $merge): array {
    $F = oaFactsClean($raw, $source); $ws = (string) $W['id']; $roster = !empty($raw['roster']);
    if ($roster) {
        /* the daily ROSTER (1 Dec 2026): everyone the source has with an email who is opted in to marketing email, for the birthday, the
           win-back and newsletters. Anyone the last roster had and this one has not (they opted out, or lost their email) loses their
           marketing consent here at once; the poll's own people are kept as they are. Comparison sends and counts stay as the poll left them. */
        $old = (array) oaJ('ws/' . $ws . '/people.json', []); $in = []; foreach ($F['people'] as $i => $p) { $F['people'][$i]['roster'] = true; $in[$p['id']] = 1; }
        $prev = (array) ($old['people'] ?? []); $dropped = 0;
        foreach ($prev as $i => $p) if (!empty($p['roster']) && !isset($in[(string) $p['id']])) { $prev[$i]['roster'] = false; $prev[$i]['email_ok'] = false; $dropped++; }
        $F['people'] = oaMergePeople($prev, $F['people']); $F['compare'] = (array) ($old['compare'] ?? []); $F['counts'] = (array) ($old['counts'] ?? []); $F['rosterAt'] = obNow();
        $F['at'] = (int) ($old['at'] ?? obNow()) ?: obNow(); $F['source'] = (string) ($old['source'] ?? $source) ?: $source;
    }
    elseif ($merge) { $old = (array) oaJ('ws/' . $ws . '/people.json', []); $F['people'] = oaMergePeople((array) ($old['people'] ?? []), $F['people']); if (isset($old['rosterAt'])) $F['rosterAt'] = $old['rosterAt']; }
    $ids = []; foreach ($F['people'] as $p) if ($p['unsubscribed']) $ids[] = $p['id'];
    $n = oaSupAdd($ws, $ids, [], 'unsubscribed in ' . $source, $source);
    /* 16 Dec 2026: an old bounce Matthew cleared (oaSupClearBounce, ws/<id>/sup-cleared.json) is not put back by the next import of the same
       old history; an unsubscribe or a complaint always is, and so is any new bounce from Amazon SES (that path keys on the address) */
    $clr = (array) (oaJ('ws/' . $ws . '/sup-cleared.json', [])['ids'] ?? []);
    $byWhy = []; foreach ($F['suppress'] as $x) { if (isset($clr[$x['p']]) && preg_match('/^(bounced|dropped) (in|by) /', (string) $x['why'])) continue; $byWhy[$x['why']][] = $x['p']; }
    foreach ($byWhy as $why => $list) $n += oaSupAdd($ws, $list, [], $why, $source);
    $nt = oaSupSmsAdd($ws, (array) ($F['suppressSms'] ?? []), $source);   /* 2 Dec 2026: CourtReserve's text opt-outs, the do-not-text list */
    unset($F['suppress'], $F['suppressSms']); oaW('ws/' . $ws . '/people.json', $F);
    oaLog($ws, ['by' => $source, 'what' => 'facts in: ' . count($F['people']) . ' people, ' . count($F['compare']) . ' comparison sends, ' . $n . ' new on the suppression list']);
    return ['people' => count($F['people']), 'compare' => count($F['compare']), 'suppressedNew' => $n, 'noTextNew' => $nt] + ($roster ? ['roster' => count($in), 'lostConsent' => $dropped] : []);
}

/** an incremental connector (CourtReserve polls only what changed): this poll's people over the ones already held. A field the poll left
 *  empty keeps its old value (a known person is sent without their email again); check-ins and bookings are added together; anyone not
 *  seen for 45 days is dropped, so only people with something recent are kept. */
function oaMergePeople(array $old, array $new): array {
    $by = []; foreach ($old as $p) $by[(string) $p['id']] = $p;
    foreach ($new as $p) {
        $id = (string) $p['id']; $o = $by[$id] ?? null; if (!$o) { $by[$id] = $p; continue; }
        $skeleton = trim((string) ($p['email'] ?? '')) === '';   /* sent again without a fresh look-up: only its new activity counts */
        if (!$skeleton) foreach ($p as $k => $v) if (!in_array($k, ['checkins', 'bookings', 'jobs', 'checkins_before'], true) && $v !== '' && $v !== null && $v !== []) $o[$k] = $v;
        /* the roster's visit facts replace the old ones whole, even when the new answer is empty (no check-in in 75 days is an answer) */
        foreach (OA_VISIT_KEYS as $k) if (array_key_exists($k, $p)) $o[$k] = $p[$k];
        /* never lowered: a source that does not count earlier visits (the daily roster sends 0) must not make a regular look like a first-timer */
        $o['checkins_before'] = max((int) ($o['checkins_before'] ?? 0), (int) ($p['checkins_before'] ?? 0));
        foreach (['checkins', 'jobs'] as $k) { $all = array_merge((array) ($o[$k] ?? []), (array) ($p[$k] ?? [])); $u = []; foreach ($all as $x) $u[json_encode($x)] = $x; $o[$k] = array_slice(array_values($u), -60); }
        /* a class booking is one class (category + start): a later poll fills in what it now knows (attended, the check-in time, the name), never blanks it */
        $u = []; foreach (array_merge((array) ($o['bookings'] ?? []), (array) ($p['bookings'] ?? [])) as $x) { $bk = ($x['cat'] ?? '') . '|' . ($x['start'] ?? ''); $u[$bk] = isset($u[$bk]) ? array_replace($u[$bk], array_filter((array) $x, fn($v) => $v !== null && $v !== '')) : (array) $x; }
        $o['bookings'] = array_slice(array_values($u), -60);
        $o['seen'] = obNow(); $by[$id] = $o;
    }
    return array_values(array_filter($by, fn($p) => (int) ($p['seen'] ?? 0) >= obNow() - 45 * OB_DAY));
}

/* ---- the Sixfold field app (read only): its own files on this server, the same way the app reads them (rounds.php leadsAllRaw, jobsAll,
 * loadCustomers, followupCfg, nlUnsubs), never written. Person = the lead (sx-<lead id>); a customer with no lead = sxc-<customer id>. A finished
 * job (marked Done) is a job_done anchor; the app's own exclusions come along as that job's "no" list so the shadow says the same thing:
 *   aftercare and follow-up: only a 365 job (the lead came from the 365 website, Meta or Messenger, or has a quote, a signature or a quote
 *   owner; NOT checked: a lead made by a quote-only person, which needs the team file); the follow-up: Don't send on the job (funo), the
 *   follow-up switch off, a job done before the switch went on (past customers had one go, 1 Nov). Unsubscribed = newsletter-unsub.json.
 * Comparison: a365-mail.log (aftercare, followup, by lead) person by person; the newsletter by day as counts. */
function oaJsonLines(string $f): array { $o = []; foreach (@file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) { $j = json_decode($l, true); if (is_array($j)) $o[] = $j; } return $o; }
function oaSixfoldFacts(string $root, array $W): array {
    $R = $root . '/sixfold-data'; if (!is_file($R . '/rounds/jobs.log') || !is_file($R . '/leads/leads.log')) throw new RuntimeException('the Sixfold app\'s files are not there');
    $leads = [];
    foreach (oaJsonLines($R . '/leads/leads.log') as $l) $leads[(string) $l['id']] = $l + ['notes' => []];
    foreach (oaJsonLines($R . '/leads/leadst.log') as $u) {
        $id = (string) ($u['id'] ?? ''); if (!isset($leads[$id])) continue;
        if (!empty($u['undone'])) { unset($leads[$id]); continue; }
        if (!empty($u['note'])) $leads[$id]['notes'][] = (string) $u['note'];
        foreach (['src', 'removed', 'quote', 'sign', 'qown'] as $k) if (array_key_exists($k, $u)) $leads[$id][$k] = $u[$k];
        if (!empty($u['back'])) unset($leads[$id]['removed']);
        if (is_array($u['contact'] ?? null)) foreach (['name', 'email'] as $k) if (isset($u['contact'][$k]) && is_string($u['contact'][$k])) $leads[$id][$k] = $u['contact'][$k];
    }
    $jobs = [];
    foreach (oaJsonLines($R . '/rounds/jobs.log') as $r) {
        $id = (string) ($r['id'] ?? '');
        if (!isset($jobs[$id])) { if (empty($r['crew']) || empty($r['date'])) continue; $jobs[$id] = $r + ['off' => false, 'done' => null]; continue; }
        foreach (['date', 'price', 'pay', 'funo', 'lead'] as $k) if (array_key_exists($k, $r)) $jobs[$id][$k] = $r[$k];
        if (!empty($r['del'])) $jobs[$id]['off'] = true;
        if (array_key_exists('done', $r)) $jobs[$id]['done'] = $r['done'];
    }
    $cust = [];
    foreach (oaJsonLines($R . '/customers/customers.log') as $r) { $id = (string) ($r['id'] ?? ''); if ($id === '') continue; if (!empty($r['del'])) { unset($cust[$id]); continue; } if (!is_array($r['f'] ?? null)) continue; $cust[$id] = array_replace($cust[$id] ?? ['created' => (int) ($r['at'] ?? 0)], $r['f']); }
    $un = []; foreach ((array) json_decode((string) @file_get_contents($R . '/rounds/newsletter-unsub.json'), true) as $e => $x) $un[strtolower(trim((string) $e))] = true;
    $fc = (array) json_decode((string) @file_get_contents($R . '/rounds/followup.json'), true); $fuOn = !empty($fc['on']) && obNow() >= (int) ($fc['from'] ?? 0); $fuAt = (int) ($fc['at'] ?? 0);
    $first = fn(string $n) => ucfirst(strtolower((string) (preg_split('/\s+/', trim($n))[0] ?? '')));
    $is365 = fn(array $l) => in_array((string) ($l['src'] ?? ''), ['a365web', 'meta', 'messenger'], true) || !empty($l['sign']) || !empty($l['qown']) || !empty($l['quote']);
    $tz = oaTz($W); $P = []; $seenEmail = [];
    foreach ($leads as $id => $l) {
        $em = strtolower(trim((string) ($l['email'] ?? ''))); $name = (string) ($l['name'] ?? '');
        $tags = []; if (preg_match('/\btest\b|claude/i', $name)) $tags[] = 'test';
        if (array_filter($l['notes'], fn($n) => str_contains($n, 'spam or a duplicate')) || !empty($l['removed'])) $tags[] = 'removed';
        $J = [];
        foreach ($jobs as $jid => $j) {
            if ((string) ($j['lead'] ?? '') !== (string) $id || $j['off'] || (($j['done']['o'] ?? '') !== 'done')) continue;
            $at = (int) ($j['done']['at'] ?? 0) ?: (new DateTimeImmutable((string) $j['date'] . ' 12:00', $tz))->getTimestamp();
            $no = [];
            if (!$is365($l)) { $no[] = ['k' => 'aftercare', 'why' => 'not a 365 job (the app sends no aftercare)']; $no[] = ['k' => 'followup', 'why' => 'not a 365 job (the app sends no follow-up)']; }
            elseif (!empty($j['funo'])) $no[] = ['k' => 'followup', 'why' => 'Don\'t send is on for this job (in the app)'];
            elseif (!$fuOn) $no[] = ['k' => 'followup', 'why' => 'follow-up emails are switched off in the app'];
            elseif ($at < $fuAt - 2 * OB_DAY && empty($fc['past'])) $no[] = ['k' => 'followup', 'why' => 'done before the app\'s follow-ups were switched on'];
            $owed = !in_array((string) ($j['pay']['s'] ?? 'unpaid'), ['paid', 'plan'], true);
            $J[] = ['done' => $at, 'kind' => 'job', 'owed' => $owed, 'no' => $no];
        }
        $P[] = ['id' => 'sx-' . $id, 'email' => $em, 'first_name' => $first($name), 'email_ok' => true, 'unsubscribed' => $em !== '' && isset($un[$em]), 'tags' => $tags, 'jobs' => $J];
        if ($em !== '') $seenEmail[$em] = true;
    }
    foreach ($cust as $cid => $c) {   /* customers the app has with no lead behind them (the newsletter goes to them too) */
        $em = strtolower(trim((string) ($c['email'] ?? ''))); if ($em === '' || isset($seenEmail[$em])) continue; $seenEmail[$em] = true;
        $P[] = ['id' => 'sxc-' . $cid, 'email' => $em, 'first_name' => $first((string) ($c['name'] ?? '')), 'email_ok' => true, 'unsubscribed' => isset($un[$em]), 'tags' => preg_match('/\btest\b|claude/i', (string) ($c['name'] ?? '')) ? ['test'] : [], 'jobs' => []];
    }
    $C = []; $since = obNow() - 60 * OB_DAY;
    foreach (oaJsonLines($R . '/rounds/a365-mail.log') as $r) {
        if (empty($r['ok']) || (int) ($r['at'] ?? 0) < $since) continue; $w = (string) ($r['what'] ?? '');
        if (in_array($w, ['aftercare', 'followup'], true) && (string) ($r['lead'] ?? '') !== '') $C[] = ['p' => 'sx-' . $r['lead'], 'key' => $w, 'at' => (int) $r['at']];
    }
    $N = []; foreach (glob($R . '/rounds/newsletter-sent-*.log') ?: [] as $f) foreach (oaJsonLines($f) as $r) if (!empty($r['ok']) && (int) ($r['at'] ?? 0) >= $since) { $d = oaDay($W, (int) $r['at']); $N[$d] = ($N[$d] ?? 0) + 1; }
    return ['people' => $P, 'compare' => $C, 'counts' => array_map(fn($d, $n) => ['key' => 'newsletter', 'day' => $d, 'n' => $n], array_keys($N), $N)];
}

/* ---- Traverse (read only): the client companies only, never their customers or door data. registry.json (every client: the admin's name and
 * email, status, trial end), each install's billing.json (trialing / active / cancelled, the trial, paid), and pending sign-ups not set up yet.
 * Comparison: clients.log mail rows carry no address, so what Traverse sent is compared by day as counts. */
function oaTraverseFacts(string $root, array $W): array {
    $S = $root . '/traverse-shared/clients'; if (!is_dir($S)) throw new RuntimeException('Traverse\'s client files are not there');
    $reg = json_decode((string) @file_get_contents($S . '/registry.json'), true); if (!is_array($reg)) $reg = [];
    $reg = (array) ($reg['clients'] ?? $reg); $P = [];
    $first = fn(string $n) => ucfirst(strtolower((string) (preg_split('/\s+/', trim($n))[0] ?? '')));
    foreach ($reg as $cid => $e) {
        if (!is_array($e) || !preg_match('/^[a-z0-9]{4,20}$/i', (string) $cid)) continue;
        $b = json_decode((string) @file_get_contents($root . '/traverse-' . $cid . '-data/rounds/billing.json'), true); $b = is_array($b) ? $b : [];
        $st = (string) ($b['status'] ?? ($e['status'] ?? '')); $paid = in_array($st, ['active', 'past_due'], true);
        $created = (int) ($e['created'] ?? ($e['at'] ?? ($b['created'] ?? 0)));
        $P[] = ['id' => 'tc-' . $cid, 'email' => (string) ($e['email'] ?? ''), 'first_name' => $first((string) ($e['admin'] ?? '')), 'email_ok' => true, 'unsubscribed' => false,
            'tags' => preg_match('/\btest\b|claude/i', (string) ($e['admin'] ?? '') . ' ' . (string) ($e['company'] ?? '')) ? ['test'] : [],
            'plan' => ['name' => (string) ($e['plan'] ?? ''), 'paid' => $paid, 'start' => $paid ? ((int) ($b['paid_at'] ?? 0) ?: null) : null],
            'plan_ended' => $st === 'canceled' || $st === 'cancelled' ? ((int) ($b['canceled_at'] ?? 0) ?: null) : null, 'created' => $created ?: null];
    }
    foreach (glob($S . '/pending/*.json') ?: [] as $f) {
        $x = json_decode((string) @file_get_contents($f), true); if (!is_array($x) || !empty($x['provisioned_at'])) continue; $cid = basename($f, '.json');
        $v = (array) ($x['v'] ?? $x);
        $P[] = ['id' => 'tc-' . $cid, 'email' => (string) ($v['email'] ?? ''), 'first_name' => $first((string) ($v['admin'] ?? '')), 'email_ok' => true, 'unsubscribed' => false, 'tags' => [], 'plan' => null, 'created' => (int) ($x['at'] ?? 0) ?: null];
    }
    $N = []; $since = obNow() - 60 * OB_DAY;
    foreach (oaJsonLines($S . '/clients.log') as $r) if (($r['what'] ?? '') === 'mail' && !empty($r['ok']) && (int) ($r['at'] ?? 0) >= $since && !str_starts_with((string) ($r['subject'] ?? ''), 'Traverse:')) { $d = oaDay($W, (int) $r['at']); $N[$d] = ($N[$d] ?? 0) + 1; }
    return ['people' => $P, 'compare' => [], 'counts' => array_map(fn($d, $n) => ['key' => 'trial', 'day' => $d, 'n' => $n], array_keys($N), $N)];
}

/** the 10-minute poll for the connectors that read files on this server; keeps a state file so repeated failures show (and the cloud
 *  computer's poll raises a J.A.R.V.I.S. alert after 3 in a row or an hour without a good one). Nothing is written anywhere but outbox-auto-data. */
function oaPoll(): array {
    $st = oaJ('poll-state.json', []); $out = [];
    foreach (oaWsIds() as $id) {
        $W = oaWs($id); if (!$W || empty($W['on'])) continue; $type = (string) $W['connector']['type'];
        if (!in_array($type, ['sixfold-app', 'traverse-app'], true)) continue;
        try {
            $raw = $type === 'sixfold-app' ? oaSixfoldFacts(obRoot(), $W) : oaTraverseFacts(obRoot(), $W);
            $r = oaIngest($W, $raw, $type); $st[$id] = ['fails' => 0, 'ok' => obNow(), 'err' => '', 'people' => $r['people']];
            $out[$id] = 'ok ' . $r['people'] . ' people';
        } catch (Throwable $e) {
            $st[$id] = ['fails' => (int) ($st[$id]['fails'] ?? 0) + 1, 'ok' => (int) ($st[$id]['ok'] ?? 0), 'err' => mb_substr($e->getMessage(), 0, 160)];
            oaLog($id, ['by' => 'poll', 'what' => 'connector FAILED (' . $st[$id]['fails'] . ' in a row): ' . $st[$id]['err']]); $out[$id] = 'FAIL ' . $st[$id]['err'];
        }
    }
    oaW('poll-state.json', $st);
    foreach (oaTick() as $id => $n) $out[$id] = ($out[$id] ?? 'shadow') . '; ' . $n . ' would send today';
    return $out;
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
