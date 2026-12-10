<?php
/* Design studio (10 Dec 2026). Cammie (Peak's marketing) asked for a graphic-design builder: chat to J.A.R.V.I.S., get social posts and
   flyers in Peak's brand kit (Cyan #23C5E2, Navy #1F3D67, the logos unaltered), real photos only (uploaded, or named from Peak's Drive),
   export in many sizes, a library with folders, and Send to Posts. Build .6 was a demo; build .7 makes it real for Matthew alone (Matthew,
   10 Dec: "take the image builder we just built out of demo for me so i can test it out").

   What is real (actions, all from the page only):
     dslib                  the library: designs and folders (Matthew sees every design; anyone else, later, only their own), the Drive
                            photo cache's state, this month's chat spend
     dssave {design, thumb} save a design's recipe (layout, words, size, colour, photo reference, the real-photo tick) and its thumbnail
     dsrename / dsmove / dsdel / dsrestore {id, ...}   one of your own designs; a deleted one waits 30 days in the bin, then goes
     dsfolder {op: new|rename|del, id, name}           your own folders (deleting one leaves its designs under No folder)
     dsupload {data, name}  a photo from the phone or computer: images only (JPG, PNG, WEBP), 15 MB at most, decoded and drawn again here
                            (GD), so nothing of the original file survives: no EXIF, no GPS, no camera data
     dsimg ?k=u|d|dt|t&f=  one picture: your upload, a Drive photo (or its small copy), a design's thumbnail
     dsdrive ?q=&folder=   Peak's Drive photos ("Peak Brand & Marketing Library"), READ ONLY: a copy the cloud computer makes on a timer
                            (tools/design-drive-sync.sh) into peak-design-drive/ beside public_html; nothing here can reach the Drive itself
     dschat {message, design, history}   J.A.R.V.I.S. changes the layout, size, colour (brand kit only), words, or picks a Drive photo by
                            name (assistant-private/design-chat.php: Claude Haiku 5.5 on the J.A.R.V.I.S. key, usage counted as "design").
                            It never makes or changes a picture: an ask for one is turned down here before any model is called.
     dsposts {id, png, caption}   Send to Posts: a DRAFT in Peak Posts (/posts-9f88b1/), made through Posts' own drafter sign-in (the Peak home
                            handoff at level draft: drafts only, never approves). Unscheduled, so it waits for an approver; Peak Posts is
                            held (Facebook and Instagram), so nothing publishes even when approved.
     dsteam                 Matthew's switch for Cammie (design-team.json, missing = Off). Off: Cammie gets nothing, as before.
   Who: Matthew alone (his own sign-in, IN_OWNER), by his standing rule of 10 Dec ("all the build that are complete with cammie and tyler keep
   hidden until I can review it myself"). The switch (his own login only) would give Cammie the tile and her own library, uploads, the Drive
   photos and downloads; the chat and Send to Posts stay his until he decides. Never through J.A.R.V.I.S. (php desk.php as), never while
   seeing through someone's eyes (X-View-As), never Claude Check.
   Data: peak-desk-data/design/ (0700; files 0600): lib.json, uploads/, thumbs/, usage.log, posts.log. In the nightly server backup with
   the rest of peak-desk-data. The Drive copy is not (it comes back from the Drive). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const DS_ACTIONS = ['dslib', 'dssave', 'dsrename', 'dsmove', 'dsdel', 'dsrestore', 'dsfolder', 'dsupload', 'dsimg', 'dsdrive', 'dschat', 'dsposts', 'dsteam'];
const DS_TEAM = ['Cammie'];                 /* who the switch would open it to (exact account names); nobody else, ever */
const DS_TEAM_FILE = 'design-team.json';
const DS_TPLS = ['event', 'split', 'statement', 'flyer', 'slide'];
const DS_SIZES = ['ig-square' => [1080, 1080], 'ig-portrait' => [1080, 1350], 'story' => [1080, 1920], 'fb' => [1200, 630], 'letter' => [2550, 3300], 'tabloid' => [3300, 5100], 'slide' => [1920, 1080], 'custom' => [0, 0]];
const DS_POST_SIZES = ['ig-square', 'ig-portrait', 'fb'];   /* what Send to Posts takes: sizes Facebook and Instagram feed posts accept */
const DS_THEMES = ['navy', 'black', 'gray'];
const DS_UPLOAD_MAX = 15 * 1024 * 1024;
const DS_PHOTO_EDGE = 2400;                 /* an upload is kept at most this long on its long side */
const DS_BIN_DAYS = 30;
const DS_CHAT_DAY = 150;                    /* chat messages a day (a runaway guard, not a budget) */
const DS_POSTS_URL = 'https://traverseplatforms.com/posts-9f88b1/api/cal.php';

function dsTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function dsOwner(string $me): bool { return function_exists('inIsOwner') && inIsOwner($me) && $me !== 'Claude Check'; }
function dsTeamConf(): array { $j = jread(DS_TEAM_FILE, null); return is_array($j) ? $j : []; }
function dsTeamOn(): bool { return (dsTeamConf()['on'] ?? false) === true; }
function dsTeamMember(string $me): bool { return in_array(trim($me), DS_TEAM, true); }
/** who may open the studio: Matthew; Cammie only while his switch is on */
function dsMay(string $me): bool { return dsOwner($me) || (dsTeamMember($me) && dsTeamOn()); }
function dsDir(string $sub = ''): string {
    $d = DATA_DIR . '/design'; if (!is_dir($d)) @mkdir($d, 0700, true); @chmod($d, 0700);
    if ($sub !== '') { $d .= '/' . $sub; if (!is_dir($d)) @mkdir($d, 0700, true); }
    return $d;
}
function dsDriveDir(): string { return (dsTest() ? (string) getenv('DESK_DS_DRIVE') : '') ?: dirname(__DIR__, 3) . '/peak-design-drive'; }
function dsUploadMax(): int { $t = dsTest() ? (int) getenv('DESK_DS_MAX_MB') : 0; return $t > 0 ? $t * 1024 * 1024 : DS_UPLOAD_MAX; }   /* the test server's PHP takes 8 MB at most, so its limit is set lower */
function dsTool(): string { return (dsTest() ? (string) getenv('DESK_DS_TOOL') : '') ?: dirname(__DIR__, 3) . '/assistant-private/design-chat.php'; }
function dsPostsUrl(): string { return (dsTest() ? (string) getenv('DESK_DS_POSTS') : '') ?: DS_POSTS_URL; }
function dsPut(string $f, string $bytes): bool { $t = $f . '.' . bin2hex(random_bytes(4)) . '.tmp'; if (file_put_contents($t, $bytes) !== strlen($bytes)) { @unlink($t); return false; } @chmod($t, 0600); return rename($t, $f); }
function dsLog(string $f, array $row): void { $p = dsDir() . '/' . $f; @file_put_contents($p, json_encode($row + ['at' => time()], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); @chmod($p, 0600); }

/* ---- the library: one file, changed under a lock ---- */
function dsRead(): array { $j = json_decode((string) @file_get_contents(dsDir() . '/lib.json'), true); $j = is_array($j) ? $j : []; return $j + ['designs' => [], 'folders' => [], 'uploads' => []]; }
function dsEdit(callable $fn) {
    $lk = fopen(dsDir() . '/lib.lock', 'c'); flock($lk, LOCK_EX);
    try { $L = dsRead(); $r = $fn($L); if (!dsPut(dsDir() . '/lib.json', (string) json_encode($L, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE))) fail('Not saved. Try again.', 500); return $r; }
    finally { flock($lk, LOCK_UN); fclose($lk); }
}
function dsSees(string $me, array $x): bool { return dsOwner($me) || strcasecmp((string) ($x['owner'] ?? ''), $me) === 0; }
function dsMine(string $me, array $x): bool { return strcasecmp((string) ($x['owner'] ?? ''), $me) === 0; }
function dsId(): string { return bin2hex(random_bytes(8)); }
function dsStr($v, int $max): string { $s = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', (string) $v) ?? ''; return mb_substr(trim($s), 0, $max); }
function dsFind(array &$L, string $id): ?int { foreach ($L['designs'] as $i => $d) if (($d['id'] ?? '') === $id) return $i; return null; }

/* ---- the Drive copy (read only; the cloud computer writes it) ---- */
function dsDriveIndex(): array {
    static $ix = null; if ($ix !== null) return $ix;
    $j = json_decode((string) @file_get_contents(dsDriveDir() . '/index.json'), true);
    $ix = is_array($j) ? $j + ['photos' => [], 'at' => 0, 'skipped' => []] : ['photos' => [], 'at' => 0, 'skipped' => []];
    $by = []; foreach ((array) $ix['photos'] as $p) if (is_array($p) && preg_match('/^[a-f0-9]{16}$/', (string) ($p['id'] ?? ''))) $by[$p['id']] = $p;
    $ix['photos'] = $by; return $ix;
}
function dsDrivePhoto(string $id): ?array { return dsDriveIndex()['photos'][$id] ?? null; }
/** Drive photos matching some words (every word in the name or folder), best first */
function dsDriveSearch(string $q, string $folder = '', int $max = 60): array {
    $w = array_values(array_filter(preg_split('/[^a-z0-9]+/', mb_strtolower($q)) ?: [], fn($t) => strlen($t) >= 2)); $out = [];
    foreach (dsDriveIndex()['photos'] as $p) {
        if ($folder !== '' && (string) ($p['folder'] ?? '') !== $folder) continue;
        $hay = mb_strtolower((string) ($p['name'] ?? '') . ' ' . (string) ($p['folder'] ?? '')); $n = 0;
        foreach ($w as $t) if (str_contains($hay, $t)) $n++;
        if ($w && $n < count($w)) continue;
        $out[] = [$n, (string) ($p['mtime'] ?? ''), $p];
    }
    usort($out, fn($a, $b) => [$b[0], $b[1]] <=> [$a[0], $a[1]]);
    return array_map(fn($x) => $x[2], array_slice($out, 0, $max));
}
/** for the chat: Drive photos that share any word with the message (scored), plus the current one */
function dsDriveHints(string $msg, int $max = 40): array {
    $stop = ['the', 'and', 'for', 'with', 'use', 'make', 'from', 'photo', 'picture', 'image', 'post', 'that', 'this', 'one', 'please', 'can', 'you', 'our', 'peak', 'pickleball', 'jpg', 'png', 'new', 'put', 'add'];
    $w = array_values(array_diff(array_filter(preg_split('/[^a-z0-9]+/', mb_strtolower($msg)) ?: [], fn($t) => strlen($t) >= 3), $stop)); if (!$w) return [];
    $sc = [];
    foreach (dsDriveIndex()['photos'] as $p) { $hay = mb_strtolower((string) $p['name'] . ' ' . (string) ($p['folder'] ?? '')); $n = 0; foreach ($w as $t) if (str_contains($hay, $t)) $n++; if ($n) $sc[] = [$n, $p]; }
    usort($sc, fn($a, $b) => $b[0] <=> $a[0]);
    return array_map(fn($x) => $x[1], array_slice($sc, 0, $max));
}

/* ---- pictures: decoded and drawn again with GD, so no metadata of the original survives ---- */
function dsDecodeData(string $data, int $max): ?string {
    if (!preg_match('#^data:image/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$#', $data, $m)) return null;
    $b = base64_decode(preg_replace('/\s+/', '', $m[2]), true); return is_string($b) && $b !== '' && strlen($b) <= $max ? $b : null;
}
/** bytes -> a fresh GD image (orientation applied, alpha flattened onto white), or an error string */
function dsGd(string $bytes) {
    $info = @getimagesizefromstring($bytes);
    if (!$info || !in_array($info[2] ?? 0, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) return 'That isn’t a photo the studio takes. Use a JPG, PNG or WEBP (on an iPhone, Photos shares a JPG).';
    if ($info[0] < 32 || $info[1] < 32 || $info[0] > 12000 || $info[1] > 12000 || $info[0] * $info[1] > 60e6) return 'That picture is too small or too large.';
    $im = @imagecreatefromstring($bytes); if (!$im) return 'That picture couldn’t be read.';
    if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
        $t = tempnam(sys_get_temp_dir(), 'dsx'); file_put_contents($t, $bytes); $ex = @exif_read_data($t); @unlink($t);
        $o = (int) ($ex['Orientation'] ?? 1);
        if (in_array($o, [3, 6, 8], true)) { $r = imagerotate($im, [3 => 180, 6 => -90, 8 => 90][$o], 0); if ($r) { imagedestroy($im); $im = $r; } }
    }
    $w = imagesx($im); $h = imagesy($im); $out = imagecreatetruecolor($w, $h); imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));
    imagecopy($out, $im, 0, 0, 0, 0, $w, $h); imagedestroy($im); return $out;
}
function dsScaled($im, int $edge) {
    $w = imagesx($im); $h = imagesy($im); $k = min(1, $edge / max($w, $h)); if ($k >= 1) return $im;
    $nw = max(1, (int) round($w * $k)); $nh = max(1, (int) round($h * $k)); $o = imagecreatetruecolor($nw, $nh);
    imagecopyresampled($o, $im, 0, 0, 0, 0, $nw, $nh, $w, $h); imagedestroy($im); return $o;
}
function dsJpeg($im, int $q): string { ob_start(); imagejpeg($im, null, $q); return (string) ob_get_clean(); }

function dsPhotoIn($p, string $owner, array $L): ?array {
    if (!is_array($p)) return null;
    $kind = (string) ($p['kind'] ?? ''); $ref = (string) ($p['ref'] ?? '');
    if ($kind === 'upload') {
        $u = $L['uploads'][$ref] ?? null;
        if (!preg_match('/^[a-f0-9]{24}$/', $ref) || !$u || !is_file(dsDir('uploads') . '/' . $ref . '.jpg')) fail('That uploaded photo isn’t on the server any more. Upload it again.', 409);
        if (strcasecmp((string) $u['owner'], $owner) !== 0 && !dsOwner($owner)) fail('That photo isn’t yours.', 403);
        return ['kind' => 'upload', 'ref' => $ref, 'name' => dsStr($u['name'] ?? 'Upload', 120), 'w' => (int) $u['w'], 'h' => (int) $u['h']];
    }
    if ($kind === 'drive') {
        $d = preg_match('/^[a-f0-9]{16}$/', $ref) ? dsDrivePhoto($ref) : null; if (!$d) fail('That Drive photo isn’t in the studio’s copy of the Drive.', 409);
        return ['kind' => 'drive', 'ref' => $ref, 'name' => dsStr($d['name'] ?? '', 160), 'folder' => dsStr($d['folder'] ?? '', 200), 'w' => (int) ($d['w'] ?? 0), 'h' => (int) ($d['h'] ?? 0)];
    }
    return null;
}
/** a design's recipe as sent by the page, checked and trimmed */
function dsRecipe(array $d, string $owner, array $L): array {
    $tpl = (string) ($d['tpl'] ?? ''); if (!in_array($tpl, DS_TPLS, true)) fail('No such layout.');
    $size = (string) ($d['size'] ?? ''); if (!isset(DS_SIZES[$size])) fail('No such size.');
    $theme = (string) ($d['theme'] ?? 'navy'); if (!in_array($theme, DS_THEMES, true)) $theme = 'navy';
    $t = (array) ($d['txt'] ?? []);
    $folder = (string) ($d['folder'] ?? ''); if ($folder !== '' && !array_filter($L['folders'], fn($f) => $f['id'] === $folder && dsMine($owner, $f))) $folder = '';
    return ['name' => dsStr($d['name'] ?? '', 80) ?: 'Untitled', 'folder' => $folder, 'tpl' => $tpl, 'size' => $size, 'theme' => $theme,
        'cw' => max(200, min(6000, (int) ($d['cw'] ?? 1500))), 'ch' => max(200, min(6000, (int) ($d['ch'] ?? 1000))),
        'txt' => ['kicker' => dsStr($t['kicker'] ?? '', 120), 'head' => dsStr($t['head'] ?? '', 200), 'sub' => dsStr($t['sub'] ?? '', 300), 'details' => mb_substr(str_replace("\r", '', dsStr($t['details'] ?? '', 400)), 0, 400)],
        'photo' => dsPhotoIn($d['photo'] ?? null, $owner, $L), 'real' => !empty($d['real'])];
}
function dsView(array $x): array { return array_intersect_key($x, array_flip(['id', 'owner', 'folder', 'name', 'tpl', 'size', 'theme', 'cw', 'ch', 'txt', 'photo', 'real', 'created', 'updated', 'thumb', 'posts', 'deleted'])); }
/** drop what the bin has kept past 30 days, and uploads no design uses after 2 days */
function dsSweep(array &$L): void {
    $now = time(); $keep = [];
    foreach ($L['designs'] as $d) { if (!empty($d['deleted']) && (int) $d['deleted'] < $now - DS_BIN_DAYS * 86400) { @unlink(dsDir('thumbs') . '/' . $d['id'] . '.jpg'); continue; } $keep[] = $d; }
    $L['designs'] = $keep; $used = [];
    foreach ($L['designs'] as $d) if (($d['photo']['kind'] ?? '') === 'upload') $used[$d['photo']['ref']] = 1;
    foreach ($L['uploads'] as $ref => $u) if (!isset($used[$ref]) && (int) ($u['at'] ?? 0) < $now - 2 * 86400) { @unlink(dsDir('uploads') . '/' . $ref . '.jpg'); unset($L['uploads'][$ref]); }
}
function dsSpent(): array {
    $m = date('Y-m'); $usd = 0.0; $n = 0; $today = 0; $d0 = strtotime('today');
    foreach (logRows('design/usage.log') as $r) { if (date('Y-m', (int) ($r['at'] ?? 0)) === $m) { $usd += (float) ($r['usd'] ?? 0); $n++; } if ((int) ($r['at'] ?? 0) >= $d0) $today++; }
    return ['usd' => round($usd, 4), 'n' => $n, 'today' => $today];
}

/* ---- the page's calls (desk.php sends ds* here from the page only; handleIn refuses them through php desk.php as) ---- */
function dsAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (defined('DESK_VIA')) fail('The Design studio is Matthew’s own, from the page, never through J.A.R.V.I.S.', 403);
    if (defined('DESK_VIEWER') || trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '') fail('The Design studio opens on your own sign-in only.', 403);
    if ($action === 'dsteam') return dsTeamAction($isPost, $body, $ME);
    if (!dsMay($ME)) fail('Not available on this account.', 403);
    $own = dsOwner($ME);
    if ($action === 'dsimg') dsImg($ME);
    if ($action === 'dslib') {
        $L = dsEdit(function (array &$L) { dsSweep($L); return $L; });
        $ix = dsDriveIndex(); $folders = [];
        foreach ($ix['photos'] as $p) { $f = (string) ($p['folder'] ?? ''); $folders[$f] = ($folders[$f] ?? 0) + 1; }
        ksort($folders);
        return ['ok' => true, 'me' => $ME, 'owner' => $own, 'chat' => $own, 'posts' => $own,
            'designs' => array_values(array_map('dsView', array_filter($L['designs'], fn($d) => dsSees($ME, $d)))),
            'folders' => array_values(array_filter($L['folders'], fn($f) => dsSees($ME, $f))),
            'drive' => ['at' => (int) $ix['at'], 'n' => count($ix['photos']), 'folders' => array_map(fn($k, $v) => ['path' => (string) $k, 'n' => $v], array_keys($folders), $folders), 'skipped' => (array) ($ix['skipped'] ?? [])],
            'postSizes' => DS_POST_SIZES] + ($own ? ['spent' => dsSpent(), 'team' => ['on' => dsTeamOn(), 'who' => DS_TEAM]] : []);
    }
    if ($action === 'dsdrive') {
        $q = dsStr($_GET['q'] ?? '', 100); $f = dsStr($_GET['folder'] ?? '', 300);
        $all = dsDriveSearch($q, $f, 2000); $off = max(0, (int) ($_GET['off'] ?? 0));
        return ['ok' => true, 'n' => count($all), 'photos' => array_map(fn($p) => array_intersect_key($p, array_flip(['id', 'name', 'folder', 'w', 'h'])), array_slice($all, $off, 60)), 'more' => count($all) > $off + 60];
    }
    if (!$isPost) fail('POST required', 405);
    if ($action === 'dsupload') return dsUpload($body, $ME);
    if ($action === 'dssave') return dsSave($body, $ME);
    if ($action === 'dsfolder') return dsFolder($body, $ME);
    if ($action === 'dschat') { if (!$own) fail('The chat is Matthew’s for now.', 403); return dsChat($body, $ME); }
    if ($action === 'dsposts') { if (!$own) fail('Send to Posts is Matthew’s for now.', 403); return dsPosts($body, $ME); }
    $id = (string) ($body['id'] ?? ''); if (!preg_match('/^[a-f0-9]{16}$/', $id)) fail('No such design.', 404);
    return dsEdit(function (array &$L) use ($action, $id, $body, $ME) {
        $i = dsFind($L, $id); if ($i === null || !dsSees($ME, $L['designs'][$i])) fail('No such design.', 404);
        $d = &$L['designs'][$i]; if (!dsMine($ME, $d)) fail('That design is ' . $d['owner'] . '’s: open it and save a copy of your own.', 403);
        if ($action === 'dsrename') { $n = dsStr($body['name'] ?? '', 80); if ($n === '') fail('Give it a name.'); $d['name'] = $n; }
        elseif ($action === 'dsmove') { $f = (string) ($body['folder'] ?? ''); if ($f !== '' && !array_filter($L['folders'], fn($x) => $x['id'] === $f && dsMine($ME, $x))) fail('No such folder.', 404); $d['folder'] = $f; }
        elseif ($action === 'dsdel') $d['deleted'] = time();
        elseif ($action === 'dsrestore') unset($d['deleted']);
        else fail('Unknown action.', 404);
        $d['updated'] = time(); return ['ok' => true, 'design' => dsView($d)];
    });
}
function dsTeamAction(bool $isPost, array $body, string $ME): array {
    if (!dsOwner($ME)) fail('Only Matthew opens the Design studio to Peak’s team, on his own login.', 403);
    if ($isPost) {
        if (!array_key_exists('on', $body) || !is_bool($body['on'])) fail('On or off?');
        $js = (string) json_encode(['on' => $body['on'], 'by' => $ME, 'at' => time()]);
        if (!dsPut(DATA_DIR . '/' . DS_TEAM_FILE, $js)) fail('Not saved.', 500);
        dsLog('posts.log', ['t' => 'team', 'on' => $body['on'], 'by' => $ME]);
    }
    $c = dsTeamConf();
    return ['ok' => true, 'on' => ($c['on'] ?? false) === true, 'by' => (string) ($c['by'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'who' => DS_TEAM];
}
function dsImg(string $ME): void {
    $k = (string) ($_GET['k'] ?? ''); $f = (string) ($_GET['f'] ?? ''); $path = ''; $type = 'image/jpeg';
    if ($k === 'u' && preg_match('/^[a-f0-9]{24}$/', $f)) { $u = dsRead()['uploads'][$f] ?? null; if ($u && (dsOwner($ME) || strcasecmp((string) $u['owner'], $ME) === 0)) $path = dsDir('uploads') . '/' . $f . '.jpg'; }
    elseif (($k === 'd' || $k === 'dt') && preg_match('/^[a-f0-9]{16}$/', $f) && ($p = dsDrivePhoto($f))) {
        $ext = ($p['ext'] ?? 'jpg') === 'png' ? 'png' : 'jpg'; $path = dsDriveDir() . '/' . ($k === 'd' ? 'files/' . $f . '.' . $ext : 'thumbs/' . $f . '.jpg'); if ($k === 'd' && $ext === 'png') $type = 'image/png';
    } elseif ($k === 't' && preg_match('/^[a-f0-9]{16}$/', $f)) { $L = dsRead(); $i = dsFind($L, $f); if ($i !== null && dsSees($ME, $L['designs'][$i])) $path = dsDir('thumbs') . '/' . $f . '.jpg'; }
    if ($path === '' || !is_file($path)) fail('No such picture.', 404);
    header_remove('Content-Type'); header('Content-Type: ' . $type); header('Content-Length: ' . filesize($path)); header('Cache-Control: private, max-age=3600'); header('X-Content-Type-Options: nosniff');
    readfile($path); exit;
}
function dsUpload(array $body, string $ME): array {
    $raw = dsDecodeData((string) ($body['data'] ?? ''), dsUploadMax());
    if ($raw === null) fail('That isn’t a photo the studio takes (JPG, PNG or WEBP, up to 15 MB).', 415);
    $im = dsGd($raw); if (is_string($im)) fail($im, 415);
    $im = dsScaled($im, DS_PHOTO_EDGE); $w = imagesx($im); $h = imagesy($im); $jpg = dsJpeg($im, 86); imagedestroy($im);
    $ref = bin2hex(random_bytes(12)); if (!dsPut(dsDir('uploads') . '/' . $ref . '.jpg', $jpg)) fail('Not saved. Try again.', 500);
    $name = dsStr(preg_replace('/\.[A-Za-z0-9]{2,5}$/', '', (string) ($body['name'] ?? '')) ?? '', 80) ?: 'Upload';
    dsEdit(function (array &$L) use ($ref, $ME, $name, $w, $h, $jpg) { $L['uploads'][$ref] = ['owner' => $ME, 'at' => time(), 'name' => $name, 'w' => $w, 'h' => $h, 'bytes' => strlen($jpg)]; });
    return ['ok' => true, 'photo' => ['kind' => 'upload', 'ref' => $ref, 'name' => $name, 'w' => $w, 'h' => $h], 'bytes' => strlen($jpg)];
}
function dsSave(array $body, string $ME): array {
    $thumb = null;
    if (isset($body['thumb']) && $body['thumb'] !== '') {
        $raw = dsDecodeData((string) $body['thumb'], 3 * 1024 * 1024); $im = $raw === null ? null : dsGd($raw);
        if ($im && !is_string($im)) { $im = dsScaled($im, 640); $thumb = dsJpeg($im, 82); imagedestroy($im); }
    }
    $d = (array) ($body['design'] ?? []); $id = (string) ($d['id'] ?? '');
    return dsEdit(function (array &$L) use ($d, $id, $ME, $thumb) {
        $rec = dsRecipe($d, $ME, $L); $i = $id !== '' && preg_match('/^[a-f0-9]{16}$/', $id) ? dsFind($L, $id) : null; $now = time(); $copy = false;
        if ($i !== null && dsSees($ME, $L['designs'][$i]) && dsMine($ME, $L['designs'][$i]) && empty($L['designs'][$i]['deleted'])) { $L['designs'][$i] = $rec + ['id' => $id, 'owner' => $L['designs'][$i]['owner'], 'created' => $L['designs'][$i]['created'], 'posts' => $L['designs'][$i]['posts'] ?? [], 'updated' => $now]; $x = &$L['designs'][$i]; }
        else { $copy = $i !== null; $L['designs'][] = $rec + ['id' => dsId(), 'owner' => $ME, 'created' => $now, 'updated' => $now, 'posts' => []]; $x = &$L['designs'][count($L['designs']) - 1]; }
        if ($thumb !== null && dsPut(dsDir('thumbs') . '/' . $x['id'] . '.jpg', $thumb)) $x['thumb'] = $now;
        return ['ok' => true, 'design' => dsView($x), 'copy' => $copy];
    });
}
function dsFolder(array $body, string $ME): array {
    $op = (string) ($body['op'] ?? ''); $name = dsStr($body['name'] ?? '', 60); $id = (string) ($body['id'] ?? '');
    return dsEdit(function (array &$L) use ($op, $name, $id, $ME) {
        if ($op === 'new') { if ($name === '') fail('Give the folder a name.'); $f = ['id' => dsId(), 'owner' => $ME, 'name' => $name, 'at' => time()]; $L['folders'][] = $f; return ['ok' => true, 'folder' => $f]; }
        $k = null; foreach ($L['folders'] as $j => $f) if ($f['id'] === $id && dsMine($ME, $f)) $k = $j;
        if ($k === null) fail('No such folder.', 404);
        if ($op === 'rename') { if ($name === '') fail('Give the folder a name.'); $L['folders'][$k]['name'] = $name; return ['ok' => true, 'folder' => $L['folders'][$k]]; }
        if ($op === 'del') { foreach ($L['designs'] as &$d) if (($d['folder'] ?? '') === $id) $d['folder'] = ''; unset($d); array_splice($L['folders'], $k, 1); return ['ok' => true]; }
        fail('Unknown folder change.'); return [];
    });
}
/* the chat: an ask to make or change a picture is turned down here, before any model is called */
const DS_IMG_ASK = [
    '/\b(generate|create|make|draw|paint|render|produce|imagine|fake|design)\s+(me\s+|us\s+)?(a\s+|an\s+|some\s+|the\s+|another\s+|new\s+)*(ai\s+|new\s+|fake\s+|realistic\s+)*(photo|picture|image|pic|illustration|drawing|painting|artwork|photograph)s?\b/i',
    '/\b(edit|retouch|photoshop|airbrush|erase|upscale|enhance|recolou?r|extend|expand|outpaint|inpaint|alter|manipulate|brighten|sharpen|blur|filter)\b[^.?!]{0,30}\b(photo|picture|image|pic|background|face|faces|sky|people|person)\b/i',
    '/\b(remove|erase|add|insert|put|paste)\b[^.?!]{0,30}\b(from|to|into|in|onto)\s+(the\s+|this\s+|that\s+)?(photo|picture|image|pic)\b/i',
    '/\b(ai[- ]?(generated|made|photo|picture|image|art)|midjourney|dall-?e|stable diffusion|text[- ]to[- ]image|nano banana|imagen)\b/i',
];
function dsImageAsk(string $m): bool { foreach (DS_IMG_ASK as $rx) if (preg_match($rx, $m)) return true; return false; }
function dsChat(array $body, string $ME): array {
    $msg = dsStr($body['message'] ?? '', 1200); if ($msg === '') fail('Write a message first.');
    $no = 'I don’t make or change pictures. Peak’s posts use real photos only, so Facebook never labels them as AI. Upload a real photo, or tell me which one in the Peak Drive to use, and I’ll do the layout and the words.';
    if (dsImageAsk($msg)) { dsLog('usage.log', ['by' => $ME, 'model' => 'none', 'refused' => 'image', 'usd' => 0]); return ['ok' => true, 'reply' => $no, 'refused' => 'image', 'changes' => (object) []]; }
    if (dsSpent()['today'] >= DS_CHAT_DAY) fail('That’s ' . DS_CHAT_DAY . ' chat messages today. The chat opens again tomorrow; everything else still works.', 429);
    $d = (array) ($body['design'] ?? []); $cur = '';
    if (is_array($d['photo'] ?? null) && ($d['photo']['kind'] ?? '') === 'drive' && ($p = dsDrivePhoto((string) ($d['photo']['ref'] ?? '')))) $cur = (string) $p['name'];
    $hints = dsDriveHints($msg . ' ' . implode(' ', array_map(fn($h) => is_array($h) && ($h['who'] ?? '') === 'me' ? (string) ($h['text'] ?? '') : '', array_slice((array) ($body['history'] ?? []), -2))));
    $req = ['message' => $msg, 'history' => array_slice(array_values(array_filter((array) ($body['history'] ?? []), 'is_array')), -8),
        'design' => ['tpl' => (string) ($d['tpl'] ?? ''), 'size' => (string) ($d['size'] ?? ''), 'theme' => (string) ($d['theme'] ?? 'navy'), 'txt' => (array) ($d['txt'] ?? []), 'photo' => $cur],
        'photos' => array_map(fn($p) => ['name' => (string) $p['name'], 'folder' => (string) ($p['folder'] ?? '')], $hints)];
    $tool = dsTool(); if (!is_file($tool)) fail('J.A.R.V.I.S. isn’t set up for the studio on this server yet.', 503);
    $pr = @proc_open([deskPhp(), $tool], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes); if (!is_resource($pr)) fail('J.A.R.V.I.S. couldn’t start. Try again.', 500);
    fwrite($pipes[0], (string) json_encode($req, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); fclose($pipes[0]);
    $out = (string) stream_get_contents($pipes[1]); $err = (string) stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]); proc_close($pr);
    $lines = array_values(array_filter(explode("\n", trim($out)), 'strlen')); $j = $lines ? json_decode((string) end($lines), true) : null;
    if (!is_array($j)) { error_log('peak design chat: ' . mb_substr($err . ' ' . $out, 0, 300)); fail('J.A.R.V.I.S. hit a problem. Try again.', 502); }
    if (empty($j['ok'])) fail((string) ($j['error'] ?? 'J.A.R.V.I.S. didn’t answer. Try again.'), 502);
    dsLog('usage.log', ['by' => $ME, 'model' => (string) ($j['model'] ?? ''), 'in' => (int) ($j['in'] ?? 0), 'out' => (int) ($j['out'] ?? 0), 'usd' => (float) ($j['usd'] ?? 0)] + (!empty($j['refused_image']) ? ['refused' => 'image'] : []));
    $ch = []; $c = (array) ($j['changes'] ?? []);
    if (isset($c['tpl']) && in_array($c['tpl'], DS_TPLS, true)) $ch['tpl'] = $c['tpl'];
    if (isset($c['size']) && isset(DS_SIZES[$c['size']])) $ch['size'] = $c['size'];
    if (isset($c['theme']) && in_array($c['theme'], DS_THEMES, true)) $ch['theme'] = $c['theme'];
    foreach (['kicker' => 120, 'head' => 200, 'sub' => 300, 'details' => 400] as $k => $max) if (isset($c[$k]) && is_string($c[$k])) $ch['txt'][$k] = mb_substr(str_replace("\r", '', (string) $c[$k]), 0, $max);
    if (empty($j['refused_image']) && isset($c['photo']) && is_string($c['photo'])) foreach ($hints as $p) if ($p['name'] === $c['photo']) { $ch['photo'] = ['kind' => 'drive', 'ref' => $p['id'], 'name' => (string) $p['name'], 'folder' => (string) ($p['folder'] ?? ''), 'w' => (int) ($p['w'] ?? 0), 'h' => (int) ($p['h'] ?? 0)]; break; }
    return ['ok' => true, 'reply' => dsStr($j['reply'] ?? '', 800) ?: 'Done.', 'changes' => (object) $ch] + (!empty($j['refused_image']) ? ['refused' => 'image'] : []) + ['model' => (string) ($j['model'] ?? '')];
}

/* ---- Send to Posts: a draft in Peak Posts, through Posts' own drafter sign-in ---- */
function dsHttp(string $url, array $o): array {
    $h = curl_init($url); $hdrs = [];
    curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 40, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_POST => true,
        CURLOPT_HEADERFUNCTION => function ($c, $l) use (&$hdrs) { $hdrs[] = trim($l); return strlen($l); }] + $o);
    $b = curl_exec($h); $code = (int) curl_getinfo($h, CURLINFO_RESPONSE_CODE); curl_close($h);
    return [$code, $hdrs, is_string($b) ? $b : ''];
}
function dsPostsDraft(array $x, string $png, string $caption, string $ME): array {
    if (!function_exists('handoffKey') || !function_exists('handoffMake')) fail('Posts can’t be reached from here.', 500);
    $key = handoffKey(); if ($key === null) fail('Posts can’t be reached right now. Try again.', 500);
    $base = dsPostsUrl(); $tok = handoffMake('posts', $ME, $key, 'draft');
    [$c1, $h1] = dsHttp($base . '?action=handoff', [CURLOPT_POSTFIELDS => http_build_query(['h' => $tok])]);
    $ck = ''; foreach ($h1 as $l) if (preg_match('/^set-cookie:\s*(postcal=[a-f0-9]+)/i', $l, $m)) $ck = $m[1];
    if ($c1 !== 303 || $ck === '') { error_log('peak design posts handoff: ' . $c1); fail('Peak Posts didn’t take the sign-in (' . $c1 . '). Nothing was made.', 502); }
    $J = fn(array $b) => [CURLOPT_POSTFIELDS => json_encode($b, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-PC: 1', 'Cookie: ' . $ck]];
    $out = null; $tmp = '';
    try {
        $src = 'design:' . $x['id'] . ':' . substr(md5($png), 0, 12);
        [$c2, , $b2] = dsHttp($base . '?action=create', $J(['client' => 'peak', 'type' => 'single', 'targets' => ['fb', 'ig'], 'fb' => $caption, 'ig' => $caption, 'unscheduled' => true, 'src' => $src,
            'note' => 'From the Design studio: ' . $x['name'] . ' (sent by ' . $ME . '). A draft: an approver picks the date and approves it.']));
        $r2 = json_decode($b2, true);
        if ($c2 !== 200 || empty($r2['ok'])) fail('Peak Posts didn’t make the draft: ' . dsStr($r2['error'] ?? ('HTTP ' . $c2), 200), 502);
        if (!empty($r2['dup'])) return ['id' => (string) $r2['dup'], 'dup' => true];
        $pid = (string) ($r2['id'] ?? ''); if (!preg_match('/^[A-Za-z0-9_-]{4,40}$/', $pid)) fail('Peak Posts gave back no draft.', 502);
        $tmp = tempnam(sys_get_temp_dir(), 'dsp'); file_put_contents($tmp, $png);
        $fn = 'peak-' . (preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($x['name'])) ?: 'design') . '.png';
        [$c3, , $b3] = dsHttp($base . '?action=upload', [CURLOPT_POSTFIELDS => ['id' => $pid, 'file' => new CURLFile($tmp, 'image/png', $fn)], CURLOPT_HTTPHEADER => ['X-PC: 1', 'Cookie: ' . $ck]]);
        $r3 = json_decode($b3, true);
        if ($c3 !== 200 || empty($r3['ok'])) fail('The draft ' . $pid . ' was made in Peak Posts but the picture didn’t go up: ' . dsStr($r3['error'] ?? ('HTTP ' . $c3), 200), 502);
        $out = ['id' => $pid, 'dup' => false];
    } finally {
        if ($tmp !== '') @unlink($tmp);
        dsHttp($base . '?action=signout', $J([]));   /* the drafter session ends here: it is never used again */
    }
    return $out;
}
function dsPosts(array $body, string $ME): array {
    $id = (string) ($body['id'] ?? ''); if (!preg_match('/^[a-f0-9]{16}$/', $id)) fail('Save the design first.', 409);
    $L = dsRead(); $i = dsFind($L, $id); if ($i === null || !dsMine($ME, $L['designs'][$i]) || !empty($L['designs'][$i]['deleted'])) fail('Save the design first.', 409);
    $x = $L['designs'][$i];
    if (!in_array($x['size'], DS_POST_SIZES, true)) fail('Send to Posts takes the post sizes: Instagram post, Instagram portrait or Facebook post.', 409);
    if ($x['tpl'] !== 'statement' && empty($x['photo'])) fail('Add a real photo first.', 409);
    if (!empty($x['photo']) && empty($x['real'])) fail('Tick “Real photo, OK to use” and save before sending.', 409);
    $png = dsDecodeData((string) ($body['png'] ?? ''), 12 * 1024 * 1024); $info = $png === null ? null : @getimagesizefromstring($png);
    [$W, $H] = DS_SIZES[$x['size']];
    if (!$info || ($info[2] ?? 0) !== IMAGETYPE_PNG || abs($info[0] - $W) > 2 || abs($info[1] - $H) > 2) fail('The picture didn’t arrive as the design’s size. Try again.', 400);
    $caption = mb_substr(str_replace("\r", '', (string) ($body['caption'] ?? '')), 0, 2000); $caption = trim(preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', $caption) ?? '');
    if ($caption === '') fail('Write a caption first.');
    $r = dsPostsDraft($x, $png, $caption, $ME);
    dsLog('posts.log', ['t' => 'draft', 'design' => $id, 'post' => $r['id'], 'dup' => $r['dup'], 'by' => $ME]);
    dsEdit(function (array &$L) use ($id, $r) { $i = dsFind($L, $id); if ($i !== null) { $L['designs'][$i]['posts'][] = ['id' => $r['id'], 'at' => time()]; $L['designs'][$i]['posts'] = array_slice($L['designs'][$i]['posts'], -20); } });
    return ['ok' => true, 'post' => $r['id'], 'dup' => $r['dup'], 'url' => 'https://traverseplatforms.com/posts-9f88b1/'];
}
