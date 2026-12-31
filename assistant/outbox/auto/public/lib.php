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
 *                                       u.php (unsubscribe), a.php (brand images), cli.php (command line only), library.json (templates),
 *                                       tracking.php + o.php (open image) + r.php (counted links), 7 Dec 2026
 *   outbox-auto-data/ (0700, beside public_html, never in git)
 *       users.json, sessions.json, tries.json            people who can sign in (besides Matthew's Outbox sign-in) and their roles
 *       ws/<id>/workspace.json                           brand kit, sender, address, rules, connector, sending settings, on/off
 *       ws/<id>/automations.json                         the automations, their steps and word versions, approval record, history
 *       ws/<id>/people.json                              the connector's facts (only what the rules need)
 *       ws/<id>/suppress.json                            who is never emailed: member ids and sha256 of addresses
 *       ws/<id>/ledger.json                              shadow: who would have got which step, by day (for once-only and caps)
 *       ws/<id>/shadow/<Y-m-d>.json                      each day's readout
 *       ws/<id>/assets/                                  the workspace's own logo files (served by a.php)
 *       ws/<id>/photos/<32 hex>.jpg                      photos uploaded for photo blanks (14 Dec 2026; a.php ?p=, oaPhotoStore)
 *       ws/<id>/log.jsonl                                every change, with who and when
 *       ws/<id>/track/sends.jsonl, events.jsonl          opens and clicks of emails really sent (tracking.php; never an address or IP) */
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once dirname(__DIR__) . '/lib.php';   /* Outbox: obNow, obRoot, obSignedIn, obTestOk */
require_once __DIR__ . '/render.php';
require_once __DIR__ . '/send.php';
require_once __DIR__ . '/connectors.php';
require_once __DIR__ . '/tracking.php';   /* opens and clicks (7 Dec 2026, PK-45) */
require_once __DIR__ . '/brand.php';   /* the brand redraft (14 Dec 2026): Peak's emails redrafted to Cammie's brand guide */

const OA_PATH = OB_PATH . '/auto';
const OA_ROLES = ['owner', 'editor', 'approver', 'viewer'];
const OA_STATES = ['Draft', 'Shadow', 'Awaiting approval', 'Approved'];   /* Live comes after Approved, once a sender exists */
const OA_KINDS = ['opted-in', 'cold'];
/* 2 Dec 2026 (Matthew, Peak): what an email is FOR. A service email is about something the person booked or their own membership (a class
 * reminder, a plan welcome, a payment that didn't go through): it goes to everyone involved who has not unsubscribed, bounced or complained.
 * A promotional email (offers, review asks, win-backs, newsletters) needs marketing consent. The suppression list always wins. Anything
 * not marked is promotional. */
const OA_PURPOSES = ['service', 'promotional'];

function oaData(): string { $e = obTestOk() ? (string) getenv('OA_DATA') : ''; return $e !== '' ? $e : obRoot() . '/' . ((string) obInst()['auto'] ?: 'outbox-auto-data-none'); }
/** 2026-12-09: one Emails app per company; this app's automations hold only its own company's workspaces (obInst ws; null = every one, tests) */
function oaWsAllowed(string $id): bool { $w = obInst()['ws']; return $w === null || in_array($id, (array) $w, true); }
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
    /* 12 Dec 2026 (access review): Outbox's second code (Claude Check's) is still the super view, but logged as itself and never 'own':
       the switches and approving are his own code's only (oaCan) */
    if (obSignedIn()) return $u = obOwnLogin() ? ['id' => 'matthew', 'name' => 'Matthew Sharpe', 'super' => true, 'own' => true, 'roles' => []] : ['id' => 'claude-check', 'name' => 'Claude Check', 'super' => true, 'own' => false, 'roles' => []];
    $u = oaUserByCookie();
    if ($u === null && oaStaffStart()) $u = oaUserByCookie();   /* one sign-in for the staff (11 Dec 2026), below */
    return $u;
}
/** the sign-in this request's own cookie carries here, or null */
function oaUserByCookie(): ?array {
    $tok = (string) ($_COOKIE[oaCookie()] ?? ''); if ($tok === '' || !oaReady()) return null;
    $ses = oaJ('sessions.json', []); $h = hash('sha256', $tok); $s = $ses[$h] ?? null;
    if (!$s || (int) $s['last'] < obNow() - 30 * OB_DAY) return null;
    /* a Peak home screen handoff (5 Dec 2026 night): viewer on Peak, nothing else, for OA_HANDOFF_HOURS from the tap; no users.json entry.
       9 Dec 2026: or editor on Peak (the handoff's level full); any other role is no sign-in at all */
    if (isset($s['handoff'])) {
        $n = (string) ($s['handoff']['name'] ?? ''); $r = (string) ($s['handoff']['role'] ?? 'viewer');
        if ($n === '' || !in_array($r, OA_HANDOFF_ROLES, true) || (int) ($s['at'] ?? 0) < obNow() - OA_HANDOFF_HOURS * 3600) return null;
        return ['id' => 'peak-home:' . $n, 'name' => $n, 'super' => false, 'roles' => [OA_HANDOFF_WS => $r], 'handoff' => true];
    }
    if ((int) $s['last'] < obNow() - 3600) { $ses[$h]['last'] = obNow(); oaW('sessions.json', $ses); }
    foreach ((array) oaJ('users.json', ['users' => []])['users'] as $x) if (($x['id'] ?? '') === $s['user'] && empty($x['disabled'])) return ['id' => $x['id'], 'name' => (string) $x['name'], 'super' => false, 'roles' => (array) ($x['roles'] ?? [])];
    return null;
}
/* ---- one sign-in for the staff (11 Dec 2026, Matthew: "Make sure the one sign in applies across the board for everyone"). A Peak person
   signed in to the Peak app in this browser, whose home screen has the Member emails & texts tile, is signed in here with exactly the
   session that tile's handoff makes (OA_HANDOFF_LEVELS: view = viewer, full = editor; Peak alone; 12 hours, then made again on the next
   visit). owner-signin/owner.php ownStaff decides who and at what level, from the Peak desk's own records; only this app's folder
   (outbox-092b0f, Peak's) is listed there, so Sixfold's and Traverse's Emails never take it. Never Matthew (obSignedIn), never Claude Check.
   Signing out here leaves their own "signed out here" mark (api.php). Nothing here sends, approves or changes a switch. ---- */
function oaStaffStart(): bool {
    if (($_GET['action'] ?? '') === 'signout' || headers_sent() || !oaReady() || !oaWs(OA_HANDOFF_WS) || !obOwnerLib() || !function_exists('ownStaff')) return false;
    $st = ownStaff(obOwnerApp()); if ($st === null || !isset($st['level'], OA_HANDOFF_LEVELS[$st['level']])) return false;
    $name = trim((string) $st['name']); if ($name === '' || mb_strlen($name) > 60 || preg_match('/[\x00-\x1F\x7F]/', $name)) return false;
    $role = OA_HANDOFF_LEVELS[$st['level']]; $now = obNow(); $tok = bin2hex(random_bytes(24)); $S = oaJ('sessions.json', []);
    foreach ($S as $k => $s) if ((int) ($s['last'] ?? 0) < $now - 30 * OB_DAY || (isset($s['handoff']) && (int) ($s['at'] ?? 0) < $now - OA_HANDOFF_HOURS * 3600)) unset($S[$k]);
    $S[hash('sha256', $tok)] = ['handoff' => ['name' => $name, 'from' => 'staff-signin', 'role' => $role], 'at' => $now, 'last' => $now];
    if (!oaW('sessions.json', $S)) return false;
    $https = ($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off';
    setcookie(oaCookie(), $tok, ['expires' => $now + OA_HANDOFF_HOURS * 3600, 'path' => OA_PATH . '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    $_COOKIE[oaCookie()] = $tok;
    oaLog(OA_HANDOFF_WS, ['by' => $name, 'what' => ($role === 'viewer' ? 'opened view only' : 'opened as ' . $role) . ' from their own Peak app sign-in']);
    return true;
}
/* ---- See through their eyes (13 Dec 2026, Matthew: "click on apps in their homepage so i can see what they see inside the apps incase i
   need to remove or add stuff"). The Peak home's See someone's home keeps the person in this tab; the page sends X-View-As: <Peak person>.
   Only on Matthew's OWN sign-in here (his own code or his one sign-in; never the second code, never a workspace user or a staff session:
   on theirs the header means nothing and they stay themselves) and only in Peak's Emails, the request is answered as that person exactly as
   their own home tile would sign them in (owner.php ownViewAsPeak: their level, view = viewer, full = editor; Peak alone). A header, never a
   session: no cookie or session is made or changed for them, and api.php refuses every change while it is present (look only).
   Returns null (no header, or not Matthew's own sign-in), the person as a user, or ['error', 'code']. */
function oaViewAsName(): string { return trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')); }
function oaViewAs(?array $real): ?array {
    if (oaViewAsName() === '' || !$real || empty($real['super']) || empty($real['own'])) return null;
    if (!oaWsAllowed(OA_HANDOFF_WS) || !oaWs(OA_HANDOFF_WS) || !obOwnerLib() || !function_exists('ownViewAsPeak')) return ['error' => 'Seeing through someone’s eyes works in Peak’s Emails only.', 'code' => 403];
    $v = ownViewAsPeak('emails');
    if (!is_array($v) || isset($v['error'])) return ['error' => (string) ($v['error'] ?? 'No such person to look through.'), 'code' => 404];
    $lv = (string) ($v['level'] ?? '');
    if (!isset(OA_HANDOFF_LEVELS[$lv])) return ['error' => $v['name'] . ' doesn’t have Member emails & texts on their home, so there is nothing to see here.', 'code' => 403];
    return ['id' => 'peak-home:' . $v['name'], 'name' => (string) $v['name'], 'super' => false, 'roles' => [OA_HANDOFF_WS => OA_HANDOFF_LEVELS[$lv]], 'handoff' => true, 'viewas' => true];
}
function oaRole(?array $u, string $ws): ?string { if (!$u) return null; if (!empty($u['super'])) return 'owner'; $r = $u['roles'][$ws] ?? null; return in_array($r, OA_ROLES, true) ? $r : null; }
/** can: view, edit (words, rules, new automation, shadow on/off), approve, pause, comment, settings, sendswitch.
 *  A viewer only looks (5 Dec 2026 night, Matthew: "view and read only access"): no comments either, and api.php refuses it every change. */
function oaCan(?array $u, array $W, string $what): bool {
    $r = oaRole($u, (string) $W['id']); if ($r === null) return false;
    if (!empty($u['super']) && empty($u['own']) && in_array($what, ['pause', 'approve', 'settings', 'sendswitch'], true)) return false;   /* the second code: never a switch or an approval (12 Dec 2026) */
    return match ($what) {
        'view' => true,
        'comment' => $r !== 'viewer',
        'edit' => in_array($r, ['owner', 'editor'], true),
        'pause' => in_array($r, ['owner', 'editor', 'approver'], true),
        'approve' => $r === 'approver' || ($r === 'owner' && !empty($W['ownerMayApprove'])) || ($r === 'editor' && oaReviewTeamMember($u, (string) $W['id']) && oaReviewTeamOn((string) $W['id'])),
        'settings' => $r === 'owner',
        'brand' => $r === 'owner' || (in_array($r, ['editor', 'viewer'], true) && empty($u['super']) && in_array(trim((string) ($u['name'] ?? '')), OA_BRAND_KIT_PEOPLE[(string) $W['id']] ?? [], true)),   /* 17 Dec 2026 */
        'sendswitch' => !empty($u['super']),   /* only Matthew: never a client user, whatever their role */
        default => false,
    };
}

/* ---- the Peak home screen's handoff (5 Dec 2026 night, Matthew: "remove the coming soon, let them have view and read only access to the
   post and emails", "I just wanna keep it simple"). The Peak desk (same server) signs a 60-second, one-use handoff for a Peak person who has
   Member emails & texts on their home screen; api.php?action=handoff turns it into a session here that is viewer on Peak and nothing else
   (oaUser). The key: peak-handoff/handoff.key beside public_html (0600, made by the desk). Anything not exactly app emails, role viewer,
   scope peak, unexpired, signed with that key and never used before is refused.
   9 Dec 2026 (Matthew: Nneka and Cammie "full" in Member emails, everyone else view; nobody but Matthew sees another company): the handoff
   names a level. view = viewer on Peak (as before), full = editor on Peak: automations, newsletters and their words, never the Peak
   workspace's settings, approving or the send switch, and no other workspace (the session holds a role in Peak alone). Any other level,
   or a role that doesn't match it, is refused. ---- */
/* ---- Approvals, side by side, for the client's own team (10 Dec 2026, peak-email-approve; Matthew: "In the approval sectin for the patch
   retention show the name of the email. And when it gets clicked have a side by side comparison with the old version against the new
   version. allow Cammie to approve or decline and then allow her to make notes and changes to the email"). Matthew's standing rule the
   same day: everything built for Cammie or Tyler stays HIDDEN until he has reviewed it himself. So the team's access sits behind one
   switch per workspace, ws/<id>/review-team.json ({on, by, at}); missing or unreadable = OFF. Only Matthew's own login flips it (api.php
   reviewteam: the super user on code line 0, obOwnLogin; never Claude Check's code, never J.A.R.V.I.S., never the command line).
   Off: the team sees Approvals as before and cannot approve. On: the people named here (exact name, on that workspace only, as editor)
   get the comparison view and approve as well as edit. Matthew always has the comparison. Approving never turns sending on. */
const OA_REVIEW_TEAM = ['peak' => ['Cammie', 'Tyler']];   /* 30 Dec 2026, Matthew: "give tyler access to the automations and approvals ... so we dont have to wait for cammie. Allow him full control like cammie has" */
/* the brand kit for named editors (17 Dec 2026, Matthew: "Allow her the abulity to change the brand kit please", Cammie): logo, tagline image,
   colours, fonts, sign-off and tagline, and adding a logo file (api.php brandkit, brandasset). Never the rest of Settings, sending or approvals. */
const OA_BRAND_KIT_PEOPLE = ['peak' => ['Cammie', 'Nneka', 'Tyler']];   /* 17 Dec 2026, Matthew: "give nneka and tyler the ability to change brand kit as well if they need to" (Tyler's sign-in is view only: the brand kit is the one thing it may change) */
function oaReviewTeamConf(string $ws): array { $j = oaJ('ws/' . $ws . '/review-team.json', []); return is_array($j) ? $j : []; }
function oaReviewTeamOn(string $ws): bool { return isset(OA_REVIEW_TEAM[$ws]) && (oaReviewTeamConf($ws)['on'] ?? false) === true; }
function oaReviewTeamMember(?array $u, string $ws): bool { return $u !== null && empty($u['super']) && in_array(trim((string) ($u['name'] ?? '')), OA_REVIEW_TEAM[$ws] ?? [], true) && in_array($u['roles'][$ws] ?? null, ['editor', 'approver'], true); }
/** may this sign-in open the side-by-side comparison in this workspace */
function oaReviewOk(?array $u, string $ws): bool { if (!$u) return false; if (!empty($u['super'])) return true; return oaReviewTeamMember($u, $ws) && oaReviewTeamOn($ws); }

const OA_HANDOFF_WS = 'peak';
const OA_HANDOFF_HOURS = 12;
const OA_HANDOFF_LEVELS = ['view' => 'viewer', 'full' => 'editor'];
const OA_HANDOFF_ROLES = ['viewer', 'editor'];
function oaHandoffKey(): ?string { $k = @file_get_contents(obRoot() . '/peak-handoff/handoff.key'); return is_string($k) && strlen(trim($k)) >= 64 ? trim($k) : null; }
/** [name, role here] or null; a good handoff is marked used (kept until it would have run out anyway) */
function oaHandoffTake(string $tok): ?array {
    $key = oaHandoffKey(); if ($key === null || strlen($tok) > 2000 || !preg_match('/^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/', $tok, $m)) return null;
    $want = rtrim(strtr(base64_encode(hash_hmac('sha256', 'peak-handoff|' . $m[1], $key, true)), '+/', '-_'), '=');
    if (!hash_equals($want, $m[2])) return null;
    $p = json_decode((string) base64_decode(strtr($m[1], '-_', '+/'), true), true); $now = obNow();
    if (!is_array($p) || ($p['v'] ?? 0) !== 1 || ($p['app'] ?? '') !== 'emails' || ($p['scope'] ?? '') !== OA_HANDOFF_WS) return null;
    /* the level (9 Dec): view or full; a handoff from before it says role viewer and no level (view). A role named beside a level must be viewer on a view one, and none on any other */
    $lv = array_key_exists('level', $p) ? $p['level'] : (($p['role'] ?? '') === 'viewer' ? 'view' : null);
    if (!is_string($lv) || !isset(OA_HANDOFF_LEVELS[$lv]) || (array_key_exists('role', $p) && !($lv === 'view' && $p['role'] === 'viewer'))) return null;
    $exp = (int) ($p['exp'] ?? 0); $name = trim((string) ($p['name'] ?? '')); $n = (string) ($p['n'] ?? '');
    if ($exp < $now || $exp > $now + 120 || (int) ($p['iat'] ?? 0) > $now + 5 || $name === '' || mb_strlen($name) > 60 || preg_match('/[\x00-\x1F\x7F]/', $name) || !preg_match('/^[a-f0-9]{32}$/', $n)) return null;
    /* once only: the used ones, under a lock */
    $f = oaData() . '/handoff-used.json'; $lk = @fopen($f . '.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX)) return null;
    try {
        $U = oaJ('handoff-used.json', []); foreach ($U as $k => $t) if ((int) $t < $now) unset($U[$k]);
        $h = hash('sha256', $n); if (isset($U[$h])) return null;
        $U[$h] = $exp + 60; if (!oaW('handoff-used.json', $U)) return null;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return [$name, OA_HANDOFF_LEVELS[$lv]];
}

/* ================================================================ workspaces */
function oaWsIds(): array { $o = []; foreach (glob(oaData() . '/ws/*/workspace.json') ?: [] as $f) if (oaWsAllowed(basename(dirname($f)))) $o[] = basename(dirname($f)); sort($o); return $o; }
function oaWs(string $id): ?array {
    if (!oaSafeId($id) || !oaWsAllowed($id)) return null; $w = oaJ('ws/' . $id . '/workspace.json', null); if (!is_array($w)) return null;
    return oaWsDefaults($w + ['id' => $id]);
}
function oaWsDefaults(array $w): array {
    $w['brand'] = (array) ($w['brand'] ?? []) + ['logo' => '', 'logoAlt' => (string) ($w['name'] ?? ''), 'signoff' => '', 'tagline' => '', 'taglineImg' => '', 'fontHeading' => 'Arial', 'fontBody' => 'Arial'];
    $w['brand']['colors'] = (array) ($w['brand']['colors'] ?? []) + ['accent' => '#0f766e', 'button' => '#0f766e', 'buttonText' => '#ffffff', 'heading' => '#111827', 'text' => '#1f2937', 'bg' => '#f3f4f6'];
    $w['rules'] = (array) ($w['rules'] ?? []) + ['quietFrom' => 20, 'quietTo' => 7, 'capOn' => true, 'capN' => 3, 'capDays' => 7, 'serviceExempt' => true];   /* consent for service emails: per automation since 2 Dec 2026 (purpose) */
    $w['fallbacks'] = (array) ($w['fallbacks'] ?? []) + ['first_name' => 'there', 'class_time' => 'your booked time', 'plan_name' => 'your plan', 'company' => '', 'visits_60' => 'a few', 'saving_line' => '', 'visit_count' => ''];
    $w['connector'] = (array) ($w['connector'] ?? []) + ['type' => 'csv', 'schedule' => 'off', 'note' => ''];
    $w['sending'] = oaSendDefaults((array) ($w['sending'] ?? []));
    $w += ['name' => $w['id'], 'publicName' => '', 'tz' => 'America/Denver', 'on' => false, 'ownerMayApprove' => false, 'address' => '', 'phone' => '', 'secret' => '', 'samples' => []];
    return $w;
}
function oaWsSave(array $w): bool { $id = (string) $w['id']; if (!oaWsAllowed($id)) return false; $w['updated'] = obNow(); return oaW('ws/' . $id . '/workspace.json', $w); }
/** what the page may see of a workspace: never the unsubscribe secret */
function oaWsPublic(array $w): array { unset($w['secret']); return $w; }
function oaAutos(string $ws): array { return (array) oaJ('ws/' . $ws . '/automations.json', ['automations' => []])['automations']; }
function oaAutosSave(string $ws, array $A): bool { return oaW('ws/' . $ws . '/automations.json', ['automations' => array_values($A)]); }
/** a JSON file that ships with the code: as uploaded it is <name>.json.php, whose first line answers 404 if anyone asks for it */
function oaJsonFile(string $p) { $s = @file_get_contents($p . '.php'); if ($s !== false) $s = substr($s, (int) strpos($s, "\n") + 1); else $s = @file_get_contents($p); return $s === false ? null : json_decode($s, true); }
function oaLibrary(): array { $j = oaJsonFile(__DIR__ . '/library.json'); return is_array($j) ? (array) ($j['templates'] ?? []) : []; }

/* ---- an automation as stored: fill anything missing so old files keep working */
function oaAutoDefaults(array $a): array {
    $a += ['name' => '', 'desc' => '', 'template' => '', 'kind' => 'opted-in', 'purpose' => 'promotional', 'state' => 'Draft', 'paused' => false, 'trigger' => ['type' => 'account_created'], 'audience' => [], 'exit' => [], 'once' => 'anchor',
        'dailyMax' => 0, 'compareKey' => '', 'notes' => '', 'origin' => null, 'priority' => 90, 'waitDays' => 0, 'apart' => [], 'apartDays' => 7, 'steps' => [], 'hist' => [], 'thread' => [], 'approved' => null, 'sentForApproval' => null, 'created' => 0, 'updated' => 0];
    $a['audience'] = (array) $a['audience'] + ['plans' => 'any', 'excludeTags' => ['staff', 'test'], 'consent' => true, 'planHas' => '', 'planNot' => '', 'hasPlan' => false, 'nonMember' => false, 'noClass' => false, 'planDays' => 0];
    $a['priority'] = (int) $a['priority']; $a['waitDays'] = max(0, min(30, (int) $a['waitDays'])); $a['apartDays'] = max(1, min(30, (int) $a['apartDays'])); $a['apart'] = array_values(array_map('strval', (array) $a['apart']));
    if (!in_array($a['kind'], OA_KINDS, true)) $a['kind'] = 'opted-in';
    if (!in_array($a['purpose'], OA_PURPOSES, true)) $a['purpose'] = 'promotional';
    foreach ($a['steps'] as $i => $s) $a['steps'][$i] = (array) $s + ['id' => 's' . ($i + 1), 'label' => 'Email ' . ($i + 1), 'when' => ['rel' => 'after', 'days' => 1, 'hour' => 9], 'service' => false, 'design' => 'light', 'ch' => 'email', 'unwired' => false, 'versions' => []];
    return $a;
}
function oaAutoFind(array $A, string $id): ?int { foreach ($A as $i => $a) if (($a['id'] ?? '') === $id) return $i; return null; }
function oaStepCur(array $s): array { $v = $s['versions']; return $v ? $v[count($v) - 1] : ['v' => 0, 'subject' => '', 'pre' => '', 'blocks' => []]; }

/* ================================================================ dates (each workspace's own time zone) */
function oaTz(array $W): DateTimeZone {   /* kept per zone name: the rules engine asks for it for every person, anchor and step */
    static $Z = []; $k = (string) $W['tz'];
    try { return $Z[$k] ??= new DateTimeZone($k); } catch (Throwable) { return $Z[$k] = new DateTimeZone('America/Denver'); }
}
/* oaDay, oaAt, oaAddDays and oaQuiet remember their answers for the request (4 Dec 2026): on a club-sized roster (Peak: 12,700 people, 35
   automations) the rules engine asked the same few thousand questions about a million times ("day 1 of the month", "9 am on that day"),
   building a date object each time. The same question always has the same answer, so only the time taken changes. */
function oaDay(array $W, ?int $ts = null): string {
    static $M = []; $ts ??= obNow(); $k = $W['tz'] . '|' . $ts; if (isset($M[$k])) return $M[$k];
    if (count($M) > 40000) $M = [];
    return $M[$k] = (new DateTimeImmutable('@' . $ts))->setTimezone(oaTz($W))->format('Y-m-d');
}
/** a connector time ("2026-11-28T18:00:00", local to the workspace, or a number) -> unix time */
function oaTs(array $W, $v): ?int {
    if ($v === null || $v === '') return null; if (is_int($v) || (is_string($v) && ctype_digit($v))) return (int) $v;
    try { return (new DateTimeImmutable((string) $v, oaTz($W)))->getTimestamp(); } catch (Throwable) { return null; }
}
function oaAt(array $W, string $day, int $hour): int {
    static $M = []; $k = $W['tz'] . '|' . $day . '|' . $hour; if (isset($M[$k])) return $M[$k];
    if (count($M) > 40000) $M = [];
    return $M[$k] = (new DateTimeImmutable($day . ' ' . sprintf('%02d', max(0, min(23, $hour))) . ':00:00', oaTz($W)))->getTimestamp();
}
function oaAddDays(string $day, int $n): string {
    static $M = []; $k = $day . '|' . $n; if (isset($M[$k])) return $M[$k];
    if (count($M) > 40000) $M = [];
    return $M[$k] = (new DateTimeImmutable($day . ' 12:00:00', new DateTimeZone('UTC')))->modify(($n >= 0 ? '+' : '') . $n . ' days')->format('Y-m-d');
}
/** quiet hours: an email due inside them waits until quietTo (the next morning if it was due in the evening) */
function oaQuiet(array $W, int $ts): int {
    $R = $W['rules']; $from = (int) $R['quietFrom']; $to = (int) $R['quietTo']; if ($from === $to) return $ts;
    static $M = []; $k = $W['tz'] . '|' . $from . '|' . $to . '|' . $ts; if (isset($M[$k])) return $M[$k]; if (count($M) > 40000) $M = [];
    return $M[$k] = oaQuietAt($W, $ts, $from, $to);
}
function oaQuietAt(array $W, int $ts, int $from, int $to): int {
    $d = (new DateTimeImmutable('@' . $ts))->setTimezone(oaTz($W)); $h = (int) $d->format('G'); $day = $d->format('Y-m-d');
    $inQuiet = $from > $to ? ($h >= $from || $h < $to) : ($h >= $from && $h < $to);
    if (!$inQuiet) return $ts;
    return ($from > $to && $h >= $from) ? oaAt($W, oaAddDays($day, 1), $to) : oaAt($W, $day, $to);
}
function oaMask(string $e): string { $e = trim($e); $p = strpos($e, '@'); if ($p === false || $p < 1) return $e === '' ? '' : '•••'; return mb_substr($e, 0, 1) . '•••' . substr($e, $p); }
function oaEmailHash(string $e): string { return hash('sha256', strtolower(trim($e))); }

/* ================================================================ suppression: any "no" wins */
/** ids (member ids), emails (sha256 of the address) and phones (sha256 of the number's digits, for a text sender later: texts are not built) */
/* smsIds (2 Dec 2026): the do-not-text list by account id, from CourtReserve's text opt-outs: scope "all" (no texts at all) or "promotional"
   (no promotional texts). Never used for email. */
function oaSup(string $ws): array { $s = oaJ('ws/' . $ws . '/suppress.json', []); return ['ids' => (array) ($s['ids'] ?? []), 'emails' => (array) ($s['emails'] ?? []), 'phones' => (array) ($s['phones'] ?? []), 'smsIds' => (array) ($s['smsIds'] ?? [])]; }
/** false when the list is there but cannot be read (or is not what was saved): the sender then refuses, and nothing is written over it */
function oaSupOk(string $ws): bool {
    $f = oaData() . '/ws/' . $ws . '/suppress.json'; if (!file_exists($f)) return true;   /* nobody on it yet */
    $s = @file_get_contents($f); if ($s === false) return false; $j = json_decode($s, true);
    return is_array($j) && is_array($j['ids'] ?? []) && is_array($j['emails'] ?? []) && is_array($j['phones'] ?? []) && is_array($j['smsIds'] ?? []);
}
/** a US phone number as its 10 digits (a leading 1 dropped), or '' */
function oaPhoneNorm(string $p): string { $d = preg_replace('/\D+/', '', $p) ?? ''; if (strlen($d) === 11 && $d[0] === '1') $d = substr($d, 1); return strlen($d) === 10 ? $d : ''; }
function oaPhoneHash(string $p): string { return hash('sha256', 'tel:' . oaPhoneNorm($p)); }
/**
 * The old system's do-not-contact list (1 Dec 2026: Patch Retention's export, before Peak cancels Patch). $csv is the file's text, read from a
 * pipe and never written anywhere: a header row with email (or phone), reason, first_seen, last_seen. Each address or number is kept only as
 * a fingerprint, with the reason, the date the old system last saw it, where it came from and when it was imported. Nobody is ever taken off.
 * Returns counts: read, added, already there, unreadable.
 */
function oaSupImport(string $ws, string $kind, string $csv, string $src): array {
    $rows = array_map('str_getcsv', preg_split('/\r\n|\n|\r/', trim($csv)) ?: []); $h = array_map(fn($x) => strtolower(trim((string) $x)), (array) array_shift($rows));
    $col = fn(string $k) => array_search($k, $h, true); $kc = $col($kind === 'sms' ? 'phone' : 'email'); $rc = $col('reason'); $dc = $col('last_seen');
    $out = ['read' => 0, 'added' => 0, 'already' => 0, 'bad' => 0];
    if ($kc === false) { $out['bad'] = count($rows); return $out; }
    $out['added'] = oaSupEdit($ws, function (array &$s) use ($rows, $kind, $kc, $rc, $dc, $src, &$out): int {
        $n = 0; $now = obNow(); $map = $kind === 'sms' ? 'phones' : 'emails';
        foreach ($rows as $r) {
            if ($r === [null] || $r === ['']) continue; $out['read']++; $v = trim((string) ($r[$kc] ?? ''));
            if ($kind === 'sms') { if (oaPhoneNorm($v) === '') { $out['bad']++; continue; } $k = oaPhoneHash($v); }
            else { if (!filter_var($v, FILTER_VALIDATE_EMAIL)) { $out['bad']++; continue; } $k = oaEmailHash($v); }
            if (isset($s[$map][$k])) { $out['already']++; continue; }
            $why = mb_substr(trim((string) ($rc !== false ? ($r[$rc] ?? '') : '')), 0, 60) ?: 'on the old system\'s list';
            $d = (string) ($dc !== false ? ($r[$dc] ?? '') : ''); $s[$map][$k] = ['why' => $why . ' (' . $src . ')', 'src' => $src, 'at' => $now, 'seen' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? $d : ''];
            $n++;
        }
        return $n;
    });
    oaLog($ws, ['by' => $src, 'what' => 'do-not-contact import (' . $kind . '): ' . $out['read'] . ' read, ' . $out['added'] . ' added, ' . $out['already'] . ' already there, ' . $out['bad'] . ' unreadable']);
    return $out;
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
/** take one address's BOUNCE records off the suppression list (16 Dec 2026, Matthew: "clear the staff bounces"): its fingerprint and the
 *  ids of the people with that address, only where the reason is a bounce. An unsubscribe or a complaint is never taken off here. Each removal
 *  is written in the workspace log (ids and a fingerprint prefix, never the address). A new SES bounce puts it back as usual. Returns the
 *  number of records taken off. */
function oaSupClearBounce(string $ws, string $email, string $by): int {
    $email = trim($email); if (!filter_var($email, FILTER_VALIDATE_EMAIL) || trim($by) === '') return 0;
    $h = oaEmailHash($email); $ids = [];
    foreach ((array) (oaFacts($ws)['people'] ?? []) as $p) if (strcasecmp(trim((string) ($p['email'] ?? '')), $email) === 0) $ids[] = (string) $p['id'];
    $gone = [];
    $d = oaData() . '/ws/' . $ws; $lk = @fopen($d . '/suppress.lock', 'c'); if ($lk) flock($lk, LOCK_EX);
    try {
        if (!oaSupOk($ws)) return 0;
        $s = oaSup($ws); $isB = fn($x) => is_array($x) && stripos((string) ($x['why'] ?? ''), 'bounce') !== false && stripos((string) ($x['why'] ?? ''), 'unsubscrib') === false && stripos((string) ($x['why'] ?? ''), 'spam') === false;
        if (isset($s['emails'][$h]) && $isB($s['emails'][$h])) { $gone[] = 'address ' . substr($h, 0, 10) . ' (' . $s['emails'][$h]['why'] . ')'; unset($s['emails'][$h]); }
        foreach ($ids as $id) if (isset($s['ids'][$id]) && $isB($s['ids'][$id])) { $gone[] = 'id ' . $id . ' (' . $s['ids'][$id]['why'] . ')'; unset($s['ids'][$id]); }
        if ($gone) { if (!$s['phones']) unset($s['phones']); if (!$s['smsIds']) unset($s['smsIds']); oaSupSave($ws, $s); }
    } finally { if ($lk) { flock($lk, LOCK_UN); fclose($lk); } }
    if ($ids) { $c = (array) oaJ('ws/' . $ws . '/sup-cleared.json', ['ids' => []]); foreach ($ids as $id) $c['ids'][$id] = ['by' => $by, 'at' => obNow()]; oaW('ws/' . $ws . '/sup-cleared.json', $c); }   /* the next roster import keeps them off (connectors.php) */
    foreach ($gone as $g) oaLog($ws, ['by' => $by, 'what' => 'taken off the suppression list: ' . $g]);
    return count($gone);
}
/** text opt-outs onto the do-not-text list: rows {p, scope all|promotional, why}. Any "no" wins: a promotional-only entry is widened to all
 *  when the source later says all; nothing is ever narrowed or taken off. Returns how many were added or widened. */
function oaSupSmsAdd(string $ws, array $rows, string $src): int {
    if (!$rows) return 0;
    return oaSupEdit($ws, function (array &$s) use ($rows, $src): int {
        $n = 0; $now = obNow();
        foreach ($rows as $r) { $id = (string) ($r['p'] ?? ''); if ($id === '') continue; $all = ($r['scope'] ?? '') === 'all'; $cur = $s['smsIds'][$id] ?? null;
            if ($cur && ($cur['scope'] === 'all' || !$all)) continue;
            $s['smsIds'][$id] = ['scope' => $all ? 'all' : 'promotional', 'why' => (string) ($r['why'] ?? ''), 'src' => $src, 'at' => $now]; $n++; }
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
        $s = oaSup($ws); $n = (int) $fn($s); if ($n) { if (!$s['phones']) unset($s['phones']); if (!$s['smsIds']) unset($s['smsIds']); oaSupSave($ws, $s); } return $n;
    }
    finally { if ($lk) { flock($lk, LOCK_UN); fclose($lk); } }
}
/** for a text step: by account id, and by phone fingerprint when the facts carry a number (they don't yet) */
function oaSupWhySms(array $S, array $p, bool $svc = false): ?string {
    $t = $S['smsIds'][(string) $p['id']] ?? null;   /* CourtReserve's text opt-outs: "all" blocks every text, "promotional" only promotional ones */
    if ($t && (($t['scope'] ?? '') === 'all' || !$svc)) return (string) $t['why'];
    if (isset($S['ids'][(string) $p['id']])) return (string) $S['ids'][(string) $p['id']]['why'];
    if ((string) ($p['phone'] ?? '') !== '' && oaPhoneNorm((string) $p['phone']) !== '' && isset($S['phones'][oaPhoneHash((string) $p['phone'])])) return (string) $S['phones'][oaPhoneHash((string) $p['phone'])]['why'];
    return null;
}
function oaSupWhy(array $S, array $p): ?string {
    if (isset($S['ids'][(string) $p['id']])) return (string) $S['ids'][(string) $p['id']]['why'];
    if ((string) ($p['email'] ?? '') !== '' && isset($S['emails'][oaEmailHash((string) $p['email'])])) return (string) $S['emails'][oaEmailHash((string) $p['email'])]['why'];
    return null;
}

/* ---- Cammie's blueprint journeys (5 Dec 2026): what we know of a person's check-ins. The roster (once a day) gives the last 75 days of
 * check-in rows (visit_log, with ns_log the ones that were not completed), the first, second and 10th/25th/50th/100th completed visit, the
 * last completed visit and the total; the 10-minute poll adds today's. All of it is de-duplicated (a moment is one visit). */
/** completed visit moments (unix times, oldest first); $all = every non-guest check-in row, the numbers page's rows (no-shows too) */
function oaVisitTimes(array $W, array $p, bool $all = false): array {
    $ns = array_flip(array_map('strval', (array) ($p['ns_log'] ?? []))); $o = [];
    foreach ((array) ($p['visit_log'] ?? []) as $c) { if (!$all && isset($ns[(string) $c])) continue; if ($x = oaTs($W, $c)) $o[$x] = 1; }
    foreach ((array) ($p['checkins'] ?? []) as $c) if ($x = oaTs($W, $c)) $o[$x] = 1;   /* the poll only keeps checked-in rows */
    if (($x = oaTs($W, $p['last_visit'] ?? null))) $o[$x] = 1;
    ksort($o); return array_keys($o);
}
/** how many of those moments fall on the 60 days ending on $day (inclusive), as the numbers page counts a regular */
function oaCount60(array $W, array $T, string $day): int {
    $from = oaAt($W, oaAddDays($day, -59), 0); $to = oaAt($W, oaAddDays($day, 1), 0) - 1; $n = 0; foreach ($T as $x) if ($x >= $from && $x <= $to) $n++; return $n;
}
/** the sentence that says what a membership would save, from the person's court fees (if known) and the plan prices in the trigger's offer
 *  (CourtReserve's own membership-type list). It never invents a figure: a saving is only stated when their own fees are higher. */
function oaSavingLine(array $W, array $t, array $p, string $day): string {
    $o = (array) ($t['offer'] ?? []); $fl = (array) ($o['flat'] ?? []); $pl = (array) ($o['hourly'] ?? []); $dr = (float) ($o['dropin'] ?? 0); $from = oaAddDays($day, -59); $paid = 0.0;
    foreach ((array) ($p['fees'] ?? []) as $f) if ((string) $f[0] >= $from && (string) $f[0] <= $day) $paid += (float) $f[1];
    $flat = $fl ? $fl['name'] . ' is $' . $fl['monthly'] . ' a month with ' . $fl['perk'] : ''; $hr = $pl ? $pl['name'] . ' is $' . $pl['monthly'] . ' a month plus $' . $pl['hourly'] . ' an hour' : '';
    if ($paid >= 20 && $fl) {
        $pm = (int) round($paid / 2); $s = 'In the last 60 days you paid about $' . (int) round($paid) . ' in court fees (about $' . $pm . ' a month).';
        return $s . ' ' . $flat . '.' . ($pm > (float) $fl['monthly'] ? ' At that pace it would cost about $' . ($pm - (int) $fl['monthly']) . ' a month less.' : ($hr ? ' ' . $hr . '.' : ''));
    }
    $s = $dr > 0 ? 'Drop In court time is $' . (int) $dr . ' an hour.' : '';
    if ($pl && $dr > (float) $pl['hourly']) { $save = $dr - (float) $pl['hourly']; $s .= ' ' . $hr . ', which is $' . (int) $save . ' an hour less: about ' . (int) ceil((float) $pl['monthly'] / $save) . ' hours a month covers the $' . $pl['monthly'] . '.'; }
    return trim($s . ($fl ? ' ' . $flat . '.' : ''));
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
        case 'plan_start':   /* plan: only plans whose name matches (a pattern, e.g. one welcome per plan); changes: a change between paid plans counts too;
                                unpaid: a free plan counts too (Peak's Drop In, 2 Dec 2026); newAccount: only when the account was opened the same day the plan started */
            $pl = (array) ($p['plan'] ?? []);
            if ((!empty($pl['paid']) || !empty($t['unpaid'])) && ($x = oaTs($W, $pl['start'] ?? null)) && (empty($p['prev_paid']) || !empty($t['changes'])) && oaPlanMatch($t, (string) ($pl['name'] ?? ''))) {
                if (!empty($t['newAccount']) && (!($cr = oaTs($W, $p['created'] ?? null)) || oaDay($W, $cr) !== oaDay($W, $x))) break;
                $o[] = ['at' => $x, 'ctx' => ['plan_name' => (string) ($pl['name'] ?? '')]];
            }
            break;
        case 'payment_failed':   /* a paid plan Suspended because a payment didn't go through: steps count from the missed payment date */
            if (($x = oaPayFailed($W, $p)) !== null) $o[] = ['at' => $x, 'ctx' => ['plan_name' => (string) (((array) ($p['plan'] ?? []))['name'] ?? '')]]; break;
        case 'dues_lapsed':  /* the last membership dues payment, for someone no longer on a paid plan: steps count from that payment */
            if (empty(((array) ($p['plan'] ?? []))['paid'] ?? null) && ($x = oaTs($W, $p['last_dues'] ?? null))) $o[] = ['at' => $x, 'ctx' => []]; break;
        case 'account_created':
            if ($x = oaTs($W, $p['created'] ?? null)) $o[] = ['at' => $x, 'ctx' => []]; break;
        case 'class_booked': case 'class_attended':
            /* category: words in the class category; name: a pattern on the class's own name (e.g. PPU "101"); fromCheckin: an attended class counts
               from the moment they checked in (Patch: "2 hours after check-in"), else from the class's end */
            $cat = strtolower((string) ($t['category'] ?? '')); $nm = trim((string) ($t['name'] ?? ''));
            foreach ((array) ($p['bookings'] ?? []) as $b) {
                if ($cat !== '' && !str_contains(strtolower((string) ($b['cat'] ?? '')), $cat)) continue;
                if ($nm !== '' && !@preg_match('/' . str_replace('/', '\/', $nm) . '/i', (string) ($b['name'] ?? ''))) continue;
                if ($t['type'] === 'class_attended' && ($b['attended'] ?? null) !== true) continue;
                $x = oaTs($W, $t['type'] === 'class_booked' ? ($b['start'] ?? null) : ((!empty($t['fromCheckin']) && !empty($b['checkin'])) ? $b['checkin'] : ($b['end'] ?? null))); if (!$x) continue;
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
            /* spread: each person gets a day of their birth month from their id (days 1 to 28), so a club's birthdays go a few a day, the way
               Patch's did, without keeping anyone's birth day; otherwise everyone on the 1st */
            $dd = !empty($t['spread']) ? 1 + (crc32('bday|' . (string) $p['id']) % 28) : 1;
            $y = (int) oaDay($W); foreach ([$y - 1, $y, $y + 1] as $yy) $o[] = ['at' => oaAt($W, sprintf('%04d-%02d-%02d', $yy, $m, $dd), 0), 'ctx' => []]; break;
        case 'job_done':   /* a job finished (a lawn service, an install): one anchor per job */
            foreach ((array) ($p['jobs'] ?? []) as $j) if ($x = oaTs($W, $j['done'] ?? null)) { $no = []; foreach ((array) ($j['no'] ?? []) as $n) $no[(string) ($n['k'] ?? '')] = (string) ($n['why'] ?? 'not sent for this job'); $o[] = ['at' => $x, 'ctx' => ['_no' => $no]]; }
            break;
        case 'monthly':    /* the same day each month, for customers (anyone with a job or a paid plan); all: everyone (Patch's monthly schedule, 2 Dec 2026) */
            if (empty($t['all']) && empty($p['jobs']) && empty(((array) ($p['plan'] ?? []))['paid'] ?? null)) break;
            $dd = max(1, min(28, (int) ($t['day'] ?? 1))); $m0 = new DateTimeImmutable(substr(oaDay($W), 0, 7) . '-01 12:00:00', new DateTimeZone('UTC'));
            foreach ([-1, 0, 1] as $k) $o[] = ['at' => oaAt($W, $m0->modify(($k >= 0 ? '+' : '') . $k . ' month')->format('Y-m-') . sprintf('%02d', $dd), 0), 'ctx' => []];
            break;
        case 'plan_ended':
            if (empty(((array) ($p['plan'] ?? []))['paid'] ?? null) && ($x = oaTs($W, $p['plan_ended'] ?? null))) $o[] = ['at' => $x, 'ctx' => []]; break;
        case 'inactive':   /* 2 Dec 2026 (Patch replica): days since the last visit (check-in); a new visit moves the anchor, so a step counted from the old one
                              never falls due (Patch's "an order or check-in takes them out") */
            if ($x = oaLastVisit($W, $p)) $o[] = ['at' => $x, 'ctx' => []]; break;
        case 'absent':   /* Cammie's journey 1: each absence of N days or more counts from the check-in that began it, and ends at the next one (until).
                            A step due after the person came back is never made, so a check-in is the exit, and a later absence is a new anchor. */
            $T = oaVisitTimes($W, $p); $gap = max(1, (int) ($t['gap'] ?? 14)) * OB_DAY;
            foreach ($T as $i => $x) { $nx = $T[$i + 1] ?? null; if ($nx === null || $nx - $x >= $gap) $o[] = ['at' => $x, 'ctx' => ['until' => $nx]]; }
            break;
        case 'first_visit':   /* journey 3: the first completed visit, ending at the next one */
            $f = oaTs($W, $p['first_visit'] ?? null); if (!$f) break; $nx = null;
            foreach (oaVisitTimes($W, $p) as $x) if ($x > $f) { $nx = $x; break; }
            $s2 = oaTs($W, $p['second_visit'] ?? null); if ($s2 && ($nx === null || $s2 < $nx)) $nx = $s2;
            $o[] = ['at' => $f, 'ctx' => ['until' => $nx]]; break;
        case 'regular':   /* journey 2: on each day the person is a regular (3 or more check-ins in the 60 days to it), an anchor; the once-rule keeps it to one
                             email per 90 days and the next step needs the first to have gone. Days from 30 back to 8 ahead cover every shadow and week run. */
            $A = oaVisitTimes($W, $p, true); if (count($A) < 3) break; $d0 = oaDay($W);
            for ($i = -30; $i <= 8; $i++) { $d = oaAddDays($d0, $i); if (oaCount60($W, $A, $d) >= 3) $o[] = ['at' => oaAt($W, $d, 0), 'ctx' => ['visits_60' => (string) oaCount60($W, $A, $d), 'saving_line' => oaSavingLine($W, $t, $p, $d), '_q' => 1]]; }
            break;
        case 'milestone':   /* journey 4: one anchor per milestone reached, with the moment of that visit; each step names its milestone (k) */
            $ms = (array) ($p['milestones'] ?? []); $V = (int) ($p['visits'] ?? 0); if ($V < 1 && !$ms) break; $lv = oaTs($W, $p['last_visit'] ?? null) ?? 0;
            $new = array_values(array_filter(oaVisitTimes($W, $p), fn($x) => $x > $lv));   /* completed visits since the roster was made */
            foreach ([10, 25, 50, 100] as $n) {
                $x = isset($ms[$n]) ? oaTs($W, $ms[$n]) : (($V + count($new) >= $n && isset($new[$n - $V - 1])) ? $new[$n - $V - 1] : null);
                if ($x) $o[] = ['at' => $x, 'ctx' => ['k' => $n, 'visit_count' => (string) $n]];
            }
            break;
        case 'sms_in': case 'none':   /* an inbound text (needs a text number and a sender: none exists), or no trigger at all: never starts */
            break;
    }
    usort($o, fn($x, $y) => $x['at'] <=> $y['at']); return $o;
}
/**
 * A payment that didn't go through (2 Dec 2026, Matthew's decision 4 for Peak), from the connector's facts: the plan's TYPE is a paid plan
 * (not free, comped, staff or sponsor) and its status is Suspended (CourtReserve suspends a plan when its dues go unpaid: 10 days past due on
 * every Peak plan). The moment it counts from is the missed payment date (the next payment date, which stays on the missed one while
 * suspended), or the earliest unpaid dues charge when there is no date. Returns that moment, or null.
 */
function oaPayFailed(array $W, array $p): ?int {
    $pl = (array) ($p['plan'] ?? []);
    if (empty($pl['paid_type']) || !empty($pl['paid']) || strtolower((string) ($pl['status'] ?? '')) !== 'suspended') return null;
    return oaTs($W, $pl['due'] ?? null) ?? oaTs($W, $pl['unpaid'] ?? null);
}
/** when a step falls due for an anchor (before quiet hours) */
function oaDue(array $W, array $step, int $anchor): int {
    $w = (array) $step['when']; $day = oaDay($W, $anchor); $d = (int) ($w['days'] ?? 0); $h = (int) ($w['hour'] ?? 9);
    if ($h < 0) return $anchor + $d * OB_DAY + (int) round(max(0, min(72, (float) ($w['hours'] ?? 0))) * 3600) + 60 * max(0, min(1440, (int) ($w['minutes'] ?? 0)));   /* "right away" (hour -1): the moment it happens, plus any days and hours (Patch's "wait 2 hours") */
    return oaAt($W, oaAddDays($day, ($w['rel'] ?? 'after') === 'before' ? -$d : $d), $h);
}
/** an audience's plan-name filter: hasPlan (any plan at all), planHas / planNot (patterns on the name, any case). Why they're out, or null. */
function oaAudPlanWhy(array $au, string $name): ?string {
    $m = fn(string $re) => (bool) @preg_match('/' . str_replace('/', '\/', $re) . '/i', $name);
    $in = trim((string) ($au['planHas'] ?? '')); $out = trim((string) ($au['planNot'] ?? ''));
    if (!empty($au['hasPlan']) && $name === '') return 'no plan on file';
    if ($in !== '' && !$m($in)) return 'plan not in this branch' . ($name === '' ? ' (none)' : ' (' . $name . ')');
    if ($out !== '' && $name !== '' && $m($out)) return 'plan not in this branch (' . $name . ')';
    return null;
}
/** a plan_start trigger's plan filter: "plan" and "planNot" are words or patterns matched against the plan's name, any case */
function oaPlanMatch(array $t, string $name): bool {
    $m = fn(string $re) => $re === '' ? null : (bool) @preg_match('/' . str_replace('/', '\/', $re) . '/i', $name);
    $in = trim((string) ($t['plan'] ?? '')); $out = trim((string) ($t['planNot'] ?? ''));
    if ($in !== '' && !$m($in)) return false; if ($out !== '' && $m($out)) return false; return true;
}
const OA_TRIGGERS = [
    'plan_start' => 'A paid plan starts', 'account_created' => 'A new account is created', 'class_booked' => 'Books a class',
    'class_attended' => 'Attends a class (checked in)', 'checkin' => 'Checks in', 'birthday' => 'Birthday month', 'plan_ended' => 'A paid plan ends',
    'dues_lapsed' => 'Days since the last dues payment (no paid plan now)', 'payment_failed' => 'A paid plan is suspended: a payment didn\'t go through', 'job_done' => 'A job is finished', 'monthly' => 'The same day each month (customers)',
    'inactive' => 'Days since the last visit (check-in)',
    'absent' => 'A member has not checked in for N days (each absence counts from their last check-in)', 'first_visit' => 'Days since a first-ever check-in with no return',
    'regular' => 'A non-member with 3 or more check-ins in 60 days (the numbers page\'s regulars)', 'milestone' => 'A visit milestone (the 10th, 25th, 50th or 100th completed visit)', 'sms_in' => 'An inbound text with a keyword (waits for texting to be set up)', 'none' => 'No trigger (empty, or not connected in Patch)'];

/** every step of one automation that falls due, for everyone, grouped by day. Kept for the request when the facts carry a version (_v), so a
 *  week's run over a whole club's roster works each person's anchors out once, not once per day. */
function oaCands(array $W, array $a, array $people, ?string $ver): array {
    static $memo = [];
    $key = $ver === null ? null : $ver . '|' . $W['id'] . '|' . md5(json_encode([$a['trigger'], array_map(fn($s) => [$s['when'], !empty($s['unwired']), $s['k'] ?? null], $a['steps']), $a['waitDays'], $W['tz'], $W['rules']['quietFrom'], $W['rules']['quietTo'], oaDay($W)]));
    if ($key !== null && isset($memo[$key])) return $memo[$key];
    $by = [];
    foreach ($people as $pi => $p) {
        $A = oaAnchors($W, $a, $p); if (!$A) continue;
        foreach ($A as $an) foreach ($a['steps'] as $si => $st) {
            if (!empty($st['unwired'])) continue;   /* a block not connected in Patch: shown, never run */
            if (isset($st['k']) && (int) $st['k'] !== (int) ($an['ctx']['k'] ?? 0)) continue;   /* a step that belongs to one milestone */
            $due = oaQuiet($W, oaDue($W, $st, $an['at']));
            $newer = 0; foreach ($A as $x) if ($x['at'] > $an['at'] && $x['at'] <= $due) $newer = $x['at'];
            $until = $an['ctx']['until'] ?? null;
            /* a step that would fall due after they came back (a new check-in) is never made: the check-in is the exit */
            for ($w = 0; $w <= (int) $a['waitDays']; $w++) {
                $d2 = $w === 0 ? $due : oaQuiet($W, $due + $w * OB_DAY);
                if ($until !== null && $d2 > (int) $until) break;
                $by[oaDay($W, $d2)][] = ['pi' => $pi, 'si' => $si, 'anchor' => $an['at'], 'ctx' => $an['ctx'], 'due' => $d2, 'newer' => $newer, 'late' => $w];
            }
        }
    }
    if ($key !== null) { if (count($memo) > 64) $memo = []; $memo[$key] = $by; }
    return $by;
}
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
    $todayCount = []; $autoCount = []; $todayAuto = [];
    $cand = []; $ver = isset($facts['_v']) ? (string) $facts['_v'] : null;
    foreach ($autos as $a) {
        $a = oaAutoDefaults($a); $exc = array_map('strtolower', (array) $a['audience']['excludeTags']);
        foreach (oaCands($W, $a, $people, $ver)[$day] ?? [] as $c) $cand[] = $c + ['a' => $a, 'st' => $a['steps'][$c['si']], 'p' => $people[$c['pi']], 'exc' => $exc];
    }
    /* the order they are worked through, which decides who yields when the cap is reached: the automation's priority first (a lower number goes
       first; 5 Dec 2026), then the moment due. A message that loses waits (waitDays) or is skipped. */
    usort($cand, fn($x, $y) => [(int) $x['a']['priority'], $x['due'], (string) $x['a']['id'], (string) $x['p']['id']] <=> [(int) $y['a']['priority'], $y['due'], (string) $y['a']['id'], (string) $y['p']['id']]);
    $seen = [];
    foreach ($cand as $c) {
        /* the same step for the same person and the same moment once only (a class can reach us twice from two polls) */
        $dk = $c['a']['id'] . '|' . $c['si'] . '|' . $c['p']['id'] . '|' . $c['anchor']; if (isset($seen[$dk])) continue; $seen[$dk] = 1;
        $a = $c['a']; $p = $c['p']; $st = $c['st']; $pid = (string) $p['id']; $svc = !empty($st['service']) || $a['purpose'] === 'service'; $why = null;
        $mine0 = array_values(array_filter($byP[$pid] ?? [], fn($l) => $l['a'] === $a['id']));
        /* waiting (waitDays): a step held back on its day is tried again on the next days; once it has gone (or it went on the day), nothing more */
        if (!empty($c['late']) && array_filter($mine0, fn($l) => (int) $l['s'] === $c['si'] && (int) $l['anchor'] === $c['anchor'])) continue;
        /* a later step needs the earlier one to have gone for the same start (Cammie's journey 2: the follow-up only after the first email) */
        if (isset($st['needs']) && !array_filter($mine0, fn($l) => (int) $l['s'] === (int) $st['needs'] && (int) $l['anchor'] === $c['anchor'])) continue;
        /* a TEXT step (2 Dec 2026, the Patch replica): it waits for texting to be set up and never sends. Worked out like an email for the
           audience, exits and once-rules, kept apart in every count (ch = sms), never in the email cap. The facts carry no phone numbers or text
           consent yet, so those are not checked; the suppression list by id (and by phone fingerprint when a number is known) is. */
        $sms = ($st['ch'] ?? 'email') === 'sms';
        $plan = (array) ($p['plan'] ?? []); $paid = !empty($plan['paid']); $planStart = oaTs($W, $plan['start'] ?? null) ?? 0;
        if (!$sms && (trim((string) ($p['email'] ?? '')) === '' || !filter_var(trim((string) $p['email']), FILTER_VALIDATE_EMAIL))) $why = 'no email address';
        elseif (!empty($p['unsubscribed'])) $why = 'unsubscribed (' . ($W['connector']['type'] ?? 'source') . ')';
        elseif (($sw = $sms ? oaSupWhySms($S, $p, $svc) : oaSupWhy($S, $p)) !== null) $why = 'on the suppression list: ' . $sw;
        /* consent: promotional emails need it; service emails (2 Dec 2026) go to everyone involved; cold outreach has none to ask for */
        elseif (!$sms && $a['kind'] !== 'cold' && $a['purpose'] !== 'service' && !empty($a['audience']['consent']) && empty($p['email_ok'])) $why = 'not opted in to marketing email';
        elseif ($sms && $a['purpose'] !== 'service' && array_key_exists('sms_ok', $p) && empty($p['sms_ok'])) $why = 'not opted in to texts';
        elseif (array_intersect($c['exc'], array_map('strtolower', (array) ($p['tags'] ?? [])))) $why = implode(', ', array_intersect(array_map('strtolower', (array) ($p['tags'] ?? [])), $c['exc'])) . ' account';
        elseif ($a['audience']['plans'] === 'free' && $paid && $a['trigger']['type'] !== 'plan_start') $why = 'on a paid plan';
        elseif ($a['audience']['plans'] === 'paid' && !$paid) $why = 'not on a paid plan';
        /* Cammie's journeys (5 Dec 2026): non-members only (a paid plan of any status, a suspended one too, is a member), nobody in the free-class / PPU
           journey, and no "we miss you" for a plan that started in the last planDays days (the welcome journey has them) */
        elseif (!empty($a['audience']['nonMember']) && (!empty($plan['paid_type']) || $paid)) $why = 'a member (' . ((string) ($plan['status'] ?? '') === 'Suspended' ? 'plan suspended' : 'paid plan') . ')';
        elseif (!empty($a['audience']['noClass']) && !empty($p['ppu'])) $why = 'in the free-class / PPU journey';
        elseif ((int) ($a['audience']['planDays'] ?? 0) > 0 && $planStart > 0 && $planStart > $c['due'] - (int) $a['audience']['planDays'] * OB_DAY) $why = 'joined in the last ' . (int) $a['audience']['planDays'] . ' days (the welcome journey)';
        /* the plan's NAME (2 Dec 2026: Patch's birthday branches split on CourtReserve's membership name, paid or not) */
        elseif (($pw = oaAudPlanWhy($a['audience'], trim((string) ($plan['name'] ?? '')))) !== null) $why = $pw;
        /* a member whose payment didn't go through gets that email, not the win-back (2 Dec 2026) */
        elseif ($a['trigger']['type'] === 'dues_lapsed' && oaPayFailed($W, $p) !== null) $why = 'payment didn\'t go through (gets that email instead)';
        if ($why === null && isset($c['ctx']['_no'][(string) $a['compareKey']])) $why = $c['ctx']['_no'][(string) $a['compareKey']];
        if ($why === null) foreach ((array) $a['exit'] as $ex) {
            if ($ex === 'paid_plan' && $paid && $planStart > $c['anchor'] && $a['trigger']['type'] !== 'plan_start') { $why = 'left the flow: started a paid plan'; break; }
            if ($ex === 'booked_class') foreach ((array) ($p['bookings'] ?? []) as $b) if ((oaTs($W, $b['start'] ?? null) ?? 0) > $c['anchor']) { $why = 'left the flow: booked a class'; break 2; }
        }
        if ($why === null && $c['newer'] && !in_array($a['trigger']['type'], ['birthday', 'class_booked', 'monthly', 'job_done', 'regular', 'milestone', 'absent', 'first_visit'], true)) $why = 'a newer one started for them';
        if ($why === null) {
            $mine = array_values(array_filter($byP[$pid] ?? [], fn($l) => $l['a'] === $a['id']));
            $once = (string) $a['once'];
            if ($once === 'ever' && array_filter($mine, fn($l) => (int) $l['s'] === $c['si'])) $why = 'already got it (once per person)';
            elseif ($once === 'year' && array_filter($mine, fn($l) => (int) $l['s'] === $c['si'] && substr((string) $l['day'], 0, 4) === substr($day, 0, 4))) $why = 'already got it this year';
            elseif (preg_match('/^days:(\d+)$/', $once, $m) && array_filter($mine, fn($l) => (int) $l['s'] === $c['si'] && (string) $l['day'] >= oaAddDays($day, -(int) $m[1]))) $why = 'got it in the last ' . $m[1] . ' days';
            elseif (array_filter($mine, fn($l) => (int) $l['s'] === $c['si'] && (int) $l['anchor'] === $c['anchor'])) $why = 'already got this step';
        }
        /* the same week as a birthday or win-back email (apart): a marketing email waits when one of those went in the last apartDays days */
        if ($why === null && !$sms && !$svc && $a['apart']) {
            $ad = (int) $a['apartDays']; $fromA = oaAddDays($day, -($ad - 1));
            foreach ($a['apart'] as $oid) {
                if (!empty($todayAuto[$pid][$oid])) { $why = 'another email in the same week (' . $oid . ')'; break; }
                if (array_filter($byP[$pid] ?? [], fn($l) => $l['a'] === $oid && (string) $l['day'] >= $fromA && empty($l['svc']) && ($l['ch'] ?? 'email') !== 'sms')) { $why = 'another email in the same week (' . $oid . ')'; break; }
            }
        }
        if ($why === null && !$sms && !empty($R['capOn']) && !($svc && !empty($R['serviceExempt']))) {
            $from = oaAddDays($day, -((int) $R['capDays'] - 1));
            $n = count(array_filter($byP[$pid] ?? [], fn($l) => (string) $l['day'] >= $from && empty($l['svc']) && ($l['ch'] ?? 'email') !== 'sms')) + ($todayCount[$pid] ?? 0);
            if ($n >= (int) $R['capN']) $why = 'over the cap (' . (int) $R['capN'] . ' in ' . (int) $R['capDays'] . ' days)' . ((int) $a['waitDays'] > 0 ? ((int) ($c['late'] ?? 0) >= (int) $a['waitDays'] ? ', skipped after waiting ' . (int) $a['waitDays'] . ' days' : ', waits') : '');
        }
        if ($why === null && (int) $a['dailyMax'] > 0 && ($autoCount[$a['id']] ?? 0) >= (int) $a['dailyMax']) $why = 'over this automation\'s daily cap';
        if ($why === null) { if (!$sms && !($svc && !empty($R['serviceExempt']))) $todayCount[$pid] = ($todayCount[$pid] ?? 0) + 1; $autoCount[$a['id']] = ($autoCount[$a['id']] ?? 0) + 1; if (!$sms && !$svc) $todayAuto[$pid][$a['id']] = 1; }
        /* what is not worth a row: a retry that fails for any reason but the cap or the same-week rule (it was shown on its own day), and the
           once-rules of the daily "regular" check (every regular, every day, would be a row) */
        if ($why !== null && !empty($c['late']) && !str_starts_with($why, 'over the cap') && !str_starts_with($why, 'another email')) continue;
        if ($why !== null && !empty($c['ctx']['_q']) && (str_starts_with($why, 'already got') || str_starts_with($why, 'got it'))) continue;
        $rows[] = ['a' => (string) $a['id'], 's' => $c['si'], 'step' => (string) $st['label'], 'p' => $pid, 'first' => (string) ($p['first_name'] ?? ''), 'email' => $sms ? '' : oaMask((string) ($p['email'] ?? '')),
            'due' => $c['due'], 'anchor' => $c['anchor'], 'ok' => $why === null, 'why' => $why ?? '', 'svc' => $svc, 'ch' => $sms ? 'sms' : 'email', 'ctx' => array_diff_key($c['ctx'], ['_no' => 1, '_q' => 1, 'until' => 1, 'k' => 1])];
    }
    return $rows;
}
/** the automations a shadow run covers: everything past Draft, not paused */
function oaRunnable(array $A): array { return array_values(array_filter(array_map('oaAutoDefaults', $A), fn($a) => $a['state'] !== 'Draft' && empty($a['paused']))); }
function oaFacts(string $ws): array {
    static $fresh = []; if (!isset($fresh[$ws])) { $fresh[$ws] = 1; $W = oaWs($ws); if ($W && ($W['connector']['type'] ?? '') === 'demo') oaDemoRefresh($W); }
    $f = oaData() . '/ws/' . $ws . '/people.json'; clearstatcache(true, $f);
    $F = (array) oaJ('ws/' . $ws . '/people.json', ['people' => [], 'compare' => [], 'at' => 0, 'source' => '']);
    $F['people'] = array_values((array) ($F['people'] ?? [])); $F['_v'] = $ws . ':' . (int) @filemtime($f) . ':' . (int) @filesize($f) . ':' . (int) ($F['at'] ?? 0);
    return $F; }

/** the shadow run for one day: recompute that day from scratch, keep earlier days as they were. Only for a workspace that is ON. */
function oaShadowDay(array $W, string $day): array {
    $ws = (string) $W['id']; $A = oaRunnable(oaAutos($ws)); $F = oaFacts($ws);
    $L = array_values(array_filter(oaLedger($ws), fn($l) => (string) $l['day'] !== $day));
    $rows = oaEval($W, $A, $F, $day, $L);
    foreach ($rows as $r) if ($r['ok']) $L[] = ['a' => $r['a'], 's' => $r['s'], 'p' => $r['p'], 'anchor' => $r['anchor'], 'day' => $day, 'svc' => $r['svc'], 'ch' => $r['ch'] ?? 'email'];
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
        $ours = []; foreach ($rows as $r) if ($r['a'] === $a['id'] && $r['ok'] && ($r['ch'] ?? 'email') === 'email') $ours[$r['p']] = 1;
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
    $ws = (string) $W['id']; $F = $facts ?? oaFacts($ws); $L = oaLedger($ws); $d0 = oaDay($W); $people = []; $sends = 0; $out = []; $texts = 0; $tp = [];
    $all = oaRunnable(oaAutos($ws)); $a = oaAutoDefaults($a);
    $others = array_values(array_filter($all, fn($x) => $x['id'] !== $a['id'])); $set = array_merge($others, [$a]);
    for ($i = 0; $i < 7; $i++) {
        $day = oaAddDays($d0, $i); $L = array_values(array_filter($L, fn($l) => (string) $l['day'] !== $day));
        foreach (oaEval($W, $set, $F, $day, $L) as $r) {
            if ($r['ok']) $L[] = ['a' => $r['a'], 's' => $r['s'], 'p' => $r['p'], 'anchor' => $r['anchor'], 'day' => $day, 'svc' => $r['svc'], 'ch' => $r['ch'] ?? 'email'];
            if ($r['a'] !== $a['id']) continue;
            if ($r['ok'] && ($r['ch'] ?? 'email') === 'sms') { $tp[$r['p']] = 1; $texts++; } elseif ($r['ok']) { $people[$r['p']] = 1; $sends++; } else $out[$r['why']] = ($out[$r['why']] ?? 0) + 1;
        }
    }
    arsort($out); return ['people' => count($people), 'sends' => $sends, 'texts' => $texts, 'textPeople' => count($tp), 'out' => $out, 'from' => $d0, 'to' => oaAddDays($d0, 6)];
}
/** oaWeek for every automation at once (the list page): one 7-day run of everything that runs, and one more run for the Drafts and paused
 *  ones together (which the shared run leaves out; 2 Dec 2026: Peak's Patch replica has over a dozen Off ones, so they share one run on top
 *  of everything that runs, instead of one each). The first run's numbers are oaWeek's; a Draft's are oaWeek's but for the caps it shares
 *  with the other Drafts. A fraction of the work on a club-sized roster. Texts are counted apart from emails. */
/* 7 Dec 2026 (Matthew: "the email automations opens slowly and loads slow"): the 7-day forecast simulates every person against every
   automation (about 4 s on Peak's 12,762 people), and the page asked for it on every load. It is kept in ws/<id>/week-cache.json and
   reused while nothing it depends on changed: the day, the automations minus their words and history (who gets an email doesn't depend
   on the words), the workspace's rules, and the people, ledger and suppression files. Any change there works it out again. */
function oaWeekAll(array $W, array $A, ?array $facts = null): array {
    $ws = (string) $W['id']; $d = oaData() . '/ws/' . $ws . '/'; clearstatcache();
    $F = $facts ?? oaFacts($ws);
    $mt = fn($f) => (string) @filemtime($d . $f) . ':' . (string) @filesize($d . $f);
    $strip = fn($a) => array_diff_key(array_replace((array) $a, ['steps' => array_map(fn($s) => array_diff_key((array) $s, ['versions' => 1]), (array) ($a['steps'] ?? []))]),
        array_flip(['hist', 'thread', 'notes', 'updated', 'approved', 'sentForApproval', 'desc', 'origin']));
    $key = sha1((string) json_encode([oaDay($W), array_map($strip, $A), array_diff_key($W, array_flip(['updated', 'checklist', 'note', 'senderNotes', 'samples'])),
        $mt('people.json'), $mt('ledger.json'), $mt('suppress.json'), (int) ($F['at'] ?? 0), count((array) ($F['people'] ?? []))]));
    $cf = $d . 'week-cache.json'; $c = is_file($cf) ? json_decode((string) @file_get_contents($cf), true) : null;
    if (is_array($c) && ($c['k'] ?? '') === $key && is_array($c['o'] ?? null)) return $c['o'];
    $o = oaWeekAllRun($W, $A, $F);
    if (is_dir($d) && @file_put_contents($cf . '.tmp', (string) json_encode(['k' => $key, 'at' => time(), 'o' => $o])) !== false) { @chmod($cf . '.tmp', 0600); @rename($cf . '.tmp', $cf); }
    return $o;
}
function oaWeekAllRun(array $W, array $A, array $F): array {
    $ws = (string) $W['id']; $d0 = oaDay($W); $run = oaRunnable($A);
    $runIds = array_flip(array_map(fn($a) => (string) $a['id'], $run));
    $rest = array_values(array_filter(array_map('oaAutoDefaults', $A), fn($a) => !isset($runIds[(string) $a['id']])));
    $sim = function (array $set, array $count) use ($W, $F, $ws, $d0): array {
        $L = oaLedger($ws); $R = []; foreach ($count as $id => $_) $R[$id] = ['people' => [], 'sends' => 0, 'texts' => 0, 'tp' => [], 'out' => []];
        for ($i = 0; $i < 7; $i++) {
            $day = oaAddDays($d0, $i); $L = array_values(array_filter($L, fn($l) => (string) $l['day'] !== $day));
            foreach (oaEval($W, $set, $F, $day, $L) as $r) {
                if ($r['ok']) $L[] = ['a' => $r['a'], 's' => $r['s'], 'p' => $r['p'], 'anchor' => $r['anchor'], 'day' => $day, 'svc' => $r['svc'], 'ch' => $r['ch'] ?? 'email'];
                if (!isset($R[$r['a']])) continue;
                if ($r['ok'] && ($r['ch'] ?? 'email') === 'sms') { $R[$r['a']]['tp'][$r['p']] = 1; $R[$r['a']]['texts']++; }
                elseif ($r['ok']) { $R[$r['a']]['people'][$r['p']] = 1; $R[$r['a']]['sends']++; }
                else $R[$r['a']]['out'][$r['why']] = ($R[$r['a']]['out'][$r['why']] ?? 0) + 1;
            }
        }
        return $R;
    };
    $R = $sim($run, $runIds);
    if ($rest) $R += $sim(array_merge($run, $rest), array_flip(array_map(fn($a) => (string) $a['id'], $rest)));
    $o = [];
    foreach ($A as $a) {
        $x = $R[(string) $a['id']]; arsort($x['out']);
        $o[(string) $a['id']] = ['people' => count($x['people']), 'sends' => $x['sends'], 'texts' => $x['texts'], 'textPeople' => count($x['tp']), 'out' => $x['out'], 'from' => $d0, 'to' => oaAddDays($d0, 6)];
    }
    return $o;
}
/** per automation, per day: how many each shadow day would have sent and left out, and what the old system sent (the status page) */
function oaDaily(array $W, int $days = 14): array {
    $ws = (string) $W['id']; $today = oaDay($W); $out = [];
    for ($i = $days - 1; $i >= 0; $i--) {
        $day = oaAddDays($today, -$i); $s = oaJ('ws/' . $ws . '/shadow/' . $day . '.json', null); if (!is_array($s)) { $out[] = ['day' => $day, 'none' => true]; continue; }
        $per = []; foreach ((array) $s['rows'] as $r) { $k = (string) $r['a']; $per[$k] ??= ['would' => 0, 'out' => 0, 'texts' => 0]; $per[$k][$r['ok'] ? ((($r['ch'] ?? 'email') === 'sms') ? 'texts' : 'would') : 'out']++; }
        foreach ((array) ($s['compare'] ?? []) as $k => $c) { $per[$k] ??= ['would' => 0, 'out' => 0]; $per[$k]['theirs'] = $c['theirsCount'] ?? ((int) ($c['both'] ?? 0) + (int) ($c['onlyTheirs'] ?? 0)); }
        /* worked out after the day was over (a backfill, on the facts held then): said so on the page */
        $late = (int) ($s['at'] ?? 0) > oaAt($W, oaAddDays($day, 1), 6);
        $out[] = ['day' => $day, 'at' => (int) ($s['at'] ?? 0), 'late' => $late, 'per' => $per];
    }
    return $out;
}
/** recompute the last $n days' shadow, oldest first, on the facts held now (after automations are added or rebuilt). Nothing sends. */
function oaBackfill(array $W, int $n): array {
    $o = []; $today = oaDay($W); for ($i = max(1, min(60, $n)) - 1; $i >= 0; $i--) { $d = oaAddDays($today, -$i); $r = oaShadowDay($W, $d); $o[$d] = count(array_filter($r['rows'], fn($x) => $x['ok'])); }
    return $o;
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
/** what still blocks approval: [bracket] blanks, missing subject, missing postal address, unknown merge fields.
 *  $blanks false (14 Dec 2026): leave the blanks out. Blanks no longer stop "Send for approval", only Approve: the approver fills them in
 *  on the side by side (oaBlanks, api.php fill). Everything else blocks both. */
function oaBlockers(array $W, array $a, bool $blanks = true): array {
    $o = []; if (str_contains((string) ($a['trigger']['category'] ?? ''), '[')) $o[] = 'Rules: the class category is not set yet.';
    if (trim((string) $W['address']) === '') $o[] = 'The workspace has no postal address (Settings): every email must carry one.';
    $wired = array_values(array_filter($a['steps'], fn($s) => empty($s['unwired'])));
    if (!$wired) $o[] = 'Nothing to send: no step is connected' . (in_array($a['trigger']['type'] ?? '', ['none'], true) ? ' and there is no trigger' : '') . '.';
    if (($a['trigger']['type'] ?? '') === 'none' && $wired) $o[] = 'Rules: there is no trigger.';
    if (($a['trigger']['type'] ?? '') === 'sms_in') $o[] = 'Rules: it starts from an inbound text, which waits for texting to be set up.';
    foreach ($wired as $s) {
        if (($s['ch'] ?? 'email') === 'sms') { $o[] = $s['label'] . ': a text: waits for texting to be set up (no text sender).'; continue; }
        $v = oaStepCur($s); $all = $v['subject'] . ' ' . $v['pre']; foreach ((array) $v['blocks'] as $b) $all .= ' ' . implode(' ', oaBlockWords((array) $b));
        if (($v['design'] ?? '') === 'full') $all .= ' ' . (string) ($v['text'] ?? '');
        $o = array_merge($o, oaDesignBlockers($v, (string) $s['label']));
        if (trim((string) $v['subject']) === '') $o[] = $s['label'] . ': no subject.';
        if ($blanks && ($nb = count(oaBlanks($v)))) $o[] = oaBlankLine((string) $s['label'], $nb);
        if (preg_match_all('/\{([a-z_]+)\}/', $all, $m)) { $bad = array_diff(array_unique($m[1]), array_keys(OA_MERGE)); if ($bad) $o[] = $s['label'] . ': unknown merge field {' . implode('}, {', $bad) . '}.'; }
        if (preg_match('/^DRAFT\b/i', trim((string) $v['subject'])) || stripos($all, 'DRAFT PLACEHOLDER') !== false) $o[] = $s['label'] . ': still marked DRAFT.';
    }
    return $o;
}

/* ================================================================ blanks (14 Dec 2026)
 * Matthew: "Give cammie the option to fill in the blanks right then an there where blanks are needed to be filled in. Have them all ready for
 * approval". A blank is a [bracket] in an email's current version ([FILL: ...], [IMAGE: ...], [LINK: ...]): the bracket text is its hint.
 * The same bracket text is one blank however often it appears (the HTML and its plain-text copy both hold it). Kinds, from where it sits:
 *   photo  in an image's src          -> a web address of a photo (https only), the whole src replaced
 *   link   in a link's href (or after http:// in the plain text) -> a web address (https, http, mailto, tel), the whole href replaced
 *   words  anywhere else              -> plain words, escaped into the HTML
 * line = every place it sits is a line of its own (a <p> holding only it, a plain-text line), so it can be left out instead of filled.
 * Blanks block Approve, never "Send for approval" (oaBlockers $blanks). Filling them is a new version of the email (api.php fill) and keeps
 * an automation that waits for approval waiting: the approver is filling in the version she is approving. */
const OA_BLANK_RE = '/\[[^\]]+\]/';
function oaBlankKey(string $m): string { return html_entity_decode($m, ENT_QUOTES | ENT_HTML5, 'UTF-8'); }
function oaBlankLine(string $label, int $n): string { return $label . ': ' . $n . ' blank' . ($n === 1 ? '' : 's') . ' to fill in.'; }
/** where a [bracket] at $at in custom HTML sits: [kind, line] */
function oaBlankHtmlCtx(string $h, int $at, int $len): array {
    $before = substr($h, 0, $at); $after = substr($h, $at + $len);
    $lt = strrpos($before, '<'); $gt = strrpos($before, '>');
    if ($lt !== false && ($gt === false || $lt > $gt)) {   /* inside a tag: which attribute */
        $attr = preg_match('/([a-zA-Z:-]+)\s*=\s*["\']?[^"\'<>]*$/', substr($before, $lt), $m) ? strtolower($m[1]) : '';
        return [$attr === 'src' ? 'photo' : ($attr === 'href' ? 'link' : 'words'), false];
    }
    return ['words', (bool) preg_match('#<p\b[^>]*>\s*$#i', $before) && (bool) preg_match('#^\s*</p>#i', $after)];
}
/** every [bracket] in one version, where it sits: list of [key, kind, line] */
function oaBlankHits(array $v): array {
    $o = [];
    $plain = function (string $s, bool $lineOk) use (&$o) {
        if (!preg_match_all(OA_BLANK_RE, $s, $m, PREG_OFFSET_CAPTURE)) return;
        foreach ($m[0] as [$x, $at]) {
            $before = substr($s, 0, $at); $after = substr($s, $at + strlen($x));
            $url = (bool) preg_match('#(https?://|mailto:|tel:)\S*$#i', $before);
            $ls = strrpos($before, "\n"); $le = strpos($after, "\n");
            $line = $lineOk && !$url && trim(substr($before, $ls === false ? 0 : $ls + 1)) === '' && trim($le === false ? $after : substr($after, 0, $le)) === '';
            $o[] = [$x, $url ? 'link' : 'words', $line];
        }
    };
    $plain((string) ($v['subject'] ?? ''), false); $plain((string) ($v['pre'] ?? ''), false);
    if (($v['design'] ?? '') === 'full') $plain((string) ($v['text'] ?? ''), true);
    foreach ((array) ($v['blocks'] ?? []) as $b) {
        $t = (string) ($b['t'] ?? '');
        if ($t === 'html') {
            $h = (string) ($b['html'] ?? '');
            if (preg_match_all(OA_BLANK_RE, $h, $m, PREG_OFFSET_CAPTURE)) foreach ($m[0] as [$x, $at]) $o[] = array_merge([oaBlankKey($x)], oaBlankHtmlCtx($h, $at, strlen($x)));
            continue;
        }
        array_walk_recursive($b, function ($val, $k) use (&$o, $plain, $t) {
            if (!is_string($val) || in_array($k, ['t', 'c', 'align'], true) || !preg_match_all(OA_BLANK_RE, $val, $m)) return;
            if (in_array($k, ['src', 'link', 'href'], true)) { foreach ($m[0] as $x) $o[] = [$x, $k === 'src' ? 'photo' : 'link', false]; return; }
            $plain($val, $t === 'text' && $k === 'v');
        });
    }
    return $o;
}
/** the blanks of one version, each once, in order: [{key, kind, line, n}] */
function oaBlanks(array $v): array {
    $B = []; $rank = ['words' => 0, 'link' => 1, 'photo' => 2];
    foreach (oaBlankHits($v) as [$k, $kind, $line]) {
        if (!isset($B[$k])) { $B[$k] = ['key' => $k, 'kind' => $kind, 'line' => $line, 'n' => 1]; continue; }
        if ($rank[$kind] > $rank[$B[$k]['kind']]) $B[$k]['kind'] = $kind;
        $B[$k]['line'] = $B[$k]['line'] && $line; $B[$k]['n']++;
    }
    foreach ($B as &$x) if ($x['kind'] !== 'words') $x['line'] = false; unset($x);
    return array_values($B);
}
/** per email (step index): how many blanks its current version has (emails only, connected ones only) */
function oaBlankCounts(array $a): array {
    $o = []; foreach ((array) $a['steps'] as $k => $s) if (($s['ch'] ?? 'email') !== 'sms' && empty($s['unwired']) && ($n = count(oaBlanks(oaStepCur($s))))) $o[$k] = $n; return $o;
}
/**
 * Fill blanks in one version. $fills: key => what to put there ('' = not this time); $leave: keys to leave out (only a blank on lines of
 * its own). Returns ['v' => the version with subject, pre, blocks and text filled, 'filled' => n, 'left' => n] or ['error' => ...].
 * Words are escaped into the HTML; a link or photo replaces the whole href or src. Nothing else in the email changes.
 */
function oaBlanksFill(array $v, array $fills, array $leave): array {
    $B = []; foreach (oaBlanks($v) as $x) $B[$x['key']] = $x;
    $F = []; $L = [];
    foreach ($fills as $k => $val) {
        $k = (string) $k; if (!isset($B[$k])) return ['error' => 'That blank is not in this email any more: ' . mb_substr($k, 0, 80) . '. Open it again.'];
        $val = trim((string) preg_replace('/\s+/u', ' ', (string) $val)); if ($val === '') continue;
        if (mb_strlen($val) > 500) return ['error' => 'That is too long for one blank (500 characters at most).'];
        if (strpbrk($val, '[]') !== false) return ['error' => 'Leave out the [ and ] in what you type.'];
        $kind = $B[$k]['kind'];
        if ($kind === 'photo' && (!preg_match('#^https://\S+$#i', $val) || oaSafeUrl($val, true) === null)) return ['error' => 'A photo needs its web address, starting https:// (' . mb_substr($k, 0, 60) . ').'];
        if ($kind === 'link' && (!preg_match('#^(https?://|mailto:|tel:)\S+$#i', $val) || oaSafeUrl($val) === null)) return ['error' => 'A link needs a web address, starting https:// (' . mb_substr($k, 0, 60) . ').'];
        $F[$k] = [$val, $kind];
    }
    foreach ($leave as $k) {
        $k = (string) $k; if (isset($F[$k])) continue;
        if (!isset($B[$k])) return ['error' => 'That blank is not in this email any more: ' . mb_substr($k, 0, 80) . '. Open it again.'];
        if (!$B[$k]['line']) return ['error' => 'Only a blank on a line of its own can be left out: ' . mb_substr($k, 0, 80) . '.'];
        $L[$k] = true;
    }
    if (!$F && !$L) return ['error' => 'Fill in a blank first.'];
    $esc = fn(string $x) => htmlspecialchars($x, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $plain = function (string $s, bool $lines) use ($F, $L): string {
        if ($lines) foreach (array_keys($L) as $k) $s = (string) preg_replace('/^[ \t]*' . preg_quote($k, '/') . '[ \t]*(\r?\n|$)/m', '', $s);
        foreach ($F as $k => [$val, $kind]) {
            if ($kind !== 'words') $s = (string) preg_replace_callback('#(https?://|mailto:|tel:)[^\s\[\]]*' . preg_quote($k, '#') . '#i', fn() => $val, $s);
            $s = str_replace($k, $val, $s);
        }
        return $s;
    };
    $html = function (string $h) use ($F, $L, $esc): string {
        $h = (string) preg_replace_callback('/(\s(?:src|href)\s*=\s*)(?:"([^"]*)"|\'([^\']*)\')/i', function ($m) use ($F, $esc) {
            $val = ($m[2] ?? '') !== '' ? $m[2] : ($m[3] ?? '');
            if (preg_match_all(OA_BLANK_RE, $val, $mm)) foreach ($mm[0] as $x) { $k = oaBlankKey($x); if (isset($F[$k]) && $F[$k][1] !== 'words') return $m[1] . '"' . $esc($F[$k][0]) . '"'; }
            return $m[0];
        }, $h);
        if ($L) $h = (string) preg_replace_callback('#<p\b[^>]*>\s*(\[[^\]]+\])\s*</p>[ \t]*\n?#i', fn($m) => isset($L[oaBlankKey($m[1])]) ? '' : $m[0], $h);
        return (string) preg_replace_callback(OA_BLANK_RE, function ($m) use ($F, $esc) { $k = oaBlankKey($m[0]); return isset($F[$k]) ? $esc($F[$k][0]) : $m[0]; }, $h);
    };
    $walk = function ($node, string $k, string $t) use (&$walk, $F, $plain) {
        if (is_array($node)) { foreach ($node as $kk => $vv) $node[$kk] = $walk($vv, (string) $kk, $t); return $node; }
        if (!is_string($node) || in_array($k, ['t', 'c', 'align'], true)) return $node;
        if (in_array($k, ['src', 'link', 'href'], true)) { if (preg_match_all(OA_BLANK_RE, $node, $mm)) foreach ($mm[0] as $x) if (isset($F[$x]) && $F[$x][1] !== 'words') return $F[$x][0]; return $node; }
        return $plain($node, $t === 'text' && $k === 'v');
    };
    $n = $v; $n['subject'] = $plain((string) ($v['subject'] ?? ''), false); $n['pre'] = $plain((string) ($v['pre'] ?? ''), false);
    if (($v['design'] ?? '') === 'full' && isset($v['text'])) $n['text'] = $plain((string) $v['text'], true);
    $blocks = [];
    foreach ((array) ($v['blocks'] ?? []) as $b) {
        $t = (string) ($b['t'] ?? '');
        if ($t === 'html') { $b['html'] = $html((string) ($b['html'] ?? '')); $blocks[] = $b; continue; }
        $was = (string) ($b['v'] ?? ''); $b = $walk($b, '', $t);
        if ($t === 'text' && trim($was) !== '' && trim((string) ($b['v'] ?? '')) === '') continue;   /* a text block that held only a left-out blank goes */
        $blocks[] = $b;
    }
    $n['blocks'] = $blocks;
    $still = array_intersect(array_column(oaBlanks($n), 'key'), array_merge(array_keys($F), array_keys($L)));
    if ($still) return ['error' => 'Could not fill ' . mb_substr((string) reset($still), 0, 80) . ' everywhere it appears. Change it in the editor instead.'];
    return ['v' => $n, 'filled' => count($F), 'left' => count($L)];
}

/* ---- photos for the blanks (14 Dec 2026, Matthew: "Do what you think is best"): a photo blank took only a pasted https address and the app
   had no upload, so Cammie (editor on Peak) uploads her own photo from her phone or computer. Kept in ws/<id>/photos/ (beside public_html,
   never in git), served by a.php?w=<ws>&p=<32 hex>.jpg to anyone (an email client loads images with no sign-in), so the name is the only key:
   128 random bits, no listing anywhere. Every upload is redrawn by GD: JPEG, the long side at most OA_PHOTO_EDGE, turned upright from its
   EXIF orientation, and with no EXIF or other metadata left (a phone photo can carry where it was taken). Only her own photos: never AI. */
const OA_PHOTO_MAX_BYTES = 10 * 1024 * 1024;   /* what comes in */
const OA_PHOTO_MAX_PX = 60000000;              /* 60 megapixels: anything bigger is refused before it is decoded */
const OA_PHOTO_EDGE = 1200;                    /* the long side of what goes out (an email is 600 px wide: sharp at 2x) */
const OA_PHOTO_Q = 82;
const OA_PHOTO_PER_HOUR = 30;                  /* per person */
const OA_PHOTO_PER_WS = 2000;                  /* files in one workspace */
function oaPhotoDir(string $ws): string { return oaData() . '/ws/' . $ws . '/photos'; }
function oaPhotoUrl(string $ws, string $file): string { return oaBase() . '/a.php?w=' . rawurlencode($ws) . '&p=' . rawurlencode($file); }
/** how many uploads this person had left this hour (before this one); $take = 1 counts one now, if any were left. Every try counts, a refused
 *  one too. One file per data folder (photo-tries.json; the key is a hash of workspace and person). */
function oaPhotoRate(string $who, int $take = 0): int {
    $f = oaData() . '/photo-tries.json'; $h = @fopen($f, 'c+'); if (!$h) return 0;
    flock($h, LOCK_EX); $T = json_decode((string) stream_get_contents($h), true); $T = is_array($T) ? $T : []; $now = obNow();
    foreach ($T as $k => $v) { $T[$k] = array_values(array_filter((array) $v, fn($t) => (int) $t > $now - 3600)); if (!$T[$k]) unset($T[$k]); }
    $k = hash('sha256', $who); $left = OA_PHOTO_PER_HOUR - count($T[$k] ?? []);
    if ($take && $left > 0) $T[$k][] = $now;
    ftruncate($h, 0); rewind($h); fwrite($h, (string) json_encode($T)); fflush($h); flock($h, LOCK_UN); fclose($h); @chmod($f, 0600);
    return max(0, $left);
}
/**
 * One uploaded photo (the raw bytes) for workspace $ws: checked by its content (JPEG, PNG or WebP; HEIC is refused with a plain answer, as
 * this host's PHP has no HEIC decoder), turned upright, resized, re-encoded without metadata and stored. Returns
 * ['file', 'url', 'w', 'h', 'bytes'] or ['error' => ..., 'code' => http status].
 */
function oaPhotoStore(string $ws, string $bytes): array {
    $n = strlen($bytes);
    if ($n === 0) return ['error' => 'No photo came through. Try again.', 'code' => 400];
    if ($n > OA_PHOTO_MAX_BYTES) return ['error' => 'That photo is too big (10 MB at most).', 'code' => 413];
    $mime = (string) (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
    if (in_array($mime, ['image/heic', 'image/heif', 'image/avif'], true) || preg_match('/^.{4}ftyp(heic|heix|hevc|mif1|msf1|avif)/s', $bytes))
        return ['error' => 'That is an iPhone HEIC photo, which this can\'t read. Use a JPG or PNG (on an iPhone: Settings > Camera > Formats > Most Compatible, or share it as a JPG).', 'code' => 415];
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) return ['error' => 'That isn\'t a photo this can use. Use a JPG, PNG or WebP.', 'code' => 415];
    $sz = @getimagesizefromstring($bytes);
    if (!$sz || $sz[0] < 1 || $sz[1] < 1) return ['error' => 'That photo could not be read. Try another.', 'code' => 415];
    if ($sz[0] * $sz[1] > OA_PHOTO_MAX_PX) return ['error' => 'That photo has too many pixels. Use a smaller copy.', 'code' => 413];
    if (count(glob(oaPhotoDir($ws) . '/*.jpg') ?: []) >= OA_PHOTO_PER_WS) return ['error' => 'This workspace has too many photos. Ask Matthew.', 'code' => 507];
    $im = @imagecreatefromstring($bytes);
    if (!$im) return ['error' => 'That photo could not be read. Try another.', 'code' => 415];
    if ($mime === 'image/jpeg' && function_exists('exif_read_data')) {   /* turn it upright: the orientation a phone camera records */
        $s = fopen('php://memory', 'r+'); fwrite($s, $bytes); rewind($s); $ex = @exif_read_data($s); fclose($s);
        $o = (int) ($ex['Orientation'] ?? 1);
        if (in_array($o, [2, 4, 5, 7], true)) imageflip($im, $o === 4 ? IMG_FLIP_VERTICAL : IMG_FLIP_HORIZONTAL);
        $deg = [3 => 180, 5 => 90, 6 => 270, 7 => 270, 8 => 90][$o] ?? 0;   /* imagerotate turns anticlockwise */
        if ($deg) { $r = imagerotate($im, $deg, 0); if ($r) { imagedestroy($im); $im = $r; } }
    }
    $w = imagesx($im); $h = imagesy($im); $k = min(1, OA_PHOTO_EDGE / max($w, $h)); $nw = max(1, (int) round($w * $k)); $nh = max(1, (int) round($h * $k));
    $out = imagecreatetruecolor($nw, $nh); imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));   /* a see-through PNG lands on white */
    imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $w, $h); imagedestroy($im); imageinterlace($out, true);
    ob_start(); imagejpeg($out, null, OA_PHOTO_Q); $jpg = (string) ob_get_clean(); imagedestroy($out);
    if ($jpg === '') return ['error' => 'Could not keep the photo. Try again.', 'code' => 500];
    $d = oaPhotoDir($ws); if (!is_dir($d) && !@mkdir($d, 0700, true)) return ['error' => 'Could not keep the photo. Try again.', 'code' => 500];
    $file = bin2hex(random_bytes(16)) . '.jpg'; $t = $d . '/.' . $file . '.tmp';
    if (@file_put_contents($t, $jpg, LOCK_EX) !== strlen($jpg)) { @unlink($t); return ['error' => 'Could not keep the photo. Try again.', 'code' => 500]; }
    @chmod($t, 0600); if (!@rename($t, $d . '/' . $file)) { @unlink($t); return ['error' => 'Could not keep the photo. Try again.', 'code' => 500]; }
    return ['file' => $file, 'url' => oaPhotoUrl($ws, $file), 'w' => $nw, 'h' => $nh, 'bytes' => strlen($jpg)];
}

/* ---- send for approval from the command line (14 Dec 2026, Matthew: "Have them all ready for approval send the 9 but also send the 15 with
   her ability to add in the blanks"): the same rule as api.php state-to (Shadow -> Awaiting approval; blanks may go, anything else that blocks
   stops it). Approving is never done here. Returns [automation id => 'sent' | why not]. */
function oaAskApproval(string $ws, array $ids, string $by, string $note): array {
    $W = oaWs($ws); if (!$W) return ['error' => 'no such workspace'];
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $out = []; $now = obNow();
    foreach ($A as &$a) {
        if ($ids !== ['--all-shadow'] && !in_array($a['id'], $ids, true)) continue;
        if ($a['state'] !== 'Shadow') { if ($ids !== ['--all-shadow']) $out[$a['id']] = 'not in Shadow (' . $a['state'] . ')'; continue; }
        $bl = oaBlockers($W, $a, false); if ($bl) { $out[$a['id']] = 'blocked: ' . $bl[0]; continue; }
        $a['state'] = 'Awaiting approval'; $a['sentForApproval'] = ['at' => $now, 'by' => $by];
        $a['hist'][] = ['at' => $now, 'by' => $by, 'what' => 'sent it for approval' . ($note !== '' ? ' (' . $note . ')' : ''), 'ap' => false]; $a['updated'] = $now;
        $out[$a['id']] = 'sent' . (($n = array_sum(oaBlankCounts($a))) ? ' (' . $n . ' blank' . ($n === 1 ? '' : 's') . ' to fill in)' : '');
    } unset($a);
    foreach ($ids as $id) if ($id !== '--all-shadow' && !isset($out[$id])) $out[$id] = 'no such automation';
    if (array_filter($out, fn($x) => str_starts_with($x, 'sent'))) {
        if (!oaAutosSave($ws, $A)) return ['error' => 'could not save'];
        oaLog($ws, ['by' => $by, 'what' => count(array_filter($out, fn($x) => str_starts_with($x, 'sent'))) . ' automations sent for approval from the command line']);
    }
    return $out;
}
/* ---- the tagline under every email (17 Dec 2026, Cammie via J.A.R.V.I.S., Matthew: "yes go ahead and swap it in"): the brand kit's tagline
   image (taglineImg, a file in the workspace's assets) when there is one, else the tagline as text, else nothing. Centred below the card in
   every layout (light, full, the plain newsletter); the plain-text copy keeps the words. */
function oaTaglineFoot(array $W, string $assetBase, string $font): string {
    $B = $W['brand']; $t = trim((string) ($B['tagline'] ?? '')); $f = trim((string) ($B['taglineImg'] ?? ''));
    /* 31 Dec 2026 (Matthew: the tagline image showed broken in the approval side by side): the previews pass a relative 'a.php?...' base, which a
       srcdoc preview frame does not resolve; the image always gets the full address, as the sent emails already do */
    if ($f !== '' && !preg_match('#^https?://#i', $assetBase) && function_exists('oaBase')) $assetBase = oaBase() . '/' . ltrim($assetBase, './');
    if ($f !== '') return '<p style="margin:18px 0 0;text-align:center"><img src="' . oaH($assetBase . rawurlencode($f)) . '" alt="' . oaH($t !== '' ? $t : oaPublicName($W)) . '" width="260" style="display:inline-block;width:260px;max-width:70%;height:auto;border:0"></p>';
    return $t !== '' ? '<p style="margin:16px 0 0;font:600 13px ' . $font . ';color:' . oaH((string) $B['colors']['heading']) . '">' . oaH($t) . '</p>' : '';
}
/** the dark tagline band at the bottom of each email's own HTML (the 14 Dec tagline) comes out once the tagline image is in the footer, as a
    new version of every email that has it (an Approved automation goes back to waiting, as oaRetagline). */
function oaDropTaglineBand(string $ws, string $by, bool $dry = false): array {
    $re = '#<tr>\s*<td\b[^>]*>\s*learn\.?\s+play\.?\s+connect\.?\s+(<span\b[^>]*>\s*)?belong\.?(\s*</span>)?\s*</td>\s*</tr>\s*#i';
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $now = obNow(); $emails = [];
    foreach ($A as &$a) {
        $changed = [];
        foreach ($a['steps'] as $k => &$st) {
            if (($st['ch'] ?? 'email') === 'sms' || empty($st['versions'])) continue;
            $cur = oaStepCur($st); $n = $cur; $hit = 0;
            foreach ($n['blocks'] as &$b) if (($b['t'] ?? '') === 'html') { $b['html'] = (string) preg_replace($re, '', (string) $b['html'], -1, $c); $hit += $c; } unset($b);
            if (!$hit) continue;
            $n['v'] = (int) $cur['v'] + 1; $n['at'] = $now; $n['by'] = $by; $n['note'] = 'the tagline band moved to the brand kit footer (the tagline logo)'; unset($n['from'], $n['fill']);
            $st['versions'][] = $n; $changed[] = (string) $st['label']; $emails[] = $a['id'] . ':' . ($k + 1);
        } unset($st);
        if (!$changed) continue;
        $what = 'the tagline band taken out of ' . implode(', ', $changed) . ' (the tagline logo is in the footer now)';
        if ($a['state'] === 'Approved') { $a['state'] = 'Awaiting approval'; $a['sentForApproval'] = ['at' => $now, 'by' => $by]; $what .= ': back to waiting for approval'; }
        elseif ($a['state'] === 'Awaiting approval') $what .= ': still waiting for approval';
        $a['hist'][] = ['at' => $now, 'by' => $by, 'what' => $what, 'ap' => false]; $a['updated'] = $now;
    } unset($a);
    if (!$dry && $emails) {
        if (!oaAutosSave($ws, $A)) return ['error' => 'could not save the emails'];
        oaLog($ws, ['by' => $by, 'what' => 'tagline band taken out of ' . count($emails) . ' emails (the tagline logo is in the footer)']);
    }
    return ['emails' => $emails];
}
/* ---- a new tagline in every email (14 Dec 2026, Matthew: Peak's tagline is now "Learn. Play. CONNECT. Belong."): the workspace's brand
   tagline, and the old tagline (any case or spacing, a <span> around its last word kept) in the current version of every email, as a new
   version. Like filling a blank, it keeps an automation waiting for approval waiting (an Approved one goes back to waiting). */
function oaRetagline(string $ws, string $new, string $by, string $note, bool $dry = false): array {
    $W = oaWs($ws); if (!$W) return ['error' => 'no such workspace'];
    $P = preg_split('/\s+/', trim($new)); if (count($P) !== 4) return ['error' => 'the tagline needs its four words'];
    $re = '/learn\.?\s+play\.?\s+connect\.?\s+(<span\b[^>]*>\s*)?belong\.?(\s*<\/span>)?/i';
    $esc = fn(string $x) => htmlspecialchars($x, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $swap = function (string $s, bool $html) use ($re, $P, $esc, &$hits): string {
        return (string) preg_replace_callback($re, function ($m) use ($P, $html, $esc, &$hits) {
            $e = $html ? $esc : fn($x) => $x;
            $r = $e($P[0]) . ' ' . $e($P[1]) . ' ' . $e($P[2]) . ' ' . ($m[1] ?? '') . $e($P[3]) . ($m[2] ?? '');
            if ($r !== $m[0]) $hits++; return $r;
        }, $s);
    };
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $now = obNow(); $emails = []; $hits = 0;
    foreach ($A as &$a) {
        $changed = [];
        foreach ($a['steps'] as $k => &$st) {
            if (($st['ch'] ?? 'email') === 'sms' || empty($st['versions'])) continue;
            $cur = oaStepCur($st); $h0 = $hits; $n = $cur;
            $n['subject'] = $swap((string) $cur['subject'], false); $n['pre'] = $swap((string) $cur['pre'], false);
            if (isset($cur['text'])) $n['text'] = $swap((string) $cur['text'], false);
            foreach ($n['blocks'] as &$b) { if (($b['t'] ?? '') === 'html') $b['html'] = $swap((string) $b['html'], true); elseif (($b['t'] ?? '') === 'text') $b['v'] = $swap((string) ($b['v'] ?? ''), false); } unset($b);
            if ($hits === $h0) continue;
            $n['v'] = (int) $cur['v'] + 1; $n['at'] = $now; $n['by'] = $by; $n['note'] = 'the new tagline: ' . $new; unset($n['from'], $n['fill']);
            $st['versions'][] = $n; $changed[] = (string) $st['label']; $emails[] = $a['id'] . ':' . ($k + 1);
        } unset($st);
        if (!$changed) continue;
        $what = 'the new tagline "' . $new . '" in ' . implode(', ', $changed) . ($note !== '' ? ' (' . $note . ')' : '');
        if ($a['state'] === 'Approved') { $a['state'] = 'Awaiting approval'; $a['sentForApproval'] = ['at' => $now, 'by' => $by]; $what .= ': back to waiting for approval'; }
        elseif ($a['state'] === 'Awaiting approval') $what .= ': still waiting for approval';
        $a['hist'][] = ['at' => $now, 'by' => $by, 'what' => $what, 'ap' => false]; $a['updated'] = $now;
    } unset($a);
    $tagWas = (string) ($W['brand']['tagline'] ?? '');
    if (!$dry) {
        if ($emails && !oaAutosSave($ws, $A)) return ['error' => 'could not save the emails'];
        if ($tagWas !== $new) { $W['brand']['tagline'] = $new; if (!oaWsSave($W)) return ['error' => 'could not save the workspace'] ; }
        oaLog($ws, ['by' => $by, 'what' => 'tagline "' . $new . '": workspace ' . ($tagWas !== $new ? 'changed' : 'already had it') . ', ' . count($emails) . ' emails got a new version']);
    }
    return ['tagline' => $tagWas !== $new ? 'changed' : 'already', 'emails' => $emails];
}

/* ================================================================ newsletters and one-off emails (blasts), 1 Dec 2026
 * Peak's only regular send in Patch was the bi-weekly newsletter, so the composer comes before the plan's phase 3. A blast is one email in the
 * workspace's brand layout to an audience picked from the connector's facts. Draft -> Awaiting approval -> Approved. It CANNOT SEND in this
 * build: Approved stays Approved, and the page says so. Any change to the words or the audience goes back to Draft. Every version is kept.
 * ws/<id>/blasts.json */
const OA_BLAST_STATES = ['Draft', 'Awaiting approval', 'Approved'];
const OA_AUD_WHO = ['consent' => 'Everyone opted in to marketing email', 'paid' => 'Active paying members', 'free' => 'No paid plan', 'plan' => 'A plan whose name has…'];
const OA_AUD_VISIT = ['any' => 'Any time (or never)', 'within' => 'Came in within the last N days', 'notsince' => 'Has not come in for N days (but has before)', 'never' => 'Never checked in (that we know of)'];
function oaBlasts(string $ws): array { return (array) oaJ('ws/' . $ws . '/blasts.json', ['blasts' => []])['blasts']; }
function oaBlastsSave(string $ws, array $B): bool { return oaW('ws/' . $ws . '/blasts.json', ['blasts' => array_values($B)]); }
function oaBlastFind(array $B, string $id): ?int { foreach ($B as $i => $b) if (($b['id'] ?? '') === $id) return $i; return null; }
function oaAudClean(array $x): array {
    $who = isset(OA_AUD_WHO[$x['who'] ?? '']) ? (string) $x['who'] : 'consent'; $vis = isset(OA_AUD_VISIT[$x['visit'] ?? '']) ? (string) $x['visit'] : 'any';
    return ['who' => $who, 'plan' => mb_substr(trim((string) ($x['plan'] ?? '')), 0, 60), 'visit' => $vis, 'days' => max(1, min(3650, (int) ($x['days'] ?? 30))),
        'excludeTags' => array_values(array_filter(array_map(fn($t) => strtolower(trim((string) $t)), array_slice((array) ($x['excludeTags'] ?? ['staff', 'test']), 0, 10))))];
}
function oaAudText(array $a): string {
    $w = $a['who'] === 'plan' ? 'People on a plan whose name has "' . $a['plan'] . '"' : OA_AUD_WHO[$a['who']];
    $v = match ($a['visit']) { 'within' => ', who came in within the last ' . $a['days'] . ' days', 'notsince' => ', who have not come in for ' . $a['days'] . ' days', 'never' => ', who never checked in', default => '' };
    return $w . $v . '. Only people opted in to marketing email; never anyone unsubscribed or on the do-not-contact list' . ($a['excludeTags'] ? '; not ' . implode(', ', $a['excludeTags']) : '') . '.';
}
/** a person's last visit: the roster's last check-in or a newer one the poll has seen */
function oaLastVisit(array $W, array $p): ?int { $t = oaTs($W, $p['last_visit'] ?? null); foreach ((array) ($p['checkins'] ?? []) as $c) { $x = oaTs($W, $c); if ($x && (!$t || $x > $t)) $t = $x; } return $t ?: null; }
/**
 * Who a blast would reach: the segment, then everyone it must leave out, each with the reason. One email per address (family accounts
 * share one). Returns count (would get it), matched (in the segment), out (reason => n) and ids (only when $ids is true; never sent to the page).
 */
function oaBlastAudience(array $W, array $aud, ?array $F = null, bool $ids = false): array {
    $a = oaAudClean($aud); $F ??= oaFacts((string) $W['id']); $S = oaSup((string) $W['id']); $now = obNow(); $cut = $now - $a['days'] * OB_DAY;
    $m = 0; $out = []; $seen = []; $list = [];
    $no = function (string $w) use (&$out) { $out[$w] = ($out[$w] ?? 0) + 1; };
    foreach ((array) ($F['people'] ?? []) as $p) {
        $pl = (array) ($p['plan'] ?? []); $paid = !empty($pl['paid']);
        $in = match ($a['who']) { 'paid' => $paid, 'free' => !$paid, 'plan' => $a['plan'] !== '' && stripos((string) ($pl['name'] ?? ''), $a['plan']) !== false, default => true };
        if ($in && $a['visit'] !== 'any') { $lv = oaLastVisit($W, $p); $in = match ($a['visit']) { 'within' => $lv !== null && $lv >= $cut, 'notsince' => $lv !== null && $lv < $cut, 'never' => $lv === null, default => true }; }
        if (!$in) continue; $m++;
        $e = strtolower(trim((string) ($p['email'] ?? '')));
        if ($e === '' || !filter_var($e, FILTER_VALIDATE_EMAIL)) { $no('no email address'); continue; }
        if (!empty($p['unsubscribed'])) { $no('unsubscribed (' . ($W['connector']['type'] ?? 'source') . ')'); continue; }
        if (($sw = oaSupWhy($S, $p)) !== null) { $no('on the do-not-contact list'); continue; }
        if (empty($p['email_ok'])) { $no('not opted in to marketing email'); continue; }
        if (array_intersect($a['excludeTags'], array_map('strtolower', (array) ($p['tags'] ?? [])))) { $no('staff, test or other left-out account'); continue; }
        $h = oaEmailHash($e); if (isset($seen[$h])) { $no('same address as another account (one email each)'); continue; } $seen[$h] = 1;
        if ($ids) $list[] = (string) $p['id'];
    }
    arsort($out); $r = ['count' => count($seen), 'matched' => $m, 'out' => $out, 'text' => oaAudText($a), 'at' => $now, 'factsAt' => (int) ($F['at'] ?? 0)];
    if ($ids) $r['ids'] = $list; return $r;
}
/** what still blocks a blast's approval (the same checks as an automation's email) */
function oaBlastBlockers(array $W, array $b): array {
    $v = oaStepCur($b); $fake = ['trigger' => [], 'steps' => [['label' => 'The email', 'versions' => [$v]]]]; $o = oaBlockers($W, $fake);
    if (trim((string) ($b['name'] ?? '')) === '') $o[] = 'The newsletter has no name.';
    return $o;
}

/* ================================================================ templates and seeds */
/** a new automation from a library template (or a seed's own definition), every step at version 1 */
function oaFromTemplate(array $t, string $by, array $over = []): array {
    $now = obNow(); $a = array_replace(['id' => '', 'name' => $t['name'], 'desc' => $t['desc'] ?? '', 'template' => $t['key'] ?? '', 'kind' => $t['kind'] ?? 'opted-in', 'purpose' => $t['purpose'] ?? 'promotional', 'state' => 'Draft', 'paused' => false,
        'trigger' => $t['trigger'], 'audience' => $t['audience'] ?? [], 'exit' => $t['exit'] ?? [], 'once' => $t['once'] ?? 'anchor', 'dailyMax' => (int) ($t['dailyMax'] ?? 0), 'compareKey' => $t['compareKey'] ?? '', 'priority' => (int) ($t['priority'] ?? 90), 'waitDays' => (int) ($t['waitDays'] ?? 0), 'apart' => (array) ($t['apart'] ?? []), 'apartDays' => (int) ($t['apartDays'] ?? 7),
        'notes' => (string) ($t['notes'] ?? ''), 'origin' => is_array($t['origin'] ?? null) ? $t['origin'] : null, 'created' => $now, 'updated' => $now], array_diff_key($over, ['steps' => 1, 'stepWords' => 1]));
    $steps = [];
    foreach ((array) ($over['steps'] ?? $t['steps']) as $i => $s) {
        $w = (array) (($over['stepWords'] ?? [])[$i] ?? []); $s = array_replace($s, array_intersect_key($w, array_flip(['label', 'when', 'service'])));
        $steps[] = ['id' => (string) $s['id'], 'label' => (string) $s['label'], 'when' => (array) $s['when'], 'service' => !empty($s['service']), 'design' => 'light',
            'ch' => ($s['ch'] ?? 'email') === 'sms' ? 'sms' : 'email', 'unwired' => !empty($s['unwired'])] + (isset($s['k']) ? ['k' => (int) $s['k']] : []) + (isset($s['needs']) ? ['needs' => (int) $s['needs']] : []) + [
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
    if (!oaWsAllowed($id)) return 'workspace ' . $id . ' belongs to another company\'s Emails app (left out)';
    if (oaWs($id) && !$force) return 'workspace ' . $id . ' exists already (left as it is)';
    $w['secret'] = bin2hex(random_bytes(24)); $w['created'] = obNow(); oaWsSave(oaWsDefaults($w));
    @mkdir(oaData() . '/ws/' . $id . '/assets', 0700, true); @mkdir(oaData() . '/ws/' . $id . '/shadow', 0700, true);
    foreach ((array) ($seed['assets'] ?? []) as $f) { $src = __DIR__ . '/seed/assets/' . basename((string) $f); if (is_file($src)) { copy($src, oaData() . '/ws/' . $id . '/assets/' . basename((string) $f)); @chmod(oaData() . '/ws/' . $id . '/assets/' . basename((string) $f), 0600); } }
    $lib = []; foreach (oaLibrary() as $t) $lib[$t['key']] = $t; $A = [];
    foreach ((array) $seed['automations'] as $x) {
        $t = is_array($x['template'] ?? null) ? $x['template'] + ['key' => ''] : ($lib[$x['template'] ?? ''] ?? null); if (!$t) continue;   /* a library key, or the whole definition inline */
        $a = oaFromTemplate($t, 'Outbox (set-up)', (array) ($x['over'] ?? [])); $a['id'] = oaNewId($A, (string) ($x['id'] ?? $a['name']));
        if (!empty($x['state']) && in_array($x['state'], OA_STATES, true) && $x['state'] !== 'Draft') { $a['state'] = $x['state']; $a['hist'][] = ['at' => obNow(), 'by' => 'Outbox (set-up)', 'what' => 'set to ' . $x['state'] . ' for the demo']; }
        if ($a['state'] === 'Approved') $a['approved'] = ['at' => obNow(), 'by' => 'Demo Approver', 'versions' => array_map(fn($s) => oaStepCur($s), $a['steps'])];
        if ($a['state'] === 'Awaiting approval') $a['sentForApproval'] = ['at' => obNow(), 'by' => 'Outbox (set-up)'];
        $A[] = $a;
    }
    oaAutosSave($id, $A); oaLog($id, ['by' => 'Outbox (set-up)', 'what' => 'workspace set up from seed ' . $name . ' (' . count($A) . ' automations)']);
    return 'workspace ' . $id . ' set up: ' . count($A) . ' automations';
}
/**
 * Bring a workspace that is already set up in line with its seed's automations (1 Dec 2026: Peak's Patch rebuild). Each automation in the seed
 * is added, or replaces the one with the same id if that is still Draft or Shadow (its old copy is kept in removed/); anything Awaiting
 * approval or Approved is left alone. Automations in the workspace that the seed no longer has are taken out the same way (a copy kept).
 * New and rebuilt automations start in Shadow when the workspace is on. The workspace's checklist and note come from the seed too.
 * Never touches the brand kit, the address, the sending settings, people, suppression or users. Nothing sends.
 */
function oaRebuild(string $ws, string $name, string $by = 'Outbox (rebuild)'): array {
    $seed = oaJsonFile(__DIR__ . '/seed/' . basename($name) . '.json'); $W = oaWs($ws); if (!is_array($seed) || !$W) return ['error' => 'no such seed or workspace'];
    $lib = []; foreach (oaLibrary() as $t) $lib[$t['key']] = $t;
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $now = obNow(); $res = ['added' => [], 'rebuilt' => [], 'kept' => [], 'removed' => []]; $want = [];
    $keep = function (array $a, string $why) use ($ws, $now) { oaW('ws/' . $ws . '/removed/' . $a['id'] . '-' . $now . '.json', $a + ['removedWhy' => $why]); };
    foreach ((array) $seed['automations'] as $x) {
        $t = is_array($x['template'] ?? null) ? $x['template'] + ['key' => ''] : ($lib[$x['template'] ?? ''] ?? null); if (!$t) continue;
        $a = oaFromTemplate($t, $by, (array) ($x['over'] ?? [])); $a['id'] = (string) ($x['id'] ?? oaNewId($A, $a['name'])); $want[$a['id']] = 1;
        /* a seed can keep one Off (Draft) even in a workspace that is on (2 Dec 2026: Patch's own Off automations stay Off in the replica) */
        $a['state'] = !empty($W['on']) && ($x['state'] ?? '') !== 'Draft' ? 'Shadow' : 'Draft';
        $i = oaAutoFind($A, $a['id']);
        if ($i === null) { $a['hist'][] = ['at' => $now, 'by' => $by, 'what' => 'added (' . $name . ')' . ($a['state'] === 'Shadow' ? '; the shadow run is on (sends nothing)' : '')]; $A[] = $a; $res['added'][] = $a['id']; continue; }
        if (!in_array($A[$i]['state'], ['Draft', 'Shadow'], true)) { $res['kept'][] = $a['id'] . ' (' . $A[$i]['state'] . ')'; continue; }
        $keep($A[$i], 'replaced by ' . $name); $a['created'] = $A[$i]['created']; $a['thread'] = $A[$i]['thread'];
        $a['hist'] = array_merge($A[$i]['hist'], [['at' => $now, 'by' => $by, 'what' => 'rebuilt from ' . $name . ' (the old copy is kept)']]); $A[$i] = $a; $res['rebuilt'][] = $a['id'];
    }
    foreach ($A as $i => $a) if (!isset($want[$a['id']]) && in_array($a['state'], ['Draft', 'Shadow'], true)) { $keep($a, 'not in ' . $name); unset($A[$i]); $res['removed'][] = $a['id']; }
    oaAutosSave($ws, array_values($A));
    foreach (['checklist', 'note', 'patchList', 'senderNotes'] as $k) if (isset($seed['workspace'][$k])) $W[$k] = $seed['workspace'][$k];
    oaWsSave($W);
    oaLog($ws, ['by' => $by, 'what' => 'automations brought in line with ' . $name . ': ' . count($res['added']) . ' added, ' . count($res['rebuilt']) . ' rebuilt, ' . count($res['removed']) . ' taken out (copies kept), ' . count($res['kept']) . ' left alone']);
    return $res;
}
