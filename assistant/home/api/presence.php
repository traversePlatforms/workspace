<?php
declare(strict_types=1);
/* A consulting client's online numbers (31 Dec 2026, Matthew: "with the consulting make sure theres a section for the analytics and metrics of
   their online presence similar to what we have for peak but obviously just from what we can since i know we arent connected to their back
   end"). The page /home-bb5624/consulting/?c=<client> reads this.
   Data, beside public_html in consulting-presence-data/ (0700):
     clients.json        the clients and their manual fields (sent by the snapshot job, traverse/consulting/presence/clients.json)
     <client>.jsonl      one line per weekly snapshot of the public pages (sent by the cloud machine's job; this file only reads it)
     <client>-manual.jsonl  the numbers no automated read can get (Google, Instagram, Yelp), typed in by Matthew here: one line per entry,
                         {k, n, date, at}; a later entry for the same field and date replaces the earlier one when read
   GET  ?c=<client>                  {ok, client, runs (oldest first, last 104), manual: {fields, entries}}
   POST ?c=<client>&a=manual {k, n, date}   adds an entry (header X-Presence: 1, same origin)
   Only for Matthew's one sign-in (owner-signin/owner.php); anyone else gets 401. Never estimates: a number not read is not there. */
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff');
date_default_timezone_set('America/Denver');
$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$SITE = ($TEST ? (string) getenv('HOME_SITE') : '') ?: dirname(__DIR__, 3);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
function prOut(array $o, int $code = 200): void { http_response_code($code); echo json_encode($o, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
if (!function_exists('ownAnchor') || ownAnchor('home-bb5624') === null) prOut(['ok' => false, 'signin' => true], 401);

$D = $SITE . '/consulting-presence-data';
$c = (string) ($_GET['c'] ?? '');
if (!preg_match('/^[a-z0-9]{2,30}$/', $c)) prOut(['ok' => false, 'error' => 'No such client.'], 404);
$C = json_decode((string) @file_get_contents($D . '/clients.json'), true);
$cl = is_array($C) && is_array($C[$c] ?? null) ? $C[$c] : null;
if ($cl === null) prOut(['ok' => false, 'error' => 'No numbers for this client yet.'], 404);
$fields = [];
foreach ((array) ($cl['manual'] ?? []) as $f) if (is_array($f) && preg_match('/^[a-z0-9_]{2,40}$/', (string) ($f['k'] ?? ''))) $fields[$f['k']] = $f;

function prLines(string $f, int $max): array {
    $o = []; $fh = @fopen($f, 'r'); if (!$fh) return $o;
    while (($l = fgets($fh)) !== false) { $j = json_decode($l, true); if (is_array($j)) { $o[] = $j; if (count($o) > $max) array_shift($o); } }
    fclose($fh); return $o;
}
$mf = $D . '/' . $c . '-manual.jsonl';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (($_SERVER['HTTP_X_PRESENCE'] ?? '') !== '1') prOut(['ok' => false, 'error' => 'Bad request.'], 400);
    $or = (string) ($_SERVER['HTTP_ORIGIN'] ?? ''); $me = 'https://' . (string) ($_SERVER['HTTP_HOST'] ?? '');
    if ($or !== '' && $or !== $me && !($TEST && preg_match('#^http://127\.0\.0\.1:\d+$#', $or))) prOut(['ok' => false, 'error' => 'Bad request.'], 403);
    if (($_GET['a'] ?? '') !== 'manual') prOut(['ok' => false, 'error' => 'Bad request.'], 400);
    $B = json_decode((string) file_get_contents('php://input'), true); if (!is_array($B)) $B = [];
    $k = (string) ($B['k'] ?? ''); $f = $fields[$k] ?? null;
    if ($f === null) prOut(['ok' => false, 'error' => 'Unknown number.'], 400);
    $n = $B['n'] ?? null;
    if (!is_numeric($n)) prOut(['ok' => false, 'error' => 'Type a number.'], 400);
    $n = (float) $n; $max = isset($f['max']) ? (float) $f['max'] : 10000000;
    if ($n < 0 || $n > $max) prOut(['ok' => false, 'error' => 'That number is out of range (0 to ' . $max . ').'], 400);
    $n = isset($f['dec']) ? round($n, (int) $f['dec']) : round($n);
    $date = (string) ($B['date'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !checkdate((int) substr($date, 5, 2), (int) substr($date, 8, 2), (int) substr($date, 0, 4)) || $date > date('Y-m-d') || $date < '2020-01-01')
        prOut(['ok' => false, 'error' => 'Pick the date you read it (not in the future).'], 400);
    if (!is_dir($D)) prOut(['ok' => false, 'error' => 'No numbers for this client yet.'], 404);
    $line = json_encode(['k' => $k, 'n' => $n, 'date' => $date, 'at' => date('c')], JSON_UNESCAPED_SLASHES) . "\n";
    $new = !is_file($mf);
    if (@file_put_contents($mf, $line, FILE_APPEND | LOCK_EX) === false) prOut(['ok' => false, 'error' => 'Could not save it.'], 500);
    if ($new) @chmod($mf, 0600);
}

/* manual entries: one per field and date, the latest typed wins; oldest date first */
$E = [];
foreach (prLines($mf, 5000) as $e) { $k = (string) ($e['k'] ?? ''); if (!isset($fields[$k]) || !is_numeric($e['n'] ?? null)) continue; $E[$k . '|' . (string) ($e['date'] ?? '')] = ['k' => $k, 'n' => $e['n'] + 0, 'date' => (string) $e['date']]; }
$E = array_values($E); usort($E, fn($a, $b) => strcmp($a['date'], $b['date']));
$pub = ['k' => $c, 'name' => (string) ($cl['name'] ?? $c), 'since' => (string) ($cl['since'] ?? ''), 'site' => (string) ($cl['site']['home'] ?? ''), 'facebook' => (string) ($cl['facebook'] ?? '')];
prOut(['ok' => true, 'asOf' => date('Y-m-d H:i'), 'client' => $pub, 'runs' => prLines($D . '/' . $c . '.jsonl', 104),
    'manual' => ['fields' => array_values($fields), 'entries' => $E]]);
