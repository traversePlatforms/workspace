<?php
declare(strict_types=1);
/* One post calendar per company: the one-time move (2026-12-09). Run on the server from post-calendar-tools/ AFTER the instance-aware code
 * is up:   php split-move.php [--dry]
 * Under the original calendar's state lock and its runner lock (no page change and no runner pass in between), for Surge and Peak: their
 * client record (holds, roll forward, pins, connection), every one of their posts with its history, requests and approvals, the pictures
 * and request photos those posts use (copied into the new calendar's media/ and reqphotos/, the post addresses pointed there), their own
 * Page token (private/client-<id>.json), their history lines from events.log, and the editor account (Claude drafts, same code) go into
 * their own data folder; then they are taken out of the original state. Traverse gets its own calendar with a Traverse client and no Page
 * (nothing can post). Refuses if a new calendar already has a state. Prints counts only (no codes, no tokens). The pictures stay in the
 * original media/ as well (nothing deleted). */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('PC', 1);
putenv('PC_INSTANCE=sixfold');
require __DIR__ . '/lib.php';
$dry = in_array('--dry', $argv, true);
$SITE = PC_SITE; $OLD = PC_DATA; $OLDPUB = PC_INSTANCES['sixfold']['public'];
$oldMedia = $SITE . '/public_html/' . $OLDPUB . '/media';
foreach (['surge', 'peak', 'traverse'] as $co) if (is_file($SITE . '/' . PC_INSTANCES[$co]['data'] . '/state.json')) { fwrite(STDERR, "$co already has a state: stop\n"); exit(1); }
$rl = fopen($OLD . '/runner.lock', 'c'); if (!$rl || !flock($rl, LOCK_EX)) { fwrite(STDERR, "runner lock\n"); exit(1); }
$acc = pcJread('accounts.json', ['codes' => []]); $editor = array_filter((array) $acc['codes'], fn($a) => ($a['role'] ?? '') === 'editor');
$events = @file($OLD . '/events.log', FILE_IGNORE_NEW_LINES) ?: [];
$mediaFiles = array_values(array_filter(scandir($oldMedia) ?: [], fn($f) => $f[0] !== '.' && is_file($oldMedia . '/' . $f)));
try { $report = pcMutate(function (array &$S) use ($dry, $SITE, $OLD, $OLDPUB, $oldMedia, $editor, $events, $mediaFiles) {
    $rep = [];
    foreach (['surge', 'peak'] as $co) {
        $I = PC_INSTANCES[$co]; $D = $SITE . '/' . $I['data']; $M = $SITE . '/public_html/' . $I['public'] . '/media';
        if (!isset($S['clients'][$co])) throw new RuntimeException("no $co client");
        $posts = array_filter($S['posts'], fn($p) => $p['client'] === $co);
        foreach ($posts as $p) if (in_array($p['status'], ['publishing', 'approved'], true)) throw new RuntimeException("$co has a post " . $p['status'] . ' (' . $p['id'] . '): stop');
        $blob = json_encode([$S['clients'][$co], $posts], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $media = array_values(array_filter($mediaFiles, fn($f) => str_contains($blob, $f)));
        $req = []; foreach ($posts as $p) foreach ((array) ($p['requests'] ?? []) as $r) foreach ((array) ($r['photos'] ?? []) as $x) if (!empty($x['file'])) $req[] = (string) $x['file'];
        $ev = array_values(array_filter($events, function ($l) use ($co) { $j = json_decode($l, true); return is_array($j) && (($j['client'] ?? '') === $co || (($j['t'] ?? '') === 'client' && ($j['id'] ?? '') === $co)); }));
        $newPosts = json_decode(str_replace('/' . $OLDPUB . '/media/', '/' . $I['public'] . '/media/', json_encode($posts, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)), true);
        $state = ['clients' => [$co => $S['clients'][$co]], 'posts' => $newPosts];
        $rep[$co] = ['posts' => count($posts), 'byStatus' => array_count_values(array_map(fn($p) => $p['status'], $posts)), 'media' => count($media), 'reqphotos' => count($req), 'events' => count($ev),
            'holds' => array_keys((array) ($S['clients'][$co]['holds'] ?? [])), 'roll' => !empty($S['clients'][$co]['roll']), 'ownToken' => is_file($OLD . '/private/client-' . $co . '.json')];
        if ($dry) continue;
        foreach ([$D, $D . '/private', $D . '/reqphotos'] as $d) { if (!is_dir($d)) mkdir($d, 0700, true); chmod($d, 0700); }
        if (!is_dir($M)) mkdir($M, 0755, true);
        foreach ($media as $f) if (!copy($oldMedia . '/' . $f, $M . '/' . $f)) throw new RuntimeException("copy $f");
        foreach (array_unique($req) as $f) if (is_file($OLD . '/reqphotos/' . $f)) copy($OLD . '/reqphotos/' . $f, $D . '/reqphotos/' . $f);
        if (is_file($OLD . '/private/client-' . $co . '.json')) { copy($OLD . '/private/client-' . $co . '.json', $D . '/private/client-' . $co . '.json'); chmod($D . '/private/client-' . $co . '.json', 0600); }
        file_put_contents($D . '/events.log', $ev ? implode("\n", $ev) . "\n" : ''); chmod($D . '/events.log', 0640);
        file_put_contents($D . '/accounts.json', json_encode(['codes' => $editor], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)); chmod($D . '/accounts.json', 0600);
        $j = json_encode($state, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        if (!$j || file_put_contents($D . '/state.json.tmp', $j) !== strlen($j) || !rename($D . '/state.json.tmp', $D . '/state.json')) throw new RuntimeException("write $co state");
        chmod($D . '/state.json', 0640);
        file_put_contents($D . '/events.log', json_encode(['t' => 'client', 'id' => $co, 'by' => 'server (split)', 'what' => 'moved into its own post calendar (Matthew 9 Dec 2026)', 'at' => time()]) . "\n", FILE_APPEND);
        foreach (array_keys($posts) as $id) unset($S['posts'][$id]);
        unset($S['clients'][$co]);
        if (is_file($OLD . '/private/client-' . $co . '.json')) rename($OLD . '/private/client-' . $co . '.json', $OLD . '/private/moved-client-' . $co . '.json.bak');
    }
    /* Traverse: its own calendar, a client with no Page (nothing can post until Matthew connects one) */
    $I = PC_INSTANCES['traverse']; $D = $SITE . '/' . $I['data'];
    $rep['traverse'] = ['posts' => 0, 'client' => 'made, no Page'];
    if (!$dry) {
        foreach ([$D, $D . '/private'] as $d) { if (!is_dir($d)) mkdir($d, 0700, true); chmod($d, 0700); }
        $c = ['id' => 'traverse', 'name' => 'Traverse', 'color' => '#13294b', 'page_id' => '', 'page_name' => '', 'ig_id' => '', 'ig_user' => '', 'conn' => 'pipeline', 'slots' => [], 'rules' => '', 'archived' => false, 'created' => ['by' => 'server (split)', 'at' => time()]];
        file_put_contents($D . '/state.json', json_encode(['clients' => ['traverse' => $c], 'posts' => (object) []], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)); chmod($D . '/state.json', 0640);
        file_put_contents($D . '/accounts.json', json_encode(['codes' => $editor], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)); chmod($D . '/accounts.json', 0600);
        file_put_contents($D . '/events.log', json_encode(['t' => 'client', 'id' => 'traverse', 'by' => 'server (split)', 'what' => 'its own post calendar (Matthew 9 Dec 2026)', 'at' => time()]) . "\n"); chmod($D . '/events.log', 0640);
    }
    $rep['sixfoldLeft'] = ['clients' => array_keys($S['clients']), 'posts' => count($S['posts'])];
    if ($dry) throw new DryRun(json_encode($rep));
    return $rep;
}); } catch (DryRun $e) { echo "DRY RUN (nothing changed):\n", json_encode(json_decode($e->getMessage()), JSON_PRETTY_PRINT), "\n"; exit(0); }
echo json_encode($report, JSON_PRETTY_PRINT), "\n";
class DryRun extends RuntimeException {}
