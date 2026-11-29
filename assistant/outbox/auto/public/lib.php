<?php
declare(strict_types=1);
/* Outbox automations (29 Nov 2026): Matthew's own retention / member-email product, inside Outbox. Matthew: "we arent replacing peaks patch
 * retention yet but i wanna build it out for us, and then have it available when they want to or if we decide to sell it to someone else."
 *
 * Generic and multi-client: each CLIENT WORKSPACE has its own brand kit, sender name, postal address, sending rules, automations, suppression
 * list, people (from a pluggable connector) and users with roles (owner, editor, approver, viewer). Nothing client-specific is in this code:
 * Peak Pickleball is one workspace (switched OFF), the Demo club is another (made-up people).
 *
 * NOTHING SENDS from this build. The shadow run works out who each automation WOULD email, day by day, and keeps that in shadow/<day>.json.
 * The sender layer (send.php) exists but is disabled: see oaDeliver() for every gate.
 *
 * Where things are (live):
 *   public_html/outbox-092b0f/auto/     index.php (the page), api.php, app.js, app.css, lib.php (this), render.php, send.php, connectors.php,
 *                                       u.php (unsubscribe), a.php (brand images), cli.php (command line only), library.json (templates)
 *   outbox-auto-data/ (0700, beside public_html, never in git)
 *       users.json, sessions.json, tries.json            people who can sign in (besides Matthew's Outbox sign-in) and their roles
 *       ws/<id>/workspace.json                           brand kit, sender, address, rules, connector, sending settings, on/off
 *       ws/<id>/automations.json                         the automations, their steps and word versions, approval record, history
 *       ws/<id>/people.json                              the connector's facts (only what the rules need)
 *       ws/<id>/suppress.json                            who is never emailed: member ids and sha256 of addresses
 *       ws/<id>/ledger.json                              shadow: who would have got which step, by day (for once-only and caps)
 *       ws/<id>/shadow/<Y-m-d>.json                      each day's readout
 *       ws/<id>/assets/                                  the workspace's own logo files (served by a.php)
 *       ws/<id>/log.jsonl                                every change, with who and when */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/lib.php';   /* Outbox: obNow, obRoot, obSignedIn, obTestOk */
require_once __DIR__ . '/render.php';
require_once __DIR__ . '/send.php';
require_once __DIR__ . '/connectors.php';

const OA_PATH = OB_PATH . '/auto';
const OA_ROLES = ['owner', 'editor', 'approver', 'viewer'];
const OA_STATES = ['Draft', 'Shadow', 'Awaiting approval', 'Approved'];   /* Live comes after Approved, once a sender exists */
const OA_KINDS = ['opted-in', 'cold'];

function oaData(): string { $e = obTestOk() ? (string) getenv('OA_DATA') : ''; return $e !== '' ? $e : obRoot() . '/outbox-auto-data'; }
function oaReady(): bool { return is_dir(oaData()); }
function oaSafeId(string $s): bool { return (bool) preg_match('/^[a-z0-9][a-z0-9-]{0,40}$/', $s); }
function oaJ(string $rel, $def) { $s = @file_get_contents(oaData() . '/' . $rel); if ($s === false) return $def; $j = json_decode($s, true); return $j === null ? $def : $j; }
function oaW(string $rel, $v): bool {
    $p = oaData() . '/' . $rel; $d = dirname($p);
    if (!is_dir($d) && !@mkdir($d, 0700, true)) return false;
    $t = $p . '.tmp' . bin2hex(random_bytes(3)); $s = (string) json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if (@file_put_contents($t, $s, LOCK_EX) !== strlen($s)) { @unlink($t); return false; }
    @chmod($t, 0600); return @rename($t, $p);
}
function oaLog(string $ws, array $row): void {
    $f = oaData() . '/ws/' . $ws . '/log.jsonl'; $new = !is_file($f);
    @file_put_contents($f, json_encode($row + ['at' => obNow()], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);
    if ($new) @chmod($f, 0600);
}

/* ================================================================ who is signed in, and what they may do */
/** Matthew's Outbox sign-in makes him the super user (owner of every workspace, and the only one who can switch sending on).
 *  Anyone else signs in here with their own code (users.json keeps only a hash) and sees only the workspaces they hold a role in. */
function oaCookie(): string { return 'oauto'; }
function oaUser(): ?array {
    static $u = false; if ($u !== false) return $u;
    if (obSignedIn()) return $u = ['id' => 'matthew', 'name' => 'Matthew Sharpe', 'super' => true, 'roles' => []];
    $tok = (string) ($_COOKIE[oaCookie()] ?? ''); if ($tok === '' || !oaReady()) return $u = null;
    $ses = oaJ('sessions.json', []); $h = hash('sha256', $tok); $s = $ses[$h] ?? null;
    if (!$s || (int) $s['last'] < obNow() - 30 * OB_DAY) return $u = null;
    if ((int) $s['last'] < obNow() - 3600) { $ses[$h]['last'] = obNow(); oaW('sessions.json', $ses); }
    foreach ((array) oaJ('users.json', ['users' => []])['users'] as $x) if (($x['id'] ?? '') === $s['user'] && empty($x['disabled'])) return $u = ['id' => $x['id'], 'name' => (string) $x['name'], 'super' => false, 'roles' => (array) ($x['roles'] ?? [])];
    return $u = null;
}
function oaRole(?array $u, string $ws): ?string { if (!$u) return null; if (!empty($u['super'])) return 'owner'; $r = $u['roles'][$ws] ?? null; return in_array($r, OA_ROLES, true) ? $r : null; }
/** can: view, edit (words, rules, new automation, shadow on/off), approve, pause, comment, settings, sendswitch */
function oaCan(?array $u, array $W, string $what): bool {
    $r = oaRole($u, (string) $W['id']); if ($r === null) return false;
    return match ($what) {
        'view', 'comment' => true,
        'edit' => in_array($r, ['owner', 'editor'], true),
        'pause' => in_array($r, ['owner', 'editor', 'approver'], true),
        'approve' => $r === 'approver' || ($r === 'owner' && !empty($W['ownerMayApprove'])),
        'settings' => $r === 'owner',
        'sendswitch' => !empty($u['super']),   /* only Matthew: never a client user, whatever their role */
        default => false,
    };
}

/* ================================================================ workspaces */
function oaWsIds(): array { $o = []; foreach (glob(oaData() . '/ws/*/workspace.json') ?: [] as $f) $o[] = basename(dirname($f)); sort($o); return $o; }
function oaWs(string $id): ?array {
    if (!oaSafeId($id)) return null; $w = oaJ('ws/' . $id . '/workspace.json', null); if (!is_array($w)) return null;
    return oaWsDefaults($w + ['id' => $id]);
}
function oaWsDefaults(array $w): array {
    $w['brand'] = (array) ($w['brand'] ?? []) + ['logo' => '', 'logoAlt' => (string) ($w['name'] ?? ''), 'signoff' => '', 'tagline' => '', 'fontHeading' => 'Arial', 'fontBody' => 'Arial'];
    $w['brand']['colors'] = (array) ($w['brand']['colors'] ?? []) + ['accent' => '#0f766e', 'button' => '#0f766e', 'buttonText' => '#ffffff', 'heading' => '#111827', 'text' => '#1f2937', 'bg' => '#f3f4f6'];
    $w['rules'] = (array) ($w['rules'] ?? []) + ['quietFrom' => 20, 'quietTo' => 7, 'capOn' => true, 'capN' => 3, 'capDays' => 7, 'serviceExempt' => true, 'consentForService' => true];
    $w['fallbacks'] = (array) ($w['fallbacks'] ?? []) + ['first_name' => 'there', 'class_time' => 'your booked time', 'plan_name' => 'your plan', 'company' => ''];
    $w['connector'] = (array) ($w['connector'] ?? []) + ['type' => 'csv', 'schedule' => 'off', 'note' => ''];
    $w['sending'] = oaSendDefaults((array) ($w['sending'] ?? []));
    $w += ['name' => $w['id'], 'publicName' => '', 'tz' => 'America/Denver', 'on' => false, 'ownerMayApprove' => false, 'address' => '', 'phone' => '', 'secret' => '', 'samples' => []];
    return $w;
}
function oaWsSave(array $w): bool { $id = (string) $w['id']; $w['updated'] = obNow(); return oaW('ws/' . $id . '/workspace.json', $w); }
/** what the page may see of a workspace: never the unsubscribe secret */
function oaWsPublic(array $w): array { unset($w['secret']); return $w; }
function oaAutos(string $ws): array { return (array) oaJ('ws/' . $ws . '/automations.json', ['automations' => []])['automations']; }
function oaAutosSave(string $ws, array $A): bool { return oaW('ws/' . $ws . '/automations.json', ['automations' => array_values($A)]); }
/** a JSON file that ships with the code: as uploaded it is <name>.json.php, whose first line answers 404 if anyone asks for it */
function oaJsonFile(string $p) { $s = @file_get_contents($p . '.php'); if ($s !== false) $s = substr($s, (int) strpos($s, "\n") + 1); else $s = @file_get_contents($p); return $s === false ? null : json_decode($s, true); }
function oaLibrary(): array { $j = oaJsonFile(__DIR__ . '/library.json'); return is_array($j) ? (array) ($j['templates'] ?? []) : []; }

/* ---- an automation as stored: fill anything missing so old files keep working */
function oaAutoDefaults(array $a): array {
    $a += ['name' => '', 'desc' => '', 'template' => '', 'kind' => 'opted-in', 'state' => 'Draft', 'paused' => false, 'trigger' => ['type' => 'account_created'], 'audience' => [], 'exit' => [], 'once' => 'anchor',
        'dailyMax' => 0, 'compareKey' => '', 'steps' => [], 'hist' => [], 'thread' => [], 'approved' => null, 'sentForApproval' => null, 'created' => 0, 'updated' => 0];
    $a['audience'] = (array) $a['audience'] + ['plans' => 'any', 'excludeTags' => ['staff', 'test'], 'consent' => true];
    if (!in_array($a['kind'], OA_KINDS, true)) $a['kind'] = 'opted-in';
    foreach ($a['steps'] as $i => $s) $a['steps'][$i] = (array) $s + ['id' => 's' . ($i + 1), 'label' => 'Email ' . ($i + 1), 'when' => ['rel' => 'after', 'days' => 1, 'hour' => 9], 'service' => false, 'design' => 'light', 'versions' => []];
    return $a;
}
function oaAutoFind(array $A, string $id): ?int { foreach ($A as $i => $a) if (($a['id'] ?? '') === $id) return $i; return null; }
function oaStepCur(array $s): array { $v = $s['versions']; return $v ? $v[count($v) - 1] : ['v' => 0, 'subject' => '', 'pre' => '', 'blocks' => []]; }

/* ================================================================ dates (each workspace's own time zone) */
function oaTz(array $W): DateTimeZone {   /* kept per zone name: the rules engine asks for it for every person, anchor and step */
    static $Z = []; $k = (string) $W['tz'];
    try { return $Z[$k] ??= new DateTimeZone($k); } catch (Throwable) { return $Z[$k] = new DateTimeZone('America/Denver'); }
}
function oaDay(array $W, ?int $ts = null): string { return (new DateTimeImmutable('@' . ($ts ?? obNow())))->setTimezone(oaTz($W))->format('Y-m-d'); }
/** a connector time ("2026-11-28T18:00:00", local to the workspace, or a number) -> unix time */
function oaTs(array $W, $v): ?int {
    if ($v === null || $v === '') return null; if (is_int($v) || (is_string($v) && ctype_digit($v))) return (int) $v;
    try { return (new DateTimeImmutable((string) $v, oaTz($W)))->getTimestamp(); } catch (Throwable) { return null; }
}
function oaAt(array $W, string $day, int $hour): int { return (new DateTimeImmutable($day . ' ' . sprintf('%02d', max(0, min(23, $hour))) . ':00:00', oaTz($W)))->getTimestamp(); }
function oaAddDays(string $day, int $n): string { return (new DateTimeImmutable($day . ' 12:00:00', new DateTimeZone('UTC')))->modify(($n >= 0 ? '+' : '') . $n . ' days')->format('Y-m-d'); }
/** quiet hours: an email due inside them waits until quietTo (the next morning if it was due in the evening) */
function oaQuiet(array $W, int $ts): int {
    $R = $W['rules']; $from = (int) $R['quietFrom']; $to = (int) $R['quietTo']; if ($from === $to) return $ts;
    $d = (new DateTimeImmutable('@' . $ts))->setTimezone(oaTz($W)); $h = (int) $d->format('G'); $day = $d->format('Y-m-d');
    $inQuiet = $from > $to ? ($h >= $from || $h < $to) : ($h >= $from && $h < $to);
    if (!$inQuiet) return $ts;
    return ($from > $to && $h >= $from) ? oaAt($W, oaAddDays($day, 1), $to) : oaAt($W, $day, $to);
}
function oaMask(string $e): string { $e = trim($e); $p = strpos($e, '@'); if ($p === false || $p < 1) return $e === '' ? '' : '•••'; return mb_substr($e, 0, 1) . '•••' . substr($e, $p); }
function oaEmailHash(string $e): string { return hash('sha256', strtolower(trim($e))); }

/* ================================================================ suppression: any "no" wins */
function oaSup(string $ws): array { $s = oaJ('ws/' . $ws . '/suppress.json', []); return ['ids' => (array) ($s['ids'] ?? []), 'emails' => (array) ($s['emails'] ?? [])]; }
/** false when the list is there but cannot be read (or is not what was saved): the sender then refuses, and nothing is written over it */
function oaSupOk(string $ws): bool {
    $f = oaData() . '/ws/' . $ws . '/suppress.json'; if (!file_exists($f)) return true;   /* nobody on it yet */
    $s = @file_get_contents($f); if ($s === false) return false; $j = json_decode($s, true);
    return is_array($j) && is_array($j['ids'] ?? []) && is_array($j['emails'] ?? []);
}
function oaSupSave(string $ws, array $s): bool { return oaW('ws/' . $ws . '/suppress.json', $s); }
/** add people to the suppression list: ids from a connector, or addresses (kept as sha256 only). Returns how many were new. */
function oaSupAdd(string $ws, array $ids, array $emails, string $why, string $src): int {
    return oaSupEdit($ws, function (array &$s) use ($ids, $emails, $why, $src): int {
        $n = 0; $now = obNow();
        foreach ($ids as $id) { $id = (string) $id; if ($id === '' || isset($s['ids'][$id])) continue; $s['ids'][$id] = ['why' => $why, 'src' => $src, 'at' => $now]; $n++; }
        foreach ($emails as $e) { $e = trim((string) $e); if (!filter_var($e, FILTER_VALIDATE_EMAIL)) continue; $h = oaEmailHash($e); if (isset($s['emails'][$h])) continue; $s['emails'][$h] = ['why' => $why, 'src' => $src, 'at' => $now]; $n++; }
        return $n;
    });
}
/** every change to a suppression list: read, change and save under that workspace's own lock, so an unsubscribe that lands while a connector
 *  run (or another unsubscribe) is saving is never written over. $fn changes the list in place and returns how many it added (0 = no save). */
function oaSupEdit(string $ws, callable $fn): int {
    $d = oaData() . '/ws/' . $ws; if (!is_dir($d) && !@mkdir($d, 0700, true)) return 0;
    $lk = @fopen($d . '/suppress.lock', 'c'); if ($lk) flock($lk, LOCK_EX);
    try {
        if (!oaSupOk($ws)) { oaLog($ws, ['by' => 'Outbox', 'what' => 'the suppression list could not be read: nothing was added and nothing written over it']); return 0; }
        $s = oaSup($ws); $n = (int) $fn($s); if ($n) oaSupSave($ws, $s); return $n;
    }
    finally { if ($lk) { flock($lk, LOCK_UN); fclose($lk); } }
}
function oaSupWhy(array $S, array $p): ?string {
    if (isset($S['ids'][(string) $p['id']])) return (string) $S['ids'][(string) $p['id']]['why'];
    if ((string) ($p['email'] ?? '') !== '' && isset($S['emails'][oaEmailHash((string) $p['email'])])) return (string) $S['emails'][oaEmailHash((string) $p['email'])]['why'];
    return null;
}

/* ================================================================ the rules engine
 * Facts (people.json, the connector interface; see connectors.php oaFactsClean): people with id, email, first_name, email_ok (marketing
 * consent), unsubscribed, tags, plan {name, paid, start}, prev_paid, plan_ended, created, checkins [times], checkins_before, bookings
 * [{cat, start, end, attended}], birth_month. Optional compare: [{p, key, at}] = what another system actually sent (shadow comparison).
 *
 * Each automation has a trigger (gives each person zero or more ANCHORS: a moment that starts it), steps timed from the anchor, an audience
 * (who's in / out), exit rules, a once-rule and a daily cap. For a day, oaEval lists every step that falls due that day, and for each person
 * either "would send" or the first reason they are out. */
function oaAnchors(array $W, array $a, array $p): array {
    $t = (array) $a['trigger']; $o = [];
    switch ((string) ($t['type'] ?? '')) {
        case 'plan_start':
            $pl = (array) ($p['plan'] ?? []); if (!empty($pl['paid']) && ($x = oaTs($W, $pl['start'] ?? null)) && empty($p['prev_paid'])) $o[] = ['at' => $x, 'ctx' => ['plan_name' => (string) ($pl['name'] ?? '')]]; break;
        case 'account_created':
            if ($x = oaTs($W, $p['created'] ?? null)) $o[] = ['at' => $x, 'ctx' => []]; break;
        case 'class_booked': case 'class_attended':
            $cat = strtolower((string) ($t['category'] ?? ''));
            foreach ((array) ($p['bookings'] ?? []) as $b) {
                if ($cat !== '' && !str_contains(strtolower((string) ($b['cat'] ?? '')), $cat)) continue;
                if ($t['type'] === 'class_attended' && ($b['attended'] ?? null) !== true) continue;
                $x = oaTs($W, $t['type'] === 'class_booked' ? ($b['start'] ?? null) : ($b['end'] ?? null)); if (!$x) continue;
                $st = oaTs($W, $b['start'] ?? null);
                $o[] = ['at' => $x, 'ctx' => ['class_time' => $st ? (new DateTimeImmutable('@' . $st))->setTimezone(oaTz($W))->format('g:i a') : '']];
            }
            break;
        case 'checkin':
            $n = max(1, (int) ($t['nth'] ?? 1)); $C = array_values(array_filter(array_map(fn($c) => oaTs($W, $c), (array) ($p['checkins'] ?? []))));
            sort($C); $i = $n - 1 - (int) ($p['checkins_before'] ?? 0);
            if ($i >= 0 && $i < count($C)) $o[] = ['at' => $C[$i], 'ctx' => []]; break;
        case 'birthday':
            $m = (int) ($p['birth_month'] ?? 0); if ($m < 1 || $m > 12) break;
            $y = (int) oaDay($W); foreach ([$y - 1, $y, $y + 1] as $yy) $o[] = ['at' => oaAt($W, sprintf('%04d-%02d-01', $yy, $m), 0), 'ctx' => []]; break;
        case 'job_done':   /* a job finished (a lawn service, an install): one anchor per job */
            foreach ((array) ($p['jobs'] ?? []) as $j) if ($x = oaTs($W, $j['done'] ?? null)) { $no = []; foreach ((array) ($j['no'] ?? []) as $n) $no[(string) ($n['k'] ?? '')] = (string) ($n['why'] ?? 'not sent for this job'); $o[] = ['at' => $x, 'ctx' => ['_no' => $no]]; }
            break;
        case 'monthly':    /* the same day each month, for customers (anyone with a job or a paid plan) */
            if (empty($t['all']) && empty($p['jobs']) && empty(((array) ($p['plan'] ?? []))['paid'] ?? null)) break;
            $dd = max(1, min(28, (int) ($t['day'] ?? 1))); $m0 = new DateTimeImmutable(substr(oaDay($W), 0, 7) . '-01 12:00:00', new DateTimeZone('UTC'));
            foreach ([-1, 0, 1] as $k) $o[] = ['at' => oaAt($W, $m0->modify(($k >= 0 ? '+' : '') . $k . ' month')->format('Y-m-') . sprintf('%02d', $dd), 0), 'ctx' => []];
            break;
        case 'plan_ended':
            if (empty(((array) ($p['plan'] ?? []))['paid'] ?? null) && ($x = oaTs($W, $p['plan_ended'] ?? null))) $o[] = ['at' => $x, 'ctx' => []]; break;
    }
    usort($o, fn($x, $y) => $x['at'] <=> $y['at']); return $o;
}
/** when a step falls due for an anchor (before quiet hours) */
function oaDue(array $W, array $step, int $anchor): int {
    $w = (array) $step['when']; $day = oaDay($W, $anchor); $d = (int) ($w['days'] ?? 0); $h = (int) ($w['hour'] ?? 9);
    if ($h < 0) return $anchor + $d * OB_DAY;   /* "right away" (hour -1): the moment it happens, plus any days */
    return oaAt($W, oaAddDays($day, ($w['rel'] ?? 'after') === 'before' ? -$d : $d), $h);
}
const OA_TRIGGERS = [
    'plan_start' => 'A paid plan starts (not a change between paid plans)', 'account_created' => 'A new account is created', 'class_booked' => 'Books a class',
    'class_attended' => 'Attends a class (checked in)', 'checkin' => 'Checks in', 'birthday' => 'Birthday month', 'plan_ended' => 'A paid plan ends',
    'job_done' => 'A job is finished', 'monthly' => 'The same day each month (customers)'];
const OA_EXITS = ['paid_plan' => 'They start a paid plan', 'booked_class' => 'They book a class'];
/** ledger rows: {a, s, p, anchor, day} */
function oaLedger(string $ws): array { return (array) oaJ('ws/' . $ws . '/ledger.json', ['rows' => []])['rows']; }

/**
 * Who each automation would email on $day. $autos = the automations to run (already filtered by state); $ledger = earlier days' would-sends.
 * Returns rows: {a, s, p, first, email (masked), due, anchor, ok, why, service}. Never sends anything.
 */
function oaEval(array $W, array $autos, array $facts, string $day, array $ledger): array {
    $S = oaSup((string) $W['id']); $R = $W['rules']; $rows = []; $people = (array) ($facts['people'] ?? []);
    $prevDays = array_values(array_filter($ledger, fn($l) => (string) $l['day'] < $day));
    $byP = []; foreach ($prevDays as $l) $byP[(string) $l['p']][] = $l;
    $todayCount = []; $autoCount = [];
    $cand = [];
    foreach ($autos as $a) {
        $a = oaAutoDefaults($a); $exc = array_map('strtolower', (array) $a['audience']['excludeTags']);
        foreach ($people as $p) {
            $A = oaAnchors($W, $a, $p); if (!$A) continue;
            foreach ($A as $an) foreach ($a['steps'] as $si => $st) {
                $due = oaQuiet($W, oaDue($W, $st, $an['at']));
                if (oaDay($W, $due) !== $day) continue;
                $newer = 0; foreach ($A as $x) if ($x['at'] > $an['at'] && $x['at'] <= $due) $newer = $x['at'];
                $cand[] = ['a' => $a, 'si' => $si, 'st' => $st, 'p' => $p, 'anchor' => $an['at'], 'ctx' => $an['ctx'], 'due' => $due, 'newer' => $newer, 'exc' => $exc];
            }
        }
    }
    usort($cand, fn($x, $y) => [$x['due'], (string) $x['a']['id'], (string) $x['p']['id']] <=> [$y['due'], (string) $y['a']['id'], (string) $y['p']['id']]);
    foreach ($cand as $c) {
        $a = $c['a']; $p = $c['p']; $st = $c['st']; $pid = (string) $p['id']; $svc = !empty($st['service']); $why = null;
        $plan = (array) ($p['plan'] ?? []); $paid = !empty($plan['paid']); $planStart = oaTs($W, $plan['start'] ?? null) ?? 0;
        if (trim((string) ($p['email'] ?? '')) === '' || !filter_var(trim((string) $p['email']), FILTER_VALIDATE_EMAIL)) $why = 'no email address';
        elseif (!empty($p['unsubscribed'])) $why = 'unsubscribed (' . ($W['connector']['type'] ?? 'source') . ')';
        elseif (($sw = oaSupWhy($S, $p)) !== null) $why = 'on the suppression list: ' . $sw;
        elseif ($a['kind'] !== 'cold' && !empty($a['audience']['consent']) && (!$svc || !empty($R['consentForService'])) && empty($p['email_ok'])) $why = 'not opted in to marketing email';
        elseif (array_intersect($c['exc'], array_map('strtolower', (array) ($p['tags'] ?? [])))) $why = implode(', ', array_intersect(array_map('strtolower', (array) ($p['tags'] ?? [])), $c['exc'])) . ' account';
        elseif ($a['audience']['plans'] === 'free' && $paid && $a['trigger']['type'] !== 'plan_start') $why = 'on a paid plan';
        elseif ($a['audience']['plans'] === 'paid' && !$paid) $why = 'not on a paid plan';
        if ($why === null && isset($c['ctx']['_no'][(string) $a['compareKey']])) $why = $c['ctx']['_no'][(string) $a['compareKey']];
        if ($why === null) foreach ((array) $a['exit'] as $ex) {
            if ($ex === 'paid_plan' && $paid && $planStart > $c['anchor'] && $a['trigger']['type'] !== 'plan_start') { $why = 'left the flow: started a paid plan'; break; }
            if ($ex === 'booked_class') foreach ((array) ($p['bookings'] ?? []) as $b) if ((oaTs($W, $b['start'] ?? null) ?? 0) > $c['anchor']) { $why = 'left the flow: booked a class'; break 2; }
        }
        if ($why === null && $c['newer'] && !in_array($a['trigger']['type'], ['birthday', 'class_booked', 'monthly', 'job_done'], true)) $why = 'a newer one started for them';
        if ($why === null) {
            $mine = array_values(array_filter($byP[$pid] ?? [], fn($l) => $l['a'] === $a['id']));
            $once = (string) $a['once'];
            if ($once === 'ever' && array_filter($mine, fn($l) => (int) $l['s'] === $c['si'])) $why = 'already got it (once per person)';
            elseif ($once === 'year' && array_filter($mine, fn($l) => (int) $l['s'] === $c['si'] && substr((string) $l['day'], 0, 4) === substr($day, 0, 4))) $why = 'already got it this year';
            elseif (preg_match('/^days:(\d+)$/', $once, $m) && array_filter($mine, fn($l) => (int) $l['s'] === $c['si'] && (string) $l['day'] >= oaAddDays($day, -(int) $m[1]))) $why = 'got it in the last ' . $m[1] . ' days';
            elseif (array_filter($mine, fn($l) => (int) $l['s'] === $c['si'] && (int) $l['anchor'] === $c['anchor'])) $why = 'already got this step';
        }
        if ($why === null && !empty($R['capOn']) && !($svc && !empty($R['serviceExempt']))) {
            $from = oaAddDays($day, -((int) $R['capDays'] - 1));
            $n = count(array_filter($byP[$pid] ?? [], fn($l) => (string) $l['day'] >= $from && empty($l['svc']))) + ($todayCount[$pid] ?? 0);
            if ($n >= (int) $R['capN']) $why = 'over the cap (' . (int) $R['capN'] . ' in ' . (int) $R['capDays'] . ' days)';
        }
        if ($why === null && (int) $a['dailyMax'] > 0 && ($autoCount[$a['id']] ?? 0) >= (int) $a['dailyMax']) $why = 'over this automation\'s daily cap';
        if ($why === null) { if (!($svc && !empty($R['serviceExempt']))) $todayCount[$pid] = ($todayCount[$pid] ?? 0) + 1; $autoCount[$a['id']] = ($autoCount[$a['id']] ?? 0) + 1; }
        $rows[] = ['a' => (string) $a['id'], 's' => $c['si'], 'step' => (string) $st['label'], 'p' => $pid, 'first' => (string) ($p['first_name'] ?? ''), 'email' => oaMask((string) ($p['email'] ?? '')),
            'due' => $c['due'], 'anchor' => $c['anchor'], 'ok' => $why === null, 'why' => $why ?? '', 'svc' => $svc, 'ctx' => array_diff_key($c['ctx'], ['_no' => 1])];
    }
    return $rows;
}
/** the automations a shadow run covers: everything past Draft, not paused */
function oaRunnable(array $A): array { return array_values(array_filter(array_map('oaAutoDefaults', $A), fn($a) => $a['state'] !== 'Draft' && empty($a['paused']))); }
function oaFacts(string $ws): array {
    static $fresh = []; if (!isset($fresh[$ws])) { $fresh[$ws] = 1; $W = oaWs($ws); if ($W && ($W['connector']['type'] ?? '') === 'demo') oaDemoRefresh($W); }
    return (array) oaJ('ws/' . $ws . '/people.json', ['people' => [], 'compare' => [], 'at' => 0, 'source' => '']); }

/** the shadow run for one day: recompute that day from scratch, keep earlier days as they were. Only for a workspace that is ON. */
function oaShadowDay(array $W, string $day): array {
    $ws = (string) $W['id']; $A = oaRunnable(oaAutos($ws)); $F = oaFacts($ws);
    $L = array_values(array_filter(oaLedger($ws), fn($l) => (string) $l['day'] !== $day));
    $rows = oaEval($W, $A, $F, $day, $L);
    foreach ($rows as $r) if ($r['ok']) $L[] = ['a' => $r['a'], 's' => $r['s'], 'p' => $r['p'], 'anchor' => $r['anchor'], 'day' => $day, 'svc' => $r['svc']];
    $keep = oaAddDays($day, -400); $L = array_values(array_filter($L, fn($l) => (string) $l['day'] >= $keep));
    oaW('ws/' . $ws . '/ledger.json', ['rows' => $L]);
    $out = ['day' => $day, 'at' => obNow(), 'factsAt' => (int) ($F['at'] ?? 0), 'source' => (string) ($F['source'] ?? ''), 'rows' => $rows, 'compare' => oaCompare($W, $A, $F, $day, $rows)];
    oaW('ws/' . $ws . '/shadow/' . $day . '.json', $out);
    return $out;
}
/** our would-sends next to what another system (the old sender) actually sent that day, matched by person id */
function oaCompare(array $W, array $A, array $F, string $day, array $rows): array {
    $o = [];
    foreach ($A as $a) {
        $k = (string) ($a['compareKey'] ?? ''); if ($k === '') continue;
        $ours = []; foreach ($rows as $r) if ($r['a'] === $a['id'] && $r['ok']) $ours[$r['p']] = 1;
        $theirs = []; foreach ((array) ($F['compare'] ?? []) as $c) if ((string) ($c['key'] ?? '') === $k && oaDay($W, (int) oaTs($W, $c['at'] ?? null)) === $day) $theirs[(string) $c['p']] = 1;
        $agg = null; if (!$theirs) foreach ((array) ($F['counts'] ?? []) as $x) if ((string) ($x['key'] ?? '') === $k && (string) ($x['day'] ?? '') === $day) $agg = ($agg ?? 0) + (int) ($x['n'] ?? 0);
        if ($agg !== null) { $o[$a['id']] = ['key' => $k, 'both' => null, 'onlyOurs' => null, 'onlyTheirs' => null, 'ours' => count($ours), 'theirsCount' => $agg, 'onlyTheirsWhy' => []]; continue; }
        $o[$a['id']] = ['key' => $k, 'both' => count(array_intersect_key($ours, $theirs)), 'onlyOurs' => count(array_diff_key($ours, $theirs)), 'onlyTheirs' => count(array_diff_key($theirs, $ours)),
            'onlyTheirsWhy' => oaWhyNot($rows, $a['id'], array_keys(array_diff_key($theirs, $ours)))];
    }
    return $o;
}
/** for people the other system emailed and we didn't: our reasons, counted */
function oaWhyNot(array $rows, string $aid, array $pids): array {
    $c = [];
    foreach ($pids as $pid) { $why = 'no trigger seen'; foreach ($rows as $r) if ($r['a'] === $aid && (string) $r['p'] === (string) $pid && !$r['ok']) { $why = $r['why']; break; } $c[$why] = ($c[$why] ?? 0) + 1; }
    arsort($c); return $c;
}
/** "this rule would match N people this week": today and the next 6 days on the facts we hold now, nothing written */
function oaWeek(array $W, array $a, ?array $facts = null): array {
    $ws = (string) $W['id']; $F = $facts ?? oaFacts($ws); $L = oaLedger($ws); $d0 = oaDay($W); $people = []; $sends = 0; $out = [];
    $all = oaRunnable(oaAutos($ws)); $a = oaAutoDefaults($a);
    $others = array_values(array_filter($all, fn($x) => $x['id'] !== $a['id'])); $set = array_merge($others, [$a]);
    for ($i = 0; $i < 7; $i++) {
        $day = oaAddDays($d0, $i); $L = array_values(array_filter($L, fn($l) => (string) $l['day'] !== $day));
        foreach (oaEval($W, $set, $F, $day, $L) as $r) {
            if ($r['ok']) $L[] = ['a' => $r['a'], 's' => $r['s'], 'p' => $r['p'], 'anchor' => $r['anchor'], 'day' => $day, 'svc' => $r['svc']];
            if ($r['a'] !== $a['id']) continue;
            if ($r['ok']) { $people[$r['p']] = 1; $sends++; } else $out[$r['why']] = ($out[$r['why']] ?? 0) + 1;
        }
    }
    arsort($out); return ['people' => count($people), 'sends' => $sends, 'out' => $out, 'from' => $d0, 'to' => oaAddDays($d0, 6)];
}
/** run the shadow for today (and yesterday if it was never run) for every workspace that is on. Nothing sends. */
function oaTick(?string $only = null): array {
    $done = [];
    foreach (oaWsIds() as $id) {
        if ($only !== null && $id !== $only) continue; $W = oaWs($id); if (!$W || empty($W['on'])) continue;
        if (($W['connector']['type'] ?? '') === 'demo') oaDemoRefresh($W);
        $today = oaDay($W); $y = oaAddDays($today, -1);
        if (!is_file(oaData() . '/ws/' . $id . '/shadow/' . $y . '.json')) oaShadowDay($W, $y);
        $r = oaShadowDay($W, $today); $done[$id] = count(array_filter($r['rows'], fn($x) => $x['ok']));
    }
    return $done;
}
/** a shadow day, read (running it first if the workspace is on and it is today or missing) */
function oaShadowRead(array $W, string $day): ?array {
    $f = 'ws/' . $W['id'] . '/shadow/' . $day . '.json'; $s = oaJ($f, null);
    if (!empty($W['on']) && ($day === oaDay($W) && (!$s || (int) $s['at'] < obNow() - 600))) $s = oaShadowDay($W, $day);
    return $s;
}

/* ================================================================ checks before approval */
/** what still blocks approval: [bracket] placeholders, missing subject, missing postal address, unknown merge fields */
function oaBlockers(array $W, array $a): array {
    $o = []; if (str_contains((string) ($a['trigger']['category'] ?? ''), '[')) $o[] = 'Rules: the class category is not set yet.';
    if (trim((string) $W['address']) === '') $o[] = 'The workspace has no postal address (Settings): every email must carry one.';
    foreach ($a['steps'] as $s) {
        $v = oaStepCur($s); $all = $v['subject'] . ' ' . $v['pre']; foreach ((array) $v['blocks'] as $b) $all .= ' ' . implode(' ', array_map('strval', array_filter([$b['v'] ?? '', $b['label'] ?? '', $b['link'] ?? '', $b['alt'] ?? ''], 'is_string')));
        if (trim((string) $v['subject']) === '') $o[] = $s['label'] . ': no subject.';
        if (preg_match_all('/\[[^\]]+\]/', $all, $m)) $o[] = $s['label'] . ': ' . count($m[0]) . ' [bracket' . (count($m[0]) > 1 ? 's' : '') . '] still to fill.';
        if (preg_match_all('/\{([a-z_]+)\}/', $all, $m)) { $bad = array_diff(array_unique($m[1]), array_keys(OA_MERGE)); if ($bad) $o[] = $s['label'] . ': unknown merge field {' . implode('}, {', $bad) . '}.'; }
        if (preg_match('/^DRAFT\b/i', trim((string) $v['subject'])) || stripos($all, 'DRAFT PLACEHOLDER') !== false) $o[] = $s['label'] . ': still marked DRAFT.';
    }
    return $o;
}

/* ================================================================ templates and seeds */
/** a new automation from a library template (or a seed's own definition), every step at version 1 */
function oaFromTemplate(array $t, string $by, array $over = []): array {
    $now = obNow(); $a = array_replace(['id' => '', 'name' => $t['name'], 'desc' => $t['desc'] ?? '', 'template' => $t['key'] ?? '', 'kind' => $t['kind'] ?? 'opted-in', 'state' => 'Draft', 'paused' => false,
        'trigger' => $t['trigger'], 'audience' => $t['audience'] ?? [], 'exit' => $t['exit'] ?? [], 'once' => $t['once'] ?? 'anchor', 'dailyMax' => 0, 'compareKey' => $t['compareKey'] ?? '',
        'created' => $now, 'updated' => $now], array_diff_key($over, ['steps' => 1, 'stepWords' => 1]));
    $steps = [];
    foreach ((array) ($over['steps'] ?? $t['steps']) as $i => $s) {
        $w = (array) (($over['stepWords'] ?? [])[$i] ?? []); $s = array_replace($s, array_intersect_key($w, array_flip(['label', 'when', 'service'])));
        $steps[] = ['id' => (string) $s['id'], 'label' => (string) $s['label'], 'when' => (array) $s['when'], 'service' => !empty($s['service']), 'design' => 'light',
            'versions' => [['v' => 1, 'at' => $now, 'by' => $by, 'subject' => (string) ($w['subject'] ?? $s['subject']), 'pre' => (string) ($w['pre'] ?? $s['pre'] ?? ''), 'blocks' => (array) ($w['blocks'] ?? $s['blocks']), 'note' => (string) ($w['note'] ?? 'from the template')]]];
    }
    $a['steps'] = $steps; $a['hist'] = [['at' => $now, 'by' => $by, 'what' => 'created it from the "' . $t['name'] . '" template']];
    return oaAutoDefaults($a);
}
function oaNewId(array $A, string $base): string { $b = preg_replace('/[^a-z0-9-]+/', '-', strtolower($base)) ?: 'automation'; $b = trim(substr($b, 0, 30), '-'); $id = $b; $n = 2; while (oaAutoFind($A, $id) !== null) $id = $b . '-' . $n++; return $id; }
/** set up a workspace from seed/<name>.json (once: refuses if it exists, unless $force) */
function oaSeed(string $name, bool $force = false): string {
    $seed = oaJsonFile(__DIR__ . '/seed/' . basename($name) . '.json'); if (!is_array($seed)) return 'no seed called ' . $name;
    $w = (array) $seed['workspace']; $id = (string) $w['id']; if (!oaSafeId($id)) return 'bad id';
    if (oaWs($id) && !$force) return 'workspace ' . $id . ' exists already (left as it is)';
    $w['secret'] = bin2hex(random_bytes(24)); $w['created'] = obNow(); oaWsSave(oaWsDefaults($w));
    @mkdir(oaData() . '/ws/' . $id . '/assets', 0700, true); @mkdir(oaData() . '/ws/' . $id . '/shadow', 0700, true);
    foreach ((array) ($seed['assets'] ?? []) as $f) { $src = __DIR__ . '/seed/assets/' . basename((string) $f); if (is_file($src)) { copy($src, oaData() . '/ws/' . $id . '/assets/' . basename((string) $f)); @chmod(oaData() . '/ws/' . $id . '/assets/' . basename((string) $f), 0600); } }
    $lib = []; foreach (oaLibrary() as $t) $lib[$t['key']] = $t; $A = [];
    foreach ((array) $seed['automations'] as $x) {
        $t = $lib[$x['template']] ?? null; if (!$t) continue;
        $a = oaFromTemplate($t, 'Outbox (set-up)', (array) ($x['over'] ?? [])); $a['id'] = oaNewId($A, (string) ($x['id'] ?? $a['name']));
        if (!empty($x['state']) && in_array($x['state'], OA_STATES, true)) { $a['state'] = $x['state']; $a['hist'][] = ['at' => obNow(), 'by' => 'Outbox (set-up)', 'what' => 'set to ' . $x['state'] . ' for the demo']; }
        if ($a['state'] === 'Approved') $a['approved'] = ['at' => obNow(), 'by' => 'Demo Approver', 'versions' => array_map(fn($s) => oaStepCur($s), $a['steps'])];
        if ($a['state'] === 'Awaiting approval') $a['sentForApproval'] = ['at' => obNow(), 'by' => 'Outbox (set-up)'];
        $A[] = $a;
    }
    oaAutosSave($id, $A); oaLog($id, ['by' => 'Outbox (set-up)', 'what' => 'workspace set up from seed ' . $name . ' (' . count($A) . ' automations)']);
    return 'workspace ' . $id . ' set up: ' . count($A) . ' automations';
}
