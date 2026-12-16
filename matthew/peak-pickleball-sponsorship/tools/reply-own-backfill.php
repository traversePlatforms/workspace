<?php
/* Replies to Matthew's email become his (16 Dec 2026, Matthew: "Make sure that any company that responds to my email gets moved off the to
   contact list and becomes one of my leads. I dont want the same thing that happened with the raceway to happen with everything else.";
   "automatic replies should still come to my lead section"). The one-time catch-up for what came in before the fix (since 1 Nov):
     1. every card with a reply or an automatic reply touch from the Peak email sender (by "Peak email") that answers Matthew's email
        (the desk's own test, deskMailHis / inMailPrivate; a reply logged with no email kept is a blast reply);
     2. emails in Matthew's own mailbox (Inbox and Junk, read only) from someone at a company he emailed from it, by address or domain,
        that the sender never logged (the raceway in his mailbox): these are put on the card (deskReplied / deskAutoReplied, which do the
        rest). Free mail domains never match.
   Nothing is sent and nothing in either mailbox changes (GET only). Bounces are never answers. A card a seller owns is listed, never taken.
   Run on the server (copied to ~/jv-tools/), from the Peak sender's folder:
     php reply-own-backfill.php           dry run: the list, nothing written
     php reply-own-backfill.php --apply   writes: owner Matthew Sharpe (by "Peak email", as the sender does), the next step for an automatic
                                          reply, and the missed emails on their cards */
chdir(getenv('HOME') . '/www/traverseplatforms.com/public_html/outbox-092b0f/peak');
require 'lib.php';
$APPLY = in_array('--apply', $argv, true);
$SINCE = strtotime('2026-11-01 00:00');
if (pmDeskLoad() !== '') { echo 'desk not loaded: ', pmDeskLoad(), "\n"; exit(1); }
foreach (['deskMailHis', 'deskAutoMail', 'deskRepliedOf', 'deskAutoKind', 'deskBackDate', 'deskNextWorkday'] as $fn) if (!function_exists($fn)) { echo "the desk code is older than the fix ($fn)\n"; exit(1); }
$out = ['take' => [], 'mine' => [], 'seller' => [], 'notHis' => [], 'missed' => []];
$line = fn(string $w, array $R, string $what) => sprintf('%-7s %-11s %-34s owner=%-22s stage=%-9s %s', $w, $R['id'], mb_substr((string) $R['name'], 0, 34), (string) ($R['owner'] ?: '-'), (string) $R['stage'], $what);

/* the next step for an automatic reply (only when there is none, or the one there is the sender's own "They replied" step) */
$nextAuto = function (string $w, string $id, array $last) {
    withLock(function () use ($w, $id, $last) {
        sync($w, true); $R = recs($w)[$id]; $now = time();
        if (!empty($R['off']) || in_array($R['stage'], W($w)['done'], true) || (string) ($R['owner'] ?? '') !== IN_OWNER) return;
        if (!empty($R['next']['date']) && (string) ($R['next']['by'] ?? '') !== PM_BY) return;
        $m = (array) ($last['m'] ?? []); $kind = deskAutoKind($m); $when = (int) $last['t']['when'];
        $back = $kind === 'ooo' ? deskBackDate((string) ($m['subject'] ?? '') . "\n" . (string) ($m['text'] ?? ''), $when) : null;
        $n = $kind === 'dead' ? ['date' => date('Y-m-d', $now), 'what' => 'Their mailbox is no longer monitored: find another contact']
            : ($back ? ['date' => max(date('Y-m-d', $now), deskNextWorkday($back)), 'what' => 'Back in office ' . date('M j', (int) strtotime($back)) . ': email them again']
            : ['date' => date('Y-m-d', max($now, $when + 7 * 86400)), 'what' => 'Automatic reply, no date given: email them again']);
        if (($R['next']['date'] ?? '') === $n['date'] && ($R['next']['what'] ?? '') === $n['what']) return;
        commit($w, [rowNext($w, $id, $n, PM_BY, $now)]);
    });
};

/* 2 first (it adds touches that 1 then sees): Matthew's own mailbox */
$S = pmState(); $who = pmWho($S, 'me'); $logged = [];
foreach (pmRows() as $r) if (is_array($r['mail'] ?? null) && !empty($r['mail']['mid'])) $logged[(string) $r['mail']['mid']] = 1;
$box = ['base' => '/v1.0/me', 'addr' => strtolower((string) (pmJ('ms.json', [])['email'] ?? '')), 'shared' => false, 'name' => 'Matthew\'s mailbox', 'kind' => 'me'];
foreach (['inbox', 'junkemail'] as $folder) {
    $path = '/v1.0/me/mailFolders/' . $folder . '/messages?$select=id,from,subject,receivedDateTime,bodyPreview,internetMessageId,hasAttachments&$filter=' . rawurlencode('receivedDateTime ge ' . gmdate('Y-m-d\TH:i:s\Z', $SINCE)) . '&$orderby=' . rawurlencode('receivedDateTime desc') . '&$top=50';
    for ($page = 0; $page < 40 && $path !== ''; $page++) {
        [$s, $j] = pmGraph('GET', $path);
        if ($s !== 200) { echo "could not read $folder ($s)\n"; break; }
        foreach ((array) ($j['value'] ?? []) as $m) {
            $id = (string) ($m['id'] ?? ''); if ($id === '' || isset($logged[$id]) || pmIsNdr($m) || pmIsCalReply($m)) continue;
            $from = strtolower((string) ($m['from']['emailAddress']['address'] ?? ''));
            $x = $who[$from] ?? pmWhoByDomain($who, $from); if (!$x) continue;
            $at = (int) strtotime((string) ($m['receivedDateTime'] ?? '')); if ($at <= (int) ($x['last'] ?? 0)) continue;   /* only after we emailed them */
            $full = pmMailFull($box, $id, $m);
            $mail = ['from' => $from, 'name' => pmClean($m['from']['emailAddress']['name'] ?? '', 80), 'subject' => pmClean($m['subject'] ?? '', 160), 'at' => $at, 'text' => $full['text'], 'files' => $full['files'],
                'mid' => $id, 'mb' => $box['addr'], 'imid' => $full['imid'] ?: (string) ($m['internetMessageId'] ?? ''), 'mine' => 1];
            $auto = pmIsAuto($m, (string) $full['text']); $w = pmWorld($x); $org = (string) $x['org'];
            $R = (pmDeskRecs($w, true) ?? [])[$org] ?? null; if (!$R) continue;
            $out['missed'][] = $line($w, $R, ($auto ? 'AUTO ' : 'REPLY ') . $from . ' "' . mb_substr((string) $mail['subject'], 0, 60) . '" ' . date('M j', $at) . ($folder === 'junkemail' ? ' (Junk)' : ''));
            if ($APPLY) {
                $ref = ($auto ? 'auto:' : 'reply:') . substr(sha1($id), 0, 16);
                $who1 = (string) ($mail['name'] !== '' ? $mail['name'] : $from);
                $r = $auto ? deskAutoReplied($w, $org, $who1, $mail + ['auto' => 1], PM_BY, $ref) : deskReplied($w, $org, $who1, '“' . $mail['subject'] . '” (in Matthew\'s mailbox)', PM_BY, $ref, pmIsStop((string) $full['text']), $mail);
                pmLog(['t' => $auto ? 'auto' : 'reply', 'to' => $from, 'who' => $who1, 'l' => (string) ($x['list'] ?? ''), 'at' => $at, 'mail' => $mail, 'w' => $w, 'org' => $org, 'dref' => $ref, 'backfill' => 1]);
                pmLog(['t' => 'desk', 'ref' => $ref, 'ok' => !empty($r['ok']), 'final' => true, 'why' => 'reply backfill 16 Dec']);
            }
        }
        $next = (string) ($j['@odata.nextLink'] ?? '');
        $path = $next !== '' ? (string) preg_replace('#^https://graph\.microsoft\.com#', '', $next) : '';
    }
}

/* 1. the cards */
foreach (['sponsor', 'expo'] as $w) foreach ((array) pmDeskRecs($w, true) as $id => $R) {
    $his = false; $auto = false; $what = '';
    foreach ((array) ($R['touches'] ?? []) as $t) {
        if (!in_array($t['out'] ?? '', ['replied', 'auto'], true) || (string) ($t['by'] ?? '') !== PM_BY || (int) ($t['when'] ?? 0) < $SINCE) continue;
        $m = is_array($t['mail'] ?? null) ? $t['mail'] : null;
        $h = $m ? (inMailPrivate($m) || deskMailHis($w, (string) $id, $m)) : ($t['out'] === 'replied');
        if (!$h) { if ($what === '') $what = 'answers someone else\'s email: ' . ($m['from'] ?? '') . ' ' . date('M j', (int) $t['when']); continue; }
        $his = true; $a = $t['out'] === 'auto' || ($m && deskAutoMail($m));
        $what = ($a ? 'AUTO ' : 'REPLY ') . ($m['from'] ?? 'their reply (no email kept)') . ' "' . mb_substr((string) ($m['subject'] ?? ''), 0, 60) . '" ' . date('M j', (int) $t['when']);
        $auto = $a; $last = ['t' => $t, 'm' => $m];
    }
    if ($what === '') continue;
    $own = (string) ($R['owner'] ?? '');
    if (!$his) { $out['notHis'][] = $line($w, $R, $what); continue; }
    if ($own === IN_OWNER) { $out['mine'][] = $line($w, $R, $what); if ($APPLY && $auto) $nextAuto($w, (string) $id, $last); continue; }
    if (!ownerOpen($own)) { $out['seller'][] = $line($w, $R, $what); continue; }
    $out['take'][] = $line($w, $R, $what) . (!empty($R['off']) ? ' (removed)' : '');
    if ($APPLY) {
        withLock(function () use ($w, $id) { sync($w, true); $R = recs($w)[$id]; if (!ownerOpen((string) $R['owner'])) return; commit($w, [rowOwner($w, (string) $id, IN_OWNER, PM_BY, time())]); });
        if ($auto) $nextAuto($w, (string) $id, $last);
    }
}
foreach (['missed' => 'In Matthew\'s mailbox, never logged (put on the card' . ($APPLY ? ')' : ' with --apply)'), 'take' => 'Made Matthew\'s' . ($APPLY ? '' : ' (with --apply)'), 'mine' => 'Already Matthew\'s', 'seller' => 'A seller owns it (left as it is; listed for Matthew)', 'notHis' => 'Answers a seller\'s or the team\'s email (not his)'] as $k => $h) {
    echo "== $h: ", count($out[$k]), "\n"; foreach ($out[$k] as $l) echo '  ', $l, "\n";
}
