<?php
declare(strict_types=1);
/* Google Business Profile numbers for the weekly business report (shared/tools/eod/weekly.mjs, 29 Nov 2026: Matthew "add traverse's google
 * profile to my weekly numbers"). READ ONLY: it asks Google's Business Profile APIs with the Traverse account's existing sign-in
 * (business.manage, the same one gbp-fetch.php uses for Peak), writes nothing and changes nothing. Not installed on the server:
 *   bash ~/jarvis/bin/sg.sh trav 'php -- <this-week-start> <this-week-end> "<profile title>"' < shared/tools/eod/server/gbp-week.php
 * The profile is found by its title among every profile the Traverse login manages, so Sixfold 365 and Surge work the same way once that
 * login is a Manager on their profiles. Prints ONE JSON object of counts only (no reviewer names, no review text, no token).
 * Google publishes each day's numbers about 3 days late: "complete" says up to which day this week's numbers are in. */
if (PHP_SAPI !== 'cli') exit;
date_default_timezone_set('America/Denver');
$dir = getenv('HOME') . '/www/traverseplatforms.com/assistant-private';
foreach (['store', 'auth', 'google'] as $f) require $dir . '/lib/' . $f . '.php';
function out(array $o): never { echo json_encode($o), "\n"; exit(0); }
$a0 = (string) ($argv[1] ?? ''); $a1 = (string) ($argv[2] ?? ''); $title = trim((string) ($argv[3] ?? ''));
if (!preg_match('/^\d{4}-\d\d-\d\d$/', $a0) || !preg_match('/^\d{4}-\d\d-\d\d$/', $a1) || $title === '') out(['ok' => false, 'error' => 'usage: php -- <start> <end> "<profile title>"']);

$acct = null; foreach (jget('accounts.json') as $e => $a) if (is_array($a) && !empty($a['gbp']) && !empty($a['refresh'])) $acct = (string) $e;
if (!$acct) out(['ok' => false, 'error' => 'no account has granted business.manage']);
$tok = gToken($acct); if (!$tok) out(['ok' => false, 'error' => 'Google sign-in needs reconnecting in J.A.R.V.I.S.']);
$H = ['Authorization: Bearer ' . $tok];
$get = function (string $url) use ($H): array { for ($i = 0; $i < 4; $i++) { $r = http('GET', $url, null, null, $H); if (!in_array($r['_status'] ?? 0, [429, 500, 502, 503], true)) return $r; sleep(2 + 3 * $i); } return $r; };

/* find the profile by title */
$loc = null; $acctName = null;
$ac = $get('https://mybusinessaccountmanagement.googleapis.com/v1/accounts');
foreach ($ac['accounts'] ?? [] as $a) {
    $l = $get('https://mybusinessbusinessinformation.googleapis.com/v1/' . $a['name'] . '/locations?readMask=name,title&pageSize=100');
    foreach ($l['locations'] ?? [] as $x) if (strcasecmp(trim((string) ($x['title'] ?? '')), $title) === 0) { $loc = (string) $x['name']; $acctName = (string) $a['name']; break 2; }
}
if (!$loc) out(['ok' => false, 'error' => "the Traverse login does not manage a profile called \"$title\" (add m.sharpe@traverseplatforms.com as a Manager)"]);
$locId = preg_replace('#^locations/#', '', $loc);

/* daily numbers, last week + this week */
$tz = new DateTimeZone('America/Denver');
$t0 = new DateTime($a0, $tz); $l0 = (clone $t0)->modify('-7 days'); $t1 = new DateTime($a1, $tz);
$M = ['BUSINESS_IMPRESSIONS_DESKTOP_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', 'BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_MOBILE_SEARCH',
    'CALL_CLICKS', 'WEBSITE_CLICKS', 'BUSINESS_DIRECTION_REQUESTS'];
$q = implode('&', array_map(fn($m) => 'dailyMetrics=' . $m, $M))
    . '&dailyRange.startDate.year=' . $l0->format('Y') . '&dailyRange.startDate.month=' . (int) $l0->format('m') . '&dailyRange.startDate.day=' . (int) $l0->format('d')
    . '&dailyRange.endDate.year=' . $t1->format('Y') . '&dailyRange.endDate.month=' . (int) $t1->format('m') . '&dailyRange.endDate.day=' . (int) $t1->format('d');
$p = $get('https://businessprofileperformance.googleapis.com/v1/locations/' . $locId . ':fetchMultiDailyMetricsTimeSeries?' . $q);
if (isset($p['error'])) out(['ok' => false, 'error' => 'performance ' . ($p['_status'] ?? '') . ' ' . mb_substr((string) ($p['error']['message'] ?? ''), 0, 120)]);
$w = ['this' => ['views' => 0, 'calls' => 0, 'website' => 0, 'directions' => 0], 'last' => ['views' => 0, 'calls' => 0, 'website' => 0, 'directions' => 0]];
$lastDataDay = null; $s0 = $t0->format('Y-m-d');
foreach ($p['multiDailyMetricTimeSeries'] ?? [] as $grp) foreach ($grp['dailyMetricTimeSeries'] ?? [] as $s) {
    $m = (string) $s['dailyMetric'];
    $k = str_starts_with($m, 'BUSINESS_IMPRESSIONS') ? 'views' : ($m === 'CALL_CLICKS' ? 'calls' : ($m === 'WEBSITE_CLICKS' ? 'website' : 'directions'));
    foreach ($s['timeSeries']['datedValues'] ?? [] as $v) {
        $d = sprintf('%04d-%02d-%02d', $v['date']['year'], $v['date']['month'], $v['date']['day']); $n = (int) ($v['value'] ?? 0);
        $w[$d >= $s0 ? 'this' : 'last'][$k] += $n;
        if ($n > 0 && ($lastDataDay === null || $d > $lastDataDay)) $lastDataDay = $d;
    }
}

/* reviews: total and average (v4), plus how many arrived this week and last */
$rv = ['total' => null, 'average' => null, 'this' => 0, 'last' => 0]; $pt = '';
for ($i = 0; $i < 10; $i++) {
    $r = $get('https://mybusiness.googleapis.com/v4/' . $acctName . '/' . $loc . '/reviews?pageSize=50&orderBy=updateTime%20desc' . ($pt ? '&pageToken=' . rawurlencode($pt) : ''));
    if (isset($r['error'])) break;
    $rv['total'] = $r['totalReviewCount'] ?? $rv['total']; $rv['average'] = $r['averageRating'] ?? $rv['average'];
    foreach ($r['reviews'] ?? [] as $x) { $d = substr((string) ($x['createTime'] ?? ''), 0, 10); if ($d >= $s0 && $d <= $a1) $rv['this']++; elseif ($d >= $l0->format('Y-m-d') && $d < $s0) $rv['last']++; }
    $pt = (string) ($r['nextPageToken'] ?? ''); if ($pt === '') break;
}
out(['ok' => true, 'title' => $title, 'this' => $w['this'], 'last' => $w['last'], 'complete' => $lastDataDay, 'reviews' => $rv]);
