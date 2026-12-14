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
                            name, or designs anything freely (assistant-private/design-chat.php: Claude Sonnet 5.5 on the J.A.R.V.I.S. key, "design").
                            It never makes or changes a picture: an ask for one is turned down here before any model is called.
     dsposts {id, png, caption}   Send to Posts: a DRAFT in Peak Posts (/posts-9f88b1/), made through Posts' own drafter sign-in (the Peak home
                            handoff at level draft: drafts only, never approves). Unscheduled, so it waits for an approver; Peak Posts is
                            held (Facebook and Instagram), so nothing publishes even when approved.
     (11 Dec, phase 2) the chat also gets Peak's own event and brand graphics from the Drive copy (dsChatAssets: logos, badges, finished
                            event artwork, matched to the ask by name and folder) as asset:N; one it uses joins the design's photos as photo:N
                            marked asset, and its <img> gets class dsl-asset (design-lib.php's base CSS: shown whole, never cropped, rotated
                            or masked). Peak's brand guide and the reference posts are read by the chat tool itself (design-chat.php).
     dsteam                 Matthew's switch for Cammie (design-team.json, missing = Off). Off: Cammie gets nothing, as before.
   Build .10 (Matthew, 10 Dec: "Make the design studio have the same ability to create content as the post calendar. Essentially it needs to
   do what the post calendar does but just for images that cammie can use to things like flyers print etc"): J.A.R.V.I.S. designs freely.
   A design can now be "free" (tpl free): HTML and CSS J.A.R.V.I.S. wrote (Claude Sonnet 5.5), kept to an allowlist by design-lib.php, with
   its real photos by token (photo:N) and Peak's logo files (logo:NAME). The five layouts stay as quick starts.
     dsrender {design, fmt}  queue an export for the cloud renderer (tools/design-render.mjs on the VM: headless Chrome): PNG for social
                            sizes, a print-ready PDF (0.125 in bleed, TrimBox/BleedBox) or a 300 dpi PNG for print sizes
     dsrstat ?j=            where that export is (queued, drawing, done, failed), and whether the renderer is there (render/hb)
     dsrget ?j=             the finished file (yours only)
     dsversions ?id=        every saved version of a design (each J.A.R.V.I.S. change is saved as one), to go back to
   11 Dec (Matthew's "Valentine's Day" design became a Christmas tournament flyer when he asked the chat for a different image: "Should we
   add an option that save new image? and then ask if it wants to save the one thats open and then to what folder"):
     dssave {design: {asNew: true, ...}}   Save as new: a new design (new id, its own versions, "from" the one it came from), in the folder
                            asked; the open one is left as it was
     dschat answers with scope {kind: edit|new|unsure} (dslScope, design-lib.php): the page applies an edit to the open design as before,
                            and for new or unsure asks first: "Make it a new design" (the default) or "Replace this design" (kept in Versions)
   The chat costs a few cents a design: a daily cap (DS_DAY_USD) beside the 150 messages a day.
   Who: Matthew alone (his own sign-in, IN_OWNER), by his standing rule of 10 Dec ("all the build that are complete with cammie and tyler keep
   hidden until I can review it myself"). The switch (his own login only) would give Cammie the tile and her own library, uploads, the Drive
   photos and downloads; the chat and Send to Posts stay his until he decides. Never through J.A.R.V.I.S. (php desk.php as), never while
   seeing through someone's eyes (X-View-As), never Claude Check.
   Data: peak-desk-data/design/ (0700; files 0600): lib.json, uploads/, thumbs/, usage.log, posts.log. In the nightly server backup with
   the rest of peak-desk-data. The Drive copy is not (it comes back from the Drive). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once __DIR__ . '/design-lib.php';   /* .10: free designs (sanitizer, sizes, render jobs) */

const DS_ACTIONS = ['dslib', 'dssave', 'dsrename', 'dsmove', 'dsdel', 'dsrestore', 'dsfolder', 'dsupload', 'dsimg', 'dsdrive', 'dschat', 'dsposts', 'dsteam', 'dsrender', 'dsrstat', 'dsrget', 'dsversions'];
const DS_TEAM = ['Cammie'];                 /* who the switch would open it to (exact account names); nobody else, ever */
const DS_TEAM_FILE = 'design-team.json';
const DS_TPLS = ['event', 'split', 'statement', 'flyer', 'slide', 'free'];
const DS_MV_KEYS = ['logo', 'kicker', 'head', 'sub', 'details', 'slogan', 'qr'];   /* 11 Dec phase 3: the quick-start pieces that can be moved on the canvas */   /* free: J.A.R.V.I.S.'s own HTML design (.10); the others are quick starts */
const DS_SIZES = ['ig-square' => [1080, 1080], 'ig-portrait' => [1080, 1350], 'story' => [1080, 1920], 'fb' => [1200, 630], 'letter' => [2550, 3300], 'tabloid' => [3300, 5100], 'slide' => [1920, 1080],
    'poster' => [5400, 7200], 'postcard' => [1800, 1200], 'bizcard' => [1050, 600], 'custom' => [0, 0]];
const DS_POST_SIZES = ['ig-square', 'ig-portrait', 'fb'];   /* what Send to Posts takes: sizes Facebook and Instagram feed posts accept */
const DS_THEMES = ['navy', 'black', 'gray'];
const DS_UPLOAD_MAX = 15 * 1024 * 1024;
const DS_PHOTO_EDGE = 2400;                 /* an upload is kept at most this long on its long side */
const DS_BIN_DAYS = 30;
const DS_CHAT_DAY = 150;                    /* chat messages a day (a runaway guard, not a budget) */
const DS_DAY_USD = 5.0;                     /* .10: the chat's daily cap in dollars (a design costs about 3 to 8 cents on Sonnet 5.5) */
const DS_RENDER_HOUR = 80;                  /* .10: exports a person may queue in an hour (a runaway guard) */
const DS_VERSIONS = 60;                     /* .10: versions kept per design */
const DS_POSTS_URL = 'https://traverseplatforms.com/posts-9f88b1/api/cal.php';

function dsTest(): bool { return in_array(PHP_SAPI, ['cli', 'cli-server'], true); }
function dsOwner(string $me): bool { return function_exists('inIsOwner') && inIsOwner($me) && $me !== 'Claude Check'; }
function dsTeamConf(): array { $j = jread(DS_TEAM_FILE, null); return is_array($j) ? $j : []; }
function dsTeamOn(): bool { return (dsTeamConf()['on'] ?? false) === true; }
function dsTeamMember(string $me): bool { return in_array(trim($me), DS_TEAM, true); }
/** who may open the studio: Matthew; Cammie only while his switch is on */
function dsMay(string $me): bool { return dsOwner($me) || (dsTeamMember($me) && (dsTeamOn() || dsUnlock() !== null)); }
/* 11 Dec 2026 phase 5 (Matthew: Cammie's Design studio should unlock when she finishes the Peak Posts brand guide interview): his arm,
   "Open it for Cammie when her interview is finished" (the studio, About; his own sign-in only). While it is armed and the switch is off,
   the first time Peak's interview reads finished (post-calendar-peak-data/brand/answers.json done > 0; the preview copy never counts) the
   switch turns on by itself, once: the arm is used up, design/posts.log keeps it, and J.A.R.V.I.S. tells Matthew. Unarmed, nothing changes.
   Checked by the 5-minute run (alertsFlush), whenever Cammie's home or the studio asks, when Matthew opens the studio, and by
   php desk.php dsunlock. */
function dsPcData(): string { return (dsTest() ? (string) getenv('DESK_DS_PCDATA') : '') ?: dirname(__DIR__, 3) . '/post-calendar-peak-data'; }
function dsInterviewDone(): int { $j = json_decode((string) @file_get_contents(dsPcData() . '/brand/answers.json'), true); return is_array($j) ? max(0, (int) ($j['done'] ?? 0)) : 0; }
function dsUnlock(): ?string {
    $c = dsTeamConf(); if (($c['arm'] ?? false) !== true || ($c['on'] ?? false) === true) return null;
    $done = dsInterviewDone(); if ($done <= 0) return null;
    $lk = @fopen(DATA_DIR . '/' . DS_TEAM_FILE . '.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX)) return null;
    try {
        $c = dsTeamConf(); if (($c['arm'] ?? false) !== true || ($c['on'] ?? false) === true) return null;   /* another check got there first */
        $n = ['on' => true, 'by' => 'J.A.R.V.I.S.', 'at' => time(), 'arm' => false, 'armBy' => (string) ($c['armBy'] ?? ''), 'armAt' => (int) ($c['armAt'] ?? 0), 'unlocked' => ['at' => time(), 'interviewDone' => $done]];
        if (!dsPut(DATA_DIR . '/' . DS_TEAM_FILE, (string) json_encode($n))) return null;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    dsLog('posts.log', ['t' => 'team', 'on' => true, 'by' => 'J.A.R.V.I.S.', 'why' => 'Cammie finished the Posts brand guide interview (armed by ' . ($n['armBy'] ?: 'Matthew') . ')', 'done' => $done]);
    $msg = 'Peak: Cammie finished the brand guide interview in Peak Posts, so the Design studio is open to her now, as you set it to: the tile on her Peak home and her own library. The chat and Send to Posts stay yours. To close it again: the studio, About, Turn off.';
    try { if (function_exists('acNotice')) acNotice('ds-unlock:' . $done, $msg); } catch (Throwable $e) { error_log('peak design unlock notice: ' . $e->getMessage()); }
    return $msg;
}
/** what the studio's About card shows Matthew */
function dsTeamView(): array {
    $c = dsTeamConf(); $done = dsInterviewDone();
    return ['on' => ($c['on'] ?? false) === true, 'by' => (string) ($c['by'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'who' => DS_TEAM, 'arm' => ($c['arm'] ?? false) === true,
        'armAt' => (int) ($c['armAt'] ?? 0), 'unlocked' => (int) (($c['unlocked'] ?? [])['at'] ?? 0), 'interview' => $done > 0 ? $done : 0];
}
function dsDir(string $sub = ''): string {
    $d = DATA_DIR . '/design'; if (!is_dir($d)) @mkdir($d, 0700, true); @chmod($d, 0700);
    if ($sub !== '') { $d .= '/' . $sub; if (!is_dir($d)) @mkdir($d, 0700, true); }
    return $d;
}
function dsDriveDir(): string { return (dsTest() ? (string) getenv('DESK_DS_DRIVE') : '') ?: dirname(__DIR__, 3) . '/peak-design-drive'; }
function dsUploadMax(): int { $t = dsTest() ? (int) getenv('DESK_DS_MAX_MB') : 0; return $t > 0 ? $t * 1024 * 1024 : DS_UPLOAD_MAX; }   /* the test server's PHP takes 8 MB at most, so its limit is set lower */
/** Cammie's brand kit (14 Dec 2026; the Peak Posts interview writes it at Finish, onboard.php pcObKit): read only, for the page's "following
    her brand guide" line. The chat tool reads the guide and the kit itself (design-chat.php), so every J.A.R.V.I.S. design follows it. */
function dsBrandKit(): ?array { $j = json_decode((string) @file_get_contents(dsPcData() . '/brand/brand-kit.json'), true); return is_array($j) ? $j : null; }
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
        return ['kind' => 'drive', 'ref' => $ref, 'name' => dsStr($d['name'] ?? '', 160), 'folder' => dsStr($d['folder'] ?? '', 200), 'w' => (int) ($d['w'] ?? 0), 'h' => (int) ($d['h'] ?? 0), 'ext' => ($d['ext'] ?? 'jpg') === 'png' ? 'png' : 'jpg'] + (!empty($p['asset']) ? ['asset' => true] : []);
    }
    return null;
}
/** a design's recipe as sent by the page, checked and trimmed */
/** a free design's own part: its HTML and CSS through the sanitizer, its photos checked, and any photo token it has no photo for dropped */
function dsFree(array $d, string $owner, array $L): array {
    $ph = []; foreach (array_slice(array_values((array) ($d['photos'] ?? [])), 0, DSL_PHOTOS_MAX) as $p) { $x = dsPhotoIn($p, $owner, $L); if ($x) $ph[] = $x; }
    $html = dslCleanHtml((string) ($d['html'] ?? '')); $css = dslCleanCss((string) ($d['css'] ?? ''));
    $keep = fn($t) => preg_match('/^photo:(\d+)$/', $t, $m) ? ((int) $m[1] < count($ph) ? $t : '') : (preg_match('/^logo:(.+)$/', $t, $m) && isset(DSL_LOGOS[$m[1]]) ? $t : '');
    $html = dslSwap($html, $keep); $css = dslSwap($css, $keep);
    if ($html === '') fail('That design is empty.');
    return ['html' => $html, 'css' => $css, 'photos' => $ph];
}
/** a quick start's moved pieces (11 Dec phase 3): x, y as fractions of the canvas, s the scale about (ox, oy), hide; anything else dropped */
function dsMv($m): array {
    $o = []; if (!is_array($m)) return $o; $n = fn($v, $a, $b, $d) => is_numeric($v) ? max($a, min($b, round((float) $v, 5))) : $d;
    foreach (DS_MV_KEYS as $k) { $q = $m[$k] ?? null; if (!is_array($q)) continue;
        $r = ['x' => $n($q['x'] ?? 0, -2, 2, 0), 'y' => $n($q['y'] ?? 0, -2, 2, 0), 's' => $n($q['s'] ?? 1, 0.1, 8, 1), 'ox' => $n($q['ox'] ?? 0.5, -1, 2, 0.5), 'oy' => $n($q['oy'] ?? 0.5, -1, 2, 0.5)];
        if (!empty($q['hide'])) $r['hide'] = 1; $o[$k] = $r; }
    return $o;
}
function dsRecipe(array $d, string $owner, array $L): array {
    $tpl = (string) ($d['tpl'] ?? ''); if (!in_array($tpl, DS_TPLS, true)) fail('No such layout.');
    $size = (string) ($d['size'] ?? ''); if (!isset(DS_SIZES[$size])) fail('No such size.');
    if ($tpl === 'free') {
        $folder = (string) ($d['folder'] ?? ''); if ($folder !== '' && !array_filter($L['folders'], fn($f) => $f['id'] === $folder && dsMine($owner, $f))) $folder = '';
        $F = dsFree($d, $owner, $L);
        return ['name' => dsStr($d['name'] ?? '', 80) ?: 'Untitled', 'folder' => $folder, 'tpl' => 'free', 'size' => $size, 'theme' => 'navy',
            'cw' => max(200, min(6000, (int) ($d['cw'] ?? 1500))), 'ch' => max(200, min(6000, (int) ($d['ch'] ?? 1000))), 'txt' => ['kicker' => '', 'head' => '', 'sub' => '', 'details' => ''],
            'photo' => $F['photos'][0] ?? null, 'real' => !empty($d['real'])] + $F;
    }
    $theme = (string) ($d['theme'] ?? 'navy'); if (!in_array($theme, DS_THEMES, true)) $theme = 'navy';
    $t = (array) ($d['txt'] ?? []);
    $folder = (string) ($d['folder'] ?? ''); if ($folder !== '' && !array_filter($L['folders'], fn($f) => $f['id'] === $folder && dsMine($owner, $f))) $folder = '';
    return ['name' => dsStr($d['name'] ?? '', 80) ?: 'Untitled', 'folder' => $folder, 'tpl' => $tpl, 'size' => $size, 'theme' => $theme,
        'cw' => max(200, min(6000, (int) ($d['cw'] ?? 1500))), 'ch' => max(200, min(6000, (int) ($d['ch'] ?? 1000))),
        'txt' => ['kicker' => dsStr($t['kicker'] ?? '', 120), 'head' => dsStr($t['head'] ?? '', 200), 'sub' => dsStr($t['sub'] ?? '', 300), 'details' => mb_substr(str_replace("\r", '', dsStr($t['details'] ?? '', 400)), 0, 400)],
        'photo' => dsPhotoIn($d['photo'] ?? null, $owner, $L), 'real' => !empty($d['real'])] + (($mv = dsMv($d['mv'] ?? null)) ? ['mv' => $mv] : []);
}
function dsView(array $x): array { return array_intersect_key($x, array_flip(['id', 'owner', 'folder', 'name', 'tpl', 'size', 'theme', 'cw', 'ch', 'txt', 'photo', 'real', 'created', 'updated', 'thumb', 'posts', 'deleted', 'html', 'css', 'photos', 'nver', 'from', 'mv'])); }
/** a design's photos, whichever kind it is */
function dsPhotosOf(array $x): array { return ($x['tpl'] ?? '') === 'free' ? array_values((array) ($x['photos'] ?? [])) : (empty($x['photo']) ? [] : [$x['photo']]); }
/** drop what the bin has kept past 30 days, and uploads no design uses after 2 days */
function dsSweep(array &$L): void {
    $now = time(); $keep = [];
    foreach ($L['designs'] as $d) { if (!empty($d['deleted']) && (int) $d['deleted'] < $now - DS_BIN_DAYS * 86400) { @unlink(dsDir('thumbs') . '/' . $d['id'] . '.jpg'); continue; } $keep[] = $d; }
    $L['designs'] = $keep; $used = [];
    foreach ($L['designs'] as $d) foreach (dsPhotosOf($d) as $p) if (($p['kind'] ?? '') === 'upload') $used[$p['ref']] = 1;
    foreach (glob(dsDir('versions') . '/*.json') ?: [] as $vf) { $V = json_decode((string) @file_get_contents($vf), true); foreach ((array) $V as $v) { foreach (array_merge((array) ($v['photos'] ?? []), empty($v['photo']) ? [] : [$v['photo']]) as $p) if (is_array($p) && ($p['kind'] ?? '') === 'upload') $used[(string) $p['ref']] = 1; } }
    /* finished exports go after a day; drawn thumbnails are taken in first */
    dsThumbsIn($L);
    foreach (glob(dsRenderDir('out') . '/*') ?: [] as $f) if (filemtime($f) < $now - 86400) @unlink($f);
    foreach (glob(dsRenderDir('jobs') . '/*.json') ?: [] as $f) if (filemtime($f) < $now - 86400) @unlink($f);
    foreach ($L['uploads'] as $ref => $u) if (!isset($used[$ref]) && (int) ($u['at'] ?? 0) < $now - 2 * 86400) { @unlink(dsDir('uploads') . '/' . $ref . '.jpg'); unset($L['uploads'][$ref]); }
}
function dsSpent(): array {
    $m = date('Y-m'); $usd = 0.0; $n = 0; $today = 0; $tusd = 0.0; $d0 = strtotime('today');
    foreach (logRows('design/usage.log') as $r) { if (date('Y-m', (int) ($r['at'] ?? 0)) === $m) { $usd += (float) ($r['usd'] ?? 0); $n++; } if ((int) ($r['at'] ?? 0) >= $d0) { $today++; $tusd += (float) ($r['usd'] ?? 0); } }
    return ['usd' => round($usd, 4), 'n' => $n, 'today' => $today, 'todayUsd' => round($tusd, 4), 'capUsd' => DS_DAY_USD, 'capN' => DS_CHAT_DAY];
}

/* ---- the page's calls (desk.php sends ds* here from the page only; handleIn refuses them through php desk.php as) ---- */
function dsAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (defined('DESK_VIA')) fail('The Design studio is Matthew’s own, from the page, never through J.A.R.V.I.S.', 403);
    /* 13 Dec 2026 (Matthew, See someone's home: "click on apps in their homepage so i can see what they see"): while Matthew looks through
       someone's eyes, the studio's reads answer as them (their designs and folders, look only); anything else is refused */
    if (defined('DESK_VIEWER') && !in_array($action, ['dslib', 'dsimg', 'dsversions', 'dsrstat', 'dsrget'], true)) { http_response_code(409); return ['ok' => false, 'why' => 'viewing', 'error' => 'You are looking through someone else’s eyes: look only.']; }
    if (!defined('DESK_VIEWER') && trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? '')) !== '') fail('The Design studio opens on your own sign-in only.', 403);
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
            'postSizes' => DS_POST_SIZES, 'sizes' => dslSizes(), 'renderer' => dsRendererSeen(), 'logos' => DSL_LOGOS,
            /* the page draws a free design in a sandboxed frame with exactly the renderer's base CSS and fonts (one source: design-lib.php) */
            'base' => DSL_BASE_CSS, 'fontCss' => dslFontCss(fn($f) => '../fonts/' . $f),
            'brand' => (function () { $k = dsBrandKit(); return $k ? ['on' => true, 'at' => (int) ($k['at'] ?? 0), 'by' => (string) ($k['by'] ?? '')] : ['on' => false]; })()]
            + ($own ? ['spent' => dsSpent(), 'team' => (function () { dsUnlock(); return dsTeamView(); })()] : []);
    }
    if ($action === 'dsrstat') { $j = (string) ($_GET['j'] ?? ''); $m = dsJobMeta($j, $ME); $st = dsJobState($j);
        if ($st['state'] === 'gone' && ($m['purpose'] ?? '') === 'thumb') dsEdit(function (array &$L) { dsThumbsIn($L); });
        return ['ok' => true, 'job' => $j, 'seen' => dsRendererSeen(), 'name' => $m['name'], 'fmt' => $m['fmt']] + $st; }
    if ($action === 'dsrget') {
        $j = (string) ($_GET['j'] ?? ''); $m = dsJobMeta($j, $ME); $st = dsJobState($j); if ($st['state'] !== 'done') fail('Not ready yet.', 409);
        $f = dsRenderDir('out') . '/' . $j . '.' . $st['ext']; $S = dslSize((string) $m['size']) ?: ['px' => [0, 0], 'W' => 0, 'H' => 0];
        $nm = 'peak-' . (trim((string) preg_replace('/[^a-z0-9]+/', '-', mb_strtolower((string) $m['name'])), '-') ?: 'design') . ($st['ext'] === 'pdf' ? '-print' : '') . '.' . $st['ext'];
        header_remove('Content-Type'); header('Content-Type: ' . ($st['ext'] === 'pdf' ? 'application/pdf' : 'image/png')); header('Content-Length: ' . filesize($f));
        header('Content-Disposition: attachment; filename="' . $nm . '"'); header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff'); readfile($f); exit;
    }
    if ($action === 'dsversions') {
        $id = (string) ($_GET['id'] ?? ''); $L = dsRead(); $i = preg_match('/^[a-f0-9]{16}$/', $id) ? dsFind($L, $id) : null;
        if ($i === null || !dsSees($ME, $L['designs'][$i])) fail('No such design.', 404);
        return ['ok' => true, 'versions' => array_map(fn($v, $k) => $v + ['n' => $k + 1], dsVersions($id), array_keys(dsVersions($id)))];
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
    if ($action === 'dsrender') return dsRender($body, $ME);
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
        $c = dsTeamConf();
        if (array_key_exists('arm', $body)) {   /* 11 Dec phase 5: the arm; the switch itself as it was */
            if (!is_bool($body['arm'])) fail('Armed or not?');
            $n = ['on' => ($c['on'] ?? false) === true, 'by' => (string) ($c['by'] ?? ''), 'at' => (int) ($c['at'] ?? 0), 'arm' => $body['arm'], 'armBy' => $ME, 'armAt' => time()] + array_intersect_key($c, ['unlocked' => 1]);
            if (!dsPut(DATA_DIR . '/' . DS_TEAM_FILE, (string) json_encode($n))) fail('Not saved.', 500);
            dsLog('posts.log', ['t' => 'team-arm', 'arm' => $body['arm'], 'by' => $ME]);
            dsUnlock();   /* already finished: it opens now */
        } else {
            if (!array_key_exists('on', $body) || !is_bool($body['on'])) fail('On or off?');
            /* by hand, either way, the arm is used up: on is on; off stays off (it would otherwise open again at once if she has finished) */
            $js = (string) json_encode(['on' => $body['on'], 'by' => $ME, 'at' => time(), 'arm' => false] + array_intersect_key($c, ['armBy' => 1, 'armAt' => 1, 'unlocked' => 1]));
            if (!dsPut(DATA_DIR . '/' . DS_TEAM_FILE, $js)) fail('Not saved.', 500);
            dsLog('posts.log', ['t' => 'team', 'on' => $body['on'], 'by' => $ME]);
        }
    } else dsUnlock();
    return ['ok' => true] + dsTeamView();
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
        /* 11 Dec: Save as new (asNew): always a new design with its own versions; the one it came from is left exactly as it was */
        $asNew = !empty($d['asNew']); $from = $asNew && $i !== null && dsSees($ME, $L['designs'][$i]) ? $id : '';
        if ($asNew) { $L['designs'][] = $rec + ['id' => dsId(), 'owner' => $ME, 'created' => $now, 'updated' => $now, 'posts' => []] + ($from !== '' ? ['from' => $from] : []); $x = &$L['designs'][count($L['designs']) - 1]; }
        elseif ($i !== null && dsSees($ME, $L['designs'][$i]) && dsMine($ME, $L['designs'][$i]) && empty($L['designs'][$i]['deleted'])) { $L['designs'][$i] = $rec + ['id' => $id, 'owner' => $L['designs'][$i]['owner'], 'created' => $L['designs'][$i]['created'], 'posts' => $L['designs'][$i]['posts'] ?? [], 'updated' => $now]; $x = &$L['designs'][$i]; }
        else { $copy = $i !== null; $L['designs'][] = $rec + ['id' => dsId(), 'owner' => $ME, 'created' => $now, 'updated' => $now, 'posts' => []]; $x = &$L['designs'][count($L['designs']) - 1]; }
        if ($thumb !== null && dsPut(dsDir('thumbs') . '/' . $x['id'] . '.jpg', $thumb)) $x['thumb'] = $now;
        /* .10: every saved version is kept (11 Dec: quick starts too, so "Apply to this design" can always go back) */
        $x['nver'] = dsVersionAdd($x, (string) ($d['note'] ?? ''));
        if ($x['tpl'] === 'free') {   /* the renderer draws a free design's library picture */
            try { dsQueue($x, 'thumb', $ME, 'thumb', $x['id']); } catch (\Throwable $e) { /* the picture comes with the next save */ }
        }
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
/* the chat: an ask to make or change a picture is turned down here, before any model is called. Since .10 "image", "picture" and "graphic"
   also mean the design itself ("make me a Christmas card style image"), so those words alone are fine; a photo, an AI picture, a picture OF
   something, or a change to a photo is not. */
const DS_IMG_ASK = [
    '/\b(generate|create|make|draw|paint|render|produce|imagine|fake|design|take)\s+(me\s+|us\s+)?(a\s+|an\s+|some\s+|the\s+|another\s+|new\s+)*(ai\s+|new\s+|fake\s+|realistic\s+|photo-?realistic\s+)*(photo|photograph|illustration|drawing|painting|artwork|portrait)s?\b/i',
    '/\b(generate|create|make|draw|paint|render|produce|imagine|fake)\s+(me\s+|us\s+)?(a\s+|an\s+|some\s+|the\s+|another\s+|new\s+)*(image|picture|pic)s?\s+(of|showing|that shows)\b/i',
    '/\b(ai|realistic|photo-?realistic|fake|generated)\s+(image|picture|pic|photo|photograph|art)s?\b/i',
    '/\b(edit|retouch|photoshop|airbrush|erase|upscale|enhance|recolou?r|extend|expand|outpaint|inpaint|alter|manipulate|brighten|sharpen|blur|filter)\b[^.?!]{0,30}\b(photo|picture|image|pic|face|faces|sky|people|person)\b/i',
    '/\b(remove|erase|cut out|paste|photoshop)\b[^.?!]{0,30}\b(from|out of|into|onto|in)\s+(the\s+|this\s+|that\s+)?(photo|picture|image|pic)\b/i',
    '/\b(add|insert|put)\b[^.?!]{0,30}\b(into|onto)\s+(the\s+|this\s+|that\s+)?(photo|picture|pic)\b/i',
    '/\b(ai[- ]?(generated|made|photo|picture|image|art)|midjourney|dall-?e|stable diffusion|text[- ]to[- ]image|nano banana|imagen|firefly)\b/i',
];
function dsImageAsk(string $m): bool { foreach (DS_IMG_ASK as $rx) if (preg_match($rx, $m)) return true; return false; }
/* folders of Peak's Drive that hold finished graphics (signs, logos, other people's designs), not photos: offered only when asked for by name */
const DS_HINT_SKIP = '/sign|digital asset|logo|design concept|brand|menu|invitation|flyer|graphic|vendor|qr|sponsor|whistle pig|valpak/i';
/* folders of people playing and together, offered when the words match nothing better */
const DS_HINT_PEOPLE = '/labor day|random peak|neon nights|youth clinic|women|veterans play|friendsgiving|chamber after hours|mayor|breakfast club|day [123] /i';
/** Drive photos for the chat: the ones whose names or folders share words with the message, then people photos, at most $max */
function dsChatPhotos(string $words, int $max = 14): array {
    $all = dsDriveIndex()['photos']; $hits = dsDriveHints($words, 200); $w = mb_strtolower($words); $out = [];
    foreach ($hits as $p) {
        $fold = mb_strtolower((string) ($p['folder'] ?? ''));
        if (preg_match(DS_HINT_SKIP, $fold) && !preg_match(DS_HINT_SKIP, $w)) continue;   /* graphics only when the message asks for signs, logos, sponsors... */
        $out[$p['id']] = $p; if (count($out) >= (int) ceil($max / 2)) break;
    }
    $ppl = array_values(array_filter($all, fn($p) => preg_match(DS_HINT_PEOPLE, (string) ($p['folder'] ?? '') . ' ') && !isset($out[$p['id']])));
    if ($ppl) { $seed = crc32($words); $step = max(1, intdiv(count($ppl), $max)); for ($k = 0; count($out) < $max && $k < $max * 2; $k++) { $p = $ppl[($seed + $k * $step * 7 + $k) % count($ppl)]; $out[$p['id']] = $p; } }
    return array_values($out);
}
/* 11 Dec: Peak's own graphics in the Drive copy (logos, badges, marks, finished event artwork), told apart from photos by name and folder */
const DS_GRAPHIC = '/logo|badge|emblem|crest|wordmark|\\bmark\\b|icon|transparent|poster|flyer|letter ?size|rack card|banner|graphic|sign\\b|signage|invitation|brand|qr/i';
const DS_ASSET_STOP = ['the', 'and', 'for', 'with', 'use', 'make', 'from', 'photo', 'picture', 'image', 'post', 'that', 'this', 'one', 'please', 'can', 'you', 'our', 'peak', 'pickleball', 'jpg', 'png', 'new', 'put', 'add',
    'flyer', 'poster', 'logo', 'design', 'something', 'create', 'upcoming', 'have', 'planned', 'want', 'need', 'some', 'about', 'cool', 'alright', 'tournament', 'tournaments', 'league', 'leagues', 'event', 'events', 'night', '2026', '2027', 'story', 'square', 'letter', 'size', 'print'];
function dsIsGraphic(array $p): bool { return (bool) preg_match(DS_GRAPHIC, (string) ($p['name'] ?? '') . ' ' . (string) ($p['folder'] ?? '')) || ($p['ext'] ?? '') === 'png'; }
/** graphics for the chat: every message word (3+ letters, common words out) scored against name and folder; logos and badges first */
function dsChatAssets(string $words, int $max = 8): array {
    $w = array_values(array_diff(array_filter(preg_split('/[^a-z0-9]+/', mb_strtolower($words)) ?: [], fn($t) => strlen($t) >= 3), DS_ASSET_STOP)); if (!$w) return [];
    $sc = [];
    foreach (dsDriveIndex()['photos'] as $p) {
        if (!dsIsGraphic($p)) continue; $nm = mb_strtolower((string) $p['name']); $hay = $nm . ' ' . mb_strtolower((string) ($p['folder'] ?? '')); $n = 0;
        foreach ($w as $t) if (str_contains($hay, $t) || (strlen($t) >= 7 && str_contains($hay, substr($t, 0, 6)))) $n++; if (!$n) continue;   /* a typo past the sixth letter still finds it ("christman") */
        $logo = preg_match('/logo|badge|emblem|crest|wordmark|mark|icon|transparent/', $nm) ? 1 : 0;
        $sc[] = [$n, $logo, ($p['ext'] ?? '') === 'png' ? 1 : 0, $p];
    }
    usort($sc, fn($a, $b) => [$b[0], $b[1], $b[2]] <=> [$a[0], $a[1], $a[2]]);
    $top = $sc ? $sc[0][0] : 0; $sc = array_filter($sc, fn($x) => $x[0] >= max(1, $top - 1));   /* the best-matching event first; loose matches left out */
    return array_map(fn($x) => $x[3], array_slice(array_values($sc), 0, $max));
}
/** a small copy of a photo for J.A.R.V.I.S. to look at: the Drive copy's own small picture, or one made here for an upload (look/) */
function dsLookPath(array $p): string {
    if (($p['kind'] ?? 'drive') === 'drive') { $f = dsDriveDir() . '/thumbs/' . $p['ref'] . '.jpg'; return is_file($f) ? $f : ''; }
    $f = dsDir('look') . '/' . $p['ref'] . '.jpg'; if (is_file($f)) return $f;
    $src = dsDir('uploads') . '/' . $p['ref'] . '.jpg'; if (!is_file($src)) return '';
    $im = dsGd((string) file_get_contents($src)); if (!$im || is_string($im)) return '';
    $im = dsScaled($im, 400); $ok = dsPut($f, dsJpeg($im, 78)); imagedestroy($im); return $ok ? $f : '';
}
function dsChat(array $body, string $ME): array {
    $msg = dsStr($body['message'] ?? '', 1500); if ($msg === '') fail('Write a message first.');
    $no = 'I don’t make or change pictures. Peak’s posts use real photos only, so Facebook never labels them as AI. Upload a real photo, or tell me which one in the Peak Drive to use, and I’ll design around it.';
    if (dsImageAsk($msg)) { dsLog('usage.log', ['by' => $ME, 'model' => 'none', 'refused' => 'image', 'usd' => 0]); return ['ok' => true, 'reply' => $no, 'refused' => 'image', 'changes' => (object) [], 'design' => null, 'usd' => 0]; }
    $sp = dsSpent();
    if ($sp['today'] >= DS_CHAT_DAY) fail('That’s ' . DS_CHAT_DAY . ' chat messages today. The chat opens again tomorrow; everything else still works.', 429);
    if ($sp['todayUsd'] >= DS_DAY_USD) fail('That’s the chat’s daily limit ($' . number_format(DS_DAY_USD, 2) . ' today). It opens again tomorrow; everything else still works.', 429);
    $L = dsRead(); $d = (array) ($body['design'] ?? []); $free = ($d['tpl'] ?? '') === 'free';
    $size = (string) ($d['size'] ?? 'ig-portrait'); if (!isset(DS_SIZES[$size])) $size = 'ig-portrait';
    $S = dslSize($size, (int) ($d['cw'] ?? 1500), (int) ($d['ch'] ?? 1000));
    /* the design as it is now: a free design's sanitized HTML and CSS, or a quick start's words; its photos as photo:N */
    $photos = []; $cur = ['size' => $size, 'W' => $S['W'], 'H' => $S['H'], 'bleed' => $S['bleed'], 'safe' => $S['safe'], 'print' => $S['print'], 'name' => dsStr($d['name'] ?? '', 80)];
    if ($free && trim((string) ($d['html'] ?? '')) !== '') { $F = dsFree($d, $ME, $L); $photos = $F['photos']; $cur += ['css' => $F['css'], 'html' => $F['html']]; }
    else { $p = dsPhotoIn($d['photo'] ?? null, $ME, $L); if ($p) $photos[] = $p; $cur['words'] = array_map(fn($v) => dsStr($v, 300), (array) ($d['txt'] ?? [])); }
    $recent = implode(' ', array_map(fn($h) => is_array($h) && ($h['who'] ?? '') === 'me' ? (string) ($h['text'] ?? '') : '', array_slice((array) ($body['history'] ?? []), -2)));
    $assets = dsChatAssets($msg . ' ' . $recent); $aid = array_flip(array_map(fn($p) => $p['id'], $assets));
    $drive = array_values(array_filter(dsChatPhotos($msg . ' ' . $recent), fn($p) => !isset($aid[$p['id']])));
    $look = [];
    foreach ($photos as $i => $p) { $f = dsLookPath($p); if ($f !== '') $look[] = ['token' => 'photo:' . $i, 'path' => $f]; }
    foreach ($drive as $i => $p) { $f = dsLookPath(['kind' => 'drive', 'ref' => $p['id']]); if ($f !== '') $look[] = ['token' => 'drive:' . $i, 'path' => $f]; }
    foreach ($assets as $i => $p) { $f = dsLookPath(['kind' => 'drive', 'ref' => $p['id']]); if ($f !== '') $look[] = ['token' => 'asset:' . $i, 'path' => $f]; }
    $req = ['message' => $msg, 'history' => array_slice(array_values(array_filter((array) ($body['history'] ?? []), 'is_array')), -10), 'design' => $cur,
        'photos' => array_map(fn($p, $i) => ['token' => 'photo:' . $i, 'name' => (string) $p['name'] . (!empty($p['asset']) ? ' (Peak graphic: keep whole)' : ''), 'folder' => (string) ($p['folder'] ?? ''), 'w' => (int) $p['w'], 'h' => (int) $p['h']], $photos, array_keys($photos)),
        'assets' => array_map(fn($p, $i) => ['token' => 'asset:' . $i, 'name' => (string) $p['name'], 'folder' => (string) ($p['folder'] ?? ''), 'w' => (int) ($p['w'] ?? 0), 'h' => (int) ($p['h'] ?? 0)], $assets, array_keys($assets)),
        'drive' => array_map(fn($p, $i) => ['token' => 'drive:' . $i, 'name' => (string) $p['name'], 'folder' => (string) ($p['folder'] ?? ''), 'w' => (int) ($p['w'] ?? 0), 'h' => (int) ($p['h'] ?? 0)], $drive, array_keys($drive)),
        'look' => array_slice($look, 0, 22), 'sizes' => dslSizes()];
    $tool = dsTool(); if (!is_file($tool)) fail('J.A.R.V.I.S. isn’t set up for the studio on this server yet.', 503);
    @set_time_limit(240);
    $pr = @proc_open([deskPhp(), $tool], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes); if (!is_resource($pr)) fail('J.A.R.V.I.S. couldn’t start. Try again.', 500);
    fwrite($pipes[0], (string) json_encode($req, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); fclose($pipes[0]);
    $out = (string) stream_get_contents($pipes[1]); $err = (string) stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]); proc_close($pr);
    $lines = array_values(array_filter(explode("\n", trim($out)), 'strlen')); $j = $lines ? json_decode((string) end($lines), true) : null;
    if (!is_array($j)) { error_log('peak design chat: ' . mb_substr($err . ' ' . $out, 0, 300)); fail('J.A.R.V.I.S. hit a problem. Try again.', 502); }
    if (isset($j['usd'])) dsLog('usage.log', ['by' => $ME, 'model' => (string) ($j['model'] ?? ''), 'in' => (int) ($j['in'] ?? 0), 'out' => (int) ($j['out'] ?? 0), 'usd' => (float) ($j['usd'] ?? 0), 'secs' => (float) ($j['secs'] ?? 0)] + (!empty($j['refused_image']) ? ['refused' => 'image'] : []));
    if (empty($j['ok'])) fail((string) ($j['error'] ?? 'J.A.R.V.I.S. didn’t answer. Try again.'), 502);
    $des = null; $jd = is_array($j['design'] ?? null) && empty($j['refused_image']) ? $j['design'] : null;
    $jsize = (string) ($jd['size'] ?? ''); if ($jsize === 'custom' && $size !== 'custom') $jsize = $size;
    if ($jd && isset(DS_SIZES[$jsize])) {
        /* through the sanitizer; Drive photos it chose (drive:N) join the design's photos as photo:N; any token it wasn't given goes */
        $html = dslCleanHtml((string) ($jd['html'] ?? '')); $css = dslCleanCss((string) ($jd['css'] ?? '')); $ph = $photos; $map = [];
        $css = dslSwap($css, fn($t) => str_starts_with($t, 'asset:') ? '' : $t);   /* a graphic is placed whole, never as a background */
        foreach (dslTokens($html, '') as $t) if (preg_match('/^asset:(\d+)$/', $t, $m) && isset($assets[(int) $m[1]]) && count($ph) < DSL_PHOTOS_MAX) {
            $ap = $assets[(int) $m[1]]; $map[$t] = 'photo:' . count($ph);
            $ph[] = ['kind' => 'drive', 'ref' => $ap['id'], 'name' => (string) $ap['name'], 'folder' => (string) ($ap['folder'] ?? ''), 'w' => (int) ($ap['w'] ?? 0), 'h' => (int) ($ap['h'] ?? 0), 'ext' => ($ap['ext'] ?? 'jpg') === 'png' ? 'png' : 'jpg', 'asset' => true];
        }
        $html = dsAssetClass($html, array_keys($map));
        foreach (dslTokens($html, $css) as $t) if (preg_match('/^drive:(\d+)$/', $t, $m) && isset($drive[(int) $m[1]]) && count($ph) < DSL_PHOTOS_MAX) {
            $dp = $drive[(int) $m[1]]; $map[$t] = 'photo:' . count($ph);
            $ph[] = ['kind' => 'drive', 'ref' => $dp['id'], 'name' => (string) $dp['name'], 'folder' => (string) ($dp['folder'] ?? ''), 'w' => (int) ($dp['w'] ?? 0), 'h' => (int) ($dp['h'] ?? 0), 'ext' => ($dp['ext'] ?? 'jpg') === 'png' ? 'png' : 'jpg'];
        }
        $sw = function ($t) use ($map, $ph) { if (isset($map[$t])) return $map[$t]; if (preg_match('/^photo:(\d+)$/', $t, $m)) return (int) $m[1] < count($ph) ? $t : ''; if (preg_match('/^logo:(.+)$/', $t, $m)) return isset(DSL_LOGOS[$m[1]]) ? $t : ''; return ''; };
        $html = dslSwap($html, $sw); $css = dslSwap($css, $sw);
        /* only the photos it used stay (renumbered) */
        $used = []; foreach (dslTokens($html, $css) as $t) if (preg_match('/^photo:(\d+)$/', $t, $m)) $used[(int) $m[1]] = 1; ksort($used);
        $re = []; $ph2 = []; foreach (array_keys($used) as $k) { $re['photo:' . $k] = 'photo:' . count($ph2); $ph2[] = $ph[$k]; }
        $html = dslSwap($html, fn($t) => $re[$t] ?? $t); $css = dslSwap($css, fn($t) => $re[$t] ?? $t);
        $html = dsAssetClass($html, array_map(fn($k) => 'photo:' . $k, array_keys(array_filter($ph2, fn($p) => !empty($p['asset'])))));
        $usedA = array_values(array_map(fn($p) => (string) $p['name'], array_filter($ph2, fn($p) => !empty($p['asset']))));
        if ($html !== '') $des = ['tpl' => 'free', 'size' => $jsize, 'name' => dsStr($jd['name'] ?? '', 80), 'html' => $html, 'css' => $css, 'photos' => $ph2];
    }
    /* 11 Dec: a small edit, or a different design? The page asks before replacing a saved design unless this says edit (design-lib.php) */
    $scope = dslScope($msg, ['id' => (string) ($d['id'] ?? ''), 'tpl' => (string) ($d['tpl'] ?? ''), 'html' => (string) ($cur['html'] ?? ''), 'txt' => (array) ($cur['words'] ?? [])], $des);
    return ['ok' => true, 'reply' => dsStr($j['reply'] ?? '', 900) ?: 'Done.', 'design' => $des, 'scope' => $scope, 'assets' => ['offered' => array_map(fn($p) => (string) $p['name'], $assets), 'used' => $usedA ?? []], 'changes' => (object) []] + (!empty($j['refused_image']) ? ['refused' => 'image'] : [])
        + ['model' => (string) ($j['model'] ?? ''), 'usd' => (float) ($j['usd'] ?? 0), 'secs' => (float) ($j['secs'] ?? 0), 'spent' => dsSpent()];
}

/** every <img> whose src is one of these tokens gets class dsl-asset (kept whole by the base CSS); classes it had stay */
function dsAssetClass(string $html, array $toks): string {
    if (!$toks) return $html;
    return preg_replace_callback('/<img\b[^>]*>/i', function ($m) use ($toks) {
        $tag = $m[0]; if (!preg_match('/\ssrc="([^"]+)"/', $tag, $s) || !in_array($s[1], $toks, true) || preg_match('/class="[^"]*\bdsl-asset\b/', $tag)) return $tag;
        return preg_match('/\sclass="/', $tag) ? preg_replace('/\sclass="/', ' class="dsl-asset ', $tag, 1) : preg_replace('/^<img\b/i', '<img class="dsl-asset"', $tag);
    }, $html) ?? $html;
}
/* ---- .10: exports drawn by the cloud renderer (tools/design-render.mjs, headless Chrome on the VM) through a queue in render/ ----
   q/<job>.json waits, work/<job>.json is being drawn, out/<job>.<png|pdf> is done (out/<job>.err failed); jobs/<job>.json says whose it
   is and what for. The VM writes render/hb every few seconds while it waits. */
function dsRenderDir(string $sub = ''): string { $d = dsDir('render'); @chmod($d, 0700); if ($sub !== '') { $d .= '/' . $sub; if (!is_dir($d)) @mkdir($d, 0700, true); } return $d; }
function dsRendererSeen(): int { $t = (int) trim((string) @file_get_contents(dsRenderDir() . '/hb')); return $t > 0 ? max(0, time() - $t) : -1; }
/** queue one export; returns the job id */
function dsQueue(array $rec, string $fmt, string $ME, string $purpose, string $design = ''): string {
    $S = dslSize($rec['size'], (int) $rec['cw'], (int) $rec['ch']); if (!$S) fail('No such size.');
    $id = dsId(); $job = dslJob($id, $S, (string) $rec['css'], (string) $rec['html'], dsPhotosOf($rec), $fmt);
    $meta = ['job' => $id, 'by' => $ME, 'fmt' => $fmt, 'purpose' => $purpose, 'design' => $design, 'size' => $rec['size'], 'name' => (string) $rec['name'], 'at' => time(), 'px' => $fmt === 'thumb' ? null : ($fmt === 'png' ? $S['px'] : [$S['W'], $S['H']])];
    if (!dsPut(dsRenderDir('jobs') . '/' . $id . '.json', (string) json_encode($meta, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE))) fail('Not queued. Try again.', 500);
    dsRenderDir('out'); dsRenderDir('work');
    if (!dsPut(dsRenderDir('q') . '/' . $id . '.json', (string) json_encode($job, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE))) fail('Not queued. Try again.', 500);
    return $id;
}
function dsJobMeta(string $j, string $ME): array {
    if (!preg_match('/^[a-f0-9]{16}$/', $j)) fail('No such export.', 404);
    $m = json_decode((string) @file_get_contents(dsRenderDir('jobs') . '/' . $j . '.json'), true);
    if (!is_array($m) || strcasecmp((string) $m['by'], $ME) !== 0) fail('No such export.', 404);
    return $m;
}
function dsJobState(string $j): array {
    $o = dsRenderDir('out') . '/' . $j;
    foreach (['png', 'pdf'] as $e) if (is_file("$o.$e")) return ['state' => 'done', 'ext' => $e, 'bytes' => filesize("$o.$e")];
    if (is_file("$o.err")) return ['state' => 'error', 'error' => 'The renderer couldn’t draw it: ' . dsStr(@file_get_contents("$o.err"), 200)];
    if (is_file(dsRenderDir('work') . '/' . $j . '.json')) return ['state' => 'drawing'];
    if (is_file(dsRenderDir('q') . '/' . $j . '.json')) return ['state' => 'queued'];
    return ['state' => 'gone'];
}
/** drawn thumbnails become the library's small pictures (GD, 640 px JPEG) */
function dsThumbsIn(array &$L): void {
    foreach (glob(dsRenderDir('jobs') . '/*.json') ?: [] as $mf) {
        $m = json_decode((string) @file_get_contents($mf), true); if (!is_array($m) || ($m['purpose'] ?? '') !== 'thumb') continue;
        $png = dsRenderDir('out') . '/' . $m['job'] . '.png'; if (!is_file($png)) continue;
        $i = dsFind($L, (string) $m['design']);
        if ($i !== null && (int) ($L['designs'][$i]['updated'] ?? 0) <= (int) $m['at']) {
            $im = dsGd((string) file_get_contents($png));
            if ($im && !is_string($im)) { $im = dsScaled($im, 640); if (dsPut(dsDir('thumbs') . '/' . $m['design'] . '.jpg', dsJpeg($im, 84))) $L['designs'][$i]['thumb'] = time(); imagedestroy($im); }
        }
        @unlink($png); @unlink($mf);
    }
}
/* every saved version of a free design, newest last (versions/<id>.json) */
function dsVersions(string $id): array { $v = json_decode((string) @file_get_contents(dsDir('versions') . '/' . $id . '.json'), true); return is_array($v) ? $v : []; }
function dsVersionAdd(array $x, string $note): int {
    $V = dsVersions($x['id']); $last = end($V); $free = $x['tpl'] === 'free';
    $v = ['at' => time(), 'size' => $x['size'], 'name' => $x['name'], 'tpl' => $x['tpl'], 'html' => $free ? $x['html'] : '', 'css' => $free ? $x['css'] : '', 'photos' => $free ? $x['photos'] : [], 'note' => dsStr($note, 200)]
        + ($free ? [] : ['theme' => $x['theme'], 'txt' => $x['txt'], 'photo' => $x['photo'], 'cw' => $x['cw'], 'ch' => $x['ch']] + (!empty($x['mv']) ? ['mv' => $x['mv']] : []));
    $key = fn($a) => json_encode([$a['tpl'] ?? 'free', $a['html'] ?? '', $a['css'] ?? '', $a['size'] ?? '', $a['photos'] ?? [], $a['theme'] ?? null, $a['txt'] ?? null, $a['photo'] ?? null, $a['cw'] ?? null, $a['ch'] ?? null, $a['mv'] ?? null]);
    if ($last && $key($last) === $key($v)) return count($V);
    $V[] = $v; $V = array_slice($V, -DS_VERSIONS);
    dsPut(dsDir('versions') . '/' . $x['id'] . '.json', (string) json_encode($V, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); return count($V);
}
function dsRender(array $body, string $ME): array {
    $fmt = (string) ($body['fmt'] ?? ''); if (!in_array($fmt, ['png', 'pdf'], true)) fail('PNG or PDF.');
    $n = 0; foreach (glob(dsRenderDir('jobs') . '/*.json') ?: [] as $mf) { $m = json_decode((string) @file_get_contents($mf), true); if (is_array($m) && strcasecmp((string) $m['by'], $ME) === 0 && (int) $m['at'] > time() - 3600 && ($m['purpose'] ?? '') !== 'thumb') $n++; }
    if ($n >= DS_RENDER_HOUR) fail('That’s ' . DS_RENDER_HOUR . ' exports this hour. Try again in a little while.', 429);
    $L = dsRead(); $rec = dsRecipe((array) ($body['design'] ?? []), $ME, $L);
    if ($rec['tpl'] !== 'free') fail('Quick-start layouts are drawn on your device. Ask J.A.R.V.I.S. to design it for the print sizes.', 409);
    $S = dslSize($rec['size'], (int) $rec['cw'], (int) $rec['ch']);
    if ($fmt === 'pdf' && !$S['print']) fail('PDF is for the print sizes. Social sizes download as PNG.', 409);
    if (dsPhotosOf($rec) && !$rec['real']) fail('Tick “Real photo, OK to use” to download or send.', 409);
    $purpose = ($body['purpose'] ?? '') === 'posts' ? 'posts' : 'download';
    $j = dsQueue($rec, $fmt, $ME, $purpose, preg_match('/^[a-f0-9]{16}$/', (string) ($body['design']['id'] ?? '')) ? (string) $body['design']['id'] : '');
    return ['ok' => true, 'job' => $j, 'seen' => dsRendererSeen()];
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
    if (!in_array($x['tpl'], ['statement', 'free'], true) && empty($x['photo'])) fail('Add a real photo first.', 409);
    if (dsPhotosOf($x) && empty($x['real'])) fail('Tick “Real photo, OK to use” and save before sending.', 409);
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
