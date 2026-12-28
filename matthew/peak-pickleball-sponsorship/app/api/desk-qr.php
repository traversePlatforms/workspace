<?php
/* The Peak app's home screen and QR maker, the desk side (5 Dec 2026, Matthew: "Make a Complete Peak App ... have it launch to a homescreen
 * that will have those options as selectors" and "build out a replica of this QR code generator so they can just keep that in house").
 *
 * Who sees what (homeTiles): every desk account gets the desk's tile (an expo account's reads Expo leads), except the Peak apps account (role
 * "apps", 5 Dec evening: Tyler and Cammie, Matthew: "go with B and create their accounts but use cammies and tylers design for everyone"):
 * the home screen and the apps it is given, no sponsor desk (desk.php handleIn refuses it every desk action, 403). QR codes: admins, plus anyone
 * given the app (the per-person 'apps' list in accounts.json: php desk.php setapps "Name" qr,...); everyone else gets 403 from every qr*
 * action and no tile. Member emails & texts (the automations app) and Posts (the post calendar) are tiles to those apps' own sign-ins,
 * OFF for now (Matthew 5 Dec: "We will just leave them off for now"): while off, admins and the people with it in their apps list see it as
 * a Coming soon tile (only an admin's opens anything); once an admin turns one on (php desk.php homeapp emails|posts on|off, home-apps.json
 * in the desk's data) it opens for the people with it in their apps list: VIEW ONLY since 5 Dec night (Matthew: "remove the coming soon, let
 * them have view and read only access to the post and emails"), through a one-use handoff (homeGo, below); an admin's tile opens the app at
 * its own sign-in as before.
 * The summary card on top (homeSummary): a short to-do list (Google reviews waiting for a reply and sessions cancelled on players this week,
 * for everyone; sponsor contracts waiting to be signed, only for HOME_CONTRACTS_FOR) and paying members and dues smaller under it, from Peak
 * numbers (numbers.json) and the desk; a figure it can't have is left out, never 0.
 *
 * The QR maker's actions (qr-lib.php holds the data): qrlist, qrone (GET); qrnew, qredit, qrpause, qrresume, qrremove, qrback, qrfrom
 * (POST). Every change is a line in qr-events.log with who and when; nothing is deleted (Remove hides, and a hidden code stops working).
 * The QRCG import (php desk.php qrimport < payload.json, sent by matthew/clients/peak-pickleball/tools/qr-import.mjs from the cloud
 * machine): QRCG's codes as "Printed with QRCG" records (id qrcg-<their id>) with their qrco.de link and QRCG's own daily counts. Re-running
 * updates those records and their history, never duplicates them, never touches our own codes, Remove or the "Make our version" link. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once __DIR__ . '/qr-lib.php';
require_once __DIR__ . '/card-lib.php';   /* 16 Dec 2026: digital business cards */

const APPS_ROLE = 'apps';   /* the Peak apps account: home screen and apps, no sponsor desk (5 Dec evening) */
const APPS_KNOWN = ['qr', 'numbers', 'emails', 'posts'];   /* numbers: Peak numbers (5 Dec, desk-numbers.php) */
const HOME_LINKS = ['emails' => 'https://traverseplatforms.com/outbox-092b0f/auto/?w=peak', 'posts' => 'https://traverseplatforms.com/posts-9f88b1/?from=peak'];
const QR_ACTIONS = ['qrlist', 'qrone', 'qrimg', 'qrnew', 'qredit', 'qrpause', 'qrresume', 'qrremove', 'qrback', 'qrfrom', 'qrstyle', 'qrcard', 'qrcardimg', 'qrcardprev', 'qrcardnew', 'qrcardedit'];   /* qrcard*: 16 Dec, digital business cards */
/* a code's look (5 Dec later, Matthew: "Are we able to get the QR images like it has on QRCG"): the dots, the corner markers, their colours,
   the Peak mountain and the words under it. Peak style (round dots, square corners, the mountain) is what Make our version falls back on. */
const QR_PEAK_STYLE = ['dot' => 'dots', 'corner' => 'square', 'fg' => '#000000', 'bg' => '#ffffff', 'outer' => '#000000', 'inner' => '#000000', 'logo' => true, 'frame' => '', 'frameColor' => ''];
function qrStyleClean($s): array {
    if (!is_array($s)) return [];
    $c = fn($v) => preg_match('/^#[0-9a-f]{6}$/i', (string) $v) ? strtolower((string) $v) : '';
    $o = ['dot' => in_array($s['dot'] ?? '', ['squares', 'dots', 'rounded'], true) ? $s['dot'] : 'dots', 'corner' => in_array($s['corner'] ?? '', ['square', 'rounded', 'circle'], true) ? $s['corner'] : 'square',
        'fg' => $c($s['fg'] ?? '') ?: '#000000', 'bg' => $c($s['bg'] ?? '') ?: '#ffffff', 'logo' => !empty($s['logo']), 'frame' => clean($s['frame'] ?? '', 24), 'frameColor' => $c($s['frameColor'] ?? '')];
    $o['outer'] = $c($s['outer'] ?? '') ?: $o['fg']; $o['inner'] = $c($s['inner'] ?? '') ?: $o['fg'];
    /* 7 Dec (Matthew: "build it out so they can change colors add images etc"): the middle (nothing, the mountain, a pickleball or their own
       image, a PNG of at most 640 px and 200 KB kept here), the picture in the dots colour or its own, and the dots fading into a second colour.
       An old look with only logo means the mountain or nothing. */
    $mid = array_key_exists('mid', $s) ? (string) $s['mid'] : ($o['logo'] ? 'peak' : '');
    $o['mid'] = in_array($mid, ['', 'peak', 'ball', 'own'], true) ? $mid : 'peak';
    $o['img'] = '';
    if ($o['mid'] === 'own') {
        $u = (string) ($s['img'] ?? '');
        if (strlen($u) <= 200000 && preg_match('#^data:image/png;base64,([A-Za-z0-9+/]+={0,2})$#', $u, $m)) { $b = base64_decode($m[1], true);
            $z = $b !== false && substr($b, 0, 8) === "\x89PNG\r\n\x1a\n" ? @getimagesizefromstring($b) : false;
            if ($z && $z[0] >= 1 && $z[1] >= 1 && $z[0] <= 640 && $z[1] <= 640) $o['img'] = $u; }
        if ($o['img'] === '') $o['mid'] = '';
    }
    $o['logo'] = $o['mid'] !== '';
    $o['tint'] = array_key_exists('tint', $s) ? !empty($s['tint']) : $o['mid'] !== 'own';
    $o['grad'] = in_array($s['grad'] ?? '', ['diag', 'down', 'radial'], true) ? $s['grad'] : '';
    $o['fg2'] = $o['grad'] ? ($c($s['fg2'] ?? '') ?: $o['fg']) : '';
    return $o;
}
function qrLum(string $h): float { $v = array_map(function ($x) { $x = hexdec($x) / 255; return $x <= 0.03928 ? $x / 12.92 : (($x + 0.055) / 1.055) ** 2.4; }, str_split(substr($h, 1), 2)); return 0.2126 * $v[0] + 0.7152 * $v[1] + 0.0722 * $v[2]; }
function qrContrast(string $a, string $b): float { $x = qrLum($a); $y = qrLum($b); return (max($x, $y) + 0.05) / (min($x, $y) + 0.05); }
function qrImgFile(string $id): string { $d = qrDir() . '/img'; if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); } return $d . '/' . preg_replace('/[^a-z0-9-]/', '', $id) . '.png'; }

/* a person's apps list (accounts.json, beside their code). 9 Dec 2026 (Matthew: each person's access to the apps, "view" or "full"): Member
   emails & texts and Posts carry a level, "emails:view", "emails:full", "posts:view", "posts:full", "posts:draft" (drafts that wait for an
   approver); a plain "emails" or "posts" (5 Dec) is view. QR codes and Peak numbers have no level: on the list = full. */
const APP_LEVELS = ['emails' => ['view', 'full'], 'posts' => ['view', 'full', 'draft']];
/** a setapps list checked: [clean list, wrong entries] */
function appsParse(array $list): array {
    $ok = []; $bad = [];
    foreach ($list as $x) { $x = strtolower(trim((string) $x)); if ($x === '') continue; [$k, $lv] = array_pad(explode(':', $x, 2), 2, '');
        if (!in_array($k, APPS_KNOWN, true) || ($lv !== '' && !in_array($lv, APP_LEVELS[$k] ?? [], true))) { $bad[] = $x; continue; }
        foreach ($ok as $i => $y) if (explode(':', $y)[0] === $k) unset($ok[$i]);   /* one level per app: the last one wins */
        $ok[] = isset(APP_LEVELS[$k]) ? $k . ':' . ($lv === '' ? 'view' : $lv) : $k; }
    return [array_values($ok), $bad];
}
/** the account's raw list (each entry as kept) */
function appsRaw(string $name): array {
    foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0 && is_array($a['apps'] ?? null)) return array_values(array_map('strval', $a['apps']));
    return [];
}
/** the apps on the person's list, by name (no levels) */
function appsOf(string $name): array {
    $n = []; foreach (appsRaw($name) as $x) $n[strtolower(explode(':', $x, 2)[0])] = 1;
    return array_values(array_filter(APPS_KNOWN, fn($k) => isset($n[$k])));
}
/** the level of Member emails & texts or Posts on the person's list: view, full, draft; null = not theirs. Anything not known is view. */
function appLevel(string $name, string $app): ?string {
    $lv = null; foreach (appsRaw($name) as $x) { [$k, $l] = array_pad(explode(':', strtolower(trim($x)), 2), 2, ''); if ($k === $app) $lv = in_array($l, APP_LEVELS[$app] ?? [], true) ? $l : 'view'; }
    return $lv;
}
/* who sees what on the desk itself, per person (9 Dec 2026, Matthew): the 'desk' entry beside the code in accounts.json, set with
   php desk.php setdesk "Name" leads=all|mine props=all|credited|own.
     leads=all       Leads' Mine / Everyone switch (every card, who reached whom and how many), as Matthew has it (Scott, Brandon)
     props=all       every proposal, deal, contract and expo quote, read only unless the proposal rights say more (Bria, Lance)
     props=credited  besides their own, the proposals credited to them (desk-deals.php dlCredit: who booked the latest tour; Cai)
   Nothing set = mine / own: the companies they have a hand in, as before. Who changes a proposal stays prAll / prMakes. */
const DESK_SEE = ['leads' => ['all', 'mine'], 'props' => ['all', 'credited', 'own'], 'matt' => ['hide', 'show']];   /* matt (28 Dec 2026, Matthew on Valeria: "Make sure she cant see my leads"): hide = his cards are left out on the server */
/** 28 Dec 2026: the cards that are Matthew's: the ones he owns and the ones in his My-leads lane (a touch is one of his My-leads emails) */
function mattIds(): array {
    $P = function_exists('inPrivate') ? inPrivate() : ['m' => [], 'i' => [], 'r' => []]; $o = [];
    foreach (recsAll('sponsor') as $id => $R) {
        if (strcasecmp(trim((string) ($R['owner'] ?? '')), 'Matthew Sharpe') === 0) { $o[(string) $id] = 1; continue; }
        foreach (($R['touches'] ?? []) as $t) if ((function_exists('inPrivHit') && inPrivHit($t['mail'] ?? null, $P)) || isset($P['r'][(string) ($t['ref'] ?? '')])) { $o[(string) $id] = 1; break; }
    }
    return $o;
}
function deskSee(string $name): array {
    $o = ['leads' => 'mine', 'props' => 'own', 'matt' => 'show'];
    foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0 && is_array($a['desk'] ?? null))
        foreach (DESK_SEE as $k => $vals) if (in_array((string) ($a['desk'][$k] ?? ''), $vals, true)) $o[$k] = (string) $a['desk'][$k];
    return $o;
}
/** Matthew's own login: his Emails and Posts tiles open the apps at their own sign-ins (his sessions there span his other companies) */
function homeOwner(string $name): bool {
    if (strcasecmp(trim($name), 'Matthew Sharpe') === 0) return true;
    $t = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_MORE_OWNERS') : '';   /* the test server's stand-in for Matthew, as moreOk */
    return $t !== '' && in_array(strtolower(trim($name)), array_map(fn($x) => strtolower(trim($x)), explode(',', $t)), true);
}
/** the level a person's handoff carries for an app, or null for none: the read-only check account looks only; any other admin but Matthew
    gets the level on their list, else view; everyone else the level on their list */
function homeLevel(string $me, string $role, string $app): ?string {
    if (homeOwner($me)) return null;
    $lv = appLevel($me, $app);
    /* 9 Dec 2026 (Matthew: "raise Claude Check to admin"): Claude Check gets the level on its list like any other admin (it was view only) */
    if ($role === 'admin') return $lv ?? 'view';
    return $lv;
}
function homeConf(): array {
    $c = jread('home-apps.json', []); $o = [];
    foreach (['emails', 'posts'] as $k) $o[$k] = ['on' => !empty($c['apps'][$k]['on'])];
    return $o;
}
function qrOk(string $me, string $role): bool { return $role === 'admin' || in_array('qr', appsOf($me), true); }

/* ---- View only in Member emails & texts and Posts (5 Dec 2026 night, Matthew: "remove the coming soon, let them have view and read only
   access to the post and emails", and "I just wanna keep it simple": no extra codes). A person with the app on their apps list (never an
   admin: Matthew keeps his own sign-ins) taps the tile; the page asks for a handoff (homego, POST) and posts it straight to the app, which
   turns it into its own view-only session. The handoff is signed with a key only this server holds (peak-handoff/handoff.key beside
   public_html, 0600; made here on first use), names the person and the app, says viewer on Peak and nothing else, lasts 60 seconds and is
   used once (the app keeps the used ones). The apps refuse anything else, so a handoff can never give more than view only on Peak. ---- */
/* 9 Dec 2026: Posts is Peak's own post calendar now (one per company: traverse/post-calendar/server/instances.php); Emails stays Peak's own Outbox */
const HANDOFF_TO = ['emails' => 'https://traverseplatforms.com/outbox-092b0f/auto/api.php?action=handoff', 'posts' => 'https://traverseplatforms.com/posts-9f88b1/api/cal.php?action=handoff'];
const HANDOFF_TTL = 60;
function handoffKeyFile(): string { $e = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('PEAK_HANDOFF_KEY') : ''; return $e !== '' ? $e : dirname(__DIR__, 3) . '/peak-handoff/handoff.key'; }
function handoffKey(): ?string {
    $f = handoffKeyFile();
    for ($i = 0; $i < 20; $i++) {
        $k = @file_get_contents($f); if (is_string($k) && strlen(trim($k)) >= 64) return trim($k);
        if (!is_file($f)) {   /* first use: made once (x = only if it isn't there), 0600 before a byte is written, in a 0700 folder */
            $d = dirname($f); if (!is_dir($d)) @mkdir($d, 0700, true); @chmod($d, 0700);
            $h = @fopen($f, 'x'); if ($h) { @chmod($f, 0600); fwrite($h, bin2hex(random_bytes(32))); fclose($h); continue; }
        }
        usleep(50000);   /* another request is writing it */
    }
    return null;
}
function handoffB64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
/* 9 Dec 2026 (Matthew: each person's level in Member emails & texts and Posts): the handoff names the level, view, full or draft (Posts
   only); role stays 'viewer' on a view handoff, as before. The apps map it to their own Peak-only roles (Emails: view = viewer, full =
   editor on the Peak workspace; Posts: view = viewer, full = the Peak client's approver, draft = drafts on Peak, never approves) and refuse
   anything else. Still v 1, signed, 60 seconds, used once, scope peak. */
function handoffMake(string $app, string $name, string $key, string $level = 'view'): string {
    if (!in_array($level, APP_LEVELS[$app] ?? [], true)) throw new RuntimeException('no such level');
    $now = time(); $p = handoffB64((string) json_encode(['v' => 1, 'app' => $app, 'name' => $name, 'level' => $level] + ($level === 'view' ? ['role' => 'viewer'] : []) + ['scope' => 'peak', 'iat' => $now, 'exp' => $now + HANDOFF_TTL, 'n' => bin2hex(random_bytes(16))], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    return $p . '.' . handoffB64(hash_hmac('sha256', 'peak-handoff|' . $p, $key, true));
}
function homeGo(bool $isPost, array $body, string $me, string $role): array {
    if (!$isPost) fail('POST required', 405);
    if (defined('DESK_VIA')) fail('Only the person, from their own home screen.', 403);
    $app = (string) ($body['app'] ?? ''); if (!isset(HANDOFF_TO[$app])) fail('No such app.', 404);
    if (homeOwner($me)) fail('Matthew opens this app with its own sign-in.', 403);   /* 9 Dec: other admins (Claude Check) use the handoff */
    if (defined('DESK_VIEWER')) fail('Seeing someone else’s home screen: their apps open only from their own.', 403);
    $lv = homeLevel($me, $role, $app); if ($lv === null) fail('This app isn’t part of this account.', 403);
    if (empty(homeConf()[$app]['on'])) fail('This app isn’t open yet.', 403);
    $key = handoffKey(); if ($key === null) fail('The app can’t be opened right now. Try again.', 500);
    @file_put_contents(DATA_DIR . '/home-go.log', json_encode(['at' => time(), 'by' => $me, 'role' => $role, 'app' => $app, 'level' => $lv]) . "\n", FILE_APPEND | LOCK_EX);   /* who opened what, at which level; never the handoff */
    if (function_exists('actNote')) actNote($me, $app, true);   /* 9 Dec: last active, the app they opened (Member emails or Posts), at the handoff */
    return ['ok' => true, 'url' => HANDOFF_TO[$app], 'h' => handoffMake($app, $me, $key, $lv), 'ttl' => HANDOFF_TTL, 'level' => $lv];
}
/* ---- Documents (9 Dec 2026, Matthew only): his Peak home's Documents tile asks for a handoff (homedocs, POST) and the page posts it to
   Documents (/docs-6c1f4e/, assistant/docs/gate/index.php), which opens its own session on Peak's documents. Signed with the same key as
   the Emails and Posts handoffs but under its own label (docs-handoff|), so neither kind can stand in for the other; names Matthew, app
   docs, 60 seconds, used once (Documents keeps the used ones). Nobody else gets the tile or a handoff: 403, whatever their role; never
   while seeing through someone else's eyes, never through J.A.R.V.I.S. (php desk.php as). ---- */
const DOCS_URL = 'https://traverseplatforms.com/docs-6c1f4e/';
function docsOwner(string $me): bool {
    if (strcasecmp(trim($me), 'Matthew Sharpe') === 0) return true;
    $t = PHP_SAPI === 'cli-server' ? (string) getenv('DESK_DOCS_OWNER') : '';   /* the test server's stand-in for Matthew (its own name, so the other tests' tiles stay as they are) */
    return $t !== '' && strcasecmp(trim($me), trim($t)) === 0;
}
function homeDocs(bool $isPost, string $me): array {
    if (!$isPost) fail('POST required', 405);
    if (defined('DESK_VIA')) fail('Only Matthew, from his own home screen.', 403);
    if (defined('DESK_VIEWER')) fail('Seeing someone else’s home screen: Documents opens only from your own.', 403);
    if (!docsOwner($me)) fail('Documents is Matthew’s only.', 403);
    $key = handoffKey(); if ($key === null) fail('Documents can’t be opened right now. Try again.', 500);
    $now = time(); $p = handoffB64((string) json_encode(['v' => 1, 'app' => 'docs', 'name' => 'Matthew Sharpe', 'iat' => $now, 'exp' => $now + HANDOFF_TTL, 'n' => bin2hex(random_bytes(16))], JSON_UNESCAPED_SLASHES));
    @file_put_contents(DATA_DIR . '/home-go.log', json_encode(['at' => $now, 'by' => $me, 'app' => 'docs']) . "\n", FILE_APPEND | LOCK_EX);   /* never the handoff itself */
    return ['ok' => true, 'url' => DOCS_URL, 'h' => $p . '.' . handoffB64(hash_hmac('sha256', 'docs-handoff|' . $p, $key, true)), 'ttl' => HANDOFF_TTL];
}
/* ---- Website review (16 Dec 2026, Matthew: "make the website builder an app on my peak homepage so that I can view it and see how it
   functions. Add it to cammies homepage as well but keep it hidden"). The review mode on the private Peak website mock (/peak-site-mock-3384b5/,
   matthew/clients/peak-pickleball/website-mock/server/gate.php, built 15 Dec) as a home tile:
   - Matthew's own sign-in: always; a plain link that turns review mode on (?review=1). The mock lets him in by his own sign-in (ownAnchor).
   - Cammie (SR_TEAM, exact account name): only while Matthew's switch is on (sitereview-team.json in the desk's data; missing = Off, so
     she gets nothing until he flips it: More, Settings, his own login only, or php desk.php sitereviewteam on|off|status on the server).
     Her tile asks for a handoff (homesitereview, POST, the page only) and the page posts it to the mock's gate, which makes her a Cammie
     review session there (the same person as her review code). The handoff: the Emails / Posts format and key (peak-handoff|, v 1), app
     sitereview, name Cammie, level review, scope peak, 60 seconds, used once (the gate keeps the used ones). The gate refuses anything else.
   - Nobody else gets the tile or a handoff; never Matthew through the handoff, never through J.A.R.V.I.S. (php desk.php as), never while
     seeing someone's home (X-View-As: her tile shows, it doesn't open). ---- */
const SR_TEAM = ['Cammie'];
const SR_TEAM_FILE = 'sitereview-team.json';
const SR_MOCK = '/peak-site-mock-3384b5/';
const SR_HANDOFF_URL = 'https://traverseplatforms.com/peak-site-mock-3384b5/?review-handoff=1';
function srOwner(string $me): bool { return strcasecmp(trim($me), 'Matthew Sharpe') === 0; }
function srTeamMember(string $me): bool { return in_array(trim($me), SR_TEAM, true); }
function srTeamConf(): array { $j = jread(SR_TEAM_FILE, null); return is_array($j) ? $j : []; }
function srTeamOn(): bool { return (srTeamConf()['on'] ?? false) === true; }
function srTeamSet(bool $on, string $by): bool {
    $js = (string) json_encode(['on' => $on, 'by' => $by, 'at' => time()]); $f = DATA_DIR . '/' . SR_TEAM_FILE; $t = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (file_put_contents($t, $js) !== strlen($js) || !@chmod($t, 0600) || !rename($t, $f)) { @unlink($t); return false; }
    @file_put_contents(DATA_DIR . '/home-go.log', json_encode(['at' => time(), 'by' => $by, 'app' => 'sitereview', 'team' => $on]) . "\n", FILE_APPEND | LOCK_EX);
    return true;
}
function srTeamView(): array { $c = srTeamConf(); return ['ok' => true, 'on' => ($c['on'] ?? false) === true, 'by' => (string) ($c['by'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'who' => SR_TEAM]; }
/** Matthew's switch, his own login from the page only */
function srTeamAction(bool $isPost, array $body, string $me): array {
    if (!srOwner($me) || defined('DESK_VIA') || defined('DESK_VIEWER') || trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '')
        fail('Only Matthew opens Website review to Cammie, on his own login.', 403);
    if ($isPost) { if (!array_key_exists('on', $body) || !is_bool($body['on'])) fail('On or off?'); if (!srTeamSet($body['on'], $me)) fail('Not saved.', 500); }
    return srTeamView();
}
/** Cammie's tile: a one-use handoff into the mock as her, in review mode */
function homeSiteReview(bool $isPost, string $me): array {
    if (!$isPost) fail('POST required', 405);
    if (defined('DESK_VIA')) fail('Only the person, from their own home screen.', 403);
    if (defined('DESK_VIEWER')) fail('Seeing someone else’s home screen: Website review opens only from their own.', 403);
    if (srOwner($me)) fail('Matthew opens Website review with his own sign-in.', 403);
    if (!srTeamMember($me) || !srTeamOn()) fail('Website review isn’t part of this account.', 403);
    $key = handoffKey(); if ($key === null) fail('Website review can’t be opened right now. Try again.', 500);
    $now = time(); $p = handoffB64((string) json_encode(['v' => 1, 'app' => 'sitereview', 'name' => trim($me), 'level' => 'review', 'scope' => 'peak', 'iat' => $now, 'exp' => $now + HANDOFF_TTL, 'n' => bin2hex(random_bytes(16))], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    @file_put_contents(DATA_DIR . '/home-go.log', json_encode(['at' => $now, 'by' => $me, 'app' => 'sitereview']) . "\n", FILE_APPEND | LOCK_EX);   /* never the handoff itself */
    return ['ok' => true, 'url' => SR_HANDOFF_URL, 'h' => $p . '.' . handoffB64(hash_hmac('sha256', 'peak-handoff|' . $p, $key, true)), 'ttl' => HANDOFF_TTL];
}
/* the home screen's tiles for one person (the page draws them; the server decides) */
function homeTiles(string $me, string $role): array {
    $t = $role === APPS_ROLE ? [] : [['k' => 'desk', 'expo' => $role === 'expo']];
    /* 10 Dec 2026 (Matthew: "It show on the screen tell him x amount of contracts that he needs to sign"): Contracts (desk-cosign.php), for
       Tyler, Matthew, Brandon and Scott only; n = how many wait on this person's signature (mine) and, for Matthew, all of them and whose */
    /* 11 Dec 2026 (Matthew: "I think contract and contracts at a glance should be combined"): ONE Contracts tile for Matthew, Tyler, Brandon,
       Scott and Bria (desk-cosign.php CC_PAGE), opening the combined page (CC_PAGE_URL: every contract and where it stands, with To sign on
       top). The count still only for the people who sign in the app (ccMay: the team switch as before) */
    if (function_exists('ccPage') && ccPage($me) && ($role !== APPS_ROLE || $me === 'Tyler')) { $x = ['k' => 'contracts', 'href' => CC_PAGE_URL];
        if (ccMay($me)) try { $x['n'] = ccCount($me) + ['owner' => ccOwner($me)]; } catch (Throwable $e) { error_log('peak home contracts tile: ' . $e->getMessage()); } $t[] = $x; }
    /* 11 Dec 2026 (Matthew: "Maybe we should make a tour spots just like we have for every other bubble. Give that to scott me bria and
       brandon"): Tours, read only (desk-tours-home.php), for Matthew, Scott, Bria and Brandon; its count is today's and this week's tours */
    if (function_exists('thMay') && thMay($me, $role)) { $x = ['k' => 'tours', 'href' => '../tours/']; try { $h = homeTours(); if ($h) $x['n'] = ['today' => $h['today'], 'week' => $h['week']]; } catch (Throwable $e) { error_log('peak home tours tile: ' . $e->getMessage()); } $t[] = $x; }
    if (qrOk($me, $role)) $t[] = ['k' => 'qr'];
    if (function_exists('numbersOk') && numbersOk($me, $role)) $t[] = ['k' => 'numbers'];   /* Peak numbers: admins, plus anyone given the app */
    /* Member emails & texts and Posts: admins, and the people given the app. While Off it is a Coming soon tile with no link (an admin's still
       opens). On: an admin's opens the app at its own sign-in (href); everyone else's opens it view only through a handoff (go, view) */
    /* 9 Dec: each person's level (view, full, draft) rides on the tile; Matthew's own tiles keep their links; other admins (Claude Check) and
       everyone given the app get the handoff */
    foreach (homeConf() as $k => $c) { $lv = homeLevel($me, $role, $k); if (!homeOwner($me) && $lv === null) continue;
        $t[] = ['k' => $k, 'on' => $c['on']] + (homeOwner($me) ? ['href' => HOME_LINKS[$k]] : ($c['on'] ? ['go' => true, 'level' => $lv] + ($lv === 'view' ? ['view' => true] : []) : [])); }
    /* 8 Dec 2026 (Matthew: "add our peak mock website to my peak homepage"): the website mock, Matthew only (he reviews it before Tyler or
       Cammie see it). A plain link; the mock keeps its own sign-in code */
    /* 16 Dec: ?review=0, so the preview is the clean site even after Website review (below) turned review mode on in this browser */
    if (strcasecmp($me, 'Matthew Sharpe') === 0) $t[] = ['k' => 'site', 'href' => SR_MOCK . '?review=0'];
    /* 16 Dec 2026: Website review (above): Matthew always (a link, review on); Cammie only while his switch is on (a handoff) */
    if (srOwner($me)) $t[] = ['k' => 'sitereview', 'href' => SR_MOCK . '?review=1', 'teamOn' => srTeamOn()];
    elseif (srTeamMember($me) && srTeamOn()) $t[] = ['k' => 'sitereview', 'sr' => true, 'team' => true];
    /* 10 Dec 2026 (Matthew: "Id like to have everything I build out on the homepage"): the desk's own sections as tiles of their own, Matthew
       only (everyone else reaches them inside Sponsors & Expo as before): the Inbox, Proposals, Expo leads and Hiring, each a link into the desk */
    /* 11 Dec (Matthew: "I dont need the inbox tab on the peak homepage, same with expo leads i will just open the peak desk up"): Hiring only */
    if (strcasecmp($me, 'Matthew Sharpe') === 0 && $role !== APPS_ROLE) foreach ([['hiring', '../#sponsor/more/hiring']] as $x)   /* 11 Dec (Matthew: "Now that contract page is live go ahead and remove the proposal page from the homepages that have it"): no Proposals tile; Make a proposal and a card's Proposals stay in the desk */ $t[] = ['k' => $x[0], 'href' => $x[1]];
    /* 10 Dec .8 (Matthew: "cai also i think got her hiring access removed after all the updates we did so I think she might need that back."):
       the Hiring tile for everyone Hiring lets in (hrMay: the Hiring people, sellers and admins), not just Matthew; theirs opens Hiring under
       Your profile (More is Matthew's alone) */
    elseif (function_exists('hrMay') && hrMay($me, $role)) $t[] = ['k' => 'hiring', 'href' => '../#sponsor/me/hiring'];
    /* 9 Dec 2026 (Matthew: "another section that is PDF/Documents. Where I can review all the pdfs and documents we've made for each
       company"): every Peak PDF and document, Matthew only; it opens Documents (assistant/docs) through a one-use handoff (homedocs, below) */
    if (docsOwner($me)) $t[] = ['k' => 'docs', 'docs' => true];
    /* 17 Dec 2026 (Matthew: "Add this statement of peak commission artifact to my peak homepage so that I can view it from there and make sure it
       gets updated as things go in"): My commissions (desk-commissions.php), on Matthew's own home only: never on anyone else's, never while he
       looks at someone's home (DESK_VIEWER), never through J.A.R.V.I.S.; its line is this month's owed total from the last QuickBooks read */
    if (function_exists('cmMay') && cmMay($me) && $role !== APPS_ROLE) { $x = ['k' => 'commissions', 'href' => '../commissions/']; $c = cmTile(); if ($c !== null) $x['n'] = $c; $t[] = $x; }
    /* 17 Dec 2026: My agreements (desk-agreement.php), Matthew's own services agreement with Peak: his own home only, never while he looks at
       someone's home, never through J.A.R.V.I.S.; its line says whose signature it waits on */
    if (function_exists('agTile') && cmMay($me) && $role !== APPS_ROLE) { try { $x = agTile(); if ($x) $t[] = $x; } catch (Throwable $e) { error_log('peak home agreements tile: ' . $e->getMessage()); } }
    /* 11 Dec 2026 (Matthew: "a different page kinda like a peak numbers page. That has the contracts and where they are at in the process for
       both tyler and I to look at"): Peak contracts at a glance, its own read-only page /peak-numbers-7a33b1/ (it checks the sign-in itself:
       Matthew and Tyler only). A plain link on their two homes, nobody else's; the Contracts switch (contracts-team.json) is not involved */
    /* 11 Dec, later: no tile of its own any more; it is the Contracts tile (above) */
    /* 10 Dec 2026 .6 (Matthew, on Cammie's design builder: "Build me a demo first and let me look at it visually"): the Design studio DEMO,
       Matthew's own sign-in only (desk-design.php dsMay); hidden from Cammie and everyone else until he decides */
    if (function_exists('dsMay') && dsMay($me) && ($role !== APPS_ROLE || dsTeamMember($me))) $t[] = ['k' => 'design', 'href' => '../design/'] + (dsOwner($me) ? [] : ['team' => true]);   /* 10 Dec .7: Cammie (apps) only while Matthew's switch is on */
    /* 9 Dec 2026 (Matthew: Peak's Google review replies, he approves each): Review replies, his own login (Claude Check looks); its count is
       the drafts waiting (counts.json from the server tool, numbers only) */
    /* 10 Dec .9 (Matthew: "Open the 1-3 stars for cammie and tyler on the peak homepage."): Tyler and Cammie's tile (while his switch is on)
       counts the 1-3 star reviews waiting, the only ones they work */
    if (function_exists('rvMay') && rvMay($me)) { $x = ['k' => 'reviews']; $c = rvCountsHome(); $lo = rvLowOnly($me); if ($lo) $x['team'] = true;
        if ($c !== null) $x['n'] = $lo ? ['waiting' => $c['low'], 'low' => $c['low'], 'perm' => $c['perm']] : $c; $t[] = $x; }
    /* 5 Dec facelift: each tile's live counts (homeCounts); a tile whose count can't be had gets none */
    $n = homeCounts($me, $role); foreach ($t as &$x) if (($n[$x['k']] ?? null) !== null) $x['n'] = $n[$x['k']]; unset($x);
    return $t;
}
/* ---- the summary card on the home screen (5 Dec evening, Matthew: "use cammies and tylers design for everyone"; 5 Dec night: a short to-do
   list on top, paying members and dues smaller under it). From Peak numbers (numbers.json, aggregates only) unless said:
   - Google reviews waiting for a reply: the whole backlog, every review Google lists that Peak hasn't replied to (row rUnreplied, read again
     each night, so it drops as Peak replies; Matthew: not just this week's new ones). Before that row exists it falls back to the new
     reviews of the last 7 days less those Peak replied to.
   - Sessions cancelled on players this week (everyone): Peak's own sessions, not member bookings, cancelled within 24 hours of their start
     while players were registered, in the last 7 days (row cxPeak24 of Cancelled bookings, from CourtReserve's cancellations export: counts
     only). When the export stops before this week, the last week it has, with its dates and old = true (the page shows the date), never 0.
   - Sponsor contracts waiting to be signed: ONLY the people in HOME_CONTRACTS_FOR (Matthew, Brandon, Bria and Nneka; not by desk access, so
     Tyler, Cammie, Claire, Cai and the rest never see it, and the server leaves the key out of their answer): agreements sent from the desk
     (a signing link still open: sent, not signed, not expired, not voided) on proposals that aren't removed or signed, once per proposal,
     counted live from the desk's own data.
   - Tours today and this week (everyone, Tyler and Cammie too): live from the desk's tour table (the tours calendar's own), so a tour booked,
     moved or cancelled shows at once. Today = Colorado today; this week = today through Sunday (the calendar's weeks run Monday to Sunday).
     Cancelled tours, removed companies and the two test companies (HOME_TEST_TOURS) left out. Two numbers only, no company or person.
   - Paying members and dues collected in the last 7 days (CourtReserve).
   Each with its own "as of" day; a figure that can't be had is null (the page leaves it out, never 0), and with none the page hides the card. ---- */
const HOME_CONTRACTS_FOR = ['Matthew Sharpe', ...PEAK_LEADS, 'Bria', 'Nneka'];   /* 8 Dec: PEAK_LEADS (Brandon, Scott) */
const HOME_TEST_TOURS = ['matt house', 'brandon test'];   /* Matthew's and Brandon's test companies: their tours never count */
function homeTours(): ?array {
    $today = date('Y-m-d'); $dow = (int) date('N'); $sun = date('Y-m-d', strtotime("$today +" . (7 - $dow) . ' days'));
    $n = ['today' => 0, 'week' => 0, 'asOf' => $today, 'to' => $sun];
    $tx = implode(',', array_fill(0, count(HOME_TEST_TOURS), '?'));
    foreach (['sponsor', 'expo'] as $w) {
        sync($w);
        $q = db()->prepare("SELECT COALESCE(SUM(substr(t.date, 1, 10) = ?), 0) d, COUNT(*) k FROM tour t JOIN company c ON c.world = t.world AND c.id = t.id WHERE t.world = ? AND t.off = 0 AND c.off = 0 AND substr(t.date, 1, 10) >= ? AND substr(t.date, 1, 10) <= ? AND lower(trim(c.name)) NOT IN ($tx)");
        $q->execute(array_merge([$today, $w, $today, $sun], HOME_TEST_TOURS)); $r = $q->fetch(); $n['today'] += (int) $r['d']; $n['week'] += (int) $r['k'];
    }
    return $n;
}
function homeContractsOk(string $me): bool {
    $list = HOME_CONTRACTS_FOR;
    $t = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_HOME_CONTRACTS') : '';   /* the tests' stand-ins */
    if ($t !== '') $list = array_merge($list, explode(',', $t));
    return trim($me) !== '' && in_array(strtolower(trim($me)), array_map(fn($x) => strtolower(trim((string) $x)), $list), true);
}
function homeContractsOpen(): ?int {
    if (!function_exists('ctAll') || !function_exists('dlAll') || !function_exists('ctState')) return null;
    $closed = []; foreach (dlAll() as $D) if (!empty($D['off']) || !empty($D['signed'])) $closed[(string) ($D['did'] ?? '')] = true;
    $open = []; foreach (ctAll()['c'] as $c) { $did = (string) ($c['did'] ?? ''); if ($did !== '' && ctState($c) === 'sent' && empty($closed[$did])) $open[$did] = true; }
    return count($open);
}
function homeSummary(string $me = ''): array {
    $o = ['members' => null, 'dues' => null, 'reviews' => null, 'cancels' => null];
    try {
        $f = numbersDir() . '/numbers.json'; $N = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
        $last = function (array $r) { $w = array_values((array) ($r['w'] ?? [])); $v = $w ? end($w) : null; return is_int($v) || is_float($v) ? $v : null; };
        foreach ((array) ($N['sections'] ?? []) as $s) {
            if (!is_array($s) || !empty($s['unavailable'])) continue;
            $rows = []; foreach ((array) ($s['rows'] ?? []) as $r) if (is_array($r) && isset($r['key'])) $rows[(string) $r['key']] = $r;
            $asOf = (string) ($s['asOf'] ?? '');
            if (isset($rows['payingDues']) && ($v = $last($rows['payingDues'])) !== null) $o['members'] = ['n' => $v, 'asOf' => $asOf];
            if (($dk = isset($rows['duesFee']) ? 'duesFee' : (isset($rows['duesCollected']) ? 'duesCollected' : '')) !== '' && ($v = $last($rows[$dk])) !== null) $o['dues'] = ['n' => $v, 'asOf' => $asOf];
            if (isset($rows['rUnreplied']) && ($v = $last($rows['rUnreplied'])) !== null) $o['reviews'] = ['n' => max(0, (int) $v), 'asOf' => (string) ($rows['rUnreplied']['asOf'] ?? $asOf)];
            elseif (isset($rows['rNew'], $rows['rReplied']) && ($a = $last($rows['rNew'])) !== null && ($b = $last($rows['rReplied'])) !== null)
                $o['reviews'] = ['n' => max(0, (int) $a - (int) $b), 'asOf' => (string) ($rows['rNew']['asOf'] ?? $asOf)];
            if (isset($rows['cxPeak24'])) {
                $w = array_values((array) ($rows['cxPeak24']['w'] ?? [])); $W = array_values((array) ($s['weeks'] ?? []));
                for ($i = count($w) - 1; $i >= 0; $i--) if ((is_int($w[$i]) || is_float($w[$i])) && isset($W[$i]['to'])) {
                    $o['cancels'] = ['n' => (int) $w[$i], 'from' => (string) $W[$i]['from'], 'asOf' => (string) $W[$i]['to'], 'old' => $i !== count($w) - 1]; break;
                }
            }
        }
    } catch (Throwable $e) { error_log('peak home summary: ' . $e->getMessage()); }
    /* 11 Dec (Matthew: Cammie and Tyler's "number on their homepage to reflect the 1-3 star reviews. Dont give them access to the 5 stars"): for
       the review team (rvLowOnly) the line counts only the 1-3 star reviews waiting (what they can reply to), never all stars; Matthew's stays all */
    if ($o['reviews'] !== null && function_exists('rvTeamMember') && rvTeamMember($me) && !rvOwner($me)) { $c = function_exists('rvCountsHome') ? rvCountsHome() : null; $o['reviews'] = $c !== null ? ['n' => (int) $c['low'], 'asOf' => date('Y-m-d'), 'low' => true] : null; }
    /* 12 Dec (Matthew: "lets add the 75 reviews to my daily todo list until all the 5 stars are gone"): his own line, today's 5-star batch,
       while 5-star reviews wait and today's cap has room; gone once today's batch is posted, and for good when no 5-star review waits */
    if (function_exists('rvOwner') && function_exists('rvDay') && function_exists('rvData') && rvOwner($me)) {
        try { $cj = json_decode((string) @file_get_contents(rvData() . '/counts.json'), true); $w5 = (int) ($cj['stars']['5'] ?? 0) + (int) ($cj['stars']['4'] ?? 0);   /* 21 Dec: the batch takes 4 and 5 stars */
            if ($w5 > 0) { $d = rvDay(); if ($d['left'] > 0) $o['five'] = ['n' => min($d['left'], $w5), 'waiting' => $w5, 'asOf' => date('Y-m-d')]; } }
        catch (Throwable $e) { error_log('peak home five-star: ' . $e->getMessage()); }
    }
    $o['tours'] = null; try { $o['tours'] = homeTours(); } catch (Throwable $e) { error_log('peak home tours: ' . $e->getMessage()); }
    /* 10 Dec 2026: the agreements waiting on THIS person's signature (Contracts in the Peak app), only when there are some */
    if (function_exists('ccMay') && ccMay($me)) { try { $n = ccCount($me)['mine']; if ($n > 0) $o['tosign'] = ['n' => $n, 'asOf' => date('Y-m-d')]; } catch (Throwable $e) { error_log('peak home to sign: ' . $e->getMessage()); } }
    if (homeContractsOk($me)) { $o['contracts'] = null; try { $n = homeContractsOpen(); if ($n !== null) $o['contracts'] = ['n' => $n, 'asOf' => date('Y-m-d')]; } catch (Throwable $e) { error_log('peak home contracts: ' . $e->getMessage()); } }
    return $o;
}
/* ---- the home screen's live counts (5 Dec 2026, Matthew: "do 1, 2, 3 and 5 for the home page") ----
   Per person and role, from what the server already holds (no outside request): Sponsors & Expo = follow-ups due (and late), tours today
   and Inbox emails to answer (an admin: the whole desk; a seller: their own companies, both lists; an expo account: their own Expo
   leads and its expo-only Inbox); QR codes = scans yesterday (once QRCG's counts for yesterday are in); Peak numbers = paying members,
   the last 7 days against the 7 before. A count that can't be had is left out (null), never sent as 0. */
function homeCounts(string $me, string $role): array {
    $o = ['desk' => null, 'qr' => null, 'numbers' => null];
    $today = date('Y-m-d');
    if (in_array($role, ['admin', 'seller', 'expo'], true)) {
        try {
            $worlds = $role === 'expo' ? ['expo'] : ['sponsor', 'expo'];
            /* 7 Dec 2026 (Matthew: "Today becomes Home ... only the signed-in person's own"): everyone's counts are their own now, admins too:
               the follow-ups due on companies they own or logged a touch on (deskMine), and today's tours on those or booked or hosted by them */
            $H = adsSees($me, $role) ? [] : adsHiddenIds($me);
            $due = 0; $late = 0; $tours = 0;
            foreach ($worlds as $w) {
                $done = W($w)['done']; $mine = []; $ALL = recsAll($w, false);
                foreach ($ALL as $id => $R) {
                    if ($w === 'sponsor' && isset($H[(string) $id])) continue;
                    if (!deskMine($R, $me)) continue; $mine[(string) $id] = 1;
                    $d = (string) ($R['next']['date'] ?? ''); if ($d === '' || $d > $today || in_array((string) $R['stage'], $done, true)) continue;
                    $due++; if ($d < $today) $late++;
                }
                foreach (toursOf($w) as $t) { $lid = (string) ($t['lead'] ?? ''); if (substr((string) ($t['date'] ?? ''), 0, 10) !== $today || ($w === 'sponsor' && isset($H[$lid]))) continue;
                    if (isset($mine[$lid]) || (string) ($t['by'] ?? '') === $me || (string) ($t['host'] ?? '') === $me) { if (isset($ALL[$lid])) $tours++; } }
            }
            $inbox = null; try { $inbox = (int) (inCountsFor($role)['open'] ?? 0); } catch (Throwable $e) { $inbox = null; }
            $o['desk'] = ['due' => $due, 'late' => $late, 'tours' => $tours, 'inbox' => $inbox, 'mine' => true];
        } catch (Throwable $e) { error_log('peak home counts: ' . $e->getMessage()); }
    }
    if (qrOk($me, $role)) {
        try {
            $y = date('Y-m-d', strtotime('-1 day')); $db = qrDb();
            /* QRCG's own counts for yesterday arrive with the nightly import: until then yesterday isn't known, so nothing is shown */
            $have = (string) $db->query("SELECT MAX(qfetched) FROM code WHERE src = 'qrcg'")->fetchColumn();
            $hasQrcg = (int) $db->query("SELECT COUNT(*) FROM code WHERE src = 'qrcg'")->fetchColumn() > 0;
            if (!$hasQrcg || $have >= $today) {
                $q = $db->prepare('SELECT (SELECT COALESCE(SUM(total), 0) FROM scan_day WHERE date = ?) + (SELECT COALESCE(SUM(total), 0) FROM qrcg_day WHERE date = ?)'); $q->execute([$y, $y]);
                $o['qr'] = ['yesterday' => (int) $q->fetchColumn(), 'day' => $y];
            }
        } catch (Throwable $e) { error_log('peak home qr: ' . $e->getMessage()); }
    }
    if (function_exists('numbersOk') && numbersOk($me, $role)) {
        try {
            $f = numbersDir() . '/numbers.json'; $N = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
            foreach ((array) ($N['sections'] ?? []) as $s) foreach ((array) ($s['rows'] ?? []) as $r) if (($r['key'] ?? '') === 'payingDues') {
                $w = (array) ($r['w'] ?? []); $a = end($w); $b = count($w) > 1 ? $w[count($w) - 2] : null;
                if (is_numeric($a)) $o['numbers'] = ['label' => 'paying members', 'now' => $a, 'before' => is_numeric($b) ? $b : null, 'asOf' => (string) ($s['asOf'] ?? '')];
            }
        } catch (Throwable $e) { error_log('peak home numbers: ' . $e->getMessage()); }
    }
    return $o;
}

/* ---- the QR maker ---- */
function qrLog(array $row): void { @file_put_contents(qrDir() . '/qr-events.log', json_encode($row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); }
/* a destination: https, or plain http with a warning; a web address with a dot in its name; never one of our own short links (a loop) */
function qrUrl($v): array {
    $u = trim((string) $v);
    if ($u === '') return ['error' => 'Add where the code should go (a web address).'];
    if (preg_match('/[\x00-\x20\x7F]/', $u)) return ['error' => 'A web address can’t have spaces in it.'];
    if (!preg_match('#^[a-z][a-z0-9+.-]*:#i', $u)) $u = 'https://' . $u;
    if (strlen($u) > 2000) return ['error' => 'That web address is too long.'];
    $p = parse_url($u); $sch = strtolower((string) ($p['scheme'] ?? ''));
    if (!in_array($sch, ['https', 'http'], true)) return ['error' => 'Use a web address that starts with https://'];
    $host = strtolower((string) ($p['host'] ?? ''));
    if ($host === '' || !preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host) || isset($p['user']) || isset($p['pass'])) return ['error' => 'That doesn’t look like a web address.'];
    if ($host === 'links.peakpickleball.us' && preg_match('#^/q/#', (string) ($p['path'] ?? ''))) return ['error' => 'A code can’t point to another of our codes.'];
    return ['url' => $u, 'warn' => $sch === 'http' ? 'This address starts with http, not https, so phones may warn people it isn’t secure.' : ''];
}
function qrRow(string $id): ?array { $q = qrDb()->prepare('SELECT * FROM code WHERE id = ?'); $q->execute([$id]); $r = $q->fetch(); return $r ?: null; }
function qrShort(array $r): string { return $r['src'] === 'ours' ? qrBase() . $r['id'] : (string) $r['short']; }
/* every code with its scans: lifetime, last 7, 30 and 90 days (today included), the last day with a scan */
function qrList(): array {
    $db = qrDb(); $d7 = date('Y-m-d', strtotime('-6 days')); $d30 = date('Y-m-d', strtotime('-29 days')); $d90 = date('Y-m-d', strtotime('-89 days'));
    $agg = function (string $t) use ($db, $d7, $d30, $d90) {
        $o = []; $q = $db->prepare("SELECT id, SUM(total) t, SUM(uniq) u, SUM(CASE WHEN date >= ? THEN total ELSE 0 END) a, SUM(CASE WHEN date >= ? THEN total ELSE 0 END) b,
            SUM(CASE WHEN date >= ? THEN total ELSE 0 END) c, MAX(date) l FROM $t GROUP BY id"); $q->execute([$d7, $d30, $d90]);
        foreach ($q as $r) $o[$r['id']] = $r; return $o;
    };
    $ours = $agg('scan_day'); $qg = $agg('qrcg_day'); $out = [];
    $ph = []; foreach ($db->query('SELECT id, photo FROM card') as $x) $ph[$x['id']] = (string) $x['photo'];   /* 16 Dec: a card's photo for its row */
    foreach ($db->query('SELECT * FROM code ORDER BY created_at DESC, id') as $r) {
        $s = ($r['src'] === 'ours' ? $ours : $qg)[$r['id']] ?? ['t' => 0, 'u' => 0, 'a' => 0, 'b' => 0, 'c' => 0, 'l' => ''];
        $out[] = ['id' => $r['id'], 'src' => $r['src'], 'kind' => $r['kind'], 'title' => $r['title'], 'folder' => $r['folder'], 'url' => $r['url'], 'status' => $r['status'],
            'hidden' => (bool) $r['hidden'], 'created' => $r['created'], 'by' => $r['by'], 'short' => qrShort($r), 'link' => $r['link'],
            'total' => $r['src'] === 'ours' ? (int) $s['t'] : max((int) $r['qtotal'], (int) $s['t']), 'uniq' => $r['src'] === 'ours' ? (int) $s['u'] : max((int) $r['qunique'], (int) $s['u']),
            'd7' => (int) $s['a'], 'd30' => (int) $s['b'], 'd90' => (int) $s['c'], 'last' => (string) $s['l'],
            'img' => (string) ($r['img'] ?? '') !== '', 'style' => (string) ($r['style'] ?? '') !== '' ? json_decode((string) $r['style'], true) : null]
            + ($r['kind'] === 'card' ? ['photo' => $ph[$r['id']] ?? ''] : []);
    }
    return $out;
}
function qrAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!qrOk($ME, $ROLE)) fail('QR codes aren’t part of this account.', 403);
    if ($action === 'qrlist') {
        $L = qrList(); $f = array_values(array_unique(array_filter(array_map(fn($x) => $x['folder'], array_filter($L, fn($x) => !$x['hidden'])), 'strlen'))); natcasesort($f);
        $imp = qrDb()->query("SELECT MAX(qfetched) FROM code WHERE src = 'qrcg'")->fetchColumn();
        return ['ok' => true, 'codes' => $L, 'folders' => array_values($f), 'base' => qrBase(), 'imported' => (string) $imp, 'canEdit' => $ME !== 'Claude Check'];
    }
    /* QRCG's own picture of a printed code (qrimport keeps it); ?dl=1 downloads it */
    if ($action === 'qrimg') {
        $r = qrRow((string) ($_GET['id'] ?? '')); $f = $r ? qrImgFile($r['id']) : ''; if (!$r || $r['img'] === '' || !is_file($f)) fail('No image for this code.', 404);
        header('Content-Type: image/png'); header('Cache-Control: private, max-age=3600'); header('Content-Length: ' . filesize($f));
        if (!empty($_GET['dl'])) header('Content-Disposition: attachment; filename="qrcg-' . preg_replace('/[^a-z0-9-]/', '', $r['id']) . '.png"');
        readfile($f); exit;
    }
    /* 16 Dec: a business card for the maker: its details (qrcard), its photo (qrcardimg, ?s=1 the vCard's square), and its page as people
       will see it (qrcardprev: even while paused, with a band saying so; nothing counted) */
    if ($action === 'qrcard' || $action === 'qrcardimg' || $action === 'qrcardprev') {
        $r = qrRow((string) ($_GET['id'] ?? $body['id'] ?? '')); $cd = $r && $r['kind'] === 'card' ? cardGet($r['id']) : null; if (!$cd) fail('No such card.', 404);
        if ($action === 'qrcard') return ['ok' => true, 'id' => $r['id'], 'data' => $cd['data'], 'photo' => $cd['photo'], 'page' => cardUrl($r['id'])];
        $api = fn(string $f) => 'desk.php?action=qrcardimg&id=' . rawurlencode($r['id']) . '&f=' . rawurlencode($f);
        if ($action === 'qrcardimg') {
            $f = (string) ($_GET['f'] ?? ''); $p = null;
            if ($f === 'vcf') { $ph = $cd['photo'] !== '' && is_file(cardPhotoFile($cd['photo'], true)) ? (string) file_get_contents(cardPhotoFile($cd['photo'], true)) : ''; $v = cardVcf($cd['data'], $ph, cardUrl($r['id']));
                header('Content-Type: text/vcard; charset=utf-8'); header('Cache-Control: no-store'); header('Content-Disposition: attachment; filename="' . cardSlug($cd['data']['name']) . '.vcf"'); echo $v; exit; }   /* the maker's own copy: not counted */
            if ($f === 'logo.png' || $f === 'icon.png') $p = cardAsset($f);
            elseif ($cd['photo'] !== '' && ($f === '' || $f === $cd['photo'] . '.jpg' || $f === 's')) $p = cardPhotoFile($cd['photo'], $f === 's');
            if (!$p || !is_file($p)) fail('No photo.', 404);
            header('Content-Type: ' . (str_ends_with($p, '.png') ? 'image/png' : 'image/jpeg')); header('Cache-Control: private, max-age=86400'); header('Content-Length: ' . filesize($p)); readfile($p); exit;
        }
        $band = $r['hidden'] ? 'Preview: this card is removed, so its code doesn’t work.' : ($r['status'] !== 'active' ? 'Preview: this card is paused (a draft). People who scan it see “This code isn’t active”.' : 'Preview of the live card.');
        header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex');
        header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
        $html = cardPage($cd['data'], $cd['photo'], $api, $band);
        echo $html; exit;
    }
    if ($action === 'qrone') {
        $r = qrRow((string) ($_GET['id'] ?? $body['id'] ?? '')); if (!$r) fail('No such code.', 404);
        $one = array_values(array_filter(qrList(), fn($x) => $x['id'] === $r['id']))[0];
        $days = []; $dev = ['iphone' => 0, 'android' => 0, 'computer' => 0, 'other' => 0];
        if ($r['src'] === 'ours') { $q = qrDb()->prepare('SELECT * FROM scan_day WHERE id = ? ORDER BY date'); $q->execute([$r['id']]);
            foreach ($q as $d) { $days[] = [$d['date'], (int) $d['total'], (int) $d['uniq']]; foreach ($dev as $k => $v) $dev[$k] += (int) $d[$k]; } }
        else { $q = qrDb()->prepare('SELECT * FROM qrcg_day WHERE id = ? ORDER BY date'); $q->execute([$r['id']]); foreach ($q as $d) $days[] = [$d['date'], (int) $d['total'], (int) $d['uniq']]; $dev = null; }
        $log = []; $fh = @fopen(qrDir() . '/qr-events.log', 'r');
        if ($fh) { while (($l = fgets($fh)) !== false) { $x = json_decode($l, true); if (is_array($x) && (($x['id'] ?? '') === $r['id'] || ($x['from'] ?? '') === $r['id'])) $log[] = $x; } fclose($fh); }
        $linked = $r['link'] !== '' ? qrRow($r['link']) : null;
        /* 16 Dec: a business card's details, its page's address, and its opens and contact saves (per day: date, opens, unique, saves) */
        $card = null;
        if ($r['kind'] === 'card') { $cd = cardGet($r['id']); $cdays = []; $q = qrDb()->prepare('SELECT * FROM card_day WHERE id = ? ORDER BY date'); $q->execute([$r['id']]);
            $tot = ['views' => 0, 'uniq' => 0, 'saves' => 0]; foreach ($q as $d) { $cdays[] = [$d['date'], (int) $d['views'], (int) $d['uniq'], (int) $d['saves']]; foreach ($tot as $k => $v) $tot[$k] += (int) $d[$k]; }
            $card = ['data' => $cd ? $cd['data'] : null, 'photo' => $cd ? $cd['photo'] : '', 'page' => cardUrl($r['id']), 'days' => $cdays] + $tot; }
        return ['ok' => true, 'code' => $one] + ($card ? ['card' => $card] : []) + [ 'days' => $days, 'devices' => $dev, 'log' => array_slice($log, -50), 'linked' => $linked ? ['id' => $linked['id'], 'src' => $linked['src'], 'title' => $linked['title'], 'short' => qrShort($linked)] : null];
    }
    if (!$isPost) fail('POST required', 405);
    if ($ME === 'Claude Check') fail('This account only looks, so nothing is saved.', 403);
    $db = qrDb(); $now = time();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $res = qrWrite($action, $body, $ME, $now);
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    foreach ($res['log'] as $l) qrLog($l + (defined('DESK_VIA') ? ['via' => DESK_VIA] : []));   /* J.A.R.V.I.S. through php desk.php as: marked */
    unset($res['log']); return ['ok' => true] + $res;
}
function qrWrite(string $action, array $body, string $ME, int $now): array {
    $db = qrDb(); $title = fn($v) => clean($v ?? '', 80); $folder = fn($v) => clean($v ?? '', 40);
    $make = function (string $t, string $f, string $u, string $from = '') use ($db, $ME, $now) {
        $id = qrNewCode();
        $db->prepare("INSERT INTO code (id, src, kind, title, folder, url, status, created, created_at, by, updated_at, link) VALUES (?, 'ours', 'url', ?, ?, ?, 'active', ?, ?, ?, ?, ?)")
            ->execute([$id, $t, $f, $u, date('Y-m-d', $now), $now, $ME, $now, $from]);
        return $id;
    };
    /* 16 Dec 2026: a digital business card: the details checked (card-lib.php cardClean), the photo drawn again with no metadata under a
       new name, the code made (kind card, named after the person) and the details beside it. draft: made paused, so it does nothing until
       someone turns it on. */
    if ($action === 'qrcardnew') {
        $d = cardClean($body); if (isset($d['error'])) fail($d['error']);
        $photo = ''; if (is_string($body['photo'] ?? null) && $body['photo'] !== '') { $p = cardPhotoSave($body['photo']); if (isset($p['error'])) fail($p['error']); $photo = $p['name']; }
        $f = $folder($body['folder'] ?? 'Pros'); $id = qrNewCode(); $draft = !empty($body['draft']);
        $db->prepare("INSERT INTO code (id, src, kind, title, folder, url, status, created, created_at, by, updated_at, style) VALUES (?, 'ours', 'card', ?, ?, ?, ?, ?, ?, ?, ?, ?)")
            ->execute([$id, $d['name'], $f, cardUrl($id), $draft ? 'paused' : 'active', date('Y-m-d', $now), $now, $ME, $now, json_encode(qrStyleClean(QR_PEAK_STYLE))]);
        $db->prepare('INSERT INTO card (id, data, photo, updated_at) VALUES (?, ?, ?, ?)')->execute([$id, json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $photo, $now]);
        return ['id' => $id, 'short' => qrBase() . $id, 'page' => cardUrl($id), 'status' => $draft ? 'paused' : 'active',
            'log' => [['t' => 'create', 'kind' => 'card', 'id' => $id, 'title' => $d['name'], 'folder' => $f, 'fields' => array_keys(array_filter($d, 'strlen')), 'photo' => $photo !== '', 'draft' => $draft, 'by' => $ME, 'at' => $now]]];
    }
    if ($action === 'qrnew') {
        $t = $title($body['title'] ?? ''); if ($t === '') fail('Give the code a name, so you can find it later.');
        $u = qrUrl($body['url'] ?? ''); if (isset($u['error'])) fail($u['error']);
        $id = $make($t, $folder($body['folder'] ?? ''), $u['url']);
        return ['id' => $id, 'short' => qrBase() . $id, 'warn' => $u['warn'], 'log' => [['t' => 'create', 'id' => $id, 'title' => $t, 'folder' => $folder($body['folder'] ?? ''), 'url' => $u['url'], 'by' => $ME, 'at' => $now]]];
    }
    $r = qrRow((string) ($body['id'] ?? '')); if (!$r) fail('No such code.', 404);
    if ($action === 'qrremove' || $action === 'qrback') {
        $h = $action === 'qrremove' ? 1 : 0; if ((int) $r['hidden'] === $h) return ['id' => $r['id'], 'log' => []];
        $db->prepare('UPDATE code SET hidden = ?, updated_at = ? WHERE id = ?')->execute([$h, $now, $r['id']]);
        return ['id' => $r['id'], 'log' => [['t' => $h ? 'remove' : 'back', 'id' => $r['id'], 'by' => $ME, 'at' => $now]]];
    }
    if ($action === 'qrfrom') {   /* Make our version of a printed QRCG code: same title, folder and destination, the two linked */
        if ($r['src'] !== 'qrcg') fail('This is already one of ours.');
        if ($r['link'] !== '' && qrRow($r['link'])) fail('Our version of this code is already made.');
        if ($r['kind'] !== 'url') fail('This one is a ' . ($r['kind'] === 'vcard' ? 'vCard' : $r['kind'] . ' page') . ' on QRCG, so it has to be rebuilt by hand.');
        $u = qrUrl($r['url']); if (isset($u['error'])) fail('QRCG’s destination for this code doesn’t work here: ' . $u['error']);
        $t = $r['title'] !== '' ? $r['title'] : (string) parse_url($u['url'], PHP_URL_HOST);
        $id = $make($t, $r['folder'], $u['url'], $r['id']);
        $st = qrStyleClean((string) $r['style'] !== '' ? json_decode((string) $r['style'], true) : QR_PEAK_STYLE);   /* the printed code's look, or Peak style */
        $db->prepare('UPDATE code SET style = ? WHERE id = ?')->execute([json_encode($st), $id]);
        $db->prepare('UPDATE code SET link = ?, updated_at = ? WHERE id = ?')->execute([$id, $now, $r['id']]);
        return ['id' => $id, 'short' => qrBase() . $id, 'warn' => $u['warn'], 'log' => [['t' => 'ourversion', 'id' => $id, 'from' => $r['id'], 'title' => $t, 'folder' => $r['folder'], 'url' => $u['url'], 'by' => $ME, 'at' => $now]]];
    }
    if ($r['src'] !== 'ours') fail('This code was printed with QRCG, so it is changed there. Make our version to change it here.');
    if ($action === 'qrpause' || $action === 'qrresume') {
        $s = $action === 'qrpause' ? 'paused' : 'active'; if ($r['status'] === $s) return ['id' => $r['id'], 'log' => []];
        $db->prepare('UPDATE code SET status = ?, updated_at = ? WHERE id = ?')->execute([$s, $now, $r['id']]);
        return ['id' => $r['id'], 'log' => [['t' => $action === 'qrpause' ? 'pause' : 'resume', 'id' => $r['id'], 'by' => $ME, 'at' => $now]]];
    }
    /* a card's details: what the body sends changes (the rest stays); photo: a new picture (a new name, the old file left as it was), '' takes it off */
    if ($action === 'qrcardedit') {
        if ($r['kind'] !== 'card') fail('This code isn’t a business card.');
        if ((int) $r['hidden']) fail('Bring this card back first.');
        $cd = cardGet($r['id']) ?? ['data' => [], 'photo' => '']; $d = cardClean($body, $cd['data']); if (isset($d['error'])) fail($d['error']);
        $ch = []; foreach (CARD_FIELDS as $k) if ((string) ($cd['data'][$k] ?? '') !== $d[$k]) $ch[$k] = ['was' => (string) ($cd['data'][$k] ?? ''), 'now' => $d[$k]];
        $photo = $cd['photo'];
        if (array_key_exists('photo', $body)) {
            if ($body['photo'] === '' || $body['photo'] === null) { if ($photo !== '') { $ch['photo'] = ['was' => 'a photo', 'now' => 'none']; $photo = ''; } }
            elseif (is_string($body['photo'])) { $p = cardPhotoSave($body['photo']); if (isset($p['error'])) fail($p['error']); $ch['photo'] = ['was' => $photo !== '' ? 'a photo' : 'none', 'now' => 'a new photo']; $photo = $p['name']; }
        }
        $set = []; if (array_key_exists('folder', $body) && $folder($body['folder']) !== (string) $r['folder']) { $ch['folder'] = ['was' => (string) $r['folder'], 'now' => $folder($body['folder'])]; $set['folder'] = $folder($body['folder']); }
        if (!$ch) return ['id' => $r['id'], 'log' => []];
        $db->prepare('INSERT INTO card (id, data, photo, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, photo = excluded.photo, updated_at = excluded.updated_at')
            ->execute([$r['id'], json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $photo, $now]);
        $db->prepare('UPDATE code SET title = ?, folder = ?, updated_at = ? WHERE id = ?')->execute([$d['name'], $set['folder'] ?? (string) $r['folder'], $now, $r['id']]);
        return ['id' => $r['id'], 'log' => [['t' => 'edit', 'kind' => 'card', 'id' => $r['id'], 'changes' => $ch, 'by' => $ME, 'at' => $now]]];
    }
    if ($action === 'qrstyle') {   /* the look goes with the code, so everyone downloads the same one */
        $st = qrStyleClean($body['style'] ?? null); if (!$st) fail('That look didn’t come through.');
        foreach (['fg' => 'dots', 'fg2' => 'second dots colour', 'outer' => 'corner rings', 'inner' => 'corner centres'] as $k => $w) if ($st[$k] !== '' && qrContrast($st[$k], $st['bg']) < 4.5) fail("The $w and the background are too close, so it may not scan.");
        if (($st['mid'] ?? '') === '' && ($body['style']['mid'] ?? '') === 'own') fail('That image didn’t come through. Pick it again (a PNG, JPG or similar).');
        $js = json_encode($st); if ((string) $r['style'] === $js) return ['id' => $r['id'], 'log' => []];
        $db->prepare('UPDATE code SET style = ?, updated_at = ? WHERE id = ?')->execute([$js, $now, $r['id']]);
        return ['id' => $r['id'], 'log' => [['t' => 'style', 'id' => $r['id'], 'style' => $st, 'by' => $ME, 'at' => $now]]];
    }
    if ($action === 'qredit') {
        $set = []; $warn = '';
        if ($r['kind'] === 'card' && (array_key_exists('url', $body) || array_key_exists('title', $body))) fail('A business card’s code always opens its card page. Change the card’s details instead.');
        if (array_key_exists('title', $body)) { $t = $title($body['title']); if ($t === '') fail('Give the code a name, so you can find it later.'); $set['title'] = $t; }
        if (array_key_exists('folder', $body)) $set['folder'] = $folder($body['folder']);
        if (array_key_exists('url', $body)) { $u = qrUrl($body['url']); if (isset($u['error'])) fail($u['error']); $set['url'] = $u['url']; $warn = $u['warn']; }
        $ch = []; foreach ($set as $k => $v) if ((string) $r[$k] !== $v) $ch[$k] = ['was' => (string) $r[$k], 'now' => $v];
        if (!$ch) return ['id' => $r['id'], 'warn' => $warn, 'log' => []];
        $sql = implode(', ', array_map(fn($k) => "$k = ?", array_keys($ch)));
        $db->prepare("UPDATE code SET $sql, updated_at = ? WHERE id = ?")->execute(array_merge(array_map(fn($c) => $c['now'], array_values($ch)), [$now, $r['id']]));
        return ['id' => $r['id'], 'warn' => $warn, 'log' => [['t' => 'edit', 'id' => $r['id'], 'changes' => $ch, 'by' => $ME, 'at' => $now]]];
    }
    fail('Unknown action.', 404);
}

/* ---- the QRCG import (the command line only) ----
   {"codes": [{id, title, folder, type, url, short, created, status, total, unique, fetched}], "daily": [{date, id, total, unique}]}
   A vCard (vcard_plus) or any code that isn't a web address keeps its title and folder only: no destination, and no contact details are
   ever read or kept (the pull never fetches them). */
function qrImport(array $p, bool $dry = false): array {
    $db = qrDb(); $now = time(); $n = ['codes' => 0, 'new' => 0, 'updated' => 0, 'byhand' => 0, 'days' => 0, 'skipped' => 0, 'img' => 0, 'badimg' => 0];
    $ids = [];
    $db->exec('BEGIN IMMEDIATE');
    try {
        foreach ((array) ($p['codes'] ?? []) as $c) {
            $qid = preg_replace('/\D/', '', (string) ($c['id'] ?? '')); if ($qid === '' || strlen($qid) > 15) { $n['skipped']++; continue; }
            $id = 'qrcg-' . $qid; $ids[$id] = 1;
            $type = strtolower(preg_replace('/[^a-z_]/i', '', (string) ($c['type'] ?? ''))); $kind = $type === 'url' ? 'url' : ($type === 'vcard_plus' || $type === 'vcard' ? 'vcard' : ($type ?: 'other'));
            $url = ''; if ($kind === 'url') { $u = qrUrl($c['url'] ?? ''); $url = isset($u['url']) ? $u['url'] : ''; }
            $short = preg_match('#^https://qrco\.de/[A-Za-z0-9]{3,20}$#', (string) ($c['short'] ?? '')) ? (string) $c['short'] : '';
            $created = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($c['created'] ?? '')) ? (string) $c['created'] : '';
            $v = [clean($c['title'] ?? '', 80), clean($c['folder'] ?? '', 40), $kind, $url, $short, $created, max(0, (int) ($c['total'] ?? 0)), max(0, (int) ($c['unique'] ?? 0)),
                clean($c['status'] ?? '', 20), clean($c['fetched'] ?? date('Y-m-d', $now), 10)];
            if ($kind !== 'url') $n['byhand']++;
            $old = qrRow($id); $n['codes']++;
            if ($old && $old['src'] !== 'qrcg') { $n['skipped']++; continue; }   /* never one of ours */
            if ($old) {
                $db->prepare('UPDATE code SET title = ?, folder = ?, kind = ?, url = ?, short = ?, created = ?, qtotal = ?, qunique = ?, qstatus = ?, qfetched = ?, qrcg_id = ? WHERE id = ?')
                    ->execute(array_merge($v, [$qid, $id])); $n['updated']++;
            } else {
                $db->prepare("INSERT INTO code (title, folder, kind, url, short, created, qtotal, qunique, qstatus, qfetched, qrcg_id, id, src, status, created_at, by, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'qrcg', 'active', ?, 'QRCG import', ?)")->execute(array_merge($v, [$qid, $id, $now, $now])); $n['new']++;
            }
            /* 5 Dec later: QRCG's look (already put in our terms by qr-import.mjs) and QRCG's own picture, a PNG; an import without the
               picture keeps the one already here */
            if (isset($c['style'])) { $st = qrStyleClean($c['style']); $db->prepare('UPDATE code SET style = ? WHERE id = ?')->execute([$st ? json_encode($st) : '', $id]); }
            if (!empty($c['img']) && !$dry) {
                $png = base64_decode((string) $c['img'], true);
                if ($png === false || strlen($png) < 100 || strlen($png) > 400000 || substr($png, 0, 8) !== "\x89PNG\r\n\x1a\n") $n['badimg']++;
                else { $f = qrImgFile($id); $t = $f . '.tmp'; if (file_put_contents($t, $png) !== false && rename($t, $f)) { $db->prepare('UPDATE code SET img = ? WHERE id = ?')->execute([substr(sha1($png), 0, 16), $id]); $n['img']++; } }
            }
        }
        $ins = $db->prepare('INSERT INTO qrcg_day (id, date, total, uniq) VALUES (?, ?, ?, ?) ON CONFLICT (id, date) DO UPDATE SET total = excluded.total, uniq = excluded.uniq');
        foreach ((array) ($p['daily'] ?? []) as $d) {
            $id = 'qrcg-' . preg_replace('/\D/', '', (string) ($d['id'] ?? ''));
            if (!isset($ids[$id]) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($d['date'] ?? ''))) continue;
            $ins->execute([$id, $d['date'], max(0, (int) ($d['total'] ?? 0)), max(0, (int) ($d['unique'] ?? 0))]); $n['days']++;
        }
        if ($dry) { $db->exec('ROLLBACK'); return $n + ['dry' => true]; }
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
    qrLog(['t' => 'import', 'n' => $n, 'by' => 'QRCG import', 'at' => $now]);
    return $n;
}
