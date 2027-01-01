<?php
/* Hiring desk (phase 1, 2026-12-07): the shared code. Matthew Sharpe's own product; Surge gets user access under a licence.
 * SPEC: matthew/hiring-system/SPEC.md. This file is never opened on its own (404); hire.php, apply/index.php and intake-mail.php require it.
 *
 * Storage: one SQLite file, DATA_DIR/hire.sqlite, beside public_html (never served), plus append-only logs (audit.log: every change;
 * outbox.log: every message that would have gone out) and the resume files under DATA_DIR/files/<location>/. umask 0077: every folder
 * 0700, every file 0600. Nothing is ever deleted: Remove hides with a reason, Bring back undoes it.
 *
 * Nothing reaches an applicant in phase 1: queueMsg() writes the outbox (status held) and nothing reads it to send. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
umask(0077);
const HIRE_BUILD = '2027-01-01.1';
const IS_LOCAL = PHP_SAPI === 'cli-server' || PHP_SAPI === 'cli';
if (!defined('DATA_DIR')) {
    $d = getenv('HIRE_DATA');
    if (!$d) $d = dirname(__DIR__, 3) . '/hiring-data';   /* public_html/hire-xxx/api -> the site folder */
    define('DATA_DIR', rtrim($d, '/'));
}
/* the AI key lives outside public_html and outside the data folder; it does not exist in phase 1 */
function aiKeyFile(): string { $e = IS_LOCAL ? (string) getenv('HIRE_AI_KEY') : ''; return $e !== '' ? $e : dirname(DATA_DIR) . '/hiring-private/ai.key'; }

/* the statuses, in order */
const STATUSES = ['new' => 'New', 'processed' => 'Processed', 'contacting' => 'Contacting', 'react' => 'Reactivation', 'booked' => 'Booked', 'showed' => 'Showed',
    'noshow' => 'No-show', 'hold' => 'On hold', 'hired' => 'Brought on board', 'left' => 'Left', 'removed' => 'Removed'];
const OUTCOMES = ['noanswer' => 'No answer', 'lm1' => 'Left message 1', 'lm2' => 'Left message 2', 'lm3' => 'Left message 3', 'wrong' => 'Wrong number',
    'notint' => 'Not interested', 'booked' => 'Booked', 'callback' => 'Call back', 'link' => 'Sent booking link'];
/* the statuses the Call Hub calls (On hold waits for its date; Reactivation is back on the list) */
const ON_CALL_LIST = ['processed', 'contacting', 'noshow', 'react'];
/* who books from the self-booking page (addition 7) */
const SELF_BY = 'Applicant (self-booked)';
/* removal reasons that reactivation may bring back (addition 9); no other reason, ever */
const REACT_REASONS = ['Not interested', 'No response'];
const OPT_OUT_REASON = 'Asked not to be contacted';
const CONNECTED = ['notint', 'booked', 'callback'];
const TRIES = ['noanswer', 'lm1', 'lm2', 'lm3'];
const LEFT_MSG = ['lm1', 'lm2', 'lm3'];
const ROLES = ['admin', 'caller', 'interviewer'];
const CADENCE_STEPS = [
    ['label' => 'Open / New', 'day' => 0, 'outcome' => '', 'email' => 'outreach', 'text' => 'cad:open'],
    ['label' => 'Day 1', 'day' => 1, 'outcome' => 'lm1', 'email' => '', 'text' => 'cad:lm1'],
    ['label' => 'Day 2', 'day' => 2, 'outcome' => 'lm2', 'email' => 'lm2', 'text' => 'cad:lm2'],
    ['label' => 'Day 3', 'day' => 3, 'outcome' => 'lm3', 'email' => '', 'text' => 'cad:lm3'],
];

final class HireFail extends Exception {}
function fail(string $m, int $code = 400): never { throw new HireFail($m, $code); }

/* ---- storage ---- */
function ensureDir(string $d): void { if (!is_dir($d)) { if (!@mkdir($d, 0700, true) && !is_dir($d)) throw new RuntimeException('No data folder.'); } @chmod($d, 0700); }
/* ---- demo mode (7 Dec 2026; SPEC, Demo mode) ----
   Two stores with the same code: the real one (DATA_DIR: hire.sqlite, files/, mail/, audit.log, outbox.log) and the demo one (DATA_DIR/demo/:
   its own hire.sqlite, files/, mail/, logs), filled with made-up people by demo-seed.php. Which one a request uses is chosen here on the server,
   once, before any query: a signed-in session that switched Demo on has a marker file DATA_DIR/demo/sessions/<sha256 of the cookie>.json, and
   then every query, file and log of that request goes to the demo store; the real hire.sqlite is not opened at all. Self-booking links and
   calendar feeds made in demo carry "demo-" in their token and open only the demo store; real ones open only the real store. */
$GLOBALS['HIRE_MODE'] = 'real';
/* 17 Dec 2026 (Matthew, for Cai: "the blank version, the demo version, and then the export version"): the Demo switch became a version
   picker with four stores, each in its own folder with its own hire.sqlite, files and logs, chosen here on the server per request:
     real   DATA_DIR                 the real desk (untouched by the others)
     demo   DATA_DIR/demo/           made-up applicants (demo.php)
     blank  DATA_DIR/blank/          a fresh desk set up like a new customer would start: the Englewood setup (rounds, templates,
                                     settings) copied from the real desk's snapshot, no applicants (stores.php)
     ada    DATA_DIR/ada/            Cai's ADA / GoHighLevel export, imported and placed by its tags (stores.php)
   The marker for a session that picked a version other than the real one is DATA_DIR/demo/sessions/<sha256 of the cookie>.json (the
   folder Demo always used), now with "store" in it (no "store" = demo, as before). Only the owner and Cai (SANDBOX_FULL) may pick Blank
   or ADA export; Demo is for everyone signed in.
   isDemo() keeps its old meaning for the code that asks it, "not the real store" (no codes, DEMO- file names, the band); storeName()
   says which one. NOTHING SENDS from any store but the real one, whatever a setting says (mayReallySend(), queueMsg(), schedEmailOn()). */
const STORES = ['real' => 'Real desk', 'demo' => 'Demo', 'blank' => 'Blank', 'ada' => 'ADA export'];
const SANDBOX_FULL = ['careers@surgeftw.com'];   /* Cai's sign-in: Blank and ADA export besides the owner */
function storeName(): string { $m = (string) ($GLOBALS['HIRE_MODE'] ?? 'real'); return isset(STORES[$m]) ? $m : 'real'; }
function isDemo(): bool { return storeName() !== 'real'; }
function isReal(): bool { return storeName() === 'real'; }
function setMode(string $m): void { $GLOBALS['HIRE_MODE'] = isset(STORES[$m]) ? $m : 'real'; }
function demoDir(): string { return DATA_DIR . '/demo'; }
function storeDir(string $st): string { return $st === 'real' || !isset(STORES[$st]) ? DATA_DIR : DATA_DIR . '/' . $st; }
function dataDir(): string { return storeDir(storeName()); }
const DEMO_TOK = 'demo-';
/* a token from a link: "demo-…", "blank-…" or "ada-…" chooses that store (and is returned without the prefix); none = the real one */
function tokMode(string $t): string {
    foreach (['demo', 'blank', 'ada'] as $st) if (str_starts_with($t, $st . '-')) { setMode($st); return substr($t, strlen($st) + 1); }
    setMode('real'); return $t;
}
function tokPrefix(): string { return isReal() ? '' : storeName() . '-'; }
/* the name prefix of files made from a version other than the real one (reports, exports) */
function filePrefix(): string { return ['real' => '', 'demo' => 'DEMO-', 'blank' => 'BLANK-', 'ada' => 'ADA-EXPORT-'][storeName()]; }
/* the hard guard: true only for the real store, and even there phase 1 never sends (email.send is forced false, texting is phase 2).
   Any future sender must ask this first; the other stores can never send, whatever their settings say. */
function mayReallySend(): bool {
    if (!isReal()) return false;   /* Demo, Blank and ADA export: never, keyed on the store, not on any setting */
    return false;                  /* the real store, phase 1: nothing sends yet either */
}
/* the band across every screen of a version other than the real one */
const STORE_BANDS = ['demo' => 'Demo: made-up data. Nothing here is real.',
    'blank' => 'Blank version: a fresh desk set up like a new office would start. Nothing here sends.',
    'ada' => 'ADA export: a copy of the ADA contacts, for comparing. Nothing here ever sends or contacts anyone.'];
function storeBand(): string { return STORE_BANDS[storeName()] ?? ''; }
function storeBandHtml(): string { return isReal() ? '' : '<div class="demoband" role="note">' . htmlspecialchars(storeBand()) . '</div>'; }
/* who may pick Blank and ADA export (checked on the server): the owner and Cai */
function mayPickStore(array $me, string $st): bool {
    if ($st === 'real' || $st === 'demo') return true;
    if (!isset(STORES[$st])) return false;
    return !empty($me['owner']) || in_array(strtolower((string) ($me['email'] ?? '')), SANDBOX_FULL, true);
}
const DEMO_SES_DAYS = 60;
function demoSesFile(string $tok): string { return demoDir() . '/sessions/' . hash('sha256', $tok) . '.json'; }
/* the version marker for this cookie, if one is picked (and not stale); refreshes its "seen" at most hourly. Its "store": demo (default),
   blank or ada */
function demoSession(string $tok): ?array {
    if ($tok === '' || !preg_match('/^[a-f0-9]{48}$/', $tok)) return null;
    $f = demoSesFile($tok); if (!is_file($f)) return null;
    $m = json_decode((string) @file_get_contents($f), true); $now = time();
    if (!is_array($m) || ($m['email'] ?? '') === '' || (int) ($m['seen'] ?? 0) < $now - DEMO_SES_DAYS * 86400) { @unlink($f); return null; }
    $m['store'] = in_array($m['store'] ?? 'demo', ['demo', 'blank', 'ada'], true) ? ($m['store'] ?? 'demo') : 'demo';
    if ($m['store'] !== 'demo' && !mayPickStore($m, $m['store'])) { @unlink($f); return null; }   /* belt and braces: the marker is checked again */
    if ((int) $m['seen'] < $now - 3600) { $m['seen'] = $now; @file_put_contents($f, jenc($m), LOCK_EX); }
    return $m;
}
function demoSessionSave(string $tok, array $m): void { ensureDir(demoDir()); ensureDir(demoDir() . '/sessions'); $f = demoSesFile($tok); file_put_contents($f, jenc($m), LOCK_EX); @chmod($f, 0600); }
function demoSessionDrop(string $tok): void { @unlink(demoSesFile($tok)); }
/* a person's version markers go when their real sign-in is reset (new code, owner set again) */
function demoSessionsDropFor(string $email): void {
    foreach (glob(demoDir() . '/sessions/*.json') ?: [] as $f) { $m = json_decode((string) @file_get_contents($f), true); if (is_array($m) && strcasecmp((string) ($m['email'] ?? ''), $email) === 0) @unlink($f); }
}
/* for the web pages: the store this request uses, from the session cookie (null = real) */
function modeFromCookie(): ?array { $m = demoSession((string) ($_COOKIE['hiredesk'] ?? '')); setMode($m ? $m['store'] : 'real'); return $m; }
$GLOBALS['HIRE_DB'] = [];
function db(): PDO {
    $f = dataDir() . '/hire.sqlite';
    if (isset($GLOBALS['HIRE_DB'][$f])) return $GLOBALS['HIRE_DB'][$f];
    ensureDir(dataDir());
    $p = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_TIMEOUT => 15]);
    $p->exec('PRAGMA busy_timeout = 15000'); $p->exec('PRAGMA journal_mode = WAL'); $p->exec('PRAGMA synchronous = NORMAL');
    $GLOBALS['HIRE_DB'][$f] = $p;
    schema($p); migrate($p); @chmod($f, 0600);
    return $p;
}
function schema(PDO $p): void {
    $p->exec(<<<SQL
CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, code_hash TEXT NOT NULL DEFAULT '', owner INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS roles (person_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, role TEXT NOT NULL, PRIMARY KEY (person_id, loc_id, role));
CREATE TABLE IF NOT EXISTS sessions (tok TEXT PRIMARY KEY, person_id INTEGER NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tries (k TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS tries_k ON tries (k, at);
CREATE TABLE IF NOT EXISTS locations (id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, settings TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rounds (id INTEGER PRIMARY KEY, loc_id INTEGER NOT NULL, name TEXT NOT NULL, pos INTEGER NOT NULL, cfg TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS applicants (id INTEGER PRIMARY KEY, loc_id INTEGER NOT NULL, name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
  job TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', source_detail TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', zip TEXT NOT NULL DEFAULT '',
  applied_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new', round_id INTEGER, owner TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', next_at INTEGER,
  tries INTEGER NOT NULL DEFAULT 0, removed_reason TEXT NOT NULL DEFAULT '', prev_status TEXT NOT NULL DEFAULT '', processed_at INTEGER, booked_by TEXT NOT NULL DEFAULT '',
  hired_at INTEGER, left_at INTEGER, left_reason TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS app_loc ON applicants (loc_id, status);
CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY, app_id INTEGER, loc_id INTEGER NOT NULL, name TEXT NOT NULL, stored TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS hist_app ON history (app_id);
CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, outcome TEXT NOT NULL, note TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS calls_loc ON calls (loc_id, at);
CREATE TABLE IF NOT EXISTS interviews (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, round_id INTEGER NOT NULL, start INTEGER NOT NULL, len INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'booked', confirmed INTEGER NOT NULL DEFAULT 0, booked_by TEXT NOT NULL, booked_at INTEGER NOT NULL, marked_by TEXT NOT NULL DEFAULT '', marked_at INTEGER, note TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS iv_slot ON interviews (round_id, start, status);
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, trig TEXT NOT NULL, channel TEXT NOT NULL,
  dest TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, due_at INTEGER NOT NULL, status TEXT NOT NULL, iv_id INTEGER);
CREATE TABLE IF NOT EXISTS templates (loc_id INTEGER NOT NULL, tkey TEXT NOT NULL, name TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '', text_on INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (loc_id, tkey));
CREATE TABLE IF NOT EXISTS spend (loc_id INTEGER NOT NULL, month TEXT NOT NULL, source TEXT NOT NULL, amount REAL NOT NULL, PRIMARY KEY (loc_id, month, source));
CREATE TABLE IF NOT EXISTS mailin (id INTEGER PRIMARY KEY, loc_id INTEGER NOT NULL, at INTEGER NOT NULL, by TEXT NOT NULL, raw TEXT NOT NULL, parsed TEXT NOT NULL, status TEXT NOT NULL, app_id INTEGER);
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rbatches (id INTEGER PRIMARY KEY, loc_id INTEGER NOT NULL, name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '', by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rqueue (id INTEGER PRIMARY KEY, batch_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, file_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', readst TEXT NOT NULL DEFAULT 'wait', claim INTEGER,
  first TEXT NOT NULL DEFAULT '', last TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', zip TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '', rating INTEGER, notes TEXT NOT NULL DEFAULT '', send_email INTEGER NOT NULL DEFAULT 1, send_text INTEGER NOT NULL DEFAULT 0,
  removed_reason TEXT NOT NULL DEFAULT '', removed_note TEXT NOT NULL DEFAULT '', removed_by TEXT NOT NULL DEFAULT '', removed_at INTEGER, app_id INTEGER, saved_by TEXT NOT NULL DEFAULT '', saved_at INTEGER,
  read_at INTEGER, by TEXT NOT NULL, at INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rq_loc ON rqueue (loc_id, status, batch_id);
CREATE INDEX IF NOT EXISTS rq_read ON rqueue (readst);
CREATE TABLE IF NOT EXISTS qlinks (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, round_id INTEGER NOT NULL DEFAULT 0, tok_hash TEXT NOT NULL UNIQUE, by TEXT NOT NULL, at INTEGER NOT NULL, expires INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS ql_app ON qlinks (app_id);
CREATE TABLE IF NOT EXISTS qanswers (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, round_id INTEGER NOT NULL DEFAULT 0, questions TEXT NOT NULL, answers TEXT NOT NULL, at INTEGER NOT NULL, updated INTEGER NOT NULL, versions INTEGER NOT NULL DEFAULT 1, UNIQUE (app_id, round_id));
CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, app_id INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS al_p ON alerts (person_id, seen);
CREATE TABLE IF NOT EXISTS schedules (id INTEGER PRIMARY KEY, loc_id INTEGER NOT NULL, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, cfg TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, updated INTEGER NOT NULL, last_day TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS schedruns (id INTEGER PRIMARY KEY, sched_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, at INTEGER NOT NULL, day TEXT NOT NULL, mode TEXT NOT NULL, n INTEGER NOT NULL, items TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sr_s ON schedruns (sched_id, id);
CREATE TABLE IF NOT EXISTS inbox (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, at INTEGER NOT NULL, channel TEXT NOT NULL, from_addr TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', src TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS ib_app ON inbox (app_id, at);
CREATE INDEX IF NOT EXISTS ob_app ON outbox (app_id);
SQL);
}
/* the additions of 7 Dec 2026 (SPEC, Additions): columns added, nothing dropped or rewritten; settings already saved stay as they are
   (new keys come from locDefaults() when read); new templates go in with INSERT OR IGNORE so edited ones stay. Runs once per version.
   Version 3 (9 Dec 2026): the resume batches' two tables (made in schema(), CREATE IF NOT EXISTS) and the "First outreach" template.
   Version 4 (9 Dec 2026): the questionnaire's three tables (qlinks, qanswers, alerts; schema()) and the "Round 3 questionnaire" template.
   Version 5 (10 Dec 2026, Cai): "Training" is "Orientation" (rounds renamed; interviews keep their round by id, so nothing else moves), a
   Final round between the 2nd interview and Orientation where a location has none, the booked / reminder templates named after their
   rounds again, and the message scheduler's two tables (schedules, schedruns; schema()).
   Version 6 (11 Dec 2026, Cai): each template's text has its own on/off (templates.text_on, 1 = on). Day 2's text (cad:lm2) is off and its
   placeholder wording is gone ("Day 2 doesn't have a text"); a Day 2 text she has written herself is kept, only switched off.
   Version 7 (11 Dec 2026, Cai): the hold note on the applicant (hold_note, hold_note_at, hold_note_by), shown when they come off hold;
   filled from each one's latest "on hold" history entry, so notes written before stay with them.
   Version 8 (17 Dec 2026, Cai): applicants.tags (the tags a person came with, e.g. from the ADA export: kept as they were, shown and
   searched); interviews.format (the interview's format picked with its confirmation email: '' = in person, 'virtual', 'phone').
   Version 9 (28 Dec 2026, Cai round 10): the inbox table (schema(): emails and texts FROM an applicant, for their Conversation thread).
   Nothing writes it in the real desk yet (no mailbox is connected and texting is phase 2); the demo seed fills it with made-up replies.
   Version 10 (1 Jan 2027, Cai: the QR check-in; checkin-lib.php): interviews.arrived_at / arrived_via (when and how the candidate checked
   in; staff still mark showed themselves), alerts.iv_id (the interview an alert is about, for its one-tap "Mark showed") and alerts.ref
   (a walk-in alert's typed phone or email, for staff to find them). */
const SCHEMA_V = 10;
function migrate(PDO $p): void {
    $ver = fn() => (int) json_decode((string) ($p->query("SELECT v FROM kv WHERE k = 'schema.v'")->fetchColumn() ?: '0'));
    if ($ver() >= SCHEMA_V) return;
    $p->exec('BEGIN IMMEDIATE');
    try {
        if ($ver() >= SCHEMA_V) { $p->exec('COMMIT'); return; }
        $add = function (string $t, array $cols) use ($p) {
            $have = array_column($p->query("PRAGMA table_info($t)")->fetchAll(), 'name');
            foreach ($cols as $c => $def) if (!in_array($c, $have, true)) $p->exec("ALTER TABLE $t ADD COLUMN $c $def");
        };
        $add('applicants', ['rating' => 'INTEGER', 'qnote' => "TEXT NOT NULL DEFAULT ''", 'hold_until' => 'INTEGER', 'vetted_by' => "TEXT NOT NULL DEFAULT ''",
            'hire_role' => "TEXT NOT NULL DEFAULT ''", 'start_date' => "TEXT NOT NULL DEFAULT ''", 'onboard_by' => "TEXT NOT NULL DEFAULT ''",
            'no_email' => 'INTEGER NOT NULL DEFAULT 0', 'opted_out' => 'INTEGER NOT NULL DEFAULT 0', 'react_at' => 'INTEGER', 'react_n' => 'INTEGER NOT NULL DEFAULT 0']);
        $add('interviews', ['done_by' => "TEXT NOT NULL DEFAULT ''", 'self' => 'INTEGER NOT NULL DEFAULT 0', 'uid' => "TEXT NOT NULL DEFAULT ''", 'seq' => 'INTEGER NOT NULL DEFAULT 0']);
        $add('outbox', ['attach_name' => "TEXT NOT NULL DEFAULT ''", 'attach' => "TEXT NOT NULL DEFAULT ''"]);
        $add('people', ['feed_hash' => "TEXT NOT NULL DEFAULT ''", 'feed_at' => 'INTEGER']);
        $add('templates', ['text_on' => 'INTEGER NOT NULL DEFAULT 1']);
        $add('applicants', ['hold_note' => "TEXT NOT NULL DEFAULT ''", 'hold_note_at' => 'INTEGER', 'hold_note_by' => "TEXT NOT NULL DEFAULT ''"]);
        $add('applicants', ['tags' => "TEXT NOT NULL DEFAULT ''"]);
        $add('interviews', ['format' => "TEXT NOT NULL DEFAULT ''"]);
        $add('interviews', ['arrived_at' => 'INTEGER', 'arrived_via' => "TEXT NOT NULL DEFAULT ''"]);
        $add('alerts', ['iv_id' => 'INTEGER', 'ref' => "TEXT NOT NULL DEFAULT ''"]);
        $p->exec("CREATE TABLE IF NOT EXISTS booklinks (id INTEGER PRIMARY KEY, app_id INTEGER NOT NULL, loc_id INTEGER NOT NULL, round_id INTEGER NOT NULL, tok_hash TEXT NOT NULL UNIQUE,
            by TEXT NOT NULL, at INTEGER NOT NULL, expires INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0, revoked INTEGER NOT NULL DEFAULT 0)");
        $p->exec('CREATE INDEX IF NOT EXISTS bl_app ON booklinks (app_id)');
        $p->exec("UPDATE applicants SET opted_out = 1 WHERE removed_reason = " . $p->quote(OPT_OUT_REASON) . " OR id IN (SELECT app_id FROM history WHERE kind = 'removed' AND data LIKE " . $p->quote('%' . OPT_OUT_REASON . '%') . ")");
        foreach ($p->query('SELECT id FROM locations')->fetchAll() as $l) { roundsV5($p, (int) $l['id']); tplDefaults((int) $l['id']); tplNamesFromRounds((int) $l['id']); }
        if ($ver() < 7) foreach ($p->query("SELECT DISTINCT app_id FROM history WHERE kind = 'on hold'")->fetchAll() as $h) holdNoteSync((int) $h['app_id']);
        if ($ver() < 6) $p->exec("UPDATE templates SET text_on = 0, text = CASE WHEN text LIKE 'CAI TO WRITE%' THEN '' ELSE text END, name = REPLACE(name, ' (Cai to write)', '') WHERE tkey = 'cad:lm2'");
        $p->exec("INSERT INTO kv (k, v) VALUES ('schema.v', '" . SCHEMA_V . "') ON CONFLICT (k) DO UPDATE SET v = excluded.v");
        $p->exec('COMMIT');
    } catch (Throwable $e) { $p->exec('ROLLBACK'); throw $e; }
}
function q(string $sql, array $args = []): PDOStatement { $s = db()->prepare($sql); $s->execute($args); return $s; }
function one(string $sql, array $args = []): ?array { $r = q($sql, $args)->fetch(); return $r === false ? null : $r; }
function all(string $sql, array $args = []): array { return q($sql, $args)->fetchAll(); }
function val(string $sql, array $args = []) { $r = q($sql, $args)->fetchColumn(); return $r === false ? null : $r; }
/* one writer at a time: BEGIN IMMEDIATE takes SQLite's write lock up front, so two bookings of the last seat cannot both pass the count */
function tx(callable $fn) {
    static $depth = 0;
    if ($depth > 0) return $fn();
    $depth++; db()->exec('BEGIN IMMEDIATE');
    try { $r = $fn(); db()->exec('COMMIT'); return $r; }
    catch (Throwable $e) { db()->exec('ROLLBACK'); throw $e; }
    finally { $depth--; }
}
function kvGet(string $k, $def = null) { $v = val('SELECT v FROM kv WHERE k = ?', [$k]); return $v === null ? $def : json_decode((string) $v, true); }
function kvSet(string $k, $v): void { q('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', [$k, json_encode($v)]); }
function jenc($v): string { return json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); }
function logLine(string $file, array $row): void { ensureDir(dataDir()); file_put_contents(dataDir() . '/' . $file, jenc($row) . "\n", FILE_APPEND | LOCK_EX); }

/* ---- small helpers ---- */
function clean($v, int $max = 200): string { $t = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', ' ', (string) $v) ?? ''); return mb_substr($t, 0, $max); }
function oneLine($v, int $max = 200): string { return clean(preg_replace('/\s+/u', ' ', (string) $v), $max); }
function normPhone(string $p): string {
    $p = trim($p); if ($p === '') return '';
    $plus = str_starts_with($p, '+'); $d = preg_replace('/\D/', '', $p) ?? '';
    if (!$plus && strlen($d) === 10) return '+1' . $d;
    if (!$plus && strlen($d) === 11 && $d[0] === '1') return '+' . $d;
    if ($plus && strlen($d) >= 8 && strlen($d) <= 15) return '+' . $d;
    return '';
}
function normEmail(string $e): string { $e = strtolower(trim($e)); return filter_var($e, FILTER_VALIDATE_EMAIL) ? mb_substr($e, 0, 200) : ''; }
function showPhone(string $e164): string { return preg_match('/^\+1(\d{3})(\d{3})(\d{4})$/', $e164, $m) ? "($m[1]) $m[2]-$m[3]" : $e164; }
function firstName(string $n): string { $p = preg_split('/\s+/', trim($n)); return $p[0] ?? ''; }
function normName(string $n): string { return strtolower(preg_replace('/[^a-z0-9]/i', '', $n) ?? ''); }

/* ---- locations ---- */
function locDefaults(): array {
    return [
        'address' => '', 'zip' => '', 'tz' => 'America/Denver', 'phone' => '', 'intakeAddress' => '',
        'jobs' => ['Sales representative'],
        /* Matthew, 7 Dec: Indeed, Facebook ads, ZipRecruiter, Instagram ads, then the rest */
        'sources' => ['Indeed', 'Facebook ads', 'ZipRecruiter', 'Instagram ads', 'Apply page', 'Referral', 'Walk-in', 'Import', 'Other'],
        'removal' => ['Not a fit', 'No response', 'Wrong number', 'Not interested', 'Duplicate', 'Asked not to be contacted', 'Other'],
        'followup' => ['noanswer' => 1, 'lm1' => 1, 'lm2' => 2, 'lm3' => 2, 'maxTries' => 4, 'link' => 2],
        'dup' => ['days' => 90, 'phone' => true, 'email' => true, 'namejob' => true],
        'reminders' => ['dayBefore' => '18:00', 'hoursBefore' => 2],
        'apply' => [
            'open' => false,   /* 12 Dec 2026 (access review): closed until Matthew says go (SPEC: not live until his go); an admin opens it per location */
            'title' => 'Apply to {location}',
            'intro' => 'Fill this in and someone from the office will reach out.',
            'consent' => 'By sending this, you agree that {location} may call, text or email you about your application. Message and data rates may apply. Reply STOP to any text to opt out.',
            'thanks' => 'Thanks. Your application is in, and someone from the office will be in touch.',
        ],
        'csvmap' => [],
        'email' => ['send' => false],
        /* the additions of 7 Dec 2026 (SPEC, Additions); our own draft defaults, all editable in Admin */
        'quickNotes' => ['Good on the phone', 'Has a car', 'Evenings only', 'Call after 5 pm', 'Asked for a text'],
        'stagnantDays' => 7,
        'hireRoles' => ['Field sales', 'Team lead', 'Office'],
        'bookLinkDays' => 7,
        'reactivate' => ['on' => false, 'days' => 30],
        'missedCall' => ['on' => false],
        'calendarEmail' => '',
        /* 9 Dec 2026: parking and how to find the office, for messages ({directions}) */
        'directions' => '',
        /* 9 Dec 2026: the call-list sequence (Cai). Off by default; on for Surge – Englewood (surge-templates.php). Each step: its label,
           its day (0 = the day they come in; 1 = the next work day, …), the call outcome that marks it (none for the first), and the
           template for its email and for its text ('' = none). workdays: ISO days counted (1 = Monday … 7 = Sunday). After the last step
           with no reply they go On hold and come back by themselves after reactDays, with the Reactivation template (0 = never). */
        'cadence' => ['on' => false, 'workdays' => [1, 2, 3, 4, 5], 'reactDays' => 90, 'steps' => CADENCE_STEPS],
        /* 9 Dec 2026: the round questionnaire (questionnaire.php). autoRound: the round id that sends it when someone is booked (0 = by hand only) */
        'questionnaire' => ['autoRound' => 0, 'days' => 7, 'questions' => []],
        /* 17 Dec 2026 (Cai): "for the rest of the week we have to do virtual": the booking panel starts on this format until this date */
        'formatFor' => ['format' => '', 'until' => ''],
        /* 28 Dec 2026 (Cai, round 10): the first round's self-booking link only offers times at least noticeHours from now, on the next
           openDays open days (a day with a free time: closed days, days with no slots and full days don't count). Her ADA
           numbers, 3 and 3. openDays 0 = no day limit (the next three weeks, as before). Staff booking is not limited by it. */
        'selfBook' => ['noticeHours' => 3, 'openDays' => 3],   /* a day counts when it has a time with a seat left (selfSlots) */
    ];
}
function locSettings(array $loc): array {
    $s = json_decode((string) $loc['settings'], true) ?: [];
    $d = locDefaults();
    foreach ($d as $k => $v) if (!array_key_exists($k, $s)) $s[$k] = $v; elseif (is_array($v) && !array_is_list($v) && is_array($s[$k])) $s[$k] += $v;
    $s['email']['send'] = false;   /* phase 1: nothing sends, whatever is stored */
    return $s;
}
function loc(int $id): array { $l = one('SELECT * FROM locations WHERE id = ?', [$id]); if (!$l) fail('No such location.', 404); return $l; }
function tzOf(array $loc): DateTimeZone { try { return new DateTimeZone(locSettings($loc)['tz'] ?: 'America/Denver'); } catch (Throwable) { return new DateTimeZone('America/Denver'); } }
function slugify(string $s): string { $s = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT', $s) ?: $s) ?? '', '-')); return $s !== '' ? substr($s, 0, 40) : 'location'; }
/* 10 Dec 2026 (Cai): a third, Final round before Orientation (was "Training") */
const ROUND_DEFAULTS = ['1st interview', '2nd interview', 'Final round', 'Orientation', 'First day'];
/* the v5 change for one location (migrate): Training becomes Orientation ("Orientation and Training" too), and a Final round goes in
   before Orientation when the location has a 2nd round and no final / 3rd one. Interviews point at rounds by id, so every booking,
   history line and report keeps working. Returns what changed (kept in kv rounds.v5.<location>). */
function roundsV5(PDO $p, int $locId): array {
    $rs = $p->query('SELECT * FROM rounds WHERE loc_id = ' . $locId . ' ORDER BY pos, id')->fetchAll(); $done = [];
    foreach ($rs as &$r) {
        if (!preg_match('/\btraining\b/i', $r['name'])) continue;
        $new = preg_match('/orientation/i', $r['name']) ? 'Orientation' : trim(preg_replace('/\btraining\b/i', 'Orientation', $r['name']));
        $st = $p->prepare('UPDATE rounds SET name = ? WHERE id = ?'); $st->execute([$new, $r['id']]); $done[] = $r['name'] . ' -> ' . $new; $r['name'] = $new;
    } unset($r);
    $hasFinal = (bool) array_filter($rs, fn($r) => preg_match('/final|3rd|third/i', $r['name']));
    $second = null; $orient = null; foreach ($rs as $i => $r) { if ($second === null && preg_match('/2nd|second/i', $r['name'])) $second = $i; if ($orient === null && preg_match('/orientation/i', $r['name'])) $orient = $i; }
    if (!$hasFinal && $second !== null && $orient !== null && $orient > $second) {
        $pos = (int) $rs[$orient]['pos'];
        $p->exec('UPDATE rounds SET pos = pos + 1 WHERE loc_id = ' . $locId . ' AND pos >= ' . $pos);
        $st = $p->prepare('INSERT INTO rounds (loc_id, name, pos, cfg, active) VALUES (?, ?, ?, ?, 1)'); $st->execute([$locId, 'Final round', $pos, jenc(['slots' => [], 'who' => '', 'where' => '', 'closed' => []])]);
        $done[] = 'Final round added before ' . $rs[$orient]['name'];
    }
    if ($done) { $st = $p->prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v'); $st->execute(['rounds.v5.' . $locId, json_encode(['at' => time(), 'changed' => $done])]); }
    return $done;
}
/* the booked / reminder templates' names follow their round's name (names only; the words an admin wrote stay) */
function tplNamesFromRounds(int $locId): void {
    foreach (rounds($locId, true) as $r) foreach (['booked' => 'Booked: ', 'reminder' => 'Reminder: '] as $k => $pre)
        q("UPDATE templates SET name = ? WHERE loc_id = ? AND tkey = ? AND name LIKE ?", [$pre . $r['name'], $locId, $k . ':' . $r['id'], $pre . '%']);
}
/* oneoff (28 Dec 2026, Cai round 10): one-off hours for single dates, {"YYYY-MM-DD": [{start, len, cap}, ...]}: on that date the round's
   weekly slots are replaced by these times. A closed day stays closed. */
function roundCfg(array $r): array { $c = json_decode((string) $r['cfg'], true) ?: []; $c += ['slots' => [], 'who' => '', 'where' => '', 'closed' => [], 'oneoff' => []]; if (!is_array($c['oneoff']) || array_is_list($c['oneoff']) && $c['oneoff'] !== []) $c['oneoff'] = []; if ($c['oneoff'] === []) $c['oneoff'] = new stdClass(); return $c; }
/* the one-off hours as an array (roundCfg gives an object when empty, so it reads as {} in JSON) */
function oneoffOf(array $cfg): array { return (array) $cfg['oneoff']; }
function rounds(int $locId, bool $all = false): array { return all('SELECT * FROM rounds WHERE loc_id = ?' . ($all ? '' : ' AND active = 1') . ' ORDER BY pos, id', [$locId]); }
function locCreate(string $name, array $settings, string $by): int {
    return tx(function () use ($name, $settings, $by) {
        $slug = slugify($name); $n = 2; $base = $slug;
        while (val('SELECT 1 FROM locations WHERE slug = ?', [$slug])) $slug = $base . '-' . $n++;
        q('INSERT INTO locations (slug, name, settings, at) VALUES (?, ?, ?, ?)', [$slug, $name, jenc($settings + locDefaults()), time()]);
        $id = (int) db()->lastInsertId();
        foreach (ROUND_DEFAULTS as $i => $rn) q('INSERT INTO rounds (loc_id, name, pos, cfg) VALUES (?, ?, ?, ?)', [$id, $rn, $i, jenc(['slots' => [], 'who' => '', 'where' => '', 'closed' => []])]);
        /* 10 Dec (Cai): the questionnaire goes with the Final round's booking (once the location has questions) */
        $fin = val("SELECT id FROM rounds WHERE loc_id = ? AND name = 'Final round'", [$id]);
        if ($fin) { $s = json_decode((string) val('SELECT settings FROM locations WHERE id = ?', [$id]), true); $s['questionnaire'] = ['autoRound' => (int) $fin] + ($s['questionnaire'] ?? []) + locDefaults()['questionnaire']; q('UPDATE locations SET settings = ? WHERE id = ?', [jenc($s), $id]); }
        tplDefaults($id);
        logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'location', 'loc' => $id, 'name' => $name]);
        return $id;
    });
}

/* 1 Jan 2027 (Matthew via Cai: Colorado Springs is a second Surge office): a new location set up like an existing one. Made through
   locCreate() (slug, default rounds, default templates), then given the source's current setup: its rounds (names, order, on/off; the
   weekly slot times, one-off hours and closed days are NOT copied: each office sets its own), its templates as they stand now (round keys
   mapped to the new rounds; $replace applied to subject, body and text, e.g. the office's own address), its settings (jobs, sources,
   follow-up rules, reminders, quick notes, the call-list sequence, the self-booking window, the questionnaire with its round mapped), but
   never its address, ZIP, directions, intake or calendar address, CSV mapping or "interviews for a while"; the apply page stays closed.
   No applicants, no schedules, no people: $team names who gets roles there. Its own check-in link is made. Returns what was done. */
function locCopy(int $fromId, string $name, array $over, array $replace, array $team, string $by, bool $dry = false): array {
    $src = loc($fromId); $S = json_decode((string) $src['settings'], true) ?: [];
    $rep = fn(string $t) => $replace ? strtr($t, $replace) : $t;
    $tpls = all('SELECT * FROM templates WHERE loc_id = ? ORDER BY tkey', [$fromId]); $hits = [];
    foreach ($tpls as $t) foreach ($replace as $a => $b2) if (str_contains($t['subject'] . $t['body'] . $t['text'], (string) $a)) $hits[$t['tkey']][] = $a;
    $left = [];   /* words of the old office still in a template after the replacing (for a person to look at) */
    foreach ($tpls as $t) foreach ((array) ($over['_watch'] ?? []) as $w) if (stripos($rep($t['subject'] . "\n" . $t['body'] . "\n" . $t['text']), (string) $w) !== false) $left[$t['tkey']][] = $w;
    $qs = (array) ($S['questionnaire']['questions'] ?? []); $qHits = 0; foreach ($qs as $q) foreach ($replace as $a => $b2) if (str_contains((string) ($q['text'] ?? ''), (string) $a)) $qHits++;
    $plan = ['from' => $src['slug'], 'rounds' => array_map(fn($r) => $r['name'] . ((int) $r['active'] ? '' : ' (off)'), rounds($fromId, true)), 'templates' => count($tpls), 'replacedIn' => $hits, 'stillMentions' => $left, 'questions' => count($qs), 'questionsReplaced' => $qHits];
    if ($dry) return $plan + ['dry' => true];
    return tx(function () use ($fromId, $name, $over, $replace, $team, $by, $S, $tpls, $rep, $plan) {
        $tz = (string) ($over['tz'] ?? $S['tz'] ?? 'America/Denver');
        $id = locCreate($name, ['tz' => $tz], $by);
        $mine = rounds($id, true); $theirs = rounds($fromId, true); $map = [];
        foreach ($theirs as $i => $r) {
            $c = json_decode((string) $r['cfg'], true) ?: []; $c['slots'] = []; $c['oneoff'] = new stdClass(); $c['closed'] = [];
            if (isset($mine[$i])) { q('UPDATE rounds SET name = ?, pos = ?, active = ?, cfg = ? WHERE id = ?', [$r['name'], $r['pos'], $r['active'], jenc($c), $mine[$i]['id']]); $map[(int) $r['id']] = (int) $mine[$i]['id']; }
            else { q('INSERT INTO rounds (loc_id, name, pos, cfg, active) VALUES (?,?,?,?,?)', [$id, $r['name'], $r['pos'], jenc($c), $r['active']]); $map[(int) $r['id']] = (int) db()->lastInsertId(); }
        }
        foreach (array_slice($mine, count($theirs)) as $r) q('UPDATE rounds SET active = 0 WHERE id = ?', [$r['id']]);   /* never deleted */
        q('DELETE FROM templates WHERE loc_id = ?', [$id]);
        foreach ($tpls as $t) {
            $k = preg_replace_callback('/^(booked|reminder):(\d+)/', fn($m) => $m[1] . ':' . ($map[(int) $m[2]] ?? $m[2]), (string) $t['tkey']);
            q('INSERT INTO templates (loc_id, tkey, name, subject, body, text, text_on) VALUES (?,?,?,?,?,?,?)', [$id, $k, $t['name'], $rep((string) $t['subject']), $rep((string) $t['body']), $rep((string) $t['text']), $t['text_on']]);
        }
        tplDefaults($id);   /* anything the source lacks */
        $N = $S;
        foreach (['address', 'zip', 'directions', 'intakeAddress', 'calendarEmail'] as $k) $N[$k] = '';
        $N['csvmap'] = []; $N['formatFor'] = ['format' => '', 'until' => '']; $N['tz'] = $tz;
        $N['apply'] = ($S['apply'] ?? []) + locDefaults()['apply']; $N['apply']['open'] = false;
        if (isset($N['questionnaire'])) { $qq = $N['questionnaire']; $qq['autoRound'] = $map[(int) ($qq['autoRound'] ?? 0)] ?? 0;
            $qq['questions'] = array_map(fn($x) => isset($x['text']) ? ['text' => $rep((string) $x['text'])] + $x : $x, (array) ($qq['questions'] ?? [])); $N['questionnaire'] = $qq; }
        foreach ($over as $k => $v) if ($k !== '_watch' && $k !== 'tz') $N[$k] = $v;
        q('UPDATE locations SET settings = ? WHERE id = ?', [jenc($N), $id]);
        foreach (['surge.cadence.', 'surge.questionnaire.'] as $kk) if (kvGet($kk . $fromId, null) !== null) kvSet($kk . $id, time());   /* Cai's setup is already on it: surgetemplates won't redo it */
        $tm = [];
        foreach ($team as $email => $roles) { $p = one('SELECT * FROM people WHERE email = ? AND active = 1', [normEmail((string) $email)]); if (!$p) fail('No active person with ' . $email . ' on the desk.');
            foreach (array_intersect((array) $roles, ROLES) as $r) q('INSERT OR IGNORE INTO roles (person_id, loc_id, role) VALUES (?, ?, ?)', [$p['id'], $id, $r]); $tm[] = $p['name'] . ': ' . implode(', ', array_intersect((array) $roles, ROLES)); }
        $l = loc($id); ciGet($l, $by);
        logLine('audit.log', ['at' => time(), 'by' => $by, 'kind' => 'location copied', 'loc' => $id, 'from' => $fromId, 'name' => $name]);
        return $plan + ['id' => $id, 'slug' => $l['slug'], 'roundMap' => $map, 'team' => $tm, 'rounds now' => array_column(rounds($id, true), 'name')];
    });
}
/* ---- templates ---- */
function tplDefaultList(int $locId): array {
    $sign = "\n\nThanks,\n{location}";
    $T = [
        'lm1' => ['Left message 1', 'We tried to reach you', "Hi {first_name},\n\nThis is {caller_first_name} from {location}. I just tried calling about your application for {job}. Call or text us back at {phone} when you have a minute.", "Hi {first_name}, this is {caller_first_name} from {location} about your {job} application. Call us back at {phone} when you can."],
        'lm2' => ['Left message 2', 'Still hoping to talk', "Hi {first_name},\n\nWe tried you again about the {job} role. If you're still interested, call or text {phone} and we'll find a time.", "Hi {first_name}, {location} again about the {job} role. Still interested? Call or text {phone}."],
        'noshow' => ['No-show', 'We missed you today', "Hi {first_name},\n\nWe had you down for {round} on {date} at {time} and missed you. If you'd still like to come in, call or text {phone} and we'll set a new time.", "Hi {first_name}, we missed you at {round} today. Call or text {phone} to pick a new time."],
        'rescheduled' => ['Rescheduled', 'Your new time', "Hi {first_name},\n\nYou're now set for {round} on {date} at {time}.\n\nWhere: {office_address}", "Hi {first_name}, you're now set for {round} on {date} at {time}, {office_address}."],
        'onboard' => ['Brought on board', 'Welcome aboard', "Hi {first_name},\n\nWelcome to {location}. We'll be in touch with what comes next. Questions any time: {phone}.", "Hi {first_name}, welcome to {location}. Questions any time: {phone}."],
        'cancelled' => ['Cancelled', 'Your {round} is cancelled', "Hi {first_name},\n\nYour {round} on {date} at {time} is cancelled. If you'd like a new time, call or text {phone}.", "Hi {first_name}, your {round} on {date} at {time} is cancelled. Call or text {phone} for a new time."],
        'bookinglink' => ['Booking link', 'Pick a time for your {round}', "Hi {first_name},\n\nThanks for your interest in the {job} role. Pick a time for your {round} here:\n{booking_link}\n\nQuestions: {phone}.", "Hi {first_name}, pick a time for your {round} with {location} here: {booking_link}"],
        'reactivation' => ['Reactivation', 'Still looking?', "Hi {first_name},\n\nYou applied with {location} a while back for the {job} role. If you're still interested, pick a time here:\n{booking_link}\n\nOr call or text {phone}.", "Hi {first_name}, {location} here about the {job} role you applied for. Still interested? Pick a time: {booking_link}"],
        'missedcall' => ['Missed call (text back)', '', '', "Hi {first_name}, this is {location}. Sorry we missed your call. We'll call you back soon."],
        /* 9 Dec 2026: written when a resume from a batch is saved to the call list with Send email / Send text ticked */
        /* 9 Dec 2026: the call-list sequence's texts; placeholders until Cai writes them (texting is phase 2: nothing sends) */
        'cad:open' => ['Text: Open / New (Cai to write)', '', '', "CAI TO WRITE. Hi {first_name}, this is {location} about your application."],
        'cad:lm1' => ['Text: Day 1, left message 1 (Cai to write)', '', '', "CAI TO WRITE. Hi {first_name}, {location} here. We just left you a voicemail."],
        /* 11 Dec 2026 (Cai): "Day 2 doesn't have a text": no wording, and its text is off (tplTextOff) */
        'cad:lm2' => ['Text: Day 2, left message 2', '', '', ''],
        'cad:lm3' => ['Text: Day 3, left message 3 (Cai to write)', '', '', "CAI TO WRITE. Hi {first_name}, last try from {location} for now."],
        'questionnaire' => ['Round 3 questionnaire', 'A few questions before your interview, {first_name}', "Hi {first_name},\n\nBefore your {round}, please take a few minutes to answer some questions:\n{questionnaire_link}\n\nThe link works for a week, and you can change your answers until then. Questions: {phone}.", "Hi {first_name}, {location} here. Before your {round}, please answer a few questions: {questionnaire_link}"],
        'outreach' => ['First outreach', 'Thanks for applying, {first_name}', "Hi {first_name},\n\nThanks for applying with {location}. We'd like to set up an interview. Reply here or call or text {phone}.", "Hi {first_name}, thanks for applying with {location}. Call or text {phone} to set up an interview."],
    ];
    foreach (rounds($locId, true) as $r) {
        $T['booked:' . $r['id']] = ['Booked: ' . $r['name'], 'You\'re booked: {round} on {date}', "Hi {first_name},\n\nYou're booked for {round} on {date} at {time}.\n\nWhere: {office_address}\n\nIf the time stops working, call or text {phone}.", "Hi {first_name}, you're booked for {round} on {date} at {time}, {office_address}. Can't make it? Call or text {phone}."];
        $T['reminder:' . $r['id']] = ['Reminder: ' . $r['name'], 'Reminder: {round} {date} at {time}', "Hi {first_name},\n\nA reminder that {round} is on {date} at {time}.\n\nWhere: {office_address}", "Hi {first_name}, reminder: {round} is {date} at {time}, {office_address}."];
    }
    foreach ($T as $k => $t) $T[$k] = ['name' => $t[0], 'subject' => $t[1], 'body' => $t[2] !== '' ? $t[2] . $sign : '', 'text' => $t[3]];
    return $T;
}
/* the templates whose text starts off (11 Dec 2026, Cai: no Day 2 text for now; she can turn it on in Admin, Templates) */
const TPL_TEXT_OFF = ['cad:lm2'];
function tplTextOn(int $locId, string $tkey): bool { return $tkey !== '' && (bool) val("SELECT 1 FROM templates WHERE loc_id = ? AND tkey = ? AND text_on = 1 AND TRIM(text) <> ''", [$locId, $tkey]); }
function tplDefaults(int $locId): void {
    foreach (tplDefaultList($locId) as $k => $t)
        q('INSERT OR IGNORE INTO templates (loc_id, tkey, name, subject, body, text, text_on) VALUES (?, ?, ?, ?, ?, ?, ?)', [$locId, $k, $t['name'], $t['subject'], $t['body'], $t['text'], in_array($k, TPL_TEXT_OFF, true) ? 0 : 1]);
}
function nextBusinessDay(DateTimeZone $tz, int $now): string {
    $d = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->modify('+1 day');
    while ((int) $d->format('N') >= 6) $d = $d->modify('+1 day');
    return $d->format('l, F j');
}
function mergeVals(array $app, array $loc, ?array $iv, string $by): array {
    $s = locSettings($loc); $tz = tzOf($loc);
    $round = ''; $date = ''; $time = ''; $when = '';
    if ($iv) {
        $round = (string) (val('SELECT name FROM rounds WHERE id = ?', [$iv['round_id']]) ?? '');
        $dt = (new DateTimeImmutable('@' . $iv['start']))->setTimezone($tz); $date = $dt->format('l, F j'); $time = $dt->format('g:i a'); $when = $dt->format('l, F j, Y g:i A');
        $where = (string) (roundCfg(one('SELECT * FROM rounds WHERE id = ?', [$iv['round_id']]) ?? ['cfg' => '{}'])['where'] ?? '');
    }
    return ['{first_name}' => firstName((string) $app['name']), '{name}' => (string) $app['name'], '{job}' => (string) $app['job'], '{location}' => (string) $loc['name'],
        '{office_address}' => ($where ?? '') !== '' ? $where : (string) $s['address'], '{round}' => $round, '{date}' => $date, '{time}' => $time,
        '{next_business_day}' => nextBusinessDay($tz, time()), '{caller_first_name}' => firstName($by), '{phone}' => showPhone(normPhone((string) $s['phone']) ?: (string) $s['phone']),
        '{booking_link}' => '', '{questionnaire_link}' => '',
        /* 9 Dec 2026 (Cai's templates): the job board they applied through, the date and time written out in full, the parking directions */
        '{job_board}' => (string) ($app['source'] ?? ''), '{when}' => $when, '{directions}' => (string) ($s['directions'] ?? '')];
}
/* a template with its own sign-off (Cai's end "Best Regards," and a signature) gets no "Thanks, <location>" added */
function hasSignoff(string $body): bool {
    return (bool) preg_match('/^\s*(thanks|thank you|best regards|best|regards|kind regards|sincerely|cheers|the executive team)[,!.]?\s*$/im', $body);
}
function tplRender(array $t, array $app, array $loc, ?array $iv, string $by, array $vars = []): array {
    $v = array_merge(mergeVals($app, $loc, $iv, $by), $vars);
    /* 11 Dec 2026 (Cai): a template whose text is switched off has no text at all (nothing written to the outbox, nothing shown as missing) */
    $text = isset($t['text_on']) && !(int) $t['text_on'] ? '' : strtr((string) $t['text'], $v);
    if (trim($text) !== '' && stripos($text, 'reply stop') === false) $text = rtrim($text) . ' Reply STOP to opt out.';
    $body = strtr((string) $t['body'], $v);
    $sign = "Thanks,\n" . $loc['name'];
    if (trim($body) !== '' && !str_ends_with(rtrim($body), $sign) && !hasSignoff($body)) $body = rtrim($body) . "\n\n" . $sign;
    return ['subject' => strtr((string) $t['subject'], $v), 'body' => $body, 'text' => $text];
}
/* writes the would-be messages for a trigger; never sends (phase 1). Returns how many rows.
   $o: trig (the outbox label, default the template key), ics (['name' => …, 'body' => …], attached to the email), channels (default
   email and text), textStatus, link (the {booking_link} to use; otherwise a fresh link is made when the template uses it), vars (more
   merge values). Nothing is written for someone who opted out, and no email for someone marked "No email". */
function queueMsg(array $app, string $tkey, string $by, ?array $iv = null, ?int $due = null, array $o = []): int {
    if (!empty($app['opted_out'])) return 0;
    $t = one('SELECT * FROM templates WHERE loc_id = ? AND tkey = ?', [$app['loc_id'], $tkey]); if (!$t) return 0;
    $loc = loc((int) $app['loc_id']); $now = time(); $n = 0; $vars = (array) ($o['vars'] ?? []);
    if (str_contains($t['subject'] . $t['body'] . $t['text'], '{booking_link}') && !empty($app['id'])) {
        if (isset($o['link'])) $vars['{booking_link}'] = (string) $o['link'];
        else { try { $rid = roundForLink($app); $lk = bookLinkMake($app, $rid, $by); $vars['{booking_link}'] = $lk['url']; if (!$iv) $vars['{round}'] ??= (string) val('SELECT name FROM rounds WHERE id = ?', [$rid]); } catch (HireFail) {} }
    }
    /* 9 Dec (Cai): a message that carries {questionnaire_link} (the Final Round confirmation) gets a private questionnaire link made now, for this person */
    if (!isset($vars['{questionnaire_link}']) && str_contains($t['subject'] . $t['body'] . $t['text'], '{questionnaire_link}')) { $ql = qLinkForMessage($app, $iv, $by); if ($ql !== null) $vars['{questionnaire_link}'] = $ql; }
    $r = tplRender($t, $app, $loc, $iv, $by, $vars);
    $ch = (array) ($o['channels'] ?? ['email', 'text']); $trig = (string) ($o['trig'] ?? $tkey); $rows = [];
    /* 17 Dec 2026: Blank and ADA export are marked as never sending, whatever the trigger or a setting says (mayReallySend()) */
    $never = in_array(storeName(), ['blank', 'ada'], true) ? 'held: ' . STORES[storeName()] . ' version, never sends' : '';
    $eSt = $never !== '' ? $never : 'held: email sending is off (phase 1)'; $tSt = $never !== '' ? $never : (string) ($o['textStatus'] ?? 'held: texting is phase 2');
    if (in_array('email', $ch, true) && $app['email'] !== '' && empty($app['no_email']) && trim($r['body']) !== '') $rows[] = ['email', $app['email'], $r['subject'], $r['body'], $eSt, $o['ics'] ?? null];
    if (in_array('text', $ch, true) && $app['phone'] !== '' && trim($r['text']) !== '') $rows[] = ['text', $app['phone'], '', $r['text'], $tSt, null];
    foreach ($rows as [$c, $to, $sub, $body, $st, $att]) {
        q('INSERT INTO outbox (app_id, loc_id, at, by, trig, channel, dest, subject, body, due_at, status, iv_id, attach_name, attach) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$app['id'], $app['loc_id'], $now, $by, $trig, $c, $to, $sub, $body, $due ?? $now, $st, $iv['id'] ?? null, $att['name'] ?? '', $att['body'] ?? '']);
        logLine('outbox.log', ['at' => $now, 'app' => (int) $app['id'], 'loc' => (int) $app['loc_id'], 'trig' => $trig, 'channel' => $c, 'due' => $due ?? $now, 'status' => $st] + ($att ? ['attach' => $att['name']] : []));
        $n++;
    }
    return $n;
}
/* ---- the call-list sequence (9 Dec 2026; Cai) ---- */
function cadence(array $loc): ?array { $c = locSettings($loc)['cadence']; return !empty($c['on']) && !empty($c['steps']) ? $c : null; }
/* a day count from a start, counting only the location's work days, in its time zone: the start of that day */
function cadDay(int $start, int $days, array $workdays, DateTimeZone $tz): int {
    $d = (new DateTimeImmutable('@' . $start))->setTimezone($tz)->setTime(0, 0); $wd = array_map('intval', $workdays ?: [1, 2, 3, 4, 5, 6, 7]);
    for ($i = 0; $i < $days; ) { $d = $d->modify('+1 day'); if (in_array((int) $d->format('N'), $wd, true)) $i++; }
    return $d->getTimestamp();
}
/* write one step's email and text (held, as every message) */
function cadQueue(array $a, array $step, string $by, array $ch = ['email', 'text']): int {
    $n = 0;
    if (in_array('email', $ch, true) && ($step['email'] ?? '') !== '') $n += queueMsg($a, (string) $step['email'], $by, null, null, ['channels' => ['email'], 'trig' => 'sequence: ' . $step['label'] . ' (' . $step['email'] . ')']);
    if (in_array('text', $ch, true) && ($step['text'] ?? '') !== '') $n += queueMsg($a, (string) $step['text'], $by, null, null, ['channels' => ['text'], 'trig' => 'sequence: ' . $step['label'] . ' (' . $step['text'] . ')']);
    return $n;
}
/* where someone is in the sequence: null when they are not in it (it is off; they are not on the call list; they replied, booked or
   were removed; they have no email or asked not to be contacted). Started when they came in, or again when they were reactivated. */
function cadInfo(array $a, ?array $loc = null, ?int $now = null): ?array {
    $loc ??= loc((int) $a['loc_id']); $c = cadence($loc); if (!$c) return null; $now ??= time();
    if (!in_array($a['status'], ['new', 'processed', 'contacting', 'react'], true) || !empty($a['opted_out']) || !empty($a['no_email'])) return null;
    $re = (int) ($a['react_at'] ?? 0) > (int) $a['applied_at']; $start = $re ? (int) $a['react_at'] : (int) $a['applied_at'];
    $outs = array_column(all('SELECT outcome FROM calls WHERE app_id = ? AND at ' . ($re ? '>' : '>=') . ' ?', [$a['id'], $start]), 'outcome');
    if (array_intersect($outs, CONNECTED)) return null;
    foreach ($c['steps'] as $i => $st) {
        if ($i === 0 || ($st['outcome'] ?? '') === '' || in_array($st['outcome'], $outs, true)) continue;
        $tz = tzOf($loc); $due = cadDay($start, (int) $st['day'], (array) $c['workdays'], $tz); $today = (new DateTimeImmutable('@' . $now))->setTimezone($tz)->setTime(0, 0)->getTimestamp();
        return ['step' => (string) $st['label'], 'n' => $i, 'outcome' => (string) $st['outcome'], 'due' => $due, 'when' => $due < $today ? 'late' : ($due === $today ? 'today' : 'ahead')];
    }
    return null;
}
/* a call outcome inside the sequence: that step's messages, then the next step's day as the follow-up; after the last step, On hold
   until the reactivation date (the sweep brings them back with the Reactivation template). Returns null when the sequence has no step
   for this outcome (the desk's own rule applies). */
function cadOutcome(array $a, string $o, string $by, int $now): ?array {
    $loc = loc((int) $a['loc_id']); $c = cadence($loc); if (!$c || !empty($a['opted_out']) || !empty($a['no_email'])) return null;
    $idx = null; foreach ($c['steps'] as $i => $st) if ($i > 0 && ($st['outcome'] ?? '') === $o) $idx = $i; if ($idx === null) return null;
    $start = max((int) $a['applied_at'], (int) ($a['react_at'] ?? 0));
    $n = cadQueue($a, $c['steps'][$idx], $by);
    $next = null; foreach ($c['steps'] as $i => $st) if ($i > $idx && ($st['outcome'] ?? '') !== '') { $next = $st; break; }
    if ($next) return ['set' => ['next_at' => max($now, cadDay($start, (int) $next['day'], (array) $c['workdays'], tzOf($loc)))], 'data' => ['sequence' => $c['steps'][$idx]['label'] . ' done; next ' . $next['label'], 'written' => $n]];
    $days = (int) $c['reactDays'];
    if ($days <= 0) return ['set' => ['next_at' => null], 'data' => ['sequence' => 'done', 'written' => $n]];
    $until = $now + $days * 86400; $x = extra($a); $x['cadReact'] = $until;
    return ['set' => ['status' => 'hold', 'hold_until' => $until, 'next_at' => null, 'extra' => jenc($x), 'hold_note' => '', 'hold_note_at' => null, 'hold_note_by' => ''], 'data' => ['sequence' => 'done; back with the reactivation email in ' . $days . ' days', 'written' => $n]];
}
/* Cai's Call Hub tiles (9 Dec 2026): where each person on the call list stands, from what the desk already keeps.
   hold = status On hold. offhold = back on the call list from On hold (taken off by hand, by its date, or reactivated from On hold)
   and not called since. Otherwise the last call since they came back on the list: No answer, LM1, LM2, LM3 (the Left message 1-3
   buttons). open = not called yet since they came on the list (or reactivated), or the last call was something else (a call back,
   a booking link sent, a no-show back on the list). New applicants not yet processed are under the Call Hub's New to process, not here. */
/* 17 Dec 2026 (Cai: "so they aren't all in the open"): react = brought back by reactivation (by hand, the rule, the sequence, or an ADA
   reactivation tag) and not called since; before, they showed under New / Open */
const CALL_TILES = ['open' => 'New / Open', 'noanswer' => 'No answer', 'lm1' => 'LM1', 'lm2' => 'LM2', 'lm3' => 'LM3', 'react' => 'Reactivation', 'hold' => 'On hold', 'offhold' => 'Came off hold'];
function callStates(array $locIds): array {
    $in = inList($locIds); $out = [];
    $rows = all("SELECT id, status, react_at FROM applicants WHERE loc_id IN ($in) AND status IN ('hold','" . implode("','", ON_CALL_LIST) . "')");
    if (!$rows) return [];
    $last = []; foreach (all("SELECT c.app_id, c.outcome, c.at FROM calls c JOIN (SELECT app_id, MAX(id) AS mid FROM calls WHERE loc_id IN ($in) GROUP BY app_id) m ON c.id = m.mid") as $c) $last[(int) $c['app_id']] = $c;
    $off = []; foreach (all("SELECT app_id, MAX(at) AS at FROM history WHERE loc_id IN ($in) AND (kind = 'off hold' OR (kind = 'reactivated' AND data LIKE '%\"from\":\"On hold%')) GROUP BY app_id") as $h) $off[(int) $h['app_id']] = (int) $h['at'];
    foreach ($rows as $r) {
        $id = (int) $r['id'];
        if ($r['status'] === 'hold') { $out[$id] = 'hold'; continue; }
        $c = $last[$id] ?? null; $cAt = $c ? (int) $c['at'] : 0; $offAt = $off[$id] ?? 0;
        if ($offAt > 0 && $offAt > $cAt) { $out[$id] = 'offhold'; continue; }
        if ($c && $cAt > (int) ($r['react_at'] ?? 0) && in_array($c['outcome'], TRIES, true)) { $out[$id] = $c['outcome']; continue; }
        if ($r['status'] === 'react' && (!$c || $cAt <= (int) ($r['react_at'] ?? 0))) { $out[$id] = 'react'; continue; }
        $out[$id] = 'open';
    }
    return $out;
}
function callTiles(array $locIds): array {
    $st = callStates($locIds); $n = array_fill_keys(array_keys(CALL_TILES), 0);
    foreach ($st as $k) $n[$k]++;
    return $n;
}
function cancelReminders(int $ivId): void { q("UPDATE outbox SET status = 'cancelled' WHERE iv_id = ? AND trig LIKE 'reminder:%' AND status LIKE 'held%'", [$ivId]); }

/* ---- applicants ---- */
function app(int $id): array { $a = one('SELECT * FROM applicants WHERE id = ?', [$id]); if (!$a) fail('No such applicant.', 404); return $a; }
function extra(array $a): array { return json_decode((string) $a['extra'], true) ?: []; }
function hist(array $a, string $by, string $kind, array $data = []): void {
    $now = time();
    q('INSERT INTO history (app_id, loc_id, at, by, kind, data) VALUES (?, ?, ?, ?, ?, ?)', [$a['id'], $a['loc_id'], $now, $by, $kind, jenc($data)]);
    logLine('audit.log', ['at' => $now, 'by' => $by, 'app' => (int) $a['id'], 'loc' => (int) $a['loc_id'], 'kind' => $kind] + ($data ? ['data' => $data] : []));
}
function appSet(int $id, array $set, string $by, string $kind, array $data = []): array {
    $set['updated'] = time();
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set)));
    q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $id]);
    $a = app($id); hist($a, $by, $kind, $data); return $a;
}
function appFields(array $b, array $loc): array {
    $f = ['name' => oneLine($b['name'] ?? '', 120), 'phone' => normPhone((string) ($b['phone'] ?? '')), 'email' => normEmail((string) ($b['email'] ?? '')),
        'job' => oneLine($b['job'] ?? '', 80), 'source' => oneLine($b['source'] ?? '', 60), 'source_detail' => oneLine($b['source_detail'] ?? '', 120),
        'city' => oneLine($b['city'] ?? '', 80), 'zip' => preg_match('/^\d{5}$/', trim((string) ($b['zip'] ?? ''))) ? trim((string) $b['zip']) : ''];
    $f['rawPhone'] = oneLine($b['phone'] ?? '', 40);
    return $f;
}
/* the duplicate check: same phone, or same email, or same name + job within the window, in that location */
function dupFind(int $locId, array $f, int $skipId = 0): array {
    $s = locSettings(loc($locId))['dup']; $out = [];
    $add = function (array $rows, string $why) use (&$out, $skipId) { foreach ($rows as $r) { if ((int) $r['id'] === $skipId) continue; $out[$r['id']] ??= ['id' => (int) $r['id'], 'name' => $r['name'], 'phone' => $r['phone'], 'email' => $r['email'], 'job' => $r['job'], 'status' => $r['status'], 'applied_at' => (int) $r['applied_at'], 'why' => []]; $out[$r['id']]['why'][] = $why; } };
    $cols = 'id, name, phone, email, job, status, applied_at';
    if (!empty($s['phone']) && ($f['phone'] ?? '') !== '') $add(all("SELECT $cols FROM applicants WHERE loc_id = ? AND phone = ?", [$locId, $f['phone']]), 'same phone');
    if (!empty($s['email']) && ($f['email'] ?? '') !== '') $add(all("SELECT $cols FROM applicants WHERE loc_id = ? AND email = ?", [$locId, $f['email']]), 'same email');
    if (!empty($s['namejob']) && ($f['name'] ?? '') !== '') {
        $since = time() - max(1, (int) $s['days']) * 86400; $nn = normName($f['name']); $job = strtolower(trim($f['job'] ?? ''));
        $rows = array_filter(all("SELECT $cols FROM applicants WHERE loc_id = ? AND applied_at >= ?", [$locId, $since]), fn($r) => $nn !== '' && normName($r['name']) === $nn && strtolower(trim($r['job'])) === $job);
        $add($rows, 'same name and job within ' . (int) $s['days'] . ' days');
    }
    return array_values($out);
}
function appCreate(int $locId, array $f, string $by, string $via, array $extra = [], ?int $appliedAt = null): array {
    $now = time(); unset($f['rawPhone']);
    q('INSERT INTO applicants (loc_id, name, phone, email, job, source, source_detail, city, zip, applied_at, status, extra, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [$locId, $f['name'], $f['phone'], $f['email'], $f['job'], $f['source'], $f['source_detail'], $f['city'], $f['zip'], $appliedAt ?? $now, 'new', jenc($extra ?: new stdClass()), $now, $now]);
    $a = app((int) db()->lastInsertId());
    hist($a, $by, 'applied', ['via' => $via, 'source' => $f['source'], 'job' => $f['job']]);
    return $a;
}
/* Merge: the new application goes into the old record's history; blanks on the old record are filled */
function appMergeInto(int $oldId, array $f, string $by, string $via): array {
    $old = app($oldId); unset($f['rawPhone']); $set = [];
    foreach (['phone', 'email', 'job', 'city', 'zip', 'name'] as $k) if (($old[$k] ?? '') === '' && ($f[$k] ?? '') !== '') $set[$k] = $f[$k];
    $set['updated'] = time();
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $oldId]);
    $a = app($oldId); hist($a, $by, 'applied again', ['via' => $via] + array_filter($f, fn($v) => $v !== ''));
    return $a;
}
/* save with the duplicate check; $choice '' = ask (returns the matches), merge | keep | skip */
function intakeSave(int $locId, array $f, string $by, string $via, string $choice, int $mergeInto = 0, array $extra = [], ?int $appliedAt = null, bool $noEmail = false): array {
    if ($f['name'] === '' && $f['phone'] === '' && $f['email'] === '') return ['saved' => false, 'error' => 'A name, phone or email is needed.'];
    $dups = dupFind($locId, $f);
    if ($dups && $choice === '') return ['saved' => false, 'dup' => $dups];
    if ($dups && $choice === 'skip') return ['saved' => false, 'skipped' => true, 'dup' => $dups];
    if ($dups && $choice === 'merge') {
        $into = $mergeInto && in_array($mergeInto, array_column($dups, 'id'), true) ? $mergeInto : $dups[0]['id'];
        $a = appMergeInto($into, $f, $by, $via); return ['saved' => true, 'merged' => true, 'id' => (int) $a['id'], 'dup' => $dups];
    }
    $a = appCreate($locId, $f, $by, $via, $extra, $appliedAt);
    if ($noEmail) { q('UPDATE applicants SET no_email = 1 WHERE id = ?', [$a['id']]); $a = app((int) $a['id']); }
    /* the call-list sequence's first step (Open / New): not for a CSV import (old lists), nor the resume queue (it has its own ticks) */
    if (!in_array($via, ['CSV import', 'resume batch'], true) && empty($a['no_email']) && ($c = cadence(loc($locId)))) { $n = cadQueue($a, $c['steps'][0], $by); if ($n) hist($a, $by, 'message queued', ['sequence' => $c['steps'][0]['label'], 'written' => $n]); }
    return ['saved' => true, 'id' => (int) $a['id']] + ($dups ? ['dup' => $dups, 'keptBoth' => true] : []);
}
function fileStore(int $locId, ?int $appId, string $name, string $tmp, string $mime): array {
    $dir = dataDir() . '/files/' . $locId; ensureDir(dataDir() . '/files'); ensureDir($dir);
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    $stored = bin2hex(random_bytes(8)) . '.' . $ext;
    if (!@copy($tmp, $dir . '/' . $stored)) fail('The file could not be saved.', 500);
    @chmod($dir . '/' . $stored, 0600);
    $text = resumeText($dir . '/' . $stored, $ext);
    q('INSERT INTO files (app_id, loc_id, name, stored, mime, size, text, at) VALUES (?,?,?,?,?,?,?,?)', [$appId, $locId, mb_substr(basename($name), 0, 120), $stored, $mime, (int) filesize($dir . '/' . $stored), $text, time()]);
    return ['id' => (int) db()->lastInsertId(), 'text' => $text, 'path' => $dir . '/' . $stored];
}
const OK_EXT = ['pdf' => 'application/pdf', 'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const MAX_FILE = 10 * 1024 * 1024;
/* a resume upload is pdf, doc or docx, at most 10 MB, and its first bytes say so */
function fileCheck(string $name, string $tmp, int $size): string {
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    if (!isset(OK_EXT[$ext])) return 'Only PDF, DOC or DOCX files.';
    if ($size <= 0 || $size > MAX_FILE) return 'Files up to 10 MB.';
    $h = (string) @file_get_contents($tmp, false, null, 0, 8);
    $ok = ['pdf' => str_starts_with($h, '%PDF'), 'doc' => str_starts_with($h, "\xD0\xCF\x11\xE0"), 'docx' => str_starts_with($h, "PK\x03\x04")][$ext];
    return $ok ? '' : 'That file is not a real ' . strtoupper($ext) . '.';
}
/* attach a resume to an applicant and fill the resume read (contact differences kept for the processor to pick) */
function resumeAttach(array $a, string $name, string $tmp, string $by): array {
    $f = fileStore((int) $a['loc_id'], (int) $a['id'], $name, $tmp, OK_EXT[strtolower(pathinfo($name, PATHINFO_EXTENSION))] ?? 'application/octet-stream');
    $read = resumeRead($f['text'], loc((int) $a['loc_id']), $a);
    $x = extra($a); $x['read'] = $read;
    if (($read['email'] ?? '') !== '' && $a['email'] !== '' && $read['email'] !== $a['email']) $x['resumeEmail'] = $read['email'];
    if (($read['phone'] ?? '') !== '' && $a['phone'] !== '' && $read['phone'] !== $a['phone']) $x['resumePhone'] = $read['phone'];
    $set = ['extra' => jenc($x)];
    foreach (['email', 'phone', 'zip', 'city'] as $k) if ($a[$k] === '' && ($read[$k] ?? '') !== '') $set[$k] = $read[$k];
    return appSet((int) $a['id'], $set, $by, 'resume', ['file' => basename($name)]);
}

/* ---- interview slots ---- */
function slotsFor(array $round, array $loc, int $days = 14, int $from = 0): array {
    $tz = tzOf($loc); $c = roundCfg($round); $now = time(); $out = [];
    $day = (new DateTimeImmutable('@' . ($from ?: $now)))->setTimezone($tz)->setTime(0, 0);
    $closed = array_flip(array_map('strval', (array) $c['closed'])); $oneoff = oneoffOf($c);
    for ($i = 0; $i < $days; $i++, $day = $day->modify('+1 day')) {
        $ds = $day->format('Y-m-d'); if (isset($closed[$ds])) continue;
        $one = isset($oneoff[$ds]) ? array_map(fn($x) => (array) $x + ['dow' => (int) $day->format('N')], (array) $oneoff[$ds]) : null;   /* one-off hours replace the weekly slots that day */
        foreach ($one ?? (array) $c['slots'] as $sl) {
            if ((int) ($sl['dow'] ?? 0) !== (int) $day->format('N') || !preg_match('/^(\d{1,2}):(\d{2})$/', (string) ($sl['start'] ?? ''), $m)) continue;
            $st = new DateTimeImmutable($ds . ' ' . sprintf('%02d:%02d', $m[1], $m[2]), $tz); $ts = $st->getTimestamp();
            if ($ts <= $now) continue;
            $cap = max(1, (int) ($sl['cap'] ?? 1)); $used = (int) val("SELECT COUNT(*) FROM interviews WHERE round_id = ? AND start = ? AND status IN ('booked','showed','noshow')", [$round['id'], $ts]);
            $out[] = ['start' => $ts, 'len' => max(5, (int) ($sl['len'] ?? 60)), 'cap' => $cap, 'used' => $used, 'left' => max(0, $cap - $used), 'date' => $ds, 'time' => $st->format('g:i a'), 'day' => $st->format('D M j')];
        }
    }
    usort($out, fn($a, $b) => $a['start'] <=> $b['start']);
    return $out;
}
/* 28 Dec 2026 (Cai, round 10): the times a self-booking link offers. The location's first round (the Preliminary: the only round people
   book themselves) obeys the booking window, selfBook: at least noticeHours from now, on the next openDays open days only (a day counts
   when it has a time after the notice with a seat left; closed days, days without slots and fully booked days don't, so the applicant
   always has that many days to pick from). Other rounds' links: the next three weeks, as before. */
function selfSlots(array $round, array $loc, ?int $now = null): array {
    $now ??= time(); $first = rounds((int) $round['loc_id'])[0] ?? null;
    if (!$first || (int) $first['id'] !== (int) $round['id']) return ['slots' => slotsFor($round, $loc, 21), 'window' => null];
    $w = locSettings($loc)['selfBook']; $nh = max(0, (int) ($w['noticeHours'] ?? 3)); $od = max(0, (int) ($w['openDays'] ?? 3));
    $sl = array_values(array_filter(slotsFor($round, $loc, $od > 0 ? 60 : 21), fn($s) => $s['start'] >= $now + $nh * 3600 && $s['left'] > 0));
    if ($od > 0) { $days = []; foreach ($sl as $s) { $days[$s['date']] = 1; if (count($days) > $od) break; } $keep = array_slice(array_keys($days), 0, $od); $sl = array_values(array_filter($sl, fn($s) => in_array($s['date'], $keep, true))); }
    return ['slots' => $sl, 'window' => ['noticeHours' => $nh, 'openDays' => $od]];
}

/* ---- the additions of 7 Dec 2026 (SPEC, Additions) ---- */

/* the desk's address, for links in messages: from the request when there is one (remembered for the command line), else the last one seen */
function deskBase(bool $remember = false): string {
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    if (PHP_SAPI !== 'cli' && $host !== '' && preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host)) {
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
        $dir = rtrim(dirname(dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/api/x.php'))), '/');
        $b = ($https ? 'https' : 'http') . '://' . $host . $dir . '/';
        if ($remember && kvGet('desk.base', '') !== $b) kvSet('desk.base', $b);
        return $b;
    }
    return (string) kvGet('desk.base', '');
}

/* the round a booking link offers: the one they are booked in, else the one after the last they showed for, else the first */
function roundForLink(array $a): int {
    $rs = rounds((int) $a['loc_id']); if (!$rs) fail('No rounds are set up.');
    $bk = val("SELECT round_id FROM interviews WHERE app_id = ? AND status = 'booked' ORDER BY start LIMIT 1", [$a['id']]);
    if ($bk !== null && in_array((int) $bk, array_map('intval', array_column($rs, 'id')), true)) return (int) $bk;
    $sh = val("SELECT round_id FROM interviews WHERE app_id = ? AND status = 'showed' ORDER BY start DESC LIMIT 1", [$a['id']]);
    if ($sh !== null) { foreach ($rs as $i => $r) if ((int) $r['id'] === (int) $sh && isset($rs[$i + 1])) return (int) $rs[$i + 1]['id']; }
    return (int) $rs[0]['id'];
}
/* a private self-booking link (addition 7): 32 random hex, kept only as its sha256; the newest link for that person and round is the one
   that works; it expires after the location's bookLinkDays */
function bookLinkMake(array $a, int $roundId, string $by): array {
    if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Not for someone ' . strtolower(STATUSES[$a['status']]) . '.');
    if (!empty($a['opted_out'])) fail('They opted out of contact.');
    $r = one('SELECT * FROM rounds WHERE id = ? AND loc_id = ? AND active = 1', [$roundId, $a['loc_id']]); if (!$r) fail('Pick a round.');
    $days = max(1, min(60, (int) locSettings(loc((int) $a['loc_id']))['bookLinkDays'])); $now = time();
    $tok = bin2hex(random_bytes(16));
    q('UPDATE booklinks SET revoked = 1 WHERE app_id = ? AND round_id = ? AND revoked = 0', [$a['id'], $roundId]);
    q('INSERT INTO booklinks (app_id, loc_id, round_id, tok_hash, by, at, expires) VALUES (?,?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $roundId, hash('sha256', $tok), $by, $now, $now + $days * 86400]);
    hist($a, $by, 'booking link made', ['round' => $r['name'], 'days' => $days]);
    return ['url' => deskBase() . 'book/?t=' . tokPrefix() . $tok, 'tok' => $tok, 'expires' => $now + $days * 86400, 'round' => $r['name']];
}
/* the link behind a token, if it still works */
function bookLinkFind(string $tok): ?array {
    if (!preg_match('/^[a-f0-9]{32}$/', $tok)) return null;
    $l = one('SELECT * FROM booklinks WHERE tok_hash = ?', [hash('sha256', $tok)]);
    return $l && !(int) $l['revoked'] && (int) $l['expires'] > time() ? $l : null;
}

/* ---- calendar invites (addition 8) ---- */
function ivUid(array $iv): string { return ($iv['uid'] ?? '') !== '' ? (string) $iv['uid'] : 'hire-iv-' . (int) $iv['id'] . '@hiring-desk'; }
function icsEsc(string $t): string { return str_replace(["\\", ';', ',', "\r\n", "\n", "\r"], ["\\\\", '\;', '\,', '\n', '\n', '\n'], $t); }
function icsFold(string $line): string {
    $out = ''; while (strlen($line) > 74) { $cut = mb_strcut($line, 0, 74, 'UTF-8'); $out .= $cut . "\r\n "; $line = substr($line, strlen($cut)); }
    return $out . $line;
}
function icsDoc(string $method, array $events, string $calName = ''): string {
    $L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hiring desk//EN', 'CALSCALE:GREGORIAN', 'METHOD:' . $method];
    if ($calName !== '') $L[] = 'X-WR-CALNAME:' . icsEsc($calName);
    foreach ($events as $ev) { $L[] = 'BEGIN:VEVENT'; foreach ($ev as $line) $L[] = $line; $L[] = 'END:VEVENT'; }
    $L[] = 'END:VCALENDAR';
    return implode("\r\n", array_map('icsFold', $L)) . "\r\n";
}
function ivWhere(array $iv, ?array $round = null, ?array $loc = null): string {
    if (($iv['format'] ?? '') !== '' && isset(IV_FORMATS[$iv['format']])) return IV_FORMATS[$iv['format']] . ' interview';   /* 17 Dec: virtual / phone */
    $round ??= one('SELECT * FROM rounds WHERE id = ?', [$iv['round_id']]); $loc ??= loc((int) $iv['loc_id']);
    $w = (string) (roundCfg($round ?? ['cfg' => '{}'])['where'] ?? ''); return $w !== '' ? $w : (string) locSettings($loc)['address'];
}
/* the invite attached to an interview's email: REQUEST for a booking or a move (same UID, SEQUENCE up), CANCEL for a cancel */
function icsFor(array $iv, string $method): array {
    $a = app((int) $iv['app_id']); $l = loc((int) $iv['loc_id']); $r = one('SELECT * FROM rounds WHERE id = ?', [$iv['round_id']]); $s = locSettings($l);
    $u = fn(int $t) => gmdate('Ymd\THis\Z', $t); $st = (int) $iv['start'];
    $ev = ['UID:' . ivUid($iv), 'SEQUENCE:' . (int) ($iv['seq'] ?? 0), 'DTSTAMP:' . $u(time()), 'DTSTART:' . $u($st), 'DTEND:' . $u($st + (int) $iv['len'] * 60),
        'SUMMARY:' . icsEsc(($r['name'] ?? 'Interview') . ' – ' . $l['name']), 'LOCATION:' . icsEsc(ivWhere($iv, $r, $l)), 'STATUS:' . ($method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED')];
    $org = normEmail((string) ($s['calendarEmail'] !== '' ? $s['calendarEmail'] : $s['intakeAddress']));
    if ($org !== '') $ev[] = 'ORGANIZER;CN="' . str_replace('"', '', $l['name']) . '":mailto:' . $org;
    if ($a['email'] !== '') $ev[] = 'ATTENDEE;CN="' . str_replace('"', '', firstName((string) $a['name'])) . '";ROLE=REQ-PARTICIPANT;RSVP=FALSE:mailto:' . $a['email'];
    return ['name' => $method === 'CANCEL' ? 'cancelled.ics' : 'invite.ics', 'body' => icsDoc($method, [$ev])];
}
/* does this person run it? "who runs it" / "done by" may name several (comma, slash, &, and); a full name or a lone first name matches */
function runsIt(string $who, string $name): bool {
    $n = normName($name); $f = normName(firstName($name)); if ($n === '') return false;
    foreach (preg_split('/\s*(?:,|\/|&|\band\b)\s*/i', $who) ?: [] as $w) { $w = trim($w); if ($w === '') continue; $nw = normName($w); if ($nw === $n || (!str_contains($w, ' ') && $nw === $f)) return true; }
    return false;
}
function whoNames(string $who): array { return array_values(array_filter(array_map('trim', preg_split('/\s*(?:,|\/|&|\band\b)\s*/i', $who) ?: []), fn($x) => $x !== '')); }

/* ---- on hold, reactivation, the sweep (additions 2 and 9) ---- */
function reactEligible(array $a, int $now): bool {
    if (!empty($a['opted_out'])) return false;
    if ($a['status'] === 'noshow') return true;
    if ($a['status'] === 'hold') return $a['hold_until'] === null || (int) $a['hold_until'] <= $now;
    if ($a['status'] === 'removed') return in_array($a['removed_reason'], REACT_REASONS, true);
    return false;
}
function reactivate(array $a, string $by, int $now, string $why): array {
    $from = STATUSES[$a['status']] . ($a['removed_reason'] !== '' ? ': ' . $a['removed_reason'] : '');
    $a2 = appSet((int) $a['id'], ['status' => 'react', 'prev_status' => '', 'removed_reason' => '', 'hold_until' => null, 'next_at' => $now, 'tries' => 0, 'react_at' => $now, 'react_n' => (int) $a['react_n'] + 1], $by, 'reactivated', ['from' => $from, 'why' => $why]);
    queueMsg($a2, 'reactivation', $by);
    return $a2;
}
/* 11 Dec 2026 (Cai): the hold note is the one written with their latest "on hold" (empty when that hold had none) */
function holdNoteSync(int $appId): void {
    $h = one("SELECT at, by, data FROM history WHERE app_id = ? AND kind = 'on hold' ORDER BY at DESC, id DESC LIMIT 1", [$appId]); if (!$h) return;
    $note = (string) (json_decode((string) $h['data'], true)['note'] ?? '');
    q('UPDATE applicants SET hold_note = ?, hold_note_at = ?, hold_note_by = ? WHERE id = ?', [$note, $note === '' ? null : (int) $h['at'], $note === '' ? '' : $h['by'], $appId]);
}
/* off-hold dates that have come, and each location's reactivation rule. Runs with the screens (at most every 5 minutes) and from
   `php hire.php sweep`. */
function sweep(bool $force = false): array {
    $now = time(); if (!$force && (int) kvGet('sweep.at', 0) > $now - 300) return ['skipped' => true];
    return tx(function () use ($now) {
        kvSet('sweep.at', $now); $n = ['offHold' => 0, 'reactivated' => 0];
        /* the call-list sequence's reactivation (9 Dec 2026): after its last step they waited On hold; now back with the Reactivation template */
        foreach (all("SELECT * FROM applicants WHERE status = 'hold' AND hold_until IS NOT NULL AND hold_until <= ? AND extra LIKE '%cadReact%'", [$now]) as $a) {
            $x = extra($a); if ((int) ($x['cadReact'] ?? 0) !== (int) $a['hold_until']) continue; unset($x['cadReact']); q('UPDATE applicants SET extra = ? WHERE id = ?', [jenc($x), $a['id']]); $a['extra'] = jenc($x);
            if (empty($a['opted_out']) && empty($a['no_email'])) { reactivate($a, 'Call-list sequence', $now, 'the sequence ended with no reply; its reactivation date came'); $n['reactivated']++; }
            else q('UPDATE applicants SET hold_until = NULL WHERE id = ?', [$a['id']]);   /* no email or opted out: never brought back by the sequence; stays On hold for a person to decide */
        }
        foreach (all("SELECT * FROM applicants WHERE status = 'hold' AND hold_until IS NOT NULL AND hold_until <= ?", [$now]) as $a) {
            appSet((int) $a['id'], ['status' => 'contacting', 'hold_until' => null, 'next_at' => $now], 'Hold date', 'off hold', ['why' => 'the hold date came']); $n['offHold']++; }
        foreach (all('SELECT * FROM locations') as $l) {
            $s = locSettings($l); if (empty($s['reactivate']['on'])) continue; $days = max(1, min(365, (int) $s['reactivate']['days'])); $cut = $now - $days * 86400;
            foreach (all("SELECT * FROM applicants WHERE loc_id = ? AND opted_out = 0 AND status IN ('noshow','hold','removed') AND updated <= ?", [$l['id'], $cut]) as $a)
                if (reactEligible($a, $now)) { reactivate($a, 'Reactivation rule', $now, 'no activity in ' . $days . ' days'); $n['reactivated']++; }
        }
        return $n;
    });
}

/* ---- missed-call text back (addition 10, a phase-2 stub: no telephony; the text waits in the outbox, held) ---- */
function missedCall(int $locId, string $number, string $by): array {
    $l = loc($locId); if (empty(locSettings($l)['missedCall']['on'])) return ['on' => false, 'found' => false, 'queued' => 0];
    $p = normPhone($number); if ($p === '') fail('That number does not look right.');
    $a = one('SELECT * FROM applicants WHERE loc_id = ? AND phone = ? ORDER BY updated DESC, id DESC LIMIT 1', [$locId, $p]);
    if (!$a) return ['on' => true, 'found' => false, 'queued' => 0];
    return tx(function () use ($a, $by) {
        $n = queueMsg($a, 'missedcall', $by, null, null, ['channels' => ['text'], 'textStatus' => 'held: missed-call text back is phase 2']);
        hist($a, $by, 'missed call', ['text back' => $n ? 'written to the outbox (held)' : 'nothing written']);
        return ['on' => true, 'found' => true, 'id' => (int) $a['id'], 'queued' => $n];
    });
}

/* ---- the interview's format and its confirmation email (17 Dec 2026, Cai: "a drop down to give which email template to give them, like one
   over phone and one in person ... instead of having to go into the admin and switch a bunch of stuff over") ----
   Each round's confirmation is booked:<round> (in person, the default); a round may also have booked:<round>:virtual and
   booked:<round>:phone (Admin, Templates: "+ Virtual version" / "+ Phone version"). The booking panel lists the ones that exist; the pick
   is kept on the interview (interviews.format) and its reminders use reminder:<round>:<format> when there is one, else the round's own.
   A location may say "virtual (or phone) until <date>" (settings formatFor): the panel starts on that one while it lasts. */
const IV_FORMATS = ['' => 'In person', 'virtual' => 'Virtual', 'phone' => 'Phone'];
function fmtTpl(int $locId, int $roundId, string $fmt, string $kind = 'booked'): string { return $kind . ':' . $roundId . ($fmt !== '' ? ':' . $fmt : ''); }
function fmtList(int $locId, int $roundId): array {
    $o = []; foreach (IV_FORMATS as $k => $n) { $t = one('SELECT name, subject, body FROM templates WHERE loc_id = ? AND tkey = ?', [$locId, fmtTpl($locId, $roundId, $k)]); if ($t || $k === '') $o[] = ['k' => $k, 'name' => $n, 'tpl' => (string) ($t['name'] ?? ''), 'subject' => (string) ($t['subject'] ?? ''), 'needs' => $t ? str_contains((string) $t['body'] . $t['subject'], 'NEEDED:') : false]; }
    return $o;
}
/* the format the panel starts on: the location's "until" format while it lasts (and only where that round has it), else in person */
function fmtDefault(array $loc, int $roundId, ?int $now = null): string {
    $f = (array) (locSettings($loc)['formatFor'] ?? []); $k = (string) ($f['format'] ?? ''); $until = (string) ($f['until'] ?? '');
    if ($k === '' || !isset(IV_FORMATS[$k]) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $until)) return '';
    $today = (new DateTimeImmutable('@' . ($now ?? time())))->setTimezone(tzOf($loc))->format('Y-m-d'); if ($until < $today) return '';
    return val('SELECT 1 FROM templates WHERE loc_id = ? AND tkey = ?', [$loc['id'], fmtTpl((int) $loc['id'], $roundId, $k)]) ? $k : '';
}
/* one booking (staff screens and the self-booking page): the slot must be open and have a seat, checked inside the caller's tx (BEGIN IMMEDIATE).
   $format: '' in person, 'virtual', 'phone' (that round's confirmation for it must exist); null = as before (a move keeps the old one;
   a new booking takes the location's default) */
function bookSlot(array $a, int $roundId, int $start, string $by, int $now, bool $fromCall, bool $self = false, ?string $format = null): array {
    if (in_array($a['status'], ['removed', 'hired', 'left'], true)) fail('Bring them back first.');
    $r = one('SELECT * FROM rounds WHERE id = ? AND loc_id = ? AND active = 1', [$roundId, $a['loc_id']]); if (!$r) fail('Pick a round.');
    $l = loc((int) $a['loc_id']); $slot = null; foreach (slotsFor($r, $l, 60) as $sl) if ($sl['start'] === $start) { $slot = $sl; break; }
    if (!$slot) fail('That time is not one of the open slots.');
    if ($slot['left'] < 1) fail('That slot is full. Pick another time.', 409);
    $old = one("SELECT * FROM interviews WHERE app_id = ? AND round_id = ? AND status = 'booked'", [$a['id'], $roundId]);
    if ($format !== null && !isset(IV_FORMATS[$format])) fail('Pick the confirmation email.');
    $format ??= $old ? (string) ($old['format'] ?? '') : fmtDefault($l, $roundId, $now);
    if ($format !== '' && !val('SELECT 1 FROM templates WHERE loc_id = ? AND tkey = ?', [$a['loc_id'], fmtTpl((int) $a['loc_id'], $roundId, $format)])) fail('This round has no ' . strtolower(IV_FORMATS[$format]) . ' confirmation yet (Admin, Templates).');
    if ($old && (int) $old['start'] === $start && (string) ($old['format'] ?? '') === $format) fail('Already booked for that time.');
    if ($old) { q("UPDATE interviews SET status = 'rescheduled', marked_by = ?, marked_at = ? WHERE id = ?", [$by, $now, $old['id']]); cancelReminders((int) $old['id']); }
    /* the invite's UID stays with the interview through a move; SEQUENCE goes up (addition 8). Done by = the round's "who runs it" (addition 3). */
    $uid = $old ? ivUid($old) : 'hire-' . bin2hex(random_bytes(10)) . '@hiring-desk'; $seq = $old ? (int) $old['seq'] + 1 : 0;
    q('INSERT INTO interviews (app_id, loc_id, round_id, start, len, status, booked_by, booked_at, done_by, self, uid, seq, format) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $roundId, $start, $slot['len'], 'booked', $by, $now, (string) roundCfg($r)['who'], $self ? 1 : 0, $uid, $seq, $format]);
    $iv = one('SELECT * FROM interviews WHERE id = ?', [(int) db()->lastInsertId()]);
    if ($fromCall) q('INSERT INTO calls (app_id, loc_id, at, by, outcome, note) VALUES (?,?,?,?,?,?)', [$a['id'], $a['loc_id'], $now, $by, 'booked', '']);
    $set = ['status' => 'booked', 'round_id' => $roundId, 'next_at' => null, 'hold_until' => null, 'updated' => $now]; if ($a['booked_by'] === '') $set['booked_by'] = $by; if ($a['owner'] === '' && !$self) $set['owner'] = $by;
    if ($a['status'] === 'new') $set['processed_at'] = $now;
    $cols = implode(', ', array_map(fn($k) => "$k = ?", array_keys($set))); q("UPDATE applicants SET $cols WHERE id = ?", [...array_values($set), $a['id']]);
    $a2 = app((int) $a['id']); hist($a2, $by, $old ? 'rescheduled' : 'booked', ['round' => $r['name'], 'start' => $start] + ($format !== '' ? ['format' => IV_FORMATS[$format]] : []) + ($self ? ['by' => 'the applicant, from their link'] : []));
    /* a move sends "Rescheduled" (in person) or that format's own confirmation (it carries the new time and the Zoom details) */
    $conf = $format !== '' ? fmtTpl((int) $a['loc_id'], $roundId, $format) : ($old ? 'rescheduled' : 'booked:' . $roundId);
    queueMsg($a2, $conf, $by, $iv, null, ['ics' => icsFor($iv, 'REQUEST')]);
    $remK = $format !== '' && val('SELECT 1 FROM templates WHERE loc_id = ? AND tkey = ?', [$a['loc_id'], fmtTpl((int) $a['loc_id'], $roundId, $format, 'reminder')]) ? fmtTpl((int) $a['loc_id'], $roundId, $format, 'reminder') : 'reminder:' . $roundId;
    qAutoOnBook($a2, $roundId, (bool) $old, $by);
    /* reminders, at the location's times, while still ahead */
    $rem = locSettings($l)['reminders']; $tz = tzOf($l);
    if (($rem['dayBefore'] ?? '') !== '') { $d = (new DateTimeImmutable('@' . $start))->setTimezone($tz)->modify('-1 day'); [$hh, $mm] = array_map('intval', explode(':', $rem['dayBefore'])); $t = $d->setTime($hh, $mm)->getTimestamp(); if ($t > $now) queueMsg($a2, $remK, $by, $iv, $t); }
    if ((int) ($rem['hoursBefore'] ?? 0) > 0) { $t = $start - (int) $rem['hoursBefore'] * 3600; if ($t > $now) queueMsg($a2, $remK, $by, $iv, $t); }
    return $iv;
}
/* ---- the resume read ---- */
require_once __DIR__ . '/resume.php';
/* ---- resume batches (9 Dec 2026) ---- */
require_once __DIR__ . '/rqueue.php';
/* ---- the round questionnaire and alerts (9 Dec 2026) ---- */
require_once __DIR__ . '/questionnaire.php';
/* ---- the QR check-in (1 Jan 2027) ---- */
require_once __DIR__ . '/checkin-lib.php';
