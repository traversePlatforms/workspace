<?php
/* Peak digital business cards (16 Dec 2026, Matthew: "yes build the digital business card option"). Cammie Wilson, Peak's marketing
 * director, needs QR codes for Peak's pros (lesson coaches) that open their digital business card; QRCG hosted about 15 staff vCards, which
 * our maker could only mark "rebuild by hand". A card is one of our QR codes (code.kind = 'card') with its details beside it:
 *
 *   the QR code      links.peakpickleball.us/q/<code>   (qr-go.php: counted as a scan, then a 302 to the card page), so it is dynamic: the
 *                    details change without reprinting, and Pause / Remove stop it like any other code
 *   the card page    links.peakpickleball.us/c/<code>   (card.php: a mobile-first Peak page, no script, no cookie; each open counted)
 *   Save contact     links.peakpickleball.us/c/<code>/vcf   (a vCard 3.0 file for iPhone and Android, with the photo; each save counted)
 *   the photo        links.peakpickleball.us/c/<code>/p-<16 hex>.jpg   a new name with every upload (media is cached), never overwritten
 *
 * The data (qr-lib.php qrDb, peak-qr-data/ outside the web root): card (the details as JSON, the current photo's name), card_day (opens,
 * unique opens by the same daily-salted hash as scans, contact saves; per card per day, never an IP). The photos: peak-qr-data/card/,
 * each one decoded and drawn again with GD (desk-design.php dsGd), so no EXIF, GPS or camera data of the upload survives: <name>.jpg (at
 * most 900 px) and <name>-s.jpg (a 240 px square for the vCard).
 * Peak's own details on every card (org, address, website) are fixed here, not typed. Nothing about a pro is looked up anywhere: what is on
 * a card is what Peak's staff type into it. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once __DIR__ . '/qr-lib.php';

const CARD_ORG = 'Peak Pickleball';
const CARD_ADR = ['street' => '1730 Briargate Blvd', 'city' => 'Colorado Springs', 'region' => 'CO', 'zip' => '80920', 'country' => 'USA'];
const CARD_SITE = 'https://peakpickleball.us';
const CARD_FIELDS = ['name', 'title', 'phone', 'email', 'book', 'site', 'ig', 'fb', 'other', 'bio'];

/* the card page's address; the tests point it at their own server (DESK_CARD_BASE ending in '=': card.php?c=<id>&f=<file>) */
function cardBase(): string { $b = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_CARD_BASE') : ''; return $b !== '' ? (substr($b, -1) === '=' ? $b : rtrim($b, '/') . '/') : 'https://links.peakpickleball.us/c/'; }
function cardUrl(string $id, string $f = ''): string { $b = cardBase(); return $b . $id . ($f === '' ? '' : (substr($b, -1) === '=' ? '&f=' . rawurlencode($f) : '/' . $f)); }
function cardDir(): string { $d = qrDir() . '/card'; if (!is_dir($d)) { @mkdir($d, 0700, true); @chmod($d, 0700); } return $d; }
function cardPhotoFile(string $name, bool $small = false): string { return cardDir() . '/' . preg_replace('/[^a-z0-9-]/', '', $name) . ($small ? '-s' : '') . '.jpg'; }

/** a card's details and photo name, or null */
function cardGet(string $id): ?array {
    $q = qrDb()->prepare('SELECT data, photo FROM card WHERE id = ?'); $q->execute([$id]); $r = $q->fetch(); if (!$r) return null;
    $d = json_decode((string) $r['data'], true); $o = []; foreach (CARD_FIELDS as $k) $o[$k] = is_array($d) ? (string) ($d[$k] ?? '') : '';
    return ['data' => $o, 'photo' => (string) $r['photo']];
}

/* ---- the checks on what is typed ---- */
function cardLink($v, string $what, string $kind = ''): array {
    $u = trim((string) $v); if ($u === '') return ['url' => ''];
    /* a handle for Instagram or Facebook (@name or name) becomes its page */
    if ($kind !== '' && preg_match('/^(@?)([A-Za-z0-9._]{1,50})$/', $u, $m) && ($m[1] === '@' || !str_contains($m[2], '.'))) return ['url' => ($kind === 'ig' ? 'https://www.instagram.com/' : 'https://www.facebook.com/') . $m[2]];
    if (preg_match('/[\x00-\x20\x7F<>"]/', $u)) return ['error' => "The $what link can’t have spaces in it."];
    if (!preg_match('#^[a-z][a-z0-9+.-]*:#i', $u)) $u = 'https://' . $u;
    if (strlen($u) > 1000) return ['error' => "The $what link is too long."];
    $p = parse_url($u); $sch = strtolower((string) ($p['scheme'] ?? '')); $host = strtolower((string) ($p['host'] ?? ''));
    if (!in_array($sch, ['https', 'http'], true)) return ['error' => "Use a web address for the $what link (https://...)."];
    if ($host === '' || !preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host) || isset($p['user']) || isset($p['pass'])) return ['error' => "The $what link doesn’t look like a web address."];
    return ['url' => $u];
}
/** the details as typed -> [clean details] or ['error' => ...]; $old fills what the body leaves out (an edit sends only what changed) */
function cardClean(array $b, array $old = []): array {
    $o = []; foreach (CARD_FIELDS as $k) $o[$k] = array_key_exists($k, $b) ? (string) $b[$k] : (string) ($old[$k] ?? '');
    $o['name'] = clean($o['name'], 80); if ($o['name'] === '') return ['error' => 'Add the person’s name.'];
    $o['title'] = clean($o['title'], 60);
    $ph = trim($o['phone']);
    if ($ph !== '') { if (!preg_match('/^[0-9+().\s-]{7,30}$/', $ph) || strlen(preg_replace('/\D/', '', $ph)) < 7 || strlen(preg_replace('/\D/', '', $ph)) > 15) return ['error' => 'That phone number doesn’t look right.'];
        $ph = preg_replace('/\s+/', ' ', $ph); }
    $o['phone'] = $ph;
    $em = trim($o['email']); if ($em !== '' && (strlen($em) > 120 || !filter_var($em, FILTER_VALIDATE_EMAIL))) return ['error' => 'That email address doesn’t look right.']; $o['email'] = $em;
    foreach (['book' => ['Book a lesson', ''], 'site' => ['website', ''], 'ig' => ['Instagram', 'ig'], 'fb' => ['Facebook', 'fb'], 'other' => ['DUPR / other', '']] as $k => [$w, $kind]) {
        $u = cardLink($o[$k], $w, $kind); if (isset($u['error'])) return ['error' => $u['error']]; $o[$k] = $u['url'];
    }
    $bio = str_replace(["\r\n", "\r"], "\n", $o['bio']); $bio = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', $bio) ?? ''; $bio = preg_replace("/\n{3,}/", "\n\n", $bio) ?? '';
    $o['bio'] = trim(mb_substr($bio, 0, 500));
    return $o;
}
/** a link's own words for a button: DUPR when it is a DUPR page, else the site's name */
function cardOtherLabel(string $u): string { $h = strtolower((string) parse_url($u, PHP_URL_HOST)); if (preg_match('/(^|\.)dupr\.(com|gg)$/', $h)) return 'DUPR'; return preg_replace('/^www\./', '', $h) ?: 'Link'; }
function cardTel(string $ph): string { $d = preg_replace('/[^0-9+]/', '', $ph); return $d !== '' && $d[0] !== '+' && strlen($d) === 10 ? '+1' . $d : $d; }

/* ---- the photo: a data: URL from the maker -> two fresh JPEGs drawn again by GD (no metadata survives), under a new name ---- */
function cardPhotoSave(string $data): array {
    if (!function_exists('dsDecodeData') || !function_exists('dsGd')) return ['error' => 'Photos can’t be taken right now.'];
    $b = dsDecodeData($data, 12 * 1024 * 1024); if ($b === null) return ['error' => 'That photo didn’t come through. Use a JPG, PNG or WEBP.'];
    $im = dsGd($b); if (is_string($im)) return ['error' => $im];
    $big = dsScaled($im, 900);
    /* the vCard's: a centred square, 240 px */
    $w = imagesx($big); $h = imagesy($big); $s = min($w, $h); $sq = imagecreatetruecolor(240, 240);
    imagecopyresampled($sq, $big, 0, 0, (int) (($w - $s) / 2), (int) (($h - $s) / 4), 240, 240, $s, $s);   /* a little above the middle: faces sit high */
    $name = 'p-' . bin2hex(random_bytes(8)); $jb = dsJpeg($big, 84); $js = dsJpeg($sq, 78); imagedestroy($big); imagedestroy($sq);
    foreach ([[cardPhotoFile($name), $jb], [cardPhotoFile($name, true), $js]] as [$f, $bytes]) {
        $t = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (file_put_contents($t, $bytes) !== strlen($bytes) || !@chmod($t, 0600) || !rename($t, $f)) { @unlink($t); return ['error' => 'The photo couldn’t be saved.']; }
    }
    return ['name' => $name, 'w' => $w, 'h' => $h];
}

/* ---- the vCard (3.0: what iPhone Contacts and Android's contacts apps both read) ---- */
function vcEsc(string $s): string { return str_replace(["\\", "\n", ',', ';'], ["\\\\", '\\n', '\\,', '\\;'], $s); }
/** folded at 75 octets (RFC 2425), never inside a UTF-8 character; lines end CRLF */
function vcFold(string $line): string {
    if (strlen($line) <= 75) return $line . "\r\n";
    $out = ''; $cur = ''; $lim = 75;
    foreach (preg_split('//u', $line, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $ch) { if (strlen($cur) + strlen($ch) > $lim) { $out .= $cur . "\r\n "; $cur = ''; $lim = 74; } $cur .= $ch; }
    return $out . $cur . "\r\n";
}
function cardVcf(array $d, string $photo = '', string $page = ''): string {
    $parts = preg_split('/\s+/', trim($d['name'])) ?: [$d['name']]; $last = count($parts) > 1 ? array_pop($parts) : ''; $first = implode(' ', $parts);
    $L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' . vcEsc($last) . ';' . vcEsc($first) . ';;;', 'FN:' . vcEsc($d['name']), 'ORG:' . vcEsc(CARD_ORG)];
    if ($d['title'] !== '') $L[] = 'TITLE:' . vcEsc($d['title']);
    if ($d['phone'] !== '') $L[] = 'TEL;TYPE=CELL,VOICE:' . vcEsc($d['phone']);
    if ($d['email'] !== '') $L[] = 'EMAIL;TYPE=INTERNET,WORK:' . vcEsc($d['email']);
    $a = CARD_ADR; $L[] = 'ADR;TYPE=WORK:;;' . vcEsc($a['street']) . ';' . vcEsc($a['city']) . ';' . vcEsc($a['region']) . ';' . vcEsc($a['zip']) . ';' . vcEsc($a['country']);
    /* the links, each with its name (iPhone shows X-ABLabel; Android keeps the address) */
    $n = 0; $url = function (string $u, string $label) use (&$L, &$n) { $n++; $L[] = "item$n.URL:" . $u; $L[] = "item$n.X-ABLabel:" . vcEsc($label); };
    $url(CARD_SITE, 'Peak Pickleball');
    if ($d['book'] !== '') $url($d['book'], 'Book a lesson');
    if ($d['site'] !== '') $url($d['site'], 'Website');
    if ($d['ig'] !== '') $url($d['ig'], 'Instagram');
    if ($d['fb'] !== '') $url($d['fb'], 'Facebook');
    if ($d['other'] !== '') $url($d['other'], cardOtherLabel($d['other']));
    if ($page !== '') $url($page, 'Card');
    if ($d['bio'] !== '') $L[] = 'NOTE:' . vcEsc($d['bio']);
    if ($photo !== '') $L[] = 'PHOTO;ENCODING=b;TYPE=JPEG:' . base64_encode($photo);
    $L[] = 'END:VCARD';
    return implode('', array_map('vcFold', $L));
}
function cardSlug(string $s): string { $t = strtolower(trim(preg_replace('/[^A-Za-z0-9]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s) ?? '', '-')); return $t !== '' ? substr($t, 0, 60) : 'contact'; }

/* ---- one open or one save: today's row (+1, +1 unique the first time today's hash is seen for this card), as qr-lib.php qrCount ---- */
function cardCount(string $id, string $what, string $ip, string $ua, ?int $now = null): void {
    $now = $now ?? time(); $day = date('Y-m-d', $now); $db = qrDb();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $u = 0;
        if ($what === 'view') {
            $s = $db->query("SELECT v FROM meta WHERE k = 'salt'")->fetchColumn(); [$sd, $salt] = $s ? explode('|', (string) $s, 2) + ['', ''] : ['', ''];
            if ($sd !== $day || $salt === '') { $salt = bin2hex(random_bytes(16)); $db->prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('salt', ?)")->execute([$day . '|' . $salt]); $db->prepare('DELETE FROM seen WHERE date < ?')->execute([$day]); }
            $h = substr(hash('sha256', $salt . '|' . $ip . '|' . $ua), 0, 32);
            $q = $db->prepare('INSERT OR IGNORE INTO seen (date, id, h) VALUES (?, ?, ?)'); $q->execute([$day, 'card:' . $id, $h]); $u = $q->rowCount() > 0 ? 1 : 0;
            $db->prepare('INSERT INTO card_day (id, date, views, uniq, saves) VALUES (?, ?, 1, ?, 0) ON CONFLICT (id, date) DO UPDATE SET views = views + 1, uniq = uniq + excluded.uniq')->execute([$id, $day, $u]);
        } else $db->prepare('INSERT INTO card_day (id, date, views, uniq, saves) VALUES (?, ?, 0, 0, 1) ON CONFLICT (id, date) DO UPDATE SET saves = saves + 1')->execute([$id, $day]);
        $db->exec('COMMIT');
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
}

/* ---- the card page: one self-contained Peak page, no script, no cookie, nothing from outside ---- */
function cardIcon(string $k): string {
    $p = ['call' => '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
        'mail' => '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
        'book' => '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15l2.5 2.5L16 13"/>',
        'save' => '<path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
        'web' => '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
        'ig' => '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>',
        'fb' => '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8a0 0 0 0 1 0 0"/>',
        'link' => '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
        'pin' => '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'][$k] ?? '';
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' . $p . '</svg>';
}
/**
 * the page's HTML. $u: fn(string $f): string, the address of the card's own files ('vcf', the photo's name + '.jpg', 'logo.png',
 * 'icon.png', 'manifest.webmanifest'); $preview: shown inside the maker for a card that may be paused (a band says so, no robots, no counts)
 */
function cardPage(array $d, string $photo, callable $u, string $preview = ''): string {
    $e = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $nm = $d['name']; $ti = $d['title'];
    $acts = '';
    if ($d['phone'] !== '') $acts .= '<a class="act" href="tel:' . $e(cardTel($d['phone'])) . '">' . cardIcon('call') . '<span>Call</span></a>';
    if ($d['email'] !== '') $acts .= '<a class="act" href="mailto:' . $e($d['email']) . '">' . cardIcon('mail') . '<span>Email</span></a>';
    if ($d['book'] !== '') $acts .= '<a class="act" href="' . $e($d['book']) . '" rel="noopener">' . cardIcon('book') . '<span>Book a lesson</span></a>';
    $soc = '';
    foreach ([['ig', 'Instagram'], ['fb', 'Facebook'], ['other', $d['other'] !== '' ? cardOtherLabel($d['other']) : ''], ['site', 'Website']] as [$k, $label]) {
        if ($d[$k] === '') continue;
        $in = $k === 'other' ? ($label === 'DUPR' ? '<b class="dupr">DUPR</b>' : cardIcon('link')) : cardIcon($k === 'site' ? 'web' : $k);
        $soc .= '<a class="soc" data-k="' . $k . '" href="' . $e($d[$k]) . '" rel="noopener" aria-label="' . $e($label) . '" title="' . $e($label) . '">' . $in . '</a>';
    }
    $initials = implode('', array_map(fn($w) => mb_strtoupper(mb_substr($w, 0, 1)), array_slice(preg_split('/\s+/', trim($nm)) ?: [], 0, 2)));
    $ph = $photo !== '' ? '<img class="ph" src="' . $e($u($photo . '.jpg')) . '" alt="' . $e($nm) . '" width="148" height="148">' : '<div class="ph none" aria-hidden="true">' . $e($initials) . '</div>';
    $bio = $d['bio'] !== '' ? '<p class="bio">' . nl2br($e($d['bio'])) . '</p>' : '';
    $a = CARD_ADR; $adr = $a['street'] . ', ' . $a['city'] . ', ' . $a['region'] . ' ' . $a['zip'];
    $desc = trim($ti . ($ti !== '' ? ' at ' : '') . CARD_ORG . ', Colorado Springs');
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        . '<meta name="robots" content="noindex,nofollow"><title>' . $e($nm . ' · ' . CARD_ORG) . '</title><meta name="description" content="' . $e($desc) . '">'
        . '<meta name="theme-color" content="#1F3D67"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">'
        . '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="' . $e(mb_substr($nm, 0, 30)) . '"><meta name="application-name" content="' . $e(mb_substr($nm, 0, 30)) . '">'
        . '<meta name="format-detection" content="telephone=no"><link rel="apple-touch-icon" href="' . $e($u('icon.png')) . '"><link rel="icon" href="' . $e($u('icon.png')) . '">'
        . ($preview === '' ? '<link rel="manifest" href="' . $e($u('manifest.webmanifest')) . '">' : '')
        . '<style>'
        . ':root{--navy:#1F3D67;--cyan:#23C5E2;--black:#231F20;--ink:#231F20;--soft:#5a5f68;--bg:#eef2f6;color-scheme:light}*{box-sizing:border-box}html,body{margin:0}'
        . 'body{background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased;min-height:100vh}'
        . '.pv{background:#f4a259;color:#231F20;text-align:center;font-weight:700;font-size:14px;padding:8px 12px}'
        . '.wrap{max-width:460px;margin:0 auto;padding:0 0 28px;min-height:100vh;background:#fff;box-shadow:0 0 0 1px #dde3ea}'
        . '.hd{background:var(--navy);padding:calc(env(safe-area-inset-top) + 22px) 22px 82px;text-align:center;position:relative;border-bottom:4px solid var(--cyan)}'
        . '.hd img{height:20px;width:auto;max-width:78%;display:inline-block}'
        . '.ph{display:block;width:148px;height:148px;border-radius:50%;object-fit:cover;margin:-74px auto 0;border:5px solid #fff;background:#dfe6ee;position:relative;box-shadow:0 6px 18px #1f3d6733}'
        . '.ph.none{display:grid;place-items:center;font:800 46px/1 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;background:var(--navy)}'
        . '.who{text-align:center;padding:14px 22px 4px}h1{font:800 27px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:0;color:var(--black);overflow-wrap:anywhere}'
        . '.ti{margin:4px 0 0;color:var(--navy);font-weight:700;font-size:16.5px}.org{margin:2px 0 0;color:var(--soft);font-size:14.5px}'
        . '.save{display:flex;align-items:center;justify-content:center;gap:10px;margin:18px 22px 0;min-height:56px;border-radius:14px;background:var(--cyan);color:#07243a;font-weight:800;font-size:18px;text-decoration:none;box-shadow:0 4px 12px #23c5e255}'
        . '.save svg,.act svg,.soc svg,.ft svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}'
        . '.acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:10px;margin:14px 22px 0}'
        . '.act{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;min-height:74px;border-radius:14px;background:var(--navy);color:#fff;text-decoration:none;font-weight:700;font-size:14.5px;text-align:center;padding:8px 6px}'
        . '.socs{display:flex;justify-content:center;flex-wrap:wrap;gap:12px;margin:18px 22px 0}'
        . '.soc{display:grid;place-items:center;width:50px;height:50px;border-radius:50%;border:2px solid var(--navy);color:var(--navy);text-decoration:none}.soc .dupr{font:900 12.5px/1 system-ui,sans-serif;letter-spacing:.02em}'
        . 'a:focus-visible{outline:3px solid var(--black);outline-offset:3px}'
        . '.bio{margin:20px 22px 0;padding:14px 16px;background:#f3f6f9;border-radius:12px;border-left:4px solid var(--cyan);color:#2f343b;font-size:15.5px;overflow-wrap:anywhere}'
        . '.ft{margin:24px 22px 0;padding-top:16px;border-top:1px solid #e2e7ed;color:var(--soft);font-size:14px;display:grid;gap:8px}'
        . '.ft a,.ft span{display:flex;align-items:center;gap:8px;color:var(--soft);text-decoration:none}.ft a:hover{color:var(--navy)}.ft svg{width:18px;height:18px}'
        . '@media (min-width:600px){body{padding:28px 0}.wrap{border-radius:22px;overflow:hidden;min-height:0;box-shadow:0 10px 40px #1f3d6726}}'
        . '</style></head><body>' . ($preview !== '' ? '<div class="pv">' . $e($preview) . '</div>' : '')
        . '<main class="wrap"><header class="hd"><img src="' . $e($u('logo.png')) . '" alt="Peak Pickleball" width="240" height="23"></header>' . $ph
        . '<section class="who"><h1>' . $e($nm) . '</h1>' . ($ti !== '' ? '<p class="ti">' . $e($ti) . '</p>' : '') . '<p class="org">' . $e(CARD_ORG) . '</p></section>'
        . '<a class="save" id="save" href="' . $e($u('vcf')) . '" download="' . $e(cardSlug($nm)) . '.vcf">' . cardIcon('save') . '<span>Save contact</span></a>'
        . ($acts !== '' ? '<nav class="acts" aria-label="Contact">' . $acts . '</nav>' : '')
        . ($soc !== '' ? '<nav class="socs" aria-label="Links">' . $soc . '</nav>' : '') . $bio
        . '<footer class="ft"><span>' . cardIcon('pin') . $e($adr) . '</span><a href="' . $e(CARD_SITE) . '/" rel="noopener">' . cardIcon('web') . 'peakpickleball.us</a></footer>'
        . '</main></body></html>';
}
/** the card's small web-app manifest (Add to Home Screen on Android) */
function cardManifest(array $d, string $id, callable $u): string {
    return (string) json_encode(['name' => $d['name'] . ' · ' . CARD_ORG, 'short_name' => mb_substr($d['name'], 0, 12), 'start_url' => cardUrl($id), 'scope' => cardUrl($id), 'display' => 'browser',
        'background_color' => '#ffffff', 'theme_color' => '#1F3D67', 'icons' => [['src' => $u('icon.png'), 'sizes' => '180x180', 'type' => 'image/png']]], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}
/** the static files every card page uses (Peak's white logo and the icon), from the app's own folder */
function cardAsset(string $f): ?string {
    $m = ['logo.png' => dirname(__DIR__) . '/design/kit/logo-fit-white.png', 'icon.png' => dirname(__DIR__) . '/qr/card-icon.png'];
    return isset($m[$f]) && is_file($m[$f]) ? $m[$f] : null;
}
