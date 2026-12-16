<?php
/* J.A.R.V.I.S. in every app (2026-12-09, Matthew: "yes add jarvis to the peak homepage for everyone. Add it to every application. Every
 * application should have access to jarvis."): what the restricted session may see and do for one person, loaded by jv.php for
 *   php jv.php <app> look <id> [what]            read only: what the conversation's writer can already see in that app, as they are NOW
 *   php jv.php <app> tool <id> <action> < body    act mode only: one of the writer's own buttons, through the app's own code
 * jv.php has already checked: the conversation is being worked on, $LAST is its last person message, tool only for mode "act".
 * Never here, for anyone: sending email, starting/pausing/restarting email lists, approving or publishing posts, contracts, agreements,
 * payments, proposal money, settings, codes, other people's access, removing anything. Each function returns an array; ['refused' => why]
 * makes jv.php print "REFUSED: why" and exit 3 (the session passes it to Matthew). On the server: jv-tools/jv-look.php beside jv.php. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

/** run one desk action as a person, through the desk's own `php desk.php as` (its refusals hold): [exit code, output] */
function jvDeskAs(string $name, string $action, string $body = '{}'): array {
    $api = rtrim((string) (getenv('JV_PEAK_API') ?: $GLOBALS['SITE'] . '/public_html/peak-desk-28d38d/api'), '/');
    $p = proc_open([PHP_BINARY, 'desk.php', 'as', $name, $action], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pp, $api);
    if (!is_resource($p)) return [1, 'could not run the desk'];
    fwrite($pp[0], $body); fclose($pp[0]); $o = (string) stream_get_contents($pp[1]); fclose($pp[1]); fclose($pp[2]);
    return [proc_close($p), $o];
}
/** the Peak desk account as it is now (accounts.json), or null */
function jvPeakAcct(string $name): ?array {
    foreach ((array) (jread('accounts.json', ['codes' => []])['codes'] ?? []) as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0) return $a;
    return null;
}
const JV_PEAK_QR_READ = ['qrlist', 'qrone'];
const JV_PEAK_QR_TOOL = ['qrlist', 'qrone', 'qrnew', 'qredit', 'qrpause', 'qrresume', 'qrback', 'qrfrom', 'qrstyle'];   /* never qrremove, never qrimg */

function jvLook(string $app, array $TK, array $LAST, string $what): array {
    $who = (string) $LAST['from'];
    if ($app === 'peak') {
        $A = jvPeakAcct($who); if (!$A || (string) $A['name'] === 'Claude Check') return ['refused' => 'no desk account named ' . $who];
        $role = (string) $A['role']; $apps = array_values(array_map('strval', (array) ($A['apps'] ?? [])));
        $o = ['person' => (string) $A['name'], 'role' => $role, 'apps' => $apps, 'note' => 'What this person can see in the Peak apps, read now. Anything else on the desk is not theirs to see.'];
        $want = $what === '' ? ['qr', 'numbers'] : [$what];
        foreach ($want as $w) {
            if ($w === 'qr' || preg_match('/^qr:([A-Za-z0-9_-]{1,40})$/D', $w, $m)) {
                [$rc, $out] = jvDeskAs((string) $A['name'], isset($m[1]) ? 'qrone' : 'qrlist', isset($m[1]) ? json_encode(['id' => $m[1]]) : '{}');
                $o['qr'] = $rc === 0 ? json_decode($out, true) : 'not part of this account';
            } elseif ($w === 'numbers') {
                [$rc, $out] = jvDeskAs((string) $A['name'], 'numbers'); $o['numbers'] = $rc === 0 ? json_decode($out, true) : 'not part of this account';
            } else return ['refused' => 'look: qr, qr:<code id> or numbers'];
        }
        return $o;
    }
    if ($app === 'posts') {
        /* who they are now: their account (by its key), or, for a Peak home sign-in with no account here, the client their sign-in carried */
        $acct = (string) ($LAST['acct'] ?? ''); $codes = (array) (pcJread('accounts.json', ['codes' => []])['codes'] ?? []);
        $A = $acct !== '' ? ($codes[$acct] ?? null) : null;
        $role = $A ? (string) $A['role'] : (string) ($LAST['role'] ?? '');
        $scope = $A ? (in_array($role, PC_SCOPED, true) ? array_values(array_map('strval', (array) ($A['clients'] ?? []))) : null)
                    : (is_array($LAST['scope'] ?? null) ? array_values(array_map('strval', $LAST['scope'])) : []);
        $in = fn(string $c) => pcMine($c) && ($scope === null || in_array($c, $scope, true));
        $S = pcState();
        if ($what !== '') {
            $p = $S['posts'][$what] ?? null; if (!preg_match('/^p[0-9a-f]{10}$/D', $what) || !$p || $p['status'] === 'removed' || !$in((string) $p['client'])) return ['refused' => 'no such post for this person'];
            return ['id' => $p['id'], 'client' => $S['clients'][$p['client']]['name'] ?? $p['client'], 'status' => $p['status'], 'when' => $p['at'] ? pcWall((int) $p['at']) : 'not scheduled',
                'fb' => (string) $p['fb'], 'ig' => (string) $p['ig'], 'li' => (string) ($p['li'] ?? ''), 'pictures' => count((array) $p['images']), 'approvedBy' => $p['approval']['by'] ?? null];
        }
        $o = [];
        foreach ($S['posts'] as $p) { if ($p['status'] === 'removed' || !$in((string) $p['client'])) continue; if ($p['status'] === 'published' && (int) $p['at'] < pcNow() - 14 * 86400) continue;
            $o[] = ['id' => $p['id'], 'client' => $S['clients'][$p['client']]['name'] ?? $p['client'], 'status' => $p['status'], 'when' => $p['at'] ? pcWall((int) $p['at']) : 'not scheduled', 'fb' => mb_substr((string) $p['fb'], 0, 160)]; }
        return ['person' => $who, 'role' => $role, 'viewOnly' => true, 'posts' => array_slice($o, 0, 80)];
    }
    if ($app === 'emails') {
        /* the company the conversation was written in, its automations and newsletters in the workspaces the writer's sign-in had */
        $co = (string) ($TK['pcapp'] ?? ''); $dirs = ['peak' => 'outbox-092b0f', 'sixfold' => 'emails-946ea2', 'traverse' => 'emails-e0c051', 'surge' => 'emails-edef7a'];
        if (!isset($dirs[$co])) return ['refused' => 'this conversation has no Dispatch (emails) app on it'];
        require_once (getenv('JV_AUTO_LIB') ?: $GLOBALS['SITE'] . '/public_html/' . $dirs[$co] . '/auto/lib.php');
        $ws = array_values(array_intersect(array_map('strval', (array) ($LAST['scope'] ?? [])), (array) (obInst()['ws'] ?? [])));
        $o = ['person' => $who, 'role' => (string) ($LAST['role'] ?? ''), 'company' => $co, 'workspaces' => []];
        foreach ($ws as $w) {
            $W = oaWs($w); if (!$W) continue;
            $o['workspaces'][] = ['id' => $w, 'name' => (string) ($W['name'] ?? $w), 'on' => !empty($W['on']), 'automations' => array_map(function ($a) {
                $a = oaAutoDefaults($a);
                return ['id' => (string) ($a['id'] ?? ''), 'name' => (string) ($a['name'] ?? ''), 'state' => (string) ($a['state'] ?? ''), 'paused' => !empty($a['paused']),
                    'blanks' => function_exists('oaBlankCounts') ? array_sum(oaBlankCounts($a)) : null,   /* 14 Dec 2026: the [bracket] blanks still to fill in (the chat's "What blanks still need filling?") */
                    'emails' => array_map(fn($s) => (string) (oaStepCur((array) $s)['subject'] ?? ''), array_values((array) ($a['steps'] ?? [])))];
            }, oaAutos($w))];
        }
        return $o;
    }
    if ($app === 'hire') {
        /* the person's locations and, per location they work in, how many applicants are at each status (counts only, never a name) */
        require_once (getenv('JV_HIRE_LIB') ?: $GLOBALS['SITE'] . '/public_html/hire-d219d7/api/lib.php');
        $pid = (string) ($LAST['acct'] ?? ''); $p = ctype_digit($pid) ? one('SELECT id, name, owner FROM people WHERE id = ? AND active = 1', [(int) $pid]) : null;
        if (!$p || strcasecmp((string) $p['name'], $who) !== 0) return ['refused' => 'no Hiring desk sign-in for ' . $who . ' now'];
        $locs = []; foreach (q('SELECT l.id, l.name, r.role FROM roles r JOIN locations l ON l.id = r.loc_id WHERE r.person_id = ?', [(int) $p['id']])->fetchAll(PDO::FETCH_ASSOC) as $r) { $locs[(int) $r['id']]['name'] = $r['name']; $locs[(int) $r['id']]['roles'][] = $r['role']; }
        foreach ($locs as $id => &$l) { $l['statuses'] = []; foreach (q('SELECT status, COUNT(*) n FROM applicants WHERE loc_id = ? GROUP BY status', [$id])->fetchAll(PDO::FETCH_ASSOC) as $r) $l['statuses'][STATUSES[$r['status']] ?? $r['status']] = (int) $r['n']; } unset($l);
        return ['person' => (string) $p['name'], 'locations' => array_values($locs), 'note' => 'Counts only. Names and details stay on the person\'s own screen.'];
    }
    return ['refused' => 'look: no such app'];
}

function jvTool(string $app, array $TK, array $LAST, string $action, string $body): array {
    $who = (string) $LAST['from'];
    if ($app === 'peak') {
        $A = jvPeakAcct($who); if (!$A || (string) $A['name'] === 'Claude Check') return ['refused' => 'no desk account named ' . $who];
        if ((string) $A['role'] !== 'apps') return ['refused' => 'a desk account works through the desk session, not this tool'];
        if (!in_array($action, JV_PEAK_QR_TOOL, true)) return ['refused' => $action === 'qrremove' ? 'removing a QR code stays with the person (their own tap) or Matthew' : 'the QR maker\'s own buttons only (' . implode(', ', JV_PEAK_QR_TOOL) . ')'];
        if ($body === '' ) $body = '{}'; if (!is_array(json_decode($body, true))) return ['refused' => 'the body must be JSON'];
        [$rc, $out] = jvDeskAs((string) $A['name'], $action, $body);
        if ($rc === 3) return ['refused' => trim(preg_replace('/^REFUSED:\s*/', '', $out))];
        $j = json_decode($out, true); return is_array($j) ? $j : ['ok' => $rc === 0, 'output' => mb_substr($out, 0, 2000)];
    }
    /* the Emails apps' editors and the Hiring desk's people: no act path yet, so their changes go to Matthew with what they asked for */
    return ['refused' => 'J.A.R.V.I.S. has no way to change this app for a person yet: it goes to Matthew'];
}
