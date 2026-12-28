<?php
/* Apartment alerts for Matthew (28 Dec 2026: "Set up apartment alerts in Englewood, under $1,500").
   Runs on the Traverse server from the VM timer apt-watch (traverse/ops/vm-timers/apt-watch.*):
   reads Craigslist Denver rentals for Englewood (80110 / 80113) at $1,500 or less, and sends a
   J.A.R.V.I.S. push for listings not seen before. Craigslist dropped its "by owner" filter, so ads
   that read like apartment complexes (move-in specials, months free, clubhouse...) are counted, not sent.
   Seen list: ~/jv-tools/apt-watch-seen.json. Run by hand: php ~/jv-tools/apt-watch.php [--dry] */
date_default_timezone_set('America/Denver');
$DRY = in_array('--dry', $argv ?? [], true);
const AW_MAX = 1500;
const AW_PLACE = '/englewood|80110|80113|sheridan/i';
const AW_MIN = 600;  // below this it is a weekly rate (extended-stay motels)
const AW_COMPLEX = '/months? free|weeks? free|rent free|move[- ]in (special|deal)|special|clubhouse|24\/7|resort|community|leasing office|luxury|look ?& ?lease|apply today|units? available|on-site|fitness|pool|amenities|spa|hot tub|don.t miss|look no further|weekly|no lease|nightly|apartment alternative/i';
$SEEN = getenv('HOME') . '/jv-tools/apt-watch-seen.json';
$UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

function awFetch(string $url, string $ua): string {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_USERAGENT => $ua, CURLOPT_TIMEOUT => 40]);
    $b = (string) curl_exec($c); $s = (int) curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
    return $s === 200 ? $b : '';
}

$found = []; $dups = []; $complex = 0; $pages = 0;
foreach (['englewood', '80110', '80113'] as $q) {
    $html = awFetch('https://denver.craigslist.org/search/apa?max_price=' . AW_MAX . '&query=' . rawurlencode($q), $UA);
    if ($html === '') continue;
    $pages++;
    preg_match_all('~<li class="cl-static-search-result"[^>]*>(.*?)</li>~s', $html, $m);
    foreach ($m[1] as $li) {
        if (!preg_match('~href="([^"]+)"~', $li, $h)) continue;
        $url = html_entity_decode($h[1]);
        $id = basename(parse_url($url, PHP_URL_PATH) ?: $url);
        $title = preg_match('~<div class="title">(.*?)</div>~s', $li, $t) ? trim(html_entity_decode(strip_tags($t[1]))) : '';
        $price = preg_match('~<div class="price">\$?([\d,]+)~', $li, $p) ? (int) str_replace(',', '', $p[1]) : 0;
        $place = preg_match('~<div class="location">(.*?)</div>~s', $li, $l) ? trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags($l[1])))) : '';
        if ($price < AW_MIN || $price > AW_MAX) continue;
        if (!preg_match(AW_PLACE, $place . ' ' . $title . ' ' . $url)) continue;
        if (isset($found[$id])) continue;
        $dup = strtolower(preg_replace('/\W+/', '', $title)) . '|' . $price;   // the same ad posted twice
        if (isset($dups[$dup])) continue; $dups[$dup] = 1;
        /* complexes post a full street address ("14406 E Fremont Ave, Englewood, CO") and amenity lists */
        $cx = (bool) preg_match(AW_COMPLEX, $title) || (bool) preg_match('/^\d{3,6} [NSEW]\.? /', $place) || substr_count($title, ',') >= 2;
        $found[$id] = ['id' => $id, 'url' => $url, 'title' => $title, 'price' => $price, 'place' => $place, 'complex' => $cx];
    }
}
if ($pages === 0) { fwrite(STDERR, "apt-watch: Craigslist gave no page\n"); exit(1); }

$seen = is_file($SEEN) ? (json_decode((string) file_get_contents($SEEN), true) ?: []) : [];
$first = !$seen;
$new = array_filter($found, fn($r) => !isset($seen[$r['id']]));
$newOwnerish = array_values(array_filter($new, fn($r) => !$r['complex']));
$complex = count($new) - count($newOwnerish);
usort($newOwnerish, fn($a, $b) => $a['price'] <=> $b['price']);

$now = time();
foreach ($found as $id => $r) $seen[$id] = $seen[$id] ?? $now;
foreach ($seen as $id => $at) if ($at < $now - 60 * 86400) unset($seen[$id]); // forget after 60 days
$search = 'https://denver.craigslist.org/search/apa?max_price=' . AW_MAX . '&query=englewood&sort=date';

$lines = array_map(fn($r) => '$' . number_format($r['price']) . ' · ' . mb_substr($r['title'], 0, 60) . ($r['place'] !== '' ? ' (' . mb_substr($r['place'], 0, 30) . ')' : ''), array_slice($newOwnerish, 0, 4));
if ($first) {
    $title = 'Apartment alerts are on';
    $text = count(array_filter($found, fn($r) => !$r['complex'])) . ' Englewood rentals at $1,500 or less on Craigslist now (complex ads left out). New ones come to you twice a day.';
} elseif ($newOwnerish) {
    $title = count($newOwnerish) . ' new Englewood rental' . (count($newOwnerish) === 1 ? '' : 's') . ' under $1,500';
    $text = implode("\n", $lines) . (count($newOwnerish) > 4 ? "\n+" . (count($newOwnerish) - 4) . ' more' : '');
} else { $title = ''; $text = ''; }

echo date('D d M H:i') . ' | found ' . count($found) . ' | new ' . count($new) . ' (' . count($newOwnerish) . ' sent, ' . $complex . " complex ads skipped)\n";
foreach ($newOwnerish as $r) echo '  $' . $r['price'] . ' | ' . $r['title'] . ' | ' . $r['place'] . ' | ' . $r['url'] . "\n";
if ($DRY) { echo "(dry run: nothing saved or sent)\n"; if ($title) echo "would push: $title\n$text\n"; exit(0); }

file_put_contents($SEEN, json_encode($seen, JSON_UNESCAPED_SLASHES), LOCK_EX);
if ($title !== '') {
    $P = getenv('HOME') . '/www/traverseplatforms.com/assistant-private';
    require "$P/vendor/autoload.php";
    foreach (glob("$P/lib/*.php") as $f) require_once $f;
    $ok = jvPush($title, $text, $search, 'apt-watch');
    echo 'push ' . ($ok ? 'sent' : 'FAILED') . "\n";
}
