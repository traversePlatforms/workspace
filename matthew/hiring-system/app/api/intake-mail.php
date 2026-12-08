<?php
/* Hiring desk: one job-board email in from the command line (for a future mail hook; phase 1 has no mailbox).
 *   php api/intake-mail.php --loc <location slug> [--demo] < file.eml        (--demo: into the demo store)
 * Prints a one-line JSON result (ids and status only). Never served: answers 404 on the web. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/lib.php';
require __DIR__ . '/mail.php';
if (in_array('--demo', $argv, true)) setMode('demo');
$slug = ''; foreach ($argv as $i => $a) if ($a === '--loc') $slug = (string) ($argv[$i + 1] ?? '');
$loc = $slug !== '' ? one('SELECT * FROM locations WHERE slug = ?', [$slug]) : one('SELECT * FROM locations ORDER BY id LIMIT 1');
if (!$loc) { fwrite(STDERR, "No such location.\n"); exit(1); }
$raw = (string) stream_get_contents(STDIN);
if (trim($raw) === '') { fwrite(STDERR, "usage: php intake-mail.php --loc <slug> < file.eml\n"); exit(1); }
try { $r = mailIntake((int) $loc['id'], $raw, 'Mail intake'); }
catch (HireFail $e) { fwrite(STDERR, $e->getMessage() . "\n"); exit(1); }
echo jenc(['ok' => true, 'mail' => $r['mail'], 'status' => $r['result'], 'id' => $r['id'] ?? null, 'missing' => $r['parsed']['missing']]), "\n";
