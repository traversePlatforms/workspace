<?php
/* ---- J.A.R.V.I.S.'s sign-in brief (14 Dec 2026, Matthew: "staff go to J.A.R.V.I.S. first instead of me"; build jv-chips-brief) ----
   When someone opens a Peak page, the chat's globe greets them with 1-3 short lines from their OWN data (shared/jv-chat/jv-chat.js, mount's
   brief: 'jvbrief'). Read only, no AI call, from what the desk already holds; each line is something the person already sees in the app:
   - desk accounts (admin, seller, expo): follow-ups due today and overdue on their own companies (deskMine, as their Home counts them), tours
     today on their own (their Home's count; NEVER in Matthew's brief: he is not reminded of Peak tours), companies someone else gave them in
     the last 3 days (the owner rows in the desk's own log), and the Inbox emails to answer (their Home tile's count, expo: its own Inbox);
   - outreach (Claire, Bria): follow-ups due on the companies they reached out to;
   - everyone the app lets in: contracts waiting on their own signature (Contracts) and reviews waiting for a reply (Review replies; the
     review team counts only the 1-3 star ones, as their tile does).
   Plain words; a count is only said when there is something to do (none = no line). Nothing at all: no lines, and the chat says hello as before.
   Returns ['ok', 'lines' => [...], 'tag' => the first thing, short (the launcher's "Hi Claire, <tag>"), 'role']. ---- */
const BRIEF_GIVEN_DAYS = 3;   /* "new leads given to you": owner set by someone else in the last 3 days */

function jvBrief(string $me, string $role): array {
    $L = []; $T = [];   /* lines, and the short form of each for the tag */
    $add = function (string $line, string $short) use (&$L, &$T) { $L[] = $line; $T[] = $short; };
    $pl = fn(int $n, string $one, string $many) => $n . ' ' . ($n === 1 ? $one : $many);
    $today = date('Y-m-d');
    try {
        if (in_array($role, ['admin', 'seller', 'expo', 'outreach'], true)) {
            $worlds = $role === 'expo' ? ['expo'] : ['sponsor', 'expo'];
            $H = $role === 'outreach' ? [] : (adsSees($me, $role) ? [] : adsHiddenIds($me));
            $due = 0; $late = 0; $tours = []; $given = [];
            foreach ($worlds as $w) {
                $done = W($w)['done']; $mine = []; $ALL = recsAll($w, false);
                foreach ($ALL as $id => $R) {
                    if ($w === 'sponsor' && isset($H[(string) $id])) continue;
                    if (!deskMine($R, $me)) continue; $mine[(string) $id] = 1;
                    $d = (string) ($R['next']['date'] ?? ''); if ($d === '' || $d > $today || in_array((string) $R['stage'], $done, true)) continue;
                    if ($d < $today) $late++; else $due++;
                }
                if ($role === 'outreach') continue;
                if (!inIsOwner($me)) foreach (toursOf($w) as $t) {   /* never Matthew's (he is not reminded of Peak tours) */
                    $lid = (string) ($t['lead'] ?? ''); if (substr((string) ($t['date'] ?? ''), 0, 10) !== $today || ($w === 'sponsor' && isset($H[$lid])) || !isset($ALL[$lid])) continue;
                    if (isset($mine[$lid]) || (string) ($t['by'] ?? '') === $me || (string) ($t['host'] ?? '') === $me) $tours[] = (string) ($t['time'] ?? '');
                }
                foreach (briefGiven($w, $me) as $id) if (isset($ALL[$id]) && (string) ($ALL[$id]['owner'] ?? '') === $me && !($w === 'sponsor' && isset($H[$id]))) $given[$w . ':' . $id] = (string) ($ALL[$id]['name'] ?? '');
            }
            if ($due || $late) $add($due && $late ? $pl($due, 'follow-up', 'follow-ups') . ' due today, and ' . $late . ' overdue.' : ($due ? $pl($due, 'follow-up', 'follow-ups') . ' due today.' : $pl($late, 'follow-up', 'follow-ups') . ' overdue.'),
                $due ? $pl($due, 'follow-up', 'follow-ups') . ' due today' : $pl($late, 'follow-up', 'follow-ups') . ' overdue');
            if ($tours) { sort($tours); $at = briefTime($tours[0]); $n = count($tours);
                $add(($n === 1 ? 'A tour today' : $n . ' tours today') . ($at !== '' ? ($n === 1 ? ' at ' : ', the first at ') . $at : '') . '.', ($n === 1 ? 'a tour today' : $n . ' tours today') . ($at !== '' && $n === 1 ? ' at ' . $at : '')); }
            if ($given) { $n = count($given); $nm = array_values(array_filter($given));
                $add(($n === 1 ? 'A new company was given to you' : $n . ' new companies were given to you') . ($n <= 2 && $nm ? ': ' . implode(' and ', $nm) : '') . '.', $n === 1 ? 'a new lead for you' : $n . ' new leads for you'); }
            if ($role !== 'outreach') { $ib = null; try { $ib = (int) (inCountsFor($role)['open'] ?? 0); } catch (Throwable $e) { $ib = null; }
                if ($ib) $add($pl($ib, 'email', 'emails') . ' in the Inbox to answer.', $pl($ib, 'email', 'emails') . ' to answer'); }
        }
        if (function_exists('ccMay') && ccMay($me)) { $n = (int) (ccCount($me)['mine'] ?? 0); if ($n > 0) $add($pl($n, 'contract', 'contracts') . ' waiting on your signature.', $pl($n, 'contract', 'contracts') . ' to sign'); }
        if (function_exists('rvMay') && rvMay($me) && ($c = rvCountsHome()) !== null) {
            $lo = rvLowOnly($me); $n = $lo ? (int) $c['low'] : (int) $c['waiting'];
            if ($n > 0) $add($pl($n, $lo ? '1-3 star review' : 'review', $lo ? '1-3 star reviews' : 'reviews') . ' waiting for a reply.', $pl($n, 'review', 'reviews') . ' to reply to');
        }
    } catch (Throwable $e) { error_log('peak jv brief: ' . $e->getMessage()); }
    $L = array_slice($L, 0, 3);
    return ['ok' => true, 'lines' => $L, 'tag' => $L ? $T[0] : '', 'role' => $role];
}
/** the companies someone else made $me the owner of in the last BRIEF_GIVEN_DAYS days, from the end of the world's own log (ids) */
function briefGiven(string $w, string $me): array {
    $f = DATA_DIR . '/' . W($w)['log']; if (!is_file($f)) return [];
    $since = time() - BRIEF_GIVEN_DAYS * 86400; $ty = W($w)['T']['owner'];
    $h = @fopen($f, 'rb'); if (!$h) return [];
    $sz = (int) filesize($f); $take = min($sz, 600000); fseek($h, $sz - $take); $buf = (string) fread($h, $take); fclose($h);
    $o = []; $last = []; $people = array_map('strtolower', owners($w));   /* a person on the desk gave it (not the Peak email sender's own moves) */
    foreach (explode("\n", $buf) as $ln) {
        if (strpos($ln, '"' . $ty . '"') === false) continue;
        $r = json_decode($ln, true); if (!is_array($r) || ($r['t'] ?? '') !== $ty) continue;
        $last[(string) ($r['id'] ?? '')] = $r;   /* the newest owner row of each company decides */
    }
    foreach ($last as $id => $r) if ($id !== '' && (int) ($r['at'] ?? 0) >= $since && (string) ($r['owner'] ?? '') === $me && strcasecmp((string) ($r['by'] ?? ''), $me) !== 0 && in_array(strtolower((string) ($r['by'] ?? '')), $people, true)) $o[] = (string) $id;
    return $o;
}
/** "14:30" -> "2:30 pm" */
function briefTime(string $t): string {
    if (!preg_match('/^(\d{1,2}):(\d{2})/', $t, $m)) return '';
    $h = (int) $m[1]; return ($h % 12 ?: 12) . ':' . $m[2] . ($h < 12 ? ' am' : ' pm');
}
