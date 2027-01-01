<?php
/* Hiring desk (phase 1, 2026-12-07; Matthew: "alright lets build it out"). The API for the one-page app (index.html) and the command line.
 * SPEC: matthew/hiring-system/SPEC.md. Shared code: lib.php (store, duplicates, templates, outbox, slots), resume.php (resume read),
 * mail.php (job-board emails), reports.php (reports).
 *
 * Sign-in: email + an 8-digit code, kept hashed (password_hash); a session cookie (HttpOnly, SameSite=Lax, Secure on https). 10 wrong
 * tries per address in 15 minutes, 100 an hour from anywhere, then a pause. Every POST carries the X-Hire header (a form on another site
 * can't set it).
 * Roles per location: admin (settings, team, templates, reports, import, export), caller (processing, Call Hub, booking), interviewer
 * (calendar, mark showed / no-show, notes, book the next round). The owner (Matthew) has every location.
 *
 * Command line (on the server, from this folder):
 *   php hire.php init                              the first location "Surge – Englewood" with the default rounds (once)
 *   php hire.php owner "Name" email --code-stdin   make or update the owner; the code is read from stdin, never printed
 *   php hire.php check                             counts only (people, locations, applicants), no names
 *   php hire.php sweep                             off-hold dates and the reactivation rule now (also runs with the screens)
 *   php hire.php tick                              the sweep and the message scheduler's runs that are due (10 Dec 2026; the cloud
 *                                                  computer's hiring-tick timer runs it every 15 minutes, real and --demo); counts only
 *   php hire.php missedcall --loc <slug> --from <number>
 *                                                  the missed-call text back (phase-2 stub): writes the text to the outbox, held;
 *                                                  prints ids and counts only
 *   php hire.php demoreset [--seed N] [--now <unix time>] [--base <desk address>]
 *                                                  demo mode: empty the demo store (hiring-data/demo/) and fill it from the seed;
 *                                                  prints counts only. Never touches the real store.
 *   php hire.php readq                             resume batches: read every resume still waiting (prints a count)
 *   php hire.php surgetemplates --loc <slug>       Cai's email templates (surge-templates.php) onto that location's triggers;
 *                                                  fills the office address, ZIP and directions only where they are empty
 *   --demo                                         with check, sweep, tick, missedcall, readq or surgetemplates: the demo store instead
 *   --store blank|ada                              the same for the Blank or ADA export version (17 Dec 2026)
 *   php hire.php setupsnap                         the real desk's setup (locations, rounds, templates, schedules; no applicants) into
 *                                                  hiring-data/store-setup.json, for Blank and ADA export to start from
 *   php hire.php storereset --store blank|ada      empty that version and set it up again from the snapshot; ADA export then imports
 *                                                  the newest hiring-data/imports/ada-export-*.csv. Counts only, never a name.
 *   php hire.php cai8 --loc <slug>                 Cai's two templates of 16 Dec (virtual 1st-round confirmation, referral outreach),
 *                                                  only where missing
 *   php hire.php loccopy --from <slug> --name ".."   a new location set up like an existing one (1 Jan 2027; locCopy() in lib.php):
 *                                                  rounds, templates, settings; no slot times, applicants, people or schedules
 *
 * Demo mode (SPEC, Demo mode): the Demo switch in the top bar. The store for each request is chosen here from the session (lib.php,
 * demoSession()): Demo on = every action, report, export, file and log uses hiring-data/demo/ and the real hire.sqlite is not opened. */
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/mail.php';
require __DIR__ . '/reports.php';
require __DIR__ . '/demo.php';
require __DIR__ . '/surge-templates.php';
require __DIR__ . '/dash.php';
require __DIR__ . '/stores.php';

/* ---- the command line ---- */
if (PHP_SAPI === 'cli') {
    $cmd = $argv[1] ?? '';
    $cliOpt = fn(string $k) => ($i = array_search($k, $argv, true)) !== false ? (string) ($argv[$i + 1] ?? '') : '';
    if (in_array('--demo', $argv, true) || $cmd === 'demoreset') setMode('demo');
    if (($i = array_search('--store', $argv, true)) !== false) { $w = (string) ($argv[$i + 1] ?? ''); if (!in_array($w, ['real', 'demo', 'blank', 'ada'], true)) { fwrite(STDERR, "--store real|demo|blank|ada\n"); exit(1); } setMode($w); }
    if ($cmd === 'setupsnap') { if (!isReal()) { fwrite(STDERR, "setupsnap reads the real store only\n"); exit(1); } echo jenc(['ok' => true] + setupSnapshot()), "\n"; exit(0); }
    if ($cmd === 'storereset') {
        if (!in_array(storeName(), ['blank', 'ada'], true)) { fwrite(STDERR, "storereset --store blank|ada\n"); exit(1); }
        $r = storeReset(storeName()); echo jenc(['ok' => true, 'store' => storeName()] + $r), "\n"; exit(0);
    }
    if ($cmd === 'cai8') {
        $l = one('SELECT * FROM locations WHERE slug = ?', [$cliOpt('--loc')]); if (!$l) { fwrite(STDERR, "--loc <slug>: no such location\n"); exit(1); }
        echo jenc(['ok' => true, 'store' => storeName(), 'loc' => $l['slug']] + surgeTemplatesAdd8((int) $l['id'], 'command line')), "\n"; exit(0);
    }
    /* 1 Jan 2027: a new location set up like an existing one (locCopy() in lib.php). Counts and template keys only, never an applicant.
       php hire.php loccopy --from <slug> --name "<name>" [--address ..] [--zip ..] [--phone ..] [--tz ..] [--replace "old=>new"]... [--watch word]...
                            [--team email=role,role]... [--dry] */
    if ($cmd === 'loccopy') {
        $f = one('SELECT * FROM locations WHERE slug = ?', [$cliOpt('--from')]); if (!$f) { fwrite(STDERR, "--from <slug>: no such location\n"); exit(1); }
        $name = oneLine($cliOpt('--name'), 80); if ($name === '') { fwrite(STDERR, "--name \"<name>\"\n"); exit(1); }
        $many = function (string $k) use ($argv) { $o = []; foreach ($argv as $i => $a) if ($a === $k && isset($argv[$i + 1])) $o[] = (string) $argv[$i + 1]; return $o; };
        $over = []; foreach (['address' => 300, 'phone' => 40] as $k => $m) if ($cliOpt('--' . $k) !== '') $over[$k] = oneLine($cliOpt('--' . $k), $m);
        if ($cliOpt('--zip') !== '') { if (!preg_match('/^\d{5}$/', $cliOpt('--zip'))) { fwrite(STDERR, "--zip: 5 digits\n"); exit(1); } $over['zip'] = $cliOpt('--zip'); }
        if ($cliOpt('--tz') !== '') { if (!in_array($cliOpt('--tz'), DateTimeZone::listIdentifiers(), true)) { fwrite(STDERR, "--tz: unknown\n"); exit(1); } $over['tz'] = $cliOpt('--tz'); }
        $rep = []; foreach ($many('--replace') as $x) { $pp = explode('=>', $x, 2); if (count($pp) !== 2 || $pp[0] === '') { fwrite(STDERR, "--replace \"old=>new\"\n"); exit(1); } $rep[$pp[0]] = $pp[1]; }
        $over['_watch'] = $many('--watch');
        $team = []; foreach ($many('--team') as $x) { $pp = explode('=', $x, 2); $team[$pp[0]] = array_filter(explode(',', $pp[1] ?? '')); }
        if (!in_array('--dry', $argv, true) && one('SELECT id FROM locations WHERE slug = ?', [slugify($name)])) { fwrite(STDERR, "a location with that name is already there\n"); exit(1); }
        try { echo jenc(['ok' => true, 'store' => storeName()] + locCopy((int) $f['id'], $name, $over, $rep, $team, 'command line', in_array('--dry', $argv, true))), "\n"; exit(0); }
        catch (HireFail $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }
    }
    if ($cmd === 'demoreset') {
        $seed = $cliOpt('--seed') !== '' ? (int) $cliOpt('--seed') : DEMO_SEED; $at = $cliOpt('--now') !== '' ? (int) $cliOpt('--now') : null;
        $base = $cliOpt('--base'); if ($base !== '' && !preg_match('#^https?://[a-z0-9.:-]+(/[A-Za-z0-9._/-]*)?/$#i', $base)) { fwrite(STDERR, "--base: an address ending in /\n"); exit(1); }
        $r = demoReset($seed, $at, $base); echo jenc(['ok' => true, 'store' => 'demo', 'seed' => $r['seed'], 'totals' => $r['totals'], 'status' => $r['status'], 'source' => $r['source']]), "\n"; exit(0);
    }
    if ($cmd === 'init') {
        if (!isReal()) { fwrite(STDERR, "init is for the real store; the demo store is made by demoreset, Blank and ADA export by storereset\n"); exit(1); }
        if (val('SELECT COUNT(*) FROM locations')) { echo "already set up: " . val('SELECT COUNT(*) FROM locations') . " location(s)\n"; exit(0); }
        $id = locCreate('Surge – Englewood', ['tz' => 'America/Denver'], 'setup'); echo "location $id made with " . count(rounds($id)) . " rounds\n"; exit(0);
    }
    if ($cmd === 'owner' && isset($argv[2], $argv[3]) && in_array('--code-stdin', $argv, true)) {
        $code = preg_replace('/\D/', '', (string) stream_get_contents(STDIN)) ?? '';
        $email = normEmail($argv[3]); if ($email === '' || strlen($code) < 8) { fwrite(STDERR, "need an email and an 8-digit code on stdin\n"); exit(1); }
        $h = password_hash($code, PASSWORD_DEFAULT); $p = one('SELECT id FROM people WHERE email = ?', [$email]);
        if ($p) q('UPDATE people SET name = ?, code_hash = ?, owner = 1, active = 1 WHERE id = ?', [oneLine($argv[2], 80), $h, $p['id']]);
        else q('INSERT INTO people (name, email, code_hash, owner, at) VALUES (?, ?, ?, 1, ?)', [oneLine($argv[2], 80), $email, $h, time()]);
        q('DELETE FROM sessions WHERE person_id = (SELECT id FROM people WHERE email = ?)', [$email]); demoSessionsDropFor($email);
        logLine('audit.log', ['at' => time(), 'by' => 'command line', 'kind' => 'owner set', 'email' => $email]);
        echo "owner saved (code not shown)\n"; exit(0);
    }
    if ($cmd === 'check') {
        echo jenc(['people' => (int) val('SELECT COUNT(*) FROM people'), 'owners' => (int) val('SELECT COUNT(*) FROM people WHERE owner = 1'), 'locations' => array_map(fn($l) => ['id' => (int) $l['id'], 'slug' => $l['slug'], 'name' => $l['name'], 'rounds' => count(rounds((int) $l['id']))], all('SELECT * FROM locations')),
            'applicants' => (int) val('SELECT COUNT(*) FROM applicants'), 'outbox' => (int) val('SELECT COUNT(*) FROM outbox'), 'emailSend' => false, 'aiOn' => aiOn(), 'build' => HIRE_BUILD, 'store' => storeName()]), "\n";
        exit(0);
    }
    if ($cmd === 'sweep') { echo jenc(sweep(true)), "\n"; exit(0); }
    if ($cmd === 'tick') { $sw = sweep(true); $sc = schedTick(true); echo jenc(['store' => storeName(), 'sweep' => $sw, 'scheduler' => array_map(fn($r) => ['id' => $r['id'], 'people' => $r['n'], 'mode' => $r['mode']], $sc['ran'] ?? [])]), "\n"; exit(0); }
    if ($cmd === 'readq') { echo jenc(['read' => rqReadPending(600), 'store' => storeName()]), "\n"; exit(0); }
    if ($cmd === 'surgetemplates') {
        $l = one('SELECT * FROM locations WHERE slug = ?', [$cliOpt('--loc')]); if (!$l) { fwrite(STDERR, "--loc <slug>: no such location\n"); exit(1); }
        echo jenc(['ok' => true, 'store' => storeName(), 'loc' => $l['slug']] + surgeTemplatesApply((int) $l['id'], 'command line', !isDemo())), "\n"; exit(0);
    }
    if ($cmd === 'missedcall') {
        $opt = fn(string $k) => ($i = array_search($k, $argv, true)) !== false ? (string) ($argv[$i + 1] ?? '') : '';
        $l = $opt('--loc') !== '' ? one('SELECT * FROM locations WHERE slug = ?', [$opt('--loc')]) : one('SELECT * FROM locations ORDER BY id LIMIT 1');
        if (!$l) { fwrite(STDERR, "No such location.\n"); exit(1); }
        try { echo jenc(['ok' => true] + missedCall((int) $l['id'], $opt('--from'), 'Missed call')), "\n"; exit(0); }
        catch (HireFail $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }
    }
    fwrite(STDERR, "usage: php hire.php init | owner \"Name\" email --code-stdin | check | sweep | tick | readq | surgetemplates --loc <slug> | cai8 --loc <slug> | loccopy --from <slug> --name \"..\" [--dry] | missedcall --loc <slug> --from <number> | demoreset [--seed N] [--now T] [--base URL] | setupsnap | storereset --store blank|ada  (--demo or --store <name>: that version's store)\n"); exit(1);
}

/* ---- the web ---- */
header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: same-origin');
function out(array $a): never { header('Content-Type: application/json; charset=utf-8'); echo jenc($a); exit; }
$action = (string) ($_GET['action'] ?? '');
$isPost = $_SERVER['REQUEST_METHOD'] === 'POST';
$ct = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
$body = $isPost ? (str_starts_with($ct, 'multipart/form-data') ? $_POST : (json_decode((string) file_get_contents('php://input'), true) ?: [])) : $_GET;

function cookiePath(): string { $d = dirname(dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/api/hire.php'))); return rtrim($d, '/') . '/'; }
function sesCookie(string $tok, int $exp): void { setcookie('hiredesk', $tok, ['expires' => $exp, 'path' => cookiePath(), 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']); }
const SES_DAYS = 60;
/* One sign-in for Matthew (10 Dec 2026, Matthew: "automaticcaly sign me into the post calendar too i noticed im logged out. logged me in to
   everything that I should be logged into"). owner-signin/owner.php beside public_html says whether his Peak app or J.A.R.V.I.S. sign-in is in
   this browser; if so, and he has not signed out of the desk here, handle() opens a session on the owner (the one active owner named Matthew
   Sharpe), as his code would. His sessions are a rolling year; everyone else's stay SES_DAYS. OWNER_SIGNIN points the tests at the repo's copy. */
const OWNER_APP = 'hire-d219d7';
function ownerLib(): bool {
    static $ok = null; if ($ok !== null) return $ok;
    $f = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('OWNER_SIGNIN') : '') ?: dirname(__DIR__, 3) . '/owner-signin/owner.php';
    if (is_file($f)) require_once $f;
    return $ok = function_exists('ownAnchor');
}
/** owner-pk.json (12 Dec 2026): which of Matthew's sessions here came from his passkey sign-in. hirePk(): the map; hirePk(h, pk): note one;
    hirePk(h, null): drop one */
function hirePk(?string $h = null, ?string $pk = '') : array {
    $f = dataDir() . '/owner-pk.json'; $m = json_decode((string) @file_get_contents($f), true); $m = is_array($m) ? $m : [];
    if ($h === null || $pk === '') return $m;
    if ($pk === null) unset($m[$h]); else $m[$h] = $pk;
    foreach ($m as $k => $v) if (!one('SELECT tok FROM sessions WHERE tok = ?', [$k])) unset($m[$k]);   /* only live sessions */
    if ($pk !== null) $m[$h] = $pk;
    ensureDir(dataDir()); $t = $f . '.tmp' . bin2hex(random_bytes(3)); file_put_contents($t, json_encode($m)); @chmod($t, 0600); rename($t, $f);
    return $m;
}
function isMatthew(array $p): bool { return !empty($p['owner']) && (string) ($p['name'] ?? '') === 'Matthew Sharpe'; }
function sesDaysFor(array $p): int { return isMatthew($p) ? 365 : SES_DAYS; }
function sesSweep(int $now): void { q('DELETE FROM sessions WHERE seen < ? OR (seen < ? AND person_id NOT IN (SELECT id FROM people WHERE owner = 1 AND name = ?))', [$now - 365 * 86400, $now - SES_DAYS * 86400, 'Matthew Sharpe']); }
function newCode(): string { return (string) random_int(10000000, 99999999); }

/* who may do what, per location */
function myRoles(array $me): array {
    if ($me['owner']) { $o = []; foreach (all('SELECT id FROM locations ORDER BY id') as $l) $o[(int) $l['id']] = ['owner']; return $o; }
    $o = []; foreach (all('SELECT loc_id, role FROM roles WHERE person_id = ? ORDER BY loc_id, role', [$me['id']]) as $r) $o[(int) $r['loc_id']][] = $r['role'];
    return $o;
}
const MAY = ['view' => ['admin', 'caller', 'interviewer'], 'work' => ['admin', 'caller'], 'mark' => ['admin', 'caller', 'interviewer'], 'admin' => ['admin']];
function may(array $me, int $locId, string $what): bool { $r = myRoles($me)[$locId] ?? []; return in_array('owner', $r, true) || (bool) array_intersect($r, MAY[$what]); }
function need(array $me, int $locId, string $what): void { if (!may($me, $locId, $what)) fail($what === 'admin' ? 'Admins only.' : 'Not for your sign-in.', 403); }
/* the locations a list covers: one, or "all" = every one this person may $what */
function scope(array $me, $loc, string $what = 'view'): array {
    if ($loc === 'all' || $loc === '' || $loc === null) { $ids = array_values(array_filter(array_keys(myRoles($me)), fn($l) => may($me, $l, $what))); if (!$ids) fail('Not for your sign-in.', 403); return $ids; }
    $id = (int) $loc; need($me, $id, $what); return [$id];
}
function inList(array $ids): string { return implode(',', array_map('intval', $ids)) ?: '0'; }
function needApp(array $me, int $id, string $what): array { $a = app($id); need($me, (int) $a['loc_id'], $what); return $a; }

function handle(string $action, bool $isPost, array $b): array {
    if ($isPost && ($_SERVER['HTTP_X_HIRE'] ?? '') !== '1') fail('Bad request.', 400);
    $now = time(); $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    if ($action === 'signin') {
        setMode('real');   /* signing in is always against the real accounts; Demo starts off */
        if (!$isPost) fail('POST required', 405);
        q('DELETE FROM tries WHERE at < ?', [$now - 86400]);
        if ((int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', [$ip, $now - 900]) >= 10) fail('Too many tries. Wait 15 minutes.', 429);
        if ((int) val("SELECT COUNT(*) FROM tries WHERE k NOT LIKE 'apply:%' AND k NOT LIKE 'book:%' AND k NOT LIKE 'bookbad:%' AND k NOT LIKE 'feedbad:%' AND k NOT LIKE 'checkin%'") >= 100) fail('Sign-in is paused for a while after too many wrong codes. Try again later.', 429);
        $email = normEmail((string) ($b['email'] ?? '')); $code = preg_replace('/\D/', '', (string) ($b['code'] ?? '')) ?? '';
        $p = $email !== '' ? one('SELECT * FROM people WHERE email = ? AND active = 1', [$email]) : null;
        if (!$p || strlen($code) !== 8 || $p['code_hash'] === '' || !password_verify($code, $p['code_hash'])) { q('INSERT INTO tries (k, at) VALUES (?, ?)', [$ip, $now]); fail('That email and code did not work.', 401); }
        $tok = bin2hex(random_bytes(24));
        sesSweep($now);
        q('INSERT INTO sessions (tok, person_id, at, seen) VALUES (?, ?, ?, ?)', [hash('sha256', $tok), $p['id'], $now, $now]);
        sesCookie($tok, $now + sesDaysFor($p) * 86400);
        if (ownerLib()) ownClearOut(OWNER_APP);   /* signed in here with a code: the "signed out here" mark goes */
        logLine('audit.log', ['at' => $now, 'by' => $p['name'], 'kind' => 'signed in']);
        return ['name' => $p['name']];
    }
    $tokRaw = (string) ($_COOKIE['hiredesk'] ?? ''); $tokH = hash('sha256', $tokRaw);
    /* the store for this request, from the session: Demo on = the demo store only; the real one is not opened (SPEC, Demo mode) */
    $DM = demoSession($tokRaw);
    if ($DM) {
        setMode($DM['store']); if (!storeSeeded()) storeFill($DM['store']);
        $s = demoPerson($DM);
    } else {
        setMode('real');
        $s = one('SELECT s.seen, p.* FROM sessions s JOIN people p ON p.id = s.person_id WHERE s.tok = ? AND p.active = 1', [$tokH]);
        if ($s && (int) $s['seen'] < $now - sesDaysFor($s) * 86400) $s = null;
        /* 12 Dec 2026: a session made from his passkey sign-in (Face ID / fingerprint on the Traverse home) ends when that sign-in ends
           (owner-pk.json in the data folder: session hash -> the passkey sign-in it came from) */
        if ($s && ($pk = (string) (hirePk()[$tokH] ?? '')) !== '' && !(ownerLib() && function_exists('ownMintOk') && ownMintOk(['pk' => $pk]))) {
            q('DELETE FROM sessions WHERE tok = ?', [$tokH]); hirePk($tokH, null); $s = null;
        }
        if ($action === 'signout') { if (ownerLib()) ownSignedOut(OWNER_APP, (string) ($s['name'] ?? '')); }   /* 11 Dec: a staff person's sign-out marks them only */
        elseif (!$s && ownerLib() && ownAnchor(OWNER_APP) !== null) {   /* one sign-in: his own sign-in elsewhere in this browser */
            $own = all('SELECT * FROM people WHERE owner = 1 AND active = 1 AND name = ?', ['Matthew Sharpe']);
            if (count($own) === 1) {
                $tokRaw = bin2hex(random_bytes(24)); $tokH = hash('sha256', $tokRaw); sesSweep($now);
                q('INSERT INTO sessions (tok, person_id, at, seen) VALUES (?, ?, ?, ?)', [$tokH, $own[0]['id'], $now, $now]);
                if (function_exists('ownMintTag') && ($tg = ownMintTag())) hirePk($tokH, (string) $tg['pk']);
                sesCookie($tokRaw, $now + 365 * 86400); $_COOKIE['hiredesk'] = $tokRaw;
                logLine('audit.log', ['at' => $now, 'by' => $own[0]['name'], 'kind' => 'signed in (his own sign-in elsewhere)']);
                $s = ['seen' => $now] + $own[0];
            }
        }
        /* one sign-in for the staff (11 Dec 2026, Matthew: "Make sure the one sign in applies across the board for everyone"): a person
           owner.php links to their OWN account here (ownStaff; Cai, from her Peak app sign-in) gets a session on that account, as their code
           would make: exactly one active account of that name, never an owner, their usual SES_DAYS, their rights per location unchanged */
        elseif (!$s && ownerLib() && function_exists('ownStaff') && ($st = ownStaff(OWNER_APP)) !== null && !isset($st['level'])) {
            $hit = all('SELECT * FROM people WHERE name = ? AND active = 1', [(string) $st['name']]);
            if (count($hit) === 1 && empty($hit[0]['owner'])) {
                $tokRaw = bin2hex(random_bytes(24)); $tokH = hash('sha256', $tokRaw); sesSweep($now);
                q('INSERT INTO sessions (tok, person_id, at, seen) VALUES (?, ?, ?, ?)', [$tokH, $hit[0]['id'], $now, $now]);
                sesCookie($tokRaw, $now + SES_DAYS * 86400); $_COOKIE['hiredesk'] = $tokRaw;
                logLine('audit.log', ['at' => $now, 'by' => $hit[0]['name'], 'kind' => 'signed in (their own sign-in elsewhere)']);
                $s = ['seen' => $now] + $hit[0];
            }
        }
        if (!$s) fail('Signed out.', 401);
        if ((int) $s['seen'] < $now - 3600) {
            q('UPDATE sessions SET seen = ? WHERE tok = ?', [$now, $tokH]);
            if (isMatthew($s) && (int) $s['seen'] < $now - 86400) sesCookie($tokRaw, $now + 365 * 86400);   /* his: a rolling year */
        }
    }
    $me = ['id' => (int) $s['id'], 'name' => (string) $s['name'], 'email' => (string) $s['email'], 'owner' => (bool) $s['owner']]; $ME = $me['name'];
    deskBase(true);
    /* the version picker (17 Dec 2026; was the Demo switch): real = no marker; demo, blank or ada = a marker for this session (with the
       person's name, owner mark and roles, mirrored into that store). Blank and ADA export: the owner and Cai only (mayPickStore). Picking
       Blank or ADA export from the real desk first saves the real desk's setup (setupSnapshot) for them to start from; the real store is
       open in this request anyway, and the other versions never open it. action=demo {on} is kept for the old switch. */
    if ($action === 'demo' || $action === 'store') {
        if (!$isPost) fail('POST required', 405);
        $want = $action === 'demo' ? (!empty($b['on']) ? 'demo' : 'real') : (string) ($b['store'] ?? '');
        if (!isset(STORES[$want])) fail('No such version.');
        if (!mayPickStore($me, $want)) fail('Blank and ADA export are for Matthew and Cai only.', 403);
        $cur = $DM ? $DM['store'] : 'real';
        if ($want !== $cur) {
            if ($want === 'real') demoSessionDrop($tokRaw);
            else {
                if (!$DM && in_array($want, ['blank', 'ada'], true)) setupSnapshot();
                if ($DM) $roles = (array) ($DM['roles'] ?? []); else { $roles = []; foreach (myRoles($me) as $rs) foreach ($rs as $r) if ($r !== 'owner') $roles[$r] = 1; $roles = array_keys($roles); }
                $m = ['email' => $me['email'], 'name' => $me['name'], 'owner' => $me['owner'], 'roles' => $roles, 'at' => $now, 'seen' => $now, 'store' => $want];
                logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'version: ' . $want]);
                demoSessionSave($tokRaw, $m); setMode($want); if (!storeSeeded()) storeFill($want); demoPerson($m, true);
            }
        }
        return ['demo' => $want !== 'real', 'store' => $want];
    }
    if ($action === 'demoreset') {
        if (!$isPost) fail('POST required', 405);
        if (!$DM) fail('Reset is for the Demo, Blank and ADA export versions only.', 403);
        if (!$me['owner'] && !array_filter(myRoles($me), fn($r) => in_array('admin', $r, true))) fail('Admins only.', 403);
        $r = storeFill($DM['store']); demoPerson($DM, true);
        return ['totals' => $r['totals'], 'status' => $r['status'] ?? null, 'import' => $r['import'] ?? null, 'store' => $DM['store']];
    }
    if ($action === 'demosample') {   /* made-up job-board emails, resumes and a CSV for trying intake in demo */
        if (!$DM) fail('Samples are for demo mode only.', 403);
        $S = demoSamples(); $n = (string) ($b['name'] ?? '');
        if ($n === '') return ['samples' => array_map(fn($k, $v) => ['name' => $k, 'mime' => $v[0], 'size' => strlen($v[1])], array_keys($S), $S)];
        if (!isset($S[$n])) fail('No such sample.', 404);
        header('Content-Type: ' . ($S[$n][0] === 'message/rfc822' ? 'text/plain; charset=utf-8' : $S[$n][0])); header('Content-Disposition: attachment; filename="' . $n . '"'); echo $S[$n][1]; exit;
    }
    if (in_array($action, ['list', 'hubnext', 'hubstats', 'calendar', 'next', 'calltiles', 'dash', 'schedules'], true)) { sweep(); schedTick(); }
    if ($action === 'signout') { if ($DM) { demoSessionDrop($tokRaw); setMode('real'); } q('DELETE FROM sessions WHERE tok = ?', [$tokH]); sesCookie('', 1); return []; }
    /* How to use (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"): the guide as a PDF, for
       any signed-in person; it sits in the data folder (hiring-data/howto/, never public; howto/build.sh says how it goes up) */
    if ($action === 'howto') {
        $p = DATA_DIR . '/howto/hiring-desk-how-to.pdf'; if (!is_file($p)) fail('Not found.', 404);
        header_remove('Content-Type'); header('Content-Type: application/pdf'); header('Cache-Control: private, no-store'); header('Content-Disposition: inline; filename="hiring-desk-how-to.pdf"'); header('Content-Length: ' . filesize($p)); readfile($p); exit;
    }
    if ($action === 'me') {
        $locs = []; foreach (myRoles($me) as $lid => $roles) { $l = loc($lid); $locs[] = ['id' => $lid, 'name' => $l['name'], 'slug' => $l['slug'], 'roles' => $roles]; }
        return ['name' => $ME, 'owner' => $me['owner'], 'locations' => $locs, 'build' => HIRE_BUILD, 'statuses' => STATUSES, 'outcomes' => OUTCOMES, 'demo' => isDemo(), 'band' => storeBand(),
            'store' => storeName(), 'stores' => array_values(array_map(fn($k) => ['k' => $k, 'name' => STORES[$k]], array_filter(array_keys(STORES), fn($k) => mayPickStore($me, $k)))),
            'adaImport' => storeName() === 'ada' ? kvGet('ada.import', null) : null,
            'canReset' => isDemo() && ($me['owner'] || (bool) array_filter(myRoles($me), fn($r) => in_array('admin', $r, true)))];
    }
    /* J.A.R.V.I.S. (2026-12-09, Matthew: "Every application should have access to jarvis"): the blue chat, kept in hiring-data/jarvis/ (the
       real store's folder, demo or not; shared/jv-chat/jv-lib.php). Your own conversations; the owner sees everyone's. Everyone but the owner
       is ASK mode for now: J.A.R.V.I.S. answers and passes any change to Matthew (no act path into the desk yet); jv.php hire look shows the
       session counts only, never an applicant's name. */
    if (in_array($action, ['jvlist', 'jvsend', 'jvclose', 'jvfile'], true)) {
        $e = IS_LOCAL ? (string) getenv('JV_LIB') : '';
        require_once ($e !== '' ? $e : (is_file(__DIR__ . '/jv-lib.php') ? __DIR__ . '/jv-lib.php' : dirname(__DIR__, 4) . '/shared/jv-chat/jv-lib.php'));
        umask(0077); jvInit(DATA_DIR . '/jarvis', 'hire');   /* private like the rest of the store */
        $own = $me['owner']; $who = $own ? 'Matthew Sharpe' : $ME;
        if ($action === 'jvfile') { $x = jvServeFile($who, $own, (string) ($_GET['id'] ?? ''), (string) ($_GET['f'] ?? '')); fail((string) $x['error'], (int) $x['code']); }
        if ($action === 'jvlist') return ['admin' => $own, 'tickets' => jvList($who, $own)];
        if (!$isPost) fail('POST required', 405);
        if ($action === 'jvclose') { $x = jvClose($who, $own, (string) ($b['id'] ?? '')); if (isset($x['error'])) fail((string) $x['error'], (int) $x['code']); return []; }
        $roles = []; foreach (myRoles($me) as $rs) foreach ($rs as $r) $roles[$r] = 1;
        $x = jvSend($who, $own, $b, $own ? ['role' => 'owner'] : ['role' => implode(',', array_keys($roles)), 'acct' => isDemo() ? '' : (string) $me['id'], 'mode' => 'ask']);
        if (isset($x['error'])) fail((string) $x['error'], (int) $x['code']);
        unset($x['ok']); return $x;
    }
    /* J.A.R.V.I.S.'s sign-in brief (14 Dec 2026, Matthew: staff go to J.A.R.V.I.S. first; build jv-chips-brief): 1-3 short lines, read only,
       counts only (never an applicant's name), from the locations this sign-in works in and what their roles there let them see: new
       applicants to process and the people on the Call Hub's list now (callers and admins), and today's interviews (anyone who sees the location).
       Nothing waiting: no lines, and the chat says hello as before. */
    if ($action === 'jvbrief') {
        if ($isPost) fail('GET only.', 405);
        $new = 0; $call = 0; $iv = []; $now = time();
        foreach (array_keys(myRoles($me)) as $lid) {
            if (!may($me, $lid, 'view')) continue;
            $tz = tzOf(loc($lid)); $d0 = (new DateTime('today', $tz))->getTimestamp(); $d1 = (new DateTime('tomorrow', $tz))->getTimestamp();
            if (may($me, $lid, 'work')) {
                $new += (int) (one("SELECT COUNT(*) n FROM applicants WHERE loc_id = ? AND status = 'new'", [$lid])['n'] ?? 0);
                $call += (int) (one("SELECT COUNT(*) n FROM applicants WHERE loc_id = ? AND status IN ('" . implode("','", ON_CALL_LIST) . "') AND (next_at IS NULL OR next_at <= ?)", [$lid, $now])['n'] ?? 0);
            }
            foreach (all("SELECT start FROM interviews WHERE loc_id = ? AND status = 'booked' AND start >= ? AND start < ? ORDER BY start", [$lid, max($d0, $now - 3600), $d1]) as $r) $iv[] = [(int) $r['start'], $tz];
        }
        $Ln = []; $Tg = [];
        if ($iv) { usort($iv, fn($x, $y) => $x[0] <=> $y[0]); $n = count($iv); $at = (new DateTime('@' . $iv[0][0]))->setTimezone($iv[0][1])->format('g:i a');
            $Ln[] = ($n === 1 ? '1 interview today' : $n . ' interviews today') . ($n === 1 ? ', at ' : ', the next at ') . $at . '.'; $Tg[] = ($n === 1 ? '1 interview today' : $n . ' interviews today'); }
        if ($new) { $Ln[] = ($new === 1 ? '1 new applicant' : $new . ' new applicants') . ' to process.'; $Tg[] = ($new === 1 ? '1 new applicant' : $new . ' new applicants') . ' to process'; }
        if ($call) { $Ln[] = ($call === 1 ? '1 person' : $call . ' people') . ' on the Call Hub list.'; $Tg[] = ($call === 1 ? '1 person' : $call . ' people') . ' to call'; }
        $rs = []; foreach (myRoles($me) as $x) foreach ($x as $r) $rs[$r] = 1;
        return ['lines' => $Ln, 'tag' => $Ln ? $Tg[0] : '', 'role' => implode(',', array_keys($rs))];
    }
    $L = $b['loc'] ?? null;

    /* ---- reads ---- */
    if ($action === 'loc') {
        $l = loc((int) $L); need($me, (int) $l['id'], 'view'); $st = locSettings($l);
        if (!may($me, (int) $l['id'], 'admin')) unset($st['csvmap']);
        return ['loc' => ['id' => (int) $l['id'], 'name' => $l['name'], 'slug' => $l['slug'], 'settings' => $st, 'admin' => may($me, (int) $l['id'], 'admin'),
            'rounds' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'pos' => (int) $r['pos'], 'active' => (int) $r['active'], 'cfg' => roundCfg($r)], rounds((int) $l['id'], true))]];
    }
    if ($action === 'list') {
        $ids = scope($me, $L); $w = ['loc_id IN (' . inList($ids) . ')']; $a = [];
        $st = (string) ($b['status'] ?? '');
        if ($st === 'due') { $w[] = "status IN ('processed','contacting','noshow','react') AND next_at IS NOT NULL AND next_at <= ?"; $a[] = $now; }
        elseif ($st === 'open') $w[] = "status NOT IN ('removed','left')";
        elseif ($st === 'sequence') $w[] = "status IN ('new','processed','contacting','react')";   /* 9 Dec: due today (or late) in the call-list sequence; filtered below */
        elseif ($st === 'stagnant') {   /* open people with no activity in N days (the location's setting; the smallest when several) */
            $days = min(array_map(fn($l) => max(1, (int) locSettings(loc($l))['stagnantDays']), $ids));
            $w[] = "status IN ('new','processed','contacting','react','booked','showed','noshow') AND updated <= ?"; $a[] = $now - $days * 86400; }
        elseif (isset(STATUSES[$st])) { $w[] = 'status = ?'; $a[] = $st; }
        elseif (str_starts_with($st, 'c:') && isset(CALL_TILES[substr($st, 2)])) {   /* 9 Dec: Cai's Call Hub tiles (New / Open, No answer, LM1-3, On hold, Came off hold) */
            $k = substr($st, 2); $w[] = 'id IN (' . inList(array_keys(array_filter(callStates($ids), fn($v) => $v === $k))) . ')'; }
        else $w[] = "status <> 'removed'";
        foreach (['source', 'job', 'owner'] as $k) if (($b[$k] ?? '') !== '') { $w[] = "$k = ?"; $a[] = (string) $b[$k]; }
        if ((int) ($b['minRating'] ?? 0) > 0) { $w[] = 'rating >= ?'; $a[] = min(5, (int) $b['minRating']); }
        if (($b['ids'] ?? '') !== '') { $w = ['loc_id IN (' . inList($ids) . ')', 'id IN (' . inList(array_map('intval', explode(',', (string) $b['ids']))) . ')']; $a = []; }
        $qq = trim((string) ($b['q'] ?? ''));
        if ($qq !== '') { [$qw, $qa] = searchWhere($qq); $w[] = $qw; array_push($a, ...$qa); }
        $order = ($b['sort'] ?? '') === 'rating' ? 'rating IS NULL, rating DESC, applied_at DESC' : (($b['sort'] ?? '') === 'idle' ? 'updated ASC' : 'applied_at DESC');
        $rows = all('SELECT id, loc_id, name, phone, email, job, source, source_detail, status, round_id, owner, next_at, tries, applied_at, removed_reason, rating, qnote, hold_until, updated, vetted_by, hold_note, hold_note_at, tags FROM applicants WHERE ' . implode(' AND ', $w) . ' ORDER BY ' . $order . ' LIMIT 500', $a);
        /* 9 Dec 2026: where each one is in the call-list sequence (step and day) */
        $LC = []; foreach ($rows as &$r) { $LC[$r['loc_id']] ??= loc((int) $r['loc_id']); $full = one('SELECT * FROM applicants WHERE id = ?', [$r['id']]); $r['seq'] = $full ? cadInfo($full, $LC[$r['loc_id']], $now) : null; } unset($r);
        if ($st === 'sequence') $rows = array_values(array_filter($rows, fn($r) => $r['seq'] && $r['seq']['when'] !== 'ahead'));
        return ['rows' => $rows];
    }
    if ($action === 'applicant') { $a = needApp($me, (int) ($b['id'] ?? 0), 'view'); return ['a' => detail($a, $me)]; }
    if ($action === 'file') {
        /* a resume still in a batch (no applicant yet) is for the people who work the queue (admins, callers) */
        $f = one('SELECT * FROM files WHERE id = ?', [(int) ($b['fid'] ?? 0)]); if (!$f) fail('No such file.', 404); need($me, (int) $f['loc_id'], $f['app_id'] === null ? 'work' : 'view');
        $p = dataDir() . '/files/' . (int) $f['loc_id'] . '/' . basename($f['stored']); if (!is_file($p)) fail('The file is missing.', 404);
        $inline = ($b['inline'] ?? '') === '1' && in_array($f['mime'], ['application/pdf', 'image/png', 'text/plain'], true);
        header('Content-Type: ' . $f['mime'] . ($f['mime'] === 'text/plain' ? '; charset=utf-8' : '')); header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . '; filename="' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $f['name']) . '"');
        header('Content-Length: ' . filesize($p)); readfile($p); exit;
    }
    if ($action === 'next') {   /* processing: the newest New first (Cai, 9 Dec; order=old for the oldest first), with a search */
        $ids = scope($me, $L, 'work'); $skip = array_map('intval', array_filter(explode(',', (string) ($b['skip'] ?? ''))));
        $ord = ($b['order'] ?? '') === 'old' ? 'applied_at, id' : 'applied_at DESC, id DESC';
        $w = ['loc_id IN (' . inList($ids) . ')', "status = 'new'"]; $wa = []; $qq = trim((string) ($b['q'] ?? ''));
        if ($qq !== '') { [$qw, $qa] = searchWhere($qq); $w[] = $qw; $wa = $qa; }
        $pick = (int) ($b['id'] ?? 0);
        $a = $pick ? one('SELECT * FROM applicants WHERE id = ? AND ' . implode(' AND ', $w), [$pick, ...$wa]) : null;
        $a ??= one('SELECT * FROM applicants WHERE ' . implode(' AND ', $w) . ($skip ? ' AND id NOT IN (' . inList($skip) . ')' : '') . " ORDER BY $ord LIMIT 1", $wa);
        $out = ['a' => $a ? detail($a, $me) : null, 'left' => (int) val("SELECT COUNT(*) FROM applicants WHERE loc_id IN (" . inList($ids) . ") AND status = 'new'")];
        if ($qq !== '') {   /* the matches among the new ones, and anyone else on the desk who matches (already processed or removed) */
            $out['matches'] = all('SELECT id, name, phone, email, job, source, city, applied_at FROM applicants WHERE ' . implode(' AND ', $w) . " ORDER BY $ord LIMIT 50", $wa);
            $out['matchN'] = (int) val('SELECT COUNT(*) FROM applicants WHERE ' . implode(' AND ', $w), $wa);
            $out['others'] = all('SELECT id, name, phone, email, job, status, applied_at FROM applicants WHERE loc_id IN (' . inList(scope($me, $L)) . ") AND status <> 'new' AND $qw ORDER BY applied_at DESC LIMIT 20", $qa);
        }
        return $out;
    }
    /* 10 Dec 2026 (Cai): the Dashboard (dash.php), one location at a time */
    if ($action === 'dash') { $lid = (int) $L; need($me, $lid, 'view'); return ['dash' => dashboard($lid, (string) ($b['range'] ?? 'today'), $now)]; }
    /* the message scheduler (dash.php): admins; the email switch is Matthew's (the owner's) only */
    if ($action === 'schedules') {
        $lid = (int) $L; need($me, $lid, 'admin');
        return ['schedules' => array_map(fn($r) => schedOut($r, $now), all('SELECT * FROM schedules WHERE loc_id = ? AND active >= 0 ORDER BY id', [$lid])), 'emailOn' => schedEmailOn($lid), 'canSwitch' => $me['owner'],
            'who' => SCHED_WHO, 'days' => SCHED_DAYS, 'tiles' => CALL_TILES, 'tz' => tzOf(loc($lid))->getName()];
    }
    if ($action === 'schedruns') {
        $row = one('SELECT * FROM schedules WHERE id = ?', [(int) ($b['id'] ?? 0)]); if (!$row) fail('No such schedule.', 404); need($me, (int) $row['loc_id'], 'admin');
        return ['runs' => array_map(fn($r) => ['at' => (int) $r['at'], 'day' => $r['day'], 'mode' => $r['mode'], 'n' => (int) $r['n'], 'items' => json_decode($r['items'], true) ?: []], all('SELECT * FROM schedruns WHERE sched_id = ? ORDER BY id DESC LIMIT 20', [$row['id']]))];
    }
    if ($action === 'schedpreview') {   /* who it would go to right now (nothing kept, nothing written); a saved one by id, or the settings being edited */
        $lid = (int) $L; need($me, $lid, 'admin');
        $row = !empty($b['id']) ? one('SELECT * FROM schedules WHERE id = ? AND loc_id = ?', [(int) $b['id'], $lid]) : ['id' => 0, 'loc_id' => $lid, 'name' => oneLine($b['name'] ?? 'Preview', 80), 'cfg' => jenc(schedClean($lid, (array) ($b['cfg'] ?? []))), 'last_day' => ''];
        if (!$row) fail('No such schedule.', 404);
        return ['preview' => schedRun($row, $now, $ME, false)];
    }
    if ($action === 'calltiles') {   /* 14 Dec (Cai: Process merged into the Call Hub): newN = the "New to process" tile */
        $ids = scope($me, $L); return ['tiles' => callTiles($ids), 'names' => CALL_TILES, 'newN' => (int) val("SELECT COUNT(*) FROM applicants WHERE loc_id IN (" . inList($ids) . ") AND status = 'new'")];
    }
    if ($action === 'hubnext') { $ids = scope($me, $L, 'work'); $n = hubQueue($ids, array_map('intval', array_filter(explode(',', (string) ($b['skip'] ?? ''))))); return ['a' => $n['first'] ? detail(app($n['first']), $me) : null, 'why' => $n['why'], 'waiting' => $n['count']]; }
    if ($action === 'hubstats') { $ids = scope($me, $L, 'work'); return ['stats' => hubStats($ids, ($b['mine'] ?? '') === '1' ? $ME : '')]; }
    if ($action === 'slots') {
        $r = one('SELECT * FROM rounds WHERE id = ?', [(int) ($b['round'] ?? 0)]); if (!$r) fail('No such round.', 404); need($me, (int) $r['loc_id'], 'mark');
        $rl = loc((int) $r['loc_id']);
        return ['slots' => slotsFor($r, $rl, min(60, max(1, (int) ($b['days'] ?? 14)))), 'formats' => fmtList((int) $r['loc_id'], (int) $r['id']), 'fmtDefault' => fmtDefault($rl, (int) $r['id'])];
    }
    if ($action === 'calendar') {
        $ids = scope($me, $L, 'mark'); $from = (int) ($b['from'] ?? $now); $to = (int) ($b['to'] ?? $from + 7 * 86400);
        $ivs = all('SELECT i.*, a.name, a.phone, a.email, a.job, a.status AS app_status, r.name AS round_name FROM interviews i JOIN applicants a ON a.id = i.app_id JOIN rounds r ON r.id = i.round_id WHERE i.loc_id IN (' . inList($ids) . ') AND i.start >= ? AND i.start < ? ORDER BY i.start, a.name', [$from, $to]);
        $slots = [];
        foreach ($ids as $lid) { $l = loc($lid); foreach (rounds($lid) as $r) { if (($b['round'] ?? '') !== '' && (int) $b['round'] !== (int) $r['id']) continue; foreach (slotsFor($r, $l, (int) ceil(($to - $from) / 86400) + 1, $from) as $sl) if ($sl['start'] < $to) $slots[] = $sl + ['round_id' => (int) $r['id'], 'round_name' => $r['name'], 'loc_id' => $lid]; } }
        return ['interviews' => $ivs, 'slots' => $slots];
    }
    if ($action === 'hired') {
        $ids = scope($me, $L);
        $rows = all("SELECT id, loc_id, name, job, source, source_detail, hired_at, left_at, left_reason, status, booked_by, hire_role, start_date, onboard_by FROM applicants WHERE loc_id IN (" . inList($ids) . ") AND hired_at IS NOT NULL ORDER BY hired_at DESC");
        foreach ($rows as &$r) $r['rounds'] = all("SELECT r.name, i.start, i.status FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.app_id = ? ORDER BY i.start", [$r['id']]);
        return ['rows' => $rows];
    }
    if ($action === 'templates') { $lid = (int) $L; need($me, $lid, 'view'); return ['templates' => all('SELECT tkey, name, subject, body, text, text_on FROM templates WHERE loc_id = ? ORDER BY tkey', [$lid])]; }
    if ($action === 'report') { $ids = scope($me, $L, 'admin'); $r = report($ids, (string) ($b['kind'] ?? 'show'), $b); if (($b['csv'] ?? '') === '1') csvOut($r, filePrefix() . 'hiring-' . preg_replace('/[^a-z]/', '', (string) ($b['kind'] ?? 'report')) . '.csv'); return ['report' => $r]; }
    if ($action === 'team') {
        $lid = (int) $L; need($me, $lid, 'admin');
        $rows = all('SELECT p.id, p.name, p.email, p.owner, p.active, GROUP_CONCAT(r.role) AS roles FROM people p LEFT JOIN roles r ON r.person_id = p.id AND r.loc_id = ? GROUP BY p.id ORDER BY p.name', [$lid]);
        if (!$me['owner']) $rows = array_values(array_filter($rows, fn($r) => $r['roles'] !== null || (int) $r['owner'] === 1));
        return ['people' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'email' => $r['email'], 'owner' => (int) $r['owner'], 'active' => (int) $r['active'], 'roles' => $r['roles'] ? explode(',', $r['roles']) : []], $rows)];
    }
    if ($action === 'maillist') { $lid = (int) $L; need($me, $lid, 'work'); return ['mail' => array_map(fn($m) => ['id' => (int) $m['id'], 'at' => (int) $m['at'], 'status' => $m['status'], 'app_id' => $m['app_id'], 'parsed' => json_decode($m['parsed'], true)], all("SELECT * FROM mailin WHERE loc_id = ? ORDER BY id DESC LIMIT 100", [$lid]))]; }
    if ($action === 'export') { $lid = (int) $L; need($me, $lid, 'admin'); exportZip($lid, $ME); }
    if ($action === 'spend') { $lid = (int) $L; need($me, $lid, 'admin'); return ['spend' => all('SELECT month, source, amount FROM spend WHERE loc_id = ? ORDER BY month DESC, source', [$lid])]; }
    /* ---- resume batches (9 Dec 2026): admins and callers of the location ---- */
    if ($action === 'rqbatches') { $lid = (int) $L; need($me, $lid, 'work'); rqReadPending(1.5, $lid); return ['batches' => rqBatches($lid), 'open' => (int) val("SELECT COUNT(*) FROM rqueue WHERE loc_id = ? AND status = 'open'", [$lid]), 'max' => RQ_MAX_BATCH, 'maxMB' => RQ_MAX_FILE / 1048576]; }
    if ($action === 'rqlist') {
        $lid = (int) $L; need($me, $lid, 'work'); $v = in_array($b['view'] ?? '', ['open', 'removed', 'saved'], true) ? $b['view'] : 'open'; $bid = (int) ($b['batch'] ?? 0);
        $rows = all('SELECT * FROM rqueue WHERE loc_id = ? AND status = ?' . ($bid ? ' AND batch_id = ' . $bid : '') . ' ORDER BY ' . ($v === 'open' ? 'id' : 'updated DESC, id DESC') . ' LIMIT 2000', [$lid, $v]);
        return ['rows' => array_map(fn($r) => rqOut($r), $rows)];
    }
    if ($action === 'rqitem') {
        $r = rqItem((int) ($b['id'] ?? 0)); need($me, (int) $r['loc_id'], 'work');
        if (in_array($r['readst'], ['wait', 'reading'], true)) { rqReadOne((int) $r['id']); $r = rqItem((int) $r['id']); }   /* not read yet: read it now */
        return ['item' => rqOut($r, true)];
    }
    /* 1 Jan 2027 (Cai: "a qr code linked to the calendar for candidates to check in with like we do for ada"): the check-in link and
       poster (admins; made the first time an admin looks), its reset, and today's arrivals (the Call Hub) */
    if ($action === 'checkin') { $lid = (int) $L; need($me, $lid, 'admin'); return ['checkin' => tx(fn() => ciGet(loc($lid), $ME))]; }
    if ($action === 'arrivals') { $ids = scope($me, $L, 'view'); return ['arrivals' => ciArrivals($ids, $now)]; }
    /* addition 8: my private calendar feed (only whether it is on; the address is shown once, when made) */
    if ($action === 'alerts') return alertsFor($me);
    if ($action === 'feed') { $p = one('SELECT feed_hash, feed_at FROM people WHERE id = ?', [$me['id']]); return ['on' => $p['feed_hash'] !== '', 'at' => $p['feed_at'] === null ? null : (int) $p['feed_at']]; }
    /* addition 4: who a resend would reach (a preview; nothing written) */
    if ($action === 'resendplan') { [$r, $day] = resendArgs($me, $b); return resendRun($r, $day, $ME, false); }

    if (!$isPost) fail('POST required', 405);
    /* ---- intake ---- */
    if ($action === 'add') {
        $lid = (int) $L; need($me, $lid, 'work'); $l = loc($lid); $f = appFields($b, $l); $noEmail = !empty($b['noEmail']);
        if ($f['source'] === '') $f['source'] = 'Other';
        if ($noEmail) $f['email'] = '';   /* addition 6: "No email" ticked, the email stays empty on purpose */
        return tx(function () use ($lid, $f, $ME, $b, $noEmail) {
            $r = intakeSave($lid, $f, $ME, 'by hand', (string) ($b['dupChoice'] ?? ''), (int) ($b['mergeInto'] ?? 0), [], null, $noEmail);
            return $r;
        });
    }
    if ($action === 'resumes') {   /* one applicant per file, from the resume read */
        $lid = (int) $L; need($me, $lid, 'work'); $l = loc($lid); $res = []; $F = $_FILES['files'] ?? null; $choice = in_array($b['dupChoice'] ?? '', ['merge', 'keep', 'skip'], true) ? $b['dupChoice'] : 'merge';
        if (!$F || !is_array($F['name'])) fail('No files.');
        foreach ($F['name'] as $i => $name) {
            $err = $F['error'][$i] !== UPLOAD_ERR_OK ? 'The upload failed.' : fileCheck((string) $name, (string) $F['tmp_name'][$i], (int) $F['size'][$i]);
            if ($err !== '') { $res[] = ['file' => $name, 'error' => $err]; continue; }
            $res[] = ['file' => $name] + tx(function () use ($lid, $l, $name, $F, $i, $ME, $b, $choice) {
                $text = resumeText((string) $F['tmp_name'][$i], strtolower(pathinfo((string) $name, PATHINFO_EXTENSION))); $c = textContacts($text);
                $f = ['name' => $c['name'] !== '' ? $c['name'] : oneLine(pathinfo((string) $name, PATHINFO_FILENAME), 80), 'phone' => $c['phone'], 'email' => $c['email'], 'job' => oneLine($b['job'] ?? '', 80),
                    'source' => oneLine(($b['source'] ?? '') ?: 'Other', 60), 'source_detail' => oneLine($b['source_detail'] ?? '', 120), 'city' => $c['city'], 'zip' => $c['zip'], 'rawPhone' => ''];
                $r = intakeSave($lid, $f, $ME, 'resume upload', $choice);
                if ($r['saved']) resumeAttach(app($r['id']), (string) $name, (string) $F['tmp_name'][$i], $ME);
                return $r;
            });
        }
        return ['results' => $res];
    }
    if ($action === 'attach') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); $F = $_FILES['file'] ?? null; if (!$F || $F['error'] !== UPLOAD_ERR_OK) fail('No file.');
        $err = fileCheck((string) $F['name'], (string) $F['tmp_name'], (int) $F['size']); if ($err !== '') fail($err);
        $a = tx(fn() => resumeAttach($a, (string) $F['name'], (string) $F['tmp_name'], $ME)); return ['a' => detail($a, $me)];
    }
    /* ---- resume batches (9 Dec 2026) ---- */
    if ($action === 'rqbatch') { $lid = (int) $L; need($me, $lid, 'work'); return ['id' => rqBatchCreate($lid, $b, $ME)]; }
    if ($action === 'rqupload') {   /* files into a batch (the page sends them a few at a time); read in the background after the answer */
        $bt = rqBatch((int) ($b['batch'] ?? 0)); need($me, (int) $bt['loc_id'], 'work'); $F = $_FILES['files'] ?? null; $res = [];
        if (!$F || !is_array($F['name'])) fail('No files.');
        foreach ($F['name'] as $i => $name) {
            $err = $F['error'][$i] !== UPLOAD_ERR_OK ? ($F['error'][$i] === UPLOAD_ERR_INI_SIZE || $F['error'][$i] === UPLOAD_ERR_FORM_SIZE ? 'Files up to 5 MB.' : 'The upload failed.') : rqFileCheck((string) $name, (string) $F['tmp_name'][$i], (int) $F['size'][$i]);
            if ($err !== '') { $res[] = ['file' => (string) $name, 'error' => $err]; continue; }
            try { $res[] = ['file' => (string) $name, 'id' => rqAddFile($bt, (string) $name, (string) $F['tmp_name'][$i], $ME)]; } catch (HireFail $e) { $res[] = ['file' => (string) $name, 'error' => $e->getMessage()]; }
        }
        $GLOBALS['HIRE_AFTER'] = fn() => rqReadPending(240, (int) $bt['loc_id']);
        return ['results' => $res];
    }
    if ($action === 'rqedit') { $r = rqItem((int) ($b['id'] ?? 0)); need($me, (int) $r['loc_id'], 'work'); return ['item' => rqOut(tx(fn() => rqEdit($r, (array) ($b['fields'] ?? []), $ME)), true)]; }
    if ($action === 'rqsave') {   /* Save to the call list (edits first, then the desk's intake with the duplicate check) */
        $r = rqItem((int) ($b['id'] ?? 0)); need($me, (int) $r['loc_id'], 'work'); $choice = in_array($b['dupChoice'] ?? '', ['merge', 'keep', 'skip'], true) ? $b['dupChoice'] : '';
        return tx(function () use ($r, $b, $ME, $choice) { $r = rqEdit($r, (array) ($b['fields'] ?? []), $ME); return rqSave($r, $choice, (int) ($b['mergeInto'] ?? 0), $ME); });
    }
    if ($action === 'rqremove') {
        $r = rqItem((int) ($b['id'] ?? 0)); need($me, (int) $r['loc_id'], 'work'); $reason = oneLine($b['reason'] ?? '', 80);
        if (!in_array($reason, (array) locSettings(loc((int) $r['loc_id']))['removal'], true)) fail('Pick a reason from the list.');
        if ($r['status'] !== 'open') fail('That resume is not in the queue.');
        tx(function () use ($r, $b, $ME, $reason) { $r = rqEdit($r, (array) ($b['fields'] ?? []), $ME); rqRemoveSet($r, $reason, oneLine($b['note'] ?? '', 300), $ME); });
        return ['item' => rqOut(rqItem((int) $r['id']))];
    }
    if ($action === 'rqrestore') {
        $r = rqItem((int) ($b['id'] ?? 0)); need($me, (int) $r['loc_id'], 'work'); if ($r['status'] !== 'removed') fail('Not removed.');
        tx(function () use ($r, $ME) { q("UPDATE rqueue SET status = 'open', removed_reason = '', removed_note = '', removed_by = '', removed_at = NULL, updated = ? WHERE id = ?", [time(), $r['id']]);
            logLine('audit.log', ['at' => time(), 'by' => $ME, 'kind' => 'resume restored', 'loc' => (int) $r['loc_id'], 'resume' => (int) $r['id']]); });
        return ['item' => rqOut(rqItem((int) $r['id']))];
    }
    if ($action === 'rqdedupe') { $lid = (int) $L; need($me, $lid, 'work'); return rqDedupe($lid, (int) ($b['batch'] ?? 0), !empty($b['go']), $ME); }
    if ($action === 'mailtest') { $lid = (int) $L; need($me, $lid, 'admin'); return ['parsed' => emlParse((string) ($b['raw'] ?? ''), loc($lid))]; }
    if ($action === 'mailin') { $lid = (int) $L; need($me, $lid, 'admin'); return mailIntake($lid, (string) ($b['raw'] ?? ''), $ME, in_array($b['dupChoice'] ?? '', ['merge', 'keep', 'skip'], true) ? $b['dupChoice'] : 'merge'); }
    if ($action === 'mailfix') {
        $m = one('SELECT * FROM mailin WHERE id = ?', [(int) ($b['mail'] ?? 0)]); if (!$m) fail('No such email.', 404); need($me, (int) $m['loc_id'], 'work');
        if ($m['status'] !== 'needs fix') fail('That one is already in.');
        $p = json_decode($m['parsed'], true); $f = appFields(($b['fields'] ?? []) + $p['fields'], loc((int) $m['loc_id'])); if ($f['source'] === '') $f['source'] = 'Other';
        if ($f['name'] === '' || ($f['phone'] === '' && $f['email'] === '')) fail('A name and a phone or email are needed.');
        return tx(function () use ($m, $f, $ME, $b) { $r = intakeSave((int) $m['loc_id'], $f, $ME, 'job-board email (fixed)', (string) ($b['dupChoice'] ?? ''), (int) ($b['mergeInto'] ?? 0));
            if ($r['saved'] || !empty($r['skipped'])) q('UPDATE mailin SET status = ?, app_id = ? WHERE id = ?', [$r['saved'] ? 'done' : 'skipped (duplicate)', $r['id'] ?? null, $m['id']]); return $r; });
    }
    if ($action === 'csvpreview' || $action === 'csvimport') {
        $lid = (int) $L; need($me, $lid, 'admin'); $l = loc($lid);
        $rows = csvRows((string) ($b['csv'] ?? '')); if (count($rows) < 2) fail('The file needs a header row and at least one row.');
        $head = array_map(fn($h) => oneLine($h, 80), $rows[0]); $map = is_array($b['map'] ?? null) ? $b['map'] : (locSettings($l)['csvmap'] ?: csvGuess($head));
        $map = array_filter(array_map('intval', array_intersect_key($map, array_flip(CSV_FIELDS))), fn($v) => $v >= 0);
        if ($action === 'csvpreview') {
            $prev = []; foreach (array_slice($rows, 1, 20) as $r) { $f = csvMapRow($r, $map, $l); $prev[] = ['fields' => $f, 'dup' => dupFind($lid, $f)]; }
            return ['head' => $head, 'map' => $map, 'fields' => CSV_FIELDS, 'preview' => $prev, 'total' => count($rows) - 1];
        }
        $choice = in_array($b['dupChoice'] ?? '', ['merge', 'keep', 'skip'], true) ? $b['dupChoice'] : 'skip';
        return tx(function () use ($rows, $map, $l, $lid, $ME, $choice, $b) {
            if (!empty($b['saveMap'])) { $s = locSettings($l); $s['csvmap'] = $map; q('UPDATE locations SET settings = ? WHERE id = ?', [jenc($s), $lid]); }
            $n = ['added' => 0, 'merged' => 0, 'skipped' => 0, 'empty' => 0];
            foreach (array_slice($rows, 1) as $r) {
                $f = csvMapRow($r, $map, $l); $at = $f['_at'] ?? null; unset($f['_at']); $notes = $f['_notes'] ?? ''; unset($f['_notes']);
                $res = intakeSave($lid, $f, $ME, 'CSV import', $choice, 0, [], $at);
                if (!empty($res['error'])) $n['empty']++; elseif (!$res['saved']) $n['skipped']++; elseif (!empty($res['merged'])) $n['merged']++; else { $n['added']++; if ($notes !== '') q('UPDATE applicants SET notes = ? WHERE id = ?', [$notes, $res['id']]); }
            }
            logLine('audit.log', ['at' => time(), 'by' => $ME, 'kind' => 'csv import', 'loc' => $lid] + $n);
            return ['counts' => $n];
        });
    }

    /* ---- processing and the applicant ---- */
    if (in_array($action, ['process', 'edit'], true)) {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work');
        return tx(function () use ($a, $b, $ME, $action, $now, $me) {
            $f = appFields(($b['fields'] ?? []) + $a, loc((int) $a['loc_id'])); unset($f['rawPhone']); $set = []; $chg = [];
            foreach ($f as $k => $v) if ((string) $a[$k] !== $v) { $set[$k] = $v; $chg[] = $k; }
            if (array_key_exists('notes', $b['fields'] ?? [])) { $n = clean($b['fields']['notes'], 4000); if ($n !== $a['notes']) { $set['notes'] = $n; $chg[] = 'notes'; } }
            if (array_key_exists('owner', $b['fields'] ?? [])) { $o = oneLine($b['fields']['owner'], 80); if ($o !== $a['owner']) { $set['owner'] = $o; $chg[] = 'owner'; } }
            /* addition 3: who vetted them on the phone (processing defaults it to the person processing) */
            $vb = array_key_exists('vetted_by', $b['fields'] ?? []) ? oneLine($b['fields']['vetted_by'], 80) : null;
            if ($action === 'process' && ($vb ?? '') === '' && $a['vetted_by'] === '') $vb = $ME;
            if ($vb !== null && $vb !== $a['vetted_by']) { $set['vetted_by'] = $vb; $chg[] = 'vetted by'; }
            /* addition 6: "No email" */
            if (array_key_exists('no_email', $b['fields'] ?? [])) { $ne = !empty($b['fields']['no_email']) ? 1 : 0; if ($ne && ($set['email'] ?? $a['email']) !== '') $ne = 0; if ($ne !== (int) $a['no_email']) { $set['no_email'] = $ne; $chg[] = 'no email'; } }
            if (($set['email'] ?? '') !== '' && (int) $a['no_email']) $set['no_email'] = 0;
            if ($action === 'process') { if ($a['status'] !== 'new') fail('That one was already processed.'); $set['status'] = 'processed'; $set['processed_at'] = $now; }
            if (!$set) return ['a' => detail($a, $me)];
            return ['a' => detail(appSet((int) $a['id'], $set, $ME, $action === 'process' ? 'processed' : 'edited', $chg ? ['changed' => $chg] : []), $me)];
        });
    }
    if ($action === 'dupresolve') {   /* on the processing screen: Merge into the match, Keep both, or Skip (removed as a duplicate) */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); $how = (string) ($b['how'] ?? '');
        return tx(function () use ($a, $b, $ME, $how, $me) {
            if ($how === 'keep') { $x = extra($a); $x['dupKept'] = time(); return ['a' => detail(appSet((int) $a['id'], ['extra' => jenc($x)], $ME, 'kept as separate'), $me)]; }
            if ($how === 'skip' || $how === 'merge') {
                $into = (int) ($b['into'] ?? 0);
                if ($how === 'merge') { $o = app($into); if ((int) $o['loc_id'] !== (int) $a['loc_id'] || $into === (int) $a['id']) fail('Pick a match in the same location.'); appMergeInto($into, array_intersect_key($a, array_flip(['name', 'phone', 'email', 'job', 'source', 'source_detail', 'city', 'zip'])), $ME, 'merged from #' . $a['id']);
                    q('UPDATE files SET app_id = ? WHERE app_id = ?', [$into, $a['id']]); }
                appSet((int) $a['id'], ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => $how === 'merge' ? 'Duplicate (merged into #' . $into . ')' : 'Duplicate'], $ME, 'removed', ['reason' => 'Duplicate']);
                return ['into' => $how === 'merge' ? $into : null];
            }
            fail('Merge, keep or skip.');
        });
    }
    if ($action === 'pick') {   /* the resume's email or phone instead of the application's */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); $w = (string) ($b['which'] ?? ''); if (!in_array($w, ['email', 'phone'], true)) fail('Email or phone.');
        $x = extra($a); $k = $w === 'email' ? 'resumeEmail' : 'resumePhone'; if (empty($x[$k])) fail('Nothing to pick.');
        $old = $a[$w]; $x[$w === 'email' ? 'altEmail' : 'altPhone'] = $old; $new = $x[$k]; unset($x[$k]);
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], [$w => $new, 'extra' => jenc($x)], $ME, 'picked ' . $w, ['from' => 'resume'])), $me)];
    }
    if ($action === 'remove') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); $reason = oneLine($b['reason'] ?? '', 80);
        if (!in_array($reason, (array) locSettings(loc((int) $a['loc_id']))['removal'], true)) fail('Pick a reason from the list.');
        if ($a['status'] === 'removed') fail('Already removed.');
        $note = oneLine($b['note'] ?? '', 300);
        $set = ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => $reason, 'next_at' => null, 'hold_until' => null] + ($reason === OPT_OUT_REASON ? ['opted_out' => 1] : []);
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], $set, $ME, 'removed', ['reason' => $reason] + ($note !== '' ? ['note' => $note] : []))), $me)];
    }
    if ($action === 'restore') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); if ($a['status'] !== 'removed') fail('Not removed.');
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], ['status' => $a['prev_status'] !== '' ? $a['prev_status'] : 'new', 'removed_reason' => '', 'prev_status' => ''], $ME, 'brought back')), $me)];
    }
    if ($action === 'note') { $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); $n = clean($b['note'] ?? '', 2000); if ($n === '') fail('Write a note.'); tx(fn() => hist($a, $ME, 'note', ['note' => $n])); return ['a' => detail(app((int) $a['id']), $me)]; }
    if ($action === 'send') {   /* a free template by hand: written to the outbox, never sent in phase 1 */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); $k = (string) ($b['tkey'] ?? ''); if (!preg_match('/^free:/', $k)) fail('Pick one of the free templates.');
        $n = tx(function () use ($a, $k, $ME) { $n = queueMsg($a, $k, $ME); hist($a, $ME, 'message queued', ['template' => $k]); return $n; }); return ['queued' => $n, 'a' => detail(app((int) $a['id']), $me)];
    }

    /* ---- Call Hub ---- */
    if ($action === 'call') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); $o = (string) ($b['outcome'] ?? '');
        if (!isset(OUTCOMES[$o]) || $o === 'booked') fail('Pick an outcome (Booked goes through the booking panel).');
        if ($o === 'link' && !empty($a['opted_out'])) fail('They opted out of contact.');
        if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Not on the call list.');
        return tx(function () use ($a, $o, $b, $ME, $now, $me) { callOutcome($a, $o, $ME, $now, $b); return ['a' => detail(app((int) $a['id']), $me)]; });
    }
    if ($action === 'book') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark');
        return tx(function () use ($a, $b, $ME, $now, $me) { $iv = bookSlot($a, (int) ($b['round'] ?? 0), (int) ($b['start'] ?? 0), $ME, $now, !empty($b['fromCall']), false, array_key_exists('format', $b) ? (string) $b['format'] : null); return ['iv' => (int) $iv['id'], 'a' => detail(app((int) $a['id']), $me)]; });
    }
    if ($action === 'mark') {
        $iv = one('SELECT * FROM interviews WHERE id = ?', [(int) ($b['iv'] ?? 0)]); if (!$iv) fail('No such interview.', 404); need($me, (int) $iv['loc_id'], 'mark');
        return tx(function () use ($iv, $b, $ME, $now, $me) { markIv($iv, (string) ($b['status'] ?? ''), oneLine($b['note'] ?? '', 500), $ME, $now, isset($b['done_by']) ? oneLine($b['done_by'], 120) : null); return ['a' => detail(app((int) $iv['app_id']), $me)]; });
    }
    if ($action === 'hire') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); if (in_array($a['status'], ['removed', 'hired'], true)) fail('Not now.');
        $d = hireDetails($a, $b, $ME);
        return ['a' => detail(tx(function () use ($a, $ME, $now, $d) { $a2 = appSet((int) $a['id'], ['status' => 'hired', 'hired_at' => $now, 'left_at' => null, 'left_reason' => '', 'next_at' => null, 'hold_until' => null] + $d, $ME, 'brought on board', array_filter(['role' => $d['hire_role'], 'start' => $d['start_date'], 'by' => $d['onboard_by']])); queueMsg($a2, 'onboard', $ME); return $a2; }), $me)];
    }
    if ($action === 'hiredit') {   /* addition 5: role, start date, brought on by, after the fact */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); if ($a['hired_at'] === null) fail('Only someone brought on board.');
        $d = hireDetails($a, $b, $ME);
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], $d, $ME, 'on-board details', array_filter(['role' => $d['hire_role'], 'start' => $d['start_date'], 'by' => $d['onboard_by']]))), $me)];
    }
    if ($action === 'left') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); if ($a['status'] !== 'hired') fail('Only someone brought on board can leave.');
        $d = (string) ($b['date'] ?? ''); $tz = tzOf(loc((int) $a['loc_id'])); $dt = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? DateTimeImmutable::createFromFormat('!Y-m-d', $d, $tz) : false; if (!$dt) fail('The date they left.');
        $ts = $dt->setTime(12, 0)->getTimestamp(); if ($ts < (int) $a['hired_at'] - 86400) fail('That is before they started.');
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], ['status' => 'left', 'left_at' => $ts, 'left_reason' => oneLine($b['reason'] ?? '', 200)], $ME, 'left', ['date' => $d, 'reason' => oneLine($b['reason'] ?? '', 200)])), $me)];
    }
    if ($action === 'rejoin') { $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); if ($a['status'] !== 'left') fail('Not marked left.'); return ['a' => detail(tx(fn() => appSet((int) $a['id'], ['status' => 'hired', 'left_at' => null, 'left_reason' => ''], $ME, 'back on board')), $me)]; }

    /* ---- templates ---- */
    if ($action === 'tplsave') {
        $lid = (int) $L; need($me, $lid, 'admin'); $k = (string) ($b['tkey'] ?? '');
        if ($k === 'new') { $k = 'free:' . slugify((string) ($b['name'] ?? 'message')); }
        if (!preg_match('/^(lm1|lm2|noshow|rescheduled|onboard|cancelled|bookinglink|reactivation|missedcall|outreach|questionnaire|cad:[a-z0-9-]+|(booked|reminder):\d+(:(virtual|phone))?|free:[a-z0-9-]+)$/', $k)) fail('Unknown template.');
        /* 17 Dec 2026: a virtual / phone version belongs to a round of this location that already has its in-person one */
        if (preg_match('/^(booked|reminder):(\d+):/', $k, $vm) && !val('SELECT 1 FROM templates WHERE loc_id = ? AND tkey = ?', [$lid, $vm[1] . ':' . $vm[2]])) fail('No such round here.');
        /* 11 Dec 2026 (Cai): textOn, the template's own text on/off; left out, it stays as it was (a new template starts on) */
        $on = array_key_exists('textOn', $b) ? (!empty($b['textOn']) ? 1 : 0) : (int) (val('SELECT text_on FROM templates WHERE loc_id = ? AND tkey = ?', [$lid, $k]) ?? 1);
        q('INSERT INTO templates (loc_id, tkey, name, subject, body, text, text_on) VALUES (?,?,?,?,?,?,?) ON CONFLICT (loc_id, tkey) DO UPDATE SET name = excluded.name, subject = excluded.subject, body = excluded.body, text = excluded.text, text_on = excluded.text_on',
            [$lid, $k, oneLine($b['name'] ?? $k, 80), oneLine($b['subject'] ?? '', 200), clean($b['body'] ?? '', 6000), clean($b['text'] ?? '', 1000), $on]);
        logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'template saved', 'loc' => $lid, 'tkey' => $k, 'textOn' => $on]);
        return ['tkey' => $k];
    }
    /* 17 Dec 2026: a virtual / phone version of a round's confirmation or reminder can be taken out again (the in-person ones and the
       desk's own triggers stay); a free template too. Kept in kv templates.deleted.<time> first. */
    if ($action === 'tpldel') {
        $lid = (int) $L; need($me, $lid, 'admin'); $k = (string) ($b['tkey'] ?? '');
        if (!preg_match('/^((booked|reminder):\d+:(virtual|phone)|free:[a-z0-9-]+)$/', $k)) fail('Only a virtual or phone version, or a free template, can be taken out.');
        if (val('SELECT COUNT(*) FROM interviews WHERE loc_id = ? AND status = \'booked\' AND format <> \'\' AND ? = \'booked:\' || round_id || \':\' || format', [$lid, $k])) fail('Someone is booked with this one; move or cancel them first.');
        $t = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$lid, $k]); if (!$t) fail('No such template.', 404);
        kvSet('templates.deleted.' . $now . '.' . $lid, $t); q('DELETE FROM templates WHERE loc_id = ? AND tkey = ?', [$lid, $k]);
        logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'template taken out', 'loc' => $lid, 'tkey' => $k]);
        return ['ok' => true];
    }
    if ($action === 'tplpreview') {
        $lid = (int) $L; need($me, $lid, 'view'); $l = loc($lid);
        $t = ['subject' => (string) ($b['subject'] ?? ''), 'body' => (string) ($b['body'] ?? ''), 'text' => (string) ($b['text'] ?? ''), 'text_on' => !array_key_exists('textOn', $b) || !empty($b['textOn']) ? 1 : 0];
        if (($b['tkey'] ?? '') !== '' && !isset($b['body'])) $t = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$lid, $b['tkey']]) ?: $t;
        $app = !empty($b['id']) ? needApp($me, (int) $b['id'], 'view') : ['id' => 0, 'loc_id' => $lid, 'name' => 'Test Applicant', 'phone' => '+15550100', 'email' => 'test.applicant@example.com', 'job' => (string) (locSettings($l)['jobs'][0] ?? 'Sales representative')];
        $r = one('SELECT * FROM rounds WHERE loc_id = ? AND active = 1 ORDER BY pos LIMIT 1', [$lid]);
        if (preg_match('/^(booked|reminder):(\d+)(?::(virtual|phone))?$/', (string) ($b['tkey'] ?? ''), $m)) $r = one('SELECT * FROM rounds WHERE id = ?', [(int) $m[2]]) ?: $r;
        $iv = $r ? ['id' => 0, 'round_id' => $r['id'], 'start' => $now + 2 * 86400, 'format' => (string) ($m[3] ?? '')] : null;
        return ['preview' => tplRender($t, $app, $l, $iv, $ME, ['{booking_link}' => deskBase() . 'book/?t=(a private link, made when it is written)', '{questionnaire_link}' => deskBase() . 'q/?t=(a private link, made when it is written)'])];
    }

    /* ---- admin ---- */
    if ($action === 'locsave') {
        $lid = (int) $L; need($me, $lid, 'admin'); $l = loc($lid); $s = locSettings($l); $in = (array) ($b['settings'] ?? []);
        foreach (['address' => 300, 'phone' => 40, 'intakeAddress' => 200] as $k => $max) if (isset($in[$k])) $s[$k] = oneLine($in[$k], $max);
        if (isset($in['zip'])) $s['zip'] = preg_match('/^\d{5}$/', trim((string) $in['zip'])) ? trim((string) $in['zip']) : '';
        if (isset($in['tz'])) { if (!in_array($in['tz'], DateTimeZone::listIdentifiers(), true)) fail('That time zone is not one I know (e.g. America/Denver).'); $s['tz'] = $in['tz']; }
        foreach (['jobs', 'sources', 'removal'] as $k) if (isset($in[$k])) { $v = array_values(array_unique(array_filter(array_map(fn($x) => oneLine($x, 80), (array) $in[$k]), fn($x) => $x !== ''))); if (!$v) fail("The $k list can't be empty."); $s[$k] = array_slice($v, 0, 60); }
        if (isset($in['followup'])) foreach (['noanswer', 'lm1', 'lm2', 'lm3', 'maxTries'] as $k) if (isset($in['followup'][$k])) $s['followup'][$k] = max($k === 'maxTries' ? 1 : 0, min(60, (int) $in['followup'][$k]));
        if (isset($in['dup'])) { $s['dup']['days'] = max(1, min(3650, (int) ($in['dup']['days'] ?? 90))); foreach (['phone', 'email', 'namejob'] as $k) $s['dup'][$k] = !empty($in['dup'][$k]); }
        if (isset($in['reminders'])) { $db = (string) ($in['reminders']['dayBefore'] ?? ''); $s['reminders']['dayBefore'] = preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $db) ? $db : ''; $s['reminders']['hoursBefore'] = max(0, min(48, (int) ($in['reminders']['hoursBefore'] ?? 0))); }
        /* the additions of 7 Dec 2026 */
        if (isset($in['quickNotes'])) $s['quickNotes'] = array_slice(array_values(array_unique(array_filter(array_map(fn($x) => oneLine($x, 60), (array) $in['quickNotes']), fn($x) => $x !== ''))), 0, 30);
        if (isset($in['hireRoles'])) { $v = array_values(array_unique(array_filter(array_map(fn($x) => oneLine($x, 80), (array) $in['hireRoles']), fn($x) => $x !== ''))); if (!$v) fail("The roles list can't be empty."); $s['hireRoles'] = array_slice($v, 0, 60); }
        if (isset($in['stagnantDays'])) $s['stagnantDays'] = max(1, min(365, (int) $in['stagnantDays']));
        if (isset($in['bookLinkDays'])) $s['bookLinkDays'] = max(1, min(60, (int) $in['bookLinkDays']));
        if (isset($in['reactivate'])) { $s['reactivate']['on'] = !empty($in['reactivate']['on']); if (isset($in['reactivate']['days'])) $s['reactivate']['days'] = max(1, min(365, (int) $in['reactivate']['days'])); }
        if (isset($in['missedCall'])) $s['missedCall']['on'] = !empty($in['missedCall']['on']);
        if (isset($in['directions'])) $s['directions'] = clean($in['directions'], 1000);
        if (isset($in['selfBook'])) {   /* 28 Dec 2026 (Cai): the first round's self-booking window */
            $w = (array) $in['selfBook'];
            if (isset($w['noticeHours'])) $s['selfBook']['noticeHours'] = max(0, min(168, (int) $w['noticeHours']));
            if (isset($w['openDays'])) $s['selfBook']['openDays'] = max(0, min(30, (int) $w['openDays']));
        }
        if (isset($in['formatFor'])) {   /* 17 Dec 2026 (Cai): "for the rest of the week we have to do virtual" */
            $ff = (array) $in['formatFor']; $fk = (string) ($ff['format'] ?? ''); $fu = trim((string) ($ff['until'] ?? ''));
            if (!isset(IV_FORMATS[$fk])) fail('Pick in person, virtual or phone.');
            if ($fk !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $fu)) fail('Until which day?');
            $s['formatFor'] = ['format' => $fk, 'until' => $fk === '' ? '' : $fu];
        }
        if (isset($in['cadence'])) {   /* the call-list sequence (9 Dec 2026): on/off, work days, reactivation days, the steps */
            $c = (array) $in['cadence']; $cur = $s['cadence'];
            if (isset($c['on'])) $cur['on'] = !empty($c['on']);
            if (isset($c['workdays'])) { $wd = array_values(array_unique(array_filter(array_map('intval', (array) $c['workdays']), fn($d) => $d >= 1 && $d <= 7))); sort($wd); if (!$wd) fail('Pick at least one work day.'); $cur['workdays'] = $wd; }
            if (isset($c['reactDays'])) $cur['reactDays'] = max(0, min(730, (int) $c['reactDays']));
            if (isset($c['steps'])) {
                $tk = array_column(all('SELECT tkey FROM templates WHERE loc_id = ?', [$lid]), 'tkey'); $st = [];
                foreach (array_slice(array_values((array) $c['steps']), 0, 12) as $i => $x) {
                    $o = (string) ($x['outcome'] ?? ''); if ($i === 0) $o = ''; elseif (!in_array($o, LEFT_MSG, true) && $o !== 'noanswer') fail('Each step after the first is marked by a call outcome (No answer or Left message 1, 2, 3).');
                    foreach (['email', 'text'] as $k) if (($x[$k] ?? '') !== '' && !in_array($x[$k], $tk, true)) fail('Step ' . ($i + 1) . ': no such template.');
                    $st[] = ['label' => oneLine($x['label'] ?? '', 40) ?: 'Step ' . ($i + 1), 'day' => max(0, min(60, (int) ($x['day'] ?? $i))), 'outcome' => $o, 'email' => (string) ($x['email'] ?? ''), 'text' => (string) ($x['text'] ?? '')];
                }
                if (!$st) fail('The sequence needs a step.');
                $oc = array_filter(array_column($st, 'outcome')); if (count(array_unique($oc)) !== count($oc)) fail('Each call outcome marks one step only.');
                $cur['steps'] = $st;
            }
            $s['cadence'] = $cur;
        }
        if (isset($in['questionnaire'])) {   /* the round questionnaire (9 Dec 2026): questions, the round that sends it by itself, days the link works */
            $qc = (array) $in['questionnaire']; $cur = $s['questionnaire'];
            if (isset($qc['questions'])) $cur['questions'] = qNormalize((array) $qc['questions'], $cur['questions']);
            if (isset($qc['autoRound'])) { $ar = (int) $qc['autoRound']; if ($ar && !one('SELECT id FROM rounds WHERE id = ? AND loc_id = ? AND active = 1', [$ar, $lid])) fail('Pick one of this location\'s rounds.'); $cur['autoRound'] = $ar; }
            if (isset($qc['days'])) $cur['days'] = max(1, min(60, (int) $qc['days']));
            $s['questionnaire'] = $cur;
        }
        if (isset($in['calendarEmail'])) { $ce = trim((string) $in['calendarEmail']); if ($ce !== '' && normEmail($ce) === '') fail('The calendar email does not look right.'); $s['calendarEmail'] = normEmail($ce); }
        if (isset($in['followup']['link'])) $s['followup']['link'] = max(0, min(60, (int) $in['followup']['link']));
        if (isset($in['apply'])) { foreach (['title' => 120, 'intro' => 1000, 'consent' => 1000, 'thanks' => 500] as $k => $max) if (isset($in['apply'][$k])) $s['apply'][$k] = clean($in['apply'][$k], $max); if (isset($in['apply']['open'])) $s['apply']['open'] = !empty($in['apply']['open']); }
        $name = isset($b['name']) ? oneLine($b['name'], 80) : $l['name']; if ($name === '') fail('A name.');
        tx(function () use ($s, $name, $lid, $ME, $now) { q('UPDATE locations SET settings = ?, name = ? WHERE id = ?', [jenc($s), $name, $lid]); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'settings saved', 'loc' => $lid]); });
        return [];
    }
    if ($action === 'loccreate') { if (!$me['owner']) fail('Only the owner adds a location.', 403); $n = oneLine($b['name'] ?? '', 80); if ($n === '') fail('A name.'); $tz = (string) ($b['tz'] ?? 'America/Denver'); if (!in_array($tz, DateTimeZone::listIdentifiers(), true)) fail('That time zone is not one I know.'); return ['id' => locCreate($n, ['tz' => $tz], $ME)]; }
    if ($action === 'roundsave') {
        $lid = (int) $L; need($me, $lid, 'admin');
        tx(function () use ($b, $lid, $ME, $now) {
            foreach ((array) ($b['rounds'] ?? []) as $i => $r) {
                $name = oneLine($r['name'] ?? '', 60); if ($name === '') continue;
                $slots = []; foreach ((array) ($r['cfg']['slots'] ?? []) as $sl) { $dow = (int) ($sl['dow'] ?? 0); $st = (string) ($sl['start'] ?? '');
                    if ($dow < 1 || $dow > 7 || !preg_match('/^([01]?\d|2[0-3]):[0-5]\d$/', $st)) fail("A slot in $name needs a day and a start time.");
                    $slots[] = ['dow' => $dow, 'start' => strlen($st) === 4 ? '0' . $st : $st, 'len' => max(5, min(600, (int) ($sl['len'] ?? 60))), 'cap' => max(1, min(500, (int) ($sl['cap'] ?? 1)))]; }
                $closed = array_values(array_filter(array_map('trim', (array) ($r['cfg']['closed'] ?? [])), fn($d) => (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)));
                $ex = !empty($r['id']) ? one('SELECT * FROM rounds WHERE id = ? AND loc_id = ?', [(int) $r['id'], $lid]) : null; if (!empty($r['id']) && !$ex) fail('No such round.');
                /* 28 Dec 2026: one-off hours are kept as they are (set and taken out with oneoffsave / oneoffdel, which save at once) */
                $cfg = jenc(['slots' => $slots, 'who' => oneLine($r['cfg']['who'] ?? '', 120), 'where' => oneLine($r['cfg']['where'] ?? '', 300), 'closed' => $closed, 'oneoff' => $ex ? roundCfg($ex)['oneoff'] : new stdClass()]);
                if ($ex) q('UPDATE rounds SET name = ?, pos = ?, cfg = ?, active = ? WHERE id = ?', [$name, $i, $cfg, empty($r['off']) ? 1 : 0, $ex['id']]);
                else q('INSERT INTO rounds (loc_id, name, pos, cfg, active) VALUES (?,?,?,?,1)', [$lid, $name, $i, $cfg]);
            }
            tplDefaults($lid); tplNamesFromRounds($lid); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'rounds saved', 'loc' => $lid]);
        });
        return [];
    }
    /* 28 Dec 2026 (Cai, round 10: "I'd like the option for both"): one-off hours for a single date. On that date the round's weekly slots
       are replaced by these times (staff booking, the self-booking page and the calendar all read them through slotsFor()). Saved at once;
       past dates drop off when anything is saved here. People already booked that day keep their interview (the answer counts them). */
    if ($action === 'oneoffsave' || $action === 'oneoffdel') {
        $r = one('SELECT * FROM rounds WHERE id = ?', [(int) ($b['round'] ?? 0)]); if (!$r) fail('No such round.', 404); $lid = (int) $r['loc_id']; need($me, $lid, 'admin');
        $ds = trim((string) ($b['date'] ?? '')); if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $ds) || !DateTimeImmutable::createFromFormat('!Y-m-d', $ds) || DateTimeImmutable::createFromFormat('!Y-m-d', $ds)->format('Y-m-d') !== $ds) fail('Pick a date.');
        $l = loc($lid); $tz = tzOf($l); $today = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->format('Y-m-d');
        return tx(function () use ($action, $b, $r, $ds, $today, $tz, $lid, $ME, $now) {
            $r = one('SELECT * FROM rounds WHERE id = ?', [$r['id']]); $c = roundCfg($r); $oo = oneoffOf($c);
            foreach (array_keys($oo) as $k) if ($k < $today) unset($oo[$k]);
            $res = [];
            if ($action === 'oneoffdel') { if (!isset($oo[$ds])) fail('That date has no one-off hours.', 404); unset($oo[$ds]); }
            else {
                if ($ds < $today) fail('That date has passed.');
                $sl = []; foreach ((array) ($b['slots'] ?? []) as $x) { $st = trim((string) ($x['start'] ?? ''));
                    if (!preg_match('/^([01]?\d|2[0-3]):[0-5]\d$/', $st)) fail('Each time needs a start, e.g. 13:00.');
                    $sl[strlen($st) === 4 ? '0' . $st : $st] = ['start' => strlen($st) === 4 ? '0' . $st : $st, 'len' => max(5, min(600, (int) ($x['len'] ?? 60))), 'cap' => max(1, min(500, (int) ($x['cap'] ?? 1)))]; }
                if (!$sl) fail('Add at least one time (to close the whole day, use Closed days).');
                if (count($sl) > 48) fail('At most 48 times on one date.');
                ksort($sl); $oo[$ds] = array_values($sl);
                $d0 = (new DateTimeImmutable($ds . ' 00:00', $tz))->getTimestamp(); $d1 = (new DateTimeImmutable($ds . ' 00:00', $tz))->modify('+1 day')->getTimestamp();
                $keep = array_map(fn($x) => (new DateTimeImmutable($ds . ' ' . $x['start'], $tz))->getTimestamp(), $oo[$ds]);
                $res['bookedOff'] = 0; foreach (all("SELECT start FROM interviews WHERE round_id = ? AND status = 'booked' AND start >= ? AND start < ?", [$r['id'], $d0, $d1]) as $iv) if (!in_array((int) $iv['start'], $keep, true)) $res['bookedOff']++;
                $res['closed'] = in_array($ds, array_map('strval', (array) $c['closed']), true);
            }
            ksort($oo); $c['oneoff'] = $oo ?: new stdClass();
            q('UPDATE rounds SET cfg = ? WHERE id = ?', [jenc($c), $r['id']]);
            logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => $action === 'oneoffdel' ? 'one-off hours removed' : 'one-off hours saved', 'loc' => $lid, 'round' => (int) $r['id'], 'date' => $ds]);
            return $res + ['oneoff' => $c['oneoff']];
        });
    }
    if ($action === 'personsave') {
        $lid = (int) $L; need($me, $lid, 'admin'); $roles = array_values(array_intersect((array) ($b['roles'] ?? []), ROLES));
        return tx(function () use ($b, $lid, $roles, $ME, $now, $me) {
            $code = null;
            if (!empty($b['id'])) { $p = one('SELECT * FROM people WHERE id = ?', [(int) $b['id']]); if (!$p) fail('No such person.', 404);
                if ((int) $p['owner'] === 1 && !$me['owner']) fail('The owner is changed only by the owner.', 403);
                if (!$me['owner'] && !val('SELECT 1 FROM roles WHERE person_id = ? AND loc_id = ?', [$p['id'], $lid])) fail('Not on this location\'s team.', 403); }
            else {
                $email = normEmail((string) ($b['email'] ?? '')); $name = oneLine($b['name'] ?? '', 80); if ($email === '' || $name === '') fail('A name and an email.');
                $p = one('SELECT * FROM people WHERE email = ?', [$email]);
                /* 12 Dec 2026 (the week's access review): a new person may not carry Matthew's name, a "Claude..." or "J.A.R.V.I.S." name (the
                   chat watcher reads names), or the name of someone already on this location's team (spaces and case ignored) */
                if (!$p) { $nk = fn(string $s): string => mb_strtolower((string) preg_replace('/\s+/u', ' ', trim($s)));
                    $k = $nk($name); $kd = (string) preg_replace('/[^a-z]/', '', $k);
                    if ($k === 'matthew sharpe' || str_starts_with($kd, 'claude') || str_starts_with($kd, 'jarvis')) fail('That name is kept for the owner and J.A.R.V.I.S.. Use the person\'s own name.');
                    foreach (all('SELECT DISTINCT p.name FROM people p JOIN roles r ON r.person_id = p.id WHERE r.loc_id = ?', [$lid]) as $x) if ($nk((string) $x['name']) === $k) fail('Someone on this location\'s team already has that name.'); }
                /* in demo a new person has no code (sign-in is always the real one) */
                if (!$p) { $code = isDemo() ? null : newCode(); q('INSERT INTO people (name, email, code_hash, at) VALUES (?,?,?,?)', [$name, $email, $code === null ? '' : password_hash($code, PASSWORD_DEFAULT), $now]); $p = one('SELECT * FROM people WHERE id = ?', [(int) db()->lastInsertId()]); }
            }
            q('DELETE FROM roles WHERE person_id = ? AND loc_id = ?', [$p['id'], $lid]);
            foreach ($roles as $r) q('INSERT INTO roles (person_id, loc_id, role) VALUES (?,?,?)', [$p['id'], $lid, $r]);
            logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'team', 'loc' => $lid, 'person' => (int) $p['id'], 'roles' => $roles]);
            return ['id' => (int) $p['id']] + ($code ? ['code' => $code] : []);
        });
    }
    if ($action === 'codereset') {
        $lid = (int) $L; need($me, $lid, 'admin'); $p = one('SELECT * FROM people WHERE id = ?', [(int) ($b['id'] ?? 0)]); if (!$p) fail('No such person.', 404);
        if ((int) $p['owner'] === 1 && $p['id'] != $me['id']) fail('Not for the owner\'s sign-in.', 403);
        if (!$me['owner'] && !val('SELECT 1 FROM roles WHERE person_id = ? AND loc_id = ?', [$p['id'], $lid])) fail('Not on this location\'s team.', 403);
        if (isDemo()) fail('Codes are not used in demo: everyone signs in with their real code and switches Demo on.');
        $code = newCode(); tx(function () use ($p, $code, $ME, $now) { q('UPDATE people SET code_hash = ? WHERE id = ?', [password_hash($code, PASSWORD_DEFAULT), $p['id']]); q('DELETE FROM sessions WHERE person_id = ?', [$p['id']]); demoSessionsDropFor((string) $p['email']); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'code reset', 'person' => (int) $p['id']]); });
        return ['code' => $code];
    }
    if ($action === 'spendsave') {
        $lid = (int) $L; need($me, $lid, 'admin'); $m = (string) ($b['month'] ?? ''); $src = oneLine($b['source'] ?? '', 60);
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $m) || $src === '') fail('A month and a source.');
        $amt = round((float) ($b['amount'] ?? 0), 2); if ($amt < 0) fail('Spend can\'t be negative.');
        q('INSERT INTO spend (loc_id, month, source, amount) VALUES (?,?,?,?) ON CONFLICT (loc_id, month, source) DO UPDATE SET amount = excluded.amount', [$lid, $m, $src, $amt]);
        return [];
    }
    /* ---- the additions of 7 Dec 2026 ---- */
    if ($action === 'rate') {   /* 1: stars (0 clears) and the short note */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); $set = [];
        if (array_key_exists('rating', $b)) { $r = (int) $b['rating']; if ($r < 0 || $r > 5) fail('Stars are 1 to 5 (0 clears).'); $set['rating'] = $r === 0 ? null : $r; }
        if (array_key_exists('qnote', $b)) $set['qnote'] = oneLine($b['qnote'], 160);
        if (!$set) fail('A rating or a note.');
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], $set, $ME, 'rated', array_filter(['stars' => $set['rating'] ?? null, 'note' => $set['qnote'] ?? null], fn($v) => $v !== null && $v !== '')) ), $me)];
    }
    if ($action === 'hold') {   /* 2: On hold, with an optional date they come back on; 11 Dec (Cai): an optional time that day, and a hold note */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work');
        if (in_array($a['status'], ['removed', 'hired', 'left', 'hold'], true)) fail('Not for someone ' . strtolower(STATUSES[$a['status']]) . '.');
        if (val("SELECT 1 FROM interviews WHERE app_id = ? AND status = 'booked'", [$a['id']])) fail('They have a booking. Cancel it first.');
        $until = null; $d = trim((string) ($b['until'] ?? '')); $tm = trim((string) ($b['time'] ?? ''));
        if ($tm !== '' && !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $tm)) fail('The time, as HH:MM.');
        if ($tm !== '' && $d === '') fail('Pick the day too, for the time.');
        if ($d !== '') {
            $dt = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? DateTimeImmutable::createFromFormat('!Y-m-d', $d, tzOf(loc((int) $a['loc_id']))) : false; if (!$dt) fail('The date, as YYYY-MM-DD.');
            if ($tm === '') { $until = $dt->setTime(0, 0)->getTimestamp(); if ($until <= $now) fail('Pick a date after today.'); }   /* no time: the start of that day (10 Dec: in Came off hold when the day begins) */
            else { [$hh, $mm] = array_map('intval', explode(':', $tm)); $until = $dt->setTime($hh, $mm)->getTimestamp(); if ($until <= $now) fail('Pick a time that has not passed yet.'); }   /* 11 Dec: at that time on that day */
        }
        $note = clean($b['note'] ?? '', 1000);
        $set = ['status' => 'hold', 'hold_until' => $until, 'next_at' => null, 'hold_note' => $note, 'hold_note_at' => $note === '' ? null : $now, 'hold_note_by' => $note === '' ? '' : $ME];
        /* 10 Dec (Cai): On hold straight from Process: it counts as processed (by whoever put them on hold, if no one vetted them yet) */
        if ($a['status'] === 'new') { $set['processed_at'] = $now; if ($a['vetted_by'] === '') $set['vetted_by'] = $ME; }
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], $set, $ME, 'on hold', array_filter(['until' => $d, 'time' => $tm, 'note' => $note, 'from' => $a['status'] === 'new' ? 'Process' : '']))), $me)];
    }
    if ($action === 'unhold') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work'); if ($a['status'] !== 'hold') fail('Not on hold.');
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], ['status' => 'contacting', 'hold_until' => null, 'next_at' => $now], $ME, 'off hold')), $me)];
    }
    if ($action === 'reactivate') {   /* 9: by hand */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work');
        if (!empty($a['opted_out'])) fail('They opted out of contact; they are never reactivated.');
        if (!reactEligible($a, $now) && !($a['status'] === 'hold')) fail('Only No-show, On hold, Not interested or Removed for No response.');
        return ['a' => detail(tx(fn() => reactivate($a, $ME, $now, 'by hand')), $me)];
    }
    if ($action === 'optout') {   /* admins clear or set the opt-out mark */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'admin'); $on = !empty($b['on']) ? 1 : 0;
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], ['opted_out' => $on], $ME, $on ? 'opted out' : 'opt-out cleared')), $me)];
    }
    if ($action === 'booklink') {   /* 7: a self-booking link, written to the outbox with the Booking link template (held, never sent) */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work');
        if (!empty($b['fromCall'])) { if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Not on the call list.'); return tx(function () use ($a, $b, $ME, $now, $me) { callOutcome($a, 'link', $ME, $now, $b); return ['a' => detail(app((int) $a['id']), $me)]; }); }
        return tx(function () use ($a, $b, $ME, $me) { $n = sendBookLink($a, (int) ($b['round'] ?? 0), $ME); return ['queued' => $n, 'a' => detail(app((int) $a['id']), $me)]; });
    }
    if ($action === 'qsend') {   /* the round questionnaire's invitation, written to the outbox (held, never sent) */
        $a = needApp($me, (int) ($b['id'] ?? 0), 'work');
        return tx(function () use ($a, $b, $ME, $me) { $n = qSend($a, $ME, (int) ($b['round'] ?? 0)); return ['queued' => $n, 'a' => detail(app((int) $a['id']), $me)]; });
    }
    if ($action === 'qcsv') {   /* the fallback: the Google Form's CSV export, matched to applicants by email, then phone */
        $lid = (int) $L; need($me, $lid, 'admin'); $rows = csvRows((string) ($b['csv'] ?? '')); if (count($rows) < 2) fail('The file needs a header row and at least one row.');
        return tx(fn() => qImport($lid, $rows, !empty($b['go']), $ME));
    }
    if ($action === 'checkinreset') { $lid = (int) $L; need($me, $lid, 'admin'); return ['checkin' => tx(function () use ($lid, $ME) { ciMake($lid, $ME, 'reset (old posters stop working)'); return ciGet(loc($lid), $ME); })]; }
    if ($action === 'alertseen') { q('UPDATE alerts SET seen = 1 WHERE (person_id = ? OR ?) AND (id = ? OR ? = 0)', [$me['id'], (isDemo() && $me['owner']) ? 1 : 0, (int) ($b['id'] ?? 0), (int) ($b['id'] ?? 0)]); return alertsFor($me); }
    if ($action === 'resend') { [$r, $day] = resendArgs($me, $b); return tx(fn() => resendRun($r, $day, $ME, true)); }
    if ($action === 'missedcall') { $lid = (int) $L; need($me, $lid, 'work'); return missedCall($lid, (string) ($b['number'] ?? ''), $ME); }
    if ($action === 'feedmake') {   /* 8: a new private feed address (the old one stops working); shown once */
        $tok = bin2hex(random_bytes(20));
        tx(function () use ($tok, $me, $now, $ME) { q('UPDATE people SET feed_hash = ?, feed_at = ? WHERE id = ?', [hash('sha256', $tok), $now, $me['id']]); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'calendar feed made']); });
        return ['url' => deskBase() . 'api/feed.php?t=' . tokPrefix() . $tok];
    }
    if ($action === 'feedoff') { tx(function () use ($me, $now, $ME) { q("UPDATE people SET feed_hash = '', feed_at = NULL WHERE id = ?", [$me['id']]); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'calendar feed off']); }); return ['on' => false]; }
    /* ---- the message scheduler (10 Dec 2026) ---- */
    if ($action === 'schedsave') { $lid = (int) $L; need($me, $lid, 'admin'); return ['id' => tx(fn() => schedSave($lid, $b, $ME, $now))]; }
    if ($action === 'schedremove') {   /* kept (with its run log), just gone from the list and never run again */
        $lid = (int) $L; need($me, $lid, 'admin'); $row = one('SELECT * FROM schedules WHERE id = ? AND loc_id = ?', [(int) ($b['id'] ?? 0), $lid]); if (!$row) fail('No such schedule.', 404);
        tx(function () use ($row, $ME, $now, $lid) { q('UPDATE schedules SET active = -1, updated = ? WHERE id = ?', [$now, $row['id']]); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'schedule removed', 'loc' => $lid, 'schedule' => (int) $row['id']]); });
        return [];
    }
    if ($action === 'schedrun') {   /* Run now: a run like the timed one (a dry run while the email switch is off), kept in the log */
        $lid = (int) $L; need($me, $lid, 'admin'); $row = one('SELECT * FROM schedules WHERE id = ? AND loc_id = ? AND active >= 0', [(int) ($b['id'] ?? 0), $lid]); if (!$row) fail('No such schedule.', 404);
        $r = tx(fn() => schedRun($row, $now, $ME, true, 'run now by ' . $ME)); unset($r['items']); return ['run' => $r];
    }
    if ($action === 'schedemail') {   /* Matthew's switch: until he turns it on, every run is a dry run */
        if (!$me['owner']) fail('Only Matthew turns scheduler email on.', 403);
        $lid = (int) $L; need($me, $lid, 'admin'); $on = !empty($b['on']); kvSet('sched.email.' . $lid, $on);
        logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'scheduler email', 'loc' => $lid, 'on' => $on]); return ['emailOn' => schedEmailOn($lid)];
    }
    if ($action === 'aiset') { if (!$me['owner']) fail('Owner only.', 403); kvSet('ai.on', !empty($b['on'])); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'ai setting', 'on' => !empty($b['on'])]); return ['aiOn' => aiOn()]; }
    fail('Unknown action.', 404);
}

/* everything the screens show about one applicant (7 Dec, Matthew for Cai: no AI in the screens in phase 1; the resume read's AI part stays
   behind its OFF setting on the server and is not sent to the page) */
/* the search box (People list, Call Hub list, Process): name, email, phone (by its digits), job, source, ad / detail, city, ZIP */
function searchWhere(string $qq): array {
    $like = '%' . str_replace(['%', '_'], '', $qq) . '%'; $d = preg_replace('/\D/', '', $qq);
    /* 17 Dec 2026: and the tags they came with (the ADA export's tags) */
    return ['(name LIKE ? OR email LIKE ? OR phone LIKE ? OR job LIKE ? OR source LIKE ? OR source_detail LIKE ? OR city LIKE ? OR zip LIKE ? OR tags LIKE ?)', [$like, $like, $d !== '' ? '%' . $d . '%' : $like, $like, $like, $like, $like, $like, $like]];
}
function detail(array $a, array $me): array {
    $l = loc((int) $a['loc_id']); $s = locSettings($l); $x = extra($a);
    $miles = $a['zip'] !== '' && $s['zip'] !== '' ? zipMiles($a['zip'], $s['zip']) : null;
    return ['id' => (int) $a['id'], 'loc_id' => (int) $a['loc_id'], 'loc_name' => $l['name'], 'name' => $a['name'], 'phone' => $a['phone'], 'phoneShow' => showPhone($a['phone']), 'email' => $a['email'],
        'job' => $a['job'], 'source' => $a['source'], 'source_detail' => $a['source_detail'], 'city' => $a['city'], 'zip' => $a['zip'], 'miles' => $miles,
        'applied_at' => (int) $a['applied_at'], 'status' => $a['status'], 'round_id' => $a['round_id'] === null ? null : (int) $a['round_id'], 'owner' => $a['owner'], 'notes' => $a['notes'],
        'next_at' => $a['next_at'] === null ? null : (int) $a['next_at'], 'tries' => (int) $a['tries'], 'removed_reason' => $a['removed_reason'], 'hired_at' => $a['hired_at'], 'left_at' => $a['left_at'], 'left_reason' => $a['left_reason'],
        'resumeEmail' => $x['resumeEmail'] ?? '', 'resumePhone' => $x['resumePhone'] ?? '', 'dupKept' => !empty($x['dupKept']),
        'rating' => $a['rating'] === null ? null : (int) $a['rating'], 'qnote' => $a['qnote'], 'hold_until' => $a['hold_until'] === null ? null : (int) $a['hold_until'], 'vetted_by' => $a['vetted_by'],
        'hire_role' => $a['hire_role'], 'start_date' => $a['start_date'], 'onboard_by' => $a['onboard_by'], 'no_email' => (int) $a['no_email'], 'opted_out' => (int) $a['opted_out'],
        'react_at' => $a['react_at'] === null ? null : (int) $a['react_at'], 'react_n' => (int) $a['react_n'], 'updated' => (int) $a['updated'],
        'hold_note' => $a['hold_note'], 'hold_note_at' => $a['hold_note_at'] === null ? null : (int) $a['hold_note_at'], 'hold_note_by' => $a['hold_note_by'], 'offHold' => cameOffHold($a),
        'tags' => $a['tags'] === '' ? [] : array_map('trim', explode(',', (string) $a['tags'])), 'ada' => $x['ada'] ?? null,
        'canReact' => !(int) $a['opted_out'] && (reactEligible($a, time()) || $a['status'] === 'hold'),
        'dups' => in_array($a['status'], ['removed'], true) ? [] : dupFind((int) $a['loc_id'], $a, (int) $a['id']),
        'files' => array_map(fn($f) => ['id' => (int) $f['id'], 'name' => $f['name'], 'size' => (int) $f['size'], 'mime' => $f['mime'], 'text' => mb_substr($f['text'], 0, 20000)], all('SELECT * FROM files WHERE app_id = ? ORDER BY id', [$a['id']])),
        'history' => array_map(fn($h) => ['at' => (int) $h['at'], 'by' => $h['by'], 'kind' => $h['kind'], 'data' => json_decode($h['data'], true)], all('SELECT * FROM history WHERE app_id = ? ORDER BY id DESC', [$a['id']])),
        'calls' => all('SELECT at, by, outcome, note FROM calls WHERE app_id = ? ORDER BY id DESC', [$a['id']]),
        'interviews' => all('SELECT i.id, i.round_id, r.name AS round_name, i.start, i.len, i.status, i.confirmed, i.booked_by, i.booked_at, i.marked_by, i.note, i.done_by, i.self, i.format, i.arrived_at, i.arrived_via FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.app_id = ? ORDER BY i.start DESC', [$a['id']]),
        'outbox' => all('SELECT at, by, trig, channel, dest, subject, body, due_at, status, attach_name FROM outbox WHERE app_id = ? ORDER BY id DESC', [$a['id']]),
        'conversation' => convoFor($a),
        'questionnaire' => qDetail($a), 'seq' => cadInfo($a, $l), 'may' => ['work' => may($me, (int) $a['loc_id'], 'work'), 'mark' => may($me, (int) $a['loc_id'], 'mark'), 'admin' => may($me, (int) $a['loc_id'], 'admin')]];
}

/* 28 Dec 2026 (Cai, round 10: "I'd like to be able to see what communication has been sent/received in the history, ie what emails/texts.
   In ada you can see it in conversations as a thread"): every email and text to and from one person, oldest first. Out: the outbox rows
   (each with its state: sent / held ("would send": sending is off) / scheduled (held, due later) / failed / cancelled) and the message
   scheduler's dry runs that listed them (nothing was written: its email is off). In: job-board emails taken in about them (pasted .eml /
   intake) and the inbox table (their own replies, email or text: empty in the real desk until a mailbox and texting are connected). */
function convoState(string $st, int $due, int $now): string {
    $s = strtolower($st);
    if (str_starts_with($s, 'sent')) return 'sent';
    if (preg_match('/fail|bounce|error/', $s)) return 'failed';
    if (str_starts_with($s, 'cancel')) return 'cancelled';
    return $due > $now ? 'scheduled' : 'held';
}
function convoFor(array $a): array {
    $now = time(); $out = []; $tn = [];
    foreach (all('SELECT tkey, name FROM templates WHERE loc_id = ?', [$a['loc_id']]) as $t) $tn[$t['tkey']] = $t['name'];
    foreach (all('SELECT id, at, by, trig, channel, dest, subject, body, due_at, status, attach_name FROM outbox WHERE app_id = ? ORDER BY id', [$a['id']]) as $o) {
        $due = (int) $o['due_at'];
        $out[] = ['dir' => 'out', 'channel' => $o['channel'], 'to' => $o['dest'], 'subject' => $o['subject'], 'body' => $o['body'], 'at' => $due ?: (int) $o['at'], 'written' => (int) $o['at'],
            'by' => $o['by'], 'via' => $tn[$o['trig']] ?? $o['trig'], 'state' => convoState((string) $o['status'], $due, $now), 'status' => $o['status'], 'attach' => $o['attach_name'], 'k' => 'o' . $o['id']];
    }
    foreach (all("SELECT r.id, r.at, r.mode, r.items, s.name FROM schedruns r JOIN schedules s ON s.id = r.sched_id WHERE r.loc_id = ? AND r.items LIKE ? ORDER BY r.id", [$a['loc_id'], '%{"id":' . (int) $a['id'] . ',%']) as $r) {
        if (!str_starts_with((string) $r['mode'], 'dry run')) continue;   /* a run with the scheduler's email on wrote outbox rows: those are above */
        foreach ((array) json_decode((string) $r['items'], true) as $it) { if ((int) ($it['id'] ?? 0) !== (int) $a['id']) continue;
            $out[] = ['dir' => 'out', 'channel' => 'email', 'to' => (string) ($it['to'] ?? ''), 'subject' => (string) ($it['subject'] ?? ''), 'body' => '', 'at' => (int) $r['at'], 'written' => (int) $r['at'],
                'by' => 'Message scheduler', 'via' => 'scheduler: ' . $r['name'], 'state' => 'dry run', 'status' => isset($it['skip']) ? 'not for them: ' . $it['skip'] : 'dry run: the scheduler\'s email is off, nothing was written', 'attach' => '', 'k' => 's' . $r['id']]; }
    }
    foreach (all('SELECT id, at, by, raw, parsed FROM mailin WHERE app_id = ? ORDER BY id', [$a['id']]) as $m) {
        $p = (array) json_decode((string) $m['parsed'], true); $from = (string) ($p['from'] ?? ''); $sub = (string) ($p['subject'] ?? ''); $body = '';
        $f = dataDir() . '/' . $m['raw'];
        if (preg_match('#^mail/[A-Za-z0-9._-]+\.eml$#', (string) $m['raw']) && is_file($f)) { try { $t = emlText((string) file_get_contents($f)); $from = $t['from'] ?: $from; $sub = $t['subject'] ?: $sub; $body = mb_substr($t['text'], 0, 20000); } catch (Throwable) {} }
        $out[] = ['dir' => 'in', 'channel' => 'email', 'from' => $from, 'subject' => $sub, 'body' => $body, 'at' => (int) $m['at'], 'by' => $from, 'via' => 'Job-board email about them' . (($p['board'] ?? '') !== '' ? ' (' . $p['board'] . ')' : '') . ', taken in by ' . $m['by'], 'state' => 'received', 'status' => 'received', 'k' => 'm' . $m['id']];
    }
    foreach (all('SELECT * FROM inbox WHERE app_id = ? ORDER BY at, id', [$a['id']]) as $m)
        $out[] = ['dir' => 'in', 'channel' => $m['channel'], 'from' => $m['from_addr'], 'subject' => $m['subject'], 'body' => $m['body'], 'at' => (int) $m['at'], 'by' => $m['from_addr'], 'via' => $m['src'] !== '' ? $m['src'] : 'Their reply', 'state' => 'received', 'status' => 'received', 'k' => 'i' . $m['id']];
    usort($out, fn($x, $y) => [$x['at'], $x['k']] <=> [$y['at'], $y['k']]);
    return array_slice($out, -400);
}
/* 11 Dec 2026 (Cai): back on the call list from On hold and not called since (the Call Hub's "Came off hold"), for one person */
function cameOffHold(array $a): bool {
    if (!in_array($a['status'], ON_CALL_LIST, true)) return false;
    $off = (int) val("SELECT MAX(at) FROM history WHERE app_id = ? AND (kind = 'off hold' OR (kind = 'reactivated' AND data LIKE '%\"from\":\"On hold%'))", [$a['id']]);
    return $off > 0 && $off > (int) val('SELECT MAX(at) FROM calls WHERE app_id = ?', [$a['id']]);
}
/* the Call Hub's order: new today first, then follow-ups due, then the oldest untouched, then the rest that are due */
function hubQueue(array $locIds, array $skip): array {
    $now = time(); $tz = tzOf(loc($locIds[0])); $today = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0)->getTimestamp();
    $rows = all("SELECT a.id, a.applied_at, a.processed_at, a.next_at, a.updated, (SELECT COUNT(*) FROM calls c WHERE c.app_id = a.id) AS ncalls FROM applicants a
        WHERE a.loc_id IN (" . inList($locIds) . ") AND a.status IN ('" . implode("','", ON_CALL_LIST) . "') AND (a.next_at IS NULL OR a.next_at <= ?)", [$now]);
    $rank = function ($r) use ($today) {
        if ((int) $r['ncalls'] === 0 && (int) $r['applied_at'] >= $today) return [0, (int) $r['applied_at']];
        if ($r['next_at'] !== null) return [1, (int) $r['next_at']];
        if ((int) $r['ncalls'] === 0) return [2, (int) $r['applied_at']];
        return [3, (int) $r['updated']];
    };
    $rows = array_values(array_filter($rows, fn($r) => !in_array((int) $r['id'], $skip, true)));
    usort($rows, fn($x, $y) => $rank($x) <=> $rank($y) ?: (int) $x['id'] <=> (int) $y['id']);
    $why = ['New today', 'Follow-up due', 'Oldest not yet called', 'Called before, no follow-up set'];
    return ['first' => $rows ? (int) $rows[0]['id'] : 0, 'why' => $rows ? $why[$rank($rows[0])[0]] : '', 'count' => count($rows)];
}
function hubStats(array $locIds, string $by): array {
    $tz = tzOf(loc($locIds[0])); $d0 = (new DateTimeImmutable('now', $tz))->setTime(0, 0); $a = $d0->getTimestamp(); $z = $d0->modify('+1 day')->getTimestamp(); $in = inList($locIds);
    $byC = $by !== '' ? ' AND by = ' . db()->quote($by) : ''; $byB = $by !== '' ? ' AND booked_by = ' . db()->quote($by) : '';
    $ids = fn(string $sql, array $args = []) => array_map('intval', array_column(all($sql, $args), 'app_id'));
    $calls = all("SELECT app_id, outcome FROM calls WHERE loc_id IN ($in) AND at >= ? AND at < ?$byC", [$a, $z]);
    $pick = fn(array $os) => array_values(array_unique(array_map(fn($c) => (int) $c['app_id'], array_filter($calls, fn($c) => !$os || in_array($c['outcome'], $os, true)))));
    $S = [
        'calls' => ['n' => count($calls), 'ids' => $pick([])],
        'connected' => ['n' => count(array_filter($calls, fn($c) => in_array($c['outcome'], CONNECTED, true))), 'ids' => $pick(CONNECTED)],
        'messages' => ['n' => count(array_filter($calls, fn($c) => in_array($c['outcome'], ['lm1', 'lm2'], true))), 'ids' => $pick(['lm1', 'lm2'])],
        'booked' => ['ids' => $ids("SELECT app_id FROM interviews WHERE loc_id IN ($in) AND booked_at >= ? AND booked_at < ? AND status <> 'rescheduled'$byB", [$a, $z])],
        'confirmed' => ['ids' => $ids("SELECT app_id FROM interviews WHERE loc_id IN ($in) AND start >= ? AND start < ? AND confirmed = 1$byB", [$a, $z])],
        'showed' => ['ids' => $ids("SELECT app_id FROM interviews WHERE loc_id IN ($in) AND start >= ? AND start < ? AND status = 'showed'$byB", [$a, $z])],
        'noshow' => ['ids' => $ids("SELECT app_id FROM interviews WHERE loc_id IN ($in) AND start >= ? AND start < ? AND status = 'noshow'$byB", [$a, $z])],
        'hired' => ['ids' => array_map('intval', array_column(all("SELECT id FROM applicants WHERE loc_id IN ($in) AND hired_at >= ? AND hired_at < ?" . ($by !== '' ? ' AND booked_by = ' . db()->quote($by) : ''), [$a, $z]), 'id'))],
    ];
    foreach ($S as $k => $v) $S[$k]['n'] ??= count($v['ids']);
    return $S;
}
/* one Call Hub outcome: the call row, the template, the next follow-up by the location's rule */
function callOutcome(array $a, string $o, string $by, int $now, array $b): void {
    $s = locSettings(loc((int) $a['loc_id'])); $rule = $s['followup']; $note = oneLine($b['note'] ?? '', 500);
    q('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $now, $by, $o, $note]);
    $set = ['updated' => $now]; if ($a['owner'] === '') $set['owner'] = $by;
    if (in_array($a['status'], ['new', 'processed', 'noshow', 'react', 'hold'], true)) { $set['status'] = 'contacting'; $set['hold_until'] = null; }
    $tries = (int) $a['tries'] + (in_array($o, TRIES, true) ? 1 : 0); $set['tries'] = $tries;
    $data = ['outcome' => OUTCOMES[$o]] + ($note !== '' ? ['note' => $note] : []);
    if ($o === 'wrong' || $o === 'notint') { $set = ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => $o === 'wrong' ? 'Wrong number' : 'Not interested', 'next_at' => null] + $set; }
    elseif ($o === 'callback') {
        $tz = tzOf(loc((int) $a['loc_id'])); $at = (string) ($b['at'] ?? '');
        $dt = preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', $at) ? DateTimeImmutable::createFromFormat('Y-m-d\TH:i', $at, $tz) : false;
        if (!$dt) fail('When to call back.'); $set['next_at'] = $dt->getTimestamp(); $data['callBack'] = $at;
    } elseif (in_array($o, TRIES, true) && ($cad = cadOutcome($a, $o, $by, $now))) {
        /* 9 Dec 2026: inside the call-list sequence its own days apply, and it never removes anyone (it ends On hold, then reactivation) */
        $set = $cad['set'] + $set; $data += $cad['data'];
    } elseif (in_array($o, TRIES, true)) {
        if ($tries >= (int) $rule['maxTries'] && !cadence(loc((int) $a['loc_id']))) { $set = ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => 'No response', 'next_at' => null] + $set; $data['rule'] = 'removed after ' . $tries . ' tries'; }
        else { $set['next_at'] = $now + max(0, (int) ($rule[$o] ?? 1)) * 86400; }
    } elseif ($o === 'link') { $set['next_at'] = $now + max(0, (int) ($rule['link'] ?? 2)) * 86400; }
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $a['id']]);
    $a2 = app((int) $a['id']); hist($a2, $by, 'call', $data);
    if (in_array($o, LEFT_MSG, true) && !isset($cad)) queueMsg($a2, $o, $by);
    if ($o === 'link') sendBookLink($a2, (int) ($b['round'] ?? 0), $by);
}
/* addition 7: make the link and write the Booking link template with it (held); returns how many outbox rows */
function sendBookLink(array $a, int $roundId, string $by): int {
    $rid = $roundId ?: roundForLink($a); $lk = bookLinkMake($a, $rid, $by);
    $n = queueMsg(app((int) $a['id']), 'bookinglink', $by, null, null, ['link' => $lk['url'], 'vars' => ['{round}' => $lk['round']]]);
    hist(app((int) $a['id']), $by, 'booking link written', ['round' => $lk['round'], 'messages' => $n]);
    return $n;
}
/* addition 5: the brought-on-board details from a request */
function hireDetails(array $a, array $b, string $me): array {
    $roles = (array) locSettings(loc((int) $a['loc_id']))['hireRoles']; $role = oneLine($b['role'] ?? $a['hire_role'], 80);
    if ($role !== '' && !in_array($role, $roles, true) && $role !== $a['hire_role']) fail('Pick a role from the list (Admin, Location).');
    $sd = trim((string) ($b['start_date'] ?? $a['start_date'])); if ($sd !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $sd)) fail('The start date, as YYYY-MM-DD.');
    $by = oneLine($b['onboard_by'] ?? '', 80); if ($by === '') $by = $a['onboard_by'] !== '' ? $a['onboard_by'] : $me;
    return ['hire_role' => $role, 'start_date' => $sd, 'onboard_by' => $by];
}
/* addition 4: the round and the day (YYYY-MM-DD in the location's time zone, tomorrow by default) */
function resendArgs(array $me, array $b): array {
    $r = one('SELECT * FROM rounds WHERE id = ?', [(int) ($b['round'] ?? 0)]); if (!$r) fail('Pick a round.', 404); need($me, (int) $r['loc_id'], 'mark');
    $tz = tzOf(loc((int) $r['loc_id'])); $d = (string) ($b['day'] ?? '');
    if ($d === '') $d = (new DateTimeImmutable('now', $tz))->modify('+1 day')->format('Y-m-d');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) fail('The day, as YYYY-MM-DD.');
    return [$r, $d];
}
/* everyone booked in that round that day gets the round's confirmation again, with the invite; an interview already resent today (the
   location's today) is skipped, so a second tap writes nothing twice */
function resendRun(array $r, string $day, string $by, bool $go): array {
    $l = loc((int) $r['loc_id']); $tz = tzOf($l); $d0 = (new DateTimeImmutable($day, $tz))->getTimestamp(); $d1 = (new DateTimeImmutable($day, $tz))->modify('+1 day')->getTimestamp();
    $today = (new DateTimeImmutable('now', $tz))->setTime(0, 0)->getTimestamp(); $trig = 'resend:booked:' . $r['id'];
    $ivs = all("SELECT * FROM interviews WHERE round_id = ? AND status = 'booked' AND start >= ? AND start < ? ORDER BY start", [$r['id'], $d0, $d1]);
    $n = ['round' => $r['name'], 'day' => $day, 'booked' => count($ivs), 'toSend' => 0, 'already' => 0, 'noContact' => 0, 'queued' => 0];
    foreach ($ivs as $iv) {
        $a = app((int) $iv['app_id']);
        if (val('SELECT 1 FROM outbox WHERE iv_id = ? AND trig = ? AND at >= ?', [$iv['id'], $trig, $today])) { $n['already']++; continue; }
        if (!empty($a['opted_out']) || ($a['phone'] === '' && ($a['email'] === '' || (int) $a['no_email']))) { $n['noContact']++; continue; }
        $n['toSend']++;
        $ck = ($iv['format'] ?? '') !== '' && val('SELECT 1 FROM templates WHERE loc_id = ? AND tkey = ?', [$r['loc_id'], fmtTpl((int) $r['loc_id'], (int) $r['id'], (string) $iv['format'])]) ? fmtTpl((int) $r['loc_id'], (int) $r['id'], (string) $iv['format']) : 'booked:' . $r['id'];   /* 17 Dec: its own format's confirmation */
        if ($go) { $q = queueMsg($a, $ck, $by, $iv, null, ['trig' => $trig, 'ics' => icsFor($iv, 'REQUEST')]); $n['queued'] += $q; if ($q) hist($a, $by, 'confirmation resent', ['round' => $r['name'], 'start' => (int) $iv['start']]); }
    }
    if ($go) logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'resend', 'loc' => (int) $r['loc_id'], 'round' => (int) $r['id'], 'day' => $day, 'people' => $n['toSend'], 'messages' => $n['queued']]);
    return $n;
}
function markIv(array $iv, string $st, string $note, string $by, int $now, ?string $doneBy = null): void {
    if (!in_array($st, ['showed', 'noshow', 'cancelled', 'confirmed'], true)) fail('Showed, no-show, confirmed or cancelled.');
    $a = app((int) $iv['app_id']); $rn = (string) val('SELECT name FROM rounds WHERE id = ?', [$iv['round_id']]);
    if ($st === 'confirmed') { q('UPDATE interviews SET confirmed = 1 WHERE id = ?', [$iv['id']]); hist($a, $by, 'confirmed', ['round' => $rn]); return; }
    if (!in_array($iv['status'], ['booked', 'showed', 'noshow'], true)) fail('That booking was ' . $iv['status'] . '.');
    if ($st !== 'cancelled' && (int) $iv['start'] > $now + 3600 && ($iv['arrived_at'] ?? null) === null) fail('Mark it once the time comes.');   /* 1 Jan 2027: or once they have checked in */
    q('UPDATE interviews SET status = ?, marked_by = ?, marked_at = ?, note = ?, done_by = ?, seq = seq + ? WHERE id = ?', [$st, $by, $now, $note, $doneBy !== null && $st === 'showed' ? $doneBy : (string) $iv['done_by'], $st === 'cancelled' ? 1 : 0, $iv['id']]);
    $set = []; if (!in_array($a['status'], ['hired', 'left', 'removed'], true)) {
        if ($st === 'showed') $set = ['status' => 'showed', 'next_at' => null];
        if ($st === 'noshow') $set = ['status' => 'noshow', 'next_at' => $now];
        if ($st === 'cancelled') $set = ['status' => 'contacting', 'next_at' => $now];
    }
    cancelReminders((int) $iv['id']);
    $set['updated'] = $now; $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $a['id']]);
    $a2 = app((int) $a['id']); hist($a2, $by, $st === 'noshow' ? 'no-show' : $st, ['round' => $rn] + ($note !== '' ? ['note' => $note] : []));
    if ($st === 'noshow') queueMsg($a2, 'noshow', $by, $iv);
    if ($st === 'cancelled') { $iv2 = one('SELECT * FROM interviews WHERE id = ?', [$iv['id']]); queueMsg($a2, 'cancelled', $by, $iv2, null, ['ics' => icsFor($iv2, 'CANCEL')]); }
}

/* ---- CSV ---- */
const CSV_FIELDS = ['name', 'first_name', 'last_name', 'phone', 'email', 'job', 'source', 'source_detail', 'city', 'zip', 'applied_at', 'notes'];
function csvRows(string $csv): array {
    if (strlen($csv) > 20 * 1024 * 1024) fail('That file is too big (20 MB).');
    $csv = preg_replace('/^\xEF\xBB\xBF/', '', $csv) ?? ''; $h = fopen('php://temp', 'r+'); fwrite($h, $csv); rewind($h); $rows = [];
    while (($r = fgetcsv($h, 0, ',', '"', '')) !== false) { if ($r === [null] || !array_filter($r, fn($x) => trim((string) $x) !== '')) continue; $rows[] = array_map(fn($x) => (string) $x, $r); if (count($rows) > 20001) fail('Up to 20,000 rows at a time.'); }
    fclose($h); return $rows;
}
function csvGuess(array $head): array {
    $pat = ['name' => '/^(full ?name|name|candidate|applicant|contact ?name)$/i', 'first_name' => '/^first/i', 'last_name' => '/^last|surname/i', 'phone' => '/phone|mobile|cell/i',
        'email' => '/e-?mail/i', 'job' => '/job|position|role|title/i', 'source' => '/^source$|^lead source|^channel/i', 'source_detail' => '/campaign|ad ?name|^ad$|detail|medium/i',
        'city' => '/^city$/i', 'zip' => '/zip|postal/i', 'applied_at' => '/date|created|applied/i', 'notes' => '/note|comment/i'];
    $m = []; foreach ($pat as $f => $re) foreach ($head as $i => $h) if (!in_array($i, $m, true) && preg_match($re, trim($h))) { $m[$f] = $i; break; }
    if (isset($m['name'])) unset($m['first_name'], $m['last_name']);
    return $m;
}
function csvMapRow(array $r, array $map, array $l): array {
    $g = fn(string $k) => isset($map[$k]) ? trim((string) ($r[$map[$k]] ?? '')) : '';
    $name = $g('name') !== '' ? $g('name') : trim($g('first_name') . ' ' . $g('last_name'));
    $f = appFields(['name' => $name, 'phone' => $g('phone'), 'email' => $g('email'), 'job' => $g('job'), 'source' => $g('source') !== '' ? $g('source') : 'Import', 'source_detail' => $g('source_detail'), 'city' => $g('city'), 'zip' => substr(preg_replace('/\D/', '', $g('zip')) ?? '', 0, 5)], $l);
    unset($f['rawPhone']);
    if ($g('applied_at') !== '') { try { $t = (new DateTimeImmutable($g('applied_at'), tzOf($l)))->getTimestamp(); if ($t > 0 && $t <= time() + 86400) $f['_at'] = $t; } catch (Throwable) {} }
    if ($g('notes') !== '') $f['_notes'] = clean($g('notes'), 4000);
    return $f;
}
function csvOut(array $r, string $name): never {
    header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="' . $name . '"');
    $h = fopen('php://output', 'w'); fputcsv($h, $r['cols'], ',', '"', ''); foreach ($r['rows'] as $row) fputcsv($h, array_map(fn($c) => is_scalar($c) || $c === null ? csvSafe((string) $c) : jenc($c), array_values($row)), ',', '"', ''); fclose($h); exit;
}
/* a cell that a spreadsheet would read as a formula gets a leading quote */
function csvSafe(string $s): string { return preg_match('/^[=+\-@\t\r]/', $s) && !preg_match('/^[+-]?\d/', $s) ? "'" . $s : $s; }
/* export all for a location: applicants.csv, calls.csv, interviews.csv, outbox.csv and resumes/ in one zip */
function exportZip(int $lid, string $by): never {
    $l = loc($lid); $tmp = tempnam(sys_get_temp_dir(), 'hx'); if (!class_exists('ZipArchive')) fail('The server has no zip support.', 500);
    $z = new ZipArchive(); $z->open($tmp, ZipArchive::OVERWRITE);
    $csv = function (array $rows): string { $h = fopen('php://temp', 'r+'); if ($rows) fputcsv($h, array_keys($rows[0]), ',', '"', ''); foreach ($rows as $r) fputcsv($h, array_map(fn($c) => csvSafe((string) $c), array_values($r)), ',', '"', ''); rewind($h); $s = (string) stream_get_contents($h); fclose($h); return $s; };
    $apps = all('SELECT id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, removed_reason, owner, booked_by, hired_at, left_at, left_reason, notes, rating, qnote, vetted_by, hold_until, hire_role, start_date, onboard_by, no_email, opted_out, react_at FROM applicants WHERE loc_id = ? ORDER BY id', [$lid]);
    $dt = fn($t) => $t ? date('c', (int) $t) : '';
    foreach ($apps as &$a) foreach (['applied_at', 'hired_at', 'left_at', 'hold_until', 'react_at'] as $k) $a[$k] = $dt($a[$k]); unset($a);
    $z->addFromString('applicants.csv', $csv($apps));
    $z->addFromString('calls.csv', $csv(array_map(fn($r) => ['applicant_id' => $r['app_id'], 'at' => $dt($r['at']), 'by' => $r['by'], 'outcome' => OUTCOMES[$r['outcome']] ?? $r['outcome'], 'note' => $r['note']], all('SELECT * FROM calls WHERE loc_id = ? ORDER BY id', [$lid]))));
    $z->addFromString('interviews.csv', $csv(array_map(fn($r) => ['applicant_id' => $r['app_id'], 'round' => $r['round_name'], 'start' => $dt($r['start']), 'status' => $r['status'], 'confirmed' => $r['confirmed'], 'booked_by' => $r['booked_by'], 'booked_at' => $dt($r['booked_at']), 'marked_by' => $r['marked_by'], 'done_by' => $r['done_by'], 'self_booked' => $r['self'], 'note' => $r['note']], all('SELECT i.*, r.name AS round_name FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.loc_id = ? ORDER BY i.id', [$lid]))));
    $z->addFromString('outbox.csv', $csv(array_map(fn($r) => ['applicant_id' => $r['app_id'], 'at' => $dt($r['at']), 'template' => $r['trig'], 'channel' => $r['channel'], 'to' => $r['dest'], 'subject' => $r['subject'], 'body' => $r['body'], 'due' => $dt($r['due_at']), 'status' => $r['status'], 'attachment' => $r['attach_name']], all('SELECT * FROM outbox WHERE loc_id = ? ORDER BY id', [$lid]))));
    foreach (all('SELECT * FROM files WHERE loc_id = ? AND app_id IS NOT NULL ORDER BY id', [$lid]) as $f) { $p = dataDir() . '/files/' . $lid . '/' . basename($f['stored']); if (is_file($p)) $z->addFile($p, 'resumes/' . $f['app_id'] . '-' . $f['id'] . '-' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $f['name'])); }
    /* 9 Dec 2026: the resume batches (resumes not saved to the call list yet, or removed from the queue, are applicant data too) */
    $z->addFromString('resume-queue.csv', $csv(array_map(fn($r) => ['resume_id' => $r['id'], 'batch' => $r['bname'], 'file' => $r['fname'], 'status' => $r['status'], 'first' => $r['first'], 'last' => $r['last'], 'email' => $r['email'], 'phone' => $r['phone'],
        'job_board' => $r['source'], 'stars' => $r['rating'], 'notes' => $r['notes'], 'removed_reason' => $r['removed_reason'], 'applicant_id' => $r['app_id'], 'at' => $dt($r['at'])],
        all('SELECT r.*, b.name AS bname, f.name AS fname FROM rqueue r JOIN rbatches b ON b.id = r.batch_id JOIN files f ON f.id = r.file_id WHERE r.loc_id = ? ORDER BY r.id', [$lid]))));
    foreach (all('SELECT r.id AS rid, f.* FROM rqueue r JOIN files f ON f.id = r.file_id WHERE r.loc_id = ? AND f.app_id IS NULL ORDER BY r.id', [$lid]) as $f) { $p = dataDir() . '/files/' . $lid . '/' . basename($f['stored']); if (is_file($p)) $z->addFile($p, 'resume-queue/' . $f['rid'] . '-' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $f['name'])); }
    $z->close(); logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'export', 'loc' => $lid, 'applicants' => count($apps)]);
    header('Content-Type: application/zip'); header('Content-Disposition: attachment; filename="' . filePrefix() . 'hiring-export-' . $l['slug'] . '-' . date('Y-m-d') . '.zip"'); header('Content-Length: ' . filesize($tmp));
    readfile($tmp); @unlink($tmp); exit;
}

/* the request, once every constant above is defined */
/* the answer; work queued for after it (the resume read after an upload) runs once the answer has gone, where PHP-FPM allows it; without
   it the screens read what is waiting each time they look (rqbatches, rqitem) */
function outThen(array $a, callable $after): never {
    header('Content-Type: application/json; charset=utf-8'); $s = jenc($a); header('Content-Length: ' . strlen($s)); echo $s;
    if (function_exists('fastcgi_finish_request')) { fastcgi_finish_request(); ignore_user_abort(true); @set_time_limit(300); try { $after(); } catch (Throwable $e) { error_log('hiring desk (after): ' . $e->getMessage()); } }
    exit;
}
try { $res = ['ok' => true] + handle($action, $isPost, is_array($body) ? $body : []); if (isset($GLOBALS['HIRE_AFTER'])) outThen($res, $GLOBALS['HIRE_AFTER']); out($res); }
catch (HireFail $e) { http_response_code($e->getCode() ?: 400); out(['ok' => false, 'error' => $e->getMessage()]); }
catch (Throwable $e) { error_log('hiring desk: ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine()); http_response_code(500); out(['ok' => false, 'error' => 'The desk hit a problem. Try again.']); }
