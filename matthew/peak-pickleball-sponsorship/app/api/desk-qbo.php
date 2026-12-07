<?php
/* QuickBooks Online for the sponsor deals (2026-11-30, Matthew: build 4 "Pay on the spot via QuickBooks Online (sandbox first)").
   On a saved proposal (since 1 Dec 2026 before any signature: Brandon's close order), Take payment finds or adds the sponsor as a QuickBooks customer, makes the invoice for the first payment (ACH and card
   allowed), reads its online pay link (shown on the tablet as a QR) and, for a monthly or quarterly plan, sets up the rest as a recurring
   invoice on the 1st (Nathan's process; autopay by ACH is switched on by the sponsor on the pay page, QuickBooks has no API for it). The page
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
const QB_SCOPE = 'com.intuit.quickbooks.accounting';
const QB_MINOR = '75';
function qbMock(): string { return in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? rtrim((string) getenv('DESK_QBO_MOCK'), '/') : ''; }
function qbApp(): ?array {
    $j = dlJ('qbo-app.json', null); if (!is_array($j)) return null;
    $id = (string) ($j['client_id'] ?? ''); $sc = (string) ($j['client_secret'] ?? ''); $ru = (string) ($j['redirect_uri'] ?? ''); $env = ($j['env'] ?? 'sandbox') === 'production' ? 'production' : 'sandbox';
    return $id !== '' && $sc !== '' && $ru !== '' ? ['id' => $id, 'secret' => $sc, 'redirect' => $ru, 'env' => $env] : null;
}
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
    $o = ['on' => $on, 'env' => (string) ($s['env'] ?? ''), 'company' => (string) ($s['company'] ?? ''), 'payOk' => $s['payOk'] ?? null];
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
        [$st, $j, $raw] = qbHttp($method, $url, ['Authorization: Bearer ' . $A['a'], 'Accept: application/json', 'Content-Type: application/json'], $body === null ? null : (string) json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        if ($st === 401 && $try === 0) { $A = qbAccess(true); if (isset($A['error'])) return $A; continue; }
        if ($st === 0) { qbErrLog($method . ' ' . $path, 0, 'no answer'); return ['error' => 'QuickBooks did not answer just now. Try again in a minute.']; }
        if ($st >= 400) { $f = $j['Fault']['Error'][0] ?? []; qbErrLog($method . ' ' . $path, $st, trim((string) ($f['Message'] ?? 'error') . '. ' . (string) ($f['Detail'] ?? '')), (string) ($f['code'] ?? '')); return ['error' => 'QuickBooks said: ' . mb_substr(trim((string) ($f['Message'] ?? 'error') . '. ' . (string) ($f['Detail'] ?? '')), 0, 300), 's' => $st, 'qcode' => (string) ($f['code'] ?? '')]; }
        return ['s' => $st, 'j' => is_array($j) ? $j : []];
    }
    return ['error' => 'QuickBooks refused the sign-in.'];
}
function qbQuery(string $sql): array { $x = qbApi('GET', '/query', null, ['query' => $sql]); return isset($x['error']) ? $x : ['rows' => $x['j']['QueryResponse'] ?? []]; }
function qbQ(string $s): string { return str_replace(["\\", "'"], ["\\\\", "\\'"], $s); }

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
    $ok = dlLock(function () use ($h, $state) { $s = dlJ('qbo-starts.json', []); if (!isset($s[$h]) || $s[$h]['exp'] < time()) return false; $s[$h]['state'] = hash('sha256', $state); dlW('qbo-starts.json', $s); return true; });
    if (!$ok) return ['error' => 'This connect link has expired or was already used. Ask Matthew for a new one.'];
    return ['url' => qbUrl('auth') . '?' . http_build_query(['client_id' => $a['id'], 'response_type' => 'code', 'scope' => QB_SCOPE, 'redirect_uri' => $a['redirect'], 'state' => $state])];
}
/** Intuit came back: the code for tokens, kept sealed */
function qbFinish(string $code, string $state, string $realm, string $err): array {
    $hs = hash('sha256', $state); $who = null;
    dlLock(function () use ($hs, &$who) { $s = dlJ('qbo-starts.json', []); foreach ($s as $k => $x) if (($x['state'] ?? '') === $hs && $x['exp'] >= time()) { $who = $x['by']; unset($s[$k]); } dlW('qbo-starts.json', $s); });
    if ($who === null) return ['error' => 'This sign-in is not one the desk started, or it expired. Ask Matthew for a new connect link.'];
    if ($err !== '') { dlLog(['t' => 'qbo-declined', 'err' => mb_substr($err, 0, 60)]); return ['error' => 'QuickBooks was not connected (' . $err . ').']; }
    if ($code === '' || !preg_match('/^\d{1,30}$/', $realm)) return ['error' => 'Intuit did not send the company back. Try the link again.'];
    $a = qbApp(); [$st, $j] = qbTokenCall(['grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => $a['redirect']]);
    if ($st !== 200 || empty($j['access_token']) || empty($j['refresh_token'])) { qbErrLog('token exchange', $st, (string) ($j['error'] ?? '')); }
    if ($st !== 200 || empty($j['access_token']) || empty($j['refresh_token'])) return ['error' => 'Intuit did not give the desk its keys (' . $st . '). Try the link again.'];
    $s = ['realm' => $realm, 'env' => $a['env'], 'by' => $who, 'at' => time()]; qbSaveTok($s, $j);
    $c = qbApi('GET', '/companyinfo/' . rawurlencode($realm)); $name = (string) ($c['j']['CompanyInfo']['CompanyName'] ?? '');
    if ($name !== '') { $s = qbState(); $s['company'] = $name; dlW('qbo.json', $s); }
    dlLog(['t' => 'qbo-connected', 'by' => $who, 'env' => $a['env']]);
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
    $inv = ['CustomerRef' => ['value' => $c['id']], 'BillEmail' => ['Address' => $email], 'TxnDate' => date('Y-m-d'), 'DueDate' => date('Y-m-d'), 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => false,
        'Line' => [$line($first, 'Peak Pickleball sponsorship, first payment: ' . $what . ' (' . $v['months'] . ' months from ' . date('M j, Y', strtotime($v['start'])) . ')')],
        'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v']];   /* to QuickBooks: the customer's business name and email, the invoice lines, a deal reference (Traverse's privacy policy) */
    $x = qbApi('POST', '/invoice', $inv); if (isset($x['error'])) return $x;
    $I = $x['j']['Invoice'] ?? []; $iid = (string) ($I['Id'] ?? ''); if ($iid === '') return ['error' => 'QuickBooks did not make the invoice.'];
    $g = qbApi('GET', '/invoice/' . rawurlencode($iid), null, ['include' => 'invoiceLink']); $link = (string) ($g['j']['Invoice']['InvoiceLink'] ?? '');
    $online = !empty($g['j']['Invoice']['AllowOnlineACHPayment']) || !empty($g['j']['Invoice']['AllowOnlineCreditCardPayment']);
    $pay = ['inv' => $iid, 'doc' => (string) ($I['DocNumber'] ?? ''), 'amount' => $first, 'email' => $email, 'name' => $email === $who['email'] ? $who['name'] : '', 'link' => preg_match('#^https://#', $link) ? $link : '', 'cust' => $c['id'], 'item' => $item, 'by' => $me, 'at' => time(), 'env' => (string) (qbState()['env'] ?? '')];
    $pay['payOk'] = $pay['link'] !== '' && $online; if (!$pay['payOk']) $pay['why'] = qbPaymentsOff();
    /* the rest: a recurring invoice on the 1st (monthly or quarterly), or the balance as one invoice (in full, after a deposit) */
    $rest = array_slice($v['schedule'], 1);
    if ($rest) {
        $amts = array_values(array_unique(array_column($rest, 'amount')));
        if ($v['plan'] === 'full' || count($rest) === 1) {
            $b2 = qbApi('POST', '/invoice', ['CustomerRef' => ['value' => $c['id']], 'BillEmail' => ['Address' => $email], 'TxnDate' => date('Y-m-d'), 'DueDate' => $rest[0]['date'], 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => false,
                'Line' => [$line((int) $rest[0]['amount'], 'Peak Pickleball sponsorship, balance: ' . $what)], 'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', balance']);
            $pay['rest'] = isset($b2['error']) ? ['ok' => false, 'why' => $b2['error']] : ['ok' => true, 'kind' => 'invoice', 'inv' => (string) ($b2['j']['Invoice']['Id'] ?? ''), 'due' => $rest[0]['date']];
        } else {
            $n = count($rest); $main = $rest[0]['amount'];
            /* 7 Dec 2026 (Matthew: "It doesnt need to repeat at the 1st it needs to repeat every 28 days"): monthly plans repeat every 28 days
               (QuickBooks: weekly, every 4 weeks) from the deposit's day, as the agreement says (desk-contracts.php, 4 Dec); no deposit: from
               today. A start already past moves on 28 days at a time, one payment fewer each time, so the last day stays the agreement's.
               Quarterly stays on the 1st, every three months, as its agreement says. */
            $sched = ['IntervalType' => 'Monthly', 'NumInterval' => 3, 'DayOfMonth' => 1, 'StartDate' => $rest[0]['date'], 'MaxOccurrences' => $n];
            if ($v['plan'] !== 'quarterly') {
                $P0 = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0));
                $d0 = $P0 ? (okDay((string) ($P0[0]['day'] ?? '')) ? (string) $P0[0]['day'] : date('Y-m-d', (int) $P0[0]['at'])) : date('Y-m-d');
                $k = 1; $today = date('Y-m-d');
                while ($k < $n && date('Y-m-d', (int) strtotime($d0 . ' +' . (28 * $k) . ' days')) <= $today) $k++;
                $s0 = date('Y-m-d', (int) strtotime($d0 . ' +' . (28 * $k) . ' days'));
                $sched = ['IntervalType' => 'Weekly', 'NumInterval' => 4, 'DayOfWeek' => date('l', (int) strtotime($s0)), 'StartDate' => $s0, 'MaxOccurrences' => $n - ($k - 1)];
            }
            $r = qbApi('POST', '/recurringtransaction', ['Invoice' => ['CustomerRef' => ['value' => $c['id']], 'BillEmail' => ['Address' => $email], 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => false, 'EmailStatus' => 'NeedToSend',
                'Line' => [$line((int) $main, 'Peak Pickleball sponsorship: ' . $what)], 'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'],
                'RecurringInfo' => ['Name' => mb_substr($D['company'] . ' sponsorship ' . $did, 0, 100), 'RecurType' => 'Automated', 'Active' => true,
                    'ScheduleInfo' => $sched]]]);
            $pay['rest'] = isset($r['error']) ? ['ok' => false, 'why' => $r['error'] . ' Set the ' . ($v['plan'] === 'quarterly' ? 'quarterly' : 'every-28-days') . ' invoice up in QuickBooks by hand.'] : ['ok' => true, 'kind' => 'recurring', 'id' => (string) ($r['j']['RecurringTransaction']['Invoice']['Id'] ?? $r['j']['Invoice']['Id'] ?? ''), 'n' => $n, 'from' => $rest[0]['date'], 'each' => $main, 'odd' => count($amts) > 1 ? (int) end($rest)['amount'] : 0];
        }
    }
    dlLock(function () use ($did, $pay) { $all = dlJ('deals.json', ['deals' => []]); $all['deals'][$did]['pay'] = $pay; dlW('deals.json', $all); $s = qbState(); if ($s) { $s['payOk'] = $pay['payOk']; dlW('qbo.json', $s); } });
    dlLog(['t' => 'invoice', 'did' => $did, 'by' => $me, 'inv' => $iid, 'amount' => $first, 'payOk' => $pay['payOk'], 'rest' => $pay['rest']['ok'] ?? null]);
    unset($pay['cust']); return ['ok' => true, 'pay' => $pay];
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
    $amt = dlDepTarget($v); $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
    $x = qbApi('POST', '/invoice', ['CustomerRef' => ['value' => $c['id']], 'BillEmail' => ['Address' => $email], 'TxnDate' => date('Y-m-d'), 'DueDate' => date('Y-m-d'), 'AllowOnlineACHPayment' => true, 'AllowOnlineCreditCardPayment' => true,
        'Line' => [['Amount' => round($amt / 100, 2), 'DetailType' => 'SalesItemLineDetail', 'Description' => mb_substr('Peak Pickleball sponsorship, deposit on the first payment: ' . $what, 0, 4000), 'SalesItemLineDetail' => ['ItemRef' => ['value' => $item], 'Qty' => 1, 'UnitPrice' => round($amt / 100, 2)]]],
        'PrivateNote' => 'Peak desk deal ' . $did . ' v' . $v['v'] . ', deposit']);
    if (isset($x['error'])) return $x;
    $I = $x['j']['Invoice'] ?? []; $iid = (string) ($I['Id'] ?? ''); if ($iid === '') return ['error' => 'QuickBooks did not make the invoice.'];
    $g = qbApi('GET', '/invoice/' . rawurlencode($iid), null, ['include' => 'invoiceLink']); $link = (string) ($g['j']['Invoice']['InvoiceLink'] ?? '');
    $online = !empty($g['j']['Invoice']['AllowOnlineACHPayment']) || !empty($g['j']['Invoice']['AllowOnlineCreditCardPayment']);
    $pay = ['inv' => $iid, 'doc' => (string) ($I['DocNumber'] ?? ''), 'amount' => $amt, 'email' => $email, 'name' => $email === $who['email'] ? $who['name'] : '', 'link' => preg_match('#^https://#', $link) ? $link : '', 'cust' => $c['id'], 'item' => $item, 'by' => $me, 'at' => time(), 'env' => (string) (qbState()['env'] ?? ''), 'part' => 'dep'];
    $pay['payOk'] = $pay['link'] !== '' && $online; if (!$pay['payOk']) $pay['why'] = qbPaymentsOff();
    dlLock(function () use ($did, $pay) { $all = dlJ('deals.json', ['deals' => []]); $all['deals'][$did]['dpay'] = $pay; dlW('deals.json', $all); });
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
        dlLock(function () use ($did, $tot, $me) {
            $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did]; if (!empty($D['dpay']['paid'])) return;
            $D['pays'][] = ['amount' => (int) round($tot * 100), 'how' => 'qbo', 'inv' => (string) $D['dpay']['inv'], 'by' => $me, 'at' => time(), 'day' => date('Y-m-d')]; $D['dpay']['paid'] = time(); dlPaidMark($D);
            $all['deals'][$did] = $D; dlW('deals.json', $all); dlLog(['t' => 'paid-qbo-deposit', 'did' => $did, 'amount' => (int) round($tot * 100)]);
        });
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
    $text = 'Hi ' . tmFirst($to === $who['email'] ? $who['name'] : '', '') . ",\n\nHere is the link to pay your " . ($K === 'dpay' ? 'Peak Pickleball sponsorship deposit invoice' : 'first Peak Pickleball sponsorship invoice') . " (" . dlUsd((int) $D['pay']['amount']) . "), " . ($K === 'dpay' ? 'by bank transfer (ACH) or card' : 'by bank transfer (ACH)') . ":\n" . $D['pay']['link'] . "\n\nThanks,";
    $x = dmSend('sponsor', $R, ['to' => $to, 'name' => $to === $who['email'] ? $who['name'] : '', 'subject' => 'Your Peak Pickleball sponsorship invoice', 'text' => $text], $me);
    if (empty($x['ok'])) return ['error' => (string) ($x['error'] ?? 'It did not send.')];
    dlLog(['t' => 'invoice-mailed', 'did' => $did, 'by' => $me, 'via' => 'desk']); return ['ok' => true, 'via' => 'desk', 'to' => $to] + $x;
}
