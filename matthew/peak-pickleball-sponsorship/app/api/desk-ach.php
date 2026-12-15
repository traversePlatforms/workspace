<?php
/* ACH autopay: every payment after the deposit pulled from the sponsor's bank automatically (2026-12-07, Matthew: "I want everything to be
   automated so if we need to do a bigger build to make that happen lets go ahead and do that"; Nathan, Peak's bookkeeper: "we would like
   invoices input, not one-time payment links ... one screen to see everything").

   What Intuit allows (checked 7 Dec 2026 in Intuit's own docs; the build report has the links):
   - The sponsor types their bank details into Peak's autopay page (api/autopay.php, public at /peak-autopay/). The page's own script sends
     them straight to Intuit's token endpoint (POST /quickbooks/v4/payments/tokens, no Peak key needed); only Intuit's one-time token comes
     to this server. Here the token becomes a bank account on file for the sponsor's QuickBooks customer (POST /quickbooks/v4/customers/<id>/
     bank-accounts/createFromToken). The desk keeps only Intuit's id for it and the last 4 digits Intuit shows; never the numbers.
   - On each due day the run (php desk.php achrun, daily) makes the QuickBooks invoice (ACH only) and debits the bank on file by eCheck
     (POST /quickbooks/v4/payments/echecks, bankAccountOnFile, paymentMode CCD for a business account, WEB for a personal one, the
     authorizer's IP as context.deviceInfo.ipAddress, Intuit's intuit_tid kept on every one; a Request-Id per deal, payment and try, so a call repeated
     after a dropped connection never debits twice). An eCheck starts PENDING; once Intuit says SUCCEEDED the run records the QuickBooks
     payment against that invoice (CreditCardPayment.CreditChargeResponse.CCTransId = the eCheck id, ProcessPayment, TxnSource IntuitPayment,
     Intuit's way to link a Payments API transaction to its sale and the deposit), so Nathan sees the invoice and its payment together.
   - DECLINED (a return: NSF, closed account ...): the seller and Matthew get an alert; it is tried ONCE more, 3 days later; a second
     return (or a void) pauses autopay for that sponsor and alerts again. Nothing is ever retried a third time.
   - REFUSED by Intuit when it is sent (14 Dec 2026, Zenith: DECLINED in the same answer, or a 4xx): that is Intuit's own check, not the
     bank, so it is never tried again (a second refused try counts against Peak's merchant account). Autopay pauses for that sponsor at
     once and Matthew is told to call QuickBooks Payments support with the eCheck id and Intuit's trace id.
   - A sponsor on autopay never also gets QuickBooks' repeating invoice from Take payment (no double billing): qbTakePay leaves it out, and
     one made before autopay was set up is deleted in QuickBooks; until it is gone the run pulls nothing for that sponsor.
   Needs the Payments scope (com.intuit.quickbooks.payment) on the QuickBooks connection: qbo-app.json "payments": true asks for it on the
   next connect link (Nathan approves it), and qbo.json keeps the scopes Intuit was asked for.

   The master switch (deals/ach-switch.json, default OFF): only Matthew's own login turns it on (More, Proposals), never through
   php desk.php as. Production QuickBooks: the autopay page is closed and nothing is pulled while it is off. The sandbox (Intuit's test
   company) works without it, for testing.
   Kept on the deal (deals.json, 0600): ach = {on, cust, bank (Intuit's id), last4, acct, auth {name, title, email, at, ip, device, ua, v,
   words, th}, plan [{k, due, amount, inv?, skip?}], pulls {k: {state, inv, doc, amount, tries, echeck, status, retryOn, qpay, ...}}, paused?,
   stop?, prev?}. Every step is a line in deals.log (no bank data: Intuit's ids, amounts, states).

   12 Dec 2026 (Matthew: "fix the three bugs", from a code review):
   1. Set up again: after a cancel (an admin's Stop, or Change terms) the sponsor's link offers the form again (achRedo). The earlier setup is
      kept whole in ach.prev (its authorization and every pull), never overwritten. Before any pull, every setup's history is checked: a
      payment already paid, processing or paid another way under ANY setup (a series payment by its contract month, any other by its due
      day) is never pulled again (achDoneBefore), and the new plan marks it skipped. Not while an earlier eCheck is still processing.
   2. No catch-up pulls: a payment is pulled only on or after the day autopay was set up (for a monthly series also the day the series was
      authorized and the day the Operational Start Date was set), and within ACH_LATE_DAYS of its date. Anything earlier is marked owed
      (state 'owed', achOwedMark): the desk shows it for a person to collect, the seller and Matthew are told, and it is never pulled. A run
      sends at most one eCheck per sponsor.
   3. Config: the daily run tells Matthew loudly (J.A.R.V.I.S., his phone, and a desk alert), once a day, when autopay can't run because of
      the settings (achConfigProblem) or a sponsor is paused; tools/qbo-keys.sh merges the keys instead of replacing qbo-app.json. */
/* 14 Dec 2026 (Matthew: "yes do all three", after Zenith's first pull was declined by Intuit and QuickBooks Payments support could not help):
   autopay moves to QuickBooks' own route (desk-qbo.php: QuickBooks emails the invoices, the sponsor ticks Set up autopay on the first one and
   QuickBooks pays each later one). The desk's own API eCheck pulls are OFF behind deals/ach-api.json {"on": false} (the default when the
   file is missing), set from the server only (php desk.php achapi on|off). While it is off: nothing is ever sent to Intuit's eCheck API for
   anyone (achLive() is false, and achPull refuses on its own as well), the autopay page shows the QuickBooks words instead of the bank form,
   no new sponsor is offered it, the signed copy and the other emails tell sponsors about QuickBooks' autopay, and the daily config alert is
   quiet. eChecks already sent are still only read (GET), so money already moving is recorded. Every record (authorizations, pulls, pauses:
   Zenith stays paused) is kept as it is. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

/** the desk's own API eCheck pulls (14 Dec 2026): off unless deals/ach-api.json says {"on": true} */
function achApiOn(): bool { $j = dlJ('ach-api.json', []); return is_array($j) && ($j['on'] ?? false) === true; }
function achApiSet(bool $on, string $me): array {
    $a = ['on' => $on, 'by' => $me, 'at' => time()]; if (!dlW('ach-api.json', $a)) return ['error' => 'Not saved.', 'code' => 500];
    dlLog(['t' => 'ach-api', 'on' => $on, 'by' => $me]); return ['ok' => true, 'api' => $a];
}

const ACH_SCOPE = 'com.intuit.quickbooks.payment';
const ACH_AUTH_V = 'ach-2026-12-07';
const ACH_RETRY_DAYS = 3;          /* a returned debit is tried once more, this many days later */
const ACH_BASE = 'https://links.peakpickleball.us/autopay/';   /* 13 Dec 2026: on Peak's own name (Matthew: the ACH links went to traverseplatforms); the old https://traverseplatforms.com/peak-autopay/ still works */
const ACH_CANCEL_EMAIL = 'partnerships@peakpickleball.us';
const ACH_LATE_DAYS = 10;          /* 12 Dec 2026: a payment not taken within this many days of its date is owed, never pulled late */
const ACH_DONE = ['paid', 'sent', 'skip'];   /* a pull in one of these: the money is in, on its way, or was paid another way */

function achNow(): int { $e = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_NOW') : ''; return ctype_digit($e) ? (int) $e : time(); }
function achToday(): string { return date('Y-m-d', achNow()); }
function achBase(): string { $e = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_AUTOPAY_BASE') : ''; return $e !== '' ? $e : ACH_BASE; }
/** the master switch: {on, by, at} */
function achSwitch(): array { $j = dlJ('ach-switch.json', []); return ['on' => !empty($j['on']), 'by' => (string) ($j['by'] ?? ''), 'at' => (int) ($j['at'] ?? 0)]; }
function achSwitchSet(bool $on, string $me): array {
    $a = ['on' => $on, 'by' => $me, 'at' => time()]; if (!dlW('ach-switch.json', $a)) return ['error' => 'Not saved.', 'code' => 500];
    dlLog(['t' => 'ach-switch', 'on' => $on, 'by' => $me]); return ['ok' => true, 'ach' => $a];
}
/** the connection asked Intuit for the Payments scope */
function achScope(): bool { $s = qbState(); return !empty($s['tok']) && !empty($s['realm']) && in_array(ACH_SCOPE, (array) ($s['scopes'] ?? []), true); }
function achEnv(): string { return (string) (qbState()['env'] ?? '') === 'production' ? 'production' : 'sandbox'; }
/** Intuit's rule for apps that take payments ("Must include a ReCAPTCHA system", Learn about basic compliance and data standards): the
    autopay page carries Google reCAPTCHA when qbo-app.json has recaptcha_site and recaptcha_secret; production refuses autopay without them */
function achCaptcha(): ?array { $j = dlJ('qbo-app.json', []); $s = (string) ($j['recaptcha_site'] ?? ''); $k = (string) ($j['recaptcha_secret'] ?? ''); return $s !== '' && $k !== '' ? ['site' => $s, 'secret' => $k] : null; }
function achCaptchaOk(string $resp, string $ip): bool {
    $c = achCaptcha(); if (!$c) return achEnv() === 'sandbox'; if ($resp === '' || strlen($resp) > 4000) return false;
    $m = qbMock(); [$st, $j] = qbHttp('POST', ($m !== '' ? $m : 'https://www.google.com') . '/recaptcha/api/siteverify', ['Content-Type: application/x-www-form-urlencoded', 'Accept: application/json'], http_build_query(['secret' => $c['secret'], 'response' => $resp, 'remoteip' => $ip]));
    return $st === 200 && !empty($j['success']);
}
/** autopay can be set up and pulled: connected with the Payments scope, and the switch on (the sandbox needs no switch); production also needs reCAPTCHA */
function achLive(): bool { return achApiOn() && achScope() && (achEnv() === 'sandbox' || (achSwitch()['on'] && achCaptcha() !== null)); }
/** the reason it isn't, in words for the desk */
function achWhyNot(): string {
    if (!achApiOn()) return 'The desk’s own ACH pulls are off (14 Dec): sponsors pay QuickBooks’ invoices and tick Set up autopay on the first one.';
    if (empty(qbOut(false)['on'])) return 'QuickBooks isn’t connected.';
    if (!achScope()) return 'The QuickBooks connection doesn’t have Payments yet (Nathan approves a new connect link once Intuit adds Payments to the app).';
    if (!achSwitch()['on'] && achEnv() !== 'sandbox') return 'Automatic ACH pulls are off (Matthew’s switch, More, Proposals).';
    if (achEnv() !== 'sandbox' && !achCaptcha()) return 'The autopay page has no reCAPTCHA keys yet (Intuit requires them on payment pages).';
    return '';
}

/* ---- Intuit's Payments API ---- */
function achApiBase(): string { $m = qbMock(); return $m !== '' ? $m : (achEnv() === 'production' ? 'https://api.intuit.com' : 'https://sandbox.api.intuit.com'); }
/** where the sponsor's browser sends the bank details (no key: Intuit's tokenization) */
function achTokenUrl(): string { return achApiBase() . '/quickbooks/v4/payments/tokens'; }
/** one Payments API call: ['s', 'j'] or ['error', 's'] (a Request-Id on every call; the same id again returns the first answer) */
function achApi(string $method, string $path, ?array $body, string $rid): array {
    $A = qbAccess(); if (isset($A['error'])) return $A;
    for ($try = 0; $try < 2; $try++) {
        [$st, $j] = qbHttp($method, achApiBase() . $path, ['Authorization: Bearer ' . $A['a'], 'Accept: application/json', 'Content-Type: application/json', 'Request-Id: ' . substr($rid, 0, 50)], $body === null ? null : (string) json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        if ($st === 401 && $try === 0) { $A = qbAccess(true); if (isset($A['error'])) return $A; continue; }
        if ($st === 0) { qbErrLog('payments ' . $method . ' ' . preg_replace('#/(customers|echecks|bank-accounts)/[^/]+#', '/$1/…', $path), 0, 'no answer'); return ['error' => 'Intuit did not answer just now.', 's' => 0]; }
        if ($st >= 400) { $e = $j['errors'][0] ?? []; $msg = trim((string) ($e['message'] ?? 'error') . '. ' . (string) ($e['detail'] ?? '')); qbErrLog('payments ' . $method . ' ' . preg_replace('#/(customers|echecks|bank-accounts)/[^/]+#', '/$1/…', $path), $st, $msg, (string) ($e['code'] ?? ''));
            return ['error' => 'Intuit said: ' . mb_substr($msg, 0, 200), 's' => $st, 'qcode' => (string) ($e['code'] ?? '')]; }
        return ['s' => $st, 'j' => is_array($j) ? $j : []];
    }
    return ['error' => 'Intuit refused the sign-in.', 's' => 401];
}
function achRid(string ...$p): string { return substr(hash('sha256', 'peak-ach|' . implode('|', $p) . '|' . bin2hex(substr(dlKey(), 0, 4))), 0, 40); }

/* ---- the plan: what autopay pulls, and when ---- */
/** the deal's link to the autopay page */
function achTok(array $D): string { return substr(hash_hmac('sha256', 'ach|' . $D['did'] . '|' . (int) ($D['signed']['at'] ?? 0), dlKey()), 0, 32); }
function achUrl(array $D): string { return achBase() . '?d=' . $D['did'] . '&token=' . achTok($D); }
function achOpen(string $did, string $tok): ?array {
    if (!preg_match('/^d[0-9a-f]{10}$/', $did) || !preg_match('/^[0-9a-f]{32}$/', $tok)) return null;
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off']) || empty($D['signed'])) return null;
    return hash_equals(achTok($D), $tok) ? $D : null;
}
/** the day the 28-day payments count from: the first payment's day (the deposit), else $from */
function achDay0(array $D, string $from): string {
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0 && ($p['how'] ?? '') !== 'ach'));
    return $P ? dlPayDay($P[0]) : $from;
}
/** every payment after the deposit, with its due day (as the agreement says: every 28 days from the deposit's day; quarterly on the 1st;
    a single balance on its day), and the rest of the first payment if it is still owed (due the day autopay is set up) */
function achPlan(array $D, string $today): array {
    $v = dlCloseVer($D); $first = (int) $v['totals']['first']; $rest = array_slice((array) $v['schedule'], 1);
    $paid = array_sum(array_map(fn($p) => (int) ($p['amount'] ?? 0), (array) ($D['pays'] ?? [])));
    $out = []; $owed0 = max(0, $first - $paid);
    if ($owed0 > 0) { $x = ['k' => 0, 'due' => $today, 'amount' => $owed0, 'what' => ($cu = dlCustom($D)) ? 'the ' . dlCustomFee($cu) : 'the rest of the first payment'];   /* 11 Dec 2026: an agreement of its own names its one payment */
        if (!empty($D['pay']['inv']) && empty($D['pay']['paid']) && (int) ($D['pay']['amount'] ?? 0) === $owed0) $x['inv'] = (string) $D['pay']['inv'];
        $out[] = $x; }
    $extra = max(0, $paid - $first); $d0 = achDay0($D, $today); $n = count($rest);
    foreach ($rest as $i => $p) {
        $due = ($v['plan'] !== 'quarterly' && $n > 1) ? date('Y-m-d', (int) strtotime($d0 . ' +' . (28 * ($i + 1)) . ' days')) : (string) $p['date'];
        $x = ['k' => $i + 1, 'due' => $due, 'amount' => (int) $p['amount'], 'what' => 'payment ' . ($i + 1) . ' of ' . $n];
        if ($n === 1 && ($D['pay']['rest']['kind'] ?? '') === 'invoice' && !empty($D['pay']['rest']['inv'])) $x['inv'] = (string) $D['pay']['rest']['inv'];
        if ($extra >= $x['amount']) { $x['skip'] = 'paid before autopay'; $extra -= $x['amount']; }
        $out[] = $x;
    }
    foreach (achSeries($D) as $x) $out[] = $x;   /* 11 Dec 2026, late: an agreement of its own's monthly series, once its start date is set */
    /* 12 Dec 2026 (bug fix 1 and 2): a payment an earlier setup already took is skipped; one whose day is before today is owed (collected by a
       person, never pulled); an earlier setup's open QuickBooks invoice for the same payment is used again (no second invoice) */
    foreach ($out as $i => $x) {
        if (!empty($x['skip'])) continue;
        if (achDoneBefore($D, $x, null) !== '') { $out[$i]['skip'] = 'paid under an earlier autopay setup'; continue; }
        if ((int) $x['k'] > 0 && (string) $x['due'] < $today) $out[$i]['owed'] = 'due before autopay was set up';
        if (empty($x['inv']) && ($pi = achPrevInv($D, $x)) !== null) { $out[$i]['inv'] = $pi['inv']; if ($pi['doc'] !== '') $out[$i]['doc'] = $pi['doc']; }
    }
    return $out;
}
/* ---- 12 Dec 2026 (bug fix 1): every setup's history ---- */
/** every setup of this deal, oldest first: the earlier ones (ach.prev) and the current one (cancelled or not) */
function achSetups(array $D): array {
    $A = $D['ach'] ?? null; if (!is_array($A)) return [];
    $o = array_values(array_filter((array) ($A['prev'] ?? []), 'is_array')); $cur = $A; unset($cur['prev']); $cur['cur'] = true; $o[] = $cur; return $o;
}
/** the same payment: a monthly series payment by its contract month, any other by its due day */
function achSame(array $a, array $b): bool {
    if (((int) ($a['k'] ?? -1) === 0) !== ((int) ($b['k'] ?? -1) === 0)) return false;   /* the rest of the first payment is never the same as a later one */
    if (isset($a['m']) || isset($b['m'])) return isset($a['m'], $b['m']) && (int) $a['m'] === (int) $b['m'];
    return (string) ($a['due'] ?? '') !== '' && (string) ($a['due'] ?? '') === (string) ($b['due'] ?? '');
}
/** this payment was already paid, is processing, or was paid another way, under any setup: why, else ''. $curK: the current setup's own
    item to leave out (the one about to be pulled); null when planning a new setup (the current one is then history too) */
function achDoneBefore(array $D, array $p, ?int $curK): string {
    foreach (achSetups($D) as $S) foreach ((array) ($S['plan'] ?? []) as $q) {
        if (!is_array($q) || !isset($q['k'])) continue;
        if (!empty($S['cur']) && $curK !== null && (int) $q['k'] === $curK) continue;
        $P = $S['pulls'][(string) $q['k']] ?? null; $st = (string) ($P['state'] ?? '');
        if (in_array($st, ACH_DONE, true) && achSame($p, $q)) return ($st === 'sent' ? 'processing' : 'paid') . ' under ' . (!empty($S['cur']) && $curK !== null ? 'this setup' : 'an earlier autopay setup') . ' (set up ' . date('Y-m-d', (int) ($S['at'] ?? 0)) . ', ' . $st . ')';
    }
    return '';
}
/** an earlier setup's QuickBooks invoice for the same payment, still open (invoiced, returned or owed, not paid) */
function achPrevInv(array $D, array $p): ?array {
    foreach (array_reverse(achSetups($D)) as $S) foreach ((array) ($S['plan'] ?? []) as $q) {
        if (!is_array($q) || !isset($q['k']) || !achSame($p, $q)) continue; $P = $S['pulls'][(string) $q['k']] ?? null;
        if (is_array($P) && !empty($P['inv']) && in_array((string) ($P['state'] ?? ''), ['inv', 'retry', 'failed', 'owed'], true)) return ['inv' => (string) $P['inv'], 'doc' => (string) ($P['doc'] ?? '')];
    }
    return null;
}
/** an eCheck from this deal's current setup is still processing (Intuit has not said yet) */
function achInFlight(array $D): bool { foreach ((array) ($D['ach']['pulls'] ?? []) as $P) if (is_array($P) && ($P['state'] ?? '') === 'sent') return true; return false; }
/** the sponsor may set autopay up again from their link: it was cancelled (Stop, or the terms changed and they signed again) */
function achRedo(array $D): bool { return !empty($D['ach']) && empty($D['ach']['on']) && !empty($D['ach']['stop']) && !empty($D['signed']) && empty($D['off']); }
/* ---- 12 Dec 2026 (bug fix 2): no catch-up pulls ---- */
/** the first day this payment may be pulled: the day autopay was set up; for a monthly series payment also the day the series was
    authorized and the day the Operational Start Date was set (a back-dated start never pulls the months before it) */
function achFloor(array $D, array $p): string {
    $A = (array) ($D['ach'] ?? []); $f = date('Y-m-d', (int) ($A['at'] ?? 0));
    if (isset($p['m'])) { foreach ([(int) ($A['auth2']['at'] ?? 0), (int) ($D['opStart']['at'] ?? 0)] as $t) if ($t > 0 && date('Y-m-d', $t) > $f) $f = date('Y-m-d', $t); }
    return $f;
}
/** mark owed (inside the lock, on the deal read fresh): every payment never tried whose day is before its floor, or more than ACH_LATE_DAYS
    ago. Returns the ones newly marked. Owed is never pulled; the desk shows it for a person to collect. */
function achOwedMark(array &$D, string $today): array {
    $A = $D['ach'] ?? null; if (!is_array($A) || empty($A['on']) || !empty($A['stop'])) return [];
    $late = date('Y-m-d', (int) strtotime($today . ' 12:00 -' . ACH_LATE_DAYS . ' days')); $new = [];
    foreach ((array) ($A['plan'] ?? []) as $p) {
        if (!is_array($p) || !isset($p['k'], $p['due'])) continue; $k = (string) $p['k']; $P = $A['pulls'][$k] ?? null;
        if (is_array($P) && !(($P['state'] ?? '') === 'inv' && (int) ($P['tries'] ?? 0) === 0)) continue;   /* tried, paid, skipped or owed already */
        $due = (string) $p['due']; if ($due > $today) continue;
        $floor = achFloor($D, $p); $st = (int) ($D['opStart']['at'] ?? 0);
        $why = $due < $floor ? (isset($p['m']) && $st > 0 && date('Y-m-d', $st) === $floor ? 'due before the start date was set' : (isset($p['m']) && $floor !== date('Y-m-d', (int) ($A['at'] ?? 0)) ? 'due before the monthly payments were authorized' : 'due before autopay was set up'))
            : ($due < $late ? 'not taken within ' . ACH_LATE_DAYS . ' days of its date' : '');
        if ($why === '') continue;
        $D['ach']['pulls'][$k] = ['state' => 'owed', 'why' => $why, 'amount' => (int) $p['amount'], 'due' => $due, 'at' => time()] + (is_array($P) ? array_intersect_key($P, ['inv' => 1, 'doc' => 1, 'invAt' => 1]) : []);
        $new[] = $p + ['why' => $why];
    }
    return $new;
}
/** tell the seller and Matthew about payments newly marked owed (once each) */
function achOwedAlert(string $did, array $items): void {
    if (!$items) return; $D = dlAll()[$did] ?? null; if (!$D) return;
    foreach ($items as $p) { dlLog(['t' => 'ach-owed', 'did' => $did, 'k' => (int) $p['k'], 'due' => (string) $p['due'], 'amount' => (int) $p['amount']]);
        achAlert($did, 'ach-owed:' . $did . ':' . $p['k'] . ':' . $p['due'], 'Autopay will NOT take ' . $D['company'] . '’s ' . dlUsd((int) $p['amount']) . ' due ' . date('M j, Y', (int) strtotime((string) $p['due'] . ' 12:00')) . ' (' . $p['why'] . '). It is owed: collect it by hand (invoice them or ask them).'); }
}
/** the authorization the sponsor accepts, word for word (kept with their name, the time, IP, device and the version) */
function achWords(array $D, array $plan, string $company): string {
    $conf = function_exists('ctConf') ? ctConf() : ['peakLegal' => '']; $peak = trim((string) $conf['peakLegal']) !== '' ? (string) $conf['peakLegal'] . ' ("Peak")' : 'Peak Pickleball ("Peak")';
    $L = []; foreach ($plan as $p) if (empty($p['skip']) && empty($p['owed'])) $L[] ='- ' . ctDay((string) $p['due']) . ': ' . dlUsd((int) $p['amount']) . ($p['k'] === 0 ? ' (' . (dlCustom($D) ? (string) $p['what'] : 'the rest of the first payment') . ')' : '');
    if (dlCustomMonthly($D)) return achWordsMonthly($D, array_values(array_filter($plan, fn($p) => empty($p['skip']) && $p['k'] === 0))[0] ?? null, $company, 'the bank account I entered above');   /* 11 Dec 2026, late */
    if ($cu = dlCustom($D))   /* 11 Dec 2026: an agreement of its own: this one payment only */
        return 'I authorize ' . $peak . ' to debit the bank account I entered above by ACH for this payment under ' . $company . '’s ' . $cu['title'] . ' with Peak, signed on '
            . date('F j, Y', (int) $D['signed']['at']) . ":\n" . implode("\n", $L) . "\n"
            . 'The debit is made on or after the date above (a weekend or bank holiday moves it to the next business day). This authorization covers only the payment listed above. '
            . 'I can cancel it by emailing ' . ACH_CANCEL_EMAIL . ' at least 3 business days before the payment date. Cancelling doesn’t cancel what is owed under the agreement. '
            . 'If the debit is returned, Peak may try it once more, 3 days later, and will tell me. I confirm that I may approve debits from this account for ' . $company . '.';
    return 'I authorize ' . $peak . ' to debit the bank account I entered above by ACH for the payments under ' . $company . '’s sponsorship agreement with Peak, signed on '
        . date('F j, Y', (int) $D['signed']['at']) . ":\n" . implode("\n", $L) . "\n"
        . 'Each debit is made on or after its due date (a weekend or bank holiday moves it to the next business day). This authorization lasts until every payment under the agreement is made. '
        . 'I can cancel it by emailing ' . ACH_CANCEL_EMAIL . ' at least 3 business days before a payment date. Cancelling autopay doesn’t cancel the payments owed under the agreement. '
        . 'If a debit is returned, Peak may try it once more, 3 days later, and will tell me. I confirm that I may approve debits from this account for ' . $company . '.';
}
/** the company name on the autopay page: the legal name they signed with, else the card's */
function achCompany(array $D): string {
    if (function_exists('ctAll') && !empty($D['signed']['cid'])) { $c = ctAll()['c'][(string) $D['signed']['cid']] ?? null; $n = trim((string) ($c['signed']['fields']['legal_name'] ?? '')); if ($n !== '') return $n; }
    return (string) $D['company'];
}

/* ---- a monthly series under an agreement of its own (11 Dec 2026, late) ----
   Matthew: "make sure its an ach payment that will automatically withdrawl starting on the 4th month date at the fixed rate $1000 if thats
   possible"; asked what month 1 counts from, he chose the Operational Start Date ("if the contract says that then thats what they agreed to").
   Zenith and Sky Vending's v8 §6: "Starting in Month 4 following the Launch Period and for the rest of the twelve (12) month Initial Term ...
   a flat monthly fee of One Thousand Dollars ($1,000.00) ... due on the seventh (7th) day of each calendar month via ACH". Fixed $1,000, no
   proration (Matthew). custom.monthly (dlCustomMonthly) says amount, n, day and from; the deal's Operational Start Date (D['opStart'], set
   by Matthew, Tyler or Brandon Long once the machines are running: achStartSet) makes the dates: the first day-th on or after the first day
   of month `from` (start + from-1 months), then one each calendar month, n in all. Plan keys 1..n (0 stays the one-time fee).
   - The autopay page's words cover the one-time fee AND the series (achWordsMonthly); with no start date yet they say how the dates are
     counted and that Peak emails them. The authorization is then marked series (D['ach']['series']).
   - Autopay set up before this build (the one-time fee only): the same autopay link shows a form to authorize the series from the bank
     account already on file (achSeriesAuth; kept as ach.auth2), and the start-date email carries that link.
   - Setting or changing the start date recomputes the dates of every series payment not yet started (no pull record); one that was invoiced,
     sent, paid or returned never moves. Then one email to the vendor (achStartMail) with the dates. */
const ACH_AUTH_V2 = 'ach-2026-12-11-monthly';
const ACH_START_WHO = ['Matthew Sharpe', 'Tyler', 'Brandon Long'];   /* who sets the Operational Start Date (Matthew, 11 Dec) */
function achStartMay(string $me): bool { foreach (ACH_START_WHO as $n) if (strcasecmp(trim($me), $n) === 0) return true; return false; }
function achOrd(int $n): string { return $n . (in_array($n % 100, [11, 12, 13], true) ? 'th' : (['th', 'st', 'nd', 'rd'][$n % 10] ?? 'th')); }
/** $day plus $n calendar months, on the same day of the month or the month's last day (Jan 31 + 1 month = Feb 28) */
function achAddMonths(string $day, int $n): string {
    $y = (int) substr($day, 0, 4); $m = (int) substr($day, 5, 2) + $n; $d = (int) substr($day, 8, 2);
    $y += intdiv($m - 1, 12); $m = ($m - 1) % 12 + 1; $last = (int) date('t', mktime(12, 0, 0, $m, 1, $y));
    return sprintf('%04d-%02d-%02d', $y, $m, min($d, $last));
}
/** the series' days for a start date: the first $dom-th on or after the first day of month $from, then each calendar month, $n in all */
function achSeriesDays(string $start, int $from, int $dom, int $n): array {
    $f = achAddMonths($start, $from - 1); $y = (int) substr($f, 0, 4); $m = (int) substr($f, 5, 2);
    if ((int) substr($f, 8, 2) > $dom) { $m++; if ($m > 12) { $m = 1; $y++; } }
    $o = []; for ($i = 0; $i < $n; $i++) { $o[] = sprintf('%04d-%02d-%02d', $y, $m, $dom); $m++; if ($m > 12) { $m = 1; $y++; } }
    return $o;
}
/** "Monthly Placement Fee (Section 6)" */
function achSeriesFee(array $M): string { return trim($M['fee']) . (trim($M['feeRef']) !== '' ? ' (' . trim($M['feeRef']) . ')' : ''); }
/** the series' plan items for the deal's start date (none until it is set) */
function achSeries(array $D): array {
    $M = dlCustomMonthly($D); $st = (string) ($D['opStart']['day'] ?? ''); if (!$M || !okDay($st)) return [];
    $o = []; foreach (achSeriesDays($st, $M['from'], $M['day'], $M['n']) as $i => $due)
        $o[] = ['k' => $i + 1, 'due' => $due, 'amount' => $M['amount'], 'what' => achSeriesFee($M) . ', ' . date('F Y', (int) strtotime($due . ' 12:00')), 'm' => $M['from'] + $i];
    return $o;
}
/** "$1,000 on the 7th of each month for months 4 to 12 of the Initial Term, counted from the Operational Start Date" */
function achSeriesRule(array $M): string { return dlUsd($M['amount']) . ' on the ' . achOrd($M['day']) . ' of each month for months ' . $M['from'] . ' to ' . ($M['from'] + $M['n'] - 1) . ' of the Initial Term, counted from the Operational Start Date'; }
/** the authorization for an agreement with a monthly series: the one-time fee ($k0, if still owed) and the series, word for word.
    $acct: "the bank account I entered above" (the setup page) or "the bank account ending 1234 that Peak already has on file" (series only) */
function achWordsMonthly(array $D, ?array $k0, string $company, string $acct): string {
    $M = dlCustomMonthly($D); $cu = dlCustom($D); $conf = function_exists('ctConf') ? ctConf() : ['peakLegal' => ''];
    $peak = trim((string) $conf['peakLegal']) !== '' ? (string) $conf['peakLegal'] . ' ("Peak")' : 'Peak Pickleball ("Peak")';
    $days = array_map(fn($x) => ctDay((string) $x['due']), achSeries($D)); $st = (string) ($D['opStart']['day'] ?? '');
    $L = [];
    if ($k0) $L[] = '- ' . ctDay((string) $k0['due']) . ': ' . dlUsd((int) $k0['amount']) . ' (' . (string) $k0['what'] . '), once';
    $L[] = '- ' . achSeriesRule($M) . ': ' . $M['n'] . ' payments of the ' . achSeriesFee($M) . '. '
        . ($days ? 'The Operational Start Date is ' . ctDay($st) . ', so the dates are: ' . implode('; ', $days) . '.' : 'Peak emails me the exact dates once the start date is set.');
    return 'I authorize ' . $peak . ' to debit ' . $acct . ' by ACH for ' . ($k0 ? 'these payments' : 'the monthly payments') . ' under ' . $company . '’s ' . $cu['title'] . ' with Peak, signed on '
        . date('F j, Y', (int) $D['signed']['at']) . ":\n" . implode("\n", $L) . "\n"
        . 'Each debit is made on or after its date (a weekend or bank holiday moves it to the next business day). This authorization lasts until these payments are made. If the Operational Start Date is changed, the dates not yet paid move with it, and Peak emails me the new dates. '
        . 'I can cancel it by emailing ' . ACH_CANCEL_EMAIL . ' at least 3 business days before a payment date. Cancelling doesn’t cancel what is owed under the agreement. '
        . 'If a debit is returned, Peak may try it once more, 3 days later, and will tell me. I confirm that I may approve debits from this account for ' . $company . '.';
}
/** the series-only authorization's words (autopay set up for the one-time fee before the series was on the desk) */
function achSeriesWords(array $D, string $company): string { return achWordsMonthly($D, null, $company, 'the bank account ending ' . ((string) ($D['ach']['last4'] ?? '') ?: '····') . ' that Peak already has on file'); }
/** autopay is on for the one-time fee only and the series still needs its own authorization */
function achSeriesNeeds(array $D): bool { return dlCustomMonthly($D) !== null && !empty($D['ach']['on']) && empty($D['ach']['series']) && empty($D['ach']['stop']); }
/** the deal's stored plan with the series as the start date now makes it: series items that have a pull record keep their day; the rest move (inside the lock) */
function achSyncPlan(array &$D): void {
    if (empty($D['ach']['series'])) return;
    /* 12 Dec 2026: a series payment marked owed (never tried) moves with the date like any not started, and is checked again below */
    $mk = []; foreach ((array) $D['ach']['plan'] as $p) if (is_array($p) && isset($p['m'], $p['k'])) $mk[(string) $p['k']] = true;
    foreach ((array) ($D['ach']['pulls'] ?? []) as $k => $P) if (isset($mk[(string) $k]) && is_array($P) && ($P['state'] ?? '') === 'owed' && empty($P['inv'])) unset($D['ach']['pulls'][$k]);
    $pulls = (array) ($D['ach']['pulls'] ?? []); $keep = []; $have = [];
    foreach ((array) $D['ach']['plan'] as $p) if ((int) $p['k'] === 0 || isset($pulls[(string) $p['k']])) { $keep[] = $p; $have[(int) $p['k']] = true; }
    foreach (achSeries($D) as $x) if (!isset($have[$x['k']])) $keep[] = $x;
    usort($keep, fn($a, $b) => (int) $a['k'] <=> (int) $b['k']); $D['ach']['plan'] = $keep;
    $D['ach']['owedNew'] = achOwedMark($D, achToday());   /* 12 Dec 2026 (bug fix 2): a back-dated start pulls none of the months before; the caller alerts and drops this */
}
/** after achSyncPlan saved: the alert for what it marked owed (kept on the deal only until here) */
function achSyncAlert(string $did): void {
    $items = dlLock(function () use ($did) { $all = dlJ('deals.json', ['deals' => []]); $n = (array) ($all['deals'][$did]['ach']['owedNew'] ?? []);
        if (isset($all['deals'][$did]['ach']['owedNew'])) { unset($all['deals'][$did]['ach']['owedNew']); dlW('deals.json', $all); } return $n; });
    achOwedAlert($did, (array) $items);
}
/** the vendor authorizes the series from the bank on file (api/autopay.php, the same link): $in typed, title, agree, th */
function achSeriesAuth(string $did, array $in, string $ip, string $ua, string $device): array {
    $D = dlAll()[$did] ?? null; if (!$D || empty($D['signed'])) return ['why' => 'This agreement isn’t signed.'];
    if (!achApiOn()) return ['why' => QB_AUTOPAY_LINE];   /* 14 Dec 2026 */
    if (!achSeriesNeeds($D)) return ['why' => !empty($D['ach']['series']) ? 'The monthly payments are already authorized.' : 'There is nothing to authorize here.'];
    $typed = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100);
    if (mb_strlen($typed) < 3) return ['why' => 'Type your full name.']; if (empty($in['agree'])) return ['why' => 'Tick the box to authorize the debits.'];
    $company = achCompany($D); $words = achSeriesWords($D, $company);
    if (isset($in['th']) && !hash_equals(hash('sha256', $words), (string) $in['th'])) return ['why' => 'The payments changed while the page was open. Reload it and check them again.'];
    $auth = ['name' => $typed, 'title' => $title, 'email' => (string) ($D['signed']['billing'] ?? $D['signed']['email'] ?? ''), 'at' => time(), 'ip' => $ip, 'ua' => mb_substr($ua, 0, 300), 'device' => $device, 'v' => ACH_AUTH_V2, 'words' => $words, 'th' => hash('sha256', $words), 'company' => $company];
    $res = dlLock(function () use ($did, $auth) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D || !achSeriesNeeds($D)) return ['why' => 'The monthly payments are already authorized.'];
        $D['ach']['series'] = true; $D['ach']['auth2'] = $auth; achSyncPlan($D);
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['why' => 'It could not be saved. Try again.'];
        return ['ok' => true, 'n' => count(achSeries($D))];
    });
    if (empty($res['ok'])) return $res;
    dlLog(['t' => 'ach-series-on', 'did' => $did, 'name' => $typed, 'v' => ACH_AUTH_V2, 'n' => (int) $res['n']]); achSyncAlert($did);
    achAlert($did, 'ach-series:' . $did, 'Autopay: ' . $D['company'] . ' (' . $typed . ') authorized the monthly payments by ACH.');
    return ['ok' => true, 'last4' => (string) ($D['ach']['last4'] ?? '')];
}
/** set or change the Operational Start Date (Matthew, Tyler or Brandon Long: desk dealopstart, Contracts ccstart; J.A.R.V.I.S. only as
    Matthew with his words). The series' dates follow; then one email to the vendor with them. $day '' is refused (it is never unset). */
function achStartSet(string $did, string $day, string $me): array {
    if (!achStartMay($me)) return ['error' => 'Matthew, Tyler or Brandon sets the Operational Start Date.', 'code' => 403];
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    $M = dlCustomMonthly($D); if (!$M) return ['error' => 'This proposal has no monthly payments that count from a start date.', 'code' => 409];
    if (empty($D['signed'])) return ['error' => 'Set it once the agreement is signed by both sides.', 'code' => 409];
    $day = trim($day); if (!okDay($day)) return ['error' => 'Pick a date.', 'code' => 400];
    $today = achToday(); if ($day < date('Y-m-d', (int) strtotime($today . ' -120 days')) || $day > date('Y-m-d', (int) strtotime($today . ' +730 days'))) return ['error' => 'That date is too far from today.', 'code' => 400];
    $was = (string) ($D['opStart']['day'] ?? ''); if ($was === $day) return ['ok' => true, 'dup' => true, 'monthly' => achMonthlyOut($D)];
    $res = dlLock(function () use ($did, $day, $me, $was) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
        $hist = (array) ($D['opStart']['hist'] ?? []); if ($was !== '') $hist[] = ['day' => $was, 'by' => (string) ($D['opStart']['by'] ?? ''), 'at' => (int) ($D['opStart']['at'] ?? 0)];
        $D['opStart'] = ['day' => $day, 'by' => $me, 'at' => time()] + ($hist ? ['hist' => array_slice($hist, -20)] : []) + (defined('DESK_GO') ? ['go' => DESK_GO] : []);
        achSyncPlan($D); $D['opStart']['dates'] = array_column((array) (achMonthlyOut($D)['dates'] ?? []), 'due');   /* for Contracts at a glance, which reads the file */
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        return ['ok' => true];
    });
    if (empty($res['ok'])) return $res;
    dlLog(['t' => 'op-start', 'did' => $did, 'day' => $day, 'was' => $was, 'by' => $me] + (defined('DESK_VIA') ? ['via' => DESK_VIA] : []) + (defined('DESK_GO') ? ['go' => DESK_GO] : [])); achSyncAlert($did);
    $m = achStartMail($did, $was);
    dlLock(function () use ($did, $m) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did]['opStart'])) return; $all['deals'][$did]['opStart']['mail'] = $m + ['at' => time()]; dlW('deals.json', $all); });
    return ['ok' => true, 'mail' => $m, 'monthly' => achMonthlyOut(dlAll()[$did])];
}
/** the start-date email's words (subject, text without the signature): the start date, the dates, and how they are paid */
function achStartWords(array $D, string $was): array {
    $M = dlCustomMonthly($D); $cu = dlCustom($D); $A = (array) ($D['ach'] ?? []); $co = achCompany($D); $st = (string) $D['opStart']['day'];
    $L = []; foreach (achSeries($D) as $x) { $P = $A['pulls'][(string) $x['k']] ?? null; $L[] = '- ' . ctDay($x['due']) . ($P && in_array($P['state'] ?? '', ['paid', 'skip'], true) ? ' (paid)' : ''); }
    foreach ((array) ($A['plan'] ?? []) as $p) if ((int) $p['k'] > 0 && isset($A['pulls'][(string) $p['k']])) { $P = $A['pulls'][(string) $p['k']]; $i = (int) $p['k'] - 1; if (isset($L[$i])) $L[$i] = '- ' . ctDay((string) $p['due']) . (in_array($P['state'] ?? '', ['paid', 'skip'], true) ? ' (paid)' : ''); }
    $t = 'Hi ' . ctFirst((string) $D['signed']['name']) . ",\n\n";
    $t .= $was === '' ? 'The Operational Start Date under the ' . $cu['title'] . ' between ' . $co . ' and Peak Pickleball is ' . ctDay($st) . ".\n\n"
        : 'The Operational Start Date under the ' . $cu['title'] . ' between ' . $co . ' and Peak Pickleball is now ' . ctDay($st) . ' (it was ' . ctDay($was) . "), so the dates below replace the ones we sent before.\n\n";
    $t .= 'Under ' . ($M['feeRef'] !== '' ? $M['feeRef'] : 'the agreement') . ', the ' . $M['fee'] . ' of ' . dlUsd($M['amount']) . ' is due on the ' . achOrd($M['day']) . ' of each month for months ' . $M['from'] . ' to ' . ($M['from'] + $M['n'] - 1) . ' of the Initial Term. These are the ' . ($M['n'] === 9 ? 'nine' : (string) $M['n']) . " dates:\n" . implode("\n", $L) . "\n\n";
    if (!achApiOn()) $t .= 'Peak will send an invoice for each one from QuickBooks. ' . QB_AUTOPAY_LINE;   /* 14 Dec 2026: QuickBooks' own autopay */
    elseif (!empty($A['on']) && !empty($A['series']) && empty($A['stop']))
        $t .= 'Each ' . dlUsd($M['amount']) . ' is taken by ACH from your bank account ending ' . ((string) ($A['last4'] ?? '') ?: '····') . ' on its date (a weekend or bank holiday moves it to the next business day), as you authorized.';
    elseif (achSeriesNeeds($D))
        $t .= 'Your ACH authorization so far covers the ' . dlCustomFee($cu) . ' only. To have these taken by ACH from the same bank account, authorize them here:' . "\n" . achUrl($D);
    elseif (empty($A) && function_exists('achLive') && achLive())
        $t .= "You can pay them by ACH from your bank account. Set it up here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):\n" . achUrl($D);
    else $t .= 'Peak will send an invoice for each one.';
    return ['subject' => ($was === '' ? 'Your monthly payment dates' : 'Your new monthly payment dates') . ': ' . $cu['title'] . ' with Peak Pickleball', 'text' => $t . "\n\nIf anything looks wrong, reply to this email.\n\nThanks,"];
}
/** send it (Peak Partnerships, as the signed copy; Matthew copied when the contract settings say so); never throws */
function achStartMail(string $did, string $was): array {
    try {
        $D = dlAll()[$did] ?? null; $R = $D ? (recs('sponsor')[$D['id']] ?? null) : null; if (!$D || !$R) return ['state' => 'failed', 'why' => 'no card'];
        $to = (string) ($D['signed']['email'] ?? ''); if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return ['state' => 'failed', 'why' => 'no email'];
        $m = achStartWords($D, $was); $cc = [];
        $cm = function_exists('ctConf') ? (string) (ctConf()['ccMatthew'] ?? '') : ''; if ($cm !== '' && filter_var($cm, FILTER_VALIDATE_EMAIL) && strcasecmp($cm, $to) !== 0) $cc[] = ['address' => strtolower($cm), 'name' => ''];
        $x = dmSend('sponsor', $R, ['to' => $to, 'name' => (string) $D['signed']['name'], 'subject' => $m['subject'], 'text' => $m['text']], PE_BY, ['tx' => 1, 'sig' => CT_PEAK_SIG, 'replyto' => ''] + ($cc ? ['cc' => $cc] : []));
        $r = ['state' => !empty($x['ok']) ? (string) ($x['state'] ?? 'failed') : 'failed', 'why' => (string) ($x['why'] ?? $x['error'] ?? ''), 'ref' => (string) ($x['ref'] ?? '')];
        dlLog(['t' => 'op-start-mail', 'did' => $did, 'state' => $r['state']]);
        if ($r['state'] === 'failed') achAlert($did, 'op-start-mail:' . $did . ':' . time(), 'The start-date email to ' . $D['company'] . ' did not go: ' . ($r['why'] ?: 'unknown') . '.', true);
        return $r;
    } catch (Throwable $e) { error_log('peak op-start mail: ' . $e->getMessage()); return ['state' => 'failed', 'why' => 'error']; }
}
/** what the desk and Contracts show: the start date, the dates and their state, whether the series is authorized (no bank id, no words) */
function achMonthlyOut(array $D): ?array {
    $M = dlCustomMonthly($D); if (!$M) return null; $A = (array) ($D['ach'] ?? []); $S = (array) ($D['opStart'] ?? []);
    $plan = []; foreach ((array) ($A['plan'] ?? []) as $p) if ((int) $p['k'] > 0) $plan[(int) $p['k']] = $p;
    $dates = []; foreach (achSeries($D) as $x) { $p = $plan[$x['k']] ?? $x; $P = $A['pulls'][(string) $x['k']] ?? [];
        $dates[] = ['k' => $x['k'], 'due' => (string) $p['due'], 'amount' => (int) ($P['amount'] ?? $p['amount']), 'state' => (string) ($P['state'] ?? 'due'), 'doc' => (string) ($P['doc'] ?? ''), 'm' => (int) $x['m']]; }
    return ['fee' => achSeriesFee($M), 'amount' => $M['amount'], 'n' => $M['n'], 'day' => $M['day'], 'from' => $M['from'], 'rule' => achSeriesRule($M),
        'start' => (string) ($S['day'] ?? ''), 'by' => (string) ($S['by'] ?? ''), 'at' => (int) ($S['at'] ?? 0), 'mail' => isset($S['mail']) ? ['state' => (string) $S['mail']['state'], 'at' => (int) $S['mail']['at']] : null,
        'signed' => !empty($D['signed']), 'achOn' => !empty($A['on']), 'stop' => !empty($A['stop']), 'series' => !empty($A['series']), 'needs' => achSeriesNeeds($D), 'dates' => $dates];
}

/* ---- the sponsor turns autopay on (api/autopay.php) ---- */
/** $in: typed, title, agree, acct, qbtok (Intuit's token from the browser), words (the text shown, checked against ours) */
function achSetup(string $did, array $in, string $ip, string $ua, string $device): array {
    $D = dlAll()[$did] ?? null; if (!$D || empty($D['signed'])) return ['why' => 'This agreement isn’t signed.'];
    if (!achLive()) return ['why' => QB_AUTOPAY_LINE];   /* 14 Dec 2026: QuickBooks' own autopay */
    if (!empty($D['ach']['on'])) return ['why' => 'Autopay is already on.'];
    if (!empty($D['ach']) && !achRedo($D)) return ['why' => 'Autopay can’t be set up from this link now. Email ' . ACH_CANCEL_EMAIL . '.'];
    if (!empty($D['ach']) && achInFlight($D)) return ['why' => 'A payment from your earlier autopay is still processing. Try again in a few days, once it clears.'];   /* 12 Dec 2026 (bug fix 1) */
    $typed = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100); $tok = trim((string) ($in['qbtok'] ?? ''));
    if (mb_strlen($typed) < 3) return ['why' => 'Type your full name.'];
    if (empty($in['agree'])) return ['why' => 'Tick the box to authorize the debits.'];
    if ($tok === '' || strlen($tok) > 200 || !preg_match('#^[A-Za-z0-9+/=_.:-]+$#', $tok)) return ['why' => 'Your bank details did not reach Intuit. Check them and try again.'];
    $acct = in_array($in['acct'] ?? '', ['BUSINESS_CHECKING', 'BUSINESS_SAVINGS', 'PERSONAL_CHECKING', 'PERSONAL_SAVINGS'], true) ? (string) $in['acct'] : 'BUSINESS_CHECKING';
    $plan = achPlan($D, achToday()); if (!array_filter($plan, fn($p) => empty($p['skip']) && empty($p['owed'])) && !dlCustomMonthly($D)) return ['why' => array_filter($plan, fn($p) => !empty($p['owed'])) ? 'Nothing is left for autopay to take. Peak will be in touch about what is still owed.' : 'Nothing is left to pay under this agreement. Thank you!'];
    $company = achCompany($D); $words = achWords($D, $plan, $company);
    if (isset($in['th']) && !hash_equals(hash('sha256', $words), (string) $in['th'])) return ['why' => 'The payments changed while the page was open. Reload it and check them again.'];
    /* the QuickBooks customer: the one Take payment used, else found or added by name */
    $cust = (string) ($D['pay']['cust'] ?? $D['dpay']['cust'] ?? '');
    if ($cust === '') { $email = (string) ($D['signed']['billing'] ?? '') ?: (string) ($D['signed']['email'] ?? ''); $c = qbCustomer((string) $D['company'], $email); if (isset($c['error'])) return ['why' => 'QuickBooks did not answer just now. Try again in a minute.']; $cust = (string) $c['id']; }
    if (!preg_match('/^\d{1,20}$/', $cust)) return ['why' => 'QuickBooks did not answer just now. Try again in a minute.'];
    $x = achApi('POST', '/quickbooks/v4/customers/' . rawurlencode($cust) . '/bank-accounts/createFromToken', ['value' => $tok], achRid('bank', $did, $tok));
    if (isset($x['error'])) { dlLog(['t' => 'ach-bank-refused', 'did' => $did, 'status' => (int) ($x['s'] ?? 0)]); return ['why' => ((int) ($x['s'] ?? 0)) >= 400 && ((int) ($x['s'] ?? 0)) < 500 ? 'Intuit could not save that bank account. Check the routing and account numbers and try again.' : 'Intuit did not answer just now. Try again in a minute.']; }
    $bank = (string) ($x['j']['id'] ?? ''); if ($bank === '') return ['why' => 'Intuit did not save the bank account. Try again in a minute.'];
    $last4 = substr(preg_replace('/\D/', '', (string) ($x['j']['accountNumber'] ?? '')), -4);
    $now = time(); $auth = ['name' => $typed, 'title' => $title, 'email' => (string) ($D['signed']['billing'] ?? $D['signed']['email'] ?? ''), 'at' => $now, 'ip' => $ip, 'ua' => mb_substr($ua, 0, 300), 'device' => $device, 'v' => ACH_AUTH_V, 'words' => $words, 'th' => hash('sha256', $words), 'company' => $company];
    $res = dlLock(function () use ($did, $cust, $bank, $last4, $acct, $auth, $plan) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D) return ['why' => 'This agreement was replaced.'];
        if (!empty($D['ach']['on'])) return ['why' => 'Autopay is already on.'];
        if (!empty($D['ach']) && (!achRedo($D) || achInFlight($D))) return ['why' => 'A payment from your earlier autopay is still processing. Try again in a few days, once it clears.'];
        /* 12 Dec 2026 (bug fix 1): set up again: the earlier setup is kept whole (its authorization and every pull), never overwritten */
        $prev = []; if (!empty($D['ach'])) { $prev = array_values(array_filter((array) ($D['ach']['prev'] ?? []), 'is_array')); $old = $D['ach']; unset($old['prev'], $old['owedNew']); $prev[] = $old; }
        $D['ach'] = ['on' => true, 'cust' => $cust, 'bank' => $bank, 'last4' => $last4, 'acct' => $acct, 'auth' => $auth, 'plan' => $plan, 'pulls' => [], 'env' => achEnv(), 'at' => $auth['at']]
            + (dlCustomMonthly($D) ? ['series' => true] : []) + ($prev ? ['prev' => $prev] : []);   /* 11 Dec 2026, late: these words covered the monthly series too */
        foreach ($plan as $p) { if (!empty($p['skip'])) $D['ach']['pulls'][(string) $p['k']] = ['state' => 'skip', 'why' => (string) $p['skip'], 'amount' => (int) $p['amount']];
            elseif (!empty($p['owed'])) $D['ach']['pulls'][(string) $p['k']] = ['state' => 'owed', 'why' => (string) $p['owed'], 'amount' => (int) $p['amount'], 'due' => (string) $p['due'], 'at' => $auth['at']] + (!empty($p['inv']) ? ['inv' => (string) $p['inv'], 'doc' => (string) ($p['doc'] ?? '')] : []); }
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['why' => 'It could not be saved. Try again.'];
        return ['ok' => true, 'again' => count($prev), 'qpayLeft' => $prev ? array_values(array_filter((array) ($prev[count($prev) - 1]['pulls'] ?? []), fn($P) => is_array($P) && ($P['state'] ?? '') === 'paid' && empty($P['qpay']))) : []];
    });
    if (empty($res['ok'])) return $res;
    $n = count(array_filter($plan, fn($p) => empty($p['skip']) && empty($p['owed']))); $owed = array_values(array_filter($plan, fn($p) => empty($p['skip']) && !empty($p['owed'])));
    dlLog(['t' => 'ach-on', 'did' => $did, 'name' => $typed, 'v' => ACH_AUTH_V, 'n' => $n, 'env' => achEnv()] + ($res['again'] ? ['again' => (int) $res['again']] : []) + ($owed ? ['owed' => count($owed)] : []));
    achStopRecurring($did);
    achAlert($did, 'ach-on:' . $did . ($res['again'] ? ':' . $auth['at'] : ''), 'Autopay ' . ($res['again'] ? 'on again' : 'on') . ': ' . $D['company'] . ' (' . $typed . ') set up ACH for ' . $n . ' payments.' . ($res['again'] ? ' The earlier setup and its payments are kept; nothing it took is taken again.' : ''));
    achOwedAlert($did, array_map(fn($p) => $p + ['why' => (string) $p['owed']], $owed));
    foreach ($res['qpayLeft'] as $P) achAlert($did, 'ach-qpay-prev:' . $did . ':' . (string) ($P['echeck'] ?? ''), 'Autopay: ' . $D['company'] . '’s ' . dlUsd((int) ($P['amount'] ?? 0)) . ' came in by ACH under their earlier setup, but QuickBooks never took the payment record. Receive it against invoice ' . (string) ($P['doc'] ?? $P['inv'] ?? '') . ' by hand.', true);
    return ['ok' => true, 'last4' => $last4];
}
/** a repeating invoice from Take payment, made before autopay: deleted in QuickBooks (no double billing); if QuickBooks refuses, Matthew is
    told and the run pulls nothing for this sponsor until an admin marks it gone (achrecoff) */
function achStopRecurring(string $did): void {
    $D = dlAll()[$did] ?? null; $r = $D['pay']['rest'] ?? null;
    if (!$D || !is_array($r) || ($r['kind'] ?? '') !== 'recurring' || !empty($r['stopped'])) return;
    /* 7 Dec 2026: an intro price makes one repeating invoice per price ('ids'); every one of them goes */
    $ids = array_values(array_unique(array_filter(array_map('strval', (array) ($r['ids'] ?? [$r['id'] ?? ''])), fn($x) => $x !== '')));
    $gone = array_map('strval', (array) ($r['gone'] ?? [])); $why = $ids ? '' : 'no id';
    foreach ($ids as $id) {
        if (in_array($id, $gone, true)) continue;
        if (!preg_match('/^\d{1,20}$/', $id)) { $why = 'no id'; continue; }
        $g = qbApi('GET', '/recurringtransaction/' . rawurlencode($id));
        $st = (string) ($g['j']['RecurringTransaction']['Invoice']['SyncToken'] ?? $g['j']['Invoice']['SyncToken'] ?? '');
        if (!isset($g['error']) && $st !== '') { $x = qbApi('POST', '/recurringtransaction', ['Invoice' => ['Id' => $id, 'SyncToken' => $st]], ['operation' => 'delete']); if (isset($x['error'])) $why = (string) $x['error']; else $gone[] = $id; }
        else $why = (string) ($g['error'] ?? 'not found');
    }
    $ok = $ids && count(array_diff($ids, $gone)) === 0; $id = implode(',', $ids);
    dlLock(function () use ($did, $ok, $why, $gone) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did]['pay']['rest'])) return;
        $all['deals'][$did]['pay']['rest']['gone'] = $gone;
        if ($ok) $all['deals'][$did]['pay']['rest']['stopped'] = ['at' => time(), 'by' => 'autopay']; else $all['deals'][$did]['pay']['rest']['stopFail'] = ['at' => time(), 'why' => mb_substr($why, 0, 200)];
        dlW('deals.json', $all); });
    dlLog(['t' => $ok ? 'ach-recurring-deleted' : 'ach-recurring-left', 'did' => $did, 'id' => $id]);
    if (!$ok) achAlert($did, 'ach-rec:' . $did, 'Autopay waits: delete the repeating QuickBooks invoice' . (count($ids) > 1 ? 's' : '') . ' for ' . $D['company'] . ' by hand, then mark ' . (count($ids) > 1 ? 'them' : 'it') . ' gone on the proposal (no double billing).', true);
}

/* ---- the run (php desk.php achrun, daily) ---- */
function achAlert(string $did, string $key, string $text, bool $matthewOnly = false): void {
    try { $D = dlAll()[$did] ?? null; if (!$D) return;
        $seller = (string) ($D['signed']['peakBy'] ?? '') ?: (string) ($D['by'] ?? '');
        $who = array_values(array_unique(array_filter($matthewOnly ? [IN_OWNER] : [$seller, IN_OWNER], fn($n) => $n !== '' && $n !== PE_BY && alReach($n))));
        alertNew($key, 'inbox', $text, './#card/sponsor/' . $D['id'], $who);
    } catch (Throwable $e) { error_log('peak ach alert: ' . $e->getMessage()); }
}
/** save one pull's record (inside the lock, the file read fresh) */
function achPullSave(string $did, string $k, array $P, ?callable $more = null): void {
    dlLock(function () use ($did, $k, $P, $more) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did]['ach'])) return;
        $all['deals'][$did]['ach']['pulls'][$k] = $P; if ($more) { $D = $all['deals'][$did]; $more($D); $all['deals'][$did] = $D; } dlW('deals.json', $all); });
}
/** one run: every sponsor on autopay, every payment due today or before; eChecks sent earlier checked. Returns counts. */
function achRun(): array {
    $o = ['pulled' => 0, 'paid' => 0, 'declined' => 0, 'held' => 0, 'waiting' => 0, 'errors' => 0, 'owed' => 0, 'capped' => 0, 'blocked' => 0, 'why' => ''];
    $today = achToday();
    try { achConfigAlert($today); } catch (Throwable $e) { error_log('peak ach config alert: ' . $e->getMessage()); }   /* 12 Dec 2026 (bug fix 3): said loudly, once a day */
    if (empty(qbOut(false)['on'])) { $o['why'] = 'QuickBooks is not connected.'; return $o; }
    if (!achScope()) { $o['why'] = 'The connection has no Payments scope.'; return $o; }
    $can = achLive(); if (!$can) $o['why'] = 'Automatic ACH pulls are off (production): nothing new is pulled; eChecks already sent are still checked.';
    foreach (dlAll() as $did => $D) {
        if (empty($D['ach'])) { if (empty($D['off'])) try { achHeldRecurring($D, $today); } catch (Throwable $e) { $o['errors']++; error_log('peak ach fallback: ' . $e->getMessage()); } continue; }
        /* 12 Dec 2026 (bug fix 2): payments due before autopay could take them (or long missed) are owed, never pulled as a catch-up */
        if (!empty($D['ach']['on']) && empty($D['ach']['stop']) && empty($D['off'])) {
            $nw = dlLock(function () use ($did, $today) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return []; $X = $all['deals'][$did]; $n = achOwedMark($X, $today);
                if ($n) { $all['deals'][$did] = $X; dlW('deals.json', $all); } return $n; });
            if ($nw) { $o['owed'] += count($nw); achOwedAlert($did, $nw); }
        }
        $sent = 0;   /* 12 Dec 2026: at most one eCheck per sponsor in a run */
        foreach ((array) $D['ach']['plan'] as $p) {
            if (!is_array($p) || !isset($p['k'])) continue;
            $k = (string) $p['k']; $D = dlAll()[$did]; $P = $D['ach']['pulls'][$k] ?? null; $st = (string) ($P['state'] ?? '');
            try {
                if ($st === 'sent') { $r = achCheck($D, $p, $P); $o[$r] = ($o[$r] ?? 0) + 1; continue; }
                if ($st === 'paid' && !empty($P['qpayErr'])) { achRecordPay($did, $k); continue; }
                if (in_array($st, ['paid', 'skip', 'failed', 'stopped', 'owed'], true)) continue;
                if (empty($D['ach']['on']) || !empty($D['ach']['paused']) || !empty($D['ach']['stop']) || !empty($D['off'])) continue;   /* stopped or paused: eChecks already out are still checked above */
                if ($st === 'retry' && (string) ($P['retryOn'] ?? '') > $today) { $o['waiting']++; continue; }
                if ((string) $p['due'] > $today) continue;
                if (!$can) { $o['held']++; continue; }
                if ($sent >= 1) { $o['capped']++; continue; }
                /* 12 Dec 2026 (bug fix 1): never a payment that any setup of this deal already took */
                if (($why = achDoneBefore($D, $p, (int) $k)) !== '') { $o['blocked']++; achPullSave($did, $k, ['state' => 'skip', 'why' => 'already ' . $why, 'amount' => (int) $p['amount'], 'at' => time()] + (is_array($P) ? $P : []) + ['due' => (string) $p['due']]);
                    dlLog(['t' => 'ach-dup-blocked', 'did' => $did, 'k' => (int) $k, 'why' => $why]); achAlert($did, 'ach-dup:' . $did . ':' . $k, 'Autopay did not pull ' . $D['company'] . '’s ' . dlUsd((int) $p['amount']) . ' due ' . (string) $p['due'] . ': it was already ' . $why . '.', true); continue; }
                $rest = $D['pay']['rest'] ?? null;
                if (is_array($rest) && ($rest['kind'] ?? '') === 'recurring' && empty($rest['stopped'])) { $o['held']++; achAlert($did, 'ach-rec:' . $did, 'Autopay waits: delete the repeating QuickBooks invoice for ' . $D['company'] . ' by hand, then mark it gone on the proposal (no double billing).', true); continue; }
                $r = achPull($D, $p, $P ?? []); $o[$r] = ($o[$r] ?? 0) + 1; if (in_array($r, ['pulled', 'paid', 'declined'], true)) $sent++;
            } catch (Throwable $e) { $o['errors']++; $o['why'] = mb_substr('Error: ' . $e->getMessage(), 0, 300); error_log('peak ach run: ' . $e->getMessage() . ' @' . $e->getLine()); dlLog(['t' => 'ach-error', 'did' => $did, 'k' => $k, 'err' => mb_substr($e->getMessage() . ' @' . $e->getLine(), 0, 200)]); }
        }
    }
    dlLog(['t' => 'ach-run', 'pulled' => $o['pulled'], 'paid' => $o['paid'], 'declined' => $o['declined'], 'held' => $o['held'], 'errors' => $o['errors']] + ($o['owed'] ? ['owed' => $o['owed']] : []) + ($o['capped'] ? ['capped' => $o['capped']] : []) + ($o['blocked'] ? ['blocked' => $o['blocked']] : []));
    return $o;
}
/* ---- 12 Dec 2026 (bug fix 3): autopay that can't run because of the settings, said loudly ---- */
/** sponsors whose autopay is on (not cancelled, proposal not removed) */
function achActive(): array { $o = []; foreach (dlAll() as $did => $D) if (!empty($D['ach']['on']) && empty($D['ach']['stop']) && empty($D['off'])) $o[$did] = $D; return $o; }
/** why autopay can't run because of the settings, in words; '' when it can (or nobody uses it: no sponsor on it and the switch off) */
function achConfigProblem(): string {
    $act = achActive(); $sw = achSwitch()['on']; if (!$act && !$sw) return '';
    $p = [];
    $app = qbApp(); if (!$app) $p[] = 'qbo-app.json is missing the QuickBooks app keys (client_id, client_secret, redirect_uri)';
    elseif (empty($app['payments'])) $p[] = 'qbo-app.json lost "payments": true, so the next QuickBooks connect link would drop Payments';
    $w = achWhyNot(); if ($w !== '') $p[] = rtrim($w, '.');   /* not connected, no Payments scope, the switch off in production, or no reCAPTCHA keys */
    return $p ? implode('; ', $p) . '.' : '';
}
/** once a day: J.A.R.V.I.S. tells Matthew (his phone) and the desk alerts him, when the settings stop autopay or a sponsor is paused */
function achConfigAlert(string $today): void {
    if (!achApiOn()) return;   /* 14 Dec 2026: off on purpose (QuickBooks' own autopay): nothing to say every day */
    $act = achActive(); $why = achConfigProblem();
    $paused = array_values(array_map(fn($D) => (string) $D['company'], array_filter($act, fn($D) => !empty($D['ach']['paused']))));
    $msg = [];
    if ($why !== '') $msg[] = 'AUTOPAY CAN’T RUN: ' . $why . ' ' . ($act ? count($act) . ' sponsor' . (count($act) === 1 ? ' is' : 's are') . ' on autopay and nothing new is pulled for them until it is fixed.' : 'No sponsor is on autopay yet, but new ones can’t set it up.');
    if ($paused) $msg[] = 'Autopay is PAUSED for ' . implode(', ', $paused) . ' (a payment was returned twice): nothing is pulled until an admin resumes it on the proposal.';
    if (!$msg) return;
    $text = 'Peak: ' . implode(' ', $msg); $key = 'ach-config:' . $today . ':' . substr(hash('sha256', $text), 0, 12);
    dlLog(['t' => 'ach-config', 'why' => mb_substr($why, 0, 300), 'paused' => count($paused)]);
    try { alertNew($key, 'inbox', $text, './#inbox', array_values(array_filter([IN_OWNER], fn($n) => alReach($n)))); } catch (Throwable $e) { error_log('peak ach config desk alert: ' . $e->getMessage()); }
    if (function_exists('acNotice')) acNotice($key, $text);
}
/** once a day, from 6 am Colorado time, from the hourly rescan (so no new cron line is needed); null when it already ran today */
function achRunDaily(int $now): ?array {
    if ((int) date('G', $now) < 6) return null; $day = date('Y-m-d', $now);
    $go = dlLock(function () use ($day) { $j = dlJ('ach-run.json', []); if (($j['day'] ?? '') === $day) return false; dlW('ach-run.json', ['day' => $day, 'at' => time()]); return true; });
    return $go ? achRun() : null;
}
/** a deal whose repeating invoice was held back for autopay (switch on, at signing) and whose sponsor never set autopay up: two days before
    the first payment the repeating invoice is made after all (as before autopay), and the seller and Matthew are told */
function achHeldRecurring(array $D, string $today): void {
    $r = $D['pay']['rest'] ?? null; if (!is_array($r) || ($r['kind'] ?? '') !== 'autopay' || !empty($D['ach']['on']) || !empty($D['off'])) return;
    $first = (string) ($r['firstDue'] ?? ''); if ($first === '' || date('Y-m-d', (int) strtotime($first . ' -2 days')) > $today) return;
    $x = qbRestRecurring($D, (string) ($D['pay']['cust'] ?? ''), (string) ($D['pay']['email'] ?? ''), (string) ($D['pay']['item'] ?? ''));
    dlLock(function () use ($D, $x) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$D['did']]['pay'])) return; $all['deals'][$D['did']]['pay']['rest'] = $x + ['wasAutopay' => time()]; dlW('deals.json', $all); });
    dlLog(['t' => 'ach-fallback-recurring', 'did' => $D['did'], 'ok' => !empty($x['ok'])]);
    achAlert((string) $D['did'], 'ach-fallback:' . $D['did'], $D['company'] . ' never set up autopay, so QuickBooks’ repeating invoice was ' . (!empty($x['ok']) ? 'made (they pay each one from the email).' : 'NOT made: set it up in QuickBooks by hand.'));
}
/** make the invoice (or use the one already out), then the eCheck */
function achPull(array $D, array $p, array $P): string {
    if (!achApiOn()) return 'held';   /* 14 Dec 2026: never an eCheck while the desk's own pulls are off, whoever calls this */
    $did = (string) $D['did']; $k = (string) $p['k']; $amt = (int) $p['amount']; $A = $D['ach']; $v = dlCloseVer($D);
    $P += ['state' => 'inv', 'amount' => $amt, 'tries' => 0, 'due' => (string) $p['due']];
    $inv = (string) ($P['inv'] ?? $p['inv'] ?? '');
    if ($inv === '') {
        $item = (string) ($D['pay']['item'] ?? $D['dpay']['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return 'errors'; $item = (string) $I['pick']; }
        if (!preg_match('/^\d{1,20}$/', $item)) { achAlert($did, 'ach-item:' . $did, 'Autopay could not invoice ' . $D['company'] . ': pick the QuickBooks product for sponsor invoices (More, Proposals).', true); return 'errors'; }
        $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
        $email = (string) ($A['auth']['email'] ?? '') ?: (string) ($D['pay']['email'] ?? '');
        $body = ['CustomerRef' => ['value' => (string) $A['cust']], 'TxnDate' => achToday(), 'DueDate' => (string) $p['due'], 'AllowOnlineACHPayment' => false, 'AllowOnlineCreditCardPayment' => false, 'EmailStatus' => 'NotSet',
            'Line' => [['Amount' => round($amt / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr((($cu = dlCustom($D)) ? 'Peak Pickleball ' . $cu['title'] : 'Peak Pickleball sponsorship') . ', ' . $p['what'] . ' (autopay by ACH)' . (!empty($p['m']) ? '' : ': ' . $what), 0, 4000),   /* 11 Dec, late: a monthly series item names its month, not the proposal's lines */ 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($amt / 100, 2)]]],
            'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', autopay ' . $k];
        if (filter_var($email, FILTER_VALIDATE_EMAIL)) $body['BillEmail'] = ['Address' => $email];
        $x = qbInvoiceNew($body); if (isset($x['error'])) { dlLog(['t' => 'ach-invoice-error', 'did' => $did, 'k' => $k]); return 'errors'; }
        $inv = (string) ($x['j']['Invoice']['Id'] ?? ''); if ($inv === '') return 'errors';
        $P['inv'] = $inv; $P['doc'] = (string) ($x['doc'] ?? $x['j']['Invoice']['DocNumber'] ?? ''); $P['invAt'] = time(); achPullSave($did, $k, $P);
        dlLog(['t' => 'ach-invoice', 'did' => $did, 'k' => $k, 'inv' => $inv, 'amount' => $amt]);
    } else { $P['inv'] = $inv; }
    /* already paid another way (the pay link, a check): nothing is pulled */
    $g = qbApi('GET', '/invoice/' . rawurlencode($inv)); if (isset($g['error'])) return 'errors';
    $bal = (int) round((float) ($g['j']['Invoice']['Balance'] ?? -1) * 100);
    if ((string) ($P['doc'] ?? '') === '') $P['doc'] = (string) ($p['doc'] ?? '') ?: trim((string) ($g['j']['Invoice']['DocNumber'] ?? ''));   /* 14 Dec: the number QuickBooks shows */
    if ($bal === 0) { $P['state'] = 'skip'; $P['why'] = 'paid another way'; achPullSave($did, $k, $P); dlLog(['t' => 'ach-skip', 'did' => $did, 'k' => $k, 'inv' => $inv]); return 'waiting'; }
    if ($bal > 0 && $bal < $amt) $amt = $bal;
    $P['tries'] = (int) $P['tries'] + 1; $P['amount'] = $amt;
    $rid = achRid('echeck', $did, $k, (string) $P['tries'], (string) $A['bank']);
    /* 14 Dec 2026 (Zenith's decline): CCD for a business account, WEB for a personal one (NACHA; Intuit allows only these two), and the
       authorizer's IP from the autopay page as device info, so Intuit's check has more than a typed account to go on */
    $mode = str_starts_with((string) ($A['acct'] ?? ''), 'PERSONAL') ? 'WEB' : 'CCD';
    $ec = ['amount' => number_format($amt / 100, 2, '.', ''), 'bankAccountOnFile' => (string) $A['bank'], 'paymentMode' => $mode,
        'description' => mb_substr((($cu = dlCustom($D)) ? 'Peak Pickleball ' . $cu['title'] : 'Peak Pickleball sponsorship') . ', ' . $p['what'] . ', QuickBooks invoice ' . qbDocOf((string) ($P['doc'] ?? '')), 0, 4000)];
    $ip = (string) ($A['auth']['ip'] ?? ''); if (filter_var($ip, FILTER_VALIDATE_IP)) $ec['context'] = ['deviceInfo' => ['ipAddress' => $ip]];
    $x = achApi('POST', '/quickbooks/v4/payments/echecks', $ec, $rid);
    $P['tid'] = (string) ($GLOBALS['qbTid'] ?? '');   /* Intuit's trace id for this call, for QuickBooks support */
    if (isset($x['error'])) {
        $s = (int) ($x['s'] ?? 0);
        if ($s === 0 || $s >= 500 || $s === 401) { $P['tries']--; $P['lastErr'] = ['at' => time(), 's' => $s]; achPullSave($did, $k, $P); return 'errors'; }   /* no answer: tried again next run, same Request-Id */
        $P['echeck'] = ''; $P['status'] = 'DECLINED'; $P['refused'] = true; $P['err'] = mb_substr((string) $x['error'], 0, 200); return achDeclined($D, $p, $P);
    }
    $P['echeck'] = (string) ($x['j']['id'] ?? ''); $P['status'] = strtoupper((string) ($x['j']['status'] ?? 'PENDING')); $P['sentAt'] = time(); $P['rid'] = $rid; $P['state'] = 'sent';
    achPullSave($did, $k, $P); dlLog(['t' => 'ach-echeck', 'did' => $did, 'k' => $k, 'inv' => $inv, 'echeck' => $P['echeck'], 'status' => $P['status'], 'amount' => $amt, 'try' => $P['tries'], 'mode' => $mode, 'tid' => $P['tid']]);
    if ($P['status'] === 'SUCCEEDED') { achSucceeded($did, $k); return 'paid'; }
    if (in_array($P['status'], ['DECLINED', 'VOIDED'], true)) { $P['refused'] = true; return achDeclined(dlAll()[$did], $p, $P); }   /* refused in the same answer: Intuit's own check */
    return 'pulled';
}
/** an eCheck sent before: Intuit's state now */
function achCheck(array $D, array $p, array $P): string {
    $id = (string) ($P['echeck'] ?? ''); if ($id === '') return 'errors';
    $x = achApi('GET', '/quickbooks/v4/payments/echecks/' . rawurlencode($id), null, achRid('get', $id, (string) time())); if (isset($x['error'])) return 'errors';
    $st = strtoupper((string) ($x['j']['status'] ?? '')); $P['status'] = $st; $P['checkedAt'] = time();
    if ($st === 'SUCCEEDED') { achPullSave((string) $D['did'], (string) $p['k'], $P); achSucceeded((string) $D['did'], (string) $p['k']); return 'paid'; }
    if (in_array($st, ['DECLINED', 'VOIDED', 'REFUNDED'], true)) return achDeclined($D, $p, $P);
    achPullSave((string) $D['did'], (string) $p['k'], $P); return 'waiting';
}
/** the money is in: on the deal, then the QuickBooks payment against the invoice */
function achSucceeded(string $did, string $k): void {
    dlLock(function () use ($did, $k) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; $P = $D['ach']['pulls'][$k] ?? null; if (!$P || ($P['state'] ?? '') === 'paid') return;
        $P['state'] = 'paid'; $P['paidAt'] = time(); $P['status'] = 'SUCCEEDED'; $D['ach']['pulls'][$k] = $P;
        $D['pays'][] = ['amount' => (int) $P['amount'], 'how' => 'ach', 'inv' => (string) $P['inv'], 'echeck' => (string) $P['echeck'], 'by' => 'autopay', 'at' => time(), 'day' => achToday(), 'k' => (int) $k];
        if ((string) ($D['pay']['inv'] ?? '') === (string) $P['inv'] && empty($D['pay']['paid'])) $D['pay']['paid'] = time();   /* the rest of the first payment's own invoice */
        if (!empty($D['pay'])) dlPaidMark($D);
        $all['deals'][$did] = $D; dlW('deals.json', $all);
    });
    dlLog(['t' => 'ach-paid', 'did' => $did, 'k' => $k]);
    achRecordPay($did, $k);
}
/** the QuickBooks payment applied to the invoice, linked to the eCheck (tried again on the next run if QuickBooks does not answer) */
function achRecordPay(string $did, string $k): void {
    $D = dlAll()[$did] ?? null; $P = $D['ach']['pulls'][$k] ?? null; if (!$P || ($P['state'] ?? '') !== 'paid' || !empty($P['qpay'])) return;
    $amt = round((int) $P['amount'] / 100, 2);
    $x = qbApi('POST', '/payment', ['CustomerRef' => ['value' => (string) $D['ach']['cust']], 'TotalAmt' => $amt, 'TxnDate' => achToday(), 'PaymentRefNum' => mb_substr((string) $P['echeck'], 0, 21),
        'Line' => [['Amount' => $amt, 'LinkedTxn' => [['TxnId' => (string) $P['inv'], 'TxnType' => 'Invoice']]]],
        'CreditCardPayment' => ['CreditChargeInfo' => ['ProcessPayment' => true], 'CreditChargeResponse' => ['CCTransId' => (string) $P['echeck']]], 'TxnSource' => 'IntuitPayment',
        'PrivateNote' => 'Peak desk deal ' . $did . ', autopay ' . $k . ': ACH eCheck ' . $P['echeck']]);
    $ok = !isset($x['error']); $qp = $ok ? (string) ($x['j']['Payment']['Id'] ?? '') : '';
    achPullSave($did, $k, $ok ? (array_diff_key($P, ['qpayErr' => 1]) + ['qpay' => $qp]) : array_merge($P, ['qpayErr' => ['at' => time(), 'n' => (int) ($P['qpayErr']['n'] ?? 0) + 1]]));
    dlLog(['t' => $ok ? 'ach-qbo-payment' : 'ach-qbo-payment-error', 'did' => $did, 'k' => $k, 'qpay' => $qp]);
    if (!$ok && (int) ($P['qpayErr']['n'] ?? 0) >= 1) achAlert($did, 'ach-qpay:' . $did . ':' . $k, 'Autopay: ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' came in by ACH, but QuickBooks did not take the payment record. Receive it against invoice ' . qbDocOf((string) ($P['doc'] ?? '')) . ' by hand.', true);
}
/** returned: once more 3 days later; a second return (or a void) pauses autopay for this sponsor */
function achDeclined(array $D, array $p, array $P): string {
    $did = (string) $D['did']; $k = (string) $p['k']; $refused = !empty($P['refused']); unset($P['refused']);
    $again = !$refused && (int) $P['tries'] < 2 && ($P['status'] ?? '') === 'DECLINED';
    $P['declines'][] = ['at' => time(), 'status' => (string) ($P['status'] ?? ''), 'echeck' => (string) ($P['echeck'] ?? ''), 'err' => (string) ($P['err'] ?? ''), 'tid' => (string) ($P['tid'] ?? '')] + ($refused ? ['refused' => true] : []); unset($P['err']);
    if ($refused) {   /* 14 Dec 2026: Intuit refused it when it was sent; never tried again, paused at once */
        $P['state'] = 'failed'; achPullSave($did, $k, $P, function (array &$X) { $X['ach']['paused'] = ['at' => time(), 'by' => 'autopay', 'why' => 'QuickBooks refused the payment when it was sent']; });
        $ref = 'eCheck ' . ((string) ($P['echeck'] ?? '') ?: '(none: refused before one was made)') . (($P['tid'] ?? '') !== '' ? ', trace id ' . $P['tid'] : '');
        dlLog(['t' => 'ach-refused', 'did' => $did, 'k' => $k, 'status' => (string) ($P['status'] ?? ''), 'echeck' => (string) ($P['echeck'] ?? ''), 'tid' => (string) ($P['tid'] ?? ''), 'try' => (int) $P['tries']]);
        /* an alert keeps 140 characters: the eCheck id first, the full story in the J.A.R.V.I.S. message below */
        achAlert($did, 'ach-ref:' . $did . ':' . $k . ':' . (int) $P['tries'], 'QuickBooks refused autopay (eCheck ' . ((string) ($P['echeck'] ?? '') ?: 'none') . '), not the bank: ' . $D['company'] . ' ' . dlUsd((int) $P['amount']) . '. Paused; ask QuickBooks support.');
        if (function_exists('acNotice')) acNotice('ach-refused:' . $did . ':' . $k, 'Peak: QuickBooks REFUSED ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' autopay payment when it was sent (' . $ref . '). Autopay is paused for them; send the invoice from QuickBooks instead and ask QuickBooks Payments support why.');
        return 'declined';
    }
    if ($again) { $P['state'] = 'retry'; $P['retryOn'] = date('Y-m-d', (int) strtotime(achToday() . ' +' . ACH_RETRY_DAYS . ' days')); achPullSave($did, $k, $P); }
    else { $P['state'] = 'failed'; achPullSave($did, $k, $P, function (array &$X) { $X['ach']['paused'] = ['at' => time(), 'by' => 'autopay', 'why' => 'a payment was returned twice']; }); }
    dlLog(['t' => $again ? 'ach-returned' : 'ach-failed', 'did' => $did, 'k' => $k, 'status' => (string) ($P['status'] ?? ''), 'try' => (int) $P['tries']]);
    achAlert($did, 'ach-ret:' . $did . ':' . $k . ':' . (int) $P['tries'], $again
        ? 'ACH returned: ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' (' . $p['what'] . ') came back. Autopay tries it once more on ' . date('M j', (int) strtotime($P['retryOn'])) . '.'
        : 'ACH failed again: ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' (' . $p['what'] . '). Autopay is paused for them; nothing more is pulled until an admin resumes it.');
    if (!$again && function_exists('acNotice')) acNotice('ach-paused:' . $did . ':' . $k, 'Peak: autopay is PAUSED for ' . $D['company'] . ': their ' . dlUsd((int) $P['amount']) . ' (' . $p['what'] . ') was returned twice. Nothing more is pulled until an admin resumes it on the proposal.');   /* 12 Dec 2026: said loudly */
    return 'declined';
}

/* ---- the desk (sellers and admins see it on the proposal; admins stop, resume and mark the repeating invoice gone) ---- */
/** what the page gets: no bank id, no IP, no device, no words */
function achOutOf(array $D): ?array {
    $A = $D['ach'] ?? null; $live = achLive();
    if (!achApiOn()) return is_array($A) || !empty($D['signed']) ? ['on' => !empty($A['on']), 'api' => false, 'closed' => achWhyNot(), 'paused' => $A['paused'] ?? null, 'stop' => $A['stop'] ?? null, 'last4' => (string) ($A['last4'] ?? ''), 'pays' => [], 'prev' => [], 'owed' => 0] : null;   /* 14 Dec 2026: QuickBooks' own autopay */
    if (!is_array($A)) return !empty($D['signed']) && $live ? ['on' => false, 'url' => achUrl($D)] : (!empty($D['signed']) ? ['on' => false, 'closed' => achWhyNot()] : null);
    $o = ['on' => !empty($A['on']), 'last4' => (string) ($A['last4'] ?? ''), 'acct' => (string) ($A['acct'] ?? ''), 'by' => (string) ($A['auth']['name'] ?? ''), 'at' => (int) ($A['at'] ?? 0), 'env' => (string) ($A['env'] ?? ''),
        'paused' => $A['paused'] ?? null, 'stop' => $A['stop'] ?? null, 'held' => (($D['pay']['rest']['kind'] ?? '') === 'recurring' && empty($D['pay']['rest']['stopped'])), 'url' => achUrl($D), 'closed' => $live ? '' : achWhyNot(), 'pays' => [],
        'redo' => achRedo($D) && $live, 'owed' => 0, 'prev' => []];   /* 12 Dec 2026: set up again from the same link; payments owed (never pulled); earlier setups */
    foreach ((array) ($A['plan'] ?? []) as $p) { if (!is_array($p) || !isset($p['k'])) continue; $P = $A['pulls'][(string) $p['k']] ?? [];
        $o['pays'][] = ['k' => (int) $p['k'], 'due' => (string) $p['due'], 'amount' => (int) ($P['amount'] ?? $p['amount']), 'state' => (string) ($P['state'] ?? 'due'), 'doc' => (string) ($P['doc'] ?? ''), 'retryOn' => (string) ($P['retryOn'] ?? ''), 'tries' => (int) ($P['tries'] ?? 0), 'what' => (string) $p['what']]
            + (($P['state'] ?? '') === 'owed' || ($P['state'] ?? '') === 'skip' ? ['why' => (string) ($P['why'] ?? '')] : []);
        if (($P['state'] ?? '') === 'owed') $o['owed']++; }
    foreach ((array) ($A['prev'] ?? []) as $S) { if (!is_array($S)) continue; $paid = 0; $n = 0; foreach ((array) ($S['pulls'] ?? []) as $P) if (is_array($P) && ($P['state'] ?? '') === 'paid') { $paid += (int) ($P['amount'] ?? 0); $n++; }
        $o['prev'][] = ['at' => (int) ($S['at'] ?? 0), 'by' => (string) ($S['auth']['name'] ?? ''), 'last4' => (string) ($S['last4'] ?? ''), 'stop' => isset($S['stop']['at']) ? ['at' => (int) $S['stop']['at'], 'why' => (string) ($S['stop']['why'] ?? '')] : null, 'paidN' => $n, 'paid' => $paid]; }
    return $o;
}
function achAdmin(string $action, array $b, string $me): array {
    $did = (string) ($b['did'] ?? '');
    return dlLock(function () use ($action, $did, $b, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
        if ($action === 'achrecoff') { if (($D['pay']['rest']['kind'] ?? '') !== 'recurring') return ['error' => 'There is no repeating invoice on this proposal.', 'code' => 409];
            $D['pay']['rest']['stopped'] = ['at' => time(), 'by' => $me, 'hand' => 1]; }
        else { if (empty($D['ach'])) return ['error' => 'Autopay isn’t set up for this sponsor.', 'code' => 409];
            if ($action === 'achstop') { if (!empty($D['ach']['stop'])) return ['ok' => true, 'dup' => true]; $D['ach']['stop'] = ['at' => time(), 'by' => $me, 'why' => clean($b['why'] ?? '', 200)]; $D['ach']['on'] = false; }
            if ($action === 'achresume') { if (!empty($D['ach']['stop'])) return ['error' => 'Autopay was cancelled. The sponsor sets it up again from their link.', 'code' => 409];
                unset($D['ach']['paused']); foreach ($D['ach']['pulls'] as $k => $P) if (($P['state'] ?? '') === 'failed') { $D['ach']['pulls'][$k]['state'] = 'retry'; $D['ach']['pulls'][$k]['retryOn'] = date('Y-m-d', (int) strtotime(achToday() . ' +1 day')); $D['ach']['pulls'][$k]['resumed'] = ['at' => time(), 'by' => $me]; } } }
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => $action, 'did' => $did, 'by' => $me]); return ['ok' => true];
    });
}
