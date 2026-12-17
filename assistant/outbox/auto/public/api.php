<?php
declare(strict_types=1);
/* Outbox automations API (29 Nov 2026). Matthew's Outbox sign-in, or a workspace user's own code. A POST must carry X-OB: 1.
 * Every action names a workspace (w) and checks the caller's role in it. NOTHING HERE SENDS: there is no send action, "Live" is refused,
 * and the sending switch only records Matthew's choice (and refuses while the sender is not ready). */
require __DIR__ . '/lib.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('X-Robots-Tag: noindex');
function out(array $a): never { echo json_encode($a, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function fail(string $m, int $code = 400, array $more = []): never { http_response_code($code); out(['ok' => false, 'error' => $m] + $more); }
if (!oaReady()) fail('Outbox automations are not set up on the server.', 500);

$action = (string) ($_GET['action'] ?? '');
$isPost = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$now = obNow(); $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $https = ($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off';
/* ---- the Peak home screen's handoff (5 Dec 2026 night; lib.php oaHandoffTake): a plain form POST from the Peak home page carrying a
   one-use, 60-second handoff signed by the Peak desk. A good one becomes a session on Peak (12 hours; 9 Dec: viewer or editor, by its level) and opens the page there;
   anything else changes nothing and says so. No X-OB header here: a form can't send one, and the handoff itself is the proof. */
if ($action === 'handoff') {
    $page = function (int $code, string $msg): never {
        http_response_code($code); header('Content-Type: text/html; charset=utf-8'); header('Referrer-Policy: no-referrer');
        echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Member emails &amp; texts</title>'
            . '<body style="font:16px/1.5 system-ui,sans-serif;max-width:32em;margin:15vh auto;padding:0 20px"><h1 style="font-size:20px">Member emails &amp; texts</h1><p>' . htmlspecialchars($msg) . '</p>'
            . '<p><a href="https://traverseplatforms.com/peak-desk-28d38d/home/">Back to the Peak home screen</a></p></body>'; exit;
    };
    if (!$isPost) $page(405, 'Open this from the Peak home screen.');
    $got = oaHandoffTake((string) ($_POST['h'] ?? ''));   /* 9 Dec 2026: [name, viewer|editor] */
    if ($got === null || !oaWs(OA_HANDOFF_WS)) $page(403, 'This link has run out or was already used. Go back to the Peak home screen and tap Member emails & texts again.');
    [$name, $hrole] = $got;
    $tok = bin2hex(random_bytes(24)); $S = oaJ('sessions.json', []);
    foreach ($S as $k => $s) if ((int) ($s['last'] ?? 0) < $now - 30 * OB_DAY || (isset($s['handoff']) && (int) ($s['at'] ?? 0) < $now - OA_HANDOFF_HOURS * 3600)) unset($S[$k]);
    $S[hash('sha256', $tok)] = ['handoff' => ['name' => $name, 'from' => 'peak-home', 'role' => $hrole], 'at' => $now, 'last' => $now];
    if (!oaW('sessions.json', $S)) $page(500, 'Couldn’t open it right now. Try again.');
    setcookie(oaCookie(), $tok, ['expires' => $now + OA_HANDOFF_HOURS * 3600, 'path' => OA_PATH . '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    oaLog(OA_HANDOFF_WS, ['by' => $name, 'what' => ($hrole === 'viewer' ? 'opened view only' : 'opened as ' . $hrole) . ' from the Peak home screen']);
    header('Cache-Control: no-store'); header('Location: ' . OB_PATH . '/?w=' . OA_HANDOFF_WS . '#/automations', true, 303); exit;   /* 12 Dec 2026: the one Emails page, its Automations tab */
}
/* 14 Dec 2026: a photo upload's body is the photo itself (raw bytes, not JSON); its workspace comes in the address */
$B = $isPost ? (in_array($action, ['upload', 'brandasset'], true) ? ['w' => (string) ($_GET['w'] ?? '')] : (json_decode((string) file_get_contents('php://input'), true) ?: [])) : [];
if ($isPost && ($_SERVER['HTTP_X_OB'] ?? '') !== '1') fail('Bad request.');

/* ---- sign-in for workspace users (Matthew uses Outbox's own). Ten wrong tries in 15 minutes from one place pause it. */
if ($action === 'signin') {
    if (!$isPost) fail('POST required', 405);
    $T = oaJ('tries.json', []); $mine = array_values(array_filter((array) ($T[$ip] ?? []), fn($t) => $t > $now - 900));
    if (count($mine) >= 10) fail('Too many tries. Wait 15 minutes.', 429);
    $code = strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', (string) ($B['code'] ?? ''))); $hit = null;
    if (strlen($code) >= 12) foreach ((array) oaJ('users.json', ['users' => []])['users'] as $u) if (empty($u['disabled']) && password_verify($code, (string) ($u['code'] ?? ''))) { $hit = $u; break; }
    /* Matthew's own Outbox code (5 Dec 2026, Matthew: "saying outbox code doesnt work for me", typed here from the Peak home tile): it signs
       him into Outbox itself, exactly as Outbox's own sign-in does, and Automations then knows him through that (oaUser) */
    if (!$hit && strlen($code) >= 10) {
        /* code.hash is one hash a line since 9 Dec 2026 (Matthew's first, then Claude Check's); the session keeps which line (obOwnLogin) */
        $line = null; foreach (preg_split('/\R/', trim((string) @file_get_contents(obData() . '/code.hash'))) ?: [] as $li => $oh) if ($oh !== '' && password_verify($code, $oh)) { $line = $li; break; }
        if ($line !== null) {
            $tok = bin2hex(random_bytes(24)); $ses = obJ('sessions.json', []);
            $ses[hash('sha256', $tok)] = ['at' => $now, 'last' => $now, 'code' => $line]; obW('sessions.json', $ses);
            setcookie(obCookie(), $tok, ['expires' => $now + 365 * OB_DAY, 'path' => OB_PATH . '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
            out(['ok' => true]);
        }
    }
    if (!$hit) {
        $mine[] = $now; $T[$ip] = $mine;
        foreach ($T as $k => $v) if (!array_filter((array) $v, fn($t) => $t > $now - 900)) unset($T[$k]);   /* places not seen for 15 minutes are dropped (4 Dec 2026): the file only grew */
        oaW('tries.json', $T); fail('That code did not work.', 401);
    }
    $tok = bin2hex(random_bytes(24)); $S = oaJ('sessions.json', []); foreach ($S as $k => $s) if ((int) $s['last'] < $now - 30 * OB_DAY) unset($S[$k]);
    $S[hash('sha256', $tok)] = ['user' => $hit['id'], 'at' => $now, 'last' => $now]; oaW('sessions.json', $S);
    setcookie(oaCookie(), $tok, ['expires' => $now + 30 * OB_DAY, 'path' => OA_PATH . '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    out(['ok' => true]);
}
$U = oaUser(); if (!$U) fail('Sign in first.', 401, ['signin' => true]);
/* See through their eyes (13 Dec 2026, lib.php oaViewAs): on Matthew's own sign-in, X-View-As answers as that Peak person, look only.
   Every POST but the two previews (they draw an email and save nothing) is refused before anything is read or written, the chat too
   (it would ask as them), and signing out; nothing is ever saved, sent, approved or switched as them. */
$VA = oaViewAs($U);
if ($VA !== null) {
    if (isset($VA['error'])) fail((string) $VA['error'], (int) $VA['code'], ['why' => 'viewing']);
    if (!in_array($action, $isPost ? ['preview', 'bpreview'] : ['me', 'state', 'compare', 'shadow', 'daily', 'log', 'tracking'], true))   /* the reads only: the chat, signout and every change are refused */
        fail('You are looking through ' . $VA['name'] . '’s eyes: look only. Exit to do this as yourself.', 409, ['why' => 'viewing']);
    $U = $VA;
}
if ($action === 'signout') {
    if (empty($U['super'])) { $S = oaJ('sessions.json', []); unset($S[hash('sha256', (string) ($_COOKIE[oaCookie()] ?? ''))]); oaW('sessions.json', $S); setcookie(oaCookie(), '', ['expires' => 1, 'path' => OA_PATH . '/']);
        if (obOwnerLib()) ownSignedOut(obOwnerApp(), (string) $U['name']); }   /* 11 Dec 2026: their own "signed out here" mark, so the one sign-in does not open it straight back up */
    out(['ok' => true, 'outbox' => !empty($U['super'])]);
}
$mine = array_values(array_filter(oaWsIds(), fn($id) => oaRole($U, $id) !== null));
if ($action === 'me') out(['ok' => true, 'me' => ['name' => $U['name'], 'super' => !empty($U['super'])], 'workspaces' => array_map(fn($id) => ['id' => $id, 'name' => oaWs($id)['name'], 'on' => !empty(oaWs($id)['on']), 'role' => oaRole($U, $id)], $mine)]);

/* J.A.R.V.I.S. (2026-12-09, Matthew: "Every application should have access to jarvis"): the chat (Outbox's lib.php obJv). Matthew's
   sign-in: his own, sees everyone's. Anyone else: their own; a viewer is ask mode (answers only; any change goes to Matthew), an editor
   act mode (J.A.R.V.I.S. helps within the editor's own buttons; it never approves, sends, starts or pauses anything). Asked before the
   viewer rule below, because asking is not a change to the workspace. */
if (in_array($action, ['jvlist', 'jvsend', 'jvclose', 'jvfile'], true)) {
    $sup = !empty($U['super']); $roles = []; foreach ($mine as $w) $roles[$w] = (string) oaRole($U, $w);
    $view = !$sup && !array_filter($roles, fn($r) => $r !== 'viewer');
    $own = $sup && !empty($U['own']);   /* 12 Dec 2026: the second code is not the owner in the chat either (ask mode, its own conversations) */
    $x = obJv($action, $isPost, $B, $own ? 'Matthew Sharpe' : (string) $U['name'], $own, $own ? ['role' => 'owner'] : ($sup ? ['role' => 'viewer', 'scope' => array_keys($roles), 'mode' => 'ask'] : ['role' => $view ? 'viewer' : implode(',', array_unique($roles)), 'scope' => array_keys($roles), 'mode' => $view ? 'ask' : 'act']));
    if (isset($x['error'])) fail((string) $x['error'], (int) ($x['code'] ?? 400)); out($x);
}
/* J.A.R.V.I.S.'s sign-in brief (14 Dec 2026, Matthew: staff go to J.A.R.V.I.S. first; build jv-chips-brief): 1-3 short lines, read only,
   from the workspaces this sign-in has: the automations waiting for THEIR approval (only where they can approve) and the [bracket] blanks
   still to fill in (only where they can edit or approve: the approver fills them on the side by side). A viewer: nothing. */
if ($action === 'jvbrief') {
    if ($isPost) fail('GET only.', 405);
    $ap = []; $bl = [];
    foreach ($mine as $w) { $W2 = oaWs($w); if (!$W2) continue; $canAp = oaCan($U, $W2, 'approve'); $canEd = $canAp || oaCan($U, $W2, 'edit');
        if (!$canAp && !$canEd) continue;
        foreach (array_map('oaAutoDefaults', oaAutos($w)) as $a) {
            if ($canAp && $a['state'] === 'Awaiting approval') $ap[] = (string) $a['name'];
            if ($canEd && in_array($a['state'], ['Draft', 'Shadow', 'Awaiting approval'], true) && ($n = array_sum(oaBlankCounts($a)))) $bl[(string) $a['name']] = ($bl[(string) $a['name']] ?? 0) + $n;
        } }
    $L = []; $T = []; $two = fn(array $x) => count($x) <= 2 ? ': ' . implode(' and ', $x) : '';
    if ($ap) { $n = count($ap); $L[] = ($n === 1 ? '1 automation is' : $n . ' automations are') . ' waiting for your approval' . $two($ap) . '.'; $T[] = $n === 1 ? '1 automation to approve' : $n . ' automations to approve'; }
    if ($bl) { $n = array_sum($bl); $k = count($bl); $L[] = ($n === 1 ? '1 blank' : $n . ' blanks') . ' still to fill in, ' . ($k === 1 ? 'in ' . array_key_first($bl) : 'across ' . $k . ' automations') . '.'; $T[] = $n === 1 ? '1 blank to fill in' : $n . ' blanks to fill in'; }
    out(['ok' => true, 'lines' => $L, 'tag' => $L ? $T[0] : '', 'role' => !empty($U['super']) ? 'owner' : implode(',', array_unique(array_map(fn($w) => (string) oaRole($U, $w), $mine)))]);
}
$wid = (string) ($isPost ? ($B['w'] ?? '') : ($_GET['w'] ?? '')); $W = in_array($wid, $mine, true) ? oaWs($wid) : null;
if (!$W) fail('No such workspace, or no access to it.', 404);
/* 13 Dec 2026 (review): a change only by POST (with X-OB), so a plain link or picture from another site can't run one (a GET csv took an empty list) */
if (!$isPost && !in_array($action, ['state', 'compare', 'shadow', 'daily', 'log', 'tracking'], true)) fail('POST required', 405);
$need = function (string $what) use ($U, &$W) { if (!oaCan($U, $W, $what)) fail('Your role in this workspace cannot do that.', 403); };
/* a viewer only looks (5 Dec 2026 night, Matthew: "view and read only access"): every POST but the two previews (which draw an email and
   save nothing) is refused before anything is read or written: no comment, edit, approve, pause, settings, switch or Send */
if ($isPost && oaRole($U, $wid) === 'viewer' && !in_array($action, ['preview', 'bpreview'], true) && !(in_array($action, ['brandkit', 'brandasset'], true) && oaCan($U, $W, 'brand'))) fail('This sign-in is view only.', 403);   /* 17 Dec 2026: a viewer named for the brand kit (Tyler) may save it, nothing else */
$by = (string) $U['name'];
$A = array_map('oaAutoDefaults', oaAutos($wid));
$autoIdx = function () use (&$A, $B): int { $i = oaAutoFind($A, (string) ($B['a'] ?? '')); if ($i === null) fail('No such automation.', 404); return $i; };
$hist = function (array &$a, string $what, bool $ap = false) use ($by, $now) { $a['hist'][] = ['at' => $now, 'by' => $by, 'what' => $what, 'ap' => $ap]; $a['updated'] = $now; };
/** a change to the words or the rules of something already sent for approval goes back to Shadow and needs approving again */
$reopen = function (array &$a, string $what) use ($hist) { if (in_array($a['state'], ['Awaiting approval', 'Approved'], true)) { $a['state'] = 'Shadow'; $a['sentForApproval'] = null; $hist($a, $what . ': back to Shadow, it needs approving again'); } else $hist($a, $what); };
/* a note can name the email it is about (10 Dec 2026, the side-by-side Approvals): s = the email's number; its label is kept with the note */
$onStep = function (array $a) use ($B): array { if (!isset($B['s']) || !is_numeric($B['s'])) return []; $k = (int) $B['s']; return isset($a['steps'][$k]) ? ['s' => $k, 'step' => (string) $a['steps'][$k]['label']] : []; };
$save = function () use (&$A, $wid) { if (!oaAutosSave($wid, $A)) fail('Could not save.', 500); };
$cleanBlocks = function ($blocks, bool $full = false): array {
    $o = [];
    foreach (array_slice((array) $blocks, 0, 30) as $b) {
        $t = (string) ($b['t'] ?? '');
        if (in_array($t, OA_BLOCKS_FULL, true)) { $x = oaCleanBlock((array) $b, $full); if (is_string($x)) fail($x); if ($x) $o[] = $x; continue; }   /* full design only (7 Dec 2026) */
        if (!in_array($t, OA_BLOCKS, true)) continue;
        $x = ['t' => $t];
        if ($t === 'text') { $x['v'] = mb_substr((string) ($b['v'] ?? ''), 0, 6000); $x['h'] = !empty($b['h']); }
        if ($t === 'button') { $x['label'] = mb_substr((string) ($b['label'] ?? ''), 0, 80); $x['link'] = mb_substr(trim((string) ($b['link'] ?? '')), 0, 600); if ($x['link'] !== '' && !str_starts_with($x['link'], '[') && !preg_match('#^(https?://|mailto:|tel:)#i', $x['link'])) fail('A button link must start with https://, mailto: or tel: (or be a [placeholder]).'); }
        if ($t === 'image') { $x['src'] = mb_substr((string) ($b['src'] ?? ''), 0, 600); $x['alt'] = mb_substr((string) ($b['alt'] ?? ''), 0, 200); }
        if ($t === 'spacer') $x['size'] = max(8, min(64, (int) ($b['size'] ?? 24)));
        $o[] = $x;
    }
    return $o;
};
/* a version's words from the page: subject, preview text, blocks and (full design only) design, logo and plain text */
$words = function (array $B, bool $trim) use ($cleanBlocks): array {
    $D = oaCleanDesign($B); $f = fn($x) => mb_substr($trim ? trim((string) $x) : (string) $x, 0, 300);
    return ['subject' => $f($B['subject'] ?? ''), 'pre' => $f($B['pre'] ?? ''), 'blocks' => $cleanBlocks($B['blocks'] ?? [], $D !== [])] + $D;
};
$sameWords = fn(array $v, array $cur) => $v['subject'] === $cur['subject'] && $v['pre'] === $cur['pre'] && $v['blocks'] === $cur['blocks'] && array_intersect_key($v, array_flip(['design', 'logo', 'text'])) === array_intersect_key($cur, array_flip(['design', 'logo', 'text']));
$designOf = fn(array $old) => array_intersect_key($old, array_flip(['design', 'logo', 'text']));
$assets = fn() => array_values(array_map('basename', array_filter(glob(oaData() . '/ws/' . $wid . '/assets/*') ?: [], fn($f) => preg_match('/\.(png|jpe?g|gif|webp)$/i', $f))));

if ($action === 'state') {
    $F = oaFacts($wid); $S = oaSup($wid); $today = oaDay($W); $sh = !empty($W['on']) ? oaShadowRead($W, $today) : null;
    $L = []; foreach (oaLedger($wid) as $l) if ((string) $l['day'] >= oaAddDays($today, -29) && ($l['ch'] ?? 'email') !== 'sms') { $L[$l['a']] = ($L[$l['a']] ?? 0) + 1; }
    $autos = []; $WK = oaWeekAll($W, $A, $F);
    foreach ($A as $a) {
        $t = ['would' => 0, 'out' => 0, 'texts' => 0]; foreach ((array) ($sh['rows'] ?? []) as $r) if ($r['a'] === $a['id']) $t[$r['ok'] ? ((($r['ch'] ?? 'email') === 'sms') ? 'texts' : 'would') : 'out']++;
        $autos[] = $a + ['week' => $WK[$a['id']], 'today' => $t, 'd30' => $L[$a['id']] ?? 0, 'blockers' => oaBlockers($W, $a), 'waitBlockers' => oaBlockers($W, $a, false), 'blanks' => (object) oaBlankCounts($a), 'adapter' => oaAdapterFor($W, $a), 'sendBlockers' => oaSendBlockers($W, $a)];
    }
    $blasts = array_map(fn($b) => $b + ['reach' => oaBlastAudience($W, (array) $b['audience'], $F), 'blockers' => oaBlastBlockers($W, $b)], oaBlasts($wid));
    $days = array_map(fn($f) => basename($f, '.json'), glob(oaData() . '/ws/' . $wid . '/shadow/*.json') ?: []); rsort($days);
    out(['ok' => true, 'me' => ['name' => $U['name'], 'super' => !empty($U['super']), 'role' => oaRole($U, $wid), 'can' => array_combine($c = ['edit', 'approve', 'pause', 'comment', 'settings', 'sendswitch', 'brand'], array_map(fn($x) => oaCan($U, $W, $x), $c))],
        'workspaces' => array_map(fn($id) => ['id' => $id, 'name' => oaWs($id)['name'], 'on' => !empty(oaWs($id)['on'])], $mine),
        'ws' => oaWsPublic($W), 'connector' => OA_CONNECTORS[$W['connector']['type']] ?? null, 'connectors' => OA_CONNECTORS, 'automations' => $autos, 'today' => $today, 'now' => $now,
        'library' => array_map(fn($t) => ['key' => $t['key'], 'name' => $t['name'], 'desc' => $t['desc']], oaLibrary()), 'triggers' => OA_TRIGGERS, 'exits' => OA_EXITS, 'merge' => OA_MERGE, 'states' => OA_STATES,
        'facts' => ['people' => count((array) ($F['people'] ?? [])), 'at' => (int) ($F['at'] ?? 0), 'source' => (string) ($F['source'] ?? ''), 'compare' => count((array) ($F['compare'] ?? [])), 'counts' => count((array) ($F['counts'] ?? [])), 'rosterAt' => (int) ($F['rosterAt'] ?? 0)],
        'suppressed' => ['ids' => count($S['ids']), 'emails' => count($S['emails']), 'phones' => count($S['phones']), 'smsIds' => count($S['smsIds'])], 'blasts' => $blasts, 'audWho' => OA_AUD_WHO, 'audVisit' => OA_AUD_VISIT, 'sending' => oaSendView($W, $U), 'assets' => $assets(), 'days' => array_slice($days, 0, 30),
        'users' => array_values(array_map(fn($u) => ['name' => $u['name'], 'role' => $u['roles'][$wid]], array_filter((array) oaJ('users.json', ['users' => []])['users'], fn($u) => isset($u['roles'][$wid])))),
        /* the side-by-side Approvals (10 Dec 2026): ok = this sign-in has it; the team's switch is told to Matthew only */
        'review' => ['ok' => oaReviewOk($U, $wid)] + (!empty($U['super']) && isset(OA_REVIEW_TEAM[$wid]) ? ['team' => OA_REVIEW_TEAM[$wid], 'on' => oaReviewTeamOn($wid), 'by' => (string) (oaReviewTeamConf($wid)['by'] ?? ''), 'at' => (int) (oaReviewTeamConf($wid)['at'] ?? 0), 'mayFlip' => obOwnLogin()] : []),
        /* the brand redraft (14 Dec 2026, brand.php): told to Matthew only, in Settings */
        'brand' => !empty($U['super']) && isset(OA_BRAND_WS[$wid]) ? oaBrandStatus($wid) + ['mayRun' => obOwnLogin()] : null]);
}
/* ---- the side-by-side comparison of one email (10 Dec 2026, peak-email-approve): two versions, each built exactly as Outbox would send it
   (oaMessage, the workspace's first sample person, nothing recorded: tracking is added only at delivery), with its subject and preview
   text. Old = the version last approved, else the first (for an email from Patch, Patch's own words); new = the current one; either can be
   picked (o, n). Matthew always; the team (OA_REVIEW_TEAM) only while Matthew's switch is on. */
if ($action === 'compare') {
    if (!oaReviewOk($U, $wid)) fail('This view is not open to this sign-in yet.', 403);
    $i = oaAutoFind($A, (string) ($_GET['a'] ?? '')); if ($i === null) fail('No such automation.', 404); $a = $A[$i];
    $si = (int) ($_GET['s'] ?? -1); $st = $a['steps'][$si] ?? null; if (!$st) fail('No such email.', 404);
    if (($st['ch'] ?? 'email') === 'sms') fail('That one is a text: texts wait for texting to be set up.', 409);
    $V = array_values((array) $st['versions']); if (!$V) fail('That email has no words yet.', 409);
    $byV = []; foreach ($V as $x) $byV[(int) $x['v']] = $x;
    $apv = isset($a['approved']['versions'][$si]['v']) ? (int) $a['approved']['versions'][$si]['v'] : null; if ($apv !== null && !isset($byV[$apv])) $apv = null;
    $curV = (int) oaStepCur($st)['v']; $firstV = (int) $V[0]['v'];
    $o = (int) ($_GET['o'] ?? 0); $n = (int) ($_GET['n'] ?? 0);
    if (!isset($byV[$o])) $o = $apv ?? $firstV; if (!isset($byV[$n])) $n = $curV;
    $samples = (array) $W['samples']; $p = $samples[0] ?? ['id' => 'sample', 'first_name' => 'Alex', 'email' => 'alex.sample@example.com'];
    $patch = (($a['origin']['src'] ?? '') === 'patch');
    $tag = fn(int $v) => $v === $apv ? 'last approved' : ($v === $firstV ? ($patch ? 'Patch\'s words (the first version)' : 'the first version') : ($v === $curV ? 'current' : ''));
    $one = function (int $v) use ($W, $a, $st, $byV, $p, $wid, $tag, $curV) {
        $x = $byV[$v]; $m = oaMessage($W, $a, $st, $x, $p, ['class_time' => (string) ($p['class_time'] ?? ''), 'plan_name' => (string) ($p['plan_name'] ?? '')], 'a.php?w=' . rawurlencode($wid) . '&f=');
        return ['v' => $v, 'tag' => $tag($v), 'current' => $v === $curV, 'at' => (int) ($x['at'] ?? 0), 'by' => (string) ($x['by'] ?? ''), 'note' => (string) ($x['note'] ?? ''), 'design' => ($x['design'] ?? '') === 'full' ? 'full' : 'light',
            'subject' => $m['subject'], 'pre' => $m['pre'], 'html' => $m['html'], 'text' => $m['text'], 'from' => (string) ($m['headers']['From'] ?? ''), 'to' => (string) ($m['headers']['To'] ?? '')];
    };
    $bl = oaBlockers($W, $a); $lab = (string) $st['label'];
    /* the blanks (14 Dec 2026): the current version's, each once, to fill in right here (api.php fill); and the other emails' counts */
    $blanks = array_map(fn($x) => ['key' => $x['key'], 'kind' => $x['kind'], 'line' => $x['line']], oaBlanks(oaStepCur($st)));
    out(['ok' => true, 'blanks' => $blanks, 'photoBase' => oaBase() . '/', 'blankSteps' => (object) oaBlankCounts($a), 'waitBlockers' => oaBlockers($W, $a, false), 'a' => ['id' => $a['id'], 'name' => $a['name'], 'state' => $a['state'], 'src' => (string) ($a['origin']['src'] ?? '')], 's' => $si, 'label' => $lab, 'name' => $a['name'] . ': ' . $lab,
        'versions' => array_map(fn($x) => ['v' => (int) $x['v'], 'tag' => $tag((int) $x['v']), 'at' => (int) ($x['at'] ?? 0), 'by' => (string) ($x['by'] ?? '')], $V), 'approvedV' => $apv, 'currentV' => $curV,
        'old' => $one($o), 'new' => $one($n), 'person' => (string) ($p['label'] ?? $p['first_name'] ?? ''), 'blockers' => $bl, 'mine' => array_values(array_filter($bl, fn($b) => str_starts_with($b, $lab . ':'))),
        'can' => ['approve' => oaCan($U, $W, 'approve'), 'edit' => oaCan($U, $W, 'edit'), 'comment' => oaCan($U, $W, 'comment')], 'sending' => false]);
}
if ($action === 'shadow') {
    $day = (string) ($_GET['day'] ?? oaDay($W)); if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $day)) fail('Which day?');
    $s = oaShadowRead($W, $day); if (!$s) out(['ok' => true, 'day' => $day, 'none' => true, 'on' => !empty($W['on'])]);
    $rows = array_map(fn($r) => array_intersect_key($r, array_flip(['a', 's', 'step', 'first', 'email', 'due', 'ok', 'why', 'svc', 'ch'])), (array) $s['rows']);
    out(['ok' => true, 'day' => $day, 'at' => (int) $s['at'], 'factsAt' => (int) $s['factsAt'], 'source' => (string) $s['source'], 'rows' => $rows, 'compare' => $s['compare'], 'on' => !empty($W['on'])]);
}
/* the status page (1 Dec 2026): per automation, per day, how many would have gone out; the do-not-contact list by reason; what is still needed */
if ($action === 'daily') {
    $S = oaSup($wid); $why = function (array $m) { $c = []; foreach ($m as $x) { $k = preg_replace('/ \(.*$/', '', (string) ($x['why'] ?? '')); $c[$k] = ($c[$k] ?? 0) + 1; } arsort($c); return $c; };
    $F = oaFacts($wid);
    out(['ok' => true, 'days' => oaDaily($W, max(1, min(30, (int) ($_GET['n'] ?? 14)))), 'sup' => ['ids' => $why($S['ids']), 'emails' => $why($S['emails']), 'phones' => $why($S['phones']), 'smsIds' => $why($S['smsIds'])],
        'checklist' => (array) ($W['checklist'] ?? []), 'facts' => ['people' => count($F['people']), 'consent' => count(array_filter($F['people'], fn($p) => !empty($p['email_ok']) && trim((string) ($p['email'] ?? '')) !== '')), 'at' => (int) ($F['at'] ?? 0), 'rosterAt' => (int) ($F['rosterAt'] ?? 0)]]);
}
if ($action === 'log') { $L = array_slice(@file(oaData() . '/ws/' . $wid . '/log.jsonl', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [], -60); out(['ok' => true, 'log' => array_reverse(array_map(fn($l) => json_decode($l, true), $L))]); }
/* opens and clicks of emails really sent (7 Dec 2026, PK-45; tracking.php): by automation, email, version and link. The shadow never adds to it. */
if ($action === 'tracking') {
    $d = (int) ($_GET['days'] ?? 30); if (!in_array($d, [0, 7, 30, 90], true)) $d = 30;
    $T = oaTrackStats($wid, $d); $names = []; $steps = [];
    foreach ($A as $a) { $names[$a['id']] = (string) $a['name']; foreach ($a['steps'] as $st) $steps[$a['id'] . '|' . $st['id']] = (string) $st['label']; }
    foreach (oaBlasts($wid) as $b) $names['blast-' . $b['id']] = 'Newsletter: ' . $b['name'];
    out(['ok' => true, 'stats' => $T, 'names' => $names, 'steps' => $steps]);
}
/* Peak's newsletters from Posts (16 Dec 2026, Matthew: "can we add the newsletter to the automation section so we can view the metrics?"): each
   issue's counts (posts-nl.php oaPnlIssues; never an address). The same people who see Automations see it; it changes nothing. */
if ($action === 'newsletters') {
    if ($wid !== 'peak') out(['ok' => true, 'issues' => []]);
    define('OA_PNL_WEB_READ', 1); require_once __DIR__ . '/posts-nl.php';
    out(['ok' => true, 'issues' => oaPnlIssues($W), 'now' => $now]);
}
if (!$isPost) fail('Unknown action.', 404);

if ($action === 'preview') {
    $i = $autoIdx(); $a = $A[$i]; $si = (int) ($B['s'] ?? 0); $st = $a['steps'][$si] ?? null; if (!$st) fail('No such email.');
    $v = ['v' => (int) oaStepCur($st)['v']] + $words($B, false);
    $samples = (array) $W['samples']; $p = null; foreach ($samples as $x) if (($x['id'] ?? '') === ($B['sample'] ?? '')) $p = $x; $p ??= $samples[0] ?? ['id' => 'sample', 'first_name' => 'Alex', 'email' => 'alex.sample@example.com'];
    $m = oaMessage($W, $a, $st, $v, $p, ['class_time' => (string) ($p['class_time'] ?? ''), 'plan_name' => (string) ($p['plan_name'] ?? '')], 'a.php?w=' . rawurlencode($wid) . '&f=');
    out(['ok' => true, 'subject' => $m['subject'], 'pre' => $m['pre'], 'html' => $m['html'], 'text' => $m['text'], 'headers' => $m['headers'], 'bytes' => strlen(oaMime($m)), 'track' => oaTrackPlan($W, $m)]);
}
if ($action === 'save') {
    $need('edit'); $i = $autoIdx(); $si = (int) ($B['s'] ?? -1); if (!isset($A[$i]['steps'][$si])) fail('No such email.');
    $st = &$A[$i]['steps'][$si]; $cur = oaStepCur($st);
    $v = ['v' => (int) $cur['v'] + 1, 'at' => $now, 'by' => $by] + $words($B, true) + ['note' => mb_substr(trim((string) ($B['note'] ?? '')), 0, 200)];
    if ($sameWords($v, $cur)) out(['ok' => true, 'same' => true]);
    $st['versions'][] = $v; $label = $st['label']; unset($st);
    $reopen($A[$i], 'changed the words of "' . $label . '" (version ' . $v['v'] . ')'); $save(); oaLog($wid, ['by' => $by, 'what' => 'words saved', 'a' => $A[$i]['id'], 'v' => $v['v']]);
    out(['ok' => true, 'v' => $v['v'], 'state' => $A[$i]['state']]);
}
/* ---- fill in the blanks (14 Dec 2026, Matthew: "Give cammie the option to fill in the blanks right then an there"): the [bracket] blanks
   of one email's current version, from the side by side. A new version (only the blanks change; lib.php oaBlanksFill). It does NOT send an
   automation that waits for approval back to Shadow: that is the version being approved, with its blanks filled. Anyone who can edit. */
if ($action === 'fill') {
    $need('edit'); $i = $autoIdx(); $si = (int) ($B['s'] ?? -1); $st = $A[$i]['steps'][$si] ?? null;
    if (!$st || ($st['ch'] ?? 'email') === 'sms') fail('No such email.');
    $cur = oaStepCur($st); if (isset($B['v']) && (int) $B['v'] !== (int) $cur['v']) fail('This email changed since you opened it. Open it again.', 409);
    $r = oaBlanksFill($cur, (array) ($B['fills'] ?? []), array_values((array) ($B['leave'] ?? [])));
    if (isset($r['error'])) fail((string) $r['error']);
    $nv = $r['v']; $what = ($r['filled'] ? 'filled ' . $r['filled'] . ' blank' . ($r['filled'] === 1 ? '' : 's') : '') . ($r['filled'] && $r['left'] ? ', ' : '') . ($r['left'] ? 'left ' . $r['left'] . ' line' . ($r['left'] === 1 ? '' : 's') . ' out' : '');
    $v = ['v' => (int) $cur['v'] + 1, 'at' => $now, 'by' => $by, 'subject' => (string) $nv['subject'], 'pre' => (string) $nv['pre'], 'blocks' => $nv['blocks']] + $designOf($nv) + ['note' => $what, 'fill' => true]
        + (isset($cur['brand']) ? ['brand' => $cur['brand']] : []);   /* still on the same brand guide: filling a blank is not a redraft */
    $A[$i]['steps'][$si]['versions'][] = $v; $label = (string) $st['label']; $left = array_sum(oaBlankCounts($A[$i]));
    $msg = $what . ' in "' . $label . '" (version ' . $v['v'] . ')';
    if ($A[$i]['state'] === 'Approved') $reopen($A[$i], $msg);
    else $hist($A[$i], $msg . ($A[$i]['state'] === 'Awaiting approval' ? ': still waiting for approval' : ''));
    $save(); oaLog($wid, ['by' => $by, 'what' => 'blanks filled', 'a' => $A[$i]['id'], 'v' => $v['v']]);
    out(['ok' => true, 'v' => $v['v'], 'state' => $A[$i]['state'], 'filled' => $r['filled'], 'left' => $r['left'], 'blanksLeft' => $left]);
}
/* ---- a photo for a photo blank (14 Dec 2026, Matthew: "Do what you think is best"): Cammie's own photo from her phone or computer, instead of
   a web address she would have to find. Anyone who can edit (a viewer was refused above). The body is the photo (10 MB at most), checked by
   its content, made a JPEG of at most 1200 px with no metadata (lib.php oaPhotoStore) and kept under a random name; the answer is its public
   address, which the page puts in the blank's box. Nothing else changes until Save the blanks. 30 tries an hour a person. */
if ($action === 'upload') {
    $need('edit');
    $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > OA_PHOTO_MAX_BYTES) fail('That photo is too big (10 MB at most).', 413);
    if (oaPhotoRate($wid . '|' . $U['id'], 1) < 1) fail('That is a lot of photos for one hour. Wait a while and try again.', 429);
    $raw = (string) file_get_contents('php://input', false, null, 0, OA_PHOTO_MAX_BYTES + 1);
    @ini_set('memory_limit', '768M');
    $r = oaPhotoStore($wid, $raw); unset($raw);
    if (isset($r['error'])) fail((string) $r['error'], (int) $r['code']);
    oaLog($wid, ['by' => $by, 'what' => 'photo uploaded', 'file' => $r['file'], 'px' => $r['w'] . 'x' . $r['h'], 'bytes' => $r['bytes'], 'in' => $len]);
    out(['ok' => true, 'url' => $r['url'], 'thumb' => 'a.php?w=' . rawurlencode($wid) . '&p=' . rawurlencode($r['file']), 'w' => $r['w'], 'h' => $r['h']]);
}
if ($action === 'restore') {
    $need('edit'); $i = $autoIdx(); $si = (int) ($B['s'] ?? -1); if (!isset($A[$i]['steps'][$si])) fail('No such email.');
    $old = null; foreach ($A[$i]['steps'][$si]['versions'] as $x) if ((int) $x['v'] === (int) ($B['v'] ?? 0)) $old = $x; if (!$old) fail('No such version.');
    $n = (int) oaStepCur($A[$i]['steps'][$si])['v'] + 1;
    $A[$i]['steps'][$si]['versions'][] = ['v' => $n, 'at' => $now, 'by' => $by, 'subject' => $old['subject'], 'pre' => $old['pre'], 'blocks' => $old['blocks']] + $designOf($old) + ['note' => 'put back version ' . $old['v']];
    $reopen($A[$i], 'put back version ' . $old['v'] . ' of "' . $A[$i]['steps'][$si]['label'] . '"'); $save(); out(['ok' => true, 'v' => $n]);
}
if ($action === 'rules') {
    $need('edit'); $i = $autoIdx(); $a = $A[$i]; $r = (array) ($B['rules'] ?? []);
    $t = (array) ($r['trigger'] ?? $a['trigger']); if (!isset(OA_TRIGGERS[$t['type'] ?? ''])) fail('Which trigger?');
    $trig = ['type' => $t['type']]; if (in_array($t['type'], ['class_booked', 'class_attended'], true)) $trig['category'] = mb_substr(trim((string) ($t['category'] ?? '')), 0, 60); if ($t['type'] === 'checkin') $trig['nth'] = max(1, min(100, (int) ($t['nth'] ?? 1))); if ($t['type'] === 'monthly') { $trig['day'] = max(1, min(28, (int) ($t['day'] ?? 1))); if (!empty($t['all'])) $trig['all'] = true; }
    if ($t['type'] === 'plan_start') { foreach (['plan', 'planNot'] as $k) { $x = mb_substr(trim((string) ($t[$k] ?? '')), 0, 80); if ($x !== '' && @preg_match('/' . str_replace('/', '\/', $x) . '/i', '') === false) fail('That plan pattern is not readable: ' . $x); if ($x !== '') $trig[$k] = $x; } if (!empty($t['changes'])) $trig['changes'] = true; }
    if ($t['type'] === 'birthday' && !empty($t['spread'])) $trig['spread'] = true;
    if ($t['type'] === 'sms_in') $trig['keyword'] = mb_substr(trim((string) ($t['keyword'] ?? '')), 0, 20);
    $pat = function ($v, string $what) { $x = mb_substr(trim((string) $v), 0, 120); if ($x !== '' && @preg_match('/' . str_replace('/', '\/', $x) . '/i', '') === false) fail('That ' . $what . ' pattern is not readable: ' . $x); return $x; };
    if (in_array($t['type'], ['class_booked', 'class_attended'], true) && ($x = $pat($t['name'] ?? '', 'class name')) !== '') $trig['name'] = $x;
    if ($t['type'] === 'class_attended' && !empty($t['fromCheckin'])) $trig['fromCheckin'] = true;
    if ($t['type'] === 'plan_start') { if (!empty($t['unpaid'])) $trig['unpaid'] = true; if (!empty($t['newAccount'])) $trig['newAccount'] = true; }
    /* Cammie's journeys (5 Dec 2026): the settings the rules form has no box for stay as they are while the trigger's type is unchanged */
    if (($a['trigger']['type'] ?? '') === $t['type']) foreach (['gap', 'offer'] as $k) if (isset($a['trigger'][$k]) && !isset($trig[$k])) $trig[$k] = $a['trigger'][$k];
    $au = (array) ($r['audience'] ?? $a['audience']); $plans = in_array($au['plans'] ?? '', ['any', 'free', 'paid'], true) ? $au['plans'] : 'any';
    $tags = array_values(array_filter(array_map(fn($x) => strtolower(trim((string) $x)), array_slice((array) ($au['excludeTags'] ?? []), 0, 10))));
    $once = (string) ($r['once'] ?? $a['once']); if (!preg_match('/^(anchor|ever|year|days:\d{1,3})$/', $once)) fail('Once per what?');
    $kind = (string) ($r['kind'] ?? $a['kind']); if (!in_array($kind, OA_KINDS, true)) fail('Opted-in or cold?');
    $purpose = (string) ($r['purpose'] ?? $a['purpose']); if (!in_array($purpose, OA_PURPOSES, true)) fail('Service or promotional?');
    if ($kind === 'cold' && $W['sending']['coldAdapter'] === 'ses') fail('Cold outreach can never use Amazon SES.');
    $steps = $a['steps'];
    foreach ((array) ($r['steps'] ?? []) as $k => $x) if (isset($steps[$k])) {
        $steps[$k]['when'] = ['rel' => ($x['when']['rel'] ?? '') === 'before' ? 'before' : 'after', 'days' => max(0, min(400, (int) ($x['when']['days'] ?? 0))), 'hour' => max(-1, min(23, (int) ($x['when']['hour'] ?? 9)))];
        if ($steps[$k]['when']['hour'] < 0 && ($hh = max(0, min(72, (int) ($x['when']['hours'] ?? 0)))) > 0) $steps[$k]['when']['hours'] = $hh;
        if ($steps[$k]['when']['hour'] < 0 && ($mm = max(0, min(1440, (int) ($x['when']['minutes'] ?? 0)))) > 0) $steps[$k]['when']['minutes'] = $mm;   /* Patch's "wait 20 minutes" */
        $steps[$k]['service'] = !empty($x['service']); if (isset($x['label']) && trim((string) $x['label']) !== '') $steps[$k]['label'] = mb_substr(trim((string) $x['label']), 0, 60);
    }
    $new = array_replace($a, ['name' => mb_substr(trim((string) ($r['name'] ?? $a['name'])), 0, 80) ?: $a['name'], 'desc' => mb_substr(trim((string) ($r['desc'] ?? $a['desc'])), 0, 220), 'kind' => $kind, 'purpose' => $purpose, 'trigger' => $trig,
        'audience' => ['plans' => $plans, 'excludeTags' => $tags, 'consent' => !empty($au['consent']), 'planHas' => $pat($au['planHas'] ?? '', 'plan name'), 'planNot' => $pat($au['planNot'] ?? '', 'plan name'), 'hasPlan' => !empty($au['hasPlan'])]
            + array_intersect_key((array) $a['audience'], ['nonMember' => 1, 'noClass' => 1, 'planDays' => 1]), 'exit' => array_values(array_intersect((array) ($r['exit'] ?? $a['exit']), array_keys(OA_EXITS))), 'once' => $once,
        'dailyMax' => max(0, min(100000, (int) ($r['dailyMax'] ?? $a['dailyMax']))), 'steps' => $steps]);
    if (!empty($B['dry'])) out(['ok' => true, 'week' => oaWeek($W, $new)]);   /* "would match N people this week", before saving */
    $A[$i] = $new; $reopen($A[$i], 'changed the rules'); $save(); oaLog($wid, ['by' => $by, 'what' => 'rules saved', 'a' => $a['id']]);
    out(['ok' => true, 'week' => oaWeek($W, $A[$i]), 'state' => $A[$i]['state']]);
}
if ($action === 'state-to') {
    $i = $autoIdx(); $a = &$A[$i]; $to = (string) ($B['to'] ?? ''); $from = $a['state']; $note = trim((string) ($B['note'] ?? ''));
    if ($to === 'Live') fail('Automations cannot go Live in this build (only Peak\'s newsletters from Posts send). Nothing sends.', 409, ['why' => oaSendBlockers($W, array_replace($a, ['state' => 'Live']))]);
    $ok = [['Draft', 'Shadow', 'edit'], ['Shadow', 'Draft', 'edit'], ['Shadow', 'Awaiting approval', 'edit'], ['Awaiting approval', 'Approved', 'approve'], ['Awaiting approval', 'Shadow', 'approve'], ['Approved', 'Shadow', 'edit'], ['Awaiting approval', 'Draft', 'edit']];
    $rule = null; foreach ($ok as $x) if ($x[0] === $from && $x[1] === $to) $rule = $x; if (!$rule) fail('It cannot go from ' . $from . ' to ' . $to . '.', 409);
    $need($rule[2]);
    /* 14 Dec 2026: blanks may go for approval (the approver fills them in on the side by side); they still stop Approve */
    if ($to === 'Awaiting approval') { $bl = oaBlockers($W, $a, false); if ($bl) fail('Not yet: ' . $bl[0], 409, ['blockers' => $bl]); }
    if ($to === 'Approved') { $bl = oaBlockers($W, $a); $nb = array_sum(oaBlankCounts($a));
        if ($bl) fail($nb && !oaBlockers($W, $a, false) ? 'Not yet: fill in the ' . $nb . ' blank' . ($nb === 1 ? '' : 's') . ' first.' : 'Not yet: ' . $bl[0], 409, ['blockers' => $bl]); }
    if ($from === 'Awaiting approval' && $to === 'Shadow' && $note === '') fail('Say what to change in a comment.');
    $a['state'] = $to;
    if ($to === 'Awaiting approval') { $a['sentForApproval'] = ['at' => $now, 'by' => $by]; $hist($a, 'sent it for approval'); }
    elseif ($to === 'Approved') { $a['approved'] = ['at' => $now, 'by' => $by, 'versions' => array_map(fn($s) => oaStepCur($s), $a['steps'])]; $hist($a, 'approved it', true); }
    elseif ($from === 'Awaiting approval' && $to === 'Shadow') { $hist($a, 'asked for changes'); }
    else $hist($a, $to === 'Shadow' ? 'started the shadow run (works out who it would email; sends nothing)' : 'moved it to ' . $to);
    if ($note !== '') $a['thread'][] = ['at' => $now, 'by' => $by, 'text' => mb_substr($note, 0, 2000)] + $onStep($a);
    unset($a); $save(); oaLog($wid, ['by' => $by, 'what' => "$from -> $to", 'a' => $A[$i]['id']]);
    out(['ok' => true, 'state' => $to]);
}
if ($action === 'pause') { $need('pause'); $i = $autoIdx(); $A[$i]['paused'] = !empty($B['paused']); $hist($A[$i], $A[$i]['paused'] ? 'paused it' : 'resumed it'); $save(); out(['ok' => true, 'paused' => $A[$i]['paused']]); }
if ($action === 'comment') { $need('comment'); $i = $autoIdx(); $t = trim((string) ($B['text'] ?? '')); if ($t === '') fail('Write something first.'); $A[$i]['thread'][] = ['at' => $now, 'by' => $by, 'text' => mb_substr($t, 0, 2000)] + $onStep($A[$i]); $save(); out(['ok' => true]); }
if ($action === 'create') {
    $need('edit'); $t = null; foreach (oaLibrary() as $x) if ($x['key'] === ($B['template'] ?? '')) $t = $x; if (!$t) fail('Which template?');
    $a = oaFromTemplate($t, $by, ['name' => mb_substr(trim((string) ($B['name'] ?? '')), 0, 80) ?: $t['name']]); $a['id'] = oaNewId($A, $a['name']); $A[] = $a; $save();
    oaLog($wid, ['by' => $by, 'what' => 'new automation from ' . $t['key'], 'a' => $a['id']]); out(['ok' => true, 'id' => $a['id']]);
}
if ($action === 'remove') {
    $need('edit'); $i = $autoIdx(); if ($A[$i]['state'] !== 'Draft') fail('Only a Draft can be removed. Move it back to Draft first.', 409);
    $old = $A[$i]; array_splice($A, $i, 1); $save(); oaW('ws/' . $wid . '/removed/' . $old['id'] . '-' . $now . '.json', $old); oaLog($wid, ['by' => $by, 'what' => 'removed (kept a copy)', 'a' => $old['id']]); out(['ok' => true]);
}
/* the brand kit's fields (settings, and brandkit for the named editors: 17 Dec 2026) */
$brandApply = function (array $w, array $b) use ($assets): array {
    foreach (['logoAlt' => 80, 'signoff' => 120, 'tagline' => 120, 'fontHeading' => 40, 'fontBody' => 40] as $k => $n) if (isset($b[$k])) $w['brand'][$k] = mb_substr(trim((string) $b[$k]), 0, $n);
    foreach (['logo' => 'logo', 'taglineImg' => 'tagline image'] as $k => $l) if (isset($b[$k])) { if ((string) $b[$k] !== '' && !in_array((string) $b[$k], $assets(), true)) fail('That ' . $l . ' file is not in this workspace.'); $w['brand'][$k] = (string) $b[$k]; }
    foreach ((array) ($b['colors'] ?? []) as $k => $v) { if (!isset($w['brand']['colors'][$k])) continue; if (!oaHex((string) $v)) fail('Colours are #RRGGBB.'); $w['brand']['colors'][$k] = strtoupper((string) $v); }
    if (oaContrast($w['brand']['colors']['button'], $w['brand']['colors']['buttonText']) < 4.5) fail('The button text fails the contrast check on the button colour (needs 4.5:1, has ' . oaContrast($w['brand']['colors']['button'], $w['brand']['colors']['buttonText']) . ').');
    return $w;
};
if ($action === 'brandkit') {
    $need('brand'); $b = (array) ($B['brand'] ?? []); if (!$b) fail('Nothing to save.');
    $w = $brandApply($W, $b);
    if (!oaWsSave($w)) fail('Could not save.', 500); oaLog($wid, ['by' => $by, 'what' => 'brand kit saved: ' . implode(', ', array_keys($b))]); out(['ok' => true]);
}
/* a logo file for the brand kit (17 Dec 2026): the image itself as the body (PNG, JPEG or WebP, 5 MB at most), its name in ?name=; kept in
   the workspace's assets as a clean name (letters, digits, dashes), never over an existing file. */
if ($action === 'brandasset') {
    $need('brand');
    $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0); if ($len > 5 * 1024 * 1024) fail('That file is too big (5 MB at most).', 413);
    $raw = (string) file_get_contents('php://input', false, null, 0, 5 * 1024 * 1024 + 1); if (strlen($raw) > 5 * 1024 * 1024) fail('That file is too big (5 MB at most).', 413);
    $info = @getimagesizefromstring($raw); $X = [IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($X[$info[2]])) fail('That is not a PNG, JPEG or WebP picture.', 415);
    $base = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower(pathinfo((string) ($_GET['name'] ?? 'logo'), PATHINFO_FILENAME))), '-'); $base = substr($base !== '' ? $base : 'logo', 0, 60);
    $dir = oaData() . '/ws/' . $wid . '/assets'; if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $f = $base . '.' . $X[$info[2]]; for ($i = 2; is_file($dir . '/' . $f); $i++) $f = $base . '-' . $i . '.' . $X[$info[2]];
    if (file_put_contents($dir . '/' . $f, $raw, LOCK_EX) === false) fail('Could not save.', 500);
    oaLog($wid, ['by' => $by, 'what' => 'logo file added: ' . $f, 'px' => $info[0] . 'x' . $info[1], 'bytes' => strlen($raw)]); out(['ok' => true, 'file' => $f]);
}
if ($action === 'settings') {
    $need('settings'); $s = (array) ($B['settings'] ?? []); $w = $W;
    foreach (['name' => 80, 'publicName' => 80, 'address' => 200, 'phone' => 40] as $k => $n) if (isset($s[$k])) $w[$k] = mb_substr(trim((string) $s[$k]), 0, $n);
    if (isset($s['tz'])) { try { new DateTimeZone((string) $s['tz']); $w['tz'] = (string) $s['tz']; } catch (Throwable) { fail('Unknown time zone.'); } }
    if (isset($s['brand'])) $w = $brandApply($w, (array) $s['brand']);
    if (isset($s['rules'])) { $r = (array) $s['rules']; foreach (['quietFrom' => [0, 23], 'quietTo' => [0, 23], 'capN' => [1, 50], 'capDays' => [1, 60]] as $k => [$lo, $hi]) if (isset($r[$k])) $w['rules'][$k] = max($lo, min($hi, (int) $r[$k])); foreach (['capOn', 'serviceExempt'] as $k) if (isset($r[$k])) $w['rules'][$k] = !empty($r[$k]); }
    if (isset($s['fallbacks'])) foreach (array_keys(OA_MERGE) as $k) if (isset($s['fallbacks'][$k])) $w['fallbacks'][$k] = mb_substr(trim((string) $s['fallbacks'][$k]), 0, 40);
    if (isset($s['ownerMayApprove'])) $w['ownerMayApprove'] = !empty($s['ownerMayApprove']);
    if (isset($s['sending'])) {
        $x = (array) $s['sending']; foreach (['fromName' => 80, 'fromEmail' => 160, 'replyTo' => 160, 'domain' => 120, 'mailFrom' => 120, 'region' => 20, 'configurationSet' => 64, 'mailbox' => 160, 'coldMailbox' => 160] as $k => $n) if (isset($x[$k])) $w['sending'][$k] = mb_substr(trim((string) $x[$k]), 0, $n);
        foreach (['fromEmail', 'replyTo', 'mailbox', 'coldMailbox'] as $k) if ($w['sending'][$k] !== '' && !filter_var($w['sending'][$k], FILTER_VALIDATE_EMAIL)) fail('That is not an email address: ' . $k . '.');
        if (isset($x['adapter'])) { if (!isset(OA_ADAPTERS[$x['adapter']])) fail('Which sender?'); $w['sending']['adapter'] = (string) $x['adapter']; }
        if (isset($x['coldAdapter'])) { if (!isset(OA_ADAPTERS[$x['coldAdapter']])) fail('Which sender?'); if (!OA_ADAPTERS[$x['coldAdapter']]['cold']) fail('Cold outreach can never use Amazon SES (AWS bars unsolicited email; it would risk the whole account). Choose a mailbox.'); $w['sending']['coldAdapter'] = (string) $x['coldAdapter']; }
        if (!preg_match('/^[a-z]{2}-[a-z]+-\d$/', (string) $w['sending']['region'])) fail('That is not an AWS region.');
        if ($w['sending']['on'] && oaAdapterBlockers($w, (string) $w['sending']['adapter'], 'opted-in')) { $w['sending']['on'] = false; $w['sending']['onBy'] = $by; $w['sending']['onAt'] = $now; }   /* a change that breaks the sender switches sending off */
    }
    if (!oaWsSave($w)) fail('Could not save.', 500); oaLog($wid, ['by' => $by, 'what' => 'settings saved: ' . implode(', ', array_keys($s))]); out(['ok' => true]);
}
/* the team's switch for the side-by-side Approvals (10 Dec 2026): Matthew's own login only (the super user signed in with his own code,
   never Claude Check's: obOwnLogin), only where a team is named, and only a plain true or false. Default and missing file: OFF. */
if ($action === 'reviewteam') {
    if (empty($U['super']) || !obOwnLogin()) fail('Only Matthew, on his own login, changes this switch.', 403);
    if (!isset(OA_REVIEW_TEAM[$wid])) fail('This workspace has no team for Approvals.', 404);
    if (!array_key_exists('on', $B) || !is_bool($B['on'])) fail('On or off?');
    if (!oaW('ws/' . $wid . '/review-team.json', ['on' => $B['on'], 'by' => $by, 'at' => $now])) fail('Not saved.', 500);
    oaLog($wid, ['by' => $by, 'what' => 'Approvals for ' . implode(', ', OA_REVIEW_TEAM[$wid]) . ' switched ' . ($B['on'] ? 'ON (the side-by-side view, approve, notes and edit)' : 'off')]);
    out(['ok' => true, 'on' => $B['on']]);
}
/* Rebuild from the brand guide (14 Dec 2026): every email of this workspace redrafted to the brand guide again, as new versions (brand.php).
   Matthew's own login only (never Claude Check's code, never while looking through someone's eyes: that refuses every POST above). It runs
   on the server, detached from this request; Settings shows how far it is. Nothing sends. */
if ($action === 'brandrun') {
    if (empty($U['super']) || !obOwnLogin()) fail('Only Matthew, on his own login, starts this.', 403);
    if (!isset(OA_BRAND_WS[$wid])) fail('This workspace has no brand guide.', 404);
    if (!oaBrandGuide($wid)) fail('There is no finished brand guide yet: it comes from the brand interview in Posts.', 409);
    if (oaBrandRunning($wid)) fail('A redraft is already running.', 409);
    if (!oaBrandKick($wid, true, (string) $by)) fail('Could not start it. Try again.', 500);
    oaLog($wid, ['by' => $by, 'what' => 'Rebuild from the brand guide: every email redrafted again (new versions; nothing sends)']);
    out(['ok' => true]);
}
if ($action === 'wson') {
    $need('settings'); $W['on'] = !empty($B['on']); oaWsSave($W); oaLog($wid, ['by' => $by, 'what' => $W['on'] ? 'workspace switched ON (shadow runs; nothing sends)' : 'workspace switched off']); out(['ok' => true, 'on' => $W['on']]);
}
if ($action === 'sendswitch') {
    $need('sendswitch'); $on = !empty($B['on']);
    if ($on) { $bl = oaAdapterBlockers($W, (string) $W['sending']['adapter'], 'opted-in'); if ($bl) fail('Sending cannot be switched on yet: ' . $bl[0], 409, ['why' => $bl]); }
    $W['sending']['on'] = $on; $W['sending']['onBy'] = $by; $W['sending']['onAt'] = $now; oaWsSave($W);
    oaLog($wid, ['by' => $by, 'what' => 'sending switched ' . ($on ? 'ON' : 'off') . (OA_SENDING_IN_BUILD ? '' : ' (this build sends nothing either way)')]); out(['ok' => true, 'on' => $on]);
}
if ($action === 'suppress') {
    $need('edit'); preg_match_all('/[^\s,;<>"]+@[^\s,;<>"]+\.[^\s,;<>"]+/', (string) ($B['emails'] ?? ''), $m);
    $n = oaSupAdd($wid, [], $m[0], mb_substr(trim((string) ($B['why'] ?? 'added by hand')), 0, 60) ?: 'added by hand', 'Settings (' . $by . ')');
    oaLog($wid, ['by' => $by, 'what' => "suppression list: $n added by hand"]); out(['ok' => true, 'added' => $n, 'seen' => count($m[0])]);
}
if ($action === 'csv') {
    $need('edit'); if ($W['connector']['type'] !== 'csv') fail('This workspace takes its people from ' . $W['connector']['type'] . ', not a list.');
    $r = oaIngest($W, oaCsvFacts(mb_substr((string) ($B['csv'] ?? ''), 0, 5000000)), 'csv'); out(['ok' => true] + $r);
}
/* ---- newsletters and one-off emails (blasts). NOTHING SENDS: "Send" is refused, and an approved blast stays approved. */
$BL = oaBlasts($wid);
$bIdx = function () use (&$BL, $B): int { $i = oaBlastFind($BL, (string) ($B['b'] ?? '')); if ($i === null) fail('No such newsletter.', 404); return $i; };
$bsave = function () use (&$BL, $wid) { if (!oaBlastsSave($wid, $BL)) fail('Could not save.', 500); };
$bhist = function (array &$b, string $what, bool $ap = false) use ($by, $now) { $b['hist'][] = ['at' => $now, 'by' => $by, 'what' => $what, 'ap' => $ap]; $b['updated'] = $now; };
$breopen = function (array &$b, string $what) use ($bhist) { if ($b['state'] !== 'Draft') { $b['state'] = 'Draft'; $b['sentForApproval'] = null; $bhist($b, $what . ': back to Draft, it needs approving again'); } else $bhist($b, $what); };
if ($action === 'bnew' || $action === 'bcopy') {
    $need('edit'); $base = null; if ($action === 'bcopy') { $base = $BL[$bIdx()]; }
    $name = mb_substr(trim((string) ($B['name'] ?? '')), 0, 80) ?: ($base ? $base['name'] . ' (copy)' : 'Newsletter ' . oaDay($W));
    $ids = array_map(fn($b) => $b['id'], $BL); $id = 'n' . substr(bin2hex(random_bytes(4)), 0, 7); while (in_array($id, $ids, true)) $id = 'n' . substr(bin2hex(random_bytes(4)), 0, 7);
    $v0 = $base ? oaStepCur($base) : ['subject' => '[Subject]', 'pre' => '', 'blocks' => [['t' => 'text', 'h' => true, 'v' => '[HEADLINE]'], ['t' => 'text', 'v' => "Hi {first_name},\n\n[What's happening]"], ['t' => 'button', 'label' => '[Button]', 'link' => '[link]']]];
    $b = ['id' => $id, 'name' => $name, 'state' => 'Draft', 'audience' => oaAudClean((array) ($base['audience'] ?? ['who' => 'consent'])), 'versions' => [['v' => 1, 'at' => $now, 'by' => $by, 'subject' => $v0['subject'], 'pre' => $v0['pre'], 'blocks' => $v0['blocks']] + $designOf($v0) + ['note' => $base ? 'copied from "' . $base['name'] . '"' : 'new']],
        'hist' => [], 'thread' => [], 'approved' => null, 'sentForApproval' => null, 'sends' => [], 'created' => $now, 'updated' => $now];
    $bhist($b, $base ? 'copied it from "' . $base['name'] . '"' : 'started it'); $BL[] = $b; $bsave(); oaLog($wid, ['by' => $by, 'what' => 'newsletter started: ' . $name]); out(['ok' => true, 'id' => $id]);
}
if ($action === 'bpreview') {
    $i = $bIdx(); $b = $BL[$i]; $v = ['v' => (int) oaStepCur($b)['v']] + $words($B, false);
    $samples = (array) $W['samples']; $p = null; foreach ($samples as $x) if (($x['id'] ?? '') === ($B['sample'] ?? '')) $p = $x; $p ??= $samples[0] ?? ['id' => 'sample', 'first_name' => 'Alex', 'email' => 'alex.sample@example.com'];
    $m = oaMessage($W, ['id' => 'blast-' . $b['id']], ['id' => 'v'], $v, $p, [], 'a.php?w=' . rawurlencode($wid) . '&f=');
    out(['ok' => true, 'subject' => $m['subject'], 'pre' => $m['pre'], 'html' => $m['html'], 'text' => $m['text'], 'headers' => $m['headers'], 'bytes' => strlen(oaMime($m)), 'track' => oaTrackPlan($W, $m)]);
}
if ($action === 'bsave') {
    $need('edit'); $i = $bIdx(); $cur = oaStepCur($BL[$i]);
    $v = ['v' => (int) $cur['v'] + 1, 'at' => $now, 'by' => $by] + $words($B, true) + ['note' => mb_substr(trim((string) ($B['note'] ?? '')), 0, 200)];
    if ($sameWords($v, $cur)) out(['ok' => true, 'same' => true]);
    $BL[$i]['versions'][] = $v; $breopen($BL[$i], 'changed the words (version ' . $v['v'] . ')'); $bsave(); out(['ok' => true, 'v' => $v['v'], 'state' => $BL[$i]['state']]);
}
if ($action === 'brestore') {
    $need('edit'); $i = $bIdx(); $old = null; foreach ($BL[$i]['versions'] as $x) if ((int) $x['v'] === (int) ($B['v'] ?? 0)) $old = $x; if (!$old) fail('No such version.');
    $n = (int) oaStepCur($BL[$i])['v'] + 1; $BL[$i]['versions'][] = ['v' => $n, 'at' => $now, 'by' => $by, 'subject' => $old['subject'], 'pre' => $old['pre'], 'blocks' => $old['blocks']] + $designOf($old) + ['note' => 'put back version ' . $old['v']];
    $breopen($BL[$i], 'put back version ' . $old['v']); $bsave(); out(['ok' => true, 'v' => $n]);
}
if ($action === 'baud') {
    $need('edit'); $i = $bIdx(); $aud = oaAudClean((array) ($B['audience'] ?? []));
    if ($aud['who'] === 'plan' && $aud['plan'] === '') fail('Which plan? Type a word from the plan\'s name.');
    $r = oaBlastAudience($W, $aud); if (!empty($B['dry'])) out(['ok' => true, 'reach' => $r]);
    $name = mb_substr(trim((string) ($B['name'] ?? $BL[$i]['name'])), 0, 80) ?: $BL[$i]['name'];
    if ($aud === oaAudClean((array) $BL[$i]['audience']) && $name === $BL[$i]['name']) out(['ok' => true, 'same' => true, 'reach' => $r]);
    $what = $aud !== oaAudClean((array) $BL[$i]['audience']) ? 'changed the audience (' . $r['count'] . ' would get it now)' : 'renamed it';
    $BL[$i]['audience'] = $aud; $BL[$i]['name'] = $name; if ($what === 'renamed it') $bhist($BL[$i], $what); else $breopen($BL[$i], $what); $bsave(); out(['ok' => true, 'reach' => $r, 'state' => $BL[$i]['state']]);
}
if ($action === 'bstate') {
    $i = $bIdx(); $b = &$BL[$i]; $to = (string) ($B['to'] ?? ''); $from = $b['state']; $note = trim((string) ($B['note'] ?? ''));
    $ok = [['Draft', 'Awaiting approval', 'edit'], ['Awaiting approval', 'Approved', 'approve'], ['Awaiting approval', 'Draft', 'edit'], ['Awaiting approval', 'Draft', 'approve'], ['Approved', 'Draft', 'edit']];
    $rule = null; foreach ($ok as $x) if ($x[0] === $from && $x[1] === $to && oaCan($U, $W, $x[2])) $rule = $x;
    if (!$rule) { foreach ($ok as $x) if ($x[0] === $from && $x[1] === $to) fail('Your role in this workspace cannot do that.', 403); fail('It cannot go from ' . $from . ' to ' . $to . '.', 409); }
    if (in_array($to, ['Awaiting approval', 'Approved'], true)) { $bl = oaBlastBlockers($W, $b); if ($bl) fail('Not yet: ' . $bl[0], 409, ['blockers' => $bl]); }
    if ($from === 'Awaiting approval' && $to === 'Draft' && $rule[2] === 'approve' && !oaCan($U, $W, 'edit') && $note === '') fail('Say what to change in a comment.');
    $r = oaBlastAudience($W, (array) $b['audience']); $b['state'] = $to;
    if ($to === 'Awaiting approval') { $b['sentForApproval'] = ['at' => $now, 'by' => $by, 'count' => $r['count']]; $bhist($b, 'sent it for approval (' . $r['count'] . ' would get it)'); }
    elseif ($to === 'Approved') { $b['approved'] = ['at' => $now, 'by' => $by, 'v' => (int) oaStepCur($b)['v'], 'count' => $r['count'], 'audience' => $r['text']]; $bhist($b, 'approved it (version ' . (int) oaStepCur($b)['v'] . ', ' . $r['count'] . ' would get it). It cannot send in this build.', true); }
    else $bhist($b, $from === 'Awaiting approval' ? 'sent it back to Draft' : 'moved it back to Draft');
    if ($note !== '') $b['thread'][] = ['at' => $now, 'by' => $by, 'text' => mb_substr($note, 0, 2000)];
    unset($b); $bsave(); oaLog($wid, ['by' => $by, 'what' => "newsletter $from -> $to", 'b' => $BL[$i]['id']]); out(['ok' => true, 'state' => $to]);
}
if ($action === 'bsend') {
    if (!oaCan($U, $W, 'edit') && !oaCan($U, $W, 'approve')) fail('Your role in this workspace cannot do that.', 403);
    $i = $bIdx(); $BL[$i]['sends'][] = ['at' => $now, 'by' => $by, 'result' => 'refused: sending is off in this build'];
    $bhist($BL[$i], 'pressed Send: refused, sending is off in this build (nothing was sent)'); $bsave(); oaLog($wid, ['by' => $by, 'what' => 'newsletter send refused (sending is off)', 'b' => $BL[$i]['id']]);
    fail('Nothing was sent. Sending is switched off in this build, for every workspace. ' . ($BL[$i]['state'] === 'Approved' ? 'This newsletter stays approved.' : 'It also needs approving first.'), 409);
}
if ($action === 'bcomment') { $need('comment'); $i = $bIdx(); $t = trim((string) ($B['text'] ?? '')); if ($t === '') fail('Write something first.'); $BL[$i]['thread'][] = ['at' => $now, 'by' => $by, 'text' => mb_substr($t, 0, 2000)]; $bsave(); out(['ok' => true]); }
if ($action === 'bremove') {
    $need('edit'); $i = $bIdx(); if ($BL[$i]['state'] !== 'Draft') fail('Only a Draft can be removed. Move it back to Draft first.', 409);
    $old = $BL[$i]; array_splice($BL, $i, 1); $bsave(); oaW('ws/' . $wid . '/removed/blast-' . $old['id'] . '-' . $now . '.json', $old); oaLog($wid, ['by' => $by, 'what' => 'newsletter removed (kept a copy): ' . $old['name']]); out(['ok' => true]);
}
if ($action === 'tick') { $need('settings'); if (empty($W['on'])) fail('The workspace is off.', 409); $r = oaTick($wid); out(['ok' => true, 'would' => $r[$wid] ?? 0]); }
fail('Unknown action.', 404);
