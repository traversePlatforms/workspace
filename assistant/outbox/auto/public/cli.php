<?php
declare(strict_types=1);
/* Outbox automations, command line (never a web page). Nothing here sends.
     php cli.php init                         makes outbox-auto-data (0700) and sets up the Demo club and Peak (switched off) if they are missing
     php cli.php seed <name> [--force]        sets up a workspace from seed/<name>.json
     php cli.php tick [workspace]             the shadow run for today, for every workspace that is ON
     php cli.php ingest <workspace> <source> [--allow-off] < facts.json
                                              keeps a connector's facts. Refused for a workspace that is OFF unless --allow-off.
     php cli.php poll                         Sixfold app + Traverse facts (read only), then the shadow for every workspace that is on
     php cli.php connect <ws> <type> [schedule]  connector + shadow run on (sending stays off)
     php cli.php pollstatus                   one line per polled workspace (for the cloud computer's alerts)
     php cli.php adduser <id> <name> < code   a person who can sign in (code read from a pipe, kept hashed, never printed)
     php cli.php role <id> <workspace> <owner|editor|approver|viewer|none>
     php cli.php check                        what is set up (never a code or a key)
     php cli.php supimport <ws> <email|sms> <source label> < list.csv
                                              the old system's do-not-contact list, read from a pipe (never written to disk here);
                                              kept as fingerprints with the reason and date. Prints counts only.
     php cli.php rebuild <ws> <seed>          bring a set-up workspace's automations in line with seed/<seed>.json (copies of what it replaces kept)
     php cli.php backfill <ws> <days>         recompute the last N days of the shadow on the facts held now (nothing sends)
     php cli.php daily <ws> [days]            per automation, per day: would send / left out (counts only)
     php cli.php design <ws> <automation> <email no., 1 = first> <file.html> [file.txt] [note]
                                              loads a finished design as a new FULL-DESIGN version of that email (sanitized; the
                                              draft's own footer is left out, Outbox adds the real one). State unchanged; nothing sends.
     php cli.php brand <ws> status            the brand redraft (14 Dec 2026, brand.php): the guide, the run, how many emails are on it;
                                              the first line says "brand: none | pending | running | done" for the cloud computer
     php cli.php brand <ws> run [--force] [--only <automation>[:<email no.>]] [--max N] [--by "Name"]
                                              redraft every email to the brand guide as new versions (one model call an email; once per
                                              guide; --force: every email again). Nothing sends.
     php cli.php brand <ws> notified          the cloud computer has told Matthew about the finished run
     php cli.php askapproval <ws> --all-shadow|<automation>... --by "Name" [--note "why"]
                                              Shadow -> Awaiting approval, the same rule as the page (blanks may go; 14 Dec 2026). Never approves.
     php cli.php tagline <ws> "<new tagline>" --by "Name" [--note "why"] [--dry]
                                              the workspace's brand tagline, and the old one in every email's current version as a new
                                              version; waiting stays waiting (14 Dec 2026). Nothing sends. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/lib.php';
$a = $argv; $cmd = $a[1] ?? '';
$need = function () { if (!oaReady()) { fwrite(STDERR, "not set up: run init\n"); exit(1); } };
if ($cmd === 'init') {
    if (!is_dir(oaData()) && !@mkdir(oaData(), 0700, true)) { fwrite(STDERR, "cannot make the data folder\n"); exit(1); }
    @chmod(oaData(), 0700); @mkdir(oaData() . '/ws', 0700);
    if (!is_file(oaData() . '/users.json')) oaW('users.json', ['users' => []]);
    foreach (['demo', 'peak', 'traverse', 'sixfold'] as $s) echo oaSeed($s), "\n";
    exit(0);
}
$need();
if ($cmd === 'seed') { echo oaSeed((string) ($a[2] ?? ''), in_array('--force', $a, true)), "\n"; exit(0); }
if ($cmd === 'design') {
    $f = (string) ($a[5] ?? ''); $tf = (string) ($a[6] ?? '');
    if (!is_file($f)) { fwrite(STDERR, "usage: design <ws> <automation> <email no.> <file.html> [file.txt] [note]\n"); exit(2); }
    $r = oaLoadDesign((string) ($a[2] ?? ''), (string) ($a[3] ?? ''), max(0, (int) ($a[4] ?? 1) - 1), (string) file_get_contents($f), $tf !== '' && is_file($tf) ? (string) file_get_contents($tf) : '', 'Outbox (design loaded)', (string) ($a[7] ?? 'full design from ' . basename($f)));
    if (isset($r['error'])) { fwrite(STDERR, $r['error'] . "\n"); exit(3); }
    echo "version {$r['v']} (full design, {$r['bytes']} bytes of HTML), state {$r['state']}, subject: {$r['subject']}\n"; exit(0);
}
/* 17 Dec 2026: php cli.php tagline-image <ws> <asset file> [--dry] [--by "Name"]: the brand kit's tagline image set, and the dark tagline
   band taken out of every email's own HTML as a new version (lib.php oaDropTaglineBand). Nothing sends. */
if ($cmd === 'tagline-image') {
    $ws = (string) ($a[2] ?? ''); $f = (string) ($a[3] ?? ''); $dry = in_array('--dry', $a, true); $i = array_search('--by', $a, true); $by = $i === false ? 'Matthew Sharpe' : (string) ($a[$i + 1] ?? 'Matthew Sharpe');
    $W = oaWs($ws); if (!$W || $f === '' || !is_file(oaData() . '/ws/' . $ws . '/assets/' . basename($f))) { fwrite(STDERR, "usage: tagline-image <ws> <file in ws/<ws>/assets> [--dry] [--by Name]\n"); exit(2); }
    $r = oaDropTaglineBand($ws, $by, $dry); if (isset($r['error'])) { fwrite(STDERR, $r['error'] . "\n"); exit(1); }
    if (!$dry) { $W['brand']['taglineImg'] = basename($f); if (!oaWsSave($W)) { fwrite(STDERR, "could not save the workspace\n"); exit(1); } oaLog($ws, ['by' => $by, 'what' => 'brand kit tagline image: ' . basename($f)]); }
    echo ($dry ? 'DRY: ' : '') . 'tagline image ' . basename($f) . '; band taken out of ' . count($r['emails']) . " emails\n" . implode("\n", $r['emails']) . "\n"; exit(0);
}
if ($cmd === 'brand') {
    $ws = (string) ($a[2] ?? ''); $sub = (string) ($a[3] ?? 'status');
    if (!isset(OA_BRAND_WS[$ws]) || !oaWs($ws)) { fwrite(STDERR, "usage: brand <" . implode('|', array_keys(OA_BRAND_WS)) . "> status|run|notified\n"); exit(2); }
    $opt = function (string $k) use ($a) { $i = array_search($k, $a, true); return $i === false ? null : (string) ($a[$i + 1] ?? ''); };
    if ($sub === 'status') {
        $S = oaBrandStatus($ws); $R = $S['run'];
        echo 'brand: ', !$S['guide'] ? 'none' : ($S['running'] ? 'running' : ($S['pending'] ? 'pending' : 'done')), "\n";
        if ($S['guide']) echo 'guide ', $S['guide']['sha'], ' finished ', date('Y-m-d H:i', $S['guide']['at']), ' by ', $S['guide']['by'] ?: '?', '; ', $S['redrafted'], ' of ', $S['emails'], " emails are on it\n";
        if ($R) { echo 'run for ', $R['sha'], ': started ', date('Y-m-d H:i', $R['started']), ' by ', $R['by'], $R['force'] ? ' (all again)' : '', ', ', $R['ended'] ? 'ended ' . date('Y-m-d H:i', $R['ended']) : 'not ended', ', ', $R['done'], ' redrafted, ', count($R['failed']), ' not kept, ', count($R['skipped']), ' left as they were, $', number_format($R['usd'], 2), $R['notified'] ? ', Matthew told' : '', "\n";
            foreach ($R['failed'] as $f) echo '  not kept: ', $f['email'], ' (', $f['why'], ")\n"; foreach ($R['skipped'] as $f) echo '  left as it was: ', $f['email'], ' (', $f['why'], ")\n"; }
        exit(0);
    }
    if ($sub === 'run') {
        $r = oaBrandRun($ws, ['force' => in_array('--force', $a, true), 'only' => (string) ($opt('--only') ?? ''), 'max' => (int) ($opt('--max') ?? 0), 'by' => (string) ($opt('--by') ?? 'command line')]);
        if (isset($r['error'])) { fwrite(STDERR, $r['error'] . "\n"); exit(3); }
        echo 'redrafted ', $r['done'], ', not kept ', count($r['failed']), ', left as they were ', count($r['skipped']), ', still to do ', $r['left'], ', $', number_format($r['usd'], 2), $r['ended'] ? ', run ended' : '', "\n"; exit(0);
    }
    if ($sub === 'notified') { $R = oaBrandRunRead($ws); if (!$R) { fwrite(STDERR, "no run\n"); exit(2); } $R['notified'] = obNow(); oaW('ws/' . $ws . '/brand-run.json', $R); echo "ok\n"; exit(0); }
    fwrite(STDERR, "brand <ws> status|run|notified\n"); exit(2);
}
/* 14 Dec 2026: --by and --note for the two below */
$opt = function (string $k) use ($a): string { $i = array_search($k, $a, true); return $i !== false ? trim((string) ($a[$i + 1] ?? '')) : ''; };
$plainArgs = function (int $from) use ($a): array { $o = []; for ($i = $from; $i < count($a); $i++) { if (in_array($a[$i], ['--by', '--note'], true)) { $i++; continue; } if ($a[$i] === '--dry') continue; $o[] = $a[$i]; } return $o; };
if ($cmd === 'askapproval') {
    $ws = (string) ($a[2] ?? ''); $ids = $plainArgs(3); $by = $opt('--by');
    if (!oaWs($ws) || !$ids || $by === '') { fwrite(STDERR, "usage: askapproval <ws> --all-shadow|<automation>... --by \"Name\" [--note \"why\"]\n"); exit(2); }
    $r = oaAskApproval($ws, $ids, mb_substr($by, 0, 80), mb_substr($opt('--note'), 0, 300)); if (isset($r['error'])) { fwrite(STDERR, $r['error'] . "\n"); exit(2); }
    foreach ($r as $id => $x) echo $id, ': ', $x, "\n"; exit(0);
}
if ($cmd === 'tagline') {
    $ws = (string) ($a[2] ?? ''); $new = trim((string) ($plainArgs(3)[0] ?? '')); $by = $opt('--by');
    if (!oaWs($ws) || $new === '' || $by === '') { fwrite(STDERR, "usage: tagline <ws> \"<new tagline>\" --by \"Name\" [--note \"why\"] [--dry]\n"); exit(2); }
    $r = oaRetagline($ws, $new, mb_substr($by, 0, 80), mb_substr($opt('--note'), 0, 300), in_array('--dry', $a, true)); if (isset($r['error'])) { fwrite(STDERR, $r['error'] . "\n"); exit(2); }
    echo in_array('--dry', $a, true) ? '(dry run, nothing saved) ' : '', 'workspace tagline: ', $r['tagline'], '; emails with a new version: ', count($r['emails']), "\n"; foreach ($r['emails'] as $e) echo '  ', $e, "\n"; exit(0);
}
if ($cmd === 'tick') { $r = oaTick($a[2] ?? null); foreach ($r as $w => $n) echo "$w: $n would send today (shadow, nothing sent)\n"; if (!$r) echo "no workspace is on\n"; exit(0); }
if ($cmd === 'ingest') {
    $W = oaWs((string) ($a[2] ?? '')); $src = (string) ($a[3] ?? '');
    if (!$W || !isset(OA_CONNECTORS[$src])) { fwrite(STDERR, "usage: ingest <workspace> <" . implode('|', array_keys(OA_CONNECTORS)) . ">\n"); exit(2); }
    if ($W['connector']['type'] !== $src) { fwrite(STDERR, "this workspace's connector is " . $W['connector']['type'] . "\n"); exit(2); }
    if (empty($W['on']) && !in_array('--allow-off', $a, true)) { fwrite(STDERR, "refused: the workspace is off, so its people are not kept here\n"); exit(3); }
    $raw = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($raw)) { fwrite(STDERR, "not JSON\n"); exit(2); }
    $r = oaIngest($W, $raw, $src, $src === 'courtreserve'); echo "kept: {$r['people']} people, {$r['compare']} comparison sends, {$r['suppressedNew']} new on the suppression list\n"; exit(0);
}
/* the 10-minute poll of the connectors that read this server's own files (Sixfold app, Traverse), then the shadow for every workspace that is on.
   Started by the cloud computer's outbox-auto-poll timer (SiteGround's cron lives in Site Tools only). Nothing sends. */
if ($cmd === 'poll') { foreach (oaPoll() as $w => $t) echo "$w: $t\n"; exit(0); }
/* one line per polled workspace for the cloud computer's alerts: id fails last-ok-unix error */
if ($cmd === 'pollstatus') { foreach ((array) oaJ('poll-state.json', []) as $w => $x) echo $w, ' ', (int) ($x['fails'] ?? 0), ' ', (int) ($x['ok'] ?? 0), ' ', str_replace(["\n", ' '], ['', '_'], (string) ($x['err'] ?? '')), "\n"; exit(0); }
/* connect a workspace to its connector and start its SHADOW run (29 Nov 2026, Matthew: "go ahead and start app connections"): connector type and
   schedule, workspace on, every Draft automation to Shadow. Sending stays off (checked, and forced off). Nothing sends. */
if ($cmd === 'connect') {
    $W = oaWs((string) ($a[2] ?? '')); $type = (string) ($a[3] ?? ''); $sched = (string) ($a[4] ?? 'every 10 minutes');
    if (!$W || !isset(OA_CONNECTORS[$type])) { fwrite(STDERR, "usage: connect <workspace> <" . implode('|', array_keys(OA_CONNECTORS)) . "> [schedule]\n"); exit(2); }
    $W['connector']['type'] = $type; $W['connector']['schedule'] = $sched; $W['on'] = true; $W['sending']['on'] = false; oaWsSave($W);
    $A = array_map('oaAutoDefaults', oaAutos($W['id'])); $n = 0;
    foreach ($A as &$x) if ($x['state'] === 'Draft') { $x['state'] = 'Shadow'; $x['hist'][] = ['at' => obNow(), 'by' => 'Outbox (connect)', 'what' => 'started the shadow run (works out who it would email; sends nothing)']; $n++; } unset($x);
    oaAutosSave($W['id'], $A); oaLog($W['id'], ['by' => 'command line', 'what' => "connected to $type ($sched); workspace on for the SHADOW run; $n automations to Shadow; sending off"]);
    echo "{$W['id']}: connector $type ($sched), shadow on, $n automations to Shadow, sending off\n"; exit(0);
}
if ($cmd === 'supimport') {
    $W = oaWs((string) ($a[2] ?? '')); $kind = (string) ($a[3] ?? ''); $src = trim((string) ($a[4] ?? ''));
    if (!$W || !in_array($kind, ['email', 'sms'], true) || $src === '') { fwrite(STDERR, "usage: supimport <workspace> <email|sms> <source label> < list.csv\n"); exit(2); }
    $r = oaSupImport($W['id'], $kind, (string) stream_get_contents(STDIN), mb_substr($src, 0, 60));
    echo "$kind: {$r['read']} read, {$r['added']} added, {$r['already']} already on the list, {$r['bad']} unreadable\n"; exit($r['read'] > 0 || $r['bad'] === 0 ? 0 : 1);
}
if ($cmd === 'rebuild') {
    $r = oaRebuild((string) ($a[2] ?? ''), (string) ($a[3] ?? '')); if (isset($r['error'])) { fwrite(STDERR, $r['error'] . "\n"); exit(2); }
    foreach ($r as $k => $v) echo $k, ': ', $v ? implode(', ', $v) : '-', "\n"; exit(0);
}
if ($cmd === 'backfill') {
    $W = oaWs((string) ($a[2] ?? '')); if (!$W || empty($W['on'])) { fwrite(STDERR, "no such workspace, or it is off\n"); exit(2); }
    foreach (oaBackfill($W, (int) ($a[3] ?? 7)) as $d => $n) echo "$d: $n would send (shadow, nothing sent)\n"; exit(0);
}
if ($cmd === 'daily') {
    $W = oaWs((string) ($a[2] ?? '')); if (!$W) { fwrite(STDERR, "no such workspace\n"); exit(2); }
    foreach (oaDaily($W, max(1, min(60, (int) ($a[3] ?? 14)))) as $d) { echo $d['day'], !empty($d['none']) ? ' (no run)' : (!empty($d['late']) ? ' (worked out afterwards)' : ''), "\n"; foreach ((array) ($d['per'] ?? []) as $k => $x) echo '  ', str_pad($k, 26), ' would ', $x['would'], !empty($x['texts']) ? ', texts ' . $x['texts'] . ' (wait for texting)' : '', ', left out ', $x['out'], isset($x['theirs']) ? ', old system sent ' . $x['theirs'] : '', "\n"; }
    exit(0);
}
if ($cmd === 'adduser') {
    $id = (string) ($a[2] ?? ''); $name = trim((string) ($a[3] ?? ''));
    if (!oaSafeId($id) || $id === 'matthew' || $name === '') { fwrite(STDERR, "usage: adduser <id> <name> < code\n"); exit(2); }
    $code = strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', (string) stream_get_contents(STDIN))); if (strlen($code) < 12) { fwrite(STDERR, "code too short (12 or more)\n"); exit(2); }
    $U = oaJ('users.json', ['users' => []]); $U['users'] = array_values(array_filter((array) $U['users'], fn($u) => $u['id'] !== $id));
    $U['users'][] = ['id' => $id, 'name' => $name, 'code' => password_hash($code, PASSWORD_DEFAULT), 'roles' => [], 'added' => obNow()]; oaW('users.json', $U);
    echo "user $id saved (code hashed)\n"; exit(0);
}
if ($cmd === 'role') {
    [$id, $ws, $role] = [(string) ($a[2] ?? ''), (string) ($a[3] ?? ''), (string) ($a[4] ?? '')];
    if (!oaWs($ws) || !(in_array($role, OA_ROLES, true) || $role === 'none')) { fwrite(STDERR, "usage: role <id> <workspace> <owner|editor|approver|viewer|none>\n"); exit(2); }
    $U = oaJ('users.json', ['users' => []]); $hit = false;
    foreach ($U['users'] as &$u) if ($u['id'] === $id) { $hit = true; if ($role === 'none') unset($u['roles'][$ws]); else $u['roles'][$ws] = $role; } unset($u);
    if (!$hit) { fwrite(STDERR, "no user $id\n"); exit(2); }
    oaW('users.json', $U); oaLog($ws, ['by' => 'command line', 'what' => "role for $id: $role"]); echo "ok\n"; exit(0);
}
/* 16 Dec 2026: Peak's newsletters from Posts. `sescheck <ws> <x@simulator.amazonses.com>`: the real SES path, to Amazon's mailbox simulator only.
   `nlswitch <ws> on "who, when, his words" | off | status`: the newsletter switch only (the automations' switch and Live are untouched). */
if ($cmd === 'sescheck' || $cmd === 'nlswitch' || $cmd === 'nltest') {
    require_once __DIR__ . '/posts-nl.php';
    $W = oaWs((string) ($argv[2] ?? '')); if (!$W) { fwrite(STDERR, "no such workspace\n"); exit(2); }
    /* `nltest <ws> <post> <address>...`: a [TEST] copy of a Posts newsletter to the workspace's test allowlist only (oaPnlTest) */
    if ($cmd === 'nltest') { $R = oaPnlTest($W, (string) ($argv[3] ?? ''), array_slice($argv, 4)); $bad = 0;
        foreach ($R as $r) { echo $r['to'], ': ', $r['ok'] ? 'accepted by Amazon SES, MessageId ' . $r['id'] : 'NOT sent: ' . $r['error'], "\n"; if (!$r['ok']) $bad++; } exit($bad ? 1 : 0); }
    if ($cmd === 'sescheck') { $r = oaPnlSimCheck($W, (string) ($argv[3] ?? '')); echo !empty($r['ok']) ? 'accepted by Amazon SES (message id kept by Amazon), ' . $r['bytes'] . ' bytes, headers: ' . implode(', ', $r['headers']) : 'refused: ' . $r['error'], "\n"; exit(!empty($r['ok']) ? 0 : 1); }
    $op = (string) ($argv[3] ?? 'status'); $S = $W['sending'];
    if ($op === 'status') { echo 'newsletter sending: ', !empty($S['nlOn']) ? 'ON' : 'off', (string) ($S['nlOnBy'] ?? '') !== '' ? ' (' . $S['nlOnBy'] . ')' : '', '; automations sending: ', !empty($S['on']) ? 'ON' : 'off', '; code switch: ', OA_SENDING_IN_BUILD ? 'on' : 'off', "\n"; exit(0); }
    if (!in_array($op, ['on', 'off'], true)) { fwrite(STDERR, "usage: php cli.php nlswitch <ws> on \"who, when, why\" | off | status\n"); exit(2); }
    $r = oaPnlSwitch($W, $op === 'on', (string) ($argv[4] ?? '')); echo !empty($r['ok']) ? 'newsletter sending ' . ($op === 'on' ? 'ON' : 'off') : 'refused: ' . $r['error'], "\n"; exit(!empty($r['ok']) ? 0 : 1);
}
/* 16 Dec 2026: `supclear <ws> "by, why"`, the addresses read from a pipe one per line (never printed): their BOUNCE records come off the
   suppression list (oaSupClearBounce; unsubscribes and complaints stay). Prints counts only. */
/* 16 Dec 2026: saved newsletter audiences (posts-nl.php oaPnlLists). `audience-set <ws> <key> "by"` reads the tool's JSON (ids per tier, no
   names or addresses) from a pipe; `audience-pick <ws> <key> A|AB|ABC "Matthew, when, his words" | off`; `audience-count <ws> <key>`: counts only. */
if (in_array($cmd, ['audience-set', 'audience-pick', 'audience-count'], true)) {
    require_once __DIR__ . '/posts-nl.php';
    $W = oaWs((string) ($argv[2] ?? '')); $key = (string) ($argv[3] ?? ''); if (!$W) { fwrite(STDERR, "no such workspace\n"); exit(2); }
    if ($cmd === 'audience-set') { $doc = json_decode((string) stream_get_contents(STDIN), true); $r = is_array($doc) ? oaPnlAudSave((string) $W['id'], $key, $doc, trim((string) ($argv[4] ?? '')) ?: 'command line') : ['ok' => false, 'error' => 'no JSON on the pipe'];
        echo !empty($r['ok']) ? 'saved: ' . json_encode($r['counts']) : 'refused: ' . $r['error'], "\n"; exit(!empty($r['ok']) ? 0 : 1); }
    if ($cmd === 'audience-pick') { $r = oaPnlAudPick((string) $W['id'], $key, (string) ($argv[4] ?? ''), (string) ($argv[5] ?? '')); echo !empty($r['ok']) ? "ok\n" : 'refused: ' . $r['error'] . "\n"; exit(!empty($r['ok']) ? 0 : 1); }
    echo json_encode(oaPnlAudCounts($W, $key), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), "\n"; exit(0);
}
if ($cmd === 'supclear') {
    $ws = (string) ($argv[2] ?? ''); $by = trim((string) ($argv[3] ?? '')); if (!oaWs($ws) || $by === '') { fwrite(STDERR, "usage: php cli.php supclear <ws> \"by, why\" < addresses\n"); exit(2); }
    $n = 0; $k = 0; foreach (preg_split('/\R/', (string) stream_get_contents(STDIN)) ?: [] as $e) { $e = trim($e); if ($e === '') continue; $k++; $n += oaSupClearBounce($ws, $e, $by); }
    echo $k, ' address(es) read, ', $n, " bounce record(s) taken off\n"; exit(0);
}
if ($cmd === 'check') {
    echo 'data folder: ', oaData(), ' (', substr(sprintf('%o', fileperms(oaData())), -4), ")\n";
    foreach (oaWsIds() as $id) { $W = oaWs($id); $F = oaFacts($id); $S = oaSup($id);
        echo "workspace $id: ", $W['on'] ? 'ON' : 'off', ', connector ', $W['connector']['type'], ' (', $W['connector']['schedule'], '), ', count(oaAutos($id)), ' automations, ', count((array) $F['people']), ' people kept, ',
            count($S['ids']) + count($S['emails']), ' suppressed', $S['phones'] ? ' (+' . count($S['phones']) . ' phone numbers)' : '', $S['smsIds'] ? ', do-not-text ' . count($S['smsIds']) . ' (' . count(array_filter($S['smsIds'], fn($x) => $x['scope'] === 'all')) . ' all texts)' : '', ', ', count(oaBlasts($id)), ' newsletters, sender ', $W['sending']['adapter'], ', sending ', $W['sending']['on'] ? 'ON' : 'off', "\n"; }
    $U = oaJ('users.json', ['users' => []]); echo 'users besides Matthew: ', count((array) $U['users']), "\n";
    echo 'live sending in this build: ', OA_SENDING_IN_BUILD ? 'YES' : 'no', "\n", 'AWS key file present: ', oaSesKey() ? 'yes' : 'no', "\n";
    exit(0);
}
fwrite(STDERR, "usage: php cli.php init | seed | tick | ingest | poll | connect | pollstatus | supimport | rebuild | backfill | daily | adduser | role | check\n"); exit(1);
