<?php
/* Sponsor fulfillment's API (see lib.php). Matthew's one sign-in only (auth.php). Every change is a POST with the X-Fulfill header (a form on
   another site cannot send it). Reads Peak's desk files, never writes them. */
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/auth.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

function out(array $x, int $code = 200): void { http_response_code($code); echo json_encode($x, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit; }
function bad(string $why, int $code = 400): void { out(['ok' => false, 'error' => $why], $code); }

$via = fxSignedIn();
if ($via === null) out(['ok' => false, 'signin' => true, 'error' => 'Sign in on your Traverse home first.', 'url' => '/home-bb5624/signin/?back=' . rawurlencode(FX_PATH . '/')], 401);

$a = (string) ($_GET['a'] ?? '');
$post = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
if ($post && ($_SERVER['HTTP_X_FULFILL'] ?? '') !== '1') bad('Refused.', 403);
$B = $post ? json_decode((string) file_get_contents('php://input'), true) : [];
if (!is_array($B)) $B = [];
$co = (string) ($B['co'] ?? ($_GET['co'] ?? 'peak'));
if (!isset(FX_COMPANIES[$co])) bad('No such company.', 404);

/** the company's sponsors, read from the desk (Peak only for now) */
function sponsorsOf(string $co): array { return $co === 'peak' ? fxPeakSponsors() : []; }
function itemOut(array $C, array $it, int $now): array {
    $w = fxWho($C, $it);
    $note = $it['kind'] === 'auto' ? (FX_EXTRAS[$it['key']][1] ?? (FX_AUTO_NOTE[$it['key']] ?? 'Not built yet.')) : '';
    $t = is_array($it['task'] ?? null) ? $it['task'] : null;
    if ($t) unset($t['n']);
    return ['iid' => $it['iid'], 'key' => $it['key'], 'name' => $it['name'], 'kind' => $it['kind'], 'role' => $it['role'], 'roleName' => FX_ROLES[$it['role']] ?? '', 'due' => $it['due'],
        'status' => $it['status'], 'group' => fxGroup($it), 'late' => fxLate($it, $now), 'who' => $w, 'ownWho' => (string) ($it['who'] ?? ''), 'ownEmail' => (string) ($it['email'] ?? ''),
        'note' => (string) ($it['note'] ?? ''), 'proof' => $it['proof'], 'task' => $t, 'autoNote' => $note];
}
function sponsorSummary(array $C, array $S, array $x, int $now): array {
    $st = fxStatus($S, $x); $n = ['auto' => 0, 'waiting' => 0, 'done' => 0, 'late' => 0];
    foreach ($x['items'] as $it) { $n[fxGroup($it)]++; if (fxLate($it, $now)) $n['late']++; }
    return ['id' => $S['id'], 'company' => $S['company'], 'tier' => (int) $x['tier'], 'tierHow' => (string) ($x['tierHow'] ?? ''), 'counts' => $n, 'status' => $st];
}
function settingsOut(array $s, string $co): array {
    $C = $s['companies'][$co];
    return ['send' => $s['send'], 'roles' => $C['roles'], 'roleNames' => FX_ROLES, 'extras' => $C['extras'], 'extraNames' => array_map(fn($x) => $x[0], FX_EXTRAS), 'tiers' => $C['tiers'], 'matthew' => FX_MATTHEW];
}
function findItem(array &$x, string $iid): ?int { foreach ($x['items'] as $i => $it) if ($it['iid'] === $iid) return $i; return null; }

$now = fxNow();
switch ($a) {
case 'boot':
    $s = fxState(); $L = [];
    foreach (FX_COMPANIES as $k => $c) { $n = count(sponsorsOf($k)); $L[] = ['co' => $k, 'sponsors' => $n] + $c; }
    out(['ok' => true, 'companies' => $L, 'send' => $s['send'], 'via' => $via, 'today' => fxDay($now)]);

case 'list':
    $SP = sponsorsOf($co);
    $r = fxMutate(function (array &$s) use ($co, $SP, $now) {
        $C = &$s['companies'][$co]; $o = [];
        foreach ($SP as $id => $S) { $x = fxEnsure($C, $S); $o[] = sponsorSummary($C, $S, $x, $now); }
        usort($o, fn($p, $q) => strcasecmp($p['company'], $q['company']));
        return $o;
    });
    out(['ok' => true, 'co' => $co, 'name' => FX_COMPANIES[$co]['name'], 'sponsors' => $r, 'send' => fxState()['send']]);

case 'sponsor':
    $id = (string) ($_GET['id'] ?? ''); $SP = sponsorsOf($co); if (!isset($SP[$id])) bad('No such sponsor.', 404); $S = $SP[$id];
    $r = fxMutate(function (array &$s) use ($co, $S, $now) {
        $C = &$s['companies'][$co]; $x = fxEnsure($C, $S);
        $scans = fxJ(fxDir() . '/qr-scans.json', [])[$x['qr']['code']] ?? ['total' => 0, 'days' => []];
        $dest = $x['qr']['dest'] !== '' ? $x['qr']['dest'] : $S['site'];
        return sponsorSummary($C, $S, $x, $now) + ['items' => array_map(fn($it) => itemOut($C, $it, $now), $x['items']), 'drafts' => $x['drafts'], 'site' => $S['site'], 'kind' => $S['kind'],
            'qr' => ['code' => $x['qr']['code'], 'url' => fxBase() . '/q.php?c=' . $x['qr']['code'], 'dest' => $x['qr']['dest'], 'uses' => $dest, 'total' => (int) ($scans['total'] ?? 0),
                'last30' => array_sum(array_filter((array) ($scans['days'] ?? []), fn($k) => $k >= fxDay($now - 30 * 86400), ARRAY_FILTER_USE_KEY))],
            'tiers' => array_map(fn($t) => ['price' => $t['price']], $C['tiers']), 'roleNames' => FX_ROLES];
    });
    out(['ok' => true, 'sponsor' => $r, 'send' => fxState()['send']]);

case 'settings':
    out(['ok' => true, 'settings' => settingsOut(fxState(), $co), 'name' => FX_COMPANIES[$co]['name']]);

case 'log':
    $f = fxDir() . '/dry-run.log'; $L = is_file($f) ? array_slice(file($f, FILE_IGNORE_NEW_LINES) ?: [], -30) : [];
    $m = fxDir() . '/mail.log'; $M = is_file($m) ? array_slice(file($m, FILE_IGNORE_NEW_LINES) ?: [], -30) : [];
    out(['ok' => true, 'dry' => array_reverse(array_map(fn($l) => json_decode($l, true), $L)), 'sent' => array_reverse(array_map(fn($l) => json_decode($l, true), $M))]);

case 'photo':
    $f = (string) ($_GET['f'] ?? ''); if (!preg_match('/^[a-f0-9]{24}\.jpg$/', $f) || !is_file(fxDir() . '/photos/' . $f)) bad('No such photo.', 404);
    header('Content-Type: image/jpeg'); header('Cache-Control: private, max-age=86400'); readfile(fxDir() . '/photos/' . $f); exit;
}

if (!$post) bad('Unknown request.', 404);

/* ---- changes ---- */
if ($a === 'settings.save') {
    $r = fxMutate(function (array &$s) use ($co, $B) {
        $C = &$s['companies'][$co];
        if (isset($B['roles']) && is_array($B['roles'])) foreach (FX_ROLES as $k => $l) if (isset($B['roles'][$k])) {
            $e = strtolower(fxClean($B['roles'][$k]['email'] ?? '', 160)); if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) return 'The email for ' . $l . ' does not look right.';
            $C['roles'][$k] = ['name' => fxClean($B['roles'][$k]['name'] ?? '', 80), 'email' => $e];
        }
        if (isset($B['extras']) && is_array($B['extras'])) foreach (FX_EXTRAS as $k => $x) if (isset($B['extras'][$k])) $C['extras'][$k] = array_values(array_filter(array_map('intval', (array) $B['extras'][$k]), fn($n) => isset($C['tiers'][$n])));
        if (isset($B['tiers']) && is_array($B['tiers'])) foreach ($C['tiers'] as $n => $t) if (isset($B['tiers'][$n]['items']) && is_array($B['tiers'][$n]['items'])) {
            $L = []; foreach ($B['tiers'][$n]['items'] as $i) { if (!is_array($i) || fxClean($i['name'] ?? '') === '') continue; $kind = ($i['kind'] ?? '') === 'auto' ? 'auto' : 'manual';
                $role = fxClean($i['role'] ?? '', 40); if ($kind === 'manual' && !isset(FX_ROLES[$role])) $role = '';
                $L[] = fxI(fxClean($i['key'] ?? '', 40) ?: 'custom', fxClean($i['name'], 160), $kind, $role, max(0, min(365, (int) ($i['due'] ?? 14)))); }
            $C['tiers'][$n]['items'] = $L;
        }
        if (array_key_exists('send', $B)) $s['send'] = !empty($B['send']);
        return true;
    });
    if ($r !== true) bad((string) $r);
    out(['ok' => true, 'settings' => settingsOut(fxState(), $co)]);
}
if ($a === 'mail.test') {
    $s = fxState();
    $r = fxMail($s, FX_MATTHEW, 'Matthew', 'Sponsor fulfillment: test email', "This is a test from Sponsor fulfillment (Traverse). It went only to you.\n\nSending to staff is " . ($s['send'] ? 'ON' : 'OFF (tasks go to the dry-run log)') . ".\n", 'test', true);
    out(['ok' => $r['ok'], 'error' => $r['ok'] ? '' : $r['why'], 'to' => FX_MATTHEW]);
}

/* the rest work on one sponsor */
$id = (string) ($B['id'] ?? ''); $SP = sponsorsOf($co); if (!isset($SP[$id])) bad('No such sponsor.', 404); $S = $SP[$id];
$r = fxMutate(function (array &$s) use ($a, $co, $S, $id, $B, $now) {
    $C = &$s['companies'][$co]; fxEnsure($C, $S); $x = &$C['sponsors'][$id];
    $iid = (string) ($B['iid'] ?? ''); $i = $iid !== '' ? findItem($x, $iid) : null;
    if (in_array($a, ['item.edit', 'item.remove', 'item.done', 'item.reopen', 'item.handoff', 'item.remind'], true) && $i === null) return 'That item is gone. Reload.';
    switch ($a) {
    case 'tier':
        $t = (int) ($B['tier'] ?? 0); if (!isset($C['tiers'][$t])) return 'No such tier.';
        $x['tier'] = $t; $x['tierHow'] = 'set'; fxEnsure($C, $S, !empty($B['rebuild'])); return true;
    case 'term':
        $m = (int) ($B['term'] ?? 0); if ($m < 1 || $m > 120) return 'Months: 1 to 120.'; $x['term'] = $m; return true;
    case 'rebuild':
        fxEnsure($C, $S, true); return true;
    case 'item.add':
        $name = fxClean($B['name'] ?? '', 160); if ($name === '') return 'Give the item a name.';
        $kind = ($B['kind'] ?? '') === 'auto' ? 'auto' : 'manual'; $role = fxClean($B['role'] ?? '', 40); if (!isset(FX_ROLES[$role])) $role = '';
        $it = fxNewItem(fxI('custom', $name, $kind, $role, (int) ($B['dueDays'] ?? 14)), $now);
        if (fxOkDay((string) ($B['due'] ?? ''))) $it['due'] = (string) $B['due'];
        $x['items'][] = $it; return true;
    case 'item.edit':
        $it = &$x['items'][$i];
        if (isset($B['name'])) { $n = fxClean($B['name'], 160); if ($n === '') return 'The name can’t be empty.'; $it['name'] = $n; }
        if (isset($B['due'])) { $d = (string) $B['due']; if ($d !== '' && !fxOkDay($d)) return 'Due date: YYYY-MM-DD.'; $it['due'] = $d; }
        if (isset($B['who'])) $it['who'] = fxClean($B['who'], 80);
        if (isset($B['email'])) { $e = strtolower(fxClean($B['email'], 160)); if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) return 'That email does not look right.'; $it['email'] = $e; }
        if (isset($B['note'])) $it['note'] = fxClean($B['note'], 500);
        if (isset($B['kind']) && $it['status'] !== 'done' && $it['status'] !== 'sent') { $it['kind'] = $B['kind'] === 'auto' ? 'auto' : 'manual'; $it['status'] = $it['kind'] === 'auto' ? 'auto' : 'open'; }
        if (isset($B['role'])) { $ro = fxClean($B['role'], 40); $it['role'] = isset(FX_ROLES[$ro]) ? $ro : ''; }
        return true;
    case 'item.remove':
        array_splice($x['items'], $i, 1); return true;
    case 'item.done':
        $it = &$x['items'][$i]; $it['status'] = 'done';
        $it['proof'] = ['note' => fxClean($B['note'] ?? '', 1000), 'photo' => '', 'at' => $now, 'by' => 'Matthew Sharpe', 'how' => 'marked here']; return true;
    case 'item.reopen':
        $it = &$x['items'][$i]; $it['status'] = $it['kind'] === 'auto' ? 'auto' : (is_array($it['task'] ?? null) && !empty($it['task']['sent']) ? 'sent' : 'open'); $it['proof'] = null; return true;
    case 'item.handoff':
    case 'item.remind':
        $it = &$x['items'][$i]; if ($it['kind'] !== 'manual') return 'Only a manual item is handed off.';
        if ($it['status'] === 'done') return 'That item is done.';
        if ($a === 'item.remind' && $it['status'] !== 'sent') return 'Hand it off first.';
        $who = $a === 'item.remind' ? ['name' => (string) $it['task']['name'], 'email' => (string) $it['task']['to']] : fxWho($C, $it);
        $r = fxHandOff($s, $co, $S['company'], $S['id'], $it, $who, $a === 'item.remind');
        return $r['ok'] ? ['dry' => $r['dry']] : $r['why'];
    case 'qr':
        $d = fxClean($B['dest'] ?? '', 400); if ($d !== '' && !preg_match('#^https?://[^\s<>"]+$#i', $d)) return 'The link must start with https://';
        $x['qr']['dest'] = $d; return true;
    case 'draft.save':
    case 'draft.approve':
    case 'draft.reset':
        $k = (string) ($B['which'] ?? ''); if (!in_array($k, ['website', 'social'], true)) return 'No such draft.';
        $d = &$x['drafts'][$k];
        if ($a === 'draft.reset') { $d = ['text' => fxDraftText($k, $S), 'status' => 'draft', 'by' => '', 'at' => 0]; return true; }
        if ($a === 'draft.save') { $t = trim(str_replace("\r", '', (string) ($B['text'] ?? ''))); if ($t === '') return 'The draft is empty.'; $d = ['text' => mb_substr($t, 0, 3000), 'status' => 'draft', 'by' => '', 'at' => 0]; return true; }
        if (preg_match('/\[[^\]]*\]/', (string) $d['text'])) return 'Fill in the [brackets] first.';
        $d['status'] = 'approved'; $d['by'] = 'Matthew Sharpe'; $d['at'] = $now; return true;
    }
    return 'Unknown request.';
});
if ($r === true) out(['ok' => true]);
if (is_array($r)) out(['ok' => true] + $r);
bad((string) $r);
