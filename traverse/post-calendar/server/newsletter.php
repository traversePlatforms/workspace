<?php
declare(strict_types=1);
/* Newsletters on the post calendar (2026-12-12, Matthew: "can we move news letters to the post calendar instead of in the sixfold app. All
 * newletters should be into the post calendars that way we can approve it similiarly to a post since it is going to likely go into the
 * promotions inbox. I may move it into email automation section but from now lets just put it there.")
 *
 * A post of type "newsletter" (targets ["email"]) holds nl = {subject, pre, body, list}: the words in the newsletter's little markup (# headline,
 * ## section, ## ! call-to-action band, - list, [text](https://link), **bold**, ![alt](https://image)). It sits on the calendar on its send
 * date and time like a post, opens to the email as the recipient sees it (rendered by the company's own sender, footer with the unsubscribe
 * link and the postal address included) and the number of people it goes to now.
 *   - Approve: Matthew's own sign-in only (newsletters were always his approval; a client's approver such as Jen may write and change one but
 *     never approve it). The fingerprint (pcFingerprint) covers the subject, preheader, body, list, date and time: any change drops it to draft.
 *   - Sending: never from here. At its time the runner re-checks the fingerprint, marks it "publishing" and hands it to the company's sender
 *     (pcNlCall handoff; for Sixfold 365 the field app's own newsletter code, rounds.php nlpost/nlSweep), which re-reads this post before every
 *     sending run and sends only while it is still going out with the same approval, time and words. The runner reads the sender's progress
 *     each pass and marks the post published (with the counts) when the last email went.
 *   - A company with no sender in instances.php ('newsletter') shows "No newsletter sender connected" and can't approve one. */
if (!defined('PC')) { http_response_code(404); exit; }
const PC_NL_ALL_LISTS = ['league' => 1];   /* every saved-audience key any sender may offer (instances.php 'lists') */
const PC_NL_LISTS = ['everyone' => 'Everyone who got in touch: customers and leads with an email, less anyone who unsubscribed'];
const PC_NL_STUCK = 6 * 3600;   /* handed over and still not finished after this long: failed (and emailed), so a stopped job is never silent */
function pcIsNl(array $p): bool { return ($p['type'] ?? '') === 'newsletter'; }
/** the company's newsletter sender, or null: instances.php 'newsletter' => ['api' => path under the site, 'label' => ...] for the client's own company */
function pcNlSender(string $client): ?array {
    $s = PC_INSTANCES[$client]['newsletter'] ?? null; if (!is_array($s) || (string) ($s['api'] ?? '') === '') return null;
    $api = PC_SITE . '/' . ltrim((string) $s['api'], '/');
    return is_file($api) ? ['api' => $api, 'label' => (string) ($s['label'] ?? 'newsletter sender'), 'html' => !empty($s['html']),
        'approvers' => array_values(array_map('strval', (array) ($s['approvers'] ?? []))), 'list' => (string) ($s['list'] ?? ''), 'drive' => (string) ($s['drive'] ?? ''), 'tab' => !empty($s['tab']),
        'lists' => array_map('strval', (array) ($s['lists'] ?? []))] : null;   /* 16 Dec 2026: saved audiences the sender offers besides everyone */
}
/** may this sender take pasted HTML (16 Dec 2026: Peak's does; Sixfold's field app does not, so its calendar never offers it) */
function pcNlHtmlOk(string $client): bool { return !empty(pcNlSender($client)['html']); }
/** whose approval a newsletter may go out on: Matthew's, and for Peak also Cammie's (Matthew 16 Dec 2026: "let cammie approve peak newsletters herself") */
function pcNlApprovedByOk(string $client, string $by): bool { return $by === 'Matthew Sharpe' || ($by !== '' && in_array($by, (array) (pcNlSender($client)['approvers'] ?? []), true)); }
/** who it goes to, as the page says it */
function pcNlListText(string $client, string $list): string { $s = pcNlSender($client); if ($s && isset($s['lists'][$list])) return $s['lists'][$list]; return $s && $s['list'] !== '' ? $s['list'] : (PC_NL_LISTS[$list] ?? ''); }
/** may this client's newsletter go to $list: everyone, or a saved audience its sender offers (the sender still refuses one Matthew has not picked tiers for) */
function pcNlListOk(string $client, string $list): bool { return isset(PC_NL_LISTS[$list]) || isset(pcNlSender($client)['lists'][$list]); }
/** the PHP that runs the bridge: PHP_BINARY on the command line (the runner) and the test server, /usr/local/bin/php from the web (as the Peak desk) */
function pcPhpBin(): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) && PHP_BINARY !== '' ? PHP_BINARY : (is_executable('/usr/local/bin/php') ? '/usr/local/bin/php' : 'php'); }
/** ask the client's sender (nl-bridge.php): info, preview, handoff, status. Always an array with ok; never throws */
function pcNlCall(string $client, string $op, array $in = [], int $timeout = 60): array {
    $s = pcNlSender($client); if (!$s) return ['ok' => false, 'error' => 'No newsletter sender connected.'];
    $cmd = escapeshellarg(pcPhpBin()) . ' ' . escapeshellarg(__DIR__ . '/nl-bridge.php') . ' ' . escapeshellarg($s['api']) . ' ' . escapeshellarg($op);
    $pp = @proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($pp)) return ['ok' => false, 'error' => 'Could not reach the newsletter sender.'];
    fwrite($pipes[0], json_encode($in, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); fclose($pipes[0]);
    stream_set_blocking($pipes[1], false); stream_set_blocking($pipes[2], false);
    $out = ''; $t0 = microtime(true);
    while (true) {
        $out .= (string) stream_get_contents($pipes[1]); @stream_get_contents($pipes[2]);
        $stt = proc_get_status($pp); if (!$stt['running']) break;
        if (microtime(true) - $t0 > $timeout) { proc_terminate($pp); break; }
        usleep(50000);
    }
    $out .= (string) stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]); proc_close($pp);
    $j = json_decode(trim($out), true);
    return is_array($j) && array_key_exists('ok', $j) ? $j : ['ok' => false, 'error' => 'The newsletter sender did not answer properly.'];
}
/** a newsletter's words, cleaned the way the page and the loader send them */
function pcNlFields(array $in, array $old = []): array {
    $nl = $old + ['subject' => '', 'pre' => '', 'body' => '', 'list' => 'everyone'];
    if (array_key_exists('subject', $in)) $nl['subject'] = pcClean($in['subject'], 150);
    if (array_key_exists('pre', $in)) $nl['pre'] = pcClean($in['pre'], 200);
    /* 16 Dec 2026: "Write it here" (the markup, as before; no mode kept, so every older newsletter keeps its fingerprint) or "Paste HTML" (her
       own whole email page, kept exactly as pasted up to PC_NL_HTML_MAX; the sender makes it safe for email when it draws it) */
    if (array_key_exists('mode', $in)) { if ((string) $in['mode'] === 'html') $nl['mode'] = 'html'; else unset($nl['mode']); }
    if (array_key_exists('body', $in)) $nl['body'] = pcText($in['body'], ($nl['mode'] ?? '') === 'html' ? PC_NL_HTML_MAX : 20000);
    if (array_key_exists('list', $in) && (isset(PC_NL_LISTS[(string) $in['list']]) || isset(PC_NL_ALL_LISTS[(string) $in['list']]))) $nl['list'] = (string) $in['list'];   /* checked against the client's sender in pcNlProblems */
    return $nl;
}
/** every reason a newsletter could not go out as shown */
function pcNlProblems(array $S, array $p): array {
    $c = $S['clients'][$p['client']] ?? null; $why = []; $nl = (array) ($p['nl'] ?? []);
    if (!$c || !empty($c['archived'])) $why[] = 'This client is archived.';
    if (!pcNlSender((string) $p['client'])) $why[] = 'No newsletter sender connected for ' . ($c['name'] ?? $p['client']) . ', so a newsletter can\'t be approved or sent here.';
    if (!$p['at']) { if (!pcNlSendNow($p)) $why[] = 'Pick a date and time.'; }   /* send when approved (16 Dec 2026): no time until it is approved */
    elseif ((int) $p['at'] < pcNow() + 60) $why[] = 'The time has passed. Pick a time in the future.';
    if (trim((string) ($nl['subject'] ?? '')) === '') $why[] = 'Write the subject line.';
    if (trim((string) ($nl['body'] ?? '')) === '') $why[] = 'Write the newsletter.';
    if (($nl['mode'] ?? '') === 'html' && !pcNlHtmlOk((string) $p['client'])) $why[] = 'This calendar\'s newsletter sender does not take pasted HTML. Switch to Write it here.';
    if (($miss = pcNlMissing((string) ($nl['body'] ?? ''), (string) ($nl['mode'] ?? ''))) !== []) $why[] = count($miss) . ' picture' . (count($miss) === 1 ? '' : 's') . ' still need' . (count($miss) === 1 ? 's' : '') . ' uploading: ' . implode(', ', array_slice($miss, 0, 30)) . (count($miss) > 30 ? ' and ' . (count($miss) - 30) . ' more' : '') . '.';
    if (!pcNlListOk((string) $p['client'], (string) ($nl['list'] ?? ''))) $why[] = 'Pick who it goes to.';
    if ((array) ($p['targets'] ?? []) !== ['email']) $why[] = 'A newsletter goes by email only.';
    if (pcOpenRequest($p)) $why[] = 'A change request is still open.';
    return $why;
}
/** the sender as the page shows it for a client (connected or not; nothing secret) */
function pcNlView(string $client): array { $s = pcNlSender($client); return $s ? ['connected' => true, 'label' => $s['label'], 'html' => $s['html'], 'list' => $s['list'], 'approvers' => $s['approvers'], 'drive' => pcNlDriveDir($client) !== null, 'tab' => $s['tab'], 'lists' => $s['lists']] : ['connected' => false]; }
const PC_NL_HTML_MAX = 100000;   /* pasted HTML, characters (Gmail clips a whole email at about 102 KB) */

/* ---- the newsletter image library (16 Dec 2026, Matthew: "She also said she has to host her images on a hosting site typically. Is there a way
 * that would allow us to have images hosted within our app so she no longer needs to go off line for that."). One library per calendar:
 * <data>/nl-images.json, the files in public_html/<path>/media/ as nl-<24 hex>.jpg|png (new names, never overwritten; location and other
 * metadata stripped), public like a post's pictures because an email's reader fetches them. Any newsletter can use any of them: "Write it
 * here" inserts ![name](address); "Paste HTML" swaps every picture whose FILE NAME matches a library picture (a relative src such as
 * assets/sponsor-salus.jpg, or a copy on another host such as Patch's) for our address when it is saved or a picture is uploaded. Delete only
 * while no approved, scheduled or sent newsletter uses the picture. ---- */
const PC_NL_IMG_MAX = 5 * 1024 * 1024;
function pcNlLib(): array { return array_values(array_filter((array) (pcJread('nl-images.json', ['images' => []])['images'] ?? []), 'is_array')); }
function pcNlLibSave(array $L): bool { return pcJwrite('nl-images.json', ['images' => array_values($L)]); }
/** a file name as the library matches it: the last part of a path or address, without ?query or #fragment, decoded, lower case */
function pcNlKey(string $ref): string { $r = (string) preg_replace('/[?#].*$/s', '', trim($ref)); $b = basename(str_replace('\\', '/', rawurldecode($r))); return mb_strtolower(trim($b)); }
/** every picture address in a newsletter's words: src= and background= in HTML, ![..](..) in the markup */
function pcNlRefs(string $body, string $mode): array {
    if ($mode === 'html') {   /* pictures only: <img src> and background= (a script's or a frame's src is not a picture; the sender removes those) */
        preg_match_all('/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|\'([^\']*)\')|\sbackground\s*=\s*(?:"([^"]*)"|\'([^\']*)\')/i', $body, $m, PREG_SET_ORDER);
        return array_values(array_unique(array_map(fn($x) => html_entity_decode((string) (($x[1] ?? '') . ($x[2] ?? '') . ($x[3] ?? '') . ($x[4] ?? '')), ENT_QUOTES | ENT_HTML5, 'UTF-8'), $m)));
    }
    preg_match_all('/!\[[^\]]{0,200}\]\(([^)\s]{1,500})\)/', $body, $m); return array_values(array_unique($m[1]));
}
function pcNlOurs(string $u): bool { return str_starts_with($u, PC_ORIGIN . '/' . PC_PUBLIC . '/media/'); }
/** the pictures with no web address yet (relative paths): they would not show in anyone's inbox, so approval waits for them */
function pcNlMissing(string $body, string $mode): array {
    $o = []; foreach (pcNlRefs($body, $mode) as $r) { $r = trim($r); if ($r === '' || preg_match('#^(https?:|data:|cid:|\[|\{)#i', $r)) continue; $o[pcNlKey($r) ?: $r] = 1; }
    return array_keys($o);
}
/** pictures on another site (still work, but are not ours: e.g. Patch's image host ends with Patch) */
function pcNlElsewhere(string $body, string $mode): array { return array_values(array_filter(pcNlRefs($body, $mode), fn($r) => preg_match('#^https?://#i', $r) && !pcNlOurs($r))); }
/** the newest library picture for a file name, or null */
function pcNlLibFind(array $L, string $key): ?array {
    if ($key === '') return null; $hit = null;
    foreach ($L as $im) { $names = array_merge([(string) ($im['name'] ?? '')], (array) ($im['aka'] ?? [])); if (in_array($key, array_map('mb_strtolower', $names), true) && (!$hit || (int) $im['at'] >= (int) $hit['at'])) $hit = $im; }
    if ($hit) return $hit;
    /* 16 Dec 2026: the same name in another picture format (her page says sponsor-roe.jpg, the file she has is sponsor-roe.png): taken only
       when exactly one picture in the library has that name */
    $stem = fn(string $n) => preg_match('/^(.+)\.(jpe?g|png|gif|webp)$/i', $n, $m) ? mb_strtolower($m[1]) : null;
    $want = $stem($key); if ($want === null) return null; $ids = []; $one = null;
    foreach ($L as $im) foreach (array_merge([(string) ($im['name'] ?? '')], (array) ($im['aka'] ?? [])) as $n) if ($stem((string) $n) === $want) { $ids[(string) $im['id']] = 1; $one = $im; }
    return count($ids) === 1 ? $one : null;
}
/** swap every picture whose file name is in the library (relative, or on another host) for our address. Returns [body, how many swapped] */
function pcNlRewrite(string $body, string $mode, ?array $L = null): array {
    $L ??= pcNlLib(); if (!$L) return [$body, 0]; $n = 0;
    $swap = function (string $ref) use ($L, &$n): ?string {
        $r = html_entity_decode(trim($ref), ENT_QUOTES | ENT_HTML5, 'UTF-8'); if ($r === '' || pcNlOurs($r) || preg_match('#^(data:|cid:|\[|\{)#i', $r)) return null;
        $im = pcNlLibFind($L, pcNlKey($r)); if (!$im) return null; $n++; return (string) $im['url'];
    };
    $one = function ($m) use ($swap) { $v = ($m[2] ?? '') !== '' ? $m[2] : ($m[3] ?? ''); $u = $swap($v); return $u === null ? $m[0] : $m[1] . '"' . htmlspecialchars($u, ENT_QUOTES, 'UTF-8') . '"'; };
    if ($mode === 'html') $body = (string) preg_replace_callback('/<img\b[^>]*>/i', fn($t) => (string) preg_replace_callback('/(\ssrc\s*=\s*)(?:"([^"]*)"|\'([^\']*)\')/i', $one, $t[0], 1), (string) preg_replace_callback('/(\sbackground\s*=\s*)(?:"([^"]*)"|\'([^\']*)\')/i', $one, $body));
    else $body = (string) preg_replace_callback('/(!\[[^\]]{0,200}\]\()([^)\s]{1,500})(\))/', function ($m) use ($swap) { $u = $swap($m[2]); return $u === null ? $m[0] : $m[1] . $u . $m[3]; }, $body);
    return [$body, $n];
}
/** a PNG without its text, time and EXIF chunks (where a camera or editor keeps location, names and dates); null when it is not a clean PNG */
function pcPngStrip(string $b): ?string {
    if (substr($b, 0, 8) !== "\x89PNG\r\n\x1a\n") return null; $o = substr($b, 0, 8); $i = 8; $n = strlen($b);
    while ($i + 12 <= $n) {
        $len = unpack('N', substr($b, $i, 4))[1]; $type = substr($b, $i + 4, 4); if ($i + 12 + $len > $n) return null;
        if (!in_array($type, ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME'], true)) $o .= substr($b, $i, 12 + $len);
        $i += 12 + $len; if ($type === 'IEND') return $o;
    }
    return null;
}
/** keep one uploaded picture in the library's folder: JPEG or PNG, at most 5 MB, metadata stripped. Returns the entry or ['error' => ...] */
function pcNlStoreImage(string $tmp, string $origName, string $by): array {
    $sz = @filesize($tmp); if (!$sz) return ['error' => 'The picture did not arrive.'];
    if ($sz > PC_NL_IMG_MAX) return ['error' => 'The picture is over 5 MB. Save it smaller (an email picture rarely needs more than 1200 px across).'];
    $info = @getimagesize($tmp); $type = $info[2] ?? 0;
    if (!in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) return ['error' => 'Use a JPEG or PNG picture (GIF, WebP and HEIC are not taken; save it as JPEG or PNG).'];
    $bytes = (string) @file_get_contents($tmp);
    if ($type === IMAGETYPE_PNG) { $c = pcPngStrip($bytes); if ($c === null) return ['error' => 'That PNG could not be read. Save it again and retry.']; $bytes = $c; }
    $md5 = md5($bytes); $name = pcNlKey($origName) !== '' ? mb_substr(pcNlKey($origName), 0, 120) : 'picture.' . ($type === IMAGETYPE_PNG ? 'png' : 'jpg');
    $L = pcNlLib();
    foreach ($L as $k => $im) if (($im['md5'] ?? '') === $md5 && is_file(PC_MEDIA_DIR . '/' . $im['file'])) {   /* the same picture again: one file, this name too */
        if ($name !== $im['name'] && !in_array($name, (array) ($im['aka'] ?? []), true)) { $L[$k]['aka'][] = $name; pcNlLibSave($L); }
        return $L[$k] + ['same' => true];
    }
    if (!is_dir(PC_MEDIA_DIR)) @mkdir(PC_MEDIA_DIR, 0755, true);
    do { $file = 'nl-' . bin2hex(random_bytes(12)) . ($type === IMAGETYPE_PNG ? '.png' : '.jpg'); } while (file_exists(PC_MEDIA_DIR . '/' . $file));
    $dest = PC_MEDIA_DIR . '/' . $file;
    if (@file_put_contents($dest, $bytes, LOCK_EX) !== strlen($bytes)) { @unlink($dest); return ['error' => 'Could not save the picture.']; }
    if ($type === IMAGETYPE_JPEG) pcStripMeta($dest);   /* a fresh JPEG from GD: no EXIF, no GPS */
    @chmod($dest, 0644);
    $im = ['id' => 'i' . bin2hex(random_bytes(5)), 'file' => $file, 'url' => PC_ORIGIN . '/' . PC_PUBLIC . '/media/' . $file, 'name' => $name, 'aka' => [], 'w' => (int) $info[0], 'h' => (int) $info[1],
        'bytes' => (int) filesize($dest), 'md5' => $md5, 'by' => $by, 'at' => pcNow()];
    $L[] = $im; if (!pcNlLibSave($L)) { @unlink($dest); return ['error' => 'Could not save the picture.']; }
    return $im;
}
/** the newsletters that use a library picture, and whether any of them stops it being deleted (approved, going or gone out, or dated) */
function pcNlLibUses(array $S, array $im): array {
    $o = [];
    foreach ((array) ($S['posts'] ?? []) as $p) {
        if (!pcIsNl($p) || ($p['status'] ?? '') === 'removed' || !pcMine((string) $p['client'])) continue;
        if (!str_contains((string) ($p['nl']['body'] ?? ''), (string) $im['file'])) continue;
        $st = (string) $p['status']; $hold = in_array($st, ['approved', 'publishing', 'published'], true) || (!empty($p['at']) && in_array($st, ['draft', 'changes', 'failed'], true));
        $o[] = ['id' => (string) $p['id'], 'subject' => (string) ($p['nl']['subject'] ?? ''), 'status' => $st, 'at' => $p['at'] ? (int) $p['at'] : null, 'holds' => $hold];
    }
    return $o;
}
/** a copy of a picture from another site (https only, a public address, no redirects, at most 5 MB): for pictures on a host that is going away */
function pcNlFetch(string $url): array {
    $u = parse_url($url); $host = strtolower((string) ($u['host'] ?? ''));
    if (($u['scheme'] ?? '') !== 'https' || $host === '' || isset($u['user']) || isset($u['pass']) || (isset($u['port']) && (int) $u['port'] !== 443)) return ['error' => 'Only a picture at an https:// address can be copied.'];
    $test = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('PC_NL_FETCH_DIR') : '';
    if ($test !== '') { $f = $test . '/' . basename((string) ($u['path'] ?? '')); if (!is_file($f)) return ['error' => 'That picture could not be fetched (404).']; $t = tempnam(sys_get_temp_dir(), 'nlf'); copy($f, $t); return ['tmp' => $t]; }
    $ip = gethostbyname($host); if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return ['error' => 'That address is not a public web site.'];
    $t = tempnam(sys_get_temp_dir(), 'nlf'); $fh = fopen($t, 'w'); $got = 0;
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RESOLVE => [$host . ':443:' . $ip], CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_USERAGENT => 'Posts newsletter picture copy', CURLOPT_WRITEFUNCTION => function ($c, $d) use ($fh, &$got) { $got += strlen($d); if ($got > PC_NL_IMG_MAX) return 0; return fwrite($fh, $d); }]);
    $ok = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch); fclose($fh);
    if ($got > PC_NL_IMG_MAX) { @unlink($t); return ['error' => 'That picture is over 5 MB.']; }
    if (!$ok || $code !== 200) { @unlink($t); return ['error' => 'That picture could not be fetched (' . ($code ?: 'no answer') . ').']; }
    return ['tmp' => $t];
}

/* ================================================================ send when approved (16 Dec 2026)
   Matthew: "for this particular newsletter dont set a time just allow cammie to approve it when its done". A newsletter with sendNow and no
   time: approving it gives it the approval's own time, so the runner hands it over at its next pass (within five minutes). Unapprove takes the
   time off again. Setting a date turns it off. Set per post from the server only (php runner.php sendnow <post> on|off). */
function pcNlSendNow(array $p): bool { return pcIsNl($p) && !empty($p['sendNow']); }

/* ================================================================ every two weeks (16 Dec 2026)
   Matthew's standing rules for Peak: a newsletter every 2 weeks. nl-cadence.json in the calendar's data folder, per client:
     {"peak": {"on": true, "every": 14, "anchor": "2026-12-16", "time": "10:30", "remind": 7, "for": "Cammie", "set": "..."}}
   Each runner pass: when the client has no newsletter dated after now, an empty draft (Paste HTML) is made on the next date of the grid
   (anchor + every days, at time, Mountain wall clock) that is after now and after the latest dated newsletter. `remind` days before its
   date, while it is still a draft, the post gets a reminder notice for whoever approves. It never approves anything: an unapproved slot
   stays a draft and nothing is sent. A removed slot is not made again (the latest date counts removed newsletters too). */
function pcNlCadenceCfg(): array {
    $o = [];
    foreach ((array) pcJread('nl-cadence.json', []) as $cid => $c) {
        if (!is_array($c) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($c['anchor'] ?? '')) || pcAt((string) $c['anchor'], (string) ($c['time'] ?? '')) === null) continue;
        $o[(string) $cid] = ['on' => !empty($c['on']), 'every' => max(7, min(62, (int) ($c['every'] ?? 14))), 'anchor' => (string) $c['anchor'], 'time' => (string) $c['time'],
            'remind' => max(0, min(30, (int) ($c['remind'] ?? 7))), 'for' => (string) ($c['for'] ?? '')];
    }
    return $o;
}
/** the next $n grid dates after $after */
function pcNlGrid(array $c, int $after, int $n = 3): array {
    $o = []; $d = new DateTime($c['anchor'] . ' ' . $c['time'], new DateTimeZone(PC_TZ));
    for ($k = 0; $k < 2000 && count($o) < $n; $k++) { if ($d->getTimestamp() > $after) $o[] = $d->getTimestamp(); $d->modify('+' . $c['every'] . ' days'); }
    return $o;
}
/** the latest dated newsletter of a client (any status), 0 if none */
function pcNlLatest(array $S, string $cid): int { $m = 0; foreach ($S['posts'] as $p) if (pcIsNl($p) && $p['client'] === $cid && !empty($p['at'])) $m = max($m, (int) $p['at']); return $m; }
/** what the next slots would be (for the command line and the report) */
function pcNlCadenceNext(string $cid, int $n = 3): array {
    $c = pcNlCadenceCfg()[$cid] ?? null; if (!$c) return []; $S = pcState(); $now = pcNow(); $last = pcNlLatest($S, $cid);
    return pcNlGrid($c, $last > $now ? $last : $now, $n);
}
function pcNlCadence(int $now, ?callable $say = null): void {
    $C = pcNlCadenceCfg(); if (!$C) return;
    pcMutate(function (array &$S) use ($C, $now, $say) {
        foreach ($C as $cid => $c) {
            if (!$c['on'] || !pcMine($cid) || !isset($S['clients'][$cid]) || !empty($S['clients'][$cid]['archived']) || !pcNlSender($cid)) continue;
            $last = pcNlLatest($S, $cid);
            if ($last <= $now) {
                $at = pcNlGrid($c, $now, 1)[0] ?? null;
                if ($at) { $id = pcNlMakeSlot($S, $cid, $c, $at, $now, 'Posts'); if ($say) $say('newsletter slot ' . $id . ' ' . $cid . ' for ' . pcWall($at)); }
            }
            foreach ($S['posts'] as $id => &$p) {
                if ($p['client'] !== $cid || !pcIsNl($p) || empty($p['slot']) || empty($p['at'])) continue;
                $rem = ($p['notice']['kind'] ?? '') === 'remind';
                if (in_array($p['status'], ['draft', 'changes'], true) && empty($p['slot']['reminded']) && (int) $p['at'] > $now && (int) $p['at'] - $now <= $c['remind'] * 86400 && empty($p['notice'])) {
                    $p['notice'] = ['text' => ($c['for'] !== '' ? $c['for'] . ': ' : '') . 'this newsletter is due ' . pcWall((int) $p['at'], 'D j M, g:i a') . '. Paste its HTML, open the preview and approve it before then. Not approved = not sent.', 'kind' => 'remind', 'by' => 'Posts', 'at' => $now];
                    $p['slot']['reminded'] = $now; pcLog($p, 'Posts', 'Reminder put on the post (' . $c['remind'] . ' days before its date)');
                } elseif ($rem && !in_array($p['status'], ['draft', 'changes'], true)) { $p['notice'] = null; pcLog($p, 'Posts', 'Reminder taken off (' . $p['status'] . ')'); }
            }
            unset($p);
        }
    });
}

/* ================================================================ From Drive (16 Dec 2026, Matthew: "it needs to be able to pull from the drive as well";
   "yes do option 1"). Peak's shared Drive "Peak Brand & Marketing Library" is copied, read only, by the cloud computer's hourly job
   (matthew/peak-pickleball-sponsorship/tools/design-drive-sync.sh, the Design studio's copy) to a private folder beside public_html
   (peak-design-drive/: files/<id>.jpg|png at most 2000 px saved again without EXIF, thumbs/<id>.jpg, index.json). Posts only reads that copy:
   a folder browser with thumbnails, and Add, which puts the picture through the library's own store (pcNlStoreImage). Pictures that came
   from a JPEG, PNG, WebP or HEIC only (the studio's drawn PDF/SVG artwork is left out here). Nothing here reaches Google. */
function pcNlDriveDir(string $client): ?string {
    $s = pcNlSender($client); $d = (string) ($s['drive'] ?? ''); if ($d === '' || !preg_match('/^[a-z0-9-]+$/', $d)) return null;
    $t = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('PC_NL_DRIVE_DIR') : '';
    $dir = $t !== '' ? $t : PC_SITE . '/' . $d; return is_file($dir . '/index.json') ? $dir : null;
}
function pcNlDriveIndex(string $dir): array {
    $j = json_decode((string) @file_get_contents($dir . '/index.json'), true); $o = [];
    foreach ((array) ($j['photos'] ?? []) as $x) {
        if (!is_array($x) || !preg_match('/^[0-9a-f]{16}$/', (string) ($x['id'] ?? '')) || !in_array((string) ($x['ext'] ?? ''), ['jpg', 'png'], true)) continue;
        if (!preg_match('/\.(jpe?g|png|webp|heic|heif)$/i', (string) ($x['name'] ?? ''))) continue;
        $o[] = ['id' => (string) $x['id'], 'name' => (string) $x['name'], 'folder' => trim((string) ($x['folder'] ?? ''), '/'), 'w' => (int) ($x['w'] ?? 0), 'h' => (int) ($x['h'] ?? 0), 'ext' => (string) $x['ext'], 'mtime' => (string) ($x['mtime'] ?? '')];
    }
    return ['at' => (int) ($j['at'] ?? 0), 'photos' => $o];
}
/** one folder: its subfolders (with how many pictures under each) and its own pictures, newest first */
function pcNlDriveList(string $dir, string $path): array {
    $I = pcNlDriveIndex($dir); $path = trim($path, '/'); $sub = []; $files = [];
    foreach ($I['photos'] as $x) {
        $f = $x['folder'];
        if ($f === $path) { $files[] = $x; continue; }
        if ($path === '' || str_starts_with($f, $path . '/')) { $rest = $path === '' ? $f : substr($f, strlen($path) + 1); $k = explode('/', $rest)[0]; if ($k !== '') $sub[$k] = ($sub[$k] ?? 0) + 1; }
    }
    uksort($sub, fn($a, $b) => strcasecmp(trim($a), trim($b))); usort($files, fn($a, $b) => strcmp($b['mtime'], $a['mtime']));
    return ['at' => $I['at'], 'path' => $path, 'folders' => array_map(fn($k, $n) => ['name' => (string) $k, 'n' => $n], array_keys($sub), $sub), 'files' => array_map(fn($x) => array_diff_key($x, ['ext' => 1]), $files)];
}
function pcNlDriveFind(string $dir, string $id): ?array { foreach (pcNlDriveIndex($dir)['photos'] as $x) if ($x['id'] === $id) return $x; return null; }
/** an empty Paste HTML newsletter draft on a slot date (the every-2-weeks pass, or the Newsletter tab when there is none). Returns its id. */
function pcNlMakeSlot(array &$S, string $cid, array $c, int $at, int $now, string $by): string {
    $p = pcNewPost($cid, ['type' => 'newsletter', 'targets' => ['email'], 'at' => $at, 'nl' => ['subject' => '', 'pre' => '', 'body' => '', 'list' => 'everyone', 'mode' => 'html'],
        'slot' => ['every' => $c['every'], 'made' => $now]], $by === 'Posts' ? 'Posts (every ' . $c['every'] . ' days)' : $by);
    pcLog($p, $by, 'Newsletter slot made as a draft for ' . pcWall($at) . ' (a newsletter every ' . $c['every'] . ' days). Paste its HTML, preview and approve; it is not sent until approved.');
    $S['posts'][$p['id']] = $p; return (string) $p['id'];
}
/* ================================================================ the Newsletter tab (16 Dec 2026, Matthew: "lets just make a newsletter tab up top like we
   have the ads and stuff. And that will just automatically go to the next newsletter in line to build out"). The next in line: the
   earliest newsletter not sent yet: one that sends when approved first, then by date; an undated draft only if it has words. */
function pcNlNextId(array $S, string $cid): ?string {
    $best = null; $bk = null;
    foreach ($S['posts'] as $p) {
        if (!pcIsNl($p) || $p['client'] !== $cid || !in_array($p['status'], ['draft', 'changes', 'approved', 'publishing'], true)) continue;
        $sn = !empty($p['sendNow']) && empty($p['at']); $words = trim((string) ($p['nl']['subject'] ?? '')) !== '' || trim((string) ($p['nl']['body'] ?? '')) !== '';
        if (!$sn && empty($p['at']) && !$words) continue;
        $k = [$sn ? 0 : (!empty($p['at']) ? 1 : 2), (int) ($p['at'] ?? 0), (int) ($p['created']['at'] ?? 0)];
        if ($bk === null || $k < $bk) { $bk = $k; $best = (string) $p['id']; }
    }
    return $best;
}
