<?php
/* QuickBooks Online for the sponsor deals (2026-11-30, Matthew: build 4 "Pay on the spot via QuickBooks Online (sandbox first)").
   On a saved proposal (since 1 Dec 2026 before any signature: Brandon's close order), Take payment finds or adds the sponsor as a QuickBooks customer, makes the invoice for the first payment (ACH and card
   allowed), reads its online pay link (shown on the tablet as a QR) and, for a monthly or quarterly plan, sets up the rest as a recurring
   invoice on the 1st (Nathan's process; since 7 Dec 2026 every 28 days, and for a sponsor on ACH autopay none at all: desk-ach.php pulls each payment itself). The page
   asks the desk every few seconds whether the invoice is paid (qbCheckPaid: QuickBooks' balance is 0) and the deal is marked Paid.
   Nothing is emailed unless someone taps Email: QuickBooks' own invoice email, or a desk email from Peak Partnerships with the pay link.

   The app's keys: DATA_DIR/deals/qbo-app.json {client_id, client_secret, env: sandbox|production, redirect_uri} (0600; put there by
   tools/qbo-keys.sh from ~/.ssh/intuit-qbo.json; never in git or public_html). The connection: DATA_DIR/deals/qbo.json, the tokens sealed
   (AES-256-GCM with the deals key), like the email sender's Microsoft token. Connect: an admin makes a link (qbStart, valid 7 days) and opens
   it, or sends it to Nathan (Peak's QuickBooks admin), who approves it at Intuit; Intuit comes back to api/qbo-callback.php (the redirect URI
   registered with Intuit). The tests point every Intuit address at a stand-in (DESK_QBO_MOCK, command line and the test server only). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

/* 7 Dec 2026 (Matthew: "The deposit can be paid in any method but the remaining has to be paid via ACH only. And every payment going forward
   needs to be paid that way"): the deposit invoice allows ACH and card; the rest of the first payment, the balance and the recurring
   invoices allow ACH only (AllowOnlineCreditCardPayment false). */
/* 14 Dec 2026 (Matthew: "yes do all three", QuickBooks' own autopay): the invoices for the rest, the balance and the repeating ones allow card too
   now, as QuickBooks' autopay takes a card or a bank account; set this false to go back to ACH only on them. */
/* 15 Dec 2026 (Matthew: "Bank only"): back to the 7 Dec rule. The deposit invoice still takes any method; the rest of the first payment, the
   balance and every repeating invoice (a plan's, and an agreement of its own's monthly series) take bank transfer (ACH) only, so QuickBooks'
   Set up autopay on them is a bank autopay. Sponsor-facing words follow this (autopay page, pay-link email, the QR's line). */
const QB_CARD_REST = false;
const QB_SCOPE = 'com.intuit.quickbooks.accounting';
const QB_MINOR = '75';
function qbMock(): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? rtrim((string) getenv('DESK_QBO_MOCK'), '/') : ''; }
function qbApp(): ?array {
    $j = dlJ('qbo-app.json', null); if (!is_array($j)) return null;
    $id = (string) ($j['client_id'] ?? ''); $sc = (string) ($j['client_secret'] ?? ''); $ru = (string) ($j['redirect_uri'] ?? ''); $env = ($j['env'] ?? 'sandbox') === 'production' ? 'production' : 'sandbox';
    return $id !== '' && $sc !== '' && $ru !== '' ? ['id' => $id, 'secret' => $sc, 'redirect' => $ru, 'env' => $env, 'payments' => !empty($j['payments'])] : null;
}
/* 7 Dec 2026 (ACH autopay, desk-ach.php): "payments": true in qbo-app.json (once Intuit has the Payments scope on the app) makes the next
   connect link ask for QuickBooks Payments too; Nathan approves it. Without it the link asks for accounting only, as before. */
function qbScopes(): array { $a = qbApp(); return !empty($a['payments']) ? [QB_SCOPE, 'com.intuit.quickbooks.payment'] : [QB_SCOPE]; }
function qbUrl(string $what, string $env = 'sandbox'): string {
    $m = qbMock();
    return match ($what) {
        'auth' => ($m ?: 'https://appcenter.intuit.com') . '/connect/oauth2',
        'token' => ($m ?: 'https://oauth.platform.intuit.com') . '/oauth2/v1/tokens/bearer',
        'revoke' => ($m ?: 'https://developer.api.intuit.com') . '/v2/oauth2/tokens/revoke',
        default => ($m ?: ($env === 'production' ? 'https://quickbooks.api.intuit.com' : 'https://sandbox-quickbooks.api.intuit.com')) };
}
function qbSeal(array $d): string { $iv = random_bytes(12); $tag = ''; $ct = (string) openssl_encrypt((string) json_encode($d), 'aes-256-gcm', hash_hmac('sha256', 'qbo-enc', dlKey(), true), OPENSSL_RAW_DATA, $iv, $tag, 'peak-desk-qbo', 16); return 'q1.' . base64_encode($iv . $tag . $ct); }
function qbOpen(string $b): ?array {
    if (!str_starts_with($b, 'q1.')) return null; $raw = (string) base64_decode(substr($b, 3), true); if (strlen($raw) < 29) return null;
    $pt = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', hash_hmac('sha256', 'qbo-enc', dlKey(), true), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16), 'peak-desk-qbo');
    $j = is_string($pt) ? json_decode($pt, true) : null; return is_array($j) ? $j : null;
}
function qbState(): array { return dlJ('qbo.json', []); }
function qbOut(bool $admin): array {
    $s = qbState(); $on = !empty($s['tok']) && !empty($s['realm']);
    $o = ['on' => $on, 'env' => (string) ($s['env'] ?? ''), 'company' => (string) ($s['company'] ?? ''), 'payOk' => $s['payOk'] ?? null, 'payments' => $on && in_array('com.intuit.quickbooks.payment', (array) ($s['scopes'] ?? []), true)];
    if ($admin) $o += ['keys' => (bool) qbApp(), 'by' => (string) ($s['by'] ?? ''), 'at' => (int) ($s['at'] ?? 0), 'pending' => count(array_filter(dlJ('qbo-starts.json', []), fn($x) => ($x['exp'] ?? 0) > time())), 'appEnv' => qbApp()['env'] ?? ''];
    return $o;
}
/** one HTTP call: [status, decoded body or null, raw] */
function qbHttp(string $method, string $url, array $headers, ?string $body = null): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => $headers, CURLOPT_FOLLOWLOCATION => false]);
    /* 1 Dec 2026 (Intuit production questionnaire): keep Intuit's intuit_tid from every answer, so an error can be traced with Intuit support */
    $GLOBALS['qbTid'] = ''; curl_setopt($ch, CURLOPT_HEADERFUNCTION, function ($c, $h) { if (stripos($h, 'intuit_tid:') === 0) $GLOBALS['qbTid'] = mb_substr(trim(substr($h, 11)), 0, 80); return strlen($h); });
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $raw = curl_exec($ch); $st = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE); $err = curl_error($ch); curl_close($ch);
    if ($raw === false) return [0, null, $err];
    return [$st, json_decode((string) $raw, true), (string) $raw];
}
/** every QuickBooks error goes to deals.log with Intuit's intuit_tid (no tokens, no customer data: the status, the path, Intuit's own message and code) */
function qbErrLog(string $where, int $st, string $msg, string $code = ''): void {
    dlLog(['t' => 'qbo-error', 'where' => mb_substr(preg_replace('#/company/\d+#', '/company/…', $where), 0, 80), 'status' => $st, 'code' => mb_substr($code, 0, 20), 'msg' => mb_substr($msg, 0, 200), 'tid' => (string) ($GLOBALS['qbTid'] ?? '')]);
}
function qbTokenCall(array $form): array {
    $a = qbApp(); if (!$a) return [0, null, 'no app keys'];
    return qbHttp('POST', qbUrl('token'), ['Authorization: Basic ' . base64_encode($a['id'] . ':' . $a['secret']), 'Accept: application/json', 'Content-Type: application/x-www-form-urlencoded'], http_build_query($form));
}
function qbSaveTok(array $s, array $j): array {
    $now = time(); $s['tok'] = qbSeal(['a' => (string) $j['access_token'], 'ax' => $now + (int) ($j['expires_in'] ?? 3600) - 120, 'r' => (string) $j['refresh_token'], 'rx' => $now + (int) ($j['x_refresh_token_expires_in'] ?? 8640000)]);
    $s['refreshed'] = $now; dlW('qbo.json', $s); return $s;
}
/** a working access token, refreshed when old (under qbo.lock, so two pages never spend the same refresh token) */
function qbAccess(bool $force = false): array {
    $s = qbState(); $t = !empty($s['tok']) ? qbOpen((string) $s['tok']) : null; if (!$t || empty($s['realm'])) return ['error' => 'QuickBooks is not connected yet. An admin connects it in More, Proposals.'];
    if (!$force && $t['ax'] > time()) return ['a' => $t['a'], 'realm' => (string) $s['realm'], 'env' => (string) ($s['env'] ?? 'sandbox')];
    $fh = fopen(dlDir() . '/qbo.lock', 'c'); flock($fh, LOCK_EX);
    try {
        $s = qbState(); $t = qbOpen((string) ($s['tok'] ?? ''));
        if ($t && !$force && $t['ax'] > time()) return ['a' => $t['a'], 'realm' => (string) $s['realm'], 'env' => (string) ($s['env'] ?? 'sandbox')];
        if (!$t) return ['error' => 'QuickBooks is not connected yet.'];
        [$st, $j] = qbTokenCall(['grant_type' => 'refresh_token', 'refresh_token' => $t['r']]);
        if ($st !== 200 || empty($j['access_token'])) {
            qbErrLog('token refresh', $st, (string) ($j['error'] ?? ''), '');
            if ($st === 400 || $st === 401) { $s['lost'] = time(); dlW('qbo.json', $s); dlLog(['t' => 'qbo-refresh-refused', 'status' => $st]); return ['error' => 'QuickBooks refused the connection (it may have been disconnected in QuickBooks). An admin connects it again in More, Proposals.']; }
            return ['error' => 'QuickBooks did not answer just now. Try again in a minute.'];
        }
        $s = qbSaveTok($s, $j); return ['a' => (string) $j['access_token'], 'realm' => (string) $s['realm'], 'env' => (string) ($s['env'] ?? 'sandbox')];
    } finally { flock($fh, LOCK_UN); fclose($fh); }
}
/** one API call: ['s' => status, 'j' => body] or ['error' => words] */
function qbApi(string $method, string $path, ?array $body = null, array $q = []): array {
    $A = qbAccess(); if (isset($A['error'])) return $A;
    for ($try = 0; $try < 2; $try++) {
        $url = qbUrl('api', $A['env']) . '/v3/company/' . rawurlencode($A['realm']) . $path . '?' . http_build_query($q + ['minorversion' => QB_MINOR]);
        /* 14 Dec 2026: a POST with no body (only /invoice/<id>/send) goes as application/octet-stream with an empty body, as Intuit's
           "Send an invoice" reference shows; sent as application/json with no body, QuickBooks answered 500 NullPointerException */
        $bare = $body === null && $method === 'POST';
        [$st, $j, $raw] = qbHttp($method, $url, ['Authorization: Bearer ' . $A['a'], 'Accept: application/json', 'Content-Type: ' . ($bare ? 'application/octet-stream' : 'application/json')], $bare ? '' : ($body === null ? null : (string) json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)));
        if ($st === 401 && $try === 0) { $A = qbAccess(true); if (isset($A['error'])) return $A; continue; }
        if ($st === 0) { qbErrLog($method . ' ' . $path, 0, 'no answer'); return ['error' => 'QuickBooks did not answer just now. Try again in a minute.']; }
        if ($st >= 400) { $f = $j['Fault']['Error'][0] ?? []; qbErrLog($method . ' ' . $path, $st, trim((string) ($f['Message'] ?? 'error') . '. ' . (string) ($f['Detail'] ?? '')), (string) ($f['code'] ?? '')); return ['error' => 'QuickBooks said: ' . mb_substr(trim((string) ($f['Message'] ?? 'error') . '. ' . (string) ($f['Detail'] ?? '')), 0, 300), 's' => $st, 'qcode' => (string) ($f['code'] ?? '')]; }
        return ['s' => $st, 'j' => is_array($j) ? $j : []];
    }
    return ['error' => 'QuickBooks refused the sign-in.'];
}
function qbQuery(string $sql): array { $x = qbApi('GET', '/query', null, ['query' => $sql]); return isset($x['error']) ? $x : ['rows' => $x['j']['QueryResponse'] ?? []]; }
function qbQ(string $s): string { return str_replace(["\\", "'"], ["\\\\", "\\'"], $s); }

/* ---- invoice numbers (14 Dec 2026, Matthew: "yes do all three"; Nathan could not find "invoice 10594": that is QuickBooks' own Id, and the
   three invoices the desk had made had no number at all). Peak's QuickBooks has custom transaction numbers on (Preferences, SalesFormsPrefs.
   CustomTxnNumbers), and with that on QuickBooks gives an invoice made through the API no number: the desk must send DocNumber itself. Every
   invoice the desk makes gets the next number in Peak's own sequence: the highest numeric DocNumber among Peak's invoices + 1, read fresh just
   before each one (under qbo-doc.lock, so two at once never take the same number), once more on a duplicate-number error. Repeating-invoice
   templates get none: QuickBooks numbers each invoice it makes from a template itself (checked 14 Dec on Peak's own: the 1 Dec invoices from
   its templates are 1222 to 1230). The three made before this (Ids 10562, 10584, 10594) were left as they are: numbering them changes Peak's
   books, so Nathan numbers them. On the desk and in its messages an invoice is called by its number, or "no number yet", never by its Id. ---- */
/** an invoice's number for people: its DocNumber, or "no number yet" */
function qbDocOf(string $doc): string { return trim($doc) !== '' ? trim($doc) : 'no number yet'; }
/** whether Peak's QuickBooks numbers its own sales forms (custom transaction numbers on): true, false, or an error */
function qbCustomNums(): array {
    static $c = null; if ($c !== null) return $c;
    $p = qbApi('GET', '/preferences'); if (isset($p['error'])) return $p;
    return $c = ['on' => !empty($p['j']['Preferences']['SalesFormsPrefs']['CustomTxnNumbers'])];
}
/** the next invoice number in Peak's sequence: ['doc' => '1235'], ['doc' => ''] when QuickBooks numbers them itself, or an error */
function qbNextDoc(): array {
    $c = qbCustomNums(); if (isset($c['error'])) return ['error' => 'QuickBooks did not say how Peak numbers its invoices (' . $c['error'] . '). Nothing was made; try again.'];
    if (!$c['on']) return ['doc' => ''];
    $max = -1; $w = 0;
    for ($at = 1, $page = 0; $page < 50; $at += 1000, $page++) {
        $x = qbQuery('select Id, DocNumber from Invoice STARTPOSITION ' . $at . ' MAXRESULTS 1000'); if (isset($x['error'])) return ['error' => 'QuickBooks did not give Peak’s invoice numbers (' . $x['error'] . '). Nothing was made; try again.'];
        $rows = (array) ($x['rows']['Invoice'] ?? []);
        foreach ($rows as $I) { $d = trim((string) ($I['DocNumber'] ?? '')); if ($d !== '' && strlen($d) <= 18 && ctype_digit($d) && (int) $d >= $max) { $max = (int) $d; $w = max($w, strlen($d)); } }
        if (count($rows) < 1000) break;
    }
    $n = (string) ($max + 1); if ($max < 0) $n = '1001';   /* no numbered invoice at all: start a sequence */
    return ['doc' => strlen($n) < $w ? str_pad($n, $w, '0', STR_PAD_LEFT) : $n];
}
/** make an invoice with Peak's next number (POST /invoice): qbApi's answer, plus 'doc' */
function qbInvoiceNew(array $body): array {
    $fh = fopen(dlDir() . '/qbo-doc.lock', 'c'); if ($fh) flock($fh, LOCK_EX);
    try {
        for ($try = 0; $try < 2; $try++) {
            $n = qbNextDoc(); if (isset($n['error'])) return $n;
            if ($n['doc'] !== '') $body['DocNumber'] = $n['doc']; else unset($body['DocNumber']);
            $x = qbApi('POST', '/invoice', $body);
            /* QuickBooks' duplicate-number error (6140) when Peak's "warn on duplicate" is on: someone took that number in QuickBooks just now */
            if (isset($x['error']) && $try === 0 && $n['doc'] !== '' && (($x['qcode'] ?? '') === '6140' || stripos((string) $x['error'], 'Duplicate Document Number') !== false)) { dlLog(['t' => 'qbo-doc-dup', 'doc' => $n['doc']]); continue; }
            if (!isset($x['error'])) { $x['doc'] = (string) ($x['j']['Invoice']['DocNumber'] ?? $n['doc']); dlLog(['t' => 'qbo-doc', 'doc' => $x['doc'], 'inv' => (string) ($x['j']['Invoice']['Id'] ?? '')]); }
            return $x;
        }
        return ['error' => 'QuickBooks refused the invoice number twice. Nothing was made; try again.'];
    } finally { if ($fh) { flock($fh, LOCK_UN); fclose($fh); } }
}

/* ---- autopay is QuickBooks' own (14 Dec 2026, Matthew: "yes do all three"; desk-ach.php's API pulls are off): sponsors get QuickBooks'
   invoices (a repeating invoice for a plan, one-off invoices otherwise) with bank (ACH) payment on (card too, 14-15 Dec only), emailed by QuickBooks; they open the
   first one and tick Set up autopay, and QuickBooks charges each later one itself. Since 15 Dec bank (ACH) only after the deposit (QB_CARD_REST). The Accounting API can't read whether a sponsor has turned it
   on, so the desk says so instead of guessing. ---- */
const QB_AUTOPAY_LINE = 'You’ll get your invoices from QuickBooks. Open the first one and tick Set up autopay, and QuickBooks will pay each one for you.';
const QB_AUTOPAY_UNKNOWN = 'Autopay: ask the sponsor / see QuickBooks (QuickBooks doesn’t tell the desk whether it’s on).';
/** the sponsor's QuickBooks customer: the one the desk used, else found by name (read only); '' when there is none */
function qbDealCust(array $D): array {
    foreach ([$D['pay']['cust'] ?? '', $D['dpay']['cust'] ?? '', $D['ach']['cust'] ?? ''] as $c) if (preg_match('/^\d{1,20}$/', (string) $c)) return ['id' => (string) $c];
    $x = qbQuery("select Id, DisplayName from Customer where DisplayName = '" . qbQ((string) $D['company']) . "'"); if (isset($x['error'])) return $x;
    return ['id' => (string) ($x['rows']['Customer'][0]['Id'] ?? '')];
}
/** every QuickBooks invoice of the sponsor, newest first, with what was paid on it (Payments linked to it): number (never the Id), amount,
    balance, dates, state (paid, part, unpaid, late = unpaid past its due day), the payments; read only (dealqbinv: whoever sees the proposal) */
function qbDealInvoices(string $did): array {
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    if (empty(qbOut(false)['on'])) return ['error' => 'QuickBooks isn’t connected.', 'code' => 409];
    $c = qbDealCust($D); if (isset($c['error'])) return $c;
    $out = ['ok' => true, 'invoices' => [], 'autopay' => QB_AUTOPAY_UNKNOWN, 'today' => date('Y-m-d')];
    if ($c['id'] === '') return $out + ['why' => 'QuickBooks has no customer named ' . $D['company'] . ' yet.'];
    $x = qbQuery("select * from Invoice where CustomerRef = '" . $c['id'] . "' ORDERBY TxnDate DESC MAXRESULTS 200"); if (isset($x['error'])) return $x;
    $y = qbQuery("select * from Payment where CustomerRef = '" . $c['id'] . "' MAXRESULTS 500"); if (isset($y['error'])) return $y;
    $paid = [];
    foreach ((array) ($y['rows']['Payment'] ?? []) as $P) foreach ((array) ($P['Line'] ?? []) as $L) foreach ((array) ($L['LinkedTxn'] ?? []) as $T)
        if (($T['TxnType'] ?? '') === 'Invoice') $paid[(string) $T['TxnId']][] = ['day' => (string) ($P['TxnDate'] ?? ''), 'amount' => (int) round((float) ($L['Amount'] ?? 0) * 100), 'online' => in_array((string) ($P['TxnSource'] ?? ''), ['EInvoice', 'IntuitPayment'], true)];
    $today = date('Y-m-d');
    foreach ((array) ($x['rows']['Invoice'] ?? []) as $I) {
        $id = (string) ($I['Id'] ?? ''); $tot = (int) round((float) ($I['TotalAmt'] ?? 0) * 100); $bal = (int) round((float) ($I['Balance'] ?? 0) * 100); $due = (string) ($I['DueDate'] ?? '');
        $st = $bal <= 0 ? 'paid' : ($bal < $tot ? 'part' : 'unpaid'); $late = $bal > 0 && $due !== '' && $due < $today;
        $out['invoices'][] = ['doc' => qbDocOf((string) ($I['DocNumber'] ?? '')), 'numbered' => trim((string) ($I['DocNumber'] ?? '')) !== '', 'amount' => $tot, 'balance' => $bal, 'txn' => (string) ($I['TxnDate'] ?? ''), 'due' => $due,
            'state' => $st, 'late' => $late, 'pays' => $paid[$id] ?? [], 'repeating' => !empty($I['RecurDataRef']), 'desk' => str_contains((string) ($I['PrivateNote'] ?? ''), 'Peak desk deal ' . $did),
            'emailed' => (string) ($I['EmailStatus'] ?? '') === 'EmailSent'];
    }
    usort($out['invoices'], fn($a, $b) => strcmp($b['txn'], $a['txn']));
    $out['late'] = count(array_filter($out['invoices'], fn($i) => $i['late']));
    return $out;
}
/** whether the desk can make QuickBooks' repeating invoice for a signed sponsor now (14 Dec: moving a sponsor over to QuickBooks' autopay):
    '' when it can, else why not */
function qbRecurWhyNot(array $D): string {
    if (empty($D['signed'])) return 'It isn’t signed yet.';
    if (function_exists('achApiOn') && achApiOn()) return 'The desk’s own ACH pulls are on.';
    $r = $D['pay']['rest'] ?? null; if (is_array($r) && in_array((string) ($r['kind'] ?? ''), ['recurring', 'invoice'], true) && !empty($r['ok'])) return 'QuickBooks already has the invoices for the rest.';
    if ($M = dlCustomMonthly($D)) return (string) ($D['opStart']['day'] ?? '') === '' ? 'The Operational Start Date isn’t set yet, so the monthly dates aren’t known.' : (achSeries($D) ? '' : 'Nothing is left to invoice.');
    return count(array_slice((array) dlCloseVer($D)['schedule'], 1)) >= 2 ? '' : 'Nothing repeats on this plan.';
}
/** make it (an admin's tap, dealrecur; never through php desk.php as): the customer and product as Take payment would, then QuickBooks'
    repeating invoice(s) for the payments left (emailed by QuickBooks on each date, bank only since 15 Dec: QB_CARD_REST), kept as pay.rest */
/* 15 Dec 2026 (Matthew: "Yes, do all of it": Lux & Lav's and Active Nutrition's repeating invoices made through this path, from the server):
     php desk.php dealrecur <did> --preview              read only: the customer, the product, any repeating invoice QuickBooks already has for
                                                          that customer, and exactly what would be sent (each RecurringTransaction body)
     php desk.php dealrecur <did> --go "<his words>"     makes it, as Matthew Sharpe (server), his words kept on pay.rest and in the log
     php desk.php qbrecurlist <did>                       read only: the customer's repeating invoices as QuickBooks has them (read back)
   Never through php desk.php as (QuickBooks stays with Matthew; handleIn refuses it). Both refuse while QuickBooks already has an active
   repeating invoice for the same customer (no double billing): Nathan's own included. */
function qbDealRecur(array $b, string $me, bool $dry = false, string $go = ''): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    $why = qbRecurWhyNot($D); if ($why !== '') return ['error' => $why, 'code' => 409];
    if (empty(qbOut(false)['on'])) return ['error' => 'QuickBooks isn’t connected.', 'code' => 409];
    $who = dlEmailOf($D); $email = strtolower((string) ($D['signed']['billing'] ?? '')); if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $email = strtolower((string) ($D['pay']['email'] ?? $D['signed']['email'] ?? $who['email']));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['error' => 'No email for the invoices on this proposal.', 'code' => 409];
    $c = qbDealCust($D); if (isset($c['error'])) return $c; $cust = $c['id']; $newCust = $cust === '';
    $ex = $cust !== '' ? qbRecurExisting($cust) : ['list' => []]; if (isset($ex['error'])) return $ex;
    $live = array_values(array_filter($ex['list'], fn($r) => $r['active']));
    if ($live && !$dry) return ['error' => 'QuickBooks already has ' . count($live) . ' active repeating invoice' . (count($live) === 1 ? '' : 's') . ' for this customer (' . implode(', ', array_map(fn($r) => $r['name'], $live)) . '). Nothing made.', 'code' => 409];
    if ($dry) {
        $cu = []; if (!$newCust) { $g = qbApi('GET', '/customer/' . rawurlencode($cust)); if (isset($g['error'])) return $g; $C = $g['j']['Customer'] ?? [];
            $cu = ['id' => $cust, 'displayName' => (string) ($C['DisplayName'] ?? ''), 'companyName' => (string) ($C['CompanyName'] ?? ''), 'email' => (string) ($C['PrimaryEmailAddr']['Address'] ?? ''), 'active' => ($C['Active'] ?? true) !== false]; }
        $I = qbItems(); if (isset($I['error'])) return $I; $item = (string) ($D['pay']['item'] ?? $D['dpay']['item'] ?? '') ?: (string) $I['pick'];
        $iname = ''; foreach ($I['items'] as $it) if ($it['id'] === $item) $iname = $it['name'];
        $x = dlCustomMonthly($D) ? qbSeriesRecurring($D, $newCust ? '0' : $cust, $email, $item, true) : qbRestRecurring($D, $newCust ? '0' : $cust, $email, $item, true);
        return ['ok' => !empty($x['ok']), 'preview' => true, 'did' => $did, 'company' => (string) $D['company'], 'customer' => $newCust ? ['new' => true, 'would add' => (string) $D['company']] : $cu,
            'customerFrom' => $newCust ? 'none: a new QuickBooks customer would be added' : (preg_match('/^\d+$/', (string) ($D['pay']['cust'] ?? $D['dpay']['cust'] ?? $D['ach']['cust'] ?? '')) ? 'the desk’s own record (pay/dpay/ach cust)' : 'QuickBooks, by the exact name'),
            'email' => $email, 'item' => ['id' => $item, 'name' => $iname], 'existing' => $ex['list'], 'blocked' => $live ? 'an active repeating invoice exists for this customer' : '', 'make' => $x];
    }
    if ($newCust) { $n = qbCustomer((string) $D['company'], $email); if (isset($n['error'])) return $n; $cust = (string) $n['id']; }
    $item = (string) ($D['pay']['item'] ?? $D['dpay']['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return $I; $item = (string) $I['pick']; }
    $x = dlCustomMonthly($D) ? qbSeriesRecurring($D, $cust, $email, $item) : qbRestRecurring($D, $cust, $email, $item);
    if (empty($x['ok']) && empty($x['ids'])) return ['error' => (string) ($x['why'] ?? 'QuickBooks did not make it.'), 'code' => 409];
    $go = mb_substr(trim($go), 0, 300);
    dlLock(function () use ($did, $x, $me, $cust, $email, $item, $go) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return;
        $P = (array) ($all['deals'][$did]['pay'] ?? []); $was = $P['rest'] ?? null; $P['rest'] = $x + ['by' => $me, 'at' => time(), 'route' => 'qb-autopay'] + ($go !== '' ? ['go' => $go] : []) + (is_array($was) && ($was['kind'] ?? '') === 'autopay' ? ['wasAutopay' => time()] : []);
        $P += ['cust' => $cust, 'email' => $email, 'item' => $item]; $all['deals'][$did]['pay'] = $P; dlW('deals.json', $all); });
    dlLog(['t' => 'qbo-recurring', 'did' => $did, 'by' => $me, 'ok' => !empty($x['ok']), 'n' => count((array) ($x['ids'] ?? []))] + ($go !== '' ? ['go' => $go] : []));
    return ['ok' => !empty($x['ok']), 'rest' => $x];
}
/** the repeating invoices QuickBooks has for a customer (read only, 15 Dec 2026): name, active, amount, the schedule, next and last day, how many
    are left, ACH / card on, the email status, the desk's note */
function qbRecurExisting(string $cust): array {
    $x = qbQuery('select * from RecurringTransaction MAXRESULTS 1000'); if (isset($x['error'])) return $x;
    $out = [];
    foreach ((array) ($x['rows']['RecurringTransaction'] ?? []) as $R) {
        $I = is_array($R['Invoice'] ?? null) ? $R['Invoice'] : null; if (!$I || (string) ($I['CustomerRef']['value'] ?? '') !== $cust) continue;
        $ri = (array) ($I['RecurringInfo'] ?? []); $si = (array) ($ri['ScheduleInfo'] ?? []);
        $out[] = ['id' => (string) ($I['Id'] ?? ''), 'name' => (string) ($ri['Name'] ?? ''), 'active' => ($ri['Active'] ?? false) === true || ($ri['Active'] ?? '') === 'true', 'type' => (string) ($ri['RecurType'] ?? ''),
            'customer' => (string) ($I['CustomerRef']['name'] ?? ''), 'amount' => (int) round((float) ($I['TotalAmt'] ?? array_sum(array_map(fn($l) => (float) ($l['Amount'] ?? 0), array_filter((array) ($I['Line'] ?? []), fn($l) => ($l['DetailType'] ?? '') === 'SalesItemLineDetail')))) * 100),
            'interval' => trim((string) ($si['IntervalType'] ?? '') . ' every ' . (string) ($si['NumInterval'] ?? '') . ' ' . (string) ($si['DayOfWeek'] ?? (isset($si['DayOfMonth']) ? 'day ' . $si['DayOfMonth'] : ''))),
            'start' => (string) ($si['StartDate'] ?? ''), 'next' => (string) ($si['NextDate'] ?? ''), 'prev' => (string) ($si['PreviousDate'] ?? ''), 'max' => isset($si['MaxOccurrences']) ? (int) $si['MaxOccurrences'] : null,
            'remaining' => isset($si['RemainingOccurrences']) ? (int) $si['RemainingOccurrences'] : null, 'end' => (string) ($si['EndDate'] ?? ''),
            'ach' => !empty($I['AllowOnlineACHPayment']), 'card' => !empty($I['AllowOnlineCreditCardPayment']), 'emailStatus' => (string) ($I['EmailStatus'] ?? ''), 'billEmail' => (string) ($I['BillEmail']['Address'] ?? ''),
            'note' => (string) ($I['PrivateNote'] ?? '')];
    }
    return ['ok' => true, 'list' => $out];
}
/** php desk.php qbrecurlist <did>: the deal's QuickBooks customer and its repeating invoices (read only) */
function qbRecurList(string $did): array {
    $D = dlAll()[$did] ?? null; if (!$D) return ['error' => 'No such proposal.'];
    if (empty(qbOut(false)['on'])) return ['error' => 'QuickBooks isn’t connected.'];
    $c = qbDealCust($D); if (isset($c['error'])) return $c; if ($c['id'] === '') return ['ok' => true, 'did' => $did, 'customer' => null, 'list' => []];
    $g = qbApi('GET', '/customer/' . rawurlencode($c['id'])); $nm = isset($g['error']) ? '' : (string) ($g['j']['Customer']['DisplayName'] ?? '');
    $x = qbRecurExisting($c['id']); if (isset($x['error'])) return $x;
    return ['ok' => true, 'did' => $did, 'company' => (string) $D['company'], 'customer' => ['id' => $c['id'], 'displayName' => $nm], 'rest' => $D['pay']['rest'] ?? null, 'list' => $x['list']];
}
/** an agreement of its own with a monthly series (Zenith's): one monthly repeating invoice on its day, for the series payments still ahead */
function qbSeriesRecurring(array $D, string $cust, string $email, string $item, bool $dry = false): array {
    $M = dlCustomMonthly($D); $cu = dlCustom($D); $today = date('Y-m-d'); $left = array_values(array_filter(achSeries($D), fn($x) => (string) $x['due'] >= $today));
    if (!$left || !preg_match('/^\d{1,20}$/', $cust) || !preg_match('/^\d{1,20}$/', $item)) return ['ok' => false, 'why' => !$left ? 'No monthly payment is still ahead.' : 'No QuickBooks customer or product for the repeating invoice.'];
    $did = (string) $D['did']; $amt = round((int) $M['amount'] / 100, 2);
    $body = ['Invoice' => ['CustomerRef' => ['value' => $cust], 'BillEmail' => ['Address' => $email], 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => QB_CARD_REST, 'EmailStatus' => 'NeedToSend',
        'Line' => [['Amount' => $amt, 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr('Peak Pickleball ' . $cu['title'] . ', the ' . achSeriesFee($M), 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => $amt]]],
        'PrivateNote' => 'Peak desk deal ' . $did . ', monthly series',
        'RecurringInfo' => ['Name' => mb_substr($D['company'] . ' monthly ' . $did, 0, 100), 'RecurType' => 'Automated', 'Active' => true, 'ScheduleInfo' => ['IntervalType' => 'Monthly', 'NumInterval' => 1, 'DayOfMonth' => (int) $M['day'], 'StartDate' => (string) $left[0]['due'], 'MaxOccurrences' => count($left)]]]];   /* 15 Dec: bank only (QB_CARD_REST), as the plans */
    if ($dry) return ['ok' => true, 'dry' => true, 'kind' => 'recurring', 'n' => count($left), 'from' => (string) $left[0]['due'], 'each' => (int) $M['amount'], 'monthly' => true, 'bodies' => [$body]];
    $r = qbApi('POST', '/recurringtransaction', $body);
    if (isset($r['error'])) return ['ok' => false, 'why' => $r['error'] . ' Set the monthly invoice up in QuickBooks by hand.'];
    $id = (string) ($r['j']['RecurringTransaction']['Invoice']['Id'] ?? $r['j']['Invoice']['Id'] ?? '');
    return ['ok' => true, 'kind' => 'recurring', 'id' => $id, 'ids' => [$id], 'runs' => [['n' => count($left), 'each' => (int) $M['amount'], 'from' => (string) $left[0]['due']]], 'n' => count($left), 'from' => (string) $left[0]['due'], 'each' => (int) $M['amount'], 'monthly' => true];
}

/* ---- connecting (admins; Nathan through the link) ---- */
function qbStart(string $me): array {
    if (!qbApp()) return ['error' => 'The QuickBooks app keys are not on the server yet (Matthew is making them at Intuit).', 'code' => 409];
    $tok = bin2hex(random_bytes(16));
    dlLock(function () use ($tok, $me) { $a = array_filter(dlJ('qbo-starts.json', []), fn($x) => ($x['exp'] ?? 0) > time()); $a[hash('sha256', $tok)] = ['by' => $me, 'exp' => time() + 7 * 86400, 'at' => time()]; dlW('qbo-starts.json', $a); });
    dlLog(['t' => 'qbo-link', 'by' => $me]);
    return ['ok' => true, 'link' => DESK_URL . 'api/qbo-callback.php?start=' . $tok, 'days' => 7];
}
/** the start link: on to Intuit's sign-in with a fresh state */
function qbGoIntuit(string $tok): array {
    $a = qbApp(); if (!$a) return ['error' => 'The QuickBooks app keys are not on the server yet.'];
    $h = hash('sha256', $tok); $state = bin2hex(random_bytes(16));
    $ok = dlLock(function () use ($h, $state) { $s = dlJ('qbo-starts.json', []); if (!isset($s[$h]) || $s[$h]['exp'] < time()) return false; $s[$h]['state'] = hash('sha256', $state); $s[$h]['scopes'] = qbScopes(); dlW('qbo-starts.json', $s); return true; });
    if (!$ok) return ['error' => 'This connect link has expired or was already used. Ask Matthew for a new one.'];
    return ['url' => qbUrl('auth') . '?' . http_build_query(['client_id' => $a['id'], 'response_type' => 'code', 'scope' => implode(' ', qbScopes()), 'redirect_uri' => $a['redirect'], 'state' => $state])];
}
/** Intuit came back: the code for tokens, kept sealed */
function qbFinish(string $code, string $state, string $realm, string $err): array {
    $hs = hash('sha256', $state); $who = null; $scopes = [QB_SCOPE];
    dlLock(function () use ($hs, &$who, &$scopes) { $s = dlJ('qbo-starts.json', []); foreach ($s as $k => $x) if (($x['state'] ?? '') === $hs && $x['exp'] >= time()) { $who = $x['by']; $scopes = (array) ($x['scopes'] ?? [QB_SCOPE]); unset($s[$k]); } dlW('qbo-starts.json', $s); });
    if ($who === null) return ['error' => 'This sign-in is not one the desk started, or it expired. Ask Matthew for a new connect link.'];
    if ($err !== '') { dlLog(['t' => 'qbo-declined', 'err' => mb_substr($err, 0, 60)]); return ['error' => 'QuickBooks was not connected (' . $err . ').']; }
    if ($code === '' || !preg_match('/^\d{1,30}$/', $realm)) return ['error' => 'Intuit did not send the company back. Try the link again.'];
    $a = qbApp(); [$st, $j] = qbTokenCall(['grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => $a['redirect']]);
    if ($st !== 200 || empty($j['access_token']) || empty($j['refresh_token'])) { qbErrLog('token exchange', $st, (string) ($j['error'] ?? '')); }
    if ($st !== 200 || empty($j['access_token']) || empty($j['refresh_token'])) return ['error' => 'Intuit did not give the desk its keys (' . $st . '). Try the link again.'];
    $s = ['realm' => $realm, 'env' => $a['env'], 'by' => $who, 'at' => time(), 'scopes' => array_values(array_map('strval', $scopes))]; qbSaveTok($s, $j);
    $c = qbApi('GET', '/companyinfo/' . rawurlencode($realm)); $name = (string) ($c['j']['CompanyInfo']['CompanyName'] ?? '');
    if ($name !== '') { $s = qbState(); $s['company'] = $name; dlW('qbo.json', $s); }
    dlLog(['t' => 'qbo-connected', 'by' => $who, 'env' => $a['env'], 'scopes' => implode(' ', $scopes)]);
    return ['ok' => true, 'company' => $name, 'env' => $a['env']];
}
function qbDisconnect(string $me): array {
    $s = qbState(); $t = !empty($s['tok']) ? qbOpen((string) $s['tok']) : null; $a = qbApp();
    if ($t && $a) qbHttp('POST', qbUrl('revoke'), ['Authorization: Basic ' . base64_encode($a['id'] . ':' . $a['secret']), 'Accept: application/json', 'Content-Type: application/json'], (string) json_encode(['token' => $t['r']]));
    /* disconnecting deletes the stored connection keys (the privacy policy): the file goes, and any connect link not used yet */
    $fh = fopen(dlDir() . '/qbo.lock', 'c'); flock($fh, LOCK_EX); @unlink(dlDir() . '/qbo.json'); @unlink(dlDir() . '/qbo-starts.json'); flock($fh, LOCK_UN); fclose($fh);
    dlLog(['t' => 'qbo-disconnected', 'by' => $me]); return ['ok' => true];
}

/* ---- paying ---- */
function qbItems(): array {
    $x = qbQuery("select Id, Name, Type, Active from Item where Active = true MAXRESULTS 300"); if (isset($x['error'])) return $x;
    $it = []; foreach ($x['rows']['Item'] ?? [] as $i) if (in_array($i['Type'] ?? '', ['Service', 'NonInventory'], true)) $it[] = ['id' => (string) $i['Id'], 'name' => (string) $i['Name']];
    $pick = dlConf()['qboItem']; $def = '';
    foreach ($it as $i) if ($pick !== '' && strcasecmp($i['name'], $pick) === 0) $def = $i['id'];
    if ($def === '') foreach ($it as $i) if (stripos($i['name'], 'sponsor') !== false) { $def = $i['id']; break; }
    return ['items' => $it, 'pick' => $def];
}
function qbCustomer(string $name, string $email): array {
    $x = qbQuery("select Id, DisplayName from Customer where DisplayName = '" . qbQ($name) . "'"); if (isset($x['error'])) return $x;
    if (!empty($x['rows']['Customer'][0]['Id'])) return ['id' => (string) $x['rows']['Customer'][0]['Id'], 'new' => false];
    $c = qbApi('POST', '/customer', ['DisplayName' => mb_substr($name, 0, 100), 'CompanyName' => mb_substr($name, 0, 100), 'PrimaryEmailAddr' => ['Address' => $email]]);
    if (isset($c['error'])) return $c;
    return ['id' => (string) ($c['j']['Customer']['Id'] ?? ''), 'new' => true];
}
function qbPaymentsOff(): string { return 'QuickBooks made the invoice but gave no online pay link. That usually means QuickBooks Payments is not turned on in Peak’s QuickBooks (Settings, Account and settings, Payments), so sponsors can’t pay online yet. Nathan or Peak’s QuickBooks admin turns it on; until then send the invoice from QuickBooks or take a check.'; }
function qbTakePay(array $b, string $me): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    $pb = dlPayBlock($D); if ($pb !== '') return ['error' => $pb, 'code' => 409];
    if (($b['part'] ?? '') === 'dep') return qbTakeDeposit($D, $b, $me);   /* 3 Dec: Close this sponsor, step 1: the deposit as an invoice of its own */
    if (!empty($D['pay']['inv']) && empty($b['again'])) { $p = $D['pay']; unset($p['cust']); return ['ok' => true, 'pay' => $p]; }
    if (!empty($D['pay']['paid'])) return ['error' => 'The first payment is already in.', 'code' => 409];
    if (dlRestDue($D) <= 0 && (int) dlCloseVer($D)['totals']['first'] > 0) return qbRestOnly($D, $me);   /* 15 Dec 2026: the deposit covers the whole first payment: never invoiced again, only the rest */
    $item = (string) ($b['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return $I; $item = $I['pick']; }
    if (!preg_match('/^\d{1,20}$/', $item)) return ['error' => 'Pick the QuickBooks product for the invoice.'];
    /* the email for the invoice: one typed on the tap, else the signer's (a contract signed online gives a billing email, 2026-11-30), else the card's best contact (1 Dec: before signing) */
    $v = dlLast($D); $who = dlEmailOf($D); $typed = strtolower(clean($b['email'] ?? '', 160)); $email = filter_var($typed, FILTER_VALIDATE_EMAIL) ? $typed : $who['email'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['error' => 'Type the email the invoice goes to.'];
    $c = qbCustomer((string) $D['company'], $email); if (isset($c['error'])) return $c;
    if ($c['id'] === '') return ['error' => 'QuickBooks did not add the customer.'];
    $line = fn(int $cents, string $desc) => ['Amount' => round($cents / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr($desc, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($cents / 100, 2)]];
    $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines'])); $first = (int) $v['totals']['first'];
    $had = dlHad($D); if ($had > 0 && $had < $first) $first -= $had;   /* 3 Dec: a deposit recorded (or invoiced) already: the invoice is for the rest of the first payment */
    $inv = ['CustomerRef' => ['value' => $c['id']], 'BillEmail' => ['Address' => $email], 'TxnDate' => date('Y-m-d'), 'DueDate' => date('Y-m-d'), 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => QB_CARD_REST,
        'Line' => [$line($first, ($cu = dlCustom($D)) ? 'Peak Pickleball ' . $cu['title'] . ', the ' . dlCustomFee($cu) : 'Peak Pickleball sponsorship, first payment: ' . $what . ' (' . $v['months'] . ' months from ' . date('M j, Y', strtotime($v['start'])) . ')')],   /* 11 Dec 2026: an agreement of its own */
        'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v']];   /* to QuickBooks: the customer's business name and email, the invoice lines, a deal reference (Traverse's privacy policy) */
    $x = qbInvoiceNew($inv); if (isset($x['error'])) return $x;   /* 14 Dec 2026: with Peak's next invoice number */
    $I = $x['j']['Invoice'] ?? []; $iid = (string) ($I['Id'] ?? ''); if ($iid === '') return ['error' => 'QuickBooks did not make the invoice.'];
    $g = qbApi('GET', '/invoice/' . rawurlencode($iid), null, ['include' => 'invoiceLink']); $link = (string) ($g['j']['Invoice']['InvoiceLink'] ?? '');
    $online = !empty($g['j']['Invoice']['AllowOnlineACHPayment']) || !empty($g['j']['Invoice']['AllowOnlineCreditCardPayment']);
    $pay = ['inv' => $iid, 'doc' => (string) ($x['doc'] ?? $I['DocNumber'] ?? ''), 'amount' => $first, 'email' => $email, 'name' => $email === $who['email'] ? $who['name'] : '', 'link' => preg_match('#^https://#', $link) ? $link : '', 'cust' => $c['id'], 'item' => $item, 'by' => $me, 'at' => time(), 'env' => (string) (qbState()['env'] ?? '')];
    $pay['payOk'] = $pay['link'] !== '' && $online; if (!$pay['payOk']) $pay['why'] = qbPaymentsOff();
    /* the rest: a recurring invoice on the 1st (monthly or quarterly), or the balance as one invoice (in full, after a deposit) */
    $rx = qbRestMake($D, $v, $c['id'], $email, $item); if ($rx !== null) $pay['rest'] = $rx;   /* 15 Dec 2026: one maker, shared with qbRestOnly */
    dlLock(function () use ($did, $pay) { $all = dlJ('deals.json', ['deals' => []]); $all['deals'][$did]['pay'] = $pay; dlW('deals.json', $all); $s = qbState(); if ($s) { $s['payOk'] = $pay['payOk']; dlW('qbo.json', $s); } });
    dlLog(['t' => 'invoice', 'did' => $did, 'by' => $me, 'inv' => $iid, 'amount' => $first, 'payOk' => $pay['payOk'], 'rest' => $pay['rest']['ok'] ?? null]);
    unset($pay['cust']); return ['ok' => true, 'pay' => $pay];
}
/** the payments after the first, as Take payment makes them (15 Dec 2026: moved out of qbTakePay unchanged, for qbRestOnly too): the balance as
    one invoice (a plan with one payment after the first), the autopay record (only while the desk's own ACH pulls are on), else QuickBooks'
    repeating invoices (qbRestRecurring). null: nothing after the first payment. $dry: nothing sent, the bodies returned. */
function qbRestMake(array $D, array $v, string $cust, string $email, string $item, bool $dry = false): ?array {
    $rest = array_slice($v['schedule'], 1); if (!$rest) return null;
    $did = (string) $D['did']; $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
    $line = fn(int $cents, string $desc) => ['Amount' => round($cents / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr($desc, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($cents / 100, 2)]];
    if ($v['plan'] === 'full' || count($rest) === 1) {
        $body = ['CustomerRef' => ['value' => $cust], 'BillEmail' => ['Address' => $email], 'TxnDate' => date('Y-m-d'), 'DueDate' => $rest[0]['date'], 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => QB_CARD_REST,
            'Line' => [$line((int) $rest[0]['amount'], 'Peak Pickleball sponsorship, balance: ' . $what)], 'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', balance'];
        if ($dry) return ['ok' => true, 'dry' => true, 'kind' => 'invoice', 'due' => $rest[0]['date'], 'bodies' => [$body]];
        $b2 = qbInvoiceNew($body);
        return isset($b2['error']) ? ['ok' => false, 'why' => $b2['error']] : ['ok' => true, 'kind' => 'invoice', 'inv' => (string) ($b2['j']['Invoice']['Id'] ?? ''), 'doc' => (string) ($b2['doc'] ?? ''), 'due' => $rest[0]['date']];
    }
    if (function_exists('achLive') && achApiOn() && (!empty($D['ach']['on']) || (achLive() && achSwitch()['on']))) {   /* 14 Dec 2026: only while the desk's own ACH pulls are on (desk-ach.php achApiOn, off) */
        /* 7 Dec 2026 (ACH autopay, desk-ach.php): a sponsor on autopay never also gets the repeating invoice (no double billing); with
           Matthew's switch on, every new sponsor is asked to set autopay up, so it is held back, and made after all two days before the
           first payment if they never do (achHeldRecurring) */
        return ['ok' => true, 'kind' => 'autopay', 'n' => count($rest), 'each' => (int) $rest[0]['amount'], 'firstDue' => qbRestStart($D, $v, $rest)[0]];
    }
    return qbRestRecurring($D, $cust, $email, $item, $dry);
}
/** 15 Dec 2026 (Matthew: "yes fix the full deposit gap"): the deposit already covers the whole first payment (paid, or on its own invoice not
    paid yet: dlHad): no invoice for the first payment again (Take payment's "had < first" would have billed all of it twice), only the payments
    after it, made as after a half deposit (qbRestMake: the balance invoice, or QuickBooks' repeating invoices every 28 days / quarterly, bank
    only), kept as pay.rest with no pay.inv. An agreement of its own with a monthly series: qbSeriesRecurring once the Operational Start Date is
    set. Never while QuickBooks already has an active repeating invoice for the customer (no double billing), never twice (pay.rest), never
    before signing. 'none' => nothing is left to invoice (a plan with no payment after the first, a series not dated yet): no error.
    $dry: read only (customer, the guard, the bodies), nothing written anywhere. */
function qbRestOnly(array $D, string $me, bool $dry = false): array {
    $did = (string) $D['did']; $P0 = (array) ($D['pay'] ?? []); unset($P0['cust']);
    if (empty($D['signed'])) return ['error' => 'The first payment is in or on its invoice already; the invoices for the rest are made once they sign.', 'code' => 409];
    $r0 = $D['pay']['rest'] ?? null; if (is_array($r0) && (!empty($r0['ok']) || !empty($r0['ids']) || !empty($r0['inv']))) return ['ok' => true, 'pay' => $P0, 'same' => true];
    $v = dlCloseVer($D); $M = dlCustomMonthly($D); $none = fn(string $why) => ['ok' => true, 'none' => true, 'why' => $why, 'pay' => $P0];
    if ($M) { if (!okDay((string) ($D['opStart']['day'] ?? ''))) return $none('The Operational Start Date isn’t set yet, so the monthly dates aren’t known.');
        if (!array_filter(achSeries($D), fn($x) => (string) $x['due'] >= date('Y-m-d'))) return $none('No monthly payment is still ahead.'); }
    elseif (!array_slice((array) $v['schedule'], 1)) return $none('Nothing is left to invoice after the first payment.');
    $email = strtolower((string) ($D['signed']['billing'] ?? '')); if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $email = strtolower((string) ($D['pay']['email'] ?? $D['signed']['email'] ?? dlEmailOf($D)['email']));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $email = strtolower((string) ($D['dpay']['email'] ?? ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['error' => 'No email for the invoices on this proposal.', 'code' => 409];
    $c = qbDealCust($D); if (isset($c['error'])) return $c; $cust = (string) $c['id'];
    if ($cust !== '') { $ex = qbRecurExisting($cust); if (isset($ex['error'])) return $ex; $live = array_values(array_filter($ex['list'], fn($x) => $x['active']));
        if ($live) return ['error' => 'QuickBooks already has ' . count($live) . ' active repeating invoice' . (count($live) === 1 ? '' : 's') . ' for this customer (' . implode(', ', array_map(fn($x) => $x['name'], $live)) . '). Nothing made.', 'code' => 409, 'blocked' => true]; }
    $item = (string) ($D['pay']['item'] ?? $D['dpay']['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return $I; $item = (string) $I['pick']; }
    if (!preg_match('/^\d{1,20}$/', $item)) return ['error' => 'Pick the QuickBooks product for the invoice.'];
    if ($dry) { $x = $M ? qbSeriesRecurring($D, $cust !== '' ? $cust : '0', $email, $item, true) : qbRestMake($D, $v, $cust !== '' ? $cust : '0', $email, $item, true);
        return ['ok' => true, 'dry' => true, 'did' => $did, 'customer' => $cust !== '' ? $cust : 'new', 'item' => $item, 'make' => $x]; }
    if ($cust === '') { $n = qbCustomer((string) $D['company'], $email); if (isset($n['error'])) return $n; $cust = (string) $n['id']; if ($cust === '') return ['error' => 'QuickBooks did not add the customer.']; }
    $x = $M ? qbSeriesRecurring($D, $cust, $email, $item) : qbRestMake($D, $v, $cust, $email, $item);
    $x = (array) $x + ['by' => $me, 'at' => time(), 'route' => 'full-deposit'];
    $pay = null;
    dlLock(function () use ($did, $x, $cust, $email, $item, &$pay) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did])) return;
        $P = (array) ($all['deals'][$did]['pay'] ?? []); $P['rest'] = $x; $P += ['cust' => $cust, 'email' => $email, 'item' => $item]; $all['deals'][$did]['pay'] = $P; dlW('deals.json', $all); $pay = $P; });
    dlLog(['t' => 'invoice-rest-only', 'did' => $did, 'by' => $me, 'rest' => !empty($x['ok']), 'kind' => (string) ($x['kind'] ?? ''), 'n' => count((array) ($x['ids'] ?? []))]);
    if (empty($x['ok']) && empty($x['ids']) && empty($x['inv'])) return ['error' => (string) ($x['why'] ?? 'QuickBooks did not make the invoices for the rest.'), 'code' => 409];
    $pay = (array) $pay; unset($pay['cust']); return ['ok' => true, 'pay' => $pay];
}
/** the rest as QuickBooks' repeating invoices (monthly plans every 28 days from the deposit's day; quarterly on the 1st): the rest record.
    7 Dec 2026 (Matthew: "yes fix the intro price"): one repeating invoice per run of equal payments, chained by date, so an intro price
    (the first few lower, then the usual) and an odd last payment are billed at their own amounts. 'id' is the first, 'ids' all of them. */
function qbRestRecurring(array $D, string $cust, string $email, string $item, bool $dry = false): array {
    $did = (string) $D['did']; $v = dlCloseVer($D); $rest = array_slice($v['schedule'], 1); if (count($rest) < 2) return ['ok' => false, 'why' => 'Nothing repeats on this plan.'];
    if (!preg_match('/^\d{1,20}$/', $cust) || !preg_match('/^\d{1,20}$/', $item)) return ['ok' => false, 'why' => 'No QuickBooks customer or product for the repeating invoice. Set it up in QuickBooks by hand.'];
    $amts = array_values(array_unique(array_column($rest, 'amount')));
    $line = fn(int $cents, string $desc) => ['Amount' => round($cents / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr($desc, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($cents / 100, 2)]];
    $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
    $n = count($rest); $main = $rest[0]['amount']; $q = $v['plan'] === 'quarterly';
    /* 7 Dec 2026 (Matthew: "It doesnt need to repeat at the 1st it needs to repeat every 28 days"): monthly plans repeat every 28 days
       (QuickBooks: weekly, every 4 weeks) from the deposit's day, as the agreement says (desk-contracts.php, 4 Dec); no deposit: from
       today. A start already past moves on 28 days at a time, one payment fewer each time, so the last day stays the agreement's.
       Quarterly stays on the 1st, every three months, as its agreement says. */
    $runs = qbRestRuns($D, $v, $rest); $ids = []; $out = []; $bodies = [];
    foreach ($runs as $i => $R) {
        $sched = $q ? ['IntervalType' => 'Monthly', 'NumInterval' => 3, 'DayOfMonth' => 1, 'StartDate' => $R['from'], 'MaxOccurrences' => $R['n']]
            : ['IntervalType' => 'Weekly', 'NumInterval' => 4, 'DayOfWeek' => date('l', (int) strtotime($R['from'])), 'StartDate' => $R['from'], 'MaxOccurrences' => $R['n']];
        $nm = $D['company'] . ' sponsorship ' . $did; if (count($runs) > 1) $nm = mb_substr($D['company'], 0, 70) . ' sponsorship ' . $did . ' (' . ($i + 1) . ' of ' . count($runs) . ')';
        $body = ['Invoice' => ['CustomerRef' => ['value' => $cust], 'BillEmail' => ['Address' => $email], 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => QB_CARD_REST, 'EmailStatus' => 'NeedToSend',
            'Line' => [$line((int) $R['each'], 'Peak Pickleball sponsorship: ' . $what)], 'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . (count($runs) > 1 ? ', part ' . ($i + 1) . ' of ' . count($runs) : ''),
            'RecurringInfo' => ['Name' => mb_substr($nm, 0, 100), 'RecurType' => 'Automated', 'Active' => true, 'ScheduleInfo' => $sched]]];
        if ($dry) { $bodies[] = $body; $out[] = $R; continue; }   /* 15 Dec: the preview (qbDealRecur --preview) */
        $r = qbApi('POST', '/recurringtransaction', $body);
        if (isset($r['error'])) {
            $why = $r['error'] . ' Set the ' . ($q ? 'quarterly' : 'every-28-days') . ' invoice' . (count($runs) > 1 ? 's' : '') . ' up in QuickBooks by hand' . ($ids ? ' (part ' . ($i + 1) . ' of ' . count($runs) . ' on: ' . count($ids) . ' made already)' : '') . '.';
            return $ids ? ['ok' => false, 'why' => $why, 'kind' => 'recurring', 'id' => $ids[0], 'ids' => $ids, 'runs' => $out, 'n' => $n, 'from' => $rest[0]['date'], 'each' => $main] : ['ok' => false, 'why' => $why];
        }
        $ids[] = (string) ($r['j']['RecurringTransaction']['Invoice']['Id'] ?? $r['j']['Invoice']['Id'] ?? ''); $out[] = $R;
    }
    if ($dry) return ['ok' => true, 'dry' => true, 'kind' => 'recurring', 'runs' => $out, 'n' => $n, 'from' => $runs[0]['from'] ?? $rest[0]['date'], 'each' => $main, 'schedule' => array_values($rest), 'bodies' => $bodies];
    return ['ok' => true, 'kind' => 'recurring', 'id' => $ids[0] ?? '', 'ids' => $ids, 'runs' => $out, 'n' => $n, 'from' => $runs[0]['from'] ?? $rest[0]['date'], 'each' => $main, 'odd' => count($amts) > 1 && end($runs)['n'] === 1 && count($runs) > 1 ? (int) end($rest)['amount'] : 0];
}
/** the first repeating day and how many are left from it (monthly: every 28 days from the deposit's day, past days skipped) */
function qbRestStart(array $D, array $v, array $rest): array {
    if ($v['plan'] === 'quarterly' || count($rest) < 2) return [(string) ($rest[0]['date'] ?? ''), count($rest)];
    $n = count($rest); $P0 = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0));
    $d0 = $P0 ? (okDay((string) ($P0[0]['day'] ?? '')) ? (string) $P0[0]['day'] : date('Y-m-d', (int) $P0[0]['at'])) : date('Y-m-d');
    $k = 1; $today = date('Y-m-d');
    while ($k < $n && date('Y-m-d', (int) strtotime($d0 . ' +' . (28 * $k) . ' days')) <= $today) $k++;
    return [date('Y-m-d', (int) strtotime($d0 . ' +' . (28 * $k) . ' days')), $n - ($k - 1)];
}
/** the payments left, in runs of the same amount, each with its first day: [{n, each, from}] (7 Dec 2026, the intro price) */
function qbRestRuns(array $D, array $v, array $rest): array {
    [$s0, $left] = qbRestStart($D, $v, $rest); $q = $v['plan'] === 'quarterly';
    $todo = array_slice(array_values($rest), count($rest) - $left); $runs = [];
    foreach ($todo as $i => $p) {
        $day = $q ? (string) $p['date'] : date('Y-m-d', (int) strtotime($s0 . ' +' . (28 * $i) . ' days')); $a = (int) $p['amount'];
        if ($runs && $runs[count($runs) - 1]['each'] === $a) $runs[count($runs) - 1]['n']++; else $runs[] = ['n' => 1, 'each' => $a, 'from' => $day];
    }
    return $runs;
}
/* ---- a payment recorded by hand on the desk, into QuickBooks (7 Dec 2026, Matthew: "add cash/check invoices"; Nathan: "we would like
   invoices input, not one-time payment links ... one screen to see everything"). A check, cash, a card at the front desk, a bank transfer or
   other, recorded on the proposal while QuickBooks is connected: the payment is received in QuickBooks against the invoice already out for
   that part (the deposit's own invoice, the rest of the first payment, the balance) when one is open, else against a new invoice made for
   it (not emailed, no pay-online buttons), on the day it was paid. The desk's own record always saves first; if QuickBooks fails the
   proposal says so, with a Retry (dealpayqb). Through J.A.R.V.I.S. (php desk.php as) nothing goes to QuickBooks: it waits for a tap. ---- */
const QB_HAND = ['check', 'cash', 'card', 'transfer', 'other'];
function qbHandPay(string $did, int $i, string $me): array {
    $D = dlAll()[$did] ?? null; $p = $D['pays'][$i] ?? null; if (!$D || !is_array($p)) return ['error' => 'No such payment.', 'code' => 404];
    if (!in_array((string) ($p['how'] ?? ''), QB_HAND, true)) return ['error' => 'That payment came through QuickBooks already.', 'code' => 409];
    if (!empty($p['qb']['pay'])) return ['ok' => true, 'qb' => $p['qb'], 'same' => true];
    if (empty(qbOut(false)['on'])) return ['error' => 'QuickBooks is not connected.', 'code' => 409];
    $save = function (array $qb) use ($did, $i) { dlLock(function () use ($did, $i, $qb) { $all = dlJ('deals.json', ['deals' => []]); if (!isset($all['deals'][$did]['pays'][$i])) return;
        $all['deals'][$did]['pays'][$i]['qb'] = $qb;
        if (!empty($qb['pay']) && !empty($qb['part']) && !empty($qb['cleared'])) $all['deals'][$did][$qb['part']]['paid'] = $all['deals'][$did][$qb['part']]['paid'] ?? time();   /* its invoice is paid: never counted again by Take payment's check */
        dlW('deals.json', $all); }); };
    $fail = function (string $why) use ($save, $did, $i, $me) { $was = (array) (dlAll()[$did]['pays'][$i]['qb'] ?? []);   /* an invoice made already stays on it, for the Retry */
        $qb = array_intersect_key($was, ['inv' => 1, 'doc' => 1, 'made' => 1]) + ['err' => mb_substr($why, 0, 300), 'at' => time(), 'by' => $me]; $save($qb); dlLog(['t' => 'paid-qbo-hand-error', 'did' => $did, 'i' => $i]); return ['ok' => false, 'qb' => $qb, 'why' => $qb['err']]; };
    $amt = (int) $p['amount']; $day = dlPayDay($p); $how = (string) $p['how']; $v = dlCloseVer($D);
    $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
    /* the invoice already out for this part, if one is open */
    $inv = ''; $part = ''; $cust = ''; $bal = 0;
    if (!empty($p['qb']['inv'])) {   /* a Retry after the invoice was made: the same invoice */
        $g = qbApi('GET', '/invoice/' . rawurlencode((string) $p['qb']['inv'])); if (isset($g['error'])) return $fail($g['error']);
        $b = (int) round((float) ($g['j']['Invoice']['Balance'] ?? 0) * 100);
        if ($b > 0) { $inv = (string) $p['qb']['inv']; $cust = (string) ($g['j']['Invoice']['CustomerRef']['value'] ?? ''); $bal = $b; }
    }
    if ($inv === '') foreach ([['dpay', 'inv'], ['pay', 'inv'], ['pay', 'rest']] as [$k, $f]) {
        $id = $f === 'rest' ? ((($D['pay']['rest']['kind'] ?? '') === 'invoice') ? (string) ($D['pay']['rest']['inv'] ?? '') : '') : (string) ($D[$k][$f] ?? '');
        if ($id === '' || ($f !== 'rest' && !empty($D[$k]['paid']))) continue;
        $g = qbApi('GET', '/invoice/' . rawurlencode($id)); if (isset($g['error'])) return $fail($g['error']);
        $b = (int) round((float) ($g['j']['Invoice']['Balance'] ?? 0) * 100); if ($b <= 0) continue;
        $inv = $id; $part = $f === 'rest' ? '' : $k; $cust = (string) ($g['j']['Invoice']['CustomerRef']['value'] ?? ''); $bal = $b; break;
    }
    $made = !empty($p['qb']['made']) && $inv !== ''; $doc = $made ? (string) ($p['qb']['doc'] ?? '') : '';
    if ($inv === '') {
        $who = dlEmailOf($D); $email = (string) ($D['pay']['email'] ?? $D['dpay']['email'] ?? '') ?: (string) $who['email'];
        $cust = (string) ($D['pay']['cust'] ?? $D['dpay']['cust'] ?? '');
        if ($cust === '') { $c = qbCustomer((string) $D['company'], $email); if (isset($c['error'])) return $fail($c['error']); $cust = (string) $c['id']; if ($cust === '') return $fail('QuickBooks did not add the customer.'); }
        $item = (string) ($D['pay']['item'] ?? $D['dpay']['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return $fail($I['error']); $item = (string) $I['pick']; }
        if (!preg_match('/^\d{1,20}$/', $item)) return $fail('Pick the QuickBooks product for sponsor invoices (More, Proposals), then Retry.');
        $body = ['CustomerRef' => ['value' => $cust], 'TxnDate' => $day, 'DueDate' => $day, 'AllowOnlineACHPayment' => false, 'AllowOnlineCreditCardPayment' => false, 'EmailStatus' => 'NotSet',
            'Line' => [['Amount' => round($amt / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr('Peak Pickleball sponsorship, paid by ' . DL_HOW[$how] . ': ' . $what, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($amt / 100, 2)]]],
            'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', ' . DL_HOW[$how] . ' recorded by ' . (string) ($p['by'] ?? $me)];
        if (filter_var($email, FILTER_VALIDATE_EMAIL)) $body['BillEmail'] = ['Address' => $email];
        $x = qbInvoiceNew($body); if (isset($x['error'])) return $fail($x['error']);   /* 14 Dec 2026: with Peak's next invoice number */
        $inv = (string) ($x['j']['Invoice']['Id'] ?? ''); $doc = (string) ($x['doc'] ?? $x['j']['Invoice']['DocNumber'] ?? ''); if ($inv === '') return $fail('QuickBooks did not make the invoice.');
        $made = true; $bal = $amt;
        $save(['inv' => $inv, 'doc' => $doc, 'made' => true, 'at' => time(), 'by' => $me, 'err' => 'The invoice is in QuickBooks; the payment on it is not yet.']);
    }
    /* the payment method, when Peak's QuickBooks has one by that name (Cash, Check, ...); else the method goes in the memo */
    $names = ['check' => ['check', 'cheque'], 'cash' => ['cash'], 'card' => ['credit card', 'card'], 'transfer' => ['bank transfer', 'ach', 'eft', 'transfer'], 'other' => []][$how];
    $pm = ''; if ($names) { $m = qbQuery("select Id, Name from PaymentMethod"); foreach ((array) ($m['rows']['PaymentMethod'] ?? []) as $r) if (in_array(strtolower(trim((string) ($r['Name'] ?? ''))), $names, true)) { $pm = (string) $r['Id']; break; } }
    $note = trim((string) ($p['note'] ?? ''));
    $pb = ['CustomerRef' => ['value' => $cust], 'TotalAmt' => round($amt / 100, 2), 'TxnDate' => $day,
        'PrivateNote' => mb_substr('Peak desk deal ' . $did . ': ' . DL_HOW[$how] . ' recorded by ' . (string) ($p['by'] ?? $me) . ($note !== '' ? ' (' . $note . ')' : ''), 0, 4000),
        'Line' => [['Amount' => round(min($amt, $bal) / 100, 2), 'LinkedTxn' => [['TxnId' => $inv, 'TxnType' => 'Invoice']]]]];
    if ($pm !== '') $pb['PaymentMethodRef'] = ['value' => $pm];
    if ($how === 'check' && preg_match('/\b(?:#|no\.?|number)?\s*(\d{2,10})\b/i', $note, $cm)) $pb['PaymentRefNum'] = $cm[1];
    $y = qbApi('POST', '/payment', $pb); if (isset($y['error'])) return $fail($y['error']);
    $qb = ['inv' => $inv, 'doc' => $doc, 'made' => $made, 'pay' => (string) ($y['j']['Payment']['Id'] ?? ''), 'pm' => $pm !== '', 'part' => $part, 'cleared' => $amt >= $bal, 'at' => time(), 'by' => $me];
    $save($qb); dlLog(['t' => 'paid-qbo-hand', 'did' => $did, 'i' => $i, 'inv' => $inv, 'made' => $made, 'amount' => $amt, 'how' => $how]);
    return ['ok' => true, 'qb' => $qb];
}
/** Retry on the proposal (dealpayqb): the last hand payment QuickBooks didn't get, or the one asked for */
function qbHandRetry(array $b, string $me): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; if (!$D) return ['error' => 'No such proposal.', 'code' => 404];
    $i = isset($b['i']) ? (int) $b['i'] : -1;
    if ($i < 0) foreach ((array) ($D['pays'] ?? []) as $k => $p) if (in_array((string) ($p['how'] ?? ''), QB_HAND, true) && empty($p['qb']['pay'])) $i = (int) $k;
    if ($i < 0) return ['error' => 'Nothing waits for QuickBooks on this proposal.', 'code' => 409];
    return qbHandPay($did, $i, $me);
}

/** the deposit's own invoice (Close this sponsor, step 1): the deposit amount, no schedule after it (the rest is invoiced once they sign) */
function qbTakeDeposit(array $D, array $b, string $me): array {
    $did = (string) $D['did'];
    if (!empty($D['signed'])) return ['error' => 'It is signed: invoice the rest of the first payment instead.', 'code' => 409];
    if (!empty($D['dpay']['inv']) && empty($b['again'])) { $p = $D['dpay']; unset($p['cust']); return ['ok' => true, 'pay' => $p]; }
    if (array_sum(array_column((array) ($D['pays'] ?? []), 'amount')) > 0 || !empty($D['pay']['inv'])) return ['error' => 'A payment (or an invoice) is on this proposal already.', 'code' => 409];
    $item = (string) ($b['item'] ?? ''); if ($item === '') { $I = qbItems(); if (isset($I['error'])) return $I; $item = $I['pick']; }
    if (!preg_match('/^\d{1,20}$/', $item)) return ['error' => 'Pick the QuickBooks product for the invoice.'];
    $v = dlLast($D); $who = dlEmailOf($D); $typed = strtolower(clean($b['email'] ?? '', 160)); $email = filter_var($typed, FILTER_VALIDATE_EMAIL) ? $typed : $who['email'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['error' => 'Type the email the invoice goes to.'];
    $c = qbCustomer((string) $D['company'], $email); if (isset($c['error'])) return $c; if ($c['id'] === '') return ['error' => 'QuickBooks did not add the customer.'];
    $amt = dlDepTarget($v); $nw = function_exists('cfFlowWhy') && cfFlowWhy($D, ctAll())[0] === 'new';
    if ($nw) {   /* 13 Dec 2026: the new close's Take deposit bubble sends the amount (more than $0, at most the first payment); kept on the proposal */
        $f = (int) dlCloseVer($D)['totals']['first'];
        if (isset($b['amount']) && $b['amount'] !== '' && $b['amount'] !== null) { $x = cfDepIn($b['amount'], $f); if (isset($x['error'])) return $x; $amt = $x['amt']; } else $amt = cfDepAmt($D);
    }
    $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
    $x = qbInvoiceNew(['CustomerRef' => ['value' => $c['id']], 'BillEmail' => ['Address' => $email], 'TxnDate' => date('Y-m-d'), 'DueDate' => date('Y-m-d'), 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => true,
        'Line' => [['Amount' => round($amt / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr('Peak Pickleball sponsorship, deposit on the first payment: ' . $what, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($amt / 100, 2)]]],
        'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', deposit']);
    if (isset($x['error'])) return $x;
    $I = $x['j']['Invoice'] ?? []; $iid = (string) ($I['Id'] ?? ''); if ($iid === '') return ['error' => 'QuickBooks did not make the invoice.'];
    $g = qbApi('GET', '/invoice/' . rawurlencode($iid), null, ['include' => 'invoiceLink']); $link = (string) ($g['j']['Invoice']['InvoiceLink'] ?? '');
    $online = !empty($g['j']['Invoice']['AllowOnlineACHPayment']) || !empty($g['j']['Invoice']['AllowOnlineCreditCardPayment']);
    $pay = ['inv' => $iid, 'doc' => (string) ($x['doc'] ?? $I['DocNumber'] ?? ''), 'amount' => $amt, 'email' => $email, 'name' => $email === $who['email'] ? $who['name'] : '', 'link' => preg_match('#^https://#', $link) ? $link : '', 'cust' => $c['id'], 'item' => $item, 'by' => $me, 'at' => time(), 'env' => (string) (qbState()['env'] ?? ''), 'part' => 'dep'];
    $pay['payOk'] = $pay['link'] !== '' && $online; if (!$pay['payOk']) $pay['why'] = qbPaymentsOff();
    dlLock(function () use ($did, $pay, $nw) { $all = dlJ('deals.json', ['deals' => []]); $all['deals'][$did]['dpay'] = $pay; if ($nw) $all['deals'][$did]['ip']['dep']['amt'] = (int) $pay['amount'];
        /* 8 Dec 2026: a proposal made after this build gets "Send the welcome and agreement by themselves" on with its deposit link (desk-auto.php) */
        if (!isset($all['deals'][$did]['auto']) && function_exists('acNew') && acNew($all['deals'][$did])) $all['deals'][$did]['auto'] = ['on' => true, 'by' => 'default', 'at' => time()];
        dlW('deals.json', $all); });
    dlLog(['t' => 'invoice-deposit', 'did' => $did, 'by' => $me, 'inv' => $iid, 'amount' => $amt, 'payOk' => $pay['payOk']]);
    unset($pay['cust']); return ['ok' => true, 'pay' => $pay];
}
function qbCheckPaid(string $did, string $me, bool $dep = false): array {
    if ($dep) {
        $D = dlAll()[$did] ?? null; if (!$D || empty($D['dpay']['inv'])) return ['error' => 'No deposit invoice for this proposal yet.', 'code' => 404];
        if (!empty($D['dpay']['paid'])) return ['ok' => true, 'paid' => true];
        $x = qbApi('GET', '/invoice/' . rawurlencode((string) $D['dpay']['inv'])); if (isset($x['error'])) return $x;
        $I = $x['j']['Invoice'] ?? []; $bal = (float) ($I['Balance'] ?? -1); $tot = (float) ($I['TotalAmt'] ?? 0);
        if ($bal !== 0.0 || $tot <= 0) return ['ok' => true, 'paid' => false, 'balance' => $bal];
        $now = dlLock(function () use ($did, $tot, $me) {
            $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did]; if (!empty($D['dpay']['paid'])) return false;
            $D['pays'][] = ['amount' => (int) round($tot * 100), 'how' => 'qbo', 'inv' => (string) $D['dpay']['inv'], 'by' => $me, 'at' => time(), 'day' => date('Y-m-d')]; $D['dpay']['paid'] = time(); dlPaidMark($D);
            $all['deals'][$did] = $D; dlW('deals.json', $all); dlLog(['t' => 'paid-qbo-deposit', 'did' => $did, 'amount' => (int) round($tot * 100)]); return true;
        });
        if ($now && function_exists('acDepositIn')) { try { acDepositIn($did, 'qbo'); } catch (Throwable $e) { error_log('peak deposit notice: ' . $e->getMessage()); } }   /* 8 Dec: J.A.R.V.I.S. tells Matthew; the automatic close starts */
        return ['ok' => true, 'paid' => true];
    }
    $D = dlAll()[$did] ?? null; if (!$D || empty($D['pay']['inv'])) return ['error' => 'No invoice for this deal yet.', 'code' => 404];
    if (!empty($D['pay']['paid'])) return ['ok' => true, 'paid' => true];
    $x = qbApi('GET', '/invoice/' . rawurlencode((string) $D['pay']['inv'])); if (isset($x['error'])) return $x;
    $I = $x['j']['Invoice'] ?? []; $bal = (float) ($I['Balance'] ?? -1); $tot = (float) ($I['TotalAmt'] ?? 0);
    if ($bal !== 0.0 || $tot <= 0) return ['ok' => true, 'paid' => false, 'balance' => $bal];
    dlLock(function () use ($did, $tot, $me) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did]; if (!empty($D['pay']['paid'])) return;
        $D['pays'][] = ['amount' => (int) round($tot * 100), 'how' => 'qbo', 'inv' => (string) $D['pay']['inv'], 'by' => $me, 'at' => time()]; $D['pay']['paid'] = time();
        $all['deals'][$did] = $D; dlW('deals.json', $all); dlLog(['t' => 'paid-qbo', 'did' => $did, 'amount' => (int) round($tot * 100)]);
    });
    return ['ok' => true, 'paid' => true];
}
function qbPayMail(array $b, string $me): array {
    $did = (string) ($b['did'] ?? ''); $D = dlAll()[$did] ?? null; $K = ($b['part'] ?? '') === 'dep' ? 'dpay' : 'pay'; if (!$D || empty($D[$K]['inv'])) return ['error' => 'Take payment first.', 'code' => 409];
    $D['pay'] = $D[$K];   /* 3 Dec: the deposit's own invoice, or the first payment's */
    $who = dlEmailOf($D); $to = strtolower(clean($b['to'] ?? $who['email'], 160)); if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return ['error' => 'That email does not look right.'];
    if (($b['via'] ?? '') === 'qbo') {
        $x = qbApi('POST', '/invoice/' . rawurlencode((string) $D['pay']['inv']) . '/send', null, ['sendTo' => $to]); if (isset($x['error'])) return $x;
        dlLog(['t' => 'invoice-mailed', 'did' => $did, 'by' => $me, 'via' => 'qbo']); return ['ok' => true, 'via' => 'qbo', 'to' => $to];
    }
    if (empty($D['pay']['link'])) return ['error' => 'There is no pay link to send (QuickBooks Payments is off). Use QuickBooks’ own email instead.', 'code' => 409];
    $R = recs('sponsor')[$D['id']] ?? null; if (!$R) return ['error' => 'No such company.', 'code' => 404];
    $text = 'Hi ' . tmFirst($to === $who['email'] ? $who['name'] : '', '') . ",\n\nHere is the link to pay your " . ($K === 'dpay' ? 'Peak Pickleball sponsorship deposit invoice' : 'first Peak Pickleball sponsorship invoice') . " (" . dlUsd((int) $D['pay']['amount']) . "), " . ($K === 'dpay' || QB_CARD_REST ? 'by bank transfer (ACH) or card' : 'by bank transfer (ACH)') . ":\n" . $D['pay']['link'] . ($K === 'pay' && (!function_exists('achApiOn') || !achApiOn()) ? "\n\n" . QB_AUTOPAY_LINE : '') . "\n\nThanks,";
    $x = dmSend('sponsor', $R, ['to' => $to, 'name' => $to === $who['email'] ? $who['name'] : '', 'subject' => 'Your Peak Pickleball sponsorship invoice', 'text' => $text], $me);
    if (empty($x['ok'])) return ['error' => (string) ($x['error'] ?? 'It did not send.')];
    dlLog(['t' => 'invoice-mailed', 'did' => $did, 'by' => $me, 'via' => 'desk']); return ['ok' => true, 'via' => 'desk', 'to' => $to] + $x;
}
