<?php
declare(strict_types=1);
/* Outbox automations: every Light email renders byte for byte as it did before full design (7 Dec 2026).
   php light-golden.php <assembled auto/lib.php> [--write]
   Sets up every seed (demo, peak, traverse, sixfold) on a throwaway data folder (OA_DATA), gives each workspace a fixed secret, and builds every
   step's current email and every library template for two made-up people (one with a first name, one without). The sha256 of each HTML and
   plain-text copy is compared with light-golden.json, which was written from the code as it stood before full design (commit 7f1e21a5).
   --write rewrites the fixture (only ever from the old code). Prints "ok <what>" or "FAIL <what>". Nothing sends.
   Opens and clicks (7 Dec 2026, PK-45): a sent email is the built one plus tracking. For every email here, the tracked copy (a fixed id) is
   checked to differ from the built one ONLY by the open image and the wrapped links (take them out: byte for byte the same), with every
   unsubscribe, mailto, tel, sign-in and pay link left as it was; and its hashes are pinned in light-golden-tracked.json
   (--write-tracked writes that file only; light-golden.json, the emails as built, is never touched by it). */
require $argv[1];
$write = in_array('--write', $argv, true); $writeT = in_array('--write-tracked', $argv, true);
$tid = str_repeat('7e', 10); $tout = []; $tbad = []; $nWrapped = 0; $nKept = 0; $kinds = [];
/* the tracked copy differs from the built one only by the open image and the wrapped links */
$tchk = function (array $W, array $m, string $key) use ($tid, &$tout, &$tbad, &$nWrapped, &$nKept, &$kinds) {
    [$tm, $links, $skipped] = oaTrackWrap($W, $m, $tid);
    $back = str_replace(oaTrackPixel($W, $tid), '', $tm['html']); $bt = $tm['text'];
    foreach ($links as $n => $u) { $back = str_replace(oaH(oaTrackLinkUrl($W, $tid, $n, $u)), oaH($u), $back); $bt = str_replace(oaTrackLinkUrl($W, $tid, $n, $u), $u, $bt); }
    $ok = $back === $m['html'] && $bt === $m['text'] && $tm['headers'] === $m['headers'] && substr_count($tm['html'], '/o.php?') === 1
        && str_contains($tm['html'], 'href="' . oaH($m['unsubUrl']) . '"') && isset($skipped[$m['unsubUrl']]);
    foreach ($skipped as $u => $why) { if (!str_contains($tm['html'], 'href="' . oaH($u) . '"') && !str_contains($tm['text'], $u)) $ok = false; $kinds[$why] = 1; }
    if (!$ok) $tbad[] = $key; $nWrapped += count($links); $nKept += count($skipped);
    $tout[$key] = hash('sha256', $tm['html']) . ' ' . hash('sha256', $tm['text']);
};
$P = 0; $F = 0;
function t(bool $c, string $w): void { global $P, $F; if ($c) { $P++; echo "ok $w\n"; } else { $F++; echo "FAIL $w\n"; } }
@mkdir(oaData() . '/ws', 0700, true);
$people = [['id' => 'p1', 'email' => 'alex@example.com', 'first_name' => 'Alex', 'class_time' => '6 pm', 'plan_name' => 'Starter'], ['id' => 'p2', 'email' => 'sam@example.com', 'first_name' => '']];
$out = [];
foreach (['demo', 'peak', 'traverse', 'sixfold'] as $seed) {
    oaSeed($seed);
    $id = (string) oaJsonFile(dirname($argv[1]) . '/seed/' . $seed . '.json')['workspace']['id'];
    $W = oaWs($id); $W['secret'] = str_repeat('cd', 24); oaWsSave($W); $W = oaWs($id);
    foreach (oaAutos($id) as $a) foreach ($a['steps'] as $s) {
        if (($s['ch'] ?? 'email') === 'sms') continue;
        $v = oaStepCur($s);
        foreach ($people as $p) {
            $m = oaMessage($W, $a, $s, $v, $p, ['class_time' => (string) ($p['class_time'] ?? ''), 'plan_name' => (string) ($p['plan_name'] ?? '')]);
            $out[$id . '/' . $a['id'] . '/' . $s['id'] . '/' . $p['id']] = hash('sha256', $m['html']) . ' ' . hash('sha256', $m['text']) . ' ' . hash('sha256', json_encode($m['headers']));
            $tchk($W, $m, $id . '/' . $a['id'] . '/' . $s['id'] . '/' . $p['id']);
        }
    }
    foreach (oaLibrary() as $t) foreach ($t['steps'] as $s) {
        $v = ['v' => 1, 'subject' => (string) $s['subject'], 'pre' => (string) ($s['pre'] ?? ''), 'blocks' => (array) $s['blocks']];
        $m = oaMessage($W, ['id' => 'lib-' . $t['key']], $s, $v, $people[0], []);
        $out[$id . '/library/' . $t['key'] . '/' . $s['id']] = hash('sha256', $m['html']) . ' ' . hash('sha256', $m['text']);
        $tchk($W, $m, $id . '/library/' . $t['key'] . '/' . $s['id']);
    }
}
$tfx = __DIR__ . '/light-golden-tracked.json';
if ($writeT) { file_put_contents($tfx, json_encode($tout, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n"); echo 'wrote ' . count($tout) . " tracked emails\n"; exit(0); }
$fx = __DIR__ . '/light-golden.json';
if ($write) { file_put_contents($fx, json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n"); echo 'wrote ' . count($out) . " emails\n"; exit(0); }
$old = json_decode((string) file_get_contents($fx), true);
t(is_array($old) && count($old) > 100, 'the fixture holds the old emails (' . (is_array($old) ? count($old) : 0) . ')');
$diff = []; foreach ((array) $old as $k => $h) if (($out[$k] ?? null) !== $h) $diff[] = $k;
t(!$diff, 'every Light email (HTML, plain text, headers) is byte-identical to before full design: ' . count($old) . ' checked' . ($diff ? '; changed: ' . implode(', ', array_slice($diff, 0, 5)) : ''));
t(!$tbad, 'tracking: every one of ' . count($tout) . ' emails differs from the built email ONLY by the open image and the wrapped links (' . $nWrapped . ' links wrapped; ' . $nKept . ' left as they were: ' . implode(', ', array_keys($kinds)) . ')' . ($tbad ? '; not so: ' . implode(', ', array_slice($tbad, 0, 5)) : ''));
t(isset($kinds['unsubscribe']) && $nWrapped > 0, 'tracking: the unsubscribe link is left alone in every email, and links are wrapped');
$told = json_decode((string) @file_get_contents($tfx), true); $td = []; foreach ((array) $told as $k => $h) if (($tout[$k] ?? null) !== $h) $td[] = $k;
t(is_array($told) && count($told) === count($tout) && !$td, 'tracking: every tracked email is byte-identical to the pinned tracked copy (light-golden-tracked.json, ' . (is_array($told) ? count($told) : 0) . ')' . ($td ? '; changed: ' . implode(', ', array_slice($td, 0, 5)) : ''));
echo "$P passed, $F failed\n"; exit($F ? 1 : 0);
