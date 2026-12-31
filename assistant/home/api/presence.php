<?php
declare(strict_types=1);
/* A consulting client's page (31 Dec 2026, Matthew: "with the consulting make sure theres a section for the analytics and metrics of their
   online presence similar to what we have for peak but obviously just from what we can since i know we arent connected to their back end";
   later that day: "How can we build out this consulting page so it has everything i need": scores, website health, game plan, what
   she has shared, meeting notes, a report for Angelica). The page /home-bb5624/consulting/?c=<client> reads this.
   Data, beside public_html in consulting-presence-data/ (0700):
     clients.json        the clients: card, manual fields, docs, what she has shared, game plan (sent by the snapshot job from
                         traverse/consulting/presence/clients.json; `node snapshot.mjs --config-only` sends it alone)
     <client>.jsonl      one line per weekly snapshot of the public pages (sent by the cloud machine's job; this file only reads it)
     <client>-manual.jsonl  the numbers no automated read can get (Google, Instagram, Yelp), typed in by Matthew here: one line per entry,
                         {k, n, date, at}; a later entry for the same field and date replaces the earlier one when read
     <client>-state.json Matthew's plan states, ticks and notes (0600, written under a lock): {plan: {id: {s, date, at}},
                         shared: {id: {date, at}}, notes: [{id, date, text, next, at, edited}]}
   GET  ?c=<client>                                {ok, client, runs (oldest first, last 104), manual: {fields, entries}, state}
   POST ?c=<client>&a=manual  {k, n, date}         adds a typed-in number
   POST ?c=<client>&a=state   {id, s}                       sets a recommendation's state: suggested (the start; clears it), shared, doing,
                                                            done or skipped; the day it changed is kept
   POST ?c=<client>&a=tick    {list: shared, id, on}        ticks or unticks something she has shared (information, never a login)
   Matthew is consulting only (31 Dec 2026): the plan is recommendations she carries out; nothing here is a login to her accounts.
   POST ?c=<client>&a=note    {id?, date, text, next}       adds a meeting note, or edits one (id given)
   POST ?c=<client>&a=notedel {id}                          deletes a meeting note
   Every POST: header X-Presence: 1, same origin. Only for Matthew's one sign-in (owner-signin/owner.php); anyone else gets 401.
   Never estimates: a number not read is not there. */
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
if (!preg_match('/^[a-z0-9]{2,30}$/', $c)) prOut(['ok' => false, 'error' => 'No such client.'], 404);   /* the key never holds a / or a dot */
$C = json_decode((string) @file_get_contents($D . '/clients.json'), true);
$cl = is_array($C) && is_array($C[$c] ?? null) ? $C[$c] : null;
if ($cl === null) prOut(['ok' => false, 'error' => 'No numbers for this client yet.'], 404);
$fields = [];
foreach ((array) ($cl['manual'] ?? []) as $f) if (is_array($f) && preg_match('/^[a-z0-9_]{2,40}$/', (string) ($f['k'] ?? ''))) $fields[$f['k']] = $f;
/* the ids that can be ticked, from the config */
$ids = ['plan' => [], 'shared' => []];
foreach ((array) ($cl['plan']['phases'] ?? []) as $p) foreach ((array) ($p['items'] ?? []) as $it) if (preg_match('/^[a-z0-9_]{2,40}$/', (string) ($it['id'] ?? ''))) $ids['plan'][$it['id']] = 1;
foreach ((array) ($cl['shared']['items'] ?? []) as $it) if (preg_match('/^[a-z0-9_]{2,40}$/', (string) ($it['id'] ?? ''))) $ids['shared'][$it['id']] = 1;
const PR_STATES = ['suggested', 'shared', 'doing', 'done', 'skipped'];

function prLines(string $f, int $max): array {
    $o = []; $fh = @fopen($f, 'r'); if (!$fh) return $o;
    while (($l = fgets($fh)) !== false) { $j = json_decode($l, true); if (is_array($j)) { $o[] = $j; if (count($o) > $max) array_shift($o); } }
    fclose($fh); return $o;
}
function prDay(string $d, bool $past = true): bool {
    return (bool) preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && checkdate((int) substr($d, 5, 2), (int) substr($d, 8, 2), (int) substr($d, 0, 4))
        && $d >= '2020-01-01' && (!$past || $d <= date('Y-m-d')) && $d <= '2100-12-31';
}
function prText($s, int $max): ?string {   /* plain text, no control characters but new lines; null when too long */
    $s = str_replace(["\r\n", "\r"], "\n", trim((string) $s));
    $s = (string) preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', $s);
    return mb_strlen($s) > $max ? null : $s;
}
function prState(string $f): array {
    $j = json_decode((string) @file_get_contents($f), true); $j = is_array($j) ? $j : [];
    return ['plan' => is_array($j['plan'] ?? null) ? $j['plan'] : [], 'shared' => is_array($j['shared'] ?? null) ? $j['shared'] : [], 'notes' => is_array($j['notes'] ?? null) ? array_values($j['notes']) : []];
}
$mf = $D . '/' . $c . '-manual.jsonl';
$sf = $D . '/' . $c . '-state.json';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (($_SERVER['HTTP_X_PRESENCE'] ?? '') !== '1') prOut(['ok' => false, 'error' => 'Bad request.'], 400);
    $or = (string) ($_SERVER['HTTP_ORIGIN'] ?? ''); $me = 'https://' . (string) ($_SERVER['HTTP_HOST'] ?? '');
    if ($or !== '' && $or !== $me && !($TEST && preg_match('#^http://127\.0\.0\.1:\d+$#', $or))) prOut(['ok' => false, 'error' => 'Bad request.'], 403);
    $raw = (string) file_get_contents('php://input');
    if (strlen($raw) > 20000) prOut(['ok' => false, 'error' => 'That is too long.'], 400);
    $B = json_decode($raw, true); if (!is_array($B)) $B = [];
    if (!is_dir($D)) prOut(['ok' => false, 'error' => 'No numbers for this client yet.'], 404);
    $a = (string) ($_GET['a'] ?? '');
    if ($a === 'manual') {
        $k = (string) ($B['k'] ?? ''); $f = $fields[$k] ?? null;
        if ($f === null) prOut(['ok' => false, 'error' => 'Unknown number.'], 400);
        $n = $B['n'] ?? null;
        if (!is_numeric($n)) prOut(['ok' => false, 'error' => 'Type a number.'], 400);
        $n = (float) $n; $max = isset($f['max']) ? (float) $f['max'] : 10000000;
        if ($n < 0 || $n > $max) prOut(['ok' => false, 'error' => 'That number is out of range (0 to ' . $max . ').'], 400);
        $n = isset($f['dec']) ? round($n, (int) $f['dec']) : round($n);
        $date = (string) ($B['date'] ?? '');
        if (!prDay($date)) prOut(['ok' => false, 'error' => 'Pick the date you read it (not in the future).'], 400);
        $line = json_encode(['k' => $k, 'n' => $n, 'date' => $date, 'at' => date('c')], JSON_UNESCAPED_SLASHES) . "\n";
        $new = !is_file($mf);
        if (@file_put_contents($mf, $line, FILE_APPEND | LOCK_EX) === false) prOut(['ok' => false, 'error' => 'Could not save it.'], 500);
        if ($new) @chmod($mf, 0600);
    } elseif (in_array($a, ['state', 'tick', 'note', 'notedel'], true)) {
        /* check the request before taking the lock */
        if ($a === 'state') {
            $id = (string) ($B['id'] ?? ''); $st = (string) ($B['s'] ?? '');
            if (!isset($ids['plan'][$id])) prOut(['ok' => false, 'error' => 'Unknown item.'], 400);
            if (!in_array($st, PR_STATES, true)) prOut(['ok' => false, 'error' => 'Unknown state.'], 400);
        } elseif ($a === 'tick') {
            $list = (string) ($B['list'] ?? ''); $id = (string) ($B['id'] ?? '');
            if ($list !== 'shared' || !isset($ids['shared'][$id])) prOut(['ok' => false, 'error' => 'Unknown item.'], 400);
            $on = ($B['on'] ?? null) === true;
        } else {
            $nid = (string) ($B['id'] ?? '');
            if ($nid !== '' && !preg_match('/^n[a-f0-9]{10}$/', $nid)) prOut(['ok' => false, 'error' => 'Unknown note.'], 400);
            if ($a === 'notedel' && $nid === '') prOut(['ok' => false, 'error' => 'Unknown note.'], 400);
            if ($a === 'note') {
                $date = (string) ($B['date'] ?? ''); $text = prText($B['text'] ?? '', 6000); $next = prText($B['next'] ?? '', 3000);
                if (!prDay($date, false)) prOut(['ok' => false, 'error' => 'Pick the meeting date.'], 400);
                if ($text === null || $next === null) prOut(['ok' => false, 'error' => 'That note is too long.'], 400);
                if ($text === '' && $next === '') prOut(['ok' => false, 'error' => 'Write the note first.'], 400);
            }
        }
        $lk = @fopen($sf . '.lock', 'c'); if ($lk === false) prOut(['ok' => false, 'error' => 'Could not save it.'], 500);
        @chmod($sf . '.lock', 0600); flock($lk, LOCK_EX);
        $S = prState($sf);
        if ($a === 'state') {
            if ($st === 'suggested') unset($S['plan'][$id]);
            elseif (($S['plan'][$id]['s'] ?? '') !== $st) $S['plan'][$id] = ['s' => $st, 'date' => date('Y-m-d'), 'at' => date('c')];
        } elseif ($a === 'tick') {
            if ($on) { if (!isset($S[$list][$id])) $S[$list][$id] = ['date' => date('Y-m-d'), 'at' => date('c')]; }
            else unset($S[$list][$id]);
        } else {
            $at = -1; foreach ($S['notes'] as $i => $n) if (($n['id'] ?? '') === $nid) $at = $i;
            if ($nid !== '' && $at < 0) { flock($lk, LOCK_UN); prOut(['ok' => false, 'error' => 'That note is not there any more.'], 404); }
            if ($a === 'notedel') array_splice($S['notes'], $at, 1);
            elseif ($at >= 0) $S['notes'][$at] = array_merge($S['notes'][$at], ['date' => $date, 'text' => $text, 'next' => $next, 'edited' => date('c')]);
            else {
                if (count($S['notes']) >= 1000) { flock($lk, LOCK_UN); prOut(['ok' => false, 'error' => 'Too many notes.'], 400); }
                $S['notes'][] = ['id' => 'n' . bin2hex(random_bytes(5)), 'date' => $date, 'text' => $text, 'next' => $next, 'at' => date('c')];
            }
        }
        $tmp = $sf . '.new';
        $ok = @file_put_contents($tmp, json_encode($S, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) !== false && @chmod($tmp, 0600) && @rename($tmp, $sf);
        flock($lk, LOCK_UN); fclose($lk);
        if (!$ok) prOut(['ok' => false, 'error' => 'Could not save it.'], 500);
    } else prOut(['ok' => false, 'error' => 'Bad request.'], 400);
}

/* manual entries: one per field and date, the latest typed wins; oldest date first */
$E = [];
foreach (prLines($mf, 5000) as $e) { $k = (string) ($e['k'] ?? ''); if (!isset($fields[$k]) || !is_numeric($e['n'] ?? null)) continue; $E[$k . '|' . (string) ($e['date'] ?? '')] = ['k' => $k, 'n' => $e['n'] + 0, 'date' => (string) $e['date']]; }
$E = array_values($E); usort($E, fn($a, $b) => strcmp($a['date'], $b['date']));
$S = prState($sf);
foreach (['plan', 'shared'] as $L) $S[$L] = array_intersect_key($S[$L], $ids[$L]);   /* a job taken out of the config drops out */
$notes = $S['notes']; usort($notes, fn($a, $b) => strcmp(($b['date'] ?? '') . ($b['at'] ?? ''), ($a['date'] ?? '') . ($a['at'] ?? '')));   /* newest first */
$S['notes'] = $notes;
$pub = ['k' => $c, 'name' => (string) ($cl['name'] ?? $c), 'since' => (string) ($cl['since'] ?? ''), 'site' => (string) ($cl['site']['home'] ?? ''), 'facebook' => (string) ($cl['facebook'] ?? ''),
    'card' => is_array($cl['card'] ?? null) ? $cl['card'] : null, 'docs' => array_values((array) ($cl['docs'] ?? [])),
    'shared' => array_values((array) ($cl['shared']['items'] ?? [])), 'plan' => array_values((array) ($cl['plan']['phases'] ?? []))];
prOut(['ok' => true, 'asOf' => date('Y-m-d H:i'), 'today' => date('Y-m-d'), 'client' => $pub, 'runs' => prLines($D . '/' . $c . '.jsonl', 104),
    'manual' => ['fields' => array_values($fields), 'entries' => $E], 'state' => $S]);
