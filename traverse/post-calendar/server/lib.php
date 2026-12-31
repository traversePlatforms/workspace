<?php
declare(strict_types=1);
/* Post calendar: the shared code (2026-10-31, Matthew: "build the calendar and server runner, also set that up for surge as well"; later the
 * same day: any number of clients, a change-request box, photo sets for Saturdays, an import, and the old social-queue runner folded in).
 *
 * One private page (public_html/<path>/, the sign-in page and api/cal.php) and one runner (runner.php beside this file, started every five
 * minutes by sixfold-tools/meta-leads.php). Both read and write the same state through this file.
 *
 * THE RULE: nothing is published unless an approver tapped Approve on that one post (Matthew for every client; since 2026-11-16 a client's
 * own approver for that client only, see "accounts" below). Approve records who and when, and a fingerprint of what
 * was approved (client, time, targets, captions, pictures). Any later change drops the post back to draft, and the runner checks the
 * fingerprint again before it sends anything. Nothing approves itself, there is no bulk approve, and an "editor" sign-in (the account the
 * laptop uses to load drafts and answer change requests) can never approve.
 *
 * Clients are kept apart: every post belongs to one client for life, every client posts only to the Facebook Page (and Instagram account)
 * assigned to it, a Page can be assigned to only one active client, and the page never shows two clients' posts together.
 *
 * Layout on the server (all beside public_html, never inside it, except the pictures):
 *   post-calendar-tools/  lib.php, runner.php, public-path.txt (the hidden folder's name)
 *   post-calendar-data/   state.json (clients and posts), events.log (append-only history), accounts.json (hashed codes), sessions.json,
 *                         tries.json, pages.json (the last read of which Pages the token sees, no tokens), runner.log, *.lock
 *   post-calendar-data/private/  meta-token.json (Pipeline system token, chmod 600) and client-<id>.json (a client's own Page token);
 *                         when meta-token.json is absent the token is read from sixfold-private/meta-social.json (the same Pipeline token
 *                         the old social-queue runner used). Never printed, never sent to the page.
 *   public_html/<path>/media/  the pictures under random names, so Facebook and Instagram can fetch them at a stable public address.
 *
 * Test hooks (never set on the server): PC_SITE, PC_DATA, PC_PUBLIC, PC_ORIGIN, PC_GRAPH (a stand-in for graph.facebook.com), PC_NOW (the
 * runner's clock), PC_POLL_SLEEP (seconds between Instagram status checks), TRAV_MAIL_MOCK (failure emails to a file, as travMail),
 * PC_COMPANY (with PC_PUBLIC only: the one client that test calendar keeps to; unset = every client, the old single calendar).
 *
 * ONE CALENDAR PER COMPANY (2026-12-09, Matthew: "one post app for each company ... Rather than having the ability to switch between them
 * inside the app itself"): instances.php lists the four (sixfold, surge, peak, traverse), each with its own page folder and data folder.
 * Which one a request is: the page folder it came in through (api/cal.php sets PC_PUBLIC_DIR), or PC_INSTANCE on the command line (the
 * runner, jv.php), else sixfold. PC_COMPANY is that company: every view, change, handoff and runner pass keeps to that one client, whoever
 * is signed in (Matthew included); an unknown page folder answers 404. */
if (!defined('PC')) { http_response_code(404); exit; }
date_default_timezone_set('America/Denver');
const PC_TZ = 'America/Denver';
define('PC_SITE', rtrim((string) (getenv('PC_SITE') ?: dirname(__DIR__)), '/\\'));
define('PC_INSTANCES', (array) require __DIR__ . '/instances.php');
if ((string) getenv('PC_PUBLIC') !== '') {   /* a test calendar */
    define('PC_PUBLIC', trim((string) getenv('PC_PUBLIC')));
    define('PC_COMPANY', trim((string) getenv('PC_COMPANY')));
    define('PC_DATA', (string) (getenv('PC_DATA') ?: PC_SITE . '/post-calendar-data'));
} else {
    $pcInst = null;
    if (defined('PC_PUBLIC_DIR')) { foreach (PC_INSTANCES as $k => $v) if ($v['public'] === PC_PUBLIC_DIR) $pcInst = $k; }
    elseif (PHP_SAPI === 'cli') $pcInst = (string) (getenv('PC_INSTANCE') ?: 'sixfold');
    if ($pcInst === null || !isset(PC_INSTANCES[$pcInst])) { if (PHP_SAPI === 'cli') { fwrite(STDERR, "no such post calendar: " . (string) $pcInst . "\n"); exit(2); } http_response_code(404); exit; }
    define('PC_COMPANY', $pcInst);
    define('PC_PUBLIC', PC_INSTANCES[$pcInst]['public']);
    define('PC_DATA', (string) (getenv('PC_DATA') ?: PC_SITE . '/' . PC_INSTANCES[$pcInst]['data']));
    unset($pcInst);
}
/** the J.A.R.V.I.S. chat: one log for every company's calendar (the watchers read this one folder), each conversation tagged with its app */
define('PC_JARVIS', (string) (getenv('PC_JARVIS') ?: ((string) getenv('PC_PUBLIC') !== '' ? PC_DATA : PC_SITE . '/post-calendar-data') . '/jarvis'));
/** this calendar keeps to its own company: true for that client only ('' = a test calendar with every client) */
function pcMine(string $client): bool { return PC_COMPANY === '' || $client === PC_COMPANY; }
define('PC_MEDIA_DIR', PC_SITE . '/public_html/' . PC_PUBLIC . '/media');
define('PC_ORIGIN', rtrim((string) (getenv('PC_ORIGIN') ?: 'https://traverseplatforms.com'), '/'));
define('PC_GRAPH', (string) (getenv('PC_GRAPH') ?: 'https://graph.facebook.com/v21.0/'));
const PC_NOTE_TO = 'm.sharpe@traverseplatforms.com';
const PC_STATUSES = ['draft' => 'Draft', 'changes' => 'Changes requested', 'approved' => 'Approved', 'publishing' => 'Publishing', 'published' => 'Published', 'failed' => 'Failed', 'removed' => 'Removed'];
const PC_LATE = 6 * 3600;           /* an approved post more than 6 hours past its time is not sent (marked failed: missed) */
const PC_STUCK = 30 * 60;           /* a post left "publishing" this long by a runner that stopped is marked failed, never resent */
const PC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PC_IG_MAX = 2200;             /* Instagram's caption limit */

function pcNow(): int { $n = getenv('PC_NOW'); return $n !== false && $n !== '' ? (int) $n : time(); }
function pcDir(string $sub = ''): string { $d = PC_DATA . ($sub !== '' ? '/' . $sub : ''); if (!is_dir($d)) { @mkdir($d, 0700, true); } return $d; }
function pcJread(string $f, $def) { $s = @file_get_contents(pcDir() . '/' . $f); if ($s === false) return $def; $j = json_decode($s, true); return $j === null ? $def : $j; }
function pcJwrite(string $f, $v, int $mode = 0640): bool {
    $p = pcDir() . '/' . $f; $t = $p . '.tmp' . bin2hex(random_bytes(3));
    /* 29 Nov: words that are not UTF-8 (a reply cut mid-letter) made json_encode fail and an EMPTY file took the real one's place: such
       bytes are swapped for the replacement mark, and a failed encode or a short write leaves the file as it was */
    $j = json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($j === false || $j === '') return false;
    if (file_put_contents($t, $j) !== strlen($j)) { @unlink($t); return false; }
    @chmod($t, $mode); return rename($t, $p);
}
/** read, change and write one small file (the sign-in tries, the sessions) under its own lock: $fn(&$v) returns anything; written only when it changed */
function pcJedit(string $f, callable $fn, int $mode = 0640) {
    $lk = fopen(pcDir() . '/' . $f . '.lock', 'c'); flock($lk, LOCK_EX);
    try { $v = pcJread($f, []); $was = $v; $r = $fn($v); if ($v !== $was) pcJwrite($f, $v, $mode); return $r; }
    finally { flock($lk, LOCK_UN); fclose($lk); }
}
function pcEvent(array $row): void { $row += ['at' => pcNow()]; @file_put_contents(pcDir() . '/events.log', json_encode($row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); }
function pcClean($v, int $max): string { $t = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string) $v) ?? ''); return mb_substr($t, 0, $max); }
function pcText($v, int $max): string { $t = str_replace(["\r\n", "\r"], "\n", (string) $v); $t = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', $t) ?? ''; return mb_substr(trim($t), 0, $max); }
function pcId(string $prefix): string { return $prefix . bin2hex(random_bytes(5)); }

/* ---- the state: one file, every change under one lock (the page and the runner both write it) ---- */
function pcSeedClients(): array {
    /* the first two clients (Matthew 2026-10-27/31). Page and Instagram ids from the Pipeline token's own list, read 31 Oct: Sixfold 365 with
       @365aeration; Surge Inc with no Instagram linked yet (@surge.ftw waits on a 2FA code), assigned in Clients once it is. */
    return [
        'sixfold' => ['id' => 'sixfold', 'name' => 'Sixfold 365', 'color' => '#2F5D2C', 'page_id' => '1418675127985724', 'page_name' => 'Sixfold 365', 'ig_id' => '17841460337871226', 'ig_user' => '365aeration',
                      'conn' => 'pipeline', 'slots' => [['d' => 2, 't' => '15:00', 'type' => 'single'], ['d' => 4, 't' => '15:00', 'type' => 'single'], ['d' => 6, 't' => '14:00', 'type' => 'photoset']],
                      'rules' => "No house numbers, street signs, plates or faces on a picture. Nothing seasonal on the picture (season and deadlines go in the caption). Photos come from Brad's job photos with the customer's permission; designed posts get first pick (PHOTO-LEDGER.md). Phone (720) 830-4553.",
                      'archived' => false, 'created' => ['by' => 'setup', 'at' => 1793491200]],
        'surge' => ['id' => 'surge', 'name' => 'Surge', 'color' => '#111111', 'page_id' => '1323606360836132', 'page_name' => 'Surge Inc', 'ig_id' => '', 'ig_user' => '',
                    'conn' => 'pipeline', 'slots' => [['d' => 2, 't' => '15:00', 'type' => 'single'], ['d' => 4, 't' => '15:00', 'type' => 'single']],
                    'rules' => "Company register: surge/brand-voice-company.md and surge/brand/notes/RESTRICTED.md govern every word. No client named or shown (no logos, no client-branded gear), no Surge number without scope, date and source, never a unique or proprietary method. Close on a question.",
                    'archived' => false, 'created' => ['by' => 'setup', 'at' => 1793491200]],
    ];
}
function pcState(): array {
    $s = pcJread('state.json', null);
    /* 29 Nov: a state file that is there but cannot be read is never taken for a first run (that started the calendar again, empty) */
    if (!is_array($s) && is_file(pcDir() . '/state.json')) throw new RuntimeException('state.json is there but cannot be read: put it back from a backup');
    if (!is_array($s)) $s = ['clients' => array_filter(pcSeedClients(), fn($c) => pcMine((string) $c['id'])), 'posts' => []];   /* a new company calendar starts with its own seed client only (2026-12-09) */
    $s += ['clients' => [], 'posts' => []];
    return $s;
}
/** change the state under the lock: $fn(&$S) returns anything; the state is written back when it returns without throwing */
function pcMutate(callable $fn) {
    $lk = fopen(pcDir() . '/state.lock', 'c'); flock($lk, LOCK_EX);
    try { $S = pcState(); $r = $fn($S); if (!pcJwrite('state.json', $S)) throw new RuntimeException('could not save'); return $r; }
    finally { flock($lk, LOCK_UN); fclose($lk); }
}
function pcLog(array &$p, string $by, string $what): void { $p['log'][] = ['at' => pcNow(), 'by' => $by, 'what' => $what]; if (count($p['log']) > 60) $p['log'] = array_slice($p['log'], -60); pcEvent(['t' => 'post', 'id' => $p['id'], 'client' => $p['client'], 'by' => $by, 'what' => $what]); }

/** what Approve vouches for: who it is for, when, where, the words and the pictures. Any difference afterwards means "not approved". */
function pcFingerprint(array $p): string {
    $t = (array) ($p['targets'] ?? []); sort($t);
    $imgs = array_map(fn($i) => [(string) ($i['file'] ?? ''), (string) ($i['url'] ?? ''), (string) ($i['caption'] ?? '')], (array) ($p['images'] ?? []));
    $a = [(string) $p['client'], (int) ($p['at'] ?? 0), (string) ($p['type'] ?? 'single'), $t, (string) ($p['fb'] ?? ''), (string) ($p['ig'] ?? ''), (string) ($p['album'] ?? ''), $imgs];
    /* LinkedIn (2026-11-18): its words and first comment count too, added only when there are any, so every post made before keeps its fingerprint */
    if (in_array('li', $t, true) || (string) ($p['li'] ?? '') !== '' || (string) ($p['li_comment'] ?? '') !== '') $a[] = ['li', (string) ($p['li'] ?? ''), (string) ($p['li_comment'] ?? '')];
    /* a newsletter (2026-12-12): its subject, preheader, body and list too, added only for newsletters, so every other post keeps its fingerprint */
    if (($p['type'] ?? '') === 'newsletter') { $nl = (array) ($p['nl'] ?? []); $a[] = ['nl', (string) ($nl['subject'] ?? ''), (string) ($nl['pre'] ?? ''), (string) ($nl['body'] ?? ''), (string) ($nl['list'] ?? '')] + (($nl['mode'] ?? '') === 'html' ? [5 => 'html'] : []) + (!empty($p['sendNow']) ? [6 => 'send when approved'] : []); }   /* + Paste HTML (16 Dec 2026): the mode, only when HTML, so older newsletters keep theirs */
    /* a sponsor post (31 Dec 2026): its sponsor label too, added only when there is one, so every other post keeps its fingerprint */
    if ((string) ($p['sponsor'] ?? '') !== '') $a[] = ['sponsor', (string) $p['sponsor']];
    return hash('sha256', json_encode($a, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
}
function pcNewPost(string $client, array $f, string $by): array {
    $p = ['id' => pcId('p'), 'client' => $client, 'type' => 'single', 'status' => 'draft', 'at' => null, 'targets' => ['fb', 'ig'], 'fb' => '', 'ig' => '', 'album' => '', 'li' => '', 'li_comment' => '',
          'images' => [], 'note' => '', 'src' => '', 'approval' => null, 'requests' => [], 'done' => [], 'errors' => [], 'error' => '', 'emailed' => false,
          'claimed' => 0, 'log' => [], 'created' => ['by' => $by, 'at' => pcNow()]];
    return array_merge($p, $f);
}
function pcOpenRequest(array $p): ?array { foreach (array_reverse((array) ($p['requests'] ?? [])) as $r) if (empty($r['answered'])) return $r; return null; }

/* ---- time: everything is Mountain time on the wall clock; the page sends "2026-11-03" + "15:00", this turns it into a moment ---- */
function pcAt(string $date, string $time): ?int {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) return null;
    $d = DateTime::createFromFormat('!Y-m-d H:i', $date . ' ' . $time, new DateTimeZone(PC_TZ));   /* "!": nothing taken from the current time */
    return $d && $d->format('Y-m-d H:i') === $date . ' ' . $time ? $d->getTimestamp() : null;   /* refuses 2026-02-31 and the like */
}
function pcWall(int $ts, string $fmt = 'D j M Y, g:i a T'): string { return (new DateTime('@' . $ts))->setTimezone(new DateTimeZone(PC_TZ))->format($fmt); }
/** the client's next default slots after $from (its days and times, Mountain wall clock, so 3 pm stays 3 pm across the 1 Nov clock change) */
function pcSlots(array $client, int $from, int $n = 8, string $type = ''): array {
    $out = []; $day = (new DateTime('@' . $from))->setTimezone(new DateTimeZone(PC_TZ)); $day->setTime(0, 0);
    for ($i = 0; $i < 120 && count($out) < $n; $i++) {
        $dow = (int) $day->format('w');
        foreach ((array) ($client['slots'] ?? []) as $s) {
            if ((int) $s['d'] !== $dow || ($type !== '' && ($s['type'] ?? 'single') !== $type)) continue;
            $ts = pcAt($day->format('Y-m-d'), (string) $s['t']);
            if ($ts !== null && $ts > $from) $out[] = ['at' => $ts, 'date' => $day->format('Y-m-d'), 'time' => (string) $s['t'], 'type' => $s['type'] ?? 'single'];
        }
        $day->modify('+1 day');
    }
    usort($out, fn($a, $b) => $a['at'] <=> $b['at']);
    return array_slice($out, 0, $n);
}
/** the first default slot after $from that none of this client's posts already holds */
function pcFreeSlot(array $S, string $client, int $from, string $type = 'single'): ?array {
    $taken = []; foreach ($S['posts'] as $p) if ($p['client'] === $client && $p['status'] !== 'removed' && $p['at']) $taken[(int) $p['at']] = 1;
    foreach (pcSlots($S['clients'][$client], $from, 40, $type) as $s) if (!isset($taken[$s['at']])) return $s;
    return null;
}

/* ---- the date is taken (2026-12-11, Matthew: "when cammie talks to jarvis and she asks for a post to be made on x date and there's already a
   post there, ask her if she wants to replace the current post on that date, rather than having a double post for that date"). The calendar
   holds any number of posts a day, so "taken" means: a post of the same client (not removed) on the same Colorado date that goes to at least one
   of the same places (a post with no places yet counts for every place). What J.A.R.V.I.S. lists and asks about before adding or moving a post
   there; replacing one marks it Removed with a note of what replaced it (pcReplaceOut), so it can always be brought back. ---- */
function pcSameDay(array $S, string $client, int $at, array $targets, string $except = ''): array {
    $day = pcWall($at, 'Y-m-d'); $o = [];
    foreach ($S['posts'] as $p) {
        if ($p['client'] !== $client || $p['status'] === 'removed' || empty($p['at']) || $p['id'] === $except || pcWall((int) $p['at'], 'Y-m-d') !== $day) continue;
        $t = (array) ($p['targets'] ?? []);
        if ($t && $targets && !array_intersect($t, $targets)) continue;
        $o[] = $p;
    }
    usort($o, fn($a, $b) => (int) $a['at'] <=> (int) $b['at']);
    return $o;
}
/** one taken-date post as J.A.R.V.I.S. describes it: time, places, first words, status */
function pcSameDayBrief(array $p): array {
    $w = trim(preg_replace('/\s+/u', ' ', (string) ($p['fb'] !== '' ? $p['fb'] : ($p['ig'] !== '' ? $p['ig'] : ($p['li'] ?? '')))) ?? '');
    $first = mb_strlen($w) > 60 ? rtrim(mb_substr($w, 0, 60)) . '...' : $w;
    $st = $p['status'] === 'draft' && pcOpenRequest($p) ? 'changes' : (string) $p['status'];
    return ['id' => $p['id'], 'time' => pcWall((int) $p['at'], 'g:i a'), 'places' => implode(' + ', array_map('pcPlace', (array) $p['targets'])) ?: 'no places yet',
        'firstWords' => $first !== '' ? $first : '(no words yet)', 'status' => $st, 'approved' => $p['status'] === 'approved', 'approvedBy' => $p['approval']['by'] ?? null,
        'canReplace' => !in_array($p['status'], ['publishing', 'published'], true) && empty($p['pinned'])] + (!empty($p['pinned']) ? ['pinned' => true] : []);
}
/** the "date taken" answer: the posts already there and the one question to ask, in plain words */
function pcDateTaken(array $S, string $client, int $at, array $taken): array {
    $L = array_map('pcSameDayBrief', $taken); $day = pcWall($at, 'D j M');
    $desc = implode('; ', array_map(fn($b) => $b['time'] . ', "' . $b['firstWords'] . '"' . ($b['approved'] ? ', already APPROVED' . ($b['approvedBy'] ? ' by ' . $b['approvedBy'] : '') : ''), $L));
    $one = count($L) === 1;
    $ask = 'There\'s already ' . ($one ? 'a post' : count($L) . ' posts') . ' on ' . $day . ' (' . $desc . '). ' . ($one ? 'Replace it' : 'Replace one of them') . ' with the new one, or keep both?';
    if (array_filter($L, fn($b) => !$b['canReplace'])) $ask .= ' (' . implode('; ', array_map(fn($b) => '"' . $b['firstWords'] . '" ' . (!empty($b['pinned']) ? 'is pinned to its date' : 'has gone out'), array_filter($L, fn($b) => !$b['canReplace']))) . ', so it can\'t be replaced: keep both, or pick another date.)';
    return ['dateTaken' => true, 'date' => pcWall($at, 'Y-m-d'), 'day' => $day, 'existing' => $L, 'ask' => $ask,
        'next' => 'Ask that question, in those plain words, and wait for the answer. Then run the same command again with replace:<id of the post to replace> or keep-both. Never choose for them.'];
}
/** take a post off the calendar because another replaced it (never deleted: status Removed, with what it was and what replaced it) */
function pcReplaceOut(array &$p, string $newId, string $by): void {
    $p['replaced'] = ['by' => $by, 'at' => pcNow(), 'with' => $newId, 'was' => (string) $p['status'], 'approvedBy' => $p['approval']['by'] ?? null];
    $was = $p['status']; $p['status'] = 'removed'; $p['approval'] = null; $p['claimed'] = 0;
    pcLog($p, $by, 'Removed: replaced by another post on its date' . ($was === 'approved' ? ' (it was approved)' : '') . '. Kept, so it can be brought back');
}
/** bring a replaced post back, as a draft on its own date (its approval is not restored: an approver taps Approve again) */
function pcReplaceBack(array &$p, string $by): ?string {
    if ($p['status'] !== 'removed' || !is_array($p['replaced'] ?? null)) return 'that post was not replaced, so there is nothing to bring back';
    $p['status'] = 'draft'; $p['approval'] = null; $p['restored'] = ['by' => $by, 'at' => pcNow()] + $p['replaced']; unset($p['replaced']);
    pcLog($p, $by, 'Brought back after it was replaced (a draft again; approve it again if it should go out)');
    return null;
}

/* ---- Remove, Keep on its date, Skip this day (2026-12-12, Matthew: "give me the option also to remove posts from the post calendars in case
   we dont want something to post or want to skip a day, also an optoin maybe like skip this day, and everything will go down a date. with the
   exceptions of holidays, or post we said we want schedule like for peak for exmaple tournaments events etc."). Nothing is ever deleted: a
   removed post is status Removed with who/when and can be brought back as a draft; a skip is kept (S['skips']) with every move, so it can be
   undone until something of that client has gone out. A moved post's date is part of its fingerprint, so an approved post that moves is a
   draft again and needs its approver's tap. ---- */
/** the first words of a post, as a confirm question or a preview names it */
function pcFirstWords(array $p, int $n = 60): string {
    if (pcIsNl($p)) $w = (string) ($p['nl']['subject'] ?? '');
    else { $fb = (string) ($p['fb'] ?? ''); $ig = (string) ($p['ig'] ?? ''); $w = $fb !== '' ? $fb : ($ig !== '' ? $ig : (string) ($p['li'] ?? '')); }
    $w = trim(preg_replace('/\s+/u', ' ', $w) ?? '');
    return $w === '' ? '(no words yet)' : (mb_strlen($w) > $n ? rtrim(mb_substr($w, 0, $n)) . '...' : $w);
}
/** the US federal holiday on a Colorado date (Y-m-d), or null: the dates themselves (not the Friday/Monday days off) */
function pcHoliday(string $ymd): ?string {
    static $memo = [];
    $y = (int) substr($ymd, 0, 4); if ($y < 2000 || $y > 2100) return null;
    if (!isset($memo[$y])) {
        $nth = function (int $m, int $dow, int $n) use ($y): string {   /* the nth weekday of a month; n = -1: the last */
            if ($n > 0) { $d = new DateTime(sprintf('%04d-%02d-01', $y, $m)); while ((int) $d->format('w') !== $dow) $d->modify('+1 day'); $d->modify('+' . (7 * ($n - 1)) . ' days'); }
            else { $d = new DateTime(sprintf('%04d-%02d-01', $y, $m)); $d->modify('last day of this month'); while ((int) $d->format('w') !== $dow) $d->modify('-1 day'); }
            return $d->format('Y-m-d');
        };
        $memo[$y] = [sprintf('%04d-01-01', $y) => "New Year's Day", $nth(1, 1, 3) => 'Martin Luther King Jr. Day', $nth(2, 1, 3) => "Washington's Birthday (Presidents' Day)",
            $nth(5, 1, -1) => 'Memorial Day', sprintf('%04d-06-19', $y) => 'Juneteenth', sprintf('%04d-07-04', $y) => 'Independence Day', $nth(9, 1, 1) => 'Labor Day',
            $nth(10, 1, 2) => 'Columbus Day', sprintf('%04d-11-11', $y) => 'Veterans Day', $nth(11, 4, 4) => 'Thanksgiving', sprintf('%04d-12-25', $y) => 'Christmas Day'];
    }
    return $memo[$y][$ymd] ?? null;
}
/** take a post off the calendar by hand (never deleted: status Removed, with who, when and what it was) */
function pcRemoveOut(array &$p, string $by): void {
    $was = (string) $p['status']; $ab = $p['approval']['by'] ?? null;
    $p['removed'] = ['by' => $by, 'at' => pcNow(), 'was' => $was, 'approvedBy' => $ab];
    $p['status'] = 'removed'; $p['approval'] = null; $p['claimed'] = 0;
    pcLog($p, $by, 'Removed' . ($was === 'approved' ? ' (it was approved' . ($ab ? ' by ' . $ab : '') . '; the approval is gone)' : '') . '. Kept, so it can be brought back');
}
/** bring back a removed post (by hand or replaced): a draft on its own date, needing an approver's tap again */
function pcBringBack(array &$p, string $by): ?string {
    if ($p['status'] !== 'removed') return 'That post is not removed.';
    if (is_array($p['replaced'] ?? null)) return pcReplaceBack($p, $by);
    $p['status'] = 'draft'; $p['approval'] = null; $p['restored'] = ['by' => $by, 'at' => pcNow()] + (is_array($p['removed'] ?? null) ? $p['removed'] : []); unset($p['removed']);
    pcLog($p, $by, 'Brought back (a draft again; approve it again if it should go out)');
    return null;
}
/** why a post stays where it is when a day is skipped, or null when it moves with the run */
function pcSkipStays(array $p): ?string {
    if (in_array($p['status'], ['publishing', 'published'], true)) return 'has gone out';
    if ($p['status'] === 'failed') return 'did not go out (back to draft first)';
    if (pcIsNl($p)) return 'a newsletter keeps its date';
    if (!empty($p['pinned'])) return 'kept on its date' . (is_array($p['pinned']) && ($p['pinned']['why'] ?? '') !== '' ? ': ' . $p['pinned']['why'] : '');
    if (($h = pcHoliday(pcWall((int) $p['at'], 'Y-m-d'))) !== null) return 'on ' . $h;
    return null;
}
/** what "Skip this day" would do for a client from $day (Y-m-d, Colorado): every unsent post on that day and after it moves, in order, to the
    client's next posting slot (its posting days and times, of its own type when the client has slots of that type; none at all: the next day at
    the same time); never onto the skipped day, a US federal holiday, or a day where a post that stays goes to one of the same places. Posts
    that stay: Keep on its date, holiday-dated, newsletters, gone out or failed. Undated posts are not touched. */
function pcSkipPlan(array $S, string $cid, string $day): array {
    $c = $S['clients'][$cid] ?? null;
    if (!$c || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) || pcAt($day, '12:00') === null) return ['error' => 'That day does not look right.'];
    $move = []; $stay = [];
    foreach ($S['posts'] as $p) {
        if ($p['client'] !== $cid || $p['status'] === 'removed' || empty($p['at']) || pcWall((int) $p['at'], 'Y-m-d') < $day) continue;
        if (($why = pcSkipStays($p)) !== null) $stay[] = [$p, $why]; else $move[] = $p;
    }
    usort($move, fn($a, $b) => [(int) $a['at'], $a['id']] <=> [(int) $b['at'], $b['id']]);
    usort($stay, fn($a, $b) => (int) $a[0]['at'] <=> (int) $b[0]['at']);
    $slots = (array) ($c['slots'] ?? []); $types = array_unique(array_map(fn($s) => $s['type'] ?? 'single', $slots));
    $ok = function (int $at, array $targets) use ($day, $stay): bool {
        $d = pcWall($at, 'Y-m-d');
        if ($d === $day || pcHoliday($d) !== null) return false;
        foreach ($stay as [$q]) { if (pcWall((int) $q['at'], 'Y-m-d') !== $d) continue; $t = (array) ($q['targets'] ?? []); if (!$t || !$targets || array_intersect($t, $targets)) return false; }
        return true;
    };
    $moves = []; $prev = 0; $tz = new DateTimeZone(PC_TZ);
    foreach ($move as $p) {
        $from = (int) $p['at']; $bound = max($from, $prev); $to = null; $tg = (array) ($p['targets'] ?? []);
        if ($slots) {
            $type = in_array($p['type'], $types, true) ? (string) $p['type'] : '';
            foreach (pcSlots($c, $bound, 200, $type) as $s) if ($ok((int) $s['at'], $tg)) { $to = (int) $s['at']; break; }
        } else {
            $d = (new DateTime('@' . $from))->setTimezone($tz); $hm = $d->format('H:i');
            for ($i = 0; $i < 400 && $to === null; $i++) { $d->modify('+1 day'); $at = pcAt($d->format('Y-m-d'), $hm); if ($at !== null && $at > $bound && $ok($at, $tg)) $to = $at; }
        }
        if ($to === null) return ['error' => 'No free posting day was found for "' . pcFirstWords($p, 40) . '" in the next months. Check the posting days.'];
        $moves[] = ['id' => $p['id'], 'from' => $from, 'to' => $to, 'fromLabel' => pcWall($from, 'D j M, g:i a'), 'toLabel' => pcWall($to, 'D j M, g:i a'),
            'words' => pcFirstWords($p), 'type' => (string) $p['type'], 'status' => $p['status'] === 'draft' && pcOpenRequest($p) ? 'changes' : (string) $p['status'], 'approved' => $p['status'] === 'approved'];
        $prev = $to;
    }
    $stays = array_map(fn($x) => ['id' => $x[0]['id'], 'at' => (int) $x[0]['at'], 'label' => pcWall((int) $x[0]['at'], 'D j M, g:i a'), 'words' => pcFirstWords($x[0]), 'why' => $x[1]], $stay);
    $kept = count(array_filter($stay, fn($x) => !in_array($x[0]['status'], ['publishing', 'published', 'failed'], true)));
    $appr = count(array_filter($moves, fn($m) => $m['approved']));
    $hash = hash('sha256', json_encode([$cid, $day, array_map(fn($m) => [$m['id'], $m['from'], $m['to'], $m['status']], $moves)]));
    $hol = pcHoliday($day);
    return ['client' => $cid, 'day' => $day, 'dayLabel' => pcWall((int) pcAt($day, '12:00'), 'D j M Y'), 'moves' => $moves, 'stays' => $stays, 'moving' => count($moves), 'staying' => $kept,
        'reapprove' => $appr, 'hash' => $hash, 'noSlots' => !$slots,
        'summary' => count($moves) . ' post' . (count($moves) === 1 ? '' : 's') . ' move, ' . $kept . ' stay (kept on their date)' . ($appr ? '. ' . $appr . ' approved post' . ($appr === 1 ? '' : 's') . ' will need approval again' : '') . '.'] + ($hol ? ['holiday' => $hol] : []);
}
/** carry out a skip whose plan the person looked at ($hash); returns the skip record. Under pcMutate. */
function pcSkipDo(array &$S, string $cid, string $day, string $hash, string $by): array {
    $plan = pcSkipPlan($S, $cid, $day); if (isset($plan['error'])) return $plan;
    if ($plan['hash'] !== $hash) return ['error' => 'The calendar changed since the preview. Look at it again.', 'code' => 409, 'plan' => $plan];
    if (!$plan['moves']) return ['error' => 'Nothing moves: there are no posts on or after that day to slide down.', 'code' => 409];
    $sid = pcId('k'); $label = $plan['dayLabel'];
    foreach ($plan['moves'] as $m) {
        $p = &$S['posts'][$m['id']]; $was = (string) $p['status'];
        $p['at'] = $m['to'];
        if ($was === 'approved') { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, $by, 'Approval dropped: its date moved (Skip this day)'); }
        pcLog($p, $by, 'Moved from ' . $m['fromLabel'] . ' to ' . $m['toLabel'] . ': ' . $label . ' was skipped (' . $sid . ')');
        unset($p);
    }
    $rec = ['id' => $sid, 'client' => $cid, 'day' => $day, 'by' => $by, 'at' => pcNow(), 'moves' => array_map(fn($m) => ['id' => $m['id'], 'from' => $m['from'], 'to' => $m['to'], 'was' => $m['status']], $plan['moves']),
        'stays' => array_column($plan['stays'], 'id'), 'sent' => pcSentCount($S, $cid), 'undone' => null];
    $S['skips'] = array_slice(array_merge((array) ($S['skips'] ?? []), [$rec]), -100);
    pcEvent(['t' => 'client', 'id' => $cid, 'by' => $by, 'what' => 'skipped ' . $day . ': ' . count($plan['moves']) . ' post(s) moved down one slot (' . $sid . ')']);
    return $rec + ['summary' => $plan['summary'], 'reapprove' => $plan['reapprove']];
}
/** how many places this client's posts have gone to so far (each post's done entries): a skip remembers it, so "something went out since" is a count, not a clock */
function pcSentCount(array $S, string $cid): int { $n = 0; foreach ($S['posts'] as $p) if ($p['client'] === $cid) $n += count((array) ($p['done'] ?? [])); return $n; }
/** whether a skip can still be undone: not already, and nothing of that client has gone out (or is going) since it was made */
function pcSkipUndoable(array $S, array $k): ?string {
    if (!empty($k['undone'])) return 'already undone';
    foreach ($S['posts'] as $p) if ($p['client'] === $k['client'] && $p['status'] === 'publishing') return 'a post is going out now';
    if (pcSentCount($S, (string) $k['client']) !== (int) ($k['sent'] ?? -1)) return 'a post has gone out since';
    return null;
}
/** undo a skip: each post it moved goes back to its old date and time, unless it has been moved, removed or sent since (those stay as they are). Under pcMutate. */
function pcSkipUndo(array &$S, string $sid, string $by): array {
    $i = null; foreach ((array) ($S['skips'] ?? []) as $n => $k) if ($k['id'] === $sid) $i = $n;
    if ($i === null) return ['error' => 'No such skip.', 'code' => 404];
    $k = $S['skips'][$i];
    if (($why = pcSkipUndoable($S, $k)) !== null) return ['error' => 'This skip can\'t be undone: ' . $why . '. Move posts by hand instead.', 'code' => 409];
    $back = 0; $left = [];
    foreach ($k['moves'] as $m) {
        if (!isset($S['posts'][$m['id']])) { $left[] = $m['id']; continue; }
        $p = &$S['posts'][$m['id']];
        if (!in_array($p['status'], ['draft', 'changes', 'approved'], true) || (int) $p['at'] !== (int) $m['to']) { $left[] = $m['id']; unset($p); continue; }
        $p['at'] = (int) $m['from'];
        if ($p['status'] === 'approved') { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, $by, 'Approval dropped: its date moved (skip undone)'); }
        pcLog($p, $by, 'Back to ' . pcWall((int) $m['from'], 'D j M, g:i a') . ': the skip of ' . pcWall((int) pcAt($k['day'], '12:00'), 'D j M') . ' was undone (' . $sid . ')');
        unset($p); $back++;
    }
    $S['skips'][$i]['undone'] = ['by' => $by, 'at' => pcNow(), 'back' => $back, 'left' => $left];
    pcEvent(['t' => 'client', 'id' => $k['client'], 'by' => $by, 'what' => 'skip ' . $sid . ' undone: ' . $back . ' post(s) back' . ($left ? ', ' . count($left) . ' left as they are' : '')]);
    return ['ok' => true, 'back' => $back, 'left' => $left];
}
/** the skips of a client as the page lists them (newest first), with whether each can still be undone */
function pcSkipsView(array $S, string $cid): array {
    $o = [];
    foreach (array_reverse((array) ($S['skips'] ?? [])) as $k) {
        if ($k['client'] !== $cid) continue;
        $why = pcSkipUndoable($S, $k);
        $o[] = ['id' => $k['id'], 'day' => $k['day'], 'dayLabel' => pcWall((int) pcAt($k['day'], '12:00'), 'D j M Y'), 'by' => $k['by'], 'at' => $k['at'], 'moved' => count($k['moves']),
            'undone' => $k['undone'], 'canUndo' => $why === null, 'why' => $why];
        if (count($o) >= 10) break;
    }
    return $o;
}

/* ---- checks before Approve: every reason a post could not go out as shown ---- */
function pcProblems(array $S, array $p): array {
    if (($p['type'] ?? '') === 'newsletter') return pcNlProblems($S, $p);   /* 2026-12-12: newsletter.php */
    $c = $S['clients'][$p['client']] ?? null; $why = [];
    if (!$c || !empty($c['archived'])) $why[] = 'This client is archived.';
    if (!$p['at']) $why[] = 'Pick a date and time.';
    elseif ((int) $p['at'] < pcNow() + 60) $why[] = 'The time has passed. Pick a time in the future.';
    $t = (array) $p['targets']; if (!$t) $why[] = $c && pcLiAllowed((string) $c['id']) ? 'Pick where it goes.' : 'Pick Facebook, Instagram or both.';
    foreach (['fb', 'ig'] as $w) if (in_array($w, $t, true) && ($h = pcHeld($c, $w)) && empty($h['practice'])) $why[] = pcPlace($w) . ' is on hold for ' . $c['name'] . ' (' . $h['why'] . '). Untick it.';
    $n = count((array) $p['images']); $vid = pcHasVideo($p);
    $liOnly = $t === ['li'];   /* a LinkedIn-only post may be words alone (2026-11-18) */
    if ($p['type'] === 'photoset' && $vid) $why[] = 'A photo set takes pictures only. Make the video its own post.';
    if ($p['type'] === 'photoset') {
        if ($n < 2) $why[] = 'A photo set needs at least 2 pictures.';
        if ($n > 10 && in_array('ig', $t, true)) $why[] = 'An Instagram carousel takes at most 10 pictures.';
        /* no album name needed since 2026-11-16: Facebook gets a photo set as one post with several photos, not an album (see runner.php) */
    } elseif ($n !== 1 && !($liOnly && $n === 0)) $why[] = 'Add the picture.';
    if (in_array('fb', $t, true) && trim((string) $p['fb']) === '') $why[] = 'Write the Facebook caption.';
    if (in_array('ig', $t, true)) {
        if (trim((string) $p['ig']) === '') $why[] = 'Write the Instagram caption.';
        if (mb_strlen((string) $p['ig']) > PC_IG_MAX) $why[] = 'The Instagram caption is over 2,200 characters.';
        if (preg_match_all('/(^|\s)#\w/u', (string) $p['ig']) > 30) $why[] = 'Instagram allows at most 30 hashtags.';
        foreach ((array) $p['images'] as $i) if (!pcIsVideo($i) && !empty($i['w']) && !empty($i['h'])) { $r = $i['w'] / $i['h'];   /* a Reel can be tall (9:16); the 4:5 limit is for pictures */ if ($r < 0.795 || $r > 1.915) { $why[] = 'Instagram needs pictures between 4:5 (tall) and 1.91:1 (wide); one is ' . $i['w'] . ' x ' . $i['h'] . '.'; break; } }
        if ($c && ($c['ig_id'] ?? '') === '') $why[] = 'No Instagram account is assigned to ' . $c['name'] . ' yet (Clients).';
    }
    if ($c && in_array('fb', $t, true) && ($c['page_id'] ?? '') === '') $why[] = 'No Facebook Page is assigned to ' . $c['name'] . ' yet (Clients).';
    foreach (pcLiProblems($S, $p, $c) as $w) $why[] = $w;
    if (pcOpenRequest($p)) $why[] = 'A change request is still open.';
    /* 31 Dec 2026: a sponsor post's placeholders ([brackets]) must be filled in before it can be approved */
    if ((string) ($p['sponsor'] ?? '') !== '' && preg_match('/\[[^\]\n]{1,200}\]/u', (string) $p['fb'] . "\n" . (string) $p['ig'])) $why[] = 'Fill in the [brackets] in the captions first.';
    return $why;
}

/* ---- the Meta side ---- */
function pcScrub(string $s): string { foreach (pcTokensSeen() as $t) if ($t !== '') $s = str_replace($t, '[token]', $s); return preg_replace('/access_token=[^&\s"]+/', 'access_token=[token]', $s) ?? $s; }
function pcTokensSeen(?string $add = null): array { static $seen = []; if ($add !== null && $add !== '') $seen[$add] = $add; return array_values($seen); }
function pcPipelineToken(): string {
    foreach ([PC_DATA . '/private/meta-token.json', PC_SITE . '/sixfold-private/meta-social.json'] as $f) {
        $j = json_decode((string) @file_get_contents($f), true); $t = (string) ($j['system_token'] ?? '');
        if ($t !== '') { pcTokensSeen($t); return $t; }
    }
    return '';
}
function pcClientToken(string $id): string {
    $j = json_decode((string) @file_get_contents(PC_DATA . '/private/client-' . preg_replace('/[^a-z0-9-]/', '', $id) . '.json'), true);
    $t = (string) ($j['page_token'] ?? ''); pcTokensSeen($t); return $t;
}
function pcSaveClientToken(string $id, string $tok): bool {
    $d = pcDir('private'); @chmod($d, 0700); $f = $d . '/client-' . preg_replace('/[^a-z0-9-]/', '', $id) . '.json';
    $t = $f . '.tmp'; if (file_put_contents($t, json_encode(['page_token' => $tok, 'at' => pcNow()])) === false) return false; @chmod($t, 0600); return rename($t, $f);
}
/** one Graph API call; never throws, never returns or logs a token. ['error' => ['message' => ...]] on any failure */
function pcGraph(string $method, string $path, array $f = []): array {
    pcTokensSeen((string) ($f['access_token'] ?? ''));
    $ch = curl_init(); $url = PC_GRAPH . $path;
    if ($method === 'GET') $url .= (strpos($url, '?') === false ? '?' : '&') . http_build_query($f);
    else { curl_setopt($ch, CURLOPT_POST, true); curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($f)); }
    curl_setopt_array($ch, [CURLOPT_URL => $url, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 120, CURLOPT_CONNECTTIMEOUT => 20]);
    $r = curl_exec($ch); $e = curl_error($ch); curl_close($ch);
    if ($r === false) return ['error' => ['message' => 'no answer from Meta: ' . pcScrub($e)]];
    $j = json_decode((string) $r, true);
    if (!is_array($j)) return ['error' => ['message' => 'unreadable answer from Meta']];
    if (isset($j['error'])) $j['error']['message'] = pcScrub((string) ($j['error']['message'] ?? 'error'));
    return $j;
}
function pcErr(array $r): string { return isset($r['error']) ? (string) ($r['error']['message'] ?? 'error') : ''; }
/* Facebook Reels (2026-11-05, Matthew: "lets do videos are reels for facebook"): the video goes to Meta's upload host, not the Graph host.
   The middle of the three steps sends the video's bytes (since 2026-11-06; before that it handed over the public address, header
   file_url, and Meta's fetch failed twice). PC_RUPLOAD: test hook. */
define('PC_RUPLOAD', (string) (getenv('PC_RUPLOAD') ?: 'https://rupload.facebook.com/video-upload/v21.0/'));
function pcRupload(string $videoId, array $media, string $tok): array {
    pcTokensSeen($tok);
    /* 2026-11-06: twice (5 Nov 5 pm and 10 pm) Meta's upload host failed to FETCH the video from its address (no request reached our
       server; then "502 Server reset stream before response", FileUrlProcessingError), while Instagram fetched the same file fine. So the
       bytes are now sent from the server's own copy (headers offset 0 + file_size, body = the file, streamed, not held in memory). The
       address (file_url) is only a fallback for when the copy is missing. */
    $path = PC_MEDIA_DIR . '/' . basename((string) ($media['file'] ?? ''));
    $ch = curl_init(PC_RUPLOAD . rawurlencode($videoId)); $fh = null;
    $opts = [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 600, CURLOPT_CONNECTTIMEOUT => 20];
    if (($media['file'] ?? '') !== '' && is_file($path) && ($size = filesize($path)) > 0 && ($fh = fopen($path, 'rb'))) {
        $opts += [CURLOPT_UPLOAD => true, CURLOPT_CUSTOMREQUEST => 'POST', CURLOPT_INFILE => $fh, CURLOPT_INFILESIZE => $size,
            CURLOPT_HTTPHEADER => ['Authorization: OAuth ' . $tok, 'offset: 0', 'file_size: ' . $size, 'Content-Type: application/octet-stream', 'Expect:']];
    } else {
        $opts += [CURLOPT_POST => true, CURLOPT_POSTFIELDS => '', CURLOPT_HTTPHEADER => ['Authorization: OAuth ' . $tok, 'file_url: ' . (string) ($media['url'] ?? '')]];
    }
    curl_setopt_array($ch, $opts);
    $r = curl_exec($ch); $e = curl_error($ch); $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch); if ($fh) fclose($fh);
    if ($r === false) return ['error' => ['message' => 'no answer from Meta\'s upload host: ' . pcScrub($e)]];
    /* 2026-11-05: the first real Reel (p36f0744116) failed here with no reason kept. Keep Meta's own words: rupload reports errors as
       debug_info {type, message}, not Graph's error {message}; failing that, the HTTP status and the start of the reply (tokens scrubbed). */
    $said = 'HTTP ' . $code . ': ' . pcScrub(substr(trim(preg_replace('/\s+/', ' ', (string) $r) ?? ''), 0, 300));
    $j = json_decode((string) $r, true);
    if (!is_array($j)) return ['error' => ['message' => 'unreadable answer from Meta\'s upload host (' . $said . ')']];
    if (isset($j['error'])) $j['error']['message'] = pcScrub((string) ($j['error']['message'] ?? (is_string($j['error']) ? $j['error'] : 'error')));
    elseif (isset($j['debug_info']['message'])) $j['error'] = ['message' => 'Meta\'s upload host said: ' . pcScrub((string) $j['debug_info']['message'])
        . (isset($j['debug_info']['type']) ? ' (' . pcScrub((string) $j['debug_info']['type']) . ')' : '')];
    elseif (empty($j['success'])) $j['error'] = ['message' => 'Meta\'s upload host did not take the video (' . $said . ')'];
    return $j;
}
/** the Pages (and their Instagram accounts) the Pipeline token can post to, tokens included: for this file only, never sent anywhere */
function pcPipelinePages(): array {
    $tok = pcPipelineToken(); if ($tok === '') return ['error' => 'No Meta token on the server.'];
    $r = pcGraph('GET', 'me/accounts', ['fields' => 'name,id,access_token,instagram_business_account{id,username}', 'limit' => '100', 'access_token' => $tok]);
    if ($e = pcErr($r)) return ['error' => $e];
    $out = []; foreach ((array) ($r['data'] ?? []) as $pg) { pcTokensSeen((string) ($pg['access_token'] ?? '')); $out[(string) $pg['id']] = $pg; }
    return ['pages' => $out];
}
/** the same list without tokens, with which client holds each Page and Instagram account; kept in pages.json for the page */
function pcPagesView(array $S, ?array $live = null): array {
    $live = $live ?? pcPipelinePages();
    if (isset($live['error'])) return ['ok' => false, 'error' => $live['error'], 'at' => pcNow()];
    $held = []; $heldIg = [];
    foreach ($S['clients'] as $c) if (empty($c['archived'])) { if ($c['page_id'] !== '') $held[$c['page_id']] = $c['id']; if ($c['ig_id'] !== '') $heldIg[$c['ig_id']] = $c['id']; }
    $rows = [];
    foreach ($live['pages'] as $pg) {
        $ig = $pg['instagram_business_account'] ?? null;
        $rows[] = ['page_id' => (string) $pg['id'], 'page_name' => (string) $pg['name'], 'client' => $held[(string) $pg['id']] ?? null,
                   'ig_id' => $ig ? (string) $ig['id'] : '', 'ig_user' => $ig ? (string) ($ig['username'] ?? '') : '', 'ig_client' => $ig ? ($heldIg[(string) $ig['id']] ?? null) : null];
    }
    $v = ['ok' => true, 'pages' => $rows, 'at' => pcNow()]; pcJwrite('pages.json', $v); return $v;
}
/** where one client's post goes: its Page's id and token and its Instagram account; refuses anything not assigned to it */
function pcTarget(array $c, ?array $live = null): array {
    if (($c['page_id'] ?? '') === '') return ['error' => 'no Facebook Page assigned to ' . $c['name']];
    if (($c['conn'] ?? 'pipeline') === 'own') {
        $tok = pcClientToken((string) $c['id']); if ($tok === '') return ['error' => 'no Page token saved for ' . $c['name']];
        $me = pcGraph('GET', 'me', ['fields' => 'id,name,instagram_business_account{id,username}', 'access_token' => $tok]);
        if ($e = pcErr($me)) return ['error' => 'the Page token for ' . $c['name'] . ' did not work: ' . $e];
        if ((string) ($me['id'] ?? '') !== (string) $c['page_id']) return ['error' => 'the saved token belongs to a different Page than the one assigned to ' . $c['name']];
        $pg = $me + ['access_token' => $tok];
    } else {
        $live = $live ?? pcPipelinePages(); if (isset($live['error'])) return ['error' => 'could not read the Pages: ' . $live['error']];
        $pg = $live['pages'][(string) $c['page_id']] ?? null;
        if (!$pg) return ['error' => 'the Page assigned to ' . $c['name'] . ' is not one the Meta token can post to'];
    }
    $ig = (string) ($pg['instagram_business_account']['id'] ?? '');
    $igOk = $ig !== '' && $ig === (string) ($c['ig_id'] ?? '');
    return ['page' => (string) $pg['id'], 'token' => (string) $pg['access_token'], 'ig' => $igOk ? $ig : '', 'igWhy' => $igOk ? '' : (($c['ig_id'] ?? '') === '' ? 'no Instagram account assigned to ' . $c['name'] : 'the Instagram account linked to the Page is not the one assigned to ' . $c['name'])];
}

/* ---- failure email: the travMail path (traverse-site-private/site-config.php, the same Gmail sender and SMTP client as rounds.php) ---- */
function pcMail(string $subject, string $text): array {
    $mock = getenv('TRAV_MAIL_MOCK');
    if ($mock) { @file_put_contents($mock, json_encode(['at' => time(), 'to' => PC_NOTE_TO, 'subject' => $subject, 'body' => $text], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); return ['ok' => true, 'stage' => 'mock', 'error' => '']; }
    $c = ['host' => 'smtp.gmail.com', 'port' => 587, 'user' => 'm.sharpe@traverseplatforms.com', 'pass' => '', 'from_name' => 'Traverse', 'ehlo' => 'traverseplatforms.com'];
    $f = PC_SITE . '/traverse-site-private/site-config.php'; $own = is_file($f) ? (include $f) : [];
    if (is_array($own['smtp'] ?? null)) foreach (['host', 'port', 'user', 'pass', 'ehlo'] as $k) if (isset($own['smtp'][$k])) $c[$k] = $own['smtp'][$k];
    $c['pass'] = (string) preg_replace('/\s+/', '', (string) $c['pass']);
    if ($c['pass'] === '') return ['ok' => false, 'stage' => 'config', 'error' => 'no mail password in traverse-site-private/site-config.php'];
    /* counted (2026-11-20, Matthew: "I want to track everything we can data is key"): an open image on an HTML copy of the same words, in
       Traverse's store as 'posts' (public_html/api/mailtrack-lib.php); its link is not counted */
    $T = ['text' => $text, 'html' => '', 'id' => '']; $lib = PC_SITE . '/public_html/api/mailtrack-lib.php';
    if (is_file($lib)) { require_once $lib; $T = mtTrack(mtTraverseDir(), 'posts', $text, ''); }
    $r = pcMailSmtp($c, $subject, $T['text'], $T['id'] !== '' ? $T['html'] : '');
    if (!$r['ok'] && $T['id'] !== '') mtFail(mtTraverseDir(), $T['id'], (string) $r['stage']);
    return $r;
}
/** the SMTP part of pcMail: plain text, or text + HTML when $html is given (the open image, 2026-11-20) */
function pcMailSmtp(array $c, string $subject, string $text, string $html): array {
    $fail = fn($st, $e) => ['ok' => false, 'stage' => $st, 'error' => $e];
    $fp = @stream_socket_client(((int) $c['port'] === 465 ? 'ssl://' : 'tcp://') . $c['host'] . ':' . (int) $c['port'], $errno, $errstr, 20); if (!$fp) return $fail('connect', trim($errno . ' ' . $errstr));
    stream_set_timeout($fp, 20);
    $read = function () use ($fp): array { $lines = []; while (true) { $l = @fgets($fp, 2048); if ($l === false) return [0, 'connection closed']; $lines[] = rtrim($l, "\r\n"); if (strlen($l) < 4 || $l[3] !== '-') break; } $last = (string) end($lines); return [(int) substr($last, 0, 3), implode(' | ', $lines)]; };
    $w = function (string $cmd) use ($fp) { @fwrite($fp, $cmd . "\r\n"); };
    $quit = function () use ($fp) { @fwrite($fp, "QUIT\r\n"); @fclose($fp); };
    [$code, $rep] = $read(); if ($code !== 220) { $quit(); return $fail('greeting', $rep); }
    $w('EHLO ' . $c['ehlo']); [$code, $rep] = $read(); if ($code !== 250) { $quit(); return $fail('ehlo', $rep); }
    if ((int) $c['port'] !== 465) {
        $w('STARTTLS'); [$code, $rep] = $read(); if ($code !== 220) { $quit(); return $fail('starttls', $rep); }
        $cm = STREAM_CRYPTO_METHOD_TLS_CLIENT; if (defined('STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT')) $cm |= STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT; if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) $cm |= STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT;
        if (@stream_socket_enable_crypto($fp, true, $cm) !== true) { $quit(); return $fail('starttls', 'TLS negotiation failed'); }
        $w('EHLO ' . $c['ehlo']); [$code, $rep] = $read(); if ($code !== 250) { $quit(); return $fail('ehlo-tls', $rep); }
    }
    $w('AUTH LOGIN'); [$code, $rep] = $read(); if ($code !== 334) { $quit(); return $fail('auth', $rep); }
    $w(base64_encode((string) $c['user'])); [$code, $rep] = $read(); if ($code !== 334) { $quit(); return $fail('auth', $rep); }
    $w(base64_encode((string) $c['pass'])); [$code, $rep] = $read(); if ($code !== 235) { $quit(); return $fail('auth', $rep); }
    $w('MAIL FROM:<' . $c['user'] . '>'); [$code, $rep] = $read(); if ($code !== 250) { $quit(); return $fail('from', $rep); }
    $w('RCPT TO:<' . PC_NOTE_TO . '>'); [$code, $rep] = $read(); if ($code !== 250 && $code !== 251) { $quit(); return $fail('to', $rep); }
    $w('DATA'); [$code, $rep] = $read(); if ($code !== 354) { $quit(); return $fail('data', $rep); }
    $msg = pcMailMsg($c, $subject, $text, $html);
    @fwrite($fp, $msg . "\r\n.\r\n"); [$code, $rep] = $read(); $quit();
    return $code === 250 ? ['ok' => true, 'stage' => 'sent', 'error' => ''] : $fail('data', $rep);
}
/** the failure email itself (headers and body, CRLF): plain text, or text + HTML (split out on 2026-11-20 so a test can read it) */
function pcMailMsg(array $c, string $subject, string $text, string $html): string {
    $h = fn(string $s) => preg_match('/[\x80-\xFF]/', $s) ? '=?UTF-8?B?' . base64_encode($s) . '?=' : $s;
    $msg = implode("\r\n", ['Date: ' . date('r'), 'From: ' . $h((string) $c['from_name']) . ' <' . $c['user'] . '>', 'To: ' . PC_NOTE_TO, 'Subject: ' . $h($subject),
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@traverseplatforms.com>', 'MIME-Version: 1.0']) . "\r\n";
    if ($html === '') $msg .= 'Content-Type: text/plain; charset=UTF-8' . "\r\n" . 'Content-Transfer-Encoding: base64' . "\r\n\r\n" . chunk_split(base64_encode($text), 76, "\r\n");
    else { [$mb, $ct] = mtMime($text, $html); $msg .= $ct . "\r\n\r\n" . $mb; }
    return $msg;
}

/* ---- accounts: a code per person, kept hashed.
 *   admin  = Matthew: every client, approves, and the client setup (Pages, tokens, archive).
 *   editor = the laptop's loader: drafts, pictures, answers to change requests, every client; never approves.
 *   client = a client's own approver (2026-11-16, Matthew: "Create a sixfold only sign in for jen. I want her to be able to write, schedule,
 *            and approve the content"): writes, edits, approves, requests changes and removes posts, and changes the posting days, but only
 *            for the clients listed in its "clients"; every other client does not exist for it. Never the Pages, tokens or client setup.
 *   viewer = looks only (2026-12-05, Matthew: "remove the coming soon, let them have view and read only access to the post and emails"):
 *            sees the calendar, posts, pictures and statuses of the clients in its "clients" (the Peak home screen's handoff: Peak only);
 *            every write answers 403, every other client 404 as for a client sign-in.
 *   drafter = (2026-12-09, Matthew: a per-person Posts level, "draft" = drafts that wait for an approver) writes and edits drafts, pictures
 *            and answers to change requests for the clients in its "clients" only; never approves, requests changes, removes, or changes
 *            the posting days, the cards' recipes or notices. Given by the Peak home screen's handoff (level draft), Peak only. ----
 */
const PC_ROLES = ['admin', 'editor', 'client', 'viewer', 'drafter'];
const PC_SCOPED = ['client', 'viewer', 'drafter'];   /* the roles that see only the clients on their sign-in (2026-12-09) */
function pcCodeHash(string $c): string { return hash('sha256', 'postcal|' . $c); }
function pcAddAccount(string $name, string $role, array $clients = []): string {
    $acc = pcJread('accounts.json', ['codes' => []]);
    do { $code = (string) random_int(10000000, 99999999); } while (isset($acc['codes'][pcCodeHash($code)]));
    $a = ['name' => pcClean($name, 40), 'role' => $role, 'at' => pcNow()];
    if (in_array($role, PC_SCOPED, true)) $a['clients'] = array_values(array_unique(array_map('strval', $clients)));
    $acc['codes'][pcCodeHash($code)] = $a;
    pcJwrite('accounts.json', $acc, 0600); return $code;
}
/** take accounts away by name (and role, if given) and sign out every session they had; returns how many accounts went */
function pcRemoveAccount(string $name, string $role = ''): int {
    $acc = pcJread('accounts.json', ['codes' => []]); $gone = [];
    foreach ($acc['codes'] as $h => $a) if (($a['name'] ?? '') === $name && ($role === '' || ($a['role'] ?? '') === $role)) { $gone[] = $h; unset($acc['codes'][$h]); }
    if (!$gone) return 0;
    pcJwrite('accounts.json', $acc, 0600);
    pcJedit('sessions.json', function (&$ses) use ($gone, $name, $role) {
        foreach ($ses as $k => $s) if (in_array($s['acct'] ?? '', $gone, true) || (!isset($s['acct']) && ($s['name'] ?? '') === $name && ($role === '' || ($s['role'] ?? '') === $role))) unset($ses[$k]);
    }, 0600);
    return count($gone);
}
/** the accounts without their codes: name, role and, for a client sign-in, its clients (never the hashes) */
function pcAccountsList(): array {
    $out = []; foreach ((array) (pcJread('accounts.json', ['codes' => []])['codes'] ?? []) as $a) $out[] = ['name' => (string) ($a['name'] ?? ''), 'role' => (string) ($a['role'] ?? ''), 'clients' => isset($a['clients']) ? (array) $a['clients'] : null];
    return $out;
}

/* ---- pictures: kept under public_html/<path>/media/ with random names (an address nobody can guess, stable for Meta to fetch) ---- */
function pcStoreImage(string $tmp, string $origName = ''): array {
    $sz = @filesize($tmp); if (!$sz) return ['error' => 'The picture did not arrive.'];
    if ($sz > 8 * 1024 * 1024) return ['error' => 'The picture is over 8 MB (Instagram\'s limit). Save it smaller.'];
    $info = @getimagesize($tmp); $type = $info[2] ?? 0;
    if (!in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) return ['error' => 'Use a JPEG or PNG picture.'];
    [$w, $h] = [(int) $info[0], (int) $info[1]];
    if ($w < 320 || $h < 320) return ['error' => 'The picture is too small (at least 320 px each way).'];
    if (!is_dir(PC_MEDIA_DIR)) @mkdir(PC_MEDIA_DIR, 0755, true);
    $name = bin2hex(random_bytes(12)) . ($type === IMAGETYPE_PNG ? '.png' : '.jpg'); $dest = PC_MEDIA_DIR . '/' . $name;
    if (!(is_uploaded_file($tmp) ? move_uploaded_file($tmp, $dest) : copy($tmp, $dest))) return ['error' => 'Could not save the picture.'];
    @chmod($dest, 0644);
    return ['file' => $name, 'url' => PC_ORIGIN . '/' . PC_PUBLIC . '/media/' . $name, 'w' => $w, 'h' => $h, 'bytes' => (int) $sz, 'md5' => (string) md5_file($dest), 'name' => pcClean(basename($origName), 80), 'caption' => ''];
}
/* ---- video (2026-11-05, Matthew: "get this pov one posted for our thursday post. Add it to the post build in the hub so i can approve it"):
   a one-post item whose single file is an MP4 instead of a picture, marked kind "video". Facebook gets it as a Reel, Instagram as a Reel.
   Same approval, fingerprint and once-only rules as a picture. At most 100 MB and 90 seconds, Instagram's Reel limits through the API.
   2026-11-16 (Matthew: "What if she wants to do a video, how will that work"): the page takes a phone video (mp4, mov or m4v) and the server
   makes it an MP4 both platforms take, checked again after:
   - with an ffmpeg that has an H.264 encoder (libx264): anything that is not H.264 video with AAC sound, or is over 1920 px on its long
     side, is converted to H.264 (CRF 23) + AAC, long side at most 1920, at most 60 frames a second, +faststart;
   - with an ffmpeg that has no H.264 encoder (the host's /usr/local/bin/ffmpeg, checked 16 Nov): the video is re-packed into MP4 without
     re-encoding when it is H.264 or HEVC (what phones record; Facebook and Instagram Reels take either) and at most 1920 px; the sound is
     made AAC when it is not. A video that would need a real conversion (4K, over 60 frames a second, another codec) is refused in plain words.
   Either way the location and other metadata are left out, and nothing is kept of the upload but the result. Which ffmpeg: the path in
   ffmpeg-path.txt beside this file if there is one, else /usr/local/bin/ffmpeg or /usr/bin/ffmpeg (test hooks PC_FFMPEG, PC_FFPROBE,
   PC_X264=0 to act as if there were no H.264 encoder, PC_VIDEO_MAX for the size limit). With no ffprobe at all, the uploader's numbers stand
   and an MP4 is kept as it came (the 5 Nov behaviour). */
define('PC_VIDEO_MAX', (int) (getenv('PC_VIDEO_MAX') ?: 100 * 1024 * 1024));
const PC_VIDEO_SEC = 90.5;          /* a 90-second clip often measures 90.0x */
const PC_VIDEO_EDGE = 1920;         /* Instagram: at most 1920 px across */
function pcIsVideo(array $im): bool { return ($im['kind'] ?? '') === 'video'; }
function pcHasVideo(array $p): bool { foreach ((array) ($p['images'] ?? []) as $im) if (pcIsVideo($im)) return true; return false; }
function pcNull(): string { return PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null'; }
/** the ffmpeg and ffprobe this server can run, and whether that ffmpeg can make H.264 (asked once, kept in video-tools.json by path and file time) */
function pcVideoTools(): array {
    static $t = null; if ($t !== null) return $t;
    $t = ['ffmpeg' => '', 'ffprobe' => '', 'x264' => false];
    if (!function_exists('shell_exec')) return $t;
    $pick = function (string $env, array $cands): string { $e = getenv($env); foreach ($e !== false && $e !== '' ? [$e] : $cands as $c) if ($c !== '' && @is_file($c)) return $c; return ''; };
    $cfg = trim((string) @file_get_contents(__DIR__ . '/ffmpeg-path.txt'));
    $t['ffmpeg'] = $pick('PC_FFMPEG', [$cfg, '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg']);
    $t['ffprobe'] = $pick('PC_FFPROBE', ['/usr/local/bin/ffprobe', '/usr/bin/ffprobe']);
    if ($t['ffmpeg'] !== '' && getenv('PC_X264') !== '0') {
        $key = $t['ffmpeg'] . '|' . (int) @filemtime($t['ffmpeg']); $c = pcJread('video-tools.json', []);
        if (($c['key'] ?? '') === $key) $t['x264'] = !empty($c['x264']);
        else { $t['x264'] = strpos((string) @shell_exec(escapeshellarg($t['ffmpeg']) . ' -hide_banner -encoders 2>' . pcNull()), ' libx264 ') !== false; pcJwrite('video-tools.json', ['key' => $key, 'x264' => $t['x264']]); }
    }
    return $t;
}
/** what the page needs to know before an upload: whether the server can shrink or convert, and the size limits */
function pcVideoCaps(): array {
    $mb = function (string $v): int { $v = trim($v); $n = (float) $v; $u = strtoupper(substr($v, -1)); return (int) floor($u === 'G' ? $n * 1024 : ($u === 'M' ? $n : ($u === 'K' ? $n / 1024 : $n / 1048576))); };
    $T = pcVideoTools(); $up = min($mb((string) ini_get('upload_max_filesize')) ?: 2, $mb((string) ini_get('post_max_size')) ?: 8);
    return ['convert' => $T['x264'], 'repack' => $T['ffmpeg'] !== '', 'maxMB' => (int) floor(PC_VIDEO_MAX / 1048576), 'maxSec' => 90, 'edge' => PC_VIDEO_EDGE, 'uploadMB' => $up];
}
/** codecs, size as shown (a phone's turned video counted the way it plays), seconds and frame rate, from ffprobe; null when it cannot read it */
function pcVideoInfo(string $path): ?array {
    $T = pcVideoTools(); if ($T['ffprobe'] === '') return null;
    $j = json_decode((string) @shell_exec(escapeshellarg($T['ffprobe']) . ' -v error -show_entries stream=codec_type,codec_name,width,height,pix_fmt,avg_frame_rate:stream_side_data=rotation:format=duration -of json ' . escapeshellarg($path) . ' 2>' . pcNull()), true);
    if (!is_array($j) || !isset($j['streams'])) return null;
    $v = null; $a = null;
    foreach ((array) $j['streams'] as $s) {
        if (($s['codec_type'] ?? '') === 'video' && !$v && !in_array($s['codec_name'] ?? '', ['mjpeg', 'png'], true)) $v = $s;   /* not a cover picture */
        if (($s['codec_type'] ?? '') === 'audio' && !$a) $a = $s;
    }
    if (!$v) return ['video' => false];
    $w = (int) ($v['width'] ?? 0); $h = (int) ($v['height'] ?? 0); $rot = 0;
    foreach ((array) ($v['side_data_list'] ?? []) as $sd) if (isset($sd['rotation'])) $rot = (int) $sd['rotation'];
    if (abs($rot) % 180 === 90) [$w, $h] = [$h, $w];
    $fr = explode('/', (string) ($v['avg_frame_rate'] ?? '0/1')); $fps = (float) ($fr[0] ?? 0) / max(1, (float) ($fr[1] ?? 1));
    return ['video' => true, 'vcodec' => (string) ($v['codec_name'] ?? ''), 'acodec' => $a ? (string) ($a['codec_name'] ?? '') : '', 'w' => $w, 'h' => $h,
            'sec' => (float) ($j['format']['duration'] ?? 0), 'fps' => $fps, 'pix' => (string) ($v['pix_fmt'] ?? '')];
}
function pcDur(float $s): string { $s = (int) round($s); $m = intdiv($s, 60); $r = $s % 60; return $m ? $m . ' min' . ($r ? ' ' . $r . ' s' : '') : $r . ' s'; }
function pcTooLong(float $sec): string { return 'The video is ' . pcDur($sec) . '; Reels from here can be up to 90 seconds. Trim it on your phone and upload again.'; }
function pcTooBig(int $bytes, bool $converted): string { return 'The video is ' . round($bytes / 1048576) . ' MB' . ($converted ? ' after converting' : '') . '; the most is ' . (int) floor(PC_VIDEO_MAX / 1048576) . ' MB. Record it in 1080p, or shorter, and upload again.'; }
/** width, height and seconds: ffprobe's when it can read the file, otherwise what the uploader said (kept for the runner and older callers) */
function pcProbeVideo(string $path, array $said): array {
    $i = pcVideoInfo($path);
    if ($i && !empty($i['video'])) return [$i['w'] ?: null, $i['h'] ?: null, $i['sec'] ?: null];
    $w = (int) ($said['w'] ?? 0); $h = (int) ($said['h'] ?? 0); $sec = (float) ($said['sec'] ?? 0);
    return [$w ?: null, $h ?: null, $sec ?: null];
}
/** make the MP4 that is stored: converted, re-packed, or refused (['error' => plain words]) */
function pcMakeMp4(string $in, array $i): array {
    $T = pcVideoTools(); $long = max($i['w'], $i['h']);
    $encode = $i['vcodec'] !== 'h264' || $long > PC_VIDEO_EDGE || $i['fps'] > 60.5 || ($i['pix'] !== '' && $i['pix'] !== 'yuv420p' && $i['pix'] !== 'yuvj420p');
    if ($encode && !$T['x264']) {
        if ($long > PC_VIDEO_EDGE) return ['error' => 'This video is ' . $i['w'] . ' x ' . $i['h'] . ($long >= 3000 ? ' (4K)' : '') . '. Videos from here can be up to 1920 pixels on the long side: set the phone camera to record 1080p, record it again and upload that.'];
        if ($i['fps'] > 60.5) return ['error' => 'This video is ' . round($i['fps']) . ' frames a second (slow motion?). Videos from here can be up to 60: record it at 30 or 60 and upload that.'];
        if (!in_array($i['vcodec'], ['h264', 'hevc'], true)) return ['error' => 'This video\'s format (' . $i['vcodec'] . ') cannot be posted from here. Use a video recorded with the phone\'s camera (MP4 or MOV).'];
        $encode = false;   /* H.264 in another colour format, or HEVC (10-bit HDR included): both platforms take it as it is */
    }
    $out = pcDir('tmp') . '/v' . bin2hex(random_bytes(8)) . '.mp4';
    $cmd = escapeshellarg($T['ffmpeg']) . ' -nostdin -hide_banner -loglevel error -y -i ' . escapeshellarg($in) . ' -map 0:v:0 -map 0:a:0? -map_metadata -1 -dn -sn';
    if ($encode) $cmd .= ' -c:v libx264 -preset veryfast -crf 23 -profile:v high -pix_fmt yuv420p -fpsmax 60 -threads 4'
        . ' -vf ' . escapeshellarg('scale=if(gte(iw\,ih)\,min(' . PC_VIDEO_EDGE . '\,iw)\,-2):if(gte(iw\,ih)\,-2\,min(' . PC_VIDEO_EDGE . '\,ih))');
    else $cmd .= ' -c:v copy' . ($i['vcodec'] === 'hevc' ? ' -tag:v hvc1' : '');
    $cmd .= ($i['acodec'] === 'aac' ? ' -c:a copy' : ' -c:a aac -b:a 128k -ac 2') . ' -movflags +faststart -f mp4 ' . escapeshellarg($out);
    if (PHP_OS_FAMILY !== 'Windows' && is_executable('/usr/bin/timeout')) $cmd = '/usr/bin/timeout 600 ' . $cmd;
    @set_time_limit(900);
    $said = trim((string) @shell_exec($cmd . ' 2>&1'));
    if (!is_file($out) || !@filesize($out)) { @unlink($out); return ['error' => 'The video could not be ' . ($encode ? 'converted' : 'prepared') . ($said !== '' ? ' (' . mb_substr(strtok($said, "\n"), 0, 160) . ')' : '') . '. Use a video recorded with the phone\'s camera (MP4 or MOV).']; }
    return ['path' => $out, 'how' => $encode ? 'converted' : 'repacked'];
}
function pcStoreVideo(string $tmp, string $origName = '', array $said = []): array {
    $sz = (int) @filesize($tmp); if (!$sz) return ['error' => 'The video did not arrive.'];
    $T = pcVideoTools(); $i = pcVideoInfo($tmp); $src = $tmp; $how = '';
    if ($i === null && $T['ffprobe'] !== '') return ['error' => 'This video could not be read. Use a video recorded with the phone\'s camera (MP4 or MOV).'];
    if ($i !== null && empty($i['video'])) return ['error' => 'That file has no video in it.'];
    if ($i !== null) {
        if ($i['sec'] > PC_VIDEO_SEC) return ['error' => pcTooLong($i['sec'])];
        if ($T['ffmpeg'] !== '') { $m = pcMakeMp4($tmp, $i); if (isset($m['error'])) return $m; $src = $m['path']; $how = $m['how']; $i = pcVideoInfo($src) ?: $i; }
        elseif (!in_array($i['vcodec'], ['h264', 'hevc'], true) || max($i['w'], $i['h']) > PC_VIDEO_EDGE) return ['error' => 'This video cannot be posted from here as it is. Record it in 1080p with the phone\'s camera and upload that.'];
        [$w, $h, $sec] = [$i['w'] ?: null, $i['h'] ?: null, $i['sec'] ?: null];
    } else {   /* no ffprobe: the 5 Nov behaviour */
        $head = (string) @file_get_contents($tmp, false, null, 0, 12);
        if (substr($head, 4, 4) !== 'ftyp') return ['error' => 'Use an MP4 video.'];
        [$w, $h, $sec] = pcProbeVideo($tmp, $said);
    }
    $drop = function () use ($src, $tmp) { if ($src !== $tmp) @unlink($src); };
    if ($sec !== null && $sec > PC_VIDEO_SEC) { $drop(); return ['error' => pcTooLong((float) $sec)]; }
    $bytes = (int) @filesize($src);
    if ($bytes > PC_VIDEO_MAX) { $drop(); return ['error' => pcTooBig($bytes, $how === 'converted')]; }
    if (!is_dir(PC_MEDIA_DIR)) @mkdir(PC_MEDIA_DIR, 0755, true);
    $name = bin2hex(random_bytes(12)) . '.mp4'; $dest = PC_MEDIA_DIR . '/' . $name;
    $moved = $src !== $tmp ? (@rename($src, $dest) || (@copy($src, $dest) && @unlink($src))) : (is_uploaded_file($tmp) ? move_uploaded_file($tmp, $dest) : copy($tmp, $dest));
    if (!$moved) { $drop(); return ['error' => 'Could not save the video.']; }
    @chmod($dest, 0644);
    $im = ['file' => $name, 'url' => PC_ORIGIN . '/' . PC_PUBLIC . '/media/' . $name, 'kind' => 'video', 'w' => $w, 'h' => $h, 'sec' => $sec, 'bytes' => $bytes, 'md5' => (string) md5_file($dest), 'name' => pcClean(basename($origName), 80), 'caption' => ''];
    if ($how !== '') $im['prepared'] = $how;
    return $im;
}
/** a picture or a video, told apart by what the file is (an MP4, MOV or M4V has a box name such as "ftyp" at byte 4), not by its name */
function pcStoreMedia(string $tmp, string $origName = '', array $said = []): array {
    $head = (string) @file_get_contents($tmp, false, null, 0, 12);
    return in_array(substr($head, 4, 4), ['ftyp', 'wide', 'moov', 'mdat', 'free', 'skip'], true) ? pcStoreVideo($tmp, $origName, $said) : pcStoreImage($tmp, $origName);
}
/** a replaced picture's file goes too when nothing else uses it and the post never went anywhere (a published picture stays where Meta saw it).
 *  Files a card recipe holds (the original card, its text layer, its background photo) stay too (2026-11-19). */
function pcDropUnused(array $S, array $p, array $old): void {
    $f = (string) ($old['file'] ?? ''); if ($f === '' || !empty($p['done'])) return;
    foreach ($S['posts'] as $q) foreach ((array) $q['images'] as $im) if (($im['file'] ?? '') === $f) return;
    if (isset(pcCardFiles($S)[$f])) return;
    if (preg_match('/^[0-9a-f]{24}\.(jpg|png|mp4)$/', $f)) @unlink(PC_MEDIA_DIR . '/' . $f);
}

/* ---- designed cards: "Change photo" (2026-11-19, Matthew: Jen "wanted to put her own photo as the background of today's designed post card
   ... Is there a way we can build it so this is something she can do? it might not be the last time she wants to.")
   A designed card (a 365 card made on the laptop by sixfold/content/<month>/build-*.mjs) can carry a recipe, kept on the post as `card`:
     tpl      which design ("sixfold-card", "sixfold-photo", "sixfold-oct"), title (a label), src (where it was built)
     w, h     the card's size (1080 x 1350); box [x, y, w, h]: where a photo goes; base: the colour under it
     overlay  the card's words, badge and shapes as a see-through PNG rendered by the same Chrome and HTML as the card itself, so the page
              only has to draw the photo, a tint over it (tint [r, g, b] at `dim`, 0..0.9) and this layer on top: the words match the card
     orig     the picture the card was loaded with ("Put the original card back")
     bg, pos  the photo now behind the words (a file in media/) and how it sits: x, y (0..1, 0.5 = centred), zoom (1..4), dim
   The page draws the card in the browser (canvas) and saves it through the normal upload, so it is a picture change like any other: the
   approval drops and it goes back to draft. The recipe is not part of the fingerprint. Only the editor and Matthew set a recipe (cardset);
   an approver changes the photo (upload with cardbg/cardpos) and puts the original back (cardorig). */
function pcCardFiles(array $S): array {
    $k = [];
    foreach ($S['posts'] as $q) { $c = $q['card'] ?? null; if (!is_array($c)) continue; foreach (['overlay', 'orig', 'bg'] as $x) if (!empty($c[$x]['file'])) $k[(string) $c[$x]['file']] = 1; }
    return $k;
}
/** a media file no post picture and no card uses any more (a card's old background, an old text layer) */
function pcDropMediaIfUnused(array $S, string $f): void {
    if ($f === '' || isset(pcCardFiles($S)[$f])) return;
    foreach ($S['posts'] as $q) foreach ((array) $q['images'] as $im) if (($im['file'] ?? '') === $f) return;
    if (preg_match('/^[0-9a-f]{24}\.(jpg|png)$/', $f)) @unlink(PC_MEDIA_DIR . '/' . $f);
}
function pcCardPos($raw, array $card): array {
    $r = is_array($raw) ? $raw : (json_decode((string) $raw, true) ?: []);
    $n = fn($v, $lo, $hi, $d) => is_numeric($v) ? max($lo, min($hi, (float) $v)) : $d;
    return ['x' => round($n($r['x'] ?? null, 0, 1, 0.5), 4), 'y' => round($n($r['y'] ?? null, 0, 1, 0.5), 4), 'zoom' => round($n($r['zoom'] ?? null, 1, 4, 1), 4), 'dim' => round($n($r['dim'] ?? null, 0, 0.9, (float) ($card['dim'] ?? 0.5)), 3)];
}
/** a recipe as sent by the laptop (cardset), checked field by field; null = not a recipe */
function pcCardRecipe($raw): ?array {
    $r = is_array($raw) ? $raw : json_decode((string) $raw, true); if (!is_array($r)) return null;
    $tpl = (string) ($r['tpl'] ?? ''); if (!preg_match('/^[a-z0-9-]{1,40}$/', $tpl)) return null;
    $w = (int) ($r['w'] ?? 0); $h = (int) ($r['h'] ?? 0); if ($w < 320 || $h < 320 || $w > 2160 || $h > 2700) return null;
    $b = array_map('intval', array_values((array) ($r['box'] ?? [0, 0, $w, $h]))); if (count($b) !== 4 || $b[0] < 0 || $b[1] < 0 || $b[2] < 50 || $b[3] < 50 || $b[0] + $b[2] > $w || $b[1] + $b[3] > $h) return null;
    $base = preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($r['base'] ?? '')) ? (string) $r['base'] : '#000000';
    $tint = array_map(fn($v) => max(0, min(255, (int) $v)), array_slice(array_values((array) ($r['tint'] ?? [0, 0, 0])), 0, 3)); if (count($tint) !== 3) $tint = [0, 0, 0];
    $dim = max(0.0, min(0.9, (float) ($r['dim'] ?? 0.5)));
    /* 30 Nov: the words on the card (what --rebuild drew it with), so a second change to the words starts from these, not the month's script */
    $words = null; if (is_array($r['words'] ?? null)) { $j = json_encode($r['words'], JSON_UNESCAPED_UNICODE); if ($j !== false && strlen($j) <= 4000) $words = json_decode($j, true); }
    return ['v' => 1, 'tpl' => $tpl, 'title' => pcClean($r['title'] ?? '', 200), 'src' => pcClean($r['src'] ?? '', 200), 'w' => $w, 'h' => $h, 'box' => $b, 'base' => $base, 'tint' => $tint, 'dim' => round($dim, 3)] + ($words ? ['words' => $words] : []);
}
/** a photo's location and other metadata dropped on the server too, when PHP has GD (the page already sends a fresh JPEG without them) */
function pcStripMeta(string $path): void {
    $i = @getimagesize($path); if (($i[2] ?? 0) !== IMAGETYPE_JPEG || !function_exists('imagecreatefromjpeg')) return;
    $im = @imagecreatefromjpeg($path); if ($im) { @imagejpeg($im, $path, 90); imagedestroy($im); }
}
/* ---- photos attached to a change request (2026-11-19): 1-3 per request, kept privately in post-calendar-data/reqphotos/ (never in
   public_html), shown only through api/cal.php to a sign-in that can see the post, and read by the laptop's request watcher (pc.mjs photos) */
const PC_REQ_PHOTOS = 3;
function pcStoreReqPhoto(string $tmp, string $origName = ''): array {
    $sz = @filesize($tmp); if (!$sz) return ['error' => 'A photo did not arrive.'];
    if ($sz > 12 * 1024 * 1024) return ['error' => 'A photo is over 12 MB. Save it smaller.'];
    $info = @getimagesize($tmp); $type = $info[2] ?? 0;
    if (!in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) return ['error' => 'Attach JPEG or PNG photos.'];
    pcStripMeta($tmp); $info = @getimagesize($tmp) ?: $info;
    $name = bin2hex(random_bytes(12)) . ($type === IMAGETYPE_PNG ? '.png' : '.jpg'); $dest = pcDir('reqphotos') . '/' . $name;
    if (!(is_uploaded_file($tmp) ? move_uploaded_file($tmp, $dest) : copy($tmp, $dest))) return ['error' => 'Could not save the photo.'];
    @chmod($dest, 0640);
    return ['file' => $name, 'w' => (int) $info[0], 'h' => (int) $info[1], 'bytes' => (int) filesize($dest), 'name' => pcClean(basename($origName), 80)];
}
function pcReqPhotoPath(string $f): ?string { return preg_match('/^[0-9a-f]{24}\.(jpg|png)$/', $f) && is_file(pcDir('reqphotos') . '/' . $f) ? pcDir('reqphotos') . '/' . $f : null; }

/* ---- what the page and the CLI may see of a post and a client (no tokens; nothing else is secret in them) ---- */
function pcPostView(array $S, array $p): array {
    $p['problems'] = in_array($p['status'], ['draft'], true) ? pcProblems($S, $p) : [];
    $p['openRequest'] = pcOpenRequest($p);
    $p['fingerprint'] = pcFingerprint($p);
    $p['approvedNow'] = $p['status'] === 'approved' && ($p['approval']['hash'] ?? '') === pcFingerprint($p);
    return $p;
}
function pcClientView(array $c): array { $c['ownToken'] = ($c['conn'] ?? '') === 'own' && pcClientToken((string) $c['id']) !== ''; $c['li'] = pcLiView($c); $c['nl'] = pcNlView((string) $c['id']); $c['holds'] = (object) ($c['holds'] ?? []); $c['ads'] = function_exists('pcAdsOn') && pcAdsOn(); return $c; }
function pcRequestsOpen(array $S, string $client = ''): array {
    $out = [];
    foreach ($S['posts'] as $p) {
        if ($p['status'] === 'removed' || !pcMine((string) $p['client']) || ($client !== '' && $p['client'] !== $client)) continue;
        $r = pcOpenRequest($p); if (!$r) continue;
        $card = is_array($p['card'] ?? null) ? ['tpl' => $p['card']['tpl'], 'title' => $p['card']['title'] ?? '', 'hasPhoto' => !empty($p['card']['bg']), 'box' => $p['card']['box'], 'src' => $p['card']['src'] ?? '', 'words' => $p['card']['words'] ?? null] : null;   /* + a card recipe and the request's photos (2026-11-19); + where it was built and its words (30 Nov) */
        $photos = array_map(fn($x) => ['file' => $x['file'], 'w' => $x['w'] ?? null, 'h' => $x['h'] ?? null, 'path' => 'api/cal.php?action=reqphoto&post=' . rawurlencode((string) $p['id']) . '&f=' . rawurlencode((string) $x['file'])], (array) ($r['photos'] ?? []));
        $out[] = ['post' => $p['id'], 'client' => $p['client'], 'clientName' => $S['clients'][$p['client']]['name'] ?? $p['client'], 'request' => $r['id'], 'text' => $r['text'], 'photos' => $photos, 'card' => $card, 'by' => $r['by'], 'at' => $r['at'],
                  'when' => $p['at'] ? pcWall((int) $p['at']) : null, 'type' => $p['type'], 'targets' => $p['targets'], 'fb' => $p['fb'], 'ig' => $p['ig'], 'li' => $p['li'] ?? '', 'li_comment' => $p['li_comment'] ?? '', 'album' => $p['album'],
                  'images' => array_map(fn($i) => ['url' => $i['url'] ?? '', 'caption' => $i['caption'] ?? '', 'w' => $i['w'] ?? null, 'h' => $i['h'] ?? null], (array) $p['images']), 'note' => $p['note'], 'src' => $p['src'], 'notice' => $p['notice'] ?? null];
    }
    return $out;
}

/* ---- the Peak home screen's handoff (2026-12-05 night, Matthew: "let them have view and read only access to the post and emails", "I just
   wanna keep it simple"). The Peak desk (same server) signs a 60-second, one-use handoff for a Peak person who has Posts on their home
   screen; api/cal.php?action=handoff turns it into a viewer session on the Peak client only (PC_HANDOFF_HOURS). The key: peak-handoff/
   handoff.key beside public_html (0600, made by the desk). Anything not exactly app posts, role viewer, scope peak, unexpired, signed with
   that key and never used before is refused.
   2026-12-09 (Matthew: Cammie "full" in Posts, Bria's level his to give later, "draft" if Posts has one; nobody but Matthew sees Surge,
   Sixfold or Traverse): the handoff names a level. view = viewer, full = client (the Peak client's own approver, as Jen is Sixfold's),
   draft = drafter (drafts for an approver); every one of them on the Peak client only. Any other level is refused. ---- */
const PC_HANDOFF_CLIENT = 'peak';
const PC_HANDOFF_HOURS = 12;
const PC_HANDOFF_LEVELS = ['view' => 'viewer', 'full' => 'client', 'draft' => 'drafter'];
function pcHandoffKey(): ?string { $k = @file_get_contents(PC_SITE . '/peak-handoff/handoff.key'); return is_string($k) && strlen(trim($k)) >= 64 ? trim($k) : null; }
/** [name, role here] or null; a good handoff is marked used (kept until it would have run out anyway) */
function pcHandoffTake(string $tok): ?array {
    if (!pcMine(PC_HANDOFF_CLIENT)) return null;   /* 2026-12-09: only the Peak calendar takes a Peak home screen handoff */
    $key = pcHandoffKey(); if ($key === null || strlen($tok) > 2000 || !preg_match('/^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/', $tok, $m)) return null;
    $want = rtrim(strtr(base64_encode(hash_hmac('sha256', 'peak-handoff|' . $m[1], $key, true)), '+/', '-_'), '=');
    if (!hash_equals($want, $m[2])) return null;
    $p = json_decode((string) base64_decode(strtr($m[1], '-_', '+/'), true), true); $now = time();
    if (!is_array($p) || ($p['v'] ?? 0) !== 1 || ($p['app'] ?? '') !== 'posts' || ($p['scope'] ?? '') !== PC_HANDOFF_CLIENT) return null;
    /* the level (2026-12-09): view, full or draft; a handoff from before it says role viewer and no level (view). A role beside a level must be viewer on a view one, and none on any other */
    $lv = array_key_exists('level', $p) ? $p['level'] : (($p['role'] ?? '') === 'viewer' ? 'view' : null);
    if (!is_string($lv) || !isset(PC_HANDOFF_LEVELS[$lv]) || (array_key_exists('role', $p) && !($lv === 'view' && $p['role'] === 'viewer'))) return null;
    $exp = (int) ($p['exp'] ?? 0); $name = trim((string) ($p['name'] ?? '')); $n = (string) ($p['n'] ?? '');
    if ($exp < $now || $exp > $now + 120 || (int) ($p['iat'] ?? 0) > $now + 5 || $name === '' || mb_strlen($name) > 60 || preg_match('/[\x00-\x1F\x7F]/', $name) || !preg_match('/^[a-f0-9]{32}$/', $n)) return null;
    $ok = false;
    pcJedit('handoff-used.json', function (&$U) use ($n, $now, $exp, &$ok) {   /* once only */
        foreach ($U as $k => $t) if ((int) $t < $now) unset($U[$k]);
        $h = hash('sha256', $n); if (isset($U[$h])) return; $U[$h] = $exp + 60; $ok = true;
    }, 0600);
    return $ok ? [$name, PC_HANDOFF_LEVELS[$lv]] : null;
}

/* ---- one sign-in for Matthew (10 Dec 2026, Matthew: "automaticcaly sign me into the post calendar too i noticed im logged out. logged me
   in to everything that I should be logged into"). owner-signin/owner.php beside public_html says whether his Peak app or J.A.R.V.I.S.
   sign-in is in this browser; if so, api/cal.php opens a session on his own admin account here (the one account named Matthew Sharpe with
   role admin), exactly as his code would. Nobody else's sign-in changes. OWNER_SIGNIN points the tests at the repo's copy. ---- */
function pcOwnerLib(): bool {
    static $ok = null; if ($ok !== null) return $ok;
    $f = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('OWNER_SIGNIN') : '') ?: PC_SITE . '/owner-signin/owner.php';
    if (is_file($f)) require_once $f;
    return $ok = function_exists('ownAnchor');
}
/** Matthew's own admin account's key in accounts.json when an anchor says this browser is his (and he has not signed out here); else null */
function pcOwnerAcct(): ?string {
    if (!pcOwnerLib() || ownAnchor(PC_PUBLIC) === null) return null;
    $acct = null;
    foreach ((array) (pcJread('accounts.json', ['codes' => []])['codes'] ?? []) as $h => $a) if (is_array($a) && ($a['name'] ?? '') === OWN_NAME && ($a['role'] ?? '') === 'admin') {
        if ($acct !== null) return null;   /* two accounts by that name: never guess */
        $acct = (string) $h;
    }
    return $acct;
}

/* ---- one sign-in for the staff (11 Dec 2026, Matthew: "Make sure the one sign in applies across the board for everyone"). owner.php's
   ownStaff says whether a staff person signed in to their home app in this browser already has this calendar, and at what: Peak's calendar
   gets exactly the session the Peak home screen's Posts tile makes (pcHandoffTake's: the Peak client only, the tile's level, 12 hours, then
   made again on the next visit); any other calendar signs in the person's OWN account here (exactly one of that name, never admin or
   editor), so the role and scope are the account's, as if their code had been typed. Never Matthew (pcOwnerAcct), never Claude Check. ---- */
/** the session api/cal.php should make for this browser's staff sign-in, or null */
function pcStaffSession(): ?array {
    if (!pcOwnerLib() || !function_exists('ownStaff')) return null;
    $st = ownStaff(PC_PUBLIC); if ($st === null) return null;
    if (isset($st['level'])) {
        if (!pcMine(PC_HANDOFF_CLIENT) || !isset(PC_HANDOFF_LEVELS[$st['level']]) || !isset(pcState()['clients'][PC_HANDOFF_CLIENT])) return null;
        return ['name' => (string) $st['name'], 'role' => PC_HANDOFF_LEVELS[$st['level']], 'clients' => [PC_HANDOFF_CLIENT], 'handoff' => 'peak-home', 'via' => 'staff'];
    }
    $hit = null;
    foreach ((array) (pcJread('accounts.json', ['codes' => []])['codes'] ?? []) as $h => $a) if (is_array($a) && ($a['name'] ?? '') === $st['name']) {
        if ($hit !== null) return null;   /* two accounts by that name: never guess */
        $hit = [(string) $h, $a];
    }
    if ($hit === null || !in_array((string) ($hit[1]['role'] ?? ''), ['client', 'viewer', 'drafter'], true)) return null;
    return ['name' => (string) $hit[1]['name'], 'role' => (string) $hit[1]['role'], 'acct' => $hit[0], 'via' => 'staff'];
}

/** the signed-in account behind this request's cookie, read the same way as api/cal.php (for pages beside it, such as linkedin-oauth.php) */
function pcSessionMe(): ?array {
    $ses = pcJread('sessions.json', []); $me = $ses[hash('sha256', (string) ($_COOKIE['postcal'] ?? ''))] ?? null; if (!$me) return null;
    if (!empty($me['pk']) && !(pcOwnerLib() && function_exists('ownMintOk') && ownMintOk($me))) return null;   /* 12 Dec 2026: its passkey sign-in ended */
    if (isset($me['acct'])) { $a = pcJread('accounts.json', ['codes' => []])['codes'][$me['acct']] ?? null; if (!$a) return null; $me = ['name' => (string) $a['name'], 'role' => (string) $a['role'], 'clients' => $a['clients'] ?? null]; }
    return in_array((string) ($me['role'] ?? ''), PC_ROLES, true) ? $me : null;
}

require __DIR__ . '/linkedin.php';   /* LinkedIn company-page posting and the Facebook/Instagram hold (2026-11-18) */
require __DIR__ . '/newsletter.php';   /* newsletters on the calendar, sent by the company's own sender (2026-12-12) */
require __DIR__ . '/onboard.php';   /* the brand guide interview, behind its switch (2026-12-11) */
require __DIR__ . '/ads.php';   /* ads from the calendar, Peak only, Start is Matthew's own sign-in only (2026-12-14) */
