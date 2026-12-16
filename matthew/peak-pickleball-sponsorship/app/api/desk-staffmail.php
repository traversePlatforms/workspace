<?php
/* Email to Peak's own people through Peak's own mailbox (10 Dec 2026 .5, Matthew: "just fix all the problems that need fixing. You have my
 * permission to fix everything"). Why: the countersign email to Tyler went from the Traverse website's Gmail ("Traverse Platforms"
 * <m.sharpe@traverseplatforms.com>) and landed in his Junk: Peak's Microsoft tenant saw outside mail about Peak business. Now every email
 * the desk sends to Peak's staff and desk users goes through Microsoft Graph as Peak Partnerships (partnerships@peakpickleball.us), inside
 * Peak's own tenant (EMAIL-DELIVERABILITY-2026-12-10.md, fix 1):
 *   - the countersign request (desk-contracts.php ctAskCountersign)          kind cs
 *   - the "Adopt your signature" request to Peak's signer (ctAdoptAsk)       kind adopt
 *   - the desk's email alert heads-ups (desk-inbox.php alMail)               kind alert
 *   - the end-of-day email (desk.php deskMail)                               kind eod
 *   - the booking heads-ups to Matthew (book-lib.php bkNotify; the Peak email sender's pmNotify)  kind notify
 *     (16 Dec 2026, Matthew: "make it so those responses go to my outlook, that way I don't miss anything"): they used to go to his Traverse
 *     Gmail through the server's own mailbox; now they go to his Peak Outlook, SM_MATTHEW, the same way, never to the Gmail.
 * Sponsor email never comes here (it already goes from Peak Partnerships through the Peak email sender, pmDeskSend).
 *
 * The sending is the Peak email sender's (outbox-092b0f/peak/lib.php, loaded by tour-mail.php tmLoad): pmSendOne, plain text, saved in
 * Peak Partnerships' Sent Items, with its do-not-email gate. Always as Peak Partnerships, whatever the Outbox's own From setting.
 * NEVER a fallback to the Traverse Gmail. When it does not go:
 *   1. a Microsoft "not now" (no answer, 429, 5xx) is tried again at once, twice, 1 s and 2 s apart;
 *   2. still not gone: it waits in staff-mail-queue.json and the 5-minute run tries it again (php desk.php staffmail, started in the
 *      background by alertsFlush; also the hourly run): 5, 10, 20, 40 minutes, then hourly, for 24 hours; one that is no longer needed
 *      (the contract was countersigned or voided, the adoption link replaced) is dropped and logged;
 *   3. Matthew is told through J.A.R.V.I.S. ("needs you", his main thread, pushed to his phone): when one first fails (at most once an hour
 *      per reason) and when one is given up on. A refused address or a do-not-email entry is not retried; Matthew is told at once.
 * Every try is a line in staff-mail.log (to, kind, subject, ok, why; never the body).
 * Tests: DESK_MAIL_FILE (command line / test server only) catches the email in a file as before, unless DESK_SM_GRAPH=1, which sends
 * through the Peak email sender (the tests' Microsoft stand-in); DESK_SM_NOSLEEP skips the 1 s and 2 s waits. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const SM_MATTHEW = 'matthewsharpe@peakpickleball.us';   /* Matthew's Peak Outlook: where every Peak alert to him goes (16 Dec 2026) */
const SM_QUEUE = 'staff-mail-queue.json';
const SM_LOG = 'staff-mail.log';
const SM_JV_MAIN = 'h202611181123486ccb';    /* Matthew's main J.A.R.V.I.S. thread (as AC_JV_MAIN, BK_CAL_JV) */
const SM_WAIT = [5, 10, 20, 40, 60];         /* minutes before each queued try (then hourly) */
const SM_GIVEUP = 86400;                     /* a queued email is given up on after 24 hours */
const SM_ALERT_GAP = 3600;                   /* Matthew hears of a new failure at most once an hour per reason */
const SM_FINAL = ['address', 'donotemail'];  /* not tried again: Microsoft refused the address, or the do-not-email list has it */

function smTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function smEnv(string $k): string { return smTest() ? (string) getenv($k) : ''; }
function smNow(): int { $n = smEnv('DESK_NOW'); return ctype_digit($n) ? (int) $n : time(); }
function smLog(array $row): void {
    @file_put_contents(DATA_DIR . '/' . SM_LOG, json_encode(['at' => smNow()] + $row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
    @chmod(DATA_DIR . '/' . SM_LOG, 0600);
}

/** one try through Microsoft Graph as Peak Partnerships: ['ok' => bool, 'kind' => ..., 'why' => ...]. Never throws. */
function smGraphOnce(string $to, string $subject, string $body): array {
    try {
        if (!function_exists('tmLoad')) require_once __DIR__ . '/tour-mail.php';
        $l = tmLoad(); if ($l !== '') return ['ok' => false, 'kind' => 'setup', 'why' => $l];
        if (!function_exists('pmSendOne') || !function_exists('pmFrom') || !defined('PM_SHARED')) return ['ok' => false, 'kind' => 'setup', 'why' => 'the Peak email sender is an older copy'];
        if (!pmConn()['connected']) return ['ok' => false, 'kind' => 'auth', 'why' => 'Peak email is not connected to Microsoft (Outbox, Peak section)'];
        $F = pmFrom(['sendFrom' => PM_SHARED]);   /* always Peak Partnerships, whatever the Outbox's From setting */
        if (strtolower((string) $F['email']) !== PM_SHARED) return ['ok' => false, 'kind' => 'setup', 'why' => 'the sender is not ' . PM_SHARED];
        $x = pmSendOne(['to' => $to, 'subject' => $subject, 'body' => $body], null, $F);
        return !empty($x['ok']) ? ['ok' => true, 'kind' => '', 'why' => ''] : ['ok' => false, 'kind' => (string) ($x['kind'] ?? 'other'), 'why' => mb_substr((string) ($x['why'] ?? 'it did not send'), 0, 200)];
    } catch (Throwable $e) { return ['ok' => false, 'kind' => 'other', 'why' => mb_substr($e->getMessage(), 0, 160)]; }
}
/** up to three tries now when Microsoft says "not now" */
function smGraph(string $to, string $subject, string $body): array {
    $r = ['ok' => false, 'kind' => 'other', 'why' => ''];
    foreach ([0, 1, 2] as $i) {
        if ($i && smEnv('DESK_SM_NOSLEEP') === '') sleep($i);
        $r = smGraphOnce($to, $subject, $body) + ['tries' => $i + 1];
        if ($r['ok'] || $r['kind'] !== 'server') return $r;
    }
    return $r;
}

/** a heads-up to Matthew's Peak Outlook (booking made, calendar trouble): smSend to SM_MATTHEW, queued and retried like any staff email */
function smNotifyMatthew(string $subject, string $body): array {
    $r = smSend(SM_MATTHEW, $subject, $body, ['kind' => 'notify']); if (!empty($r['queued'])) $r['ok'] = true; return $r;
}

/** send one email to Peak staff. $o: 'kind' (cs|adopt|alert|eod|test), 'key' (one queued email per key: a newer one replaces it),
    'on' (what it is for, checked before a queued try: ['t' => 'cs', 'cid'] or ['t' => 'adopt', 'id']).
    Answers ['ok' => bool, 'queued' => bool, 'stage' => words]. Never falls back to another mailbox. */
function smSend(string $to, string $subject, string $body, array $o = []): array {
    $kind = (string) ($o['kind'] ?? 'staff'); $to0 = $to; $to = strtolower(trim($to));
    $f = smEnv('DESK_MAIL_FILE');
    if ($f !== '' && smEnv('DESK_SM_GRAPH') !== '1') { file_put_contents($f, json_encode(['to' => $to0, 'subject' => $subject, 'body' => $body], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); return ['ok' => true, 'queued' => false, 'stage' => 'test file']; }
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || trim($subject) === '') return ['ok' => false, 'queued' => false, 'stage' => 'bad message'];
    $r = smGraph($to, $subject, $body);
    smLog(['t' => 'send', 'kind' => $kind, 'to' => $to, 'subject' => mb_substr($subject, 0, 160), 'ok' => $r['ok'], 'tries' => $r['tries'] ?? 1] + ($r['ok'] ? [] : ['why' => $r['kind'] . ': ' . $r['why']]));
    if ($r['ok']) return ['ok' => true, 'queued' => false, 'stage' => 'sent as ' . PM_SHARED];
    if (in_array($r['kind'], SM_FINAL, true)) {
        smTell('final:' . $r['kind'] . ':' . $to, 'Peak staff email NOT sent and not retried: "' . $subject . '" to ' . $to . '. ' . smWhy($r) . '.', true);
        return ['ok' => false, 'queued' => false, 'stage' => smWhy($r)];
    }
    $now = smNow(); $id = 's' . bin2hex(random_bytes(5));
    smEdit(function (array $Q) use ($id, $to, $subject, $body, $kind, $o, $r, $now) {
        $key = (string) ($o['key'] ?? '');
        if ($key !== '') foreach ($Q as $k => $x) if (($x['key'] ?? '') === $key) { smLog(['t' => 'replaced', 'id' => $k, 'kind' => $x['kind'], 'to' => $x['to']]); unset($Q[$k]); }
        $Q[$id] = ['id' => $id, 'key' => $key, 'kind' => $kind, 'to' => $to, 'subject' => $subject, 'body' => $body, 'on' => is_array($o['on'] ?? null) ? $o['on'] : null,
            'first' => $now, 'tries' => 1, 'next' => $now + SM_WAIT[0] * 60, 'last' => $r['kind'] . ': ' . $r['why']];
        return $Q;
    });
    smTell('fail:' . $r['kind'], 'Peak staff email did not go through Microsoft (Peak Partnerships): "' . $subject . '" to ' . $to . '. ' . smWhy($r)
        . '. It waits and tries again by itself (5, 10, 20, 40 minutes, then hourly, for 24 hours); nothing goes from the Traverse mailbox instead.', false);
    return ['ok' => false, 'queued' => true, 'stage' => 'waiting to try again: ' . smWhy($r)];
}
function smWhy(array $r): string { return function_exists('pmWhyText') ? pmWhyText((string) $r['kind'], (string) $r['why']) : trim($r['kind'] . ': ' . $r['why']); }

/** the queue, under its own lock */
function smEdit(callable $fn) {
    $lk = fopen(DATA_DIR . '/staff-mail.lock', 'c'); if (!$lk) throw new RuntimeException('No staff mail lock.'); flock($lk, LOCK_EX);
    try {
        $Q = json_decode((string) @file_get_contents(DATA_DIR . '/' . SM_QUEUE), true); $Q = is_array($Q) ? $Q : [];
        $B = $fn($Q);
        if (is_array($B)) { $t = DATA_DIR . '/' . SM_QUEUE . '.tmp'; file_put_contents($t, json_encode($B, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); @chmod($t, 0600); rename($t, DATA_DIR . '/' . SM_QUEUE); }
        return $B;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
function smQueue(): array { $Q = json_decode((string) @file_get_contents(DATA_DIR . '/' . SM_QUEUE), true); return is_array($Q) ? $Q : []; }

/** Matthew through J.A.R.V.I.S. ("needs you"): $always skips the once-an-hour-per-reason gap */
function smTell(string $reason, string $text, bool $always): bool {
    $f = DATA_DIR . '/staff-mail-alert.json'; $j = json_decode((string) @file_get_contents($f), true); $j = is_array($j) ? $j : []; $now = smNow();
    if (!$always && $now - (int) ($j[$reason] ?? 0) < SM_ALERT_GAP) { smLog(['t' => 'told', 'reason' => $reason, 'ok' => false, 'why' => 'told within the hour']); return false; }
    $j[$reason] = $now; foreach ($j as $k => $t) if ($t < $now - 7 * 86400) unset($j[$k]); @file_put_contents($f, json_encode($j)); @chmod($f, 0600);
    $ok = false;
    $tool = smEnv('DESK_JV_TOOL') ?: dirname(__DIR__, 3) . '/assistant-private/jvdesk.php';
    if (is_file($tool)) try {
        $php = function_exists('deskPhp') ? deskPhp() : 'php';
        $p = @proc_open([$php, $tool, 'reply', SM_JV_MAIN, 'matthew'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        if (is_resource($p)) { fwrite($pipes[0], $text); fclose($pipes[0]); stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]); $ok = proc_close($p) === 0; }
    } catch (Throwable $e) { error_log('peak staff mail alert: ' . $e->getMessage()); }
    if (!$ok) error_log('peak staff mail (J.A.R.V.I.S. not reached): ' . $text);
    smLog(['t' => 'told', 'reason' => $reason, 'ok' => $ok]);
    return $ok;
}

/** is a queued email still wanted? '' yes, else why not (needs the contracts code: php desk.php staffmail has it) */
function smStill(array $x): string {
    $on = is_array($x['on'] ?? null) ? $x['on'] : null; if (!$on) return '';
    if (!function_exists('ctAll')) return '';
    if ($on['t'] === 'cs') { $c = ctAll()['c'][(string) ($on['cid'] ?? '')] ?? null;
        if (!$c || ctState($c) !== 'countersign') return 'the contract no longer waits on Peak’s countersignature';
        if (strtolower((string) ($c['csWho']['email'] ?? '')) !== $x['to']) return 'the countersigner changed'; return ''; }
    if ($on['t'] === 'adopt') { $a = ctConf()['adopt'] ?? null;
        if (!is_array($a) || ($a['id'] ?? '') !== ($on['id'] ?? '') || ctAdoptState($a) !== 'asked') return 'the adoption link was replaced, used or ran out'; return ''; }
    return '';
}
/** a queued email went: mark it where the desk shows it */
function smDone(array $x): void {
    $on = is_array($x['on'] ?? null) ? $x['on'] : null; if (!$on || !function_exists('dlLock')) return;
    try {
        if ($on['t'] === 'cs') dlLock(function () use ($on) { $A = ctAll(); $cid = (string) $on['cid']; if (isset($A['c'][$cid])) { $A['c'][$cid]['csMail'] = ['ok' => true, 'at' => ctNow(), 'stage' => 'sent on a later try']; ctSave($A); } });
        if ($on['t'] === 'adopt') dlLock(function () use ($on) { $A = ctAll(); if (($A['set']['adopt']['id'] ?? '') === $on['id']) { $A['set']['adopt']['mail'] = ['ok' => true, 'at' => ctNow(), 'stage' => 'sent on a later try']; ctSave($A); } });
    } catch (Throwable $e) { error_log('peak staff mail done: ' . $e->getMessage()); }
}

/** the queued tries that are due (php desk.php staffmail): ['sent', 'waiting', 'gaveup', 'dropped'] */
function smRetry(?int $now = null): array {
    $now ??= smNow(); $out = ['sent' => 0, 'waiting' => 0, 'gaveup' => 0, 'dropped' => 0];
    $run = fopen(DATA_DIR . '/staff-mail-run.lock', 'c'); if (!$run || !flock($run, LOCK_EX | LOCK_NB)) return $out + ['busy' => 1];
    try {
        foreach (smQueue() as $id => $x) {
            if ((int) $x['next'] > $now) { $out['waiting']++; continue; }
            $why = smStill($x);
            if ($why !== '') { smEdit(function (array $Q) use ($id) { unset($Q[$id]); return $Q; }); smLog(['t' => 'dropped', 'id' => $id, 'kind' => $x['kind'], 'to' => $x['to'], 'why' => $why]); $out['dropped']++; continue; }
            $r = smGraph((string) $x['to'], (string) $x['subject'], (string) $x['body']);
            smLog(['t' => 'retry', 'id' => $id, 'kind' => $x['kind'], 'to' => $x['to'], 'subject' => mb_substr((string) $x['subject'], 0, 160), 'ok' => $r['ok'], 'try' => (int) $x['tries'] + 1] + ($r['ok'] ? [] : ['why' => $r['kind'] . ': ' . $r['why']]));
            if ($r['ok']) { smEdit(function (array $Q) use ($id) { unset($Q[$id]); return $Q; }); smDone($x); $out['sent']++; continue; }
            $n = (int) $x['tries'] + 1; $give = in_array($r['kind'], SM_FINAL, true) || $now - (int) $x['first'] >= SM_GIVEUP;
            if ($give) {
                smEdit(function (array $Q) use ($id) { unset($Q[$id]); return $Q; }); $out['gaveup']++;
                smTell('gaveup:' . $id, 'Peak staff email GIVEN UP after ' . $n . ' tries: "' . $x['subject'] . '" to ' . $x['to'] . ' (' . smWhy($r) . '). Nothing went from the Traverse mailbox instead; send it by hand or fix Microsoft and ask me to queue it again.', true);
                continue;
            }
            smEdit(function (array $Q) use ($id, $n, $now, $r) { if (!isset($Q[$id])) return $Q; $Q[$id]['tries'] = $n; $Q[$id]['next'] = $now + (SM_WAIT[$n - 1] ?? 60) * 60; $Q[$id]['last'] = $r['kind'] . ': ' . $r['why']; return $Q; });
            $out['waiting']++;
        }
    } finally { flock($run, LOCK_UN); fclose($run); }
    return $out;
}
/** the 5-minute run (alertsFlush): something queued and due, so start `php desk.php staffmail` in the background (it has the contracts code) */
function smKick(): bool {
    $now = smNow(); $due = false; foreach (smQueue() as $x) if ((int) $x['next'] <= $now) { $due = true; break; }
    if (!$due) return false;
    $desk = __DIR__ . '/desk.php'; if (!is_file($desk) || !function_exists('exec')) return false;
    if (smEnv('DESK_SM_NOKICK') !== '') return false;
    @exec('DESK_DATA=' . escapeshellarg((string) DATA_DIR) . ' ' . escapeshellarg(function_exists('deskPhp') ? deskPhp() : 'php') . ' ' . escapeshellarg($desk) . ' staffmail >> ' . escapeshellarg(DATA_DIR . '/staff-mail-run.log') . ' 2>&1 &');
    return true;
}
