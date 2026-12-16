<?php
/* The signing page (2026-11-30, desk-contracts.php explains): where a contract's link lands. Public at https://traverseplatforms.com/peak-sign/
 * (a two-line index.php there requires this file), as the booking page is. Peak-branded, nothing of the desk on it.
 *   ?c=<contract>&token=   the sponsor's link: the agreement, their company's details, a typed name and a drawn signature, I agree
 *   ?pdf=<contract>&token= the signed PDF (the link in the signed copy's email)
 *   ?cs=<contract>&token=  Peak's countersign link (only when Peak's signature is "A person countersigns")
 *   ?adopt=<id>&token=     3 Dec 2026: Peak's signer adopts a signature once, for "Automatic signature" (what it is for, name, title, the
 *                          drawn signature, the authorization tick; desk-contracts.php ctAdopt)
 * 3 Dec 2026: the Sponsorship Terms the contract was sent with, as a link (a new tab) above the agreement, and a second tick to sign:
 * "I have read and agree to the Sponsorship Terms dated ...". 
 * Opening it only logs a view (link scanners open every link); only the Sign button (a POST with this page's own token) signs. */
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

/* the signed PDF */
if (isset($q['pdf'])) {
    $o = ctOpen((string) $q['pdf'], (string) ($q['token'] ?? ''), 'pdf');
    if (isset($o['c']) && !empty($o['c']['pdf']) && is_file(dlDir() . '/' . $o['c']['pdf'])) ctStream(dlDir() . '/' . $o['c']['pdf'], (ctCu($o['c']) ? 'Peak-agreement-' : 'Peak-sponsorship-agreement-') . preg_replace('/[^a-z0-9]+/i', '-', (string) $o['c']['company']));
    http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); echo 'Not found. Reply to the email this link came in, and Peak will send it again.'; exit;
}

$nonce = base64_encode(random_bytes(12));
header('Content-Type: text/html; charset=utf-8'); header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-$nonce'; img-src data:; font-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
$page = function (string $title, string $inner, bool $wide = false) use ($h): void {
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Peak Pickleball: ', $h($title), '</title>',
        '<style>body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#F3F5F7;color:#231F20;padding:14px}main{max-width:', $wide ? '780' : '560', 'px;margin:3vh auto;background:#fff;border-radius:14px;padding:22px 24px;box-shadow:0 1px 4px rgba(0,0,0,.08)}',
        '.brand{margin:0 0 14px;padding-bottom:12px;border-bottom:4px solid #23C5E2}.brand img{display:block;height:26px;width:auto;max-width:100%}main{border-top:6px solid #23C5E2}h1{font-size:22px;margin:0 0 6px;line-height:1.25}h2{font-size:17px;margin:22px 0 8px;padding-bottom:4px;border-bottom:2px solid #1F3D67}',
        '.sum{display:flex;flex-wrap:wrap;gap:8px 18px;background:#F3F5F7;border-radius:10px;padding:10px 14px;margin:10px 0}.sum b{display:block;font-size:18px}.sum span{font-size:13px;color:#5D6670}',
        '.doc{white-space:pre-wrap;font:14px/1.55 Georgia,"Times New Roman",serif;border:1px solid #BAC1C7;border-radius:10px;padding:14px 16px;max-height:60vh;overflow:auto;background:#FFFFFF}',
        '.doc.fmt{white-space:normal}.doc.fmt h3{font:700 14px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.02em;color:#1F3D67;margin:16px 0 6px;padding-bottom:3px;border-bottom:1px solid #BAC1C7}.doc.fmt h3:first-child{margin-top:0;font-size:16px;border:0}.doc.fmt p{margin:0 0 9px}.doc.fmt h4{font:700 14px/1.35 Georgia,"Times New Roman",serif;margin:10px 0 6px}.doc.fmt p.li{margin:0 0 5px 16px}.doc.fmt h3.cftitle{text-align:center;border:0}',
        'label{display:block;margin:12px 0 4px;font-weight:600}input,textarea{width:100%;box-sizing:border-box;font:inherit;padding:9px;border:1px solid #BAC1C7;border-radius:8px;background:#fff;color:#231F20}',
        '.two{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:560px){.two{grid-template-columns:1fr}main{padding:18px 16px}}small,.soft{color:#5D6670;font-size:13px}',
        '.pad{position:relative;border:1px solid #5D6670;border-radius:10px;background:#fff;touch-action:none;margin-top:4px}.pad canvas{display:block;width:100%;height:170px;border-radius:10px}',
        '.pad .ln{position:absolute;left:16px;right:16px;bottom:34px;border-bottom:1px dashed #BAC1C7;pointer-events:none}.pad button{position:absolute;right:8px;top:8px;font:600 13px system-ui,sans-serif;background:#F3F5F7;border:1px solid #BAC1C7;border-radius:8px;padding:5px 10px;cursor:pointer}',
        '.agree{display:flex;gap:10px;align-items:flex-start;margin:16px 0 0;font-weight:500}.agree input{width:22px;height:22px;flex:none;margin-top:2px}',
        '.go{font:700 17px system-ui,sans-serif;background:#1F3D67;color:#fff;border:0;border-radius:10px;padding:13px 26px;cursor:pointer;margin-top:16px}.go:disabled{opacity:.5;cursor:default}',
        '.terms{margin:12px 0 0;padding:12px 14px;border:2px solid #1F3D67;border-radius:10px;background:#F3F5F7}.terms a{color:#1F3D67;font-weight:700}',
        '.err{margin:0 0 12px;padding:9px 12px;border-radius:9px;background:#fdecea;color:#7a1d12}.ok{font-size:28px;font-weight:800;color:#1F3D67;margin:4px 0 8px}a.btn{display:inline-block;background:#1F3D67;color:#fff;text-decoration:none;font-weight:700;border-radius:10px;padding:11px 18px}</style>',
        '<body><main><p class="brand"><img src="data:image/png;base64,', CT_PEAK_LOGO_B64, '" alt="Peak Pickleball"></p><h1>', $h($title), '</h1>', $inner, '</main></body></html>';
    exit;
};
$phone = '<p style="margin:14px 0 0">Questions? Reply to the email this link came in, or call Peak at ' . BK_PHONE . '.</p>';
/* ---- Peak's signer adopts a signature for automatic signing (3 Dec 2026) ---- */
if (isset($q['adopt'])) {
    $ao = ctAdoptOpen((string) $q['adopt'], (string) ($q['token'] ?? ''));
    if (!isset($ao['a'])) { http_response_code(404); $page('That link did not work', '<p style="margin:0">Ask the admin who sent it for a new one.</p>'); }
    $a = $ao['a']; $ast = ctAdoptState($a);
    if ($ast === 'adopted' && ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') $page('Signature adopted', '<p style="margin:0">You have adopted your signature already. Thank you!</p>');
    if ($ast === 'expired') $page('This link has expired', '<p style="margin:0">Ask an admin to send a new one.</p>');
    if ($ast === 'void') $page('This link no longer works', '<p style="margin:0">An admin sent a newer one, or changed who signs for Peak.</p>');
    $ftok = substr(hash_hmac('sha256', 'ctform|adopt|' . $a['id'] . '|' . (int) $a['at'], dlKey()), 0, 24); $err = ''; $val = ['typed' => (string) $a['name'], 'title' => (string) ($a['title'] ?? '')];
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        foreach ($val as $k => $v) if (isset($_POST[$k])) $val[$k] = (string) $_POST[$k];
        if (!hash_equals($ftok, (string) ($_POST['ft'] ?? ''))) $page('That did not go through', '<p style="margin:0">Go back, reload the page and try again.</p>');
        $r = ctAdopt($a['id'], $_POST + ['agree' => ''], (string) ($_POST['sig'] ?? ''));
        if (!empty($r['ok'])) $page('Signature adopted', '<p class="ok">Done. Thank you!</p><p style="margin:0">Your signature is on file for Peak Pickleball’s sponsorship agreements. It goes on an agreement only while an admin has Automatic signature switched on, and it stops the moment they turn it off or change who signs for Peak.</p>');
        $err = (string) ($r['why'] ?? 'That did not go through.');
    }
    $f = ($err !== '' ? '<p class="err" role="alert">' . $h($err) . '</p>' : '')
        . '<div class="terms"><b>What this is for.</b> ' . $h(CT_ADOPT_FOR) . '</div>'
        . '<p class="soft">Requested by ' . $h($a['by'] ?? 'an admin') . ' on ' . $h(date('F j, Y', (int) $a['at'])) . ' for ' . $h($a['email']) . '. This link works once, until ' . $h(date('F j, Y', (int) $a['exp'])) . '.</p>'
        . '<form method="post" id="sf"><div class="two"><div><label for="ty">Your name</label><input id="ty" name="typed" maxlength="100" required autocomplete="name" value="' . $h($val['typed']) . '"></div><div><label for="ti">Your title</label><input id="ti" name="title" maxlength="100" required value="' . $h($val['title']) . '"></div></div>';
    $page('Adopt your signature', $f . ctPadHtml($h, $nonce, $ftok, CT_ADOPT_WORDS, 'Adopt my signature')
        . '<p class="soft" style="margin:14px 0 0">We keep your name and title, the time, your IP address, your device (the kind and the browser) and these exact words with your signature.</p>', true);
}
$cs = isset($q['cs']); $cid = (string) ($cs ? $q['cs'] : ($q['c'] ?? ''));
$o = ctOpen($cid, (string) ($q['token'] ?? ''), $cs ? 'cs' : 'sign');
if (!isset($o['c'])) { http_response_code(404); $page('That link did not work', '<p style="margin:0">Reply to the email it came in, and Peak will send you a new one.</p>' . $phone); }
$c = $o['c']; $D = $o['D']; $conf = $o['conf']; $st = ctState($c);
$ver = $D ? dlLast($D) : null; if ($D) foreach ($D['versions'] as $x) if ($x['v'] === $c['v']) $ver = $x;
$pdfLink = fn(array $c2) => '<p style="margin:14px 0 0"><a class="btn" href="?pdf=' . $h($c2['cid']) . '&amp;token=' . $h(ctTok($c2, 'pdf')) . '">Download the signed agreement (PDF)</a></p>';
$cu = ctCu($c);   /* 11 Dec 2026: an agreement of its own (desk-contracts.php item 8): its words, its title, no Terms tick, no logo, its own countersigner */
$full = ($c['kind'] ?? '') === 'full';   /* 13 Dec 2026: Scott's full agreement (desk-closeflow.php): his sections, numbered clauses and summary; no Terms tick */
$docHtml = fn(string $t) => $cu ? '<div class="doc fmt" data-doc="1">' . ctDocHtml($h, $t) . '</div>' : ($full ? '<div class="doc fmt" data-doc="1">' . cfHtml($h, $t) . '</div>' : '<div class="doc" data-doc="1">' . $h($t) . '</div>');
if (!$D || !$ver) $page('This agreement was replaced', '<p style="margin:0">' . $h(ctClosedWhy('void')) . '</p>' . $phone);

/* ---- Peak countersigns ---- */
if ($cs) {
    $back = ($q['via'] ?? '') === 'app' ? '<p style="margin:14px 0 0"><a class="btn" href="' . $h(DESK_URL . 'contracts/') . '">Back to Contracts in the Peak app</a></p>' : '';
    if ($st === 'signed') $page('Already countersigned', '<p style="margin:0">' . $h($c['company']) . '’s agreement is final.</p>' . $pdfLink($c) . $back);
    if ($st !== 'countersign') $page('Not ready to countersign', '<p style="margin:0">The sponsor has not signed this one.</p>' . $back);
    if (!empty($D['off'])) $page('Nothing to countersign', '<p style="margin:0">' . $h(CT_REMOVED) . '</p>' . $back);
    $viaApp = ($q['via'] ?? '') === 'app';   /* 10 Dec .4: opened from Contracts in the Peak app (desk-cosign.php ccOpen) */
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') ctCsSeen($c['cid'], bkBot($ua, (int) ($c['csMail']['at'] ?? 0)), $viaApp);   /* 10 Dec 2026: Tyler's open of his link */
    $err = ''; $val = ['typed' => (string) ($c['csWho']['name'] ?? ''), 'title' => (string) ($c['csWho']['title'] ?? '') !== '' ? (string) $c['csWho']['title'] : (strcasecmp((string) ($c['csWho']['name'] ?? ''), $conf['csName']) === 0 ? $conf['peakTitle'] : '')];
    $ftok = substr(hash_hmac('sha256', 'ctform|cs|' . $c['cid'], dlKey()), 0, 24);
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        foreach ($val as $k => $v) if (isset($_POST[$k])) $val[$k] = (string) $_POST[$k];
        if (!hash_equals($ftok, (string) ($_POST['ft'] ?? ''))) $page('That did not go through', '<p style="margin:0">Go back, reload the page and try again.</p>');
        $r = ctCountersign($c['cid'], $_POST + ['agree' => ''], (string) ($_POST['sig'] ?? ''));
        if (!empty($r['ok'])) { $c2 = ctAll()['c'][$c['cid']]; $page('Countersigned', '<p class="ok">Done. Thank you!</p><p style="margin:0">' . $h($c['company']) . '’s agreement is final. The desk shows it as Signed.' . (($c2['post']['copy']['state'] ?? '') === 'sent' ? ' Their signed copy is on its way to ' . $h($c2['to']) . '.' : '') . '</p>' . $pdfLink($c2) . $back); }
        $err = (string) ($r['why'] ?? 'That did not go through.');
    }
    $s = $c['signed'];
    $f = ($err !== '' ? '<p class="err" role="alert">' . $h($err) . '</p>' : '') . '<p class="soft" style="margin:0">' . $h($s['typed']) . ', ' . $h($s['fields']['signer_title']) . ', signed for ' . $h($s['fields']['legal_name']) . ' on ' . $h(date('F j, Y \a\t g:i a', (int) $s['at'])) . '. It is final once Peak countersigns.</p>'
        . '<h2>The agreement</h2><p class="dt" style="margin:0 0 8px"><b>' . $h(ctDateLine($c)) . '</b></p>' . $docHtml((string) $s['text']) . '<h2>Countersign for Peak</h2><form method="post" id="sf">'
        . '<div class="two"><div><label for="ty">Your name</label><input id="ty" name="typed" maxlength="100" required value="' . $h($val['typed']) . '"></div><div><label for="ti">Your title</label><input id="ti" name="title" maxlength="100" required value="' . $h($val['title']) . '"></div></div>';
    $page('Countersign: ' . $c['company'], $f . ctPadHtml($h, $nonce, $ftok, 'I agree to this agreement for Peak Pickleball, and that my typed name and the signature above (drawn or typed) are my signature.', 'Countersign'), true);
}

/* ---- the sponsor ---- */
if ($st === 'signed' || $st === 'countersign') $page($st === 'signed' ? 'Signed. Thank you!' : 'Signed. Thank you!', '<p style="margin:0">' . $h(ctClosedWhy($st)) . '</p>' . ($st === 'signed' && !empty($c['pdf']) ? $pdfLink($c) : '') . $phone);
if ($st !== 'sent') $page($st === 'expired' ? 'This link has expired' : 'This link no longer works', '<p style="margin:0">' . $h(ctClosedWhy($st)) . '</p>' . $phone);
if (ctWaitsOk($D)) $page('This agreement is being updated', '<p style="margin:0">' . $h(ctWaitWhy()) . '</p>' . $phone);   /* 9 Dec 2026: a changed price waiting for Matthew's OK */
$ftok = substr(hash_hmac('sha256', 'ctform|sign|' . $c['cid'], dlKey()), 0, 24);
$val = $c['fields'] + ['typed' => '']; $err = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    foreach (array_keys(CT_SP) as $k) if (isset($_POST[$k])) $val[$k] = (string) $_POST[$k]; $val['typed'] = (string) ($_POST['typed'] ?? '');
    if (!hash_equals($ftok, (string) ($_POST['ft'] ?? '')) || (string) ($_POST['website2'] ?? '') !== '') $page('That did not go through', '<p style="margin:0">Go back, reload the page and try again.</p>' . $phone);
    /* at most 20 tries an hour from one address */
    $ip = hash('sha256', 'ct|' . (string) ($_SERVER['REMOTE_ADDR'] ?? '')); $tries = dlJ('ct-tries.json', []); $now = ctNow();
    foreach ($tries as $k => $ts) { $tries[$k] = array_values(array_filter((array) $ts, fn($t) => $t > $now - 3600)); if (!$tries[$k]) unset($tries[$k]); }
    if (count($tries[$ip] ?? []) >= 20) $page('Too many tries', '<p style="margin:0">Wait a little and try again.</p>' . $phone);
    $tries[$ip][] = $now; dlW('ct-tries.json', $tries);
    $logo = ctLogoOk($_FILES['logo'] ?? []);
    if (isset($logo['error'])) $err = $logo['error'];
    else {
        $in = $_POST; $in['logoName'] = !empty($logo['raw']) ? (string) ($_FILES['logo']['name'] ?? '') : '';
        $r = ctSign($c['cid'], $in + ['agree' => '', 'terms' => ''], (string) ($_POST['sig'] ?? ''), $logo);
        if (!empty($r['ok'])) {
            $c2 = ctAll()['c'][$c['cid']];
            if ($r['state'] === 'countersign') $page('Signed. Thank you!', '<p class="ok">Signed.</p><p style="margin:0">' . $h(ctClosedWhy('countersign')) . '</p>' . $phone);
            $page('Signed. Thank you!', '<p class="ok">Signed.</p><p style="margin:0">' . $h($c2['signed']['fields']['legal_name']) . '’s ' . $h(ctTitleOf($cu)) . ' with Peak Pickleball is signed. Keep a copy:</p>' . $pdfLink($c2)
                . (!empty($c2['counter']['auto']) ? '<p style="margin:14px 0 0">Peak Pickleball has signed too (' . $h($c2['counter']['name']) . ', ' . $h($c2['counter']['title']) . '), so it is final.</p>' : '')
                . '<p style="margin:14px 0 0">' . (($c2['post']['copy']['state'] ?? '') === 'sent' ? 'A copy is on its way to ' . $h($c2['to']) . '.' : 'Your copy could not be emailed just now, so download it above. Peak Pickleball will send it again.') . '</p>' . $phone);
        }
        $err = (string) ($r['why'] ?? 'That did not go through. Try again.');
    }
} else ctSeen($c['cid'], bkBot($ua, (int) $c['at']));

$v = $ver; $draft = $cu ? (string) $c['text'] : ctMerge((string) ctTpl(null, (int) $c['tv'])['text'], ctVals($D, $v, ctFieldsIn($val), $conf, ctNow(), $c));
$T = ctTermsOf($c, $conf); $termsHref = ctTermsHref($T);
$in = function (string $k, string $label, string $type = 'text', string $ac = '') use ($h, $val) {
    $req = in_array($k, CT_MUST, true) ? ' required' : '';
    return '<div><label for="f-' . $k . '">' . $h($label) . ($req ? '' : ' <small>(optional)</small>') . '</label>' . ($k === 'address'
        ? '<textarea id="f-' . $k . '" name="' . $k . '" rows="2" maxlength="300"' . $req . ' autocomplete="street-address">' . $h($val[$k] ?? '') . '</textarea>'
        : '<input id="f-' . $k . '" name="' . $k . '" type="' . $type . '" maxlength="200"' . $req . ($ac ? ' autocomplete="' . $ac . '"' : '') . ' value="' . $h($val[$k] ?? '') . '">') . '</div>';
};
$f = ($err !== '' ? '<p class="err" role="alert">' . $h($err) . '</p>' : '')
    . '<p class="soft" style="margin:0">Sent by ' . $h($c['by']) . ' at Peak Pickleball on ' . $h(date('F j, Y', (int) $c['at'])) . '. This link works until ' . $h(date('F j, Y', (int) $c['exp'])) . '.</p>'
    . ($cu ? '<div class="sum"><div><b>' . $h(ctMoney((int) $v['totals']['first'])) . '</b><span>one-time ' . $h(dlCustomFee($cu)) . ', paid to Peak Pickleball</span></div></div>' : ctSumHtml($h, $D, $v))   /* 11 Dec: an agreement of its own: its one payment */   /* 4 Dec 2026 (Matthew): the deposit taken, then the monthly amount; no total (the agreement says it), no Terms box up top (the tick at the bottom links them) */
    . (!empty($c['updated']['line']) ? '<p class="upd" role="note" style="margin:0 0 10px;padding:9px 12px;border-radius:9px;background:#E6F7FB;color:#1F3D67"><b>Updated ' . $h(date('F j, Y', (int) $c['updated']['at'])) . ':</b> ' . $h((string) $c['updated']['line']) . '.</p>' : '')   /* 9 Dec 2026 (Change terms): the same link, the new version */
    . (!empty($c['amended']) ? '<p class="err" role="note" style="margin:0 0 10px">* Amended ' . $h((string) $c['amended']) . ': the Sponsorship Terms were updated. Please reread them before you sign.</p>' : '')   /* 9 Dec 2026 (Matthew: "add a little * at the top of everyones link saying it has been amended") */
    . '<h2>The agreement</h2><p class="dt" style="margin:0 0 8px"><b>' . $h(ctDateLine($c)) . '</b></p>' . $docHtml($draft)   /* 16 Dec 2026: the date at the top of every agreement */ . ($cu ? '' : '<p class="soft">The blanks fill in with your company’s details below when you sign.</p>')
    . '<form method="post" enctype="multipart/form-data" id="sf"><input type="hidden" name="cv" value="' . (int) $c['v'] . '"><input type="hidden" name="cth" value="' . $h(substr(hash('sha256', (string) ($c['text'] ?? '')), 0, 16)) . '"><h2>Your company’s details</h2><p class="soft" style="margin:0">Check them, and fill in anything missing.</p>'
    . '<div class="two">' . $in('legal_name', 'Legal business name', 'text', 'organization') . $in('website', 'Website', 'text', 'url') . '</div>'
    . $in('address', 'Billing address')
    . '<div class="two">' . $in('signer_name', 'Signer’s name', 'text', 'name') . $in('signer_title', 'Signer’s title', 'text', 'organization-title') . '</div>'
    . '<div class="two">' . $in('billing_email', 'Billing email (invoices go here)', 'email', 'email') . $in('phone', 'Phone', 'tel', 'tel') . '</div>'
    . ($cu ? '' : '<div><label for="f-logo">Your logo for signage <small>(optional: PNG, SVG or PDF, up to ' . (int) (CT_LOGO_MAX / 1048576) . ' MB)</small></label><input id="f-logo" name="logo" type="file" accept=".png,.svg,.pdf,image/png,image/svg+xml,application/pdf"></div>')
    . '<div style="position:absolute;left:-9999px" aria-hidden="true"><label>Leave this empty <input name="website2" tabindex="-1" autocomplete="off"></label></div>'
    . '<h2>Sign</h2><label for="ty">Type your full name</label><input id="ty" name="typed" maxlength="100" required autocomplete="name" value="' . $h($val['typed']) . '">';
$co = trim((string) ($val['legal_name'] ?? '')) !== '' ? (string) $val['legal_name'] : (string) $c['company'];
$tick = ($cu || !empty($c['noTerms'])) ? '' : '<label class="agree"><input type="checkbox" name="terms" value="1" id="agt" required> <span>I have read and agree to the <a href="' . $h($termsHref) . '" target="_blank" rel="noopener noreferrer">Sponsorship Terms dated ' . $h($T['date']) . '</a></span></label>';
$page(($cu ? (string) $cu['title'] : 'Sponsorship agreement') . ': ' . $co, $f . ctPadHtml($h, $nonce, $ftok, 'I agree to this agreement for ' . $co . ', and that my typed name and the signature above (drawn or typed) are my signature.', 'Sign the agreement', $tick)
    . '<p class="soft" style="margin:14px 0 0">When you sign, we keep your name and title, the time, your IP address and your device (the kind and the browser) with the agreement.</p>' . $phone, true);

/** the summary over the agreement: what was taken (or the first payment, if nothing was), then what is due each month or quarter */
function ctSumHtml(callable $h, array $D, array $v): string {
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0)); $in = array_sum(array_column($P, 'amount'));
    $day = fn(array $p) => ctDay(okDay((string) ($p['day'] ?? '')) ? (string) $p['day'] : date('Y-m-d', (int) $p['at']));
    $box = fn(string $b, string $s) => '<div><b>' . $h($b) . '</b><span>' . $h($s) . '</span></div>';
    $o = $P ? $box(ctMoney($in), 'deposit taken ' . $day(end($P))) : $box(ctMoney((int) $v['totals']['first']), 'first payment, invoiced once signed');
    $rest = array_slice((array) $v['schedule'], 1);
    if (count($rest) === 1) $o .= $box(ctMoney((int) $rest[0]['amount']), 'due ' . ctDay((string) $rest[0]['date']));
    elseif ($rest && $v['plan'] === 'quarterly') $o .= $box(ctMoney((int) $rest[0]['amount']), 'a quarter from ' . ctDay((string) $rest[0]['date']));
    elseif ($rest && (int) $rest[0]['amount'] !== (int) end($rest)['amount'] && count($rest) > 2) { $k = count(array_filter($rest, fn($p) => (int) $p['amount'] === (int) $rest[0]['amount']));   /* an intro price (4 Dec, Toms) */
        $o .= $box(ctMoney((int) $rest[0]['amount']), ($k === 1 ? 'the next payment' : 'each of the next ' . $k . ' payments') . ', 28 days apart') . $box(ctMoney((int) end($rest)['amount']), 'every 28 days after that'); }
    elseif ($rest) $o .= $box(ctMoney((int) $rest[0]['amount']), $P ? 'every 28 days from ' . ctDay(date('Y-m-d', (int) strtotime((okDay((string) ($P[0]['day'] ?? '')) ? (string) $P[0]['day'] : date('Y-m-d', (int) $P[0]['at'])) . ' +28 days'))) : 'every 28 days after the first payment');   /* 4 Dec: every 28 days after the deposit */
    return '<div class="sum">' . $o . '</div>';
}

/** the signature box, I agree and the button (ends the form) */
/* 11 Dec 2026 (Matthew: "allow for them to do an auto sig if they want to rather than signing it. On desktop without touch, signing with the
   mouse gets weird. Build in the option for an auto e-sign which will use their first and last name"): two ways to sign, picked above the box.
   "Type it for me" draws the name typed in the name field in a script (Great Vibes, SIL Open Font License, app/fonts/, embedded as data so
   the page's policy allows it) on the same canvas, live as they type; "Draw it" is the box as before. Default: Type on a computer without
   touch, Draw on a touch screen; either can be picked. Both send the same PNG (sig), plus how (sigm: drawn|typed) and, typed, the name drawn
   (sigtext), which the server checks against the name field. */
function ctSigFont(): string { static $b = null; if ($b === null) { $f = __DIR__ . '/../fonts/great-vibes.woff2'; $b = is_file($f) ? base64_encode((string) file_get_contents($f)) : ''; } return $b; }
function ctPadHtml(callable $h, string $nonce, string $ftok, string $agree, string $btn, string $before = ''): string {
    $font = ctSigFont();
    return '<style>@font-face{font-family:"PeakSig";src:url(data:font/woff2;base64,' . $font . ') format("woff2");font-display:block}'
        . '.sigsw{display:flex;gap:0;margin:14px 0 8px;border:1px solid #c9d3df;border-radius:12px;padding:3px;background:#f3f5f7;max-width:420px}.sigsw button{flex:1;min-height:44px;border:0;border-radius:9px;background:transparent;font-family:inherit;font-weight:600;font-size:15px;color:#1F3D67;cursor:pointer}'
        . '.sigsw button[aria-checked="true"]{background:#fff;box-shadow:0 1px 4px rgba(31,61,103,.25);color:#122640}.sigsw button:focus-visible{outline:2px solid #23C5E2;outline-offset:1px}.sighint{font-size:13px;color:#5D6670;margin:0 0 6px}'
        . '.pad.typed canvas{cursor:default}</style>'
        . '<div class="sigsw" role="radiogroup" aria-label="How to sign"><button type="button" role="radio" id="smT" aria-checked="false">Type it for me</button><button type="button" role="radio" id="smD" aria-checked="false">Draw it</button></div>'
        . '<label for="pad" id="padlab">Draw your signature <small>(with a finger or the mouse)</small></label><p class="sighint" id="sighint" hidden></p><div class="pad" id="padbox"><canvas id="pad" aria-label="Signature box"></canvas><div class="ln"></div><button type="button" id="clr">Clear</button></div>'
        . $before . '<label class="agree"><input type="checkbox" name="agree" value="1" id="ag" required> <span>' . $h($agree) . '</span></label>'
        . '<input type="hidden" name="sig" id="sig"><input type="hidden" name="sigm" id="sigm" value="drawn"><input type="hidden" name="sigtext" id="sigtext"><input type="hidden" name="ft" value="' . $h($ftok) . '"><button class="go" type="submit" id="go">' . $h($btn) . '</button><p class="err" id="msg" hidden></p></form>'
        . '<script nonce="' . $h($nonce) . '">(function(){var cv=document.getElementById("pad"),g=cv.getContext("2d"),n=0,dn=false,last=null,r=Math.min(2,window.devicePixelRatio||1),mode="draw",ty=document.getElementById("ty");'
        . 'function size(){var w=cv.clientWidth||600;cv.width=w*r;cv.height=170*r;g.setTransform(r,0,0,r,0,0);g.fillStyle="#fff";g.fillRect(0,0,w,170);g.lineWidth=2.6;g.lineCap=g.lineJoin="round";g.strokeStyle="#111";n=0;}'
        . 'function pos(e){var b=cv.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top];}'
        . 'function nm(){return ty?ty.value.replace(/\\s+/g," ").trim():"";}'
        . 'function typed(){size();var w=cv.clientWidth||600,t=nm();if(!t){g.fillStyle="#8a94a0";g.font="15px system-ui,sans-serif";g.fillText("Type your name above and it appears here",16,96);return;}var fs=74;g.font=fs+"px PeakSig";while(fs>26&&g.measureText(t).width>w-40){fs-=2;g.font=fs+"px PeakSig";}g.fillStyle="#111";g.textBaseline="alphabetic";g.fillText(t,20,118);n=1;document.getElementById("sigtext").value=t;}'
        . 'function setMode(m){mode=m;document.getElementById("sigm").value=m==="type"?"typed":"drawn";document.getElementById("smT").setAttribute("aria-checked",String(m==="type"));document.getElementById("smD").setAttribute("aria-checked",String(m==="draw"));'
        . 'document.getElementById("padbox").classList.toggle("typed",m==="type");document.getElementById("clr").hidden=m==="type";var hn=document.getElementById("sighint");hn.hidden=m!=="type";hn.textContent="Your name, as typed above, in a signature style. Change the name above to change it.";'
        . 'document.getElementById("padlab").innerHTML=m==="type"?"Your signature <small>(typed for you from your name)</small>":"Draw your signature <small>(with a finger or the mouse)</small>";document.getElementById("sigtext").value="";if(m==="type"){(document.fonts&&document.fonts.load?document.fonts.load("74px PeakSig"):Promise.resolve()).then(typed,typed);}else size();}'
        . 'document.getElementById("smT").addEventListener("click",function(){setMode("type");});document.getElementById("smD").addEventListener("click",function(){setMode("draw");});'
        . 'if(ty)ty.addEventListener("input",function(){if(mode==="type")typed();});'
        . 'cv.addEventListener("pointerdown",function(e){if(mode!=="draw")return;e.preventDefault();cv.setPointerCapture(e.pointerId);dn=true;last=pos(e);g.beginPath();g.arc(last[0],last[1],1.2,0,7);g.fillStyle="#111";g.fill();});'
        . 'cv.addEventListener("pointermove",function(e){if(!dn)return;e.preventDefault();var p=pos(e);g.beginPath();g.moveTo(last[0],last[1]);g.lineTo(p[0],p[1]);g.stroke();last=p;});'
        . 'function up(){if(dn){dn=false;n++;}}cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);document.getElementById("clr").addEventListener("click",size);'
        . 'document.getElementById("sf").addEventListener("submit",function(e){var m=document.getElementById("msg");if(mode==="type"){if(!nm()){e.preventDefault();m.hidden=false;m.textContent="Type your first and last name first: your signature is made from it.";if(ty)ty.focus();return;}typed();}if(!n){e.preventDefault();m.hidden=false;m.textContent="Draw your signature in the box first.";return;}'
        . 'document.getElementById("sig").value=cv.toDataURL("image/png");var b=document.getElementById("go");setTimeout(function(){b.disabled=true;b.textContent="Signing…";},0);});'
        . 'var touch=(window.matchMedia&&matchMedia("(pointer: coarse)").matches)||(navigator.maxTouchPoints||0)>0;size();setMode(touch?"draw":"type");window.__padMode=setMode;'
        . 'window.__padDraw=function(){if(mode!=="draw")setMode("draw");var w=cv.clientWidth;g.beginPath();g.moveTo(20,120);g.bezierCurveTo(w*0.3,20,w*0.5,160,w-30,60);g.stroke();n++;};})();</script>';
}
