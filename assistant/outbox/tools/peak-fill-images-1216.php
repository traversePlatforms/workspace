<?php
declare(strict_types=1);
/* Peak automations: the [IMAGE: ...] blanks filled with the real Peak logo and real Peak photos (16 Dec 2026, Matthew: "fill the logos and
   pick real peak photos. When she reviews the emails she needs to be able to see what it fully looks like").
   One-off maintenance script, run on the server with the live Outbox automations code; nothing here sends.

     php peak-fill-images-1216.php <path to auto/lib.php> store < store.json
         store.json: {"ws": "peak", "logo": {"name": "<file>.png", "b64": "..."}, "photos": {"<id>": "<base64 jpeg>", ...}}
         The logo goes into the workspace's assets folder (served by a.php?w=<ws>&f=<file>); each photo goes through oaPhotoStore, the same
         path as Cammie's own uploads (re-encoded by GD, no metadata, random name, served by a.php?w=<ws>&p=<file>). Prints the public URLs.
     php peak-fill-images-1216.php <path to auto/lib.php> fill [--dry] < fill.json
         fill.json: {"ws": "peak", "by": "...", "note": "...", "emails": [{"a": "<automation>", "s": <step index>, "v": <current version>,
         "fills": {"<blank key>": "https://..."}}]}
         Each email gets a NEW version exactly as api.php "fill" makes one (lib.php oaBlanksFill: only the blanks change; same brand guide).
         An automation waiting for approval keeps waiting; an Approved one would go back to Shadow (api.php $reopen); a Draft stays a Draft.
         Never approves anything. One save at the end. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require $argv[1];
$mode = $argv[2] ?? ''; $dry = in_array('--dry', $argv, true);
$in = json_decode((string) stream_get_contents(STDIN), true);
if (!is_array($in) || !oaSafeId((string) ($in['ws'] ?? ''))) { fwrite(STDERR, "bad input\n"); exit(2); }
$ws = (string) $in['ws'];
if (!oaWs($ws)) { fwrite(STDERR, "no such workspace\n"); exit(2); }

if ($mode === 'store') {
    @ini_set('memory_limit', '768M');
    $out = ['photos' => []];
    $L = (array) ($in['logo'] ?? []);
    if ($L) {
        $name = (string) $L['name'];
        if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.png$/', $name)) { fwrite(STDERR, "bad logo name\n"); exit(2); }
        $bytes = (string) base64_decode((string) $L['b64'], true);
        $sz = @getimagesizefromstring($bytes); if (!$sz || $sz[2] !== IMAGETYPE_PNG) { fwrite(STDERR, "logo is not a png\n"); exit(2); }
        $p = oaData() . '/ws/' . $ws . '/assets/' . $name;
        if (!is_file($p)) { $t = $p . '.tmp' . bin2hex(random_bytes(3)); file_put_contents($t, $bytes, LOCK_EX); chmod($t, 0600); rename($t, $p); }
        elseif (hash_file('sha256', $p) !== hash('sha256', $bytes)) { fwrite(STDERR, "a different $name is already there\n"); exit(1); }
        $out['logo'] = oaBase() . '/a.php?w=' . rawurlencode($ws) . '&f=' . rawurlencode($name);
    }
    foreach ((array) ($in['photos'] ?? []) as $id => $b64) {
        $r = oaPhotoStore($ws, (string) base64_decode((string) $b64, true));
        if (isset($r['error'])) { fwrite(STDERR, "photo $id: " . $r['error'] . "\n"); exit(1); }
        $out['photos'][$id] = $r['url'];
    }
    oaLog($ws, ['by' => (string) ($in['by'] ?? 'Claude'), 'what' => 'real Peak logo and ' . count($out['photos']) . ' Peak photos kept for the image blanks']);
    echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), "\n"; exit(0);
}

if ($mode === 'fill') {
    $by = (string) ($in['by'] ?? ''); $note = (string) ($in['note'] ?? '');
    if ($by === '') { fwrite(STDERR, "who is this by?\n"); exit(2); }
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $now = obNow(); $done = []; $err = 0;
    $designOf = fn(array $old) => array_intersect_key($old, array_flip(['design', 'logo', 'text']));
    foreach ((array) $in['emails'] as $e) {
        $i = oaAutoFind($A, (string) $e['a']); $si = (int) $e['s'];
        $st = $i === null ? null : ($A[$i]['steps'][$si] ?? null);
        if (!$st || ($st['ch'] ?? 'email') === 'sms') { echo "SKIP {$e['a']}:$si no such email\n"; $err++; continue; }
        $cur = oaStepCur($st);
        if ((int) $cur['v'] !== (int) $e['v']) { echo "SKIP {$e['a']}:$si changed since the plan (v{$cur['v']}, plan v{$e['v']})\n"; $err++; continue; }
        $r = oaBlanksFill($cur, (array) $e['fills'], []);
        if (isset($r['error'])) { echo "SKIP {$e['a']}:$si {$r['error']}\n"; $err++; continue; }
        $nv = $r['v'];
        $what = 'filled ' . $r['filled'] . ' blank' . ($r['filled'] === 1 ? '' : 's') . ($note !== '' ? ' (' . $note . ')' : '');
        $v = ['v' => (int) $cur['v'] + 1, 'at' => $now, 'by' => $by, 'subject' => (string) $nv['subject'], 'pre' => (string) $nv['pre'], 'blocks' => $nv['blocks']] + $designOf($nv) + ['note' => $what, 'fill' => true]
            + (isset($cur['brand']) ? ['brand' => $cur['brand']] : []);
        $A[$i]['steps'][$si]['versions'][] = $v;
        $msg = $what . ' in "' . $st['label'] . '" (version ' . $v['v'] . ')';
        if ($A[$i]['state'] === 'Approved') { $A[$i]['state'] = 'Shadow'; $A[$i]['sentForApproval'] = null; $msg .= ': back to Shadow, it needs approving again'; }
        elseif ($A[$i]['state'] === 'Awaiting approval') $msg .= ': still waiting for approval';
        $A[$i]['hist'][] = ['at' => $now, 'by' => $by, 'what' => $msg, 'ap' => false]; $A[$i]['updated'] = $now;
        $left = count(oaBlanks($v));
        $done[] = $e['a'] . ':' . $si; echo "ok {$e['a']}:$si v{$v['v']} filled {$r['filled']}, blanks left $left, state {$A[$i]['state']}\n";
    }
    if ($dry) { echo "dry run: nothing saved (" . count($done) . " emails would change, $err skipped)\n"; exit(0); }
    if ($done && !oaAutosSave($ws, $A)) { fwrite(STDERR, "could not save\n"); exit(1); }
    oaLog($ws, ['by' => $by, 'what' => 'image blanks filled with the real Peak logo and Peak photos in ' . count($done) . ' emails']);
    echo "saved: " . count($done) . " emails, $err skipped\n"; exit($err ? 1 : 0);
}
/* swap (16 Dec 2026, Matthew approved: the logo on a see-through background instead of the navy box, which sat on the #231F20 header):
   one image address for another in the current version of each listed email, as a NEW version (HTML blocks only; nothing else changes).
   stdin: {"ws", "by", "note", "from": "<old url>", "to": "<new url>", "emails": [{"a", "s", "v"}]}. Same state rules as fill. [--dry] */
if ($mode === 'swap') {
    $by = (string) ($in['by'] ?? ''); $note = (string) ($in['note'] ?? ''); $from = (string) ($in['from'] ?? ''); $to = (string) ($in['to'] ?? '');
    if ($by === '' || oaSafeUrl($from, true) === null || oaSafeUrl($to, true) === null) { fwrite(STDERR, "need by, from and to\n"); exit(2); }
    $esc = fn(string $x) => htmlspecialchars($x, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $A = array_map('oaAutoDefaults', oaAutos($ws)); $now = obNow(); $done = []; $err = 0;
    foreach ((array) $in['emails'] as $e) {
        $i = oaAutoFind($A, (string) $e['a']); $si = (int) $e['s'];
        $st = $i === null ? null : ($A[$i]['steps'][$si] ?? null);
        if (!$st || ($st['ch'] ?? 'email') === 'sms') { echo "SKIP {$e['a']}:$si no such email\n"; $err++; continue; }
        $cur = oaStepCur($st);
        if ((int) $cur['v'] !== (int) $e['v']) { echo "SKIP {$e['a']}:$si changed since the plan (v{$cur['v']}, plan v{$e['v']})\n"; $err++; continue; }
        $n = $cur; $hits = 0;
        foreach ($n['blocks'] as &$b) if (($b['t'] ?? '') === 'html') { $c = 0; $b['html'] = str_replace('src="' . $esc($from) . '"', 'src="' . $esc($to) . '"', (string) $b['html'], $c); $hits += $c; } unset($b);
        if (!$hits) { echo "SKIP {$e['a']}:$si the old address is not in it\n"; $err++; continue; }
        $n['v'] = (int) $cur['v'] + 1; $n['at'] = $now; $n['by'] = $by; $n['note'] = $note; unset($n['from'], $n['fill']);
        $A[$i]['steps'][$si]['versions'][] = $n;
        $msg = $note . ' in "' . $st['label'] . '" (version ' . $n['v'] . ')';
        if ($A[$i]['state'] === 'Approved') { $A[$i]['state'] = 'Shadow'; $A[$i]['sentForApproval'] = null; $msg .= ': back to Shadow, it needs approving again'; }
        elseif ($A[$i]['state'] === 'Awaiting approval') $msg .= ': still waiting for approval';
        $A[$i]['hist'][] = ['at' => $now, 'by' => $by, 'what' => $msg, 'ap' => false]; $A[$i]['updated'] = $now;
        $done[] = 1; echo "ok {$e['a']}:$si v{$n['v']} ($hits swapped), state {$A[$i]['state']}\n";
    }
    if ($dry) { echo "dry run: nothing saved (" . count($done) . " emails would change, $err skipped)\n"; exit(0); }
    if ($done && !oaAutosSave($ws, $A)) { fwrite(STDERR, "could not save\n"); exit(1); }
    oaLog($ws, ['by' => $by, 'what' => $note . ' in ' . count($done) . ' emails']);
    echo "saved: " . count($done) . " emails, $err skipped\n"; exit($err ? 1 : 0);
}
/* render: the current version of each email as the approval view builds it (api.php compare: oaMessage, the first sample person), for a
   headless-browser check. stdin: {"ws": "peak", "emails": [{"a", "s"}]}. Prints {"<a>:<s>": "<html>"}. Reads only. */
if ($mode === 'render') {
    $W = oaWs($ws); $A = array_map('oaAutoDefaults', oaAutos($ws)); $out = [];
    $samples = (array) $W['samples']; $p = $samples[0] ?? ['id' => 'sample', 'first_name' => 'Alex', 'email' => 'alex.sample@example.com'];
    foreach ((array) $in['emails'] as $e) {
        $i = oaAutoFind($A, (string) $e['a']); if ($i === null) continue; $a = $A[$i]; $st = $a['steps'][(int) $e['s']] ?? null; if (!$st) continue;
        $m = oaMessage($W, $a, $st, oaStepCur($st), $p, ['class_time' => (string) ($p['class_time'] ?? ''), 'plan_name' => (string) ($p['plan_name'] ?? '')], 'a.php?w=' . rawurlencode($ws) . '&f=');
        $out[$e['a'] . ':' . $e['s']] = $m['html'];
    }
    echo json_encode($out, JSON_UNESCAPED_SLASHES), "\n"; exit(0);
}
fwrite(STDERR, "usage: store | fill [--dry] | render\n"); exit(2);
