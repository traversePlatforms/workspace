<?php
/* J.A.R.V.I.S. for the Peak desk, the post calendar and (2026-12-09) the Emails apps and the Hiring desk: the watcher's server tool (2026-11-21, TASKS JV-APPS). On the server it is
 * ~/www/traverseplatforms.com/jv-tools/jv.php (beside public_html, never served); the laptop's watcher (traverse/ops/help-watch.sh), the cloud
 * watcher (help-watch-cloud.sh) and the reply script (traverse/ops/jv-reply.sh) run it over SSH. Each app's chat is its own help.log in its
 * own data folder (shared/jv-chat/jv-lib.php explains); this loads the app's own copy of that code.
 *
 *   php jv.php <peak|posts> next [--peek]                     the oldest waiting conversation as JSON (marked working), or nothing
 *   php jv.php <peak|posts> count                             how many are waiting
 *   php jv.php <peak|posts> reply <id> <answered|matthew|working> [refresh] [file=<name.pdf> ...] < text
 *        the writer is told the way the app tells people (Peak: the desk's own push and email alerts; the post calendar has no alerts,
 *        so its chat button shows the dot). "matthew" is passed to Matthew by the caller (jarvis-status.sh alert), not from here.
 *   php jv.php <peak|posts> transcript <id> <a....webm> [--failed] < text
 *   php jv.php <peak|posts> attach <id> <name.pdf> < file.pdf
 *   php jv.php <peak|posts> final-since <id> <unix time>     exit 0 when a final reply was written since then
 *   php jv.php posts guide <id> | posts build <id> plan|uploads|upload|drive|drivephoto|create   the brand guide (2026-12-11; below)
 *   php jv.php posts act <id> list [client] | show <post> | edit <post> <fb|ig|li|li_comment> < text | date <post> <YYYY-MM-DD> <HH:MM>
 *        | undate <post> | photo <post> <p....jpg> [index]
 *        the post calendar J.A.R.V.I.S.'s only way to change anything: as the person who wrote the conversation (their account as it is
 *        now: role and clients), only while that conversation is being worked on, only drafts' words, dates and photos. Never approves,
 *        never publishes, never removes, never touches holds, roll forward, pins or the Meta/LinkedIn connections. A refusal prints
 *        "REFUSED: <why>" and exits 3; the session passes it to Matthew.
 * Test hooks: JV_PEAK_API (the Peak desk's api folder), PC_LIB (the post calendar's lib.php), JV_NOW. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$SITE = rtrim((string) (getenv('JV_SITE') ?: (getenv('HOME') . '/www/traverseplatforms.com')), '/');
[$app, $cmd] = [(string) ($argv[1] ?? ''), (string) ($argv[2] ?? '')];
$a3 = (string) ($argv[3] ?? ''); $a4 = (string) ($argv[4] ?? '');
function jvOut($v): void { echo is_string($v) ? $v : json_encode($v, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n"; }
function jvDie(string $m, int $c = 2): void { fwrite(STDERR, $m . "\n"); exit($c); }
function jvRefuse(string $m): void { echo 'REFUSED: ' . $m . "\n"; exit(3); }

/* ---- load the app ---- */
if ($app === 'peak') {
    $api = rtrim((string) (getenv('JV_PEAK_API') ?: $SITE . '/public_html/peak-desk-28d38d/api'), '/');
    if (!is_file($api . '/desk-store.php')) jvDie('no Peak desk at ' . $api);
    define('DESK', 1);
    require $api . '/desk-store.php';
    require_once $api . '/desk-inbox.php';
    require_once (getenv('JV_LIB') ?: $api . '/jv-lib.php');
    jvInit(DATA_DIR . '/jarvis', 'peak');
} elseif ($app === 'posts') {
    define('PC', 1);
    $lib = (string) (getenv('PC_LIB') ?: $SITE . '/post-calendar-tools/lib.php'); if (!is_file($lib)) jvDie('no post calendar at ' . $lib);
    require_once (getenv('JV_LIB') ?: dirname($lib) . '/jv-lib.php');
    /* 2026-12-09: one calendar per company (post-calendar-tools/instances.php), one chat log for all four (post-calendar-data/jarvis/, what the
       watchers read). act works in the calendar the conversation was written in (jvTicketApp), so it can only ever touch that company's posts. */
    jvInit((string) (getenv('PC_JARVIS') ?: ((string) getenv('PC_PUBLIC') !== '' ? (string) (getenv('PC_DATA') ?: $SITE . '/post-calendar-data') : $SITE . '/post-calendar-data') . '/jarvis'), 'posts');
    if (in_array($cmd, ['act', 'look', 'tool', 'build', 'guide'], true) && (string) getenv('PC_PUBLIC') === '') { $t0 = jvAll()[$a3] ?? null; putenv('PC_INSTANCE=' . ($t0 ? jvTicketApp($t0) : 'sixfold')); unset($t0); }
    require $lib;
} elseif ($app === 'emails') {
    /* 2026-12-09 (Matthew: "Every application should have access to jarvis"): the four Emails apps (assistant/outbox/), one chat log for all
       four beside public_html (each conversation marked with its company, as the post calendars are); the Peak home's handoff people write
       from Automations (viewer = ask, editor = act) and Matthew from Outbox itself */
    require_once (getenv('JV_LIB') ?: $SITE . '/public_html/outbox-092b0f/jv-lib.php');
    jvInit((string) (getenv('JV_EMAILS_DIR') ?: $SITE . '/emails-jarvis-data'), 'emails');
} elseif ($app === 'hire') {
    /* 2026-12-09: the Hiring desk (matthew/hiring-system/), its chat in hiring-data/jarvis/ */
    require_once (getenv('JV_LIB') ?: $SITE . '/public_html/hire-d219d7/api/jv-lib.php');
    umask(0077);   /* the Hiring desk keeps its folders 0700 and files 0600 */
    jvInit((string) (getenv('JV_HIRE_DIR') ?: $SITE . '/hiring-data/jarvis'), 'hire');
} else jvDie("usage: php jv.php <peak|posts|emails|hire> next|count|reply|transcript|attach|final-since|look|act ...");

/* how the writer hears of a reply, the app's own way */
function jvTell(string $app, string $who, string $status, string $short, string $id): void {
    if ($status === 'working' || $who === '') return;   /* a progress note pings nobody; the chat shows it */
    try {
        if ($app === 'peak' && function_exists('alertNew')) {
            $title = $status === 'matthew' ? 'J.A.R.V.I.S. passed it to Matthew' : 'J.A.R.V.I.S. replied';
            alertNew('jv:' . $id . ':' . jvNow(), 'jarvis', $title . ': ' . $short, './#jarvis/' . $id, [$who]);
            alertsFlush();
        }
    } catch (Throwable $e) { fwrite(STDERR, 'alert not sent: ' . $e->getMessage() . "\n"); }
}

switch ($cmd) {
    case 'next': { $t = jvNext(in_array('--peek', $argv, true)); if ($t) jvOut($t); exit(0); }
    case 'count': jvOut((string) jvCount()); exit(0);
    case 'reply': {
        $files = []; foreach (array_slice($argv, 5) as $x) if (strncmp($x, 'file=', 5) === 0) $files[] = substr($x, 5);
        $r = jvReply($a3, $a4, (string) stream_get_contents(STDIN), in_array('refresh', array_slice($argv, 5), true), $files);
        if (isset($r['error'])) jvDie($r['error']);
        jvTell($app, (string) $r['who'], $a4, (string) $r['short'], $a3);
        echo "replied ($a4) to {$r['who']}\n"; exit(0);
    }
    case 'transcript': { $r = jvTranscript($a3, $a4, (string) stream_get_contents(STDIN), in_array('--failed', $argv, true)); if (isset($r['error'])) jvDie($r['error']); echo "transcript saved: $a4\n"; exit(0); }
    case 'attach': { $r = jvAttach($a3, $a4, (string) stream_get_contents(STDIN)); if (isset($r['error'])) jvDie($r['error']); echo $r['name'], ' ', $r['size'], "\n"; exit(0); }
    case 'final-since': exit(jvFinalSince($a3, (int) $a4) ? 0 : 1);
    case 'look': case 'tool': break;
    case 'act': if ($app === 'posts') break; jvDie('act: the post calendar only (the other apps: tool)');
    case 'build': case 'guide': if ($app === 'posts') break; jvDie($cmd . ': the post calendar only');
    default: jvDie("unknown command: $cmd");
}

/* ---- look and tool (2026-12-09): the restricted session's only reach for an ask or act conversation, in any app ----
 *   php jv.php <app> look <id> [what]              what the writer can already see in that app, read only (as they are now)
 *   php jv.php <app> tool <id> <action> [< body.json]   act mode only: one of the writer's own buttons, through the app's own code
 * Only while that conversation is being worked on, only as its last writer, and an ask-mode writer is never given tool (REFUSED, exit 3). */
if ($cmd === 'look' || $cmd === 'tool') {
    $W = jvWorking($a3); if (!$W) jvRefuse('that conversation is not being worked on');
    [$TK, $LAST] = $W; $MODE = (string) ($LAST['mode'] ?? ''); $WHO = (string) $LAST['from'];
    if ($cmd === 'tool' && $MODE !== 'act') jvRefuse($MODE === 'ask' ? 'this person\'s sign-in is view only here: J.A.R.V.I.S. answers, and any change goes to Matthew' : 'tool is for act conversations only');
    require __DIR__ . '/jv-look.php';
    $r = $cmd === 'look' ? jvLook($app, $TK, $LAST, $a4) : jvTool($app, $TK, $LAST, $a4, (string) stream_get_contents(STDIN));
    if (isset($r['refused'])) jvRefuse((string) $r['refused']);
    jvOut($r); exit(0);
}

/* ---- the post calendar's brand guide (2026-12-11, post-calendar-tools/onboard.php) ----
 *   php jv.php posts guide <id>              the company's finished brand guide (markdown), for any conversation in that calendar; read only
 *   php jv.php posts build <id> plan|uploads|upload <u...>|drive [words]|drivephoto <id>|create <n> < post.json
 *        only for a conversation marked "build" (the one the interview's Finish opens), only while it is being worked on, only as the person
 *        the interview is for, only in its own calendar. create makes ONE DRAFT for plan slot n (its date, time and places from the plan saved at
 *        Finish; once per slot): the words from post.json and one picture: her upload, a Peak Drive photo, or a designed card (PNG/JPEG, base64).
 *        Never approves, never publishes, never removes; no video. */
if ($cmd === 'guide') {
    $t0 = jvAll()[$a3] ?? null; if (!$t0) jvRefuse('no such conversation');
    if ($a4 === 'helpers') {   /* the interview's "who else should help": for the watcher's alert to Matthew only (a build conversation), never a drafting rule */
        $last = null; foreach ($t0['msgs'] as $m) if ($m['who'] === 'person') $last = $m;
        if (($last['mode'] ?? '') !== 'build') jvRefuse('helpers: the build conversation only');
        $FP = pcObFirstPlan(); echo is_array($FP) ? (string) ($FP['helpers'] ?? '') : '', "\n"; exit(0);
    }
    echo pcObGuide(); exit(0);
}
if ($cmd === 'build') {
    $W = jvWorking($a3); if (!$W) jvRefuse('that conversation is not being worked on');
    [$TK, $LAST] = $W; if (($LAST['mode'] ?? '') !== 'build') jvRefuse('build is only for the brand guide\'s build conversation');
    $WHO = (string) $LAST['from']; $CO = jvTicketApp($TK);
    if (PC_COMPANY === '' || $CO !== PC_COMPANY) jvRefuse('that conversation belongs to another calendar');
    if (!pcObFor($WHO)) jvRefuse('the brand guide interview is not switched on for ' . $WHO);
    $FP = pcObFirstPlan(); if (!is_array($FP)) jvRefuse('there is no finished brand guide to build from');
    $op = $a4; $arg = (string) ($argv[5] ?? ''); $BY = $WHO . ' (by J.A.R.V.I.S.)';
    $made = function () use ($CO): array { $o = []; foreach (pcState()['posts'] as $p) if ($p['client'] === $CO && $p['status'] !== 'removed' && preg_match('/^onboard:(\d+)$/', (string) $p['src'], $m)) $o[(int) $m[1]] = $p['id']; return $o; };
    $b64 = function (string $f, int $edge = 1200): string {
        $im = @imagecreatefromstring((string) @file_get_contents($f)); if (!$im) jvRefuse('that picture could not be read');
        [$w, $h] = [imagesx($im), imagesy($im)]; $s = min(1, $edge / max($w, $h)); $o = imagecreatetruecolor(max(1, (int) round($w * $s)), max(1, (int) round($h * $s)));
        imagecopyresampled($o, $im, 0, 0, 0, 0, imagesx($o), imagesy($o), $w, $h); ob_start(); imagejpeg($o, null, 82); return base64_encode((string) ob_get_clean());
    };
    $drive = pcObDrive(); $dIdx = function () use ($drive): array { if ($drive === '') return []; $j = json_decode((string) @file_get_contents($drive . '/index.json'), true); return (array) ($j['photos'] ?? []); };
    if ($op === 'plan') { $m = $made(); jvOut(['person' => $WHO, 'company' => $CO, 'guide' => pcObGuide(), 'plan' => array_map(fn($it) => $it + ['made' => $m[(int) $it['n']] ?? null], (array) ($FP['plan']['items'] ?? [])), 'notes' => $FP['plan']['notes'] ?? [], 'helpers' => (string) ($FP['helpers'] ?? '')]); exit(0); }
    if ($op === 'uploads') { $A = pcObRead(false); jvOut(array_map(fn($u) => array_intersect_key($u, array_flip(['id', 'kind', 'type', 'name', 'w', 'h'])), (array) $A['uploads'])); exit(0); }
    if ($op === 'upload') { $f = pcObFilePath(false, $arg, false); if (!$f || substr($f, -4) !== '.jpg') jvRefuse('no such photo of hers (videos cannot be looked at or posted from here)'); echo $b64($f), "\n"; exit(0); }
    if ($op === 'drive') {
        $q = strtolower(trim(implode(' ', array_slice($argv, 5)))); $o = [];
        foreach ($dIdx() as $p) { $hay = strtolower($p['folder'] . ' ' . $p['name']); if ($q !== '' && array_filter(explode(' ', $q), fn($w) => $w !== '' && strpos($hay, $w) === false)) continue; $o[] = ['id' => $p['id'], 'folder' => $p['folder'], 'name' => $p['name'], 'w' => $p['w'], 'h' => $p['h']]; if (count($o) >= 60) break; }
        jvOut(['found' => count($o), 'photos' => $o]); exit(0);
    }
    if ($op === 'drivephoto') { if (!preg_match('/^[0-9a-f]{16}$/', $arg) || !is_file($drive . '/files/' . $arg . '.jpg')) jvRefuse('no such Peak Drive photo'); echo $b64($drive . '/files/' . $arg . '.jpg'), "\n"; exit(0); }
    if ($op !== 'create') jvRefuse('build: plan, uploads, upload, drive, drivephoto or create');
    $n = (int) $arg; $item = null; foreach ((array) ($FP['plan']['items'] ?? []) as $it) if ((int) $it['n'] === $n) $item = $it;
    if (!$item) jvRefuse('no plan slot ' . $arg);
    if (isset($made()[$n])) jvRefuse('slot ' . $n . ' already has its draft (' . $made()[$n] . ')');
    $B = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($B)) jvRefuse('post.json is not JSON');
    $fb = pcText($B['fb'] ?? '', 5000); $ig = pcText($B['ig'] ?? '', PC_IG_MAX); $note = pcText($B['note'] ?? '', 1000);
    $tg = array_values(array_intersect(['fb', 'ig'], (array) $item['targets']));
    if ((in_array('fb', $tg, true) && trim($fb) === '') || (in_array('ig', $tg, true) && trim($ig) === '')) jvRefuse('write the words for ' . implode(' and ', array_map(fn($t) => $t === 'fb' ? 'Facebook (fb)' : 'Instagram (ig)', $tg)));
    $im = (array) ($B['image'] ?? []); $src = (string) ($im['src'] ?? ''); $tmp = null; $from = '';
    if ($src === 'upload') { $f = pcObFilePath(false, (string) ($im['id'] ?? ''), false); if (!$f || substr($f, -4) !== '.jpg') jvRefuse('no such photo of hers'); $tmp = pcObFit($f); $from = 'her upload ' . $im['id']; }
    elseif ($src === 'drive') { $id = (string) ($im['id'] ?? ''); if (!preg_match('/^[0-9a-f]{16}$/', $id) || !is_file($drive . '/files/' . $id . '.jpg')) jvRefuse('no such Peak Drive photo'); $tmp = pcObFit($drive . '/files/' . $id . '.jpg'); $from = 'Peak Drive photo ' . $id; }
    elseif ($src === 'card') {
        $bin = base64_decode((string) ($im['b64'] ?? ''), true); if ($bin === false || strlen($bin) < 1000 || strlen($bin) > 8 * 1024 * 1024) jvRefuse('the card did not come through');
        $gi = @getimagesizefromstring($bin); if (!$gi || !in_array($gi[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG], true)) jvRefuse('a card is a PNG or JPEG');
        $raw = sys_get_temp_dir() . '/jvcard-' . bin2hex(random_bytes(6)); file_put_contents($raw, $bin); $tmp = pcObFit($raw); @unlink($raw); $from = 'designed card';
    } else jvRefuse('image.src: upload, drive or card (real photos or a designed card only; never an AI picture)');
    if (!$tmp) jvRefuse('that picture could not be used (too small or unreadable)');
    $img = pcStoreImage($tmp, 'brand-build.jpg'); @unlink($tmp); if (isset($img['error'])) jvRefuse($img['error']);
    $res = pcMutate(function (array &$S) use ($CO, $n, $item, $tg, $fb, $ig, $note, $img, $BY, $from) {
        foreach ($S['posts'] as $q) if ($q['client'] === $CO && $q['status'] !== 'removed' && $q['src'] === 'onboard:' . $n) return ['error' => 'slot ' . $n . ' already has its draft'];
        $c = $S['clients'][$CO] ?? null; if (!$c || !empty($c['archived'])) return ['error' => 'no such client here'];
        $p = pcNewPost($CO, ['src' => 'onboard:' . $n, 'at' => pcAt((string) $item['date'], (string) $item['time']), 'targets' => $tg, 'fb' => $fb, 'ig' => $ig, 'note' => $note, 'images' => [$img]], $BY);
        pcLog($p, $BY, 'Made as a draft from the brand guide (' . $item['why'] . '; picture: ' . $from . ')');
        $S['posts'][$p['id']] = $p; return ['ok' => true, 'id' => $p['id'], 'status' => 'draft', 'when' => pcWall((int) $p['at']), 'slot' => $n];
    });
    if (isset($res['error'])) { @unlink(PC_MEDIA_DIR . '/' . $img['file']); jvRefuse($res['error']); }
    jvOut($res); exit(0);
}

/* ---- the post calendar: act as the conversation's writer ---- */
$W = jvWorking($a3); if (!$W) jvRefuse('that conversation is not being worked on');
[$TK, $LAST] = $W;
/* 2026-12-09: a view-only writer (a viewer, or a Peak home sign-in with no account here) is ask mode: J.A.R.V.I.S. never changes a post for them */
if (($LAST['mode'] ?? '') === 'ask') jvRefuse('this person\'s sign-in is view only here: J.A.R.V.I.S. answers, and any change goes to Matthew');
$acct = (string) ($LAST['acct'] ?? ''); $codes = (array) (pcJread('accounts.json', ['codes' => []])['codes'] ?? []);
$A = $acct !== '' ? ($codes[$acct] ?? null) : null;
if ($acct === '') {   /* a sign-in from before 16 Nov carries no account key: the one account with that name and role, if there is exactly one */
    $m = array_values(array_filter($codes, fn($a) => strcasecmp((string) ($a['name'] ?? ''), (string) $LAST['from']) === 0 && (string) ($a['role'] ?? '') === (string) ($LAST['role'] ?? '')));
    $A = count($m) === 1 ? $m[0] : null;
}
if (!$A) jvRefuse('the person who wrote has no post calendar account now');
$ROLE = (string) $A['role']; $ME = (string) $A['name'];
if (!in_array($ROLE, ['admin', 'editor', 'client', 'drafter'], true)) jvRefuse('that account cannot change posts');   /* drafter (2026-12-09): writes drafts, like an editor */
$SCOPE = in_array($ROLE, defined('PC_SCOPED') ? PC_SCOPED : ['client'], true) ? array_values(array_map('strval', (array) ($A['clients'] ?? []))) : null;
$BY = $ME . ' (by J.A.R.V.I.S.)';
$inScope = fn(string $c) => $SCOPE === null || in_array($c, $SCOPE, true);
$op = $a4; $pid = (string) ($argv[5] ?? '');
$S = pcState();
$brief = function (array $p) use ($S): array {
    return ['id' => $p['id'], 'client' => $p['client'], 'clientName' => $S['clients'][$p['client']]['name'] ?? $p['client'], 'status' => $p['status'], 'type' => $p['type'],
        'when' => $p['at'] ? pcWall((int) $p['at']) : 'not scheduled', 'targets' => $p['targets'], 'fb' => mb_substr((string) $p['fb'], 0, 160), 'pictures' => count((array) $p['images']),
        'pinned' => !empty($p['pinned']), 'card' => is_array($p['card'] ?? null), 'openRequest' => (bool) pcOpenRequest($p)];
};
$need = function () use ($S, $pid, $inScope): array {
    $p = $S['posts'][$pid] ?? null; if (!preg_match('/^p[0-9a-f]{10}$/D', $pid) || !$p || $p['status'] === 'removed' || !$inScope((string) $p['client'])) jvRefuse('no such post for this person');
    return $p;
};
if ($op === 'list') {
    $cf = $pid; $o = [];
    foreach ($S['posts'] as $p) { if ($p['status'] === 'removed' || !$inScope((string) $p['client']) || ($cf !== '' && $p['client'] !== $cf)) continue; if ($p['status'] === 'published' && (int) $p['at'] < pcNow() - 14 * 86400) continue; $o[] = $brief($p); }
    usort($o, fn($x, $y) => [$x['when'] === 'not scheduled', $S['posts'][$x['id']]['at']] <=> [$y['when'] === 'not scheduled', $S['posts'][$y['id']]['at']]);
    jvOut(['person' => $ME, 'role' => $ROLE, 'clients' => array_values(array_map(fn($c) => ['id' => $c['id'], 'name' => $c['name']], array_filter($S['clients'], fn($c) => $inScope((string) $c['id'])))), 'posts' => $o]); exit(0);
}
if ($op === 'show') {
    $p = $need(); $c = $S['clients'][$p['client']] ?? [];
    jvOut($brief($p) + ['fb' => $p['fb'], 'ig' => $p['ig'], 'li' => $p['li'] ?? '', 'li_comment' => $p['li_comment'] ?? '', 'note' => $p['note'], 'images' => array_map(fn($i) => ['url' => $i['url'] ?? '', 'kind' => $i['kind'] ?? 'picture', 'caption' => $i['caption'] ?? ''], (array) $p['images']),
        'approvedBy' => $p['approval']['by'] ?? null, 'holds' => array_keys((array) ($c['holds'] ?? [])), 'rollForward' => !empty($c['roll']), 'requests' => array_map(fn($r) => ['text' => $r['text'], 'by' => $r['by'], 'answered' => !empty($r['answered'])], (array) ($p['requests'] ?? [])),
        'history' => array_slice(array_map(fn($l) => pcWall((int) $l['at'], 'j M g:i a') . ' ' . $l['by'] . ': ' . $l['what'], (array) ($p['log'] ?? [])), -8)]); exit(0);
}
if (!in_array($op, ['edit', 'date', 'undate', 'photo'], true)) jvRefuse('J.A.R.V.I.S. can only change a draft\'s words, date and photos here (' . $op . ' goes to Matthew)');
$p0 = $need(); $c0 = $S['clients'][$p0['client']] ?? [];
if (in_array($p0['status'], ['publishing', 'published'], true)) jvRefuse('this post has gone (or is going) out, so it cannot change');
if ($p0['status'] === 'failed') jvRefuse('this post failed to go out; only an approver can move it back to draft');
if (!empty($c0['archived'])) jvRefuse('this client is archived');
if (in_array($op, ['date', 'undate'], true)) {
    if (!empty($p0['pinned'])) jvRefuse('this post is pinned to its date (Matthew\'s rule), so its date stays');
    if (!empty($c0['roll'])) jvRefuse('this client\'s schedule is rolling forward until its sign-ins are in, so dates are Matthew\'s');
    if (!empty($c0['holds'])) jvRefuse('this client\'s posting is on hold, so dates are Matthew\'s');
}
$photoTmp = null;
if ($op === 'photo') {
    $f = (string) ($argv[6] ?? '');
    if (!preg_match('/^p[0-9]{10}[0-9a-f]{6}\.(jpg|png)$/D', $f) || !is_file(jvFilesDir() . '/' . $a3 . '/' . $f)) jvRefuse('that photo is not one sent in this conversation (JPEG or PNG)');
    if (is_array($p0['card'] ?? null)) jvRefuse('this is a designed card: the photo behind its words is changed with Change photo under the card, in the app');
    if (pcHasVideo($p0)) jvRefuse('this post is a video');
    $photoTmp = sys_get_temp_dir() . '/jv-' . bin2hex(random_bytes(6)) . '.' . pathinfo($f, PATHINFO_EXTENSION); copy(jvFilesDir() . '/' . $a3 . '/' . $f, $photoTmp);
    if (function_exists('pcStripMeta')) pcStripMeta($photoTmp);
    $img = pcStoreImage($photoTmp, 'chat-photo.' . pathinfo($f, PATHINFO_EXTENSION)); @unlink($photoTmp);
    if (isset($img['error'])) jvRefuse($img['error']);
}
$val = $op === 'edit' ? (string) stream_get_contents(STDIN) : '';
$res = pcMutate(function (array &$S) use ($op, $pid, $argv, $val, $BY, &$img, $inScope) {
    $p = $S['posts'][$pid] ?? null; if (!$p || $p['status'] === 'removed' || !$inScope((string) $p['client'])) return ['error' => 'no such post for this person'];
    if (in_array($p['status'], ['publishing', 'published', 'failed'], true)) return ['error' => 'this post can no longer change'];
    $before = pcFingerprint($p); $old = null; $what = '';
    if ($op === 'edit') {
        $k = (string) ($argv[6] ?? ''); $max = ['fb' => 5000, 'ig' => PC_IG_MAX, 'li' => defined('PC_LI_MAX') ? PC_LI_MAX : 3000, 'li_comment' => defined('PC_LI_COMMENT_MAX') ? PC_LI_COMMENT_MAX : 1250][$k] ?? 0;
        if (!$max) return ['error' => 'which words: fb, ig, li or li_comment'];
        if (in_array($k, ['li', 'li_comment'], true) && !(function_exists('pcLiAllowed') && pcLiAllowed((string) $p['client']))) return ['error' => 'LinkedIn is not set up for this client'];
        $t = pcText($val, $max + 1); if (mb_strlen($t) > $max) return ['error' => 'that is over the ' . $max . '-character limit'];
        if (trim($t) === '' && $k !== 'li_comment') return ['error' => 'the words cannot be empty'];
        $p[$k] = $t; $what = ['fb' => 'Facebook words', 'ig' => 'Instagram words', 'li' => 'LinkedIn words', 'li_comment' => 'LinkedIn first comment'][$k] . ' edited';
    } elseif ($op === 'date') {
        $at = pcAt((string) ($argv[6] ?? ''), (string) ($argv[7] ?? '')); if ($at === null) return ['error' => 'that date or time does not look right (YYYY-MM-DD HH:MM, Colorado time)'];
        if ($at < pcNow() + 600) return ['error' => 'pick a time at least 10 minutes from now'];
        $p['at'] = $at; $what = 'Date set to ' . pcWall($at);
    } elseif ($op === 'undate') { $p['at'] = null; $what = 'Date taken off (not scheduled)'; }
    else {
        $rep = isset($argv[7]) && $argv[7] !== '' ? (int) $argv[7] : null;
        if ($p['type'] === 'single') { $old = $p['images'][0] ?? null; $p['images'] = [$img]; }
        elseif ($rep !== null && isset($p['images'][$rep])) { $old = $p['images'][$rep]; $img['caption'] = (string) ($old['caption'] ?? ''); $p['images'][$rep] = $img; }
        else { if (count($p['images']) >= 10) return ['error' => 'a photo set holds at most 10 pictures']; $p['images'][] = $img; }
        $what = 'Picture ' . ($old ? 'replaced' : 'added') . ' (sent in the J.A.R.V.I.S. chat)';
    }
    pcLog($p, $BY, $what);
    $dropped = false;
    if ($p['status'] === 'approved' && pcFingerprint($p) !== $before) { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, $BY, 'Approval dropped: edited after it was approved'); $dropped = true; }
    $S['posts'][$pid] = $p;
    if ($old && function_exists('pcDropUnused')) pcDropUnused($S, $p, $old);
    return ['ok' => true, 'what' => $what, 'status' => $p['status'], 'approvalDropped' => $dropped, 'when' => $p['at'] ? pcWall((int) $p['at']) : 'not scheduled'];
});
if (isset($res['error'])) { if ($op === 'photo' && !empty($img['file'])) @unlink(PC_MEDIA_DIR . '/' . $img['file']); jvRefuse($res['error']); }
jvOut($res); exit(0);
