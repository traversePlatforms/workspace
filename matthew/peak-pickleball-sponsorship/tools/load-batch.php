<?php
/* Load a held research batch onto the Peak Sponsor Desk as its own list (2026-11-30, Batch 2: Matthew, "build batch 2 and hold it for me to
 * review"). ONLY after Matthew approves the batch.
 *
 * How the lists got onto the desk before: 'new', 'renew' and 'local' are research lists in peak-desk-data/seed.json (built by
 * tools/build_leads.py); 'added' companies are 'lead' rows in events.log (the desk's + Add). A batch is research, so it goes the seed way:
 * its leads are appended to seed.json with list = the batch's list key (e.g. 'batch2'). The desk sees the seed changed and rebuilds its
 * records from the seed plus the whole log (desk-store.php sync / seedSig), so nobody's work is touched. Every new card starts at To contact,
 * owned by nobody, no touches.
 *
 *   php load-batch.php <batch.json> <desk.php> [--go]
 *     <desk.php>  the desk's api/desk.php (live: ~/www/traverseplatforms.com/public_html/peak-desk-28d38d/api/desk.php); the data folder is
 *                 the one desk.php uses (DESK_DATA if set).
 *     without --go: a dry run, prints what would happen and writes nothing.
 *     --go:       backs up seed.json (seed.json.before-<list>-<time>), writes the new seed (tmp + rename), rebuilds, prints `desk.php check`.
 * Safe to run twice: leads already in the seed with the batch's list key are replaced by the file's, not doubled.
 * It refuses when: an id is already a desk card in another list; a name is already a desk card (live or removed, any list); the batch file's
 * list key is one of the desk's own (new, renew, local, added); the file is not a batch.
 * Nothing is emailed, queued or assigned. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
[$self, $batchF, $deskPhp] = array_pad($argv, 3, '');
$go = in_array('--go', $argv, true);
if ($batchF === '' || $deskPhp === '' || !is_file($batchF) || !is_file($deskPhp)) { fwrite(STDERR, "usage: php load-batch.php <batch.json> <api/desk.php> [--go]\n"); exit(2); }
$B = json_decode((string) file_get_contents($batchF), true);
$key = (string) ($B['list'] ?? '');
if (!is_array($B) || !is_array($B['leads'] ?? null) || !preg_match('/^[a-z][a-z0-9]{2,15}$/', $key) || in_array($key, ['new', 'renew', 'local', 'added'], true)) { fwrite(STDERR, "not a batch file (or its list key is one of the desk's own)\n"); exit(2); }

/* the desk's own data folder and records, read through desk.php (read-only: check) */
$env = getenv('DESK_DATA') ? 'DESK_DATA=' . escapeshellarg((string) getenv('DESK_DATA')) . ' ' : '';
$php = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($deskPhp);
$dataDir = trim((string) shell_exec($env . escapeshellarg(PHP_BINARY) . ' -r ' . escapeshellarg('define("DESK_NOMAIN", 1); $_SERVER["SCRIPT_FILENAME"] = "x"; chdir(' . var_export(dirname($deskPhp), true) . '); require "desk-store.php"; echo DATA_DIR;') . ' 2>/dev/null'));
if ($dataDir === '' || !is_file("$dataDir/seed.json")) { fwrite(STDERR, "cannot find the desk's seed.json (data folder: '$dataDir')\n"); exit(1); }
$seedF = "$dataDir/seed.json";
$seed = json_decode((string) file_get_contents($seedF), true);
if (!is_array($seed) || !is_array($seed['leads'] ?? null)) { fwrite(STDERR, "seed.json does not read\n"); exit(1); }

$norm = fn($s) => preg_replace('/[^a-z0-9]+/', '', strtolower(str_replace('&', ' and ', (string) $s)));
$before = json_decode((string) shell_exec($env . $php . ' check 2>/dev/null'), true);
if (!is_array($before)) { fwrite(STDERR, "desk.php check did not answer\n"); exit(1); }
/* every card on the desk now, any list, live or removed: the seed's other lists, Peak's records and cards added on the desk (the log) */
$names = []; $ids = [];
foreach ($seed['leads'] as $l) if (($l['list'] ?? '') !== $key) { $names[$norm($l['name'] ?? '')] = (string) $l['name']; $ids[(string) $l['id']] = 1; }
foreach ((json_decode((string) @file_get_contents("$dataDir/peak-records.json"), true)['leads'] ?? []) as $l) { $names[$norm($l['name'] ?? '')] = (string) ($l['name'] ?? ''); $ids[(string) ($l['id'] ?? '')] = 1; }
foreach (file("$dataDir/events.log", FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $ln) {
    $r = json_decode($ln, true); if (!is_array($r) || ($r['t'] ?? '') !== 'lead' || !is_array($r['lead'] ?? null)) continue;
    $names[$norm($r['lead']['name'] ?? '')] = (string) $r['lead']['name']; $ids[(string) ($r['id'] ?? '')] = 1;
}
unset($names['']);
$bad = []; $seen = [];
foreach ($B['leads'] as $l) {
    $id = (string) ($l['id'] ?? ''); $n = $norm($l['name'] ?? '');
    if (!preg_match('/^[0-9a-f]{10}$/', $id)) $bad[] = "bad id: " . json_encode($l['name'] ?? '');
    elseif (isset($ids[$id])) $bad[] = "id $id is already a desk card";
    elseif (isset($seen[$id])) $bad[] = "id $id twice in the batch";
    if ($n !== '' && isset($names[$n])) $bad[] = "'" . $l['name'] . "' is already on the desk as '" . $names[$n] . "'";
    if (($l['list'] ?? '') !== $key) $bad[] = "'" . ($l['name'] ?? '') . "' is not in list $key";
    if (!empty($l['owner']) || !empty($l['stage']) || !empty($l['touches'])) $bad[] = "'" . ($l['name'] ?? '') . "' carries desk state (owner/stage/touches): a batch lead must start clean";
    $seen[$id] = 1;
}
if ($bad) { echo "REFUSED, nothing written:\n  " . implode("\n  ", array_slice($bad, 0, 40)) . "\n"; exit(1); }

$old = count(array_filter($seed['leads'], fn($l) => ($l['list'] ?? '') === $key));
$keep = array_values(array_filter($seed['leads'], fn($l) => ($l['list'] ?? '') !== $key));
$new = $seed; $new['leads'] = array_merge($keep, $B['leads']);
echo "data folder: $dataDir\n";
echo "seed now: " . count($seed['leads']) . " leads ($old already in '$key'); after: " . count($new['leads']) . " (+" . (count($B['leads']) - $old) . ")\n";
echo "batch: " . count($B['leads']) . " leads, list '$key' (" . ($B['listName'] ?? '') . ")\n";
echo "desk before: sponsor " . $before['sponsor']['companies'] . " companies, " . $before['sponsor']['owned'] . " owned, " . $before['sponsor']['touches'] . " touches, " . $before['sponsor']['logRows'] . " log rows\n";
if (!$go) { echo "dry run: nothing written (add --go to load)\n"; exit(0); }

$bk = "$seedF.before-$key-" . date('Ymd-His');
if (!copy($seedF, $bk)) { fwrite(STDERR, "backup failed: nothing written\n"); exit(1); }
$tmp = "$seedF.new"; $js = json_encode($new, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
if ($js === false || file_put_contents($tmp, $js) !== strlen($js)) { @unlink($tmp); fwrite(STDERR, "write failed: nothing changed\n"); exit(1); }
@chmod($tmp, fileperms($seedF) & 0777);
if (!rename($tmp, $seedF)) { @unlink($tmp); fwrite(STDERR, "rename failed: nothing changed\n"); exit(1); }
echo "backup: $bk\n";
echo shell_exec($env . $php . ' rebuild 2>&1');
$after = json_decode((string) shell_exec($env . $php . ' check 2>/dev/null'), true);
$s0 = $before['sponsor']; $s1 = $after['sponsor'] ?? [];
$ok = ($s1['companies'] ?? 0) === $s0['companies'] + count($B['leads']) - $old && ($s1['owned'] ?? -1) === $s0['owned'] && ($s1['touches'] ?? -1) === $s0['touches'] && ($s1['logRows'] ?? -1) === $s0['logRows'];
echo "desk after: sponsor " . ($s1['companies'] ?? '?') . " companies, " . ($s1['owned'] ?? '?') . " owned, " . ($s1['touches'] ?? '?') . " touches, " . ($s1['logRows'] ?? '?') . " log rows\n";
echo $ok ? "load: OK\n" : "load: CHECK FAILED (restore with: cp -p $bk $seedF && $php rebuild)\n";
exit($ok ? 0 : 1);
