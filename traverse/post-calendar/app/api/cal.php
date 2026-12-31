<?php
declare(strict_types=1);
/* Post calendar, the page's API (2026-10-31). The rules and the storage are in post-calendar-tools/lib.php beside public_html; the runner
 * that publishes is post-calendar-tools/runner.php. Sign-in: an 8-digit code per person (admin = Matthew: every client, approves, client setup;
 * editor = the laptop's loader, which adds drafts, pictures and answers to change requests and can never approve; client = a client's own
 * approver (2026-11-16, Jen for Sixfold 365): everything a post needs, approving included, and its posting days, but only for the clients on
 * its account. For a client sign-in every other client and its posts answer "no such" (404), and the Meta Pages list is refused.) Every write is a POST
 * with the X-PC header (a form on another site cannot set it). Framed only by pages on this site (the Traverse hub), like the Prospect Desk. */
define('PC', 1);
define('PC_PUBLIC_DIR', basename(dirname(__DIR__)));   /* 2026-12-09: which company's calendar this is (lib.php, instances.php) */
require (getenv('PC_LIB') ?: dirname(__DIR__, 3) . '/post-calendar-tools/lib.php');

header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN'); header("Content-Security-Policy: frame-ancestors 'self'"); header('X-Robots-Tag: noindex, nofollow');
function out(array $a): void { echo json_encode($a, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit; }
function fail(string $m, int $code = 400, array $more = []): void { http_response_code($code); out(['ok' => false, 'error' => $m] + $more); }   /* $more: 13 Dec 2026, why => viewing */
$action = (string) ($_GET['action'] ?? '');
$isPost = $_SERVER['REQUEST_METHOD'] === 'POST';
$multipart = $isPost && stripos((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'multipart/form-data') === 0;
$cookiePath = '/' . PC_PUBLIC . '/';
/** one sign-in (10 Dec 2026, lib.php pcOwnerAcct): a session on Matthew's own admin account, as his code makes; $old: a Peak handoff session it replaces */
function pcOwnerStart(string $acct, string $cookiePath, string $old): string {
    $now = time(); $tok = bin2hex(random_bytes(24));
    pcJedit('sessions.json', function (&$ses) use ($now, $tok, $acct, $old) {
        foreach ($ses as $k => $s) if (($s['at'] ?? 0) < $now - 365 * 86400 || (!empty($s['handoff']) && ($s['at'] ?? 0) < $now - PC_HANDOFF_HOURS * 3600)) unset($ses[$k]);
        if ($old !== '') unset($ses[$old]);
        $ses[hash('sha256', $tok)] = ['name' => OWN_NAME, 'role' => 'admin', 'at' => $now, 'acct' => $acct, 'via' => 'owner'] + (function_exists('ownMintTag') ? ownMintTag() : []); }, 0600);   /* 12 Dec 2026: pk = the passkey sign-in it came from */
    setcookie('postcal', $tok, ['expires' => $now + 365 * 86400, 'path' => $cookiePath, 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
    $_COOKIE['postcal'] = $tok;
    pcEvent(['t' => 'signin', 'by' => OWN_NAME, 'what' => 'from his own sign-in (Peak app or J.A.R.V.I.S.)']);
    return $tok;
}
/** one sign-in for the staff (11 Dec 2026, lib.php pcStaffSession): the session as given; $old: an expired session of theirs it replaces */
function pcStaffStart(array $sn, string $cookiePath, string $old): string {
    $now = time(); $tok = bin2hex(random_bytes(24)); $sn['at'] = $now; $hours = !empty($sn['handoff']) ? PC_HANDOFF_HOURS : 365 * 24;
    pcJedit('sessions.json', function (&$ses) use ($now, $tok, $sn, $old) {
        foreach ($ses as $k => $s) if (($s['at'] ?? 0) < $now - 365 * 86400 || (!empty($s['handoff']) && ($s['at'] ?? 0) < $now - PC_HANDOFF_HOURS * 3600)) unset($ses[$k]);
        if ($old !== '') unset($ses[$old]);
        $ses[hash('sha256', $tok)] = $sn; }, 0600);
    setcookie('postcal', $tok, ['expires' => $now + $hours * 3600, 'path' => $cookiePath, 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
    $_COOKIE['postcal'] = $tok;
    pcEvent(['t' => 'signin', 'by' => (string) $sn['name'], 'what' => 'from their own sign-in (' . (!empty($sn['handoff']) ? ['viewer' => 'view only', 'client' => 'Peak approver', 'drafter' => 'Peak drafts'][$sn['role']] ?? $sn['role'] : 'their account') . ')']);
    return $tok;
}
/* ---- the Peak home screen's handoff (2026-12-05 night, Matthew: "let them have view and read only access to the post and emails"): a plain
   form POST from the Peak home page with a one-use, 60-second handoff signed by the Peak desk (lib.php pcHandoffTake). A good one becomes a
   viewer session on the Peak client only (12 hours) and opens the page; anything else changes nothing. No X-PC header here: a form can't
   send one, and the handoff itself is the proof. */
if ($action === 'handoff') {
    header('Content-Type: text/html; charset=utf-8'); header('Referrer-Policy: no-referrer');
    $page = function (int $code, string $msg): void {
        http_response_code($code);
        echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Posts</title>'
            . '<body style="font:16px/1.5 system-ui,sans-serif;max-width:32em;margin:15vh auto;padding:0 20px"><h1 style="font-size:20px">Posts</h1><p>' . htmlspecialchars($msg) . '</p>'
            . '<p><a href="https://traverseplatforms.com/peak-desk-28d38d/home/">Back to the Peak home screen</a></p></body>'; exit;
    };
    if (!$isPost) $page(405, 'Open this from the Peak home screen.');
    /* 10 Dec 2026 (one sign-in): Matthew, signed in to his Peak app or J.A.R.V.I.S. in this browser, opens his full calendar from the tile
       instead of the 12-hour Peak-only session; the handoff is left unused */
    if (($oa = pcOwnerAcct()) !== null) { pcOwnerStart($oa, $cookiePath, ''); header('Cache-Control: no-store'); header('Location: ' . $cookiePath . '?from=peak', true, 303); exit; }
    $got = pcHandoffTake((string) ($_POST['h'] ?? ''));   /* 2026-12-09: [name, viewer|client|drafter], always the Peak client only */
    if ($got === null || !isset(pcState()['clients'][PC_HANDOFF_CLIENT])) $page(403, 'This link has run out or was already used. Go back to the Peak home screen and tap Posts again.');
    [$name, $hrole] = $got; $now = time(); $tok = bin2hex(random_bytes(24));
    pcJedit('sessions.json', function (&$ses) use ($now, $tok, $name, $hrole) {
        foreach ($ses as $k => $s) if (($s['at'] ?? 0) < $now - 365 * 86400 || (!empty($s['handoff']) && ($s['at'] ?? 0) < $now - PC_HANDOFF_HOURS * 3600)) unset($ses[$k]);
        $ses[hash('sha256', $tok)] = ['name' => $name, 'role' => $hrole, 'clients' => [PC_HANDOFF_CLIENT], 'at' => $now, 'handoff' => 'peak-home']; }, 0600);
    setcookie('postcal', $tok, ['expires' => $now + PC_HANDOFF_HOURS * 3600, 'path' => $cookiePath, 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
    pcEvent(['t' => 'signin', 'by' => $name, 'what' => ['viewer' => 'view only', 'client' => 'Peak approver', 'drafter' => 'Peak drafts'][$hrole] . ', from the Peak home screen']);
    header('Cache-Control: no-store'); header('Location: ' . $cookiePath . '?from=peak', true, 303); exit;   /* ?from=peak: the page shows its Peak home link (5 Dec 2026) */
}
$body = $isPost && !$multipart ? (json_decode((string) file_get_contents('php://input'), true) ?: []) : ($multipart ? $_POST : []);
if ($isPost && ($_SERVER['HTTP_X_PC'] ?? '') !== '1') fail('Bad request.');

/* ---- sign-in ---- */
if ($action === 'signin') {
    if (!$isPost) fail('POST required', 405);
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? ''); $now = time();
    $trk = fopen(pcDir() . '/tries.json.lock', 'c'); flock($trk, LOCK_EX);   /* 29 Nov: one sign-in try at a time, so a burst of wrong codes cannot all read the same count (let go when this request ends) */
    $tries = pcJread('tries.json', []);
    $mine = array_values(array_filter((array) ($tries[$ip] ?? []), fn($t) => $t > $now - 900));
    if (count($mine) >= 10) fail('Too many tries. Wait 15 minutes.', 429);
    $recent = 0; foreach ($tries as $k => $ts) { $tries[$k] = array_values(array_filter((array) $ts, fn($t) => $t > $now - 3600)); if (!$tries[$k]) unset($tries[$k]); else $recent += count($tries[$k]); }
    if ($recent >= 100) fail('Sign-in is paused for a while after too many wrong codes. Try again later.', 429);
    $code = preg_replace('/\D/', '', (string) ($body['code'] ?? ''));
    $acc = pcJread('accounts.json', ['codes' => []]); $a = $acc['codes'][pcCodeHash($code)] ?? null;
    if (!$a || strlen($code) !== 8) { $mine[] = $now; $tries[$ip] = $mine; pcJwrite('tries.json', $tries); fail('That code did not work.', 401); }
    $tok = bin2hex(random_bytes(24));
    pcJedit('sessions.json', function (&$ses) use ($now, $tok, $a, $code) {
    foreach ($ses as $k => $s) if (($s['at'] ?? 0) < $now - 365 * 86400) unset($ses[$k]);   /* a year (2026-11-10, Matthew: 'stays logged in'); was 60 days */
    $ses[hash('sha256', $tok)] = ['name' => $a['name'], 'role' => $a['role'], 'at' => $now, 'acct' => pcCodeHash($code)]; }, 0600);   /* acct: the account is read again on every call, so a removed account or a changed scope counts at once */
    setcookie('postcal', $tok, ['expires' => $now + 365 * 86400, 'path' => $cookiePath, 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
    if (pcOwnerLib()) ownClearOut(PC_PUBLIC);   /* signed in here with a code: the "signed out here" mark goes */
    pcEvent(['t' => 'signin', 'by' => $a['name']]);
    out(['ok' => true, 'name' => $a['name'], 'role' => $a['role']] + (isset($a['clients']) ? ['clients' => array_values((array) $a['clients'])] : []));
}
$ses = pcJread('sessions.json', []); $tokH = hash('sha256', (string) ($_COOKIE['postcal'] ?? '')); $me = $ses[$tokH] ?? null;
/* 12 Dec 2026: a session made from his passkey sign-in (Face ID / fingerprint on the Traverse home) ends when that sign-in ends */
if ($me && !empty($me['pk']) && !(pcOwnerLib() && function_exists('ownMintOk') && ownMintOk($me))) { $dead = $tokH; pcJedit('sessions.json', function (&$ses) use ($dead) { unset($ses[$dead]); }, 0600); $me = null; }
/* See through their eyes (13 Dec 2026): never a sign-out (or any other session change) while the X-View-As header is present */
$VAH = trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? ''));
if ($VAH !== '' && $action === 'signout') fail('You are looking through someone else’s eyes: look only. Exit first.', 409, ['why' => 'viewing']);
/* one sign-in (10 Dec 2026): no session here, or only a Peak home screen handoff's, and his own sign-in is in this browser: his full session */
if ($action === 'signout') { if (pcOwnerLib()) ownSignedOut(PC_PUBLIC, (string) ($me['name'] ?? '')); }   /* 11 Dec: a staff person's sign-out marks them only */
elseif ((!$me || !empty($me['handoff'])) && ($oa = pcOwnerAcct()) !== null) {
    $tokH = hash('sha256', pcOwnerStart($oa, $cookiePath, $me ? $tokH : '')); $me = pcJread('sessions.json', [])[$tokH] ?? null;
}
/* one sign-in for the staff (11 Dec 2026): no session here (or a Peak tile session that has run out) and their home app's sign-in is in
   this browser: the session they already have the right to (lib.php pcStaffSession) */
elseif ((!$me || (!empty($me['handoff']) && (int) ($me['at'] ?? 0) < time() - PC_HANDOFF_HOURS * 3600)) && ($sn = pcStaffSession()) !== null) {
    $tokH = hash('sha256', pcStaffStart($sn, $cookiePath, $me ? $tokH : '')); $me = pcJread('sessions.json', [])[$tokH] ?? null;
}
if (!$me) fail('Signed out.', 401);
if (isset($me['acct'])) {   /* sessions since 2026-11-16 point at their account: gone means signed out, and the role and scope are the account's now */
    $a = pcJread('accounts.json', ['codes' => []])['codes'][$me['acct']] ?? null;
    if (!$a) { pcJedit('sessions.json', function (&$ses) use ($tokH) { unset($ses[$tokH]); }, 0600); fail('Signed out.', 401); }
    $me = ['name' => (string) $a['name'], 'role' => (string) $a['role'], 'clients' => $a['clients'] ?? null] + $me;
}
$ROLE = (string) ($me['role'] ?? ''); if (!in_array($ROLE, PC_ROLES, true)) fail('Signed out.', 401);
/* a handoff session (2026-12-05 night; 2026-12-09 any level) lasts PC_HANDOFF_HOURS from the tap on the Peak home screen, then the tile is tapped
   again; it is never more than viewer, client or drafter on the Peak client */
$HANDOFF = !empty($me['handoff']);
if ($HANDOFF && (!in_array($ROLE, PC_HANDOFF_LEVELS, true) || (array) ($me['clients'] ?? []) !== [PC_HANDOFF_CLIENT] || (int) ($me['at'] ?? 0) < time() - PC_HANDOFF_HOURS * 3600)) { pcJedit('sessions.json', function (&$ses) use ($tokH) { unset($ses[$tokH]); }, 0600); fail('Signed out.', 401); }
/* See through their eyes (13 Dec 2026, Matthew: "click on apps in their homepage so i can see what they see inside the apps incase i need to
   remove or add stuff"). The Peak home's See someone's home keeps the person in this tab; the page sends X-View-As: <Peak person>. Only on
   Matthew's OWN admin sign-in here (never a handoff, staff or client session: on theirs the header means nothing and they stay themselves)
   and only in Peak's Posts, the request is answered as that person exactly as their own Posts tile would sign them in (owner.php
   ownViewAsPeak: view = viewer, full = client, draft = drafter; the Peak client only). A header, never a session: no cookie or session is made
   or changed for them, and only the reads below answer; every change, the chat, the brand guide interview and signing out are refused. */
$VIEWAS = false;
if ($VAH !== '' && !$HANDOFF && $ROLE === 'admin' && (string) ($me['name'] ?? '') === 'Matthew Sharpe' && ($me['via'] ?? '') !== 'staff') {
    if (!pcMine(PC_HANDOFF_CLIENT) || !pcOwnerLib() || !function_exists('ownViewAsPeak')) fail('Seeing through someone’s eyes works in Peak’s Posts only.', 403, ['why' => 'viewing']);
    $v = ownViewAsPeak('posts');
    if (!is_array($v) || isset($v['error'])) fail((string) ($v['error'] ?? 'No such person to look through.'), 404, ['why' => 'viewing']);
    $lv = (string) ($v['level'] ?? '');
    if (!isset(PC_HANDOFF_LEVELS[$lv])) fail($v['name'] . ' doesn’t have Posts on their home, so there is nothing to see here.', 403, ['why' => 'viewing']);
    if ($isPost || !in_array($action, ['me', 'howto', 'data', 'slots', 'requests', 'nlpreview', 'nlimages', 'reqphoto', 'ads'], true))
        fail('You are looking through ' . $v['name'] . '’s eyes: look only. Exit to do this as yourself.', 409, ['why' => 'viewing']);
    $me = ['name' => (string) $v['name'], 'role' => PC_HANDOFF_LEVELS[$lv], 'clients' => [PC_HANDOFF_CLIENT], 'handoff' => 'peak-home', 'at' => time()];
    $ROLE = $me['role']; $HANDOFF = true; $VIEWAS = true;
}
/* Matthew's own admin sign-in stays a rolling year: renewed at most once a day (10 Dec 2026); everyone else's is unchanged */
if (!$HANDOFF && $ROLE === 'admin' && (string) $me['name'] === 'Matthew Sharpe' && (int) ($me['at'] ?? 0) < time() - 86400) {
    $now = time(); pcJedit('sessions.json', function (&$ses) use ($tokH, $now) { if (isset($ses[$tokH])) $ses[$tokH]['at'] = $now; }, 0600);
    setcookie('postcal', (string) ($_COOKIE['postcal'] ?? ''), ['expires' => $now + 365 * 86400, 'path' => $cookiePath, 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
}
$ME = (string) $me['name']; $ADMIN = $ROLE === 'admin'; $APPROVER = $ADMIN || $ROLE === 'client'; $VIEWER = $ROLE === 'viewer'; $DRAFTER = $ROLE === 'drafter';
$SCOPE = in_array($ROLE, PC_SCOPED, true) ? array_values(array_map('strval', (array) ($me['clients'] ?? []))) : null;   /* null = every client; a client, viewer or drafter sign-in with none sees nothing */
/** who may approve a newsletter of $client (2026-12-12: Matthew's own admin sign-in, never Claude Check, a client's approver or a Peak home
    session; 16 Dec 2026, Matthew: "let cammie approve peak newsletters herself": also a named approver of that company's sender, from her own
    sign-in only, the Peak home's full level (role client), never a view-as, a view or draft level, or J.A.R.V.I.S., which never approves) */
function pcNlApprover(string $client = ''): bool {
    global $ADMIN, $ME, $HANDOFF, $VIEWAS, $ROLE;
    if ($ADMIN && !$HANDOFF && $ME === 'Matthew Sharpe') return true;
    $cl = $client !== '' ? $client : PC_COMPANY; if ($cl === '' || !pcMine($cl) || !empty($VIEWAS) || $ROLE !== 'client') return false;
    return in_array($ME, (array) (pcNlSender($cl)['approvers'] ?? []), true) && inScope($cl);
}
$MEVIEW = ['name' => $ME, 'role' => $ROLE, 'nlApprove' => pcNlApprover()] + (PC_COMPANY !== '' ? ['app' => PC_COMPANY] : []) + ($SCOPE !== null ? ['clients' => $SCOPE] : []) + ($HANDOFF ? ['handoff' => true] : []) + ($VIEWAS ? ['viewing' => true] : []);
if ($action === 'signout') { pcJedit('sessions.json', function (&$ses) use ($tokH) { unset($ses[$tokH]); }, 0600); setcookie('postcal', '', ['expires' => 1, 'path' => $cookiePath]); out(['ok' => true]); }
/** sponsor posts (31 Dec 2026, Matthew: "Only you" approve them): Matthew's own admin sign-in, never a handoff, view-as or Claude Check */
function pcSponsorApprover(): bool { global $ADMIN, $ME, $HANDOFF, $VIEWAS; return $ADMIN && !$HANDOFF && empty($VIEWAS) && $ME === 'Matthew Sharpe'; }
function pcSponsorSetter(): bool { global $ROLE, $SCOPE; return pcSponsorApprover() || ($ROLE === 'editor' && $SCOPE === null); }
function needAdmin(): void { global $ADMIN; if (!$ADMIN) fail('Only Matthew\'s sign-in can do that.', 403); }
function needApprover(): void { global $APPROVER; if (!$APPROVER) fail('Only an approver\'s sign-in can do that. This one adds drafts and answers change requests.', 403); }
function inScope(string $cid): bool { global $SCOPE; return pcMine($cid) && ($SCOPE === null || in_array($cid, $SCOPE, true)); }   /* 2026-12-09: never another company's, whoever is signed in */
/* a client or post outside a client sign-in's scope answers exactly like one that does not exist */
function needClient(array $S, string $id): array { $c = $S['clients'][$id] ?? null; if (!$c || !inScope($id)) fail('No such client.', 404); return $c; }
function needPost(array &$S, string $id): array { $p = $S['posts'][$id] ?? null; if (!$p || $p['status'] === 'removed' || !inScope((string) $p['client'])) fail('No such post.', 404); return $p; }
function slotsFrom($raw): array {
    $slots = []; foreach (array_slice((array) $raw, 0, 21) as $s) { $s = (array) $s; $d = (int) ($s['d'] ?? -1); $t = (string) ($s['t'] ?? ''); $ty = ($s['type'] ?? 'single') === 'photoset' ? 'photoset' : 'single'; if ($d >= 0 && $d <= 6 && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $t)) $slots[] = ['d' => $d, 't' => $t, 'type' => $ty]; }
    return $slots;
}

/* ---- reading ---- */
if ($action === 'me') out(['ok' => true] + $MEVIEW);
/* the how-to (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"): made in
   traverse/post-calendar/howto/, kept in post-calendar-tools/ beside public_html (never in the web root), for anyone signed in here */
if ($action === 'howto') {
    if (PC_COMPANY === 'traverse') fail('Not found.', 404);   /* 13 Dec 2026 (Matthew: "Traverse doesn't need any"): Peak, Sixfold and Surge only */
    $f = dirname((string) (getenv('PC_LIB') ?: dirname(__DIR__, 3) . '/post-calendar-tools/lib.php')) . '/how-to-use.pdf';
    if (!is_file($f)) fail('No guide here yet.', 404);
    header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="posts-how-to.pdf"'); header('Content-Length: ' . (string) filesize($f));
    readfile($f); exit;
}
/* J.A.R.V.I.S. (2026-11-21, Matthew: "I need Jarvis built into the post application ... everyone has access to a version of Jarvis they can use
   to make changes that they need"): the chat, kept in post-calendar-data/jarvis/ (shared/jv-chat/jv-lib.php). Your own conversations; Matthew's
   admin sign-in sees everyone's. Each message records the account it came from (its key, role and clients), so the J.A.R.V.I.S. session can
   change only what that account may change (jv-tools/jv.php posts act). */
if (in_array($action, ['jvlist', 'jvsend', 'jvclose', 'jvfile'], true)) {
    /* 2026-12-09 (Matthew: "Every application should have access to jarvis"): every sign-in has the chat now. A viewer, and a Peak home
       sign-in (no account here for J.A.R.V.I.S. to act as), are ASK mode: J.A.R.V.I.S. answers and passes any change to Matthew, and
       jv.php posts act refuses their conversations whatever the session tries. Drafters with an account: drafts' words, dates and photos. */
    /* 2026-12-11 (Matthew: "when cammie talks to jarvis and she asks for a post to be made on x date ..."): a Peak home sign-in at level full
       (role client) or draft (drafter) is no longer ask mode: J.A.R.V.I.S. acts as that level, which jv.php reads again from the Peak desk's own
       record of Posts levels each time (acct "handoff"). View stays ask. */
    /* 11 Dec (Matthew: "make it view only until cammie finished her interview"): people from a company home screen (client, drafter)
       get a J.A.R.V.I.S. that acts only once this calendar's brand guide interview is finished (answers.json done); until then, ask only. */
    $obDone = function_exists('pcObRead') && !empty(pcObRead(false)['done']);
    $jvMode = ($VIEWER || ($HANDOFF && (!$obDone || !in_array($ROLE, ['client', 'drafter'], true)))) ? ['mode' => 'ask'] : [];
    $e = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('JV_LIB') : '';
    $libDir = dirname((string) (getenv('PC_LIB') ?: dirname(__DIR__, 3) . '/post-calendar-tools/lib.php'));
    require_once ($e !== '' ? $e : (is_file($libDir . '/jv-lib.php') ? $libDir . '/jv-lib.php' : dirname(__DIR__, 4) . '/shared/jv-chat/jv-lib.php'));
    jvInit(PC_JARVIS, 'posts', PC_COMPANY === '' ? null : fn(array $t) => jvTicketApp($t) === PC_COMPANY);   /* 2026-12-09: one chat log, each calendar sees only its own company's conversations */
    $jvAll = $ADMIN;
    if ($action === 'jvfile') { $x = jvServeFile($ME, $jvAll, (string) ($_GET['id'] ?? ''), (string) ($_GET['f'] ?? '')); fail($x['error'], (int) $x['code']); }
    if ($action === 'jvlist') out(['ok' => true, 'admin' => $jvAll, 'tickets' => jvList($ME, $jvAll)]);
    if (!$isPost) fail('POST required', 405);
    if ($action === 'jvclose') { $x = jvClose($ME, $jvAll, (string) ($body['id'] ?? '')); if (isset($x['error'])) fail($x['error'], (int) $x['code']); out(['ok' => true]); }
    $x = jvSend($ME, $jvAll, (array) $body, ['role' => $ROLE, 'scope' => $SCOPE, 'acct' => $HANDOFF ? ($jvMode ? '' : 'handoff') : (string) ($me['acct'] ?? '')] + (PC_COMPANY !== '' ? ['app' => PC_COMPANY] : []) + $jvMode); if (isset($x['error'])) fail($x['error'], (int) $x['code']);
    out($x);
}
/* J.A.R.V.I.S.'s sign-in brief (14 Dec 2026, Matthew: staff go to J.A.R.V.I.S. first; build jv-chips-brief): 1-3 short lines from the
   person's own posts, read only, no AI call, only the clients this sign-in sees (inScope): an approver's dated drafts still to approve (a
   newsletter only on Matthew's own sign-in, the one that approves them), and the change requests still open (for the drafters who answer them,
   and for an approver as "waiting on the team"). A viewer: nothing (the chat says hello as before). The mode is the chat's own (ask or act),
   so the page offers only quick buttons that sign-in's J.A.R.V.I.S. can do. */
if ($action === 'jvbrief') {
    if ($isPost) fail('GET only.', 405);
    if ($VIEWAS) out(['ok' => true, 'lines' => [], 'tag' => '', 'role' => $ROLE, 'mode' => 'ask']);
    $obDone = function_exists('pcObRead') && !empty(pcObRead(false)['done']);
    $mode = ($VIEWER || ($HANDOFF && (!$obDone || !in_array($ROLE, ['client', 'drafter'], true)))) ? 'ask' : 'act';
    $S = pcState(); $now = pcNow(); $wait = []; $req = 0;
    foreach ($S['posts'] as $p) {
        if ($p['status'] !== 'draft' || !inScope((string) $p['client'])) continue;
        if (pcOpenRequest($p)) { $req++; continue; }
        if ($APPROVER && $p['at'] && (int) $p['at'] >= $now && (!pcIsNl($p) || pcNlApprover((string) $p['client']))) $wait[] = (int) $p['at'];
    }
    $L = []; $T = [];
    if ($wait) { sort($wait); $n = count($wait); $L[] = ($n === 1 ? '1 post is' : $n . ' posts are') . ' waiting for your approval, the first going out ' . pcWall($wait[0], 'D j M') . '.'; $T[] = $n === 1 ? '1 post to approve' : $n . ' posts to approve'; }
    if ($req && !$VIEWER) { $L[] = $APPROVER ? ($req === 1 ? '1 change request is' : $req . ' change requests are') . ' still being worked on.' : ($req === 1 ? '1 change request' : $req . ' change requests') . ' to answer.';
        $T[] = $APPROVER ? ($req === 1 ? '1 change in the works' : $req . ' changes in the works') : ($req === 1 ? '1 change request to answer' : $req . ' change requests to answer'); }
    out(['ok' => true, 'lines' => $L, 'tag' => $L ? $T[0] : '', 'role' => $ROLE, 'mode' => $mode]);
}
/* the brand guide interview (2026-12-11, post-calendar-tools/onboard-api.php): hidden behind the calendar's onboarding switch; Matthew's preview */
if (in_array($action, ['obstate', 'obsave', 'obupload', 'obupmiss', 'obdel', 'obfile', 'obfinish'], true)) { require dirname((string) (getenv('PC_LIB') ?: dirname(__DIR__, 3) . '/post-calendar-tools/lib.php')) . '/onboard-api.php'; }
if ($action === 'data') {
    $S = pcState(); $cid = (string) ($_GET['client'] ?? '');
    $vis = array_filter($S['clients'], fn($c) => inScope((string) $c['id']));   /* a client sign-in: its own clients only */
    $clients = array_values(array_map('pcClientView', $vis));
    $o = ['ok' => true, 'me' => $MEVIEW, 'clients' => $clients, 'statuses' => PC_STATUSES, 'now' => pcNow(), 'pages' => $SCOPE === null ? pcJread('pages.json', null) : null, 'video' => pcVideoCaps()];
    if ($cid !== '' && isset($vis[$cid])) {   /* one client at a time: the page never gets two clients' posts in one answer */
        $posts = []; foreach ($S['posts'] as $p) if ($p['client'] === $cid && $p['status'] !== 'removed') $posts[] = pcPostView($S, $p);
        usort($posts, fn($a, $b) => [$a['at'] === null, $a['at']] <=> [$b['at'] === null, $b['at']]);
        /* 2026-12-12: the removed posts (newest removal first, to bring back) and the skipped days (to undo) */
        $rem = []; foreach ($S['posts'] as $p) if ($p['client'] === $cid && $p['status'] === 'removed') $rem[] = pcPostView($S, $p);
        usort($rem, fn($a, $b) => (int) ($b['removed']['at'] ?? $b['replaced']['at'] ?? 0) <=> (int) ($a['removed']['at'] ?? $a['replaced']['at'] ?? 0));
        $o += ['client' => $cid, 'posts' => $posts, 'slots' => pcSlots($S['clients'][$cid], pcNow(), 16), 'removed' => array_slice($rem, 0, 40), 'skips' => pcSkipsView($S, $cid)];
    } else {   /* the overview: counts only */
        $cnt = []; foreach ($S['posts'] as $p) if ($p['status'] !== 'removed' && inScope((string) $p['client'])) { $k = $p['status']; if ($k === 'draft' && pcOpenRequest($p)) $k = 'changes'; $cnt[$p['client']][$k] = ($cnt[$p['client']][$k] ?? 0) + 1; }
        $o['counts'] = $cnt;
    }
    out($o);
}
if ($action === 'slots') {
    $S = pcState(); $c = needClient($S, (string) ($_GET['client'] ?? ''));
    out(['ok' => true, 'slots' => pcSlots($c, (int) ($_GET['from'] ?? 0) ?: pcNow(), max(1, min(40, (int) ($_GET['n'] ?? 8))), (string) ($_GET['type'] ?? ''))]);
}
if ($action === 'requests') out(['ok' => true, 'requests' => array_values(array_filter(pcRequestsOpen(pcState(), (string) ($_GET['client'] ?? '')), fn($r) => inScope((string) $r['client'])))]);
if ($action === 'pages') { needAdmin(); out(pcPagesView(pcState())); }   /* read-only call to Meta: which Pages and Instagram accounts the token sees */
/* LinkedIn (2026-11-18): the connection as the page shows it, read from the server's own file; never calls LinkedIn, never a token */
if ($action === 'listatus') { needAdmin(); $c = needClient(pcState(), (string) ($_GET['client'] ?? '')); if (!pcLiAllowed((string) $c['id'])) fail('LinkedIn is only set up for Surge.', 404); out(['ok' => true, 'li' => pcLiView($c)]); }
/* a newsletter as the recipient sees it (2026-12-12): rendered by the company's own sender from the post's SAVED words, with who it goes to now.
   Approve sends the fingerprint shown here ('seen'), so what Matthew approves is the version he looked at. */
if ($action === 'nlpreview') {
    $S = pcState(); $p = needPost($S, (string) ($_GET['id'] ?? '')); if (!pcIsNl($p)) fail('Not a newsletter.', 404);
    if (!pcNlSender((string) $p['client'])) out(['ok' => false, 'connected' => false, 'error' => 'No newsletter sender connected for ' . ($S['clients'][$p['client']]['name'] ?? $p['client']) . '.']);
    $nl = (array) ($p['nl'] ?? []);
    $r = pcNlCall((string) $p['client'], 'preview', ['subject' => (string) ($nl['subject'] ?? ''), 'pre' => (string) ($nl['pre'] ?? ''), 'body' => (string) ($nl['body'] ?? ''), 'mode' => (string) ($nl['mode'] ?? 'markup'), 'list' => (string) ($nl['list'] ?? 'everyone')], 30);
    if (empty($r['ok'])) out(['ok' => false, 'connected' => true, 'error' => (string) ($r['error'] ?? 'The preview did not come back.')]);
    out(['ok' => true, 'connected' => true, 'fingerprint' => pcFingerprint($p), 'list' => pcNlListText((string) $p['client'], (string) ($nl['list'] ?? '')), 'canApprove' => pcNlApprover((string) $p['client']),
        'missing' => pcNlMissing((string) ($nl['body'] ?? ''), (string) ($nl['mode'] ?? '')), 'elsewhere' => pcNlElsewhere((string) ($nl['body'] ?? ''), (string) ($nl['mode'] ?? ''))]
        + array_intersect_key($r, array_flip(['subject', 'pre', 'html', 'text', 'recipients', 'unsubs', 'address', 'mail', 'from', 'fromName', 'replyTo', 'ready', 'blockers', 'left', 'always', 'audience', 'notes', 'bytes', 'lists', 'listReady'])));
}
/* the newsletter image library (16 Dec 2026, newsletter.php): every picture with where it is used; anyone signed in to this calendar may look */
if ($action === 'nlimages') {
    if ($SCOPE !== null && !$SCOPE) fail('No such client.', 404);
    $S = pcState(); $L = array_reverse(pcNlLib());
    out(['ok' => true, 'images' => array_map(fn($im) => array_intersect_key($im, array_flip(['id', 'url', 'name', 'aka', 'w', 'h', 'bytes', 'by', 'at'])) + ['uses' => pcNlLibUses($S, $im)], $L)]);
}
/* the Newsletter tab (16 Dec 2026): the next newsletter in line (pcNlNextId). GET: anyone who sees the client; POST (a writer): when there is
   none, the next every-2-weeks slot is made (nl-cadence.json), so the tab always opens one to build out */
if ($action === 'nlnext') {
    $cid = (string) ($_GET['client'] ?? ($body['client'] ?? '')); if ($cid === '' || ($SCOPE !== null && !in_array($cid, $SCOPE, true)) || !pcMine($cid)) fail('No such client.', 404);
    if (!(pcNlSender($cid)['tab'] ?? false)) fail('No Newsletter tab here.', 404);
    $id = pcNlNextId(pcState(), $cid); $made = false;
    if ($id === null && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        needWriter(); $C = pcNlCadenceCfg()[$cid] ?? null;
        if ($C && $C['on']) $id = pcMutate(function (array &$S) use ($cid, $C, $ME, &$made) {
            $x = pcNlNextId($S, $cid); if ($x !== null) return $x; $now = pcNow(); $last = pcNlLatest($S, $cid);
            $at = pcNlGrid($C, max($now, $last), 1)[0] ?? null; if (!$at) return null; $made = true; return pcNlMakeSlot($S, $cid, $C, $at, $now, $ME);
        });
    }
    out(['ok' => true, 'id' => $id, 'made' => $made]);
}
/* From Drive (16 Dec 2026): Peak's Drive pictures, as the cloud computer's read-only copy has them (newsletter.php). Matthew and Cammie only
   (the newsletter approvers, never view-as or a handoff look). nldrive lists a folder; nldrivethumb sends one thumbnail. */
if ($action === 'nldrive' || $action === 'nldrivethumb') {
    if (!pcNlApprover(PC_COMPANY)) fail('Only Matthew and the newsletter\'s approver see the Drive here.', 403);
    $dir = PC_COMPANY !== '' ? pcNlDriveDir(PC_COMPANY) : null; if (!$dir) fail('No Drive copy for this calendar.', 404);
    if ($action === 'nldrive') out(['ok' => true] + pcNlDriveList($dir, mb_substr((string) ($_GET['path'] ?? ''), 0, 400)));
    $iid = (string) ($_GET['id'] ?? ''); if (!preg_match('/^[0-9a-f]{16}$/', $iid) || !pcNlDriveFind($dir, $iid) || !is_file($dir . '/thumbs/' . $iid . '.jpg')) fail('No such picture.', 404);
    header('Content-Type: image/jpeg'); header('Cache-Control: private, max-age=86400'); header('X-Content-Type-Options: nosniff'); readfile($dir . '/thumbs/' . $iid . '.jpg'); exit;
}
/* a photo attached to a change request (2026-11-19): only to a sign-in that can see the post, and only a photo of one of its requests */
if ($action === 'reqphoto') {
    $S = pcState(); $p = needPost($S, (string) ($_GET['post'] ?? '')); $f = (string) ($_GET['f'] ?? ''); $mine = false;
    foreach ((array) ($p['requests'] ?? []) as $r) foreach ((array) ($r['photos'] ?? []) as $x) if (($x['file'] ?? '') === $f) $mine = true;
    $path = $mine ? pcReqPhotoPath($f) : null; if (!$path) fail('No such photo.', 404);
    header('Content-Type: ' . (substr($f, -4) === '.png' ? 'image/png' : 'image/jpeg')); header('Cache-Control: private, max-age=86400'); header('Content-Length: ' . filesize($path));
    readfile($path); exit;
}

/* ---- ads, Peak only (2026-12-14, Matthew: "yes build it for peak, only i can start spending"; post-calendar-tools/ads.php). Every other
   calendar answers 404. Look: anyone signed in here. Make and send to Meta (paused): whoever writes posts. Pause: Matthew or the client's
   own approver (Cammie). Start, un-pause, budget and end-date changes and the monthly cap: Matthew's own sign-in only (pcAdOwner). ---- */
/** Matthew's own sign-in, really his: admin named Matthew Sharpe, not a Peak home or staff session, not "see through their eyes" */
function pcAdOwner(): bool { global $ADMIN, $HANDOFF, $VIEWAS, $ME, $me; return $ADMIN && !$HANDOFF && !$VIEWAS && $ME === 'Matthew Sharpe' && ($me['via'] ?? '') !== 'staff' && !pcAdCli(); }
function pcAdMayPause(): bool { global $ROLE, $ME, $VIEWAS; return pcAdOwner() || ($ROLE === 'client' && !$VIEWAS && $ME !== 'Claude Check' && inScope(PC_COMPANY)); }
if (in_array($action, ['ads', 'adgeo', 'adinterest', 'adupload', 'adsave', 'adsend', 'adstart', 'adpause', 'adbudget', 'adcap', 'adremove', 'adsplit'], true)) {
    if (!pcAdsOn() || !inScope(PC_COMPANY)) fail('Not found.', 404);
    if ($action === 'ads') {
        if (!empty($_GET['sync']) && !$VIEWAS && pcAdToken() !== '') {   /* read Meta's numbers on open, at most every 2 minutes per ad */
            $due = []; foreach (pcAdsRead()['ads'] as $ad) if (!empty($ad['meta']['ad']) && empty($ad['removed']) && (int) ($ad['synced'] ?? 0) < pcNow() - PC_AD_SYNC_PAGE) $due[] = $ad['id'];
            foreach (array_slice($due, 0, 8) as $aid) pcAdsEdit(function (&$A) use ($aid) { foreach ($A['ads'] as &$ad) if ($ad['id'] === $aid) pcAdSync($ad); unset($ad); });
        }
        $A = pcAdsRead(); $list = []; $gone = [];
        foreach ($A['ads'] as $ad) { if (!empty($ad['removed'])) $gone[] = pcAdView($ad); else $list[] = pcAdView($ad); }
        usort($list, fn($a, $b) => (int) $b['made']['at'] <=> (int) $a['made']['at']);
        $set = pcAdSettings(); $ym = substr(pcAdToday(), 0, 7); $run = 0; foreach ($A['ads'] as $ad) if (($ad['state'] ?? '') === 'active' && empty($ad['removed'])) $run += pcAdMonthMost($ad, $ym);
        out(['ok' => true, 'ads' => $list, 'removed' => array_slice($gone, -20), 'cap' => $set['cap'], 'capSet' => $set['capSet'], 'capBy' => $set['capBy'], 'capAt' => $set['capAt'], 'monthMost' => $run, 'month' => pcWall(pcNow(), 'F Y'),
            'can' => ['make' => !$VIEWER && $ME !== 'Claude Check' && !$VIEWAS, 'pause' => pcAdMayPause(), 'start' => pcAdOwner()], 'token' => pcAdToken() !== '', 'today' => pcAdToday(),
            'places' => PC_AD_PLACES, 'ctas' => PC_AD_CTAS, 'goals' => array_map(fn($g) => $g[1], PC_AD_GOALS), 'interests' => PC_AD_INTERESTS, 'dailyMax' => PC_AD_DAILY_MAX / 100, 'daysMax' => PC_AD_DAYS_MAX]);
    }
    needWriter(); if ($VIEWAS) fail('Look only.', 409, ['why' => 'viewing']);
    if ($action === 'adgeo' || $action === 'adinterest') {   /* read-only searches in Meta's own lists: a city (with its key), an interest */
        $q = pcClean($_GET['q'] ?? '', 60); if (mb_strlen($q) < 2) out(['ok' => true, 'items' => []]);
        $r = $action === 'adgeo' ? pcAdG('GET', 'search', ['type' => 'adgeolocation', 'location_types' => '["city"]', 'country_code' => 'US', 'q' => $q, 'limit' => 8])
                                 : pcAdG('GET', 'search', ['type' => 'adinterest', 'q' => $q, 'limit' => 8]);
        if (pcErr($r) !== '') fail('Meta did not answer the search: ' . pcAdErr($r), 502);
        $items = []; foreach ((array) ($r['data'] ?? []) as $x) $items[] = $action === 'adgeo' ? ['key' => (string) ($x['key'] ?? ''), 'name' => (string) ($x['name'] ?? ''), 'region' => (string) ($x['region'] ?? '')] : ['id' => (string) ($x['id'] ?? ''), 'name' => (string) ($x['name'] ?? ''), 'size' => (int) ($x['audience_size_upper_bound'] ?? 0)];
        out(['ok' => true, 'items' => $items]);
    }
    if (!$isPost) fail('POST required', 405);
    if ($action === 'adupload') {   /* a real photo or video for a new ad (no post): kept in media/ like a post's */
        $f = $_FILES['file'] ?? null; if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) fail('The picture or video did not arrive. Try again.');
        pcStripMeta((string) $f['tmp_name']);
        $m = pcStoreMedia((string) $f['tmp_name'], (string) ($f['name'] ?? ''), ['w' => $body['w'] ?? 0, 'h' => $body['h'] ?? 0, 'sec' => $body['sec'] ?? 0]); if (isset($m['error'])) fail($m['error']);
        out(['ok' => true, 'media' => ['file' => $m['file'], 'url' => $m['url'], 'kind' => pcIsVideo($m) ? 'video' : 'image', 'w' => (int) ($m['w'] ?? 0), 'h' => (int) ($m['h'] ?? 0)]]);
    }
    $client = pcState()['clients'][PC_COMPANY] ?? null; if (!$client) fail('No such client.', 404);
    $aid = (string) ($body['id'] ?? '');
    /** run $fn on one ad under the ads lock; 404 when there is none */
    $withAd = function (callable $fn) use ($aid) {
        return pcAdsEdit(function (&$A) use ($aid, $fn) { foreach ($A['ads'] as $i => &$ad) if ($ad['id'] === $aid && empty($ad['removed'])) { $r = $fn($ad, $A, $i); return $r; } unset($ad); fail('No such ad.', 404); });
    };
    if ($action === 'adsave') {   /* make or change an ad that is not in Meta yet; send: true also sends it to Meta, paused */
        $post = (string) ($body['post'] ?? '');
        if ($post !== '') { $S = pcState(); needPost($S, $post); }
        $go = !empty($body['send']);
        $ad = pcAdsEdit(function (&$A) use ($aid, $body, $post, $ME, $client, $go) {
            if ($aid !== '') { $k = null; foreach ($A['ads'] as $i => $x) if ($x['id'] === $aid && empty($x['removed'])) $k = $i; if ($k === null) fail('No such ad.', 404); $ad = $A['ads'][$k]; if (!empty($ad['meta'])) fail('This ad is already in Meta, so its words and picture stay. Make a new ad to change them (Matthew can change the budget and end date).', 409); }
            else { $ad = pcAdNew($ME, $post !== '' ? $post : null); $k = null; }
            if (($e = pcAdFields($ad, (array) $body)) !== null) fail($e);
            pcAdLog($ad, $ME, $k === null ? 'Made' . ($post !== '' ? ' from post ' . $post : '') . ': ' . pcMoney((int) $ad['daily']) . ' a day, ' . $ad['start'] . ' to ' . $ad['end'] . ' (at most ' . pcMoney(pcAdMost($ad)) . ')' : 'Changed');
            if ($go) pcAdBuild($ad, $client, $ME);
            if ($k === null) $A['ads'][] = $ad; else $A['ads'][$k] = $ad;
            return $ad;
        });
        out(['ok' => true, 'ad' => pcAdView($ad)]);
    }
    if ($action === 'adsend') { $ad = $withAd(function (&$ad) use ($client, $ME) { if (!in_array($ad['state'], ['draft', 'failed', 'building'], true)) fail('This ad is already in Meta.', 409); pcAdBuild($ad, $client, $ME); return $ad; }); out(['ok' => true, 'ad' => pcAdView($ad)]); }
    if ($action === 'adpause') {
        if (!pcAdMayPause()) fail('Only Matthew or the club\'s own approver can pause an ad.', 403);
        $ad = $withAd(function (&$ad) use ($ME) { if (($e = pcAdPause($ad, $ME)) !== null) fail($e, 502); return $ad; }); out(['ok' => true, 'ad' => pcAdView($ad)]);
    }
    if (in_array($action, ['adstart', 'adbudget', 'adcap', 'adsplit'], true) && !pcAdOwner()) {
        pcEvent(['t' => 'ad', 'id' => $aid, 'by' => $ME, 'what' => 'refused: ' . $action . ' (not Matthew\'s own sign-in)']);
        fail('Only Matthew\'s own sign-in can ' . ['adstart' => 'start an ad or spend money', 'adsplit' => 'start the Facebook / Instagram split', 'adbudget' => 'change an ad\'s budget or end date', 'adcap' => 'change the monthly cap'][$action] . '.', 403);
    }
    $said = pcText($body['said'] ?? '', 300);
    if ($action === 'adstart') {
        $ad = $withAd(function (&$ad, $A) use ($body, $ME, $said) {
            $c = (array) ($body['confirm'] ?? []);   /* the numbers on the confirm he pressed must be the numbers now */
            if ((int) ($c['daily'] ?? -1) !== (int) $ad['daily'] || (int) ($c['days'] ?? -1) !== pcAdDays($ad) || (int) ($c['most'] ?? -1) !== pcAdMost($ad)) fail('The amounts changed since you looked. Look again and confirm.', 409);
            if (($e = pcAdStart($ad, $A, $ME, $said)) !== null) fail($e, 409);
            return $ad;
        });
        out(['ok' => true, 'ad' => pcAdView($ad)]);
    }
    if ($action === 'adsplit') {   /* 16 Dec 2026: Start split (ads.php pcAdSplitStart): Facebook only + Instagram only, half each; Matthew only */
        $ad = $withAd(function (&$ad) use ($body, $ME, $said) {
            $c = (array) ($body['confirm'] ?? []); [$f, $i] = pcAdSplitShares((int) $ad['daily']);
            if ((int) ($c['fb'] ?? -1) !== $f || (int) ($c['ig'] ?? -1) !== $i) fail('The amounts changed since you looked. Look again and confirm.', 409);
            if (empty($body['learning'])) fail('Confirm that changing the placements restarts Meta\'s learning on this ad.', 409);
            if (($e = pcAdSplitStart($ad, $ME, $said)) !== null) fail($e, 409);
            return $ad;
        });
        out(['ok' => true, 'ad' => pcAdView($ad)]);
    }
    if ($action === 'adbudget') {
        $ad = $withAd(function (&$ad, $A) use ($body, $ME, $said) {
            if (empty($ad['meta']['adset'])) fail('This ad is not in Meta yet: change it in the form.', 409);
            if (($e = pcAdBudget($ad, $A, (int) round(((float) ($body['daily'] ?? 0)) * 100), (string) ($body['end'] ?? ''), $ME, $said)) !== null) fail($e, 409);
            return $ad;
        });
        out(['ok' => true, 'ad' => pcAdView($ad)]);
    }
    if ($action === 'adcap') {
        $cap = (int) round(((float) ($body['cap'] ?? -1)) * 100); if ($cap < 0 || $cap > 10000000) fail('The cap must be $0 to $100,000 a month.');
        $old = pcAdSettings()['cap']; pcJedit('ads-settings.json', function (&$s) use ($cap, $ME) { $s['cap'] = $cap; $s['capBy'] = $ME; $s['capAt'] = pcNow(); }, 0640);
        pcEvent(['t' => 'ad', 'by' => $ME, 'what' => 'Monthly cap ' . pcMoney($old) . ' -> ' . pcMoney($cap)] + ($said !== '' ? ['said' => $said] : []));
        out(['ok' => true, 'cap' => $cap]);
    }
    if ($action === 'adremove') {   /* a draft goes; an ad made in Meta is only hidden here, and never while it runs */
        pcAdsEdit(function (&$A) use ($aid, $ME) {
            foreach ($A['ads'] as $i => &$ad) if ($ad['id'] === $aid && empty($ad['removed'])) {
                if ($ad['state'] === 'active') fail('Pause it first.', 409);
                if (empty($ad['meta'])) { pcEvent(['t' => 'ad', 'id' => $aid, 'by' => $ME, 'what' => 'Draft deleted']); array_splice($A['ads'], $i, 1); return; }
                $ad['removed'] = ['by' => $ME, 'at' => pcNow()]; pcAdLog($ad, $ME, 'Taken off the list (still paused in Meta)'); return;
            }
            unset($ad); fail('No such ad.', 404);
        });
        out(['ok' => true]);
    }
}

if (!$isPost) fail('POST required', 405);
/* a viewer only looks (2026-12-05 night, Matthew: "view and read only access"): every write is refused here, before anything is read, kept or
   sent: approve, request changes, edit, upload (no file is kept), posting days, Meta and LinkedIn, anything */
if ($VIEWER) fail('This sign-in is view only.', 403);
$id = (string) ($body['id'] ?? '');

/* ---- posts: fields a draft can change; anything that changes what was approved drops the approval ---- */
function applyFields(array &$p, array $b, array $S, bool $new = false): ?string {
    /* a newsletter (2026-12-12, newsletter.php): made as one and stays one; its own fields, email only, no pictures */
    if (array_key_exists('type', $b) && (((string) $b['type'] === 'newsletter') !== pcIsNl($p)) && !($new && (string) $b['type'] === 'newsletter')) return pcIsNl($p) ? 'A newsletter stays a newsletter. Make a new post instead.' : 'A post can\'t become a newsletter. Make a new newsletter instead.';
    if (pcIsNl($p) || ($new && (string) ($b['type'] ?? '') === 'newsletter')) {
        $p['type'] = 'newsletter'; $p['targets'] = ['email']; $p['images'] = [];
        if (array_key_exists('date', $b) || array_key_exists('time', $b)) {
            $d = (string) ($b['date'] ?? ''); $tm = (string) ($b['time'] ?? '');
            if ($d === '' && $tm === '') $p['at'] = null;
            else { $at = pcAt($d, $tm); if ($at === null) return 'That date or time does not look right.'; $p['at'] = $at; unset($p['sendNow']); }   /* a date: no longer "send when approved" */
        }
        $p['nl'] = pcNlFields($b, (array) ($p['nl'] ?? []));
        if (($p['nl']['mode'] ?? '') === 'html' && !pcNlHtmlOk((string) ($p['client'] ?? ''))) return 'This calendar\'s newsletter sender does not take pasted HTML. Use Write it here.';
        if (!pcNlListOk((string) ($p['client'] ?? ''), (string) ($p['nl']['list'] ?? 'everyone'))) return 'This calendar\'s newsletter sender does not have that list.';
        [$p['nl']['body']] = pcNlRewrite((string) $p['nl']['body'], (string) ($p['nl']['mode'] ?? ''));   /* pictures already in the library get our address (16 Dec 2026) */
        if (array_key_exists('note', $b)) $p['note'] = pcText($b['note'], 1000);
        return null;
    }
    if (array_key_exists('type', $b)) { $t = (string) $b['type']; if (!in_array($t, ['single', 'photoset'], true)) return 'Unknown post type.'; $p['type'] = $t; }
    if (array_key_exists('date', $b) || array_key_exists('time', $b)) {
        $d = (string) ($b['date'] ?? ''); $tm = (string) ($b['time'] ?? '');
        if ($d === '' && $tm === '') $p['at'] = null;
        else { $at = pcAt($d, $tm); if ($at === null) return 'That date or time does not look right.'; $p['at'] = $at; }
    }
    if (array_key_exists('targets', $b)) { $t = array_values(array_intersect(pcLiAllowed((string) $p['client']) ? ['fb', 'ig', 'li'] : ['fb', 'ig'], (array) $b['targets'])); $p['targets'] = $t; }   /* + LinkedIn for Surge (2026-11-18) */
    foreach (['fb' => 5000, 'ig' => PC_IG_MAX + 200, 'li' => PC_LI_MAX + 500, 'li_comment' => PC_LI_COMMENT_MAX + 250, 'album' => 120, 'note' => 1000] as $k => $max) if (array_key_exists($k, $b)) $p[$k] = $k === 'album' ? pcClean($b[$k], $max) : pcText($b[$k], $max);
    /* 31 Dec 2026 (Matthew: sponsor posts in Peak's calendar, "Only you" approve them): the sponsor label is set or changed only by Matthew's own
       sign-in or the editor (the laptop loader), never by a client's approver, so a label can't be taken off to approve the post another way */
    if (array_key_exists('sponsor', $b)) { $sp = pcClean($b['sponsor'], 80); if ($sp !== (string) ($p['sponsor'] ?? '')) { if (!pcSponsorSetter()) return 'Only Matthew sets or changes a post\'s sponsor label.'; $p['sponsor'] = $sp; } }
    if (array_key_exists('images', $b)) {   /* reorder, remove or caption the pictures already stored; new ones come through upload */
        $byKey = []; foreach ($p['images'] as $im) $byKey[$im['file'] !== '' ? $im['file'] : $im['url']] = $im;
        $new = [];
        foreach ((array) $b['images'] as $x) { $k = (string) ($x['file'] ?? ''); if (!isset($byKey[$k])) return 'A picture in that list is not one of this post\'s.'; $im = $byKey[$k]; if (array_key_exists('caption', (array) $x)) $im['caption'] = pcText($x['caption'], 1000); $new[] = $im; unset($byKey[$k]); }
        $p['images'] = $new;
    }
    if ($p['type'] === 'single' && count($p['images']) > 1) $p['images'] = array_slice($p['images'], -1);
    return null;
}
/** after a change: approval dropped if what was approved changed; a change request answered if asked */
function afterChange(array &$p, string $before, string $ME, $answer): void {
    if ($p['status'] === 'approved' && pcFingerprint($p) !== $before) { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, $ME, 'Approval dropped: edited after it was approved'); }
    if ($answer && $p['status'] === 'changes') {
        $all = $answer === true || $answer === 'true' || $answer === '1';
        foreach ($p['requests'] as &$r) if (empty($r['answered']) && ($all || $r['id'] === $answer)) $r['answered'] = ['by' => $ME, 'at' => pcNow(), 'how' => 'changed'];
        unset($r);
        if (!pcOpenRequest($p)) { $p['status'] = 'draft'; pcLog($p, $ME, 'Change request answered: back to draft for approval'); pcNoticeDone($p); }
    }
}
/** 30 Nov: a "Waiting on Matthew" line is about the open request: it goes when the request is answered or closed */
function pcNoticeDone(array &$p): void { if (($p['notice']['kind'] ?? '') === 'waiting') $p['notice'] = null; }
function needEditorOrMatthew(string $what): void { global $SCOPE, $ROLE; if ($SCOPE !== null || !in_array($ROLE, ['admin', 'editor'], true)) fail('Only the editor or Matthew ' . $what . '.', 403); }
/** Remove, Bring back, Keep on its date, Skip this day (2026-12-12): whoever writes drafts here (Matthew, a client's approver, the editor, a
    drafter); never a viewer (refused above) and never Claude Check, whose sign-in only reads */
function needWriter(): void { global $ME, $VIEWER; if ($VIEWER || $ME === 'Claude Check') fail('This sign-in only reads. Removing, skipping a day and Keep on its date are for the people who write the posts.', 403); }
function editable(array $p): void {
    if (in_array($p['status'], ['publishing', 'published'], true)) fail('This post has gone (or is going) out, so it cannot change. Facebook and Instagram posts cannot be edited from here.', 409);
    if ($p['status'] === 'failed') fail('Move it back to draft first.', 409);
}

/** who may approve a newsletter: Matthew's own admin sign-in (not Claude Check, not a client's approver, not a Peak home session) */
/* a newsletter has no pictures here (its images are addresses in its words) */
if (in_array($action, ['upload', 'cardorig', 'cardset', 'cardwords'], true) && $id !== '' && pcIsNl(pcState()['posts'][$id] ?? [])) fail('A newsletter has no pictures here: put an image in its words as ![what it shows](https://address).', 409);

/* ---- the newsletter image library (16 Dec 2026): upload (one picture a request; with `post`, that newsletter's matching pictures are swapped
   for ours at once), copy one from another site (a picture on a host that is going away, e.g. Patch's), delete (only while no approved,
   dated or sent newsletter uses it). Whoever writes here; never a viewer (refused above) or Claude Check. ---- */
if (in_array($action, ['nlimgup', 'nlimgfetch', 'nlimgdel', 'nldriveadd'], true)) {
    needWriter(); if ($SCOPE !== null && !$SCOPE) fail('No such client.', 404);
    $match = function (string $pid, string $why) use ($ME): ?array {
        if ($pid === '') return null;
        return pcMutate(function (array &$S) use ($pid, $why, $ME) {
            $p = needPost($S, $pid); if (!pcIsNl($p)) fail('Not a newsletter.', 404); editable($p);
            $before = pcFingerprint($p); [$nb, $n] = pcNlRewrite((string) ($p['nl']['body'] ?? ''), (string) ($p['nl']['mode'] ?? ''));
            if ($n && $nb !== (string) $p['nl']['body']) { $p['nl']['body'] = $nb; pcLog($p, $ME, $why . ': ' . $n . ' picture' . ($n === 1 ? '' : 's') . ' now on our server'); afterChange($p, $before, $ME, null); $S['posts'][$pid] = $p; }
            return pcPostView($S, $p);
        });
    };
    if ($action === 'nlimgdel') {
        $iid = (string) ($body['image'] ?? ''); $gone = null;
        pcMutate(function (array &$S) use ($iid, &$gone) {
            $L = pcNlLib(); $k = null; foreach ($L as $i => $im) if (($im['id'] ?? '') === $iid) $k = $i; if ($k === null) fail('No such picture.', 404);
            $hold = array_values(array_filter(pcNlLibUses($S, $L[$k]), fn($u) => $u['holds']));
            if ($hold) fail('This picture is in ' . count($hold) . ' newsletter' . (count($hold) === 1 ? '' : 's') . ' that ' . (count($hold) === 1 ? 'is' : 'are') . ' approved, scheduled or sent (' . implode('; ', array_map(fn($u) => $u['subject'] ?: '(no subject)', $hold)) . '), so it stays.', 409);
            $gone = $L[$k]; array_splice($L, $k, 1); if (!pcNlLibSave($L)) fail('Could not save that. Try again.', 500);
        });
        if ($gone && preg_match('/^nl-[0-9a-f]{24}\.(jpg|png)$/', (string) $gone['file'])) @unlink(PC_MEDIA_DIR . '/' . $gone['file']);
        out(['ok' => true]);
    }
    $pid = (string) ($body['post'] ?? '');
    if ($pid !== '') { $S0 = pcState(); $p0 = needPost($S0, $pid); if (!pcIsNl($p0)) fail('Not a newsletter.', 404); editable($p0); }
    if ($action === 'nldriveadd') {   /* a Drive picture into the library, through the same store as an upload (16 Dec 2026) */
        if (!pcNlApprover(PC_COMPANY)) fail('Only Matthew and the newsletter\'s approver add from the Drive.', 403);
        $dir = PC_COMPANY !== '' ? pcNlDriveDir(PC_COMPANY) : null; if (!$dir) fail('No Drive copy for this calendar.', 404);
        $iid = (string) ($body['id'] ?? ''); $x = preg_match('/^[0-9a-f]{16}$/', $iid) ? pcNlDriveFind($dir, $iid) : null;
        $src = $x ? $dir . '/files/' . $iid . '.' . $x['ext'] : ''; if (!$x || !is_file($src)) fail('That picture is not in the Drive copy (any more).', 404);
        $t = tempnam(sys_get_temp_dir(), 'nld'); copy($src, $t);
        $nm = preg_replace('/\.(jpe?g|png|webp|heic|heif)$/i', '', basename($x['name'])) . '.' . $x['ext'];
        $im = pcNlStoreImage($t, $nm, $ME); @unlink($t); if (isset($im['error'])) fail($im['error']);
        $post = $match($pid, 'Picture added from Peak\'s Drive (' . $im['name'] . ')');
        out(['ok' => true, 'image' => array_diff_key($im, ['md5' => 1, 'file' => 1]), 'post' => $post]);
    }
    if ($action === 'nlimgfetch') {
        $url = trim((string) ($body['url'] ?? '')); $g = pcNlFetch($url); if (isset($g['error'])) fail($g['error']);
        $im = pcNlStoreImage((string) $g['tmp'], pcNlKey($url), $ME); @unlink((string) $g['tmp']); if (isset($im['error'])) fail($im['error']);
        $post = $match($pid, 'Picture copied from ' . (parse_url($url, PHP_URL_HOST) ?: 'another site'));
        out(['ok' => true, 'image' => array_diff_key($im, ['md5' => 1, 'file' => 1]), 'post' => $post]);
    }
    $f = $_FILES['file'] ?? null;
    if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) fail('The picture did not arrive. Try again' . (($f['error'] ?? 0) === UPLOAD_ERR_INI_SIZE ? ' (it is over the upload limit)' : '') . '.');
    $im = pcNlStoreImage((string) $f['tmp_name'], (string) ($f['name'] ?? ''), $ME); if (isset($im['error'])) fail($im['error']);
    $post = $match($pid, 'Picture uploaded (' . $im['name'] . ')');
    out(['ok' => true, 'image' => array_diff_key($im, ['md5' => 1, 'file' => 1]), 'post' => $post]);
}

switch ($action) {
    case 'create': {
        $cid = (string) ($body['client'] ?? '');
        $r = pcMutate(function (array &$S) use ($cid, $body, $ME) {
            $c = needClient($S, $cid); if (!empty($c['archived'])) fail('This client is archived.', 409);
            $src = pcClean($body['src'] ?? '', 120);
            if ($src !== '') foreach ($S['posts'] as $q) if ($q['client'] === $cid && $q['src'] === $src && $q['status'] !== 'removed') return ['dup' => $q['id']];
            $p = pcNewPost($cid, ['src' => $src], $ME);
            if (($e = applyFields($p, $body, $S, true)) !== null) fail($e);
            if (!array_key_exists('date', $body) && empty($body['unscheduled']) && !pcIsNl($p)) { $s = pcFreeSlot($S, $cid, pcNow(), $p['type']); if ($s) $p['at'] = $s['at']; }   /* a newsletter takes no post slot */
            pcLog($p, $ME, (pcIsNl($p) ? 'Newsletter made as a draft' : 'Made as a draft') . ($src !== '' ? ' (' . $src . ')' : ''));
            $S['posts'][$p['id']] = $p; return ['id' => $p['id']];
        });
        out(['ok' => true] + $r);
    }
    case 'edit': {
        $p = pcMutate(function (array &$S) use ($id, $body, $ME) {
            $p = needPost($S, $id); editable($p);
            $before = pcFingerprint($p); $note = $p['note'];
            if (($e = applyFields($p, $body, $S)) !== null) fail($e);
            if (pcFingerprint($p) !== $before || $p['note'] !== $note) pcLog($p, $ME, 'Edited');
            afterChange($p, $before, $ME, $body['answer'] ?? null);
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'upload': {   /* multipart: id, file, [replace = index], [answer = request id] */
        $f = $_FILES['file'] ?? null;
        if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) {   /* over post_max_size PHP drops the whole form, so nothing arrives at all */
            $big = ($f && in_array($f['error'] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) || (!$f && !$body && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0);
            fail($big ? 'That file is over the upload limit (' . pcVideoCaps()['uploadMB'] . ' MB). Phone videos: record in 1080p, under 90 seconds.' : 'The picture or video did not arrive. Try again.', $big ? 413 : 400);
        }
        $S0 = pcState(); $p0 = needPost($S0, $id); editable($p0);
        /* a designed card drawn with a new photo behind its words (2026-11-19): the card as drawn in the page comes as `file`, the photo as
           `cardbg` (left out when only its place or tint changed), where it sits as `cardpos` */
        $cardAsk = isset($body['cardpos']) || isset($_FILES['cardbg']); $bg = null;
        if ($cardAsk) {
            if (!is_array($p0['card'] ?? null) || $p0['type'] !== 'single') fail('This post has no designed card to put a photo on.', 409);
            $g = $_FILES['cardbg'] ?? null;
            if ($g && ($g['error'] ?? 1) === UPLOAD_ERR_OK) { pcStripMeta((string) $g['tmp_name']); $bg = pcStoreImage((string) $g['tmp_name'], (string) ($g['name'] ?? '')); if (isset($bg['error'])) fail('The photo: ' . $bg['error']); }
            elseif ($g || empty($p0['card']['bg'])) fail('The photo for the card did not arrive. Try again.');
        }
        $img = pcStoreMedia((string) $f['tmp_name'], (string) ($f['name'] ?? ''), ['w' => $body['w'] ?? 0, 'h' => $body['h'] ?? 0, 'sec' => $body['sec'] ?? 0]); if (isset($img['error'])) fail($img['error']);   /* + video (2026-11-05) */
        if ($cardAsk && pcIsVideo($img)) fail('A card is a picture, not a video.');
        $p = pcMutate(function (array &$S) use ($id, $img, $body, $ME, $cardAsk, $bg) {
            $p = needPost($S, $id); editable($p); $before = pcFingerprint($p); $old = null; $oldBg = '';
            if (pcIsVideo($img) && $p['type'] !== 'single') fail('A video goes in its own post, not a photo set.');
            if ($cardAsk) {
                if (!is_array($p['card'] ?? null) || $p['type'] !== 'single') fail('This post has no designed card to put a photo on.', 409);
                if ($bg) { $oldBg = (string) ($p['card']['bg']['file'] ?? ''); $p['card']['bg'] = ['file' => $bg['file'], 'url' => $bg['url'], 'w' => $bg['w'], 'h' => $bg['h'], 'md5' => $bg['md5']]; }
                $p['card']['pos'] = pcCardPos($body['cardpos'] ?? [], $p['card']); $p['card']['made'] = $img['md5'] ?? null;
                pcLog($p, $ME, $bg ? 'Card photo changed' : 'Card photo moved');
            }
            $rep = isset($body['replace']) && $body['replace'] !== '' ? (int) $body['replace'] : null;
            if (isset($body['caption'])) $img['caption'] = pcText($body['caption'], 1000);
            if ($p['type'] === 'single') { $old = $p['images'][0] ?? null; $p['images'] = [$img]; }
            elseif ($rep !== null && isset($p['images'][$rep])) { $old = $p['images'][$rep]; $img['caption'] = $img['caption'] ?: (string) ($old['caption'] ?? ''); $p['images'][$rep] = $img; }
            else { if (count($p['images']) >= 10) fail('A photo set holds at most 10 pictures.'); $p['images'][] = $img; }
            pcLog($p, $ME, (pcIsVideo($img) ? 'Video ' : 'Picture ') . ($old ? 'replaced' : 'added') . ($img['name'] !== '' ? ' (' . $img['name'] . ')' : ''));
            afterChange($p, $before, $ME, $body['answer'] ?? null);
            $S['posts'][$id] = $p;
            if ($old) pcDropUnused($S, $p, $old);
            if ($oldBg !== '') pcDropMediaIfUnused($S, $oldBg);
            return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'cardorig': {   /* "Put the original card back" (2026-11-19): the picture the card was loaded with, a picture change like any other */
        $p = pcMutate(function (array &$S) use ($id, $body, $ME) {
            $p = needPost($S, $id); editable($p); $c = $p['card'] ?? null;
            if (!is_array($c) || empty($c['orig']['file']) || $p['type'] !== 'single') fail('This post has no original card to put back.', 409);
            if (!is_file(PC_MEDIA_DIR . '/' . $c['orig']['file'])) fail('The original card\'s file is gone.', 409);
            $old = $p['images'][0] ?? null; if ($old && ($old['file'] ?? '') === $c['orig']['file']) fail('The original card is already the picture.', 409);
            $before = pcFingerprint($p); $oldBg = (string) ($c['bg']['file'] ?? '');
            $p['images'] = [['caption' => ''] + $c['orig']]; $p['card']['bg'] = null; $p['card']['pos'] = null; $p['card']['made'] = null;
            pcLog($p, $ME, 'Original card put back');
            afterChange($p, $before, $ME, $body['answer'] ?? null);
            $S['posts'][$id] = $p;
            if ($old) pcDropUnused($S, $p, $old);
            if ($oldBg !== '') pcDropMediaIfUnused($S, $oldBg);
            return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'cardset': {   /* the laptop (editor) or Matthew gives a designed card its recipe: multipart id, recipe (JSON), overlay (PNG), [orig=keep], [expect_md5 / expect_bytes] */
        if ($SCOPE !== null || !in_array($ROLE, ['admin', 'editor'], true)) fail('Only the editor or Matthew sets up a card.', 403);
        $rec = pcCardRecipe($body['recipe'] ?? ''); if (!$rec) fail('That card recipe does not look right.');
        $f = $_FILES['overlay'] ?? null; if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) fail('The card\'s text layer did not arrive.');
        $info = @getimagesize((string) $f['tmp_name']);
        if (($info[2] ?? 0) !== IMAGETYPE_PNG || (int) $info[0] !== $rec['w'] || (int) $info[1] !== $rec['h']) fail('The text layer must be a PNG the size of the card.');
        $S0 = pcState(); $p0 = needPost($S0, $id); editable($p0);
        $ov = pcStoreImage((string) $f['tmp_name'], 'card-layer.png'); if (isset($ov['error'])) fail($ov['error']);
        $p = pcMutate(function (array &$S) use ($id, $body, $ME, $rec, $ov) {
            $p = needPost($S, $id); editable($p); $im = $p['images'][0] ?? null;
            if ($p['type'] !== 'single' || !$im || pcIsVideo($im)) fail('A card recipe goes on a post with one picture.', 409);
            $em = (string) ($body['expect_md5'] ?? ''); $eb = (int) ($body['expect_bytes'] ?? 0);
            if (($em !== '' && !empty($im['md5']) && $im['md5'] !== $em) || ($em !== '' && empty($im['md5']) && $eb && (int) ($im['bytes'] ?? 0) !== $eb)) fail('This post\'s picture is not the card the recipe was made from.', 409);
            $old = is_array($p['card'] ?? null) ? $p['card'] : null; $keep = $old && !empty($old['orig']['file']) && ($body['orig'] ?? '') === 'keep';
            $rec['overlay'] = ['file' => $ov['file'], 'url' => $ov['url'], 'md5' => $ov['md5']];
            $rec['orig'] = $keep ? $old['orig'] : $im; $rec['bg'] = $keep ? ($old['bg'] ?? null) : null; $rec['pos'] = $keep ? ($old['pos'] ?? null) : null; $rec['made'] = $keep ? ($old['made'] ?? null) : null;
            $rec['set'] = ['by' => $ME, 'at' => pcNow()];
            $p['card'] = $rec; pcLog($p, $ME, 'Card set up for Change photo (' . $rec['tpl'] . ')');
            $S['posts'][$id] = $p;
            if ($old) foreach (['overlay', 'orig', 'bg'] as $k) if (!empty($old[$k]['file'])) pcDropMediaIfUnused($S, (string) $old[$k]['file']);
            return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'cardwords': {   /* 30 Nov 2026 (Jen's "!" on the Thanksgiving card sat unanswered past Thanksgiving): a designed card drawn again with new
        words by its month's build script (pc.mjs answer --card-words, editor or Matthew only). Multipart: id, recipe (JSON with the new words),
        overlay (PNG: the new words layer), card (PNG: the new card, its new original), file (only when the card has a photo behind it now: the
        new words drawn over that same photo), [answer]. A picture change like any other: the approval drops, an answer sends it back to draft. */
        needEditorOrMatthew('changes the words on a card');
        $rec = pcCardRecipe($body['recipe'] ?? ''); if (!$rec || empty($rec['words'])) fail('That card recipe does not look right.');
        $S0 = pcState(); $p0 = needPost($S0, $id); editable($p0); $c0 = $p0['card'] ?? null;
        if (!is_array($c0) || $p0['type'] !== 'single') fail('This post has no designed card.', 409);
        if ($rec['tpl'] !== $c0['tpl'] || $rec['w'] !== (int) $c0['w'] || $rec['h'] !== (int) $c0['h'] || $rec['src'] !== (string) ($c0['src'] ?? '')) fail('That is not this card\'s design.', 409);
        $withBg = !empty($c0['bg']);
        foreach (['overlay' => 'The card\'s text layer', 'card' => 'The new card'] + ($withBg ? ['file' => 'The card with its photo'] : []) as $k => $what) {
            $f = $_FILES[$k] ?? null; if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) fail($what . ' did not arrive.');
            $info = @getimagesize((string) $f['tmp_name']); $t = (int) ($info[2] ?? 0);
            if (!($k === 'file' ? in_array($t, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true) : $t === IMAGETYPE_PNG) || (int) ($info[0] ?? 0) !== $rec['w'] || (int) ($info[1] ?? 0) !== $rec['h']) fail($what . ' must be a ' . ($k === 'file' ? 'picture' : 'PNG') . ' the size of the card.');
        }
        $ov = pcStoreImage((string) $_FILES['overlay']['tmp_name'], 'card-layer.png'); if (isset($ov['error'])) fail($ov['error']);
        $cd = pcStoreImage((string) $_FILES['card']['tmp_name'], 'card.png'); if (isset($cd['error'])) fail($cd['error']);
        $mk = $withBg ? pcStoreImage((string) $_FILES['file']['tmp_name'], 'card.jpg') : null; if ($mk && isset($mk['error'])) fail($mk['error']);
        $p = pcMutate(function (array &$S) use ($id, $body, $ME, $rec, $ov, $cd, $mk) {
            $p = needPost($S, $id); editable($p); $old = $p['card'] ?? null;
            if (!is_array($old) || $p['type'] !== 'single' || !empty($old['bg']) !== (bool) $mk) fail('The card changed while it was being drawn. Try again.', 409);
            $before = pcFingerprint($p); $oldIm = $p['images'][0] ?? null;
            $rec['overlay'] = ['file' => $ov['file'], 'url' => $ov['url'], 'md5' => $ov['md5']]; $rec['orig'] = $cd;
            $rec['bg'] = $mk ? $old['bg'] : null; $rec['pos'] = $mk ? ($old['pos'] ?? null) : null; $rec['made'] = $mk ? $mk['md5'] : null; $rec['set'] = ['by' => $ME, 'at' => pcNow()];
            $p['card'] = $rec; $p['images'] = [$mk ?: $cd];
            pcLog($p, $ME, 'Card words changed (' . mb_substr((string) $rec['title'], 0, 120) . ')');
            afterChange($p, $before, $ME, $body['answer'] ?? null);
            $S['posts'][$id] = $p;
            if ($oldIm) pcDropUnused($S, $p, $oldIm);
            foreach (['overlay', 'orig'] as $k) if (!empty($old[$k]['file'])) pcDropMediaIfUnused($S, (string) $old[$k]['file']);
            return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'notice': {   /* 30 Nov 2026: a line the approver sees on the post (its card in the calendar and the top of the post), e.g. "Waiting on
        Matthew: ...", put there by the request helper when it can't make a change, or a plain note such as "This missed its date". Editor or
        Matthew only; text "" takes it off. kind "waiting" goes by itself when the change request is answered or closed. Not part of the
        fingerprint: it changes nothing that goes out. */
        needEditorOrMatthew('puts a notice on a post');
        $text = pcText($body['text'] ?? '', 300); $kind = ($body['kind'] ?? '') === 'waiting' ? 'waiting' : 'info';
        $p = pcMutate(function (array &$S) use ($id, $text, $kind, $ME) {
            $p = needPost($S, $id);
            if ($text === '') { if (!empty($p['notice'])) { $p['notice'] = null; pcLog($p, $ME, 'Notice taken off'); } }
            else {
                if ($kind === 'waiting' && !pcOpenRequest($p)) fail('There is no open change request to wait on.', 409);
                $p['notice'] = ['text' => $text, 'kind' => $kind, 'by' => $ME, 'at' => pcNow()]; pcLog($p, $ME, 'Notice: ' . mb_substr($text, 0, 140));
            }
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'approve': {   /* one post, one tap, an approver only (Matthew, or a client's own approver for its own posts) */
        needApprover();
        $p = pcMutate(function (array &$S) use ($id, $ME) {
            $p = needPost($S, $id);
            if (pcIsNl($p) && !pcNlApprover((string) $p['client'])) fail(pcNlSender((string) $p['client'])['approvers'] ?? [] ? 'Only Matthew\'s or ' . implode(', ', pcNlSender((string) $p['client'])['approvers']) . '\'s own sign-in approves a newsletter.' : 'Only Matthew\'s own sign-in approves a newsletter.', 403);
            if (pcIsNl($p) && ($ni = pcNlCall((string) $p['client'], 'info', [], 30)) && isset($ni['ready']) && !$ni['ready']) fail('The newsletter sender is not on yet, so this can\'t be approved: ' . (string) (($ni['blockers'] ?? [])[0] ?? 'not ready') . ' Nothing was sent.', 409);   /* 16 Dec 2026: Peak's sender says whether it could send */   /* 2026-12-12: newsletters were always his approval */
            if ((string) ($p['sponsor'] ?? '') !== '' && !pcSponsorApprover()) fail('Only Matthew\'s own sign-in approves a sponsor post.', 403);   /* 31 Dec 2026 */
            if ($p['status'] !== 'draft') fail($p['status'] === 'changes' ? 'A change request is still open.' : 'Only a draft can be approved.', 409);
            if (($fp = (string) ($GLOBALS['body']['fingerprint'] ?? '')) !== '' && $fp !== pcFingerprint($p)) fail('This post changed since you opened it. Look at it again before approving.', 409);
            if (pcIsNl($p) && ($fp === '' || ($GLOBALS['body']['seen'] ?? '') !== $fp)) fail('Open the newsletter\'s preview before approving it, so what you approve is what you saw.', 409);
            if ($why = pcProblems($S, $p)) fail(implode(' ', $why), 409);
            $now0 = !$p['at'] && pcNlSendNow($p); if ($now0) $p['at'] = pcNow();   /* send when approved (16 Dec 2026): it goes at the runner's next pass */
            $p['status'] = 'approved'; $p['approval'] = ['by' => $ME, 'at' => pcNow(), 'hash' => pcFingerprint($p)];
            pcLog($p, $ME, $now0 ? 'Approved: sends now (at the next pass, within 5 minutes)' : 'Approved for ' . pcWall((int) $p['at']));
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'unapprove': {
        needApprover();
        $p = pcMutate(function (array &$S) use ($id, $ME) {
            $p = needPost($S, $id); if ($p['status'] !== 'approved') fail('It is not approved.', 409);
            $p['status'] = 'draft'; $p['approval'] = null; if (pcNlSendNow($p)) $p['at'] = null; pcLog($p, $ME, 'Unapproved'); $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'request': {   /* "Request changes": what to change in the picture or the words; the post cannot be approved until it is answered */
        needApprover(); $text = pcText($body['text'] ?? '', 2000); if ($text === '') fail('Say what should change.');
        /* + 1-3 photos (2026-11-19), multipart photos[]: kept privately, for whoever answers the request (e.g. a new card background) */
        $photos = []; $fl = $_FILES['photos'] ?? null;
        if ($multipart && $fl) {
            $n = is_array($fl['name']) ? count($fl['name']) : 1; if ($n > PC_REQ_PHOTOS) fail('Attach at most ' . PC_REQ_PHOTOS . ' photos.');
            $S0 = pcState(); $p0 = needPost($S0, $id); if (in_array($p0['status'], ['publishing', 'published'], true)) fail('This post has gone out already.', 409);
            for ($i = 0; $i < $n; $i++) {
                $e = is_array($fl['error']) ? $fl['error'][$i] : $fl['error'];
                if ($e !== UPLOAD_ERR_OK) { foreach ($photos as $x) @unlink(pcDir('reqphotos') . '/' . $x['file']); fail('A photo did not arrive. Try again.'); }
                $ph = pcStoreReqPhoto((string) (is_array($fl['tmp_name']) ? $fl['tmp_name'][$i] : $fl['tmp_name']), (string) (is_array($fl['name']) ? $fl['name'][$i] : $fl['name']));
                if (isset($ph['error'])) { foreach ($photos as $x) @unlink(pcDir('reqphotos') . '/' . $x['file']); fail($ph['error']); }
                $photos[] = $ph;
            }
        }
        $p = pcMutate(function (array &$S) use ($id, $text, $ME, $photos) {
            $p = needPost($S, $id); if (in_array($p['status'], ['publishing', 'published'], true)) fail('This post has gone out already.', 409);
            if ($p['status'] === 'failed') { $p['emailed'] = false; $p['errors'] = []; }   /* 29 Nov: a failed post leaves "failed" here too (as Back to draft does), so a second failure after it is approved again is emailed */
            $p['requests'][] = ['id' => pcId('r'), 'text' => $text, 'by' => $ME, 'at' => pcNow(), 'answered' => null] + ($photos ? ['photos' => $photos] : []);
            if ($p['status'] === 'approved') pcLog($p, $ME, 'Approval dropped: changes requested');
            $p['status'] = 'changes'; $p['approval'] = null; pcLog($p, $ME, 'Changes requested: ' . mb_substr($text, 0, 140) . ($photos ? ' (+' . count($photos) . ' photo' . (count($photos) > 1 ? 's' : '') . ')' : ''));
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'withdraw': {   /* an approver closes the request without a new version (fixed by hand, or a change of mind) */
        needApprover();
        $p = pcMutate(function (array &$S) use ($id, $ME) {
            $p = needPost($S, $id); if ($p['status'] !== 'changes') fail('No open change request.', 409);
            foreach ($p['requests'] as &$r) if (empty($r['answered'])) $r['answered'] = ['by' => $ME, 'at' => pcNow(), 'how' => 'closed'];
            unset($r); $p['status'] = 'draft'; pcNoticeDone($p); pcLog($p, $ME, 'Change request closed'); $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'todraft': {
        needApprover();
        $p = pcMutate(function (array &$S) use ($id, $ME) {
            $p = needPost($S, $id); if ($p['status'] !== 'failed') fail('Only a failed post goes back to draft this way.', 409);
            $p['status'] = 'draft'; $p['approval'] = null; $p['emailed'] = false; $p['errors'] = [];
            pcLog($p, $ME, 'Back to draft after the failure' . ($p['done'] ? ' (already went: ' . implode(', ', array_map(fn($k) => pcPlace((string) $k), array_keys($p['done']))) . '; not sent again)' : ''));
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $p]);
    }
    case 'remove': {   /* 2026-12-12: any post that has not gone out (an approved one too: its approval goes with it); kept as Removed, never deleted */
        needWriter();
        $r = pcMutate(function (array &$S) use ($id, $ME) {
            $p = needPost($S, $id); if (in_array($p['status'], ['publishing', 'published'], true)) fail('It has gone out (or is going out now), so it stays.', 409);
            pcRemoveOut($p, $ME); $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $r]);
    }
    case 'restore': {   /* "Bring back": a removed post becomes a draft on its own date, needing approval again */
        needWriter();
        $r = pcMutate(function (array &$S) use ($id, $ME) {
            $p = $S['posts'][$id] ?? null; if (!$p || $p['status'] !== 'removed' || !inScope((string) $p['client'])) fail('No such removed post.', 404);
            if (($e = pcBringBack($p, $ME)) !== null) fail($e, 409);
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $r]);
    }
    case 'pin': {   /* "Keep on its date" (tournaments, events, holidays): Skip this day and roll forward never move it. Not part of the fingerprint. */
        needWriter(); $on = !empty($body['on']); $why = pcClean($body['why'] ?? '', 120);
        $r = pcMutate(function (array &$S) use ($id, $on, $why, $ME) {
            $p = needPost($S, $id);
            if ($on) { $p['pinned'] = ['why' => $why, 'at' => pcNow(), 'by' => $ME]; pcLog($p, $ME, 'Keep on its date: on' . ($why !== '' ? ' (' . $why . ')' : '') . '. Skip this day never moves it'); }
            elseif (!empty($p['pinned'])) { unset($p['pinned']); pcLog($p, $ME, 'Keep on its date: off. It moves with the schedule again'); }
            $S['posts'][$id] = $p; return pcPostView($S, $p);
        });
        out(['ok' => true, 'post' => $r]);
    }
    case 'skip': {   /* "Skip this day": {client, day, [go: true, hash]}; without go only the preview, with go the moves (the hash of the preview looked at) */
        needWriter(); $cid = (string) ($body['client'] ?? ''); $day = (string) ($body['day'] ?? '');
        if (empty($body['go'])) { $S = pcState(); needClient($S, $cid); $plan = pcSkipPlan($S, $cid, $day); if (isset($plan['error'])) fail($plan['error']); out(['ok' => true, 'plan' => $plan]); }
        $r = pcMutate(function (array &$S) use ($cid, $day, $body, $ME) {
            $c = needClient($S, $cid); if (!empty($c['archived'])) fail('This client is archived.', 409);
            $x = pcSkipDo($S, $cid, $day, (string) ($body['hash'] ?? ''), $ME);
            if (isset($x['error'])) { http_response_code((int) ($x['code'] ?? 400)); out(['ok' => false, 'error' => $x['error']] + (isset($x['plan']) ? ['plan' => $x['plan']] : [])); }
            return $x;
        });
        out(['ok' => true, 'skip' => $r]);
    }
    case 'skipundo': {   /* Undo a skip (from the Skipped days list), until something of that client has gone out */
        needWriter(); $sid = (string) ($body['skip'] ?? '');
        $r = pcMutate(function (array &$S) use ($sid, $ME) {
            $k = null; foreach ((array) ($S['skips'] ?? []) as $x) if ($x['id'] === $sid) $k = $x;
            if (!$k || !inScope((string) $k['client'])) fail('No such skip.', 404);
            $x = pcSkipUndo($S, $sid, $ME); if (isset($x['error'])) fail($x['error'], (int) ($x['code'] ?? 409));
            return $x;
        });
        out($r);
    }

    /* ---- clients (Matthew only): name, colour, the Page and Instagram account, the default days and times, the rules note.
       A client sign-in may change only the default days and times of its own client: never the name, Page, Instagram, connection or token,
       never archive, never add a client. Anything else in what it sends is refused, not ignored, so nothing looks saved that was not. ---- */
    case 'client': {
        if ($DRAFTER) fail('Only an approver\'s sign-in can change the posting days. This one writes drafts.', 403);   /* 2026-12-09 */
        if ($SCOPE !== null) {
            if ($id === '') fail('Only Matthew\'s sign-in can add a client.', 403);
            needClient(pcState(), $id);
            if (array_diff(array_keys($body), ['id', 'slots'])) fail('This sign-in can change only the posting days and times.', 403);
            $slots = slotsFrom($body['slots'] ?? []);
            $r = pcMutate(function (array &$S) use ($id, $slots, $ME) {
                needClient($S, $id); $S['clients'][$id]['slots'] = $slots;
                pcEvent(['t' => 'client', 'id' => $id, 'by' => $ME, 'what' => 'posting days: ' . implode(', ', array_map(fn($s) => PC_DAYS[$s['d']] . ' ' . $s['t'] . ($s['type'] === 'photoset' ? ' (photo set)' : ''), $slots))]);
                return pcClientView($S['clients'][$id]);
            });
            out(['ok' => true, 'client' => $r]);
        }
        needAdmin();
        $name = pcClean($body['name'] ?? '', 60); if ($name === '') fail('Give the client a name.');
        $color = preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($body['color'] ?? '')) ? strtolower((string) $body['color']) : '#13294b';
        $conn = ($body['conn'] ?? 'pipeline') === 'own' ? 'own' : 'pipeline';
        $slots = slotsFrom($body['slots'] ?? []);
        $pageId = preg_replace('/\D/', '', (string) ($body['page_id'] ?? '')); $igLinked = ($body['ig_id'] ?? '') === 'linked'; $igId = preg_replace('/\D/', '', (string) ($body['ig_id'] ?? ''));
        $token = trim((string) ($body['token'] ?? ''));
        /* where it posts, checked against Meta now: a Page the token sees (or the client's own Page token), and only the Instagram account linked to that Page */
        $pageName = ''; $igUser = '';
        if ($conn === 'own') {
            $tok = $token !== '' ? $token : ($id !== '' ? pcClientToken($id) : '');
            if ($tok === '') fail('Paste the client\'s Page access token.');
            $m = pcGraph('GET', 'me', ['fields' => 'id,name,instagram_business_account{id,username}', 'access_token' => $tok]);
            if ($e = pcErr($m)) fail('That Page token did not work: ' . $e);
            $pageId = (string) $m['id']; $pageName = (string) ($m['name'] ?? ''); $lig = $m['instagram_business_account'] ?? null;
            if ($igLinked) { if (!$lig) fail('No Instagram account is linked to that Page.'); $igId = (string) $lig['id']; }
        } elseif ($pageId !== '') {
            $live = pcPipelinePages(); if (isset($live['error'])) fail('Could not read the Pages from Meta: ' . $live['error']);
            $pg = $live['pages'][$pageId] ?? null; if (!$pg) fail('That Page is not one the Meta token can post to. The client adds Matthew\'s business as a partner on the Page first, or use the client\'s own Page token.');
            $pageName = (string) $pg['name']; $lig = $pg['instagram_business_account'] ?? null;
        } else $lig = null;
        if ($igId !== '') { if (!$lig || (string) $lig['id'] !== $igId) fail('That Instagram account is not the one linked to the Page.'); $igUser = (string) ($lig['username'] ?? ''); }
        $r = pcMutate(function (array &$S) use ($id, $name, $color, $conn, $slots, $pageId, $pageName, $igId, $igUser, $body, $ME, $token) {
            foreach ($S['clients'] as $o) if ($o['id'] !== $id && empty($o['archived'])) {
                if ($pageId !== '' && $o['page_id'] === $pageId) fail('That Page is already assigned to ' . $o['name'] . '.', 409);
                if ($igId !== '' && $o['ig_id'] === $igId) fail('That Instagram account is already assigned to ' . $o['name'] . '.', 409);
            }
            $new = $id === '';
            if ($new && PC_COMPANY !== '') { if (isset($S['clients'][PC_COMPANY])) fail('This calendar already has its company. Each company has its own calendar.', 409); $id = PC_COMPANY; }   /* 2026-12-09 */
            elseif ($new) { $base = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-') ?: 'client'; $id = $base; $n = 2; while (isset($S['clients'][$id])) $id = $base . '-' . $n++; }
            elseif (!isset($S['clients'][$id])) fail('No such client.', 404);
            $c = $S['clients'][$id] ?? ['id' => $id, 'archived' => false, 'created' => ['by' => $ME, 'at' => pcNow()]];
            $moved = !$new && ($c['page_id'] !== $pageId || $c['ig_id'] !== $igId || ($c['conn'] ?? 'pipeline') !== $conn);
            $c = array_merge($c, ['name' => $name, 'color' => $color, 'conn' => $conn, 'slots' => $slots, 'page_id' => $pageId, 'page_name' => $pageName, 'ig_id' => $igId, 'ig_user' => $igUser, 'rules' => pcText($body['rules'] ?? '', 2000)]);
            $S['clients'][$id] = $c;
            if ($conn === 'own' && $token !== '' && !pcSaveClientToken($id, $token)) fail('Could not save the token.', 500);
            if ($moved) foreach ($S['posts'] as &$p) if ($p['client'] === $id && $p['status'] === 'approved') { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, $ME, 'Approval dropped: the client\'s Page or Instagram account changed'); }
            unset($p);
            pcEvent(['t' => 'client', 'id' => $id, 'by' => $ME, 'what' => $new ? 'added' : 'edited']);
            return pcClientView($c);
        });
        out(['ok' => true, 'client' => $r]);
    }
    /* ---- LinkedIn (2026-11-18), Matthew only: start Connect, pick the Page, disconnect. The return from LinkedIn is api/linkedin-oauth.php. ---- */
    case 'liconnect': {
        needAdmin(); $c = needClient(pcState(), $id); if (!pcLiAllowed($id)) fail('LinkedIn is only set up for Surge.', 404);
        $r = pcLiStart($id, $ME); if (isset($r['error'])) fail($r['error'], 409);
        out(['ok' => true, 'url' => $r['url']]);
    }
    case 'lipick': {
        needAdmin(); needClient(pcState(), $id); if (!pcLiAllowed($id)) fail('LinkedIn is only set up for Surge.', 404);
        $r = pcLiPick($id, preg_replace('/\D/', '', (string) ($body['org'] ?? '')), $ME); if (isset($r['error'])) fail($r['error'], 409);
        out(['ok' => true, 'li' => pcLiView(pcState()['clients'][$id])]);
    }
    case 'lidisconnect': {
        needAdmin(); needClient(pcState(), $id); if (!pcLiAllowed($id)) fail('LinkedIn is only set up for Surge.', 404);
        pcLiDisconnect($id, $ME); out(['ok' => true, 'li' => pcLiView(pcState()['clients'][$id])]);
    }
    case 'clientarchive': {
        needAdmin(); $on = !empty($body['archived']);
        $r = pcMutate(function (array &$S) use ($id, $on, $ME) {
            $c = needClient($S, $id);
            if (!$on) foreach ($S['clients'] as $o) if ($o['id'] !== $id && empty($o['archived']) && (($c['page_id'] !== '' && $o['page_id'] === $c['page_id']) || ($c['ig_id'] !== '' && $o['ig_id'] === $c['ig_id']))) fail('Its Page or Instagram account is now assigned to ' . $o['name'] . '.', 409);
            $S['clients'][$id]['archived'] = $on;
            if ($on) foreach ($S['posts'] as &$p) if ($p['client'] === $id && $p['status'] === 'approved') { $p['status'] = 'draft'; $p['approval'] = null; pcLog($p, $ME, 'Approval dropped: client archived'); }
            unset($p); pcEvent(['t' => 'client', 'id' => $id, 'by' => $ME, 'what' => $on ? 'archived' : 'restored']);
            return pcClientView($S['clients'][$id]);
        });
        out(['ok' => true, 'client' => $r]);
    }
}
fail('Unknown action.', 404);
