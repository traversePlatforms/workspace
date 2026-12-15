<?php
declare(strict_types=1);
/* The brand guide interview (2026-12-11; Matthew approved the design 11 Dec: "the calendar builds itself from her answers"). Loaded by lib.php.
 *
 * The first time the named person (Cammie, on Peak's calendar) opens Posts, J.A.R.V.I.S. asks about 22 questions, one at a time (chips to tap
 * plus "Type my own" on every one, two upload questions, a rows question for series and events). Her answers are kept as the company's brand
 * guide in this calendar's data folder; on Finish J.A.R.V.I.S. gets a "build" conversation that makes DRAFT posts from it (jv.php posts build).
 *
 * HIDDEN BEHIND A SWITCH (Matthew, 11 Dec: "build it but keep it HIDDEN from Cammie for now"): onboarding.json in the calendar's data folder,
 * absent = off. While off nobody but Matthew's admin sees any of it, and he only in preview (his own answers in brand-preview/, never a build).
 * Turned on only by `php runner.php onboarding <client> on` (tools/peak-onboarding-on.sh does the whole switch-on on his go).
 *
 * Layout (all private, beside public_html, 0700 folders, 0600 files):
 *   onboarding.json        the switch: {on, for: [names], at, by}
 *   brand/answers.json     the answers so far, the step, uploads, done, the build ticket
 *   brand/uploads/         her photos and videos (u<hex>.jpg|.mp4|.mov and u<hex>.t.jpg thumbnails); never in public_html
 *   brand/brand-guide.md   the finished guide, read by J.A.R.V.I.S. for every future draft of this company (jv.php posts guide)
 *   brand/brand-guide.json the same, as data, plus the plan (the dated slots the first build fills)
 *   brand/brand-kit.json   her rules as short data for the other Peak apps (Design studio, Emails brand redraft), with her answers' sha (14 Dec)
 *   brand-preview/         Matthew's preview run: the same files, never a build, never seen by anyone else */
if (!defined('PC')) { http_response_code(404); exit; }

const PC_OB_IMG_MAX = 20 * 1024 * 1024;   /* a phone photo; re-encoded to JPEG at most 2400 px, so no location data is kept */
const PC_OB_VID_MAX = 200 * 1024 * 1024;  /* a phone video (host limit is 256 MB a request) */
const PC_OB_FILES_MAX = 40;               /* per upload question */
const PC_OB_ANSWERS_MAX = 120000;         /* bytes of JSON */
const PC_OB_PLAN_MAX = 160;               /* posts one build may make */
const PC_OB_APPS = ['peak'];              /* the calendars the interview exists on at all (11 Dec: Peak's); every other answers 404 */

/** the questions: one list for the page and the guide. Part kinds: chips (tap, multi or single, plus own words), perplat (a chip row per
    platform picked in q1), text (own words only), upload (good|bad), rows (series and events). Every chips part has "Type my own". */
function pcObQuestions(): array {
    $days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return [
        ['id' => 'q1', 'sec' => 'The basics', 'q' => 'Which platforms do you post on?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'chips' => ['Facebook', 'Instagram', 'TikTok', 'LinkedIn', 'Google Business']]]],
        ['id' => 'q2', 'sec' => 'The basics', 'q' => 'How many posts a week on each, realistically?', 'hint' => 'Pick a number for each platform, or type it your way.', 'parts' => [['key' => 'a', 'kind' => 'perplat', 'chips' => ['1', '2', '3', '4', '5', 'Every day']]]],
        ['id' => 'q3', 'sec' => 'The basics', 'q' => 'What days and times get you the most engagement?', 'parts' => [
            ['key' => 'days', 'label' => 'Days', 'kind' => 'chips', 'multi' => true, 'chips' => array_merge($days, ['Not sure'])],
            ['key' => 'times', 'label' => 'Times', 'kind' => 'chips', 'multi' => true, 'chips' => ['Early morning (6-8 am)', 'Mid-morning (9-11 am)', 'Lunch (11 am-1 pm)', 'Afternoon (2-4 pm)', 'After work (5-7 pm)', 'Evening (7-9 pm)', 'Not sure']]]],
        ['id' => 'q4', 'sec' => 'The basics', 'q' => 'Do you want to approve your own posts?', 'parts' => [
            ['key' => 'a', 'kind' => 'chips', 'multi' => false, 'chips' => ['Yes', 'No']],
            ['key' => 'helpers', 'label' => 'Who else would you like to help make posts on this calendar?', 'kind' => 'text', 'own' => 'Names or emails (I\'ll pass this to Matthew; nobody is added yet)']]],
        ['id' => 'q5', 'sec' => 'Who you\'re talking to', 'q' => 'Who are you mostly trying to reach?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'chips' => ['New players', 'Members', 'Seniors', 'Juniors & families', 'Competitive / DUPR players', 'Businesses & sponsors', 'Corporate groups']]]],
        ['id' => 'q6', 'sec' => 'Who you\'re talking to', 'q' => 'What do you most want people to do after seeing a post?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'chips' => ['Book a free class', 'Join', 'Sign up for an event', 'Book a party', 'Just come in']]]],
        ['id' => 'q7', 'sec' => 'Who you\'re talking to', 'q' => 'What\'s the one thing you want people to know about Peak?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => false, 'chips' => ['Anyone can learn here', 'It\'s a community, not just courts', 'Play all year, indoors', 'There\'s something for every level', 'It\'s the most fun you\'ll have all week']]]],
        ['id' => 'q8', 'sec' => 'Brand voice', 'q' => 'Pick 3 words for how Peak should sound', 'hint' => 'Tap up to three.', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'max' => 3, 'chips' => ['Fun', 'Welcoming', 'Competitive', 'Polished', 'Community', 'Hype', 'Family', 'Playful', 'Upbeat', 'Professional', 'Inclusive', 'Bold']]]],
        ['id' => 'q9', 'sec' => 'Brand voice', 'q' => 'Emojis?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => false, 'chips' => ['None', 'A few', 'Lots']]]],
        ['id' => 'q10', 'sec' => 'Brand voice', 'q' => 'Hashtags you always use, and any to avoid', 'parts' => [
            ['key' => 'use', 'label' => 'Always use', 'kind' => 'chips', 'multi' => true, 'chips' => ['#PeakPickleball', '#pickleball', '#pickleballlife', '#pickleballcommunity', 'No hashtags']],
            ['key' => 'avoid', 'label' => 'Avoid', 'kind' => 'chips', 'multi' => true, 'chips' => ['Nothing to avoid', 'Long strings of hashtags', 'Trending tags that aren\'t about us']]]],
        ['id' => 'q11', 'sec' => 'Brand voice', 'q' => 'Words or phrases you love, or never want to see', 'parts' => [
            ['key' => 'love', 'label' => 'Love', 'kind' => 'chips', 'multi' => true, 'chips' => ['Dink', 'Kitchen', 'Rally', 'Pickleball family', 'See you on the courts']],
            ['key' => 'never', 'label' => 'Never', 'kind' => 'chips', 'multi' => true, 'chips' => ['Pickler', 'Game changer', 'Elevate', 'Don\'t miss out', 'Slang I wouldn\'t say']]]],
        ['id' => 'q12', 'sec' => 'Brand voice', 'q' => 'Paste a caption or two you\'ve written that felt exactly right', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => false, 'own' => 'Paste your captions here', 'big' => true, 'chips' => ['I\'ll skip this one', 'Use the posts I upload next']]]],
        ['id' => 'q13', 'sec' => 'Creative', 'q' => 'Upload your best content', 'hint' => 'Photos, videos, screenshots of past posts. This is the most useful part for me.', 'parts' => [
            ['key' => 'files', 'kind' => 'upload', 'up' => 'good'],
            ['key' => 'note', 'label' => 'What do you like about these?', 'kind' => 'chips', 'multi' => true, 'chips' => ['Real people having fun', 'The colours', 'Clean and simple', 'Action shots', 'The captions']]]],
        ['id' => 'q14', 'sec' => 'Creative', 'q' => 'Upload anything you DON\'T like, and say what\'s wrong with it', 'parts' => [
            ['key' => 'files', 'kind' => 'upload', 'up' => 'bad'],
            ['key' => 'note', 'label' => 'What\'s wrong with it?', 'kind' => 'chips', 'multi' => true, 'chips' => ['Too busy', 'Looks like an ad', 'Stock photos', 'Off-brand colours', 'Too much text', 'Nothing to add']]]],
        ['id' => 'q15', 'sec' => 'Creative', 'q' => 'Style preference', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'chips' => ['Real photos of people', 'Action shots', 'Designed graphics', 'Video / reels', 'A mix']]]],
        ['id' => 'q15v', 'sec' => 'Creative', 'q' => 'Should J.A.R.V.I.S. make video content for your calendar, or just graphics?', 'hint' => 'Graphics are designed posts and photo posts; video means short clips and reels. Either way it uses real photos and clips, never AI-made ones.', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => false, 'chips' => ['Both: graphics and video', 'Graphics only', 'Video only']]]],
        ['id' => 'q16', 'sec' => 'Creative', 'q' => 'Brand look', 'hint' => 'The logo, colours, fonts, Canva templates you stick to.', 'parts' => [
            ['key' => 'logo', 'label' => 'Always use the logo?', 'kind' => 'chips', 'multi' => false, 'chips' => ['Always', 'On designed graphics only', 'Not needed']],
            ['key' => 'look', 'label' => 'Colours, fonts, templates', 'kind' => 'chips', 'multi' => true, 'chips' => ['Navy and cyan', 'White space', 'Bold headlines', 'I use Canva templates']]]],
        ['id' => 'q17', 'sec' => 'Creative', 'q' => 'Who\'s okay to show in photos?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'chips' => ['Members who agreed', 'Staff only', 'No kids\' faces', 'Crowds from behind', 'Anyone in our own photos']]]],
        ['id' => 'q18', 'sec' => 'What to post about', 'q' => 'Your recurring series and your events', 'hint' => 'Add as many rows as you like. A series repeats; an event happens once and I promote it ahead of time.', 'parts' => [
            ['key' => 'rows', 'kind' => 'rows', 'series' => ['Member Spotlight', 'Tip Tuesday', 'Sponsor Shout-out', 'Weekend Recap', 'Coach\'s Corner', 'Junior Play', 'This Week at Peak'],
             'often' => ['Every week', 'Every 2 weeks', 'Once a month'], 'days' => $days, 'events' => ['Tournament', 'Pre-Season Social', 'League start', 'Holiday', 'Closure'], 'ahead' => ['1', '2', '3', '4', '6', '8']]]],
        ['id' => 'q19', 'sec' => 'What to post about', 'q' => 'Should sponsors get shout-outs, and how often?', 'parts' => [
            ['key' => 'a', 'kind' => 'chips', 'multi' => false, 'chips' => ['Yes', 'No', 'Only when they ask']],
            ['key' => 'often', 'label' => 'How often', 'kind' => 'chips', 'multi' => false, 'chips' => ['Every week', 'Every 2 weeks', 'Once a month']]]],
        ['id' => 'q20', 'sec' => 'What to post about', 'q' => 'Anything off-limits?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => true, 'chips' => ['Prices', 'Competitors', 'Politics', 'Certain people', 'Nothing']]]],
        ['id' => 'q21', 'sec' => 'What to post about', 'q' => 'Anything else before I build your first month?', 'parts' => [['key' => 'a', 'kind' => 'chips', 'multi' => false, 'own' => 'Anything at all', 'big' => true, 'chips' => ['No, build it', 'Keep it light to start']]]],
    ];
}
function pcObGreeting(string $first): string {
    return "Hi $first, I'm J.A.R.V.I.S. 👋\nThis calendar is yours now. Before I build anything, I'd like to learn how you want Peak to look and sound, so the posts feel like you made them, not me.\nI'll ask about 20 quick questions: where you post, who you're talking to, your voice, your favourite content, and what's coming up at Peak. Most are a tap; you can always type your own answer instead. You can stop anytime and pick up where you left off.\nPartway through I'll ask you to upload your best photos and posts. That's the most useful part for me.\nWhen we're done, I'll build out your calendar as drafts. Nothing goes out until you approve it, and you can change or delete anything.";
}

/* ---- the switch ---- */
function pcObCfg(): array {
    $c = pcJread('onboarding.json', []); $c = is_array($c) ? $c : [];
    $for = array_values(array_filter(array_map(fn($x) => trim((string) $x), (array) ($c['for'] ?? [])), fn($x) => $x !== ''));
    return ['on' => !empty($c['on']), 'for' => $for, 'at' => (int) ($c['at'] ?? 0), 'by' => (string) ($c['by'] ?? '')];
}
function pcObSet(bool $on, array $for, string $by): array {
    $c = pcObCfg(); $c['on'] = $on; if ($for) $c['for'] = array_values($for); $c['at'] = pcNow(); $c['by'] = $by;
    pcJwrite('onboarding.json', $c, 0600); pcEvent(['t' => 'onboarding', 'by' => $by, 'what' => ($on ? 'switched on for ' . implode(', ', $c['for']) : 'switched off')]);
    return $c;
}
/** this person is the one the interview is for, and the switch is on */
function pcObFor(string $name): bool {
    $c = pcObCfg(); if (!$c['on']) return false;
    foreach ($c['for'] as $f) if (strcasecmp($f, trim($name)) === 0) return true;
    return false;
}

/* ---- the store ---- */
function pcObDir(bool $preview, string $sub = ''): string { $d = pcDir($preview ? 'brand-preview' : 'brand') . ($sub !== '' ? '/' . $sub : ''); if (!is_dir($d)) @mkdir($d, 0700, true); return $d; }
function pcObBlank(): array { return ['answers' => (object) [], 'step' => 0, 'started' => 0, 'updated' => 0, 'by' => '', 'uploads' => [], 'done' => 0, 'finishedBy' => '', 'ticket' => '', 'later' => 0]; }
function pcObRead(bool $preview): array {
    $s = @file_get_contents(PC_DATA . '/' . ($preview ? 'brand-preview' : 'brand') . '/answers.json'); /* a read never makes the folder */ $j = $s === false ? null : json_decode($s, true);
    $o = is_array($j) ? $j + pcObBlank() : pcObBlank(); if (!$o['answers']) $o['answers'] = (object) []; return $o;
}
/** change the answers under a lock; $fn(&$A) */
function pcObEdit(bool $preview, callable $fn) {
    $d = pcObDir($preview); $lk = fopen($d . '/answers.lock', 'c'); flock($lk, LOCK_EX);
    try {
        $A = pcObRead($preview); $r = $fn($A); $A['updated'] = pcNow();
        $t = $d . '/.answers.' . bin2hex(random_bytes(4)); $j = json_encode($A, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        if ($j === false || file_put_contents($t, $j) !== strlen($j)) { @unlink($t); throw new RuntimeException('could not save the answers'); }
        @chmod($t, 0600); rename($t, $d . '/answers.json'); return $r;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
/** answers from the page, cleaned: q1..q21 and q15v only, keys short, strings capped, lists capped, nothing deeper than the shapes the page sends */
function pcObCleanAnswers($in): array {
    $ids = array_column(pcObQuestions(), 'id'); $out = [];
    $clean = function ($v, int $depth) use (&$clean) {
        if (is_string($v)) return pcText($v, 3000);
        if (is_bool($v) || is_int($v)) return $v;
        if (is_float($v)) return (int) $v;
        if (!is_array($v) || $depth > 4) return null;
        $o = []; $n = 0;
        foreach ($v as $k => $x) { if (++$n > 60) break; if (is_string($k) && !preg_match('/^[A-Za-z0-9_]{1,24}$/', $k)) continue; $c = $clean($x, $depth + 1); if ($c !== null) $o[$k] = $c; }
        return $o;
    };
    foreach ((array) $in as $k => $v) if (in_array((string) $k, $ids, true) && is_array($v)) $out[(string) $k] = $clean($v, 1);
    if (strlen((string) json_encode($out)) > PC_OB_ANSWERS_MAX) throw new InvalidArgumentException('That is more than I can keep in one go. Shorten a long answer.');
    return $out;
}

/* ---- uploads (private; images re-encoded so no location data stays; videos kept as they came, never posted by the build) ---- */
/** an iPhone HEIC / HEIF (or AVIF) still: the same ftyp box a video has, so it is checked first */
function pcObIsHeif(string $path): bool {
    $h = (string) @file_get_contents($path, false, null, 0, 12);
    return strlen($h) >= 12 && substr($h, 4, 4) === 'ftyp' && in_array(substr($h, 8, 4), ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1', 'avif', 'avis'], true);
}
/** 15 Dec (Cammie's interview uploads): a HEIC photo turned into a JPEG with the server's ffmpeg (heif-convert or ImageMagick after); '' when it cannot */
function pcObHeifToJpeg(string $path): string {
    if (!function_exists('shell_exec')) return '';
    $base = (string) tempnam(sys_get_temp_dir(), 'obh'); @unlink($base); $out = $base . '.jpg';
    /* ffmpeg first: the host's heif-convert has no HEIC decoder; ffmpeg 7.1+ joins an iPhone's 512 px tiles and turns it upright. One thread:
       the host refuses the threads a tiled photo's dozens of decoders ask for ("Resource temporarily unavailable"). */
    $ff = pcVideoTools()['ffmpeg'];
    if ($ff !== '') {
        for ($try = 0; $try < 2; $try++) {   /* decoder, filters and encoder all on one thread; once more if the host was busy */
            @shell_exec(escapeshellarg($ff) . ' -hide_banner -v error -threads 1 -i ' . escapeshellarg($path) . ' -filter_threads 1 -filter_complex_threads 1 -frames:v 1 -q:v 2 -threads 1 -y ' . escapeshellarg($out) . ' 2>' . pcNull());
            clearstatcache(true, $out); if (@filesize($out) > 0 && (int) (@getimagesize($out)[2] ?? 0) === IMAGETYPE_JPEG) return $out;
            @unlink($out);
        }
    }
    foreach (['/usr/bin/heif-convert', '/bin/heif-convert', '/usr/local/bin/heif-convert'] as $b) if (@is_file($b)) {
        @shell_exec(escapeshellarg($b) . ' -q 92 ' . escapeshellarg($path) . ' ' . escapeshellarg($out) . ' 2>' . pcNull());
        if (@filesize($out) > 0) return $out;
        break;
    }
    foreach (['/usr/bin/magick', '/bin/magick', '/usr/local/bin/magick'] as $b) if (@is_file($b)) {
        @shell_exec(escapeshellarg($b) . ' ' . escapeshellarg($path . '[0]') . ' -auto-orient -quality 92 ' . escapeshellarg($out) . ' 2>' . pcNull());
        if (@filesize($out) > 0) return $out;
        break;
    }
    @unlink($out); return '';
}
function pcObSniffVideo(string $path): string {
    $h = (string) @file_get_contents($path, false, null, 0, 12);
    if (strlen($h) < 12 || substr($h, 4, 4) !== 'ftyp' || pcObIsHeif($path)) return '';
    return substr($h, 8, 2) === 'qt' ? 'mov' : 'mp4';
}
/** 15 Dec 2026 (Matthew: "all of the post in the calendar for peak are sideways"): turn a JPEG upright from its EXIF Orientation tag
    before it is re-encoded (re-encoding drops the tag, so Cammie's camera photos were stored sideways). 1 or no tag: as it is. */
function pcObUpright($im, string $path) {
    if (!function_exists('exif_read_data')) return $im;
    $o = (int) (@exif_read_data($path)['Orientation'] ?? 1); if ($o < 2 || $o > 8) return $im;
    if (in_array($o, [2, 4, 5, 7], true) && function_exists('imageflip')) imageflip($im, IMG_FLIP_HORIZONTAL);
    $deg = [3 => 180, 4 => 180, 5 => 90, 6 => 270, 7 => 270, 8 => 90][$o] ?? 0;   /* imagerotate turns counter-clockwise */
    if ($deg) { $r = imagerotate($im, $deg, 0); if ($r) { imagedestroy($im); $im = $r; } }
    return $im;
}
function pcObStoreUpload(bool $preview, string $tmp, string $orig, string $kind): array {
    if (!in_array($kind, ['good', 'bad'], true)) return ['error' => 'Which question is it for?'];
    $A = pcObRead($preview); if (count(array_filter((array) $A['uploads'], fn($u) => ($u['kind'] ?? '') === $kind)) >= PC_OB_FILES_MAX) return ['error' => 'That is ' . PC_OB_FILES_MAX . ' files here already. Remove one first.'];
    $sz = (int) @filesize($tmp); if ($sz < 1) return ['error' => 'The file did not arrive. Try again.'];
    $heif = '';
    if (pcObIsHeif($tmp)) {
        if ($sz > PC_OB_IMG_MAX) return ['error' => 'That photo is over 20 MB. Save it smaller.'];
        $heif = pcObHeifToJpeg($tmp); if ($heif === '') return ['error' => 'That iPhone (HEIC) photo could not be read. Export it as a JPEG and try again.'];
        $tmp = $heif; $sz = (int) @filesize($tmp);
    }
    $id = 'u' . bin2hex(random_bytes(8)); $d = pcObDir($preview, 'uploads'); $info = @getimagesize($tmp); $type = (int) ($info[2] ?? 0);
    $row = ['id' => $id, 'kind' => $kind, 'name' => pcClean(basename($orig), 80), 'at' => pcNow()];
    if (in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true)) {
        if ($sz > PC_OB_IMG_MAX) return ['error' => 'That photo is over 20 MB. Save it smaller.'];
        if (!function_exists('imagecreatefromstring')) return ['error' => 'Photos cannot be read here right now. Tell Matthew.'];
        $im = @imagecreatefromstring((string) file_get_contents($tmp)); if (!$im) return ['error' => 'That photo could not be read. Try a JPEG or PNG.'];
        if ($type === IMAGETYPE_JPEG) $im = pcObUpright($im, $tmp);   /* 15 Dec: a camera's vertical shot is stored flat with an Orientation tag; GD ignores it */
        [$w, $h] = [imagesx($im), imagesy($im)]; $s = min(1, 2400 / max($w, $h)); $nw = max(1, (int) round($w * $s)); $nh = max(1, (int) round($h * $s));
        $out = imagecreatetruecolor($nw, $nh); imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255)); imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $w, $h);
        $f = $d . '/' . $id . '.jpg'; imagejpeg($out, $f, 90); @chmod($f, 0600);
        $ts = min(1, 480 / max($nw, $nh)); $tw = max(1, (int) round($nw * $ts)); $th = max(1, (int) round($nh * $ts)); $t = imagecreatetruecolor($tw, $th); imagecopyresampled($t, $out, 0, 0, 0, 0, $tw, $th, $nw, $nh);
        imagejpeg($t, $d . '/' . $id . '.t.jpg', 80); @chmod($d . '/' . $id . '.t.jpg', 0600);
        imagedestroy($im); imagedestroy($out); imagedestroy($t); if ($heif !== '') @unlink($heif);
        $row += ['type' => 'image', 'ext' => 'jpg', 'w' => $nw, 'h' => $nh, 'bytes' => (int) filesize($f)];
    } elseif (($ve = pcObSniffVideo($tmp)) !== '') {
        if ($sz > PC_OB_VID_MAX) return ['error' => 'That video is over 200 MB. Trim it or send a shorter one.'];
        $f = $d . '/' . $id . '.' . $ve; if (!(is_uploaded_file($tmp) ? move_uploaded_file($tmp, $f) : copy($tmp, $f))) return ['error' => 'Could not save the video.'];
        @chmod($f, 0600); $row += ['type' => 'video', 'ext' => $ve, 'bytes' => $sz];
    } else return ['error' => 'Photos (JPEG, PNG, WebP, iPhone HEIC) or phone videos (MP4, MOV) only.'];
    pcObEdit($preview, function (array &$A) use ($row) { $A['uploads'][] = $row; });
    return $row;
}
function pcObDelUpload(bool $preview, string $id): bool {
    if (!preg_match('/^u[0-9a-f]{16}$/', $id)) return false;
    $gone = pcObEdit($preview, function (array &$A) use ($id) { $n = count($A['uploads']); $A['uploads'] = array_values(array_filter((array) $A['uploads'], fn($u) => ($u['id'] ?? '') !== $id)); return $n !== count($A['uploads']); });
    if ($gone) foreach (glob(pcObDir($preview, 'uploads') . '/' . $id . '.*') ?: [] as $f) @unlink($f);
    return (bool) $gone;
}
function pcObFilePath(bool $preview, string $id, bool $thumb): ?string {
    if (!preg_match('/^u[0-9a-f]{16}$/', $id)) return null;
    foreach ((array) pcObRead($preview)['uploads'] as $u) if (($u['id'] ?? '') === $id) {
        $f = pcObDir($preview, 'uploads') . '/' . $id . ($thumb && ($u['type'] ?? '') === 'image' ? '.t.jpg' : '.' . $u['ext']);
        return is_file($f) ? $f : null;
    }
    return null;
}

/* ---- reading the answers ---- */
function pcObPart(array $A, string $q, string $k): array { $a = $A['answers'][$q][$k] ?? []; return is_array($a) ? $a : []; }
function pcObPicks(array $A, string $q, string $k = 'a'): array { return array_values(array_filter(array_map('strval', (array) (pcObPart($A, $q, $k)['picks'] ?? [])), fn($x) => $x !== '')); }
function pcObOwn(array $A, string $q, string $k = 'a'): string { return trim((string) (pcObPart($A, $q, $k)['own'] ?? '')); }
/** a part as words: "Facebook, Instagram; and: her own words" */
function pcObSay(array $A, string $q, string $k = 'a'): string {
    $p = pcObPicks($A, $q, $k); $o = pcObOwn($A, $q, $k);
    return trim(implode(', ', $p) . ($o !== '' ? ($p ? '. In her words: ' : '') . $o : ''));
}
const PC_OB_DAYS = ['Sun' => 0, 'Mon' => 1, 'Tue' => 2, 'Wed' => 3, 'Thu' => 4, 'Fri' => 5, 'Sat' => 6];
function pcObDayFrom(string $s): ?int {
    $s = strtolower($s);
    foreach (['sun' => 0, 'mon' => 1, 'tue' => 2, 'wed' => 3, 'thu' => 4, 'fri' => 5, 'sat' => 6] as $k => $v) if (preg_match('/\b' . $k . '/', $s)) return $v;
    return null;
}
function pcObTimes(array $A): array {
    $map = ['Early morning' => '07:00', 'Mid-morning' => '10:00', 'Lunch' => '12:00', 'Afternoon' => '15:00', 'After work' => '17:30', 'Evening' => '19:30'];
    $t = []; foreach (pcObPicks($A, 'q3', 'times') as $p) foreach ($map as $k => $v) if (strncmp($p, $k, strlen($k)) === 0) $t[] = $v;
    if (preg_match('/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i', pcObOwn($A, 'q3', 'times'), $m)) { $h = (int) $m[1] % 12 + (strtolower($m[3]) === 'pm' ? 12 : 0); $t[] = sprintf('%02d:%02d', $h, (int) ($m[2] ?? 0)); }
    elseif (preg_match('/\b([01]?\d|2[0-3]):([0-5]\d)\b/', pcObOwn($A, 'q3', 'times'), $m)) $t[] = sprintf('%02d:%s', (int) $m[1], $m[2]);
    $t = array_values(array_unique($t)); sort($t); return $t ?: ['17:30'];
}
function pcObTargets(array $A): array {
    $p = pcObPicks($A, 'q1'); $t = [];
    if (in_array('Facebook', $p, true)) $t[] = 'fb'; if (in_array('Instagram', $p, true)) $t[] = 'ig';
    return $t ?: ['fb', 'ig'];
}
/** posts a week: the most she picked for Facebook or Instagram (or any platform when neither), "Every day" = 7, own words' first number; default 3 */
function pcObPerWeek(array $A): int {
    $pp = (array) (pcObPart($A, 'q2', 'a')['per'] ?? []); $best = 0;
    $plats = array_intersect(array_keys($pp), ['Facebook', 'Instagram']) ?: array_keys($pp);
    foreach ($plats as $pl) { $x = (array) $pp[$pl]; $v = (string) (($x['picks'] ?? [])[0] ?? ''); $o = (string) ($x['own'] ?? '');
        $n = $v === 'Every day' ? 7 : (int) $v; if (!$n && preg_match('/\d+/', $o, $m)) $n = (int) $m[0]; $best = max($best, $n); }
    if (!$best && preg_match('/\d+/', pcObOwn($A, 'q2'), $m)) $best = (int) $m[0];
    return max(1, min(7, $best ?: 3));
}
function pcObDate(string $s): ?int { if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $s)) return null; $t = pcAt($s, '12:00'); return $t; }

/** the dated slots the first build fills: 4 weeks of regular posts at her frequency, every series date in her ranges, every event's promotion.
    Deterministic, Colorado time, at most PC_OB_PLAN_MAX; a regular slot on a day that already has a series or event post is left out. */
/** the dates (Colorado, Y-m-d) the calendar already has a post on that goes to one of these places (2026-12-11: the plan never stacks on them) */
function pcObTakenDays(array $tg): array {
    if (PC_COMPANY === '') return [];
    $o = []; foreach (pcState()['posts'] as $p) if ($p['client'] === PC_COMPANY && $p['status'] !== 'removed' && !empty($p['at']) && (!(array) $p['targets'] || array_intersect((array) $p['targets'], $tg))) $o[pcWall((int) $p['at'], 'Y-m-d')] = 1;
    return $o;
}
function pcObPlan(array $A, ?int $from = null, ?array $takenDays = null): array {
    $tz = new DateTimeZone(PC_TZ); $now = $from ?? pcNow();
    $today = (new DateTime('@' . $now))->setTimezone($tz)->setTime(12, 0);
    $times = pcObTimes($A); $tm = $times[0]; $tg = pcObTargets($A); $items = []; $notes = [];
    $add = function (string $kind, DateTime $d, string $time, string $title, string $why) use (&$items, $now, $tg) {
        $at = pcAt($d->format('Y-m-d'), $time); if ($at === null || $at < $now + 3600) return;
        $items[] = ['kind' => $kind, 'date' => $d->format('Y-m-d'), 'time' => $time, 'day' => $d->format('D j M'), 'title' => $title, 'why' => $why, 'targets' => $tg];
    };
    $rows = pcObPart($A, 'q18', 'rows');
    foreach (array_slice((array) ($rows['series'] ?? []), 0, 20) as $r) {
        $r = (array) $r; $name = pcClean($r['name'] ?? '', 60); if ($name === '') continue;
        $often = (string) ($r['often'] ?? 'Every week'); $start = pcObDate((string) ($r['start'] ?? '')) ?? $now; $end = pcObDate((string) ($r['end'] ?? ''));
        if ($end === null) { $end = $start + 56 * 86400; $notes[] = "$name: no end date, so 8 weeks from its start"; }
        $end = min($end, $start + 366 * 86400);
        $dw = pcObDayFrom((string) ($r['day'] ?? '')) ?? pcObDayFrom($name) ?? (int) (new DateTime('@' . $start))->setTimezone($tz)->format('w');
        $d = (new DateTime('@' . max($start, $now)))->setTimezone($tz)->setTime(12, 0);
        if (stripos($often, 'month') !== false) {
            $m = (clone $d)->modify('first day of this month');
            for ($i = 0; $i < 13; $i++) { $x = (clone $m)->modify('+' . $i . ' month'); while ((int) $x->format('w') !== $dw) $x->modify('+1 day');
                if ($x->getTimestamp() < $d->getTimestamp() - 43200) continue; if ($x->getTimestamp() > $end + 43200) break; $add('series', $x, $tm, $name, 'Series, once a month'); }
        } else {
            $step = preg_match('/\b2\b|two|other/i', $often) ? 14 : 7;
            while ((int) $d->format('w') !== $dw) $d->modify('+1 day');
            for ($i = 0; $i < 60 && $d->getTimestamp() <= $end + 43200; $i++) { $add('series', clone $d, $tm, $name, $step === 14 ? 'Series, every 2 weeks' : 'Series, every week'); $d->modify('+' . $step . ' days'); }
        }
    }
    foreach (array_slice((array) ($rows['events'] ?? []), 0, 20) as $r) {
        $r = (array) $r; $name = pcClean($r['name'] ?? '', 80); $at = pcObDate((string) ($r['date'] ?? '')); if ($name === '' || $at === null) continue;
        $w = max(0, min(12, (int) ($r['ahead'] ?? 2))); $ev = (new DateTime('@' . $at))->setTimezone($tz)->setTime(12, 0);
        for ($k = $w; $k >= 1; $k--) { $x = (clone $ev)->modify('-' . (7 * $k) . ' days'); $add('event', $x, $tm, $name, $k === 1 ? 'Event, one week to go' : "Event, $k weeks to go"); }
        $add('event', (clone $ev)->modify('-1 day'), $tm, $name, 'Event, the day before'); $add('event', $ev, $tm, $name, 'Event, the day itself');
    }
    $sponsor = pcObPicks($A, 'q19'); $sOften = pcObSay($A, 'q19', 'often');
    $busy = []; foreach ($items as $it) $busy[$it['date']] = 1;
    $n = pcObPerWeek($A); $days = []; foreach (pcObPicks($A, 'q3', 'days') as $p) if (isset(PC_OB_DAYS[$p])) $days[] = PC_OB_DAYS[$p];
    foreach ([2, 4, 6, 1, 3, 5, 0] as $dflt) if (count($days) < $n && !in_array($dflt, $days, true)) $days[] = $dflt;
    $days = array_slice($days, 0, $n); sort($days);
    /* 11 Dec (Matthew: no double posts on a date): a day the calendar already has a post on is skipped, and that regular post goes to the next
       free day of her chosen days instead (so she still gets her number a week); series and event posts keep their own dates */
    $held = $takenDays ?? pcObTakenDays($tg); $want = 0; $cand = []; $moved = 0;
    for ($i = 1; $i <= 42; $i++) {
        $x = (clone $today)->modify('+' . $i . ' days'); if (!in_array((int) $x->format('w'), $days, true) || isset($busy[$x->format('Y-m-d')])) continue;
        if ($i <= 28) $want++; $cand[] = [$i, $x];
    }
    $k = 0; foreach ($cand as [$i, $x]) {
        if ($k >= $want) break;
        if (isset($held[$x->format('Y-m-d')])) { $moved++; continue; }
        $add('regular', $x, $times[$i % count($times)], 'Regular post', 'Regular, ' . $n . ' a week'); $k++;
    }
    if ($moved) $notes[] = $moved . ' regular post day' . ($moved === 1 ? '' : 's') . ' already had a post on the calendar, so ' . ($moved === 1 ? 'it moved' : 'they moved') . ' to the next free day of her chosen days';
    $stack = array_values(array_unique(array_map(fn($it) => $it['day'], array_filter($items, fn($it) => $it['kind'] !== 'regular' && isset($held[$it['date']])))));
    if ($stack) $notes[] = 'series or event posts keep their own dates, so these days get a second post beside one already on the calendar: ' . implode(', ', $stack);
    usort($items, fn($a, $b) => [$a['date'], $a['time'], $a['kind']] <=> [$b['date'], $b['time'], $b['kind']]);
    if (count($items) > PC_OB_PLAN_MAX) { $notes[] = 'only the first ' . PC_OB_PLAN_MAX . ' posts are planned; the rest wait for the next build'; $items = array_slice($items, 0, PC_OB_PLAN_MAX); }
    foreach ($items as $i => &$it) $it['n'] = $i + 1; unset($it);
    $cnt = ['regular' => 0, 'series' => 0, 'event' => 0]; foreach ($items as $it) $cnt[$it['kind']]++;
    $other = array_values(array_diff(pcObPicks($A, 'q1'), ['Facebook', 'Instagram']));
    if ($other) $notes[] = implode(', ', $other) . ': not in this calendar (it posts to Facebook and Instagram), so those are left for her';
    if (in_array('Yes', $sponsor, true)) $notes[] = 'sponsor shout-outs: ' . ($sOften !== '' ? $sOften : 'yes') . ' (written into regular posts; no sponsor is named without a name from her)';
    return ['items' => $items, 'counts' => $cnt, 'perWeek' => $n, 'days' => array_map(fn($d) => array_search($d, PC_OB_DAYS, true), $days), 'times' => $times, 'targets' => $tg, 'notes' => $notes,
            'last' => $items ? end($items)['date'] : null];
}

/** the brand guide as words, for J.A.R.V.I.S. (every future draft of this company reads it) and for Matthew */
function pcObGuideMd(array $A, string $company, array $plan): string {
    $L = ["# $company brand guide", '', 'From ' . ($A['finishedBy'] ?: $A['by'] ?: 'the interview') . "'s answers in the Posts brand guide interview, " . pcWall((int) ($A['done'] ?: pcNow()), 'j M Y') . '. These are her rules: follow them in every post for ' . $company . '. Her own words are quoted as she wrote them; nothing here is a fact to put in a post unless she said it.', ''];
    $sec = '';
    foreach (pcObQuestions() as $Q) {
        if ($Q['sec'] !== $sec) { $sec = $Q['sec']; $L[] = '## ' . $sec; $L[] = ''; }
        $lines = [];
        foreach ($Q['parts'] as $P) {
            $k = $P['key']; $lab = isset($P['label']) ? $P['label'] . ': ' : '';
            if ($Q['id'] === 'q4' && $k === 'helpers') continue;   /* who else should help: for Matthew only, never a drafting rule */
            if ($P['kind'] === 'perplat') { foreach ((array) (pcObPart($A, $Q['id'], $k)['per'] ?? []) as $pl => $x) { $x = (array) $x; $v = trim(implode(', ', (array) ($x['picks'] ?? [])) . (trim((string) ($x['own'] ?? '')) !== '' ? ' (' . trim((string) $x['own']) . ')' : '')); if ($v !== '') $lines[] = "- $pl: $v a week"; } $o = pcObOwn($A, $Q['id'], $k); if ($o !== '') $lines[] = "- In her words: $o"; continue; }
            if ($P['kind'] === 'upload') { $ups = array_values(array_filter((array) $A['uploads'], fn($u) => ($u['kind'] ?? '') === $P['up']));
                foreach ($ups as $u) $lines[] = '- ' . ($u['type'] === 'video' ? 'Video' : 'Photo') . ' ' . $u['id'] . ($u['name'] !== '' ? ' (' . $u['name'] . ')' : '') . ($u['type'] === 'image' ? ', ' . $u['w'] . ' x ' . $u['h'] : '');
                if (!$ups) $lines[] = '- (none uploaded)'; continue; }
            if ($P['kind'] === 'rows') { $r = pcObPart($A, $Q['id'], $k);
                foreach ((array) ($r['series'] ?? []) as $s) { $s = (array) $s; if (trim((string) ($s['name'] ?? '')) === '') continue; $lines[] = '- Series: ' . $s['name'] . ', ' . ($s['often'] ?? 'every week') . (($s['day'] ?? '') !== '' ? ' on ' . $s['day'] : '') . ', from ' . (($s['start'] ?? '') ?: 'now') . ' to ' . (($s['end'] ?? '') ?: '(no end date)') . (trim((string) ($s['note'] ?? '')) !== '' ? '. Note: ' . trim((string) $s['note']) : ''); }
                foreach ((array) ($r['events'] ?? []) as $e) { $e = (array) $e; if (trim((string) ($e['name'] ?? '')) === '') continue; $lines[] = '- Event: ' . $e['name'] . ' on ' . (($e['date'] ?? '') ?: '(no date)') . ', promote from ' . ((int) ($e['ahead'] ?? 2)) . ' weeks ahead' . (trim((string) ($e['note'] ?? '')) !== '' ? '. Note: ' . trim((string) $e['note']) : ''); }
                if (!$lines) $lines[] = '- (none)'; continue; }
            $v = $P['kind'] === 'text' ? pcObOwn($A, $Q['id'], $k) : pcObSay($A, $Q['id'], $k);
            if ($v !== '') $lines[] = '- ' . $lab . $v;
        }
        $L[] = '**' . $Q['q'] . '**'; foreach ($lines ?: ['- (no answer)'] as $l) $L[] = $l; $L[] = '';
    }
    $L[] = '## The schedule this gives'; $L[] = '';
    $L[] = '- Regular posts: ' . $plan['perWeek'] . ' a week, on ' . implode(', ', $plan['days']) . ', around ' . implode(' / ', $plan['times']) . ' (Colorado time)';
    $L[] = '- Where: ' . implode(' and ', array_map(fn($t) => $t === 'fb' ? 'Facebook' : 'Instagram', $plan['targets']));
    foreach ($plan['notes'] as $n) $L[] = '- ' . $n;
    $L[] = ''; $L[] = '## Standing rules (Matthew)'; $L[] = '';
    if (pcObTagline() !== '') $L[] = '- Tagline: ' . pcObTagline() . ' Write it exactly so (CONNECT in capitals, the other words as shown, all four in this order), never shortened or all capitals.';
    $L[] = '- Real photos only (hers, or Peak\'s own from the Peak Drive), or designed cards in Peak\'s colours. Never AI-made pictures: no AI people, courts or scenes.';
    $L[] = '- Every post is a draft until she approves it. Nothing is published, scheduled out or sent from a draft.';
    $L[] = '- No invented facts: no prices, dates, names, scores or numbers she did not give. Where a fact is missing, write around it or leave a [bracketed] gap for her.';
    return implode("\n", $L) . "\n";
}
/* ---- the shared brand kit (14 Dec 2026, Matthew: "when cammie finishes her interview the post calendar should populate customize to her answers
   and brand vision and board but so should the design studio ... all the updated version of the email html I want it to also redo"). One short
   file beside the guide that the other apps read (the Peak desk's Design studio, the Emails app's brand redraft): her rules pulled out of the
   answers, nothing invented. brand-guide.md stays the whole guide; this is the part a tool needs as data. sha = her answers' fingerprint, so
   an app can tell when she changed her answers and finished again. */
const PC_OB_FONTS = ['Golos Text', 'Inter', 'Montserrat', 'Bebas Neue', 'Great Vibes', 'Cormorant Garamond'];   /* the fonts the Design studio has */
const PC_OB_TAGLINES = ['peak' => 'Learn. Play. CONNECT. Belong.'];   /* 14 Dec 2026 (Matthew: "the new tagline for peak is Learn. Play. CONNECT. Belong."): set by Peak, not an interview answer, so it is outside the sha */
/** the company's tagline as it must be written, or '' */
function pcObTagline(): string { return PC_OB_TAGLINES[PC_COMPANY] ?? ''; }
function pcObKit(array $A, string $company): array {
    $say = fn(string $q, string $k = 'a') => pcObSay($A, $q, $k);
    $look = pcObOwn($A, 'q16', 'look') . ' ' . pcObOwn($A, 'q16', 'logo') . ' ' . pcObOwn($A, 'q21');
    preg_match_all('/#[0-9a-fA-F]{6}\b/', $look, $m); $hex = array_values(array_unique(array_map('strtoupper', $m[0])));
    $fonts = array_values(array_filter(PC_OB_FONTS, fn($f) => stripos($look, $f) !== false));
    $notes = fn(string $q) => trim(implode(', ', pcObPicks($A, $q, 'note')) . (pcObOwn($A, $q, 'note') !== '' ? '. In her words: ' . pcObOwn($A, $q, 'note') : ''));
    $caps = pcObOwn($A, 'q12');
    return ['company' => $company, 'at' => (int) ($A['done'] ?: pcNow()), 'by' => (string) ($A['finishedBy'] ?: $A['by']), 'sha' => substr(sha1(json_encode([$A['answers'], array_column((array) $A['uploads'], 'id')])), 0, 16),   /* her answers' fingerprint: the same answers finished again = the same sha, so nothing is redrafted twice */
        'voice' => $say('q8'), 'emoji' => $say('q9'), 'hashtags' => ['use' => $say('q10', 'use'), 'avoid' => $say('q10', 'avoid')],
        'words' => ['love' => $say('q11', 'love'), 'never' => $say('q11', 'never')], 'captions' => $caps,
        'audience' => $say('q5'), 'action' => $say('q6'), 'oneThing' => $say('q7'),
        'look' => ['logo' => $say('q16', 'logo'), 'style' => $say('q16', 'look'), 'colours' => $hex, 'fonts' => $fonts, 'prefer' => $say('q15')],
        'photos' => ['who' => $say('q17'), 'likes' => $notes('q13'), 'dislikes' => $notes('q14')], 'offLimits' => $say('q20'), 'anythingElse' => $say('q21'), 'tagline' => pcObTagline(),
        'rules' => ['Real photos only (hers or Peak\'s own); never AI-made pictures.', 'No invented facts: no prices, dates, names or numbers she did not give; a missing fact stays a [bracketed] gap.']];
}
/** finish: the guide and plan written (live: brand/; preview: brand-preview/). Returns [guide, plan, first time?] */
function pcObFinish(bool $preview, string $by, string $company): array {
    $first = false;
    $A = pcObEdit($preview, function (array &$A) use ($by, &$first) { $first = !$A['done']; $A['done'] = pcNow(); $A['finishedBy'] = $by; return $A; });
    $plan = pcObPlan($A); $md = pcObGuideMd($A, $company, $plan); $d = pcObDir($preview);
    $J = ['company' => $company, 'by' => $by, 'at' => pcNow(), 'answers' => $A['answers'], 'uploads' => $A['uploads'], 'helpers' => pcObOwn($A, 'q4', 'helpers'), 'plan' => $plan];
    $K = pcObKit($A, $company);
    foreach (['brand-guide.md' => $md, 'brand-guide.json' => json_encode($J, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'brand-kit.json' => json_encode($K, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)] as $f => $s) { $t = $d . '/.' . $f . '.tmp'; file_put_contents($t, (string) $s); @chmod($t, 0600); rename($t, $d . '/' . $f); }
    if ($first && !$preview) @copy($d . '/brand-guide.json', $d . '/first-plan.json');   /* the build works from the plan as it was at the first Finish */
    return [$md, $plan, $first];
}
/** the finished guide (live), or '' */
function pcObGuide(): string { $f = PC_DATA . '/brand/brand-guide.md'; return is_file($f) ? (string) file_get_contents($f) : ''; }
/** the plan as it was at the first Finish (what the build fills), or null; never makes the folder */
function pcObFirstPlan(): ?array { $j = json_decode((string) @file_get_contents(PC_DATA . '/brand/first-plan.json'), true); return is_array($j) ? $j : null; }

/* ---- a picture for a build post: her upload or a Peak Drive photo, made Instagram-shaped (4:5 to 1.91:1), JPEG, at most 2160 px ---- */
function pcObFit(string $src): ?string {
    if (!function_exists('imagecreatefromstring')) return null;
    $im = @imagecreatefromstring((string) @file_get_contents($src)); if (!$im) return null;
    [$w, $h] = [imagesx($im), imagesy($im)]; $r = $w / $h; [$cx, $cy, $cw, $ch] = [0, 0, $w, $h];
    if ($r < 0.8) { $ch = (int) floor($w / 0.8); $cy = (int) floor(($h - $ch) * 0.35); }   /* tall: keep the upper middle, where faces usually are */
    elseif ($r > 1.91) { $cw = (int) floor($h * 1.91); $cx = (int) floor(($w - $cw) / 2); }
    $s = min(1, 2160 / max($cw, $ch)); $nw = max(1, (int) round($cw * $s)); $nh = max(1, (int) round($ch * $s));
    if ($nw < 320 || $nh < 320) { imagedestroy($im); return null; }
    $o = imagecreatetruecolor($nw, $nh); imagefill($o, 0, 0, imagecolorallocate($o, 255, 255, 255)); imagecopyresampled($o, $im, 0, 0, $cx, $cy, $nw, $nh, $cw, $ch);
    $t = sys_get_temp_dir() . '/pcob-' . bin2hex(random_bytes(6)) . '.jpg'; imagejpeg($o, $t, 90); imagedestroy($im); imagedestroy($o);
    return $t;
}
/** the Peak Drive copy (made by the Peak desk's Design studio, read only): its folder, or '' when this calendar has none */
function pcObDrive(): string { $d = (string) (getenv('PC_DRIVE') ?: PC_SITE . '/peak-design-drive'); return PC_COMPANY === 'peak' && is_file($d . '/index.json') ? $d : ''; }
