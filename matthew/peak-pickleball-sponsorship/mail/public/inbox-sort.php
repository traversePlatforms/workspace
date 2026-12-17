<?php
declare(strict_types=1);
/* Matthew's own Inbox, sorted into folders by sender (2026-12-16: "emails from Tyler, Cammie, etc. should go somewhere").
   Outlook message rules are not possible (our Graph app has no MailboxSettings.ReadWrite), so the 5-minute read (`cron.php inbox`) does it
   itself, AFTER pmInboxRun has read and logged what it reads, so reply and bounce detection is unchanged.
   - Matthew's own mailbox Inbox (/v1.0/me) by the "folders" map. The Partnerships shared mailbox is touched ONLY by the second, narrow pass
     below (pmInboxSortShared, 17 Dec 2026): Matthew: "I gave Cai permission to use that email for Indeed so u can just folder those". It
     moves Indeed's emails (the "shared" map: indeed.com, indeedemail.com) into "Indeed (Cai)" under Partnerships' Inbox, after pmInboxRun has
     read the Inbox (so reply, bounce and STOP detection is untouched), and never a message from anyone the desk matched to a company (by
     address or domain), a bounce, an auto-reply or a calendar answer. Nothing deleted, read state unchanged.
   - Only moves: never a bounce, an auto-reply or a calendar answer; nothing is deleted, marked read or changed.
   - A message from someone Matthew has emailed from his own mailbox is left until the hourly read has looked at it (or it is 3 days old).
   - The sender -> folder maps are data: inbox-sort.json in the mail data folder ("folders" for Matthew's Inbox, "shared" for Partnerships'; edit
     by hand; first run writes the default; a file without "shared" uses the default shared map).
   - Kill switch (both passes): a file named inbox-sort.off in the mail data folder. Folder ids are kept in inbox-folders.json (Matthew's) and
     inbox-folders-shared.json (Partnerships') there; folders are looked up by name under the Inbox and created if missing.
   Logs counts only (run.log). */
require_once __DIR__ . '/lib.php';

function pmSortDefault(): array {
    return ['folders' => [
        'Tyler' => ['from' => ['tylersomogye@peakpickleball.us']],
        'Cammie' => ['from' => ['cammiewilson@peakpickleball.us']],
        'Nneka' => ['from' => ['nnekasmith@peakpickleball.us']],
        'Scott' => ['from' => ['scottwilson@peakpickleball.us']],
        'Bookkeeping' => ['from' => ['coach2consulting@gmail.com', 'operations@peakpickleball.us', 'quickbooks@notification.intuit.com']],
        'Peak team' => ['domains' => ['peakpickleball.us'], 'not' => ['partnerships@peakpickleball.us', 'matthewsharpe@peakpickleball.us']],
    ]];
}
function pmSortSharedDefault(): array { return ['Indeed (Cai)' => ['domains' => ['indeed.com', 'indeedemail.com']]]; }
/** the shared-mailbox map: inbox-sort.json "shared" (same shape as "folders"), else the Indeed default */
function pmSortSharedMap(): array {
    $j = pmJ('inbox-sort.json', null); $m = is_array($j) && is_array($j['shared'] ?? null) ? $j['shared'] : pmSortSharedDefault();
    return ['folders' => $m];
}
function pmSortMap(): array {
    $f = pmData() . '/inbox-sort.json'; $j = pmJ('inbox-sort.json', null);
    if (!is_array($j) || !is_array($j['folders'] ?? null)) { $j = pmSortDefault(); if (!is_file($f)) pmW('inbox-sort.json', $j); }
    return $j;
}
/** the folder name for a sender, or '' (first folder in the map that matches wins; never a Microsoft Exchange bounce sender) */
function pmSortFolder(string $from, array $map): string {
    $from = strtolower(trim($from)); if ($from === '' || !str_contains($from, '@')) return '';
    if (preg_match('/^(postmaster|mailer-daemon|mail-daemon|microsoftexchange[0-9a-f]*)@/', $from)) return '';
    $dom = substr($from, strrpos($from, '@') + 1);
    foreach ((array) ($map['folders'] ?? []) as $name => $r) {
        $name = trim((string) $name); if ($name === '' || !is_array($r)) continue;
        $not = array_map('strtolower', (array) ($r['not'] ?? [])); if (in_array($from, $not, true)) continue;
        if (in_array($from, array_map('strtolower', (array) ($r['from'] ?? [])), true)) return $name;
        if (in_array($dom, array_map('strtolower', (array) ($r['domains'] ?? [])), true)) return $name;
    }
    return '';
}
/** folder ids by name under Matthew's Inbox; makes the ones that are missing. [ids, error] */
function pmSortFolders(array $names, string $base = '/v1.0/me', string $cache = 'inbox-folders.json'): array {
    $ids = []; $path = $base . '/mailFolders/inbox/childFolders?$top=100&$select=id,displayName';
    for ($p = 0; $p < 5 && $path !== ''; $p++) {
        [$s, $j] = pmGraph('GET', $path);
        if ($s !== 200) return [[], 'could not list the Inbox folders (' . $s . ')'];
        foreach ((array) ($j['value'] ?? []) as $f) $ids[(string) ($f['displayName'] ?? '')] = (string) ($f['id'] ?? '');
        $next = (string) ($j['@odata.nextLink'] ?? '');
        $path = $next !== '' ? (string) preg_replace('#^https://graph\.microsoft\.com|^' . preg_quote(pmGraphBase(), '#') . '#', '', $next) : '';
    }
    foreach ($names as $n) {
        if (!empty($ids[$n])) continue;
        [$s, $j] = pmGraph('POST', $base . '/mailFolders/inbox/childFolders', ['displayName' => $n]);
        if (!in_array($s, [200, 201], true) || empty($j['id'])) return [$ids, 'could not make the folder ' . $n . ' (' . $s . ')'];
        $ids[$n] = (string) $j['id'];
    }
    $keep = []; foreach ($names as $n) $keep[$n] = $ids[$n]; pmW($cache, $keep);
    return [$ids, ''];
}
/** one pass: returns counts ['moved' => n, 'by' => [folder => n], 'kept' => n (left for the hourly read), 'error' => ''] */
function pmInboxSort(int $days = 3): array {
    $o = ['moved' => 0, 'by' => [], 'kept' => 0, 'seen' => 0, 'error' => ''];
    if (!pmReady() || !pmConn()['connected']) { $o['error'] = 'Microsoft is not connected'; return $o; }
    if (is_file(pmData() . '/inbox-sort.off')) { $o['error'] = 'off'; return $o; }
    $map = pmSortMap(); $days = max(1, min(90, $days)); $now = pmNow();
    $lk = @fopen(pmData() . '/scan.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) { $o['error'] = 'a mail read is going'; return $o; }
    try {
        $S = pmState(); $who = pmWho($S, 'me'); $sc = pmJ('scan.json', ['seen' => []]); $seen = (array) ($sc['seen'] ?? []);
        $iso = gmdate('Y-m-d\TH:i:s\Z', $now - $days * 86400); $todo = [];
        $path = '/v1.0/me/mailFolders/inbox/messages?$select=id,from,subject,receivedDateTime,internetMessageId&$filter=' . rawurlencode('receivedDateTime ge ' . $iso) . '&$orderby=' . rawurlencode('receivedDateTime desc') . '&$top=50';
        for ($p = 0; $p < 8 && $path !== ''; $p++) {
            [$s, $j] = pmGraph('GET', $path);
            if ($s !== 200) { $o['error'] = 'could not read the Inbox (' . $s . ')'; return $o; }
            foreach ((array) ($j['value'] ?? []) as $m) {
                $id = (string) ($m['id'] ?? ''); $from = strtolower((string) ($m['from']['emailAddress']['address'] ?? ''));
                if ($id === '' || pmIsNdr($m) || pmIsAuto($m) || pmIsCalReply($m)) continue;
                $f = pmSortFolder($from, $map); if ($f === '') continue;
                $at = (int) strtotime((string) ($m['receivedDateTime'] ?? '')) ?: $now;
                if (isset($who[$from]) && !isset($seen['m:' . $id]) && $at > $now - 3 * 86400) { $o['kept']++; continue; }   /* the hourly read has not looked yet */
                $todo[] = [$id, $f];
            }
            $next = (string) ($j['@odata.nextLink'] ?? '');
            $path = $next !== '' ? (string) preg_replace('#^https://graph\.microsoft\.com|^' . preg_quote(pmGraphBase(), '#') . '#', '', $next) : '';
        }
        if (!$todo) return $o;
        [$ids, $e] = pmSortFolders(array_keys((array) $map['folders']));
        if ($e !== '') { $o['error'] = $e; return $o; }
        foreach ($todo as [$id, $f]) {
            if (empty($ids[$f])) continue;
            [$s] = pmGraph('POST', '/v1.0/me/messages/' . rawurlencode($id) . '/move', ['destinationId' => $ids[$f]]);
            if (in_array($s, [200, 201], true)) { $o['moved']++; $o['by'][$f] = ($o['by'][$f] ?? 0) + 1; }
            elseif ($s === 429) { $o['error'] = 'Microsoft asked us to slow down'; break; }
            else $o['error'] = 'a move answered ' . $s;
        }
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return $o;
}
/** the run line for the 5-minute read ('' when nothing moved and nothing went wrong) */
function pmInboxSortLine(array $o): string {
    if ($o['error'] === 'off' || ($o['error'] === 'Microsoft is not connected') || ($o['error'] === 'a mail read is going')) return '';
    if ($o['moved'] === 0 && $o['error'] === '') return '';
    $by = []; foreach ($o['by'] as $k => $n) $by[] = $k . ' ' . $n;
    return 'sorted: ' . $o['moved'] . ' moved' . ($by ? ' (' . implode(', ', $by) . ')' : '') . ($o['error'] !== '' ? '; ' . $o['error'] : '');
}

/** 17 Dec 2026: the shared mailbox's own pass, run AFTER pmInboxRun. Only mapped senders (Indeed), only messages the desk's read has seen (or
    that are over a day old), never anyone the desk matched, never a bounce, auto-reply or calendar answer. Read state is not touched.
    Counts like pmInboxSort. $days: how far back to look (3 on the 5-minute read; up to 90 for a one-off backlog). */
function pmInboxSortShared(int $days = 3): array {
    $o = ['moved' => 0, 'by' => [], 'kept' => 0, 'seen' => 0, 'error' => ''];
    if (!pmReady() || !pmConn()['connected']) { $o['error'] = 'Microsoft is not connected'; return $o; }
    if (is_file(pmData() . '/inbox-sort.off')) { $o['error'] = 'off'; return $o; }
    $map = pmSortSharedMap(); if (!$map['folders']) return $o;
    $days = max(1, min(90, $days)); $now = pmNow(); $base = '/v1.0/users/' . rawurlencode(PM_SHARED);
    $lk = @fopen(pmData() . '/scan.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) { $o['error'] = 'a mail read is going'; return $o; }
    try {
        $S = pmState(); $who = pmWho($S, 'shared'); $sc = pmJ('scan.json', ['seen' => []]); $seen = (array) ($sc['seen'] ?? []);
        $iso = gmdate('Y-m-d\TH:i:s\Z', $now - $days * 86400); $todo = [];
        $path = $base . '/mailFolders/inbox/messages?$select=id,from,subject,receivedDateTime,internetMessageId&$filter=' . rawurlencode('receivedDateTime ge ' . $iso) . '&$orderby=' . rawurlencode('receivedDateTime desc') . '&$top=50';
        for ($p = 0; $p < 20 && $path !== ''; $p++) {
            [$s, $j] = pmGraph('GET', $path);
            if ($s !== 200) { $o['error'] = 'could not read the Partnerships Inbox (' . $s . ')'; return $o; }
            foreach ((array) ($j['value'] ?? []) as $m) {
                $id = (string) ($m['id'] ?? ''); $from = strtolower((string) ($m['from']['emailAddress']['address'] ?? ''));
                if ($id === '' || pmIsNdr($m) || pmIsAuto($m) || pmIsCalReply($m)) continue;
                $f = pmSortFolder($from, $map); if ($f === '') continue;
                if (isset($who[$from]) || pmWhoByDomain($who, $from) !== null) continue;   /* the desk matched it to a company: stays */
                $at = (int) strtotime((string) ($m['receivedDateTime'] ?? '')) ?: $now;
                if (!isset($seen['p:' . $id]) && $at > $now - 86400) { $o['kept']++; continue; }   /* the desk's read has not looked yet */
                $todo[] = [$id, $f];
            }
            $next = (string) ($j['@odata.nextLink'] ?? '');
            $path = $next !== '' ? (string) preg_replace('#^https://graph\.microsoft\.com|^' . preg_quote(pmGraphBase(), '#') . '#', '', $next) : '';
        }
        if (!$todo) return $o;
        [$ids, $e] = pmSortFolders(array_keys($map['folders']), $base, 'inbox-folders-shared.json');
        if ($e !== '') { $o['error'] = $e; return $o; }
        foreach ($todo as [$id, $f]) {
            if (empty($ids[$f])) continue;
            [$s] = pmGraph('POST', $base . '/messages/' . rawurlencode($id) . '/move', ['destinationId' => $ids[$f]]);
            if (in_array($s, [200, 201], true)) { $o['moved']++; $o['by'][$f] = ($o['by'][$f] ?? 0) + 1; }
            elseif ($s === 429) { $o['error'] = 'Microsoft asked us to slow down'; break; }
            else $o['error'] = 'a move answered ' . $s;
        }
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return $o;
}
