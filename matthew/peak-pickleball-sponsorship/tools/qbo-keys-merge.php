<?php
/* Runs ON THE SERVER, sent by tools/qbo-keys.sh (12 Dec 2026, Matthew: "fix the three bugs"; bug 3: qbo-keys.sh replaced qbo-app.json
   whole, which wiped "payments": true and the reCAPTCHA keys and quietly closed autopay).
   php qbo-keys-merge.php <deals dir>   with the new keys on stdin {client_id, client_secret, env, redirect_uri}
   - only those four fields change; every other field in qbo-app.json (payments, recaptcha_site, recaptcha_secret, anything added later) is kept
   - the file is backed up first (qbo-app.json.bak-YYYYmmdd-HHMMSS, 0600; the newest 5 kept)
   - it refuses to write when the result would leave autopay without what it needs: the app keys always; and while Matthew's autopay switch
     is on (or the file had them before), "payments": true and, in production, both reCAPTCHA keys
   Prints field names only, never a value. Exit 0 written or unchanged, 1 refused. */
declare(strict_types=1);
$dir = rtrim((string) ($argv[1] ?? ''), '/');
if ($dir === '' || !is_dir($dir)) { echo "server: no deals folder; nothing written\n"; exit(1); }
$new = json_decode((string) stream_get_contents(STDIN), true);
if (!is_array($new)) { echo "server: the keys did not arrive as JSON; nothing written\n"; exit(1); }
$f = $dir . '/qbo-app.json'; $old = [];
if (is_file($f)) { $old = json_decode((string) file_get_contents($f), true); if (!is_array($old)) { echo "server: qbo-app.json is there but is not JSON; nothing written (look at it by hand)\n"; exit(1); } }
$KEYS = ['client_id', 'client_secret', 'env', 'redirect_uri'];
$out = $old; foreach ($KEYS as $k) if (array_key_exists($k, $new)) $out[$k] = $new[$k];
$out['env'] = ($out['env'] ?? 'sandbox') === 'production' ? 'production' : 'sandbox';
/* what the result must have */
$miss = [];
foreach (['client_id', 'client_secret', 'redirect_uri'] as $k) if (trim((string) ($out[$k] ?? '')) === '') $miss[] = $k;
$sw = json_decode((string) @file_get_contents($dir . '/ach-switch.json'), true); $switchOn = is_array($sw) && !empty($sw['on']);
if (($switchOn || !empty($old['payments'])) && empty($out['payments'])) $miss[] = 'payments';
foreach (['recaptcha_site', 'recaptcha_secret'] as $k)
    if ((($switchOn && $out['env'] === 'production') || trim((string) ($old[$k] ?? '')) !== '') && trim((string) ($out[$k] ?? '')) === '') $miss[] = $k;
foreach (array_keys($old) as $k) if (!array_key_exists($k, $out)) $miss[] = $k;
if ($miss) { echo 'server: REFUSED, nothing written: the result would be missing ', implode(', ', array_unique($miss)), ($switchOn ? ' (autopay is switched on and needs them)' : ''), "\n"; exit(1); }
if ($out === $old) { echo "server: unchanged (the keys were already these); nothing written\n"; exit(0); }
/* back up, then write next to it and move into place */
umask(077); $bak = '';
if (is_file($f)) {
    $bak = $f . '.bak-' . date('Ymd-His'); if (!copy($f, $bak)) { echo "server: could not back up qbo-app.json; nothing written\n"; exit(1); } chmod($bak, 0600);
    $all = glob($f . '.bak-*') ?: []; sort($all); foreach (array_slice($all, 0, max(0, count($all) - 5)) as $x) @unlink($x);
}
$tmp = $f . '.new'; if (file_put_contents($tmp, json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX) === false) { echo "server: could not write; the old file is untouched\n"; exit(1); }
chmod($tmp, 0600); if (!rename($tmp, $f)) { @unlink($tmp); echo "server: could not move the new file into place; the old file is untouched\n"; exit(1); }
$chk = json_decode((string) file_get_contents($f), true);
if (!is_array($chk) || ($chk['client_id'] ?? '') !== $out['client_id']) { echo "server: the file did not arrive whole", ($bak !== '' ? '; the backup is ' . basename($bak) : ''), "\n"; exit(1); }
$changed = array_values(array_filter($KEYS, fn($k) => ($old[$k] ?? null) !== ($out[$k] ?? null)));
$kept = array_values(array_diff(array_keys($out), $KEYS));
echo 'server: keys in place (0600); changed: ', ($changed ? implode(', ', $changed) : 'none'), '; kept: ', ($kept ? implode(', ', $kept) : 'nothing else was there'), '; env ', $out['env'], ($bak !== '' ? '; backup ' . basename($bak) : ''), "\n";
exit(0);
