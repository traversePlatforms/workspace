<?php
declare(strict_types=1);
/* The to-do card on the main Traverse home (12 Dec 2026, Matthew: "add some stats like we do for peak, that has like to do I need to do for
   each company etc."). Matthew's own counts from files this server already holds, read only (nothing here writes any app's data):
     posts      drafts waiting for an approver's OK in each company's Posts app (state.json; a draft with an open change request waits on the
                editor, so it is left out, as the app itself counts it). Sixfold: newsletters only (this count leaves Sixfold's social posts
                out; every newsletter issue is Matthew's own approval. 12 Dec 2026: Jen no longer approves Sixfold's posts).
     prospects  the Traverse Prospect Desk (events.log replayed for status, next step and warm-reply flags only): follow-ups due today or
                late, and warm replies flagged for him on companies not yet moved on from the first stages.
   Peak's lines come to the page from the Peak app itself (its own sign-in), not from here.
   Only for Matthew's one sign-in (owner-signin/owner.php: his Peak app or J.A.R.V.I.S. sign-in in this browser); anyone else gets 401.
   A count that can't be had is null (the page leaves it out), never 0. Live at /home-bb5624/api/todo.php (assistant/home/deploy.sh). */
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('X-Content-Type-Options: nosniff');
date_default_timezone_set('America/Denver');
$TEST = in_array(PHP_SAPI, ['cli', 'cli-server'], true);
$SITE = ($TEST ? (string) getenv('HOME_SITE') : '') ?: dirname(__DIR__, 3);
$ownF = ($TEST ? (string) getenv('OWNER_SIGNIN') : '') ?: $SITE . '/owner-signin/owner.php';
if (is_file($ownF)) require_once $ownF;
if (!function_exists('ownAnchor') || ownAnchor('home-bb5624') === null) { http_response_code(401); exit('{"ok":false,"signin":true}'); }

function tdJson(string $f) { $s = @file_get_contents($f); if ($s === false) return null; $j = json_decode($s, true); return is_array($j) ? $j : null; }
/* drafts waiting for an OK in one Posts app; $nlOnly: newsletters only */
function tdPosts(string $dir, string $client, bool $nlOnly): ?array {
    if (!is_dir($dir)) return null;
    $S = is_file($dir . '/state.json') ? tdJson($dir . '/state.json') : ['posts' => []];   /* no state yet: a new calendar, nothing in it */
    if (!is_array($S)) return null;
    $n = 0;
    foreach ((array) ($S['posts'] ?? []) as $p) {
        if (!is_array($p) || ($p['client'] ?? '') !== $client || ($p['status'] ?? '') !== 'draft') continue;
        if ($nlOnly && ($p['type'] ?? '') !== 'newsletter') continue;
        $open = false; foreach ((array) ($p['requests'] ?? []) as $r) if (is_array($r) && empty($r['answered'])) $open = true;
        if (!$open) $n++;
    }
    return ['n' => $n];
}
/* the Prospect Desk's follow-ups due and warm replies */
function tdProspects(string $dir): ?array {
    $f = $dir . '/events.log'; $fh = @fopen($f, 'r'); if (!$fh) return null;
    $L = [];
    while (($line = fgets($fh)) !== false) {
        if (strpos($line, '"t":"status"') === false && strpos($line, '"t":"next"') === false && strpos($line, '"t":"warm"') === false) continue;
        $r = json_decode($line, true); if (!is_array($r)) continue;
        $id = (string) ($r['id'] ?? ''); if ($id === '') continue;
        $t = (string) ($r['t'] ?? '');
        if ($t === 'status') $L[$id]['status'] = (string) ($r['status'] ?? '');
        elseif ($t === 'next') $L[$id]['next'] = is_array($r['next'] ?? null) ? (string) ($r['next']['date'] ?? '') : '';
        elseif ($t === 'warm') $L[$id]['warm'] = true;
    }
    fclose($fh);
    $today = date('Y-m-d'); $due = 0; $late = 0; $warm = 0;
    foreach ($L as $x) {
        $st = (string) ($x['status'] ?? 'new');
        $d = (string) ($x['next'] ?? '');
        if ($d !== '' && $d <= $today && !in_array($st, ['notnow', 'no', 'customer'], true)) { $due++; if ($d < $today) $late++; }
        if (!empty($x['warm']) && in_array($st, ['new', 'emailed', 'called', 'nextdoor'], true)) $warm++;
    }
    return ['due' => ['n' => $due, 'late' => $late], 'warm' => ['n' => $warm]];
}
$o = ['ok' => true, 'asOf' => date('Y-m-d H:i')];
$o['posts'] = [
    'peak' => tdPosts($SITE . '/post-calendar-peak-data', 'peak', false),
    'surge' => tdPosts($SITE . '/post-calendar-surge-data', 'surge', false),
    'traverse' => tdPosts($SITE . '/post-calendar-traverse-data', 'traverse', false),
    'sixfold_nl' => tdPosts($SITE . '/post-calendar-data', 'sixfold', true),
];
$o['prospects'] = tdProspects($SITE . '/traverse-prospects-data');
/* 12 Dec: the Full to-do list widget: open items per lane in TASKS.md, counts only, sent by register-counts.mjs from the VM every 30 min */
$R = tdJson($SITE . '/home-private/register.json'); $o['register'] = is_array($R) && isset($R['open']) ? $R : null;
echo json_encode($o);
