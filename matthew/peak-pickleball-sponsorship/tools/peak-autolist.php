<?php
/* Peak lead lists: bring in new emails from the Peak desk and keep sending, without a Start each time.
   Matthew, 14 Dec 2026: "Lets automate email to everyone that has an email that we havent contact yet."

   Runs on the server (copied to ~/jv-tools/peak-autolist.php), every hour at :45 from the VM timer peak-autolist.timer, so the sender's
   own run at :00 picks the new people up. Each run:
   1. works out the lists as the desk has them now (pmImport, read only) and stops if nobody new has an email;
   2. brings them in (pmImportSave, which pauses a running list that gains people, as it always has);
   3. starts again only the lists that THIS import paused, and only when Start's own checks pass (pmStartBlocks).
   A list paused for any other reason (Matthew's Pause, a bounce, a changed email) is left alone. The follow-up list is never touched.
   Every rule of the sender still holds: one email per company, the do-not-email list, owned and worked cards skipped, the 9-6 window,
   12 an hour, STOP and bounces. Off switch: touch peak-mail-data/autolist.off. Log: peak-mail-data/autolist.log. */
chdir(getenv('HOME') . '/www/traverseplatforms.com/public_html/outbox-092b0f/peak');
require 'lib.php';
const BY = 'J.A.R.V.I.S. auto-send (Matthew, 14 Dec)';
$log = function (string $s) { file_put_contents(pmData() . '/autolist.log', date('Y-m-d H:i') . ' ' . $s . "\n", FILE_APPEND); echo $s, "\n"; };
if (is_file(pmData() . '/autolist.off')) { $log('off (autolist.off is there): nothing done'); exit(0); }

$S = pmState(); $old = pmJ('lists.json', null); $new = pmImport($S['settings']);
if ($new['error'] !== '') { $log('desk not read: ' . $new['error']); exit(0); }
$adds = [];
foreach ($new['lists'] as $k => $L) {
    $was = []; foreach ((array) ($old['lists'][$k] ?? []) as $p) if ($p['hold'] === '') $was[$p['to']] = 1;
    $n = 0; foreach ($L as $p) if ($p['hold'] === '' && !isset($was[$p['to']])) $n++;
    if ($n) $adds[$k] = $n;
}
if (!$adds) { $log('nobody new'); exit(0); }

$running = []; foreach ($adds as $k => $n) if (($S['lists'][$k]['status'] ?? '') === 'running') $running[] = $k;
$d = pmImportSave(BY);
if (isset($d['error'])) { $log('import failed: ' . $d['error']); exit(0); }
/* 15 Dec 2026: the screen. Overnight 14-15 Dec research added addresses that should never get a sponsor email (a placeholder first.last@,
   a medical-records inbox, a job-applicant inbox, reservations desks). An address like these is held on the pick list (picks.json, "hold:"),
   which pmImport already honours, so it waits for a person instead of going out. */
$bad = '/^(first\.?last|firstname|first_last|fname)[._-]?|^(roi|records|medicalrecords|appassistance|careers?|jobs?|hr|recruit\w*|reservations?|booking|customer[._-]?(relations|service|care)|support|help|noreply|no-reply|rewards|ranchrewards|billing|accounts?payable|ap|invoices?|returns|orders?)@/i';
$S = pmState(); $picks = pmJ('picks.json', []); $held = [];
/* Matthew, 15 Dec: "we dont want any dispensaries." */
$noCo = '/dispensar|cannabis|marijuana|\bthc\b|\bcbd\b|\bweed\b|star buds|epic remedy|native roots|lightshade|terrapin care|green dragon|maggie\'?s farm|silver stem|euflora|the green solution/i';
/* Matthew, 15 Dec: "yes hold the national chains" (Claire filters mega chains out by hand; locally owned franchises such as Anytime Fitness,
   Barre3, Club Pilates, a local Ameriprise office and My Neighbor Felix keep sending) */
$natl = '/floor\s*&?\s*(and\s*)?decor|autonation|lazy dog|mimi\'?s cafe|chuy\'?s|fj(ä|a)llr(ä|a)ven|\bpnc\b|\bihop\b|cracker\s*barrel|olive garden|applebee|chili\'?s|walmart|denny\'?s|mcdonald|starbucks|home depot|lowe\'?s|target\b|costco|panera|chick-fil-a|buffalo wild wings|texas roadhouse|red robin|outback steakhouse|cheesecake factory|wells fargo|chase bank|bank of america|u\.?s\.? bank/i';
foreach (['sponsors', 'expo', PM_HOT] as $k) foreach (pmQueue($S, $k) as $p) if (!isset($picks[$p['org']])) {
    if (preg_match($noCo, (string) $p['company'])) { $picks[$p['org']] = 'hold: no dispensaries (Matthew, 15 Dec)'; $held[] = $p['company']; continue; }
    if (preg_match($natl, (string) $p['company'])) { $picks[$p['org']] = 'hold: national chain (Matthew, 15 Dec)'; $held[] = $p['company']; continue; }
    if (preg_match($bad, (string) $p['to'])) { $picks[$p['org']] = 'hold: ' . strtok((string) $p['to'], '@') . '@ inbox is not a decision-maker (auto-send screen, ' . date('j M') . ')'; $held[] = $p['company']; }
}
if ($held) { pmW('picks.json', $picks); pmImportSave(BY); $log('screen held ' . count($held) . ': ' . implode(', ', $held)); }
$parts = [];
foreach ($adds as $k => $n) {
    $msg = PM_LISTS[$k] . ' +' . $n;
    if (in_array($k, $running, true)) {
        $S2 = pmState(); $b = pmStartBlocks($S2, $k);
        if ($b) $msg .= ' (left paused: ' . implode(' ', $b) . ')';
        else { pmLog(['t' => 'start', 'l' => $k, 'by' => BY]); $msg .= ' (sending)'; }
    } else $msg .= ' (list was ' . ($S['lists'][$k]['status'] ?? '?') . ', left as it is)';
    $parts[] = $msg;
}
$log(implode('; ', $parts));
