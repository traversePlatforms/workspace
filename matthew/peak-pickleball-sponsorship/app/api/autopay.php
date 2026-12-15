<?php
/* The autopay page (2026-12-07, desk-ach.php explains): where a signed sponsor turns on ACH autopay for the payments after the deposit.
 * Public at https://links.peakpickleball.us/autopay/ (13 Dec; the old https://traverseplatforms.com/peak-autopay/ still works; a two-line index.php there requires this file), as the signing page is.
 *   ?d=<deal>&token=   the sponsor's link (in the signed-copy email and on the proposal): the payments with their days, the bank details,
 *                      the ACH authorization (its exact words, a typed name, a tick), Turn on autopay.
 * The bank details never reach this server: the inputs have no name, and the page's own script sends them to Intuit's token endpoint and
 * puts only Intuit's one-time token in the form. Kept with the authorization: name, title, time, IP, device, the words and their version.
 * Opening the page changes nothing (link scanners open every link); only the button (a POST with this page's own form token) saves. */
declare(strict_types=1);
require __DIR__ . '/desk-store.php';
require __DIR__ . '/tour-mail.php';
require __DIR__ . '/book-lib.php';
require __DIR__ . '/desk-email.php';
require __DIR__ . '/desk-deals.php';
require __DIR__ . '/desk-qbo.php';
require __DIR__ . '/desk-contracts.php';
require __DIR__ . '/desk-ach.php';
if (!defined('DESK_URL')) define('DESK_URL', 'https://traverseplatforms.com/peak-desk-28d38d/');
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
$q = $_GET; $ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
$nonce = base64_encode(random_bytes(12)); $cap = achCaptcha();
$tokOrigin = (string) preg_replace('#^(https?://[^/]+).*$#', '$1', achTokenUrl());
header('Content-Type: text/html; charset=utf-8'); header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-$nonce'" . ($cap ? ' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/' : '') . "; connect-src $tokOrigin; img-src data:"
    . ($cap ? '; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/' : '') . "; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
$page = function (string $title, string $inner) use ($h): void {
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Peak Pickleball: ', $h($title), '</title>',
        '<style>body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#F3F5F7;color:#231F20;padding:14px}main{max-width:640px;margin:3vh auto;background:#fff;border-radius:14px;padding:22px 24px;box-shadow:0 1px 4px rgba(0,0,0,.08);border-top:6px solid #23C5E2}',
        '.brand{margin:0 0 14px;padding-bottom:12px;border-bottom:4px solid #23C5E2}.brand img{display:block;height:26px;width:auto;max-width:100%}h1{font-size:22px;margin:0 0 6px;line-height:1.25}h2{font-size:17px;margin:22px 0 8px;padding-bottom:4px;border-bottom:2px solid #1F3D67}',
        'table.pays{border-collapse:collapse;width:100%;font-size:15px}table.pays td{padding:6px 8px;border-bottom:1px solid #E3E7EA}table.pays td:last-child{text-align:right;font-variant-numeric:tabular-nums}',
        'label{display:block;margin:12px 0 4px;font-weight:600}input,select{width:100%;box-sizing:border-box;font:inherit;padding:9px;border:1px solid #BAC1C7;border-radius:8px;background:#fff;color:#231F20}',
        '.two{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:560px){.two{grid-template-columns:1fr}main{padding:18px 16px}}small,.soft{color:#5D6670;font-size:13px}',
        '.auth{white-space:pre-wrap;font:14px/1.55 Georgia,"Times New Roman",serif;border:2px solid #1F3D67;border-radius:10px;padding:12px 14px;background:#F3F5F7}',
        '.agree{display:flex;gap:10px;align-items:flex-start;margin:16px 0 0;font-weight:500}.agree input{width:22px;height:22px;flex:none;margin-top:2px}',
        '.go{font:700 17px system-ui,sans-serif;background:#1F3D67;color:#fff;border:0;border-radius:10px;padding:13px 26px;cursor:pointer;margin-top:16px}.go:disabled{opacity:.5;cursor:default}',
        '.err{margin:0 0 12px;padding:9px 12px;border-radius:9px;background:#fdecea;color:#7a1d12}.ok{font-size:28px;font-weight:800;color:#1F3D67;margin:4px 0 8px}.lock{display:flex;gap:8px;align-items:center;color:#1F3D67;font-size:14px;margin:6px 0 0}</style>',
        '<body><main><p class="brand"><img src="data:image/png;base64,', CT_PEAK_LOGO_B64, '" alt="Peak Pickleball"></p><h1>', $h($title), '</h1>', $inner, '</main></body></html>';
    exit;
};
$phone = '<p style="margin:14px 0 0">Questions? Email ' . ACH_CANCEL_EMAIL . ' or call Peak at ' . BK_PHONE . '.</p>';
$D = achOpen((string) ($q['d'] ?? ''), (string) ($q['token'] ?? ''));
if (!$D) { http_response_code(404); $page('That link did not work', '<p style="margin:0">Reply to the email it came in, and Peak will send you a new one.</p>' . $phone); }
$company = achCompany($D);
$cu = dlCustom($D);   /* 11 Dec 2026: an agreement of its own (desk-contracts.php item 8): its one payment, its title */
/* 14 Dec 2026 (Matthew: "yes do all three"): autopay is QuickBooks' own now (desk-ach.php, the top). Every link, old or new, says so and asks
   for nothing: no bank form, no authorization. A sponsor who set up the desk's autopay before is told it no longer takes payments. */
if (!achApiOn()) $page('Your invoices come from QuickBooks', (!empty($D['ach']['on']) ? '<p style="margin:0 0 12px">Peak no longer takes ' . $h($company) . '’s payments from your bank account through this page, and nothing more will be taken here.</p>' : '')
    . '<p style="margin:0">' . $h(QB_AUTOPAY_LINE) . '</p><p class="soft" style="margin:12px 0 0">Each invoice comes by email from QuickBooks, for Peak Pickleball. You can pay it by bank transfer (ACH)' . (QB_CARD_REST ? ' or card' : '') . '. Peak never asks for your bank details by email.</p>' . $phone);
$payRows = function (array $rows) use ($h): string { $o = '<table class="pays">'; foreach ($rows as $r) $o .= '<tr><td>' . $h($r[0]) . '</td><td>' . $h($r[1]) . '</td></tr>'; return $o . '</table>'; };
$STATE = ['due' => 'Scheduled', 'inv' => 'Scheduled', 'sent' => 'Processing', 'paid' => 'Paid', 'skip' => 'Paid', 'retry' => 'Returned: trying once more', 'failed' => 'Returned', 'stopped' => 'Cancelled', 'owed' => 'Not taken automatically: Peak will be in touch'];

/* 11 Dec 2026, late: autopay on for the one-time fee only (set up before the monthly series was on the desk): the same link asks for the
   monthly series' authorization, from the bank account already on file (desk-ach.php achSeriesAuth) */
if (achSeriesNeeds($D)) {
    $M = dlCustomMonthly($D); $A = $D['ach']; $words = achSeriesWords($D, $company); $th = hash('sha256', $words);
    $ftok = substr(hash_hmac('sha256', 'achseries|' . $D['did'] . '|' . (int) $D['signed']['at'], dlKey()), 0, 24);
    $err = ''; $val = ['typed' => '', 'title' => (string) ($A['auth']['title'] ?? $D['signed']['title'] ?? '')];
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        foreach (array_keys($val) as $k) if (isset($_POST[$k])) $val[$k] = (string) $_POST[$k];
        if (!hash_equals($ftok, (string) ($_POST['ft'] ?? '')) || (string) ($_POST['website2'] ?? '') !== '') $page('That did not go through', '<p style="margin:0">Go back, reload the page and try again.</p>' . $phone);
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
        $ih = hash('sha256', 'ach|' . $ip); $tries = dlJ('ach-tries.json', []); $now = time();
        foreach ($tries as $k => $ts) { $tries[$k] = array_values(array_filter((array) $ts, fn($t) => $t > $now - 3600)); if (!$tries[$k]) unset($tries[$k]); }
        if (count($tries[$ih] ?? []) >= 10) $page('Too many tries', '<p style="margin:0">Wait a little and try again.</p>' . $phone);
        $tries[$ih][] = $now; dlW('ach-tries.json', $tries);
        if (!achCaptchaOk((string) ($_POST['g-recaptcha-response'] ?? ''), $ip)) $err = 'Tick “I’m not a robot” and try again.';
        else {
            $r = achSeriesAuth((string) $D['did'], $_POST + ['agree' => ''], $ip, $ua, dlDevice());
            if (!empty($r['ok'])) $page('Monthly payments authorized', '<p class="ok">Done. Thank you!</p><p style="margin:0">The ' . $h(achSeriesFee($M)) . ' is now taken by ACH from ' . $h($company) . '’s account ending ' . $h($r['last4'] ?: '····') . ', each payment on or after its date. QuickBooks keeps each invoice and its payment together for Peak.</p>'
                . '<h2>Your authorization</h2><div class="auth">' . $h($words) . '</div><p class="soft">Keep a copy: print this page or save it. This link shows your payments and this authorization any time.</p>'
                . '<p style="margin:14px 0 0">To cancel, email ' . ACH_CANCEL_EMAIL . ' at least 3 business days before a payment date.</p>' . $phone);
            $err = (string) ($r['why'] ?? 'That did not go through. Try again.');
        }
    }
    $rows = []; foreach ((array) $A['plan'] as $p) { $P = $A['pulls'][(string) $p['k']] ?? []; $rows[] = [ctDay((string) $p['due']) . ' (' . (string) $p['what'] . ')', dlUsd((int) ($P['amount'] ?? $p['amount'])) . ' · ' . ($STATE[$P['state'] ?? 'due'] ?? 'Scheduled')]; }
    $S = achSeries($D); $new = []; foreach ($S as $x) $new[] = [ctDay($x['due']) . ' (' . $x['what'] . ')', dlUsd($x['amount'])];
    if (!$S) $new[] = [ucfirst(achSeriesRule($M)) . ' (' . $M['n'] . ' payments; Peak emails you the dates once the start date is set)', dlUsd($M['amount']) . ' each'];
    $f = ($err !== '' ? '<p class="err" role="alert">' . $h($err) . '</p>' : '')
        . '<p style="margin:0">Autopay is on for ' . $h($company) . '’s ' . $h(dlCustomFee(dlCustom($D))) . ', from the account ending ' . $h($A['last4'] ?: '····') . '. Under ' . $h($company) . '’s ' . $h(dlCustom($D)['title']) . ' with Peak Pickleball, the ' . $h(achSeriesFee($M)) . ' follows. Authorize it below and each payment is taken from the same account on its date. You get no invoices to pay by hand.</p>'
        . '<h2>So far</h2>' . $payRows($rows) . '<h2>The monthly payments</h2>' . $payRows($new)
        . '<form method="post" id="af"><h2>Authorize the monthly payments</h2><div class="auth" id="words">' . $h($words) . '</div>'
        . '<div class="two"><div><label for="ty">Your full name</label><input id="ty" name="typed" maxlength="100" required autocomplete="name" value="' . $h($val['typed']) . '"></div><div><label for="ti">Your title</label><input id="ti" name="title" maxlength="100" autocomplete="organization-title" value="' . $h($val['title']) . '"></div></div>'
        . '<label class="agree"><input type="checkbox" name="agree" value="1" id="ag" required> <span>I authorize these ACH debits, as written above, for ' . $h($company) . '.</span></label>'
        . '<div style="position:absolute;left:-9999px" aria-hidden="true"><label>Leave this empty <input name="website2" tabindex="-1" autocomplete="off"></label></div>'
        . ($cap ? '<div class="g-recaptcha" data-sitekey="' . $h($cap['site']) . '" style="margin-top:14px"></div><script nonce="' . $h($nonce) . '" src="https://www.google.com/recaptcha/api.js" async defer></script>' : '')
        . '<input type="hidden" name="th" value="' . $h($th) . '"><input type="hidden" name="ft" value="' . $h($ftok) . '">'
        . '<button class="go" type="submit" id="go">Authorize the monthly payments</button></form>'
        . '<p class="soft" style="margin:14px 0 0">We keep your name and title, the time, your IP address, your device (the kind and the browser) and these exact words with your authorization.</p>'
        . '<p style="margin:14px 0 0">To change the bank account, email ' . ACH_CANCEL_EMAIL . '.</p>' . $phone;
    $page('Monthly payments for ' . $company, $f);
}
/* autopay already on (or cancelled): what happens next. 12 Dec 2026 (bug fix 1): once cancelled it can be set up again here (below), unless a
   payment from the earlier setup is still processing */
$redo = achRedo($D) && !achInFlight($D) && achLive();
if (!empty($D['ach']) && !$redo) {
    $A = $D['ach']; $rows = [];
    foreach ((array) $A['plan'] as $p) { $P = $A['pulls'][(string) $p['k']] ?? []; $rows[] = [ctDay((string) $p['due']) . ($p['k'] === 0 || ($cu && !empty($p['m'])) ? ' (' . ($cu ? (string) $p['what'] : 'rest of the first payment') . ')' : ''), dlUsd((int) ($P['amount'] ?? $p['amount'])) . ' · ' . ($STATE[$P['state'] ?? 'due'] ?? 'Scheduled')]; }
    if (!empty($A['stop'])) $page('Autopay is cancelled', '<p style="margin:0">Autopay for ' . $h($company) . ' was cancelled on ' . $h(date('F j, Y', (int) $A['stop']['at'])) . '. Peak will invoice the remaining payments by email.</p>'
        . (achInFlight($D) ? '<p style="margin:12px 0 0">A payment from it is still processing. Once it clears (a few days), you can set autopay up again from this link.</p>' : '') . $phone);
    $page('Autopay is on', '<p class="ok">Autopay is on.</p><p style="margin:0">' . $h($company) . '’s payments come from the ' . $h(strtolower(str_replace('_', ' ', (string) $A['acct']))) . ' account ending ' . $h($A['last4'] ?: '····') . ', authorized by ' . $h($A['auth']['name']) . ' on ' . $h(date('F j, Y', (int) $A['auth']['at'])) . '.</p>'
        . (!empty($A['paused']) ? '<p class="err" style="margin-top:12px">Autopay is paused because a payment was returned. Peak will be in touch.</p>' : '')
        . '<h2>Your payments</h2>' . $payRows($rows)
        . '<h2>Your authorization</h2><div class="auth">' . $h($A['auth']['words']) . '</div>' . (!empty($A['auth2']['words']) ? '<div class="auth" style="margin-top:10px">' . $h($A['auth2']['words']) . '</div>' : '')
        . '<p style="margin:14px 0 0">To cancel autopay or change the bank account, email ' . ACH_CANCEL_EMAIL . ' at least 3 business days before a payment date.</p>' . $phone);
}
if (!achLive()) $page('Autopay isn’t open yet', '<p style="margin:0">' . $h(QB_AUTOPAY_LINE) . '</p>' . $phone);
$plan = achPlan($D, achToday()); $todo = array_values(array_filter($plan, fn($p) => empty($p['skip']) && empty($p['owed'])));
$owedP = array_values(array_filter($plan, fn($p) => empty($p['skip']) && !empty($p['owed'])));   /* 12 Dec 2026 (bug fix 2): due before today: never taken by autopay */
if (!$todo && !dlCustomMonthly($D)) $page('Nothing left to pay', $owedP ? '<p style="margin:0">Nothing is left for autopay to take under ' . $h($company) . '’s agreement. Peak will be in touch about the payment' . (count($owedP) > 1 ? 's' : '') . ' still owed.</p>' . $phone : '<p style="margin:0">Every payment under ' . $h($company) . '’s agreement is in. Thank you!</p>' . $phone);
$words = achWords($D, $plan, $company); $th = hash('sha256', $words);
$ftok = substr(hash_hmac('sha256', 'achform|' . $D['did'] . '|' . (int) $D['signed']['at'], dlKey()), 0, 24);
$err = ''; $val = ['typed' => '', 'title' => (string) ($D['signed']['title'] ?? ''), 'acct' => 'BUSINESS_CHECKING'];
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    foreach (array_keys($val) as $k) if (isset($_POST[$k])) $val[$k] = (string) $_POST[$k];
    if (!hash_equals($ftok, (string) ($_POST['ft'] ?? '')) || (string) ($_POST['website2'] ?? '') !== '') $page('That did not go through', '<p style="margin:0">Go back, reload the page and try again.</p>' . $phone);
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    /* at most 10 tries an hour from one address */
    $ih = hash('sha256', 'ach|' . $ip); $tries = dlJ('ach-tries.json', []); $now = time();
    foreach ($tries as $k => $ts) { $tries[$k] = array_values(array_filter((array) $ts, fn($t) => $t > $now - 3600)); if (!$tries[$k]) unset($tries[$k]); }
    if (count($tries[$ih] ?? []) >= 10) $page('Too many tries', '<p style="margin:0">Wait a little and try again.</p>' . $phone);
    $tries[$ih][] = $now; dlW('ach-tries.json', $tries);
    if (!achCaptchaOk((string) ($_POST['g-recaptcha-response'] ?? ''), $ip)) $err = 'Tick “I’m not a robot” and try again.';
    else {
        $r = achSetup((string) $D['did'], $_POST + ['agree' => ''], $ip, $ua, dlDevice());
        if (!empty($r['ok'])) $page('Autopay is on', '<p class="ok">Done. Thank you!</p><p style="margin:0">Autopay is on for ' . $h($company) . ' from the account ending ' . $h($r['last4'] ?: '····') . '. ' . (dlCustomMonthly($D) ? 'Each payment is debited on or after its date' : ($cu ? 'The payment is debited once, on or after its date' : 'Each payment is debited on its day')) . '; QuickBooks keeps the invoice and the payment together for Peak.</p>'
            . '<h2>Your authorization</h2><div class="auth">' . $h($words) . '</div><p class="soft">Keep a copy: print this page or save it. This link shows your payments and this authorization any time.</p>'
            . '<p style="margin:14px 0 0">To cancel, email ' . ACH_CANCEL_EMAIL . ' at least 3 business days before a payment date.</p>' . $phone);
        $err = (string) ($r['why'] ?? 'That did not go through. Try again.');
    }
}
$rows = []; foreach ($owedP as $p) $rows[] = [ctDay((string) $p['due']) . ' (owed from before autopay: not taken automatically, Peak will be in touch)', dlUsd((int) $p['amount'])];
foreach ($todo as $p) $rows[] = [ctDay((string) $p['due']) . ($p['k'] === 0 || ($cu && !empty($p['m'])) ? ' (' . ($cu ? (string) $p['what'] : 'the rest of the first payment') . ')' : ''), dlUsd((int) $p['amount'])];
$cuM = dlCustomMonthly($D);   /* 11 Dec 2026, late: the monthly series, its dates once the start date is set */
$v0 = (int) (array_values(array_filter($todo, fn($p) => (int) $p['k'] === 0))[0]['amount'] ?? 0);
if ($cuM && !achSeries($D)) $rows[] = ['Then ' . achSeriesRule($cuM) . ' (' . $cuM['n'] . ' payments; Peak emails you the dates once the start date is set)', dlUsd($cuM['amount']) . ' each'];
$opt = function (string $k, string $label) use ($h, $val) { return '<option value="' . $k . '"' . ($val['acct'] === $k ? ' selected' : '') . '>' . $h($label) . '</option>'; };
$f = ($err !== '' ? '<p class="err" role="alert">' . $h($err) . '</p>' : '')
    . ($redo ? '<p style="margin:0 0 12px">Autopay for ' . $h($company) . ' was cancelled on ' . $h(date('F j, Y', (int) $D['ach']['stop']['at'])) . '. You can set it up again below. A payment already made is never taken again.</p>' : '')
    . ($cuM ? '<p style="margin:0">Pay the ' . $h(dlCustomFee($cu)) . ' and the ' . $h(achSeriesFee($cuM)) . ' under ' . $h($company) . '’s ' . $h($cu['title']) . ' with Peak Pickleball by bank payment (ACH). ' . ($v0 ? 'The ' . $h(dlUsd((int) $v0)) . ' is taken from your bank account once; each ' : 'Each ') . $h(dlUsd($cuM['amount'])) . ' is taken on its date. You get no invoices to pay by hand.</p>'
    : ($cu ? '<p style="margin:0">Pay the ' . $h(dlCustomFee($cu)) . ' under ' . $h($company) . '’s ' . $h($cu['title']) . ' with Peak Pickleball by bank payment (ACH). It is taken from your bank account once, and you get no invoice to pay by hand.</p>'
        : '<p style="margin:0">Set up automatic bank payments (ACH) for ' . $h($company) . '’s Peak Pickleball sponsorship. Each payment is taken from your bank account on its day, and you get no invoices to pay by hand.</p>'))
    . '<h2>The payments</h2>' . $payRows($rows)
    . '<form method="post" id="af"><h2>Your bank account</h2>'
    . '<p class="lock">&#128274; <span>Your bank details go straight to Intuit (QuickBooks Payments), Peak’s payment processor. Peak never sees or keeps your account number.</span></p>'
    . '<label for="b-name">Name on the account</label><input id="b-name" maxlength="64" autocomplete="off" value="' . $h($company) . '">'
    . '<div class="two"><div><label for="b-rt">Routing number</label><input id="b-rt" inputmode="numeric" maxlength="9" autocomplete="off"></div>'
    . '<div><label for="b-ty">Account type</label><select id="b-ty" name="acct">' . $opt('BUSINESS_CHECKING', 'Business checking') . $opt('BUSINESS_SAVINGS', 'Business savings') . $opt('PERSONAL_CHECKING', 'Personal checking') . $opt('PERSONAL_SAVINGS', 'Personal savings') . '</select></div></div>'
    . '<div class="two"><div><label for="b-ac">Account number</label><input id="b-ac" inputmode="numeric" maxlength="17" autocomplete="off"></div>'
    . '<div><label for="b-ac2">Account number again</label><input id="b-ac2" inputmode="numeric" maxlength="17" autocomplete="off"></div></div>'
    . '<label for="b-ph">Phone for the account</label><input id="b-ph" type="tel" maxlength="20" autocomplete="tel" value="' . $h((string) preg_replace('/\D/', '', (string) ($D['signed']['phone'] ?? ''))) . '">'
    . '<h2>Authorize the payments</h2><div class="auth" id="words">' . $h($words) . '</div>'
    . '<div class="two"><div><label for="ty">Your full name</label><input id="ty" name="typed" maxlength="100" required autocomplete="name" value="' . $h($val['typed']) . '"></div><div><label for="ti">Your title</label><input id="ti" name="title" maxlength="100" autocomplete="organization-title" value="' . $h($val['title']) . '"></div></div>'
    . '<label class="agree"><input type="checkbox" name="agree" value="1" id="ag" required> <span>I authorize these ACH debits, as written above, for ' . $h($company) . '.</span></label>'
    . '<div style="position:absolute;left:-9999px" aria-hidden="true"><label>Leave this empty <input name="website2" tabindex="-1" autocomplete="off"></label></div>'
    . ($cap ? '<div class="g-recaptcha" data-sitekey="' . $h($cap['site']) . '" style="margin-top:14px"></div><script nonce="' . $h($nonce) . '" src="https://www.google.com/recaptcha/api.js" async defer></script>' : '')
    . '<input type="hidden" name="qbtok" id="qbtok"><input type="hidden" name="th" value="' . $h($th) . '"><input type="hidden" name="ft" value="' . $h($ftok) . '">'
    . '<button class="go" type="submit" id="go">Turn on autopay</button><p class="err" id="msg" hidden></p></form>'
    . '<p class="soft" style="margin:14px 0 0">We keep your name and title, the time, your IP address, your device (the kind and the browser) and these exact words with your authorization. Intuit keeps the bank account; Peak keeps only its last 4 digits.</p>'
    . '<script nonce="' . $h($nonce) . '">(function(){var f=document.getElementById("af"),m=document.getElementById("msg"),b=document.getElementById("go"),T=' . json_encode(achTokenUrl(), JSON_UNESCAPED_SLASHES) . ';'
    . 'function v(id){return document.getElementById(id).value.trim();}function bad(t){m.hidden=false;m.textContent=t;b.disabled=false;b.textContent="Turn on autopay";}'
    . 'function rtOk(r){if(!/^\d{9}$/.test(r))return false;var d=r.split("").map(Number);return (3*(d[0]+d[3]+d[6])+7*(d[1]+d[4]+d[7])+(d[2]+d[5]+d[8]))%10===0;}'
    . 'f.addEventListener("submit",function(e){if(document.getElementById("qbtok").value)return;e.preventDefault();m.hidden=true;'
    . 'var nm=v("b-name"),rt=v("b-rt").replace(/\D/g,""),ac=v("b-ac").replace(/\D/g,""),ac2=v("b-ac2").replace(/\D/g,""),ph=v("b-ph").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");'
    . 'if(!nm)return bad("Type the name on the account.");if(!rtOk(rt))return bad("That routing number doesn’t look right (9 digits).");if(ac.length<4||ac.length>17)return bad("Type the account number (4 to 17 digits).");'
    . 'if(ac!==ac2)return bad("The two account numbers don’t match.");if(ph.length!==10)return bad("Type a 10-digit phone number.");if(!document.getElementById("ag").checked)return bad("Tick the box to authorize the debits.");if(v("ty").length<3)return bad("Type your full name.");'
    . 'b.disabled=true;b.textContent="Saving…";'
    . 'fetch(T,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bankAccount:{name:nm.slice(0,64),routingNumber:rt,accountNumber:ac,accountType:document.getElementById("b-ty").value,phone:ph}})})'
    . '.then(function(r){return r.json().then(function(j){return [r.ok,j];});}).then(function(x){if(!x[0]||!x[1].value)return bad("Intuit could not check that bank account. Check the numbers and try again.");'
    . '["b-rt","b-ac","b-ac2"].forEach(function(id){document.getElementById(id).value="";});document.getElementById("qbtok").value=x[1].value;f.submit();})'
    . '.catch(function(){bad("Intuit did not answer. Check your connection and try again.");});});})();</script>' . $phone;
$page('Autopay for ' . $company, $f);
