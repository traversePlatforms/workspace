<?php
/* Close a sponsor by itself after the deposit (2026-12-08, Matthew: "build the automatic welcome and agreement after deposit").
   Matthew's order, never changed: the deposit pay link -> the deposit paid -> the WELCOME letter -> the AGREEMENT to sign -> (the sponsor
   signs, Tyler countersigns) -> the signed copy with the rest of the first payment and the autopay link (desk-contracts.php, as before).

   A switch per proposal (D['auto']): "Send the welcome and agreement by themselves once the deposit is in". On by default for a proposal made
   after this build (AC_SINCE) the moment its deposit link is made (desk-qbo.php qbTakeDeposit); proposals from before stay as they were
   (Active Nutrition, dabc14738db, was turned on by hand on Matthew's words). Admins, Brandon and the proposal's maker turn it on or off
   (dealauto); the agreement's details can be saved on the proposal ahead of time (dealctf: legal name, signer name and title, email, phone,
   billing email), and Send to sign by hand starts from them too.

   The run (acRun, php desk.php autoclose): for each proposal with the switch on, not signed: is the deposit in (a payment recorded, or the
   deposit invoice paid in QuickBooks: qbCheckPaid)? Then the welcome (ctDealPost, as the tap, the deal's own wnote included, as Peak
   Partnerships: PE_BY), and on a later pass, a minute or more after the welcome and never before it, the agreement to sign (ctSend, from the
   card and the saved details). Each goes once (the welcome's own guard; the agreement: none while one is out or signed). It stops instead,
   and tells Matthew (alertNew, once per reason), when: the signer's email is missing or not valid, a [placeholder] is still in the words,
   a contract for the proposal is already out or signed, the proposal was removed or its price waits for (or lost) Matthew's OK, desk emails
   are off, or online signing is not open to the proposal's maker. Every send and stop is in deals.log with via "automatic after deposit" and
   the rule's words; the proposal shows what went and when (D['auto']['sent'], ['stop']).
   When it runs: the 5-minute run (alertsFlush) starts it in the background every 15 minutes from 7 am to 7 pm Colorado time (acKick in
   desk-store.php), and at once whenever a deposit is recorded or seen paid on the desk.

   8 Dec 2026 (Matthew: "Allow jarvis to send me messages to my phone when im away and someone signs a contract or pays a deposit"): acNotice,
   a J.A.R.V.I.S. message in his main thread (pushed to his phone; J.A.R.V.I.S. has no "away" yet, so every time), once per event:
   a deposit paid or recorded, and a sponsor's signature on an agreement online. The alerts above go to Matthew only (Matthew 8 Dec: "It
   doesnt need to alert the card owner").
   13 Dec 2026: the new close (desk-closeflow.php, desk-contracts.php item 9) runs through acDeal too: a new-close proposal goes to cfDeal
   (the welcome once the in-person step is finished, the full agreement 30 minutes after it: acSteps); Classic is everything above, unchanged. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const AC_SINCE = 1796773000;   /* 8 Dec 2026, 4:36 pm Colorado time (this build): proposals made after it get the switch on with their deposit link */
const AC_VIA = 'automatic after deposit';
const AC_RULE = 'Matthew 8 Dec 2026: "build the automatic welcome and agreement after deposit"';
const AC_GAP = 60;   /* the agreement a minute or more after the welcome */
const AC_JV_MAIN = 'h202611181123486ccb';   /* Matthew's main J.A.R.V.I.S. thread */

function acOn(array $D): bool { return !empty($D['auto']['on']); }
/** a proposal made after this build (its first version) */
function acNew(array $D): bool { return (int) ($D['versions'][0]['at'] ?? $D['at'] ?? 0) >= AC_SINCE; }
/** the agreement's details for a proposal: the card's (as Send to sign), then what was saved on the proposal */
function acFields(array $D, array $R): array {
    $f = ctFromCard($R, ctAll());
    foreach ((array) ($D['ctf'] ?? []) as $k => $v) if (isset(CT_SP[$k]) && trim((string) $v) !== '') $f[$k] = (string) $v;
    return ctFieldsIn($f);
}
/** may this person change this proposal (8 Dec 2026: its maker, Matthew and Brandon; the admins) */
function acMay(array $D, string $me, string $role): bool {
    if (prAll($me, $role)) return true;
    return prMaker($D, $me) && prMakes($me, $role);
}
/** the switch (dealauto) */
function acSwitch(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
    if (!acMay($D, $me, $role)) return ['error' => 'Only who made this proposal, Matthew or Brandon changes that.', 'code' => 403];
    if (!empty($D['signed'])) return ['error' => 'It is signed already.', 'code' => 409];
    $on = !empty($b['on']);
    return dlLock(function () use ($did, $on, $me) {
        $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return ['error' => 'No such proposal.', 'code' => 404];
        $a = (array) ($all['deals'][$did]['auto'] ?? []); $a['on'] = $on; $a['by'] = $me; $a['at'] = time(); unset($a['stop']);
        if (defined('DESK_GO')) $a['go'] = ['words' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''];
        $all['deals'][$did]['auto'] = $a; if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'auto-switch', 'did' => $did, 'on' => $on, 'by' => $me] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : []));
        return ['ok' => true, 'on' => $on];
    });
}
/** the agreement's details saved on the proposal ahead of time (dealctf) */
function acFieldsSave(array $b, string $me, string $role): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
    if (!acMay($D, $me, $role)) return ['error' => 'Only who made this proposal, Matthew or Brandon changes that.', 'code' => 403];
    if (!empty($D['signed'])) return ['error' => 'It is signed already.', 'code' => 409];
    $in = is_array($b['fields'] ?? null) ? $b['fields'] : []; $f = ctFieldsIn($in); $keep = [];
    foreach (['legal_name', 'signer_name', 'signer_title', 'email', 'phone', 'billing_email', 'address'] as $k) if (trim($f[$k]) !== '') $keep[$k] = $f[$k];
    foreach (['email', 'billing_email'] as $k) if (isset($keep[$k]) && !filter_var($keep[$k], FILTER_VALIDATE_EMAIL)) return ['error' => ($k === 'email' ? 'The signer’s email' : 'The billing email') . ' does not look right.'];
    return dlLock(function () use ($did, $keep, $me) {
        $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return ['error' => 'No such proposal.', 'code' => 404];
        if ($keep) $all['deals'][$did]['ctf'] = $keep + ['by' => $me, 'at' => time()]; else unset($all['deals'][$did]['ctf']);
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'auto-fields', 'did' => $did, 'by' => $me, 'keys' => array_keys($keep)]);
        return ['ok' => true, 'fields' => $keep];
    });
}

/* ---- J.A.R.V.I.S. tells Matthew (his main thread, pushed to his phone) ---- */
function acJv(string $text): bool {
    $tool = (bkTest() ? (string) getenv('DESK_JV_TOOL') : '') ?: dirname(__DIR__, 3) . '/assistant-private/jvdesk.php';
    if (!is_file($tool)) return false;
    $p = @proc_open([deskPhp(), $tool, 'reply', AC_JV_MAIN, 'answered'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($p)) return false;
    fwrite($pipes[0], $text); fclose($pipes[0]); stream_get_contents($pipes[1]); fclose($pipes[1]); fclose($pipes[2]);
    return proc_close($p) === 0;
}
/** one message per event ($key), never twice; '' when it went (or went before), else why not */
function acNotice(string $key, string $text): bool {
    $go = dlLock(function () use ($key) { $j = dlJ('jv-notices.json', []); if (isset($j[$key])) return false; $j[$key] = time();
        if (count($j) > 400) { asort($j); $j = array_slice($j, -400, null, true); } dlW('jv-notices.json', $j); return true; });
    if (!$go) return false;
    $ok = false; try { $ok = acJv($text); } catch (Throwable $e) { error_log('peak jarvis notice: ' . $e->getMessage()); }
    dlLog(['t' => 'jv-notice', 'key' => $key, 'ok' => $ok]);
    return $ok;
}
/** a deposit is in (seen paid in QuickBooks, or recorded by hand): tell Matthew, and start the automatic close if it is on */
function acDepositIn(string $did, string $how = 'qbo', string $by = ''): void {
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return;
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0)); if (!$P) return;
    $new = function_exists('cfFlow') && cfFlow($D) === 'new';   /* 13 Dec 2026: in the new close the deposit is one of the three bubbles; the welcome waits for all three */
    $amt = (int) $P[0]['amount']; $tail = !$new && acOn($D) && empty($D['signed']) ? ' Welcome letter and agreement are going out by themselves.' : '';
    $text = $how === 'qbo' ? 'Peak: ' . $D['company'] . ' paid the ' . dlUsd($amt) . ' deposit.' . $tail
        : 'Peak: ' . ($by !== '' ? $by . ' recorded ' : '') . $D['company'] . ($by !== '' ? '’s ' : ' paid the ') . dlUsd($amt) . ' deposit' . ($by !== '' ? ' (' . (DL_HOW[(string) ($P[0]['how'] ?? '')] ?? 'other') . ')' : '') . '.' . $tail;
    acNotice('dep:' . $did, $text);
    if ($new) { if (empty($D['signed'])) cfMaybeFinish($did, $by !== '' ? $by : 'automatic'); return; }
    if (acOn($D) && empty($D['signed'])) acKick(true);
}
/** a sponsor signed an agreement online (final, or waiting on Peak's countersignature) */
function acSigned(string $cid): void {
    $c = ctAll()['c'][$cid] ?? null; if (!$c) return; $D = dlAll()[$c['did']] ?? null; if (!$D) return;
    $v = dlLast($D); foreach ($D['versions'] as $x) if ((int) $x['v'] === (int) $c['v']) $v = $x;
    $cs = ($c['state'] ?? '') === 'countersign' ? ' Waiting on ' . ctFirst((string) ($c['csWho']['name'] ?? 'Peak')) . '’s countersignature.' : '';
    acNotice('sign:' . $cid, 'Peak: ' . $c['company'] . ' signed their agreement (' . dlUsd((int) $v['totals']['total']) . ', ' . (int) $v['months'] . ' months).' . $cs);
}
/** 12 Dec 2026 (Matthew: "Just having jarvis alert me when the counter sign happens is good enough"): Peak's countersigner signed, so the
    agreement is final. Only from the countersign itself (ctCountersign), never when Peak's adopted signature makes it final at once. */
function acCountersigned(string $cid): void {
    $c = ctAll()['c'][$cid] ?? null; if (!$c || ($c['state'] ?? '') !== 'signed' || empty($c['counter']['name']) || !empty($c['counter']['auto'])) return;
    $to = trim((string) ($c['signed']['typed'] ?? ''));
    acNotice('cs:' . $cid, 'Peak: ' . $c['counter']['name'] . ' countersigned ' . $c['company'] . '’s agreement. It is final; the signed copy went to ' . ($to !== '' ? $to : 'the signer') . '.');
}

/* ---- the run ---- */
/** stop: kept on the proposal, in the log, and Matthew is told once per reason */
function acStop(array $D, string $why, string $step): string {
    $did = (string) $D['did'];
    dlLock(function () use ($did, $why, $step) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return;
        $s = $all['deals'][$did]['auto']['stop'] ?? null; if (is_array($s) && $s['why'] === $why) return;
        $all['deals'][$did]['auto']['stop'] = ['why' => $why, 'step' => $step, 'at' => ctNow()]; dlW('deals.json', $all);
        dlLog(['t' => 'auto-stop', 'did' => $did, 'step' => $step, 'why' => $why, 'via' => AC_VIA, 'rule' => AC_RULE]); });
    try { if (alReach(IN_OWNER)) alertNew('ac-stop:' . $did . ':' . substr(md5($why), 0, 10), 'inbox', 'Not sent by itself (' . ($step === 'welcome' ? 'welcome' : 'agreement') . '): ' . $D['company'] . ': ' . $why, './#card/sponsor/' . $D['id'], [IN_OWNER]); } catch (Throwable $e) { error_log('peak auto alert: ' . $e->getMessage()); }
    return 'stop';
}
function acSent(string $did, string $k, array $row): void {
    dlLock(function () use ($did, $k, $row) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return;
        $all['deals'][$did]['auto']['sent'][$k] = $row; unset($all['deals'][$did]['auto']['stop']); dlW('deals.json', $all); });
}
/** one proposal, one step at most: none | wait | welcome | agree | stop | done */
function acDeal(string $did, bool $qb): string {
    $D = dlAll()[$did] ?? null; if (!$D) return 'none';
    if (function_exists('cfFlow') && cfFlow($D) === 'new') return cfDeal($did, $qb);   /* 13 Dec 2026: the new close (desk-closeflow.php): the deposit alone sends nothing */
    if (!acOn($D)) return 'none';
    if (!empty($D['signed']) || !empty($D['auto']['sent']['agree'])) return 'done';
    $in = fn(array $D) => !empty($D['pay']['paid']) || array_sum(array_column((array) ($D['pays'] ?? []), 'amount')) > 0;
    if (!$in($D)) {
        if (!$qb || empty($D['dpay']['inv']) || !empty($D['dpay']['paid']) || empty(qbOut(false)['on'])) return 'wait';
        $x = qbCheckPaid($did, 'automatic', true); if (empty($x['paid'])) return 'wait';   /* qbCheckPaid tells Matthew (acDepositIn) */
        $D = dlAll()[$did] ?? null; if (!$D || !$in($D)) return 'wait';
    }
    if (!empty($D['off'])) return acStop($D, 'the proposal was removed', 'welcome');
    $R = recs('sponsor')[$D['id']] ?? null; if (!$R || !empty($R['off'])) return acStop($D, 'the company is off the desk', 'welcome');
    $a = dlLast($D)['appr'] ?? null;
    if ($a && $a['state'] === 'wait') return acStop($D, 'the price is below the floor and waits for Matthew’s OK', 'welcome');
    if ($a && $a['state'] === 'no') return acStop($D, 'Matthew declined this price', 'welcome');
    if (!dmConf()['on']) return acStop($D, 'desk emails are off', 'welcome');
    return acSteps($D, $R, $did, AC_GAP, 'classic', AC_VIA, AC_RULE, 'after the deposit');
}
/** the welcome, then (a $gap or more after it, never before it) the agreement to sign of template kind $kind; shared by Classic (after the
    deposit, a minute) and the new close (after the in-person step, 30 minutes; desk-closeflow.php cfDeal) */
function acSteps(array $D, array $R, string $did, int $gap, string $kind, string $via, string $rule, string $after): string {
    $f = acFields($D, $R);
    $close = dlClose($D, ctAll()['c']); $w = $close['steps'][1];
    if ($w['state'] !== 'done') {
        $to = filter_var($f['email'], FILTER_VALIDATE_EMAIL) ? $f['email'] : (string) dlEmailOf($D)['email'];
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return acStop($D, 'no valid email for the signer (save it on the proposal: Agreement details)', 'welcome');
        $name = strcasecmp($to, $f['email']) === 0 ? $f['signer_name'] : '';
        $pv = ctDealPost(['did' => $did, 'what' => 'welcome', 'to' => $to, 'name' => $name, 'preview' => 1], PE_BY);
        if (isset($pv['error'])) return acStop($D, (string) $pv['error'], 'welcome');
        if ($pv['hole'] !== '') return acStop($D, 'the welcome still has ' . $pv['hole'] . ' in it', 'welcome');
        if ($pv['can'] !== '') return acStop($D, 'the welcome can’t go to ' . $to . ': ' . $pv['can'], 'welcome');
        $x = ctDealPost(['did' => $did, 'what' => 'welcome', 'to' => $to, 'name' => $name], PE_BY);
        if (isset($x['error'])) return acStop($D, 'the welcome did not send: ' . $x['error'], 'welcome');
        if (!empty($x['dup'])) return 'wait';
        acSent($did, 'welcome', ['at' => ctNow(), 'to' => $to, 'state' => (string) ($x['state'] ?? '')]);
        dlLog(['t' => 'auto-welcome', 'did' => $did, 'to' => $to, 'state' => (string) ($x['state'] ?? ''), 'by' => PE_BY, 'via' => $via, 'rule' => $rule]);
        try { if (alReach(IN_OWNER)) alertNew('ac-welcome:' . $did, 'inbox', 'Welcome sent: ' . $D['company'] . ' (to ' . $to . '), by itself ' . $after, './#card/sponsor/' . $D['id'], [IN_OWNER]); } catch (Throwable $e) { error_log('peak auto alert: ' . $e->getMessage()); }
        return 'welcome';
    }
    /* the agreement: a minute or more after the welcome, never before it */
    if (ctNow() - (int) ($w['at'] ?? 0) < $gap) return 'wait';
    if (function_exists('ctDealHeld') && ctDealHeld($did)) return acStop($D, 'its agreement is on hold', 'agree');   /* 16 Dec 2026: On hold sends nothing */
    foreach (ctAll()['c'] as $c) if (($c['did'] ?? '') === $did && in_array(ctState($c), ['sent', 'countersign', 'signed'], true)) return acStop($D, 'a contract for this proposal is already ' . (ctState($c) === 'sent' ? 'out to sign' : 'signed'), 'agree');
    if (!filter_var($f['email'], FILTER_VALIDATE_EMAIL)) return acStop($D, 'the signer’s email is missing or not valid (save it on the proposal: Agreement details)', 'agree');
    $A = ctAll(); $conf = ctConf($A); $tpl = ctTpl($A, null, $kind); $v = dlLast($D);
    $why = ctBlock($tpl, $conf); if ($why !== '') return acStop($D, $why, 'agree');
    $gate = (string) ($D['auto']['by'] ?? '') !== '' && (string) $D['auto']['by'] !== 'default' ? (string) $D['auto']['by'] : (string) $D['by'];
    $g = ctGate($conf, $gate); if ($g !== '') return acStop($D, $g . ' (for ' . $gate . ')', 'agree');
    $txt = ctMerge((string) $tpl['text'], ctVals($D, $v, $f, $conf, ctNow())); $m = ctSendWords($D, $v, $f, 'x', ctNow());
    if (preg_match('/\[[^\]\n]{3,}\]/', $txt . "\n" . $m['subject'] . "\n" . $m['text'], $hm)) return acStop($D, 'the agreement still has ' . $hm[0] . ' in it', 'agree');
    $no = dmMayGet($R, $f['email']); if ($no !== '') return acStop($D, 'the agreement can’t go to ' . $f['email'] . ': ' . $no, 'agree');
    $x = ctSend(['did' => $did, 'v' => (int) $v['v'], 'fields' => $f], PE_BY, ['gateAs' => $gate, 'auto' => true, 'via' => $via, 'rule' => $rule]);
    if (isset($x['error'])) return acStop($D, 'the agreement did not send: ' . $x['error'], 'agree');
    acSent($did, 'agree', ['at' => ctNow(), 'to' => $f['email'], 'cid' => (string) $x['cid'], 'state' => (string) ($x['state'] ?? '')]);
    dlLog(['t' => 'auto-agreement', 'did' => $did, 'cid' => (string) $x['cid'], 'to' => $f['email'], 'by' => PE_BY, 'via' => $via, 'rule' => $rule]);
    try { if (alReach(IN_OWNER)) alertNew('ac-agree:' . $did, 'inbox', 'Agreement sent to sign: ' . $D['company'] . ' (to ' . $f['email'] . '), by itself after the welcome', './#card/sponsor/' . $D['id'], [IN_OWNER]); } catch (Throwable $e) { error_log('peak auto alert: ' . $e->getMessage()); }
    return 'agree';
}
/** every proposal with the switch on; a second pass after a welcome, once the gap has passed ($sleep seconds; 0 in the tests) */
function acRun(bool $qb = true, int $sleep = 75): array {
    $o = ['welcome' => 0, 'agree' => 0, 'stop' => 0, 'wait' => 0, 'done' => 0, 'errors' => 0];
    $lk = @fopen(DATA_DIR . '/autoclose-run.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return $o + ['busy' => 1];
    try {
        for ($pass = 0; $pass < 2; $pass++) {
            $sent = 0;
            foreach (dlAll() as $did => $D) {
                if (!empty($D['signed']) || (!acOn($D) && !(function_exists('cfFlow') && !empty($D['ip']) && empty($D['off']) && cfFlow($D) === 'new'))) continue;   /* 13 Dec: and the new close's proposals with an in-person step */
                try { $r = acDeal((string) $did, $qb && $pass === 0); } catch (Throwable $e) { $r = 'errors'; error_log('peak auto close: ' . $e->getMessage() . ' @' . $e->getLine()); dlLog(['t' => 'auto-error', 'did' => $did, 'err' => mb_substr($e->getMessage(), 0, 200)]); }
                if (isset($o[$r])) $o[$r]++; if ($r === 'welcome') $sent++;
            }
            if (!$sent || $sleep <= 0) break;
            sleep($sleep);
        }
        @file_put_contents(DATA_DIR . '/autoclose-run.json', json_encode(['at' => time()] + $o));
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    return $o;
}
