<?php
/* Tours on the Peak home screen (11 Dec 2026, Matthew: "Maybe we should make a tour spots just like we have for every other bubble. Give that
   to scott me bria and brandon"). A tile and a read-only page (tours/ in the Peak app) for Matthew, Scott Wilson, Bria and Brandon Long
   (TH_WHO; nobody else: no tile, 403). One action, thlist (GET only; it changes nothing, never writes, never sends):
   - Coming up: every tour from today through the next 14 days (Colorado time), both lists (sponsor and expo), today first, then by date and
     time: the date, the time, how long, the company, the visitor's name, who booked it and the host when one is set (the calendar host the
     booking picked, else the seller whose link it came from).
   - Recent: the tours of the last 14 days, newest first, each marked toured, did not show, or not marked yet (from the tour's out).
   - Open times: the open tour times of the next 7 days on each list's schedule (book-lib.php bkSlotsHosted, the same times the booking
     links offer), with whose time it is (a name only).
   Left out: cancelled tours, removed companies and the two test companies (desk-qr.php HOME_TEST_TOURS), as the home's tour counts leave
   them out. Never the visitor's email, the note, invites or any link. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const TH_ACTIONS = ['thlist'];
const TH_WHO = ['Matthew Sharpe', ...PEAK_LEADS, 'Bria'];   /* PEAK_LEADS: Brandon Long, Scott Wilson */
const TH_AHEAD = 14; const TH_BACK = 14; const TH_SLOT_DAYS = 7;

function thMay(string $me, string $role): bool {
    if ($role === APPS_ROLE || $me === 'Claude Check') return false;
    $m = strtolower(trim($me)); return $m !== '' && in_array($m, array_map(fn($n) => strtolower((string) $n), TH_WHO), true);
}
/** the tours of both lists between two days (Y-m-d, inclusive), with their company's name; cancelled, removed and test companies left out */
function thTours(string $from, string $to, string $me, string $role): array {
    $o = []; $tx = implode(',', array_fill(0, count(HOME_TEST_TOURS), '?'));
    foreach (['sponsor', 'expo'] as $w) {
        sync($w);
        $H = $w === 'sponsor' && function_exists('adsSees') && !adsSees($me, $role) ? adsHiddenIds($me) : [];
        $q = db()->prepare("SELECT t.rec, t.id cid, c.name FROM tour t JOIN company c ON c.world = t.world AND c.id = t.id WHERE t.world = ? AND t.off = 0 AND c.off = 0 AND substr(t.date, 1, 10) >= ? AND substr(t.date, 1, 10) <= ? AND lower(trim(c.name)) NOT IN ($tx)");
        $q->execute(array_merge([$w, $from, $to], HOME_TEST_TOURS));
        foreach ($q->fetchAll() as $r) {
            $t = json_decode((string) $r['rec'], true); if (!is_array($t) || !empty($t['off'])) continue;
            if (isset($H[(string) ($t['lead'] ?? $t['id'] ?? '')])) continue;
            $ch = is_array($t['calhost'] ?? null) ? trim((string) ($t['calhost']['name'] ?? '')) : '';
            $out = (string) ($t['out'] ?? '');
            $o[] = ['world' => $w, 'date' => substr((string) ($t['date'] ?? ''), 0, 10), 'time' => (string) ($t['time'] ?? ''), 'mins' => (int) ($t['mins'] ?? 0),
                'company' => (string) $r['name'], 'who' => (string) ($t['who'] ?? ''), 'by' => (string) ($t['by'] ?? ''), 'host' => $ch !== '' ? $ch : (string) ($t['host'] ?? ''),
                'out' => $out === 'toured' ? 'toured' : ($out !== '' ? 'noshow' : ''),
                /* 12 Dec (Matthew: "make the actual tours look like the calendar system we have and when they click them it should just open the
                   company card"): the company's id (the page opens ../#card/<list>/<id>; the desk shows it only to who may see it) and the
                   calendar's answer (yes, no, maybe, wait or ''), for the desk's own colours */
                'lead' => (string) $r['cid'], 'rsv' => function_exists('trRsvpState') && $out === '' ? (string) (trRsvpState($t)['s'] ?? '') : ''];
        }
    }
    return $o;
}
function thAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!thMay($ME, $ROLE)) fail('Tours on the home screen are for Matthew, Scott, Bria and Brandon.', 403);
    if ($isPost) fail('Tours here only show. Book, move or cancel a tour in the desk.', 405);
    $now = bkNow(); $today = date('Y-m-d', $now);
    $end = date('Y-m-d', (int) strtotime($today . ' +' . TH_AHEAD . ' days')); $start = date('Y-m-d', (int) strtotime($today . ' -' . TH_BACK . ' days'));
    $all = thTours($start, $end, $ME, $ROLE);
    $up = array_values(array_filter($all, fn($t) => $t['date'] >= $today)); usort($up, fn($a, $b) => [$a['date'], $a['time']] <=> [$b['date'], $b['time']]);
    $past = array_values(array_filter($all, fn($t) => $t['date'] < $today)); usort($past, fn($a, $b) => [$b['date'], $b['time']] <=> [$a['date'], $a['time']]);
    /* the open times of the coming days, per list, with whose time it is (a name, never an email) */
    $slots = []; $slotsOk = true; $last = date('Y-m-d', (int) strtotime($today . ' +' . (TH_SLOT_DAYS - 1) . ' days'));
    try {
        $c = bkConf();
        foreach (['sponsor', 'expo'] as $w) { $L = [];
            foreach (bkSlotsHosted(500, $c, $w) as [$d, $tm, $k]) { if ($d > $last) break; $h = bkSlotHost($c, $w, $k); $L[] = ['date' => $d, 'time' => $tm, 'host' => $h ? (string) $h['name'] : '']; }
            $slots[$w] = $L; }
    } catch (Throwable $e) { error_log('peak home tours slots: ' . $e->getMessage()); $slots = []; $slotsOk = false; }
    return ['ok' => true, 'today' => $today, 'to' => $end, 'slotsTo' => $last, 'mins' => (int) (bkConf()['mins'] ?? 30), 'up' => $up, 'past' => $past, 'slots' => $slots, 'slotsOk' => $slotsOk];
}
