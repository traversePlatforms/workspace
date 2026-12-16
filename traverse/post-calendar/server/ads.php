<?php
declare(strict_types=1);
/* Ads from the post calendar, Peak only (2026-12-14, Matthew: "Is it possible for the post calendar to also post ads?" ... "yes build it for
 * peak, only i can start spending").
 *
 * An ad is made from a post ("Run as an ad") or from scratch ("New ad"): one real photo or video, the words, a headline, a button, a link, a
 * daily budget, start and end dates, the area (preset places or a city + radius), ages, optional interests, Facebook and/or Instagram, and the
 * goal (landing page views, or link clicks). It is kept in <data>/ads.json (never in state.json: an ad is not a post and has no approval).
 *
 * Save sends it to Meta in this order: the picture or video into the ad account, the creative, a campaign (PAUSED), an ad set (PAUSED) and the
 * ad. The ad itself is made PAUSED too (Matthew 14 Dec: the ad stays fully paused until he presses Start; Meta reviews it after Start). Each id is kept as it
 * comes back, so a refusal halfway is tried again from that step ("Try again"), never made twice.
 *
 * THE RULE: nothing spends until Matthew presses Start on that ad, on his own sign-in (pcAdOwner in api/cal.php: admin named Matthew Sharpe,
 * not a Peak home session, not a staff sign-in, not "see through their eyes", never Claude Check or the editor). Start, un-pause, a budget or
 * end-date change and the monthly cap are his only. The command line never starts or raises anything (pcAdCli: J.A.R.V.I.S.'s jv.php and the
 * runner are command-line), whatever it is asked. Pause is safe: Matthew or the client's own approver (Cammie, posts:full) may pause.
 *
 * The monthly cap (<data>/ads-settings.json, default $300, Matthew changes it in the page): Start, and a budget or end-date change on a
 * running ad, are refused when the most the running ads could spend in any calendar month (daily budget x the days of its run inside that
 * month, for every ad of this calendar that is running, plus this one) would pass the cap. Ads made outside this app are not counted.
 *
 * Results (status, spend, reach, impressions, clicks, CTR, cost per click, link clicks, landing page views) are read from Meta (GET only) when
 * the Ads screen opens (at most every 2 minutes) and by the runner every hour; ended ads for two more days.
 *
 * Which calendars: instances.php 'ads' => ['account' => 'act_...'] (Peak only). Every other calendar answers 404 and shows nothing new.
 * The token: <data>/private/ads-token.json ("token", chmod 600; tools/ads-token.sh push), never printed or sent to the page. */
if (!defined('PC')) { http_response_code(404); exit; }

const PC_AD_PLACES = [   /* the Golden Ring ad's four places (25 Nov 2026, Matthew: "only those"); Meta's city keys */
    'cos' => ['key' => '2423310', 'name' => 'Colorado Springs', 'radius' => 15],
    'den' => ['key' => '2423371', 'name' => 'Denver', 'radius' => 15],
    'pue' => ['key' => '2424125', 'name' => 'Pueblo', 'radius' => 10],
    'cr'  => ['key' => '2423255', 'name' => 'Castle Rock', 'radius' => 10],
];
const PC_AD_CTAS = ['LEARN_MORE' => 'Learn more', 'SIGN_UP' => 'Sign up', 'BOOK_TRAVEL' => 'Book now', 'CONTACT_US' => 'Contact us', 'BUY_TICKETS' => 'Get tickets', 'SHOP_NOW' => 'Shop now'];
const PC_AD_GOALS = ['lpv' => ['LANDING_PAGE_VIEWS', 'Landing page views'], 'clicks' => ['LINK_CLICKS', 'Link clicks']];
const PC_AD_INTERESTS = [['id' => '6003446666731', 'name' => 'Pickleball']];   /* the one offered without a search */
/* every Meta AI change to an ad's picture, video and words, turned off one by one (15 Dec 2026: Meta no longer takes the one 'standard_enhancements'
   switch; this is the Golden Ring ad's own list, read back from Meta, which Meta accepted for the lesson ad) */
const PC_AD_AI_OFF = ['adapt_to_placement', 'add_text_overlay', 'ads_with_benefits', 'advantage_plus_creative', 'app_highlights', 'audio', 'auto_promotion_tag', 'biz_ai', 'carousel_to_video', 'catalog_feed_tag', 'creative_stickers', 'customize_product_recommendation', 'cv_transformation', 'description_automation', 'dha_optimization', 'dynamic_cta_text', 'dynamic_partner_content', 'enable_ncs_testimonials', 'enhance_cta', 'fb_feed_tag', 'fb_reels_tag', 'fb_story_tag', 'feed_caption_optimization', 'generate_cta', 'hide_price', 'hyperlink_formatting', 'ig_feed_tag', 'ig_glados_feed', 'ig_reels_tag', 'ig_stream_tag', 'ig_video_native_subtitle', 'image_animation', 'image_auto_crop', 'image_background_gen', 'image_banner', 'image_brightness_and_contrast', 'image_end_card', 'image_enhancement', 'image_templates', 'image_text_translation', 'image_touchups', 'image_uncrop', 'inline_comment', 'local_store_extension', 'media_liquidity_animated_image', 'media_order', 'media_type_automation', 'multi_creative_post_carousel', 'multi_photo_to_video', 'music_generation', 'pac_genai_recomposition', 'pac_recomposition', 'pac_relaxation', 'product_browsing', 'product_extensions', 'product_metadata_automation', 'product_tags', 'profile_card', 'profile_extension', 'replace_media_text', 'reveal_details_over_time', 'show_destination_blurbs', 'show_summary', 'site_extensions', 'text_extraction_for_headline', 'text_extraction_for_tap_target', 'text_formatting_optimization', 'text_generation', 'text_optimizations', 'text_overlay_translation', 'text_translation', 'translate_voiceover', 'video_auto_crop', 'video_filtering', 'video_highlight', 'video_highlights', 'video_to_image', 'video_uncrop', 'video_uncrop_9x16_to_9x18', 'video_voiceover', 'wa_mm_image_filtering', 'wa_mm_text_truncation_length'];
const PC_AD_CAP_DEFAULT = 0;   /* no cap (Matthew 14 Dec: "We dont need to set a cap for peak. When we make the ad through the post calendar we will see the monthly weekly or daily budget"); 0 = off */
const PC_AD_DAILY_MAX = 50000;     /* $500 a day: a typo guard, not a plan */
const PC_AD_DAYS_MAX = 120;
const PC_AD_SYNC_PAGE = 120;       /* the Ads screen reads Meta at most this often */
const PC_AD_SYNC_RUN = 3600;       /* the runner: every hour */

function pcAdsCfg(): ?array { $c = PC_COMPANY !== '' ? (PC_INSTANCES[PC_COMPANY]['ads'] ?? null) : null; return is_array($c) && preg_match('/^act_\d+$/', (string) ($c['account'] ?? '')) ? $c : null; }
function pcAdsOn(): bool { return pcAdsCfg() !== null; }
function pcAdAccount(): string { return (string) (pcAdsCfg()['account'] ?? ''); }
/** the command line (jv.php, runner.php, any script) never starts, un-pauses or raises an ad */
function pcAdCli(): bool { return PHP_SAPI === 'cli'; }
function pcAdToken(): string { $j = json_decode((string) @file_get_contents(PC_DATA . '/private/ads-token.json'), true); $t = (string) ($j['token'] ?? ''); pcTokensSeen($t); return $t; }
function pcAdsRead(): array { $a = pcJread('ads.json', []); return is_array($a) ? $a + ['ads' => []] : ['ads' => []]; }
/** change ads.json under its own lock: $fn(&$A) */
function pcAdsEdit(callable $fn) { return pcJedit('ads.json', function (&$A) use ($fn) { $A = (is_array($A) ? $A : []) + ['ads' => []]; return $fn($A); }, 0640); }
function pcAdSettings(): array { $s = pcJread('ads-settings.json', []); return ['cap' => (int) ($s['cap'] ?? PC_AD_CAP_DEFAULT), 'capBy' => (string) ($s['capBy'] ?? ''), 'capAt' => (int) ($s['capAt'] ?? 0), 'capSet' => isset($s['cap'])]; }
function pcAdLog(array &$ad, string $by, string $what, array $more = []): void {
    $ad['log'][] = ['at' => pcNow(), 'by' => $by, 'what' => $what] + $more; if (count($ad['log']) > 80) $ad['log'] = array_slice($ad['log'], -80);
    pcEvent(['t' => 'ad', 'id' => $ad['id'], 'by' => $by, 'what' => $what] + $more);
}
function pcMoney(int $cents): string { return '$' . ($cents % 100 ? number_format($cents / 100, 2) : number_format(intdiv($cents, 100))); }

/* ---- dates: whole days, Colorado time ---- */
function pcAdDay(string $d): ?int { if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) return null; $t = DateTime::createFromFormat('!Y-m-d', $d, new DateTimeZone(PC_TZ)); return $t && $t->format('Y-m-d') === $d ? $t->getTimestamp() : null; }
function pcAdToday(): string { return pcWall(pcNow(), 'Y-m-d'); }
function pcAdAddDays(string $d, int $n): string { $t = new DateTime($d . ' 12:00:00', new DateTimeZone(PC_TZ)); $t->modify(($n >= 0 ? '+' : '') . $n . ' days'); return $t->format('Y-m-d'); }
function pcAdDaysBetween(string $a, string $b): int { return (int) round(((pcAdDay($b) ?? 0) - (pcAdDay($a) ?? 0)) / 86400) + 1; }   /* both days counted */
/** the run's days: the start (or today, if it starts earlier and has not run yet) to the end, both counted */
function pcAdDays(array $ad): int { return max(0, pcAdDaysBetween((string) $ad['start'], (string) $ad['end'])); }
function pcAdMost(array $ad): int { return (int) $ad['daily'] * pcAdDays($ad); }

/* ---- the form's fields ---- */
function pcAdUrlOk(string $u): bool { return (bool) preg_match('~^https://[a-z0-9.-]+\.[a-z]{2,}(/\S*)?$~i', $u) && strlen($u) <= 1000; }
/** the media an ad may use: a file in this calendar's media folder (a post's own, or one uploaded for the ad) */
function pcAdMedia($m): ?array {
    $m = (array) $m; $f = (string) ($m['file'] ?? '');
    if (!preg_match('/^[0-9a-f]{24}\.(jpg|png|mp4)$/', $f) || !is_file(PC_MEDIA_DIR . '/' . $f)) return null;
    $vid = substr($f, -4) === '.mp4';
    return ['file' => $f, 'url' => PC_ORIGIN . '/' . PC_PUBLIC . '/media/' . $f, 'kind' => $vid ? 'video' : 'image', 'w' => (int) ($m['w'] ?? 0), 'h' => (int) ($m['h'] ?? 0)];
}
/** read the form into an ad; returns an error in plain words, or null */
function pcAdFields(array &$ad, array $b): ?string {
    $ad['name'] = pcClean($b['name'] ?? ($ad['name'] ?? ''), 80);
    $ad['text'] = pcText($b['text'] ?? '', 2200); if ($ad['text'] === '') return 'Write the words of the ad (the primary text).';
    $ad['headline'] = pcClean($b['headline'] ?? '', 120); if ($ad['headline'] === '') return 'Write a headline (a few words under the picture).';
    $cta = (string) ($b['cta'] ?? 'LEARN_MORE'); if (!isset(PC_AD_CTAS[$cta])) return 'Pick a button.'; $ad['cta'] = $cta;
    $link = trim((string) ($b['link'] ?? '')); if (!pcAdUrlOk($link)) return 'The link must be a full web address starting with https://'; $ad['link'] = $link;
    $daily = (int) round(((float) ($b['daily'] ?? 0)) * 100); if ($daily < 100 || $daily > PC_AD_DAILY_MAX) return 'The daily budget must be between $1 and ' . pcMoney(PC_AD_DAILY_MAX) . '.'; $ad['daily'] = $daily;
    $s = (string) ($b['start'] ?? ''); $e = (string) ($b['end'] ?? '');
    if (pcAdDay($s) === null || pcAdDay($e) === null) return 'Pick a start date and an end date.';
    if (empty($ad['meta']['campaign']) && $s < pcAdToday()) return 'The start date has passed. Pick today or later.';
    if ($e < $s) return 'The end date is before the start date.';
    if (pcAdDaysBetween($s, $e) > PC_AD_DAYS_MAX) return 'An ad here runs at most ' . PC_AD_DAYS_MAX . ' days.';
    $ad['start'] = $s; $ad['end'] = $e;
    $area = []; foreach (array_slice((array) ($b['area'] ?? []), 0, 8) as $x) {
        $x = (array) $x; $p = (string) ($x['preset'] ?? '');
        if ($p !== '') { if (!isset(PC_AD_PLACES[$p])) return 'Unknown place.'; $r = (int) ($x['radius'] ?? PC_AD_PLACES[$p]['radius']); $area[] = ['key' => PC_AD_PLACES[$p]['key'], 'name' => PC_AD_PLACES[$p]['name'], 'region' => 'Colorado', 'radius' => $r, 'preset' => $p]; }
        else { $k = (string) ($x['key'] ?? ''); if (!preg_match('/^\d{3,12}$/', $k)) return 'Pick the city from the list that comes up.'; $area[] = ['key' => $k, 'name' => pcClean($x['name'] ?? '', 60), 'region' => pcClean($x['region'] ?? '', 40), 'radius' => (int) ($x['radius'] ?? 15)]; }
    }
    if (!$area) return 'Pick at least one place.';
    foreach ($area as $x) if ($x['radius'] < 10 || $x['radius'] > 50) return 'A distance around a city must be 10 to 50 miles (' . $x['name'] . ').';
    if (count(array_unique(array_column($area, 'key'))) !== count($area)) return 'A place is in the list twice.';
    $ad['area'] = $area;
    $a0 = (int) ($b['ageMin'] ?? 18); $a1 = (int) ($b['ageMax'] ?? 65);
    if ($a0 < 18 || $a1 > 65 || $a0 > $a1) return 'Ages must be 18 to 65+, the first no more than the second.'; $ad['ageMin'] = $a0; $ad['ageMax'] = $a1;
    $int = []; foreach (array_slice((array) ($b['interests'] ?? []), 0, 10) as $x) { $x = (array) $x; if (!preg_match('/^\d{5,20}$/', (string) ($x['id'] ?? ''))) return 'Pick interests from the list that comes up.'; $int[] = ['id' => (string) $x['id'], 'name' => pcClean($x['name'] ?? '', 80)]; }
    $ad['interests'] = $int;
    $pl = array_values(array_intersect(['fb', 'ig'], (array) ($b['places'] ?? ['fb', 'ig']))); if (!$pl) return 'Pick Facebook, Instagram or both.'; $ad['places'] = $pl;
    $g = (string) ($b['goal'] ?? 'lpv'); if (!isset(PC_AD_GOALS[$g])) return 'Pick what the ad is for.'; $ad['goal'] = $g;
    $m = pcAdMedia($b['media'] ?? null); if (!$m) return 'Add a real photo or video for the ad.'; $ad['media'] = $m;
    if ($ad['name'] === '') $ad['name'] = pcClean($ad['headline'], 80);
    return null;
}
function pcAdNew(string $by, ?string $post): array {
    return ['id' => pcId('a'), 'client' => PC_COMPANY, 'post' => $post, 'state' => 'draft', 'name' => '', 'meta' => [], 'review' => null, 'results' => null, 'log' => [], 'made' => ['by' => $by, 'at' => pcNow()]];
}
/** the link Meta sends people to: the one written, with utm tags added when it has none (so the club's site analytics see the ad) */
function pcAdLink(array $ad): string {
    $u = (string) $ad['link']; if (stripos($u, 'utm_') !== false) return $u;
    $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower((string) $ad['name'])), '-') ?: 'ad';
    return $u . (strpos($u, '?') === false ? '?' : '&') . 'utm_source=meta&utm_medium=paid&utm_campaign=' . substr($slug, 0, 50);
}

/* ---- the monthly cap ---- */
/** the months [Y-m] a run touches */
function pcAdMonths(string $s, string $e): array { $out = []; $m = substr($s, 0, 7); while ($m <= substr($e, 0, 7)) { $out[] = $m; $m = (new DateTime($m . '-15'))->modify('+1 month')->format('Y-m'); } return $out; }
/** the most an ad could spend in month $ym: its daily budget x the days of its run in that month (from the day it first ran, or its start) */
function pcAdMonthMost(array $ad, string $ym, ?string $from = null): int {
    $s = max((string) $ad['start'], $from ?? (string) ($ad['ranFrom'] ?? $ad['start'])); $e = (string) $ad['end'];
    $m0 = $ym . '-01'; $m1 = (new DateTime($m0))->modify('last day of this month')->format('Y-m-d');
    $a = max($s, $m0); $b = min($e, $m1); return $a > $b ? 0 : (int) $ad['daily'] * pcAdDaysBetween($a, $b);
}
/** null when $cand (running from $from) fits under the cap with every other running ad; else the refusal in plain words */
function pcAdCapCheck(array $A, array $cand): ?string {
    $cap = pcAdSettings()['cap']; if ($cap <= 0) return null;   /* no cap set: nothing to check */
    $from = max((string) $cand['start'], pcAdToday());
    foreach (pcAdMonths($from, (string) $cand['end']) as $ym) {
        $mine = pcAdMonthMost($cand, $ym, $from); $others = 0; $names = [];
        foreach ((array) $A['ads'] as $x) if ($x['id'] !== $cand['id'] && ($x['state'] ?? '') === 'active') { $n = pcAdMonthMost($x, $ym); if ($n > 0) { $others += $n; $names[] = $x['name'] . ' ' . pcMoney($n); } }
        if ($mine + $others > $cap) {
            $mon = (new DateTime($ym . '-15'))->format('F Y');
            return 'Over the monthly cap: in ' . $mon . ' this ad could spend up to ' . pcMoney($mine) . ($others ? ' and the running ads up to ' . pcMoney($others) . ' (' . implode(', ', $names) . ')' : '') . ', ' . pcMoney($mine + $others) . ' in all; the cap is ' . pcMoney($cap) . ' a month. Lower the daily budget, end it sooner, pause another ad, or raise the cap.';
        }
    }
    return null;
}

/* ---- Meta (Marketing API). Every call through pcGraph (never throws, never returns a token) ---- */
function pcAdG(string $method, string $path, array $f = []): array { $t = pcAdToken(); if ($t === '') return ['error' => ['message' => 'No ads token on the server (tools/ads-token.sh push).']]; return pcGraph($method, $path, $f + ['access_token' => $t]); }
/** Meta's refusal, with a plain hint for the ones we know */
function pcAdErr(array $r): string {
    $m = pcErr($r); $u = (string) ($r['error']['error_user_msg'] ?? ''); if ($u !== '' && strpos($m, $u) === false) $m .= ' ' . $u;
    if (preg_match('/development mode|in development|\(#3\)/i', $m)) $m .= ' (Meta lets this app make ads only once the "Traverse Claude" app is Live in developers.facebook.com; until then make the ad in Ads Manager.)';
    return pcScrub(mb_substr($m, 0, 600));
}
function pcAdTargeting(array $ad): array {
    $t = ['geo_locations' => ['cities' => array_map(fn($x) => ['key' => $x['key'], 'radius' => (int) $x['radius'], 'distance_unit' => 'mile'], $ad['area']), 'location_types' => ['home', 'recent']],
          'age_min' => (int) $ad['ageMin'], 'age_max' => (int) $ad['ageMax'], 'targeting_automation' => ['advantage_audience' => 0]];   /* RULE for every Peak ad: no state or country-wide area, no Advantage audience, no geo expansion */
    if ($ad['interests']) $t['flexible_spec'] = [['interests' => array_map(fn($x) => ['id' => $x['id'], 'name' => $x['name']], $ad['interests'])]];
    $t['publisher_platforms'] = array_values(array_map(fn($p) => $p === 'fb' ? 'facebook' : 'instagram', $ad['places']));
    if (in_array('fb', $ad['places'], true)) $t['facebook_positions'] = ['feed', 'story', 'facebook_reels'];
    if (in_array('ig', $ad['places'], true)) $t['instagram_positions'] = ['stream', 'story', 'reels'];
    return $t;
}
function pcAdIso(string $d, string $t): string { return (new DateTime($d . ' ' . $t, new DateTimeZone(PC_TZ)))->format('Y-m-d\TH:i:sO'); }
/** send (or carry on sending) an ad to Meta: every step keeps its id, so a step that worked is never made twice. Returns null or the error */
function pcAdBuild(array &$ad, array $client, string $by): ?string {
    $act = pcAdAccount(); $M = (array) ($ad['meta'] ?? []); $vid = ($ad['media']['kind'] ?? '') === 'video';
    $fail = function (string $step, array $r) use (&$ad, &$M, $by): string { $ad['meta'] = $M; $ad['state'] = 'failed'; $e = $step . ': ' . pcAdErr($r); $ad['error'] = $e; pcAdLog($ad, $by, 'Meta refused (' . $e . '). Nothing spends; Try again carries on from here.'); return $e; };
    if (empty($client['page_id'])) { $ad['state'] = 'failed'; return $ad['error'] = 'This calendar has no Facebook Page set.'; }
    if (!$vid && empty($M['image_hash'])) {
        $path = PC_MEDIA_DIR . '/' . $ad['media']['file']; $bytes = @file_get_contents($path); if ($bytes === false) { $ad['state'] = 'failed'; return $ad['error'] = 'The picture is missing on the server. Pick it again.'; }
        $r = pcAdG('POST', $act . '/adimages', ['bytes' => base64_encode($bytes)]);
        $h = ''; foreach ((array) ($r['images'] ?? []) as $im) { $h = (string) ($im['hash'] ?? ''); break; }
        if ($h === '') return $fail('The picture', $r); $M['image_hash'] = $h;
    }
    if ($vid && empty($M['video_id'])) {
        $r = pcAdG('POST', $act . '/advideos', ['file_url' => $ad['media']['url'], 'name' => mb_substr((string) $ad['name'], 0, 60)]);
        if (empty($r['id'])) return $fail('The video', $r); $M['video_id'] = (string) $r['id'];
    }
    if ($vid && empty($M['thumb'])) {   /* Meta needs the video processed (and a still from it) before the creative */
        $r = pcAdG('GET', $M['video_id'], ['fields' => 'status,picture']); $st = (string) ($r['status']['video_status'] ?? '');
        if ($st === 'error') return $fail('The video', ['error' => ['message' => 'Meta could not process the video.']]);
        if ($st !== 'ready') { $ad['meta'] = $M; $ad['state'] = 'building'; $ad['error'] = ''; return null; }   /* the runner carries on */
        $tr = pcAdG('GET', $M['video_id'] . '/thumbnails', ['fields' => 'uri,is_preferred']); $u = '';
        foreach ((array) ($tr['data'] ?? []) as $x) if ($u === '' || !empty($x['is_preferred'])) $u = (string) ($x['uri'] ?? '');
        $M['thumb'] = $u !== '' ? $u : (string) ($r['picture'] ?? '');
        if ($M['thumb'] === '') return $fail('The video', ['error' => ['message' => 'Meta gave no still for the video yet.']]);
    }
    if (empty($M['creative'])) {
        $link = pcAdLink($ad); $cta = ['type' => $ad['cta'], 'value' => ['link' => $link]];
        $spec = ['page_id' => (string) $client['page_id']] + (!empty($client['ig_id']) && in_array('ig', $ad['places'], true) ? ['instagram_user_id' => (string) $client['ig_id']] : []);
        if ($vid) $spec['video_data'] = ['video_id' => $M['video_id'], 'image_url' => $M['thumb'], 'message' => $ad['text'], 'title' => $ad['headline'], 'call_to_action' => $cta];
        else $spec['link_data'] = ['image_hash' => $M['image_hash'], 'link' => $link, 'message' => $ad['text'], 'name' => $ad['headline'], 'call_to_action' => $cta];
        $r = pcAdG('POST', $act . '/adcreatives', ['name' => mb_substr($ad['name'] . ' (Posts ' . $ad['id'] . ')', 0, 100), 'object_story_spec' => json_encode($spec, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            'degrees_of_freedom_spec' => json_encode(['creative_features_spec' => array_fill_keys(PC_AD_AI_OFF, ['enroll_status' => 'OPT_OUT'])])]);   /* Meta's AI changes to the picture and words: off */
        if (empty($r['id'])) return $fail('The ad\'s picture and words', $r); $M['creative'] = (string) $r['id'];
    }
    if (empty($M['campaign'])) {
        $r = pcAdG('POST', $act . '/campaigns', ['name' => mb_substr($ad['name'], 0, 60) . ' · Posts ' . pcWall(pcNow(), 'j M Y'), 'objective' => 'OUTCOME_TRAFFIC', 'status' => 'PAUSED', 'buying_type' => 'AUCTION', 'special_ad_categories' => '[]', 'is_adset_budget_sharing_enabled' => 'false']);   /* 15 Dec 2026: Meta now requires this when the budget is on the ad set */
        if (empty($r['id'])) return $fail('The campaign', $r); $M['campaign'] = (string) $r['id'];
    }
    if (empty($M['adset'])) {
        $st = max(pcAdDay((string) $ad['start']) ?? 0, pcNow() + 600);
        $r = pcAdG('POST', $act . '/adsets', ['name' => mb_substr(implode(', ', array_column($ad['area'], 'name')), 0, 80) . ' · ' . $ad['ageMin'] . '-' . $ad['ageMax'] . ($ad['ageMax'] >= 65 ? '+' : ''),
            'campaign_id' => $M['campaign'], 'status' => 'PAUSED', 'daily_budget' => (string) (int) $ad['daily'], 'billing_event' => 'IMPRESSIONS', 'optimization_goal' => PC_AD_GOALS[$ad['goal']][0],
            'bid_strategy' => 'LOWEST_COST_WITHOUT_CAP', 'destination_type' => 'WEBSITE', 'start_time' => (new DateTime('@' . $st))->setTimezone(new DateTimeZone(PC_TZ))->format('Y-m-d\TH:i:sO'),
            'end_time' => pcAdIso((string) $ad['end'], '23:59:00'), 'targeting' => json_encode(pcAdTargeting($ad), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
        if (empty($r['id'])) return $fail('The ad set (who sees it, budget, dates)', $r); $M['adset'] = (string) $r['id'];
    }
    if (empty($M['ad'])) {   /* PAUSED like its campaign and ad set (Matthew 14 Dec, "yes do all three": fully paused until he presses Start) */
        $r = pcAdG('POST', $act . '/ads', ['name' => mb_substr($ad['name'], 0, 80), 'adset_id' => $M['adset'], 'creative' => json_encode(['creative_id' => $M['creative']]), 'status' => 'PAUSED']);
        if (empty($r['id'])) return $fail('The ad', $r); $M['ad'] = (string) $r['id'];
    }
    $ad['meta'] = $M; $ad['error'] = ''; if (in_array($ad['state'], ['draft', 'building', 'failed'], true)) $ad['state'] = 'built';
    pcAdLog($ad, $by, 'Made in Peak\'s ad account, paused: nothing spends until Matthew presses Start');
    pcAdSync($ad);
    return null;
}
/** read the ad's status and numbers from Meta (GET only); never starts or stops anything */
function pcAdSync(array &$ad): void {
    $M = (array) ($ad['meta'] ?? []); if (empty($M['ad'])) return;
    $c = pcAdG('GET', $M['campaign'], ['fields' => 'effective_status,status']);
    $s = pcAdG('GET', $M['adset'], ['fields' => 'effective_status,status,daily_budget,end_time']);
    $a = pcAdG('GET', $M['ad'], ['fields' => 'effective_status,status,ad_review_feedback']);
    if (pcErr($a) !== '' || pcErr($c) !== '') { $ad['syncError'] = pcAdErr(pcErr($a) !== '' ? $a : $c); $ad['synced'] = pcNow(); return; }
    $ad['syncError'] = '';
    $ae = (string) ($a['effective_status'] ?? ''); if (($a['status'] ?? '') === 'PAUSED' && !in_array($ae, ['DISAPPROVED', 'WITH_ISSUES'], true)) $ae = 'NOT_SENT';   /* paused before Start: not reviewed yet */ $ce = (string) ($c['effective_status'] ?? ''); $se = (string) ($s['effective_status'] ?? '');
    $fb = []; foreach ((array) ($a['ad_review_feedback']['global'] ?? []) as $k => $v) $fb[] = is_string($v) ? $v : (string) $k;
    $ad['review'] = in_array($ae, ['DISAPPROVED'], true) ? ['state' => 'rejected', 'why' => $fb ? implode(' ', $fb) : 'Meta did not say why.']
        : (in_array($ae, ['PENDING_REVIEW', 'IN_PROCESS'], true) ? ['state' => 'review'] : ($ae === 'WITH_ISSUES' ? ['state' => 'issues', 'why' => $fb ? implode(' ', $fb) : 'Meta flagged an issue.'] : ['state' => $ae === '' ? 'unknown' : ($ae === 'NOT_SENT' ? 'notyet' : 'ok')]));
    $ad['metaStatus'] = ['campaign' => $ce, 'adset' => $se, 'ad' => $ae];
    $running = ($c['status'] ?? '') === 'ACTIVE' && ($s['status'] ?? '') === 'ACTIVE';
    $endTs = pcAdDay((string) $ad['end']); $over = $endTs !== null && pcNow() > $endTs + 86400;
    if ($over) $ad['state'] = 'ended';
    elseif ($running && $ad['state'] !== 'active') { $ad['state'] = 'active'; $ad['ranFrom'] = $ad['ranFrom'] ?? pcAdToday(); pcAdLog($ad, 'Meta', 'Running in Meta (switched on outside this app)'); }
    elseif (!$running && $ad['state'] === 'active') { $ad['state'] = 'paused'; pcAdLog($ad, 'Meta', 'Paused in Meta (outside this app)'); }
    $i = pcAdG('GET', $M['campaign'] . '/insights', ['fields' => 'spend,impressions,reach,clicks,ctr,cpc,inline_link_clicks,cost_per_inline_link_click,actions', 'date_preset' => 'maximum']);
    if (pcErr($i) === '') {
        $r = (array) (($i['data'] ?? [])[0] ?? []); $act = function (string $k) use ($r): int { foreach ((array) ($r['actions'] ?? []) as $x) if (($x['action_type'] ?? '') === $k) return (int) $x['value']; return 0; };
        $ad['results'] = ['spend' => (float) ($r['spend'] ?? 0), 'impressions' => (int) ($r['impressions'] ?? 0), 'reach' => (int) ($r['reach'] ?? 0), 'clicks' => (int) ($r['clicks'] ?? 0),
            'ctr' => (float) ($r['ctr'] ?? 0), 'cpc' => (float) ($r['cpc'] ?? 0), 'linkClicks' => (int) ($r['inline_link_clicks'] ?? 0), 'cplc' => (float) ($r['cost_per_inline_link_click'] ?? 0), 'lpv' => $act('landing_page_view'), 'at' => pcNow()];
    }
    pcAdSyncPlaces($ad);   /* Facebook and Instagram side by side (16 Dec 2026) */
    $ad['synced'] = pcNow();
}
/** Start (or start again after a pause): Matthew's own sign-in only, checked in api/cal.php; never from the command line */
function pcAdStart(array &$ad, array $A, string $by, string $said): ?string {
    if (pcAdCli()) return 'Ads are started only from Matthew\'s own sign-in in the page, never from the command line.';
    if (!in_array($ad['state'], ['built', 'paused'], true) || empty($ad['meta']['ad'])) return 'This ad is not ready to start (' . $ad['state'] . ').';
    if (($ad['review']['state'] ?? '') === 'rejected') return 'Meta rejected this ad: ' . ($ad['review']['why'] ?? '') . ' Make a new ad with the change.';
    if ((string) $ad['end'] < pcAdToday()) return 'Its end date has passed. Change the end date first.';
    if (($e = pcAdCapCheck($A, $ad)) !== null) return $e;
    $M = $ad['meta'];
    if ((string) $ad['start'] < pcAdToday() || empty($ad['ranFrom'])) {   /* make sure Meta's run matches the dates shown */
        $r = pcAdG('POST', $M['adset'], ['end_time' => pcAdIso((string) $ad['end'], '23:59:00'), 'daily_budget' => (string) (pcAdSplitOn($ad) ? pcAdSplitShares((int) $ad['daily'])[0] : (int) $ad['daily'])]);   /* split: Facebook's half */
        if (pcErr($r) !== '') return 'Meta refused: ' . pcAdErr($r);
    }
    $r = pcAdG('POST', $M['ad'], ['status' => 'ACTIVE']); if (pcErr($r) !== '') return 'Meta refused the ad: ' . pcAdErr($r);   /* the ad first: it waits for Meta's review inside the paused campaign */
    $r = pcAdG('POST', $M['adset'], ['status' => 'ACTIVE']); if (pcErr($r) !== '') { pcAdG('POST', $M['ad'], ['status' => 'PAUSED']); return 'Meta refused the ad set: ' . pcAdErr($r); }
    $igSet = pcAdSplitOn($ad) ? (string) $ad['split']['ig']['adset'] : '';   /* split: the Instagram ad set (Pause stopped it too) */
    if ($igSet !== '') { $r = pcAdG('POST', $igSet, ['status' => 'ACTIVE']); if (pcErr($r) !== '') { pcAdG('POST', $M['adset'], ['status' => 'PAUSED']); pcAdG('POST', $M['ad'], ['status' => 'PAUSED']); return 'Meta refused the Instagram ad set: ' . pcAdErr($r); } }
    $r = pcAdG('POST', $M['campaign'], ['status' => 'ACTIVE']);
    if (pcErr($r) !== '') { if ($igSet !== '') pcAdG('POST', $igSet, ['status' => 'PAUSED']); pcAdG('POST', $M['adset'], ['status' => 'PAUSED']); pcAdG('POST', $M['ad'], ['status' => 'PAUSED']); return 'Meta refused the campaign: ' . pcAdErr($r) . ' Nothing was started.'; }
    $was = $ad['state']; $ad['state'] = 'active'; $ad['ranFrom'] = max((string) $ad['start'], pcAdToday()); $ad['started'] = ['by' => $by, 'at' => pcNow(), 'said' => $said];
    pcAdLog($ad, $by, ($was === 'paused' ? 'Started again' : 'Started') . ': ' . pcMoney((int) $ad['daily']) . ' a day, ' . pcAdDays($ad) . ' days (' . $ad['start'] . ' to ' . $ad['end'] . '), at most ' . pcMoney(pcAdMost($ad)), $said !== '' ? ['said' => $said] : []);
    return null;
}
/** Pause: the campaign first (it switches everything off), then the ad set. Matthew or the client's own approver */
function pcAdPause(array &$ad, string $by): ?string {
    if (empty($ad['meta']['campaign'])) return 'This ad is not in Meta yet.';
    $r1 = pcAdG('POST', $ad['meta']['campaign'], ['status' => 'PAUSED']); $r2 = pcAdG('POST', $ad['meta']['adset'], ['status' => 'PAUSED']);
    if (pcAdSplitOn($ad)) pcAdG('POST', (string) $ad['split']['ig']['adset'], ['status' => 'PAUSED']);   /* split: the Instagram half stops too */
    if (pcErr($r1) !== '' && pcErr($r2) !== '') return 'Meta refused: ' . pcAdErr($r1);
    if ($ad['state'] === 'active') $ad['state'] = 'paused';
    pcAdLog($ad, $by, 'Paused' . (pcErr($r1) !== '' ? ' (the ad set; Meta refused the campaign: ' . pcAdErr($r1) . ')' : ''));
    return null;
}
/** a new daily budget and/or end date on an ad already in Meta: Matthew only; a running ad is checked against the cap */
function pcAdBudget(array &$ad, array $A, int $daily, string $end, string $by, string $said): ?string {
    if (pcAdCli()) return 'Budgets are changed only from Matthew\'s own sign-in in the page.';
    if ($daily < 100 || $daily > PC_AD_DAILY_MAX) return 'The daily budget must be between $1 and ' . pcMoney(PC_AD_DAILY_MAX) . '.';
    if (pcAdDay($end) === null || $end < (string) $ad['start'] || $end < pcAdToday()) return 'Pick an end date from today on, not before the start.';
    if (pcAdDaysBetween((string) $ad['start'], $end) > PC_AD_DAYS_MAX) return 'An ad here runs at most ' . PC_AD_DAYS_MAX . ' days.';
    $new = ['daily' => $daily, 'end' => $end] + $ad;
    if ($ad['state'] === 'active' && ($e = pcAdCapCheck($A, $new)) !== null) return $e;
    $on = pcAdSplitOn($ad); $igSet = (string) ($ad['split']['ig']['adset'] ?? ''); [$fbC, $igC] = pcAdSplitShares($daily);
    if ($igSet !== '' && $igC < 100) return 'Split between Facebook and Instagram, each half must be at least $1 a day: at least $2 a day in all.';
    if (!empty($ad['meta']['adset'])) { $r = pcAdG('POST', $ad['meta']['adset'], ['daily_budget' => (string) ($on ? $fbC : $daily), 'end_time' => pcAdIso($end, '23:59:00')]); if (pcErr($r) !== '') return 'Meta refused: ' . pcAdErr($r); }
    if ($igSet !== '') { $r = pcAdG('POST', $igSet, ['daily_budget' => (string) $igC, 'end_time' => pcAdIso($end, '23:59:00')]); if (pcErr($r) !== '') return 'Meta refused the Instagram half: ' . pcAdErr($r) . ($on ? ' (Facebook\'s half was changed)' : ''); }   /* split: halves; ready: the paused Instagram half follows */
    $old = pcMoney((int) $ad['daily']) . '/day to ' . $ad['end']; $ad['daily'] = $daily; $ad['end'] = $end; if ($ad['state'] === 'ended' && $end >= pcAdToday()) $ad['state'] = 'paused';
    pcAdLog($ad, $by, 'Budget changed: ' . $old . ' -> ' . pcMoney($daily) . '/day to ' . $end . ' (at most ' . pcMoney(pcAdMost($ad)) . ' in all)', $said !== '' ? ['said' => $said] : []);
    return null;
}
/* ---- the Facebook / Instagram split (16 Dec 2026, Matthew: "i want them split between facebook and instagram 5$ is a low amount so its a bit
 * silly but it is what it is"). Meta was sending about 95% of a $5 ad to Facebook. The split keeps the ad's daily total and halves it:
 *   1. Make the Instagram ad set (pcAdSplitPrepare, the command line may do this: nothing spends): a copy of the ad's live ad set, read back
 *      from Meta (targeting, goal, billing, end), placed on Instagram only (feed, stories, reels), half the budget, in the same campaign, with
 *      its own ad and creative (the same video, words and button; the link's utm_source says instagram). Made PAUSED, ad and ad set.
 *   2. Start split (pcAdSplitStart, Matthew's own sign-in only, never the command line): the existing ad set goes to Facebook only (feed,
 *      stories, reels) at the other half, then the Instagram ad and ad set are switched on. If any of it is refused, what was changed is put back
 *      (the old targeting and budget, the Instagram pair paused) and the error shown. Changing the placements restarts Meta's learning on the
 *      existing ad set; the page says so before he taps.
 * Results: Meta's numbers broken down by platform (insights, breakdowns=publisher_platform) side by side, before and after the split.
 * Pause stops the campaign, so both halves stop; Start again starts it. A budget change after the split halves the new daily total. ---- */
const PC_AD_SPLIT_FIELDS = 'name,status,daily_budget,optimization_goal,billing_event,bid_strategy,destination_type,end_time,targeting,campaign_id';
/** [Facebook's cents, Instagram's cents] of a daily total */
function pcAdSplitShares(int $daily): array { $ig = intdiv($daily, 2); return [$daily - $ig, $ig]; }
function pcAdSplitOn(array $ad): bool { return ($ad['split']['state'] ?? '') === 'on'; }
/** a live ad set's targeting, placed on one platform only ('facebook' or 'instagram'), positions as every Peak ad has them */
function pcAdSplitTargeting(array $t, string $only): array {
    unset($t['facebook_positions'], $t['instagram_positions'], $t['messenger_positions'], $t['audience_network_positions'], $t['device_platforms']);
    if (isset($t['geo_locations']['cities'])) $t['geo_locations']['cities'] = array_map(fn($c) => ['key' => (string) $c['key'], 'radius' => (int) $c['radius'], 'distance_unit' => (string) ($c['distance_unit'] ?? 'mile')], (array) $t['geo_locations']['cities']);
    $t['publisher_platforms'] = [$only];
    if ($only === 'facebook') $t['facebook_positions'] = ['feed', 'story', 'facebook_reels']; else $t['instagram_positions'] = ['stream', 'story', 'reels'];
    return $t;
}
/** the link with utm_source set to $src (only when the link carries utm tags) */
function pcAdUtmSource(string $u, string $src): string {
    if (stripos($u, 'utm_') === false) return $u;
    return preg_match('/([?&])utm_source=[^&#]*/i', $u) ? (string) preg_replace('/([?&])utm_source=[^&#]*/i', '${1}utm_source=' . $src, $u) : $u . (strpos($u, '?') === false ? '?' : '&') . 'utm_source=' . $src;
}
/** step 1: the Instagram ad set, ad and creative, all PAUSED; each id kept as it comes back (a refusal halfway carries on from there) */
function pcAdSplitPrepare(array &$ad, string $by): ?string {
    $M = (array) ($ad['meta'] ?? []); if (empty($M['adset']) || empty($M['creative']) || empty($M['campaign'])) return 'This ad is not in Meta yet.';
    if (in_array($ad['state'], ['ended', 'failed', 'draft', 'building'], true)) return 'Only an ad in Meta that has not ended can be split (' . $ad['state'] . ').';
    $S = (array) ($ad['split'] ?? []); if (($S['state'] ?? '') === 'on') return 'This ad is already split.';
    $act = pcAdAccount(); $ig = (array) ($S['ig'] ?? []);
    $save = function (string $state) use (&$ad, &$S, &$ig, $by) { $S['ig'] = $ig; $S['state'] = $state; $S['made'] = $S['made'] ?? ['by' => $by, 'at' => pcNow()]; $ad['split'] = $S; };
    $live = pcAdG('GET', $M['adset'], ['fields' => PC_AD_SPLIT_FIELDS]);
    if (pcErr($live) !== '' || empty($live['targeting'])) { $save('failed'); return $S['error'] = $ad['split']['error'] = 'Reading the ad set: ' . pcAdErr($live); }
    if (empty($S['was'])) $S['was'] = ['targeting' => $live['targeting'], 'daily' => (int) ($live['daily_budget'] ?? $ad['daily'])];   /* what Start split changes, kept to put back */
    [$fbC, $igC] = pcAdSplitShares((int) $ad['daily']);
    if (empty($ig['creative'])) {
        $c = pcAdG('GET', $M['creative'], ['fields' => 'object_story_spec']); $spec = (array) ($c['object_story_spec'] ?? []);
        if (pcErr($c) !== '' || !$spec) { $save('failed'); return $ad['split']['error'] = 'Reading the ad\'s creative: ' . pcAdErr($c); }
        foreach (['video_data', 'link_data'] as $k) if (isset($spec[$k])) {
            $d = &$spec[$k];
            if ($k === 'video_data' && !empty($d['image_hash'])) unset($d['image_url']);
            unset($d['call_to_action']['value']['link_format']);
            if (!empty($d['call_to_action']['value']['link'])) $d['call_to_action']['value']['link'] = pcAdUtmSource((string) $d['call_to_action']['value']['link'], 'instagram');
            if (!empty($d['link'])) $d['link'] = pcAdUtmSource((string) $d['link'], 'instagram');
            unset($d);
        }
        $client = pcState()['clients'][PC_COMPANY] ?? []; if (empty($spec['instagram_user_id']) && !empty($client['ig_id'])) $spec['instagram_user_id'] = (string) $client['ig_id'];
        $r = pcAdG('POST', $act . '/adcreatives', ['name' => mb_substr($ad['name'] . ' · Instagram (Posts ' . $ad['id'] . ')', 0, 100), 'object_story_spec' => json_encode($spec, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            'degrees_of_freedom_spec' => json_encode(['creative_features_spec' => array_fill_keys(PC_AD_AI_OFF, ['enroll_status' => 'OPT_OUT'])])]);
        if (empty($r['id'])) { $save('failed'); return $ad['split']['error'] = 'The Instagram creative: ' . pcAdErr($r); } $ig['creative'] = (string) $r['id'];
        $ig['link'] = (string) ($spec['video_data']['call_to_action']['value']['link'] ?? $spec['link_data']['link'] ?? '');
    }
    if (empty($ig['adset'])) {
        $r = pcAdG('POST', $act . '/adsets', ['name' => mb_substr((string) ($live['name'] ?? $ad['name']), 0, 70) . ' · Instagram', 'campaign_id' => (string) $live['campaign_id'], 'status' => 'PAUSED',
            'daily_budget' => (string) $igC, 'billing_event' => (string) ($live['billing_event'] ?? 'IMPRESSIONS'), 'optimization_goal' => (string) ($live['optimization_goal'] ?? PC_AD_GOALS[$ad['goal']][0]),
            'bid_strategy' => (string) ($live['bid_strategy'] ?? 'LOWEST_COST_WITHOUT_CAP'), 'destination_type' => (string) ($live['destination_type'] ?? 'WEBSITE'),
            'start_time' => (new DateTime('@' . (pcNow() + 600)))->setTimezone(new DateTimeZone(PC_TZ))->format('Y-m-d\TH:i:sO'), 'end_time' => (string) ($live['end_time'] ?? pcAdIso((string) $ad['end'], '23:59:00')),
            'targeting' => json_encode(pcAdSplitTargeting((array) $live['targeting'], 'instagram'), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
        if (empty($r['id'])) { $save('failed'); return $ad['split']['error'] = 'The Instagram ad set: ' . pcAdErr($r); } $ig['adset'] = (string) $r['id'];
    }
    if (empty($ig['ad'])) {
        $r = pcAdG('POST', $act . '/ads', ['name' => mb_substr($ad['name'], 0, 66) . ' · Instagram', 'adset_id' => $ig['adset'], 'creative' => json_encode(['creative_id' => $ig['creative']]), 'status' => 'PAUSED']);
        if (empty($r['id'])) { $save('failed'); return $ad['split']['error'] = 'The Instagram ad: ' . pcAdErr($r); } $ig['ad'] = (string) $r['id'];
    }
    $S['error'] = ''; $save('ready');
    pcAdLog($ad, $by, 'Instagram half made in Meta, paused: ' . pcMoney($igC) . ' a day on Instagram only. Nothing changes until Matthew taps Start split.');
    return null;
}
/** step 2: Matthew's own sign-in only. The existing ad set to Facebook only at its half, then the Instagram pair on; all or nothing */
function pcAdSplitStart(array &$ad, string $by, string $said): ?string {
    if (pcAdCli()) return 'The split is started only from Matthew\'s own sign-in in the page, never from the command line.';
    $S = (array) ($ad['split'] ?? []); if (($S['state'] ?? '') !== 'ready' || empty($S['ig']['ad'])) return 'The Instagram half is not ready.';
    if ($ad['state'] !== 'active') return 'Start split only while the ad is running (it is ' . $ad['state'] . ').';
    $M = $ad['meta']; $ig = $S['ig']; [$fbC, $igC] = pcAdSplitShares((int) $ad['daily']);
    $live = pcAdG('GET', $M['adset'], ['fields' => PC_AD_SPLIT_FIELDS]);
    if (pcErr($live) !== '' || empty($live['targeting'])) return 'Meta did not answer: ' . pcAdErr($live) . ' Nothing was changed.';
    $was = ['targeting' => $live['targeting'], 'daily' => (int) ($live['daily_budget'] ?? $ad['daily'])];
    $back = function () use ($M, $ig, $was): string {   /* put everything back: the Instagram pair paused, the old placements and budget */
        $e = [];
        foreach ([$ig['ad'], $ig['adset']] as $id) { $r = pcAdG('POST', $id, ['status' => 'PAUSED']); if (pcErr($r) !== '') $e[] = 'pausing ' . $id . ': ' . pcAdErr($r); }
        $r = pcAdG('POST', $M['adset'], ['targeting' => json_encode($was['targeting'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'daily_budget' => (string) $was['daily']]);
        if (pcErr($r) !== '') $e[] = 'putting the ad set back: ' . pcAdErr($r);
        return $e ? ' Putting it back was refused too (' . implode('; ', $e) . '): check it in Ads Manager.' : ' Everything was put back as it was.';
    };
    $r = pcAdG('POST', $M['adset'], ['targeting' => json_encode(pcAdSplitTargeting((array) $live['targeting'], 'facebook'), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'daily_budget' => (string) $fbC]);
    if (pcErr($r) !== '') { $more = $back(); pcAdLog($ad, $by, 'Start split refused by Meta (the Facebook half): ' . pcAdErr($r) . $more); return 'Meta refused the Facebook half: ' . pcAdErr($r) . $more; }
    $r = pcAdG('POST', $ig['ad'], ['status' => 'ACTIVE']);
    if (pcErr($r) === '') { $r2 = pcAdG('POST', $ig['adset'], ['status' => 'ACTIVE']); if (pcErr($r2) !== '') $r = $r2; }
    if (pcErr($r) !== '') { $more = $back(); pcAdLog($ad, $by, 'Start split refused by Meta (the Instagram half): ' . pcAdErr($r) . $more); return 'Meta refused the Instagram half: ' . pcAdErr($r) . $more; }
    $S['state'] = 'on'; $S['was'] = $was; $S['started'] = ['by' => $by, 'at' => pcNow(), 'said' => $said]; $S['fb'] = $fbC; $S['igDaily'] = $igC; $ad['split'] = $S;
    pcAdLog($ad, $by, 'Split started: Facebook only ' . pcMoney($fbC) . ' a day, Instagram only ' . pcMoney($igC) . ' a day (' . pcMoney((int) $ad['daily']) . ' in all, as before). Meta\'s learning restarts on the Facebook ad set.', $said !== '' ? ['said' => $said] : []);
    return null;
}
/** Meta's numbers for the ad, by platform (GET only) */
function pcAdSyncPlaces(array &$ad): void {
    $M = (array) ($ad['meta'] ?? []); if (empty($M['campaign'])) return;
    $i = pcAdG('GET', $M['campaign'] . '/insights', ['fields' => 'spend,impressions,clicks,inline_link_clicks,actions', 'breakdowns' => 'publisher_platform', 'date_preset' => 'maximum']);
    if (pcErr($i) !== '') return;
    $out = []; foreach ((array) ($i['data'] ?? []) as $r) {
        $p = (string) ($r['publisher_platform'] ?? ''); if (!in_array($p, ['facebook', 'instagram'], true)) continue;
        $lpv = 0; foreach ((array) ($r['actions'] ?? []) as $x) if (($x['action_type'] ?? '') === 'landing_page_view') $lpv = (int) $x['value'];
        $out[$p] = ['spend' => (float) ($r['spend'] ?? 0), 'impressions' => (int) ($r['impressions'] ?? 0), 'clicks' => (int) ($r['clicks'] ?? 0), 'linkClicks' => (int) ($r['inline_link_clicks'] ?? 0), 'lpv' => $lpv];
    }
    $ad['byPlace'] = $out + ['at' => pcNow()];
    if (!empty($ad['split']['ig']['adset'])) { $s = pcAdG('GET', $ad['split']['ig']['adset'], ['fields' => 'status,effective_status']); if (pcErr($s) === '') $ad['split']['igStatus'] = (string) ($s['effective_status'] ?? ''); }
}
/** what the page gets (never a token) */
function pcAdView(array $ad): array {
    $st = (string) $ad['state']; $rv = (string) ($ad['review']['state'] ?? '');
    $label = ['draft' => 'Draft (not sent to Meta)', 'building' => 'Sending to Meta', 'failed' => 'Not made: Meta refused', 'built' => 'Paused (never started)', 'active' => 'Active', 'paused' => 'Paused', 'ended' => 'Ended'][$st] ?? $st;
    if ($rv === 'rejected') $label = 'Rejected by Meta';
    elseif ($rv === 'review' && in_array($st, ['built', 'paused', 'active'], true)) $label = $st === 'active' ? 'In review (starts when Meta approves)' : 'Paused · in Meta review';
    $ad['label'] = $label; $ad['days'] = pcAdDays($ad); $ad['most'] = pcAdMost($ad);
    $ad['ctaLabel'] = PC_AD_CTAS[$ad['cta'] ?? ''] ?? ''; $ad['goalLabel'] = (PC_AD_GOALS[$ad['goal'] ?? ''] ?? [1 => ''])[1];
    $ad['finalLink'] = isset($ad['link']) ? pcAdLink($ad) : '';
    $ad['inMeta'] = !empty($ad['meta']['ad']); $ad['madeAny'] = !empty($ad['meta']);
    if (!empty($ad['meta']['campaign'])) $ad['managerUrl'] = 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=' . substr(pcAdAccount(), 4) . '&selected_campaign_ids=' . $ad['meta']['campaign'];
    unset($ad['meta']['thumb']);
    if (!empty($ad['split'])) { $sp = (array) $ad['split']; [$f, $i] = pcAdSplitShares((int) $ad['daily']); $ad['split'] = ['state' => (string) ($sp['state'] ?? ''), 'fb' => $f, 'ig' => $i, 'igAdset' => (string) ($sp['ig']['adset'] ?? ''), 'igAd' => (string) ($sp['ig']['ad'] ?? ''), 'igLink' => (string) ($sp['ig']['link'] ?? ''), 'igStatus' => (string) ($sp['igStatus'] ?? ''), 'error' => (string) ($sp['error'] ?? ''), 'started' => $sp['started'] ?? null]; }
    return $ad;
}
/** the runner's pass: carry on building (videos Meta was still processing) and read the numbers about once an hour */
function pcAdsRunnerPass(callable $say): void {
    if (!pcAdsOn() || pcAdToken() === '') return;
    $S = pcState(); $client = $S['clients'][PC_COMPANY] ?? null; if (!$client) return;
    $ids = []; foreach (pcAdsRead()['ads'] as $ad) {
        if (!empty($ad['removed'])) continue;
        if ($ad['state'] === 'building') $ids[] = $ad['id'];
        elseif (!empty($ad['meta']['ad']) && (int) ($ad['synced'] ?? 0) < pcNow() - PC_AD_SYNC_RUN && ($ad['state'] !== 'ended' || pcNow() < (pcAdDay((string) $ad['end']) ?? 0) + 3 * 86400)) $ids[] = $ad['id'];
    }
    foreach (array_slice($ids, 0, 20) as $id) pcAdsEdit(function (&$A) use ($id, $client, $say) {
        foreach ($A['ads'] as &$ad) if ($ad['id'] === $id) { if ($ad['state'] === 'building') { $e = pcAdBuild($ad, $client, 'runner'); if ($e) $say('ad ' . $id . ': ' . $e); } else pcAdSync($ad); }
        unset($ad);
    });
}
