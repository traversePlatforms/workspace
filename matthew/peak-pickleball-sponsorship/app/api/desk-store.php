<?php
/* Peak desk records (2026-11-17, Matthew: "data needs to be stored differently and I think infomation needs to be tracked better like it
 * is in sixfold. I would almost treat it like a pipeline similiar to sixfold. So that I and everyone else can start reaching out to these
 * companies").
 *
 * Every company is one record in desk.sqlite: a sponsor lead or an expo lead, with its contacts, every touch (call, voicemail, email,
 * text, in person, LinkedIn: who, when, how it went, a note, a follow-up), its stage and the stage history, its owner and its next
 * follow-up. Tours, proposals, packages, the P&L and an activity index (for the counts per person) sit beside them.
 *
 * The append-only logs stay the permanent record: events.log (sponsors) and expo-events.log (expo). Every save is written to the log
 * first, then read into the database, under one lock (desk.lock), so two people saving at once never lose a change. Anything else that
 * writes to a log (the Peak email sender's reply notes) is read in the same way on the next request. The database can always be rebuilt
 * from the research lists (seed.json, peak-records.json, expo-seed.json) plus the logs: it is, whenever a list is rebuilt, and on
 * `php desk.php rebuild`. Nothing is ever deleted: Remove is a log row, and so is an undone touch.
 *
 * The old desk's stages are read into the new ones (SP_LEGACY, XP_LEGACY); its rows are never rewritten. */
declare(strict_types=1);
/* 8 Dec 2026 (Matthew: "Make scotts like brandon and not like mine ... scott and brandons should be the same"): Peak's leads, who get
   Brandon's access by name everywhere on the desk: every proposal (PR_ALL), Send to sign while it is off (CT_EARLY), the home screen's
   contracts tile (HOME_CONTRACTS_FOR), Hiring (HR_PEOPLE) and making proposals. Matthew alone has everything (he is the owner, not in here).
   9 Dec 2026 (Matthew): Hiring is no longer by this list (Scott is off it, Brandon stays: desk-hiring.php HR_PEOPLE); Leads' Everyone
   switch is a per-person setting (php desk.php setdesk ... leads=all), given to both. */
if (!defined('PEAK_LEADS')) define('PEAK_LEADS', ['Brandon Long', 'Scott Wilson']);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }   /* 18 Nov: a code file, never opened on its own */
date_default_timezone_set('America/Denver');   /* Colorado time: "today" and "this week" are Peak's */
if (!defined('DATA_DIR')) {
    $deskLocal = PHP_SAPI === 'cli-server' || PHP_SAPI === 'cli';
    $deskOut = dirname(__DIR__, 3) . '/peak-desk-data';
    define('DATA_DIR', getenv('DESK_DATA') ?: (is_dir($deskOut) ? $deskOut : ($deskLocal ? dirname(__DIR__) . '/../desk-data-local' : $deskOut)));
}
const STORE_V = 4;   /* bump to rebuild every database from the logs after a change to how rows are read (4: desk emails, 2026-11-19) */

/* ---- the stages ---- */
const SP_STAGES = ['new' => 'To contact', 'called' => 'Called', 'voicemail' => 'Left voicemail', 'emailed' => 'Emailed', 'texted' => 'Texted',
    'meeting' => 'Meeting / tour booked', 'proposal' => 'Proposal sent', 'signed' => 'Signed', 'notnow' => 'Not now', 'lost' => 'Lost'];
const XP_STAGES = ['new' => 'To contact', 'contacted' => 'Contacted', 'tour' => 'Tour booked', 'quote' => 'Quote sent', 'booked' => 'Booked',
    'notnow' => 'Not now', 'lost' => 'Lost'];
/* the old desk's stages (before 2026-11-17), read as the new ones; the old rows stay as written */
const SP_LEGACY = ['contacted' => 'called', 'tour' => 'meeting', 'toured' => 'meeting', 'no' => 'lost'];
const XP_LEGACY = ['talking' => 'contacted', 'visit' => 'tour', 'proposal' => 'quote', 'notfit' => 'lost'];
/* how someone was reached, and how each can go */
const METHODS = ['call' => 'Call', 'voicemail' => 'Voicemail', 'email' => 'Email', 'text' => 'Text', 'inperson' => 'In person', 'linkedin' => 'LinkedIn', 'other' => 'Contacted'];
const OUTS = ['noanswer' => 'No answer', 'talked' => 'Talked', 'wrong' => 'Wrong number', 'left' => 'Left a voicemail', 'sent' => 'Sent', 'replied' => 'Replied', 'auto' => 'Auto-reply',
    'bounced' => 'Bounced', 'met' => 'Met', 'toured' => 'Toured Peak', 'noshow' => 'Did not show', 'contacted' => 'Contacted'];
const MOUTS = ['call' => ['noanswer', 'talked', 'wrong'], 'voicemail' => ['left'], 'email' => ['sent', 'replied', 'bounced'], 'text' => ['sent', 'replied'],
    'inperson' => ['met', 'toured', 'noshow'], 'linkedin' => ['sent', 'replied'], 'other' => ['contacted']];

function W(string $w): array {
    static $C = null;
    $C ??= [
        'sponsor' => ['log' => 'events.log', 'stages' => SP_STAGES, 'legacy' => SP_LEGACY, 'field' => 'status',
            'T' => ['stage' => 'status', 'note' => 'note', 'notedel' => 'notedel', 'next' => 'next', 'contact' => 'contact', 'add' => 'lead', 'del' => 'leaddel', 'back' => 'leadback',
                'touch' => 'touch', 'touchdel' => 'touchdel', 'owner' => 'owner', 'tour' => 'tour', 'tourdel' => 'tourdel', 'tourout' => 'tourout', 'tourmove' => 'tourmove',
                'dnc' => 'dnc', 'templates' => 'templates', 'contactedit' => 'contactedit', 'contactdel' => 'contactdel', 'tourmail' => 'tourmail', 'dmail' => 'dmail', 'dmailres' => 'dmailres', 'tourrsvp' => 'tourrsvp', 'rename' => 'rename'],
            /* the order a deal moves in; Not now and Lost sit outside it */
            'path' => ['new', 'called', 'voicemail', 'emailed', 'texted', 'meeting', 'proposal', 'signed'], 'reach' => 5,
            'byMethod' => ['call' => 'called', 'voicemail' => 'voicemail', 'email' => 'emailed', 'text' => 'texted', 'inperson' => 'called', 'linkedin' => 'emailed', 'other' => 'called'],
            'tourSt' => 'meeting', 'propSt' => 'proposal', 'winSt' => 'signed', 'done' => ['signed', 'lost']],
        'expo' => ['log' => 'expo-events.log', 'stages' => XP_STAGES, 'legacy' => XP_LEGACY, 'field' => 'stage',
            'T' => ['stage' => 'xstage', 'note' => 'xnote', 'notedel' => 'xnotedel', 'next' => 'xnext', 'contact' => 'xcontact', 'add' => 'xlead', 'del' => 'xdel', 'back' => 'xback',
                'touch' => 'xtouch', 'touchdel' => 'xtouchdel', 'owner' => 'xowner', 'tour' => 'xtour', 'tourdel' => 'xtourdel', 'tourout' => 'xtourout', 'tourmove' => 'xtourmove',
                'dnc' => 'xdnc', 'templates' => 'xtemplates', 'contactedit' => 'xcontactedit', 'contactdel' => 'xcontactdel', 'tourmail' => 'xtourmail', 'dmail' => 'xdmail', 'dmailres' => 'xdmailres', 'tourrsvp' => 'xtourrsvp', 'golfmove' => 'xgolfmove', 'rename' => 'xrename'],   /* 9 Dec: a golf course moved into the Expo leads (GOLF_LIST below) */
            'path' => ['new', 'contacted', 'tour', 'quote', 'booked'], 'reach' => 2,
            'byMethod' => array_fill_keys(array_keys(METHODS), 'contacted'),
            'tourSt' => 'tour', 'propSt' => 'quote', 'winSt' => 'booked', 'done' => ['booked', 'lost']],
    ];
    if (!isset($C[$w])) throw new InvalidArgumentException('world');
    return $C[$w];
}
function stageKey(string $w, string $raw): string { $C = W($w); return $C['legacy'][$raw] ?? $raw; }
/* where a deal is in its path (-1 for Not now and Lost) */
function stageRank(string $w, string $st): int { $i = array_search($st, W($w)['path'], true); return $i === false ? -1 : (int) $i; }
/* the stage a touch moves a company to, or '' to leave it: forward only, and only while it is still being reached (To contact .. Texted) */
function advanceFor(string $w, string $cur, string $m): string {
    $C = W($w); $to = $C['byMethod'][$m] ?? ''; $r = stageRank($w, $cur);
    if ($to === '' || $r < 0 || $r >= $C['reach']) return '';
    return stageRank($w, $to) > $r ? $to : '';
}
/* the stage a tour or a proposal moves it to: from anywhere earlier, Not now and Lost included (they are talking again) */
function forwardTo(string $w, string $cur, string $to): string { $r = stageRank($w, $cur); return ($r < 0 || $r < stageRank($w, $to)) && $cur !== $to ? $to : ''; }

/* ---- Golf courses (2026-12-09, Nneka via Matthew: "do a scape of all outdoor golf courses in the area and add them to the expo section";
   Matthew: "build this into expos but have it be a different tab then the expo leads for her"). Expo-world cards with list = GOLF_LIST:
   the same card, touches, notes, follow-ups, tours and owners as an Expo lead, seen by whoever sees the Expo leads, but on their own tab
   (the page keeps them out of the Expo leads' lists and counts) and never on the sponsor side. Move to Expo leads (golfmove) takes the
   list off. The Peak email sender's expo blast leaves every golf card out, moved or not (mail/public/lib.php pmCompanySkip 'golf').
   Loaded with php desk.php golfload (tools/load-golf.sh). ---- */
const GOLF_LIST = 'golf';
const GOLF_ACCESS = ['public', 'private', 'municipal', 'military', 'resort', 'semi-private'];   /* only where a source says so */
const GOLF_BY = 'Golf course list';   /* who the loaded cards are added by: no desk account, so nobody owns them */

/* ---- the private calendar link guard (2026-12-04) ----
   4 Dec: a seller pasted her My calendar link (api/desk.php?action=calfeed&p=...&t=...) into a reply to a prospect instead of her booking
   link: the prospect's mail app tried to subscribe to it, and anyone with it sees that person's tours and follow-ups. Matthew: the desk refuses
   any email whose subject or words carry a private calendar link (action=calfeed, or a webcal: link to the desk), in every path that sends:
   desk emails from a card and their Retry (dmSend, dmDeliver: proposals, contracts, the signed copy, welcome, receipts and invoices go that
   way too), Inbox replies (inReply), the outreach templates (dmSend), tour confirmations, moves and cancellations and the host's invite
   (tmSend, tmHostSend, the Settings test), and the saving of a signature, a message template or the tour email wording. */
const DESK_CALLINK_WHY = 'Not sent: this email has a private calendar link in it (the link from More, My calendar). That link is only for your own calendar: anyone who gets it sees your tours and follow-ups. Take it out, and use “Insert my booking link” to let them pick a time.';
/** whether any of these words carry a private calendar link: action=calfeed (also %3D-encoded), or a webcal: link to the desk */
function deskCalLink(string ...$parts): bool {
    $s = implode("\n", $parts);
    return (bool) preg_match('~action(?:=|%3d|&#61;)calfeed|webcals?(?::|%3a)(?://|%2f%2f)[^\s"\'<>]*(?:peak-desk|desk\.php|calfeed)~i', $s);
}

/* ---- files ---- */
/** the PHP to run desk-mail.php with (2026-11-21): PHP_BINARY on the command line, /usr/local/bin/php from the web. Under the web server (apache2handler)
    PHP_BINARY is EMPTY, so proc_open([PHP_BINARY, ...]) started nothing and every booking heads-up from the booking page was silently lost (checked live
    21 Nov with a probe: binary=[] gave no output, /usr/local/bin/php answered). The Prospect Desk's alert had the same fix (jvAlert). */
function deskPhp(): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) && PHP_BINARY !== '' ? PHP_BINARY : (is_file('/usr/local/bin/php') ? '/usr/local/bin/php' : 'php'); }
function jread(string $f, $def) { $s = @file_get_contents(DATA_DIR . '/' . $f); if ($s === false) return $def; $j = json_decode($s, true); return $j === null ? $def : $j; }
function jwrite(string $f, $v): bool { $t = DATA_DIR . '/' . $f . '.tmp' . bin2hex(random_bytes(3)); if (file_put_contents($t, json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) === false) return false; return rename($t, DATA_DIR . '/' . $f); }
function jline(array $r): string { return json_encode($r, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n"; }
/** who ran it and Matthew's words (12 Dec 2026, access review): a row written through php desk.php as carries via ("J.A.R.V.I.S."), and
    one sent on Matthew's go (--go) carries go, his words for that send; nothing for a person's own press */
function deskGoMark(): array { return (defined('DESK_VIA') ? ['via' => DESK_VIA] : []) + (defined('DESK_VIA') && defined('DESK_GO') ? ['go' => DESK_GO] : []); }
function logAdd(array $row, string $f = 'events.log'): bool { return (bool) file_put_contents(DATA_DIR . '/' . $f, jline($row), FILE_APPEND | LOCK_EX); }
function logRows(string $f = 'events.log'): array { $out = []; $fh = @fopen(DATA_DIR . '/' . $f, 'r'); if (!$fh) return $out; while (($l = fgets($fh)) !== false) { $r = json_decode($l, true); if (is_array($r)) $out[] = $r; } fclose($fh); return $out; }
function clean($v, int $max): string { $t = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string) $v) ?? ''); return mb_substr($t, 0, $max); }
function noteKey(array $r): string { return substr(sha1($r['at'] . '|' . $r['by'] . '|' . $r['note']), 0, 8); }
function newKey(): string { return bin2hex(random_bytes(5)); }
function okDay(string $d): bool { return (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && checkdate((int) substr($d, 5, 2), (int) substr($d, 8, 2), (int) substr($d, 0, 4)); }
function okTime(string $t): bool { return (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $t); }

/* one writer at a time: the database and the logs change together */
function &deskLockHeld() { static $fh = null; return $fh; }
function withLock(callable $fn) {
    $held = &deskLockHeld();
    if ($held) return $fn();   /* already ours in this request: a second flock on a new handle would wait on itself */
    $fh = fopen(DATA_DIR . '/desk.lock', 'c'); if (!$fh) throw new RuntimeException('No lock file.');
    flock($fh, LOCK_EX); $held = $fh;
    try { return $fn(); } finally { $held = null; flock($fh, LOCK_UN); fclose($fh); }
}
/* let go of the desk's lock for slow work that saves nothing on the desk (29 Nov review: a website look-up fetched pages for up to two
   minutes while every other save, the email sender's notes and bookings waited behind it), then take it again. Only for a caller that
   writes nothing to the desk from what it read before the pause. */
function lockPause(callable $fn) {
    $held = &deskLockHeld(); $fh = $held;
    if (!$fh) return $fn();
    $held = null; flock($fh, LOCK_UN);
    try { return $fn(); } finally { flock($fh, LOCK_EX); $held = $fh; }
}

/* 30 Nov 2026 (Matthew: "on the peak desk when someone is emailed automatic it needs to be flagged as me emailing them"): the Peak email
   sender still writes as "Peak email" (its skip rules, the blast alerts and STOP depend on it); what people read says Matthew's automatic
   email. And ("if someone reaches back out to them after an automatic email from me ... switch it over to him"): a card owned by "Peak email"
   is as open as one owned by nobody, so a seller's own call, text, email or tour, or Take it, makes it theirs. */
const PE_BY = 'Peak email';
const PE_SHOW = 'Matthew Sharpe (automatic email)';
function ownerOpen(string $o): bool { return $o === '' || $o === PE_BY; }
function deskWho(string $n): string { return $n === PE_BY ? PE_SHOW : $n; }

/* who can own a company: the sellers and admins (and, for expo leads, the expo-only accounts); never the read-only check account */
function owners(string $w): array {
    $o = [];
    foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) {
        $n = (string) ($a['name'] ?? ''); $r = (string) ($a['role'] ?? '');
        if ($n === '' || $n === 'Claude Check') continue;
        if (in_array($r, ['admin', 'seller'], true) || ($w === 'expo' && $r === 'expo')) $o[$n] = 1;
    }
    $o = array_keys($o); sort($o); return $o;
}

/* calendar text (moved here from desk.php 2026-11-19: the booking page uses them too) */
function icsEsc(string $s): string { return str_replace(["\\", ';', ',', "\r", "\n"], ['\\\\', '\\;', '\\,', '', '\\n'], $s); }
function icsFold(string $line): string { $out = ''; while (strlen($line) > 74) { $cut = 74; while ($cut > 0 && (ord($line[$cut]) & 0xC0) === 0x80) $cut--; $out .= substr($line, 0, $cut) . "\r\n "; $line = substr($line, $cut); } return $out . $line; }

/* ---- the database ---- */
function db(): PDO {
    static $db = null; if ($db) return $db;
    $f = DATA_DIR . '/desk.sqlite'; $new = !is_file($f);
    $db = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout = 10000'); $db->exec('PRAGMA journal_mode = DELETE'); $db->exec('PRAGMA synchronous = FULL');
    $db->exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS company (world TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, list TEXT NOT NULL DEFAULT \'\', stage TEXT NOT NULL,
            owner TEXT NOT NULL DEFAULT \'\', next_date TEXT NOT NULL DEFAULT \'\', last_at INTEGER NOT NULL DEFAULT 0, stage_at INTEGER NOT NULL DEFAULT 0,
            off INTEGER NOT NULL DEFAULT 0, rec TEXT NOT NULL, PRIMARY KEY (world, id));
        CREATE INDEX IF NOT EXISTS company_stage ON company (world, stage);
        CREATE INDEX IF NOT EXISTS company_owner ON company (world, owner);
        CREATE INDEX IF NOT EXISTS company_next ON company (world, next_date);
        CREATE TABLE IF NOT EXISTS tour (tid TEXT PRIMARY KEY, world TEXT NOT NULL, id TEXT NOT NULL, date TEXT NOT NULL DEFAULT \'\', off INTEGER NOT NULL DEFAULT 0, rec TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS proposal (pid TEXT PRIMARY KEY, world TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, rec TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS setting (world TEXT NOT NULL, k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (world, k));
        CREATE TABLE IF NOT EXISTS act (world TEXT NOT NULL, at INTEGER NOT NULL, who TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, k TEXT NOT NULL DEFAULT \'\');
        CREATE INDEX IF NOT EXISTS act_at ON act (world, at);
        CREATE INDEX IF NOT EXISTS act_k ON act (k);');
    if ($new) @chmod($f, 0660);
    return $db;
}
function metaGet(string $k): ?string { $q = db()->prepare('SELECT v FROM meta WHERE k = ?'); $q->execute([$k]); $v = $q->fetchColumn(); return $v === false ? null : (string) $v; }
function metaSet(string $k, string $v): void { db()->prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v')->execute([$k, $v]); }

/* ---- the research lists, before anything was done to them ---- */
function baseRec(): array { return ['stage' => 'new', 'stageAt' => 0, 'owner' => '', 'next' => null, 'touches' => [], 'hist' => [], 'notes' => [], 'added' => [], 'todos' => [], 'signed' => null, 'contacts' => []]; }
function seedFiles(string $w): array { return $w === 'expo' ? ['expo-seed.json'] : ['seed.json', 'peak-records.json']; }
function seedModel(string $w): array {
    $M = ['recs' => [], 'tours' => [], 'props' => [], 'set' => [], 'act' => [], 'actdel' => [], 'all' => true];
    if ($w === 'expo') {
        $seed = jread('expo-seed.json', ['orgs' => []]);
        foreach (($seed['orgs'] ?? []) as $o) if (isset($o['id'])) $M['recs'][$o['id']] = $o + baseRec();
        return $M;
    }
    $seed = jread('seed.json', ['leads' => [], 'packages' => []]);
    foreach (($seed['leads'] ?? []) as $l) if (isset($l['id'])) $M['recs'][$l['id']] = $l + baseRec();
    /* Peak's own sponsor records (2026-10-25, Nneka's tracker): the lead moves to the Peak sponsors list, a sponsor the desk lacked is added,
       its tracker emails join the contacts once */
    foreach ((jread('peak-records.json', ['leads' => []])['leads'] ?? []) as $p) {
        $id = (string) ($p['id'] ?? ''); if (!preg_match('/^[0-9a-f]{10}$/', $id) || !is_array($p['peak'] ?? null)) continue;
        if (!isset($M['recs'][$id])) $M['recs'][$id] = ['id' => $id, 'list' => 'renew', 'name' => (string) ($p['name'] ?? ''), 'kind' => '', 'score' => null, 'why' => '', 'route' => ''] + baseRec();
        $R = &$M['recs'][$id];
        $R['list'] = 'renew'; $R['peak'] = $p['peak'];
        if (!empty($p['kind'])) $R['kind'] = (string) $p['kind'];
        if (isset($p['why'])) $R['why'] = (string) $p['why'];
        $have = array_map(fn($c) => strtolower((string) ($c['email'] ?? '')), $R['contacts']);
        foreach (($p['contacts'] ?? []) as $c) if (!empty($c['email']) && !in_array(strtolower($c['email']), $have, true)) { $R['contacts'][] = $c + ['from' => 'peak']; $have[] = strtolower($c['email']); }
        unset($R);
    }
    $M['set']['packages'] = $seed['packages'] ?? [];
    return $M;
}
function loadModel(string $w): array {
    $M = ['recs' => [], 'tours' => [], 'props' => [], 'set' => [], 'act' => [], 'actdel' => [], 'all' => false, 'dirty' => [], 'tdirty' => [], 'pdirty' => [], 'sdirty' => []];
    $q = db()->prepare('SELECT id, rec FROM company WHERE world = ?'); $q->execute([$w]);
    foreach ($q as $r) $M['recs'][$r['id']] = json_decode($r['rec'], true);
    $q = db()->prepare('SELECT tid, rec FROM tour WHERE world = ?'); $q->execute([$w]);
    foreach ($q as $r) $M['tours'][$r['tid']] = json_decode($r['rec'], true);
    $q = db()->prepare('SELECT pid, rec FROM proposal WHERE world = ?'); $q->execute([$w]);
    foreach ($q as $r) $M['props'][$r['pid']] = json_decode($r['rec'], true);
    $q = db()->prepare('SELECT k, v FROM setting WHERE world = ?'); $q->execute([$w]);
    foreach ($q as $r) $M['set'][$r['k']] = json_decode($r['v'], true);
    return $M;
}

/* ---- reading one log row into the records ---- */
function apply(array &$M, string $w, array $r): void {
    $C = W($w); $t = (string) ($r['t'] ?? ''); $op = array_search($t, $C['T'], true); $op = $op === false ? $t : $op;
    $id = (string) ($r['id'] ?? ''); $at = (int) ($r['at'] ?? 0); $by = (string) ($r['by'] ?? '');
    $has = $id !== '' && isset($M['recs'][$id]);
    $act = function (string $kind, string $cid, int $when, string $k = '') use (&$M, $by) { if ($by !== '' && $by !== AUTO_BY) $M['act'][] = [$when, $by, $kind, $cid, $k]; };
    $dirty = function (string $cid) use (&$M) { $M['dirty'][$cid] = 1; };
    switch ($op) {
        case 'add': {
            $p = $r[$w === 'expo' ? 'org' : 'lead'] ?? null; if (!is_array($p) || $id === '') return;
            $M['recs'][$id] = $p + baseRec(); $dirty($id); return;
        }
        case 'stage': {
            if (!$has) return; $raw = (string) ($r[$C['field']] ?? ''); $st = stageKey($w, $raw); if (!isset($C['stages'][$st])) return;
            $R = &$M['recs'][$id]; $from = (string) $R['stage'];
            $R['stage'] = $st; $R['stageAt'] = $at;
            $h = ['at' => $at, 'by' => $by, 'from' => $from, 'to' => $st]; if (!empty($r['why'])) $h['why'] = (string) $r['why']; if (!empty($r['tk'])) $h['tk'] = (string) $r['tk'];
            $R['hist'][] = $h;
            $R['lost'] = $st === 'lost' ? ['why' => (string) ($r['why'] ?? ($raw === 'notfit' ? 'Not a fit' : ($raw === 'no' ? 'Said no' : ''))), 'at' => $at, 'by' => $by] : null;
            $R['notnow'] = $st === 'notnow' ? ['back' => (string) ($r['back'] ?? ''), 'why' => (string) ($r['why'] ?? ''), 'at' => $at, 'by' => $by] : null;
            if ($st === 'quote' && is_array($r['quote'] ?? null)) $R['quote'] = $r['quote'] + ['at' => $at, 'by' => $by];
            if ($st === 'booked' && is_array($r['booked'] ?? null)) $R['booked'] = $r['booked'] + ['at' => $at, 'by' => $by];
            /* the old desk said only "Contacted": it counts as a touch, how not recorded (Brandon's two of 29 Oct) */
            if (empty($r['v']) && in_array($raw, $w === 'expo' ? ['contacted', 'talking'] : ['contacted'], true)) {
                $k = 'old' . substr(sha1($id . '|' . $at . '|' . $by), 0, 7);
                $R['touches'][] = ['k' => $k, 'at' => $at, 'when' => $at, 'by' => $by, 'm' => 'other', 'out' => 'contacted', 'note' => '', 'old' => 1];
                $act('other', $id, $at, $k);
            }
            unset($R); $dirty($id);
            $act('stage', $id, $at);
            if ($st === $C['tourSt']) $act('tour', $id, $at); elseif ($st === $C['propSt']) $act('proposal', $id, $at); elseif ($st === $C['winSt']) $act('signed', $id, $at);
            return;
        }
        case 'note': if (!$has) return; $M['recs'][$id]['notes'][] = ['k' => noteKey($r), 'at' => $at, 'by' => $by, 'note' => (string) ($r['note'] ?? '')]; $dirty($id); if (empty($r['rpt'])) $act('note', $id, $at); return;   /* rpt: the repeat-advertiser note (11 Dec), nobody's work */
        case 'notedel': if (!$has) return; $M['recs'][$id]['notes'] = array_values(array_filter($M['recs'][$id]['notes'], fn($n) => $n['k'] !== ($r['nk'] ?? ''))); $dirty($id); return;
        case 'next': if (!$has) return; $n = $r['next'] ?? null; $M['recs'][$id]['next'] = is_array($n) ? ['date' => (string) ($n['date'] ?? ''), 'what' => (string) ($n['what'] ?? ''), 'by' => $by, 'at' => $at] : null; $dirty($id); return;
        case 'contact': if (!$has || !is_array($r['contact'] ?? null)) return; $M['recs'][$id]['added'][] = $r['contact'] + ['by' => $by, 'at' => $at]; $dirty($id); return;
        /* 9 Dec 2026: a golf course (list 'golf', Nneka's Golf courses tab) becomes an Expo lead: off the golf list, its touches, notes and stage kept */
        /* 9 Dec 2026 (Matthew: the desk had no way to rename a company card; contactedit renames a person only): the card's name, the old
           and new name kept in the card's history (cedits, do rename). Proposals and contracts already made keep the name they were made with. */
        case 'rename': {
            if (!$has) return; $nw = clean($r['name'] ?? '', 100); $old = (string) ($M['recs'][$id]['name'] ?? ''); if ($nw === '' || $nw === $old) return;
            $M['recs'][$id]['name'] = $nw;
            $M['recs'][$id]['cedits'][] = ['do' => 'rename', 'at' => $at, 'by' => $by, 'name' => $nw, 'chg' => [['cname', $old, $nw]]];
            $dirty($id); return;
        }
        /* 14 Dec 2026 (Tyler, Peak's GM, via Matthew: "yes do all three"): a former sponsor goes to Win back (list 'winback'), unowned, so a
           seller can claim it and win it back in person. A log row, so it holds when the database is rebuilt from Peak's own sponsor list
           (peak-records.json makes every one of them 'renew' again, then this row moves it back). The Peak email sender reads the cards the
           same way; it is kept off its automatic emails by a hold on its pick list (peak-mail-data/picks.json), not by anything here. */
        case 'lapsed': {
            if (!$has) return; $R = &$M['recs'][$id];
            $R['lapsed'] = ['at' => $at, 'by' => $by, 'why' => clean($r['why'] ?? '', 200), 'from' => (string) ($R['list'] ?? '')];
            $R['list'] = 'winback'; $R['owner'] = ''; unset($R); $dirty($id); return;
        }
        /* 15 Dec 2026 (Claire: "A checkbox for messageboard communication would categorize these contactless leads better"; Matthew: "build
           the checkbox"): Contact form only, on both lists. They post no email or phone and take messages through a form on their website.
           Who ticked it and when stay on the card (cform); unticking takes it off. Both show in the card's history (cedits, do cform). */
        case 'cform': {
            if (!$has) return; $on = !empty($r['on']); $R = &$M['recs'][$id];
            if ($on) $R['cform'] = ['by' => $by, 'at' => $at]; else unset($R['cform']);
            $R['cedits'][] = ['do' => 'cform', 'at' => $at, 'by' => $by, 'name' => $on ? 'ticked' : 'unticked', 'chg' => []];
            unset($R); $dirty($id); return;
        }
        case 'golfmove': if (!$has || ($M['recs'][$id]['list'] ?? '') !== GOLF_LIST) return; $M['recs'][$id]['list'] = ''; $M['recs'][$id]['golfMoved'] = ['at' => $at, 'by' => $by]; $dirty($id); return;
        /* 16 Dec 2026 (Matthew: "When you remove a company from the deck you need a spot to add why"): why, on the removal and in its history
           (rmh: its own list, so hist stays the stage moves that Undo and the sender read).
           A row with addwhy only gives a removal made before that its reason (written as a new row; the old one is never rewritten). */
        case 'del': {
            if (!$has) return; $why = clean($r['why'] ?? '', 300);
            if (!empty($r['addwhy'])) { if (empty($M['recs'][$id]['off']) || $why === '') return; $M['recs'][$id]['off']['why'] = $why; $M['recs'][$id]['off']['whyBy'] = $by;
                $M['recs'][$id]['rmh'][] = ['at' => $at, 'by' => $by, 'rm' => 'why', 'why' => $why]; $dirty($id); return; }
            $M['recs'][$id]['off'] = ['at' => $at, 'by' => $by] + ($why !== '' ? ['why' => $why] : []);
            $M['recs'][$id]['rmh'][] = ['at' => $at, 'by' => $by, 'rm' => 'off'] + ($why !== '' ? ['why' => $why] : []); $dirty($id); return;
        }
        case 'back': if (!$has) return; unset($M['recs'][$id]['off']); $M['recs'][$id]['rmh'][] = ['at' => $at, 'by' => $by, 'rm' => 'back']; $dirty($id); return;
        case 'touch': {
            if (!$has || !is_array($r['touch'] ?? null)) return; $x = $r['touch']; $k = (string) ($r['k'] ?? newKey()); $m = (string) ($x['m'] ?? 'other');
            $T = ['k' => $k, 'at' => $at, 'when' => (int) ($x['when'] ?? $at) ?: $at, 'by' => $by, 'm' => $m, 'out' => (string) ($x['out'] ?? ''), 'note' => (string) ($x['note'] ?? '')];
            foreach (['to', 'ref', 'auto', 'tid', 'fu', 'from', 'tpl', 'tc', 'dm', 'ib', 'for'] as $f) if (isset($x[$f]) && $x[$f] !== '') $T[$f] = $x[$f];
            if (is_array($x['mail'] ?? null)) $T['mail'] = $x['mail'];   /* their email, read from Peak Partnerships (2026-11-19) */
            /* a tour confirmation (tc, 2026-11-19) is on the Activity but is not counted as the booker's own email */
            $M['recs'][$id]['touches'][] = $T; $dirty($id); if (empty($T['tc'])) $act($m, $id, $T['when'], $k); return;
        }
        case 'touchdel': {
            if (!$has) return; $k = (string) ($r['k'] ?? '');
            $M['recs'][$id]['touches'] = array_values(array_filter($M['recs'][$id]['touches'], fn($x) => $x['k'] !== $k)); $M['actdel'][] = $k; $dirty($id); return;
        }
        case 'owner': if (!$has) return; $M['recs'][$id]['owner'] = clean($r['owner'] ?? '', 60); $dirty($id); return;
        case 'tour': {
            $tid = (string) ($r['tid'] ?? ''); if ($tid === '') return;
            $M['tours'][$tid] = $r + ['world' => $w, 'off' => false, 'out' => '']; $M['tours'][$tid]['world'] = $w; $M['tdirty'][$tid] = 1;
            $act('tour', (string) ($r['lead'] ?? $id), $at); return;
        }
        /* a move or a cancel is a new version of the tour (seq): its calendar invite goes again with a higher SEQUENCE (2026-11-19) */
        case 'tourdel': $tid = (string) ($r['tid'] ?? ''); if (isset($M['tours'][$tid])) { $M['tours'][$tid]['off'] = true; $M['tours'][$tid]['seq'] = (int) ($M['tours'][$tid]['seq'] ?? 0) + 1; unset($M['tours'][$tid]['rsvp']); $M['tdirty'][$tid] = 1; } return;
        case 'tourout': $tid = (string) ($r['tid'] ?? ''); if (isset($M['tours'][$tid])) { $M['tours'][$tid]['out'] = (string) ($r['out'] ?? ''); $M['tdirty'][$tid] = 1; } return;
        case 'tourmove': $tid = (string) ($r['tid'] ?? ''); if (isset($M['tours'][$tid])) { $M['tours'][$tid]['date'] = (string) $r['date']; $M['tours'][$tid]['time'] = (string) $r['time']; $M['tours'][$tid]['out'] = ''; $M['tours'][$tid]['seq'] = (int) ($M['tours'][$tid]['seq'] ?? 0) + 1; unset($M['tours'][$tid]['rsvp']);
            /* 14 Dec: they picked the new time themselves from a rebook link (book-lib.php bkBook): who, the link and the tour host come with it */
            foreach (['rbd', 'rbFrom', 'ref', 'who', 'email', 'src', 'host', 'from', 'mail', 'note'] as $f) if (isset($r[$f])) $M['tours'][$tid][$f] = $r[$f];
            if (array_key_exists('calhost', $r)) { if (is_array($r['calhost'])) $M['tours'][$tid]['calhost'] = $r['calhost']; else unset($M['tours'][$tid]['calhost']); }
            $M['tdirty'][$tid] = 1; } return;   /* a new time: their answer was for the old one (2026-12-02) */
        /* a tour confirmation email tried (tour-mail.php): the last result stays on the tour; tmSent = the last version whose invite went out */
        case 'tourmail': {
            $tid = (string) ($r['tid'] ?? ''); if (!isset($M['tours'][$tid])) return;
            $M['tours'][$tid]['tm'] = ['ok' => !empty($r['ok']), 'seq' => (int) ($r['seq'] ?? 0), 'method' => (string) ($r['method'] ?? 'REQUEST'), 'to' => (string) ($r['to'] ?? ''),
                'why' => (string) ($r['why'] ?? ''), 'kind' => (string) ($r['kind'] ?? ''), 'by' => $by, 'at' => $at];
            if (!empty($r['ok']) && ($r['method'] ?? '') === 'REQUEST') $M['tours'][$tid]['tmSent'] = (int) ($r['seq'] ?? 0);
            $M['tdirty'][$tid] = 1; return;
        }
        /* their calendar's answer to the tour's invite (2026-12-02, tour-mail.php trRsvpSync): Accepted, Declined or Tentative. It counts only
           for the version of the invite it answered (seq); a newer answer replaces an older one, and a move or a cancel clears it. rsvpk keeps
           every answer by the Inbox email it came in (iid), so the same email is never written twice and the Inbox can say it was handled. */
        case 'tourrsvp': {
            $tid = (string) ($r['tid'] ?? ''); if (!isset($M['tours'][$tid])) return; $T = &$M['tours'][$tid];
            $x = ['r' => (string) ($r['r'] ?? ''), 'who' => (string) ($r['name'] ?? '') !== '' ? (string) $r['name'] : (string) ($r['from'] ?? ''), 'from' => (string) ($r['from'] ?? ''), 'when' => (int) ($r['when'] ?? $at), 'at' => $at];
            if ((string) ($r['iid'] ?? '') !== '') $T['rsvpk'][(string) $r['iid']] = ['r' => $x['r'], 'd' => (string) ($T['date'] ?? ''), 'tm' => (string) ($T['time'] ?? ''), 'seq' => (int) ($r['seq'] ?? 0)];
            if ((int) ($r['seq'] ?? -1) === (int) ($T['seq'] ?? 0) && empty($T['off']) && $x['when'] >= (int) ($T['rsvp']['when'] ?? 0)) $T['rsvp'] = $x;
            unset($T); $M['tdirty'][$tid] = 1; return;
        }
        /* a desk email (2026-11-19, desk-email.php): the words as written (dmail), then each try's result (dmailres). The touch "Emailed"
           is written only once it went. */
        case 'dmail': {
            if (!$has) return; $ref = (string) ($r['ref'] ?? ''); if ($ref === '') return;
            $x = []; foreach (['to', 'name', 'subject', 'text', 'sig', 'replyto', 'tpl', 'fu', 'fuWhat', 'book', 're', 'for', 'otpl', 'oh', 'cc', 'tx', 'quote', 'fwd', 'fatt', 'files', 'via', 'go', 'rebook'] as $f) if (isset($r[$f])) $x[$f] = $r[$f];
            $M['recs'][$id]['dmails'][$ref] = $x + ['ref' => $ref, 'by' => $by, 'at' => $at, 'state' => 'sending', 'tries' => 0, 'why' => ''];
            $dirty($id); return;
        }
        case 'dmailres': {
            $ref = (string) ($r['ref'] ?? ''); if (!$has || !isset($M['recs'][$id]['dmails'][$ref])) return;
            $d = &$M['recs'][$id]['dmails'][$ref]; $d['tries'] = (int) ($d['tries'] ?? 0) + 1;
            $d['state'] = !empty($r['ok']) ? 'sent' : 'failed'; $d['why'] = (string) ($r['why'] ?? ''); $d['last'] = ['by' => $by, 'at' => $at];
            if (!empty($r['ok'])) $d['sentAt'] = $at;
            unset($d); $dirty($id); return;
        }
        /* sponsors only */
        /* the look-up's fill (2026-11-24): only fields that are still blank, so nothing a person typed is replaced */
        case 'fill': if (!$has || !is_array($r['f'] ?? null)) return; foreach ($r['f'] as $k => $v) if (in_array($k, ['about', 'kind', 'cat'], true) && trim((string) ($M['recs'][$id][$k] ?? '')) === '') $M['recs'][$id][$k] = clean($v, 300); $dirty($id); return;
        /* the company's own line corrected (2026-11-24, Cheyenne Mountain Resort: a directory typo rang a Baymont Inn): the new number and
           the source line when given. The wrong number is not kept on the card or shown on the Activity (Matthew); the edit says only that
           the main line was corrected (php desk.php phonefix) */
        case 'phonefix': {
            if (!$has) return; $nw = clean($r['phone'] ?? '', 40); if ($nw === '') return;
            $M['recs'][$id]['phone'] = $nw; if (clean($r['src'] ?? '', 600) !== '') $M['recs'][$id]['callSrc'] = clean($r['src'], 600);
            $M['recs'][$id]['phoneNote'] = '';
            $M['recs'][$id]['cedits'][] = ['do' => 'edit', 'at' => $at, 'by' => $by, 'name' => 'Main line' . (clean($r['why'] ?? '', 300) !== '' ? ' (' . clean($r['why'], 300) . ')' : ''), 'chg' => [['phone', 'the wrong number, removed', $nw]]];
            $dirty($id); return;
        }
        case 'site': if (!$has) return; $M['recs'][$id]['site'] = (string) ($r['site'] ?? ''); $dirty($id); return;
        /* Local advertisers (2026-12-02): where we saw a company advertising or sponsoring locally ("Where we saw them"); one line per sighting,
           the same type, day and link or note only once */
        case 'seen': {
            if (!$has || !is_array($r['seen'] ?? null)) return; $x = $r['seen']; $k = adSeenKey($x);
            foreach ($M['recs'][$id]['seen'] ?? [] as $y) if (adSeenKey($y) === $k) return;
            $M['recs'][$id]['seen'][] = ['type' => (string) ($x['type'] ?? ''), 'link' => (string) ($x['link'] ?? ''), 'note' => (string) ($x['note'] ?? ''), 'date' => (string) ($x['date'] ?? ''), 'by' => $by, 'at' => $at] + (!empty($x['auto']) ? ['auto' => 1] : []);
            $dirty($id); return;
        }
        case 'signed': if (!$has || !is_array($r['signed'] ?? null)) return; $M['recs'][$id]['signed'] = $r['signed'] + ['by' => $by, 'at' => $at]; $dirty($id); return;
        case 'todo': if (!$has) return; $M['recs'][$id]['todos'][] = ['k' => (string) $r['k'], 'text' => (string) $r['text'], 'done' => false, 'by' => $by, 'at' => $at]; $dirty($id); return;
        case 'tododone': if (!$has) return; foreach ($M['recs'][$id]['todos'] as &$x) { if ($x['k'] === ($r['k'] ?? '')) $x['done'] = (bool) ($r['done'] ?? false); } unset($x); $dirty($id); return;
        case 'tododel': if (!$has) return; $M['recs'][$id]['todos'] = array_values(array_filter($M['recs'][$id]['todos'], fn($x) => $x['k'] !== ($r['k'] ?? ''))); $dirty($id); return;
        case 'proposal': { $pid = (string) ($r['pid'] ?? ''); if ($pid === '') return; $M['props'][$pid] = $r; $M['pdirty'][$pid] = 1; $act('proposal', (string) ($r['lead'] ?? $id), $at); return; }
        /* Don't contact (2026-11-18): one person asked not to be contacted. Their email and phone move out of the fields anything reads to
           reach them (the Peak email sender reads email from contacts and added), into dncEmail / dncPhone, and come back when it is undone */
        case 'dnc': {
            if (!$has) return; $key = (string) ($r['key'] ?? ''); if ($key === '') return;
            $on = !empty($r['on']); $R = &$M['recs'][$id];
            $mark = ['why' => (string) ($r['why'] ?? ''), 'by' => $by, 'at' => $at];
            foreach (['contacts', 'added'] as $f) foreach ($R[$f] as &$c) {
                if (personKey($c) !== $key && (string) ($c['of'] ?? '') !== $key) continue;
                if ($on) { if (($c['email'] ?? '') !== '') { $c['dncEmail'] = $c['email']; $c['email'] = ''; } if (($c['phone'] ?? '') !== '') { $c['dncPhone'] = $c['phone']; $c['phone'] = ''; } $c['dnc'] = $mark; }
                else { if (isset($c['dncEmail'])) { $c['email'] = $c['dncEmail']; unset($c['dncEmail']); } if (isset($c['dncPhone'])) { $c['phone'] = $c['dncPhone']; unset($c['dncPhone']); } unset($c['dnc']); }
            }
            unset($c);
            if ($on) $R['dnc'][$key] = $mark; else unset($R['dnc'][$key]);
            unset($R); $dirty($id); return;
        }
        /* a person edited (2026-11-18): the row carries what the card showed (was) and what it says now; every field is written onto the
           person's own entry, so "add the new details to" entries for them are folded in (and dropped, so the email sender never reads an old
           address from one). Someone marked Don't contact keeps their hidden email and phone as they were. When the key changes (a new
           email, say), their Don't contact mark moves with them. Touches, the email sender's sent, reply and bounce marks and the stage are
           the company's, so nothing there changes. */
        case 'contactedit': {
            if (!$has || !is_array($r['now'] ?? null)) return; $key = (string) ($r['key'] ?? '');
            $x = contactAt($M['recs'][$id], $key, (int) ($r['n'] ?? 0)); if (!$x) return;
            $R = &$M['recs'][$id]; $c = &$R[$x[0]][$x[1]]; $new = $r['now'];
            $dn = !empty($c['dnc']) || isset(($R['dnc'] ?? [])[$key]); $old = contactVals($w, $c);
            if (array_key_exists('name', $new)) $c['name'] = (string) $new['name'];
            if (array_key_exists('role', $new)) { if ($w === 'expo' || isset($c['role'])) $c['role'] = (string) $new['role']; if ($w !== 'expo') $c['pos'] = (string) $new['role']; }
            if ($w === 'expo' && array_key_exists('notes', $new)) $c['notes'] = (string) $new['notes'];
            if (!$dn) foreach (['email', 'phone'] as $f) if (array_key_exists($f, $new)) $c[$f] = (string) $new[$f];
            if (strtolower(trim($old['email'])) !== strtolower(trim((string) ($c['email'] ?? '')))) {   /* a new address: the old one's look-up confidence no longer applies */
                if (is_numeric($c['conf'] ?? null)) unset($c['conf']);
                if (isset($c['estat'])) $c['estat'] = '';
            }
            unset($c['of']); $c['ed'] = ['by' => $by, 'at' => $at];
            $nk = personKey($c); $nm = (string) ($c['name'] ?? '');
            $chg = [];
            foreach (contactVals($w, $c) as $f => $v) { $o = (string) (($r['was'][$f] ?? null) ?? $old[$f]); if ($dn && in_array($f, ['email', 'phone'], true)) continue; if ($o !== $v) $chg[] = [$f, $o, $v]; }
            unset($c);
            $R['added'] = array_values(array_filter($R['added'] ?? [], fn($q) => (string) ($q['of'] ?? '') !== $key || empty($q['of'])));
            if ($nk !== $key && $nk !== '' && isset($R['dnc'][$key])) {
                $R['dnc'][$nk] = $R['dnc'][$key];
                $still = false; foreach (contactRefs($R) as $y) if ($y[2] === $key) $still = true;
                if (!$still) unset($R['dnc'][$key]);
            }
            $R['cedits'][] = ['do' => 'edit', 'at' => $at, 'by' => $by, 'name' => $nm !== '' ? $nm : ($old['name'] !== '' ? $old['name'] : 'a contact'), 'chg' => $chg];
            unset($R); $dirty($id); return;
        }
        /* a person removed (2026-11-18): off the card, the email sender's lists and the duplicate checks; the log keeps them. A Don't contact
           mark stays on the record, so the address stays on the sender's no-contact list. */
        case 'contactdel': {
            if (!$has) return; $key = (string) ($r['key'] ?? '');
            $x = contactAt($M['recs'][$id], $key, (int) ($r['n'] ?? 0)); if (!$x) return;
            $R = &$M['recs'][$id]; $c = $R[$x[0]][$x[1]];
            array_splice($R[$x[0]], $x[1], 1);
            $still = false; foreach (contactRefs($R) as $y) if ($y[2] === $key) $still = true;
            if (!$still) $R['added'] = array_values(array_filter($R['added'] ?? [], fn($q) => (string) ($q['of'] ?? '') !== $key || empty($q['of'])));
            $v = contactVals($w, $c);
            $R['cedits'][] = ['do' => 'del', 'at' => $at, 'by' => $by, 'name' => $v['name'] !== '' ? $v['name'] : 'a contact', 'role' => $v['role']];
            unset($R); $dirty($id); return;
        }
        case 'templates': $M['set']['templates'] = is_array($r['templates'] ?? null) ? $r['templates'] : []; $M['sdirty']['templates'] = 1; return;
        case 'packages': $M['set']['packages'] = $r['packages'] ?? []; $M['sdirty']['packages'] = 1; return;
        case 'pl': $M['set']['pl'] = $r['pl'] ?? null; $M['sdirty']['pl'] = 1; return;
    }
}
function lastTouch(array $R): ?array { $l = null; foreach ($R['touches'] ?? [] as $t) if (!$l || $t['when'] >= $l['when']) $l = $t; return $l; }
function saveModel(string $w, array $M): void {
    $db = db();
    if ($M['all']) {
        foreach (['company', 'tour', 'proposal', 'setting', 'act'] as $tb) $db->prepare("DELETE FROM $tb WHERE world = ?")->execute([$w]);
        $ids = array_keys($M['recs']); $tids = array_keys($M['tours']); $pids = array_keys($M['props']); $sks = array_keys($M['set']);
    } else { $ids = array_keys($M['dirty']); $tids = array_keys($M['tdirty']); $pids = array_keys($M['pdirty']); $sks = array_keys($M['sdirty']); }
    $qc = $db->prepare('INSERT INTO company (world, id, name, list, stage, owner, next_date, last_at, stage_at, off, rec) VALUES (?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT (world, id) DO UPDATE SET name = excluded.name, list = excluded.list, stage = excluded.stage, owner = excluded.owner, next_date = excluded.next_date,
        last_at = excluded.last_at, stage_at = excluded.stage_at, off = excluded.off, rec = excluded.rec');
    foreach ($ids as $id) {
        $R = $M['recs'][$id] ?? null; if (!$R) continue; $lt = lastTouch($R);
        $qc->execute([$w, (string) $id, (string) ($R['name'] ?? ''), (string) ($R['list'] ?? ''), (string) $R['stage'], (string) $R['owner'], (string) ($R['next']['date'] ?? ''),
            $lt ? (int) $lt['when'] : 0, (int) $R['stageAt'], empty($R['off']) ? 0 : 1, json_encode($R, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
    }
    $qt = $db->prepare('INSERT INTO tour (tid, world, id, date, off, rec) VALUES (?,?,?,?,?,?) ON CONFLICT (tid) DO UPDATE SET date = excluded.date, off = excluded.off, rec = excluded.rec');
    foreach ($tids as $tid) { $T = $M['tours'][$tid]; $qt->execute([(string) $tid, $w, (string) ($T['lead'] ?? $T['id'] ?? ''), (string) ($T['date'] ?? ''), empty($T['off']) ? 0 : 1, json_encode($T, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]); }
    $qp = $db->prepare('INSERT INTO proposal (pid, world, id, at, rec) VALUES (?,?,?,?,?) ON CONFLICT (pid) DO UPDATE SET rec = excluded.rec');
    foreach ($pids as $pid) { $P = $M['props'][$pid]; $qp->execute([(string) $pid, $w, (string) ($P['lead'] ?? ''), (int) ($P['at'] ?? 0), json_encode($P, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]); }
    $qs = $db->prepare('INSERT INTO setting (world, k, v) VALUES (?,?,?) ON CONFLICT (world, k) DO UPDATE SET v = excluded.v');
    foreach ($sks as $k) $qs->execute([$w, (string) $k, json_encode($M['set'][$k], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
    $qa = $db->prepare('INSERT INTO act (world, at, who, kind, id, k) VALUES (?,?,?,?,?,?)');
    foreach ($M['act'] as [$at, $who, $kind, $cid, $k]) $qa->execute([$w, $at, $who, $kind, $cid, $k]);
    $qd = $db->prepare('DELETE FROM act WHERE world = ? AND k = ?');
    foreach ($M['actdel'] as $k) if ($k !== '') $qd->execute([$w, $k]);
}

/* ---- keeping the database in step with the logs ---- */
function seedSig(string $w): string {
    static $memo = [];   /* the lists do not change during one request; size and time decide whether to hash them again */
    $s = 'v' . STORE_V; $st = '';
    foreach (seedFiles($w) as $f) { $p = DATA_DIR . '/' . $f; clearstatcache(true, $p); $st .= '|' . $f . ':' . (is_file($p) ? filesize($p) . ':' . filemtime($p) : '-'); }
    if (isset($memo[$w]) && $memo[$w][0] === $st) return $memo[$w][1];
    foreach (seedFiles($w) as $f) { $p = DATA_DIR . '/' . $f; $s .= '|' . (is_file($p) ? md5_file($p) : '-'); }
    $memo[$w] = [$st, md5($s . $st)]; return $memo[$w][1];
}
function prefixHash(string $file, int $n): string { if ($n <= 0) return ''; $fh = @fopen($file, 'rb'); if (!$fh) return ''; $h = hash_init('md5'); hash_update_stream($h, $fh, $n); fclose($fh); return hash_final($h); }
/* read whatever was added to a world's log since last time (or rebuild when a list or the log itself changed); returns rows read */
function sync(string $w, bool $locked = false): int {
    $log = DATA_DIR . '/' . W($w)['log']; clearstatcache(true, $log);
    $size = is_file($log) ? (int) filesize($log) : 0; $mt = is_file($log) ? (string) filemtime($log) : '0';
    $quick = metaGet("sig:$w") === seedSig($w) && (int) metaGet("off:$w") === $size && metaGet("mt:$w") === $mt;
    if ($quick) return 0;
    if (!$locked) return withLock(fn() => sync($w, true));
    $db = db(); $db->exec('BEGIN IMMEDIATE');
    try {
        clearstatcache(true, $log); $size = is_file($log) ? (int) filesize($log) : 0; $mt = is_file($log) ? (string) filemtime($log) : '0';
        $sig = seedSig($w); $off = (int) (metaGet("off:$w") ?? 0);
        $fresh = metaGet("sig:$w") !== $sig || $off > $size || prefixHash($log, $off) !== (string) (metaGet("ph:$w") ?? '');
        if ($fresh) { $M = seedModel($w); $off = 0; } else $M = loadModel($w);
        $n = 0;
        if ($size > $off) {
            $fh = fopen($log, 'rb'); fseek($fh, $off);
            while (($line = fgets($fh)) !== false) {
                if (substr($line, -1) !== "\n") break;   /* a line still being written: next time */
                $off += strlen($line); $r = json_decode($line, true); if (is_array($r)) { apply($M, $w, $r); $n++; }
            }
            fclose($fh);
        }
        saveModel($w, $M);
        metaSet("sig:$w", $sig); metaSet("off:$w", (string) $off); metaSet("mt:$w", $mt); metaSet("ph:$w", prefixHash($log, $off));
        $db->exec('COMMIT');
        return $n;
    } catch (Throwable $e) { $db->exec('ROLLBACK'); throw $e; }
}
function rebuild(string $w): int { return withLock(function () use ($w) { metaSet("sig:$w", 'rebuild'); return sync($w, true); }); }
/* write rows to a world's log in one append, then read them in (call inside withLock) */
function commit(string $w, array $rows): void {
    if (!$rows) return;
    $s = ''; foreach ($rows as $r) $s .= jline($r + ['v' => 2] + deskGoMark());   /* 12 Dec 2026: and go, Matthew's words for a send (deskGoMark) */   /* via: J.A.R.V.I.S. did it for that person (desk.php as, 2026-11-21) */
    if (file_put_contents(DATA_DIR . '/' . W($w)['log'], $s, FILE_APPEND | LOCK_EX) === false) throw new RuntimeException('The log could not be written.');
    sync($w, true);
}
function recsAll(string $w, bool $withOff = true): array {
    sync($w); $q = db()->prepare('SELECT id, rec FROM company WHERE world = ?' . ($withOff ? '' : ' AND off = 0')); $q->execute([$w]); $o = [];
    foreach ($q as $r) $o[$r['id']] = json_decode($r['rec'], true);
    return $o;
}
/* the cards as the person asking may see them: while Local advertisers are private (adsHide below), the hidden ones are left out */
function recs(string $w, bool $withOff = true): array {
    $o = recsAll($w, $withOff);
    return $w === 'sponsor' && !empty($GLOBALS['DESK_ADS_HIDE']) ? array_diff_key($o, $GLOBALS['DESK_ADS_HIDE']) : $o;
}
/* ---- Local advertisers private (2026-12-04, Matthew: "Only allow me to see it for now. And Claire. I will open it up to the sellers and
   Brandon once I review it and make sure it works and looks the way I want it to."). While ads-team.json "on" is false (the default), the
   Local advertisers cards (list 'ads') exist only for Matthew's own login (by name: Brandon is an admin too) and Claire's accounts (research,
   outreach). For everyone else handleIn() sets DESK_ADS_HIDE, so recs() leaves them out: the data, every action on them (No such lead.), the
   by-person counts, tours, proposals, deals and contracts on the page; the end-of-day email leaves them all out. An ads card a person owns
   or has touched stays theirs. Matthew turns it on in More, Settings (adsteam, his own login only). ---- */
/* 7 Dec 2026 (Matthew: "build it per person for bria and brandon"): "who" lists the desk accounts that see them while "on" is off (by
   account name, any case); Matthew ticks each one in Settings. The end-of-day email still leaves them out unless "on" (it goes to everyone). */
function adsTeam(): array { $a = jread('ads-team.json', []); return ['on' => !empty($a['on']), 'who' => array_values(array_filter(array_map('strval', (array) ($a['who'] ?? [])), fn($n) => trim($n) !== '')), 'by' => (string) ($a['by'] ?? ''), 'at' => (int) ($a['at'] ?? 0)]; }
/* 7 Dec 2026 (Matthew: Home's Hot list, "the Hot/Warm local advertisers, now open to everyone"): the Local advertisers are open to every
   desk account; the switch and the per-person ticks are kept (ads-team.json) but no longer hide anything. */
const ADS_OPEN = true;
function adsSees(string $me, string $role): bool {
    if (ADS_OPEN) return true;
    $t = adsTeam(); if ($t['on'] || strcasecmp(trim($me), 'Matthew Sharpe') === 0 || in_array($role, ['research', 'outreach'], true)) return true;
    foreach ($t['who'] as $n) if (strcasecmp(trim($n), trim($me)) === 0) return true;
    return false;
}
/** the desk accounts Matthew can tick (sellers and admins; not Claude Check, not him, not the apps or expo accounts) */
function adsPeople(): array {
    $o = []; foreach ((array) (jread('accounts.json', ['codes' => []])['codes'] ?? []) as $a) { $n = trim((string) ($a['name'] ?? ''));
        if ($n !== '' && in_array((string) ($a['role'] ?? ''), ['seller', 'admin'], true) && $n !== 'Claude Check' && strcasecmp($n, 'Matthew Sharpe') !== 0) $o[$n] = 1; }
    $o = array_keys($o); sort($o, SORT_NATURAL | SORT_FLAG_CASE); return $o;
}
/** the ads cards hidden from $me (null: from the whole team, for the end-of-day email) */
function adsHiddenIds(?string $me): array {
    $o = [];
    foreach (recsAll('sponsor') as $id => $R) {
        if (($R['list'] ?? '') !== 'ads') continue;
        if ($me !== null) {
            if ((string) ($R['owner'] ?? '') === $me) continue;
            $mine = false; foreach (($R['touches'] ?? []) as $t) if ((string) ($t['by'] ?? '') === $me) { $mine = true; break; }
            if ($mine) continue;
        }
        $o[(string) $id] = 1;
    }
    return $o;
}
function adsHide(?array $ids): void { $GLOBALS['DESK_ADS_HIDE'] = $ids ?: null; }
function adsHidden(string $id): bool { return isset($GLOBALS['DESK_ADS_HIDE'][$id]); }
function toursOf(string $w): array { sync($w); $q = db()->prepare('SELECT rec FROM tour WHERE world = ? AND off = 0 ORDER BY date'); $q->execute([$w]); return array_map(fn($r) => json_decode($r['rec'], true), $q->fetchAll()); }
function propsOf(string $w): array { sync($w); $q = db()->prepare('SELECT rec FROM proposal WHERE world = ? ORDER BY at'); $q->execute([$w]); return array_map(fn($r) => json_decode($r['rec'], true), $q->fetchAll()); }
function settingOf(string $w, string $k, $def) { sync($w); $q = db()->prepare('SELECT v FROM setting WHERE world = ? AND k = ?'); $q->execute([$w, $k]); $v = $q->fetchColumn(); return $v === false ? $def : json_decode((string) $v, true); }
/* what scan.php needs (the hourly look-ups): the sponsor leads by id */
function state(): array { return ['leads' => recs('sponsor')]; }

/* ---- counts per person: calls (and voicemails), emails, texts, other touches, tours, proposals, signed ---- */
function weekStart(): int { return (int) strtotime('monday this week 00:00'); }
function monthStart(): int { return (int) strtotime('first day of this month 00:00'); }   /* 23 Nov 2026: the Week / Month switch */
function counts(string $w, int $since): array {
    sync($w);
    /* Local advertisers private (4 Dec): what was done on a card hidden from this person is not counted for them */
    $H = $w === 'sponsor' ? array_map('strval', array_keys($GLOBALS['DESK_ADS_HIDE'] ?? [])) : []; $hx = $H ? ' AND id NOT IN (' . implode(',', array_fill(0, count($H), '?')) . ')' : '';
    $q = db()->prepare('SELECT who, kind, COUNT(*) n, COUNT(DISTINCT id) d FROM act WHERE world = ? AND at >= ?' . $hx . ' GROUP BY who, kind'); $q->execute(array_merge([$w, $since], $H));
    $o = [];
    foreach ($q as $r) {
        $p = &$o[$r['who']]; $p ??= ['calls' => 0, 'vms' => 0, 'emails' => 0, 'texts' => 0, 'other' => 0, 'tours' => 0, 'proposals' => 0, 'signed' => 0, 'notes' => 0];
        $n = (int) $r['n'];
        switch ($r['kind']) {
            case 'call': $p['calls'] += $n; break; case 'voicemail': $p['calls'] += $n; $p['vms'] += $n; break;
            /* 21 Nov (Matthew: "take follow ups counted emails off too it should just be an indication that this company was contacted via email"):
               emails count COMPANIES emailed in the period, once each, however many emails or follow-ups went to it */
            case 'email': $p['emails'] += (int) $r['d']; break; case 'text': $p['texts'] += $n; break;
            case 'inperson': case 'linkedin': case 'other': $p['other'] += $n; break;
            case 'note': $p['notes'] += $n; break;
        }
        unset($p);
    }
    /* tours, proposals and signed count companies, once each, however many rows say so. 4 Dec (Matthew, of a company he removed: "It wasnt
       done through the app so we dont need it documented as such"): never a removed company (its card off), and no proposal where every
       proposal the company had is removed (off). The rows stay in the log; calls, emails and texts still count (they happened). */
    $offDeal = [];
    if ($w === 'sponsor' && function_exists('dlAll')) { $dk = []; foreach (dlAll() as $D) { $cid = (string) ($D['id'] ?? ''); if ($cid === '') continue; $dk[$cid] = ($dk[$cid] ?? true) && !empty($D['off']); } $offDeal = array_filter($dk); }
    $q = db()->prepare('SELECT DISTINCT a.who, a.kind, a.id FROM act a LEFT JOIN company c ON c.world = a.world AND c.id = a.id WHERE a.world = ? AND a.at >= ? AND a.kind IN (\'tour\', \'proposal\', \'signed\') AND COALESCE(c.off, 0) = 0' . str_replace(' id ', ' a.id ', $hx)); $q->execute(array_merge([$w, $since], $H));
    foreach ($q as $r) {
        if ($r['kind'] === 'proposal' && isset($offDeal[(string) $r['id']])) continue;
        $o[$r['who']] ??= ['calls' => 0, 'vms' => 0, 'emails' => 0, 'texts' => 0, 'other' => 0, 'tours' => 0, 'proposals' => 0, 'signed' => 0, 'notes' => 0]; $o[$r['who']][$r['kind'] === 'tour' ? 'tours' : ($r['kind'] === 'proposal' ? 'proposals' : 'signed')]++; }
    $q = db()->prepare('SELECT who, MAX(at) m FROM act WHERE world = ?' . $hx . ' GROUP BY who'); $q->execute(array_merge([$w], $H));
    foreach ($q as $r) if (isset($o[$r['who']])) $o[$r['who']]['last'] = (int) $r['m'];
    return $o;
}

/* ---- the rows each change writes ---- */
function rowStage(string $w, string $id, string $st, string $by, int $at, array $extra = []): array { return ['t' => W($w)['T']['stage'], 'id' => $id, W($w)['field'] => $st] + $extra + ['by' => $by, 'at' => $at]; }
function rowNext(string $w, string $id, ?array $next, string $by, int $at): array { return ['t' => W($w)['T']['next'], 'id' => $id, 'next' => $next, 'by' => $by, 'at' => $at]; }
function rowOwner(string $w, string $id, string $owner, string $by, int $at): array { return ['t' => W($w)['T']['owner'], 'id' => $id, 'owner' => $owner, 'by' => $by, 'at' => $at]; }
function rowTouch(string $w, string $id, string $k, array $touch, string $by, int $at): array { return ['t' => W($w)['T']['touch'], 'id' => $id, 'k' => $k, 'touch' => $touch, 'by' => $by, 'at' => $at]; }
/* consecutive calls with no answer since they last talked (Sixfold's missCount): an email or a text is not a missed call */
function missCount(array $R): int {
    $T = $R['touches'] ?? []; usort($T, fn($a, $b) => $a['when'] <=> $b['when']); $n = 0;
    foreach ($T as $t) { if (in_array($t['out'], ['talked', 'met', 'toured', 'replied'], true)) $n = 0; elseif (in_array($t['out'], ['noanswer', 'left'], true)) $n++; }
    return $n;
}
/* Sixfold's call-tries rule (2026-11-18): four tries in a row with no answer, then a last text or email and Not now for 60 days (one tap,
   never automatic). 7 Dec 2026 (Matthew): three tries, then the Not now offer (still 60 days). */
const TRIES_MAX = 3;
const TRIES_BACK_DAYS = 60;
/* the next working day after $day (Saturday and Sunday skipped): the end-of-day email's "follow-ups due" day */
function nextBizDay(string $day = '', int $n = 1): string {
    $t = strtotime(($day !== '' ? $day : date('Y-m-d')) . ' 12:00');
    while ($n > 0) { $t = strtotime('+1 day', $t); if ((int) date('N', $t) < 6) $n--; }
    return date('Y-m-d', $t);
}
/* where a No answer's follow-up lands (7 Dec 2026, Matthew): two days later; a Saturday moves to Monday and a Sunday to Tuesday (Thu -> Mon,
   Fri -> Tue, Sat -> Mon, Sun -> Tue). A voicemail left (no answer) is the same. The page's hint and default use this day (data: nextBiz). */
function noAnswerDay(string $day = ''): string {
    $t = strtotime(($day !== '' ? $day : date('Y-m-d')) . ' 12:00 +2 days'); $dw = (int) date('N', $t);
    if ($dw === 6) $t = strtotime('+2 days', $t); elseif ($dw === 7) $t = strtotime('+2 days', $t);
    return date('Y-m-d', $t);
}
/* a touch that counts as a No answer for the follow-up (a call nobody picked up, a voicemail left) */
function isNoAnswer(string $m, string $out): bool { return ($m === 'call' && $out === 'noanswer') || ($m === 'voicemail' && $out === 'left'); }

/* Home and Leads (7 Dec 2026, Matthew: "Today becomes Home ... Home shows only the signed-in person's own"; "Leads shows only your own"): a
   company is someone's own when they own it or logged a touch on it (a call, voicemail, email, text, a tour they came to). Tours and
   proposals they made are added where those are listed (the page, homeCounts). */
function deskMine(array $R, string $me): bool {
    if ($me === '') return false; if ((string) ($R['owner'] ?? '') === $me) return true;
    foreach (($R['touches'] ?? []) as $t) if ((string) ($t['by'] ?? '') === $me) return true;
    return false;
}
/* ---- one person, whoever lists them: the same key for a researched contact, one added on the desk and the email sender ---- */
function digits10(string $p): string { $d = preg_replace('/\D/', '', $p) ?? ''; if (strlen($d) === 11 && $d[0] === '1') $d = substr($d, 1); return strlen($d) === 10 ? $d : ''; }
function personKey(array $c): string {
    $e = strtolower(trim((string) (($c['email'] ?? '') !== '' ? $c['email'] : ($c['dncEmail'] ?? ''))));
    if ($e !== '') return 'e:' . $e;
    $p = digits10((string) (($c['phone'] ?? '') !== '' ? $c['phone'] : ($c['dncPhone'] ?? '')));
    if ($p !== '') return 'p:' . $p;
    $n = strtolower(trim(preg_replace('/\s+/', ' ', (string) ($c['name'] ?? '')) ?? ''));
    return $n !== '' ? 'n:' . $n : '';
}
/* ---- editing and removing a person on a card (2026-11-18, Matthew: "we need a way to edit contacts that we add ... cai added a contact and she
   spelt the email wrong ... we all do") ----
   A person is found the way the card lists them: by their person key, and n (0, 1 ...) when two entries on one card share a key. The order is
   the order people() lists them: the researched contacts, the ones added on the desk, then "add the new details to" entries that found
   nobody. Hunter's look-up results are not here: they come from a look-up, not from the records. */
function contactRefs(array $R): array {
    $o = []; $keys = [];
    foreach (['contacts', 'added'] as $f) foreach (($R[$f] ?? []) as $i => $c) {
        if ($f === 'added' && !empty($c['of'])) continue;
        $k = personKey($c); $o[] = [$f, $i, $k]; $keys[$k] = 1;
    }
    foreach (($R['added'] ?? []) as $i => $c) if (!empty($c['of']) && !isset($keys[(string) $c['of']])) $o[] = ['added', $i, personKey($c)];
    return $o;
}
function contactAt(array $R, string $key, int $n): ?array { $m = 0; foreach (contactRefs($R) as $x) if ($x[2] === $key) { if ($m === $n) return $x; $m++; } return null; }
/* the fields a person can be edited on: name, role (sponsors keep it as pos), email, phone, and the expo note */
function contactVals(string $w, array $c): array {
    $v = ['name' => (string) ($c['name'] ?? ''), 'role' => $w === 'expo' ? (string) (($c['role'] ?? '') !== '' ? $c['role'] : ($c['pos'] ?? '')) : (string) (($c['pos'] ?? '') !== '' ? $c['pos'] : ($c['role'] ?? '')), 'email' => (string) ($c['email'] ?? ''), 'phone' => (string) ($c['phone'] ?? '')];
    if ($w === 'expo') $v['notes'] = (string) ($c['notes'] ?? '');
    return $v;
}
/* the row that removes one person (the page's Remove, and `php desk.php contactdel`); a person marked Don't contact keeps that mark on the
   card's record, so their address stays on the email sender's no-contact list. Their email and phone are not copied into the row. */
function contactDelRow(string $w, array $R, string $key, int $n, string $by, int $at): ?array {
    $x = contactAt($R, $key, $n); if (!$x) return null;
    $c = $R[$x[0]][$x[1]]; $was = contactVals($w, $c);
    if (!empty($c['dnc']) || isset(($R['dnc'] ?? [])[$key])) unset($was['email'], $was['phone']);
    return ['t' => W($w)['T']['contactdel'], 'id' => (string) $R['id'], 'key' => $key, 'n' => $n, 'was' => $was, 'by' => $by, 'at' => $at];
}
/* the Don't contact keys for one person (2026-11-28): their own key, plus 'e:<address>' for any email on their entries (an email added to a
   name-only person sits on an "add the new details to" entry) so the address stays on the no-contact list after they come off the card */
function dncKeysOf(array $R, string $key): array {
    $o = $key !== '' ? [$key => 1] : [];
    foreach (['contacts', 'added'] as $f) foreach (($R[$f] ?? []) as $c) {
        if (personKey($c) !== $key && (string) ($c['of'] ?? '') !== $key) continue;
        $e = strtolower(trim((string) (($c['email'] ?? '') !== '' ? $c['email'] : ($c['dncEmail'] ?? '')))); if ($e !== '') $o['e:' . $e] = 1;
    }
    return array_map('strval', array_keys($o));
}
/* a company name as the duplicate check compares it (Sixfold's lead doubles, 2026-11-18): case, punctuation, "&" and the legal endings
   (Inc, LLC, Co ...) do not make two companies different */
function normName(string $n): string {
    $n = strtolower(str_replace(['&', '+'], ' and ', $n));
    $n = preg_replace('/[^a-z0-9]+/', ' ', $n) ?? '';
    $n = preg_replace('/\b(the|inc|incorporated|llc|l l c|ltd|limited|co|corp|corporation|company|pllc|pc|lp|llp)\b/', ' ', $n) ?? '';
    return trim(preg_replace('/\s+/', ' ', $n) ?? '');
}
/* a website as its host, and only when the host is the company's own (a Facebook page or a link page is shared by thousands) */
const SHARED_HOSTS = ['facebook.com', 'm.facebook.com', 'instagram.com', 'linkedin.com', 'linktr.ee', 'google.com', 'sites.google.com', 'business.site', 'yelp.com', 'x.com', 'twitter.com', 'youtube.com', 'tiktok.com', 'wixsite.com', 'squarespace.com', 'godaddysites.com', 'business.google.com'];
function normSite(string $s): string {
    $h = strtolower(trim($s)); $h = preg_replace('#^[a-z]+://#', '', $h) ?? ''; $h = preg_replace('#^www\.#', '', $h) ?? ''; $h = explode('/', explode('?', $h)[0])[0];
    return $h === '' || in_array($h, SHARED_HOSTS, true) || !str_contains($h, '.') ? '' : $h;
}
/* every email and phone a company has (its own line, its contacts, Don't-contact ones included) */
function recEmails(array $R): array { $o = []; foreach (array_merge($R['contacts'] ?? [], $R['added'] ?? []) as $c) { $e = strtolower(trim((string) (($c['email'] ?? '') !== '' ? $c['email'] : ($c['dncEmail'] ?? '')))); if ($e !== '') $o[$e] = 1; } return array_keys($o); }
function recPhones(array $R): array { $o = []; $p = digits10((string) ($R['phone'] ?? '')); if ($p !== '') $o[$p] = 1; foreach (array_merge($R['contacts'] ?? [], $R['added'] ?? []) as $c) { $p = digits10((string) (($c['phone'] ?? '') !== '' ? $c['phone'] : ($c['dncPhone'] ?? ''))); if ($p !== '') $o[$p] = 1; } return array_map('strval', array_keys($o)); }   /* numeric keys come back as ints */
/* Local advertisers (2026-12-02, Brandon via Matthew: reach the businesses already marketing locally). Where we saw them, by type. "auto" is
   not a type: a sighting a collector adds (php desk.php adseen-auto) carries its own type and auto: 1. */
const AD_SRC = ['sponsor' => 'Sponsors something local', 'meta' => 'Meta ad (Facebook or Instagram)', 'google' => 'Google ad', 'gazette' => 'The Gazette',
    'indy' => 'The Indy', 'mag' => 'Senior News or a neighbourhood magazine', 'mailer' => 'A mailer', 'nextdoor' => 'Nextdoor', 'radio' => 'Radio', 'billboard' => 'A billboard', 'chamber' => 'Chamber directory', 'news' => 'In local business news'];   /* news: the news reader's finds outside the Gazette (KRDO, KOAA, KKTV, FOX21), 4 Dec */
const AD_AUTO_BY = 'Local advertisers (auto)';   /* who a collector's sighting is by (php desk.php adseen-auto) */
function adSeenKey(array $x): string { return strtolower((string) ($x['type'] ?? '') . '|' . (string) ($x['date'] ?? '') . '|' . trim((string) ($x['link'] ?? '')) . '|' . trim((string) ($x['note'] ?? ''))); }
/* the companies a new one may already be: [[id, name, why, removed] ...] */
function dupesOf(array $X, string $name, string $phone, string $site, string $email, string $skip = ''): array {
    $nn = normName($name); $ph = digits10($phone); $hs = normSite($site); $em = strtolower(trim($email)); $o = [];
    foreach ($X as $id => $R) {
        if ((string) $id === $skip) continue; $why = [];
        if ($nn !== '' && normName((string) ($R['name'] ?? '')) === $nn) $why[] = 'the same name';
        if ($ph !== '' && in_array($ph, recPhones($R), true)) $why[] = 'the same phone';
        if ($em !== '' && in_array($em, recEmails($R), true)) $why[] = 'the same email';
        if ($hs !== '' && normSite((string) ($R['site'] ?? '')) === $hs) $why[] = 'the same website';
        if ($why) $o[] = ['id' => (string) $id, 'name' => (string) ($R['name'] ?? ''), 'why' => implode(', ', $why), 'removed' => !empty($R['off'])];
    }
    return array_slice($o, 0, 5);
}
/* for the Peak email sender: the addresses on the desk that asked not to be contacted, both lists. Their contact entries already carry no
   email (the sender's own reading skips them); this list also covers the same address found on a company's website. */
function deskNoContact(): array {
    $o = [];
    foreach (['sponsor', 'expo'] as $w) foreach (recs($w) as $R) foreach (deskNoContactOf($R, false) as $e) $o[$e] = 1;
    return array_map('strval', array_keys($o));
}
/* the same for one record the caller already has (the sender builds its own from seedModel() + apply(), so this writes nothing).
   15 Dec 2026: for the sender ($auto, how it calls this) a card ticked Contact form only gives every email on it too, so the automatic
   emails never use one even if an address is added to the card later. The desk's own check (deskNoContact, tour confirmations) passes false. */
function deskNoContactOf(array $R, bool $auto = true): array {
    $o = [];
    if ($auto && !empty($R['cform'])) foreach (['contacts', 'added'] as $f) foreach (($R[$f] ?? []) as $c) if (($e = strtolower(trim((string) ($c['email'] ?? '')))) !== '') $o[$e] = 1;
    foreach (array_keys($R['dnc'] ?? []) as $k) if (str_starts_with((string) $k, 'e:')) $o[(string) substr((string) $k, 2)] = 1;
    /* 29 Nov review: a person marked by their phone or name whose email came later (on an "add the new details to" entry) has no
       'e:<address>' mark; their entries hold the address as dncEmail, and it counts the same */
    foreach (['contacts', 'added'] as $f) foreach (($R[$f] ?? []) as $c) if (!empty($c['dnc']) && ($e = strtolower(trim((string) ($c['dncEmail'] ?? '')))) !== '') $o[$e] = 1;
    return array_map('strval', array_keys($o));
}

/* ---- message templates (Sixfold's, 2026-11-18): plain friendly words, no prices and nothing Peak has not published. Merge fields: {first}
   the contact's first name, {company}, {tour} the next tour booked, {me} the seller's first name. Admins change them in More, Settings. ---- */
function starterTemplates(string $w): array {
    $x = $w === 'expo'; $what = $x ? 'holding an event at Peak' : 'sponsoring at Peak';
    $T = [
        ['k' => 'first', 'name' => 'First outreach', 'when' => 'new',
            'text' => 'Hi {first}, this is {me} with Peak Pickleball at Chapel Hills Mall. I\'d like to talk with you about ' . ($x ? 'holding one of {company}\'s events at Peak' : '{company} sponsoring at Peak') . '. Do you have 10 minutes for a call this week?',
            'subject' => $x ? 'An event space for {company}' : 'Peak Pickleball and {company}',
            'body' => $x
                ? "Hi {first},\n\nI'm {me} with Peak Pickleball, the indoor pickleball center at Chapel Hills Mall in Colorado Springs. Along with our 24 courts we host events: the building is about 80,000 square feet over two levels, and in April 2026 it held the Senior Lifestyle Expo with more than 100 vendors.\n\nIf {company} is looking at venues for an upcoming show, I'd be glad to walk you through the space and talk dates. Would a short call or a tour work for you?\n\nThanks,\n{me}\nPeak Pickleball"
                : "Hi {first},\n\nI'm {me} with Peak Pickleball, the indoor pickleball center at Chapel Hills Mall in Colorado Springs. We have 24 courts on two levels, with open play, leagues, lessons and tournaments.\n\nI'd like to talk with you about {company} sponsoring at Peak. Would you have 15 minutes for a call, or time to come and see the building?\n\nThanks,\n{me}\nPeak Pickleball"],
        ['k' => 'vm', 'name' => 'After a voicemail', 'when' => 'voicemail',
            'text' => 'Hi {first}, it\'s {me} from Peak Pickleball. I just left you a voicemail about ' . $what . '. Call or text me back whenever suits you.',
            'subject' => 'Following up on my voicemail',
            'body' => "Hi {first},\n\nI just left you a voicemail and wanted to follow up here too. I'm {me} with Peak Pickleball at Chapel Hills Mall, and I'd like to talk with you about " . $what . ".\n\nIs there a good time for a quick call this week?\n\nThanks,\n{me}\nPeak Pickleball"],
        ['k' => 'tour', 'name' => 'Tour confirmation', 'when' => 'tour',
            'text' => 'Hi {first}, it\'s {me} from Peak Pickleball confirming your tour on {tour}. We\'re at 1730 Briargate Blvd, at Chapel Hills Mall. Text me if anything changes.',
            'subject' => 'Your tour of Peak Pickleball: {tour}',
            'body' => "Hi {first},\n\nThis is to confirm your tour of Peak Pickleball on {tour}. We're at 1730 Briargate Blvd, Colorado Springs, at Chapel Hills Mall.\n\nIf anything changes, just reply or call me. Looking forward to showing you around.\n\nThanks,\n{me}\nPeak Pickleball"],
        ['k' => 'proposal', 'name' => $x ? 'Quote follow-up' : 'Proposal follow-up', 'when' => $x ? 'quote' : 'proposal',
            'text' => 'Hi {first}, it\'s {me} at Peak Pickleball. Just checking you got the ' . ($x ? 'quote' : 'proposal') . ' I sent. Happy to answer any questions or change anything in it.',
            'subject' => ($x ? 'The quote' : 'The proposal') . ' for {company}',
            'body' => "Hi {first},\n\nI wanted to check that you got the " . ($x ? 'quote for your event' : 'sponsorship proposal') . " I sent. If you have any questions, or would like anything changed, just let me know.\n\nThanks,\n{me}\nPeak Pickleball"],
        ['k' => 'thanks', 'name' => 'Thank you after a tour', 'when' => 'toured',
            'text' => 'Hi {first}, thanks for coming to see Peak today. It was good to meet you. Let me know if any questions come up.',
            'subject' => 'Thanks for visiting Peak',
            'body' => "Hi {first},\n\nThanks for coming to see Peak Pickleball. It was good to meet you and show you around.\n\nIf any questions come up, just reply here or give me a call, and I'll be in touch about next steps.\n\nThanks,\n{me}\nPeak Pickleball"],
        ['k' => 'last', 'name' => 'Last try', 'when' => 'tries',
            'text' => 'Hi {first}, it\'s {me} from Peak Pickleball. I\'ve tried you a few times about ' . $what . ' and don\'t want to be a bother. If now isn\'t the right time, no problem. I\'ll check back later.',
            'subject' => 'One last note from Peak Pickleball',
            'body' => "Hi {first},\n\nI've tried to reach you a few times about " . $what . " and don't want to keep filling your inbox. If now isn't the right time, that's no problem at all. I'll check back in a couple of months.\n\nThanks,\n{me}\nPeak Pickleball"],
    ];
    return array_map(fn($t) => $t + ['starter' => true], $T);
}
function templatesOf(string $w): array { $t = settingOf($w, 'templates', null); return is_array($t) && $t ? $t : starterTemplates($w); }

/* the rows for one touch: the touch, the stage it moves to, the owner if nobody has it, the follow-up (a due follow-up is done once someone
   reaches out, so it is cleared unless a new one is set) */
function touchRows(string $w, array $R, string $k, array $touch, string $by, bool $canOwn, string $fu, string $fuWhat, int $now): array {
    $id = (string) $R['id']; $rows = [];
    $st = advanceFor($w, (string) $R['stage'], (string) $touch['m']);
    if ($st !== '') $touch['from'] = (string) $R['stage'];
    if ($fu !== '') $touch['fu'] = $fu;
    $rows[] = rowTouch($w, $id, $k, $touch, $by, $now);
    if ($st !== '') $rows[] = rowStage($w, $id, $st, $by, $now, ['tk' => $k]);
    if ($canOwn && ownerOpen((string) $R['owner'])) $rows[] = rowOwner($w, $id, $by, $by, $now);
    if ($fu !== '') $rows[] = rowNext($w, $id, ['date' => $fu, 'what' => $fuWhat !== '' ? $fuWhat : 'Follow up'], $by, $now);
    elseif (!empty($R['next']['date']) && $R['next']['date'] <= date('Y-m-d')) $rows[] = rowNext($w, $id, null, $by, $now);
    return $rows;
}

/* ---- the Peak email sender's doors (2026-11-17): mark a company Emailed when an email goes out, log a reply or a bounce ----
   Three ways in, all the same: these functions (require this file), `php desk.php emailed|replied|bounced ...`, or the HTTP actions
   `emailed` / `emailreply` / `emailbounce` with the X-Desk-Key header (php desk.php servicekey "Peak email" makes the key). $ref (the
   sender's own send id, or a message id) makes a repeat call harmless. A removed company still gets the touch: the email went out.
   Since 2026-11-18 the sender (outbox-092b0f/peak/lib.php) requires this file and calls them straight after each send, reply and bounce. */
function deskEmailed(string $w, string $id, string $to, string $subject = '', string $by = 'Peak email', string $ref = '', int $when = 0): array {
    W($w); $to = clean($to, 160); $subject = clean($subject, 160); $by = clean($by, 60) ?: 'Peak email'; $ref = clean($ref, 200);
    if ($to !== '' && !filter_var($to, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'error' => 'That email does not look right.', 'code' => 400];
    return withLock(function () use ($w, $id, $to, $subject, $by, $ref, $when) {
        sync($w, true); $R = recs($w)[$id] ?? null;
        if (!$R) return ['ok' => false, 'error' => 'No such lead.', 'code' => 404];
        if ($ref !== '') foreach ($R['touches'] as $t) if (($t['ref'] ?? '') === $ref) return ['ok' => true, 'dup' => true, 'k' => $t['k'], 'stage' => $R['stage']];
        $now = time(); $k = newKey();
        $touch = ['m' => 'email', 'out' => 'sent', 'note' => 'Sent' . ($subject !== '' ? ' "' . $subject . '"' : '') . ($to !== '' ? ' to ' . $to : '') . ' (automatic email)', 'when' => $when > 0 && $when <= $now ? $when : $now, 'auto' => 1];
        if ($to !== '') $touch['to'] = $to; if ($ref !== '') $touch['ref'] = $ref;
        $rows = touchRows($w, $R, $k, $touch, $by, false, '', '', $now);
        $rows = array_values(array_filter($rows, fn($r) => $r['t'] !== W($w)['T']['next']));   /* an automatic email never clears a person's follow-up */
        commit($w, $rows);
        return ['ok' => true, 'k' => $k, 'stage' => recs($w)[$id]['stage']];
    });
}
/* a reply: a touch (email, replied) and, unless a follow-up is already set for today or earlier, a follow-up today so it shows on Today.
   $stop (2026-11-18: a STOP reply or the unsubscribe link): no more emails. A company nobody has taken on that is still being reached
   (To contact .. Texted; expo To contact, Contacted) goes to Not now, back in 90 days, with the reason. One a person owns, or one further
   along, keeps its stage; its owner gets a follow-up today to see it. */
const STOP_BACK_DAYS = 90;
/* their email as the Peak email sender read it from Peak Partnerships (2026-11-19), kept on the touch: who, when, the subject, their own words
   (quoted history already cut, at most 3,000 characters), attachments by name only, and where it is (message id and mailbox, for Reply; the
   page never gets those two) */
function deskMailIn(array $m): array {
    $text = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', str_replace("\r", '', (string) ($m['text'] ?? '')));
    $files = []; foreach ((array) ($m['files'] ?? []) as $f) if (is_string($f) && count($files) < 12) $files[] = clean($f, 120);
    $o = ['from' => strtolower(clean($m['from'] ?? '', 160)), 'name' => clean($m['name'] ?? '', 80), 'subject' => clean($m['subject'] ?? '', 160), 'at' => (int) ($m['at'] ?? 0),
        'text' => mb_substr(trim($text), 0, 3200), 'files' => $files, 'mid' => clean($m['mid'] ?? '', 400), 'mb' => strtolower(clean($m['mb'] ?? '', 160)), 'imid' => clean($m['imid'] ?? '', 300),
        'auto' => !empty($m['auto']) ? 1 : 0, 'stop' => !empty($m['stop']) ? 1 : 0, 'mine' => !empty($m['mine']) ? 1 : 0];   /* mine (16 Dec): read from Matthew's own mailbox */
    return array_filter($o, fn($v) => $v !== '' && $v !== [] && $v !== 0);
}
/** an email about a hiring interview (from a candidate, or its subject or invite says so): never put on a card (2026-12-01, desk-hiring.php) */
function deskHiringMail(array $mail): bool {
    if (!$mail || !function_exists('hrMailMatch')) return false;
    try { return hrMailMatch((string) ($mail['from'] ?? ''), (string) ($mail['subject'] ?? ''), (string) ($mail['text'] ?? '')) !== null; } catch (Throwable $e) { return false; }
}
/* $alert (2026-11-20): a reply alerts the card's owner, or the Inbox watchers when it answers a blast (desk-inbox.php); never a STOP, and not
   an email a seller put on the card from the Inbox themselves */
function deskReplied(string $w, string $id, string $from, string $note = '', string $by = 'Peak email', string $ref = '', bool $stop = false, array $mail = [], bool $alert = true): array {
    W($w); $from = clean($from, 160); $note = clean($note, 600); $by = clean($by, 60) ?: 'Peak email'; $ref = clean($ref, 200); $mail = $mail ? deskMailIn($mail) : [];
    if (deskHiringMail($mail)) return ['ok' => true, 'dup' => true, 'hiring' => true, 'stage' => ''];   /* 2026-12-01: a candidate's answer stays in Hiring */
    /* 16 Dec 2026: an email that only looks like a reply ("we have received your email", "this mailbox is no longer monitored", a ticket
       system's receipt) is an auto-reply, whoever passes it in: on the card as one (deskAutoReplied: Matthew's when it answers his email) */
    if ($mail && !$stop && deskAutoMail($mail)) return deskAutoReplied($w, $id, $from, $mail, $by, $ref);
    return withLock(function () use ($w, $id, $from, $note, $by, $ref, $stop, $mail, $alert) {
        sync($w, true); $R = recs($w)[$id] ?? null;
        if (!$R) return ['ok' => false, 'error' => 'No such lead.', 'code' => 404];
        if ($ref !== '') foreach ($R['touches'] as $t) if (($t['ref'] ?? '') === $ref) return ['ok' => true, 'dup' => true, 'k' => $t['k'], 'stage' => $R['stage']];
        $now = time(); $k = newKey(); $C = W($w);
        $txt = ($from !== '' ? $from . ' replied' : 'They replied') . ($stop ? ' and asked not to be emailed again' : '') . ($note !== '' ? ': ' . $note : '.');
        $touch = ['m' => 'email', 'out' => 'replied', 'note' => $txt, 'when' => $now, 'auto' => 1]; if ($ref !== '') $touch['ref'] = $ref;
        if ($mail) { $touch['mail'] = $mail; if (!empty($mail['at']) && $mail['at'] <= $now) $touch['when'] = (int) $mail['at']; }
        $rows = [rowTouch($w, $id, $k, $touch, $by, $now)];
        /* one of Matthew's My leads (2026-11-24): no follow-up for the others to see, and only he is alerted */
        $priv = $mail && !$stop && function_exists('inMailPrivate') && inMailPrivate($mail);
        /* 30 Nov (Matthew: "any responses to automated emails come to me ... I am making percentages on those sales"): a reply to his email
           (a My-leads one, or one to his automatic email logged with no email kept) makes the company his, when nobody (or "Peak email") had
           it. A seller who already took it keeps it; he is told (deskAlertReply). Never on a STOP. */
        $blast = !$mail && $by === PE_BY;
        /* 16 Dec 2026 (Matthew: "Make sure that any company that responds to my email gets moved off the to contact list and becomes one of
           my leads"): a reply the sender read from Matthew's OWN mailbox (his Hot leads go from it) never reaches the desk's Inbox, so it was
           never "My leads" and the card stayed open (Denver Pops, 14 Dec; Marie Jewelers, 16 Dec). Such a reply, or one from Peak
           Partnerships' Junk folder that answers his send (deskMailHis), is his as well: owner, hidden from the others, him alone alerted. */
        $his = !$priv && !$stop && $mail && $by === PE_BY && deskMailHis($w, $id, $mail);
        if ($his) $rows[0]['touch']['mail']['his'] = 1;   /* kept with their email: the card hides it from everyone but Matthew (inCardHide) */
        if (($priv || $blast || $his) && !$stop && ownerOpen((string) $R['owner']) && defined('IN_OWNER') && in_array(IN_OWNER, owners($w), true)) $rows[] = rowOwner($w, $id, IN_OWNER, $by, $now);
        $nd = (string) ($R['next']['date'] ?? ''); $open = in_array((string) $R['owner'], ['', $by], true);
        $r = stageRank($w, (string) $R['stage']); $reaching = $r >= 0 && $r < $C['reach'];
        if ($stop && $open && $reaching) {
            $back = date('Y-m-d', strtotime('+' . STOP_BACK_DAYS . ' days', $now)); $why = 'Asked not to be emailed again';
            $rows[] = rowStage($w, $id, 'notnow', $by, $now, ['back' => $back, 'why' => $why, 'tk' => $k]);
            $rows[] = rowNext($w, $id, ['date' => $back, 'what' => 'Come back to them: ' . $why . ' (no more emails)'], $by, $now);
        } elseif (!$priv && !$his && (!$blast || $stop) && !in_array($R['stage'], $C['done'], true) && ($nd === '' || $nd > date('Y-m-d')) && (!$stop || !$open))
            $rows[] = rowNext($w, $id, ['date' => date('Y-m-d'), 'what' => $stop ? 'They asked not to be emailed again: no more emails' : 'They replied to the email: answer them'], $by, $now);
        commit($w, $rows);
        if ($alert && !$stop && function_exists('deskAlertReply')) deskAlertReply($w, $R, $ref !== '' ? $ref : $k, $priv ? inIid((string) ($mail['imid'] ?? ''), (string) ($mail['mid'] ?? '')) : '', $blast || $his, $mail);
        return ['ok' => true, 'k' => $k, 'stage' => recs($w)[$id]['stage']];
    });
}
/* an auto-reply (out of office) to a Peak email (2026-11-19): on the card as one, with its words, so the team sees when they are back. Not a
   reply: no follow-up, no stage, nothing counted. $ref makes a repeat harmless. */
function deskAutoReplied(string $w, string $id, string $from, array $mail, string $by = 'Peak email', string $ref = ''): array {
    W($w); $from = clean($from, 160); $by = clean($by, 60) ?: 'Peak email'; $ref = clean($ref, 200); $mail = deskMailIn($mail + ['auto' => 1]);
    if (deskHiringMail($mail)) return ['ok' => true, 'dup' => true, 'hiring' => true, 'stage' => ''];
    return withLock(function () use ($w, $id, $from, $mail, $by, $ref) {
        sync($w, true); $R = recs($w)[$id] ?? null;
        if (!$R) return ['ok' => false, 'error' => 'No such lead.', 'code' => 404];
        if ($ref !== '') foreach ($R['touches'] as $t) if (($t['ref'] ?? '') === $ref) return ['ok' => true, 'dup' => true, 'k' => $t['k'], 'stage' => $R['stage']];
        $now = time(); $k = newKey(); $when = !empty($mail['at']) && $mail['at'] <= $now ? (int) $mail['at'] : $now;
        $kind = deskAutoKind($mail); $back = $kind === 'ooo' ? deskBackDate((string) ($mail['subject'] ?? '') . "\n" . (string) ($mail['text'] ?? ''), $when) : null;
        $what = ['ooo' => 'an out of office', 'dead' => 'a "mailbox no longer monitored" notice', 'receipt' => 'an automatic "we got your email"'][$kind];
        $touch = ['m' => 'email', 'out' => 'auto', 'note' => 'An automatic reply' . ($from !== '' ? ' from ' . $from : '') . ' (' . $what . ($back ? ', back ' . date('D M j', (int) strtotime($back)) : '') . '): not a person answering.', 'when' => $when, 'auto' => 1, 'mail' => $mail];
        if ($ref !== '') $touch['ref'] = $ref;
        $his = $by === PE_BY && ((function_exists('inMailPrivate') && inMailPrivate($mail)) || deskMailHis($w, $id, $mail));
        if ($his) $touch['mail']['his'] = 1;
        $rows = [rowTouch($w, $id, $k, $touch, $by, $now)];
        /* 16 Dec 2026 (Matthew: "automatic replies should still come to my lead section. Because if they do decide to reply i need to be the
           one to get it. Or if its an email that says that they are out of office we can schedule a time to email them back"): an automatic
           answer to his email makes the company his like a reply does (a seller who already has it keeps it; he is told), it leaves every
           automatic list (deskRepliedOf counts it), and his next step is set: back in office -> email them the first working day after;
           no date -> 7 days on; a dead mailbox -> find another contact, today. Never a bounce (deskBounced). */
        if ($his) {
            $own = (string) $R['owner']; $take = ownerOpen($own) && defined('IN_OWNER') && in_array(IN_OWNER, owners($w), true);
            if ($take) $rows[] = rowOwner($w, $id, IN_OWNER, $by, $now);
            $nx = $R['next'] ?? null; $C = W($w);
            if (($take || (defined('IN_OWNER') && $own === IN_OWNER)) && !in_array($R['stage'], $C['done'], true) && (empty($nx['date']) || (string) ($nx['by'] ?? '') === PE_BY)) {
                if ($kind === 'dead') $n = ['date' => date('Y-m-d', $now), 'what' => 'Their mailbox is no longer monitored: find another contact'];
                elseif ($back) $n = ['date' => deskNextWorkday($back), 'what' => 'Back in office ' . date('M j', (int) strtotime($back)) . ': email them again'];
                else $n = ['date' => date('Y-m-d', $now + 7 * 86400), 'what' => 'Automatic reply, no date given: email them again'];
                $rows[] = rowNext($w, $id, $n, $by, $now);
            }
            if (!$take && !ownerOpen($own) && (!defined('IN_OWNER') || $own !== IN_OWNER) && function_exists('alertNew') && function_exists('inOwnerWho'))
                try { alertNew('ar:' . ($ref !== '' ? $ref : $k), 'reply', trim((string) ($R['name'] ?? 'A company')) . ' sent an automatic reply to your email · ' . $own . ' owns the card', './#card/' . $w . '/' . $id, inOwnerWho()); } catch (Throwable $e) { error_log('peak desk alert: ' . $e->getMessage()); }
        }
        commit($w, $rows);
        return ['ok' => true, 'k' => $k, 'stage' => recs($w)[$id]['stage'], 'his' => $his];
    });
}
/** which automatic answer: 'dead' (the mailbox is no longer monitored), 'ooo' (out of office, away, on leave), 'receipt' (anything else) */
function deskAutoKind(array $m): string {
    $all = (string) ($m['subject'] ?? '') . "\n" . mb_substr((string) ($m['text'] ?? ''), 0, 1500);
    if (preg_match('/\b(?:mail ?box|inbox|e-?mail(?: address)?|address|account) (?:is |has been )?(?:no longer|not) (?:being )?(?:monitored|in use|active|checked|read)\b/iu', $all)) return 'dead';
    if (preg_match('/\b(?:out of (?:the )?office|ooo\b|away from (?:the|my) (?:office|desk|e-?mail)|on (?:vacation|holiday|leave|pto|maternity|paternity)|(?:currently )?(?:traveling|travelling)|i am (?:currently )?(?:out|away)|i\'m (?:currently )?(?:out|away)|limited access to (?:my )?e-?mail|return(?:ing)? (?:to the office )?on|back in the office)/iu', $all)) return 'ooo';
    return 'receipt';
}
/** the day an out of office says they are back ('Y-m-d'), or null: "until Monday, December 21", "through 12/21", "returning Jan 4, 2027",
    "back on the 21st" is not read. A date without a year is this year, or next year when that is more than 60 days back; a date that has
    passed (an out of office left on: "through 10/29" in November) is no date. */
function deskBackDate(string $t, int $at): ?string {
    $t = str_replace(["\u{00A0}", "\u{2019}"], [' ', "'"], $t);
    $kw = '(?:until|till|til|through|thru|to|return(?:ing)?|back|returns|in the office|in office|re-?turn to the office)(?:\s+(?:to the office|in the office|in office|on|by|the office))*\s*(?:on\s+)?(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\.?,?\s+)?';
    $mon = ['jan' => 1, 'feb' => 2, 'mar' => 3, 'apr' => 4, 'may' => 5, 'jun' => 6, 'jul' => 7, 'aug' => 8, 'sep' => 9, 'oct' => 10, 'nov' => 11, 'dec' => 12];
    $mk = function (int $mo, int $d, ?int $y) use ($at): ?string {
        $y0 = (int) date('Y', $at); if ($y !== null && $y < 100) $y += 2000;
        if (!checkdate($mo, $d, $y ?? $y0)) return null;
        $ts = mktime(12, 0, 0, $mo, $d, $y ?? $y0);
        if ($y === null && $ts < $at - 60 * 86400) $ts = mktime(12, 0, 0, $mo, $d, $y0 + 1);
        if ($ts < $at - 86400 || $ts > $at + 200 * 86400) return null;
        return date('Y-m-d', $ts);
    };
    if (preg_match('/\b' . $kw . '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/iu', $t, $m))
        return $mk($mon[strtolower(substr($m[1], 0, 3))], (int) $m[2], isset($m[3]) && $m[3] !== '' ? (int) $m[3] : null);
    if (preg_match('/\b' . $kw . '(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/iu', $t, $m))
        return $mk((int) $m[1], (int) $m[2], isset($m[3]) && $m[3] !== '' ? (int) $m[3] : null);
    if (preg_match('/\b(?:until|till|through|thru|return(?:ing)?(?: to the office)?(?: on)?|back(?: in the office)?(?: on)?)\s+(?:this\s+|next\s+)?(mon|tues|wednes|thurs|fri|satur|sun)day\b/iu', $t, $m)) {
        $ts = strtotime('next ' . $m[1] . 'day', $at); return $ts ? date('Y-m-d', $ts) : null;
    }
    return null;
}
/** the first working day (Mon-Fri) after a day */
function deskNextWorkday(string $day): string { $ts = strtotime($day . ' 12:00 +1 day'); while ((int) date('N', $ts) >= 6) $ts += 86400; return date('Y-m-d', $ts); }

/* ---- replies to Matthew's email (16 Dec 2026, Matthew: "Make sure that any company that responds to my email gets moved off the to
   contact list and becomes one of my leads. I dont want the same thing that happened with the raceway to happen with everything else.")
   1. deskAutoMail: what only looks like a reply. A "Re:" from a robot is not someone answering: out of office, "we have received your
      email", "this mailbox is no longer monitored", a ticket system's receipt (16 Dec: Philips Healthcare.Orders, Independent Bank, Colorado
      Barricade, Mash Mechanix, SoCo Smiles came in as replies). It goes on the card as an automatic reply (deskAutoReplied), not an
      answer; since Matthew's second word that day ("automatic replies should still come to my lead section") it makes the company his
      all the same, with a next step from what it says (deskAutoKind, deskBackDate). Bounces are not answers (deskBounced).
   2. deskMailHis: an email that is Matthew's though the desk's Inbox never had it as mail (his own mailbox, Junk, an Other auto-reply).
   3. deskReplyReal / deskRepliedOf / deskRepliedDomains: a company that answered (anyone's reply, a STOP, an automatic reply) is off
      every automatic email list (the Peak email sender's pmCompanySkip and pmImport, by the company and by its email domain) and off the
      outreach accounts' list (desk-outreach.php otLockWhy). Nothing is written for it: it is read from the card's touches each time, so
      it covers the past too. ---- */
const DESK_SHARED_MB = 'partnerships@peakpickleball.us';
/* the subject (Re:/Fw: taken off first) of an automatic answer */
const DESK_AUTO_SUBJ = '/^(?:automatic reply|auto(?:matic)?[- ]?(?:reply|response|acknowledge?ment)|autoreply|out of (?:the )?office|ooo\b|away from|on vacation|i am (?:currently )?out\b'
    . '|(?:attention:?\s*)?(?:this )?mail ?box (?:is )?(?:no longer|not) (?:being )?monitored|attention:\s*mail ?box'
    . '|thank(?:s| you) for (?:your |the )?(?:e-?mail|message|inquiry|enquiry|submission|request|contacting|reaching out)\b'
    . '|(?:we(?:\'ve| have) )?received your (?:e-?mail|message|inquiry|enquiry|request)|(?:your )?(?:request|inquiry|enquiry|message|ticket|case) (?:has been |was |is )?(?:received|created|opened|logged)\b)'
    . '|\[(?:ticket|case|incident|request)\s*(?:#|id|no\.?)?\s*:?\s*[a-z0-9-]{3,}\]|\b(?:ticket|case|incident) (?:#|number|no\.?|id)\s*:?\s*[a-z0-9-]{3,}/iu';
/* their words that only a robot writes */
const DESK_AUTO_TEXT = ['/\b(?:this|the|our) (?:e-?mail )?(?:mail ?box|inbox|e-?mail(?: address)?|address|account) (?:is|has been) (?:no longer|not) (?:being )?(?:monitored|in use|active|checked|read)\b/iu',
    '/\b(?:we|i)(?:\'ve| have| has)? (?:successfully )?received your (?:e-?mail|message|inquiry|enquiry|request|note|submission)\b/iu',
    '/\byour (?:e-?mail|message|inquiry|enquiry|request|submission|note) (?:has been|was|is) (?:successfully )?received\b/iu',
    '/\bconfirmation that we (?:have )?received\b/iu',
    '/\bthis is an? (?:automated|automatic|auto-generated|computer-generated) (?:reply|response|message|e-?mail|acknowledge?ment|notification)\b/iu',
    '/\b(?:a |your )?(?:support )?(?:ticket|case) (?:number |#\s*|id )?:?\s*[a-z0-9-]{3,} (?:has been|was) (?:created|opened|logged|assigned)\b/iu'];
/* "Thank you for your inquiry, we will try and respond within 24hrs.": only in a short email (a person who writes back says more) */
const DESK_AUTO_THANKS = '/^\W*(?:(?:hi|hello|dear|greetings)\b[^.!?\n]{0,40}?[,.!:\n]\s*)?thank(?:s| you) for (?:your (?:e-?mail|message|inquiry|enquiry|note|interest|submission)|contacting(?: us)?|reaching out(?: to [^.!?,\n]{1,60})?|writing(?: to [^.!?,\n]{1,60})?)[^.!?\n]{0,80}?[.!,;:]?\s*'
    . '(?:we|someone|one of our|a (?:member|representative)[^.!?\n]{0,40}?)\s*(?:will|\'ll|shall)\s+(?:try (?:and|to) )?(?:respond|reply|get back|be in touch|contact you|follow up|review)[^.!?\n]{0,80}?(?:within|as soon as|shortly|soon|in (?:\d|one|two|three|a few)|business (?:day|hour)|\d+\s*(?:hrs?|hours?|days?))/iu';
/** true for an automatic answer (an out of office, a receipt, an unmonitored mailbox, a ticket system): never a reply */
function deskAutoMail(array $m): bool {
    if (!empty($m['auto'])) return true;
    $f = strtolower(trim((string) ($m['from'] ?? '')));
    if (preg_match('/^(?:[a-z0-9._+-]*[._+-])?(?:no-?reply|do-?not-?reply|donotreply|auto-?reply|autoresponder)(?:[._+-][a-z0-9._+-]*)?@|^(?:mailer-daemon|postmaster)@/', $f)) return true;
    $s = trim((string) preg_replace('/^\s*(?:(?:re|aw|fw|fwd|sv|antw|wg)\s*(?:\[\d+\])?\s*:\s*)+/iu', '', (string) ($m['subject'] ?? '')));
    if ($s !== '' && preg_match(DESK_AUTO_SUBJ, $s)) return true;
    $t = trim(str_replace(["\r", "\u{00A0}", "\u{2019}"], ['', ' ', "'"], (string) ($m['text'] ?? '')));
    if ($t === '') return false;
    $head = mb_substr($t, 0, 1500);
    foreach (DESK_AUTO_TEXT as $re) if (preg_match($re, $head)) return true;
    return mb_strlen($t) <= 700 && (bool) preg_match(DESK_AUTO_THANKS, $t);
}
/** a reply on this card that is Matthew's though it never was on the desk's Inbox: read from his own mailbox (mine, or any mailbox but Peak
    Partnerships'), or read from Peak Partnerships' Junk folder and answering his send (inViaOf: his blast or his desk email, by address,
    card or domain). One the desk's Inbox has is left to its lane (My leads or not; his Send to the Inbox is his choice). */
function deskMailHis(string $w, string $id, array $mail): bool {
    $hisBox = !empty($mail['mine']) || (($mb = strtolower(trim((string) ($mail['mb'] ?? '')))) !== '' && $mb !== DESK_SHARED_MB);
    if (!function_exists('inGet') || !function_exists('inViaOf')) return $hisBox;
    $mid = (string) ($mail['mid'] ?? ''); $imid = (string) ($mail['imid'] ?? '');
    if (!$hisBox && ($mid !== '' || $imid !== '') && ($IR = inGet(inIid($imid, $mid))) && ($IR['cat'] ?? '') === 'mail') return false;   /* the Inbox's lane decides (an Other one, an auto-reply: its send does) */
    try { $S = inSends(); } catch (Throwable $e) { $S = null; }
    if ($S === null) return $hisBox;
    /* what it answers, when the sender's log knows (a seller's desk email sent from his mailbox before 19 Nov stays the seller's) */
    $v = inViaOf(['from' => (string) ($mail['from'] ?? ''), 'at' => (int) ($mail['at'] ?? 0) ?: time(), 'card' => ['w' => $w, 'id' => $id]], $S);
    return ($v['k'] ?? 'none') !== 'none' ? ($v['own'] ?? '') === 'me' : $hisBox;
}
/** a touch that is the company answering: a reply (by email or otherwise; a STOP too) or, since Matthew's 16 Dec change, an automatic reply; never a bounce */
function deskReplyReal(array $t): bool { return in_array((string) ($t['out'] ?? ''), ['replied', 'auto', 'booked'], true); }   /* 17 Dec: a tour booked from Matthew's email counts like a reply (book-lib.php bkBook) */
/** the card's newest real reply (a touch), or null */
function deskRepliedOf(array $R): ?array { $o = null; foreach ((array) ($R['touches'] ?? []) as $t) if (deskReplyReal((array) $t) && (!$o || (int) ($t['when'] ?? 0) >= (int) ($o['when'] ?? 0))) $o = $t; return $o; }
/** the email domains of every company that really replied (sponsor and expo cards, removed ones too): [domain => company name]. The domain
    of who wrote, and of every address on that card. Free and shared mail domains are never in it (inDomOf). */
function deskRepliedDomains(?array $SP = null, ?array $XP = null): array {
    $o = []; if (!function_exists('inDomOf')) return $o;
    foreach ([$SP ?? recsAll('sponsor'), $XP ?? recsAll('expo')] as $A) foreach ((array) $A as $R) {
        $R = (array) $R; $hit = false;
        foreach ((array) ($R['touches'] ?? []) as $t) if (deskReplyReal((array) $t)) { $hit = true; $d = inDomOf((string) ($t['mail']['from'] ?? '')); if ($d !== '') $o[$d] ??= (string) ($R['name'] ?? ''); }
        if ($hit) foreach (recEmails($R) as $e) { $d = inDomOf($e); if ($d !== '') $o[$d] ??= (string) ($R['name'] ?? ''); }
    }
    return $o;
}
/* a time booked from the email's "book a time" page (2026-11-18): a tour on the desk (a call says so in its note), the company moves to
   Meeting / tour booked (expo: Tour booked) from anywhere earlier, as a tour booked by hand does. Nobody becomes owner. $ref makes a repeat
   harmless. */
function deskBooked(string $w, string $id, string $date, string $time, string $who, string $note = '', string $by = 'Peak email', string $ref = ''): array {
    W($w); $who = clean($who, 120); $note = clean($note, 400); $by = clean($by, 60) ?: 'Peak email'; $ref = clean($ref, 200);
    if (!okDay($date) || !okTime($time)) return ['ok' => false, 'error' => 'Pick a day and a time.', 'code' => 400];
    return withLock(function () use ($w, $id, $date, $time, $who, $note, $by, $ref) {
        sync($w, true); $R = recs($w)[$id] ?? null;
        if (!$R) return ['ok' => false, 'error' => 'No such lead.', 'code' => 404];
        if ($ref !== '') foreach (toursOf($w) as $t) if (($t['ref'] ?? '') === $ref) return ['ok' => true, 'dup' => true, 'tid' => $t['tid'], 'stage' => $R['stage']];
        $now = time(); $tid = bin2hex(random_bytes(5)); $C = W($w);
        $row = ['t' => $C['T']['tour'], 'tid' => $tid, 'id' => $id, 'lead' => $id, 'date' => $date, 'time' => $time, 'who' => $who, 'note' => $note, 'by' => $by, 'at' => $now, 'auto' => 1];
        if ($ref !== '') $row['ref'] = $ref;
        $rows = [$row]; $to = forwardTo($w, (string) $R['stage'], $C['tourSt']); if ($to !== '') $rows[] = rowStage($w, $id, $to, $by, $now);
        commit($w, $rows);
        return ['ok' => true, 'tid' => $tid, 'stage' => recs($w)[$id]['stage']];
    });
}
/* a bounce (2026-11-18): the email to that address did not arrive. A touch (email, bounced) and nothing else: the stage, the owner and the
   follow-up stay, so the team sees the address is dead and finds another way in. */
function deskBounced(string $w, string $id, string $to, string $note = '', string $by = 'Peak email', string $ref = ''): array {
    W($w); $to = clean($to, 160); $note = clean($note, 400); $by = clean($by, 60) ?: 'Peak email'; $ref = clean($ref, 200);
    return withLock(function () use ($w, $id, $to, $note, $by, $ref) {
        sync($w, true); $R = recs($w)[$id] ?? null;
        if (!$R) return ['ok' => false, 'error' => 'No such lead.', 'code' => 404];
        if ($ref !== '') foreach ($R['touches'] as $t) if (($t['ref'] ?? '') === $ref) return ['ok' => true, 'dup' => true, 'k' => $t['k'], 'stage' => $R['stage']];
        $now = time(); $k = newKey();
        $touch = ['m' => 'email', 'out' => 'bounced', 'note' => 'The email' . ($to !== '' ? ' to ' . $to : '') . ' bounced: that address does not take mail' . ($note !== '' ? ' (' . $note . ')' : '') . '.', 'when' => $now, 'auto' => 1];
        if ($to !== '') $touch['to'] = $to; if ($ref !== '') $touch['ref'] = $ref;
        commit($w, [rowTouch($w, $id, $k, $touch, $by, $now)]);
        return ['ok' => true, 'k' => $k, 'stage' => recs($w)[$id]['stage']];
    });
}
/* the look-up after a company is added (2026-11-24; lookup.php explains): the queue, and the 5-minute run's kick */
const AUTO_BY = 'Looked up automatically';   /* who the card shows for what the look-up wrote; never counted as a person's work */
function lkQueue(string $w, string $id, string $why = 'added'): void {
    $fh = @fopen(DATA_DIR . '/lookup-queue.lock', 'c'); if (!$fh) return; flock($fh, LOCK_EX);
    try { $q = jread('lookup-queue.json', []); $k = $w . ':' . $id; $q[$k] = ['w' => $w, 'id' => $id, 'at' => time(), 'why' => $why, 'tries' => (int) ($q[$k]['tries'] ?? 0)]; jwrite('lookup-queue.json', $q); }
    finally { flock($fh, LOCK_UN); fclose($fh); }
}
/* done: off the queue (unless it was queued again while it ran); not done: one more try */
function lkUnqueue(string $k, int $at, bool $drop): void {
    $fh = @fopen(DATA_DIR . '/lookup-queue.lock', 'c'); if (!$fh) return; flock($fh, LOCK_EX);
    try {
        $q = jread('lookup-queue.json', []); if (!isset($q[$k])) return;
        if ((int) ($q[$k]['at'] ?? 0) !== $at) return;
        if ($drop) unset($q[$k]); else $q[$k]['tries'] = (int) ($q[$k]['tries'] ?? 0) + 1;
        jwrite('lookup-queue.json', $q);
    } finally { flock($fh, LOCK_UN); fclose($fh); }
}
/* the 5-minute run (alertsFlush): something queued and no look-up running, so start `php desk.php lookups` in the background */
function lkKick(): bool {
    if (!jread('lookup-queue.json', []) || getenv('DESK_LOOKUP_NOKICK')) return false;
    $lk = @fopen(DATA_DIR . '/lookup-run.lock', 'c'); if (!$lk) return false;
    if (!flock($lk, LOCK_EX | LOCK_NB)) { fclose($lk); return false; }
    flock($lk, LOCK_UN); fclose($lk);
    $desk = __DIR__ . '/desk.php'; if (!is_file($desk) || !function_exists('exec')) return false;
    @exec('DESK_DATA=' . escapeshellarg((string) DATA_DIR) . ' ' . escapeshellarg(deskPhp()) . ' ' . escapeshellarg($desk) . ' lookups 10 --quiet >> ' . escapeshellarg(DATA_DIR . '/lookup.log') . ' 2>&1 &');
    return true;
}
/* the automatic close after the deposit (2026-12-08, desk-auto.php): the 5-minute run starts `php desk.php autoclose` in the background every
   15 minutes from 7 am to 7 pm Colorado time while a proposal has the switch on and is not signed; $force (a deposit just recorded or seen
   paid) starts it now, any hour. Reads deals.json itself: the email sender's run has none of the deals code loaded. */
function acKick(bool $force = false): bool {
    if (in_array(PHP_SAPI, ['cli', 'cli-server'], true) && getenv('DESK_AUTOCLOSE_NOKICK')) return false;
    if (!$force) {
        $h = (int) date('G'); if ($h < 7 || $h >= 19) return false;
        $last = json_decode((string) @file_get_contents(DATA_DIR . '/autoclose-run.json'), true); if (is_array($last) && (int) ($last['at'] ?? 0) > time() - 840) return false;
        $all = json_decode((string) @file_get_contents(DATA_DIR . '/deals/deals.json'), true); $any = false;
        foreach ((array) ($all['deals'] ?? []) as $D) if ((!empty($D['auto']['on']) || !empty($D['ip'])) && empty($D['signed']) && empty($D['off']) && empty($D['auto']['sent']['agree'])) { $any = true; break; }   /* 13 Dec: and the new close's in-person step (desk-closeflow.php) */
        if (!$any) return false;
    }
    $lk = @fopen(DATA_DIR . '/autoclose-run.lock', 'c'); if (!$lk) return false;
    if (!flock($lk, LOCK_EX | LOCK_NB)) { fclose($lk); return false; }
    flock($lk, LOCK_UN); fclose($lk);
    $desk = __DIR__ . '/desk.php'; if (!is_file($desk) || !function_exists('exec')) return false;
    @exec('DESK_DATA=' . escapeshellarg((string) DATA_DIR) . ' ' . escapeshellarg(deskPhp()) . ' ' . escapeshellarg($desk) . ' autoclose --quiet >> ' . escapeshellarg(DATA_DIR . '/autoclose.log') . ' 2>&1 &');
    return true;
}
/* the Inbox and reply alerts (2026-11-20): the Peak email sender records Peak Partnerships' Inbox here; desk-inbox.php explains */
require_once __DIR__ . '/desk-inbox.php';
/* email to Peak's own people through Peak Partnerships (Microsoft Graph), queued and retried, never the Traverse mailbox (2026-12-10 .5) */
require_once __DIR__ . '/desk-staffmail.php';
