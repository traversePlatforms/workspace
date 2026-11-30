<?php
/* Write-offs from the command line (30 Nov 2026), run over ssh by desk sessions; command line only. Prints one JSON line.
   php jvwo.php report                         counts, the sum of amounts, miles, receipt files (no names, no notes)
   php jvwo.php export                         every document as JSON (receipt files not included), for checking a move
   php jvwo.php import [--replace] < in.json   {expenses:[{id,data}], mileage:[...], taxyear:[...], receipts:[{id,data,file:base64}]}
   php jvwo.php set <expenses|mileage|taxyear> <id|-> < data.json      add or replace one document (the same checks as the page)
   php jvwo.php del <expenses|mileage|taxyear|receipts> <id> */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
foreach (['store', 'writeoffs'] as $f) require __DIR__ . '/lib/' . $f . '.php';
$cmd = (string) ($argv[1] ?? '');
$say = function (array $j): never { echo json_encode($j, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n"; exit(!empty($j['ok']) ? 0 : 1); };
if ($cmd === 'report') $say(woReport());
if ($cmd === 'export') { $a = woAll(); $say($a); }
if ($cmd === 'import') { $in = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($in)) $say(['ok' => false, 'error' => 'not JSON']); $say(woImport($in, in_array('--replace', $argv, true))); }
if ($cmd === 'set') { $d = json_decode((string) stream_get_contents(STDIN), true); $id = (string) ($argv[3] ?? ''); $say(woSet((string) ($argv[2] ?? ''), $id === '-' ? '' : $id, $d)); }
if ($cmd === 'del') $say(woDel((string) ($argv[2] ?? ''), (string) ($argv[3] ?? '')));
$say(['ok' => false, 'error' => 'usage: jvwo.php report|export|import [--replace]|set <col> <id|->|del <col> <id>']);
