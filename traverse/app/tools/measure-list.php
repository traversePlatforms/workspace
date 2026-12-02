<?php
/* A measure-only account's list of lawns to measure (2026-12-02, Matthew: "build it into her app. That way she has her list, then she can
 * just google earth it and add it right there and then"). The list shows at the top of her measure screen ("My lawns to measure"); this
 * loads it, shows how far along it is, or clears it. The list lives in the install's private data (DATA_DIR/measure-list-<name>.json, 0600),
 * never in public_html or git. A new load replaces the old list (kept beside it as .prev.json).
 *
 * On the server (sg.sh trav), from ~/www/traverseplatforms.com, for Traverse Yards:
 *   php sixfold-tools/measure-list.php public_html/api/traverse-yards-rounds.php load "Claire" 2026-12-02 < lawn-lots-2026-12-02.json
 *   php sixfold-tools/measure-list.php public_html/api/traverse-yards-rounds.php progress            every measure account's list
 *   php sixfold-tools/measure-list.php public_html/api/traverse-yards-rounds.php progress "Claire"   one list, lot by lot
 *   php sixfold-tools/measure-list.php public_html/api/traverse-yards-rounds.php clear "Claire"
 * The next batch: the same JSON shape as matthew/claire/lawn-lots-2026-12-02.json (a list of lots: region, id, address, town, acres, kind
 * shade|wood|fair|newer, batch redo|check|new, note = why a redo or check), dated the day it goes to her. From the VM:
 *   bash ~/jarvis/bin/sg.sh trav 'cd ~/www/traverseplatforms.com && php sixfold-tools/measure-list.php public_html/api/traverse-yards-rounds.php load "Claire" 2026-12-09' < lots.json
 * Every lot is checked against the install's houses; one it cannot find stops the load (add --skip-missing to load the rest).
 * Done = a hand measure or a note saved for that house on or after the list's date. */
if (PHP_SAPI !== 'cli') exit;
@ini_set('memory_limit', '1024M');
$args = array_values(array_filter(array_slice($argv, 1), fn($a) => $a !== '--skip-missing'));
$skip = in_array('--skip-missing', $argv, true);
[$f, $op, $who, $date] = $args + [null, null, '', ''];
if (!$f || !in_array($op, ['load', 'progress', 'clear'], true)) { fwrite(STDERR, "usage: php measure-list.php <install api file> load \"<name>\" <YYYY-MM-DD> [--skip-missing] < lots.json\n       php measure-list.php <install api file> progress [\"<name>\"]\n       php measure-list.php <install api file> clear \"<name>\"\n"); exit(2); }
if (!preg_match('#/(rounds|traverse[a-z0-9-]*-rounds|c-[a-z0-9-]+-rounds)\.php$#', '/' . ltrim($f, '/')) || !is_file($f)) { fwrite(STDERR, "not an install API: $f\n"); exit(2); }
$json = $op === 'load' ? stream_get_contents(STDIN) : '';
final class SixfoldOut extends Exception { public array $body; public function __construct(array $b) { parent::__construct('out'); $this->body = $b; } }
define('SIXFOLD_CLI', true);
$_REQUEST = ['action' => 'measurelistcli', 'op' => $op, 'who' => (string) $who, 'date' => (string) $date, 'json' => $json, 'skipmissing' => $skip ? '1' : ''];
$_GET = $_REQUEST; $_SERVER['REQUEST_METHOD'] = 'GET';
$r = null;
try { require realpath($f); } catch (SixfoldOut $e) { $r = $e->body; }
if (!is_array($r)) { fwrite(STDERR, "no answer from the install\n"); exit(1); }
if (empty($r['ok'])) { fwrite(STDERR, 'NOT DONE: ' . ($r['error'] ?? 'unknown') . "\n"); exit(1); }
$line = fn($s) => sprintf('%s: %d of %d done (list of %s); to do: %d redo, %d check, %d new', $s['who'], $s['done'], $s['total'], $s['date'], $s['left']['redo'] ?? 0, $s['left']['check'] ?? 0, $s['left']['new'] ?? 0);
if ($op === 'clear') { echo 'cleared the list for ', $r['cleared'], "\n"; exit; }
if ($op === 'load') { echo 'loaded ', $r['file'], ': ', $line($r), "\n"; foreach ($r['missing'] as $m) echo '  skipped, not found: ', $m, "\n"; exit; }
if (isset($r['lists'])) { if (!$r['lists']) echo "no lists here\n"; foreach ($r['lists'] as $s) echo $line($s), "\n"; exit; }
echo $line($r['list']), "\n";
foreach ($r['list']['items'] as $i) echo '  ', $i['done'] ? '[x] ' : '[ ] ', str_pad($i['batch'], 6), $i['address'], ', ', $i['town'], $i['done'] ? ' - ' . ($i['sq'] ? number_format($i['sq']) . ' sq ft' : 'note only') . (isset($i['by']) ? ' by ' . $i['by'] : '') : '', "\n";
