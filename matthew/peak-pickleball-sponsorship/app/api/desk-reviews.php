<?php
/* Review replies (9 Dec 2026, Matthew: a system for replying to Peak's Google reviews; HE approves every reply, nothing posts by itself, not
 * even a 5-star thank-you). The page is reviews/ in the Peak app; the work is done by the server tool assistant-private/gbp-reviews.php
 * (it holds the review words and the Google sign-in; it reads every review nightly, J.A.R.V.I.S. drafts a reply for each one waiting and
 * tells Matthew). This file is the page's door to it:
 *   rvlist                   the waiting reviews (1-3 stars first), their drafts, the skipped ones and the post log
 *   rvsave {id, text}        his edit of a draft          rvskip / rvunskip {id}
 *   rvredraft {id, note}     a fresh draft (note: what to change, optional)
 *   rvpost {id, text}        Approve & post: the ONLY way a reply reaches Google
 * Who: Matthew's own login (rvOwner: Matthew Sharpe). The read-only Claude Check account may look (rvlist) and nothing else. Everyone else: 403, no tile.
 * Never through J.A.R.V.I.S. (php desk.php as: refused in handleIn) and never while Matthew sees someone else's desk (X-View-As makes him
 * that person, who may not). Approve & post writes a ticket (tickets/<random>.json in the reviews data: who, which review, the SHA-256 of the
 * exact words, when) and hands it to gbp-reviews.php post, which refuses without one, uses it once and only within 2 minutes.
 * The 5-star batch (10 Dec, Matthew: "yes build the 5 star button"; post many 5-star thank-yous at once after he reads them):
 *   rvbatch {items: [{id, text}], approve}   his one confirm ("Post 37 replies on Google now?") writes a batch ticket: tickets/batch-<random>.json
 *                                            (who, the SHA-256 of each exact text by review, when, which are used). Every one must be a
 *                                            WAITING review with 5 stars (the server tool's list says so). Lasts 10 minutes.
 *   rvbatchpost {ticket, id, text}           the page sends them one after another: each review once, its words exactly as ticketed, at
 *                                            most one a second (paced here). Each goes through the same one-use ticket and gbp-reviews.php
 *                                            post as Approve & post, with --stars=5 (Google is asked again first: replied, gone or not 5
 *                                            stars any more is skipped, nothing posted). If Google refuses one, the batch ticket is torn up
 *                                            and the rest stay waiting. Logged in posts.jsonl like a single post.
 *   rvbatchstop {ticket}                     his Stop: the ticket is torn up.
 * Same who as Approve & post: his own login, never Claude Check, never php desk.php as, never with X-View-As.
 * Peak's own team (10 Dec 2026, Matthew: "build it out for cammie tyler and scott ... keep it hidden then I will let you know when to unlock
 * it"; once he has posted the backlog, Peak keeps up the replies on its own logins):
 *   rvteam                   GET: the switch (on, by, at, who). POST {on}: flips it. Matthew's own login only (rvOwner), never Claude Check,
 *                            never php desk.php as (handleIn refuses every rv action), never with X-View-As. More › Settings, his login.
 *   The switch is peak-reviews-data/reviews-team.json ({on, by, at}); missing = OFF. The server tool reads the same file, so a ticket in a
 *   team member's name is refused there too while it is off.
 *   RV_TEAM is the allow-list, by exact account name: Tyler and Cammie (the Peak apps accounts) and Scott Wilson (seller). While OFF they
 *   get nothing (no tile, every rv action 403, as before). While ON each gets the tile and the whole page as Matthew has it: edit, Redraft,
 *   Skip, Approve & post and the 5-star batch, through the same one-use tickets, written in their own name (the post log shows who). Nobody
 *   else, ever: not Brandon, Bria, Cai, Claire, Lance, Nneka or anyone added later. The nightly draft alert stays Matthew's alone.
 * 10 Dec .9 (Matthew: "Open the 1-3 stars for cammie and tyler on the peak homepage."; and "yes add the daily cap and newest first."):
 *   The team is Tyler and Cammie only (Scott Wilson out), and only for 1-3 star reviews: rvlist gives them the 1-3 star ones only (and only
 *   those rows of the post log); save, skip, put back, redraft and post on a 4-5 star review answer 403; the 5-star batch (rvbatch,
 *   rvbatchpost, rvbatchstop) is never theirs. 4-5 stars stay Matthew's own login. The server tool refuses a team ticket on a 4-5 star review too.
 *   The daily cap: at most RV_DAY_CAP replies (75; Matthew may change it in More › Settings, reviews-cap.json) posted per Colorado day,
 *   counting every reply posted that day (one at a time and the batch alike, from posts.jsonl, ok rows). rvlist says how many are left
 *   (day: cap, posted, left). The batch never takes more than what is left (rvbatch refuses more; rvbatchpost stops cleanly at the cap and
 *   tears the ticket up, the rest stay waiting). One at a time: a 4-5 star reply waits at the cap; a 1-3 star reply still goes out (with a
 *   warning on the page), because answering a bad review should not wait a day.
 *   Newest first: rvlist gives the 1-3 star ones first, then everything by review date, newest first; the batch posts in that order. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const RV_ACTIONS = ['rvlist', 'rvsave', 'rvskip', 'rvunskip', 'rvredraft', 'rvpost', 'rvbatch', 'rvbatchpost', 'rvbatchstop', 'rvteam'];
const RV_BATCH_SECS = 600;   /* a batch ticket lasts 10 minutes */
const RV_BATCH_MAX = 200;
const RV_BATCH_GAP = 1.0;    /* seconds between two posts of a batch: polite to Google's API */
const RV_LOOKER = 'Claude Check';
function rvLooker(string $me): bool { return strcasecmp(trim($me), RV_LOOKER) === 0; }
/** Matthew's own login (the test server's stand-in: DESK_RV_OWNER, so the desk's other tests keep their tile lists) */
function rvOwner(string $me): bool { if (strcasecmp(trim($me), 'Matthew Sharpe') === 0) return true; $t = rvTest() ? trim((string) getenv('DESK_RV_OWNER')) : ''; return $t !== '' && strcasecmp(trim($me), $t) === 0; }
/** Peak's own team (10 Dec 2026): the allow-list, by exact account name; only while Matthew's switch is on */
const RV_TEAM = ['Tyler', 'Cammie'];   /* 10 Dec .9: Scott Wilson out; 1-3 star reviews only */
const RV_TEAM_FILE = 'reviews-team.json';
const RV_DAY_CAP = 75;                  /* 10 Dec .9: replies posted per Colorado day, all of them (reviews-cap.json overrides, his login) */
const RV_CAP_FILE = 'reviews-cap.json';
const RV_TZ = 'America/Denver';
const RV_CAP_MSG = 'Daily limit reached (%d). The rest stay waiting for tomorrow.';
function rvTeamConf(): array { $f = rvData() . '/' . RV_TEAM_FILE; $j = is_file($f) ? json_decode((string) @file_get_contents($f), true) : null; return is_array($j) ? $j : []; }
function rvTeamOn(): bool { return (rvTeamConf()['on'] ?? false) === true; }
function rvTeamMember(string $me): bool { return in_array(trim($me), RV_TEAM, true); }
function rvTeam(string $me): bool { return rvTeamMember($me) && rvTeamOn(); }
function rvMay(string $me): bool { return rvOwner($me) || rvLooker($me) || rvTeam($me); }
/** who may save, skip, redraft and post: Matthew; the team only while the switch is on */
function rvPoster(string $me): bool { return rvOwner($me) || rvTeam($me); }
/** the team (not Matthew, not Claude Check): 1-3 star reviews only */
function rvLowOnly(string $me): bool { return !rvOwner($me) && !rvLooker($me) && rvTeam($me); }
function rvLowStars(int $n): bool { return $n >= 1 && $n <= 3; }
/** the daily cap (Matthew's setting, else RV_DAY_CAP) */
function rvCap(): int { $f = rvData() . '/' . RV_CAP_FILE; $j = is_file($f) ? json_decode((string) @file_get_contents($f), true) : null; $c = is_array($j) ? (int) ($j['cap'] ?? 0) : 0; return $c >= 1 && $c <= 500 ? $c : RV_DAY_CAP; }
/** replies posted on Google today (Colorado day), every one: from posts.jsonl, the rows that posted */
function rvPostedToday(): int {
    $f = rvData() . '/posts.jsonl'; if (!is_file($f)) return 0;
    $from = (new DateTimeImmutable('today', new DateTimeZone(RV_TZ)))->getTimestamp(); $n = 0;
    foreach (file($f, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $l) { $r = json_decode($l, true); if (is_array($r) && ($r['ok'] ?? false) === true && (int) ($r['at'] ?? 0) >= $from) $n++; }
    return $n;
}
function rvDay(): array { $cap = rvCap(); $p = rvPostedToday(); return ['cap' => $cap, 'posted' => $p, 'left' => max(0, $cap - $p)]; }
function rvCapMsg(): string { return sprintf(RV_CAP_MSG, rvCap()); }
/** a waiting or skipped review's stars, from the server tool's list (fails when it is not there) */
function rvStarsOf(string $id): int {
    $L = rvRun(['list']); if (empty($L['ok'])) { $a = rvAnswer($L); fail($a['error'], http_response_code() ?: 400); }
    foreach ($L['items'] ?? [] as $x) if ((string) ($x['hid'] ?? '') === $id) return (int) ($x['stars'] ?? 0);
    fail('That review isn’t waiting for a reply any more.', 410);
}
/** newest first: the 1-3 star ones on top, then by the review's date, newest first (then its last change) */
function rvNewest(array $W): array {
    usort($W, function ($a, $b) {
        $la = rvLowStars((int) ($a['stars'] ?? 0)); $lb = rvLowStars((int) ($b['stars'] ?? 0));
        if ($la !== $lb) return $la ? -1 : 1;
        return [(string) ($b['date'] ?? ''), (string) ($b['updated'] ?? '')] <=> [(string) ($a['date'] ?? ''), (string) ($a['updated'] ?? '')];
    });
    return $W;
}
function rvTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function rvTool(): string { return (rvTest() ? (string) getenv('DESK_RV_TOOL') : '') ?: dirname(__DIR__, 3) . '/assistant-private/gbp-reviews.php'; }
function rvData(): string { return (rvTest() ? (string) getenv('PEAK_REVIEWS_DATA') : '') ?: dirname(__DIR__, 3) . '/peak-reviews-data'; }
/** one call to the server tool: its JSON answer, or an error */
function rvRun(array $args, string $stdin = ''): array {
    $tool = rvTool(); if (!is_file($tool)) return ['ok' => false, 'error' => 'Review replies aren’t set up on this server yet.'];
    $p = @proc_open(array_merge([deskPhp(), $tool], $args), [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($p)) return ['ok' => false, 'error' => 'Review replies couldn’t start. Try again.'];
    fwrite($pipes[0], $stdin); fclose($pipes[0]); $out = (string) stream_get_contents($pipes[1]); $err = (string) stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]); proc_close($p);
    $lines = array_values(array_filter(explode("\n", trim($out)), 'strlen')); $j = $lines ? json_decode((string) end($lines), true) : null;
    if (!is_array($j)) { error_log('peak review replies: ' . mb_substr($err . ' ' . $out, 0, 300)); return ['ok' => false, 'error' => 'Review replies hit a problem. Try again.']; }
    return $j;
}
/** the home tile's counts (counts.json, written by the server tool: numbers only), or null */
function rvCountsHome(): ?array {
    $f = rvData() . '/counts.json'; $j = is_file($f) ? json_decode((string) @file_get_contents($f), true) : null;
    return is_array($j) && isset($j['waiting']) ? ['waiting' => (int) $j['waiting'], 'low' => (int) ($j['low'] ?? 0), 'perm' => !empty($j['perm'])] : null;
}
function rvId(array $b): string { $id = (string) ($b['id'] ?? ''); if (!preg_match('/^[a-f0-9]{16}$/', $id)) fail('No such review.', 404); return $id; }
function rvText(array $b): string { $t = trim(str_replace("\r\n", "\n", (string) ($b['text'] ?? ''))); if ($t === '') fail('Write a reply first.'); if (mb_strlen($t) > 4000) fail('That reply is too long for Google (4,000 characters).'); return $t; }
function rvAnswer(array $r): array {
    if (!empty($r['ok'])) return $r;
    $code = ['permission' => 409, 'replied' => 409, 'stars' => 409, 'gone' => 410, 'ticket' => 403][(string) ($r['why'] ?? '')] ?? 400;
    http_response_code($code);
    return ['ok' => false, 'error' => (string) ($r['error'] ?? 'That didn’t work.')] + (isset($r['why']) ? ['why' => (string) $r['why']] : []);
}
function rvAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if ($action === 'rvteam') return rvTeamAction($isPost, $body, $ME);
    if (!rvMay($ME) || defined('DESK_VIA')) fail('Review replies are Matthew’s own.', 403);
    $low = rvLowOnly($ME);
    if ($action === 'rvlist') {
        $r = rvAnswer(rvRun(['list'])); if (empty($r['ok'])) return $r;
        $r['items'] = rvNewest(array_values(array_filter((array) ($r['items'] ?? []), fn($x) => !$low || rvLowStars((int) ($x['stars'] ?? 0)))));
        if ($low) {   /* Tyler and Cammie: the 1-3 star ones only, their log rows only, and counts of those only */
            $r['log'] = array_values(array_filter((array) ($r['log'] ?? []), fn($x) => rvLowStars((int) ($x['stars'] ?? 0))));
            $n = count(array_filter($r['items'], fn($x) => ($x['state'] ?? '') === 'waiting'));
            $r['counts'] = ['waiting' => $n, 'low' => $n, 'perm' => !empty(($r['counts'] ?? [])['perm'])];
        }
        return $r + ['look' => rvLooker($ME) || defined('DESK_VIEWER'), 'team' => $low, 'day' => rvDay()];
    }
    if (!$isPost) fail('POST required', 405);
    if (rvLooker($ME) || !rvPoster($ME) || defined('DESK_VIEWER')) fail('This account only looks, so nothing is saved or posted.', 403);
    if (trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '') fail('You are looking at someone else’s desk: review replies are saved and posted only as yourself.', 403);
    if ($low && in_array($action, ['rvbatch', 'rvbatchpost', 'rvbatchstop'], true)) fail('The 5-star batch is Matthew’s own.', 403);
    if ($action === 'rvbatch') return rvBatch($body, $ME);
    if ($action === 'rvbatchpost') return rvBatchPost($body, $ME);
    if ($action === 'rvbatchstop') { $f = rvBatchFile((string) ($body['ticket'] ?? '')); if ($f !== '') @unlink($f); return ['ok' => true]; }
    $id = rvId($body);
    $stars = null;
    if ($low) { $stars = rvStarsOf($id); if (!rvLowStars($stars)) fail('Tyler and Cammie reply to 1–3 star reviews; 4–5 star reviews are Matthew’s.', 403); }
    if ($action === 'rvsave') return rvAnswer(rvRun(['save', $id], rvText($body)));
    if ($action === 'rvskip') return rvAnswer(rvRun(['skip', $id, '--by=' . $ME]));
    if ($action === 'rvunskip') return rvAnswer(rvRun(['unskip', $id]));
    if ($action === 'rvredraft') return rvAnswer(rvRun(['redraft', $id], mb_substr(trim((string) ($body['note'] ?? '')), 0, 500)));
    if ($action === 'rvpost') {
        $text = rvText($body);
        if (empty($body['approve'])) fail('Tap Approve & post to post it.');
        /* the daily cap: a 4-5 star reply waits at the cap; a 1-3 star reply still goes out (the page warned), a bad review should not wait a day */
        $day = rvDay(); $over = $day['left'] <= 0;
        if ($over) { $stars ??= rvStarsOf($id); if (!rvLowStars($stars)) { http_response_code(429); return ['ok' => false, 'why' => 'cap', 'error' => sprintf('Daily limit reached (%d). This one stays waiting for tomorrow.', $day['cap']), 'day' => $day]; } }
        $r = rvAnswer(rvPostOne($id, $text, $ME));
        return $r + ['day' => rvDay()] + ($over && !empty($r['ok']) ? ['over' => true] : []);
    }
    fail('Unknown action.', 404);
}
/** the team switch (10 Dec 2026): Matthew's own login reads and flips it; nobody else, never through J.A.R.V.I.S., never with X-View-As */
function rvTeamAction(bool $isPost, array $body, string $ME): array {
    if (!rvOwner($ME) || rvLooker($ME) || defined('DESK_VIA') || defined('DESK_VIEWER') || trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '')
        fail('Only Matthew opens Review replies to Peak’s team, on his own login.', 403);
    if ($isPost) {
        $hasOn = array_key_exists('on', $body); $hasCap = array_key_exists('cap', $body);
        if (!$hasOn && !$hasCap) fail('On or off?');
        if ($hasOn && !is_bool($body['on'])) fail('On or off?');
        if ($hasCap && (!is_int($body['cap']) || $body['cap'] < 1 || $body['cap'] > 500)) fail('The daily limit is a number from 1 to 500.');
        if ($hasOn) { rvWriteJson(RV_TEAM_FILE, ['on' => $body['on'], 'by' => $ME, 'at' => time()]); rvTeamLog(['on' => $body['on'], 'by' => $ME]); }
        if ($hasCap) { rvWriteJson(RV_CAP_FILE, ['cap' => $body['cap'], 'by' => $ME, 'at' => time()]); rvTeamLog(['cap' => $body['cap'], 'by' => $ME]); }
    }
    $c = rvTeamConf();
    return ['ok' => true, 'on' => ($c['on'] ?? false) === true, 'by' => (string) ($c['by'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'who' => RV_TEAM, 'day' => rvDay(), 'capDefault' => RV_DAY_CAP];
}
/** one small settings file in the reviews data, written whole (tmp, 0600, rename) */
function rvWriteJson(string $name, array $v): void {
    $js = json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); $f = rvData() . '/' . $name; $t = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (!is_dir(rvData())) @mkdir(rvData(), 0700, true);
    if (file_put_contents($t, $js) !== strlen($js) || !@chmod($t, 0600) || !rename($t, $f)) { @unlink($t); fail('Not saved.', 500); }
}
/** 10 Dec .9: every change of the switch or the daily limit, one line in reviews-team.log (who, when, what) */
function rvTeamLog(array $row): void { @file_put_contents(rvData() . '/reviews-team.log', json_encode(['at' => time()] + $row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); @chmod(rvData() . '/reviews-team.log', 0600); }
function rvTicketDir(): string { $d = rvData() . '/tickets'; if (!is_dir($d)) @mkdir($d, 0700, true); return $d; }
/** one post through the server tool: a one-use ticket for this review and these exact words, in his name */
function rvPostOne(string $id, string $text, string $ME, array $more = []): array {
    $n = bin2hex(random_bytes(16)); $f = rvTicketDir() . '/' . $n . '.json';
    $js = json_encode(['hid' => $id, 'sha' => hash('sha256', $text), 'by' => $ME, 'at' => time()]);
    if (file_put_contents($f, $js) !== strlen($js)) fail('Couldn’t get it ready to post. Try again.', 500);
    @chmod($f, 0600);
    $r = rvRun(array_merge(['post', $id, $n], $more), $text); @unlink($f);
    return $r;
}
/** the batch ticket's file for a ticket id, or '' */
function rvBatchFile(string $t): string { return preg_match('/^[a-f0-9]{32}$/', $t) ? rvTicketDir() . '/batch-' . $t . '.json' : ''; }
/** his one confirm for the 5-star batch: the ticket that lets the page post exactly these words to exactly these reviews, each once */
function rvBatch(array $body, string $ME): array {
    if (empty($body['approve'])) fail('Tap Post on the 5-star batch to post them.');
    $items = is_array($body['items'] ?? null) ? array_values($body['items']) : [];
    if (!$items) fail('Tick at least one reply first.');
    if (count($items) > RV_BATCH_MAX) fail('At most ' . RV_BATCH_MAX . ' replies in one batch.');
    $day = rvDay();   /* 10 Dec .9: never more than what is left today */
    if ($day['left'] <= 0) fail(rvCapMsg(), 429);
    if (count($items) > $day['left']) fail('Only ' . $day['left'] . ' left today (daily limit ' . $day['cap'] . '). Untick some; the rest stay waiting for tomorrow.', 429);
    $L = rvRun(['list']); if (empty($L['ok'])) return rvAnswer($L);
    $W = []; foreach ($L['items'] ?? [] as $x) if (($x['state'] ?? '') === 'waiting') $W[(string) $x['hid']] = (int) $x['stars'];
    $sha = [];
    foreach ($items as $it) {
        $id = rvId(is_array($it) ? $it : []); $text = rvText(is_array($it) ? $it : []);
        if (isset($sha[$id])) fail('The same review is in the batch twice.');
        if (!isset($W[$id])) fail('One of them isn’t waiting for a reply any more. Reload the page.', 410);
        if ($W[$id] !== 5) fail('Only 5-star reviews go in the batch; reply to the others one at a time.');
        if (preg_match('/\[[^\]]{1,60}\]/u', $text)) fail('Fill in or remove the [bracketed] part first (number ' . (count($sha) + 1) . ' in the list).');
        $sha[$id] = hash('sha256', $text);
    }
    $n = bin2hex(random_bytes(16)); $f = rvBatchFile($n);
    $js = json_encode(['by' => $ME, 'at' => time(), 'items' => $sha, 'used' => [], 'last' => 0]);
    if (file_put_contents($f, $js, LOCK_EX) !== strlen($js)) fail('Couldn’t get them ready to post. Try again.', 500);
    @chmod($f, 0600);
    return ['ok' => true, 'ticket' => $n, 'n' => count($sha), 'secs' => RV_BATCH_SECS];
}
/** one reply of the batch: checked against the batch ticket (his, in date, this review, these exact words, not used), paced, then posted */
function rvBatchPost(array $body, string $ME): array {
    $f = rvBatchFile((string) ($body['ticket'] ?? '')); $id = rvId($body); $text = rvText($body);
    $no = function (string $why = 'ticket') { http_response_code(403); return ['ok' => false, 'why' => $why, 'stop' => true, 'error' => 'This batch isn’t open any more (used, stopped or over 10 minutes old). Nothing more was posted; tap Post again for the rest.']; };
    if ($f === '' || !is_file($f)) return $no();
    $h = @fopen($f, 'r+'); if (!$h) return $no();
    flock($h, LOCK_EX);
    try {
        $t = json_decode((string) stream_get_contents($h), true);
        if (!is_array($t) || (string) ($t['by'] ?? '') !== $ME || (int) ($t['at'] ?? 0) < time() - RV_BATCH_SECS) { @unlink($f); return $no(); }
        $want = (string) (($t['items'] ?? [])[$id] ?? '');
        if ($want === '' || in_array($id, (array) ($t['used'] ?? []), true)) { http_response_code(403); return ['ok' => false, 'why' => 'ticket', 'error' => 'That reply isn’t in this batch, or was already sent once.']; }
        if (!hash_equals($want, hash('sha256', $text))) { http_response_code(403); return ['ok' => false, 'why' => 'ticket', 'error' => 'The words changed after you tapped Post, so this one wasn’t posted. Tap Post again to send the new words.']; }
        if (rvDay()['left'] <= 0) { @unlink($f); http_response_code(429); return ['ok' => false, 'why' => 'cap', 'stop' => true, 'error' => rvCapMsg(), 'day' => rvDay()]; }   /* 10 Dec .9: the cap stops it cleanly */
        $wait = (float) ($t['last'] ?? 0) + RV_BATCH_GAP - microtime(true); if ($wait > 0) usleep((int) round(min(RV_BATCH_GAP, $wait) * 1000000));
        $t['used'][] = $id; $t['last'] = microtime(true);
        $js = json_encode($t);
        if (count($t['used']) >= count($t['items'])) { @unlink($f); }
        else { ftruncate($h, 0); rewind($h); fwrite($h, $js); fflush($h); }
    } finally { flock($h, LOCK_UN); fclose($h); }
    $r = rvPostOne($id, $text, $ME, ['--stars=5']);
    if (!empty($r['ok'])) return $r + ['day' => rvDay()];
    $why = (string) ($r['why'] ?? '');
    if (in_array($why, ['replied', 'gone', 'stars'], true)) return ['ok' => false, 'why' => $why, 'skip' => true, 'error' => (string) ($r['error'] ?? 'Skipped.')];   /* nothing posted for this one; the batch goes on */
    @unlink($f);   /* Google refused (or anything else): stop, the rest stay waiting */
    return rvAnswer($r) + ['stop' => true];
}
