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
     (POST /quickbooks/v4/payments/echecks, bankAccountOnFile, paymentMode WEB; a Request-Id per deal, payment and try, so a call repeated
     after a dropped connection never debits twice). An eCheck starts PENDING; once Intuit says SUCCEEDED the run records the QuickBooks
     payment against that invoice (CreditCardPayment.CreditChargeResponse.CCTransId = the eCheck id, ProcessPayment, TxnSource IntuitPayment,
     Intuit's way to link a Payments API transaction to its sale and the deposit), so Nathan sees the invoice and its payment together.
   - DECLINED (a return: NSF, closed account ...): the seller and Matthew get an alert; it is tried ONCE more, 3 days later; a second
     return (or a void) pauses autopay for that sponsor and alerts again. Nothing is ever retried a third time.
   - A sponsor on autopay never also gets QuickBooks' repeating invoice from Take payment (no double billing): qbTakePay leaves it out, and
     one made before autopay was set up is deleted in QuickBooks; until it is gone the run pulls nothing for that sponsor.
   Needs the Payments scope (com.intuit.quickbooks.payment) on the QuickBooks connection: qbo-app.json "payments": true asks for it on the
   next connect link (Nathan approves it), and qbo.json keeps the scopes Intuit was asked for.

   The master switch (deals/ach-switch.json, default OFF): only Matthew's own login turns it on (More, Proposals), never through
   php desk.php as. Production QuickBooks: the autopay page is closed and nothing is pulled while it is off. The sandbox (Intuit's test
   company) works without it, for testing.
   Kept on the deal (deals.json, 0600): ach = {on, cust, bank (Intuit's id), last4, acct, auth {name, title, email, at, ip, device, ua, v,
   words, th}, plan [{k, due, amount, inv?, skip?}], pulls {k: {state, inv, doc, amount, tries, echeck, status, retryOn, qpay, ...}}, paused?,
   stop?}. Every step is a line in deals.log (no bank data: Intuit's ids, amounts, states). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

const ACH_SCOPE = 'com.intuit.quickbooks.payment';
const ACH_AUTH_V = 'ach-2026-12-07';
const ACH_RETRY_DAYS = 3;          /* a returned debit is tried once more, this many days later */
const ACH_BASE = 'https://traverseplatforms.com/peak-autopay/';
const ACH_CANCEL_EMAIL = 'partnerships@peakpickleball.us';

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
function achLive(): bool { return achScope() && (achEnv() === 'sandbox' || (achSwitch()['on'] && achCaptcha() !== null)); }
/** the reason it isn't, in words for the desk */
function achWhyNot(): string {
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
    return $out;
}
/** the authorization the sponsor accepts, word for word (kept with their name, the time, IP, device and the version) */
function achWords(array $D, array $plan, string $company): string {
    $conf = function_exists('ctConf') ? ctConf() : ['peakLegal' => '']; $peak = trim((string) $conf['peakLegal']) !== '' ? (string) $conf['peakLegal'] . ' ("Peak")' : 'Peak Pickleball ("Peak")';
    $L = []; foreach ($plan as $p) if (empty($p['skip'])) $L[] = '- ' . ctDay((string) $p['due']) . ': ' . dlUsd((int) $p['amount']) . ($p['k'] === 0 ? ' (' . (dlCustom($D) ? (string) $p['what'] : 'the rest of the first payment') . ')' : '');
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

/* ---- the sponsor turns autopay on (api/autopay.php) ---- */
/** $in: typed, title, agree, acct, qbtok (Intuit's token from the browser), words (the text shown, checked against ours) */
function achSetup(string $did, array $in, string $ip, string $ua, string $device): array {
    $D = dlAll()[$did] ?? null; if (!$D || empty($D['signed'])) return ['why' => 'This agreement isn’t signed.'];
    if (!achLive()) return ['why' => 'Autopay isn’t open yet. Peak will send your invoices by email.'];
    if (!empty($D['ach']['on'])) return ['why' => 'Autopay is already on.'];
    $typed = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100); $tok = trim((string) ($in['qbtok'] ?? ''));
    if (mb_strlen($typed) < 3) return ['why' => 'Type your full name.'];
    if (empty($in['agree'])) return ['why' => 'Tick the box to authorize the debits.'];
    if ($tok === '' || strlen($tok) > 200 || !preg_match('#^[A-Za-z0-9+/=_.:-]+$#', $tok)) return ['why' => 'Your bank details did not reach Intuit. Check them and try again.'];
    $acct = in_array($in['acct'] ?? '', ['BUSINESS_CHECKING', 'BUSINESS_SAVINGS', 'PERSONAL_CHECKING', 'PERSONAL_SAVINGS'], true) ? (string) $in['acct'] : 'BUSINESS_CHECKING';
    $plan = achPlan($D, achToday()); if (!array_filter($plan, fn($p) => empty($p['skip']))) return ['why' => 'Nothing is left to pay under this agreement. Thank you!'];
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
        $D['ach'] = ['on' => true, 'cust' => $cust, 'bank' => $bank, 'last4' => $last4, 'acct' => $acct, 'auth' => $auth, 'plan' => $plan, 'pulls' => [], 'env' => achEnv(), 'at' => $auth['at']];
        foreach ($plan as $p) if (!empty($p['skip'])) $D['ach']['pulls'][(string) $p['k']] = ['state' => 'skip', 'why' => (string) $p['skip'], 'amount' => (int) $p['amount']];
        $all['deals'][$did] = $D; if (!dlW('deals.json', $all)) return ['why' => 'It could not be saved. Try again.'];
        return ['ok' => true];
    });
    if (empty($res['ok'])) return $res;
    dlLog(['t' => 'ach-on', 'did' => $did, 'name' => $typed, 'v' => ACH_AUTH_V, 'n' => count(array_filter($plan, fn($p) => empty($p['skip']))), 'env' => achEnv()]);
    achStopRecurring($did);
    achAlert($did, 'ach-on:' . $did, 'Autopay on: ' . $D['company'] . ' (' . $typed . ') set up ACH for ' . count(array_filter($plan, fn($p) => empty($p['skip']))) . ' payments.');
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
    $o = ['pulled' => 0, 'paid' => 0, 'declined' => 0, 'held' => 0, 'waiting' => 0, 'errors' => 0, 'why' => ''];
    if (empty(qbOut(false)['on'])) { $o['why'] = 'QuickBooks is not connected.'; return $o; }
    if (!achScope()) { $o['why'] = 'The connection has no Payments scope.'; return $o; }
    $can = achLive(); if (!$can) $o['why'] = 'Automatic ACH pulls are off (production): nothing new is pulled; eChecks already sent are still checked.';
    $today = achToday();
    foreach (dlAll() as $did => $D) {
        if (empty($D['ach'])) { if (empty($D['off'])) try { achHeldRecurring($D, $today); } catch (Throwable $e) { $o['errors']++; error_log('peak ach fallback: ' . $e->getMessage()); } continue; }
        foreach ((array) $D['ach']['plan'] as $p) {
            $k = (string) $p['k']; $D = dlAll()[$did]; $P = $D['ach']['pulls'][$k] ?? null; $st = (string) ($P['state'] ?? '');
            try {
                if ($st === 'sent') { $r = achCheck($D, $p, $P); $o[$r] = ($o[$r] ?? 0) + 1; continue; }
                if ($st === 'paid' && !empty($P['qpayErr'])) { achRecordPay($did, $k); continue; }
                if (in_array($st, ['paid', 'skip', 'failed', 'stopped'], true)) continue;
                if (empty($D['ach']['on']) || !empty($D['ach']['paused']) || !empty($D['ach']['stop']) || !empty($D['off'])) continue;   /* stopped or paused: eChecks already out are still checked above */
                if ($st === 'retry' && (string) ($P['retryOn'] ?? '') > $today) { $o['waiting']++; continue; }
                if ((string) $p['due'] > $today) continue;
                if (!$can) { $o['held']++; continue; }
                $rest = $D['pay']['rest'] ?? null;
                if (is_array($rest) && ($rest['kind'] ?? '') === 'recurring' && empty($rest['stopped'])) { $o['held']++; achAlert($did, 'ach-rec:' . $did, 'Autopay waits: delete the repeating QuickBooks invoice for ' . $D['company'] . ' by hand, then mark it gone on the proposal (no double billing).', true); continue; }
                $r = achPull($D, $p, $P ?? []); $o[$r] = ($o[$r] ?? 0) + 1;
            } catch (Throwable $e) { $o['errors']++; $o['why'] = mb_substr('Error: ' . $e->getMessage(), 0, 300); error_log('peak ach run: ' . $e->getMessage() . ' @' . $e->getLine()); dlLog(['t' => 'ach-error', 'did' => $did, 'k' => $k, 'err' => mb_substr($e->getMessage() . ' @' . $e->getLine(), 0, 200)]); }
        }
    }
    dlLog(['t' => 'ach-run', 'pulled' => $o['pulled'], 'paid' => $o['paid'], 'declined' => $o['declined'], 'held' => $o['held'], 'errors' => $o['errors']]);
    return $o;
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
    $did = (string) $D['did']; $k = (string) $p['k']; $amt = (int) $p['amount']; $A = $D['ach']; $v = dlCloseVer($D);
    $P += ['state' => 'inv', 'amount' => $amt, 'tries' => 0, 'due' => (string) $p['due']];
    $inv = (string) ($P['inv'] ?? $p['inv'] ?? '');
    if ($inv === '') {
        $item = (string) ($D['pay']['item'] ?? $D['dpay']['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return 'errors'; $item = (string) $I['pick']; }
        if (!preg_match('/^\d{1,20}$/', $item)) { achAlert($did, 'ach-item:' . $did, 'Autopay could not invoice ' . $D['company'] . ': pick the QuickBooks product for sponsor invoices (More, Proposals).', true); return 'errors'; }
        $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
        $email = (string) ($A['auth']['email'] ?? '') ?: (string) ($D['pay']['email'] ?? '');
        $body = ['CustomerRef' => ['value' => (string) $A['cust']], 'TxnDate' => achToday(), 'DueDate' => (string) $p['due'], 'AllowOnlineACHPayment' => false, 'AllowOnlineCreditCardPayment' => false, 'EmailStatus' => 'NotSet',
            'Line' => [['Amount' => round($amt / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr((($cu = dlCustom($D)) ? 'Peak Pickleball ' . $cu['title'] : 'Peak Pickleball sponsorship') . ', ' . $p['what'] . ' (autopay by ACH): ' . $what, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($amt / 100, 2)]]],
            'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', autopay ' . $k];
        if (filter_var($email, FILTER_VALIDATE_EMAIL)) $body['BillEmail'] = ['Address' => $email];
        $x = qbApi('POST', '/invoice', $body); if (isset($x['error'])) { dlLog(['t' => 'ach-invoice-error', 'did' => $did, 'k' => $k]); return 'errors'; }
        $inv = (string) ($x['j']['Invoice']['Id'] ?? ''); if ($inv === '') return 'errors';
        $P['inv'] = $inv; $P['doc'] = (string) ($x['j']['Invoice']['DocNumber'] ?? ''); $P['invAt'] = time(); achPullSave($did, $k, $P);
        dlLog(['t' => 'ach-invoice', 'did' => $did, 'k' => $k, 'inv' => $inv, 'amount' => $amt]);
    } else { $P['inv'] = $inv; }
    /* already paid another way (the pay link, a check): nothing is pulled */
    $g = qbApi('GET', '/invoice/' . rawurlencode($inv)); if (isset($g['error'])) return 'errors';
    $bal = (int) round((float) ($g['j']['Invoice']['Balance'] ?? -1) * 100);
    if ($bal === 0) { $P['state'] = 'skip'; $P['why'] = 'paid another way'; achPullSave($did, $k, $P); dlLog(['t' => 'ach-skip', 'did' => $did, 'k' => $k, 'inv' => $inv]); return 'waiting'; }
    if ($bal > 0 && $bal < $amt) $amt = $bal;
    $P['tries'] = (int) $P['tries'] + 1; $P['amount'] = $amt;
    $rid = achRid('echeck', $did, $k, (string) $P['tries'], (string) $A['bank']);
    $x = achApi('POST', '/quickbooks/v4/payments/echecks', ['amount' => number_format($amt / 100, 2, '.', ''), 'bankAccountOnFile' => (string) $A['bank'], 'paymentMode' => 'WEB',
        'description' => mb_substr((($cu = dlCustom($D)) ? 'Peak Pickleball ' . $cu['title'] : 'Peak Pickleball sponsorship') . ', ' . $p['what'] . ', QuickBooks invoice ' . ($P['doc'] ?? $inv), 0, 4000)], $rid);
    if (isset($x['error'])) {
        $s = (int) ($x['s'] ?? 0);
        if ($s === 0 || $s >= 500 || $s === 401) { $P['tries']--; $P['lastErr'] = ['at' => time(), 's' => $s]; achPullSave($did, $k, $P); return 'errors'; }   /* no answer: tried again next run, same Request-Id */
        $P['echeck'] = ''; $P['status'] = 'DECLINED'; $P['err'] = mb_substr((string) $x['error'], 0, 200); return achDeclined($D, $p, $P);
    }
    $P['echeck'] = (string) ($x['j']['id'] ?? ''); $P['status'] = strtoupper((string) ($x['j']['status'] ?? 'PENDING')); $P['sentAt'] = time(); $P['rid'] = $rid; $P['state'] = 'sent';
    achPullSave($did, $k, $P); dlLog(['t' => 'ach-echeck', 'did' => $did, 'k' => $k, 'inv' => $inv, 'echeck' => $P['echeck'], 'status' => $P['status'], 'amount' => $amt, 'try' => $P['tries']]);
    if ($P['status'] === 'SUCCEEDED') { achSucceeded($did, $k); return 'paid'; }
    if (in_array($P['status'], ['DECLINED', 'VOIDED'], true)) return achDeclined(dlAll()[$did], $p, $P);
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
    if (!$ok && (int) ($P['qpayErr']['n'] ?? 0) >= 1) achAlert($did, 'ach-qpay:' . $did . ':' . $k, 'Autopay: ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' came in by ACH, but QuickBooks did not take the payment record. Receive it against invoice ' . ($P['doc'] ?? $P['inv']) . ' by hand.', true);
}
/** returned: once more 3 days later; a second return (or a void) pauses autopay for this sponsor */
function achDeclined(array $D, array $p, array $P): string {
    $did = (string) $D['did']; $k = (string) $p['k']; $again = (int) $P['tries'] < 2 && ($P['status'] ?? '') === 'DECLINED';
    $P['declines'][] = ['at' => time(), 'status' => (string) ($P['status'] ?? ''), 'echeck' => (string) ($P['echeck'] ?? ''), 'err' => (string) ($P['err'] ?? '')]; unset($P['err']);
    if ($again) { $P['state'] = 'retry'; $P['retryOn'] = date('Y-m-d', (int) strtotime(achToday() . ' +' . ACH_RETRY_DAYS . ' days')); achPullSave($did, $k, $P); }
    else { $P['state'] = 'failed'; achPullSave($did, $k, $P, function (array &$X) { $X['ach']['paused'] = ['at' => time(), 'by' => 'autopay', 'why' => 'a payment was returned twice']; }); }
    dlLog(['t' => $again ? 'ach-returned' : 'ach-failed', 'did' => $did, 'k' => $k, 'status' => (string) ($P['status'] ?? ''), 'try' => (int) $P['tries']]);
    achAlert($did, 'ach-ret:' . $did . ':' . $k . ':' . (int) $P['tries'], $again
        ? 'ACH returned: ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' (' . $p['what'] . ') came back. Autopay tries it once more on ' . date('M j', (int) strtotime($P['retryOn'])) . '.'
        : 'ACH failed again: ' . $D['company'] . '’s ' . dlUsd((int) $P['amount']) . ' (' . $p['what'] . '). Autopay is paused for them; nothing more is pulled until an admin resumes it.');
    return 'declined';
}

/* ---- the desk (sellers and admins see it on the proposal; admins stop, resume and mark the repeating invoice gone) ---- */
/** what the page gets: no bank id, no IP, no device, no words */
function achOutOf(array $D): ?array {
    $A = $D['ach'] ?? null; $live = achLive();
    if (!is_array($A)) return !empty($D['signed']) && $live ? ['on' => false, 'url' => achUrl($D)] : (!empty($D['signed']) ? ['on' => false, 'closed' => achWhyNot()] : null);
    $o = ['on' => !empty($A['on']), 'last4' => (string) ($A['last4'] ?? ''), 'acct' => (string) ($A['acct'] ?? ''), 'by' => (string) ($A['auth']['name'] ?? ''), 'at' => (int) ($A['at'] ?? 0), 'env' => (string) ($A['env'] ?? ''),
        'paused' => $A['paused'] ?? null, 'stop' => $A['stop'] ?? null, 'held' => (($D['pay']['rest']['kind'] ?? '') === 'recurring' && empty($D['pay']['rest']['stopped'])), 'url' => achUrl($D), 'closed' => $live ? '' : achWhyNot(), 'pays' => []];
    foreach ((array) ($A['plan'] ?? []) as $p) { $P = $A['pulls'][(string) $p['k']] ?? [];
        $o['pays'][] = ['k' => (int) $p['k'], 'due' => (string) $p['due'], 'amount' => (int) ($P['amount'] ?? $p['amount']), 'state' => (string) ($P['state'] ?? 'due'), 'doc' => (string) ($P['doc'] ?? ''), 'retryOn' => (string) ($P['retryOn'] ?? ''), 'tries' => (int) ($P['tries'] ?? 0), 'what' => (string) $p['what']]; }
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
