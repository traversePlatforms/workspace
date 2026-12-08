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
 *   php hire.php check                             counts only (people, locations, applicants), no names */
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/mail.php';
require __DIR__ . '/reports.php';

/* ---- the command line ---- */
if (PHP_SAPI === 'cli') {
    $cmd = $argv[1] ?? '';
    if ($cmd === 'init') {
        if (val('SELECT COUNT(*) FROM locations')) { echo "already set up: " . val('SELECT COUNT(*) FROM locations') . " location(s)\n"; exit(0); }
        $id = locCreate('Surge – Englewood', ['tz' => 'America/Denver'], 'setup'); echo "location $id made with " . count(rounds($id)) . " rounds\n"; exit(0);
    }
    if ($cmd === 'owner' && isset($argv[2], $argv[3]) && in_array('--code-stdin', $argv, true)) {
        $code = preg_replace('/\D/', '', (string) stream_get_contents(STDIN)) ?? '';
        $email = normEmail($argv[3]); if ($email === '' || strlen($code) < 8) { fwrite(STDERR, "need an email and an 8-digit code on stdin\n"); exit(1); }
        $h = password_hash($code, PASSWORD_DEFAULT); $p = one('SELECT id FROM people WHERE email = ?', [$email]);
        if ($p) q('UPDATE people SET name = ?, code_hash = ?, owner = 1, active = 1 WHERE id = ?', [oneLine($argv[2], 80), $h, $p['id']]);
        else q('INSERT INTO people (name, email, code_hash, owner, at) VALUES (?, ?, ?, 1, ?)', [oneLine($argv[2], 80), $email, $h, time()]);
        q('DELETE FROM sessions WHERE person_id = (SELECT id FROM people WHERE email = ?)', [$email]);
        logLine('audit.log', ['at' => time(), 'by' => 'command line', 'kind' => 'owner set', 'email' => $email]);
        echo "owner saved (code not shown)\n"; exit(0);
    }
    if ($cmd === 'check') {
        echo jenc(['people' => (int) val('SELECT COUNT(*) FROM people'), 'owners' => (int) val('SELECT COUNT(*) FROM people WHERE owner = 1'), 'locations' => array_map(fn($l) => ['id' => (int) $l['id'], 'slug' => $l['slug'], 'name' => $l['name'], 'rounds' => count(rounds((int) $l['id']))], all('SELECT * FROM locations')),
            'applicants' => (int) val('SELECT COUNT(*) FROM applicants'), 'outbox' => (int) val('SELECT COUNT(*) FROM outbox'), 'emailSend' => false, 'aiOn' => aiOn(), 'build' => HIRE_BUILD]), "\n";
        exit(0);
    }
    fwrite(STDERR, "usage: php hire.php init | owner \"Name\" email --code-stdin | check\n"); exit(1);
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
function newCode(): string { return (string) random_int(10000000, 99999999); }

/* who may do what, per location */
function myRoles(array $me): array {
    if ($me['owner']) { $o = []; foreach (all('SELECT id FROM locations') as $l) $o[(int) $l['id']] = ['owner']; return $o; }
    $o = []; foreach (all('SELECT loc_id, role FROM roles WHERE person_id = ?', [$me['id']]) as $r) $o[(int) $r['loc_id']][] = $r['role'];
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
        if (!$isPost) fail('POST required', 405);
        q('DELETE FROM tries WHERE at < ?', [$now - 86400]);
        if ((int) val('SELECT COUNT(*) FROM tries WHERE k = ? AND at > ?', [$ip, $now - 900]) >= 10) fail('Too many tries. Wait 15 minutes.', 429);
        if ((int) val("SELECT COUNT(*) FROM tries WHERE k NOT LIKE 'apply:%'") >= 100) fail('Sign-in is paused for a while after too many wrong codes. Try again later.', 429);
        $email = normEmail((string) ($b['email'] ?? '')); $code = preg_replace('/\D/', '', (string) ($b['code'] ?? '')) ?? '';
        $p = $email !== '' ? one('SELECT * FROM people WHERE email = ? AND active = 1', [$email]) : null;
        if (!$p || strlen($code) !== 8 || $p['code_hash'] === '' || !password_verify($code, $p['code_hash'])) { q('INSERT INTO tries (k, at) VALUES (?, ?)', [$ip, $now]); fail('That email and code did not work.', 401); }
        $tok = bin2hex(random_bytes(24));
        q('DELETE FROM sessions WHERE seen < ?', [$now - SES_DAYS * 86400]);
        q('INSERT INTO sessions (tok, person_id, at, seen) VALUES (?, ?, ?, ?)', [hash('sha256', $tok), $p['id'], $now, $now]);
        sesCookie($tok, $now + SES_DAYS * 86400);
        logLine('audit.log', ['at' => $now, 'by' => $p['name'], 'kind' => 'signed in']);
        return ['name' => $p['name']];
    }
    $tokH = hash('sha256', (string) ($_COOKIE['hiredesk'] ?? ''));
    $s = one('SELECT s.seen, p.* FROM sessions s JOIN people p ON p.id = s.person_id WHERE s.tok = ? AND p.active = 1', [$tokH]);
    if (!$s || (int) $s['seen'] < $now - SES_DAYS * 86400) fail('Signed out.', 401);
    if ((int) $s['seen'] < $now - 3600) q('UPDATE sessions SET seen = ? WHERE tok = ?', [$now, $tokH]);
    $me = ['id' => (int) $s['id'], 'name' => (string) $s['name'], 'email' => (string) $s['email'], 'owner' => (bool) $s['owner']]; $ME = $me['name'];
    if ($action === 'signout') { q('DELETE FROM sessions WHERE tok = ?', [$tokH]); sesCookie('', 1); return []; }
    if ($action === 'me') {
        $locs = []; foreach (myRoles($me) as $lid => $roles) { $l = loc($lid); $locs[] = ['id' => $lid, 'name' => $l['name'], 'slug' => $l['slug'], 'roles' => $roles]; }
        return ['name' => $ME, 'owner' => $me['owner'], 'locations' => $locs, 'build' => HIRE_BUILD, 'statuses' => STATUSES, 'outcomes' => OUTCOMES];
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
        if ($st === 'due') { $w[] = "status IN ('processed','contacting','noshow') AND next_at IS NOT NULL AND next_at <= ?"; $a[] = $now; }
        elseif ($st === 'open') $w[] = "status NOT IN ('removed','left')";
        elseif (isset(STATUSES[$st])) { $w[] = 'status = ?'; $a[] = $st; }
        else $w[] = "status <> 'removed'";
        foreach (['source', 'job', 'owner'] as $k) if (($b[$k] ?? '') !== '') { $w[] = "$k = ?"; $a[] = (string) $b[$k]; }
        if (($b['ids'] ?? '') !== '') { $w = ['loc_id IN (' . inList($ids) . ')', 'id IN (' . inList(array_map('intval', explode(',', (string) $b['ids']))) . ')']; $a = []; }
        $qq = trim((string) ($b['q'] ?? ''));
        if ($qq !== '') { $w[] = '(name LIKE ? OR email LIKE ? OR phone LIKE ?)'; $like = '%' . str_replace(['%', '_'], '', $qq) . '%'; $d = preg_replace('/\D/', '', $qq); array_push($a, $like, $like, $d !== '' ? '%' . $d . '%' : $like); }
        $rows = all('SELECT id, loc_id, name, phone, email, job, source, source_detail, status, round_id, owner, next_at, tries, applied_at, removed_reason FROM applicants WHERE ' . implode(' AND ', $w) . ' ORDER BY applied_at DESC LIMIT 500', $a);
        return ['rows' => $rows];
    }
    if ($action === 'applicant') { $a = needApp($me, (int) ($b['id'] ?? 0), 'view'); return ['a' => detail($a, $me)]; }
    if ($action === 'file') {
        $f = one('SELECT * FROM files WHERE id = ?', [(int) ($b['fid'] ?? 0)]); if (!$f) fail('No such file.', 404); need($me, (int) $f['loc_id'], 'view');
        $p = DATA_DIR . '/files/' . (int) $f['loc_id'] . '/' . basename($f['stored']); if (!is_file($p)) fail('The file is missing.', 404);
        header('Content-Type: ' . $f['mime']); header('Content-Disposition: ' . (($b['inline'] ?? '') === '1' && $f['mime'] === 'application/pdf' ? 'inline' : 'attachment') . '; filename="' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $f['name']) . '"');
        header('Content-Length: ' . filesize($p)); readfile($p); exit;
    }
    if ($action === 'next') {   /* processing: the oldest New first */
        $ids = scope($me, $L, 'work'); $skip = array_map('intval', array_filter(explode(',', (string) ($b['skip'] ?? ''))));
        $a = one("SELECT * FROM applicants WHERE loc_id IN (" . inList($ids) . ") AND status = 'new'" . ($skip ? ' AND id NOT IN (' . inList($skip) . ')' : '') . ' ORDER BY applied_at, id LIMIT 1');
        return ['a' => $a ? detail($a, $me) : null, 'left' => (int) val("SELECT COUNT(*) FROM applicants WHERE loc_id IN (" . inList($ids) . ") AND status = 'new'")];
    }
    if ($action === 'hubnext') { $ids = scope($me, $L, 'work'); $n = hubQueue($ids, array_map('intval', array_filter(explode(',', (string) ($b['skip'] ?? ''))))); return ['a' => $n['first'] ? detail(app($n['first']), $me) : null, 'why' => $n['why'], 'waiting' => $n['count']]; }
    if ($action === 'hubstats') { $ids = scope($me, $L, 'work'); return ['stats' => hubStats($ids, ($b['mine'] ?? '') === '1' ? $ME : '')]; }
    if ($action === 'slots') {
        $r = one('SELECT * FROM rounds WHERE id = ?', [(int) ($b['round'] ?? 0)]); if (!$r) fail('No such round.', 404); need($me, (int) $r['loc_id'], 'mark');
        return ['slots' => slotsFor($r, loc((int) $r['loc_id']), min(60, max(1, (int) ($b['days'] ?? 14))))];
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
        $rows = all("SELECT id, loc_id, name, job, source, source_detail, hired_at, left_at, left_reason, status, booked_by FROM applicants WHERE loc_id IN (" . inList($ids) . ") AND hired_at IS NOT NULL ORDER BY hired_at DESC");
        foreach ($rows as &$r) $r['rounds'] = all("SELECT r.name, i.start, i.status FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.app_id = ? ORDER BY i.start", [$r['id']]);
        return ['rows' => $rows];
    }
    if ($action === 'templates') { $lid = (int) $L; need($me, $lid, 'view'); return ['templates' => all('SELECT tkey, name, subject, body, text FROM templates WHERE loc_id = ? ORDER BY tkey', [$lid])]; }
    if ($action === 'report') { $ids = scope($me, $L, 'admin'); $r = report($ids, (string) ($b['kind'] ?? 'show'), $b); if (($b['csv'] ?? '') === '1') csvOut($r, 'hiring-' . ($b['kind'] ?? 'report') . '.csv'); return ['report' => $r]; }
    if ($action === 'team') {
        $lid = (int) $L; need($me, $lid, 'admin');
        $rows = all('SELECT p.id, p.name, p.email, p.owner, p.active, GROUP_CONCAT(r.role) AS roles FROM people p LEFT JOIN roles r ON r.person_id = p.id AND r.loc_id = ? GROUP BY p.id ORDER BY p.name', [$lid]);
        if (!$me['owner']) $rows = array_values(array_filter($rows, fn($r) => $r['roles'] !== null || (int) $r['owner'] === 1));
        return ['people' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'email' => $r['email'], 'owner' => (int) $r['owner'], 'active' => (int) $r['active'], 'roles' => $r['roles'] ? explode(',', $r['roles']) : []], $rows)];
    }
    if ($action === 'maillist') { $lid = (int) $L; need($me, $lid, 'work'); return ['mail' => array_map(fn($m) => ['id' => (int) $m['id'], 'at' => (int) $m['at'], 'status' => $m['status'], 'app_id' => $m['app_id'], 'parsed' => json_decode($m['parsed'], true)], all("SELECT * FROM mailin WHERE loc_id = ? ORDER BY id DESC LIMIT 100", [$lid]))]; }
    if ($action === 'export') { $lid = (int) $L; need($me, $lid, 'admin'); exportZip($lid, $ME); }
    if ($action === 'spend') { $lid = (int) $L; need($me, $lid, 'admin'); return ['spend' => all('SELECT month, source, amount FROM spend WHERE loc_id = ? ORDER BY month DESC, source', [$lid])]; }

    if (!$isPost) fail('POST required', 405);
    /* ---- intake ---- */
    if ($action === 'add') {
        $lid = (int) $L; need($me, $lid, 'work'); $l = loc($lid); $f = appFields($b, $l);
        if ($f['source'] === '') $f['source'] = 'Other';
        return tx(fn() => intakeSave($lid, $f, $ME, 'by hand', (string) ($b['dupChoice'] ?? ''), (int) ($b['mergeInto'] ?? 0)));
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
        return ['a' => detail(tx(fn() => appSet((int) $a['id'], ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => $reason, 'next_at' => null], $ME, 'removed', ['reason' => $reason] + ($note !== '' ? ['note' => $note] : []))), $me)];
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
        if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Not on the call list.');
        return tx(function () use ($a, $o, $b, $ME, $now, $me) { callOutcome($a, $o, $ME, $now, $b); return ['a' => detail(app((int) $a['id']), $me)]; });
    }
    if ($action === 'book') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark');
        return tx(function () use ($a, $b, $ME, $now, $me) { $iv = bookSlot($a, (int) ($b['round'] ?? 0), (int) ($b['start'] ?? 0), $ME, $now, !empty($b['fromCall'])); return ['iv' => (int) $iv['id'], 'a' => detail(app((int) $a['id']), $me)]; });
    }
    if ($action === 'mark') {
        $iv = one('SELECT * FROM interviews WHERE id = ?', [(int) ($b['iv'] ?? 0)]); if (!$iv) fail('No such interview.', 404); need($me, (int) $iv['loc_id'], 'mark');
        return tx(function () use ($iv, $b, $ME, $now, $me) { markIv($iv, (string) ($b['status'] ?? ''), oneLine($b['note'] ?? '', 500), $ME, $now); return ['a' => detail(app((int) $iv['app_id']), $me)]; });
    }
    if ($action === 'hire') {
        $a = needApp($me, (int) ($b['id'] ?? 0), 'mark'); if (in_array($a['status'], ['removed', 'hired'], true)) fail('Not now.');
        return ['a' => detail(tx(function () use ($a, $ME, $now) { $a2 = appSet((int) $a['id'], ['status' => 'hired', 'hired_at' => $now, 'left_at' => null, 'left_reason' => '', 'next_at' => null], $ME, 'brought on board'); queueMsg($a2, 'onboard', $ME); return $a2; }), $me)];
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
        if (!preg_match('/^(lm1|lm2|noshow|rescheduled|onboard|(booked|reminder):\d+|free:[a-z0-9-]+)$/', $k)) fail('Unknown template.');
        q('INSERT INTO templates (loc_id, tkey, name, subject, body, text) VALUES (?,?,?,?,?,?) ON CONFLICT (loc_id, tkey) DO UPDATE SET name = excluded.name, subject = excluded.subject, body = excluded.body, text = excluded.text',
            [$lid, $k, oneLine($b['name'] ?? $k, 80), oneLine($b['subject'] ?? '', 200), clean($b['body'] ?? '', 6000), clean($b['text'] ?? '', 1000)]);
        logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'template saved', 'loc' => $lid, 'tkey' => $k]);
        return ['tkey' => $k];
    }
    if ($action === 'tplpreview') {
        $lid = (int) $L; need($me, $lid, 'view'); $l = loc($lid);
        $t = ['subject' => (string) ($b['subject'] ?? ''), 'body' => (string) ($b['body'] ?? ''), 'text' => (string) ($b['text'] ?? '')];
        if (($b['tkey'] ?? '') !== '' && !isset($b['body'])) $t = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$lid, $b['tkey']]) ?: $t;
        $app = !empty($b['id']) ? needApp($me, (int) $b['id'], 'view') : ['id' => 0, 'loc_id' => $lid, 'name' => 'Test Applicant', 'phone' => '+15550100', 'email' => 'test.applicant@example.com', 'job' => (string) (locSettings($l)['jobs'][0] ?? 'Sales representative')];
        $r = one('SELECT * FROM rounds WHERE loc_id = ? AND active = 1 ORDER BY pos LIMIT 1', [$lid]);
        if (preg_match('/^(booked|reminder):(\d+)$/', (string) ($b['tkey'] ?? ''), $m)) $r = one('SELECT * FROM rounds WHERE id = ?', [(int) $m[2]]) ?: $r;
        $iv = $r ? ['id' => 0, 'round_id' => $r['id'], 'start' => $now + 2 * 86400] : null;
        return ['preview' => tplRender($t, $app, $l, $iv, $ME)];
    }

    /* ---- admin ---- */
    if ($action === 'locsave') {
        $lid = (int) $L; need($me, $lid, 'admin'); $l = loc($lid); $s = locSettings($l); $in = (array) ($b['settings'] ?? []);
        foreach (['address' => 300, 'phone' => 40, 'intakeAddress' => 200] as $k => $max) if (isset($in[$k])) $s[$k] = oneLine($in[$k], $max);
        if (isset($in['zip'])) $s['zip'] = preg_match('/^\d{5}$/', trim((string) $in['zip'])) ? trim((string) $in['zip']) : '';
        if (isset($in['tz'])) { if (!in_array($in['tz'], DateTimeZone::listIdentifiers(), true)) fail('That time zone is not one I know (e.g. America/Denver).'); $s['tz'] = $in['tz']; }
        foreach (['jobs', 'sources', 'removal'] as $k) if (isset($in[$k])) { $v = array_values(array_unique(array_filter(array_map(fn($x) => oneLine($x, 80), (array) $in[$k]), fn($x) => $x !== ''))); if (!$v) fail("The $k list can't be empty."); $s[$k] = array_slice($v, 0, 60); }
        if (isset($in['followup'])) foreach (['noanswer', 'lm1', 'lm2', 'maxTries'] as $k) if (isset($in['followup'][$k])) $s['followup'][$k] = max($k === 'maxTries' ? 1 : 0, min(60, (int) $in['followup'][$k]));
        if (isset($in['dup'])) { $s['dup']['days'] = max(1, min(3650, (int) ($in['dup']['days'] ?? 90))); foreach (['phone', 'email', 'namejob'] as $k) $s['dup'][$k] = !empty($in['dup'][$k]); }
        if (isset($in['reminders'])) { $db = (string) ($in['reminders']['dayBefore'] ?? ''); $s['reminders']['dayBefore'] = preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $db) ? $db : ''; $s['reminders']['hoursBefore'] = max(0, min(48, (int) ($in['reminders']['hoursBefore'] ?? 0))); }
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
                $cfg = jenc(['slots' => $slots, 'who' => oneLine($r['cfg']['who'] ?? '', 120), 'where' => oneLine($r['cfg']['where'] ?? '', 300), 'closed' => $closed]);
                if (!empty($r['id'])) { $ex = one('SELECT * FROM rounds WHERE id = ? AND loc_id = ?', [(int) $r['id'], $lid]); if (!$ex) fail('No such round.'); q('UPDATE rounds SET name = ?, pos = ?, cfg = ?, active = ? WHERE id = ?', [$name, $i, $cfg, empty($r['off']) ? 1 : 0, $ex['id']]); }
                else q('INSERT INTO rounds (loc_id, name, pos, cfg, active) VALUES (?,?,?,?,1)', [$lid, $name, $i, $cfg]);
            }
            tplDefaults($lid); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'rounds saved', 'loc' => $lid]);
        });
        return [];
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
                if (!$p) { $code = newCode(); q('INSERT INTO people (name, email, code_hash, at) VALUES (?,?,?,?)', [$name, $email, password_hash($code, PASSWORD_DEFAULT), $now]); $p = one('SELECT * FROM people WHERE id = ?', [(int) db()->lastInsertId()]); }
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
        $code = newCode(); tx(function () use ($p, $code, $ME, $now) { q('UPDATE people SET code_hash = ? WHERE id = ?', [password_hash($code, PASSWORD_DEFAULT), $p['id']]); q('DELETE FROM sessions WHERE person_id = ?', [$p['id']]); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'code reset', 'person' => (int) $p['id']]); });
        return ['code' => $code];
    }
    if ($action === 'spendsave') {
        $lid = (int) $L; need($me, $lid, 'admin'); $m = (string) ($b['month'] ?? ''); $src = oneLine($b['source'] ?? '', 60);
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $m) || $src === '') fail('A month and a source.');
        $amt = round((float) ($b['amount'] ?? 0), 2); if ($amt < 0) fail('Spend can\'t be negative.');
        q('INSERT INTO spend (loc_id, month, source, amount) VALUES (?,?,?,?) ON CONFLICT (loc_id, month, source) DO UPDATE SET amount = excluded.amount', [$lid, $m, $src, $amt]);
        return [];
    }
    if ($action === 'aiset') { if (!$me['owner']) fail('Owner only.', 403); kvSet('ai.on', !empty($b['on'])); logLine('audit.log', ['at' => $now, 'by' => $ME, 'kind' => 'ai setting', 'on' => !empty($b['on'])]); return ['aiOn' => aiOn()]; }
    fail('Unknown action.', 404);
}

/* everything the screens show about one applicant (7 Dec, Matthew for Cai: no AI in the screens in phase 1; the resume read's AI part stays
   behind its OFF setting on the server and is not sent to the page) */
function detail(array $a, array $me): array {
    $l = loc((int) $a['loc_id']); $s = locSettings($l); $x = extra($a);
    $miles = $a['zip'] !== '' && $s['zip'] !== '' ? zipMiles($a['zip'], $s['zip']) : null;
    return ['id' => (int) $a['id'], 'loc_id' => (int) $a['loc_id'], 'loc_name' => $l['name'], 'name' => $a['name'], 'phone' => $a['phone'], 'phoneShow' => showPhone($a['phone']), 'email' => $a['email'],
        'job' => $a['job'], 'source' => $a['source'], 'source_detail' => $a['source_detail'], 'city' => $a['city'], 'zip' => $a['zip'], 'miles' => $miles,
        'applied_at' => (int) $a['applied_at'], 'status' => $a['status'], 'round_id' => $a['round_id'] === null ? null : (int) $a['round_id'], 'owner' => $a['owner'], 'notes' => $a['notes'],
        'next_at' => $a['next_at'] === null ? null : (int) $a['next_at'], 'tries' => (int) $a['tries'], 'removed_reason' => $a['removed_reason'], 'hired_at' => $a['hired_at'], 'left_at' => $a['left_at'], 'left_reason' => $a['left_reason'],
        'resumeEmail' => $x['resumeEmail'] ?? '', 'resumePhone' => $x['resumePhone'] ?? '', 'dupKept' => !empty($x['dupKept']),
        'dups' => in_array($a['status'], ['removed'], true) ? [] : dupFind((int) $a['loc_id'], $a, (int) $a['id']),
        'files' => array_map(fn($f) => ['id' => (int) $f['id'], 'name' => $f['name'], 'size' => (int) $f['size'], 'mime' => $f['mime'], 'text' => mb_substr($f['text'], 0, 20000)], all('SELECT * FROM files WHERE app_id = ? ORDER BY id', [$a['id']])),
        'history' => array_map(fn($h) => ['at' => (int) $h['at'], 'by' => $h['by'], 'kind' => $h['kind'], 'data' => json_decode($h['data'], true)], all('SELECT * FROM history WHERE app_id = ? ORDER BY id DESC', [$a['id']])),
        'calls' => all('SELECT at, by, outcome, note FROM calls WHERE app_id = ? ORDER BY id DESC', [$a['id']]),
        'interviews' => all('SELECT i.id, i.round_id, r.name AS round_name, i.start, i.len, i.status, i.confirmed, i.booked_by, i.booked_at, i.marked_by, i.note FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.app_id = ? ORDER BY i.start DESC', [$a['id']]),
        'outbox' => all('SELECT at, by, trig, channel, dest, subject, body, due_at, status FROM outbox WHERE app_id = ? ORDER BY id DESC', [$a['id']]),
        'may' => ['work' => may($me, (int) $a['loc_id'], 'work'), 'mark' => may($me, (int) $a['loc_id'], 'mark'), 'admin' => may($me, (int) $a['loc_id'], 'admin')]];
}

/* the Call Hub's order: new today first, then follow-ups due, then the oldest untouched, then the rest that are due */
function hubQueue(array $locIds, array $skip): array {
    $now = time(); $tz = tzOf(loc($locIds[0])); $today = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0)->getTimestamp();
    $rows = all("SELECT a.id, a.applied_at, a.processed_at, a.next_at, a.updated, (SELECT COUNT(*) FROM calls c WHERE c.app_id = a.id) AS ncalls FROM applicants a
        WHERE a.loc_id IN (" . inList($locIds) . ") AND a.status IN ('processed','contacting','noshow') AND (a.next_at IS NULL OR a.next_at <= ?)", [$now]);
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
    if (in_array($a['status'], ['new', 'processed', 'noshow'], true)) $set['status'] = 'contacting';
    $tries = (int) $a['tries'] + (in_array($o, TRIES, true) ? 1 : 0); $set['tries'] = $tries;
    $data = ['outcome' => OUTCOMES[$o]] + ($note !== '' ? ['note' => $note] : []);
    if ($o === 'wrong' || $o === 'notint') { $set = ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => $o === 'wrong' ? 'Wrong number' : 'Not interested', 'next_at' => null] + $set; }
    elseif ($o === 'callback') {
        $tz = tzOf(loc((int) $a['loc_id'])); $at = (string) ($b['at'] ?? '');
        $dt = preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/', $at) ? DateTimeImmutable::createFromFormat('Y-m-d\TH:i', $at, $tz) : false;
        if (!$dt) fail('When to call back.'); $set['next_at'] = $dt->getTimestamp(); $data['callBack'] = $at;
    } elseif (in_array($o, TRIES, true)) {
        if ($tries >= (int) $rule['maxTries']) { $set = ['status' => 'removed', 'prev_status' => $a['status'], 'removed_reason' => 'No response', 'next_at' => null] + $set; $data['rule'] = 'removed after ' . $tries . ' tries'; }
        else { $set['next_at'] = $now + max(0, (int) ($rule[$o] ?? 1)) * 86400; }
    }
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $a['id']]);
    $a2 = app((int) $a['id']); hist($a2, $by, 'call', $data);
    if ($o === 'lm1' || $o === 'lm2') queueMsg($a2, $o, $by);
}
function bookSlot(array $a, int $roundId, int $start, string $by, int $now, bool $fromCall): array {
    if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Bring them back first.');
    $r = one('SELECT * FROM rounds WHERE id = ? AND loc_id = ? AND active = 1', [$roundId, $a['loc_id']]); if (!$r) fail('Pick a round.');
    $l = loc((int) $a['loc_id']); $slot = null; foreach (slotsFor($r, $l, 60) as $sl) if ($sl['start'] === $start) { $slot = $sl; break; }
    if (!$slot) fail('That time is not one of the open slots.');
    if ($slot['left'] < 1) fail('That slot is full. Pick another time.', 409);
    $old = one("SELECT * FROM interviews WHERE app_id = ? AND round_id = ? AND status = 'booked'", [$a['id'], $roundId]);
    if ($old && (int) $old['start'] === $start) fail('Already booked for that time.');
    if ($old) { q("UPDATE interviews SET status = 'rescheduled', marked_by = ?, marked_at = ? WHERE id = ?", [$by, $now, $old['id']]); cancelReminders((int) $old['id']); }
    q('INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, booked_by, booked_at) VALUES (?,?,?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $roundId, $start, $slot['len'], 'booked', $by, $now]);
    $iv = one('SELECT * FROM interviews WHERE id = ?', [(int) db()->lastInsertId()]);
    if ($fromCall) q('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $now, $by, 'booked', '']);
    $set = ['status' => 'booked', 'round_id' => $roundId, 'next_at' => null, 'updated' => $now]; if ($a['booked_by'] === '') $set['booked_by'] = $by; if ($a['owner'] === '') $set['owner'] = $by;
    if ($a['status'] === 'new') $set['processed_at'] = $now;
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $a['id']]);
    $a2 = app((int) $a['id']); hist($a2, $by, $old ? 'rescheduled' : 'booked', ['round' => $r['name'], 'start' => $start]);
    queueMsg($a2, $old ? 'rescheduled' : 'booked:' . $roundId, $by, $iv);
    /* reminders, at the location's times, while still ahead */
    $rem = locSettings($l)['reminders']; $tz = tzOf($l);
    if (($rem['dayBefore'] ?? '') !== '') { $d = (new DateTimeImmutable('@' . $start))->setTimezone($tz)->modify('-1 day'); [$hh, $mm] = array_map('intval', explode(':', $rem['dayBefore'])); $t = $d->setTime($hh, $mm)->getTimestamp(); if ($t > $now) queueMsg($a2, 'reminder:' . $roundId, $by, $iv, $t); }
    if ((int) ($rem['hoursBefore'] ?? 0) > 0) { $t = $start - (int) $rem['hoursBefore'] * 3600; if ($t > $now) queueMsg($a2, 'reminder:' . $roundId, $by, $iv, $t); }
    return $iv;
}
function markIv(array $iv, string $st, string $note, string $by, int $now): void {
    if (!in_array($st, ['showed', 'noshow', 'cancelled', 'confirmed'], true)) fail('Showed, no-show, confirmed or cancelled.');
    $a = app((int) $iv['app_id']); $rn = (string) val('SELECT name FROM rounds WHERE id = ?', [$iv['round_id']]);
    if ($st === 'confirmed') { q('UPDATE interviews SET confirmed = 1 WHERE id = ?', [$iv['id']]); hist($a, $by, 'confirmed', ['round' => $rn]); return; }
    if (!in_array($iv['status'], ['booked', 'showed', 'noshow'], true)) fail('That booking was ' . $iv['status'] . '.');
    if ($st !== 'cancelled' && (int) $iv['start'] > $now + 3600) fail('Mark it once the time comes.');
    q('UPDATE interviews SET status = ?, marked_by = ?, marked_at = ?, note = ? WHERE id = ?', [$st, $by, $now, $note, $iv['id']]);
    $set = []; if (!in_array($a['status'], ['hired', 'left', 'removed'], true)) {
        if ($st === 'showed') $set = ['status' => 'showed', 'next_at' => null];
        if ($st === 'noshow') $set = ['status' => 'noshow', 'next_at' => $now];
        if ($st === 'cancelled') $set = ['status' => 'contacting', 'next_at' => $now];
    }
    cancelReminders((int) $iv['id']);
    $set['updated'] = $now; $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $a['id']]);
    $a2 = app((int) $a['id']); hist($a2, $by, $st === 'noshow' ? 'no-show' : $st, ['round' => $rn] + ($note !== '' ? ['note' => $note] : []));
    if ($st === 'noshow') queueMsg($a2, 'noshow', $by, $iv);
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
    $apps = all('SELECT id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, removed_reason, owner, booked_by, hired_at, left_at, left_reason, notes FROM applicants WHERE loc_id = ? ORDER BY id', [$lid]);
    $dt = fn($t) => $t ? date('c', (int) $t) : '';
    foreach ($apps as &$a) foreach (['applied_at', 'hired_at', 'left_at'] as $k) $a[$k] = $dt($a[$k]); unset($a);
    $z->addFromString('applicants.csv', $csv($apps));
    $z->addFromString('calls.csv', $csv(array_map(fn($r) => ['applicant_id' => $r['app_id'], 'at' => $dt($r['at']), 'by' => $r['by'], 'outcome' => OUTCOMES[$r['outcome']] ?? $r['outcome'], 'note' => $r['note']], all('SELECT * FROM calls WHERE loc_id = ? ORDER BY id', [$lid]))));
    $z->addFromString('interviews.csv', $csv(array_map(fn($r) => ['applicant_id' => $r['app_id'], 'round' => $r['round_name'], 'start' => $dt($r['start']), 'status' => $r['status'], 'confirmed' => $r['confirmed'], 'booked_by' => $r['booked_by'], 'booked_at' => $dt($r['booked_at']), 'marked_by' => $r['marked_by'], 'note' => $r['note']], all('SELECT i.*, r.name AS round_name FROM interviews i JOIN rounds r ON r.id = i.round_id WHERE i.loc_id = ? ORDER BY i.id', [$lid]))));
    $z->addFromString('outbox.csv', $csv(array_map(fn($r) => ['applicant_id' => $r['app_id'], 'at' => $dt($r['at']), 'template' => $r['trig'], 'channel' => $r['channel'], 'to' => $r['dest'], 'subject' => $r['subject'], 'body' => $r['body'], 'due' => $dt($r['due_at']), 'status' => $r['status']], all('SELECT * FROM outbox WHERE loc_id = ? ORDER BY id', [$lid]))));
    foreach (all('SELECT * FROM files WHERE loc_id = ? AND app_id IS NOT NULL ORDER BY id', [$lid]) as $f) { $p = DATA_DIR . '/files/' . $lid . '/' . basename($f['stored']); if (is_file($p)) $z->addFile($p, 'resumes/' . $f['app_id'] . '-' . $f['id'] . '-' . preg_replace('/[^A-Za-z0-9._ -]/', '_', $f['name'])); }
    $z->close(); logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'export', 'loc' => $lid, 'applicants' => count($apps)]);
    header('Content-Type: application/zip'); header('Content-Disposition: attachment; filename="hiring-export-' . $l['slug'] . '-' . date('Y-m-d') . '.zip"'); header('Content-Length: ' . filesize($tmp));
    readfile($tmp); @unlink($tmp); exit;
}

/* the request, once every constant above is defined */
try { out(['ok' => true] + handle($action, $isPost, is_array($body) ? $body : [])); }
catch (HireFail $e) { http_response_code($e->getCode() ?: 400); out(['ok' => false, 'error' => $e->getMessage()]); }
catch (Throwable $e) { error_log('hiring desk: ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine()); http_response_code(500); out(['ok' => false, 'error' => 'The desk hit a problem. Try again.']); }
