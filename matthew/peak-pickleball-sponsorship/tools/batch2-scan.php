<?php
/* Batch 2 (2026-11-30, Matthew: "build batch 2 and hold it for me to review"): the desk's own free website look-up, run on one
   candidate company. Uses app/api/scan.php unchanged (robots.txt obeyed, public IPs only, own-domain or free-mail addresses only, no
   Hunter, nothing written to the desk). Optional: the address is geocoded with the US Census geocoder for the miles from Peak.
     echo '{"id":"..","site":"https://..","geo":"1 Main St, Colorado Springs, CO"}' | php tools/batch2-scan.php
   Prints one JSON line: {"id":..,"scan":{...},"geo":{"lat":..,"lon":..,"miles":..}|null} */
define('DESK', 1);
if (!function_exists('lkDesc')) { function lkDesc(string $d): string { return mb_substr(trim($d), 0, 300); } }
require __DIR__ . '/../app/api/scan.php';
$in = json_decode(stream_get_contents(STDIN), true) ?: [];
$L = ['site' => (string) ($in['site'] ?? ''), 'miles' => 0];   /* miles set: scanSite does not geocode on its own */
$out = ['id' => (string) ($in['id'] ?? ''), 'scan' => null, 'geo' => null];
if ($L['site'] !== '') { $s = scanSite($L, null); unset($s['text']); $out['scan'] = $s; }
if (!empty($in['geo']) && ($g = geocode((string) $in['geo']))) $out['geo'] = $g + ['miles' => milesTo($g['lat'], $g['lon'])];
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
