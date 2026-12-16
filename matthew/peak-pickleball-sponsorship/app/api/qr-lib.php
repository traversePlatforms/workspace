<?php
/* Peak QR codes (5 Dec 2026, Matthew: "build out a replica of this QR code generator so they can just keep that in house"). Peak pays QRCG by
 * Bitly (qr-code-generator.com) for its printed QR codes; this is Peak's own: dynamic codes on Peak's own short link
 * https://links.peakpickleball.us/q/<code>, a 302 to wherever the code points now, so the destination can change without reprinting.
 *
 * This file is the small part both sides use: the folder and database, the code alphabet, the scan counter. qr-go.php (the redirect)
 * loads only this; desk-qr.php (the maker's actions, the QRCG import) loads it too.
 *
 * The data: its own folder outside the web root, peak-qr-data/ beside peak-desk-data/ (mode 0700), never in public_html:
 *   qr.sqlite      code (ours and the "Printed with QRCG" records), scan_day (our scans per code per day: total, unique, device),
 *                  qrcg_day (QRCG's own daily counts, kept as QRCG gave them), seen (today's unique-visitor hashes), meta (the day's salt)
 *   qr-events.log  every create, edit, pause, resume, remove, bring back, "Make our version" and import, with who and when (append only)
 * Unique = a hash of (today's random salt, IP, browser) and nothing else: never the IP itself. The salt is new each day and the old
 * one is thrown away, so yesterday's hashes can't be matched to anything. Obvious bots (link previews, crawlers, scripts) are sent on but
 * not counted. Nothing is ever deleted: Remove hides. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
date_default_timezone_set('America/Denver');

/* the short link's address; the tests point it at their own server */
function qrBase(): string { $b = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_QR_BASE') : ''; return $b !== '' ? (substr($b, -1) === '=' ? $b : rtrim($b, '/') . '/') : 'https://links.peakpickleball.us/q/'; }
/* the folder: PEAK_QR_DATA (tests, the command line); on the server peak-qr-data/ beside public_html; beside the desk's own test data otherwise */
function qrDir(): string {
    static $d = null; if ($d !== null) return $d;
    $env = (string) getenv('PEAK_QR_DATA');
    if ($env !== '') $d = $env;
    elseif (getenv('DESK_DATA')) $d = rtrim((string) getenv('DESK_DATA'), '/') . '/qr';
    else { $srv = dirname(__DIR__, 3); $d = is_dir($srv . '/peak-desk-data') || !defined('DATA_DIR') ? $srv . '/peak-qr-data' : DATA_DIR . '/qr'; }
    if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); }
    return $d;
}
function qrDb(): PDO {
    static $db = null; if ($db) return $db;
    $db = new PDO('sqlite:' . qrDir() . '/qr.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout = 5000'); $db->exec('PRAGMA journal_mode = DELETE'); $db->exec('PRAGMA synchronous = NORMAL');
    $db->exec('CREATE TABLE IF NOT EXISTS code (id TEXT PRIMARY KEY, src TEXT NOT NULL, kind TEXT NOT NULL DEFAULT \'url\', title TEXT NOT NULL DEFAULT \'\',
            folder TEXT NOT NULL DEFAULT \'\', url TEXT NOT NULL DEFAULT \'\', status TEXT NOT NULL DEFAULT \'active\', hidden INTEGER NOT NULL DEFAULT 0,
            created TEXT NOT NULL DEFAULT \'\', created_at INTEGER NOT NULL DEFAULT 0, by TEXT NOT NULL DEFAULT \'\', updated_at INTEGER NOT NULL DEFAULT 0,
            short TEXT NOT NULL DEFAULT \'\', qrcg_id TEXT NOT NULL DEFAULT \'\', link TEXT NOT NULL DEFAULT \'\', qtotal INTEGER NOT NULL DEFAULT 0,
            qunique INTEGER NOT NULL DEFAULT 0, qstatus TEXT NOT NULL DEFAULT \'\', qfetched TEXT NOT NULL DEFAULT \'\');
        CREATE TABLE IF NOT EXISTS scan_day (id TEXT NOT NULL, date TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 0, uniq INTEGER NOT NULL DEFAULT 0,
            iphone INTEGER NOT NULL DEFAULT 0, android INTEGER NOT NULL DEFAULT 0, computer INTEGER NOT NULL DEFAULT 0, other INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, date));
        CREATE TABLE IF NOT EXISTS qrcg_day (id TEXT NOT NULL, date TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 0, uniq INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, date));
        CREATE TABLE IF NOT EXISTS seen (date TEXT NOT NULL, id TEXT NOT NULL, h TEXT NOT NULL, PRIMARY KEY (date, id, h));
        CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);');
    /* 5 Dec later: each code's look (style, JSON) and QRCG's own picture of a printed code (img = a short hash of the file in img/) */
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() < 2) {
        $cols = array_column($db->query('PRAGMA table_info(code)')->fetchAll(), 'name');
        if (!in_array('style', $cols, true)) $db->exec("ALTER TABLE code ADD COLUMN style TEXT NOT NULL DEFAULT ''");
        if (!in_array('img', $cols, true)) $db->exec("ALTER TABLE code ADD COLUMN img TEXT NOT NULL DEFAULT ''");
        $db->exec('PRAGMA user_version = 2');
    }
    /* 16 Dec 2026: digital business cards (card-lib.php): a card's details beside its code, and its page's opens and contact saves per day */
    if ((int) $db->query('PRAGMA user_version')->fetchColumn() < 3) {
        $db->exec('CREATE TABLE IF NOT EXISTS card (id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT \'{}\', photo TEXT NOT NULL DEFAULT \'\', updated_at INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS card_day (id TEXT NOT NULL, date TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, uniq INTEGER NOT NULL DEFAULT 0, saves INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (id, date));');
        $db->exec('PRAGMA user_version = 3');
    }
    return $db;
}
/* the code alphabet: no lookalikes (no 0 o 1 l i), lower case only; a code is read in lower case, so a capital typed by hand still works */
const QR_ABC = '23456789abcdefghjkmnpqrstuvwxyz';
const QR_LEN = 6;
function qrNorm(string $c): string { $c = strtolower(trim($c)); return preg_match('/^[' . QR_ABC . ']{5,7}$/', $c) ? $c : ''; }
function qrNewCode(): string {
    for ($t = 0; $t < 50; $t++) {
        $c = ''; for ($i = 0; $i < QR_LEN; $i++) $c .= QR_ABC[random_int(0, strlen(QR_ABC) - 1)];
        $q = qrDb()->prepare('SELECT 1 FROM code WHERE id = ?'); $q->execute([$c]); if (!$q->fetchColumn()) return $c;
    }
    throw new RuntimeException('No free code.');
}
/* the phone or computer a scan came from, by its browser's own description */
function qrDevice(string $ua): string {
    if (preg_match('/iPhone|iPad|iPod/i', $ua)) return 'iphone';
    if (preg_match('/Android/i', $ua)) return 'android';
    if (preg_match('/Windows NT|Macintosh|X11|CrOS|Linux x86_64/i', $ua)) return 'computer';
    return 'other';
}
/* obvious bots: link previews, crawlers, scripts and an empty browser line. They go on to the destination; they are not counted. */
function qrIsBot(string $ua): bool {
    if (trim($ua) === '') return true;
    return (bool) preg_match('/bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebot|embedly|quora link|whatsapp|telegram|skypeuripreview|discord|'
        . 'curl|wget|python|httpclient|http-client|go-http|java\/|okhttp|axios|node-fetch|undici|libwww|scrapy|headless|phantom|lighthouse|pingdom|uptime|monitor|'
        . 'scanner|validator|feedfetcher|google-read-aloud|bitlybot|yahoo! slurp|bingpreview|petalbot|semrush|ahrefs|mj12|dotbot/i', $ua);
}
/* one scan: today's row for the code (+1 total, +1 unique the first time today's hash is seen, +1 for the device) in one short write */
function qrCount(string $id, string $ip, string $ua, ?int $now = null): void {
    $now = $now ?? time(); $day = date('Y-m-d', $now); $db = qrDb();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $s = $db->query("SELECT v FROM meta WHERE k = 'salt'")->fetchColumn(); [$sd, $salt] = $s ? explode('|', (string) $s, 2) + ['', ''] : ['', ''];
        if ($sd !== $day || $salt === '') {
            $salt = bin2hex(random_bytes(16));
            $db->prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('salt', ?)")->execute([$day . '|' . $salt]);
            $db->prepare('DELETE FROM seen WHERE date < ?')->execute([$day]);   /* yesterday's hashes go with yesterday's salt */
        }
        $h = substr(hash('sha256', $salt . '|' . $ip . '|' . $ua), 0, 32);
        $q = $db->prepare('INSERT OR IGNORE INTO seen (date, id, h) VALUES (?, ?, ?)'); $q->execute([$day, $id, $h]); $u = $q->rowCount() > 0 ? 1 : 0;
        $dev = qrDevice($ua);
        $db->prepare("INSERT INTO scan_day (id, date, total, uniq, $dev) VALUES (?, ?, 1, ?, 1) ON CONFLICT (id, date) DO UPDATE SET total = total + 1, uniq = uniq + excluded.uniq, $dev = $dev + 1")
            ->execute([$id, $day, $u]);
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
}
/* the small Peak page for a code that is paused, removed or not one of ours: Peak's name only, nothing of Traverse */
function qrInactivePage(): void {
    http_response_code(404); header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex');
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        . '<title>Peak Pickleball</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#1F3D67;color:#fff;font:17px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box">'
        . '<main style="max-width:420px"><div style="height:4px;width:64px;background:#23C5E2;border-radius:2px;margin:0 auto 22px"></div>'
        . '<p style="font-size:13px;letter-spacing:.14em;text-transform:uppercase;margin:0 0 8px;color:#23C5E2;font-weight:700">Peak Pickleball</p>'
        . '<h1 style="font-size:26px;line-height:1.2;margin:0 0 10px">This code isn’t active</h1>'
        . '<p style="margin:0 0 22px;color:#d6e2f2">The QR code you scanned isn’t pointing anywhere right now.</p>'
        . '<a href="https://peakpickleball.us/" style="display:inline-block;background:#23C5E2;color:#0b1b30;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:10px">Visit peakpickleball.us</a></main></body></html>';
    exit;
}
