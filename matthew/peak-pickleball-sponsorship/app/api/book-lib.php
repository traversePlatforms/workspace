<?php
/* Booking links (2026-11-19, Matthew for Cai: "a calendar feature built out, so that when she emails people like this or when follow up
 * emails are sent they can click a link and book a time slot based on the availability"; then: availability is NOT per person, one shared
 * schedule for the whole Peak desk).
 *
 *   - One schedule for the whole desk, in desk-settings.json (key "book"): the days and time ranges (Mountain time), the slot length, the
 *     notice, how far ahead, and blocked dates. Admins change it in More, Settings. Seeded with Mon, Wed, Fri 2:00-4:00 pm and Tue, Thu
 *     8:00 am-4:00 pm, 30-minute slots (the last starts at 3:30, so it ends by 4).
 *   - One booking per slot across the whole desk: a slot is gone once any tour (either list, booked from a link or typed on the desk)
 *     overlaps it. The booking itself happens under the desk's lock with the slots worked out again inside it, so two people can never
 *     take the same one.
 *   - The links only say who it came from: each desk person has a personal link (?p=), a desk email carries a link for that email (?m=),
 *     the Peak email sender's {book} carries one for that person on its list (?o=), and there is one general link (?g=). The person whose
 *     link or email it was becomes the tour's host (and the company's owner when nobody owns it) and sees it on Today; a general link has no
 *     host and alerts Matthew. Matthew gets a heads-up email for every booking, as the sender's b.php did.
 *   - The page (book.php, public at /peak-book/) shows only the open times: no names of companies, no other bookings, nothing of the desk.
 *   - OFF until an admin turns "Booking links" on in More, Settings. While off every link answers "Not taking bookings right now".
 *   - book-links.json (0600) holds the secret the links are signed with and a salt per person; "Make a new link" changes the salt.
 *     book-events.log: the page's views (bots marked), opens of a desk email (when the open image is on) and bookings.
 * A booking makes the tour on the right card (Meeting / tour booked, or Tour booked on the Expo leads), a new lead "Booked from link" when
 * the visitor is not on the desk, and sends the tour confirmation email with its invite when that switch is on. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const BK_BASE = 'https://traverseplatforms.com/peak-book/';
const BK_DAYS = [1 => 'Mon', 2 => 'Tue', 3 => 'Wed', 4 => 'Thu', 5 => 'Fri', 6 => 'Sat', 7 => 'Sun'];
const BK_MINS = [15, 20, 30, 45, 60, 90];
const BK_PHONE = '(719) 377-4725';
const BK_ADDRESS = 'Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920';
const BK_GENERIC_HOST = 'The Peak Pickleball team';   /* signs the tour confirmation from a general link; never shown as who gives the tour */
const BK_MEET_MAX = 60;
/* Scott's calendar (2026-12-02, Matthew and Scott: every booking link offers the times Scott Wilson, Peak's owner, who gives the tours, is free
 * in his Outlook calendar on Peak's Microsoft 365):
 *   - Read through the Peak email sender's own Microsoft sign-in ("Matthew outreach", Matthew's Peak mailbox) with Graph
 *     POST /me/calendar/getSchedule: free/busy only (Calendars.ReadBasic, the least permission it needs, delegated). Nothing of his
 *     events (subject, place) is kept or shown: only start and end of the busy, tentative and away blocks.
 *   - The times: Peak's staffed hours (Tyler's email 30 Nov: Mon-Fri 7:00 am-9:00 pm, Sat-Sun 7:00 am-8:00 pm), the last tour starting
 *     30 minutes before close, minus Scott's busy blocks with 15 minutes either side, minus the desk's own tours and interviews (bkBusy), with
 *     the usual notice, how far ahead and blocked dates. Both lists (sponsor and expo) use them.
 *   - Kept 5 minutes (cal-busy.json, times only) so the public page is fast; a failure is kept 1 minute.
 *   - Until Matthew reconnects Microsoft in Outbox > Peak (to consent to Calendars.ReadBasic), or whenever Graph fails: the two weekly
 *     schedules as before, a "Reconnect to read Scott's calendar" note on Matthew's Today and in Settings, and one J.A.R.V.I.S. message
 *     to him ("needs you", his main thread) plus an email heads-up, at most once per reason every 12 hours (cal-alert.json).
 *   - A tour booked from a link while this is on carries the host (calhost): he is an attendee on the visitor's invite, and he gets the
 *     invite himself (tour-mail.php tmHostSend), moved and cancelled with the tour. The visitor is told they'll meet him (bkMeet). The
 *     tour and the lead stay the seller's whose link it was.
 *   - Admins turn it off or change the host in Settings, Booking links (book.cal).
 * Tour hosts by schedule (2026-12-04, Matthew: "We know brandons times for tours we have that data. And we know nnekas times for tours when it
 * comes to expos we have that data. IF anything falls out of those time frames it will fall on scott based on his calendar availability"):
 *   - A sponsor link's times inside the sponsor weekly hours ("week") are Brandon Long's; an expo link's inside the expo weekly hours ("xweek")
 *     are Nneka Smith's (book.hosts, admins change them in Settings, Booking links). Their weekly hours are the data: their own Microsoft
 *     calendars are never read.
 *   - Any other time in Peak's staffed hours is Scott's (book.cal, the fill-in): offered only while his calendar can be read and shows him
 *     free (15 minutes either side). Can't be read, or his calendar off: the weekly hours only.
 *   - Whoever the time belongs to is the tour's calhost: on the visitor's invite, named to the visitor, and sent the invite themselves
 *     (tmHostSend), as Scott was since 2 Dec. Tours booked before keep the host they had. */
const BK_CAL_NAME = 'Scott Wilson';
const BK_HOSTS = ['sponsor' => ['name' => 'Brandon Long', 'email' => 'brandonlong@peakpickleball.us'], 'expo' => ['name' => 'Nneka Smith', 'email' => 'nnekasmith@peakpickleball.us']];
const BK_CAL_EMAIL = 'scottwilson@peakpickleball.us';
const BK_STAFFED = [1 => ['07:00-21:00'], 2 => ['07:00-21:00'], 3 => ['07:00-21:00'], 4 => ['07:00-21:00'], 5 => ['07:00-21:00'], 6 => ['07:00-20:00'], 7 => ['07:00-20:00']];
const BK_CAL_GAP = 15;
const BK_CAL_JV = 'h202611181123486ccb';   /* Matthew's main J.A.R.V.I.S. thread (as desk-outreach.php's OT_JV_MAIN) */
/* Who meets visitors (2026-11-20, Matthew: sellers like him and Cai book tours but never give them). One desk-wide setting (book.meet,
 * admins, may be empty). Everything the visitor sees names that, never the seller: the booking page, the booked and already-booked
 * messages, the .ics, and the tour confirmation and cancellation emails (tour-mail.php reads it through tmVisitHost()). Empty leaves the
 * name out. Inside the desk nothing changes: the seller whose link it was is still the host, owns the tour and gets the alert. */
function bkMeet(): string { return bkConf()['meet']; }   /* 4 Dec: no longer Scott for every tour (hosts by schedule); a tour's own host comes first (bkMeetFor) */
/** who the visitor of one tour meets (4 Dec): the tour's own host (calhost: Brandon, Nneka or Scott), else for a tour typed on the desk the
    list's weekly host when it falls in that list's weekly hours (a name only: no invite), else the "Who meets visitors" setting */
function bkMeetFor(string $w, array $t): string {
    $H = $t['calhost'] ?? null; if (is_array($H) && trim((string) ($H['name'] ?? '')) !== '') return (string) $H['name'];
    $c = bkConf(); $d = (string) ($t['date'] ?? ''); $tm = (string) ($t['time'] ?? '');
    if (okDay($d) && okTime($tm) && ($h = bkWeekHost($c, $w)) && bkInWeek($c, $w, $d, $tm, (int) ($t['mins'] ?? 0) ?: (int) $c['mins'])) return $h['name'];
    return $c['meet'];
}

function bkTest(): bool { return PHP_SAPI === 'cli' || PHP_SAPI === 'cli-server'; }
/* Peak's own link address (X-16, 2026-11-20, Matthew: "we want to try and seperate the two in terms of the wordage"): one setting for the
 * desk and the Peak email sender, peak-desk-data/peak-links.json {"base": "https://links.peakpickleball.us"}, switched on by the sender's
 * `php cron.php links-on` only once that name answers with a valid certificate. When it is on, every booking link the desk hands out
 * (personal, general, a desk email's, the sender's {book}) and the desk's open image are <base>/book/ (the site's .htaccess sends that name's
 * /book/ to this page). No file, or anything but https on a peakpickleball.us name = traverseplatforms.com/peak-book/ as before. Links
 * already out keep working: /peak-book/ is unchanged. */
const BK_LINKS_FILE = 'peak-links.json';
function bkLinkBase(): string {
    static $b = null; if ($b !== null && !bkTest()) return $b;
    $j = json_decode((string) @file_get_contents(DATA_DIR . '/' . BK_LINKS_FILE), true); $x = is_array($j) ? strtolower((string) ($j['base'] ?? '')) : '';
    return $b = preg_match('#^https://[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.peakpickleball\.us$#D', $x) ? $x . '/book/' : '';
}
/** where the public page is: Peak's own address when it is on, else traverseplatforms.com/peak-book/ (the tests point it at their own server) */
function bkBase(): string { $p = bkLinkBase(); if ($p !== '') return $p; $e = bkTest() ? (string) getenv('DESK_BOOK_BASE') : ''; return $e !== '' ? $e : BK_BASE; }
function bkNow(): int { $e = bkTest() ? (string) getenv('DESK_NOW') : ''; return ctype_digit($e) ? (int) $e : time(); }

/* ---- the shared schedule ----
   Two weekly schedules since 2026-11-24 (Matthew gave the tour hours): "week" for Sponsor and membership tours (Mon, Wed, Fri 2:30-4:00 pm;
   Tue, Thu 8:30 am-4:00 pm) and "xweek" for Expo tours (Mon, Tue 1:00-4:00 pm; Wed, Thu, Fri 8:30 am-4:00 pm). A link made for the Expo
   leads (an expo card's desk email, the sender's {book} on an expo list) shows the expo hours; a sponsor one the sponsor hours; a personal
   or general link asks the visitor which first (?t=sponsor|expo). The length, notice, how far ahead and the blocked dates are shared, and
   one booking per slot stays desk-wide: any tour on either list takes the time on both schedules. */
function bkDefaults(): array {
    return ['on' => false, 'week' => [1 => ['14:30-16:00'], 2 => ['08:30-16:00'], 3 => ['14:30-16:00'], 4 => ['08:30-16:00'], 5 => ['14:30-16:00']],
        'xweek' => [1 => ['13:00-16:00'], 2 => ['13:00-16:00'], 3 => ['08:30-16:00'], 4 => ['08:30-16:00'], 5 => ['08:30-16:00']],
        'mins' => 30, 'notice' => 24, 'ahead' => 14, 'blocked' => [], 'meet' => '', 'cal' => ['on' => false /* 17 Dec: Matthew, "Booking link should offer peaks weekly tours": only the weekly tour hours (Brandon's) unless an admin turns Scott's calendar on */, 'name' => BK_CAL_NAME, 'email' => BK_CAL_EMAIL],
        /* the weekly hosts (4 Dec): none in the tests until they set them (as Scott's calendar starts off there) */
        'hosts' => bkTest() && getenv('DESK_CAL_DEFAULT') === 'off' ? ['sponsor' => ['name' => '', 'email' => ''], 'expo' => ['name' => '', 'email' => '']] : BK_HOSTS];
}
/** the host of a list's weekly hours (Brandon for sponsor, Nneka for expo), or null when nobody is set */
function bkWeekHost(array $c, string $w): ?array { $h = $c['hosts'][$w === 'expo' ? 'expo' : 'sponsor'] ?? null; return is_array($h) && $h['name'] !== '' && $h['email'] !== '' ? $h : null; }
/** whether a time (and its length) sits inside one list's weekly hours */
function bkInWeek(array $c, string $w, string $d, string $tm, int $mins): bool {
    $s = (int) strtotime($d . ' ' . $tm); $e = $s + $mins * 60;
    foreach ((array) (bkWeekOf($c, $w)[(int) date('N', $s)] ?? []) as $r) { [$f, $z] = explode('-', $r); if ($s >= (int) strtotime($d . ' ' . $f) && $e <= (int) strtotime($d . ' ' . $z)) return true; }
    return false;
}
function bkWeekOf(array $c, string $w): array { return $w === 'expo' ? $c['xweek'] : $c['week']; }
function bkConf(): array {
    $s = jread('desk-settings.json', [])['book'] ?? []; $d = bkDefaults(); $o = [];
    foreach ($d as $k => $v) $o[$k] = array_key_exists($k, $s) && $s[$k] !== null ? $s[$k] : $v;
    $o['on'] = !empty($o['on']); $o['mins'] = in_array((int) $o['mins'], BK_MINS, true) ? (int) $o['mins'] : 30;
    $o['notice'] = max(0, min(336, (int) $o['notice'])); $o['ahead'] = max(1, min(60, (int) $o['ahead']));
    foreach (['week', 'xweek'] as $wk) { $w = []; foreach ((array) $o[$wk] as $k => $v) if (isset(BK_DAYS[(int) $k])) $w[(int) $k] = array_values((array) $v); ksort($w); $o[$wk] = $w; }
    $o['blocked'] = array_values(array_filter((array) $o['blocked'], fn($x) => okDay((string) $x)));
    $o['meet'] = is_string($o['meet']) ? clean($o['meet'], BK_MEET_MAX) : '';
    $cl = is_array($o['cal']) ? $o['cal'] : []; $ce = strtolower(trim((string) ($cl['email'] ?? '')));
    $o['cal'] = ['on' => !empty($cl['on']), 'name' => clean((string) ($cl['name'] ?? ''), BK_MEET_MAX), 'email' => filter_var($ce, FILTER_VALIDATE_EMAIL) ? $ce : ''];
    if ($o['cal']['email'] === '') $o['cal']['on'] = false;
    $hs = is_array($o['hosts']) ? $o['hosts'] : []; $o['hosts'] = [];
    foreach (['sponsor', 'expo'] as $k) { $x = is_array($hs[$k] ?? null) ? $hs[$k] : []; $he = strtolower(trim((string) ($x['email'] ?? ''))); $hn = clean((string) ($x['name'] ?? ''), BK_MEET_MAX);
        $o['hosts'][$k] = $hn !== '' && filter_var($he, FILTER_VALIDATE_EMAIL) ? ['name' => $hn, 'email' => $he] : ['name' => '', 'email' => '']; }
    return $o +['by' => (string) ($s['by'] ?? ''), 'at' => (int) ($s['at'] ?? 0)];
}
/** "Mon 14:00-16:00" lines <-> [day => ["14:00-16:00", ...]] */
function bkWeekText(array $w): string { $o = []; foreach (BK_DAYS as $d => $n) if (!empty($w[$d])) $o[] = $n . ' ' . implode(', ', (array) $w[$d]); return implode("\n", $o); }
function bkWeekParse(string $t): ?array {
    $w = []; $days = array_flip(array_map('strtolower', BK_DAYS));
    foreach (preg_split('/\R/', trim($t)) ?: [] as $line) {
        $line = trim($line); if ($line === '') continue;
        if (!preg_match('/^([A-Za-z]{3})[a-z]*\.?\s+(.+)$/', $line, $m) || !isset($days[strtolower($m[1])])) return null;
        foreach (preg_split('/\s*,\s*/', trim($m[2])) ?: [] as $r) {
            if (!preg_match('/^([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)$/', $r, $x) || (int) $x[1] * 60 + (int) $x[2] >= (int) $x[3] * 60 + (int) $x[4]) return null;
            $w[$days[strtolower($m[1])]][] = sprintf('%02d:%02d-%02d:%02d', $x[1], $x[2], $x[3], $x[4]);
        }
    }
    ksort($w); return $w;
}
/** the hours in words, for the page and Settings: "Mon, Wed, Fri 2:00-4:00 pm · Tue, Thu 8:00 am-4:00 pm" */
function bkHoursText(array $week): string {
    $t = fn(string $hm) => date('g:i a', (int) strtotime('2026-01-01 ' . $hm));
    $g = []; foreach ($week as $d => $rs) { $k = implode(', ', array_map(function ($r) use ($t) { [$a, $b] = explode('-', $r); $x = $t($a); $y = $t($b); return substr($x, -2) === substr($y, -2) ? substr($x, 0, -3) . '-' . $y : $x . '-' . $y; }, (array) $rs)); $g[$k][] = BK_DAYS[$d]; }
    $o = []; foreach ($g as $k => $ds) $o[] = implode(', ', $ds) . ' ' . $k;
    return implode(' · ', $o);
}
/** the settings as typed in Settings: the cleaned schedule, or the reason it can't be saved */
function bkConfIn(array $in, array $cur): array {
    $o = $cur;
    foreach (['week' => '', 'xweek' => 'Expo tours: '] as $wk => $lb) if (array_key_exists($wk, $in)) { $w = bkWeekParse((string) $in[$wk]); if ($w === null) return ['error' => $lb . 'The hours do not read right. One day a line, like "Tue 08:00-16:00" or "Mon 14:00-16:00, 17:00-18:00".']; if (!$w) return ['error' => $lb . 'Give at least one day with hours.']; $o[$wk] = $w; }
    if (array_key_exists('mins', $in)) { if (!in_array((int) $in['mins'], BK_MINS, true)) return ['error' => 'Pick a meeting length.']; $o['mins'] = (int) $in['mins']; }
    if (array_key_exists('notice', $in)) { $n = (int) $in['notice']; if ($n < 0 || $n > 336) return ['error' => 'Notice is 0 to 336 hours.']; $o['notice'] = $n; }
    if (array_key_exists('ahead', $in)) { $n = (int) $in['ahead']; if ($n < 1 || $n > 60) return ['error' => 'How far ahead is 1 to 60 days.']; $o['ahead'] = $n; }
    if (array_key_exists('meet', $in)) { $m = clean($in['meet'] ?? '', 200); if (mb_strlen($m) > BK_MEET_MAX) return ['error' => 'Keep who meets visitors under ' . BK_MEET_MAX . ' characters.']; if (preg_match('/[<>{}]/', $m)) return ['error' => 'Who meets visitors is plain words: no < > { or }.']; $o['meet'] = $m; }
    /* the tour host's calendar (2026-12-02): on/off, their name and their Peak email */
    if (is_array($in['cal'] ?? null)) {
        $x = $in['cal']; $nm = clean((string) ($x['name'] ?? ''), 200); $em = strtolower(clean((string) ($x['email'] ?? ''), 160)); $on = !empty($x['on']);
        if (mb_strlen($nm) > BK_MEET_MAX || preg_match('/[<>{}]/', $nm)) return ['error' => 'The tour host’s name is plain words, under ' . BK_MEET_MAX . ' characters.'];
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) return ['error' => 'The tour host’s email does not look right.'];
        if ($on && ($em === '' || $nm === '')) return ['error' => 'Give the tour host’s name and their Peak email, or turn their calendar off.'];
        if ($on && !preg_match('/@peakpickleball\.us$/', $em)) return ['error' => 'The tour host’s calendar has to be a Peak (@peakpickleball.us) mailbox: that is the only calendar Peak’s Microsoft sign-in can read.'];
        $o['cal'] = ['on' => $on, 'name' => $nm, 'email' => $em];
    }
    /* who gives the tours in the weekly hours (2026-12-04): Brandon (sponsor), Nneka (expo); both empty = nobody (no invite, no name) */
    if (is_array($in['hosts'] ?? null)) foreach (['sponsor' => 'Sponsor tours', 'expo' => 'Expo tours'] as $k => $lb) {
        if (!is_array($in['hosts'][$k] ?? null)) continue;
        $x = $in['hosts'][$k]; $nm = clean((string) ($x['name'] ?? ''), 200); $em = strtolower(clean((string) ($x['email'] ?? ''), 160));
        if (mb_strlen($nm) > BK_MEET_MAX || preg_match('/[<>{}]/', $nm)) return ['error' => $lb . ': the host’s name is plain words, under ' . BK_MEET_MAX . ' characters.'];
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) return ['error' => $lb . ': the host’s email does not look right.'];
        if (($nm === '') !== ($em === '')) return ['error' => $lb . ': give the host’s name and their email (the invite goes there), or leave both empty.'];
        $o['hosts'][$k] = ['name' => $nm, 'email' => $em];
    }
    if (array_key_exists('blocked', $in)) {
        $b = [];
        foreach (preg_split('/[\s,;]+/', trim(is_array($in['blocked']) ? implode(' ', $in['blocked']) : (string) $in['blocked'])) ?: [] as $d) { if ($d === '') continue; if (!okDay($d)) return ['error' => '“' . $d . '” is not a date: write it as 2026-11-26.']; $b[$d] = 1; }
        $b = array_keys($b); sort($b); $o['blocked'] = $b;
    }
    foreach (['week' => '', 'xweek' => 'Expo tours: '] as $wk => $lb) foreach ($o[$wk] as $d => $rs) foreach ($rs as $r) { [$a, $z] = explode('-', $r); if ((int) strtotime('2026-01-01 ' . $z) - (int) strtotime('2026-01-01 ' . $a) < $o['mins'] * 60) return ['error' => $lb . BK_DAYS[$d] . ' ' . $r . ' is shorter than one meeting.']; }
    return $o;
}

/* ---- Scott's calendar (2026-12-02) ---- */
function bkCalTtl(bool $ok): int { $e = bkTest() ? (string) getenv('DESK_CAL_TTL') : ''; return ctype_digit($e) ? (int) $e : ($ok ? 300 : 60); }
/** where the host's calendar stands: ['on' => bool, 'state' => ok | reconnect | failed | off, 'why' => words, 'busy' => [[start, end], ...],
    'at' => when it was read, 'name', 'email']. Never throws; once per request. */
function bkCalState(?array $c = null): array {
    static $memo = []; $c ??= bkConf(); $cl = $c['cal']; $now = bkNow(); $day0 = (int) strtotime(date('Y-m-d', $now) . ' 00:00');
    $from = $day0; $to = (int) strtotime('+' . ($c['ahead'] + 1) . ' days', $day0);
    $base = ['on' => $cl['on'], 'name' => $cl['name'], 'email' => $cl['email'], 'busy' => [], 'at' => 0, 'why' => ''];
    if (!$cl['on']) return ['state' => 'off'] + $base;
    $k = $cl['email'] . '|' . $from . '|' . $to; if (isset($memo[$k])) return $memo[$k];
    $f = DATA_DIR . '/cal-busy.json'; $j = json_decode((string) @file_get_contents($f), true);
    if (is_array($j) && ($j['k'] ?? '') === $k && time() - (int) ($j['at'] ?? 0) < bkCalTtl(($j['state'] ?? '') === 'ok'))
        return $memo[$k] = ['state' => (string) $j['state'], 'why' => (string) ($j['why'] ?? ''), 'busy' => (array) ($j['busy'] ?? []), 'at' => (int) $j['at']] + $base;
    /* 12 Dec: inside the Peak email sender itself (pmBookReady) tour-mail.php isn't loaded but the sender's pmCalBusy is: read with that */
    $l = function_exists('tmLoad') ? tmLoad() : (function_exists('pmCalBusy') ? '' : 'the Peak email sender is not loaded');
    if ($l !== '') $r = ['ok' => false, 'code' => 'failed', 'why' => $l];
    elseif (!function_exists('pmCalBusy')) $r = ['ok' => false, 'code' => 'failed', 'why' => 'the Peak email sender is an older copy that can’t read calendars'];
    else $r = pmCalBusy($cl['email'], $from, $to);
    $st = !empty($r['ok']) ? 'ok' : ((string) ($r['code'] ?? '') === 'reconnect' ? 'reconnect' : 'failed');
    $busy = []; foreach ((array) ($r['busy'] ?? []) as $b) if (is_array($b) && count($b) === 2) $busy[] = [(int) $b[0], (int) $b[1]];
    $o = ['state' => $st, 'why' => mb_substr((string) ($r['why'] ?? ''), 0, 200), 'busy' => $busy, 'at' => time()];
    @file_put_contents($f . '.tmp', json_encode(['k' => $k] + $o, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); @rename($f . '.tmp', $f);
    if ($st !== 'ok') bkCalAlert($st, $o['why'], $cl);
    return $memo[$k] = $o + $base;
}
/** the words for a calendar that can't be read */
function bkCalWords(string $st, string $why, array $cl): string {
    $n = $cl['name'] !== '' ? $cl['name'] : 'the tour host';
    return $st === 'reconnect'
        ? 'Reconnect to read ' . $n . '’s calendar: in Outbox, open Peak and press Reconnect Microsoft (or Connect Microsoft), sign in as your Peak mailbox and accept "Read user calendars" (Calendars.ReadBasic, free/busy only). Until then the booking links offer the usual weekly hours.' . ($why !== '' ? ' (' . $why . ')' : '')
        : 'The booking links could not read ' . $n . '’s calendar just now' . ($why !== '' ? ' (' . $why . ')' : '') . ', so they offer the usual weekly hours. It tries again in a minute.';
}
/** tell Matthew once per reason every 12 hours: J.A.R.V.I.S. ("needs you", his main thread) and an email heads-up */
function bkCalAlert(string $st, string $why, array $cl): void {
    $f = DATA_DIR . '/cal-alert.json'; $j = json_decode((string) @file_get_contents($f), true); $now = time();
    if (is_array($j) && ($j['st'] ?? '') === $st && $now - (int) ($j['at'] ?? 0) < 12 * 3600) return;
    if (!@file_put_contents($f, json_encode(['st' => $st, 'at' => $now]))) return;
    $text = 'Peak booking links: ' . bkCalWords($st, $why, $cl);
    $tool = (bkTest() ? (string) getenv('DESK_JV_TOOL') : '') ?: dirname(__DIR__, 3) . '/assistant-private/jvdesk.php';
    if (is_file($tool)) try {
        $p = @proc_open([deskPhp(), $tool, 'reply', BK_CAL_JV, 'matthew'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        if (is_resource($p)) { fwrite($pipes[0], $text); fclose($pipes[0]); stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]); proc_close($p); }
    } catch (Throwable $e) { error_log('peak booking calendar alert: ' . $e->getMessage()); }
    bkNotify('Peak booking links: ' . ($st === 'reconnect' ? 'reconnect to read ' . ($cl['name'] ?: 'the host') . '’s calendar' : 'could not read ' . ($cl['name'] ?: 'the host') . '’s calendar'), $text . "
");
}

/* ---- the open slots ---- */
/** every tour on the desk (both lists, not cancelled) and every interview not cancelled (Hiring, 2026-12-01) as [start, end] */
function bkBusy(): array {
    $o = [];
    foreach (['sponsor', 'expo'] as $w) foreach (toursOf($w) as $t) {
        if (!okDay((string) ($t['date'] ?? '')) || !okTime((string) ($t['time'] ?? ''))) continue;
        $s = (int) strtotime($t['date'] . ' ' . $t['time']); $m = (int) ($t['mins'] ?? 0); $o[] = [$s, $s + ($m > 0 ? $m : 30) * 60];
    }
    /* Hiring (2026-12-01): an interview takes its time like a tour, so a booking link never lands on Brandon's (or anyone's) interview */
    if (function_exists('hrInterviews')) foreach (hrInterviews() as $i) {
        if (!okDay($i['date']) || !okTime($i['time'])) continue;
        $s = (int) strtotime($i['date'] . ' ' . $i['time']); $o[] = [$s, $s + max(15, (int) $i['mins']) * 60];
    }
    return $o;
}
/** the open times on one list's schedule ($w: sponsor|expo), soonest first, at most $max: [["2026-11-24", "14:00"], ...] */
function bkSlots(int $max = 500, ?array $c = null, string $w = 'sponsor'): array { return array_map(fn($x) => [$x[0], $x[1]], bkSlotsHosted($max, $c, $w)); }
/** the open times with whose they are (2026-12-04): [["2026-11-24", "14:00", "week" | "cal"], ...]. "week": inside the list's weekly hours,
    the weekly host's (Brandon for sponsor, Nneka for expo); "cal": any other time in Peak's staffed hours, offered only while Scott's
    calendar can be read and shows him free (15 minutes either side). Tours, interviews, blocked dates, notice and how far ahead apply to both. */
function bkSlotsHosted(int $max = 500, ?array $c = null, string $w = 'sponsor'): array {
    $c ??= bkConf(); $mins = (int) $c['mins']; $busy = bkBusy(); $o = [];
    $cal = bkCalState($c); $week = bkWeekOf($c, $w); $calBusy = [];
    if ($cal['state'] === 'ok') foreach ($cal['busy'] as [$bs, $be]) $calBusy[] = [$bs - BK_CAL_GAP * 60, $be + BK_CAL_GAP * 60];
    $now = bkNow(); $earliest = $now + $c['notice'] * 3600; $day0 = (int) strtotime(date('Y-m-d', $now) . ' 00:00'); $blocked = array_flip($c['blocked']);
    $free = function (int $s, array $B) use ($mins): bool { foreach ($B as [$bs, $be]) if ($s < $be && $s + $mins * 60 > $bs) return false; return true; };
    for ($i = 0; $i <= $c['ahead']; $i++) {
        $d = (int) strtotime('+' . $i . ' days', $day0); $ds = date('Y-m-d', $d); if (isset($blocked[$ds])) continue;
        $day = []; $wr = [];
        foreach ((array) ($week[(int) date('N', $d)] ?? []) as $r) {
            [$f, $t] = explode('-', $r); $a = (int) strtotime($ds . ' ' . $f); $z = (int) strtotime($ds . ' ' . $t); $wr[] = [$a, $z];
            for ($s = $a; $s + $mins * 60 <= $z; $s += $mins * 60) if ($s >= $earliest && $free($s, $busy)) $day[$s] = 'week';
        }
        /* Scott, the fill-in: the rest of the staffed hours, never a time that touches the weekly hours (those are Brandon's or Nneka's) */
        if ($cal['state'] === 'ok') foreach ((array) (BK_STAFFED[(int) date('N', $d)] ?? []) as $r) {
            [$f, $t] = explode('-', $r); $a = (int) strtotime($ds . ' ' . $f); $z = (int) strtotime($ds . ' ' . $t);
            for ($s = $a; $s + $mins * 60 <= $z; $s += $mins * 60) if (!isset($day[$s]) && $s >= $earliest && $free($s, $wr) && $free($s, $busy) && $free($s, $calBusy)) $day[$s] = 'cal';
        }
        ksort($day);
        foreach ($day as $s => $k) { $o[] = [$ds, date('H:i', $s), $k]; if (count($o) >= $max) return $o; }
    }
    return $o;
}
/** who gives a time of kind week | cal: ['name', 'email', 'k'] or null (nobody set) */
function bkSlotHost(array $c, string $w, string $k): ?array {
    if ($k === 'cal') return $c['cal']['on'] && $c['cal']['email'] !== '' ? ['name' => $c['cal']['name'], 'email' => $c['cal']['email'], 'k' => 'cal'] : null;
    $h = bkWeekHost($c, $w); return $h ? $h + ['k' => 'week'] : null;
}

/* ---- the links ---- */
function bkKeys(?callable $edit = null): ?array {
    $lk = fopen(DATA_DIR . '/book-links.lock', 'c'); if (!$lk) return null; flock($lk, LOCK_EX);
    try {
        $all = jread('book-links.json', []); $was = $all;
        if (empty($all['secret'])) $all['secret'] = bin2hex(random_bytes(16));
        if (empty($all['g']['salt'])) $all['g'] = ['salt' => bin2hex(random_bytes(8)), 'at' => time()];
        if ($edit) $all = $edit($all);
        if ($all !== $was) { if (!jwrite('book-links.json', $all)) return null; @chmod(DATA_DIR . '/book-links.json', 0600); }
        return $all;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
function bkSecret(): string { static $s = null; if ($s === null) $s = (string) (bkKeys()['secret'] ?? ''); return $s; }
function bkSig(string $what, int $n = 16): string { return substr(hash_hmac('sha256', 'peakbook|' . $what, bkSecret()), 0, $n); }
function bkPid(string $name): string { return substr(sha1('peakdesk-book|' . strtolower(trim($name))), 0, 12); }
/** everyone who can host a booking: the desk's sellers and admins (and expo accounts), never the read-only check account */
function bkHosts(): array { return array_values(array_unique(array_merge(owners('sponsor'), owners('expo')))); }
/** a person's own link; $renew makes a new one and the old link stops working */
function bkLink(string $name, bool $renew = false): ?array {
    if (!in_array($name, bkHosts(), true)) return null;
    $pid = bkPid($name);
    $all = bkKeys(function (array $a) use ($pid, $name, $renew) { if ($renew || empty($a['p'][$pid]['salt'])) $a['p'][$pid] = ['name' => $name, 'salt' => bin2hex(random_bytes(8)), 'at' => time()]; return $a; });
    if (!$all) return null; $p = $all['p'][$pid];
    return ['url' => bkBase() . '?p=' . $pid . '-' . bkSig('p|' . $pid . '|' . $p['salt']), 'at' => (int) $p['at']];
}
/** the general link (no host: Matthew is alerted) */
function bkGeneric(bool $renew = false): ?array {
    $all = bkKeys(function (array $a) use ($renew) { if ($renew) $a['g'] = ['salt' => bin2hex(random_bytes(8)), 'at' => time()]; return $a; });
    if (!$all) return null; return ['url' => bkBase() . '?g=' . bkSig('g|' . $all['g']['salt']), 'at' => (int) $all['g']['at']];
}
/** the link in one desk email (it knows the company, the person and who wrote it) */
function bkMsgUrl(string $ref): string { return bkBase() . '?m=' . $ref . '-' . bkSig('m|' . $ref, 12); }
/** the open image of one desk email (only when the admin setting is on) */
function bkPixelUrl(string $ref): string { return bkBase() . '?px=' . $ref . '-' . bkSig('px|' . $ref, 12); }
/** a web address in one desk email, counted when clicked (2026-11-24, Matthew: "make sure we are tracking metrics clicks opens link clicks"):
    the booking page answers ?c= by logging a click on that email and forwarding at once to the address. The address rides in the link,
    signed with the email's ref, so the page forwards only to addresses a desk email really carried (no open redirect). Sign-in, pay and
    unsubscribe addresses are never wrapped (bkNoTrack). */
function bkClickUrl(string $ref, string $url): string { return bkBase() . '?c=' . $ref . '-' . bkSig('c|' . $ref . '|' . $url, 12) . '&u=' . rawurlencode($url); }
/** addresses that are never sent through the click counter: sign-in, magic and setup links, payments, unsubscribe / opt-out */
function bkNoTrack(string $url): bool { return (bool) preg_match('~unsub|opt-?out|log-?in|sign-?in|signup|password|reset|token|magic|verify|/pay\b|pay\.|checkout|invoice|billing|stripe\.|square\.link|squareup\.|paypal\.|venmo\.|cash\.app|intuit\.com~i', $url); }
/** the link for one person on the Peak email sender's lists ({book}): who and which company, signed */
function bkOutreachUrl(array $p): string {
    $x = []; foreach (['w', 'org', 'to', 'n', 'c', 'l', 'r'] as $k) $x[$k] = mb_substr((string) ($p[$k] ?? ''), 0, 120);
    $b = rtrim(strtr(base64_encode((string) json_encode($x, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)), '+/', '-_'), '=');
    return bkBase() . '?o=' . $b . '.' . bkSig('o|' . $b);
}
/** the desk email a ?m= link names: [world, record, the email] or null */
function bkMsg(string $ref): ?array {
    foreach (['sponsor', 'expo'] as $w) foreach (recs($w) as $R) if (isset($R['dmails'][$ref])) return [$w, $R, $R['dmails'][$ref]];
    return null;
}
/** what a link says: src p|g|m|o, host ('' = none), and what is known of the visitor; null when it is not a link of ours */
function bkParse(array $q): ?array {
    $hosts = bkHosts();
    if (isset($q['p']) && preg_match('/^([0-9a-f]{12})-([0-9a-f]{16})$/', (string) $q['p'], $m)) {
        $p = bkKeys()['p'][$m[1]] ?? null;
        if (!$p || !hash_equals(bkSig('p|' . $m[1] . '|' . $p['salt']), $m[2]) || !in_array((string) $p['name'], $hosts, true)) return null;
        return ['src' => 'p', 'key' => 'p=' . $q['p'], 'host' => (string) $p['name'], 'w' => '', 'id' => '', 'email' => '', 'name' => '', 'company' => '', 'ref' => ''];
    }
    if (isset($q['g']) && preg_match('/^[0-9a-f]{16}$/', (string) $q['g'])) {
        $g = bkKeys()['g'] ?? null; if (!$g || !hash_equals(bkSig('g|' . $g['salt']), (string) $q['g'])) return null;
        return ['src' => 'g', 'key' => 'g=' . $q['g'], 'host' => '', 'w' => '', 'id' => '', 'email' => '', 'name' => '', 'company' => '', 'ref' => ''];
    }
    if (isset($q['m']) && preg_match('/^(dm[0-9a-f]{10})-([0-9a-f]{12})$/', (string) $q['m'], $m)) {
        if (!hash_equals(bkSig('m|' . $m[1], 12), $m[2])) return null; $x = bkMsg($m[1]); if (!$x) return null;
        [$w, $R, $d] = $x; $by = (string) ($d['by'] ?? '');
        return ['src' => 'm', 'key' => 'm=' . $q['m'], 'host' => in_array($by, $hosts, true) ? $by : '', 'w' => $w, 'id' => (string) $R['id'], 'email' => (string) ($d['to'] ?? ''),
            'name' => (string) ($d['name'] ?? ''), 'company' => (string) $R['name'], 'ref' => $m[1], 'sentAt' => (int) ($d['sentAt'] ?? 0), 'off' => !empty($R['off']),
            'rebook' => (string) ($d['rebook'] ?? ''), 'dmAt' => (int) ($d['at'] ?? 0)];   /* 14 Dec: a link sent from a tour's Move, for a new time */
    }
    if (isset($q['o']) && preg_match('/^([A-Za-z0-9_-]{10,1200})\.([0-9a-f]{16})$/', (string) $q['o'], $m)) {
        if (!hash_equals(bkSig('o|' . $m[1]), $m[2])) return null;
        $x = json_decode((string) base64_decode(strtr($m[1], '-_', '+/') . str_repeat('=', (4 - strlen($m[1]) % 4) % 4), true), true); if (!is_array($x)) return null;
        $w = ($x['w'] ?? '') === 'expo' ? 'expo' : 'sponsor'; $R = recs($w)[(string) ($x['org'] ?? '')] ?? null;
        return ['src' => 'o', 'key' => 'o', 'host' => '', 'w' => $w, 'id' => $R ? (string) $R['id'] : '', 'email' => strtolower((string) ($x['to'] ?? '')), 'name' => (string) ($x['n'] ?? ''),
            'company' => $R ? (string) $R['name'] : (string) ($x['c'] ?? ''), 'ref' => '', 'o' => $x, 'off' => $R ? !empty($R['off']) : false];
    }
    return null;
}

/* ---- the record of the page ---- */
function bkLog(array $r): void { @file_put_contents(DATA_DIR . '/book-events.log', jline($r + ['at' => bkNow()]), FILE_APPEND | LOCK_EX); }
function bkBot(string $ua, int $sentAt = 0): bool {
    return $ua === '' || ($sentAt > 0 && bkNow() - $sentAt >= 0 && bkNow() - $sentAt < 60)
        || (bool) preg_match('/bot|crawler|spider|preview|scanner|safelinks|barracuda|mimecast|proofpoint|urldefense|google-?image|facebookexternalhit|slackbot|curl|wget|python|java\/|go-http|headless/i', $ua);
}
/** views and opens per desk email, views and bookings per person: for the cards and My booking link */
function bkStats(): array {
    static $o = null; if ($o !== null) return $o;
    $o = ['ref' => [], 'host' => []];
    $fh = @fopen(DATA_DIR . '/book-events.log', 'r'); if (!$fh) return $o;
    while (($l = fgets($fh)) !== false) {
        $r = json_decode($l, true); if (!is_array($r)) continue; $t = (string) ($r['t'] ?? ''); $ref = (string) ($r['ref'] ?? ''); $h = (string) ($r['host'] ?? '');
        if ($t === 'view' && empty($r['bot'])) { if ($ref !== '') $o['ref'][$ref]['views'] = ($o['ref'][$ref]['views'] ?? 0) + 1; if ($h !== '') $o['host'][$h]['views'] = ($o['host'][$h]['views'] ?? 0) + 1; }
        if ($t === 'open' && $ref !== '') $o['ref'][$ref]['opens'] = ($o['ref'][$ref]['opens'] ?? 0) + 1;
        if ($t === 'click' && $ref !== '' && empty($r['bot'])) $o['ref'][$ref]['clicks'] = ($o['ref'][$ref]['clicks'] ?? 0) + 1;   /* 2026-11-24 */
        if ($t === 'pxsent' && $ref !== '') $o['ref'][$ref]['px'] = 1;
        if ($t === 'booked') { if ($ref !== '') $o['ref'][$ref]['booked'] = ($o['ref'][$ref]['booked'] ?? 0) + 1; if ($h !== '') $o['host'][$h]['booked'] = ($o['host'][$h]['booked'] ?? 0) + 1; }
    }
    fclose($fh); return $o;
}
/** what the desk page gets */
function bkOut(bool $admin, string $me): array {
    $c = bkConf(); $s = bkStats()['host'][$me] ?? [];
    $o = ['on' => $c['on'], 'hours' => bkHoursText($c['week']), 'xhours' => bkHoursText($c['xweek']), 'xopen' => count(bkSlots(1000, $c, 'expo')), 'mins' => $c['mins'], 'notice' => $c['notice'], 'ahead' => $c['ahead'], 'blocked' => $c['blocked'], 'meet' => $c['meet'], 'open' => count(bkSlots(1000, $c)),
        'views' => (int) ($s['views'] ?? 0), 'booked' => (int) ($s['booked'] ?? 0), 'canHost' => in_array($me, bkHosts(), true),
        'grid' => ['sponsor' => (object) $c['week'], 'expo' => (object) $c['xweek']]];
    /* Scott's calendar (2026-12-02): what it stands at; the reason only for Matthew (and admins in Settings) */
    $cs = bkCalState($c); $o['cal'] = ['on' => $cs['on'], 'name' => $cs['name'], 'state' => $cs['state'], 'hours' => bkHoursText(BK_STAFFED)];
    if ($cs['state'] === 'ok') $o['grid'] = ['sponsor' => (object) BK_STAFFED, 'expo' => (object) BK_STAFFED];
    $o['hosts'] = ['sponsor' => $c['hosts']['sponsor']['name'], 'expo' => $c['hosts']['expo']['name']];   /* 4 Dec: who gives the tours in the weekly hours */
    if ($admin) $o['hostsFull'] = $c['hosts'];
    if ($admin) $o['cal'] += ['email' => $cs['email'],'why' => $cs['state'] === 'ok' || $cs['state'] === 'off' ? '' : bkCalWords($cs['state'], $cs['why'], $c['cal']), 'at' => $cs['at']];   /* the bookable hours per weekday (1 Mon .. 7 Sun), shaded on the Tours week (2 Dec) */
    if ($admin) $o += ['week' => bkWeekText($c['week']), 'xweek' => bkWeekText($c['xweek']), 'by' => $c['by'], 'at' => $c['at'], 'lens' => BK_MINS, 'defaults' => ['week' => bkWeekText(bkDefaults()['week']), 'xweek' => bkWeekText(bkDefaults()['xweek']), 'mins' => 30, 'notice' => 24, 'ahead' => 14]];
    return $o;
}

/* ---- a booking ---- */
/** the company a visitor from a ?p= or ?g= link is: their email on a card, else the same name, else null (a new lead) */
function bkFind(string $w, string $email, string $company): ?array {
    $X = recs($w); $e = strtolower($email); $n = normName($company);
    foreach ($X as $R) if (empty($R['off']) && $e !== '' && in_array($e, recEmails($R), true)) return $R;
    if ($n !== '') foreach ($X as $R) if (empty($R['off']) && normName((string) $R['name']) === $n) return $R;
    return null;
}
/** book one slot. $in: slot "Y-m-d H:i", name, company, email, note, topic (sponsor|expo). Returns ['ok' => true, ...] or ['ok' => false, 'code' => taken|mine|bad|closed, 'why'] */
function bkBook(array $ctx, array $in): array {
    $c = bkConf(); if (!$c['on']) return ['ok' => false, 'code' => 'closed', 'why' => 'Not taking bookings right now.'];
    if (!preg_match('/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/', (string) ($in['slot'] ?? ''), $sm) || !okDay($sm[1]) || !okTime($sm[2])) return ['ok' => false, 'code' => 'bad', 'why' => 'Pick one of the times.'];
    $name = clean($in['name'] ?? '', 80); $email = strtolower(clean($in['email'] ?? '', 160)); $company = clean($in['company'] ?? '', 100); $note = clean($in['note'] ?? '', 400);
    if ($name === '') return ['ok' => false, 'code' => 'bad', 'why' => 'Give your name.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'code' => 'bad', 'why' => 'Give an email that works: the confirmation goes there.'];
    $known = $ctx['id'] !== '' && empty($ctx['off']);
    if (!$known && $company === '') return ['ok' => false, 'code' => 'bad', 'why' => 'Give your company or organisation.'];
    $w = $known ? $ctx['w'] : (in_array($ctx['w'], ['sponsor', 'expo'], true) && $ctx['w'] !== '' ? $ctx['w'] : (($in['topic'] ?? '') === 'expo' ? 'expo' : 'sponsor'));
    $host = (string) $ctx['host']; $by = $host !== '' ? $host : 'Booking link';
    $ref = 'bk-' . substr(sha1($ctx['key'] . '|' . $email . '|' . $sm[0]), 0, 16);
    $cal = bkCalState($c);   /* read (or kept) before the lock, so the lock never waits on Microsoft */
    $res = withLock(function () use ($c, $sm, $ctx, $w, $known, $name, $email, $company, $note, $host, $by, $ref) {
        foreach (['sponsor', 'expo'] as $x) sync($x, true);
        /* 14 Dec 2026 (Matthew: "when someone cant make the tour ... send them a new booking link from there as well so they can pick a date
           that works the best for them"): the link came from a tour's Move (Send them a booking link instead). That tour, still on and not yet
           marked, moves to the time they pick: no second tour, and its invite goes again as an update (same calendar event, next version).
           Once only: a later booking through the same email is an ordinary one. */
        $rb = null;
        if (($ctx['rebook'] ?? '') !== '' && $known) foreach (toursOf($w) as $t)
            if ((string) $t['tid'] === $ctx['rebook'] && (string) ($t['lead'] ?? '') === $ctx['id'] && (string) ($t['out'] ?? '') === '' && (int) ($t['rbd'] ?? 0) < (int) ($ctx['dmAt'] ?? 0)) $rb = $t;
        /* one at a time: the same visitor already booked, or the slot no longer free */
        foreach (['sponsor', 'expo'] as $x) foreach (toursOf($x) as $t) {
            if (($t['ref'] ?? '') === $ref) return ['ok' => true, 'dup' => true, 'tid' => $t['tid'], 'w' => $x, 'date' => $t['date'], 'time' => $t['time'], 'mins' => (int) ($t['mins'] ?? 30), 'meet' => bkMeetFor($x, $t)];
            if ($rb && $t['tid'] === $rb['tid']) continue;   /* the tour this booking replaces */
            if (($t['src'] ?? '') === 'link' && strtolower((string) ($t['email'] ?? '')) === $email && (string) $t['date'] >= date('Y-m-d', bkNow()))
                return ['ok' => false, 'code' => 'mine', 'why' => 'You already have a time: ' . date('l, F j', (int) strtotime($t['date'])) . ' at ' . date('g:i a', (int) strtotime($t['date'] . ' ' . $t['time'])) . '.', 'date' => $t['date'], 'time' => $t['time'], 'meet' => bkMeetFor($x, $t)];
        }
        /* the time and whose it is (4 Dec): Brandon's or Nneka's weekly hours, or Scott's free time */
        $kind = null; foreach (bkSlotsHosted(2000, $c, $w) as $x) if ($x[0] === $sm[1] && $x[1] === $sm[2]) { $kind = $x[2]; break; }
        if ($kind === null) return ['ok' => false, 'code' => 'taken', 'why' => 'That time was just taken. Pick another one.'];
        $calhost = bkSlotHost($c, $w, $kind);
        $T = W($w)['T']; $now = time(); $rows = []; $C = W($w); $X = recs($w);
        $R = $known ? ($X[$ctx['id']] ?? null) : bkFind($w, $email, $company);
        if (!$R) {
            /* someone new: a lead marked Booked from link */
            if ($w === 'sponsor') {
                $id = substr(sha1('added|' . $company . '|' . microtime()), 0, 10);
                $rows[] = ['t' => 'lead', 'id' => $id, 'lead' => ['id' => $id, 'list' => 'added', 'name' => $company, 'kind' => '', 'score' => null, 'why' => 'Booked from link', 'route' => '', 'phone' => '', 'site' => '', 'by' => $by, 'src' => 'link'], 'by' => $by, 'at' => $now];
                $rows[] = ['t' => 'contact', 'id' => $id, 'contact' => ['name' => $name, 'email' => $email, 'phone' => '', 'pos' => ''], 'by' => $by, 'at' => $now];
            } else {
                $id = 'x' . substr(sha1('expo-added|' . $company . '|' . microtime()), 0, 9);
                $rows[] = ['t' => 'xlead', 'id' => $id, 'org' => ['id' => $id, 'pri' => 2, 'cat' => '', 'name' => $company, 'events' => '', 'venue' => '', 'size' => '', 'last' => '', 'why' => 'Booked from link', 'site' => '', 'route' => '', 'srcs' => [], 'checked' => '', 'contacts' => [], 'by' => $by, 'mine' => true, 'src' => 'link'], 'by' => $by, 'at' => $now];
                $rows[] = ['t' => 'xcontact', 'id' => $id, 'contact' => ['name' => $name, 'role' => '', 'email' => $email, 'phone' => '', 'notes' => ''], 'by' => $by, 'at' => $now];
            }
            $stage = 'new'; $owner = ''; $isNew = true;
        } else {
            $id = (string) $R['id']; $stage = (string) $R['stage']; $owner = (string) $R['owner']; $isNew = false;
            if (!in_array($email, recEmails($R), true)) $rows[] = ['t' => $T['contact'], 'id' => $id, 'contact' => ['name' => $name, 'email' => $email, 'phone' => ''] + ($w === 'expo' ? ['role' => '', 'notes' => 'Booked from link'] : ['pos' => '']), 'by' => $by, 'at' => $now];
        }
        $mail = tmConf()['on'];
        if ($rb) {   /* the old tour takes the new time (14 Dec) */
            $tid = (string) $rb['tid'];
            $rows[] = ['t' => $T['tourmove'], 'tid' => $tid, 'date' => $sm[1], 'time' => $sm[2], 'by' => $by, 'at' => $now, 'rbd' => $now, 'rbFrom' => [(string) $rb['date'], (string) $rb['time']],
                'ref' => $ref, 'who' => $name, 'email' => $email, 'src' => 'link', 'host' => $host, 'from' => $ctx['src'], 'mail' => $mail || isset($rb['tmSent']), 'calhost' => $calhost ?: null]
                + ($note !== '' ? ['note' => trim(preg_replace('/\s*They wrote: .*$/s', '', (string) ($rb['note'] ?? '')) . ' They wrote: ' . $note)] : []);
            if ($host !== '' && ownerOpen($owner) && in_array($host, owners($w), true)) $rows[] = rowOwner($w, $id, $host, $host, $now);
            commit($w, $rows);
            $oh = is_array($rb['calhost'] ?? null) ? $rb['calhost'] : null;
            return ['ok' => true, 'dup' => false, 'tid' => $tid, 'w' => $w, 'id' => $id, 'new' => false, 'date' => $sm[1], 'time' => $sm[2], 'mins' => (int) ($rb['mins'] ?? $c['mins']), 'mail' => $mail, 'calhost' => $calhost,
                'meet' => $calhost ? $calhost['name'] : $c['meet'], 'moved' => [(string) $rb['date'], (string) $rb['time']],
                'oldHost' => $oh && (!$calhost || strtolower((string) $oh['email']) !== strtolower((string) $calhost['email'])) ? $oh : null];
        }
        $rows[] = ['t' => $T['tour'], 'tid' => $tid = bin2hex(random_bytes(5)), 'id' => $id, 'lead' => $id, 'date' => $sm[1], 'time' => $sm[2], 'who' => $name,
            'note' => 'Booked from ' . ($host !== '' ? $host . '’s booking link' : 'the Peak booking link') . ($note !== '' ? '. They wrote: ' . $note : ''),
            'email' => $email, 'mins' => (int) $c['mins'], 'mail' => $mail, 'by' => $by, 'at' => $now, 'auto' => 1, 'src' => 'link', 'host' => $host, 'ref' => $ref, 'from' => $ctx['src']]
            + ($calhost ? ['calhost' => $calhost] : []);
        $to = forwardTo($w, $stage, $C['tourSt']); if ($to !== '') $rows[] = rowStage($w, $id, $to, $by, $now);
        if ($host !== '' && ownerOpen($owner) && in_array($host, owners($w), true)) $rows[] = rowOwner($w, $id, $host, $host, $now);
        /* 17 Dec 2026 (Matthew: "Yes it should make it my lead like replies do"): a booking from the Peak email sender's {book} (his email) makes the
           company his lead as a reply does (desk-store.php deskReplied: owner, a touch deskReplyReal counts so every automatic list and the
           sender hold it, the sender's Emailed stage gone with the tour stage above). A seller who already owns the card keeps it; Matthew is told below. */
        $mineLead = false; $ownedBy = '';
        if ($ctx['src'] === 'o' && defined('IN_OWNER')) {
            $mineLead = true;
            if (ownerOpen($owner) && in_array(IN_OWNER, owners($w), true)) $rows[] = rowOwner($w, $id, IN_OWNER, PE_BY, $now);
            elseif ($owner !== IN_OWNER) $ownedBy = $owner;
            $rows[] = rowTouch($w, $id, newKey(), ['m' => 'email', 'out' => 'booked', 'note' => 'Booked a tour from Matthew’s email. Matthew is handling it: please don’t reach out to them about it.', 'when' => $now, 'auto' => 1, 'ref' => $ref], PE_BY, $now);
        }
        commit($w, $rows);
        return ['ok' => true, 'dup' => false, 'tid' => $tid, 'w' => $w, 'id' => $id, 'new' => $isNew, 'mine' => $mineLead, 'ownedBy' => $ownedBy, 'date' => $sm[1], 'time' => $sm[2], 'mins' => (int) $c['mins'], 'mail' => $mail, 'calhost' => $calhost,
            'meet' => $calhost ? $calhost['name'] : $c['meet']];
    });
    if (empty($res['ok']) || !empty($res['dup'])) return $res;
    $calhost = $res['calhost'];
    bkLog(['t' => 'booked', 'src' => $ctx['src'], 'host' => $host, 'ref' => $ctx['ref'], 'tid' => $res['tid'], 'w' => $res['w'], 'id' => $res['id']]);
    /* the tour confirmation and its invite, when that switch is on */
    $res['tm'] = $res['mail'] ? tmSend($res['w'], $res['tid'], $host !== '' ? $host : BK_GENERIC_HOST, false) : ['state' => 'off', 'why' => '', 'to' => ''];
    /* the tour host (Scott's calendar 2026-12-02; Brandon or Nneka by their weekly hours since 4 Dec) gets the invite too, so it lands on their calendar */
    /* a moved tour (14 Dec): a different tour host this time gets the old invite withdrawn first */
    if (!empty($res['oldHost'])) $res['ohm'] = tmHostSend($res['w'], $res['tid'], true, $res['oldHost']);
    $res['hm'] = $calhost ? tmHostSend($res['w'], $res['tid'], false) : ['state' => 'none', 'why' => '', 'to' => ''];
    /* from the Peak email sender's {book}: its own log hears of it too (its counts and rates) */
    if ($ctx['src'] === 'o' && tmLoad() === '') {
        $o = $ctx['o']; $dref = 'book:' . substr(sha1((string) ($o['r'] ?? '') . '|' . $res['date'] . ' ' . $res['time']), 0, 16);
        pmLog(['t' => 'booked', 'to' => $email, 'who' => $name, 'l' => (string) ($o['l'] ?? ''), 'date' => $res['date'], 'time' => $res['time'], 'kind' => 'tour', 'mins' => $res['mins'], 'note' => $note, 'desk' => 1, 'w' => $res['w'], 'org' => $res['id'], 'dref' => $dref]);
        pmLog(['t' => 'desk', 'ref' => $dref, 'op' => 'booked', 'w' => $res['w'], 'org' => $res['id'], 'ok' => true, 'final' => true, 'why' => 'booked on the desk\'s own page']);
    }
    /* Matthew hears of every booking */
    $R = recs($res['w'])[$res['id']] ?? ['name' => $company];
    $when = date('D M j', (int) strtotime($res['date'])) . ', ' . date('g:i a', (int) strtotime($res['date'] . ' ' . $res['time']));
    $from = ['p' => $host . '’s booking link', 'm' => 'the booking link in ' . $host . '’s email', 'o' => 'the Peak email ({book})', 'g' => 'the general Peak booking link'][$ctx['src']] ?? 'a booking link';
    $mv = !empty($res['moved']) ? date('D M j', (int) strtotime($res['moved'][0])) . ', ' . date('g:i a', (int) strtotime($res['moved'][0] . ' ' . $res['moved'][1])) : '';
    $res['notify'] = bkNotify('Peak: ' . $R['name'] . ($mv !== '' ? ' picked a new tour time, ' : ' booked a visit, ') . $when . ($host !== '' ? ' (with ' . $host . ')' : ''),
        $name . ' (' . $email . ') at ' . $R['name'] . ' booked from ' . $from . ".\n" . ($mv !== '' ? 'Their tour moved from ' . $mv . ' to the new time (the same tour, not a second one).' . "\n" : '') . "\n"
        . 'Visit to Peak: ' . $when . ' Mountain time, ' . $res['mins'] . " minutes.\n" . 'Host: ' . ($host !== '' ? $host : 'nobody yet (a general link): pick one on the desk') . "\n"
        . (!empty($res['mine']) ? 'Lead: ' . ($res['ownedBy'] !== '' ? $res['ownedBy'] . ' already owns the card, so it stays theirs; you are told here.' : 'now yours (My leads), and off every automatic email list, as a reply to your email is.') . "\n" : '')
        . 'List: ' . ($res['w'] === 'expo' ? 'Expo leads' : 'Sponsors') . ($res['new'] ? ' (a new lead, marked Booked from link)' : '') . "\n" . ($note !== '' ? 'They wrote: ' . $note . "\n" : '')
        . 'Confirmation email: ' . (['sent' => 'sent to ' . $email, 'off' => 'not sent (tour confirmation emails are off)', 'failed' => 'NOT sent: ' . ($res['tm']['why'] ?? ''), 'blocked' => 'not sent: ' . ($res['tm']['why'] ?? ''), 'dup' => 'sent'][$res['tm']['state']] ?? 'not sent')
        . ($calhost ? "\n" . 'Invite to ' . $calhost['name'] . ' (gives the tour): ' . (['sent' => 'sent to ' . $calhost['email'], 'dup' => 'sent'][$res['hm']['state']] ?? 'NOT sent: ' . ($res['hm']['why'] ?: 'unknown')) . "\n"
            . 'Times offered: ' . ($calhost['k'] === 'cal' ? 'from ' . $calhost['name'] . '’s calendar (outside the weekly tour hours)' : 'the ' . ($res['w'] === 'expo' ? 'expo' : 'sponsor') . ' tour hours, ' . $calhost['name'] . '’s') : '')
        . (!$calhost ? "\n" . 'Tour host: nobody set for that time (Settings, Booking links), so no host invite went' : '')
        . "\n\nIt is on the Peak desk as a tour: " . (defined('DESK_URL') ? DESK_URL : 'https://traverseplatforms.com/peak-desk-28d38d/') . "\n");
    return $res;
}
/** a short note to Matthew's Peak Outlook (matthewsharpe@peakpickleball.us) from Peak Partnerships through Microsoft Graph (desk-staffmail.php
    smNotifyMatthew; since 16 Dec 2026, it was his Traverse Gmail through the server's own mailbox). Queued and retried when Microsoft says
    "not now"; never the Gmail instead. DESK_MAIL_FILE catches it in tests (to "@notify", dest = the real address) */
function bkNotify(string $subject, string $body): array {
    $f = bkTest() ? (string) getenv('DESK_MAIL_FILE') : '';
    if ($f !== '') { file_put_contents($f, json_encode(['to' => '@notify', 'dest' => SM_MATTHEW, 'subject' => $subject, 'body' => $body], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX); return ['ok' => true, 'stage' => 'test file']; }
    try { if (!function_exists('smNotifyMatthew')) require_once __DIR__ . '/desk-staffmail.php'; $r = smNotifyMatthew($subject, $body); }
    catch (Throwable $e) { $r = ['ok' => false, 'stage' => mb_substr($e->getMessage(), 0, 100)]; }
    if (empty($r['ok'])) error_log('peak booking heads-up not sent: ' . ($r['stage'] ?? ''));
    return $r;
}
/** a calendar file for the "Add to my calendar" button on the page (METHOD:PUBLISH: nothing to answer). $meet: who meets visitors
    (the desk setting, '' = nobody named), never the seller */
function bkIcs(array $t, string $meet): string {
    $st = new DateTime($t['date'] . ' ' . $t['time'], new DateTimeZone('America/Denver')); $en = (clone $st)->modify('+' . ((int) ($t['mins'] ?? 30) ?: 30) . ' minutes');
    $L = ['BEGIN:VCALENDAR', 'PRODID:-//Peak Pickleball//Peak booking//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    array_push($L, ...TM_VTZ);
    array_push($L, 'BEGIN:VEVENT', 'UID:' . tmUid($t), 'DTSTAMP:' . gmdate('Ymd\THis\Z'),
        'DTSTART;TZID=America/Denver:' . $st->format('Ymd\THis'), 'DTEND;TZID=America/Denver:' . $en->format('Ymd\THis'),
        'SUMMARY:' . icsEsc('Visit to Peak Pickleball' . ($meet !== '' ? ' (meeting ' . $meet . ')' : '')), 'LOCATION:' . icsEsc(BK_ADDRESS),
        'DESCRIPTION:' . icsEsc(($meet !== '' ? "You'll meet " . $meet . ".\n" : '') . "Entrance: from the parking lot off Jamboree Drive (no way in from inside Chapel Hills Mall).\nPeak: " . BK_PHONE), 'END:VEVENT', 'END:VCALENDAR');
    return implode("\r\n", array_map('icsFold', $L)) . "\r\n";
}
